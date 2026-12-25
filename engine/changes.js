// What a sleeper has with it often changes only now and then, by the clock. This says when, so that a host that draws as
// often as something on screen changes (desktop/app/pacing.js) draws it calmly meanwhile, not all the time for nothing.
//
//   changesBy(ring, now => Math.floor(now / 380) % 8);
//
// picture(now): a number or a text that is another one whenever the picture is another by itself. It goes by the time, also
// one that is still to come; `now` itself while something moves all the time.
// While its `owner` sleeps the thing is drawn calmly, and as often as any other thing of a sleeper when another picture is
// near. Awake it says what it said before (`redraw`). `prop.picture` is what it was given: a second changesBy can say more.
// A sleeper that changes so without a thing says itself when: `me.nextPicture = next(now)` in `sleeping`, next = nextChange(picture).
// What `sleeping` sets shows a frame later than what a thing draws by the time: setTo(value, now) is a picture of it.

const SOON = 1000 / 7.5;                     // ms: a picture is near
const AHEAD = 700, STEP = 1000 / 30;         // ms: how far it looks, and how closely (it looks again halfway: no frame is further away than that)

export const setTo = (value, now) => `${value(now)}|${value(now - STEP)}`;

// When the picture is another next, for any time (Infinity: not for a while).
export function nextChange(picture) {
  let shown, until = -Infinity, next = Infinity;     // (what it found is good until then, as long as the picture is the same)
  return now => {
    const is = picture(now);
    if (is === shown && now < until) return next;
    shown = is; next = Infinity; until = now + AHEAD / 2;
    for (let from = now, to = now + STEP; to <= now + AHEAD; from = to, to += STEP) {
      if (picture(to) === is) continue;
      while (to - from > 1) { const half = (from + to) / 2; if (picture(half) === is) from = half; else to = half; }
      next = until = to;
      break;
    }
    return next;
  };
}

export function changesBy(prop, picture) {
  const awake = prop.redraw, next = nextChange(picture), asleep = now => (next(now) - now > SOON ? 'calm' : 'drift');
  Object.defineProperty(prop, 'redraw', { configurable: true, enumerable: true, get: () => (prop.owner?.sleeping ? asleep : awake) });
  prop.picture = picture;
  return prop;
}
