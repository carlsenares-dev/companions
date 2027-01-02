// What came in through a file that somebody opened, for "Less flashing" (less-flashing.js): while that is on, the animations of those files
// rest, as one does in a skin it doesn't go with (`plays` in play-pictures.js), and a body that moves or a skin whose colors change shows
// its first picture. Their drawings stay. Who wears a skin that only stands there goes on with what it does by itself (moves).
//
// The list is a host's to keep, under the key OPENED of what the runtime keeps (getPreference), and it says here what is on it, before the
// first companion comes and at every change (setOpened). maker/opened.js writes it. A JSON list of ids: of an animation, a skin and a companion, and
// "<companion>.<animation>" for each that was in a companion's file, for what somebody adds to that one later is their own. What isn't on
// it plays.
import { hooks } from './hooks.js';
import { lessFlashing } from './less-flashing.js';

export const OPENED = 'files.opened';

// What such a text says. One that is no such list says nothing.
export function openedIn(text) {
  try { const list = JSON.parse(text); return Array.isArray(list) ? list.filter(id => typeof id === 'string') : []; } catch { return []; }
}
let opened = new Set();
export function setOpened(text) { opened = new Set(openedIn(text)); }
export const openedText = () => JSON.stringify([...opened]);     // (for a frame, which has an engine of its own)

// Whether that one is left out now.
export const leftOut = id => lessFlashing() && opened.has(id);

// Whether something can move in that skin by what is in its file: its colors, or pictures of the body that follow each other (as it stands
// or flies) or flicker, for it can color each of those in another way. (Whether it does isn't looked at: such a body stands still in any
// skin from a file.)
const moves = ({ design, look, pose }) => { const { cycle, flicker } = (look.design ?? design).body; return !!(look.fx || cycle || flicker || pose.fly); };
// (companion.js asks at every drawing. The website has neither the switch nor this file in its script.)
hooks.standsStill = me => leftOut(me.design.id) || (leftOut(me.look.key) && moves(me));
