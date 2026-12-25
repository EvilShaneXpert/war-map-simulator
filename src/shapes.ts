// The map as graphics: every cell as triangles, every border as line segments, sorted into tiles so only what is on screen gets drawn.
import { HQ, N, WQ, arc, cellProv, cl } from './geo.ts';

export interface Lines { P: Uint16Array | Float32Array; start: Uint32Array }
export const FULL: Lines = { P: arc.P, start: arc.start };
export const LITE: Lines = (() => { // Douglas-Peucker, for the view from afar
  const { P, start, n } = arc, out = new Uint16Array(P.length), st = new Uint32Array(n + 1), keep = new Uint8Array(P.length / 2), todo: number[] = []; let o = 0;
  for (let a = 0; a < n; a++) {
    const s = start[a], e = start[a + 1] - 1; keep[s] = keep[e] = 1; todo.push(s, e);
    while (todo.length) { const j = todo.pop()!, i = todo.pop()!; if (j - i < 2) continue; const x0 = P[2 * i], y0 = P[2 * i + 1], dx = P[2 * j] - x0, dy = P[2 * j + 1] - y0, l = dx * dx + dy * dy; let m = -1, md = 64; for (let p = i + 1; p < j; p++) { const x = P[2 * p] - x0, y = P[2 * p + 1] - y0, t = l ? cl((x * dx + y * dy) / l, 0, 1) : 0, d = (x - t * dx) ** 2 + (y - t * dy) ** 2; if (d > md) { md = d; m = p; } } if (m > 0) { keep[m] = 1; todo.push(i, m, m, j); } }
    st[a] = o; for (let p = s; p <= e; p++) if (keep[p]) { out[2 * o] = P[2 * p]; out[2 * o + 1] = P[2 * p + 1]; o++; }
  }
  st[n] = o; return { P: out.slice(0, 2 * o), start: st };
})();

export const TX = 32, TY = 20, TN = TX * TY;
const tileOf = (x: number, y: number) => cl(y / HQ * TY | 0, 0, TY - 1) * TX + cl(x / WQ * TX | 0, 0, TX - 1);
type Box = [x0: number, y0: number, x1: number, y1: number];
/** Where each tile starts in a list, and the area it covers. */
export interface Tiles { at: Uint32Array; box: Float32Array }
function tiles(tile: number[], box: Box[], size: number[]): Tiles {
  const at = new Uint32Array(TN + 1), b = new Float32Array(4 * TN).fill(1e9); for (let t = 0; t < TN; t++) b[4 * t + 2] = b[4 * t + 3] = -1e9;
  tile.forEach((t, i) => { at[t + 1] += size[i]; const q = box[i]; b[4 * t] = Math.min(b[4 * t], q[0]); b[4 * t + 1] = Math.min(b[4 * t + 1], q[1]); b[4 * t + 2] = Math.max(b[4 * t + 2], q[2]); b[4 * t + 3] = Math.max(b[4 * t + 3], q[3]); }); for (let t = 0; t < TN; t++) at[t + 1] += at[t]; return { at, box: b };
}

/** The borders of each cell, as arc * 2, plus 1 when walked backwards. */
export const cellArcs = (() => { const at = new Uint32Array(N + 2); for (let a = 0; a < arc.n; a++) { if (arc.l[a]) at[arc.l[a] + 1]++; if (arc.r[a]) at[arc.r[a] + 1]++; } for (let i = 1; i < N + 2; i++) at[i] += at[i - 1]; const list = new Uint32Array(at[N + 1]), fill = at.slice(); for (let a = 0; a < arc.n; a++) { if (arc.l[a]) list[fill[arc.l[a]]++] = a * 2; if (arc.r[a]) list[fill[arc.r[a]]++] = a * 2 + 1; } return { at: at.subarray(1), list }; })();

