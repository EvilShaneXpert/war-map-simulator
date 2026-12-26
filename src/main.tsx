import { createRoot } from 'react-dom/client';
import './style.css';
import { flagsReady } from './engine/flags.ts';
import { newGame } from './engine/SimulationEngine.ts';
import { listen } from './input.ts';
import * as map from './engine/MapRenderer.ts';
import { bump, home, loadOptions, packed, resume, run, ui } from './store.ts';
import { TODAY } from './components/travel.tsx';
import { App } from './components/HUD.tsx';

const $ = (id: string) => document.getElementById(id)!;
if (window !== top || !/^(localhost)?$|\.github\.io$/.test(location.hostname)) document.body.classList.add('framed'); // claude.ai puts its comment button in the bottom right corner
type Kept = { game?: string }; const hot = (window as { claude?: { hot?: { data?: Kept; snapshot?(f: () => Kept): void; ready?(f: (d: Kept) => void): void } } }).claude?.hot, begin = (d: Kept) => { if (d?.game) resume(d.game); }; // a new version of the claude.ai page reloads it; this carries the game across
(async () => {
  await flagsReady(); newGame(TODAY); await map.mount($('map')); ui.open = innerWidth > 1000; home(); listen($('tip'), $('ring')); loadOptions();
  ui.loaded = true; createRoot($('root')).render(<App />); requestAnimationFrame(run); $('boot').hidden = true; bump(); hot?.snapshot?.(() => ui.travel ? {} : { game: packed() }); hot?.ready ? hot.ready(begin) : begin(hot?.data ?? {});
})().catch(e => { console.error(e); $('boot').textContent = 'The map could not start. It needs a browser with WebGL 2 switched on, such as a current Chrome, Edge, Firefox or Safari.'; });
