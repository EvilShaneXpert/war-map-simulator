// Nuclear strikes as the map shows them: a missile on its arc, a white flash, a shockwave that ripples the borders, a rising mushroom cloud, and burnt ground that stays.
import { Geometry, GlProgram, Shader, State, UniformGroup, type WebGLRenderer } from 'pixi.js';
import { WQ, cl, cx, cy, dxw, kmPerQ } from './geo.ts';
import { G, onNews } from './state.ts';
import { calm, cam, ease, scale, toScreen, view } from './camera.ts';
import { CLEAR, ink, type Sprites } from './sprites.ts';

const LIFE = 11, WAVE = 3.8, REACH = 1050, SCARS = 16; // seconds the cloud and the wave last, km the wave travels, burnt places drawn in detail at once
const live: { x: number; y: number; unit: number; t: number; seed: number; glare: number }[] = []; // unit: map units per km, glare: how blinding
onNews(e => { if (e.type === 'nuke' && e.cell >= 0) { live.push({ x: cx[e.cell], y: cy[e.cell], unit: 1 / kmPerQ(cy[e.cell]), t: performance.now(), seed: e.cell % 89, glare: live.some(b => performance.now() - b.t < 1500) ? .3 : 1 }); if (live.length > 8) live.shift(); } });
// ---------- missiles in the air: where they start and how far they go in map units, when they left, how long they fly, and what happens when they come down
const sky: { x: number; y: number; dx: number; dy: number; t: number; ms: number; hit: () => void }[] = [];
export const flying = () => sky.length > 0, clear = () => { sky.length = live.length = 0; };
export function launch(from: number, to: number, hit: () => void) { if (from < 0 || calm.matches) return hit(); const dx = dxw(cx[to] - cx[from]), dy = cy[to] - cy[from]; sky.push({ x: cx[from], y: cy[from], dx, dy, t: performance.now(), ms: cl(1000 + Math.hypot(dx, dy) * kmPerQ((cy[from] + cy[to]) / 2) / 6, 1200, 2600), hit }); }
/** The planned path, a glowing trail with a bright head, and a mark on the target. */
export function trails(S: Sprites, t: number) {
  for (const m of sky) for (const lap of [-1, 0, 1]) { // a path across the edge of the map comes in again on the other side
    const k = scale(), u = cl((t - m.t) / m.ms, 0, 1) ** 1.25, [x0, ay] = toScreen(m.x, m.y), ax = x0 + lap * WQ * k, ex = m.dx * k, ey = m.dy * k, d = Math.hypot(ex, ey) || 1, up = Math.min(24 + d * .24, view.h * .24) * (ex < 0 ? -1 : 1), at = (q: number): [number, number] => { const h = 4 * q * (1 - q) * up / d; return [ax + ex * q + ey * h, ay + ey * q - ex * h]; };
    if (Math.max(ax, ax + ex) < -300 || Math.min(ax, ax + ex) > view.w + 300) continue; const [bx, by] = at(1), beat = (t - m.t) / 640 % 1; S.path(Array.from({ length: 41 }, (_, i) => at(i / 40)), 1.5, ink('#ffdcb4', .42), 5, 7);
    S.ring(bx, by, 7, 1.7, ink('#ff5040', .95)); S.ring(bx, by, 7 + 24 * (1 - beat), 1.7, ink('#ff5040', beat)); if (u < .3) S.glow(ax, ay, 30, ink('#ffe6c0', .8 * (1 - u / .3)), 1.5);
    let [px, py] = at(Math.max(0, u - .5)); for (let i = 1; i <= 60; i++) { const q = u - .5 + i / 120, a = i / 60; if (q <= 0) continue; const [x, y] = at(q), l = Math.hypot(x - px, y - py), hue = a > .9 ? '#fff2d6' : a > .6 ? '#ffb45e' : '#ff7a30'; S.glow(x, y, 5 + 11 * a, ink(hue, .5 * a * a), 1.8); S.box((x + px) / 2, (y + py) / 2, l + 1, 1 + 2.6 * a, 1, ink(hue, a * a), CLEAR, 0, Math.atan2(y - py, x - px)); px = x; py = y; }
    const [x, y] = at(u); S.glow(x, y, 34, ink('#ffae5a', .6), 2); S.glow(x, y, 11, ink('#ffffff'), 1.1);
  }
}
/** Is there anything that moves? */
export const burning = () => live.length + sky.length > 0;
const front = (s: number) => s <= 0 ? 0 : REACH * (1 - Math.exp(-.95 * s)) / (1 - Math.exp(-.95 * WAVE)); // km the wave has come after so many seconds

