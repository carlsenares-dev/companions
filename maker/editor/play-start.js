// How an animation begins: a page with what the companion can do already, each a small picture of it. One press on one makes its pictures,
// and somebody changes them from there. Nothing moves by itself: one plays once when the pointer comes onto it, or the keyboard. Nobody is asked
// what it's for. Where somebody has said that already, the moment stands over them, with a button for another one. The side it's seen from can
// be chosen where there are two. When there are pictures already it says that they go, and there is a way back to them.
//
//   const start = createPlayStart(parent, { t, name, on: { moment(as), look(view), begin(id, view), stay() } })
//   start.show({ ways, free, moments, as, views, view, says, none, goes })    ways to views as play-work.js gives them. as: null, nobody has said
//                        what it's for. says: one sentence, or null. none: the one for when there is nothing to begin with.
//                        goes: how many pictures go when one of these is taken, 0 when there are none
//                        The ways with `more` come with a press on a button beside the name of the templates (under them it would be out of
//                        sight in a small window), and stay as long as this page is there. Where there are only such they're there at once.
//   start.focus(), start.hasKeyboard(), start.destroy()
//   start.room           where something else can be seen instead (itself.js): { under: beside the first heading, into: the page, covers(on) }. Back in the bar is the way out of it
//
//   const when = createMoments(place, t, { pick(as), more() })     what it's for, the same wherever it's said (play-card.js, too): the
//                        moment that is chosen in one line, with a button for another one. Pressed, all of them are there under it, until
//                        one is clicked. more(): what else stands in that place
//   when.show({ moments, as })
import { oneStop, radioKeys, seg } from '../../ui/dom.js';
import { pictureAt, roundMs } from '../../engine/play-pictures.js';
import { button, h, icon, redraw } from './kit.js';
import { drawPicture, seenPart } from './picture-row.js';

const roomIn = ({ clientWidth: wide, clientHeight: high }) => (wide >= 980 && high >= 660 ? [190, 168] : [wide < 460 ? 118 : 150, high < 440 ? 76 : high < 600 ? 104 : 132]);   // for one of them on a page of that size, in CSS pixels

// (All but the first are a way out of the one before: a press on one that can't be says why.)
const momentChoice = (t, { moments, as }, pick) => {
  // (One that was made for another kind of body has none that is chosen: then the Tab key comes in at the first.)
  const stop = moments.some(({ as: one }) => one === as) ? as : moments[0]?.as;
  const all = moments.map(({ as: one, why }) => h('button', { type: 'button', role: 'radio', class: `ed-choice${one === as ? ' on' : ''}${why ? ' ed-cant' : ''}`, 'aria-checked': String(one === as), tabindex: one === stop ? '0' : '-1', 'data-focus': `when:${one}`, onclick: () => pick(one, isAlong) }, h('span', {}, t(`when.${one}`))));
  const group = h('div', { class: 'ed-moments', role: 'radiogroup', 'aria-label': t('play.when') }, all);
  // (The arrow keys choose each one on the way, so whoever uses them isn't done with the first.)
  let isAlong = false;
  group.addEventListener('keydown', e => { isAlong = true; radioKeys(e); isAlong = false; });
  return group;
};

export function createMoments(place, t, { pick, more = () => [] }) {
  let last = null, isOpen = false;
  function show(next = last) {
    last = next;
    const { moments, as } = next, isThere = moments.some(({ as: one }) => one === as), all = isOpen || !isThere;
    redraw(place, isThere && h('div', { class: 'ed-for' }, h('b', {}, t(`when.${as}`)),
      moments.length > 1 && h('button', { type: 'button', class: 'btn', 'data-focus': 'when:change', 'aria-expanded': String(all), 'aria-label': `${t('own.change')}: ${t('play.when')}`, onclick: () => { isOpen = !isOpen; show(); } }, h('span', {}, t('own.change')), icon('down'))),
      all && momentChoice(t, next, choose), ...more());
  }
  function choose(one, isAlong) {
    const folds = !isAlong && !last.moments.find(({ as }) => as === one).why;
    isOpen = !folds;
    pick(one);
    if (folds) { show(); place.querySelector('[data-focus="when:change"]')?.focus(); }
  }
  return { show };
}

// Which of its pictures tells most of it: the one that differs most from the first, where it still stands there.
function telling([first, ...others]) {
  const all = [...first.art.join('')], differs = others.map(({ art }) => [...art.join('')].filter((ch, i) => ch !== all[i]).length), most = Math.max(0, ...differs);
  return most ? differs.indexOf(most) + 1 : 0;
}

