"""Scene 3D : lanternes dorees + croissant (pip install bpy shapely numpy).
Eclairage : HDRI CC0 Poly Haven "ferndale_studio_09" (1k .hdr) a placer dans ../hdri/.
Apercu  : python scene.py --el all --scale 0.42 --spp 24 --crop 10.4,16,0,9 --out x.png
Finaux  : --scale 1.25 --spp 56, un rendu par element dans ../final/ (cadrages : CROP dans vectorize.py)
Puis    : python vectorize.py frag A   (idem B, C, moon)   et   python vectorize.py sortie.eps
"""
import bpy, bmesh, math, argparse, os, sys
import numpy as np
import shapely, shapely.affinity as aff
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union
from mathutils import Vector, Matrix

ap = argparse.ArgumentParser()
ap.add_argument('--el', default='all')
ap.add_argument('--scale', type=float, default=0.5)   # 1.0 = 3840x2160
ap.add_argument('--spp', type=int, default=32)
ap.add_argument('--out', default='out.png')
ap.add_argument('--crop', default='')                 # x0,x1,y0,y1 en unites canevas (16x9)
a = ap.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__))
pi = math.pi

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ------------------------------------------------------------------ materiaux
def gold(name, base=(1.0, .69, .25), rough=.2, bevel=.008, ao=.12, dark=(.26, .115, .022)):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    p.inputs['Metallic'].default_value = 1
    p.inputs['Roughness'].default_value = rough
    if bevel:
        b = n.new('ShaderNodeBevel'); b.samples = 4; b.inputs['Radius'].default_value = bevel
        l.new(b.outputs['Normal'], p.inputs['Normal'])
    # patine dans les creux : donne du relief a l'ornement
    o = n.new('ShaderNodeAmbientOcclusion'); o.samples = 6; o.inputs['Distance'].default_value = ao
    r = n.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position = .18; r.color_ramp.elements[0].color = (*dark, 1)
    r.color_ramp.elements[1].position = .78; r.color_ramp.elements[1].color = (*base, 1)
    l.new(o.outputs['AO'], r.inputs[0]); l.new(r.outputs[0], p.inputs['Base Color'])
    return m

def glow(name, zc, h, hot=(1, .83, .34), mid=(1, .60, .11), edge=(.95, .29, .015), s=5.0):
    """verre ambre eclaire de l'interieur : plus clair au centre (flamme) et de face"""
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputMaterial'); em = n.new('ShaderNodeEmission')
    g = n.new('ShaderNodeNewGeometry'); sep = n.new('ShaderNodeSeparateXYZ')
    l.new(g.outputs['Position'], sep.inputs[0])
    dz = n.new('ShaderNodeMath'); dz.operation = 'SUBTRACT'; dz.inputs[1].default_value = zc
    l.new(sep.outputs['Z'], dz.inputs[0])
    q = n.new('ShaderNodeMath'); q.operation = 'DIVIDE'; q.inputs[1].default_value = h
    l.new(dz.outputs[0], q.inputs[0])
    q2 = n.new('ShaderNodeMath'); q2.operation = 'POWER'; q2.inputs[1].default_value = 2
    ab = n.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; l.new(q.outputs[0], ab.inputs[0]); l.new(ab.outputs[0], q2.inputs[0])
    lw = n.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = .5
    f2 = n.new('ShaderNodeMath'); f2.operation = 'MULTIPLY'; f2.inputs[1].default_value = .95
    l.new(lw.outputs['Facing'], f2.inputs[0])
    ad = n.new('ShaderNodeMath'); ad.operation = 'ADD'; l.new(q2.outputs[0], ad.inputs[0]); l.new(f2.outputs[0], ad.inputs[1])
    r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    e[0].position = 0; e[0].color = (*hot, 1); e[1].position = 1; e[1].color = (*edge, 1)
    x = e.new(.42); x.color = (*mid, 1)
    l.new(ad.outputs[0], r.inputs[0]); l.new(r.outputs[0], em.inputs['Color'])
    st = n.new('ShaderNodeMapRange'); st.inputs['From Min'].default_value = 0; st.inputs['From Max'].default_value = 1.1
    st.inputs['To Min'].default_value = s; st.inputs['To Max'].default_value = s*.28
    l.new(ad.outputs[0], st.inputs[0]); l.new(st.outputs[0], em.inputs['Strength'])
    l.new(em.outputs[0], out.inputs[0])
    return m

GOLD = gold('or')
GOLD2 = gold('or_rose', base=(1.0, .62, .19), rough=.26)
SATIN = gold('or_satine', base=(1.0, .66, .26), rough=.33, bevel=0)

# ------------------------------------------------------------------ maillage
class Builder:
    def __init__(s, name): s.name, s.objs = name, []
    def add(s, verts, faces, mat, smooth=35, solid=0, offset=0):
        me = bpy.data.meshes.new(s.name); me.from_pydata([tuple(v) for v in verts], [], faces)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if not solid else None
        bm.to_mesh(me); bm.free()
        me.materials.append(mat)
        o = bpy.data.objects.new(s.name, me); sc.collection.objects.link(o)
        if solid:
            md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = solid; md.offset = offset; md.use_even_offset = False
            dg = bpy.context.evaluated_depsgraph_get()
            me2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me2; me = me2
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(smooth))
        s.objs.append(o); return o

