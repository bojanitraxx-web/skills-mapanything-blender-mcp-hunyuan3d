/**
 * Camera moves. Every move adds a contribution to a "rig"; up to three can be mixed.
 * Distances are in units of the distance between the camera and its subject.
 */
export interface Rig {
  /** Rotation around the subject, radians. */ az: number;
  /** Elevation around the subject, radians. */ el: number;
  /** Part of the distance to the subject already travelled (0 = start, 1 = on the subject). */ in: number;
  x: number; y: number;
  /** 0: the camera keeps its heading when it slides. 1: it keeps the subject centred. */ aim: number;
  yaw: number; pitch: number; roll: number;
  /** Focal length multiplier, as a log2 value so that mixed zooms add up. */ zoom: number;
  /** Focus distance shift: -1 near, +1 far. */ rack: number;
}
export const REST: Rig = { az: 0, el: 0, in: 0, x: 0, y: 0, aim: 0, yaw: 0, pitch: 0, roll: 0, zoom: 0, rack: 0 };

export interface Move {
  id: string; name: string;
  group: 'Avancer, reculer' | 'Tourner autour' | 'Glisser, monter' | 'Pivoter' | 'Énergie';
  hint: string;
  /** What the AI engines are told. */ en: string;
  at(u: number, s: number): Partial<Rig>;
  /** Speed of time inside the scene, 1 = normal. */ time?(u: number): number;
  /** Uses the raw progress instead of the chosen easing. */ raw?: boolean;
  /** Sound cue: position in the shot, 0 to 1. */ cue?: { kind: 'whoosh' | 'riser' | 'impact'; at: number };
}

const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const wob = (t: number, k: number) => Math.sin(t * 1.0 + k) * 0.5 + Math.sin(t * 2.3 + k * 1.7) * 0.3 + Math.sin(t * 4.1 + k * 2.9) * 0.2;
const deg = (d: number) => (d * Math.PI) / 180;

