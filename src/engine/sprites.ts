// Everything that lies on top of the land: letters, symbols, flags, boxes and arrows. They are collected in lists and drawn in one go per list.
import { Buffer, BufferImageSource, BufferUsage, CanvasSource, Geometry, GlProgram, Shader, State, UniformGroup } from 'pixi.js';
import { MAX } from './state.ts';
import { onPicture, paint } from './flags.ts';
import { CRAFT, type Craft } from './craft.ts';

export type RGB = [number, number, number];
const seenHex = new Map<string, RGB>();
export const rgb = (hex: string): RGB => { let c = seenHex.get(hex); if (!c) { const h = hex.length === 4 ? '#' + [...hex.slice(1)].map(x => x + x).join('') : hex; seenHex.set(hex, c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) || 0) as RGB); } return c; };
/** A colour with opacity, packed for the graphics card. */
export const ink = (c: RGB | string, a = 1) => { const [r, g, b] = typeof c === 'string' ? rgb(c) : c; return (Math.max(0, Math.min(255, a * 255)) << 24 | b << 16 | g << 8 | r) >>> 0; };
export const CLEAR = 0;

// ================================================================ letters and symbols as distance fields: sharp at any size, with room for an outline
const AT = 2048, sdf = new Uint8Array(AT * AT);
const glyphs = new BufferImageSource({ resource: sdf, width: AT, height: AT, format: 'r8unorm', scaleMode: 'linear', alphaMode: 'no-premultiply-alpha' });
interface Glyph { u: number; v: number; w: number; h: number; ox: number; oy: number; adv: number; r: number; em: number }
/** Two sets of letters: large ones for names written across the map, and ones with a wide rim for labels. */
const SETS = { map: { em: 96, r: 8, font: '700 96px "Archivo","Arial",sans-serif' }, label: { em: 44, r: 14, font: '700 44px "Archivo","Arial",sans-serif' }, bold: { em: 44, r: 14, font: '900 44px "Archivo","Arial",sans-serif' } }; export type Face = keyof typeof SETS;
const book = new Map<string, Glyph>(), page = document.createElement('canvas'); page.width = page.height = 192; const pen = page.getContext('2d', { willReadFrequently: true })!;
let penX = 1, penY = 1, row = 0, fresh = false;

