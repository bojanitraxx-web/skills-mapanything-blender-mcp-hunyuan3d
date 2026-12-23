import { EFFECTS, LIGHTS, LOOK, TIME, WORLD } from '../core/catalog.ts';
import { clamp, poseOf, rigAt, sceneTime, type Pose, type V3 } from '../core/moves.ts';
import type { Shot } from '../core/types.ts';
import { COMMON, MAIN, VERT, WORLD_GLSL } from './glsl.ts';
import { COPY, DOF, DOWN, FINISH, JOIN, RELIEF, UP } from './post.ts';

type GL = WebGL2RenderingContext;
interface Prog { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }
interface Tex { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }

/** A picture on the GPU: colour, relief, and what is hidden behind the foreground. */
export interface Picture { img: WebGLTexture; dep: WebGLTexture; bg: WebGLTexture; w: number; h: number }
/** What a shot needs beyond its settings. */
export interface Media { a?: Picture; b?: Picture; video?: WebGLTexture; vw?: number; vh?: number; title?: { tex: WebGLTexture; alpha: number; scale: number } }
export interface Options { samples: number; taps: number; quality: number; tiles: number }
export const PREVIEW: Options = { samples: 1, taps: 22, quality: 1, tiles: 1 };

const HALTON = [[0, 0], [.25, -.17], [-.25, .17], [.12, .33], [-.12, -.33], [.38, .06], [-.38, -.06], [.05, -.42], [-.06, .43], [.3, .3], [-.3, -.3], [.31, -.36], [-.31, .37], [.44, -.2], [-.44, .2], [0, .12]];

/** Lets the page breathe. Timers are slowed down in hidden tabs, messages are not: a render goes on in the background. */
export function breathe(): Promise<void> {
  return new Promise(ok => { if (typeof document !== 'undefined' && document.hidden) { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); } else setTimeout(ok, 1); });
}

export class Renderer {
  /** Keeps thumbnails and the main picture on separate render targets. */ private bank = '';
  gl: GL; maxSize: number;
  private progs = new Map<string, Prog>();
  private targets = new Map<string, Tex>();
  private noise: WebGLTexture;
  private black: WebGLTexture;
  private heights = new Map<string, number>();
  private vao: WebGLVertexArrayObject;
  lost = false;

