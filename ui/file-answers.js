import { cleanName } from '../engine/made-name.js';
import { sentences, t } from './strings.js';

// The files of kept ones that aren't here, as plain data: which one, and what helps.
const NEWER = new Set(['newer', 'too-big']);   // (an older version never wrote one that big)
export function problemRows(list, ctx) {
  return list.map(one => {
    const { id, file = id && `${id}.json`, problem, isDraft } = one;
    const entry = file && ['refused', 'damaged', 'newer', 'too-big'].includes(problem) && ctx.entry(one), key = `problem:${isDraft ? 'draft' : 'made'}:${entry?.file ?? file}`;
    const newer = NEWER.has(problem), text = t(!file ? (isDraft ? 'made.problemDrafts' : 'made.problemList') : newer ? 'made.problemNewer' : 'made.problemRead');
    const active = id && (file === `${id}.json` || file === `made.${id}`);
    const visible = !isDraft && active && ctx.name?.(id);
    const companion = isDraft && (one.companion ?? entry?.companion);
    const name = cleanName(visible) || cleanName(one.name) || cleanName(entry?.name) || (companion && cleanName(ctx.name?.(companion)));
    const row = { key, file: name || file || null, text, buttons: [] };
    if (!entry) return row;
    const asked = ctx.asking, same = asked?.key === key && asked.entry.stamp === entry.stamp;
    if (!same) return { ...row, buttons: [{ focus: key + ':delete', text: t('made.delete'), does: () => ctx.ask(key, entry) }] };
    const cancel = () => ctx.cancel(asked);
    return { ...row, since: asked.since, asked: name ? t('made.problemDeleteNamed', { name }) : t('made.problemDelete'), text: newer ? text : '', isBusy: asked.busy, cancel,
      buttons: [{ focus: key + ':first', text: t('made.skin.forGood.yes'), does: asked.busy ? null : () => ctx.remove(asked) },
        { focus: key + ':no', text: t('made.take.cancel'), does: asked.busy ? null : cancel }] };
  });
}

// What is said of one that is here and flashes: a lot by itself, or when it moves (maker/flashes.js). Null for any other.
export const flashWords = ({ flashes, canFlash }) => (flashes ? t('made.take.flashes') : canFlash ? t('made.take.canFlash') : null);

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
    if (flashWords(a)) buttons.push({ focus: `${key}:delete`, text: t('made.delete'), kind: '', does: () => ctx.remove(a) });
    if (isPage && !a.refused) buttons.push({ focus: `${key}:open`, text: t('made.openPage'), kind: '', does: () => ctx.open(a.id) });
    if (a.picture && ctx.coloring?.openPicture) {
      const focus = `${key}:picture`;
      buttons.push({ focus, text: t('editor.picture.asPicture'), kind: '', does: () => ctx.coloring.openPicture(a.picture, focus) });
    }
    return { key, file, asked: null, text: a.refused?.text ?? [ctx.cameTo(a), flashWords(a)].filter(Boolean).join(' '), isBusy: false, buttons };
  }
  const [asked, ...why] = question(a);
  return { key, file, asked, text: sentences(...why), isBusy: !!a.busy, buttons: answers(ctx, a) };
}
// The question before files are opened that came from somebody else, for menu/ask.js. trust: the files that wait for the answer.
export function trustQuestion(ctx, a) {
  const { key, trust, isTicked } = a, no = `${key}:no`;
  return { key, asked: t('made.take.trust'), text: t('made.take.trustWhy'), about: trust.map(({ name }) => name).join(', '), cancel: no,
    box: { focus: `${key}:box`, text: t('made.take.dontAsk'), on: isTicked, does: () => ctx.tick(a) },
    buttons: [{ focus: `${key}:first`, text: t('settings.open'), kind: 'primary', does: () => ctx.openAll(a) }, { focus: no, text: t('made.take.cancel'), kind: '', does: () => ctx.dismiss(a) }] };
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
