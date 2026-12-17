"""Audit an assembled Trees X typewriter in Blender. Distances use unscaled model units."""
from pathlib import Path
import sys
import json
import re
import shutil
import struct
from tempfile import TemporaryDirectory
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

root = Path.cwd()
out = root / "artifacts/graduation/models/typewriter"
out.mkdir(parents=True, exist_ok=True)
label = sys.argv[sys.argv.index("--") + 1]
assert label in ("before", "after")
src = root / "public/models/bundles/kimi-typewriter/v2/model.glb" if label == "before" else out / "v2/model.glb"
# Blender 5.2.2 attempts to connect an absent settings node for the empty
# dispersion extensions emitted by the original exporter. Remove only {} in
# the temporary import view. Keep the actual GLB and all texture bytes intact.
def import_view(source, folder):
    raw = source.read_bytes()
    magic, version, size, length, kind = struct.unpack_from("<5I", raw)
    assert size == len(raw) and magic == 0x46546C67 and version == 2
    doc = json.loads(raw[20:20 + length])
    empty = 0
    for material in doc["materials"]:
        exts = material.get("extensions", {})
        if exts.get("KHR_materials_dispersion") == {}:
            del exts["KHR_materials_dispersion"]
            empty += 1
    if not any("KHR_materials_dispersion" in m.get("extensions", {}) for m in doc["materials"]):
        doc["extensionsUsed"] = [name for name in doc.get("extensionsUsed", []) if name != "KHR_materials_dispersion"]
    for img in doc["images"]:
        if "uri" not in img:
            continue
        file = (source.parent / img["uri"]).resolve()
        assert file.is_relative_to(source.parent.resolve()) and file.is_file()
        img["uri"] = file.name
        shutil.copyfile(file, folder / file.name)
    header = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf8")
    header += b" " * (-len(header) % 4)
    remaining = raw[20 + length:]
    result = folder / "inspect.glb"
    result.write_bytes(struct.pack("<5I", magic, version, len(header) + 20 + len(remaining),
                                   len(header), kind) + header + remaining)
    return result, empty, doc, remaining[8:]

temp = TemporaryDirectory(dir=out)
view, removed, source_doc, source_bin = import_view(src, Path(temp.name))
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(
    filepath=str(view), merge_vertices=False, import_shading="NORMALS",
) == {"FINISHED"}
bpy.context.view_layer.update()
scene = bpy.context.scene
parts = {int(ob.name[-3:]): ob for ob in scene.objects if re.fullmatch(r"part-\d{3}", ob.name)}
assert len(parts) == 572, len(parts)
total = sum(len(ob.data.loop_triangles) for ob in scene.objects if ob.type == "MESH")
print("IMPORTED", len(parts), total)
assert total == 1257132, total
neighbours = {23, 49, 50, 70, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 110, 111, 112, 113}
report = dict(blender=bpy.app.version_string, input=label, skippedEmptyDispersion=removed, semanticParts=len(parts),
              surfaces=sum(ob.type == "MESH" for ob in scene.objects),
              triangles=total, materials=len(bpy.data.materials), surfacesByPart={},
              contactPairs={}, bySurface={}, sampledGap={}, shellBounds={})

def read_attribute(name, semantic):
    node = next(n for n in source_doc["nodes"] if n["name"] == name)
    primitive = source_doc["meshes"][node["mesh"]]["primitives"][0]
    acc = source_doc["accessors"][primitive["attributes"][semantic]]
    bv = source_doc["bufferViews"][acc["bufferView"]]
    assert acc["componentType"] == 5126 and bv.get("byteStride", 12) == 12
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    return np.frombuffer(source_bin, dtype="<f4", offset=start, count=acc["count"] * 3).reshape((-1, 3))

def fix_import_normals(mesh, name, lengths):
    bad = np.flatnonzero(abs(lengths - 1) > 0.002)
    if not len(bad):
        return 0
    # Split only the exceptional fans in Blender. Use the verified original
    # custom normals, not averaged normals from adjacent parts or UV seams.
    src_pos = read_attribute(name, "POSITION")
    src_n = read_attribute(name, "NORMAL")
    assert len(src_pos) == len(mesh.vertices)
    assert np.all(np.abs(np.linalg.norm(src_n, axis=1) - 1) < 0.002)
    affected = {mesh.loops[int(i)].vertex_index for i in bad}
    corners = [c.vector.copy() for c in mesh.corner_normals]
    for i, loop in enumerate(mesh.loops):
        v = loop.vertex_index
        if v in affected:
            x, y, z = src_pos[v]
            assert np.allclose(mesh.vertices[v].co, (x, -z, y), atol=1e-5)
            nx, ny, nz = src_n[v]
            corners[i] = (float(nx), float(-nz), float(ny))
    for edge in mesh.edges:
        if any(v in affected for v in edge.vertices):
            edge.use_edge_sharp = True
    mesh.update()
    mesh.normals_split_custom_set(corners)
    mesh.update()
    return len(bad)

