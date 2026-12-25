// Wars, alliances and treaties; the home front with exhaustion and blockades; unrest, uprisings and new nations; and the AI that runs countries on its own.
import { N, cellProv, cities, cityOf, cl, coast, cx, cy, dist, dxw, kmPerQ, nbs, place, provCells, provName } from './geo.ts';
import type { Ideology } from './nations.ts';
import { C, G, MAX, SPARE, adj, allied, alliesOf, andList, at, bestCell, capOf, cellsBy, colony, core, ctrl, dream, emit, fights, frontOf, gdp, ind, isF, isH, nbUnits, nm, opinion, owner, owner0, ownsBy, pick, pop, power, puppets, rad, rest, rnd, seatOf, setCapital, setCtrl, setOpinion, setOwner, sideOf, town, unrest, value, warsOf, wish, works, yearNow, type Country, type Pact, type War } from './state.ts';
import { capture, clearOps, endOp, kill, on, refresh, retreat, spawn, sweep } from './war.ts';

// ================================================================ wars and alliances
export const theWar = (w: War) => (/^World War/.test(w.name) ? '' : 'the ') + w.name, TheWar = (w: War) => theWar(w).replace(/^t/, 'T');
export function leavePact(id: number, c: number, quiet?: boolean) { const p = G.pacts.find(p => p.id === id); if (!p) return; p.m = p.m.filter(x => x !== c); if (!quiet) emit('break', `${nm(c)} leaves ${/^(NATO|CSTO|ANZUS|SEATO|CENTO|Axis)$/.test(p.name) ? '' : 'the '}${p.name}.`, { cell: C[c].cap, who: [c], big: 1 }); if (p.m.length < 2) G.pacts = G.pacts.filter(x => x !== p); G.dirty = true; }
function enter(w: War, c: number, side: number) {
  const m = side ? w.b : w.a, o = side ? w.a : w.b; if (m.includes(c) || o.includes(c) || !fights(c) || C[c].rebel >= 0 || o.some(x => isF(c, x) && x !== c)) return false; for (const p of G.pacts.filter(p => p.m.includes(c) && p.m.some(x => o.includes(x)))) leavePact(p.id, c, true); m.push(c);
  if (!w.rebel && !/^World War/.test(w.name) && w.a.length + w.b.length >= 12 && [w.a, w.b].every(L => L.filter(x => G.majors.includes(x)).length >= 2)) { const n = 1 + (G.date0 > 19140728 ? 1 : 0) + (G.date0 > 19390901 ? 1 : 0) + G.wars.filter(x => x !== w && /^World War/.test(x.name)).length; w.name = 'World War ' + ['I', 'II', 'III', 'IV', 'V'][Math.min(4, n - 1)]; emit('war', `The fighting has become ${w.name}.`, { cell: C[c].cap, who: w.lead.slice(), big: 3, war: w.id }); }
  for (const p of puppets(c)) enter(w, p, side); return true;
}
export function join(w: War, c: number, side: number, quiet?: boolean) { const ok = enter(w, c, side); if (ok) { if (!quiet) emit('join', `${nm(c)} joins ${theWar(w)} on the side of ${nm(w.lead[side])}.`, { cell: C[c].cap, who: [w.lead[side], c], big: 1 }); refresh(); } return ok; }
export function declareWar(a: number, b: number, { allies = false, why = '' }: { allies?: boolean | 'some'; why?: string } = {}): War | null {
  if (a === b || isH(a, b) || !fights(a) || !fights(b)) return null; for (const [x, y] of [[a, b], [b, a]]) if (C[x].lord === y) C[x].lord = -1;
  for (const p of G.pacts.filter(p => p.m.includes(a) && p.m.includes(b))) leavePact(p.id, a, true); for (const w of G.wars.filter(w => sideOf(w, a) >= 0 && sideOf(w, a) === sideOf(w, b))) quit(w, a);
  const w: War = { id: ++G.wid, a: [a], b: [b], lead: [a, b], t0: G.t, cap: G.t, hot: 5, name: `${adj(a)}–${adj(b)} War` }; G.wars.push(w); G.lastWar = G.t; C[a].inf += 14; setOpinion(a, b, -100); emit('war', `${nm(a)} declares war on ${nm(b)}${why ? ': ' + why : ''}.`, { cell: C[b].cap, who: [a, b], big: 2, war: w.id });
  for (const s of [0, 1]) for (const p of puppets(w.lead[s])) enter(w, p, s); if (C[b].lord >= 0) enter(w, C[b].lord, 1); // an overlord and its puppets fight side by side
  if (allies) {
    const A = alliesOf(a), B = alliesOf(b), go = (list: number[], other: number, s: number) => { const j = list.filter(x => x !== a && x !== b && !allied(x, other) && (allies === true || rnd() < (s ? .92 : opinion[x * MAX + b] < -20 ? .5 : .12)) && enter(w, x, s)); if (j.length) emit('join', `${j.length > 3 ? `${j.slice(0, 2).map(nm).join(', ')} and ${j.length - 2} more allies` : andList(j.map(nm))} join${j.length === 1 ? 's' : ''} the war on the side of ${nm(s ? b : a)}.`, { cell: C[j[0]].cap, who: [s ? b : a, ...j], big: 1 }); };
    go(B, a, 1); go(A, b, 0);
  }
  refresh(); return w;
}
/** One country leaves; occupied land stays with whoever holds it until a treaty says otherwise. */
function quit(w: War, c: number) { w.a = w.a.filter(x => x !== c); w.b = w.b.filter(x => x !== c); if (!w.a.length || !w.b.length) G.wars = G.wars.filter(x => x !== w); else for (const s of [0, 1]) if (w.lead[s] === c) w.lead[s] = (s ? w.b : w.a).find(fights) ?? (s ? w.b : w.a)[0]; for (const o of G.ops) if (o.c === c) endOp(o); clearOps(); }
/** 'white' restores the old borders, 'keep' makes the front line the border, a number names the side of the loser: it gives back what it took and loses what is occupied. */
export type Terms = 'white' | 'keep' | number;
function settle(A: number[], B: number[], mode: Terms) {
  const a = new Set(A), b = new Set(B), lost = typeof mode === 'number' ? a.has(mode) ? a : b : null;
  for (let i = 0; i < N; i++) { const o = owner[i], c = ctrl[i]; if (o === c || !(a.has(o) && b.has(c) || b.has(o) && a.has(c))) continue; if (mode === 'white' || lost && !lost.has(o)) setCtrl(i, o); else setOwner(i, c); } tidy();
}
/** Countries without any land are gone. */
export function tidy() {
  for (const c of C) if (c.alive && !ownsBy[c.i] && (c.rebel < 0 || !cellsBy[c.i])) { if (cellsBy[c.i]) for (let i = 0; i < N; i++) if (ctrl[i] === c.i) setCtrl(i, owner[i]); for (const x of C) if (x.lord === c.i) x.lord = -1; c.lord = -1; const known = c.rebel < 0 && G.t - c.fell > 1, cell = c.cap; c.alive = false; c.out = true; for (const w of warsOf(c.i)) quit(w, c.i); for (const u of G.units) if (u.c === c.i) kill(u); for (const p of G.pacts) p.m = p.m.filter(x => x !== c.i); if (known) emit('gone', `${nm(c.i)} is wiped off the map.`, { cell, who: [cell >= 0 ? ctrl[cell] : c.i, c.i], big: 2 }); if (c.cap >= 0) setCapital(c.i, -1); c.rebel = c.cause = -1; }
  G.pacts = G.pacts.filter(p => p.m.length > 1); sweep(); for (const c of C) if (fights(c.i) && (c.cap < 0 || owner[c.cap] !== c.i && c.rebel < 0)) { const b = bestCell(c.i); if (b >= 0) setCapital(c.i, b); }
}
export function closeWar(w: War) { G.wars = G.wars.filter(x => x !== w); for (const o of G.ops) if (sideOf(w, o.c) >= 0 && !warsOf(o.c).length) endOp(o); clearOps(); }
/** Set by the page: does the player want to settle a decided war at the conference table? */
export const table = { host: null as (() => boolean) | null }; const hosted = () => !G.auto && !!table.host?.();
export function endWar(w: War, mode: Terms = 'keep', text?: string) {
  closeWar(w); settle(w.a, w.b, mode);
  emit('peace', text || (mode === 'white' ? `${TheWar(w)} ends. The old borders are restored.` : typeof mode === 'number' ? `${TheWar(w)} ends in defeat for ${nm(mode)}.` : `${TheWar(w)} ends. Both sides keep what they hold.`), { cell: C[w.lead[1]].cap, who: [...w.lead], big: 2 }); refresh();
}
export function peace(a: number, b: number, mode: Terms) { let n = 0; for (const w of G.wars.slice()) { const s = sideOf(w, a), t = sideOf(w, b); if (s < 0 || t < 0 || s === t) continue; n++; if (w.rebel) rebellionEnds(w, mode !== 'white'); else if (w.lead.includes(a) && w.lead.includes(b) || w.a.length + w.b.length === 2) endWar(w, mode); else { settle([a], s ? w.a : w.b, mode); quit(w, a); emit('peace', `${nm(a)} signs a separate peace and leaves ${theWar(w)}.`, { cell: C[a].cap, who: [a], big: 1 }); refresh(); } } return n; }
export function ally(a: number, b: number, name?: string): Pact | null {
  if (a === b || allied(a, b) || !fights(a) || !fights(b)) return null; for (const w of G.wars.slice()) { const s = sideOf(w, a), t = sideOf(w, b); if (s >= 0 && t >= 0 && s !== t) peace(a, b, 'keep'); }
  let p = G.pacts.find(p => p.made && (p.m.includes(a) || p.m.includes(b))); if (p) { const x = p.m.includes(a) ? b : a; p.m.push(x); emit('ally', `${nm(x)} joins the ${p.name}.`, { cell: C[x].cap, who: [x, ...p.m.filter(y => y !== x).slice(0, 4)], big: 1 }); } else { p = { id: ++G.pid, name: name || `${adj(a)}–${adj(b)} Pact`, m: [a, b], made: true }; G.pacts.push(p); emit('ally', `${nm(a)} and ${nm(b)} form an alliance.`, { cell: C[a].cap, who: [a, b], big: 1 }); }
  setOpinion(a, b, 60); for (const w of G.wars) { const s = sideOf(w, a), t = sideOf(w, b); if (s >= 0 && t < 0 && G.auto && rnd() < .5) enter(w, b, s); } refresh(); return p;
}

