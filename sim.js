// sim.js: the world model and war engine. No DOM in here, so test.js can run whole wars in Node.
(() => {
'use strict';
const DT = .25; // one tick is six hours
const TDEF = [1, 1.15, 1.45, 1.05, 1.25], TMOVE = [1, .8, .5, .85, .55]; // plains, hills, mountains, desert, jungle
const M = globalThis.MAP, BASE = globalThis.COUNTRIES, NC = BASE.length;
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const u16 = s => new Uint16Array(bytes(s).buffer);

// ================================================================ static geometry
const Q = M.Q, WQ = M.W * Q, HQ = M.H * Q, PXR = WQ / (2 * Math.PI);
const cx = u16(M.cx), cy = u16(M.cy), N = cx.length, cellProv = u16(M.cp), area = new Float32Array(bytes(M.ca).buffer), terr = bytes(M.ct), coast = bytes(M.cs), sea = bytes(M.sea);
const kmPerQ = y => 40075 / WQ / Math.cosh(M.yt - y / PXR);
const lat = Float64Array.from(cy, y => Math.atan(Math.sinh(M.yt - y / PXR))), lon = Float64Array.from(cx, x => x / PXR), sLat = lat.map(Math.sin), cLat = lat.map(Math.cos);
const dist = (a, b) => 6371 * Math.acos(Math.min(1, sLat[a] * sLat[b] + cLat[a] * cLat[b] * Math.cos(lon[a] - lon[b])));
const dxw = d => d > WQ / 2 ? d - WQ : d < -WQ / 2 ? d + WQ : d; // shortest way round the globe

const arc = (() => { // shared borders: left cell, right cell, points
  const h = u16(M.arcs), raw = bytes(M.xy), n = h.length / 3, l = new Uint16Array(n), r = new Uint16Array(n), seam = new Uint8Array(n), start = new Uint32Array(n + 1), P = new Uint16Array(raw.length);
  let o = 0, p = 0; const take = k => { let x = raw[o] | raw[o + 1] << 8, y = raw[o + 2] | raw[o + 3] << 8; o += 4; P[p++] = x; P[p++] = y; while (--k > 0) { x += raw[o++] << 24 >> 24; y += raw[o++] << 24 >> 24; P[p++] = x; P[p++] = y; } };
  for (let a = 0; a < n; a++) { start[a] = p / 2; l[a] = h[3 * a]; r[a] = h[3 * a + 1]; seam[a] = h[3 * a + 2] >> 15; take(h[3 * a + 2] & 32767); } start[n] = p / 2;
  const rivers = M.rivers.map(k => { const s = p / 2; take(k); return [s, k]; });
  return { n, l, r, seam, start, P, rivers };
})();
const nb = Array.from({ length: N }, () => new Map());
for (let a = 0; a < arc.n; a++) { const i = arc.l[a] - 1, j = arc.r[a] - 1; if (i < 0 || j < 0) continue; const len = arc.start[a + 1] - arc.start[a]; nb[i].set(j, (nb[i].get(j) || 0) + len); nb[j].set(i, (nb[j].get(i) || 0) + len); }
const strait = new Set(), home = i => M.prov[cellProv[i]][1]; for (const [i, j] of M.straits) if (!nb[i].has(j) && (home(i) === home(j) || dist(i, j) < 200)) { // Kinmen is a short hop from China, but its cell is on Taiwan proper: that takes a fleet
  nb[i].set(j, 0); nb[j].set(i, 0); strait.add(i * N + j); strait.add(j * N + i); }
const as = new Uint32Array(N + 1), al = [], ad = []; nb.forEach((m, i) => { as[i] = al.length; for (const j of m.keys()) { al.push(j); ad.push(Math.max(8, dist(i, j))); } }); as[N] = al.length;
const nbs = nb.map(m => [...m.keys()]);

const cities = M.cities.map(([name, x, y, pop, cap, cell], id) => ({ id, name: name.replace(/\s+/g, ' '), x: x * Q, y: y * Q, pop, cap, cell }));
const cityOf = new Int32Array(N).fill(-1); cities.forEach((c, i) => { const k = cityOf[c.cell]; if (k < 0 || c.cap > cities[k].cap || c.cap === cities[k].cap && c.pop > cities[k].pop) cityOf[c.cell] = i; });
const provName = i => M.prov[cellProv[i]][0], place = i => cityOf[i] >= 0 ? cities[cityOf[i]].name : provName(i);
const startOwner = Int16Array.from(cellProv, p => M.prov[p][1]), homeCells = new Int32Array(NC); for (const c of startOwner) homeCells[c]++;
const capCell = BASE.map((_, c) => { let b = -1, s = -1; for (const q of cities) if (startOwner[q.cell] === c && q.cap * 1e6 + q.pop > s) { s = q.cap * 1e6 + q.pop; b = q.cell; } if (b < 0) b = startOwner.indexOf(c); return b; });
const baseVal = Float32Array.from(cityOf, (k, i) => .3 + (k < 0 ? 0 : Math.sqrt(cities[k].pop / 60)) + (capCell.includes(i) ? 7 : 0));

// ================================================================ state
let S, C, owner, ctrl, value, units, at, pacts, wars, ops, hostile, friend, opinion, cellsBy, seed;
let front = [], frontOf = new Uint8Array(N), need = new Float32Array(N), changed = [], blocs = new Map();
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[rnd() * a.length | 0], idx = code => M.codes.indexOf(code);
const isH = (a, b) => hostile[a * NC + b] === 1, isF = (a, b) => friend[a * NC + b] === 1;
const THE = new Set('USA GBR NLD PHL BHS GMB MDV SLB MHL CAF DOM ARE COG'.split(' ')), nm = c => (THE.has(C[c].code) ? 'the ' : '') + C[c].name, adj = c => C[c].adj, inBloc = (b, i) => b && b.comp[i] >= 0 ? b.list[b.comp[i]] : null;
const listen = []; const emit = (type, text, x = {}) => { const e = { id: ++S.eid, t: S.t, type, text: text[0].toUpperCase() + text.slice(1), cell: -1, who: [], big: 0, ...x }; S.news.push(e); if (S.news.length > 500) S.news.splice(0, 100); for (const f of listen) f(e); return e; };

const PACTS = { NATO: 'ALB BEL BGR CAN HRV CZE DNK EST FIN FRA DEU GRC HUN ISL ITA LVA LTU LUX MNE NLD MKD NOR POL PRT ROU SVK SVN ESP SWE TUR GBR USA', EU: 'AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE', CSTO: 'RUS BLR KAZ KGZ TJK', 'Gulf Shield': 'SAU ARE QAT KWT BHR OMN', 'Sahel Alliance': 'MLI BFA NER', ANZUS: 'USA AUS NZL', 'US-Japan treaty': 'USA JPN', 'US-Korea treaty': 'USA KOR', 'US-Philippines treaty': 'USA PHL', 'Pacific Compact': 'USA PLW FSM MHL', 'Russia-North Korea pact': 'RUS PRK', 'China-North Korea treaty': 'CHN PRK', 'Saudi-Pakistani pact': 'SAU PAK', 'Turkey-Azerbaijan pact': 'TUR AZE', 'Turkish guarantee': 'TUR CYN', 'India-Bhutan treaty': 'IND BTN' };
const VIEWS = 'RUS UKR -95,RUS POL -75,RUS EST -70,RUS LVA -70,RUS LTU -70,RUS FIN -60,RUS ROU -55,RUS GBR -70,RUS USA -55,RUS DEU -55,RUS FRA -55,RUS GEO -60,RUS MDA -55,CHN TWN -85,CHN IND -55,CHN JPN -60,CHN PHL -60,CHN VNM -35,CHN USA -55,IND PAK -90,PAK AFG -65,PRK KOR -90,PRK JPN -75,PRK USA -80,IRN ISR -95,IRN USA -85,IRN SAU -50,ISR LBN -60,ISR SYR -60,ISR PSE -85,ISR YEM -70,YEM SAU -60,ARM AZE -75,GRC TUR -50,CYP TUR -75,CYP CYN -70,SRB XKX -85,SRB HRV -40,BIH SRB -35,ETH ERI -75,ETH EGY -55,ETH SOM -50,ETH SDN -40,SOM SOL -75,DZA MAR -75,MAR ESH -90,SDN SSD -50,SDN TCD -55,SDN ARE -55,COD RWA -85,BDI RWA -65,VEN GUY -75,VEN COL -40,VEN USA -50,THA KHM -75,MMR BGD -40,MLI DZA -50,MLI MRT -35,NER NGA -35,NER BEN -35,BFA CIV -45,KGZ TJK -40,AZE IRN -35,TUR ISR -55,EGY ISR -35,BOL CHL -35,PER ECU -25,ARG GBR -45,GTM BLZ -40,NIC CRI -35,HTI DOM -45,CUB USA -60,BLR POL -60,BLR LTU -60,BLR UKR -70,KWT IRQ -30,ERI DJI -40,USA ISR 80,CHN RUS 50,CHN PAK 65,RUS IRN 45,RUS SRB 40,RUS IND 30,IND ISR 40,USA TWN 55,USA SAU 40,USA UKR 35,POL UKR 45,GBR UKR 60,FRA UKR 55,DEU UKR 55,EGY SAU 40,TUR PAK 55,TUR SOM 45,GRC CYP 85,CUB VEN 40,IND ARM 30,FRA ARM 40';

function init(s = (Math.random() * 2 ** 31) | 0) {
  seed = s; S = { t: 0, day: 0, eid: 0, uid: 0, wid: 0, oid: 0, pid: 0, auto: false, tension: 0, news: [], pockets: [], battles: new Map(), nukes: [], lastWar: -99 };
  owner = startOwner.slice(); ctrl = owner.slice(); value = baseVal.slice(); units = []; at = Array.from({ length: N }, () => []); pacts = []; wars = []; ops = [];
  hostile = new Uint8Array(NC * NC); friend = new Uint8Array(NC * NC); opinion = new Float32Array(NC * NC); cellsBy = new Int32Array(NC);
  C = BASE.map((b, i) => ({ ...b, i, act0: b.act, pool: Math.round(b.res + b.par * .5 + b.pop * 12000), loss: 0, alive: true, out: false, nw: 0, nu: 0, n0: 0, mob: 0, mor: 1, q: 1, am: 1, thr: 1.4, push: 0, lost: 0, fell: -9, stance: 'auto', agg: rnd(), inf: 0, cool: 0, bloc: null, num: 0 }));
  const rus = idx('RUS'); for (const i of M.occ) ctrl[i] = rus;
  for (let i = 0; i < N; i++) cellsBy[ctrl[i]]++;
  for (const [name, m] of Object.entries(PACTS)) pacts.push({ id: ++S.pid, name, m: m.split(' ').map(idx) });
  for (let a = 0; a < NC; a++) for (let b = a + 1; b < NC; b++) opinion[a * NC + b] = opinion[b * NC + a] = (allied(a, b) ? 55 : 0) + rnd() * 36 - 18;
  for (const n of 'CHE LIE MCO AND SMR VAT ISL'.split(' ')) for (let b = 0; b < NC; b++) opinion[idx(n) * NC + b] = opinion[b * NC + idx(n)] = 35;
  for (const v of VIEWS.split(',')) { const [a, b, x] = v.split(' '); opinion[idx(a) * NC + idx(b)] = opinion[idx(b) * NC + idx(a)] = +x; }
  changed = [-1]; refresh(); return S;
}

// ================================================================ helpers
const allied = (a, b) => pacts.some(p => p.m.includes(a) && p.m.includes(b));
const alliesOf = c => [...new Set(pacts.filter(p => p.m.includes(c)).flatMap(p => p.m))].filter(x => x !== c && C[x].alive && !C[x].out);
const quality = c => (.55 + c.tech / 100 * .95) * (.8 + c.stab / 100 * .4);
const power = c => (c.act + .35 * Math.min(c.pool, 1.5e6)) * quality(c) * (1 + Math.log10(1 + c.bud) / 4) / 1e4 + c.air * .06;
const warsOf = c => wars.filter(w => w.a.includes(c) || w.b.includes(c));
const sideOf = (w, c) => w.a.includes(c) ? 0 : w.b.includes(c) ? 1 : -1;

const gs = new Float32Array(N), came = new Int32Array(N), seen = new Uint32Array(N), hk = [], hv = []; let stamp = 0;
function push(k, v) { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; }
function pop() { const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length; if (n) { let i = 0; for (; ;) { let j = 2 * i + 1; if (j >= n) break; if (j + 1 < n && hk[j + 1] < hk[j]) j++; if (hk[j] >= k) break; hk[i] = hk[j]; hv[i] = hv[j]; i = j; } hk[i] = k; hv[i] = w; } return v; }
function route(from, to, cost, cap = 12000) { // A* over cells; cost(cell) is a multiplier, 0 means impassable
  if (from === to) return []; stamp++; hk.length = hv.length = 0; seen[from] = stamp; gs[from] = 0; came[from] = -1; push(0, from); let n = 0;
  while (hk.length && n++ < cap) {
    const i = pop(); if (i === to) { const p = []; for (let j = to; j !== from; j = came[j]) p.push(j); return p.reverse(); }
    for (let a = as[i]; a < as[i + 1]; a++) { const j = al[a], m = cost(j); if (!m) continue; const g = gs[i] + ad[a] * m; if (seen[j] !== stamp || g < gs[j] - 1e-3) { seen[j] = stamp; gs[j] = g; came[j] = i; push(g + dist(j, to) * .9, j); } }
  }
  return null;
}
// sea lanes: 2x2 blocks of the ocean grid. Any two water cells inside a block touch, so no strait or canal gets lost.
const FW = M.GW, FH = M.GH, GW = FW >> 1, GH = FH + 1 >> 1, GN = GW * GH, FQ = M.G * Q, DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const lane = new Uint8Array(GN), laneX = new Float32Array(GN), laneY = new Float32Array(GN), rowKm = Float32Array.from({ length: GH }, (_, y) => 2 * FQ * kmPerQ((2 * y + 1) * FQ)), rowSin = rowKm.map((_, y) => Math.tanh(M.yt - (2 * y + 1) * FQ / PXR)), rowCos = rowSin.map(v => Math.sqrt(1 - v * v)), colCos = Float32Array.from({ length: GW }, (_, x) => Math.cos(x / GW * 2 * Math.PI));
{
  const wet = (x, y) => y >= 0 && y < FH && sea[y * FW + (x + FW) % FW] === 1, side = (d, far) => d > 0 ? [1 + far] : d < 0 ? [-far] : [0, 1], pairs = far => DIR.map(([dx, dy]) => side(dx, far).flatMap(a => side(dy, far).map(b => [a, b]))), near = pairs(0), next = pairs(1), all = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (let y = 0, k = 0; y < GH; y++) for (let x = 0; x < GW; x++, k++) { if (rowSin[y] > .961) continue; let n = 0; for (const [a, b] of all) if (wet(2 * x + a, 2 * y + b)) { n++; laneX[k] += 2 * x + a + .5; laneY[k] += 2 * y + b + .5; } if (!n) continue; laneX[k] *= FQ / n; laneY[k] *= FQ / n; for (let d = 0; d < 8; d++) { let p = false, q = false; for (const [a, b] of near[d]) p ||= wet(2 * x + a, 2 * y + b); if (p) for (const [a, b] of next[d]) q ||= wet(2 * x + a, 2 * y + b); if (q && !(DIR[d][1] < 0 && rowSin[y - 1] > .961)) lane[k] |= 1 << d; } }
  const open = new Uint8Array(GN), st = [Math.floor(M.yt * PXR / FQ / 2) * GW + (Math.round((139 / 360) * GW))]; open[st[0]] = 1; while (st.length) { const i = st.pop(), x = i % GW, y = i / GW | 0; for (let d = 0; d < 8; d++) if (lane[i] >> d & 1) { const j = (y + DIR[d][1]) * GW + (x + DIR[d][0] + GW) % GW; if (!open[j]) { open[j] = 1; st.push(j); } } } for (let i = 0; i < GN; i++) if (!open[i]) lane[i] = 0; // landlocked puddles
}
const gG = new Float32Array(GN), gC = new Int32Array(GN), gS = new Uint32Array(GN), gD = new Uint32Array(GN); let gStamp = 0;
function seaNear(c) { const gx = cx[c] / FQ / 2 | 0, gy = cy[c] / FQ / 2 | 0; for (let r = 0; r < 6; r++) { let b = -1, bd = 1e12; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(y)) === r && gy + y >= 0 && gy + y < GH) { const k = (gy + y) * GW + (gx + x + GW) % GW, d = dxw(laneX[k] - cx[c]) ** 2 + (laneY[k] - cy[c]) ** 2; if (lane[k] && d < bd) { bd = d; b = k; } } if (b >= 0) return b; } return -1; }
function seaRoute(a, b) { // A* over the sea lanes; returns map points and length in km
  const s = seaNear(a), e = seaNear(b); if (s < 0 || e < 0) return null; const ex = e % GW, ey = e / GW | 0; gStamp++; hk.length = hv.length = 0; gS[s] = gStamp; gG[s] = 0; gC[s] = -1; push(0, s);
  const h = (x, y) => Math.sqrt(Math.max(0, 2 - 2 * (rowSin[y] * rowSin[ey] + rowCos[y] * rowCos[ey] * colCos[Math.abs(x - ex)]))) * 6371 * 1.25;
  while (hk.length) {
    const i = pop(); if (gD[i] === gStamp) continue; gD[i] = gStamp; if (i === e) { const p = []; for (let j = e; j >= 0; j = gC[j]) p.push([laneX[j], laneY[j]]); p.reverse(); return { pts: [[cx[a], cy[a]], ...p.filter((_, k) => k % 2 === 0 || k === p.length - 1), [cx[b], cy[b]]], km: gG[e] + 40 }; }
    const x = i % GW, y = i / GW | 0, km = rowKm[y], m = lane[i];
    for (let d = 0; d < 8; d++) { if (!(m >> d & 1)) continue; const X = (x + DIR[d][0] + GW) % GW, Y = y + DIR[d][1], j = Y * GW + X; if (gD[j] === gStamp) continue; const g = gG[i] + km * (d & 1 ? 1.414 : 1); if (gS[j] !== gStamp || g < gG[j] - 1e-3) { gS[j] = gStamp; gG[j] = g; gC[j] = i; push(g + h(X, Y), j); } }
  }
  return null;
}

