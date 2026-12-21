---
name: polyhaven
description: Find and use free CC0 HDRIs, PBR textures and 3D models from Poly Haven (polyhaven.com), either straight into Blender via the blender MCP server or as files via the public API. Use for lighting, materials or props.
---

# Poly Haven (CC0 assets)

Needs network access to `api.polyhaven.com` and `dl.polyhaven.org` (allowed in this cloud environment).

## Into Blender (preferred)

Start Blender with `tools/start_blender_mcp.sh`, then call the blender MCP tools:

- `search_assets(source="polyhaven", query="sunset", asset_type="hdris" | "textures" | "models")`
- `import_asset(source="polyhaven", id="<ID>", asset_type=..., resolution="1k", apply_to=["<object name>"])`

An HDRI becomes the world environment, a texture becomes a full PBR material (applied to `apply_to`), and a model is added to the scene.

## As files (no Blender)

```bash
curl -s "https://api.polyhaven.com/assets?t=hdris"          # catalogue (also t=textures, t=models)
curl -s "https://api.polyhaven.com/files/<ID>"              # download URLs per resolution/format
```

All assets are CC0. Crediting the author (returned by the API) is welcome but not required.
