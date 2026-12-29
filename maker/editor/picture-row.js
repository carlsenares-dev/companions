// The row of an animation's pictures under the grid, small and in their order, and the line over it with what can be done
// with the one that is open. A press opens one. It's moved by dragging it along the row, or with the two arrows; the row
// scrolls by itself. With 24 pictures it stays quick: only those that look different are drawn again.
//
//   const row = createRow(parent, { t, on: { open(i), add(), shift(i, to), remove(i), time(ms, i) } })     time: how long that one is to show
//   row.show({ pictures, colors, open, back }, { says })     what row() in play-work.js gives. says: one sentence that has the line's place for a moment, or null
//   row.mark(i)         that one is on beside the grid now, or null: none of them is
//   row.destroy()
import { LIMITS } from '../../engine/design-check.js';
import { oneStop, seg } from '../../ui/dom.js';
import { whenLost } from '../../ui/lost.js';
import { button, h, redraw } from './kit.js';
import { PACES } from './play-work.js';

const FAR = 6, EDGE = 36, STEP = 9;                            // CSS pixels: from where on a press is a drag; how close to an end the row scrolls, and how far in a frame
const WIDE = 88, FEW = 4;                                      // how wide a small picture may be; from how few on it's said how many there is room for

// The part of the grid something is colored in, over all pictures: [first column, first row, columns, rows]. So a small
// picture shows the companion as large as it can, and a hop is still seen to be up in the air.
export function seenPart(arts) {
  let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
  for (const art of arts) art.forEach((row, r) => {
    const first = row.search(/[^.]/);
    if (first < 0) return;
    left = Math.min(left, first); right = Math.max(right, row.search(/\.*$/) - 1); top = Math.min(top, r); bottom = Math.max(bottom, r);
  });
  return bottom < 0 ? [0, 0, arts[0][0].length, arts[0].length] : [left, top, right - left + 1, bottom - top + 1];
}
// Where one that is dragged comes to lie: its place in the row afterwards. middles: where the middles of all of them are, from
// first to last, x: where the pointer is.
export const placeAt = (middles, i, x, rtl = false) => middles.filter((middle, n) => n !== i && (rtl ? middle > x : middle < x)).length;

// Which picture is on now, when all that's known is its look: two that are the same share one (../../engine/lay-plays.js).
// order: the pictures of a round, one after the other; at: the place in it of the one before, -1 at first. Gives the next place
// that has that look, or -1.
export function placeOf(look, looks, order, at) {
  for (let n = 1; n <= order.length; n++) { const place = (at + n) % order.length; if (looks[order[place]] === look) return place; }
  return -1;
}

// Draws a part of a picture as large as fits in [width, height] CSS pixels, in whole pixels of the screen.
export function drawPicture(canvas, { art, colors, part: [left, top, w, tall], room: [width, height] }) {
  const dpr = devicePixelRatio || 1, k = Math.max(1, Math.floor(Math.min(width * dpr / w, height * dpr / tall)));
  if (canvas.width !== w * k || canvas.height !== tall * k) {
    canvas.width = w * k; canvas.height = tall * k;
    Object.assign(canvas.style, { width: `${w * k / dpr}px`, height: `${tall * k / dpr}px` });
  }
  const pen = canvas.getContext('2d');
  pen.clearRect(0, 0, canvas.width, canvas.height);
  for (let r = 0; r < tall; r++) for (let c = 0; c < w; c++) { const color = colors[art[top + r]?.[left + c]]; if (color) { pen.fillStyle = color; pen.fillRect(c * k, r * k, k, k); } }
}

// The three speeds. For all pictures they say how fast it goes (FAST), for one how long that stays (STAYS). value: null when
// it's different ones.
export const FAST = { quick: 'play.quick', normal: 'play.normal', slow: 'play.slow' }, STAYS = { quick: 'play.short', normal: 'play.normal', slow: 'play.long' };
export const paces = (t, words, { label, focus, value, pick }) => seg({ label, focus, value, options: Object.keys(PACES).map(one => [one, t(words[one]), t('play.for', { n: PACES[one] / 1000 })]), onPick: one => pick(PACES[one]) });

