// The war on the map: theatre totals, unit counters, arrows, landings, battles, pockets, unrest, and short captions when something big happens.
import { arc, cities, cityOf, cl, cx, cy, dxw, nbs, place } from './geo.ts';
import { C, G, at, capOf, ctrl, isF, isH, nm, nth, onNews, rad, type Op, type Unit } from './state.ts';
import { HUES } from './camps.ts';
import { strength } from './war.ts';
import { calm, cam, ease, lerp, scale, toScreen, unroll, view, visible } from './camera.ts';
import { FULL, cellArcs, landArcs } from './shapes.ts';
import { Arrows, Sprites, ink, wide, type Icon, type RGB } from './sprites.ts';
import { block, clash, counters, freshBoxes, seatId, spot } from './labels.ts';
import * as sparks from './sparks.ts';
import * as sea from './warships.ts';
import * as sky from './planes.ts';

const WHITE = ink('#fff'), DARK = ink('#070a10', .92), fmt = (n: number) => Math.round(n).toLocaleString('en-US'), brief = (n: number) => n >= 999500 ? (n / 1e6).toFixed(1) + 'M' : n >= 9950 ? Math.round(n / 1000) + 'K' : n >= 1000 ? (n / 1000).toFixed(1) + 'K' : fmt(n);
/** The war colour of a country, as a place in HUES. */
const sideFor = (c: number) => Math.max(0, C[c].hue), total = (us: Unit[]) => us.reduce((s, u) => s + u.men, 0);
/** The country with the most troops among these divisions; those an ally sent count as his. */
const chief = (us: Unit[]) => { const n = new Map<number, number>(); let best = us[0].from ?? us[0].c; for (const u of us) n.set(u.from ?? u.c, (n.get(u.from ?? u.c) || 0) + u.men); for (const [c, m] of n) if (m > n.get(best)!) best = c; return best; };
/** Counted up whenever the game has finished a step. */
export const beat = { n: 0 };

