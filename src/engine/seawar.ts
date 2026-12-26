// The war at sea: fleets leave their harbours when a war begins, hunt each other, lie off enemy coasts, shell them and cover landings.
import { WQ, cities, cityCell, cl, coast, cx, cy, dist, dxw, kmPerQ, kmTo, project, seaWay, water } from './geo.ts';
import { split } from '../data/worldData.ts';
import { C, DT, G, MAX, adj, andList, at, ctrl, emit, fights, frontOf, hurt, isF, isH, nm, nth, quality, rnd, value, type Fleet, type Op, type SeaBattle } from './state.ts';
import { KINDS, PLANES, cut, lose } from './forces.ts';
import { raid } from './airwar.ts';

/** Set by the page, to show what happens: a ship goes down, guns fire at a coast. */
export const deck = { sink: null as ((f: Fleet, kind: number, b: SeaBattle | null) => void) | null, shell: null as ((f: Fleet, cell: number) => void) | null };

// ================================================================ seas and harbours
/** Name, longitude, latitude, and how far it reaches in kilometres. */
const SEAS = `Arctic Ocean 0 84 900|Barents Sea 37 74 700|Kara Sea 72 76 500|Norwegian Sea 2 67 700|Greenland Sea -8 76 500|North Sea 3 56.5 400|Baltic Sea 19 57 400|Gulf of Bothnia 20 62.5 300|Gulf of Finland 26 59.9 180|English Channel -1.5 50 250|Irish Sea -5 53.7 150|Bay of Biscay -4.5 45.5 330|Strait of Gibraltar -5.6 35.9 120|Mediterranean Sea 4 39.5 520|Mediterranean Sea 29 33.8 560|Mediterranean Sea 17 34.5 400|Tyrrhenian Sea 12 39.8 260|Adriatic Sea 16 42.8 300|Ionian Sea 18.8 37.8 250|Aegean Sea 25 38.3 280|Black Sea 34 43.5 520|Sea of Azov 36.7 46 130|Red Sea 38 20 650|Red Sea 35 26 300|Gulf of Aden 48 12.3 400|Arabian Sea 63 16 1100|Persian Gulf 52 26.8 430|Gulf of Oman 58.5 25 250|Bay of Bengal 88 14 900|Andaman Sea 96 10 450|Strait of Malacca 100.5 3.5 300|Gulf of Thailand 101.5 10 330|South China Sea 114 14 900|Taiwan Strait 119.5 24.3 200|East China Sea 125 29.5 480|Yellow Sea 123 36 380|Korea Strait 129 34.5 130|Sea of Japan 135 40 600|Sea of Okhotsk 149 54 750|Bering Sea -178 58 900|Philippine Sea 132 18 1100|Java Sea 111 -5 500|Celebes Sea 122 3.5 400|Banda Sea 127 -5.5 430|Arafura Sea 135 -9.5 430|Timor Sea 127 -11.5 300|Coral Sea 154 -17 950|Tasman Sea 160 -38 950|Great Australian Bight 130 -35 700|Caribbean Sea -75 15 950|Gulf of Mexico -90 25 750|Labrador Sea -53 57 600|Hudson Bay -85 60 500|Baffin Bay -67 73 450|Gulf of Alaska -145 57 700|Gulf of Guinea 3 2 800|Mozambique Channel 41 -17 600|North Atlantic -45 38 2900|South Atlantic -15 -25 3200|Indian Ocean 78 -18 3400|North Pacific 175 35 3600|North Pacific -145 32 3000|South Pacific -130 -28 4200|South Pacific 175 -25 1500|Southern Ocean 90 -62 1500|Southern Ocean -60 -62 1200`.split('|').map(s => { const [, name, lo, la, r] = s.match(/^(.*?) (-?[\d.]+) (-?[\d.]+) (\d+)$/)!, [x, y] = project(+lo, +la); return { name, x, y, r: +r }; });
export const seaAt = (x: number, y: number) => { let b = SEAS[0], bs = 1e9; for (const s of SEAS) { const d = kmTo(x, y, s.x, s.y) - s.r; if (d < bs) { bs = d; b = s; } } return b.name; }, theSea = (n: string) => (/^(Hudson|Baffin) /.test(n) ? '' : 'the ') + n;
/** A stretch of water as people would call it: the sea, or on a wide ocean the town it lies off. */
export function waters(x: number, y: number) { const sea = seaAt(x, y), town = /Atlantic|Pacific|Indian Ocean|Philippine|Southern/.test(sea) && townBy(x, y); return town ? { at: `off ${town}`, by: `off ${town}` } : { at: `in ${theSea(sea)}`, by: `of ${theSea(sea)}` }; }
/** The town on the coast that people would name this place after. */
function townBy(x: number, y: number) { let name = '', bs = 420; for (const t of big) { const d = kmTo(x, y, t.x, t.y) - Math.sqrt(t.pop) * 1.5; if (d < bs) { bs = d; name = t.name; } } return name; }
const known = new Set('Norfolk,San Diego,Honolulu,Bremerton,Jacksonville,Pensacola,Vladivostok,Petropavlovsk-Kamchatsky,Murmansk,Kaliningrad,St. Petersburg,Sevastopol,Novorossiysk,Qingdao,Zhanjiang,Ningbo,Sanya,Sasebo,Kure,Maizuru,Portsmouth,Plymouth,Toulon,Mumbai,Vishakhapatnam,Kochi,Karachi,Taranto,Kiel,Rostock,Lisbon,Bergen,Karlskrona,Gdynia,Constanța,Varna,Odessa,Izmir,Izmit,Piraeus,Alexandria,Haifa,Jeddah,Al Jubayl,Kaohsiung,Busan,Wonsan,Nampo,Haiphong,Cam Ranh,Perth,Sydney,Darwin,Halifax,Vancouver,Rio de Janeiro,Bahía Blanca,Valparaíso,Punta Arenas,Callao,Veracruz,Cape Town,Durban,Surabaya,Jakarta,Colombo'.split(',').map(cityCell));
const shore = cities.filter((t, k) => coast[t.cell] && cities.findIndex(q => q.cell === t.cell) === k).map(t => t.cell), beach: number[] = []; coast.forEach((v, i) => { if (v) beach.push(i); });
const big = cities.filter(t => coast[t.cell] && t.pop > 150).map(t => ({ name: t.name, x: cx[t.cell], y: cy[t.cell], pop: t.pop }));
const ports = new Map<number, number[]>();
/** Harbours of a country, best first: naval bases, then its largest towns on the coast. */
export function harbours(c: number) { let L = ports.get(c); if (!L) ports.set(c, L = shore.filter(i => ctrl[i] === c).map((i): [number, number] => [value[i] + (known.has(i) ? 9 : 0), i]).sort((a, b) => b[0] - a[0]).slice(0, 30).map(x => x[1])); return L; }

