"""Create the local, scrub-ready review file from the verified exhibition poses."""
from pathlib import Path
import hashlib
import json
import bpy
from mathutils import Quaternion, Vector

root = Path(__file__).resolve().parents[2] / "artifacts/graduation/models/reventon"
src = root / "fitted-study.glb"
meta = json.loads((root / "fitted-study.json").read_text(encoding="utf8"))
assert hashlib.sha256(src.read_bytes()).hexdigest() == meta["geometrySHA"]
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(
    filepath=str(src), merge_vertices=False, import_shading="NORMALS"
) == {"FINISHED"}
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == "MESH"]
triangles = sum(len(o.data.loop_triangles) for o in meshes)
assert len(meshes) == meta["meshes"] and triangles == meta["fittedTriangles"]
assert len(meta["owners"]) == 40 and len(meta["layers"]) == 101
assert len(meta["poses"]) == 401
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
scene.render.fps = 50
scene.frame_start, scene.frame_end = 1, len(meta["poses"])
scene.unit_settings.system = "METRIC"
scene["source_sha256"] = meta["hash"]
scene["geometry_sha256"] = meta["geometrySHA"]
scene["说明"] = "本地结构校核副本。颜色区分部件，未包含原贴图。按关键帧核对姿态，实际连续插值以网页为准。"
for frame, text in [(1, "装配"), (101, "双门开启"), (201, "双门闭合"),
                    (301, "完全展开"), (401, "复原")]:
    scene.timeline_markers.new(text, frame=frame)
for title in meta["owners"]:
    assembly = scene.objects[title]
    assert assembly.type == "EMPTY"
    assembly.empty_display_size = 0.005

def pose(s):
    # Y-up to Blender Z-up. The imported parts are placed at their own centres.
    x, y, z, qx, qy, qz, w = s
    return Vector((x, -z, y)), Quaternion((w, qx, -qz, qy)).normalized()

animated = 0
for layer in meta["layers"]:
    obj = scene.objects[layer["name"]]
    assert obj.type == "EMPTY" and obj.parent and len(obj.children) > 0
    obj.empty_display_size = 0.003
    obj["group_key"] = layer["label"]
    obj.rotation_mode = "QUATERNION"
    samples = layer["samples"]
    assert len(samples) == scene.frame_end
    assert (obj.location - pose(samples[0])[0]).length < 1e-5
    if all(t == samples[0] for t in samples):
        continue
    animated += 1
    prev = None
    for i, sample in enumerate(samples):
        # Omit runs of equal keys, preserving both ends of each dwell.
        if 0 < i < len(samples) - 1 and samples[i-1] == sample == samples[i+1]:
            continue
        loc, q = pose(sample)
        if prev is not None and prev.dot(q) < 0:
            q.negate()
        obj.location, obj.rotation_quaternion = loc, q
        obj.keyframe_insert(data_path="location", frame=i+1)
        obj.keyframe_insert(data_path="rotation_quaternion", frame=i+1)
        prev = q
assert animated == 95
max_error = 0
min_dot = 1
for i in range(scene.frame_end):
    scene.frame_set(i+1)
    for layer in meta["layers"]:
        obj = scene.objects[layer["name"]]
        loc, q = pose(layer["samples"][i])
        max_error = max(max_error, (obj.matrix_world.translation - loc).length)
        min_dot = min(min_dot, abs(q.dot(obj.matrix_world.to_quaternion())))
assert max_error < 0.00001 and min_dot > 0.99999, (max_error, min_dot)
scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        view = area.spaces.active
        view.region_3d.view_distance = 7.5
        view.region_3d.view_location = (0, 0, 0.6)
        view.region_3d.view_rotation = Vector((5, -7, -3)).to_track_quat("-Z", "Y")
        view.shading.color_type = "MATERIAL"
        view.shading.show_cavity = True
        view.overlay.show_extras = False
bpy.context.preferences.filepaths.save_version = 0
report = dict(blender=bpy.app.version_string, meshes=len(meshes), triangles=triangles,
              geometrySHA=meta["geometrySHA"], entries=len(meta["owners"]),
              groups=len(meta["layers"]), animated=animated, frames=scene.frame_end,
              max_position_error=max_error, min_quaternion_abs_dot=min_dot)
bpy.ops.wm.save_as_mainfile(filepath=str(root / "fitted-study.blend"), compress=True)
(root / "fitted-study-blender.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
print("VERIFIED", report)