// ---------- what the other shaders need: the wave moves every point of the map, the scars darken the land
export const waves = new Float32Array(16), scars = new Float32Array(SCARS * 4), ground = new UniformGroup({ uScar: { value: scars, type: 'vec4<f32>', size: SCARS }, uScars: { value: 0, type: 'i32' }, uGlow: { value: 0, type: 'f32' } });
export const RIPPLE = `uniform vec4 uWave[4]; // middle and radius in map units, strength in pixels
vec2 ripple(vec2 p) { vec2 s = vec2(0.); for (int i = 0; i < 4; i++) { vec4 w = uWave[i]; if (w.w <= 0.) continue; vec2 d = p - w.xy; d.x -= ${WQ}. * round(d.x / ${WQ}.); float r = length(d), u = (r - w.z) / (w.z * .1 + 40.); s += d / max(r, 1.) * w.w * cos(u * 3.4) * exp(-u * u); } return s; }
`, BURN = `uniform vec4 uScar[${SCARS}]; uniform int uScars; uniform float uGlow; // middle and radius in map units, how fresh
vec3 burnt(vec3 k, vec2 p) { for (int i = 0; i < uScars; i++) { vec2 d = p - uScar[i].xy; d.x -= ${WQ}. * round(d.x / ${WQ}.); float R = uScar[i].z, r = length(d) / R; if (r > 1.9) continue; vec2 u = d / (length(d) + 1e-4); float s = float(i) * 3.7, n = noise(p / (R * .2)).x * .5 + noise(p / (R * .07)).x * .3 + noise(p / (R * .024)).x * .2, ray = noise(u * (5.5 + r * 1.2) + s + 40.).x * .6 + noise(u * (15. + r * 2.) + s + 90.).x * .4;
  float b = smoothstep(1.12, .2, r + (n - .5) * .75 - (ray - .5) * .9 * smoothstep(.15, .7, r)); k = mix(k, vec3(.085, .07, .062) * (.45 + 1.1 * n), b * .93); k += vec3(1., .3, .05) * smoothstep(.56, .8, n) * b * uScar[i].w * (.55 + .45 * sin(uGlow * 3. + n * 40.));
  float q = r * 5.5 + (n - .5) * .4, side = dot(u, vec2(.6, .8)); if (q < 1.7) { k = mix(k, vec3(.035, .03, .028), smoothstep(1.05, .5, q) * .85); k += vec3(.5, .42, .34) * (smoothstep(.35, .95, q) * smoothstep(1.12, 1., q) * max(side, 0.) * .8 + smoothstep(1.7, 1.05, q) * smoothstep(.98, 1.1, q) * max(-side, 0.) * .5); } } return k; } // the crater, lit from the upper left like the hills
`;
/** Move on by one frame: where the waves are, and which burnt places are in view. */
export function step(t: number) {
  for (const m of sky.slice()) if (t >= m.t + m.ms) { sky.splice(sky.indexOf(m), 1); m.hit(); }
  while (live.length && t - live[0].t > LIFE * 1000) live.shift(); waves.fill(0); live.slice(-4).forEach((b, i) => { const s = (t - b.t) / 1000 - .1; if (s > 0 && s < WAVE && !calm.matches) waves.set([b.x, b.y, front(s) * b.unit, 18 * cl(cam.z, .3, 1.5) * (1 - s / WAVE) ** 1.6 * ease(0, .25, s)], 4 * i); });
  let n = 0; if (G.nukes.length) { const k = scale(), hw = view.w / 2 / k + 400, hh = view.h / 2 / k + 400, L = G.nukes.filter(q => Math.abs(dxw(cx[q.cell] - cam.x)) < hw && Math.abs(cy[q.cell] - cam.y) < hh); for (const q of L.slice(-SCARS)) scars.set([cx[q.cell], cy[q.cell], 74 / kmPerQ(cy[q.cell]), Math.max(0, 1 - (G.t - q.t) / 12)], 4 * n++); }
  ground.uniforms.uScars = n; ground.uniforms.uGlow = calm.matches ? 0 : t / 1000 % 628;
}

