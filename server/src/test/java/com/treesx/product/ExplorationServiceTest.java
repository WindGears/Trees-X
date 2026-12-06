package com.treesx.product;

import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ExplorationServiceTest {
    private final ProductRepository products=mock(ProductRepository.class);
    private final PresentationRepository presentations=mock(PresentationRepository.class);
    private final CategoryRepository categories=mock(CategoryRepository.class);
    private final ExplorationCounterStore counters=mock(ExplorationCounterStore.class);
    private final ObjectMapper mapper=JsonMapper.builder().build();
    private ValidatorFactory factory;
    private ExplorationService service;
    private ProductEntity product;
    private PresentationEntity config;
    private ProductDto fixture;
    @BeforeEach void setup() throws Exception {
        factory=Validation.buildDefaultValidatorFactory();
        service=new ExplorationService(products,presentations,categories,counters,mapper,factory.getValidator());
        try(var input=getClass().getResourceAsStream("/presentations/reventon-workbench-v1.json")) {
            fixture=mapper.readValue(input,ProductDto.class);
        }
        product=new ProductEntity(); product.slug=fixture.slug(); product.name=fixture.name(); product.listed=true;
        config=new PresentationEntity(); config.slug=fixture.slug(); config.schemaVersion=fixture.presentation().version();
        config.configJson=mapper.writeValueAsString(fixture.presentation());
        when(products.findById(product.slug)).thenReturn(Optional.of(product));
        when(presentations.findById(product.slug)).thenReturn(Optional.of(config));
    }
    @AfterEach void close() { factory.close(); }
    private ExplorationDtos.Event event(String type,String id) { return new ExplorationDtos.Event(product.slug,type,id); }
    private void rejects(HttpStatus status,ExplorationDtos.Event event) {
        var failure=assertThrows(ResponseStatusException.class,() -> service.record(event));
        assertEquals(status,failure.getStatusCode()); verifyNoInteractions(counters);
    }
    @Test void validPublishedReferencesUseSingleAtomicCounterWrite() {
        var view=event("view",fixture.presentation().views().get(0).id());
        var part=event("part",fixture.presentation().hotspots().get(0).id());
        var progress=event("structure",fixture.presentation().structureActionId());
        var door=event("structure","open-doors");
        Stream.of(view,part,progress,door).forEach(service::record);
        for(var accepted:List.of(view,part,progress,door)) verify(counters).increment(accepted);
        verifyNoMoreInteractions(counters);
    }
    @Test void unknownTypeAndCrossTypeReferencesNeverWrite() {
        for(var invalid:List.of(event("visit","perspective"),event("part","perspective"),event("structure","doors"),
            event("view","open-doors"),event("part","missing-part"),event("part","x".repeat(161)))) {
            rejects(HttpStatus.BAD_REQUEST,invalid);
        }
    }
    @Test void unlistedAndMissingProductsCannotCollect() {
        product.listed=false; rejects(HttpStatus.NOT_FOUND,event("view","perspective"));
        when(products.findById(product.slug)).thenReturn(Optional.empty());
        rejects(HttpStatus.NOT_FOUND,event("view","perspective"));
        verifyNoInteractions(presentations);
    }
    @Test void missingBrokenAndWrongVersionPresentationsCannotCollect() {
        when(presentations.findById(product.slug)).thenReturn(Optional.empty());
        rejects(HttpStatus.SERVICE_UNAVAILABLE,event("view","perspective"));
        when(presentations.findById(product.slug)).thenReturn(Optional.of(config));
        config.schemaVersion=1; rejects(HttpStatus.SERVICE_UNAVAILABLE,event("view","perspective"));
        config.configJson="{}"; rejects(HttpStatus.SERVICE_UNAVAILABLE,event("view","perspective"));
    }
    @Test void emptyOverviewReturnsActualZeroesAndPublishedCount() {
        var hidden=new ProductEntity(); hidden.listed=false;
        when(products.findAllByOrderBySortOrderAsc()).thenReturn(List.of(product,hidden));
        when(categories.count()).thenReturn(2L);
        when(counters.totals()).thenReturn(new ExplorationDtos.Totals(0,0,0));
        when(counters.popularExhibits()).thenReturn(List.of()); when(counters.popularParts()).thenReturn(List.of());
        var result=service.overview();
        assertEquals(1,result.publishedProducts()); assertEquals(2,result.categories());
        assertEquals(new ExplorationDtos.Totals(0,0,0),result.totals());
        assertTrue(result.popularExhibits().isEmpty()); assertTrue(result.popularParts().isEmpty());
    }
    @Test void partRankingUsesCurrentNamesAndRetainsHistoricIdsWhenRemoved() {
        var hotspot=fixture.presentation().hotspots().get(0);
        when(products.findAllByOrderBySortOrderAsc()).thenReturn(List.of(product));
        when(counters.totals()).thenReturn(new ExplorationDtos.Totals(7,4,2));
        when(counters.popularExhibits()).thenReturn(List.of(new ExplorationDtos.Exhibit(product.slug,product.name,7,4,2)));
        when(counters.popularParts()).thenReturn(List.of(
            new ExplorationDtos.Part(product.slug,product.name,hotspot.id(),hotspot.id(),"",3),
            new ExplorationDtos.Part(product.slug,product.name,"removed-part","removed-part","",1)));
        when(presentations.findAllById(List.of(product.slug))).thenReturn(List.of(config));
        var result=service.overview();
        assertEquals(new ExplorationDtos.Totals(7,4,2),result.totals());
        assertEquals(hotspot.name(),result.popularParts().get(0).name());
        assertEquals(hotspot.group(),result.popularParts().get(0).group());
        assertEquals("removed-part",result.popularParts().get(1).name());
        assertEquals("",result.popularParts().get(1).group());
        assertEquals(7,result.popularExhibits().get(0).views());
        var noGroupJson=(tools.jackson.databind.node.ObjectNode) mapper.readTree(config.configJson);
        ((tools.jackson.databind.node.ObjectNode) noGroupJson.path("hotspots").get(0)).remove("group");
        config.configJson=mapper.writeValueAsString(noGroupJson);
        assertEquals("",service.overview().popularParts().get(0).group());
        config.configJson="{}";
        var broken=service.overview().popularParts().get(0);
        assertEquals(hotspot.id(),broken.name());
        assertEquals("",broken.group());
    }
    @Test void resetCountsClearsCounterStore() {
        service.resetCounts();
        verify(counters).resetAll();
        verifyNoMoreInteractions(counters);
    }
}
