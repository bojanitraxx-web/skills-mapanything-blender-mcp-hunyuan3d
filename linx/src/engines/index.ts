import type { EngineId } from '../core/types.ts';
import { comfy } from './comfy.ts';
import type { Engine, Settings } from './engine.ts';
import { ltx } from './ltx.ts';
import { omni } from './omni.ts';

export const AI: Engine[] = [ltx, comfy, omni];
export const engineOf = (id: EngineId): Engine | undefined => AI.find(e => e.id === id);

/** Keys stay in this browser. They are only ever sent to the service they belong to. */
const KEY = 'linx.reglages', EMPTY: Settings = { hfToken: '', comfyUrl: 'http://127.0.0.1:8188', geminiKey: '' };
export function loadSettings(): Settings { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...EMPTY }; } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
