// The tab Looks of a companion's page: at the side a list of what can be chosen for it, each with what it wears now, and beside that the one
// kind that is open, in large figures with their names. How one of them is drawn and pressed is in looks-figures.js, the size in
// looks-size.js, and what a person made themselves, skins and the companion, in looks-yours.js.
//
// Which kind is open is part of where somebody is (`looks` in ../place.js). A search, an Undo or a link that leads to one sets that, too.
import { blockChoice } from '../../../engine/made-name.js';
import { can, possible } from '../../../engine/catalog.js';
import { OUTFITS, wardrobe } from '../../../engine/outfits.js';
import { CHUTE_PATTERNS } from '../../../engine/props.js';
import { asChosen, isOwnSkin, settingsOf } from '../../../engine/settings.js';
import { recipe, skinsFor } from '../../../engine/skins.js';
import { blockName, clothesName, companionName, hatName, patternName, sizeName, skinName, skinNameHeard } from '../../content.js';
import { t } from '../../strings.js';
import { btn, icon } from '../parts.js';
import { h, kept } from '../tree.js';
import { figures, group, looksOf } from './looks-figures.js';
import { STEPS, size } from './looks-size.js';
import { copyThis, isTheirs, madeByYou, makes, marked, recolor, theirEyes, yourHats, yourLines, yourSkins } from './looks-yours.js';

// The kinds there are for this one, in the order of the list: { key, title, now, all, open }.
//   now    what it wears of that, in a few words: as it is set, not what is tried on
//   all    everything that can stand there. The list is as wide as the longest of them, so nothing moves when another one is chosen
//   open   gives what is beside the list while this kind is open
export function kindsOf(place, does) {
  const me = does.runtime.inspect.all[place.id], { design } = me, { id } = design, now = settingsOf(me), { skin, parachute: { color, pattern } } = now, skins = skinsFor(design), patterns = Object.keys(CHUTE_PATTERNS);
  // (Something can be chosen and not be there: the file of a skin somebody made is gone, or this version hasn't got that hat. It's still what
  // is chosen.) those: the ones that are here.
  const called = (those, key, name) => (those.includes(key) ? name(key) : t('looks.notHere')), missing = (what, those, key) => [...chosenHere(place, what, key)].filter(one => !those.includes(one));
  const colors = ['match', ...skins], colorName = key => called(colors, key, one => (one === 'match' ? t('looks.sameSkin') : skinName(design, one)));
  const nameIn = { head: key => hatName(key, design), body: key => clothesName(key, design) };
  function worn(key, slot, title, open) {
    if (!design.outfits?.includes(slot)) return null;
    const name = nameIn[slot], those = Object.keys(wardrobe(design, slot)), named = one => called(those, one, name);
    return { key, title: t(title), now: named(now.outfit[slot]), all: [...those, ...missing(slot, those, now.outfit[slot])].map(named), open: its => open(its, { key, slot, title: t(title), those, name }) };
  }
  // (Only while it uses one.)
  const hasParachute = possible(design, 'parachute') && can(asChosen(me), 'parachute');
  const canopy = (color, pattern) => [...new Set([colorName(color), ...pattern === 'plain' ? [] : [called(patterns, pattern, patternName)]])].join(', ');
  const sizeOf = step => (step ? sizeName(step) : t('looks.sameSize')), blocks = Object.keys(design.blocks ?? {});
  const own = blocks.length ? does.around.ownBlocks?.all() ?? [] : [];
  const names = new Map([...blocks.map(kind => [kind, blockName(kind, design)]), ...own.map(({ id, name }) => [blockChoice(id), name])]);
  const selected = now.block ?? blocks[0], named = kind => names.get(kind) ?? t('looks.notHere');
  return [
    { key: 'skin', title: t('skin'), now: colorName(skin), all: [...skins, ...missing('skin', skins, skin)].map(colorName), open: skinsOf },
    worn('hat', 'head', 'hat', hats),
    worn('clothes', 'body', 'clothes', clothing),
    // (What a player skin builds with.)
    blocks.length ? { key: 'blocks', title: t('blocks'), now: named(selected), all: [...names.keys(), ...missing('block', [...names.keys()], selected)].map(named), open: its => blocksOf(its, own) } : null,
    { key: 'size', title: t('size'), now: sizeOf(now.size), all: STEPS.map(sizeOf), open: size },
    hasParachute ? { key: 'parachute', title: t('parachute'), now: canopy(color, pattern), all: ['match', ...missing('chute', colors, color)].flatMap(key => [...patterns, ...missing('pattern', patterns, pattern)].map(one => canopy(key, one))), open: parachute } : null,
    isTheirs(does, id) ? { key: 'made', title: t('looks.made'), now: companionName(design), all: [companionName(design)], open: madeByYou } : null,
  ].filter(Boolean);
}
// All that was chosen of that (`what`) while its page is open, with what is chosen now (`key`). What is only there because it was chosen stays
// when another one is pressed, or all that comes after it would move under the pointer.
const chosenHere = (place, what, key) => place.still(`chosen ${what}`, () => new Set()).add(key);
// The kind that something changed belongs to: what is changed is named as in ../history.js ('clawd outfit head'). Gives { id, kind }, or null.
const CHANGES = { skin: 'skin', paint: 'skin', 'outfit head': 'hat', 'outfit body': 'clothes', block: 'blocks', size: 'size', parachute: 'parachute', name: 'made', arms: 'made', eyes: 'skin' };
export function kindOf(change) {
  const [id, what, more] = (change ?? '').split(' '), kind = CHANGES[what] ?? CHANGES[`${what} ${more}`];
  return kind ? { id, kind } : null;
}
// Which of them is open.
export const openKind = (place, kinds) => kinds.find(({ key }) => key === place.looks) ?? kinds[0];

