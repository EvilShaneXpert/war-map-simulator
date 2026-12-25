// ui.js: everything around the map. Tools, panels, playback, captions, start screen and clean view.
(() => {
'use strict';
const $ = s => document.querySelector(s), page = document.body, { NC, dxw, idx } = Sim, gl = $('#gl');
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null) continue; if (k === 'style') n.style.cssText = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n) n[k] = v; else n.setAttribute(k, v); } n.append(...kids.flat().filter(x => x != null && x !== false)); return n; };
const blade = a => { const p = (r, d) => { const t = (a + d) * Math.PI / 180; return (12 + r * Math.cos(t)).toFixed(1) + ' ' + (12 + r * Math.sin(t)).toFixed(1); }; return `<path d="M${p(3.4, -30)}L${p(9.8, -30)}A9.8 9.8 0 0 1 ${p(9.8, 30)}L${p(3.4, 30)}A3.4 3.4 0 0 0 ${p(3.4, -30)}Z"/>`; };
const ICON = { move: '<path d="M5 3l6.4 16.5 2.2-6.9 6.9-2.2z"/>', attack: '<path d="M3 20c.6-7 5.600-11 13-11"/><path d="M12 3.500l6.500 5.500-5.500 6.500"/>', line: '<path d="M2.500 16c3.500-3.500 6 .5 9.500-2.500s5-1.500 9.500-6"/><path d="M6 21l-.6-3.200M12 19.500l-.6-3.200M18 16l-.8-3.200"/>', annex: '<path d="M14.500 4.500l5 5L9 20H4v-5z"/><path d="M12 7l5 5"/>', nuke: `<g fill="currentColor" stroke="none"><circle cx="12" cy="12" r="2.100"/>${[90, 210, 330].map(blade).join('')}</g>`, undo: '<path d="M4 9h10a5.500 5.500 0 0 1 0 11H8"/><path d="M8.500 4.500L4 9l4.500 4.500"/>', play: '<path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>' };
const icon = k => { const t = document.createElement('template'); t.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`; return t.content.firstChild; };
const inTile = (n, of) => ((n + .5) * 1.03 - .5) / (of * 1.03 - 1) * 100; // 3% larger than its tile, so no sliver of the next flag shows
const flag = (c, more = '') => el('span', { className: 'flag ' + more, role: 'img', 'aria-label': 'Flag of ' + Sim.nameOf(c), style: `background-position:${inTile(c % 16, 16)}% ${inTile(c / 16 | 0, 13)}%` });
const name = c => COUNTRIES[c].name, fmt = n => Math.round(n).toLocaleString('en-US'), short = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : fmt(n), cl = (v, a, b) => v < a ? a : v > b ? b : v, byName = [...Array(NC).keys()].sort((a, b) => name(a).localeCompare(name(b)));
const provCells = new Map(); for (let i = 0; i < Sim.N; i++) { const p = Sim.cellProv[i]; (provCells.get(p) || provCells.set(p, []).get(p)).push(i); }

const ui = { speed: 0, last: 1, tool: 'move', tab: '', focus: 0, pinned: false, clean: false, film: true, pick: null, pics: {}, marks: [], past: [], start: (d => [d.getFullYear(), d.getMonth(), d.getDate()])(new Date()), after: null };

// ================================================================ dates
const MONTHS = 'January February March April May June July August September October November December'.split(' '), dateAt = t => new Date(ui.start[0], ui.start[1], ui.start[2] + Math.floor(t));
const stamp = t => { const d = dateAt(t); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toUpperCase()} ${d.getFullYear()}`; }, dayMonth = t => { const d = dateAt(t); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

// ================================================================ playback
function setSpeed(v) { ui.speed = v; if (v) ui.last = v; $('#play').replaceChildren(icon(v ? 'pause' : 'play')); $('#play').setAttribute('aria-label', v ? 'Pause' : 'Play'); for (const b of $('#speeds').children) b.setAttribute('aria-pressed', +b.dataset.v === ui.last); }
$('#speeds').append(...[1, 2, 5].map(v => el('button', { textContent: v + 'x', 'data-v': v, 'aria-label': v + ' times speed', onclick: () => setSpeed(v) }))); $('#play').onclick = () => setSpeed(ui.speed ? 0 : ui.last);
$('#auto').onchange = e => { Sim.S.auto = e.target.checked; if (Sim.S.auto) { say('AI auto-war is on. Countries now pick their own fights.', 2); if (!ui.speed) setSpeed(ui.last); } else say('AI auto-war is off. Nobody starts a war but you.', 2); };
let owed = 0, last = 0, spent = 0;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(250, t - last); last = t; if (ui.speed && !$('#ask').open) { owed += dt * ui.speed * 4 / 1000; const t0 = performance.now(); while (owed >= 1) { Sim.tick(); owed--; if (performance.now() - t0 > 14) { owed = Math.min(owed, 1); break; } } spent = spent * .95 + (performance.now() - t0) * .05; } // a slow computer gets slower days, not a frozen page
  View.frame(t); hud(t); captions(t);
}

// ================================================================ the date, the phase and the leaders
const warById = id => Sim.wars.find(w => w.id === id), weight = w => [...w.a, ...w.b].reduce((s, c) => s + Sim.power(Sim.C[c]), 0);
function focus() { let w = warById(ui.focus); if (w && ui.pinned || !w && ui.after && performance.now() < ui.after.until) return w; const top = Sim.wars.reduce((a, b) => !a || weight(b) > weight(a) ? b : a, null); if (!w || weight(top) > weight(w) * 1.4) { w = top; ui.focus = w ? w.id : 0; ui.pinned = false; ui.after = null; } return w; }
let hot = { day: -9, text: '' };
function phase(w) {
  if (w.a.length + w.b.length > 6) { // a coalition war is wherever most of the battles are
    const day = Sim.S.t / 3 | 0; if (day === hot.day && hot.id === w.id) return hot.text; const n = new Map(); for (const x of Sim.S.battles.values()) n.set(Sim.owner[x.cell], (n.get(Sim.owner[x.cell]) || 0) + 1); const top = [...n].sort((p, q) => q[1] - p[1])[0]; hot = { day, id: w.id, text: top ? 'The fight for ' + Sim.nameOf(top[0]) : 'Armies take up position' }; return hot.text;
  }
  const [a, b] = w.lead, A = Sim.C[a], B = Sim.C[b], p = B.sur || 0, q = A.sur || 0, n = Sim.nameOf; if (B.out || A.out) return 'The war goes on without ' + n(B.out ? b : a); if (q > p + .12) return q > .6 ? 'The collapse of ' + n(a) : 'The counter-offensive into ' + n(a); if (p > .75) return 'The collapse of ' + n(b); if (p > .4) return 'The fight for ' + Sim.place(Sim.capCell[b]); if (p > .1 || Sim.S.t - w.t0 > 25) return 'The campaign in ' + n(b); return 'The invasion of ' + n(b); }
