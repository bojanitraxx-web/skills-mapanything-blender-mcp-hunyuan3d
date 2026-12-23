import { createContext, use, useSyncExternalStore } from 'react';
import { LOOK } from '../core/catalog.ts';
import { compose, interpret } from '../core/prompt.ts';
import { newProject, newShot, uid } from '../core/shot.ts';
import { TEMPLATES } from '../core/templates.ts';
import { layout, seconds } from '../core/timeline.ts';
import type { Asset, Creation, EngineId, Project, Shot, Source } from '../core/types.ts';
import { engineOf, loadSettings, saveSettings } from '../engines/index.ts';
import { Stopped, type Settings } from '../engines/engine.ts';
import { still, fit, probe, thumbOf } from './files.ts';
import { getAsset, listCreations, loadProject, putAsset, putCreation, removeCreation, saveProject } from '../store/db.ts';
import type { Film, Progress } from '../export/encode.ts';
import { Cancelled } from '../export/encode.ts';
import type { Player } from './player.ts';

export type View = 'studio' | 'bibliotheque' | 'reglages';
export type Tab = 'source' | 'camera' | 'optique' | 'look' | 'effets' | 'son' | 'titre';
export interface Job { id: string; shot: string; engine: EngineId; text: string; progress?: number; stop: AbortController }
export interface Notice { text: string; bad?: boolean; key: number }
export type Render = { step: 'setup' } | { step: 'run'; progress: Progress; stop: AbortController } | { step: 'done'; film: Film; creation: Creation };
export interface Snapshot { ready: boolean; project: Project; sel: number; view: View; tab: Tab; past: number; future: number; jobs: Job[]; failed: Record<string, string>; creations: Creation[]; settings: Settings; notice: Notice | null; busy: { text: string; progress?: number } | null; playing: boolean; relief: number; render: Render | null }

const VIEWS: View[] = ['studio', 'bibliotheque', 'reglages'], here = (): View => VIEWS.find(v => '#' + v === location.hash) ?? 'studio';

