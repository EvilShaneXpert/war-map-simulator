// Between the page and the game: what is open and selected, everything the player can do, the clock, captions and saving.
import { useSyncExternalStore } from 'react';
import { N, WQ, cellProv, cl, cx, cy, dist, dxw, nbs, project, provCells, route, water } from './engine/geo.ts';
import { C, DT, G, MAX, allied, cellsHeld, ctrl, fights, isF, isH, nm, onNews, opinion, owner, place, power, sideOf, sinceStart, today, up, type News, type War } from './engine/state.ts';
import * as game from './engine/SimulationEngine.ts';
import * as politics from './engine/politics.ts';
import { arrow, line, naval } from './engine/war.ts';
import { airRaid } from './engine/airwar.ts';
import { fleetOf, launch, sendFleet, ships } from './engine/seawar.ts';
import { canHelp, sendTroops } from './engine/aid.ts';
import { OPEN, assign, draft, remember as keepTerms, sign, takers, target, undo as undoTerms, type Draft } from './engine/TreatySystem.ts';
import * as map from './engine/MapRenderer.ts';
import * as camera from './engine/camera.ts';
import { cellAt } from './engine/shapes.ts';
import { beat, forget } from './engine/overlay.ts';
import { clock } from './engine/sparks.ts';
import { chosen, fleetAt } from './engine/warships.ts';
import * as blast from './engine/VFXEngine.ts';

export type Tool = 'select' | 'war' | 'ally' | 'annex' | 'join' | 'aid' | 'attack' | 'line' | 'raid' | 'sail' | 'give' | 'riot' | 'found' | 'nuke';
export type Tab = 'nation' | 'edit' | 'state' | 'wars' | 'news' | 'air' | 'navy' | 'skies' | 'seas';
export type Dialog = { kind: 'treaty'; war: number } | { kind: 'found' } | { kind: 'help' } | null;
export interface Mark { t: number; type: string; text: string; cell: number }
export const ui = {
  loaded: false, travel: false, speed: 0, last: 1, tool: 'select' as Tool, open: true, tab: 'nation' as Tab, dialog: null as Dialog, menu: false,
  country: -1, cell: -1, from: -1, foes: [] as number[], side: 0, war: 0, chosen: new Set<number>(), // from: the country a tool acts for; foes: everyone it is about to attack; chosen: cells picked for a new nation
  help: 'troops' as 'none' | 'troops' | 'war', men: 20000, sheet: 'country' as 'country' | 'strength', lot: 10, less: false, batch: { air: 20, navy: 1 }, // help: what allies do in a war the player starts; men: how many troops to send to one; lot, less: how many the editor adds or takes away with one click; batch: how many to build
  brush: { mode: 'land' as 'land' | 'front', size: 'state' as 'cell' | 'state' | 'wide' }, table: null as Draft | null, taker: -1, // table: the peace conference in session; taker: who gets the next states there
  focus: 0, pinned: false, note: '', caption: null as { text: string; id: number } | null, card: null as { a: number; foes: number[] } | null, marks: [] as Mark[], saved: false, offer: false, // saved: there is an earlier game to go back to
  clean: false, film: true, keep: { date: false, score: false, legend: true, captions: false }, pictures: {} as Record<number, string>
};
let version = 0; const readers = new Set<() => void>();
/** Show the page the latest state. */
export const bump = () => { version++; for (const f of readers) f(); };
export const useUi = () => { useSyncExternalStore(f => (readers.add(f), () => readers.delete(f)), () => version); return ui; };
export const set = (o: Partial<typeof ui>) => { Object.assign(ui, o); bump(); };

