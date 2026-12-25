// Turns Natural Earth provinces into the game's battle-cell mesh (map-data.js).
// usage: node tools/build-map.mjs <natural-earth-geojson-dir> <out.js> [debug.ppm]
import fs from 'fs';
import { CUTS, CUT_NAMES } from './cuts.mjs';
const [, , SRC, OUT, DBG] = process.argv;
const T0 = Date.now(), log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a);
const read = n => JSON.parse(fs.readFileSync(`${SRC}/${n}.geojson`, 'utf8')).features;

const W = 12288, LON0 = -169, LAT1 = 83.7, LAT0 = -56.3, Q = 5, DENSITY = 0.24;
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
const PXR = W / (2 * Math.PI), YT = merc(LAT1), H = Math.ceil((YT - merc(LAT0)) * PXR);
const X = lon => (lon - LON0) / 360 * W, Y = lat => (YT - merc(Math.max(-85, Math.min(85, lat)))) * PXR;
const kmPx = new Float64Array(H + 1); for (let y = 0; y <= H; y++) kmPx[y] = 40075 / W / Math.cosh(YT - (y + .5) / PXR);

// ---------- territories that belong to a parent country, and uninhabited specks we skip
const PARENT = { ESB: 'GBR', WSB: 'GBR', MAF: 'FRA', BLM: 'FRA', SPM: 'FRA', NCL: 'FRA', PYF: 'FRA', WLF: 'FRA', SXM: 'NLD', CUW: 'NLD', ABW: 'NLD', HKG: 'CHN', MAC: 'CHN', USG: 'CUB', KAS: 'IND', KAB: 'KAZ', GIB: 'GBR', TCA: 'GBR', MSR: 'GBR', AIA: 'GBR', VGB: 'GBR', CYM: 'GBR', BMU: 'GBR', SHN: 'GBR', JEY: 'GBR', GGY: 'GBR', IMN: 'GBR', SGS: 'GBR', FLK: 'GBR', GRL: 'DNK', FRO: 'DNK', VIR: 'USA', PRI: 'USA', ASM: 'USA', GUM: 'USA', MNP: 'USA', IOA: 'AUS', NFK: 'AUS', COK: 'NZL', NIU: 'NZL', ALD: 'FIN', PSX: 'PSE', SDS: 'SSD', SAH: 'ESH', KOS: 'XKX' };
const SKIP = new Set(['ATA', 'PGA', 'HMD', 'ATF', 'CLP', 'CSI', 'UMI', 'PCN', 'IOT', 'ATC']);

const grid = new Uint16Array(W * H); // province id, 0 = water
function rasterize(geom, put) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const rings of polys) for (const off of [0, W]) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const R = rings.map(r => r.map(([lo, la]) => { const x = X(lo) + off, y = Y(la); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); return [x, y]; }));
    if (x1 < 0 || x0 > W || y1 < 0 || y0 > H) continue;
    const ya = Math.max(0, Math.ceil(y0 - .5)), yb = Math.min(H - 1, Math.floor(y1 - .5));
    if (yb < ya) continue;
    const rows = Array.from({ length: yb - ya + 1 }, () => []);
    for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      let [ax, ay] = r[j], [bx, by] = r[i]; if (ay === by) continue;
      if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay];
      const s = Math.max(ya, Math.ceil(ay - .5)), e = Math.min(yb, Math.ceil(by - .5) - 1);
      for (let y = s; y <= e; y++) rows[y - ya].push(ax + (y + .5 - ay) / (by - ay) * (bx - ax));
    }
    rows.forEach((xs, k) => {
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const a = Math.max(0, Math.ceil(xs[i] - .5)), b = Math.min(W - 1, Math.ceil(xs[i + 1] - .5) - 1), o = (k + ya) * W;
        for (let x = a; x <= b; x++) put(o + x);
      }
    });
  }
}

