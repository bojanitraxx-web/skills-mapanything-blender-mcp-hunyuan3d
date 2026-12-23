import { useEffect, useRef, useState } from 'react';
import { APERTURES, EFFECTS, FOCALS, LOOKS, MUSICS } from '../core/catalog.ts';
import { RATIO } from '../core/formats.ts';
import { MOVE, MOVES } from '../core/moves.ts';
import { snapToBeat } from '../core/timeline.ts';
import type { EasingId, Shot, Use } from '../core/types.ts';
import { inArtifact } from '../gl/media.ts';
import { getAsset } from '../store/db.ts';
import { Choice, Drop, Field, IconButton, Section, Slider, Still, Toggle } from './bits.tsx';
import { MovePicture } from './MovePicture.tsx';
import { useApp, useShot, useStudio, type Tab } from './state.ts';

export const TABS: { id: Tab; name: string }[] = [{ id: 'camera', name: 'Caméra' }, { id: 'optique', name: 'Optique' }, { id: 'look', name: 'Look' }, { id: 'effets', name: 'Effets' }, { id: 'son', name: 'Son' }, { id: 'titre', name: 'Titre' }];
export function TunePanel({ tab }: { tab: Tab }) { switch (tab) { case 'camera': return <Camera />; case 'optique': return <Optics />; case 'look': return <Looks />; case 'effets': return <Effects />; case 'son': return <Sound />; case 'titre': return <Title />; default: return null; } }

const EASINGS: { id: EasingId; name: string; hint: string }[] = [{ id: 'doux', name: 'Douce', hint: 'Démarre et s’arrête en douceur' }, { id: 'constant', name: 'Constante', hint: 'Même vitesse du début à la fin' }, { id: 'accelere', name: 'Accélérée', hint: 'De plus en plus vite' }, { id: 'rampe', name: 'Rampe', hint: 'Rapide, lente, rapide' }];
const toggle = (list: Use[], id: string, amount: number, max: number): Use[] => list.some(u => u.id === id) ? list.filter(u => u.id !== id) : [...list.slice(-(max - 1)), { id, amount }];
const amount = (list: Use[], id: string, v: number) => list.map(u => u.id === id ? { ...u, amount: v } : u);

function Camera() {
  const studio = useStudio(), shot = useShot(), [live, setLive] = useState(''), groups = [...new Set(MOVES.map(m => m.group))], pick = (id: string) => studio.tune(s => ({ moves: id === 'fixe' ? [] : toggle(s.moves, id, 1, 3) }));
  return <>
    <Section title="Mouvements du plan" aside={<span className="hint">{shot.moves.length} sur 3</span>}>
      {shot.moves.length ? shot.moves.map(m => <div key={m.id} className="used"><Slider label={MOVE.get(m.id)?.name ?? m.id} value={m.amount} min={0.2} max={2} onChange={v => studio.tune(s => ({ moves: amount(s.moves, m.id, v) }), 'move' + m.id)} /><IconButton icon="close" label={`Retirer ${MOVE.get(m.id)?.name}`} onClick={() => pick(m.id)} /></div>) : <p className="hint">Plan fixe. Choisissez jusqu’à trois mouvements : ils se combinent.</p>}
      {shot.moves.length > 0 && <Choice label="Vitesse" value={shot.easing} options={EASINGS} onChange={easing => studio.tune({ easing })} />}
    </Section>
    {groups.map(g => <fieldset key={g} className="tiles moves"><legend>{g}</legend><div>{MOVES.filter(m => m.group === g).map(m => { const on = m.id === 'fixe' ? !shot.moves.length : shot.moves.some(x => x.id === m.id); return <button key={m.id} type="button" className="tile" aria-pressed={on} title={m.hint} onClick={() => pick(m.id)} onPointerEnter={() => setLive(m.id)} onPointerLeave={() => setLive('')} onFocus={() => setLive(m.id)} onBlur={() => setLive('')}><MovePicture id={m.id} live={live === m.id} /><span>{m.name}</span></button>; })}</div></fieldset>)}
  </>;
}

