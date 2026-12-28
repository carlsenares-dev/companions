// What a person made themselves, on the tab Looks (looks.js): their skins with everything that can be done to one, which parts of a
// companion take a color, and, for a companion of their own, where its eyes are, its name, its file and Delete.
import { isOwnSkin, settingsOf } from '../../../engine/settings.js';
import { ownLook } from '../../../engine/look-over.js';
import { skinsFor } from '../../../engine/skins.js';
import { recolorRow } from '../../recolor.js';
import { t } from '../../strings.js';
import { btn, described, hinted, icon } from '../parts.js';
import { h, kept, part } from '../tree.js';

// Their skins, and the way to a new one: { skins, more }, or null where there is neither. its: what looksOf gives (looks-figures.js). wear(key): one that
// is put on like all the others, for a host in which none can be made but some can be there.
export function yours({ does, me, figure, skin }, wear) {
  const its = does.around.ownSkins?.about(me) ?? null;
  if (!its) {
    const there = skinsFor(me.design).filter(isOwnSkin);
    return there.length ? { skins: there.map(wear), more: null } : null;
  }
  const make = t('made.skin.make');
  return { skins: its.skins.map(one => figure({ focus: `own:${one.id}`, label: one.name, says: one.mark ? `${one.name}: ${one.mark}` : one.name, on: one.isOn, trying: { skin: one.id }, pick: one.wear,
      picture: skin(one.id), mark: one.mark ? h('span', { class: 'stillmark', key: 'mark', title: one.mark }, icon('make')) : null })),
    more: described(btn([icon('plus'), t('looks.newSkin')], its.make, { focus: 'skins:make', kind: 'small new', locked: its.full, 'aria-label': make, ...(!its.full && { title: make }) })) };
}

// A line for the one that is on, for those that can't be put on, and in the place of one that was just deleted. (With skins of one's own the
// place of a line is always there, so that nothing below moves when one of them is put on.)
export function yourLines(does, me) {
  const its = does.around.ownSkins?.about(me) ?? null;
  if (!its || !(its.skins.length || its.lines.length)) return null;
  const line = ({ key, name, text = null, asks = false, says, isNew = false, picture = null, buttons }) => hinted({ key, class: 'draft', role: asks ? 'group' : null, 'aria-label': asks ? name : null },
    isNew ? h('span', { class: 'draft-pic', key: 'picture' }, picture && kept('picture', picture)) : null,
    text === null ? h('div', { class: 'draft-name', key: 'name' }, h('b', { dir: 'auto' }, name), says.map(one => h('small', { key: one }, one))) : h('p', { class: 'draft-name', key: 'text' }, text),
    buttons.length ? h('div', { class: 'draft-does', key: 'does' }, buttons.map(({ focus, text: words, label, sign, kind, does: press }) => btn([sign ? icon(sign) : null, words], event => press(event.detail === 0), { focus, kind: kind || 'small', 'aria-label': label }))) : null);
  return h('div', { class: 'drafts', key: 'drafts' }, its.lines.map(line));
}

// What changes color: closed until somebody opens it, and closed again on another page. Undo takes one step after the other back, for as
// long as nothing else has changed the choice in between. (Beside the list there is always more room than its pictures take.)
const SIDES = 48, STEPS = 100;               // SIDES: left and right of what is in a page (css/look.js: --side)
export function recolor(place, does, me) {
  const { id } = me.design, state = place.still('recolor', () => ({ open: false, by: 'areas', past: [], now: null })), { paint } = settingsOf(me), now = JSON.stringify(paint), room = does.room() - SIDES;
  if (state.now !== now) Object.assign(state, { past: [], now });
  const put = next => { state.now = JSON.stringify(next); does.set(id, { paint: next }, t('looks.colors')); };
  const ctx = { recolor: state, room, say: does.say, hold: does.hold, rerender: does.redraw,
    set(next) { state.past = [...state.past, settingsOf(me).paint].slice(-STEPS); put(next); }, undo: state.past.length ? () => put(state.past.pop()) : null };
  // (`state` itself: opened a second time, the page remembers anew, and a press has to reach that.)
  return part({ key: 'recolor', me, facts: [state, state.open, state.by, state.past.length, ownLook(me).key, now, room], build: () => recolorRow(ctx, me) });
}

// Where the eyes are of one that somebody made from a player skin (ui/made-eyes.js).
export function theirEyes(does, me) {
  const { mine } = does.around;
  return isTheirs(does, me.design.id) ? part({ key: 'eyes', me, facts: mine.eyesFacts(me), build: () => mine.eyes(me, does.idPrefix) }) : null;
}

// One that a person made: what only it has.
export const isTheirs = (does, id) => !!does.around.mine?.isMade(id);
export function madeByYou({ does, me }) {
  const { mine, maker } = does.around;
  return part({ key: 'made', me, facts: mine.cardFacts(me, maker), goesOn: true, build: () => mine.card(me, maker, does.idPrefix) });
}
// One of ours: a copy of it to begin with.
export function copyThis(does, me) {
  const button = does.has.copy ? does.around.maker?.copyButton(me) : null;
  return button ? part({ key: 'copy', me, facts: [button.textContent], build: () => button }) : null;
}
