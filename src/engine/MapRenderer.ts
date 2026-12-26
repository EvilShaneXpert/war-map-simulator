// The map on screen, drawn by PixiJS: sea, land, borders and front lines here; names in labels.ts, armies in overlay.ts.
import 'pixi.js/unsafe-eval';
import { Buffer, BufferImageSource, BufferUsage, CanvasSource, Container, Geometry, GlProgram, RenderContainer, RenderTexture, Shader, State, UniformGroup, WebGLRenderer, type Renderer } from 'pixi.js';
import { HQ, N, Q, WQ, arc, cellProv, cities, cl, coast, cx, cy, terr } from './geo.ts';
import { C, G, MAX, ctrl, isF, isH, owner, rad, unrest } from './state.ts';
import { HUES } from './camps.ts';
import * as cam from './camera.ts';
import { calm, cam as eye, ease, lerp, scale, view } from './camera.ts';
import { FINE, FULL, LAND, LITE, TN, cellA, cellArcs, cellAt, coastArcs, fineRivers, innerArcs, landArcs, refine, riverLines, segments, stateArcs, type Segments, type Tiles } from './shapes.ts';
import { Arrows, Sprites, fly as flyFlags, prepare, rgb, warmUp, type Drawable, type RGB } from './sprites.ts';
import { busy as labelsBusy, counters, drawCities, drawNames, layout, refit, rename } from './labels.ts';
import { beat, drawEffects, drawWar, forget, lively, measure } from './overlay.ts';
import * as line from './frontline.ts';
import { outcome, stake, type Draft } from './TreatySystem.ts';
import * as blast from './VFXEngine.ts';

export type Mode = 'war' | 'political' | 'unrest' | 'terrain';
/** What the map shows. Change it through set(). */
export const opt = { mode: 'war' as Mode, names: true, units: true };
export let selected = -1; let hovered = -1, picked: Set<number> = new Set(); // country, state under the mouse, cells marked for a new nation or a transfer
/** Half-finished drawing of the player: map points, and what they will become. */
export const sketch = { kind: '' as '' | 'arrow' | 'line', pts: [] as [number, number][], ink: [200, 40, 34] as RGB };

const SEA: RGB = [11, 22, 38], HALO: RGB = [34, 66, 98], GLOOM: RGB = [16, 16, 28], TEAL: RGB = [24, 56, 68], v3 = (c: RGB) => `vec3(${c.map(x => (x / 255).toFixed(4)).join()})`;
// ================================================================ shaders
const camera = new UniformGroup({ uCam: { value: new Float32Array(3), type: 'vec3<f32>' }, uView: { value: new Float32Array(2), type: 'vec2<f32>' }, uOff: { value: 0, type: 'f32' }, uPx: { value: 1, type: 'f32' }, uZoom: { value: 1, type: 'f32' }, uWave: { value: blast.waves, type: 'vec4<f32>', size: 4 } });
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uCam; uniform vec2 uView; uniform float uOff; uniform float uPx; uniform float uZoom; uniform sampler2D uLand;
${blast.RIPPLE}vec2 at(vec2 p) { return (p + vec2(uOff, 0.) - uCam.xy) * uCam.z + ripple(p) * uPx; }
vec4 clipPos(vec2 p, float z) { return vec4(p / uView * vec2(2., -2.), z, 1.); }
vec4 paint(int i, int page) { return texelFetch(uLand, ivec2(i & 255, (i >> 8) + page), 0); }
`;
const ROWS = Math.ceil(N / 256), texels = new Uint8Array(256 * ROWS * 2 * 4), land = new BufferImageSource({ resource: texels, width: 256, height: ROWS * 2, format: 'rgba8unorm', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });
let near = RenderTexture.create({ width: 8, height: 8 }); // red: closeness to a national border or the coast, green: to a front line, alpha: edge of the selected country

/** What kind of ground lies where (hills, mountains, desert, jungle), blurred so that one fades into the next. */
const FIELD = (() => { const w = 1024, h = Math.round(w * HQ / WQ), k = w / WQ, W = new Float32Array(w * h), A = new Float32Array(w * h * 4), D = new Uint8Array(w * h * 4); for (let i = 0; i < N; i++) { const r = Math.sqrt(cellA[i]) * .8 * k + 1, x = cx[i] * k, y = cy[i] * k; for (let v = Math.max(0, Math.ceil(y - r)); v <= Math.min(h - 1, y + r); v++) for (let u = Math.max(0, Math.ceil(x - r)); u <= Math.min(w - 1, x + r); u++) { const g = 1 - ((u - x) ** 2 + (v - y) ** 2) / r ** 2; if (g <= 0) continue; W[v * w + u] += g; if (terr[i]) A[4 * (v * w + u) + terr[i] - 1] += g; } } for (let p = 0; p < D.length; p++) D[p] = 255 * A[p] / (W[p >> 2] || 1); return new BufferImageSource({ resource: D, width: w, height: h, format: 'rgba8unorm', scaleMode: 'linear', alphaMode: 'no-premultiply-alpha' }); })();
/** Made-up detail for a close look: drawn from numbers, so it stays sharp however far one zooms in. */
const NOISE = `float rnd(ivec2 p) { uvec2 q = uvec2(p) * uvec2(1597334677u, 3812015801u); uint h = (q.x ^ q.y) * 1597334677u; return float((h ^ h >> 15) & 65535u) / 65535.; }
vec3 noise(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f), d = 6. * f * (1. - f); ivec2 q = ivec2(i); float a = rnd(q), b = rnd(q + ivec2(1, 0)), c = rnd(q + ivec2(0, 1)), k = a - b - c + rnd(q + ivec2(1)); return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, d * (vec2(b - a, c - a) + k * u.yx)); }
`, RELIEF = `uniform float uDeep; uniform sampler2D uTerr;
vec3 relief(vec3 k) { vec4 t = texture(uTerr, vMap / vec2(${WQ}., ${HQ}.)); float s = uCam.z / uPx, h = 0., sum = 0., a = .7, lam = 70.; vec2 g = vec2(0.); mat2 m = mat2(1.); const mat2 R = mat2(.8, .6, -.6, .8);
  for (int i = 0; i < 10; i++) { float w = a * smoothstep(3., 9., lam * s); if (w <= 0.) break; vec3 n = noise(m * vMap / lam + float(i) * 7.3); float v = n.x * 2. - 1.; g += w * mix(1., -clamp(v * 4., -1., 1.) * 1.7, t.g) * (n.yz * m); h += w * mix(n.x, 1. - abs(v), t.g); sum += w; a *= i == 0 ? 1.3 : .78; lam *= .5; m = R * m; }
  k *= 1. + clamp(dot(g, vec2(.6, .8)) * (dot(vec4(.15, .21, .07, .06), t) + .03), -.42, .34);
  vec2 q = R * vMap; float wood = smoothstep(.5, .6, noise(q / 52. + 31.).x * .42 + noise(R * q / 19.).x * .27 + noise(R * R * q / 8.).x * .16 + noise(q / 3.1).x * .1 * smoothstep(3., 9., 3. * s) + noise(R * q / 1.2).x * .06 * smoothstep(3., 9., 1.2 * s) + .02) * (1. - t.b) * (1. - .5 * t.g); wood = max(wood, t.a * .9); k = mix(k, k * vec3(.74, .87, .7) * (1. + (noise(R * vMap / .7).x - .5) * .45 * smoothstep(3., 9., .7 * s)), wood * .6);
  float open = (1. - wood) * max(0., 1. - t.r - 2. * t.g - 2. * t.b - t.a) * smoothstep(9., 26., 2.2 * s); if (open > 0.) { float an = rnd(ivec2(vCell, 7)) * 3.14; vec2 f = mat2(cos(an), sin(an), -sin(an), cos(an)) * vMap / vec2(3.1, 2.4); float row = floor(f.y), wide = 1. + .7 * rnd(ivec2(row, vCell)); f.x = f.x / wide + row * .37; vec2 e = min(fract(f), 1. - fract(f)) * vec2(3.1 * wide, 2.4) * s; k *= 1. + open * ((rnd(ivec2(floor(f))) - .5) * .17 - .07 * (1. - smoothstep(.4, 1.5, min(e.x, e.y)))); }
  k *= 1. + t.b * .09 * sin(dot(vMap, vec2(.5, .86)) * 1.1 + noise(vMap / 14.).x * 9.) * smoothstep(4., 10., 5.7 * s); return mix(k, vec3(.95, .96, .98), t.g * smoothstep(.66, .86, h / max(sum, .01)) * .55); }
