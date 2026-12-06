package com.treesx.assethealth;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.FileTime;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Only small JSON documents and GLB JSON chunks are read; model binary buffers never enter heap. */
final class AssetFiles {
    private static final int JSON_LIMIT = 2 * 1024 * 1024;
    private static final int GLB_JSON_LIMIT = 8 * 1024 * 1024;
    private final Path root;
    private final ObjectMapper mapper;
    private final LinkedHashMap<Path, Cached> cache = new LinkedHashMap<>(16, 0.75f, true);
    record Document(JsonNode json, String sha256, long bytes) {}
    private record Cached(FileTime modified, FileTime created, long size, boolean glb, Document document) {}

    AssetFiles(Path root, ObjectMapper mapper) {
        this.root = root.toAbsolutePath().normalize(); this.mapper = mapper;
    }
    static Path publicRoot(Path cwd, String configured) {
        if (configured != null && !configured.isBlank()) return cwd.resolve(configured).toAbsolutePath().normalize();
        Path local = cwd.resolve("public").toAbsolutePath().normalize();
        if (Files.isDirectory(local)) return local;
        Path parent = cwd.resolve("../public").toAbsolutePath().normalize();
        return Files.isDirectory(parent) ? parent : local;
    }
    boolean rootAvailable() { return Files.isDirectory(root) && Files.isReadable(root); }
    static void relative(String path) {
        if (path == null || !path.matches("[a-zA-Z0-9_.\\-/]+")) throw new IllegalArgumentException("资源路径格式无效");
        for (String part : path.split("/", -1))
            if (part.isEmpty() || part.equals(".") || part.equals("..")) throw new IllegalArgumentException("资源路径越界");
    }
    Path local(String path) throws IOException {
        if (path == null || !path.startsWith("/")) throw new IllegalArgumentException("资源须使用同源路径");
        relative(path.substring(1));
        Path actualRoot = root.toRealPath();
        Path target = actualRoot.resolve(path.substring(1)).normalize();
        if (!target.startsWith(actualRoot)) throw new IllegalArgumentException("资源路径越界");
        Path actual = target.toRealPath();
        if (!actual.startsWith(actualRoot)) throw new IllegalArgumentException("资源链接越界");
        if (!Files.isRegularFile(actual)) throw new IOException("资源不是文件");
        return actual;
    }
    Path bundled(String manifest, String relative) throws IOException {
        relative(relative);
        return local(manifest.substring(0, manifest.lastIndexOf('/') + 1) + relative);
    }
    Document json(Path path) throws IOException { return read(path, false); }
    Document glb(Path path) throws IOException { return read(path, true); }
    synchronized int cachedDocuments() { return cache.size(); }
    private synchronized Document read(Path path, boolean glb) throws IOException {
        var attrs = Files.readAttributes(path, BasicFileAttributes.class);
        var previous = cache.get(path);
        if (previous != null && previous.glb == glb && previous.size == attrs.size()
            && previous.modified.equals(attrs.lastModifiedTime()) && previous.created.equals(attrs.creationTime()))
            return previous.document;
        byte[] bytes;
        if (glb) {
            try (var channel = FileChannel.open(path, StandardOpenOption.READ)) {
                ByteBuffer header = ByteBuffer.allocate(20).order(ByteOrder.LITTLE_ENDIAN);
                readFully(channel, header); header.flip();
                if (header.getInt() != 0x46546c67 || header.getInt() != 2 || Integer.toUnsignedLong(header.getInt()) != attrs.size())
                    throw new IllegalArgumentException("GLB 文件头无效");
                long length = Integer.toUnsignedLong(header.getInt());
                if (header.getInt() != 0x4e4f534a || length < 2 || length > GLB_JSON_LIMIT || length > attrs.size() - 20)
                    throw new IllegalArgumentException("GLB JSON 长度无效或超过检查上限");
                ByteBuffer json = ByteBuffer.allocate((int) length); readFully(channel, json); bytes = json.array();
            }
        } else {
            if (attrs.size() > JSON_LIMIT) throw new IllegalArgumentException("JSON 资源超过检查上限");
            try (var input = Files.newInputStream(path)) { bytes = input.readNBytes(JSON_LIMIT + 1); }
            if (bytes.length > JSON_LIMIT) throw new IllegalArgumentException("JSON 资源超过检查上限");
        }
        var document = new Document(mapper.readTree(bytes), digest(bytes), bytes.length);
        cache.put(path, new Cached(attrs.lastModifiedTime(), attrs.creationTime(), attrs.size(), glb, document));
        // Twenty-four entries keep multiple exhibit manifests, motion rigs, and GLB JSON chunks warm without unbounded heap growth.
        while (cache.size() > 24) cache.remove(cache.keySet().iterator().next());
        return document;
    }
    private static void readFully(FileChannel channel, ByteBuffer buffer) throws IOException {
        while (buffer.hasRemaining()) if (channel.read(buffer) < 0) throw new IOException("资源读取不完整");
    }
    private static String digest(byte[] bytes) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
