// Fleets on the map: ships in formation with their wakes, battles at sea with shells, missiles and sinking ships, and guns turned on a coast.
import { WQ, cl, cx, cy, dxw, water } from './geo.ts';
import { C, G, type Fleet, type SeaBattle } from './state.ts';
import { HUES } from './camps.ts';
import { afloat, deck, fleetOf, ships } from './seawar.ts';
import { cellAt } from './shapes.ts';
import { calm, cam, ease, lerp, toScreen, unroll } from './camera.ts';
import { block } from './labels.ts';
import { shout } from './overlay.ts';
import { ink, wide, type RGB, type Sprites } from './sprites.ts';
import { any, big, boom, clock, gap, later, missile, off, onScreen, plate, shell, spark, splash, unit, unsmoke, type Spot } from './sparks.ts';
import type { Craft } from './craft.ts';

/** Shape and length of each kind of ship. */
const HULL: [Craft, number][] = [['carrier', 58], ['battleship', 48], ['destroyer', 38], ['frigate', 31], ['submarine', 33], ['transport', 40]];
/** Places in a formation, ahead and to the right of the flagship, and the zoom from which each is filled. */
const SLOTS: [number, number, number][] = [[0, 0, 0], [41, -21, .3], [41, 21, .34], [-4, -38, .6], [-4, 38, .66], [-45, -21, .95], [-45, 21, 1], [82, 0, 1.7], [-84, 0, 1.8]];
interface Boat { k: number; x: number; y: number; h: number; a: number; /** how far from the flagship it sails, 1 is its place, and whether there is water */ pull: number; room: number; gun: number; burn: number; dead: number }
interface Sail { c: number; x: number; y: number; h: number; v: number; a: number; /** how far it is moved aside to keep clear of other fleets, in units of size */ dx: number; dy: number; way: number[]; sort: string; B: Boat[]; held: Fight | null }
/** A battle as it is shown: it takes at least a few seconds, however fast the days go by. */
interface Fight { b: SeaBattle; x: number; y: number; /** the zoom at which its place was chosen */ z: number; t: number; turn: number; a: number; S: [Boat[], Boat[]]; left: number[] }
const sails = new Map<number, Sail>(), fights = new Map<number, Fight>(); let wrecks: { b: Boat; fill: RGB }[] = [], fresh: (() => void)[] = [], known: Set<number> | null = null, plates: { id: number; box: [number, number, number, number] }[] = [], beat = 0, stir = false, zoom = 0;
export const clear = () => { sails.clear(); fights.clear(); wrecks = []; fresh = []; plates = []; known = null; }, /** Is anything at sea still moving? */ busy = () => stir || fights.size + wrecks.length + fresh.length > 0;
/** The fleet the player has picked. */
export const chosen = { id: 0 };
const boat = (k: number, x: number, y: number, h: number, a = 0): Boat => ({ k, x, y, h, a, pull: 1, room: 1, gun: any(.2, 1.4), burn: 0, dead: 0 });
/** Colours of a country's ships and aircraft: its side in the war, washed out like paint. */
export const livery = (c: number) => { const h = C[c].hue, edge: RGB = h < 0 ? [150, 170, 194] : HUES[h].edge; return { edge, fill: edge.map((v, i) => lerp(v, [216, 224, 232][i], .5)) as RGB }; };
/** Which ships stand for a fleet: the largest first, then the others about as common as they are. */
function muster(n: number[], m: number) { const got = [0, 0, 0, 0, 0], out: number[] = [], add = (i: number) => { got[i]++; out.push(i); }, top = n.findIndex(v => v > 0); if (top >= 0) add(top); while (out.length < m) { let b = -1, bs = 0; n.forEach((v, i) => { const s = got[i] < v ? v * [3, 2.4, 1.2, 1, 1][i] / (got[i] + 1) ** 1.5 : 0; if (s > bs) { bs = s; b = i; } }); if (b < 0) break; add(b); } return out; }

