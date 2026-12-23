import { useEffect, useState } from 'react';
import { LIGHTS, SUBJECTS, TIMES, WORLD, WORLDS } from '../core/catalog.ts';
import { RATIO } from '../core/formats.ts';
import { newShot } from '../core/shot.ts';
import { TEMPLATES } from '../core/templates.ts';
import type { Source } from '../core/types.ts';
import { AI, engineOf } from '../engines/index.ts';
import { getAsset } from '../store/db.ts';
import { inArtifact } from '../gl/media.ts';
import { Choice, Drop, Field, Icon, IconButton, Modal, Section, Slider, Still, useBlob } from './bits.tsx';
import { useApp, useShot, useStudio } from './state.ts';

const KINDS = [{ id: 'world' as const, name: 'Texte' }, { id: 'photo' as const, name: 'Photo' }, { id: 'video' as const, name: 'Vidéo' }];

/** What the shot is made of: words, a photo or a video, and which engine draws it. */
export function SourcePanel() {
  const studio = useStudio(), { project, jobs, failed } = useApp(), shot = useShot(), engine = engineOf(project.engine), src = shot.source, [kind, setKind] = useState<Source['kind']>(shot.from?.kind ?? src.kind), job = jobs.find(j => j.shot === shot.id), made = shot.from ?? src;
  const [models, setModels] = useState(false); useEffect(() => setKind(shot.from?.kind ?? shot.source.kind), [shot.id, shot.from?.kind, shot.source.kind]);
  const pick = (k: Source['kind']) => { setKind(k); if (k === 'world' && made.kind !== 'world') studio.tune({ from: undefined, source: { kind: 'world', world: 'montagnes', subject: 'voyageur' }, duration: Math.max(3, Math.min(15, shot.duration)) }); };
  return <>
    <Section title="Créer" aside={<button type="button" className="link" onClick={() => setModels(true)}>Partir d’un modèle</button>}>
      <Choice label="Point de départ" hideLabel value={kind} options={KINDS} onChange={pick} />
      {kind === 'world' && <Words />}{kind === 'photo' && <Photos />}{kind === 'video' && <Clip />}
    </Section>
    <Section title="Moteur">
      <div className="engines" role="radiogroup" aria-label="Moteur">{[{ id: 'studio' as const, name: 'Linx Studio', tag: 'gratuit, illimité, jusqu’en 4K' }, ...AI].map(e => <label key={e.id} className={inArtifact && e.id !== 'studio' ? 'off' : undefined}><input type="radio" name="engine" checked={project.engine === e.id} disabled={inArtifact && e.id !== 'studio'} onChange={() => studio.edit(p => ({ ...p, engine: e.id }))} /><span><b>{e.name}</b><small>{e.tag}</small></span></label>)}</div>
      <p className="hint">{inArtifact ? 'Les moteurs d’IA demandent d’installer Linx : cette page ne peut pas contacter leurs serveurs.' : engine ? engine.about : 'Dessine sept décors en 3D, met vos photos en relief et étalonne vos vidéos, sur votre appareil.'}</p>
      {engine && <AiFields end={engine.end} negative />}
      {engine && kind !== 'video' && (job ? <div className="job"><p role="status">{job.text}</p><progress value={job.progress} max={1} aria-label="Avancement" /><button type="button" className="button" onClick={() => job.stop.abort()}>Annuler</button></div> : <button type="button" className="button strong" onClick={() => void studio.generate()}>{shot.from ? 'Générer à nouveau' : 'Générer ce plan'}</button>)}
      {engine && kind === 'video' && !shot.from && <p className="hint">Les moteurs d’IA partent d’un texte ou d’une photo. Une vidéo importée passe par les réglages de Linx Studio.</p>}
      {failed[shot.id] && <div className="error" role="alert"><p>{failed[shot.id]}</p>{/réglages/.test(failed[shot.id]) && <button type="button" className="button" onClick={() => studio.go('reglages')}>Ouvrir les réglages</button>}</div>}
    </Section>
    {models && <Models onClose={() => setModels(false)} />}
  </>;
}

