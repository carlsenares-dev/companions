// What becomes of the snowball (engine/weather/ball.js), for the debug log (COMPANIONS_DEBUG=log) and the test that reads it
// (tests/live/, part snow). In the page's pixels, like the companions' lines (whereabouts.js):
//
//   { kind: 'ball', state, x, y, r, let, vx, vy }   at once when its state (as in ball.js) changes, and some a second while it moves. On its
//       way also how it was let go, and how fast it is (pixels a second).
//   { kind: 'ball', state: 'put', was, x, y, met }   the person set it down on lying snow, or on another one there: it is a snowman of theirs from then
//       on (engine/weather/stacks.js), or a part of one, and no longer the snowball.
//   { kind: 'ball', state: 'gone', was, x, y, met }   it burst or melted, or the weather was switched off: what it did and where it was then, and whom it
//       touched on its way ('snowman': one that stands there).
//   { kind: 'met', id, tilt, up }   how a companion that it touched took that: how far it turned (radians) and rose at most within `WATCHED`.
const MOVING = 50, WATCHED = 1000;           // ms: between two lines while it moves, and how long whoever it touched is watched
const round = v => Math.round(v * 10) / 10;

// `ball()`: the snowball or null (hooks.weather.ball), `unit()`: the page's pixels in one of its units, `send(line)`. Call frame(now)
// after each frame.
export function createBallReporter({ ball, unit, send }) {
  let it = null, state = null, at = { x: 0, y: 0 }, last = -Infinity;
  let met = null, told = new Set();          // whom it touched since it was let go last, as ball.js has it, and those of them that are watched
  const watched = new Map();                 // a companion -> { until, rot: as it was, tilt, up }

  function touched(now) {
    if (it.met !== met) { met = it.met; told = new Set(); }
    for (const me of met ?? []) if (me.design && !told.has(me)) {   // (a snowman has no design, and nothing to watch)
      told.add(me);
      watched.set(me, { until: now + WATCHED, rot: me.rot, tilt: 0, up: 0 });
    }
  }
  function watch(now) {
    for (const [me, its] of watched) {
      its.tilt = Math.max(its.tilt, Math.abs(me.rot - its.rot));
      its.up = Math.max(its.up, me.jump);
      if (now < its.until) continue;
      watched.delete(me);
      send({ kind: 'met', id: me.design.id, tilt: Math.round(its.tilt * 100) / 100, up: round(its.up) });
    }
  }
  function gone() {
    send({ kind: 'ball', state: it.put ? 'put' : 'gone', was: state, x: round(it.x), y: round(it.y), met: [...it.met ?? []].map(who => who.design?.id ?? 'snowman') });
    it = state = null;
  }
  return {
    frame(now) {
      const next = ball() ?? null;
      if (it) touched(now);
      watch(now);
      if (it && next !== it) gone();
      if (!next) return;
      const { x, y, r, vx, vy } = it = next, moved = Math.hypot(x - at.x, y - at.y) > 1;
      if (next.state === state && !(moved && now - last >= MOVING)) return;
      state = next.state; at = { x, y }; last = now;
      send({ kind: 'ball', state, x: round(x), y: round(y), r: round(r * unit()), ...(next.let && { let: next.let, vx: round(vx), vy: round(vy) }) });
    },
  };
}