const NAMEFIX = { 'Macedonia': 'North Macedonia' };
const feats = read('ne_10m_admin_1_states_provinces').filter(f => f.geometry && !SKIP.has(f.properties.adm0_a3)), said = new Map(); for (const { properties: p } of feats) { const k = p.adm0_a3 + p.name_en; said.set(k, (said.get(k) || 0) + 1); }
const prov = [null]; // {name,c}
for (const f of feats) {
  const p = f.properties; let c = PARENT[p.adm0_a3] || p.adm0_a3;
  const crimea = p.iso_3166_2 === 'UA-43' || p.iso_3166_2 === 'UA-40'; if (crimea) c = 'UKR';
  const id = prov.length; prov.push({ name: said.get(p.adm0_a3 + p.name_en) > 1 && p.name || (p.name_en || p.name || p.admin).replace(/-$/, ''), c, crimea, cut: '' });
  rasterize(f.geometry, i => { grid[i] = id; });
}
log('provinces rasterized', prov.length - 1, W + 'x' + H);
{ // cut provinces along old borders; slivers under 150 km2 or 4% go back to the rest of their province
  const piece = new Map(), from = prov.map((_, i) => i);
  for (const [cut, [scope, ...rings]] of Object.entries(CUTS)) {
    const [c, only] = scope.split(':'), names = only && new Set(only.split('|')); if (names) for (const n of names) if (!prov.some(p => p && p.c === c && p.name === n)) throw Error(cut + ': no province called ' + n);
    rasterize({ type: 'MultiPolygon', coordinates: rings.map(r => [r.split(',').map(p => p.trim().split(' ').map(Number))]) }, i => { const p = grid[i], o = prov[p]; if (!p || o.c !== c || names && !names.has(o.name) || o.cut.endsWith(cut + ' ')) return; const k = p + cut; let q = piece.get(k); if (!q) { piece.set(k, q = prov.length); prov.push({ ...o, name: CUT_NAMES[cut] || o.name, cut: o.cut + cut + ' ' }); from.push(from[p]); } grid[i] = q; });
  }
  const area = new Float64Array(prov.length), whole = new Float64Array(prov.length), main = from.slice(); for (let i = 0; i < grid.length; i++) if (grid[i]) area[grid[i]] += kmPx[(i / W) | 0] ** 2; area.forEach((a, p) => { whole[from[p]] += a; }); area.forEach((a, p) => { if (a > area[main[from[p]]]) main[from[p]] = p; });
  const to = Uint16Array.from(prov, (_, p) => p && area[p] < Math.max(150, whole[from[p]] * .04) && !CUT_NAMES[prov[p].cut.trim()] ? main[from[p]] : p); for (let i = 0; i < grid.length; i++) grid[i] = to[grid[i]]; log('cut along old borders:', piece.size, 'pieces');
}
for (const f of read('ne_50m_lakes')) if (f.properties.featurecla !== 'Alkaline Lake' || f.properties.scalerank < 3) rasterize(f.geometry, i => { grid[i] = 0; });

// ---------- make sure tiny states exist and are clickable
const CITY = { Pizen: 'Plzeň', Komatini: 'Komotini', 'Tirgu Mures': 'Târgu Mureș', Antwerpen: 'Antwerp', Kelang: 'Klang', Yingkow: 'Yingkou', Mudangiang: 'Mudanjiang', Shenyeng: 'Shenyang', 'Nur-Sultan': 'Astana', 'Washington,  D.C.': 'Washington', København: 'Copenhagen', Göteborg: 'Gothenburg', Nürnberg: 'Nuremberg', Zürich: 'Zurich', Ōsaka: 'Osaka', Kōbe: 'Kobe', Kitakyūshū: 'Kitakyushu', Hachiōji: 'Hachioji', Ōtsu: 'Otsu', Ōita: 'Oita', İzmir: 'Izmir', İzmit: 'Izmit', Xian: "Xi'an", Makkah: 'Mecca', Haora: 'Howrah', Banghazi: 'Benghazi', Irbil: 'Erbil', Bogota: 'Bogotá', Ṭarābulus: 'Tripoli', Damanhûr: 'Damanhur', Ismaïlia: 'Ismailia', Wanzhou: 'Wanxian' }; // misspelt or out of date in the source, or better known in English
const places = read('ne_10m_populated_places_simple').map(f => f.properties); for (const p of places) { p.name = CITY[p.name] || p.name.replace(/[\s\u200e]+/g, ' ').trim(); if (p.name === 'Juba') p.adm0cap = 1; }
places.push({ name: "Yan'an", longitude: 109.49, latitude: 36.6, pop_max: 150000, adm0_a3: 'CHN', featurecla: 'Populated place' }); // missing there, and the Chinese communists' capital
const codes = [...new Set(prov.slice(1).map(p => p.c))].sort();
const count = () => { const n = new Float64Array(prov.length); for (let i = 0; i < grid.length; i++) if (grid[i]) n[grid[i]]++; return n; };
let cnt = count();
for (const c of codes) {
  const ids = prov.flatMap((p, i) => p && p.c === c ? [i] : []); const tot = ids.reduce((s, i) => s + cnt[i], 0);
  if (tot >= 130) continue;
  const cap = places.filter(q => (PARENT[q.adm0_a3] || q.adm0_a3) === c).sort((a, b) => b.adm0cap - a.adm0cap || b.pop_max - a.pop_max)[0];
  const f = feats.find(f => (PARENT[f.properties.adm0_a3] || f.properties.adm0_a3) === c).properties;
  const x = X(cap ? cap.longitude : f.longitude), y = Y(cap ? cap.latitude : f.latitude), r = 6.2, id = ids.sort((a, b) => cnt[b] - cnt[a])[0];
  for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (Math.hypot(i + .5 - x, j + .5 - y) < r) grid[j * W + ((i + W) % W)] = id;
}
cnt = count();

