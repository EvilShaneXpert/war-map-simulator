// Engine self-check. Run: npm test  (all parts side by side), or node test/engine.test.ts war  (one part)
import assert from 'node:assert/strict'; import { fork } from 'node:child_process'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
for (const f of ['map-data.js', 'countries.js', 'eras.js']) (0, eval)(fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8'));
const S = await import('../src/state.ts'), W = await import('../src/war.ts'), P = await import('../src/politics.ts'), Game = await import('../src/game.ts'), geo = await import('../src/geo.ts'), era = await import('../src/era.ts'), hist = await import('../src/history.ts');
const { G, C, idx, owner, ctrl, isH, isF, allied, cellsBy, ownsBy } = S, { N, cityCell } = geo, { newGame, tick } = Game;
const days = (n: number) => { for (let i = 0; i < n * 4; i++) tick(); }, news: { type: string; text: string; who: number[] }[] = []; S.onNews(e => news.push(e)); const heard = (t: string) => news.some(e => e.type === t);
const start = (date: number, seed: number, o: object = {}) => { newGame(date, { seed, wars: false, revolts: false, ...o }); news.length = 0; };
const cellsOwned = (c: number) => { const L: number[] = []; for (let i = 0; i < N; i++) if (owner[i] === c) L.push(i); return L; };
function sound(what: string) { // units stand where the map says, and every count agrees
  const held = Array(S.MAX).fill(0), own = Array(S.MAX).fill(0), nu = Array(S.MAX).fill(0), people = Array(S.MAX).fill(0); for (let i = 0; i < N; i++) { held[ctrl[i]]++; own[owner[i]]++; people[owner[i]] += S.pop[i]; }
  for (const u of G.units) { nu[u.c]++; assert(u.sea || S.at[u.cell].includes(u), what + ': unit not on its cell'); assert(u.men >= 0 && u.org > -2, what + ': broken unit'); assert(u.sea || !isH(u.c, ctrl[u.cell]), what + ': unit standing on enemy ground'); }
  for (const c of C) { assert.equal(held[c.i], cellsBy[c.i], `${what}: cells held by ${c.name}`); assert.equal(own[c.i], ownsBy[c.i], `${what}: cells owned by ${c.name}`); assert.equal(nu[c.i], c.nu, `${what}: divisions of ${c.name}`); assert(Math.abs(people[c.i] - c.pop) < .05 + c.pop * .001, `${what}: people of ${c.name} ${people[c.i]} ${c.pop}`); if (c.alive && c.cap >= 0) assert.equal(S.capOf[c.cap], c.i, `${what}: capital of ${c.name}`); for (const k of ['pop', 'gdp', 'ind', 'act', 'pool', 'stab', 'exh', 'blk'] as const) assert(Number.isFinite(c[k]) && c[k] > -1, `${what}: ${c.name} ${k} ${c[k]}`); if (!c.alive) assert.equal(own[c.i] + held[c.i], 0, `${what}: ${c.name} is gone but has land`); }
  for (let i = 0; i < N; i++) assert(S.unrest[i] >= 0 && S.unrest[i] <= 100, what + ': unrest');
}
const at = (n: string) => { const c = cityCell(n); assert(c >= 0, n); return c; }, straight = (a: number, b: number, who: number[]) => geo.route(a, b, i => who.includes(ctrl[i]) ? 1 : 0)!;

const PARTS: Record<string, () => void> = {
  tables() { assert.deepEqual(era.strays(), []); assert.equal(hist.unknown.size ?? (hist.unknown as unknown as string[]).length, 0); assert.equal(era.CODES.length, 284); },
  fronts() { // on no day of the world wars does the front jump back to the old border
    const held = (date: number, of: string, by: string) => { const b = hist.bordersOn(date); return b.owner.filter((o, i) => o === of && b.holder[i] === by).length; }, months = (d: number, z: number) => { const L: number[] = []; for (; d <= z; d += d % 10000 > 1200 ? 8900 : 100) L.push(d); return L; };
    for (const d of months(19140901, 19181101)) assert(held(d, 'FRA', 'DEU') > 3, 'Western Front on ' + d); for (const d of months(19410801, 19440901)) assert(held(d, 'RUS', 'DEU') > 25, 'Eastern Front on ' + d);
  },
  peace() { start(20261225, 5); const before = owner.join(); days(20); assert.equal(G.units.length + G.wars.length, 0, 'nothing happens until the player acts'); assert.equal(owner.join(), before); sound('peace'); },
  war() { // a war moves the front, and white peace puts the borders back
    start(20261225, 5); const [TUR, GRC] = [idx('TUR'), idx('GRC')], before = owner.join(), w = P.declareWar(TUR, GRC); assert(w && isH(TUR, GRC) && !allied(TUR, GRC), 'war ends their alliances'); days(45); sound('war'); assert(ctrl.some((c, i) => (c === TUR || c === GRC) && c !== owner[i]), 'the front moves'); assert(C[TUR].exh > 0);
    assert.equal(P.peace(TUR, GRC, 'white'), 1); assert.equal(owner.join(), before); assert.equal(ctrl.filter(c => c === GRC).length, ownsBy[GRC]); assert.equal(G.units.length, 0); sound('white peace');
    P.declareWar(TUR, GRC); days(40); P.peace(TUR, GRC, 'keep'); assert(!ctrl.some((c, i) => (c === TUR || c === GRC) && c !== owner[i]), 'the front becomes the border'); sound('kept');
  },
  arrows() { // the player's arrow finds troops at any moment: from ground taken an hour ago, and when the AI already uses every division
    const [RUS, POL, DEU] = ['RUS', 'POL', 'DEU'].map(idx); start(20261225, 2); P.declareWar(RUS, POL); const from = at('Kaliningrad'); for (let i = 0; i < 30; i++) { tick(); const op = W.arrow(RUS, [from, ...geo.route(from, C[POL].cap, () => 1)!], { user: true }); assert(op, 'arrow refused on step ' + i); Game.endOpById(op.id); }
    start(20261225, 6); P.declareWar(DEU, POL); let way = straight(C[DEU].cap, C[POL].cap, [DEU, POL]); assert(W.arrow(DEU, way, { n: 999 })); assert(G.units.every(u => u.c !== DEU || u.op), 'every division is busy'); const mine = W.arrow(DEU, way, { user: true }); assert(mine && G.units.some(u => u.op === mine.id), 'the player outranks the AI');
    start(20261225, 6); P.declareWar(DEU, POL); way = straight(C[DEU].cap, C[POL].cap, [DEU, POL]); const op = W.arrow(DEU, way, { user: true })!; days(25); assert(op.k > 1, 'the spearhead advances'); sound('arrow'); assert(W.line(POL, straight(at('Warsaw'), at('Kraków'), [POL])), 'defence line accepted'); days(3); sound('line');
  },
  sea() { const [CHN, TWN] = [idx('CHN'), idx('TWN')]; start(20261225, 3); P.declareWar(CHN, TWN); assert(W.naval(CHN, at('Tainan'), { user: true, n: 10 }), 'invasion accepted'); news.length = 0; days(18); assert(heard('landing') || heard('repelled'), 'the fleet arrives'); sound('landing'); },
  land() { // treaties, new nations, editing
    const [FRA, BEL, RUS, DEU, ESP] = ['FRA', 'BEL', 'RUS', 'DEU', 'ESP'].map(idx); start(20261225, 4); P.annex(FRA, BEL); assert(!C[BEL].alive && !cellsBy[BEL]); sound('annex'); P.restore(BEL); assert(C[BEL].alive && cellsBy[BEL] > 30); sound('restore');
    assert(P.ally(FRA, RUS)); assert(allied(FRA, RUS)); const n0 = C[FRA].nukes; assert(P.nuke(FRA, C[DEU].cap)); assert.equal(C[FRA].nukes, n0 - 1); sound('nuke');
    Game.setStat(FRA, 'act', 5e5); assert.equal(C[FRA].act, 5e5); for (const v of [-5, NaN, Infinity]) Game.setStat(FRA, 'act', v); assert.equal(C[FRA].act, 5e5, 'bad values are refused'); Game.setStat(FRA, 'pop', 100); sound('edited people'); Game.dress(FRA, { name: ' Gallia ', color: '#ff0000', ideo: 'monarchy' }); assert.equal(C[FRA].name, 'Gallia'); Game.dress(FRA, { name: '  ' }); assert.equal(C[FRA].name, 'Gallia');
    assert(Game.moveCapital(FRA, at('Lyon'))); assert(!Game.moveCapital(FRA, at('Madrid')), 'a capital must be on own ground'); sound('capital moved');
    const cells = geo.provCells[geo.cellProv[at('Barcelona')]].slice(), c = P.found({ name: 'Testland', color: '#123456', flag: 'h:#fff,#000' }, cells); assert(c > 0 && C[c].alive && cellsBy[c] === cells.length && C[c].pop > 1 && C[c].act > 0); sound('founded'); assert(P.declareWar(c, ESP)); days(8); sound('new nation at war');
    const g = P.nations(idx('GBR')); assert(g.some(x => C[x.c].name === 'Scotland')); const sco = g.find(x => C[x.c].name === 'Scotland')!; P.free(sco.c, sco.cells); assert(C[sco.c].alive ); assert.equal(geo.place(C[sco.c].cap), 'Edinburgh'); sound('released');
  },
  save() { // a long war ends in capitulation, and a save resumes exactly where it left off
    start(20261225, 9); const [RUS, FIN] = [idx('RUS'), idx('FIN')]; P.declareWar(RUS, FIN); days(8); const file = Game.save(); assert(file.length < 4e6, 'fits into browser storage'); Game.load(file); sound('load'); days(8); const again = ctrl.join(); Game.load(file); days(8); assert.equal(ctrl.join(), again, 'loading twice gives the same future');
    assert.throws(() => Game.load('{"v":1}')); assert.throws(() => Game.load(file.replace(/"owner":"[^"]{40}/, '"owner":"'))); news.length = 0; for (let d = 0; d < 700 && G.wars.length; d++) days(1); assert(heard('capit'), 'somebody capitulates'); sound('capitulation');
  },
  supply() { // a surrounded army runs dry and is lost
    start(20261225, 8); const [DEU, POL] = [idx('DEU'), idx('POL')]; P.declareWar(DEU, POL); days(2); const mid = at('Łódź'), ring = new Set([mid, ...geo.nbs[mid]]); const u = W.spawn(POL, mid, 9000); assert(ring.size > 4); for (let n = 0; n < 9; n++) { for (const i of [...ring].flatMap(j => geo.nbs[j])) if (!ring.has(i) && ctrl[i] === POL) { S.setCtrl(i, DEU); for (const x of S.at[i].slice()) if (x.c === POL) W.kill(x); } W.sweep(); days(1); if (u.dead) break; } assert(u.dead || u.sup < .5, 'supplies run out'); sound('pocket');
  },
  revolt() { // rebels rise, win or lose
    const ESP = idx('ESP'), cat = at('Barcelona'); start(20261225, 3); const r = P.uprising(cat, true); assert(r >= 0 && C[r].rebel === ESP && isH(r, ESP) && ctrl[cat] === r && C[r].nu > 0 && C[ESP].nu > 0, 'rebels hold their state and fight'); assert.equal(C[r].name, 'Catalonia'); sound('uprising'); const f = Game.save(); for (let d = 0; d < 400 && G.wars.length; d++) days(1); assert(!G.wars.length, 'it ends one way or the other'); assert(heard('quelled') || heard('independence')); sound('uprising over');
    Game.load(f); for (const u of G.units) if (u.c === ESP) W.kill(u); W.sweep(); C[ESP].pool = 0; news.length = 0; for (let d = 0; d < 700 && G.wars.length; d++) days(1); assert(heard('independence') && C[r].alive && C[r].rebel < 0 && owner[cat] === r, 'without an army to stop them they win'); sound('independence');
    start(20261225, 3); const n = P.uprising(at('Lyon'), true); assert(n >= era.CODES.length && /Republic of/.test(C[n].name), 'content people found a new country'); sound('new republic');
    newGame(19410701, { seed: 1, revolts: false }); const war = at('Warsaw'); P.uprising(war, true); assert.equal(ctrl[war], idx('POL')); assert(C[idx('POL')].nu > 0, 'partisans'); days(5); sound('partisans');
    newGame(19910301, { seed: 1 }); news.length = 0; days(120); assert(news.filter(e => e.type === 'uprising').length > 5, 'an empire in decay has uprisings of its own'); sound('1991');
  },
  blockade() { newGame(19140804, { seed: 1, revolts: false }); days(60); const D = C[idx('DEU')], B = C[idx('GBR')]; assert(D.blk > .25 && B.blk === 0, 'the stronger fleet cuts off trade'); assert(D.exh > B.exh); B.fleet = 'guard'; C[idx('FRA')].fleet = 'guard'; C[idx('RUS')].fleet = 'guard'; const was = D.blk; days(12); assert(D.blk < was, 'ships kept at home lift it'); sound('1914'); },
  auto() { start(20261225, 7, { auto: true }); days(120); assert(news.filter(e => e.type === 'war').length >= 4, 'the AI starts wars'); assert(heard('ally') || heard('join')); sound('auto'); },
};
// every era starts and runs
const ERAS: [number, string, string, string[]][] = [[19140804, 'AUT', 'Vienna', ['World War I']], [19170601, 'RUS', 'Petrograd', ['World War I']], [19360101, 'ETH', 'Addis Ababa', []], [19390903, 'POL', 'Warsaw', ['World War II']], [19420901, 'RUS', 'Moscow', ['World War II']], [19450902, 'CHN', 'Chungking', []], [19550601, 'RUS', 'Moscow', []], [19621016, 'CUB', 'Havana', []], [19750101, 'RVN', 'Saigon', []], [19910117, 'RUS', 'Moscow', ['Gulf War']], [20080801, 'GEO', 'Tbilisi', []], [20261225, 'UKR', 'Kyiv', ['Russo-Ukrainian War']]];
for (const [date, code, seat, wars] of ERAS) PARTS['era' + date] = () => { newGame(date, { seed: 1 }); assert(G.majors.length > 1); for (const w of wars) assert(G.wars.some(x => x.name === w), `${w} in ${date}`); assert.equal(S.seatOf(idx(code)), seat); sound(`${date} start`); days(40); sound(`${date} after 40 days`); };

const one = process.argv[2];
if (one) PARTS[one](); else { // three quarters of the processors, so the computer stays usable
  const list = Object.keys(PARTS), bad: string[] = [], t0 = performance.now(); await Promise.all(Array.from({ length: Math.max(2, navigator.hardwareConcurrency * .7 | 0) }, async () => { while (list.length) { const p = list.shift()!; const [code, out] = await new Promise<[number | null, string]>(r => { let t = ''; const c = fork(fileURLToPath(import.meta.url), [p], { silent: true }); c.stderr!.on('data', d => t += d); c.on('close', x => r([x, t])); }); if (code) bad.push(`${p}: ${(out.match(/(AssertionError|Error)[^\n]*(\n(?!    at)[^\n]*){0,3}/) || [out.slice(0, 600)])[0]}\n${(out.match(/engine\.test\.ts:\d+:\d+/) || [''])[0]}`); } }));
  console.log(bad.length ? bad.join('\n\n') + `\n\n${bad.length} of ${Object.keys(PARTS).length} parts failed` : `ok, ${Object.keys(PARTS).length} parts in ${((performance.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad.length ? 1 : 0;
}
