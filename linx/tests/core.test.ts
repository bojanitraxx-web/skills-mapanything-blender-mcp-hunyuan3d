import { describe, expect, it } from 'vitest';
import { EFFECTS, LOOKS, MUSICS, SUBJECTS, TRANSITIONS, WORLDS } from '../src/core/catalog.ts';
import { bitrateFor, FORMATS, sizeOf } from '../src/core/formats.ts';
import { MOVES, poseOf, rigAt, sceneTime } from '../src/core/moves.ts';
import { compose, interpret } from '../src/core/prompt.ts';
import { newProject, newShot } from '../src/core/shot.ts';
import { clock, layout, locate, snapToBeat, strikes } from '../src/core/timeline.ts';

describe('formats', () => {
  it('gives true 4K sizes, all even', () => {
    expect(sizeOf('16:9', '4K')).toEqual({ width: 3840, height: 2160 }); expect(sizeOf('9:16', '4K')).toEqual({ width: 2160, height: 3840 }); expect(sizeOf('1:1', '4K')).toEqual({ width: 2160, height: 2160 }); expect(sizeOf('4:5', '4K')).toEqual({ width: 2160, height: 2700 }); expect(sizeOf('21:9', '4K')).toEqual({ width: 3840, height: 1620 });
    for (const f of FORMATS) for (const q of ['720p', '1080p', '4K'] as const) { const s = sizeOf(f.id, q); expect(s.width % 2 + s.height % 2).toBe(0); }
  });
  it('keeps the bitrate inside what players accept', () => { expect(bitrateFor(3840, 2160, 60)).toBeLessThanOrEqual(85e6); expect(bitrateFor(1280, 720, 24)).toBeGreaterThanOrEqual(6e6); });
});

describe('camera', () => {
  it('has unique ids everywhere', () => { for (const l of [MOVES, WORLDS, SUBJECTS, LOOKS, EFFECTS, TRANSITIONS, MUSICS]) { const ids = l.map(x => x.id); expect(new Set(ids).size).toBe(ids.length); } });
  it('never produces a broken pose, for any move, easing or instant', () => {
    for (const m of MOVES) for (const e of ['doux', 'constant', 'accelere', 'rampe']) for (const u of [0, 0.13, 0.5, 0.87, 1]) {
      const p = poseOf(rigAt([{ id: m.id, amount: 1.5 }], e, u, u * 6), [0, 2, 0], 12, 0.1);
      for (const v of [...p.pos, ...p.fwd, ...p.up, ...p.right, p.zoom, p.dist]) expect(Number.isFinite(v)).toBe(true); expect(Math.hypot(...p.fwd)).toBeCloseTo(1, 4); expect(Math.abs(p.fwd[0] * p.right[0] + p.fwd[1] * p.right[1] + p.fwd[2] * p.right[2])).toBeLessThan(1e-4); expect(p.zoom).toBeGreaterThan(0);
    }
  });
  it('freezes time in bullet time and speeds it up in a hyperlapse', () => { expect(sceneTime([{ id: 'bullet', amount: 1 }], 6, 6)).toBeLessThan(3.2); expect(sceneTime([{ id: 'hyperlapse', amount: 1 }], 6, 6)).toBeCloseTo(54, 0); expect(sceneTime([], 4, 6)).toBe(4); });
});

describe('timeline', () => {
  const shots = [newShot({ duration: 4 }), newShot({ duration: 6, transition: 'fondu' }), newShot({ duration: 5, transition: 'coupe' })];
  it('overlaps shots during transitions', () => { const { slots, total } = layout(shots); expect(total).toBeCloseTo(4 + 6 + 5 - 0.7); expect(slots[1].start).toBeCloseTo(3.3); expect(slots[2].start).toBeCloseTo(slots[1].end); });
  it('ignores the transition of the first shot', () => { expect(layout([newShot({ duration: 3, transition: 'fondu' })]).total).toBe(3); });
  it('finds the right shot at any time', () => {
    const { slots, total } = layout(shots); const a = locate(slots, 1); expect(a.slot.index).toBe(0); expect(a.next).toBeUndefined();
    const b = locate(slots, 3.65); expect(b.slot.index).toBe(0); expect(b.next?.index).toBe(1); expect(b.k).toBeCloseTo(0.5, 1); expect(b.sNext).toBeCloseTo(0.35); expect(locate(slots, 5).s).toBeCloseTo(1.7); expect(locate(slots, total + 1).s).toBe(5);
  });
  it('puts every cut on a beat', () => {
    for (const bpm of [60, 90, 104, 120]) { const out = snapToBeat(shots, bpm), { slots } = layout(out), beat = 60 / bpm; for (const s of slots.slice(1)) { const cut = (s.start + s.join / 2) / beat; expect(Math.abs(cut - Math.round(cut))).toBeLessThan(0.01); } }
  });
  it('strikes lightning inside the shot only', () => { for (let seed = 1; seed < 60; seed++) for (const s of strikes(newShot({ seed, duration: 8 }))) { expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThan(8); } });
  it('writes a clock', () => { expect(clock(65.4)).toBe('1:05'); });
});