const bust = () => { const t = document.createElement('template'); t.innerHTML = '<svg viewBox="0 0 100 106" aria-hidden="true"><path d="M7 106c1-25 13-37 31-41l1-6c-7-6-11-15-11-27C28 16 37 7 50 7s22 9 22 25c0 12-4 21-11 27l1 6c18 4 30 16 31 41z"/><path d="M38 65l12 15 12-15M50 80v26" fill="none"/></svg>'; return t.content.firstChild; };
const card = (c, mark) => el('button', { className: 'card' + (mark ? ' out' : ''), style: `--c:${COUNTRIES[c].color}`, title: `Open ${name(c)}`, onclick: () => select(c, true) }, ui.pics[c] ? el('img', { src: ui.pics[c], alt: '' }) : [flag(c, 'back'), bust()], el('span', { className: 'land' }, flag(c), name(c)), el('span', { className: 'who' }, COUNTRIES[c].leader), el('span', { className: 'bar' }, el('i')), mark && el('span', { className: 'stamp', textContent: mark }));
let hudAt = -1, cardKey = '', slowAt = 0;
function hud(t) {
  const { S, wars, C } = Sim; if (t > slowAt) { slowAt = t + 500; drawTime(); refreshTab(); View.keepOut = ['#hud', '#cards'].map(s => $(s).getBoundingClientRect()).map(b => [b.left, b.top, b.right, b.bottom]); if (t > saveAt && S.t !== savedAt) store(); $('#auto').checked = S.auto; }
  const w = focus(), end = !w && ui.after, lead = w ? w.lead : end ? end.lead : null, now = S.t + ':' + (w ? w.id : 0); if (hudAt !== now) { hudAt = now; $('#hud .day').textContent = stamp(S.t); $('#hud .hour').textContent = String(Math.round(S.t % 1 * 24)).padStart(2, '0') + ':00'; $('#hud .war').textContent = w ? w.name + (wars.length > 1 ? `, and ${wars.length - 1} more` : '') : S.t ? 'The world is at peace' : 'The world today'; $('#hud .phase').textContent = w ? phase(w) : ''; }
  const marks = lead ? lead.map(c => C[c].out ? 'DEFEATED' : '') : [], key = lead ? lead.join() + marks + Object.keys(ui.pics) : ''; if (key !== cardKey) { cardKey = key; const box = $('#cards'); box.hidden = !lead; page.classList.toggle('calm', !lead); if (lead) box.replaceChildren(card(lead[0], marks[0]), el('b', { textContent: 'VS' }), card(lead[1], marks[1])); }
  if (lead) document.querySelectorAll('#cards .bar i').forEach((n, i) => { n.style.width = Math.round((C[lead[i]].out ? 1 : C[lead[i]].sur || 0) * 100) + '%'; });
}

// ================================================================ captions and news
let queue = [], until = 0, hide = 0;
function say(text, big = 1) { queue.push({ text, big, t: performance.now() }); }
function captions(t) { const box = $('#caption'); if (t < until) return; if (!queue.length) { if (t > hide) box.classList.remove('on'); return; } queue = queue.filter(q => t - q.t < 2500 + 1500 * q.big); const q = queue.reduce((m, q) => !m || q.big >= m.big ? q : m, null); if (!q) return; queue = queue.filter(x => x.big >= q.big && x !== q); box.textContent = q.text; box.classList.add('on'); until = t + cl(1500 + q.text.length * 30, 2300, 5000) * (queue.length > 2 ? .6 : 1); hide = until + 2500; }
Sim.on(e => {
  if (e.big || Sim.wars.length === 1 && e.type !== 'op') say(e.big > 1 ? `${dayMonth(e.t)}: ${e.text}` : e.text, e.big); if (INK[e.type]) { ui.marks.push({ t: e.t, type: e.type, text: e.text, cell: e.cell }); if (ui.marks.length > 400) ui.marks.splice(0, 100); }
  const w = warById(ui.focus); if ((e.type === 'capit' || e.type === 'peace') && !w && ui.focus && lastLead) { ui.after = { lead: lastLead, until: performance.now() + 9000 }; } if (w) lastLead = w.lead.slice();
});
let lastLead = null;
const room = () => { if (ui.clean) return [0, 0, 0, 0]; const p = $('#panel').getBoundingClientRect(); return innerWidth <= 720 ? [100, 0, innerHeight - p.top, 0] : [0, ui.tab ? innerWidth - p.left : 0, innerHeight - $('#bar').getBoundingClientRect().top, 90]; }; // edges covered by menus
function goTo(cell, z = 1.6) { if (cell >= 0) View.fly(Sim.cx[cell], Sim.cy[cell], Math.max(z, Math.min(View.cam.z, 3)), 900, room()); }
const show = w => View.frameCells(theatre(...w.lead), { inset: room() });

