import type { SubjectId, TimeId, WorldId } from './types.ts';

export interface World { id: WorldId; name: string; en: string; dist: number; el: number; targetY: number; scale: number; subjects: SubjectId[]; hint: string }
/** `dist` and `el`: camera at rest. `targetY`: height the camera looks at, above the ground, metres. */
export const WORLDS: World[] = [
  { id: 'ocean', name: 'Océan', en: 'open ocean with rolling waves', dist: 30, el: 0.1, targetY: 5, scale: 9, subjects: ['aucun', 'voilier', 'phare', 'monolithe', 'sphere', 'portail'], hint: 'Houle, écume, reflets du soleil' },
  { id: 'montagnes', name: 'Montagnes', en: 'snow-capped mountain range above a sea of clouds', dist: 15, el: 0.13, targetY: 2.2, scale: 3.4, subjects: ['voyageur', 'phare', 'monolithe', 'sphere', 'portail', 'aucun'], hint: 'Sommets enneigés, mer de nuages' },
  { id: 'desert', name: 'Désert', en: 'vast desert of golden sand dunes', dist: 17, el: 0.12, targetY: 2, scale: 3.4, subjects: ['voyageur', 'monolithe', 'sphere', 'portail', 'aucun'], hint: 'Dunes, rides de sable, brume de chaleur' },
  { id: 'ville', name: 'Ville néon', en: 'rain-soaked neon city street with tall buildings', dist: 9, el: 0.06, targetY: 1.7, scale: 2.6, subjects: ['voyageur', 'sphere', 'portail', 'monolithe', 'aucun'], hint: 'Tours, enseignes, bitume mouillé' },
  { id: 'foret', name: 'Forêt boréale', en: 'snowy boreal fir forest with drifting mist', dist: 11, el: 0.08, targetY: 1.8, scale: 2.6, subjects: ['voyageur', 'monolithe', 'sphere', 'portail', 'aucun'], hint: 'Sapins, neige, brume entre les troncs' },
  { id: 'nuages', name: 'Au-dessus des nuages', en: 'flying above a sea of volumetric clouds', dist: 60, el: 0.12, targetY: 22, scale: 13, subjects: ['aucun', 'sphere', 'monolithe', 'portail'], hint: 'Vol au-dessus de nuages en volume' },
  { id: 'espace', name: 'Espace', en: 'planet seen from orbit, stars and nebula', dist: 4.2, el: 0.12, targetY: 0, scale: 1, subjects: ['aucun'], hint: 'Planète, anneaux, nébuleuse' },
];
export const WORLD = new Map(WORLDS.map(w => [w.id, w]));

export const SUBJECTS: { id: SubjectId; name: string; en: string }[] = [
  { id: 'aucun', name: 'Aucun', en: '' },
  { id: 'voyageur', name: 'Voyageur', en: 'a lone cloaked traveler seen from behind' },
  { id: 'monolithe', name: 'Monolithe', en: 'a tall black monolith' },
  { id: 'sphere', name: 'Sphère de chrome', en: 'a floating polished chrome sphere' },
  { id: 'portail', name: 'Portail lumineux', en: 'a glowing circular portal of light' },
  { id: 'phare', name: 'Phare', en: 'a lighthouse with its beam turning' },
  { id: 'voilier', name: 'Voilier', en: 'a sailing boat' },
];

