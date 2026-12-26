// Names on the map: countries along the shape of their land, states, cities, seas and mountain ranges. What is shown depends on the zoom.
import { M, N, Q, WQ, cities, cityNow, cl, cx, cy, dxw, nbs, place, provCells, provName, project } from './geo.ts';
import { C, G, capOf, ctrl, fights } from './state.ts';
import { calm, cam, ease, lerp, scale, toScreen, view } from './camera.ts';
import { cellA, cellAt } from './shapes.ts';
import { CLEAR, Sprites, ink, letter, wide } from './sprites.ts';

/** Letters laid along the main axis of an area, gently curved: middle, letter height, half length, and for each letter its place and direction. */
interface Name { T: string[]; P: [x: number, y: number, co: number, si: number][]; x: number; y: number; f: number; r: number }
function fit(cells: number[], text: string, tilt: number): Name {
  const o = cells[0]; let W = 0, mx = 0, my = 0, a = 0, b = 0, c = 0, own = 0; for (const i of cells) { const w = cellA[i]; W += w; mx += w * dxw(cx[i] - cx[o]); my += w * cy[i]; } mx /= W; my /= W; for (const i of cells) { const w = cellA[i], x = dxw(cx[i] - cx[o]) - mx, y = cy[i] - my; a += w * x * x; b += w * x * y; c += w * y * y; own += w * w / 12; } a = (a + own) / W; b /= W; c = (c + own) / W;
  const e = (a + c) / 2 + Math.hypot((a - c) / 2, b), long = Math.sqrt(e / Math.max(1, a + c - e)); let th = .5 * Math.atan2(2 * b, a - c); if (long < 1.22) th = 0; else if (long < 2.5) th = cl(th, -tilt, tilt); const co = Math.cos(th), si = Math.sin(th), L = Math.sqrt(12 * (a * co * co + 2 * b * co * si + c * si * si)), H = W / L;
  let bend = 0, u2 = 0; if (cells.length > 7) { let u4 = 0, u2v = 0; for (const i of cells) { const w = cellA[i] / W, x = dxw(cx[i] - cx[o]) - mx, y = cy[i] - my, u = x * co + y * si, v = y * co - x * si; u2 += w * u * u; u4 += w * u ** 4; u2v += w * u * u * v; } bend = cl(u2v / Math.max(1, u4 - u2 * u2), -.45 / L, .45 / L); }
  const T = [...text], n = T.length, sum = wide(text, 'map'), f = Math.min(H * .42, L * .72 / (sum + (n - 1) * .07)), gap = n > 1 ? cl((L * .64 - f * sum) / (n - 1), f * .05, f * .7) : 0; let u = -(f * sum + gap * (n - 1)) / 2;
  const P = T.map((ch): Name['P'][0] => { const w = letter(ch, 'map') * f, m = u + w / 2, v = bend * (m * m - u2), an = th + Math.atan(2 * bend * m); u += w + gap; return [m * co - v * si, m * si + v * co, Math.cos(an), Math.sin(an)]; }); return { T, P, x: (cx[o] + mx + WQ) % WQ, y: my, f, r: L / 2 };
}

