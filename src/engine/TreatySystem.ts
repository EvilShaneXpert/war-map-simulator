// The peace conference: who gets which piece of land once a war is over. Terms are drawn up first, so the map can show them, and carried out when they are signed.
import { N, cellProv, place } from './geo.ts';
import { C, G, core, ctrl, emit, fights, nm, owner, owner0, pop, power, setOpinion, sideOf, unrest, type War } from './state.ts';
import { closeWar, disarm, hand, slot, style, theWar, tidy, type Founding } from './politics.ts';
import { refresh } from './war.ts';

/** Takers that are not one country: nobody yet, whoever owned the land, and the people who live on it. */
export const OPEN = -1, BACK = -2, FREE = -3;
interface Terms { /** for every cell the country it goes to, or OPEN */ to: Int16Array; /** puppets and their overlords, -1 for a free country */ lords: Map<number, number>; /** countries that lose their army */ bare: Set<number> }
export interface Draft extends Terms { w: War; lost: number; in: Set<number>; guests: number[]; fresh: number[]; past: Terms[] }
export const draft = (w: War): Draft => ({ w, lost: w.over ?? -1, in: new Set([...w.a, ...w.b]), to: new Int16Array(N).fill(OPEN), lords: new Map(), bare: new Set(), guests: [], fresh: [], past: [] });
/** Who may take land: the winners, strongest first, or everyone while nobody has won. */
export const takers = (d: Draft) => (d.lost < 0 ? [...d.w.a, ...d.w.b] : d.lost ? d.w.a : d.w.b).filter(fights).sort((a, b) => power(C[b]) - power(C[a]));
/** Whose fate is decided: the beaten side, or everyone who has lost land. */
export function beaten(d: Draft) { const all = d.lost < 0 ? [...d.w.a, ...d.w.b] : d.lost ? d.w.b : d.w.a, lead = d.w.lead, lose = new Set<number>(); for (let i = 0; i < N; i++) if (owner[i] !== ctrl[i]) lose.add(owner[i]); return all.filter(c => C[c].alive && (d.lost >= 0 || lose.has(c) || lead.includes(c))).sort((a, b) => +lead.includes(b) - +lead.includes(a) || C[b].pop - C[a].pop); }
export const remember = (d: Draft) => { d.past.push({ to: d.to.slice(), lords: new Map(d.lords), bare: new Set(d.bare) }); if (d.past.length > 40) d.past.shift(); }, undo = (d: Draft) => { const p = d.past.pop(); if (p) Object.assign(d, p); return !!p; };
/** Is this cell on the table? Land that two countries contest in another war is not. */
export const stake = (d: Draft, i: number) => { const o = owner[i], h = ctrl[i], a = d.in.has(o), b = d.in.has(h); return a && b || (a || b) && !G.wars.some(w => w !== d.w && sideOf(w, o) >= 0 && sideOf(w, h) === 1 - sideOf(w, o)); };
/** The country a cell would go to if it was promised to this taker. */
export const target = (i: number, who: number) => { const o = owner[i]; return who === BACK ? o : who === FREE ? core[i] >= 0 && core[i] !== o ? core[i] : owner0[i] : who; };
/** Promise cells to a taker. Returns how many changed. */
export function assign(d: Draft, cells: Iterable<number>, who: number) { let n = 0; for (const i of cells) if (stake(d, i)) { const to = target(i, who); if (d.to[i] !== to) { d.to[i] = to; n++; } } return n; }
export type Fate = 'open' | 'free' | 'puppet' | 'annex' | 'split';
const land = (d: Draft, c: number) => { const L: number[] = []; for (let i = 0; i < N; i++) if (owner[i] === c && stake(d, i)) L.push(i); return L; };
/** Decide about a whole country at once. */
export function fate(d: Draft, c: number, what: Fate, by = OPEN) { d.lords.delete(c); if (what === 'puppet') d.lords.set(c, by); else if (what === 'free' && C[c].lord >= 0) d.lords.set(c, -1); assign(d, land(d, c), what === 'open' ? OPEN : what === 'annex' ? by : what === 'split' ? FREE : BACK); }
export function fateOf(d: Draft, c: number, by = OPEN): Fate | '' { const L = land(d, c), all = (who: number) => L.every(i => d.to[i] === target(i, who)); return all(OPEN) ? 'open' : all(BACK) ? (d.lords.get(c) ?? C[c].lord) >= 0 ? 'puppet' : 'free' : all(FREE) ? 'split' : by >= 0 && all(by) ? 'annex' : ''; }
/** A nation that does not exist yet takes a seat at the table. Returns its number, or -1 when the map is full. */
export function invite(d: Draft, o: Founding) { const c = slot(d.fresh); if (c >= 0) { style(c, o); d.fresh.push(c); G.dirty = true; } return c; }
/** Where a cell ends up, or -1 if nothing about it changes: undecided land stays with whoever holds it, and allies return what they only looked after. */
export function goes(d: Draft, i: number) { const t = d.to[i], o = owner[i], c = ctrl[i]; if (t >= 0) return t === o && t === c ? -1 : t; return o === c || !d.in.has(o) || !d.in.has(c) ? -1 : sideOf(d.w, o) === sideOf(d.w, c) ? o : c; }
/** The terms as the map shows them: who holds each cell, and whom it belongs to. */
export const outcome = (d: Draft): [Int16Array, Int16Array] => [ctrl.map((c, i) => d.to[i] >= 0 ? d.to[i] : c), owner.map((o, i) => d.to[i] >= 0 ? d.to[i] : o)];
/** The terms in numbers: where the people of each country go, what each taker gains, and how many occupied states are still undecided. */
export function ledger(d: Draft) {
  const from = new Map<number, Map<number, number>>(), gain = new Map<number, { people: number; states: Set<number> }>(), all = new Set<number>(), open = new Set<number>();
  for (let i = 0; i < N; i++) { if (!stake(d, i)) continue; const o = owner[i], g = goes(d, i), to = g < 0 ? o : g, f = from.get(o) || from.set(o, new Map()).get(o)!; f.set(to, (f.get(to) || 0) + pop[i]); if (to !== o) { const x = gain.get(to) || gain.set(to, { people: 0, states: new Set() }).get(to)!; x.people += pop[i]; x.states.add(cellProv[i]); } if (o !== ctrl[i]) { all.add(cellProv[i]); if (d.to[i] === OPEN) open.add(cellProv[i]); } }
  return { from, gain, all: all.size, open: open.size };
}
export function sign(d: Draft) {
  const { w } = d, M = new Map<number, number[]>(), lose = beaten(d), born = new Map<number, number>(); for (let i = 0; i < N; i++) { const c = goes(d, i); if (c < 0) continue; (M.get(c) || M.set(c, []).get(c)!).push(i); if (!C[c].alive && !born.has(c)) born.set(c, owner[i]); }
  const host = takers(d)[0] ?? w.lead[0], seat = C[host].cap, ends = theWar(w); for (const c of lose) C[c].fell = G.t; closeWar(w); hand(M);
  emit('peace', `The Treaty of ${seat >= 0 ? place(seat) : 'Peace'} ends ${ends}.`, { cell: C[w.lead[1]].cap, who: [...w.lead], big: 3 });
  for (const [c, was] of born) { const cells = M.get(c)!; C[c].home = cells.length; for (const i of cells) unrest[i] = 12; if (d.fresh.includes(c)) { C[c].made = true; for (const i of cells) core[i] = c; emit('founded', `A new nation is born: ${nm(c)}.`, { cell: C[c].cap, who: [c, was], big: 2 }); } else { setOpinion(c, was, -30); emit('independence', `${nm(c)} becomes independent of ${nm(was)}.`, { cell: C[c].cap, who: [c, was], big: 2 }); } }
  for (const c of lose) { const k = C[c]; k.cool = G.t + 200; if (!k.alive) emit('gone', `${nm(c)} disappears from the map.`, { cell: C[host].cap, who: [host, c], big: 2 }); else if (d.lost >= 0) k.act = Math.min(k.act, Math.round(k.act0 * .35)); } if (d.lost >= 0) for (const c of takers(d)) { C[c].inf += 6; C[c].cool = G.t + 25; } for (const c of d.bare) if (C[c].alive) disarm(c);
  for (const [c, l] of d.lords) if (fights(c) && c !== l) { C[c].lord = l >= 0 && fights(l) ? l : -1; if (C[c].lord >= 0) { setOpinion(c, l, 40); emit('puppet', `${nm(c)} becomes a puppet state of ${nm(l)}.`, { cell: C[c].cap, who: [l, c], big: 1 }); } }
  tidy(); refresh();
}
