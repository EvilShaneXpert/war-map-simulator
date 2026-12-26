// The state of a running game, and the small questions everything else asks about it. No page code in here, so tests can run whole wars in Node.
import { N, cityNow, cityOf, cl, nbs, place } from './geo.ts';
import { CODES, idx, toDate, yearOf, type Nation } from '../data/worldData.ts';

export const DT = .25, MAX = 320, SPARE = CODES.length; // one tick is six hours; the slots from SPARE on are for rebels and nations made in play
export const TDEF = [1, 1.15, 1.45, 1.05, 1.25], TMOVE = [1, .8, .5, .85, .55]; // plains, hills, mountains, desert, jungle

export interface Unit { id: number; c: number; n: number; k: number; men: number; max: number; org: number; ent: number; sup: number; cell: number; path: number[]; to: number; tgt: number; prog: number; op: number; sea: number; led?: boolean; home?: number; hold?: number; dead?: number; /** the ally that sent it, when it serves under somebody else's command */ from?: number }
export interface Area { id: number; n: number; v: number; src: boolean; port: boolean; front: number; boats?: boolean }
export interface Bloc { mem: number[]; join: Int32Array; list: Area[]; own: number; foe: number; seaOk: boolean }
export interface Country extends Nation {
  i: number; act0: number; pool: number; loss: number; alive: boolean; out: boolean; nw: number; nu: number; n0: number; num: number; per: number; mob: number; mor: number; q: number; am: number; thr: number; push: number;
  lost: number; sur: number; ratio: number; fell: number; back: number; stance: 'auto' | 'attack' | 'hold'; fleet: 'auto' | 'blockade' | 'guard'; agg: number; inf: number; cool: number; said: number; home: number; bloc: Bloc | null;
  /** the country it obeys, -1 for none */ lord: number; /** will to fight broken by nuclear strikes, on the scale of land lost */ shock: number; /** the colour it wears in war, a place in HUES of camps.ts, -1 at peace */ hue: number;
  /** war exhaustion 0-100, share of trade cut off by enemy fleets, calm it returns to, average unrest, the country it rose against, the country it wants to join, the land value it is judged by after a fall, its natural capital, made in play, how often it has been overrun */
  exh: number; blk: number; choked: boolean; stab0: number; heat: number; loss1: number; rebel: number; cause: number; claim: number; seat: number; made: boolean; falls: number;
  /** aircraft and ships by kind, as in arms: what its staff wants to have, and what was lost in action; enemy aircraft and ships it destroyed; orders at its factories and yards */ arms0: number[]; gone: number[]; kills: [number, number]; queue: Order[];
  /** share of aircraft and ships fit for action, worth of its ships beside the average of their kind, what a billion of its budget keeps going, share of industry bombed out, aircraft that flew lately */ ready: number; hull: number; thrift: number; bomb: number; tired: number;
  /** orders to the air force, and where the player wants it to strike until when */ sky: 'auto' | 'attack' | 'guard'; aim: number; aimT: number; /** divisions by kind as the player set them, null: up to the staff */ divs: number[] | null;
}
/** Something being built: which kind, how many are left, work done on them. */
export interface Order { k: number; n: number; p: number }
export interface War { id: number; name: string; a: number[]; b: number[]; lead: [number, number]; t0: number; cap: number; hot: number; rebel?: boolean; dug?: boolean; cells?: number[]; /** allies who stay out of it may send troops */ aid?: boolean; /** the side that is beaten, while the peace conference has yet to meet */ over?: number }
export interface Pact { id: number; name: string; m: number[]; made?: boolean }
export interface Op { id: number; kind: 'arrow' | 'line' | 'naval'; c: number; name: string; user: boolean; t0: number; last: number; dead?: boolean; done?: number; path: number[]; base: number; k: number; group: number; cells: number[]; all: number[]; prio: Set<number>; port: number; target: number; pts: [number, number][]; km: number; prog: number; stage: 'gather' | 'sail' | 'land'; quiet?: boolean }
export interface Pocket { id: number; t0: number; told: boolean; n0: number; men0: number; n: number; men: number; c: number; by: number; x: number; y: number; cell: number; cells: number[]; used: boolean }
export interface Battle { t0: number; t: number; a: number; d: number; cell: number; r: number; dir: number }
export interface Riot { cell: number; t: number; big: number; by: number }
export type Job = 'port' | 'guard' | 'hunt' | 'blockade' | 'escort' | 'go';
/** Warships that sail together. x, y: where they are on the map; way: points with the distance to each, run: how much of it is behind them; aim: the fleet it hunts, the operation it covers or the harbour it watches; org: how fit it is to fight; rest: until when nobody can catch it. */
export interface Fleet { id: number; c: number; name: string; ships: number[]; full: number; x: number; y: number; port: number; job: Job; aim: number; way: [number, number, number][]; run: number; org: number; rest: number; user?: boolean; fight?: number }
/** A stretch of sky that is fought over: raids close to each other in place and time. n: aircraft sent, lost: shot down, attacker first. */
export interface AirBattle { id: number; name: string; a: number; d: number; cell: number; x: number; y: number; t0: number; t: number; raids: number; n: [number, number]; lost: [number, number]; hit: number; told?: boolean }
/** Two groups of ships in action. fleets: who takes part, lost: ships by kind, attacker first; won: the side that keeps the sea. */
export interface SeaBattle { id: number; name: string; a: number; d: number; x: number; y: number; t0: number; t: number; fleets: [number[], number[]]; n: [number, number]; lost: [number[], number[]]; end?: number; won?: number }
/** Troops on their way to an ally. */
export interface Aid { id: number; a: number; b: number; men: number; n: number; t0: number; t: number; from: number; to: number }
export interface News { id: number; t: number; type: string; text: string; cell: number; who: number[]; big: number; n?: number; war?: number }

