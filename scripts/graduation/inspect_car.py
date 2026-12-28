"""Import the untextured inspection copy, verify mesh counts, save a local working file."""
from pathlib import Path
import json
import bpy

folder = Path(__file__).resolve().parents[2] / "artifacts/graduation/models/reventon"
version = "unbadged-v2"
metadata = json.loads((folder / f"{version}.json").read_text(encoding="utf8"))
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(
    filepath=str(folder / f"{version}-geometry.glb"), merge_vertices=False,
    import_shading="NORMALS",
) == {"FINISHED"}
meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
by_name = {obj.name: obj for obj in meshes}
assert len(meshes) == metadata["meshes"]
assert not any(row["node"] in by_name for row in metadata["changes"] if row["edit"] == "omit")
triangles = sum(len(obj.data.loop_triangles) for obj in meshes)
assert triangles == metadata["triangles"], triangles
report = {
    "version": version,
    "blender": bpy.app.version_string,
    "mesh_objects": len(meshes),
    "triangles": triangles,
    "maps": "Intentionally excluded from geometry inspection. See full companion GLB.",
    "caps": [],
}
for side in (-1, 1):
    for axle in (-1, 1):
        cap = by_name[f"wheel_{side}_{axle}__16183"]
        rim = by_name[f"wheel_{side}_{axle}__22170"]
        assert len(cap.data.polygons) == 256 and len(rim.data.polygons) == 896
        center = sum((v.co for v in cap.data.vertices), cap.data.vertices[0].co * 0) / len(cap.data.vertices)
        outward = min((face.center - center).dot(face.normal) for face in cap.data.polygons)
        assert outward > 0, cap.name
        report["caps"].append({
            "name": cap.name, "center": list(cap.matrix_world @ center),
            "outward_faces": len(cap.data.polygons), "min_outward_dot": outward,
            "face": cap.active_material.name, "rim": rim.active_material.name,
        })
        cap["inspection_note"] = "Solid graphite centre. Cap and ring retain separate transforms."
scene = bpy.context.scene
scene["asset_role"] = "Local geometry review. Refer to the full GLB for material maps."
scene["source_sha256"] = metadata["sourceSHA"]
scene["derivative_sha256"] = metadata["derivativeSHA"]
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = by_name["fixed__20159"]
bpy.context.view_layer.objects.active.select_set(True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / f"{version}-geometry.blend"), compress=True)
(folder / f"{version}-blender.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
print("VERIFIED", len(meshes), triangles, len(report["caps"]))
