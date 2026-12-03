package com.treesx.assethealth;

import com.treesx.product.ProductDto;
import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import java.util.Optional;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AssetHealthServiceTest {
    private static final ValidatorFactory VALIDATION = Validation.buildDefaultValidatorFactory();
    private final ObjectMapper mapper = new ObjectMapper();
    private final AssetHealthRepository repository = mock(AssetHealthRepository.class);
    private final AssetHealthService service = new AssetHealthService(repository, mapper, VALIDATION.getValidator(), "../public");
    @AfterAll static void closeValidator() { VALIDATION.close(); }
    private AssetHealthRepository.SavedProduct saved(String fixture) throws Exception {
        try (var input = getClass().getResourceAsStream("/presentations/" + fixture + ".json")) {
            var product = mapper.readValue(input, ProductDto.class);
            var saved = mock(AssetHealthRepository.SavedProduct.class);
            when(saved.getSlug()).thenReturn(product.slug()); when(saved.getCover()).thenReturn(product.cover());
            when(saved.getRevision()).thenReturn(7L); when(saved.getListed()).thenReturn(true);
            when(saved.getSchemaVersion()).thenReturn(product.presentation().version());
            when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(product.presentation()));
            return saved;
        }
    }
    private static String status(AssetHealthDtos.Health health, String id) {
        return health.checks().stream().filter(c -> c.id().equals(id)).findFirst().orElseThrow().status();
    }
    @Test void realTypewriterPartsComeFromVerifiedRigAndActualGlbNotHotspotCount() throws Exception {
        var saved = saved("typewriter-kimi-v1");
        var json = (ObjectNode) mapper.readTree(saved.getConfigJson());
        var first = json.path("hotspots").get(0).deepCopy();
        json.putArray("hotspots").add(first); json.putArray("guide");
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        var result = service.inspect(saved);
        assertEquals("saved", result.scope()); assertEquals(7, result.revision());
        assertEquals("ready", status(result, "manifest")); assertEquals("ready", status(result, "resources"));
        assertEquals("ready", status(result, "bindings")); assertEquals("ready", status(result, "actions"));
        assertEquals(572, result.facts().independentParts());
        assertNotEquals(result.facts().hotspotCount(), result.facts().independentParts());
        assertEquals(26_501_706L, result.facts().resourceBytes());
        assertTrue(result.facts().independentPartsEvidence().contains("语义部件"));
    }
    @Test void realPianoPartsAndAnimationProgramMatchCurrentGlb() throws Exception {
        var result = service.inspect(saved("piano-kimi-v1"));
        assertEquals("ready", status(result, "manifest")); assertEquals("ready", status(result, "bindings"));
        assertEquals("ready", status(result, "actions")); assertEquals(823, result.facts().independentParts());
        assertEquals(124_494_732L, result.facts().resourceBytes());
    }
    @Test void missingGlbNodeAndInvalidTrackAreReportedWithDifferentEvidence() throws Exception {
        var saved = saved("typewriter-kimi-v1");
        var json = (ObjectNode) mapper.readTree(saved.getConfigJson());
        ((ObjectNode) json.path("hotspots").get(0)).put("node", "not-in-current-glb");
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        var result = service.inspect(saved);
        assertEquals("ready", status(result, "configuration")); assertEquals("invalid", status(result, "bindings"));
        assertEquals("ready", status(result, "actions"));
        ((ObjectNode) json.path("actions").get(1).path("motion")).put("duration", -1);
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        result = service.inspect(saved);
        assertEquals("invalid", status(result, "configuration")); assertNull(result.facts().independentParts());
        assertEquals("unknown", status(result, "bindings")); assertNull(result.facts().actionCount());
    }
    @Test void mismatchManifestHashAndMissingAssetRootDoNotInventCounts() throws Exception {
        var saved = saved("typewriter-kimi-v1");
        var json = (ObjectNode) mapper.readTree(saved.getConfigJson());
        ((ObjectNode) json.path("source").path("bundle")).put("sha256", "0".repeat(64));
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        var result = service.inspect(saved);
        assertEquals("invalid", status(result, "manifest")); assertNull(result.facts().resourceBytes());
        assertNull(result.facts().independentParts());
        var unavailable = new AssetHealthService(repository, mapper, VALIDATION.getValidator(), "target/missing-assets-root");
        result = unavailable.inspect(saved("typewriter-kimi-v1"));
        assertEquals("unavailable", status(result, "manifest")); assertNull(result.facts().independentParts());
    }
    @Test void publicFactsFilterUnlistedWhileAdminHealthCanReadSavedConfiguration() throws Exception {
        var saved = saved("typewriter-kimi-v1"); when(saved.getListed()).thenReturn(false);
        when(repository.findSaved(saved.getSlug())).thenReturn(Optional.of(saved));
        assertEquals("saved", service.health(saved.getSlug()).scope());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.facts(saved.getSlug())).getStatusCode().value());
        when(repository.findSaved("unknown")).thenReturn(Optional.empty());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.health("unknown")).getStatusCode().value());
    }
    @Test void genericGlbWithoutRigKeepsIndependentPartsUnknown() throws Exception {
        var result = service.inspect(saved("reventon-workbench-v1"));
        assertEquals("ready", status(result, "manifest"));
        assertEquals("ready", status(result, "bindings")); assertEquals("ready", status(result, "actions"));
        var binding = result.checks().stream().filter(c -> c.id().equals("bindings")).findFirst().orElseThrow();
        assertTrue(binding.details().stream().anyMatch(d -> d.contains("8/8")));
        assertTrue(binding.details().stream().anyMatch(d -> d.contains("7 个已标注运动组")));
        assertNull(result.facts().independentParts()); assertTrue(result.facts().hotspotCount() > 0);
        assertTrue(result.facts().resourceBytes() > 100_000_000);
    }
    @Test void rawCarAuthoringNameRemainsUnknownUntilRuntimeBindingIsCorrected() throws Exception {
        var saved = saved("reventon-workbench-v1");
        var json = (ObjectNode) mapper.readTree(saved.getConfigJson());
        ((ObjectNode) json.path("actions").get(0)).put("node", "Motion / Door -1");
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        var result = service.inspect(saved);
        assertEquals("ready", status(result, "configuration"));
        assertEquals("unknown", status(result, "bindings")); assertEquals("unknown", status(result, "actions"));
        assertNull(result.facts().independentParts());
    }
    @Test void genuinelyAbsentCarReferenceIsInvalidWithoutAdapterSpecificExemption() throws Exception {
        var saved = saved("reventon-workbench-v1");
        var json = (ObjectNode) mapper.readTree(saved.getConfigJson());
        ((ObjectNode) json.path("actions").get(0)).put("node", "not-in-current-glb");
        ((ObjectNode) json.path("hotspots").get(0)).put("node", "Motion / Door -1");
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        var result = service.inspect(saved);
        assertEquals("ready", status(result, "configuration"));
        assertEquals("invalid", status(result, "bindings")); assertEquals("invalid", status(result, "actions"));
        assertNull(result.facts().independentParts());
    }
    @Test void validStrikeIndexStillRequiresMatchingKeyLeverAndTypebar() throws Exception {
        var saved = saved("typewriter-kimi-v1");
        var json = (ObjectNode) mapper.readTree(saved.getConfigJson());
        ((ObjectNode) json.path("actions").get(0).path("behavior")).put("index", 24);
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        var result = service.inspect(saved);
        assertEquals("ready", status(result, "configuration")); assertEquals("ready", status(result, "bindings"));
        assertEquals("invalid", status(result, "actions")); assertNull(result.facts().independentParts());
    }
}