/** Everything that is a plain value or a list that gets replaced. Per-cell tables follow below and are changed in place. */
export const G = {
  seed: 1, date0: 20260101, t: 0, day: 0, eid: 0, uid: 0, wid: 0, oid: 0, pid: 0, auto: false, revolts: true, tension: 0, lastWar: -99, reply: null as { t: number; a: number; b: number } | null, dirty: true, stale: false, year: 2026,
  news: [] as News[], pockets: [] as Pocket[], battles: new Map<number, Battle>(), nukes: [] as { cell: number; t: number }[], riots: [] as Riot[], majors: [] as number[],
  units: [] as Unit[], wars: [] as War[], pacts: [] as Pact[], ops: [] as Op[], front: [] as number[], changed: [-1] as number[],
  fid: 0, fleets: [] as Fleet[], skies: [] as AirBattle[], seas: [] as SeaBattle[], aid: [] as Aid[], // fid: the last number given to a fleet, a battle or a transport
  era: { march: 1, mech: 1, dig: .5, digging: .03, guard: 1, unit: 1 }
};
export const C: Country[] = [];
export const owner = new Int16Array(N), ctrl = new Int16Array(N), owner0 = new Int16Array(N), core = new Int16Array(N), rest = new Uint8Array(N), colony = new Uint8Array(N), value = new Float32Array(N), unrest = new Float32Array(N), since = new Float32Array(N);
export const pop = new Float32Array(N), gdp = new Float32Array(N), ind = new Float32Array(N), town = new Float32Array(N), fort = new Float32Array(N), works = new Uint8Array(N), rad = new Float32Array(N), capOf = new Int16Array(N).fill(-1);
export const at: Unit[][] = Array.from({ length: N }, () => []), frontOf = new Uint8Array(N), need = new Float32Array(N), cellsBy = new Int32Array(MAX), ownsBy = new Int32Array(MAX);
export const hostile = new Uint8Array(MAX * MAX), friend = new Uint8Array(MAX * MAX), opinion = new Float32Array(MAX * MAX);

