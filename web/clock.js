import { report } from '../runtime/clock.js';

// Frames at about 30 a second. The runtime's actions and its drawing share this clock, so both
// slow down together; actions are timed by the clock, not counted in frames, so every move still
// takes as long as it should. A 60 Hz screen gives every other frame, 120 Hz every fourth.
export function frameClock(fps = 30, quiet = () => false) {
  const step = 1000 / fps - 4, idle = 1000 / 10 - 4;   // a little slack for frames that come early
  const handles = new Map();
  let serial = 0, last = -Infinity;
  return {
    now: () => performance.now(),
    requestFrame(callback) {
      const id = ++serial;
      const next = time => {
        if (time - last < step || (time - last < idle && quiet())) { handles.set(id, requestAnimationFrame(next)); return; }
        last = time; handles.delete(id);
        callback(time);
      };
      handles.set(id, requestAnimationFrame(next));
      return id;
    },
    cancelFrame(id) {
      if (handles.has(id)) cancelAnimationFrame(handles.get(id));
      handles.delete(id);
    },
  };
}

// Frames on a page somebody else made: when they fail (the page hides a part of the DOM, say), the companions get out of
// its way. The same clock, for the runtime, and drawn(work), in which the host does its own part of a frame that was
// drawn: a frame in which that isn't reached for an error, or throws itself, is a bad one.
//
//   missed()     after each bad frame
//   over(error)  after TRIES bad ones, with the first one's error. Good frames in between only count once there are as many
//                of them in a row: a fault that comes back every few frames is no better than one that stays.
//
// They are counted, not timed: a paused page and a hidden tab have no frames, and a slow page gets as many tries as a
// fast one. An error the companions got over is written in the console once, whatever else goes wrong as it always is.
const TRIES = 30;             // about a second of frames: longer than a page takes to draw a part of itself anew
export function guardFrames(clock, { missed, over }) {
  let errors = null, drawn = false;                // of the frame that is on
  let bad = 0, good = 0, first = null;
  function judge(heard) {
    if (drawn || !heard.length) {
      heard.forEach(report);
      if (bad && drawn && ++good === TRIES) { bad = 0; report(first); }
      return;
    }
    if (!bad) first = heard[0];
    good = 0; bad++;
    missed();
    if (bad === TRIES) over(first);
  }
  return {
    clock: { ...clock,
      requestFrame: callback => clock.requestFrame(time => {
        const heard = errors = [];
        drawn = false;
        callback(time);
        errors = null;
        judge(heard);
      }),
      onError: e => { if (errors) errors.push(e); else report(e); } },
    drawn(work) { try { work(); drawn = true; } catch (e) { errors?.push(e); } },
  };
}