// ================================================================ timeline
const line = $('#time canvas'), pen = line.getContext('2d'), INK = { war: '#ff5a4d', nuke: '#ffb347', capit: '#ffffff', victory: '#ffffff', peace: '#8fd3ff', annex: '#ffffff', capital: '#ff9d94' };
const span = () => Math.max(45, Sim.S.t * 1.04);
function drawTime() {
  const w = line.clientWidth, h = line.clientHeight, r = Math.min(2, devicePixelRatio || 1); if (!w || ui.clean) return; if (line.width !== Math.round(w * r) || line.height !== Math.round(h * r)) { line.width = Math.round(w * r); line.height = Math.round(h * r); } pen.setTransform(r, 0, 0, r, 0, 0); pen.clearRect(0, 0, w, h); const T = span(), y = h - 11, X = t => 6 + t / T * (w - 12);
  pen.fillStyle = '#3a3f4c'; pen.fillRect(6, y - 2, w - 12, 4); pen.fillStyle = '#f3f2ee'; pen.fillRect(6, y - 2, X(Sim.S.t) - 6, 4); pen.font = '600 13px Archivo, Arial, sans-serif'; pen.textBaseline = 'middle'; const day = (w - 12) / T, step = [1, 2, 3, 6, 12, 24, 60].find(m => m * 30.4 * day > 64) || 120; let free = -9;
  for (let m = 0; m < 1200; m += step) { const d = new Date(ui.start[0], ui.start[1] + m, 1), t = Math.round((d - dateAt(0)) / 864e5); if (t > T) break; if (t < 0) continue; const s = MONTHS[d.getMonth()].slice(0, 3) + (d.getMonth() === 0 || step >= 12 ? ' ' + d.getFullYear() : ''), x = X(t), tw = pen.measureText(s).width; pen.fillStyle = '#6a7080'; pen.fillRect(x, y - 6, 1, 12); if (x > free && x + tw < w && h > 28) { pen.fillStyle = '#b3b6c1'; pen.fillText(s, x, y - 18); free = x + tw + 14; } }
  for (const m of ui.marks) { const x = X(m.t); pen.fillStyle = INK[m.type] || '#c9ccd6'; pen.beginPath(); pen.moveTo(x, y - 6); pen.lineTo(x + 5, y); pen.lineTo(x, y + 6); pen.lineTo(x - 5, y); pen.closePath(); pen.fill(); pen.strokeStyle = '#15171d'; pen.lineWidth = 1; pen.stroke(); }
}
const markAt = e => { const b = line.getBoundingClientRect(), T = span(), x = e.clientX - b.left; let best = null, d = 11; for (const m of ui.marks) { const q = Math.abs(6 + m.t / T * (b.width - 12) - x); if (q < d) { d = q; best = m; } } return best; };
$('#time').onpointermove = e => { const m = markAt(e); m ? tip(`${dayMonth(m.t)}: ${m.text}`, e.clientX, e.clientY - 44) : tip(); }; $('#time').onpointerleave = () => tip(); $('#time').onclick = e => { const m = markAt(e); if (m) { goTo(m.cell); say(`${dayMonth(m.t)}: ${m.text}`, 3); } };
function tip(text, x, y, c) { const n = $('#tip'); n.hidden = !text; if (!text) return; n.replaceChildren(...(c >= 0 ? [flag(c)] : []), text); const w = n.offsetWidth; n.style.transform = `translate(${cl(x, 8, Math.max(8, innerWidth - w - 8))}px,${cl(y, 8, innerHeight - 40)}px)`; }

// ================================================================ small dialogs
function ask(title, text, options) { const d = $('#ask'); d.replaceChildren(el('h2', { textContent: title }), text && el('p', { textContent: text }), el('div', { className: 'col' }, options.map(([label, fn, main]) => el('button', { textContent: label, className: main ? 'go' : '', onclick: () => { d.close(); fn && fn(); } })))); d.showModal(); }
let noteTimer = 0; function hint(text, ...more) { const h = $('#hint'); clearTimeout(noteTimer); h.hidden = !text; if (text) h.replaceChildren(el('p', { textContent: text }), ...more); }
function note(text) { hint(text); noteTimer = setTimeout(toolHint, 4200); }
function choose(text, ok, done) { // click a country on the map, or take it from the list
  ui.pick = { ok, done }; const list = el('select', { 'aria-label': 'Choose a country', onchange: e => picked(+e.target.value) }, el('option', { textContent: 'or pick from the list', value: -1 }), byName.filter(ok).map(c => el('option', { value: c, textContent: name(c) }))); hint(text, list, el('button', { textContent: 'Cancel', onclick: unpick }));
}
function unpick() { ui.pick = null; toolHint(); }
function picked(c) { const p = ui.pick; if (!p || c < 0) return; if (!p.ok(c)) { return; } unpick(); p.done(c); }

// ================================================================ what the player can do
function remember() { try { ui.past.push([Sim.save(), ui.marks.length]); if (ui.past.length > 12) ui.past.shift(); } catch { /* undo is a convenience */ } $('#undo').disabled = !ui.past.length; }
function undo() { const p = ui.past.pop(); $('#undo').disabled = !ui.past.length; if (!p) return; const auto = Sim.S.auto; Sim.load(p[0]); Sim.S.auto = auto; ui.marks.length = Math.min(ui.marks.length, p[1]); ui.after = null; hudAt = -1; View.select(Sim.C[View.selected]?.alive ? View.selected : -1); openTab(ui.tab, true); note('Undone.'); }
const alive = c => Sim.C[c].alive && !Sim.C[c].out;
function theatre(a, b) { // the ground a war between these two will be fought over
  const A = [], B = []; Sim.ctrl.forEach((c, i) => { if (c === a) A.push(i); else if (c === b) B.push(i); }); const [s, l, cap] = A.length < B.length ? [A, B, Sim.capCell[a]] : [B, A, Sim.capCell[b]], r = Math.max(260, ...s.map(i => Sim.dist(i, cap))); const foe = Sim.ctrl[l[0]], edge = s.filter(i => Sim.nbs[i].some(j => Sim.ctrl[j] === foe)), near = l.filter(edge.length ? i => edge.some(j => Sim.dist(i, j) < r * .3) : i => Sim.dist(i, cap) < r * 1.35); return s.filter(i => Sim.dist(i, cap) < 2600).concat(near);
}
function openWar(a, b, allies) { const w = Sim.declareWar(a, b, { allies }); if (w) { ui.focus = w.id; ui.pinned = true; lastLead = w.lead.slice(); ui.after = null; } return w; }
function startWar(a, b, allies, film) {
  remember(); const w = openWar(a, b, allies); if (!w) { ui.past.pop(); return note('Those two cannot go to war right now.'); }
  if (film && ui.film) intro(a, b, w).then(() => { show(w); if (!ui.speed) setSpeed(ui.last); }); else { show(w); if (!ui.speed) setSpeed(ui.last); } return w;
}
function worldWar() { const w = startWar(idx('RUS'), idx('USA'), true, false); if (!w) return; for (const c of 'CHN PRK IRN BLR CUB VEN SYR'.split(' ')) Sim.join(w, idx(c), 0, true); for (const c of 'JPN KOR AUS NZL TWN ISR UKR IND PHL'.split(' ')) Sim.join(w, idx(c), 1, true); w.name = 'World War III'; View.fly(...View.project(48, 38), 0); say('World War III begins.', 3); }
function warWith(a) { choose(`Click the country that ${Sim.nameOf(a)} should attack`, c => c !== a && alive(c) && !Sim.isH(a, c), b => { const A = Sim.alliesOf(a).filter(x => x !== b), B = Sim.alliesOf(b).filter(x => x !== a), few = L => L.length ? L.slice(0, 4).map(name).join(', ') + (L.length > 4 ? ` and ${L.length - 4} more` : '') : 'nobody'; ask(`${name(a)} attacks ${name(b)}`, `Allies of ${name(a)}: ${few(A)}. Allies of ${name(b)}: ${few(B)}.`, [['Only these two fight', () => startWar(a, b, false), 1], ['Everyone brings their allies', () => startWar(a, b, true)], ['Cancel']]); }); }
function peaceFor(a) { const foes = byName.filter(c => Sim.isH(a, c)), end = b => ask(`Peace between ${name(a)} and ${name(b)}`, 'What happens to the land each side has taken?', [['Everyone keeps what they hold', () => { remember(); Sim.peace(a, b, 'keep'); }, 1], ['Go back to the old borders', () => { remember(); Sim.peace(a, b, 'white'); }], ['Cancel']]); foes.length === 1 ? end(foes[0]) : choose(`Click the enemy ${Sim.nameOf(a)} should make peace with`, c => foes.includes(c), end); }
function closeWar(w) { ask(`End the ${w.name}`, 'What happens to the land each side has taken?', [['Everyone keeps what they hold', () => { remember(); Sim.endWar(w, 'keep'); }, 1], ['Go back to the old borders', () => { remember(); Sim.endWar(w, 'white'); }], ['Cancel']]); }