// ================================================================ the front as lines, worked out whenever it moves
/** Points along a stretch of front, and how far along it each one lies. */
interface Chain { P: number[]; S: number[]; L: number }
/** Where a cell stands on it: from, to, and on which hand (1 left, -1 right). */
interface Post { ch: Chain; a: number; b: number; hand: number }
interface Theatre { c: number; side: number; x: number; y: number; nx: number; ny: number; men: number; r: number; at?: [x: number, y: number, dx: number, dy: number]; o: number; said: number; a: number }
const posts = new Map<number, Post>(); let theatres: Theatre[] = [];
function trace() {
  posts.clear(); const { P, start } = FULL, ends = new Map<number, number[]>(), used = new Set<number>(), node = (f: number, tail: number) => { const p = 2 * ((f & 1) === tail ? start[f >> 1] : start[(f >> 1) + 1] - 1); return P[p] * 65536 + P[p + 1]; }; // f is border * 2, plus 1 when walked backwards; tail 0 is where the walk along it begins
  for (const k of landArcs) if (isH(ctrl[arc.l[k] - 1], ctrl[arc.r[k] - 1])) for (const f of [2 * k, 2 * k + 1]) { const q = node(f, 0); (ends.get(q) || ends.set(q, []).get(q)!).push(f); }
  const walk = (f: number) => {
    const ch: Chain = { P: [], S: [], L: 0 }, note = (i: number, hand: number, a: number) => { const p = posts.get(i); if (p && p.ch === ch && p.hand === hand && p.b === a) p.b = ch.L; else if (!p || ch.L - a > p.b - p.a) posts.set(i, { ch, a, b: ch.L, hand }); };
    for (; ;) {
      const k = f >> 1, back = f & 1, s = start[k], e = start[k + 1] - 1, from = ch.L, l = arc.l[k] - 1, r = arc.r[k] - 1; used.add(k);
      for (let p = back ? e : s, n = e - s; n >= 0; n--, p += back ? -1 : 1) { let x: number = P[2 * p]; const y = P[2 * p + 1], m = ch.P.length; if (m) { x = ch.P[m - 2] + dxw(x - ch.P[m - 2]); const d = Math.hypot(x - ch.P[m - 2], y - ch.P[m - 1]); if (!d) continue; ch.L += d; } ch.P.push(x, y); ch.S.push(ch.L); }
      note(back ? r : l, 1, from); note(back ? l : r, -1, from); const next = (ends.get(node(f, 1)) || []).filter(g => !used.has(g >> 1)); if (!next.length) break; f = next.find(g => [arc.l[g >> 1] - 1, arc.r[g >> 1] - 1].some(c => c === l || c === r)) ?? next[0];
    }
  };
  for (const L of ends.values()) if (L.length !== 2) for (const f of L) if (!used.has(f >> 1)) walk(f); for (const L of ends.values()) for (const f of L) if (!used.has(f >> 1)) walk(f);
}
function along({ S, P, L }: Chain, s: number): [number, number] { s = cl(s, 0, L); let a = 0, b = S.length - 1; while (b - a > 1) { const m = a + b >> 1; S[m] <= s ? a = m : b = m; } const t = (s - S[a]) / (S[b] - S[a] || 1); return [lerp(P[2 * a], P[2 * b], t), lerp(P[2 * a + 1], P[2 * b + 1], t)]; }
/** A place on the front, and the way back from it to the side on that hand, both evened out over a stretch r. */
function stand(ch: Chain, s: number, hand: number, r: number): [number, number, number, number] { let x = 0, y = 0; for (const d of [-1, -.5, 0, .5, 1]) { const p = along(ch, s + d * r); x += p[0] / 5; y += p[1] / 5; } const [x0, y0] = along(ch, s - r), [x1, y1] = along(ch, s + r), l = Math.hypot(x1 - x0, y1 - y0) || 1; return [x, y, hand * (y1 - y0) / l, -hand * (x1 - x0) / l]; }
/** The lines of the front, and how many troops each side has on every long stretch of it. */
export function measure() {
  trace(); const on = new Set(G.front), done = new Set<number>(), old = theatres; theatres = []; for (const f of G.front) {
    if (done.has(f)) continue; const c = ctrl[f], cells: number[] = [], st = [f]; done.add(f); while (st.length) { const i = st.pop()!; cells.push(i); for (const j of nbs[i]) if (on.has(j) && !done.has(j) && isF(c, ctrl[j])) { done.add(j); st.push(j); } } if (cells.length < 4) continue;
    let mx = 0, my = 0; const near = new Set(cells), us: Unit[] = []; for (const i of cells) { mx += dxw(cx[i] - cx[f]); my += cy[i]; for (const j of nbs[i]) if (isF(c, ctrl[j])) near.add(j); } for (const i of near) us.push(...at[i]); const men = total(us); if (!men) continue; mx = cx[f] + mx / cells.length; my /= cells.length;
    const far = (i: number) => Math.hypot(dxw(cx[i] - mx), cy[i] - my), mid = cells.reduce((a, i) => far(i) < far(a) ? i : a, f), off = (i: number) => Math.hypot(dxw(cx[i] - cx[mid]), cy[i] - cy[mid]), r = Math.max(...cells.map(off)); let nx = 0, ny = 0; for (const i of cells) if (off(i) <= r * .4) for (const j of nbs[i]) if (isH(c, ctrl[j])) { nx += dxw(cx[i] - cx[j]); ny += cy[i] - cy[j]; }
    const l = Math.hypot(nx, ny) || 1, side = sideFor(c), was = old.filter(o => o.side === side && o.at && Math.hypot(dxw(o.x - cx[mid]), o.y - cy[mid]) < 900).sort((a, b) => Math.hypot(dxw(a.x - cx[mid]), a.y - cy[mid]) - Math.hypot(dxw(b.x - cx[mid]), b.y - cy[mid]))[0]; theatres.push({ c: chief(us), side, x: cx[mid], y: cy[mid], nx: nx / l, ny: ny / l, men, r, at: was?.at, o: was ? was.o : 0, said: was ? was.said : men, a: was ? was.a : 0 }); if (was) was.at = undefined;
  } theatres.sort((a, b) => b.men - a.men);
}