interface Ring { c: number; refs: number[]; A: number; box: Box; tile: number; rank: number }
const ring: Ring[] = (() => { // walk each cell's borders into closed rings; a hole becomes a patch of water with whatever lies inside drawn on top
  const { P, start } = arc, end = (f: number, tail: number) => { const a = f >> 1, p = 2 * ((f & 1) !== tail ? start[a + 1] - 1 : start[a]); return P[p] * 65536 + P[p + 1]; }, all: Ring[] = [];
  for (let c = 0; c < N; c++) {
    const list = cellArcs.list.subarray(cellArcs.at[c], cellArcs.at[c + 1]), m = list.length, used = new Uint8Array(m);
    for (let i = 0; i < m; i++) {
      if (used[i]) continue; const refs: number[] = [], first = end(list[i], 0); let j = i; while (j >= 0) { used[j] = 1; refs.push(list[j]); const t = end(list[j], 1); if (t === first) break; j = -1; for (let k = 0; k < m; k++) if (!used[k] && end(list[k], 0) === t) { j = k; break; } }
      let A = 0, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const f of refs) { const a = f >> 1, s = start[a], e = start[a + 1] - 1, g = f & 1 ? -1 : 1; for (let p = s; p < e; p++) { const x = P[2 * p], y = P[2 * p + 1]; A += g * (x * P[2 * p + 3] - P[2 * p + 2] * y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      all.push({ c, refs, A: A / 2, box: [x0, y0, x1, y1], tile: tileOf((x0 + x1) / 2, (y0 + y1) / 2), rank: 0 });
    }
  }
  all.slice().sort((a, b) => Math.abs(b.A) - Math.abs(a.A)).forEach((r, i) => { r.rank = i; }); return all.sort((a, b) => a.tile - b.tile);
})();
/** Size of each cell on the map, in square map units. */
export const cellA = new Float32Array(N); for (const r of ring) cellA[r.c] -= r.A; for (let i = 0; i < N; i++) cellA[i] = Math.max(40, cellA[i]);

let nx = new Int32Array(0), pv = nx;
function clip(V: Uint16Array, b: number, n: number, sg: number, I: Uint32Array, t: number) { // ear clipping; returns the new end of the index list
  if (n < 3) return t; for (let i = 0; i < n; i++) { nx[i] = i + 1; pv[i] = i - 1; } nx[n - 1] = 0; pv[0] = n - 1; const X = (i: number) => V[4 * (b + i)], Y = (i: number) => V[4 * (b + i) + 1];
  let i = 0, left = n, miss = 0;
  while (left > 2) {
    const a = pv[i], c = nx[i], ax = X(a), ay = Y(a), bx = X(i), by = Y(i), dx = X(c), dy = Y(c), area = sg * ((bx - ax) * (dy - ay) - (dx - ax) * (by - ay)); let ear = area < 0 || ax === bx && ay === by || bx === dx && by === dy; // a corner on a straight line stays for a later triangle: left out, it would open a gap towards the neighbour when a shockwave bends the map
    if (area < 0 && miss <= left) { const lx = Math.min(ax, bx, dx), hx = Math.max(ax, bx, dx), ly = Math.min(ay, by, dy), hy = Math.max(ay, by, dy); for (let p = nx[c]; p !== a; p = nx[p]) { const x = X(p), y = Y(p); if (x < lx || x > hx || y < ly || y > hy || x === ax && y === ay || x === bx && y === by || x === dx && y === dy) continue; if (sg * ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) <= 0 && sg * ((dx - bx) * (y - by) - (x - bx) * (dy - by)) <= 0 && sg * ((ax - dx) * (y - dy) - (x - dx) * (ay - dy)) <= 0) { ear = false; break; } } }
    if (ear || miss > left) { if (area) { I[t++] = b + a; I[t++] = b + i; I[t++] = b + c; } nx[a] = c; pv[c] = a; left--; miss = 0; i = nx[c]; } else { i = c; miss++; }
  }
  return t;
}
/** x, y, cell (65535 for water) and drawing depth per corner. */
export interface Land { V: Uint16Array; I: Uint32Array; off: Uint32Array; T: Tiles }
function land({ P, start }: Lines): Land {
  let cap = 0, big = 0; for (const r of ring) { let n = 0; for (const f of r.refs) n += start[(f >> 1) + 1] - start[f >> 1] - 1; cap += n; big = Math.max(big, n); } nx = new Int32Array(big); pv = new Int32Array(big);
  const V = new Uint16Array(cap * 4), I = new Uint32Array(cap * 3), off = new Uint32Array(ring.length + 1), size: number[] = []; let v = 0, t = 0;
  ring.forEach((r, k) => {
    const b = off[k] = v, t0 = t, hole = r.A > 0; for (const f of r.refs) { const a = f >> 1, back = f & 1, s = start[a], e = start[a + 1] - 1; for (let p = back ? e : s, n = e - s; n > 0; n--, p += back ? -1 : 1) { V[4 * v] = P[2 * p]; V[4 * v + 1] = P[2 * p + 1]; V[4 * v + 2] = hole ? 65535 : r.c; V[4 * v + 3] = r.rank; v++; } }
    t = clip(V, b, v - b, hole ? -1 : 1, I, t); size.push(t - t0);
  });
  off[ring.length] = v; return { V, I: I.slice(0, t), off, T: tiles(ring.map(r => r.tile), ring.map(r => r.box), size) };
}
/** All land in full detail, and simplified for the view from afar. */
export const LAND = [land(FULL), land(LITE)];

const BIN = 640, BW = Math.ceil(WQ / BIN), bins: number[][] = Array.from({ length: BW * Math.ceil(HQ / BIN) }, () => []); ring.forEach((r, k) => { for (let y = r.box[1] / BIN | 0; y <= (r.box[3] / BIN | 0); y++) for (let x = r.box[0] / BIN | 0; x <= Math.min(BW - 1, r.box[2] / BIN | 0); x++) bins[y * BW + x]?.push(k); });
/** Which cell is under a map point, -1 for water. */
export function cellAt(x: number, y: number) {
  x = (x % WQ + WQ) % WQ; if (y < 0 || y >= HQ) return -1; let best = -1, rank = -1; const { V, off } = LAND[0];
  for (const k of bins[(y / BIN | 0) * BW + (x / BIN | 0)]) { const r = ring[k], b = r.box; if (r.rank <= rank || x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; let on = false; for (let i = off[k], e = off[k + 1], j = e - 1; i < e; j = i++) { const yi = V[4 * i + 1], yj = V[4 * j + 1]; if (yi > y !== yj > y && x < (V[4 * j] - V[4 * i]) * (y - yi) / (yj - yi) + V[4 * i]) on = !on; } if (on) { rank = r.rank; best = r.A > 0 ? -1 : r.c; } } return best;
}

// ---------- borders by kind
export const landArcs: number[] = [], coastArcs: number[] = [], stateArcs: number[] = [], innerArcs: number[] = [];
for (let a = 0; a < arc.n; a++) { const l = arc.l[a], r = arc.r[a]; if (!l || !r) { if (!arc.seam[a]) coastArcs.push(a); continue; } landArcs.push(a); (cellProv[l - 1] !== cellProv[r - 1] ? stateArcs : innerArcs).push(a); }
const arcBox = (a: number): Box => { const { P, start } = arc; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (let p = start[a]; p < start[a + 1]; p++) { x0 = Math.min(x0, P[2 * p]); x1 = Math.max(x1, P[2 * p]); y0 = Math.min(y0, P[2 * p + 1]); y1 = Math.max(y1, P[2 * p + 1]); } return [x0, y0, x1, y1]; };
/** Six numbers per segment: both ends, then two marks for whoever draws it (by default the cells on both sides, 0 for water). */
export interface Segments { D: Uint16Array | Float32Array; n: number; T: Tiles | null }
export function segments(list: number[], { P, start }: Lines, sorted = false, mark = (a: number): [number, number] => [arc.l[a], arc.r[a]]): Segments {
  let T: Tiles | null = null; if (sorted) { const b = new Map(list.map(a => [a, arcBox(a)])), t = new Map(list.map(a => { const q = b.get(a)!; return [a, tileOf((q[0] + q[2]) / 2, (q[1] + q[3]) / 2)]; })); list = list.slice().sort((p, q) => t.get(p)! - t.get(q)!); T = tiles(list.map(a => t.get(a)!), list.map(a => b.get(a)!), list.map(a => start[a + 1] - start[a] - 1)); }
  let n = 0; for (const a of list) n += Math.max(0, start[a + 1] - start[a] - 1); const D = P instanceof Float32Array ? new Float32Array(n * 6) : new Uint16Array(n * 6); let o = 0;
  for (const a of list) { const [l, r] = mark(a); for (let p = start[a], e = start[a + 1] - 1; p < e; p++) { D[o] = P[2 * p]; D[o + 1] = P[2 * p + 1]; D[o + 2] = P[2 * p + 2]; D[o + 3] = P[2 * p + 3]; D[o + 4] = l; D[o + 5] = r; o += 6; } } return { D, n, T };
}

// ---------- a closer look: curves through the known points, with small natural irregularities where a line is not dead straight. Worked out for the part of the map around the view
/** Borders near the view; those further away are empty. */
export const FINE: Lines = { P: new Float32Array(0), start: new Uint32Array(arc.n + 1) };
const arcBins: number[][] = bins.map(() => []); for (let a = 0; a < arc.n; a++) { const [x0, y0, x1, y1] = arcBox(a); for (let y = y0 / BIN | 0; y <= Math.min(y1 / BIN, bins.length / BW - 1); y++) for (let x = x0 / BIN | 0; x <= Math.min(BW - 1, x1 / BIN | 0); x++) arcBins[y * BW + x].push(a); }
const chance = (n: number) => { n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d); n = Math.imul(n ^ n >>> 12, 0x297a2d39); return ((n ^ n >>> 15) >>> 0) / 2147483648 - 1; };
function ripple(seed: number, t: number) { let v = 0, a = 1; for (let k = 2; k < 40; k *= 2) { const u = t * k, i = u | 0, f = u - i, p = i ? chance(seed + k + i) : 0, q = i + 1 < k ? chance(seed + k + i + 1) : 0; v += a * (p + (q - p) * f * f * (3 - 2 * f)); a *= .55; } return v; }
/** Follow the points s to e, in steps of a few pixels inside the box. Reports every new point, and the start of the known stretch it belongs to. */
function curve(s: number, e: number, seed: number, px: number, [x0, y0, x1, y1]: Box, put: (x: number, y: number, p: number) => void) {
  const { P } = arc, X = (p: number) => P[2 * p], Y = (p: number) => P[2 * p + 1], way = (p: number): [number, number] => { const dx = X(p + 1) - X(p), dy = Y(p + 1) - Y(p), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }, round = X(s) === X(e) && Y(s) === Y(e); let was = round ? way(e - 1) : way(s), now = way(s); put(X(s), Y(s), s);
  for (let p = s; p < e; p++) {
    const next = p + 2 <= e ? way(p + 1) : round ? way(s) : now, ax = X(p), ay = Y(p), dx = X(p + 1) - ax, dy = Y(p + 1) - ay, L = Math.hypot(dx, dy), seen = Math.min(ax, ax + dx) < x1 && Math.max(ax, ax + dx) > x0 && Math.min(ay, ay + dy) < y1 && Math.max(ay, ay + dy) > y0, n = seen ? cl(Math.ceil(L * px / 6), 1, 40) : 1;
    if (n > 1) { const u0 = (was[0] + now[0]) / 2, v0 = (was[1] + now[1]) / 2, u1 = (now[0] + next[0]) / 2, v1 = (now[1] + next[1]) / 2, bent = 2 - was[0] * now[0] - was[1] * now[1] - now[0] * next[0] - now[1] * next[1], w = L < 260 ? L * .06 * Math.min(1, bent * 12) : 0; for (let i = 1; i < n; i++) { const t = i / n, h = t * t * (3 - 2 * t), a = L * t * (1 - t) * (1 - t), b = -L * t * t * (1 - t), r = w ? w * ripple(seed + p * 64, t) : 0; put(ax + dx * h + u0 * a + u1 * b - now[1] * r, ay + dy * h + v0 * a + v1 * b + now[0] * r, p); } }
    put(ax + dx, ay + dy, p); was = now; now = next;
  }
}
/** Fill FINE for a box of the map, at so many pixels per map unit. Returns the slivers of ground between the old straight lines and the new curves, as x, y, cell, 0 per corner. */
export function refine(box: Box, px: number): Float32Array {
  const near = new Uint8Array(arc.n), { P, start } = arc, out: number[] = [], S: number[] = [], [x0, y0, x1, y1] = box; for (let y = cl(y0 / BIN | 0, 0, bins.length / BW - 1), h = cl(y1 / BIN | 0, 0, bins.length / BW - 1); y <= h; y++) for (let x = Math.floor(x0 / BIN); x <= Math.floor(x1 / BIN); x++) for (const a of arcBins[y * BW + (x % BW + BW) % BW]) near[a] = 1;
  for (let a = 0; a < arc.n; a++) {
    FINE.start[a] = out.length / 2; if (!near[a] || arc.seam[a]) continue; const s = start[a], e = start[a + 1] - 1, L = arc.l[a] ? arc.l[a] - 1 : 65535, R = arc.r[a] ? arc.r[a] - 1 : 65535, o = x0 < 0 && P[2 * s] > x1 ? -WQ : x1 > WQ && P[2 * s] < x0 ? WQ : 0; let bx = 0, by = 0;
    curve(s, e, a * 977, px, [x0 - o, y0, x1 - o, y1], (x, y, p) => {
      const ax = P[2 * p], ay = P[2 * p + 1], dx = P[2 * p + 2] - ax, dy = P[2 * p + 3] - ay, l = dx * dx + dy * dy, side = (u: number, v: number) => dx * (v - ay) - dy * (u - ax), g = side(bx, by), h = side(x, y);
      if (l && (g || h) && out.length / 2 > FINE.start[a]) { // the strip between this step and the straight line, on whichever side of it the step lies
        const t = ((bx - ax) * dx + (by - ay) * dy) / l, u = ((x - ax) * dx + (y - ay) * dy) / l, fx = ax + t * dx, fy = ay + t * dy, ex = ax + u * dx, ey = ay + u * dy; if (g * h >= 0) { const q = g + h < 0 ? R : L; S.push(fx, fy, q, 0, bx, by, q, 0, x, y, q, 0, fx, fy, q, 0, x, y, q, 0, ex, ey, q, 0); }
        else { const m = g / (g - h), mx = fx + (ex - fx) * m, my = fy + (ey - fy) * m, q = g < 0 ? R : L, r = h < 0 ? R : L; S.push(fx, fy, q, 0, bx, by, q, 0, mx, my, q, 0, mx, my, r, 0, x, y, r, 0, ex, ey, r, 0); }
      } out.push(x, y); bx = x; by = y;
    });
  }
  FINE.start[arc.n] = out.length / 2; FINE.P = new Float32Array(out); return new Float32Array(S);
}
export function fineRivers(box: Box, px: number): Segments { const D: number[] = []; for (const o of box[0] < 0 ? [0, WQ] : box[2] > WQ ? [0, -WQ] : [0]) for (const [s, n] of arc.rivers) { const x0 = box[0] + o, x1 = box[2] + o, [, y0, , y1] = box; let bx = 0, by = 0, on = false; curve(s, s + n - 1, s * 31, px, [x0, y0, x1, y1], (x, y) => { if (on && Math.max(bx, x) > x0 && Math.min(bx, x) < x1 && Math.max(by, y) > y0 && Math.min(by, y) < y1) D.push(bx, by, x, y, 0, 0); bx = x; by = y; on = true; }); } return { D: new Float32Array(D), n: D.length / 6, T: null }; }
export const riverLines = (): Segments => { const D: number[] = []; for (const [s, n] of arc.rivers) for (let p = s; p < s + n - 1; p++) D.push(arc.P[2 * p], arc.P[2 * p + 1], arc.P[2 * p + 2], arc.P[2 * p + 3], 0, 0); return { D: Uint16Array.from(D), n: D.length / 6, T: null }; };
