---
name: mapanything
description: Reconstruct a metric 3D point cloud and camera poses from one or more photos with Meta's MapAnything. Use when the user wants to turn images of a scene or object into 3D points, depth maps or camera positions.
---

# MapAnything (images → 3D point cloud + cameras)

Installed by `setup.sh` in `$DEPS/map-anything` (venv `.venv`, Python 3.12, CPU).
Model: `facebook/map-anything-apache` (Apache 2.0, 1.2B params, ~4.9 GB, cached in `~/.cache/huggingface`).

## Run

```bash
DEPS=${DEPS:-/home/user/3d-skills}   # where setup.sh installed the dependencies; run these from the root of this repo
HF_HUB_DISABLE_XET=1 $DEPS/map-anything/.venv/bin/python -I tools/mapanything_reconstruct.py <image_folder> <out.ply>
$DEPS/map-anything/.venv/bin/python -I tools/plot_pointcloud.py <out.ply> <image_folder> <preview.png>   # optional preview (expects view_0..2.png)
```

Output: a coloured ASCII PLY (opens in Blender: File → Import → PLY) and per-view camera position, focal length and depth printed to stdout.

## Notes for this machine

- No GPU: 3 images at 518×392 take about 20 s plus about 60 s to load the model.
- `HF_HUB_DISABLE_XET=1` is required: the Hugging Face "xet" download host is blocked here.
- The script patches `torch.hub._parse_repo_info` because the sandbox refuses torch.hub's GitHub probe; DINOv2 is pre-cloned in `~/.cache/torch/hub/facebookresearch_dinov2_main`.
- Metric scale is only reliable on real photos. On synthetic CG renders the geometry is consistent but the absolute scale can be off by about 2.5×.
