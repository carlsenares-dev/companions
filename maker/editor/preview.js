// The moving picture beside the drawing: the live preview (../stage-link.js) with its buttons. It only shows what it's
// given and says which drawing an answer is about: `about` is whatever show() was told with a design.
//   const preview = createPreview(parent, { t, check, wears, on: { fault(about), hat(on) } })
//                                  wears: the key of the skin it has on, of those in the design it's shown (missing: its own colors)
//   preview.show(design, about)    a drawing that moves
//   preview.hold(text)             one that can't be shown: the last good one goes on moving, or the text has its place
//   preview.empty(text)            nothing is drawn: the text has its place, and no earlier one comes back
//   preview.wait()                 there is a newer drawing, one of the above will follow: what the check still says about
//                                  an earlier one doesn't count any more, and what moves goes on
//   preview.blink(about)           it blinks once, as soon as what was made of this is there
//   preview.play(key, about)       it plays that move once, as soon as what was made of this is there: a Show me key, or 'hop',
//                                  once on the spot. Only the last one counts, and wait() and a newer drawing drop it.
//                                  Resolves to { played, reason } (../stage-link.js)
//   preview.loop(id, about, { picture })
//                                  its animation with that id over and over, as soon as what was made of this is there, and in
//                                  every newer drawing that has it. The buttons for that, Play and Stop, stand in the place of
//                                  Walk and Sleep then. Resolves to { played, reason }, too, 'stopped' while Stop holds it, or
//                                  when less motion is asked for in the system and nobody has pressed Play yet. One that fails
//                                  isn't played again before somebody does. null: no more of it, and the old buttons are back.
//                                  picture: the number of the one somebody just changed, from 0. This drawing begins with it,
//                                  and with the first in every round after that. Asked for right after show(), nothing else
//                                  is seen before it
//                                  When it can't be played, the reason stands under it until it plays again
//   preview.rest(on)               nobody can see it for now: nothing moves in it, and it goes on afterwards
//   preview.say(text, buttons)     what stands under it, with buttons if there are any
//   preview.place(on)              whether that has its place also while nothing stands there, so that nothing below it moves
//   preview.puts(hat)              from now on it has that one on, one that somebody makes (engine/own-file.js), or none (null). There is no button
//                                  for a hat then
//   preview.kind(kind)    preview.destroy()
//   preview.room                   where something else can be seen instead (itself.js): { under: a row under the buttons, into: the card,
//                                  covers(on) }. Covered it rests, none of it can be reached, and what there is to say waits: the card keeps its height
// show, hold and empty say whether a text is in front of it. Only the newest counts: one from before that is still being checked doesn't come any more.
import { seg } from '../../ui/dom.js';
import { createStage } from '../stage-link.js';
import { button, h, redraw } from './kit.js';

const MOVES = { walk: 'far', sleep: 'nap' }, HAT = 'tophat', KEPT = 40;
const CANT = { room: 'noRoom', unseen: 'play.not.view', skin: 'notNow' };   // what keeps an animation from being played, in words

