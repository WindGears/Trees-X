"""Rebuild the scrub-ready local Blender file and verify the saved transforms."""
from pathlib import Path
import hashlib
import json
import bpy
from mathutils import Quaternion, Vector

base = Path(__file__).resolve().parents[2] / "artifacts/graduation/models/typewriter"
src = base / "front-strike-2.glb"
data = json.loads(src.with_suffix(".json").read_text(encoding="utf8"))
assert hashlib.sha256(src.read_bytes()).hexdigest() == data["geometrySHA"]
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(
    filepath=str(src), merge_vertices=False, import_shading="NORMALS"
) == {"FINISHED"}
scene = bpy.context.scene
tracks = data["tracks"]
meshes = [obj for obj in scene.objects if obj.type == "MESH"]
faces = sum(len(o.data.loop_triangles) for o in meshes)
assert len(meshes) == len(tracks) and faces == data["triangles"]
assert sum(1 for obj in meshes if obj.parent is None) == 572
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
scene.frame_start, scene.frame_end = 1, data["frames"]
scene.render.fps = 40
scene.unit_settings.system = "NONE"
scene["asset_sha256"] = data["hash"]
scene["geometry_sha256"] = data["geometrySHA"]
scene["说明"] = "桌面展品按帧复核副本，未附贴图。颜色用来区分材质。托盘中的参考件不代表实机装配位置。"
for frame, label in [(1,"整机"), (41,"A 键与升带"), (101,"进字"), (114,"空格"), (141,"第二格"),
                     (164,"回车拨杆"), (201,"换行"), (261,"分层"), (301,"平铺"), (401,"复原")]:
    scene.timeline_markers.new(label, frame=frame)


def pose(state):
    x, y, z, qx, qy, qz, w, sx, sy, sz = state
    return Vector((x, -z, y)), Quaternion((w, qx, -qz, qy)).normalized(), Vector((sx,sz,sy))


def bind(track):
    obj = scene.objects[track["name"]]
    assert obj.type == "MESH"
    if "-local-" in obj.name:
        assert obj.parent and obj.parent.name == obj.name.split("-local-")[0]
    obj.rotation_mode = "QUATERNION"
    keys = track["keys"]
    assert keys[0]["frame"] == 1 and keys[-1]["until"] == scene.frame_end
    states = [(s["frame"],s["until"],pose(s["value"])) for s in keys]
    first = keys[0]["value"]
    channels = [("location",0,3), ("rotation_quaternion",3,7), ("scale",7,10)]
    paths = [path for path,a,b in channels if any(s["value"][a:b] != first[a:b] for s in keys)]
    if paths:
        prev = None
        for frame, until, (p,q,scale) in states:
            if prev is not None and prev.dot(q) < 0:
                q.negate()
            obj.location, obj.rotation_quaternion, obj.scale = p,q,scale
            for path in paths:
                obj.keyframe_insert(data_path=path,frame=frame)
                if until != frame:
                    obj.keyframe_insert(data_path=path,frame=until)
            prev=q
    return obj, states


objects = [bind(t) for t in tracks]
# Local y of the central strip is fixed. Only the oblique leads shear.
# Their shift is linear in distance from the fork. glTF Y maps to Blender Z.
strip = scene.objects["part-112"]
strip.shape_key_add(name="Basis")
shape = strip.shape_key_add(name="留住两侧带端")
for point in shape.data:
    weight = max(0,min(1,(abs(point.co.x)-0.19)/(1.15-0.19)))
    point.co.z -= weight*0.19
for frame, amount in enumerate(data["lift"],1):
    shape.value = amount
    shape.keyframe_insert(data_path="value",frame=frame)

max_pos, max_scale, min_dot = 0,0,1
at = [0] * len(objects)
for frame in range(1,scene.frame_end+1):
    scene.frame_set(frame)
    for i,(obj,samples) in enumerate(objects):
        while samples[at[i]][1] < frame:
            at[i] += 1
        begin,end,(loc,q,scale) = samples[at[i]]
        assert begin <= frame <= end
        max_pos = max(max_pos,(obj.location-loc).length)
        max_scale = max(max_scale,(obj.scale-scale).length)
        min_dot = min(min_dot,abs(q.dot(obj.rotation_quaternion)))
    assert abs(shape.value-data["lift"][frame-1]) < .00001
assert max_pos < 1e-5 and max_scale < 1e-5 and min_dot > 0.99999, (max_pos,max_scale,min_dot)
scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        view = area.spaces.active
        view.region_3d.view_distance = 17.5
        view.region_3d.view_location = (0,0,2)
        view.region_3d.view_rotation = Vector((-5,8,-5)).to_track_quat("-Z","Y")
        view.shading.color_type = "MATERIAL"
        view.shading.show_cavity = True
        view.overlay.show_extras = False
        view.overlay.show_floor = False
report = dict(blender=bpy.app.version_string,geometrySHA=data["geometrySHA"],entries=572,
              meshes=len(meshes),triangles=faces,frames=scene.frame_end,
              max_position_error=max_pos,max_scale_error=max_scale,min_quaternion_abs_dot=min_dot)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(src.with_suffix(".blend")),compress=True)
(base/"front-strike-2-blender.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf8")
print("VERIFIED",report)