// ---------- merge very small admin units (UK boroughs, Slovenian municipalities...) into neighbours
const km2 = new Float64Array(prov.length), sx = new Float64Array(prov.length), sy = new Float64Array(prov.length);
const adj = new Map();
for (let y = 0; y < H; y++) {
  const a2 = kmPx[y] ** 2;
  for (let x = 0, i = y * W; x < W; x++, i++) {
    const p = grid[i]; if (!p) continue; km2[p] += a2; sx[p] += x; sy[p] += y;
    for (const q of [x + 1 < W ? grid[i + 1] : 0, y + 1 < H ? grid[i + W] : 0]) if (q && q !== p && prov[q].c === prov[p].c) { const k = p < q ? p * 65536 + q : q * 65536 + p; adj.set(k, (adj.get(k) || 0) + 1); }
  }
}
const cArea = {}, target = {}; for (let p = 1; p < prov.length; p++) cArea[prov[p].c] = (cArea[prov[p].c] || 0) + km2[p];
for (const c of codes) target[c] = cArea[c] / Math.max(1, Math.round(DENSITY * Math.sqrt(cArea[c]) * (c === 'DNK' ? .35 : 1)));
const nb = prov.map(() => new Map()); for (const [k, v] of adj) { const a = Math.floor(k / 65536), b = k % 65536; nb[a].set(b, v); nb[b].set(a, v); }
const into = prov.map((_, i) => i), alive = prov.map((p, i) => !!p && cnt[i] > 0), biggest = km2.slice();
for (const c of codes) {
  const ids = prov.flatMap((p, i) => p && p.c === c && alive[i] ? [i] : []);
  for (; ;) {
    const live = ids.filter(i => alive[i]); if (live.length < 2) break;
    const s = live.reduce((a, b) => km2[a] < km2[b] ? a : b); if (km2[s] > target[c] * .45) break;
    let best = 0, bv = -1; for (const [q, v] of nb[s]) if (alive[q] && v > bv && !prov[q].crimea === !prov[s].crimea && prov[q].cut === prov[s].cut) { bv = v; best = q; }
    if (!best) { let bd = 1e18; const ax = sx[s] / cnt[s], ay = sy[s] / cnt[s]; for (const q of live) if (q !== s && prov[q].cut === prov[s].cut) { const d = (sx[q] / cnt[q] - ax) ** 2 + (sy[q] / cnt[q] - ay) ** 2; if (d < bd) { bd = d; best = q; } } if (!best || Math.sqrt(bd) * kmPx[Math.round(ay)] > 250) { km2[s] = target[c]; continue; } }
    if (biggest[s] > biggest[best]) { prov[best].name = prov[s].name; biggest[best] = biggest[s]; }
    alive[s] = false; into[s] = best; km2[best] += km2[s]; cnt[best] += cnt[s]; sx[best] += sx[s]; sy[best] += sy[s];
    for (const [q, v] of nb[s]) if (q !== best) { nb[best].set(q, (nb[best].get(q) || 0) + v); nb[q].set(best, (nb[q].get(best) || 0) + v); nb[q].delete(s); } nb[best].delete(s);
  }
}
const root = i => { while (into[i] !== i) i = into[i]; return i; }; const rootOf = prov.map((_, i) => root(i));
for (let i = 0; i < grid.length; i++) if (grid[i]) grid[i] = rootOf[grid[i]];
log('provinces after merging', alive.filter(Boolean).length);