// ================================================================ ships
function hull(S: Sprites, b: Boat, fill: RGB, see: number, pace: number, [x, y] = toScreen(b.x, b.y)) { // pace: how strong the wake is, 0-1
  const s = big(), a = b.a * see; if (a < .02 || !onScreen(x, y)) return; const [name, len] = HULL[b.k], em = len * s, co = Math.cos(b.h), si = Math.sin(b.h), sub = b.k === 4;
  const foam = (u0: number, u1: number, v0: number, v1: number, w: number, o: number) => { const x0 = x + (co * u0 - si * v0) * em, y0 = y + (si * u0 + co * v0) * em, x1 = x + (co * u1 - si * v1) * em, y1 = y + (si * u1 + co * v1) * em; S.box((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0), w * s, w * s / 2, ink('#e6f1ff', o * a), 0, 0, Math.atan2(y1 - y0, x1 - x0)); };
  if (pace > .08) { const l = .1 + .4 * pace; for (let i = 0; i < 3; i++) foam(-.44 - l * i / 3, -.44 - l * (i + 1) / 3, 0, 0, sub ? 1.6 : 2.6 + 1.1 * i, (.36 - .13 * i) * pace); if (!sub) for (const d of [-1, 1]) for (let i = 0; i < 2; i++) foam(.34 - .46 * i, .34 - .46 * (i + 1), d * (.05 + .07 * i), d * (.05 + .07 * (i + 1)), 1.4, (.34 - .18 * i) * pace); }
  const age = b.dead ? clock.t - b.dead : 0, down = ease(1.5, 3.3, age); S.craft(name, x, y, em * (1 - .12 * down), b.h, ink(fill, a * (1 - down) * (sub ? .8 : 1)), ink('#141a24', .82 * a * (1 - down)), { line: ink('#04070c', .92 * a * (1 - down)), rim: Math.max(1.1, 1.5 * s), flat: 1 - .45 * ease(.6, 2.6, age) });
}
/** One of the ships that carry a landing, at a place on the screen. */
export const troopship = (S: Sprites, x: number, y: number, h: number, c: number, a: number) => hull(S, boat(5, 0, 0, h, a), livery(c).fill, 1, .8, [x, y]);
/** Smoke and fire on a ship that was hit. */
function smoulder(b: Boat, dt: number) { if (!(b.dead && clock.t - b.dead < 2.7 || b.burn > clock.t) || Math.random() > dt * (b.dead ? 26 : 12)) return; const [x, y] = off(b.x, b.y, any(-9, 9), any(-4, 4)); spark(x, y, '#1d1917', any(.9, 1.6), 3, any(9, 14), .5, { vx: any(4, 12), vy: any(-20, -10), p: 1.1 }); spark(x, y, '#ff8a2a', .3, 4, 2, .9); }
function doom(b: Boat) { b.dead = clock.t; const hit = (s: number) => { const [x, y] = off(b.x, b.y, Math.cos(b.h) * any(-14, 14), Math.sin(b.h) * any(-14, 14)); boom(x, y, s); }; hit(1.15); later(.45, () => hit(.8)); later(1, () => hit(.95)); later(2.5, () => splash(b.x, b.y, 2)); }

