// What a person says about the companion: what kind of body it has, what is known of its eyes, mouth, arms, legs and what
// dangles (a row each, one of them open), and whether it squashes. While its side is looked at, where that comes from.
// Before a side somebody colored is thrown away, it says so and asks. It stands in the tab "Body" (tabs.js).
import { labeledSwitch, radioKeys, seg } from '../../ui/dom.js';
import { KINDS } from '../source.js';
import { button, h, icon, redraw } from './kit.js';
import { MOUTHS, READY } from './marks.js';

const KINDS_OF = { ...READY, mouth: MOUTHS };                    // what the rows have to add

// on: { kind(kind), firm(on), faces(on), side(from, isNew), yes(), no(), and for the rows known(part), aim(what), ready(kind), tint(),
//       none(), find(), mirror() }
export function createPanel(el, { t, on }) {
  let last = null, askedFrom = null;
  const question = () => h('div', { class: 'note', role: 'alert' }, h('p', {}, t('sideGoes')), h('div', { class: 'note-does' },
    h('button', { type: 'button', class: 'btn', 'data-focus': 'side:go', onclick: on.yes }, t('sideGo')),
    h('button', { type: 'button', class: 'btn', 'data-focus': 'side:keep', onclick: on.no }, t('sideKeep'))));

  // A row: { part, has, how, note, open, aim, finds, kind, color, none, both }. how: what can be done with the frame that is taken
  // hold of, a text's key. both: whether both sides are done at once, in rows where that can be said (the same as the Mirror button:
  // work.js has the one state).
  function row({ part, has, how, note, open, aim, finds, kind, color, none, both }) {
    const press = (name, text, does, pressed) => button({ label: text, text, focus: `known:${part}:${name}`, on: pressed, press: does });
    const does = open && h('div', { class: 'ed-known-does' },
      h('div', { class: 'ed-known-ways' },
        part === 'eyes' && press('click', t('clickThem'), () => on.aim('eye'), aim === 'eye'),
        press('frame', t(part === 'mouth' ? 'frameIt' : 'frameThem'), () => on.aim('frame'), aim === 'frame'),
        finds && press('find', t(part === 'mouth' ? 'findIt' : 'findThem'), () => on.find()),
        press('none', t('noneOf'), () => on.none(), none)),
      KINDS_OF[part] && h('div', { class: 'ed-ready', role: 'group', 'aria-label': t('addThem') }, h('span', { class: 'ed-label' }, t('addThem')),
        Object.keys(KINDS_OF[part]).map(one => button({ name: `${part}-${one}`, label: t(`ready.${part}.${one}`), cls: 'ed-small ed-kindof', focus: `ready:${part}:${one}`, on: kind === one, press: () => on.ready(one) })),
        color && h('button', { type: 'button', class: 'ed-color ed-tint', 'data-focus': `tint:${part}`, 'aria-label': t(`tint.${part}`), title: t(`tint.${part}`), onclick: () => on.tint() }, tinted(color))),
      typeof both === 'boolean' && h('div', { class: 'ed-switch ed-both' }, labeledSwitch({ on: both, text: h('span', {}, t('mirror'), !both && kind && h('small', {}, t(`shared.${part}`))), onToggle: () => on.mirror(), focus: `both:${part}` })));
    return h('div', { class: `ed-known${open ? ' open' : ''}`, 'data-part': part },
      h('button', { type: 'button', class: 'ed-known-head', 'aria-expanded': String(open), 'data-focus': `known:${part}`, onclick: () => on.known(part) },
        h('span', {}, t(`row.${part}`)), h('small', {}, t(has.key, { n: has.n })), icon('down')),
      does, [how, note].map(one => one && h('p', { class: 'ed-words' }, t(one))));
  }
  function tinted(color) { const i = h('i'); i.style.backgroundColor = color; return i; }
  const rows = () => last.rows.length > 0 && h('div', { class: 'ed-knows', role: 'group', 'aria-label': t('knows') }, last.rows.map(row));

  function draw() {
    const { source, view, asks, gone } = last;
    if (view === 'side') {
      const from = source.side.from, choice = (value, text) => h('button', { type: 'button', role: 'radio', class: 'ed-choice' + (from === value ? ' on' : ''), 'aria-checked': String(from === value), 'data-focus': `side:${value}`,
        tabindex: from === value ? '0' : '-1', onclick: () => { askedFrom = `side:${value}`; on.side(value); } }, h('i'), h('span', {}, text));
      const own = choice('drawn', t('drawn')), empty = () => button({ label: t('sideNew'), text: t('sideNew'), focus: 'side:new', press: () => on.side('drawn', true) });
      const choices = h('div', { class: 'ed-choices', role: 'radiogroup', 'aria-label': t('fromSide') }, choice('front', t('made')), choice('plain', t('plain')), from === 'drawn' ? own : h('div', { class: 'ed-does' }, own, empty()));
      redraw(el, h('div', {}, h('h2', {}, t('fromSide')), h('p', { class: 'ed-hint' }, t('fromSideSub'))),
        radioKeys(choices, [...choices.querySelectorAll('[role="radio"]')]),
        gone && h('p', { class: 'ed-words' }, t('plainGone')), asks && question(), rows());
      return;
    }
    redraw(el,
      seg({ label: t('what'), focus: 'kind', value: source.kind, options: KINDS.map(kind => [kind, t(kind)]), onPick: on.kind }),
      rows(),
      switched('squishy', !source.firm, t('squishy'), t('squishySub'), squishy => on.firm(!squishy)),   // (kept is the opposite)
      switched('faces', source.faces === 'right', t('faces'), t('facesSub'), on.faces),
      asks && question());
  }
  const switched = (name, isOn, text, sub, does) => h('div', { class: 'ed-switch' }, labeledSwitch({ on: isOn, text: h('span', {}, text, h('small', {}, sub)), onToggle: does, focus: `about:${name}` }));
  const same = (a, b) => ['kind', 'firm', 'faces'].every(key => a.source[key] === b.source[key]) && a.source.side?.from === b.source.side?.from && ['view', 'asks', 'gone'].every(key => a[key] === b[key]) && JSON.stringify(a.rows) === JSON.stringify(b.rows);
  return {
    // rows: see row(). asks: whether it's asking if the side somebody colored may go. gone: whether nothing is left of one without
    // the face.
    show(next) {
      const was = last;
      last = next;
      if (was && same(was, next)) return;
      draw();
      if (next.asks && !was?.asks) el.querySelector('[data-focus="side:keep"]')?.focus();
      if (was?.asks && !next.asks && was.view === next.view) {
        const key = was.view === 'side' ? askedFrom : 'about:faces';
        el.querySelector(`[data-focus="${key}"]`)?.focus();
      }
      const open = next.rows.find(one => one.open)?.part;
      if (open && open !== was?.rows.find(one => one.open)?.part) el.querySelector('.ed-known.open')?.scrollIntoView({ block: 'nearest' });
    },
  };
}
