// Pictures of companions for the menu, drawn by the engine. A companion's still picture is drawn
// once at one art pixel and cropped (sprites), then shown at a whole number of pixels per art pixel
// (picture), so it stays crisp at any size. Pictures are drawn when they come into view, so a list
// of a hundred companions or a dog's twenty skins doesn't hold up opening the menu.
import { env } from '../engine/core.js';
import { clockNow } from '../engine/clock.js';
import { makeCompanion, drawCompanion, forgetLimbs, holdIdle, idleIsHeld } from '../engine/companion.js';
import { settingsOf } from '../engine/settings.js';
import { broughtClothes } from '../engine/outfits.js';
import { hangStill } from './draw-portrait.js';
import { losses, lost, whenLost } from './lost.js';

// Designs in a look and outfit, each drawn still at one art pixel and cropped to what was drawn:
// [{ canvas, w, h, x, y }] for a list of [design, look, outfit, parachute, view, instead]. With a parachute ({ color,
// pattern }) it hangs under it, open. view: 'front', 'right' or 'left', with nothing about it moving, as colorgroups.js
// sees it. x, y: its first column from its middle and its first row from its feet. Kept, so the same picture is drawn
// once (a few hundred at most). A companion a person changes gets a new design under the same id, so it's the design
// that counts. instead() gives what stands there when the design can't be drawn; and what is a { canvas, w, h } already
// stays as it is.
//
// To crop them their pixels are read, and the page stands still until what is drawn has come back from the
// process that draws. For each picture alone that was most of the time a companion's page took to open. So
// those that are missing are put side by side (AT_ONCE at most: a canvas can only be so wide) and read
// together. (A canvas with `willReadFrequently` is quicker to read, but smooths turned parts another way.)
// What couldn't be read (pixelsOf) is an empty picture with `missed`. It isn't kept, so it's drawn anew when it's wanted again.
// Nor is any of them when what was drawn is lost (lost.js).
const kept = new Map(), numbers = new WeakMap();
let lossesThen = 0;
function throwLost() { if (lossesThen !== losses()) { kept.clear(); forgetLimbs(); lossesThen = losses(); } }
const KEEP = 600, AT_ONCE = 40, AGAIN = 1500, BARE = { head: 'none', body: 'none' };
let designs = 0;
export function sprites(list) {
  const wanted = list.map(one => {
    if (one.canvas) return { ready: one };
    const [design, look, outfit = BARE, parachute = null, view = '', instead = null] = one, art = design.body.art;
    if (!numbers.has(design)) numbers.set(design, ++designs);
    return { design, look, outfit, parachute, view, instead,
      key: `${numbers.get(design)}|${look.id}|${outfit.head}|${outfit.body}${broughtClothes(outfit.body) ? '+' : ''}|${parachute ? parachute.color + ':' + parachute.pattern : ''}|${view}`,
      W: (art?.[0].length ?? 12) + 60, H: (art?.length ?? 5) + (design.body.legs?.length ?? 1) + 60 };   // room for hats, wings and tails
  });
  for (let tries = 2, isRead = false; tries && !isRead; tries--) {
    throwLost();
    const missing = wanted.filter(({ ready, key }) => !ready && !kept.has(key));
    isRead = true;
    for (let i = 0; i < missing.length && isRead; i += AT_ONCE) isRead = drawTogether(missing.slice(i, i + AT_ONCE));
  }
  throwLost();
  const all = wanted.map(({ ready, key }) => ready ?? kept.get(key) ?? { canvas: Object.assign(document.createElement('canvas'), { width: 1, height: 1 }), w: 1, h: 1, x: 0, y: 0, missed: true });
  for (const key of kept.keys()) { if (kept.size <= KEEP) break; kept.delete(key); }
  return all;
}
export const sprite = (...one) => sprites([one])[0];

