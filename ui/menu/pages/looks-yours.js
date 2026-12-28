// What a person made themselves, on the tab Looks (looks.js): their skins with everything that can be done to one, which parts of a
// companion take a color, and, for a companion of their own, its name, its eyes, its file and Delete. All of that is one copy for both
// menus (ui/skins-menu.js, recolor.js, made-card.js, drawing.js) and only gets its place here.
import { isOwnSkin, settingsOf } from '../../../engine/settings.js';
import { ownLook } from '../../../engine/look-over.js';
import { skinsFor } from '../../../engine/skins.js';
import { h as element, icon as drawnIcon } from '../../dom.js';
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

// What changes color: closed until somebody opens it, and closed again on another page. "As it was" takes everything back, and an Undo
// stands in its place until something else is chosen here. (Beside the list there is always more room than its pictures take.)
const SIDES = 48;                            // left and right of what is in a page (css/look.js: --side)
export function recolor(place, does, me) {
  const { id } = me.design, state = place.still('recolor', () => ({ open: false, was: null })), words = t('looks.colors'), { paint } = settingsOf(me), room = does.room() - SIDES;
  const set = (partial, was) => { state.was = was; does.set(id, partial, words); };
  const ctx = { recolor: state, room, say: does.say, hold: does.hold, rerender: does.redraw, setCompanion: partial => set(partial, null), undoable: (from, what, partial) => set(partial, settingsOf(me).paint),
    undo: () => (state.was && !Object.keys(paint).length ? element('button', { type: 'button', class: 'btn undo', 'data-focus': 'undo', onclick: () => set({ paint: state.was }, null) }, drawnIcon('undo'), t('undo')) : null) };
  // (`state` itself: opened a second time, the page remembers anew, and a press has to reach that.)
  return part({ key: 'recolor', me, facts: [state, state.open, state.was, ownLook(me).key, JSON.stringify(paint), room], build: () => recolorRow(ctx, me) });
}

// One that a person made: what only it has.
export const isTheirs = (does, id) => !!does.around.mine?.isMade(id);
export function madeByYou({ does, me }) {
  const { mine, maker } = does.around;
  return part({ key: 'made', me, facts: mine.cardFacts(me, maker), goesOn: true, build: () => mine.card(me, maker) });
}
// One of ours: a copy of it to begin with.
export function copyThis(does, me) {
  const button = does.has.copy ? does.around.maker?.copyButton(me) : null;
  return button ? part({ key: 'copy', me, facts: [button.textContent], build: () => button }) : null;
}
