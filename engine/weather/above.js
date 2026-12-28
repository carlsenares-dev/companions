// A small snowfall above a companion that was asked to play in the snow (Show me), where too little of it lies yet: flakes of its own on top of what falls everywhere, many and very fast, so that there is enough within two seconds. Whoever
// asked sees it come down, and then sees what that one does in it. What it brings is only lent to that place (lent.js): it is there as long as that run goes on (`g`), or what it began with others (`plays(me)`), and sinks away again when that is over, whatever ended it. Two that
// play together have one each. With less motion, and where nothing is to move, the snow is there at once. The numbers are `above` in snow.js.
import { clamp, isCurrent } from '../core.js';
import { baseOf } from '../travel.js';
import { heapOn } from './field.js';
import { brings, ends, fills, isThere, lend, sinksBack } from './lent.js';
import { createFlakes, startFlakes, stopFlakes, endFlakes, stepFlakes, drawLying, drawNear } from './flakes.js';

const NONE = Object.freeze([]);

export function createAbove(kind, plays) {
  const { above: { bodies, least, brings: each, deep, many, most, aside, fades, ...more } } = kind, flaky = { ...kind, flakes: { ...kind.flakes, ...more } };
  const { sizes, pace: [slow, fast] } = flaky.flakes, speed = sizes.reduce((sum, one) => sum + one.share * one.speed, 0) * (slow + fast) / 2;
  let all = [];                                            // { run: for whom (null: that one has gone somewhere else), its: what is lent there, set: its flakes, x: where the middle of that is, as a number of the heap's pattern }
  const falls = ({ set }) => set.falling > 0, comes = ({ its, set }) => !its.over && set.on;
  const inAll = () => all.reduce((sum, { set }) => sum + (set.on || falls({ set }) ? set.n : 0), 0);      // how many flakes there are by now
  const has = field => all.length > 0 || field.lends.length > 0;
  return {
    falling: () => all.some(falls),
    // Whether there is anything to do in a step. (Nearly always there is not, and then nothing is made for it that has to be cleaned up.)
    has,
    // Whether any is on its way there or away again (then frames are needed); and whether some still comes for that run.
    busy: field => has(field) && (all.some(comes) || field.lends.some(({ over }) => over)),
    comes: g => all.some(one => one.run?.me === g.me && comes(one)),
    count: () => all.reduce((sum, { set }) => sum + set.falling, 0),
    // From x1 to x2 (page pixels) on the edge where that one stands, or else around it. Asked again it goes on; or it begins anew where that one is by now.
    begin(g, field, [x1, x2] = around(g.me, field)) {
      const { S, W, H } = field, { me } = g, heap = isCurrent(g) && me.anchor ? heapOn(field, baseOf(me.anchor)) : null;
      if (!heap) return;
      const from = clamp(x1, 0, W - S), to = clamp(x2, from + S, W), wide = (to - from) / S, x = heap.first + ((from + to) / 2 - heap.x0) / S, was = all.find(({ run, its }) => run?.me === me && !its.over);
      if (was) was.run = g;
      if (was?.its.owner === heap.owner && Math.abs(was.x - x) < aside * wide) return;
      if (was) was.run = null;
      const its = lend(field, heap, from, to, deep), n = Math.round(Math.min(many * wide, Math.max(wide, most - inAll()))), units = each * wide * (H / S + 2) / speed / n;      // (so much for each column in a second, by all that come down in it)
      const set = createFlakes(flaky, S, W, H, 0, { n, from, wide: to - from, down: (on, x) => brings(field, its, on, x, units) });
      startFlakes(set, 0, true, field, Math.floor(field.at));
      all.push({ run: g, its, set, x });
    },
    // `on`: whether the weather is. `atOnce`: nobody is to see it move.
    step(field, dt, now, sky, on, atOnce) {
      for (const { run, its, set } of all) {
        const over = !(on && run && (isCurrent(run) || plays(run.me)));
        if (over !== its.over) ends(field, its, over);
        if (atOnce) { if (!its.over) fills(field, its); endFlakes(set); continue; }
        if (set.on && (its.over || isThere(field, its))) stopFlakes(set, now, 0, fades);
        stepFlakes(set, field, NONE, dt, now, sky);
      }
      sinksBack(field, atOnce ? Infinity : dt);
      if (all.some(({ its, set }) => !set.falling && !field.lends.includes(its))) all = all.filter(({ its, set }) => set.falling || field.lends.includes(its));      // (no new list in every frame)
    },
    // The page is another one now, or all of it is over.
    end() { all = []; },
    drawLying() { for (const one of all) if (falls(one)) drawLying(one.set); },
    drawNear() { for (const one of all) if (falls(one)) drawNear(one.set); },
  };
  function around(me, { S }) { const far = Math.max(least * S, bodies * me.shape.bw * me.s) / 2; return [me.x - far, me.x + far]; }
}
