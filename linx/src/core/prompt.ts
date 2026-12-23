import { EFFECTS, LIGHTS, LOOK, SUBJECTS, TIME, WORLD } from './catalog.ts';
import { MOVE } from './moves.ts';
import type { Format, Shot, SubjectId, TimeId, WorldId } from './types.ts';

/** Lower case, no accents, plain apostrophes. */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/œ/g, 'oe');
const find = <T extends string>(text: string, table: [T, string][]): { id: T; at: number }[] =>
  table.flatMap(([id, words]) => { const m = new RegExp(`\\b(?:${words})`).exec(text); return m ? [{ id, at: m.index }] : []; }).sort((a, b) => a.at - b.at);

const WORLD_WORDS: [WorldId, string][] = [
  ['nuages', "(?:au-dessus|au dessus|parmi|dans|above|through) (?:d'une? mer de |des |les |the )?(?:nuages|clouds)|mer de nuages|sea of clouds|nuages\\b|clouds\\b"],
  ['ocean', 'oceans?\\b|mers?\\b|vagues?\\b|houle|maree|atlantique|pacifique|sea\\b|waves?\\b|large\\b|plage|beach|cote bretonne|coast'],
  ['montagnes', 'montagn|sommets?\\b|alpes|himalaya|everest|cretes?\\b|glaciers?\\b|falaise|cols?\\b|mountain|peaks?\\b|summit'],
  ['desert', 'deserts?\\b|desertique|dunes?\\b|sables?\\b|sahara|sand\\b|mars\\b|martien'],
  ['ville', 'villes?\\b|rues?\\b|ruelle|cite\\b|metropole|gratte-ciel|immeubles?|urbain|tokyo|shibuya|new york|manhattan|paris\\b|cyberpunk|city|street|alley|skyscraper|urban|downtown'],
  ['foret', 'forets?\\b|sapins?\\b|bois\\b|taiga|arbres?\\b|clairiere|laponie|forest|woods\\b|pines?\\b|trees?\\b'],
  ['espace', "espace\\b|planetes?\\b|galaxies?|cosmos|cosmique|nebuleuse|orbite terrestre|saturne|etoiles\\b|interstellaire|outer space|planets?\\b|galaxy|nebula|saturn"],
];
const SUBJECT_WORDS: [SubjectId, string][] = [
  ['voyageur', "voyageu|personnage|silhouette|marcheu|randonneu|homme\\b|femme\\b|guerri|moine|samourai|chevalier|heros\\b|heroine|pelerin|nomade|inconnu|travell?er|man\\b|woman\\b|person\\b|figure\\b|warrior|monk|knight|hero\\b|hiker|wanderer"],
  ['monolithe', 'monolith'], ['sphere', "spheres?\\b|boule\\b|orbes?\\b|bille de chrome|chrome\\b|orb\\b"], ['portail', 'portail|portal|porte (?:lumineuse|dimensionnelle|des etoiles)|vortex|stargate'],
  ['phare', 'phares?\\b|lighthouse'], ['voilier', 'voiliers?\\b|bateaux?\\b|navires?\\b|barque|sailboat|boat\\b|ship\\b|sailing'],
];
const TIME_WORDS: [TimeId, string][] = [
  ['nuit', 'nuit\\b|nocturne|minuit|pleine lune|clair de lune|sous la lune|night|midnight|moon(?:lit|light)'],
  ['crepuscule', 'crepuscul|heure bleue|entre chien et loup|dusk|twilight|blue hour'],
  ['aube', 'aube\\b|aurore|lever (?:du|de) soleil|petit matin|dawn|sunrise|early morning'],
  ['doree', "heure doree|coucher (?:du|de) soleil|soleil couchant|fin de journee|golden hour|sunset"],
  ['jour', "plein jour|en journee|midi\\b|ensoleille|grand soleil|daylight|midday|noon|sunny"],
];
const FX_WORDS: [string, string][] = [
  ['pluie', 'pluie|pluvieu|pleut|averse|sous l.orage|orage|rain|downpour'], ['neige', "il neige|neige (?:qui )?tombe|chute de neige|sous la neige|flocons?|blizzard|tempete de neige|snowing|snowfall|falling snow|snowstorm"],
  ['braises', "braises?\\b|etincelles?|incendie|en feu|flammeches|embers?|sparks?\\b|on fire"], ['poussiere', 'poussiere|particules|dust|particles'], ['brume', 'brumes?\\b|brumeu|brouillard|fog|mist\\b|misty|hazy'],
  ['eclairs', "eclairs?\\b|orage|foudre|tonnerre|lightning|thunder"], ['fuites', 'fuites? de lumiere|light leak'], ['flare', 'lens flare|halo optique|reflets? (?:de lentille|d.objectif)'], ['glitch', 'glitch|bug numerique'],
  ['vhs', "vhs|cassette|camescope|annees (?:80|90)|80s|90s"], ['secousse', 'secousse|tremblement|explosion|seisme|earthquake|impact\\b|camera shake'], ['dissolution', 'desintegr|en cendres|en poussiere|disintegrat|turns? to (?:ash|dust)'],
];
const LOOK_WORDS: [string, string][] = [
  ['noir', "noir et blanc|noir & blanc|film noir|monochrome|black and white|b&w"], ['super8', 'super ?8|home movie'], ['pellicule', '35 ?mm film|pellicule|argentique|kodak|celluloid|film stock'], ['argent', 'sans blanchiment|bleach bypass|desature'],
  ['nuit-us', 'nuit americaine|day for night'], ['neon', 'neons?\\b|cyberpunk|synthwave|vaporwave'], ['pastel', 'pastel|wes anderson|onirique|dreamy'], ['emeraude', 'matrix|emeraude|verdatre|toxique|emerald'],
  ['braise', 'enfer|infernal|apocalyp|martien|mars\\b|hell\\b|scorch'], ['glacier', 'glacial|arctique|polaire|frozen|icy|arctic'], ['teal', 'blockbuster|teal and orange|bleu et orange|hollywood'],
];
const MOVE_WORDS: [string, string][] = [
  ['vertigo', 'vertigo|dolly zoom|travelling compense'], ['super-dolly', 'super (?:travelling|dolly)'], ['crash-out', 'crash zoom (?:arriere|out)|dezoom'], ['crash-in', 'crash zoom|zoom (?:brutal|rapide|eclair)|snap zoom'],
  ['orbite-360', "orbite 360|360 ?(?:°|degres|degrees)|tour complet"], ['bullet', "bullet ?time|temps (?:se )?fige|freeze time|time freezes"], ['orbite-g', 'orbite (?:a |vers la |par la )?gauche|orbit left'], ['orbite-d', "orbite|orbit\\b|tourne autour|circle around"], ['arc', 'arc montant|arc shot'],
  ['fpv', 'fpv|drone'], ['hyperlapse', 'hyperlapse|timelapse|time-lapse|accelere'], ['bras-robot', 'bras robot|robot arm|robotic arm|motion control'], ['epaule', "epaule|handheld|camera portee|reportage"],
  ['zenith', 'zenith|vue de dessus|vue du ciel|top[- ]?down|overhead|bird'], ['grue-b', "grue descendante|descend du ciel|crane down"], ['grue-h', "grue|crane (?:up|shot)|s'eleve|prend de la hauteur"],
  ['truck-g', 'lateral gauche|truck left'], ['truck-d', 'lateral|truck right|tracking shot'], ['filé', 'file\\b|whip pan|swish'], ['pano-g', 'panoramique gauche|pan left'], ['pano-d', 'panoramique|pan right'],
  ['tilt-b', 'bascule (?:vers le )?bas|tilt down'], ['tilt-h', 'bascule (?:vers le )?haut|tilt up|contre-plongee'], ['hollandais', 'debulle|dutch angle|plan incline'], ['rack', 'bascule de point|rack focus'],
  ['dolly-out', "travelling arriere|dolly out|pull out|recule"], ['dolly-in', "travelling avant|dolly in|push in|avance\\b|s'approche|approche\\b"], ['fixe', 'plan fixe|camera fixe|static shot|locked[- ]off'],
];

