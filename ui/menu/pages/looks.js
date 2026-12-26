// The tab Looks of a companion's page: its skins, its hat and clothes, what a player skin builds with, its size and its parachute. What a
// person made themselves, skins and the companion, is in looks-yours.js, the size in looks-size.js.
//
// Whatever the pointer or the keyboard is on is tried on in the big picture and saved only when it's pressed. Everything small is drawn as
// it was chosen, not as the companion on the screen looks at that moment: it can have another one's colors for a while.
import { possible, can } from '../../../engine/catalog.js';
import { OUTFITS, wardrobe } from '../../../engine/outfits.js';
import { CHUTE_PATTERNS } from '../../../engine/props.js';
import { asChosen, isOwnSkin, settingsOf, wornOf } from '../../../engine/settings.js';
import { SKINS, lookFor, skinsFor } from '../../../engine/skins.js';
import { blockPicture } from '../../blocks.js';
import { blockName, clothesName, hatName, patternName, skinName } from '../../content.js';
import { fitScale, picture, sprites } from '../../portrait.js';
import { t } from '../../strings.js';
import { beside, btn, group, icon } from '../parts.js';
import { dots, pic, scaleIn } from '../pics.js';
import { h, part } from '../tree.js';
import { leaveSize, size } from './looks-size.js';
import { copyThis, madeByYou, recolor, yourLines, yours } from './looks-yours.js';

const BARE = { head: 'none', body: 'none' }, SKIN = { w: 40, h: 40 }, WORN = { w: 45, h: 50 }, SUIT = { ...WORN, over: 4 }, CLOTH = { w: 26, h: 12 }, BLOCK = { w: 45, h: 36 };
// A small one is shown as a small one, and all in a row at one scale: the largest at which every one of them fits.
const scaleOf = (them, w, high, most) => Math.min(...sprites(them).map(one => scaleIn(one, w, high, most))) / dots();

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