export function createPreview(parent, { t, check, wears, dark = false, on }) {
  const frame = h('div', { class: 'ed-stage' }), cover = h('p', { class: 'ed-cover' }, h('span', {}, t('begin'))), row = h('div', { class: 'ed-plays' }), words = h('p', { class: 'ed-words', role: 'status', hidden: true }), under = h('div', { class: 'ed-under-plays' });
  const its = [h('div', { class: 'ed-stage-place' }, frame, cover), row, under, words], card = h('section', { class: 'card ed-preview', 'aria-label': t('preview') }, its);
  parent.append(card);
  let keys = new Set(), noRoom = new Set(), asked = null, hat = false, ground = dark ? 'dark' : 'light', kind = 'legs', covered = true;
  const abouts = new Map();                                    // a design's number -> what it was made of
  let last = { text: '', n: 0 }, bad = 0, before = 0;          // the newest one; the last that went wrong; those up to `before` are from before the grid was empty
  let blinks = 0, rests = false, isBehind = false;             // the design that is to blink once it's there; whether nobody can see it; whether something else lies over it
  let over = null;                                             // the animation it does over and over: { id, on, why, says }. on: until Stop; why: what is in the way of playing it in this drawing; says: the same, under the preview, until it plays again
  let said = [], told = null, isPlaced = false;                // what was given to say(); what of `over` stands there; place()
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const fault = ({ design }) => { bad = design; on.fault(abouts.get(design)); };
  const stage = createStage(frame, { check, label: t('preview'), onRefused: fault, onFailed: fault,
    onState(now) {
      if (now.state === 'shown') { keys = new Set(now.keys); noRoom = new Set(now.noRoom); if (over?.on && over.why === t(CANT.room)) goOn(); if (now.design === blinks) { blinks = 0; stage.blink(); } }
      if (now.state === 'empty' || now.state === 'loading') keys = new Set();
      if (now.state === 'playing' || now.state === 'picture') return;   // (the tour goes on by itself, and so does the loop: only what was asked for lights up)
      if (now.state === 'looping' && over) { if (now.key) over.why = over.says = null; else halted(now.reason); }
      buttons();
    } });
  let puts;                                                    // the hat of puts(), undefined without it
  const wear = () => stage.wear({ hat: puts !== undefined ? puts ?? 'none' : hat ? HAT : 'none', skin: wears });
  stage.ground(ground);
  stage.rest(true);
  if (wears) wear();

  // design: only with that one, once it's there.
  async function play(key, design) {
    const mine = asked = { key };
    buttons();
    const answer = await stage.play(key, { design });
    if (asked === mine) { asked = null; buttons(); }
    return answer;
  }
  // Asks for the animation with the newest drawing there is, or, when that can't be shown, with the one that goes on moving.
  async function goOn(picture) {
    const mine = over, answer = await stage.loop(mine.id, { design: last.n, picture });
    if (over === mine && !answer.played) { halted(answer.reason); buttons(); }
    return answer;
  }
  // It's over, or never began. Only one that failed, or a move that was asked for, stops it for good: what is in the way in
  // one drawing (it's too big, it isn't in it, it never got there) needn't be in the next.
  function halted(reason) {
    if (reason === 'failed' || (reason === 'replaced' && asked)) over.on = false;
    if (Object.hasOwn(CANT, reason)) over.why = over.says = t(CANT[reason]);
  }
  function press(on) { over.on = on; buttons(); if (on) goOn(); else stage.loop(null); }
  // (A drawing that comes after one that couldn't be played says nothing yet: what stood there stays, or it would come and go
  // with every stroke.)
  function tells() {
    if (isBehind) return;
    told = (!covered && over?.says) || null;
    const [all, ...more] = said, text = covered && all === cover.firstChild.textContent ? null : all;   // (not twice)
    redraw(words, told && h('div', {}, told), text && h('span', {}, text), ...more); words.hidden = !isPlaced && !told && !text && !more.some(Boolean);
  }
  function buttons() {
    if (((!covered && over?.says) || null) !== told) tells();
    const move = (name, key, text) => button({ name: name === 'fly' ? 'travel' : name, label: text, text, focus: `play:${name}`, on: asked?.key === key,
      why: covered ? t('begin') : noRoom.has(key) ? t('noRoom') : keys.has(key) ? null : t('notNow'), press: (_, why) => { if (!why) play(key); } });
    const turn = (name, on) => button({ name, label: t(name), text: t(name), focus: `play:${name}`, on: over.on === on, why: covered ? t('begin') : on ? over.why : null, press: (_, why) => { if (!why && over.on !== on) press(on); } });
    redraw(row, over ? [turn('play', true), turn('stop', false)] : [move(kind === 'floats' ? 'fly' : 'walk', MOVES.walk, t(kind === 'floats' ? 'fly' : 'walk')), move('sleep', MOVES.sleep, t('sleep'))],
      puts === undefined && button({ name: 'hat', label: t('hat'), text: t('hat'), on: hat, press: () => { hat = !hat; wear(); buttons(); on.hat(hat); } }),
      h('span', { class: 'ed-grow' }),
      seg({ label: t('behind'), cls: 'ed-grounds', focus: 'ground', value: ground, onPick: v => { ground = v; stage.ground(v); buttons(); },
        options: ['light', 'dark', 'checkered'].map(v => [v, h('i', { class: `ed-ground ${v}`, role: 'img', 'aria-label': t(`behind.${v}`) }), t(`behind.${v}`)]) }));
  }
  // Something in front of it, until there is something to see: its text, or null.
  function covers(text) {
    if (text) cover.firstChild.textContent = text;
    if (covered === !!text) { if (covered) tells(); return covered; }
    covered = !!text;
    tells();
    cover.hidden = !covered; frame.classList.toggle('ed-away', covered);
    rest();
    buttons();
    return covered;
  }
  const rest = () => stage.rest(covered || rests || isBehind);
  // The one that is in the frame goes on. (When the newest never got there, the same drawing has to be sent again.)
  function stay() { const n = stage.drop(); if (n !== last.n) last = { text: '', n: 0 }; return n; }
  buttons();
  return {
    show(design, about) {
      // Only its name is another: it needn't start again.
      const text = JSON.stringify({ ...design, name: '' }), again = text === last.text;
      if (!again) last = { text, n: stage.show(design) };
      abouts.set(last.n, about);
      if (abouts.size > KEPT) abouts.delete(abouts.keys().next().value);
      covers(null);
      if (over && !again) { over.why = null; if (over.on) goOn(); else over.says = null; buttons(); }
      if (again && bad === last.n) on.fault(about);
      return covered;
    },
    hold(text) { return covers(stay() > before ? null : text); },
    empty(text) { before = stay(); last = { text: '', n: 0 }; return covers(text); },
    wait() { stay(); },
    puts(next) { const isFirst = puts === undefined; puts = next; wear(); if (isFirst) buttons(); },
    kind(next) { if (kind !== next) { kind = next; buttons(); } },
    blink(about) { for (const [n, of] of abouts) if (of === about) blinks = n; },
    async play(key, about) { return abouts.get(last.n) === about ? play(key, last.n) : { played: false, reason: 'dropped' }; },
    async loop(id, about, { picture } = {}) {
      if (id === null) {
        if (over) { over = null; stage.loop(null); stage.tour(!calm.matches); buttons(); }
        return { played: false, reason: 'stopped' };
      }
      if (abouts.get(last.n) !== about) return { played: false, reason: 'dropped' };
      if (!over) stage.tour(false);                            // (what Stop leaves is a companion that stands there)
      if (over?.id !== id) { if (over) stage.loop(null); over = { id, on: !calm.matches, why: null, says: null }; buttons(); }
      return over.on ? goOn(picture) : { played: false, reason: 'stopped' };
    },
    rest(on) { rests = on; rest(); },
    room: { under, into: card, covers(on) { isBehind = on; for (const one of its) one.inert = on; rest(); if (!on) tells(); } },
    say(...what) { said = what; tells(); },
    place(on) { if (on !== isPlaced) { isPlaced = on; words.classList.toggle('ed-placed', on); tells(); } },
    destroy: () => stage.destroy(),
  };
}
