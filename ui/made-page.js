// The page "Make your own": coloring one, where the host has the editor for it; the way to the apps, where it knows them; a place to drop a skin's file or one
// from somebody, what came of the last files when something is left to say or ask, where a skin's file may be, and what
// was deleted lately.
import { t } from './strings.js';
import { h, icon } from './dom.js';

// ctx: { state (made.js), problems() (maker/companions.js), chooseNew(), confirm(answer), decide(answer, how),
//   dismiss(answer), open(id), cameTo(answer) → what became of it, asks(answer) → whether it's a question, deleted() →
//   the part with the deleted ones, or null, setWhere(on), coloring (drawing.js, or null), openApps() the page with the apps,
//   or null, pickApp(answer) }.
export function makePage(ctx) {
  const { state, coloring } = ctx, asks = state.answers.some(ctx.asks);
  return [
    h('section', { class: 'card hero app', 'aria-label': t('made.entry') },
      h('div', { class: 'who' }, h('h1', {}, t('made.entry')), h('p', { class: 'about open' }, t(`made.about${coloring ? 'Both' : ''}${ctx.openApps ? 'Apps' : ''}`)))),
    coloring?.card() ?? null,
    ctx.openApps ? h('section', { class: 'card color', 'aria-label': t('apps.card') },
      h('div', { class: 'color-start' }, h('div', {}, h('h2', {}, t('apps.card')), h('p', {}, t('apps.cardSub'))),
        h('button', { type: 'button', class: 'btn', 'data-focus': 'made:app', onclick: () => ctx.openApps() }, icon('grid'), t('apps.pick')))) : null,
    h('section', { class: 'card make', 'aria-label': t('made.drop'), 'aria-busy': state.opening ? 'true' : null },
      state.answers.map(a => answer(ctx, a)),
      state.tooMany ? h('p', { class: 'answer' }, t('made.tooManyFiles', { n: 10 })) : null,
      h('div', { class: 'drop' },
        icon('file', 'drop-ic'),
        h('p', { class: 'drop-title' }, state.opening ? t('made.opening') : t('made.drop')),
        h('button', { type: 'button', class: 'btn' + (asks || coloring ? '' : ' primary'), 'data-focus': 'made:choose', onclick: ctx.chooseNew }, t('made.choose')),
        h('p', { class: 'hint' }, t('made.chooseSub'))),
      h('p', { class: 'hint' }, t('made.worksWith')),
      h('p', { class: 'hint' }, t('made.stays'))),
    ...troubles(ctx.problems?.() ?? []),
    h('details', { class: 'card where', open: state.where, ontoggle: e => ctx.setWhere(e.currentTarget.open) },
      h('summary', { 'data-focus': 'made:where' }, icon('down'), h('span', {}, t('made.where'))),
      h('p', {}, t('made.whereSaved')), h('p', {}, t('made.whereLook')), h('p', {}, t('made.whereAgain'))),
    ctx.deleted(),
  ].filter(Boolean);
}

// The files of kept companions that aren't here: which one, and what helps.
const NEWER = new Set(['newer', 'too-big']);   // (an older version never wrote one that big)
const troubles = list => (list.length ? [h('section', { class: 'card make', 'data-section': 'problems', 'aria-label': t('made.problems') },
  h('header', { class: 'card-head' }, h('h2', {}, t('made.problems'))),
  list.map(({ id, file = id && `${id}.json`, problem, isDraft }) => h('div', { class: 'answer' }, file ? h('span', { class: 'answer-file', dir: 'auto' }, file) : null,
    h('p', {}, t(!file ? (isDraft ? 'made.problemDrafts' : 'made.problemList') : NEWER.has(problem) ? 'made.problemNewer' : 'made.problemRead')))))] : []);

// What came of one file (made.js), { key, file, … what `made` answered }: why it can't be used (refused), a question
// (unsure: whether it's a skin; ask: what becomes of the one that is there; app: that is what it stands for), or what it became.
function answer(ctx, a) {
  const file = h('span', { class: 'answer-file', dir: 'auto' }, a.file), isPage = a.id && (!a.kind || a.kind === 'companion');
  if (ctx.asks(a)) {
    const [asked, ...why] = question(a);
    return h('div', { class: 'answer', role: 'group', 'aria-label': asked, tabindex: '-1', 'data-focus': a.key, 'aria-busy': a.busy ? 'true' : null }, file,
      h('p', {}, h('b', {}, asked), ...why.flatMap(text => [' ', text])), h('div', { class: 'note-does' }, answers(ctx, a)));
  }
  return h('div', { class: 'answer', tabindex: '-1', 'data-focus': a.key }, file, h('p', {}, a.refused?.text ?? ctx.cameTo(a)),
    isPage && !a.refused ? h('div', { class: 'note-does' }, h('button', { type: 'button', class: 'btn', onclick: () => ctx.open(a.id) }, t('made.openPage'))) : null);
}
// The words of a question, for the row and for screen readers: what is asked, and what helps to answer it.
export function question({ unsure, ask, name, kind, was, app }) {
  if (app) return [t('apps.dropped', { name: app.name })];
  if (unsure) return [t('made.ask'), t('made.askWhy')];
  if (ask === 'newer') return [was ? t('made.take.askBoth', { was: was.name }) : t('made.take.askNewer')];
  if (was.kind !== kind) return [t('made.take.askOther', { was: was.name, name })];
  return [t('made.take.ask', { was: was.name }), ...name === was.name ? [] : [t('made.take.askName', { name })]];
}
// Its buttons. Only a companion that the person can see can be replaced: that deletes it.
function answers(ctx, a) {
  const { unsure, ask, was, busy, key, app } = a;
  const button = (at, text, press, cls = '') => h('button', { type: 'button', class: `btn${cls}`, 'data-focus': `${key}:${at}`, 'aria-disabled': busy ? 'true' : null, onclick: busy ? null : press }, text);
  if (app) return [button('first', t('apps.pickThis'), () => ctx.pickApp(a), ' primary'), button('no', t('made.take.cancel'), () => ctx.dismiss(a))];
  if (unsure) return [button('first', t('made.yes'), () => ctx.confirm(a), ' primary'), button('no', t('made.notOne'), () => ctx.dismiss(a))];
  return [button('first', t('made.take.keepBoth'), () => ctx.decide(a, 'both'), ' primary'),
    ask === 'replace' ? button('replace', t('made.take.replace', { was: was.name }), () => ctx.decide(a, 'replace')) : null,
    button('no', t('made.take.cancel'), () => ctx.dismiss(a))];
}
