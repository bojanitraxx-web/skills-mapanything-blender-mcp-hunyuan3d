"""Rendus RGBA par element -> traces vectoriels -> EPS (aplats uniquement, sans image ni transparence)."""
import os, sys, math
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
import contourpy
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, '..')
W, H = 1920, 1080            # points PostScript (16:9)
U = W/16                     # 1 unite canevas = 120 pt
CROP = {'moon': (12.1, 15.8, 4.7, 8.5), 'C': (13, 15.1, 4.3, 9), 'B': (13.6, 15.9, 0, 9), 'A': (10.8, 13.9, 0, 9)}
Q = 50                       # precision : 1/50 pt

DY = {'C': .20}              # petite lanterne remontee : son pendentif degage la corne de la lune
UP = 2                       # sur-echantillonnage cubique avant extraction des contours
STEP = {'moon': 1.0}         # ecart de luminance entre deux bandes
STEP_DEF = float(os.environ.get('STEP', 7)); TOL = float(os.environ.get('TOL', .34)); AMIN = float(os.environ.get('AMIN', 7))

def load(el):
    import cv2
    im = np.asarray(Image.open(f'{D}/final/{el}.png').convert('RGBA')).astype(np.float32)
    al, rgb = im[..., 3], im[..., :3]
    from scipy import ndimage as nd
    idx = nd.distance_transform_edt(al < 235, return_distances=False, return_indices=True)
    rgb = rgb[idx[0], idx[1]]                              # couleurs prolongees sous l'anticrenelage
    h, w = al.shape; sz = (w*UP, h*UP)
    rgb = np.clip(cv2.resize(rgb, sz, interpolation=cv2.INTER_CUBIC), 0, 255); al = cv2.resize(al, sz, interpolation=cv2.INTER_LINEAR)
    if el == 'moon':                                       # teinte = fonction lisse de la luminance
        rgb = cv2.GaussianBlur(rgb, (0, 0), 3); L = rgb @ np.array([.30, .59, .11], np.float32); s_ = al > 235
        k = np.clip(L, 0, 255).astype(int); n = np.bincount(k[s_], minlength=256).astype(float)
        R_ = np.stack([nd.gaussian_filter1d(np.bincount(k[s_], weights=rgb[..., c][s_], minlength=256), 7)/np.maximum(nd.gaussian_filter1d(n, 7), 1e-6) for c in range(3)], 1)
        rgb = np.stack([np.interp(L, np.arange(256), R_[:, c]) for c in range(3)], -1).astype(np.float32)
        rgb = 255*(1-(1-rgb/255)**np.array([1.45, 1.38, 1.22], np.float32))   # lune plus lumineuse
    al = cv2.GaussianBlur(al, (0, 0), 1.1)
    return rgb, al

G = {}
def _init(rgb, F, M, lum):
    import cv2
    G.update(rgb=rgb, F=F, Fo=cv2.morphologyEx(F, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))), M=M, lum=lum, ch=np.stack([rgb[..., 0]-rgb[..., 1], rgb[..., 1]-rgb[..., 2]], -1))

