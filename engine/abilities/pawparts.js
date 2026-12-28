// The paw of a cat as high as the screen (Bastet's last resort: greatpaw.js): its pictures, and the prop it is on the screen. Her own fur and
// her own gold: every square has a letter of her drawing, so it goes with her outfit. It is one arm that comes down out of the top of the
// screen and turns at its elbow, which is somewhere above that, and never bends. Only its paw changes: seen from the back, from below with
// its soft pads, with its claws out, or turned aside for a slap, its pads ahead. And her own small one, one piece that turns at her shoulder:
// whatever she does with that, the large one does. Not an ability itself.

import { env, density, clamp, lerp, hash } from '../core.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { blit } from '../pixels.js';
import { evilLook } from '../skins.js';

// ---------- its drawing ----------
// A square is (c, z): c to the right of its middle, z up from the ground it stands on.
export const PAW = { half: 18, claw: { c: 4, z: -7 }, wrist: 31, pads: 12 };  // half as wide as it is, where the point of the claw that pins is, where the arm begins, and how far ahead of its middle the pads of one that slaps are
const WIDE = 22, LOW = -9, TOP = 34;                                         // how far the picture of a paw goes, to either side, down and up
const TOES = [[-12, 8, 5.4, 7.6], [-4.2, 6, 5, 6.6], [4.2, 6, 5, 6.6], [12, 8, 5.4, 7.6]], ASIDE = [[-8.4, 8.6, 4, 7], [-2.6, 6, 4.4, 6.6], [4, 5.4, 4.8, 6.4], [10.6, 7.4, 4.6, 7]];
const IVORY = '#FFF6E0', IVORY2 = '#B9A67E';
const inside = ([c0, z0, rx, rz], c, z) => ((c - c0) / rx) ** 2 + ((z - z0) / rz) ** 2;
const armHalf = z => 10.6 + clamp((z - 34) * 0.06, 0, 5) + 0.9 * Math.sin(clamp((z - 58) / 60, 0, 1) * Math.PI);

// The arm: fur, lighter along its left and darker along its right, bars from both sides as a tabby has them, and two bracelets.
function armLetter(c, z) {
  const half = armHalf(z), v = c / half, round = z - 2.4 * v * v;                       // (round: the bracelets go round it)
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
// The paw, white like hers. `hand`: 'back', 'palm', 'claws', or 'slap': turned aside, its pads to the right.
function pawLetter(hand, c, z) {
  if (hand === 'slap') return slapLetter(c, z);
  const toes = TOES, body = [0, 16, 16.6, 15];
  const toe = toes.findIndex(one => inside(one, c, z) <= 1), on = inside(body, c, z) <= 1;
  if (hand === 'claws') {
    // Out of the end of each toe, a little curved.
    for (const [c0] of TOES) { const k = 1 - z, x = c0 + 0.03 * k * k * (c0 < 0 ? -1 : 1); if (k > 0 && k <= 9 && Math.abs(c - x) <= 2.4 * (1 - k / 10.5)) return c - x > 0.5 || k > 7 ? IVORY2 : IVORY; }
  }
  if (z < 0 || (toe < 0 && !on)) return z >= 20 ? armLetter(c, z) : null;
  if (hand === 'palm') {
    const bean = toes.find(([c0, z0, rx, rz]) => inside([c0, z0 - 0.4, rx * 0.62, rz * 0.62], c, z) <= 1);
    if (bean) return z < bean[1] - 2.6 ? 'n' : 'p';
    // The large pad: three lobes below, one round top.
    if (inside([0, 19, 7, 5], c, z) <= 1 || [-5, 0, 5].some(x => inside([x, 16.4, 4, 3.6], c, z) <= 1)) return z < 14.4 ? 'n' : 'p';
  }
  // Where one toe ends and the next begins.
  if (toe >= 0 && hand !== 'palm') for (let i = 0; i < 3; i++) { const gap = (toes[i][0] + toes[i + 1][0]) / 2; if (Math.abs(c - gap) < 0.9 && z < 10.5) return 'f'; }
  const fur = 25 + 3 * hash(c, 3, 21) - Math.abs(c) * 0.12;
  if (z > fur) return armLetter(c, z) ?? (c > 0 ? 'f' : 'F');
  if (toe >= 0 && z < 1.2) return 'w';
  const edge = Math.min(...toes.map(one => inside(one, c, z)), inside(body, c, z));
  return edge > 0.72 && c > 2 ? 'w' : 'W';
}
// Seen half from its side: narrower, and the pads near the edge that comes first.
function slapLetter(c, z) {
  const bean = ASIDE.find(([c0, z0, rx, rz]) => inside([c0 + 1.5, z0 - 0.4, rx * 0.66, rz * 0.62], c, z) <= 1), toe = ASIDE.find(one => inside(one, c, z) <= 1);
  if (bean) return z < bean[1] - 2.6 ? 'n' : 'p';
  if (inside([5.6, 19.4, 7.4, 5.6], c, z) <= 1 || [0.6, 5.4, 10.2].some(x => inside([x, 16.6, 3.8, 3.8], c, z) <= 1)) return z < 14.8 ? 'n' : 'p';
  if (z < 0 || (!toe && inside([0.6, 17, 12.4, 14.5], c, z) > 1)) return z >= 20 ? armLetter(c, z) : null;
  if (z > 25 + 3 * hash(c, 3, 21)) return armLetter(c, z) ?? 'F';
  return c < -7 || (toe && z < 13 && inside(toe, c, z) > 0.7 && c > toe[0]) ? 'w' : 'W';
}
const tag = ch => (ch.length === 1 ? `@${ch}` : ch);
function squares(letter, c1, z0, z1) {
  const px = [];
  for (let z = z1; z >= z0; z--) for (let c = -c1; c <= c1; c++) { const ch = letter(c, z); if (ch) px.push([c + c1, z1 - z, tag(ch)]); }
  return px;
}
export const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// Kept pictures, `u` screen pixels to a square, that go where the ground under it is (0, 0).
function picture(me, letter, c1, z0, z1, u, now) {
  const w = (2 * c1 + 1) * u, h = (z1 - z0 + 1) * u, d = density(), canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * d); canvas.height = Math.ceil(h * d);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  blit(squares(letter, c1, z0, z1), 0, 0, u, now, lookOf(me), null, ctx);
  return { canvas, w, h, top: -(z1 + 1) * u, left: -(c1 + 0.5) * u };
}
const BEEN = 80;                               // ms one sees where a fast one was
const HANDS = ['back', 'palm', 'claws', 'slap'];

