// Small pictures of companions, and one that moves for as long as the pointer rests on it. Each is drawn at the size it's seen at,
// in whole pixels of the screen, once it comes into view.
//
//   pic(me, { ...EVEN.row })                       one as it's dressed, in the side bar
//   pic(me, { w: 40, h: 40, look, scale: 2 })      in another look, at two points a pixel
//   moves(canvas, me), stop()                      it hops, looks about, waves and turns round where its picture stands
import { env } from '../../engine/core.js';
import { clockNow } from '../../engine/clock.js';
import { drawCompanion, makeCompanion, morph, setShape, snapShape } from '../../engine/companion.js';
import { ownLook } from '../../engine/look-over.js';
import { shows } from '../../engine/lost.js';
import { outfitHere } from '../../engine/outfits.js';
import { lookFor, recipe } from '../../engine/skins.js';
import { hangStill } from '../draw-portrait.js';
import { canopy, sprites } from '../portrait.js';
import { h } from './tree.js';

// Where many of them stand beside each other, every one is drawn at the same scale (`even`: points for each of its pixels), so that a
// small one is small and a large one large, as on the screen. They are 8 to 21 pixels high and 9 to 25 wide, most of them 11 to 16. The
// highest reach a little over their row (`over`), and the widest over its sides (`side`): both take no room on the page. hat: more such room
// for one of up to 5 pixels on the highest; it makes nobody larger. above: spare room over it that does count, for a hop. under: it stands in
// the middle of its height, beside a name, and not on its lower edge; a large one reaches this much below it.
export const EVEN = {
  row: { w: 36, h: 36, even: 2, over: 7, hat: 7, under: 2, side: 6 },
  low: { w: 30, h: 27, even: 1.5, over: 5, hat: 5, under: 2, side: 3 },
  tile: { w: 104, h: 64, even: 3.5, above: 20 },
  small: { w: 84, h: 64, even: 3, above: 6 },
  made: { w: 80, h: 54, even: 2.5 },
  who: { w: 48, h: 43, even: 2 },
  pick: { w: 64, h: 54, even: 3, over: 10, hat: 15, side: 8 },
};
// (A browser can be zoomed to a broken number of pixels a point: then they are a little larger or smaller, but sharp.)
export const dots = () => Math.max(1, Math.round(globalThis.devicePixelRatio || 1));

// Which design is meant: a companion somebody changes has another one under the same id.
const numbers = new WeakMap();
let designs = 0, losses = 0;
const numberOf = design => { if (!numbers.has(design)) numbers.set(design, ++designs); return numbers.get(design); };
shows(() => { losses++; });                  // (what was drawn is gone, and the menu draws again: every picture is another one then)

// A picture w by h of a companion ({ design, look }).
//   look, outfit   as they were chosen, when they aren't given: not what it has on for a moment (another color, a disguise)
//   chute          { color, pattern }, with a parachute. top: only that
//   most           how many points a pixel gets at most. scale: just so many. even: so many, as all the others beside it
export function pic(me, { w, h: high, outfit = outfitHere(me), look = ownLook(me), chute = null, most = 6, scale = 0, even = 0, top = false, above = 0, over = 0, hat = 0, under = null, side = 0, cls = '', key } = {}) {
  const how = { what: [me.design, look, outfit, chute], body: [me.design, lookFor(me.design, 'original')], w: w + 2 * side, h: high, above: above + over, hat, under, most, scale, even, top };
  const mark = [numberOf(me.design), look.id, outfit.head, outfit.body, chute?.color, recipe(chute?.color)?.hex, chute?.pattern, w, high, most, scale, even, top, under, dots(), losses].join('|');
  return h('canvas', { key, class: cls ? `pic ${cls}` : 'pic', mark, 'aria-hidden': 'true', style: { width: `${w + 2 * side}px`, height: `${high + above + over + hat + (under ?? 0)}px`, margin: `${-over - hat}px ${-side}px ${-(under ?? 0)}px` }, paint: canvas => { stop(canvas); wants.set(canvas, how); watch(canvas); }, forget });
}

