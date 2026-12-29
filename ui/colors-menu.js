// The menu keeps one unsaved color. Only the big picture gets it. The shared list changes on Done.
import { ownLook } from '../engine/look-over.js';
import { EVERYONE, newMadeId } from '../engine/made-name.js';
import { colorChoice, colorId, tryingColor } from '../engine/skins.js';
import { createOwnName } from './own-name.js';
import { t } from './strings.js';
import { createTakenAway } from './taken-away.js';

export function createColorsMenu(ctx) {
  const { colors, visits, undo, redraw, runtime } = ctx;
  const find = ({ id }) => {
    const color = colors.get(id);
    return color && { id, for: EVERYONE, name: color.name };
  };
  const shared = { ...ctx, things: colors, find, during: visits.during, hasPage: () => true, forget() {},
    fail: (one, text, why) => visits.tell(why ?? text) };
  const away = createTakenAway({ ...shared, button: 'colors', key: one => one.id, isKept: one => !!find(one),
    wayTo: one => [`skin:${colorChoice(one.id)}`, `colors:delete:${one.id}`], afterIt: () => ['colors:make'] });
  const { save } = createOwnName({ ...shared, once: away.once });

  let visit = null;
  function left() {
    if (!visit) return;
    document.removeEventListener('keydown', escape, true);
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('click', outside, true);
    visit.chooser?.close();
    visit = null;
  }
  function finish(focus) {
    const { does } = visit;
    left();
    does.tryColor();
    if (focus) does.goTo(focus);
    redraw();
  }
  function escape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    finish('colors:make');
  }
  function outside(event) {
    if (!event.composedPath().includes(visit.element)) finish();
  }
  function make(me, does) {
    left();
    const hex = ownLook(me).main.slice(0, 7);
    visit = { does, whom: me.design.id, element: document.createElement('div'), color: { id: newMadeId(), name: hex, colors: [hex] } };
    visit.element.className = 'own-color';
    does.tryColor();
    redraw();
  }
  // The field needs to be in the page already when the chooser takes focus.
  function mount() {
    if (!visit) return;
    if (!ctx.sees() || !visit.element.isConnected) { left(); return; }
    if (visit.chooser) return;
    const here = visit, { does, element, whom } = here;
    here.chooser = ctx.open(element, here.color.colors[0], {
      input(hex) {
        if (visit !== here || here.saving) return;
        const value = hex.toUpperCase();
        here.color = { ...here.color, name: value, colors: [value] };
        does.tryColor();
      },
      cancel: () => finish('colors:make'),
      async done() {
        if (visit !== here || here.saving) return;
        here.saving = true;
        const answer = await visits.during(colors.use(whom, here.color.colors[0]));
        here.saving = false;
        if (answer.refused) { visits.tell(answer.refused.text); return; }
        if (visit === here) finish(answer.worn ? `skin:${answer.skin}` : 'colors:make');
      },
    });
    document.addEventListener('keydown', escape, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('click', outside, true);
  }

  function worn(wearers, id, except) {
    const n = (wearers.get(id) ?? []).filter(who => who !== except).length;
    return n ? t(except ? 'made.hat.others' : 'made.hat.wornBy', { n }) : null;
  }
  function about(me) {
    const whom = me.design.id, id = colorId(runtime.getCompanion(whom).skin), one = id && find({ id }), lines = [];
    if (one) lines.push({ key: id, name: one.name, says: [worn(colors.wearers(), id, whom)].filter(Boolean), buttons: [
      { focus: `colors:save:${id}`, text: t('made.saveFile'), does: () => save(one, undo.say) },
      { focus: `colors:delete:${id}`, text: t('editor.own.delete'), label: t('editor.own.deleteOne', one), kind: 'quiet', does: by => away.remove(one, by) },
    ] });
    for (const { one, undo: back } of away.away(EVERYONE)) lines.push({ key: 'gone ' + one.id, name: one.name, text: one.text,
      buttons: back ? [{ ...back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] });
    return { lines, room: !lines.length };
  }
  function theirs() {
    const wearers = colors.wearers();
    const rows = colors.list().colors.map(({ id }) => {
      const one = find({ id });
      return { ...one, kind: 'color', noPage: true, focus: `yours:${id}`, says: worn(wearers, id), canSave: true,
        does: { save: say => save(one, say), remove: by => away.remove(one, by) } };
    });
    for (const { one, undo } of away.away(EVERYONE)) rows.push({ ...one, kind: 'color', gone: { text: one.text, undo } });
    return rows.length ? [{ for: EVERYONE, rows, lines: [] }] : [];
  }
  const off = colors.on(whose => { if (whose === EVERYONE) redraw(); });
  return {
    make, about, theirs, mount, left,
    get element() { return visit?.element; },
    trying: id => visit?.whom === id ? visit.color : null,
    // A frame gets the files themselves before the choices. Without one only the still picture tries this look.
    prepare(cast) {
      const ids = new Set(), trial = visit?.color;
      for (const one of cast) {
        if (one.id === visit?.whom) {
          one.settings = { ...one.settings, skin: colorChoice(trial.id) };
          one.trial = (design, paint) => tryingColor(design, trial, paint);
        }
        for (const choice of [one.settings.skin, one.settings.parachute?.color]) {
          const id = colorId(choice);
          if (id) ids.add(id);
        }
      }
      return [...ids].map(id => trial?.id === id ? trial : colors.get(id)).filter(Boolean);
    },
    canShow: () => true, pictureOf: () => null,
    isBack(row, back) { return away.returned(row, find(back) ?? row, back); },
    destroy() { left(); off(); },
  };
}
