// Where we look: position, zoom, smooth flights. Positions are map units, zoom is screen pixels per map pixel.
import { HQ, M, Q, WQ, cl, cx, cy, dxw, project } from './geo.ts';

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const cam = { x: project(16, 0)[0], y: project(0, 38)[1], z: .2 }, view = { w: 1, h: 1, dpr: 1 };
/** Screen pixels per map unit. */
export const scale = () => cam.z / Q;
/** Counts every change, so others can tell whether the view moved. */
export let stamp = 0; const ZMAX = 60, zmin = () => Math.max(view.w / M.W, view.h / M.H);
type Edges = [top: number, right: number, bottom: number, left: number];
let flight: { x: number; y: number; z: number; dx: number; dy: number; to: number; t: number; ms: number; hop: number } | null = null, zoom: { sx: number; sy: number; x: number; y: number; to: number } | null = null, slide = { x: 0, y: 0 };

function settle() { cam.z = cl(cam.z, zmin(), ZMAX); cam.x = (cam.x % WQ + WQ) % WQ; const h = view.h / 2 / scale(); cam.y = cl(cam.y, h, HQ - h); stamp++; }
export function resize(w: number, h: number) { view.w = Math.max(1, w); view.h = Math.max(1, h); view.dpr = Math.min(devicePixelRatio || 1, w * h > 2.6e6 ? 1.25 : 2); settle(); }
export const toMap = (sx: number, sy: number): [number, number] => [((cam.x + (sx - view.w / 2) / scale()) % WQ + WQ) % WQ, cam.y + (sy - view.h / 2) / scale()];
export const toScreen = (x: number, y: number): [number, number] => [dxw(x - cam.x) * scale() + view.w / 2, (y - cam.y) * scale() + view.h / 2];
/** A chain of map points as screen points, kept in one piece where it crosses the edge of the map. */
export function unroll(P: [number, number][]) { const k = scale(), out = [toScreen(P[0][0], P[0][1])]; for (let i = 1; i < P.length; i++) out.push([out[i - 1][0] + dxw(P[i][0] - P[i - 1][0]) * k, out[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]); return out; }
export const visible = (P: [number, number][], m = 200) => P.some(p => p[0] > -m && p[0] < view.w + m && p[1] > -m && p[1] < view.h + m);

export function pan(dx: number, dy: number) { flight = zoom = null; cam.x -= dx / scale(); cam.y -= dy / scale(); slide = { x: 0, y: 0 }; settle(); }
/** Let go of the map while it is moving: pixels per millisecond. */
export function release(vx: number, vy: number) { slide = calm.matches || Math.hypot(vx, vy) < .25 ? { x: 0, y: 0 } : { x: cl(vx, -4, 4), y: cl(vy, -4, 4) }; }
/** Zoom by a factor around a screen point, softly or at once. */
export function zoomAt(sx: number, sy: number, f: number, now = false) { flight = null; slide = { x: 0, y: 0 }; const to = cl((zoom ? zoom.to : cam.z) * f, zmin(), ZMAX), [x, y] = toMap(sx, sy); zoom = { sx, sy, x, y, to }; if (now || calm.matches) step(0, 1e9); }
/** Fly to a place. Edges is how much of each side the menus cover. */
export function fly(x: number, y: number, z: number, ms = 1100, [top, right, bottom, left]: Edges = [0, 0, 0, 0]) {
  zoom = null; slide = { x: 0, y: 0 }; z = cl(z, zmin(), ZMAX); x += (right - left) / 2 * Q / z; y += (bottom - top) / 2 * Q / z; if (calm.matches || ms <= 0) { cam.x = x; cam.y = y; cam.z = z; flight = null; settle(); return; }
  flight = { x: cam.x, y: cam.y, z: cam.z, dx: dxw(x - cam.x), dy: y - cam.y, to: z, t: performance.now(), ms, hop: Math.min(.55, Math.hypot(dxw(x - cam.x), y - cam.y) * scale() / 5200) };
}
export function flyToCells(cells: number[], { pad = .8, ms, max = 3.2, edges = [0, 0, 0, 0] }: { pad?: number; ms?: number; max?: number; edges?: Edges } = {}) {
  if (!cells.length) return; const o = cells[0]; let x0 = 0, x1 = 0, y0 = 1e9, y1 = -1e9; for (const i of cells) { const d = dxw(cx[i] - cx[o]); x0 = Math.min(x0, d); x1 = Math.max(x1, d); y0 = Math.min(y0, cy[i]); y1 = Math.max(y1, cy[i]); }
  const [t, r, b, l] = edges, z = Math.min((view.w - l - r) * pad / Math.max(400, x1 - x0), (view.h - t - b) * pad / Math.max(400, y1 - y0)) * Q; fly(cx[o] + (x0 + x1) / 2, (y0 + y1) / 2, Math.min(max, z), ms, edges);
}
/** Move on by one frame. */
export function step(t: number, dt: number) {
  if (flight) { const f = flight, e = ease(0, 1, (t - f.t) / f.ms); cam.x = f.x + f.dx * e; cam.y = f.y + f.dy * e; cam.z = f.z * (f.to / f.z) ** e * (1 - f.hop * Math.sin(Math.PI * e)); if (e >= 1) { cam.z = f.to; flight = null; } settle(); }
  if (zoom) { const q = zoom, r = 1 - Math.exp(-dt / 75), z = cam.z * (q.to / cam.z) ** r; cam.z = Math.abs(q.to / z - 1) < .002 ? q.to : z; cam.x = q.x - (q.sx - view.w / 2) / scale(); cam.y = q.y - (q.sy - view.h / 2) / scale(); settle(); if (cam.z === q.to) zoom = null; }
  if (slide.x || slide.y) { const k = Math.exp(-dt / 190); cam.x -= slide.x * dt / scale(); cam.y -= slide.y * dt / scale(); slide.x *= k; slide.y *= k; if (Math.hypot(slide.x, slide.y) < .02) slide = { x: 0, y: 0 }; settle(); }
}
