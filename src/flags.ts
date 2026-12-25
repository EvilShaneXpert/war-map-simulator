// Draws flags: today's from a picture sheet, historical and home-made ones from short recipes, uploaded ones as they are.
import { M } from './geo.ts';
declare global { var FLAGS: string }

const sheet = new Image(), pictures = new Map<string, HTMLImageElement>(), slot = new Map(M.codes.map((c, i) => [c, i])), COLS = 16, SW = 160, SH = 120;
/** Resolves once today's flags can be drawn. */
export const flagsReady = () => { sheet.src = globalThis.FLAGS; return sheet.decode(); };
/** Called when an uploaded picture has arrived and flags should be drawn again. */
export const onPicture: (() => void)[] = [];

type Pen = CanvasRenderingContext2D;
/** Layers are joined by ";". Positions are fractions of the flag, sizes fractions of its height. */
const LAYER: Record<string, (g: Pen, w: number, h: number, a: string[], n: number[]) => void> = {
  f: (g, w, h) => g.fillRect(0, 0, w, h), // f:colour
  h: (g, w, h, a) => stripes(a, (from, to) => g.fillRect(0, from * h, w, (to - from) * h + .6), g), v: (g, w, h, a) => stripes(a, (from, to) => g.fillRect(from * w, 0, (to - from) * w + .6, h), g), // h:colour*weight,... stripes, v: upright ones
  t: (g, w, h, _, n) => shape(g, [[0, 0], [(n[1] || .4) * w, h / 2], [0, h]]), // t:colour,depth triangle at the pole
  r: (g, w, h, _, n) => g.fillRect(n[1] * w, n[2] * h, n[3] * w, n[4] * h), o: (g, w, h, _, n) => disc(g, n[1] * w, n[2] * h, n[3] * h), // r:colour,x,y,w,h and o:colour,x,y,r
  s: (g, w, h, _, n) => star(g, n[1] * w, n[2] * h, n[3] * h, n[4] || 5, (n[4] || 5) > 6 ? .5 : .4), z: (g, w, h, _, n) => star(g, n[1] * w, n[2] * h, n[3] * h, n[4] || 16, .62), // s:colour,x,y,r,points and z: a sun with rays
  c: (g, w, h, _, n) => { const x = n[1] * w, y = n[2] * h, r = n[3] * h; g.beginPath(); g.arc(x, y, r, .55, 2 * Math.PI - .55); g.arc(x + r * .32, y, r * .78, 2 * Math.PI - .8, .8, true); g.fill(); }, // c:colour,x,y,r crescent
  x: (g, w, h, a, n) => { g.strokeStyle = a[0]; g.lineWidth = n[1] * h; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); }, // x:colour,width saltire
  k: (g, w, h, _, n) => { const t = n[1] * h, x = (n[2] || .5) * w; g.fillRect(x - t / 2, 0, t, h); g.fillRect(0, (h - t) / 2, w, t); }, // k:colour,width,x upright cross
  p: (g, w, h, _, n) => { const x = n[1] * w, y = n[2] * h, s = n[3] * h; for (let q = 0; q < 4; q++) { const c = [1, 0, -1, 0][q], d = [0, 1, 0, -1][q], p = (u: number, v: number): [number, number] => [x + (u * c - v * d) * s, y + (u * d + v * c) * s]; shape(g, [p(0, -.1), p(.95, -.52), p(.95, .52), p(0, .1)]); } }, // p:colour,x,y,size Iron Cross
  d: (g, w, h, a) => shape(g, a.slice(1).map(p => { const [x, y] = p.split(' ').map(Number); return [x * w, y * h]; })), // d:colour,x y,x y,... polygon
  g: (g, w, h, a) => { g.fillStyle = a[1]; g.font = `${+a[4] * h}px "Segoe UI Symbol","Noto Sans Symbols2","Apple Symbols",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a[0] + '\ufe0e', +a[2] * w, +a[3] * h); }, // g:symbol,colour,x,y,size
  i: (g, w, h, a, n) => paint(g, a[0], n[1] * w, n[2] * h, n[3] * w, n[4] * h) // i:CODE,x,y,w,h another flag inside
};
function stripes(a: string[], band: (from: number, to: number) => void, g: Pen) { const parts = a.map(s => { const [c, n] = s.split('*'); return [c, +(n || 1)] as const; }), all = parts.reduce((s, p) => s + p[1], 0); let at = 0; for (const [c, n] of parts) { g.fillStyle = c; band(at / all, (at + n) / all); at += n; } }
function shape(g: Pen, P: number[][]) { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }
function disc(g: Pen, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
export function star(g: Pen, x: number, y: number, r: number, points = 5, inner = .4) { shape(g, Array.from({ length: points * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / points, q = i & 1 ? r * inner : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; })); }

export function paint(g: Pen, flag: string, x: number, y: number, w: number, h: number) {
  const k = slot.get(flag); if (k !== undefined) { g.drawImage(sheet, k % COLS * SW, (k / COLS | 0) * SH, SW, SH, x, y, w, h); return; }
  if (flag.startsWith('data:')) { let p = pictures.get(flag); if (!p) { pictures.set(flag, p = new Image()); p.onload = () => onPicture.forEach(f => f()); p.src = flag; } if (p.complete && p.naturalWidth) g.drawImage(p, x, y, w, h); else { g.fillStyle = '#888'; g.fillRect(x, y, w, h); } return; }
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); for (const layer of flag.split(';')) { const f = LAYER[layer[0]], a = layer.slice(2).split(','); if (!f) continue; g.fillStyle = a[0]; f(g, w, h, a, a.map(Number)); } g.restore();
}
const urls = new Map<string, string>(), pad = document.createElement('canvas'); pad.width = 128; pad.height = 96;
/** A flag as a picture for the interface. */
export function flagUrl(flag: string) { if (flag.startsWith('data:')) return flag; let u = urls.get(flag); if (!u) { const g = pad.getContext('2d')!; g.clearRect(0, 0, 128, 96); paint(g, flag, 0, 0, 128, 96); urls.set(flag, u = pad.toDataURL()); } return u; }