// ================================================================ fleets
export const ships = (f: Fleet) => f.ships.reduce((a, b) => a + b, 0), /** Out of harbour. */ afloat = (f: Fleet) => f.job !== 'port' || f.way.length > 0;
export const might = (f: Fleet) => { const k = C[f.c]; return f.ships.reduce((s, v, i) => s + v * KINDS[i + PLANES].sea, 0) * k.hull * quality(k) * (.4 + .6 * f.org) * (.5 + .5 * k.ready); };
export const fleetOf = (id: number) => G.fleets.find(f => f.id === id);
/** The ships of a country that lie in harbour without a fleet form some, each at home in a port of its own. user: the player wants them at peace too. */
export function launch(c: number, user?: boolean) {
  const k = C[c], have = k.arms.slice(PLANES).map((v, i) => v - G.fleets.reduce((s, f) => s + (f.c === c ? f.ships[i] : 0), 0)), n = have.reduce((a, b) => a + Math.max(0, b), 0); if (n < 1) return;
  const foes = C.filter(x => isH(c, x.i) && x.cap >= 0).map(x => x.cap), rank = new Map(harbours(c).map(i => [i, value[i] + (known.has(i) ? 9 : 0) - (foes.length ? Math.min(...foes.map(f => dist(i, f))) / 900 : 0)])), L = [...rank.keys()].sort((a, b) => rank.get(b)! - rank.get(a)!), home: number[] = [], many = cl(Math.round(Math.sqrt(n) / 2.1), 1, 7);
  for (const gap of [900, 350, 0]) for (const i of L) if (home.length < many && !home.includes(i) && home.every(p => dist(p, i) > gap) && water(cx[i], cy[i], 3)) home.push(i); if (!home.length) return;
  const pack = have[4] >= 5 && home.length > 1 && n - have[4] >= 5, w = home.map((_, i) => pack && i === home.length - 1 ? 0 : .85 ** i), part = have.map((v, i) => split(Math.max(0, v), i === 4 && pack ? w.map((x, j) => j === home.length - 1 ? 3 : x * .5) : w));
  home.forEach((p, j) => { const own = part.map(L => L[j]), all = own.reduce((a, b) => a + b, 0); if (!all) return; const [x, y] = water(cx[p], cy[p], 3)!, sea = seaAt(x, y).replace(/^(North|South) (Atlantic|Pacific)$/, '$2').replace(/^(Baltic|Adriatic|Caribbean|Mediterranean|Norwegian|Arabian|Barents|Tyrrhenian|Ionian|Aegean|Philippine) Sea$/, '$1'), kind = own[4] === all ? 'Submarines' : 'Fleet', same = G.fleets.filter(f => f.c === c && f.name.endsWith(`${sea} ${kind}`)).length;
    G.fleets.push({ id: ++G.fid, c, name: `${same ? nth(same + 1) + ' ' : ''}${sea} ${kind}`, ships: own, full: all, x, y, port: p, job: 'port', aim: -1, way: [], run: 0, org: .95, rest: 0, user }); });
}
/** Make the fleets of a country agree with the ships it has: new ones join, missing ones leave. */
export function enlist(c: number) {
  const L = G.fleets.filter(f => f.c === c); if (!L.length) return;
  C[c].arms.slice(PLANES).forEach((v, i) => { let d = v - L.reduce((s, f) => s + f.ships[i], 0); while (d) { const f = d > 0 ? L.reduce((a, b) => ships(b) < ships(a) ? b : a) : L.reduce((a, b) => b.ships[i] > a.ships[i] ? b : a), n = d > 0 ? Math.ceil(d / L.length) : -Math.min(-d, f.ships[i]); if (!n) break; f.ships[i] += n; f.full = Math.max(1, f.full + n); d -= n; } }); if (L.some(f => !ships(f))) scrap();
}
function scrap() { G.fleets = G.fleets.filter(f => ships(f) > 0); }
/** Fleets come and go with the wars. A country at peace keeps them only while the player has orders for them. */
export function moor() {
  ports.clear(); const mine = new Set(G.fleets.filter(f => f.user).map(f => f.c)), out = new Int32Array(MAX); G.fleets = G.fleets.filter(f => fights(f.c) && ships(f) > 0 && (C[f.c].nw > 0 || mine.has(f.c))); for (const f of G.fleets) { out[f.c] += ships(f); if (C[f.c].nw) { if (f.user && f.job === 'port') f.user = false; } else if (!f.user) { f.user = true; f.fight = 0; home(f); } }
  const afloat_ = (d: number) => C[d].ships > 0 || harbours(d).some(i => water(cx[i], cy[i], 3)); // nobody sends a fleet against a country without a coast
  for (const k of C) if (k.nw && fights(k.i) && k.ships - out[k.i] > Math.max(0, k.ships * .3) && C.some(d => isH(k.i, d.i) && afloat_(d.i))) launch(k.i);
  for (const b of G.seas) if (b.end === undefined && !sidesOf(b).every((L, s, S) => L.some(f => S[1 - s].some(e => isH(f.c, e.c))))) over(b, -1); for (const f of G.fleets) if (f.fight && !G.seas.some(b => b.id === f.fight && b.end === undefined)) f.fight = 0;
}

