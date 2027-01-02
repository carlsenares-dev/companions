import { spotPoint, LEAN_ROT } from '../../engine/companion.js';
import { props } from '../../engine/stage.js';

// What of a reaction is left on somebody that should be done with it: a list of words, empty for one that rests on something, upright, whole, to be seen
// and with its hands free.
export function leftOn(me) {
  const { pose: p } = me, wrong = [], spot = me.anchor && spotPoint(me, me.anchor), rot = { lean: LEAN_ROT, hang: Math.PI }[me.anchor?.rest] ?? 0;
  const is = (what, value, right) => { if (value !== right) wrong.push(`${what}: ${value}`); };
  is('idle', me.idle, true);
  if (!spot) wrong.push('on nothing'); else if (Math.hypot(spot.x - me.x, spot.y - me.y) > 1) wrong.push(`beside its place: ${me.x - spot.x}, ${me.y - spot.y}`);
  is('rot', Math.abs(me.rot), rot); is('rotAround', me.rotAround, 'feet');
  for (const key of ['jump', 'sink', 'bob', 'chute']) is(key, me[key], 0);
  is('alpha', me.alpha, 1);
  for (const key of ['moving', 'steady', 'held', 'sleeping']) is(key, !!me[key], false);
  for (const [key, right] of Object.entries({ hold: null, grip: null, legs: 'stand', legsTurn: 0, pace: 1, tail: 0, armsFront: false, apart: null })) is(`pose.${key}`, p[key], right);
  for (const prop of props) if (prop.owner === me && prop.kind !== 'pointerTrail') wrong.push(`a prop: ${prop.kind}`);      // (the Cursor's trail stays, with nothing in it)
  return wrong;
}
