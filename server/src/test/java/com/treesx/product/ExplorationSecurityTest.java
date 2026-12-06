package com.treesx.product;

import com.treesx.security.AdministratorRepository;
import com.treesx.security.SecurityConfig;
import com.treesx.security.SessionController;
import java.util.List;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.MockServletContext;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ExplorationSecurityTest {
    private AnnotationConfigWebApplicationContext context;
    private MockMvc mvc;
    private ExplorationService service;
    @Configuration @EnableWebMvc @EnableWebSecurity
    @Import({SecurityConfig.class,SessionController.class,ExplorationController.class,AdminErrors.class,AdminWrite.class})
    static class Config {
        @Bean AdministratorRepository administrators() { return mock(AdministratorRepository.class); }
        @Bean ExplorationService explorationService() { return mock(ExplorationService.class); }
        @Bean ExplorationRateLimit explorationRateLimit() { return new ExplorationRateLimit(20,40); }
    }
    @RestController static class AdminWrite {
        @PostMapping("/api/v1/admin/exploration-security-test") public void write() {}
    }
    @BeforeEach void setup() {
        context=new AnnotationConfigWebApplicationContext(); context.setServletContext(new MockServletContext());
        context.register(Config.class); context.refresh(); service=context.getBean(ExplorationService.class);
        mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(FilterChainProxy.class)).build();
        when(service.overview()).thenReturn(new ExplorationDtos.Overview(0,0,new ExplorationDtos.Totals(0,0,0),List.of(),List.of()));
    }
    @AfterEach void close() { context.close(); }
    private static final String EVENT="{\"productSlug\":\"reventon\",\"type\":\"view\",\"referenceId\":\"perspective\"}";
    @Test void anonymousJsonWriteSucceedsWithoutCsrfOrCreatingSession() throws Exception {
        mvc.perform(post("/api/v1/explorations").contentType("application/json").content(EVENT)
            .header("Origin","http://localhost").header("Host","localhost").header("Sec-Fetch-Site","same-origin"))
            .andExpect(status().isNoContent()).andExpect(cookie().doesNotExist("TREESSESSION"))
            .andExpect(result -> Assertions.assertNull(result.getRequest().getSession(false)));
        verify(service).record(new ExplorationDtos.Event("reventon","view","perspective"));
    }
    @Test void proxyMustPreservePublicHostAndCannotTrustForwardedHeadersFromCaller() throws Exception {
        mvc.perform(post("/api/v1/explorations").contentType("application/json").content(EVENT)
            .header("Origin","http://127.0.0.1:5184").header("Host","127.0.0.1:5184")
            .header("Sec-Fetch-Site","same-origin")).andExpect(status().isNoContent());
        mvc.perform(post("/api/v1/explorations").contentType("application/json").content(EVENT)
            .header("Origin","http://127.0.0.1:5184").header("Host","127.0.0.1:8091")
            .header("Sec-Fetch-Site","same-origin").header("X-Forwarded-Host","127.0.0.1:5184")
            .header("Forwarded","host=127.0.0.1:5184;proto=http")).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/explorations").contentType("application/json").content(EVENT)
            .header("Origin","http://127.0.0.1:5184").header("Host","127.0.0.1:5184")
            .header("Sec-Fetch-Site","cross-site")).andExpect(status().isForbidden());
        verify(service,times(1)).record(new ExplorationDtos.Event("reventon","view","perspective"));
    }
    @Test void adminOverviewRequiresSessionAndAdminWritesRetainCsrf() throws Exception {
        mvc.perform(get("/api/v1/admin/overview")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/v1/admin/overview/counts")).andExpect(status().isForbidden());
        var preLoginSession=new MockHttpSession();
        var preLoginCsrf=mvc.perform(get("/api/v1/admin/session/csrf").session(preLoginSession)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        var preLoginToken=tools.jackson.databind.json.JsonMapper.builder().build().readTree(preLoginCsrf);
        mvc.perform(delete("/api/v1/admin/overview/counts").session(preLoginSession)
            .header(preLoginToken.get("headerName").asString(),preLoginToken.get("token").asString()))
            .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/admin/exploration-security-test")).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/admin/products").contentType("application/json").content("{}"))
            .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }
    @Test void onlyAdminSessionCanReadOverviewAndWriteStillNeedsFreshCsrf() throws Exception {
        var session=new MockHttpSession();
        var admin=UsernamePasswordAuthenticationToken.authenticated("test-admin","unused",
            AuthorityUtils.createAuthorityList("ROLE_ADMIN"));
        session.setAttribute("SPRING_SECURITY_CONTEXT",new SecurityContextImpl(admin));
        mvc.perform(get("/api/v1/admin/overview").session(session)).andExpect(status().isOk())
            .andExpect(jsonPath("$.publishedProducts").value(0)).andExpect(jsonPath("$.totals.views").value(0));
        mvc.perform(post("/api/v1/admin/exploration-security-test").session(session)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/admin/overview/counts").session(session)).andExpect(status().isForbidden());
        var csrf=mvc.perform(get("/api/v1/admin/session/csrf").session(session)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        var token=tools.jackson.databind.json.JsonMapper.builder().build().readTree(csrf);
        mvc.perform(post("/api/v1/admin/exploration-security-test").session(session)
            .header(token.get("headerName").asString(),token.get("token").asString())).andExpect(status().isOk());
        mvc.perform(delete("/api/v1/admin/overview/counts").session(session)
            .header(token.get("headerName").asString(),token.get("token").asString())).andExpect(status().isNoContent());
        var user=UsernamePasswordAuthenticationToken.authenticated("test-user","unused",
            AuthorityUtils.createAuthorityList("ROLE_USER"));
        session.setAttribute("SPRING_SECURITY_CONTEXT",new SecurityContextImpl(user));
        mvc.perform(get("/api/v1/admin/overview").session(session)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/admin/overview/counts").session(session)
            .header(token.get("headerName").asString(),token.get("token").asString())).andExpect(status().isForbidden());
        verify(service,times(1)).overview(); verify(service,times(1)).resetCounts(); verifyNoMoreInteractions(service);
    }
    @Test void publicPermissionAndCsrfExceptionAreLimitedToExactPost() throws Exception {
        mvc.perform(get("/api/v1/explorations")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/explorations/other").contentType("application/json").content(EVENT))
            .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/explorations").contentType("application/json").content(EVENT))
            .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }
    @Test void crossOriginAndFormPostsAreRejected() throws Exception {
        for(var origin:List.of("https://attacker.example","null","http://localhost:9999","http://localhost/path"))
            mvc.perform(post("/api/v1/explorations").contentType("application/json").content(EVENT)
                .header("Origin",origin).header("Host","localhost")).andExpect(status().isForbidden());
        for(var site:List.of("same-site","cross-site"))
            mvc.perform(post("/api/v1/explorations").contentType("application/json").content(EVENT)
                .header("Sec-Fetch-Site",site)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/explorations").contentType("application/x-www-form-urlencoded").content(EVENT))
            .andExpect(status().isUnsupportedMediaType());
        mvc.perform(post("/api/v1/explorations").contentType("text/plain").content(EVENT))
            .andExpect(status().isUnsupportedMediaType());
        verifyNoInteractions(service);
    }
    @Test void malformedAndOversizedReferencesAreRejectedBeforeService() throws Exception {
        for(var body:List.of("{}",EVENT.replace("\"view\"","\"visit\""),EVENT.replace("perspective","x".repeat(161))))
            mvc.perform(post("/api/v1/explorations").contentType("application/json").content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.startsWith("输入格式不正确：")));
        mvc.perform(post("/api/v1/explorations").contentType("application/json").content("{bad"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value("请求内容无法解析，请检查 JSON 格式与字段类型"));
        verifyNoInteractions(service);
    }
    @Test void globalLimitReturnsRetryAfterAndSkipsCounterWrite() throws Exception {
        var time=new java.util.concurrent.atomic.AtomicLong();
        var controller=new ExplorationController(service,new ExplorationRateLimit(20,1,time::get));
        var request=new org.springframework.mock.web.MockHttpServletRequest();
        var event=new ExplorationDtos.Event("reventon","view","perspective");
        Assertions.assertEquals(204,controller.record(event,request).getStatusCode().value());
        var limited=controller.record(event,request);
        Assertions.assertEquals(429,limited.getStatusCode().value());
        Assertions.assertEquals("1",limited.getHeaders().getFirst("Retry-After"));
        verify(service,times(1)).record(event);
    }
}
