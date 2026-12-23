import type { EngineId, Format } from '../core/types.ts';

export interface Settings { hfToken: string; comfyUrl: string; geminiKey: string }
export interface Request { prompt: string; negative: string; format: Format; quality: '720p' | '1080p' | '4K'; duration: number; seed: number; start?: Blob; end?: Blob }
export interface Env { settings: Settings; status(text: string, progress?: number): void; signal: AbortSignal; fetch?: typeof fetch }
export interface Clip { blob: Blob; note?: string }
export interface Engine {
  id: Exclude<EngineId, 'studio'>; name: string; tag: string; about: string;
  /** Longest clip, seconds. */ max: number; min: number; end: boolean; sound: boolean; negativeField: boolean;
  /** What is missing before it can run, if anything. */ needs(s: Settings): string | null;
  run(r: Request, env: Env): Promise<Clip>;
}
export class Stopped extends Error { constructor() { super('Génération annulée'); } }

export const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => { if (signal.aborted) return no(new Stopped()); const t = setTimeout(() => { signal.removeEventListener('abort', stop); ok(); }, ms), stop = () => { clearTimeout(t); no(new Stopped()); }; signal.addEventListener('abort', stop, { once: true }); });
export async function base64(b: Blob): Promise<string> { const d = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return btoa(s); }
export function unbase64(s: string, type: string): Blob { const d = atob(s), o = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) o[i] = d.charCodeAt(i); return new Blob([o], { type }); }