// ================================================================ under way
/** Set course for a place on the water, or stop this many kilometres short of it. */
function steer(f: Fleet, x: number, y: number, short = 0) { const w = seaWay(f.x, f.y, x, y); f.run = 0; f.way = []; if (!w) return false; const end = w[w.length - 1][2] - short; while (w.length > 1 && w[w.length - 1][2] > end) w.pop(); if (w.length > 1) f.way = w; return true; }
function home(f: Fleet) {
  if (!isF(f.c, ctrl[f.port])) { let b = -1, bs = 1e9; for (const k of C) if (k.i === f.c || isF(f.c, k.i)) for (const i of harbours(k.i)) { const d = kmTo(f.x, f.y, cx[i], cy[i]) * (k.i === f.c ? 1 : 1.5); if (d < bs && ctrl[i] === k.i && water(cx[i], cy[i], 3)) { bs = d; b = i; } } if (b < 0) return false; f.port = b; }
  const w = water(cx[f.port], cy[f.port], 3); f.job = 'port'; f.aim = -1; return !!w && steer(f, w[0], w[1]);
}
/** The player sends a fleet somewhere, or hands it back to the staff. */
export function sendFleet(id: number, x: number, y: number) { const f = fleetOf(id), w = water(x, y, 4); if (!f || f.fight || !w || !steer(f, w[0], w[1])) return false; f.user = true; f.job = 'go'; f.aim = -1; return true; }
export function releaseFleet(id: number) { const f = fleetOf(id); if (f && !f.fight) { f.user = !C[f.c].nw; home(f); } }
export const within = (f: { x: number; y: number }, x: number, y: number, km: number) => { const r = km / kmPerQ(f.y) * 1.2; return Math.abs(f.y - y) < r && Math.abs(dxw(f.x - x)) < r && kmTo(f.x, f.y, x, y) < km; };