/** The state of the whole app, outside React so that long jobs survive any change of screen. */
export class Studio {
  s: Snapshot; player?: Player;
  private subs = new Set<() => void>(); private timeSubs = new Set<(t: number) => void>(); private past: Project[] = []; private future: Project[] = []; private tag = ''; private tagged = 0; private saving?: ReturnType<typeof setTimeout>;
  constructor() {
    this.s = { ready: false, project: TEMPLATES[0].make(), sel: 0, view: here(), tab: 'camera', past: 0, future: 0, jobs: [], failed: {}, creations: [], settings: loadSettings(), notice: null, busy: null, playing: false, relief: 0, render: null };
    addEventListener('hashchange', () => { if (here() !== 'studio') this.player?.pause(); this.set({ view: here() }); });
    void Promise.all([loadProject().catch(() => undefined), listCreations().catch(() => [])]).then(([p, creations]) => this.set({ ready: true, creations, ...(p?.shots?.length ? { project: p } : {}) }));
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  get = () => this.s;
  set(patch: Partial<Snapshot>) { this.s = { ...this.s, ...patch }; for (const f of this.subs) f(); }
  onTime = (f: (t: number) => void) => { this.timeSubs.add(f); return () => { this.timeSubs.delete(f); }; };
  tick(t: number) { for (const f of this.timeSubs) f(t); if (this.s.playing) { const i = this.at(t); if (i !== this.s.sel) this.set({ sel: i }); } }
  private at(t: number) { const { slots } = layout(this.s.project.shots); let i = slots.length - 1; while (i > 0 && t < slots[i].start + slots[i].join / 2) i--; return i; }
  say(text: string, bad = false) { this.set({ notice: { text, bad, key: Date.now() } }); }
  go(v: View) { location.hash = v; }

  // ---- the project and its history
  /** `tag`: consecutive edits with the same tag (a slider being dragged) count as one step. */
  edit(change: (p: Project) => Project, tag = '') {
    const before = this.s.project, after = change(before); if (after === before) return; const now = Date.now();
    if (!tag || tag !== this.tag || now - this.tagged > 900) { this.past.push(before); if (this.past.length > 80) this.past.shift(); } this.tag = tag; this.tagged = now; this.future = [];
    this.put(after);
  }
  private put(project: Project, sel = this.s.sel) {
    this.set({ project, sel: Math.min(sel, project.shots.length - 1), past: this.past.length, future: this.future.length });
    clearTimeout(this.saving); this.saving = setTimeout(() => void saveProject(this.s.project), 500);
  }
  undo() { const p = this.past.pop(); if (!p) return; this.future.push(this.s.project); this.tag = ''; this.put(p); }
  redo() { const p = this.future.pop(); if (!p) return; this.past.push(this.s.project); this.tag = ''; this.put(p); }
  open(p: Project) { this.edit(() => structuredClone(p)); this.player?.pause(); this.select(0); this.go('studio'); }
  get shot(): Shot { return this.s.project.shots[this.s.sel]; }
  tune(patch: Partial<Shot> | ((s: Shot) => Partial<Shot>), tag = '', id = this.shot.id) { this.edit(p => ({ ...p, shots: p.shots.map(s => s.id === id ? { ...s, ...(typeof patch === 'function' ? patch(s) : patch) } : s) }), tag && tag + id); }
  select(i: number) { this.set({ sel: i }); const s = layout(this.s.project.shots).slots[i]; if (s && this.player) this.player.seek(s.start + s.join + (this.s.playing ? 0 : Math.min(1.6, s.shot.duration * 0.35))); }
  add(shot = newShot({ source: this.shot.source.kind === 'world' ? this.shot.source : { kind: 'world', world: 'montagnes', subject: 'voyageur' }, transition: 'fondu', time: this.shot.time, look: this.shot.look, moves: [{ id: 'orbite-g', amount: 1 }] }), after = this.s.sel) {
    this.edit(p => ({ ...p, shots: p.shots.toSpliced(after + 1, 0, shot) })); this.select(after + 1);
  }
  duplicate() { this.add({ ...structuredClone(this.shot), id: uid() }); }
  remove() { if (this.s.project.shots.length < 2) return; const i = this.s.sel; this.edit(p => ({ ...p, shots: p.shots.toSpliced(i, 1) })); this.select(Math.max(0, i - 1)); this.say('Plan supprimé. Annuler le remet en place.'); }
  move(from: number, to: number) { if (to < 0 || to >= this.s.project.shots.length || from === to) return; this.edit(p => { const shots = [...p.shots], [x] = shots.splice(from, 1); shots.splice(to, 0, x); return { ...p, shots }; }); this.select(to); }

  // ---- text
  /** One line, one shot. Returns what was understood, and whether something could not be drawn. */
  read(text: string): { found: string[]; gap: boolean; count: number } {
    const lines = text.split('\n').map(l => l.replace(/^\s*(?:plan\s*)?\d+\s*[.):-]\s*/i, '').trim()).filter(Boolean); if (!lines.length) return { found: [], gap: false, count: 0 };
    const base = this.shot, start = this.s.sel, found: string[] = []; let gap = false, format = this.s.project.format;
    const shots = lines.map((line, i) => { const s: Shot = i ? { ...structuredClone(base), id: uid(), seed: base.seed + i, transition: 'fondu', dialogue: '', title: { ...base.title, text: '' } } : base, r = interpret(line, s); gap ||= r.gap; if (r.format) format = r.format; for (const f of r.found) if (!found.includes(f)) found.push(f); const ai = this.s.project.engine !== 'studio'; const { source, ...rest } = r.patch; return { ...s, ...rest, ...(source && !(ai && base.source.kind !== 'world') && s.source.kind === 'world' ? { source } : {}), prompt: line }; });
    this.edit(p => ({ ...p, format, shots: p.shots.toSpliced(start, 1, ...shots) })); this.select(start); return { found, gap, count: lines.length };
  }

