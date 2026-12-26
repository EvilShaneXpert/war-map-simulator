// Which colour each side wears while it is at war: the attacker red, its first enemy blue, every further enemy a colour of its own.
import { N, nbs } from './geo.ts';
import { C, G, allied, ctrl } from './state.ts';
import type { RGB } from './sprites.ts';

/** Home land is dark, land taken from others brighter, and fresh ground flashes. The last colour is for lines, frames and counters. */
export const HUES: { home: RGB; taken: RGB; flash: RGB; edge: RGB }[] = [
  { home: [92, 5, 7], taken: [158, 14, 16], flash: [238, 46, 58], edge: [226, 66, 54] }, // red
  { home: [15, 17, 84], taken: [24, 38, 156], flash: [58, 186, 226], edge: [74, 140, 240] }, // blue
  { home: [20, 54, 10], taken: [44, 104, 14], flash: [186, 224, 92], edge: [104, 190, 70] }, // green
  { home: [58, 10, 70], taken: [112, 20, 132], flash: [236, 112, 240], edge: [190, 100, 230] }, // purple
  { home: [92, 40, 2], taken: [168, 80, 6], flash: [255, 196, 96], edge: [244, 150, 54] }, // orange
  { home: [2, 58, 58], taken: [6, 116, 110], flash: [120, 255, 226], edge: [54, 200, 190] }, // teal
  { home: [84, 68, 4], taken: [158, 130, 12], flash: [255, 240, 130], edge: [236, 206, 70] }, // yellow
  { home: [90, 14, 48], taken: [172, 40, 96], flash: [255, 160, 202], edge: [240, 110, 160] } // pink
];
/** Everyone who fights on one side, and which wars hang together through common enemies. */
export interface Camp { hue: number; lead: number; mem: number[]; group: number }
export let camps: Camp[] = []; const foes = new Map<number, Set<number>>(); export const campOf = (c: number) => camps.find(k => k.mem.includes(c)), /** A country's war colour for lines, frames and bars. */ edge = (c: number) => HUES[Math.max(0, C[c].hue)].edge;

/** Sort the countries at war into camps. Whoever already wears a colour keeps it; it is forgotten at peace. */
export function sides() {
  const wars = G.wars.slice().sort((a, b) => a.id - b.id), of = new Map<number, Camp>(), join = (a: Camp, b: Camp) => { if (a === b || b.mem.some(x => a.mem.some(y => foes.get(x)!.has(y)))) return; for (const x of b.mem) { a.mem.push(x); of.set(x, a); } camps = camps.filter(k => k !== b); };
  camps = []; foes.clear(); for (const w of wars) for (const [L, O] of [[w.a, w.b], [w.b, w.a]]) for (const c of L) { const s = foes.get(c) || new Set(); foes.set(c, s); for (const o of O) s.add(o); }
  for (const w of wars) for (const [s, L] of [w.a, w.b].entries()) { const lead = w.lead[s]; for (const c of [lead, ...L]) if (!of.has(c) && foes.has(c)) { const k = { hue: -1, lead: c, mem: [c], group: 0 }; camps.push(k); of.set(c, k); } for (const c of L) if (of.has(lead)) join(of.get(lead)!, of.get(c)!); }
  for (const [c, F] of foes) for (const f of F) for (const x of foes.get(f)!) if (of.get(x) !== of.get(c) && allied(c, x)) join(of.get(c)!, of.get(x)!); // allies with a common enemy are one side, even in separate wars
  camps.forEach((k, i) => k.group = i); for (const [c, F] of foes) for (const f of F) { const a = of.get(c)!.group, b = of.get(f)!.group; if (a !== b) for (const k of camps) if (k.group === Math.max(a, b)) k.group = Math.min(a, b); }
  const used = (k: Camp, L: Iterable<Camp>) => { const s = new Set<number>(); for (const o of L) if (o !== k && o.hue >= 0) s.add(o.hue); return s; }, kin = (k: Camp) => camps.filter(o => o.group === k.group), fresh: Camp[] = [];
  for (const k of camps) { const h = k.mem.map(c => C[c].hue).find(h => h >= 0 && !used(k, kin(k)).has(h)); if (h === undefined) fresh.push(k); else k.hue = h; }
  if (fresh.length) { // a war far from the others starts red against blue again, one next to them takes colours that nobody there wears
    const beside = new Map(fresh.map(k => [k, new Set<Camp>()])); for (let i = 0; i < N; i++) { const k = of.get(ctrl[i]), s = k && beside.get(k); if (s) for (const j of nbs[i]) { const o = of.get(ctrl[j]); if (o && o.group !== k.group) s.add(o); } }
    for (const k of fresh) { const own = used(k, kin(k)); const near = kin(k).flatMap(o => [...(beside.get(o) || [])]); k.hue = [new Set([...own, ...used(k, near.flatMap(kin))]), new Set([...own, ...used(k, near)]), own, used(k, k.mem.flatMap(c => [...foes.get(c)!].map(f => of.get(f)!)))].map(s => HUES.findIndex((_, h) => !s.has(h))).find(h => h >= 0) ?? 0; }
  }
  for (const c of C) c.hue = -1; for (const k of camps) for (const c of k.mem) C[c].hue = k.hue;
}
/** The camps of all wars that hang together with this country's, the one with the most enemies first. */
export const circle = (c: number) => { const k = campOf(c), enemies = (o: Camp) => new Set(o.mem.flatMap(x => [...foes.get(x) || []]).map(campOf)).size; return k ? camps.filter(o => o.group === k.group).map(o => ({ o, n: enemies(o) })).sort((a, b) => b.n - a.n).map(q => q.o) : []; };