export const MOVES: Move[] = [
  { id: 'fixe', name: 'Plan fixe', group: 'Avancer, reculer', hint: 'La caméra ne bouge pas, la scène vit.', en: 'locked-off static camera on a tripod', at: () => ({}) },
  { id: 'dolly-in', name: 'Travelling avant', group: 'Avancer, reculer', hint: 'Avance doucement vers le sujet.', en: 'slow dolly in toward the subject', at: u => ({ in: 0.42 * u }) },
  { id: 'dolly-out', name: 'Travelling arrière', group: 'Avancer, reculer', hint: 'Recule et révèle le décor.', en: 'slow dolly out revealing the environment', at: u => ({ in: 0.35 - 0.75 * u }) },
  { id: 'super-dolly', name: 'Super travelling', group: 'Avancer, reculer', hint: 'Longue avancée du plan large au gros plan.', en: 'long super dolly in, from wide shot to close-up in one continuous move', at: u => ({ in: -0.5 + 1.18 * u, y: 0.1 * (1 - u), aim: 1 }) },
  { id: 'crash-in', name: 'Crash zoom avant', group: 'Avancer, reculer', hint: 'Zoom brutal sur le sujet.', en: 'sudden crash zoom in on the subject', raw: true, at: u => { const k = smooth(0.38, 0.55, u); return { zoom: 1.35 * k + 0.05 * Math.sin(u * 60) * (k > 0.98 ? Math.exp(-(u - 0.55) * 18) : 0), in: 0.06 * u }; }, cue: { kind: 'whoosh', at: 0.38 } },
  { id: 'crash-out', name: 'Crash zoom arrière', group: 'Avancer, reculer', hint: 'Du détail au plan large en un éclair.', en: 'sudden crash zoom out from the subject', raw: true, at: u => ({ zoom: 1.35 * (1 - smooth(0.38, 0.55, u)), in: 0.05 * (1 - u) }), cue: { kind: 'whoosh', at: 0.38 } },
  { id: 'vertigo', name: 'Effet Vertigo', group: 'Avancer, reculer', hint: 'Avance et dézoome : le fond s’étire.', en: 'dolly zoom, vertigo effect: the subject keeps its size while the background stretches', at: u => ({ in: 0.52 * u, zoom: Math.log2(1 - 0.52 * u) }), cue: { kind: 'riser', at: 0 } },

  { id: 'orbite-g', name: 'Orbite gauche', group: 'Tourner autour', hint: 'Tourne autour du sujet par la gauche.', en: 'smooth orbit to the left around the subject', at: u => ({ az: deg(-55) * (u - 0.5) * 2 * 0.6 }) },
  { id: 'orbite-d', name: 'Orbite droite', group: 'Tourner autour', hint: 'Tourne autour du sujet par la droite.', en: 'smooth orbit to the right around the subject', at: u => ({ az: deg(55) * (u - 0.5) * 2 * 0.6 }) },
  { id: 'orbite-360', name: 'Orbite 360°', group: 'Tourner autour', hint: 'Un tour complet autour du sujet.', en: 'full 360 degree orbit around the subject', at: u => ({ az: TAU * u }) },
  { id: 'arc', name: 'Arc montant', group: 'Tourner autour', hint: 'Contourne le sujet en prenant de la hauteur.', en: 'rising arc shot around the subject', at: u => ({ az: deg(50) * (u - 0.5), el: deg(24) * u, in: 0.15 * u }) },
  { id: 'bullet', name: 'Bullet time', group: 'Tourner autour', hint: 'Le temps se fige pendant que la caméra tourne.', en: 'bullet time: time freezes while the camera sweeps around the subject', at: u => ({ az: deg(150) * smooth(0.2, 0.8, u) - deg(40), in: 0.12 * smooth(0.2, 0.5, u) }), time: u => 1 - 0.97 * smooth(0.14, 0.24, u) * (1 - smooth(0.78, 0.88, u)), raw: true, cue: { kind: 'impact', at: 0.2 } },

  { id: 'truck-g', name: 'Latéral gauche', group: 'Glisser, monter', hint: 'Glisse vers la gauche, cap constant.', en: 'lateral tracking shot moving left', at: u => ({ x: -0.55 * (u - 0.5) }) },
  { id: 'truck-d', name: 'Latéral droit', group: 'Glisser, monter', hint: 'Glisse vers la droite, cap constant.', en: 'lateral tracking shot moving right', at: u => ({ x: 0.55 * (u - 0.5) }) },
  { id: 'grue-h', name: 'Grue montante', group: 'Glisser, monter', hint: 'S’élève en gardant le sujet au centre.', en: 'crane shot rising up while keeping the subject centered', at: u => ({ el: deg(34) * u, in: -0.15 * u }) },
  { id: 'grue-b', name: 'Grue descendante', group: 'Glisser, monter', hint: 'Descend du ciel vers le sujet.', en: 'crane shot descending from high above toward the subject', at: u => ({ el: deg(36) * (1 - u), in: -0.2 * (1 - u) }) },
  { id: 'zenith', name: 'Vue zénithale', group: 'Glisser, monter', hint: 'Passe à la verticale du sujet.', en: 'overhead top-down shot, camera tilting straight down', at: u => ({ el: deg(74) * u, in: -0.35 * u }) },

  { id: 'pano-g', name: 'Panoramique gauche', group: 'Pivoter', hint: 'Balaie le décor vers la gauche.', en: 'slow pan left', at: u => ({ yaw: deg(-26) * (u - 0.5) }) },
  { id: 'pano-d', name: 'Panoramique droit', group: 'Pivoter', hint: 'Balaie le décor vers la droite.', en: 'slow pan right', at: u => ({ yaw: deg(26) * (u - 0.5) }) },
  { id: 'filé', name: 'Panoramique filé', group: 'Pivoter', hint: 'Fouette l’image d’un côté à l’autre.', en: 'fast whip pan with heavy motion blur', raw: true, at: u => ({ yaw: deg(-75) * (1 - smooth(0.32, 0.5, u)) }), cue: { kind: 'whoosh', at: 0.32 } },
  { id: 'tilt-h', name: 'Bascule haut', group: 'Pivoter', hint: 'Lève les yeux vers le ciel.', en: 'tilt up from the ground to the sky', at: u => ({ pitch: deg(20) * (u - 0.45) }) },
  { id: 'tilt-b', name: 'Bascule bas', group: 'Pivoter', hint: 'Descend du ciel vers le sol.', en: 'tilt down from the sky to the subject', at: u => ({ pitch: deg(22) * (1 - u) }) },
  { id: 'hollandais', name: 'Plan débullé', group: 'Pivoter', hint: 'L’horizon penche, la tension monte.', en: 'dutch angle, camera slowly rolling', at: u => ({ roll: deg(18) * u, in: 0.12 * u }) },
  { id: 'rack', name: 'Bascule de point', group: 'Pivoter', hint: 'La netteté passe du premier plan au fond.', en: 'rack focus from foreground to background', at: u => ({ rack: 2 * smooth(0.3, 0.7, u) - 1, in: 0.05 * u }) },

  { id: 'epaule', name: 'Caméra épaule', group: 'Énergie', hint: 'Tremblé naturel, comme un reportage.', en: 'handheld camera with natural shake', raw: true, at: (_u, s) => ({ yaw: 0.022 * wob(s * 2.1, 1), pitch: 0.018 * wob(s * 2.4, 4), roll: 0.014 * wob(s * 1.7, 7), x: 0.02 * wob(s * 1.3, 2), y: 0.012 * wob(s * 1.9, 5) }) },
  { id: 'fpv', name: 'Drone FPV', group: 'Énergie', hint: 'Vol nerveux qui s’incline dans les virages.', en: 'fast FPV drone flight with banking turns', at: u => ({ in: 0.86 * u - 0.35, x: 0.34 * Math.sin(u * TAU * 0.9) * (1 - u * 0.7), y: 0.26 * (1 - u) + 0.05 * Math.sin(u * 9), roll: deg(-26) * Math.cos(u * TAU * 0.9) * (1 - u * 0.5), aim: 0.75 }), cue: { kind: 'riser', at: 0 } },
  { id: 'bras-robot', name: 'Bras robotisé', group: 'Énergie', hint: 'Trajectoire précise : avance, tourne, s’arrête net.', en: 'precise robotic arm camera move, fast and perfectly smooth', raw: true, at: u => { const a = smooth(0.05, 0.38, u), b = smooth(0.42, 0.72, u), c = smooth(0.76, 0.96, u); return { in: 0.32 * a + 0.16 * c, az: deg(-24) + deg(62) * b, el: deg(20) * a - deg(14) * b, roll: deg(-9) * b * (1 - c) }; }, cue: { kind: 'whoosh', at: 0.42 } },
  { id: 'hyperlapse', name: 'Hyperlapse', group: 'Énergie', hint: 'Le temps file, la caméra avance.', en: 'hyperlapse, time flowing very fast while the camera moves forward', at: u => ({ in: 0.45 * u, x: 0.05 * Math.sin(u * 5) }), time: () => 9 },
];

