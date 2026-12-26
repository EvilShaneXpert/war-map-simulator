// The fixed part of the world: map cells, borders, cities, roads between cells and sea lanes. Nothing here changes during play.
export interface MapData {
  W: number; H: number; Q: number; G: number; GW: number; GH: number; lon0: number; yt: number;
  codes: string[]; prov: [name: string, country: number, cuts?: string][];
  cp: string; cx: string; cy: string; ca: string; ct: string; cs: string; arcs: string; xy: string; sea: string;
  rivers: number[]; riverAt: number; straits: [number, number, number][]; cities: [string, number, number, number, number, number][]; ranges: [string, number, number, number, number][]; occ: number[];
}
export interface City { id: number; name: string; x: number; y: number; pop: number; cap: number; cell: number }
declare global { var MAP: MapData }

export const M = globalThis.MAP;
const bytes = (s: string) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const u16 = (s: string) => new Uint16Array(bytes(s).buffer);
export const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

// ---------- cells
export const Q = M.Q, WQ = M.W * Q, HQ = M.H * Q, PXR = WQ / (2 * Math.PI);
export const cx = u16(M.cx), cy = u16(M.cy), N = cx.length, cellPart = u16(M.cp), area = new Float32Array(bytes(M.ca).buffer), terr = bytes(M.ct), coast = bytes(M.cs), sea = bytes(M.sea);
export const kmPerQ = (y: number) => 40075 / WQ / Math.cosh(M.yt - y / PXR);
export const lat = Float64Array.from(cy, y => Math.atan(Math.sinh(M.yt - y / PXR))), lon = Float64Array.from(cx, x => x / PXR), lonDeg = lon.map(l => { const d = l * 180 / Math.PI + M.lon0; return d > 180 ? d - 360 : d; }), latDeg = lat.map(l => l * 180 / Math.PI);
const sLat = lat.map(Math.sin), cLat = lat.map(Math.cos);
export const dist = (a: number, b: number) => 6371 * Math.acos(Math.min(1, sLat[a] * sLat[b] + cLat[a] * cLat[b] * Math.cos(lon[a] - lon[b])));
/** Kilometres between two points of the map. */
export const kmTo = (x0: number, y0: number, x1: number, y1: number) => { const a = Math.tanh(M.yt - y0 / PXR), b = Math.tanh(M.yt - y1 / PXR); return 6371 * Math.acos(Math.min(1, a * b + Math.sqrt((1 - a * a) * (1 - b * b)) * Math.cos((x0 - x1) / PXR))); };
export const dxw = (d: number) => d > WQ / 2 ? d - WQ : d < -WQ / 2 ? d + WQ : d; // shortest way round the globe
export const project = (lo: number, la: number): [number, number] => [((lo - M.lon0 + 720) % 360) / 360 * WQ, (M.yt - Math.asinh(Math.tan(la * Math.PI / 180))) * PXR];
const parts = new Map<string, number>(); M.prov.forEach((p, i) => { const k = p[1] + p[0]; if (!parts.has(k)) parts.set(k, i); });
export const cellProv = cellPart.map(p => parts.get(M.prov[p][1] + M.prov[p][0])!); // a state that an old border runs through is stored in parts; only the history rules see them
export const homeOf = Uint8Array.from(cellProv, p => M.prov[p][1]); // today's country, as an index into M.codes
export const provCells: number[][] = M.prov.map(() => []); cellProv.forEach((p, i) => provCells[p].push(i));

// ---------- borders between cells: left cell + 1, right cell + 1 (0 is water), and their points
export const arc = (() => {
  const h = u16(M.arcs), raw = bytes(M.xy), n = h.length / 3, l = new Uint16Array(n), r = new Uint16Array(n), seam = new Uint8Array(n), start = new Uint32Array(n + 1), P = new Uint16Array(raw.length);
  let o = 0, p = 0; const take = (k: number) => { let x = raw[o] | raw[o + 1] << 8, y = raw[o + 2] | raw[o + 3] << 8; o += 4; P[p++] = x; P[p++] = y; while (--k > 0) { x += raw[o++] << 24 >> 24; y += raw[o++] << 24 >> 24; P[p++] = x; P[p++] = y; } };
  for (let a = 0; a < n; a++) { start[a] = p / 2; l[a] = h[3 * a]; r[a] = h[3 * a + 1]; seam[a] = h[3 * a + 2] >> 15; take(h[3 * a + 2] & 32767); } start[n] = p / 2;
  const rivers = M.rivers.map((k): [number, number] => { const s = p / 2; take(k); return [s, k]; });
  return { n, l, r, seam, start, P, rivers };
})();

