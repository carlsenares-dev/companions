// The pretend desktop of the snowball (snowball-desk.mjs) for the snowmen of one's own: a hand that has a ball of any size and sets it on another.
//
//   const desk = await stackDesk();                     // some snow on one window, and nobody who does anything with it
//   const man = await desk.stack(700, [10, 8, 6]);      // three balls on one another at x, the lowest first
//   await desk.takesTop(man);                           // the uppermost is in the hand
//   await desk.over(man);  desk.mouse.up();             // and on it again
import { snowballDesk } from './snowball-desk.mjs';
import { tick } from '../../engine/core.js';
import { hooks } from '../../engine/hooks.js';
import { drawnRadius } from '../../engine/weather/balllook.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';

const S = 4;

export async function stackDesk({ who = null, lies = 5, ...more } = {}) {
  const desk = await snowballDesk(who ?? ['bit'], { lies, ...more }), { stack: own } = SNOW_WEATHER;
  if (!who) { desk.runtime.setCompanion('bit', { does: { weather: false } }); desk.world.place('bit', 'floor', 40); }
  let regions = [];
  desk.world.runtime.on('hitRegions', list => { regions = list; });
  const own_ = () => hooks.weather?.snowmen().men.filter(man => man.own) ?? [];
  Object.assign(desk, {
    own: own_,
    // That one stands about from now on as companions do while they rest (engine/acts.js), only that nothing else ever comes to its mind than what the weather has for it.
    rests(id) {
      desk.runtime.commands.run(desk.me(id), async g => {
        const { me } = g;
        for (me.idle = true; ; await tick(g)) { const noticed = hooks.weather?.notice?.(me); if (noticed) { me.idle = false; await noticed(g); me.idle = true; } }
      });
    },
    // What the weather asks of the next frame, and when nothing but its lying snow is there: it doesn't snow any more.
    level: () => desk.weather.level(),
    async dry() { desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - 60 * 60000, bottom: true }); await desk.until(() => !hooks.weather.falling(), 60000); await desk.play(200); },
    // The boxes of those that take a press now: { id, parts }.
    regions: () => regions.filter(({ id }) => /^snowman/.test(id)),
    regionOf(man) { const { x, y } = desk.top(man); return desk.regions().find(({ parts }) => parts.some(b => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height))?.id ?? null; },
    // The middle of its uppermost ball; and where the middle of one of r units on top of it would be.
    top(man) { const { dc, top, tall } = man.balls.at(-1); return { x: man.x + dc * man.s, y: man.y + (top + tall / 2) * man.s }; },
    place(man, r) { const { x, y } = desk.top(man), { across, tall } = man.balls.at(-1); return { x, y: y - (tall / 2 * man.s) - drawnRadius(r) + own.sits * 2 * Math.min(across / 2 * man.s, drawnRadius(r)) }; },
    // One of r units is in the hand at (x, y), taken out of a hill as a person does; the snow for it doesn't matter here.
    async holds(x, y, r) {
      if (desk.ball()?.state === 'inHand') throw new Error('there is one in the hand');
      // (Where hills are is looked at once a second; and there is always enough snow for one more.)
      desk.mouse.to({ x: 5, y: 5 });
      try { await desk.until(() => desk.hills().length, 1200); } catch { await desk.lie(); await desk.until(() => desk.hills().length, 5000); }
      await desk.play(150);
      // (Far from everything that stands there, and not where a companion is: that one would be in the hand.)
      const near = x => Math.min(9e9, ...own_().map(man => Math.abs(man.x - x))), spots = desk.hills().flatMap(({ parts }) => parts.flatMap(box => Array.from({ length: Math.ceil(box.width / 60) }, (_, k) => ({ x: Math.min(box.x + 20 + 60 * k, box.x + box.width / 2 + 30 * k), y: box.y + box.height / 2 }))));
      const theirs = ({ x, y }) => Object.values(desk.runtime.inspect.all).some(({ bbox }) => bbox && x > bbox.l - 12 && x < bbox.r + 12 && y > bbox.t - 12 && y < bbox.b + 12);
      const hill = spots.filter(at => at.x > 120 && at.x < 1480 && !theirs(at)).reduce((a, b) => (near(b.x) > near(a.x) ? b : a));
      desk.mouse.press(hill);
      await desk.mouse.moves([{ x: hill.x + 6 * S, y: hill.y - 2 * S, ms: 80 }]);
      if (desk.ball()?.state !== 'inHand') throw new Error('nothing is in the hand');
      await desk.mouse.moves([{ x: desk.mouse.at.x, y, ms: 160 }]);
      desk.ball().r = r;
      await desk.mouse.moves([{ x, y, ms: 300 }]);
      Object.assign(desk.ball().hand, { dx: 0, dy: 0, grown: 0 });
      await desk.play(100);
    },
    // It is let go there on the snow (`waits`: until it is one of them).
    async sets(x, r, waits = true) {
      await desk.holds(x, Math.min(300, desk.screen.surfaces[0].y / 2), r);
      await desk.mouse.moves([{ x, y: desk.screen.surfaces[0].y - drawnRadius(r) - 6 * S, ms: 300 }]); await desk.play(200);
      desk.ball().r = r;                                    // (it has taken a little of the snow there)
      desk.mouse.up();
      const was = own_().length;
      if (waits) await desk.until(() => !desk.ball(), 5000); else await desk.until(() => desk.ball()?.state === 'lying', 5000);
      await desk.play(200);
      return was;
    },
    // What is in the hand is held over that one, so far beside its place.
    async over(man, dx = 0, dy = 0) {
      const { x, y } = desk.place(man, desk.ball().r), { hand } = desk.ball();
      await desk.mouse.moves([{ x: x + dx - hand.dx, y: y + dy - hand.dy - 60, ms: 200 }, { x: x + dx - hand.dx, y: y + dy - hand.dy, ms: 160 }]);
      await desk.play(260);
    },
    async stack(x, rs) {
      const [low, ...others] = rs;
      await desk.sets(x, low);
      const man = own_().at(-1);
      for (const r of others) { await desk.holds(x, 200, r); await desk.over(man); desk.mouse.up(); await desk.play(400); }
      return man;
    },
    async takesTop(man) {
      await desk.play(40);
      desk.mouse.press(desk.top(man));
      await desk.mouse.moves([{ x: desk.mouse.at.x + 3 * S, y: desk.mouse.at.y - 4 * S, ms: 60 }]);
      await desk.play(1);
    },
    // Wherever it is, it is put down and gone again.
    async lets() { desk.mouse.up(); await desk.play(1500); },
    async fling(vx, vy) {
      const { x, y } = desk.mouse.at, over = SNOW_WEATHER.ball.throws.over, part = over / 1000 * S;
      await desk.mouse.moves([{ x: x + vx * part, y: y + vy * part, ms: over }]);
      desk.mouse.up();
    },
    // Time goes by that nobody sees: a frame now and then.
    async pass(ms) { for (let t = 0; t < ms; t += 5000) { desk.world.pass(Math.min(5000, ms - t)); await desk.world.frame(16); } },
  });
  return desk;
}
