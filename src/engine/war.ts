// Armies: divisions, movement, battles, supply and pockets, and operations (arrows, lines, landings).
import { N, WQ, cities, cityNow, cityOf, cl, coast, cx, cy, dist, dxw, latDeg, nbs, place, river, route, seaRoute, strait, terr } from './geo.ts';
import { C, DT, G, MAX, TMOVE, adj, at, capOf, cellsBy, cellsHeld, colony, ctrl, emit, fights, fort, works, frontOf, friend, hostile, hurt, isF, isH, nm, owner, pick, power, quality, rad, rnd, setCtrl, sideOf, value, warsOf, type Area, type Bloc, type Op, type Pocket, type Unit } from './state.ts';
import { needs } from './AICommander.ts';
import { sides } from './camps.ts';
import { liberate } from './politics.ts';
import { split } from '../data/worldData.ts';
import { close } from './aid.ts';
import { cover, danger, moor } from './seawar.ts';

// ================================================================ divisions
export const INF = 0, ARM = 1, ART = 2, MEC = 3, ARMY = ['Infantry', 'Armoured', 'Artillery', 'Mechanised']; const kind = (r: number, tech: number) => r < (.1 + tech / 100 * .2) * G.era.mech ? ARM : r < (.15 + tech / 100 * .45) * G.era.mech ? MEC : r > .86 ? ART : INF;
/** Divisions by kind that an army of a size is made of. */
const corps = (n: number, tech: number) => { const a = (.1 + tech / 100 * .2) * G.era.mech, m = Math.max(0, (.15 + tech / 100 * .45) * G.era.mech - a); return split(n, [.86 - a - m, a, .14, m]); }, many = (men: number) => cl(Math.round((men / 1000) ** .66), men > 300 ? 3 : men > 0 ? 1 : 0, 150);
/** The divisions of a country by kind: those in the field, or at peace those it would send there. */
export function divisions(c: number) { const k = C[c]; if (!k.n0) return k.divs || corps(many(k.act), k.tech); const n = [0, 0, 0, 0]; for (const u of G.units) if (u.c === c && !u.dead) n[u.k]++; return n; }
/** What sets them apart: attack on open and on rough ground, defence, speed on the way and in the attack, and how readily they are picked for an offensive. */
const TRAITS = [{ open: 1, rough: 1, hold: 1, road: 1, march: 38, lead: 0 }, { open: 1.4, rough: 1.05, hold: 1, road: 1.35, march: 62, lead: 260 }, { open: 1.25, rough: 1.25, hold: .8, road: 1, march: 38, lead: 0 }, { open: 1.2, rough: 1.05, hold: 1, road: 1.35, march: 55, lead: 160 }];
/** Every division has all fields in this order: loops over thousands of objects are much faster if those are alike. */
export const unit = (u: Omit<Unit, 'led' | 'home' | 'dead'> & Partial<Unit>): Unit => ({ id: u.id, c: u.c, n: u.n, k: u.k, men: u.men, max: u.max, org: u.org, ent: u.ent, sup: u.sup, cell: u.cell, path: u.path, to: u.to, tgt: u.tgt, prog: u.prog, op: u.op, sea: u.sea, led: u.led ?? false, home: u.home ?? 0, hold: u.hold, dead: u.dead ?? 0, from: u.from });
export function spawn(c: number, cell: number, men: number, type = kind(rnd(), C[c].tech)): Unit { const k = C[c], u = unit({ id: ++G.uid, c, n: ++k.num, k: type, men, max: Math.max(men, 1), org: .9, ent: .1, sup: 1, cell, path: [], to: -1, tgt: -1, prog: 0, op: 0, sea: 0 }); G.units.push(u); at[cell].push(u); k.nu++; return u; }
function drop(u: Unit) { const a = at[u.cell], i = a.indexOf(u); if (i >= 0) a.splice(i, 1); }
export function kill(u: Unit) { if (u.dead) return; u.dead = 1; drop(u); C[u.c].nu--; }
export const sweep = () => { if (G.units.some(u => u.dead)) G.units = G.units.filter(u => !u.dead); };
/** A division leaves the field alive: troops lent by an ally go home. */
const dismiss = (u: Unit) => { if (u.from !== undefined && !u.dead) C[u.from].pool += Math.round(u.men); kill(u); };
/** Nobody fights under this flag any more. */
export const disband = (c: number, only: (u: Unit) => boolean = () => true) => { for (const u of G.units) if (u.c === c && only(u)) dismiss(u); sweep(); };
export function place2(u: Unit, cell: number) { drop(u); u.cell = cell; at[cell].push(u); u.ent = 0; }
/** A country at peace has an army on paper. War turns it into divisions, most of them near the enemy. might: every country's strength, given for a war that was already on when the game began. */
const borders = (c: number) => cellsHeld(c).filter(i => nbs[i].some(j => isH(c, ctrl[j])));
/** Where the divisions of a country stand when a war begins: most of them at the border, shared out by how strong each enemy there is, the rest in the towns. */
function stands(c: number, post: number[] = []) {
  const k = C[c], mine = cellsHeld(c), near = borders(c), away = near.filter(i => colony[i]), facing = new Map<number, number[]>(); for (const i of near) if (!colony[i]) for (const f of new Set(nbs[i].map(j => ctrl[j]))) if (isH(c, f)) (facing.get(f) || facing.set(f, []).get(f)!).push(i);
  const fronts = [...facing].map(([f, L]) => ({ L, w: power(C[f]) ** .7 * L.length ** .3 })), all = fronts.reduce((s, f) => s + f.w, 0), rush = warsOf(c).every(w => w.rebel) ? .18 : .62; // an uprising catches most of the army in its barracks
  const rank = (i: number) => value[i] * (colony[i] ? .15 : 1), towns = mine.filter(i => value[i] > 1).sort((a, b) => rank(b) - rank(a)).slice(0, 40), T = towns.length ? towns : mine;
  return (guard: boolean) => { const r = rnd(); let q = rnd() * all, cell = guard && k.cap >= 0 && ctrl[k.cap] === c ? k.cap : post.length && r < .9 ? pick(post) : fronts.length && r < rush ? pick((fronts.find(f => (q -= f.w) < 0) || fronts[0]).L) : away.length && r > .94 ? pick(away) : T[(rnd() ** 1.6 * T.length) | 0]; if (near.includes(cell) && rnd() < .5) { const back = nbs[cell].filter(q => ctrl[q] === c); if (back.length) cell = pick(back); } return cell; };
}
export function mobilize(c: number, might?: number[]) {
  const k = C[c]; if (k.n0 || !k.alive || k.out || k.rebel >= 0) return;
  let post: number[] = [];
  if (might) { // a great power has only sent what the enemy is worth, and an expedition stands at its front, in a colony or beside an ally
    let foe = 0, us = 0; for (const d of C) if (!d.out) { if (isH(c, d.i)) foe += might[d.i]; else if (isF(c, d.i)) us += might[d.i]; } const near = borders(c), away = near.filter(i => colony[i]); if (near.length === away.length && foe < might[c] && warsOf(c).some(w => w.t0 < -7)) { post = away; if (!post.length) for (let i = 0; i < N; i++) if (isF(c, ctrl[i]) && nbs[i].some(j => isH(c, ctrl[j]))) post.push(i); }
    const stay = k.act * (1 - (post.length ? cl(foe / us * 4, .1, 1) : cl(foe / might[c] * 1.2, .2, 1))); k.act -= stay; k.pool += stay;
  }
  const more = might ? 0 : Math.min(k.pool, k.res * .25, k.act * 2 + 5e4), men = k.act + more, set = k.divs && k.divs.some(x => x) ? k.divs.slice() : null; if (set) set[INF] += Math.round(more / 11000); const n = set ? cl(set.reduce((a, b) => a + b, 0), 1, 240) : Math.max(1, many(men)), per = Math.max(10, men / n), kinds = (set ? split(n, set) : corps(n, k.tech)).flatMap((m, t) => Array<number>(m).fill(t)); k.pool -= more; k.n0 = n; k.per = per; k.num = 0;
  if (!cellsBy[c]) return; const stand = stands(c, post); for (let j = 0; j < n; j++) spawn(c, stand(!j), per, kinds.splice(rnd() * kinds.length | 0, 1)[0]);
}
export function demobilize(c: number) { const k = C[c]; let men = 0; for (const u of G.units) if (u.c === c && !u.dead && u.from === undefined) men += u.men; disband(c); if (men) k.act = Math.round(men); k.nu = k.n0 = 0; }
const road = Float32Array.from(terr, t => TMOVE[t] ** -.5), passable = (c: number) => (i: number) => friend[c * MAX + ctrl[i]] ? (frontOf[i] ? 1.6 : 1) * road[i] : 0;
export function goTo(u: Unit, cell: number) { if (u.cell === cell) { u.path = []; u.to = cell; return true; } if (u.to === cell && u.path.length) return true; const p = route(u.cell, cell, passable(u.c)); if (!p) { u.to = -1; return false; } if (p[0] !== u.path[0]) u.prog = 0; u.path = p; u.to = cell; u.tgt = -1; return true; }
export function attack(u: Unit, cell: number) { if (u.tgt !== cell) { u.tgt = cell; u.prog = 0; } u.path = []; u.to = -1; u.ent *= .5; }
/** Fall back to friendly ground, or be lost if there is none. */
export function retreat(u: Unit) {
  let b = -1, bs = -1e9; const cap = C[u.c].cap; for (const j of nbs[u.cell]) if (isF(u.c, ctrl[j])) { const s = (frontOf[j] ? 0 : 3) - at[j].length * .3 - (cap < 0 ? 0 : dist(j, cap) / 900) + rnd() * .5; if (s > bs) { bs = s; b = j; } }
  u.tgt = -1; u.path = []; u.to = -1; u.prog = 0;
  if (b < 0) { hurt(u, u.men); kill(u); return false; } u.men *= .97; hurt(u, u.men * .03); u.org = Math.max(.08, u.org); place2(u, b); return true;
}
export const uPow = (u: Unit) => { return u.men / 11000 * C[u.from ?? u.c].q * C[u.c].am; };
export const DUG = 29, LINES = 1.9; // how much stronger trenches, bunkers and minefields make a cell. The player's own arrows get through as if they were not there
export const uAtk = (u: Unit, e: number) => { const p = u.cell * N + e; return uPow(u) * (.3 + .7 * u.org) * (.35 + .65 * u.sup) * TRAITS[u.k][terr[e] === 0 || terr[e] === 3 ? 'open' : 'rough'] * (u.op ? (u.led ? 3 * G.era.guard * (works[e] > DUG ? LINES : 1) : 1.3) * (1 + .8 * C[u.c].push) : 1) * (strait.has(p) ? .6 : river.has(p) ? .74 : 1); };
/** What a division is worth in a fight right now. */
export const strength = (u: Unit) => uPow(u) * (.4 + .6 * u.org) * (.4 + .6 * u.sup);
const uDef = (u: Unit) => strength(u) * (1 + u.ent) * TRAITS[u.k].hold;
export const defence = (e: number) => { let d = 0, n = 0; const a = at[e]; for (let i = 0; i < a.length; i++) d += uDef(a[i]) * (n++ < 4 ? 1 : .3); return d * fort[e] * G.era.guard * (works[e] > DUG ? LINES : 1); };