type RGB = [number, number, number];
export interface Light { id: TimeId; name: string; en: string; elev: number; sun: RGB; zenith: RGB; horizon: RGB; fog: RGB; night: number; exposure: number }
/** Linear light values. */
export const TIMES: Light[] = [
  { id: 'aube', name: 'Aube', en: 'soft dawn light', elev: 7, sun: [3.4, 1.9, 1.35], zenith: [0.13, 0.22, 0.42], horizon: [0.68, 0.43, 0.4], fog: [0.44, 0.35, 0.39], night: 0, exposure: 1.0 },
  { id: 'jour', name: 'Plein jour', en: 'bright daylight', elev: 42, sun: [3.6, 3.3, 2.9], zenith: [0.07, 0.19, 0.48], horizon: [0.42, 0.58, 0.78], fog: [0.44, 0.56, 0.72], night: 0, exposure: 0.85 },
  { id: 'doree', name: 'Heure dorée', en: 'golden hour light', elev: 10, sun: [4.6, 2.5, 1.05], zenith: [0.14, 0.2, 0.34], horizon: [0.8, 0.43, 0.2], fog: [0.56, 0.34, 0.2], night: 0, exposure: 0.95 },
  { id: 'crepuscule', name: 'Crépuscule', en: 'blue hour dusk light', elev: 2.2, sun: [2.6, 0.85, 0.42], zenith: [0.035, 0.055, 0.16], horizon: [0.62, 0.24, 0.2], fog: [0.2, 0.15, 0.24], night: 0.35, exposure: 1.35 },
  { id: 'nuit', name: 'Nuit', en: 'moonlit night', elev: 33, sun: [0.42, 0.55, 0.8], zenith: [0.006, 0.011, 0.03], horizon: [0.03, 0.05, 0.095], fog: [0.025, 0.04, 0.075], night: 1, exposure: 1.9 },
];
export const TIME = new Map(TIMES.map(t => [t.id, t]));
export const LIGHTS = [
  { id: 'contre' as const, name: 'Contre-jour', en: 'backlit', az: 17 },
  { id: 'cote' as const, name: 'Latérale', en: 'side lit', az: 82 },
  { id: 'face' as const, name: 'De face', en: 'front lit', az: 205 },
];

export interface Look { id: string; name: string; en: string; lift: RGB; gamma: RGB; gain: RGB; sat: number; contrast: number; shadows: RGB; highs: RGB; mono?: boolean }
const N: RGB = [1, 1, 1], Z: RGB = [0, 0, 0];
export const LOOKS: Look[] = [
  { id: 'naturel', name: 'Naturel', en: 'natural color grade', lift: Z, gamma: N, gain: N, sat: 1, contrast: 1, shadows: Z, highs: Z },
  { id: 'teal', name: 'Bleu et orange', en: 'teal and orange blockbuster color grade', lift: Z, gamma: N, gain: [1.04, 1, 0.97], sat: 1.12, contrast: 1.12, shadows: [-0.05, 0.015, 0.055], highs: [0.07, 0.015, -0.06] },
  { id: 'pellicule', name: 'Pellicule 35 mm', en: 'warm 35mm film stock look with soft highlights', lift: [0.022, 0.018, 0.02], gamma: [1.03, 1, 0.97], gain: [1.02, 0.995, 0.94], sat: 0.94, contrast: 1.06, shadows: [0, 0.012, 0.016], highs: [0.03, 0.014, -0.022] },
  { id: 'noir', name: 'Noir et blanc', en: 'high contrast black and white film noir', lift: Z, gamma: N, gain: N, sat: 0, contrast: 1.28, shadows: Z, highs: Z, mono: true },
  { id: 'argent', name: 'Sans blanchiment', en: 'bleach bypass, desaturated and contrasty', lift: Z, gamma: [0.97, 0.98, 1], gain: [1.03, 1.03, 1.02], sat: 0.45, contrast: 1.3, shadows: [0, 0.005, 0.012], highs: [0.01, 0.01, 0] },
  { id: 'nuit-us', name: 'Nuit américaine', en: 'cold day-for-night blue grade', lift: [0, 0.002, 0.01], gamma: [0.86, 0.93, 1.06], gain: [0.62, 0.74, 0.98], sat: 0.72, contrast: 1.1, shadows: [-0.01, 0, 0.03], highs: [-0.03, 0, 0.05] },
  { id: 'neon', name: 'Néon', en: 'vivid neon magenta and cyan grade', lift: [0.012, 0, 0.026], gamma: [1.02, 0.95, 1.05], gain: [1.06, 0.95, 1.1], sat: 1.35, contrast: 1.12, shadows: [0.02, -0.02, 0.07], highs: [0.05, -0.015, 0.035] },
  { id: 'pastel', name: 'Pastel', en: 'soft pastel grade with lifted blacks', lift: [0.07, 0.066, 0.08], gamma: [1.1, 1.08, 1.1], gain: [0.96, 0.95, 0.95], sat: 0.8, contrast: 0.84, shadows: [0.02, 0.005, 0.03], highs: [0.03, 0.01, 0.01] },
  { id: 'super8', name: 'Super 8', en: 'faded vintage super 8 home movie look', lift: [0.05, 0.035, 0.02], gamma: [1.08, 1.02, 0.9], gain: [1.05, 0.96, 0.8], sat: 0.85, contrast: 0.98, shadows: [0.03, 0.01, -0.01], highs: [0.05, 0.03, -0.05] },
  { id: 'emeraude', name: 'Émeraude', en: 'green tinted sci-fi grade', lift: [0, 0.008, 0.002], gamma: [0.94, 1.06, 0.96], gain: [0.92, 1.05, 0.93], sat: 0.82, contrast: 1.15, shadows: [-0.02, 0.03, 0.008], highs: [0.01, 0.025, -0.02] },
  { id: 'braise', name: 'Braise', en: 'burnt amber and deep red grade', lift: [0.012, 0, 0], gamma: [1.06, 0.96, 0.86], gain: [1.14, 0.94, 0.72], sat: 1.1, contrast: 1.14, shadows: [0.045, -0.006, -0.012], highs: [0.05, 0.012, -0.07] },
  { id: 'glacier', name: 'Glacier', en: 'icy, crisp cold blue grade', lift: [0, 0.005, 0.014], gamma: [0.96, 1.01, 1.07], gain: [0.93, 1, 1.1], sat: 0.82, contrast: 1.08, shadows: [-0.022, 0.004, 0.04], highs: [-0.012, 0.01, 0.03] },
];
export const LOOK = new Map(LOOKS.map(l => [l.id, l]));