def geometry(part):
    pts, tris, faces = [], [], []
    for ob in sorted(parts[part].children_recursive, key=lambda o: o.name):
        if ob.type != "MESH":
            continue
        mesh = ob.data
        offset = len(pts)
        pts.extend(ob.matrix_world @ v.co for v in mesh.vertices)
        tris.extend(tuple(i + offset for i in tri.vertices) for tri in mesh.loop_triangles)
        if part in (97, 98):
            faces.extend([ob.name] * len(mesh.loop_triangles))
            normals = np.empty(len(mesh.loops) * 3, dtype=np.float32)
            mesh.corner_normals.foreach_get("vector", normals)
            lengths = np.linalg.norm(normals.reshape((-1, 3)), axis=1)
            assert np.all(np.isfinite(lengths))
            repairs = fix_import_normals(mesh, ob.name, lengths)
            if repairs:
                mesh.corner_normals.foreach_get("vector", normals)
                lengths = np.linalg.norm(normals.reshape((-1, 3)), axis=1)
            report["surfacesByPart"][ob.name] = dict(
                correctedImportLoops=repairs,
                material=ob.active_material.name, vertices=len(mesh.vertices),
                triangles=len(mesh.loop_triangles), uv_sets=len(mesh.uv_layers),
                minLength=float(np.min(lengths)), maxLength=float(np.max(lengths)),
                invalidNormals=int(np.count_nonzero(abs(lengths - 1) > 0.002)),
                degenerateFaces=sum(f.area < 1.0e-12 for f in mesh.polygons))
    if not pts:
        return None
    coords = np.asarray(pts)
    return pts, tris, coords.min(axis=0), coords.max(axis=0), faces

def tree(geo):
    return BVHTree.FromPolygons(geo[0], geo[1], all_triangles=True, epsilon=0.0)

def sampled(a, b):
    # Every vertex of the smaller part against the larger triangulated surface.
    small, large = (a, b) if len(a[0]) <= len(b[0]) else (b, a)
    surface = tree(large)
    best = min(surface.find_nearest(p)[3] for p in small[0])
    return {"vertices": len(small[0]), "min_vertex_surface": round(best, 8)}

shell = {k: geometry(k) for k in (97, 98)}
trees = {k: tree(g) for k, g in shell.items()}
for k, g in shell.items():
    report["shellBounds"][k] = [g[2].tolist(), g[3].tolist()]
for other in sorted(parts):
    geo = shell.get(other) or geometry(other)
    if not geo:
        continue
    second = None
    for part, a in shell.items():
        if part == other or (part == 98 and other == 97):
            continue
        pair = f"{part}-{other}"
        if np.any(geo[3] < a[2]) or np.any(a[3] < geo[2]):
            hits = []
        else:
            if second is None:
                second = tree(geo)
            hits = trees[part].overlap(second)
        if hits:
            report["contactPairs"][pair] = len(hits)
            for face in set(near for near, _ in hits):
                row = report["bySurface"].setdefault(a[4][face], {})
                row[other] = row.get(other, 0) + 1
        elif other in neighbours:
            report["sampledGap"][pair] = sampled(a, geo)
report["normalExceptions"] = sum(item["invalidNormals"] for item in report["surfacesByPart"].values())
assert report["surfaces"] == 2257 and len(report["surfacesByPart"]) == 16
assert report["normalExceptions"] == 0
assert all(not s["degenerateFaces"] for s in report["surfacesByPart"].values())
if label == "after":
    baseline = json.loads((out / "before-blender.json").read_text(encoding="utf8"))
    for key in ("semanticParts", "surfaces", "triangles", "materials"):
        assert baseline[key] == report[key], key
    for name, surface in report["surfacesByPart"].items():
        for key in ("material", "vertices", "triangles", "uv_sets"):
            assert baseline["surfacesByPart"][name][key] == surface[key], (name, key)
    pairs = set(report["contactPairs"])
    assert not pairs.difference(baseline["contactPairs"]), sorted(pairs.difference(baseline["contactPairs"]))
    rig = json.loads((src.parent / "rig.json").read_text(encoding="utf8"))
    moving = {p["id"] for p in rig["parts"] if p["group"] in ("keys", "typebars", "levers")}
    assert len(moving) == 196
    assert all(int(pair.split("-")[1]) not in moving for pair in pairs)
    report["comparison"] = dict(before=len(baseline["contactPairs"]), after=len(pairs),
                                added=0, keyLeverBarContacts=0)
print("SHELLS", len(report["surfacesByPart"]), "CONTACTS", len(report["contactPairs"]), "NORMALS", report["normalExceptions"])
(out / f"{label}-blender.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.object.select_all(action="DESELECT")
for part in (97, 98):
    for ob in parts[part].children_recursive:
        ob.select_set(True)
bpy.context.view_layer.objects.active = parts[97]
scene["stage"] = label
scene["unit_note"] = "Model units, not measured manufacturing tolerances."
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out / f"{label}.blend"), compress=True)
temp.cleanup()
print("SAVED", label)
