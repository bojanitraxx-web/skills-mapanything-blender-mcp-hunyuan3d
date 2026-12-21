---
name: hunyuan3d
description: Generate a 3D mesh (GLB) from a single image with Tencent Hunyuan3D-2 (mini-turbo shape model). Use when the user wants an image or concept art turned into a 3D model.
---

# Hunyuan3D-2 (image → 3D mesh)

Installed by `setup.sh` in `$DEPS/Hunyuan3D-2` (venv `.venv`, Python 3.11, CPU).
Model: `tencent/Hunyuan3D-2mini`, subfolder `hunyuan3d-dit-v2-mini-turbo` (0.6B), cached in `~/.cache/huggingface`.
Licence: Tencent Hunyuan Community License (no use in the EU, UK or South Korea; read it before commercial use).

## Run

```bash
DEPS=${DEPS:-/home/user/3d-skills}   # where setup.sh installed the dependencies; run these from the root of this repo
HF_HUB_DISABLE_XET=1 $DEPS/Hunyuan3D-2/.venv/bin/python -I tools/hunyuan3d_image_to_mesh.py <image.png> <out.glb>
blender -b --python tools/render_glb.py -- <out.glb> <preview.png>   # optional clay render
```

An RGB image gets its background removed automatically (rembg); RGBA is used as is.
Output: `<out>_raw.glb` (straight from the model) and `<out>.glb` (floaters and degenerate faces removed).

## Notes for this machine

- Shape only. Texture generation (`Hunyuan3DPaintPipeline`) needs CUDA-compiled rasterizer extensions and a GPU: not available here.
- CPU timing at octree resolution 192: about 2 min of diffusion and 9 min of volume decoding. Peak RAM is about 10 GB, so run nothing else heavy at the same time.
- Pinned versions: `transformers 4.51.3`, `diffusers 0.33.1`, `huggingface_hub 0.36.2`. transformers 5.x breaks loading (DINOv2 keys renamed).
- `libopengl0` (apt) is needed by pymeshlab for the mesh clean-up.