// ================================================================ territory
function setCtrl(i, c) { const was = ctrl[i]; if (was === c) return; cellsBy[was]--; cellsBy[c]++; ctrl[i] = c; changed.push(i); }
function setOwner(i, c) { if (owner[i] !== c) { owner[i] = c; changed.push(i); } }
function capture(i, c, led) { // unit of country c enters hostile cell i; led: on the player's own arrow
  const was = ctrl[i], o = owner[i]; let to = isF(c, o) && !C[o].out ? o : c;
  if (to === c && o !== c && !led) { let most = 0; for (const j of nbs[i]) { const k = ctrl[j]; if (!isF(c, k) || C[k].out || cellsBy[k] > homeCells[k] * 1.6 + 25) continue; let n = k === c ? .5 : 0; for (const q of nbs[i]) if (ctrl[q] === k) n++; if (n > most) { most = n; to = k; } } } // the ally next door runs it, so occupation zones stay whole, up to what a country its size can hold
  setCtrl(i, to);
  for (const w of wars) if (sideOf(w, c) >= 0 && sideOf(w, was) >= 0) { w.cap = S.t; w.hot++; }
  for (const u of at[i].slice()) if (isH(u.c, to)) retreat(u);
  const k = cityOf[i]; if (k < 0) return; const q = cities[k];
  if (q.cap && capCell[startOwner[i]] === i) emit(o === to ? 'free' : 'capital', o === to ? `${q.name} is liberated by ${nm(c)}.` : `${q.name}, capital of ${nm(startOwner[i])}, falls to ${nm(to)}.`, { cell: i, who: [to, was], big: 2 });
  else if (q.pop >= 250) emit(o === to ? 'free' : 'city', o === to ? `${nm(to)} retakes ${q.name}.` : `${nm(to)} captures ${q.name}.`, { cell: i, who: [to, was], big: q.pop >= 900 ? 1 : 0 });
}