// The pixels of what paint(ctx) draws on a canvas of w by h, row by row, or null when they can't be had: the process that
// draws is gone or too busy to answer (WebKit gives an error or nothing but empty pixels). A square under the picture, in a
// row of its own, tells whether anything came back: a picture can be empty.
export function pixelsOf(w, h, paint, how) {
  const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d', how);
  sheet.width = w; sheet.height = h + 1;
  paint(ctx);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, h, 1, 1);
  try {
    const { data } = ctx.getImageData(0, 0, w, h + 1);
    if (data[w * h * 4 + 3]) return data;
  } catch (error) { console.warn(error); }
  lost(AGAIN);
  return null;
}

// Where it stands in a canvas of W by H.
const middle = W => Math.round(W / 2), feet = H => H - 20;
// Each is drawn into a canvas of its own (W by H); all of them are read from one sheet. false: that couldn't be read.
function drawTogether(missing) {
  const width = missing.reduce((sum, { W }) => sum + W, 0), height = Math.max(...missing.map(({ H }) => H));
  let drawn;
  const px = pixelsOf(width, height, all => {
    let end = 0;
    drawn = missing.map(one => {
      const left = end;
      let work;
      try { work = draw(one); } catch (error) {              // (one that can't be drawn stays empty, and the others are there)
        console.error(error);
        work = one.instead?.().canvas ?? Object.assign(document.createElement('canvas'), { width: one.W, height: one.H });
      }
      all.drawImage(work, left, 0);
      end += one.W;
      return { ...one, work, left };
    });
  });
  if (!px) return false;
  for (const { key, work, left, W, H } of drawn) {
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (px[(y * width + left + x) * 4 + 3] === 0) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const out = document.createElement('canvas');
    out.width = Math.max(1, x1 - x0 + 1); out.height = Math.max(1, y1 - y0 + 1);
    if (x1 >= 0) out.getContext('2d').drawImage(work, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    kept.set(key, { canvas: out, w: out.width, h: out.height, x: x0 - middle(W), y: y0 - feet(H) });
  }
  return true;
}
function draw({ design, look, outfit, parachute, view, W, H }) {
  const work = document.createElement('canvas');
  work.width = W; work.height = H;
  const c = makeCompanion(design, 1), keep = env.ctx, held = idleIsHeld();
  Object.assign(c, { look, outfit: { ...outfit }, x: middle(W), y: feet(H) });
  if (view === 'right' || view === 'left') Object.assign(c, { view: 'side', face: view === 'left' ? -1 : 1, shape: { ...c.shapes.side } });
  hangStill(c);
  if (parachute) Object.assign(c, { chute: 1, parachute: { ...parachute } });
  env.ctx = work.getContext('2d');
  holdIdle(held || !!view);
  try { drawCompanion(c, clockNow()); } finally { env.ctx = keep; holdIdle(held); }
  return work;
}

// Just the canopy of a sprite drawn with its parachute: its top rows (props.js: six rows high).
const CANOPY_ROWS = 6;
export function canopy(sp) {
  const out = document.createElement('canvas');
  out.width = sp.w; out.height = Math.min(CANOPY_ROWS, sp.h);
  out.getContext('2d').drawImage(sp.canvas, 0, 0, sp.w, out.height, 0, 0, sp.w, out.height);
  return { canvas: out, w: out.width, h: out.height };
}

// The whole number of pixels per art pixel at which every one of these fits a box (at least 1,
// at most max).
export function fitScale(list, w, h, max = 6) {
  const k = Math.min(...list.map(s => Math.min(w / s.w, h / s.h)));
  return Math.max(1, Math.min(max, Math.floor(k)));
}

// A sprite shown at k pixels per art pixel, in a canvas of its own.
export function picture(sp, k, cls = 'spr') {
  const canvas = document.createElement('canvas');
  canvas.width = sp.w * k; canvas.height = sp.h * k;
  canvas.className = cls;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sp.canvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// A picture that is drawn when it comes into view: an empty canvas of the right size until then. Those that come into
// view together are drawn together. what: one for `sprites`, or a function that gives it by then, when it takes some
// work to know it (a companion somebody still colors has to be built first: drawing.js). When what was drawn is lost, those
// in view are painted again, the others when they come into view: whoever made them keeps the canvas. So is one that couldn't be read.
let watcher = null;
const wants = new WeakMap(), all = new Set(), gone = new FinalizationRegistry(ref => all.delete(ref));   // canvas -> what to draw into it; a WeakRef to each
export function lazyPicture(what, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size.w; canvas.height = size.h;
  canvas.className = 'spr';
  canvas.setAttribute('aria-hidden', 'true');
  if (typeof IntersectionObserver !== 'function') { paintInto(canvas, sprites([known(what)])[0]); return canvas; }
  if (!watcher) {
    watcher = new IntersectionObserver(entries => paintSeen(entries.filter(entry => entry.isIntersecting).map(entry => entry.target)), { rootMargin: '200px' });
    whenLost(() => { for (const ref of all) { const one = ref.deref(); if (one) { watcher.unobserve(one); watcher.observe(one); } } });   // (it's told anew where they are)
  }
  const ref = new WeakRef(canvas);
  wants.set(canvas, what); all.add(ref); gone.register(canvas, ref);
  watcher.observe(canvas);
  return canvas;
}
function paintSeen(canvases) {
  const drawn = sprites(canvases.map(canvas => known(wants.get(canvas))));
  canvases.forEach((canvas, i) => {
    if (drawn[i].missed) return;
    watcher.unobserve(canvas);
    paintInto(canvas, drawn[i]);
  });
}
function known(what) {
  if (typeof what !== 'function') return what;
  try { return what(); } catch (error) {                     // (nor does this one take the others with it)
    console.error(error);
    return { canvas: document.createElement('canvas'), w: 1, h: 1 };
  }
}
// A companion's small picture in its looks. The list of companions shows them in LIST_BOX (by its spacing), and so
// does a Show me's partner picker, so the two show everyone alike.
export const LIST_BOX = { comfortable: { w: 36, h: 32 }, compact: { w: 30, h: 26 } };
export const smallPicture = (me, size) => lazyPicture([me.design, me.look, settingsOf(me).outfit], size);

// A sprite into a canvas made for it, as big as fits at a whole scale, standing on its bottom edge.
function paintInto(canvas, sp) {
  const k = fitScale([sp], canvas.width, canvas.height, 3);
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.width;                               // (empties it, and what is set on it is really set: lost.js)
  ctx.imageSmoothingEnabled = false;
  const w = sp.w * k, h = sp.h * k;
  ctx.drawImage(sp.canvas, Math.round((canvas.width - w) / 2), canvas.height - h, w, h);
}

// A sprite's own main color: the most common clearly colored pixel, outlines, whites and greys
// left out (null for a companion that is all black, white or grey). For the touch of its color
// on its page.
const colors = new WeakMap();
export function mainColor(sp) {
  if (colors.has(sp)) return colors.get(sp);
  const px = pixelsOf(sp.w, sp.h, ctx => ctx.drawImage(sp.canvas, 0, 0));
  if (!px) return null;
  const count = new Map(), hues = new Map();
  for (let i = 0; i < sp.w * sp.h * 4; i += 4) {
    if (px[i + 3] < 200) continue;
    const [hue, light, sat] = hsl(px[i], px[i + 1], px[i + 2]);
    if (light < 0.18 || light > 0.9 || sat < 0.3) continue;
    const rgb = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2], bucket = Math.round(hue * 24) % 24;
    count.set(rgb, (count.get(rgb) || 0) + 1);
    hues.set(bucket, (hues.get(bucket) || 0) + 1);
  }
  let color = null;
  if (hues.size) {
    const top = [...hues].sort((a, b) => b[1] - a[1])[0][0];
    let best = -1;
    for (const [rgb, n] of count) {
      const hue = hsl(rgb >> 16, (rgb >> 8) & 255, rgb & 255)[0];
      if (Math.round(hue * 24) % 24 === top && n > best) { best = n; color = '#' + rgb.toString(16).padStart(6, '0'); }
    }
  }
  colors.set(sp, color);
  return color;
}
function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), light = (max + min) / 2, d = max - min;
  if (!d) return [0, light, 0];
  const sat = light > 0.5 ? d / (2 - max - min) : d / (max + min);
  const hue = max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6 : max === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6;
  return [hue, light, sat];
}
