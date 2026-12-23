import { useEffect, useState } from 'react';
import { bitrateFor, sizeOf } from '../core/formats.ts';
import { clock, layout, seconds } from '../core/timeline.ts';
import type { Creation, Fps, Quality } from '../core/types.ts';
import { canExport } from '../export/encode.ts';
import { inArtifact } from '../gl/media.ts';
import { engineOf } from '../engines/index.ts';
import { Choice, Field, Icon, IconButton, Modal, Section, Toggle, useBlob, useMedia } from './bits.tsx';
import { canShare, download, fileName, share, size } from './files.ts';
import { SourcePanel } from './SourcePanel.tsx';
import { QUALITIES, RATES, Stage } from './Stage.tsx';
import { useApp, useStudio, type View } from './state.ts';
import { TABS, TunePanel } from './TunePanel.tsx';

const VIEWS: { id: View; name: string }[] = [{ id: 'studio', name: 'Studio' }, { id: 'bibliotheque', name: 'Bibliothèque' }, { id: 'reglages', name: 'Réglages' }];

/** The dot of the i is the eye. */
const Wordmark = () => <a href="#studio" className="wordmark" aria-label="Linx, retour au studio"><span aria-hidden="true">L<i>ı<svg viewBox="0 0 54 36"><path d="M0 18C10 3 25-1 54 5 49 26 36 36 22 34 12 32 5 27 0 18Z" /><path className="slit" d="M29 1c5 9 5 23 0 33-5-10-5-24 0-33Z" /></svg></i>nx</span></a>;

