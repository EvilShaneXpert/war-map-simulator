// The war on the map: divisions, arrows, fleets, battles, pockets, unrest, and short captions when something big happens.
import { N, arc, cities, cityOf, cl, coast, cx, cy, dxw, nbs, offshore, place } from './geo.ts';
import { C, G, at, capOf, ctrl, isF, isH, nm, onNews, sideOf, value, type Unit } from './state.ts';
import { calm, cam, ease, lerp, scale, toScreen, unroll, view, visible } from './camera.ts';
import { LITE, cellA, cellArcs } from './shapes.ts';
import { Arrows, Sprites, ink, wide, type RGB } from './sprites.ts';
import { clash, freshBoxes, seatId, spot } from './labels.ts';

const RED: RGB = [214, 48, 40], BLUE: RGB = [52, 116, 220], WHITE = ink('#fff'), DARK = ink('#070a10', .92), fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const sideFor = (c: number) => { const w = G.wars.find(w => sideOf(w, c) >= 0); return w && sideOf(w, c) ? 1 : 0; };
/** Counted up whenever the game has finished a step. */
export const beat = { n: 0 };

// ================================================================ worked out once a day
let sections: { c: number; x: number; y: number; nx: number; ny: number; men: number; r: number; now?: [number, number, number] }[] = [], patrols: { at: [number, number]; c: number }[] = [];
/** Troop totals for each long stretch of front, and fleets off blockaded ports. */
export function measure() {
  const on = new Set(G.front), done = new Set<number>(), old = sections; sections = []; for (const f of G.front) {
    if (done.has(f)) continue; const c = ctrl[f], cells: number[] = [], st = [f]; done.add(f); while (st.length) { const i = st.pop()!; cells.push(i); for (const j of nbs[i]) if (on.has(j) && !done.has(j) && isF(c, ctrl[j])) { done.add(j); st.push(j); } } if (cells.length < 5) continue;
    let men = 0, mx = 0, my = 0; const back = new Set(cells); for (const i of cells) { mx += dxw(cx[i] - cx[f]); my += cy[i]; for (const j of nbs[i]) if (isF(c, ctrl[j])) back.add(j); } for (const i of back) for (const u of at[i]) men += u.men; if (!men) continue; mx = cx[f] + mx / cells.length; my /= cells.length;
    const far = (i: number) => Math.hypot(dxw(cx[i] - mx), cy[i] - my), mid = cells.reduce((a, i) => far(i) < far(a) ? i : a, f); let nx = 0, ny = 0; for (const i of [mid, ...nbs[mid].filter(j => on.has(j) && isF(c, ctrl[j]))]) for (const j of nbs[i]) if (isH(c, ctrl[j])) { nx += dxw(cx[i] - cx[j]); ny += cy[i] - cy[j]; } const l = Math.hypot(nx, ny) || 1; let r = 0; for (const i of cells) r = Math.max(r, Math.hypot(dxw(cx[i] - cx[mid]), cy[i] - cy[mid])); const near = old.filter(o => o.c === c && o.now && Math.hypot(dxw(o.x - cx[mid]), o.y - cy[mid]) < 700)[0]; sections.push({ c, x: cx[mid], y: cy[mid], nx: nx / l, ny: ny / l, men, r, now: near?.now }); if (near) near.now = undefined;
  } sections.sort((a, b) => b.men - a.men);
  patrols = []; for (const c of C) if (c.choked && c.nw && !c.out) { const by = C.filter(d => isH(c.i, d.i) && d.sea).sort((a, b) => b.sea - a.sea)[0]; if (!by) continue; const ports: number[] = []; for (let i = 0; i < N; i++) if (coast[i] && ctrl[i] === c.i && value[i] > 1) ports.push(i); for (const i of ports.sort((a, b) => value[b] - value[a]).filter((i, k, L) => !L.slice(0, k).some(j => Math.hypot(dxw(cx[i] - cx[j]), cy[i] - cy[j]) < 1400)).slice(0, 3)) { const p = offshore(i); if (p) patrols.push({ at: p, c: by.i }); } }
}

