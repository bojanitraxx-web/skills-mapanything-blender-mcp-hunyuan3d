import { useEffect, useRef, useState } from 'react';
import { TRANSITIONS } from '../core/catalog.ts';
import { FORMATS, RATIO, sizeOf } from '../core/formats.ts';
import { clock, layout, seconds } from '../core/timeline.ts';
import type { Fps, Quality, Shot } from '../core/types.ts';
import { Icon, IconButton, Still } from './bits.tsx';
import { Player } from './player.ts';
import { useApp, useStudio } from './state.ts';

export const QUALITIES: Quality[] = ['720p', '1080p', '4K'];
export const RATES: Fps[] = [24, 30, 60];

export function Stage() {
  const studio = useStudio(), app = useApp(), { project, ready, playing, render, busy } = app, canvas = useRef<HTMLCanvasElement>(null), [broken, setBroken] = useState(''), [guides, setGuides] = useState(false), [muted, setMuted] = useState(false);
  useEffect(() => {
    let p: Player; try { p = new Player(canvas.current!, { time: t => studio.tick(t), playing: on => studio.set({ playing: on }), error: m => studio.say(m, true), status: b => studio.set({ busy: b }), relief: () => studio.set({ relief: studio.s.relief + 1 }) }); } catch (e) { setBroken(e instanceof Error ? e.message : String(e)); return; }
    studio.player = p; return () => { p.destroy(); if (studio.player === p) studio.player = undefined; };
  }, [studio]);
  // The title font must be there before the first picture.
  useEffect(() => { if (!ready) return; let on = true; const go = () => { if (on && studio.player) { studio.player.set(studio.s.project); studio.select(studio.s.sel); } }; void Promise.race([document.fonts.load('700 40px "Archivo Variable"', 'Été').catch(() => {}), new Promise(r => setTimeout(r, 1500))]).then(go); return () => { on = false; }; }, [ready, studio]);
  useEffect(() => { if (ready) studio.player?.set(project); }, [project, ready, studio]);
  useEffect(() => { if (studio.player) studio.player.muted = muted; }, [muted, studio]);
  const run = render?.step === 'run' ? render : null, pct = run ? Math.floor((run.progress.done / run.progress.total) * 100) : 0, reel = RATIO[project.format] < 0.7;
  return <section className="stage" aria-label="Aperçu">
    <Slate playing={playing || !!run} />
    <div className="screen"><div className="frame" style={{ '--ratio': RATIO[project.format] } as React.CSSProperties}>
      <canvas ref={canvas} aria-label={`Aperçu du film, plan ${app.sel + 1} sur ${project.shots.length}`} role="img" onClick={() => playing ? studio.player?.pause() : studio.player?.play()} />
      {guides && <div className={reel ? 'guides reel' : 'guides'} aria-hidden="true">{reel && <><i className="top" /><i className="side" /><i className="bottom" /></>}</div>}
      {broken && <p className="broken" role="alert">{broken}</p>}
    </div>
    {busy && !run && <div className="busy" role="status"><p>{busy.text}</p>{busy.progress !== undefined && <progress value={busy.progress} max={1} aria-label="Avancement" />}</div>}</div>
    {run ? <div className="transport running"><progress value={run.progress.done} max={run.progress.total} aria-label="Avancement du rendu" /><p role="status"><b>{pct} %</b> <span>{run.stop.signal.aborted ? 'Arrêt après l’image en cours' : run.progress.left === undefined ? 'Préparation du film' : `encore ${left(run.progress.left)}`}</span></p><button type="button" className="button" disabled={run.stop.signal.aborted} onClick={() => { run.stop.abort(); studio.set({ render: { ...run } }); }}>Annuler le rendu</button>{(run.progress.left ?? 0) > 1200 && project.quality !== '720p' && <p className="slow">Ce rendu sera long : la carte graphique de cet appareil est lente ou désactivée. En 720p, il ira bien plus vite.</p>}</div>
      : <div className="transport"><button type="button" className="play" disabled={!!broken || !ready} aria-label={playing ? 'Pause' : 'Lire'} title="Barre d’espace" onClick={() => playing ? studio.player?.pause() : studio.player?.play()}><Icon name={playing ? 'pause' : 'play'} /></button><Scrub /><IconButton icon={muted ? 'mute' : 'sound'} label={muted ? 'Remettre le son' : 'Couper le son'} pressed={muted} onClick={() => setMuted(!muted)} /><IconButton icon="grid" label="Repères de cadrage" pressed={guides} onClick={() => setGuides(!guides)} /></div>}
    <Reel />
  </section>;
}
const left = (s: number) => s < 60 ? `${Math.max(1, Math.round(s))} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h`;

