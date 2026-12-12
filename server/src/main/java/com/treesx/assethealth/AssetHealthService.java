package com.treesx.assethealth;

import com.treesx.product.Presentation;
import com.treesx.product.PresentationValidator;
import jakarta.validation.Validator;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import static com.treesx.assethealth.AssetHealthDtos.*;

@Service
@Transactional(readOnly = true)
public class AssetHealthService {
    private static final int FACTS_CACHE_LIMIT = 24;
    private static final List<String> HEADLIGHT_SOURCES =
        List.of("fixed__15651", "fixed__15731", "fixed__16496", "fixed__16801", "fixed__17643", "fixed__19931", "fixed__20434", "fixed__17720");
    private static final List<String> TAILLIGHT_SOURCES =
        List.of("fixed__16416", "fixed__16496", "fixed__16801", "fixed__16957", "fixed__17187", "fixed__16878", "fixed__17415", "fixed__16724", "fixed__21865");
    private static final Map<String, List<String>> REVENTON_RUNTIME_PART_SOURCES = Map.ofEntries(
        Map.entry("ReventonPart__front_hood", List.of("fixed__20159", "fixed__15023", "fixed__22170", "fixed__22247")),
        Map.entry("ReventonPart__front_bumper", List.of("fixed__20159", "fixed__15651", "fixed__15731", "fixed__20664")),
        Map.entry("ReventonPart__rear_bumper", List.of("fixed__20159", "fixed__15731", "fixed__16262", "fixed__19528", "fixed__18190", "fixed__21384")),
        Map.entry("ReventonPart__rear_diffuser", List.of("fixed__15651", "fixed__16339")),
        Map.entry("ReventonPart__side_skirt_left", List.of("fixed__20159", "fixed__15651", "fixed__16416")),
        Map.entry("ReventonPart__side_skirt_right", List.of("fixed__20159", "fixed__15651", "fixed__16416")),
        Map.entry("ReventonPart__headlights", HEADLIGHT_SOURCES),
        Map.entry("ReventonPart__headlight_left", HEADLIGHT_SOURCES),
        Map.entry("ReventonPart__headlight_right", HEADLIGHT_SOURCES),
        Map.entry("ReventonPart__taillights", TAILLIGHT_SOURCES),
        Map.entry("ReventonPart__taillight_left", TAILLIGHT_SOURCES),
        Map.entry("ReventonPart__taillight_right", TAILLIGHT_SOURCES),
        Map.entry("ReventonPart__intake_left", List.of("fixed__20159", "fixed__15651", "fixed__15023", "fixed__15731")),
        Map.entry("ReventonPart__intake_right", List.of("fixed__20159", "fixed__15651", "fixed__15023", "fixed__15731")),
        Map.entry("ReventonPart__windshield", List.of("fixed__15103", "fixed__15331")),
        Map.entry("ReventonPart__quarter_window_left", List.of("fixed__21865", "fixed__15331")),
        Map.entry("ReventonPart__quarter_window_right", List.of("fixed__21865", "fixed__15331")),
        Map.entry("ReventonPart__engine_shroud_left", List.of("fixed__22636")),
        Map.entry("ReventonPart__engine_shroud_right", List.of("fixed__22636")),
        Map.entry("ReventonPart__v12_intake", List.of("fixed__22636", "fixed__21785", "fixed__21144", "fixed__21705", "fixed__18029", "fixed__16262")),
        Map.entry("ReventonPart__v12_block", List.of("fixed__20904", "fixed__21464", "fixed__21305", "fixed__21545", "fixed__20824", "fixed__21064", "fixed__18029")),
        Map.entry("ReventonPart__v12_plumbing", List.of("fixed__18190", "fixed__21384", "fixed__21625", "fixed__21224", "fixed__20744", "fixed__17948")),
        Map.entry("ReventonPart__seat_left", List.of("fixed__18661", "fixed__19691", "fixed__16416", "fixed__18821")),
        Map.entry("ReventonPart__seat_right", List.of("fixed__18661", "fixed__19691", "fixed__16416", "fixed__18821")),
        Map.entry("ReventonPart__steering_cluster", List.of("fixed__18501", "fixed__18661", "fixed__15023", "fixed__16416", "fixed__19851", "fixed__18424", "fixed__18901", "fixed__19061")),
        Map.entry("ReventonPart__cockpit_console", List.of("fixed__18501", "fixed__16262", "fixed__16416", "fixed__19851", "fixed__18424", "fixed__19771", "fixed__19061"))
    );
    private final AssetHealthRepository repository;
    private final ObjectMapper mapper;
    private final Validator validator;
    private final AssetFiles files;
    private final LinkedHashMap<String, CachedFacts> factsCache = new LinkedHashMap<>(32, 0.75f, true);
    private record CachedFacts(Facts facts) {}

