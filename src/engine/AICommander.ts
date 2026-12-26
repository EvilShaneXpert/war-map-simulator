// The AI: the staff that runs every front of a war, and the governments that make alliances and start wars of their own.
import { N, cl, coast, cx, cy, dist, dxw, lat, nbs, place, provName, river, route, strait, terr } from './geo.ts';
import type { Ideology } from '../data/nations.ts';
import { C, G, MAX, TDEF, allied, alliesOf, at, colony, ctrl, emit, fights, frontOf, isF, isH, need, nm, opinion, owner, pick, power, rnd, setOpinion, sideOf, value, warsOf, works, type Bloc, type Country, type Unit } from './state.ts';
import { DUG, arrow, atSea, attack, defence, goTo, inBloc, landOf, naval, on, opName, picture, place2, refresh, seaCap, uAtk, uPow } from './war.ts';
import { ally, declareWar, endWar, enter, join, leavePact, nuke, peace, theWar } from './politics.ts';

// ================================================================ the staff of every army
/** How badly each front cell wants another division. */
export function needs() {
  need.fill(0); const cover = new Float32Array(N); for (const u of G.units) if (!u.sea) cover[u.to >= 0 && u.path.length ? u.to : u.cell] += u.op ? .5 : 1;
  for (const f of G.front) { let foe = 0; for (const j of nbs[f]) if (isH(ctrl[f], ctrl[j])) for (const u of at[j]) foe += uPow(u); need[f] = .75 + .22 * Math.min(4, frontOf[f]) + Math.min(3.2, foe * .55) + (value[f] > 5 ? .9 : value[f] > 2.5 ? .4 : 0) - cover[f]; }
}
export function assign(c: number) {
  const b = C[c].bloc; if (!b) return; const mine = G.units.filter(u => u.c === c && !u.op && !u.sea && u.tgt < 0); if (!mine.length) return;
  const F = G.front.filter(f => isF(c, ctrl[f])), byComp = new Map<number, number[]>(); for (const f of F) { const k = on(b, f); (byComp.get(k) || byComp.set(k, []).get(k)!).push(f); }
  const cap = C[c].cap; if (cap >= 0 && ctrl[cap] === c && !mine.some(u => (u.path.length ? u.to : u.cell) === cap)) { const near = mine.filter(u => on(b, u.cell) === on(b, cap)), u = near.length ? near.reduce((a, u) => dist(u.cell, cap) < dist(a.cell, cap) ? u : a) : null; if (u && goTo(u, cap)) u.home = 1; }
  // an army without a front of its own goes a long way to stand beside its friends, but leaves a third of its divisions at home
  const own = F.some(f => ctrl[f] === c), way = own ? 420 : 1500; let lend = own ? 999 : Math.ceil(C[c].nu * .65) - mine.filter(u => frontOf[u.path.length ? u.to : u.cell]).length;
  let quiet: Map<number, number[]> | null = null;
  for (const u of mine) {
    if (u.home) { if ((u.path.length ? u.to : u.cell) === cap && ctrl[cap] === c) continue; u.home = 0; }
    const cur = u.path.length ? u.to : u.cell, here = frontOf[cur] ? need[cur] + 1 : -1.2 - Math.max(0, at[u.cell].length - 6) * .5, // a crowd in the rear goes to the front even where that is full
       k = on(b, u.cell); if (frontOf[cur] ? here > .35 && rnd() < .7 : u.org < .4) continue; const L = byComp.get(k);
    if (!L) { // no enemy on this landmass: guard cities and coasts
      if (u.path.length || rnd() < .8) continue; quiet ||= new Map(); let g = quiet.get(k); if (!g) { g = []; for (let i = 0; i < N; i++) if (ctrl[i] === c && value[i] > 1.2 && on(b, i) === k) g.push(i); g.sort((p, q) => value[q] * (1 + coast[q]) - value[p] * (1 + coast[p])); g = g.slice(0, 24); quiet.set(k, g); } if (g.length) goTo(u, g[(rnd() ** 1.7 * g.length) | 0]); continue;
    }
    if (!frontOf[cur] && lend <= 0) continue; let best = -1, bs = here + .5; for (const f of L) { const s = need[f] - dist(u.cell, f) / way; if (s > bs) { bs = s; best = f; } }
    if (best >= 0 && best !== cur && goTo(u, best)) { need[best]--; if (frontOf[cur]) need[cur]++; else lend--; }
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
  const k = C[c], b = k.bloc; if (!b || !b.seaOk || k.stance === 'hold' || atSea(c) >= seaCap(c) || G.ops.filter(o => o.c === c && o.kind === 'naval').length >= (k.sea > 250 ? 3 : 1)) return;
  const spare = new Map<number, number>(); for (const u of G.units) if (u.c === c && !u.op && !u.sea) { const q = on(b, u.cell); spare.set(q, (spare.get(q) || 0) + 1); } let home = -1, most = Math.min(2.5, k.nu * .4); for (const [q, n] of spare) { const v = q < 0 ? 0 : n - b.list[q].front * 1.3; if (v > most) { most = v; home = q; } } if (home < 0) return;
  const base = G.units.find(u => u.c === c && !u.sea && on(b, u.cell) === home)!.cell, ours = G.front.filter(f => isF(c, ctrl[f])), far = ours.filter(f => { const q = landOf(b, f); return q >= 0 && q !== home; });
  if (far.length) { // keep crossing until the force over there can win
    const want = far.filter(f => need[f] > .4); let us = 0, them = 0; for (const u of G.units) if (!u.sea) { if (isH(c, u.c)) them += uPow(u); else if (isF(c, u.c) && on(b, u.cell) !== home) us += uPow(u); }
    if (!want.length && us >= them * 1.8) return; const f = pick(want.length ? want : far), q = landOf(b, f); if (q < 0) return; let best = -1, bs = -1e9; for (let i = 0; i < N; i++) if (coast[i] && on(b, i) === q) { const s = Math.min(6, value[i]) + (isF(c, owner[i]) ? 8 : 0) - (frontOf[i] ? 6 : 0) - dist(i, f) / 350; if (s > bs) { bs = s; best = i; } }
    if (best >= 0) { const op = naval(c, best, { base }); if (op) op.quiet = true; } return;
  }
  if (ours.length || !k.sea || G.ops.some(o => o.c === c && o.kind === 'naval') || b.own < b.foe * 1.2 || k.ratio < .9 || b.mem.some(d => C[d].sea > k.sea) || G.ops.some(o => o.kind === 'naval' && !o.quiet && isF(c, o.c)) || !warsOf(c).some(w => G.t - w.t0 > 20) || rnd() > .4) return;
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