function Words() {
  const studio = useStudio(), { project } = useApp(), shot = useShot(), [text, setText] = useState(shot.prompt), [reply, setReply] = useState<{ found: string[]; gap: boolean; count: number } | null>(null), src = shot.source, ai = project.engine !== 'studio';
  useEffect(() => { setText(shot.prompt); }, [shot.id, shot.prompt]);
  const read = () => { setReply(studio.read(text)); };
  return <>
    <Field label="Décrivez le plan" rows={4} value={text} onChange={t => { setText(t); if (ai && !t.includes('\n')) studio.tune({ prompt: t }, 'prompt'); }} placeholder="Un voyageur face à la mer de nuages, coucher de soleil, travelling avant" hint="Une ligne par plan. Vous pouvez nommer le décor, la météo, le mouvement, la focale, la durée." />
    <button type="button" className={ai ? 'button' : 'button strong'} disabled={!text.trim()} onClick={read}>{text.trim().includes('\n') ? 'Créer les plans' : ai ? 'Appliquer aux réglages' : 'Créer le plan'}</button>
    {reply && reply.count > 0 && <div className="reply" role="status">{reply.found.length > 0 && <p>Linx a compris : {reply.found.join(', ')}.</p>}{reply.gap && !ai && <><p>{reply.found.length ? 'Le sujet, lui, n’a pas été reconnu.' : 'Rien de reconnu.'} Linx Studio dessine sept décors, pas n’importe quelle scène. Pour ce sujet, utilisez une IA ou une photo.</p>{!inArtifact && <button type="button" className="button" onClick={() => { studio.edit(p => ({ ...p, engine: 'ltx' })); studio.tune({ prompt: text }); }}>Passer à l’IA gratuite</button>}</>}</div>}
    {!ai && src.kind === 'world' && <>
      <fieldset className="tiles worlds"><legend>Décor</legend><div>{WORLDS.map(w => { const demo = newShot({ source: { kind: 'world', world: w.id, subject: w.subjects.includes(src.subject) ? src.subject : 'aucun' }, time: shot.time, light: shot.light, moves: [], grain: 0, seed: 20 }); return <button key={w.id} type="button" className="tile" aria-pressed={src.world === w.id} title={w.hint} onClick={() => studio.tune({ source: { kind: 'world', world: w.id, subject: w.subjects.includes(src.subject) ? src.subject : w.subjects[0] } })}><Still shot={demo} id={`w|${w.id}|${shot.time}|${shot.light}|${demo.source.kind === 'world' && demo.source.subject}`} at={2} w={132} h={88} /><span>{w.name}</span></button>; })}</div></fieldset>
      <Choice label="Sujet" value={src.subject} options={SUBJECTS.filter(s => WORLD.get(src.world)!.subjects.includes(s.id))} onChange={subject => studio.tune({ source: { ...src, subject } })} />
      <Choice label="Moment" value={shot.time} options={TIMES} onChange={time => studio.tune({ time })} />
      <Choice label="Lumière" value={shot.light} options={LIGHTS} onChange={light => studio.tune({ light })} />
      <Variant />
    </>}
  </>;
}

function Variant() {
  const studio = useStudio(), shot = useShot();
  return <div className="variant"><p>Variante {shot.seed}</p><button type="button" className="button" onClick={() => studio.tune({ seed: 1 + Math.floor(Math.random() * 996) })}><Icon name="dice" />Autre variante</button></div>;
}

function AssetPicture({ id, label, onRemove }: { id: string; label: string; onRemove?(): void }) {
  const [a, set] = useState<{ id: string; blob: Blob; name: string }>(), url = useBlob(a?.blob); useEffect(() => { let on = true; void getAsset(id).then(x => { if (on && x) set({ id, blob: x.blob, name: x.name }); }); return () => { on = false; }; }, [id]);
  return <figure className="asset">{url && a && (a.blob.type.startsWith('video') ? <video src={url} muted playsInline preload="metadata" /> : <img src={url} alt="" />)}<figcaption><b>{label}</b><span>{a?.name ?? 'Fichier introuvable'}</span></figcaption>{onRemove && <IconButton icon="close" label={`Retirer : ${label}`} onClick={onRemove} />}</figure>;
}

