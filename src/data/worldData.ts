// Puts one day of history together: which countries exist, what they own, how strong they are, who is allied and who is at war.
import { M, N, area as km2, cityCell, cityNamed, cities, cl, homeOf, latDeg, nbs, terr } from '../engine/geo.ts';
import { area, bordersOn, day, type Test } from './history.ts';
import * as T from './nations.ts';
import type { Ideology } from './nations.ts';

interface Modern { code: string; name: string; adj: string; leader: string; title: string; pop: number; gdp: number; ind: number; bud: number; act: number; res: number; par: number; air: number; ships: number; sea: number; fleet?: number[]; nukes: number; tech: number; stab: number; color: string }
declare global { var COUNTRIES: Modern[]; var ERAS: { Y: number[]; pop: Record<string, string>; gpc: Record<string, string>; YM: number[]; mil: Record<string, string>; lead: Record<string, string>; reg: Record<string, string>; nuk: Record<string, string> } }
const MODERN = globalThis.COUNTRIES, E = globalThis.ERAS, NOW = 2015; // from this year on the present-day table is used

export interface Nation { code: string; name: string; adj: string; color: string; flag: string; leader: string; title: string; ideo: Ideology; pop: number; gdp: number; ind: number; bud: number; act: number; res: number; air: number; ships: number; sea: number; /** aircraft and ships by kind, in the order of KINDS in forces.ts */ arms: number[]; nukes: number; tech: number; stab: number; cap: number; capCity: number; men: number }
/** A day in history. Per cell: owner and holder, the nation its people feel part of, how much they want out (0-100), whether it lies overseas from its capital, people (millions), economy and industry (billions), city size (thousands). */
export interface World { date: number; year: number; nations: Nation[]; owner: Int16Array; ctrl: Int16Array; core: Int16Array; rest: Uint8Array; colony: Uint8Array; pop: Float32Array; gdp: Float32Array; ind: Float32Array; town: Float32Array; pacts: { name: string; m: number[] }[]; wars: { name: string; a: number[]; b: number[]; days: number }[]; views: [number, number, number][]; plans: { c: number; name: string; n: number; towns: number[] }[] }

// ---------- reading the tables
const list = (s: string, sep: RegExp | string) => s.trim().split(sep).map(x => x.trim()).filter(Boolean);
const extra = list(T.EXTRA, '\n').map(l => l.split(' | ')), regions = list(T.REGIONS, '\n').map(l => l.split(' | '));
/** Every country the game knows, always in this order: today's, those that are gone, peoples without a state. */
export const CODES = [...M.codes, ...extra.map(x => x[0]), ...regions.map(x => x[0])], REGION0 = M.codes.length + extra.length;
const index = new Map(CODES.map((c, i) => [c, i])); export const idx = (code: string) => index.get(code) ?? -1;
const until = <V>(steps: [number, V][] | undefined, date: number) => steps?.find(s => date < s[0])?.[1];
const steps = (s: string, sep: string | RegExp) => list(s, sep).map((p): [number, string] => { const i = p.indexOf('='); return [day(p.slice(0, i)), p.slice(i + 1).trim()]; });
const table = (s: string, sep: string | RegExp) => new Map(list(s, '\n').map(l => { const i = l.indexOf(' '); return [l.slice(0, i), steps(l.slice(i + 1), sep)]; }));
const names = table(T.NAMES, ';'), flags = table(T.FLAGS, ' | '), caps = new Map(list(T.CAPITALS, /[;\n]/).map(l => { const i = l.indexOf(' '); return [l.slice(0, i), steps(l.slice(i + 1), ',')]; })), towns = new Map(list(T.TOWNS, /[;\n]/).map(l => { const i = l.indexOf(': '); return [l.slice(0, i), steps(l.slice(i + 2), ',')]; }));
type Curve = [number, number][];
const curves = (s: string) => { const m = new Map<string, Curve>(); for (const l of list(s, /[;\n]/)) { const [code, ...p] = l.split(' '); m.set(code, [...m.get(code) || [], ...p.map((q): [number, number] => { const [y, v] = q.split(':'); return [1900 + +y, +v]; })].sort((a, b) => a[0] - b[0])); } return m; };
const air = curves(T.AIR), sea = curves(T.SEA), tech = curves(T.TECH), calm = curves(T.CALM), restless = curves(T.RESTLESS);
const men = list(T.MEN, /[;\n]/).map(l => { const c = l.slice(0, 3); return [c, curves(l).get(c)!] as const; }); // separate stretches of years, so a country can come twice
const at = (c: Curve, y: number) => { let i = 0; while (i < c.length && c[i][0] <= y) i++; if (!i) return c[0][1]; if (i === c.length) return c[i - 1][1]; const [a, p] = c[i - 1], [b, q] = c[i]; return p + (q - p) * (y - a) / (b - a); };
const span = (s: string): [number, number] => { const [a, b] = s.split('-'); return [a ? day(a) : 0, b ? day(b) : 1e9]; }, during = (s: string, d: number) => { const [a, b] = span(s); return d >= a && d < b; };
const rule = list(T.RULE, '\n').map(l => { const i = l.indexOf(' '); return [l.slice(0, i) as Ideology, list(l.slice(i + 1), ';').map(p => { const [c, w] = p.split(' '); return [c, ...span(w)] as const; })] as const; });
const full = (n: string) => T.FULLNAMES[n] || T.FULLNAMES[n = n.replace(/^(.+), (.+)$/, '$2 $1')] || n;
const lead = new Map<string, [number, string][]>(); for (const c in E.lead) lead.set(c, E.lead[c].split('|').map(x => { const i = x.indexOf(' '); return [+x.slice(0, i), full(x.slice(i + 1))]; }));
for (const l of list(T.LEADERS, /[;\n]/)) { const i = l.indexOf(' '), c = l.slice(0, i); lead.set(c, [...lead.get(c) || [], ...l.slice(i + 1).split('|').map((x): [number, string] => { const j = x.indexOf(' '); return [day(x.slice(0, j)), x.slice(j + 1)]; })].sort((a, b) => a[0] - b[0])); }
const pick = (s: string | undefined, Y: number[], y: number) => { if (!s) return null; const v = s.split(','), c: Curve = []; v.forEach((x, i) => { if (x) c.push([Y[i], +x]); }); return c.length ? at(c, y) : null; };
const army = (code: string, y: number) => { const s = E.mil[code]; if (!s) return null; const A: Curve = [], B: Curve = []; s.split(',').forEach((x, i) => { if (!x) return; const [a, b] = x.split(':'); if (a) A.push([E.YM[i], +a]); if (b) B.push([E.YM[i], +b]); }); return A.length && y > A[0][0] - 2 && y < A[A.length - 1][0] + 4 ? [at(A, y), B.length ? at(B, y) : 0] : null; };

