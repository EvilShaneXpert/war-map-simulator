// Armies: divisions, movement, battles, supply and pockets, the staff that runs each front, and operations (arrows, lines, landings).
import { N, WQ, cities, cityNow, cityOf, cl, coast, cx, cy, dist, dxw, lat, latDeg, nbs, place, river, route, seaRoute, strait, terr } from './geo.ts';
import { C, DT, G, MAX, TDEF, TMOVE, adj, at, capOf, cellsBy, cellsHeld, colony, ctrl, emit, fort, works, frontOf, friend, hostile, isF, isH, need, nm, owner, pick, quality, rad, rnd, setCtrl, sideOf, value, warsOf, type Area, type Bloc, type Op, type Pocket, type Unit } from './state.ts';
import { liberate } from './politics.ts';

// ================================================================ divisions
export const INF = 0, ARM = 1, ART = 2; const kind = (r: number, tech: number) => r < (.1 + tech / 100 * .2) * G.era.mech ? ARM : r > .86 ? ART : INF;
export function spawn(c: number, cell: number, men: number): Unit { const k = C[c], u: Unit = { id: ++G.uid, c, n: ++k.num, k: kind(rnd(), k.tech), men, max: Math.max(men, 1), org: .9, ent: .1, sup: 1, cell, path: [], to: -1, tgt: -1, prog: 0, op: 0, sea: 0 }; G.units.push(u); at[cell].push(u); k.nu++; return u; }
function drop(u: Unit) { const a = at[u.cell], i = a.indexOf(u); if (i >= 0) a.splice(i, 1); }
export function kill(u: Unit) { if (u.dead) return; u.dead = 1; drop(u); C[u.c].nu--; }
export const sweep = () => { if (G.units.some(u => u.dead)) G.units = G.units.filter(u => !u.dead); };
export function place2(u: Unit, cell: number) { drop(u); u.cell = cell; at[cell].push(u); u.ent = 0; }
/** A country at peace has an army on paper. War turns it into divisions, most of them near the enemy. might: every country's strength, given for a war that was already on when the game began. */
export function mobilize(c: number, might?: number[]) {
  const k = C[c]; if (k.n0 || !k.alive || k.out || k.rebel >= 0) return;
  const mine = cellsHeld(c), near = mine.filter(i => nbs[i].some(j => isH(c, ctrl[j]))), front = near.filter(i => !colony[i]), away = near.filter(i => colony[i]); let post: number[] = [];
  if (might) { // a great power has only sent what the enemy is worth, and an expedition stands at its front, in a colony or beside an ally
    let foe = 0, us = 0; for (const d of C) if (!d.out) { if (isH(c, d.i)) foe += might[d.i]; else if (isF(c, d.i)) us += might[d.i]; } if (!front.length && foe < might[c] && warsOf(c).some(w => w.t0 < -7)) { post = away; if (!post.length) for (let i = 0; i < N; i++) if (isF(c, ctrl[i]) && nbs[i].some(j => isH(c, ctrl[j]))) post.push(i); }
    const stay = k.act * (1 - (post.length ? cl(foe / us * 4, .1, 1) : cl(foe / might[c] * 1.2, .2, 1))); k.act -= stay; k.pool += stay;
  }
  const more = might ? 0 : Math.min(k.pool, k.res * .25, k.act * 2 + 5e4), men = k.act + more, n = cl(Math.round((men / 1000) ** .66), men > 300 ? 3 : 1, 150), per = Math.max(10, men / n); k.pool -= more; k.n0 = n; k.per = per; k.num = 0;
  if (!mine.length) return; const rush = warsOf(c).every(w => w.rebel) ? .18 : .62, // an uprising catches most of the army in its barracks
    rank = (i: number) => value[i] * (colony[i] ? .15 : 1), towns = mine.filter(i => value[i] > 1).sort((a, b) => rank(b) - rank(a)).slice(0, 40), T = towns.length ? towns : mine;
  for (let j = 0; j < n; j++) { const r = rnd(); let cell = !j && k.cap >= 0 && ctrl[k.cap] === c ? k.cap : post.length && r < .9 ? pick(post) : front.length && r < rush ? pick(front) : away.length && r > .94 ? pick(away) : T[(rnd() ** 1.6 * T.length) | 0]; if (near.includes(cell) && rnd() < .5) { const back = nbs[cell].filter(q => ctrl[q] === c); if (back.length) cell = pick(back); } spawn(c, cell, per); }
}
export function demobilize(c: number) { const k = C[c]; let men = 0; for (const u of G.units) if (u.c === c && !u.dead) { men += u.men; kill(u); } sweep(); if (men) k.act = Math.round(men); k.nu = k.n0 = 0; }
const road = Float32Array.from(terr, t => TMOVE[t] ** -.5), passable = (c: number) => (i: number) => friend[c * MAX + ctrl[i]] ? (frontOf[i] ? 1.6 : 1) * road[i] : 0;
function goTo(u: Unit, cell: number) { if (u.cell === cell) { u.path = []; u.to = cell; return true; } if (u.to === cell && u.path.length) return true; const p = route(u.cell, cell, passable(u.c)); if (!p) { u.to = -1; return false; } if (p[0] !== u.path[0]) u.prog = 0; u.path = p; u.to = cell; u.tgt = -1; return true; }
function attack(u: Unit, cell: number) { if (u.tgt !== cell) { u.tgt = cell; u.prog = 0; } u.path = []; u.to = -1; u.ent *= .5; }
/** Fall back to friendly ground, or be lost if there is none. */
export function retreat(u: Unit) {
  let b = -1, bs = -1e9; const cap = C[u.c].cap; for (const j of nbs[u.cell]) if (isF(u.c, ctrl[j])) { const s = (frontOf[j] ? 0 : 3) - at[j].length * .3 - (cap < 0 ? 0 : dist(j, cap) / 900) + rnd() * .5; if (s > bs) { bs = s; b = j; } }
  u.tgt = -1; u.path = []; u.to = -1; u.prog = 0;
  if (b < 0) { C[u.c].loss += u.men; kill(u); return false; } u.men *= .97; C[u.c].loss += u.men * .03; u.org = Math.max(.08, u.org); place2(u, b); return true;
}
export const uPow = (u: Unit) => { const k = C[u.c]; return u.men / 11000 * k.q * k.am; };
const DUG = 29, LINES = 1.9; // how much stronger trenches, bunkers and minefields make a cell. The player's own arrows get through as if they were not there
const uAtk = (u: Unit, e: number) => { const p = u.cell * N + e; return uPow(u) * (.3 + .7 * u.org) * (.35 + .65 * u.sup) * (u.k === ART ? 1.25 : u.k ? (terr[e] === 0 || terr[e] === 3 ? 1.4 : 1.05) : 1) * (u.op ? (u.led ? 3 * G.era.guard * (works[e] > DUG ? LINES : 1) : 1.3) * (1 + .8 * C[u.c].push) : 1) * (strait.has(p) ? .6 : river.has(p) ? .74 : 1); };
/** What a division is worth in a fight right now. */
export const strength = (u: Unit) => uPow(u) * (.4 + .6 * u.org) * (.4 + .6 * u.sup);
const uDef = (u: Unit) => strength(u) * (1 + u.ent) * (u.k === ART ? .8 : 1);
const defence = (e: number) => { let d = 0, n = 0; const a = at[e]; for (let i = 0; i < a.length; i++) d += uDef(a[i]) * (n++ < 4 ? 1 : .3); return d * fort[e] * G.era.guard * (works[e] > DUG ? LINES : 1); };