export function createPlayStart(parent, { t, name, on }) {
  // Drawing it freely comes first, from each side there is. The templates are below, seen from the side chosen beside their name.
  const head = h('div', { class: 'ed-begin-head' }), foot = h('div', { class: 'ed-begin-foot' }), part = label => h('div', { class: 'ed-begins', role: 'group', 'aria-label': label }), own = part(t('play.free')), ready = part(t('templates'));
  const readyHead = h('div', { class: 'ed-begin-part' }), some = h('div', { class: 'ed-begin-some' }, readyHead, ready), drawsHead = h('div', { class: 'ed-begin-part' }, h('h2', {}, t('play.free'))), drawsIt = h('div', { class: 'ed-begin-some' }, drawsHead, own);
  const card = h('div', { class: 'card' }, h('h1', {}, t('play.begin', { name })), head, drawsIt, some, foot), el = h('main', { class: 'ed-start ed-play-start' }, card);
  parent.append(el);
  for (const one of [own, ready]) oneStop(one);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let last = null, isMore = false, top = 0;                    // isMore: somebody wants to see the others, too; top: how far down the page was when it was covered
  let films = [], shown = null, frame = 0, room = [];   // films: { el, canvas, play, colors, part, share, still, from, i }. share: how much of the room it takes; still: the picture it shows; from: when its round began, null while it stands still
  const when = createMoments(head, t, { pick: on.moment });

  // Once round, from the first picture on, and then it stands still again.
  function draw(film, i) { if (film.i !== i) { film.i = i; drawPicture(film.canvas, { ...film, art: film.play.pictures[i].art, room: film.share.map((part, n) => part * room[n]) }); } }
  function step(time) {
    frame = 0;
    for (const film of films) if (film.from !== null) {
      film.from ||= time;
      const ms = time - film.from;
      if (ms < roundMs(film.play)) draw(film, pictureAt(film.play, ms)); else { film.from = null; draw(film, film.still); }
    }
    if (films.some(({ from }) => from !== null)) frame = requestAnimationFrame(step);
  }
  function once(film) {
    if (calm.matches || film.from !== null || film.play.steps.length < 2) return;
    film.from = 0;                                             // (the next frame says when that was)
    frame ||= requestAnimationFrame(step);
  }

  // All of them as large as the largest lets them be, so nobody is smaller in one than in the others.
  function make(all) {
    const ways = all.filter(({ play }) => play), parts = ways.map(({ play: { pictures } }) => seenPart(pictures.map(({ art }) => art))), most = [2, 3].map(n => Math.max(...parts.map(part => part[n])));
    films = ways.map(({ id, view, play, colors }, i) => {
      const canvas = h('canvas', { 'aria-hidden': 'true' }), n = play.pictures.length;
      const one = h('button', { type: 'button', class: 'ed-begin', 'data-focus': `begin:${id}${view && i ? `:${view}` : ''}`, onclick: () => on.begin(id, play.view), onpointerenter: () => once(film), onfocusin: e => { if (el.contains(e.relatedTarget)) once(film); } }, h('span', { class: 'ed-begin-pic' }, canvas),
        h('span', { class: 'ed-called' }, h('b', {}, t(view ?? `play.way.${id}`)), !view && h('small', {}, t('play.pictures', { n }))));
      const [, , w, tall] = parts[i];
      const film = { el: one, isOwn: !!view, canvas, play: { ...play, steps: play.pictures.map(({ ms }, i) => [i, ms]) }, colors, part: parts[i], share: [w / most[0], tall / most[1]], still: telling(play.pictures), from: null, i: -1 };
      draw(film, film.still);
      return film;
    });
    for (const [place, its] of [[own, films.filter(one => one.isOwn)], [ready, films.filter(one => !one.isOwn)]]) {
      place.replaceChildren(...its.map(one => one.el));
      its.forEach((one, i) => { one.el.tabIndex = i ? -1 : 0; });
      place.parentElement.hidden = !its.length;
    }
  }

  // As large as the page lets them be, also when that changes.
  function resize() {
    const next = roomIn(el);
    if (next.join() === room.join()) return;
    room = next;
    for (const film of films) { const { i } = film; film.i = -1; draw(film, Math.max(0, i)); }
  }
  resize();
  const resized = new ResizeObserver(resize);
  resized.observe(el);

  // The others come after the ones that are there. The keyboard goes to the first of them.
  function others() {
    const n = films.length;
    isMore = true;
    show();
    films[n]?.el.focus();
  }
  function show(next = last) {
    last = next;
    const { ways, free = [], moments, as, views, view, says, none, goes } = next, first = ways.filter(one => !one.more), hides = !isMore && first.length > 0 && first.length < ways.length;
    const all = [...free, ...first, ...hides ? [] : ways.filter(one => one.more)], isSame = shown?.length === all.length && all.every(({ play }, i) => play === shown[i].play);
    if (!isSame) { const had = [own, ready].some(place => place.contains(el.getRootNode().activeElement)); shown = all; make(all); if (had) films[0]?.el.focus(); }
    redraw(readyHead, h('h2', {}, t('templates')), views.length > 1 && seg({ label: t('view'), focus: 'view', value: view, options: views.map(one => [one, t(one)]), onPick: on.look }),
      hides && button({ label: t('play.moreWays'), text: t('play.moreWays'), cls: 'btn', focus: 'begin:more', press: others }));
    head.hidden = as === null;
    if (as !== null) when.show({ moments, as });
    const words = says ?? (all.length ? null : none);
    redraw(foot, h('p', { class: words ? 'ed-words' : 'ed-hint', role: 'status' }, words ?? (goes ? t('play.goes', { n: goes }) : t('play.beginHow'))),
      goes > 0 && button({ name: 'undo', label: t('play.stay', { n: goes }), text: t('play.stay', { n: goes }), focus: 'begin:stay', press: () => on.stay() }));
  }

  return {
    show,
    room: { under: drawsHead, into: el, covers(on) { if (on) top = el.scrollTop; card.hidden = on; if (!on) el.scrollTop = top; } },
    focus() { (films[0]?.el ?? el.querySelector('button'))?.focus(); },
    hasKeyboard: () => el.contains(el.getRootNode().activeElement),
    destroy() { cancelAnimationFrame(frame); resized.disconnect(); films = []; el.remove(); },
  };
}