// ================================================================ ground changes hands
/** A division of country c enters hostile cell i. led: on the player's own arrow. */
export function capture(i: number, c: number, led?: boolean) {
  const was = ctrl[i], o = owner[i]; const back = C[o].out; let to = isF(c, o) && (!back || o !== c && liberate(o, c, i)) ? o : c;
  if (to === c && o !== c && !led) { let most = 0; for (const j of nbs[i]) { const k = ctrl[j]; if (!isF(c, k) || !isH(k, was) || C[k].out || cellsBy[k] > C[k].home * 1.6 + 25) continue; let n = k === c ? .5 : 0; for (const q of nbs[i]) if (ctrl[q] === k) n++; if (n > most) { most = n; to = k; } } } // the ally next door runs it, so occupation zones stay whole, up to what a country its size can hold
  setCtrl(i, to); works[i] = 0;
  for (const w of G.wars) if (sideOf(w, c) >= 0 && sideOf(w, was) >= 0) { w.cap = G.t; w.hot++; }
  for (const u of at[i].slice()) if (!isF(u.c, to)) retreat(u);
  const seat = capOf[i], q = cityOf[i] >= 0 ? cities[cityOf[i]] : null, name = place(i), free = o === to; if (free && back) return; // the return of a whole country is news enough
  if (seat >= 0 && C[seat].alive && C[seat].rebel < 0) emit(free ? 'free' : 'capital', free ? `${name} is liberated by ${nm(c)}.` : `${name}, capital of ${nm(seat)}, falls to ${nm(to)}.`, { cell: i, who: [to, was], big: 2 });
  else if (q && q.pop >= 250) emit(free ? 'free' : 'city', free ? `${nm(to)} retakes ${cityNow[q.id]}.` : `${nm(to)} captures ${cityNow[q.id]}.`, { cell: i, who: [to, was], big: q.pop >= 900 ? 1 : 0 });
}