def ring_ps(r, M):
    """anneau (px) -> chemin PostScript lisse ; coins vifs conserves"""
    ox, sx, oy, sy = M; P = r[:-1]; n = len(P)
    if n < 3: return None
    nx, pv = np.roll(P, -1, 0), np.roll(P, 1, 0)
    d1 = nx-P; L = np.hypot(d1[:, 0], d1[:, 1])+1e-9; d0 = P-pv; L0 = np.roll(L, 1)
    u1, u0 = d1/L[:, None], d0/L0[:, None]
    ca = (u1*u0).sum(1); T = u1*L0[:, None]+u0*L[:, None]; T /= (np.hypot(T[:, 0], T[:, 1])+1e-9)[:, None]
    smooth = ca > .5
    crs = lambda a, b: np.abs(a[:, 0]*b[:, 1]-a[:, 1]*b[:, 0])
    ha = np.minimum(L/3, .35/(.75*crs(T, u1)+1e-6)); T2 = np.roll(T, -1, 0); hb = np.minimum(L/3, .35/(.75*crs(T2, u1)+1e-6))
    s2 = np.roll(smooth, -1)
    A = np.where(smooth[:, None], P+T*ha[:, None], P+u1*(L/3)[:, None]); Bz = np.where(s2[:, None], nx-T2*hb[:, None], nx-u1*(L/3)[:, None])
    q = lambda a: np.stack([(ox+a[:, 0]*sx)*Q, (oy-a[:, 1]*sy)*Q], 1).round().astype(int)
    p, a, b, e = q(P), q(A), q(Bz), q(nx); out = [f'{p[0,0]} {p[0,1]} m']; curve = (smooth | s2) & (L > 2.6)
    for k in range(n):
        if curve[k]: out.append('%d %d %d %d %d %d c' % (*(a[k]-p[k]), *(b[k]-p[k]), *(e[k]-p[k])))
        elif k < n-1 and (e[k] != p[k]).any(): out.append('%d %d l' % tuple(e[k]-p[k]))
    out.append('h'); return ' '.join(out) if len(out) > 3 else None

def level(args):
    lo, hi, amin, tol, hue = args; from scipy import ndimage as nd
    F, rgb, M = G['F' if hue is not None else 'Fo'], G['rgb'], G['M']; h, w = F.shape; hue = hue or ()
    mask = F >= lo
    if not mask.any(): return []
    lab, n = nd.label(mask); band = mask & (G['lum'] < hi); ids = np.arange(n+1)
    cnt = np.bincount(lab[band], minlength=n+1); full = np.bincount(lab.ravel(), minlength=n+1)
    col = np.stack([np.bincount(lab[band], weights=rgb[..., k][band], minlength=n+1) for k in range(3)], 1)
    fcol = np.stack([np.bincount(lab.ravel(), weights=rgb[..., k].ravel(), minlength=n+1) for k in range(3)], 1)
    col = np.where((cnt > 0)[:, None], col/np.maximum(cnt, 1)[:, None], fcol/np.maximum(full, 1)[:, None])
    res = polys(F, lo, lab, col, amin, tol, M)
    # retouches de teinte : zones de la bande dont la chrominance s'ecarte de la moyenne
    if len(hue):
        ch = G['ch']; near = mask & (G['lum'] < hi+2*(min(hi, lo+20)-lo))
        dev = np.hypot(ch[..., 0]-(col[:, 0]-col[:, 1])[lab], ch[..., 1]-(col[:, 1]-col[:, 2])[lab])
        P = np.where(near, np.minimum(dev, (F-lo)*8), -1).astype(np.float32)
        for T in hue:
            pm = P >= T
            if (pm & band).sum() < amin*3: break
            l2, n2 = nd.label(pm); b2 = pm & band; k2 = np.bincount(l2[b2], minlength=n2+1)
            c2 = np.stack([np.bincount(l2[b2], weights=rgb[..., k][b2], minlength=n2+1) for k in range(3)], 1)/np.maximum(k2, 1)[:, None]
            c2[k2 < amin*2] = -1                           # presque entierement recouverte : inutile
            res += polys(P, T, l2, c2, amin*3, tol*1.5, M)
    return res

