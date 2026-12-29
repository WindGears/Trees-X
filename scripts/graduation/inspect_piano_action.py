"""Build and check the local, untextured comparison from export-piano.mjs."""
from pathlib import Path
from collections import defaultdict
import hashlib
import json
import math
import bpy
from mathutils import Vector, Quaternion

directory = Path(__file__).resolve().parents[2] / "artifacts/graduation/models/piano"
source = directory / "grand-action.glb"
data = json.loads(source.with_suffix(".json").read_text(encoding="utf8"))
assert hashlib.sha256(source.read_bytes()).hexdigest() == data["geometrySHA"]
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(
    filepath=str(source), merge_vertices=False, import_shading="NORMALS"
) == {"FINISHED"}
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, data["frames"]
scene.render.fps = data["hz"]
scene.unit_settings.system = "NONE"
scene["asset_sha256"] = data["source"]
scene["configuration_sha256"] = data["configuration"]
scene["geometry_sha256"] = data["geometrySHA"]
scene["说明"] = "按展品坐标复核，未附原贴图。拖时间轴观察击弦、分层、延音及平铺。平铺分身共用装配网格，按帧缩放切换。"
for frame, title in data["markers"]:
    scene.timeline_markers.new(title, frame=frame)

main = scene.objects["piano-fitted-study"]
board = scene.objects["piano-parts-table"]
parts = tuple(main.children)
assert len(parts) == data["entries"] == 823
meshes = [ob for ob in scene.objects if ob.type == "MESH"]
assert len(meshes) == 2 * data["meshCount"]
groups = defaultdict(list)
for ob in meshes:
    groups[ob["address"]].append(ob)
assert len(groups) == len(parts)
faces = 0
minimum_area = math.inf
for part in parts:
    assert part["label"] and part["source_record"]
    assert len(groups[part.name]) == 2 * len(part.children)
    for obj in part.children:
        other = scene.objects[obj.name+"__table"]
        assert other.parent == board and other.data == obj.data
        geo = obj.data
        assert geo.polygons and geo.materials
        # Inspect without invoking destructive clean-up on the student's copy.
        faces += len(geo.loop_triangles)
        minimum_area = min(minimum_area, min(f.area for f in geo.polygons))
        assert all(math.isfinite(v) for x in geo.vertices for v in x.co)
        assert all(math.isfinite(v) for f in geo.polygons for v in f.normal)
assert faces == data["triangles"], (faces, data["triangles"])
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"


def pose(value):
    x, y, z, a, b, c, w, sx, sy, sz = value
    return Vector((x,-z,y)), Quaternion((w,a,-c,b)).normalized(), Vector((sx,sz,sy))


def bind(track):
    obj = scene.objects[track["name"]]
    obj.rotation_mode = "QUATERNION"
    keys = track["keys"]
    assert keys[0]["frame"] == 1 and keys[-1]["until"] == scene.frame_end
    states = [(s["frame"], s["until"], pose(s["value"])) for s in keys]
    first = keys[0]["value"]
    attrs = [("location",0,3),("rotation_quaternion",3,7),("scale",7,10)]
    changed = [path for path,a,b in attrs if any(k["value"][a:b] != first[a:b] for k in keys)]
    last = None
    for start,end,(pos,rot,size) in states:
        if last is not None and last.dot(rot) < 0:
            rot.negate()
        obj.location, obj.rotation_quaternion, obj.scale = pos,rot,size
        for path in changed:
            obj.keyframe_insert(data_path=path,frame=start)
            if start != end:
                obj.keyframe_insert(data_path=path,frame=end)
        last=rot
    return obj,states


tracks = [bind(t) for t in data["tracks"]]
scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        view = area.spaces.active
        view.region_3d.view_distance = 5.65
        view.region_3d.view_location = (-.12,0,1.21)
        view.region_3d.view_rotation = Vector((4,5.35,-2.18)).to_track_quat("-Z","Y")
        view.shading.color_type = "MATERIAL"
        view.shading.show_cavity = True
        view.overlay.show_extras = False
        view.overlay.show_relationship_lines = False
        view.overlay.show_floor = False
bpy.context.preferences.filepaths.save_version = 0
assert bpy.ops.wm.save_as_mainfile(filepath=str(source.with_suffix(".blend")),compress=True) == {"FINISHED"}

# Reopen the saved file. Validate the actual file on disk, not just the
# object graph used to author it. Pointers from the first scene are now stale.
expected = [(obj.name, samples) for obj, samples in tracks]
assert bpy.ops.wm.open_mainfile(filepath=str(source.with_suffix(".blend")), load_ui=False, use_scripts=False) == {"FINISHED"}
scene = bpy.context.scene
assert scene["geometry_sha256"] == data["geometrySHA"]
assert scene["configuration_sha256"] == data["configuration"]
assert scene.frame_end == data["frames"] and scene.render.fps == data["hz"]
assert len(scene.timeline_markers) == len(data["markers"])
main = scene.objects["piano-fitted-study"]
board = scene.objects["piano-parts-table"]
parts = tuple(main.children)
meshes = [ob for ob in scene.objects if ob.type == "MESH"]
assert len(parts) == 823 and len(board.children) == data["meshCount"]
assert len(meshes) == 2 * data["meshCount"]
for part in parts:
    for ob in part.children:
        assert ob.data == scene.objects[ob.name+"__table"].data
tracks = [(scene.objects[name], samples) for name, samples in expected]
at = [0] * len(tracks)
max_pos, max_scale, min_dot = 0,0,1
for frame in range(1,scene.frame_end+1):
    scene.frame_set(frame)
    for i,(obj,samples) in enumerate(tracks):
        while samples[at[i]][1] < frame:
            at[i] += 1
        start,end,(pos,q,size) = samples[at[i]]
        assert start <= frame <= end
        max_pos = max(max_pos,(obj.location-pos).length)
        max_scale = max(max_scale,(obj.scale-size).length)
        min_dot = min(min_dot,abs(q.dot(obj.rotation_quaternion)))
    if frame % 250 == 0:
        print("Sampled",frame,flush=True)
assert max_pos < 1e-5 and max_scale < 1e-5 and min_dot > .99999, (max_pos,max_scale,min_dot)
report = dict(readback=True, blendSHA=hashlib.sha256(source.with_suffix(".blend").read_bytes()).hexdigest(), configuration=data["configuration"], blender=bpy.app.version_string, geometrySHA=data["geometrySHA"], entries=len(parts),
              meshes=len(meshes)//2,tableCopies=len(board.children),faces=faces,
              minPolygonArea=minimum_area,frames=scene.frame_end,tracks=len(tracks),
              max_position_error=max_pos,max_scale_error=max_scale,min_quaternion_abs_dot=min_dot)
(directory/"grand-action-blender.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf8")
print("VERIFIED",report)
