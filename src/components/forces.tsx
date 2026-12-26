// Air forces, navies and their battles: what every country has, builds and loses, and where it is fighting.
import { coast } from '../engine/geo.ts';
import { C, G, andList, ctrl, fights, nth, type Country } from '../engine/state.ts';
import { KINDS, PLANES, kindName, order, waits } from '../engine/forces.ts';
import { aloft } from '../engine/airwar.ts';
import { afloat, doing, releaseFleet, ships } from '../engine/seawar.ts';
import { chosen } from '../engine/warships.ts';
import { change, choose, dayText, full, goTo, helm, lookAt, pickFleet, set, setTool, ui } from '../store.ts';
import { Choice, Find, Flag, Meter, Shape, worn } from './parts.tsx';

const sum = (L: number[]) => L.reduce((a, b) => a + b, 0), part = (L: number[], sea: boolean) => sea ? L.slice(PLANES) : L.slice(0, PLANES), kindsOf = (sea: boolean) => KINDS.map((_, i) => i).filter(i => sea === i >= PLANES);
/** The shape of a kind: aircraft had propellers until the war of 1945. */
export const shapeOf = (i: number) => G.year < 1946 && i < PLANES ? i === 2 ? 'heavy' : 'prop' : KINDS[i].icon;
/** Countries by the size of their air force, or by what their navy is worth in battle. */
const ranking = (sea: boolean) => C.filter(k => k.alive && (sea ? k.ships : k.air) > 0).sort((a, b) => sea ? b.sea - a.sea : b.air - a.air);
export const hasCoast = (c: number) => coast.some((v, i) => v && ctrl[i] === c), soon = (d: number) => d > 700 ? `${Math.round(d / 365)} years` : d > 60 ? `${Math.round(d / 30)} months` : `${d} day${d === 1 ? '' : 's'}`;
export const Fact = ({ t, v }: { t: string; v: string }) => <div><dt>{t}</dt><dd>{v}</dd></div>;
const visit = (c: number) => { choose(c); goTo(C[c].cap, 1); };