  // ---- files
  async file(f: File, kind: Asset['kind']): Promise<Asset> {
    if (kind === 'image' && /hei[cf]$/i.test(f.type || f.name)) { const ok = await createImageBitmap(f).then(() => true, () => false); if (!ok) throw new Error('Ce navigateur ne lit pas le format HEIC. Exportez la photo en JPEG.'); }
    if (!(await probe(f, kind))) throw new Error(kind === 'image' ? `Impossible de lire « ${f.name} ». Utilisez une image JPEG, PNG ou WebP.` : kind === 'video' ? `Impossible de lire « ${f.name} ». Utilisez un MP4 (H.264) ou un WebM.` : `Impossible de lire « ${f.name} ». Utilisez un MP3, un WAV ou un M4A.`);
    const a: Asset = { id: uid(), name: f.name, blob: f, kind }; if (!await putAsset(a)) this.say('Ce fichier n’a pas pu être enregistré : il sera perdu en fermant la page.', true); return a;
  }
  async photo(f: File, slot: 'asset' | 'end') {
    try { const a = await this.file(f, 'image'), s = this.shot; this.tune({ from: undefined, source: slot === 'end' && s.source.kind === 'photo' ? { ...s.source, end: a.id } : { kind: 'photo', asset: a.id }, ...(s.source.kind === 'world' ? natural(s) : {}) }); } catch (e) { this.fail(e); }
  }
  async video(f: File) {
    try { const a = await this.file(f, 'video'), s = this.shot, d = await probe(f, 'video'); this.tune({ from: undefined, source: { kind: 'video', asset: a.id, offset: 0 }, duration: Math.min(15, Math.max(1, Math.round((d || 5) * 10) / 10)), moves: [], ...natural(s) }); } catch (e) { this.fail(e); }
  }
  fail(e: unknown) { this.say(e instanceof Error ? e.message : String(e), true); }

  // ---- AI engines
  promptOf(shot: Shot) { const e = engineOf(this.s.project.engine), src = shot.from ?? shot.source; return compose({ ...shot, source: src }, { image: src.kind === 'photo', negativeField: !!e?.negativeField }); }
  async generate(id = this.shot.id) {
    const { project, settings } = this.s, engine = engineOf(project.engine), shot = project.shots.find(s => s.id === id); if (!engine || !shot || this.s.jobs.some(j => j.shot === id)) return;
    const need = engine.needs(settings); if (need) return this.failed(id, need); const src: Source = shot.from ?? (shot.source.kind === 'video' ? { kind: 'world', world: 'montagnes', subject: 'aucun' } : shot.source);
    if (src.kind === 'world' && !shot.prompt.trim()) return this.failed(id, 'Décrivez le plan avant de le générer.');
    const job: Job = { id: uid(), shot: id, engine: engine.id, text: 'Préparation', stop: new AbortController() }; this.failed(id); this.set({ jobs: [...this.s.jobs, job] });
    const upd = (text: string, progress?: number) => this.set({ jobs: this.s.jobs.map(j => j.id === job.id ? { ...j, text, progress } : j) });
    try {
      const image = async (a?: string) => { const x = a ? await getAsset(a) : undefined; return x ? fit(x.blob, project.format) : undefined; }, start = src.kind === 'photo' ? await image(src.asset) : undefined, end = src.kind === 'photo' && engine.end ? await image(src.end) : undefined;
      const duration = Math.min(engine.max, Math.max(engine.min, shot.duration)), clip = await engine.run({ prompt: compose({ ...shot, source: src }, { image: !!start, negativeField: engine.negativeField }), negative: shot.negative, format: project.format, quality: project.quality, duration, seed: shot.seed, start, end }, { settings, status: upd, signal: job.stop.signal });
      const name = (shot.prompt.trim() || 'Clip').slice(0, 60), asset: Asset = { id: uid(), name: `${name}.mp4`, blob: clip.blob, kind: 'video' }, info = await probe(clip.blob, 'video'); if (!info) throw new Error('Le clip reçu est illisible. Relancez la génération.'); await putAsset(asset);
      const shown = await still(clip.blob); await this.keep({ id: uid(), name, created: Date.now(), blob: clip.blob, thumb: shown.thumb, width: shown.w, height: shown.h, duration: info, engine: engine.id, prompt: shot.prompt });
      this.tune(s => ({ from: src, source: { kind: 'video', asset: asset.id, offset: 0 }, duration: Math.round(info * 10) / 10, moves: [], fx: [], anamorphic: false, aperture: 5.6, sound: { ...s.sound, ambience: 0, original: 1 }, ...(s.source.kind === 'world' ? { look: { id: 'naturel', amount: 1 }, glow: 0.2, vignette: 0.15 } : {}) }), '', id);
      this.say(`Plan généré avec ${clip.note ?? engine.name}, ${seconds(info)}. Linx l’agrandit à la qualité choisie quand vous exportez.`);
    } catch (e) { if (!(e instanceof Stopped)) this.failed(id, e instanceof Error ? e.message : String(e)); }
    finally { this.set({ jobs: this.s.jobs.filter(j => j.id !== job.id) }); }
  }
  failed(id: string, why?: string) { const { [id]: _, ...rest } = this.s.failed; this.set({ failed: why ? { ...rest, [id]: why } : rest }); }

