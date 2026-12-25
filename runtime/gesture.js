// The one gesture there is at a time: a companion (index.js) or a thing (things.js) in the person's hand, by a press or
// because the host put it there (hold). What is held brings `hand`, { move(pt), up(pt), cancel() }. There is one way to end:
// first nothing is held any more, then its hand hears exactly one `up` or one `cancel`, then the pointer is let go. What
// comes for that gesture afterwards is dropped.
export function createGesture() {
  let held = null;                           // { pointer, what, hand, at, release }
  function end(how, pt) {
    const { hand, at } = held;
    held = null;
    if (how === 'up') hand.up(Number.isFinite(pt?.x) && Number.isFinite(pt?.y) ? pt : at); else hand.cancel();
  }
  return {
    busy: () => !!held,
    holds: what => held?.what === what,
    // `release`: lets go of the pointer when it doesn't end by itself (take).
    begin(pointer, what, hand, at, release = () => {}) { held = { pointer, what, hand, at, release }; },
    // (A host needn't say which pointer moves. Nothing held is nobody's then, too.)
    move(pointer, pt) { if (held && held.pointer === pointer) { held.at = pt; held.hand.move(pt); } },
    // The person's end (`up`) or the system's (`cancel`): whoever hears that pointer has let go of it already.
    finish(pointer, how, pt) { if (held && held.pointer === pointer) end(how, pt); },
    // Taken out of the hand: `what`, if it's in there (without it, whatever is).
    take(what = held?.what) {
      if (!held || held.what !== what) return;
      const { release } = held;
      end('cancel');
      release();
    },
  };
}
