// Browser input in host-local coordinates. A desktop host can supply the same signals from
// native input and idle counters. Subscribing owns all listeners, including pointer capture.
const RELEASE_COMES = 100;                   // ms: a release that isn't here by then, after a move without a button, was somewhere we couldn't hear it

export function createBrowserInput({ target, activityTarget = target.ownerDocument, toPoint = e => {
  const b = target.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top };
}, now = () => performance.now(), typedIn = () => null }) {      // (typedIn(event): the id of the window a key is for, if the page knows)
  // The pointers a press keeps here until they're let go, each with the time of its first move without a button (null: none).
  const captured = new Map();
  const release = id => { if (captured.delete(id) && target.hasPointerCapture(id)) target.releasePointerCapture(id); };
  return {
    // The runtime lets go of a pointer before its button does: what it held is gone (gesture.js).
    release,
    subscribe(handle) {
      // (One signal ends them all, also those of a start that fails on its way, and whatever a page made of removeEventListener.)
      const listeners = new AbortController();
      const on = (node, type, fn, options) => {
        try { node.addEventListener(type, fn, { ...options, signal: listeners.signal }); }
        catch (e) { listeners.abort(); throw e; }
      };
      // A move says what pointer it is (a touch can't hover) and whether a button is down (a drag).
      // One without a button while we hold its press: Safari tells of the buttons as they are by now, not as they were at that move,
      // so the release may be right behind. If none comes, it was somewhere we couldn't hear it (the runtime ends the grab).
      on(activityTarget, 'pointermove', e => {
        const pressed = e.buttons !== 0;
        if (captured.has(e.pointerId)) {
          const since = pressed ? null : captured.get(e.pointerId) ?? now();
          captured.set(e.pointerId, since);
          if (!pressed && now() - since < RELEASE_COMES) return;
        }
        handle({ type: 'move', ...toPoint(e), pointerId: e.pointerId, pointerType: e.pointerType, pressed });
        if (!pressed) release(e.pointerId);
      }, { passive: true });
      // The pointer left the page (out of the window, or a finger lifted): no pointer here until it moves again.
      on(activityTarget, 'pointerout', e => { if (!e.relatedTarget) handle({ type: 'out', pointerId: e.pointerId }); }, { passive: true });
      on(activityTarget, 'keydown', e => { const window = typedIn(e); handle({ type: 'key', ...(window != null && { window }) }); }, { capture: true });
      on(activityTarget, 'pointerdown', () => handle({ type: 'activity' }), { passive: true, capture: true });
      on(activityTarget, 'wheel', e => handle({ type: 'activity', wheel: true, ...toPoint(e) }), { passive: true, capture: true });
      on(target, 'pointerdown', e => {
        if (!handle({ type: 'down', ...toPoint(e), pointerId: e.pointerId, button: e.button })) return;
        e.preventDefault(); e.stopPropagation();
        target.setPointerCapture(e.pointerId); captured.set(e.pointerId, null);
      }, { capture: true });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(target, type, e => {
        // A touch is first captured by the element under it; taking the capture over makes that
        // element lose it (and the event bubbles up here) while the target still holds it.
        if (type === 'lostpointercapture' && target.hasPointerCapture(e.pointerId)) return;
        handle({ type: type === 'pointerup' ? 'up' : 'cancel', ...toPoint(e), pointerId: e.pointerId });
        release(e.pointerId);
      });
      return () => {
        listeners.abort();
        for (const id of [...captured.keys()]) release(id);
      };
    },
  };
}