export function looks(place, does) {
  const { id } = place, me = does.runtime.inspect.all[id], { design } = me, now = settingsOf(me), { skin: worn, chute } = wornOf(me), look = lookOf(design, worn, now.paint), set = (partial, words) => does.set(id, partial, words);

  // ---------- one of the choices ----------
  // Its name stands under it while the pointer or the keyboard is there. trying: what the big picture wears meanwhile. focus: its key.
  const choice = ({ focus, label, on, picture, pick, trying = null, sort = '', isNamed = true, says = label }) => h('button', { type: 'button', key: focus, 'data-focus': focus, class: `choice${on ? ' on' : ''}${sort && ` ${sort}`}`, 'aria-pressed': String(on), 'aria-label': says, onclick: () => pick(),
    onpointerenter: event => { if (leaveSize(place)) does.redraw(); keepIn(event.currentTarget); does.tryOn(trying && { id, ...trying }); },
    onfocusin: event => { if (!event.currentTarget.matches(':focus-visible')) return; keepIn(event.currentTarget); does.tryOn(trying && { id, ...trying }); }, onfocusout: () => does.tryOn(null) }, picture, isNamed ? h('small', { dir: 'auto' }, label) : null);
  // Those of a kind beside each other, with a small heading where there is more than one kind. more: what else stands at their end.
  const row = (label, them, more = null) => { const it = beside(does, { class: 'choices', key: label, role: 'group', 'aria-label': label, onpointerleave: () => does.tryOn(null) }, them, them.findIndex(one => one.props['aria-pressed'] === 'true')); return { ...it, children: [...it.children, more].filter(Boolean) }; };
  const some = (title, them, more = null) => (them.length || more ? h('div', { class: 'some', key: title }, h('h3', {}, title), row(title, them, more)) : null);

  // ---------- skins ----------
  const keys = skinsFor(design), shared = keys.filter(key => SKINS[key]), unique = keys.filter(key => !SKINS[key] && !isOwnSkin(key));
  const scale = scaleOf([[design, lookFor(design, 'original'), BARE]], SKIN.w, 38, 4), small = key => pic(me, { ...SKIN, outfit: BARE, look: lookOf(design, key, now.paint), scale });
  const skin = (key, how = { picture: small(key) }) => choice({ focus: `skin:${key}`, label: skinName(design, key), on: worn === key, trying: { skin: key }, pick: () => set({ skin: key }, skinName(design, key)), ...how });
  const dot = key => skin(key, { sort: 'dot', picture: h('i', { style: { background: SKINS[key].color } }) });
  const theirs = yours(does, me, { choice, small, wear: key => skin(key) }), own = theirs && some(t('looks.yours'), theirs.skins, theirs.more), only = some(t('looks.unique'), unique.map(key => skin(key)));
  const [, ...others] = shared, inDots = () => [h('div', { class: 'beside', key: 'pictures' }, some(skinName(design, 'original'), [skin('original')]), only, some(t('looks.special'), others.filter(key => SKINS[key].fx).map(key => skin(key)))),
    h('div', { class: 'beside', key: 'dots' }, some(t('colors'), others.filter(key => !SKINS[key].fx).map(dot)), own)];
  const inPictures = () => [some(t('looks.default'), shared.map(key => skin(key))), only || own ? h('div', { class: 'beside', key: 'beside' }, only, own) : null];

  // ---------- a hat, clothes ----------
  // None is a word, not the companion without one: so one sees at once where to take it off.
  function worns(slot, called, has) {
    if (!design.outfits?.includes(slot)) return null;
    // (The suits of a player skin are taller than it is: reaching a little over their field they don't make all the others tiny.)
    const { over = 0, ...box } = slot === 'body' ? SUIT : WORN;
    const list = Object.keys(has).filter(key => key !== 'none'), dressed = key => ({ ...now.outfit, [slot]: key }), scale = scaleOf(list.map(key => [design, look, dressed(key)]), box.w, box.h + over, 3), title = t(slot === 'head' ? 'hat' : 'clothes');
    const one = (key, picture) => choice({ focus: `${slot === 'head' ? 'hat' : 'clothes'}:${key}`, label: called(key), on: (now.outfit[slot] || 'none') === key, isNamed: key !== 'none', trying: { outfit: { [slot]: key } }, pick: () => set({ outfit: { [slot]: key } }, key === 'none' ? title : called(key)), picture });
    return group(title, row(title, [one('none', h('span', { class: 'none' }, called('none'))), ...list.map(key => one(key, pic(me, { ...box, over, look, outfit: dressed(key), scale })))]));
  }
  const hats = worns('head', hatName, OUTFITS.head), clothes = worns('body', key => clothesName(key, design), wardrobe(design, 'body'));

  // ---------- what a player skin builds with ----------
  function blocks() {
    if (!design.blocks) return null;
    const kinds = Object.keys(design.blocks), chosen = now.block ?? kinds[0], title = t('blocks');
    const draw = kind => { const all = kinds.map(one => blockPicture({ design, look }, one)); return picture(all[kinds.indexOf(kind)], fitScale(all, BLOCK.w, BLOCK.h, 3)); };
    return group(title, row(title, kinds.map(kind => choice({ focus: `block:${kind}`, label: blockName(kind, design), on: chosen === kind, sort: 'cloth', pick: () => set({ block: kind }, blockName(kind, design)), picture: part({ key: 'block', me, facts: [look.id], build: () => draw(kind) }) }))));
  }

  // ---------- the parachute ----------
  // Only while it uses one. In the big picture it hangs from what is tried on.
  function parachute() {
    if (!possible(design, 'parachute') || !can(asChosen(me), 'parachute')) return null;
    const { color, pattern } = now.parachute, title = t('parachute'), isPlaying = does.isPlaying(id, 'parachute');
    const cloth = (focus, label, on, next) => choice({ focus, label, on, sort: 'cloth', trying: { parachute: next }, pick: () => set({ parachute: next }, label), picture: pic(me, { ...CLOTH, look, top: true, most: 2, chute: { color: chute, pattern, ...next } }) });
    const colors = [cloth('chute:match', t('looks.sameSkin'), color === 'match', { color: 'match' }), ...keys.filter(key => key !== 'original').map(key => cloth(`chute:${key}`, skinName(design, key), color === key, { color: key }))];
    const patterns = Object.keys(CHUTE_PATTERNS).map(key => cloth(`pattern:${key}`, patternName(key), pattern === key, { pattern: key }));
    const show = btn([icon(isPlaying ? 'stop' : 'play'), t('showMe')], async () => { const { played, reason } = await does.play(id, 'parachute'); if (!played && reason && reason !== 'replaced') does.say(t(['room', 'paused'].includes(reason) ? `reason.${reason}` : 'showFailed')); }, { focus: 'show:parachute', kind: 'small', 'aria-pressed': String(isPlaying) });
    return group(title, h('div', { class: 'choices chutes', key: 'chutes' }, row(title, colors), h('i', { class: 'gap', key: 'gap' }), row(t('chutePattern'), patterns), show));
  }

  return [group(t('skin'), does.look.dots === 'dots' ? inDots() : inPictures(), yourLines(does, me), recolor(place, does, me)),
    hats || clothes ? h('div', { class: 'beside boxes', key: 'worn' }, hats, clothes) : null, blocks(), size(place, does, me), parachute(), madeByYou(does, me), copyThis(does, me)];
}

// The name under one of them stays between the edges of the page.
const EDGE = 6;
function keepIn(node) {
  const name = node.querySelector('small'), page = node.closest('.body');
  if (!name || !page) return;
  node.style.removeProperty('--by');
  name.style.display = 'block';
  const its = name.getBoundingClientRect(), all = page.getBoundingClientRect(), over = Math.max(0, all.left + EDGE - its.left) || Math.min(0, all.right - EDGE - its.right);
  if (over) node.style.setProperty('--by', `${over}px`);
}