// ================================================================ fleets under way
/** Where a fleet is shown at the moment; in a battle, where its carrier or one of its ships is. */
export function whereIs(id: number): Spot | null { const q = sails.get(id); if (!q) return null; const H = q.held, L = H?.S[H.b.fleets[0].includes(id) ? 0 : 1].filter(b => !b.dead && b.a > .4) ?? [], o = L.find(b => !b.k) ?? L[L.length >> 1] ?? H; return o ? [o.x, o.y] : off(q.x, q.y, q.dx, q.dy); }
function sail(q: Sail, f: Fleet, dt: number) { // the ships follow the real course point by point, so they never cut across land
  const W = q.way, n = W.length; if (n ? W[n - 2] !== f.x || W[n - 1] !== f.y : q.x !== f.x || q.y !== f.y) W.push(f.x, f.y); if (q.held) return;
  let L = 0, x = q.x, y = q.y; for (let i = 0; i < W.length; i += 2) { L += Math.hypot(dxw(W[i] - x), W[i + 1] - y); x = W[i]; y = W[i + 1]; } L /= unit();
  if (L > 1400 || calm.matches && L) { q.a -= dt * 4; if (q.a <= 0 || calm.matches) { q.x = f.x; q.y = f.y; q.way = []; } return; } const most = 120 * Math.max(1, clock.rate) ** 2; q.v += (Math.min(L / .45, most) - q.v) * Math.min(1, dt * 4); if (L < .5) { q.v = 0; q.way = []; return; }
  let go = q.v * dt * unit(), to = q.h; while (go > 0 && W.length) { const dx = dxw(W[0] - q.x), dy = W[1] - q.y, d = Math.hypot(dx, dy); if (d > 1) to = Math.atan2(dy, dx); if (d <= go) { q.x = W[0]; q.y = W[1]; W.splice(0, 2); go -= d; } else { q.x = (q.x + dx * go / d + WQ) % WQ; q.y += dy * go / d; break; } }
  let d = to - q.h; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; q.h += cl(d, -2.6 * dt * clock.rate, 2.6 * dt * clock.rate);
}
/** Is there a plate already where one of this size would go? */
const crowded = (x: number, y: number, w: number, h: number) => plates.some(({ box: [l, t, bw, bh] }) => Math.abs(l + bw / 2 - x) < (bw + w) / 2 + 2 && Math.abs(t + bh / 2 - y) < (bh + h) / 2 + 2);
/** Fleets that would lie on top of each other, or in the middle of a battle that is not theirs, move apart as far as there is water. */
function aside(q: Sail, real: number) {
  let tx = 0, ty = 0; const from = (o: { x: number; y: number }, ox: number, oy: number, room: number) => { const [x, y] = gap(o, q), dx = x + q.dx - ox, dy = y + q.dy - oy, d = Math.hypot(dx, dy) || 1; if (d < room) { tx += dx / d * (room - d); ty += dy / d * (room - d); } };
  for (const o of sails.values()) if (Math.abs(o.y - q.y) < 500 && o !== q && o.a > .3 && !o.held) from(o, o.dx, o.dy, 105); for (const f of fights.values()) from(f, 0, 0, 170); if (!tx && !ty) { q.dx *= 1 - real * .4; q.dy *= 1 - real * .4; return; }
  const l = Math.hypot(tx, ty), go = Math.min(l, 45) * real, dx = q.dx + tx / l * go, dy = q.dy + ty / l * go; if (Math.hypot(dx, dy) < 190 && cellAt(...off(q.x, q.y, dx, dy)) < 0) { q.dx = dx; q.dy = dy; }
}
function fleets(S: Sprites, dt: number, real: number, tags: boolean) {
  const z = cam.z, s = big(), here = new Set<number>(); beat++; stir = false;
  for (const f of G.fleets.slice().sort((a, b) => +(b.id === chosen.id) - +(a.id === chosen.id) || ships(b) - ships(a))) {
    here.add(f.id); let q = sails.get(f.id); if (!q) sails.set(f.id, q = { c: f.c, x: f.x, y: f.y, h: Math.atan2(f.y - cy[f.port], dxw(f.x - cx[f.port])), v: 0, a: 0, dx: 0, dy: 0, way: [], sort: '', B: [], held: null }); sail(q, f, dt); if (q.held) continue;
    const moored = !afloat(f) && q.v < 1, show = !moored || z > 1.1 || f.user, seen = q.a; q.a = cl(q.a + (show ? real : -real) * 3, 0, 1); if (q.a !== seen || q.v > 0) stir = true; if (q.a && !moored) aside(q, real); const [x, y] = toScreen(...off(q.x, q.y, q.dx, q.dy)); if (!q.a || !onScreen(x, y, 130 * s)) continue;
    const kinds = muster(f.ships, moored ? 3 : SLOTS.length), sort = kinds.join(''); if (sort !== q.sort) { const old = q.B; q.B = kinds.map((k, i) => old[i]?.k === k ? old[i] : boat(k, q.x, q.y, q.h)); q.sort = sort; }
    const { edge, fill } = livery(f.c), mid = off(q.x, q.y, q.dx, q.dy), co = Math.cos(q.h), si = Math.sin(q.h), pack = moored ? .62 : 1, pace = cl(q.v / 70, 0, 1);
    q.B.forEach((b, i) => { // a ship whose place in the formation is on land moves up to the flagship
      const [u, v, min] = SLOTS[i], sway = moored ? 0 : Math.sin(clock.t * .9 + i * 2.1) * 1.2, at = (p: number) => off(q.x, q.y, q.dx + (co * u - si * v) * pack * p, q.dy + (si * u + co * v) * pack * p + sway); if ((beat + i) % 9 === 0 || !b.a) b.room = i ? [1, .6].find(p => cellAt(...at(p)) < 0) ?? 0 : 1; b.pull += (b.room - b.pull) * Math.min(1, real * 5); const was = b.a;
      [b.x, b.y] = at(b.pull); b.h = q.h; b.a = cl(b.a + (z > min && b.room ? real : -real) * 3.5, 0, 1); if (b.a !== was) stir = true; hull(S, b, fill, q.a, pace); smoulder(b, dt);
    });
    if (f.id === chosen.id) S.ring(x, y, 58 * s, 1.6, ink('#ffe08a', .9 * q.a)); if (f.user && f.way.length || f.id === chosen.id && f.way.length) { const P = unroll([mid, ...f.way.filter(w => w[2] > f.run).map((w): Spot => [w[0], w[1]])]); S.path(P, 1.8, ink('#ffe9b0', .75), 7, 6); const e = P.at(-1)!; S.ring(e[0], e[1], 7, 1.8, ink('#ffe9b0', .95)); }
    if (!tags || (moored ? !(z > 2.2 || f.user && z > .5) : z < .27 && f.id !== chosen.id)) continue; const h = z < .6 ? 17 : 20, ty = y - (moored ? 20 : 30) * s - h * .7, w = h * 3.4; if (crowded(x, ty, w, h)) continue;
    const box = plate(S, x, ty, h, f.id === chosen.id ? [255, 224, 138] : edge, q.a, [f.c, '@ship', String(ships(f))], false); if (box) { plates.push({ id: f.id, box }); block(...box); }
  }
  for (const id of sails.keys()) if (!here.has(id)) sails.delete(id);
}
/** The fleet under a point of the screen, 0 for none. */
export function fleetAt(x: number, y: number) { const p = plates.find(({ id, box: [l, t, w, h] }) => id && x > l - 6 && x < l + w + 6 && y > t - 8 && y < t + h + 8); if (p) return p.id; for (const [id, q] of sails) { const [sx, sy] = toScreen(...off(q.x, q.y, q.dx, q.dy)); if (q.a > .5 && !q.held && Math.hypot(sx - x, sy - y) < 30 * big()) return id; } return 0; }