// ---------- countries: the largest stretch of land, then the one around the capital if that is somewhere else
const MAXC = 320, names: ({ L: Name; from: Name | null; t: number } | null)[] = Array(2 * MAXC).fill(null), said: string[] = []; let gliding = 0;
/** Fit country names to the land they hold now. Only the given countries, or all. */
export function rename(only: Set<number> | null, still = false, held: ArrayLike<number> = ctrl) {
  const seen = new Uint8Array(N), best: ({ A: number; cells: number[] } | null)[] = Array(2 * MAXC).fill(null), st: number[] = [];
  for (let i = 0; i < N; i++) { if (seen[i]) continue; const c = held[i], cells: number[] = []; let A = 0; seen[i] = 1; if (only && !only.has(c)) continue; st.push(i); while (st.length) { const j = st.pop()!; cells.push(j); A += cellA[j]; for (const k of nbs[j]) if (!seen[k] && held[k] === c) { seen[k] = 1; st.push(k); } } const part = { A, cells }, old = best[c]; if (!old || A > old.A) best[c] = part; if (C[c].cap >= 0 && cells.includes(C[c].cap)) best[MAXC + c] = part; }
  for (let k = 0; k < 2 * MAXC; k++) { const c = k % MAXC; if (only && !only.has(c)) continue; const b = best[k]; if (!b || k >= MAXC && b === best[c]) { names[k] = null; continue; } const text = C[c].name.toUpperCase(), L = fit(b.cells, text, .7), old = names[k]; names[k] = old && !still && !calm.matches && said[k] === text ? { L, from: now(old), t: performance.now() } : { L, from: null, t: 0 }; said[k] = text; } gliding = performance.now() + 700;
}
function now(n: { L: Name; from: Name | null; t: number }): Name { // a name glides to its new place
  if (!n.from) return n.L; const t = ease(0, 650, performance.now() - n.t); if (t >= 1) { n.from = null; return n.L; } const A = n.from, B = n.L; return { T: B.T, x: (A.x + dxw(B.x - A.x) * t + WQ) % WQ, y: lerp(A.y, B.y, t), f: lerp(A.f, B.f, t), r: lerp(A.r, B.r, t), P: B.P.map((q, i) => q.map((v, k) => lerp(A.P[i][k], v, t)) as Name['P'][0]) };
}
function write(S: Sprites, L: Name, k: number, cap: number, fill: number, line: number, rim: number) { // cap: largest letter height in pixels
  const [x, y] = toScreen(L.x, L.y), s = Math.min(k, cap / L.f), e = L.r * s; if (x < -e || x > view.w + e || y < -e || y > view.h + e) return; const f = L.f * s;
  for (const back of [true, false]) for (let i = 0; i < L.T.length; i++) { const q = L.P[i], v = f * .36; S.char(L.T[i], 'map', x + q[0] * s - v * q[3], y + q[1] * s + v * q[2], f, q[2], q[3], back ? CLEAR : fill, back ? line : CLEAR, back ? rim : 0, 1); }
}

// ---------- states, seas and mountain ranges
const states = provCells.map((cells, p) => ({ p, cells, L: null as Name | null, more: 0, a: 1, under: false })).filter(s => s.cells.length); { const n = M.codes.map(() => 0); for (const s of states) n[M.prov[s.p][1]]++; for (const s of states) s.more = n[M.prov[s.p][1]]; }
/** The web font has arrived: measure everything again. */
export function refit() { for (const s of states) s.L = null; }
const WATER = ([['NORTH ATLANTIC OCEAN', -42, 33, 60], ['SOUTH ATLANTIC OCEAN', -14, -27, 60], ['NORTH PACIFIC OCEAN', -150, 32, 66], ['NORTH PACIFIC OCEAN', 166, 30, 52], ['SOUTH PACIFIC OCEAN', -122, -30, 66], ['INDIAN OCEAN', 78, -22, 64], ['ARCTIC OCEAN', 5, 79.5, 60], ['SOUTHERN OCEAN', 40, -56, 52], ['MEDITERRANEAN SEA', 18.4, 34.4, 17], ['BLACK SEA', 34.4, 43.3, 14], ['CARIBBEAN SEA', -75.5, 14.8, 22], ['GULF OF MEXICO', -90.5, 25.2, 20], ['NORTH SEA', 3.4, 56.4, 18], ['BALTIC SEA', 19.6, 57, 11], ['RED SEA', 38, 20.4, 12, 1.02], ['ARABIAN SEA', 63.5, 15, 28], ['BAY OF BENGAL', 88.4, 14, 24], ['SOUTH CHINA SEA', 114.2, 14.4, 22, -.6], ['PHILIPPINE SEA', 133, 19, 30], ['SEA OF JAPAN', 134.6, 40, 16, -.6], ['CORAL SEA', 155, -17, 30], ['TASMAN SEA', 160.5, -38, 28], ['BARENTS SEA', 41, 73.6, 30], ['NORWEGIAN SEA', 1.5, 67.5, 26], ['BERING SEA', -177, 57.6, 30], ['HUDSON BAY', -85.4, 59.6, 24], ['CASPIAN SEA', 50.6, 41.6, 10, 1.3], ['PERSIAN GULF', 51.6, 27, 8, .6], ['LABRADOR SEA', -54, 58, 26], ['SEA OF OKHOTSK', 149.4, 54.6, 28], ['BAY OF BISCAY', -5, 45.4, 13], ['GULF OF GUINEA', 2.4, 2.4, 22], ['EAST CHINA SEA', 125.4, 29.4, 16, -.7], ['MOZAMBIQUE CHANNEL', 41.4, -18, 13, 1.1]] as [string, number, number, number, number?][]).map(([t, lo, la, s, a = 0]) => ({ t, at: project(lo, la), s, a }));

