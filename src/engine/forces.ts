// Air forces and navies: what they are made of, what they cost, and how they are built, kept fit, lost and shared out.
import { cl, coast } from './geo.ts';
import { split } from '../data/worldData.ts';
import { C, G, MAX, ctrl, emit, fights, flow, left, nm, ownsBy, rnd, type Country } from './state.ts';
import { enlist } from './seawar.ts';

/** cost: in points, a fighter is 1. days: the shortest time to build one. sea: weight in a sea battle. mark: how readily it is hit. */
export interface Kind { one: string; many: string; icon: string; cost: number; days: number; sea: number; mark: number }
export const KINDS: Kind[] = [
  { one: 'fighter', many: 'Fighter jets', icon: 'fighter', cost: 1, days: 10, sea: 0, mark: 1 }, { one: 'attack aircraft', many: 'Attack aircraft', icon: 'attacker', cost: 1, days: 10, sea: 0, mark: 1.3 }, { one: 'bomber', many: 'Bombers', icon: 'bomber', cost: 4, days: 30, sea: 0, mark: 1.2 },
  { one: 'aircraft carrier', many: 'Aircraft carriers', icon: 'carrier', cost: 130, days: 200, sea: 30, mark: .3 }, { one: 'battleship', many: 'Battleships & cruisers', icon: 'battleship', cost: 40, days: 110, sea: 9, mark: .6 }, { one: 'destroyer', many: 'Destroyers', icon: 'destroyer', cost: 20, days: 70, sea: 8, mark: 1 }, { one: 'frigate', many: 'Frigates & patrol ships', icon: 'frigate', cost: 8, days: 45, sea: 3.2, mark: 1.25 }, { one: 'submarine', many: 'Submarines', icon: 'submarine', cost: 22, days: 80, sea: 5, mark: .7 }
];
export const PLANES = 3, USUAL = [.62, .36, .02, 0, .05, .25, .45, .25]; // the first three kinds fly, the rest sail; USUAL: the mix of a force made from nothing
export const kindName = (i: number) => i === 0 && G.year < 1945 ? 'Fighters' : KINDS[i].many;
/** A number with its fraction left to chance, so small effects add up over time. */
export const cut = (x: number) => Math.floor(x + rnd());

/** Bring the totals in line with the parts. */
export function tally(k: Country) { const n = k.arms; k.air = n[0] + n[1] + n[2]; k.ships = n[3] + n[4] + n[5] + n[6] + n[7]; k.sea = Math.round(n.reduce((s, v, i) => s + v * KINDS[i].sea, 0) * k.hull * 10) / 10; }
export const costOf = (n: number[]) => n.reduce((s, v, i) => s + v * KINDS[i].cost, 0);
const means = (k: Country) => k.bud + .05 * k.ind;
/** What money buys in this era: the forces of the whole world against everything it spends on them. */
export function prices() { let a = 0, b = 0; for (const k of C) if (k.alive) { a += costOf(k.arms); b += means(k); } G.era.unit = b > 0 && a > 0 ? a / b : 1; }
/** Settle in with the forces it has: what its ships are worth, and how much its budget can keep going. */
export function outfit(k: Country) { const w = k.arms.reduce((s, v, i) => s + v * KINDS[i].sea, 0); k.hull = w && k.sea ? k.sea / w : 1; k.thrift = Math.max(k.bud > 0 ? costOf(k.arms) / k.bud : 0, G.era.unit * .6); k.arms0 = k.arms.slice(); }

/** Points of work its factories and yards do in a day. */
export const output = (k: Country) => means(k) * G.era.unit * (k.nw ? .22 : .07) / 365 * (1 - .8 * k.bomb) * (1 - .5 * k.blk);
/** Days until each order is done at the present pace. */
export function waits(k: Country) { const all = Math.max(1e-6, output(k)); let left = all, t = 0; return k.queue.map(o => { const q = KINDS[o.k], work = o.n * q.cost - o.p, use = Math.min(left, o.n * q.cost / q.days); left -= use; return t = Math.ceil(use > all * .05 ? work / use : t + work / all); }); }
/** Put something on order. The player's orders go first. Ships need a coast. */
export function order(c: number, i: number, n: number, first?: boolean) { const L = C[c].queue, o = L.find(o => o.k === i); n = Math.round(n); if (!(n > 0) || i >= PLANES && !coast.some((v, j) => v && ctrl[j] === c)) return false; if (o) { o.n += n; if (first) { L.splice(L.indexOf(o), 1); L.unshift(o); } } else L[first ? 'unshift' : 'push']({ k: i, n, p: 0 }); return true; }