// ================================================================ falling and rising
const worth = (i: number) => value[i] * (colony[i] ? .1 : 1); // land overseas matters less to a government's will to fight
/** A fallen country returns when friends free its capital or an important town. */
export function liberate(o: number, by: number, i: number) {
  const k = C[o]; if (!k.out || !k.alive || !(capOf[i] === o || value[i] > 1.6 || ownsBy[o] < 15)) return false; k.out = false; k.back = G.t; k.claim = .01; k.exh = 15; k.nu = 0; k.sur = 0; for (let j = 0; j < N; j++) if (owner[j] === o && isF(by, ctrl[j])) setCtrl(j, o);
  const men = cl(k.pop * 1500, 2000, 6e4), n = cl(Math.round(men / 9000), 1, 6); k.act = men; k.per = men / n; k.n0 = 12; for (let j = 0; j < n; j++) spawn(o, i, men / n).org = .6; emit('free', `${place(i)} is free. ${nm(o)} returns to the war at the side of ${nm(by)}.`, { cell: i, who: [o, by], big: 2 }); return true;
}
export function capitulate(c: number, by?: number) {
  const k = C[c]; if (k.out) return; for (const w of G.wars.filter(w => w.rebel && w.lead[1] === c)) rebellionEnds(w, true); if (k.out || !k.alive) return;
  const W = warsOf(c), foes = [...new Set(W.flatMap(w => sideOf(w, c) ? w.a : w.b))].filter(x => fights(x) && C[x].rebel < 0); if (!foes.length) return; const wasCap = k.cap >= 0 ? k.cap : ctrl.indexOf(c);
  if (by === undefined || !foes.includes(by)) { const took = new Float32Array(MAX); for (let i = 0; i < N; i++) if (owner[i] === c) took[ctrl[i]] += worth(i) / 10; if (wasCap >= 0) took[ctrl[wasCap]] += 6; const score = (x: number) => (took[x] + .5) * Math.sqrt(power(C[x]) + 1); by = foes.sort((a, b) => score(b) - score(a))[0]; } // whoever did most of it
  const days = Math.max(1, Math.round(G.t - Math.min(...W.map(w => w.t0)))); let souls = 0; for (let i = 0; i < N; i++) if (ctrl[i] === c && owner[i] === c && colony[i]) souls += pop[i];
  const flee = k.back < 0 && souls > 1.5 && W.some(w => (sideOf(w, c) ? w.b : w.a).some(x => x !== c && fights(x))); // allies are still fighting: the government sails overseas and fights on
  k.fell = G.t; const again = !flee && k.falls > 0; if (!flee) { k.out = true; k.falls++; }
  for (const u of G.units) if (u.c === c && !(flee && !u.sea && colony[u.cell])) kill(u); sweep(); k.act = Math.round(k.act0 * .08);
  // nations inside a falling empire take their chance
  if (!flee && !hosted()) for (const g of nations(c, i => ctrl[i] === c && unrest[i] > 52)) if (g.cells.length > 2) free(g.c, g.cells, 'collapses');
  const q: [number, number][] = [], mine = new Set<number>(); for (let i = 0; i < N; i++) if (ctrl[i] === c && !(flee && colony[i])) mine.add(i); for (const i of mine) for (const j of nbs[i]) if (foes.includes(ctrl[j])) { q.push([i, ctrl[j]]); break; } // land goes to whichever victor is closest
  for (let h = 0; h < q.length; h++) { const [i, to] = q[h]; if (!mine.delete(i)) continue; setCtrl(i, foes.includes(owner[i]) ? owner[i] : to); for (const j of nbs[i]) if (mine.has(j)) q.push([j, to]); } for (const i of mine) setCtrl(i, foes.includes(owner[i]) ? owner[i] : by);
  if (flee) { const seat = bestCell(c); setCapital(c, seat); k.back = G.t; k.claim = 0; for (let i = 0; i < N; i++) if (ctrl[i] === c) k.claim += worth(i); }
  emit('capit', flee ? `${nm(c)} falls to ${nm(by)} after ${days} days of war. Its government fights on from ${seatOf(c)}.` : again ? `${nm(by)} occupies ${nm(c)} once more.` : `${nm(c)} capitulates to ${nm(by)} after ${days} day${days > 1 ? 's' : ''} of war.`, { cell: wasCap, who: [by, c], big: again ? 1 : 3 });
  for (const w of W) {
    const s = sideOf(w, c); if (s < 0 || w.over !== undefined) continue; const m = s ? w.b : w.a, o = s ? w.a : w.b, might = (L: number[]) => L.reduce((n, x) => n + (C[x].out ? 0 : power(C[x])), 0); if (!(m.every(x => C[x].out) || C[w.lead[s]].out && might(m) < might(o) * .3 && !m.some(x => !C[x].out && G.majors.includes(x)))) { if (C[w.lead[s]].out) w.lead[s] = m.filter(fights).sort((x, y) => power(C[y]) - power(C[x]))[0]; continue; }
    if (hosted()) w.over = s; else { G.wars = G.wars.filter(x => x !== w); const all = new Set(m); for (let i = 0; i < N; i++) if (all.has(owner[i]) && o.includes(ctrl[i]) || all.has(ctrl[i]) && o.includes(owner[i])) setOwner(i, ctrl[i]); for (const x of o) { C[x].inf += 6; C[x].cool = G.t + 25; } } const L = o.filter(fights).sort((x, y) => power(C[y]) - power(C[x])), best = /^World War/.test(w.name) ? L[0] : fights(w.lead[1 - s]) ? w.lead[1 - s] : by; emit('victory', `${nm(best)} ${L.length > 1 ? 'and its allies win' : 'wins'} ${theWar(w)}.`, { cell: wasCap, who: [best, c], big: 3 });
  }
  for (const o of G.ops) if (o.c === c) endOp(o); clearOps(); tidy(); refresh();
}
export function annex(a: number, b: number) { if (a === b || !fights(a) || !C[b].alive) return; const seat = C[b].cap; for (let i = 0; i < N; i++) if (ctrl[i] === b || owner[i] === b) { setCtrl(i, a); setOwner(i, a); } for (const u of G.units) if (u.c === b) kill(u); sweep(); emit('annex', `${nm(a)} annexes ${nm(b)}.`, { cell: seat, who: [a, b], big: 3 }); C[b].fell = G.t; tidy(); refresh(); }
/** Hand land to countries, waking up those that were gone. */
export function hand(M: Map<number, number[]>) {
  const fresh = new Set([...M.keys()].filter(c => !fights(c))); for (const c of fresh) wake(c, ctrl[M.get(c)![0]]); for (const [c, cells] of M) for (const i of cells) { setCtrl(i, c); setOwner(i, c); } for (const [c, cells] of M) for (const i of cells) for (const u of at[i].slice()) if (!isF(u.c, c)) retreat(u); sweep();
  for (const c of M.keys()) { const k = C[c]; if (k.act0 < 500) k.act0 = Math.round(cl(k.pop * 2500, 500, 5e5)); if (fresh.has(c)) { k.act = Math.round(k.act0); settleSeat(c); } if (k.cap < 0 || ctrl[k.cap] !== c) { const b = bestCell(c); if (b >= 0) setCapital(c, b); } } tidy(); refresh();
}
export function give(c: number, cells: number[]) { if (cells.length) hand(new Map([[c, cells]])); }
/** Move the front by hand: a country takes ground as if it had fought for it, and goes to war with the holder if it was at peace. */
export function occupy(c: number, cells: number[]) { for (const h of new Set(cells.map(i => ctrl[i]))) if (!isF(c, h) && !isH(c, h)) declareWar(c, h); for (const i of cells) if (isH(c, ctrl[i])) capture(i, c, true); sweep(); refresh(); }
/** A nation starts (again) with the means of the country it leaves. */
function wake(c: number, from: number) { const k = C[c], h = C[from]; if (!k.alive) { k.tech = Math.round(cl(h.tech * .88, 12, 95)); k.stab = k.stab0 = 58; k.act = k.act0 = k.pool = k.air = k.ships = k.sea = k.nukes = k.bud = 0; k.loss = k.loss1 = 0; k.home = 0; } k.alive = true; k.out = false; k.falls = 0; k.exh = 0; k.blk = 0; k.back = -1; k.nu = k.n0 = 0; k.rebel = k.cause = -1; k.sur = k.lost = 0; k.mor = 1; }
/** A new country rules from its natural capital if it holds it. */
function settleSeat(c: number) { const k = C[c], i = k.seat >= 0 ? cities[k.seat].cell : -1; if (i >= 0 && ctrl[i] === c && k.cap !== i) { setCapital(c, i); k.capCity = k.seat; } }
/** Nations that could be set free on the land of a country, biggest first. */
export function nations(c: number, only: (i: number) => boolean = () => true) { const m = new Map<number, number[]>(); for (let i = 0; i < N; i++) if (owner[i] === c && core[i] !== c && !fights(core[i]) && only(i)) (m.get(core[i]) || m.set(core[i], []).get(core[i])!).push(i); return [...m].map(([c, cells]) => ({ c, cells })).sort((a, b) => b.cells.length - a.cells.length); }
export function free(c: number, cells: number[], how = '') { if (!cells.length) return; const from = owner[cells[0]]; give(c, cells); C[c].home = cells.length; settleSeat(c); for (const i of cells) unrest[i] = 12; setOpinion(c, from, -30); emit('independence', how ? `${nm(c)} declares independence as ${nm(from)} ${how}.` : `${nm(from)} grants independence to ${nm(c)}.`, { cell: C[c].cap, who: [c, from], big: 2 }); }
export function restore(c: number) { const mine: number[] = []; for (let i = 0; i < N; i++) if (owner0[i] === c) mine.push(i); if (!mine.length) for (let i = 0; i < N; i++) if (core[i] === c) mine.push(i); if (!mine.length) return; give(c, mine); C[c].act = Math.max(C[c].act, Math.round(C[c].act0 * .4)); emit('restore', `${nm(c)} is restored to its original borders.`, { cell: C[c].cap, who: [c], big: 2 }); }
/** A free slot for a nation made in play. */
export function slot(not: number[] = []) { for (let i = SPARE; i < MAX; i++) if (!C[i].alive && !ownsBy[i] && !cellsBy[i] && !not.includes(i)) return i; return -1; }
export interface Founding { name: string; adj?: string; color: string; flag: string; ideo?: Ideology; leader?: string }
export function found(o: Founding, cells: number[]): number { const c = slot(); if (c < 0 || !cells.length) return -1; const from = ctrl[cells[0]]; style(c, o); C[c].made = true; give(c, cells); C[c].home = cells.length; for (const i of cells) { core[i] = c; unrest[i] = 10; } emit('founded', `A new nation is born: ${nm(c)}.`, { cell: C[c].cap, who: [c, from], big: 2 }); return c; }
export function style(c: number, o: Founding) { const k = C[c]; k.alive = false; k.seat = k.lord = -1; k.name = o.name; k.adj = o.adj || o.name; k.color = o.color; k.flag = o.flag; k.ideo = o.ideo || 'democracy'; k.leader = o.leader || ''; k.title = ''; k.agg = .3; for (let b = 0; b < MAX; b++) setOpinion(c, b, 0); }
export function disarm(c: number) { const k = C[c]; k.act = k.act0 = Math.round(k.act0 * .25); k.air = Math.round(k.air * .15); k.ships = Math.round(k.ships * .2); k.sea *= .2; k.nukes = 0; emit('disarm', `${nm(c)} is disarmed.`, { cell: k.cap, who: [c], big: 1 }); }
/** A nuclear strike. Whatever stands within 80 km is wiped out, the economy there is gone for good, fallout drifts east, and the shock can make a country give up. */
export function nuke(c: number, cell: number) {
  const k = C[c]; if (k.nukes < 1) return false; k.nukes--; const d = ctrl[cell], h = C[d], own = owner[cell] === d ? 1 : .25, was = h.gdp, s = kmPerQ(cy[cell]); let dead = 0, gone = 0;
  for (let i = 0; i < N; i++) {
    const x = dxw(cx[i] - cx[cell]) * s, y = (cy[i] - cy[cell]) * s, km = Math.hypot(x, y); if (km > 500 && i !== cell) continue; const core = i === cell || km < 80, f = i === cell ? .08 : core ? .35 : km < 170 ? .8 : 1; rad[i] = Math.max(rad[i], cl(1.3 - Math.hypot(x > 0 ? x / 3.2 : x, y) / 100, cellProv[i] === cellProv[cell] ? .4 : 0, 1)); if (f === 1) continue;
    const o = C[owner[i]], g = gdp[i] * (1 - f), w = ind[i] * (1 - f), p = Math.min(pop[i] * .8, i === cell ? town[i] * 3.5e-4 + pop[i] * .1 : pop[i] * (core ? .07 : .01)); if (o.gdp > 0) o.bud *= cl(1 - g / o.gdp, 0, 1); o.gdp = Math.max(0, o.gdp - g); o.ind = Math.max(0, o.ind - w); o.pop = Math.max(.001, o.pop - p); gdp[i] -= g; ind[i] -= w; pop[i] -= p; dead += p * 1e6; works[i] = 0; town[i] *= i === cell ? .5 : core ? .85 : 1; value[i] = capOf[i] >= 0 ? 7 + (value[i] - 7) * f : value[i] * f;
    for (const u of at[i].slice()) { const l = core ? u.men : u.men * .55; u.men -= l; C[u.c].loss += l; dead += l; u.org *= .2; if (u.men < u.max * .2) { kill(u); gone++; } }
  } sweep();
  const q = cityOf[cell]; h.shock = Math.min(1.2, h.shock + own * ((was > 0 ? 1.6 * (was - h.gdp) / was : 0) + (capOf[cell] === d ? .2 : 0) + (q >= 0 && cities[q].pop >= 900 ? .07 : .02))); h.stab = cl(h.stab - 8 - 20 * own, 0, 100); h.stab0 = Math.max(10, h.stab0 - 9 * own); h.exh = cl(h.exh + 8 + 20 * own, 0, 100); k.inf += 60; G.nukes.push({ cell, t: G.t }); G.changed.push(cell); G.dirty = true;
  emit('nuke', `${nm(c)} launches a nuclear strike on ${place(cell)}. About ${(Math.max(1, Math.round(dead / 1000)) * 1000).toLocaleString('en-US')} people are killed${gone ? ` and ${gone} division${gone > 1 ? 's' : ''} wiped out` : ''}.`, { cell, who: [c, d], big: 3 });
  if (G.auto && C[d].nukes > 0 && d !== c && rnd() < .8) G.reply = { t: G.t + 1, a: d, b: c }; return true;
}