  constructor(public canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }) as GL | null;
    if (!gl) throw new Error('Votre navigateur ne propose pas WebGL 2. Linx en a besoin pour dessiner l’image : essayez Chrome, Edge, Firefox ou Safari à jour.');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Cette carte graphique ne gère pas les images HDR dont Linx a besoin.');
    gl.getExtension('OES_texture_float_linear');
    this.gl = gl;
    this.maxSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    this.noise = this.makeNoise(); this.black = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
  }

  private makeNoise() {
    const gl = this.gl, n = 32, d = new Uint8Array(n * n * n); let s = 1337;
    for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s >>> 24; }
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
    return t;
  }

  texture(filter = this.gl.LINEAR): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  /** Uploads an image, canvas or video frame. Row 0 is the top of the picture. */
  upload(t: WebGLTexture, src: TexImageSource, mip = false, premultiply = false) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  }
  uploadBytes(t: WebGLTexture, w: number, h: number, data: Uint8Array | Uint8ClampedArray, channels: 1 | 4) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    if (channels === 1) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  }
  free(...t: (WebGLTexture | undefined)[]) { for (const x of t) if (x) this.gl.deleteTexture(x); }

  private prog(key: string, frag: () => string): Prog {
    let r = this.progs.get(key); if (r) return r;
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag()]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${key} : ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${key} : ${gl.getProgramInfoLog(p)}`);
    const m = new Map<string, WebGLUniformLocation | null>();
    r = { p, u: n => { if (!m.has(n)) m.set(n, gl.getUniformLocation(p, n)); return m.get(n)!; } };
    this.progs.set(key, r); return r;
  }
  private world(id: string) { return this.prog('w:' + id, () => COMMON + WORLD_GLSL[id] + MAIN); }

  private target(key: string, w: number, h: number, hdr = true): Tex {
    key = this.bank + key; const gl = this.gl; let r = this.targets.get(key); if (r && r.w === w && r.h === h) return r;
    if (r) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); }
    const t = this.texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    r = { t, f, w, h }; this.targets.set(key, r); return r;
  }
  /** Drops the large render targets, after a 4K export for instance. */
  trim() { for (const r of this.targets.values()) { this.gl.deleteTexture(r.t); this.gl.deleteFramebuffer(r.f); } this.targets.clear(); }

  private bind(unit: number, t: WebGLTexture, loc: WebGLUniformLocation | null, dim: number = this.gl.TEXTURE_2D) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(dim, t); gl.uniform1i(loc, unit); }
  private draw(to: Tex | null, w: number, h: number, tiles = 1) {
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null); gl.viewport(0, 0, w, h);
    if (tiles <= 1) { gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
    // Small tiles keep each GPU job short: a 4K frame in one go can trip the driver's watchdog.
    gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
      const x0 = Math.floor((x * w) / tiles), y0 = Math.floor((y * h) / tiles);
      gl.scissor(x0, y0, Math.floor(((x + 1) * w) / tiles) - x0, Math.floor(((y + 1) * h) / tiles) - y0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush();
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  private height(world: string, seed: number): number {
    const key = world + seed; const c = this.heights.get(key); if (c !== undefined) return c;
    if (world === 'nuages' || world === 'espace' || world === 'ville') { this.heights.set(key, 0); return 0; }
    const gl = this.gl, p = this.world(world), t = this.target('probe', 1, 1); gl.useProgram(p.p);
    gl.uniform1f(p.u('uProbe'), 1); gl.uniform1f(p.u('uSeed'), seed); gl.uniform1f(p.u('uT'), 0); gl.uniform3f(p.u('uTgt'), 0, 0, 0); this.bind(0, this.noise, p.u('uNoise'), gl.TEXTURE_3D);
    this.draw(t, 1, 1); const o = new Float32Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, o); const h = world === 'ocean' ? 0 : o[0];
    this.heights.set(key, h); return h;
  }

  /** Renders one finished frame of a shot. `s`: seconds since the start of the shot. */
  shot(shot: Shot, s: number, w: number, h: number, media: Media, opt: Options, frame: number, to: 'screen' | 'a' | 'b' = 'screen') {
    const gl = this.gl, src = shot.source, as = w / h, dur = shot.duration;
    gl.bindVertexArray(this.vao); gl.disable(gl.BLEND);
    const light = TIME.get(shot.time)!, isWorld = src.kind === 'world', seed = ((shot.seed % 997) + 997) % 997 / 997;
    const def = isWorld ? WORLD.get(src.world)! : null;
    const az = (LIGHTS.find(l => l.id === shot.light)!.az * Math.PI) / 180, el = (light.elev * Math.PI) / 180;
    const sun: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    // Vertical frames are narrower: step back so the subject keeps breathing room.
    const fit = as < 1 ? 1 + (1 - as) * 0.35 : 1;
    const foc0 = shot.focal / 12, wide = Math.pow(shot.focal / 35, 0.72);
    const gnd = def ? this.height(def.id, seed) : 0;
    const base: V3 = def ? [0, gnd, 0] : [0, 0, 1];
    const target: V3 = def ? [0, gnd + def.targetY, 0] : [0, 0, 1];
    const dist = def ? def.dist * fit * wide : 1;
    const margin = isWorld ? 1 : 1.09;
    const at = (sec: number): { pose: Pose; time: number } => {
      const u = clamp(sec / dur), rig = rigAt(shot.moves, shot.easing, u, sec);
      if (!isWorld) { // a photo only shows one side of things: keep the camera where the relief holds
        const soft = (v: number, m: number) => m * Math.tanh(v / m);
        rig.az = soft(rig.az * 0.3, 0.17); rig.el = soft(rig.el * 0.3, 0.13); rig.x = soft(rig.x * 0.42, 0.12); rig.y = soft(rig.y * 0.42, 0.1);
        rig.yaw = soft(rig.yaw * 0.32, 0.09); rig.pitch = soft(rig.pitch * 0.32, 0.075); rig.roll *= 0.55; rig.in = rig.in > 0 ? soft(rig.in * 0.72, 0.42) : soft(rig.in * 0.35, 0.1); rig.aim = Math.max(rig.aim, 0.35);
        const spread = Math.abs(rig.az) * 0.5 + Math.abs(rig.el) * 0.5 + Math.abs(rig.x) * 0.5 + Math.abs(rig.y) * 0.5 + Math.abs(rig.yaw) + Math.abs(rig.pitch) + Math.abs(rig.roll) * 0.6 + Math.max(0, -rig.in) * 0.8;
        rig.zoom = Math.max(rig.zoom, -0.2) + Math.log2(1 + spread * 0.55);
      }
      return { pose: poseOf(rig, target, dist, def?.el ?? 0), time: sceneTime(shot.moves, sec, dur) };
    };
    const scene = this.target('scene', w, h), n = Math.max(1, Math.min(opt.samples, 16)), open = shot.shutter / 360 / 24;
    const now = at(s); const acc = n > 1 ? this.target('acc', w, h) : scene;
    if (n > 1) { gl.bindFramebuffer(gl.FRAMEBUFFER, acc.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

    const p = def ? this.world(def.id) : this.prog('relief', () => RELIEF);
    for (let i = 0; i < n; i++) {
      const { pose, time } = n > 1 ? at(s + open * ((i + 0.5) / n - 0.5)) : now;
      gl.useProgram(p.p); gl.disable(gl.BLEND);
      gl.uniform2f(p.u('uRes'), w, h); gl.uniform2f(p.u('uOff'), HALTON[i][0], HALTON[i][1]);
      gl.uniform3fv(p.u('uPos'), pose.pos); gl.uniform3fv(p.u('uRight'), pose.right); gl.uniform3fv(p.u('uUp'), pose.up); gl.uniform3fv(p.u('uFwd'), pose.fwd);
      gl.uniform1f(p.u('uFoc'), foc0 * pose.zoom * margin); gl.uniform1f(p.u('uT'), time);
      if (def && src.kind === 'world') {
        gl.uniform1f(p.u('uSeed'), seed); gl.uniform1f(p.u('uProbe'), 0); gl.uniform1f(p.u('uNight'), light.night); gl.uniform1f(p.u('uScale'), def.scale);
        gl.uniform3fv(p.u('uSun'), sun); gl.uniform3fv(p.u('uSunC'), light.sun); gl.uniform3fv(p.u('uZen'), light.zenith); gl.uniform3fv(p.u('uHor'), light.horizon); gl.uniform3fv(p.u('uFogC'), light.fog);
        gl.uniform3fv(p.u('uTgt'), base); gl.uniform1i(p.u('uSubj'), ['aucun', 'voyageur', 'monolithe', 'sphere', 'portail', 'phare', 'voilier'].indexOf(src.subject)); gl.uniform1i(p.u('uQ'), opt.quality);
        this.bind(0, this.noise, p.u('uNoise'), gl.TEXTURE_3D);
      } else {
        const video = src.kind === 'video';
        const cover = (iw: number, ih: number): [number, number] => { const r = iw / ih; return r > as ? [as / r, 1] : [1, r / as]; };
        const A = media.a, B = media.b; const flat = video || shot.relief <= 0.01 || !A;
        gl.uniform1f(p.u('uFoc0'), foc0); gl.uniform1f(p.u('uFlat'), flat ? 1 : 0); gl.uniform1i(p.u('uSteps'), opt.quality > 1 ? 110 : 64);
        gl.uniform1f(p.u('uNear'), 1 - 0.3 * shot.relief); gl.uniform1f(p.u('uFar'), 1 + 1.7 * shot.relief);
        gl.uniform2fv(p.u('uFitA'), video ? cover(media.vw ?? 16, media.vh ?? 9) : cover(A?.w ?? 1, A?.h ?? 1)); gl.uniform2fv(p.u('uFitB'), cover(B?.w ?? 1, B?.h ?? 1));
        const u = clamp(s / dur); gl.uniform1f(p.u('uMix'), B && !video ? clamp((u - 0.28) / 0.44) : 0);
        this.bind(0, (video ? media.video : A?.img) ?? this.black, p.u('uImg')); this.bind(1, A?.dep ?? this.black, p.u('uDep')); this.bind(2, A?.bg ?? this.black, p.u('uBg'));
        this.bind(3, B?.img ?? this.black, p.u('uImgB')); this.bind(4, B?.dep ?? this.black, p.u('uDepB')); this.bind(5, B?.bg ?? this.black, p.u('uBgB'));
      }
      this.draw(scene, w, h, opt.tiles);
      if (n > 1) { const c = this.prog('copy', () => COPY); gl.useProgram(c.p); gl.uniform1f(c.u('uK'), 1 / n); this.bind(0, scene.t, c.u('uTex')); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.draw(acc, w, h); gl.disable(gl.BLEND); }
    }

    // Depth of field
    const unit = def ? 1 : 10; let img = acc;
    const subjectZ = now.pose.dist * unit;
    const ap = clamp((shot.focal / 50) ** 1.5 * (2.1 / shot.aperture) * (def ? 1.1 : 1.6), 0, 3);
    if (ap > 0.05 && src.kind !== 'video' && !(src.kind === 'photo' && shot.relief <= 0.01)) {
      const d = this.prog('dof', () => DOF), t = this.target('dof', w, h); gl.useProgram(d.p);
      gl.uniform2f(d.u('uRes'), w, h); gl.uniform1f(d.u('uAp'), ap); gl.uniform1i(d.u('uTaps'), opt.taps); gl.uniform1f(d.u('uAna'), shot.anamorphic ? 1 : 0);
      gl.uniform1f(d.u('uFocus'), Math.max(0.2, subjectZ * 2 ** (shot.focus * 2 + now.pose.rack * 1.7))); this.bind(0, img.t, d.u('uTex')); this.draw(t, w, h, opt.tiles); img = t;
    }
    // Bloom pyramid
    const dn = this.prog('down', () => DOWN), up = this.prog('up', () => UP), L: Tex[] = []; let bw = w, bh = h, prev = img;
    for (let i = 0; i < 6 && Math.min(bw, bh) > 8; i++) { bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); const t = this.target('b' + i, bw, bh); gl.useProgram(dn.p); gl.uniform2f(dn.u('uRes'), bw, bh); gl.uniform1f(dn.u('uFirst'), i ? 0 : 1); this.bind(0, prev.t, dn.u('uTex')); this.draw(t, bw, bh); L.push(t); prev = t; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = L.length - 1; i > 0; i--) { gl.useProgram(up.p); gl.uniform2f(up.u('uRes'), L[i - 1].w, L[i - 1].h); gl.uniform1f(up.u('uAna'), shot.anamorphic ? 1 : 0); this.bind(0, L[i].t, up.u('uTex')); this.draw(L[i - 1], L[i - 1].w, L[i - 1].h); }
    gl.disable(gl.BLEND);

    // Finish. The target comes first: creating it binds its texture, which must not stay in a sampler.
    const dst = to === 'screen' ? null : this.target('out-' + to, w, h, false), f = this.prog('finish', () => FINISH), look = LOOK.get(shot.look.id)!, { pose } = now, foc = foc0 * pose.zoom * margin; gl.useProgram(f.p);
    const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sf = dot(sun, pose.fwd);
    const sx = (dot(sun, pose.right) / Math.max(sf, 1e-3)) * foc / as, sy = (dot(sun, pose.up) / Math.max(sf, 1e-3)) * foc;
    const seen = isWorld ? (sf > 0 ? clamp(1.6 - Math.max(Math.abs(sx), Math.abs(sy))) : 0) : 0.8;
    const fx = new Float32Array(EFFECTS.length); for (const e of shot.fx) { const i = EFFECTS.findIndex(x => x.id === e.id); if (i >= 0) fx[i] = e.amount; }
    const U = (k: string, v: number) => gl.uniform1f(f.u(k), v), V = (k: string, v: V3) => gl.uniform3fv(f.u(k), v);
    gl.uniform2f(f.u('uRes'), w, h); U('uT', s + seed * 20); U('uU', clamp(s / dur)); U('uDur', dur); U('uSeed', seed * 10); U('uExp', isWorld ? light.exposure : 1);
    gl.uniform1fv(f.u('uFx[0]'), fx); U('uGlow', shot.glow * (isWorld ? 1 : 0.2)); U('uVig', shot.vignette); U('uGrain', shot.grain); U('uScope', shot.scope ? 1 : 0); U('uAna', shot.anamorphic ? 1 : 0);
    U('uSat', look.sat); U('uCon', look.contrast); U('uLookAmt', shot.look.amount); U('uMono', look.mono ? 1 : 0); V('uLift', look.lift); V('uGam', look.gamma); V('uGain', look.gain); V('uShad', look.shadows); V('uHigh', look.highs);
    V('uSunC', isWorld ? light.sun : [2.2, 1.8, 1.4]); V('uFogC', isWorld ? light.fog : [0.5, 0.5, 0.53]); gl.uniform2f(f.u('uSunP'), isWorld ? sx * 0.5 + 0.5 : 0.78, isWorld ? sy * 0.5 + 0.5 : 0.82); U('uSunV', seen);
    const heading = Math.atan2(pose.fwd[0], pose.fwd[2]), pitch = Math.asin(clamp(pose.fwd[1], -1, 1)); gl.uniform2f(f.u('uDrift'), heading * foc * 0.5, pitch * foc * 0.5);
    U('uZs', isWorld ? 10 / dist * Math.min(1.5, wide) : 1); U('uFrame', frame % 1024); U('uSharp', src.kind === 'video' ? 0.55 : isWorld ? 0.18 : 0.3);
    const ti = media.title; U('uTitleA', ti?.alpha ?? 0); U('uTitleS', ti?.scale ?? 1);
    this.bind(0, img.t, f.u('uTex')); this.bind(1, L[0]?.t ?? this.black, f.u('uBloom')); this.bind(2, ti?.tex ?? this.black, f.u('uTitle'));
    this.draw(dst, w, h);
  }

  /** A small still, read back from the GPU. */
  grab(shot: Shot, s: number, w: number, h: number, media: Media): ImageData {
    const gl = this.gl; this.bank = 't:';
    try {
      this.shot(shot, s, w, h, media, { samples: 1, taps: 12, quality: 1, tiles: 1 }, 1, 'a');
      const px = new Uint8Array(w * h * 4), o = new ImageData(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, this.target('out-a', w, h, false).f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let y = 0; y < h; y++) o.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      return o;
    } finally { this.bank = ''; }
  }

  /** Mixes the two shots rendered into 'a' and 'b'. */
  join(mode: number, k: number, w: number, h: number) {
    const gl = this.gl, j = this.prog('join', () => JOIN); gl.useProgram(j.p); gl.uniform2f(j.u('uRes'), w, h); gl.uniform1f(j.u('uK'), k); gl.uniform1i(j.u('uMode'), mode);
    this.bind(0, this.target('out-a', w, h, false).t, j.u('uA')); this.bind(1, this.target('out-b', w, h, false).t, j.u('uB')); this.draw(null, w, h);
  }
  /** Waits for the GPU without freezing the page. */
  async finish() {
    const gl = this.gl, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return; gl.flush();
    for (;;) { const r = gl.clientWaitSync(f, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; if (r === gl.WAIT_FAILED || gl.isContextLost()) { this.lost = true; gl.deleteSync(f); throw new Error('La carte graphique a interrompu le rendu. Choisissez une qualité plus basse et relancez.'); } await breathe(); }
    gl.deleteSync(f);
  }
}
