// One game: starting it on any day since 1914, running the clock, the player's own changes, saving and loading.
import { N, cityNow, cl, route, terr } from './geo.ts';
import { CODES, arsenal, townsOn, worldOn, yearOf, type Nation } from '../data/worldData.ts';
import type { Ideology } from '../data/nations.ts';
import { C, DT, G, MAX, TDEF, at, capOf, cellsBy, colony, core, ctrl, fights, flow, fort, friend, gdp, hostile, ind, left, opinion, owner, owner0, ownsBy, pick, pop, power, rad, rest, rnd, setCapital, setOpinion, since, town, unrest, value, works, yearNow, type Country } from './state.ts';
import { arrow, clearOps, divisions, endOp, fight, kill, look, mobilize, move, picture, place2, refresh, runOps, sail, spawn, supply, sweep, unit } from './war.ts';
import { assign, deploy, diplomacy, mood, needs, orderAttacks, planOffensive, planSea } from './AICommander.ts';
import { calmStart, homeFront, revolts, stir } from './politics.ts';
import { build, outfit, prices, setForce } from './forces.ts';
import { sortie } from './airwar.ts';
import { command, cruise, watch } from './seawar.ts';
import { helpOut } from './aid.ts';

const blank = (i: number): Nation => ({ code: 'N' + i, name: '', adj: '', color: '#888888', flag: 'f:#888', leader: '', title: '', ideo: 'democracy', pop: 0, gdp: 0, ind: 0, bud: 0, act: 0, res: 0, air: 0, ships: 0, sea: 0, arms: [0, 0, 0, 0, 0, 0, 0, 0], nukes: 0, tech: 40, stab: 58, cap: -1, capCity: -1, men: 0 });
const country = (n: Nation, i: number): Country => ({ ...n, i, act0: n.act, pool: Math.round(n.res + n.men * 12000), loss: 0, alive: false, out: false, nw: 0, nu: 0, n0: 0, num: 0, per: 5000, mob: 0, mor: 1, q: 1, am: 1, thr: 1.4, push: 0, lost: 0, sur: 0, ratio: 1, fell: -9, back: -1, stance: 'auto', fleet: 'auto', agg: rnd(), inf: 0, cool: 0, said: -99, home: 0, bloc: null, exh: 0, blk: 0, choked: false, stab0: n.stab, heat: 0, loss1: 0, rebel: -1, cause: -1, claim: 0, seat: n.capCity, made: false, falls: 0, lord: -1, shock: 0, hue: -1, arms0: n.arms.slice(), gone: n.arms.map(() => 0), kills: [0, 0], queue: [], ready: 1, hull: 1, thrift: 0, bomb: 0, tired: 0, sky: 'auto', aim: -1, aimT: 0, divs: null });
const step = (y: number, ...s: [number, number][]) => s.reduce((v, [from, x]) => y >= from ? x : v, s[0][1]);
const LIKE: Record<string, number> = { 'fascism democracy': -20, 'communism fascism': -40, 'communism democracy': -25, 'communism monarchy': -20 };

/** Marching speed, share of motorised divisions, how deep troops dig in and how fast, by the weapons of the time. */
const eraOf = (y: number) => ({ march: step(y, [0, .5], [1917, .62], [1919, .7], [1936, .95], [1946, 1]), mech: step(y, [0, 0], [1917, .15], [1930, .7], [1945, 1]), dig: step(y, [0, 2.15], [1917, 1.1], [1919, .9], [1930, .7], [1946, .5], [2022, .8]), digging: step(y, [0, .15], [1919, .06], [1930, .035], [1946, .03], [2022, .05]), guard: step(y, [0, 1], [1917, 1.35], [1919, 1.15], [1936, 1], [2022, 1.4]) });
const setFort = () => { for (let i = 0; i < N; i++) fort[i] = TDEF[terr[i]] * 1.7 * (1 + .5 * cl((town[i] - 200) / 1800, 0, 1)); };
const count = () => { cellsBy.fill(0); ownsBy.fill(0); for (let i = 0; i < N; i++) { cellsBy[ctrl[i]]++; ownsBy[owner[i]]++; } };