// ================================================================ unrest, uprisings and new nations
/** Where the anger in a cell is heading, 0 to 100. */
function anger(i: number) {
  const h = ctrl[i], k = C[h], d = dream(i); if (k.rebel >= 0) return 10; let a = (100 - k.stab) * .22 + k.exh * .2 + k.blk * 6 + rad[i] * 20 + Math.max(0, 32 - k.stab) * 1.3;
  if (d >= 0) { a += wish(i) * .85 + (owner[i] !== h && !isF(h, d) ? 14 : 0) + (colony[i] ? 4 : 0); for (const j of nbs[i]) if (C[ctrl[j]].rebel >= 0) { a += 14; break; } }
  return cl(a - Math.min(24, nbUnits(i) * 3), 0, 100);
}
export function calmStart() { for (let i = 0; i < N; i++) unrest[i] = cl(anger(i) + rnd() * 10 - 6, 0, 100); }
/** An eighth of the map each tick, so every cell once in two days. */
export function stir(part: number) { for (let i = part; i < N; i += 8) { const a = anger(i); unrest[i] += (a - unrest[i]) * (a > unrest[i] ? .028 : .02); if (rad[i]) rad[i] = rad[i] < .02 ? 0 : rad[i] * .995; } }
export const mean = (cells: number[]) => { let s = 0; for (const i of cells) s += unrest[i]; return cells.length ? s / cells.length : 0; };
const HUE = ['#c2703d', '#8a9a3b', '#3f8f8a', '#7a6bb0', '#b0567a', '#c9a227', '#5b7fb5', '#9c5b4a', '#5f9a5a', '#a8763e'];
/** People of a state take up arms. Returns the country that now fights for them, or -1. */
export function uprising(i: number, sparked = false): number {
  const h = ctrl[i]; if (C[h].rebel >= 0) return -1; const cause = dream(i), same = (p: number) => provCells[p].filter(j => ctrl[j] === h && dream(j) === cause), cells = same(cellProv[i]), seen = new Set([cellProv[i]]);
  for (let n = 0, q = cells.slice(); n < 5 && q.length && cells.length < 60;) { const j = q.shift()!; for (const k of nbs[j]) { const p = cellProv[k]; if (seen.has(p) || n >= 5) continue; seen.add(p); const L = same(p); if (L.length && cause >= 0 && mean(L) > 66) { cells.push(...L); q.push(...L); n++; } } } // the next states over join if they feel the same
  const joinsWar = cause >= 0 && C[cause].alive && isH(cause, h), risen = cause >= 0 && !joinsWar && !fights(cause); let f = joinsWar || risen ? cause : -1;
  if (f < 0) { f = slot(); if (f < 0) return -1; const c = cause >= 0 ? C[cause] : null, name = provName(i).replace(/ (Province|Oblast|Region|State|Voivodeship|Governorate|County|Krai)$/, ''); style(f, c ? { name: `${c.adj} partisans`, adj: c.adj, color: c.color, flag: c.flag, ideo: c.ideo } : { name: `Republic of ${name}`, adj: name, color: HUE[f % HUE.length], flag: `h:${HUE[f % HUE.length]},#fff,${HUE[(f * 7 + 3) % HUE.length]};s:#222,.5,.5,.14` }); C[f].made = true; }
  const k = C[f], souls = cells.reduce((s, j) => s + pop[j], 0) * 1e6, men = cl(souls * .0065 * (.6 + mean(cells) / 160) * (sparked ? 1.25 : 1), 3500, 140000), n = cl(Math.round((men / 1000) ** .7), 2, 24), fresh = !joinsWar && (!k.alive || k.out), already = k.rebel >= 0;
  // the resistance of an occupied country fights on without a government: that one is not woken up
  if (fresh) { wake(f, h); k.back = G.t; k.claim = .01; } let w = G.wars.find(w => w.rebel && w.lead[0] === f && w.lead[1] === h);
  if (!isH(f, h)) { G.wars.push(w = { id: ++G.wid, name: `${adj(f)} Uprising`, a: [f], b: [h], lead: [f, h], t0: G.t, cap: G.t, hot: 5, rebel: true, cells: [] }); if (!already) k.rebel = h; k.cause = risen ? -1 : cause; setOpinion(f, h, -100); } w?.cells?.push(...cells);
  k.per = men / n; k.pool += souls * .012; k.act += men; k.act0 = Math.max(k.act0, k.act); k.n0 = Math.max(k.n0, n); for (const j of cells) setCtrl(j, f); refresh(); for (const j of cells) { unrest[j] = 20; for (const u of at[j].slice()) if (!isF(u.c, f)) retreat(u); } sweep();
  const spots = cells.slice().sort((a, b) => value[b] - value[a]); for (let j = 0; j < n; j++) { const u = spawn(f, spots[j % spots.length], men / n); u.org = .8; u.ent = .35; } if (!joinsWar && (k.cap < 0 || ctrl[k.cap] !== f)) { setCapital(f, bestCell(f, cells)); settleSeat(f); }
  C[h].stab = cl(C[h].stab - 2.5, 0, 100); refresh(); G.riots.push({ cell: i, t: G.t, big: 2, by: h });
  emit('uprising', joinsWar && !w ? `${adj(f)} partisans seize ${place(spots[0])} behind the ${adj(h)} lines.` : cause >= 0 && !risen ? `Uprising in ${provName(i)}: ${adj(cause)} partisans take up arms against ${nm(h)}.` : `Uprising in ${provName(i)}! Rebels proclaim ${nm(f)} and fight ${nm(h)} for independence.`, { cell: spots[0], who: [f, h], big: 2 }); return f;
}
function rebellionEnds(w: War, won: boolean) {
  const [f, h] = w.lead, k = C[f], cells: number[] = [], mine = new Set(w.cells), claim = k.cause >= 0 ? k.cause : f; // they keep what is theirs and hand the rest back
  for (let i = 0; i < N; i++) if (ctrl[i] === f && owner[i] === h) { if (!won || k.cause < 0 && k.made || mine.has(i) || core[i] === claim || owner0[i] === claim) cells.push(i); else setCtrl(i, h); } G.wars = G.wars.filter(x => x !== w); if (won && !cells.length && ownsBy[f] < 1) won = false; const more = G.wars.some(x => x.rebel && x.lead[0] === f);
  if (won) {
    const to = k.cause >= 0 && fights(k.cause) ? k.cause : f; for (const i of cells) { setOwner(i, to); setCtrl(i, to); core[i] = to; unrest[i] = 14; } C[h].stab = cl(C[h].stab - 6, 0, 100); for (let i = 0; i < N; i++) if (ctrl[i] === h && dream(i) >= 0) unrest[i] = Math.min(100, unrest[i] + 7); // others take heart
    if (to === f) { settleSeat(f); if (!more) k.rebel = -1; k.stab = k.stab0 = 60; k.back = -1; k.home = ownsBy[f]; k.cool = G.t + 120; k.act0 = Math.max(k.act0, Math.round(k.pop * 3000)); emit('independence', `${nm(f)} wins its independence from ${nm(h)}.`, { cell: k.cap, who: [f, h], big: 3 }); }
    else emit('independence', `After a successful uprising, ${provName(cells[0])} leaves ${nm(h)} and joins ${nm(to)}.`, { cell: k.cap, who: [to, h], big: 2 });
  } else { for (const i of cells) setCtrl(i, h); for (const i of w.cells || []) { unrest[i] = Math.min(unrest[i], 42); rest[i] = rest[i] * .85 | 0; } if (!more) { for (const u of G.units) if (u.c === f) kill(u); if (ownsBy[f]) { k.out = !cellsBy[f]; k.rebel = -1; } } emit('quelled', `${adj(h)} troops crush the uprising in ${w.cells?.length ? provName(w.cells[0]) : place(k.cap)}.`, { cell: w.cells?.[0] ?? -1, who: [h, f], big: 1 }); }
  sweep(); tidy(); refresh();
}
/** Riots and uprisings of their own accord, and how running rebellions end. */
export function revolts() {
  G.riots = G.riots.filter(r => G.t - r.t < 12);
  for (const w of G.wars.filter(w => w.rebel)) { if (!G.wars.includes(w)) continue; const [f, h] = w.lead, age = G.t - w.t0, k = C[h]; if (!cellsBy[f]) { rebellionEnds(w, false); continue; } let held = 0; for (const i of w.cells || []) if (ctrl[i] === f) held++; if (age > 45 && held >= (w.cells?.length || 1) * .5 && rnd() < .004 + .022 * k.exh / 100 + .016 * (1 - k.stab / 100) + (colony[w.cells?.[0] ?? 0] ? .006 : 0) + (age > 240 ? .02 : 0)) rebellionEnds(w, true); }
  if (!G.revolts) return;
  for (const c of C) if (fights(c.i) && c.rebel < 0 && c.stab < 14 && rnd() < .03) { const g = nations(c.i, i => unrest[i] > 62).filter(g => g.cells.length > 2).sort((a, b) => mean(b.cells) - mean(a.cells))[0]; if (g) free(g.c, g.cells, 'loses its grip'); } // empires that lose all authority fall apart without a shot
  let quiet = G.t - (G.riots.filter(r => r.big > 1).at(-1)?.t ?? -99) > 5;
  for (let p = G.day % 16; p < provCells.length; p += 16) {
    const all = provCells[p]; if (!all.length) continue; const h = ctrl[pick(all)], cells = all.filter(i => ctrl[i] === h); if (C[h].rebel >= 0) continue; const u = mean(cells); if (u < 60) continue; const i = cells.reduce((a, j) => value[j] > value[a] ? j : a, cells[0]);
    if (quiet && u > 76 && rnd() < ((u - 76) / 24) ** 1.3 * .035) { if (uprising(i) >= 0) quiet = false; continue; }
    if (rnd() < ((u - 60) / 40) ** 1.5 * .05) { const d = dream(i), big = town[i] > 400 || rnd() < .12 ? 1 : 0; G.riots.push({ cell: i, t: G.t, big: 0, by: h }); if (C[h].stab > 5) C[h].stab -= owner[i] === h && !colony[i] ? .4 : .05; for (const j of cells) unrest[j] = Math.min(100, unrest[j] + 3); emit('riot', d >= 0 ? pick([`Riots in ${place(i)} against ${adj(h)} rule.`, `Crowds in ${place(i)} demand ${d === core[i] && !fights(d) ? 'independence' : `a return to ${nm(d)}`}.`, `Strikes and street fighting in ${place(i)}.`]) : pick([`Hunger riots in ${place(i)}.`, `Protesters fill the streets of ${place(i)}.`]), { cell: i, who: [h], big }); }
  }
}

