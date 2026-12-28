// A page of the new menu (ui/menu/), as small as one can be that does everything a page does: it draws, tries things on, changes them with
// Undo, pulls a slider, opens a small menu, plays a move, opens an editor and has something in it that another module made. ui/menu/README.md
// goes through it, and new-frame.js opens it in the place of a companion's page and has the frame prove itself there.
// (Its words stand here because nobody translates them. A page of the menu has them in ui/menu/texts/ and asks for them with t().)
import { companionName } from '/ui/content.js';
import { lookFor } from '/engine/skins.js';
import { beside, btn, fold, group, line, slider, sw, value } from '/ui/menu/parts.js';
import { page, signsOf } from '/ui/menu/page.js';
import { pic } from '/ui/menu/pics.js';
import { h, part } from '/ui/menu/tree.js';

const SKINS = [['original', 'Original'], ['blue', 'Blue'], ['gold', 'Gold']], SIZES = [3, 4, 5, 6, 7, 8], LEVELS = [['normal', 'Normal', 'As they always were'], ['calm', 'Calm', 'They rest longer'], null, ['still', 'Still', 'Stays where it is']];

export function example(place, does) {
  const { id } = place, { runtime, around } = does, me = runtime.inspect.all[id], now = runtime.getCompanion(id), name = companionName(me.design);

  // One of a few, beside each other. What the pointer or the focus is on is tried on in the big picture; a click sets it.
  const skin = ([skin, says]) => {
    const tries = () => does.tryOn({ id, skin }), over = () => does.tryOn(null);
    return h('button', { type: 'button', key: skin, 'data-focus': `skin:${skin}`, class: 'tile-pick', 'aria-pressed': String(now.skin === skin), onpointerenter: tries, onfocusin: tries, onpointerleave: over, onfocusout: over,
      onclick: () => does.set(id, { skin }, says) }, pic(me, { w: 60, h: 48, look: lookFor(me.design, skin) }), says);
  };
  // Who comes first is worked out once and stays until the page is left: nothing moves away under the pointer. (Somebody can be gone by now.)
  const order = place.still('order', () => Object.keys(runtime.inspect.all).slice(0, 6).sort((a, b) => does.onScreen().includes(b) - does.onScreen().includes(a))).filter(other => runtime.inspect.all[other]);
  const edit = around.maker?.edit(me);

  return page(place, does, { title: name, signs: signsOf(does, me), picture: { scene: 'close', cast: [id] }, right: edit ? btn('Change', () => edit.does(), { focus: edit.focus }) : null },
    group('Skin', beside(does, { class: 'tiles', role: 'group', 'aria-label': 'Skin' }, SKINS.map(skin), SKINS.findIndex(([key]) => key === now.skin))),
    group('How it is',
      line('Size', slider({ focus: 'size', label: 'Size', steps: SIZES, value: runtime.getOptions().size, pick: size => does.setAll({ size }, 'Size', { pull: 'size' }) })),
      line('Behavior', value(does, { focus: 'level', label: 'Behavior', options: LEVELS, now: now.activity ?? 'normal', pick: activity => does.set(id, { activity }, 'Behavior') })),
      line('Parties', sw({ focus: 'parties', on: false, label: 'Parties', locked: now.activity === 'still' ? 'It keeps still' : null, toggle() {} })),
      line('Walks', btn(does.isPlaying(id, 'near') ? 'Stop' : 'Show me', () => does.play(id, 'near'), { focus: 'near' }))),
    h('label', { class: 'search', key: 'find' }, h('input', { type: 'text', 'data-focus': 'find', 'aria-label': 'Find', value: place.query, oninput: event => does.turn({ query: event.currentTarget.value }) })),
    group('Others', order.filter(other => companionName(runtime.inspect.all[other].design).toLowerCase().includes(place.query.toLowerCase())).map(other => line(companionName(runtime.inspect.all[other].design),
      sw({ focus: `put:${other}`, on: does.onScreen().includes(other), label: other, toggle: on => does.put(other, on) }), { key: other }))),
    fold(does, { focus: 'more', title: 'More', says: 'closed', kind: 'fold' }),
    place.isOpen('more') ? part({ key: 'made', me, facts: [now.skin], build: () => Object.assign(document.createElement('p'), { className: 'made', textContent: `${name} in ${now.skin}` }) }) : null);
}