export interface Options { seed?: number; auto?: boolean; revolts?: boolean; wars?: boolean }
/** wars: conflicts of that day are already being fought. */
export function newGame(date: number, { seed = Math.random() * 2 ** 31 | 0, auto = false, revolts = true, wars = true }: Options = {}) {
  todo.length = 0; const w = worldOn(date), year = yearOf(date); Object.assign(G, { seed, date0: date, year, t: 0, day: 0, eid: 0, uid: 0, wid: 0, oid: 0, pid: 0, auto, revolts, tension: 0, lastWar: -99, reply: null, dirty: true, news: [], pockets: [], battles: new Map(), nukes: [], riots: [], majors: [], units: [], wars: [], pacts: [], ops: [], front: [], changed: [-1], fid: 0, fleets: [], skies: [], seas: [], aid: [], era: { ...eraOf(year), unit: 1 } }); flow.clear(); left.clear();
  for (const [a, b] of [[owner, w.owner], [ctrl, w.ctrl], [owner0, w.owner], [core, w.core], [rest, w.rest], [colony, w.colony], [pop, w.pop], [gdp, w.gdp], [ind, w.ind], [town, w.town]] as const) a.set(b); since.fill(0); works.fill(0); rad.fill(0); capOf.fill(-1); for (const a of at) a.length = 0; townsOn(date).forEach((n, i) => cityNow[i] = n);
  for (let i = 0; i < N; i++) value[i] = .3 + Math.sqrt(town[i] / 60); setFort(); count(); C.length = 0; for (let i = 0; i < MAX; i++) C.push(country(w.nations[i] || blank(i), i));
  const own = new Float32Array(MAX), here = new Float32Array(MAX), held = new Float32Array(MAX);
  for (const c of C) { const i = c.i, seat = c.cap, city = c.capCity; c.cap = -1; c.home = ownsBy[i]; c.alive = ownsBy[i] > 0 || cellsBy[i] > 0; c.out = c.alive && !cellsBy[i]; if (c.alive) { setCapital(i, seat); c.capCity = city; } if (c.out) { c.act0 = 0; c.falls = 1; } }
  prices(); for (const c of C) outfit(c);
  for (let i = 0; i < N; i++) { const v = value[i] * (colony[i] ? .25 : 1); own[owner[i]] += v; here[ctrl[i]] += v; if (owner[i] === ctrl[i]) held[owner[i]] += v; }
  for (const c of C) if (fights(c.i) && held[c.i] < own[c.i] * .72) { c.back = 0; c.claim = here[c.i]; } // half beaten already: from here on it is judged by what it still has
  for (const p of w.pacts) G.pacts.push({ id: ++G.pid, name: p.name, m: p.m });
  for (let a = 0; a < MAX; a++) for (let b = a; b < MAX; b++) { const x = C[a].ideo, y = C[b].ideo; setOpinion(a, b, x === y ? 10 : LIKE[`${x} ${y}`] ?? LIKE[`${y} ${x}`] ?? 0); }
  for (const p of w.pacts) for (const a of p.m) for (const b of p.m) if (a !== b) setOpinion(a, b, 55); for (let a = 0; a < CODES.length; a++) for (let b = a + 1; b < CODES.length; b++) opinion[a * MAX + b] = opinion[b * MAX + a] += rnd() * 36 - 18; for (const [a, b, v] of w.views) setOpinion(a, b, v);
  if (wars) for (const x of w.wars) { const lead = [x.a, x.b].map(L => L.find(fights) ?? L[0]) as [number, number]; G.wars.push({ id: ++G.wid, name: x.name, a: x.a, b: x.b, lead, t0: -x.days, cap: 0, hot: 5 }); for (const c of [...x.a, ...x.b]) C[c].exh = Math.max(C[c].exh, Math.min(42, x.days * .03)); }
  rank(); calmStart(); if (G.wars.length) { for (const w of G.wars) for (const [L, O] of [[w.a, w.b], [w.b, w.a]]) for (const a of L) { C[a].nw++; for (const b of O) hostile[a * MAX + b] = 1; for (const b of L) friend[a * MAX + b] = 1; } const might = C.map(power); for (const w of G.wars) for (const c of [...w.a, ...w.b]) mobilize(c, might); refresh();
    for (const p of w.plans) { const way = [p.towns[0]]; for (const q of p.towns.slice(1)) way.push(...(route(way[way.length - 1], q, i => friend[p.c * MAX + ctrl[i]] || hostile[p.c * MAX + ctrl[i]], 500) || [])); const op = arrow(p.c, way, { n: p.n, name: p.name, user: true, group: 1 }); if (op) for (const u of G.units) if (u.op === op.id) place2(u, op.base); } // its divisions stand ready at the border
    deploy(); G.day = 0; } else refresh();
}
/** The great powers of the moment, by army and economy, strongest first. India was governed from London until 1947. */
export function rank() { const L = C.filter(c => fights(c.i) && c.rebel < 0 && !(c.code === 'IND' && G.year < 1947.6)).map((c): [number, number] => [power(c) ** .6 * c.gdp ** .4, c.i]).sort((a, b) => b[0] - a[0]); G.majors = L.filter(x => x[0] >= L[0][0] * .15).slice(0, 9).map(x => x[1]); }

