package com.treesx.product;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class ExplorationController {
    private final ExplorationService service;
    private final ExplorationRateLimit limit;
    public ExplorationController(ExplorationService service,ExplorationRateLimit limit) { this.service=service; this.limit=limit; }
    @PostMapping(value="/api/v1/explorations",consumes="application/json")
    public ResponseEntity<Void> record(@Valid @RequestBody ExplorationDtos.Event event,HttpServletRequest request) {
        sameOrigin(request);
        if (!limit.acquire()) return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).header("Retry-After","1").build();
        service.record(event);
        return ResponseEntity.noContent().build();
    }
    @GetMapping("/api/v1/admin/overview")
    public ExplorationDtos.Overview overview() { return service.overview(); }
    @DeleteMapping("/api/v1/admin/overview/counts")
    public ResponseEntity<Void> resetCounts() {
        service.resetCounts();
        return ResponseEntity.noContent().build();
    }

    // This anonymous JSON-only endpoint never uses administrator authority. Other writes
    // retain session CSRF protection. No CORS permission is granted for third-party scripts.
    static void sameOrigin(HttpServletRequest request) {
        String site=request.getHeader("Sec-Fetch-Site"),origin=request.getHeader("Origin");
        if (site!=null && !site.equals("same-origin") && !site.equals("none")) reject();
        if (origin==null) return; // Non-browser clients need no session or tracking identifier.
        try {
            URI supplied=URI.create(origin);
            String host=request.getHeader("Host");
            if (host==null) host=request.getServerName()+":"+request.getServerPort();
            URI expected=URI.create(supplied.getScheme()+"://"+host);
            if (!("http".equals(supplied.getScheme()) || "https".equals(supplied.getScheme())) ||
                supplied.getHost()==null || !supplied.getHost().equalsIgnoreCase(expected.getHost()) ||
                port(supplied)!=port(expected) || supplied.getRawUserInfo()!=null || supplied.getRawQuery()!=null ||
                supplied.getRawFragment()!=null || (supplied.getRawPath()!=null && !supplied.getRawPath().isEmpty())) reject();
        } catch(IllegalArgumentException e) { reject(); }
    }
    private static int port(URI uri) { return uri.getPort()!=-1 ? uri.getPort() : "https".equals(uri.getScheme()) ? 443 : 80; }
    private static void reject() { throw new ResponseStatusException(HttpStatus.FORBIDDEN,"探索记录仅接受同源请求"); }
}
