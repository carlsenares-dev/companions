// The paw of a cat as high as the screen (Bastet's last resort: greatpaw.js): its pictures, and the prop it is on the screen. Her own fur and
// her own gold: every square has a letter of her drawing, so it goes with her outfit. It is one arm that comes down out of the top of the
// screen and turns at its elbow, which is somewhere above that, and never bends. Only its paw changes: seen from the back, from below with
// its soft pads, or turned aside for a slap, its pads ahead. And her own small one, one piece that turns at her shoulder:
// whatever she does with that, the large one does. Not an ability itself.

import { env, density, clamp, lerp } from '../core.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { blit } from '../pixels.js';
import { evilLook } from '../skins.js';

// ---------- its drawing ----------
// A square is (c, z): c to the right of its middle, z up from the ground it stands on.
export const PAW = { half: 18, pads: 12 };
const WIDE = PAW.half;
const armHalf = z => 10.6 + clamp((z - 34) * 0.06, 0, 5) + 0.9 * Math.sin(clamp((z - 58) / 60, 0, 1) * Math.PI);

// The arm: fur, lighter along its left and darker along its right, bars from both sides as a tabby has them, and two bracelets.
function armLetter(c, z, half) {
  const v = c / half, round = z - 2.4 * v * v;                       // (round: the bracelets go round it)
  const at = Math.round(round), ring = at >= 40 && at <= 50 ? at - 40 : at >= 57 && at <= 60 ? at - 57 : -1;
  if (Math.abs(c) > half + (ring >= 0 ? 1.4 : 0)) return null;
  if (ring >= 0) {
    if (at >= 57) return ring === 0 ? 'g' : v < -0.35 && v > -0.6 ? 'Y' : v > 0.6 ? 'g' : 'G';
    if (ring === 0 || ring === 10) return 'g';
    if (ring === 1 || ring === 5 || ring === 9) return v < -0.35 && v > -0.6 ? 'Y' : v > 0.7 ? 'g' : 'G';
    if (ring < 5) return 'B';
    return ['R', 'R', 'G', 'T', 'T', 'G'][((Math.round(c) % 6) + 6) % 6];
  }
  const bar = (z - 66 + Math.abs(c) * 0.42) % 13;
  if (z >= 66 && bar < 3 && Math.abs(v) > 0.22 + 0.12 * bar) return 'd';
  return v < -0.62 ? 'h' : v > 0.6 ? 'f' : 'F';
}
// Only the arm changes length. Keep the three paws as letters so their colors can still follow her skin.
const HANDS = {
  back: [
    '........hhhhFFFFFFFFFFFFFffff........',
    '........hhhhFFFFFFFFFFFFFffff........',
    '........hhhhFFFFFFFFFFFFFffff........',
    '.......FhhhhFFFFFWFFFWFFFfffff.......',
    '......FWhhhWFWFWWWFWWWWFFfffwww......',
    '.....FFWhhWWWWFWWWWWWWWFFffWwwww.....',
    '....WFWWWhWWWWWWWWWWWWWWWWWWWwwww....',
    '....WWWWWWWWWWWWWWWWWWWWWWWWWWwww....',
    '...WWWWWWWWWWWWWWWWWWWWWWWWWWWWwww...',
    '...WWWWWWWWWWWWWWWWWWWWWWWWWWWWwww...',
    '...WWWWWWWWWWWWWWWWWWWWWWWWWWWWWww...',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWwww..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWwww..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWww..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWww..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWww..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWwww..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWww..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWw..',
    '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW..',
    '.WWWWWWWWWfWWWWWWWWWWWWWWWfWWWWWWWWw.',
    '.WWWWWWWWWfWWWWWWWfWWWWWWWfWWWWWWWWw.',
    '.WWWWWWWWWfWWWWWWWfWWWWWWWfWWWWWWWWw.',
    '.WWWWWWWWWfWWWWWWWfWWWWWWWfWWWWWWWWw.',
    '.WWWWWWWWWfWWWWWWWfWWWWWWWfWWWWWWWWw.',
    '..WWWWWWWWfWWWWWWWfWWWWWWWfWWWWWWWW..',
    '..WWWWWWWWfWWWWWWWfWWWWWWWfWWWWWWWw..',
    '..WWWWWWWWfWWWWWWWfWWWWWWWfwWWWWWww..',
    '...WWWWWWWfWWWWWWWWWWWWWWWfwwWWWww...',
    '....wwwww..wwwwwwwWwwwwwww..wwwww....',
    '............wwww.....wwww............',
  ],
  palm: [
    '........hhhhFFFFFFFFFFFFFffff........',
    '........hhhhFFFFFFFFFFFFFffff........',
    '........hhhhFFFFFFFFFFFFFffff........',
    '.......FhhhhFFFFFWFFFWFFFfffff.......',
    '......FWhhhWFWFWWWFWWWWFFfffwww......',
    '.....FFWhhWWWWFWWWWWWWWFFffWwwww.....',
    '....WFWWWhWWWWWWWWpWWWWWWWWWWwwww....',
    '....WWWWWWWWWWpppppppppWWWWWWWwww....',
    '...WWWWWWWWWWpppppppppppWWWWWWWwww...',
    '...WWWWWWWWWpppppppppppppWWWWWWwww...',
    '...WWWWWWWWWpppppppppppppWWWWWWWww...',
    '..WWWWWWWWWpppppppppppppppWWWWWWwww..',
    '..WWWWWWWWpppppppppppppppppWWWWWwww..',
    '..WWWWWWWWpppppppppppppppppWWWWWWww..',
    '..WWWWWWWWpppppppppppppppppWWWWWWww..',
    '..WWWWWWWWpppppppppppppppppWWWWWWww..',
    '..WWWWWWWWWnnnnnnnnnnnnnnnWWWWWWwww..',
    '..WWWWWWWWWWnnnWWnnnWWnnnWWWWWWWWww..',
    '..WWWpppWWWWWWWWWWWWWWWWWWWWWpppWWw..',
    '..WWpppppWWWWWWWWWWWWWWWWWWWpppppWW..',
    '.WWWpppppWWWWWWWWWWWWWWWWWWWpppppWWw.',
    '.WWpppppppWWWpppWWWWWpppWWWpppppppWw.',
    '.WWpppppppWWpppppWWWpppppWWpppppppWw.',
    '.WWpppppppWppppppWWWppppppWpppppppWw.',
    '.WWpppppppWppppppWWWppppppWpppppppWw.',
    '..WWnnnnnWWppppppWWWppppppWWnnnnnWW..',
    '..WWnnnnnWWppppppWWWppppppWWnnnnnWw..',
    '..WWWWnWWWWWnnnnnWWWnnnnnWwwWWnWWww..',
    '...WWWWWWWWWWnnnWWWWWnnnWWwwwWWWww...',
    '....wwwww..wwwwwwwWwwwwwww..wwwww....',
    '............wwww.....wwww............',
  ],
  slap: [
    '........hhhhFFFFFFFFFFFFFffff........',
    '........hhhhFFFFFFFFFFFFFffff........',
    '........hhhhFFFFFFFFFFFFFffff........',
    '........hhhWFFFFFWFFFWFFFffff........',
    '........hhwWFWFWWWFWWWWFFffWW........',
    '........hwwWWWWWWWWWWWWWWWWWW........',
    '........wwwWWWWWWWWWppppppppWW.......',
    '........wwwWWWWWWWpppppppppppp.......',
    '.......wwwwWWWWWWWppppppppppppp......',
    '.......wwwwWWWWWWpppppppppppppp......',
    '.......wwwwWWWWWWpppppppppppppp......',
    '.......wwwwWWWWWpppppppppppppppp.....',
    '.......wwwwWWWWWpppppppppppppppp.....',
    '.......wwwwWWWWppppppppppppppppp.....',
    '.......wwwwWWWWppppppppppppppppp.....',
    '.......wwwwWWWWWpppppppppppppppp.....',
    '.......wwwwWWWWWnnnnnnnnnnnnnnn......',
    '.......wwwwWWWWWWWnnWWWnnWWnnnWW.....',
    '.......wwwpppwWWwwWWWWWWWWWWWWWww....',
    '......wwwwppppWWWwwWWWWwwWWWWpppw....',
    '......wwwpppppWWWWwWWWWWWwWWppppp....',
    '......wwwpppppWWpppwWWWWWwWWpppppw...',
    '......wwwpppppWpppppWWppppwWpppppp...',
    '......wwwpppppWpppppWppppppWpppppp...',
    '......wwwpppppWpppppWppppppWpppppp...',
    '.......wwwnnnwWpppppWppppppWppppp....',
    '.......wwwwnwWWpppppWppppppWnnnnn....',
    '........wwwwwWWnnnnnWppppppWWnnnw....',
    '.........ww.WWWWnnnWWWnnnnwWWWWw.....',
    '.............WWWWwwWWWWWWw.WWww......',
    '..............WWww..WWWww............',
  ],
};