`;
/** How near the coast is, far out to sea, for the wide glow around a world at war. */
const SHORE = (() => { const w = 1024, h = Math.round(w * HQ / WQ), k = w / WQ, R = 13, D = new Uint8Array(w * h); for (let i = 0; i < N; i++) if (coast[i]) { const x = cx[i] * k, y = cy[i] * k; for (let v = Math.max(0, Math.ceil(y - R)); v <= Math.min(h - 1, y + R); v++) for (let u = Math.ceil(x - R); u <= x + R; u++) { const p = v * w + (u + w) % w, g = 255 * (1 - Math.hypot(u - x, v - y) / R); if (g > D[p]) D[p] = g; } } return new BufferImageSource({ resource: D, width: w, height: h, format: 'r8unorm', scaleMode: 'linear', alphaMode: 'no-premultiply-alpha' }); })();
/** The light over the map: uWar turns a peaceful day into the dark of a world at war, uDip is the short blackout when the last war is over. */
const detail = new UniformGroup({ uDeep: { value: 0, type: 'f32' }, uWar: { value: 0, type: 'f32' }, uDip: { value: 0, type: 'f32' }, uNow: { value: 0, type: 'f32' } });
const LIGHT = `uniform sampler2D uNear, uShore; uniform float uWar, uDip; vec4 lit(vec3 k) { vec2 v = gl_FragCoord.xy / uView - .5; return vec4(k * (1. - uWar * .55 * dot(v, v)) * (1. - uDip), 1.); }
vec4 water(vec2 p, float n) { float s = texture(uShore, vec2(fract(p.x / ${WQ}.), p.y / ${HQ}.)).r; return lit(mix(mix(${v3(SEA)}, ${v3(HALO)}, n), mix(${v3(GLOOM)}, ${v3(TEAL)}, min(1., s * s * .8 + n * .4)), uWar)); } // lighter near the shore
`;
/** Land. Occupied ground is striped in its owner's colour, borders shade inwards, and fronts glow in the colours of both sides. In the war look the front itself creeps and flashes instead. */
const fillShader = new Shader({ glProgram: GlProgram.from({ name: 'land', vertex: HEAD + `in vec4 aData; flat out int vCell; out vec2 vMap;
void main() { vCell = aData.z > 65534. ? -1 : int(aData.z); vMap = aData.xy; gl_Position = clipPos(at(vMap), 1. - aData.w / 32768.); }`, fragment: HEAD + NOISE + blast.BURN + line.PALETTE + line.CREEP + LIGHT + `flat in int vCell; in vec2 vMap; out vec4 o;
${RELIEF}void main() { vec4 n = texture(uNear, gl_FragCoord.xy / uView); if (vCell < 0) { o = water(vMap, max(n.r, uWar)); return; } vec4 c = paint(vCell, 0), b = paint(vCell, ${ROWS}); vec3 k = c.rgb; if (uWar > 0.) k = creep(k, vCell, vMap);
  if (uDeep > 0.) k = mix(k, relief(k), uDeep);
  if (c.a < .9) k = mix(k, b.rgb, .6 * smoothstep(.36, .64, abs(fract((vMap.x + vMap.y) * uCam.z / (13. * uPx)) - .5) * 2.));
  float hot = 0.; if (b.a > 0.) { float n = noise(vMap / 46. + 5.).x * .6 + noise(vMap / 17.).x * .4, f = smoothstep(.72 - .4 * b.a, .95 - .4 * b.a, n); k = mix(k, vec3(.58, .66, .1), b.a * (.16 + .5 * f)); hot = b.a * f * (.6 + .4 * sin(uGlow * 1.8 + n * 9.)) * uWar; } k = burnt(k, vMap) + vec3(.26, .42, .02) * hot; // fallout, which glows in the dark, and burnt ground
  float deep = dot(k, vec3(.3, .59, .11)), h = n.g > 0. ? cell(vCell, 2).z : -1.;
  k = mix(k, mix(vec3(deep), k, 1.35) * .5, n.r * mix(.72, .34, uWar)); k += n.a * vec3(.2, .2, .17); if (h >= 0.) k = mix(k, EDGE[int(h)], n.g * .62 * (1. - uWar)); o = lit(k); }` }), resources: { camera, detail, ground: blast.ground, uLand: land, uTerr: FIELD, uNear: near.source, uShore: SHORE, uFront: line.front } });
const seaShader = new Shader({ glProgram: GlProgram.from({ name: 'sea', vertex: HEAD + `in vec2 aPos; void main() { gl_Position = vec4(aPos, 1., 1.); }`, fragment: HEAD + LIGHT + `out vec4 o; void main() { o = water(uCam.xy + (gl_FragCoord.xy - uView * .5) * vec2(1., -1.) / uCam.z, texture(uNear, gl_FragCoord.xy / uView).r); }` }), resources: { camera, detail, uLand: land, uNear: near.source, uShore: SHORE } }), whole = new Geometry({ topology: 'triangle-list', attributes: { aPos: { buffer: new Buffer({ data: new Float32Array([-1, -1, 3, -1, -1, 3]), usage: BufferUsage.VERTEX }), format: 'float32x2' } } });

const SEG = HEAD + `in vec4 aSeg; in vec2 aMeta; uniform float uW; flat out float vLen; flat out ivec2 vSide; out vec2 vUv;
void main() { vec2 a = at(aSeg.xy), b = at(aSeg.zw), d = b - a; vLen = length(d); vec2 t = vLen > 0. ? d / vLen : vec2(1., 0.), n = vec2(-t.y, t.x); float w = uW * uPx, r = w + 1., u = (gl_VertexID & 1) == 0 ? -r : r, v = gl_VertexID < 2 ? -r : vLen + r; vUv = vec2(v, u); vSide = ivec2(aMeta); gl_Position = clipPos(a + t * v + n * u, 0.); }`,
  FRAGHEAD = HEAD + line.PALETTE + `uniform float uW; uniform vec4 uInk; flat in float vLen; flat in ivec2 vSide; in vec2 vUv; out vec4 o; float far() { return length(vec2(vUv.x - clamp(vUv.x, 0., vLen), vUv.y)); }
