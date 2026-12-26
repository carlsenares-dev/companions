// Where a Dock that hides itself is in the next picture. The app looks at it every 50 ms while it comes or goes, and it is there or gone within 0.2 s:
// whoever stands on it would trail behind it by half its height. But it always goes the same way at the same pace, so one look tells where it is
// from then on, until the next look.
//
// createSlide() gives { told(world, now), at(world, now), moves() }. A world whose `bar` has `slide` ({ ago, look, out }: how long ago it was looked at, which
// look that was, and how high its top is once it is all out) goes to told() when it comes. at() gives that world as it is in the picture that is drawn
// now: the bar's surface, the icons on it and its strip are all as much further on, and the surfaces say `inStep`, so whoever is on them is right there
// (follow in runtime/index.js). moves(): whether one is on its way, and pictures are needed for that.
//
// A look always wins over what was expected. It can't tell that the Dock turns round before the next look sees that, so then it is up to a look's way off. One
// that is where it was, or has gone much less far than it should have, may just have turned: it is taken to stay there until the next look.
import { LAG } from './ahead.js';

// How far a Dock had come out so many ms after it began, and how far it had gone, in points of the 61 it goes (macOS 26, from a film of 60 pictures a second of
// one at the bottom of the screen; only the last point of its way out of sight is reckoned).
export const WAY = 61;
export const COMES = [[0, 0], [10, 3], [27, 9], [43, 16], [60, 24], [77, 32], [93, 39], [110, 46], [127, 52], [143, 56], [160, 59], [190, WAY]];
export const GOES = [[0, 0], [10, 1], [27, 4], [43, 8], [60, 14], [77, 21], [93, 25], [110, 32], [127, 40], [143, 47], [160, 54], [177, 59], [184, WAY]];

// From the beginning of a frame to its picture on the screen: LAG without the look's way to this page and the wait for that frame, a few ms and half a frame.
export const PICTURE = LAG - 10;

const HALF = 0.5;            // of the way it should have gone: with less than that it may have turned

function between(list, v, from, to) {
  if (v <= list[0][from]) return list[0][to];
  const k = list.findIndex(point => point[from] >= v);
  if (k < 0) return list.at(-1)[to];
  const a = list[k - 1], b = list[k];
  return a[to] + (b[to] - a[to]) * (v - a[from]) / (b[from] - a[from]);
}
const onward = (course, far, ms) => between(course, between(course, far * WAY, 1, 0) + ms, 0, 1) / WAY;

// How much of it is out (0 to 1) `ms` after it was `out`, on its way out (1), back (-1), or neither (0).
export const outAfter = (out, way, ms) => (way > 0 ? onward(COMES, out, ms) : way < 0 ? 1 - onward(GOES, 1 - out, ms) : out);

// Which way it goes, from this look and the last one ({ out, way, at }; none: it wasn't there).
export function wayOf(was, out, at) {
  if (!was) return 1;
  const went = out - was.out, way = Math.sign(went);
  if (way !== was.way) return way;
  const should = outAfter(was.out, was.way, at - was.at) - was.out;
  return Math.abs(went) < HALF * Math.abs(should) ? 0 : way;
}

// `dpr()`: how many pixels the canvas has now for one of the page's.
export function createSlide(dpr = () => 1) {
  let bars = new Map();      // the bar's id -> its last look: { look, at, out, way, y, high (where it is all out), edge }
  let last = null;           // what at() gave, for whoever asks again for the same picture
  let moving = false;        // one of them is on its way (nearly always none is, and on most computers never: then a world is just handed on)
  const goesOn = bar => bar.look !== null, isBar = ({ kind }) => kind === 'bar';
  function told(world, now) {
    if (!bars.size && !world.surfaces?.some(isBar)) return;
    const next = new Map(), edge = world.viewport.height;
    for (const { ownerId, y, slide } of (world.surfaces ?? []).filter(isBar)) {
      const was = bars.get(ownerId);
      if (!slide || slide.out >= edge) next.set(ownerId, { look: null, at: now, out: 1, way: 0 });          // (it stands there, or nobody knows its way)
      else if (was?.look === slide.look) next.set(ownerId, was);                                          // (told again for something else)
      else {
        const at = now - slide.ago, out = Math.max(0, Math.min(1, (edge - y) / (edge - slide.out)));
        next.set(ownerId, { look: slide.look, at, out, way: wayOf(was, out, at), y, high: slide.out, edge });
      }
    }
    bars = next; last = null; moving = [...bars.values()].some(goesOn);
  }
  function at(world, now) {
    if (!moving) return world;
    if (last?.world === world && Math.abs(now - last.now) < 4) return last.is;
    const dots = dpr(), floor = world.floor?.y ?? world.viewport.height, lower = new Map();
    for (const [id, bar] of bars) {
      if (!goesOn(bar)) continue;
      const y = bar.edge - outAfter(bar.out, bar.way, now - bar.at + PICTURE) * (bar.edge - bar.high);
      lower.set(id, Math.round((y - bar.y) * dots) / dots);
    }
    // (Never below the floor: that is where the bar leaves whoever is on it, or on one of its icons.)
    const surfaces = world.surfaces.map(s => (lower.has(s.ownerId) ? { ...s, y: Math.min(floor, s.y + lower.get(s.ownerId)), inStep: true } : s));
    const occluders = (world.occluders ?? []).map(o => {
      if (!lower.has(o.id)) return o;
      const by = lower.get(o.id), b = o.b >= world.viewport.height ? o.b : Math.min(world.viewport.height, o.b + by);
      return { ...o, t: Math.min(b, o.t + by), b };
    });
    last = { world, now, is: { ...world, surfaces, occluders } };
    return last.is;
  }
  return { told, at, moves: () => moving };
}
