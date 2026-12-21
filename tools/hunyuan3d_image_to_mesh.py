"""Hunyuan3D-2mini-Turbo shape generation on CPU: one image -> mesh (GLB)."""
import sys, time, torch
from PIL import Image
from hy3dgen.rembg import BackgroundRemover
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline, FloaterRemover, DegenerateFaceRemover

img_path, out_glb = sys.argv[1], sys.argv[2]
torch.set_num_threads(4)
t0 = time.time()
pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
    "tencent/Hunyuan3D-2mini", subfolder="hunyuan3d-dit-v2-mini-turbo",
    use_safetensors=True, variant="fp16", device="cpu", dtype=torch.float32)
print(f"pipeline loaded in {time.time()-t0:.0f}s", flush=True)

image = Image.open(img_path)
print("input mode:", image.mode, image.size, flush=True)
if image.mode != "RGBA":
    image = BackgroundRemover()(image.convert("RGB"))
t0 = time.time()
mesh = pipe(image=image, num_inference_steps=5, octree_resolution=192, num_chunks=8000,
            generator=torch.manual_seed(12345), output_type="trimesh")[0]
print(f"shape generated in {time.time()-t0:.0f}s", flush=True)
mesh.export(out_glb.replace(".glb", "_raw.glb"))
mesh = DegenerateFaceRemover()(FloaterRemover()(mesh))
mesh.export(out_glb)
print(f"wrote {out_glb}: {len(mesh.vertices)} vertices, {len(mesh.faces)} faces, "
      f"watertight={mesh.is_watertight}, extents={mesh.extents.round(2)}")
