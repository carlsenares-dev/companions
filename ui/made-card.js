// The part of a companion's page that changes it, for one a person made: its name, where its eyes are, how wide
// its arms, another file, and Delete. One that was drawn has no skin: only its name and Delete. Everything is
// kept at once.
import { t } from './strings.js';
import { h, card, icon, note, seg } from './dom.js';
import { eyesPicker, faceOf } from './eyes.js';
import { yesOrNo } from './made-page.js';

// ctx: { state (made.js), made, change(id, what), pickEyes(id, eyes, { typed }), useFile(id, bytes, confirmed, on),
//   chooseOther(id), remove(id, byKey), draftBack(id), redraw(), hold(on), focus(key) }.
export function madeCard(ctx, me) {
  const { state } = ctx, { id } = me.design, { source, notes, locked } = ctx.made.get(id), isSkin = me.design.plan === 'player';
  const words = locked ? t('made.no.newer') : state.notes.get(id), asked = state.asked?.id === id ? state.asked : null;
  return card({ icon: 'change', title: t('made.change') },
    words ? note(words) : null,
    state.halfBack.has(id) ? note(t('made.draft.notBack'), h('button', { type: 'button', class: 'btn', 'data-focus': 'made:draftBack', onclick: () => ctx.draftBack(id) }, icon('undo'), t('tryAgain'))) : null,
    locked ? null : [
      row(t('made.name'), nameField(ctx, me)),
      isSkin && source ? row(t('made.arms'), seg({ options: [['auto', t('made.armsAuto')], ['wide', t('made.armsWide')], ['slim', t('made.armsSlim')]], value: source.arms,
        label: t('made.arms'), focus: 'made:arms', onPick: v => ctx.change(id, { arms: v }) })) : null,
      isSkin && source ? eyes(ctx, me, source, notes) : null,
      asked ? note([h('b', {}, t('made.ask')), ' ', t('made.askWhy')],
        ...yesOrNo(() => ctx.useFile(id, asked.bytes, true, asked.on), () => { state.asked = null; ctx.redraw(); ctx.focus('made:other'); })) : null],
    h('div', { class: 'made-foot' },
      locked || !isSkin ? null : h('button', { type: 'button', class: 'btn', 'data-focus': 'made:other', onclick: () => ctx.chooseOther(id) }, icon('file'), t('made.otherFile')),
      h('button', { type: 'button', class: 'btn quiet', 'data-focus': 'made:delete', onclick: e => ctx.remove(id, e.detail === 0) }, t('made.delete'))));
}

const row = (label, ...body) => h('div', { class: 'look-row' }, h('div', { class: 'look-label' }, h('span', {}, label)), h('div', { class: 'look-body' }, ...body));

// The name, kept when the person leaves the field or presses Enter; Escape puts the old one back. The field
// stays the same element while its page is open, so drawing the page again takes nothing away that was typed.
// While a name is on its way (`sent`) it's the one that counts, not the last one drawn. One that was refused stays
// in the field as typed, for another try: with Enter or when the page goes, not by itself when the field loses the focus.
function nameField(ctx, me) {
  const { state } = ctx, { id, name } = me.design;
  if (state.name?.id !== id) {
    const field = h('input', { type: 'text', class: 'name-field', 'aria-label': t('made.name'), dir: 'auto', autocomplete: 'off', spellcheck: 'false', 'data-focus': 'made:name',
      oninput: () => { mine.typed = true; mine.refused = false; },
      onblur: () => setTimeout(() => { if (!mine.refused && field.getRootNode().activeElement !== field) mine.keep(); }),   // (drawing the page takes the focus for a moment too)
      onkeydown: e => {
        if (e.isComposing) return;
        if (e.key === 'Enter') mine.keep();
        else if (e.key === 'Escape' && mine.typed) { e.stopPropagation(); mine.typed = false; field.value = mine.last(); }
      } });
    const mine = { id, field, name, typed: false, refused: false, sent: null, last: () => mine.sent?.name ?? mine.name,
      async keep() {
        if (!mine.typed) return;
        mine.typed = false;
        if (field.value === mine.last()) return;
        const sent = mine.sent = { name: field.value }, { refused } = await ctx.change(id, { name: sent.name });
        if (mine.sent !== sent) return;      // another one was sent since, and that one's answer counts
        mine.sent = null;
        if (!refused) ctx.redraw();
        else if (!mine.typed) mine.typed = mine.refused = true;      // (not when something else was typed since)
      } };
    state.name = mine;
    field.value = name;
  }
  const mine = state.name;
  mine.name = name;
  if (!mine.typed && !mine.sent && mine.field.value !== name) mine.field.value = name;
  return mine.field;
}

// Its eyes: closed unless they weren't found for sure, or the person opened it.
function eyes(ctx, me, source, notes) {
  const { state } = ctx, { id } = me.design;
  if (!state.eyesOpen.has(id) && notes) state.eyesOpen.set(id, notes.eyes === 'unsure');
  const open = !!state.eyesOpen.get(id), draft = state.draft?.id === id ? state.draft.box : null, chosen = draft ?? source.eyes;
  const box = typeof chosen === 'object' ? chosen : chosen === 'none' ? null : notes?.patch ?? null;
  const choice = (value, text) => h('button', { type: 'button', class: 'btn', 'aria-pressed': String(chosen === value), 'data-focus': `made:eyes:${value}`, onclick: () => ctx.pickEyes(id, value) }, text);
  return h('div', { class: 'eyes' },
    h('button', { type: 'button', class: 'link eyes-open', 'aria-expanded': String(open), 'data-focus': 'made:eyes', onclick: () => { state.eyesOpen.set(id, !open); ctx.redraw(); } },
      icon('down'), h('span', {}, t('made.eyes'))),
    open ? h('div', { class: 'eyes-in' },
      eyesPicker({ face: faceOf(me.design), box, hold: ctx.hold, pick: (at, how) => ctx.pickEyes(id, at, how) }),
      h('div', { class: 'eyes-side' },
        h('p', {}, notes?.eyes === 'unsure' ? t('made.eyesUnsure') : t('made.eyesHint')),
        h('p', { class: 'hint', id: 'made-eyes-keys' }, t('made.eyesKeys')),
        h('div', { class: 'eyes-does' }, choice('auto', t('made.findEyes')), choice('none', t('made.noEyes'))))) : null);
}
