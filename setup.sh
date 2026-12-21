#!/usr/bin/env bash
# Install the dependencies these skills use (Ubuntu 24.04, CPU only). Safe to run again.
#   DEPS   where the upstream repos and their virtualenvs go (default /home/user/3d-skills;
#          if you change it, change the path in .mcp.json too)
# Needs: git, uv, and apt (run as root or with sudo). Model weights download on first use.
set -euo pipefail

DEPS="${DEPS:-/home/user/3d-skills}"
SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo"
command -v uv >/dev/null || { echo "uv is required: https://docs.astral.sh/uv/getting-started/installation/"; exit 1; }
export DISABLE_TELEMETRY=true BLENDER_MCP_DISABLE_TELEMETRY=true MCP_DISABLE_TELEMETRY=true
mkdir -p "$DEPS"; cd "$DEPS"
step() { echo; echo "==> $*"; }

step "System packages: Blender, a virtual display, and what Blender's Python and pymeshlab need"
$SUDO apt-get update -qq
$SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq blender xvfb python3-requests python3-numpy libopengl0 >/dev/null

step "Upstream repositories"
clone() { [ -d "$2/.git" ] || git clone --depth 1 -q "https://github.com/$1.git" "$2"; }
clone facebookresearch/map-anything map-anything
clone ahujasid/blender-mcp blender-mcp
clone Tencent-Hunyuan/Hunyuan3D-2 Hunyuan3D-2
clone VAST-AI-Research/UniRig UniRig
venv() { [ -x "$1/.venv/bin/python" ] || uv venv -q -p "$2" "$1/.venv"; }

step "MapAnything (Python 3.12)"
venv map-anything 3.12
uv pip install -q --python map-anything/.venv/bin/python -e ./map-anything
# MapAnything loads DINOv2 through torch.hub; keep a local copy so no GitHub probe is needed.
HUB="${TORCH_HOME:-$HOME/.cache/torch}/hub"; mkdir -p "$HUB"
[ -d "$HUB/facebookresearch_dinov2_main" ] || git clone --depth 1 -q https://github.com/facebookresearch/dinov2.git "$HUB/facebookresearch_dinov2_main"

step "Hunyuan3D-2 (Python 3.11; transformers 5.x breaks its weights, so pin 4.x)"
PINS=("transformers>=4.48,<4.52" "diffusers>=0.32,<0.34" "huggingface_hub<1.0")
venv Hunyuan3D-2 3.11
uv pip install -q --python Hunyuan3D-2/.venv/bin/python -r Hunyuan3D-2/requirements.txt "${PINS[@]}"
uv pip install -q --python Hunyuan3D-2/.venv/bin/python -e ./Hunyuan3D-2 "${PINS[@]}"

step "UniRig (Python 3.11, CPU: no flash_attn, CPU builds of spconv/torch_scatter/torch_cluster)"
venv UniRig 3.11
grep -v flash_attn UniRig/requirements.txt > UniRig/.requirements-cpu.txt
uv pip install -q --python UniRig/.venv/bin/python torch torchvision -r UniRig/.requirements-cpu.txt "numpy==1.26.4" spconv
TORCH_CUDA_ARCH_LIST="" FORCE_CUDA=0 MAX_JOBS=2 \
  uv pip install -q --python UniRig/.venv/bin/python --no-build-isolation torch_scatter torch_cluster
( cd UniRig
  sed 's/_attn_implementation: flash_attention_2/_attn_implementation: sdpa/' \
    configs/model/unirig_ar_350m_1024_81920_float32.yaml > configs/model/unirig_ar_350m_cpu.yaml
  sed 's/num_beams: 15/num_beams: 3/' \
    configs/system/ar_inference_articulationxl.yaml > configs/system/ar_inference_articulationxl_cpu.yaml
  sed -e 's/model: unirig_ar_350m_1024_81920_float32/model: unirig_ar_350m_cpu/' \
      -e 's/system: ar_inference_articulationxl$/system: ar_inference_articulationxl_cpu/' \
      -e 's/precision: bf16-mixed/precision: 32-true/' -e 's/accelerator: gpu/accelerator: cpu/' \
    configs/task/quick_inference_skeleton_articulationxl_ar_256.yaml > configs/task/quick_inference_skeleton_cpu.yaml )

step "Blender MCP server and addon (telemetry off, Poly Haven on)"
( cd blender-mcp && uv sync -q )
BV="$(blender --version 2>/dev/null | awk '/^Blender/{split($2, v, "."); print v[1] "." v[2]; exit}')"
ADDONS="$HOME/.config/blender/$BV/scripts/addons"; mkdir -p "$ADDONS"
BLENDERMCP_ADDONS_DIR="$ADDONS" blender-mcp/.venv/bin/mcp-for-blender install-addon
blender -b --python-expr "
import bpy, addon_utils
addon_utils.enable('blender_mcp', default_set=True, persistent=True)
p = bpy.context.preferences.addons['blender_mcp'].preferences
p.use_polyhaven = True
bpy.ops.wm.save_userpref()
print('blender_mcp enabled, use_polyhaven =', p.use_polyhaven)" 2>&1 | grep -E "blender_mcp enabled|Error" || true

step "Done. Dependencies are in $DEPS"
