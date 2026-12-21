---
name: unirig
description: Predict a skeleton (armature) for a 3D model with VAST UniRig and export it as FBX. Use when the user wants to auto-rig a character or creature mesh (GLB, OBJ, FBX, VRM).
---

# UniRig (mesh → skeleton)

Installed by `setup.sh` in `$DEPS/UniRig` (venv `.venv`, Python 3.11, CPU, bpy 4.2, torch_scatter/torch_cluster built for CPU, spconv CPU).

## Run: skeleton prediction (works on CPU)

```bash
REPO=$(pwd); DEPS=${DEPS:-/home/user/3d-skills}   # where setup.sh installed the dependencies; run these from the root of this repo
cd $DEPS/UniRig && . .venv/bin/activate   # input/output paths must be absolute from here
HF_HUB_DISABLE_XET=1 PYTHONPATH=$REPO/tools/flash_attn_stub \
  bash launch/inference/generate_skeleton.sh \
  --skeleton_task configs/task/quick_inference_skeleton_cpu.yaml \
  --input <mesh.glb> --output <skeleton.fbx>
```

To check the result: `blender -b --python $REPO/tools/export_skeleton_json.py -- <mesh.glb> <skeleton.fbx> skel.json`, then `$DEPS/map-anything/.venv/bin/python $REPO/tools/plot_skeleton.py skel.json plot.png` (any Python with numpy and matplotlib).

## CPU adaptations (`setup.sh` adds these files to the UniRig checkout, the originals are unchanged)

- `configs/task/quick_inference_skeleton_cpu.yaml`: `accelerator: cpu` and `precision: 32-true`.
- `configs/model/unirig_ar_350m_cpu.yaml`: `sdpa` attention instead of `flash_attention_2`.
- `configs/system/ar_inference_articulationxl_cpu.yaml`: beam search 3 instead of 15, which is faster but can lower skeleton quality.
- `tools/flash_attn_stub`: an empty `flash_attn` module, because `run.py` imports the skinning model even for the skeleton step.

## Not possible here

Skinning (`generate_skin.sh`) and the final merge need real `flash_attn`, which is CUDA-only. Run them on a machine with an NVIDIA GPU.
