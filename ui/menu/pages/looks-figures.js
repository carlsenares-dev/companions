// What the kinds on the tab Looks are made of (looks.js): one choice, large and with its name under it, or as a dot; those that stand
// together; and the pictures in them, every one of a kind at one scale.
//
// Whatever the pointer or the keyboard is on is tried on in the big picture and saved only when it's pressed. Every picture shows what was
// chosen, not the companion as it looks on the screen at that moment: it can have another one's colors for a while.
import { blockKey } from '../../../engine/building.js';
import { hatHere } from '../../../engine/outfits.js';
import { colorOf } from '../../../engine/pixels.js';
import { chutePixels } from '../../../engine/props.js';
import { settingsOf, wornOf } from '../../../engine/settings.js';
import { lookFor, recipe } from '../../../engine/skins.js';
import { blockPicture } from '../../blocks.js';
import { fitScale, picture, sprites } from '../../portrait.js';
import { beside, icon } from '../parts.js';
import { dots, pic, scaleIn } from '../pics.js';
import { h, part } from '../tree.js';

// How large a picture is at most, in points, and how many of them each of its pixels gets. A hat goes over the highest of them, and the
// suits of a player skin a little further still (`over`): so they don't make all the others smaller.
const BARE = { head: 'none', body: 'none' }, MOST = 5, SKIN = { w: 88, h: 72 }, WORN = { head: { w: 88, h: 84, over: 0 }, body: { w: 88, h: 88, over: 4 } }, CANOPY = { w: 88, h: 30 }, BLOCK = { w: 88, h: 56 };
// All of a kind in one size: { h, scale }. No higher than the highest of them needs, so the rows of a flat companion don't lie far apart.
const LEAST = 40;                            // (the sign for nothing has room in it)
function sizeOf(them, { w, h: high, over = 0 }) {
  const all = sprites(them), scale = Math.min(...all.map(one => scaleIn(one, w, high + over, MOST))) / dots();
  return { h: all.some(one => one.missed) ? high : Math.min(high, Math.max(LEAST, Math.ceil(Math.max(...all.map(one => one.h)) * scale))), scale };
}

// It in one of its skins, with what somebody chose to take the color. (The engine keeps only the newest few looks of such a choice, and
// here are more beside each other: without this each of them would be another one at every drawing.)
const painted = new WeakMap();
function lookOf(design, key, paint) {
  if (recipe(key)?.hex) return lookFor(design, key, paint);
  const choice = JSON.stringify(paint);
  if (painted.get(design)?.choice !== choice) painted.set(design, { choice, looks: new Map() });
  const { looks } = painted.get(design);
  if (!looks.has(key)) looks.set(key, lookFor(design, key, paint));
  return looks.get(key);
}

// What a canopy is colored with in a look, square by square, over the head of one that is so many rows high: where that is always the same, two
// parachutes can't be told from each other. (Plain, since every pattern is made of these colors. A shine goes over some in about three seconds,
// and how far up it comes depends on the place.)
const canopies = new WeakMap(), HAND = [0, 0], MOMENTS = Array.from({ length: 17 }, (_, i) => i * 200);
function colorsOfCanopy(look, rows) {
  if (!canopies.has(look)) {
    const { canopy } = chutePixels(1, -rows, HAND, HAND);
    canopies.set(look, MOMENTS.map(now => canopy.map(([c, r, tag]) => colorOf(tag, c, r, now, look))).join().toLowerCase());
  }
  return canopies.get(look);
}

// Everything a kind is made from: how the companion is set (now) and what of that it wears (worn), how one of its choices is saved, and the
// pictures.
export function looksOf(place, does, me) {
  const { design } = me, { id } = design, now = settingsOf(me), worn = wornOf(me), look = lookOf(design, worn.skin, now.paint);
  let bare = null;
  return {
    place, does, me, now, worn,
    set: (partial, words) => does.set(id, partial, words),
    // One choice. focus: its key. trying: what the big picture wears while the pointer or the keyboard is on it. says: what a screen reader
    // calls it, if there is more to say than its name. dot: only that color, small, and not a picture.
    figure({ focus, label, on, picture: its, dot = null, mark = null, trying = null, pick, says = label }) {
      const tries = event => does.tryOn(trying && { id, ...trying }, event);
      return h('button', { type: 'button', key: focus, 'data-focus': focus, class: `choice${on ? ' on' : ''}${dot ? ' dot' : ''}`, 'aria-pressed': String(on), 'aria-label': says, title: dot ? label : null, onclick: () => pick(),
        onpointerenter: tries, onfocusin: event => { if (event.currentTarget.matches(':focus-visible')) tries(event); }, onfocusout: event => does.tryOn(null, event) },
      dot ? h('i', { style: { background: dot } }) : [its, mark, h('small', { key: 'name', dir: 'auto' }, label)]);
    },
    // ---------- the pictures ----------
    skin(key) { bare ??= sizeOf([[design, lookFor(design, 'original'), BARE]], SKIN); return pic(me, { ...SKIN, ...bare, outfit: BARE, look: lookOf(design, key, now.paint) }); },
    // It in what it wears, with each of these hats, or in each of these clothes, and as high as those the sign for nothing.
    dressed(slot, keys) {
      const box = WORN[slot], outfits = keys.map(key => ({ ...worn.outfit, [slot]: slot === 'head' ? hatHere(design, key) : key })), size = sizeOf(outfits.map(outfit => [design, look, outfit]), box);
      return { pictures: outfits.map(outfit => pic(me, { ...box, ...size, look, outfit })), nothing: h('span', { class: 'none', key: 'none', style: { height: `${size.h}px` } }, icon('none')) };
    },
    canopy: chute => pic(me, { ...CANOPY, look, top: true, most: MOST, chute }),
    canopyColors: color => colorsOfCanopy(color === 'match' ? look.whole ?? look : lookFor(design, color), me.shapes.normal.bh + me.shapes.normal.leg),      // (as it's drawn: engine/companion.js)
    block: kind => part({ key: 'block', me, facts: [look.id, blockKey(kind)], build() {
      const one = blockPicture({ design, look }, kind);
      return picture(one, fitScale([one], BLOCK.w, BLOCK.h, MOST));
    } }),
  };
}

const areLarge = them => them.some(one => !one.props.class.endsWith(' dot'));

// Choices of a kind beside each other: one stop for the Tab key. label: what they are, for a screen reader. more: what else stands at their end.
export function figures({ does }, label, them, more = null) {
  const isOn = them.findIndex(one => one.props['aria-pressed'] === 'true');
  const row = beside(does, { class: areLarge(them) ? 'figures' : 'marks', key: `of ${label}`, role: 'group', 'aria-label': label, onpointerleave: event => does.tryOn(null, event) }, them, isOn);
  return { ...row, children: [...row.children, more].filter(Boolean) };
}
// The same under a small heading, where a kind has more than one group. tried: the name of the one that is tried on, for those that have none
// under them.
export function group(its, title, them, { more = null, tried = null } = {}) {
  if (!them.length && !more) return null;
  return h('div', { class: areLarge(them) ? 'some large' : 'some', key: `some ${title}` }, h('h3', {}, title, tried ? h('span', { key: 'tried', 'aria-hidden': 'true' }, tried) : null), figures(its, title, them, more));
}
