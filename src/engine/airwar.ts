// The war in the air: raids take off, fighters rise against them, and what is shot down is gone.
import { cities, cl, cx, cy, dxw, kmPerQ, kmTo, nbs, place } from './geo.ts';
import { C, G, MAX, adj, at, ctrl, emit, friend, frontOf, hurt, ind, isF, isH, nm, pick, rnd, up, value, type AirBattle, type Country, type Fleet } from './state.ts';
import { KINDS, PLANES, cut, lose } from './forces.ts';
import { afloat, fleetOf, ships, sink, waters, within } from './seawar.ts';

export type Task = 'ground' | 'city' | 'sea' | 'sweep';
type Spot = [number, number];
/** One raid as it went, for the page to show. sent, lost: fighters, attack aircraft, bombers; met, shot: the fighters that rose against it, and how many of those came down; by: whose they were, -1 if none rose. */
export interface Raid { c: number; d: number; task: Task; from: Spot; to: Spot; cell: number; fleet: number; deck: number; sent: number[]; lost: number[]; by: number; base: Spot; met: number; shot: number; hit: number; battle: number }
/** Set by the page, to show every raid. */
export const tower = { fly: null as ((r: Raid) => void) | null };

/** Has there been a raid in this battle over the last days? */
export const aloft = (b: AirBattle) => G.t - b.t < 6;
const fields = [...new Set(cities.map(t => t.cell))]; // every town has an airfield
/** How far aircraft of a time could fly to a target and back, in kilometres: fighters, then heavy bombers. */
const REACH = [[0, 160, 260], [1917, 260, 450], [1930, 500, 1300], [1940, 750, 2400], [1945, 1100, 4200], [1958, 1500, 9500]], reach = () => REACH.reduce((v, r) => G.year >= r[0] ? r : v);
/** The best airfield for a flight to a place: in friendly hands, away from the front, about as far off as is comfortable. */
function field(c: number, x: number, y: number, most: number, like: number, own?: boolean): Spot | null {
  let b = -1, bs = 1e9; const r = most > 3000 ? 1e9 : most / kmPerQ(y) * 1.25;
  for (const t of fields) { if (Math.abs(cy[t] - y) > r || Math.abs(dxw(cx[t] - x)) > r) continue; const h = ctrl[t]; if (!friend[c * MAX + h] || own && h !== c || frontOf[t]) continue; const d = kmTo(cx[t], cy[t], x, y); if (d > most) continue; const s = Math.abs(d - like) * (h === c ? 1 : 1.4) * (.7 + rnd() * .6); if (s < bs) { bs = s; b = t; } }
  return b < 0 ? null : [cx[b], cy[b]];
}
/** Aircraft that are fit and not just back from a flight. */
export const idle = (c: number) => { const k = C[c], s = k.ready * cl(1 - k.tired / (k.air + 1), .15, 1); return k.arms.slice(0, PLANES).map(v => Math.floor(v * s)); };
const wing = (c: number) => (.12 + C[c].tech / 100) ** 1.5 * (.7 + .3 * C[c].mor), sum = (L: number[]) => L.reduce((a, b) => a + b, 0);
/** Whose fighters rise against a raid, and from where. The country under attack first, then its friends, or the carriers of the fleet itself. */
function guard(c: number, d: number, x: number, y: number, prey?: Fleet) {
  if (prey?.ships[0] && idle(d)[0]) return { e: d, free: idle(d)[0], from: [prey.x, prey.y] as Spot };
  for (const e of [d, ...C.filter(k => k.i !== d && k.nw && isH(c, k.i) && isF(d, k.i)).sort((a, b) => b.arms[0] - a.arms[0]).slice(0, 4).map(k => k.i)]) { const free = idle(e)[0], from = free ? field(e, x, y, reach()[1] * .65, 220) : null; if (from) return { e, free, from }; } return null;
}
const MIX: Record<Task, number[]> = { ground: [.3, .6, .1], city: [.3, .3, .4], sea: [.35, .6, .05], sweep: [1, 0, 0] };
/** Send aircraft of a country against a cell or a fleet. False if nothing can reach it. deck: the fleet whose carriers they come from. */
export function raid(c: number, task: Task, cell: number, o: { fleet?: number; deck?: number; big?: boolean } = {}): boolean {
  const k = C[c], prey = o.fleet ? fleetOf(o.fleet) : undefined; if (o.fleet && !prey) return false; const d = prey ? prey.c : ctrl[cell], have = idle(c), all = sum(have); if (!isH(c, d) || !all) return false;
  const x = prey ? prey.x : cx[cell], y = prey ? prey.y : cy[cell], [, near, far] = reach(), flat = o.deck ? fleetOf(o.deck) : G.fleets.find(f => f.c === c && f.ships[0] && afloat(f) && within(f, x, y, Math.min(near, 1100)));
  let from = flat && (o.deck || rnd() < .5) ? null : field(c, x, y, near, near * .33), long = false; const deck = from || !flat ? 0 : flat.id; if (deck) from = [flat!.x, flat!.y];
  if (!from) { if (task === 'sweep' || !have[2]) return false; from = field(c, x, y, far, far * .3, true); if (!from) return false; long = true; } // only heavy bombers get that far
  const n = cl(Math.round(all * .06 * (.7 + rnd() * .6) * (o.big ? 2.5 : 1)), 2, deck ? flat!.ships[0] * 30 : 72); let sent = long ? [0, 0, cl(Math.round(have[2] * .1), 1, 14)] : MIX[task].map((w, i) => Math.min(have[i], Math.round(n * w))); if (task !== 'sweep' && !sent[1] && !sent[2] || !sum(sent)) sent = [Math.min(have[0], n), 0, 0]; const total = sum(sent); if (!total) return false;
  const lost = [0, 0, 0], down = (n: number, by: number) => { while (n-- > 0) { let r = rnd() * sent.reduce((s, v, i) => s + (v - lost[i]) * KINDS[i].mark, 0), i = 0; while (i < 2 && (r -= (sent[i] - lost[i]) * KINDS[i].mark) >= 0) i++; if (sent[i] > lost[i]) lost[i] += lose(c, i, 1, by); } };
  const g = rnd() < cl(.72 + (C[d].tech - k.tech) / 160 + (C[d].sky === 'guard' ? .15 : 0), .25, .95) ? guard(c, d, x, y, prey) : null, met = g ? cl(Math.round(total * (.5 + rnd() * .7)), 1, Math.max(1, Math.ceil(g.free * .12))) : 0, A = (sent[0] + .35 * sent[1] + .2 * sent[2]) * wing(c), D = g ? met * wing(g.e) * 1.2 : 0; let shot = 0;
  if (g) { const fall = Math.min(total, met * 1.6) * .085 * (.5 + rnd()), p = D ** 1.3 / (D ** 1.3 + A ** 1.3 || 1); down(cut(fall * p), g.e); shot = lose(g.e, 0, Math.min(met, cut(fall * (1 - p))), c); C[g.e].tired += met; } down(cut(total * .012 * cl(C[d].tech / 70, .2, 1.4) * (task === 'sweep' ? .3 : 1)), d); k.tired += total; // guns and missiles on the ground always take a toll
  const load = ((task === 'sweep' ? 0 : .25) * (sent[0] - lost[0]) + sent[1] - lost[1] + 4 * (sent[2] - lost[2])) * (g ? cl(.35 + .9 * A / (A + D || 1), .35, 1) : 1) * (.5 + k.tech / 150); let hit = 0;
  if (prey) { const b = G.seas.find(b => b.id === prey.fight) || null; for (let i = cut(load * .024); i > 0 && ships(prey); i--) { sink(prey, c, b); hit++; } prey.org = Math.max(.1, prey.org - cl(load * .004, 0, .12)); }
  else if (task === 'ground') { const p = cl(load / 14, .15, 2.2); for (const u of at[cell]) if (isH(c, u.c)) { const l = u.men * .004 * p; u.men -= l; hurt(u, l); hit += l; u.org = Math.max(.05, u.org - .045 * p); u.ent *= 1 - .08 * p; } }
  else if (task === 'city') { const h = C[d], p = cl(load / 70, .02, .8) * cl(ind[cell] / (h.ind + .01), .002, .25); h.bomb = Math.min(.8, h.bomb + p); h.exh = Math.min(100, h.exh + p * 6); hit = p; }
  const b = note(c, d, x, y, prey ? prey.port : cell, task, total, met, sum(lost), shot, hit, !!prey); tower.fly?.({ c, d, task, from, to: [x, y], cell: prey ? -1 : cell, fleet: o.fleet || 0, deck, sent, lost, by: g ? g.e : -1, base: g ? g.from : [x, y], met, shot, hit, battle: b }); return true;
}
/** Raids close to each other in place and time make up one air battle. */
function note(c: number, d: number, x: number, y: number, cell: number, task: Task, sent: number, met: number, lost: number, shot: number, hit: number, sea: boolean) {
  let b = G.skies.find(b => aloft(b) && (isF(c, b.a) && isF(d, b.d) || isF(c, b.d) && isF(d, b.a)) && within(b, x, y, 320));
  if (!b) { b = { id: ++G.fid, name: sea ? `Air battle ${waters(x, y).at.replace(/^in/, 'over')}` : `Air battle over ${place(cell)}`, a: c, d, cell, x, y, t0: G.t, t: G.t, raids: 0, n: [0, 0], lost: [0, 0], hit: 0 }; G.skies.push(b); if (G.skies.length > 60) G.skies.shift(); }
  const s = isF(c, b.a) ? 0 : 1; b.t = G.t; b.raids++; b.n[s] += sent; b.n[1 - s] += met; b.lost[s] += lost; b.lost[1 - s] += shot; if (task === 'ground') b.hit += hit;
  if (!b.told && b.raids > 1 && !G.skies.some(o => o !== b && o.told && G.t - o.t0 < 14 && (o.a === b!.a && o.d === b!.d || o.a === b!.d && o.d === b!.a))) { b.told = true; const where = sea ? waters(x, y).at : 'near ' + place(cell); emit('air', task === 'city' ? `${adj(c)} aircraft bomb ${place(cell)}.` : met ? `${adj(c)} and ${adj(d)} aircraft clash ${sea ? where : 'over ' + place(cell)}.` : `${adj(c)} aircraft attack ${adj(d)} ${sea ? 'warships' : 'positions'} ${where}.`, { cell, who: [c, d], big: sent + met > 24 ? 1 : 0 }); }
  return b.id;
}

