---
name: blender-mcp
description: Drive Blender through the "blender" MCP server (MCP for Blender / ahujasid blender-mcp) to build scenes, run Blender Python, import assets and render. Use whenever the user wants something created, edited or rendered in Blender.
---

# Blender MCP

- Blender 4.0.2 (Ubuntu package), addon `blender_mcp` enabled in the user preferences with Poly Haven switched on.
- MCP server: `blender-mcp/.venv/bin/mcp-for-blender`, declared in this repo's `.mcp.json` with telemetry disabled.

## Start

```bash
tools/start_blender_mcp.sh   # Blender on a virtual display, addon listening on localhost:9876
```

Then use the `blender` MCP tools: `get_scene_info`, `execute_blender_code`, `search_assets`, `import_asset`, `look`, and others.
Quick end-to-end check without Claude: `$DEPS/blender-mcp/.venv/bin/python tools/test_blender_mcp.py $DEPS/blender-mcp/.venv/bin/mcp-for-blender /tmp/out.png`.

## Notes for this machine

- Cycles must run with `scene.cycles.use_denoising = False`: the Ubuntu build has no OpenImageDenoise.
- Blender uses the system Python. `python3-requests` and `python3-numpy` (apt) are installed for the addon and the glTF importer.
- The cloud tools (`generate_3d`, `generate_image`, `render_cloud`, …) go to the vendor's paid service and were not tested.
- The package has telemetry. It stays off as long as `DISABLE_TELEMETRY=true` is set, as it is in `.mcp.json`.
