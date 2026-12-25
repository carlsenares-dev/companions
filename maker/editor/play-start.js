// How an animation begins: a page with what the companion can do already, each a small picture of it that moves. One press on
// one makes its pictures, and somebody changes them from there. It has the moment it is for over it, and the side it's seen from
// where there are two. When there are pictures already it says that they go, and there is a way back to them.
//
//   const start = createPlayStart(parent, { t, name, on: { moment(as), look(view), begin(id), stay() } })
//   start.show({ ways, moments, as, views, view, says, goes })    ways, moments and views as play-work.js gives them. says: one
//                        sentence, or null. goes: how many pictures go when one of these is taken, 0 when there are none
//   start.focus(), start.hasKeyboard(), start.destroy()
//
//   momentChoice(t, { moments, as }, pick)      the moments to choose from, the same wherever they're shown
import { oneStop, seg } from '../../ui/dom.js';
import { pictureAt, roundMs } from '../../engine/play-pictures.js';
import { button, h, redraw } from './kit.js';
import { drawPicture, seenPart } from './picture-row.js';

const HOW = { idle: 'play.beginIdle', dance: 'play.beginDance' };   // when that is, for a moment whose name alone doesn't say it
const REST = 700;                                              // ms between two turns, as the preview has it
const roomIn = ({ clientWidth: wide, clientHeight: high }) => (wide >= 980 && high >= 660 ? [190, 168] : [wide < 460 ? 118 : 150, high < 440 ? 76 : high < 600 ? 104 : 132]);   // for one of them on a page of that size, in CSS pixels

// (All but the first are a way out of the one before: a press on one that can't be says why.)
export const momentChoice = (t, { moments, as }, pick) => {
  // (One that was made for another kind of body has none that is chosen: then the Tab key comes in at the first.)
  const stop = moments.some(({ as: one }) => one === as) ? as : moments[0]?.as;
  const all = moments.map(({ as: one, why }) => h('button', { type: 'button', role: 'radio', class: `ed-choice${one === as ? ' on' : ''}${why ? ' ed-cant' : ''}`, 'aria-checked': String(one === as), tabindex: one === stop ? '0' : '-1', 'data-focus': `when:${one}`, onclick: () => pick(one) }, h('span', {}, t(`when.${one}`))));
  const group = h('div', { class: 'ed-moments', role: 'radiogroup', 'aria-label': t('play.when') }, all);
  group.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], at = all.indexOf(e.target);
    if (!step || at < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const next = all[(at + step + all.length) % all.length];
    next.focus(); next.click();
  });
  return group;
};

export function createPlayStart(parent, { t, name, on }) {
  const head = h('div', { class: 'ed-begin-head' }), tiles = h('div', { class: 'ed-begins', role: 'group', 'aria-label': t('play.begins') }), foot = h('div', { class: 'ed-begin-foot' });
  const el = h('main', { class: 'ed-start ed-play-start' }, h('div', { class: 'card' }, h('h1', {}, t('play.begin', { name })), head, tiles, foot));
  parent.append(el);
  oneStop(tiles);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let films = [], shown = null, pointed = null, frame = 0, room = [];   // films: { el, canvas, play, colors, part, share, from, i }. share: how much of the room it takes

  // Each as the preview will play it: its rounds, then a rest. With less motion set in the system one moves only while the
  // pointer or the keyboard is on it.
  function draw(film, i) { if (film.i !== i) { film.i = i; drawPicture(film.canvas, { ...film, art: film.play.pictures[i].art, room: film.share.map((part, n) => part * room[n]) }); } }
  function step(time) {
    frame = 0;
    let moves = false;
    for (const film of films) {
      if (film.play.steps.length < 2) continue;
      if (calm.matches && pointed !== film.el) { film.from = null; draw(film, 0); continue; }
      film.from ??= time; moves = true;
      const { play } = film, on = roundMs(play) * (play.times ?? 1), ms = (time - film.from) % (on + (play.as === 'idle' ? REST : 0));
      draw(film, ms < on ? pictureAt(play, ms) : 0);
    }
    if (moves) frame = requestAnimationFrame(step);
  }
  const go = () => { if (!frame && films.length) frame = requestAnimationFrame(step); };
  const point = target => { pointed = target?.closest?.('.ed-begin') ?? null; go(); };
  tiles.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') point(e.target); });
  tiles.addEventListener('pointerleave', () => point(null));
  tiles.addEventListener('focusin', e => point(e.target));
  tiles.addEventListener('focusout', () => point(null));

  // All of them as large as the largest lets them be, so nobody is smaller in one than in the others.
  function make(ways) {
    const parts = ways.map(({ play: { pictures } }) => seenPart(pictures.map(({ art }) => art))), most = [2, 3].map(n => Math.max(...parts.map(part => part[n])));
    films = ways.map(({ id, play, colors }, i) => {
      const canvas = h('canvas', { 'aria-hidden': 'true' }), n = play.pictures.length;
      const one = h('button', { type: 'button', class: 'ed-begin', 'data-focus': `begin:${id}`, onclick: () => on.begin(id) }, h('span', { class: 'ed-begin-pic' }, canvas),
        h('span', { class: 'ed-called' }, h('b', {}, t(`play.way.${id}`)), h('small', {}, id === 'still' ? t('play.way.stillHow') : t('play.pictures', { n }))));
      const [, , w, tall] = parts[i];
      const film = { el: one, canvas, play: { ...play, steps: play.pictures.map(({ ms }, i) => [i, ms]) }, colors, part: parts[i], share: [w / most[0], tall / most[1]], from: null, i: -1 };
      draw(film, 0);
      return film;
    });
    tiles.replaceChildren(...films.map(one => one.el));
    films.forEach((one, i) => { one.el.tabIndex = i ? -1 : 0; });
    go();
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

  return {
    show({ ways, moments, as, views, view, says, goes }) {
      if (ways !== shown) { const had = tiles.contains(tiles.getRootNode().activeElement); shown = ways; make(ways); if (had) films[0]?.el.focus({ preventScroll: true }); }
      redraw(head, momentChoice(t, { moments, as }, on.moment), views.length > 1 && seg({ label: t('view'), focus: 'view', value: view, options: views.map(one => [one, t(one)]), onPick: on.look }));
      redraw(foot, h('p', { class: says ? 'ed-words' : 'ed-hint', role: 'status' }, says ?? (goes ? t('play.goes', { n: goes }) : ways.length ? t(HOW[as] ?? 'play.beginHow') : t('play.cant', { name }))),
        goes > 0 && button({ name: 'undo', label: t('play.stay', { n: goes }), text: t('play.stay', { n: goes }), focus: 'begin:stay', press: () => on.stay() }));
    },
    focus() { (films[0]?.el ?? el.querySelector('button'))?.focus({ preventScroll: true }); },
    hasKeyboard: () => el.contains(el.getRootNode().activeElement),
    destroy() { cancelAnimationFrame(frame); resized.disconnect(); films = []; el.remove(); },
  };
}