// ================================================================ divisions
function spawn(c, cell, men) { const k = C[c], u = { id: ++S.uid, c, n: ++k.num, k: rnd() < .1 + k.tech / 100 * .2 ? 1 : 0, men, max: Math.max(men, 1), org: .9, ent: .1, sup: 1, cell, path: [], to: -1, tgt: -1, prog: 0, op: 0, sea: 0 }; units.push(u); at[cell].push(u); k.nu++; return u; }
function drop(u) { const a = at[u.cell], i = a.indexOf(u); if (i >= 0) a.splice(i, 1); }
function kill(u) { if (u.dead) return; u.dead = 1; drop(u); C[u.c].nu--; }
function place2(u, cell) { drop(u); u.cell = cell; at[cell].push(u); u.ent = 0; }
function mobilize(c) {
  const k = C[c]; if (k.nu || !k.alive) return; const call = Math.min(k.pool, k.res * .25, k.act * 2 + 5e4), men = k.act + call, n = cl(Math.round((men / 1000) ** .72), men > 300 ? 3 : 1, 160), per = Math.max(10, men / n); k.pool -= call; k.n0 = n; k.per = per; k.num = 0;
  const mine = []; for (let i = 0; i < N; i++) if (ctrl[i] === c) mine.push(i); if (!mine.length) return;
  const near = mine.filter(i => nbs[i].some(j => isH(c, ctrl[j]))), towns = mine.filter(i => baseVal[i] > 1).sort((a, b) => baseVal[b] - baseVal[a]).slice(0, 40), T = towns.length ? towns : mine;
  for (let j = 0; j < n; j++) { let cell = !j && ctrl[capCell[c]] === c ? capCell[c] : near.length && rnd() < .62 ? pick(near) : T[(rnd() ** 1.6 * T.length) | 0]; if (near.includes(cell) && rnd() < .5) { const back = nbs[cell].filter(q => ctrl[q] === c); if (back.length) cell = pick(back); } spawn(c, cell, per); }
}
function demobilize(c) { const k = C[c]; let men = 0; for (const u of units) if (u.c === c && !u.dead) { men += u.men; kill(u); } units = units.filter(u => !u.dead); if (men) k.act = Math.round(men); k.nu = 0; }
const passable = c => i => isF(c, ctrl[i]) ? (frontOf[i] ? 1.6 : 1) / TMOVE[terr[i]] ** .5 : 0;
function goTo(u, cell) { if (u.cell === cell) { u.path = []; u.to = cell; return true; } if (u.to === cell && u.path.length) return true; const p = route(u.cell, cell, passable(u.c)); if (!p) { u.to = -1; return false; } if (p[0] !== u.path[0]) u.prog = 0; u.path = p; u.to = cell; u.tgt = -1; return true; }
function attack(u, cell) { if (u.tgt !== cell) { u.tgt = cell; u.prog = 0; } u.path = []; u.to = -1; u.ent *= .5; }
function retreat(u) { // fall back to friendly ground, or be lost if there is none
  let b = -1, bs = -1e9; const cap = capCell[u.c]; for (const j of nbs[u.cell]) if (isF(u.c, ctrl[j])) { const s = (frontOf[j] ? 0 : 3) - at[j].length * .3 - dist(j, cap) / 900 + rnd() * .5; if (s > bs) { bs = s; b = j; } }
  u.tgt = -1; u.path = []; u.to = -1; u.prog = 0;
  if (b < 0) { C[u.c].loss += u.men; S.lastLost = u; kill(u); return false; } u.men *= .97; C[u.c].loss += u.men * .03; u.org = Math.max(.08, u.org); place2(u, b); return true;
}
const uPow = u => { const k = C[u.c]; return u.men / 11000 * k.q * k.am; };
const uAtk = (u, e) => uPow(u) * (.3 + .7 * u.org) * (.35 + .65 * u.sup) * (u.k ? (terr[e] === 0 || terr[e] === 3 ? 1.4 : 1.05) : 1) * (u.op ? (u.led ? 1.8 : 1.3) * (1 + .8 * C[u.c].push) : 1) * (strait.has(u.cell * N + e) ? .6 : 1);
const uDef = u => uPow(u) * (.4 + .6 * u.org) * (.4 + .6 * u.sup) * (1 + u.ent);
const defence = e => { let d = 0, n = 0; const a = at[e]; for (let i = 0; i < a.length; i++) d += uDef(a[i]) * (n++ < 4 ? 1 : .3); return d * TDEF[terr[e]] * 1.7; };

function move() {
  for (const u of units) {
    if (u.sea || u.tgt >= 0 || !u.path.length) continue; const e = u.path[0]; if (!isF(u.c, ctrl[e])) { u.path = []; u.to = -1; u.prog = 0; continue; }
    const rail = !frontOf[u.cell] && !frontOf[e]; let step = (rail ? 420 : 95 * (u.k ? 1.35 : 1)) * DT * (rail ? 1 : TMOVE[terr[e]]) / dist(u.cell, e) + u.prog;
    while (step >= 1 && u.path.length && isF(u.c, ctrl[u.path[0]])) { step--; const p = u.cell; place2(u, u.path.shift()); if (u.path.length) step *= dist(p, u.cell) / Math.max(8, dist(u.cell, u.path[0])); } u.prog = u.path.length ? cl(step, 0, .99) : 0;
  }
}
const march = (u, e) => (u.k ? 62 : 38) * (u.op ? 1.2 : 1) * TMOVE[terr[e]] * (.75 + C[u.c].tech / 250) * DT / Math.max(12, dist(u.cell, e)); // share of the way covered per tick
const groups = new Map();
function fight() {
  groups.clear(); for (const u of units) if (u.tgt >= 0) { const g = groups.get(u.tgt); g ? g.push(u) : groups.set(u.tgt, [u]); }
  for (const [e, g] of groups) {
    const dc = ctrl[e], att = g.filter(u => { if (isH(u.c, dc)) return true; u.tgt = -1; u.prog = 0; return false; }); if (!att.length) continue;
    const def = at[e];
    if (!def.length) { // nobody home: march in
      for (const u of att) { if (u.tgt !== e) continue; u.prog += march(u, e); if (u.prog >= 1) { if (isH(u.c, ctrl[e])) capture(e, u.c, u.led); u.tgt = -1; u.prog = 0; if (isF(u.c, ctrl[e]) && (at[e].length < 2 || u.op)) place2(u, e); } } continue;
    }
    let A = 0; const dirs = new Set(); att.sort((a, b) => uAtk(b, e) - uAtk(a, e)); att.forEach((u, i) => { A += uAtk(u, e) * (i < 5 ? 1 : .25); dirs.add(u.cell); }); A *= 1 + .12 * (dirs.size - 1);
    const luck = .8 + rnd() * .4, r = A * luck / Math.max(.02, defence(e)), hit = cl(r ** .8, .2, 4), back = cl(r ** -.8, .2, 4);
    let b = S.battles.get(e); if (!b) S.battles.set(e, b = { t0: S.t, a: att[0].c, d: def[0].c, cell: e }); b.t = S.t; b.r = r; b.dir = att[0].cell;
    for (const u of def.slice()) { const l = u.men * .0085 * DT * hit; u.men -= l; C[u.c].loss += l; u.org -= .17 * DT * hit; if (u.path.length) { u.path = []; u.to = -1; } if (u.org < .1 || u.men < u.max * .12) retreat(u); }
    for (const u of att) { const l = u.men * .0095 * DT * back; u.men -= l; C[u.c].loss += l; u.org -= .2 * DT * back; u.prog = cl(u.prog - .02 + march(u, e) * cl((r - 1) / 4.5, 0, .5), 0, 1); if (u.org < .22) { u.tgt = -1; u.prog = 0; } }
    const first = att.find(u => u.prog >= 1); if (first) { for (const u of def.slice()) retreat(u); if (isH(first.c, ctrl[e])) capture(e, first.c, first.led); first.tgt = -1; first.prog = 0; if (isF(first.c, ctrl[e])) place2(first, e); } // overrun
  }
  for (const [e, b] of S.battles) if (S.t - b.t > .9) S.battles.delete(e);
}

// ================================================================ the daily picture: supply, pockets, front lines
function flood(mem) { // connected areas held by one group of co-belligerents
  const comp = new Int32Array(N).fill(-1), list = [], st = [], has = new Uint8Array(NC); for (const c of mem) has[c] = 1;
  for (let i = 0; i < N; i++) { if (comp[i] >= 0 || !has[ctrl[i]]) continue; const q = { id: list.length, n: 0, v: 0, src: false, port: false, front: 0 }; list.push(q); comp[i] = q.id; st.push(i); while (st.length) { const j = st.pop(); q.n++; q.v += value[j]; if (coast[j]) q.port = true; for (const k of nbs[j]) if (comp[k] < 0 && has[ctrl[k]]) { comp[k] = q.id; st.push(k); } } }
  let own = 0, foe = 0; const foes = new Set(); for (const c of mem) { own += C[c].sea; for (let d = 0; d < NC; d++) if (isH(c, d) && !foes.has(d)) { foes.add(d); foe += C[d].sea; } }
  const best = list.reduce((a, b) => b.v > a.v ? b : a, list[0]); if (best) best.src = true; for (const c of mem) { const k = capCell[c]; if (comp[k] >= 0) list[comp[k]].src = true; }
  const seaOk = own > foe * .45; if (seaOk) for (const q of list) if (q.port) q.src = true; return { mem, comp, list, own, foe, seaOk };
}
function picture() {
  blocs.clear(); for (const c of C) { c.bloc = null; if (!c.nw) continue; const mem = []; for (let d = 0; d < NC; d++) if (isF(c.i, d)) mem.push(d); const key = mem.join(); let b = blocs.get(key); if (!b) blocs.set(key, b = flood(mem)); c.bloc = b; }
  front = []; frontOf.fill(0); for (let i = 0; i < N; i++) { const c = ctrl[i]; if (!C[c].nw) continue; let h = 0; for (const j of nbs[i]) if (isH(c, ctrl[j])) h++; if (h) { front.push(i); frontOf[i] = Math.min(255, h); const b = C[c].bloc; b.list[b.comp[i]].front++; } }
  // air cover and morale
  for (const c of C) { if (!c.nw) continue; let a = 0, b = 0; for (let d = 0; d < NC; d++) { const p = C[d].air * (C[d].tech / 100) ** 1.5; if (isF(c.i, d)) a += p; else if (isH(c.i, d)) b += p; } c.am = a + b ? .92 + .16 * a / (a + b) : 1; c.q = quality(c) * c.mor; }
  // supply, and who is cut off
  const old = new Map(); for (const p of S.pockets) for (const i of p.cells) old.set(i, p); const now = new Map();
  for (const u of units) {
    if (u.sea) continue; const b = C[u.c].bloc, k = b && b.comp[u.cell]; if (!b || k < 0) continue; const q = b.list[k];
    if (q.src) { u.sup = Math.min(1, u.sup + .2); if (u.tgt < 0) u.org = Math.min(1, u.org + (u.path.length ? .06 : .13) * (.7 + C[u.c].stab / 200)); if (!u.path.length && u.tgt < 0) u.ent = Math.min(.5, u.ent + .03); continue; }
    u.sup = Math.max(0, u.sup - (q.n < 12 ? .075 : .05)); if (!q.front) continue; const key = b.mem[0] + ':' + k; let p = now.get(key); if (!p) now.set(key, p = { n: 0, men: 0, cs: {}, b, k, us: [] }); p.n++; p.men += u.men; p.cs[u.c] = (p.cs[u.c] || 0) + 1; p.us.push(u);
  }
  const next = [];
  for (const p of now.values()) {
    const cells = []; let x = 0, y = 0; for (let i = 0; i < N; i++) if (p.b.comp[i] === p.k) { cells.push(i); const o = cells[0]; x += dxw(cx[i] - cx[o]); y += cy[i]; } if (cells.length > 140) continue;
    const was = cells.map(i => old.get(i)).find(q => q && !q.used), c = +Object.entries(p.cs).sort((a, b) => b[1] - a[1])[0][0]; const q = was || { id: ++S.pid, t0: S.t, told: false, n0: p.n, men0: p.men }; q.used = true;
    q.cells = cells; q.n = p.n; q.men = p.men; q.c = c; q.n0 = Math.max(q.n0, p.n); q.men0 = Math.max(q.men0, p.men); q.x = (cx[cells[0]] + x / cells.length + WQ) % WQ; q.y = y / cells.length; q.cell = cells.reduce((a, i) => value[i] > value[a] ? i : a, cells[0]); next.push(q);
    const by = nbs[cells[0]].concat(...cells.map(i => nbs[i])).map(j => ctrl[j]).find(d => isH(c, d)); q.by = by ?? q.by;
    if (!q.told && p.n >= 2 && S.t - q.t0 >= 2) { q.told = true; emit('pocket', `${p.n} ${adj(c)} divisions are encircled near ${place(q.cell)}.`, { cell: q.cell, who: [q.by ?? c, c], big: p.n >= 5 ? 2 : 1, n: p.n }); }
    for (const u of p.us) if (u.sup < .2 && rnd() < .22) { C[u.c].loss += u.men; kill(u); }
  }
  for (const q of S.pockets) if (!q.used && q.told) { const freed = q.cells.filter(i => isF(q.c, ctrl[i])).length > q.cells.length * .5 && !C[q.c].out; if (!freed) { emit('crushed', `Pocket near ${place(q.cell)} destroyed: ${q.n0} ${adj(q.c)} divisions lost.`, { cell: q.cell, who: [q.by ?? q.c, q.c], big: q.n0 >= 5 ? 2 : 1, n: q.n0 }); } else emit('relief', `${nm(q.c)} breaks the encirclement near ${place(q.cell)}.`, { cell: q.cell, who: [q.c], big: 1 }); }
  for (const q of next) q.used = false; S.pockets = next;
  // empty leftovers behind the lines change hands on their own
  const busy = new Set(units.filter(u => !u.sea).map(u => u.cell));
  for (const i of front) { const q = inBloc(C[ctrl[i]].bloc, i); if (!q || q.src && frontOf[i] < nbs[i].length || busy.has(i) || rnd() > .4) continue; const j = nbs[i].filter(j => isH(ctrl[i], ctrl[j]) && !strait.has(i * N + j)); if (j.length) capture(i, ctrl[pick(j)]); }
}