/** Order matters: the index is the slot in the shader's uFx array. */
export const EFFECTS = [
  { id: 'pluie', name: 'Pluie', en: 'heavy rain', hint: 'Traits de pluie sur trois profondeurs' },
  { id: 'neige', name: 'Neige', en: 'falling snow', hint: 'Flocons qui dérivent' },
  { id: 'braises', name: 'Braises', en: 'glowing embers floating in the air', hint: 'Étincelles qui montent' },
  { id: 'poussiere', name: 'Poussière', en: 'dust motes floating in the light', hint: 'Particules dans la lumière' },
  { id: 'brume', name: 'Brume', en: 'thick drifting fog', hint: 'Brouillard selon la distance' },
  { id: 'eclairs', name: 'Éclairs', en: 'lightning flashes', hint: 'Orage qui illumine la scène' },
  { id: 'fuites', name: 'Fuites de lumière', en: 'film light leaks', hint: 'Voiles orangés de pellicule' },
  { id: 'flare', name: 'Halo optique', en: 'anamorphic lens flare', hint: 'Reflets de lentille face au soleil' },
  { id: 'glitch', name: 'Glitch', en: 'digital glitch distortion', hint: 'Blocs décalés, couleurs séparées' },
  { id: 'vhs', name: 'VHS', en: 'VHS tape artifacts', hint: 'Lignes, bavures, bande usée' },
  { id: 'secousse', name: 'Secousse', en: 'impact camera shake', hint: 'Tremblements par à-coups' },
  { id: 'dissolution', name: 'Désintégration', en: 'the image disintegrates into particles', hint: 'L’image part en cendres à la fin' },
] as const;

export const TRANSITIONS = [
  { id: 'coupe', name: 'Coupe franche', len: 0 },
  { id: 'fondu', name: 'Fondu enchaîné', len: 0.7 },
  { id: 'noir', name: 'Fondu au noir', len: 0.9 },
  { id: 'flash', name: 'Flash blanc', len: 0.4 },
  { id: 'filé', name: 'Filé', len: 0.45 },
  { id: 'zoom', name: 'Zoom traversant', len: 0.5 },
  { id: 'glitch', name: 'Glitch', len: 0.4 },
  { id: 'lynx', name: 'Œil de lynx', len: 0.8 },
] as const;

export const MUSICS = [
  { id: 'aucune', name: 'Aucune', bpm: 0, hint: '' },
  { id: 'epique', name: 'Épique', bpm: 90, hint: 'Nappes graves et percussions' },
  { id: 'ambiante', name: 'Ambiante', bpm: 60, hint: 'Accords lents, aériens' },
  { id: 'pulsation', name: 'Pulsation', bpm: 120, hint: 'Synthé rythmé, tension' },
  { id: 'reel', name: 'Reel', bpm: 104, hint: 'Batterie sèche et basse' },
  { id: 'perso', name: 'Votre fichier', bpm: 120, hint: 'MP3, WAV ou M4A' },
] as const;

export const FOCALS = [14, 24, 35, 50, 85, 135];
export const APERTURES = [1.2, 1.8, 2.8, 5.6, 11, 22];
export const DURATIONS = [3, 4, 5, 6, 8, 10, 15];
