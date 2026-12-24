// In the overlay's page while it is tried what becomes of a press over something of ours (pressing.mjs puts it there, and no
// app people install has it). It takes the weather's place (engine/weather/index.js), because the weather brings the things that
// can be grabbed: its one thing is a plain box, which takes the pointer the same way as the snowball does (runtime/things.js).
// It asks for no frames, as a thing that only lies there. It gives way (`lets`), which is all the runtime's doing, and it has no place
// where something small lies over the windows (engine/world.js: overIn).
//
// The test says where the box is with the command `go` (src-tauri/src/test_commands.rs), whose `to` begins with ASKED:
//   {"n":3,"at":{"x":300,"y":200,"width":120,"height":10}}             there, in the page's pixels
//   {"n":4,"on":{"window":"win:2a","right":80,"up":5,"width":120,"height":10}}   so far above the top edge of that window, as
//                                                                      long as the page's world has it, and so far from its left end
//   {"n":5}                                                            nowhere
//   "lets": false     it doesn't give way, to compare: then the page isn't in a hurry either when a window moved
//   "cursor": "…"     the page's pointer has that shape
// What it sees goes into the debug log as {"kind":"pressing"}: `did` when it was done, `heard` each press and turn of the wheel
// that reached the page, `hand` what became of the box in the hand, `gave` to which of them it gave way.
import { env } from '../core.js';
import * as world from '../world.js';

const ASKED = 'pressing:', BOX = 'box';
const { invoke } = window.__TAURI__.core;
const say = entry => invoke('debug_log', { entry: { kind: 'pressing', ...entry } }).catch(() => {});

let host = null, asked = {}, there = false;    // there: the box is one of the page's things now
let button = 0, moves = 0;                     // which button the last press was with; how often the pointer moved since it has the box

const thing = {
  id: BOX, front: true,
  get lets() { return asked.lets !== false; },
  box() {
    const box = place();
    return box && !world.overIn(box) ? box : null;
  },
  down() {
    if (button !== 0) return null;
    moves = 0;
    say({ hand: 'down' });
    return { move() { moves++; }, up: () => say({ hand: 'up', moves }), cancel: () => say({ hand: 'cancel', moves }) };
  },
};
function place() {
  if (!asked.on) return asked.at ?? null;
  const { window: id, right, up, width, height } = asked.on, w = world.windowList().find(o => o.id === id);
  return w ? { x: w.l + right, y: w.t - up - height, width, height } : null;
}
function show(on) {
  if (on === there) return;
  there = on;
  if (on) host.things.add(thing); else host.things.remove(thing);
}
function does({ n, ...wanted }) {
  show(false);                                 // (taken in anew, it has forgotten where the pointer was)
  asked = wanted;
  document.body.style.cursor = asked.cursor ?? '';
  show(Boolean(asked.at || asked.on));
  say({ did: n });
}

// Before the runtime hears of them. What it made of it is known a moment later.
for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'wheel', 'contextmenu']) addEventListener(type, e => {
  if (type === 'pointerdown') button = e.button;
  const had = there && host.things.open(thing);
  say({ heard: type, x: e.clientX, y: e.clientY, button: e.button, ...(type === 'wheel' && { turned: e.deltaY }) });
  if (had) setTimeout(() => { if (there && !host.things.open(thing)) say({ gave: type }); });
}, { capture: true, passive: true });

// overlay.js asks this first about everything the app tells the page (the line pressing.mjs puts there). True: it was for us alone.
globalThis.pressing = event => {
  if (event.type !== 'go' || !event.to.startsWith(ASKED) || !host) return false;
  does(JSON.parse(event.to.slice(ASKED.length)));
  return true;
};

export const playInSnow = () => {};
export function createWeather(given) {
  host = given;
  say({ ready: true });
  return {
    set() {}, step() {}, drawBehind() {}, drawFeet() {},
    drawFront() {
      const b = there && thing.box();
      if (b) { env.ctx.fillStyle = '#BFE3FF'; env.ctx.fillRect(b.x, b.y, b.width, b.height); }
    },
    level: () => 'still', counts: () => null, lies: () => false, over: () => true,
    destroy() { show(false); host = null; },
  };
}