function Optics() {
  const studio = useStudio(), shot = useShot(), src = shot.source.kind;
  return <>
    <Section title="Objectif">
      <Choice label="Focale" value={shot.focal} options={FOCALS.map(f => ({ id: f, name: `${f} mm` }))} onChange={focal => studio.tune({ focal })} />
      <Toggle label="Anamorphique" hint="Flous ovales et reflets étirés du format large." checked={shot.anamorphic} onChange={anamorphic => studio.tune({ anamorphic })} />
    </Section>
    <Section title="Profondeur de champ">
      {src === 'video' ? <p className="hint">Une vidéo n’a pas d’information de distance : le flou d’arrière-plan ne s’applique qu’aux décors et aux photos.</p> : <><Choice label="Ouverture" value={shot.aperture} options={APERTURES.map(a => ({ id: a, name: `f/${a.toLocaleString('fr-FR')}` }))} onChange={aperture => studio.tune({ aperture })} />
      <Slider label="Mise au point" value={shot.focus} min={-1} max={1} show={v => Math.abs(v) < 0.04 ? 'Sur le sujet' : v < 0 ? `Devant, ${Math.round(-v * 100)} %` : `Derrière, ${Math.round(v * 100)} %`} onChange={focus => studio.tune({ focus }, 'focus')} /></>}
    </Section>
    <Section title="Obturateur">
      <Slider label="Angle" value={shot.shutter} min={0} max={360} step={15} show={v => v === 180 ? '180°, cinéma' : v < 90 ? `${v}°, saccadé` : v > 270 ? `${v}°, filé` : `${v}°`} onChange={shutter => studio.tune({ shutter }, 'shutter')} />
      <p className="hint">Règle le flou de mouvement. Il apparaît au rendu final et à l’arrêt sur image.</p>
    </Section>
  </>;
}

/** Everything that changes the picture except the look itself. */
const pictureKey = (s: Shot) => JSON.stringify([s.source, s.time, s.light, s.seed, s.focal, s.relief, s.moves.map(m => m.id)]);
function Looks() {
  const studio = useStudio(), { project } = useApp(), shot = useShot(), r = Math.max(0.8, Math.min(1.6, RATIO[project.format])), w = 108, h = Math.round(w / r), base = pictureKey(shot);
  return <>
    <fieldset className="tiles looks"><legend>Étalonnage</legend><div>{LOOKS.map(l => <button key={l.id} type="button" className="tile" aria-pressed={shot.look.id === l.id} onClick={() => studio.tune(s => ({ look: { id: l.id, amount: s.look.amount || 1 } }))}><Still shot={{ ...shot, look: { id: l.id, amount: 1 }, title: { ...shot.title, text: '' }, scope: false, fx: [], grain: 0 }} id={`l|${l.id}|${base}`} at={shot.duration * 0.35} w={w} h={h} /><span>{l.name}</span></button>)}</div></fieldset>
    <Section title="Dosage"><Slider label="Intensité" value={shot.look.amount} onChange={v => studio.tune(s => ({ look: { ...s.look, amount: v } }), 'look')} /><Slider label="Grain" value={shot.grain} onChange={grain => studio.tune({ grain }, 'grain')} /><Slider label="Halo des lumières" value={shot.glow} onChange={glow => studio.tune({ glow }, 'glow')} /><Slider label="Vignettage" value={shot.vignette} onChange={vignette => studio.tune({ vignette }, 'vignette')} /><Toggle label="Bandes cinéma" hint="Bandes noires au format 2,39:1." checked={shot.scope} onChange={scope => studio.tune({ scope })} /></Section>
    {project.shots.length > 1 && <button type="button" className="button" onClick={() => { studio.edit(p => ({ ...p, shots: p.shots.map(s => ({ ...s, look: shot.look, grain: shot.grain, glow: shot.glow, vignette: shot.vignette, scope: shot.scope })) })); studio.say('Look appliqué à tous les plans.'); }}>Appliquer à tous les plans</button>}
  </>;
}

function Effects() {
  const studio = useStudio(), shot = useShot();
  return <>
    <p className="hint">Jusqu’à quatre effets à la fois.</p>
    <ul className="effects">{EFFECTS.map(e => { const on = shot.fx.find(f => f.id === e.id); return <li key={e.id}><Toggle label={e.name} hint={e.hint} checked={!!on} onChange={() => studio.tune(s => ({ fx: toggle(s.fx, e.id, 0.8, 4) }))} />{on && <Slider label="Force" value={on.amount} min={0.1} max={1.5} onChange={v => studio.tune(s => ({ fx: amount(s.fx, e.id, v) }), 'fx' + e.id)} />}</li>; })}</ul>
  </>;
}