// ================================================================ army AI
function needs() { // how badly each front cell wants another division
  need.fill(0); const cover = new Float32Array(N); for (const u of units) if (!u.sea) cover[u.to >= 0 && u.path.length ? u.to : u.cell] += u.op ? .5 : 1;
  for (const f of front) { let foe = 0; for (const j of nbs[f]) if (isH(ctrl[f], ctrl[j])) for (const u of at[j]) foe += uPow(u); need[f] = .75 + .22 * Math.min(4, frontOf[f]) + Math.min(3.2, foe * .55) + (value[f] > 5 ? .9 : value[f] > 2.5 ? .4 : 0) - cover[f]; }
}
function assign(c) {
  const b = C[c].bloc; if (!b) return; const mine = units.filter(u => u.c === c && !u.op && !u.sea && u.tgt < 0); if (!mine.length) return;
  const F = front.filter(f => isF(c, ctrl[f])), byComp = new Map(); for (const f of F) { const k = b.comp[f]; (byComp.get(k) || byComp.set(k, []).get(k)).push(f); }
  const cap = capCell[c]; if (ctrl[cap] === c && !mine.some(u => (u.path.length ? u.to : u.cell) === cap)) { const u = mine.reduce((a, u) => !a || dist(u.cell, cap) < dist(a.cell, cap) ? u : a, null); if (goTo(u, cap)) u.home = 1; }
  let rest = null;
  for (const u of mine) {
    if (u.home) { if ((u.path.length ? u.to : u.cell) === cap && ctrl[cap] === c) continue; u.home = 0; }
    const cur = u.path.length ? u.to : u.cell, here = frontOf[cur] ? need[cur] + 1 : -1.2, k = b.comp[u.cell]; if (frontOf[cur] ? here > .35 && rnd() < .7 : u.org < .4) continue; const L = byComp.get(k);
    if (!L) { // no enemy on this landmass: guard cities and coasts
      if (u.path.length || rnd() < .8) continue; if (!rest) rest = new Map(); let g = rest.get(k); if (!g) { g = []; for (let i = 0; i < N; i++) if (b.comp[i] === k && ctrl[i] === c && value[i] > 1.2) g.push(i); g.sort((p, q) => value[q] * (1 + coast[q]) - value[p] * (1 + coast[p])); g = g.slice(0, 24); rest.set(k, g); } if (g.length) goTo(u, g[(rnd() ** 1.7 * g.length) | 0]); continue;
    }
    let best = -1, bs = here + .5; for (const f of L) { const s = need[f] - dist(u.cell, f) / 420; if (s > bs) { bs = s; best = f; } }
    if (best >= 0 && best !== cur && goTo(u, best)) { need[best]--; if (frontOf[cur]) need[cur]++; }
  }
}
const noise = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
function orderAttacks() {
  const cand = new Map(), left = new Map(), week = S.day / 9 | 0, goal = new Map(); for (const o of ops) if (o.kind === 'line') for (const i of o.prio) goal.set(i, o.c);
  for (const f of front) { let idle = 0; for (const u of at[f]) { if (u.sea || u.tgt >= 0) continue; idle++; if (u.op || u.path.length || u.org < .6 || u.sup < .3) continue; for (const e of nbs[f]) if (isH(u.c, ctrl[e])) (cand.get(e) || cand.set(e, []).get(e)).push(u); } left.set(f, idle); }
  const jobs = [];
  for (const [e, us] of cand) {
    const c = us[0].c, d = ctrl[e], cap = capCell[d], f = us[0].cell; let near = 0, far = 0; for (const j of nbs[e]) { if (isF(c, ctrl[j])) near++; else if (isH(c, ctrl[j])) far++; }
    const q = inBloc(C[d].bloc, e), cut = q && !q.src; const s = (dist(f, cap) - dist(e, cap)) / dist(f, e) * .8 + Math.min(1.5, value[e] * .25) + (near - far) * .22 + noise(e, week) * 1.3 + (cut ? 1.6 : 0) + (goal.get(e) === c ? 2.5 : 0) - (TDEF[terr[e]] - 1) * 1.2; jobs.push([s, e, us, cut, goal.get(e) === c]);
  }
  jobs.sort((a, b) => b[0] - a[0]); const spent = new Int32Array(NC);
  for (const [, e, us, cut, wanted] of jobs) {
    const free = us.filter(u => u.tgt < 0 && (left.get(u.cell) > 1 || !threat(u.cell, u.c, e)) && spent[u.c] < 2 + C[u.c].nu * .4); if (!free.length) continue; const D = defence(e), pickd = []; let A = 0; free.sort((a, b) => uAtk(b, e) - uAtk(a, e));
    if (!D) { if (C[free[0].c].stance === 'hold' && owner[e] === ctrl[e]) continue; pickd.push(free[0]); }
    else { for (const u of free) { if (pickd.length >= 6 || A > D * 2.1) break; if (left.get(u.cell) - pickd.filter(p => p.cell === u.cell).length < 2 && threat(u.cell, u.c, e)) continue; pickd.push(u); A += uAtk(u, e); } const k = C[free[0].c]; if (A / D < (cut || wanted ? Math.min(1, k.thr) : k.thr)) continue; }
    for (const u of pickd) { attack(u, e); left.set(u.cell, left.get(u.cell) - 1); spent[u.c]++; }
  }
}
const threat = (f, c, except) => { for (const j of nbs[f]) if (j !== except && isH(c, ctrl[j]) && at[j].length) return true; return false; };

