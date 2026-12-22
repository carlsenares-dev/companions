// A chick, the hen's: a ball of yellow fluff with a beak and two feet, now and then still with a bit
// of eggshell on its head. Not an ability itself: chicks hatch (proudegg.js) and sleep under her
// (strawnap.js).

import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { blit, sprite, mirror } from '../pixels.js';

const BODY = ['..YYYY...', '.YYYYYY..', '.YYYYeY..', '.YYYPYYO.', 'YYyyYYY..', '.YyyyYY..', '..YYYY...', '..O.O....'];
const SHELL = ['..CCCC..', '.CDCCCC.', '.C.CC.C.'];
const YELLOW = { Y: '#FFD94A', y: '#F2B52A', e: '#2B1A12', P: '#FFB3A0', O: '#F2912E', C: '#FFF6E0', D: '#FFFFFF' };
const GOLDEN = { ...YELLOW, Y: '#FFC21F', y: '#E08E0B', P: '#FFE9A0', C: '#FFE58A', D: '#FFFFFF' };
const HIGH = BODY.length;

const drawing = (colors, shell, asleep) => {
  const body = sprite(BODY.join('\n').replace('e', asleep ? 'y' : 'e'), colors, -4, -HIGH);
  return shell ? [...body, ...sprite(SHELL.join('\n'), colors, -4, -HIGH - 2)] : body;
};
const arts = Object.fromEntries([['yellow', YELLOW], ['golden', GOLDEN]].flatMap(([name, colors]) =>
  [false, true].flatMap(shell => [false, true].map(asleep => [`${name}${+shell}${+asleep}`, drawing(colors, shell, asleep)]))));

// A chick of `owner`'s, its feet at (x, y), looking `face`-wards: `up` lifts it (its pixels), `rows`
// is how many of its rows show from the top (the rest is under her feathers), and it's in front of
// everyone unless `behind`.
export function chickProp(owner, { x, y, s = owner.s, face = 1, shell = false, golden = false, behind = false, rows = HIGH + 2 } = {}) {
  const chick = { kind: 'chick', owner, x, y, s, face, shell, golden, asleep: false, up: 0, rows, alpha: 1 };
  const draw = now => {
    const px = arts[`${chick.golden ? 'golden' : 'yellow'}${+chick.shell}${+chick.asleep}`].filter(([, r]) => r < chick.rows - HIGH);
    blit(chick.face < 0 ? mirror(px) : px, Math.round(chick.x), Math.round(chick.y - chick.up * s), s, now, null);
  };
  if (behind) chick.draw = draw; else chick.drawFront = draw;
  props.add(chick);
  return chick;
}

// It breathes and blinks a little by itself: how high it bobs now, its pixels.
export const cheepBob = (seed = 0) => (Math.sin(clockNow() / 170 + seed) > 0.6 ? 1 : 0);