// ---------- flash (one at a time: strikes in quick succession must not flicker), ring and cloud, each on its own square
const style = new UniformGroup({ uBox: { value: new Float32Array(4), type: 'vec4<f32>' }, uRes: { value: new Float32Array(2), type: 'vec2<f32>' }, uT: { value: 0, type: 'f32' }, uKm: { value: 1, type: 'f32' }, uR: { value: 0, type: 'f32' }, uSeed: { value: 0, type: 'f32' }, uSoft: { value: 0, type: 'f32' } }), square = new Geometry({ topology: 'triangle-strip', attributes: {} }), over = new State(); over.blend = true;
const TOP = `#version 300 es
precision highp float; precision highp int; uniform vec4 uBox; uniform vec2 uRes; uniform float uT, uKm, uR, uSeed, uSoft; `, pass = (name: string, fragment: string) => new Shader({ glProgram: GlProgram.from({ name, vertex: TOP + `out vec2 vP; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vP = q * uBox.zw; vec2 s = uBox.xy + vP; gl_Position = vec4(s.x / uRes.x * 2. - 1., 1. - s.y / uRes.y * 2., 0., 1.); }`, fragment: TOP + 'in vec2 vP; out vec4 o;\n' + fragment }), resources: { style } });
const flash = pass('flash', `void main() { float t = uT, a = t < .07 ? t / .07 : exp(-(t - .07) * 2.5), r = length(vP) / length(uRes); a *= mix(1.25, .6, smoothstep(0., .9, r)) * uSoft; a = clamp(a, 0., 1.); o = vec4(mix(vec3(1., .93, .8), vec3(1.), a) * a, a); }`);
const ring = pass('ring', `void main() { float km = length(vP) / uKm, w = 7. + uR * .028, u = (km - uR) / w, fade = 1. - uT / ${WAVE.toFixed(1)}; if (fade < 0.) fade = 0.; float edge = exp(-u * u) * step(1., uR), wall = smoothstep(uR * .45, uR, km) * step(km, uR), a = (edge * .85 + wall * .2) * fade; vec3 warm = vec3(1., .62, .28) * exp(-km / 150.) * exp(-uT * .75) * 1.15 + vec3(1., .35, .1) * exp(-km / 60.) * exp(-uT * .3) * .7; o = vec4(vec3(1., .98, .94) * a + warm, a * .8); }`);
/** The cloud is a small volume of smoke, walked through from front to back. Lengths are shares of the picture's height. */
const cloud = pass('cloud', `float h3(ivec3 p) { uvec3 q = uvec3(p) * uvec3(1597334677u, 3812015801u, 2798796415u); uint h = (q.x ^ q.y ^ q.z) * 1597334677u; return float((h ^ h >> 15) & 65535u) / 65535.; }
float n3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); ivec3 q = ivec3(i); return mix(mix(mix(h3(q), h3(q + ivec3(1, 0, 0)), f.x), mix(h3(q + ivec3(0, 1, 0)), h3(q + ivec3(1, 1, 0)), f.x), f.y), mix(mix(h3(q + ivec3(0, 0, 1)), h3(q + ivec3(1, 0, 1)), f.x), mix(h3(q + ivec3(0, 1, 1)), h3(q + ivec3(1)), f.x), f.y), f.z); }
float H, R, W, S, B, roll, puff, clear; // height, radius and thickness of the cap, width of the stem, the dust ring at the foot, how far the cap has turned, bulge or crease, distance to the smoke
float join(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float shape(vec3 p) { float q = length(p.xz), ring = length(vec2(q - R, p.y - H)) - W, dome = length(vec2(q, (p.y - H - W * .25) * 1.45)) - R * 1.22, stem = max(q - S * (1. + 1.3 * exp(-p.y * 13.) + .9 * smoothstep(H - W * 2.6, H, p.y)), p.y - H), foot = length(vec2(q - B, (p.y - .01) * 1.5)) - .042 * smoothstep(0., .5, uT) * (1. - smoothstep(2., 7., uT)); return join(join(ring, dome, .05), join(stem, foot, .06), .05); }
float smoke(vec3 p, int fine) { float d = clear = shape(p); if (d > .07 || p.y < -.01) return 0.; float q = length(p.xz), c = cos(roll), s = sin(roll); vec2 u = mat2(c, -s, s, c) * vec2(q - R, p.y - H); vec3 cap = vec3(p.xz / max(q, .001) * (R + u.x), H + u.y).xzy, v; float up = smoothstep(H - W * 2.2, H - W * .8, p.y); v = mix(p - vec3(0., uT * .1, 0.), cap, up) * 11. + uSeed;
  float n = 0., a = .54, m = 0.; for (int i = 0; i < fine; i++) { n += a * (1. - abs(n3(v) * 2. - 1.)); m += a; a *= .5; v = v * 2.07 + 11.3; } puff = n / m; return clamp((-d + (puff - .52) * mix(.055, .13, up)) * 26., 0., 1.); }
void main() { vec2 p = vec2(vP.x, uBox.w - vP.y) / (2. * uBox.w) - vec2(0., .1); float t = uT, up = 1. - exp(-max(t - .1, 0.) * .62); H = .09 + .5 * up; R = .035 + .17 * (1. - exp(-t * .5)) + t * .004; W = .035 + .085 * (1. - exp(-t * .75)); S = .05 * smoothstep(0., .8, t); B = .05 + .15 * (1. - exp(-t * .8)); roll = t * 1.25;
  float far = R + W + .1, tilt = .3; far = max(far, B + .1); if (abs(p.x) > far + .02) discard; mat2 T = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)); vec3 sun = normalize(vec3(-.5, .6, -.6)); float hot = exp(-t * .5), gone = 1. - smoothstep(6.5, ${LIFE.toFixed(1)}, t); const int N = 40; float dz = 2. * far / float(N), a = 0., z = -far - p.y * tan(tilt) + dz * h3(ivec3(gl_FragCoord.xy, 3)); vec3 k = vec3(0.);
  float end = far - p.y * tan(tilt); for (int i = 0; i < N && a < .97 && z < end; i++, z += dz) { vec3 q = vec3(p.x, T * vec2(p.y, z)); float d = smoke(q, 4); if (d <= .01) { z += max(0., clear - .07); continue; } float ao = smoothstep(.34, .72, puff), lit = clamp((.3 + (d - smoke(q + sun * .045, 3)) * .75) * (.55 + .6 * ao) + .3 * ao, 0., 1.), deep = smoothstep(.0, -.09, shape(q)), low = smoothstep(.0, .5, q.y); vec3 c = mix(vec3(.2, .165, .15), mix(vec3(.72, .63, .55), vec3(.95, .91, .86), low), lit) * mix(.8, 1., low); float core = clamp(hot * 1.7 * (.3 + deep) * (1.25 - ao) * smoothstep(H - W * 3., H, q.y + .04) + exp(-t * 2.6) * 1.4, 0., 1.6); c = mix(c, mix(vec3(.95, .26, .05), vec3(1., .86, .55), clamp(core - .25, 0., 1.)) * (1. + core), clamp(core, 0., 1.)); float e = 1. - exp(-d * dz * 46.); k += (1. - a) * e * c; a += (1. - a) * e; }
  float ball = exp(-max(t - .12, 0.) * 2.2), glow = exp(-dot(p - vec2(0., H * .9), p - vec2(0., H * .9)) / (.012 + .02 * up)) * ball; o = vec4((k + vec3(1., .85, .6) * glow * 1.6) * gone, a * gone); }`);

