// What aircraft and ships look like from above, nose or bow to the right, in a box from -50 to 50. The map and the panels draw them from the same points.
type P = number[];
const mirror = (p: P) => p.map((v, i) => i & 1 ? -v : v), /** One half of an outline from front to back; the other half is its mirror image. */ sym = (...p: P): P => { const q = p.slice(); for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], -p[i + 1]); return q; };
const both = (...L: P[]) => L.flatMap(p => [p, mirror(p)]), bar = (x0: number, x1: number, y: number, w: number): P => [x0, y - w / 2, x1, y - w / 2, x1, y + w / 2, x0, y + w / 2], oval = (x: number, y: number, rx: number, ry = rx): P => Array.from({ length: 32 }, (_, i) => { const a = (i >> 1) * Math.PI / 8; return i & 1 ? y + ry * Math.sin(a) : x + rx * Math.cos(a); });
/** A gun turret with two barrels; dir is where it points, 1 to the bow. */
const turret = (x: number, r: number, dir: number, long: number): P[] => [oval(x, 0, r), bar(Math.min(x, x + dir * long), Math.max(x, x + dir * long), -r * .42, 1.7), bar(Math.min(x, x + dir * long), Math.max(x, x + dir * long), r * .42, 1.7)];

/** body: polygons filled in one colour, parts: what is drawn on top in a darker one. */
export const CRAFT = {
  fighter: { body: [sym(50, 0, 38, 3.2, 25, 5.4, 15, 9, 3, 13, -13, 38, -21, 38, -20, 13, -28, 11.5, -37, 26, -45, 26, -43, 9.5, -48, 7.5, -48, 0)], parts: [oval(25, 0, 9, 2.7), ...both(bar(-46, -30, 4.4, 4)), ...both([-6, 15, -13, 26, -16, 26, -14, 15])] },
  attacker: { body: [sym(49, 0, 46, 4, 32, 6, 15, 6.4, 12, 46, 7, 49, -3, 49, -7, 45, -8, 6.6, -38, 4.6, -38, 25, -48, 25, -48, 4, -50, 0), ...both(bar(-34, -16, 11, 8.5))], parts: [oval(31, 0, 8, 2.8), ...both(bar(-34, -18, 11, 3.4)), ...both(bar(-3, 13, 20, 3)), ...both(bar(-3, 13, 32, 3))] },
  bomber: { body: [sym(50, 0, 48, 3.6, 40, 5, 19, 5.4, -15, 49, -23, 50, -20, 42, -2, 14, -4, 5, -34, 4, -45, 20, -50, 20, -47, 3.6, -50, 0), ...both(bar(1, 16, 19, 5), bar(-10, 5, 33, 5))], parts: [oval(43, 0, 3, 2.6), bar(-40, 34, 0, 1.5), ...both(bar(-15, 1, 19, 2), bar(-24, -10, 33, 2))] },
  cargo: { body: [sym(48, 0, 46, 5, 38, 8, 15, 8.4, -7, 49, -15, 49, -9, 16, -12, 8, -32, 6, -40, 5, -46, 21, -50, 21, -49, 0), ...both(bar(2, 16, 19, 6), bar(-5, 9, 32, 6))], parts: [oval(41, 0, 3, 4.5), ...both(bar(-9, 2, 19, 2.4), bar(-14, -5, 32, 2.4)), bar(-34, 28, 0, 1.6)] },
  prop: { body: [sym(47, 0, 45, 4.6, 24, 6, 21, 34, 15, 47, 7, 48, 1, 38, -3, 6, -34, 3.2, -37, 17, -45, 16, -47, 3, -50, 0), bar(46.5, 49, 0, 32)], parts: [oval(5, 0, 8, 2.8), ...both(bar(4, 21, 22, 2.4))] },
  heavy: { body: [sym(50, 0, 48, 4.4, 40, 6, 17, 6.4, 9, 49, -3, 50, -9, 7, -36, 4, -38, 22, -48, 21, -48, 3.6, -50, 0), ...both(bar(4, 23, 17, 7), bar(2, 20, 32, 7), bar(23, 25, 17, 15), bar(20, 22, 32, 15))], parts: [oval(43, 0, 4, 3), oval(26, 0, 4, 2.8), oval(-14, 0, 3, 2.6), ...both(bar(-4, 16, 17, 2.4), bar(-3, 14, 32, 2.4))] },
  carrier: { body: [[50, -3.5, 50, 5, 45, 10.5, -44, 10.5, -50, 7.5, -50, -9, -32, -10, -20, -15, 13, -15, 25, -9.5, 46, -8]], parts: [[-15, 5.6, 5, 5.6, 5, 9.8, -15, 9.8], [-46, -1.6, 17, -12.6, 17, -11, -46, 0], [6, .6, 46, -1.2, 46, .3, 6, 2.1], ...[-40, -33, -26].map(x => oval(x, 6.4, 2.4, 1.7)), ...[14, 21, 28].map(x => oval(x, 7, 2.4, 1.7)), oval(-6, -10.6, 2.4, 1.7)] },
  battleship: { body: [sym(50, 0, 41, 3.4, 27, 6.6, 6, 8.2, -28, 8, -43, 5.6, -49, 3, -50, 0)], parts: [...turret(29, 3.8, 1, 13), ...turret(17, 3.8, 1, 12), ...turret(-33, 3.8, -1, 13), sym(9, 0, 7, 3.6, -8, 4.4, -20, 3, -22, 0), ...both(bar(-14, -8, 6.4, 1.8), bar(-3, 3, 6.4, 1.8))] },
  destroyer: { body: [sym(50, 0, 40, 2.9, 24, 5.2, 0, 6.2, -36, 5.8, -48, 4.4, -50, 0)], parts: [oval(31, 0, 2.5), bar(31, 41, 0, 1.6), bar(20, 26, 0, 5), sym(16, 0, 14, 3.6, 3, 3.8, 1, 0), bar(-9, -3, 0, 5), bar(-20, -13, 0, 5), oval(-38, 0, 4.6, 3.4)] },
  frigate: { body: [sym(50, 0, 38, 4.2, 20, 7.4, -8, 8.2, -40, 7.4, -50, 5.4, -50, 0)], parts: [oval(29, 0, 3.2), bar(29, 40, 0, 2), sym(17, 0, 14, 4.8, -4, 5, -7, 0), bar(-19, -11, 0, 6.5), oval(-35, 0, 6.4, 4.6)] },
  submarine: { body: [sym(50, 0, 48, 3.2, 42, 5.2, 12, 5.8, -22, 4.8, -40, 2.4, -44, 9.5, -48, 9.5, -47, 1.8, -50, 0), ...both([26, 5, 22, 10, 18, 10, 18, 5])], parts: [oval(12, 0, 8, 2.4)] },
  transport: { body: [sym(50, 0, 44, 5, 33, 8.6, -44, 8.6, -50, 6.4, -50, 0)], parts: [bar(16, 30, 0, 11), bar(-2, 12, 0, 11), bar(-20, -6, 0, 11), bar(-42, -28, 0, 13)] }
} satisfies Record<string, { body: P[]; parts: P[] }>;
export type Craft = keyof typeof CRAFT;
