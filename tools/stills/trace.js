// What goes on in a move, moment by moment, for tools/move-times.mjs: the same scene, clock and chance as its still picture has (film.js),
// but instead of one picture it gives a row of numbers for each of them. times.js reads from those where the move's own thing begins and ends.
//
//   trace(id, key, { scale, pictures })   { id, key, scale, played, reason, words, rows }. rows: one for each moment, its values in the order of
//                                         FIELDS (times.js); a word is its place in `words`. With pictures also a small one of each moment, one
//                                         pixel to each of the companion's, and where the windows and the floor are in them
//   sheet(all)                            plays moves again and lays such pictures of them under each other, for people to look at
import { clock, seedOf } from '/preview/gallery/clock.js';
import { count } from '/engine/particles.js';
import { doing } from '/engine/records.js';
import { props } from '/engine/stage.js';
import { EVERY, LONGEST, STEP, WORTHS, heightOf, open, shoot } from './film.js';
import { worthOf } from './moment.js';
import { FIELDS } from './times.js';

const OTHER = 60;                                              // so different, all three colors together, are two pixels that aren't the same
const canvas = document.getElementById('canvas');
const tenth = n => Math.round(n * 10) / 10, hundredth = n => Math.round(n * 100) / 100;
// What it is at, and as a part of what: "walk<headbunt".
const chainOf = me => { const all = []; for (let r = doing(me); r; r = r.outer) all.push(r.id); return all.join('<'); };
// How it holds itself. An arm or anything else on its way from one place to another is '#', wherever it is just then.
const poseOf = (me, { eyes, blink, stride, swap, tail, ...pose } = me.pose) => JSON.stringify([me.view, pose], (_, value) => (typeof value === 'number' && !Number.isInteger(value) ? '#' : typeof value === 'function' ? 'moves' : value));
const thingOf = (prop, me) => `${prop.kind ?? 'thing'}${prop.owner && prop.owner !== me ? `@${prop.owner.design?.id ?? ''}` : ''}`;
const differs = (a, i, b, j) => (a[i + 3] > 127) !== (b[j + 3] > 127) || (a[i + 3] > 127 && Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]) > OTHER);

// How much of it (0 to 1) looks another way than when it stood there at first: both pictures laid over each other by its feet.
function unlike(now, at, first, from, { width }) {
  const wide = at.r - at.l, high = at.b - at.t;
  let all = 0, other = 0;
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const i = ((at.b - 1 - y) * width + at.l + x) * 4, j = ((from.b - 1 - y) * width + from.l + x) * 4;
    if (!(now[i + 3] > 127) && !(first[j + 3] > 127)) continue;
    all++;
    if (differs(now, i, first, j)) other++;
  }
  return all ? other / all : 0;
}

