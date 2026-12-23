/** Turns a depth map into the two layers the relief shader needs. Pure functions, no DOM. */

/** Rescales to 0 (far) .. 1 (near), ignoring the 1% extremes. */
export function normalize(d: Float32Array): Float32Array {
  const s = Float32Array.from(d).sort(), lo = s[Math.floor(s.length * 0.01)], hi = s[Math.floor(s.length * 0.99)], k = 1 / Math.max(1e-6, hi - lo);
  return d.map(v => Math.min(1, Math.max(0, (v - lo) * k)));
}
export function resize(d: Float32Array, w: number, h: number, W: number, H: number): Float32Array {
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / H - 0.5)), y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / W - 0.5)), x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      o[y * W + x] = (d[y0 * w + x0] * (1 - tx) + d[y0 * w + x1] * tx) * (1 - ty) + (d[y1 * w + x0] * (1 - tx) + d[y1 * w + x1] * tx) * ty;
    }
  }
  return o;
}
/** Separable running extremum. `sign` 1: maximum, -1: minimum. */
export function extremum(d: Float32Array, w: number, h: number, r: number, sign: 1 | -1): Float32Array {
  const pass = (src: Float32Array, n: number, m: number, at: (i: number, j: number) => number) => {
    const o = new Float32Array(src.length), q = new Int32Array(m);
    for (let i = 0; i < n; i++) {
      let a = 0, b = 0;
      for (let j = 0; j < m + r; j++) {
        if (j < m) { const v = sign * src[at(i, j)]; while (b > a && sign * src[at(i, q[b - 1])] <= v) b--; q[b++] = j; }
        const c = j - r; if (c >= 0) { while (q[a] < c - r) a++; o[at(i, c)] = src[at(i, q[a])]; }
      }
    }
    return o;
  };
  return pass(pass(d, h, w, (i, j) => i * w + j), w, h, (i, j) => j * w + i);
}
export function blur(d: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (s: Float32Array, n: number, m: number, at: (i: number, j: number) => number) => {
    const o = new Float32Array(s.length);
    for (let i = 0; i < n; i++) { let a = 0; for (let j = -r; j <= r; j++) a += s[at(i, Math.min(m - 1, Math.max(0, j)))]; for (let j = 0; j < m; j++) { o[at(i, j)] = a / (2 * r + 1); a += s[at(i, Math.min(m - 1, j + r + 1))] - s[at(i, Math.max(0, j - r))]; } }
    return o;
  };
  return pass(pass(d, h, w, (i, j) => i * w + j), w, h, (i, j) => j * w + i);
}

/** Depth models blur the outline of things: gives each pixel of an outline to the side whose colour it shares. */
export function crisp(rgba: Uint8ClampedArray, d: Float32Array, w: number, h: number): Float32Array {
  const r = 5, lo = extremum(d, w, h, r, -1), hi = extremum(d, w, h, r, 1), o = Float32Array.from(d), side = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, s = hi[i] - lo[i]; if (s < 0.09) continue;
    const F = [0, 0, 0, 0], B = [0, 0, 0, 0], q = r + 3;
    for (let Y = Math.max(0, y - q); Y <= Math.min(h - 1, y + q); Y += 2) for (let X = Math.max(0, x - q); X <= Math.min(w - 1, x + q); X += 2) {
      const j = Y * w + X, t = (d[j] - lo[i]) / s, S = t > 0.82 ? F : t < 0.18 ? B : null; if (!S) continue;
      const k = 1 / (4 + (X - x) ** 2 + (Y - y) ** 2); for (let c = 0; c < 3; c++) S[c] += rgba[j * 4 + c] * k; S[3] += k;
    }
    const t = (d[i] - lo[i]) / s; let near = t > 0.45;
    if (F[3] && B[3]) {
      let df = 0, db = 0, fb = 0; for (let c = 0; c < 3; c++) { const v = rgba[i * 4 + c], a = F[c] / F[3], b = B[c] / B[3]; df += (v - a) ** 2; db += (v - b) ** 2; fb += (a - b) ** 2; }
      if (fb > 900) near = Math.sqrt(df) * (1.9 - 1.8 * t) < Math.sqrt(db) * (0.1 + 1.8 * t);
    }
    side[i] = near ? 2 : 1;
  }
  // A pixel alone among the other side is noise.
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!side[i]) continue; let n = 0, m = 0;
    for (let Y = -1; Y <= 1; Y++) for (let X = -1; X <= 1; X++) { const v = side[i + Y * w + X]; if (v === 2) n++; else if (v === 1) m++; }
    o[i] = n >= m ? hi[i] : lo[i];
  }
  return o;
}

