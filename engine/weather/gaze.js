// Where a snowman's face looks (snowman.js, stacklook.js): at the person's pointer when that comes near, else at whoever it was told to, or stands about, or straight ahead. It turns softly and a little late: its eyes
// first, then its carrot after them. A gaze is [to the side, up or down], each from -1 to 1. The numbers are `gaze` in snow.js.
//
// It asks for frames only while there is something to follow: as long as the pointer moves near one, and until the face has come to rest.
import { env } from '../core.js';
import { pointerAt, restingFor } from '../pointer.js';

export const AHEAD = [0, 0];

// cast(): everybody on the page.
export function createGaze({ kind, cast }) {
  const own = kind.gaze;
  let pointer = null, moved = false, busy = false;       // where the pointer is, in this step; whether it has just moved; whether a face is turning, or may have to

  // What one with its head's middle at (x, y) looks at: a point on the page, or null. (What it looks at already may be a little further away.)
  function sees(face, { x, y }, told) {
    if (told) return told;
    const near = (at, most) => (at && Math.hypot(at.x - x, at.y - y) <= most * (face.at === at.of ? own.keeps : 1) ? at : null);
    const at = near(pointer, own.within * env.unit);
    if (at) { face.at = 'pointer'; if (moved) busy = true; return at; }
    let best = null, least = Infinity;
    for (const me of cast()) {
      if (!me.bbox) continue;
      const one = near({ x: me.x, y: (me.bbox.t * 2 + me.y) / 3, of: me }, own.about * env.S), far = one && Math.hypot(one.x - x, one.y - y);
      if (one && far < least) { best = one; least = far; }
    }
    face.at = best?.of ?? null;
    return best;
  }
  const softly = (from, to, part) => [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];

  return {
    // Before the faces of a step.
    begins() {
      const pt = pointerAt(), rests = restingFor();
      pointer = pt?.hover && rests < own.forgets ? { x: pt.x, y: pt.y, of: 'pointer' } : null;
      moved = !!pointer && rests < own.lasts; busy = false;
    },
    // How one's face is turned, `dt` ms later: { eyes, nose }. `R`: how large its head is from its middle; `told`: a point it was told to look at; `still`: nothing moves by itself.
    turns(face, head, R, dt, { told = null, still = false } = {}) {
      const at = still ? null : sees(face, head, told), dx = at ? at.x - head.x : 0, dy = at ? at.y - head.y : 0, far = Math.hypot(dx, dy) + own.close * R, to = at ? [dx / far, dy / far] : AHEAD;
      if (still) { Object.assign(face, { eyes: AHEAD, before: AHEAD, nose: AHEAD }); return face; }
      const before = softly(face.before, to, 1 - Math.exp(-dt / own.starts)), eyes = softly(face.eyes, before, 1 - Math.exp(-dt / own.eyes)), nose = softly(face.nose, eyes, 1 - Math.exp(-dt / own.nose));
      if (Math.hypot(to[0] - nose[0], to[1] - nose[1]) + Math.hypot(to[0] - eyes[0], to[1] - eyes[1]) < own.rests) Object.assign(face, { eyes: to, before: to, nose: to });
      else { Object.assign(face, { eyes, before, nose }); busy = true; }
      return face;
    },
    busy: () => busy,
  };
}
export const faceAhead = () => ({ at: null, before: AHEAD, eyes: AHEAD, nose: AHEAD });