const FAR = 1e20, col = new Float64Array(192), gv = new Int32Array(193), gz = new Float64Array(194);
function pass(d: Float64Array, at: number, step: number, n: number) { // squared distances along one line (Felzenszwalb and Huttenlocher)
  gv[0] = 0; gz[0] = -FAR; gz[1] = FAR; for (let q = 0; q < n; q++) col[q] = d[at + q * step];
  for (let q = 1, k = 0; q < n; q++) { let s; do { const r = gv[k]; s = (col[q] - col[r] + q * q - r * r) / (q - r) / 2; } while (s <= gz[k] && --k > -1); k++; gv[k] = q; gz[k] = s; gz[k + 1] = FAR; }
  for (let q = 0, k = 0; q < n; q++) { while (gz[k + 1] < q) k++; const r = gv[k]; d[at + q * step] = col[r] + (q - r) * (q - r); }
}
function store(key: string, w: number, h: number, r: number, rest: Omit<Glyph, 'u' | 'v' | 'w' | 'h' | 'r'>) {
  const px = pen.getImageData(0, 0, w, h).data, n = w * h, out = new Float64Array(n), inn = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = px[4 * i + 3] / 255; out[i] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, .5 - a) ** 2; inn[i] = a >= 1 ? FAR : a <= 0 ? 0 : Math.max(0, a - .5) ** 2; }
  for (const d of [out, inn]) { for (let x = 0; x < w; x++) pass(d, x, w, h); for (let y = 0; y < h; y++) pass(d, y * w, 1, w); }
  if (penX + w + 1 > AT) { penX = 1; penY += row + 1; row = 0; } if (penY + h + 1 > AT) { book.clear(); penX = penY = 1; row = 0; sdf.fill(0); } // full: start over, what is on screen comes back at once
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; sdf[(penY + y) * AT + penX + x] = Math.max(0, Math.min(255, 255 * (.5 - (Math.sqrt(out[i]) - Math.sqrt(inn[i])) / (2 * r)))); }
  const g: Glyph = { u: penX, v: penY, w, h, r, ...rest }; penX += w + 1; row = Math.max(row, h); book.set(key, g); fresh = true; return g;
}
function glyph(ch: string, face: Face) {
  const key = face + ch, old = book.get(key); if (old) return old; const { em, r, font } = SETS[face]; pen.font = font; pen.textBaseline = 'alphabetic'; pen.textAlign = 'left'; const m = pen.measureText(ch), l = Math.ceil(m.actualBoundingBoxLeft), up = Math.ceil(m.actualBoundingBoxAscent), w = Math.max(1, Math.ceil(m.actualBoundingBoxRight) + l), h = Math.max(1, Math.ceil(m.actualBoundingBoxDescent) + up);
  pen.clearRect(0, 0, 192, 192); pen.fillStyle = '#000'; pen.fillText(ch, l + r, up + r); return store(key, Math.min(192, w + 2 * r), Math.min(192, h + 2 * r), r, { ox: -l - r, oy: -up - r, adv: m.width, em });
}
/** Symbols are drawn in a box from -50 to 50. */
const poly = (...P: number[]) => { pen.beginPath(); for (let i = 0; i < P.length; i += 2) i ? pen.lineTo(P[i], P[i + 1]) : pen.moveTo(P[i], P[i + 1]); pen.closePath(); pen.fill(); }, line = (w: number, ...P: number[]) => { pen.lineWidth = w; pen.lineCap = pen.lineJoin = 'round'; pen.beginPath(); for (let i = 0; i < P.length; i += 2) i ? pen.lineTo(P[i], P[i + 1]) : pen.moveTo(P[i], P[i + 1]); pen.stroke(); }, dot = (x: number, y: number, r: number) => { pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fill(); };
const frame = () => line(7, -46, -32, 46, -32, 46, 32, -46, 32, -46, -32); // map symbols for troops, as armies draw them
const cross = () => { frame(); line(6, -44, -30, 44, 30); line(6, -44, 30, 44, -30); }, oval = (w: number, h: number) => { pen.lineWidth = 6; pen.beginPath(); pen.ellipse(0, 0, w, h, 0, 0, 7); pen.stroke(); };
const ICONS = {
  star: () => poly(...Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i & 1 ? 20 : 50; return [Math.cos(a) * r, Math.sin(a) * r + 3]; }).flat()),
  swords: () => { line(9, -34, -34, 30, 30); line(9, 34, -34, -30, 30); line(9, 8, 36, 36, 8); line(9, -8, 36, -36, 8); },
  ship: () => { poly(-48, 6, 48, 6, 34, 30, -36, 30); poly(-24, 6, -24, -12, 14, -12, 14, 6); poly(-14, -12, -14, -32, -2, -32, -2, -12); line(5, 14, -2, 36, -8); },
  flame: () => { pen.beginPath(); pen.moveTo(4, -50); pen.bezierCurveTo(12, -26, 38, -14, 34, 16); pen.bezierCurveTo(32, 38, 16, 48, 0, 48); pen.bezierCurveTo(-18, 48, -34, 36, -34, 14); pen.bezierCurveTo(-34, -4, -22, -10, -20, -26); pen.bezierCurveTo(-10, -20, -6, -12, -6, -4); pen.bezierCurveTo(4, -14, 8, -32, 4, -50); pen.fill(); },
  fist: () => { pen.beginPath(); pen.roundRect(-26, -34, 52, 44, 12); pen.fill(); pen.fillRect(-15, 6, 32, 40); pen.globalCompositeOperation = 'destination-out'; for (const x of [-13, 0, 13]) line(4, x, -34, x, -12); line(4, -26, -8, 6, -8); pen.globalCompositeOperation = 'source-over'; },
  peak: () => { line(7, -46, 34, -8, -34, 14, 6); line(7, 0, 34, 24, -8, 46, 34); poly(-8, -34, 14, 6, 4, 34, -4, 8, -14, -4); },
  hill: () => { pen.lineWidth = 7; pen.lineCap = 'round'; pen.beginPath(); pen.arc(-14, 26, 28, Math.PI, 0); pen.stroke(); pen.beginPath(); pen.arc(24, 26, 20, Math.PI * 1.25, 0); pen.stroke(); },
  palm: () => { line(8, 2, 44, -2, -6); for (const [x, y] of [[-40, -10], [-30, -32], [0, -44], [30, -32], [38, -8]]) line(8, -2, -8, x * .6, y * .9 - 4, x, y); },
  dune: () => { pen.lineWidth = 7; pen.lineCap = 'round'; for (const [x, y] of [[-20, 4], [20, 26]]) { pen.beginPath(); pen.moveTo(x - 26, y); pen.quadraticCurveTo(x, y - 24, x + 26, y); pen.stroke(); } dot(26, -18, 4); dot(-4, -26, 4); },
  anchor: () => { pen.lineWidth = 9; pen.lineCap = 'round'; pen.beginPath(); pen.arc(0, -34, 9, 0, 7); pen.stroke(); line(9, 0, -24, 0, 42); line(9, -18, -10, 18, -10); pen.beginPath(); pen.arc(0, 6, 36, .25, Math.PI - .25); pen.stroke(); },
  up: () => { poly(0, -40, 34, 4, 14, 4, 14, 40, -14, 40, -14, 4, -34, 4); },
  dot: () => dot(0, 0, 40),
  trefoil: () => { dot(0, 0, 9); for (const a of [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6]) { pen.beginPath(); pen.arc(0, 0, 46, a - .52, a + .52); pen.arc(0, 0, 15, a + .52, a - .52, true); pen.closePath(); pen.fill(); } },
  infantry: cross,
  armour: () => { frame(); oval(27, 15); },
  artillery: () => { frame(); dot(0, 0, 12); },
  mechanised: () => { cross(); oval(30, 17); }
}; export type Icon = keyof typeof ICONS;
function cast(key: string, em: number, r: number, draw: () => void) { const old = book.get(key); if (old) return old; const w = em + 2 * r; pen.clearRect(0, 0, 192, 192); pen.save(); pen.translate(w / 2, w / 2); pen.scale(em / 100, em / 100); pen.fillStyle = pen.strokeStyle = '#000'; draw(); pen.restore(); return store(key, w, w, r, { ox: 0, oy: 0, adv: 0, em }); }
const symbol = (name: Icon) => cast('@' + name, 80, 14, ICONS[name]), /** Aircraft and ships are kept finer than symbols: one sheet for the body, one for what lies on top. */ model = (name: Craft, top: boolean) => cast((top ? '^' : '#') + name, 140, 22, () => { for (const p of CRAFT[name][top ? 'parts' : 'body']) poly(...p); });
/** Width of a line of text at size 1. */
export const wide = (text: string, face: Face = 'label') => { let w = 0; for (const ch of text) { const g = glyph(ch, face); w += g.adv / g.em; } return w; };
export const letter = (ch: string, face: Face) => { const g = glyph(ch, face); return g.adv / g.em; };
/** Draw the usual letters ahead of time, or again once the web font has arrived. */
export function warmUp() { book.clear(); penX = penY = 1; row = 0; sdf.fill(0); for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ -') glyph(ch, 'map'); for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,\'-') glyph(ch, 'label'); for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ,') glyph(ch, 'bold'); for (const k in ICONS) symbol(k as Icon); for (const k in CRAFT) for (const top of [false, true]) model(k as Craft, top); }