/** Share a whole number out in proportion. The parts always add up. */
export function split(n: number, w: number[]) { const sum = w.reduce((a, b) => a + b, 0); if (!(sum > 0)) return w.map(() => 0); const out = w.map(v => Math.floor(n * v / sum)), next = w.map((v, i): [number, number] => [n * v / sum - out[i], i]).sort((a, b) => b[0] - a[0]); let left = Math.round(n - out.reduce((a, b) => a + b, 0)); for (const [, i] of next) if (left-- > 0) out[i]++; return out; }
const HEAVY: Record<string, number> = { USA: 140, RUS: 120, CHN: 220 }; // the only real bomber fleets of today
/** How air forces and navies of a time were made up: attack aircraft and bombers, then carriers (for those who had any), battleships and cruisers, destroyers, frigates. The rest are fighters and submarines. */
const MIX = [[1914, .3, .05, 0, .3, .4, .15], [1918, .3, .15, .01, .25, .42, .1], [1936, .25, .28, .015, .2, .42, .13], [1945, .25, .3, .05, .1, .35, .3], [1962, .3, .12, .03, .08, .35, .27], [1991, .36, .04, .03, .05, .22, .45]], mix = (k: number, y: number) => at(MIX.map((m): [number, number] => [m[0], m[k]]), y);
/** Aircraft and ships by kind. Today's ships are counted in the source, everything else is shared out the way it was done at the time. */
export function arsenal(code: string, y: number, air: number, ships: number) {
  const now = y >= NOW, real = now ? MODERN[idx(code)]?.fleet : undefined, heavy = now ? Math.min(air, HEAVY[code] || 0) : Math.round(air * mix(2, y) * (y > 1955 && air < 1500 ? .1 : 1)), strike = Math.round((air - heavy) * (now ? .36 : mix(1, y)));
  const flat = y > 1918 && /^(USA|GBR|JPN|FRA)$/.test(code) || y > 1975 && code === 'RUS' ? mix(3, y) : 0, w = [flat, mix(4, y), mix(5, y), mix(6, y)]; return [air - heavy - strike, strike, heavy, ...split(ships, real || [...w, 1 - w.reduce((a, b) => a + b, 0)])];
}