// ================================================================ operations: arrows, lines, landings
const ADJ = 'Iron Steel Crimson Northern Silent Burning Winter Broken Golden Thunder Black Rising Granite Red Swift Hollow Bitter White Storm Copper'.split(' '), NOUN = 'Tide Hammer Dawn Lance Anvil Falcon Tempest Shield Horizon Wolf Harvest Compass Avalanche Lantern Bastion Gate River Spear Crown Sabre'.split(' ');
const opName = () => `Operation ${pick(ADJ)} ${pick(NOUN)}`;
function freeUnits(c, cell, n) { const b = C[c].bloc; return units.filter(u => u.c === c && !u.op && !u.sea && u.sup > .4 && (!b || b.comp[u.cell] === b.comp[cell])).map(u => [dist(u.cell, cell) - u.k * 260 + (1 - u.org) * 300, u]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); }
function arrow(c, path, o = {}) { // a spearhead that fights its way along a list of cells
  let k = 0; while (k < path.length && isF(c, ctrl[path[k]])) k++; if (k >= path.length) return null; const base = k ? path[k - 1] : nbs[path[0]].find(j => isF(c, ctrl[j])) ?? -1; if (base < 0) return null; path = path.slice(k);
  const us = freeUnits(c, base, o.n || cl(Math.round(C[c].nu * (o.user ? .24 : .16)), o.user ? 3 : 1, o.user ? 24 : 12)); if (!us.length) return null;
  const op = { id: ++S.oid, kind: 'arrow', c, path, base, k: 0, last: S.t, t0: S.t, name: o.name || opName(), user: !!o.user, group: o.group || 0 }; for (const u of us) { u.op = op.id; u.led = op.user; u.tgt = -1; } ops.push(op); if (op.user) emit('op', `${op.name}: ${nm(c)} drives on ${place(path[path.length - 1])}.`, { cell: base, who: [c, ctrl[path[path.length - 1]]], big: 1 }); return op;
}
function line(c, cells, user = true) { // hold these cells; ground beyond the front becomes a priority objective
  const own = cells.filter(i => isF(c, ctrl[i])), far = cells.filter(i => isH(c, ctrl[i])), prio = new Set(far); for (const i of far.slice(0, 60)) { const f = front.filter(j => isF(c, ctrl[j])).reduce((a, j) => a < 0 || dist(j, i) < dist(a, i) ? j : a, -1); if (f >= 0) for (const p of route(f, i, j => isH(c, ctrl[j]) || isF(c, ctrl[j]) ? 1 : 0, 2500) || []) if (isH(c, ctrl[p])) prio.add(p); }
  if (!own.length && !prio.size) return null; for (const o of ops.filter(o => o.kind === 'line' && o.c === c && o.cells.some(i => cells.includes(i)))) endOp(o);
  const op = { id: ++S.oid, kind: 'line', c, cells: own, all: cells, prio, t0: S.t, last: S.t, user, name: 'Defence line' }; if (own.length) freeUnits(c, own[own.length >> 1], Math.min(own.length * 2, Math.ceil(C[c].nu * .45))).forEach((u, i) => { u.op = op.id; u.hold = own[i % own.length]; }); ops.push(op); return op;
}
const seaCap = c => cl(Math.round(C[c].sea / 11), C[c].sea > 0 ? 2 : 0, 42), atSea = c => units.reduce((s, u) => s + (u.sea && u.c === c ? 1 : 0), 0);
function naval(c, target, o = {}) { // gather at a port, sail, land. o.base: a cell on the landmass the troops come from
  if (!coast[target]) { const t = nbs[target].find(j => coast[j] && ctrl[j] === ctrl[target]); if (t === undefined) return null; target = t; }
  const b = C[c].bloc, cap = Math.max(o.user ? 3 : 0, seaCap(c) - atSea(c)); if (cap < 1) return null;
  const n = Math.min(cap, o.n || cl(Math.round(C[c].nu * .14), 2, 12)), spare = new Map(); if (!b) return null; for (const u of units) if (u.c === c && !u.op && !u.sea && u.sup > .4) spare.set(b.comp[u.cell], (spare.get(b.comp[u.cell]) || 0) + 1); const enough = Math.min(n, Math.max(0, ...spare.values()));
  const ports = []; for (let i = 0; i < N; i++) if (coast[i] && ctrl[i] === c && (!frontOf[i] || !at[i].length) && (b.comp[i] === b.comp[o.base] || o.base === undefined && spare.get(b.comp[i]) >= enough)) ports.push(i); if (!ports.length) return null;
  ports.sort((p, q) => dist(p, target) - value[p] * 25 - dist(q, target) + value[q] * 25); let r = null, port = -1; for (const p of ports.slice(0, 2)) { r = seaRoute(p, target); if (r) { port = p; break; } } if (!r) return null;
  const us = freeUnits(c, port, n); if (!us.length) return null;
  const op = { id: ++S.oid, kind: 'naval', c, port, target, pts: r.pts, km: r.km, prog: 0, stage: 'gather', t0: S.t, last: S.t, user: !!o.user, name: o.name || opName() }; for (const u of us) { u.op = op.id; u.tgt = -1; } ops.push(op); return op;
}
function endOp(op) { for (const u of units) if (u.op === op.id) { u.op = 0; u.hold = undefined; if (u.sea) kill(u); } op.dead = true; }
function runOps() {
  for (const op of ops) {
    const us = units.filter(u => u.op === op.id && !u.dead); if (!C[op.c].nw || !us.length && !(op.kind === 'line' && op.prio.size)) { endOp(op); continue; }
    if (op.kind === 'arrow') {
      while (op.k < op.path.length && isF(op.c, ctrl[op.path[op.k]])) { op.k++; op.last = S.t; }
      if (op.k >= op.path.length || S.t - op.last > (op.user ? 26 : 12)) { if (op.k >= op.path.length && !op.done) { op.done = S.t; continue; } if (!op.done || S.t - op.done > 4) endOp(op); continue; }
      const e = op.path[op.k]; if (!isH(op.c, ctrl[e])) { endOp(op); continue; } const near = nbs[e].filter(j => isF(op.c, ctrl[j])).sort((a, b) => at[a].length - at[b].length), back = op.k ? op.path[op.k - 1] : op.base;
      if (!near.length) { op.path = op.path.slice(op.k); op.k = 0; const f = front.filter(j => isF(op.c, ctrl[j])).reduce((a, j) => a < 0 || dist(j, e) < dist(a, e) ? j : a, -1), r = f >= 0 && route(f, e, j => isH(op.c, ctrl[j]) ? 1 : 0, 1500); if (r) { op.path = r.concat(op.path.slice(1)); op.base = f; } else endOp(op); continue; }
      us.forEach((u, i) => { if (u.tgt >= 0) return; if (nbs[u.cell].includes(e)) { if (u.org > .42) attack(u, e); } else goTo(u, near.includes(back) && i % 3 ? back : near[i % near.length]); });
    } else if (op.kind === 'line') {
      for (const u of us) { if (u.hold === undefined || !isF(op.c, ctrl[u.hold])) { u.op = 0; u.hold = undefined; } else if (u.cell !== u.hold && u.tgt < 0) goTo(u, u.hold); }
      for (const i of op.prio) if (!isH(op.c, ctrl[i])) op.prio.delete(i);
    } else if (op.stage === 'gather') {
      if (!isF(op.c, ctrl[op.port])) { endOp(op); continue; } let here = 0; for (const u of us) if (u.cell === op.port) here++; else goTo(u, op.port);
      if (here >= us.length * .7 && here || S.t - op.t0 > 9) { if (!here) { endOp(op); continue; } for (const u of us) if (u.cell === op.port) { u.sea = op.id; u.path = []; u.to = -1; drop(u); } else u.op = 0; op.stage = 'sail'; op.last = S.t; const foe = !isF(op.c, ctrl[op.target]); if (foe && op.quiet) { endOp(op); continue; } if (foe) emit('fleet', `${nm(op.c)} launches a naval invasion towards ${place(op.target)}.`, { cell: op.target, who: [op.c, ctrl[op.target]], big: loud(op.c) }); }
    } else if (op.stage === 'land') {
      const foe = isH(op.c, ctrl[op.target]); if (foe && us.some(u => u.org > .3)) { for (const u of us) if (u.sea && isH(op.c, ctrl[op.target])) landing(op, u); if (isF(op.c, ctrl[op.target]) || ctrl[op.target] === op.c) ashore(op); } else if (foe) { for (const u of us) { C[op.c].loss += u.men; kill(u); } emit('repelled', `The ${adj(op.c)} landing at ${place(op.target)} is thrown back.`, { cell: op.target, who: [ctrl[op.target], op.c], big: 1 }); endOp(op); } else ashore(op);
    }
  }
  ops = ops.filter(o => !o.dead); if (units.some(u => u.dead)) units = units.filter(u => !u.dead);
}
function ashore(op) { const t = op.target; for (const u of units) if (u.op === op.id) { u.sea = 0; u.cell = t; at[t].push(u); u.op = 0; u.org = Math.max(u.org, .55); } op.dead = true; if (!op.quiet) emit('landing', `${adj(op.c)} troops are ashore at ${place(t)}.`, { cell: t, who: [op.c], big: loud(op.c) }); }
const loud = c => { const n = S.t - (C[c].said ?? -99) > 15 ? 1 : 0; if (n) C[c].said = S.t; return n; }; // only a country's first landing in a while makes headlines
function landing(op, u) { const e = op.target, def = at[e]; if (!def.length) { capture(e, u.c); return; } let A = 0; for (const x of units) if (x.op === op.id && x.sea) A += uAtk(x, e) * .72; const r = A / Math.max(.05, defence(e)); u.org -= .16 * cl(1 / r, .3, 3); u.men *= .985; for (const d of def.slice()) { d.org -= .1 * cl(r, .3, 3); d.men *= .992; if (d.org < .1) retreat(d); } }
function sail() {
  for (const op of ops) if (op.kind === 'naval' && op.stage === 'sail') {
    op.prog += 760 * DT / op.km; if (op.prog >= 1) { op.prog = 1; op.stage = 'land'; continue; } const b = C[op.c].bloc; if (!b) continue; const risk = cl((b.foe - b.own * .6) / (b.foe + b.own + 1), 0, .5) * .22 * DT;
    for (const u of units) if (u.op === op.id && rnd() < risk) { C[u.c].loss += u.men; u.dead = 1; C[u.c].nu--; }
  }
}
function planOffensive(c) { // look for a pincer around enemy troops, otherwise a single thrust at a city
  const k = C[c], b = k.bloc; if (!b || k.stance === 'hold' || k.nu < 2) return;
  const hf = new Map(); for (const f of front) if (isF(c, ctrl[f]) && (ctrl[f] === c || at[f].some(u => u.c === c))) for (const e of nbs[f]) if (isH(c, ctrl[e]) && !strait.has(f * N + e)) hf.set(e, f); if (!hf.size) return; const H = [...hf.keys()];
  const score = e => at[e].length + nbs[e].reduce((s, j) => s + (isH(c, ctrl[j]) ? at[j].length * .6 + value[j] * .25 : 0), 0) + value[e] * .5 + rnd() * 3 - dist(e, capCell[ctrl[e]]) / 500; const e0 = H.map(e => [score(e), e]).sort((x, y) => y[0] - x[0])[0][1];
  const land = b.comp[hf.get(e0)]; let here = 0; for (const u of units) if (u.c === c && !u.sea && b.comp[u.cell] === land) here++; if (here < 2 || ops.filter(o => o.c === c && o.kind === 'arrow' && b.comp[o.base] === land).length > here / 22) return; // only troops on this landmass count
  if (land !== b.comp[capCell[c]] && k.stance !== 'attack') { let us = 0, them = 0; for (const u of units) if (!u.sea && dist(u.cell, e0) < 900) { if (isH(c, u.c)) them += uPow(u); else if (isF(c, u.c)) us += uPow(u); } if (us < them * 1.1) return; } // a beachhead builds up before it breaks out
  const hop = new Map([[e0, 0]]), depth = new Map(H.map(e => [e, 1])); let q = H.slice(); for (let d = 2; d < 8 && q.length; d++) { const nq = []; for (const i of q) for (const j of nbs[i]) if (!depth.has(j) && isH(c, ctrl[j])) { depth.set(j, d); nq.push(j); } q = nq; } q = [e0]; for (let d = 1; d < 10 && q.length; d++) { const nq = []; for (const i of q) for (const j of nbs[i]) if (!hop.has(j) && isH(c, ctrl[j])) { hop.set(j, d); nq.push(j); } q = nq; }
  const reg = [...hop.keys()], deep = reg.filter(i => depth.get(i) >= 3 && hop.get(i) <= 6), sp = nbs[e0].reduce((s, j) => s + Math.hypot(dxw(cx[j] - cx[e0]), cy[j] - cy[e0]), 0) / nbs[e0].length;
  const cost = j => isH(c, ctrl[j]) ? (1 + at[j].length * .5) * TDEF[terr[j]] * (Math.hypot(dxw(cx[j] - cx[e0]), cy[j] - cy[e0]) < sp * 1.9 ? 6 : 1) : 0; const arm = cl(Math.round(here * .11), 1, 10);
  if (deep.length > 4 && here >= 8) {
    let vx = 0, vy = 0; for (const i of deep) { vx += dxw(cx[i] - cx[e0]); vy += cy[i] - cy[e0]; } const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l; const goal = 4.2 * sp, mid = deep.map(i => [Math.hypot(dxw(cx[i] - cx[e0]) - vx * goal, cy[i] - cy[e0] - vy * goal), i]).sort((a, b) => a[0] - b[0])[0][1];
    const side = s => H.filter(e => hop.has(e)).map(e => { const t = (dxw(cx[e] - cx[e0]) * -vy + (cy[e] - cy[e0]) * vx) * s / sp; return [t < 2 || t > 6.5 ? 99 : defence(e) + Math.abs(t - 3.6) * .5 + (TDEF[terr[e]] - 1) * 3, e]; }).filter(x => x[0] < 99).sort((a, b) => a[0] - b[0])[0]; const L = side(-1), R = side(1);
    if (L && R) { const pl = route(L[1], mid, cost, 2500), pr = route(R[1], mid, cost, 2500); if (pl && pr && pl.length > 1 && pr.length > 1 && pl.length < 13 && pr.length < 13) { const name = opName(), g = ++S.oid, A = arrow(c, [L[1], ...pl], { n: arm, name, group: g }), B = arrow(c, [R[1], ...pr], { n: arm, name, group: g }); if (A && B) { emit('op', `${name}: ${nm(c)} sends two armoured pincers towards ${place(mid)}.`, { cell: e0, who: [c, ctrl[e0]], big: k.nu > 25 ? 1 : 0 }); return; } if (A || B) return; } }
  }
  const tgt = reg.filter(i => value[i] > 1.6 && hop.get(i) <= 7).map(i => [value[i] / (1 + hop.get(i) * .35) + rnd(), i]).sort((a, b) => b[0] - a[0])[0]; const e = tgt ? tgt[1] : reg[reg.length - 1]; if (e === undefined || depth.get(e) === undefined && !tgt) return;
  const s = H.map(h => [dist(h, e) + defence(h) * 60, h]).sort((a, b) => a[0] - b[0])[0][1], p = s === e ? [] : route(s, e, j => isH(c, ctrl[j]) ? (1 + at[j].length * .4) * TDEF[terr[j]] : 0, 2500); if (!p) return; const op = arrow(c, [s, ...p], { n: Math.ceil(arm * 1.4) }); if (op && p.length > 1) emit('op', `${op.name}: ${nm(c)} drives on ${place(e)}.`, { cell: s, who: [c, ctrl[e]], big: 0 });
}
function planSea(c) { // troops to spare on a quiet shore: ship them to an ally's front, or invade
  const k = C[c], b = k.bloc; if (!b || !k.sea || k.stance === 'hold' || atSea(c) >= seaCap(c) || ops.filter(o => o.c === c && o.kind === 'naval').length > 3) return;
  const spare = new Map(); for (const u of units) if (u.c === c && !u.op && !u.sea) { const q = b.comp[u.cell]; spare.set(q, (spare.get(q) || 0) + 1); } let home = -1, most = Math.min(2.5, k.nu * .4); for (const [q, n] of spare) { const v = q < 0 ? 0 : n - b.list[q].front * 1.3; if (v > most) { most = v; home = q; } } if (home < 0) return;
  const base = units.find(u => u.c === c && !u.sea && b.comp[u.cell] === home).cell, far = front.filter(f => isF(c, ctrl[f]) && b.comp[f] !== home);
  if (far.length && rnd() < .8) { // keep shipping until the force over there can win
    const want = far.filter(f => need[f] > .4); let us = 0, them = 0; for (const u of units) if (!u.sea) { if (isH(c, u.c)) them += uPow(u); else if (isF(c, u.c) && b.comp[u.cell] !== home) us += uPow(u); }
    if (want.length || us < them * 1.8) { const f = pick(want.length ? want : far), q = b.comp[f]; let best = -1, bd = 1e9; for (let i = 0; i < N; i++) if (coast[i] && b.comp[i] === q) { const d = dist(i, f) + (frontOf[i] ? 400 : 0); if (d < bd) { bd = d; best = i; } } if (best >= 0) { const op = naval(c, best, { base }); if (op) { op.quiet = true; return; } } }
  }
  if (b.own < b.foe * .7 || k.ratio < .6) return; const range = k.sea > 250 || !front.some(f => isF(c, ctrl[f])) ? 2e4 : k.sea > 60 ? 5200 : 1900, touched = new Set(); for (const f of front) if (b.comp[f] === home) for (const j of nbs[f]) if (isH(c, ctrl[j]) && !strait.has(f * N + j)) touched.add(ctrl[j]);
  let best = -1, bs = -1e9; for (let i = 0; i < N; i++) { if (!coast[i] || !isH(c, ctrl[i]) || touched.has(ctrl[i]) && rnd() < .97) continue; const d = dist(i, base); if (d > range) continue; const s = value[i] * .4 - (i === capCell[ctrl[i]] ? 4.5 : 0) - (Math.abs(lat[i]) > 1.13 ? 2.5 : 0) - at[i].length * 1.4 - nbs[i].reduce((q, j) => q + at[j].length, 0) * .4 - d / 1500 - dist(i, capCell[ctrl[i]]) / 700 + rnd() * 1.5; if (s > bs) { bs = s; best = i; } }
  if (best >= 0) naval(c, best, { n: cl(Math.round(k.nu * .2), 2, 14), base });
}

