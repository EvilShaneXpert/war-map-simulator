// The front in the war look. It creeps through the cells in jagged waves: fresh ground lights up in the bright colour of whoever takes it, then settles.
import { BufferImageSource } from 'pixi.js';
import { N, arc, cx, cy, nbs } from './geo.ts';
import { C, G, at, ctrl, isH } from './state.ts';
import { FULL, cellArcs } from './shapes.ts';
import { HUES } from './camps.ts';
import type { RGB } from './sprites.ts';

const ROWS = Math.ceil(N / 256), LINE = 0, STEP = 1024 * ROWS, INK = 2 * STEP, D = new Float32Array(3 * STEP), list = (key: 'flash' | 'edge') => `vec3[${HUES.length}](${HUES.map(h => `vec3(${h[key].map(v => (v / 255).toFixed(3)).join()})`).join()})`;
/** For every cell: the line an attack comes from; the share taken now and before, since when, and how deep the cell is from that line; the colour it will have, and the war colours of attacker and holder. */
export const front = new BufferImageSource({ resource: D, width: 256, height: 3 * ROWS, format: 'rgba32float', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });
export const PALETTE = `const vec3 EDGE[${HUES.length}] = ${list('edge')}; const vec3 FLASH[${HUES.length}] = ${list('flash')};
`, CREEP = `uniform sampler2D uFront; uniform float uNow; vec4 cell(int i, int page) { return texelFetch(uFront, ivec2(i & 255, (i >> 8) + page * ${ROWS}), 0); }
vec3 creep(vec3 k, int i, vec2 p) { vec4 b = cell(i, 1); float hi = max(b.x, b.y), lo = min(b.x, b.y); if (hi <= 0.) return k; vec4 a = cell(i, 0), c = cell(i, 2); vec2 d = a.zw - a.xy, v = p - a.xy; float t = dot(v, d) / max(dot(d, d), 1.), n = noise(p / 58.).x * .5 + noise(p / 21. + 9.).x * .3 + noise(p / 8. + 3.).x * .2;
  float f = clamp(length(v - d * clamp(t, 0., 1.)) / b.w * .58 + n * .3 + min(1., (2. * t - 1.) * (2. * t - 1.)) * .12, 0., 1.), w = fwidth(f) * .75 + 1e-4, age = uNow - b.z - .05 * f; int ink = int(c.x); vec3 to = vec3(ink & 255, ink >> 8 & 255, ink >> 16) / 255.; bool won = b.x > b.y;
  vec3 fresh = mix(mix(won ? k : to, FLASH[int(won ? c.y : c.z) & 7], smoothstep(0., .05, age)), won ? to : k, smoothstep(.11, .25, age)); return mix(mix(k, fresh, hi >= 1. ? 1. : smoothstep(-w, w, hi - f)), to, lo > 0. ? smoothstep(-w, w, lo - f) : 0.); }
`;
type Shade = (cell: number, holder: number) => RGB;
/** Who holds each cell as far as the map shows it. Ground that has just fallen changes its colour once the wave has passed. */
export const shown = new Int16Array(N);
const busy = new Set<number>(), due = new Map<number, number>(), to = new Int16Array(N), from = new Int32Array(N).fill(-1), entries = new Map<number, number[]>(); let changed = false;

/** Where an attack from cell j enters cell i: both ends of their border, and how far the cell reaches from there. Without a border it spreads from the nearest shore, without j from the middle. */
function entry(i: number, j: number) {
  const key = i * N + j; let e = entries.get(key); if (e) return e; const { P, start } = FULL; let x0: number = cx[i], y0: number = cy[i], x1 = x0, y1 = y0, best = -1, far = 1; const each = (f: (x: number, y: number) => void) => { for (let q = cellArcs.at[i]; q < cellArcs.at[i + 1]; q++) { const a = cellArcs.list[q] >> 1; for (let p = start[a]; p < start[a + 1]; p++) f(P[2 * p], P[2 * p + 1]); } };
  if (j >= 0) { for (let q = cellArcs.at[i]; q < cellArcs.at[i + 1]; q++) { const a = cellArcs.list[q] >> 1; if (arc.l[a] - 1 !== j && arc.r[a] - 1 !== j) continue; const s = 2 * start[a], z = 2 * start[a + 1] - 2, l = Math.hypot(P[z] - P[s], P[z + 1] - P[s + 1]); if (l > best) { best = l; x0 = P[s]; y0 = P[s + 1]; x1 = P[z]; y1 = P[z + 1]; } } if (best < 0) { let d = Infinity; each((x, y) => { const l = Math.hypot(x - cx[j], y - cy[j]); if (l < d) { d = l; x0 = x1 = x; y0 = y1 = y; } }); } }
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1; each((x, y) => { const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2)); far = Math.max(far, Math.hypot(x - x0 - dx * t, y - y0 - dy * t)); }); entries.set(key, e = [x0, y0, x1, y1, far]); return e;
}
function dye(i: number, c: number, shade: Shade) { const [r, g, b] = shade(i, c); D[INK + 4 * i] = Math.round(r) + 256 * Math.round(g) + 65536 * Math.round(b); D[INK + 4 * i + 1] = Math.max(0, C[c].hue); to[i] = c; }
function come(i: number, j: number, c: number, shade: Shade) { const e = entry(i, j); D.set(e.slice(0, 4), LINE + 4 * i); D[STEP + 4 * i] = D[STEP + 4 * i + 1] = 0; D[STEP + 4 * i + 3] = e[4]; from[i] = j; dye(i, c, shade); }
function reach(i: number, p: number, t: number) { const k = STEP + 4 * i; changed = true; D[k + 1] = D[k]; if (Math.abs(D[k] - p) > .012) { D[k] = p; D[k + 2] = t; busy.add(i); } else if (D[k] < .02) { D[k] = D[k + 1] = 0; busy.delete(i); from[i] = -1; } }
const same = (a: number, b: number) => C[a].hue === C[b].hue, clear = (i: number) => { D[STEP + 4 * i] = D[STEP + 4 * i + 1] = 0; from[i] = -1; busy.delete(i); due.delete(i); changed = true; };

