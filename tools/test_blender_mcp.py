"""End-to-end test: MCP client -> mcp-for-blender (stdio) -> Blender addon socket."""
import asyncio, os, sys
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

SERVER = sys.argv[1]
OUT = sys.argv[2]

BUILD = f'''
import bpy, math
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.mesh.primitive_plane_add(size=10)
bpy.ops.mesh.primitive_monkey_add(location=(0, 0, 1))
m = bpy.context.active_object
bpy.ops.object.shade_smooth()
mat = bpy.data.materials.new("Orange"); mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1.0, 0.35, 0.05, 1)
m.data.materials.append(mat)
bpy.ops.object.light_add(type="SUN", location=(3, -3, 6)); bpy.context.active_object.data.energy = 4
bpy.ops.object.camera_add(location=(0, -6, 2.5), rotation=(math.radians(75), 0, 0))
s = bpy.context.scene; s.camera = bpy.context.active_object
s.render.engine = "CYCLES"; s.cycles.samples = 16; s.cycles.device = "CPU"; s.cycles.use_denoising = False
s.render.resolution_x, s.render.resolution_y = 640, 400
s.render.filepath = "{OUT}"
bpy.ops.render.render(write_still=True)
print("rendered", [o.name for o in s.objects])
'''

async def main():
    env = dict(os.environ, DISABLE_TELEMETRY="true", BLENDER_MCP_DISABLE_TELEMETRY="true", MCP_DISABLE_TELEMETRY="true")
    params = StdioServerParameters(command=SERVER, args=[], env=env)
    async with stdio_client(params) as (r, w):
        async with ClientSession(r, w) as s:
            await s.initialize()
            tools = (await s.list_tools()).tools
            print(f"TOOLS ({len(tools)}):", ", ".join(t.name for t in tools))
            res = await s.call_tool("get_scene_info", {})
            print("SCENE BEFORE:", res.content[0].text[:400])
            res = await s.call_tool("execute_blender_code", {"code": BUILD})
            print("EXEC:", res.content[0].text[:400], "isError=", res.isError)
            res = await s.call_tool("get_scene_info", {})
            print("SCENE AFTER:", res.content[0].text[:600])

asyncio.run(main())