// ================================================================ flags of all countries on one sheet
const FC = 16, FW = 64, FH = 48, flagPage = document.createElement('canvas'); flagPage.width = FC * FW; flagPage.height = Math.ceil(MAX / FC) * FH; const flagPen = flagPage.getContext('2d')!, flown: string[] = [];
const flagSheet = new CanvasSource({ resource: flagPage, scaleMode: 'linear', autoGenerateMipmaps: true }); let flagsDirty = true; onPicture.push(() => { flown.length = 0; flagsDirty = true; });
/** Take over changed flags. */
export function fly(C: { flag: string }[]) { C.forEach((c, i) => { if (flown[i] === c.flag) return; flown[i] = c.flag; flagPen.clearRect(i % FC * FW, (i / FC | 0) * FH, FW, FH); paint(flagPen, c.flag, i % FC * FW, (i / FC | 0) * FH, FW, FH); flagsDirty = true; }); }

// ================================================================ the list of things to draw: 56 bytes each
const size = new UniformGroup({ uSize: { value: new Float32Array(2), type: 'vec2<f32>' }, uDpr: { value: 1, type: 'f32' } });
const VERT = `#version 300 es
precision highp float; in vec2 aPos; in vec2 aHalf; in vec2 aDir; in vec4 aUv; in vec4 aFill; in vec4 aLine; in vec4 aMisc; uniform vec2 uSize; out vec2 vUv; out vec2 vP; flat out vec2 vHalf; flat out vec4 vFill; flat out vec4 vLine; flat out vec4 vMisc;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), p = (q * 2. - 1.) * aHalf; vUv = mix(aUv.xy, aUv.zw, q); vP = p; vHalf = aHalf; vFill = aFill; vLine = aLine; vMisc = aMisc;
  gl_Position = vec4((aPos + vec2(p.x * aDir.x - p.y * aDir.y, p.x * aDir.y + p.y * aDir.x)) / uSize * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; uniform sampler2D uGlyphs; uniform sampler2D uFlags; uniform float uDpr; in vec2 vUv; in vec2 vP; flat in vec2 vHalf; flat in vec4 vFill; flat in vec4 vLine; flat in vec4 vMisc; out vec4 o;
float boxed(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r; }
void main() { float kind = vMisc.x; vec4 f = vec4(vFill.rgb, 1.) * vFill.a, l = vec4(vLine.rgb, 1.) * vLine.a;
  if (kind < .5) { float d = (texture(uGlyphs, vUv).r - .5) * vMisc.y * uDpr, a = clamp(d + .5, 0., 1.), rim = vMisc.z * uDpr, b = vMisc.w > 0. ? smoothstep(-rim, 0., d) : clamp(d + rim + .5, 0., 1.); o = f * a + l * b * (1. - f.a * a); }
  else if (kind < 1.5) { float d = -boxed(vP, vHalf - .5, vMisc.y) * uDpr; vec4 t = texture(uFlags, vUv); o = t * clamp(d + .5, 0., 1.) * vFill.a; if (vMisc.z > 0.) o = mix(o, l, clamp(vMisc.z * uDpr - d + .5, 0., 1.) * clamp(d + .5, 0., 1.)); }
  else if (kind < 2.5) { float d = -boxed(vP, vHalf - 1., vMisc.y) * uDpr, a = clamp(d + .5, 0., 1.), e = vMisc.z > 0. ? clamp(vMisc.z * uDpr - d + .5, 0., 1.) : 0.; o = mix(f, l, e) * a; }
  else if (kind < 3.5) { float t = clamp(1. - length(vP / vHalf), 0., 1.); o = f * pow(t, vMisc.y); }
  else { float d = abs(length(vP) - vHalf.x + vMisc.z + 1.) * uDpr; o = f * clamp(vMisc.z * uDpr - d + .5, 0., 1.); }
  if (o.a <= .002) discard; }`;
