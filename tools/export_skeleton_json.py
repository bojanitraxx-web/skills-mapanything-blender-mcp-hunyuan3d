import bpy, sys, json
glb, fbx, out = sys.argv[sys.argv.index("--")+1:]
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=glb)
verts = []
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        verts += [list(o.matrix_world @ v.co) for k, v in enumerate(o.data.vertices) if k % 20 == 0]
bpy.ops.import_scene.fbx(filepath=fbx); arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
bones = [[list(arm.matrix_world @ b.head_local), list(arm.matrix_world @ b.tail_local), b.parent.name if b.parent else None, b.name] for b in arm.data.bones]
json.dump({"verts": verts, "bones": bones}, open(out, "w"))
