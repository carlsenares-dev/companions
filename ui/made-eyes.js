// Where the eyes of a companion are that somebody made from a player skin, on its page beside what changes color: a line that opens, and in it
// its face (eyes.js), "Find them for me" and "It has no eyes". Everything is kept at once.
import { t } from './strings.js';
import { h, icon } from './dom.js';
import { eyesPicker, faceOf } from './eyes.js';

// ctx: { state (made.js), made, pickEyes(id, eyes, { by, typed }), redraw(), hold(on) }. Null for one whose eyes nobody can choose.
export function madeEyes(ctx, me, idPrefix = '') {
  const { state } = ctx, { id } = me.design, its = eyesOf(ctx, me);
  if (!its) return null;
  const { source, notes, isOpen } = its, keys = `${idPrefix}made-eyes-keys`, draft = state.draft?.id === id ? state.draft.eyes : null, chosen = draft ?? source.eyes, isPlace = typeof chosen === 'object';
  const eyes = isPlace ? chosen : chosen === 'none' ? null : notes?.patch ?? null;
  const choice = (value, text) => h('button', { type: 'button', class: 'btn', 'aria-pressed': String(chosen === value), 'data-focus': `made:eyes:${value}`, onclick: () => ctx.pickEyes(id, value) }, text);
  return h('div', { class: 'eyes' },
    h('button', { type: 'button', class: 'link eyes-open', 'aria-expanded': String(isOpen), 'data-focus': 'made:eyes', onclick: () => { state.eyesOpen.set(id, !isOpen); ctx.redraw(); } },
      icon('down'), h('span', {}, t('made.eyes'))),
    isOpen ? h('div', { class: 'eyes-in' },
      // (Which half they chose them in isn't in its file. There it's the left one.)
      eyesPicker({ face: faceOf(me.design), eyes, by: isPlace ? state.eyesBy.get(id) ?? 0 : null, keys, hold: ctx.hold, pick: (to, how) => ctx.pickEyes(id, to, how) }),
      h('div', { class: 'eyes-side' },
        h('p', {}, notes?.eyes === 'unsure' ? t('made.eyesUnsure') : t('made.eyesHint')),
        h('p', { class: 'heard', id: keys }, t('made.eyesKeys')),
        h('div', { class: 'eyes-does' }, choice('auto', t('made.findEyes')), choice('none', t('made.noEyes'))))) : null);
}

// Whatever that shows, for a page that makes it anew only when something in it is another (as cardFacts in made-card.js).
export function eyesFacts(ctx, me) {
  const { state } = ctx, { id } = me.design, its = eyesOf(ctx, me);
  return its ? [me.design, JSON.stringify([its.source.eyes, its.notes, state.draft?.id === id && state.draft.eyes]), its.isOpen] : [null];
}

// Closed unless they weren't found for sure, or the person opened it.
function eyesOf({ state, made }, { design: { id, plan } }) {
  if (plan !== 'player' || !made.isMade(id)) return null;
  const { source, notes, locked, unreadable } = made.get(id, { picture: true });
  if (!source || locked || unreadable) return null;
  if (!state.eyesOpen.has(id) && notes) state.eyesOpen.set(id, notes.eyes === 'unsure');
  return { source, notes, isOpen: !!state.eyesOpen.get(id) };
}