/** What a fleet does next, decided every other day. */
export function command(f: Fleet) {
  const k = C[f.c], b = k.bloc; if (f.fight || f.user || !k.nw || !b || !G.fleets.includes(f)) return; if (f.org < .45 || ships(f) < f.full * .4 && f.org < .7) { if (afloat(f) && f.job !== 'port') home(f); return; } if (f.job === 'port' && (f.way.length || f.org < .85 || G.t < f.rest)) return;
  const wolf = !f.ships[0] && !f.ships[1] && !f.ships[2] && !f.ships[3], foes = G.fleets.filter(e => isH(f.c, e.c) && afloat(e) && G.t >= e.rest), group = (e: Fleet, km: number) => G.fleets.reduce((s, o) => s + (isF(e.c, o.c) && afloat(o) === afloat(e) && within(o, e.x, e.y, km) ? might(o) : 0), 0), far = (e: Fleet) => kmTo(f.x, f.y, e.x, e.y), us = group(f, 700);
  // a target that is still far away may move a good deal before the course is set anew
  const chase = (e: Fleet) => { const end = f.way.at(-1); if (f.job === 'hunt' && f.aim === e.id && end && within({ x: end[0], y: end[1] }, e.x, e.y, Math.max(220, (end[2] - f.run) * .3))) return true; if (!steer(f, e.x, e.y)) return false; f.job = 'hunt'; f.aim = e.id; return true; }, nearest = (L: Fleet[]) => L.map((e): [number, Fleet] => [far(e), e]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  // whoever comes close to the own harbour is driven off, if that can work; now and then a weaker fleet dares it anyway
  const p = f.port, dare = rnd() < .07, close = nearest(foes.filter(e => within(e, cx[p], cy[p], 1200))), near = close.find(e => group(e, 500) < us * (dare ? 3 : 1.15)); if (near && chase(near)) { if (dare) for (const o of G.fleets) if (o !== f && o.c === f.c && !o.user && !o.fight && o.job === 'port' && !o.way.length && o.org > .8 && within(o, f.x, f.y, 1300) && steer(o, near.x, near.y)) { o.job = 'hunt'; o.aim = near.id; } return; } // everything that floats goes along
  if (close.length && !near) { if (f.job !== 'port') home(f); return; } if (k.fleet === 'guard') return patrol(f);
  const op = wolf ? undefined : G.ops.find(o => o.kind === 'naval' && !o.quiet && isF(f.c, o.c) && !G.fleets.some(e => e !== f && e.job === 'escort' && e.aim === o.id) && kmTo(f.x, f.y, cx[o.target], cy[o.target]) < 5000); if (op) { if (f.job === 'escort' && f.aim === op.id) return; const w = water(cx[op.target], cy[op.target]); if (w && steer(f, w[0], w[1], 50)) { f.job = 'escort'; f.aim = op.id; return; } }
  if (wolf ? b.own > b.foe * .25 : b.own > b.foe * (k.fleet === 'blockade' ? .6 : 1.05)) { // the stronger side looks for the enemy, or lies off his harbours; submarines dare it alone
    const prey = nearest(foes.filter(e => far(e) < (wolf ? 2500 : 4500))).slice(0, 4).find(e => group(e, 500) < us * (wolf ? 2 : 1.1) && G.fleets.filter(o => o !== f && o.job === 'hunt' && o.aim === e.id).length < 2); if (prey && chase(prey)) return;
    if (f.job === 'blockade' && f.aim >= 0 && isH(f.c, ctrl[f.aim])) return; let best = -1, bs = 0; for (const d of C) if (isH(f.c, d.i) && !d.out && d.rebel < 0) for (const [j, i] of harbours(d.i).slice(0, 5).entries()) { const km = kmTo(cx[p], cy[p], cx[i], cy[i]); if (km > (k.arms[PLANES] ? 2e4 : 4500)) continue; const s = (d.sea ** .4 + 2) / (1 + j * .3) / (1 + kmTo(f.x, f.y, cx[i], cy[i]) / 2500) / (1 + G.fleets.filter(o => o !== f && isF(f.c, o.c) && o.job === 'blockade' && dist(o.aim, i) < 400).length); if (s > bs && ctrl[i] === d.i) { bs = s; best = i; } }
    const w = best >= 0 ? water(cx[best], cy[best]) : null; if (w && steer(f, w[0], w[1], 170)) { f.job = 'blockade'; f.aim = best; return; }
  }
  if (!foes.length || rnd() < .6) patrol(f); else if (f.job !== 'port') home(f);
}
/** Up and down the own coast. */
function patrol(f: Fleet) { if (f.job === 'guard' && f.way.length) return; const L = harbours(f.c).filter(i => ctrl[i] === f.c && within(f, cx[i], cy[i], 1500)), i = L.length ? L[rnd() * L.length | 0] : f.port, w = water(cx[i], cy[i]); if (w && steer(f, w[0], w[1], 70)) { f.job = 'guard'; f.aim = i; } }

/** Every tick: ships move, hostile fleets that meet open fire, and battles go on. */
export function cruise() {
  for (const f of G.fleets) {
    if (f.fight || !f.way.length) continue; f.run += (f.ships[0] || f.ships[1] || f.ships[2] || f.ships[3] ? 430 : 340) * DT; const w = f.way, end = w[w.length - 1]; if (f.run >= end[2]) { f.x = end[0]; f.y = end[1]; f.way = []; f.run = 0; continue; }
    let i = 1; while (w[i][2] < f.run) i++; const a = w[i - 1], b = w[i], t = (f.run - a[2]) / (b[2] - a[2] || 1); f.x = Math.round(a[0] + dxw(b[0] - a[0]) * t + WQ) % WQ; f.y = Math.round(a[1] + (b[1] - a[1]) * t);
  }
  const L = G.fleets.filter(f => afloat(f) && C[f.c].nw && G.t >= f.rest); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const f = L[i], e = L[j]; if (f.fight && e.fight || !isH(f.c, e.c) || !within(f, e.x, e.y, 165)) continue; if (f.fight || e.fight) enter(f.fight ? e : f, f.fight ? f : e); else meet(f, e); }
  for (const b of G.seas) if (b.end === undefined) clash(b);
}
/** How well troops fight their way ashore: guns and aircraft from the sea make the difference. */
export const cover = (c: number, cell: number) => G.fleets.some(f => isF(c, f.c) && afloat(f) && within(f, cx[cell], cy[cell], 260)) ? .86 : .68;
/** How much more or less dangerous the way across is with warships of either side around. */
export function danger(op: Op) { const P = op.pts, t = op.prog * (P.length - 1), i = Math.min(P.length - 2, t | 0), x = (P[i][0] + dxw(P[i + 1][0] - P[i][0]) * (t - i) + WQ) % WQ, y = P[i][1] + (P[i + 1][1] - P[i][1]) * (t - i); let own = 0, foe = 0; for (const f of G.fleets) if (afloat(f) && within(f, x, y, 380)) { if (isH(op.c, f.c)) foe += might(f); else if (isF(op.c, f.c)) own += might(f); } return foe + own ? .5 + 3.5 * foe / (foe + own) : 1; }