function walk(pts) { const out = []; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[Math.min(i + 1, pts.length - 1)], dx = dxw(x1 - x0), n = Math.max(1, Math.ceil(Math.hypot(dx, y1 - y0) / 60)); for (let j = 0; j < n; j++) { const c = View.cellAt(x0 + dx * j / n, y0 + (y1 - y0) * j / n); if (c >= 0 && out[out.length - 1] !== c) out.push(c); } } return out; }
function strike(pts) { // an arrow drawn on the map becomes an order, and a war if there was none
  const cells = walk(pts); if (cells.length < 2) return note('Draw the arrow from a country into its target.'); const c = Sim.ctrl[cells[0]], end = Sim.ctrl[cells[cells.length - 1]]; if (end === c) return note('End the arrow inside another country.'); if (Sim.isF(c, end)) return note(`${name(end)} fights on the same side.`);
  const path = [cells[0]]; let shore = -1; for (const q of cells.slice(1)) { const p = path[path.length - 1]; if (Sim.nbs[p].includes(q)) { path.push(q); continue; } const r = Sim.route(p, q, () => 1, 500); if (r && r.length < 16) path.push(...r); else { shore = cells.slice(cells.indexOf(q)).find(i => Sim.ctrl[i] !== c && !Sim.isF(c, Sim.ctrl[i])) ?? q; break; } }
  remember(); for (const f of new Set((shore >= 0 ? [shore] : path).map(i => Sim.ctrl[i]))) if (f !== c && !Sim.isF(c, f) && !Sim.isH(c, f)) openWar(c, f);
  const op = shore >= 0 ? Sim.naval(c, shore, { user: true, base: cells[0] }) : Sim.arrow(c, path, { user: true }); if (!op) return note(shore >= 0 ? `${name(c)} has no port or fleet that can get there.` : `${name(c)} has no free divisions near that border.`); note(ui.speed ? `${op.name} is under way.` : `${op.name} is ready. Press play to start it.`);
}
function hold(pts) { const cells = walk(pts); if (cells.length < 2) return note('Drag along the ground you want held.'); const c = Sim.ctrl[cells[0]]; if (!Sim.C[c].nw) return note(`${name(c)} is at peace. Front lines need a war.`); remember(); note(Sim.line(c, cells, true) ? `${name(c)} moves up to hold that line.` : `${name(c)} has no divisions free for that line.`); }
function paint(under) { const c = View.selected, cells = [...new Set(under.map(i => Sim.cellProv[i]))].flatMap(p => provCells.get(p)).filter(i => Sim.ctrl[i] !== c || Sim.owner[i] !== c); if (cells.length) Sim.give(c, cells); }
function launch(cell) { const c = View.selected; if (cell < 0) return; if (c < 0 || Sim.C[c].nukes < 1) return toolHint(); remember(); const d = Sim.ctrl[cell]; if (d !== c && !Sim.isH(c, d)) openWar(c, d); Sim.nuke(c, cell); toolHint(); }