// ================================================================ where divisions stand
interface Seat { x: number; y: number; nx: number; ny: number; to: [number, number, number, number]; near: boolean }
const seat = new WeakMap<Unit, Seat>(); let seated = -1;
function frontArcs(i: number) { const out: number[][] = []; let L = 0; for (let q = cellArcs.at[i]; q < cellArcs.at[i + 1]; q++) { const a = cellArcs.list[q] >> 1, o = (arc.l[a] - 1 === i ? arc.r[a] : arc.l[a]) - 1; if (o < 0 || !isH(ctrl[i], ctrl[o])) continue; const s = LITE.start[a], e = LITE.start[a + 1] - 1, x0 = LITE.P[2 * s], y0 = LITE.P[2 * s + 1], x1 = LITE.P[2 * e], y1 = LITE.P[2 * e + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1; out.push([x0, y0, x1, y1, l]); L += l; } return { out, L }; }
function along(A: ReturnType<typeof frontArcs>, t: number, i: number): [number, number, number, number] { // a point on a cell's front, and the way back from it to the middle of the cell
  let d = t * A.L; for (const [x0, y0, x1, y1, l] of A.out) { if (d > l) { d -= l; continue; } const x = lerp(x0, x1, d / l), y = lerp(y0, y1, d / l); return [x, y, dxw(cx[i] - x), cy[i] - y]; } return [cx[i], cy[i], 0, 0];
}
function seats(dt: number) {
  const rate = 1 - Math.exp(-dt / 170); if (seated !== beat.n) {
    seated = beat.n; const line = new Set(G.front), slots = new Map<number, { n: number; of: number; arcs: ReturnType<typeof frontArcs> }>(), stands = (v: Unit) => !(v.path.length && v.tgt < 0);
    for (const u of G.units) {
      if (u.sea) continue; let to: Seat['to'], near = false; const i = u.cell;
      if (!stands(u)) { const j = u.path[0]; to = [cx[i] + dxw(cx[j] - cx[i]) * u.prog, lerp(cy[i], cy[j], u.prog), 0, 0]; }
      else if (line.has(i)) { near = true; let s = slots.get(i); if (!s) slots.set(i, s = { n: 0, of: at[i].reduce((n, v) => n + (stands(v) ? 1 : 0), 0), arcs: frontArcs(i) }); to = along(s.arcs, (s.n++ + .5) / s.of, i); if (u.tgt >= 0) { to[2] *= .55; to[3] *= .55; } }
      else if (cityOf[i] >= 0) { const [x, y] = spot(capOf[i] === ctrl[i] ? seatId(ctrl[i]) : cityOf[i]); to = [x, y, 0, 1e4]; } // below the town, so its star and name stay in sight
      else { const r = at[i].length > 1 ? Math.sqrt(cellA[i]) * .2 : 0, a = u.id * 2.4; to = [cx[i] + Math.cos(a) * r, cy[i] + Math.sin(a) * r, 0, 0]; }
      const s = seat.get(u); if (!s) seat.set(u, { x: to[0], y: to[1], nx: to[2], ny: to[3], to, near }); else { s.to = to; s.near = near; if (Math.abs(dxw(to[0] - s.x)) + Math.abs(to[1] - s.y) > 4000) { s.x = to[0]; s.y = to[1]; } }
    }
  }
  for (const u of G.units) { const s = seat.get(u); if (!s) { if (!u.sea) seated = -1; continue; } s.x += dxw(s.to[0] - s.x) * rate; s.y += (s.to[1] - s.y) * rate; s.nx += (s.to[2] - s.nx) * rate; s.ny += (s.to[3] - s.ny) * rate; }
}
interface Stack { x: number; y: number; c: number; n: number; hot: number; org: number; who: Map<number, number> }
function drawUnits(S: Sprites) { // divisions of one side standing close together share a counter, under the flag of the largest contingent
  const k = scale(), e = cl(.8 + cam.z * .16, .84, 1.3), w = 35 * e, h = 18 * e, gx = w * 1.05, gy = h * 1.25, push = h * .5 + 9, hash = new Map<number, Stack[]>(), side = new Map<number, number>(), list: Stack[] = [];
  for (const u of G.units) {
    const s = seat.get(u); if (!s || u.sea || !s.near && !u.op && cam.z < .62) continue; const l = Math.hypot(s.nx, s.ny), m = l ? Math.min(push / k, l * .9) / l : 0, [x, y] = toScreen(s.x + s.nx * m, s.y + s.ny * m); if (x < -30 || x > view.w + 30 || y < -30 || y > view.h + 30) continue;
    const a0 = Math.floor(x / gx), b0 = Math.floor(y / gy); let q: Stack | null = null; for (let b = -1; b < 2 && !q; b++) for (let a = -1; a < 2 && !q; a++) for (const t of hash.get((b0 + b) * 4096 + a0 + a) || []) if ((t.c === u.c || isF(t.c, u.c)) && Math.abs(t.x - x) < gx && Math.abs(t.y - y) < gy) { q = t; break; }
    if (q) { q.n++; q.org += u.org; q.who.set(u.c, (q.who.get(u.c) || 0) + 1); if (u.tgt >= 0) q.hot++; } else { q = { x, y, c: u.c, n: 1, hot: u.tgt >= 0 ? 1 : 0, org: u.org, who: new Map([[u.c, 1]]) }; list.push(q); const id = b0 * 4096 + a0; hash.has(id) ? hash.get(id)!.push(q) : hash.set(id, [q]); }
  }
  list.sort((a, b) => a.y - b.y); for (const q of list) {
    if (q.who.size > 1) q.c = [...q.who].reduce((a, b) => b[1] > a[1] ? b : a)[0]; let s = side.get(q.c); if (s === undefined) side.set(q.c, s = sideFor(q.c)); const c = s ? BLUE : RED; if (q.hot) S.glow(q.x, q.y, w * .82, ink('#ffb02e', .6), 1.6); if (q.n > 1) S.box(q.x + 2.2, q.y - 2.4, w, h, 3.5 * e, ink('#11161f', .95), ink(c, .75), 1); S.box(q.x, q.y, w, h, 3.5 * e, ink('#11161f', .96), ink(q.hot ? [255, 190, 70] : c), 1.5);
    S.flag(q.c, q.x - w * .22, q.y - .8 * e, 14 * e, 10.5 * e, { round: 1.5 }); S.text(String(q.n), q.x + w * .24, q.y - .6 * e, 11.6 * e, WHITE, { face: 'bold' }); const o = cl(q.org / q.n, 0, 1), bw = (w - 7) * o; if (bw > 1) S.box(q.x - (w - 7 - bw) / 2, q.y + h / 2 - 2.6, bw, 1.8, .9, ink(o > .6 ? [122, 200, 120] : o > .3 ? [240, 190, 80] : [236, 90, 70]));
  }
}

// ================================================================ operations
const born = new WeakMap<object, number>(), age = (o: object) => { let t = born.get(o); if (t === undefined) born.set(o, t = performance.now()); return performance.now() - t; };
function arrow(A: Arrows, S: Sprites, P: [number, number][], half: number, c: RGB, name: string, user: boolean, grow = 1) {
  const m = A.add(P, half, c, { grow, line: ink('#fff', user ? .95 : .5), rim: user ? 1.7 : 1 }); if (!m || !name || m.half < 5) return; const em = cl(m.half * 1.25, 9, 13), w = wide(name) * em; if (m.full < w + 50 || clash(m.x - w / 2, m.y - 9, w, 18)) return; S.text(name, m.x, m.y, em, WHITE, { angle: m.angle, line: ink('#1a0505', .6), rim: 1.4, soft: 1 });
}
function drawOps(A: Arrows, S: Sprites) {
  for (const o of G.ops) {
    const c = sideFor(o.c) ? BLUE : RED;
    if (o.kind === 'arrow') { const all = [o.base, ...o.path], P = unroll(all.slice(Math.max(0, o.k - 2)).map((i): [number, number] => [cx[i], cy[i]])); if (visible(P)) arrow(A, S, P, cl((4.8 + Math.sqrt(o.path.length) * .85) * cl(cam.z, .55, 1.5), 3.5, 12), c, o.name.replace(/^Operation /, ''), o.user, calm.matches ? 1 : ease(0, 900, age(o))); }
    else if (o.kind === 'naval') {
      const P = unroll(o.pts); if (!visible(P)) continue; S.path(P, 1.9, ink(o.quiet ? [180, 206, 240] : [255, 255, 255], o.quiet ? .4 : .75), 7, 6);
      const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const d = o.prog * D[D.length - 1]; let i = 1; while (i < D.length - 1 && D[i] < d) i++; const t = (d - D[i - 1]) / (D[i] - D[i - 1] || 1), n = G.units.reduce((s, u) => s + (u.op === o.id ? 1 : 0), 0), e = P[P.length - 1]; if (!o.quiet) S.ring(e[0], e[1], 9 + (calm.matches ? 0 : Math.sin(performance.now() / 260) * 2), 2, ink(c.map(v => Math.min(255, v * 1.3)) as RGB, .95)); fleet(S, lerp(P[i - 1][0], P[i][0], t), lerp(P[i - 1][1], P[i][1], t), o.c, n);
    } else if (o.kind === 'line' && o.user) { const P = unroll(o.all.map((i): [number, number] => [cx[i], cy[i]])); if (visible(P)) { S.path(P, 6.5, ink('#0a0e15', .9)); S.path(P, 3.4, ink('#f4efe0'), 9, 7); } }
  }
}
function fleet(S: Sprites, x: number, y: number, c: number, n: number) { S.icon('ship', x, y, 27, ink('#e9eef6'), { line: ink('#071120'), rim: 2 }); S.flag(c, x - 1, y - 15, 13, 9.75, { round: 1 }); if (n) S.text(String(n), x + 1, y + 15, 11, WHITE, { face: 'bold', line: DARK, rim: 2.4 }); }

// ================================================================ battles, totals, pockets, unrest
function drawBattles(S: Sprites) {
  const L: [number, [number, number], number, number][] = []; for (const b of G.battles.values()) { const p = toScreen(cx[b.dir] + dxw(cx[b.cell] - cx[b.dir]) * .55, lerp(cy[b.dir], cy[b.cell], .55)); if (p[0] < -20 || p[0] > view.w + 20 || p[1] < -20 || p[1] > view.h + 20) continue; L.push([at[b.cell].length + (cityOf[b.cell] >= 0 ? Math.sqrt(cities[cityOf[b.cell]].pop) / 9 : 0) + Math.min(4, G.t - b.t0), p, b.cell, b.t0]); }
  L.sort((a, b) => b[0] - a[0]); const put: [number, number][] = []; let named = 0; for (const [w, p, cell, t0] of L) {
    if (put.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 36)) continue; put.push(p); if (put.length > 26) break; const big = w > 7, r = big ? 9 : 6.5; S.box(p[0], p[1], 2 * r, 2 * r, r, ink([196, 36, 30]), ink('#fff', .94), 1.4); S.icon('swords', p[0], p[1], r * 1.25, WHITE);
    if (big && cityOf[cell] >= 0 && cam.z > .6 && named < 6 && G.t - t0 >= 1) { const t = 'Battle of ' + place(cell), tw = wide(t) * 11.5; if (!clash(p[0] - tw / 2, p[1] + 11, tw, 14)) { named++; S.text(t, p[0], p[1] + 18, 11.5, WHITE, { line: DARK, rim: 2.8 }); } }
  }
}
function drawTotals(S: Sprites, dt: number) { // they glide along with the front, and the smaller of two that would overlap is left out
  const k = scale(), rate = calm.matches ? 1 : 1 - Math.exp(-dt / 400), put: [number, number][] = []; for (const s of sections) {
    let to = Math.atan2(s.nx, -s.ny); if (to > Math.PI / 2) to -= Math.PI; else if (to < -Math.PI / 2) to += Math.PI; const o = (46 + cam.z * 5) / k, tx = s.x + s.nx * o, ty = s.y + s.ny * o, p = s.now ??= [tx, ty, to]; if (Math.abs(to - p[2]) > Math.PI / 2) p[2] += to > p[2] ? Math.PI : -Math.PI; p[0] += dxw(tx - p[0]) * rate; p[1] += (ty - p[1]) * rate; p[2] += (to - p[2]) * rate; const a = p[2];
    if (s.r * k < 70 || put.length > 7) continue; const [x, y] = toScreen(p[0], p[1]); if (x < 30 || x > view.w - 30 || y < 30 || y > view.h - 30 || put.some(q => Math.abs(q[0] - x) < 88 && Math.abs(q[1] - y) < 44)) continue; put.push([x, y]); S.text(fmt(s.men), x, y, 16.5, WHITE, { face: 'bold', angle: a, line: ink('#080b12', .85), rim: 3.6 });
  }
}
function drawUnrest(S: Sprites, t: number) {
  for (const r of G.riots) { const a = 1 - (G.t - r.t) / 12; if (a <= 0 || C[ctrl[r.cell]].rebel >= 0 && r.big < 2) continue; const [x, y] = toScreen(cx[r.cell], cy[r.cell]); if (x < -30 || x > view.w + 30 || y < -30 || y > view.h + 30 || cam.z < .45 && !r.big) continue; const up = r.big > 1, e = (up ? 19 : 13) * cl(.75 + cam.z * .25, .8, 1.3), f = calm.matches ? 0 : Math.sin(t / 130 + r.cell) * .06, o = Math.min(1, a * 2.4); S.glow(x, y, e * 1.7, ink(up ? '#ff5a3c' : '#ff9a30', .55 * o), 1.7); S.icon(up ? 'fist' : 'flame', x, y, e * (1 + f), ink(up ? '#fff1e8' : '#ffd27a', o), { line: ink(up ? '#b3200f' : '#8c2a06', o), rim: 2 }); }
  for (const w of G.wars) if (w.rebel) { const c = C[w.lead[0]]; if (c.cap < 0 || cam.z < .3) continue; const [x, y] = toScreen(cx[c.cap], cy[c.cap]); if (x < -90 || x > view.w + 90 || y < -40 || y > view.h + 40) continue; const text = w.name, tw = wide(text) * 11.5; if (!clash(x - tw / 2, y - 42, tw, 15)) S.text(text, x, y - 34, 11.5, ink('#ffc9a6'), { line: DARK, rim: 2.8 }); }
}
const fx: { kind: 'text' | 'nuke'; x: number; y: number; t: number; life: number; title?: string; sub?: string; ink?: string; big?: boolean }[] = [];
export const lively = () => fx.length > 0 || G.nukes.length > 0 || G.riots.length > 0;
onNews(e => {
  if (e.cell < 0) return; const p = { x: cx[e.cell], y: cy[e.cell], t: performance.now(), life: 3600 }, say = (title: string, ink = '#ff6a5a', big = false, sub?: string) => fx.push({ ...p, kind: 'text', title, ink, big, sub, life: big ? 4400 : 3400 }), N = (k: number) => nm(e.who[k]).replace(/^the /, '').toUpperCase();
  if (e.type === 'nuke') fx.push({ ...p, kind: 'nuke', life: 2800 }); else if (e.type === 'crushed' && (e.n || 0) >= 3) say('POCKET DESTROYED', '#ff6a5a', false, `${e.n} ${C[e.who[1]].adj} divisions`); else if (e.type === 'capital') say(place(e.cell).toUpperCase() + ' HAS FALLEN', '#ff6a5a', true);
  else if (e.type === 'capit' && e.big > 1) say(N(1) + ' CAPITULATES', '#ffffff', true); else if (e.type === 'uprising') say('UPRISING', '#ffb27a', false, C[e.who[0]].name); else if (e.type === 'independence') say(N(0) + ' IS INDEPENDENT', '#ffe08a', true); else if (e.type === 'collapse') say('REVOLUTION', '#ffb27a', true, C[e.who[0]].name); else if (e.type === 'founded') say(N(0) + ' IS FOUNDED', '#ffe08a', true); if (fx.length > 14) fx.shift();
});
export function drawEffects(S: Sprites, t: number) {
  for (const n of G.nukes) { const a = 1 - (G.t - n.t) / 240; if (a <= 0) continue; const [x, y] = toScreen(cx[n.cell], cy[n.cell]), r = Math.max(8, 38 * cam.z); if (x > -r && x < view.w + r && y > -r && y < view.h + r) { S.glow(x, y, r, ink([120, 44, 12], .6 * a), .8); S.glow(x, y, r * .7, ink([14, 7, 5], .85 * a), .9); } }
  for (const p of G.pockets) { if (!p.told || p.n < 4 && cam.z < .7) continue; const [x, y] = toScreen(p.x, p.y); if (x < -80 || x > view.w + 80 || y < -40 || y > view.h + 40 || clash(x - 65, y - 26, 130, 34)) continue; S.text('ENCIRCLED', x, y - 15, 12.5, ink('#ffd25e'), { face: 'bold', line: ink('#1a0f00', .95), rim: 3.4, gap: .6 }); S.text(`${p.n} division${p.n > 1 ? 's' : ''} · ≈${fmt(Math.max(100, Math.round(p.men / 1000) * 1000))}`, x, y, 11, WHITE, { line: DARK, rim: 2.8 }); }
  const put: [number, number, number][] = []; for (let i = fx.length - 1; i >= 0; i--) { // the newest first; older ones move up out of its way
    const f = fx[i], a = t - f.t; if (a > f.life) { fx.splice(i, 1); continue; } const [x, y] = toScreen(f.x, f.y);
    if (f.kind === 'nuke') { const e = cl(a / f.life, 0, 1), r = (30 + 280 * Math.sqrt(e)) * cl(cam.z, .3, 1.6); if (a < 420 && !calm.matches) S.box(view.w / 2, view.h / 2, view.w, view.h, 0, ink([255, 250, 235], .8 * (1 - a / 420))); S.glow(x, y, r * 1.1, ink([214, 60, 20], .8 * (1 - e)), .8); S.glow(x, y, r * .75, ink([255, 186, 70], .95 * (1 - e)), 1.1); S.glow(x, y, r * .4, ink([255, 252, 238], 1 - e), 1); S.ring(x, y, r * 1.25, 2, ink([255, 240, 210], .8 * (1 - e))); continue; }
    const o = cl(Math.min(a / 160, (f.life - a) / 500), 0, 1), up = calm.matches ? 0 : 8 * (1 - ease(0, 260, a)), em = f.big ? 19 : 14.5, hw = wide(f.title!, 'bold') * em / 2 + 6, gap = f.sub ? 44 : 27; let ty = y - 10; for (const q of put) if (Math.abs(q[0] - x) < q[2] + hw && Math.abs(q[1] - ty) < gap) ty = q[1] - gap; put.push([x, ty, hw]); S.text(f.title!, x, ty + up, em, ink(f.ink!, o), { face: 'bold', line: ink('#0a0608', .94 * o), rim: 4.4, gap: .4 }); if (f.sub) S.text(f.sub, x, ty + (f.big ? 20 : 18) + up, 12, ink('#fff', o), { line: ink('#0a0608', .9 * o), rim: 3 });
  }
}
export function drawWar({ arrows, war, top }: { arrows: Arrows; war: Sprites; top: Sprites }, dt: number, units: boolean, sketch: { kind: '' | 'arrow' | 'line'; pts: [number, number][]; ink: RGB }) {
  freshBoxes(); drawUnrest(top, performance.now()); if (G.wars.length) { drawOps(arrows, war); for (const p of patrols) { const [x, y] = toScreen(...p.at); if (cam.z > .3 && x > -30 && x < view.w + 30 && y > -30 && y < view.h + 30) fleet(war, x, y, p.c, 0); } if (units) { seats(dt); drawUnits(war); } drawBattles(top); drawTotals(top, dt); }
  if (sketch.pts.length) { const P = unroll(sketch.pts); if (sketch.kind === 'arrow') arrow(arrows, war, P, 9, sketch.ink, '', true); else { top.path(P, 7, ink('#080b12', .55)); top.path(P, 3.4, WHITE); } }
}