// ================================================================ wars, alliances and peace
function refresh() {
  hostile.fill(0); friend.fill(0); for (let i = 0; i < NC; i++) { friend[i * NC + i] = 1; C[i].nw = 0; }
  for (const w of wars) { for (const a of w.a) { C[a].nw++; for (const b of w.b) hostile[a * NC + b] = hostile[b * NC + a] = 1; for (const b of w.a) friend[a * NC + b] = 1; } for (const b of w.b) { C[b].nw++; for (const a of w.b) friend[a * NC + b] = 1; } }
  for (let i = 0; i < NC * NC; i++) if (hostile[i]) friend[i] = 0; for (const c of C) { if (c.nw) mobilize(c.i); else if (c.nu) demobilize(c.i); }
  for (const u of units) if (!u.sea && !isF(u.c, ctrl[u.cell])) { const h = ctrl[capCell[u.c]] === u.c ? capCell[u.c] : ctrl.indexOf(u.c); if (h < 0) { kill(u); continue; } place2(u, h); u.path = []; u.to = u.tgt = -1; } units = units.filter(u => !u.dead); // treaties changed: go home
  if (wars.length) { picture(); needs(); } else if (front.length || ops.length || S.pockets.length) { front = []; frontOf.fill(0); ops = []; S.pockets = []; S.battles.clear(); } S.dirty = true;
}
function join(w, c, side) { const m = side ? w.b : w.a, o = side ? w.a : w.b; if (m.includes(c) || o.includes(c) || !C[c].alive || C[c].out || o.some(x => isF(c, x) && x !== c)) return false; for (const p of pacts.filter(p => p.m.includes(c) && p.m.some(x => o.includes(x)))) leavePact(p.id, c, true); m.push(c); return true; }
function declareWar(a, b, { allies = false, why = '' } = {}) {
  if (a === b || isH(a, b) || !C[a].alive || !C[b].alive || C[a].out || C[b].out) return null;
  for (const p of pacts.filter(p => p.m.includes(a) && p.m.includes(b))) leavePact(p.id, a, true); for (const w of wars.filter(w => sideOf(w, a) >= 0 && sideOf(w, a) === sideOf(w, b))) quit(w, a);
  const w = { id: ++S.wid, a: [a], b: [b], lead: [a, b], t0: S.t, cap: S.t, hot: 5, name: `${C[a].name}–${C[b].name} War`, loss0: [0, 0] }; wars.push(w); S.lastWar = S.t; C[a].inf += 14; opinion[a * NC + b] = opinion[b * NC + a] = -100; emit('war', `${nm(a)} declares war on ${nm(b)}${why ? ': ' + why : ''}.`, { cell: capCell[b], who: [a, b], big: 2, war: w.id });
  if (allies) { const A = alliesOf(a), B = alliesOf(b), go = (list, other, s) => { const j = list.filter(x => x !== a && x !== b && !allied(x, other) && (allies === true || rnd() < (s ? .92 : opinion[x * NC + b] < -20 ? .5 : .12)) && join(w, x, s)); if (j.length) emit('join', `${j.length > 3 ? `${j.slice(0, 2).map(nm).join(', ')} and ${j.length - 2} more allies` : j.map(nm).join(', ').replace(/, ([^,]*)$/, ' and $1')} join${j.length === 1 ? 's' : ''} the war on the side of ${nm(s ? b : a)}.`, { cell: capCell[j[0]], who: [s ? b : a, ...j], big: 1 }); }; go(B, a, 1); go(A, b, 0); }
  refresh(); return w;
}
function quit(w, c) { // one country leaves; occupied land stays with whoever holds it until a treaty says otherwise
  w.a = w.a.filter(x => x !== c); w.b = w.b.filter(x => x !== c); if (!w.a.length || !w.b.length) wars = wars.filter(x => x !== w); for (const o of ops) if (o.c === c) endOp(o); ops = ops.filter(o => !o.dead);
}
function settle(A, B, mode) { // A and B are lists of countries on opposing sides
  const a = new Set(A), b = new Set(B); for (let i = 0; i < N; i++) { const o = owner[i], c = ctrl[i]; if (o === c || !(a.has(o) && b.has(c) || b.has(o) && a.has(c))) continue; if (mode === 'white') setCtrl(i, o); else setOwner(i, c); } tidy();
}
function tidy() { for (const c of C) { if (!c.alive) continue; if (owner.indexOf(c.i) < 0) { c.alive = false; c.out = true; for (const w of warsOf(c.i)) quit(w, c.i); for (const p of pacts) p.m = p.m.filter(x => x !== c.i); if (S.t - c.fell > 1) emit('gone', `${nm(c.i)} is wiped off the map.`, { cell: capCell[c.i], who: [ctrl[capCell[c.i]], c.i], big: 2 }); } } pacts = pacts.filter(p => p.m.length > 1); }
const theWar = w => (/^World/.test(w.name) ? '' : 'the ') + w.name, TheWar = w => theWar(w).replace(/^t/, 'T');
function endWar(w, mode = 'keep', text) { const A = w.a, B = w.b; wars = wars.filter(x => x !== w); for (const o of ops) if (A.concat(B).includes(o.c) && !warsOf(o.c).length) endOp(o); ops = ops.filter(o => !o.dead); settle(A, B, mode); emit('peace', text || (mode === 'white' ? `${TheWar(w)} ends. Pre-war borders are restored.` : `${TheWar(w)} ends. Both sides keep what they hold.`), { cell: capCell[w.lead[1]], who: [...w.lead], big: 2 }); refresh(); }
function peace(a, b, mode) { let n = 0; for (const w of wars.slice()) { const s = sideOf(w, a), t = sideOf(w, b); if (s < 0 || t < 0 || s === t) continue; n++; if (w.lead.includes(a) && w.lead.includes(b) || w.a.length + w.b.length === 2) endWar(w, mode); else { settle([a], s ? w.a : w.b, mode); quit(w, a); emit('peace', `${nm(a)} signs a separate peace and leaves ${theWar(w)}.`, { cell: capCell[a], who: [a], big: 1 }); refresh(); } } return n; }
function capitulate(c, by) {
  const k = C[c]; if (k.out) return; k.out = true; k.fell = S.t; const W = warsOf(c), foes = [...new Set(W.flatMap(w => sideOf(w, c) ? w.a : w.b))].filter(x => C[x].alive && !C[x].out); if (by === undefined || !foes.includes(by)) { const hold = ctrl[capCell[c]], leads = W.filter(w => w.lead.includes(c)).map(w => w.lead[1 - sideOf(w, c)]).filter(x => foes.includes(x)); by = leads.length && !leads.includes(hold) ? leads[0] : foes.includes(hold) ? hold : foes.sort((a, b) => cellsBy[b] - cellsBy[a])[0]; } if (by === undefined) { k.out = false; return; }
  emit('capit', `${nm(c)} capitulates to ${nm(by)}${W.length ? ` after ${Math.max(1, Math.round(S.t - Math.min(...W.map(w => w.t0))))} days of war` : ''}.`, { cell: capCell[c], who: [by, c], big: 3 });
  for (const u of units) if (u.c === c) kill(u); units = units.filter(u => !u.dead); k.act = Math.round(k.act0 * .08);
  const q = [], mine = new Set(); for (let i = 0; i < N; i++) if (ctrl[i] === c) mine.add(i); for (const i of mine) for (const j of nbs[i]) if (foes.includes(ctrl[j])) { q.push([i, ctrl[j]]); break; } // land goes to whichever victor is closest
  for (let h = 0; h < q.length; h++) { const [i, to] = q[h]; if (!mine.delete(i)) continue; setCtrl(i, foes.includes(owner[i]) ? owner[i] : to); for (const j of nbs[i]) if (mine.has(j)) q.push([j, to]); } for (const i of mine) setCtrl(i, foes.includes(owner[i]) ? owner[i] : by);
  for (const w of W) { const s = sideOf(w, c), m = s ? w.b : w.a, o = s ? w.a : w.b, might = L => L.reduce((n, x) => n + (C[x].out ? 0 : power(C[x])), 0); if (m.every(x => C[x].out) || C[w.lead[s]].out && might(m) < might(o) * .3) { wars = wars.filter(x => x !== w); const all = new Set(m); for (let i = 0; i < N; i++) if (all.has(owner[i]) && o.includes(ctrl[i]) || all.has(ctrl[i]) && o.includes(owner[i])) setOwner(i, ctrl[i]); for (const x of o) { C[x].inf += 6; C[x].cool = S.t + 25; } emit('victory', `${nm(w.lead[1 - s] !== undefined && !C[w.lead[1 - s]].out ? w.lead[1 - s] : by)} wins ${theWar(w)}.`, { cell: capCell[c], who: [by, c], big: 3 }); } }
  for (const o of ops) if (o.c === c) endOp(o); ops = ops.filter(o => !o.dead); tidy(); refresh();
}
function annex(a, b) { if (a === b || !C[a].alive) return; for (let i = 0; i < N; i++) { if (ctrl[i] === b || owner[i] === b) { setCtrl(i, a); setOwner(i, a); } } C[a].pool += C[b].pool * .2; for (const u of units) if (u.c === b) kill(u); units = units.filter(u => !u.dead); C[b].nu = 0; emit('annex', `${nm(a)} annexes ${nm(b)}.`, { cell: capCell[b], who: [a, b], big: 3 }); for (const w of warsOf(b)) quit(w, b); C[b].out = true; tidy(); refresh(); }
function give(c, cells) { for (const i of cells) { for (const u of at[i].slice()) if (u.c !== c && !isF(u.c, c)) retreat(u); setCtrl(i, c); setOwner(i, c); } if (cells.length) { if (!C[c].alive) revive(c); units = units.filter(u => !u.dead); tidy(); refresh(); } }
function revive(c) { const k = C[c]; k.alive = true; k.out = false; k.act = Math.max(k.act, Math.round(k.act0 * .4)); }
function restore(c) { const mine = []; for (let i = 0; i < N; i++) if (startOwner[i] === c) mine.push(i); revive(c); for (const i of mine) { for (const u of at[i].slice()) if (u.c !== c && !isF(u.c, c)) { retreat(u); } setOwner(i, c); setCtrl(i, c); } units = units.filter(u => !u.dead); emit('restore', `${nm(c)} is restored to its original borders.`, { cell: capCell[c], who: [c], big: 2 }); tidy(); refresh(); }
function ally(a, b, name) { if (a === b || allied(a, b) || !C[a].alive || !C[b].alive) return null; for (const w of wars.slice()) { const s = sideOf(w, a), t = sideOf(w, b); if (s >= 0 && t >= 0 && s !== t) peace(a, b, 'keep'); } let p = pacts.find(p => p.made && (p.m.includes(a) || p.m.includes(b))); if (p) { const x = p.m.includes(a) ? b : a; p.m.push(x); emit('ally', `${nm(x)} joins the ${p.name}.`, { cell: capCell[x], who: [x, ...p.m.filter(y => y !== x).slice(0, 4)], big: 1 }); } else { p = { id: ++S.pid, name: name || `${C[a].name}–${C[b].name} Pact`, m: [a, b], made: true }; pacts.push(p); emit('ally', `${nm(a)} and ${nm(b)} form an alliance.`, { cell: capCell[a], who: [a, b], big: 1 }); } opinion[a * NC + b] = opinion[b * NC + a] = 60; for (const w of wars) { const s = sideOf(w, a), t = sideOf(w, b); if (s >= 0 && t < 0 && S.auto && rnd() < .5) join(w, b, s); } refresh(); return p; }
function leavePact(id, c, quiet) { const p = pacts.find(p => p.id === id); if (!p) return; p.m = p.m.filter(x => x !== c); if (!quiet) emit('break', `${nm(c)} leaves ${/^(NATO|CSTO|ANZUS)$/.test(p.name) ? '' : 'the '}${p.name}.`, { cell: capCell[c], who: [c], big: 1 }); if (p.m.length < 2) pacts = pacts.filter(x => x !== p); S.dirty = true; }
function nuke(c, cell) {
  const k = C[c]; if (k.nukes < 1) return false; k.nukes--; const d = ctrl[cell]; let dead = 0; for (let i = 0; i < N; i++) if (Math.abs(cy[i] - cy[cell]) < 900 && dist(i, cell) < 130) { const f = i === cell ? .15 : .5; value[i] *= f; for (const u of at[i].slice()) { const l = u.men * (1 - f); u.men -= l; C[u.c].loss += l; dead += l; u.org *= .3; if (u.men < u.max * .2) kill(u); } } units = units.filter(u => !u.dead);
  const q = cityOf[cell] >= 0 ? cities[cityOf[cell]] : null; dead += q ? q.pop * 220 : C[d].pop * 25e4 / cellsBy[d]; C[d].stab = cl(C[d].stab - 14, 0, 100); C[d].pop = Math.max(.001, C[d].pop - dead / 1e6); k.inf += 60; S.nukes.push({ cell, t: S.t }); emit('nuke', `${nm(c)} launches a nuclear strike on ${place(cell)}. About ${(Math.max(1, Math.round(dead / 1000)) * 1000).toLocaleString('en-US')} people are killed.`, { cell, who: [c, d], big: 3 });
  if (S.auto && C[d].nukes > 0 && d !== c && rnd() < .8) S.reply = { t: S.t + 1, a: d, b: c }; return true;
}

