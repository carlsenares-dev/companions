// How long ago the person last worked: a key, the wheel, a drag, or a press that wasn't on a thing of ours (things.js). Moving
// the pointer isn't work. `working()` in engine/pointer.js is another question: whether a play with the pointer would be in the way.
// What a page can't hear itself (keys, the wheel and presses in other programs) the host adds to its `idle` signal.
export function createWork(now) {
  let at = now;                              // when it was
  let before = null;                         // ... and before the `activity` that came just now, maybe with a press
  let grab = null;                           // the pointer whose press a thing took: until its button is up, it isn't work

  // Every input signal, once it was answered. `took`: what a `down` was answered with.
  return {
    at: () => at,
    heard(e, now, took) {
      const earlier = before;
      before = null;
      switch (e.type) {
        case 'activity': before = at; at = now; break;
        case 'key': if (!e.guess) at = now; break;
        case 'idle': if (e.worked >= 0) at = Math.max(at, now - e.worked); break;
        case 'down':
          if (took?.thing) { grab = e.pointerId; at = earlier ?? at; } else { if (grab === e.pointerId) grab = null; at = now; }
          break;
        case 'move':
          if (grab === e.pointerId) { if (e.pressed === false) grab = null; } else if (e.pressed) at = now;
          break;
        case 'up': case 'cancel':
          if (grab === e.pointerId) { if (e.type === 'up') grab = null; } else at = now;
          break;
        default: break;
      }
    },
  };
}