// ---------- split provinces into cells: k-means seeds, then a noise-warped nearest-seed fill
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const samp = prov.map(() => []), seen = new Uint32Array(prov.length);
for (let i = 0; i < grid.length; i++) { const p = grid[i]; if (!p) continue; const step = Math.max(1, Math.floor(cnt[p] / 5000)); if (seen[p]++ % step === 0) samp[p].push(i % W, (i / W) | 0); }
// denser cells where people live, so fronts move in finer steps there
const popP = new Float64Array(prov.length), wgt = new Float64Array(prov.length), wSum = {};
for (const p of places) { const x = Math.floor(X(p.longitude < LON0 ? p.longitude + 360 : p.longitude)), y = Math.floor(Y(p.latitude)); if (y > 0 && y < H) popP[grid[y * W + (x + W) % W]] += p.pop_max; }
for (const c of codes) { const ids = prov.flatMap((p, i) => p && p.c === c && alive[i] ? [i] : []), dc = ids.reduce((s, i) => s + popP[i], 1) / cArea[c]; wSum[c] = 0; for (const i of ids) { const far = Math.abs(sy[i] / cnt[i] / H - .62) > .42; wgt[i] = Math.max(.42, Math.min(2.4, (popP[i] / km2[i] / dc + .01) ** .35)) / (far ? 2.6 : 1); wSum[c] += wgt[i] * km2[i]; } }
const cells = [null], centers = prov.map(() => null);
for (let p = 1; p < prov.length; p++) {
  if (!alive[p]) continue; const s = samp[p], n = s.length / 2, c = prov[p].c;
  const k = Math.min(n, Math.max(1, Math.round(cArea[c] / target[c] * wgt[p] * km2[p] / wSum[c]))), C = [];
  for (let j = 0; j < k; j++) { let b = 0, bd = -1; for (let t = 0; t < 12; t++) { const q = (rnd() * n) | 0; let d = 1e18; for (const c of C) d = Math.min(d, (c[0] - s[2 * q]) ** 2 + (c[1] - s[2 * q + 1]) ** 2); if (d > bd) { bd = d; b = q; } } C.push([s[2 * b], s[2 * b + 1]]); }
  for (let it = 0; it < 14 && k > 1; it++) {
    const a = C.map(() => [0, 0, 0]);
    for (let q = 0; q < n; q++) { let b = 0, bd = 1e18; for (let j = 0; j < k; j++) { const d = (C[j][0] - s[2 * q]) ** 2 + (C[j][1] - s[2 * q + 1]) ** 2; if (d < bd) { bd = d; b = j; } } a[b][0] += s[2 * q]; a[b][1] += s[2 * q + 1]; a[b][2]++; }
    a.forEach((v, j) => { if (v[2]) C[j] = [v[0] / v[2], v[1] / v[2]]; });
  }
  centers[p] = { id: cells.length, C, size: Math.sqrt(cnt[p] / k) }; for (const _ of C) cells.push({ p });
}
log('cells seeded', cells.length - 1);
const NT = new Float32Array(65536).map(() => rnd() * 2 - 1);
const noise = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), h = (a, b) => NT[((a + s * 57) & 255) * 256 + ((b + s * 131) & 255)]; const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const cell = new Uint16Array(W * H);
for (let i = 0; i < grid.length; i++) {
  const p = grid[i]; if (!p) continue; const { id, C, size } = centers[p];
  if (C.length === 1) { cell[i] = id; continue; }
  const x = i % W, y = (i / W) | 0, f = 1 / (size * .8), g = 1 / (size * .27), a = size * .26, b = size * .11;
  const wx = x + noise(x * f, y * f, 1) * a + noise(x * g, y * g, 2) * b, wy = y + noise(x * f, y * f, 3) * a + noise(x * g, y * g, 4) * b;
  let m = 0, md = 1e18; for (let j = 0; j < C.length; j++) { const d = (C[j][0] - wx) ** 2 + (C[j][1] - wy) ** 2; if (d < md) { md = d; m = j; } } cell[i] = id + m;
}
log('cells filled');

// ---------- clean up: split-off fragments join a neighbour, specks vanish
const stack = new Int32Array(1 << 25);
function flood(mark, start, lab, visit) { let sp = 0, n = 0; stack[sp++] = start; mark[start] = 1; while (sp) { const i = stack[--sp]; n++; visit && visit(i); const x = i % W; if (x > 0 && !mark[i - 1] && cell[i - 1] === lab) { mark[i - 1] = 1; stack[sp++] = i - 1; } if (x < W - 1 && !mark[i + 1] && cell[i + 1] === lab) { mark[i + 1] = 1; stack[sp++] = i + 1; } if (i >= W && !mark[i - W] && cell[i - W] === lab) { mark[i - W] = 1; stack[sp++] = i - W; } if (i < W * (H - 1) && !mark[i + W] && cell[i + W] === lab) { mark[i + W] = 1; stack[sp++] = i + W; } } return n; }
for (let pass = 0; pass < 2; pass++) {
  const mark = new Uint8Array(W * H), comps = [], main = new Float64Array(cells.length);
  for (let i = 0; i < cell.length; i++) if (cell[i] && !mark[i]) { const n = flood(mark, i, cell[i]); comps.push([i, cell[i], n]); if (n > main[cell[i]]) main[cell[i]] = n; }
  mark.fill(0); let moved = 0, sunk = 0; const kept = new Set();
  for (const [i, lab, n] of comps) {
    if (cell[i] !== lab) continue; if (n === main[lab] && !kept.has(lab) && n >= 14) { kept.add(lab); continue; }
    const px = [], c = prov[cells[lab].p].c, by = new Map(); flood(mark, i, lab, q => px.push(q));
    for (const q of px) for (const r of [q - 1, q + 1, q - W, q + W]) { const l = cell[r]; if (l && l !== lab && prov[cells[l].p].c === c) by.set(l, (by.get(l) || 0) + (cells[l].p === cells[lab].p ? 1000 : prov[cells[l].p].cut === prov[cells[lab].p].cut ? 30 : 1)); }
    if (by.size) { const to = [...by].sort((a, b) => b[1] - a[1])[0][0]; for (const q of px) cell[q] = to; moved++; }
    else if (n < 9 && cArea[c] > 4000) { for (const q of px) cell[q] = 0; sunk++; }
  }
  log('components', comps.length, 'joined', moved, 'specks removed', sunk);
}
// no checkerboard corners: they would make polygon outlines ambiguous
for (let pass = 0, n = 1; n && pass < 6; pass++) { n = 0; for (let y = 1; y < H; y++) for (let x = 1, i = y * W + 1; x < W; x++, i++) { const a = cell[i - W - 1], b = cell[i - W], c = cell[i - 1], d = cell[i]; if (a === d && b !== a && c !== a || b === c && a !== b && d !== b) { cell[i] = a === d ? b || c : b; if (a === d && !cell[i]) cell[i] = 0; n++; } } }

