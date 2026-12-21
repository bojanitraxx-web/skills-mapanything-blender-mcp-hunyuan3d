"""Poly Haven through Blender MCP: enable integration, search, import an HDRI + a texture + a model, render."""
import asyncio, os, sys
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

SERVER, OUT = sys.argv[1], sys.argv[2]

ENABLE = '''
import bpy
keys = [k for k in bpy.context.preferences.addons.keys() if "mcp" in k.lower()]
p = bpy.context.preferences.addons[keys[0]].preferences
p.use_polyhaven = True
print("addon key", keys, "use_polyhaven =", p.use_polyhaven)
'''

SCENE = f'''
import bpy, math, mathutils
for o in list(bpy.data.objects):
    if o.type in {{"MESH", "LIGHT", "CAMERA"}} and not o.name.startswith("PH_"):
        pass
bpy.ops.mesh.primitive_plane_add(size=6); floor = bpy.context.active_object; floor.name = "Floor"
'''

RENDER = f'''
import bpy, mathutils
s = bpy.context.scene
names = [o.name for o in s.objects]
cam = s.camera
if cam is None:
    bpy.ops.object.camera_add(); cam = bpy.context.active_object; s.camera = cam
cam.location = (2.2, -2.6, 1.3)
cam.rotation_euler = (mathutils.Vector((0, 0, 0.35)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
s.render.engine = "CYCLES"; s.cycles.samples = 24; s.cycles.use_denoising = False; s.cycles.device = "CPU"
s.render.resolution_x, s.render.resolution_y = 640, 420
s.render.filepath = "{OUT}"
bpy.ops.render.render(write_still=True)
w = s.world
env = [n.image.name for n in w.node_tree.nodes if n.type == "TEX_ENVIRONMENT" and n.image] if w and w.use_nodes else []
print("objects:", names, "| world HDRI:", env)
'''

def txt(res):
    return " ".join(c.text for c in res.content if getattr(c, "text", None))[:700]

async def main():
    env = dict(os.environ, DISABLE_TELEMETRY="true", BLENDER_MCP_DISABLE_TELEMETRY="true", MCP_DISABLE_TELEMETRY="true")
    async with stdio_client(StdioServerParameters(command=SERVER, args=[], env=env)) as (r, w):
        async with ClientSession(r, w) as s:
            await s.initialize()
            print("ENABLE:", txt(await s.call_tool("execute_blender_code", {"code": ENABLE})))
            # Clean scene: remove default cube etc.
            await s.call_tool("execute_blender_code", {"code": "import bpy\nfor o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)"})
            print("SEARCH HDRI:", txt(await s.call_tool("search_assets", {"source": "polyhaven", "query": "sunset", "asset_type": "hdris", "limit": 3})))
            print("SEARCH TEX:", txt(await s.call_tool("search_assets", {"source": "polyhaven", "query": "wood floor", "asset_type": "textures", "limit": 3})))
            print("SEARCH MODEL:", txt(await s.call_tool("search_assets", {"source": "polyhaven", "query": "chair", "asset_type": "models", "limit": 3})))
            print("IMPORT HDRI:", txt(await s.call_tool("import_asset", {"source": "polyhaven", "id": "kloofendal_48d_partly_cloudy_puresky", "asset_type": "hdris", "resolution": "1k"})))
            await s.call_tool("execute_blender_code", {"code": SCENE})
            print("IMPORT TEX:", txt(await s.call_tool("import_asset", {"source": "polyhaven", "id": "wood_floor_deck", "asset_type": "textures", "resolution": "1k", "apply_to": ["Floor"]})))
            print("IMPORT MODEL:", txt(await s.call_tool("import_asset", {"source": "polyhaven", "id": "ArmChair_01", "asset_type": "models", "resolution": "1k"})))
            print("RENDER:", txt(await s.call_tool("execute_blender_code", {"code": RENDER})))

asyncio.run(main())
