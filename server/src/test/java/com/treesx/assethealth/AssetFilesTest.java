package com.treesx.assethealth;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class AssetFilesTest {
    @TempDir Path root;
    @Test void rootSelectionSupportsRepositoryAndServerWorkingDirectoriesAndExplicitOverride() throws Exception {
        Path publicRoot = Files.createDirectory(root.resolve("public"));
        Path serverRoot = Files.createDirectory(root.resolve("server"));
        assertEquals(publicRoot, AssetFiles.publicRoot(root, ""));
        assertEquals(publicRoot, AssetFiles.publicRoot(serverRoot, ""));
        assertEquals(root.resolve("custom"), AssetFiles.publicRoot(root, "custom"));
        var assets = new AssetFiles(AssetFiles.publicRoot(root.resolve("elsewhere"), ""), new ObjectMapper());
        assertTrue(assets.rootAvailable());
        assertFalse(new AssetFiles(root.resolve("missing"), new ObjectMapper()).rootAvailable());
    }
    @Test void pathsRejectTraversalEncodingAbsoluteFilesAndEmptySegments() throws Exception {
        var assets = new AssetFiles(root, new ObjectMapper());
        Files.writeString(root.resolve("valid.json"), "{}");
        assertEquals(root.resolve("valid.json").toRealPath(), assets.local("/valid.json"));
        for (String path : new String[]{"/../secret", "/a/../../secret", "/%2e%2e/secret", "/a\\secret", "//host/secret", "C:/secret", "/a/./secret"})
            assertThrows(IllegalArgumentException.class, () -> assets.local(path), path);
        assertThrows(IllegalArgumentException.class, () -> assets.bundled("/valid.json", "../secret"));
    }
    @Test void jsonCacheTracksMtimeAndRemainsBounded() throws Exception {
        var assets = new AssetFiles(root, new ObjectMapper());
        Path document = root.resolve("small.json"); Files.writeString(document, "{\"v\":1}");
        var first = assets.json(document); assertSame(first, assets.json(document));
        Files.writeString(document, "{\"v\":2}"); Files.setLastModifiedTime(document, FileTime.fromMillis(System.currentTimeMillis() + 2000));
        var second = assets.json(document); assertNotSame(first, second); assertNotEquals(first.sha256(), second.sha256());
        for (int i = 0; i < 28; i++) { Path path = root.resolve(i + ".json"); Files.writeString(path, "{}"); assets.json(path); }
        assertEquals(24, assets.cachedDocuments());
    }
    @Test void glbRejectsUnboundedJsonChunkBeforeAllocation() throws Exception {
        var assets = new AssetFiles(root, new ObjectMapper());
        Path path = root.resolve("huge.glb");
        var header = ByteBuffer.allocate(20).order(ByteOrder.LITTLE_ENDIAN)
            .putInt(0x46546c67).putInt(2).putInt(20).putInt(Integer.MAX_VALUE).putInt(0x4e4f534a);
        Files.write(path, header.array());
        assertThrows(IllegalArgumentException.class, () -> assets.glb(path));
        Files.write(root.resolve("huge.json"), new byte[2 * 1024 * 1024 + 1]);
        assertThrows(IllegalArgumentException.class, () -> assets.json(root.resolve("huge.json")));
    }
}