// ---------- renumber, per-cell attributes
const cc = new Float64Array(cells.length), cxs = new Float64Array(cells.length), cys = new Float64Array(cells.length), ck = new Float64Array(cells.length);
for (let i = 0; i < cell.length; i++) { const k = cell[i]; if (k) { const y = (i / W) | 0; cc[k]++; cxs[k] += i % W; cys[k] += y; ck[k] += kmPx[y] ** 2; } }
const order = []; for (let k = 1; k < cells.length; k++) if (cc[k]) order.push(k);
order.sort((a, b) => { const A = prov[cells[a].p], B = prov[cells[b].p]; return A.c < B.c ? -1 : A.c > B.c ? 1 : cells[a].p - cells[b].p || a - b; });
const re = new Uint16Array(cells.length); order.forEach((k, i) => re[k] = i + 1);
for (let i = 0; i < cell.length; i++) if (cell[i]) cell[i] = re[cell[i]];
const N = order.length, provIds = [...new Set(order.map(k => cells[k].p))], pIdx = new Map(provIds.map((p, i) => [p, i]));
const at = order.map(k => [cxs[k] / cc[k], cys[k] / cc[k]]), best = new Float64Array(N).fill(1e18), pt = at.map(a => a.slice());
for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) { const k = cell[i] - 1; if (k < 0) continue; const edge = (cell[i - 1] !== k + 1) + (cell[i + 1] !== k + 1) + (cell[i - W] !== k + 1) + (cell[i + W] !== k + 1); const d = (x - at[k][0]) ** 2 + (y - at[k][1]) ** 2 + edge * 9; if (d < best[k]) { best[k] = d; pt[k] = [x + .5, y + .5]; } }
log('final cells', N, 'provinces', provIds.length);

// ---------- which water is ocean, plus a coarse sea-lane grid
const ocean = new Uint8Array(W * H); { let sp = 0; const st = new Int32Array(W * H >> 1), push = i => { if (!cell[i] && !ocean[i]) { ocean[i] = 1; st[sp++] = i; } }; for (const [lo, la] of [[-30, 0], [34, 43], [36.8, 46], [28.2, 40.7]]) push(Math.floor(Y(la)) * W + Math.floor(X(lo))); while (sp) { const i = st[--sp], x = i % W; push(x ? i - 1 : i + W - 1); push(x < W - 1 ? i + 1 : i - W + 1); if (i >= W) push(i - W); if (i < W * (H - 1)) push(i + W); } }
const G = 16, GW = W / G, GH = Math.ceil(H / G), sea = new Uint8Array(GW * GH);
for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) { let n = 0; for (let y = gy * G; y < Math.min(H, gy * G + G); y += 2) for (let x = gx * G; x < gx * G + G; x += 2) n += ocean[y * W + x]; sea[gy * GW + gx] = n > 22 ? 1 : 0; }
for (const line of [[[-6.5, 35.95], [-4.5, 35.95]], [[26, 40], [27.3, 40.6], [29, 40.9], [29.2, 41.5]], [[32.4, 31.6], [32.5, 29.8], [33.2, 28.4]], [[-80, 9.7], [-79.4, 8.6]], [[42.6, 13.6], [43.4, 12.4]], [[55.6, 26], [56.6, 26.6], [57, 25.4]], [[10.6, 57.8], [10.9, 55.4], [11.2, 54.5], [12.4, 54.6]], [[36.4, 45.6], [36.6, 44.8]], [[103.2, 1.3], [104.4, 1.3]], [[21, 59.6], [23, 59.5]]]) for (let s = 0; s + 1 < line.length; s++) for (let t = 0; t <= 60; t++) { const lo = line[s][0] + (line[s + 1][0] - line[s][0]) * t / 60, la = line[s][1] + (line[s + 1][1] - line[s][1]) * t / 60; sea[Math.floor(Y(la) / G) * GW + Math.floor(X(lo) / G)] = 1; }
const coast = new Uint8Array(N); for (let i = W; i < W * (H - 1); i++) if (cell[i] && (ocean[i - 1] || ocean[i + 1] || ocean[i - W] || ocean[i + W])) coast[cell[i] - 1] = 1;

