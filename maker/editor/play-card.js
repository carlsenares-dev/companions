// The card beside an animation's grid, with what there is to say about all of it: when it plays, how fast, whether it goes back
// the way it came, how many times in a row, and the way to begin it again.
//
//   const card = createPlayCard(parent, { t, on: { moment(as), hit(), time(ms), back(on), often(n), anew() } })
//   card.show({ moments, as, hit, open, alone, pace, back, clock, says, hidden })
//       alone    it has one picture only: how fast that is, the line over the row has, and nothing goes back or round yet
//       pace     null when its pictures differ in that
//       clock    { times, most }, as play-work.js gives it (times null: it has none)
//       says     one sentence about the moments, or null.     hidden: something else has the card's place
import { labeledSwitch } from '../../ui/dom.js';
import { button, h, redraw } from './kit.js';
import { FAST, paces } from './picture-row.js';
import { createMoments } from './play-start.js';

export function createPlayCard(parent, { t, on }) {
  const when = h('div', { class: 'ed-when' }), more = h('div', { class: 'ed-play-more' });
  const el = h('section', { class: 'card ed-tabbed ed-play-card', 'aria-label': t('play.about') }, h('div', { class: 'ed-about' }, h('h2', {}, t('play.when')), when, more));
  parent.append(el);
  let last = null, now = null;
  const moment = createMoments(when, t, { pick: on.moment, more: () => [now.says && h('p', { class: 'ed-words', role: 'status' }, now.says)] });
  return {
    show(next) {
      el.hidden = next.hidden;
      if (JSON.stringify(next) === last) return;
      last = JSON.stringify(next); now = next;
      const { moments, as, hit, open, alone, pace, back, clock: { times, most } } = next;
      moment.show({ moments, as });
      const step = (name, by, why) => button({ name, label: t(by > 0 ? 'play.oftener' : 'play.rarer'), cls: 'ed-small', focus: `times:${name}`, why, press: (_, no) => { if (!no) on.often(now.clock.times + by); } });
      redraw(more,
        hit !== undefined && button({ label: t('play.hits'), text: t('play.hits'), focus: 'play:hit', on: hit === open, press: () => on.hit() }),
        as === 'fight' && h('p', { class: 'ed-hint' }, t('play.touch')),
        !alone && h('div', { class: 'ed-fast' }, h('span', { class: 'ed-label' }, t('play.fast'), !pace && h('small', {}, t('play.mixed'))), paces(t, FAST, { label: t('play.fast'), focus: 'fast', value: pace, pick: on.time })),
        !alone && h('div', { class: 'ed-switch' }, labeledSwitch({ on: back, text: h('span', {}, t('play.back'), h('small', {}, t('play.backHow'))), onToggle: on.back, focus: 'play:back' })),
        !alone && times !== null && h('div', { class: 'ed-times' }, h('span', { role: 'status' }, t('play.times', { n: times })), step('minus', -1, times > 1 ? null : t('play.once')), step('plus', 1, times < most ? null : t('play.oftenest'))),
        button({ name: 'undo', label: t('play.anew'), title: t('play.anewHow'), text: t('play.anew'), focus: 'play:anew', press: () => on.anew() }));
    },
  };
}