// ================================================================ the clock
const todo: (() => void)[] = [];
/** One tick as a list of short jobs. A day's work is spread over its four ticks, and the page can stop between jobs, so a busy day never holds up a frame. */
function plan() {
  G.t += DT; const p = Math.round(G.t / DT), war = G.wars.length > 0, each = (f: (c: number) => void, due: (c: number) => boolean) => { for (const c of C) if (c.nw && !c.out && due(c.i)) todo.push(() => { if (C[c.i].nw) f(c.i); }); };
  todo.push(() => stir(p % 8)); if (war) { todo.push(look, move, fight, sail, sweep); each(sortie, c => (c + p) % 4 === 0); } if (G.fleets.length) todo.push(cruise);
  if (p % 4 === 0) { todo.push(() => { G.day++; G.year = yearNow(); if (G.day % 30 === 0) rank(); for (const w of G.wars) w.hot *= .93; }); if (war) todo.push(picture, supply, runOps); }
  else if (p % 4 === 1) { if (war) { todo.push(needs, mood); each(assign, c => (G.day + c) % 2 === 0 || G.day < 4); } }
  else if (p % 4 === 2) { if (war) { todo.push(orderAttacks); each(c => { if (C[c].stance === 'attack' || C[c].ratio > .85 || rnd() < .25) planOffensive(c); }, c => (G.day + c * 3) % 7 === 0); each(planSea, c => (G.day + c) % 6 === 0); for (const f of G.fleets) if ((G.day + f.id) % 2 === 0) todo.push(() => command(f)); } }
  else { todo.push(homeFront, build, revolts); if (G.fleets.length) todo.push(watch); if (war || G.aid.length) todo.push(helpOut); if (G.auto) todo.push(diplomacy); }
}
/** Complete the running tick. Needed before anything reaches into the game from outside. */
export const finish = () => { while (todo.length) todo.shift()!(); };
export function tick() { finish(); plan(); finish(); }
/** Work on the running tick until a moment in time. True once it is complete. */
export function advance(until: number) { if (!todo.length) plan(); while (todo.length) { todo.shift()!(); if (todo.length && performance.now() > until) return false; } return true; }

