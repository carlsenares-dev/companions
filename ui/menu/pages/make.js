// Make your own: companions, skins and animations of one's own. place.step says which page inside it is open: none for the first one, "new" (what a new
// companion begins with), "who" (which one is copied, or for whom a skin or an animation is: kind), "apps" (does.openApps: ../../app-icons.js), "yours" and
// "bin" (make-yours.js). A page leads only to what this host has (does.has).
//
// What came of files that were chosen or dropped is said on the first page, over everything else: whoever drops one anywhere on the menu is led here
// (../../made.js).
import { companionName } from '../../content.js';
import { wordsFor } from '../../made-words.js';
import { plain } from '../../search.js';
import { gap, sentences, t } from '../../strings.js';
import { find, foundBy } from '../find.js';
import { page } from '../page.js';
import { answerButton, btn, check, fold, icon, link, nobody, search } from '../parts.js';
import { EVEN, pic } from '../pics.js';
import { h, kept } from '../tree.js';
import { SIGNS, figure, flat } from './make-signs.js';
import { bin, theirsOf, toBin, yours } from './make-yours.js';

// (Once an app is picked, the question which one is answered.)
const apps = (place, does) => page(place, does, { title: t(does.around.icons?.step === 'one' ? 'make.app' : 'apps.which'), body: does.appsPlace });
const STEPS = { new: begins, who, apps, yours, bin };
export const make = (place, does) => (STEPS[place.step?.name] ?? first)(place, does);

const named = label => ({ 'aria-label': label, title: label });
const step = (does, name, more = {}) => does.into('make', { step: { name, ...more } });
const tile = ({ focus, sign, text, press, cls = '' }) => h('button', { type: 'button', key: focus, 'data-focus': focus, class: `tile whole ${cls}`.trim(), onclick: press }, h('span', { class: 'sign', key: 'sign' }, sign), h('span', { class: 'name', key: 'name' }, text));

function first(place, does) {
  const { has, around: { mine, maker } } = does, files = mine.files(maker), { rows } = theirsOf(place, does), kept = rows.filter(one => !one.gone), unfinished = kept.find(one => one.isUnfinished && !one.locked);
  const big = (kind, press) => tile({ focus: `make:${kind}`, sign: SIGNS[kind](does), text: t(wordsFor(kind).called), press, cls: 'big' });
  return page(place, does, { title: t('made.entry'), kind: 'making' },
    ...fileRows(files),
    h('button', { type: 'button', key: 'star', 'data-focus': 'made:choose', class: 'tile star', onclick: files.choose }, h('span', { class: 'becomes', 'aria-hidden': 'true' }, flat(), icon('open'), figure({ w: 104, h: 112, most: 8 })),
      h('span', { class: 'words' }, h('b', {}, t('make.star')), h('span', { class: files.answers.some(one => one.asked) ? 'btn' : 'btn primary' }, t('make.choose')))),
    h('div', { class: `tiles ${has.hats ? 'four' : 'three'}`, key: 'three' }, big('companion', () => step(does, 'new')), has.skins ? big('skin', () => step(does, 'who', { kind: 'skin' })) : null, has.animations ? big('animation', () => step(does, 'who', { kind: 'animation' })) : null,
      has.hats ? big('hat', () => step(does, 'who', { kind: 'hat' })) : null),
    h('div', { class: 'small-ones', key: 'small' },
      // (Also while only an Undo stands there: whoever deleted the last one and went back finds it again.)
      kept.length || rows.some(one => one.gone?.undo) ? btn([t('looks.yours'), kept.length ? h('small', {}, String(kept.length)) : null], () => step(does, 'yours'), { focus: 'make:yours' }) : null,
      toBin(does),
      unfinished ? link([h('span', {}, t('made.continue')), icon('open')], () => unfinished.does.open(unfinished.focus), { focus: unfinished.focus, kind: 'go-on', ...named(t('made.continueWith', { name: unfinished.name })) }) : null),
    h('div', { class: 'of-files', key: 'of-files' }, h('p', {}, sentences(t('made.worksWith'), t('made.stays'))), fold(does, { focus: 'made:where', title: t('made.where'), kind: 'fold' }),
      place.isOpen('made:where') ? ['made.whereSaved', 'made.whereLook', 'made.whereAgain'].map(key => h('p', { key }, t(key))) : null,
      h('p', { key: 'made.notOfficial' }, t('made.notOfficial'))));
}
// What there is to say of files, as `files` in made.js gives it.
export function fileRows({ isOpening, tooMany, answers, problems }) {
  const answer = ({ key, file, asked, text, isBusy, buttons, box, cancel, since }) => h('div', { key,
    onkeydown: cancel ? event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); } } : null,
    class: box ? 'note answer stacked' : 'note answer', role: asked ? 'group' : null, 'aria-label': asked, tabindex: '-1', 'data-focus': key, 'aria-busy': isBusy ? 'true' : null },
    file ? h('span', { class: 'answer-file', dir: 'auto', key: 'file' }, file) : null, h('p', { key: 'text' }, asked ? h('b', {}, asked) : null, asked && text ? gap(asked) : null, text),
    box ? ticks(box) : null,
    buttons.length ? h('div', { class: 'note-does', key: 'does' }, buttons.map(({ focus, text: words, kind, does }) => answerButton(words, does, { focus, kind, 'aria-disabled': isBusy ? 'true' : null }, since))) : null);
  const ticks = ({ focus, text, on, does }) => h('label', { key: 'box', class: 'answer-box' }, check({ focus, on, label: text, toggle: () => does?.() }), h('span', {}, text));
  return [
    ...answers.map(answer),
    tooMany ? h('div', { class: 'note answer', key: 'too many' }, h('p', {}, tooMany)) : null,
    isOpening ? h('div', { class: 'note', key: 'opening', role: 'status' }, h('p', {}, t('made.opening'))) : null,
    problems.length ? h('section', { key: 'problems', 'data-section': 'problems', 'aria-label': t('made.problems') }, h('h2', {}, t('made.problems')),
      problems.map(answer)) : null,
  ];
}

