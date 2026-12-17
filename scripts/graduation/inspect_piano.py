"""Read the original grand-piano GLB in Blender. Never modify the shipped asset."""
import hashlib
import json
import struct
import sys
from collections import Counter
from pathlib import Path

import bpy
import numpy as np

root = Path.cwd()
source = root / "public/models/bundles/kimi-piano/v1"
out = root / "artifacts/graduation/models/piano"
out.mkdir(parents=True, exist_ok=True)
manifest = json.loads((source / "manifest.json").read_text(encoding="utf8"))
for item in manifest["files"]:
    path = source / item["path"]
    assert path.stat().st_size == item["bytes"]
    assert hashlib.sha256(path.read_bytes()).hexdigest() == item["sha256"]

rig = json.loads((source / "rig.json").read_text(encoding="utf8"))
with (source / "model.glb").open("rb") as file:
    magic, version, size, length, kind = struct.unpack("<5I", file.read(20))
    assert (magic, version, kind) == (0x46546C67, 2, 0x4E4F534A)
    assert size == (source / "model.glb").stat().st_size
    gltf = json.loads(file.read(length))

clip, = gltf["animations"]
assert clip["name"] == rig["clip"] and len(clip["channels"]) == 2461
assert len(rig["curves"]) == 93 and all(len(c) == 701 for c in rig["curves"])
parts = rig["parts"]
assert len({p["node"] for p in parts}) == len({p["id"] for p in parts}) == 823
surfaces = {s["node"]: s for s in rig["surfaces"]}
mesh_nodes = {n["name"]: n for n in gltf["nodes"] if "mesh" in n}
assert len(surfaces) == len(mesh_nodes) == 5548 and set(surfaces) == set(mesh_nodes)
bound = {}
for p in parts:
    for mode in ("section", "flat"):
        assert p[mode]
        for name in p[mode]:
            assert name not in bound
            assert mesh_nodes[name]["extras"]["pianoPart"] == p["node"]
            bound[name] = (p["node"], mode)
assert set(bound) == set(surfaces)
print("VERIFIED", len(parts), len(bound), flush=True)

def attribute(index, binary):
    acc = gltf["accessors"][index]
    view = gltf["bufferViews"][acc["bufferView"]]
    dtype = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[acc["componentType"]])
    width = {"VEC3": 3, "SCALAR": 1}[acc["type"]]
    stride = dtype.itemsize * width
    assert view.get("byteStride", stride) == stride
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    return np.frombuffer(binary, dtype=dtype, offset=start, count=acc["count"] * width).reshape((-1, width))


def inspect_source():
    # Read the GLB independently so import issues are not attributed to Three.
    with (source / "model.glb").open("rb") as file:
        file.seek(20 + length)
        count, tag = struct.unpack("<2I", file.read(8))
        assert tag == 0x004E4942
        binary = file.read(count)
    source_stats = Counter()
    by_name = {}
    for name, node in mesh_nodes.items():
        primitive, = gltf["meshes"][node["mesh"]]["primitives"]
        if primitive.get("mode", 4) != 4:
            assert surfaces[name]["line"]
            continue
        xyz = attribute(primitive["attributes"]["POSITION"], binary).astype(np.float64)
        normal = attribute(primitive["attributes"]["NORMAL"], binary)
        assert np.isfinite(xyz).all() and np.isfinite(normal).all()
        assert normal.shape == xyz.shape
        lengths = np.linalg.norm(normal, axis=1)
        source_stats["normals"] += len(lengths)
        source_stats["badLengths"] += int(np.count_nonzero(abs(lengths - 1) > 0.002))
        if "indices" in primitive:
            xyz = xyz[attribute(primitive["indices"], binary).ravel()]
        a, b, c = xyz[::3], xyz[1::3], xyz[2::3]
        area = np.linalg.norm(np.cross(b-a, c-a), axis=1) / 2
        source_stats["triangles"] += len(area)
        if node["extras"]["sectionCap"]:
            source_stats["capTriangles"] += len(area)
        source_stats["zeroArea"] += int(np.count_nonzero(area == 0))
        tiny = int(np.count_nonzero(area < 1e-12))
        if tiny:
            by_name[name] = tiny
        source_stats["below1e-12"] += tiny
    assert source_stats["badLengths"] == 0 and source_stats["triangles"] == 1198962
    source_stats["affectedSurfaces"] = len(by_name)
    return source_stats, by_name