// ================================================================ movement and battle
export function move() {
  for (const u of G.units) {
    if (u.sea || u.tgt >= 0 || !u.path.length) continue; const e = u.path[0]; if (!isF(u.c, ctrl[e])) { u.path = []; u.to = -1; u.prog = 0; continue; }
    const rail = !frontOf[u.cell] && !frontOf[e]; let step = (rail ? 420 * (.4 + .6 * G.era.march) : 95 * G.era.march * TRAITS[u.k].road) * DT * (rail ? 1 : TMOVE[terr[e]]) * (1 - .5 * rad[e]) / dist(u.cell, e) + u.prog;
    while (step >= 1 && u.path.length && isF(u.c, ctrl[u.path[0]])) { step--; const p = u.cell; place2(u, u.path.shift()!); if (u.path.length) step *= dist(p, u.cell) / Math.max(8, dist(u.cell, u.path[0])); } u.prog = u.path.length ? cl(step, 0, .99) : 0;
  }
}
const march = (u: Unit, e: number) => TRAITS[u.k].march * G.era.march * (u.led ? 1.9 : u.op ? 1.2 : 1) * TMOVE[terr[e]] * (river.has(u.cell * N + e) ? .75 : 1) * (.75 + C[u.c].tech / 250) * DT / Math.max(12, dist(u.cell, e)); // share of the way covered per tick
const groups = new Map<number, Unit[]>();
export function fight() {
  groups.clear(); for (const u of G.units) if (u.tgt >= 0) { const g = groups.get(u.tgt); if (g) g.push(u); else groups.set(u.tgt, [u]); }
  for (const [e, g] of groups) {
    const dc = ctrl[e], att = g.filter(u => { if (isH(u.c, dc)) return true; u.tgt = -1; u.prog = 0; return false; }); if (!att.length) continue; const def = at[e];
    if (!def.length) { for (const u of att) { if (u.tgt !== e) continue; u.prog += march(u, e); if (u.prog >= 1) { if (isH(u.c, ctrl[e])) capture(e, u.c, u.led); u.tgt = -1; u.prog = 0; if (!u.dead && isF(u.c, ctrl[e]) && (at[e].length < 2 || u.op)) place2(u, e); } } continue; } // nobody home: march in
    let A = 0; const dirs = new Set<number>(); att.sort((a, b) => uAtk(b, e) - uAtk(a, e)); att.forEach((u, i) => { A += uAtk(u, e) * (i < 5 ? 1 : .25); dirs.add(u.cell); }); A *= 1 + .12 * (dirs.size - 1);
    const luck = .8 + rnd() * .4, r = A * luck / Math.max(.02, defence(e)), hit = cl(r ** .8, .2, 4), back = cl(r ** -.8, .2, 4);
    let b = G.battles.get(e); if (!b) G.battles.set(e, b = { t0: G.t, t: G.t, a: att[0].c, d: def[0].c, cell: e, r, dir: 0 }); b.t = G.t; b.r = r; b.dir = att[0].cell;
    for (const u of def.slice()) { const l = u.men * .006 * DT * hit; u.men -= l; hurt(u, l); u.org -= .17 * DT * hit; if (u.path.length) { u.path = []; u.to = -1; } if (u.org < .1 || u.men < u.max * .12) retreat(u); }
    for (const u of att) { const l = u.men * .007 * DT * back; u.men -= l; hurt(u, l); u.org -= (u.led ? .11 : .2) * DT * back; u.prog = cl(u.prog - (u.led ? 0 : .02) + march(u, e) * cl((r - 1) / (u.led ? 2 : 4.5), 0, u.led ? .9 : .5), 0, 1); if (u.org < .22) { u.tgt = -1; u.prog = 0; } }
    const first = att.find(u => u.prog >= 1); if (first) { for (const u of def.slice()) retreat(u); if (isH(first.c, ctrl[e])) capture(e, first.c, first.led); first.tgt = -1; first.prog = 0; if (!first.dead && isF(first.c, ctrl[e])) place2(first, e); } // overrun
  }
  for (const [e, b] of G.battles) if (G.t - b.t > .9) G.battles.delete(e);
}