// colours that belong to a regime rather than to a country
const HUES = table(`RUS 1917.11.7=#5f8f6b; 1991.12.26=#b4473d
DEU 1918.11.9=#74797c; 1933.1.30=#8b9095; 1945.5.8=#5f6660
AUT 1918.11.12=#d9cba6
TUR 1923.10.29=#a7a05b
CHN 1949.10.1=#cdb25a
SRB 1918.12.1=#8a6a9c; 2006.6.3=#6f86b8
JPN 1945.9.2=#e3d3ad
IND 1947.8.15=#cf8f5a
ITA 1946.6.2=#5fa673
CZE 1993.1.1=#4fa3a0`, ';');

// ---------- where people live: each cell's share of today's country
const share = (() => {
  const town = new Float64Array(N), land = new Float64Array(N), W = new Float64Array(M.codes.length), A = new Float64Array(M.codes.length), s = new Float32Array(N);
  for (const c of cities) town[c.cell] += c.pop; for (let i = 0; i < N; i++) { land[i] = km2[i] * [1, .75, .3, .04, .35][terr[i]] * (Math.abs(latDeg[i]) > 60 ? .08 : 1); W[homeOf[i]] += town[i]; A[homeOf[i]] += land[i]; }
  for (let i = 0; i < N; i++) { const h = homeOf[i]; s[i] = W[h] ? .55 * town[i] / W[h] + .45 * land[i] / A[h] : land[i] / A[h]; } return s;
})();
const regionOf = (() => { // the people without a state that each cell belongs to, or -1
  const r = new Int16Array(N).fill(-1), put = (k: number, where: string) => { const on = area(where); for (let i = 0; i < N; i++) if (on(i, [])) r[i] = k; };
  regions.forEach((x, k) => put(REGION0 + k, x[4])); put(idx('TIB'), 'CHN:Tibet'); put(idx('TVA'), 'RUS:Tuva Republic'); put(idx('HJZ'), 'SAU:Makkah|Al Madinah|Tabuk|Al-Baha'); put(idx('YMD'), "YEM:Hadhramaut|Al Mahrah|Lahij|Abyan|Shabwah|Ad Dali'"); return r;
})();
const cores = list(T.CORES, '\n').map(l => { const [when, where, who] = l.split(' | '); return { when, where, who: idx(who), on: null as Test | null }; }), regionWish = regions.map(r => curves('x ' + r[5]).get('x')!);
const NEAR: Record<string, string> = { CYN: 'CYP', SOL: 'SOM' };

export const yearOf = (date: number) => { const y = date / 10000 | 0, m = (date / 100 | 0) % 100 || 1, d = date % 100 || 1; return y + (Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 1)) / 864e5 / 365; };
export const toDate = (date: number) => new Date(Date.UTC(date / 10000 | 0, ((date / 100 | 0) % 100 || 1) - 1, date % 100 || 1));

