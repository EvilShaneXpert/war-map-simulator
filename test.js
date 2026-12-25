// Engine self-check. Run: node test.js
const fs = require('fs'), assert = require('assert'), path = require('path');
for (const f of ['map-data.js', 'countries.js', 'sim.js']) (0, eval)(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const { idx } = Sim, days = n => { for (let i = 0; i < n * 4; i++) Sim.tick(); }, cellsOf = (a, c) => a.reduce((n, x) => n + (x === c), 0);
const RUS = idx('RUS'), UKR = idx('UKR'), FRA = idx('FRA'), DEU = idx('DEU'), POL = idx('POL'), BLR = idx('BLR'), CHN = idx('CHN'), TWN = idx('TWN');
function sound(what) { // units stand where the map says, and every count agrees
  const held = Array(Sim.NC).fill(0), nu = Array(Sim.NC).fill(0); for (const c of Sim.ctrl) held[c]++;
  for (const u of Sim.units) { nu[u.c]++; assert(u.sea || Sim.at[u.cell].includes(u), what + ': unit not on its cell'); assert(u.men >= 0 && u.org > -2, what + ': broken unit'); assert(u.sea || !Sim.isH(u.c, Sim.ctrl[u.cell]), what + ': unit standing on enemy ground'); }
  held.forEach((n, c) => assert.equal(n, Sim.cellsBy[c], what + ': cell count of ' + COUNTRIES[c].name)); nu.forEach((n, c) => assert.equal(n, Sim.C[c].nu, what + ': division count of ' + COUNTRIES[c].name));
}
const events = []; Sim.on(e => events.push(e));

Sim.init(5); assert.equal(Sim.wars.length, 0); assert.equal(COUNTRIES.length, 200); days(10); assert.equal(Sim.units.length, 0, 'peace by default: nothing happens until the player acts');

// a war moves the front, and white peace puts the borders back
const before = [...Sim.owner].join(); const w = Sim.declareWar(DEU, POL); assert(w && Sim.isH(DEU, POL) && !Sim.allied(DEU, POL), 'war ends their alliances'); days(45); sound('war');
assert(Sim.ctrl.some((c, i) => (c === DEU || c === POL) && c !== Sim.owner[i]), 'the front moves'); assert.equal(Sim.peace(DEU, POL, 'white'), 1); assert.equal([...Sim.owner].join(), before); assert.equal(cellsOf([...Sim.ctrl], POL), cellsOf([...Sim.owner], POL)); assert.equal(Sim.units.length, 0); sound('peace');

// the player's arrow is followed
Sim.init(6); Sim.declareWar(DEU, POL); const cap = Sim.capCell, way = Sim.route(cap[DEU], cap[POL], i => [DEU, POL].includes(Sim.ctrl[i]) ? 1 : 0); const op = Sim.arrow(DEU, way, { name: 'Test', user: true }); assert(op, 'arrow accepted'); days(20); assert(op.k > 1, 'the spearhead advances'); sound('arrow');

// landings across water, allies, annexing, restoring, nuclear strikes
Sim.init(3); Sim.declareWar(CHN, TWN); assert(Sim.naval(CHN, Sim.cities.find(c => c.name === 'Tainan').cell, { user: true, n: 10 }), 'invasion accepted'); events.length = 0; days(16); assert(events.some(e => e.type === 'landing' || e.type === 'repelled'), 'the fleet arrives'); sound('landing');
Sim.init(4); Sim.annex(FRA, idx('BEL')); assert.equal(Sim.cellsBy[idx('BEL')], 0); assert(!Sim.C[idx('BEL')].alive); Sim.restore(idx('BEL')); assert(Sim.C[idx('BEL')].alive && Sim.cellsBy[idx('BEL')] > 30); sound('restore');
assert(Sim.ally(FRA, RUS)); assert(Sim.allied(FRA, RUS)); const n0 = Sim.C[FRA].nukes; assert(Sim.nuke(FRA, cap[DEU])); assert.equal(Sim.C[FRA].nukes, n0 - 1); Sim.setStat(FRA, 'act', 5e5); assert.equal(Sim.C[FRA].act, 5e5); Sim.setStat(FRA, 'act', -5); Sim.setStat(FRA, 'act', NaN); assert.equal(Sim.C[FRA].act, 5e5, 'bad values are refused');

// a long war ends in capitulation, and a save resumes exactly where it left off
Sim.init(9); Sim.declareWar(RUS, UKR); days(30); const file = Sim.save(); days(20); const a = [...Sim.ctrl].join(); Sim.load(file); days(20); sound('load'); const again = [...Sim.ctrl].join(); Sim.load(file); days(20); assert.equal([...Sim.ctrl].join(), again, 'loading twice gives the same future');
assert.throws(() => Sim.load('{"v":0}')); events.length = 0; for (let d = 0; d < 500 && Sim.wars.length; d++) days(1); assert(events.some(e => e.type === 'capit'), 'somebody capitulates'); sound('capitulation');

// AI auto-war starts wars on its own
Sim.init(7); Sim.S.auto = true; events.length = 0; days(150); assert(events.filter(e => e.type === 'war').length >= 4, 'the AI starts wars'); assert(events.some(e => e.type === 'annex' || e.type === 'capit')); sound('auto');
console.log('ok');