const tags = {};
function squares(px, art, c1, z0, z1, top) {
  let n = 0;
  for (let z = top; z >= z0; z--) {
    const row = art?.[z1 - z], half = art ? 0 : armHalf(z);
    for (let c = -c1; c <= c1; c++) {
      const ch = art ? row[c + c1] : armLetter(c, z, half);
      if (!ch || ch === '.') continue;
      const cell = px[n++] ??= [];
      cell[0] = c + c1; cell[1] = z1 - z; cell[2] = tags[ch] ??= '@' + ch;
    }
  }
  px.length = n;
  return px;
}
export const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// Kept pictures, `u` screen pixels to a square, that go where the ground under it is (0, 0).
function* picture(me, art, c1, z0, z1, u, now) {
  // The large, solid squares have integer edges already. Doubling them again only enlarges the backing store.
  const d = c1 === WIDE && u >= 4 ? 1 : density(), w = (2 * c1 + 1) * u, h = (z1 - z0 + 1) * u;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * d); canvas.height = Math.ceil(h * d);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  // Paint even the longest arm in short strips. Keep the original row numbers for patterned skins.
  const look = lookOf(me), px = [];
  for (let top = z1; top >= z0; top -= 16) {
    blit(squares(px, art, c1, Math.max(z0, top - 15), z1, top), 0, 0, u, now, look, null, ctx);
    yield;
  }
  return { canvas, w, h, top: -(z1 + 1) * u, left: -(c1 + 0.5) * u };
}
const BEEN = 80;                               // ms one sees where a fast one was