export function looks(place, does, kinds = kindsOf(place, does)) {
  const me = does.runtime.inspect.all[place.id], open = openKind(place, kinds), isWide = does.isWide();
  // (One stop for the Tab key: the arrow keys go through it, and what is reached opens: ../lists.js.)
  const list = h('div', { class: 'of-looks', key: 'list', role: 'tablist', 'aria-label': t('looks'), 'aria-orientation': isWide ? 'vertical' : 'horizontal', 'data-stays': !isWide, onkeydown: does.along }, kinds.map(({ key, title, now, all }) => {
    const isOpen = key === open.key;
    return h('button', { type: 'button', role: 'tab', key, 'data-focus': `kind:${key}`, class: isOpen ? 'on' : null, 'aria-selected': String(isOpen), tabindex: isOpen ? '0' : '-1', 'aria-label': `${title}: ${now}`, onclick: () => does.turn({ looks: key }) },
      h('b', {}, title), h('small', { 'data-all': all.join('\n') }, h('span', { title: now }, h('bdi', {}, now))));
  }));
  const panel = h('div', { class: `kind ${open.key}`, key: open.key, role: 'tabpanel', 'aria-label': open.title }, open.open(looksOf(place, does, me))), copy = copyThis(does, me);
  return h('div', { class: isWide ? 'looks-in' : 'looks-in under', key: 'looks' }, isWide ? [h('div', { class: 'at-side', key: 'side' }, list, copy), panel] : [list, panel, copy]);
}

// A dot has no room for its name: while it's tried on that stands beside the heading. Gives it, or null.
const nameOf = (design, those, key) => (those.includes(key) ? skinName(design, key) : null);

// ---------- skins ----------
// All that is more than a plain color is a figure; a plain color is a dot, or a figure like the others (`dots` in ui/theme.js).
function skinsOf(its) {
  const { place, does, me, now, figure, skin } = its, { design } = me, keys = skinsFor(design), shared = keys.filter(key => recipe(key)), isDots = does.look.dots === 'dots';
  const [, ...others] = shared, isPlain = key => !recipe(key).fx, plain = others.filter(isPlain), large = ['original', ...keys.filter(key => !recipe(key) && !isOwnSkin(key)), ...others.filter(key => !isPlain(key)), ...isDots ? [] : plain];
  const choice = (key, how = { picture: skin(key) }) => figure({ focus: `skin:${key}`, label: skinName(design, key), says: skinNameHeard(design, key), on: now.skin === key, trying: { skin: key }, pick: () => its.set({ skin: key }, skinName(design, key)), ...how }), theirs = yourSkins(its, key => choice(key));
  const own = does.around.ownColors, lines = own && yourLines(own.about(me)), title = own && t('editor.newColor');
  const more = own && btn(icon('plus'), () => own.make(me, does), { focus: 'colors:make', kind: 'small new', 'aria-label': title, title });
  return [figures(its, t('skin'), large.map(key => choice(key)), isDots ? null : more),
    h('div', { class: 'colors', key: 'colors' }, group(its, t('colors'), isDots ? plain.map(key => choice(key, { dot: recipe(key).hex ?? recipe(key).color })) : [], { more: isDots ? more : null, tried: nameOf(design, plain, place.trying?.skin) }),
      own?.element || lines ? h('div', { class: 'own-colors', key: 'own-colors' }, own.element && kept('chooser', own.element), lines) : null,
      theirs && group(its, t('looks.yours'), theirs.skins, { more: theirs.more })),
    yourLines(theirs), recolor(place, does, me), theirEyes(does, me)];
}

