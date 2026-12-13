package com.treesx.assethealth;

import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Generated from the same index partitions used by the display adapter. */
record ReventonBindings(Map<String, Integer> triangles, Map<String, List<String>> parts) {
    static ReventonBindings read(ObjectMapper mapper) throws IOException {
        try (var input = new ClassPathResource("asset-health/reventon-sources.json").getInputStream()) {
            return mapper.readValue(input, ReventonBindings.class);
        }
    }

    Set<String> resolve(JsonNode glb, Set<String> reachable) {
        var matched = new HashSet<String>();
        for (var node : glb.path("nodes")) {
            String name = GlbNodeInventory.runtimeName(node.path("name").asString(""));
            Integer expected = triangles.get(name);
            if (expected == null || !reachable.contains(name)) continue;
            var primitives = glb.path("meshes").path(node.path("mesh").asInt(-1)).path("primitives");
            if (!primitives.isArray() || primitives.size() != 1) continue;
            var primitive = primitives.get(0);
            if (primitive.path("mode").asInt(4) != 4) continue;
            var index = glb.path("accessors").path(primitive.path("indices").asInt(-1));
            if ("SCALAR".equals(index.path("type").asString("")) && index.path("count").asLong(-1) == 3L * expected)
                matched.add(name);
        }
        var resolved = new HashSet<String>();
        parts.forEach((name, meshes) -> {
            if (!meshes.isEmpty() && matched.containsAll(meshes)) resolved.add(name);
        });
        return Set.copyOf(resolved);
    }
}