// ---------- on the screen ----------
// Make one canvas per frame during her yawn.
export function* picturesOf(me, u, now) {
  const rows = Math.ceil(1.35 * Math.hypot(env.H, 0.3 * env.W) / u);
  const arm = yield* picture(me, null, WIDE, 30, rows, u, now), hands = {}, small = {};
  for (const [hand, art] of Object.entries(HANDS)) hands[hand] = yield* picture(me, art, WIDE, 0, art.length - 1, u, now);
  for (const [hand, art] of Object.entries(SMALL)) small[hand] = yield* picture(me, art, 2, 0, art.length - 1, me.s, now);
  return { arm, hands, small };
}

// The toes are at x, y. Under and behind are painted on either side of the paw, ahead in front of everyone.
export function greatPaw(me, u, { arm, hands }) {
  const elbow = 1.15 * env.H, been = [];
  const paw = { kind: 'greatPaw', owner: me, alpha: 1, u, x: 0, y: -60 * u, angle: 0, size: 1, hand: 'back', left: false, blur: false, shown: true, dark: 0, light: 0, under: [], behind: [], ahead: [],
    // Its elbow, and the paw from there: whatever it does between two places it does as something stiff that turns there.
    elbowAt: ({ x, y, angle }) => ({ x: x + Math.sin(angle) * elbow, y: y - Math.cos(angle) * elbow, angle }),
    goes(a, b, k) { const angle = lerp(a.angle, b.angle, k); Object.assign(paw, { angle, x: lerp(a.x, b.x, k) - Math.sin(angle) * elbow, y: lerp(a.y, b.y, k) + Math.cos(angle) * elbow }); },
    paint(at = paw) {
      const { ctx } = env, smooth = ctx.imageSmoothingEnabled, hand = hands[paw.hand];
      const y = Math.round(at.y), side = Math.abs(Math.sin(at.angle)) * arm.w / 2;
      if (!paw.shown || y + at.size * side < -1) return;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      ctx.translate(Math.round(at.x), y); ctx.rotate(at.angle); ctx.scale(at.size, at.size);
      ctx.imageSmoothingEnabled = Math.abs(at.angle) > 0.001 || at.size !== 1;
      // The lower of the two tilted corners determines how far up the arm is still on screen.
      // Keep two pixels for the softened edge and crop the source at a whole row.
      const bottom = arm.top + arm.h, reach = (y / at.size + side) / Math.cos(at.angle);
      const h = Math.min(arm.h, Math.ceil((reach + bottom + 2) / u) * u);
      if (h > 0) {
        const source = arm.canvas.height * h / arm.h;
        ctx.drawImage(arm.canvas, 0, arm.canvas.height - source, arm.canvas.width, source, arm.left, bottom - h, arm.w, h);
      }
      if (paw.left) ctx.scale(-1, 1);
      ctx.drawImage(hand.canvas, hand.left, hand.top, hand.w, hand.h);
      ctx.imageSmoothingEnabled = smooth;
      ctx.restore();
    },
    draw(t) {
      const { ctx } = env, a = ctx.globalAlpha;
      for (const [k, color] of [[paw.dark, '#1A1030'], [paw.light, '#FFF3C4']]) if (k > 0) { ctx.globalAlpha = a * k; ctx.fillStyle = color; ctx.fillRect(0, 0, env.W, env.H); }
      const { x, y, angle, size } = paw;
      ctx.globalAlpha = a;
      for (const fn of paw.under) fn(t);
      while (been.length && t - been[0].at >= BEEN) been.shift();
      for (const one of been) { ctx.globalAlpha = a * 0.34 * (1 - (t - one.at) / BEEN); paw.paint(one); }
      // Keep the same short trail on fast displays without painting a full arm at every sample.
      if (paw.blur && (!been.length || t - been.at(-1).at >= 15)) been.push({ x, y, angle, size, at: t });
      ctx.globalAlpha = a;
      paw.paint();
      for (const fn of paw.behind) fn(t);
    },
    drawFront(t) { for (const fn of paw.ahead) fn(t); } };
  props.add(paw);
  return paw;
}

