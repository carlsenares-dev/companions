// The blue jackal's dye and his crown (Nila): the color he was before the vat, his crown as a thing of its own
// that can fly off, howling, and somebody howling far away. For his moves (falseking, touchup, dyevat,
// jackalpack, crowncurl). Not an ability itself.

import { clockNow } from '../clock.js';
import { env, animate, wait, rand, hash, readable } from '../core.js';
import { buildCompanion } from '../rig.js';
import { aboveHead } from '../companion.js';
import { evilLook } from '../skins.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { inked } from '../ink.js';
import { layOver, takeOff } from '../look-over.js';
import { drawText, textWidth } from '../pixelfont.js';
import { spoken } from '../speech.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';

// Each letter of his fur as it is without the dye; and nothing where his crown was.
export const UNDYED = { I: 'J', i: 'j', h: 'k', l: 'n', m: 'o', p: 'J', e: 'E' };
export const DYED = { T: 'I', t: 'i' };                  // the tip of his tail, dyed for once
const NONE = '#00000000', CROWN = new Set('cCr');
// The same crown, straight, its middle at (0, 0).
const ART = ['c.c.c', 'c.C.c', 'cCrcc', 'CCCCC'];

// Draws letters of him as others from now on: letterOf(letter, c, r) gives the one to draw, or null for
// nothing. Only how he's drawn: his skin and his settings stay as they are. Returns what ends it.
export const redyed = (me, letterOf) => dyed(me, own => (tag, c, r, now, ink) => {
  if (tag[0] !== '@') return own.color(tag, c, r, now, ink);
  const letter = tag[tag.length - 1], to = letterOf(letter, c, r);
  return to === null ? NONE : own.color(to === letter ? tag : '@' + to, c, r, now, inked(ink, to === letter));
});
// The same with any colors: colorIn(own) gives the color function, from his look without it.
export function dyed(me, colorIn) {
  const dye = { own: null, make: own => { dye.own = own; return Object.assign(Object.create(own), { dyeOver: dye, color: colorIn(own) }); } };
  if (me.look.dyeOver) takeOff(me, me.look.dyeOver);
  layOver(me, dye);
  return () => takeOff(me, dye);
}
// His look without it.
export const undyed = me => me.look.dyeOver?.own || me.look;
export const noCrown = letter => (CROWN.has(letter) ? null : letter);

// Whether it's his own crown he has on, and no other hat.
export const crowned = me => me.outfit.head === 'none' && !me.look.wear?.head;

// The top of anyone's head on screen, in the middle of it (or of all of them, for one without a marked head).
export const topOf = o => (o.bbox ? aboveHead(o) || { x: (o.bbox.l + o.bbox.r) / 2, y: o.bbox.t } : null);

// His crown on its own: at (x, y) on screen (its middle), turned by rot. `on`: a companion whose head it sits on.
export function crownProp(me) {
  const px = ART.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - 2, '@' + ch]])));
  const crown = { kind: 'crown', owner: me, x: me.x, y: me.y, rot: 0, on: null, drawFront(now) {
    if (crown.on) { const q = crown.on(); if (!q) return; crown.x = q.x; crown.y = q.y; }
    drawTurned(px, crown.x, crown.y, me.s, crown.rot, undyed(me), now);
  } };
  props.add(crown);
  return crown;
}

