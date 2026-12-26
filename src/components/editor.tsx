// The nation editor: name, leader, ideology, colour, flag, capital and every number. Also used to design a new nation.
import { useState, type ReactNode } from 'react';
import { cellProv, cities, cityNow, provName } from '../engine/geo.ts';
import type { Ideology } from '../data/nations.ts';
import { C, G, ctrl } from '../engine/state.ts';
import { invite } from '../engine/TreatySystem.ts';
import { dress, fresh, moveCapital, setDivisions, setStat, type Stat } from '../engine/SimulationEngine.ts';
import { ARM, ART, INF, MEC, divisions } from '../engine/war.ts';
import { KINDS, PLANES, gain, kindName } from '../engine/forces.ts';
import { found, restore, type Founding } from '../engine/politics.ts';
import * as map from '../engine/MapRenderer.ts';
import { change, choose, full, remember, bump, say, set, setTool, short, ui } from '../store.ts';
import { Choice, Flag, Icon, NumberField, Shape, Window } from './parts.tsx';
import { hasCoast, shapeOf } from './forces.tsx';

export const IDEOLOGY: Record<Ideology, string> = { democracy: 'Democracy', monarchy: 'Monarchy', autocracy: 'Autocracy', communism: 'Communism', fascism: 'Fascism', theocracy: 'Theocracy' };
const NUMBERS: [Stat, string, number?][] = [['act', 'Active troops'], ['pool', 'Trained reserves'], ['air', 'Combat aircraft'], ['ships', 'Warships'], ['nukes', 'Nuclear warheads'], ['pop', 'Population (millions)', 1e6], ['gdp', 'Economy (billion $)', 1e9], ['ind', 'Industry (billion $)', 1e9], ['bud', 'Military budget (billion $)', 1e9]], LEVELS: [Stat, string][] = [['tech', 'Technology'], ['stab', 'Stability'], ['exh', 'War exhaustion']];