// ================================================================ the daily picture: supply, pockets, front lines
/** Once a day the land of all countries at war is cut into patches under one holder. Each side then only has to join patches, not cells. */
interface Patch { c: number; from: number; n: number; v: number; port: boolean; near: number[]; own: [number, number][] }
let patches: Patch[] = []; const patchOf = new Int32Array(N), order = new Int32Array(N), deep = new Uint8Array(N);
function survey() {
  patches = []; patchOf.fill(-1); let k = 0; const total = new Float32Array(MAX), sum = new Float32Array(MAX), seen: number[] = [], st: number[] = [], edge: number[] = []; for (let i = 0; i < N; i++) total[owner[i]] += value[i];
  for (let s = 0; s < N; s++) {
    const c = ctrl[s]; if (patchOf[s] >= 0 || !C[c].nw) continue; const id = patches.length, p: Patch = { c, from: k, n: 0, v: 0, port: false, near: [], own: [] }, who: number[] = []; patches.push(p); patchOf[s] = id; st.push(s);
    while (st.length) { const j = st.pop()!; order[k++] = j; p.n++; p.v += value[j]; if (coast[j]) p.port = true; if (!sum[owner[j]]) who.push(owner[j]); sum[owner[j]] += value[j]; for (const e of nbs[j]) if (ctrl[e] === c) { if (patchOf[e] < 0) { patchOf[e] = id; st.push(e); } } else { const q = patchOf[e]; if (q >= 0 && seen[q] !== id) { seen[q] = id; p.near.push(q); patches[q].near.push(id); } } }
    for (const o of who) { if (sum[o] > total[o] * .02) p.own.push([o, sum[o] / total[o]]); sum[o] = 0; }
  }
  // steps from friendly soil, or from a captured port: the further an army pushes into foreign land, the thinner its supplies
  for (let h = 0; h < k; h++) { const i = order[h]; deep[i] = isF(ctrl[i], owner[i]) ? 0 : 255; } for (let h = 0; h < k; h++) { const i = order[h]; if (deep[i]) for (const j of nbs[i]) if (!deep[j] && isF(ctrl[i], ctrl[j]) && patchOf[j] >= 0) { edge.push(i); break; } }
  let cur = edge; for (const i of cur) deep[i] = 1; for (let n = 1; (cur.length || n < 5) && n < 60; n++) { if (n === 5) for (let h = 0; h < k; h++) { const i = order[h]; if (deep[i] === 255 && coast[i]) { deep[i] = 5; cur.push(i); } } const next: number[] = []; for (const i of cur) for (const j of nbs[i]) if (deep[j] === 255 && patchOf[j] >= 0 && isF(ctrl[i], ctrl[j])) { deep[j] = n + 1; next.push(j); } cur = next; }
}
const areaCells = (b: Bloc, a: number) => { const L: number[] = []; b.join.forEach((x, p) => { if (x === a) for (let h = patches[p].from; h < patches[p].from + patches[p].n; h++) L.push(order[h]); }); return L; };
/** The stretch of connected land a cell belongs to, as one side sees it; -1 for land taken since the last count. */
export const on = (b: Bloc, i: number) => patchOf[i] < 0 ? -1 : b.join[patchOf[i]] ?? -1;
export const inBloc = (b: Bloc | null, i: number) => { const k = b ? on(b, i) : -1; return k < 0 ? null : b!.list[k]; };
/** Cut off by land, but a short boat trip from home. */
function ferry(b: Bloc, a: number) { if (b.own < b.foe * .12) return false; let here = areaCells(b, a).filter(i => coast[i]); if (here.length > 24) here = here.filter((_, i) => i % Math.ceil(here.length / 24) === 0); for (let j = 0; j < N; j++) if (coast[j] && inBloc(b, j)?.src) for (const i of here) if (Math.abs(latDeg[i] - latDeg[j]) < 4.3 && dist(i, j) < 480) return true; return false; }
function muster(mem: number[]): Bloc { // connected areas held by one group of co-belligerents
  const join = new Int32Array(patches.length).fill(-1), list: Area[] = [], st: number[] = [], has = new Uint8Array(MAX); for (const c of mem) has[c] = 1; const part = new Map<number, number>();
  for (let s = 0; s < patches.length; s++) { if (join[s] >= 0 || !has[patches[s].c]) continue; const q: Area = { id: list.length, n: 0, v: 0, src: false, port: false, front: 0 }; list.push(q); join[s] = q.id; st.push(s); part.clear(); while (st.length) { const p = patches[st.pop()!]; q.n += p.n; q.v += p.v; q.port ||= p.port; for (const [o, share] of p.own) if (has[o]) { const t = (part.get(o) || 0) + share; part.set(o, t); if (t > .4) q.src = true; } for (const e of p.near) if (join[e] < 0 && has[patches[e].c]) { join[e] = q.id; st.push(e); } } } // much of a country's own land left together feeds its army
  let own = 0, foe = 0; const foes = new Set<number>(); for (const c of mem) { own += C[c].sea; for (let d = 0; d < MAX; d++) if (isH(c, d) && !foes.has(d)) { foes.add(d); foe += C[d].sea; } }
  const b: Bloc = { mem, join, list, own, foe, seaOk: own > foe * .45 }, best = list.reduce((a, b) => b.v > a.v ? b : a, list[0]); if (best) best.src = true; for (const c of mem) { const seat = C[c].cap, a = seat >= 0 ? on(b, seat) : -1; if (a >= 0) list[a].src = true; } if (b.seaOk) for (const q of list) if (q.port) q.src = true; return b;
}
const blocs = new Map<string, Bloc>();
export function picture() {
  survey(); blocs.clear(); for (const c of C) { c.bloc = null; if (!c.nw) continue; const mem: number[] = []; for (let d = 0; d < MAX; d++) if (isF(c.i, d)) mem.push(d); const key = mem.join(); let b = blocs.get(key); if (!b) blocs.set(key, b = muster(mem)); c.bloc = b; }
  G.front = []; frontOf.fill(0); for (const i of order.subarray(0, patches.reduce((n, p) => n + p.n, 0))) { const c = ctrl[i]; let h = 0; for (const j of nbs[i]) if (isH(c, ctrl[j])) h++; if (h) { G.front.push(i); frontOf[i] = Math.min(255, h); const b = C[c].bloc!; b.list[on(b, i)].front++; } }
  for (const w of G.wars) if (w.dug) for (const f of G.front) if (works[f] <= DUG && sideOf(w, ctrl[f]) >= 0) works[f]++; // ground held for a month is fortified again
  // air cover and morale
  for (const c of C) { if (c.alive) c.q = quality(c) * c.mor; if (!c.nw) continue; let a = 0, b = 0; for (let d = 0; d < MAX; d++) { const p = C[d].air * C[d].ready * (C[d].tech / 100) ** 1.5; if (isF(c.i, d)) a += p; else if (isH(c.i, d)) b += p; } c.am = a + b ? .92 + .16 * a / (a + b) : 1; }
}
/** How far a war has settled down, 0 to 1: the wars of the trenches began with weeks of open movement. */
const settled = (c: number) => G.year < 1930 ? cl((G.t - Math.min(G.t, ...warsOf(c).map(w => w.t0))) / 60, .05, 1) : 1;
/** Supplies, rest and trenches for every division, and who is cut off. */
export function supply() {
  const spades = C.map(c => c.nw ? G.era.digging * settled(c.i) : 0);
  const old = new Map<number, Pocket>(); for (const p of G.pockets) for (const i of p.cells) old.set(i, p); const now = new Map<string, { n: number; men: number; cs: Map<number, number>; b: Bloc; k: number }>();
  for (const u of G.units) {
    if (u.sea) continue; const b = C[u.c].bloc, k = b ? on(b, u.cell) : -1; if (!b || k < 0) continue; const q = b.list[k];
    if (!q.src && q.port && q.boats === undefined) q.boats = ferry(b, k);
    if (q.src || q.boats) { const top = cl(1.15 - deep[u.cell] * .03, .5, 1) * (1 - .55 * rad[u.cell]); u.sup = u.sup > top ? Math.max(top, u.sup - .05) : Math.min(top, u.sup + .2 * (1 - .5 * C[u.c].blk)); if (u.tgt < 0) u.org = Math.min(1, u.org + (u.path.length ? .06 : .13) * (.7 + C[u.c].stab / 200)); if (!u.path.length && u.tgt < 0) u.ent = Math.min(G.era.dig, u.ent + spades[u.c]); continue; }
    u.sup = Math.max(0, u.sup - (q.n < 12 ? .075 : .05)); if (!q.front) continue; const key = b.mem[0] + ':' + k; let p = now.get(key); if (!p) now.set(key, p = { n: 0, men: 0, cs: new Map(), b, k }); p.n++; p.men += u.men; p.cs.set(u.c, (p.cs.get(u.c) || 0) + 1);
  }
  const next: Pocket[] = [];
  for (const p of now.values()) {
    const area = p.b.list[p.k]; if (area.n > 140) continue; const cells = areaCells(p.b, p.k); let x = 0, y = 0; for (const i of cells) { x += dxw(cx[i] - cx[cells[0]]); y += cy[i]; }
    const was = cells.map(i => old.get(i)).find(q => q && !q.used), c = [...p.cs].sort((a, b) => b[1] - a[1])[0][0], q: Pocket = was || { id: ++G.pid, t0: G.t, told: false, n0: p.n, men0: p.men, n: 0, men: 0, c, by: -1, x: 0, y: 0, cell: 0, cells, used: true }; q.used = true;
    q.cells = cells; q.n = p.n; q.men = p.men; if (p.n >= q.n0 || C[q.c].out) q.c = c; q.n0 = Math.max(q.n0, p.n); q.men0 = Math.max(q.men0, p.men); q.x = (cx[cells[0]] + x / cells.length + WQ) % WQ; q.y = y / cells.length; q.cell = cells.reduce((a, i) => value[i] > value[a] ? i : a, cells[0]); next.push(q);
    const by = nbs[cells[0]].concat(...cells.map(i => nbs[i])).map(j => ctrl[j]).find(d => isH(c, d)); if (by !== undefined) q.by = by;
    if (!q.told && G.t - q.t0 >= 2 && q.n >= 2) { q.told = true; emit('pocket', `${q.n} ${adj(c)} divisions are surrounded near ${place(q.cell)}.`, { cell: q.cell, who: [q.by, c].filter(z => z >= 0), big: q.n >= 5 ? 2 : 1, n: q.n }); }
  }
  for (const q of G.pockets) if (!q.used && q.told && !C[q.c].out) { const freed = q.cells.filter(i => isF(q.c, ctrl[i])).length > q.cells.length * .5; if (!freed) emit('crushed', `Pocket near ${place(q.cell)} destroyed: ${q.n0} ${adj(q.c)} divisions lost.`, { cell: q.cell, who: [q.by, q.c].filter(z => z >= 0), big: q.n0 >= 5 ? 2 : 1, n: q.n0 }); else emit('relief', `${nm(q.c)} breaks the encirclement near ${place(q.cell)}.`, { cell: q.cell, who: [q.c], big: 1 }); }
  for (const q of next) q.used = false; G.pockets = next;
  // empty leftovers behind the lines change hands on their own
  const busy = new Set(G.units.filter(u => !u.sea).map(u => u.cell));
  for (const i of G.front) { const q = inBloc(C[ctrl[i]].bloc, i); if (!q || (q.src || q.boats) && frontOf[i] < nbs[i].length || busy.has(i) || rnd() > .4) continue; const j = nbs[i].filter(j => isH(ctrl[i], ctrl[j]) && !strait.has(i * N + j)); if (j.length) capture(i, ctrl[pick(j)]); }
}