const wants = new WeakMap();
let seen = null;
function watch(canvas) {
  seen ??= new IntersectionObserver(all => paintAll(all.filter(entry => entry.isIntersecting && wants.has(entry.target)).map(entry => entry.target)), { rootMargin: '250px' });
  seen.unobserve(canvas);                    // (one that is there already is told again where it is)
  seen.observe(canvas);
}
function forget(canvas) {
  seen.unobserve(canvas);
  wants.delete(canvas);                      // (it may still be in the next answer)
}
// (One that couldn't be read stays watched: it's tried again with the next drawing.)
function paintAll(canvases) {
  const drawn = sprites(canvases.flatMap(canvas => [wants.get(canvas).what, wants.get(canvas).body]));
  canvases.forEach((canvas, i) => {
    if (drawn[2 * i].missed || drawn[2 * i + 1].missed) return;
    seen.unobserve(canvas);
    paint(canvas, drawn[2 * i], drawn[2 * i + 1]);
  });
}
// How many of the screen's pixels each pixel of a drawing gets in a box, at most `most` points.
export const scaleIn = (sp, w, high, most) => Math.max(1, Math.min(Math.floor(most * dots()), Math.floor(Math.min(w * dots() / sp.w, high * dots() / sp.h))));
// How far over the lower edge of its picture one stands that belongs in the middle (`under`): of a height, that of its body and of what reaches
// over it (a hat), and the spare room over and under it. A hat that wouldn't fit moves it down, as far as there is room.
export const riseOf = ({ high, body, hat, over, under }) => Math.max(0, Math.round(Math.min(under + (high - body) / 2, over + high + under - body - hat)));
// (Its body is as large as fits, and in the middle; a hat goes over the top of that.)
function paint(canvas, sp, body) {
  const { what: [design, look, outfit], w, h: high, above, hat, under, most, scale, even, top } = wants.get(canvas), shown = top ? canopy(sp) : sp, fits = top || scale ? shown : body;
  const k = even ? scaleIn(body, w, high + above, even) : scale ? Math.max(1, Math.round(scale * dots())) : scaleIn(fits, w, high, most);
  // It stands on its feet: what hangs lower, like the end of a spear, goes over the edge its picture stands on.
  const hangs = top || under !== null ? 0 : Math.max(0, fits.h + (fits.y ?? 0)) * k, below = Math.ceil(hangs / dots()), tall = high + above + hat + (under ?? 0) + below;
  Object.assign(canvas.style, { height: `${tall}px`, marginBottom: `${-(under ?? 0) - below}px` });
  canvas.width = w * dots(); canvas.height = tall * dots();
  const ctx = canvas.getContext('2d'), x = Math.round((canvas.width - fits.w * k) / 2) - (fits.x ?? 0) * k;
  const rise = under === null ? below * dots() - hangs : riseOf({ high: high * dots(), body: fits.h * k, hat: Math.max(0, (fits.y ?? 0) - (sp.y ?? 0)) * k, over: (above + hat) * dots(), under: under * dots() }), y = canvas.height - rise - (fits.h + (fits.y ?? 0)) * k;
  stands.set(canvas, { k, x, y });
  if (top) { ctx.imageSmoothingEnabled = false; ctx.drawImage(shown.canvas, x, y, shown.w * k, shown.h * k); return; }
  // Drawn at this very size, not made larger from a picture of one dot a pixel: what a small companion holds, a shield or a spear, lies
  // between its pixels and would be a blur there.
  const c = Object.assign(makeCompanion(design, k), { look, outfit: { ...outfit }, x, y });
  hangStill(c);
  drawInto(ctx, c, clockNow());
}
function drawInto(ctx, c, now) {
  const was = env.ctx;
  env.ctx = ctx;
  try { drawCompanion(c, now); return true; } catch (error) { console.error(error); return false; } finally { env.ctx = was; }
}

// ---------- one that moves ----------
// No world and no runtime, only its drawing. The time is its own: the engine's clock belongs to a runtime, and in the settings window
// none runs. With less motion set in the system it stands.
const stands = new WeakMap();                // where one stands in its canvas, and how large
const AROUND = 6.4, HOP = 0.45;              // seconds: all of it once, and one hop
let going = null;
export function stop(root = null) {
  if (!going || (root && !root.contains(going.canvas))) return;
  cancelAnimationFrame(going.frame);
  const { canvas: old } = going;
  going = null;
  if (old.isConnected) paintAll([old]);
}
export function moves(canvas, me) {
  if (!stands.has(canvas) || going?.canvas === canvas || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  stop();
  const { k, x, y } = stands.get(canvas), c = makeCompanion(me.design, k), began = performance.now(), mine = going = { canvas, frame: 0 };
  Object.assign(c, { look: ownLook(me), outfit: outfitHere(me), x, y });
  const hop = at => Math.abs(Math.sin(at / HOP * Math.PI)) * 3 * k;
  function step(now) {
    if (mine !== going) return;
    if (!canvas.isConnected) { going = null; return; }
    const at = (now - began) / 1000 % AROUND, { pose } = c, ctx = canvas.getContext('2d');
    Object.assign(pose, { eyes: 'center', armR: 'side', armL: 'side', legs: 'stand', blink: false });
    c.jump = 0;
    let view = 'front', face = 1;
    if (at < 0.9) c.jump = hop(at);
    else if (at < 2.1) pose.armR = Math.floor((at - 0.9) / 0.17) % 2 ? 'side' : 'up';
    else if (at < 4.3) { view = 'side'; face = at < 3.2 ? 1 : -1; Object.assign(pose, { legs: 'walk', stride: (at - 2.1) * 9 }); }
    else if (at < 5.2) c.jump = hop(at - 4.3);
    else pose.blink = at > 5.8 && at < 5.95;
    if (c.target.view !== view || c.target.face !== face) setShape(c, 'normal', view, face);
    morph(c, now);
    canvas.width = canvas.width;             // (empties it, and what is set on it is really set: engine/lost.js)
    if (drawInto(ctx, c, now)) mine.frame = requestAnimationFrame(step); else stop();
  }
  snapShape(c);
  mine.frame = requestAnimationFrame(step);
}