/** Aircraft or ships lost in action. Returns how many there really were to lose. */
export function lose(c: number, i: number, n: number, by = -1) { const k = C[c]; n = Math.min(Math.round(n), k.arms[i]); if (!(n > 0)) return 0; k.arms[i] -= n; k.gone[i] += n; if (by >= 0) C[by].kills[i < PLANES ? 0 : 1] += n; tally(k); return n; }
/** More or fewer of a kind at once, without building them. The staff is content with the new number. */
export function gain(c: number, i: number, n: number) { const k = C[c]; n = Math.max(-k.arms[i], Math.round(n)); if (!n) return; k.arms[i] += n; k.arms0[i] = k.arms[i]; tally(k); if (i >= PLANES) enlist(c); }

/** A day at the factories and yards of every country, and what its budget keeps fit. */
export function build() {
  for (const k of C) {
    if (!fights(k.i) || k.rebel >= 0) continue; const load = costOf(k.arms); k.ready = load ? cl(1.15 * k.bud * k.thrift / load, .6, 1) : 1; k.bomb = Math.max(0, k.bomb - .004); k.tired *= .5;
    if ((G.day + k.i) % 5 === 0) plan(k); if (!k.queue.length) continue; let left = output(k);
    for (const o of k.queue) { const q = KINDS[o.k], use = Math.min(left, o.n * q.cost / q.days, o.n * q.cost - o.p); if (use <= 0) break; o.p += use; left -= use; while (o.n > 0 && o.p >= q.cost - 1e-6) { o.p -= q.cost; o.n--; k.arms[o.k]++; tally(k); if (o.k >= PLANES) enlist(k.i); if (o.k === 3) emit('built', `${nm(k.i)} launches a new aircraft carrier.`, { cell: k.cap, who: [k.i] }); } }
    k.queue = k.queue.filter(o => o.n > 0);
  }
}
/** The staff replaces what was lost, and wants a little more while a war is on. */
function plan(k: Country) {
  const rate = output(k), want = (i: number) => k.nw ? Math.max(k.arms0[i] * 1.2, i < PLANES ? Math.min(40, means(k) * G.era.unit * .25) * USUAL[i] : 0) : k.arms0[i]; if (k.queue.length > 2 || rate <= 0) return; let best = -1, most = .02;
  for (let i = 0; i < KINDS.length; i++) { if (k.queue.some(o => o.k === i)) continue; const w = want(i), gap = (w - k.arms[i]) / (w + 2) * (i ? 1 : 1.25); if (w - k.arms[i] >= 1 && gap > most) { most = gap; best = i; } }
  if (best >= 0) order(k.i, best, cl(Math.round(rate * 30 / KINDS[best].cost), 1, Math.max(1, Math.round(want(best) - k.arms[best]))));
}

/** Aircraft, ships and money follow the land that changed hands: half of what it paid for, or everything when nothing is left of the old country. */
export function spoils() {
  const had = new Map<number, { arms: number[]; bud: number }>(); for (const [key, share] of flow) {
    const a = key / MAX | 0, c = key % MAX, A = C[a], B = C[c]; if (share < 1e-4) continue; const was = had.get(a) || { arms: A.arms.slice(), bud: A.bud }; had.set(a, was); const part = ownsBy[a] ? share * .5 : share, bud = was.bud * share, n = was.arms.map((v, i) => Math.min(A.arms[i], Math.round(v * part)));
    const w = (L: number[]) => L.reduce((s, v, i) => s + v * KINDS[i].sea, 0), mine = w(B.arms), theirs = w(n); if (mine + theirs) B.hull = (mine * B.hull + theirs * A.hull) / (mine + theirs); if (B.bud + bud > 0) B.thrift = (B.thrift * B.bud + A.thrift * bud) / (B.bud + bud);
    n.forEach((v, i) => { B.arms[i] += v; B.arms0[i] += v; A.arms[i] -= v; A.arms0[i] = Math.max(0, A.arms0[i] - v); }); A.bud = Math.max(0, A.bud - bud); B.bud += bud; if (part > .5 && !ownsBy[a]) { B.nukes += A.nukes; A.nukes = 0; } tally(A); tally(B); if (theirs) { enlist(a); enlist(c); }
  }
  flow.clear(); left.clear();
}
/** A number for all aircraft or all ships together, shared out over the kinds. */
export function setForce(c: number, ships: boolean, v: number) { const k = C[c], a = ships ? PLANES : 0, b = ships ? KINDS.length : PLANES, now = k.arms.slice(a, b), n = split(Math.round(v), now.some(x => x) ? now : USUAL.slice(a, b)); n.forEach((x, i) => { k.arms[a + i] = k.arms0[a + i] = x; }); tally(k); if (ships) enlist(c); }