/** The air force or the navy of a country, or the largest ones of the world when none is selected. */
export function Force({ c, sea }: { c: number; sea: boolean }) {
  const L = ranking(sea), world = <><h3>{sea ? 'Strongest navies' : 'Largest air forces'}</h3><ol className="list rank">{L.slice(0, c < 0 ? 25 : 10).map((k, i) => <li key={k.i}><button aria-pressed={k.i === c} onClick={() => visit(k.i)}><s>{i + 1}</s><Flag c={k.i} />{k.name}<span>{full(sea ? k.ships : k.air)} {sea ? k.ships === 1 ? 'ship' : 'ships' : 'aircraft'}</span></button></li>)}</ol></>;
  if (c < 0) return <><p className="dim">Click a country on the map, or find it here.</p><Find id="find-force" label="Find a country" pick={visit} />{world}</>;
  const k = C[c], at = L.indexOf(k), can = fights(c), all = sea ? k.ships : k.air, shore = !sea || hasCoast(c), days = waits(k), key = sea ? 'navy' : 'air', n = ui.batch[key], own = sea ? G.fleets.filter(f => f.c === c).sort((a, b) => ships(b) - ships(a)) : [];
  return <><div className="head"><Flag c={c} w={76} /><div><h2>{k.adj} {sea ? 'navy' : 'air force'}</h2><p>{at < 0 ? sea ? 'It has no warships.' : 'It has no aircraft.' : `${at ? nth(at + 1) + (sea ? ' strongest' : ' largest') : sea ? 'The strongest' : 'The largest'} in the world`}</p></div></div>
    <div className="acts"><button className="go" disabled={!can || !all} onClick={() => sea ? helm(c) : setTool('raid', c)}>{sea ? 'Send a fleet' : 'Send an air raid'}</button><button disabled={!can} onClick={() => set({ tab: 'edit', sheet: 'strength' })}>{sea ? 'Add ships at once' : 'Add aircraft at once'}</button></div>
    <dl><Fact t={sea ? 'Warships' : 'Aircraft'} v={full(all)} />{own.length > 0 && <Fact t="At sea now" v={full(own.reduce((s, f) => s + (afloat(f) ? ships(f) : 0), 0))} />}{sea ? <Fact t="Strength in battle" v={full(k.sea)} /> : <Fact t="Can fly today" v={full(k.air * k.ready)} />}<Fact t={sea ? 'Ships lost' : 'Aircraft lost'} v={full(sum(part(k.gone, sea)))} /><Fact t={sea ? 'Enemy ships sunk' : 'Enemy aircraft shot down'} v={full(k.kills[sea ? 1 : 0])} /></dl>
    {all > 0 && <Meter label="Fit for action" value={k.ready * 100} tone="good" />}{all > 0 && k.ready < .7 && <p className="dim note">The military budget is too small to look after all of them.</p>}
    {can && <><h3>Orders</h3>{sea ? <Choice label="Orders for the navy" value={k.fleet} options={[['auto', 'Automatic', 'The navy decides itself'], ['blockade', 'Blockade', 'Cut off enemy trade'], ['guard', 'Guard', 'Protect the own coast']]} set={s => change(() => { k.fleet = s; })} /> : <Choice label="Orders for the air force" value={k.sky} options={[['auto', 'Automatic', 'The air force decides itself'], ['attack', 'Attack', 'Fly as many raids as it can'], ['guard', 'Defend', 'Stay at home and stop enemy raids']]} set={s => change(() => { k.sky = s; })} />}</>}
    <h3>{sea ? 'Ships and shipyards' : 'Aircraft and factories'}</h3>{can && shore && <Choice label="How many to build at a time" value={String(n)} options={(sea ? ['1', '5', '20'] : ['5', '20', '100']).map((v): [string, string] => [v, `${v} at a time`])} set={v => { ui.batch[key] = +v; set({}); }} />}
    <ul className="kinds">{kindsOf(sea).map(i => { const o = k.queue.findIndex(o => o.k === i); return <li key={i}><Shape n={shapeOf(i)} /><span>{kindName(i)}<small>{[k.gone[i] ? `${full(k.gone[i])} lost` : '', o >= 0 ? `${full(k.queue[o].n)} being built, done in ${soon(days[o])}` : ''].filter(Boolean).join('. ')}</small></span><b>{full(k.arms[i])}</b><button className="small" disabled={!can || !shore} title={`Build ${n} more`} onClick={() => change(() => { order(c, i, n, true); }, 'build' + i + c)}>Build</button></li>; })}</ul>
    {sea && !shore && <p className="dim note">A country without a coast cannot build ships.</p>}
    {own.length > 0 && <><h3>Fleets</h3><ul className="list">{own.map(f => <li key={f.id}><button aria-pressed={f.id === chosen.id} onClick={() => pickFleet(f.id, true)}><span className="name">{f.name}<small>{doing(f)}</small></span><span>{ships(f)}</span></button>{f.user && k.nw > 0 ? <button className="small" title="Let the navy decide again" onClick={() => change(() => releaseFleet(f.id))}>Release</button> : <button className="small" disabled={!!f.fight} onClick={() => { pickFleet(f.id); helm(c); }}>Send</button>}</li>)}</ul></>}{world}</>;
}