// ---------- on the screen ----------
// x, y: where the ground under it is (the ends of its toes). angle: how far it leans, its elbow to the right of its paw (radians). hand: which of
// its pictures. left: that one looks to the left (for 'slap'). size: how much larger than usual. blur: it goes so fast that one sees where it has just been. front: in front of everyone, or behind them. dark (0 to 1): how dark the sky is. long: how much
// of it there is, from its toes on (screen pixels). floor: nothing of it shows below the ground. under, behind, ahead: what else is painted, asked
// with the time: before it, right after it, and in front of everyone.
export function greatPaw(me, u, now, kind = 'greatPaw') {
  const rows = Math.ceil(1.35 * Math.hypot(env.H, 0.3 * env.W) / u), arm = picture(me, armLetter, 18, 30, rows, u, now), hands = Object.fromEntries(HANDS.map(hand => [hand, picture(me, (c, z) => pawLetter(hand, c, z), WIDE, LOW, TOP, u, now)]));
  const elbow = 1.15 * env.H, been = [];
  const paw = { kind, owner: me, alpha: 1, u, x: 0, y: -60 * u, angle: 0, size: 1, long: Infinity, hand: 'back', left: false, blur: false, floor: false, front: false, shown: true, dark: 0, light: 0, under: [], behind: [], ahead: [],
    // Its elbow, and the paw from there: whatever it does between two places it does as something stiff that turns there.
    elbowAt: ({ x, y, angle }) => ({ x: x + Math.sin(angle) * elbow, y: y - Math.cos(angle) * elbow, angle }),
    goes(a, b, k) { const angle = lerp(a.angle, b.angle, k); Object.assign(paw, { angle, x: lerp(a.x, b.x, k) - Math.sin(angle) * elbow, y: lerp(a.y, b.y, k) + Math.cos(angle) * elbow }); },
    // Where the point of its claw is.
    get claw() { const c = PAW.claw.c * u, z = -PAW.claw.z * u, n = Math.sin(paw.angle), o = Math.cos(paw.angle); return { x: paw.x + c * o - z * n, y: paw.y + c * n + z * o }; },
    paint(at = paw) {
      const { ctx } = env, smooth = ctx.imageSmoothingEnabled, hand = hands[paw.hand];
      if (!paw.shown || paw.y < -30 * u) return;
      ctx.save();
      if (paw.floor) { ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip(); }
      ctx.translate(Math.round(at.x), Math.round(at.y)); ctx.rotate(at.angle); ctx.scale(at.size, at.size);
      if (paw.long < Infinity) { ctx.beginPath(); ctx.rect(-1e4, -paw.long / paw.size, 2e4, 2e4); ctx.clip(); }      // (nothing behind where it begins)
      ctx.imageSmoothingEnabled = Math.abs(at.angle) > 0.001 || at.size !== 1;
      const n = Math.min(rows, Math.round(paw.long / u / paw.size)) - 29, from = arm.canvas.height * (1 - n / (rows - 29));
      if (n > 0) ctx.drawImage(arm.canvas, 0, from, arm.canvas.width, arm.canvas.height - from, arm.left, arm.top + arm.h - n * u, arm.w, n * u);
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
      while (been.length && t - been[0].at > BEEN) been.shift();
      for (const one of been) { ctx.globalAlpha = a * 0.34 * (1 - (t - one.at) / BEEN); paw.paint(one); }
      if (paw.blur) been.push({ x, y, angle, size, at: t });
      ctx.globalAlpha = a;
      if (!paw.front) paw.paint();
      for (const fn of paw.behind) fn(t);
    },
    drawFront(t) { if (paw.front) paw.paint(); for (const fn of paw.ahead) fn(t); } };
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
export function smallPaw(me, now) {
  const { s } = me, rows = SMALL.back.length, picked = art => (c, z) => { const ch = art[rows - 1 - z][c + 2]; return ch === '.' ? null : ch; };
  const pictures = Object.fromEntries(Object.entries(SMALL).map(([hand, art]) => [hand, picture(me, picked(art), 2, 0, rows - 1, s, now)]));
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
