import sys, numpy as np, matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from PIL import Image
ply, imgdir, out = sys.argv[1:4]
d = np.loadtxt(ply, skiprows=10)[::4]; P, C = d[:, :3], d[:, 3:] / 255
fig = plt.figure(figsize=(15, 4.4))
for i in range(3):
    ax = fig.add_subplot(1, 5, i + 1); ax.imshow(Image.open(f"{imgdir}/view_{i}.png")); ax.set_title(f"input view {i}"); ax.axis("off")
for j, (el, az, t) in enumerate([(-60, -90, "3D points, oblique"), (-90, -90, "3D points, top-down")]):
    ax = fig.add_subplot(1, 5, 4 + j, projection="3d"); ax.scatter(P[:, 0], P[:, 1], P[:, 2], c=C, s=0.3, linewidths=0)
    ax.view_init(elev=el, azim=az); ax.set_title(t); ax.set_axis_off(); ax.set_box_aspect(np.ptp(P, 0))
plt.tight_layout(); plt.savefig(out, dpi=110)