def polys(F, lo, lab, col, amin, tol, M):
    from shapely.geometry import LinearRing
    h, w = F.shape; cg = contourpy.contour_generator(z=F, fill_type=contourpy.FillType.OuterOffset)
    pts, offs = cg.filled(lo, 1e9); res = []
    for p, o in zip(pts, offs):
        r0 = p[o[0]:o[1]]; x, y = r0[:, 0], r0[:, 1]
        area = abs(np.dot(x[:-1], y[1:])-np.dot(x[1:], y[:-1]))/2
        if area < amin: continue
        fx, fy = float(x[0]), float(y[0]); best = None     # pixel interieur voisin du premier sommet
        for xx in {math.floor(fx), math.ceil(fx)}:
            for yy in {math.floor(fy), math.ceil(fy)}:
                if 0 <= xx < w and 0 <= yy < h and (best is None or F[yy, xx] > best[0]): best = (F[yy, xx], lab[yy, xx])
        if not best[1] or col[best[1]][0] < 0: continue
        c = col[best[1]]; segs = []
        for a, b in zip(o[:-1], o[1:]):
            r = p[a:b]
            if a and abs(np.dot(r[:-1, 0], r[1:, 1])-np.dot(r[1:, 0], r[:-1, 1]))/2 < amin: continue
            t = ring_ps(np.asarray(LinearRing(r).simplify(tol).coords)+.5, M)
            if t: segs.append(t)
        if segs: res.append((tuple(int(round(v)) for v in c), '\n'.join(segs)))
    return res

def trace(el, out):
    rgb, al = load(el); h, w = al.shape
    lum = rgb @ np.array([.30, .59, .11], np.float32)
    F = np.minimum(lum, (al-127.5)*3.5).astype(np.float32); F = np.pad(F, 0)
    # hors silhouette -> tres negatif ; bord du cadre ferme
    st = STEP.get(el, STEP_DEF); inside = al > 200; lo, hi = np.percentile(lum[inside], [.3, 99.8])
    lv = np.arange(lo+st, hi, st) if el == 'moon' else np.concatenate([np.arange(lo+st, 165, st), np.arange(165, hi, st*.55)])
    lv = np.concatenate([[0.0], lv, [1e9]])
    x0, x1, y0, y1 = CROP[el]; M = (x0*U, (x1-x0)*U/w, (y1+DY.get(el, 0))*U, (y1-y0)*U/h)
    jobs = []
    for a, b in zip(lv[:-1], lv[1:]):
        jobs.append((a, b, AMIN if el != 'moon' else 60, TOL, (13, 28) if el != 'moon' else ()))
        if el != 'moon' and 0 < a and b < 1e9 and b-a > 2:  # paliers intermediaires, seulement sur les grandes surfaces
            jobs += [(a+(b-a)*k/3, b, 700, .8, None) for k in (1, 2)]
    n = 0; last = None
    with ProcessPoolExecutor(int(os.environ.get('NP', 4)), initializer=_init, initargs=(rgb, F, M, lum)) as ex:
        for res in ex.map(level, jobs):
            for c, t in res:
                if c != last: out.append('%d %d %d k' % c); last = c
                out.append(t+' f'); n += 1
    return n

# ---------------------------------------------------------------- fond : bandes emboitees d'un champ scalaire
def ramp(t):
    """bleu nuit -> bleu profond -> halo chaud"""
    xs = [0, .25, .50, .72, .86, 1.0]
    cs = np.array([(4, 8, 32), (6, 14, 50), (11, 25, 78), (24, 39, 98), (66, 62, 104), (140, 104, 88)], float)
    # interpolation lissee
    from scipy.interpolate import PchipInterpolator
    return np.clip(PchipInterpolator(xs, cs)(t), 0, 255)

def field(x, y):
    """x, y en unites canevas (y vers le haut)"""
    lin = .30*np.clip((x*.62+(9-y)*.38)/13.3, 0, 1)                           # degrade general
    big = .30*np.exp(-(((x-13.3)/4.4)**2+((y-4.5)/4.8)**2))                   # lueur bleue derriere les lanternes
    warm = .26*np.exp(-(((x-12.35)/1.75)**2+((y-3.2)/2.3)**2)) + .23*np.exp(-(((x-14.72)/1.25)**2+((y-2.6)/1.5)**2)) \
         + .20*np.exp(-(((x-13.9)/1.7)**2+((y-6.5)/1.8)**2))
    return lin+big+warm

