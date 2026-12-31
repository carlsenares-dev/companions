// The live preview's end inside its frame (stage.html): what the frame looks like, and the messages from and
// to the editor (stage-link.js has the other end, and STAGE.md the list). What the companion
// does is in stage-show.js.
import { PREVIEW } from '../ui/menu/css/look.js';
import { addStyles } from '../ui/styles.js';
import { ARROW, drawArrow } from './arrow.js';
import { checkDesign } from './stage-check.js';
import { createShow } from './stage-show.js';

const BEAT = 1000;                                             // ms between two signs of life
const GROUNDS = ['light', 'dark', 'checkered'];
const number = Number(location.hash.slice(1));                 // this frame's own: a new one each time it's loaded
const editor = window.parent, page = document.documentElement, canvas = document.getElementById('canvas');
// (Not `=> editor.postMessage(…)`: a call that ends a function leaves nothing of it behind in WebKit, which then
// can't tell that the message came from this window and names another one as its source.)
function tell(type, data) { editor.postMessage({ stage: number, type, design: show.current(), ...data }, location.origin); }

// ---------- what it looks like ----------
// Where a screen has 1, 2 or 3 pixels to a CSS pixel, the world is in CSS pixels. Where it's something
// in between (1.25, 1.5) it is in the screen's own, so every pixel of the drawing still covers whole ones.
const unitNow = () => (Number.isInteger(devicePixelRatio) ? 1 : devicePixelRatio);
const unit = unitNow();
let zoom = 1;                                                  // so many times as many pixels to each side the world has now (fitStage in stage-world.js)
function view() {
  return { width: Math.round(page.clientWidth * unit), height: Math.round(page.clientHeight * unit), dpr: unit === 1 ? devicePixelRatio : 1, unit };
}
addStyles(document.head, `html { ${PREVIEW} }`);
const place = (el, box) => { for (const [side, value] of Object.entries(box)) el.style[side] = `${value / unit / zoom}px`; };
function shrink(times) { zoom = times; canvas.style.transform = `scale(${1 / unit / zoom})`; }
shrink(1);
function scenery({ floor, shelves, zoom: times = 1 }) {
  shrink(times);
  place(document.getElementById('floor'), { height: view().height * zoom - floor.y });
  for (const old of document.querySelectorAll('.shelf')) old.remove();
  for (const { x1, x2, y } of shelves) {
    const shelf = document.createElement('div');
    shelf.className = 'shelf';
    place(shelf, { left: x1, top: y, width: x2 - x1 });
    canvas.before(shelf);
  }
}

// The pointer it plays with while the person's own isn't in here: its tip at x, y, or none.
const arrow = document.getElementById('pointer');
Object.assign(arrow, ARROW);
drawArrow(arrow.getContext('2d'), 0, 0);
function pretend(at) {
  arrow.hidden = !at;
  if (at) place(arrow, { left: at.x, top: at.y });
}

// ---------- the editor ----------
let resting = false;
const show = createShow({ canvas, view, scenery, pretend, tell, check: checkDesign });
const DOES = {
  design: ({ design, text, begins, scenes }) => show.show(design, text, begins, scenes),
  play: ({ key, call }) => show.play(String(key), call),
  loop: ({ id, design, call, picture }) => show.loop(id, design, call, picture),
  wear: ({ hat, skin, block, blocks }) => show.wear({ hat, skin, block, blocks }),
  blink: () => show.blink(),
  pointer: ({ at }) => show.pointer(at && { x: at[0] * unit * zoom, y: at[1] * unit * zoom }),
  ground: ({ look }) => { page.dataset.ground = GROUNDS.includes(look) ? look : GROUNDS[0]; },
  tour: ({ on }) => show.tour(on),
  rest: ({ on }) => { resting = !!on; show.rest(resting); beat(); },
};
const beat = () => { if (!resting) tell('beat'); };
addEventListener('message', ({ source, origin, data }) => {
  if (source !== editor || origin !== location.origin || data?.stage !== number || !Object.hasOwn(DOES, data.type)) return;
  DOES[data.type](data);
});

// ---------- the frame itself ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)');
calm.addEventListener('change', () => show.reducedMotion(calm.matches));
show.reducedMotion(calm.matches);
// Moved to a screen of another kind: how big a pixel can be is settled when the frame is loaded.
addEventListener('resize', () => { if (unitNow() !== unit) tell('again'); });
new ResizeObserver(() => show.refit()).observe(page);
addEventListener('pagehide', event => { if (!event.persisted) show.destroy(); });
setInterval(beat, BEAT);
if (editor !== window) tell('ready');