`;
const FRAGS = {
  line: `void main() { float a = clamp(uW * uPx + .5 - far(), 0., 1.) * uInk.a; if (a <= 0.) discard; o = vec4(uInk.rgb * a, a); }`, // one colour
  tint: `void main() { float a = clamp(uW * uPx + .5 - far(), 0., 1.) * uInk.a; if (a <= 0.) discard; o = vec4(paint(max(vSide.x, vSide.y) - 1, 0).rgb * uInk.r * a, a); }`, // the land's own colour, darker
  soft: `void main() { float f = 1. - clamp(far() / (uW * uPx), 0., 1.); o = uInk * f * f; }`, // closeness to a line, on any channel
  duel: `void main() { float d = far(), a = clamp(uW * uPx + .5 - d, 0., 1.); if (a <= 0.) discard; o = vec4(min(EDGE[vUv.y > 0. ? vSide.y : vSide.x] * 1.12 + .04, 1.) * a, a); }` // a band in the colours of both sides
};
const FLAT = new State(), SOLID = new State(), OVER = new State(), LIGHTEST = new State(); FLAT.blend = SOLID.blend = false; SOLID.depthTest = true; SOLID.depthMask = true; OVER.blend = true; LIGHTEST.blend = true; LIGHTEST.blendMode = 'max';
type Pen = keyof typeof FRAGS; interface Brush { shader: Shader; style: UniformGroup<{ uW: { value: number; type: 'f32' }; uInk: { value: Float32Array; type: 'vec4<f32>' } }> }
const brushes = Object.fromEntries((Object.keys(FRAGS) as Pen[]).map((k): [Pen, Brush] => { const style = new UniformGroup({ uW: { value: 1, type: 'f32' }, uInk: { value: new Float32Array(4), type: 'vec4<f32>' } }); return [k, { style, shader: new Shader({ glProgram: GlProgram.from({ name: k, vertex: SEG, fragment: FRAGHEAD + FRAGS[k] }), resources: { camera, style, uLand: land } }) }]; })) as Record<Pen, Brush>;

// ================================================================ geometry on the graphics card
const mesh = LAND.map(m => new Geometry({ topology: 'triangle-list', indexBuffer: new Buffer({ data: m.I, usage: BufferUsage.INDEX }), attributes: { aData: { buffer: new Buffer({ data: m.V, usage: BufferUsage.VERTEX }), format: 'uint16x4', stride: 8, offset: 0 } } }));
/** Line segments, cut into tiles where there are many. Each tile gets its own way into the shared buffer. */
class Strokes {
  n = 0; private T: Tiles | null = null; private buf: Buffer; private parts = new Map<number, Geometry>(); private exact = false;
  constructor(s?: Segments) { this.buf = new Buffer({ data: s ? s.D : new Uint16Array(6), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false }); if (s) { this.n = s.n; this.T = s.T; } }
  set(s: Segments) { this.n = s.n; if (!s.n) return; const exact = s.D instanceof Float32Array; if (exact !== this.exact) { this.exact = exact; for (const g of this.parts.values()) g.destroy(); this.parts.clear(); } this.buf.data = s.D; }
  private from(a: number) { let g = this.parts.get(a); if (!g) { const b = this.exact ? 4 : 2, t = this.exact ? 'float32' : 'uint16'; this.parts.set(a, g = new Geometry({ topology: 'triangle-strip', instanceCount: 1, attributes: { aSeg: { buffer: this.buf, format: `${t}x4`, stride: 6 * b, offset: a * 6 * b, instance: true }, aMeta: { buffer: this.buf, format: `${t}x2`, stride: 6 * b, offset: a * 6 * b + 4 * b, instance: true } } })); } return g; }
  draw(r: Renderer, pen: Pen, w: number, ink: RGB, alpha = 1, state = OVER) { if (!this.n) return; const { shader, style } = brushes[pen]; style.uniforms.uW = w / 2; style.uniforms.uInk.set([ink[0] / 255, ink[1] / 255, ink[2] / 255, alpha]); for (const o of copies()) { camera.uniforms.uOff = o; const go = (a: number, b: number) => encode(r, { geometry: this.from(a), shader, state, size: 4, instanceCount: b - a }); if (this.T) runs(this.T, o, go); else go(0, this.n); } }
}
const encode = (r: Renderer, o: { geometry: Geometry; shader: Shader; state: State; size: number; start?: number; instanceCount?: number }) => (r as WebGLRenderer).encoder.draw(o);
const copies = () => { const half = view.w / 2 / scale(), out: number[] = []; for (const o of [-WQ, 0, WQ]) if (o < eye.x + half && o + WQ > eye.x - half) out.push(o); return out; }; // the world repeats sideways
function runs(T: Tiles, o: number, draw: (a: number, b: number) => void) { const hx = view.w / 2 / scale() + 60, hy = view.h / 2 / scale() + 60, x0 = eye.x - hx - o, x1 = eye.x + hx - o, y0 = eye.y - hy, y1 = eye.y + hy; let a = -1; for (let t = 0; t <= TN; t++) { if (t < TN && T.at[t + 1] === T.at[t]) continue; const on = t < TN && T.box[4 * t] < x1 && T.box[4 * t + 2] > x0 && T.box[4 * t + 1] < y1 && T.box[4 * t + 3] > y0; if (on) { if (a < 0) a = t; } else if (a >= 0) { draw(T.at[a], T.at[t]); a = -1; } } }

const inner = new Strokes(segments(innerArcs, FULL, true)), river = new Strokes(riverLines()), fixed = { coast: [new Strokes(segments(coastArcs, FULL, true)), new Strokes(segments(coastArcs, LITE, true)), new Strokes()], state: [new Strokes(segments(stateArcs, FULL, true)), new Strokes(segments(stateArcs, LITE, true)), new Strokes()], inner: [inner, inner, new Strokes()], river: [river, river, new Strokes()] }; // in full, from afar, close up
const live = { border: new Strokes(), held: new Strokes(), front: new Strokes(), chosen: new Strokes(), pocket: new Strokes(), picked: new Strokes() };

/** From this zoom on, borders near the view are drawn as finer curves. */
const CLOSE = 5; const sliver = new Buffer({ data: new Float32Array(12), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false }), slivers = new Geometry({ topology: 'triangle-list', attributes: { aData: { buffer: sliver, format: 'float32x4', stride: 16, offset: 0 } } }); let fine = { x0: 0, y0: 0, x1: 0, y1: 0, px: 0, n: 0 };
/** Work the finer curves out again if the view has left them or come much closer. */
function closeUp() {
  const k = scale(), w = view.w / 2 / k, h = view.h / 2 / k; if (eye.x - w > fine.x0 && eye.x + w < fine.x1 && eye.y - h > fine.y0 && eye.y + h < fine.y1 && k < fine.px * 1.6 && k > fine.px / 3) return false;
  const box: [number, number, number, number] = [eye.x - w * 1.7, eye.y - h * 1.7, eye.x + w * 1.7, eye.y + h * 1.7], S = refine(box, k); fine = { x0: box[0], y0: box[1], x1: box[2], y1: box[3], px: k, n: S.length / 4 }; if (S.length) sliver.data = S;
  fixed.coast[2].set(segments(coastArcs, FINE)); fixed.state[2].set(segments(stateArcs, FINE)); fixed.inner[2].set(segments(innerArcs, FINE)); fixed.river[2].set(fineRivers(box, k)); return true;
}

// towns as seen from above: streets and blocks
const TOWN = (() => {
  const L = cities.filter(c => c.pop > 0), D = new Float32Array(L.length * 4); L.forEach((c, i) => D.set([c.x, c.y, Math.max(1.6, Math.sqrt(c.pop) * .55), c.id % 997], 4 * i));
  const geometry = new Geometry({ topology: 'triangle-strip', instanceCount: L.length, attributes: { aCity: { buffer: new Buffer({ data: D, usage: BufferUsage.VERTEX }), format: 'float32x4', stride: 16, offset: 0, instance: true } } }), style = new UniformGroup({ uAlpha: { value: 1, type: 'f32' } });
  const shader = new Shader({ glProgram: GlProgram.from({ name: 'town', vertex: HEAD + `in vec4 aCity; flat out vec2 vR; flat out vec2 vO; out vec2 vP; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vR = aCity.zw; vO = aCity.xy; vP = q * aCity.z * 1.3; gl_Position = clipPos(at(aCity.xy + vP), 0.); }`, fragment: HEAD + NOISE + blast.BURN + `uniform float uAlpha; flat in vec2 vR; flat in vec2 vO; in vec2 vP; out vec4 o;
