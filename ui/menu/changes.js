// What is changed in the menu, each with its way back (history.js): a companion's settings, everyone's, the menu's own, who is on the
// screen, and whether everyone is hidden. Everything goes to the runtime or to the host at once; nothing is kept here.
//
// what: a few words for it in the menu's language, as Undo says it ("Rainbow", "Size"); a companion's name comes before it by itself.
// pull: a key for something that is pulled (a slider): until it's let go of, all of it is one step.
import { isOwnSkin } from '../../engine/settings.js';
import { skinsFor } from '../../engine/skins.js';
import { companionName } from '../content.js';
import { t } from '../strings.js';
import { readLook, saveLook } from '../theme.js';

const isIn = (all, id) => Object.hasOwn(all, id);
const pick = (from, like) => Object.fromEntries(Object.keys(like).map(key => [key, from?.[key] ?? null]));

export function createChanges({ runtime, around, everyone, history, say, redraw }) {
  const { all } = runtime.inspect, named = (id, what) => t('frame.of', { name: companionName(all[id].design), what });
  // (A host can answer later that it couldn't do it: a promise of false. Then it's as it was, which is said, and to be seen.)
  function changing(name, how, does) {
    const done = history.change(name, how, does);
    redraw();
    done?.then?.(isDone => { if (isDone === false) { say(t('made.no.failed')); redraw(); } });
  }

  // ---------- one companion ----------
  // Of these settings only what is named is changed, and only that is put back: `does: { jetpack: false }` is one switch. null takes one
  // out, so that it's again as it would be by itself.
  const PARTLY = ['outfit', 'parachute', 'does', 'plays'], WHOLE = ['does', 'plays'];     // (of the last two the runtime takes all or nothing)
  function read(id, like) {
    const now = runtime.getCompanion(id);
    return Object.fromEntries(Object.entries(like).map(([key, value]) => [key, PARTLY.includes(key) ? pick(now[key], value) : now[key] ?? null]));
  }
  function write(id, value) {
    const now = runtime.getCompanion(id), next = { ...value };
    // Keep null until the writer knows which switches and picks were reset.
    for (const key of WHOLE) if (value[key]) next[key] = { ...now[key], ...value[key] };
    runtime.setCompanion(id, next);
  }
  // (A skin of somebody's own can have been deleted since.)
  const isHere = (id, { skin, parachute }) => [skin, parachute?.color].every(key => !isOwnSkin(key) || skinsFor(all[id].design).includes(key));

  // ---------- the screen ----------
  const isOn = id => isIn(all, id) && around.onScreen(all[id]).on;
  // Whether it is as it should be, once the host has answered. (What went wrong is said where it belongs: around.js, made.js.)
  async function bring(id, on) {
    try { await around.toggleOnScreen(all[id], on); } catch { /* it's in the console, and looked at below */ }
    return isOn(id) === on;
  }

  const does = {
    // Something of a companion's: set('bit', { skin: 'gold' }, 'Gold'). canBe(value): whether it can still be put back to that, if
    // there is more to ask than whether the companion and its skin are there.
    set(id, partial, what, { pull = null, canBe = () => true } = {}) {
      if (!isIn(all, id)) return;            // (it went while somebody pressed)
      changing(named(id, what), { read: () => read(id, partial), write: value => write(id, value), canBe: value => isHere(id, value) && canBe(value), pull: pull && `${id} ${pull}` }, () => write(id, partial));
    },
    // Something of all of them: setAll({ size: 4 }, 'Size'). Of the weather only what is named changes.
    setAll(partial, what, { pull = null } = {}) {
      const now = () => { const all = runtime.getOptions(); return Object.fromEntries(Object.entries(partial).map(([key, value]) => [key, key === 'weather' ? pick(all.weather, value) : all[key] ?? null])); };
      changing(what, { read: now, write: value => runtime.setOptions(value), pull }, () => runtime.setOptions(partial));
    },
    // How the menu looks (LOOK in theme.js): setLook('density', 'compact', 'Compact list').
    setLook(key, value, what) {
      changing(what, { read: () => readLook(runtime)[key], write: to => saveLook(runtime, key, to) }, () => saveLook(runtime, key, value));
    },
    // Anything else that can be read and written (history.js): change(what, { read, write, canBe, pull }, does).
    change: changing,
    // Something that is done by now and has its own way back: { name, back, again, untouched }. For what a host has to answer first.
    did(change) { history.add(change); redraw(); },

    async put(id, on) {
      if (!isIn(all, id) || isOn(id) === on) return;
      const name = named(id, t(on ? 'onScreen' : 'notOnScreen'));
      if (await bring(id, on)) does.did({ name, back: () => bring(id, !on), again: () => bring(id, on), untouched: isBack => isIn(all, id) && isOn(id) === (isBack ? !on : on) });
    },
    // Everyone goes for a while, or comes back.
    hide: () => turn(t(everyone.hidden() ? 'frame.show' : 'frame.hide'), () => everyone.hidden(), on => everyone.hide(on), !everyone.hidden()),
    // A switch in one of the host's rows (README.md: What a host has). now(): that row as it is at this moment, or nothing when it's gone.
    setRow(now, on) {
      const { label, temporary } = now();
      return turn(label, () => now()?.on, to => now().set(to), on, temporary);
    },

    undo: () => step('undo', 'frame.undone', 'frame.nothingToUndo'),
    redo: () => step('redo', 'frame.redone', 'frame.nothingToRedo'),
  };
  // Something at the host that is on or off. It can take its time, so there is an Undo once it's really so.
  async function turn(name, now, set, on, temporary = false) {
    const was = now(), to = async next => { await set(next); return now() === next; };
    let isDone = false;
    try { isDone = await to(on); } catch (error) { console.error(error); }
    if (isDone) does.did({ name, temporary, back: () => to(was), again: () => to(on), untouched: isBack => now() === (isBack ? was : on) });
    else say(t('made.no.failed'));
    redraw();
  }
  async function step(how, done, nothing) {
    const what = await history[how]();
    say(what === false ? t('made.no.failed') : what === null ? t(nothing) : t(done, { what }));
    redraw();
  }
  return does;
}
