// Allies help each other: troops from the reserves, sent to fight in a friend's war under its command.
import { cl, dist, nbs } from './geo.ts';
import { C, G, MAX, allied, bestCell, ctrl, emit, fights, frontOf, isF, isH, need, nm, opinion, rnd, sideOf, value, warsOf } from './state.ts';
import { spawn } from './war.ts';

/** Sworn allies, and countries that like each other: those who left an alliance over a war are still friends. */
export const close = (a: number, b: number) => allied(a, b) || opinion[a * MAX + b] >= 35;
/** Could this country send troops into that one's war? */
export const canHelp = (a: number, b: number) => a !== b && fights(a) && fights(b) && C[b].nw > 0 && C[a].rebel < 0 && !isH(a, b) && !warsOf(b).some(w => (sideOf(w, b) ? w.a : w.b).some(e => isF(a, e)));
/** Men it can spare: half of its reserves, and at peace a third of the army. */
export const spare = (c: number) => Math.floor(C[c].pool * .5 + (C[c].nw ? 0 : C[c].act * .33));
/** A quiet place of a country behind its most threatened front, or its capital. */
function assembly(c: number) { let f = -1, m = -9; for (const i of G.front) if (ctrl[i] === c && need[i] > m) { m = need[i]; f = i; } if (f >= 0) { const L = [f, ...nbs[f], ...nbs[f].flatMap(j => nbs[j])].filter(i => ctrl[i] === c && !frontOf[i]); if (L.length) return L.reduce((a, i) => value[i] > value[a] ? i : a); } return C[c].cap >= 0 && ctrl[C[c].cap] === c ? C[c].cap : bestCell(c); }
/** Send men to an ally. They arrive after a few days as divisions of their own. */
export function sendTroops(a: number, b: number, men: number, quiet?: boolean) {
  men = Math.min(Math.round(men), spare(a)); if (!canHelp(a, b) || !(men >= 500)) return false; const k = C[a], res = Math.min(k.pool, men), to = assembly(b), from = k.cap; if (to < 0 || from < 0) return false; k.pool -= res; k.act -= men - res;
  G.aid.push({ id: ++G.fid, a, b, men, n: cl(Math.round(men / 11000), 1, 14), t0: G.t, t: G.t + 1.5 + dist(from, to) / 2600, from, to }); emit('aid', `${nm(a)} sends ${men.toLocaleString('en-US')} troops to ${nm(b)}.`, { cell: to, who: [a, b], big: quiet ? 0 : 1 }); return true;
}
/** Once a day: transports arrive, and allies look after a friend in trouble. */
export function helpOut() {
  for (const x of G.aid.filter(x => G.t >= x.t || !canHelp(x.a, x.b))) { const at = ctrl[x.to] === x.b && !frontOf[x.to] ? x.to : assembly(x.b); if (!canHelp(x.a, x.b) || at < 0) C[x.a].pool += x.men; else for (let n = 0; n < x.n; n++) { const u = spawn(x.b, at, x.men / x.n); u.from = x.a; u.org = .8; } } G.aid = G.aid.filter(x => G.t < x.t && canHelp(x.a, x.b));
  const out = new Float64Array(MAX), n = new Map<number, number>(); for (const u of G.units) if (u.from !== undefined) { out[u.from] += u.men; n.set(u.c, (n.get(u.c) || 0) + u.men); } for (const x of G.aid) { out[x.a] += x.men; n.set(x.b, (n.get(x.b) || 0) + x.men); }
  for (const k of C) {
    const b = k.i; if (!k.nw || !fights(b) || k.rebel >= 0) continue; const worry = cl(1.15 - k.ratio, 0, .6) + cl(k.lost * 6, 0, .6); if (worry < .05 || (n.get(b) || 0) > k.act0 * 1.2 + 2e4) continue; const open = warsOf(b).some(w => w.aid), foes = warsOf(b).flatMap(w => sideOf(w, b) ? w.a : w.b);
    for (const h of C) { const a = h.i; if (h.pool < 8000 || rnd() > worry * .09 || !canHelp(a, b)) continue; if (isF(a, b) ? h.ratio < .7 || h.lost > .03 : !open || h.nw > 0 || !close(a, b) || foes.some(e => allied(a, e) || opinion[a * MAX + e] > opinion[a * MAX + b])) continue; const most = (h.act0 + h.pool * .3) * .12 - out[a]; if (most < 1500) continue;
      const men = Math.round(Math.min(most, cl(h.pool * (.02 + .05 * rnd()), 2000, 45000)) / 500) * 500; if (sendTroops(a, b, men, men < 15000)) out[a] += men; }
  }
}