function Photos() {
  const studio = useStudio(), { project } = useApp(), shot = useShot(), src = shot.from?.kind === 'photo' ? shot.from : shot.source, engine = engineOf(project.engine), photo = src.kind === 'photo' ? src : null, ends = !engine || engine.end;
  return <>
    {photo && <AssetPicture id={photo.asset} label="Image de départ" />}
    <Drop accept="image/*" label={photo ? 'Remplacer la photo' : 'Ajouter une photo'} hint={photo ? undefined : 'JPEG, PNG ou WebP. Elle reste sur votre appareil, sauf si vous choisissez un moteur d’IA en ligne.'} onFile={f => void studio.photo(f, 'asset')} />
    {photo && ends && (photo.end ? <AssetPicture id={photo.end} label="Image de fin" onRemove={() => studio.tune({ source: { kind: 'photo', asset: photo.asset }, from: undefined })} /> : <Drop accept="image/*" label="Ajouter une image de fin" hint="Le plan passe de la première à la seconde." onFile={f => { if (shot.from) studio.tune({ source: photo, from: undefined }); void studio.photo(f, 'end'); }} />)}
    {photo && !engine && <Slider label="Relief" value={shot.relief} max={1.5} onChange={relief => studio.tune({ relief }, 'relief')} />}
    {photo && engine && <Field label="Que se passe-t-il ?" rows={3} value={shot.prompt} onChange={prompt => studio.tune({ prompt }, 'prompt')} placeholder="Le vent soulève ses cheveux, il tourne la tête vers la mer" />}
    {photo && !engine && <Variant />}
  </>;
}

function Clip() {
  const studio = useStudio(), shot = useShot(), src = shot.source, clip = src.kind === 'video' ? src : null, [length, setLength] = useState(0);
  useEffect(() => { let on = true; if (clip) void studio.player?.director.pool.videoInfo(clip.asset).then(i => { if (on) setLength(i.dur); }).catch(() => {}); return () => { on = false; }; }, [clip?.asset, studio]);
  return <>
    {clip && <AssetPicture id={clip.asset} label={shot.from ? 'Clip généré' : 'Vidéo'} />}
    <Drop accept="video/*" label={clip ? 'Remplacer la vidéo' : 'Ajouter une vidéo'} hint={clip ? undefined : 'MP4, MOV ou WebM. Linx l’étalonne, l’anime et l’agrandit jusqu’en 4K.'} onFile={f => void studio.video(f)} />
    {clip && length > 1.2 && <Slider label="Début dans la vidéo" value={clip.offset} max={Math.max(0.1, Math.round((length - 1) * 10) / 10)} step={0.1} show={v => `${v.toLocaleString('fr-FR', { minimumFractionDigits: 1 })} s sur ${length.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}`} onChange={offset => studio.tune({ source: { ...clip, offset } }, 'offset')} />}
  </>;
}

function AiFields({ negative }: { end: boolean; negative: boolean }) {
  const studio = useStudio(), shot = useShot(), { project } = useApp(), engine = engineOf(project.engine)!;
  return <>
    {engine.sound && <><Field label="Dialogue" value={shot.dialogue} onChange={dialogue => studio.tune({ dialogue }, 'dialogue')} placeholder="On y est presque." hint="Le personnage le dit, avec le mouvement des lèvres." /><Field label="Ambiance sonore" value={shot.ambience} onChange={ambience => studio.tune({ ambience }, 'ambience')} placeholder="Vent, pas dans la neige, corbeaux au loin" /></>}
    {negative && <Field label="À éviter" value={shot.negative} onChange={negative => studio.tune({ negative }, 'negative')} placeholder="Texte à l’écran, foule" />}
    {shot.duration > engine.max && <p className="hint">Ce moteur s’arrête à {engine.max} s : le plan sera raccourci.</p>}
    <details><summary>Voir la consigne envoyée</summary><p className="brief" lang="en">{studio.promptOf(shot)}</p><Variant /></details>
  </>;
}

function Models({ onClose }: { onClose(): void }) {
  const studio = useStudio(), [list] = useState(() => TEMPLATES.map(t => ({ t, p: t.make() })));
  return <Modal title="Partir d’un modèle" onClose={onClose} wide><p className="lead">Tout reste modifiable ensuite. Annuler ramène votre projet actuel.</p><ul className="models">{list.map(({ t, p }) => { const r = RATIO[p.format], h = 220; return <li key={t.id}><button type="button" onClick={() => { studio.open(p); onClose(); }}><Still shot={p.shots[0]} id={`m|${t.id}`} at={1.6} w={Math.round(Math.min(280, h * r))} h={Math.round(Math.min(280, h * r) / r)} /><span><b>{t.name}</b><small>{t.hint}</small></span></button></li>; })}<li><button type="button" onClick={() => { studio.blank(); onClose(); }}><span className="still blank" /><span><b>Projet vide</b><small>Un seul plan, à vous de jouer</small></span></button></li></ul></Modal>;
}
