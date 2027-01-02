// The head of a page, and what stands between it and what the page is about. Every page is made with page(), so that Back, what the menu
// has to say and the big picture are where they belong without a page having to think of them.
import { asChosen } from '../../engine/settings.js';
import { keepsStill } from '../../engine/activity.js';
import { stillInMode } from './modes.js';
import { t } from '../strings.js';
import { back, btn, icon, note, sign } from './parts.js';
import { h, kept } from './tree.js';

// Small signs beside its name, on its page and in the side bar: it stopped, it keeps still, or somebody has begun to change it.
export function signsOf(does, me) {
  return [does.around.onScreen(me).waits ? sign('stopped', t('stoppedNow')) : null, (does.modes ? stillInMode(does, me.design.id) : keepsStill(asChosen(me))) ? sign('still', t('stillMark')) : null, does.unfinished().has(me.design.id) ? sign('make', t('made.unfinishedChanges')) : null];
}

// What the host and the menu have to say about all of it, until it's closed. (It's always there, or a screen reader wouldn't say what
// comes into it. And it scrolls where there is more than has room: css/frame.js.)
export const strip = does => h('div', { class: 'notices scroll', key: 'notices', role: 'status' }, does.notices().map(({ text, close }, i) => h('div', { class: 'notice', key: text }, h('p', {}, text),
  close ? btn(t('ok'), () => { close(); does.redraw(); }, { focus: `notice:${i}`, kind: 'small' }) : null)));

// A page gives
//   title, tip      its name, and what the pointer says on it. small: a few words beside it. under: the same under it. signs: beside the name
//   right           what stands at the right of the head: one button, or a mark
//   picture         what the big picture shows (does.shows in menu.js); then the head stands on it. null: it has its place, and nobody is
//                   in it. Left out: only a title
//   notes           lines under the head that are about this page ({ key, text, bold, buttons }: note in parts.js)
//   tabs            { options: [[key, name]], now, pick(key), right }
//   above           what stays there while the rest scrolls
//   kind            a class for what is in it
//   body            instead of all that: an element that somebody else fills, and that scrolls (does.appsPlace)
// and after that what is in it. label: the page's name for a screen reader, when `title` isn't a text.
export function page(place, does, { title, tip = null, small = null, under = null, signs = null, right = null, picture, notes = [], tabs = null, above = null, kind = '', body = null, label = title }, ...content) {
  const isStage = picture !== undefined, hasBack = place.hasBack || does.isNarrow();
  if (isStage) does.shows(picture);
  const atRight = isStage && does.isHidden() ? btn([icon('seen'), t('frame.show')], does.hide, { focus: 'show' }) : right;
  const name = h('h1', { title: tip, style: isStage ? { '--long': longOf(label) } : null }, title);
  const head = h('header', { class: 'head', key: 'head' }, hasBack ? back(does) : null, under ? h('div', { class: 'named', key: 'named' }, name, h('small', {}, under)) : name, signs, small ? h('small', {}, small) : null, atRight ? h('div', { class: 'right', key: 'right' }, atRight) : null);
  // (Another companion's page, or another step, is another page: what is held down on one is let go of on nobody else's.)
  return h('main', { class: 'page', key: [place.page, place.id, ...Object.values(place.step ?? {})].join(' '), 'aria-label': label },
    isStage ? h('section', { class: 'stage', key: 'stage' }, h('div', { class: 'little-place', key: 'little' }), head) : head,
    strip(does), notes.length ? h('div', { class: 'notes scroll', key: 'notes' }, notes.map(note)) : null,
    tabs ? tabRow(does, tabs) : null, above,
    body ? kept('body', body) : h('div', { class: `body scroll ${kind}`.trim(), key: `body ${tabs?.now ?? ''}`, ...(tabs && { role: 'tabpanel', 'aria-label': tabs.options.find(([key]) => key === tabs.now)[1] }) }, content));
}
// How many letters a name has: a long one is smaller on the big picture (css/frame.js). Those of Chinese, Japanese and Korean are wider, and so are
// a few of the others.
const longOf = name => [...String(name)].reduce((sum, letter) => sum + (letter > '\u2E7F' || /[MWЖМШЩЫЮ]/.test(letter) ? 1.8 : 1), 0);
// In the place of a page that couldn't be made (its function threw): that it didn't work, and another try. The side bar and the way back are
// there as ever.
export const failed = (place, does) => page(place, does, { title: t('made.no.failed') }, btn(t('tryAgain'), does.redraw, { focus: 'tryAgain' }));

const tabRow = (does, { options, now, pick, right = null }) => h('div', { class: 'tabs', key: 'tabs' },
  h('div', { role: 'tablist', key: 'list', onkeydown: does.along }, options.map(([key, text]) => h('button', { type: 'button', role: 'tab', key, 'data-focus': `tab:${key}`, class: key === now ? 'on' : null,
    'aria-selected': String(key === now), tabindex: key === now ? '0' : '-1', onclick: () => pick(key) }, text))), right);
