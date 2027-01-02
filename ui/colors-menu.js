// The menu keeps one unsaved color. Only the big picture gets it. The shared list changes on Done.
import { ownLook } from '../engine/look-over.js';
import { EVERYONE, newMadeId } from '../engine/made-name.js';
import { colorChoice, colorId, skinsFor, tryingColor } from '../engine/skins.js';
import { companionName, skinName } from './content.js';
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
  const away = createTakenAway({ ...shared, button: 'colors', tellRefusal: true, key: one => one.id, isKept: one => !!find(one),
    wayTo: one => [`skin:${colorChoice(one.id)}`, `colors:delete:${one.id}`, `yours:${one.id}`], afterIt: () => ['colors:make'] });
  const { save } = createOwnName({ ...shared, once: away.once });

  let visit = null;
  function left() {
    if (!visit) return;
    document.removeEventListener('keydown', escape, true);
    document.removeEventListener('pointerdown', start, true);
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
    if (!visit.saving) finish('colors:make');
  }
  // Wait for the click so the page doesn't move under the pointer. A selection in the code
  // can end outside, with its click sent to a parent of the chooser.
  function start(event) {
    visit.beganInside = event.composedPath().includes(visit.element);
  }
  function outside(event) {
    const inside = visit.beganInside && event.detail !== 0;
    visit.beganInside = false;
    if (!visit.saving && !inside && !event.composedPath().includes(visit.element)) finish();
  }
  function make(me, does) {
    if (visit?.saving) return;
    left();
    const hex = ownLook(me).main.slice(0, 7);
    visit = { does, whom: me.design.id, element: document.createElement('div'), color: { id: newMadeId(), name: hex, colors: [hex] } };
    visit.element.className = 'own-color';
    does.tryColor();
    redraw();
  }
  // Done takes the same place in Undo as a dot. Only the choice goes back, never the file.
  function wear(whom, hex) {
    const { all } = runtime.inspect, { design } = all[whom];
    const chosen = () => runtime.getCompanion(whom).skin, putOn = skin => runtime.setCompanion(whom, { skin });
    const fits = skin => skinsFor(all[whom].design).includes(skin);
    const was = chosen(), wasMissing = !fits(was);
    const saving = visits.during(colors.use(whom, hex));
    ctx.did?.(saving.then(({ refused, worn, skin }) => !refused && worn && was !== skin && {
      name: t('frame.of', { name: companionName(design), what: skinName(design, skin) }),
      back: () => putOn(was), again: () => putOn(skin), keys: [`${whom} skin`],
      matches: isBack => all[whom] ? chosen() === (isBack ? was : skin) : undefined,
      untouched: isBack => isBack ? fits(skin) : wasMissing || fits(was),
    }, () => null));
    return saving;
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
      cancel() { if (visit === here && !here.saving) finish('colors:make'); },
      async done() {
        if (visit !== here || here.saving) return;
        here.saving = true;
        try {
          const answer = await wear(whom, here.color.colors[0]);
          if (answer.restored) ctx.deletedChanged?.();
          if (answer.refused) { visits.tell(answer.refused.text); return; }
          if (visit === here) finish(answer.worn ? `skin:${answer.skin}` : 'colors:make');
        } catch (error) {
          console.error(error);
          visits.tell(t('made.no.failed'));
        } finally { here.saving = false; }
      },
    });
    document.addEventListener('keydown', escape, true);
    document.addEventListener('pointerdown', start, true);
    document.addEventListener('click', outside, true);
  }

  function worn(wearers, id, except) {
    const n = (wearers.get(id) ?? []).filter(who => who !== except).length;
    return n ? t(except ? 'made.color.others' : 'made.color.usedBy', { n }) : null;
  }
  function about(me) {
    const whom = me.design.id, id = colorId(runtime.getCompanion(whom).skin), one = id && find({ id }), lines = [];
    if (one) lines.push({ key: id, name: one.name, says: [worn(colors.wearers(), id, whom)].filter(Boolean), buttons: [
      { focus: `colors:save:${id}`, text: t('made.saveFile'), does: () => save(one, undo.say) },
      { focus: `colors:delete:${id}`, text: t('editor.own.delete'), label: t('editor.own.deleteOne', one), kind: 'quiet', does: by => away.remove(one, by) },
    ] });
    for (const { one, undo: back } of away.away(EVERYONE)) lines.push({ key: 'gone ' + one.id, name: one.name, text: one.text,
      buttons: back ? [{ ...back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] });
    return { lines: lines.length || colors.list().colors.length ? lines : null, room: !lines.length };
  }
  // On its tile in Make your own: the dot it is in Looks. (A color never changes, so an id has one element.)
  const dots = new Map();
  function dotOf({ id }, hex) {
    if (!hex) return null;                                     // (what a newer version made of it, only that knows)
    if (!dots.has(id)) {
      const dot = document.createElement('span'), color = document.createElement('i');
      dot.className = 'dot';
      color.style.background = hex;
      dot.append(color);
      dots.set(id, dot);
    }
    return dots.get(id);
  }
  function theirs() {
    const wearers = colors.wearers();
    const rows = colors.list().colors.map(({ id, colors: [hex] }) => {
      const one = find({ id });
      return { ...one, kind: 'color', noPage: true, focus: `yours:${id}`, says: worn(wearers, id), canSave: true, picture: () => dotOf(one, hex),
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
    canShow: () => true, pictureOf: row => dotOf(row, row.value),
    isBack(row, back) { return away.returned(row, find(back) ?? row, back); },
    destroy() { left(); off(); },
  };
}
