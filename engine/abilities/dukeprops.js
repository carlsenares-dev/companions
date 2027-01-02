// Duke's own props. The cup is an ordinary ceramic mug, without the Java coffee-cup logo.
import { env } from '../core.js';
import { sprite, blit } from '../pixels.js';
import { props } from '../stage.js';

const MUG = sprite('cccccc.\ncWWWWccc\ncWWWWc.c\ncWWWWccc\n.cccc..',
  { c: '#7196A8', W: '#F3FAFC' }, -3, -5);
const COFFEE = sprite('bbbb\nbbbb', { b: '#704936' }, -2, -5);
const BOARD = sprite('..YYYYYYYYYYYYYY..\nYyYYYYRRRRYYYYYYyY\n.yyyyyyyyyyyyyyyy.',
  { Y: '#F6CF75', y: '#CF8A40', R: '#E94943' }, -9, 0);
const BROOM = sprite('....S....\n....S....\n....S....\n....S....\n....S....\n....S....\n....S....\n...AAA...\n..YYYYY..\n..yYyYy..',
  { S: '#9E704A', A: '#B58243', Y: '#EBCB73', y: '#C59B43' }, -4, -1);

export function mugProp(me, at) {
  const cup = { kind: 'dukeMug', owner: me, steam: true, drawFront(now) {
    const q = at(), s = Math.max(1, Math.round(me.s * 0.7));
    blit(MUG, q.x, q.y, s, now, null);
    blit(COFFEE, q.x, q.y, s, now, null);
    if (cup.steam) {
      const px = [];
      for (const c of [-1, 1]) for (let r = 0; r < 4; r++) {
        const phase = Math.floor(now / 280 + r / 2 + c) % 3 - 1;
        px.push([c + phase, -7 - r, r > 1 ? '#D8D9D5' : '#BFC8CA']);
      }
      blit(px, q.x, q.y, s, now, null);
    }
  } };
  props.add(cup);
  return cup;
}

export function boardProp(me, offset = null) {
  const board = { kind: 'dukeSurfboard', owner: me, alpha: 1, drawFront(now) {
    const ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(me.x), Math.round(me.y - me.jump + me.bob));
    if (offset) ctx.translate(offset.x * me.s, offset.y * me.s);
    ctx.rotate(me.rot);
    blit(BOARD, 0, 0, me.s, now, null);
    ctx.restore();
  } };
  props.add(board);
  return board;
}

// A single rigid broom, turned about the hand, like the rig's block limbs.
export function broomProp(me, hand) {
  const broom = { kind: 'dukeBroom', owner: me, angle: 0, drawFront(now) {
    const ctx = env.ctx, q = hand();
    ctx.save(); ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.rotate(broom.angle);
    blit(BROOM, 0, 0, me.s, now, null);
    ctx.restore();
  } };
  props.add(broom);
  return broom;
}
