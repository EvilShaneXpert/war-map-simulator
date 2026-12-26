// Time travel: pick an era or any day since 1914, watch the world take that shape, and start from there.
import { useEffect, useRef, useState } from 'react';
import { C, G, nm } from '../engine/state.ts';
import { monthName, play, resume, rivals, bump, startWar, travelTo, ui, worldWar } from '../store.ts';
import { Flag, Icon, Switch } from './parts.tsx';

export const TODAY = (d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate())(new Date()); const NOW = TODAY / 10000 | 0;
const ERAS: [number, string, string, string][] = [
  [19140804, '1914', 'The Great War', 'Germany marches into Belgium and Britain declares war tonight. Empires rule most of the world.'],
  [19360101, '1936', 'The road to war', 'Germany rearms, Italy invades Ethiopia, Japan holds Manchuria. The great powers are still at peace with each other.'],
  [19390903, '1939', 'World War II', 'Germany has attacked Poland. Britain and France declare war today, while Japan fights on in China.'],
  [19450902, '1945', 'After the war', 'Japan surrenders today. Germany is occupied, Europe lies in ruins and two superpowers remain.'],
  [19621016, '1962', 'The Cuban missile crisis', 'Soviet missiles are found on Cuba. NATO and the Warsaw Pact face each other with thousands of warheads.'],
  [19910117, '1991', 'End of the Cold War', 'The Gulf War begins today. The Soviet Union has less than a year to live.'],
  [TODAY, 'Today', 'The world today', 'About 200 countries with the borders, armies and alliances they have now.']
];
const days = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(), clampDate = (y: number, m: number, d: number) => Math.min(TODAY, y * 10000 + m * 100 + Math.min(d, days(y, m)));

export function Travel() {
  const [date, put] = useState(G.date0), [wars, withWars] = useState(true), timer = useRef(0), y = date / 10000 | 0, m = (date / 100 | 0) % 100, d = date % 100, era = ERAS.find(e => e[0] === date);
  const go = (to: number, w = wars, wait = 0) => { put(to); clearTimeout(timer.current); timer.current = window.setTimeout(() => travelTo(to, w), wait); }, ready = (f: () => void) => { clearTimeout(timer.current); if (G.date0 !== date || G.t) travelTo(date, wars); f(); };
  useEffect(() => () => clearTimeout(timer.current), []); useEffect(() => { document.querySelector('.eras [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [date]);
  const settled = G.date0 === date && !G.t, foes = settled ? rivals(4) : [], big = !G.wars.some(w => /^World War/.test(w.name));
  return <main className="travel">
    <section className="era"><h1>War map simulator</h1><p className="year">{y}</p><h2>{era ? era[2] : `${d} ${monthName(m - 1)} ${y}`}</h2><p>{era ? era[3] : G.wars.length && settled ? `Wars being fought: ${G.wars.slice(0, 4).map(w => w.name).join(', ')}.` : 'A quiet day, by the standards of the century.'}</p>
      <div className="powers" title="Great powers of the time">{settled && G.majors.map(c => <span key={c} title={C[c].name}><Flag c={c} w={36} /></span>)}</div>
      <h3>Or begin with a war of your own</h3><div className="chips">{foes.map(([a, b]) => <button key={a + '-' + b} title={`${nm(a)} attacks ${nm(b)}`} onClick={() => ready(() => { play(); startWar(a, [b], false); })}><Flag c={a} w={22} />{C[a].name}<i>vs</i><Flag c={b} w={22} />{C[b].name}</button>)}{big && <button onClick={() => ready(() => { play(); worldWar(); })}>World war</button>}</div></section>
    <section className="chooser panel" aria-label="Choose a date">
      <div className="eras">{ERAS.map(([when, name, title]) => <button key={when} aria-pressed={when === date} onClick={() => go(when)}><b>{name}</b><span>{title}</span></button>)}</div>
      <div className="dial"><input id="year-slider" type="range" min={1914} max={NOW} value={y} aria-label="Year" onChange={e => { const to = +e.target.value; go(to === NOW ? TODAY : to * 10000 + 101, wars, 160); }} /><div className="when"><select id="pick-day" aria-label="Day" value={d} onChange={e => go(clampDate(y, m, +e.target.value))}>{Array.from({ length: days(y, m) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select><select id="pick-month" aria-label="Month" value={m} onChange={e => go(clampDate(y, +e.target.value, d))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i)}</option>)}</select><select id="pick-year" aria-label="Year" value={y} onChange={e => go(clampDate(+e.target.value, m, d))}>{Array.from({ length: NOW - 1913 }, (_, i) => <option key={i}>{1914 + i}</option>)}</select></div></div>
      <div className="launch"><Switch id="start-wars" on={wars} set={v => { withWars(v); go(date, v); }}>Wars of that day are under way</Switch><Switch id="start-auto" on={G.auto} set={v => { G.auto = v; bump(); }}>AI auto-war</Switch><span className="gap" />{ui.saved && <button onClick={() => resume()}>Continue my game</button>}<button className="go" onClick={() => ready(play)}><Icon n="play" />{date === TODAY ? 'Start today' : `Start in ${y}`}</button></div>{ui.note && <p role="status">{ui.note}</p>}
    </section></main>;
}
