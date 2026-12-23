export type Format = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';
export type Quality = '720p' | '1080p' | '4K';
export type Fps = 24 | 30 | 60;
export type EngineId = 'studio' | 'ltx' | 'comfy' | 'omni';

export type WorldId = 'ocean' | 'montagnes' | 'desert' | 'ville' | 'foret' | 'nuages' | 'espace';
export type SubjectId = 'aucun' | 'voyageur' | 'monolithe' | 'sphere' | 'portail' | 'phare' | 'voilier';
export type TimeId = 'aube' | 'jour' | 'doree' | 'crepuscule' | 'nuit';
export type LightId = 'contre' | 'cote' | 'face';
export type EasingId = 'doux' | 'constant' | 'accelere' | 'rampe';
export type ReliefId = 'ia' | 'simple' | 'plat';

export type Source =
  | { kind: 'world'; world: WorldId; subject: SubjectId }
  | { kind: 'photo'; asset: string; end?: string }
  | { kind: 'video'; asset: string; offset: number };

export interface Use { id: string; amount: number }

export interface Shot {
  id: string;
  source: Source;
  /** What the AI clip in `source` was made from, to generate it again. */ from?: Source;
  prompt: string;
  negative: string;
  dialogue: string;
  ambience: string;
  duration: number;
  moves: Use[];
  easing: EasingId;
  time: TimeId;
  light: LightId;
  relief: number;
  focal: number;
  aperture: number;
  focus: number;
  shutter: number;
  anamorphic: boolean;
  look: Use;
  grain: number;
  glow: number;
  vignette: number;
  scope: boolean;
  fx: Use[];
  title: { text: string; style: 'cinema' | 'accroche' | 'discret'; captions: boolean };
  sound: { ambience: number; sfx: number; voice?: string; voiceGain: number; original: number };
  transition: string;
  seed: number;
}

export interface Music { id: string; gain: number; asset?: string; bpm: number }

export interface Project {
  id: string;
  name: string;
  format: Format;
  quality: Quality;
  fps: Fps;
  engine: EngineId;
  music: Music;
  shots: Shot[];
}

export interface Asset { id: string; name: string; blob: Blob; kind: 'image' | 'video' | 'audio' }

export interface Creation {
  id: string;
  name: string;
  created: number;
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
  duration: number;
  engine: EngineId;
  prompt: string;
  /** Absent for raw AI clips: those cannot be reopened as a project. */
  project?: Project;
}
