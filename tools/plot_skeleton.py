import json, sys, numpy as np, matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
d = json.load(open(sys.argv[1])); V = np.array(d["verts"])
fig, axs = plt.subplots(1, 2, figsize=(10, 5.5))
for ax, (i, j, t) in zip(axs, [(0, 2, "front (X-Z)"), (1, 2, "side (Y-Z)")]):
    ax.scatter(V[:, i], V[:, j], s=0.5, c="#b8bcc8")
    for h, tl, p, n in d["bones"]:
        ax.plot([h[i], tl[i]], [h[j], tl[j]], "-", c="#d62020", lw=2.5); ax.plot(h[i], h[j], "o", c="#801010", ms=5)
    ax.set_aspect("equal"); ax.set_title(t); ax.axis("off")
fig.suptitle(f"UniRig: {len(d['bones'])} bones predicted for the Hunyuan3D-2 penguin (CPU)"); plt.tight_layout(); plt.savefig(sys.argv[2], dpi=110)