/** A film slate: the shot on it, and the settings that shape the film. Its stick claps when the film rolls. */
function Slate({ playing }: { playing: boolean }) {
  const studio = useStudio(), { project, sel } = useApp(), shot = project.shots[sel], s = sizeOf(project.format, project.quality), step = (d: number) => studio.tune(x => ({ duration: Math.min(15, Math.max(1, Math.round((x.duration + d) * 2) / 2)) }), 'duration');
  return <div className="slate"><div className="clap" data-closed={playing || undefined} aria-hidden="true" /><div className="cells">
    <div><span>Plan</span><b>{sel + 1} sur {project.shots.length}</b></div>
    <div role="group" aria-label="Durée du plan"><span>Durée</span><b className="stepper"><button type="button" aria-label="Raccourcir d’une demi-seconde" disabled={shot.duration <= 1} onClick={() => step(-0.5)}>−</button><output>{seconds(shot.duration)}</output><button type="button" aria-label="Allonger d’une demi-seconde" disabled={shot.duration >= 15} onClick={() => step(0.5)}>+</button></b></div>
    <label><span>Format</span><select value={project.format} onChange={e => studio.edit(p => ({ ...p, format: e.target.value as typeof p.format }))}>{FORMATS.map(f => <option key={f.id} value={f.id}>{f.name}, {f.use}</option>)}</select><b aria-hidden="true">{project.format}</b></label>
    <label><span>Qualité</span><select value={project.quality} onChange={e => studio.edit(p => ({ ...p, quality: e.target.value as Quality }))}>{QUALITIES.map(q => <option key={q} value={q}>{q}</option>)}</select><b aria-hidden="true">{project.quality}</b></label>
    <label><span>Images/s</span><select value={project.fps} onChange={e => studio.edit(p => ({ ...p, fps: +e.target.value as Fps }))}>{RATES.map(q => <option key={q} value={q}>{q}</option>)}</select><b aria-hidden="true">{project.fps}</b></label>
    <div className="size"><span>Taille</span><b>{s.width} × {s.height}</b></div>
  </div></div>;
}

function Scrub() {
  const studio = useStudio(), { project } = useApp(), total = layout(project.shots).total, ref = useRef<HTMLInputElement>(null), out = useRef<HTMLOutputElement>(null);
  useEffect(() => { const show = (t: number) => { const i = ref.current; if (!i) return; i.value = String(t); i.style.setProperty('--at', `${(t / total) * 100}%`); i.setAttribute('aria-valuetext', `${clock(t)} sur ${clock(total)}`); if (out.current) out.current.textContent = `${clock(t)} / ${clock(total)}`; }; show(studio.player?.t ?? 0); return studio.onTime(show); }, [studio, total]);
  return <><input ref={ref} className="scrub" type="range" min={0} max={total} step={1 / project.fps} defaultValue={0} aria-label="Position dans le film" onChange={e => { studio.player?.seek(+e.target.value); const { slots } = layout(project.shots); let i = slots.length - 1; while (i > 0 && +e.target.value < slots[i].start + slots[i].join / 2) i--; if (i !== studio.s.sel) studio.set({ sel: i }); }} /><output ref={out} className="time">0:00</output></>;
}

const look = (s: Shot) => JSON.stringify([s.source, s.time, s.light, s.seed, s.focal, s.relief, s.moves, s.look, s.fx, s.title, s.scope]);
function Reel() {
  const studio = useStudio(), { project, sel, jobs, failed, relief } = useApp(), list = useRef<HTMLOListElement>(null), head = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<number | null>(null), r = RATIO[project.format];
  useEffect(() => { const show = (t: number) => { const { slots } = layout(studio.s.project.shots); let i = slots.length - 1; while (i > 0 && t < slots[i].start + slots[i].join / 2) i--; const el = list.current?.children[i] as HTMLElement | undefined, s = slots[i]; if (el && head.current) head.current.style.transform = `translateX(${el.offsetLeft + el.offsetWidth * Math.min(1, Math.max(0, (t - s.start) / s.shot.duration))}px)`; }; show(studio.player?.t ?? 0); const off = studio.onTime(show), o = new ResizeObserver(() => show(studio.player?.t ?? 0)); o.observe(list.current!); return () => { off(); o.disconnect(); }; }, [studio, project.shots, relief]);
  useEffect(() => { const el = list.current?.children[sel] as HTMLElement | undefined, box = list.current?.parentElement; if (el && box && (el.offsetLeft < box.scrollLeft || el.offsetLeft + el.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollTo({ left: el.offsetLeft - 16, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [sel]);
  return <div className="reel"><div className="track"><ol ref={list} aria-label="Plans du film">{project.shots.map((s, i) => { const job = jobs.find(j => j.shot === s.id); return <li key={s.id} style={{ flexGrow: s.duration }} data-on={i === sel || undefined} data-drag={drag === i || undefined} draggable onDragStart={e => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }} onDragEnd={() => setDrag(null)} onDragOver={e => { if (drag !== null) e.preventDefault(); }} onDrop={e => { e.preventDefault(); if (drag !== null) studio.move(drag, i); setDrag(null); }}>
      <button type="button" className="shot" aria-current={i === sel || undefined} aria-label={`Plan ${i + 1}, ${seconds(s.duration)}`} onClick={() => studio.select(i)}><Still shot={s} id={`s|${look(s)}`} at={Math.min(1.6, s.duration * 0.35)} w={Math.round(144 * r)} h={144} strip /><span><b>{i + 1}</b> {seconds(s.duration)}</span>{job && <em>{job.text}</em>}{!job && failed[s.id] && <em className="bad">Échec</em>}</button>
      {i > 0 && <label className="join" title="Raccord avec le plan précédent"><span className="unseen">Raccord entre le plan {i} et le plan {i + 1}</span><select value={s.transition} onChange={e => studio.tune({ transition: e.target.value }, '', s.id)}>{TRANSITIONS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
    </li>; })}</ol><div ref={head} className="head" aria-hidden="true" /></div>
    <div className="tools"><button type="button" className="button" onClick={() => studio.add()}><Icon name="plus" />Ajouter un plan</button><span /><IconButton icon="left" label="Avancer le plan dans le film" disabled={sel === 0} onClick={() => studio.move(sel, sel - 1)} /><IconButton icon="right" label="Reculer le plan dans le film" disabled={sel === project.shots.length - 1} onClick={() => studio.move(sel, sel + 1)} /><IconButton icon="copy" label="Dupliquer le plan" onClick={() => studio.duplicate()} /><IconButton icon="bin" label="Supprimer le plan" disabled={project.shots.length < 2} onClick={() => studio.remove()} /></div></div>;
}