function homeFront() {
  const own = new Float32Array(NC), held = new Float32Array(NC); for (let i = 0; i < N; i++) { own[owner[i]] += value[i]; if (isF(owner[i], ctrl[i])) held[owner[i]] += value[i]; }
  const sum = new Float64Array(NC); for (const u of units) sum[u.c] += u.men;
  for (const c of C) {
    if (!c.nw) { if (c.alive) { const d = Math.min(c.pool, Math.round((c.act0 - c.act) * .004)); c.act += d; c.pool -= d; c.mor = Math.min(1, c.mor + .004); c.lost = 0; } continue; }
    c.act = Math.round(sum[c.i]); c.lost = own[c.i] ? 1 - held[c.i] / own[c.i] : 1; const gone = !isF(c.i, ctrl[capCell[c.i]]); let lim = .58 + .34 * c.stab / 100 - (gone ? .12 : 0) - (sum[c.i] < c.act0 * .1 ? .25 : 0); c.sur = cl(c.lost / lim, 0, 1); c.mor = cl(1 - .3 * cl(c.loss / (c.act0 * 2 + 1), 0, 1) - .22 * c.sur, .55, 1);
    if (c.lost > 0 && c.lost >= lim) { capitulate(c.i); continue; }
    c.mob += c.act0 * .003 * cl(.45 + Math.log10(1 + c.ind) / 3.4, .45, 1.6) + Math.min(c.res, c.act0 * 5) * .005; const per = c.per || 5000; if (c.mob > per && c.pool > per && c.nu < Math.min(240, c.n0 * 1.6 + 3)) { let b = -1; for (let i = 0, s = 0; i < 40; i++) { const j = i ? rnd() * N | 0 : capCell[c.i]; if (ctrl[j] === c.i && !frontOf[j] && value[j] > s && inBloc(c.bloc, j)?.src) { s = value[j]; b = j; } } if (b >= 0) { const u = spawn(c.i, b, per); u.org = .5; c.pool -= per; } c.mob -= per; }
  }
  for (const u of units) if (u.men < u.max && u.sup > .6 && u.tgt < 0 && !u.sea) { const k = C[u.c], a = Math.min(u.max - u.men, u.max * .018, k.pool); u.men += a; k.pool -= a; }
}