// ================================================================ the home front: will to fight, blockades, recruits
export function homeFront() {
  const own = new Float32Array(MAX), held = new Float32Array(MAX), here = new Float32Array(MAX), wet = new Float32Array(MAX), heat = new Float32Array(MAX), souls = new Float32Array(MAX), sum = new Float64Array(MAX);
  for (let i = 0; i < N; i++) { const o = owner[i], h = ctrl[i], v = worth(i); own[o] += v; if (isF(o, h)) held[o] += v; here[h] += v; if (coast[i]) wet[h] += v; heat[h] += unrest[i] * pop[i]; souls[h] += pop[i]; } for (const u of G.units) sum[u.c] += u.men;
  for (const c of C) {
    if (!c.alive) continue; const i = c.i; c.shock = Math.max(0, c.shock - .0012); c.heat = souls[i] ? heat[i] / souls[i] : 0; c.stab = cl(c.stab + (c.stab0 - .3 * c.exh - 10 * c.blk - .2 * Math.max(0, c.heat - 25) - 18 * c.lost - c.stab) * .012, 0, 100);
    if (c.out && c.nw && here[i] > own[i] * .35) { c.out = false; c.back = G.t; c.claim = here[i]; c.exh = 20; c.sur = 0; const seat = bestCell(i); if (c.cap < 0) setCapital(i, seat); emit('free', `${nm(i)} throws off the occupation and returns to the war.`, { cell: seat, who: [i], big: 2 }); }
    if (!c.nw || c.out) { c.exh = Math.max(0, c.exh - .12); c.blk = Math.max(0, c.blk - .05); if (!c.out) { const d = Math.min(c.pool, Math.round((c.act0 - c.act) * .004)); c.act += d; c.pool -= d; c.mor = Math.min(1, c.mor + .004); c.lost = c.sur = 0; } continue; }
    c.act = Math.round(sum[i]); const rebel = c.rebel >= 0, base = c.back >= 0 ? c.claim : own[i], got = c.back >= 0 ? here[i] : held[i]; c.claim = Math.max(c.claim, c.back >= 0 ? here[i] : 0); c.lost = base > 0 ? cl(1 - got / base, 0, 1) : 1; if (c.back >= 0 && held[i] > own[i] * .55 && !rebel) c.back = -1;
    // enemy fleets against our own and our friends'
    let ours = 10, foe = 0; for (const d of C) if (d.sea) { if (isF(i, d.i)) ours += d.sea * (d.fleet === 'guard' ? 1.6 : d.fleet === 'blockade' ? .7 : 1); else if (isH(i, d.i) && d.fleet !== 'guard') foe += d.sea * (d.fleet === 'blockade' ? 1.5 : 1) * (d.sea > 150 || c.cap >= 0 && d.cap >= 0 && dist(c.cap, d.cap) < 3500 ? 1 : .25); }
    const grip = here[i] && wet[i] && foe > 15 ? cl((foe / ours - 1.2) / 1.8, 0, 1) * (.45 + .55 * wet[i] / here[i]) : 0; c.blk += cl(grip - c.blk, -.06, .04); if (c.blk > .4 && !c.choked && !rebel) { c.choked = true; const by = C.filter(d => isH(i, d.i)).sort((a, b) => b.sea - a.sea)[0]; emit('blockade', `${adj(by.i)} warships blockade ${nm(i)}.`, { cell: c.cap, who: [by.i, i], big: 1 }); } else if (c.blk < .2) c.choked = false;
    const lossNow = c.loss - c.loss1; c.loss1 = c.loss; c.exh = cl(c.exh + (.03 + .05 * c.blk + .05 * c.lost + 45 * lossNow / (c.act0 * 2 + c.pop * 1.5e4 + 1e4)) * (c.ideo === 'democracy' ? 1.12 : c.ideo === 'communism' || c.ideo === 'fascism' ? .85 : 1) * (rebel ? .4 : 1), 0, 100);
    const gone = c.back < 0 && c.cap >= 0 && !isF(i, ctrl[c.cap]), lim = .58 + .34 * c.stab / 100 - .16 * c.exh / 100 - (gone ? .12 : 0) - (sum[i] < c.act0 * .1 ? .25 : 0), broken = c.lost + c.shock; c.sur = rebel ? 0 : cl(broken / Math.max(.1, lim), 0, 1); c.mor = cl(1 - .3 * cl(c.loss / (c.act0 * 2 + 1), 0, 1) - .22 * c.sur - .16 * c.exh / 100, .5, 1);
    if (!rebel && (broken > 0 && broken >= lim || !cellsBy[i])) { capitulate(i); continue; }
    if (c.exh > 97 && !rebel && c.back < 0 && rnd() < .02) { if (c.lost > .04 || G.majors.includes(i)) collapse(i); else for (const w of warsOf(i)) if (!w.rebel) peace(i, w.lead[1 - sideOf(w, i)], 'keep'); continue; }
    c.mob += rebel ? souls[i] * 45 : (c.act0 * .003 * cl(.45 + Math.log10(1 + c.ind * (1 - c.lost)) / 3.4, .45, 1.6) + Math.min(c.res, c.act0 * 5) * .005) * (1 - .6 * c.blk) * (1 + 1.6 * c.lost) * Math.max(.15, 1 - c.lost); // an invaded country calls up everyone it can
    const per = c.per || 5000;
    for (let more = 0; more < 3 && c.mob > per && c.pool > per && c.nu < Math.min(200, c.n0 * 1.4 + 3); more++) { let b = -1; for (let n = 0, s = 0; n < 40; n++) { const j = n ? rnd() * N | 0 : c.cap; if (j >= 0 && ctrl[j] === i && (!frontOf[j] || rebel) && value[j] > s && (rebel || c.bloc && c.bloc.list[on(c.bloc, j)]?.src)) { s = value[j]; b = j; } } if (b >= 0) { const u = spawn(i, b, per); u.org = .5; c.pool -= per; } c.mob -= per; }
  }
  for (const u of G.units) if (!u.sea && rad[u.cell] > .03) { const r = rad[u.cell], l = u.men * r * .06; u.men -= l; C[u.c].loss += l; u.org = Math.max(0, u.org - r * .12); if (u.men < u.max * .15) kill(u); } sweep(); // fallout wears down whoever stands in it
  for (const u of G.units) if (u.men < u.max && rad[u.cell] < .1 && u.sup > .6 && u.tgt < 0 && !u.sea) { const k = C[u.c], a = Math.min(u.max - u.men, u.max * .018 * (1 - .6 * k.blk), k.pool); u.men += a; k.pool -= a; }
}
/** A country that can no longer bear the war: the government falls and the next one asks for peace, giving up what is lost. */
function collapse(c: number) {
  const k = C[c], W = warsOf(c).filter(w => !w.rebel); if (!W.length) return; const old = k.ideo; if (old !== 'democracy' && old !== 'communism') k.ideo = yearNow() > 1917 && rnd() < .3 ? 'communism' : 'democracy'; k.exh = 55; k.stab0 = Math.max(20, k.stab0 - 8); k.cool = G.t + 400;
  emit('collapse', `Exhausted by war, ${nm(c)} collapses into revolution. The new government asks for peace.`, { cell: k.cap, who: [c], big: 3 });
  for (const w of W) { if (!G.wars.includes(w)) continue; const s = sideOf(w, c), m = s ? w.b : w.a, o = s ? w.a : w.b, rest = m.filter(x => x !== c && fights(x)).reduce((n, x) => n + power(C[x]), 0); if (w.lead[s] === c && rest < o.filter(fights).reduce((n, x) => n + power(C[x]), 0) * .35) { if (hosted()) w.over = s; else endWar(w, c); } else { settle([c], o, c); quit(w, c); emit('peace', `${nm(c)} leaves ${theWar(w)}.`, { cell: k.cap, who: [c], big: 2 }); refresh(); } }
}