// ================================================================ operations: arrows, lines, landings
const ADJ = 'Iron Steel Crimson Northern Silent Burning Winter Broken Golden Thunder Black Rising Granite Red Swift Hollow Bitter White Storm Copper'.split(' '), NOUN = 'Tide Hammer Dawn Lance Anvil Falcon Tempest Shield Horizon Wolf Harvest Compass Avalanche Lantern Bastion Gate River Spear Crown Sabre'.split(' ');
export const opName = () => `Operation ${pick(ADJ)} ${pick(NOUN)}`;
const blank = { path: [], base: -1, k: 0, group: 0, cells: [], all: [], prio: new Set<number>(), port: -1, target: -1, pts: [], km: 0, prog: 0, stage: 'gather' as const };
export const landOf = (b: Bloc, i: number) => { const k = on(b, i), j = k < 0 ? nbs[i].find(j => on(b, j) >= 0) : i; return j === undefined ? -1 : on(b, j); }; // ground taken since the last count belongs to the land beside it
function freeUnits(c: number, cell: number, n: number, user?: boolean) { // the player's orders come first: they may also take divisions from the staff's own operations
  const b = C[c].bloc, land = b ? landOf(b, cell) : -1, busy = new Set(G.ops.filter(o => !user || o.user).map(o => o.id));
  return G.units.filter(u => u.c === c && !busy.has(u.op) && !u.sea && u.sup > .4 && (!b || on(b, u.cell) === land)).map((u): [number, Unit] => [dist(u.cell, cell) - TRAITS[u.k].lead + (1 - u.org) * 300 + (u.op ? 400 : 0), u]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
}
/** A spearhead that fights its way along a list of cells. */
export function arrow(c: number, path: number[], o: { n?: number; name?: string; user?: boolean; group?: number } = {}): Op | null {
  look(); let k = 0; while (k < path.length && isF(c, ctrl[path[k]])) k++; if (k >= path.length) return null; const base = k ? path[k - 1] : nbs[path[0]].find(j => isF(c, ctrl[j])) ?? -1; if (base < 0) return null; path = path.slice(k);
  const us = freeUnits(c, base, o.n || cl(Math.round(C[c].nu * (o.user ? .24 : .16)), o.user ? 3 : 1, o.user ? 24 : 12), o.user); if (!us.length) return null;
  const op: Op = { ...blank, id: ++G.oid, kind: 'arrow', c, path, base, last: G.t, t0: G.t, name: o.name || opName(), user: !!o.user, group: o.group || 0 }; for (const u of us) { u.op = op.id; u.led = op.user; u.tgt = -1; } G.ops.push(op);
  if (op.user) { const end = path[path.length - 1]; emit('op', `${op.name}: ${nm(c)} drives on ${place(end)}.`, { cell: base, who: [c, ctrl[end]], big: 1 }); } return op;
}
/** Hold these cells; ground beyond the front becomes a priority objective. */
export function line(c: number, cells: number[], user = true): Op | null {
  look(); const own = cells.filter(i => isF(c, ctrl[i])), far = cells.filter(i => isH(c, ctrl[i])), prio = new Set(far); for (const i of far.slice(0, 60)) { const f = G.front.filter(j => isF(c, ctrl[j])).reduce((a, j) => a < 0 || dist(j, i) < dist(a, i) ? j : a, -1); if (f >= 0) for (const p of route(f, i, j => isH(c, ctrl[j]) || isF(c, ctrl[j]) ? 1 : 0, 2500) || []) if (isH(c, ctrl[p])) prio.add(p); }
  if (!own.length && !prio.size) return null; for (const o of G.ops.filter(o => o.kind === 'line' && o.c === c && o.cells.some(i => cells.includes(i)))) endOp(o);
  const op: Op = { ...blank, id: ++G.oid, kind: 'line', c, cells: own, all: cells, prio, t0: G.t, last: G.t, user, name: 'Defence line' }; if (own.length) freeUnits(c, own[own.length >> 1], Math.min(own.length * 2, Math.ceil(C[c].nu * .45)), user).forEach((u, i) => { u.op = op.id; u.hold = own[i % own.length]; }); G.ops.push(op); return op;
}
/** Divisions a country can have at sea at once. Friends with a navy lend ships to those who have none. */
export const seaCap = (c: number) => cl(Math.round(C[c].sea / 11), C[c].sea > 0 ? 2 : (C[c].bloc?.own ?? 0) > 40 ? 3 : 0, 42), atSea = (c: number) => G.units.reduce((s, u) => s + (u.sea && u.c === c ? 1 : 0), 0);
/** Gather at a port, sail, land. o.base: a cell on the landmass the troops come from. */
export function naval(c: number, target: number, o: { n?: number; name?: string; user?: boolean; base?: number } = {}): Op | null {
  look(); if (!coast[target]) { const t = nbs[target].find(j => coast[j] && ctrl[j] === ctrl[target]); if (t === undefined) return null; target = t; }
  const b = C[c].bloc, cap = Math.max(o.user ? 3 : 0, seaCap(c) - atSea(c)); if (cap < 1 || !b) return null;
  const n = Math.min(cap, o.n || cl(Math.round(C[c].nu * .14), 2, 12)), spare = new Map<number, number>(); for (const u of G.units) if (u.c === c && !u.op && !u.sea && u.sup > .4) spare.set(on(b, u.cell), (spare.get(on(b, u.cell)) || 0) + 1); const enough = Math.min(n, Math.max(0, ...spare.values()));
  const ports: number[] = []; for (let i = 0; i < N; i++) if (coast[i] && ctrl[i] === c && (!frontOf[i] || !at[i].length) && (o.base === undefined ? (spare.get(on(b, i)) || 0) >= enough : on(b, i) === landOf(b, o.base))) ports.push(i); if (!ports.length) return null;
  ports.sort((p, q) => dist(p, target) - value[p] * 25 - dist(q, target) + value[q] * 25); let r: ReturnType<typeof seaRoute> = null, port = -1; for (const p of ports.slice(0, 2)) { r = seaRoute(p, target); if (r) { port = p; break; } } if (!r) return null;
  const us = freeUnits(c, port, n, o.user); if (!us.length) return null;
  const op: Op = { ...blank, id: ++G.oid, kind: 'naval', c, port, target, pts: r.pts, km: r.km, t0: G.t, last: G.t, user: !!o.user, name: o.name || opName() }; for (const u of us) { u.op = op.id; u.tgt = -1; } G.ops.push(op); return op;
}
export function endOp(op: Op) { for (const u of G.units) if (u.op === op.id) { u.op = 0; u.hold = undefined; if (u.sea) kill(u); } op.dead = true; }
export const clearOps = () => { G.ops = G.ops.filter(o => !o.dead); };
export function runOps() {
  for (const op of G.ops) {
    const us = G.units.filter(u => u.op === op.id && !u.dead), c = op.c; if (!C[c].nw || !us.length && !(op.kind === 'line' && op.prio.size)) { endOp(op); continue; }
    if (op.kind === 'arrow') {
      while (op.k < op.path.length && isF(c, ctrl[op.path[op.k]])) { op.k++; op.last = G.t; }
      if (op.k >= op.path.length || G.t - op.last > (op.user ? 26 : 12) / G.era.march) { if (op.k >= op.path.length && !op.done) { op.done = G.t; continue; } if (!op.done || G.t - op.done > 4) endOp(op); continue; }
      const e = op.path[op.k]; if (!isH(c, ctrl[e])) { endOp(op); continue; } const near = nbs[e].filter(j => isF(c, ctrl[j])).sort((a, b) => at[a].length - at[b].length), back = op.k ? op.path[op.k - 1] : op.base;
      if (!near.length) { op.path = op.path.slice(op.k); op.k = 0; const f = G.front.filter(j => isF(c, ctrl[j])).reduce((a, j) => a < 0 || dist(j, e) < dist(a, e) ? j : a, -1), r = f >= 0 ? route(f, e, j => isH(c, ctrl[j]) ? 1 : 0, 1500) : null; if (r && (op.user || r.length < 4)) { op.path = r.concat(op.path.slice(1)); op.base = f; } else endOp(op); continue; }
      us.forEach((u, i) => { if (u.tgt >= 0) return; if (nbs[u.cell].includes(e)) { if (u.org > (op.user ? .6 : .42)) attack(u, e); } else goTo(u, near.includes(back) && i % 3 ? back : near[i % near.length]); });
    } else if (op.kind === 'line') {
      for (const u of us) { if (u.hold === undefined || !isF(c, ctrl[u.hold])) { u.op = 0; u.hold = undefined; } else if (u.cell !== u.hold && u.tgt < 0) goTo(u, u.hold); }
      for (const i of op.prio) if (!isH(c, ctrl[i])) op.prio.delete(i);
    } else if (op.stage === 'gather') {
      if (!isF(c, ctrl[op.port])) { endOp(op); continue; } let here = 0; for (const u of us) if (u.cell === op.port) here++; else goTo(u, op.port);
      if (here >= us.length * .7 && here || G.t - op.t0 > 9) { if (!here) { endOp(op); continue; } for (const u of us) if (u.cell === op.port) { u.sea = op.id; u.path = []; u.to = -1; drop(u); } else u.op = 0; op.stage = 'sail'; op.last = G.t; const foe = !isF(c, ctrl[op.target]); if (foe && op.quiet) { endOp(op); continue; } if (foe) emit('fleet', `${nm(c)} launches a naval invasion towards ${place(op.target)}.`, { cell: op.target, who: [c, ctrl[op.target]], big: loud(c) }); }
    } else if (op.stage === 'land') {
      if (op.quiet) { const safe = [op.target, op.port, C[c].cap].find(i => i >= 0 && isF(c, ctrl[i])); if (safe === undefined) endOp(op); else { op.target = safe; ashore(op); } continue; }
      const foe = isH(c, ctrl[op.target]); if (foe && us.some(u => u.org > .3)) { for (const u of us) if (u.sea && isH(c, ctrl[op.target])) landing(op, u); if (isF(c, ctrl[op.target])) ashore(op); } else if (foe) { for (const u of us) { hurt(u, u.men); kill(u); } emit('repelled', `The ${adj(c)} landing at ${place(op.target)} is thrown back.`, { cell: op.target, who: [ctrl[op.target], c], big: 1 }); endOp(op); } else ashore(op);
    }
  }
  clearOps(); sweep();
}
function ashore(op: Op) { const t = op.target; for (const u of G.units) if (u.op === op.id) { u.sea = 0; u.cell = t; at[t].push(u); u.op = 0; u.org = Math.max(u.org, .55); } op.dead = true; if (!op.quiet) emit('landing', `${adj(op.c)} troops are ashore at ${place(t)}.`, { cell: t, who: [op.c], big: loud(op.c) }); }
const loud = (c: number) => { const n = G.t - C[c].said > 15 ? 1 : 0; if (n) C[c].said = G.t; return n; }; // only a country's first landing in a while makes headlines
function landing(op: Op, u: Unit) { const e = op.target, def = at[e]; if (!def.length) { capture(e, u.c); return; } let A = 0; for (const x of G.units) if (x.op === op.id && x.sea) A += uAtk(x, e) * cover(op.c, e); const r = A / Math.max(.05, defence(e)); u.org -= .16 * cl(1 / r, .3, 3); u.men *= .985; for (const d of def.slice()) { d.org -= .1 * cl(r, .3, 3); d.men *= .992; if (d.org < .1) retreat(d); } }
export function sail() {
  for (const op of G.ops) if (op.kind === 'naval' && op.stage === 'sail') {
    op.prog += 760 * DT / op.km; if (op.prog >= 1) { op.prog = 1; op.stage = 'land'; continue; } const b = C[op.c].bloc; if (!b) continue; const risk = cl((b.foe - b.own * .6) / (b.foe + b.own + 1), .02, .5) * .22 * DT * danger(op);
    for (const u of G.units) if (u.op === op.id && rnd() < risk) { hurt(u, u.men); u.dead = 1; C[u.c].nu--; }
  }
}
/** Who stands with whom, from the list of wars. Armies appear when a war starts and go home when it ends. */
export function refresh() {
  const was = hostile.slice(); hostile.fill(0); friend.fill(0); for (let i = 0; i < MAX; i++) { friend[i * MAX + i] = 1; C[i].nw = 0; }
  for (const w of G.wars) { for (const a of w.a) { C[a].nw++; if (w.over === undefined) for (const b of w.b) hostile[a * MAX + b] = hostile[b * MAX + a] = 1; /* silence until the treaty is signed */ for (const b of w.a) friend[a * MAX + b] = 1; } for (const b of w.b) { C[b].nw++; for (const a of w.b) friend[a * MAX + b] = 1; } }
  for (let i = 0; i < MAX * MAX; i++) if (hostile[i]) friend[i] = 0;
  // allies with a common enemy fight side by side, even if each has declared a war of its own, unless the friend of one is the enemy of the other
  const L = C.filter(c => c.nw).map(c => c.i); for (const a of L) for (const b of L) if (a < b && !isF(a, b) && !isH(a, b) && L.some(x => isH(a, x) && isH(b, x)) && close(a, b) && !L.some(x => isF(a, x) && isH(b, x) || isH(a, x) && isF(b, x))) friend[a * MAX + b] = friend[b * MAX + a] = 1;
  for (const u of G.units) if (u.from !== undefined && (!fights(u.from) || isH(u.from, u.c))) dismiss(u);
  for (const c of C) { if (!c.nw) { if (c.n0) demobilize(c.i); } else if (!c.n0) mobilize(c.i); else if (cellsBy[c.i] && C.some(f => isH(c.i, f.i) && !was[c.i * MAX + f.i]) && warsOf(c.i).every(w => w.t0 === G.t)) { const stand = stands(c.i); G.units.filter(u => u.c === c.i && !u.op && !u.sea).forEach((u, j) => place2(u, stand(!j))); } } // several wars that begin at the same moment share the army
  for (const u of G.units) if (!u.sea && !isF(u.c, ctrl[u.cell])) { const cap = C[u.c].cap, h = cap >= 0 && ctrl[cap] === u.c ? cap : ctrl.indexOf(u.c); if (h < 0) { kill(u); continue; } place2(u, h); u.path = []; u.to = u.tgt = -1; } sweep(); // treaties changed: go home
  G.pockets = G.pockets.filter(p => !C[p.c].out && hostile.subarray(p.c * MAX, p.c * MAX + MAX).includes(1)); for (const [e, b] of G.battles) if (!isH(b.a, b.d)) G.battles.delete(e); // nothing of a finished war stays on the map
  G.stale = G.wars.length > 0; if (!G.stale && (G.front.length || G.ops.length || G.pockets.length)) { G.front = []; frontOf.fill(0); G.ops = []; G.pockets = []; G.battles.clear(); } sides(); moor(); G.dirty = true;
}
/** A treaty or a new war redraws the fronts. Several can come at once, so the map is looked at again only when somebody needs it. */
export function look() { if (G.stale) { G.stale = false; picture(); needs(); } }