// ================================================================ unit counters: divisions close together share one, and it says more the closer you look
interface Chip { us: Unit[]; side: number; front: boolean; lod: number; to: [number, number, number, number]; x: number; y: number; nx: number; ny: number; drop: number; a: number; on: boolean }
const SIZE = [[66, 20], [120, 30], [208, 88]], back = (nx: number, ny: number, w: number, h: number) => Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + 9; let chips: Chip[] = [], laid = { t: -1e9, beat: -1, k: 0, lod: -1, units: G.units, n: 0, x: 0, y: 0 };
function group(lod: number, k: number) { // k: the scale it is laid out for, a little below the real one, so nothing regroups while the zoom changes slightly
  const [w, h] = SIZE[lod], next: Pick<Chip, 'us' | 'front' | 'to' | 'drop'>[] = [], lines = new Map<Chain, [number, Unit][][]>(), rear = new Map<string, { us: Unit[]; x: number; y: number; drop: number }>(), n = new Map<number, number>(), here = (x: number, y: number) => { const p = toScreen(x, y); return p[0] > -260 && p[0] < view.w + 260 && p[1] > -200 && p[1] < view.h + 200; }, stands = (u: Unit) => !u.path.length || u.tgt >= 0;
  for (const u of G.units) {
    if (u.sea) continue; const i = u.cell, p = stands(u) ? posts.get(i) : undefined;
    if (p) { const j = n.get(i) || 0; n.set(i, j + 1); let two = lines.get(p.ch); if (!two) lines.set(p.ch, two = [[], []]); two[p.hand > 0 ? 0 : 1].push([p.a + (p.b - p.a) * (j + .5) / at[i].filter(stands).length, u]); continue; }
    if (cam.z < 1.5) continue; let x: number = cx[i], y: number = cy[i], drop = 0; if (u.path.length) { const j = u.path[0]; x += dxw(cx[j] - cx[i]) * u.prog; y = lerp(cy[i], cy[j], u.prog); } else if (cityOf[i] >= 0) { [x, y] = spot(capOf[i] === ctrl[i] ? seatId(ctrl[i]) : cityOf[i]); drop = 14; } if (!here(x, y)) continue; // below a town, so its star and name stay in sight
    const key = [sideFor(u.c), Math.floor(x * k / (w + 12)), Math.floor(y * k / (h + 16))].join(), q = rear.get(key); if (q) { q.x += (x - q.x) / (q.us.length + 1); q.y += (y - q.y) / (q.us.length + 1); q.us.push(u); } else rear.set(key, { us: [u], x, y, drop });
  }
  for (const [ch, two] of lines) two.forEach((L, j) => { // counters side by side along the line, as close as their size allows
    L.sort((a, b) => a[0] - b[0]); const hand = j ? -1 : 1, r = w / k * .8, g: { s: number; from: number; need: number; us: Unit[] }[] = [];
    for (const [s, u] of L) { const q = g[g.length - 1]; if (q && s - q.from < q.need) { q.us.push(u); q.s += (s - q.s) / q.us.length; } else { const [, , nx, ny] = stand(ch, s, hand, r); g.push({ s, from: s, need: Math.min((w + 6) / Math.max(.01, Math.abs(ny)), (h + 6) / Math.max(.01, Math.abs(nx))) / k, us: [u] }); } }
    for (let i = 1; i < g.length; i++) g[i].s = Math.max(g[i].s, g[i - 1].s + g[i - 1].need); for (let i = g.length - 1, lim = ch.L; i >= 0; i--) { g[i].s = Math.max(0, Math.min(g[i].s, lim)); lim = g[i].s - (g[i - 1]?.need || 0); }
    for (const q of g) { const to = stand(ch, q.s, hand, r); if (here(to[0], to[1])) next.push({ us: q.us, front: true, to, drop: 0 }); }
  });
  for (const q of rear.values()) next.push({ us: q.us, front: false, to: [q.x, q.y, 0, 0], drop: q.drop });
  const seat = (q: typeof next[0]) => { const [x, y, nx, ny] = q.to, o = back(nx, ny, w, h); return [dxw(x - cam.x) * k + nx * o, (y - cam.y) * k + ny * o]; }, P = next.map(seat), who = next.map(q => sideFor(q.us[0].c));
  for (let i = 1; i < next.length; i++) for (let j = 0; j < i; j++) { // those that would lie on top of each other become one
    const a = next[j], b = next[i]; if (who[i] !== who[j] || a.front !== b.front || Math.abs(P[i][0] - P[j][0]) > w * .9 || Math.abs(P[i][1] - P[j][1]) > h * .95) continue; const t = b.us.length / (a.us.length + b.us.length);
    a.to = [a.to[0] + dxw(b.to[0] - a.to[0]) * t, lerp(a.to[1], b.to[1], t), lerp(a.to[2], b.to[2], t), lerp(a.to[3], b.to[3], t)]; a.us = [...a.us, ...b.us]; P[j] = seat(a); next.splice(i, 1); P.splice(i, 1); who.splice(i, 1); i = Math.max(0, j - 1); break;
  }
  const old = chips.filter(q => q.on && q.lod === lod), reach = 1.3 * w / k; for (const q of chips) q.on = false; for (const q of next) { // counters already on screen glide to their new place
    const side = sideFor(q.us[0].c); let best: Chip | null = null, bd = reach; for (const o of old) if (!o.on && o.side === side && o.front === q.front) { const d = Math.hypot(dxw(o.x - q.to[0]), o.y - q.to[1]) * (o.us.includes(q.us[0]) ? .4 : 1); if (d < bd) { bd = d; best = o; } }
    if (best) Object.assign(best, q, { on: true }); else chips.push({ ...q, side, lod, x: q.to[0], y: q.to[1], nx: q.to[2], ny: q.to[3], a: 0, on: true });
  }
}
const SIGN: Icon[] = ['infantry', 'armour', 'artillery', 'mechanised'], KIND = ['Infantry', 'Armoured', 'Artillery', 'Mechanised'], good = (o: number): RGB => o > .6 ? [122, 200, 120] : o > .3 ? [240, 190, 80] : [236, 90, 70];
function face(S: Sprites, q: Chip, x: number, y: number, a: number) {
  const [w, h] = SIZE[q.lod], { us } = q, n = us.length, men = total(us), c = chief(us), hot = us.some(u => u.tgt >= 0), org = cl(us.reduce((s, u) => s + u.org, 0) / n, 0, 1), edge = HUES[q.side].edge, l = x - w / 2, white = ink('#fff', a), grey = ink('#a9b4c0', a), top = [0, 0, 0, 0]; for (const u of us) top[u.k]++; const k = top.indexOf(Math.max(...top));
  const bar = (bx: number, by: number, bw: number, bh: number, v: number, c: RGB) => { S.box(bx + bw / 2, by, bw, bh, bh / 2, ink('#33404f', a)); if (v * bw > 1) S.box(bx + v * bw / 2, by, v * bw, bh, bh / 2, ink(c, a)); };
  if (hot) S.glow(x, y, w * .68, ink('#ffab2e', .5 * a), 1.7); if (n > 1) S.box(x + 2.5, y - 2.5, w, h, 4, ink('#0c1119', .95 * a), ink(edge, .6 * a), 1); S.box(x, y, w, h, 4, ink('#0f151e', .96 * a), ink(hot ? [255, 184, 64] : edge, a), 1.4);
  if (!q.lod) { S.flag(c, l + 13.5, y - 1.2, 17, 12.75, { round: 1.5, alpha: a }); S.text(brief(men), l + 44, y - 1, Math.min(12.5, 33 / wide(brief(men), 'bold')), white, { face: 'bold' }); bar(l + 5, y + h / 2 - 3.4, w - 10, 2, org, good(org)); return; }
  if (q.lod === 1) { S.flag(c, l + 15, y - 2, 20, 15, { round: 1.5, alpha: a }); S.icon(SIGN[k], l + 39.5, y - 2, 21, ink('#e9edf2', a)); S.text(fmt(men), l + 85, y - 1.6, Math.min(14, 57 / wide(fmt(men), 'bold')), white, { face: 'bold' }); bar(l + 6, y + h / 2 - 4.6, w - 12, 2.6, org, good(org)); if (n > 1) { const t = '×' + n, tw = wide(t, 'bold') * 10.5 + 9; S.box(x + w / 2 - tw / 2 + 5, y - h / 2 - 1, tw, 14, 7, ink(edge, a), ink('#0c1119', a), 1); S.text(t, x + w / 2 - tw / 2 + 5, y - h / 2 - 1, 10.5, white, { face: 'bold' }); } return; }
  const might = Math.round(us.reduce((s, u) => s + strength(u), 0) * 100), t = y - h / 2, row = (dy: number, name: string, v: number, said: string, c: RGB) => { S.text(name, l + 10, t + dy, 11.5, grey, { align: -1 }); bar(l + 90, t + dy, 66, 5, v, c); S.text(said, l + w - 10, t + dy, 11.5, white, { face: 'bold', align: 1 }); };
  S.flag(c, l + 21, t + 16, 22, 16.5, { round: 2, alpha: a }); const title = n > 1 ? `${n} ${C[c].adj} divisions` : `${nth(us[0].n)} ${KIND[k]} Division`; S.text(title, l + 38, t + 16, Math.min(12.5, (w - 46) / wide(title, 'bold')), white, { face: 'bold', align: -1 });
  const has = [0, 3, 1, 2].filter(j => n > 1 ? top[j] : j === k), gap = has.length > 3 ? 24 : 28, said = fmt(men) + ' troops'; has.forEach((j, i) => S.icon(SIGN[j], l + 21 + i * gap, t + 37, gap - 6, ink('#e9edf2', a))); const from = 10 + has.length * gap; S.text(said, l + from, t + 37, Math.min(14, (w - 8 - from) / wide(said, 'bold')), white, { face: 'bold', align: -1 }); row(57, 'Organisation', org, Math.round(org * 100) + '%', good(org)); row(74, 'Strength', cl(might / (150 * n), 0, 1), fmt(might), [150, 178, 214]);
}
/** Which numbers fit the zoom. They switch over in a moment, so none of them stays half transparent on the map. */
const shown = { front: 0, rear: 0, totals: 0 };
function switchOver(dt: number, night: number) { const z = cam.z, to = { front: z > (night > .5 ? 1.75 : .7), rear: z > 1.75, totals: z < 2.55 }; for (const k of ['front', 'rear', 'totals'] as const) shown[k] = cl(shown[k] + (to[k] ? dt : -dt) / 200, 0, 1); }
function drawUnits(S: Sprites, dt: number) {
  const z = cam.z, lod = z < 2.7 ? 0 : z < 9 ? 1 : 2, k = 2 ** (Math.floor(Math.log2(scale()) * 3) / 3), t = performance.now(), fresh = laid.units !== G.units && beat.n === laid.beat || laid.n !== G.units.length && beat.n === laid.beat; // orders given while the game is paused show at once
  if (lod !== laid.lod || k !== laid.k || fresh || Math.hypot(cam.x - laid.x, cam.y - laid.y) * scale() > 120 || beat.n !== laid.beat && t - laid.t > 260) { group(lod, k); laid = { t, beat: beat.n, k, lod, units: G.units, n: G.units.length, x: cam.x, y: cam.y }; }
  const rate = calm.matches ? 1 : 1 - Math.exp(-dt / 190), show = shown.front, front: { q: Chip; x: number; y: number; w: number; h: number }[] = [], rear: typeof front = []; chips = chips.filter(q => q.on || q.a > 0);
  for (const q of chips) {
    q.a = cl(q.a + (q.on ? dt : -dt) / 170, 0, 1); q.x += dxw(q.to[0] - q.x) * rate; q.y += (q.to[1] - q.y) * rate; q.nx += (q.to[2] - q.nx) * rate; q.ny += (q.to[3] - q.ny) * rate; const [w, h] = SIZE[q.lod], [x, y] = toScreen(q.x, q.y), o = back(q.nx, q.ny, w, h);
    const b = { q, x: x + q.nx * o, y: y + q.ny * o + (q.drop ? h / 2 + q.drop : 0), w, h }; if (b.x > -w && b.x < view.w + w && b.y > -h && b.y < view.h + h) (q.front ? front : rear).push(b);
  }
  for (let n = 0; n < 4; n++) for (let i = 0; i < front.length; i++) for (let j = i + 1; j < front.length; j++) { const a = front[i], b = front[j], dx = b.x - a.x, dy = b.y - a.y, ox = (a.w + b.w) / 2 + 3 - Math.abs(dx), oy = (a.h + b.h) / 2 + 3 - Math.abs(dy); if (ox <= 0 || oy <= 0 || a.q.lod !== b.q.lod) continue; if (ox < oy) { const m = ox / 2 * (dx < 0 ? -1 : 1); a.x -= m; b.x += m; } else { const m = oy / 2 * (dy < 0 ? -1 : 1); a.y -= m; b.y += m; } } // in tight corners they make room for each other
  for (const b of rear) if (!front.some(f => Math.abs(f.x - b.x) < (f.w + b.w) / 2 && Math.abs(f.y - b.y) < (f.h + b.h) / 2)) { face(S, b.q, b.x, b.y, b.q.a * shown.rear); front.push(b); } counters.length = 0; for (const b of front.sort((a, b) => a.y - b.y)) { if (b.q.front) face(S, b.q, b.x, b.y, b.q.a * show); if (b.q.on && show > .5) { const box = [b.x - b.w / 2, b.y - b.h / 2, b.w, b.h] as const; block(...box); counters.push([box[0], box[1], box[0] + b.w, box[1] + b.h]); } }
}
/** One number for each side of a long front. The plates stand behind the lines and keep clear of each other and of names. */
function drawTheatres(S: Sprites, dt: number, units: boolean) {
  const k = scale(), z = cam.z, fade = shown.totals, rate = calm.matches ? 1 : 1 - Math.exp(-dt / 320); if (fade <= 0) return; const em = z < .45 ? 14.5 : 17, h = em + 12, put: [number, number, number][] = [];
  for (const s of theatres) {
    if (s.r * k < 26 || put.length > 13) continue; s.said += (s.men - s.said) * Math.min(1, dt / 500); const text = fmt(s.said), w = wide(text, 'bold') * em + 24 + em * 1.5, ax = Math.abs(s.nx), ay = Math.abs(s.ny), deep = ax * w / 2 + ay * h / 2 + 12 + (units ? shown.front * (ax * SIZE[0][0] + ay * SIZE[0][1] + 10) : 0), hits = (x: number, y: number) => put.some(q => Math.abs(q[0] - x) < (q[2] + w) / 2 + 4 && Math.abs(q[1] - y) < h + 4);
    const [bx, by] = toScreen(s.x, s.y); let to: [number, number] | null = null; for (const o of [s.o, 0, 24, 48, 76]) { const x = bx + s.nx * (deep + o), y = by + s.ny * (deep + o); if (!hits(x, y) && !clash(x - w / 2, y - h / 2, w, h)) { to = [x, y]; s.o = o; break; } } if (!to) { const x = bx + s.nx * deep, y = by + s.ny * deep; if (!hits(x, y)) to = [x, y]; }
    s.a = cl(s.a + (to ? dt : -dt) / 220, 0, 1); const dx = to ? to[0] - bx : 0, dy = to ? to[1] - by : 0; if (!s.at) { if (!to) continue; s.at = [s.x, s.y, dx, dy]; } else { s.at[0] += dxw(s.x - s.at[0]) * rate; s.at[1] += (s.y - s.at[1]) * rate; if (to) { s.at[2] += (dx - s.at[2]) * rate; s.at[3] += (dy - s.at[3]) * rate; } } if (s.a <= 0) continue;
    const [mx, my] = toScreen(s.at[0], s.at[1]), x = mx + s.at[2], y = my + s.at[3], a = s.a * fade, l = x - w / 2, edge = HUES[s.side].edge; if (to) put.push([x, y, w]); if (x < -w || x > view.w + w || y < -h || y > view.h + h) continue; S.glow(x, y, w * .66, ink('#05080d', .28 * a), 1.4); S.box(x, y, w, h, 5, ink('#0f151e', .95 * a), ink(edge, a), 1.8); S.flag(s.c, l + 9 + em * .65, y, em * 1.3, em * .975, { round: 2, alpha: a }); S.text(text, l + 16 + em * 1.3, y + .5, em, ink('#fff', a), { face: 'bold', align: -1 });
  }
}

