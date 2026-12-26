// Mouse, touch and keys on the map.
import { cl, provName } from './engine/geo.ts';
import { C, ctrl, nm, owner } from './engine/state.ts';
import { stake } from './engine/TreatySystem.ts';
import * as camera from './engine/camera.ts';
import * as map from './engine/MapRenderer.ts';
import { flagUrl } from './engine/flags.ts';
import { edge } from './engine/camps.ts';
import { doing, fleetOf, ships } from './engine/seawar.ts';
import { fleetAt } from './engine/warships.ts';
import { mean } from './engine/politics.ts';
import { WIDE, bump, click, endCard, hold, openTravel, paint, pickStates, promise, set, setClean, setMode, setSpeed, setTool, stateOf, strike, toggle, ui, undo, type Tool } from './store.ts';

export const KEYS: Partial<Record<Tool, string>> = { select: 'V', attack: 'A', line: 'D', raid: 'B', sail: 'F', war: 'W', ally: 'L', give: 'X', riot: 'R', found: 'C', nuke: 'N' };
const DRAWS = new Set<Tool>(['attack', 'line', 'give', 'found']);

export function listen(tip: HTMLElement, ring: HTMLElement) {
  const el = map.canvas, fingers = new Map<number, [number, number]>(); let act: '' | 'pan' | 'pinch' | 'draw' = '', moved = 0, pinch = { x: 0, y: 0, d: 1 }, from: [number, number] = [0, 0], on = true, ink = -1, fresh = true, swipe = { x: 0, y: 0, t: 0 }, idle = 0;
  const spot = (e: MouseEvent): [number, number] => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }, two = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 }; };
  const drop = () => { map.sketch.pts = []; map.redraw(); };
  const circle = (e: PointerEvent | null) => { ring.hidden = !e || ui.clean || ui.tool !== 'give' || ui.brush.size !== 'wide'; if (e) ring.style.transform = `translate(${e.clientX - WIDE}px,${e.clientY - WIDE}px)`; };
  const hover = (p: [number, number], e: PointerEvent | null) => { // what lies under the mouse
    circle(e);
    const f = e && !ui.clean && (ui.tool === 'select' || ui.tool === 'sail') ? fleetOf(fleetAt(...p)) : undefined, i = !e || ui.clean || f ? -1 : map.pick(...p); map.hover(ui.tool === 'attack' || ui.tool === 'line' ? -1 : i); if (i < 0 && !f || !e) { tip.hidden = true; return; }
    const show = (flag: string, name: string, more: string) => { tip.hidden = false; (tip.children[0] as HTMLImageElement).src = flagUrl(flag); tip.children[1].textContent = name; tip.children[2].textContent = more; tip.style.transform = `translate(${cl(e.clientX + 16, 8, innerWidth - tip.offsetWidth - 8)}px,${cl(e.clientY + 18, 8, innerHeight - tip.offsetHeight - 8)}px)`; }; if (f) return show(C[f.c].flag, `${f.name}, ${ships(f)} ship${ships(f) > 1 ? 's' : ''}`, doing(f));
    const c = ctrl[i], o = owner[i], where = provName(i), u = mean(stateOf(i)); show(C[c].flag, where === C[c].name || ui.table ? where : `${where}, ${C[c].name}`, ui.table ? !stake(ui.table, i) ? 'not part of this war' : ui.table.to[i] >= 0 ? `goes to ${nm(ui.table.to[i])}` : o !== c ? `from ${nm(o)}, held by ${nm(c)}` : `belongs to ${nm(o)}` : [o !== c ? `taken from ${nm(o)}` : '', u > 45 || map.opt.mode === 'unrest' ? `unrest ${Math.round(u)}%` : ''].filter(Boolean).join(', '));
  };
  const wake = () => { if (!ui.clean) return; document.body.classList.remove('idle'); clearTimeout(idle); idle = window.setTimeout(() => ui.clean && document.body.classList.add('idle'), 1600); };

  el.onpointerdown = e => {
    el.setPointerCapture(e.pointerId); const p = spot(e); fingers.set(e.pointerId, p); tip.hidden = true; if (fingers.size === 2) { act = 'pinch'; pinch = two(); drop(); return; } if (fingers.size > 2) return; moved = 0; swipe = { x: 0, y: 0, t: performance.now() }; if (ui.menu) set({ menu: false });
    const cell = map.pick(...p); if (e.button || ui.clean || ui.travel || (ui.table ? cell < 0 || !stake(ui.table, cell) : !DRAWS.has(ui.tool) || ui.tool === 'give' && ui.from < 0 && cell < 0)) { act = 'pan'; el.classList.add('held'); camera.release(0, 0); return; }
    act = 'draw'; from = camera.toMap(...p); fresh = true; if (ui.table) { promise(from, from, true); return; } if (ui.tool === 'attack' || ui.tool === 'line') { const c = cell >= 0 ? ctrl[cell] : -1; Object.assign(map.sketch, { kind: ui.tool === 'attack' ? 'arrow' : 'line', pts: [from], ink: edge(Math.max(0, c)) }); } else if (ui.tool === 'give') { circle(e); ink = ui.from >= 0 ? ui.from : ctrl[cell]; if (ui.from >= 0 && paint(ink, from, from, true)) fresh = false; } else { on = cell < 0 || !ui.chosen.has(cell); if (cell >= 0) pickStates([cell], on); }
  };
  el.onpointermove = e => {
    const p = spot(e), q = fingers.get(e.pointerId); wake(); if (!q) { if (e.pointerType === 'mouse') hover(p, e); return; } fingers.set(e.pointerId, p); if (act === 'pinch' && fingers.size === 2) { const n = two(); camera.pan(n.x - pinch.x, n.y - pinch.y); camera.zoomAt(n.x, n.y, n.d / pinch.d, true); pinch = n; return; }
    const dx = p[0] - q[0], dy = p[1] - q[1]; moved += Math.hypot(dx, dy); if (act === 'pan') { const t = performance.now(), dt = Math.max(1, t - swipe.t); swipe = { x: swipe.x * .6 + dx / dt * .4, y: swipe.y * .6 + dy / dt * .4, t }; camera.pan(dx, dy); return; } if (act !== 'draw') return; const to = camera.toMap(...p);
    if (ui.table) promise(from, to, false); else if (ui.tool === 'give') { circle(e); if (moved > 6 && paint(ink, from, to, fresh)) fresh = false; } else if (ui.tool === 'found') { const cell = map.pick(...p); if (cell >= 0 && ui.chosen.has(cell) !== on) pickStates([cell], on); } else { const L = map.sketch.pts; if (!L.length) return; const a = camera.toScreen(...L[L.length - 1]); if (Math.hypot(a[0] - p[0], a[1] - p[1]) > 16) { L.push(to); map.redraw(); } return; } from = to;
  };
  el.onpointerup = el.onpointercancel = e => {
    if (!fingers.delete(e.pointerId)) return; el.classList.remove('held'); if (act === 'pinch') { if (!fingers.size) act = ''; return; } const p = spot(e), was = act; act = ''; if (e.type === 'pointercancel') return drop();
    if (e.pointerType !== 'mouse') circle(null); if (was === 'draw' && ui.tool === 'give' && ui.from < 0 && moved < 7) return click(map.pick(...p));
    if (was === 'pan') { if (moved < 7) { if (!ui.travel && !ui.table) click(map.pick(...p), p); } else if (performance.now() - swipe.t < 60) camera.release(swipe.x, swipe.y); } else if (map.sketch.pts.length) { const pts = map.sketch.pts.concat([camera.toMap(...p)]); drop(); (ui.tool === 'attack' ? strike : hold)(pts); } else bump();
  };
  el.onpointerleave = () => hover([0, 0], null); el.oncontextmenu = e => e.preventDefault(); el.ondblclick = e => { if (ui.tool === 'select') camera.zoomAt(...spot(e), 2); };
  el.addEventListener('wheel', e => { e.preventDefault(); camera.zoomAt(...spot(e), Math.exp(-cl(e.deltaY * (e.deltaMode ? 30 : 1), -260, 260) * (e.ctrlKey ? .01 : .0021))); }, { passive: false });

  addEventListener('click', e => { if (e.detail && (e.target as Element).closest?.('.bar button, .rail button')) el.focus({ preventScroll: true }); }); // so Space keeps meaning pause after a mouse click
  addEventListener('keydown', e => {
    const at = e.target as HTMLElement, k = e.key.toLowerCase(), typing = /^(INPUT|SELECT|TEXTAREA)$/.test(at.tagName) && (at as HTMLInputElement).type !== 'checkbox';
    if (k === 'escape') { if (ui.card) endCard(); else if (ui.dialog) set({ dialog: null }); else if (ui.menu) set({ menu: false }); else if (ui.table) return; else if (ui.clean) setClean(false); else if (typing) at.blur(); else if (ui.tool !== 'select') setTool('select'); else if (!ui.travel) set({ open: !ui.open }); return; }
    if (typing || ui.dialog || !ui.loaded) return; if (ui.table && k !== 'z') return; if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (!ui.travel) undo(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (at === el) { const d = ({ arrowleft: [90, 0], arrowright: [-90, 0], arrowup: [0, 90], arrowdown: [0, -90] } as Record<string, [number, number]>)[k]; if (d) { e.preventDefault(); return camera.pan(...d); } if (k === '+' || k === '=' || k === '-') return camera.zoomAt(camera.view.w / 2, camera.view.h / 2, k === '-' ? 1 / 1.35 : 1.35); if (k === 'enter' && !ui.travel) { const m: [number, number] = [camera.view.w / 2, camera.view.h / 2]; return click(map.pick(...m), m); } }
    if (ui.travel) return; if (ui.card) { e.preventDefault(); return endCard(); } if (k === ' ') { if (at.tagName !== 'BUTTON' && at.tagName !== 'INPUT') { e.preventDefault(); toggle(); } return; }
    if ('1250'.includes(k)) return setSpeed(+k || 10); if (k === 'h') return setClean(!ui.clean); if (ui.clean) return; if (k === 't') return openTravel(); if (k === 'm') { const L: map.Mode[] = ['war', 'political', 'unrest', 'terrain']; return setMode(L[(L.indexOf(map.opt.mode) + 1) % 4]); }
    for (const [t, key] of Object.entries(KEYS)) if (key.toLowerCase() === k) { if (t === 'war' && ui.country >= 0) setTool('war', ui.country); else setTool(t as Tool); }
  });
}