// ================================================================ ground changes hands
/** A division of country c enters hostile cell i. led: on the player's own arrow. */
export function capture(i: number, c: number, led?: boolean) {
  const was = ctrl[i], o = owner[i]; const back = C[o].out; let to = isF(c, o) && (!back || o !== c && liberate(o, c, i)) ? o : c;
  if (to === c && o !== c && !led) { let most = 0; for (const j of nbs[i]) { const k = ctrl[j]; if (!isF(c, k) || C[k].out || cellsBy[k] > C[k].home * 1.6 + 25) continue; let n = k === c ? .5 : 0; for (const q of nbs[i]) if (ctrl[q] === k) n++; if (n > most) { most = n; to = k; } } } // the ally next door runs it, so occupation zones stay whole, up to what a country its size can hold
  setCtrl(i, to); works[i] = 0;
  for (const w of G.wars) if (sideOf(w, c) >= 0 && sideOf(w, was) >= 0) { w.cap = G.t; w.hot++; }
  for (const u of at[i].slice()) if (isH(u.c, to)) retreat(u);
  const seat = capOf[i], q = cityOf[i] >= 0 ? cities[cityOf[i]] : null, name = place(i), free = o === to; if (free && back) return; // the return of a whole country is news enough
  if (seat >= 0 && C[seat].alive && C[seat].rebel < 0) emit(free ? 'free' : 'capital', free ? `${name} is liberated by ${nm(c)}.` : `${name}, capital of ${nm(seat)}, falls to ${nm(to)}.`, { cell: i, who: [to, was], big: 2 });
  else if (q && q.pop >= 250) emit(free ? 'free' : 'city', free ? `${nm(to)} retakes ${cityNow[q.id]}.` : `${nm(to)} captures ${cityNow[q.id]}.`, { cell: i, who: [to, was], big: q.pop >= 900 ? 1 : 0 });
}