// ---------- cities: which ones have room is worked out a few times a second, and they fade in and out
const byPop = cities.slice().sort((a, b) => b.pop - a.pop), shown = new Map<number, { a: number; on: boolean; flip: boolean; dry: boolean }>(); // city, or -1 - cell for a capital without a town
/** Screen boxes [x0, y0, x1, y1] that labels must keep clear of. */
export const keepOut: [number, number, number, number][] = []; let taken: [number, number, number, number][] = [];
export const clash = (x: number, y: number, w: number, h: number) => { for (const t of taken) if (x < t[2] && x + w > t[0] && y < t[3] && y + h > t[1]) return true; taken.push([x, y, x + w, y + h]); return false; };
/** Something is drawn here that labels should not cover. */ export const block = (x: number, y: number, w: number, h: number) => { taken.push([x, y, x + w, y + h]); };
/** Boxes of the unit counters, which town names give way to. */ export const counters: typeof keepOut = [];
let held: typeof taken = []; /** Start a frame of war labels with the boxes the cities already use. */ export const freshBoxes = () => { taken = held.slice(); };
const townSize = () => { const z = cam.z; return z < .62 ? 1e9 : z < .9 ? 4500 : z < 1.3 ? 1600 : z < 1.9 ? 550 : z < 2.8 ? 180 : z < 4.2 ? 60 : 0; };
export const spot = (id: number): [number, number] => id >= 0 ? [cities[id].x, cities[id].y] : [cx[-1 - id], cy[-1 - id]], cityLabel = (id: number) => id >= 0 ? cityNow[id] : place(-1 - id);
export const seatId = (c: number) => C[c].capCity >= 0 ? C[c].capCity : -1 - C[c].cap;
export function layout(sel: number) {
  const z = cam.z, k = scale(), min = townSize(), caps = new Map<number, number>(), want = new Map<number, boolean>(); taken = [...keepOut, ...counters]; const big = new Set(G.majors.slice(0, 9));
  const seats = C.filter(c => c.cap >= 0 && fights(c.i) && capOf[c.cap] === c.i).sort((a, b) => +(b.i === sel) - +(a.i === sel) || +big.has(b.i) - +big.has(a.i) || b.pop - a.pop); for (const c of seats) caps.set(seatId(c.i), c.i);
  const room = (id: number, em: number, r: number) => { const [mx, my] = spot(id), [x, y] = toScreen(mx, my); if (x < -20 || x > view.w + 20 || y < -10 || y > view.h + 10) return false; const w = wide(cityLabel(id)) * em, dry = (d: number) => cellAt(mx + d / k, my) >= 0, right = dry(w * .6 + r), left = !right && dry(-w * .6 - r); for (const flip of left ? [true, false] : [false, true]) if (!clash(flip ? x - w - r - 4 : x - r, y - em * .7, w + 2 * r + 4, em * 1.4)) { want.set(id, flip); return true; } return false; };
  for (const c of seats) if (big.has(c.i) ? z > .24 : z > .95 || z > .45 && (c.nw > 0 || c.i === sel || c.pop > 25)) room(seatId(c.i), big.has(c.i) ? 13.5 : 12.5, big.has(c.i) ? 11 : 8);
  let left = 120; for (const q of byPop) { if (q.pop < min || !left) break; if (!caps.has(q.id) && room(q.id, 11.5, 5)) left--; }
  for (const [id, s] of shown) s.on = want.has(id); for (const [id, flip] of want) { const s = shown.get(id), dry = true; if (s) { s.flip = flip; s.dry = dry; } else shown.set(id, { a: 0, on: true, flip, dry }); } held = taken.filter(b => !counters.includes(b));
  if (z > .8) for (const s of states) if (s.L) { const L = s.L, [x, y] = toScreen(L.x, L.y); if (x < -300 || x > view.w + 300 || y < -300 || y > view.h + 300) continue; const m = L.f * k * .3; s.under = L.P.some((q, i) => { if (L.T[i] === ' ') return false; const u = x + q[0] * k, v = y + q[1] * k; return held.some(b => u > b[0] - m && u < b[2] + m && v > b[1] - m && v < b[3] + m); }); } // a state's name steps back behind a town's
}
/** Are labels still moving or fading? */
export const busy = () => performance.now() < gliding || [...shown.values()].some(s => s.on ? s.a < 1 : s.a > 0) || fading; let fading = false;
/** Seas, mountains, countries and states: these lie flat on the land. */
export function drawNames(S: Sprites, terrain: boolean, dt: number, night: number) {
  const z = cam.z, k = scale(); fading = false; for (const { t, at, s, a } of WATER) { const f = s * z * .95; if (f < 7.5 || f > 90) continue; const [x, y] = toScreen(at[0], at[1]); if (x < -800 || x > view.w + 800 || y < -200 || y > view.h + 200) continue; S.text(t, x, y, f, ink('#7fa3cf', .42 * (1 - .5 * night) * ease(7.5, 10, f) * (1 - ease(50, 90, f))), { face: 'map', angle: a, gap: f * .34 }); }
  if (z > .55) for (const [t, x, y, a, len] of M.ranges) { const f = cl(len * z / t.length * .5, 0, 15); if (f < 7.5) continue; const [sx, sy] = toScreen(x * Q, y * Q); if (sx < -300 || sx > view.w + 300 || sy < -200 || sy > view.h + 200) continue; S.text(t.toUpperCase(), sx, sy, f, ink('#14100a', .5 * ease(.55, .8, z)), { face: 'map', angle: a > 1.571 ? a - Math.PI : a < -1.571 ? a + Math.PI : a, gap: f * .3 }); }
  if (z > .8) { const hw = view.w / 2 / k + 1500, hh = view.h / 2 / k + 1500; for (const s of states) { const o = s.cells[0]; if (s.more < 2 || Math.abs(dxw(cx[o] - cam.x)) > hw || Math.abs(cy[o] - cam.y) > hh) continue; const L = s.L ??= fit(s.cells, provName(s.cells[0]).toUpperCase(), .8), f = L.f * k, a = ease(8.5, 11, f) * ease(.8, 1.15, z) * (.3 + .7 * s.a) * (1 - night * (1 - .6 * ease(1.5, 2.2, z))); s.a = cl(s.a + (s.under ? -dt : dt) / 220, 0, 1); if (s.a > 0 && s.a < 1) fading = true; if (a > 0) write(S, L, k, 17, ink('#fff', .7 * a), ink('#0a0e16', .4 * a), 2); } }
  for (const [i, n] of names.entries()) { if (!n) continue; const L = now(n), f = L.f * k, a = ease(5.5, 8, f) * (1 - ease(110, 230, f)) * (1 - .66 * ease(1.2, 2.6, z)) * (terrain ? .7 : 1) * (1 - night * (C[i % MAXC].nw ? .3 + .42 * ease(24, 60, f) : .72)); if (a > 0) write(S, L, k, 999, ink('#fffdf4', lerp(.95, .78, ease(20, 90, f)) * a), ink('#070b12', .7 * a), cl(f * .16, 1.8, 6)); }
}
/** Capitals with their stars, and towns. */
export function drawCities(S: Sprites, dt: number, sel: number, text: boolean, night: number) {
  const z = cam.z, rate = calm.matches ? 1 : dt / 220, big = new Set(G.majors.slice(0, 9)), caps = new Map<number, number>(), dim = (c: number) => C[c].nw || c === sel ? 1 : 1 - .62 * night; // in the dark, the light is on the countries at war
  if (night) { const min = z < .4 ? 4500 : z < .62 ? 1600 : z < .9 ? 700 : z < 1.3 ? 300 : z < 1.9 ? 140 : 50, r = cl(1.5 + z * .6, 1.7, 3); for (const q of byPop) { if (q.pop < min) break; if (!C[ctrl[q.cell]].nw) continue; const [x, y] = toScreen(q.x, q.y); if (x > -5 && x < view.w + 5 && y > -5 && y < view.h + 5) S.icon('dot', x, y, r * (q.pop > 2500 ? 2.1 : 1.5), ink('#e8cf9a', .85 * night)); } }
  for (const c of C) { // every country's capital has its star, from the moment there is room for it
    if (c.cap < 0 || !fights(c.i) || capOf[c.cap] !== c.i) continue; const id = seatId(c.i), major = big.has(c.i), a = major ? 1 : c.i === sel ? 1 : ease(c.pop > 25 ? .3 : .5, c.pop > 25 ? .4 : .7, z); caps.set(id, c.i); if (a <= 0) continue; const [mx, my] = spot(id), [x, y] = toScreen(mx, my); if (x < -40 || x > view.w + 40 || y < -40 || y > view.h + 40) continue;
    if (major) { const e = cl(12 + 7 * z, 13, 21), a = dim(c.i); S.glow(x, y, e * 1.75, ink('#ffd65a', .7 * a), 2.2); S.icon('star', x, y, e, ink('#ffe27a', a), { line: ink('#3a2503', a), rim: 1.6 }); } else S.icon('star', x, y, cl(7 + 4 * z, 9, 13), ink('#f6f1de', a * dim(c.i)), { line: ink('#10131a', a * dim(c.i)), rim: 1.5 });
  }
  for (const [id, s] of shown) {
    s.a = cl(s.a + (s.on ? rate : -rate), 0, 1); if (s.a <= 0) { if (!s.on) shown.delete(id); continue; } if (!text) continue; const a = s.a * dim(ctrl[id < 0 ? -1 - id : cities[id].cell]), c = caps.get(id), [mx, my] = spot(id), [x, y] = toScreen(mx, my), major = c !== undefined && big.has(c), em = c === undefined ? 11.5 : major ? 13.5 : 12.5, r = c === undefined ? 5 : major ? cl(8 + 3 * z, 9, 13) : 8;
    if (c === undefined) S.icon('dot', x, y, id >= 0 && cities[id].pop > 900 ? 6.4 : 4.8, ink('#f1efe6', a), { line: ink('#0b0e15', .9 * a), rim: 1.4 });
    S.text(cityLabel(id), s.flip ? x - r : x + r, y, em, ink(major ? '#ffe9a8' : '#ffffff', a * (c === undefined ? .92 : 1)), { align: s.flip ? 1 : -1, line: ink('#080b12', .88 * a), rim: 2.6 });
  }
}

