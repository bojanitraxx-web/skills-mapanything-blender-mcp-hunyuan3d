"""MapAnything CPU test: 3 images -> metric point cloud (PLY) + camera poses."""
import sys, time, numpy as np, torch
import torch.hub as _hub
# torch.hub's GitHub branch probe is refused by this sandbox's proxy; the repo is pre-cloned in the hub cache.
_hub._parse_repo_info = lambda github: (*github.split(':')[0].split('/'), 'main')
from mapanything.models import MapAnything
from mapanything.utils.image import load_images

img_dir, out_ply = sys.argv[1], sys.argv[2]
torch.set_num_threads(4)
t0 = time.time()
model = MapAnything.from_pretrained("facebook/map-anything-apache").to("cpu").eval()
print(f"model loaded in {time.time()-t0:.0f}s, params={sum(p.numel() for p in model.parameters())/1e6:.0f}M", flush=True)
views = load_images(img_dir)
print("views:", len(views), views[0]["img"].shape, flush=True)
t0 = time.time()
with torch.no_grad():
    preds = model.infer(views, memory_efficient_inference=True, use_amp=False,
                        apply_mask=True, mask_edges=True, apply_confidence_mask=False)
print(f"inference in {time.time()-t0:.0f}s", flush=True)
pts, cols = [], []
for i, p in enumerate(preds):
    m = p["mask"][0, ..., 0].bool()
    pts.append(p["pts3d"][0][m].cpu().numpy()); cols.append(p["img_no_norm"][0][m].cpu().numpy())
    print(f"view {i}: cam position (m) = {np.round(p['cam_trans'][0].cpu().numpy(), 2)}, "
          f"focal(px) = {p['intrinsics'][0][0,0].item():.0f}, median depth (m) = {p['depth_z'][0].median().item():.2f}")
P = np.concatenate(pts); C = (np.clip(np.concatenate(cols), 0, 1) * 255).astype(np.uint8)
with open(out_ply, "w") as f:
    f.write(f"ply\nformat ascii 1.0\nelement vertex {len(P)}\nproperty float x\nproperty float y\nproperty float z\n"
            "property uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n")
    for (x, y, z), (r, g, b) in zip(P, C):
        f.write(f"{x:.4f} {y:.4f} {z:.4f} {r} {g} {b}\n")
print(f"wrote {len(P)} points to {out_ply}")
# Camera baseline check: true cameras are 6 m from the centre, 30 deg apart -> ~3.1 m between neighbours
t = [p["cam_trans"][0].cpu().numpy() for p in preds]
print("distance cam0-cam1 = %.2f m, cam1-cam2 = %.2f m (ground truth 3.11 m)" % (np.linalg.norm(t[0]-t[1]), np.linalg.norm(t[1]-t[2])))