// ================================================================ tools and the pointer
const TOOLS = [['move', 'Select', 'V'], ['attack', 'Attack', 'A'], ['line', 'Front line', 'F'], ['annex', 'Annex', 'X'], ['nuke', 'Nuke', 'N']];
$('#tools').append(...TOOLS.map(([k, label, key]) => el('button', { 'data-k': k, title: `${label} (${key})`, 'aria-pressed': k === 'move', onclick: () => setTool(k) }, icon(k), label)), el('button', { id: 'undo', title: 'Undo (Ctrl+Z)', disabled: true, onclick: undo }, icon('undo'), 'Undo'));
function setTool(k) { ui.tool = k; ui.pick = null; View.sketch = null; for (const b of $('#tools').children) if (b.dataset.k) b.setAttribute('aria-pressed', b.dataset.k === k); gl.classList.toggle('draw', k !== 'move'); toolHint(); }
function toolHint() {
  if (ui.pick) return; const c = View.selected, swap = t => el('button', { textContent: t, onclick: () => choose(ui.tool === 'nuke' ? 'Click the country that launches' : 'Click the country that takes the land', x => ui.tool === 'nuke' ? Sim.C[x].nukes > 0 : true, x => { select(x); toolHint(); }) });
  if (ui.tool === 'attack') hint('Drag from a country into its target. Across water it becomes a naval invasion.'); else if (ui.tool === 'line') hint('Drag along the ground a country at war should hold.');
  else if (ui.tool === 'annex') c < 0 ? hint('Which country takes the land?', swap('Choose')) : hint(`Drag over land to give it to ${Sim.nameOf(c)}.`, swap('Change')); else if (ui.tool === 'nuke') c < 0 || Sim.C[c].nukes < 1 ? hint(c < 0 ? 'Which country launches?' : `${name(c)} has no warheads left.`, swap('Choose')) : hint(`Click a target. ${name(c)} has ${fmt(Sim.C[c].nukes)} warheads.`, swap('Change')); else hint('');
}
const fingers = new Map(); let act = '', moved = 0, pinch = null;
const spot = e => { const b = gl.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }, two = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 }; };
gl.onpointerdown = e => {
  gl.setPointerCapture(e.pointerId); const p = spot(e); fingers.set(e.pointerId, p); tip(); if (fingers.size === 2) { act = 'pinch'; pinch = two(); View.sketch = null; return; } if (fingers.size > 2) return; moved = 0; const draw = !ui.pick && !ui.clean && e.button === 0 && ui.tool !== 'move';
  if (!draw) { act = 'pan'; gl.classList.add('held'); return; } act = ui.tool; const m = View.toMap(...p); if (act === 'attack' || act === 'line') View.sketch = { kind: act === 'attack' ? 'arrow' : 'line', pts: [m] }; else if (act === 'annex' && View.selected >= 0) { remember(); brush(p); }
};
function brush(p) { const to = View.toMap(...p), from = View.sketch ? View.sketch.pts[0] : to; View.sketch = { kind: 'brush', pts: [to], r: 15, ink: View.RGB[View.selected] }; paint(walk([from, to])); View.dirty(); }
gl.onpointermove = e => {
  const p = spot(e), q = fingers.get(e.pointerId); wake(); if (!q) { if (e.pointerType === 'mouse') hoverAt(p, e); return; } fingers.set(e.pointerId, p);
  if (act === 'pinch' && fingers.size === 2) { const n = two(); View.pan(n.x - pinch.x, n.y - pinch.y); View.zoomAt(n.x, n.y, n.d / pinch.d); pinch = n; return; } moved += Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (act === 'pan') View.pan(p[0] - q[0], p[1] - q[1]); else if (act === 'annex') { if (View.selected >= 0) brush(p); } else if (View.sketch) { const L = View.sketch.pts, a = View.screen(...L[L.length - 1]); if (Math.hypot(a[0] - p[0], a[1] - p[1]) > 16) { L.push(View.toMap(...p)); View.dirty(); } }
};
const lift = e => {
  if (!fingers.delete(e.pointerId)) return; gl.classList.remove('held'); if (act === 'pinch') { if (!fingers.size) act = ''; return; } const p = spot(e), was = act, s = View.sketch; act = ''; View.sketch = null; View.dirty(); if (e.type === 'pointercancel') return;
  if (was === 'pan') { if (moved < 7) click(View.pick(...p)); } else if (was === 'nuke') launch(View.pick(...p)); else if (was === 'annex') { if (View.selected < 0) { const cell = View.pick(...p); if (cell >= 0) { select(Sim.ctrl[cell]); toolHint(); } } } else if (s) { s.pts.push(View.toMap(...p)); (was === 'attack' ? strike : hold)(s.pts); }
};
gl.onpointerup = gl.onpointercancel = lift; gl.oncontextmenu = e => e.preventDefault(); gl.onpointerleave = () => { View.hover(-1); tip(); };
gl.onwheel = e => { e.preventDefault(); View.zoomAt(...spot(e), Math.exp(-cl(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .01 : .0017))); };
function hoverAt(p, e) { if (ui.clean) return; const i = View.pick(...p), c = i < 0 ? -1 : Sim.ctrl[i]; View.hover(c); if (c < 0) return tip(); const o = Sim.owner[i], where = Sim.provName(i); tip((where === name(c) ? '' : where + ', ') + name(c) + (o !== c ? `, taken from ${Sim.nameOf(o)}` : ''), e.clientX + 14, e.clientY + 16, c); }
function click(cell) { const c = cell < 0 ? -1 : Sim.ctrl[cell]; if (ui.pick) return picked(c); if (ui.clean) return; if (c < 0) { select(-1); if (ui.tab === 'country') openTab(''); } else select(c, true); }
function select(c, open) { View.select(c); if (open) openTab('country', true); else if (ui.tab === 'country') openTab('country', true); if (ui.tool === 'annex' || ui.tool === 'nuke') toolHint(); }

addEventListener('click', e => { if (e.detail && e.target.closest('#tools button, #bar button, #cards button')) gl.focus({ preventScroll: true }); }); // so Space keeps meaning pause after a mouse click
let idle = 0; function wake() { if (!ui.clean) return; page.classList.remove('idle'); $('#back').classList.add('on'); clearTimeout(idle); idle = setTimeout(() => { $('#back').classList.remove('on'); page.classList.add('idle'); }, 1800); }
function setClean(v) { ui.clean = v; page.classList.toggle('clean', v); $('#back').classList.remove('on'); View.select(v ? -1 : View.selected); View.hover(-1); if (v) { setTool('move'); openTab(''); wake(); Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => {}); } else if (document.fullscreenElement) document.exitFullscreen(); }
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && ui.clean) setClean(false); }); // Esc leaves both
if (window !== top || !/^(localhost)?$|\.github\.io$/.test(location.hostname)) page.classList.add('framed'); // claude.ai puts its comment button in the bottom right corner
$('#clean').onclick = () => setClean(true); $('#back').onclick = () => setClean(false);
addEventListener('keydown', e => {
  if ($('#ask').open || !$('#start').hidden) return; const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox', k = e.key.toLowerCase(); if (k === 'escape') { if (!$('#intro').hidden) return $('#intro').click(); if (ui.pick) return unpick(); if (ui.clean) return setClean(false); if (ui.tool !== 'move') return setTool('move'); return openTab(''); } if (typing) return;
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return undo(); } if (e.ctrlKey || e.metaKey || e.altKey) return; const t = TOOLS.find(t => t[2].toLowerCase() === k);
  if (k === ' ' && e.target.tagName !== 'BUTTON' && e.target.type !== 'checkbox') { e.preventDefault(); setSpeed(ui.speed ? 0 : ui.last); } else if (k === '1' || k === '2' || k === '5') setSpeed(+k); else if (k === 'h') setClean(!ui.clean); else if (t && !ui.clean) setTool(t[0]);
  else if (e.target === gl) { const d = { arrowleft: [90, 0], arrowright: [-90, 0], arrowup: [0, 90], arrowdown: [0, -90] }[k], r = gl.getBoundingClientRect(); if (d) { e.preventDefault(); View.pan(...d); } else if (k === '+' || k === '=' || k === '-') View.zoomAt(r.width / 2, r.height / 2, k === '-' ? 1 / 1.3 : 1.3); else if (k === 'enter') click(View.pick(r.width / 2, r.height / 2)); }
});

