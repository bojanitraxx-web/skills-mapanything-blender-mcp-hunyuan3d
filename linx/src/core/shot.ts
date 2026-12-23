import type { Project, Shot } from './types.ts';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function newShot(patch: Partial<Shot> = {}): Shot {
  return {
    id: uid(), source: { kind: 'world', world: 'montagnes', subject: 'voyageur' }, prompt: '', negative: '', dialogue: '', ambience: '', duration: 6,
    moves: [{ id: 'dolly-in', amount: 1 }], easing: 'doux', time: 'doree', light: 'contre', relief: 0.6, focal: 35, aperture: 5.6, focus: 0, shutter: 180, anamorphic: false,
    look: { id: 'teal', amount: 0.8 }, grain: 0.25, glow: 0.5, vignette: 0.35, scope: false, fx: [], title: { text: '', style: 'cinema', captions: false },
    sound: { ambience: 0.7, sfx: 0.7, voiceGain: 1, original: 1 }, transition: 'coupe', seed: 1 + Math.floor(Math.random() * 996), ...patch,
  };
}
export function newProject(patch: Partial<Project> = {}): Project {
  return { id: uid(), name: 'Sans titre', format: '9:16', quality: '4K', fps: 24, engine: 'studio', music: { id: 'epique', gain: 0.6, bpm: 90 }, shots: [newShot()], ...patch };
}