const program = GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'sprites' }), shader = new Shader({ glProgram: program, resources: { size, uGlyphs: glyphs, uFlags: flagSheet } }), over = new State(); over.blend = true;
const STRIDE = 56;
/** What the renderer needs to draw a list. */
export interface Drawable { geometry: Geometry; shader: Shader; state: State; count: number }
export class Sprites {
  n = 0; private cap = 2048; private f = new Float32Array(this.cap * 14); private u = new Uint32Array(this.f.buffer); private h = new Uint16Array(this.f.buffer); private sent = -1;
  private buf = new Buffer({ data: this.f, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST }); private g = this.shape();
  private shape() { const a = (format: string, offset: number) => ({ buffer: this.buf, format: format as 'float32x2', stride: STRIDE, offset, instance: true }); return new Geometry({ topology: 'triangle-strip', attributes: { aPos: a('float32x2', 0), aHalf: a('float32x2', 8), aDir: a('float32x2', 16), aUv: a('unorm16x4', 24), aFill: a('unorm8x4', 32), aLine: a('unorm8x4', 36), aMisc: a('float32x4', 40) } }); }
  clear() { this.n = 0; this.sent = -1; }
  /** The list as it stands goes to the graphics card if it changed. */
  ready(): Drawable { if (this.sent !== this.n) { this.sent = this.n; if (this.buf.data !== this.f) this.buf.data = this.f; this.buf.update(Math.max(4, this.n * STRIDE)); } return { geometry: this.g, shader, state: over, count: this.n }; }
  private put(x: number, y: number, hw: number, hh: number, co: number, si: number, u0: number, v0: number, u1: number, v1: number, fill: number, line: number, kind: number, a: number, b: number, c: number) {
    if (this.n === this.cap) { this.cap *= 2; const f = new Float32Array(this.cap * 14); f.set(this.f); this.f = f; this.u = new Uint32Array(f.buffer); this.h = new Uint16Array(f.buffer); }
    const o = this.n++ * 14, { f, u, h } = this; f[o] = x; f[o + 1] = y; f[o + 2] = hw; f[o + 3] = hh; f[o + 4] = co; f[o + 5] = si; h[2 * o + 12] = u0; h[2 * o + 13] = v0; h[2 * o + 14] = u1; h[2 * o + 15] = v1; u[o + 8] = fill; u[o + 9] = line; f[o + 10] = kind; f[o + 11] = a; f[o + 12] = b; f[o + 13] = c;
  }
  private stamp(g: Glyph, x: number, y: number, k: number, co: number, si: number, fill: number, line: number, rim: number, soft: number, flat = 1) { const T = 65535 / AT; this.put(x, y, g.w * k / 2, g.h * k / 2 * flat, co, si, g.u * T, g.v * T, (g.u + g.w) * T, (g.v + g.h) * T, fill, line, 0, 2 * g.r * k, Math.min(rim, g.r * k * .92), soft); }
  /** One letter; x, y is the middle of its baseline. */
  char(ch: string, face: Face, x: number, y: number, em: number, co: number, si: number, fill: number, line = CLEAR, rim = 0, soft = 0) { if (ch === ' ') return; const g = glyph(ch, face), k = em / g.em, dx = (g.ox + g.w / 2 - g.adv / 2) * k, dy = (g.oy + g.h / 2) * k; this.stamp(g, x + dx * co - dy * si, y + dx * si + dy * co, k, co, si, fill, line, rim, soft); }
  /** A line of text. y is its middle; align -1 starts at x, 0 centres on it, 1 ends there. Returns the width. */
  text(t: string, x: number, y: number, em: number, fill: number, { face = 'label' as Face, align = 0, line = CLEAR, rim = 0, soft = 0, angle = 0, gap = 0 } = {}) {
    const w = wide(t, face) * em + gap * (t.length - 1), co = Math.cos(angle), si = Math.sin(angle), u = align < 0 ? 0 : align ? -w : -w / 2, v = em * .355;
    for (const back of rim ? [true, false] : [false]) { let p = u; for (const ch of t) { const a = letter(ch, face) * em, m = p + a / 2; this.char(ch, face, x + m * co - v * si, y + m * si + v * co, em, co, si, back ? CLEAR : fill, back ? line : CLEAR, back ? rim : 0, back ? soft : 0); p += a + gap; } } return w; // all outlines first, so none covers the letter before it
  }
  icon(name: Icon, x: number, y: number, em: number, fill: number, { line = CLEAR, rim = 0, soft = 0, angle = 0 } = {}) { this.stamp(symbol(name), x, y, em / 80, Math.cos(angle), Math.sin(angle), fill, line, rim, soft); }
  /** An aircraft or ship. top: colour of the details, flat: how much of its width is seen while it banks. */
  craft(name: Craft, x: number, y: number, em: number, angle: number, fill: number, top = CLEAR, { line = CLEAR, rim = 0, flat = 1 } = {}) { const co = Math.cos(angle), si = Math.sin(angle), k = em / 140; this.stamp(model(name, false), x, y, k, co, si, fill, line, rim, 0, flat); if (top) this.stamp(model(name, true), x, y, k, co, si, top, CLEAR, 0, 0, flat); }
  flag(c: number, x: number, y: number, w: number, h: number, { round = 1, line = CLEAR, rim = 0, alpha = 1 } = {}) { const U = 65535 / flagPage.width, V = 65535 / flagPage.height, u = c % FC * FW, v = (c / FC | 0) * FH; this.put(x, y, w / 2, h / 2, 1, 0, (u + 1) * U, (v + 1) * V, (u + FW - 1) * U, (v + FH - 1) * V, ink('#fff', alpha), line, 1, round, rim, 0); }
  box(x: number, y: number, w: number, h: number, round: number, fill: number, line = CLEAR, rim = 0, angle = 0) { this.put(x, y, w / 2 + 1, h / 2 + 1, Math.cos(angle), Math.sin(angle), 0, 0, 0, 0, fill, line, 2, round, rim, 0); }
  glow(x: number, y: number, r: number, fill: number, power = 2) { this.put(x, y, r, r, 1, 0, 0, 0, 0, 0, fill, CLEAR, 3, power, 0, 0); }
  ring(x: number, y: number, r: number, w: number, fill: number) { this.put(x, y, r + w + 1, r + w + 1, 1, 0, 0, 0, 0, 0, fill, CLEAR, 4, 0, w, 0); }
  /** A line through screen points, solid or dashed. */
  path(P: [number, number][], w: number, fill: number, dash = 0, gap = 0) {
    let left = dash, on = true; for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], l = Math.hypot(x1 - x0, y1 - y0); if (l < .01) continue; const a = Math.atan2(y1 - y0, x1 - x0), ux = (x1 - x0) / l, uy = (y1 - y0) / l; if (!dash) { this.box((x0 + x1) / 2, (y0 + y1) / 2, l + w, w, w / 2, fill, CLEAR, 0, a); continue; } for (let d = 0; d < l;) { const s = Math.min(left, l - d); if (on) this.box(x0 + ux * (d + s / 2), y0 + uy * (d + s / 2), s + w * .5, w, w / 2, fill, CLEAR, 0, a); d += s; left -= s; if (left <= 0) { on = !on; left = on ? dash : gap; } } }
  }
}