export function worldOn(date: number): World {
  const y = yearOf(date), now = y >= NOW, b = bordersOn(date), owner = Int16Array.from(b.owner, idx), ctrl = Int16Array.from(b.holder, idx), K = CODES.length, pop = new Float32Array(N), gdp = new Float32Array(N), ind = new Float32Array(N), town = new Float32Array(N);
  // people, income and industry of every cell
  const P = M.codes.map((c, i) => { const m = MODERN[i]; if (now) return m.pop; const p = pick(E.pop[c], E.Y, y); if (p !== null) return p; const n = NEAR[c]; return n ? m.pop * pick(E.pop[n], E.Y, y)! / MODERN[idx(n)].pop : m.pop * .4; }), top = pick(E.gpc.USA, E.Y, y)!;
  const G = M.codes.map((c, i) => now ? MODERN[i].gdp / MODERN[i].pop * 1e3 : pick(E.gpc[c], E.Y, y) ?? pick(E.gpc[NEAR[c]], E.Y, y) ?? top * .13), works = M.codes.map((_, h) => now ? MODERN[h].ind / MODERN[h].gdp : .02 + .3 * Math.min(1, G[h] / top) ** .8);
  for (let i = 0; i < N; i++) { const h = homeOf[i]; pop[i] = P[h] * share[i]; gdp[i] = pop[i] * G[h] / 1e3; ind[i] = gdp[i] * works[h]; }
  for (const c of cities) { const h = homeOf[c.cell]; town[c.cell] = Math.max(town[c.cell], c.pop * Math.min(1, P[h] / MODERN[h].pop)); }
  const sum = Array.from({ length: K }, () => ({ pop: 0, gdp: 0, ind: 0, own: 0, held: 0, men: 0 })); for (let i = 0; i < N; i++) { const s = sum[owner[i]]; s.pop += pop[i]; s.gdp += gdp[i]; s.ind += ind[i]; s.own++; sum[ctrl[i]].held++; }

  // capitals: the one of the time if the country still holds it, otherwise its largest town
  const best = new Int32Array(K).fill(-1), size = new Float32Array(K).fill(-1), seat = CODES.map((code, i) => { const c = cityNamed(until(caps.get(code), date) || extra[i - M.codes.length]?.[4] || regions[i - REGION0]?.[6] || ''); return c && (ctrl[c.cell] === i || !sum[i].held) ? c.id : -1; });
  cities.forEach((c, k) => { for (const o of new Set([ctrl[c.cell], sum[owner[c.cell]].held ? -1 : owner[c.cell]])) { if (o < 0) continue; const v = c.pop + (homeOf[c.cell] === o ? c.cap * 1e6 : 0); if (v > size[o]) { size[o] = v; best[o] = k; } } });
  const capCity = seat.map((c, i) => c >= 0 ? c : best[i] >= 0 ? best[i] : cities.findIndex(c => c.cap && homeOf[c.cell] === i)), cap = capCity.map((c, i) => c >= 0 ? cities[c].cell : sum[i].held ? ctrl.indexOf(i) : owner.indexOf(i));

  // land overseas from the capital, and whom the people there feel part of
  const colony = new Uint8Array(N).fill(1), st: number[] = []; for (let k = 0; k < K; k++) if (cap[k] >= 0 && owner[cap[k]] === k) { colony[cap[k]] = 0; st.push(cap[k]); while (st.length) { const i = st.pop()!; for (const j of nbs[i]) if (colony[j] && owner[j] === k) { colony[j] = 0; st.push(j); } } }
  const core = Int16Array.from(homeOf, (h, i) => regionOf[i] >= 0 ? regionOf[i] : h), rest = new Uint8Array(N); for (const c of cores) if (during(c.when, date)) { c.on ??= area(c.where); for (let i = 0; i < N; i++) if (c.on(i, b.owner)) core[i] = c.who; }
  const wish = CODES.map((c, i) => { const q = restless.get(c) || (i >= REGION0 ? regionWish[i - REGION0] : null); return q ? y < q[0][0] ? 0 : at(q, y) : 14; });
  for (let i = 0; i < N; i++) { const o = owner[i]; if (core[i] === o) colony[i] = 0; else rest[i] = wish[core[i]]; if (colony[i] && homeOf[i] === o) colony[i] = 0; sum[o].men += pop[i] * (colony[i] ? .15 : 1); }

  const nations = CODES.map((code, i): Nation => {
    const m = MODERN[i], x = extra[i - M.codes.length], r = regions[i - REGION0], s = sum[i], rich = s.pop ? s.gdp / s.pop * 1e3 / top : .1, [name, adj] = (until(names.get(code), date) || '').split('/');
    let ideo: Ideology | undefined; for (const [k, L] of rule) if (!ideo && L.some(([c, a, z]) => c === code && date >= a && date < z)) ideo = k;
    if (!ideo) { const g = E.reg[code]?.split(',').filter(q => +q.slice(0, 4) <= y).pop(); ideo = g && 'dl'.includes(g[4]) || !g && (r || (m?.stab ?? 0) > 70) ? 'democracy' : 'autocracy'; }
    const mil = now && m ? null : army(code, y), curve = (c: Map<string, Curve>, end: number | undefined, fade = 0) => { const q = c.get(code); return q ? at(end === undefined ? q : [...q, [2025, end]], y) * (fade ? cl(1 - (q[0][0] - y) / fade, 0, 1) : 1) : null; }, hand = men.filter(q => q[0] === code).map(q => q[1]), stretch = hand.find(q => y >= q[0][0] && y <= q[q.length - 1][0]);
    const act = !s.held ? 0 : now && m ? m.act : Math.round((stretch ? at(stretch, y) : mil?.[0] ?? (hand.length ? at([...hand[hand.length - 1], [2025, m ? m.act / 1e3 : 0]], y) : s.men * 1.6)) * 1e3), bud = now && m ? m.bud : mil?.[1] || act / 1e6 * 20 * (.2 + rich), draft = y < 1950 ? /^(GBR|USA|CAN|AUS|NZL|ZAF|IND|CHN)$/.test(code) ? .012 : .04 : .014;
    const w = curve(sea, m?.sea, 20) ?? (m ? m.sea * (y < 1950 ? .3 : .8) : 0), who = lead.get(code)?.filter(q => q[0] <= date).pop(), known = now && m && y >= 2024 || !lead.has(code) && m && now, on = s.held ? 1 : 0, planes = on * Math.round(now && m ? m.air : curve(air, m?.air, 8) ?? (m ? m.air * (y < 1935 ? 0 : y < 1955 ? .4 : 1.1) : 0)), hulls = on * Math.round(now && m ? m.ships : w / (y < 1930 ? 5 : y < 1950 ? 4.3 : 6.5));
    return {
      code, name: name || m?.name || x?.[1] || r[0], adj: adj || m?.adj || x?.[2] || r[1], color: until(HUES.get(code), date) || m?.color || x?.[3] || r[2], flag: until(flags.get(code), date) || (m ? code : x?.[5] || r[3]),
      leader: known ? m.leader : who && (y < 2016 || who[0] > 20160000) && (s.own > 0 || !m) ? who[1] : '', title: known ? m.title : '', ideo, pop: s.pop, gdp: s.gdp, ind: s.ind, bud, act,
      res: now && m ? Math.round(m.res + m.par * .5) : Math.round(s.men * 1e6 * draft * (s.men > 150 ? .5 : 1)), air: planes, sea: on * Math.round(now && m ? m.sea : w), ships: hulls, arms: arsenal(code, y, planes, hulls),
      nukes: m ? y >= 2026 ? m.nukes : +(E.nuk[code]?.split(',').filter(q => +q.slice(0, 4) <= y).pop()?.slice(5) ?? 0) : 0, tech: Math.round(now && m ? m.tech : curve(tech, m?.tech) ?? Math.min(80, 12 + 64 * Math.min(1, rich) ** .55)), stab: Math.round(now && m ? m.stab : curve(calm, m?.stab) ?? ({ democracy: 60, monarchy: 54, autocracy: 50, communism: 58, fascism: 62, theocracy: 52 })[ideo] + 18 * Math.min(1, rich)),
      cap: cap[i], capCity: capCity[i], men: s.men
    };
  });

  const member = (s: string) => { const j = s.indexOf(':'), c = j < 0 ? s : s.slice(0, j); return (j < 0 || during(s.slice(j + 1), date)) && sum[idx(c)].own ? idx(c) : -1; }, side = (s: string) => [...new Set(s.split(',').map(member))].filter(i => i >= 0), holds = (L: number[]) => L.some(i => sum[i].held);
  const pacts = list(T.PACTS, '\n').map(l => l.split(' | ')).filter(p => during(p[1], date)).map(([name, , m]) => ({ name, m: side(m) })).filter(p => p.m.length > 1);
  const wars = list(T.WARS, '\n').map(l => l.split(' | ')).filter(w => during(w[1], date)).map(([name, when, a, z]) => ({ name, a: side(a), b: side(z), days: Math.round((+toDate(date) - +toDate(span(when)[0])) / 864e5) })).filter(w => holds(w.a) && holds(w.b));
  const views: World['views'] = []; for (const l of list(T.VIEWS, '\n')) { const i = l.indexOf(': '); if (during(l.slice(0, i), date)) for (const v of l.slice(i + 2).split(',')) { const [a, z, n] = v.split(' '); views.push([idx(a), idx(z), +n]); } }
  const plans = list(T.PLANS, '\n').map(l => l.split(' | ')).filter(p => during(p[0], date)).map(([, code, name, n, way]) => ({ c: idx(code), name, n: +n, towns: way.split(',').map(cityCell) }));
  return { date, year: y, nations, owner, ctrl, core, rest, colony, pop, gdp, ind, town, pacts, wars, views, plans };
}
/** Town names of the day. */
export const townsOn = (date: number) => cities.map(c => until(towns.get(c.name), date) || c.name);
/** For the tests: names in the tables that match nothing. */
export const strays = () => [...[...caps.values()].flat().map(s => s[1]), ...extra.map(x => x[4]), ...regions.map(r => r[6]).filter(Boolean), ...towns.keys()].filter(n => cityCell(n) < 0).concat([...new Set([...names.keys(), ...flags.keys(), ...caps.keys(), ...air.keys(), ...sea.keys(), ...tech.keys(), ...calm.keys(), ...men.map(q => q[0]), ...restless.keys(), ...[T.PACTS, T.WARS].flatMap(t => list(t, '\n').flatMap(l => l.split(' | ').slice(2).flatMap(m => m.split(',').map(q => q.split(':')[0])))), ...list(T.VIEWS, '\n').flatMap(l => l.slice(l.indexOf(': ') + 2).split(',').flatMap(v => v.split(' ').slice(0, 2)))])].filter(c => idx(c) < 0));
