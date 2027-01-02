// The page of tools/stills.mjs: it plays a move in the menu's big picture (maker/scene-show.js) on the gallery's clock and chance and
// keeps one moment of it, as the tab Moves shows it on a tile. Every move begins with a scene of its own, so a picture is the same
// whether all of them are made or only that one.
import { clock, seedOf } from '/preview/gallery/clock.js';
import { loadDesigns } from '/engine/designs.js';
import { ARROW, drawArrow } from '/maker/arrow.js';
import { createSceneShow } from '/maker/scene-show.js';
import { measure } from '/maker/stage-world.js';
import '/engine/weather/index.js';                             // (here already, so that nothing is waited for while a move plays)
import { HIGH, WIDE, cutOut, fadeSides, frameAt, inFight, isEvil, litBy, momentOf, worthOf } from './moment.js';

export const STEP = 1000 / 30, EVERY = 2;                      // ms between two frames, and every how many of them one is kept
export const LONGEST = 45;                                     // seconds: what isn't over by then is shown as far as it got
const ROOM = 150, FLOOR = 6;                                   // how wide the scene is, and how high its floor, in the companion's pixels
const UP = 24, OVER = 26;                                      // how high it is: what sizeIn in maker/scene-world.js asks for in a wide one
const designs = await loadDesigns(), canvas = document.getElementById('canvas'), copy = document.createElement('canvas');
const pen = copy.getContext('2d', { willReadFrequently: true });

// What they stand on and jump onto, seen on a light and on a dark ground.
const BENEATH = { window: 'rgba(138,138,138,.2)', bar: 'rgba(138,138,138,.36)', text: 'rgba(138,138,138,.5)', shelf: 'rgba(138,138,138,.5)', floor: 'rgba(138,138,138,.42)' };
const WIDER = 'fight.ultra';                                   // (its tile is as wide as two: css/moves.js)

// What says most about a moment of these moves isn't only how much there is to see.
export const WORTHS = { 'fight.duel': (worth, shot) => inFight(worth, shot.lit, shot.theirs), 'fight.evil': (worth, shot) => isEvil(worth, shot.shut) };

// A scene with that companion alone in it: { play(key) → frames as it goes, close() }.
export async function open(id, scale, up) {
  let view = { width: ROOM * scale, height: (Math.min(up, UP) + OVER + FLOOR) * scale, dpr: 1, unit: 1, floorHigh: FLOOR * scale };
  const answers = new Map(), scene = { boxes: [], floor: 0, arrow: null };
  const show = createSceneShow({ canvas, view: () => view, check: async design => design, bring: async ids => Object.fromEntries(ids.map(one => [one, structuredClone(designs[one])])),
    scenery: (boxes, floor) => Object.assign(scene, { boxes, floor }), pretend: at => { scene.arrow = at; },
    tell: (type, data) => { if (data?.call) answers.set(data.call, data); if (type === 'failed' || type === 'refused') console.error(`${id}: ${data.text}`); } });
  const until = async (done, most) => { for (let i = 0; i < most && !done(); i++) await clock.step(STEP); return done(); };
  show.design(id, 1, JSON.stringify(designs[id]));
  show.show({ scene: 'wide', cast: [{ id, settings: {} }], call: 1 });
  if (!await until(() => answers.has(1), 300)) throw new Error(`${id} doesn't come`);
  for (let i = 0; i < 6; i++) await clock.step(STEP);
  const { showMe, inspect, on, commands } = show.runtime(), me = inspect.all[id], { play } = showMe;
  // (Who is put beside it for a move only stands there, and nobody joins in before they have begun with something of their own.)
  showMe.play = async (...what) => {
    const busy = inspect.cast.filter(one => one !== me && !one.idle);
    for (const one of busy) commands.run(one, async () => {});
    if (busy.length) await new Promise(done => { const off = on('frame', () => { if (busy.some(one => !one.idle && inspect.cast.includes(one))) return; off(); done(); }); });
    return play(...what);
  };
  return { me, scene, show, answers, until, measure: () => measure(me), async close() { const gone = show.destroy(); for (let i = 0; i < 20; i++) await clock.step(STEP); await gone; } };
}

// How high a companion is, in its own pixels.
const heights = new Map();
export async function heightOf(id) {
  if (!heights.has(id)) {
    clock.reset(1000, 1);
    const one = await open(id, 2, UP);
    const { up, side } = one.measure();
    heights.set(id, { up, side });
    await one.close();
  }
  return heights.get(id);
}

let last = null;                                               // where it was when it was last seen
const isSeen = me => !!me.bbox && me.alpha > 0.05;
export function shoot({ me, scene, show }, scale, key) {
  copy.width = canvas.width; copy.height = canvas.height;
  pen.drawImage(canvas, 0, 0);
  if (isSeen(me)) last = { ...me.bbox };
  const { boxes, floor, arrow } = scene, body = isSeen(me) ? { ...last } : null, them = show.runtime().inspect.cast.filter(one => one !== me && isSeen(one)), things = them.map(one => one.bbox);
  if (arrow) {
    const size = Math.max(2, Math.round(scale * 0.75)), x = Math.round(arrow.x), y = Math.round(arrow.y);
    drawArrow(pen, x, y, size);
    things.push({ l: x, r: x + ARROW.width * size, t: y, b: y + ARROW.height * size });
    // (Both of them are in it, as long as they fit.)
    const both = body && { l: Math.min(body.l, x), r: Math.max(body.r, x + ARROW.width * size), t: Math.min(body.t, y), b: body.b };
    if (both && both.r - both.l < WIDE - 4 * scale && both.b - both.t < HIGH - 2 * scale) Object.assign(body, both);
  }
  const shot = pen.getImageData(0, 0, copy.width, copy.height), corner = frameAt(shot, body, floor, scale, key === WIDER), { left, top } = corner;
  const others = things.map(({ l, r, t, b }) => ({ l: l - left, r: r - left, t: t - top, b: b - top }));
  return { pixels: cutOut(shot, corner), x: (last.l + last.r) / 2 - left, y: last.b - top, corner, others, boxes, floor, shut: me.pose.blink || me.pose.eyes === 'closed', lit: litBy(me.tint), theirs: Math.max(0, ...them.map(one => litBy(one.tint))) };
}