    public AssetHealthService(AssetHealthRepository repository, ObjectMapper mapper, Validator validator,
                              @Value("${trees.assets.public-dir:${TREES_PUBLIC_DIR:}}") String publicDirectory) {
        this.repository = repository; this.mapper = mapper; this.validator = validator;
        this.files = new AssetFiles(AssetFiles.publicRoot(Path.of(""), publicDirectory), mapper);
    }
    public Health health(String slug) { return inspect(saved(slug, false)); }
    public Facts facts(String slug) {
        var saved = saved(slug, true);
        String key = saved.getSlug() + ":" + saved.getRevision() + ":" + configHash(saved);
        synchronized (factsCache) {
            var cached = factsCache.get(key);
            if (cached != null) return cached.facts();
        }
        Facts computed = computeFacts(saved);
        synchronized (factsCache) {
            factsCache.put(key, new CachedFacts(computed));
            while (factsCache.size() > FACTS_CACHE_LIMIT) {
                factsCache.remove(factsCache.keySet().iterator().next());
            }
        }
        return computed;
    }
    int cachedFactsCount() { synchronized (factsCache) { return factsCache.size(); } }
    AssetFiles files() { return files; }
    Facts computeFacts(AssetHealthRepository.SavedProduct saved) {
        Presentation p;
        try {
            if (saved.getConfigJson() == null) throw new IllegalArgumentException();
            if (saved.getConfigJson().length() > 1024 * 1024) throw new IllegalArgumentException();
            p = mapper.readValue(saved.getConfigJson(), Presentation.class);
            PresentationValidator.validate(p, validator);
            if (!Integer.valueOf(p.version()).equals(saved.getSchemaVersion())) throw new IllegalArgumentException();
        } catch (RuntimeException e) {
            return new Facts(saved.getSlug(), saved.getRevision(), null, "配置不可用", null, null, null, null, List.of(), null);
        }
        Integer independentParts = null;
        String evidence = "没有已核验的独立部件清单";
        Long bytes = null;
        if (p.source().kind().equals("glb")) {
            try {
                var bundle = manifest(p.source().bundle());
                bytes = bundle.bytes;
                boolean hasProgram = p.actions().stream().anyMatch(a -> a.motion() != null && a.motion().program() != null);
                if (hasProgram) {
                    JsonNode glb = files.glb(files.bundled(p.source().bundle().manifest(), bundle.entry)).json();
                    Set<String> names = GlbNodeInventory.read(glb).names();
                    Set<String> rigParts = programParts(p, bundle, glb);
                    if (rigParts != null && names.containsAll(rigParts)) {
                        independentParts = rigParts.size();
                        evidence = "摘要核验的动作部件表与当前 GLB 节点逐项对应；表示独立语义部件，不是实体制造零件数";
                    }
                }
            } catch (IOException | RuntimeException ignored) {
                // Keep verified configuration facts without inventing unavailable disk metrics.
            }
        }
        return new Facts(saved.getSlug(), saved.getRevision(), independentParts, evidence, p.hotspots().size(),
            p.guide().size(), p.views().size(), p.actions().size(), capabilities(p), bytes);
    }
    private static String configHash(AssetHealthRepository.SavedProduct saved) {
        String payload = (saved.getSchemaVersion() == null ? "" : saved.getSchemaVersion())
            + ":" + (saved.getConfigJson() == null ? "" : saved.getConfigJson());
        try {
            return HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
    private AssetHealthRepository.SavedProduct saved(String slug, boolean listedOnly) {
        return repository.findSaved(slug).filter(p -> !listedOnly || p.getListed())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "未找到该商品"));
    }
    Health inspect(AssetHealthRepository.SavedProduct saved) {
        var checks = new ArrayList<Check>();
        cover(saved.getCover(), checks);
        Presentation p;
        try {
            if (saved.getConfigJson() == null) throw new IllegalArgumentException();
            if (saved.getConfigJson().length() > 1024 * 1024) throw new IllegalArgumentException();
            p = mapper.readValue(saved.getConfigJson(), Presentation.class);
            PresentationValidator.validate(p, validator);
            if (!Integer.valueOf(p.version()).equals(saved.getSchemaVersion())) throw new IllegalArgumentException();
            checks.add(check("configuration", "ready", "已保存配置通过现有版本、引用及动作轨道校验"));
        } catch (RuntimeException e) {
            checks.add(check("configuration", "invalid", "已保存配置无效或缺失，请修复字段、引用及动作轨道"));
            for (String id : List.of("manifest", "resources", "bindings", "actions"))
                checks.add(check(id, "unknown", "配置无效，无法可靠检查"));
            return new Health(saved.getSlug(), saved.getRevision(), "saved", checks,
                new Facts(saved.getSlug(), saved.getRevision(), null, "配置不可用", null, null, null, null, List.of(), null));
        }
        Integer independentParts = null;
        String evidence = "没有已核验的独立部件清单";
        Long bytes = null;
        if (p.source().kind().equals("procedural")) {
            for (String id : List.of("manifest", "resources", "bindings"))
                checks.add(check(id, "unavailable", "程序化样板无静态 GLB 清单，部件真实性由场景预览核验"));
            checks.add(check("actions", "unknown", "动作配置已校验，运行时程序与实际节点需预览核验"));
        } else {
            try {
                var bundle = manifest(p.source().bundle());
                bytes = bundle.bytes;
                checks.add(check("manifest", "ready", "资源清单摘要、包身份、路径和预算一致"));
                boolean present = resources(p, bundle, checks);
                if (present) {
                    JsonNode glb = files.glb(files.bundled(p.source().bundle().manifest(), bundle.entry)).json();
                    var inventory = GlbNodeInventory.read(glb);
                    Set<String> names = inventory.names();
                    Set<String> runtimeNodes = runtimeResolvedNodes(p, names);
                    Set<String> knownBindingNames = new HashSet<>(names);
                    knownBindingNames.addAll(runtimeNodes);
                    var references = references(p);
                    var missing = references.stream().filter(n -> !knownBindingNames.contains(n)).sorted().toList();
                    long runtimeMatched = references.stream()
                        .filter(n -> !names.contains(n) && runtimeNodes.contains(n))
                        .count();
                    var bindingDetails = new ArrayList<String>();
                    bindingDetails.add("已匹配 " + (references.size() - missing.size()) + "/" + references.size() + " 个配置引用节点");
                    bindingDetails.add("按 GLTFLoader 命名规则核验默认场景可达节点，含场景根对象");
                    if (runtimeMatched > 0) bindingDetails.add("含 " + runtimeMatched + " 个 reventon-v1 运行时拆分节点（对应静态源网格已核验存在）");
                    if (inventory.motionGroups() > 0) bindingDetails.add("当前 GLB 中 " + inventory.motionGroups() + " 个已标注运动组包含真实网格；运动组数不是独立零件数");
                    bindingDetails.addAll(missing);
                    String bindingStatus = missing.isEmpty() ? "ready" : uncertain(inventory, missing) ? "unknown" : "invalid";
                    checks.add(new Check("bindings", bindingStatus,
                        missing.isEmpty() ? "热点、动作及轨道节点均对应当前 GLB 的运行时名称" : bindingStatus.equals("unknown")
                            ? "当前静态清单无法证明部分运行时节点映射，请通过加载预览核验" : "配置引用了当前 GLB 中不存在的节点", List.copyOf(bindingDetails)));
                    try {
                        Set<String> rigParts = programParts(p, bundle, glb);
                        if (rigParts != null) {
                            if (names.containsAll(rigParts)) {
                                independentParts = rigParts.size();
                                evidence = "摘要核验的动作部件表与当前 GLB 节点逐项对应；表示独立语义部件，不是实体制造零件数";
                            }
                        }
                        var actionNodes = actionReferences(p);
                        if (rigParts != null) actionNodes.addAll(rigParts);
                        var missingActions = actionNodes.stream().filter(n -> !names.contains(n)).toList();
                        String actionStatus = missingActions.isEmpty() ? "ready" : uncertain(inventory, missingActions) ? "unknown" : "invalid";
                        checks.add(check("actions", actionStatus,
                            missingActions.isEmpty() ? "动作契约、节点及程序摘要已核验；完整资源语义与实际运动效果仍需预览" : actionStatus.equals("unknown")
                                ? "动作配置已校验，部分运行时节点映射尚待加载预览核验" : "动作引用缺失节点，请检查绑定"));
                    } catch (IOException | RuntimeException e) {
                        checks.add(check("actions", "invalid", "动作程序资源缺失、摘要无效或与当前模型不一致"));
                    }
                } else {
                    checks.add(check("bindings", "unknown", "资源未就绪，无法检查实际 GLB 节点"));
                    checks.add(check("actions", "unknown", "动作配置已校验，资源未就绪，无法验证绑定"));
                }
            } catch (IOException e) {
                remaining(checks, "unavailable", "本机静态资源不可读，无法完成资产核验");
            } catch (RuntimeException e) {
                remaining(checks, "invalid", "资源清单、路径、摘要或 GLB 结构无效");
            }
        }
        var facts = new Facts(saved.getSlug(), saved.getRevision(), independentParts, evidence, p.hotspots().size(),
            p.guide().size(), p.views().size(), p.actions().size(), capabilities(p), bytes);
        return new Health(saved.getSlug(), saved.getRevision(), "saved", List.copyOf(checks), facts);
    }
    private static Check check(String id, String status, String message) { return new Check(id, status, message, List.of()); }
    private static void remaining(List<Check> checks, String status, String message) {
        boolean failureRecorded = false;
        for (String id : List.of("manifest", "resources", "bindings", "actions")) {
            if (checks.stream().noneMatch(c -> c.id().equals(id))) {
                checks.add(check(id, failureRecorded ? "unknown" : status,
                    failureRecorded ? "上游资源未通过核验，无法完成此项检查" : message));
                failureRecorded = true;
            }
        }
    }
    private void cover(String cover, List<Check> checks) {
        if (cover == null || cover.isBlank()) { checks.add(check("cover", "missing", "尚未配置封面")); return; }
        try {
            Path path = files.local(cover);
            checks.add(check("cover", Files.size(path) > 0 ? "ready" : "missing", "已配置封面文件存在性检查（不代表画面验收）"));
        } catch (IllegalArgumentException e) { checks.add(check("cover", "invalid", "封面路径须位于静态资源目录内")); }
        catch (IOException e) { checks.add(check("cover", files.rootAvailable() ? "missing" : "unavailable", "封面文件缺失或静态目录不可读")); }
    }
    private record Entry(String path, long bytes, String sha256, String role) {}
    private record Bundle(String entry, List<Entry> entries, long bytes) {}
    private Bundle manifest(Presentation.Bundle reference) throws IOException {
        var document = files.json(files.local(reference.manifest()));
        if (!document.sha256().equals(reference.sha256())) throw new IllegalArgumentException();
        var json = document.json();
        if (integer(json.path("schemaVersion")) != 1 || integer(json.path("version")) != reference.version()
            || !string(json.path("id")).equals(reference.id())) throw new IllegalArgumentException();
        String entry = string(json.path("entry")); AssetFiles.relative(entry);
        var entries = new ArrayList<Entry>(); var paths = new HashSet<String>(); long total = 0;
        var list = json.path("files");
        if (!list.isArray() || list.isEmpty() || list.size() > 4096) throw new IllegalArgumentException();
        for (var item : list) {
            String path = string(item.path("path")); AssetFiles.relative(path);
            long size = integer(item.path("bytes")); String sha = string(item.path("sha256"));
            String role = string(item.path("role"));
            if (!paths.add(path) || !sha.matches("[a-f0-9]{64}") || !List.of("model", "texture", "environment", "motion").contains(role))
                throw new IllegalArgumentException();
            total = Math.addExact(total, size); entries.add(new Entry(path, size, sha, role));
        }
        if (entries.stream().noneMatch(e -> e.path.equals(entry) && e.role.equals("model") && entry.endsWith(".glb"))
            || total > integer(json.path("budget").path("maxBytes"))) throw new IllegalArgumentException();
        integer(json.path("budget").path("maxTriangles"));
        for (String field : List.of("author", "source", "license", "redistribution")) string(json.path("provenance").path(field));
        return new Bundle(entry, List.copyOf(entries), total);
    }
    private boolean resources(Presentation p, Bundle bundle, List<Check> checks) throws IOException {
        var issues = new ArrayList<String>();
        for (var entry : bundle.entries) {
            try {
                if (Files.size(files.bundled(p.source().bundle().manifest(), entry.path)) != entry.bytes)
                    issues.add(entry.path + "：字节数不符");
            } catch (IOException e) { issues.add(entry.path + "：文件缺失或不可读"); }
        }
        if (p.stage().environmentFile() != null && bundle.entries.stream()
            .noneMatch(e -> e.path.equals(p.stage().environmentFile()) && e.role.equals("environment")))
            issues.add("舞台环境资源未在清单中登记");
        checks.add(new Check("resources", issues.isEmpty() ? "ready" : "missing",
            issues.isEmpty() ? "清单文件均存在且字节数一致；模型和贴图完整 SHA-256 由加载预览核验" : "清单资源缺失或大小不符", List.copyOf(issues)));
        return issues.isEmpty();
    }
    private static Set<String> runtimeResolvedNodes(Presentation p, Set<String> glbNames) {
        if (!"reventon-v1".equals(p.source().adapter())) return Set.of();
        var resolved = new HashSet<String>();
        for (var entry : REVENTON_RUNTIME_PART_SOURCES.entrySet()) {
            if (glbNames.containsAll(entry.getValue())) resolved.add(entry.getKey());
        }
        return Set.copyOf(resolved);
    }
    private static boolean uncertain(GlbNodeInventory inventory, List<String> missing) {
        // A genuinely absent reference remains invalid even when another reference is ambiguous.
        return missing.stream().allMatch(inventory::uncertain);
    }
    private static Set<String> references(Presentation p) {
        var nodes = new HashSet<String>();
        p.hotspots().forEach(h -> nodes.add(h.node()));
        p.source().explode().forEach(e -> nodes.add(e.node()));
        nodes.addAll(actionReferences(p));
        return nodes;
    }
    private static Set<String> actionReferences(Presentation p) {
        var nodes = new HashSet<String>();
        p.actions().forEach(a -> {
            nodes.add(a.node());
            if (a.motion() != null && a.motion().tracks() != null) a.motion().tracks().forEach(t -> nodes.add(t.node()));
        });
        return nodes;
    }
    private Set<String> programParts(Presentation p, Bundle bundle, JsonNode glb) throws IOException {
        var programs = p.actions().stream().filter(a -> a.motion() != null && a.motion().program() != null).toList();
        if (programs.isEmpty()) return null;
        var program = programs.get(0).motion().program();
        var entry = bundle.entries.stream().filter(e -> e.path.equals(program.file()) && e.role.equals("motion"))
            .findFirst().orElseThrow(IllegalArgumentException::new);
        var document = files.json(files.bundled(p.source().bundle().manifest(), entry.path));
        if (document.bytes() != entry.bytes || !document.sha256().equals(entry.sha256)) throw new IllegalArgumentException();
        var rig = document.json();
        if (integer(rig.path("version")) != 1 || !string(rig.path("type")).equals(program.type())) throw new IllegalArgumentException();
        var parts = rig.path("parts"); var nodes = new HashSet<String>(); var ids = new HashSet<String>();
        if (!parts.isArray() || parts.isEmpty() || parts.size() > 4096) throw new IllegalArgumentException();
        for (var part : parts) {
            if (!nodes.add(string(part.path("node"))) || !part.has("id") || !ids.add(part.path("id").toString())) throw new IllegalArgumentException();
        }
        if (program.type().equals("typewriter-layout-v1")) {
            for (var action : p.actions()) if (action.behavior() != null && action.behavior().type().equals("typewriter-strike")) {
                var groups = new HashSet<String>(); boolean keyBound = false;
                for (var part : parts) if (part.path("index").asInt(-1) == action.behavior().index()) {
                    String group = string(part.path("group")); groups.add(group);
                    if (group.equals("keys") && action.node().equals(string(part.path("node")))) keyBound = true;
                }
                if (!keyBound || !groups.containsAll(List.of("levers", "typebars"))) throw new IllegalArgumentException();
            }
        }
        if (program.type().equals("piano-sound-path-v1")) {
            String clip = string(rig.path("clip")); boolean found = false;
            for (var animation : glb.path("animations")) if (clip.equals(animation.path("name").asString())) found = true;
            if (!found) throw new IllegalArgumentException();
        }
        return nodes;
    }
    private static String string(JsonNode node) {
        if (!node.getNodeType().name().equals("STRING") || node.asString().isBlank()) throw new IllegalArgumentException();
        return node.asString();
    }
    private static long integer(JsonNode node) {
        if (!node.isIntegralNumber() || !node.canConvertToLong() || node.asLong() < 1) throw new IllegalArgumentException();
        return node.asLong();
    }
    private static List<String> capabilities(Presentation p) {
        var result = new ArrayList<String>(); result.add("自由观察");
        if (p.views().size() > 1) result.add("预设视角");
        if (!p.hotspots().isEmpty()) result.add("部件详情");
        if (p.structure()) result.add("结构探索");
        if (p.actions().stream().anyMatch(a -> a.kind().equals("progress"))) result.add("可逆动作进度");
        if (!p.guide().isEmpty()) result.add("分步导览");
        if (p.finishes().size() > 1) result.add("外观切换");
        return List.copyOf(result);
    }
}
