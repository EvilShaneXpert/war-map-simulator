// Fire, smoke, splashes, shells and missiles of the battles in the air and at sea. They have a clock of their own, so a fight can be followed at any speed of the game.
import { WQ, cl, dxw } from './geo.ts';
import { cam, lerp, scale, toScreen, view } from './camera.ts';
import { CRAFT, type Craft } from './craft.ts';
import { clash } from './labels.ts';
import { ink, rgb, wide, type Icon, type RGB, type Sprites } from './sprites.ts';

export type Spot = [x: number, y: number];
/** Seconds of effect time, and how fast it runs: faster at higher speeds of the game, not at all while it is paused. */
export const clock = { t: 0, rate: 0 };
/** How large aircraft and ships are drawn. At 1 a fighter is 20 pixels long; all lengths and speeds here are in pixels at that size. */
export const big = () => cl(cam.z ** .38, .5, 2.1), /** Map units in one of those pixels. */ unit = () => big() / scale();
/** The way from one thing to another in units of that size: right, down, and the distance. */
export const gap = (a: { x: number; y: number }, b: { x: number; y: number }): [number, number, number] => { const u = unit(), x = dxw(b.x - a.x) / u, y = (b.y - a.y) / u; return [x, y, Math.hypot(x, y)]; };
export const any = (a: number, b: number) => a + Math.random() * (b - a), onScreen = (x: number, y: number, m = 60) => x > -m && x < view.w + m && y > -m && y < view.h + m;
/** A place some way off, in units of that size. */
export const off = (x: number, y: number, dx: number, dy: number): Spot => { const u = unit(); return [(x + dx * u + WQ) % WQ, y + dy * u]; };

// ================================================================ glowing and smoking spots
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; a: number; b: number; c: RGB; see: number; p: number; ring: boolean }
interface Shot { x: number; y: number; to: () => Spot; t: number; life: number; up: number; bend: number; smoke: boolean; end: () => void; over: boolean; trail: [number, number, number][] }
let sparks: Spark[] = [], shots: Shot[] = [], due: { t: number; f: () => void }[] = [], rounds: { x: number; y: number; h: number; t: number }[] = [];
export const clear = () => { sparks = []; shots = []; due = []; rounds = []; }, busy = () => sparks.length + shots.length + due.length > 0;
/** Something that happens a little later on this clock. */
export const later = (wait: number, f: () => void) => { due.push({ t: clock.t + wait, f }); };
/** One spot that grows from radius a to b and fades. */
export function spark(x: number, y: number, c: string, life: number, a: number, b: number, see: number, { vx = 0, vy = 0, p = 1.6, wait = 0, ring = false } = {}) { if (sparks.length < 900) sparks.push({ x, y, vx, vy, t: clock.t + wait, life, a, b, c: rgb(c), see, p, ring }); }
export function boom(x: number, y: number, s = 1, wait = 0) {
  for (let i = 0; i < 3; i++) spark(x, y, ['#2b2623', '#5f5751', '#8a817a'][i], any(1.2, 1.9), 4 * s, any(12, 17) * s, .55, { vx: any(-6, 6), vy: any(-12, -4), p: 1.1, wait: wait + .06 });
  for (const c of ['#ff5a1e', '#ff8a2a', '#ffc058']) { const [px, py] = off(x, y, any(-3, 3) * s, any(-3, 3) * s); spark(px, py, c, any(.36, .6), 3 * s, any(8, 12) * s, .95, { p: 1.3, wait }); }
  spark(x, y, '#fff4d8', .17, 15 * s, 5 * s, 1, { p: 1.5, wait }); if (s > .9) spark(x, y, '#ffd9a0', .45, 4 * s, 26 * s, .5, { ring: true, wait });
}
export function splash(x: number, y: number, s = 1, wait = 0) { spark(x, y, '#dcecff', .8, 2 * s, 11 * s, .7, { ring: true, wait }); for (let i = 0; i < 2; i++) spark(x, y, '#f2f8ff', any(.45, .7), 1.5 * s, any(4, 6) * s, .85, { vy: any(-16, -7) * s, vx: any(-3, 3), p: 1.2, wait }); }
/** Forget the smoke behind missiles, because what they fly at was moved. */
export const unsmoke = () => { shots = shots.filter(q => !q.over); for (const q of shots) q.trail = []; };
/** Shells fly in an arc, missiles with a trail of smoke. They end where the target is by then. */
export function shell(x: number, y: number, to: () => Spot, end: () => void, d = 80) { spark(x, y, '#ffe2a0', .13, 7, 3, 1); spark(x, y, '#8d8880', .7, 2, 7, .4, { p: 1.1, vy: -6 }); shots.push({ x, y, to, t: clock.t, life: cl(d / 170, .35, 1.2), up: Math.min(26, d * .2), bend: 0, smoke: false, end, over: false, trail: [] }); }
export function missile(x: number, y: number, to: () => Spot, end: () => void, life = .6) { spark(x, y, '#ffe9c0', .16, 6, 3, .9); shots.push({ x, y, to, t: clock.t, life, up: 0, bend: any(6, 20) * (Math.random() < .5 ? -1 : 1), smoke: true, end, over: false, trail: [] }); }
/** A round from an aircraft's gun. */
export const tracer = (x: number, y: number, h: number) => { if (rounds.length < 160) rounds.push({ x, y, h, t: clock.t }); };

