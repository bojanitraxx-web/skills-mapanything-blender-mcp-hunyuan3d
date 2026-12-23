import { newProject, newShot } from './shot.ts';
import type { Project, Shot, SubjectId, Use, WorldId } from './types.ts';

const at = (world: WorldId, subject: SubjectId = 'aucun') => ({ kind: 'world' as const, world, subject });
const mv = (...ids: (string | [string, number])[]): Use[] => ids.map(i => typeof i === 'string' ? { id: i, amount: 1 } : { id: i[0], amount: i[1] });
const title = (text: string, style: Shot['title']['style'] = 'cinema', captions = false) => ({ text, style, captions });

export interface Template { id: string; name: string; hint: string; make(): Project }
/** Ready-made reels. Everything in them can be changed. */
export const TEMPLATES: Template[] = [
  { id: 'expedition', name: 'Expédition', hint: '3 plans, paysages et musique épique', make: () => newProject({ name: 'Expédition', music: { id: 'epique', gain: 0.6, bpm: 90 }, shots: [
    newShot({ source: at('montagnes', 'voyageur'), moves: mv('dolly-in'), duration: 5.333, title: title('Au-delà des cimes'), seed: 118 }),
    newShot({ source: at('nuages'), moves: mv('fpv'), duration: 4.667, time: 'aube', transition: 'filé', shutter: 270, seed: 42 }),
    newShot({ source: at('ocean', 'phare'), moves: mv('grue-h'), duration: 5.333, time: 'crepuscule', transition: 'fondu', seed: 77 }),
  ] }) },
  { id: 'revelation', name: 'Révélation', hint: '2 plans, un objet mystérieux', make: () => newProject({ name: 'Révélation', music: { id: 'pulsation', gain: 0.6, bpm: 120 }, shots: [
    newShot({ source: at('desert', 'sphere'), moves: mv('orbite-d'), duration: 5, time: 'crepuscule', focal: 50, aperture: 1.8, look: { id: 'argent', amount: 0.8 }, seed: 205 }),
    newShot({ source: at('desert', 'sphere'), moves: mv('crash-in'), duration: 4, time: 'crepuscule', transition: 'flash', focal: 50, look: { id: 'argent', amount: 0.8 }, title: title('Bientôt'), seed: 205 }),
  ] }) },
  { id: 'nuit', name: 'Nuit en ville', hint: '3 plans rythmés, néons et pluie', make: () => newProject({ name: 'Nuit en ville', music: { id: 'reel', gain: 0.65, bpm: 104 }, shots: [
    newShot({ source: at('ville', 'voyageur'), moves: mv('dolly-in', ['epaule', 0.5]), duration: 3.462, time: 'nuit', look: { id: 'neon', amount: 0.85 }, fx: mv('pluie'), anamorphic: true, seed: 61 }),
    newShot({ source: at('ville', 'portail'), moves: mv('orbite-g'), duration: 3.462, time: 'nuit', look: { id: 'neon', amount: 0.85 }, fx: mv('pluie'), transition: 'glitch', anamorphic: true, seed: 301 }),
    newShot({ source: at('ville'), moves: mv('hyperlapse'), duration: 4.615, time: 'nuit', look: { id: 'neon', amount: 0.85 }, transition: 'zoom', anamorphic: true, title: title('On sort ce soir ?', 'accroche'), seed: 512 }),
  ] }) },
  { id: 'conte', name: 'Conte d’hiver', hint: '2 plans calmes, neige et brume', make: () => newProject({ name: 'Conte d’hiver', music: { id: 'ambiante', gain: 0.6, bpm: 60 }, shots: [
    newShot({ source: at('foret', 'voyageur'), moves: mv('dolly-in'), duration: 7, time: 'aube', look: { id: 'glacier', amount: 0.7 }, fx: mv('neige', ['brume', 0.6]), seed: 14 }),
    newShot({ source: at('foret', 'portail'), moves: mv('arc'), duration: 7, time: 'nuit', look: { id: 'glacier', amount: 0.7 }, fx: mv('neige', ['braises', 0.6]), transition: 'lynx', title: title('Quelqu’un attend'), seed: 14 }),
  ] }) },
  { id: 'odyssee', name: 'Odyssée', hint: 'Format cinéma 21:9, 2 plans', make: () => newProject({ name: 'Odyssée', format: '21:9', music: { id: 'epique', gain: 0.6, bpm: 72 }, shots: [
    newShot({ source: at('espace'), moves: mv('truck-d'), duration: 7, anamorphic: true, fx: mv('flare'), title: title('Odyssée'), seed: 33 }),
    newShot({ source: at('desert', 'monolithe'), moves: mv('super-dolly'), duration: 7, time: 'crepuscule', anamorphic: true, look: { id: 'braise', amount: 0.7 }, fx: mv('poussiere'), transition: 'noir', seed: 90 }),
  ] }) },
  { id: 'large', name: 'Grand large', hint: '1 plan 16:9 au coucher du soleil', make: () => newProject({ name: 'Grand large', format: '16:9', music: { id: 'ambiante', gain: 0.5, bpm: 60 }, shots: [
    newShot({ source: at('ocean', 'voilier'), moves: mv('orbite-g'), duration: 10, look: { id: 'pellicule', amount: 0.9 }, fx: mv('fuites'), seed: 7 }),
  ] }) },
];
