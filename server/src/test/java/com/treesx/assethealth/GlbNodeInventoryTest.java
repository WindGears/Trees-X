package com.treesx.assethealth;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class GlbNodeInventoryTest {
    private final ObjectMapper mapper = new ObjectMapper();
    @Test void namesFollowInstalledThreeSanitizerAndDefaultSceneReachability() {
        var inventory = GlbNodeInventory.read(mapper.readTree("""
            {"scene":0,"scenes":[{"name":"Reventon / Studio Validation","nodes":[0]}],
             "nodes":[{"name":"Motion / Door -1","extras":{"reventon_motion_id":"door_-1"},"children":[1]},
                      {"name":"Actual mesh","mesh":0},{"name":"Unreachable"}],
             "meshes":[{"primitives":[{}]}]}
            """));
        assertTrue(inventory.names().contains("Reventon__Studio_Validation"));
        assertTrue(inventory.names().contains("Motion__Door_-1"));
        assertTrue(inventory.names().contains("Actual_mesh"));
        assertFalse(inventory.names().contains("Unreachable")); assertEquals(1, inventory.motionGroups());
        assertTrue(inventory.uncertain("Motion / Door -1"));
        assertFalse(inventory.uncertain("DefinitelyAbsent"));
        assertEquals("ab_c", GlbNodeInventory.runtimeName("a[b].:/\tc"));
    }
    @Test void generatedSuffixCollisionCannotProveExplicitName() {
        var inventory = GlbNodeInventory.read(mapper.readTree("""
            {"scenes":[{"nodes":[0,1,2]}],"nodes":[{"name":"Door/1"},{"name":"Door.1"},{"name":"Door1_1"}]}
            """));
        assertTrue(inventory.uncertain("Door1_1")); assertFalse(inventory.names().contains("Door1_1"));
    }
    @Test void attachmentNamesCanCollideButOwnMeshIsReservedAfterNode() {
        var inventory = GlbNodeInventory.read(mapper.readTree("""
            {"scenes":[{"nodes":[0,1,2,3]}],
             "nodes":[{"name":"Own","mesh":0},{"name":"Other","mesh":1},{"name":"Conflict"},{"name":"Camera"}],
             "meshes":[{"name":"Own","primitives":[{}]},{"name":"Conflict","primitives":[{}]}],
             "cameras":[{"name":"Camera"}]}
            """));
        assertTrue(inventory.names().contains("Own")); assertFalse(inventory.names().contains("Conflict"));
        assertTrue(inventory.uncertain("Conflict")); assertTrue(inventory.uncertain("Camera"));
    }
    @Test void unnamedNodeAttachmentNameIsUnprovenRatherThanMissing() {
        var inventory = GlbNodeInventory.read(mapper.readTree("""
            {"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[{}]}]}
            """));
        assertFalse(inventory.names().contains("mesh_0")); assertTrue(inventory.uncertain("mesh_0"));
        assertTrue(inventory.uncertain("mesh_0_1")); assertFalse(inventory.uncertain("not-in-current-glb"));
    }
    @Test void sanitizerCollisionAndGeneratedSuffixDoNotInventAnAliasBinding() {
        var inventory = GlbNodeInventory.read(mapper.readTree("""
            {"scenes":[{"nodes":[0,1]}],"nodes":[{"name":"Door/1"},{"name":"Door.1"}]}
            """));
        assertFalse(inventory.names().contains("Door1")); assertTrue(inventory.uncertain("Door1"));
        assertTrue(inventory.uncertain("Door1_1")); assertFalse(inventory.names().contains("Door1_1"));
    }
    @Test void automotiveMotionGroupMustHaveActualMeshDescendant() {
        var inventory = GlbNodeInventory.read(mapper.readTree("""
            {"scenes":[{"nodes":[0]}],"nodes":[{"name":"Motion / Empty", "extras":{"reventon_motion_id":"empty"}}]}
            """));
        assertEquals(0, inventory.motionGroups()); assertFalse(inventory.names().contains("Motion__Empty"));
        assertTrue(inventory.uncertain("Motion__Empty"));
    }
    @Test void missingSceneCannotProveRawNamesAreReachableRuntimeObjects() {
        var inventory = GlbNodeInventory.read(mapper.readTree("{\"nodes\":[{\"name\":\"Some part\"}]}"));
        assertFalse(inventory.sceneKnown()); assertTrue(inventory.names().isEmpty());
        assertTrue(inventory.uncertain("Some_part"));
    }
}
