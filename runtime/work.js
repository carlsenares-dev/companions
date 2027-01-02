// How long ago the person last worked: a key, the wheel, a drag, or a press that wasn't on a thing of ours (things.js). Moving
// the pointer isn't work. `working()` in engine/pointer.js is another question: whether a play with the pointer would be in the way.
// What a page can't hear itself (keys, the wheel and presses in other programs) the host adds to its `idle` signal.
export function createWork(now) {
  let at = now;                              // when it was
  let before = null;                         // ... and before the `activity` that came just now, maybe with a press
  let grab = null;                           // the pointer whose press a thing took: until its button is up, it isn't work
  let over = null;                           // the pointer whose button is known to be up: what is said of that once more isn't work

  // Every input signal, once it was answered. `took`: what a `down` was answered with. `gaveWay`: a thing gave way to it, so it
  // was meant for what lies behind.
  return {
    at: () => at,
    heard(e, now, took, gaveWay = false) {
      const earlier = before;
      before = null;
      switch (e.type) {
        case 'activity': before = at; at = now; break;
        case 'key': if (!e.guess) at = now; break;
        case 'idle': if (e.worked >= 0) at = Math.max(at, now - e.worked); break;
        case 'down':
          if (over === e.pointerId) over = null;
          if (took?.thing) { grab = e.pointerId; at = earlier ?? at; } else { if (grab === e.pointerId) grab = null; at = now; }
          break;
        case 'move':
          if (grab === e.pointerId) { if (e.pressed === false) { grab = null; over = e.pointerId; } } else if (e.pressed) { at = now; if (over === e.pointerId) over = null; }
          break;
        // (A page hears of one release twice: `up`, then `cancel` as its capture ends. And an app can tell it before that.)
        case 'up': case 'cancel':
          if (grab !== e.pointerId && over !== e.pointerId) at = now;
          if (e.type === 'up') { if (grab === e.pointerId) grab = null; over = e.pointerId; }
          break;
        default: break;
      }
      if (gaveWay) at = now;
    },
  };
}