// ================================================================ the player's own changes
export const STATS = { act: 1, pool: 1, pop: 1, gdp: 1, ind: 1, bud: 1, tech: 100, stab: 100, exh: 100, nukes: 1, air: 1, ships: 1 }; export type Stat = keyof typeof STATS;
export function setStat(c: number, key: Stat, v: number) {
  const k = C[c]; if (!(key in STATS) || !(v >= 0) || !Number.isFinite(v)) return; if (STATS[key] === 100) v = cl(v, 0, 100);
  if (key === 'air' || key === 'ships') { setForce(c, key === 'ships', v); G.dirty = true; return; } if (key === 'stab') k.stab0 = v;
  if (key === 'pop' || key === 'gdp' || key === 'ind') { const T = { pop, gdp, ind }[key], n = ownsBy[c], old = k[key]; for (let i = 0; i < N; i++) if (owner[i] === c) T[i] = old > 0 ? T[i] * v / old : v / n; }
  if (key === 'act') { k.act0 = v; k.divs = null; const now = G.units.filter(u => u.c === c && u.from === undefined); if (now.length) { const have = now.reduce((s, u) => s + u.men, 0) || 1, n = cl(Math.round(k.nu * v / have), 1, 240), base = now.filter(u => !u.sea); for (const u of now) { u.men *= v / have; u.max = Math.max(u.men, 1); } k.n0 = n; k.per = Math.max(10, v / n); while (now.length < n && base.length) { const u = pick(base); u.men /= 2; u.max = Math.max(u.max / 2, 1); const x = spawn(c, u.cell, u.men); x.org = u.org; now.push(x); base.push(x); } } }
  k[key] = v; G.dirty = true;
}
/** Men in a new division: as many as in the others, and 10,000 at least. */
export const fresh = (c: number) => Math.max(1e4, C[c].act / (divisions(c).reduce((a, b) => a + b, 0) || 1));
/** More or fewer divisions of a kind. At war they take the field at once, at peace the army keeps them for the next one. An army has 240 at most; what goes beyond that makes them larger. */
export function setDivisions(c: number, kind: number, n: number, cell = -1) {
  const k = C[c], have = divisions(c), all = have.reduce((a, b) => a + b, 0), want = Math.max(-have[kind], Math.round(n)); n = Math.min(want, 240 - all); if (!want || !fights(c)) return; const per = want > 0 ? fresh(c) : k.act / all;
  if (k.n0) { const at = cell >= 0 && ctrl[cell] === c ? cell : k.cap >= 0 && ctrl[k.cap] === c ? k.cap : ctrl.indexOf(c); if (at < 0) return; for (let i = 0; i < n; i++) spawn(c, at, per, kind); for (const u of G.units.filter(u => u.c === c && u.k === kind && !u.dead).reverse().slice(0, Math.max(0, -n))) kill(u); sweep(); k.n0 = Math.max(1, k.nu); } else { have[kind] += n; k.divs = have; }
  k.act = Math.max(0, Math.round(k.act + n * per)); k.act0 = Math.max(0, Math.round(k.act0 + n * per)); G.dirty = true; if (want > n) { const { divs } = k; setStat(c, 'act', k.act + (want - n) * per); k.divs = divs; }
}
export function dress(c: number, o: { name?: string; adj?: string; color?: string; flag?: string; leader?: string; ideo?: Ideology }) { const k = C[c]; if (o.name !== undefined) { const n = o.name.trim().slice(0, 40); if (!n) return; k.name = n; k.adj = o.adj || n; } if (o.color) k.color = o.color; if (o.flag) k.flag = o.flag; if (o.leader !== undefined) { k.leader = o.leader.trim().slice(0, 40); k.title = ''; } if (o.ideo && o.ideo !== k.ideo) { k.ideo = o.ideo; for (const x of C) if (x.alive && x !== k) setOpinion(c, x.i, opinion[c * MAX + x.i] + (x.ideo === o.ideo ? 20 : -5)); } G.dirty = true; G.changed.push(-1); }
export function moveCapital(c: number, cell: number) { if (ctrl[cell] === c) { setCapital(c, cell); G.dirty = true; } return ctrl[cell] === c; }
/** Stir a state up or calm it down. */
export function mind(cells: number[], by: number) { for (const i of cells) { unrest[i] = cl(unrest[i] + by, 0, 100); if (by < 0) rest[i] = rest[i] * .4 | 0; } }
export const endOpById = (id: number) => { const o = G.ops.find(o => o.id === id); if (o) { endOp(o); clearOps(); } };

// ================================================================ save and load
const TABLES = { owner, ctrl, owner0, core, rest, colony, value, unrest, since, pop, gdp, ind, town, capOf, works, rad }, raw = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
const pack = (a: ArrayBufferView) => { const b = raw(a); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, unpack = (s: string, to: ArrayBufferView) => { const t = atob(s), b = raw(to); if (t.length !== b.length) throw Error('This save is damaged.'); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); };
export function save() {
  finish(); const { battles, changed, ...g } = G; void battles; void changed;
  return JSON.stringify({ v: 2, n: N, g: { ...g, news: g.news.slice(-150), ops: g.ops.map(o => ({ ...o, prio: [...o.prio] })) }, C: C.map(c => ({ ...c, bloc: null })), tables: Object.fromEntries(Object.entries(TABLES).map(([k, a]) => [k, pack(a)])), opinion: pack(Int8Array.from(opinion)) });
}
export function load(text: string) {
  const d = JSON.parse(text); if (d.v !== 2 || d.n !== N || d.C?.length !== MAX) throw Error('This save is from a different version.'); todo.length = 0; d.tables.rad ??= pack(new Float32Array(N));
  for (const [k, a] of Object.entries(TABLES)) unpack(d.tables[k], a); const o = new Int8Array(opinion.length); unpack(d.opinion, o); opinion.set(o); C.length = 0; flow.clear(); left.clear(); const old = !d.C[0].arms; if (old) for (const c of d.C) { c.arms = arsenal(c.code, d.g.year, c.air, c.ships); c.arms0 = c.arms.slice(); } C.push(...d.C.map((c: Country, i: number) => ({ ...country({ ...blank(i), ...c }, i), ...c }))); Object.assign(G, { fid: 0, fleets: [], skies: [], seas: [], aid: [] }, d.g, { battles: new Map(), changed: [-1], dirty: true }); G.units = G.units.map(unit); for (const x of G.ops) x.prio = new Set(x.prio); if (old) { prices(); for (const c of C) outfit(c); }
  for (const a of at) a.length = 0; for (const u of G.units) if (!u.sea) at[u.cell].push(u); townsOn(G.date0).forEach((n, i) => cityNow[i] = n); setFort(); count(); refresh();
}
