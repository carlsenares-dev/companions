// The part of a companion's page that changes it, for one a person made: its name, where its eyes are, how wide
// its arms, another file, Save as a file, and Delete. One that was drawn has no skin: only its name and the last two. In the
// place of Save as a file one that was made from an app's icon says that it can't be.
// Everything is kept at once.
import { t } from './strings.js';
import { h, card, icon, note, seg } from './dom.js';
import { eyesPicker, faceOf } from './eyes.js';

// ctx: { state (made.js), made, goesWithout(id) whether something of it isn't in its file, as it isn't finished, change(id, what), pickEyes(id, eyes, { typed }),
//   useFile(id, bytes, confirmed, on), chooseOther(id), saveFile(id), remove(id, byKey), draftBack(id), redraw(), hold(on),
//   focus(key) }.
export function madeCard(ctx, me, idPrefix = '') {
  const file = idPrefix + 'made-file';
  const { state } = ctx, { id } = me.design, { source, notes, locked, unreadable } = ctx.made.get(id, { picture: true }), isSkin = me.design.plan === 'player';
  const asked = state.asked?.id === id ? state.asked : null, canSave = !!ctx.made.canSave?.(id), isFromIcon = !!ctx.made.canSave && !!ctx.made.isFromIcon?.(id);
  const extra = canSave && (ctx.goesWithout(id) ? t('made.saveWithout') : isSkin && source ? t('made.saveSkin') : null);
  return card({ icon: 'change', title: t('made.change') },
    [locked ? t('made.no.newer') : unreadable ? t('made.no.no-picture') : null, state.notes.get(id)].filter(Boolean).map(words => note(words)),
    state.halfBack.has(id) ? note(state.halfBack.get(id), h('button', { type: 'button', class: 'btn', 'data-focus': 'made:draftBack', onclick: () => ctx.draftBack(id) }, icon('undo'), t('tryAgain'))) : null,
    locked ? null : [
      row(t('made.name'), nameField(ctx, me)),
      isSkin && source && !unreadable ? row(t('made.arms'), seg({ options: [['auto', t('made.armsAuto')], ['wide', t('made.armsWide')], ['slim', t('made.armsSlim')]], value: source.arms,
        label: t('made.arms'), focus: 'made:arms', onPick: v => ctx.change(id, { arms: v }) })) : null,
      isSkin && source && !unreadable ? eyes(ctx, me, source, notes, idPrefix + 'made-eyes-keys') : null,
      asked ? note([h('b', {}, t('made.ask')), ' ', t('made.askWhy')],
        ...yesOrNo(() => ctx.useFile(id, asked.bytes, true, asked.on), () => { state.asked = null; ctx.redraw(); ctx.focus('made:other'); })) : null],
    h('div', { class: 'made-foot' },
      locked || !isSkin ? null : h('button', { type: 'button', class: 'btn', 'data-focus': 'made:other', onclick: () => ctx.chooseOther(id) }, icon('file'), t('made.otherFile')),
      h('div', { class: 'made-does' },
        isFromIcon ? h('p', { class: 'hint' }, t('made.saveIcon')) : null,
        canSave ? h('button', { type: 'button', class: 'btn', 'data-focus': 'made:save', 'aria-describedby': file, onclick: () => ctx.saveFile(id) }, t('made.saveFile')) : null,
        h('button', { type: 'button', class: 'btn quiet', 'data-focus': 'made:delete', onclick: e => ctx.remove(id, e.detail === 0) }, t('made.delete')))),
    canSave ? h('p', { class: 'hint of-file', id: file }, t('made.saveHolds'), extra ? ' ' + extra : null) : null);
}

// Whatever it shows, for a page that makes it anew only when something in it is another (ui/menu/tree.js: part): two lists with the same
// in them are the same card. The field with the name is brought up to date here, and is the same element in the next card.
export function cardFacts(ctx, me) {
  const { state, made } = ctx, { id } = me.design, { source, notes, locked, unreadable } = made.get(id, { picture: true });
  return [!!locked, !!unreadable, state.notes.get(id), state.halfBack.get(id), locked ? null : nameField(ctx, me), JSON.stringify([source?.arms, source?.eyes, notes, state.draft?.id === id && state.draft.box]), areEyesOpen(state, id, notes),
    state.asked?.id === id ? state.asked : null, !!made.canSave?.(id), !!made.isFromIcon?.(id), ctx.goesWithout(id)];
}

const yesOrNo = (yes, no) => [
  h('button', { type: 'button', class: 'btn primary', 'data-focus': 'made:yes', onclick: yes }, t('made.yes')),
  h('button', { type: 'button', class: 'btn', 'data-focus': 'made:no', onclick: no }, t('made.notOne')),
];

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
      // Resolves to whether the newest one is kept then.
      async keep() {
        if (mine.typed && field.value !== mine.last()) {
          const sent = mine.sent = { name: field.value };
          sent.kept = ctx.change(id, { name: sent.name }).then(({ refused }) => {
            if (mine.sent !== sent) return mine.sent?.kept ?? !mine.refused;   // another one was sent since, and that one's answer counts
            mine.sent = null;
            if (!refused) ctx.redraw();
            else if (!mine.typed) mine.typed = mine.refused = true;  // (not when something else was typed since)
            return !refused;
          });
        }
        mine.typed = false;
        return mine.sent?.kept ?? true;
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
function areEyesOpen(state, id, notes) {
  if (!state.eyesOpen.has(id) && notes) state.eyesOpen.set(id, notes.eyes === 'unsure');
  return !!state.eyesOpen.get(id);
}
function eyes(ctx, me, source, notes, keys) {
  const { state } = ctx, { id } = me.design, open = areEyesOpen(state, id, notes), draft = state.draft?.id === id ? state.draft.box : null, chosen = draft ?? source.eyes;
  const box = typeof chosen === 'object' ? chosen : chosen === 'none' ? null : notes?.patch ?? null;
  const choice = (value, text) => h('button', { type: 'button', class: 'btn', 'aria-pressed': String(chosen === value), 'data-focus': `made:eyes:${value}`, onclick: () => ctx.pickEyes(id, value) }, text);
  return h('div', { class: 'eyes' },
    h('button', { type: 'button', class: 'link eyes-open', 'aria-expanded': String(open), 'data-focus': 'made:eyes', onclick: () => { state.eyesOpen.set(id, !open); ctx.redraw(); } },
      icon('down'), h('span', {}, t('made.eyes'))),
    open ? h('div', { class: 'eyes-in' },
      eyesPicker({ face: faceOf(me.design), box, keys, hold: ctx.hold, pick: (at, how) => ctx.pickEyes(id, at, how) }),
      h('div', { class: 'eyes-side' },
        h('p', {}, notes?.eyes === 'unsure' ? t('made.eyesUnsure') : t('made.eyesHint')),
        h('p', { class: 'hint', id: keys }, t('made.eyesKeys')),
        h('div', { class: 'eyes-does' }, choice('auto', t('made.findEyes')), choice('none', t('made.noEyes'))))) : null);
}
