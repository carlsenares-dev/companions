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
//   preview.say(text, buttons)     what stands under it, with buttons if there are any
//   preview.kind(kind)    preview.destroy()
// show, hold and empty say whether a text is in front of it. Only the newest counts: one from before that is still being checked doesn't come any more.
import { seg } from '../../ui/dom.js';
import { createStage } from '../stage-link.js';
import { button, h, redraw } from './kit.js';

const MOVES = { walk: 'far', sleep: 'nap' }, HAT = 'tophat', KEPT = 40;

export function createPreview(parent, { t, check, wears, dark = false, on }) {
  const frame = h('div', { class: 'ed-stage' }), cover = h('p', { class: 'ed-cover' }, h('span', {}, t('begin'))), row = h('div', { class: 'ed-plays' }), words = h('p', { class: 'ed-words', role: 'status', hidden: true });
  parent.append(h('section', { class: 'card ed-preview', 'aria-label': t('preview') }, h('div', { class: 'ed-stage-place' }, frame, cover), row, words));
  let keys = new Set(), noRoom = new Set(), asked = null, hat = false, ground = dark ? 'dark' : 'light', kind = 'legs', covered = true;
  const abouts = new Map();                                    // a design's number -> what it was made of
  let last = { text: '', n: 0 }, bad = 0, before = 0;          // the newest one; the last that went wrong; those up to `before` are from before the grid was empty
  let blinks = 0;                                              // the design that is to blink once it's there
  const fault = ({ design }) => { bad = design; on.fault(abouts.get(design)); };
  const stage = createStage(frame, { check, label: t('preview'), onRefused: fault, onFailed: fault,
    onState(now) {
      if (now.state === 'shown') { keys = new Set(now.keys); noRoom = new Set(now.noRoom); if (now.design === blinks) { blinks = 0; stage.blink(); } }
      if (now.state === 'empty' || now.state === 'loading') keys = new Set();
      if (now.state === 'playing') return;                     // (the tour goes on by itself: only what was asked for lights up)
      buttons();
    } });
  const wear = () => stage.wear({ hat: hat ? HAT : 'none', skin: wears });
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
  function buttons() {
    const move = (name, key, text) => button({ name: name === 'fly' ? 'travel' : name, label: text, text, focus: `play:${name}`, on: asked?.key === key,
      why: covered ? t('begin') : noRoom.has(key) ? t('noRoom') : keys.has(key) ? null : t('notNow'), press: (_, why) => { if (!why) play(key); } });
    redraw(row, move(kind === 'floats' ? 'fly' : 'walk', MOVES.walk, t(kind === 'floats' ? 'fly' : 'walk')), move('sleep', MOVES.sleep, t('sleep')),
      button({ name: 'hat', label: t('hat'), text: t('hat'), on: hat, press: () => { hat = !hat; wear(); buttons(); on.hat(hat); } }),
      h('span', { class: 'ed-grow' }),
      seg({ label: t('behind'), cls: 'ed-grounds', focus: 'ground', value: ground, onPick: v => { ground = v; stage.ground(v); buttons(); },
        options: ['light', 'dark', 'checkered'].map(v => [v, h('i', { class: `ed-ground ${v}`, role: 'img', 'aria-label': t(`behind.${v}`) }), t(`behind.${v}`)]) }));
  }
  // Something in front of it, until there is something to see: its text, or null.
  function covers(text) {
    if (text) cover.firstChild.textContent = text;
    if (covered === !!text) return covered;
    covered = !!text;
    cover.hidden = !covered; frame.classList.toggle('ed-away', covered);
    stage.rest(covered);
    buttons();
    return covered;
  }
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
      if (again && bad === last.n) on.fault(about);
      return covered;
    },
    hold(text) { return covers(stay() > before ? null : text); },
    empty(text) { before = stay(); last = { text: '', n: 0 }; return covers(text); },
    wait() { stay(); },
    kind(next) { if (kind !== next) { kind = next; buttons(); } },
    blink(about) { for (const [n, of] of abouts) if (of === about) blinks = n; },
    async play(key, about) { return abouts.get(last.n) === about ? play(key, last.n) : { played: false, reason: 'dropped' }; },
    say(text, ...more) { redraw(words, text && h('span', {}, text), ...more); words.hidden = !text; },
    destroy: () => stage.destroy(),
  };
}