/** The next wave along every front: marching columns, battles that surge back and forth, and raids by the stronger side in between. t in seconds. */
export function wave(t: number, shade: Shade) {
  const want = new Map<number, [p: number, from: number, by: number]>(), has = (i: number) => D[STEP + 4 * i], ask = (i: number, p: number, j: number, c: number) => { const w = want.get(i); if (!w || p > w[0]) want.set(i, [p, j, c]); };
  for (const u of G.units) if (u.tgt >= 0 && !u.sea && isH(u.c, ctrl[u.tgt])) ask(u.tgt, at[u.tgt].length ? u.prog * .7 + .1 + .24 * Math.random() : .14 + .82 * u.prog, u.cell, u.c);
  for (const i of G.front) { if (want.has(i)) continue; const p = has(i); if (p && Math.random() < .55) { want.set(i, [p, -1, to[i]]); continue; } let j = -1, best = 0; for (const q of nbs[i]) if (isH(ctrl[i], ctrl[q]) && at[q].length && from[q] !== i) { const m = at[q].length * (.4 + Math.random()); if (m > best) { best = m; j = q; } } if (j >= 0 && best > at[i].length * Math.random() * 1.4 && Math.random() < (p ? .75 : .5)) ask(i, .12 + .3 * Math.random(), j, ctrl[j]); }
  for (const i of [...busy]) if (!want.has(i) && !due.has(i)) reach(i, 0, t); for (const [i, [p, j, c]] of want) { if (due.has(i)) continue; if (!has(i) || !same(to[i], c)) come(i, j, c, shade); reach(i, p, t + .03 * Math.random()); }
}
/** Ground has changed hands. What touches the winner's land goes first and the rest follows in layers, so that a collapse rolls across the whole country. */
export function fall(cells: number[], t: number, shade: Shade, paint: (cell: number) => void) {
  const left = new Set<number>(); for (const i of cells) { if (due.has(i)) { shown[i] = to[i]; clear(i); paint(i); } if (shown[i] === ctrl[i]) continue; if (C[ctrl[i]].hue < 0) { shown[i] = ctrl[i]; clear(i); } else left.add(i); } if (!left.size) return;
  const rings: [number, number][][] = []; let ring = [...left].map((i): [number, number] => [i, nbs[i].find(j => !left.has(j) && same(ctrl[j], ctrl[i])) ?? -1]).filter(q => q[1] >= 0); while (ring.length) { rings.push(ring); for (const [i] of ring) left.delete(i); const next = new Map<number, number>(); for (const [i] of ring) for (const j of nbs[i]) if (left.has(j) && same(ctrl[i], ctrl[j])) next.set(j, i); ring = [...next]; }
  if (left.size) (rings[0] ||= []).push(...[...left].map((i): [number, number] => [i, -1])); const pause = Math.min(.045, 1.6 / rings.length);
  rings.forEach((ring, n) => { for (const [i, j] of ring) { const c = ctrl[i]; if (busy.has(i) && same(to[i], c)) dye(i, c, shade); else come(i, j, c, shade); const at = t + n * pause; reach(i, 1, at); due.set(i, at + .3); } });
}
/** Finish what the waves have passed, and send the changes to the graphics card. paint: give a cell the colour of its new holder. */
export function settle(t: number, paint: (cell: number) => void) { for (const [i, when] of due) if (t >= when) { shown[i] = to[i]; clear(i); paint(i); } if (changed) { front.update(); changed = false; } }
/** The war colour of a cell's holder, which its fronts and its flashes use. */
export const wear = (i: number, h: number) => { if (D[INK + 4 * i + 2] !== h) { D[INK + 4 * i + 2] = h; changed = true; } };
/** Colours or sides are different now: ground that is being taken has to know. */
export const redye = (shade: Shade) => { for (const i of busy) { dye(i, to[i], shade); changed = true; } };
/** No waves: the map shows the facts. */
export function still() { for (const i of [...busy]) clear(i); due.clear(); shown.set(ctrl); }