// ================================================================ side panel
const TABS = { country: 'Country', wars: 'Wars', news: 'News', more: 'More' }; let live = null; // live: refreshes the open tab
$('#tabs').append(...Object.entries(TABS).map(([k, t]) => el('button', { 'data-k': k, textContent: t, 'aria-expanded': false, 'aria-controls': 'body', onclick: () => openTab(ui.tab === k ? '' : k) })));
function openTab(k, again) { if (k === ui.tab && !again) return; const same = k === ui.tab, box = $('#body'), at = same ? box.scrollTop : 0; ui.tab = k; for (const b of $('#tabs').children) b.setAttribute('aria-expanded', b.dataset.k === k); page.classList.toggle('open', !!k); box.hidden = !k; live = null; if (!k) return box.replaceChildren(); box.replaceChildren(...{ country: countryTab, wars: warsTab, news: newsTab, more: moreTab }[k]()); box.scrollTop = at; }
const refreshTab = () => { if (live && ui.tab) live(); };
const jump = (label, value, go) => el('select', { 'aria-label': label, onchange: e => go(+e.target.value) }, el('option', { value: -1, textContent: 'Find a country' }), byName.map(c => el('option', { value: c, textContent: name(c), selected: c === value })));
const STATS = [['act', 'Active troops'], ['pool', 'Trained reserves'], ['air', 'Combat aircraft'], ['ships', 'Warships'], ['nukes', 'Nuclear warheads'], ['bud', 'Military budget ($bn)'], ['gdp', 'Economy, GDP ($bn)'], ['ind', 'Factory output ($bn)'], ['tech', 'Technology (0 to 100)'], ['stab', 'Stability (0 to 100)']];
function countryTab() {
  const c = View.selected, find = jump('Find a country', c, x => { if (x < 0) return; select(x, true); goTo(Sim.capCell[x], 1); }); if (c < 0) return [el('p', { className: 'dim', textContent: 'Click a country on the map, or find it here.' }), el('div', { className: 'row' }, find)];
  const k = COUNTRIES[c], S = Sim.C[c], head = el('div', { className: 'top' }, flag(c), el('div', {}, el('h2', { textContent: k.name }), el('p', { className: 'dim', textContent: `${k.title} ${k.leader}` }), el('p', { className: 'dim', textContent: `${k.pop >= 10 ? Math.round(k.pop) : k.pop} million people` }))), state = el('p', { className: 'warn', style: 'margin-top:10px' }), fill = el('i'), meter = el('div', { hidden: true }, el('div', { className: 'meter' }, fill), el('p', { className: 'dim' }));
  const act = (t, fn, props = {}) => el('button', { textContent: t, onclick: fn, ...props }), stance = el('div', { className: 'seg wide' }, ['auto', 'attack', 'hold'].map(s => el('button', { style: 'flex:1', textContent: { auto: 'Decide itself', attack: 'All-out', hold: 'Only defend' }[s], 'data-s': s, onclick: () => { remember(); Sim.setStance(c, s); refreshTab(); } })));
  const war = act('Declare war', () => warWith(c), { className: 'go' }), peace = act('Make peace', () => peaceFor(c)), ally = act('Form alliance', () => choose(`Click a new ally for ${Sim.nameOf(c)}`, x => x !== c && alive(x) && !Sim.allied(c, x), x => { remember(); Sim.ally(c, x); openTab('country', true); })), annex = act('Annex a country', () => choose(`Click the country ${Sim.nameOf(c)} should annex`, x => x !== c && Sim.C[x].alive, x => { remember(); Sim.annex(c, x); openTab('country', true); }));
  const back = act('Restore old borders', () => { remember(); Sim.restore(c); openTab('country', true); }), acts = S.alive ? el('div', { className: 'acts' }, war, peace, ally, annex, act('Raise forces 25%', () => { remember(); Sim.setStat(c, 'act', Math.round(Sim.C[c].act * 1.25) + 1000); refreshTab(); }), back) : el('div', { className: 'acts' }, act('Bring this country back', () => { remember(); Sim.restore(c); openTab('country', true); }, { className: 'go wide' }));
  const rows = STATS.map(([key, label]) => { const input = el('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', id: 'stat-' + key, onchange: e => { const v = parseFloat(e.target.value); if (!(v >= 0)) { e.target.value = Math.round(Sim.C[c][key]); return; } remember(); Sim.setStat(c, key, v); toolHint(); } }); return [key, input, el('label', { className: 'stat' }, el('span', { textContent: label }), input)]; });
  const pacts = el('div'), order = el('div', {}, el('h3', { textContent: 'Orders for the army' }), stance), file = el('label', { className: 'file' }, ui.pics[c] ? 'Change the picture' : 'Add a leader picture', el('input', { type: 'file', accept: 'image/*', id: 'leader-picture', onchange: e => portrait(c, e.target.files[0]) })); let pactKey = null;
  live = () => {
    const S = Sim.C[c], foes = byName.filter(x => Sim.isH(c, x)); state.textContent = !S.alive ? 'This country no longer exists.' : S.out ? 'Capitulated.' : foes.length ? `At war with ${foes.slice(0, 3).map(Sim.nameOf).join(', ')}${foes.length > 3 ? ` and ${foes.length - 3} more` : ''}` : ''; state.hidden = !state.textContent; meter.hidden = !S.nw && !S.loss; fill.style.width = Math.round((S.sur || 0) * 100) + '%'; meter.lastChild.textContent = `${Math.round((S.sur || 0) * 100)}% of the way to surrender, ${fmt(S.loss)} lost`;
    peace.disabled = !foes.length; war.disabled = !alive(c); order.hidden = !S.nw; for (const b of stance.children) b.setAttribute('aria-pressed', b.dataset.s === S.stance); for (const [key, input] of rows) if (document.activeElement !== input) { const v = S[key]; input.value = v >= 100 || Number.isInteger(v) ? Math.round(v) : +v.toFixed(v < 1 ? 3 : 1); }
    const mine = Sim.pacts.filter(p => p.m.includes(c)), pk = mine.map(p => p.id + ':' + p.m.length).join(); if (pk !== pactKey) { pactKey = pk; pacts.replaceChildren(...(mine.length ? [el('h3', { textContent: 'Alliances' }), ...mine.map(p => el('div', { className: 'stat' }, el('span', { textContent: `${p.name} (${p.m.length})`, title: p.m.map(name).join(', ') }), act('Leave', () => { remember(); Sim.leavePact(p.id, c); refreshTab(); })))] : [])); }
  }; live(); return [find, el('div', { style: 'height:14px' }), head, state, meter, acts, order, el('h3', { textContent: 'Strength (change any number)' }), ...rows.map(r => r[2]), pacts, el('h3', { textContent: 'Leader card' }), file];
}
function portrait(c, f) { if (!f) return; const url = URL.createObjectURL(f), img = new Image(); img.onload = () => { const k = document.createElement('canvas'), s = Math.max(232 / img.width, 248 / img.height); k.width = 232; k.height = 248; k.getContext('2d').drawImage(img, (232 - img.width * s) / 2, (248 - img.height * s) / 3, img.width * s, img.height * s); ui.pics[c] = k.toDataURL('image/jpeg', .85); URL.revokeObjectURL(url); cardKey = ''; store(); openTab('country', true); }; img.onerror = () => { URL.revokeObjectURL(url); note('That file is not a picture this browser can open.'); }; img.src = url; }
function warsTab() {
  const box = el('div'); let key = null, nodes = new Map(); const side = L => { const lead = L[0], fl = el('div', { className: 'flags' }, L.slice(0, 8).map(c => flag(c)), L.length > 8 && el('span', { className: 'dim', textContent: '+' + (L.length - 8) })), text = el('p'), fill = el('i'); return { L, node: el('div', { className: 'side' }, fl, el('div', {}, text, el('div', { className: 'meter' }, fill))), text, fill, lead }; };
  live = () => {
    const k = Sim.wars.map(w => [w.id, w.a, w.b, w.name].join(':')).join('|'); if (k !== key) { key = k; nodes = new Map(); box.replaceChildren(...(Sim.wars.length ? Sim.wars.map(w => { const a = side(w.a), b = side(w.b), days = el('p', { className: 'dim' }); nodes.set(w, { a, b, days }); return el('div', { className: 'war' }, el('h2', { textContent: w.name }), days, a.node, b.node, el('div', { className: 'row' }, el('button', { textContent: 'Watch', onclick: () => { ui.focus = w.id; ui.pinned = true; lastLead = w.lead.slice(); show(w); } }), el('button', { textContent: 'End this war', onclick: () => closeWar(w) }))); }) : [el('p', { className: 'dim', textContent: 'No wars right now. Start one, or switch on AI auto-war.' }), el('div', { className: 'row' }, el('button', { className: 'go', textContent: 'Start a war', onclick: openStart }))])); }
    for (const [w, n] of nodes) { n.days.textContent = `Day ${Math.max(1, Math.ceil(Sim.S.t - w.t0))}`; for (const s of [n.a, n.b]) { let men = 0, loss = 0, sur = 0; for (const c of s.L) { const k = Sim.C[c]; if (k.nw) men += k.act; loss += k.loss; } sur = Sim.C[s.lead].out ? 1 : Sim.C[s.lead].sur || 0; s.text.textContent = `${short(men)} troops, ${short(loss)} lost`; s.fill.style.width = Math.round(sur * 100) + '%'; s.fill.parentNode.title = `${Math.round(sur * 100)}% of the way to surrender`; } }
  }; live(); return [box];
}
function newsTab() {
  const list = el('ol'), empty = el('p', { className: 'dim', textContent: 'Nothing has happened yet.' }); let top = 0; const item = e => el('li', {}, el('button', { onclick: () => goTo(e.cell) }, el('time', { textContent: dayMonth(e.t).replace(/ (\w{3})\w*/, ' $1') }), el('span', { className: 'b' + Math.min(2, e.big), textContent: e.text })));
  live = () => { const fresh = Sim.S.news.filter(e => e.id > top); if (fresh.length) { top = fresh[fresh.length - 1].id; list.prepend(...fresh.slice(-120).reverse().map(item)); while (list.children.length > 160) list.lastChild.remove(); } empty.hidden = list.children.length > 0; }; live(); return [empty, list];
}
function moreTab() {
  const box = (id, text, get, set) => el('label', { className: 'switch' }, el('input', { type: 'checkbox', role: 'switch', id, checked: get(), onchange: e => { set(e.target.checked); View.recolor(); store(); } }), text);
  return [box('opt-grey', 'Grey out countries at peace', () => View.opt.grey, v => { View.opt.grey = v; }), box('opt-units', 'Show divisions', () => View.opt.units, v => { View.opt.units = v; }), box('opt-names', 'Show names and cities', () => View.opt.names, v => { View.opt.names = v; }), box('opt-film', 'Title card when a war starts', () => ui.film, v => { ui.film = v; }),
    el('div', { className: 'acts' }, el('button', { className: 'go wide', textContent: 'Start a war', onclick: openStart }), el('button', { className: 'wide', textContent: 'Reset the world to today', onclick: () => ask('Reset the world?', 'Every war, border change and edited number goes back to how things stand today.', [['Reset', () => { reset(); openStart(); }, 1], ['Cancel']]) })),
    el('h3', { textContent: 'Keys' }), el('p', { className: 'dim', textContent: 'Space plays and pauses. 1, 2 and 5 set the speed. V, A, F, X and N pick a tool. Ctrl+Z undoes. H hides the menus for recording. With a tool selected, drag with the right mouse button or two fingers to move the map.' }),
    el('h3', { textContent: 'About the numbers' }), el('p', { className: 'dim', textContent: 'Figures are approximate and meant for play. Economy: IMF 2026. Military budgets: SIPRI 2025. Troops: IISS. Warheads: Federation of American Scientists 2026. Aircraft and ships: IISS 2020. Industry, population and stability: World Bank. Leaders and equipment tables: Wikipedia, December 2026. The front line in Ukraine is a rough late-2026 position. Borders: Natural Earth, which shows who controls land in practice. Flags: flag-icons (MIT).' })];
}

