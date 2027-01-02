// What is changed in the menu, each with its way back (history.js): a companion's settings, everyone's, the menu's own, who is on the
// screen, and whether everyone is hidden. Everything goes to the runtime or to the host at once; nothing is kept here.
//
// what: a few words for it in the menu's language, as Undo says it ("Rainbow", "Size"); a companion's name comes before it by itself.
// pull: a key for something that is pulled (a slider): until it's let go of, all of it is one step.
import { buildingBlock } from '../../engine/building.js';
import { wardrobe } from '../../engine/outfits.js';
import { wornOf } from '../../engine/settings.js';
import { beginsSnow } from '../../engine/weather-options.js';
import { companionName } from '../content.js';
import { t } from '../strings.js';
import { readLook, saveLook } from '../theme.js';
import { isSame } from './history.js';

const isIn = (all, id) => Object.hasOwn(all, id);
const pick = (from, like) => Object.fromEntries(Object.keys(like).map(key => [key, from?.[key] ?? null]));
const keysOf = (who, like, partly) => Object.entries(like).flatMap(([key, value]) => partly.includes(key)
  ? Object.keys(value).map(part => `${who} ${key} ${part}`) : [`${who} ${key}`]);

export function createChanges({ runtime, around, everyone, history, say, redraw }) {
  const { all } = runtime.inspect, named = (id, what) => t('frame.of', { name: companionName(all[id].design), what });
  // (A host can answer later that it couldn't do it: a promise of false. Then it's as it was, which is said, and to be seen.)
  function changing(name, how, does) {
    const done = history.change(name, how, does);
    redraw();
    const failed = () => { say(t('made.no.failed')); redraw(); };
    if (done?.then) done.then(answer => { if (answer === false || answer?.refused) failed(); }, failed);
    else if (done === false || done?.refused) failed();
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
  // What of these settings it can't wear: a skin or a block somebody deleted, or whose file can't be read, and a hat, clothes or a pattern that isn't here.
  function missing(id, { skin, block, outfit = {}, parachute: { color: chute, pattern } = {} }) {
    const { design } = all[id], here = wornOf({ design, chosen: { skin, chute, outfit, pattern } });
    const builds = Object.hasOwn(design.blocks ?? {}, block) || buildingBlock(block) ? block : null;
    const isGone = [['skin', skin, here.skin], ['block', block, builds], ['chute', chute, here.chute], ['pattern', pattern, here.pattern], ...Object.entries(outfit).map(([slot, key]) => [slot, key, key != null && Object.hasOwn(wardrobe(design, slot), key) ? key : 'none'])];
    return isGone.filter(([, key, worn]) => key != null && key !== worn).map(([what, key]) => `${what} ${key}`);
  }

  // ---------- the screen ----------
  const isOn = id => isIn(all, id) && around.onScreen(all[id]).on;
  // Whether it is as it should be, once the host has answered, or the host's refusal.
  async function bring(id, on) {
    try {
      const answer = await around.toggleOnScreen(all[id], on);
      return answer?.refused ? answer : answer !== false && isOn(id) === on;
    } catch { return false; }                // (in the console by around.js)
  }
  const pressed = new Map();                 // id -> the last press of its switch

  const does = {
    // Something of a companion's: set('bit', { skin: 'gold' }, 'Gold'). canBe(value): whether it can still be put back to that, if
    // there is more to ask than whether the companion and its skin are there.
    set(id, partial, what, { pull = null, canBe = () => true } = {}) {
      if (!isIn(all, id)) return;            // (it went while somebody pressed)
      // (A skin can have been deleted since, and isn't put on again then. Something that was chosen but not there at the press either is chosen again.)
      const wasMissing = missing(id, read(id, partial));
      changing(named(id, what), { keys: keysOf(id, partial, PARTLY), read: () => read(id, partial), write: value => write(id, value),
        canBe: value => missing(id, value).every(key => wasMissing.includes(key)) && canBe(value), pull: pull && `${id} ${pull}` }, () => write(id, partial));
    },
    // Something of all of them: setAll({ size: 4 }, 'Size'). Of the weather only what is named changes.
    setAll(partial, what, { pull = null } = {}) {
      // Switching snow on starts a shower, and so does snow without a break. Its time belongs to that press, a later Stop doesn't.
      const weather = partial.weather && beginsSnow(runtime.getOptions().weather, partial.weather) ? { ...partial.weather, started: true } : partial.weather;
      // (No level chosen is something of its own: Undo leads back to that.)
      const now = () => { const all = runtime.getOptions(); return Object.fromEntries(Object.keys(partial).map(key => [key, key === 'weather' ? pick(runtime.inspect.weatherChoice(), weather) : key === 'activity' && !all.activityChosen ? null : all[key] ?? null])); };
      // (Put back or done again it begins no snowfall by itself: where the choice set no time, the one there is by then stays, with the stop and what was asked for on top.)
      const write = value => runtime.setOptions(value.weather ? { ...value, weather: { started: runtime.getOptions().weather.started, ...value.weather } } : value);
      changing(what, { keys: keysOf('all', weather ? { ...partial, weather } : partial, ['weather']), read: now, write, pull }, () => runtime.setOptions(partial));
    },
    // How the menu looks (LOOK in theme.js): setLook('density', 'compact', 'Compact list').
    setLook(key, value, what) {
      changing(what, { keys: [`look ${key}`], read: () => readLook(runtime)[key], write: to => saveLook(runtime, key, to) }, () => saveLook(runtime, key, value));
    },
    // Anything else that can be read and written (history.js): change(what, { read, write, canBe, pull }, does).
    change: changing,
    // Something with its own way back, or a promise of it while the host answers.
    did(change) { history.add(change); redraw(); },
    // Something that is only worked out once all before it is over (history.js).
    inTurn: history.inTurn,

    async put(id, on) {
      if (!isIn(all, id) || isOn(id) === on) return;
      const name = named(id, t(on ? 'onScreen' : 'notOnScreen')), press = {};
      pressed.set(id, press);
      const done = await history.change(name, { keys: [`member ${id}`], read: () => isIn(all, id) ? isOn(id) : undefined, write: to => bring(id, to) }, () => bring(id, on));
      // (A switch that goes back by itself says why. Not when somebody has pressed it again since, or the companion is gone.)
      if ((done === false || done?.refused) && pressed.get(id) === press && isIn(all, id) && isOn(id) !== on) say(done?.refused?.text ?? t('made.no.failed'));
      redraw();
    },
    // Everyone goes for a while, or comes back.
    hide: () => turn('hidden', t(everyone.hidden() ? 'frame.show' : 'frame.hide'), () => everyone.hidden(), on => everyone.hide(on), !everyone.hidden()),
    // A switch or a choice in one of the host's rows (README.md: What a host has). now(): that row as it is at this moment, or nothing when
    // it's gone. to: on or off, or what is chosen.
    setRow(now, to) {
      const { key, label, temporary, saved, also = [] } = now(), is = row => (row?.options ? row.now : row?.on);
      return turn(`row ${key}`, label, () => is(now()), next => now().set(next), to, temporary,
        saved && { also: also.map(other => `row ${other}`), read: () => now()?.saved(), write: was => now().restore(was) });
    },

    undo: () => step('undo', 'frame.undone', 'frame.nothingToUndo'),
    redo: () => step('redo', 'frame.redone', 'frame.nothingToRedo'),
    // For an Undo that stands beside one setting of a companion (its colors: 'paint') and takes back only that. It's the same step as the one Undo
    // has, so whichever is pressed, it goes back once. What went back is seen there; only what didn't is said.
    canUndoOf: (id, setting) => history.canUndo(`${id} ${setting}`),
    async undoOf(id, setting) {
      if (await history.undo(`${id} ${setting}`) === false) say(t('made.no.failed'));
      redraw();
    },
  };
  // Something at the host that is on or off, or one of a few. all: { also, read, write } when it stands for more than that, which goes back as a whole.
  async function turn(key, name, now, set, next, temporary = false, all = null) {
    const by = (sets, reads) => async next => {
      try {
        const answer = await sets(next);
        return answer !== false && !answer?.refused && isSame(reads(), next);
      } catch (error) { console.error(error); return false; }
    };
    const to = by(set, now), { also = [], read = now, write = set } = all ?? {};
    if (!await history.change(name, { keys: [key, ...also], temporary, read, write: by(write, read) }, () => to(next))) say(t('made.no.failed'));
    redraw();
  }
  async function step(how, done, nothing) {
    const what = await history[how]();
    say(what?.notice ?? (what === false ? t('made.no.failed') : what === null ? t(nothing) : t(done, { what })));
    redraw();
  }
  return does;
}
