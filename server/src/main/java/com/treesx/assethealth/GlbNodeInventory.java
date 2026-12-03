package com.treesx.assethealth;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;

/** Evidence for names created by Three's GLTFLoader, rather than raw authoring names alone. */
record GlbNodeInventory(Set<String> names, Set<String> ambiguous, Set<String> aliases, boolean sceneKnown, int motionGroups) {
    private static final String JS_WHITESPACE = "[\\t\\n\\u000b\\f\\r \\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]";

    // Mirrors PropertyBinding.sanitizeNodeName in the project's installed Three GLTFLoader.
    static String runtimeName(String original) {
        return original.replaceAll(JS_WHITESPACE, "_").replaceAll("[\\[\\].:/]", "");
    }
    static GlbNodeInventory read(JsonNode glb) {
        JsonNode nodes = glb.path("nodes"), scenes = glb.path("scenes");
        if (!nodes.isArray() || !scenes.isArray() || scenes.isEmpty())
            return new GlbNodeInventory(Set.of(), Set.of(), Set.of(), false, 0);
        int sceneIndex = glb.path("scene").asInt(0);
        if (sceneIndex < 0 || sceneIndex >= scenes.size()) throw new IllegalArgumentException("GLB 默认场景无效");
        var defaultScene = scenes.get(sceneIndex);
        var names = new HashSet<String>(); var ambiguous = new HashSet<String>(); var aliases = new HashSet<String>();
        var globalNames = new HashMap<String, Integer>();
        // Scene and node names share the loader's global namespace, including other scenes.
        for (var scene : scenes) countName(globalNames, scene);
        for (var node : nodes) countName(globalNames, node);
        globalNames.forEach((name, count) -> { if (count > 1) ambiguous.add(name); });
        attachmentCollisions(glb, nodes, globalNames.keySet(), ambiguous, aliases);
        // GLTFLoader uses a plain JS object and `in`, so inherited property names are not ordinary first names.
        for (String name : Set.of("constructor", "__proto__", "toString", "toLocaleString", "valueOf",
                "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "__defineGetter__", "__defineSetter__",
                "__lookupGetter__", "__lookupSetter__")) if (globalNames.containsKey(name)) ambiguous.add(name);
        var pending = new ArrayDeque<Integer>(); var reachable = new HashSet<Integer>();
        enqueue(defaultScene.path("nodes"), nodes.size(), pending);
        while (!pending.isEmpty()) {
            int index = pending.removeFirst();
            if (!reachable.add(index)) continue;
            enqueue(nodes.get(index).path("children"), nodes.size(), pending);
        }
        addName(names, aliases, defaultScene);
        int motionGroups = 0;
        var motionIds = new HashMap<String, Integer>();
        for (int index : reachable) {
            var node = nodes.get(index); addName(names, aliases, node);
            if (node.path("extras").has("reventon_motion_id")) {
                String id = node.path("extras").path("reventon_motion_id").asString("");
                String name = node.path("name").asString("");
                if (id.isBlank() || name.isBlank() || !hasMesh(index, nodes, glb.path("meshes"))) {
                    if (!name.isBlank()) ambiguous.add(runtimeName(name));
                } else {
                    motionIds.merge(id, 1, Integer::sum); motionGroups++;
                }
            }
        }
        for (int index : reachable) {
            var node = nodes.get(index);
            String id = node.path("extras").path("reventon_motion_id").asString("");
            if (motionIds.getOrDefault(id, 0) > 1) ambiguous.add(runtimeName(node.path("name").asString("")));
        }
        // An explicit Foo_1 may collide with a suffix generated from duplicate Foo names.
        names.removeIf(name -> collision(ambiguous, name));
        return new GlbNodeInventory(Set.copyOf(names), Set.copyOf(ambiguous), Set.copyOf(aliases), true, motionGroups);
    }
    boolean uncertain(String reference) {
        return !sceneKnown || collision(aliases, reference) || collision(ambiguous, reference);
    }
    private static boolean collision(Set<String> ambiguous, String reference) {
        if (ambiguous.contains(reference)) return true;
        // The loader's generated collision suffix cannot prove which original object was intended.
        return ambiguous.stream().anyMatch(base -> reference.startsWith(base + "_")
            && reference.substring(base.length() + 1).matches("[0-9]+"));
    }
    private static void countName(Map<String, Integer> counts, JsonNode object) {
        String name = object.path("name").asString("");
        if (!name.isBlank()) counts.merge(runtimeName(name), 1, Integer::sum);
    }
    private static void addName(Set<String> names, Set<String> aliases, JsonNode object) {
        String name = object.path("name").asString("");
        if (!name.isBlank()) {
            String runtime = runtimeName(name); names.add(runtime);
            if (!runtime.equals(name)) aliases.add(name);
        }
    }
    private static void attachmentCollisions(JsonNode glb, JsonNode nodes, Set<String> namedObjects,
                                              Set<String> ambiguous, Set<String> aliases) {
        JsonNode meshes = glb.path("meshes");
        for (int i = 0; i < meshes.size(); i++) {
            String meshName = runtimeName(meshes.get(i).path("name").asString("mesh_" + i));
            boolean used = false, reservedByEveryOwner = true;
            for (var node : nodes) if (node.path("mesh").asInt(-1) == i) {
                used = true;
                reservedByEveryOwner &= meshName.equals(runtimeName(node.path("name").asString("")));
            }
            // Unnamed nodes can inherit attachment names; keep those candidates unknown until loaded.
            if (used) aliases.add(meshName);
            // A named owner reserves its name before creating its own mesh; cross-owner attachment names are uncertain.
            if (used && !reservedByEveryOwner && namedObjects.contains(meshName)) ambiguous.add(meshName);
        }
        for (var camera : glb.path("cameras")) {
            String name = camera.path("name").asString("");
            if (!name.isEmpty()) aliases.add(runtimeName(name));
            if (!name.isEmpty() && namedObjects.contains(runtimeName(name))) ambiguous.add(runtimeName(name));
        }
        JsonNode lights = glb.path("extensions").path("KHR_lights_punctual").path("lights");
        for (int i = 0; i < lights.size(); i++) {
            String name = runtimeName(lights.get(i).path("name").asString("light_" + i));
            aliases.add(name);
            if (namedObjects.contains(name)) ambiguous.add(name);
        }
    }
    private static void enqueue(JsonNode list, int nodeCount, ArrayDeque<Integer> queue) {
        if (list.isMissingNode()) return;
        if (!list.isArray()) throw new IllegalArgumentException("GLB 场景节点表无效");
        for (var value : list) {
            if (!value.isIntegralNumber() || !value.canConvertToInt() || value.asInt() < 0 || value.asInt() >= nodeCount)
                throw new IllegalArgumentException("GLB 子节点索引无效");
            queue.add(value.asInt());
        }
    }
    private static boolean hasMesh(int start, JsonNode nodes, JsonNode meshes) {
        var pending = new ArrayDeque<Integer>(); var visited = new HashSet<Integer>(); pending.add(start);
        while (!pending.isEmpty()) {
            int index = pending.removeFirst(); if (!visited.add(index)) continue;
            var node = nodes.get(index);
            var mesh = node.path("mesh");
            if (mesh.isIntegralNumber() && mesh.canConvertToInt() && mesh.asInt() >= 0 && mesh.asInt() < meshes.size()
                && meshes.get(mesh.asInt()).path("primitives").isArray() && !meshes.get(mesh.asInt()).path("primitives").isEmpty()) return true;
            enqueue(node.path("children"), nodes.size(), pending);
        }
        return false;
    }
}