export interface Reading { patch: Partial<Shot>; format?: Format; /** What was recognised, in plain words. */ found: string[]; world: boolean; /** The text names something the built-in studio cannot draw. */ gap: boolean }
const NAME = (list: readonly { id: string; name: string }[], id: string) => list.find(x => x.id === id)!.name;

/** Reads a French or English description and turns it into settings. Runs on the device. */
export function interpret(text: string, shot: Shot): Reading {
  const quoted = [...text.matchAll(/[«“"]\s*([^«»“”"]{2,140}?)\s*[»”"]/g)], bare = quoted.reduce((s, q) => s.replace(q[0], ' '), text), t = plain(bare), patch: Partial<Shot> = {}, found: string[] = [];
  const w = find(t, WORLD_WORDS), sub = find(t, SUBJECT_WORDS);
  // "a forest in the mountains": the first place named wins, a lighthouse alone implies the sea.
  let world: WorldId | undefined = w[0]?.id; if (!world && (sub[0]?.id === 'phare' || sub[0]?.id === 'voilier')) world = 'ocean';
  if (world || sub.length) {
    const cur = shot.source.kind === 'world' ? shot.source : { world: 'montagnes' as WorldId, subject: 'voyageur' as SubjectId }, place = world ?? cur.world, allowed = WORLD.get(place)!.subjects;
    const subject = sub.find(s => allowed.includes(s.id))?.id ?? (world ? 'aucun' : cur.subject); patch.source = { kind: 'world', world: place, subject };
    if (world) found.push(WORLD.get(place)!.name); if (subject !== 'aucun' && sub.length) found.push(NAME(SUBJECTS, subject));
  }
  const time = find(t, TIME_WORDS)[0]?.id; if (time) { patch.time = time; found.push(TIME.get(time)!.name); }
  if (/\b(?:contre-jour|backlit|silhouette)/.test(t)) { patch.light = 'contre'; found.push('Contre-jour'); }
  const fx = [...new Set(find(t, FX_WORDS).map(f => f.id))].slice(0, 4); if (fx.length) { patch.fx = fx.map(id => ({ id, amount: 0.8 })); found.push(...fx.map(id => NAME(EFFECTS, id))); }
  const look = find(t, LOOK_WORDS)[0]?.id; if (look) { patch.look = { id: look, amount: 0.9 }; found.push(LOOK.get(look)!.name); }
  let rest = t; const moves: string[] = [];
  for (const [id, words] of MOVE_WORDS) { const m = new RegExp(`\\b(?:${words})`).exec(rest); if (m && moves.length < 3) { moves.push(id); rest = rest.replace(m[0], ' '); } }
  if (moves.length) { patch.moves = moves.map(id => ({ id, amount: 1 })); found.push(...moves.map(id => MOVE.get(id)!.name)); }
  const sec = /\b(\d{1,2}) ?(?:s\b|sec|secondes?|seconds?)/.exec(t); if (sec) { patch.duration = Math.min(15, Math.max(2, +sec[1])); found.push(`${patch.duration} s`); }
  const mm = /\b(14|16|18|20|24|28|35|40|50|70|75|85|100|135) ?mm\b(?! film)/.exec(t); if (mm) { const f = [14, 24, 35, 50, 85, 135].reduce((a, b) => Math.abs(b - +mm[1]) < Math.abs(a - +mm[1]) ? b : a); patch.focal = f; found.push(`${f} mm`); }
  if (/anamorphi/.test(t)) { patch.anamorphic = true; found.push('Anamorphique'); } if (/cinemascope|bandes noires|letterbox/.test(t)) { patch.scope = true; found.push('Bandes cinéma'); }
  let format: Format | undefined; if (/\b(?:reels?|tiktok|shorts?|vertical|story|stories|9[:/]16)\b/.test(t)) format = '9:16'; else if (/\b(?:horizontal|paysage|youtube|16[:/]9)\b/.test(t)) format = '16:9'; else if (/\b(?:carre|square|1:1)\b/.test(t)) format = '1:1'; if (format) found.push(format);
  for (const q of quoted) { const before = plain(text.slice(Math.max(0, q.index - 26), q.index)); if (/titre|texte|title|text|affiche/.test(before)) { patch.title = { ...shot.title, text: q[1] }; found.push('Titre'); } else { patch.dialogue = q[1]; found.push('Dialogue'); } }
  return { patch, format, found, world: !!world, gap: t.trim().split(/\s+/).length > 2 && !world && !sub.length };
}

/** The English prompt sent to the AI engines: your words first, then the camera, the light and the sound. */
export function compose(shot: Shot, opt: { image: boolean; negativeField: boolean }): string {
  const o: string[] = [], text = shot.prompt.trim().replace(/[.\s]+$/, ''), src = shot.source;
  if (text) o.push(text + '.');
  else if (opt.image) o.push('The scene in the image comes to life with natural, subtle motion.');
  else if (src.kind === 'world') { const s = SUBJECTS.find(x => x.id === src.subject)!.en; o.push(`Cinematic shot of ${s ? s + ' in ' : ''}${/^[aeiou]/.test(WORLD.get(src.world)!.en) ? 'an ' : 'a '}${WORLD.get(src.world)!.en}.`.replace('a flying', 'a flight').replace('a rain', 'a rain')); }
  const mv = shot.moves.map(m => MOVE.get(m.id)).filter(m => m !== undefined); o.push(`Camera: ${mv.length ? mv.map(m => m.en).join(', then ') : 'static, locked-off shot'}.`);
  o.push(`Shot on a ${shot.focal}mm ${shot.anamorphic ? 'anamorphic ' : ''}lens${shot.aperture <= 2.8 ? ', shallow depth of field' : shot.aperture >= 11 ? ', deep focus' : ''}.`);
  if (!opt.image) o.push(`${TIME.get(shot.time)!.en}, ${LIGHTS.find(l => l.id === shot.light)!.en}.`.replace(/^./, c => c.toUpperCase()));
  const fx = shot.fx.filter(f => !['fuites', 'flare', 'glitch', 'vhs', 'secousse'].includes(f.id)).map(f => EFFECTS.find(e => e.id === f.id)!.en); if (fx.length) o.push(`Atmosphere: ${fx.join(', ')}.`);
  if (shot.dialogue.trim()) o.push(`The character says: "${shot.dialogue.trim().replace(/"/g, "'")}"`);
  if (shot.ambience.trim()) o.push(`Audio: ${shot.ambience.trim().replace(/[.\s]+$/, '')}.`);
  if (shot.negative.trim() && !opt.negativeField) o.push(`Avoid: ${shot.negative.trim().replace(/[.\s]+$/, '')}.`);
  return o.join(' ');
}