// ================================================================ flags
const LAYOUT: Record<string, (a: string, b: string, c: string) => string> = {
  'Three stripes': (a, b, c) => `h:${a},${b},${c}`, 'Upright stripes': (a, b, c) => `v:${a},${b},${c}`, 'Two stripes': (a, b) => `h:${a},${b}`, 'Broad band': (a, b, c) => `h:${a},${b}*2,${c}`, 'Triangle': (a, b, c) => `h:${a},${b};t:${c},.42`, 'Nordic cross': (a, b, c) => `f:${a};k:${b},.28,.38;k:${c},.13,.38`,
  'Cross': (a, b) => `f:${a};k:${b},.24`, 'Saltire': (a, b) => `f:${a};x:${b},.2`, 'Diagonal': (a, b, c) => `f:${a};d:${b},0 1,1 0,1 1;d:${c},0 1,0 .82,.86 0,1 0,1 .18,.14 1`, 'Canton': (a, b) => `f:${a};r:${b},0,0,.5,.5`, 'Border': (a, b) => `f:${b};r:${a},.07,.1,.86,.8`, 'Plain': a => `f:${a}`
}, EMBLEM: Record<string, (e: string) => string> = { None: () => '', Star: e => `;s:${e},.5,.5,.25`, Crescent: e => `;c:${e},.47,.5,.27`, Sun: e => `;z:${e},.5,.5,.27`, Disc: e => `;o:${e},.5,.5,.24`, 'Iron Cross': e => `;p:${e},.5,.5,.27`, 'Five stars': e => `;s:${e},.3,.5,.1;s:${e},.4,.5,.1;s:${e},.5,.5,.1;s:${e},.6,.5,.1;s:${e},.7,.5,.1`, 'Hammer and sickle': e => `;g:☭,${e},.5,.53,.6`, Swords: e => `;g:⚔,${e},.5,.53,.55`, Anchor: e => `;g:⚓,${e},.5,.53,.55`, Crown: e => `;g:♛,${e},.5,.5,.6`, Lily: e => `;g:⚜,${e},.5,.52,.55` };
/** Shrink an uploaded picture and hand it on as text. */
export function readPicture(f: File | undefined, w: number, h: number, done: (url: string) => void, jpeg = false) {
  if (!f) return; const url = URL.createObjectURL(f), img = new Image(); img.onload = () => { const k = document.createElement('canvas'), s = Math.max(w / img.width, h / img.height); k.width = w; k.height = h; k.getContext('2d')!.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s); URL.revokeObjectURL(url); done(k.toDataURL(jpeg ? 'image/jpeg' : 'image/png', .86)); }; img.onerror = () => { URL.revokeObjectURL(url); say('That file is not a picture this browser can open.'); }; img.src = url;
}
function FlagMaker({ flag, save }: { flag: string; save: (f: string) => void }) {
  const [d, put] = useState(() => { const own = flag.match(/#[0-9a-f]{6}/gi) || []; return { layout: 'Three stripes', emblem: own.length > 3 ? 'Star' : 'None', ink: ['#1d3f8f', '#ffffff', '#c8102e', '#f5c542'].map((x, i) => own[i] ?? x) }; }), make = (o: Partial<typeof d>) => { const n = { ...d, ...o }; put(n); save(LAYOUT[n.layout](n.ink[0], n.ink[1], n.ink[2]) + EMBLEM[n.emblem](n.ink[3])); };
  return <div className="maker">
    <Flag flag={flag} w={132} />
    <div className="grid6" role="group" aria-label="Pattern">{Object.keys(LAYOUT).map(k => <button key={k} title={k} aria-label={k} aria-pressed={k === d.layout} onClick={() => make({ layout: k })}><Flag flag={LAYOUT[k](d.ink[0], d.ink[1], d.ink[2])} w={40} /></button>)}</div>
    <div className="inks">{['First', 'Second', 'Third', 'Emblem'].map((t, i) => <label key={t}><input id={'flag-ink-' + i} type="color" value={d.ink[i]} onChange={e => make({ ink: d.ink.map((x, j) => i === j ? e.target.value : x) })} />{t}</label>)}</div>
    <label className="row"><span>Emblem</span><select id="flag-emblem" value={d.emblem} onChange={e => make({ emblem: e.target.value })}>{Object.keys(EMBLEM).map(k => <option key={k}>{k}</option>)}</select></label>
    <label className="row"><span>Or copy a flag</span><select id="flag-copy" value="" onChange={e => save(C[+e.target.value].flag)}><option value="" disabled>Choose a country</option>{C.filter(c => c.name).sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.i} value={c.i}>{c.name}</option>)}</select></label>
    <label className="button file">Upload a picture<input id="flag-file" type="file" accept="image/*" onChange={e => { readPicture(e.target.files?.[0], 160, 120, save); e.target.value = ''; }} /></label>
  </div>;
}

// ================================================================ editing a country, live
const SWATCH = ['#c0392b', '#d9822b', '#d4b13f', '#5f9e4a', '#2f8f83', '#3f7fbf', '#4a5bb5', '#7d5ba6', '#b8567f', '#8a6d4f', '#6f7d8c', '#2f3e55'];
const Colour = ({ value, save }: { value: string; save: (v: string) => void }) => <div className="swatches"><input id="nation-colour" type="color" aria-label="Any colour" value={value} onChange={e => save(e.target.value)} />{SWATCH.map(s => <button key={s} style={{ background: s }} aria-label={'Colour ' + s} aria-pressed={s === value} onClick={() => save(s)} />)}</div>;
export const Editor = ({ c }: { c: number }) => <><Choice label="What to edit" value={ui.sheet} options={[['country', 'Country'], ['strength', 'Troops and weapons']]} set={sheet => set({ sheet })} />{ui.sheet === 'country' ? <Looks c={c} /> : <Strength c={c} />}</>;
/** Add or take away divisions, aircraft, ships and warheads, a click each. Below that, every number can be typed. */
function Strength({ c }: { c: number }) {
  const k = C[c], D = divisions(c), lot = ui.lot * (ui.less ? -1 : 1), shore = hasCoast(c), here = ui.cell >= 0 && ctrl[ui.cell] === c ? ui.cell : k.cap; if (!k.alive || k.out) return <p className="dim">{k.name} has no government that could command an army.</p>;
  const tile = (picture: ReactNode, name: string, have: number, f: (n: number) => void, times = 1, no = false) => <button key={name} disabled={ui.less ? have < 1 : no} onClick={() => change(() => f(lot * times), 'add' + name + c)}>{picture}<b key={have} title={full(have)}>{have < 1e6 ? full(have) : short(have)}</b><span>{name}<em>{lot < 0 ? '−' : '+'}{full(Math.abs(lot * times))}</em></span></button>, kind = (i: number) => tile(<Shape n={shapeOf(i)} />, kindName(i), k.arms[i], n => gain(c, i, n), 1, i >= PLANES && !shore), army = (i: number, icon: string, name: string) => tile(<Icon n={icon} />, name, D[i], n => setDivisions(c, i, n, here)), tiles = (L: ReactNode) => <div className={'tiles' + (ui.less ? ' less' : '')}>{L}</div>;
  return <div className="editor"><div className="head"><Flag c={c} w={56} /><div><h2>{k.adj} forces</h2><p>{full(k.act)} troops in {full(D.reduce((a, b) => a + b, 0))} divisions</p></div></div>
    <Choice label="Add or remove" value={ui.less ? 'less' : 'more'} options={[['more', 'Add'], ['less', 'Remove']]} set={v => set({ less: v === 'less' })} /><Choice label="How many with one click" value={String(ui.lot)} options={['1', '10', '100', '1000'].map((v): [string, string] => [v, full(+v)])} set={v => set({ lot: +v })} />
    <h3>Divisions</h3>{tiles(<>{army(INF, 'infantry', 'Infantry')}{army(ARM, 'armour', 'Armoured')}{army(MEC, 'mechanised', 'Mechanised')}{army(ART, 'artillery', 'Artillery')}{tile(<Icon n="more" />, 'Reserve troops', k.pool, n => setStat(c, 'pool', Math.max(0, k.pool + n)), 1000)}{tile(<Icon n="nuke" />, 'Nuclear warheads', k.nukes, n => setStat(c, 'nukes', Math.max(0, k.nukes + n)))}</>)}
    <p className="dim note">A new division has {full(fresh(c))} troops. {k.n0 ? `It appears in ${here >= 0 ? provName(here) : 'the capital'}. Click a place in the country to choose another.` : 'It takes the field when a war begins.'}{D.reduce((a, b) => a + b, 0) >= 240 && ' An army has 240 divisions at most, so more troops make them larger.'}</p>
    <h3>Aircraft</h3>{tiles(KINDS.slice(0, PLANES).map((_, i) => kind(i)))}
    <h3>Ships</h3>{tiles(KINDS.slice(PLANES).map((_, i) => kind(i + PLANES)))}{!shore && <p className="dim note">A country without a coast has no use for ships.</p>}
    <h3>Exact numbers</h3><p className="dim note">Type any number. 500k and 2 million work too.</p>{NUMBERS.map(([key, t, unit]) => <label className="row" key={key}><span>{t}</span><NumberField id={'stat-' + key} value={k[key]} unit={unit} save={v => change(() => setStat(c, key, v), key + c)} /></label>)}
    {LEVELS.map(([key, t]) => <label className="row" key={key}><span>{t}</span><input id={'stat-' + key} type="range" min={0} max={100} value={Math.round(k[key])} onChange={e => change(() => setStat(c, key, +e.target.value), key + c)} /><output>{Math.round(k[key])}</output></label>)}
  </div>;
}
function Looks({ c }: { c: number }) {
  const k = C[c], [maker, show] = useState(false), edit = (o: Parameters<typeof dress>[1], field: string) => change(() => dress(c, o), field + c), seat = k.capCity >= 0 ? cities[k.capCity] : null;
  const towns = cities.filter(t => t.cell >= 0 && ctrl[t.cell] === c).sort((a, b) => b.pop - a.pop).slice(0, 60); if (seat && !towns.includes(seat)) towns.unshift(seat);
  return <div className="editor">
    <label className="row"><span>Name</span><input id="nation-name" value={k.name} maxLength={40} onChange={e => e.target.value.trim() ? edit({ name: e.target.value }, 'name') : undefined} /></label>
    <label className="row"><span>Leader</span><input id="nation-leader" value={k.leader} maxLength={40} onChange={e => edit({ leader: e.target.value }, 'leader')} /></label>
    <label className="row"><span>Ideology</span><select id="nation-ideology" value={k.ideo} onChange={e => edit({ ideo: e.target.value as Ideology }, 'ideo')}>{Object.entries(IDEOLOGY).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
    <label className="row"><span>Capital</span><select id="nation-capital" value={seat ? seat.id : ''} onChange={e => change(() => { const t = cities[+e.target.value]; if (moveCapital(c, t.cell)) k.capCity = t.id; map.redraw(); })}>{!seat && <option value="" disabled>{k.cap >= 0 ? provName(k.cap) : 'None'}</option>}{towns.map(t => <option key={t.id} value={t.id}>{cityNow[t.id]}</option>)}</select></label>
    <h3>Map colour</h3><Colour value={k.color} save={color => edit({ color }, 'color')} />
    <h3>Flag</h3>{maker ? <FlagMaker flag={k.flag} save={flag => edit({ flag }, 'flag')} /> : <div className="line"><Flag c={c} w={64} /><button onClick={() => show(true)}>Change the flag</button></div>}
    <h3>Leader picture</h3><div className="line">{ui.pictures[c] && <img className="leader" src={ui.pictures[c]} alt="" />}<label className="button file">{ui.pictures[c] ? 'Change it' : 'Add a picture for the scoreboard'}<input id="leader-file" type="file" accept="image/*" onChange={e => { readPicture(e.target.files?.[0], 160, 160, url => { ui.pictures[c] = url; bump(); }, true); e.target.value = ''; }} /></label></div>
    <h3>Borders</h3><button className="wide" onClick={() => change(() => restore(c))}>Restore the borders of the start</button>
  </div>;
}

// ================================================================ a new nation from chosen states
export function NewNation() {
  const table = ui.table, cells = [...ui.chosen], home = table ? Math.max(0, C[table.w.lead[table.lost === 0 ? 0 : 1]].cap) : cells[0] ?? 0, [o, put] = useState<Founding>(() => { const n = provName(home).replace(/ (Province|Oblast|Region|State|Voivodeship|Governorate|County|Krai)$/, ''), color = SWATCH[G.eid % SWATCH.length]; return { name: `Republic of ${n}`, color, flag: `h:${color},#ffffff,${SWATCH[(G.eid + 5) % SWATCH.length]};s:#1b2230,.5,.5,.14`, ideo: 'democracy', leader: '' }; }), to = (x: Partial<Founding>) => put({ ...o, ...x });
  const go = () => { const name = o.name.trim(); if (!name) return; if (table) { const c = invite(table, { ...o, name }); if (c < 0) return say('No room for more new nations on this map.'); return set({ dialog: null, taker: c }); } remember(); const c = found({ ...o, name }, cells); if (c < 0) return say('No room for more new nations on this map.'); setTool('select'); set({ dialog: null }); choose(c, -1, 'nation'); };
  return <Window title="Create a new nation" close={() => set({ dialog: null })}><p className="dim">{table ? 'It takes a seat at the conference. Then click the states it should get.' : <>{new Set(cells.map(i => cellProv[i])).size} states, taken from {[...new Set(cells.map(i => ctrl[i]))].slice(0, 3).map(c => C[c].name).join(', ')}.</>}</p>
    <label className="row"><span>Name</span><input id="new-name" value={o.name} maxLength={40} autoFocus onChange={e => to({ name: e.target.value })} /></label><label className="row"><span>Leader</span><input id="new-leader" value={o.leader} maxLength={40} placeholder="Optional" onChange={e => to({ leader: e.target.value })} /></label>
    <label className="row"><span>Ideology</span><select id="new-ideology" value={o.ideo} onChange={e => to({ ideo: e.target.value as Ideology })}>{Object.entries(IDEOLOGY).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
    <h3>Map colour</h3><Colour value={o.color} save={color => to({ color })} /><h3>Flag</h3><FlagMaker flag={o.flag} save={flag => to({ flag })} />
    <div className="foot"><button className="go" disabled={!o.name.trim()} onClick={go}>Create {o.name.trim() || 'it'}</button><button onClick={() => set({ dialog: null })}>Back to the map</button></div></Window>;
}
