// The page "Make your own": coloring one, where the host has the editor for it; the way to the apps, where it knows them; a place to drop a skin's file or one
// from somebody, what came of the last files when something is left to say or ask, where a skin's file may be, and what
// was deleted lately. What is said and asked of files is here as plain data, too (answerRow, problemRows): menu/pages/make.js draws a page of its own.
import { t } from './strings.js';
import { h, icon } from './dom.js';

// ctx: { state (made.js), problems() (maker/companions.js), chooseNew(), confirm(answer), decide(answer, how),
//   dismiss(answer), open(id), cameTo(answer) → what became of it, asks(answer) → whether it's a question, deleted() →
//   the part with the deleted ones, or null, setWhere(on), coloring (drawing.js, or null), openApps() the page with the apps,
//   or null, pickApp(answer), files (skins and animations without a page), say(text) }.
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
      state.answers.map(a => answer(answerRow(ctx, a))),
      state.tooMany ? h('p', { class: 'answer' }, t('made.tooManyFiles', { n: 10 })) : null,
      h('div', { class: 'drop' },
        icon('file', 'drop-ic'),
        h('p', { class: 'drop-title' }, state.opening ? t('made.opening') : t('made.drop')),
        h('button', { type: 'button', class: 'btn' + (asks || coloring ? '' : ' primary'), 'data-focus': 'made:choose', onclick: ctx.chooseNew }, t('made.choose')),
        h('p', { class: 'hint' }, t('made.chooseSub'))),
      h('p', { class: 'hint' }, t('made.worksWith')),
      h('p', { class: 'hint' }, t('made.stays'))),
    ctx.files?.length ? h('section', { class: 'card color', 'aria-label': t('looks.yours') },
      h('h2', {}, t('looks.yours')), ctx.files.some(row => row.does?.save) ? h('p', { class: 'hint', id: 'made-files' }, t('made.saveHolds')) : null,
      ctx.files.map(row => fileRow(row, ctx.say))) : null,
    ...troubles(problemRows(ctx.problems?.() ?? [])),
    h('details', { class: 'card where', open: state.where, ontoggle: e => ctx.setWhere(e.currentTarget.open) },
      h('summary', { 'data-focus': 'made:where' }, icon('down'), h('span', {}, t('made.where'))),
      h('p', {}, t('made.whereSaved')), h('p', {}, t('made.whereLook')), h('p', {}, t('made.whereAgain'))),
    ctx.deleted(),
  ].filter(Boolean);
}

function fileRow({ kind, name, focus, says, does, gone }, say) {
  const button = (text, at, run) => h('button', { type: 'button', class: 'btn', 'data-focus': at, 'aria-describedby': at === focus ? 'made-files' : null, onclick: run }, t(text));
  if (gone) return h('div', { class: 'draft' }, h('p', { class: 'draft-name' }, gone.text), gone.undo && button('undo', gone.undo.focus, gone.undo.does));
  return h('div', { class: 'draft' },
    h('div', { class: 'draft-name' }, h('b', { dir: 'auto' }, name), h('small', {}, t(kind === 'skin' ? 'skin' : 'make.animation'), ' · ', says)),
    h('div', { class: 'draft-does' }, button('made.saveFile', focus, () => does.save(say)), button('made.delete', `${focus}:delete`, e => does.remove(e.detail === 0))));
}

// The files of kept ones that aren't here, as plain data: which one, and what helps.
const NEWER = new Set(['newer', 'too-big']);   // (an older version never wrote one that big)
export const problemRows = list => list.map(({ id, file = id && `${id}.json`, problem, isDraft }) => ({ file: file || null, text: t(!file ? (isDraft ? 'made.problemDrafts' : 'made.problemList') : NEWER.has(problem) ? 'made.problemNewer' : 'made.problemRead') }));
const troubles = rows => (rows.length ? [h('section', { class: 'card make', 'data-section': 'problems', 'aria-label': t('made.problems') },
  h('header', { class: 'card-head' }, h('h2', {}, t('made.problems'))),
  rows.map(({ file, text }) => h('div', { class: 'answer' }, file ? h('span', { class: 'answer-file', dir: 'auto' }, file) : null, h('p', {}, text))))] : []);

// What came of one file (made.js), { key, file, … what `made` answered }: why it can't be used (refused), a question
// (unsure: whether it's a skin; ask: what becomes of the one that is there; app: that is what it stands for), or what it became. As plain data:
//   key, file       of its row, and what the file is called
//   asked           what is asked, or null; text: all else that there is to say
//   isBusy          it's answered, and that is under way
//   buttons         [{ focus, text, kind, does }], does: null while it's busy
export function answerRow(ctx, a) {
  const { key, file } = a, isPage = a.id && (!a.kind || a.kind === 'companion');
  if (!ctx.asks(a)) {
    const buttons = [];
    if (isPage && !a.refused) buttons.push({ focus: `${key}:open`, text: t('made.openPage'), kind: '', does: () => ctx.open(a.id) });
    if (a.picture && ctx.coloring?.openPicture) {
      const focus = `${key}:picture`;
      buttons.push({ focus, text: t('editor.picture.asPicture'), kind: '', does: () => ctx.coloring.openPicture(a.picture, focus) });
    }
    return { key, file, asked: null, text: a.refused?.text ?? ctx.cameTo(a), isBusy: false, buttons };
  }
  const [asked, ...why] = question(a);
  return { key, file, asked, text: why.join(' '), isBusy: !!a.busy, buttons: answers(ctx, a) };
}
function answer({ key, file, asked, text, isBusy, buttons }) {
  const does = buttons.length ? h('div', { class: 'note-does' }, buttons.map(({ focus, text: words, kind, does: press }) => h('button', { type: 'button', class: `btn${kind && ` ${kind}`}`, 'data-focus': focus, 'aria-disabled': isBusy ? 'true' : null, onclick: press }, words))) : null;
  return h('div', { class: 'answer', role: asked ? 'group' : null, 'aria-label': asked, tabindex: '-1', 'data-focus': key, 'aria-busy': isBusy ? 'true' : null }, h('span', { class: 'answer-file', dir: 'auto' }, file),
    h('p', {}, asked ? h('b', {}, asked) : null, asked && text ? ' ' : null, text), does);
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
  const button = (at, text, press, kind = '') => ({ focus: `${key}:${at}`, text, kind, does: busy ? null : press });
  if (app) return [button('first', t('apps.pickThis'), () => ctx.pickApp(a), 'primary'), button('no', t('made.take.cancel'), () => ctx.dismiss(a))];
  if (unsure) return [button('first', t('made.yes'), () => ctx.confirm(a), 'primary'), button('no', t('made.notOne'), () => ctx.dismiss(a))];
  return [button('first', t('made.take.keepBoth'), () => ctx.decide(a, 'both'), 'primary'),
    ask === 'replace' ? button('replace', t('made.take.replace', { was: was.name }), () => ctx.decide(a, 'replace')) : null,
    button('no', t('made.take.cancel'), () => ctx.dismiss(a))].filter(Boolean);
}