export function App() {
  const studio = useStudio(), app = useApp(), wide = useMedia('(min-width: 1180px)'), { view, notice, render, jobs, project } = app, tabs = wide ? TABS : [{ id: 'source' as const, name: 'Source' }, ...TABS], tab = wide && app.tab === 'source' ? 'camera' : app.tab;
  useEffect(() => { if (!notice) return; const t = setTimeout(() => studio.set({ notice: null }), notice.bad ? 12000 : 5000); return () => clearTimeout(t); }, [notice, studio]);
  useEffect(() => { const pct = render?.step === 'run' ? `${Math.floor((render.progress.done / render.progress.total) * 100)} %, ` : ''; document.title = `${pct}Linx`; }, [render]);
  useEffect(() => { document.getElementById('tab-' + tab)?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [tab]);
  const working = render?.step === 'run' || jobs.length > 0;
  useEffect(() => { if (!working) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [working]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, typing = el.matches('textarea, select, input:not([type=range]):not([type=checkbox]):not([type=radio])'); if (document.querySelector('dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? studio.redo() : studio.undo(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); studio.redo(); }
      else if (e.code === 'Space' && !typing && studio.s.view === 'studio' && !el.matches('button, a, summary, input')) { e.preventDefault(); studio.s.playing ? studio.player?.pause() : studio.player?.play(); }
    }; addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [studio]);
  return <div className="app">
    <header className="bar"><Wordmark /><nav aria-label="Écrans">{VIEWS.map(v => <a key={v.id} href={'#' + v.id} aria-current={view === v.id ? 'page' : undefined}>{v.name}</a>)}</nav>
      <div className="project"><input aria-label="Nom du film" value={project.name} maxLength={80} onChange={e => studio.edit(p => ({ ...p, name: e.target.value }), 'name')} /></div>
      <div className="actions"><IconButton icon="undo" label="Annuler" disabled={!app.past} onClick={() => studio.undo()} /><IconButton icon="redo" label="Rétablir" disabled={!app.future} onClick={() => studio.redo()} /><button type="button" className="button strong" disabled={render?.step === 'run'} onClick={() => studio.set({ render: { step: 'setup' } })}>Exporter</button></div></header>
    <main className="studio" hidden={view !== 'studio'}><h1 className="unseen">Studio</h1>
      {wide && <aside className="panel" aria-label="Source du plan"><SourcePanel /></aside>}
      <Stage />
      <aside className="panel tune" aria-label="Réglages du plan"><div className="tabs" role="tablist" aria-label="Réglages du plan" onKeyDown={e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; const i = (tabs.findIndex(t => t.id === tab) + d + tabs.length) % tabs.length; studio.set({ tab: tabs[i].id }); document.getElementById('tab-' + tabs[i].id)?.focus(); }}>{tabs.map(t => <button key={t.id} id={'tab-' + t.id} type="button" role="tab" aria-selected={tab === t.id} aria-controls="tune" tabIndex={tab === t.id ? 0 : -1} onClick={() => studio.set({ tab: t.id })}>{t.name}</button>)}</div>
        <div id="tune" role="tabpanel" aria-labelledby={'tab-' + tab} className="body">{tab === 'source' ? <SourcePanel /> : <TunePanel tab={tab} />}</div></aside>
    </main>
    {view === 'bibliotheque' && <Library />}{view === 'reglages' && <Settings />}
    {render?.step === 'setup' && <ExportSetup />}{render?.step === 'done' && <Finished creation={render.creation} codec={`${render.film.codec}${render.film.sound === 'aucun' ? ', sans le son' : ''}`} onClose={() => studio.set({ render: null })} />}
    <div className="notices" role="status" aria-live="polite">{notice && <p key={notice.key} className={notice.bad ? 'bad' : undefined}>{notice.text}<IconButton icon="close" label="Fermer le message" onClick={() => studio.set({ notice: null })} /></p>}</div>
  </div>;
}

function ExportSetup() {
  const studio = useStudio(), { project } = useApp(), [fine, setFine] = useState(false), s = sizeOf(project.format, project.quality), { total } = layout(project.shots), pending = engineOf(project.engine) && project.shots.filter(x => x.source.kind !== 'video').length;
  return <Modal title="Exporter le film" onClose={() => studio.set({ render: null })}>
    <Field label="Nom" value={project.name} onChange={name => studio.edit(p => ({ ...p, name }), 'name')} />
    <Choice label="Qualité" value={project.quality} options={QUALITIES.map(q => ({ id: q, name: q }))} onChange={quality => studio.edit(p => ({ ...p, quality: quality as Quality }))} />
    <Choice label="Images par seconde" value={project.fps} options={RATES.map(q => ({ id: q, name: String(q) }))} onChange={fps => studio.edit(p => ({ ...p, fps: fps as Fps }))} />
    <Toggle label="Rendu fin" hint="Flou de mouvement et relief plus précis. Environ quatre fois plus long." checked={fine} onChange={setFine} />
    <p className="lead">MP4 de {s.width} × {s.height}, {seconds(total)}, environ {size((bitrateFor(s.width, s.height, project.fps) + 192e3) * total / 8)}. Le calcul se fait sur votre appareil : gardez cet onglet ouvert.</p>
    {!!pending && <p className="hint">{pending === 1 ? 'Un plan n’a pas été généré' : `${pending} plans n’ont pas été générés`} par l’IA : Linx Studio {pending === 1 ? 'le' : 'les'} dessinera.</p>}
    {!canExport() && <p className="error" role="alert">Ce navigateur ne sait pas encoder de vidéo. Ouvrez Linx dans une version récente de Chrome, Edge, Safari ou Firefox.</p>}
    <button type="button" className="button strong large" disabled={!canExport()} onClick={() => void studio.export(fine)}>Lancer le rendu</button>
  </Modal>;
}

function Finished({ creation: c, codec, onClose }: { creation: Creation; codec?: string; onClose(): void }) {
  const studio = useStudio(), url = useBlob(c.blob), file = fileName(c.name), [sure, setSure] = useState(false), save = () => void download(c.blob, file).catch(e => studio.fail(e));
  return <Modal title={c.name || 'Sans titre'} onClose={onClose} wide><div className="finished">{url && <video src={url} controls playsInline style={{ aspectRatio: `${c.width}/${c.height}` }} />}<div>
    <p className="lead">{c.width} × {c.height}, {seconds(c.duration)}, {size(c.blob.size)}{codec ? `, ${codec}` : ''}.</p>{c.engine !== 'studio' && <p className="hint">Clip brut de {engineOf(c.engine)?.name}. Placez-le dans le film pour l’étalonner et l’exporter jusqu’en 4K.</p>}{c.prompt && <p className="quote">{c.prompt}</p>}
    <button type="button" className="button strong large" onClick={save}><Icon name="down" />Télécharger le MP4</button>
    {!inArtifact && canShare(c.blob, file) && <button type="button" className="button" onClick={() => void share(c.blob, file)}><Icon name="share" />Partager</button>}
    <button type="button" className="button" onClick={() => { void studio.reuse(c); onClose(); }}><Icon name="plus" />Ajouter au film en cours</button>
    {c.project && <button type="button" className="button" onClick={() => { studio.open(c.project!); onClose(); }}><Icon name="undo" />Rouvrir le projet</button>}
    {!codec && (sure ? <div className="sure"><p>Supprimer définitivement ce film ?</p><button type="button" className="button rec" onClick={() => { void studio.forget(c.id); onClose(); }}>Supprimer</button><button type="button" className="button" onClick={() => setSure(false)}>Garder</button></div> : <button type="button" className="button" onClick={() => setSure(true)}><Icon name="bin" />Supprimer</button>)}
  </div></div></Modal>;
}

function Card({ c, onOpen }: { c: Creation; onOpen(): void }) { const url = useBlob(c.thumb.size ? c.thumb : undefined); return <li><button type="button" onClick={onOpen}><span className="poster">{url && <img src={url} alt="" />}<small>{clock(c.duration)}</small></span><b>{c.name || 'Sans titre'}</b><span className="hint">{c.engine === 'studio' ? 'Linx Studio' : engineOf(c.engine)?.name}, {Math.min(c.width, c.height) >= 1600 ? '4K' : `${Math.min(c.width, c.height)}p`}</span></button></li>; }
function Library() {
  const { creations } = useApp(), [open, setOpen] = useState<Creation | null>(null);
  return <main className="page"><h1>Bibliothèque</h1>{creations.length ? <><p className="lead">Vos films et vos clips sont gardés dans ce navigateur, sur cet appareil. Téléchargez ceux qui comptent.</p><ul className="library">{creations.map(c => <Card key={c.id} c={c} onOpen={() => setOpen(c)} />)}</ul></> : <div className="empty"><p>Rien ici pour l’instant. Les films que vous exportez et les clips générés par IA arrivent dans cette page.</p><a href="#studio" className="button strong">Ouvrir le studio</a></div>}{open && <Finished creation={open} onClose={() => setOpen(null)} />}</main>;
}

const out = { target: '_blank', rel: 'noreferrer' };
function Settings() {
  const studio = useStudio(), { settings: s } = useApp();
  if (inArtifact) return <main className="page narrow"><h1>Réglages</h1><p className="lead">Dans cette version en ligne, Linx Studio fonctionne sans aucun réglage. Les moteurs d’IA demandent d’installer Linx sur votre ordinateur : le guide est dans le dossier « linx » du projet.</p></main>;
  return <main className="page narrow"><h1>Réglages</h1><p className="lead">Linx Studio marche sans compte ni clé. Ces réglages ne servent qu’aux moteurs d’IA. Les clés restent dans ce navigateur et ne partent que vers le service qu’elles ouvrent.</p>
    <Section title="IA gratuite, LTX"><p>Sans compte, Hugging Face offre 2 minutes de calcul par jour : souvent un seul clip. Avec un compte gratuit et son jeton, 5 minutes.</p><Field label="Jeton Hugging Face (facultatif)" type="password" value={s.hfToken} onChange={hfToken => studio.settings({ hfToken })} placeholder="hf_…" hint={<>Créez un jeton de lecture sur <a href="https://huggingface.co/settings/tokens" {...out}>huggingface.co/settings/tokens</a>.</>} /></Section>
    <Section title="Votre carte graphique, ComfyUI"><p>Aucune limite : tout se calcule chez vous avec Wan 2.2.</p><Field label="Adresse de ComfyUI" type="url" value={s.comfyUrl} onChange={comfyUrl => studio.settings({ comfyUrl })} hint={<>Lancez ComfyUI avec <code>--enable-cors-header</code> pour que Linx puisse lui parler.</>} /></Section>
    <Section title="Google Gemini Omni"><p>Le successeur de Veo 3. Google facture chaque clip sur votre compte.</p><Field label="Clé Gemini" type="password" value={s.geminiKey} onChange={geminiKey => studio.settings({ geminiKey })} hint={<>Créez une clé sur <a href="https://aistudio.google.com/apikey" {...out}>aistudio.google.com/apikey</a>. N’utilisez pas la vôtre sur un ordinateur partagé.</>} /></Section></main>;
}