def cross(n, lobe=0.0, seg=12):
    """section : n=0 cercle ; n>=3 polygone regulier (r = apotheme) ; lobe>0 cotes"""
    if n == 0:
        return lambda t: 1.0
    if lobe:
        return lambda t: 1 + lobe*(abs(math.sin(n*t/2))**.7 - .5)
    return lambda t: 1/math.cos(((t + pi/n) % (2*pi/n)) - pi/n)

def lathe(B, prof, mat, n=0, lobe=0, rot=0, cx=0, cy=0, segs=96, smooth=35):
    f = cross(n, lobe)
    if n and not lobe:
        k = max(1, segs//n); ts = [2*pi/n*(i + j/k) + pi/n for i in range(n) for j in range(k)]
    else: ts = [2*pi*i/segs for i in range(segs)]
    V, F, m = [], [], len(ts)
    for r, z in prof:
        for t in ts:
            q = max(r, 1e-4)*f(t); V.append((cx + q*math.cos(t+rot), cy + q*math.sin(t+rot), z))
    for i in range(len(prof)-1):
        for j in range(m):
            F.append((i*m+j, i*m+(j+1) % m, (i+1)*m+(j+1) % m, (i+1)*m+j))
    return B.add(V, F, mat, smooth)

def curve_prof(pts, n=40):
    """Catmull-Rom sur les points du profil"""
    P = np.array(pts, float); P = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); out = []
    k = len(P)-3
    for i in range(k):
        p0, p1, p2, p3 = P[i:i+4]
        for t in np.linspace(0, 1, max(2, n//k), endpoint=(i == k-1)):
            out.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3))
    return [(max(0, x), z) for x, z in out]

def torus_prof(r, z, a, b=None, k=14, half=False):
    b = b or a
    return [(r + a*math.cos(t), z + b*math.sin(t)) for t in np.linspace(-pi/2, pi/2, k)] if half else \
           [(r + a*math.cos(t), z + b*math.sin(t)) for t in np.linspace(-pi, pi, k*2)]