// ================================================================ AI auto-war: threats, factions, declarations
const landNear = new Map(); let nearDay = -99;
function neighbours() { if (S.day - nearDay < 6 && S.day >= nearDay) return; nearDay = S.day; landNear.clear(); for (let i = 0; i < N; i++) for (const j of nbs[i]) { const a = ctrl[i], b = ctrl[j]; if (a !== b) (landNear.get(a) || landNear.set(a, new Set()).get(a)).add(b); } }
function diplomacy() {
  if (S.reply && S.t >= S.reply.t) { const r = S.reply; S.reply = null; if (C[r.a].nukes > 0 && C[r.b].alive) nuke(r.a, capCell[r.b]); } S.tension = Math.min(1, S.tension + .0035); neighbours(); const live = C.filter(c => c.alive && !c.out), max = 3 + Math.floor(S.tension * 7);
  for (const c of live) c.inf *= .995;
  for (let n = 0; n < Math.max(3, live.length / 9); n++) {
    const c = pick(live), a = c.i, P = power(c), nears = new Set(landNear.get(a) || []); if (c.sea > 40) for (let t = 0; t < 4; t++) { const o = pick(live); if (o.i !== a && coast[capCell[o.i]] | rnd() < .3 && dist(capCell[a], capCell[o.i]) < Math.min(9000, 800 + c.sea * 5)) nears.add(o.i); }
    let danger = null, dv = 0; for (const b of nears) { const o = C[b]; if (!o.alive || o.out || allied(a, b)) continue; const v = power(o) / P * (60 - opinion[a * NC + b]) / 100 * (1 + o.inf / 60); if (v > dv) { dv = v; danger = o; } }
    if (danger && dv > 1.1 && rnd() < .16) { const cand = live.filter(o => o.i !== a && o !== danger && !allied(a, o.i) && !isH(a, o.i) && opinion[a * NC + o.i] > 4 && opinion[o.i * NC + danger.i] < 25 && !allied(o.i, danger.i) && (nears.has(o.i) || (landNear.get(danger.i) || new Set()).has(o.i)) && dist(capCell[a], capCell[o.i]) < 6000); if (cand.length) { const o = cand.sort((x, y) => power(y) - power(x))[rnd() * Math.min(3, cand.length) | 0], big = pacts.find(p => p.made && p.m.includes(o.i)); if (!big || big.m.length < 7) ally(a, o.i, `${place(capCell[a])} Pact`); continue; } }
    if (S.tension > .35 && rnd() < .012 * S.tension) { const mine = pacts.filter(p => p.m.includes(a)); if (mine.length && !c.nw) { leavePact(pick(mine).id, a); continue; } }
    if (c.nw || S.t < c.cool || wars.length >= max || S.t - S.lastWar < 2.5) continue; let best = null, bs = .85 - S.tension * .55;
    for (const b of nears) { const o = C[b]; if (!o.alive || o.out || o.pop < .1 || allied(a, b)) continue; let D = power(o); for (const x of alliesOf(b)) if (!allied(x, a)) D += power(C[x]) * .7; const land = (landNear.get(a) || new Set()).has(b); let r = P / (D + .5) * (o.nukes > 5 ? .3 + S.tension * .3 : 1) * (land ? 1 : c.sea > o.sea * 1.5 ? .7 : .25) * (o.nw ? 1.35 : 1); if (r < .75) continue; const s = Math.min(1, Math.log(r) * .42) - (land ? 0 : .3 + dist(capCell[a], capCell[b]) / 9000) - (o.pop < .7 ? .5 : 0) + (-opinion[a * NC + b]) / 120 + c.agg * .5 - .35 + rnd() * .3 - (c.stab < 30 ? .1 : 0); if (s > bs) { bs = s; best = o; } }
    if (best) { const p = [...Array(12)].map(() => rnd() * N | 0).find(i => ctrl[i] === best.i), why = opinion[a * NC + best.i] < -50 ? pick(['old rivals go to war', 'years of tension boil over', 'talks have collapsed']) : pick([`it claims ${provName(p ?? capCell[best.i])}`, 'a border dispute escalates', `it wants control of ${place(capCell[best.i])}`, 'it calls it a pre-emptive strike']); declareWar(a, best.i, { allies: 'some', why }); }
  }
  for (const w of wars.slice()) { if (!wars.includes(w)) continue; const idle = S.t - w.cap, age = S.t - w.t0; if (age > 60 && idle > 45 && rnd() < .06) { endWar(w, 'keep', `Exhausted, both sides end ${theWar(w)}.`); continue; } for (const s of [0, 1]) if (C[w.lead[s]].out && rnd() < .08) { const m = (s ? w.b : w.a).filter(x => !C[x].out); if (m.length) peace(pick(m), w.lead[1 - s], 'keep'); } }
  for (const c of C) if (c.nw && c.nukes > 0 && c.sur > .62 && rnd() < .035) { const foe = C.filter(o => isH(c.i, o.i) && o.alive).sort((x, y) => power(y) - power(x))[0]; if (foe) nuke(c.i, rnd() < .5 ? capCell[foe.i] : pick(cities.filter(q => ctrl[q.cell] === foe.i).slice(0, 6))?.cell ?? capCell[foe.i]); }
}

// ================================================================ clock
const SHIFT = [ // a day's staff work, spread over its four ticks so no frame gets heavy
  () => { S.day++; for (const w of wars) w.hot *= .93; if (wars.length) { picture(); runOps(); } },
  () => {
    if (!wars.length) return; needs(); const R = new Map();
    for (const c of C) { if (!c.nw) continue; let r = R.get(c.bloc); if (r === undefined) { let a = 0, b = 0; for (const u of units) { const p = uPow(u); if (isF(c.i, u.c)) a += p; else if (isH(c.i, u.c)) b += p; } R.set(c.bloc, r = b ? a / b : 9); } c.ratio = r;
      const still = Math.min(...warsOf(c.i).map(w => cl(1 - w.hot / 5, 0, 1))); c.push += (still - c.push) * .06; // a frozen front builds up to a big offensive
      c.thr = c.stance === 'attack' ? .92 : c.stance === 'hold' ? 3 : cl(1.5 - .42 * (r - 1), 1.02, 2) - .35 * c.push; if ((S.day + c.i) % 2 === 0 || S.day < 4) assign(c.i); }
  },
  () => { if (!wars.length) return; orderAttacks(); for (const c of C) if (c.nw) { if ((S.day + c.i * 3) % 7 === 0 && (c.stance === 'attack' || c.ratio > .85 || rnd() < .25)) planOffensive(c.i); if ((S.day + c.i) % 6 === 0) planSea(c.i); } },
  () => { homeFront(); if (S.auto) diplomacy(); }
];
function tick() { if (wars.length) { move(); fight(); sail(); if (units.some(u => u.dead)) units = units.filter(u => !u.dead); } S.t += DT; SHIFT[Math.round(S.t / DT) % 4](); }

const EDIT = { act: 1, pool: 1, gdp: 1, ind: 1, bud: 1, tech: 100, stab: 100, nukes: 1, air: 1, ships: 1 };
function setStat(c, key, v) { const k = C[c]; if (!(key in EDIT) || !(v >= 0)) return; if (EDIT[key] === 100) v = cl(v, 0, 100); if (key === 'ships') k.sea = k.ships ? k.sea * v / k.ships : v * 5; if (key === 'act') { k.act0 = v; if (k.nu) { const now = units.filter(u => u.c === c), have = now.reduce((s, u) => s + u.men, 0) || 1, n = cl(Math.round(k.nu * v / have), 1, 240); for (const u of now) { u.men *= v / have; u.max = Math.max(u.men, 1); } k.n0 = n; k.per = Math.max(10, v / n); let base = now.filter(u => !u.sea); while (now.length < n && base.length) { const u = pick(base); u.men /= 2; u.max = Math.max(u.max / 2, 1); const x = spawn(c, u.cell, u.men); x.org = u.org; now.push(x); base.push(x); } } } k[key] = v; S.dirty = true; }

// ================================================================ save and load
function save() { return JSON.stringify({ v: 1, seed, S: { ...S, battles: [], news: S.news.slice(-120), reply: null }, C: C.map(({ bloc, ...c }) => c), owner: [...owner], ctrl: [...ctrl], value: [...value].map(v => +v.toFixed(2)), units, pacts, wars, ops: ops.map(o => o.prio ? { ...o, prio: [...o.prio] } : o), opinion: [...opinion].map(Math.round) }); }
function load(txt) { const d = typeof txt === 'string' ? JSON.parse(txt) : txt; if (d.v !== 1 || d.ctrl.length !== N || d.C.length !== NC) throw Error('This save is from a different version.'); init(1); seed = d.seed; S = { ...d.S, battles: new Map() }; C = d.C.map(c => ({ ...c, bloc: null })); owner = Int16Array.from(d.owner); ctrl = Int16Array.from(d.ctrl); value = Float32Array.from(d.value); units = d.units; at = Array.from({ length: N }, () => []); for (const u of units) if (!u.sea) at[u.cell].push(u); pacts = d.pacts; wars = d.wars; ops = d.ops.map(o => o.prio ? { ...o, prio: new Set(o.prio) } : o); opinion = Float32Array.from(d.opinion); cellsBy.fill(0); for (let i = 0; i < N; i++) cellsBy[ctrl[i]]++; changed = [-1]; refresh(); }

globalThis.Sim = {
  N, NC, Q, WQ, HQ, cx, cy, terr, coast, area, arc, nbs, cities, cityOf, capCell, cellProv, startOwner, value: () => value, place, provName, dist, dxw, kmPerQ, DT,
  init, tick, declareWar, peace, endWar, annex, give, restore, ally, leavePact, allied, alliesOf, arrow, line, naval, nuke, endOp: id => { const o = ops.find(o => o.id === id); if (o) { endOp(o); ops = ops.filter(o => !o.dead); } }, setStat, setStance: (c, s) => { C[c].stance = s; }, save, load, route, warsOf, sideOf, power, idx, isH, isF, nameOf: nm, join: (w, c, s, quiet) => { const ok = join(w, c, s); if (ok) { if (!quiet) emit('join', `${nm(c)} joins ${theWar(w)}.`, { cell: capCell[c], who: [c], big: 1 }); refresh(); } return ok; },
  on: f => listen.push(f), takeChanged: () => { const c = changed; changed = []; return c; },
  get S() { return S; }, get C() { return C; }, get owner() { return owner; }, get ctrl() { return ctrl; }, get units() { return units; }, get at() { return at; }, get pacts() { return pacts; }, get wars() { return wars; }, get ops() { return ops; }, get front() { return front; }, get cellsBy() { return cellsBy; }, get opinion() { return opinion; }
};
})();
