import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import type { Shot } from '../core/types.ts';
import { useApp, useStudio } from './state.ts';

const PATHS = {
  play: 'M6 3.5v13l11-6.5z', pause: 'M5 3.5h3.5v13H5zM11.5 3.5H15v13h-3.5z', undo: 'M7.5 4 3.5 8l4 4M4 8h7.5a4.5 4.5 0 0 1 0 9H8', redo: 'M12.5 4l4 4-4 4M16 8H8.5a4.5 4.5 0 0 0 0 9H12', plus: 'M10 4v12M4 10h12', bin: 'M3.5 5.5h13M8 5.5V3.5h4v2M5.5 5.5l.8 11h7.4l.8-11M8.5 8.5v5M11.5 8.5v5',
  copy: 'M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7', left: 'M12.5 4.5 7 10l5.5 5.5', right: 'M7.5 4.5 13 10l-5.5 5.5', down: 'M10 3.5v9.5M6 9.5l4 4 4-4M4 16.5h12', share: 'M10 12.5V3.5M6.5 6.5 10 3l3.5 3.5M5 9.5H4v7h12v-7h-1', mic: 'M10 3a2.3 2.3 0 0 0-2.3 2.3v4a2.3 2.3 0 0 0 4.6 0v-4A2.3 2.3 0 0 0 10 3zM5 9.5a5 5 0 0 0 10 0M10 14.5V17', stop: 'M5 5h10v10H5z', close: 'M5 5l10 10M15 5 5 15', sound: 'M3.5 8v4H6l4 3.5v-11L6 8zM13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10', mute: 'M3.5 8v4H6l4 3.5v-11L6 8zM13 8l4 4M17 8l-4 4', grid: 'M3.5 3.5h13v13h-13zM7.8 3.5v13M12.2 3.5v13M3.5 7.8h13M3.5 12.2h13', dice: 'M4 4h12v12H4zM7.3 7.3h.01M12.7 7.3h.01M10 10h.01M7.3 12.7h.01M12.7 12.7h.01', check: 'M4 10.5l4 4 8-9',
};
const SOLID = new Set(['play', 'pause', 'stop']);
export function Icon({ name }: { name: keyof typeof PATHS }) { return <svg className={SOLID.has(name) ? 'icon solid' : 'icon'} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d={PATHS[name]} /></svg>; }

export function IconButton({ icon, label, onClick, disabled, pressed }: { icon: keyof typeof PATHS; label: string; onClick(): void; disabled?: boolean; pressed?: boolean }) {
  return <button type="button" className="icon-button" aria-label={label} title={label} onClick={onClick} disabled={disabled} aria-pressed={pressed}><Icon name={icon} /></button>;
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, show }: { label: string; value: number; onChange(v: number): void; min?: number; max?: number; step?: number; show?(v: number): string }) {
  const id = useId(), text = show ? show(value) : `${Math.round(value * 100)} %`;
  return <div className="slider"><label htmlFor={id}>{label}</label><output htmlFor={id}>{text}</output><input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={e => onChange(+e.target.value)} /></div>;
}

export interface Option<T> { id: T; name: string; hint?: string }
/** One choice among a few: radio buttons drawn as a segmented row. */
export function Choice<T extends string | number>({ label, value, options, onChange, hideLabel }: { label: string; value: T; options: readonly Option<T>[]; onChange(v: T): void; hideLabel?: boolean }) {
  const name = useId();
  return <fieldset className="choice"><legend className={hideLabel ? 'unseen' : undefined}>{label}</legend><div>{options.map(o => <label key={o.id} title={o.hint}><input type="radio" name={name} checked={o.id === value} onChange={() => onChange(o.id)} /><span>{o.name}</span></label>)}</div></fieldset>;
}
export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange(v: boolean): void; hint?: string }) {
  const id = useId(); return <div className="toggle"><input id={id} type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} aria-describedby={hint ? id + 'h' : undefined} /><label htmlFor={id}>{label}</label>{hint && <p id={id + 'h'} className="hint">{hint}</p>}</div>;
}
export function Field({ label, value, onChange, rows, placeholder, hint, type = 'text' }: { label: string; value: string; onChange(v: string): void; rows?: number; placeholder?: string; hint?: ReactNode; type?: string }) {
  const id = useId(), p = { id, value, placeholder, 'aria-describedby': hint ? id + 'h' : undefined, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return <div className="field"><label htmlFor={id}>{label}</label>{rows ? <textarea {...p} rows={rows} /> : <input {...p} type={type} autoComplete="off" spellCheck={false} />}{hint && <p id={id + 'h'} className="hint">{hint}</p>}</div>;
}
export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) { return <section className="section"><header><h2>{title}</h2>{aside}</header>{children}</section>; }

export function Modal({ title, onClose, children, wide }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} className={wide ? 'modal wide' : 'modal'} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === ref.current) onClose(); }}><div><header><h2 id={id}>{title}</h2><IconButton icon="close" label="Fermer" onClick={onClose} /></header>{children}</div></dialog>;
}

const cache = new Map<string, ImageData>();
const keep = (k: string, d: ImageData) => { cache.delete(k); cache.set(k, d); if (cache.size > 220) cache.delete(cache.keys().next().value!); };
/** A shot drawn small. `id` must change whenever the picture should. */
export function Still({ shot, id, at, w, h, strip }: { shot: Shot; id: string; at: number; w: number; h: number; /** Repeats the picture like a strip of film. */ strip?: boolean }) {
  const studio = useStudio(), { relief, ready } = useApp(), ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLSpanElement>(null), [seen, setSeen] = useState(false), kind = shot.source.kind, key = `${id}|${w}x${h}|${kind === 'photo' ? relief : 0}`;
  useEffect(() => { const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) setSeen(true); }, { rootMargin: '160px' }); o.observe(box.current!); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (!seen || !ready) return; let stale = false; const draw = (d: ImageData) => { const c = ref.current; if (!c) return; c.width = d.width; c.height = d.height; c.getContext('2d')!.putImageData(d, 0, 0); if (strip) box.current!.style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.86)})`; }; const hit = cache.get(key); if (hit) { draw(hit); return; }
    const go = () => void studio.player?.still(shot, at, w, h, () => stale).then(d => { if (d && !stale) { keep(key, d); draw(d); } }); const t = setTimeout(go, 180); return () => { stale = true; clearTimeout(t); };
  }, [key, seen, ready]); // eslint-disable-line
  return <span ref={box} className={strip ? 'still strip' : 'still'} style={{ aspectRatio: `${w}/${h}` }}><canvas ref={ref} width={2} height={2} aria-hidden="true" /></span>;
}

/** A place to drop a file, or to press to choose one. */
export function Drop({ accept, label, hint, onFile, children }: { accept: string; label: string; hint?: string; onFile(f: File): void; children?: ReactNode }) {
  const id = useId(), [over, setOver] = useState(false), kind = accept.split('/')[0], drop = (e: DragEvent) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files].find(x => x.type.startsWith(kind)) ?? e.dataTransfer.files[0]; if (f) onFile(f); };
  return <div className="drop" data-over={over || undefined} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}><input id={id} type="file" accept={accept} className="unseen" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} /><label htmlFor={id}>{children}<strong>{label}</strong>{hint && <span className="hint">{hint}</span>}</label></div>;
}

export function useMedia(q: string): boolean { const [on, set] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]); return on; }
export function useBlob(b?: Blob): string | undefined { const [u, set] = useState<string>(); useEffect(() => { if (!b) { set(undefined); return; } const x = URL.createObjectURL(b); set(x); return () => URL.revokeObjectURL(x); }, [b]); return u; }