def sphere(B, c, r, mat, seg=20, sz=1.0):
    pr = [(r*math.cos(t), c[2] + sz*r*math.sin(t)) for t in np.linspace(-pi/2, pi/2, seg//2+1)]
    return lathe(B, pr, mat, cx=c[0], cy=c[1], segs=seg, smooth=180)

def beads(B, r, z, br, count, mat, n=0, rot=0):
    f = cross(n); pts = []
    if n:
        per = count//n
        for i in range(n):
            t0, t1 = 2*pi/n*i - pi/n, 2*pi/n*i + pi/n
            p0 = np.array([math.cos(t0), math.sin(t0)])*r/math.cos(pi/n); p1 = np.array([math.cos(t1), math.sin(t1)])*r/math.cos(pi/n)
            pts += [p0 + (p1-p0)*j/per for j in range(per)]
    else: pts = [np.array([math.cos(2*pi*i/count), math.sin(2*pi*i/count)])*r for i in range(count)]
    R = np.array([[math.cos(rot), -math.sin(rot)], [math.sin(rot), math.cos(rot)]])
    V, F = [], []; S, K = 12, 8
    for p in pts:
        x, y = R @ p; b0 = len(V)
        for i in range(K+1):
            ph = -pi/2 + pi*i/K
            for j in range(S): V.append((x+br*math.cos(ph)*math.cos(2*pi*j/S), y+br*math.cos(ph)*math.sin(2*pi*j/S), z+br*math.sin(ph)))
        for i in range(K):
            for j in range(S): F.append((b0+i*S+j, b0+i*S+(j+1) % S, b0+(i+1)*S+(j+1) % S, b0+(i+1)*S+j))
    return B.add(V, F, mat, 180)

def tube(B, pts, r, mat, seg=10, closed=False):
    P = [Vector(p) for p in pts]; V, F = [], []; N = len(P)
    up = None
    for i, p in enumerate(P):
        d = (P[(i+1) % N]-P[i-1]) if closed else (P[min(i+1, N-1)]-P[max(i-1, 0)])
        d.normalize()
        if up is None: up = d.orthogonal().normalized()
        up = (up - d*up.dot(d)).normalized(); s = d.cross(up)
        rr = r(i/(N-1)) if callable(r) else r
        for j in range(seg):
            t = 2*pi*j/seg; V.append(p + up*math.cos(t)*rr + s*math.sin(t)*rr)
    for i in range(N if closed else N-1):
        k = (i+1) % N
        for j in range(seg): F.append((i*seg+j, i*seg+(j+1) % seg, k*seg+(j+1) % seg, k*seg+j))
    if not closed: F += [tuple(range(seg))[::-1], tuple((N-1)*seg+j for j in range(seg))]
    return B.add(V, F, mat, 60)

def sheet(B, poly, fmap, mat, du, dv, th=.035):
    """plaque ajouree 2D (shapely) -> surface courbe, decoupee sur une grille pour suivre la courbure"""
    x0, y0, x1, y1 = poly.bounds; V, F = [], []
    nx, ny = max(1, math.ceil((x1-x0)/du)), max(1, math.ceil((y1-y0)/dv))
    xs, ys = np.linspace(x0, x1, nx+1), np.linspace(y0, y1, ny+1)
    shapely.prepare(poly)
    for i in range(nx):
        for j in range(ny):
            c = box(xs[i], ys[j], xs[i+1], ys[j+1])
            g = c if poly.contains(c) else poly.intersection(c)
            for p in getattr(g, 'geoms', [g]):
                if p.geom_type != 'Polygon' or p.area < 1e-7: continue
                for t in shapely.constrained_delaunay_triangles(p).geoms:
                    q = shapely.geometry.polygon.orient(t).exterior.coords[:3]
                    if t.area < 1e-10: continue
                    b0 = len(V); V += [fmap(*k) for k in q]; F.append((b0, b0+1, b0+2))
    return B.add(V, F, mat, 40, solid=th)

# ------------------------------------------------------------------ motifs geometriques
def hankin(poly, ang):
    P = np.array(poly); n = len(P); c = P.mean(0); M, D = [], []
    for i in range(n):
        p, q = P[i], P[(i+1) % n]; e = (q-p)/np.linalg.norm(q-p); m = (p+q)/2
        nrm = np.array([-e[1], e[0]]); nrm = nrm if nrm @ (c-m) > 0 else -nrm
        M.append(m); D.append((nrm*math.sin(ang)+e*math.cos(ang), nrm*math.sin(ang)-e*math.cos(ang)))
    out = []
    for i in range(n):
        j = (i+1) % n; A = np.array([D[i][0], -D[j][1]]).T
        s, _ = np.linalg.solve(A, M[j]-M[i]); X = M[i]+D[i][0]*s
        out.append(LineString([M[i], X, M[j]]))
    return out

def tiling_488(w, h, a_, ang=math.radians(67.5)):
    """octogones + carres -> etoiles a 8 branches ; a_ = pas"""
    s = a_/(1+math.sqrt(2)); L = []; R = a_/2/math.cos(pi/8)
    for i in range(-int(w/a_)-2, int(w/a_)+3):
        for j in range(-int(h/a_)-2, int(h/a_)+3):
            c = np.array([i*a_, j*a_])
            L += hankin([c+R*np.array([math.cos(pi/8+k*pi/4), math.sin(pi/8+k*pi/4)]) for k in range(8)], ang)
            c2 = c+a_/2; r2 = s/math.sqrt(2)
            L += hankin([c2+r2*np.array([math.cos(k*pi/2), math.sin(k*pi/2)]) for k in range(4)], ang)
    return L

def tiling_hex(w, h, a_, ang=math.radians(60), sy=1.0):
    """hexagones -> etoiles a 6 branches ; a_ = pas horizontal"""
    L = []; R = a_/math.sqrt(3); dy = 1.5*R
    for j in range(-int(h/dy)-2, int(h/dy)+3):
        for i in range(-int(w/a_)-2, int(w/a_)+3):
            c = np.array([(i+(j % 2)/2)*a_, j*dy])
            hx = [c+R*np.array([math.cos(pi/6+k*pi/3), math.sin(pi/6+k*pi/3)]) for k in range(6)]
            L += hankin(hx, ang)
            L += [LineString([hx[k]*.0+c+(hx[k]-c)*1.0, c+(hx[k]-c)*.62]) for k in range(6)]
    return [aff.scale(l, 1, sy, origin=(0, 0)) for l in L]

def strokes(L, w): return unary_union([l.buffer(w/2, cap_style='flat', join_style='mitre') for l in L]).buffer(w*.06).simplify(.0008)

def star(c, r, n=8, k=.55, rot=0):
    return Polygon([(c[0]+(r if i % 2 == 0 else r*k)*math.cos(rot+pi*i/n), c[1]+(r if i % 2 == 0 else r*k)*math.sin(rot+pi*i/n)) for i in range(2*n)])

def arch(w, h, spring, n=20):
    """arc brise en accolade, bas en y=0"""
    pts = [(-w, 0), (w, 0), (w, spring)]; H = h-spring
    p0, p1, p2, p3 = np.array([w, spring]), np.array([w*1.02, spring+H*.55]), np.array([w*.28, spring+H*.62]), np.array([0, h])
    c = [(1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t*t*p2+t**3*p3 for t in np.linspace(0, 1, n)[1:]]
    pts += [tuple(p) for p in c]; pts += [(-x, y) for x, y in c[-2::-1]] + [(-w, spring)]
    return Polygon(pts)

# ------------------------------------------------------------------ lanternes
def chain(B, z0, z1, mat, size=.105, wire=.021):
    L = size*2.05; k = math.ceil((z1-z0)/(L*.74))
    for i in range(k):
        zc = z0 + size*.75 + i*L*.74; ax = i % 2; pts = []
        for t in np.linspace(0, 2*pi, 28, endpoint=False):
            u = size*.52*math.cos(t); v = L/2*math.copysign(abs(math.sin(t))**.8, math.sin(t))
            pts.append((u if ax else u*.35, u*.35 if ax else u, zc+v))
        tube(B, pts, wire, mat, 8, True)

def ring(B, z, R, r, mat, rot=.35):
    tube(B, [(R*math.cos(t)*math.cos(rot), R*math.cos(t)*math.sin(rot), z+R*math.sin(t)) for t in np.linspace(0, 2*pi, 48, endpoint=False)], r, mat, 14, True)

def drop(B, c, s, mat):
    pr = curve_prof([(0, -1.0), (.17, -.86), (.27, -.58), (.2, -.28), (.07, -.05), (.05, .06)], 30)
    lathe(B, [(r*s, c[2]+z*s) for r, z in pr], mat, cx=c[0], cy=c[1], segs=24, smooth=180)
    sphere(B, (c[0], c[1], c[2]+.1*s), .09*s, mat, 14)
    sphere(B, (c[0], c[1], c[2]-1.03*s), .05*s, mat, 12)

def prism_lantern(name, n, R, H, taper, pattern, rot, dome_h, cols='twist', em=5.0, chain_to=9.5, zoff=0):
    """R apotheme haut, H hauteur corps ; origine au centre du corps"""
    B = Builder(name); zt, zb = H/2, -H/2; T = math.tan(pi/n)
    rad = lambda z: R*(taper + (1-taper)*(z-zb)/H)
    # --- verre lumineux
    lathe(B, [(0.01, zb+.02), (rad(zb)-.09, zb+.02), (rad(zt)-.09, zt-.02), (0.01, zt-.02)], glow(name+'_g', zoff-.06*H, H*.62, s=em), n=n, rot=rot)
    # --- panneaux ajoures
    for i in range(n):
        t = 2*pi*i/n + rot; nx, ny, tx, ty = math.cos(t), math.sin(t), -math.sin(t), math.cos(t)
        def fm(u, v, d=0):
            z = zb+v; r = rad(z)+d; w = u*rad(z)/R; return (nx*r+tx*w, ny*r+ty*w, z)
        W = R*T; m = .075*W/.55
        ar = aff.translate(arch(W-m*2.3, H-m*3.2, (H-m*3.2)*.70), 0, m*1.6)
        lat = pattern(W, H, (0, H*.46)).intersection(ar.buffer(.01)).buffer(-.0015).buffer(.0015).simplify(.0006)
        sp = box(-W, 0, W, H).difference(ar)
        for sx in (-1, 1):                                  # ecoincons perces
            c = (sx*(W-m*3.4), H-m*3.1)
            sp = sp.difference(star(c, m*1.25, 8, .6, pi/8))
        sheet(B, unary_union([sp]), fm, GOLD, .12, .12, .05)
        sheet(B, lat, lambda u, v: fm(u, v, -.022), GOLD2, 99, 99, .035)
        rim = np.array(ar.exterior.segmentize(.06).coords)[:-1]
        tube(B, [fm(u, v, .03) for u, v in rim], .021, GOLD, 8, True)
        rim2 = np.array(box(-W+m*.55, m*.55, W-m*.55, H-m*.55).exterior.segmentize(.1).coords)[:-1]
        tube(B, [fm(u, v, .028) for u, v in rim2], .011, GOLD, 6, True)
        # colonnette torsadee
        tc = t + pi/n; k = 1/math.cos(pi/n)
        for ph in range(3):
            pts = []
            for z in np.linspace(zb, zt, 90):
                r = rad(z)*k+.012; q = z*13+ph*2*pi/3
                pts.append((r*math.cos(tc)+.026*math.cos(q), r*math.sin(tc)+.026*math.sin(q), z))
            tube(B, pts, .027, GOLD, 8)
        for z in (zb+.06, 0, zt-.06):
            sphere(B, (rad(z)*k*math.cos(tc)*1.012, rad(z)*k*math.sin(tc)*1.012, z), .068, GOLD, 18)
    # --- corniche haute
    c = R
    pr = [(c-.05, zt-.03), (c+.05, zt-.03)] + [(c+.05+.035*math.cos(q), zt+.01+.04*math.sin(q)) for q in np.linspace(-pi/2, pi/2, 8)] + \
         [(c+.05, zt+.055), (c+.06, zt+.08), (c+.10, zt+.12), (c+.17, zt+.15), (c+.21, zt+.155), (c+.225, zt+.17), (c+.225, zt+.215), (c+.21, zt+.23), (c+.12, zt+.235), (c+.05, zt+.24), (c-.02, zt+.24)]
    lathe(B, pr, GOLD, n=n, rot=rot)
    beads(B, c+.135, zt+.112, .024, n*16, GOLD, n=n, rot=rot+0)
    # crete : merlons en feuille
    for i in range(n):
        t = 2*pi*i/n + rot; r0 = c+.17; W = r0*T; cnt = 5; q = 2*W/cnt
        leaf = unary_union([aff.translate(arch(q*.46, q*1.15, q*.34, 10), -W+q*(k+.5), 0) for k in range(cnt)] + [box(-W, -.01, W, q*.2)])
        leaf = leaf.difference(unary_union([aff.translate(arch(q*.21, q*.62, q*.18, 8), -W+q*(k+.5), q*.26) for k in range(cnt)]))
        sheet(B, leaf, lambda u, v, t=t, r0=r0: (math.cos(t)*(r0+v*.18)-math.sin(t)*u, math.sin(t)*(r0+v*.18)+math.cos(t)*u, zt+.225+v), GOLD, .3, .3, .03)
        tc = t+pi/n; k = (c+.19)/math.cos(pi/n)
        drop(B, (k*math.cos(tc), k*math.sin(tc), zt+.10), .30, GOLD)
        sphere(B, (k*math.cos(tc), k*math.sin(tc), zt+.29), .055, GOLD, 18, 1.0)
        sphere(B, (k*math.cos(tc), k*math.sin(tc), zt+.37), .030, GOLD, 14, 1.6)
    # --- dome en accolade, cotele et perce
    z0 = zt+.24; h = dome_h; Rd = c*.97
    ctl = [(Rd*.98, 0), (Rd*1.0, .10*h), (Rd*.93, .27*h), (Rd*.72, .48*h), (Rd*.43, .66*h), (Rd*.20, .82*h), (Rd*.11, 1.0*h)]
    dp = curve_prof(ctl, 72); dr = np.array([p[0] for p in dp]); dz = np.array([p[1] for p in dp])
    N = n*2; f = lambda t: 1+.055*(abs(math.sin(N*t/2))**.6-.6)
    def dm(t, v, d=0):
        z = v*h; r = (np.interp(z, dz, dr)+d)*f(t); return (r*math.cos(t+rot), r*math.sin(t+rot), z0+z)
    lathe(B, [(max(.01, r-.06), z0+z) for r, z in dp], glow(name+'_d', z0+.12*h, h*.75, s=em*1.15), segs=64)
    holes = []; w = 2*pi/N
    for k in range(N):
        t = w*(k+.5)
        holes += [star((0, 0), 1, 8, .55, pi/8)]
        s = holes.pop(); holes.append(aff.translate(aff.scale(s, w*.30, .052*2.2/h*.55*R/.95, origin=(0, 0)), t, .13))
        a1 = aff.scale(arch(1, 2.2, .8, 10), w*.23, .085, origin=(0, 0)); holes.append(aff.translate(a1, t, .235))
        a2 = aff.scale(arch(1, 2.2, .8, 10), w*.17, .055, origin=(0, 0)); holes.append(aff.translate(a2, t, .475))
        for sx in (-1, 1):
            holes.append(aff.translate(aff.scale(Point(0, 0).buffer(1, 6), w*.075, .017, origin=(0, 0)), t+sx*w*.27, .222))
    dome = box(0, 0, 2*pi, 1).difference(unary_union(holes))
    sheet(B, dome, dm, GOLD, w/10, .022, .035)
    for k in range(N):                                      # nervures
        t = w*k; tube(B, [dm(t, v, .012) for v in np.linspace(.0, .98, 40)], lambda q: .024*(1-.55*q), GOLD, 8)
    lathe(B, torus_prof(Rd*1.0, z0+.02, .045, .04), GOLD, segs=96)
    beads(B, Rd*1.03, z0+.085, .021, N*6, GOLD)
    # --- fleuron
    r1 = dr[-1]; z1 = z0+h; s = R/.95
    pr = [(r1*1.05, -.05), (r1*1.9, -.02), (r1*2.0, .01), (r1*1.8, .035), (r1*1.0, .06), (r1*.75, .10)]
    pr = [(r, z*s) for r, z in pr]; pr += [(max(.03, .135*s*math.cos(q)), (.22+.125*math.sin(q))*s) for q in np.linspace(-1.25, 1.25, 16)]
    pr += [(.04*s, .36*s), (.085*s, .375*s), (.09*s, .39*s), (.04*s, .41*s), (.035*s, .46*s)] + [(.075*s*math.cos(q), (.52+.07*math.sin(q))*s) for q in np.linspace(-1.1, 1.5, 12)]
    lathe(B, [(r, z1+z) for r, z in pr], GOLD, segs=48, smooth=50)
    zr = z1+.52*s+.07*s+.12*s; ring(B, zr, .13*s, .026*s, GOLD)
    chain(B, zr+.10*s, chain_to, GOLD, .10*s, .020*s)
    # --- socle
    b = rad(zb)
    pr = [(b-.05, zb+.03), (b+.05, zb+.03)] + [(b+.05+.035*math.cos(q), zb-.01+.04*math.sin(q)) for q in np.linspace(pi/2, -pi/2, 8)] + \
         [(b+.05, zb-.055), (b+.09, zb-.09), (b+.15, zb-.11), (b+.165, zb-.125), (b+.165, zb-.165), (b+.15, zb-.18), (b+.06, zb-.19), (b-.02, zb-.25), (b-.10, zb-.27)]
    lathe(B, pr, GOLD, n=n, rot=rot)
    beads(B, b+.10, zb-.085, .021, n*14, GOLD, n=n, rot=rot)
    for i in range(n):
        tc = 2*pi*i/n+rot+pi/n; k = (b+.13)/math.cos(pi/n); drop(B, (k*math.cos(tc), k*math.sin(tc), zb-.21), .27, GOLD)
    # cul-de-lampe perce
    hb = .50*dome_h; Rb = b*.86; zc = zb-.25
    ctl = [(Rb, 0), (Rb*.95, .18*hb), (Rb*.74, .45*hb), (Rb*.40, .70*hb), (Rb*.18, .88*hb), (Rb*.12, 1.0*hb)]
    bp = curve_prof(ctl, 60); br = np.array([p[0] for p in bp]); bz = np.array([p[1] for p in bp])
    def bm_(t, v, d=0):
        z = v*hb; r = (np.interp(z, bz, br)+d)*f(t); return (r*math.cos(t+rot), r*math.sin(t+rot), zc-z)
    lathe(B, [(max(.01, r-.05), zc-z) for r, z in bp], glow(name+'_b', zc-.1*hb, hb, s=em*1.0), segs=64)
    hl = []
    for k in range(N):
        t = w*(k+.5); hl.append(aff.translate(aff.scale(arch(1, 2.2, .8, 10), w*.24, .15, origin=(0, 0)), t, .16))
    sheet(B, box(0, 0, 2*pi, 1).difference(unary_union(hl)), bm_, GOLD, w/10, .04, .035)
    for k in range(N): tube(B, [bm_(w*k, v, .01) for v in np.linspace(0, .98, 30)], lambda q: .020*(1-.5*q), GOLD, 8)
    ze = zc-hb; q0 = br[-1]
    pr = [(q0, .02), (q0*2.0, .0), (q0*2.1, -.03), (q0*1.2, -.06), (.045*s, -.09)] + [(.10*s*math.cos(q), -.19*s+.10*s*math.sin(q)) for q in np.linspace(1.1, -1.2, 14)] + [(.028*s, -.30*s)]
    lathe(B, [(r, ze+z) for r, z in pr], GOLD, segs=40, smooth=50)
    drop(B, (0, 0, ze-.34*s), .42*s, GOLD)
    return B

def round_lantern(name, R, H, reps, rot, em=5.0, chain_to=9.5, zoff=0):
    """lanterne marocaine bombee ; origine au centre de la panse"""
    B = Builder(name); s = R
    ctl = [(.36, -.98), (.62, -.86), (.90, -.52), (1.0, -.10), (.95, .30), (.74, .68), (.45, .92), (.36, 1.02)]
    bp = curve_prof([(r*R, z*H/2) for r, z in ctl], 90); br = np.array([p[0] for p in bp]); bz = np.array([p[1] for p in bp])
    # abscisse curviligne -> motif peu deforme
    ds = np.concatenate([[0], np.cumsum(np.hypot(np.diff(br), np.diff(bz)))]); S = ds[-1]
    def fm(t, v, d=0):
        r = np.interp(v, ds, br)+d; return (r*math.cos(t+rot), r*math.sin(t+rot), np.interp(v, ds, bz))
    lathe(B, [(r-.07*R, z) for r, z in bp], glow(name+'_g', zoff-.05*H, H*.60, s=em), segs=96)
    p = 2*pi/reps; v0, v1 = S*.13, S*.87
    L = tiling_hex(2*pi, S*2, p, sy=R*.88)
    lat = strokes([aff.translate(aff.scale(l, 1, 1, origin=(0, 0)), pi, S*.47) for l in L if True], .030)
    # largeur de trait homogene : le motif est en radians*R
    lat = lat.intersection(box(0, v0, 2*pi, v1))
    bands = unary_union([box(0, 0, 2*pi, v0+.01), box(0, v1-.01, 2*pi, S)])
    hl = []
    for k in range(reps*2):
        t = p/2*(k+.5)
        hl.append(aff.translate(aff.scale(arch(1, 2.2, .8, 8), p*.13, S*.032, origin=(0, 0)), t, v1+S*.025))
        hl.append(aff.translate(aff.scale(arch(1, 2.2, .8, 8), p*.13, -S*.032, origin=(0, 0)), t, v0-S*.025))
    sheet(B, bands.difference(unary_union(hl)), fm, GOLD, p/8, S*.02, .04*R)
    sheet(B, lat, fm, GOLD2, p/6, S*.03, .04*R)
    for v in (v0, v1):
        r, z = float(np.interp(v, ds, br)), float(np.interp(v, ds, bz))
        lathe(B, torus_prof(r+.012*R, z, .034*R), GOLD, segs=96); beads(B, r+.022*R+(.02*R if v == v0 else -.02*R)*0, z+(.055*R if v == v1 else -.055*R), .020*R, reps*7, GOLD)
    # col haut + petit dome
    rt, zt = br[-1], bz[-1]
    pr = [(rt, zt-.03*s), (rt+.10*s, zt), (rt+.13*s, zt+.03*s), (rt+.13*s, zt+.07*s), (rt+.09*s, zt+.09*s), (rt-.01*s, zt+.10*s), (rt-.03*s, zt+.15*s), (rt-.03*s, zt+.27*s), (rt+.0*s, zt+.31*s), (rt+.08*s, zt+.34*s), (rt+.10*s, zt+.37*s), (rt+.08*s, zt+.40*s), (rt, zt+.41*s)]
    lathe(B, pr, GOLD, segs=96); beads(B, rt-.015*s, zt+.21*s, .035*s, 26, GOLD)
    zd = zt+.40*s
    dp = curve_prof([(rt*1.02, 0), (rt*1.0, .10*s), (rt*.76, .28*s), (rt*.42, .44*s), (rt*.20, .56*s), (rt*.14, .68*s)], 50)
    lathe(B, [(r, zd+z) for r, z in dp], GOLD, n=12, lobe=.12, segs=192, smooth=60)
    z1 = zd+.68*s; r1 = rt*.14
    pr = [(r1, -.03*s), (r1*2.0, 0), (r1*2.0, .03*s), (r1, .05*s)] + [(.11*s*math.cos(q), .16*s+.10*s*math.sin(q)) for q in np.linspace(-1.1, 1.2, 14)] + [(.035*s, .27*s), (.06*s, .30*s), (.03*s, .33*s)]
    lathe(B, [(r, z1+z) for r, z in pr], GOLD, segs=40, smooth=50)
    zr = z1+.33*s+.11*s; ring(B, zr, .115*s, .024*s, GOLD); chain(B, zr+.09*s, chain_to, GOLD, .095*s, .019*s)
    # bas
    rb, zb = br[0], bz[0]
    pr = [(rb, zb+.03*s), (rb+.10*s, zb), (rb+.13*s, zb-.03*s), (rb+.13*s, zb-.07*s), (rb+.08*s, zb-.10*s), (rb-.02*s, zb-.12*s)]
    lathe(B, pr, GOLD, segs=96)
    dp = curve_prof([(rb*.98, -.11*s), (rb*.86, -.24*s), (rb*.50, -.38*s), (rb*.22, -.48*s), (rb*.14, -.56*s)], 40)
    lathe(B, [(r, zb+z) for r, z in dp], GOLD, n=12, lobe=.12, segs=192, smooth=60)
    for k in range(10):
        t = 2*pi*k/10+rot+.2; drop(B, ((rb+.12*s)*math.cos(t), (rb+.12*s)*math.sin(t), zb-.10*s), .24*s, GOLD)
    ze = zb-.56*s
    lathe(B, [(r, ze+z) for r, z in [(rb*.14, .02*s), (rb*.3, 0), (rb*.3, -.03*s), (.04*s, -.06*s)] + [(.09*s*math.cos(q), -.15*s+.09*s*math.sin(q)) for q in np.linspace(1.1, -1.2, 14)] + [(.025*s, -.25*s)]], GOLD, segs=40, smooth=50)
    drop(B, (0, 0, ze-.29*s), .42*s, GOLD)
    return B

def moon(R, r2, off, tilt):
    """croissant sculpte : section lenticulaire, cornes effilees"""
    B = Builder('lune'); m = bpy.data.materials.new('lune'); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']
    p.inputs['Base Color'].default_value = (1.0, .78, .38, 1); p.inputs['Metallic'].default_value = .7
    p.inputs['Roughness'].default_value = .34
    p.inputs['Emission Color'].default_value = (1.0, .70, .27, 1); p.inputs['Emission Strength'].default_value = .22
    p.inputs['Coat Weight'].default_value = .5; p.inputs['Coat Roughness'].default_value = .12
    # intersection des deux cercles -> angle des cornes
    d = off; xi = (R*R-r2*r2+d*d)/(2*d); yi = math.sqrt(R*R-xi*xi)
    aO = math.atan2(yi, xi); aI = math.atan2(yi, xi-d)
    V, F, N, K = [], [], 200, 40
    for i in range(N+1):
        q = i/N; q = .5-.5*math.cos(pi*q)
        # arc exterieur : de +aO a 2pi-aO en passant par pi ; interieur idem
        to = aO+(2*pi-2*aO)*q; ti = aI+(2*pi-2*aI)*q
        o = np.array([R*math.cos(to), R*math.sin(to)]); ii = np.array([d+r2*math.cos(ti), r2*math.sin(ti)])
        c = (o+ii)/2; h = np.linalg.norm(o-ii)/2; e = (o-ii)/(2*h+1e-9)
        for j in range(K):
            t = 2*pi*j/K; x = math.cos(t); y = math.sin(t)
            P = c+e*h*x; V.append((P[0], h*.62*y*(1-.12*x), P[1]))
    for i in range(N):
        for j in range(K): F.append((i*K+j, i*K+(j+1) % K, (i+1)*K+(j+1) % K, (i+1)*K+j))
    o = B.add(V, F, m, 180); o.rotation_euler = (0, tilt, 0)
    return B

def place(B, x, y, z):
    for o in B.objs: o.location = (x-8, y, z-4.5)
    return B

def pat_star(step, w): return lambda W, H, c: aff.translate(strokes(tiling_488(W, H, step*W), w), *c)
def pat_hex(step, w): return lambda W, H, c: aff.translate(strokes(tiling_hex(W, H, step*W), w), *c)

# ------------------------------------------------------------------ composition (canevas 16 x 9, tiers droit x > 10.67)
LAY = {'A': (12.35, 0, 3.30), 'B': (14.72, -.3, 2.62), 'C': (14.02, .5, 6.45), 'moon': (13.98, 1.9, 6.62)}
E_ = {}
E_['A'] = place(prism_lantern('A', 6, .88, 1.95, .86, pat_star(.80, .040), math.radians(-90+13), 1.18, em=2.5, chain_to=9.6-LAY['A'][2], zoff=LAY['A'][2]-4.5), *LAY['A'])
E_['B'] = place(round_lantern('B', .70, 1.50, 12, .1, em=2.5, chain_to=9.6-LAY['B'][2], zoff=LAY['B'][2]-4.5), *LAY['B'])
E_['C'] = place(prism_lantern('C', 8, .36, .86, .88, pat_star(1.02, .019), math.radians(-90+9), .52, em=2.5, chain_to=9.6-LAY['C'][2], zoff=LAY['C'][2]-4.5), *LAY['C'])
E_['moon'] = place(moon(1.62, 1.40, .52, 0), *LAY['moon'])
if a.el != 'all':
    for k, B in E_.items():
        if k != a.el:
            for o in B.objs: o.visible_camera = False

# ------------------------------------------------------------------ lumiere
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
n, l = w.node_tree.nodes, w.node_tree.links
bg = n['Background']; env = n.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.join(HERE, '../hdri/ferndale_studio_09.hdr'))
mp = n.new('ShaderNodeMapping'); tc = n.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(70))
l.new(tc.outputs['Generated'], mp.inputs[0]); l.new(mp.outputs[0], env.inputs[0])
ad = n.new('ShaderNodeMix'); ad.data_type = 'RGBA'; ad.blend_type = 'ADD'; ad.inputs['Factor'].default_value = 1
l.new(env.outputs[0], ad.inputs['A']); ad.inputs['B'].default_value = (.012, .028, .10, 1)
l.new(ad.outputs['Result'], bg.inputs[0]); bg.inputs[1].default_value = .55

def area(loc, tgt, size, power, col, sy=None):
    L = bpy.data.lights.new('a', 'AREA'); L.energy = power; L.color = col; L.size = size
    if sy: L.shape = 'RECTANGLE'; L.size_y = sy
    o = bpy.data.objects.new('a', L); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(tgt)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
area((-3.5, -8, 6), (5, 0, 0), 2.2, 620, (1, .86, .66), 6)       # principale chaude
area((13, -3.5, 2), (5.5, 0, 0), 1.2, 520, (.38, .56, 1.0), 8)   # contre-jour bleu nuit
area((5, -9, -7), (5, 0, -1), 4, 150, (1, .70, .40), 2)          # debouchage chaud
area((1.5, -14, .5), (5, 0, 0), 5, 170, (1, .84, .60), 9)        # grandes boites a lumiere : faces planes
area((11.5, -13, 1.5), (5, 0, 0), 3.5, 45, (1, .82, .58), 9)

# ------------------------------------------------------------------ camera et rendu
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
co.location = (0, -34, 0); co.rotation_euler = (pi/2, 0, 0); cam.sensor_width = 36; cam.lens = 36*34/16; cam.clip_end = 200
r = sc.render; r.engine = 'CYCLES'; r.resolution_x = int(3840*a.scale); r.resolution_y = int(2160*a.scale); r.resolution_percentage = 100
r.film_transparent = True
c = sc.cycles; c.device = 'CPU'; c.samples = a.spp; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 6; c.sample_clamp_indirect = 6; c.film_exposure = 1.0
if a.crop:
    x0, x1, y0, y1 = map(float, a.crop.split(',')); r.use_border = True; r.use_crop_to_border = True
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0/16, x1/16, y0/9, y1/9
sc.view_settings.view_transform = 'Khronos PBR Neutral'
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'
r.filepath = os.path.abspath(a.out)
print('tris', sum(len(o.data.polygons) for o in sc.objects if o.type == 'MESH'), flush=True)
bpy.ops.render.render(write_still=True)
