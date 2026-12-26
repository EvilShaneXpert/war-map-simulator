// Aircraft on the map: raids on their way, dogfights, bombs and anti-aircraft fire, and transports that bring troops to an ally. The rules have decided how a raid goes; this shows it.
import { WQ, cl, cx, cy, dxw } from './geo.ts';
import { split } from '../data/worldData.ts';
import { G, type Aid } from './state.ts';
import { aloft, tower, type Raid } from './airwar.ts';
import { cellAt } from './shapes.ts';
import { calm, cam, lerp, toScreen } from './camera.ts';
import { ink, type RGB, type Sprites } from './sprites.ts';
import { any, big, boom, gap, later, missile, off, onScreen, plate, spark, splash, tracer, unit, type Spot } from './sparks.ts';
import { claim, livery, whereIs } from './warships.ts';
import type { Craft } from './craft.ts';

interface Leader { x: number; y: number; h: number; v: number }
/** slot: its place in the formation; die: when it is hit; fell: how long it has been falling; pep: how well it is flown. */
interface Plane extends Leader { k: Craft; em: number; fill: RGB; slot: Spot; bank: number; a: number; foe: Plane | null; look: number; gun: number; bias: number; pep: number; die: number; aimed: boolean; fell: number; trail: number[] }
/** A raid as it is shown: on its way, met by fighters, over the target, going home. */
interface Show { r: Raid; t: number; stage: 'out' | 'fight' | 'in' | 'home'; until: number; A: Plane[]; B: Plane[]; a: Leader; b: Leader; from: Spot; mid: Leader; goal: () => Spot; hits: (() => void)[] }
interface Lift { x: Aid; a: Leader; P: Plane[]; to: Spot; t: number }
let shows: Show[] = [], lifts: Lift[] = [], known: Set<number> | null = null; const MOST = 12, FALL = 1.5;
export const clear = () => { shows = []; lifts = []; known = null; }, busy = () => shows.length + lifts.length > 0;
const LOOK: Record<string, [em: number, turn: number]> = { fighter: [23, 3.7], attacker: [25, 3], bomber: [42, 1.6], cargo: [42, 1.6], prop: [22, 3.7], heavy: [38, 1.6] }, land = (p: Spot) => ({ x: p[0], y: p[1] });