// ---------- straits: short sea hops between nearby shores
const straits = new Map(); {
  const dist = new Uint8Array(W * H), own = new Uint16Array(W * H); let q = [];
  for (let i = W; i < W * (H - 1); i++) if (!cell[i]) { const l = cell[i - 1] || cell[i + 1] || cell[i - W] || cell[i + W]; if (l) { dist[i] = 1; own[i] = l; q.push(i); } }
  for (let d = 1; d < 22 && q.length; d++) { const nq = []; for (const i of q) { const km = kmPx[(i / W) | 0]; for (const j of [i - 1, i + 1, i - W, i + W]) { if (j < 0 || j >= W * H || cell[j]) continue; if (!own[j]) { if (d * km < 30) { own[j] = own[i]; dist[j] = d + 1; nq.push(j); } } else if (own[j] !== own[i]) { const a = Math.min(own[i], own[j]), b = Math.max(own[i], own[j]), k = a * 65536 + b, D = Math.round((dist[i] + dist[j]) * km * .85); if (D < (straits.get(k) ?? 1e9)) straits.set(k, D); } } } q = nq; }
}

// ---------- trace the shared borders between cells as arcs
const OUTSIDE = 65535, L = (x, y) => y < 0 || y >= H ? 0 : x < 0 || x >= W ? OUTSIDE : cell[y * W + x];
const diff = (a, b) => a !== b && (a && a !== OUTSIDE || b && b !== OUTSIDE);
const VW = W + 1, done = new Uint8Array(VW * (H + 1)); // bit0: edge right, bit1: edge down
const deg = (x, y) => { const a = L(x - 1, y - 1), b = L(x, y - 1), c = L(x - 1, y), d = L(x, y); return diff(b, d) + diff(c, d) + diff(a, c) + diff(a, b); };
const arcs = [], DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const has = (x, y, k) => k === 0 ? x < W && diff(L(x, y - 1), L(x, y)) : k === 1 ? y < H && diff(L(x - 1, y), L(x, y)) : k === 2 ? x > 0 && diff(L(x - 1, y - 1), L(x - 1, y)) : y > 0 && diff(L(x - 1, y - 1), L(x, y - 1));
const flag = (x, y, k, set) => { const i = (k === 3 ? y - 1 : y) * VW + (k === 2 ? x - 1 : x), b = k & 1 ? 2 : 1; if (set) done[i] |= b; return done[i] & b; };
function trace(x, y, k) {
  const pts = [x, y], lr = k === 0 ? [L(x, y - 1), L(x, y)] : k === 1 ? [L(x, y), L(x - 1, y)] : k === 2 ? [L(x - 1, y), L(x - 1, y - 1)] : [L(x - 1, y - 1), L(x, y - 1)];
  const X0 = x, Y0 = y;
  for (; ;) { flag(x, y, k, 1); x += DX[k]; y += DY[k]; pts.push(x, y); if (deg(x, y) !== 2 || x === X0 && y === Y0) break; let n = -1; for (let j = 0; j < 4; j++) if (j !== (k + 2) % 4 && has(x, y, j)) { n = j; break; } if (n < 0 || flag(x, y, n)) break; k = n; }
  arcs.push({ l: lr[0], r: lr[1], pts, loop: x === X0 && y === Y0 });
}
for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) if (deg(x, y) > 2) for (let k = 0; k < 4; k++) if (has(x, y, k) && !flag(x, y, k)) trace(x, y, k);
for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) for (let k = 0; k < 2; k++) if (has(x, y, k) && !flag(x, y, k)) trace(x, y, k);
log('arcs', arcs.length);

