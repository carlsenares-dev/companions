// What the kinds on the tab Looks are made of (looks.js): one choice, large and with its name under it, or as a dot; those that stand
// together; and the pictures in them, every one of a kind at one scale.
//
// Whatever the pointer or the keyboard is on is tried on in the big picture and saved only when it's pressed. Every picture shows what was
// chosen, not the companion as it looks on the screen at that moment: it can have another one's colors for a while.
import { settingsOf, wornOf } from '../../../engine/settings.js';
import { lookFor } from '../../../engine/skins.js';
import { blockPicture } from '../../blocks.js';
import { fitScale, picture, sprites } from '../../portrait.js';
import { beside, icon } from '../parts.js';
import { dots, pic, scaleIn } from '../pics.js';
import { h, part } from '../tree.js';

// How large a picture is, in points, and how many of them each of its pixels gets at most. A hat goes over the highest of them, and the
// suits of a player skin a little further still (`over`): so they don't make all the others smaller.
const BARE = { head: 'none', body: 'none' }, MOST = 5, SKIN = { w: 88, h: 62 }, WORN = { head: { w: 88, h: 72, over: 0 }, body: { w: 88, h: 72, over: 4 } }, CANOPY = { w: 88, h: 30 }, BLOCK = { w: 88, h: 56 };
const scaleOf = (them, w, high) => Math.min(...sprites(them).map(one => scaleIn(one, w, high, MOST))) / dots();

// It in one of its skins, with what somebody chose to take the color. (The engine keeps only the newest few looks of such a choice, and
// here are more beside each other: without this each of them would be another one at every drawing.)
const painted = new WeakMap();
function lookOf(design, key, paint) {
  const choice = JSON.stringify(paint);
  if (painted.get(design)?.choice !== choice) painted.set(design, { choice, looks: new Map() });
  const { looks } = painted.get(design);
  if (!looks.has(key)) looks.set(key, lookFor(design, key, paint));
  return looks.get(key);
}

// Everything a kind is made from: how the companion is set (now) and what of that it wears (worn), how one of its choices is saved, and the
// pictures.
export function looksOf(place, does, me) {
  const { design } = me, { id } = design, now = settingsOf(me), worn = wornOf(me), look = lookOf(design, worn.skin, now.paint);
  let scale = 0;
  return {
    place, does, me, now, worn,
    set: (partial, words) => does.set(id, partial, words),
    // One choice. focus: its key. trying: what the big picture wears while the pointer or the keyboard is on it. says: what a screen reader
    // calls it, if there is more to say than its name. dot: only that color, small, and not a picture. picture: null for the one that is nothing.
    figure({ focus, label, on, picture: its = null, dot = null, mark = null, trying = null, pick, says = label }) {
      const tries = () => does.tryOn(trying && { id, ...trying });
      return h('button', { type: 'button', key: focus, 'data-focus': focus, class: `choice${on ? ' on' : ''}${dot ? ' dot' : ''}`, 'aria-pressed': String(on), 'aria-label': says, title: dot ? label : null, onclick: () => pick(),
        onpointerenter: tries, onfocusin: event => { if (event.currentTarget.matches(':focus-visible')) tries(); }, onfocusout: () => does.tryOn(null) },
      dot ? h('i', { style: { background: dot } }) : [its ?? h('span', { class: 'none', key: 'none' }, icon('none')), mark, h('small', { key: 'name', dir: 'auto' }, label)]);
    },
    // ---------- the pictures ----------
    skin(key) { scale ||= scaleOf([[design, lookFor(design, 'original'), BARE]], SKIN.w, SKIN.h); return pic(me, { ...SKIN, outfit: BARE, look: lookOf(design, key, now.paint), scale }); },
    // It in what it wears, with each of these hats, or in each of these clothes.
    dressed(slot, keys) {
      const { over, ...box } = WORN[slot], outfits = keys.map(key => ({ ...now.outfit, [slot]: key })), all = scaleOf(outfits.map(outfit => [design, look, outfit]), box.w, box.h + over);
      return outfits.map(outfit => pic(me, { ...box, over, look, outfit, scale: all }));
    },
    canopy: chute => pic(me, { ...CANOPY, look, top: true, most: MOST, chute }),
    block: (kind, kinds) => part({ key: 'block', me, facts: [look.id], build() { const all = kinds.map(one => blockPicture({ design, look }, one)); return picture(all[kinds.indexOf(kind)], fitScale(all, BLOCK.w, BLOCK.h, MOST)); } }),
  };
}

const areLarge = them => them.some(one => !one.props.class.endsWith(' dot'));

// Choices of a kind beside each other: one stop for the Tab key. label: what they are, for a screen reader. more: what else stands at their end.
export function figures({ does }, label, them, more = null) {
  const isOn = them.findIndex(one => one.props['aria-pressed'] === 'true');
  const row = beside(does, { class: areLarge(them) ? 'figures' : 'small-ones', key: `of ${label}`, role: 'group', 'aria-label': label, onpointerleave: () => does.tryOn(null) }, them, isOn);
  return { ...row, children: [...row.children, more].filter(Boolean) };
}
// The same under a small heading, where a kind has more than one group. tried: the name of the one that is tried on, for those that have none
// under them.
export function group(its, title, them, { more = null, tried = null } = {}) {
  if (!them.length && !more) return null;
  return h('div', { class: areLarge(them) ? 'some large' : 'some', key: `some ${title}` }, h('h3', {}, title, tried ? h('span', { key: 'tried', 'aria-hidden': 'true' }, tried) : null), figures(its, title, them, more));
}
