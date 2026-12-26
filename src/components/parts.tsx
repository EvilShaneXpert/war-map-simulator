// Small pieces used all over the interface.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { C, amount } from '../engine/state.ts';
import { edge } from '../engine/camps.ts';
import { CRAFT, type Craft } from '../engine/craft.ts';
import { flagUrl } from '../engine/flags.ts';

const blade = (a: number) => { const p = (r: number, d: number) => { const t = (a + d) * Math.PI / 180; return (12 + r * Math.cos(t)).toFixed(1) + ' ' + (12 + r * Math.sin(t)).toFixed(1); }; return <path key={a} d={`M${p(3.4, -30)}L${p(9.8, -30)}A9.8 9.8 0 0 1 ${p(9.8, 30)}L${p(3.4, 30)}A3.4 3.4 0 0 0 ${p(3.4, -30)}Z`} />; };
const box = <rect x="2" y="5" width="20" height="14" rx="1" />, cross = <path d="M2.500 5.500l19 13M21.500 5.500l-19 13" />, tracks = <ellipse cx="12" cy="12" rx="6.200" ry="3.500" />;
const ICONS: Record<string, ReactNode> = {
  raid: <path d="M12 2.500c1 0 1.500 1.200 1.500 3v4.200l7.500 5v2.200L13.500 14.600v4l2.300 1.700v1.500L12 20.700l-3.800 1.100v-1.500l2.300-1.700v-4L3 16.900v-2.200l7.500-5V5.500c0-1.800.500-3 1.500-3z" fill="currentColor" stroke="none" />, sail: <path d="M2.500 14.500h19l-2.800 5.500H5.300zM7 14.500v-4h6.500v4M10.200 10.500v-6M16.500 14.500v-2.500H20" />,
  infantry: <>{box}{cross}</>, armour: <>{box}{tracks}</>, mechanised: <>{box}{cross}{tracks}</>, artillery: <>{box}<circle cx="12" cy="12" r="2.200" fill="currentColor" /></>, men: <><circle cx="12" cy="7.500" r="3.500" /><path d="M5 20.500c.300-5 2.800-7 7-7s6.700 2 7 7z" /></>, more: <><circle cx="9" cy="8" r="3.200" /><path d="M3 19.500c.300-4.300 2.500-6 6-6s5.700 1.700 6 6zM15.500 5.200a3.200 3.200 0 0 1 0 5.600M17.500 14c2.200.800 3.300 2.600 3.500 5.500" /></>,
  select: <path d="M5 3l6.4 16.5 2.2-6.9 6.9-2.200z" />, war: <path d="M4 4l11 11M20 4L9 15M13 17l4-4M7 13l4 4M17 17l3 3M7 17l-3 3" />, ally: <><circle cx="9" cy="12" r="5.5" /><circle cx="15" cy="12" r="5.5" /></>, attack: <><path d="M3 20c.6-7 5.6-11 13-11" /><path d="M12 3.500l6.5 5.5-5.5 6.5" /></>,
  line: <><path d="M2.5 16c3.5-3.5 6 .5 9.5-2.500s5-1.5 9.5-6" /><path d="M6 21l-.6-3.200M12 19.500l-.6-3.200M18 16l-.8-3.2" /></>, give: <path d="M4 8h15l-3.5-3.500M20 16H5l3.5 3.5" />, riot: <path d="M12 3c.6 4.2 6 5.6 6 11.200A6 6 0 0 1 6 14.200c0-2.7 1.6-4.2 2.7-5.7.4 1.5 1 2.2 1.9 2.7 0-3 .3-5.7 1.4-8.200z" />, found: <path d="M5 21V4h10l-2 3.5 2 3.500H5M18 14v6M15 17h6" />,
  nuke: <g fill="currentColor" stroke="none"><circle cx="12" cy="12" r="2.1" />{[90, 210, 330].map(blade)}</g>, undo: <path d="M8.5 4.500L4 9l4.5 4.500M4 9h10a5.5 5.5 0 0 1 0 11H8" />, play: <path d="M7 4.500v15l12.5-7.500z" fill="currentColor" />, pause: <path d="M8 5v14M16 5v14" strokeWidth="4" />,
  time: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>, clean: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />, menu: <path d="M4 7h16M4 12h16M4 17h16" />, close: <path d="M6 6l12 12M18 6L6 18" />, right: <path d="M9 5l7 7-7 7" />, left: <path d="M15 5l-7 7 7 7" />,
  political: <><path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z" /><path d="M9 4v14M15 6v14" /></>, unrest: <path d="M12 4l9 16H3zM12 10v4M12 17v.2" />, terrain: <path d="M2.5 19l6-11 4 7 2.5-4 6.5 8z" />
};
export const Icon = ({ n }: { n: string }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{ICONS[n]}</svg>;
export const Star = () => <svg className="star" viewBox="0 0 24 24" aria-label="Great power"><path d="M12 1.500l3 7.3 7.8.6-6 5 1.9 7.600L12 17.9 5.3 22l1.9-7.6-6-5 7.8-.6z" /></svg>;
/** An aircraft or a ship from above, as it looks on the map. */
export const Shape = ({ n }: { n: string }) => { const { body, parts } = CRAFT[n as Craft], plane = /fight|attack|bomb|prop|heavy|cargo/.test(n), draw = (L: number[][]) => L.map((p, i) => <polygon key={i} points={p.join()} />); return <svg className={plane ? 'shape' : 'shape ship'} viewBox={plane ? '-52 -52 104 104' : '-52 -17 104 34'} aria-hidden="true"><g transform={plane ? 'rotate(-90)' : undefined}><g>{draw(body)}</g><g className="top">{draw(parts)}</g></g></svg>; };
/** The war colour of a country for bars and frames on the page. */
export const worn = (c: number) => ({ '--c': `rgb(${edge(c)})` } as CSSProperties);
export const Flag = ({ c, flag, w = 28 }: { c?: number; flag?: string; w?: number }) => <img className="flag" src={flagUrl(flag ?? C[c!].flag)} width={w} height={w * .75} alt="" />;
export const Switch = ({ on, set, id, children }: { on: boolean; set: (v: boolean) => void; id: string; children: ReactNode }) => <label className="switch"><input type="checkbox" role="switch" id={id} checked={on} onChange={e => set(e.target.checked)} /><span>{children}</span></label>;
export const Choice = <T extends string>({ value, options, set, label }: { value: T; options: [T, ReactNode, string?][]; set: (v: T) => void; label: string }) => <div className="seg" role="group" aria-label={label}>{options.map(([k, text, title]) => <button key={k} aria-pressed={k === value} title={title} aria-label={title} onClick={() => set(k)}>{text}</button>)}</div>;
export const Meter = ({ label, value, tone = 'plain', text }: { label: string; value: number; tone?: 'good' | 'bad' | 'plain'; text?: string }) => <div className={'meter ' + tone}><span>{label}</span><b>{text ?? Math.round(value) + '%'}</b><i><u style={{ width: Math.max(0, Math.min(100, value)) + '%' }} /></i></div>;

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Type a few letters to pick a country. */
export function Find({ label, ok = () => true, pick, id }: { label: string; ok?: (c: number) => boolean; pick: (c: number) => void; id: string }) {
  const [q, type] = useState(''), t = plain(q.trim()), L = t ? C.filter(c => c.alive && ok(c.i) && plain(c.name).includes(t)).sort((a, b) => +plain(b.name).startsWith(t) - +plain(a.name).startsWith(t) || b.pop - a.pop).slice(0, 7) : [], go = (c: number) => { type(''); pick(c); };
  return <div className="find"><input id={id} type="search" autoComplete="off" placeholder={label} aria-label={label} value={q} onChange={e => type(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && L[0]) go(L[0].i); }} />{t && <ul>{L.length ? L.map(c => <li key={c.i}><button onClick={() => go(c.i)}><Flag c={c.i} w={24} />{c.name}</button></li>) : <li>No country found</li>}</ul>}</div>;
}
/** A number that is applied a moment after typing stops, or on Enter. It also understands "500k" and "2 million". */
export function NumberField({ id, value, unit, save }: { id: string; value: number; unit?: number; save: (v: number) => void }) {
  const [draft, type] = useState<string | null>(null), shown = value >= 100 || Number.isInteger(value) ? Math.round(value) : +value.toFixed(value < 1 ? 3 : 1), put = () => { const v = amount(draft ?? '', unit); if (draft !== null && v >= 0 && v !== shown) save(v); };
  useEffect(() => { if (draft === null) return; const t = setTimeout(put, 900); return () => clearTimeout(t); }, [draft]);
  return <input id={id} type="text" inputMode="text" autoComplete="off" value={draft ?? shown.toLocaleString('en-US')} onFocus={e => e.target.select()} onChange={e => type(e.target.value)} onBlur={() => { put(); type(null); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}
/** A window in front of the map. */
export function Window({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const was = document.activeElement as HTMLElement | null; document.querySelector<HTMLElement>('.window')?.focus(); return () => was?.focus?.(); }, []);
  return <div className="shade" onPointerDown={e => { if (e.target === e.currentTarget) close(); }}><section className={'window panel' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={e => { if (e.key !== 'Tab') return; const L = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input,select')], a = L[0], b = L[L.length - 1]; if (e.shiftKey ? document.activeElement === a : document.activeElement === b) { e.preventDefault(); (e.shiftKey ? b : a)?.focus(); } }}><header><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><Icon n="close" /></button></header>{children}</section></div>;
}