// ================================================================ start screen and title card
const PRESETS = [['RUS', 'UKR'], ['CHN', 'TWN'], ['USA', 'IRN'], ['IND', 'PAK'], ['PRK', 'KOR'], ['TUR', 'GRC'], ['DZA', 'MAR'], ['RUS', 'POL', 'Russia vs NATO']];
let duel = [idx('RUS'), idx('POL')], withAllies = false;
function openStart() {
  const box = $('#start'), pick = (i, label) => { const f = el('div'), put = () => f.replaceChildren(flag(duel[i])), s = el('select', { id: 'duel-' + i, 'aria-label': label, onchange: e => { duel[i] = +e.target.value; put(); } }, byName.filter(alive).map(c => el('option', { value: c, textContent: name(c), selected: c === duel[i] }))); put(); return el('label', { className: 'pick' }, f, el('span', { className: 'l', textContent: label }), s); };
  for (const i of [0, 1]) if (!alive(duel[i])) duel[i] = byName.find(c => alive(c) && c !== duel[1 - i]); const go = () => { if (duel[0] === duel[1]) return note('Pick two different countries.'); shut(); startWar(...duel, withAllies, true); };
  const saved = !Sim.S.t && !Sim.wars.length && peek(); box.replaceChildren(el('div', {}, el('h1', { textContent: 'War map simulator' }), el('p', { textContent: 'The world as it stands today, with real armies and borders. Start any war you like, or let the AI run the world.' }),
    el('div', { className: 'versus' }, pick(0, 'Attacker'), el('b', { textContent: 'VS' }), pick(1, 'Defender')), el('div', { className: 'chips' }, PRESETS.map(([a, b, t]) => el('button', { textContent: t || `${name(idx(a))} vs ${name(idx(b))}`, onclick: () => { shut(); startWar(idx(a), idx(b), !!t, true); } })), el('button', { textContent: 'World War III', onclick: () => { shut(); worldWar(); } })),
    el('label', { className: 'switch' }, el('input', { type: 'checkbox', role: 'switch', id: 'with-allies', checked: withAllies, onchange: e => { withAllies = e.target.checked; } }), 'Bring in allies on both sides'), el('div', { className: 'row' }, el('button', { className: 'go', textContent: 'Start this war', onclick: go }), el('button', { textContent: 'AI auto-war', onclick: () => { shut(); $('#auto').checked = true; $('#auto').onchange({ target: $('#auto') }); View.fly(...View.project(35, 32), 0); } })),
    el('div', { className: 'row' }, el('button', { textContent: Sim.S.t || Sim.wars.length ? 'Back to the map' : 'Just open the map', onclick: shut }), saved && el('button', { textContent: 'Continue last game', onclick: () => { shut(); resume(saved); } })))); setSpeed(0); openTab(''); page.classList.add('starting'); box.hidden = false; box.scrollTop = 0;
}
function shut() { page.classList.remove('starting'); $('#start').hidden = true; gl.focus({ preventScroll: true }); }
function intro(a, b, w) { // the opening shot: two leaders, one title
  return new Promise(done => { const box = $('#intro'), n = Sim.nameOf(b); box.replaceChildren(card(a), el('div', { className: 'mid' }, el('p', { textContent: 'The war for' }), el('h2', { textContent: n.replace(/^the /, '') }), el('small', { textContent: `From ${dayMonth(Sim.S.t)} ${dateAt(Sim.S.t).getFullYear()}` }), el('b', { textContent: 'VS' })), card(b)); for (const x of box.querySelectorAll('button')) x.tabIndex = -1; box.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on'))); let over = false; const end = () => { if (over) return; over = true; box.classList.remove('on'); setTimeout(() => { box.hidden = true; }, 520); done(); }; box.onclick = end; setTimeout(end, 3000); });
}

// ================================================================ saving
const KEY = 'war-map-1'; let saveAt = 0, savedAt = 0;
const state = () => ({ sim: Sim.save(), ui: { start: ui.start, focus: ui.focus, marks: ui.marks, film: ui.film, pics: ui.pics, opt: View.opt } });
function store() { saveAt = performance.now() + 15000; savedAt = Sim.S.t; if (!Sim.S.t && !Sim.wars.length && !Object.keys(ui.pics).length) return; try { localStorage.setItem(KEY, JSON.stringify(state())); } catch { /* storage may be full or blocked; the game still runs */ } }
function peek() { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && d.sim ? d : null; } catch { return null; } }
function resume(d) { try { Sim.load(d.sim); } catch { return note('The saved game could not be opened.'); } Object.assign(ui, { start: d.ui.start, focus: d.ui.focus, marks: d.ui.marks || [], film: d.ui.film !== false, pics: d.ui.pics || {} }); Object.assign(View.opt, d.ui.opt); hudAt = -1; cardKey = ''; const w = focus(); if (w) { lastLead = w.lead.slice(); show(w); } View.recolor(); }
function reset() { Sim.init(); Object.assign(ui, { marks: [], past: [], focus: 0, after: null, start: (d => [d.getFullYear(), d.getMonth(), d.getDate()])(new Date()) }); lastLead = null; queue = []; until = hide = 0; hudAt = -1; $('#undo').disabled = true; View.select(-1); View.recolor(); setSpeed(0); try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } }
document.addEventListener('visibilitychange', () => { if (document.hidden) store(); });

function begin(d) { setSpeed(0); if (d && d.sim) resume(d); page.classList.add('ready'); $('#boot').hidden = true; if (!d || !d.sim) openStart(); requestAnimationFrame(t => { last = t; loop(t); }); }
window.claude?.hot?.snapshot?.(state); window.claude?.hot?.ready ? window.claude.hot.ready(begin) : begin(window.claude?.hot?.data ?? {});
globalThis.UI = { ui, get spent() { return spent; } };
})();