// ================================================================ operations
const born = new WeakMap<object, number>(), age = (o: object) => { let t = born.get(o); if (t === undefined) born.set(o, t = performance.now()); return performance.now() - t; };
function arrow(A: Arrows, S: Sprites, P: [number, number][], half: number, c: RGB, name: string, user: boolean, grow = 1, see = 1) {
  const m = A.add(P, half, c, { grow, see, line: ink('#fff', user ? .95 : .5 * see), rim: user ? 1.7 : 1 }); if (!m || !name || m.half < 5) return; const em = cl(m.half * 1.25, 9, 13), w = wide(name) * em; if (m.full < w + 50 || clash(m.x - w / 2, m.y - 9, w, 18)) return; S.text(name, m.x, m.y, em, WHITE, { angle: m.angle, line: ink('#1a0505', .6), rim: 1.4, soft: 1 });
}
/** A way from cell to cell, drawn out into one sweep. */
function sweep(L: [number, number][], n: number) { while (n--) L = L.map((p, i) => i && i < L.length - 1 ? [p[0] + (dxw(L[i - 1][0] - p[0]) + dxw(L[i + 1][0] - p[0])) / 4, (L[i - 1][1] + 2 * p[1] + L[i + 1][1]) / 4] : p); return L; }
/** Crossings as they are shown: how far the ships have come, which takes a few seconds even where the way is short. */
const ways = new Map<Op, { at: number; a: number; men: number; P?: [number, number][] }>();
function drawOps(A: Arrows, S: Sprites, night: number, sec: number) {
  for (const o of G.ops) {
    const c = HUES[sideFor(o.c)].edge, name = o.name.replace(/^Operation /, ''), see = o.user ? 1 : 1 - .5 * night, grow = calm.matches ? 1 : ease(0, 900, age(o));
    if (o.kind === 'arrow') { const all = [o.base, ...o.path], P = unroll(sweep(all.slice(Math.max(0, o.k - 2)).map((i): [number, number] => [cx[i], cy[i]]), 5)); if (visible(P)) arrow(A, S, P, cl((4.8 + Math.sqrt(o.path.length) * .85) * cl(cam.z, .55, 1.5), 3.5, 12) * (.5 + .5 * see), c, name, o.user, grow, see); }
    else if (o.kind === 'naval') { if (!ways.has(o)) ways.set(o, { at: 0, a: 1, men: 0 }); }
    else if (o.kind === 'line' && o.user) { const P = unroll(o.all.map((i): [number, number] => [cx[i], cy[i]])); if (visible(P)) { S.path(P, 6.5, ink('#0a0e15', .9)); S.path(P, 3.4, ink('#f4efe0'), 9, 7); } }
  }
  const men = new Map<number, number>(); if (ways.size) for (const u of G.units) if (u.op) men.set(u.op, (men.get(u.op) || 0) + u.men);
  for (const [o, w] of ways) { // a landing is one sweeping arrow with the ships on their way along it; those that only bring more troops go without one
    const landed = o.stage === 'land', to = landed ? 1 : o.stage === 'sail' ? o.prog : 0, on = G.ops.includes(o); w.at += calm.matches ? to - w.at : Math.min((to - w.at) * Math.min(1, sec * 4), sec / 2.4); if (landed ? w.at > .985 : !on) w.a -= sec * 1.8; if (w.a <= 0) { if (on) w.a = 0; else ways.delete(o); continue; }
    const P = unroll(w.P ??= sweep(o.pts, 6)); if (!visible(P)) continue; const c = HUES[sideFor(o.c)].edge, half = cl(5.5 * cl(cam.z, .6, 1.6), 3.5, 8); if (!o.quiet) arrow(A, S, P, half, c, o.name.replace(/^Operation /, ''), o.user, calm.matches ? 1 : ease(0, 900, age(o)), w.a);
      const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const spot = (d: number): [number, number, number] => { let i = 1; while (i < D.length - 1 && D[i] < d) i++; const t = (d - D[i - 1]) / (D[i] - D[i - 1] || 1), [ax, ay] = P[i - 1], [bx, by] = P[i]; return [lerp(ax, bx, t), lerp(ay, by, t), Math.atan2(by - ay, bx - ax)]; };
      const d = w.at * D[D.length - 1], s = sparks.big(), sails = o.stage !== 'gather'; w.men = on && men.get(o.id) || w.men; if (sails && cam.z > .3) for (let j = cl(Math.round(w.men / 14000), 2, 5) - 1; j >= 0; j--) if (d > j * 44 * s) sea.troopship(S, ...spot(d - j * 44 * s), o.c, w.a);
    if (!o.quiet) { const [x, y0] = spot(d); sparks.plate(S, x, y0 - (sails ? 18 * s + 12 : 0), 21, c, w.a, [o.c, '@ship', brief(w.men)], false); }
  }
}