// Another jackal, as he was himself: his own drawing without the dye and without the crown, side-on at (x, y).
export function drawJackal(me, now, { x, y, s = me.s, face = 1, stride = 0, bob = 0, alpha = 1, tone = 0 }) {
  const own = me.evil ? evilLook(me.design, me.look) : me.look, design = me.design;
  const rig = buildCompanion(design, { ...me.pose, variant: null, sit: false, eyes: 'center', blink: false, legs: 'walk', stride, tail: 0.5 + 0.2 * Math.sin(stride), nod: 0, grip: null, hold: null,
    outfit: { head: 'none', body: 'none' }, view: 'side', face, ...me.shapes.side }, now);
  const look = { color: (tag, c, r) => {
    const letter = tag[tag.length - 1];
    if (CROWN.has(letter)) return NONE;
    return tag[0] === '@' ? design.body.palette[(tone ? { ...UNDYED, I: 'j', i: 'j', p: 'j', h: 'J' } : UNDYED)[letter] || letter] || own.color(tag, c, r, now, '.') : design.body.eyes.iris;   // ('.': the others don't wear what is painted on him)
  } };
  const ctx = env.ctx, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  blit(rig.px, x, y + bob, s, now, look);
  ctx.globalAlpha = a;
}

// Drops of dye flying off him.
export function drops(me, n, power, letters = 'Iil', y = 8) {
  const s = me.s, own = undyed(me), now = clockNow();
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y: me.y - rand(1, y) * s, vx: rand(-1, 1) * power * s, vy: -rand(0.3, 1) * power * s,
    g: 62 * s, life: rand(380, 720), size: rand(0.5, 1.1), color: own.color('@' + letters[i % letters.length], 0, 0, now), fade: 1 });
}

// Rings of a howl going up from (x, y).
export function howlRings(me, x, y, dir, color = '#8A93C8') {
  const s = me.s;
  for (let i = -2; i <= 2; i++) {
    const a = -Math.PI / 2 + dir * 0.45 + i * 0.3;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * 3 * s, y: y + Math.sin(a) * 3 * s, vx: Math.cos(a) * 13 * s, vy: Math.sin(a) * 13 * s, life: 620, size: 0.7, color, fade: 0.9 });
  }
}

// Somebody howls far away: small letters that swell and fade, up to one side of everyone.
export async function farHowl(g, side, ms = 1300) {
  const me = g.me, text = spoken('Awoooo...').toUpperCase(), t0 = clockNow();
  const far = { kind: 'farHowl', owner: me, drawFront(now) {
    const t = Math.min(1, (now - t0) / ms), u = Math.max(1, Math.floor(readable() * 0.4)), w = textWidth(text) * u;
    const x = Math.max(4, Math.min(env.W - w - 4, me.x + side * 26 * me.s - w / 2)), y = Math.max(4, me.y - (31 + 3 * t) * me.s);
    env.ctx.globalAlpha = Math.sin(Math.PI * t) * 0.9;
    [...text].forEach((ch, i) => { const k = textWidth(text.slice(0, i)) + (i ? 1 : 0); drawText(env.ctx, ch, x + k * u, y + Math.round(Math.sin(t * 9 - i * 0.9)) * u, u, '#6C74A8'); });
    env.ctx.globalAlpha = 1;
  } };
  props.add(far);
  try { await wait(ms, g); } finally { props.delete(far); }
}

// Into one of his front looks that stand on the ground without legs, at its own size, at once.
export function pose(me, name) {
  const art = me.design.body.variants[name].art;
  Object.assign(me.pose, { variant: name, legs: 'none' });
  me.view = 'front';
  me.shape = { bw: art[0].length, bh: art.length, leg: 0 };
  me.target = { ...me.shape, view: 'front', face: me.face };
}
export function onFours(me, view = 'front', face = me.face) {
  Object.assign(me.pose, { variant: null, legs: 'stand' });
  me.view = view; me.face = face;
  me.shape = { ...(view === 'side' ? me.shapes.side : me.shapes.normal) };
  me.target = { ...me.shape, view, face };
}
// He trembles for ms, more and more.
export async function tremble(g, ms, most = 1) {
  const me = g.me;
  me.rotAround = 'feet';
  try { await animate(ms, g, t => { me.rot = 0.05 * most * t * Math.sin(clockNow() / 16); }); } finally { me.rot = 0; }
}
// The dye goes off him bit by bit: k of it is gone (0..1).
export const worn = k => (letter, c, r) => (hash(c + 60, r + 60, 5) < k ? UNDYED[letter] || letter : letter);