export function createRow(parent, { t, on }) {
  const line = h('div', { class: 'ed-row-line' }), called = h('span', { class: 'ed-label', role: 'status' }), row = h('div', { class: 'ed-pictures', role: 'group', 'aria-label': t('play.row') }), end = h('span', { class: 'ed-row-end', hidden: true }), drop = h('i', { class: 'ed-drop', 'aria-hidden': 'true', hidden: true });
  const cards = new Map();                                     // a picture's key -> { el, canvas, nth, pace, drawn }
  let now = null, opened = null;
  row.append(end, drop);
  parent.append(line, row);
  oneStop(row);
  const rightToLeft = () => getComputedStyle(row).direction === 'rtl';

  // ---------- the pictures ----------
  const indexOf = el => now.pictures.findIndex(({ key }) => cards.get(key)?.el === el);
  function cardOf(key) {
    const canvas = h('canvas', { 'aria-hidden': 'true', width: 1, height: 1 }), nth = h('b', {}), pace = h('small', {});
    const el = h('button', { type: 'button', class: 'ed-picture', 'data-focus': `picture:${key}`, onclick: () => { if (!dragged) on.open(indexOf(el)); } }, h('span', { class: 'ed-picture-pic' }, canvas), h('span', { class: 'ed-picture-of' }, nth, pace));
    return { el, canvas, nth, pace, drawn: null };
  }
  function draw({ pictures, colors }) {
    const part = seenPart(pictures.map(({ art }) => art)), high = row.querySelector('.ed-picture-pic')?.clientHeight || 52, look = JSON.stringify([part, high, devicePixelRatio, colors]);
    for (const { key, art } of pictures) {
      const card = cards.get(key);
      if (card.drawn?.art === art && card.drawn.look === look) continue;
      card.drawn = { art, look };
      drawPicture(card.canvas, { art, colors, part, room: [WIDE, high] });
    }
  }
  const unheard = whenLost(() => { for (const card of cards.values()) { card.drawn = null; card.canvas.width = 0; } if (now) draw(now); });
  // The open one into sight, when it's another one than before. (Only the row moves, never what is around it.)
  function reveal(el) {
    const a = row.getBoundingClientRect(), b = el.getBoundingClientRect(), beside = b.width / 2;
    if (b.left < a.left + beside) row.scrollLeft -= a.left + beside - b.left; else if (b.right > a.right - beside) row.scrollLeft += b.right - a.right + beside;
  }

  // ---------- the line over them ----------
  // (What a button does goes by what is open when it's pressed: one nothing is different about stays there. See redraw.)
  function lineOver({ pictures, open }, { says: text }) {
    const n = pictures.length, room = LIMITS.pictures - n, { pace } = pictures[open], small = (name, label, press, why = null) => button({ name, label, cls: 'ed-small', focus: `row:${name}`, why, press: (_, no) => { if (!no) press(); } });
    const right = rightToLeft() ? -1 : 1;
    const move = (name, label, by) => small(name, t(label), () => on.shift(now.open, now.open + by),
      open + by < 0 ? t('play.isFirst') : open + by >= n ? t('play.isLast') : null);
    if (called.textContent !== t('play.of', { i: open + 1, n })) called.textContent = t('play.of', { i: open + 1, n });
    redraw(line, called, text ? h('p', { class: 'ed-words', role: 'status' }, text)
      : paces(t, STAYS, { label: t('play.stays'), focus: 'pace', value: pace, pick: ms => on.time(ms, now.open) }),
    h('span', { class: 'ed-grow' }),
    button({ name: 'plus', label: t('play.add'), title: t('play.addHow'), cls: 'btn ed-add', text: room > 0 && room < FEW ? t('play.addRoom', { n: room }) : t('play.add'), focus: 'row:add', why: room <= 0 ? t('play.most', { n: LIMITS.pictures }) : null, press: (_, no) => { if (!no) on.add(); } }),
    move('left', 'play.earlier', -right), move('right', 'play.later', right),
    small('trash', t('play.remove'), () => on.remove(now.open)));
  }

  // ---------- dragging one along ----------
  // (With a mouse or a pen. A finger scrolls the row; it has the arrows.)
  let press = null, dragged = false, frame = 0;                // press: { id, i, el, from, x, to }
  function place() {
    const all = now.pictures.map(({ key }) => cards.get(key).el.getBoundingClientRect()), box = row.getBoundingClientRect(), by = press.x - press.from;
    const rtl = rightToLeft();
    press.to = placeAt(all.map(one => (one.left + one.right) / 2), press.i, press.x, rtl);
    press.el.style.transform = `translateX(${by + row.scrollLeft - press.scrolled}px)`;
    // (The line stands where it would go: beside the picture that comes after it, or after the last one.)
    const others = all.filter((_, n) => n !== press.i), next = others[press.to], last = others.at(-1);
    drop.hidden = press.to === press.i || !last;
    if (!drop.hidden) {
      const edge = next ? next[rtl ? 'right' : 'left'] : last[rtl ? 'left' : 'right'];
      drop.style.left = `${edge - box.left + row.scrollLeft - 2}px`;
    }
  }
  function along() {
    frame = 0;
    if (!press || !dragged) return;
    const box = row.getBoundingClientRect(), by = press.x < box.left + EDGE ? -STEP : press.x > box.right - EDGE ? STEP : 0, was = row.scrollLeft;
    row.scrollLeft += by;
    if (row.scrollLeft !== was) { place(); frame = requestAnimationFrame(along); }
  }
  function letGo(drops) {
    if (!press) return;
    const { i, to, el, id } = press;
    press = null;
    cancelAnimationFrame(frame); frame = 0;
    try { row.releasePointerCapture(id); } catch { /* it's gone already */ }
    el.style.transform = ''; el.classList.remove('ed-dragged'); drop.hidden = true;
    if (drops && dragged && to !== i) on.shift(i, to);
    setTimeout(() => { dragged = false; });                    // (the click that follows is part of it)
  }
  row.addEventListener('pointerdown', e => {
    const el = e.target.closest('.ed-picture');
    if (press) letGo(false);
    if (!el || e.button !== 0 || e.pointerType === 'touch') return;
    press = { id: e.pointerId, i: indexOf(el), el, from: e.clientX, x: e.clientX, to: indexOf(el), scrolled: row.scrollLeft };
  });
  row.addEventListener('pointermove', e => {
    if (e.pointerId !== press?.id) return;
    if (!(e.buttons & 1)) { letGo(false); return; }
    press.x = e.clientX;
    if (!dragged) {
      if (Math.abs(press.x - press.from) < FAR || now.pictures.length < 2) return;
      dragged = true;
      press.el.classList.add('ed-dragged');
      try { row.setPointerCapture(press.id); } catch { /* one that a test made up can't be held */ }
    }
    place();
    if (!frame) frame = requestAnimationFrame(along);
  });
  row.addEventListener('pointerup', e => { if (e.pointerId === press?.id) letGo(true); });
  for (const type of ['pointercancel', 'lostpointercapture']) row.addEventListener(type, e => { if (e.pointerId === press?.id) letGo(false); });

  const resized = new ResizeObserver(() => { if (now) draw(now); });
  resized.observe(row);

  return {
    show(next, more) {
      if (press && next.pictures[press.i]?.key !== now.pictures[press.i]?.key) letGo(false);   // (it's another row now)
      now = next;
      const { pictures, open, back } = next, n = pictures.length, keys = new Set(pictures.map(({ key }) => key)), active = row.getRootNode().activeElement, had = row.contains(active);
      for (const [key, { el }] of cards) if (!keys.has(key)) { cards.delete(key); el.remove(); }
      pictures.forEach(({ key, pace, ms }, i) => {
        if (!cards.has(key)) cards.set(key, cardOf(key));
        const { el, nth, pace: says } = cards.get(key), label = t('play.card', { i: i + 1, n, pace: t(STAYS[pace]) });
        if (row.children[i] !== el) row.insertBefore(el, row.children[i]);
        if (nth.textContent !== String(i + 1)) nth.textContent = i + 1;
        if (says.textContent !== t(STAYS[pace])) says.textContent = t(STAYS[pace]);
        if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
        el.title = t('play.for', { n: Math.round(ms / 10) / 100 });
        el.setAttribute('aria-pressed', String(i === open)); el.tabIndex = i === open ? 0 : -1;
      });
      // Behind the last one: that it goes back from there, or, beside the only one, how it comes to move.
      const after = n < 2 ? t('play.alone') : back ? t('play.andBack') : '';
      if (end.textContent !== after) end.textContent = after;
      end.hidden = !after; end.classList.toggle('ed-alone', n < 2);
      const { key } = pictures[open], { el } = cards.get(key);
      // (Whoever goes along the row with the keyboard stays in it, also where the one it was on is gone.)
      if (had && row.getRootNode().activeElement !== active) (active.isConnected ? active : el).focus({ preventScroll: true });
      lineOver(next, more);
      draw(next);
      if (opened !== key) { opened = key; reveal(el); }
    },
    mark(i) {
      const el = cards.get(now?.pictures[i]?.key)?.el, was = row.querySelector('.ed-on');
      if (was !== el) { was?.classList.remove('ed-on'); el?.classList.add('ed-on'); }
    },
    destroy() { letGo(false); unheard(); resized.disconnect(); },
  };
}