source_stats, tiny_faces = inspect_source()
reuse = "--readback" in sys.argv
if reuse:
    assert Path(bpy.data.filepath).resolve() == (out / "assembly.blend").resolve()
    assert bpy.context.scene.get("source_hash") == manifest["files"][0]["sha256"]
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert bpy.ops.import_scene.gltf(filepath=str(source / "model.glb"), merge_vertices=False,
                                     import_shading="NORMALS") == {"FINISHED"}
scene = bpy.context.scene
bpy.context.view_layer.update()
objects = {ob.name: ob for ob in scene.objects}
assert all(p["node"] in objects for p in parts)
missing = set(surfaces) - set(objects)
assert not missing, sorted(missing)[:10]

def alpha(name, chapter):
    return max(rig["curves"][c][chapter * 100] for c in surfaces[name]["curves"])

stats = Counter()
by_mode = {"section": Counter(), "flat": Counter()}
exceptional = []
bad_lengths = 0
for name, (part, mode) in bound.items():
    ob = objects[name]
    assert ob.type == "MESH" and ob.active_material
    mesh = ob.data
    line = surfaces[name]["line"]
    category = "lines" if line else "meshes"
    stats[category] += 1
    by_mode[mode][category] += 1
    count = len(mesh.loop_triangles)
    assert (count == 0) == line
    by_mode[mode]["triangles"] += count
    stats["triangles"] += count
    stats["morphs"] += int(bool(mesh.shape_keys))
    stats["uvSurfaces"] += int(bool(mesh.uv_layers))
    stats["caps"] += int(mesh_nodes[name]["extras"]["sectionCap"])
    coords = np.empty(3 * len(mesh.vertices), dtype=np.float32)
    mesh.vertices.foreach_get("co", coords)
    assert np.isfinite(coords).all()
    if count:
        vectors = np.empty(3 * len(mesh.loops), dtype=np.float32)
        mesh.corner_normals.foreach_get("vector", vectors)
        lengths = np.linalg.norm(vectors.reshape((-1, 3)), axis=1)
        assert np.isfinite(lengths).all()
        bad = int(np.count_nonzero(abs(lengths - 1) > 0.002))
        if bad:
            exceptional.append(dict(surface=name, part=part, corners=bad,
                                    smallSourceTriangles=tiny_faces.get(name, 0)))
            bad_lengths += bad
    # Blender does not apply the separate Trees X opacity curves. Open
    # the inspection file at the whole-instrument visibility mask only.
    ob["display_role"] = mode
    ob["semantic_id"] = part
    ob.hide_render = ob.hide_viewport = alpha(name, 0) <= 0.00001
for p in parts:
    ob = objects[p["node"]]
    ob["semantic_source"] = p["name"]
    ob["source_layer"] = p["layer"]
    ob["source_id"] = p["id"]
chapters = []
for i in range(8):
    names = [n for n in bound if alpha(n, i) > 0.00001]
    chapters.append(dict(index=i, time=i, surfaceMask=len(names),
                         semanticMask=len({bound[n][0] for n in names}),
                         modes=Counter(bound[n][1] for n in names)))
report = dict(blender=bpy.app.version_string, rawGeometry=source_stats, inputs=manifest["files"], units=len(parts),
              layers=Counter(p["layer"] for p in parts),
              animationChannels=len(clip["channels"]), opacityCurves=len(rig["curves"]),
              materials=len(bpy.data.materials), stats=stats, modes=by_mode,
              opacityMasks=chapters, exceptionalNormalCorners=bad_lengths,
              exceptionalSurfaces=exceptional)
print("MEASURED", stats, "MATERIALS", len(bpy.data.materials), "CORNERS", bad_lengths, flush=True)
assert stats["lines"] == 21 and stats["meshes"] == 5527
assert stats["triangles"] == 1198962 and stats["morphs"] == 34
assert len(bpy.data.materials) == 5548
(out / "blender.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
scene["source_hash"] = manifest["files"][0]["sha256"]
scene["display_note"] = "Whole-instrument visibility mask. Use Trees X to play opacity and chapter transitions."
scene["source_notes"] = "823 presentation units. 489 original source layers unresolved. No material edits."
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.object.select_all(action="DESELECT")
if not reuse:
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "assembly.blend"), compress=True)
print("VERIFIED", source_stats)