// ================================================================ battles, pockets, unrest
/** The middle of the border between two cells, or of the water between them. */
function between(i: number, j: number): [number, number] { for (let q = cellArcs.at[i]; q < cellArcs.at[i + 1]; q++) { const a = cellArcs.list[q] >> 1; if (arc.l[a] - 1 === j || arc.r[a] - 1 === j) { const p = FULL.start[a] + FULL.start[a + 1] - 1 >> 1; return [FULL.P[2 * p], FULL.P[2 * p + 1]]; } } return [cx[i] + dxw(cx[j] - cx[i]) / 2, (cy[i] + cy[j]) / 2]; }
function drawBattles(S: Sprites, few: boolean) {
  const L: [number, [number, number], number, number][] = []; for (const b of G.battles.values()) { const p = toScreen(...between(b.dir, b.cell)); if (p[0] < -20 || p[0] > view.w + 20 || p[1] < -20 || p[1] > view.h + 20) continue; L.push([at[b.cell].length + (cityOf[b.cell] >= 0 ? Math.sqrt(cities[cityOf[b.cell]].pop) / 9 : 0) + Math.min(4, G.t - b.t0), p, b.cell, b.t0]); }
  L.sort((a, b) => b[0] - a[0]); const put: [number, number][] = []; let named = 0; for (const [w, p, cell, t0] of L) {
    if (put.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 36) || counters.some(b => p[0] > b[0] - 4 && p[0] < b[2] + 4 && p[1] > b[1] - 4 && p[1] < b[3] + 4)) continue; put.push(p); if (put.length > 26) break; const big = w > 7, r = big ? 9 : 6.5; if (few && !big) continue; S.box(p[0], p[1], 2 * r, 2 * r, r, ink([196, 36, 30]), ink('#fff', .94), 1.4); S.icon('swords', p[0], p[1], r * 1.25, WHITE);
    if (big && cityOf[cell] >= 0 && cam.z > .6 && named < 6 && G.t - t0 >= 1) { const t = 'Battle of ' + place(cell), tw = wide(t) * 11.5; if (!clash(p[0] - tw / 2, p[1] + 11, tw, 14)) { named++; S.text(t, p[0], p[1] + 18, 11.5, WHITE, { line: DARK, rim: 2.8 }); } }
  }
}
function drawUnrest(S: Sprites, t: number) {
  for (const r of G.riots) { const a = 1 - (G.t - r.t) / 12; if (a <= 0 || C[ctrl[r.cell]].rebel >= 0 && r.big < 2) continue; const [x, y] = toScreen(cx[r.cell], cy[r.cell]); if (x < -30 || x > view.w + 30 || y < -30 || y > view.h + 30 || cam.z < .45 && !r.big) continue; const up = r.big > 1, e = (up ? 19 : 13) * cl(.75 + cam.z * .25, .8, 1.3), f = calm.matches ? 0 : Math.sin(t / 130 + r.cell) * .06, o = Math.min(1, a * 2.4); S.glow(x, y, e * 1.7, ink(up ? '#ff5a3c' : '#ff9a30', .55 * o), 1.7); S.icon(up ? 'fist' : 'flame', x, y, e * (1 + f), ink(up ? '#fff1e8' : '#ffd27a', o), { line: ink(up ? '#b3200f' : '#8c2a06', o), rim: 2 }); }
  for (const w of G.wars) if (w.rebel) { const c = C[w.lead[0]]; if (c.cap < 0 || cam.z < .3) continue; const [x, y] = toScreen(cx[c.cap], cy[c.cap]); if (x < -90 || x > view.w + 90 || y < -40 || y > view.h + 40) continue; const text = w.name, tw = wide(text) * 11.5; if (!clash(x - tw / 2, y - 42, tw, 15)) S.text(text, x, y - 34, 11.5, ink('#ffc9a6'), { line: DARK, rim: 2.8 }); }
}
const fx: { x: number; y: number; t: number; life: number; title?: string; sub?: string; ink?: string; big?: boolean }[] = [];
export const lively = () => fx.length > 0 || sea.busy() || sparks.clock.rate > 0 && (G.fleets.length > 0 || sky.busy() || sparks.busy()) || G.riots.length > 0 || G.nukes.some(n => G.t - n.t < 12); // embers glow for twelve days
/** Leave no aircraft, ship or smoke behind from another world. */
export const forget = () => { sparks.clear(); sea.clear(); sky.clear(); ways.clear(); };
/** A caption over a place on the map, for a few seconds. */
export const shout = (x: number, y: number, title: string, ink: string, sub?: string, big = false) => { fx.push({ x, y, t: performance.now(), life: big ? 4400 : 3400, title, ink, big, sub }); if (fx.length > 5) fx.shift(); };
onNews(e => {
  if (e.cell < 0) return; const say = (title: string, ink = '#ff6a5a', big = false, sub?: string) => shout(cx[e.cell], cy[e.cell], title, ink, sub, big), N = (k: number) => nm(e.who[k]).replace(/^the /, '').toUpperCase();
  if (e.type === 'crushed' && (e.n || 0) >= 3) say('POCKET DESTROYED', '#ff6a5a', false, `${e.n} ${C[e.who.at(-1)!].adj} divisions`); else if (e.type === 'capital') say(place(e.cell).toUpperCase() + ' HAS FALLEN', '#ff6a5a', true);
  else if (e.type === 'capit' && e.big > 1) say(N(1) + ' CAPITULATES', '#ffffff', true); else if (e.type === 'uprising') say('UPRISING', '#ffb27a', false, C[e.who[0]].name); else if (e.type === 'independence') say(N(0) + ' IS INDEPENDENT', '#ffe08a', true); else if (e.type === 'collapse') say('REVOLUTION', '#ffb27a', true, C[e.who[0]].name); else if (e.type === 'founded') say(N(0) + ' IS FOUNDED', '#ffe08a', true);
});
export function drawEffects(S: Sprites, t: number) {
  for (const p of G.pockets) { if (!p.told || p.n < 4 && cam.z < .7) continue; const [x, y0] = toScreen(p.x, p.y); if (x < -80 || x > view.w + 80 || y0 < -40 || y0 > view.h + 40) continue; const up = [0, -38, 40, -70, 72].find(d => !clash(x - 65, y0 + d - 26, 130, 34)); if (up === undefined) continue; const y = y0 + up; S.text('ENCIRCLED', x, y - 15, 12.5, ink('#ffd25e'), { face: 'bold', line: ink('#1a0f00', .95), rim: 3.4, gap: .6 }); S.text(`${p.n} division${p.n > 1 ? 's' : ''} · ≈${fmt(Math.max(100, Math.round(p.men / 1000) * 1000))}`, x, y, 11, WHITE, { line: DARK, rim: 2.8 }); }
  if (cam.z > .45) for (const n of G.nukes) { const r = rad[n.cell], q = cityOf[n.cell]; if (r < .05) continue; const [x, y] = toScreen(...spot(q < 0 ? -1 - n.cell : q)); if (x > -20 && x < view.w + 20 && y > -20 && y < view.h + 40) S.icon('trefoil', x, y - 21, 17, ink('#ffd83a', cl(r * 2.5, 0, 1)), { line: ink('#0a0608', cl(r * 2.5, 0, 1)), rim: 2.8 }); }
  const put: [number, number, number][] = []; for (let i = fx.length - 1; i >= 0; i--) { // the newest first; older ones move up out of its way
    const f = fx[i], a = t - f.t; if (a > f.life) { fx.splice(i, 1); continue; } const [x, y] = toScreen(f.x, f.y);
    const o = cl(Math.min(a / 160, (f.life - a) / 500), 0, 1), up = calm.matches ? 0 : 8 * (1 - ease(0, 260, a)), em = f.big ? 19 : 14.5, hw = wide(f.title!, 'bold') * em / 2 + 6, gap = f.sub ? 44 : 27; let ty = y - 10; for (const q of put) if (Math.abs(q[0] - x) < q[2] + hw && Math.abs(q[1] - ty) < gap) ty = q[1] - gap; put.push([x, ty, hw]); S.text(f.title!, x, ty + up, em, ink(f.ink!, o), { face: 'bold', line: ink('#0a0608', .94 * o), rim: 4.4, gap: .4 }); if (f.sub) S.text(f.sub, x, ty + (f.big ? 20 : 18) + up, 12, ink('#fff', o), { line: ink('#0a0608', .9 * o), rim: 3 });
  }
}
export function drawWar({ arrows, war, top }: { arrows: Arrows; war: Sprites; top: Sprites }, dt: number, units: boolean, sketch: { kind: '' | 'arrow' | 'line'; pts: [number, number][]; ink: RGB }, night: number) { // in the dark the front itself shows the fighting, and counters wait until one looks closer
  const real = Math.min(.05, dt / 1000), sec = real * sparks.clock.rate; sparks.tick(sec); freshBoxes(); drawUnrest(top, performance.now()); if (G.wars.length) { switchOver(dt, night); drawOps(arrows, war, night, sec); } else ways.clear(); sea.drawFleets(war, sec, real, units);
  if (G.wars.length) { if (units) drawUnits(war, dt); drawBattles(top, night > .5 && cam.z < 1.75); drawTheatres(top, dt, units); if (units) sky.drawSkies(top, sec); } sky.drawPlanes(top, sec); sparks.drawSparks(top);
  if (sketch.pts.length) { const P = unroll(sketch.pts); if (sketch.kind === 'arrow') arrow(arrows, war, P, 9, sketch.ink, '', true); else { top.path(P, 7, ink('#080b12', .55)); top.path(P, 3.4, WHITE); } }
}