// ================================================================ flying
/** Turn towards a direction at a limited rate, and move on. Returns how hard it turns, -1 to 1. */
function steer(p: Leader, to: number, v: number, rate: number, dt: number) { let d = to - p.h; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; const w = cl(d * 5, -rate, rate); p.h += w * dt; p.v += (v - p.v) * Math.min(1, dt * 3); const go = p.v * dt * unit(); p.x = (p.x + Math.cos(p.h) * go + WQ) % WQ; p.y += Math.sin(p.h) * go; return w / rate; }
const chase = (a: Leader, to: { x: number; y: number }, v: number, dt: number) => { const [x, y, d] = gap(a, to); steer(a, Math.atan2(y, x), v, 2.8, dt); return d; }, leader = (from: Spot, to: Spot, v: number): Leader => { const [x, y] = gap(land(from), land(to)); return { x: from[0], y: from[1], h: Math.atan2(y, x), v }; };
/** A few aircraft stand for all of them: bombers in the middle, fighters on the flanks. */
function wing(c: number, n: number[], L: Leader, cargo = false): Plane[] {
  const z = cam.z, all = n[0] + n[1] + n[2], m = Math.min(all, cl(Math.round(Math.sqrt(all) * (z < .35 ? .45 : z < .8 ? .85 : 1.3) * (shows.length > 6 ? .7 : 1)), z < .35 ? 1 : 2, z < .35 ? 3 : z < .8 ? 6 : 9)), part = split(m, n), old = G.year < 1946, names: Craft[] = cargo ? ['cargo', 'cargo', 'cargo'] : old ? ['prop', 'prop', 'heavy'] : ['fighter', 'attacker', 'bomber'], { fill } = livery(c); if (n[2] && !part[2] && m > 1) { part[part[1] > part[0] ? 1 : 0]--; part[2]++; }
  const room = part[2] ? 1.5 : 1, co = Math.cos(L.h), si = Math.sin(L.h); return [2, 1, 0].flatMap(k => Array<number>(part[k]).fill(k)).map((k, i) => { const row = i + 1 >> 1, slot: Spot = [-row * 20 * room, (i & 1 ? -1 : 1) * row * 18 * room], [x, y] = off(L.x, L.y, co * slot[0] - si * slot[1], si * slot[0] + co * slot[1]); return { x, y, h: L.h, v: L.v, k: names[k], em: LOOK[names[k]][0], fill, slot, bank: 0, a: -.12 * i, foe: null, look: 0, gun: 0, bias: 0, pep: any(.9, 1.12), die: Infinity, aimed: false, fell: 0, trail: [] }; });
}
function follow(p: Plane, L: Leader, dt: number) { const co = Math.cos(L.h), si = Math.sin(L.h), [x, y] = off(L.x, L.y, co * p.slot[0] - si * p.slot[1], si * p.slot[0] + co * p.slot[1]), [ex, ey] = gap(p, { x, y }), vx = co * L.v + ex * 2.2, vy = si * L.v + ey * 2.2; p.bank += (steer(p, Math.atan2(vy, vx), cl(Math.hypot(vx, vy), L.v * .6, L.v * 1.9), LOOK[p.k][1] * 1.2, dt) - p.bank) * Math.min(1, dt * 8); }
/** Every pilot tries to get behind an enemy, breaks away now and then, and stays near the fight. */
function dogfight(p: Plane, foes: Plane[], s: Show, dt: number) {
  if (!p.foe || p.foe.fell || s.t > p.look) { p.look = s.t + any(.7, 1.6); p.bias = Math.random() < .35 ? any(-1.3, 1.3) : any(-.25, .25); let bs = 1e9; p.foe = null; for (const f of foes) if (!f.fell) { const d = gap(p, f)[2] * any(.5, 1.5); if (d < bs) { bs = d; p.foe = f; } } }
  const [mx, my, md] = gap(p, s.mid); let to = Math.atan2(my, mx) + 1.2; if (p.foe) { const f = p.foe, [x, y, d] = gap(p, f); to = Math.atan2(y - Math.sin(f.h) * 18, x - Math.cos(f.h) * 18) + p.bias; let aim = Math.atan2(y, x) - p.h; aim -= Math.round(aim / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(aim) < .34 && d < 130 && s.t > p.gun) { tracer(p.x, p.y, p.h + aim * .8 + any(-.05, .05)); p.gun = s.t + (Math.random() < .14 ? any(.3, .7) : .055); } }
  if (md > 82) to = Math.atan2(my, mx) + p.bias * .3; p.bank += (steer(p, to, 158 * p.pep, LOOK[p.k][1] * p.pep, dt) - p.bank) * Math.min(1, dt * 9);
}
/** Hit: it burns, spins, gets smaller on its way down, and ends on the ground or in the sea. */
function fall(p: Plane, dt: number) { if (!p.fell) boom(p.x, p.y, .8); p.fell += dt; p.h += (p.bias < 0 ? -1 : 1) * 3.4 * dt; steer(p, p.h, 70, 0, dt); if (Math.random() < dt * 34) spark(p.x, p.y, Math.random() < .5 ? '#2b2624' : '#79716b', any(.8, 1.3), 2.5, any(6, 10), .6, { p: 1.1, vy: -5 }); if (Math.random() < dt * 24) spark(p.x, p.y, '#ff8a2a', .28, 5, 2, .95); if (p.fell >= FALL) { if (cellAt(p.x, p.y) < 0) splash(p.x, p.y, 1); else boom(p.x, p.y, .5); p.a = 0; } }
/** So many of these are not coming back. */
function doom(P: Plane[], lost: number, all: number, from: number, to: number) { const n = lost && P.length ? cl(Math.round(P.length * lost / all), 1, lost < all ? Math.max(1, P.length - 1) : P.length) : 0, L = P.slice().sort(() => Math.random() - .5).slice(0, n); if (P.length === 1 && lost < all * .5) return; L.forEach((p, i) => { p.die = from + (to - from) * (i + any(.2, .8)) / n; }); }

