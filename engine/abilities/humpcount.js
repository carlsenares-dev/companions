// Counting her humps (Nessie). Some say she has one, some say two, some say three. She looks round
// and counts: one, two. Then a third comes up. She counts again, and now the first is gone. They go
// up and down behind her as they please, and the last thing to come up is a row of ducks.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, easeOut, readable } from '../core.js';
import { setShape } from '../companion.js';
import { say, spoken } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import { props } from '../stage.js';
import { apart, together, thingTo, plop, HALF } from './lochparts.js';

const TALL = { hump: 7, humplet: 5, ducks: 9 };   // how high they are, water and all

// Little words over what's in the water ("1", "2", "Quack!"), popping up and gone after a moment.
function tagsProp(me) {
  const tags = [], prop = { kind: 'humpTags', owner: me, drawFront(now) {
    const r = readable(me.s), u = Math.max(1, Math.round(r * 0.5));
    for (const t of tags) {
      const k = (now - t.at) / t.ms;
      if (k < 0 || k > 1) continue;
      const hop = 2 * Math.sin(Math.PI * clamp(k * 4, 0, 1)), a = env.ctx.globalAlpha;
      env.ctx.globalAlpha = a * clamp((1 - k) * 4, 0, 1);
      const top = me.y - (TALL[t.thing.item] + 7 + hop) * me.s - 2.5 * (r - me.s);
      drawText(env.ctx, t.text, Math.round(me.x + me.face * t.thing.at * me.s - textWidth(t.text, u) / 2), Math.round(top), u, me.look.color('@h', 0, 0, now));
      env.ctx.globalAlpha = a;
    }
  } };
  props.add(prop);
  prop.add = (thing, text, ms) => tags.push({ thing, text, ms, at: clockNow() });
  return prop;
}

export default {
  label: 'Counts humps',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    setShape(me, 'normal', 'front');
    await wait(200, g);
    const loch = apart(me), [second, first] = loch.things, back = () => (me.face > 0 ? 'left' : 'right');
    const third = { item: 'hump', at: -11, up: 0 }, ducks = { item: 'ducks', at: -7, up: 0 };
    const tags = tagsProp(me);
    // One of them counted: it gives a little start, and she nods.
    const count = async (thing, n, ms) => {
      tags.add(thing, String(n), ms * 2.4);
      await animate(ms, g, t => { thing.up = 1 + 0.2 * Math.sin(Math.PI * t); me.sink = 0.07 * Math.sin(Math.PI * t); });
      thing.up = 1; me.sink = 0;
    };
    try {
      p.eyes = back();
      await wait(420, g);
      await count(first, 1, 420);
      await count(second, 2, 420);
      p.eyes = 'closed';                                     // two, as it should be
      await wait(420, g);
      p.eyes = 'center';
      // Another one, further back.
      await animate(320, g, t => { loch.back = lerp(HALF, 2 * HALF, easeOut(t)); });
      loch.things = [third, second, first];
      await thingTo(g, loch, third, 1, 380);
      p.eyes = 'wide';
      await wait(420, g);
      p.eyes = back();
      await wait(240, g);
      await count(first, 1, 300);
      await count(second, 2, 300);
      await count(third, 3, 300);
      p.eyes = 'center';
      await thingTo(g, loch, first, 0, 300);
      await wait(300, g);
      p.eyes = back();
      await count(second, 1, 280);
      // Now they do as they please.
      await Promise.all([thingTo(g, loch, first, 1, 260), thingTo(g, loch, second, 0, 260)]);
      p.eyes = 'wide';
      await Promise.all([thingTo(g, loch, second, 1, 240), thingTo(g, loch, third, 0, 240)]);
      await Promise.all([thingTo(g, loch, first, 0, 240), thingTo(g, loch, second, 0, 240)]);
      await wait(420, g);
      p.eyes = back();
      loch.things = [ducks];
      await thingTo(g, loch, ducks, 1, 420);
      tags.add(ducks, spoken('Quack!'), 1300);
      await animate(1300, g, t => { ducks.lift = 0.5 * Math.sin(t * Math.PI * 5); });
      p.eyes = 'center';
      await say(g, 'Two. Or three.', 1300);
      await thingTo(g, loch, ducks, 0, 300);
      second.up = 0; first.up = 0;
      loch.things = [second, first];
      await animate(280, g, t => { loch.back = lerp(2 * HALF, HALF, t); });
      await thingTo(g, loch, first, 1, 320);
      await thingTo(g, loch, second, 1, 320);
      plop(me, 3);
    } finally {
      props.delete(tags);
      together(me, loch);
      p.eyes = 'center';
    }
  },
};