// ---------- words and numbers
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export const dateText = (d: Date, short = false) => `${d.getUTCDate()} ${short ? MONTHS[d.getUTCMonth()].slice(0, 3) : MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, dayText = (t: number) => dateText(sinceStart(t), true).replace(/ \d+$/, ''), monthName = (m: number) => MONTHS[m];
export const full = (n: number) => Math.round(n).toLocaleString('en-US'), short = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : full(n), bare = (c: number) => nm(c).replace(/^the /, '');
export const listed = (L: number[], n = 3) => L.slice(0, n).map(nm).join(', ') + (L.length > n ? ` and ${L.length - n} more` : '');

// ================================================================ what the player can do
const past: { state: string; marks: number }[] = []; let lastEdit = '', editedAt = 0;
/** A snapshot for undo. Changes to the same field in quick succession count as one. */
export function remember(field = '') { savedT = -1; const now = performance.now(), same = field && field === lastEdit && now - editedAt < 4000; lastEdit = field; editedAt = now; if (same) return game.finish(); past.push({ state: game.save(), marks: ui.marks.length }); if (past.length > 12) past.shift(); }
export const canUndo = () => past.length > 0;
export function undo() { if (ui.table) { if (undoTerms(ui.table)) { map.preview(ui.table); bump(); } return; } const p = past.pop(); if (!p) return; const { auto, revolts } = G; blast.clear(); forget(); game.load(p.state); G.auto = auto; G.revolts = revolts; ui.marks.length = Math.min(ui.marks.length, p.marks); lastEdit = ''; if (ui.country >= 0 && !C[ui.country].name) choose(-1); map.redraw(); say('Undone.'); }
/** Any change by the player: remembered for undo, then shown at once. */
export function change(f: () => void, field = '') { remember(field); f(); bump(); }

let noteTimer = 0; export function say(text: string) { clearTimeout(noteTimer); ui.note = up(text); if (text) noteTimer = window.setTimeout(() => set({ note: '' }), 4200); bump(); }
export const setSpeed = (v: number) => { if (v) { ui.last = v; if (/press play/i.test(ui.note)) ui.note = ''; } else keepGame(); set({ speed: v }); };
export const toggle = () => setSpeed(ui.speed ? 0 : ui.last);
export function setTool(tool: Tool, from = -1) { if (tool === 'sail' && from < 0 && ui.country >= 0 && C[ui.country].ships) return helm(ui.country); if (ui.foes.length || tool !== 'found' && ui.chosen.size) { ui.foes = []; map.mark(ui.chosen = new Set()); } map.sketch.pts = []; clearTimeout(noteTimer); document.body.classList.toggle('draw', tool !== 'select'); if (tool !== 'select' && innerWidth <= 860) ui.open = false; set({ tool, from: from >= 0 ? from : tool === 'give' || tool === 'nuke' || tool === 'raid' ? ui.country : -1, note: '', menu: false }); }
/** Select a country, and the place that was clicked. */
export function choose(c: number, cell = -1, tab?: Tab) { chosen.id = 0; ui.country = c; ui.cell = cell >= 0 ? cell : c >= 0 ? C[c].cap : -1; map.select(c); if (tab) { ui.tab = tab; ui.open = true; } bump(); }

const edges = (): [number, number, number, number] => ui.clean ? [0, 0, 0, 0] : innerWidth <= 860 ? [110, 0, ui.open || ui.table ? innerHeight * .45 : 110, 0] : ui.table ? [70, 330, 70, 310] : [70, ui.open ? 360 : 0, 60, 70];
export const lookAt = (x: number, y: number, z = 1.6) => camera.fly(x, y, Math.max(z, Math.min(camera.cam.z, 3)), 900, edges());
export const goTo = (cell: number, z = 1.6) => { if (cell >= 0) lookAt(cx[cell], cy[cell], z); };
/** Show the fronts of one war, or of several together. */
export const showWar = (...L: War[]) => { if (!L.length) return; ui.focus = L[0].id; ui.pinned = true; camera.flyToCells(L.flatMap(w => theatre(...w.lead)), { edges: edges(), max: 2.2 }); bump(); };
/** The ground a war between two countries will be fought over: the smaller one, and what lies near it. */
function theatre(a: number, b: number) {
  const A: number[] = [], B: number[] = []; for (let i = 0; i < N; i++) if (ctrl[i] === a) A.push(i); else if (ctrl[i] === b) B.push(i); if (!A.length || !B.length) return A.concat(B); const [s, l] = A.length < B.length ? [A, B] : [B, A], cap = Math.max(0, C[ctrl[s[0]]].cap), r = Math.max(260, ...s.map(i => dist(i, cap)).filter(d => d < 2600)), foe = ctrl[l[0]];
  const edge = s.filter(i => nbs[i].some(j => ctrl[j] === foe)), near = l.filter(edge.length ? i => edge.some(j => dist(i, j) < r * .3) : i => dist(i, cap) < r * 1.35); return s.filter(i => dist(i, cap) < 2600).concat(near);
}

/** A war the player starts. Allies who stay out of it send troops, unless the player wants them to do nothing. */
const begin = (a: number, b: number, allies = false) => politics.declareWar(a, b, { allies, aid: ui.help !== 'none' });
/** One country attacks any number of others at the same moment. Targets that are allies stand together in one war, the others each fight their own. */
export function startWar(a: number, foes: number[], allies: boolean, film = true) {
  remember(); const L: War[] = []; for (const b of foes) { const pal = L.find(w => allied(b, w.lead[1])), w = pal && politics.join(pal, b, 1) ? null : begin(a, b, allies); if (w) L.push(w); }
  if (!L.length) { past.pop(); say('Those two cannot go to war right now.'); return null; }
  setTool('select'); ui.focus = L[0].id; ui.pinned = true; if (film && ui.film) { const card = ui.card = { a, foes }; bump(); setTimeout(() => { if (ui.card === card) endCard(); }, 3200); } else { showWar(...L); setSpeed(ui.last); } return L[0];
}
export function endCard() { if (!ui.card) return; const { a, foes } = ui.card; ui.card = null; showWar(...G.wars.filter(w => w.lead[0] === a && foes.includes(w.lead[1]))); setSpeed(ui.last); }
/** The two strongest rivals fight, and everyone who clearly prefers one of them joins in. */
export function worldWar() {
  const L = G.majors, foe = (a: number) => L.filter(b => b !== a && !allied(a, b) && !isH(a, b)).sort((x, y) => opinion[a * MAX + x] - opinion[a * MAX + y])[0], a = L.find(a => foe(a) !== undefined); if (a === undefined) return say('The great powers are already at war.'); const b = foe(a), w = startWar(b, [a], true, false); if (!w) return;
  for (const c of C) if (fights(c.i) && c.rebel < 0 && sideOf(w, c.i) < 0) { const d = opinion[c.i * MAX + b] - opinion[c.i * MAX + a]; if (Math.abs(d) > 55) politics.join(w, c.i, d > 0 ? 0 : 1, true); } camera.fly(...project(30, 34), 0, 1200); bump();
}

/** The stretch of a running war's front where most of its divisions stand. */
function scene(w: War) {
  const at = G.units.filter(u => !u.sea && sideOf(w, u.c) >= 0).map(u => u.cell), mid = (v: typeof cx) => at.map(i => v[i]).sort((a, b) => a - b)[at.length >> 1], x = mid(cx), y = mid(cy);
  const o = at.reduce((a, b) => Math.hypot(cx[b] - x, cy[b] - y) < Math.hypot(cx[a] - x, cy[a] - y) ? b : a, at[0]), near = G.front.filter(i => sideOf(w, ctrl[i]) >= 0 && dist(i, o) < 1500); return near.length ? near : theatre(...w.lead);
}

/** Cells under a line drawn on the map. */
function walk(pts: [number, number][]) { const out: number[] = []; pts.forEach(([x0, y0], i) => { const [x1, y1] = pts[Math.min(i + 1, pts.length - 1)], dx = dxw(x1 - x0), n = Math.max(1, Math.ceil(Math.hypot(dx, y1 - y0) / 60)); for (let j = 0; j < n; j++) { const c = cellAt((x0 + dx * j / n + WQ) % WQ, y0 + (y1 - y0) * j / n); if (c >= 0 && out[out.length - 1] !== c) out.push(c); } }); return out; }
/** An arrow drawn on the map becomes an order, and a war if there was none. Across water it becomes a landing. */
export function strike(pts: [number, number][]) {
  const cells = walk(pts); if (cells.length < 2) return say('Draw the arrow from a country into its target.'); const c = ctrl[cells[0]], end = ctrl[cells[cells.length - 1]]; if (end === c) return say('End the arrow inside another country.'); if (isF(c, end)) return say(`${nm(end)} fights on the same side.`);
  const path = [cells[0]]; let shore = -1; for (const q of cells.slice(1)) { const p = path[path.length - 1]; if (nbs[p].includes(q)) { path.push(q); continue; } const r = route(p, q, () => 1, 500); if (r && r.length < 16) path.push(...r); else { shore = cells.slice(cells.indexOf(q)).find(i => ctrl[i] !== c && !isF(c, ctrl[i])) ?? q; break; } }
  remember(); let w: War | null = null; for (const f of new Set((shore >= 0 ? [shore] : path).map(i => ctrl[i]))) if (f !== c && !isF(c, f) && !isH(c, f)) w = begin(c, f) || w; if (w) { ui.focus = w.id; ui.pinned = true; }
  const op = shore >= 0 ? naval(c, shore, { user: true, base: cells[0] }) : arrow(c, path, { user: true }); say(!op ? shore >= 0 ? `${nm(c)} has no port or fleet that can get there.` : `${nm(c)} has no free divisions near that border.` : ui.speed ? `${op.name} is under way.` : `${op.name} is ready. Press play to start it.`);
}
export function hold(pts: [number, number][]) { const cells = walk(pts); if (cells.length < 2) return say('Drag along the ground you want held.'); const c = ctrl[cells[0]]; if (!C[c].nw) return say(`${nm(c)} is at peace. A defence line needs a war.`); remember(); say(line(c, cells, true) ? `${nm(c)} moves up to hold that line.` : `${nm(c)} has no divisions free for that line.`); }

// ================================================================ aircraft, fleets and troops for allies
/** Send aircraft against a place, and start the war if there was none. */
function bombard(a: number, cell: number) {
  const c = ctrl[cell]; if (c === a || isF(a, c)) return say('Choose a target in another country.'); remember(); const w = isH(a, c) ? null : begin(a, c); if (!airRaid(a, cell)) { if (w) undo(); else past.pop(); return say(`No aircraft of ${nm(a)} can reach ${place(cell)}.`); }
  if (w) { ui.focus = w.id; ui.pinned = true; } if (!ui.speed) setSpeed(ui.last); bump();
}
/** Take the wheel of a country's fleets. Ships that lie in harbour form some first. */
export function helm(c: number) {
  const id = chosen.id, own = () => G.fleets.filter(f => f.c === c).sort((a, b) => ships(b) - ships(a)); if (!own().length && C[c].ships) { remember(); launch(c, true); if (!own().length) past.pop(); }
  const L = own(); if (!L.length) return say(`${nm(c)} has no warships that could sail.`); setTool('sail', c); pickFleet((L.find(f => f.id === id) ?? L[0]).id);
}
/** Select a fleet and show what its navy has. */
export function pickFleet(id: number, show = false) { const f = fleetOf(id); if (!f) return; choose(f.c, -1, ui.tool === 'sail' && innerWidth <= 860 ? undefined : 'navy'); chosen.id = id; if (ui.tool === 'sail') ui.from = f.c; if (show) lookAt(f.x, f.y, 1.2); map.redraw(); bump(); }
function sendTo(x: number, y: number) { const f = fleetOf(chosen.id); if (!f) return; if (f.fight) return say(`The ${f.name} cannot leave the battle.`); if (!water(x, y, 4)) return say('Click on open water.'); remember('sail' + f.id); say(!sendFleet(f.id, x, y) ? `There is no way there for the ${f.name}.` : `Course set for the ${f.name}.${ui.speed ? '' : ' Press play to start it.'}`); map.redraw(); }
/** The state around a cell, as far as the same country holds it. */
export const stateOf = (cell: number) => provCells[cellProv[cell]].filter(i => ctrl[i] === ctrl[cell]);
const statesUnder = (cells: number[]) => [...new Set(cells.flatMap(stateOf))];
/** Radius of the wide brush in pixels. */
export const WIDE = 46;
function brushed(a: [number, number], b: [number, number]) {
  const L = walk([a, b]); if (ui.brush.size !== 'wide') return ui.brush.size === 'cell' ? [...new Set(L)] : statesUnder(L);
  const r = WIDE / camera.scale(), S = new Set(L), vx = dxw(b[0] - a[0]), vy = b[1] - a[1], v2 = vx * vx + vy * vy || 1; for (let i = 0; i < N; i++) { const x = dxw(cx[i] - a[0]), y = cy[i] - a[1], t = cl((x * vx + y * vy) / v2, 0, 1); if (Math.hypot(x - t * vx, y - t * vy) < r) S.add(i); } return [...S];
}
/** A stroke of the border brush. Land changes owner for good, a front line only its holder. One stroke is one step for undo. */
export function paint(c: number, from: [number, number], to: [number, number], first: boolean) {
  const land = ui.brush.mode === 'land', cells = brushed(from, to).filter(i => land ? ctrl[i] !== c || owner[i] !== c : ctrl[i] !== c && !isF(c, ctrl[i])); if (!cells.length) return false; if (!land && !fights(c)) { say(`${nm(c)} has no army that could hold a front.`); return false; }
  if (first) remember(); else game.finish(); const wars = G.wars.length; if (land) politics.give(c, cells); else politics.occupy(c, cells); if (G.wars.length > wars) { ui.focus = G.wars[G.wars.length - 1].id; ui.pinned = true; } bump(); return true;
}
export function pickStates(cells: number[], on: boolean) { for (const i of statesUnder(cells)) on ? ui.chosen.add(i) : ui.chosen.delete(i); map.mark(ui.chosen); bump(); }

// ================================================================ the peace conference
const later = new Set<number>(); let giving = OPEN, pace = 0, eye = { ...camera.cam }; politics.table.host = () => !ui.travel; politics.silo.fly = (c, cell, hit) => blast.launch(ctrl[C[c].cap] === c ? C[c].cap : ctrl.indexOf(c), cell, () => { game.finish(); hit(); bump(); }); // pace, eye: where the game goes back to while other wars go on
/** The game waits, and the map shows the terms instead of the facts. */
export function openTable(w: War) {
  game.finish(); pace = ui.speed; eye = { ...camera.cam }; setSpeed(0); setTool('select'); map.select(-1); const d = draft(w), won = takers(d); Object.assign(ui, { table: d, taker: won[0] ?? w.lead[0], dialog: null, card: null, caption: null }); later.delete(w.id); map.preview(d);
  const L: number[] = []; for (let i = 0; i < N; i++) if (owner[i] !== ctrl[i] && d.in.has(owner[i]) && d.in.has(ctrl[i])) L.push(i); camera.flyToCells(L.length ? L : theatre(...w.lead), { edges: edges(), max: 2.6 }); bump();
}
export function terms(f: (d: Draft) => void) { const d = ui.table; if (!d) return; keepTerms(d); f(d); map.preview(d); bump(); }
/** A stroke over states at the conference. If the first one was promised to this taker already, the stroke takes promises back. */
export function promise(from: [number, number], to: [number, number], first: boolean) { const d = ui.table!, cells = statesUnder(walk([from, to])); if (first) { keepTerms(d); giving = cells.length && d.to[cells[0]] === target(cells[0], ui.taker) ? OPEN : ui.taker; } if (assign(d, cells, giving)) { map.preview(d); bump(); } }
export function closeTable(signed: boolean) { const d = ui.table; if (!d) return; ui.table = null; if (signed) { remember(); sign(d); } else later.add(d.w.id); map.preview(null); ui.dialog = null; const more = G.wars.some(w => w.over === undefined && !w.rebel); if (more) camera.fly(eye.x, eye.y, eye.z); setSpeed(more ? pace : 0); }

/** A click on the map with the current tool. p: where on the screen. */
export function click(cell: number, p?: [number, number]) {
  const c = cell < 0 ? -1 : ctrl[cell], t = ui.tool; if (ui.clean) return; ui.menu = false; const f = p && (t === 'select' || t === 'sail') ? fleetAt(...p) : 0; if (f) return pickFleet(f); if (t === 'sail' && p && fleetOf(chosen.id)) return sendTo(...camera.toMap(...p));
  if (t === 'select') { if (c < 0) { choose(-1); return; } const again = c === ui.country && ui.tab === 'nation' && cell !== ui.cell && camera.cam.z > 1.4; return choose(c, cell, ui.tab === 'state' || again ? 'state' : ui.tab === 'edit' || ui.tab === 'air' || ui.tab === 'navy' ? ui.tab : 'nation'); }
  if (c >= 0) picked(c, cell);
}
/** A country was picked for the current tool, on the map or from the list. */
export function picked(c: number, cell = C[c].cap) {
  const a = ui.from, t = ui.tool;
  if (t === 'war' || t === 'ally' || t === 'annex') { if (a < 0) { if (!fights(c)) return say(`${nm(c)} has no government to act.`); return set({ from: c, note: '' }); } if (a === c) return; if (t === 'war') { if (isH(a, c)) return say('They are at war already.'); if (!fights(c)) return say(`${nm(c)} is already beaten.`); ui.foes = ui.foes.includes(c) ? ui.foes.filter(x => x !== c) : [...ui.foes, c]; map.mark(ui.foes.flatMap(cellsHeld)); return set({ note: '' }); }
    if (t === 'ally') { if (allied(a, c)) return say('They are allies already.'); change(() => { politics.ally(a, c); }); } else change(() => politics.annex(a, c)); choose(a, -1, 'nation'); return setTool('select'); }
  if (t === 'join') { const w = G.wars.find(w => w.id === ui.war); if (w) { remember(); if (politics.join(w, c, ui.side)) setTool('select'); else { past.pop(); say(`${nm(c)} cannot join that side.`); } } return; }
  if (t === 'sail') return helm(c); if (t === 'raid') { if (a >= 0 && C[a].air >= 1) return bombard(a, cell); if (C[c].air < 1) return say(`${nm(c)} has no aircraft. You can add some under Edit.`); choose(c, cell); return set({ from: c, note: '' }); }
  if (t === 'aid') { if (c === a) return; if (!C[c].nw) return say(`${nm(c)} is not at war.`); if (!canHelp(a, c)) return say(`${up(nm(a))} is on the other side.`); remember(); if (!sendTroops(a, c, ui.men)) { past.pop(); return say(`${nm(a)} has no troops to spare.`); } setTool('select'); choose(c, -1, 'nation'); if (!ui.speed) setSpeed(ui.last); return; }
  if (t === 'give' && a < 0 && ui.brush.mode === 'front' && !fights(c)) return say(`${nm(c)} has no army that could hold a front.`);
  if (t === 'give' || t === 'nuke') { if (a < 0 || t === 'nuke' && C[a].nukes < 1) { if (t === 'nuke' && C[c].nukes < 1) return say(`${nm(c)} has no warheads. You can give it some under Edit.`); choose(c, cell); return set({ from: c, note: '' }); } if (t === 'nuke') { remember(); const w = c !== a && !isH(a, c) && begin(a, c); if (w) { ui.focus = w.id; ui.pinned = true; } politics.nuke(a, cell); bump(); } return; }
  if (t === 'riot') spark(cell); else if (t === 'found') pickStates([cell], !ui.chosen.has(cell));
}
/** The people of a state rise up. */
export function spark(cell: number) { const h = ctrl[cell]; if (C[h].rebel >= 0) return say('Rebels already hold this place.'); remember(); game.mind(stateOf(cell), 60); if (politics.uprising(cell, true) < 0) return say('No room for more new nations on this map.'); if (!ui.speed && !ui.travel) setSpeed(ui.last); bump(); }

// ================================================================ the war on the scoreboard, and captions
const weight = (w: War) => [...w.a, ...w.b].reduce((s, c) => s + power(C[c]), 0) * (w.rebel ? .3 : 1);
export function focusWar(): War | null { let w = G.wars.find(w => w.id === ui.focus) || null; if (w && ui.pinned) return w; const top = G.wars.reduce((a: War | null, b) => !a || weight(b) > weight(a) ? b : a, null); if (!w || top && weight(top) > weight(w) * 1.4) { w = top; ui.focus = w ? w.id : 0; ui.pinned = false; } return w; }
let hot = { day: -9, id: 0, text: '' };
/** One line on how the war stands. */
export function phase(w: War) {
  if (w.over !== undefined) return 'Waiting for the peace conference';
  if (w.rebel) return `Rebels against ${nm(w.lead[1])}`; if (w.a.length + w.b.length > 6) { const day = G.day / 3 | 0; if (day === hot.day && hot.id === w.id) return hot.text; const n = new Map<number, number>(); for (const b of G.battles.values()) if (sideOf(w, ctrl[b.cell]) >= 0) n.set(owner[b.cell], (n.get(owner[b.cell]) || 0) + 1); const top = [...n].sort((p, q) => q[1] - p[1])[0]; hot = { day, id: w.id, text: top ? 'The fight for ' + nm(top[0]) : G.t - w.t0 > 25 ? 'The front is quiet' : 'Armies take up position' }; return hot.text; } // a coalition war is wherever most of the battles are
  const [a, b] = w.lead, p = C[b].sur, q = C[a].sur; if (C[a].out || C[b].out) return 'The war goes on without ' + nm(C[b].out ? b : a); if (q > p + .12) return q > .6 ? 'The collapse of ' + nm(a) : 'The counter-offensive into ' + nm(a); return p > .75 ? 'The collapse of ' + nm(b) : p > .4 && C[b].cap >= 0 ? 'The fight for ' + place(C[b].cap) : p > .1 || G.t - w.t0 > 25 ? 'The campaign in ' + nm(b) : 'The invasion of ' + nm(b);
}
const KEEP = new Set(['war', 'nuke', 'capit', 'victory', 'peace', 'annex', 'capital', 'independence', 'uprising', 'founded', 'collapse', 'gone', 'carrier']); let queue: { e: News; at: number }[] = [], until = 0;
onNews(e => { if (KEEP.has(e.type) && e.big > 0) { ui.marks.push({ t: e.t, type: e.type, text: e.text, cell: e.cell }); if (ui.marks.length > 300) ui.marks.splice(0, 60); } if (e.big > 0 && !ui.travel) queue.push({ e, at: performance.now() }); });
function captions(t: number) { // the most important news first; what has waited too long is dropped
  if (t < until) return; queue = queue.filter(q => t - q.at < 2500 + 1500 * q.e.big && G.t - q.e.t < 20); const q = queue.reduce((m: typeof queue[0] | null, q) => !m || q.e.big >= m.e.big ? q : m, null); if (!q) { if (ui.caption && t > until + 1800) set({ caption: null }); return; }
  queue = queue.filter(x => x.e.big >= q.e.big && x !== q); until = t + Math.max(2300, Math.min(5000, 1500 + q.e.text.length * 30)) * (queue.length > 2 ? .6 : 1); set({ caption: { text: q.e.big > 1 ? `${dayText(q.e.t)}: ${q.e.text}` : q.e.text, id: q.e.id } });
}

// ================================================================ time travel
/** Put the world to a day in history. */
export function travelTo(date: number, wars = true) { setSpeed(0); mine = false; later.clear(); const { auto, revolts } = G; game.newGame(date, { auto, revolts, wars }); past.length = 0; queue = []; savedT = -1; Object.assign(ui, { marks: [], focus: 0, pinned: false, caption: null, cell: -1, country: -1, chosen: new Set() }); map.mark([]); map.select(-1); map.reset(); bump(); }
/** Pairs of countries that were rivals on that day and are not at war, strongest first. */
export function rivals(n: number) { const L: [number, number, number][] = []; for (let a = 0; a < MAX; a++) if (C[a].alive) for (let b = a + 1; b < MAX; b++) { const v = opinion[a * MAX + b]; if (v <= -45 && fights(a) && fights(b) && !isH(a, b)) L.push([a, b, Math.min(power(C[a]), power(C[b])) ** .3 * (-v - 20)]); } const used = new Map<number, number>(); return L.sort((x, y) => y[2] - x[2]).filter(([a, b]) => { const k = Math.max(used.get(a) || 0, used.get(b) || 0); if (k > 1) return false; for (const c of [a, b]) used.set(c, (used.get(c) || 0) + 1); return true; }).slice(0, n).map(([a, b]): [number, number] => power(C[a]) > power(C[b]) ? [a, b] : [b, a]); }
export const openTravel = () => { setSpeed(0); setTool('select'); set({ travel: true, dialog: null, tab: 'nation' }); };
/** The whole world in view. */
export const home = () => camera.fly(...project(14, 30), 0, 0, edges());
export function play() { set({ travel: false, open: innerWidth > 1000 }); const w = focusWar(); if (w) { ui.pinned = false; camera.flyToCells(scene(w), { edges: edges(), max: 1.5, ms: 1400 }); } }

export function setClean(v: boolean) { if (v) { setTool('select'); map.select(-1); map.hover(-1); document.documentElement.requestFullscreen?.().catch(() => {}); } else { if (document.fullscreenElement) document.exitFullscreen(); map.select(ui.country); } set({ clean: v, menu: false, dialog: null }); }

// ================================================================ saving in this browser
const KEY = 'war-map-2', BEFORE = 'war-map-2-before', OPTIONS = 'war-map-2-options', shelf: Record<string, string> = {}; let savedAt = 0, savedT = -1, mine = false; // mine: the stored game is the one being played
const read = (k: string) => { try { return shelf[k] ?? localStorage.getItem(k) ?? ''; } catch { return ''; } }, write = (k: string, v: string) => { shelf[k] = v; try { try { localStorage.setItem(k, v); } catch (e) { if (k !== KEY) throw e; localStorage.removeItem(BEFORE); localStorage.setItem(k, v); } } catch { /* no room for two games: the one being played wins; where storage is blocked, the copy in memory still works */ } };
/** Store the game being played. The first time, the game stored before it moves aside. A world nobody has touched is not worth keeping. */
export function keepGame() { savedAt = performance.now(); if (!ui.loaded || ui.travel || savedT === G.t || !G.t && !past.length) return; savedT = G.t; if (!mine) { const old = read(KEY); if (old) write(BEFORE, old); ui.saved = !!old; mine = true; } write(KEY, JSON.stringify({ game: game.save(), marks: ui.marks, focus: ui.focus, pictures: ui.pictures })); }
export function keepOptions() { const { units, names, mode } = map.opt; try { localStorage.setItem(OPTIONS, JSON.stringify({ film: ui.film, keep: ui.keep, map: { units, names, mode: mode === 'political' ? mode : 'war' } })); } catch { /* as above */ } }
export function loadOptions() { try { const o = JSON.parse(localStorage.getItem(OPTIONS) || 'null'); if (o) { ui.film = o.film !== false; Object.assign(ui.keep, o.keep); map.set(o.map); } ui.saved = ui.offer = !!localStorage.getItem(KEY); } catch { /* start with the defaults */ } }
export const setMode = (mode: map.Mode) => { map.set({ mode }); keepOptions(); bump(); };
export const packed = () => { keepGame(); return mine ? read(KEY) : ''; };
/** Open the game stored last, or the one given. The game being played changes places with it. */
export function resume(from = '') { try { setSpeed(0); keepGame(); const text = from || read(mine ? BEFORE : KEY), d = JSON.parse(text); game.load(d.game); if (!from) { if (mine) write(BEFORE, read(KEY)); write(KEY, text); ui.saved = !!read(BEFORE); mine = true; savedT = G.t; } later.clear(); queue = []; Object.assign(ui, { marks: d.marks || [], focus: d.focus || 0, pictures: d.pictures || {}, travel: false, offer: false, caption: null }); choose(-1); map.reset(); past.length = 0; const w = focusWar(); if (w) camera.flyToCells(scene(w), { edges: edges(), max: 2.2 }); bump(); } catch { ui.saved = false; say('The saved game could not be opened.'); } }

// ================================================================ the clock
let last = 0, due = 0, shown = 0; const PACE: Record<number, number> = { 1: 1, 2: 2.5, 5: 8, 10: 30 }, FLOW: Record<number, number> = { 1: 1, 2: 1.15, 5: 1.5, 10: 2 }; // days a second at each speed, and how fast aircraft and ships are shown
export function run(t: number) {
  requestAnimationFrame(run); const dt = Math.min(250, t - last); last = t;
  if (!ui.table && !ui.clean && !ui.dialog && !ui.card && !ui.travel && !G.auto && !blast.flying()) { const w = G.wars.find(w => w.over !== undefined && !later.has(w.id)); if (w) openTable(w); }
  clock.rate = ui.speed && !ui.dialog && !ui.card && !ui.travel && !ui.table ? FLOW[ui.speed] : 0;
  if (ui.speed && !ui.dialog && !ui.card && !ui.travel && !ui.table && !blast.flying()) { const fast = ui.speed > 5, end = performance.now() + (fast ? 10 : 5); due = Math.min(fast ? 8 : 3, due + dt / 1000 * PACE[ui.speed] / DT); while (due >= 1) { if (!game.advance(end)) break; due--; beat.n++; } captions(t); if (!ui.clean && t - savedAt > 6e4) keepGame(); } // a slow computer gets slower days, not a frozen page
  map.frame(t); if (t - shown > 250 && ui.speed) { shown = t; bump(); }
}
export const now = () => ({ day: today() });
document.addEventListener('visibilitychange', () => { if (document.hidden) { savedT = -1; keepGame(); } });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && ui.clean) setClean(false); }); // Esc leaves both