// ================================================================ battles
const lostKinds = (L: number[]) => andList(L.map((v, i) => v ? `${v} ${KINDS[i + PLANES].one}${v > 1 ? 's' : ''}` : '').filter(Boolean));
/** Battles in the air or at sea, brought into one form: who, where, since when, how many took part and were lost on each side. */
const fought = (sea: boolean) => sea ? G.seas.map(b => ({ ...b, on: b.end === undefined, lost: b.lost.map(sum), kinds: b.lost.map(lostKinds), won: b.won ?? -1 })) : G.skies.map(b => ({ ...b, on: aloft(b), kinds: ['', ''], won: -1 }));
export const ongoing = (sea: boolean) => sea ? G.seas.filter(b => b.end === undefined).length : G.skies.filter(aloft).length;
export function Battles({ sea }: { sea: boolean }) {
  const L = fought(sea).reverse(), live = L.filter(b => b.on), done = L.filter(b => !b.on), gone = kindsOf(sea).map(i => C.reduce((s, k) => s + k.gone[i], 0)), worst = C.map((k): [Country, number] => [k, sum(part(k.gone, sea))]).filter(([k, n]) => n || k.kills[sea ? 1 : 0]).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const side = (b: typeof L[0], s: number) => { const c = s ? b.d : b.a, left = Math.max(0, b.n[s] - b.lost[s]); return <div className="camp" style={worn(c)}><div className="flags"><button title={C[c].name} aria-label={C[c].name} onClick={() => choose(c, -1, sea ? 'navy' : 'air')}><Flag c={c} w={26} /></button><b>{C[c].name}</b></div><p>{sea ? `${full(left)} of ${full(b.n[s])} ship${b.n[s] === 1 ? '' : 's'} left` : b.n[s] ? `${full(b.n[s])} aircraft sent, ${full(b.lost[s])} lost` : 'No aircraft in the air'}{b.kinds[s] && <small>Lost: {b.kinds[s]}</small>}</p><i title={sea ? 'Ships left' : 'Aircraft left'}><u style={{ width: left / (b.n[s] || 1) * 100 + '%' }} /></i></div>; };
  return <><dl className="sums"><Fact t="Going on now" v={full(live.length)} /><Fact t={sea ? 'Ships lost by all' : 'Aircraft lost by all'} v={full(sum(gone))} />{sum(gone) > 0 && kindsOf(sea).map((i, j) => <Fact key={i} t={kindName(i)} v={`${full(gone[j])} lost`} />)}</dl>
    {!live.length && <><p className="dim note">{sea ? 'No fleets are fighting at the moment.' : 'No aircraft are fighting at the moment.'}</p><div className="acts"><button className="go" onClick={() => setTool(sea ? 'sail' : 'raid', ui.country)}>{sea ? 'Send a fleet' : 'Send an air raid'}</button><button onClick={() => setTool('war')}>Declare a war</button></div></>}
    {live.slice(0, 15).map(b => <article key={b.id}><div className="line"><h2>{b.name}</h2><button className="small" onClick={() => lookAt(b.x, b.y, 1.4)}>Watch</button></div><p className="dim">Day {Math.max(1, Math.ceil(G.t - b.t0))}{'raids' in b && `, ${b.raids} raid${b.raids > 1 ? 's' : ''}`}</p>{side(b, 0)}{side(b, 1)}</article>)}
    {worst.length > 0 && <><h3>{sea ? 'Losses at sea' : 'Losses in the air'}</h3><ul className="list">{worst.map(([k, n]) => <li key={k.i}><button onClick={() => choose(k.i, -1, sea ? 'navy' : 'air')}><Flag c={k.i} /><span className="name">{k.name}<small>{sea ? 'Sank' : 'Shot down'} {full(k.kills[sea ? 1 : 0])}</small></span><span className={n ? 'hot' : ''}>{full(n)} lost</span></button></li>)}</ul></>}
    {done.length > 0 && <><h3>Earlier battles</h3><ul className="list">{done.slice(0, 20).map(b => <li key={b.id}><button onClick={() => lookAt(b.x, b.y, 1.4)}><span className="name">{b.name}<small>{dayText(b.t0)}{b.won >= 0 && `, ${C[b.won ? b.d : b.a].adj} victory`}</small></span><Flag c={b.a} w={20} /><b>{b.lost[0]}:{b.lost[1]}</b><Flag c={b.d} w={20} /></button></li>)}</ul></>}</>;
}