function Sound() {
  const studio = useStudio(), { project } = useApp(), shot = useShot(), m = project.music, music = (patch: Partial<typeof m>, tag = '') => studio.edit(p => ({ ...p, music: { ...p.music, ...patch } }), tag), [name, setName] = useState('');
  useEffect(() => { if (m.asset) void getAsset(m.asset).then(a => setName(a?.name ?? '')); }, [m.asset]);
  return <>
    <Section title="Musique du film">
      <Choice label="Style" hideLabel value={m.id} options={MUSICS} onChange={id => music({ id, bpm: MUSICS.find(x => x.id === id)!.bpm || m.bpm })} />
      <p className="hint">{m.id === 'perso' ? 'Vérifiez que vous avez le droit d’utiliser ce morceau avant de publier.' : m.id === 'aucune' ? 'Seuls les sons des plans seront entendus.' : `${MUSICS.find(x => x.id === m.id)!.hint}. Composée par Linx, libre de droits.`}</p>
      {m.id === 'perso' && <Drop accept="audio/*" label={m.asset ? 'Remplacer le morceau' : 'Ajouter un morceau'} hint={m.asset ? name : 'MP3, WAV ou M4A'} onFile={f => void studio.file(f, 'audio').then(a => music({ asset: a.id }), e => studio.fail(e))} />}
      {m.id !== 'aucune' && <><Slider label="Volume" value={m.gain} onChange={gain => music({ gain }, 'gain')} /><Slider label="Tempo" value={m.bpm} min={50} max={180} step={1} show={v => `${v} battements/min`} onChange={bpm => music({ bpm }, 'bpm')} /></>}
      {m.id !== 'aucune' && project.shots.length > 1 && <button type="button" className="button" onClick={() => { studio.edit(p => ({ ...p, shots: snapToBeat(p.shots, m.bpm) })); studio.say('Chaque coupe tombe maintenant sur un temps de la musique.'); }}>Caler les coupes sur le rythme</button>}
    </Section>
    <Section title="Sons du plan">
      {shot.source.kind === 'video' && <Slider label="Son d’origine" value={shot.sound.original} max={1.5} onChange={original => studio.tune(s => ({ sound: { ...s.sound, original } }), 'original')} />}
      {(shot.source.kind === 'world' || shot.fx.length > 0) && <Slider label="Ambiance" value={shot.sound.ambience} onChange={ambience => studio.tune(s => ({ sound: { ...s.sound, ambience } }), 'ambience')} />}
      <Slider label="Bruitages des mouvements" value={shot.sound.sfx} onChange={sfx => studio.tune(s => ({ sound: { ...s.sound, sfx } }), 'sfx')} />
    </Section>
    <Voice />
  </>;
}

function Voice() {
  const studio = useStudio(), shot = useShot(), rec = useRef<MediaRecorder>(null), [on, setOn] = useState(false), can = !inArtifact && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  useEffect(() => () => rec.current?.stop(), []);
  const attach = async (f: File) => { try { const a = await studio.file(f, 'audio'); studio.tune(s => ({ sound: { ...s.sound, voice: a.id } })); } catch (e) { studio.fail(e); } };
  const record = async () => {
    if (on) { rec.current?.stop(); return; }
    try { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(stream), parts: Blob[] = []; r.ondataavailable = e => parts.push(e.data); r.onstop = () => { for (const t of stream.getTracks()) t.stop(); setOn(false); rec.current = null; if (parts.length) void attach(new File(parts, 'Voix enregistrée', { type: r.mimeType })); }; rec.current = r; r.start(); setOn(true); }
    catch { studio.say('Le micro n’est pas accessible. Autorisez-le dans la barre d’adresse du navigateur, ou importez un fichier.', true); }
  };
  return <Section title="Voix off">
    {shot.sound.voice ? <><Slider label="Volume de la voix" value={shot.sound.voiceGain} max={1.5} onChange={voiceGain => studio.tune(s => ({ sound: { ...s.sound, voiceGain } }), 'voice')} /><button type="button" className="button" onClick={() => studio.tune(s => ({ sound: { ...s.sound, voice: undefined } }))}>Retirer la voix</button></> : <>
      <p className="hint">Elle commence avec ce plan et peut continuer sur les suivants. La musique baisse pendant qu’elle parle.</p>
      {can && <button type="button" className={on ? 'button rec' : 'button'} onClick={() => void record()}>{on ? 'Arrêter l’enregistrement' : 'Enregistrer au micro'}</button>}
      {!on && <Drop accept="audio/*" label="Ajouter un fichier" hint="MP3, WAV ou M4A" onFile={f => void attach(f)} />}</>}
  </Section>;
}

function Title() {
  const studio = useStudio(), shot = useShot(), set = (p: Partial<Shot['title']>, tag = '') => studio.tune(s => ({ title: { ...s.title, ...p } }), tag);
  return <Section title="Texte à l’image">
    <Field label="Texte" rows={3} value={shot.title.text} onChange={text => set({ text }, 'title')} placeholder="Au-delà des cimes" />
    <Choice label="Style" value={shot.title.style} options={[{ id: 'cinema' as const, name: 'Cinéma' }, { id: 'accroche' as const, name: 'Accroche' }, { id: 'discret' as const, name: 'Discret' }]} onChange={style => set({ style })} />
    <Toggle label="Afficher par petits groupes de mots" hint="Comme des sous-titres de reel, répartis sur la durée du plan." checked={shot.title.captions} onChange={captions => set({ captions })} />
  </Section>;
}