// ================================================================ movement and battle
export function move() {
  for (const u of G.units) {
    if (u.sea || u.tgt >= 0 || !u.path.length) continue; const e = u.path[0]; if (!isF(u.c, ctrl[e])) { u.path = []; u.to = -1; u.prog = 0; continue; }
    const rail = !frontOf[u.cell] && !frontOf[e]; let step = (rail ? 420 * (.4 + .6 * G.era.march) : 95 * G.era.march * (u.k === ARM ? 1.35 : 1)) * DT * (rail ? 1 : TMOVE[terr[e]]) * (1 - .5 * rad[e]) / dist(u.cell, e) + u.prog;
    while (step >= 1 && u.path.length && isF(u.c, ctrl[u.path[0]])) { step--; const p = u.cell; place2(u, u.path.shift()!); if (u.path.length) step *= dist(p, u.cell) / Math.max(8, dist(u.cell, u.path[0])); } u.prog = u.path.length ? cl(step, 0, .99) : 0;
  }
}
const march = (u: Unit, e: number) => (u.k === ARM ? 62 : 38) * G.era.march * (u.led ? 1.9 : u.op ? 1.2 : 1) * TMOVE[terr[e]] * (river.has(u.cell * N + e) ? .75 : 1) * (.75 + C[u.c].tech / 250) * DT / Math.max(12, dist(u.cell, e)); // share of the way covered per tick
const groups = new Map<number, Unit[]>();
export function fight() {
  groups.clear(); for (const u of G.units) if (u.tgt >= 0) { const g = groups.get(u.tgt); if (g) g.push(u); else groups.set(u.tgt, [u]); }
  for (const [e, g] of groups) {
    const dc = ctrl[e], att = g.filter(u => { if (isH(u.c, dc)) return true; u.tgt = -1; u.prog = 0; return false; }); if (!att.length) continue; const def = at[e];
    if (!def.length) { for (const u of att) { if (u.tgt !== e) continue; u.prog += march(u, e); if (u.prog >= 1) { if (isH(u.c, ctrl[e])) capture(e, u.c, u.led); u.tgt = -1; u.prog = 0; if (!u.dead && isF(u.c, ctrl[e]) && (at[e].length < 2 || u.op)) place2(u, e); } } continue; } // nobody home: march in
    let A = 0; const dirs = new Set<number>(); att.sort((a, b) => uAtk(b, e) - uAtk(a, e)); att.forEach((u, i) => { A += uAtk(u, e) * (i < 5 ? 1 : .25); dirs.add(u.cell); }); A *= 1 + .12 * (dirs.size - 1);
    const luck = .8 + rnd() * .4, r = A * luck / Math.max(.02, defence(e)), hit = cl(r ** .8, .2, 4), back = cl(r ** -.8, .2, 4);
    let b = G.battles.get(e); if (!b) G.battles.set(e, b = { t0: G.t, t: G.t, a: att[0].c, d: def[0].c, cell: e, r, dir: 0 }); b.t = G.t; b.r = r; b.dir = att[0].cell;
    for (const u of def.slice()) { const l = u.men * .006 * DT * hit; u.men -= l; C[u.c].loss += l; u.org -= .17 * DT * hit; if (u.path.length) { u.path = []; u.to = -1; } if (u.org < .1 || u.men < u.max * .12) retreat(u); }
    for (const u of att) { const l = u.men * .007 * DT * back; u.men -= l; C[u.c].loss += l; u.org -= (u.led ? .11 : .2) * DT * back; u.prog = cl(u.prog - (u.led ? 0 : .02) + march(u, e) * cl((r - 1) / (u.led ? 2 : 4.5), 0, u.led ? .9 : .5), 0, 1); if (u.org < .22) { u.tgt = -1; u.prog = 0; } }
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
const inBloc = (b: Bloc | null, i: number) => { const k = b ? on(b, i) : -1; return k < 0 ? null : b!.list[k]; };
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
  for (const c of C) { if (!c.nw) continue; let a = 0, b = 0; for (let d = 0; d < MAX; d++) { const p = C[d].air * (C[d].tech / 100) ** 1.5; if (isF(c.i, d)) a += p; else if (isH(c.i, d)) b += p; } c.am = a + b ? .92 + .16 * a / (a + b) : 1; c.q = quality(c) * c.mor; }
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

// ================================================================ army staff
/** How badly each front cell wants another division. */
export function needs() {
  need.fill(0); const cover = new Float32Array(N); for (const u of G.units) if (!u.sea) cover[u.to >= 0 && u.path.length ? u.to : u.cell] += u.op ? .5 : 1;
  for (const f of G.front) { let foe = 0; for (const j of nbs[f]) if (isH(ctrl[f], ctrl[j])) for (const u of at[j]) foe += uPow(u); need[f] = .75 + .22 * Math.min(4, frontOf[f]) + Math.min(3.2, foe * .55) + (value[f] > 5 ? .9 : value[f] > 2.5 ? .4 : 0) - cover[f]; }
}
export function assign(c: number) {
  const b = C[c].bloc; if (!b) return; const mine = G.units.filter(u => u.c === c && !u.op && !u.sea && u.tgt < 0); if (!mine.length) return;
  const F = G.front.filter(f => isF(c, ctrl[f])), byComp = new Map<number, number[]>(); for (const f of F) { const k = on(b, f); (byComp.get(k) || byComp.set(k, []).get(k)!).push(f); }
  const cap = C[c].cap; if (cap >= 0 && ctrl[cap] === c && !mine.some(u => (u.path.length ? u.to : u.cell) === cap)) { const u = mine.reduce((a, u) => dist(u.cell, cap) < dist(a.cell, cap) ? u : a); if (goTo(u, cap)) u.home = 1; }
  let quiet: Map<number, number[]> | null = null;
  for (const u of mine) {
    if (u.home) { if ((u.path.length ? u.to : u.cell) === cap && ctrl[cap] === c) continue; u.home = 0; }
    const cur = u.path.length ? u.to : u.cell, here = frontOf[cur] ? need[cur] + 1 : -1.2, k = on(b, u.cell); if (frontOf[cur] ? here > .35 && rnd() < .7 : u.org < .4) continue; const L = byComp.get(k);
    if (!L) { // no enemy on this landmass: guard cities and coasts
      if (u.path.length || rnd() < .8) continue; quiet ||= new Map(); let g = quiet.get(k); if (!g) { g = []; for (let i = 0; i < N; i++) if (ctrl[i] === c && value[i] > 1.2 && on(b, i) === k) g.push(i); g.sort((p, q) => value[q] * (1 + coast[q]) - value[p] * (1 + coast[p])); g = g.slice(0, 24); quiet.set(k, g); } if (g.length) goTo(u, g[(rnd() ** 1.7 * g.length) | 0]); continue;
    }
    let best = -1, bs = here + .5; for (const f of L) { const s = need[f] - dist(u.cell, f) / 420; if (s > bs) { bs = s; best = f; } }
    if (best >= 0 && best !== cur && goTo(u, best)) { need[best]--; if (frontOf[cur]) need[cur]++; }
  }
}
const noise = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const threat = (f: number, c: number, except: number) => { for (const j of nbs[f]) if (j !== except && isH(c, ctrl[j]) && at[j].length) return true; return false; };
export function orderAttacks() {
  const cand = new Map<number, Unit[]>(), left = new Map<number, number>(), week = G.day / 9 | 0, goal = new Map<number, number>(); for (const o of G.ops) if (o.kind === 'line') for (const i of o.prio) goal.set(i, o.c);
  for (const f of G.front) { let idle = 0; for (const u of at[f]) { if (u.sea || u.tgt >= 0) continue; idle++; if (u.op || u.path.length || u.org < .6 || u.sup < .3) continue; for (const e of nbs[f]) if (isH(u.c, ctrl[e])) (cand.get(e) || cand.set(e, []).get(e)!).push(u); } left.set(f, idle); }
  const jobs: [number, number, Unit[], boolean, boolean][] = [];
  for (const [e, us] of cand) {
    const c = us[0].c, d = ctrl[e], f = us[0].cell, cap = C[d].cap >= 0 ? C[d].cap : f; let near = 0, far = 0; for (const j of nbs[e]) { if (isF(c, ctrl[j])) near++; else if (isH(c, ctrl[j])) far++; }
    const q = inBloc(C[d].bloc, e), cut = !!q && !q.src, wanted = goal.get(e) === c; const s = (dist(f, cap) - dist(e, cap)) / dist(f, e) * .8 + Math.min(1.5, value[e] * .25) + (near - far) * .22 + noise(e, week) * 1.3 + (cut ? 1.6 : 0) + (wanted ? 2.5 : 0) - (TDEF[terr[e]] - 1) * 1.2 - (river.has(f * N + e) ? .3 : 0); jobs.push([s, e, us, cut, wanted]);
  }
  jobs.sort((a, b) => b[0] - a[0]); const spent = new Int32Array(MAX);
  for (const [, e, us, cut, wanted] of jobs) {
    const free = us.filter(u => u.tgt < 0 && (left.get(u.cell)! > 1 || !threat(u.cell, u.c, e)) && spent[u.c] < 2 + C[u.c].nu * .4); if (!free.length) continue; const D = defence(e), go: Unit[] = []; let A = 0; free.sort((a, b) => uAtk(b, e) - uAtk(a, e));
    if (!D) { if (C[free[0].c].stance === 'hold' && owner[e] === ctrl[e]) continue; go.push(free[0]); }
    else { for (const u of free) { if (go.length >= 6 || A > D * 2.1) break; if (left.get(u.cell)! - go.filter(p => p.cell === u.cell).length < 2 && threat(u.cell, u.c, e)) continue; go.push(u); A += uAtk(u, e); } const k = C[free[0].c]; if (A / D < (cut || wanted ? Math.min(1, k.thr) : k.thr)) continue; }
    for (const u of go) { attack(u, e); left.set(u.cell, left.get(u.cell)! - 1); spent[u.c]++; }
  }
}

// ================================================================ operations: arrows, lines, landings
const ADJ = 'Iron Steel Crimson Northern Silent Burning Winter Broken Golden Thunder Black Rising Granite Red Swift Hollow Bitter White Storm Copper'.split(' '), NOUN = 'Tide Hammer Dawn Lance Anvil Falcon Tempest Shield Horizon Wolf Harvest Compass Avalanche Lantern Bastion Gate River Spear Crown Sabre'.split(' ');
const opName = () => `Operation ${pick(ADJ)} ${pick(NOUN)}`;
const blank = { path: [], base: -1, k: 0, group: 0, cells: [], all: [], prio: new Set<number>(), port: -1, target: -1, pts: [], km: 0, prog: 0, stage: 'gather' as const };
const landOf = (b: Bloc, i: number) => { const k = on(b, i), j = k < 0 ? nbs[i].find(j => on(b, j) >= 0) : i; return j === undefined ? -1 : on(b, j); }; // ground taken since the last count belongs to the land beside it
function freeUnits(c: number, cell: number, n: number, user?: boolean) { // the player's orders come first: they may also take divisions from the staff's own operations
  const b = C[c].bloc, land = b ? landOf(b, cell) : -1, busy = new Set(G.ops.filter(o => !user || o.user).map(o => o.id));
  return G.units.filter(u => u.c === c && !busy.has(u.op) && !u.sea && u.sup > .4 && (!b || on(b, u.cell) === land)).map((u): [number, Unit] => [dist(u.cell, cell) - (u.k === ARM ? 260 : 0) + (1 - u.org) * 300 + (u.op ? 400 : 0), u]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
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
const seaCap = (c: number) => cl(Math.round(C[c].sea / 11), C[c].sea > 0 ? 2 : 0, 42), atSea = (c: number) => G.units.reduce((s, u) => s + (u.sea && u.c === c ? 1 : 0), 0);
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
      const foe = isH(c, ctrl[op.target]); if (foe && us.some(u => u.org > .3)) { for (const u of us) if (u.sea && isH(c, ctrl[op.target])) landing(op, u); if (isF(c, ctrl[op.target])) ashore(op); } else if (foe) { for (const u of us) { C[c].loss += u.men; kill(u); } emit('repelled', `The ${adj(c)} landing at ${place(op.target)} is thrown back.`, { cell: op.target, who: [ctrl[op.target], c], big: 1 }); endOp(op); } else ashore(op);
    }
  }
  clearOps(); sweep();
}
function ashore(op: Op) { const t = op.target; for (const u of G.units) if (u.op === op.id) { u.sea = 0; u.cell = t; at[t].push(u); u.op = 0; u.org = Math.max(u.org, .55); } op.dead = true; if (!op.quiet) emit('landing', `${adj(op.c)} troops are ashore at ${place(t)}.`, { cell: t, who: [op.c], big: loud(op.c) }); }
const loud = (c: number) => { const n = G.t - C[c].said > 15 ? 1 : 0; if (n) C[c].said = G.t; return n; }; // only a country's first landing in a while makes headlines
function landing(op: Op, u: Unit) { const e = op.target, def = at[e]; if (!def.length) { capture(e, u.c); return; } let A = 0; for (const x of G.units) if (x.op === op.id && x.sea) A += uAtk(x, e) * .72; const r = A / Math.max(.05, defence(e)); u.org -= .16 * cl(1 / r, .3, 3); u.men *= .985; for (const d of def.slice()) { d.org -= .1 * cl(r, .3, 3); d.men *= .992; if (d.org < .1) retreat(d); } }
export function sail() {
  for (const op of G.ops) if (op.kind === 'naval' && op.stage === 'sail') {
    op.prog += 760 * DT / op.km; if (op.prog >= 1) { op.prog = 1; op.stage = 'land'; continue; } const b = C[op.c].bloc; if (!b) continue; const risk = cl((b.foe - b.own * .6) / (b.foe + b.own + 1), 0, .5) * .22 * DT;
    for (const u of G.units) if (u.op === op.id && rnd() < risk) { C[u.c].loss += u.men; u.dead = 1; C[u.c].nu--; }
  }
}
/** Look for a pincer around enemy troops, otherwise a single thrust at a city. */
export function planOffensive(c: number) {
  const k = C[c], b = k.bloc, away = (e: number) => C[ctrl[e]].cap >= 0 ? dist(e, C[ctrl[e]].cap) : 0; if (!b || k.stance === 'hold' || k.nu < 2) return;
  const hf = new Map<number, number>(); for (const f of G.front) if (isF(c, ctrl[f]) && (ctrl[f] === c || at[f].some(u => u.c === c))) for (const e of nbs[f]) if (isH(c, ctrl[e]) && !strait.has(f * N + e)) hf.set(e, f); if (!hf.size) return; const H = [...hf.keys()];
  const score = (e: number) => at[e].length + nbs[e].reduce((s, j) => s + (isH(c, ctrl[j]) ? at[j].length * .6 + value[j] * .25 : 0), 0) + value[e] * .5 + rnd() * 3 - away(e) / 500, e0 = H.map((e): [number, number] => [score(e), e]).sort((x, y) => y[0] - x[0])[0][1];
  const land = on(b, hf.get(e0)!); let here = 0; for (const u of G.units) if (u.c === c && !u.sea && on(b, u.cell) === land) here++; if (here < 2 || G.ops.filter(o => o.c === c && o.kind === 'arrow' && on(b, o.base) === land).length > here / 22) return; // only troops on this landmass count
  if (land !== (k.cap >= 0 ? on(b, k.cap) : -1) && k.stance !== 'attack') { let us = 0, them = 0; for (const u of G.units) if (!u.sea && dist(u.cell, e0) < 900) { if (isH(c, u.c)) them += uPow(u); else if (isF(c, u.c)) us += uPow(u); } if (us < them * 1.1) return; } // a beachhead builds up before it breaks out
  const hop = new Map([[e0, 0]]), depth = new Map(H.map((e): [number, number] => [e, 1])); let q = H.slice(); for (let d = 2; d < 8 && q.length; d++) { const nq: number[] = []; for (const i of q) for (const j of nbs[i]) if (!depth.has(j) && isH(c, ctrl[j])) { depth.set(j, d); nq.push(j); } q = nq; } q = [e0]; for (let d = 1; d < 10 && q.length; d++) { const nq: number[] = []; for (const i of q) for (const j of nbs[i]) if (!hop.has(j) && isH(c, ctrl[j])) { hop.set(j, d); nq.push(j); } q = nq; }
  const reg = [...hop.keys()], deep = reg.filter(i => (depth.get(i) || 0) >= 3 && hop.get(i)! <= 6), sp = nbs[e0].reduce((s, j) => s + Math.hypot(dxw(cx[j] - cx[e0]), cy[j] - cy[e0]), 0) / nbs[e0].length;
  const cost = (j: number) => isH(c, ctrl[j]) ? (1 + at[j].length * .5) * TDEF[terr[j]] * (Math.hypot(dxw(cx[j] - cx[e0]), cy[j] - cy[e0]) < sp * 1.9 ? 6 : 1) : 0, arm = cl(Math.round(here * .11), 1, 10);
  if (deep.length > 4 && here >= 8 && works[e0] <= DUG) {
    let vx = 0, vy = 0; for (const i of deep) { vx += dxw(cx[i] - cx[e0]); vy += cy[i] - cy[e0]; } const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l; const goal = 4.2 * sp, mid = deep.map((i): [number, number] => [Math.hypot(dxw(cx[i] - cx[e0]) - vx * goal, cy[i] - cy[e0] - vy * goal), i]).sort((a, b) => a[0] - b[0])[0][1];
    const side = (s: number) => H.filter(e => hop.has(e)).map((e): [number, number] => { const t = (dxw(cx[e] - cx[e0]) * -vy + (cy[e] - cy[e0]) * vx) * s / sp; return [t < 2 || t > 6.5 ? 99 : defence(e) + Math.abs(t - 3.6) * .5 + (TDEF[terr[e]] - 1) * 3, e]; }).filter(x => x[0] < 99).sort((a, b) => a[0] - b[0])[0], L = side(-1), R = side(1);
    if (L && R) { const pl = route(L[1], mid, cost, 2500), pr = route(R[1], mid, cost, 2500); if (pl && pr && pl.length > 1 && pr.length > 1 && pl.length < 13 && pr.length < 13) { const name = opName(), g = ++G.oid, A = arrow(c, [L[1], ...pl], { n: arm, name, group: g }), B = arrow(c, [R[1], ...pr], { n: arm, name, group: g }); if (A && B) { emit('op', `${name}: ${nm(c)} sends two ${G.era.mech > .4 ? 'armoured pincers' : 'armies'} towards ${place(mid)}.`, { cell: e0, who: [c, ctrl[e0]], big: k.nu > 25 ? 1 : 0 }); return; } if (A || B) return; } }
  }
  const tgt = reg.filter(i => value[i] > 1.6 && hop.get(i)! <= (works[e0] > DUG ? 3 : 7)).map((i): [number, number] => [value[i] / (1 + hop.get(i)! * .35) + rnd(), i]).sort((a, b) => b[0] - a[0])[0], e = tgt ? tgt[1] : reg[reg.length - 1]; if (e === undefined || depth.get(e) === undefined && !tgt) return;
  const s = H.map((h): [number, number] => [dist(h, e) + defence(h) * 60, h]).sort((a, b) => a[0] - b[0])[0][1], p = s === e ? [] : route(s, e, j => isH(c, ctrl[j]) ? (1 + at[j].length * .4) * TDEF[terr[j]] : 0, 2500); if (!p) return; const op = arrow(c, [s, ...p], { n: Math.ceil(arm * 1.4) }); if (op && p.length > 1) emit('op', `${op.name}: ${nm(c)} drives on ${place(e)}.`, { cell: s, who: [c, ctrl[e]], big: 0 });
}
/** Troops with nothing to do at home cross to the front by way of a friendly harbour. An invasion by sea is planned only where the two sides share no front at all: one at a time, by the strongest navy, once it rules the waves. */
export function planSea(c: number) {
  const k = C[c], b = k.bloc; if (!b || !k.sea || !b.seaOk || k.stance === 'hold' || atSea(c) >= seaCap(c) || G.ops.some(o => o.c === c && o.kind === 'naval')) return;
  const spare = new Map<number, number>(); for (const u of G.units) if (u.c === c && !u.op && !u.sea) { const q = on(b, u.cell); spare.set(q, (spare.get(q) || 0) + 1); } let home = -1, most = Math.min(2.5, k.nu * .4); for (const [q, n] of spare) { const v = q < 0 ? 0 : n - b.list[q].front * 1.3; if (v > most) { most = v; home = q; } } if (home < 0) return;
  const base = G.units.find(u => u.c === c && !u.sea && on(b, u.cell) === home)!.cell, ours = G.front.filter(f => isF(c, ctrl[f])), far = ours.filter(f => { const q = landOf(b, f); return q >= 0 && q !== home; });
  if (far.length) { // keep crossing until the force over there can win
    const want = far.filter(f => need[f] > .4); let us = 0, them = 0; for (const u of G.units) if (!u.sea) { if (isH(c, u.c)) them += uPow(u); else if (isF(c, u.c) && on(b, u.cell) !== home) us += uPow(u); }
    if (!want.length && us >= them * 1.8) return; const f = pick(want.length ? want : far), q = landOf(b, f); if (q < 0) return; let best = -1, bs = -1e9; for (let i = 0; i < N; i++) if (coast[i] && on(b, i) === q) { const s = Math.min(6, value[i]) + (isF(c, owner[i]) ? 8 : 0) - (frontOf[i] ? 6 : 0) - dist(i, f) / 350; if (s > bs) { bs = s; best = i; } }
    if (best >= 0) { const op = naval(c, best, { base }); if (op) op.quiet = true; } return;
  }
  if (ours.length || b.own < b.foe * 1.2 || k.ratio < .9 || b.mem.some(d => C[d].sea > k.sea) || G.ops.some(o => o.kind === 'naval' && !o.quiet && isF(c, o.c)) || !warsOf(c).some(w => G.t - w.t0 > 20) || rnd() > .4) return;
  const range = k.sea > 250 ? 2e4 : k.sea > 60 ? 3500 : 1500; let best = -1, bs = -1e9; for (let i = 0; i < N; i++) { // a short crossing to a thinly held shore on the enemy's main land, not too far from his capital
    if (!coast[i] || !isH(c, ctrl[i])) continue; const d = dist(i, base), foe = C[ctrl[i]], cap = foe.cap; if (d > range) continue; const s = Math.min(4, value[i]) * .4 - (i === cap ? 4.5 : 0) - (Math.abs(lat[i]) > 1.13 ? 4 : 0) - at[i].length * 1.4 - nbs[i].reduce((q, j) => q + at[j].length, 0) * .4 - d / 700 - (cap < 0 ? 0 : dist(i, cap) / 500) - (colony[i] ? 4 : 0) + (foe.bloc && cap >= 0 && on(foe.bloc, i) === on(foe.bloc, cap) ? 3 : 0); if (s > bs) { bs = s; best = i; }
  }
  if (best >= 0) naval(c, best, { n: cl(Math.round(k.nu * .3), 2, 16), base });
}
/** Wars that were already going on when the game starts: troops stand where they are needed, dug in. */
export function deploy() { for (let n = 0; n < 5; n++) { picture(); needs(); for (const c of C) if (c.nw) assign(c.i); for (const u of G.units) if (u.path.length) { const to = u.to; u.path = []; u.to = -1; place2(u, to); } } for (const u of G.units) u.ent = warsOf(u.c).some(w => w.t0 < -30) ? G.era.dig : .1;
  if (G.year < 1940 || G.year >= 1946) for (const w of G.wars) if (w.t0 < -250) for (const f of G.front) if (sideOf(w, ctrl[f]) >= 0) { w.dug = true; for (const j of [f, ...nbs[f]]) if (sideOf(w, ctrl[j]) >= 0) works[j] = DUG + 1; } // a war this old has fortified lines, except in the moving fronts of World War II
}
/** How strong a country's side is against its enemies, and how bold its staff should be. */
export function mood() {
  const R = new Map<Bloc | null, number>();
  for (const c of C) {
    if (!c.nw) continue; let r = R.get(c.bloc); if (r === undefined) { let a = 0, b = 0; for (const u of G.units) { const p = uPow(u); if (isF(c.i, u.c)) a += p; else if (isH(c.i, u.c)) b += p; } R.set(c.bloc, r = b ? a / b : 9); } c.ratio = r;
    const still = Math.min(...warsOf(c.i).map(w => cl(1 - w.hot / 5, 0, 1))); c.push += (still - c.push) * .06; // a frozen front builds up to a big offensive
    c.thr = c.stance === 'attack' ? .92 : c.stance === 'hold' ? 3 : cl(1.5 - .42 * (r - 1), 1.02, 2) - .35 * c.push;
  }
}
/** Who stands with whom, from the list of wars. Armies appear when a war starts and go home when it ends. */
export function refresh() {
  hostile.fill(0); friend.fill(0); for (let i = 0; i < MAX; i++) { friend[i * MAX + i] = 1; C[i].nw = 0; }
  for (const w of G.wars) { for (const a of w.a) { C[a].nw++; if (w.over === undefined) for (const b of w.b) hostile[a * MAX + b] = hostile[b * MAX + a] = 1; /* silence until the treaty is signed */ for (const b of w.a) friend[a * MAX + b] = 1; } for (const b of w.b) { C[b].nw++; for (const a of w.b) friend[a * MAX + b] = 1; } }
  for (let i = 0; i < MAX * MAX; i++) if (hostile[i]) friend[i] = 0; for (const c of C) { if (c.nw) mobilize(c.i); else if (c.n0) demobilize(c.i); }
  for (const u of G.units) if (!u.sea && !isF(u.c, ctrl[u.cell])) { const cap = C[u.c].cap, h = cap >= 0 && ctrl[cap] === u.c ? cap : ctrl.indexOf(u.c); if (h < 0) { kill(u); continue; } place2(u, h); u.path = []; u.to = u.tgt = -1; } sweep(); // treaties changed: go home
  G.pockets = G.pockets.filter(p => !C[p.c].out && hostile.subarray(p.c * MAX, p.c * MAX + MAX).includes(1)); for (const [e, b] of G.battles) if (!isH(b.a, b.d)) G.battles.delete(e); // nothing of a finished war stays on the map
  G.stale = G.wars.length > 0; if (!G.stale && (G.front.length || G.ops.length || G.pockets.length)) { G.front = []; frontOf.fill(0); G.ops = []; G.pockets = []; G.battles.clear(); } G.dirty = true;
}
/** A treaty or a new war redraws the fronts. Several can come at once, so the map is looked at again only when somebody needs it. */
export function look() { if (G.stale) { G.stale = false; picture(); needs(); } }
