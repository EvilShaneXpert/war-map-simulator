// Run inside the page: clicks through every control and reports what failed.
(async () => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], wait = ms => new Promise(r => setTimeout(r, ms)), drawn = async () => { for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r)); }, bad = [], ok = (v, name) => { if (!v) bad.push(name); };
  const btn = (box, t) => { const b = $$(box + ' button').find(b => b.textContent.trim() === t); if (!b) bad.push('no button: ' + t); return b || { click() {} }; };
  const I = Sim.idx, tab = k => { const b = $(`#tabs [data-k=${k}]`); if (b.getAttribute('aria-expanded') !== 'true') b.click(); }, errs = []; addEventListener('error', e => errs.push(e.message));
  localStorage.clear(); if (!$('#start').hidden) btn('#start', 'Just open the map').click(); await wait(50);
  ok($('#start').hidden && !document.body.classList.contains('starting'), 'start screen closes');
  // country panel
  View.select(I('FRA')); tab('country'); $('#tabs [data-k=country]').click(); $('#tabs [data-k=country]').click(); await wait(50);
  ok($('#body h2')?.textContent === 'France', 'country panel shows France: ' + $('#body h2')?.textContent);
  const act = $('#stat-act'), was = Sim.C[I('FRA')].act; act.value = '500000'; act.dispatchEvent(new Event('change')); ok(Sim.C[I('FRA')].act === 500000, 'edit troops');
  act.value = '-5'; act.dispatchEvent(new Event('change')); ok(Sim.C[I('FRA')].act === 500000, 'refuse negative troops');
  $('#undo').click(); await wait(50); ok(Sim.C[I('FRA')].act === was, 'undo stat edit');
  View.select(I('FRA')); $('#tabs [data-k=country]').click(); $('#tabs [data-k=country]').click(); await wait(50);
  btn('#body', 'Raise forces 25%').click(); ok(Sim.C[I('FRA')].act > was, 'raise forces');
  // declare war through the list and the dialog
  btn('#body', 'Declare war').click(); await wait(20); let list = $('#hint select'); ok(list, 'target list appears'); if (list) { list.value = I('ESP'); list.dispatchEvent(new Event('change')); } await wait(20);
  ok($('#ask').open, 'ally question opens'); btn('#ask', 'Only these two fight').click(); await wait(50); ok(Sim.wars.length === 1 && Sim.isH(I('FRA'), I('ESP')), 'war France Spain'); ok(UI.ui.speed > 0, 'starts playing'); ok(!Sim.allied(I('FRA'), I('ESP')), 'pacts between them end');
  $('#play').click(); ok(UI.ui.speed === 0, 'pause'); for (let i = 0; i < 40; i++) Sim.tick(); await wait(500); await drawn();
  ok(!$('#cards').hidden && $$('#cards .card').length === 2, 'leader cards'); ok(/France–Spain War/.test($('#hud .war').textContent), 'war title: ' + $('#hud .war').textContent);
  tab('country'); await wait(50); btn('#body', 'All-out').click(); ok(Sim.C[I('FRA')].stance === 'attack', 'stance');
  // peace, both kinds
  btn('#body', 'Make peace').click(); await wait(20); btn('#ask', 'Go back to the old borders').click(); await wait(50); ok(!Sim.wars.length, 'peace ends war'); ok(Sim.ctrl.every((c, i) => Sim.startOwner[i] !== I('FRA') && Sim.startOwner[i] !== I('ESP') || c === Sim.startOwner[i]), 'old borders back');
  // alliance and leaving it
  View.select(I('BRA')); $('#tabs [data-k=country]').click(); $('#tabs [data-k=country]').click(); await wait(50); btn('#body', 'Form alliance').click(); await wait(20); list = $('#hint select'); list.value = I('ARG'); list.dispatchEvent(new Event('change')); await wait(50); ok(Sim.allied(I('BRA'), I('ARG')), 'alliance');
  btn('#body', 'Leave').click(); await wait(50); ok(!Sim.allied(I('BRA'), I('ARG')), 'leave alliance');
  btn('#body', 'Annex a country').click(); await wait(20); list = $('#hint select'); list.value = I('URY'); list.dispatchEvent(new Event('change')); await wait(50); ok(!Sim.C[I('URY')].alive, 'annex Uruguay');
  View.select(I('URY')); $('#tabs [data-k=country]').click(); $('#tabs [data-k=country]').click(); await wait(50); btn('#body', 'Bring this country back').click(); await wait(50); ok(Sim.C[I('URY')].alive && Sim.cellsBy[I('URY')] > 0, 'restore Uruguay');
  // wars tab, world war
  tab('wars'); await wait(50); btn('#body', 'Start a war').click(); await wait(50); ok(!$('#start').hidden, 'start screen reopens'); btn('#start', 'World War III').click(); await wait(300); ok(Sim.wars.length === 1 && Sim.wars[0].a.length + Sim.wars[0].b.length > 40, 'world war sides: ' + (Sim.wars[0] && [Sim.wars[0].a.length, Sim.wars[0].b.length]));
  $('#play').click(); const T = []; for (let i = 0; i < 240; i++) { const t = performance.now(); Sim.tick(); T.push(performance.now() - t); } T.sort((a, b) => a - b); const F = []; for (let i = 0; i < 40; i++) { const t = performance.now(); View.frame(t); F.push(performance.now() - t); } F.sort((a, b) => a - b);
  tab('wars'); await wait(500); await drawn(); ok($$('#body .war').length === Sim.wars.length, 'wars listed'); tab('news'); await wait(500); await drawn(); ok($$('#body li').length > 5, 'news listed'); const n0 = $$('#body li').length; $('#body li button').click(); await wait(50); ok(View.busy, 'news click flies there');
  tab('more'); await wait(50); $('#opt-grey').click(); await wait(100); ok(View.opt.grey, 'grey option'); $('#opt-grey').click(); $('#opt-units').click(); ok(!View.opt.units, 'units option'); $('#opt-units').click(); $('#opt-names').click(); ok(!View.opt.names, 'names option'); $('#opt-names').click();
  // keys
  const key = (k, o = {}) => dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...o })); const kd = (k, o) => $('#gl').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
  kd('h'); ok(document.body.classList.contains('clean'), 'H hides menus'); kd('h'); ok(!document.body.classList.contains('clean'), 'H shows menus'); kd('a'); ok(UI.ui.tool === 'attack', 'A picks attack'); kd('Escape'); ok(UI.ui.tool === 'move', 'Escape goes back'); kd(' '); ok(UI.ui.speed > 0, 'space plays'); kd(' '); ok(UI.ui.speed === 0, 'space pauses'); kd('5'); ok(UI.ui.speed === 5, '5 sets speed'); kd(' ');
  const z = View.cam.z; kd('+'); ok(View.cam.z > z, 'plus zooms');
  // save, reload state, reset
  const t1 = Sim.S.t; document.dispatchEvent(new Event('visibilitychange')); await wait(1200); const keep = localStorage.getItem('war-map-1');
  tab('more'); await wait(50); btn('#body', 'Reset the world to today').click(); await wait(20); btn('#ask', 'Reset').click(); await wait(100); ok(Sim.S.t === 0 && !Sim.wars.length, 'reset'); ok(!$('#start').hidden, 'start screen after reset'); btn('#start', 'Just open the map').click();
  return JSON.stringify({ bad, errs, tick: [T[120], T[228], T[239]].map(v => +v.toFixed(1)), frame: [F[20], F[38]].map(v => +v.toFixed(1)), units: Sim.units.length, saved: keep ? (keep.length / 1024 | 0) + ' KB' : 'not yet', t1, n0 });
})()
