// When an overlay's page runs. It does while its monitor isn't paused (the tray, a locked screen, full screen in front) and
// someone is on it (a visitor for a Show me too, or one about to come for it): an empty overlay draws nothing and costs nothing.
// Only the snow comes to an empty one as well, while somebody is on another monitor. Then it draws as long as it snows or any
// of the snow changes, at the pace of falling snow at most, and for a moment when its monitor looks another way (`look`).
// In between what lies there stays on the canvas, without a frame.

export const LAST_FRAMES = 1000;   // ms: the last one's puff plays out, then the canvas is cleared

// `runtime`: the page's. someone(): somebody is here. elsewhere(): on another monitor. moving(): something else of it is still to be
// seen. clear(): clears the canvas. back(): it runs again with somebody here. later(fn): soon, but not within this frame.
export function createRunning({ runtime, someone, elsewhere, moving = () => false, clear, back = () => {}, later = fn => setTimeout(fn, 0) }) {
  let on = false, resting = null;
  let alone = false;               // nobody is here, and all there is to draw is the snow (also when its picture stands still)
  let left = false;                // it rests, and its last picture is still to be seen
  const needs = () => (elsewhere() ? runtime.inspect.weatherNeeds() : null);
  const begin = () => { left = false; runtime.resume(); on = true; };
  const end = () => { runtime.pause(); on = false; };
  function wipe() { left = alone = false; clear(); }

  function update(paused, look = false) {
    resting?.(); resting = null;
    if (paused) { if (on) end(); return; }
    if (someone()) {
      alone = false;
      if (!on) { begin(); back(); }
      return;
    }
    if (!on) {
      const what = needs();
      if (what !== 'frames' && !(look && what)) { if (left && !what) wipe(); return; }
      alone = true;
      begin();
    }
    // The last one left: frames go on until its puff is over, then it rests (after that frame is done:
    // pausing inside it would leave its next frame queued). What isn't over by then would stay as it is until somebody comes.
    let since = null;
    resting = runtime.on('frame', now => {
      since ??= now;
      if (now - since < LAST_FRAMES) return;
      const what = needs();
      alone = what !== null;
      if (what === 'frames' || (what && moving())) return;
      resting?.(); resting = null;
      later(() => {
        if (resting || someone() || !on) return;
        end();
        // (It can snow with nothing of it to be seen: then this page is as good as empty.)
        if (needs() && runtime.inspect.weatherSeen()) left = true; else wipe();
      });
    });
  }
  return { update, get on() { return on; }, get alone() { return alone; } };
}