describe('reading a description', () => {
  const read = (t: string) => interpret(t, newShot());
  it('understands French', () => {
    const r = read('Un voyageur solitaire face à la mer de nuages, sommets enneigés au coucher du soleil, travelling avant, 8 secondes, format vertical');
    expect(r.patch.time).toBe('doree'); expect(r.patch.moves?.[0].id).toBe('dolly-in'); expect(r.patch.duration).toBe(8); expect(r.format).toBe('9:16'); expect(r.patch.source).toMatchObject({ kind: 'world' });
  });
  it('understands English', () => { const r = read('Neon city street at night in heavy rain, slow orbit left, anamorphic 35mm'); expect(r.patch.source).toEqual({ kind: 'world', world: 'ville', subject: 'aucun' }); expect(r.patch.time).toBe('nuit'); expect(r.patch.fx?.map(f => f.id)).toContain('pluie'); expect(r.patch.moves?.[0].id).toBe('orbite-g'); expect(r.patch.anamorphic).toBe(true); expect(r.patch.focal).toBe(35); });
  it('puts a lighthouse by the sea and never an impossible subject', () => { expect(read('un phare dans la tempête').patch.source).toEqual({ kind: 'world', world: 'ocean', subject: 'phare' }); expect(read('un voilier dans le désert').patch.source).toEqual({ kind: 'world', world: 'desert', subject: 'aucun' }); });
  it('does not take words for others', () => { expect(read('une merveille et un merci').world).toBe(false); expect(read('un marchand de glace').patch.source).toBeUndefined(); expect(read('des sommets enneigés').patch.fx).toBeUndefined(); expect(read('une commerçante rit').world).toBe(false); });
  it('says when it cannot draw what is asked', () => { expect(read('un chat roux joue du piano dans un salon').gap).toBe(true); expect(read('une forêt sous la neige qui tombe').gap).toBe(false); });
  it('keeps quoted text apart: title or dialogue', () => { expect(read('désert, titre « Dune du Nord »').patch.title?.text).toBe('Dune du Nord'); const r = read('Une femme dans une forêt dit : « La mer me manque »'); expect(r.patch.dialogue).toBe('La mer me manque'); expect(r.patch.source).toMatchObject({ world: 'foret' }); });
  it('composes a prompt with the camera, lens, sound and what to avoid', () => {
    const s = newShot({ prompt: 'Un chat roux sur un toit.', negative: 'texte', dialogue: 'Bonsoir', ambience: 'pluie douce', aperture: 1.8 }), p = compose(s, { image: false, negativeField: false });
    expect(p.startsWith('Un chat roux sur un toit. Camera: ')).toBe(true); expect(p).toContain('35mm'); expect(p).toContain('shallow depth of field'); expect(p).toContain('says: "Bonsoir"'); expect(p).toContain('Audio: pluie douce.'); expect(p).toContain('Avoid: texte.'); expect(compose(s, { image: false, negativeField: true })).not.toContain('Avoid'); expect(compose(newShot(), { image: true, negativeField: true })).not.toMatch(/golden hour/i);
  });
  it('writes a usable prompt from settings alone', () => { for (const w of WORLDS) expect(compose(newShot({ source: { kind: 'world', world: w.id, subject: w.subjects[0] } }), { image: false, negativeField: false })).not.toMatch(/undefined|\ba [aeiou]|\ban [^aeiou]/i); });
});
it('creates a valid project', () => { const p = newProject(); expect(p.shots).toHaveLength(1); expect(p.quality).toBe('4K'); });
