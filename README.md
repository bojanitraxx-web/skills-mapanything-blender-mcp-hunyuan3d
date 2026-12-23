# skills-mapanything-blender-mcp-hunyuan3d

Claude Code skills for a 3D pipeline, set up and tested on a CPU-only Ubuntu 24.04 cloud machine (no GPU):

| Skill | Upstream | What it does | Tested here |
|---|---|---|---|
| `blender-mcp` | [ahujasid/blender-mcp](https://github.com/ahujasid/blender-mcp) | Drive Blender from Claude over MCP | ✅ scene built and rendered through MCP |
| `polyhaven` | [polyhaven.com](https://polyhaven.com) | Free CC0 HDRIs, textures and models | ✅ search + import of an HDRI, a texture and a model into Blender |
| `mapanything` | [facebookresearch/map-anything](https://github.com/facebookresearch/map-anything) | Photos → 3D point cloud + camera poses | ✅ 3 views → 424k points in 20 s |
| `hunyuan3d` | [Tencent-Hunyuan/Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) | One image → 3D mesh | ⚠️ shape only (texturing needs a GPU); 12 min on CPU |
| `unirig` | [VAST-AI-Research/UniRig](https://github.com/VAST-AI-Research/UniRig) | Mesh → skeleton (auto-rigging) | ⚠️ skeleton only (skinning needs a GPU); 13 s on CPU |

Each skill's `SKILL.md` in `.claude/skills/` has the exact commands, timings and limits.

## Linx

[`linx/`](linx/README.md) is a separate web app: a free cinematic video and reel studio in French, up to 4K, that runs in the browser. It needs only Node.js, not the 3D setup below.

```bash
cd linx && npm install && npm run dev
```

## Setup

```bash
./setup.sh        # installs Blender + the four upstream repos and their virtualenvs into /home/user/3d-skills
                  # (override with DEPS=/some/dir ./setup.sh, then update the path in .mcp.json)
tools/start_blender_mcp.sh   # start Blender with the MCP addon on localhost:9876
```

Then open Claude Code in this folder: it picks up the skills and the `blender` MCP server from `.mcp.json`.
Model weights (about 15 GB in total) download from Hugging Face on first use. In environments where its "xet" host is blocked, the skills set `HF_HUB_DISABLE_XET=1`.

## Layout

- `.claude/skills/`: one skill per tool.
- `.mcp.json`: the `blender` MCP server, with telemetry disabled.
- `tools/`: the scripts the skills run (reconstruction, image-to-mesh, rendering and plotting, MCP end-to-end tests, and a test-only `flash_attn` stub for UniRig on CPU).
- `results/`: previews from the test run, plus the three rendered views used as MapAnything input.
- `setup.sh`: reinstalls the dependencies, including UniRig's CPU configs and version pins (`transformers` 4.51 for Hunyuan3D-2).

## Licences to check before use

- **Hunyuan3D-2:** Tencent Hunyuan 3D 2.0 Community License. It does not apply in the EU, the UK or South Korea, so the model and its outputs may not be used there.
- **blender-mcp:** GPL-3.0. **UniRig:** MIT. **MapAnything:** the skill uses the Apache-2.0 weights (`facebook/map-anything-apache`). **Poly Haven assets:** CC0.