// A finished picture: what is beneath them, and over it the shot. (The lines of text only where somebody sits on them.)
function paint({ pixels, corner: { left, top }, boxes, floor }, key) {
  const picture = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH }), to = picture.getContext('2d'), over = document.createElement('canvas');
  Object.assign(over, { width: WIDE, height: HIGH }).getContext('2d').putImageData(new ImageData(pixels, WIDE, HIGH), 0, 0);
  for (const { kind, left: x, top: y, width, height } of boxes) if (kind !== 'text' || key === 'text') { to.fillStyle = BENEATH[kind]; to.fillRect(x - left, y - top, width, height); }
  to.fillStyle = BENEATH.floor;
  to.fillRect(0, floor - top, WIDE, HIGH);
  to.drawImage(over, 0, 0);
  if (key === WIDER) { const all = to.getImageData(0, 0, WIDE, HIGH); fadeSides(all.data); to.putImageData(all, 0, 0); }
  return picture;
}
const png = picture => picture.toDataURL('image/png').split(',')[1];

// How large a companion is drawn on its tiles: the same on all of them.
export async function scaleOf(id) {
  const { up, side } = await heightOf(id);
  return { up, side, scale: up <= 20 && side <= 13 ? 4 : up <= 27 && side <= 18 ? 3 : 2 };
}

// One move: { png, at, length, played, reason, moments }. at: seconds after it began, length: how long all of it took. pick: the moment somebody
// chose (momentOf in moment.js), or nothing. moments: how many to give besides, small and beside each other, to choose from.
export async function film(id, key, { scale, pick = null, moments = 0 }) {
  const { up } = await heightOf(id);
  clock.reset(1000, seedOf(`${id} ${key}`));
  last = null;
  const one = await open(id, scale, up);
  try {
    const standing = shoot(one, scale, key), shots = [], times = [];
    one.show.play(id, key, {}, 2);
    let frames = 0, every = EVERY;
    while (!one.answers.has(2) && frames * STEP < LONGEST * 1000) {
      await clock.step(STEP);
      if (++frames % every) continue;
      shots.push(shoot(one, scale, key)); times.push(Math.round(frames * STEP) / 1000);
      if (shots.length < 240) continue;
      for (let i = shots.length - 1; i > 0; i -= 2) { shots.splice(i, 1); times.splice(i, 1); }
      every *= 2;
    }
    const { played = true, reason = 'long' } = one.answers.get(2) ?? {}, say = WORTHS[key] ?? (worth => worth), worths = shots.map(shot => say(worthOf(shot, standing), shot));
    const at = shots.length ? momentOf(worths, times, pick) : null;
    const answer = { played, reason, at: at === null ? null : times[at], length: times.at(-1) ?? 0, worth: at === null ? 0 : Math.round(worths[at]), png: at === null ? null : png(paint(shots[at], key)) };
    if (moments && shots.length) {
      const sheet = Object.assign(document.createElement('canvas'), { width: moments * WIDE / 2, height: HIGH / 2 }), to = sheet.getContext('2d'), which = Array.from({ length: moments }, (_, i) => Math.round(i * (shots.length - 1) / (moments - 1)));
      to.imageSmoothingEnabled = false;
      which.forEach((n, i) => to.drawImage(paint(shots[n], key), i * WIDE / 2, 0, WIDE / 2, HIGH / 2));
      Object.assign(answer, { moments: png(sheet), times: which.map(n => times[n]) });
    }
    return answer;
  } finally { await one.close(); }
}

// Many moments of each move under each other, with their keys and seconds: for a person to choose from. The one that was taken is marked.
export async function sheet(all) {
  const LABEL = 14, row = HIGH / 2 + LABEL, sheet = Object.assign(document.createElement('canvas'), { width: Math.max(1, ...all.map(({ times }) => times.length)) * WIDE / 2, height: Math.max(1, all.length) * row }), to = sheet.getContext('2d');
  to.fillStyle = '#D2D2D2'; to.fillRect(0, 0, sheet.width, sheet.height);
  to.font = '11px sans-serif'; to.textBaseline = 'top';
  for (const [i, { key, times, picture, at }] of all.entries()) {
    const image = new Image();
    image.src = `data:image/png;base64,${picture}`;
    await image.decode();
    to.drawImage(image, 0, i * row + LABEL);
    const taken = times.reduce((best, time, n) => (Math.abs(time - at) < Math.abs(times[best] - at) ? n : best), 0);
    times.forEach((time, n) => { to.fillStyle = n === taken ? '#C00020' : '#1A1A1A'; to.fillText(n ? time.toFixed(1) : `${key} ${time.toFixed(1)}`, n * WIDE / 2 + 2, i * row + 1); });
  }
  return png(sheet);
}