function dp(P, tol) { const n = P.length / 2, keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]]; while (st.length) { const [a, b] = st.pop(); let m = -1, md = tol; const ax = P[2 * a], ay = P[2 * a + 1], bx = P[2 * b], by = P[2 * b + 1], dx = bx - ax, dy = by - ay, ll = dx * dx + dy * dy; for (let i = a + 1; i < b; i++) { let t = ll ? ((P[2 * i] - ax) * dx + (P[2 * i + 1] - ay) * dy) / ll : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(P[2 * i] - ax - t * dx, P[2 * i + 1] - ay - t * dy); if (d > md) { md = d; m = i; } } if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); } } const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(P[2 * i], P[2 * i + 1]); return o; }
function smooth(P, loop) { let p = Float64Array.from(P); const n = p.length / 2; for (let it = 0; it < 2; it++) { const q = p.slice(); for (let i = loop ? 0 : 1; i < n - 1; i++) { const a = i ? i - 1 : n - 2, b = i + 1; q[2 * i] = (p[2 * a] + 2 * p[2 * i] + p[2 * b]) / 4; q[2 * i + 1] = (p[2 * a + 1] + 2 * p[2 * i + 1] + p[2 * b + 1]) / 4; } if (loop) { q[2 * n - 2] = q[0]; q[2 * n - 1] = q[1]; } p = q; } return p; }
const head = [], xy = []; let nv = 0;
function encode(P) { // absolute start, then int8 deltas
  let px = Math.round(P[0] * Q), py = Math.round(P[1] * Q), n = 1; const out = [px & 255, px >> 8, py & 255, py >> 8];
  for (let i = 1; i < P.length / 2; i++) { const x = Math.round(P[2 * i] * Q), y = Math.round(P[2 * i + 1] * Q), s = Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) / 127); if (!s) continue; const ox = px, oy = py; for (let j = 1; j <= s; j++) { const nx = Math.round(ox + (x - ox) * j / s), ny = Math.round(oy + (y - oy) * j / s); out.push((nx - px) & 255, (ny - py) & 255); px = nx; py = ny; n++; } }
  for (const b of out) xy.push(b); nv += n; return n;
}
for (const a of arcs) {
  let P = smooth(a.pts, a.loop); const seam = a.l === OUTSIDE || a.r === OUTSIDE;
  if (a.loop) { const n = P.length / 2, m = n >> 1; P = [...dp(P.slice(0, 2 * m + 2), .42).slice(0, -2), ...dp(P.slice(2 * m), .42)]; } else P = dp(P, seam ? .01 : .42);
  head.push(a.l === OUTSIDE ? 0 : a.l, a.r === OUTSIDE ? 0 : a.r, encode(P) | (seam ? 32768 : 0));
}
log('border points', nv, 'bytes', xy.length);

// ---------- terrain, rivers, range names
const T = 4, TW = W / T, TH = Math.ceil(H / T), ter = new Uint8Array(TW * TH), full = new Uint8Array(W * H), ranges = [];
const regions = read('ne_50m_geography_regions_polys').filter(f => f.geometry);
const cls = p => p.FEATURECLA === 'Range/mtn' ? 2 : p.FEATURECLA === 'Plateau' ? 1 : p.FEATURECLA === 'Desert' && !/PUNJAB|CAATINGAS/.test(p.NAME) ? 3 : /AMAZON BASIN|CONGO BASIN|SELVAS|PANTANAL/.test(p.NAME) ? 4 : 0;
for (const want of [3, 4, 1, 2]) for (const f of regions) if (cls(f.properties) === want) rasterize(f.geometry, i => { full[i] = want; });
const tc = Array.from({ length: N }, () => [0, 0, 0, 0, 0]); for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const k = cell[y * W + x]; if (k) tc[k - 1][full[y * W + x]]++; }
const terrain = tc.map(t => { const s = t.reduce((a, b) => a + b, 0) || 1; return t[2] / s > .5 ? 2 : t.indexOf(Math.max(...t)); });
for (const f of regions) { const p = f.properties; if (cls(p) !== 2 || p.SCALERANK > 4) continue; const P = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap(r => r[0]).map(([lo, la]) => [X(lo), Y(la)]); if (P[0][1] > H) continue; const mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length; let a = 0, b = 0, c = 0; for (const [x, y] of P) { a += (x - mx) ** 2; b += (x - mx) * (y - my); c += (y - my) ** 2; } const th = .5 * Math.atan2(2 * b, a - c), len = Math.max(...P.map(([x, y]) => Math.abs((x - mx) * Math.cos(th) + (y - my) * Math.sin(th)))) * 2; ranges.push([p.NAME_EN || p.NAME, Math.round(((mx % W) + W) % W), Math.round(my), +th.toFixed(2), Math.round(len)]); }
const rh = []; const rstart = xy.length; for (const f of read('ne_50m_rivers_lake_centerlines')) { if (!f.geometry || f.properties.scalerank > 6) continue; for (const l of f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates) { const P = l.flatMap(([lo, la]) => [((X(lo) % W) + W) % W, Y(la)]); if (P[1] > H || P.some((v, i) => i > 1 && i % 2 === 0 && Math.abs(v - P[i - 2]) > W / 2)) continue; rh.push(encode(dp(P, .5))); } }

