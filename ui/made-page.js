// The page "Make your own": coloring one, where the host has the editor for it; a place to drop a skin's file, what
// came of the last files when something is left to say or ask, and where such a file may be.
import { t } from './strings.js';
import { h, icon } from './dom.js';

// ctx: { state (made.js), problems() (maker/companions.js), chooseNew(), confirm(answer), dismiss(answer), open(id),
//   cameTo(answer) → what became of it, setWhere(on), coloring (drawing.js, or null) }.
export function makePage(ctx) {
  const { state, coloring } = ctx, asks = state.answers.some(a => a.unsure);
  return [
    h('section', { class: 'card hero app', 'aria-label': t('made.entry') },
      h('div', { class: 'who' }, h('h1', {}, t('made.entry')), h('p', { class: 'about open' }, t(coloring ? 'made.aboutBoth' : 'made.about')))),
    coloring?.card() ?? null,
    h('section', { class: 'card make', 'aria-label': t('made.drop'), 'aria-busy': state.opening ? 'true' : null },
      state.answers.map(a => answer(ctx, a)),
      state.tooMany ? h('p', { class: 'answer' }, t('made.tooManyFiles', { n: 10 })) : null,
      h('div', { class: 'drop' },
        icon('file', 'drop-ic'),
        h('p', { class: 'drop-title' }, state.opening ? t('made.opening') : t('made.drop')),
        h('button', { type: 'button', class: 'btn' + (asks || coloring ? '' : ' primary'), 'data-focus': 'made:choose', onclick: ctx.chooseNew }, t('made.choose'))),
      h('p', { class: 'hint' }, t('made.worksWith')),
      h('p', { class: 'hint' }, t('made.stays'))),
    ...troubles(ctx.problems?.() ?? []),
    h('details', { class: 'card where', open: state.where, ontoggle: e => ctx.setWhere(e.currentTarget.open) },
      h('summary', { 'data-focus': 'made:where' }, icon('down'), h('span', {}, t('made.where'))),
      h('p', {}, t('made.whereSaved')), h('p', {}, t('made.whereLook')), h('p', {}, t('made.whereAgain'))),
  ].filter(Boolean);
}

// The files of kept companions that aren't here: which one, and what helps.
const NEWER = new Set(['newer', 'too-big']);   // (an older version never wrote one that big)
const troubles = list => (list.length ? [h('section', { class: 'card make', 'data-section': 'problems', 'aria-label': t('made.problems') },
  h('header', { class: 'card-head' }, h('h2', {}, t('made.problems'))),
  list.map(({ id, file = id && `${id}.json`, problem, isDraft }) => h('div', { class: 'answer' }, file ? h('span', { class: 'answer-file', dir: 'auto' }, file) : null,
    h('p', {}, t(!file ? (isDraft ? 'made.problemDrafts' : 'made.problemList') : NEWER.has(problem) ? 'made.problemNewer' : 'made.problemRead')))))] : []);

// What came of one file: why it can't be used, the question whether it's a skin, or the companion it became.
function answer(ctx, a) {
  const file = h('span', { class: 'answer-file', dir: 'auto' }, a.file);
  if (a.refused) return h('div', { class: 'answer' }, file, h('p', {}, a.refused.text));
  if (a.unsure) return h('div', { class: 'answer' }, file, h('p', {}, h('b', {}, t('made.ask')), ' ', t('made.askWhy')), h('div', { class: 'note-does' }, yesOrNo(() => ctx.confirm(a), () => ctx.dismiss(a))));
  return h('div', { class: 'answer' }, file, h('p', {}, ctx.cameTo(a)),
    h('div', { class: 'note-does' }, h('button', { type: 'button', class: 'btn', onclick: () => ctx.open(a.id) }, t('made.openPage'))));
}

export const yesOrNo = (yes, no) => [
  h('button', { type: 'button', class: 'btn primary', 'data-focus': 'made:yes', onclick: yes }, t('made.yes')),
  h('button', { type: 'button', class: 'btn', 'data-focus': 'made:no', onclick: no }, t('made.notOne')),
];