// ================================================================ battles
const crew = (b: SeaBattle, s: number) => b.lost[s].map((v, i) => v + b.fleets[s].reduce((n, id) => n + (fleetOf(id)?.ships[i] || 0), 0)), left = (b: SeaBattle, s: number) => b.end === undefined ? b.fleets[s].reduce((n, id) => { const f = fleetOf(id); return n + (f ? ships(f) : 0); }, 0) : Math.max(0, b.n[s] - b.lost[s].reduce((x, y) => x + y, 0));
/** The lines lie where there is the most water, at the battle or a little further out. th: the direction they would like. */
function settle(q: Fight, th: number) {
  const [x0, y0] = water(q.b.x, q.b.y) ?? [q.b.x, q.b.y], { x, y } = q; let best = -1e9; q.z = cam.z;
  for (let k = 0; k < 25 && best < 20; k++) {
    const far = Math.ceil(k / 8) * Math.min(120, 170 / unit()), [mx, my] = off(x0, y0, Math.cos(k * Math.PI / 4) * far, Math.sin(k * Math.PI / 4) * far); if (k && cellAt(mx, my) >= 0) continue;
    for (let i = 0; i < 12 && best < 20; i++) { const a = th + (i + 1 >> 1) * (i & 1 ? 1 : -1) * Math.PI / 12, co = Math.cos(a), si = Math.sin(a); let n = -i * .15 - far / 60; for (const u of [-92, -47, 47, 92]) for (const v of [-120, -60, 0, 60, 120]) if (cellAt(...off(mx, my, co * u - si * v, si * u + co * v)) < 0) n++; if (n > best) { best = n; q.turn = a - q.t * .04; q.x = mx; q.y = my; } }
  }
  for (const o of q.S.flat()) if (!o.dead) { o.x = (o.x + dxw(q.x - x) + WQ) % WQ; o.y += q.y - y; }
}
function open(b: SeaBattle) {
  const q: Fight = { b, x: b.x, y: b.y, z: 1, t: 0, turn: 0, a: 0, S: [[], []], left: [0, 0] }, from = b.fleets.map(L => { const p = L.map(id => sails.get(id)).find(p => p); return p ? { x: p.x, y: p.y } : null; }), [dx, dy] = from[0] && from[1] ? gap(from[0], from[1]) : [any(-1, 1), any(-1, 1)]; settle(q, Math.atan2(dy, dx));
  for (const s of [0, 1]) { const all = crew(b, s), kinds = muster(all.some(v => v) ? all : [0, 0, 1, 2, 0], 6), lead = b.fleets[s].map(id => sails.get(id)).find(p => p); q.S[s] = kinds.map((k, i) => { const o = lead?.B[i], p = o?.a && gap(o, q)[2] < 240 ? [o.x, o.y] : off(q.x, q.y, Math.cos(q.turn) * (s ? 130 : -130) + any(-30, 30), Math.sin(q.turn) * (s ? 130 : -130) + any(-30, 30)); return boat(k, p[0], p[1], o?.h ?? q.turn + (s ? Math.PI : 0), cellAt(p[0], p[1]) < 0 ? .01 : 0); }); }
  for (const id of b.fleets.flat()) { const p = sails.get(id); if (p) p.held = q; } fights.set(b.id, q);
}
function fire(q: Fight, s: number, b: Boat) {
  const L = q.S[1 - s].filter(e => !e.dead && e.a > .4), e = L[Math.random() * L.length | 0]; if (!e) return; const hit = Math.random() < .28, dx = any(-20, 20), dy = any(-20, 20), to = (): Spot => hit ? [e.x, e.y] : off(e.x, e.y, dx, dy), end = () => { const [x, y] = to(); if (hit) { boom(x, y, .5); e.burn = clock.t + 2; } else splash(x, y, .9); };
  if (b.k === 4) missile(b.x, b.y, to, end, 1.5); else if (G.year > 1965 && Math.random() < .4) missile(b.x, b.y, to, end, .7); else for (let i = 0; i < (b.k === 1 ? 3 : 1); i++) later(i * .07, () => { const [x, y] = off(b.x, b.y, any(-8, 8), any(-3, 3)); shell(x, y, to, end, gap(b, e)[2]); }); // torpedoes, missiles, salvoes
}
function battle(S: Sprites, q: Fight, dt: number) {
  if (cam.z === zoom && Math.abs(Math.log(zoom / q.z)) > .35) { settle(q, q.turn + q.t * .04); unsmoke(); } const { b } = q, over = b.end !== undefined || !G.seas.includes(b), s = big(), th = q.turn + q.t * .04; q.t += dt; q.a = cl(q.a + (over && q.t > 5 ? -dt : dt) * 2.2, 0, 1); if (!q.a) { fights.delete(b.id); for (const p of sails.values()) if (p.held === q) { p.held = null; const L = q.S[b.fleets[0].some(id => sails.get(id) === p) ? 0 : 1].find(o => !o.dead && o.room); p.x = L?.x ?? q.x; p.y = L?.y ?? q.y; p.h = L?.h ?? p.h; p.a = p.dx = p.dy = 0; } return; }
  for (const id of b.fleets.flat()) { const p = sails.get(id); if (p && !p.held && !over) p.held = q; } const co = Math.cos(th), si = Math.sin(th);
  for (const k of [0, 1]) {
    const L = q.S[k], alive = L.filter(o => !o.dead), out = k ? 1 : -1, { fill } = livery(k ? b.d : b.a), line = alive.filter(o => o.k && o.k < 4), rest = alive.filter(o => !line.includes(o)); let u = -line.reduce((n, o) => n + HULL[o.k][1] + 11, 0) / 2, r = -(rest.length - 1) * 32; q.left[k] = left(b, k);
    for (const [i, o] of L.entries()) { // a ship whose place is on land moves closer, and none is shown on land
      if (o.room || !o.dead) o.a = cl(o.a + (o.room ? dt : -dt) * 2, 0, 1); if (o.dead) { hull(S, o, fill, q.a, 0); smoulder(o, dt); continue; } let across = 47, along = r; if (line.includes(o)) { along = u + HULL[o.k][1] / 2; u += HULL[o.k][1] + 11; } else { across = o.k ? 27 : 92; r += 64; }
      const at = (p: number) => off(q.x, q.y, (co * out * across - si * along) * p, (si * out * across + co * along) * p); if ((beat + i) % 5 === 0) { o.pull = [1, .7].find(p => cellAt(...at(p)) < 0) ?? 0; o.room = +(o.pull > 0 && cellAt(o.x, o.y) < 0); }
      const [tx, ty] = at(o.pull || 1), [gx, gy, d] = gap(o, { x: tx, y: ty }), v = Math.min(d * 1.3, 95), step = !o.a && o.pull ? 1 : d > .1 ? v * dt / d : 0; [o.x, o.y] = off(o.x, o.y, gx * step, gy * step); let dh = (v > 16 ? Math.atan2(gy, gx) : th + out * Math.PI / 2) - o.h; dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI; o.h += cl(dh, -2 * dt, 2 * dt); hull(S, o, fill, q.a, cl(.35 + v / 90, 0, 1)); smoulder(o, dt);
      if (o.k && (o.gun -= dt) < 0 && o.a > .4 && q.t > 1 && d < 40 && (!over || q.t < 3.8)) { o.gun = o.k === 4 ? any(1.8, 3.4) : any(.5, 1.5); fire(q, k, o); }
    }
    q.S[k] = L.filter(o => !o.dead || clock.t - o.dead < 3.4);
  }
  const [x, y] = toScreen(q.x, q.y), below = y + 88 * s, em = cl(9 + 4 * s, 11, 15), won = over && b.won !== undefined && b.won >= 0 ? b.won ? b.d : b.a : -1, title = won < 0 ? b.name : C[won].adj + ' victory', w = Math.max(120, wide(title, 'bold') * em); if (!onScreen(x, y, 60) || !q.left[0] && !q.left[1] || crowded(x, below + 9, w, 36)) return; plates.push({ id: 0, box: [x - w / 2, below - 9, w, 36] }); block(x - w / 2, below - 9, w, 36);
  if (cam.z > .3) S.text(title, x, below, em, ink('#fff', q.a), { face: 'bold', line: ink('#070a10', .94 * q.a), rim: 3.4 }); plate(S, x, below + 17, 20, won < 0 ? [226, 232, 240] : livery(won).edge, q.a, [b.a, String(q.left[0]), '@swords', String(q.left[1]), b.d], false);
}
/** Ships that went down a moment ago and are not shown yet: the last few, for a raid that wants to show them itself. */
export const claim = (n: number) => fresh.splice(Math.max(0, fresh.length - n));
deck.sink = (f, k, b) => {
  const id = f.id, c = f.c, far = whereIs(id) ?? [f.x, f.y]; if (!k) shout(far[0], far[1], 'CARRIER SUNK', '#ff6a5a', C[c].name); fresh.push(() => {
    const q = b && fights.get(b.id), side = b && b.fleets[0].includes(id) ? 0 : 1, L = q ? q.S[side].filter(o => !o.dead) : [], seen = L.filter(o => o.a > .4); if (q && L.length) { const o = seen.find(o => o.k === k) ?? seen.at(-1); if (!o) return; doom(o); if (left(q.b, side) >= L.length) later(1.2, () => { const [x, y] = off(o.x, o.y, Math.cos(q.turn) * (side ? 90 : -90), Math.sin(q.turn) * (side ? 90 : -90)); q.S[side].push(boat(muster(crew(q.b, side), 1)[0] ? 2 + (Math.random() * 2 | 0) : 2, x, y, o.h)); }); return; } // another ship closes the gap
    const at = sails.get(id)?.B.filter(o => o.a > .5 && o.k === k)[0] ?? null, [x, y] = at ? [at.x, at.y] : off(far[0], far[1], any(-20, 20), any(-14, 14)), o = boat(k, x, y, at?.h ?? any(0, 6), 1); wrecks.push({ b: o, fill: livery(c).fill }); doom(o);
  });
};
deck.shell = (f, cell) => { const q = sails.get(f.id), B = q?.B.filter(b => b.a > .5 && b.k && b.k < 4); if (!q || !B?.length || calm.matches || !onScreen(...toScreen(q.x, q.y))) return; for (let i = 0; i < 5; i++) later(i * .17 + any(0, .1), () => { const b = B[i % B.length], dx = any(-15, 15), dy = any(-15, 15); shell(b.x, b.y, () => off(cx[cell], cy[cell], dx, dy), () => boom(...off(cx[cell], cy[cell], dx, dy), .6), gap(b, { x: cx[cell], y: cy[cell] })[2]); }); };

/** Everything at sea. dt: seconds on the clock of the effects, real: seconds that have really gone by, tags: with plates. */
export function drawFleets(S: Sprites, dt: number, real: number, tags: boolean) {
  known ??= new Set(G.seas.filter(b => b.end !== undefined).map(b => b.id)); for (const b of G.seas) if (!known.has(b.id)) { known.add(b.id); if (!calm.matches && fights.size < 6) open(b); }
  for (const f of fresh.splice(0)) { const late = [...fights.values()].some(q => q.t < 1.4); late ? later(any(1.3, 3), f) : f(); }
  plates = []; for (const q of fights.values()) battle(S, q, dt); fleets(S, dt, real, tags); wrecks = wrecks.filter(w => clock.t - w.b.dead < 3.4); for (const w of wrecks) { hull(S, w.b, w.fill, 1, 0); smoulder(w.b, dt); } zoom = cam.z;
}