// ---------- who touches whom
const nb: Set<number>[] = Array.from({ length: N }, () => new Set());
for (let a = 0; a < arc.n; a++) { const i = arc.l[a] - 1, j = arc.r[a] - 1; if (i >= 0 && j >= 0) { nb[i].add(j); nb[j].add(i); } }
export const strait = new Set<number>();
for (const [i, j] of M.straits) if (!nb[i].has(j) && (homeOf[i] === homeOf[j] || dist(i, j) < 200)) { nb[i].add(j); nb[j].add(i); strait.add(i * N + j); strait.add(j * N + i); } // Kinmen is a short hop from China, but its cell is on Taiwan proper: that takes a fleet
export const nbs = nb.map(m => [...m]);
const as = new Uint32Array(N + 1), al: number[] = [], ad: number[] = [];
nbs.forEach((m, i) => { as[i] = al.length; for (const j of m) { al.push(j); ad.push(Math.max(8, dist(i, j))); } }); as[N] = al.length;

/** Pairs of neighbours with a river between them, as i * N + j. */
export const river = (() => {
  const G = 4096, W = Math.ceil(WQ / G), box = new Map<number, number[]>(), out = new Set<number>(), P = arc.P;
  for (const [s, k] of arc.rivers) for (let p = s; p < s + k - 1; p++) { const x = Math.min(P[2 * p], P[2 * p + 2]) / G | 0, X = Math.max(P[2 * p], P[2 * p + 2]) / G | 0, y = Math.min(P[2 * p + 1], P[2 * p + 3]) / G | 0, Y = Math.max(P[2 * p + 1], P[2 * p + 3]) / G | 0; if (X - x > 4) continue; for (let a = x; a <= X; a++) for (let b = y; b <= Y; b++) { const q = b * W + a; (box.get(q) || box.set(q, []).get(q)!).push(p); } }
  const side = (ax: number, ay: number, bx: number, by: number, x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0;
  for (let i = 0; i < N; i++) for (const j of nbs[i]) {
    if (j < i || Math.abs(cx[i] - cx[j]) > WQ / 2 || strait.has(i * N + j)) continue; const ax = cx[i], ay = cy[i], bx = cx[j], by = cy[j]; let hit = false;
    for (let a = Math.min(ax, bx) / G | 0; a <= (Math.max(ax, bx) / G | 0) && !hit; a++) for (let b = Math.min(ay, by) / G | 0; b <= (Math.max(ay, by) / G | 0) && !hit; b++) for (const p of box.get(b * W + a) || []) { const X = P[2 * p], Y = P[2 * p + 1], U = P[2 * p + 2], V = P[2 * p + 3]; if (side(ax, ay, bx, by, X, Y) !== side(ax, ay, bx, by, U, V) && side(X, Y, U, V, ax, ay) !== side(X, Y, U, V, bx, by)) { hit = true; break; } }
    if (hit) { out.add(i * N + j); out.add(j * N + i); }
  }
  return out;
})();

export const cities: City[] = M.cities.map(([name, x, y, pop, cap, cell], id) => ({ id, name: name.replace(/\s+/g, ' '), x: x * Q, y: y * Q, pop, cap, cell }));
export const cityOf = new Int32Array(N).fill(-1); // the most important city in each cell
cities.forEach((c, i) => { const k = cityOf[c.cell]; if (k < 0 || c.cap > cities[k].cap || c.cap === cities[k].cap && c.pop > cities[k].pop) cityOf[c.cell] = i; });
export const cityNow = cities.map(c => c.name); // names change with the era: Stalingrad, Saigon
export const provName = (i: number) => M.prov[cellProv[i]][0].replace(/\/.*/, ''), place = (i: number) => cityOf[i] >= 0 ? cityNow[cityOf[i]] : provName(i);
const byName = new Map<string, City>(); for (const c of cities) if (!byName.has(c.name)) byName.set(c.name, c);
export const cityCell = (name: string) => byName.get(name)?.cell ?? -1, cityNamed = (name: string) => byName.get(name);

// ---------- finding the way: A* over cells, cost(cell) is a multiplier and 0 means impassable
const gs = new Float32Array(N), came = new Int32Array(N), seen = new Uint32Array(N), hk: number[] = [], hv: number[] = []; let stamp = 0;
function push(k: number, v: number) { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; }
function pop() { const v = hv[0], k = hk.pop()!, w = hv.pop()!, n = hk.length; if (n) { let i = 0; for (; ;) { let j = 2 * i + 1; if (j >= n) break; if (j + 1 < n && hk[j + 1] < hk[j]) j++; if (hk[j] >= k) break; hk[i] = hk[j]; hv[i] = hv[j]; i = j; } hk[i] = k; hv[i] = w; } return v; }
export function route(from: number, to: number, cost: (cell: number) => number, cap = 12000): number[] | null {
  if (from === to) return []; stamp++; hk.length = hv.length = 0; seen[from] = stamp; gs[from] = 0; came[from] = -1; push(0, from); let n = 0;
  while (hk.length && n++ < cap) {
    const i = pop(); if (i === to) { const p = []; for (let j = to; j !== from; j = came[j]) p.push(j); return p.reverse(); }
    for (let a = as[i]; a < as[i + 1]; a++) { const j = al[a], m = cost(j); if (!m) continue; const g = gs[i] + ad[a] * m; if (seen[j] !== stamp || g < gs[j] - 1e-3) { seen[j] = stamp; gs[j] = g; came[j] = i; push(g + dist(j, to) * 1.2, j); } } // the strong pull towards the target halves the work, and the way gets less than 1% longer
  }
  return null;
}

// ---------- sea lanes: 2x2 blocks of the ocean grid. Any two water cells inside a block touch, so no strait or canal gets lost.
const FW = M.GW, FH = M.GH, GW = FW >> 1, GH = FH + 1 >> 1, GN = GW * GH, FQ = M.G * Q, DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const lane = new Uint8Array(GN), laneX = new Float32Array(GN), laneY = new Float32Array(GN), rowKm = Float32Array.from({ length: GH }, (_, y) => 2 * FQ * kmPerQ((2 * y + 1) * FQ)), rowSin = rowKm.map((_, y) => Math.tanh(M.yt - (2 * y + 1) * FQ / PXR)), rowCos = rowSin.map(v => Math.sqrt(1 - v * v)), colCos = Float32Array.from({ length: GW }, (_, x) => Math.cos(x / GW * 2 * Math.PI));
{
  const wet = (x: number, y: number) => y >= 0 && y < FH && sea[y * FW + (x + FW) % FW] === 1, side = (d: number, far: number) => d > 0 ? [1 + far] : d < 0 ? [-far] : [0, 1], pairs = (far: number) => DIR.map(([dx, dy]) => side(dx, far).flatMap(a => side(dy, far).map(b => [a, b]))), near = pairs(0), next = pairs(1), all = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (let y = 0, k = 0; y < GH; y++) for (let x = 0; x < GW; x++, k++) {
    if (rowSin[y] > .961) continue; let n = 0; for (const [a, b] of all) if (wet(2 * x + a, 2 * y + b)) { n++; laneX[k] += 2 * x + a + .5; laneY[k] += 2 * y + b + .5; } if (!n) continue; laneX[k] *= FQ / n; laneY[k] *= FQ / n;
    for (let d = 0; d < 8; d++) { let p = false, q = false; for (const [a, b] of near[d]) p ||= wet(2 * x + a, 2 * y + b); if (p) for (const [a, b] of next[d]) q ||= wet(2 * x + a, 2 * y + b); if (q && !(DIR[d][1] < 0 && rowSin[y - 1] > .961)) lane[k] |= 1 << d; }
  }
  const open = new Uint8Array(GN), st = [Math.floor(M.yt * PXR / FQ / 2) * GW + Math.round(139 / 360 * GW)]; open[st[0]] = 1;
  while (st.length) { const i = st.pop()!, x = i % GW, y = i / GW | 0; for (let d = 0; d < 8; d++) if (lane[i] >> d & 1) { const j = (y + DIR[d][1]) * GW + (x + DIR[d][0] + GW) % GW; if (!open[j]) { open[j] = 1; st.push(j); } } }
  for (let i = 0; i < GN; i++) if (!open[i]) lane[i] = 0; // landlocked puddles
}
const gG = new Float32Array(GN), gC = new Int32Array(GN), gS = new Uint32Array(GN), gD = new Uint32Array(GN); let gStamp = 0;
function seaNear(px: number, py: number, far = 6) { const gx = px / FQ / 2 | 0, gy = py / FQ / 2 | 0; for (let r = 0; r < far; r++) { let b = -1, bd = 1e12; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(y)) === r && gy + y >= 0 && gy + y < GH) { const k = (gy + y) * GW + (gx + x + GW) % GW, d = dxw(laneX[k] - px) ** 2 + (laneY[k] - py) ** 2; if (lane[k] && d < bd) { bd = d; b = k; } } if (b >= 0) return b; } return -1; }
/** From one block of the ocean grid to another: the blocks on the way and the distance. */
function voyage(s: number, e: number): { L: number[]; km: number } | null {
  if (s < 0 || e < 0) return null; const ex = e % GW, ey = e / GW | 0; gStamp++; hk.length = hv.length = 0; gS[s] = gStamp; gG[s] = 0; gC[s] = -1; push(0, s);
  const h = (x: number, y: number) => Math.sqrt(Math.max(0, 2 - 2 * (rowSin[y] * rowSin[ey] + rowCos[y] * rowCos[ey] * colCos[Math.abs(x - ex)]))) * 6371 * 1.25;
  while (hk.length) {
    const i = pop(); if (gD[i] === gStamp) continue; gD[i] = gStamp;
    if (i === e) { const L: number[] = []; for (let j = e; j >= 0; j = gC[j]) L.push(j); return { L: L.reverse(), km: gG[e] }; }
    const x = i % GW, y = i / GW | 0, km = rowKm[y], m = lane[i];
    for (let d = 0; d < 8; d++) { if (!(m >> d & 1)) continue; const X = (x + DIR[d][0] + GW) % GW, Y = y + DIR[d][1], j = Y * GW + X; if (gD[j] === gStamp) continue; const g = gG[i] + km * (d & 1 ? 1.414 : 1); if (gS[j] !== gStamp || g < gG[j] - 1e-3) { gS[j] = gStamp; gG[j] = g; gC[j] = i; push(g + h(X, Y), j); } }
  }
  return null;
}
/** Between two harbours, for transports. */
export function seaRoute(a: number, b: number): { pts: [number, number][]; km: number } | null { const v = voyage(seaNear(cx[a], cy[a]), seaNear(cx[b], cy[b])); return v && { pts: [[cx[a], cy[a]], ...v.L.filter((_, k) => k % 2 === 0 || k === v.L.length - 1).map((j): [number, number] => [laneX[j], laneY[j]]), [cx[b], cy[b]]], km: v.km + 40 }; }
/** Between two places on the water, for warships: every point with the distance covered so far. */
export function seaWay(x0: number, y0: number, x1: number, y1: number): [number, number, number][] | null { const v = voyage(seaNear(x0, y0), seaNear(x1, y1)); if (!v) return null; const out: [number, number, number][] = [[Math.round(x0), Math.round(y0), 0]]; for (const j of v.L.slice(1)) { const [x, y, km] = out[out.length - 1], X = Math.round(laneX[j]), Y = Math.round(laneY[j]); out.push([X, Y, Math.round(km + kmTo(x, y, X, Y))]); } return out; }
/** The nearest open water, if there is any close by. far: how many blocks of about 60 km to look. */
export const water = (x: number, y: number, far = 6): [number, number] | null => { const k = seaNear(x, y, far); return k < 0 ? null : [Math.round(laneX[k]), Math.round(laneY[k])]; };
