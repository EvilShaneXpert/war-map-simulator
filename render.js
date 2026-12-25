// render.js: the map on screen. WebGL2 draws land, water and borders; a 2D canvas on top draws names and everything that moves.
(() => {
'use strict';
const { N, NC, Q, WQ, HQ, cx, cy, terr, arc, nbs, cities, cityOf, capCell, cellProv, startOwner, dxw } = Sim, M = globalThis.MAP, PXR = WQ / (2 * Math.PI);
const cl = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const project = (lon, lat) => [((lon - M.lon0 + 720) % 360) / 360 * WQ, (M.yt - Math.asinh(Math.tan(lat * Math.PI / 180))) * PXR];
const SEA = [12, 33, 74], HALO = [30, 66, 122], GREY = [163, 164, 168];
const RGB = COUNTRIES.map(c => [1, 3, 5].map(i => parseInt(c.color.slice(i, i + 2), 16))), css = (c, m = 1, a = 1) => `rgba(${c.map(v => cl(Math.round(v * m), 0, 255)).join()},${a})`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ================================================================ shapes: cells as triangles, borders as line segments
const FULL = { P: arc.P, start: arc.start };
const LITE = (() => { // Douglas-Peucker at 1.6 map pixels, for the world view
  const { P, start, n } = arc, out = new Uint16Array(P.length), st = new Uint32Array(n + 1), keep = new Uint8Array(P.length / 2), todo = []; let o = 0;
  for (let a = 0; a < n; a++) {
    const s = start[a], e = start[a + 1] - 1; keep[s] = keep[e] = 1; todo.push(s, e);
    while (todo.length) { const j = todo.pop(), i = todo.pop(); if (j - i < 2) continue; const x0 = P[2 * i], y0 = P[2 * i + 1], dx = P[2 * j] - x0, dy = P[2 * j + 1] - y0, l = dx * dx + dy * dy; let m = -1, md = 64; for (let p = i + 1; p < j; p++) { const x = P[2 * p] - x0, y = P[2 * p + 1] - y0, t = l ? cl((x * dx + y * dy) / l, 0, 1) : 0, d = (x - t * dx) ** 2 + (y - t * dy) ** 2; if (d > md) { md = d; m = p; } } if (m > 0) { keep[m] = 1; todo.push(i, m, m, j); } }
    st[a] = o; for (let p = s; p <= e; p++) if (keep[p]) { out[2 * o] = P[2 * p]; out[2 * o + 1] = P[2 * p + 1]; o++; }
  }
  st[n] = o; return { P: out.slice(0, 2 * o), start: st };
})();

const TX = 32, TY = 20, TN = TX * TY, tileOf = (x, y) => cl(y / HQ * TY | 0, 0, TY - 1) * TX + cl(x / WQ * TX | 0, 0, TX - 1);
const cellArcs = (() => { const at = new Uint32Array(N + 2); for (let a = 0; a < arc.n; a++) { if (arc.l[a]) at[arc.l[a] + 1]++; if (arc.r[a]) at[arc.r[a] + 1]++; } for (let i = 1; i < N + 2; i++) at[i] += at[i - 1]; const list = new Uint32Array(at[N + 1]), fill = at.slice(); for (let a = 0; a < arc.n; a++) { if (arc.l[a]) list[fill[arc.l[a]]++] = a * 2; if (arc.r[a]) list[fill[arc.r[a]]++] = a * 2 + 1; } return { at: at.subarray(1), list }; })(); // arc * 2, +1 when walked backwards

const ring = (() => { // walk each cell's borders into closed rings; a hole becomes a patch of water with whatever lies inside drawn on top
  const { P, start } = arc, end = (f, tail) => { const a = f >> 1, p = 2 * ((f & 1) !== tail ? start[a + 1] - 1 : start[a]); return P[p] * 65536 + P[p + 1]; }, all = [];
  for (let c = 0; c < N; c++) {
    const list = cellArcs.list.subarray(cellArcs.at[c], cellArcs.at[c + 1]), m = list.length, used = new Uint8Array(m);
    for (let i = 0; i < m; i++) {
      if (used[i]) continue; const refs = [], first = end(list[i], 0); let j = i; while (j >= 0) { used[j] = 1; refs.push(list[j]); const t = end(list[j], 1); if (t === first) break; j = -1; for (let k = 0; k < m; k++) if (!used[k] && end(list[k], 0) === t) { j = k; break; } }
      let A = 0, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const f of refs) { const a = f >> 1, s = start[a], e = start[a + 1] - 1, g = f & 1 ? -1 : 1; for (let p = s; p < e; p++) { const x = P[2 * p], y = P[2 * p + 1]; A += g * (x * P[2 * p + 3] - P[2 * p + 2] * y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      all.push({ c, refs, A: A / 2, box: [x0, y0, x1, y1], tile: tileOf((x0 + x1) / 2, (y0 + y1) / 2) });
    }
  }
  all.slice().sort((a, b) => Math.abs(b.A) - Math.abs(a.A)).forEach((r, i) => { r.rank = i; }); return all.sort((a, b) => a.tile - b.tile);
})();
const cellA = new Float32Array(N); for (const r of ring) cellA[r.c] -= r.A; for (let i = 0; i < N; i++) cellA[i] = Math.max(40, cellA[i]);

function clip(V, b, n, sg, I, t) { // ear clipping; returns the new end of the index list
  if (n < 3) return t; const nx = clip.nx, pv = clip.pv; for (let i = 0; i < n; i++) { nx[i] = i + 1; pv[i] = i - 1; } nx[n - 1] = 0; pv[0] = n - 1; const X = i => V[4 * (b + i)], Y = i => V[4 * (b + i) + 1];
  let i = 0, left = n, miss = 0;
  while (left > 2) {
    const a = pv[i], c = nx[i], ax = X(a), ay = Y(a), bx = X(i), by = Y(i), dx = X(c), dy = Y(c), area = sg * ((bx - ax) * (dy - ay) - (dx - ax) * (by - ay)); let ear = area <= 0;
    if (area < 0 && miss <= left) { const lx = Math.min(ax, bx, dx), hx = Math.max(ax, bx, dx), ly = Math.min(ay, by, dy), hy = Math.max(ay, by, dy); for (let p = nx[c]; p !== a; p = nx[p]) { const x = X(p), y = Y(p); if (x < lx || x > hx || y < ly || y > hy || x === ax && y === ay || x === bx && y === by || x === dx && y === dy) continue; if (sg * ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) <= 0 && sg * ((dx - bx) * (y - by) - (x - bx) * (dy - by)) <= 0 && sg * ((ax - dx) * (y - dy) - (x - dx) * (ay - dy)) <= 0) { ear = false; break; } } }
    if (ear || miss > left) { if (area) { I[t++] = b + a; I[t++] = b + i; I[t++] = b + c; } nx[a] = c; pv[c] = a; left--; miss = 0; i = nx[c]; } else { i = c; miss++; }
  }
  return t;
}
function tiles(tile, box, size) { // index ranges and bounds per map tile, for skipping what is off screen
  const at = new Uint32Array(TN + 1), b = new Float32Array(4 * TN).fill(1e9); for (let t = 0; t < TN; t++) b[4 * t + 2] = b[4 * t + 3] = -1e9;
  tile.forEach((t, i) => { at[t + 1] += size[i]; const q = box[i]; b[4 * t] = Math.min(b[4 * t], q[0]); b[4 * t + 1] = Math.min(b[4 * t + 1], q[1]); b[4 * t + 2] = Math.max(b[4 * t + 2], q[2]); b[4 * t + 3] = Math.max(b[4 * t + 3], q[3]); }); for (let t = 0; t < TN; t++) at[t + 1] += at[t]; return { at, box: b };
}
function mesh({ P, start }) {
  let cap = 0, big = 0; for (const r of ring) { let n = 0; for (const f of r.refs) n += start[(f >> 1) + 1] - start[f >> 1] - 1; cap += n; big = Math.max(big, n); } clip.nx = new Int32Array(big); clip.pv = new Int32Array(big);
  const V = new Uint16Array(cap * 4), I = new Uint32Array(cap * 3), off = new Uint32Array(ring.length + 1), size = []; let v = 0, t = 0;
  ring.forEach((r, k) => {
    const b = off[k] = v, t0 = t, hole = r.A > 0; for (const f of r.refs) { const a = f >> 1, back = f & 1, s = start[a], e = start[a + 1] - 1; for (let p = back ? e : s, n = e - s; n > 0; n--, p += back ? -1 : 1) { V[4 * v] = P[2 * p]; V[4 * v + 1] = P[2 * p + 1]; V[4 * v + 2] = hole ? 65535 : r.c; V[4 * v + 3] = r.rank; v++; } }
    t = clip(V, b, v - b, hole ? -1 : 1, I, t); size.push(t - t0);
  });
  off[ring.length] = v; return { V, I: I.subarray(0, t), off, T: tiles(ring.map(r => r.tile), ring.map(r => r.box), size) };
}
const MESH = [mesh(FULL), mesh(LITE)];

const BIN = 640, BW = Math.ceil(WQ / BIN), bins = Array.from({ length: BW * Math.ceil(HQ / BIN) }, () => []); ring.forEach((r, k) => { for (let y = r.box[1] / BIN | 0; y <= (r.box[3] / BIN | 0); y++) for (let x = r.box[0] / BIN | 0; x <= Math.min(BW - 1, r.box[2] / BIN | 0); x++) bins[y * BW + x]?.push(k); });
function cellAt(x, y) { // which cell is under a map point, -1 for water
  x = (x % WQ + WQ) % WQ; if (y < 0 || y >= HQ) return -1; let best = -1, rank = -1; const { V, off } = MESH[0];
  for (const k of bins[(y / BIN | 0) * BW + (x / BIN | 0)]) { const r = ring[k], b = r.box; if (r.rank <= rank || x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; let on = false; for (let i = off[k], e = off[k + 1], j = e - 1; i < e; j = i++) { const yi = V[4 * i + 1], yj = V[4 * j + 1]; if (yi > y !== yj > y && x < (V[4 * j] - V[4 * i]) * (y - yi) / (yj - yi) + V[4 * i]) on = !on; } if (on) { rank = r.rank; best = r.A > 0 ? -1 : r.c; } } return best;
}

const landArcs = [], coastArcs = [], provArcs = [], innerArcs = []; for (let a = 0; a < arc.n; a++) { const l = arc.l[a], r = arc.r[a]; if (!l || !r) { if (!arc.seam[a]) coastArcs.push(a); continue; } landArcs.push(a); (cellProv[l - 1] !== cellProv[r - 1] ? provArcs : innerArcs).push(a); }
const arcBox = a => { const { P, start } = arc; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (let p = start[a]; p < start[a + 1]; p++) { x0 = Math.min(x0, P[2 * p]); x1 = Math.max(x1, P[2 * p]); y0 = Math.min(y0, P[2 * p + 1]); y1 = Math.max(y1, P[2 * p + 1]); } return [x0, y0, x1, y1]; };
function segments(list, { P, start }, sorted) { // six numbers per segment: both ends, the cell it takes its tint from, spare
  let T = null; if (sorted) { const b = new Map(list.map(a => [a, arcBox(a)])), t = new Map(list.map(a => { const q = b.get(a); return [a, tileOf((q[0] + q[2]) / 2, (q[1] + q[3]) / 2)]; })); list = list.slice().sort((p, q) => t.get(p) - t.get(q)); T = tiles(list.map(a => t.get(a)), list.map(a => b.get(a)), list.map(a => start[a + 1] - start[a] - 1)); }
  let n = 0; for (const a of list) n += start[a + 1] - start[a] - 1; const D = new Uint16Array(n * 6); let o = 0;
  for (const a of list) { const c = (arc.l[a] || arc.r[a]) - 1; for (let p = start[a], e = start[a + 1] - 1; p < e; p++) { D[o++] = P[2 * p]; D[o++] = P[2 * p + 1]; D[o++] = P[2 * p + 2]; D[o++] = P[2 * p + 3]; D[o++] = c; o++; } } return { D, n, T };
}

// ================================================================ WebGL
const cv = document.getElementById('gl'), nm = document.getElementById('nm'), ov = document.getElementById('ov'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }), warPen = ov.getContext('2d'), namePen = nm.getContext('2d'); let g = warPen; // g: the canvas being drawn on
if (!gl) throw Error('webgl2');
const cam = { x: project(20, 0)[0], y: project(0, 32)[1], z: .2 }; let vw = 1, vh = 1, dpr = 1;
const V3 = v => `vec3(${v.map(x => (x / 255).toFixed(4)).join()})`, HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 cam; uniform vec2 view; uniform float off; uniform sampler2D land;
vec2 at(vec2 p) { return (p + vec2(off, 0.) - cam.xy) * cam.z; }
vec4 clipPos(vec2 p, float z) { return vec4(p / view * vec2(2., -2.), z, 1.); }
vec4 paint(uint i) { return texelFetch(land, ivec2(int(i) & 255, int(i) >> 8), 0); }
`;
const SRC = {
  fill: [`layout(location=0) in uvec4 a; flat out vec4 col; out float dia;
void main() { col = a.z == 65535u ? vec4(${V3(SEA)}, 1.) : paint(a.z); dia = float(a.x + a.y) * cam.z; gl_Position = clipPos(at(vec2(a.xy)), 1. - float(a.w) / 32768.); }`,
  `uniform float px; flat in vec4 col; in float dia; out vec4 o;
void main() { vec3 c = col.rgb; if (col.a < .9) c *= mix(.87, 1.04, smoothstep(.3, .7, abs(fract(dia / (12. * px)) - .5) * 2.)); o = vec4(c, 1.); }`],
  line: [`layout(location=0) in uvec4 seg; layout(location=1) in uvec2 meta; uniform float w; uniform vec4 ink; uniform float tint; flat out float len; flat out vec3 col; out vec2 uv;
void main() { vec2 a = at(vec2(seg.xy)), b = at(vec2(seg.zw)), d = b - a; len = length(d); vec2 t = len > 0. ? d / len : vec2(1., 0.), n = vec2(-t.y, t.x); float r = w + 1., u = (gl_VertexID & 1) == 0 ? -r : r, v = gl_VertexID < 2 ? -r : len + r; uv = vec2(v, u); col = tint > 0. ? paint(meta.x).rgb * tint : ink.rgb; gl_Position = clipPos(a + t * v + n * u, 0.); }`,
  `uniform float w; uniform vec4 ink; uniform float glow; flat in float len; flat in vec3 col; in vec2 uv; out vec4 o;
void main() { float d = length(vec2(uv.x - clamp(uv.x, 0., len), uv.y)); if (glow > 0.) { float f = smoothstep(w, 0., d); o = vec4(mix(${V3(SEA)}, col, f), 1.); return; } float a = clamp(w + .5 - d, 0., 1.) * ink.a; if (a <= 0.) discard; o = vec4(col * a, a); }`],
  peak: [`layout(location=0) in uvec4 a; uniform float px; out vec2 uv;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = vec2((q.x + float(a.w)) / 4., q.y); float s = min(float(a.z) * cam.z, float(a.z) * .36 * px); gl_Position = clipPos(at(vec2(a.xy)) + (q - .5) * s, 0.); }`,
  `uniform sampler2D art; uniform float alpha; in vec2 uv; out vec4 o; void main() { o = vec4(0., 0., 0., texture(art, uv).a * alpha); }`]
};
let prog = {}, vao = {}, buf = {}, tex, art, peaks = 0;
function setup() { // also runs again if the browser drops the graphics context
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, HEAD + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(x)); return x; };
  for (const k in SRC) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, SRC[k][0])); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, SRC[k][1])); gl.linkProgram(p); const u = {}; for (const n of ['cam', 'view', 'off', 'land', 'px', 'w', 'ink', 'tint', 'glow', 'art', 'alpha']) u[n] = gl.getUniformLocation(p, n); prog[k] = { p, u }; }
  const buffer = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); if (d) gl.bufferData(t, d, gl.STATIC_DRAW); return b; }, array = f => { const v = gl.createVertexArray(); gl.bindVertexArray(v); f(); gl.bindVertexArray(null); return v; };
  MESH.forEach((m, i) => { vao['fill' + i] = array(() => { buffer(gl.ARRAY_BUFFER, m.V); gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 8, 0); buffer(gl.ELEMENT_ARRAY_BUFFER, m.I); }); });
  for (const k in LINES) vao[k] = array(() => { buf[k] = buffer(gl.ARRAY_BUFFER, LINES[k].D); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } });
  const pk = []; for (let i = 0, h = 1; i < N; i++) { if (terr[i] !== 2) continue; const n = cl(Math.round(cellA[i] / 9000), 1, 9), r = Math.sqrt(cellA[i]) * .42; for (let j = 0; j < n; j++) { h = h * 16807 % 2147483647; const a = h / 2147483647 * 6.283; h = h * 16807 % 2147483647; const d = Math.sqrt(h / 2147483647) * r; pk.push(cl(cx[i] + Math.cos(a) * d, 0, WQ - 1), cl(cy[i] + Math.sin(a) * d, 0, HQ - 1), 52 + h % 34, h % 4); } } peaks = pk.length / 4;
  vao.peak = array(() => { buffer(gl.ARRAY_BUFFER, new Uint16Array(pk)); gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 8, 0); gl.vertexAttribDivisor(0, 1); });
  const a = document.createElement('canvas'); a.width = 256; a.height = 64; const c = a.getContext('2d'); c.lineJoin = c.lineCap = 'round'; for (let k = 0; k < 4; k++) { c.save(); c.translate(k * 64 + 32, 0); const top = 14 + k % 3 * 5, l = 24 - k * 2, r = 22 + k; c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(0, top); c.lineTo(r, 52); c.lineTo(4, 52); c.lineTo(-3, 38); c.lineTo(3, 28); c.closePath(); c.fill(); c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.moveTo(-l, 52); c.lineTo(0, top); c.lineTo(r, 52); c.stroke(); c.restore(); }
  art = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, art); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.generateMipmap(gl.TEXTURE_2D);
  tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, TR, 0, gl.RGBA, gl.UNSIGNED_BYTE, paintNow);
  borderDirty = colorDirty = true;
}
const TR = Math.ceil(N / 256), paintNow = new Uint8Array(256 * TR * 4), mix = new Float32Array(N * 3), goal = new Float32Array(N * 3), stripe = new Uint8Array(N), was = new Int16Array(N).fill(-1); let borderDirty = true, colorDirty = true, painting = true;
const LINES = { coast0: segments(coastArcs, FULL, true), coast1: segments(coastArcs, LITE, true), prov0: segments(provArcs, FULL, true), prov1: segments(provArcs, LITE, true), inner0: segments(innerArcs, FULL, true), river0: (() => { const D = []; for (const [s, n] of arc.rivers) for (let p = s; p < s + n - 1; p++) D.push(arc.P[2 * p], arc.P[2 * p + 1], arc.P[2 * p + 2], arc.P[2 * p + 3], 0, 0); return { D: new Uint16Array(D), n: D.length / 6, T: null }; })(), state0: { D: new Uint16Array(0), n: 0, T: null }, held0: { D: new Uint16Array(0), n: 0, T: null } };

const opt = { grey: false, units: true, names: true }; let sel = -1, hover = -1;
function recolor(flash) { // every cell takes its controller's colour; freshly taken ground lights up for a moment
  const { ctrl, owner, C, wars } = Sim, grey = opt.grey && wars.length; if (flash) for (const i of flash) if (i >= 0) for (let k = 0; k < 3; k++) mix[3 * i + k] = lerp(mix[3 * i + k], 255, .55);
  const f = RGB.map((c, i) => { const base = grey && !C[i].nw ? GREY : c, up = i === sel ? 1.13 : i === hover ? 1.06 : 1; return base.map(v => Math.min(255, v * up + (up > 1 ? 6 : 0))); });
  for (let i = 0; i < N; i++) { const c = f[ctrl[i]]; goal[3 * i] = c[0]; goal[3 * i + 1] = c[1]; goal[3 * i + 2] = c[2]; if (was[i] !== ctrl[i]) { stale?.add(was[i]).add(ctrl[i]); was[i] = ctrl[i]; } stripe[i] = ctrl[i] === owner[i] ? 255 : 0; } painting = true;
}
function paintLand(dt) { let far = 0; const t = first ? 1 : 1 - Math.exp(-dt / 130); for (let i = 0, p = 0; i < N; i++, p += 4) { for (let k = 0; k < 3; k++) { const j = 3 * i + k, d = goal[j] - mix[j]; if (d) { mix[j] = Math.abs(d) < .6 ? goal[j] : mix[j] + d * t; if (mix[j] !== goal[j]) far = 1; } paintNow[p + k] = mix[j]; } paintNow[p + 3] = stripe[i]; } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, TR, gl.RGBA, gl.UNSIGNED_BYTE, paintNow); painting = far === 1; }
let first = true, lod = 0;
function reborder() { const { ctrl, owner } = Sim, a = [], b = []; for (const k of landArcs) { const l = arc.l[k] - 1, r = arc.r[k] - 1; if (ctrl[l] !== ctrl[r]) a.push(k); else if (owner[l] !== owner[r]) b.push(k); } for (const [k, list] of [['state0', a], ['held0', b]]) { LINES[k] = segments(list, lod ? LITE : FULL); gl.bindBuffer(gl.ARRAY_BUFFER, buf[k]); gl.bufferData(gl.ARRAY_BUFFER, LINES[k].D, gl.DYNAMIC_DRAW); } borderDirty = false; }

function copies() { const half = vw / 2 / scale(), out = []; for (const o of [-WQ, 0, WQ]) if (o < cam.x + half && o + WQ > cam.x - half) out.push(o); return out; } // the world repeats sideways
const scale = () => cam.z / Q;
function runs(T, o, draw) { const hx = vw / 2 / scale() + 60, hy = vh / 2 / scale() + 60, x0 = cam.x - hx - o, x1 = cam.x + hx - o, y0 = cam.y - hy, y1 = cam.y + hy; let a = -1; for (let t = 0; t <= TN; t++) { if (t < TN && T.at[t + 1] === T.at[t]) continue; const on = t < TN && T.box[4 * t] < x1 && T.box[4 * t + 2] > x0 && T.box[4 * t + 1] < y1 && T.box[4 * t + 3] > y0; if (on) { if (a < 0) a = t; } else if (a >= 0) { draw(T.at[a], T.at[t]); a = -1; } } }
function use(k) { const { p, u } = prog[k]; gl.useProgram(p); gl.uniform3f(u.cam, cam.x, cam.y, scale() * dpr); gl.uniform2f(u.view, cv.width, cv.height); gl.uniform1i(u.land, 0); if (u.px) gl.uniform1f(u.px, dpr); return u; }
function strokes(k, w, ink, { tint = 0, glow = 0 } = {}) { const L = LINES[k]; if (!L.n) return; const u = use('line'); gl.uniform1f(u.w, w * dpr / 2); gl.uniform4f(u.ink, ink[0] / 255, ink[1] / 255, ink[2] / 255, ink[3] ?? 1); gl.uniform1f(u.tint, tint); gl.uniform1f(u.glow, glow); gl.bindVertexArray(vao[k]); gl.bindBuffer(gl.ARRAY_BUFFER, buf[k]); for (const o of copies()) { gl.uniform1f(u.off, o); const draw = (a, b) => { gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 12, a * 12); gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_SHORT, 12, a * 12 + 8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b - a); }; L.T ? runs(L.T, o, draw) : draw(0, L.n); } }
function drawLand() {
  const z = cam.z, l = z < .55 ? 1 : 0; if (l !== lod) { lod = l; borderDirty = true; } if (borderDirty) reborder();
  gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(SEA[0] / 255, SEA[1] / 255, SEA[2] / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); strokes('coast' + l, cl(z * 15, 6, 24), HALO, { glow: 1 }); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST); const u = use('fill'); gl.bindVertexArray(vao['fill' + l]); for (const o of copies()) { gl.uniform1f(u.off, o); runs(MESH[l].T, o, (a, b) => gl.drawElements(gl.TRIANGLES, b - a, gl.UNSIGNED_INT, a * 4)); } gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (z > 1.1) strokes('inner0', 1, [0, 0, 0, ease(1.1, 2, z)], { tint: .89 });
  if (z > .42) strokes('river0', cl(z * .9, .7, 2.2), [34, 72, 128, .85 * ease(.42, .8, z)]);
  if (z > .3) strokes('prov' + l, cl(.7 + z * .25, .8, 1.5), [0, 0, 0, ease(.3, .75, z)], { tint: .68 });
  if (z > .5) { const u = use('peak'); gl.uniform1i(u.art, 1); gl.uniform1f(u.alpha, .3 * ease(.5, .95, z)); gl.bindVertexArray(vao.peak); for (const o of copies()) { gl.uniform1f(u.off, o); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, peaks); } }
  strokes('held0', 1.2, [0, 0, 0, .55]); strokes('state0', cl(1 + z * .7, 1.1, 2.6), [8, 10, 16, .92]); strokes('coast' + l, cl(.8 + z * .5, .9, 2), [6, 12, 26, .95]); gl.bindVertexArray(null);
}

// ================================================================ names that follow the shape of the land
let NAME = '700 100px "Archivo", "Arial", sans-serif'; const pen = document.createElement('canvas').getContext('2d'), wide = new Map();
const width = ch => { let w = wide.get(ch); if (w === undefined) { pen.font = NAME; wide.set(ch, w = pen.measureText(ch).width / 100); } return w; };
function fit(cells, text, tilt) { // lay text along the main axis of an area, gently curved
  const o = cells[0]; let W = 0, mx = 0, my = 0, a = 0, b = 0, c = 0, own = 0; for (const i of cells) { const w = cellA[i]; W += w; mx += w * dxw(cx[i] - cx[o]); my += w * cy[i]; } mx /= W; my /= W; for (const i of cells) { const w = cellA[i], x = dxw(cx[i] - cx[o]) - mx, y = cy[i] - my; a += w * x * x; b += w * x * y; c += w * y * y; own += w * w / 12; } a = (a + own) / W; b /= W; c = (c + own) / W;
  const e = (a + c) / 2 + Math.hypot((a - c) / 2, b), long = Math.sqrt(e / Math.max(1, a + c - e)); let th = .5 * Math.atan2(2 * b, a - c); if (long < 1.22) th = 0; else if (long < 2.5) th = cl(th, -tilt, tilt); const co = Math.cos(th), si = Math.sin(th), L = Math.sqrt(12 * (a * co * co + 2 * b * co * si + c * si * si)), H = W / L;
  let bend = 0, u2 = 0; if (cells.length > 7) { let u4 = 0, u2v = 0; for (const i of cells) { const w = cellA[i] / W, x = dxw(cx[i] - cx[o]) - mx, y = cy[i] - my, u = x * co + y * si, v = y * co - x * si; u2 += w * u * u; u4 += w * u ** 4; u2v += w * u * u * v; } bend = cl(u2v / Math.max(1, u4 - u2 * u2), -.45 / L, .45 / L); }
  const T = [...text], n = T.length, sum = T.reduce((s, ch) => s + width(ch), 0), f = Math.min(H * .42, L * .72 / (sum + (n - 1) * .07)), gap = n > 1 ? cl((L * .64 - f * sum) / (n - 1), f * .05, f * .7) : 0; let u = -(f * sum + gap * (n - 1)) / 2;
  const G = T.map(ch => { const w = width(ch) * f, m = u + w / 2, v = bend * (m * m - u2), an = th + Math.atan(2 * bend * m); u += w + gap; return [m * co - v * si, m * si + v * co, Math.cos(an), Math.sin(an)]; }); return { T, G, x: (cx[o] + mx + WQ) % WQ, y: my, f, r: L / 2 };
}
const names = Array(2 * NC).fill(null), provs = []; // the largest area of each country, then the area around its capital if that is somewhere else
let namesDue = 0, namesMoving = 0, stale = null; // stale: countries to refit, null for all
{ const by = M.prov.map(() => []); for (let i = 0; i < N; i++) by[cellProv[i]].push(i); const count = Array(NC).fill(0); M.prov.forEach(p => count[p[1]]++); M.prov.forEach(([name, c], p) => { if (by[p].length && count[c] > 1) provs.push({ cells: by[p], name: name.toUpperCase(), L: null }); }); }
function rename() { // refit country names to the land each country holds
  const { ctrl } = Sim, seen = new Uint8Array(N), best = Array(2 * NC).fill(null), st = []; for (let i = 0; i < N; i++) { if (seen[i]) continue; const c = ctrl[i], cells = []; let A = 0; seen[i] = 1; st.push(i); while (st.length) { const j = st.pop(); cells.push(j); A += cellA[j]; for (const k of nbs[j]) if (!seen[k] && ctrl[k] === c) { seen[k] = 1; st.push(k); } } const part = { A, cells }; if (!best[c] || A > best[c].A) best[c] = part; if (cells.includes(capCell[c])) best[NC + c] = part; }
  for (let c = 0; c < 2 * NC; c++) { if (stale && !stale.has(c % NC)) continue; if (!best[c] || c >= NC && best[c] === best[c - NC]) { names[c] = null; continue; } const L = fit(best[c].cells, COUNTRIES[c % NC].name.toUpperCase(), .7), old = names[c]; if (old && !first && old.L.G.length === L.G.length) names[c] = { L, from: now(old), t: performance.now() }; else names[c] = { L, from: null, t: 0 }; } namesMoving = performance.now() + 700; namesDue = 0; stale = new Set();
}
function now(n) { // a name glides to its new place
  if (!n.from) return n.L; const t = ease(0, 650, performance.now() - n.t); if (t >= 1) { n.from = null; return n.L; } const A = n.from, B = n.L; return { T: B.T, x: (A.x + dxw(B.x - A.x) * t + WQ) % WQ, y: lerp(A.y, B.y, t), f: lerp(A.f, B.f, t), r: lerp(A.r, B.r, t), G: B.G.map((q, i) => q.map((v, k) => lerp(A.G[i][k], v, t))) };
}
function writeName(L, k, size) { // size caps the letter height in pixels
  const x = dxw(L.x - cam.x) * k + vw / 2, y = (L.y - cam.y) * k + vh / 2, s = Math.min(k, size / L.f), e = L.r * s; if (x < -e || x > vw + e || y < -e || y > vh + e) return; const f = L.f * s / 100 * dpr;
  for (let i = 0; i < L.T.length; i++) { const q = L.G[i]; if (L.T[i] === ' ') continue; g.setTransform(f * q[2], f * q[3], -f * q[3], f * q[2], (x + q[0] * s) * dpr, (y + q[1] * s) * dpr); g.fillText(L.T[i], 0, 36); }
}
const WATER = [['NORTH ATLANTIC OCEAN', -42, 33, 60], ['SOUTH ATLANTIC OCEAN', -14, -27, 60], ['NORTH PACIFIC OCEAN', -150, 32, 66], ['NORTH PACIFIC OCEAN', 166, 30, 52], ['SOUTH PACIFIC OCEAN', -122, -30, 66], ['INDIAN OCEAN', 78, -22, 64], ['ARCTIC OCEAN', 5, 79.5, 60], ['SOUTHERN OCEAN', 40, -56, 52], ['MEDITERRANEAN SEA', 18.4, 34.4, 17], ['BLACK SEA', 34.4, 43.3, 14], ['CARIBBEAN SEA', -75.5, 14.8, 22], ['GULF OF MEXICO', -90.5, 25.2, 20], ['NORTH SEA', 3.4, 56.4, 18], ['BALTIC SEA', 19.6, 57, 11], ['RED SEA', 38, 20.4, 12, 1.02], ['ARABIAN SEA', 63.5, 15, 28], ['BAY OF BENGAL', 88.4, 14, 24], ['SOUTH CHINA SEA', 114.2, 14.4, 22, -.6], ['PHILIPPINE SEA', 133, 19, 30], ['SEA OF JAPAN', 134.6, 40, 16, -.6], ['CORAL SEA', 155, -17, 30], ['TASMAN SEA', 160.5, -38, 28], ['BARENTS SEA', 41, 73.6, 30], ['NORWEGIAN SEA', 1.5, 67.5, 26], ['BERING SEA', -177, 57.6, 30], ['HUDSON BAY', -85.4, 59.6, 24], ['CASPIAN SEA', 50.6, 41.6, 10, 1.3], ['PERSIAN GULF', 51.6, 27, 8, .6], ['LABRADOR SEA', -54, 58, 26], ['SEA OF OKHOTSK', 149.4, 54.6, 28], ['BAY OF BISCAY', -5, 45.4, 13], ['GULF OF GUINEA', 2.4, 2.4, 22], ['EAST CHINA SEA', 125.4, 29.4, 16, -.7], ['MOZAMBIQUE CHANNEL', 41.4, -18, 13, 1.1]].map(([t, lo, la, s, a = 0]) => [t, ...project(lo, la), s, a]);
function flat(text, x, y, size, a, gap) { // evenly spaced straight text, for seas and mountain ranges
  const T = [...text], k = size / 100, W = T.reduce((s, ch) => s + width(ch) * size + gap, -gap), co = Math.cos(a), si = Math.sin(a); if (x < -W || x > vw + W || y < -W || y > vh + W) return; let u = -W / 2; for (const ch of T) { const w = width(ch) * size; if (ch !== ' ') { const m = u + w / 2; g.setTransform(k * co * dpr, k * si * dpr, -k * si * dpr, k * co * dpr, (x + m * co) * dpr, (y + m * si) * dpr); g.fillText(ch, 0, 36); } u += w + gap; }
}
function drawNames(k) {
  const z = cam.z; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = NAME; g.fillStyle = 'rgb(150,184,232)'; for (const [t, x, y, s, a] of WATER) { const f = s * z * .95; if (f < 7.5 || f > 90) continue; g.globalAlpha = .34 * ease(7.5, 10, f) * (1 - ease(50, 90, f)); flat(t, dxw(x - cam.x) * k + vw / 2, (y - cam.y) * k + vh / 2, f, a, f * .34); }
  g.fillStyle = '#000'; if (z > .55) for (const [t, x, y, a, len] of M.ranges) { const f = cl(len * z / t.length * .5, 0, 15); if (f < 7.5) continue; g.globalAlpha = .42 * ease(.55, .8, z); const an = a > 1.571 ? a - Math.PI : a < -1.571 ? a + Math.PI : a; flat(t.toUpperCase(), dxw(x * Q - cam.x) * k + vw / 2, (y * Q - cam.y) * k + vh / 2, f, an, f * .3); }
  for (const n of names) { if (!n) continue; const L = now(n), f = L.f * k; if (f < 6.5) continue; const a = ease(6.5, 9, f) * (1 - ease(110, 230, f)); if (a <= 0) continue; g.globalAlpha = lerp(.6, .4, ease(20, 90, f)) * a; writeName(L, k, 999); }
  if (z > .8) { const x0 = cam.x, hw = vw / 2 / k, hh = vh / 2 / k; for (const p of provs) { const o = p.cells[0]; if (Math.abs(dxw(cx[o] - x0)) > hw + 1500 || Math.abs(cy[o] - cam.y) > hh + 1500) continue; const L = p.L ??= fit(p.cells, p.name, .8), f = L.f * k; if (f < 8.5) continue; g.globalAlpha = .42 * ease(8.5, 11, f) * ease(.8, 1.15, z); writeName(L, k, 20); } }
  g.globalAlpha = 1; g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
const byPop = cities.slice().sort((a, b) => b.cap - a.cap || b.pop - a.pop), capOf = new Map(); capCell.forEach((cell, c) => { const q = cities.find(q => q.cell === cell && q.cap) || cities[cityOf[cell]]; if (q) capOf.set(q.id, c); });
let taken = []; // label boxes already on screen
const clash = (x, y, w, h) => { for (const t of taken) if (x < t[2] && x + w > t[0] && y < t[3] && y + h > t[1]) return true; taken.push([x, y, x + w, y + h]); return false; };
function star(x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i & 1 ? r * .45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
function drawCities(k) {
  const z = cam.z, { C } = Sim, min = z < .4 ? 1e9 : z < .7 ? 4500 : z < 1.1 ? 1500 : z < 1.7 ? 500 : z < 2.6 ? 170 : z < 4 ? 60 : 0, leads = new Set(Sim.wars.flatMap(w => w.lead)); let left = 110; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const q of byPop) {
    const c = capOf.get(q.id), cap = c !== undefined, hot = cap && (c === sel || C[c].nw > 0 && (z > .5 || leads.has(c))); if (cap ? !(hot && z > .22 || z > 1 || z > .5 && Sim.cellsBy[c] > 90) : q.pop < min) { if (!cap && !q.cap) break; continue; }
    const x = dxw(q.x - cam.x) * k + vw / 2, y = (q.y - cam.y) * k + vh / 2; if (x < -20 || x > vw + 20 || y < -10 || y > vh + 10) continue; if (!left--) break;
    if (cap) { g.font = '700 12.5px "Archivo", "Arial", sans-serif'; const w = g.measureText(q.name).width; if (clash(x - 6, y - 8, w + 16, 16)) continue; star(x, y, 5.5); g.fillStyle = '#ffd34d'; g.strokeStyle = '#1a1405'; g.lineWidth = 2; g.stroke(); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(12,14,20,.85)'; g.strokeText(q.name, x + 8, y + .5); g.fillStyle = '#fff'; g.fillText(q.name, x + 8, y + .5); }
    else { g.font = '600 11.5px "Archivo", "Arial", sans-serif'; const w = g.measureText(q.name).width, dry = d => cellAt(q.x + d / k, q.y) >= 0, right = dry(w * .6 + 5), flip = !right && dry(-w * .6 - 5); if (clash(flip ? x - w - 7 : x - 3, y - 7, w + 10, 14)) continue; g.fillStyle = 'rgba(10,12,18,.82)'; g.beginPath(); g.arc(x, y, q.pop > 900 ? 2.4 : 1.7, 0, 7); g.fill(); if (!right && !flip) g.fillStyle = 'rgba(206,220,244,.92)'; g.fillText(q.name, flip ? x - w - 5 : x + 5, y + .5); } // keep the name on land where there is room
  }
}

// ================================================================ the war: front lines, divisions, arrows, battles
let frontPath = null, selPath = null, pocketPaths = new Map(), sections = [], warDirty = true, warDue = 0;
const trace = (path, a, G) => { const { P, start } = G; path.moveTo(P[2 * start[a]], P[2 * start[a] + 1]); for (let p = start[a] + 1; p < start[a + 1]; p++) path.lineTo(P[2 * p], P[2 * p + 1]); };
function rewar() { // everything that only changes when ground changes hands
  const { ctrl, S } = Sim, G = lod ? LITE : FULL; frontPath = null; selPath = null; warDirty = false; warDue = performance.now() + 110; const some = Sim.wars.length > 0; if (some) for (const a of landArcs) if (Sim.isH(ctrl[arc.l[a] - 1], ctrl[arc.r[a] - 1])) trace(frontPath ??= new Path2D(), a, G);
  if (sel >= 0) for (let a = 0; a < arc.n; a++) { const l = arc.l[a], r = arc.r[a]; if ((l > 0 && ctrl[l - 1] === sel) !== (r > 0 && ctrl[r - 1] === sel)) trace(selPath ??= new Path2D(), a, G); }
  pocketPaths = new Map(); for (const p of S.pockets) if (p.told) { const inside = new Set(p.cells), path = new Path2D(); for (const c of p.cells) for (let i = cellArcs.at[c]; i < cellArcs.at[c + 1]; i++) { const a = cellArcs.list[i] >> 1, o = (arc.l[a] - 1 === c ? arc.r[a] : arc.l[a]) - 1; if (!inside.has(o)) trace(path, a, G); } pocketPaths.set(p, path); }
  measureFronts();
}
function measureFronts() { // troop totals written along each long stretch of front
  const { front, ctrl, at } = Sim, on = new Set(front), done = new Set(); sections = []; for (const f of front) {
    if (done.has(f)) continue; const c = ctrl[f], cells = [], st = [f]; done.add(f); while (st.length) { const i = st.pop(); cells.push(i); for (const j of nbs[i]) if (on.has(j) && !done.has(j) && Sim.isF(c, ctrl[j])) { done.add(j); st.push(j); } } if (cells.length < 5) continue;
    let men = 0, mx = 0, my = 0; const back = new Set(cells); for (const i of cells) { mx += dxw(cx[i] - cx[f]); my += cy[i]; for (const j of nbs[i]) if (Sim.isF(c, ctrl[j])) back.add(j); } for (const i of back) for (const u of at[i]) men += u.men; if (!men) continue; mx = cx[f] + mx / cells.length; my /= cells.length;
    const mid = cells.reduce((a, i) => Math.hypot(dxw(cx[i] - mx), cy[i] - my) < Math.hypot(dxw(cx[a] - mx), cy[a] - my) ? i : a, f); let nx = 0, ny = 0; for (const i of [mid, ...nbs[mid].filter(j => on.has(j) && Sim.isF(c, ctrl[j]))]) for (const j of nbs[i]) if (Sim.isH(c, ctrl[j])) { nx += dxw(cx[i] - cx[j]); ny += cy[i] - cy[j]; } const l = Math.hypot(nx, ny) || 1; let r = 0; for (const i of cells) r = Math.max(r, Math.hypot(dxw(cx[i] - cx[mid]), cy[i] - cy[mid])); sections.push({ x: cx[mid], y: cy[mid], nx: nx / l, ny: ny / l, men, r, c });
  } sections.sort((a, b) => b.men - a.men);
}
const seat = new WeakMap(); let seated = -1; // where each division is drawn, and where it is heading
function seats(dt) {
  const { units, at, ctrl, front, S } = Sim, rate = 1 - Math.exp(-dt / 170);
  if (seated !== S.t) { // work out the places once per tick
    seated = S.t; const line = new Set(front), slots = new Map(), stands = v => !(v.path.length && v.tgt < 0);
    for (const u of units) {
      if (u.sea) continue; let x, y, nx = 0, ny = 0, near = 0; const i = u.cell;
      if (!stands(u)) { const j = u.path[0]; x = cx[i] + dxw(cx[j] - cx[i]) * u.prog; y = lerp(cy[i], cy[j], u.prog); }
      else if (line.has(i)) { near = 1; let s = slots.get(i); if (!s) slots.set(i, s = { n: 0, of: at[i].reduce((n, v) => n + (stands(v) ? 1 : 0), 0), arcs: frontArcs(i) }); [x, y, nx, ny] = along(s.arcs, (s.n++ + .5) / s.of, i); if (u.tgt >= 0) { nx *= .55; ny *= .55; } }
      else { const r = at[i].length > 1 ? Math.sqrt(cellA[i]) * .2 : 0, a = u.id * 2.4; x = cx[i] + Math.cos(a) * r; y = cy[i] + Math.sin(a) * r; }
      const s = seat.get(u); if (!s) seat.set(u, { x, y, nx, ny, to: [x, y, nx, ny], near }); else { s.to = [x, y, nx, ny]; s.near = near; if (Math.abs(dxw(x - s.x)) + Math.abs(y - s.y) > 4000) { s.x = x; s.y = y; } }
    }
  }
  for (const u of units) { const s = seat.get(u); if (!s) continue; s.x += dxw(s.to[0] - s.x) * rate; s.y += (s.to[1] - s.y) * rate; s.nx += (s.to[2] - s.nx) * rate; s.ny += (s.to[3] - s.ny) * rate; }
}
function frontArcs(i) { const { ctrl } = Sim, out = []; let L = 0; for (let q = cellArcs.at[i]; q < cellArcs.at[i + 1]; q++) { const a = cellArcs.list[q] >> 1, o = (arc.l[a] - 1 === i ? arc.r[a] : arc.l[a]) - 1; if (o < 0 || !Sim.isH(ctrl[i], ctrl[o])) continue; const s = LITE.start[a], e = LITE.start[a + 1] - 1, x0 = LITE.P[2 * s], y0 = LITE.P[2 * s + 1], x1 = LITE.P[2 * e], y1 = LITE.P[2 * e + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1; out.push([x0, y0, x1, y1, l]); L += l; } out.L = L; return out; }
function along(A, t, i) { // a point on a cell's front, and the way back from it to the middle of the cell
  let d = t * A.L; for (const [x0, y0, x1, y1, l] of A) { if (d > l) { d -= l; continue; } const x = lerp(x0, x1, d / l), y = lerp(y0, y1, d / l); return [x, y, dxw(cx[i] - x), cy[i] - y]; } return [cx[i], cy[i], 0, 0];
}
const badge = new Map(); // drawn once, then stamped
function counter(c, shape, r, hot, stack) {
  const id = `${c}|${shape}|${r}|${hot}|${stack}|${dpr}`; let s = badge.get(id); if (s) return s; if (badge.size > 900) badge.clear(); const p = 9, w = r * 2 + p * 2; s = document.createElement('canvas'); s.width = s.height = Math.ceil(w * dpr); const h = s.getContext('2d'); h.scale(dpr, dpr); h.translate(w / 2, w / 2); const dark = css(RGB[c], .42);
  const form = () => { h.beginPath(); if (shape) h.arc(0, 0, r, 0, 7); else { h.moveTo(-r * .92, -r * .78); h.quadraticCurveTo(-r * .45, -r * .7, 0, -r); h.quadraticCurveTo(r * .45, -r * .7, r * .92, -r * .78); h.quadraticCurveTo(r * 1.05, r * .55, 0, r * 1.08); h.quadraticCurveTo(-r * 1.05, r * .55, -r * .92, -r * .78); h.closePath(); } };
  if (hot) { h.shadowColor = '#ffb726'; h.shadowBlur = 9 * dpr; form(); h.fillStyle = '#ffb726'; h.fill(); h.fill(); h.shadowBlur = 0; } if (stack) { h.save(); h.translate(2.5, -2.5); form(); h.fillStyle = dark; h.fill(); h.lineWidth = 1.2; h.strokeStyle = 'rgba(255,255,255,.75)'; h.stroke(); h.restore(); }
  form(); h.fillStyle = dark; h.fill(); h.lineWidth = hot ? 1.8 : 1.5; h.strokeStyle = hot ? '#ffd77a' : 'rgba(255,255,255,.95)'; h.stroke(); s.half = w / 2; badge.set(id, s); return s;
}
const sideFor = c => { const w = Sim.wars.find(w => w.a.includes(c) || w.b.includes(c)); return w && w.b.includes(c) ? 1 : 0; };
function drawUnits(k) {
  const r = Math.round(cl(6.5 + cam.z * 1.9, 7.5, 11.5)), gap = r * 1.75, push = r + 7, hash = new Map(), side = new Map(), list = [];
  for (const u of Sim.units) {
    const s = seat.get(u); if (!s || u.sea || !s.near && !u.op && cam.z < .62) continue; const l = Math.hypot(s.nx, s.ny), m = l ? Math.min(push / k, l * .9) / l : 0, x = dxw(s.x + s.nx * m - cam.x) * k + vw / 2, y = (s.y + s.ny * m - cam.y) * k + vh / 2; if (x < -30 || x > vw + 30 || y < -30 || y > vh + 30) continue;
    const gx = x / gap | 0, gy = y / gap | 0; let q = null; for (let a = -1; a < 2 && !q; a++) for (let b = -1; b < 2; b++) { for (const t of hash.get((gy + a) * 4096 + gx + b) || []) if (t.c === u.c && Math.abs(t.x - x) < gap && Math.abs(t.y - y) < gap) { q = t; break; } if (q) break; }
    if (q) { q.n++; if (u.tgt >= 0) q.hot++; } else { q = { x, y, c: u.c, n: 1, id: u.n, hot: u.tgt >= 0 ? 1 : 0 }; list.push(q); const h = gy * 4096 + gx; hash.has(h) ? hash.get(h).push(q) : hash.set(h, [q]); }
  }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(r * 1.02)}px "Archivo", "Arial", sans-serif`; for (const q of list) { let s = side.get(q.c); if (s === undefined) side.set(q.c, s = sideFor(q.c)); const b = counter(q.c, s, r, q.hot > 0 ? 1 : 0, q.n > 1 ? 1 : 0); g.drawImage(b, q.x - b.half, q.y - b.half, b.half * 2, b.half * 2); g.fillStyle = '#fff'; g.fillText(q.n > 1 ? '×' + q.n : q.id, q.x, q.y + .8); }
}
const born = new WeakMap(), age = o => { let t = born.get(o); if (t === undefined) born.set(o, t = performance.now()); return performance.now() - t; };
const RED = [158, 28, 24], BLUE = [30, 74, 152];
function drawArrow(pts, half, ink, { name = '', edge = false, grow = 1 } = {}) { // pts are screen points; a smooth tapered ribbon with a head
  if (pts.length < 2) return; const S = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], d = pts[i + 2] || c, n = cl(Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 9), 2, 14); for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; S.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } S.push(pts[pts.length - 1]);
  const D = [0]; for (let i = 1; i < S.length; i++) D.push(D[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1])); const full = D[D.length - 1] * grow; if (full < 14) return; half = Math.min(half, full * .16); const neck = full - half * 2.5, pt = d => { let i = 1; while (i < D.length - 1 && D[i] < d) i++; const t = (d - D[i - 1]) / (D[i] - D[i - 1] || 1); return [lerp(S[i - 1][0], S[i][0], t), lerp(S[i - 1][1], S[i][1], t)]; };
  const L = [], R = [], steps = cl(Math.round(neck / 8), 3, 60); let dir = [1, 0]; for (let i = 0; i <= steps; i++) { const d = neck * i / steps, p = pt(d), q = pt(Math.min(full, d + 4)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; dir = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; const w = half * lerp(.3, 1, (i / steps) ** .7); L.push([p[0] - dir[1] * w, p[1] + dir[0] * w]); R.push([p[0] + dir[1] * w, p[1] - dir[0] * w]); }
  const a = pt(0), n = pt(neck), tip = pt(full), l = Math.hypot(tip[0] - n[0], tip[1] - n[1]) || 1; dir = [(tip[0] - n[0]) / l, (tip[1] - n[1]) / l]; const f = g.createLinearGradient(a[0], a[1], tip[0], tip[1]); f.addColorStop(0, css(ink, 1, 0)); f.addColorStop(.35, css(ink, 1, .72)); f.addColorStop(1, css(ink, 1.25, .97));
  g.beginPath(); L.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.lineTo(n[0] - dir[1] * half * 2.1, n[1] + dir[0] * half * 2.1); g.lineTo(tip[0], tip[1]); g.lineTo(n[0] + dir[1] * half * 2.1, n[1] - dir[0] * half * 2.1); R.reverse().forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fillStyle = f; g.fill(); g.lineJoin = 'round'; g.lineWidth = edge ? 1.6 : 1; g.strokeStyle = edge ? 'rgba(255,255,255,.75)' : 'rgba(20,0,0,.35)'; g.stroke();
  const m = pt(full * .56), room = name.length * 3.4; if (name && half > 5 && full > name.length * 7 + 46 && !clash(m[0] - room, m[1] - 9, room * 2, 18)) { const e = pt(full * .56 + 6); let an = Math.atan2(e[1] - m[1], e[0] - m[0]); if (Math.abs(an) > Math.PI / 2) an += Math.PI; g.save(); g.translate(m[0], m[1]); g.rotate(an); g.font = `700 ${Math.round(cl(half * 1.25, 8, 12))}px "Archivo", "Arial", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(name, 0, .5); g.restore(); }
}
const px = (x, y, k) => [dxw(x - cam.x) * k + vw / 2, (y - cam.y) * k + vh / 2];
function unroll(P, k) { const out = [px(P[0][0], P[0][1], k)]; for (let i = 1; i < P.length; i++) out.push([out[i - 1][0] + dxw(P[i][0] - P[i - 1][0]) * k, out[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]); return out; }
const seen = pts => pts.some(p => p[0] > -200 && p[0] < vw + 200 && p[1] > -200 && p[1] < vh + 200);
function drawOps(k) {
  for (const o of Sim.ops) {
    const ink = sideFor(o.c) ? BLUE : RED;
    if (o.kind === 'arrow') { const all = [o.base, ...o.path], from = Math.max(0, o.k - 2), P = unroll(all.slice(from).map(i => [cx[i], cy[i]]), k); if (!seen(P)) continue; drawArrow(P, cl((4.5 + Math.sqrt(o.path.length) * .8) * cl(cam.z, .55, 1.5), 3.5, 11), ink, { name: o.name.replace(/^Operation /, ''), edge: o.user, grow: calm.matches ? 1 : ease(0, 900, age(o)) }); }
    else if (o.kind === 'naval') {
      const P = unroll(o.pts, k); if (!seen(P)) continue; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.setLineDash([7, 6]); g.lineWidth = 2; g.strokeStyle = o.quiet ? 'rgba(200,220,255,.35)' : 'rgba(255,255,255,.7)'; g.stroke(); g.setLineDash([]);
      const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const d = o.prog * D[D.length - 1]; let i = 1; while (i < D.length - 1 && D[i] < d) i++; const t = (d - D[i - 1]) / (D[i] - D[i - 1] || 1), x = lerp(P[i - 1][0], P[i][0], t), y = lerp(P[i - 1][1], P[i][1], t), n = Sim.units.reduce((s, u) => s + (u.op === o.id ? 1 : 0), 0);
      const e = P[P.length - 1]; if (!o.quiet) { g.beginPath(); g.arc(e[0], e[1], 9 + (calm.matches ? 0 : Math.sin(performance.now() / 260) * 2), 0, 7); g.lineWidth = 2; g.strokeStyle = css(ink, 1.6, .95); g.stroke(); } ship(x, y, RGB[o.c], n);
    } else if (o.kind === 'line' && o.user) { const P = unroll(o.all.map(i => [cx[i], cy[i]]), k); if (!seen(P)) continue; g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); g.lineTo(P[P.length - 1][0], P[P.length - 1][1]); g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); g.lineWidth = 3; g.setLineDash([9, 7]); g.strokeStyle = css(RGB[o.c], .5); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; }
  }
}
function ship(x, y, c, n) { g.save(); g.translate(x, y); g.beginPath(); g.moveTo(-13, -1); g.lineTo(13, -1); g.lineTo(8, 7); g.lineTo(-9, 7); g.closePath(); g.moveTo(-6, -1); g.lineTo(-6, -7); g.lineTo(3, -7); g.lineTo(3, -1); g.fillStyle = css(c, .45); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.fill(); g.stroke(); g.font = '800 10px "Archivo", "Arial", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(8,16,34,.9)'; g.strokeText(n, 0, 15); g.fillStyle = '#fff'; g.fillText(n, 0, 15); g.restore(); }
function outlined(text, x, y, font, fill, line = 'rgba(8,8,12,.88)', w = 3.5) { g.font = font; g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = line; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y); }
function swords(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#c0261f'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.92)'; g.stroke(); const d = r * .5; g.lineCap = 'round'; g.lineWidth = Math.max(1.3, r * .17); g.beginPath(); g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); g.moveTo(x + d * .25, y + d * .95); g.lineTo(x + d * .95, y + d * .25); g.moveTo(x - d * .25, y + d * .95); g.lineTo(x - d * .95, y + d * .25); g.stroke(); g.lineCap = 'butt'; }
function drawBattles(k) {
  const { S, at } = Sim, L = []; for (const b of S.battles.values()) { const p = px(cx[b.dir] + dxw(cx[b.cell] - cx[b.dir]) * .55, lerp(cy[b.dir], cy[b.cell], .55), k); if (p[0] < -20 || p[0] > vw + 20 || p[1] < -20 || p[1] > vh + 20) continue; L.push([at[b.cell].length + (cityOf[b.cell] >= 0 ? Math.sqrt(cities[cityOf[b.cell]].pop) / 9 : 0) + Math.min(4, S.t - b.t0), p, b]); }
  L.sort((a, b) => b[0] - a[0]); g.textAlign = 'center'; g.textBaseline = 'middle'; const put = []; let named = 0; for (const [w, p, b] of L) { if (put.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 34)) continue; put.push(p); if (put.length > 26) break; const big = w > 7; swords(p[0], p[1], big ? 8.5 : 6); if (big && cityOf[b.cell] >= 0 && cam.z > .6 && named < 6 && S.t - b.t0 >= 1) { const t = 'Battle of ' + cities[cityOf[b.cell]].name; g.font = '700 11px "Archivo", "Arial", sans-serif'; const tw = g.measureText(t).width; if (!clash(p[0] - tw / 2, p[1] + 10, tw, 13)) { named++; outlined(t, p[0], p[1] + 17, '700 11px "Archivo", "Arial", sans-serif', '#fff'); } } }
}
const fmt = n => Math.round(n).toLocaleString('en-US');
function drawTotals(k) { let left = 8; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const s of sections) { if (s.r * k < 70 || !left) continue; const o = 44 + cam.z * 4, x = dxw(s.x - cam.x) * k + vw / 2 + s.nx * o, y = (s.y - cam.y) * k + vh / 2 + s.ny * o; if (x < 30 || x > vw - 30 || y < 30 || y > vh - 30) continue; left--; let a = Math.atan2(s.nx, -s.ny); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI; g.save(); g.translate(x, y); g.rotate(a); outlined(fmt(s.men), 0, 0, '800 17px "Archivo", "Arial", sans-serif', '#fff', 'rgba(10,10,14,.8)', 4); g.restore(); } }
const fx = []; // short-lived captions and blasts
function drawEffects(k) {
  const { S } = Sim; for (const n of S.nukes) { const a = 1 - (S.t - n.t) / 240; if (a <= 0) continue; const [x, y] = px(cx[n.cell], cy[n.cell], k), r = Math.max(6, 30 * cam.z); if (x < -r || x > vw + r || y < -r || y > vh + r) continue; const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(20,8,4,${.75 * a})`); f.addColorStop(.6, `rgba(120,40,10,${.4 * a})`); f.addColorStop(1, 'rgba(120,40,10,0)'); g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; for (const p of S.pockets) { if (!p.told) continue; const [x, y] = px(p.x, p.y, k); if (x < -80 || x > vw + 80 || y < -40 || y > vh + 40 || p.n < 4 && cam.z < .7) continue; const w = 130; if (clash(x - w / 2, y - 26, w, 34)) continue; outlined('ENCIRCLED', x, y - 16, '900 13px "Archivo", "Arial", sans-serif', '#ffcf4a', 'rgba(20,12,0,.92)', 4); outlined(`${p.n} division${p.n > 1 ? 's' : ''} · ≈${fmt(Math.max(100, Math.round(p.men / 1000) * 1000))}`, x, y, '700 11px "Archivo", "Arial", sans-serif', '#fff'); }
  const t = performance.now(); for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i], a = t - f.t; if (a > f.life) { fx.splice(i, 1); continue; } const [x, y] = px(f.x, f.y, k);
    if (f.kind === 'nuke') { const e = a / f.life, r = (30 + 260 * Math.sqrt(e)) * cl(cam.z, .3, 1.6); if (a < 420 && !calm.matches) { g.fillStyle = `rgba(255,250,235,${.85 * (1 - a / 420)})`; g.fillRect(0, 0, vw, vh); } const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,240,${1 - e})`); q.addColorStop(.35, `rgba(255,190,70,${.9 * (1 - e)})`); q.addColorStop(.75, `rgba(214,60,20,${.6 * (1 - e)})`); q.addColorStop(1, 'rgba(120,20,10,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = `rgba(255,240,210,${.8 * (1 - e)})`; g.beginPath(); g.arc(x, y, r * 1.25, 0, 7); g.stroke(); continue; }
    g.globalAlpha = Math.min(1, a / 160, (f.life - a) / 500); const up = calm.matches ? 0 : 8 * (1 - ease(0, 260, a)); outlined(f.title, x, y - 8 + up, `900 ${f.big ? 19 : 15}px "Archivo", "Arial", sans-serif`, f.color, 'rgba(12,6,6,.95)', 5); if (f.sub) outlined(f.sub, x, y + (f.big ? 11 : 9) + up, '700 11.5px "Archivo", "Arial", sans-serif', '#fff'); g.globalAlpha = 1;
  }
}
function withMap(k, f) { for (const o of copies()) { g.setTransform(k * dpr, 0, 0, k * dpr, (vw / 2 - (cam.x - o) * k) * dpr, (vh / 2 - cam.y * k) * dpr); f(); } g.setTransform(dpr, 0, 0, dpr, 0, 0); }
let cityBoxes = [];
function drawLabels() { const k = scale(); g = namePen; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, vw, vh); taken = View.keepOut.slice(); if (opt.names) { drawNames(k); drawCities(k); } cityBoxes = taken; g = warPen; }
function drawOverlay(dt) {
  const k = scale(), war = Sim.wars.length > 0; taken = cityBoxes.slice(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, vw, vh); g.lineJoin = 'round'; g.lineCap = 'round';
  if (selPath) withMap(k, () => { g.lineWidth = 5 / k; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke(selPath); g.lineWidth = 1.8 / k; g.strokeStyle = '#fff'; g.stroke(selPath); });
  if (frontPath) withMap(k, () => { const w = cl(cam.z, .45, 1.25); g.lineWidth = 12 * w / k; g.strokeStyle = 'rgba(255,255,255,.26)'; g.stroke(frontPath); g.lineWidth = 6.5 * w / k; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(frontPath); g.lineWidth = 3 * w / k; g.strokeStyle = '#08080b'; g.stroke(frontPath); });
  if (pocketPaths.size) withMap(k, () => { for (const p of pocketPaths.values()) { g.lineWidth = 9 / k; g.strokeStyle = 'rgba(255,190,40,.4)'; g.stroke(p); g.lineWidth = 3.2 / k; g.strokeStyle = '#ffc53a'; g.stroke(p); } });
  g.lineCap = 'butt'; if (war) { drawOps(k); if (opt.units) { seats(dt); drawUnits(k); } drawBattles(k); drawTotals(k); } drawEffects(k);
  const p = View.sketch; if (p && p.pts.length) { const P = unroll(p.pts, k); if (p.kind === 'arrow') drawArrow(P, 9, p.ink || RED, { edge: true }); else if (p.kind === 'brush') { g.beginPath(); g.arc(P[0][0], P[0][1], p.r, 0, 7); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = css(p.ink, 1, .3); g.fill(); } else { g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#fff'; g.stroke(); g.lineCap = 'butt'; } }
}

// ================================================================ camera
const zmin = () => Math.max(vw / M.W, vh / M.H), zmax = 7; let flight = null, dirty = true, land = true, label = true, last = 0; // dirty: war layer, land and label: the two below it
function settle() { cam.z = cl(cam.z, zmin(), zmax); cam.x = (cam.x % WQ + WQ) % WQ; const h = vh / 2 / scale(); cam.y = cl(cam.y, h, HQ - h); dirty = land = label = true; }
function resize() { const b = cv.getBoundingClientRect(); vw = Math.max(1, b.width); vh = Math.max(1, b.height); dpr = Math.min(devicePixelRatio || 1, vw * vh > 2.6e6 ? 1.25 : 2); for (const c of [cv, nm, ov]) { c.width = Math.round(vw * dpr); c.height = Math.round(vh * dpr); } settle(); }
const toMap = (sx, sy) => [((cam.x + (sx - vw / 2) / scale()) % WQ + WQ) % WQ, cam.y + (sy - vh / 2) / scale()];
function zoomAt(sx, sy, f) { flight = null; const [x, y] = toMap(sx, sy); cam.z = cl(cam.z * f, zmin(), zmax); cam.x = x - (sx - vw / 2) / scale(); cam.y = y - (sy - vh / 2) / scale(); settle(); }
function fly(x, y, z, ms = 900, [top, right, bottom, left] = [0, 0, 0, 0]) { // the last list is how much of each edge the menus cover
  z = cl(z, zmin(), zmax); x += (right - left) / 2 * Q / z; y += (bottom - top) / 2 * Q / z; if (calm.matches || ms <= 0) { Object.assign(cam, { x, y, z }); flight = null; settle(); return; } flight = { x0: cam.x, y0: cam.y, z0: cam.z, dx: dxw(x - cam.x), dy: y - cam.y, z, t: performance.now(), ms, hop: Math.min(.55, Math.hypot(dxw(x - cam.x), y - cam.y) * scale() / 5200) }; dirty = true; }
function frameCells(cells, { pad = .82, ms, max = 3.2, inset = [0, 0, 0, 0] } = {}) { if (!cells.length) return; const o = cells[0]; let x0 = 0, x1 = 0, y0 = 1e9, y1 = -1e9; for (const i of cells) { const d = dxw(cx[i] - cx[o]); x0 = Math.min(x0, d); x1 = Math.max(x1, d); y0 = Math.min(y0, cy[i]); y1 = Math.max(y1, cy[i]); } const [t, r, b, l] = inset, z = Math.min((vw - l - r) * pad / Math.max(400, x1 - x0), (vh - t - b) * pad / Math.max(400, y1 - y0)) * Q; fly(cx[o] + (x0 + x1) / 2, (y0 + y1) / 2, Math.min(max, z), ms, inset); }

let slow = 0;
function frame(t) {
  const dt = Math.min(100, t - last || 16); last = t; const changed = Sim.takeChanged();
  if (changed.length || Sim.S.dirty) { recolor(changed.length < 4000 && changed[0] !== -1 ? changed : null); borderDirty = warDirty = true; namesDue ||= t + (first ? 0 : 450); if (Sim.S.dirty) label = true; Sim.S.dirty = false; land = dirty = true; } else if (colorDirty) { recolor(); land = dirty = label = true; } colorDirty = false;
  if (flight) { const e = ease(0, 1, (t - flight.t) / flight.ms); cam.x = flight.x0 + flight.dx * e; cam.y = flight.y0 + flight.dy * e; cam.z = flight.z0 * (flight.z / flight.z0) ** e * (1 - flight.hop * Math.sin(Math.PI * e)); if (e >= 1) { cam.z = flight.z; flight = null; } settle(); }
  if (namesDue && t >= namesDue) { rename(); } if (painting) { paintLand(dt); land = true; } if (t < namesMoving) label = true;
  if (warDirty && t >= warDue) { rewar(); dirty = true; } const l0 = lod; if (land) drawLand(); if (lod !== l0) rewar(); if (label) drawLabels(); if (dirty || label || Sim.wars.length || fx.length) drawOverlay(dt); dirty = land = label = first = false; slow = lerp(slow, performance.now() - t, .1);
}
Sim.on(e => { if (e.cell < 0) return; const at = { x: cx[e.cell], y: cy[e.cell], t: performance.now(), life: 3600 }; if (e.type === 'nuke') fx.push({ ...at, kind: 'nuke', life: 2600 }); else if (e.type === 'crushed' && e.n >= 3) fx.push({ ...at, title: 'POCKET DESTROYED', sub: `${e.n} ${COUNTRIES[e.who[1]].adj} divisions`, color: '#ff5a4d' }); else if (e.type === 'capital') fx.push({ ...at, title: Sim.place(e.cell).toUpperCase() + ' HAS FALLEN', color: '#ff5a4d', big: 1 }); else if (e.type === 'capit') fx.push({ ...at, title: COUNTRIES[e.who[1]].name.toUpperCase() + ' CAPITULATES', color: '#ffffff', big: 1, life: 4600 }); if (fx.length > 12) fx.shift(); });

cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => { setup(); dirty = land = label = true; }); addEventListener('resize', resize);
setup(); resize(); const refont = () => { wide.clear(); for (const p of provs) p.L = null; stale = null; namesDue = 1; first = label = true; }; document.fonts?.load(NAME, 'AZ').then(refont, () => {});

globalThis.View = {
  cam, opt, RGB, css, frame, resize, toMap, zoomAt, fly, frameCells, cellAt, project, sketch: null, keepOut: [], // keepOut: screen boxes [x0, y0, x1, y1] that labels must avoid
  get slow() { return slow; }, get busy() { return !!flight; }, dirty: () => { dirty = land = label = true; }, recolor: () => { colorDirty = dirty = true; },
  pan(dx, dy) { flight = null; cam.x -= dx / scale(); cam.y -= dy / scale(); settle(); }, pick(sx, sy) { return cellAt(...toMap(sx, sy)); }, screen: (x, y) => px(x, y, scale()),
  select(c) { sel = c; colorDirty = warDirty = label = true; warDue = 0; }, get selected() { return sel; }, hover(c) { if (c === hover) return; hover = c; colorDirty = dirty = true; }
};
})();
