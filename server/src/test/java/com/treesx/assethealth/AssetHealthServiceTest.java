package com.treesx.assethealth;

import com.treesx.product.ProductDto;
import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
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
        assertTrue(binding.details().stream().anyMatch(d -> d.contains("40/40")));
        assertTrue(binding.details().stream().anyMatch(d -> d.contains("32 个 reventon-v1 运行时拆分节点")));
        assertTrue(binding.details().stream().anyMatch(d -> d.contains("7 个已标注运动组")));
        assertNull(result.facts().independentParts()); assertTrue(result.facts().hotspotCount() > 0);
        assertTrue(result.facts().resourceBytes() > 100_000_000);
    }
    @Test void aMatchingNameAloneDoesNotProveTheCarPartitionStillFits() throws Exception {
        var bindings = ReventonBindings.read(mapper);
        String source = "fixed__15023";
        String anchor = "ReventonPart__front_bay";
        var glb = mapper.createObjectNode();
        glb.putArray("nodes").addObject().put("name", source).put("mesh", 0);
        var mesh = glb.putArray("meshes").addObject();
        mesh.putArray("primitives").addObject().put("indices", 0);
        var indices = glb.putArray("accessors").addObject().put("type", "SCALAR");
        int expected = 3 * bindings.triangles().get(source);
        indices.put("count", expected);
        assertTrue(bindings.resolve(glb, Set.of(source)).contains(anchor));
        assertFalse(bindings.resolve(glb, Set.of()).contains(anchor));
        indices.put("count", expected - 3);
        assertFalse(bindings.resolve(glb, Set.of(source)).contains(anchor));
    }
    @Test void pairedLampAnchorsInOlderSavedConfigurationsStillResolve() throws Exception {
        var saved = saved("reventon-workbench-v1");
        var json = (ObjectNode) mapper.readTree(saved.getConfigJson());
        for (var hotspot : json.path("hotspots")) {
            switch (hotspot.path("node").asString()) {
                case "ReventonPart__headlight_left" -> ((ObjectNode) hotspot).put("node", "ReventonPart__headlights");
                case "ReventonPart__taillight_left" -> ((ObjectNode) hotspot).put("node", "ReventonPart__taillights");
            }
        }
        when(saved.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        var result = service.inspect(saved);
        assertEquals("ready", status(result, "configuration"));
        assertEquals("ready", status(result, "bindings"));
        assertEquals("ready", status(result, "actions"));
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

        var unregisteredRuntime = saved("reventon-workbench-v1");
        var unknownPartJson = (ObjectNode) mapper.readTree(unregisteredRuntime.getConfigJson());
        ((ObjectNode) unknownPartJson.path("hotspots").get(1)).put("node", "ReventonPart__unknown");
        when(unregisteredRuntime.getConfigJson()).thenReturn(mapper.writeValueAsString(unknownPartJson));
        var unknownResult = service.inspect(unregisteredRuntime);
        assertEquals("ready", status(unknownResult, "configuration"));
        assertEquals("invalid", status(unknownResult, "bindings"));
        assertEquals("ready", status(unknownResult, "actions"));
        assertNull(unknownResult.facts().independentParts());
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
    @Test void factsComputeExactPartsBytesAndCapabilitiesWithoutFullDiskAudit() throws Exception {
        var typewriter = saved("typewriter-kimi-v1");
        when(repository.findSaved(typewriter.getSlug())).thenReturn(Optional.of(typewriter));
        var typewriterFacts = service.facts(typewriter.getSlug());
        assertEquals(572, typewriterFacts.independentParts());
        assertEquals(26_501_706L, typewriterFacts.resourceBytes());
        assertEquals(service.inspect(typewriter).facts(), typewriterFacts);
        assertTrue(typewriterFacts.capabilities().containsAll(List.of("自由观察", "预设视角", "部件详情", "结构探索", "可逆动作进度", "分步导览", "外观切换")));

        var piano = saved("piano-kimi-v1");
        when(repository.findSaved(piano.getSlug())).thenReturn(Optional.of(piano));
        var pianoFacts = service.facts(piano.getSlug());
        assertEquals(823, pianoFacts.independentParts());
        assertEquals(124_494_732L, pianoFacts.resourceBytes());
        assertEquals(service.inspect(piano).facts(), pianoFacts);

        var reventonService = new AssetHealthService(repository, mapper, VALIDATION.getValidator(), "../public");
        var reventon = saved("reventon-workbench-v1");
        when(repository.findSaved(reventon.getSlug())).thenReturn(Optional.of(reventon));
        var reventonFacts = reventonService.facts(reventon.getSlug());
        assertNull(reventonFacts.independentParts());
        assertTrue(reventonFacts.resourceBytes() > 100_000_000L);
        assertTrue(reventonFacts.capabilities().containsAll(List.of("自由观察", "预设视角", "部件详情", "结构探索", "可逆动作进度", "分步导览", "外观切换")));
        // Reventon has no motion.program, so /facts reads only the manifest JSON and skips the GLB and 75+ resource stats.
        assertEquals(1, reventonService.files().cachedDocuments());
        assertEquals(reventonService.inspect(reventon).facts(), reventonFacts);
    }
    @Test void factsCacheRepeatCallsWithZeroRedundantGlbReadsAndHandleInvalidOrMissing(@TempDir Path dir) throws Exception {
        Path modelDir = Files.createDirectories(dir.resolve("models/demo"));
        byte[] glbJson = "{\"asset\":{\"version\":\"2.0\"},\"scene\":0,\"scenes\":[{\"nodes\":[0]}],\"nodes\":[{\"name\":\"key_0\"}],\"animations\":[{\"name\":\"play\"}]}"
            .getBytes(StandardCharsets.UTF_8);
        int pad = (4 - (glbJson.length % 4)) % 4;
        byte[] paddedJson = new byte[glbJson.length + pad];
        System.arraycopy(glbJson, 0, paddedJson, 0, glbJson.length);
        for (int i = glbJson.length; i < paddedJson.length; i++) paddedJson[i] = ' ';
        byte[] glbBytes = ByteBuffer.allocate(20 + paddedJson.length).order(ByteOrder.LITTLE_ENDIAN)
            .putInt(0x46546c67).putInt(2).putInt(20 + paddedJson.length)
            .putInt(paddedJson.length).putInt(0x4e4f534a).put(paddedJson).array();
        Path glbPath = modelDir.resolve("demo.glb");
        Files.write(glbPath, glbBytes);
        byte[] rigBytes = "{\"version\":1,\"type\":\"piano-sound-path-v1\",\"clip\":\"play\",\"parts\":[{\"id\":\"k0\",\"node\":\"key_0\"}]}"
            .getBytes(StandardCharsets.UTF_8);
        Files.write(modelDir.resolve("rig.json"), rigBytes);
        var sha = MessageDigest.getInstance("SHA-256");
        String glbSha = HexFormat.of().formatHex(sha.digest(glbBytes));
        String rigSha = HexFormat.of().formatHex(sha.digest(rigBytes));
        byte[] manifestBytes = ("""
            {"schemaVersion":1,"version":1,"id":"demo-bundle","entry":"demo.glb",
             "budget":{"maxBytes":1000000,"maxTriangles":1000},
             "provenance":{"author":"test","source":"test","license":"MIT","redistribution":"ok"},
             "files":[
               {"path":"demo.glb","bytes":%d,"sha256":"%s","role":"model"},
               {"path":"rig.json","bytes":%d,"sha256":"%s","role":"motion"}
             ]}
            """.formatted(glbBytes.length, glbSha, rigBytes.length, rigSha)).getBytes(StandardCharsets.UTF_8);
        Files.write(modelDir.resolve("manifest.json"), manifestBytes);
        String manifestSha = HexFormat.of().formatHex(sha.digest(manifestBytes));

        var json = (ObjectNode) mapper.readTree(saved("piano-kimi-v1").getConfigJson());
        json.putArray("hotspots"); json.putArray("guide");
        ((ObjectNode) json.path("source")).putArray("explode");
        json.put("structure", true);
        json.put("structureActionId", "play-action");
        var bundle = (ObjectNode) json.path("source").path("bundle");
        bundle.put("id", "demo-bundle").put("version", 1).put("manifest", "/models/demo/manifest.json").put("sha256", manifestSha);
        ((ObjectNode) json.path("stage")).remove("environmentFile");
        var action = mapper.createObjectNode().put("id", "play-action").put("label", "Play").put("kind", "progress").put("node", "key_0");
        var motion = action.putObject("motion").put("duration", 1.0).put("openLabel", "Open").put("closeLabel", "Close");
        motion.putObject("program").put("type", "piano-sound-path-v1").put("file", "rig.json");
        json.putArray("actions").add(action);

        var localRepo = mock(AssetHealthRepository.class);
        var localService = new AssetHealthService(localRepo, mapper, VALIDATION.getValidator(), dir.toString());
        var product = mock(AssetHealthRepository.SavedProduct.class);
        when(product.getSlug()).thenReturn("demo");
        when(product.getRevision()).thenReturn(1L);
        when(product.getListed()).thenReturn(true);
        when(product.getSchemaVersion()).thenReturn(3);
        when(product.getConfigJson()).thenReturn(mapper.writeValueAsString(json));
        when(localRepo.findSaved("demo")).thenReturn(Optional.of(product));

        var first = localService.facts("demo");
        assertEquals(1, first.independentParts());
        assertEquals(glbBytes.length + rigBytes.length, first.resourceBytes());
        assertEquals(1, localService.cachedFactsCount());

        // Delete the GLB from disk after caching; a repeat unedited call must serve from cache without touching GLB.
        Files.delete(glbPath);
        var second = localService.facts("demo");
        assertSame(first, second);

        // Changing revision invalidates the cache key and recomputes against disk.
        when(product.getRevision()).thenReturn(2L);
        var third = localService.facts("demo");
        assertNotSame(first, third);
        assertNull(third.independentParts());
        assertEquals(2, localService.cachedFactsCount());

        // Invalid config returns fallback facts; missing slug throws 404.
        when(product.getConfigJson()).thenReturn("{");
        var invalid = localService.facts("demo");
        assertEquals("配置不可用", invalid.independentPartsEvidence());
        assertTrue(invalid.capabilities().isEmpty());
        when(localRepo.findSaved("missing")).thenReturn(Optional.empty());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> localService.facts("missing")).getStatusCode().value());
    }
}