def background(out, N=320):
    gx, gy = np.linspace(-.1, 16.1, 811), np.linspace(-.1, 9.1, 461)
    Z = field(*np.meshgrid(gx, gy)); lo, hi = Z.min(), Z.max(); lv = np.linspace(lo, hi, N+1)
    c = ramp((lv[:-1]+lv[1:])/2)/255
    out.append('%.4f %.4f %.4f setrgbcolor 0 0 %d %d rectfill' % (*c[0], W*Q, H*Q)); n = 1
    cg = contourpy.contour_generator(gx, gy, Z, fill_type=contourpy.FillType.OuterOffset)
    from shapely.geometry import Polygon
    for i in range(1, N):
        pts, offs = cg.filled(lv[i], hi+1); buf = []
        for p, o in zip(pts, offs):
            for a, b in zip(o[:-1], o[1:]):
                r = p[a:b]
                if len(r) < 8: continue
                r = np.asarray(Polygon(r).exterior.simplify(.0006).coords)
                r = np.round(np.clip(r, [-.05, -.05], [16.05, 9.05])*U*Q).astype(int); dl = np.diff(r, axis=0)
                buf.append(f'{r[0,0]} {r[0,1]} m '+' '.join(f'{x} {y} l' for x, y in dl[:-1] if x or y)+' h')
        if buf: out.append('%.4f %.4f %.4f setrgbcolor ' % tuple(c[i])+'\n'.join(buf)+' f'); n += 1
    return n

HEAD = f"""%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 {W} {H}
%%HiResBoundingBox: 0.000 0.000 {W}.000 {H}.000
%%Title: Lanternes dorees et croissant de lune
%%Creator: vectorize.py
%%LanguageLevel: 2
%%DocumentData: Clean7Bit
%%DocumentProcessColors: Cyan Magenta Yellow Black
%%Pages: 1
%%EndComments
%%BeginProlog
/LanternDict 12 dict def LanternDict begin
/m {{moveto}} bind def /l {{rlineto}} bind def /c {{rcurveto}} bind def /h {{closepath}} bind def /f {{fill}} bind def
/k {{255 div 3 1 roll 255 div 3 1 roll 255 div 3 1 roll setrgbcolor}} bind def
end
%%EndProlog
%%Page: 1 1
LanternDict begin gsave
0 0 {W} {H} rectclip
{1/Q} {1/Q} scale
"""
if __name__ == '__main__':
    names = {'moon': 'Croissant de lune', 'A': 'Grande lanterne', 'B': 'Lanterne ronde', 'C': 'Petite lanterne'}
    if sys.argv[1] == 'frag':
        el = sys.argv[2]; o = [f'% ==== {names[el]} ====']; n = trace(el, o)
        open(f'{D}/frag_{el}.ps', 'w').write('\n'.join(o)); print(el, n, 'traces'); sys.exit()
    out_file = sys.argv[1]; els = sys.argv[2].split(',') if len(sys.argv) > 2 else ['moon', 'C', 'B', 'A']
    out = [HEAD, '% ==== Fond degrade bleu nuit ====']; st = {'fond': background(out)}
    for el in els:
        t = open(f'{D}/frag_{el}.ps').read(); st[el] = t.count(' f\n')+1; out.append(t)
    out.append('grestore end\nshowpage\n%%Trailer\n%%EOF\n')
    # lignes DSC <= 255 caracteres
    txt = '\n'.join(out); lines = []
    for L in txt.split('\n'):
        while len(L) > 240:
            k = L.rfind(' ', 0, 240); lines.append(L[:k]); L = L[k+1:]
        lines.append(L)
    open(out_file, 'w').write('\n'.join(lines)); print(st, 'total', sum(st.values()), '%.1f Mo' % (os.path.getsize(out_file)/1e6))
