// The desktop of the preview (preview/index.html on a page 1512 wide) with companions that live on it as they like, while it snows, and a person whose pointer rests here and there in the
// windows, 5 to 20 seconds each time, moves on with purpose, and clicks in every third rest: for tests of what there is to play with in the snow, and how soon.
//
//   const desk = await previewDesk(['clawd', 'bit'], { seed: 1 });
//   desk.snows({ bottom: false });
//   await desk.lives(4 * MINUTE, () => { ... });      a frame at a time; true from there ends it
//   await desk.close();
import { snowballDesk } from './snowball-desk.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

export const WIDE = 1128, HIGH = 600, FLOOR = 594;
export const BROWSER = { id: 'browser', l: 34, t: 84, r: 598, b: 444, z: 1 }, WRITER = { id: 'writer', l: 620, t: 150, r: 1094, b: 480, z: 2 };
// (The lines of text, the bars and the search box, where they are on the page.)
const inside = (win, kind, name, x1, x2, y, more = {}) => ({ id: `${win.id}:${name}`, ownerId: win.id, kind, x1, x2, y, ...more });
export const SURFACES = [
  ...[BROWSER, WRITER].map(win => inside(win, 'edge', 'top', win.l + 4, win.r - 4, win.t, { weight: 2, sitWeight: 0.6 })),
  inside(BROWSER, 'edge', 'box0', 52, 580, 124, { weight: 4 }), inside(BROWSER, 'edge', 'tb0', 38, 594, 114, { weight: 1.4 }), inside(WRITER, 'edge', 'tb0', 624, 1090, 180, { weight: 1.4 }),
  ...[[BROWSER, 't0.0', 227, 576, 203], [BROWSER, 't1.1', 140, 576, 257], [BROWSER, 't2.0', 508, 576, 361], [WRITER, 't0.0', 826, 1052, 267], [WRITER, 't1.1', 782, 1052, 321]]
    .map(([win, name, x1, x2, y]) => inside(win, 'text', name, x1, x2, y, { weight: 1.1, s: 3 })),
];

export async function previewDesk(who, { seed = 1, every = 50, ...more } = {}) {
  const desk = await snowballDesk(who, { seed: `preview ${seed}`, every, lies: null, snow: false, alive: true, width: WIDE, height: HIGH, size: 3, floor: { y: FLOOR },
    home: { x: WIDE - 96, y: FLOOR, scale: 3, doorX: WIDE - 60 }, surfaces: SURFACES, occluders: [BROWSER, WRITER], ...more });
  const random = randomFrom(seedOf(`pointer ${seed}`)), between = (lo, hi) => lo + random() * (hi - lo);
  let rests = 0;
  desk.windows = { browser: BROWSER, writer: WRITER };
  desk.lives = async (ms, each = () => false) => {
    const end = desk.world.now + ms;
    while (desk.world.now < end) {
      const win = random() < 0.5 ? BROWSER : WRITER, to = { x: between(win.l + 10, win.r - 10), y: between(win.t + 8, win.b - 10) }, from = desk.mouse.at, far = Math.hypot(to.x - from.x, to.y - from.y);
      await desk.mouse.moves([{ ...to, ms: Math.max(120, far / 2) }]);
      const clicks = ++rests % 3 === 0 ? desk.world.now + between(500, 2500) : Infinity;
      let clicked = false;
      for (const until = Math.min(end, desk.world.now + between(5000, 20000)); desk.world.now < until;) {
        if (!clicked && desk.world.now >= clicks) { clicked = true; desk.mouse.down(); desk.mouse.up(); }
        await desk.world.frame(every);
        if (each()) return;
      }
    }
  };
  return desk;
}