// ================================================================ raids
/** Show a raid, unless it is far from what is on the screen or the sky is full. Ships it sank go down when the bombs fall. */
tower.fly = r => {
  const hits = r.fleet && r.hit ? claim(r.hit) : [], from = r.deck && whereIs(r.deck) || r.from, d = r.fleet && whereIs(r.fleet), to: Spot = d || r.to, see = (p: Spot) => onScreen(...toScreen(...p), 90), way = gap(land(from), land(to))[2]; if (calm.matches || shows.length >= MOST || shows.filter(s => s.r.battle === r.battle).length > 2 || !see(to) && !see(from) && !see([(from[0] + dxw(to[0] - from[0]) / 2 + WQ) % WQ, (from[1] + to[1]) / 2])) { for (const f of hits) f(); return; }
  const v = cl(way / 3.8, 150, 480), a = leader(from, to, v), b = leader(r.base, to, 170), s: Show = { r, t: 0, stage: 'out', until: 0, A: wing(r.c, r.sent, a), B: r.met ? wing(r.by, [r.met, 0, 0], b) : [], a, b, from, mid: a, goal: () => r.fleet && whereIs(r.fleet) || to, hits }; b.v = cl(gap(b, land(to))[2] / Math.max(.8, way / v * .75), 130, 480); shows.push(s);
};
function meet(s: Show) { const { a, b, r } = s, [x, y] = off(a.x, a.y, gap(a, b)[0] / 2, gap(a, b)[1] / 2), long = cl(2.6 + .24 * (s.A.length + s.B.length), 2.8, 5); s.stage = 'fight'; s.mid = { x, y, h: a.h, v: 0 }; s.until = s.t + long; doom(s.A, r.lost[0] + r.lost[1] + r.lost[2], r.sent[0] + r.sent[1] + r.sent[2], s.t + .8, s.until - .2); doom(s.B, r.shot, r.met, s.t + .8, s.until - .2); }
function strike(s: Show) {
  const { r, a } = s, [x, y] = s.goal(), co = Math.cos(a.h), si = Math.sin(a.h), load = .3 * r.sent[0] + r.sent[1] + 4 * r.sent[2], n = r.task === 'sweep' ? 0 : cl(Math.round(Math.sqrt(load) * 1.3), 2, 10); s.stage = 'home'; s.until = s.t;
  for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (r.fleet ? 14 : 10), v = any(-15, 15), [px, py] = off(x, y, co * u - si * v, si * u + co * v), t = .1 + i * .085; if (r.fleet) splash(px, py, 1.2, t); else boom(px, py, (r.task === 'city' ? 1.1 : .75) * any(.75, 1.2), t); } s.hits.forEach((f, i) => later(.4 + i * .3, f)); s.hits = [];
  if (!s.r.met) doom(s.A, r.lost[0] + r.lost[1] + r.lost[2], r.sent[0] + r.sent[1] + r.sent[2], s.t + .25, s.t + 1.1);
}
function act(s: Show, dt: number) {
  const { a, b, r } = s, goal = land(s.goal()), v = a.v; s.t += dt; let near = 1e9;
  if (s.stage === 'out' || s.stage === 'in') { near = chase(a, goal, v, dt); const d = s.stage === 'out' && s.B.length ? chase(b, a, b.v, dt) : 1e9; if (d < 100 || d < 1e9 && near < 60) meet(s); else if (near < 34) strike(s); } else if (s.stage === 'fight') { steer(a, a.h + .8, v * .7, .75, dt); a.v = v; if (s.t > s.until) s.stage = 'in'; } else near = chase(a, land(s.from), Math.min(v, 230), dt);
  if (s.stage === 'in' || s.stage === 'home') chase(b, land(r.base), 190, dt); const back = s.stage === 'home' && (near < 70 || s.t - s.until > 6), rest = (s.stage === 'in' || s.stage === 'home') && (gap(b, land(r.base))[2] < 70 || s.t > 20);
  const p = s.A[Math.random() * s.A.length | 0]; if (p && r.task !== 'sweep' && near < 210 && s.stage !== 'home' && Math.random() < dt * 9) { const [x, y] = off(p.x, p.y, any(-26, 26), any(-26, 26)); spark(x, y, '#5d5651', any(.5, .9), 1.5, any(5, 8), .7, { p: 1.1 }); spark(x, y, '#ffd08a', .1, 5, 2, .9); } // anti-aircraft fire
  for (const [P, foes, L, away] of [[s.A, s.B, a, back], [s.B, s.A, b, rest]] as [Plane[], Plane[], Leader, boolean][]) for (const p of P) {
    if (p.a <= 0 && p.fell) continue; if (p.fell || s.t >= p.die) { fall(p, dt); continue; } p.a = away ? p.a - dt * 1.8 : Math.min(1, p.a + dt * 2.4);
    if (!p.aimed && s.t > p.die - .55) { p.aimed = true; const f = foes.filter(f => !f.fell).sort((f, g) => gap(p, f)[2] - gap(p, g)[2])[0]; if (f && G.year < 1958) f.foe = p; else { const [x, y] = f ? [f.x, f.y] : off(goal.x, goal.y, any(-30, 30), any(-30, 30)); missile(x, y, () => [p.x, p.y], () => {}, .55); } }
    if (s.stage === 'fight' && LOOK[p.k][1] > 2) dogfight(p, foes, s, dt); else follow(p, L, dt);
  }
  s.A = s.A.filter(p => p.a > 0 || !p.fell && !back); s.B = s.B.filter(p => p.a > 0 || !p.fell && !rest);
}

