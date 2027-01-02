// Folding itself into something else (Origami): it comes undone fold by fold until it's a flat sheet
// again, stands there on its corner with all its creases and thinks: first one idea, then a better
// one, each a little picture in a thought bubble. Then it folds itself up into that, and stays that
// way until it folds again. Beaten in a duel it comes undone too ("fall" in its design's "fight"):
// a plain sheet of paper that tips over and is blown away.

import { env, wait, animate, pick, easeInOut } from '../core.js';
import { pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { SHAPES, SLOW, shapeOf, unfold, foldUp } from './folding.js';

// What it thinks of: each shape as a little picture, in the letters of its paper.
const PICTURES = {
  crane: ['..A...AA.', '..AA..AAD', 'R.AAA.R..', 'RR.AAAR..', '.RRAARR..', '..RRRR...', '...DD....'],
  boat: ['....W....', '....WF...', '...WWF...', 'A..WWFF.R', 'AAAAARRRR', '.AAAARRR.', '..DDDDD..'],
  frog: ['.AA...RR.', '.AA...RR.', 'AEAAARRER', 'AAAAARRRR', 'KKKKKKKKK', '.DDDDDDD.', 'WW.....FF'],
  fox: ['A.....R..', 'AA...RR..', 'AAAARRR.W', 'AEAARER.F', 'WWAARFF.R', '.WWAFF.RR', '..WEF.RRD'],
};
const PAPER = '#FFFFFF', RIM = '#DDD3CC';
const BUBBLE = { w: 13, h: 11 };

// The thought bubble over its corner, `idea` in it (nothing: still thinking).
function thoughtProp(me) {
  const bubble = { kind: 'foldidea', owner: me, idea: null, drawFront(now) {
    const s = me.s, { w, h } = BUBBLE, px = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      if ((r === 0 || r === h - 1) && (c === 0 || c === w - 1)) continue;
      px.push([c, r, r === h - 1 || (r === h - 2 && (c === 0 || c === w - 1)) ? RIM : PAPER]);
    }
    px.push([-1, h + 1, PAPER], [0, h + 1, PAPER], [-1, h + 2, RIM], [0, h + 2, RIM], [-3, h + 4, PAPER]);
    const x = Math.min(me.x + 4 * s, env.W - (w + 1) * s), y = Math.max(s, me.y - me.jump - (14 + h) * s);
    blit(px, x, y, s, now, null);
    if (bubble.idea) blit(PICTURES[bubble.idea].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + 2, r + 2, '@' + ch]]))), x, y, s, now, me.look);
    else [3, 6, 9].forEach((c, i) => blit([[c, 5, i === Math.floor(now / 200) % 3 ? '#4A403A' : '#BDB2A7']], x, y, s, now, null));
  } };
  return bubble;
}

// Beaten: undone in a rush, and the sheet tips over and blows away. Gone afterwards (alpha 0), its
// pose put back for when it returns.
async function comeUndone(g) {
  const me = g.me, p = me.pose, dir = -(me.face || 1);
  p.eyes = 'wide';
  await wait(260, g);
  await unfold(g, { open: true, ms: 70 });
  await wait(160, g);
  const x0 = me.x;
  me.moving = true;
  me.rotAround = 'center';
  // (The sheet standing on its corner is drawn in steps, which would show as teeth while it turns. So from here it's drawn as
  // an upright square, turned to stand on the same corner.)
  p.variant = 'blown';
  await animate(900, g, t => {
    me.x = x0 + dir * 30 * me.s * t * t;
    me.jump = me.s * (14 * t + 3 * Math.sin(t * 9));
    me.rot = dir * (1.2 * t + 0.35 * Math.sin(t * 8) - Math.PI / 4);
    me.alpha = t < 0.6 ? 1 : (1 - t) / 0.4;
  });
  Object.assign(me, { alpha: 0, x: x0, jump: 0, rot: 0, rotAround: 'feet', moving: false });
  Object.assign(p, { variant: null, eyes: 'center' });
  await wait(200, g);
}

export default {
  label: 'New shape',
  size: 'small',
  fall: g => comeUndone(g),
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    // Two ideas, neither what it is now; the second one wins.
    const ideas = SHAPES.filter(k => k !== shapeOf(me)), next = pick(ideas), first = pick(ideas.filter(k => k !== next));
    let bubble = null;
    try {
      p.eyes = 'down';
      await wait(350, g);
      await unfold(g, { open: true, ms: SLOW });
      // A sheet again, swaying on its corner: what now?
      const sway = ms => animate(ms, g, t => { me.rot = 0.07 * Math.sin(t * 2 * Math.PI); });
      await sway(500);
      props.add(bubble = thoughtProp(me));
      await sway(700);
      bubble.idea = first;
      await wait(650, g);
      bubble.idea = null;
      await sway(500);
      bubble.idea = next;
      pulse(me, 'stretch');
      fx.star(me.x + 10 * s, me.y - 24 * s, 420);
      await wait(800, g);
      props.delete(bubble); bubble = null;
      me.rot = 0;
      await foldUp(g, next, { open: true, ms: SLOW });
      // Done, and pleased with it.
      p.eyes = 'closed';
      fx.star(me.x - 6 * s, me.y - 11 * s, 420);
      fx.star(me.x + 7 * s, me.y - 7 * s, 520);
      await animate(280, g, t => { me.jump = 3 * s * easeInOut(Math.sin(Math.PI * t)); });
      await wait(400, g);
    } finally {
      if (bubble) props.delete(bubble);
      me.rot = 0; me.jump = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