const pace = (k: Country) => cl(Math.sqrt(k.air * k.ready) / 45, .08, 1.1) * (k.sky === 'attack' ? 1.5 : k.sky === 'guard' ? .2 : .45 + .7 * cl((k.am - .92) / .16, 0, 1)); // whoever is outnumbered saves its aircraft
const best = (L: number[], score: (i: number) => number) => { let b = -1, bs = -1e9; for (let n = 0; n < 8 && L.length; n++) { const i = pick(L), s = score(i); if (s > bs) { bs = s; b = i; } } return b; };
/** What the air force of a country at war does today. */
export function sortie(c: number) {
  const k = C[c]; if (k.rebel >= 0 || k.air < 1) return;
  for (let n = cut(pace(k)); n > 0; n--) {
    if (k.aim >= 0 && (G.t >= k.aimT || !isH(c, ctrl[k.aim]))) k.aim = -1; if (k.aim >= 0 && rnd() < .8 && raid(c, target(k.aim), k.aim)) continue;
    const on = G.skies.filter(b => G.t - b.t < 5 && (b.a === c || b.d === c)), b = on.length && rnd() < .65 ? pick(on) : null, x = b ? b.x : k.cap >= 0 ? cx[k.cap] : 0, y = b ? b.y : k.cap >= 0 ? cy[k.cap] : 0, far = b ? 220 : 1400, off = (i: number) => kmTo(x, y, cx[i], cy[i]) / far; // most raids go where the fight already is
    const go: Record<Task, () => boolean> = {
      ground: () => { const F = G.front.filter(f => isH(c, ctrl[f]) && at[f].length), i = best(F, f => (nbs[f].some(j => at[j].some(u => u.tgt === f && isF(c, u.c))) ? 2.5 : 0) + Math.min(3, at[f].length) * .4 + rnd() * 1.5 - off(f)); return i >= 0 && raid(c, 'ground', i); },
      sweep: () => { const i = best(G.front.filter(f => isH(c, ctrl[f])), f => rnd() * 2 - off(f)); return i >= 0 && raid(c, 'sweep', i); },
      city: () => { const L = fields.filter(t => isH(c, ctrl[t])), big = L.filter(t => value[t] > 1.9), i = best(big.length ? big : L, t => Math.sqrt(ind[t] / (C[ctrl[t]].ind + .01)) * 4 + rnd() - off(t) * (k.arms[2] ? .3 : 1)); return i >= 0 && raid(c, 'city', i); },
      sea: () => { const L = G.fleets.filter(f => isH(c, f.c) && afloat(f)), f = L.length ? pick(L) : null; return !!f && raid(c, 'sea', f.port, { fleet: f.id }); }
    };
    const r = rnd(), first: Task = r < .52 ? 'ground' : r < .64 ? 'sweep' : r < .82 ? 'city' : 'sea'; for (const t of new Set<Task>([first, 'ground', 'city', 'sea'])) if (go[t]()) break;
  }
}
const target = (cell: number): Task => at[cell].length && frontOf[cell] ? 'ground' : 'city';
/** The player picks a target: a big raid at once, and more in the days after. */
export function airRaid(c: number, cell: number) { const k = C[c]; k.aim = cell; k.aimT = G.t + 12; const ok = raid(c, target(cell), cell, { big: true }); if (!ok) k.aim = -1; else emit('raid', `${up(nm(c))} sends its aircraft against ${place(cell)}.`, { cell, who: [c, ctrl[cell]], big: 1 }); return ok; }
