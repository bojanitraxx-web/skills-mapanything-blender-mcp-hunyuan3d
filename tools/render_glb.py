import bpy, sys, math, mathutils
glb, out = sys.argv[sys.argv.index("--")+1:]
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=glb)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
m = bpy.data.materials.new("clay"); m.use_nodes = True; m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.75, 0.7, 1)
for o in meshes:
    o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
s = bpy.context.scene; s.render.engine = "BLENDER_EEVEE"; s.render.resolution_x = s.render.resolution_y = 512
bpy.ops.object.light_add(type="SUN", location=(2, -3, 4)); bpy.context.active_object.data.energy = 3
bpy.ops.object.camera_add(); cam = bpy.context.active_object; s.camera = cam
w = s.world or bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
cam.location = (0.9, -3.2, 0.5); cam.rotation_euler = (mathutils.Vector((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
s.render.filepath = out; bpy.ops.render.render(write_still=True)