/** Move the clock on by one frame, and do what is due. */
export function tick(dt: number) { clock.t += dt; const run = due.filter(d => d.t <= clock.t); if (run.length) { due = due.filter(d => d.t > clock.t); for (const d of run) d.f(); } }
export function drawSparks(S: Sprites) {
  const now = clock.t, s = big(), k = unit(), over: (() => void)[] = []; sparks = sparks.filter(p => now < p.t + p.life);
  for (const p of sparks) { const age = now - p.t; if (age < 0) continue; const u = age / p.life, [x0, y0] = toScreen(p.x, p.y), x = x0 + p.vx * age * s, y = y0 + p.vy * age * s, r = lerp(p.a, p.b, 1 - (1 - u) ** 2) * s; if (!onScreen(x, y, r)) continue; const c = ink(p.c, p.see * (1 - u) ** 1.2); p.ring ? S.ring(x, y, r, (.4 + 1.2 * (1 - u)) * s, c) : S.glow(x, y, r, c, p.p); }
  for (const q of shots) {
    const u = Math.min(1, (now - q.t) / q.life); if (!q.over) {
      const e = q.smoke ? .4 * u + .6 * u * u : u, [tx, ty] = q.to(), dx = dxw(tx - q.x), dy = ty - q.y, d = Math.hypot(dx, dy) || 1, b = Math.sin(Math.PI * e) * q.bend * k, x = q.x + dx * e - dy / d * b, y = q.y + dy * e + dx / d * b - 4 * u * (1 - u) * q.up * k, was = q.trail.at(-1) || [q.x, q.y]; q.trail.push([x, y, now]); if (q.trail.length > 60) q.trail.shift(); if (u >= 1) { q.over = true; over.push(q.end); }
      const [sx, sy] = toScreen(x, y); if (onScreen(sx, sy)) { const h = Math.atan2(y - was[1], dxw(x - was[0])); S.glow(sx, sy, (q.smoke ? 6 : 5) * s, ink('#ffb45a', .8), 1.6); S.box(sx, sy, (q.smoke ? 7 : 5) * s, 1.8 * s, 1, ink('#fff3d6'), 0, 0, h); }
    }
    if (q.smoke) for (let i = 1; i < q.trail.length; i++) { const [x0, y0] = q.trail[i - 1], [x1, y1, t] = q.trail[i], a = 1 - (now - t) / .8; if (a <= 0) continue; const [ax, ay] = toScreen(x0, y0), [bx, by] = toScreen(x1, y1), l = Math.hypot(bx - ax, by - ay); if (l < 200 && onScreen(ax, ay)) S.box((ax + bx) / 2, (ay + by) / 2, l + 1, (1.2 + 2.6 * (1 - a)) * s, 1, ink('#e9ecef', .6 * a), 0, 0, Math.atan2(by - ay, bx - ax)); }
  }
  shots = shots.filter(q => !q.over || q.smoke && now - q.trail.at(-1)![2] < .8); for (const f of over) f();
  rounds = rounds.filter(r => now - r.t < .17); for (const r of rounds) { const a = (now - r.t) * 560 + 12, [x, y] = toScreen(r.x, r.y), sx = x + Math.cos(r.h) * a * s, sy = y + Math.sin(r.h) * a * s; if (onScreen(sx, sy)) S.box(sx, sy, 9 * s, 1.5 * s, .8, ink('#ffe08a', 1 - (now - r.t) / .2), 0, 0, r.h); }
}

// ================================================================ plates
/** A small plate with flags (the number of a country), symbols (@name) and words in a row. Returns its box, or null where something else is written already. */
export function plate(S: Sprites, x: number, y: number, h: number, edge: RGB, a: number, parts: (number | string)[], ask = true): [number, number, number, number] | null {
  const em = h * .6, w = parts.map(p => typeof p === 'number' ? h * .84 : p[0] === '@' ? h : wide(p, 'bold') * em), all = w.reduce((s, v) => s + v + h * .22, h * .3); if (!onScreen(x, y, all) || ask && clash(x - all / 2, y - h / 2, all, h)) return null; S.box(x, y, all, h, 4, ink('#0f151e', .95 * a), ink(edge, a), 1.4); let l = x - all / 2 + h * .26;
  parts.forEach((p, i) => { const m = l + w[i] / 2; l += w[i] + h * .22; if (typeof p === 'number') S.flag(p, m, y, w[i], w[i] * .75, { round: 1.5, alpha: a }); else if (p[0] !== '@') S.text(p, m, y + .5, em, ink('#fff', a), { face: 'bold' }); else if (p.slice(1) in CRAFT) S.craft(p.slice(1) as Craft, m, y, w[i] * .92, -Math.PI / 4, ink('#dfe7f0', a)); else S.icon(p.slice(1) as Icon, m, y, w[i] * .86, ink('#dfe7f0', a)); }); return [x - all / 2, y - h / 2, all, h];
}
