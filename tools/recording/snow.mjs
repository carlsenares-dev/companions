// The same hand and snow as in stack-desk, with the moves on recording frames.
export async function snowSteps(app, runtime, send, hooks, put) {
  const { SNOW_WEATHER: snow } = await app('engine/weather/snow.js');
  const { drawnRadius } = await app('engine/weather/balllook.js');
  const { tick, env } = await app('engine/core.js');
  const { discoverLedges } = await app('engine/world.js');
  const { evenDrifts, layOn } = await app('tools/lib/snow-lays.mjs');
  evenDrifts(snow);
  let hills = [], hand, radius;
  runtime.on('hitRegions', list => { hills = list.filter(q => /^snow-\d/.test(q.id)); });
  const point = (x, y) => { hand = { x, y, pointerId: 1 }; send({ type: 'move', ...hand }); };
  const man = () => hooks.weather.snowmen().men.find(one => one.own);
  function pile() {
    for (const ledge of discoverLedges()) if (ledge.kind !== 'text') layOn(hooks.weather, ledge, env.S, 5);
    point(5, 5);
  }
  return (step, size) => {
    switch (step) {
      case 'pile': pile(); break;
      case 'take': {
        const box = hills.flatMap(q => q.parts).find(b => b.x < 530 && b.y < 190);
        if (!box) throw new Error('No snow to take from the browser window');
        radius = size;
        point(box.x + box.width / 2, box.y + box.height / 2);
        send({ type: 'down', ...hand });
        break;
      }
      case 'lift': point(hand.x + 6 * env.S, hand.y - 2 * env.S); break;
      case 'carry': point(830, 65); break;
      case 'set': {
        const ball = hooks.weather.ball(), first = man(), r = drawnRadius(radius);
        ball.r = radius;
        Object.assign(ball.hand, { dx: 0, dy: 0, grown: 0 });
        if (!first) point(830, 236 - r - 6 * env.S);
        else {
          const { dc, top, across } = first.balls.at(-1);
          point(first.x + dc * first.s, first.y + top * first.s - r + snow.stack.sits * 2 * Math.min(across * first.s / 2, r));
        }
        break;
      }
      case 'let':
        hooks.weather.ball().r = radius;
        send({ type: 'up', ...hand });
        point(5, 5);
        break;
      case 'visit':
        pile();
        put(runtime.inspect.all.bit, 'writer:top', 980);
        break;
      case 'watch': {
        if (man()?.stack.length !== 2) throw new Error('The snowballs did not stack');
        pile();
        const me = runtime.inspect.all.bit;
        put(me, 'writer:top', 980);
        runtime.commands.run(me, async g => {
          for (me.idle = true; ; await tick(g)) {
            const noticed = hooks.weather.notice(me);
            if (noticed) { me.idle = false; await noticed(g); me.idle = true; }
          }
        });
        break;
      }
    }
  };
}
