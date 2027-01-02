// The menu's big picture, its end inside the frame (scene.html): what the page looks like, and the messages from and to the menu
// (scene-link.js has the other end, and SCENE.md the list). What the companions do is in scene-show.js.
import { ARROW, drawArrow } from './arrow.js';
import { checkInScene } from './scene-check.js';
import { createSceneShow } from './scene-show.js';
import { setLessFlashing } from '../engine/less-flashing.js';
import { setOpened } from '../engine/opened.js';

const BEAT = 1000;                                             // ms between two signs of life
const number = Number(location.hash.slice(1));                 // this frame's own: a new one each time it's loaded
const menu = window.parent, page = document.documentElement, canvas = document.getElementById('canvas');
// (Not `=> menu.postMessage(…)`: see tell in stage.js.)
function tell(type, data) { menu.postMessage({ stage: number, type, ...data }, location.origin); }

// ---------- what it looks like ----------
// The menu's own colors, and two heights. Nothing else is taken, and nothing that isn't one.
const DRESS = { stage: 'color', cloud: 'color', floor: 'color', shelf: 'color', 'stage-window': 'color', 'stage-window-bar': 'color', 'stage-text': 'color', 'stage-shade': 'color', 'floor-high': 'height', 'stage-window-edge': 'height' };
const isOne = { color: value => CSS.supports('color', value) && !/var|url/i.test(value), height: value => /^\d{1,3}(\.\d+)?px$/.test(value) };
let floorHigh = 18;
function dress(values) {
  const high = floorHigh;
  for (const [name, kind] of Object.entries(DRESS)) {
    const value = values?.[name];
    if (typeof value !== 'string' || !isOne[kind](value)) continue;
    page.style.setProperty(`--${name}`, value);
    if (name === 'floor-high') floorHigh = Number.parseFloat(value);
  }
  show.dress({ behind: plain(values?.stage), gray: plain(values?.['stage-shade']) });
  if (floorHigh !== high) show.refit();
}
// A color as "#rrggbb", or null for one that isn't solid.
const pen = document.createElement('canvas').getContext('2d');
function plain(value) {
  if (typeof value !== 'string' || !isOne.color(value)) return null;
  pen.fillStyle = value;
  return /^#[0-9a-f]{6}$/i.test(pen.fillStyle) ? pen.fillStyle.toUpperCase() : null;
}

// Where a screen has 1, 2 or 3 pixels to one of the page's, the world is in the page's. Where it's something in between (1.25,
// 1.5) it is in the screen's own, so every pixel of a companion still covers whole ones.
const unitNow = () => (Number.isInteger(devicePixelRatio) ? 1 : devicePixelRatio);
const unit = unitNow();
function view() {
  return { width: Math.round(page.clientWidth * unit), height: Math.round(page.clientHeight * unit), dpr: unit === 1 ? devicePixelRatio : 1, unit, floorHigh: Math.round(floorHigh * unit) };
}
canvas.style.transform = `scale(${1 / unit})`;
const place = (node, box) => { for (const [side, value] of Object.entries(box)) node.style[side] = `${value / unit}px`; };
function scenery(boxes, floor) {
  place(document.getElementById('floor'), { height: view().height - floor });
  document.getElementById('scenery').replaceChildren(...boxes.map(({ kind, ...box }) => {
    const node = document.createElement('div');
    node.className = kind;
    place(node, box);
    return node;
  }));
}

// The pointer one plays with while the person's own isn't over the picture: its tip at x, y, or none.
const arrow = document.getElementById('pointer');
Object.assign(arrow, ARROW);
drawArrow(arrow.getContext('2d'), 0, 0);
function pretend(at) {
  arrow.hidden = !at;
  if (at) place(arrow, { left: at.x, top: at.y });
}

// ---------- the menu ----------
const beat = () => tell('beat');
let beating = setInterval(beat, BEAT);
const show = createSceneShow({ canvas, view, scenery, pretend, tell, check: checkInScene, darkens: on => page.toggleAttribute('data-sky', on) });
const inCanvas = at => (Array.isArray(at) ? { x: at[0] * unit, y: at[1] * unit } : null);
const DOES = {
  design: ({ id, n, text }) => show.design(String(id), n, text),
  show: ({ scene, cast, front, size, hidden, call }) => show.show({ scene, cast, front, size, hidden, call }),
  blocks: ({ blocks }) => show.blocks(blocks),
  colors: ({ colors }) => show.colors(colors),
  hats: ({ hats }) => show.hats(hats),
  wear: ({ id, settings }) => show.wear(String(id), settings),
  play: ({ id, key, how, call }) => show.play(id === null ? null : String(id), String(key), how, call),
  halt: () => show.halt(),
  dress: ({ values }) => dress(values),
  snow: ({ on }) => show.snow(!!on),
  calm: ({ on, opened }) => { setLessFlashing(on); setOpened(opened); },
  pointer: ({ at }) => show.pointer(inCanvas(at)),
  who: ({ at, call }) => tell('who', { call, ...show.who(inCanvas(at) ?? { x: -1, y: -1 }) }),
  rest: ({ on }) => {
    show.rest(!!on);
    if (on) { clearInterval(beating); beating = 0; }
    else { beating ||= setInterval(beat, BEAT); beat(); }
  },
};
addEventListener('message', ({ source, origin, data }) => {
  if (source !== menu || origin !== location.origin || data?.stage !== number || !Object.hasOwn(DOES, data.type)) return;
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
if (menu !== window) tell('ready');
