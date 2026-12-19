"""Clean an AI-generated 3D model (e.g. a cat) for game engines. Blender 4.x / 5.x.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/clean_ai_model.py -- \
        cat.glb [out/cat_clean] [--mode decimate|voxel|quad] [--tris 20000] [--voxels 300]

Writes <output>.glb and <output>.fbx (default: <input>_clean next to the input).
From Blender's Text Editor: set INPUT below and press Run Script.
"""
import argparse
import os
import sys

import bmesh
import bpy

INPUT = ""  # used when run without "--" arguments (Text Editor)
MERGE_DISTANCE = 0.0001
GREY = (0.5, 0.5, 0.5, 1)


def parse_args():
    p = argparse.ArgumentParser(prog="clean_ai_model")
    p.add_argument("input", nargs="?", default=INPUT, help=".glb, .gltf or .obj")
    p.add_argument("output", nargs="?", help="output path without extension")
    p.add_argument("--mode", choices=("decimate", "voxel", "quad"), default="decimate",
                   help="decimate: keep the original surface (default); voxel: rebuild it watertight, "
                        "then decimate; quad: rebuild it watertight, then QuadriFlow quads")
    p.add_argument("--tris", type=int, default=20000, help="target triangle count")
    p.add_argument("--voxels", type=int, default=300,
                   help="voxel resolution along the longest side (higher keeps finer fur)")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if not a.input:
        raise ValueError("Pass the model path after '--' or set INPUT")  # sys.exit would close the GUI
    a.output = a.output or os.path.splitext(a.input)[0] + "_clean"
    return a


def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def apply_modifiers(obj):
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


# 1. Empty scene + import. Leaves one mesh object, selected and active, with rotation/scale applied.
def clear_scene():
    for data in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images,
                 bpy.data.lights, bpy.data.cameras):
        bpy.data.batch_remove(list(data))


def import_model(path):
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        raise ValueError(f"Unsupported format '{ext}': use .glb, .gltf or .obj")
    # visible_get skips helpers the importer hides, e.g. the glTF bone-shape Icosphere.
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.visible_get()]
    if not meshes:
        raise ValueError(f"No mesh in {path}")

    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")  # bake parent empties into the meshes
    bpy.data.batch_remove([o for o in bpy.context.scene.objects if o not in meshes])
    for o in meshes:
        o.modifiers.clear()  # e.g. Armature: a rig doesn't survive remeshing anyway
        o.shape_key_clear()  # modifiers can't be applied to meshes with shape keys
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if obj.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()  # they would override smooth shading
    obj.name = obj.data.name = os.path.splitext(os.path.basename(path))[0]
    return obj


# 2. Origin at the geometry's bounding-box center, lowest point (paws) on Z = 0, centered on X/Y.
def ground(obj):
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    obj.location = (0, 0, obj.dimensions.z / 2)
    bpy.context.view_layer.update()  # refresh matrix_world


# 3. Cut the polygon count, then apply every modifier.
def optimize(obj, mode, tris, voxels):
    if mode in ("voxel", "quad"):
        # Watertight rebuild: seals small holes and self-intersections AI meshes come with.
        remesh = obj.modifiers.new("Remesh", "REMESH")
        remesh.mode = "VOXEL"
        remesh.voxel_size = max(obj.dimensions) / voxels
        apply_modifiers(obj)
    if mode == "quad":
        cleanup(obj, 2e-4)  # QuadriFlow rejects edges under 1e-4 per axis, which voxel remesh can leave
        # Blender's "Quad" remesh. It's an operator, not a modifier, and needs the manifold voxel result.
        if "CANCELLED" in bpy.ops.object.quadriflow_remesh(target_faces=tris // 2, use_mesh_symmetry=False):
            raise RuntimeError("QuadriFlow failed (see the warning above); try a higher --voxels or --mode voxel")
    else:
        # Collapse removes the flattest areas first, so muscle and fur ridges survive longest.
        obj.modifiers.new("Decimate", "DECIMATE").ratio = min(1, tris / triangles(obj))
    apply_modifiers(obj)


# 4. Merge by distance, recalculate normals outside, smooth shading.
def cleanup(obj, dist=MERGE_DISTANCE):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)  # = Mesh > Normals > Recalculate Outside
    bm.to_mesh(obj.data)
    bm.free()
    bpy.ops.object.shade_smooth()


# 5. Drop the imported materials, textures and vertex colors; assign one matte grey Principled BSDF.
def neutral_material(obj):
    me = obj.data
    me.materials.clear()
    while me.color_attributes:  # engines (e.g. three.js) would multiply them into the grey
        me.color_attributes.remove(me.color_attributes[0])
    bpy.data.batch_remove(list(bpy.data.materials) + list(bpy.data.images))
    mat = bpy.data.materials.new("Matte_Grey")
    if bpy.app.version < (5, 0):
        mat.use_nodes = True  # always on (and deprecated) from 5.0
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = GREY
    bsdf.inputs["Metallic"].default_value = 0
    bsdf.inputs["Roughness"].default_value = 0.8
    mat.diffuse_color = GREY  # Solid viewport color
    me.materials.append(mat)


# 6. Export. Rotation/scale were applied at import. FBX "All" scale + Apply Transform makes
# Unity/Unreal import it with rotation 0 and scale 1.
def export(base):
    os.makedirs(os.path.dirname(os.path.abspath(base)), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=base + ".glb", export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True)
    bpy.ops.export_scene.fbx(filepath=base + ".fbx", use_selection=True, object_types={"MESH"},
                             apply_scale_options="FBX_SCALE_ALL", bake_space_transform=True,
                             axis_forward="-Z", axis_up="Y", mesh_smooth_type="FACE",
                             use_mesh_modifiers=True, add_leaf_bones=False)


args = parse_args()
clear_scene()
cat = import_model(args.input)
ground(cat)
before = triangles(cat)
cleanup(cat)  # glTF/AI meshes are split at UV seams: weld first, or remesh/decimate treat seams as holes
optimize(cat, args.mode, args.tris, args.voxels)
cleanup(cat)
ground(cat)  # remeshing shifts the surface slightly
neutral_material(cat)

lowest = min((cat.matrix_world @ v.co).z for v in cat.data.vertices)
assert abs(lowest) < 1e-5, f"paws at Z={lowest}"
assert [m.name for m in cat.data.materials] == ["Matte_Grey"], cat.data.materials[:]
export(args.output)
print(f"{args.mode}: {before} -> {triangles(cat)} tris, {cat.dimensions.z:.3f} tall -> {args.output}.glb/.fbx")