// ---------- her own ----------
// Her small paw, up from her shoulder, and with its pads to be seen.
const SMALL = {
  back: ['.WWW.', 'WWWWW', 'WfWfW', 'WWWWW', '.WWW.', '.GGG.', '.BTB.', '.GGG.', '.FFf.', '.dFf.', '.FFf.', '.FFf.'],
  palm: ['.WWW.', 'pWpWp', 'WWWWW', 'WpppW', '.WWW.', '.GGG.', '.BTB.', '.GGG.', '.FFf.', '.dFf.', '.FFf.', '.FFf.'],
};
const SHOULDER = { c: 3.5, z: 7.5 };           // where that is as she sits: so far before her middle, and above the ground
// turn: where it points, in radians from straight up, on toward where she looks. end: where its pads are.
export function smallPaw(me, pictures) {
  const { s } = me, rows = SMALL.back.length;
  const small = { turn: 2.1, hand: 'back', shown: false,
    get shoulder() { const c = me.face * SHOULDER.c * s, z = SHOULDER.z * s, n = Math.sin(me.rot), o = Math.cos(me.rot); return { x: me.x + c * o + z * n, y: me.y - me.jump + c * n - z * o }; },
    get end() { const { x, y } = small.shoulder, a = me.face * small.turn + me.rot, far = (rows - 2.5) * s; return { x: x + Math.sin(a) * far, y: y - Math.cos(a) * far }; },
    draw() {
      if (!small.shown) return;
      const { ctx } = env, { x, y } = small.shoulder, { canvas, left, top, w, h } = pictures[small.hand];
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(me.face * small.turn + me.rot); ctx.scale(me.face, 1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(canvas, left, top, w, h);
      ctx.restore();
    } };
  return small;
}