// ---------- cities: labels, victory points and names for battles
const cities = [], bestIn = new Array(N).fill(null);
for (const p of places) {
  const x = X(p.longitude < LON0 ? p.longitude + 360 : p.longitude), y = Y(p.latitude); if (y < 0 || y >= H) continue; let k = 0;
  for (let r = 0; r < 9 && !k; r++) for (let j = -r; j <= r && !k; j++) for (let i = -r; i <= r && !k; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) { const v = cell[Math.max(0, Math.min(H - 1, Math.floor(y) + j)) * W + ((Math.floor(x) + i + W) % W)]; if (v) { const c = prov[cells[order[v - 1]].p].c, pc = PARENT[p.adm0_a3] || p.adm0_a3; if (c === pc || r > 6 || /UKR|RUS/.test(c + pc)) k = v; } }
  if (!k) continue; const o = [p.name, Math.round(x), Math.round(y), Math.round(p.pop_max / 1000), p.adm0cap && p.featurecla === 'Admin-0 capital' ? 1 : 0, k - 1];
  if (!bestIn[k - 1] || o[4] > bestIn[k - 1][4] || o[4] === bestIn[k - 1][4] && o[3] > bestIn[k - 1][3]) bestIn[k - 1] = o; if (p.pop_max >= 60000 || o[4] || /Admin-1/.test(p.featurecla) && p.pop_max > 15000) cities.push(o);
}
for (const o of bestIn) if (o && !cities.includes(o)) cities.push(o);
cities.sort((a, b) => b[4] - a[4] || b[3] - a[3]);

// ---------- the front line in Ukraine as of late 2026 (approximate, cell-sized steps)
const FRONT = [[37.6, 50.5], [37.75, 49.9], [37.95, 49.3], [38.0, 48.95], [37.85, 48.6], [37.45, 48.4], [37.0, 48.25], [36.55, 48.0], [36.2, 47.7], [35.7, 47.5], [35.1, 47.55], [34.5, 47.45], [33.7, 47.05], [33.2, 46.75], [32.6, 46.55], [31.4, 46.48], [31.4, 44], [41, 44], [41, 50.5]].map(([lo, la]) => [X(lo), Y(la)]);
const inside = (x, y) => { let r = false; for (let i = 0, j = FRONT.length - 1; i < FRONT.length; j = i++) { const [ax, ay] = FRONT[i], [bx, by] = FRONT[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) r = !r; } return r; };
const occ = []; for (let i = 0; i < N; i++) { const p = prov[cells[order[i]].p]; if (p.c === 'UKR' && (p.crimea || inside(...pt[i]))) occ.push(i); }

const b64 = a => Buffer.from(a.buffer ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : Uint8Array.from(a)).toString('base64');
const lakeCells = []; const cIdx = new Map(codes.map((c, i) => [c, i]));
const data = {
  W, H, Q, G, GW, GH, lon0: LON0, yt: YT, codes,
  prov: provIds.map(p => [prov[p].name, cIdx.get(prov[p].c), ...prov[p].cut ? [prov[p].cut.trim()] : []]),
  cp: b64(Uint16Array.from(order, k => pIdx.get(cells[k].p))), cx: b64(Uint16Array.from(pt, p => Math.round(p[0] * Q))), cy: b64(Uint16Array.from(pt, p => Math.round(p[1] * Q))),
  ca: b64(Float32Array.from(order, k => ck[k])), ct: b64(Uint8Array.from(terrain)), cs: b64(coast),
  arcs: b64(Uint16Array.from(head)), xy: b64(xy), rivers: rh, riverAt: rstart,
  straits: [...straits].filter(([k, d]) => d <= (prov[cells[order[Math.floor(k / 65536) - 1]].p].c === prov[cells[order[k % 65536 - 1]].p].c ? 58 : 30)).map(([k, d]) => [Math.floor(k / 65536) - 1, k % 65536 - 1, d]),
  sea: b64(sea), cities, ranges, occ
};
fs.writeFileSync(OUT, '// Generated by tools/build-map.mjs from Natural Earth (public domain).\nglobalThis.MAP=' + JSON.stringify(data) + ';\n');
log('wrote', OUT, (fs.statSync(OUT).size / 1e6).toFixed(2) + ' MB', 'cities', cities.length, 'straits', data.straits.length, 'occupied', occ.length, 'countries', codes.length);
const per = {}; order.forEach(k => { const c = prov[cells[k].p].c; per[c] = (per[c] || 0) + 1; }); console.log(Object.entries(per).map(([a, b]) => a + b).join(' '));

if (DBG) { const D = 6, w = W / D, h = Math.floor(H / D), b = Buffer.alloc(w * h * 3), hue = i => { const r = Math.sin(i * 12.9898) * 43758.5453, g = Math.sin(i * 78.233) * 12543.123, q = Math.sin(i * 3.77) * 9631.7; return [90 + (r - Math.floor(r)) * 140, 90 + (g - Math.floor(g)) * 140, 90 + (q - Math.floor(q)) * 140]; }; const ccol = codes.map((_, i) => hue(i + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = cell[y * D * W + x * D], o = (y * w + x) * 3; if (!k) { b[o] = 12; b[o + 1] = 30; b[o + 2] = 78; continue; } const c = ccol[cIdx.get(prov[cells[order[k - 1]].p].c)], j = .86 + (k * 7919 % 100) / 100 * .22; for (let t = 0; t < 3; t++) b[o + t] = Math.min(255, c[t] * j); } fs.writeFileSync(DBG, Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), b])); }
log('done');