// ================================================================ battles at sea
const sidesOf = (b: SeaBattle) => b.fleets.map(L => L.map(fleetOf).filter((f): f is Fleet => !!f && f.fight === b.id && ships(f) > 0)) as [Fleet[], Fleet[]];
/** Named after the sea, or after the nearest town if there was a battle of that name before. */
function christen(x: number, y: number, a: number, d: number) { const L = [`Battle ${waters(x, y).by}`], town = townBy(x, y), used = (n: string) => G.seas.filter(o => o.name.endsWith(n) && (isF(o.a, a) || isF(o.a, d))).length; if (town) L.push(`Battle off ${town}`); const name = L.find(n => !used(n)); if (name) return name; const again = used(L.at(-1)!); return (['', 'Second ', 'Third ', 'Fourth ', 'Fifth '][again] ?? nth(again + 1) + ' ') + L.at(-1); }
function meet(f: Fleet, e: Fleet) {
  const [a, d] = f.job === 'hunt' || e.job === 'guard' || e.job === 'port' ? [f, e] : [e, f], x = (a.x + dxw(d.x - a.x) / 2 + WQ) % WQ, y = (a.y + d.y) / 2, sea = waters(x, y), on = G.seas.find(b => b.end === undefined && within(b, x, y, 450) && (isF(a.c, b.a) && isF(d.c, b.d) || isF(a.c, b.d) && isF(d.c, b.a))); if (on) { const s = isF(a.c, on.a) ? 0 : 1; join(on, s, a); join(on, 1 - s, d); return; } // one great battle rather than many small ones
  const b: SeaBattle = { id: ++G.fid, name: christen(x, y, a.c, d.c), a: a.c, d: d.c, x, y, t0: G.t, t: G.t, fleets: [[a.id], [d.id]], n: [ships(a), ships(d)], lost: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]] };
  a.fight = d.fight = b.id; a.way = []; d.way = []; G.seas.push(b); while (G.seas.length > 60) { const i = G.seas.findIndex(b => b.end !== undefined); if (i < 0) break; G.seas.splice(i, 1); }
  emit('sea', `${adj(a.c)} and ${adj(d.c)} warships open fire on each other ${sea.at}.`, { cell: d.port, who: [a.c, d.c], big: b.n[0] + b.n[1] > 12 && quietSince(a.c, d.c) ? 1 : 0 });
}
const quietSince = (a: number, d: number) => !G.seas.slice(0, -1).some(b => G.t - b.t0 < 12 && (b.a === a && b.d === d || b.a === d && b.d === a));
/** A fleet comes to the aid of its side. */
function enter(f: Fleet, e: Fleet) { const b = G.seas.find(b => b.id === e.fight); if (b && b.end === undefined) join(b, b.fleets[0].includes(e.id) ? 1 : 0, f); }
function join(b: SeaBattle, s: number, f: Fleet) { if (sidesOf(b)[s].some(o => isH(o.c, f.c))) return; b.fleets[s].push(f.id); b.n[s] += ships(f); f.fight = b.id; f.way = []; }
/** One ship of a fleet goes down, or gets away if it is not there. Big ones make headlines. */
export function sink(f: Fleet, by: number, b: SeaBattle | null) {
  let r = rnd() * f.ships.reduce((s, v, i) => s + v * KINDS[i + PLANES].mark, 0), i = 0; while (i < 4 && (r -= f.ships[i] * KINDS[i + PLANES].mark) >= 0) i++; while (i >= 0 && !f.ships[i]) i--; if (i < 0) return; f.ships[i]--; lose(f.c, i + PLANES, 1, by); if (b) b.lost[b.fleets[0].includes(f.id) ? 0 : 1][i]++; deck.sink?.(f, i, b); if (!ships(f)) scrap();
  if (!i) emit('carrier', `${nm(f.c)} loses an aircraft carrier ${waters(f.x, f.y).at}.`, { cell: f.port, who: [by, f.c], big: 2 });
}
function clash(b: SeaBattle) {
  const S = sidesOf(b), P = S.map(L => L.reduce((s, f) => s + might(f), 0)), luck = .75 + rnd() * .5; if (!S[0].length || !S[1].length || !S[0].some(f => S[1].some(e => isH(f.c, e.c)))) return over(b, S[0].length ? S[1].length ? -1 : 0 : 1); b.t = G.t;
  for (const s of [0, 1]) { const hit = .045 * DT * cl((P[1 - s] * (s ? luck : 1 / luck) / (P[s] || .1)) ** .75, .15, 2.8), by = S[1 - s][0].c; for (const f of S[s]) { f.org -= hit * 3; for (let n = cut(ships(f) * hit * 1.1); n > 0 && ships(f); n--) sink(f, by, b); } }
  if (Math.round(G.t / DT) % 4 === 0) for (const s of [0, 1]) for (const f of S[s]) if (f.ships[0] && S[1 - s].length) raid(f.c, 'sea', f.port, { fleet: S[1 - s][rnd() * S[1 - s].length | 0].id, deck: f.id }); // carriers send their aircraft
  for (const s of [0, 1]) for (const f of S[s]) if (f.org < .3 || !ships(f)) { f.fight = 0; f.rest = G.t + 9; if (ships(f)) home(f); }
  const T = sidesOf(b); if (!T[0].length || !T[1].length) over(b, T[0].length ? 0 : T[1].length ? 1 : -1); scrap();
}
/** The end of a battle. won: the side that keeps the sea, -1 for nobody. */
function over(b: SeaBattle, won: number) {
  b.end = G.t; b.won = won; for (const L of sidesOf(b)) for (const f of L) { f.fight = 0; f.way = []; if (f.job === 'hunt') f.job = 'guard'; } if (won < 0) return; if (!b.lost.some(L => L.some(x => x))) { G.seas = G.seas.filter(o => o !== b); return; } const w = won ? b.d : b.a, l = won ? b.a : b.d, n = b.lost.map(L => L.reduce((x, y) => x + y, 0)), big = b.lost[1 - won].map((v, i) => i < 2 && v ? `${v > 1 ? v + ' ' : i ? 'a ' : 'an '}${KINDS[i + PLANES].one}${v > 1 ? 's' : ''}` : '').filter(Boolean);
  emit('seawin', `${nm(w)} wins the ${b.name}: ${nm(l)} loses ${n[1 - won] || 'no'} ship${n[1 - won] === 1 ? '' : 's'}${big.length ? `, among them ${andList(big)}` : ''}, ${nm(w)} ${n[won] || 'none'}.`, { cell: C[l].cap, who: [w, l], big: n[0] + n[1] > 3 ? 1 : 0 });
}
/** Once a day: repairs in harbour, wear at sea, and guns turned on enemy troops at the coast. */
export function watch() {
  ports.clear(); for (const f of G.fleets) {
    if (!afloat(f)) { f.org = Math.min(1, f.org + .05); f.full = Math.max(1, Math.round(f.full + (ships(f) - f.full) * .1)); continue; } if (f.fight) continue; f.org = Math.max(.4, f.org - .004); if (f.way.length || !C[f.c].nw || rnd() > .7) continue;
    const landing = new Set(G.ops.filter(o => o.kind === 'naval' && isF(f.c, o.c)).map(o => o.target)), r = 210 / kmPerQ(f.y); let best = -1, bs = 0; for (const i of beach) if (Math.abs(cy[i] - f.y) < r && Math.abs(dxw(cx[i] - f.x)) < r && at[i].length && isH(f.c, ctrl[i])) { const s = Math.min(4, at[i].length) + (frontOf[i] ? 2 : 0) + (landing.has(i) ? 6 : 0) + rnd(); if (s > bs) { bs = s; best = i; } }
    if (best < 0) continue; const p = cl(might(f) / 90, .1, 1); for (const u of at[best]) { const l = u.men * .004 * p; u.men -= l; hurt(u, l); u.org = Math.max(.05, u.org - .05 * p); } deck.shell?.(f, best);
  }
}
/** Whose fleets lie off whose coast, as a * MAX + b. */
export const besieged = () => new Set(G.fleets.filter(f => f.job === 'blockade' && !f.way.length && f.aim >= 0).map(f => f.c * MAX + ctrl[f.aim]));
/** What a fleet is up to, for lists. */
export function doing(f: Fleet) {
  const sea = waters(f.x, f.y).at; if (f.fight) return `In battle ${sea}`; const e = f.job === 'hunt' ? fleetOf(f.aim) : undefined, town = (i: number) => cities.filter(t => t.cell === i).sort((a, b) => b.pop - a.pop)[0]?.name ?? 'the coast';
  return f.job === 'port' ? f.way.length ? `Returning to ${town(f.port)}` : f.org < .85 ? `Under repair in ${town(f.port)}` : `In harbour at ${town(f.port)}` : e ? `Hunting the ${adj(e.c)} ${e.name}` : f.job === 'blockade' ? `${f.way.length ? 'On the way to' : 'Lying off'} ${town(f.aim)}` : f.job === 'escort' ? 'Covering a landing' : f.job === 'go' && f.way.length ? `Under way ${sea}` : `On patrol ${sea}`;
}