void main() { float r = length(vP) / vR.x, s = vR.y; if (r > 1.3) discard; float n = noise(vP / (vR.x * .5) + s).x * .55 + noise(vP / (vR.x * .19) + s).x * .3 + noise(vP / (vR.x * .07) + s).x * .15, den = smoothstep(1.02, .66, r + (n - .5) * 1.1); if (den <= .01) discard;
  float px = uCam.z / uPx, size = 4.2; vec2 p = vP / size + s, c = floor(p), f = p - c, own = vec2(0.); float d1 = 9., d2 = 9.; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { ivec2 q = ivec2(c) + ivec2(i, j); vec2 v = vec2(i, j) + .15 + .7 * vec2(rnd(q), rnd(q + 91)) - f; float d = dot(v, v); if (d < d1) { d2 = d1; d1 = d; own = vec2(q); } else if (d < d2) d2 = d; }
  float way = (sqrt(d2) - sqrt(d1)) * size * px * .6, an = rnd(ivec2(own) + 17) * 1.57; vec2 g = mat2(cos(an), sin(an), -sin(an), cos(an)) * vP / vec2(1.05, .62); float row = floor(g.y); g.x += rnd(ivec2(row, own.x)) * 3.; vec2 e = min(fract(g), 1. - fract(g)) * vec2(1.05, .62) * px; float lot = rnd(ivec2(floor(g)) + ivec2(own) * 7), small = smoothstep(4., 9., .62 * px);
  vec3 k = mix(vec3(.6, .57, .54), vec3(.82, .79, .74), mix(rnd(ivec2(own) + 5), lot, small)); float road = max((1. - smoothstep(.8, 1.9, way)) * smoothstep(5., 14., size * px), (1. - smoothstep(.35, 1.3, min(e.x, e.y))) * .6 * small), ring = abs(r + (n - .5) * .12 - .5) * vR.x * px; if (vR.x > 9.) road = max(road, 1. - smoothstep(1.1, 2.4, ring)); k = mix(k, vec3(.97, .93, .83), road); float a = den * uAlpha * (.56 + .2 * road); k = burnt(k, vO + vP); o = vec4(k * a, a); }` }), resources: { camera, style, ground: blast.ground, uLand: land } });
  return { geometry, shader, style, n: L.length };
})();

// terrain as small drawings, thicker where there is more of it
const PEAK = (() => {
  const D: number[] = []; let h = 1; const next = () => (h = h * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const t = terr[i]; if (!t) continue; const n = cl(Math.round(cellA[i] / [1, 26000, 9000, 24000, 15000][t]), t === 2 ? 1 : next() < .55 ? 1 : 0, 9), r = Math.sqrt(cellA[i]) * .42; for (let j = 0; j < n; j++) { const a = next() * 6.283, d = Math.sqrt(next()) * r; D.push(cl(cx[i] + Math.cos(a) * d, 0, WQ - 1), cl(cy[i] + Math.sin(a) * d, 0, HQ - 1), 52 + next() * 34, (t - 1) * 4 + (next() * 4 | 0)); } }
  const art = document.createElement('canvas'); art.width = 512; art.height = 512; const g = art.getContext('2d')!, area = (c: string, ...P: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < P.length; i += 2) g.lineTo(P[i], P[i + 1]); g.closePath(); g.fill(); }; g.lineCap = g.lineJoin = 'round';
  for (let k = 0; k < 4; k++) { const cell = (row: number, f: () => void) => { g.save(); g.translate(k * 128 + 64, row * 128); f(); g.restore(); }, w = 1 + k % 2 * .16; // light falls from the upper left
    cell(0, () => { for (const [x, y, r] of k % 2 ? [[14, 96, 26], [-16, 100, 38]] : [[-22, 96, 26], [12, 100, 40]]) { g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(x + 6, y, r, r * .62, 0, Math.PI, 0); g.fill(); g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.ellipse(x - 2, y, r * .8, r * .5, 0, Math.PI, 0); g.fill(); g.fillStyle = 'rgba(70,74,60,.5)'; g.beginPath(); g.ellipse(x + 2, y, r * .8, r * .44, 0, Math.PI, 0); g.fill(); } }); // hills
    cell(1, () => { const top = 18 + k % 3 * 7, l = -50 * w, r = 48 * w, y = 104, rx = 5 - k * 3; area('rgba(8,10,16,.72)', 0, top, r, y, rx + 6, y, rx - 5, 74, rx + 4, 54); area('rgba(236,236,232,.62)', 0, top, rx + 4, 54, rx - 5, 74, rx + 6, y, l, y); area('rgba(255,255,255,.95)', 0, top, 12 * w, top + 22, 5, top + 19, 0, top + 29, -5, top + 20, -14 * w, top + 25); }); // mountains with snow
    cell(2, () => { for (const [x, y] of [[-20, 58 + k * 5], [18, 92 - k * 4]]) { g.fillStyle = 'rgba(60,34,6,.4)'; g.beginPath(); g.moveTo(x - 34, y); g.quadraticCurveTo(x - 4, y - 30, x + 6, y - 14); g.quadraticCurveTo(x + 16, y, x + 38, y); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,246,220,.7)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 34, y); g.quadraticCurveTo(x - 4, y - 30, x + 6, y - 14); g.stroke(); } }); // dunes
    cell(3, () => { for (const [x, y, r] of [[4, 52 + k * 2, 19], [-24, 80, 22], [24, 88 - k * 3, 20]]) { g.fillStyle = 'rgba(20,14,6,.7)'; g.fillRect(x - 2.5, y + r - 4, 5, 13); g.fillStyle = 'rgba(8,34,18,.72)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(150,205,130,.5)'; g.beginPath(); g.arc(x - r * .28, y - r * .3, r * .55, 0, 7); g.fill(); } }); } // jungle
  const buf = new Buffer({ data: Uint16Array.from(D), usage: BufferUsage.VERTEX }), geometry = new Geometry({ topology: 'triangle-strip', instanceCount: D.length / 4, attributes: { aData: { buffer: buf, format: 'uint16x4', stride: 8, offset: 0, instance: true } } });
  const style = new UniformGroup({ uAlpha: { value: 1, type: 'f32' } });
  const shader = new Shader({ glProgram: GlProgram.from({ name: 'terrain', vertex: HEAD + `in uvec4 aData; out vec2 vUv; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vUv = (q * .94 + .03 + vec2(aData.w & 3u, aData.w >> 2u)) / 4.; float s = min(float(aData.z) * uZoom, float(aData.z) * .36) * uPx; gl_Position = clipPos(at(vec2(aData.xy)) + (q - .5) * s, 0.); }`, fragment: HEAD + `uniform sampler2D uArt; uniform float uAlpha; in vec2 vUv; out vec4 o; void main() { o = texture(uArt, vUv) * uAlpha; }` }), resources: { camera, style, uLand: land, uArt: new CanvasSource({ resource: art, scaleMode: 'linear', autoGenerateMipmaps: true }) } });
  return { geometry, shader, style, n: D.length / 4 };
})();

// ================================================================ colours of the land
const mix = new Float32Array(N * 3), goal = new Float32Array(N * 3); let painting = true, first = true;
/** Country colours a little deeper than in the tables, to sit well on a dark screen. */
export function tone(hex: string): RGB { const c = rgb(hex), m = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map(v => cl((m + (v - m) * 1.22) * .8, 14, 232)) as RGB; }
const RAMP: [number, RGB][] = [[0, [38, 74, 78]], [25, [64, 98, 78]], [45, [142, 134, 70]], [62, [206, 134, 48]], [80, [198, 58, 36]], [100, [140, 16, 28]]], GROUND: RGB[] = [[104, 134, 84], [150, 142, 92], [122, 108, 98], [196, 168, 112], [56, 108, 66]], FAR: RGB = [58, 64, 74], EARTH: RGB = [62, 31, 24], CREAM: RGB = [255, 236, 190]; // neutral ground in a world at war, and what is chosen there
const heat = (v: number): RGB => { let i = 1; while (i < RAMP.length - 1 && RAMP[i][0] < v) i++; const [a, p] = RAMP[i - 1], [b, q] = RAMP[i], t = cl((v - a) / (b - a), 0, 1); return p.map((x, k) => lerp(x, q[k], t)) as RGB; };
let deal: Draft | null = null, held: ArrayLike<number> = ctrl, owns: ArrayLike<number> = owner; // who holds a cell and whom it belongs to: the facts, or the terms at a peace conference
/** Show the terms of a treaty instead of the facts, until called with null. */
export function preview(d: Draft | null) { const old = held; deal = d; [held, owns] = d ? outcome(d) : [ctrl, owner]; for (let i = 0; i < N; i++) if (old[i] !== held[i]) stale?.add(old[i]).add(held[i]); namesDue = 1; colourDirty = borderDirty = true; redraw(); }
/** The war look: as soon as somebody fights, the world goes dark and only the countries at war have colours. night: how far that has come, 0 to 1. */
let lit = false, night = 0, dip = -1e9, pace = 130, beaten = -1, waved = 0, dull: RGB[] = []; const dark = () => opt.mode === 'war' && !deal && G.wars.some(w => G.t > 0 || w.t0 >= 0);
/** What a cell looks like in the war look under a holder: dark at home, brighter where it was taken from somebody or belongs to a puppet. */
const shade = (i: number, h: number): RGB => { const q = C[h].hue, c = q < 0 ? dull[h] : HUES[q][C[h].lord < 0 && isF(owner[i], h) ? 'home' : 'taken']; return h === selected ? c.map((v, k) => lerp(v, CREAM[k], .13)) as RGB : c; };
const touch = (i: number, c: RGB, hot: boolean) => { if (picked.has(i)) c = [lerp(c[0], 255, .55), lerp(c[1], 214, .55), lerp(c[2], 90, .55)]; const up = hot ? lit ? 1.45 : 1.1 : 1; for (let k = 0; k < 3; k++) goal[3 * i + k] = Math.min(255, c[k] * up); }, pointed = () => hovered >= 0 && eye.z > .7 ? hovered : -1;
/** A wave has passed: the cell has its new colour at once. */
const dab = (i: number) => { const h = line.shown[i]; touch(i, shade(i, h), cellProv[i] * MAX + ctrl[i] === pointed()); for (let k = 0; k < 3; k++) mix[3 * i + k] = goal[3 * i + k]; line.wear(i, C[h].hue); painting = true; };
function recolour(flash: number[] | null) { // every cell takes its holder's colour; freshly taken ground lights up for a moment
  if (flash) for (const i of flash) if (i >= 0) for (let k = 0; k < 3; k++) mix[3 * i + k] = lerp(mix[3 * i + k], 255, .5);
  const plain = C.map(c => tone(c.color)), own = C.map((c, i) => { const l = deal?.lords.get(i) ?? c.lord; return l >= 0 ? plain[i].map((v, k) => lerp(v, plain[l][k], .5)) as RGB : plain[i]; }), mode = deal ? 'political' : opt.mode, // a puppet leans towards the colour of its overlord
    calmly = own.map((b, i) => i === selected ? b.map(v => Math.min(255, v * 1.12 + 10)) as RGB : b), hot = pointed(); dull = plain.map(c => c.map((v, k) => lerp(EARTH[k], v, .08)) as RGB);
  for (let i = 0, p = 256 * ROWS * 4; i < N; i++, p += 4) {
    const h = lit ? line.shown[i] : held[i]; line.wear(i, C[h].hue); touch(i, mode === 'unrest' ? heat(unrest[i]) : mode === 'terrain' ? GROUND[terr[i]] : deal && !stake(deal, i) ? FAR : lit ? shade(i, h) : calmly[h], cellProv[i] * MAX + ctrl[i] === hot);
    const o = own[owns[i]]; texels[p] = o[0]; texels[p + 1] = o[1]; texels[p + 2] = o[2]; texels[p + 3] = 255 * rad[i]; texels[4 * i + 3] = !lit && (mode === 'political' || mode === 'war') && held[i] !== owns[i] && !(deal && !stake(deal, i)) ? 0 : 255;
  } painting = true; if (lit) line.redye(shade);
}
function blend(dt: number) { let far = false; const t = first ? 1 : 1 - Math.exp(-dt / pace); for (let j = 0; j < 3 * N; j++) { const d = goal[j] - mix[j]; if (d) { mix[j] = Math.abs(d) < .6 ? goal[j] : mix[j] + d * t; if (mix[j] !== goal[j]) far = true; } } for (let i = 0; i < N; i++) { texels[4 * i] = mix[3 * i]; texels[4 * i + 1] = mix[3 * i + 1]; texels[4 * i + 2] = mix[3 * i + 2]; } land.update(); painting = far; if (!far) pace = 130; }

// ================================================================ lines that move with the war
let lod = 0; const edgeOf = (inside: (i: number) => boolean) => { const L: number[] = []; for (let a = 0; a < arc.n; a++) { const l = arc.l[a], r = arc.r[a]; if ((l > 0 && inside(l - 1)) !== (r > 0 && inside(r - 1)) && !arc.seam[a]) L.push(a); } return L; };
function reborder() {
  const a: number[] = [], b: number[] = [], f: number[] = [], P = [FULL, LITE, FINE][lod], war = G.wars.length > 0 && !deal; for (const k of landArcs) { const l = arc.l[k] - 1, r = arc.r[k] - 1; if (held[l] !== held[r]) { const foe = war && isH(ctrl[l], ctrl[r]); if (foe && !lit) f.push(k); if (!foe || !lit) a.push(k); } else if (owns[l] !== owns[r]) b.push(k); }
  live.border.set(segments(a, P)); live.held.set(segments(b, P)); live.front.set(segments(f, P, false, k => [C[ctrl[arc.l[k] - 1]].hue, C[ctrl[arc.r[k] - 1]].hue]));
  live.chosen.set(segments(selected >= 0 ? edgeOf(i => ctrl[i] === selected) : [], P)); live.picked.set(segments(picked.size ? edgeOf(i => picked.has(i)) : [], P)); ringed();
}
function ringed() { // the rim of every pocket
  const L: number[] = []; if (!deal) for (const p of G.pockets) if (p.told) { const inside = new Set(p.cells); for (const c of p.cells) for (let i = cellArcs.at[c]; i < cellArcs.at[c + 1]; i++) { const a = cellArcs.list[i] >> 1, o = (arc.l[a] - 1 === c ? arc.r[a] : arc.l[a]) - 1; if (!inside.has(o)) L.push(a); } } live.pocket.set(segments(L, [FULL, LITE, FINE][lod]));
}

// ================================================================ drawing
function aim(w: number, h: number, px: number) { const u = camera.uniforms; u.uCam.set([eye.x, eye.y, scale() * px]); u.uView.set([w, h]); u.uPx = px; u.uZoom = eye.z; }
function drawGlows(r: Renderer) { // first pass, at half size: how close each point is to the lines that shine onto the land
  const z = eye.z; aim(near.source.pixelWidth, near.source.pixelHeight, near.source.pixelWidth / view.w); fixed.coast[lod || 1].draw(r, 'soft', cl(z * 34, 12, 60), [255, 0, 0], 0, LIGHTEST); live.border.draw(r, 'soft', cl(z * 26, 9, 46), [255, 0, 0], 0, LIGHTEST); live.front.draw(r, 'soft', cl(20 + z * 30, 22, 76), [0, 255, 0], 0, LIGHTEST); live.chosen.draw(r, 'soft', cl(14 + z * 16, 16, 44), [0, 0, 0], 1, LIGHTEST);
}
function drawLand(r: Renderer) {
  const z = eye.z, l = lod, m = l === 1 ? 1 : 0; aim(canvas.width, canvas.height, view.dpr); detail.uniforms.uDeep = ease(2.6, 7, z) * (opt.mode === 'unrest' ? .4 : 1); encode(r, { geometry: whole, shader: seaShader, state: FLAT, size: 3 });
  for (const o of copies()) { camera.uniforms.uOff = o; runs(LAND[m].T, o, (a, b) => encode(r, { geometry: mesh[m], shader: fillShader, state: SOLID, size: b - a, start: a })); if (l === 2 && fine.n) encode(r, { geometry: slivers, shader: fillShader, state: FLAT, size: fine.n }); }
  if (z > 3.4) { TOWN.style.uniforms.uAlpha = ease(3.4, 6, z) * (1 - .55 * night); for (const o of copies()) { camera.uniforms.uOff = o; encode(r, { geometry: TOWN.geometry, shader: TOWN.shader, state: OVER, size: 4, instanceCount: TOWN.n }); } }
  if (z > 1.1) fixed.inner[l].draw(r, 'tint', 1, [226, 0, 0], ease(1.1, 2, z) * (1 - .5 * ease(8, 20, z)) * (1 - .5 * night)); if (z > .42) fixed.river[l].draw(r, 'line', cl(z * .9, .7, 2.2) + Math.max(0, z - 5) * .1, HALO.map((v, k) => lerp([30, 66, 112][k], [14, 32, 42][k], night)) as RGB, .85 * ease(.42, .8, z)); if (z > .3) fixed.state[l].draw(r, 'tint', cl(.7 + z * .25, .8, 1.5), [160, 0, 0], ease(.3, .75, z) * (1 - .5 * night));
  const relief = opt.mode === 'terrain' ? .9 * ease(.25, .5, z) : .38 * ease(.5, .95, z) * (1 - ease(5, 9, z)) * (1 - .88 * night); if (relief > 0) { PEAK.style.uniforms.uAlpha = relief; for (const o of copies()) { camera.uniforms.uOff = o; encode(r, { geometry: PEAK.geometry, shader: PEAK.shader, state: OVER, size: 4, instanceCount: PEAK.n }); } }
  live.held.draw(r, 'line', 1.2, [6, 8, 14], .6); live.border.draw(r, 'line', cl(1 + z * .7, 1.1, 2.6), [6, 9, 15], .95); fixed.coast[l].draw(r, 'line', cl(.8 + z * .5, .9, 2), [5, 10, 20], .95);
  live.chosen.draw(r, 'line', 2.2, [255, 250, 232]); live.picked.draw(r, 'line', 2.6, [255, 214, 90]); const w = cl(z, .5, 1.3); live.front.draw(r, 'line', 7.4 * w, [6, 8, 13]); live.front.draw(r, 'duel', 5 * w, [0, 0, 0]); live.front.draw(r, 'line', 1.5 * w, [255, 246, 222]); live.pocket.draw(r, 'line', 5, [30, 18, 2], .75); live.pocket.draw(r, 'line', 2.8, [255, 197, 58]);
}
const names = new Sprites(), towns = new Sprites(), war = new Sprites(), arrows = new Arrows(), top = new Sprites(); const show = (r: Renderer, d: Drawable, flat = false) => { if (d.count) encode(r, flat ? { ...d, size: d.count } : { ...d, size: 4, instanceCount: d.count }); };
const glows = new Container(), stage = new Container(); glows.addChild(new RenderContainer({ render: drawGlows })); stage.addChild(new RenderContainer({ render: drawLand }), new RenderContainer({ render: r => { show(r, names.ready()); show(r, arrows.ready(), true); show(r, towns.ready()); show(r, war.ready()); show(r, top.ready()); if (first) blast.warm(r as WebGLRenderer); if (blast.burning()) blast.draw(r as WebGLRenderer, performance.now()); } }));

export const canvas = document.createElement('canvas'), renderer = new WebGLRenderer();
/** Put the map into an element of the page. */
export async function mount(host: HTMLElement) {
  canvas.tabIndex = 0; canvas.setAttribute('aria-label', 'World map'); await renderer.init({ canvas, width: 8, height: 8, antialias: true, backgroundColor: SEA[0] << 16 | SEA[1] << 8 | SEA[2], preference: 'webgl', powerPreference: 'high-performance', clearBeforeRender: true } as Parameters<typeof renderer.init>[0]); host.append(canvas);
  const fitView = () => { const b = host.getBoundingClientRect(); cam.resize(b.width, b.height); renderer.resize(view.w, view.h, view.dpr); const old = near; near = RenderTexture.create({ width: Math.max(4, Math.round(canvas.width / 2)), height: Math.max(4, Math.round(canvas.height / 2)), scaleMode: 'linear' }); fillShader.resources.uNear = seaShader.resources.uNear = near.source; old.destroy(true); redraw(); }; new ResizeObserver(fitView).observe(host); fitView();
  warmUp(); document.fonts?.load('700 44px "Archivo"', 'AZ').then(f => { if (f.length) document.fonts.load('900 44px "Archivo"', 'AZ').then(() => { warmUp(); refit(); stale = null; namesDue = 1; redraw(); }); }, () => {});
}

// ================================================================ frame by frame
let last = 0, dirty = true, seen = -1, borderDirty = true, colourDirty = true, namesDue = 0, stale: Set<number> | null = null, laid = { x: 0, y: 0, z: 0, t: -1e9 }, layoutDue = true, warTick = -1, heatDay = -1; const was = new Int16Array(N).fill(-1);
export const redraw = () => { dirty = layoutDue = true; };
export function set(o: Partial<typeof opt>) { Object.assign(opt, o); colourDirty = true; redraw(); }
export function select(c: number) { if (c === selected) return; selected = c; colourDirty = borderDirty = true; redraw(); }
/** Light up the state under the mouse. */
export function hover(cell: number) { const p = cell < 0 ? -1 : cellProv[cell] * MAX + ctrl[cell]; if (p === hovered) return; hovered = p; if (eye.z > .7) colourDirty = true; }
export function mark(cells: Iterable<number>) { picked = new Set(cells); colourDirty = borderDirty = true; dirty = true; }
export const pick = (sx: number, sy: number) => cellAt(...cam.toMap(sx, sy));
/** A new world: forget how the old one was named and held. Its colours glide over. */
export function reset() { blast.clear(); forget(); stale = null; was.fill(-1); namesDue = 1; warTick = -1; redraw(); }
/** Milliseconds spent on the last frames, averaged. */
export let cost = 0; const EPOCH = performance.now() / 1000;
export function frame(t: number) {
  const dt = Math.min(100, t - last || 16), t0 = performance.now(); last = t; cam.step(t, dt); const changed = G.changed, now = t0 / 1000 - EPOCH; if (dark() !== lit) { lit = !lit; pace = 300; if (!lit && !G.wars.length && !calm.matches) dip = t; line.still(); colourDirty = borderDirty = true; }
  if (lit && !calm.matches && !changed.includes(-1)) { if (changed.length) line.fall(changed, now, shade, dab); if (beat.n !== beaten && t - waved > 235) { beaten = beat.n; waved = t; line.wave(now, shade); } } else if (changed.length) line.still(); line.settle(now, dab);
  const u = detail.uniforms, glow = calm.matches ? +lit : cl(night + (lit ? dt : -dt) / 900, 0, 1); if (glow !== night) dirty = true; night = glow; u.uWar = ease(0, 1, night); u.uDip = t - dip < 700 ? .92 * Math.sin(Math.PI * cl((t - dip) / 700, 0, 1)) ** 2 : 0; u.uNow = now; if (u.uDip) dirty = true;
  if (changed.length || G.dirty) {
    const all = changed.includes(-1) || changed.length > 4000; if (!all) for (const i of changed) if (was[i] !== ctrl[i]) stale?.add(was[i]).add(ctrl[i]); if (all) stale = null; for (let i = 0; i < N; i++) was[i] = ctrl[i]; recolour(all || first || lit ? null : changed); G.changed = []; if (changed.length) { borderDirty = true; namesDue ||= t + (first ? 0 : 450); } if (G.dirty) { flyFlags(C); G.dirty = false; borderDirty = true; } colourDirty = false; dirty = layoutDue = true;
  } else if (colourDirty || opt.mode === 'unrest' && heatDay !== G.day || G.nukes.length && Math.abs(G.day - heatDay) > 5) { heatDay = G.day; recolour(null); colourDirty = false; dirty = true; }
  const level = eye.z < .55 ? 1 : eye.z > CLOSE ? 2 : 0; if (level !== lod) { lod = level; borderDirty = true; } if (lod === 2 && closeUp()) borderDirty = true;
  if (borderDirty) { reborder(); measure(); borderDirty = false; dirty = true; } else if (G.wars.length && warTick !== G.day) { warTick = G.day; ringed(); measure(); }
  if (namesDue && t >= namesDue) { rename(stale, first, held); stale = new Set(); namesDue = 0; dirty = true; }
  if (painting) { blend(dt); dirty = true; } const moved = seen !== cam.stamp; seen = cam.stamp; const run = !deal && (G.wars.length > 0 || lively()) || blast.burning();
  if (!(dirty || moved || run || sketch.pts.length || labelsBusy())) return; const off = Math.abs(Math.log(eye.z / (laid.z || 1e-9))) > .05 || Math.hypot(eye.x - laid.x, eye.y - laid.y) * scale() > 50;
  if (layoutDue && t - laid.t > 90 || off && t - laid.t > 130 || moved === false && off) { layout(selected); laid = { x: eye.x, y: eye.y, z: eye.z, t }; layoutDue = false; }
  blast.step(performance.now()); names.clear(); towns.clear(); if (opt.names) drawNames(names, opt.mode === 'terrain', dt, night); drawCities(towns, dt, selected, opt.names, night); war.clear(); arrows.clear(); top.clear(); if (deal) counters.length = 0; else { drawWar({ arrows, war, top }, dt, opt.units, sketch, night); drawEffects(top, t); blast.trails(top, performance.now()); }
  prepare(view.w, view.h, view.dpr); renderer.render({ container: glows, target: near, clear: true, clearColor: [0, 0, 0, 0] }); renderer.render({ container: stage }); dirty = first = false; cost = lerp(cost, performance.now() - t0, .1);
}
export { Q };