export async function trace(id, key, { scale, pictures = null }) {
  const { up } = await heightOf(id);
  clock.reset(1000, seedOf(`${id} ${key}`));
  const one = await open(id, scale, up);
  try {
    const words = new Map(), word = text => { if (!words.has(text)) words.set(text, words.size); return words.get(text); };
    const width = Math.round(canvas.width / scale), height = Math.round(canvas.height / scale), rows = [];
    const inside = ({ l, r, t, b }) => ({ l: Math.max(0, Math.round(l / scale)), r: Math.min(width, Math.round(r / scale)), t: Math.max(0, Math.round(t / scale)), b: Math.min(height, Math.round(b / scale)) });
    const sides = ({ l, t, r, b }) => [l, t, r, b];
    const standing = shoot(one, scale, key), say = WORTHS[key] ?? (worth => worth);
    let first = null, before = null;
    const look = time => {
      const { me, show } = one, shot = time ? shoot(one, scale, key) : standing, isSeen = !!me.bbox && me.alpha > 0.05, others = show.runtime().inspect.cast.filter(o => o !== me);
      const picture = new OffscreenCanvas(width, height), pen = picture.getContext('2d', { willReadFrequently: true });
      pen.imageSmoothingEnabled = false;
      pen.drawImage(canvas, 0, 0, width, height);
      const { data } = pen.getImageData(0, 0, width, height), box = isSeen ? inside(me.bbox) : null;
      let moved = 0;
      if (before) for (let i = 0; i < data.length; i += 4) if (differs(data, i, before, i)) moved++;
      if (!first && box) first = { data, box };
      const row = { time, worth: time ? Math.round(say(worthOf(shot, standing), shot)) : 0, doing: word(chainOf(me)), x: tenth(me.x / scale), y: tenth(me.y / scale), jump: tenth(me.jump / scale), turn: hundredth(me.rot), alpha: hundredth(me.alpha), sink: tenth(me.sink ?? 0),
        pose: word(poseOf(me)), extra: word(String(typeof me.pose.swap === 'object' ? JSON.stringify(me.pose.swap) : typeof me.pose.swap)), eyes: word(`${me.pose.eyes}${me.pose.blink ? '*' : ''}`), moving: me.moving ? 1 : 0, rest: word(me.anchor?.rest ?? ''), box: box && sides(box),
        unlike: first && box ? hundredth(unlike(data, box, first.data, first.box, { width })) : 0, moved, things: word([...props].map(prop => thingOf(prop, me)).sort().join(',')), bits: count(), wide: tenth(me.shape.bw), high: tenth(me.shape.bh),
        others: others.map(o => [word(o.design.id), word(chainOf(o)), word(poseOf(o)), hundredth(o.rot), tenth(o.jump / scale), hundredth(o.alpha), o.moving ? 1 : 0, o.bbox && o.alpha > 0.05 ? sides(inside(o.bbox)) : null]) };
      rows.push(FIELDS.map(field => row[field]));
      pictures?.push(picture);
      before = data;
    };
    look(0);
    one.show.play(id, key, {}, 2);
    for (let frames = 1; !one.answers.has(2) && (frames - 1) * STEP < LONGEST * 1000; frames++) {
      await clock.step(STEP);
      if (frames % EVERY === 0) look(Math.round(frames * STEP) / 1000);
    }
    const { played = true, reason = 'long' } = one.answers.get(2) ?? {};
    const { boxes, floor } = one.scene, windows = boxes.filter(({ kind }) => kind === 'window').map(({ left, top, width: wide, height: high }) => [left, top, wide, high].map(n => n / scale));
    return { id, key, scale, played, reason, words: [...words.keys()], rows, ...(pictures && { pictures, windows, floor: floor / scale }) };
  } finally { await one.close(); }
}

// Of each move the picture that tells most, then twelve from its beginning to its end, on light ground those that are of the thing itself.
// all: [{ id, key, scale, from, still, to, label }]
export async function sheet(all) {
  const SHOWN = 12, LABEL = 14, GAP = 2, strips = [];
  for (const { id, key, scale, from, still, to, label } of all) {
    const { rows, pictures, windows, floor } = await trace(id, key, { scale, pictures: [] }), at = rows.map(([time]) => time), { width, height } = pictures[0];
    const strip = Object.assign(document.createElement('canvas'), { width: (width + GAP) * (SHOWN + 1), height: height + LABEL + GAP }), pen = strip.getContext('2d');
    pen.fillStyle = '#FFFFFF'; pen.fillRect(0, 0, strip.width, strip.height);
    pen.font = '11px sans-serif'; pen.textBaseline = 'top';
    pen.fillStyle = '#1A1A1A'; pen.fillText(label, 2, 2);
    [still, ...Array.from({ length: SHOWN }, (_, n) => at.at(-1) * n / (SHOWN - 1))].forEach((time, column) => {
      const i = at.reduce((best, one, k) => (Math.abs(one - time) < Math.abs(at[best] - time) ? k : best), 0);
      pen.save(); pen.translate(column * (width + GAP), LABEL); pen.beginPath(); pen.rect(0, 0, width, height); pen.clip();
      pen.fillStyle = at[i] >= from && at[i] <= to ? '#DDE6DD' : '#A8A8A8'; pen.fillRect(0, 0, width, height);
      pen.fillStyle = 'rgba(90,90,90,.3)';
      for (const box of windows) pen.fillRect(...box);
      pen.fillRect(0, floor, width, height);
      pen.drawImage(pictures[i], 0, 0);
      pen.fillStyle = '#1A1A1A'; pen.fillText(at[i].toFixed(1), 2, 2);
      pen.restore();
    });
    strips.push(strip);
  }
  const paper = Object.assign(document.createElement('canvas'), { width: Math.max(...strips.map(one => one.width)), height: strips.reduce((sum, one) => sum + one.height, 0) }), pen = paper.getContext('2d');
  let top = 0;
  for (const strip of strips) { pen.drawImage(strip, 0, top); top += strip.height; }
  return paper.toDataURL('image/png').split(',')[1];
}