// ---------- a hat, clothes ----------
// One choice for each of these, nothing first: [[key, figure]]. marks: what there is to say about one besides, by its key.
function wearables(its, { key: kind, slot, title, those, name }, marks = new Map()) {
  const { figure, now } = its, keys = ['none', ...those.filter(key => key !== 'none')], { pictures, nothing } = its.dressed(slot, keys.slice(1));
  return keys.map((key, i) => [key, figure({ focus: `${kind}:${key}`, label: name(key), on: now.outfit[slot] === key, trying: { outfit: { [slot]: key } }, pick: () => its.set({ outfit: { [slot]: key } }, i ? name(key) : title), picture: i ? pictures[i - 1] : nothing, ...marked(name(key), marks.get(key)) })]);
}
const clothing = (its, how) => figures(its, how.title, wearables(its, how).map(([, one]) => one));
// Theirs stand between nothing and ours, where hats of one's own can be made.
function hats(its, how) {
  const theirs = yourHats(its), all = wearables(its, how, theirs?.marks), some = is => all.filter(([key]) => is(key)).map(([, one]) => one);
  if (!theirs) return figures(its, how.title, some(() => true));
  return [figures(its, how.title, some(key => key === 'none')), group(its, t('looks.yours'), some(isOwnSkin), { more: theirs.more }), yourLines(theirs), group(its, t('editor.moreMoves'), some(key => key !== 'none' && !isOwnSkin(key)))];
}

function blocksOf(its, own) {
  const { me, figure, now } = its, kinds = Object.keys(me.design.blocks), chosen = now.block ?? kinds[0];
  const choice = (kind, label, focus, picture) => figure({ focus, label, on: chosen === kind, pick: () => its.set({ block: kind }, label), picture: its.block(picture) });
  const ours = kinds.map(kind => choice(kind, blockName(kind, me.design), 'block:' + kind, kind));
  const theirs = its.does.around.ownBlocks?.about(me);
  if (!theirs || (!own.length && !theirs.make && !theirs.lines.length)) return figures(its, t('blocks'), ours);
  const more = theirs.make && makes(theirs, 'blocks:make', t('made.block.new'));
  return [group(its, t('looks.yours'), own.map(block => choice(blockChoice(block.id), block.name, blockChoice(block.id), block)), { more }),
    yourLines(theirs), group(its, t('editor.moreMoves'), ours)];
}

// ---------- the parachute ----------
// In the big picture it hangs from what is tried on.
function parachute(its) {
  const { place, does, me, worn, now, figure } = its, { design } = me, { id } = design, { color: chosen, pattern } = now.parachute, isDots = does.look.dots === 'dots', isPlaying = does.isPlaying(id, 'parachute');
  const choice = (focus, label, on, next, how = { picture: its.canopy({ color: worn.chute, pattern: worn.pattern, ...next }) }, says = label) => figure({ focus, label, says, on, trying: { parachute: next }, pick: () => its.set({ parachute: next }, label), ...how });
  const color = (key, how) => choice(`chute:${key}`, skinName(design, key), chosen === key, { color: key }, how, skinNameHeard(design, key)), stays = chosenHere(place, 'chute', chosen);
  // (Original only where it was chosen: a host can do that.)
  const keys = skinsFor(design).filter(key => key !== 'original' || stays.has(key)), plain = isDots ? keys.filter(key => recipe(key)?.color && !recipe(key).fx) : [];
  // A skin that colors only a part of it can leave the canopy as it is. So of its own ones and somebody's own only those are there that look
  // different from all before them.
  const seen = new Set([its.canopyColors('match')]), large = keys.filter(key => {
    if (plain.includes(key)) return false;
    const colors = its.canopyColors(key), isNew = !seen.has(colors);
    seen.add(colors);
    return isNew || !!recipe(key) || stays.has(key);
  });
  async function show() {
    const { played, reason } = await does.play(id, 'parachute');
    if (!played && reason && reason !== 'replaced') does.say(t(['room', 'paused'].includes(reason) ? `reason.${reason}` : 'showFailed'));
  }
  return [figures(its, t('parachute'), [choice('chute:match', t('looks.sameSkin'), chosen === 'match', { color: 'match' }), ...large.map(key => color(key))]),
    group(its, t('colors'), plain.map(key => color(key, { dot: recipe(key).hex ?? recipe(key).color })), { tried: nameOf(design, plain, place.trying?.parachute?.color) }),
    group(its, t('chutePattern'), Object.keys(CHUTE_PATTERNS).map(key => choice(`pattern:${key}`, patternName(key), pattern === key, { pattern: key }))),
    h('div', { class: 'show', key: 'show' }, btn([icon(isPlaying ? 'stop' : 'play'), t('showMe')], show, { focus: 'show:parachute', 'aria-pressed': String(isPlaying) }))];
}