// ================================================================ drawing
function paint(S: Sprites, p: Plane) {
  const s = big(), n = p.trail.length, [x, y] = toScreen(p.x, p.y), down = p.fell / FALL, a = cl(p.a, 0, 1); if (!n || Math.hypot(...(gap({ x: p.trail[n - 2], y: p.trail[n - 1] }, p).slice(0, 2) as Spot)) > 7) { p.trail.push(p.x, p.y); if (n > 24) p.trail.splice(0, 2); }
  if (a <= 0 || !onScreen(x, y)) return; if (!p.fell) for (let i = 2; i < p.trail.length; i += 2) { const [x0, y0] = toScreen(p.trail[i - 2], p.trail[i - 1]), [x1, y1] = toScreen(p.trail[i], p.trail[i + 1]), l = Math.hypot(x1 - x0, y1 - y0); if (l < 60) S.box((x0 + x1) / 2, (y0 + y1) / 2, l + .6, 1.5 * s, .7, ink('#eef4fb', .34 * a * i / p.trail.length), 0, 0, Math.atan2(y1 - y0, x1 - x0)); }
  const em = p.em * s * lerp(1, .5, down) * lerp(.6, 1, a), up = 1 - down; if (cam.z > .5) S.craft(p.k, x + 8 * s * up, y + 13 * s * up, em * .9, p.h, ink('#000', .26 * a)); if (!p.fell && LOOK[p.k][1] > 2 && G.year >= 1946) S.glow(x - Math.cos(p.h) * em * .5, y - Math.sin(p.h) * em * .5, 4.4 * s, ink('#ffb060', .85 * a), 1.5);
  S.craft(p.k, x, y, em, p.h, ink(p.fill, a), ink('#1a1f2a', .8 * a), { line: ink('#05080d', .95 * a), rim: Math.max(1, 1.35 * s), flat: 1 - .5 * Math.abs(p.bank) });
}
/** Everything in the air. dt: seconds on the clock of the effects. */
export function drawPlanes(S: Sprites, dt: number) {
  known ??= new Set(); for (const x of G.aid) if (!known.has(x.id)) { known.add(x.id); if (calm.matches) continue; const from: Spot = [cx[x.from], cy[x.from]], to: Spot = [cx[x.to], cy[x.to]], a = leader(from, to, cl(gap(land(from), land(to))[2] / 5, 110, 420)); lifts.push({ x, a, P: wing(x.a, [0, 0, cl(x.n * 2, 3, 12)], a, true), to, t: 0 }); }
  for (const s of shows) { act(s, dt); for (const p of s.A) paint(S, p); for (const p of s.B) paint(S, p); } shows = shows.filter(s => s.A.length + s.B.length);
  for (const l of lifts) { l.t += dt; const there = chase(l.a, land(l.to), l.a.v, dt) < 45 || l.t > 12; for (const p of l.P) { follow(p, l.a, dt); p.a = there ? p.a - dt * 2 : Math.min(1, p.a + dt * 2); paint(S, p); } l.P = l.P.filter(p => !(there && p.a <= 0)); } lifts = lifts.filter(l => l.P.length);
  const put: [number, number][] = []; for (const l of lifts.slice().sort((p, q) => q.x.men - p.x.men)) { const [x, y0] = toScreen(l.a.x, l.a.y), y = y0 + 34 * big() + 10; if (put.length > 5 || put.some(q => Math.abs(q[0] - x) < 132 && Math.abs(q[1] - y) < 26)) continue; put.push([x, y]); plate(S, x, y, 20, livery(l.x.b).edge, cl(l.P[0].a, 0, 1), [l.x.a, l.x.men.toLocaleString('en-US') + ' troops'], false); }
}
/** Marks on air battles that are going on: who fights, and how many aircraft each side has lost. */
const marks = new Map<number, { a: number; t: number }>();
export function drawSkies(S: Sprites, dt: number) {
  if (cam.z < .55) return; let n = 0; for (const b of G.skies.slice().sort((p, q) => q.n[0] + q.n[1] - p.n[0] - p.n[1])) { const m = marks.get(b.id) || { a: 0, t: 0 }, on = (aloft(b) || m.t > 0 && m.t < 3) && b.lost[0] + b.lost[1] > 0 && n < 5; m.t += dt; m.a = cl(m.a + (on ? dt : -dt) * 3, 0, 1); if (m.a <= 0) { marks.delete(b.id); continue; } marks.set(b.id, m); const [x, y] = toScreen(b.x, b.y); if (plate(S, x, y + 26 * big() + 12, 19, [226, 232, 240], m.a, [b.a, '−' + b.lost[0], G.year < 1946 ? '@prop' : '@fighter', '−' + b.lost[1], b.d])) n++; }
}