export const MOVE = new Map(MOVES.map(m => [m.id, m]));

export function ease(id: string, u: number): number {
  u = clamp(u);
  if (id === 'constant') return u;
  if (id === 'accelere') return u * u * (1.6 - 0.6 * u);
  // Speed ramp: fast, slow in the middle, fast again.
  if (id === 'rampe') { const v = u * 2 - 1; return 0.5 + 0.5 * (0.18 * v + 0.82 * v * v * v); }
  return u * u * (3 - 2 * u);
}

/** Total rig for a mix of moves at progress `u` (0..1), `s` seconds into the shot. */
export function rigAt(moves: { id: string; amount: number }[], easing: string, u: number, s: number): Rig {
  const r: Rig = { ...REST };
  for (const use of moves) {
    const m = MOVE.get(use.id);
    if (!m) continue;
    const c = m.at(m.raw ? clamp(u) : ease(easing, u), s);
    for (const k in c) {
      const key = k as keyof Rig;
      if (key === 'aim') r.aim = Math.max(r.aim, c.aim!);
      else r[key] += c[key]! * use.amount;
    }
  }
  r.in = clamp(r.in, -1.5, 0.8);
  r.el = clamp(r.el, -0.4, 1.35);
  r.zoom = clamp(r.zoom, -2, 2.6);
  return r;
}

/** Scene time in seconds, taking bullet time and hyperlapse into account. */
export function sceneTime(moves: { id: string; amount: number }[], s: number, duration: number): number {
  const warps = moves.map(m => MOVE.get(m.id)?.time).filter(f => f !== undefined);
  if (!warps.length) return s;
  const n = 48; let t = 0;
  for (let i = 0; i < n; i++) t += (s / n) * warps.reduce((p, f) => p * f(((i + 0.5) / n) * (s / duration)), 1);
  return t;
}

export type V3 = [number, number, number];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };

export interface Pose { pos: V3; right: V3; up: V3; fwd: V3; zoom: number; rack: number; dist: number }

/** Places the camera. +z is forward, +y is up; at rest it sits `dist` behind the target. */
export function poseOf(rig: Rig, target: V3, dist: number, baseEl: number): Pose {
  const el = clamp(baseEl + rig.el, -0.35, 1.5), d = dist * (1 - rig.in);
  const back: V3 = [-Math.sin(rig.az) * Math.cos(el), Math.sin(el), -Math.cos(rig.az) * Math.cos(el)];
  let fwd = mul(back, -1);
  let right = norm(cross([0, 1, 0], fwd));
  let up = cross(fwd, right);
  const slide = add(mul(right, rig.x * dist), [0, rig.y * dist, 0]);
  const pos = add(add(target, mul(back, d)), slide);
  fwd = norm(sub(add(target, mul(slide, 1 - rig.aim)), pos));
  right = norm(cross([0, 1, 0], fwd)); up = cross(fwd, right);
  const cy = Math.cos(rig.yaw), sy = Math.sin(rig.yaw);
  fwd = add(mul(fwd, cy), mul(right, sy)); right = norm(cross(up, fwd));
  const cp = Math.cos(rig.pitch), sp = Math.sin(rig.pitch);
  fwd = add(mul(fwd, cp), mul(up, sp)); up = cross(fwd, right);
  const cr = Math.cos(rig.roll), sr = Math.sin(rig.roll);
  const r2 = add(mul(right, cr), mul(up, sr)); up = add(mul(up, cr), mul(right, -sr));
  return { pos, right: norm(r2), up: norm(up), fwd: norm(fwd), zoom: 2 ** rig.zoom, rack: rig.rack, dist: d };
}