// What a new companion begins with.
function begins(place, does) {
  const { has, around: { mine, maker } } = does, files = mine.files(maker), from = (kind, focus, press) => tile({ focus, sign: SIGNS[kind](does), text: t(`make.${kind}`), press });
  const ways = [
    has.editor ? from('scratch', 'made:color', maker.draw) : null,
    from('player', 'made:choose', files.choose),
    has.editor ? from('picture', 'made:picture', () => maker.openPicture(null, 'made:picture')) : null,
    has.apps ? from('app', 'made:app', () => does.openApps()) : null,
    has.copy ? from('copy', 'make:copy', () => step(does, 'who', { kind: 'copy' })) : null,
    from('file', 'make:file', files.choose)].filter(Boolean);
  // (All in one row, or in two that are full.)
  return page(place, does, { title: t('make.new'), kind: 'making' }, ...fileRows({ ...files, answers: [], tooMany: null, problems: [] }), h('div', { class: `tiles ${ways.length > 5 ? 'three' : 'five'}`, key: 'from' }, ways));
}

// Which one is copied, or for whom it is: those on the screen first, as it was when the page was opened. A click goes straight into the editor.
const WHO = {
  copy: { title: 'make.copyWhich', way: (does, id) => (does.around.maker.canCopy(id) ? { full: null, make: key => does.around.maker.openCopy(id, key), isBusy: does.around.maker.copying === id } : null) },
  skin: { title: 'make.skinFor', way: (does, id) => does.around.ownSkins.begins(id) },
  animation: { title: 'make.animationFor', way: (does, id) => does.around.ownMoves.begins(id) },
  hat: { title: 'make.hatFor', way: (does, id) => does.around.ownHats.begins(id) },
};
function who(place, does) {
  const { all } = does.runtime.inspect, { title, way } = WHO[place.step.kind], query = place.query.trim();
  const then = place.still('who', () => { const on = does.onScreen(); return { on, others: Object.keys(all).filter(id => !on.includes(id)) }; });
  const some = ids => ids.filter(id => Object.hasOwn(all, id)).map(id => ({ id, its: way(does, id) })).filter(({ its }) => its);
  let parts = [[t('onScreen'), then.on], [t('make.others'), [...then.others, ...Object.keys(all).filter(id => !then.on.includes(id) && !then.others.includes(id))]]];
  const found = query && find(all, query);
  if (found) parts = [[t('frame.search'), found.ids]];
  const { maker, ownMoves } = does.around;
  const begun = place.step.kind === 'animation' && ownMoves ? maker.list?.().fresh ?? [] : [];
  const drafts = begun.filter(row => !row.locked && !all[row.id] && (!query || plain(row.name).includes(plain(query))))
    .map(row => ({ id: row.id, draft: row, its: { full: t('made.hat.no.unfinished', { name: row.name }) } }));
  const one = ({ id, draft, its: { full, make: begin, isBusy = false } }, i) => {
    const focus = `who:${id}`, name = draft?.name ?? companionName(all[id].design);
    const picture = draft && maker.pictureOf(draft, EVEN.small);
    return h('button', { type: 'button', key: id, 'data-focus': focus, class: `tile whole${full ? ' locked' : ''}`, title: full, 'aria-disabled': full ? 'true' : null, 'aria-busy': isBusy ? 'true' : null, tabindex: i ? '-1' : null, onclick: () => { if (!full) begin(focus); } },
      h('span', { class: 'sign', key: 'sign' }, draft ? picture && kept('picture', picture) : pic(all[id], EVEN.small)), h('span', { class: 'name', key: 'name' }, draft ? full : isBusy ? t('made.copying', { name }) : name, foundBy(found?.why, id)));
  };
  const shown = parts.map(([heading, ids], i) => [heading, i === parts.length - 1 ? [...some(ids), ...drafts] : some(ids)]).filter(([, those]) => those.length);
  return page(place, does, { title: t(title), kind: 'making', right: search(does, { value: place.query, count: shown.reduce((n, [, those]) => n + those.length, 0), find: text => does.turn({ query: text }) }) },
    shown.length ? shown.map(([heading, those]) => h('section', { key: heading, 'aria-label': heading }, shown.length > 1 ? h('h2', {}, heading) : null, h('div', { class: 'tiles five', onkeydown: does.along }, those.map(one))))
      : nobody(does));
}
