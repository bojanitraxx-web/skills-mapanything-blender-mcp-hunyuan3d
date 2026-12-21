import bpy, math, sys
out = sys.argv[sys.argv.index("--")+1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def mat(name, col=None, checker=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    if checker:
        c = nt.nodes.new("ShaderNodeTexChecker"); c.inputs["Scale"].default_value = 12
        c.inputs["Color1"].default_value=(0.9,0.9,0.85,1); c.inputs["Color2"].default_value=(0.15,0.2,0.35,1)
        nt.links.new(c.outputs["Color"], b.inputs["Base Color"])
    else: b.inputs["Base Color"].default_value = col
    return m
bpy.ops.mesh.primitive_plane_add(size=8); bpy.context.active_object.data.materials.append(mat("floor", checker=True))
bpy.ops.mesh.primitive_monkey_add(location=(0,0,1)); bpy.ops.object.shade_smooth(); bpy.context.active_object.data.materials.append(mat("o",(1,.35,.05,1)))
bpy.ops.mesh.primitive_cube_add(size=0.8, location=(1.8,0.8,0.4)); bpy.context.active_object.data.materials.append(mat("g",(.1,.7,.2,1)))
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, location=(-1.6,1.0,0.5)); bpy.context.active_object.data.materials.append(mat("b",(.2,.3,.9,1)))
bpy.ops.object.light_add(type="SUN", location=(3,-3,6)); bpy.context.active_object.data.energy = 4
s = bpy.context.scene; s.render.engine="CYCLES"; s.cycles.samples=16; s.cycles.use_denoising=False
s.render.resolution_x, s.render.resolution_y = 518, 392
bpy.ops.object.camera_add(); cam = bpy.context.active_object; s.camera = cam
for i, ang in enumerate([-30, 0, 30]):
    a = math.radians(ang - 90); cam.location = (6*math.cos(a), 6*math.sin(a), 3)
    d = -cam.location.normalized() if False else None
    import mathutils
    direction = mathutils.Vector((0,0,0.8)) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z','Y').to_euler()
    s.render.filepath = f"{out}/view_{i}.png"; bpy.ops.render.render(write_still=True)