// ================================================================ arrows: a tapering ribbon with a head, clean edges and an outline
const ARROW = { vertex: `#version 300 es
precision highp float; in vec2 aPos; in vec4 aDist; in vec4 aFill; in vec4 aLine; uniform vec2 uSize; out vec4 vDist; out vec4 vFill; flat out vec4 vLine;
void main() { vDist = aDist; vFill = aFill; vLine = aLine; gl_Position = vec4(aPos / uSize * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`, fragment: `#version 300 es
precision highp float; uniform float uDpr; in vec4 vDist; in vec4 vFill; flat in vec4 vLine; out vec4 o;
void main() { float d = min(min(vDist.x, vDist.y), vDist.z) * uDpr, e = clamp(vDist.w * uDpr - d + .5, 0., 1.); o = mix(vec4(vFill.rgb, 1.) * vFill.a, vec4(vLine.rgb, 1.) * vLine.a * vFill.a, e) * clamp(d, 0., 1.); if (o.a <= .002) discard; }`, name: 'arrows' };
const arrowShader = new Shader({ glProgram: GlProgram.from(ARROW), resources: { size } });
export class Arrows {
  n = 0; private cap = 6144; private f = new Float32Array(this.cap * 8); private u = new Uint32Array(this.f.buffer); private sent = -1; private buf = new Buffer({ data: this.f, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  private g = new Geometry({ topology: 'triangle-list', attributes: { aPos: { buffer: this.buf, format: 'float32x2', stride: 32, offset: 0 }, aDist: { buffer: this.buf, format: 'float32x4', stride: 32, offset: 8 }, aFill: { buffer: this.buf, format: 'unorm8x4', stride: 32, offset: 24 }, aLine: { buffer: this.buf, format: 'unorm8x4', stride: 32, offset: 28 } } });
  clear() { this.n = 0; this.sent = -1; }
  ready(): Drawable { if (this.sent !== this.n) { this.sent = this.n; if (this.buf.data !== this.f) this.buf.data = this.f; this.buf.update(Math.max(4, this.n * 32)); } return { geometry: this.g, shader: arrowShader, state: over, count: this.n }; }
  private corner(p: number[], a: number, b: number, c: number, w: number, fill: number, line: number) { if (this.n === this.cap) { this.cap *= 2; const f = new Float32Array(this.cap * 8); f.set(this.f); this.f = f; this.u = new Uint32Array(f.buffer); } const o = this.n++ * 8, { f, u } = this; f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = a; f[o + 3] = b; f[o + 4] = c; f[o + 5] = w; u[o + 6] = fill; u[o + 7] = line; }
  /** Through screen points. Returns the middle of the shaft and its direction for a caption, or null when it is too short to see. */
  add(pts: [number, number][], half: number, c: RGB, { grow = 1, line = CLEAR, rim = 1, see = 1 } = {}) {
    if (pts.length < 2) return null; const S: [number, number][] = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], d = pts[i + 2] || c, n = Math.max(2, Math.min(48, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 9))); for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, s = (q: 0 | 1) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3); S.push([s(0), s(1)]); } } S.push(pts[pts.length - 1]);
    const D = [0]; for (let i = 1; i < S.length; i++) D.push(D[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1])); const full = D[D.length - 1] * grow; if (full < 14) return null; half = Math.min(half, full * .16); const neck = full - half * 2.5;
    const pt = (d: number): [number, number] => { let i = 1, e = D.length - 1; while (i < e) { const m = i + e >> 1; if (D[m] < d) i = m + 1; else e = m; } const t = (d - D[i - 1]) / (D[i] - D[i - 1] || 1); return [S[i - 1][0] + (S[i][0] - S[i - 1][0]) * t, S[i - 1][1] + (S[i][1] - S[i - 1][1]) * t]; }, tone = (t: number) => ink([0, 1, 2].map(k => Math.min(255, c[k] * (1 + .3 * t))) as RGB, see * (t < .35 ? t / .35 * .74 : .74 + (t - .35) / .65 * .24));
    const n = pt(neck), tip = pt(full), l = Math.hypot(tip[0] - n[0], tip[1] - n[1]) || 1, dx = (tip[0] - n[0]) / l, dy = (tip[1] - n[1]) / l, hw = half * 2.15, top = tone(1);
    const L = [n[0] - dy * hw, n[1] + dx * hw], R = [n[0] + dy * hw, n[1] - dx * hw]; this.corner(L, l * 2 * hw / Math.hypot(l, hw), 0, 0, rim, top, line); this.corner(R, 0, l * 2 * hw / Math.hypot(l, hw), 0, rim, top, line); this.corner(tip, 0, 0, l, rim, top, line);
    const steps = Math.max(3, Math.min(180, Math.round(neck / 9))); let was: { a: number[]; b: number[]; w: number; f: number } | null = null; for (let i = 0; i <= steps; i++) { const d = i === steps ? neck + rim + 1 : neck * i / steps, p = pt(d), q = pt(Math.min(full, d + 4)), m = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ex = (q[0] - p[0]) / m, ey = (q[1] - p[1]) / m, w = half * (.3 + .7 * (i / steps) ** .7), now = { a: [p[0] - ey * w, p[1] + ex * w], b: [p[0] + ey * w, p[1] - ex * w], w, f: tone(d / full) };
      if (was) { const k = was; this.corner(k.a, 0, 2 * k.w, 99, rim, k.f, line); this.corner(k.b, 2 * k.w, 0, 99, rim, k.f, line); this.corner(now.a, 0, 2 * w, 99, rim, now.f, line); this.corner(now.a, 0, 2 * w, 99, rim, now.f, line); this.corner(k.b, 2 * k.w, 0, 99, rim, k.f, line); this.corner(now.b, 2 * w, 0, 99, rim, now.f, line); } was = now; }
    const mid = pt(full * .56), e = pt(full * .56 + 6); let angle = Math.atan2(e[1] - mid[1], e[0] - mid[0]); if (Math.abs(angle) > Math.PI / 2) angle += Math.PI; return { x: mid[0], y: mid[1], angle, full, half };
  }
}
/** Once per frame, before drawing: the size of the view, and any new letters or flags. */
export function prepare(w: number, h: number, dpr: number) { size.uniforms.uSize[0] = w; size.uniforms.uSize[1] = h; size.uniforms.uDpr = dpr; if (fresh) { glyphs.update(); fresh = false; } if (flagsDirty) { flagSheet.update(); flagsDirty = false; } }