/** A rough relief from the picture alone: the ground comes forward, and so does what is sharp and central. */
export function guess(rgba: Uint8ClampedArray, w: number, h: number): Float32Array {
  const l = new Float32Array(w * h), e = new Float32Array(w * h);
  for (let i = 0; i < l.length; i++) l[i] = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) / 255;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; e[i] = Math.min(1, 6 * (Math.abs(l[i - 1] - l[i + 1]) + Math.abs(l[i - w] - l[i + w]))); }
  const r = Math.max(2, Math.round(w / 28)), s = blur(blur(e, w, h, r), w, h, r), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, cx = (x / w - 0.5) * 2, cy = (y / h - 0.55) * 2; o[i] = 0.5 * (y / h) ** 1.4 + 0.3 * s[i] + 0.35 * Math.exp(-(cx * cx * 2.2 + cy * cy * 1.6)); }
  return normalize(blur(o, w, h, Math.max(1, r >> 1)));
}

/**
 * `bg`: what is behind the foreground, its depth in alpha, its colour filled in from the surroundings.
 * `dep`: depth in red, and in green where that colour was filled in.
 */
export function layers(rgba: Uint8ClampedArray, depth: Float32Array, w: number, h: number): { dep: Uint8ClampedArray; bg: Uint8ClampedArray } {
  const r = Math.max(4, Math.round(w * 0.055)), far = blur(extremum(depth, w, h, r, -1), w, h, Math.max(1, r >> 1));
  let m = new Float32Array(w * h); for (let i = 0; i < m.length; i++) { far[i] = Math.min(far[i], depth[i]); m[i] = depth[i] - far[i] > 0.07 ? 1 : 0; }
  m = extremum(m, w, h, 3, 1) as Float32Array<ArrayBuffer>;
  interface Level { w: number; h: number; c: Float32Array }
  const base = new Float32Array(w * h * 4); for (let i = 0; i < m.length; i++) if (!m[i]) { for (let k = 0; k < 3; k++) base[i * 4 + k] = rgba[i * 4 + k]; base[i * 4 + 3] = 1; }
  const L: Level[] = [{ w, h, c: base }];
  while (L.at(-1)!.w > 2 && L.at(-1)!.h > 2) {
    const a = L.at(-1)!, W = (a.w + 1) >> 1, H = (a.h + 1) >> 1, c = new Float32Array(W * H * 4);
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const i = (y * a.w + x) * 4, j = ((y >> 1) * W + (x >> 1)) * 4; for (let k = 0; k < 4; k++) c[j + k] += a.c[i + k]; }
    for (let j = 0; j < c.length; j += 4) if (c[j + 3] > 0) { const n = c[j + 3], v = Math.min(1, n); for (let k = 0; k < 3; k++) c[j + k] *= v / n; c[j + 3] = v; }
    L.push({ w: W, h: H, c });
  }
  for (let n = L.length - 2; n >= 0; n--) {
    const a = L[n], b = L[n + 1];
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const i = (y * a.w + x) * 4, hole = 1 - a.c[i + 3]; if (hole <= 0) continue;
      const fx = Math.min(b.w - 1, Math.max(0, (x - 0.5) / 2)), fy = Math.min(b.h - 1, Math.max(0, (y - 0.5) / 2)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(b.w - 1, x0 + 1), y1 = Math.min(b.h - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
      for (let k = 0; k < 4; k++) { const at = (X: number, Y: number) => b.c[(Y * b.w + X) * 4 + k]; a.c[i + k] += hole * ((at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty); }
    }
  }
  const o = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < m.length; i++) { const a = Math.max(1e-3, base[i * 4 + 3]); for (let k = 0; k < 3; k++) o[i * 4 + k] = base[i * 4 + k] / a; o[i * 4 + 3] = far[i] * 255; }
  const dep = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < m.length; i++) { dep[i * 4] = depth[i] * 255; dep[i * 4 + 1] = m[i] * 255; dep[i * 4 + 3] = 255; }
  return { dep, bg: o };
}
