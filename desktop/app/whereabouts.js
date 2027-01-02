// Where each companion is, for the debug log (COMPANIONS_DEBUG=log) and the tests that read it
// (tests/live/): a line at once when something about one changes (what it stands on, whether it
// is on its way, held, thrown off a window or asleep, whether its body reaches off the screen), a few a second while one
// is on its way, and one a second otherwise. Everything is in the page's pixels, like the worlds in
// the log.

const EVERY = 1000, MOVING = 200, OFTEN = 100;   // ms between lines, while someone is on its way, and for a check that looks at a moment (COMPANIONS_DEBUG=often)
const round = v => Math.round(v * 10) / 10;

// How far a body reaches off the screen, on the side where it's most (0: it is wholly on it).
export const outside = (body, { width, height }) => Math.max(0, -body.l, -body.t, body.r - width, body.b - height);

// How a design is drawn, in a few letters: the same for the same drawing and colors, whatever its id and name are.
// `write` gives its text with everything in a fixed order (writeMade in engine/made-file.js; the test, which has no
// page, finds that file elsewhere). Worked out once for each design: a changed one is a new object.
const known = new WeakMap();
export function looksOf(design, write) {
  if (!known.has(design)) {
    let sum = 0x811C9DC5;   // (FNV-1a)
    for (const ch of write({ design: { ...design, id: null, name: null } })) sum = Math.imul(sum ^ ch.codePointAt(0), 0x01000193) >>> 0;
    known.set(design, sum.toString(16).padStart(8, '0'));
  }
  return known.get(design);
}

// One companion's line. `on` is the surface it rests on and `owner` what that belongs to (a window
// `win:1f`), with `edge` where that surface is now; none of them while it's on its way or in the air.
// `about`: the drawing fingerprint and applied looks or building block, when there are any to report.
export function whereabouts(me, view, about = null) {
  const base = me.anchor && (me.anchor.base || me.anchor.ledge.base || me.anchor.ledge), edge = base?.geom?.();
  const goal = me.dest && (me.dest.base || me.dest.ledge.base || me.dest.ledge);
  const body = me.bbox && { l: round(me.bbox.l), t: round(me.bbox.t), r: round(me.bbox.r), b: round(me.bbox.b) };
  return {
    id: me.design.id, x: round(me.x), y: round(me.y), size: me.s,
    body, outside: body && me.alpha > 0 ? round(outside(body, view)) : 0,
    on: base?.id ?? null, owner: base?.ownerId ?? null, rest: me.anchor?.rest ?? null,
    edge: edge ? { x1: round(edge.x1), x2: round(edge.x2), y: round(edge.y) } : null,
    moving: Boolean(me.moving), to: goal?.id ?? null, idle: Boolean(me.idle), held: Boolean(me.held),
    asleep: Boolean(me.sleeping), shown: me.alpha > 0 && Boolean(me.bbox),
    ...(me.fall?.thrown && { thrown: true }),
    ...about,
  };
}

// `cast()` who is on this screen, `view()` its size and whether it is paused, `send(line)`, `about(me)`
// what else to say about one. Call frame(now) after each frame, and beat(now) every `beatEvery` ms for when none are drawn.
// often: ten lines a second, whatever anyone does.
export function createReporter({ cast, view, send, about = () => null, often = false }) {
  const rest = often ? OFTEN : EVERY;
  let last = -Infinity, sent = '';
  function report(now, atLeast) {
    const { width, height, paused } = view(), companions = cast().map(me => whereabouts(me, { width, height }, about(me)));
    const state = JSON.stringify([width, height, paused, companions.map(c =>
      [c.id, c.on, c.rest, c.moving, c.to, c.held, c.asleep, c.shown, c.outside > 1, c.thrown, c.looks, c.hat, c.skinColor, c.block])]);
    if (state === sent && now - last < atLeast) return;
    last = now; sent = state;
    send({ kind: 'where', width, height, paused, companions });
  }
  return {
    frame: now => report(now, cast().some(me => me.moving) ? Math.min(MOVING, rest) : rest),
    beat: now => report(now, rest - 50),
    beatEvery: rest,
  };
}