// ---------- chance, always the same for the same seed
export const rnd = () => { G.seed |= 0; G.seed = G.seed + 0x6D2B79F5 | 0; let t = Math.imul(G.seed ^ G.seed >>> 15, 1 | G.seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const pick = <T>(a: T[]): T => a[rnd() * a.length | 0];

// ---------- questions
export const isH = (a: number, b: number) => hostile[a * MAX + b] === 1, isF = (a: number, b: number) => friend[a * MAX + b] === 1;
/** An overlord and its puppets stand together. */
const bound = (a: number, b: number) => a !== b && (C[a].lord === b || C[b].lord === a || C[a].lord >= 0 && C[a].lord === C[b].lord);
export const puppets = (c: number) => C.filter(x => x.lord === c && x.alive && !x.out).map(x => x.i);
export const allied = (a: number, b: number) => bound(a, b) || G.pacts.some(p => p.m.includes(a) && p.m.includes(b));
export const fights = (c: number) => C[c].alive && !C[c].out;
export const alliesOf = (c: number) => [...new Set([...G.pacts.filter(p => p.m.includes(c)).flatMap(p => p.m), ...C.filter(x => bound(c, x.i)).map(x => x.i)])].filter(x => x !== c && fights(x));
export const warsOf = (c: number) => G.wars.filter(w => w.a.includes(c) || w.b.includes(c));
export const sideOf = (w: War, c: number): number => w.a.includes(c) ? 0 : w.b.includes(c) ? 1 : -1;
export const quality = (c: Country) => (.3 + c.tech / 100 * 1.3) * (.8 + c.stab / 100 * .4);
export const power = (c: Country) => (c.act + .35 * Math.min(c.pool, 1.5e6)) * quality(c) * (1 + Math.log10(1 + c.bud) / 4) / 1e4 + c.air * .06;
export const setOpinion = (a: number, b: number, v: number) => { opinion[a * MAX + b] = opinion[b * MAX + a] = cl(v, -100, 100); };
export const sinceStart = (t: number) => { const d = toDate(G.date0); d.setUTCDate(d.getUTCDate() + Math.floor(t)); return d; }, today = () => sinceStart(G.t);
export const yearNow = () => yearOf(G.date0) + G.t / 365.25;
export const cellsHeld = (c: number) => { const L: number[] = []; for (let i = 0; i < N; i++) if (ctrl[i] === c) L.push(i); return L; };

// ---------- names in sentences
const THE = /\b(Empire|Union|Kingdom|States|Republic|Raj|Reich|Islands|Emirates|Netherlands|Philippines|Bahamas|Gambia|Maldives|Congo|Country|Comoros)\b(?!.*\bof\b.*\bof\b)/;
export const nm = (c: number) => (THE.test(C[c].name) && !/^(The |Democratic Kampuchea|Congo-)/.test(C[c].name) ? 'the ' : '') + C[c].name, adj = (c: number) => C[c].adj;
export const seatOf = (c: number) => C[c].capCity >= 0 ? cityNow[C[c].capCity] : C[c].cap >= 0 ? place(C[c].cap) : '';
export const up = (t: string) => t.slice(0, 1).toUpperCase() + t.slice(1);
export const andList = (L: string[]) => L.join(', ').replace(/, ([^,]*)$/, ' and $1'), nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/** A number as people write it: "1,500,000", "500k", "1.5 million". unit: what is being counted in, so "30m" counted in millions is 30. */
export function amount(text: string, unit = 1) { const m = /^([\d.,\s]+)(k|th|m|b|t)?[a-z]*$/i.exec(text.trim()); return m ? parseFloat(m[1].replace(/[,\s]/g, '')) * (m[2] ? ({ k: 1e3, th: 1e3, m: 1e6, b: 1e9, t: 1e12 } as Record<string, number>)[m[2].toLowerCase()] / unit : 1) : NaN; }

// ---------- news
type Listener = (e: News) => void; const listeners: Listener[] = []; export const onNews = (f: Listener) => { listeners.push(f); };
export function emit(type: string, text: string, x: Partial<News> = {}) { const e: News = { id: ++G.eid, t: G.t, type, text: up(text), cell: -1, who: [], big: 0, ...x }; G.news.push(e); if (G.news.length > 500) G.news.splice(0, 100); for (const f of listeners) f(e); return e; }

// ---------- losses
/** Troops lost in action count for the country they came from. */
export const hurt = (u: Unit, men: number) => { C[u.from ?? u.c].loss += men; };

// ---------- land changes hands
/** What share of a country's economy went to whom since the last settlement, and what is left of it. forces.ts moves aircraft, ships and money after it. */
export const flow = new Map<number, number>(), left = new Map<number, number>();
export function setCtrl(i: number, c: number) { const was = ctrl[i]; if (was === c) return; cellsBy[was]--; cellsBy[c]++; ctrl[i] = c; since[i] = G.t; G.changed.push(i); }
/** A treaty moves people, economy and part of the army along with the land. */
export function setOwner(i: number, c: number) {
  const was = owner[i]; if (was === c) return; const A = C[was], B = C[c], k = A.gdp > 0 ? cl(gdp[i] / A.gdp, 0, 1) : 0, men = A.act0 * k * .5, res = A.pool * k * .5; ownsBy[was]--; ownsBy[c]++; owner[i] = c; since[i] = G.t; G.changed.push(i);
  const of = left.get(was) ?? 1, key = was * MAX + c; flow.set(key, (flow.get(key) || 0) + of * k); left.set(was, of * (1 - k));
  A.pop -= pop[i]; B.pop += pop[i]; A.gdp -= gdp[i]; B.gdp += gdp[i]; A.ind -= ind[i]; B.ind += ind[i]; A.act0 -= men; B.act0 += men; A.pool -= res; B.pool += res;
}
export function setCapital(c: number, cell: number) { const k = C[c]; if (k.cap >= 0 && capOf[k.cap] === c) { capOf[k.cap] = -1; value[k.cap] -= 7; } k.cap = cell; k.capCity = cell >= 0 ? cityOf[cell] : -1; if (cell >= 0) { capOf[cell] = c; value[cell] += 7; } }
/** The most important place a country still holds. */
export const bestCell = (c: number, among?: number[]) => { let b = -1, s = -1; const look = (i: number) => { if (ctrl[i] === c && value[i] + pop[i] > s) { s = value[i] + pop[i]; b = i; } }; if (among) among.forEach(look); else for (let i = 0; i < N; i++) look(i); return b; };

// ---------- loyalty
/** Whom the people of a cell would rather belong to, or -1 when they accept the present holder. */
export const dream = (i: number) => { const h = ctrl[i], c = core[i], o = owner0[i]; return h === c ? -1 : h === o || colony[i] ? c : o; };
/** How much they want it, 0 to 100. Resentment over lost home ground fades once a treaty has settled it. */
export function wish(i: number) { const d = dream(i); if (d < 0) return 0; const s = d === core[i] && (ctrl[i] === owner0[i] || colony[i]) ? rest[i] : owner[i] === ctrl[i] ? 58 * Math.max(.3, 1 - (G.t - since[i]) / 2900) : 58; return isF(ctrl[i], d) ? s * .2 : s; }
export const nbUnits = (i: number) => { let n = at[i].length * 2; for (const j of nbs[i]) n += at[j].length; return n; };
export { idx, place };