// ================================================================ AI auto-war: threats, factions, declarations
const landNear = new Map<number, Set<number>>(); let nearDay = -99;
function neighbours() { if (G.day - nearDay < 6 && G.day >= nearDay) return; nearDay = G.day; landNear.clear(); for (let i = 0; i < N; i++) for (const j of nbs[i]) { const a = ctrl[i], b = ctrl[j]; if (a !== b) (landNear.get(a) || landNear.set(a, new Set()).get(a)!).add(b); } }
const TEMPER: Record<Ideology, number> = { fascism: .22, communism: .06, autocracy: 0, theocracy: 0, monarchy: -.02, democracy: -.3 };
export function diplomacy() {
  if (G.reply && G.t >= G.reply.t) { const r = G.reply; G.reply = null; if (C[r.a].nukes > 0 && C[r.b].alive && C[r.b].cap >= 0) nuke(r.a, C[r.b].cap); }
  G.tension = Math.min(1, G.tension + .0035); neighbours(); const live = C.filter(c => fights(c.i) && c.rebel < 0 && c.cap >= 0), max = 3 + Math.floor(G.tension * 7) + (G.year < 1946 ? 1 : 0), near = (a: number) => landNear.get(a) || new Set<number>(), like = (a: number, b: number) => opinion[a * MAX + b]; for (const c of live) c.inf *= .995;
  for (let n = 0; n < Math.max(3, live.length / 9); n++) {
    const c = pick(live), a = c.i; if (!fights(a) || c.lord >= 0) continue; const P = power(c), nears = new Set([...near(a)].filter(b => C[b].rebel < 0)); if (c.sea > 40) for (let t = 0; t < 4; t++) { const o = pick(live); if (o.i !== a && (coast[o.cap] || rnd() < .3) && dist(c.cap, o.cap) < (G.majors.includes(a) ? Math.min(6000, 800 + c.sea * 5) : 900)) nears.add(o.i); }
    let danger: Country | null = null, dv = 0; for (const b of nears) { const o = C[b]; if (!fights(b) || allied(a, b)) continue; const v = power(o) / P * (60 - like(a, b)) / 100 * (1 + o.inf / 60); if (v > dv) { dv = v; danger = o; } }
    if (danger && dv > 1.1 && rnd() < .16) { const d = danger, cand = live.filter(o => o.i !== a && o !== d && fights(o.i) && !allied(a, o.i) && !isH(a, o.i) && like(a, o.i) > 4 && like(o.i, d.i) < 25 && !allied(o.i, d.i) && (nears.has(o.i) || near(d.i).has(o.i)) && dist(c.cap, o.cap) < 6000); if (cand.length) { const o = cand.sort((x, y) => power(y) - power(x))[rnd() * Math.min(3, cand.length) | 0], big = G.pacts.find(p => p.made && p.m.includes(o.i)); if (!big || big.m.length < 7) ally(a, o.i, `${place(c.cap)} Pact`); continue; } }
    if (G.tension > .35 && rnd() < .012 * G.tension) { const mine = G.pacts.filter(p => p.m.includes(a)); if (mine.length && !c.nw) { leavePact(pick(mine).id, a); continue; } }
    if (c.nw || G.t < c.cool || c.exh > 30 || G.wars.filter(w => !w.rebel).length >= max || G.t - G.lastWar < 2.5) continue; let best: Country | null = null, bs = .85 - G.tension * .55;
    for (const b of nears) { const o = C[b]; if (!fights(b) || o.pop < .1 || o.cap < 0 || allied(a, b)) continue; let D = power(o); for (const x of alliesOf(b)) if (!allied(x, a)) D += power(C[x]) * .7; const land = near(a).has(b), r = P / (D + .5) * (o.nukes > 5 ? .3 + G.tension * .3 : 1) * (land ? 1 : c.sea > o.sea * 1.5 ? .7 : .25) * (o.nw ? 1.35 : 1); if (r < .75) continue; const s = Math.min(1, Math.log(r) * .42) - (land ? 0 : .3 + dist(c.cap, o.cap) / 9000) - (o.pop < .7 ? .5 : 0) - like(a, b) / 120 + c.agg * .5 + TEMPER[c.ideo] - .35 + rnd() * .3 - (c.stab < 30 ? .1 : 0); if (s > bs) { bs = s; best = o; } }
    if (best) { const b = best.i, p = [...Array(12)].map(() => rnd() * N | 0).find(i => ctrl[i] === b), why = like(a, b) < -50 ? pick(['old rivals go to war', 'years of tension boil over', 'talks have collapsed']) : pick([`it claims ${provName(p ?? best.cap)}`, 'a border dispute escalates', `it wants control of ${place(best.cap)}`, 'it calls it a pre-emptive strike']); declareWar(a, b, { allies: 'some', why }); }
  }
  // allies of the attacked, and powers with a score to settle, may still come in later
  if (rnd() < .05) for (const w of G.wars) { if (w.rebel) continue; const s = rnd() < .5 ? 0 : 1, lead = w.lead[s], foe = w.lead[1 - s], c = pick(live); if (fights(c.i) && !c.nw && G.t >= c.cool && c.exh < 25 && (allied(c.i, lead) || like(c.i, foe) < -55 && like(c.i, lead) > -10) && !allied(c.i, foe) && power(c) > 2 && (near(c.i).has(foe) || c.sea > 60 || (s ? w.b : w.a).some(x => near(c.i).has(x)))) { join(w, c.i, s); break; } }
  for (const w of G.wars.slice()) {
    if (!G.wars.includes(w) || w.rebel) continue; if (w.over !== undefined) { endWar(w, w.lead[w.over]); continue; } const idle = G.t - w.cap, age = G.t - w.t0, tired = Math.min(C[w.lead[0]].exh, C[w.lead[1]].exh); if (age > 60 && idle > 45 && rnd() < .06 || tired > 62 && rnd() < .01) { endWar(w, 'keep', `Exhausted, both sides end ${theWar(w)}.`); continue; }
    for (const s of [0, 1]) if (C[w.lead[s]].out && rnd() < .08) { const m = (s ? w.b : w.a).filter(fights); if (m.length) peace(pick(m), w.lead[1 - s], 'keep'); }
  }
  // a deadlocked front is bypassed through a weak neutral
  const stuck = live.filter(c => c.nw && c.push > .5 && fights(c.i) && G.majors.includes(c.i)); if (stuck.length && rnd() < .05) { const c = pick(stuck), a = c.i, b = pick([...near(a)].filter(b => fights(b) && C[b].rebel < 0 && !C[b].nw && !allied(a, b) && like(a, b) < 45 && power(C[b]) < power(c) * .35 && [...near(b)].some(x => isH(a, x) && fights(x)))), w = warsOf(a).find(w => !w.rebel); if (b !== undefined && w && enter(w, b, 1 - sideOf(w, a))) { emit('war', `${nm(a)} invades neutral ${nm(b)} to get round the front.`, { cell: C[b].cap, who: [a, b], big: 2, war: w.id }); setOpinion(a, b, -100); c.inf += 14; refresh(); } }
  for (const c of C) if (c.nw && c.nukes > 0 && c.sur > .62 && fights(c.i) && rnd() < .035) { const foe = C.filter(o => isH(c.i, o.i) && fights(o.i) && o.rebel < 0 && o.cap >= 0).sort((x, y) => power(y) - power(x))[0]; if (foe) { let cell = foe.cap; if (rnd() < .5) { const L: number[] = []; for (let i = 0; i < N; i++) if (ctrl[i] === foe.i && value[i] > 3) L.push(i); if (L.length) cell = pick(L); } nuke(c.i, cell); } }
}