  // ---- final render
  async export(fine: boolean) {
    const player = this.player, p = this.s.project; if (!player || this.s.render?.step === 'run') return; const stop = new AbortController(); this.set({ render: { step: 'run', progress: { done: 0, total: 1 }, stop } }); this.go('studio');
    try {
      const film = await player.render(p, fine, progress => this.set({ render: { step: 'run', progress, stop } }), stop.signal), k = 480 / Math.max(film.width, film.height), pic = await player.still(p.shots[0], Math.min(1.6, p.shots[0].duration * 0.35), Math.round(film.width * k), Math.round(film.height * k), () => false);
      const creation: Creation = { id: uid(), name: p.name, created: Date.now(), blob: film.blob, thumb: pic ? await thumbOf(pic) : new Blob(), width: film.width, height: film.height, duration: film.duration, engine: 'studio', prompt: p.shots.map(s => s.prompt).filter(Boolean).join('\n'), project: structuredClone(p) };
      await this.keep(creation); this.set({ render: { step: 'done', film, creation } });
    } catch (e) { this.set({ render: null }); if (e instanceof Cancelled || stop.signal.aborted) this.say('Rendu annulé.'); else this.fail(e); }
  }

  // ---- library and settings
  async keep(c: Creation) { if (!await putCreation(c)) this.say('Plus de place dans ce navigateur : téléchargez le film avant de fermer la page.', true); this.set({ creations: [c, ...this.s.creations] }); }
  async forget(id: string) { await removeCreation(id); this.set({ creations: this.s.creations.filter(c => c.id !== id) }); }
  async reuse(c: Creation) { const a: Asset = { id: uid(), name: c.name + '.mp4', blob: c.blob, kind: 'video' }; await putAsset(a); this.add(newShot({ ...natural(this.shot), prompt: c.prompt, source: { kind: 'video', asset: a.id, offset: 0 }, duration: Math.min(15, Math.round(c.duration * 10) / 10), moves: [], transition: 'coupe' })); this.go('studio'); }
  settings(patch: Partial<Settings>) { const settings = { ...this.s.settings, ...patch }; if (!saveSettings(settings)) this.say('Ce navigateur refuse d’enregistrer les réglages : ils valent jusqu’à la fermeture de la page.', true); this.set({ settings }); }
  blank() { this.open(newProject()); }
}
/** Photos and videos keep their own colours until a look is chosen. */
const natural = (s: Shot): Partial<Shot> => ({ look: { id: 'naturel', amount: 1 }, glow: 0.2, vignette: 0.15, grain: Math.min(s.grain, 0.15), fx: [] });
export const lookName = (id: string) => LOOK.get(id)?.name ?? '';

export const StudioContext = createContext<Studio>(null as never);
export const useStudio = () => use(StudioContext);
export function useApp(): Snapshot { const s = useStudio(); return useSyncExternalStore(s.subscribe, s.get); }
export function useShot(): Shot { const s = useApp(); return s.project.shots[s.sel]; }