const height = () => cl(80 + 45 * cam.z, 85, 230); // half of it, in pixels
/** Draw every strike that is still going on, on top of everything else. */
export function draw(r: WebGLRenderer, t: number) {
  const u = style.uniforms, put = (shader: Shader, x: number, y: number, w: number, h: number) => { u.uBox.set([x, y, w, h]); r.encoder.draw({ geometry: square, shader, state: over, size: 4 }); }; u.uRes.set([view.w, view.h]);
  for (const b of live) { const s = (t - b.t) / 1000, [x, y] = toScreen(b.x, b.y), h = height(), near = x > -h && x < view.w + h && y > -h && y < view.h + h * 1.5; u.uT = s; u.uSeed = b.seed; u.uKm = b.unit * scale(); u.uR = front(s - .1); if (s < 4.5) { const d = REACH * 1.15 * u.uKm; put(ring, x, y, d, d); } if (near) put(cloud, x, y - h * .8, h * .84, h); }
  for (const b of live) { const s = (t - b.t) / 1000, [x, y] = toScreen(b.x, b.y); if (s > 2.2) continue; const off = Math.max(0, -x, x - view.w, -y, y - view.h) / Math.max(view.w, view.h); u.uT = s; u.uSoft = (calm.matches ? .25 : b.glare) * cl(1 - off * 2.5, 0, 1); if (u.uSoft > 0) put(flash, x, y, 2 * view.w + Math.abs(x), 2 * view.h + Math.abs(y)); }
}
/** Have the graphics card prepare the effects while the page loads, or the picture freezes at the first impact. */
export const warm = (r: WebGLRenderer) => { style.uniforms.uBox.fill(0); for (const shader of [ring, cloud, flash]) r.encoder.draw({ geometry: square, shader, state: over, size: 4 }); };
/** For checking the look at a given moment. */
export const at = (s: number) => { for (const b of live) b.t = performance.now() - s * 1000; };
