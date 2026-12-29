// What a person has chosen for a companion of all that somebody made for it: which skin and which hat it wears, which animation it has for
// walking or sleeping, and which of those for now and then and of its dances are switched on. Chosen, saved, and taken back when that couldn't be
// saved. No page in here; kept-things.js and own-animations.js ask for it.
//
//   const choices = choicesOf(runtime);                       // one for a runtime, for everything together
//   const number = choices.press('bit');                      // right when it's clicked: a choice counts from then on
//   await choices.choose('bit', number, [['walk', id]])       // → { walk: 'saved' }
//   choices.saving()                                          // ['bit'] while it isn't known yet whether that is saved
//
// A choice is a list of [slot, value] with one number. The slots:
//   skin                          the key of a skin
//   hat                           the key of a hat
//   chute                         the color of its parachute, which can be a skin's key. It has no number (below)
//   a picked moment              the id of an animation, or null: what it does by itself
//   does:bit.my-…                 whether one of its switched animations is on (switchOf)
//   does:pointer                  the pointer switch, or null to leave it to the defaults
//
// All of it is one text among the companion's settings, and "saved" is said of that text (runtime.isSaved). So there is one line for
// each companion, whatever is chosen: with one for skins and another for animations, a walk that was refused would take back a
// skin that had been saved in between. What becomes of a choice is said for each slot by itself, though:
//   saved     it's what counts, and is kept
//   later     somebody has chosen something else for this slot since this was pressed (here, in another window, or in any list): that stays
//   refused   it couldn't be saved. The slot is as it was before
// A slot can also only be left, [slot, null, true]: what is there goes to another one ("Use it" for another moment). That is no choice for this
// slot, so it keeps the number of what was there: one that was pressed for it before, and comes only after this, still counts.
//
// `plays` and `does` are replaced as a whole in the settings. So they are read when it's a choice's turn, and only its own slots are others then.
//
// The chute has no number, since it's only ever chosen here when a skin takes another one's place: a color that is there by then was
// chosen since, and stays.
//
// Known limits: of two windows that choose for the same companion at the same moment the one whose request arrives last wins, also in
// another slot, as with a skin and a hat (their settings are one text). One that chooses there what is so already isn't heard of by the others:
// when that couldn't be saved in one of them, it goes back there, and with it what the other one had saved. And an app that never answers
// holds up every later choice of that companion.
import { PICKED } from '../engine/play-moments.js';
import { playName } from '../engine/play-pictures.js';

const SKIN = 'skin', HAT = 'hat', CHUTE = 'chute', SWITCH = 'does:', POINTER = 'does:pointer';
export const switchOf = (companion, id) => SWITCH + playName({ id: companion }, { id });
const nameIn = slot => slot.slice(SWITCH.length);

// One thing after the other for each key: a function (key, job) that resolves as that job does.
export function inLines() {
  const lines = new Map();
  return (key, job) => {
    const turn = (lines.get(key) ?? Promise.resolve()).then(job), quiet = turn.catch(() => {});
    lines.set(key, quiet);
    quiet.then(() => { if (lines.get(key) === quiet) lines.delete(key); });
    return turn;
  };
}

// What a slot has in these settings, and those settings with others in some slots, as setCompanion takes them.
function valueIn({ skin, outfit, parachute, plays, does }, slot) {
  if (slot === SKIN) return skin;
  if (slot === HAT) return outfit.head;
  if (slot === CHUTE) return parachute.color;
  if (slot === POINTER) return does.pointer ?? null;
  return slot.startsWith(SWITCH) ? does[nameIn(slot)] !== false : plays[slot] ?? null;
}
function withSlots({ outfit, plays, does }, entries) {
  const next = {};
  for (const [slot, value] of entries) {
    if (slot === SKIN) next.skin = value;
    else if (slot === HAT) next.outfit = { ...outfit, head: value };
    else if (slot === CHUTE) next.parachute = { color: value };
    else if (slot.startsWith(SWITCH)) {
      const { [nameIn(slot)]: was, ...others } = next.does ?? does;
      next.does = (slot === POINTER ? value === null : value) ? others : { ...others, [nameIn(slot)]: slot === POINTER ? value : false };
    } else {
      const { [slot]: was, ...others } = next.plays ?? plays;
      next.plays = value === null ? others : { ...others, [slot]: value };
    }
  }
  return next;
}

const ON = { now: true, sure: true, done: 0 };                 // a switch nobody has touched

const known = new WeakMap();                                   // runtime -> its choices: asked again, the same ones

export function choicesOf(runtime) {
  if (!known.has(runtime)) known.set(runtime, createChoices(runtime));
  return known.get(runtime);
}

function createChoices(runtime) {
  const { all } = runtime.inspect, inLine = inLines();
  // companion -> { pressed, slots }: how many choices were pressed, and for each slot { now, sure, done }. now: what is chosen, as this
  // page left or found it. sure: the last one that is saved. done: the number of the choice that counts now. (Whatever others choose
  // has a number too, from when it's heard of.) slots null: its settings weren't looked at yet.
  const states = new Map(), saving = new Set();
  function stateOf(id) {
    if (!states.has(id)) states.set(id, { pressed: 0, slots: null });
    return states.get(id);
  }
  const settingsOf = id => runtime.getCompanion(id), valueOf = (id, slot) => valueIn(settingsOf(id), slot);
  // The slots of a companion as they are now. What is another one than this page left was chosen by somebody else: all of that is one choice.
  function look(id) {
    const state = stateOf(id), settings = settingsOf(id), isFirst = !state.slots, slots = state.slots ??= new Map();
    const off = Object.keys(settings.does).filter(name => name.startsWith(`${id}.my-`)).map(name => SWITCH + name), others = [];
    for (const slot of new Set([SKIN, HAT, POINTER, ...PICKED, ...slots.keys(), ...off])) {
      const value = valueIn(settings, slot);
      if (!slots.has(slot)) slots.set(slot, isFirst ? { now: value, sure: value, done: 0 } : { ...ON });
      if (slots.get(slot).now !== value) others.push([slot, value]);
    }
    if (others.length) state.pressed++;
    for (const [slot, value] of others) Object.assign(slots.get(slot), { now: value, sure: value, done: state.pressed });
    return state;
  }
  function slotOf(id, slot) {
    const { slots } = look(id);
    if (!slots.has(slot)) slots.set(slot, { ...ON });
    return slots.get(slot);
  }

  // (A drawing that was never used is nowhere on screen, and one whose design isn't loaded can't be asked: they have nothing to look at yet.)
  const press = id => ++(all[id] ? look(id) : stateOf(id)).pressed;
  const isSaved = async id => { try { return await runtime.isSaved(id); } catch (error) { console.error(error); return false; } };

  // what: the list, or a function that says it when it's its turn. number: from press; null: it only takes the place of what is chosen, and
  // has the number of that. Resolves to what became of each slot (above), or to null when there is nothing to choose.
  // An animation that is picked already, or a switch that is so already, is only counted: there is nothing to save. (A skin is put on again.)
  const choose = (id, number, what) => inLine(id, async () => {
    if (!all[id] && runtime.getCompanions().includes(id)) await runtime.ready([id], { moves: false });
    if (!all[id]) return null;
    const asked = [...(typeof what === 'function' ? what() : what)], became = {}, mine = [];
    if (!asked.length) return null;
    if (asked.some(([slot, value]) => slot === 'pointer' && value) && !asked.some(([slot]) => slot === POINTER)) {
      const pick = slotOf(id, 'pointer');
      if ((number ?? pick.done) >= pick.done) asked.push([POINTER, true]);
    }
    for (const [slot, value, isLeft] of asked) {
      const its = slot === CHUTE ? null : slotOf(id, slot);
      if (!its) mine.push({ slot, value, was: valueOf(id, slot) });
      else if ((number ?? its.done) < its.done) became[slot] = 'later';
      else mine.push({ slot, value, its, counts: isLeft ? its.done : number ?? its.done, was: its.done, isSo: slot !== SKIN && its.now === value });
    }
    for (const { its, value, counts } of mine) if (its) Object.assign(its, { now: value, done: counts });
    const next = mine.filter(({ isSo }) => !isSo).map(({ slot, value }) => [slot, value]);
    if (next.length) runtime.setCompanion(id, withSlots(settingsOf(id), next));
    if (next.length) saving.add(id);
    const saved = !next.length || await isSaved(id), back = [];
    saving.delete(id);
    look(id);
    for (const { slot, value, its, counts, was } of mine) {
      if (its && its.done !== counts) { became[slot] = 'later'; continue; }
      became[slot] = saved ? 'saved' : 'refused';
      if (saved) { if (its) its.sure = value; continue; }
      if (its) { Object.assign(its, { now: its.sure, done: was }); back.push([slot, its.sure]); }   // (one that was pressed before this and comes only now still counts)
      else if (valueOf(id, slot) === value) back.push([slot, was]);
    }
    if (back.length) runtime.setCompanion(id, withSlots(settingsOf(id), back));
    return became;
  });

  const end = runtime.on('change', ({ type, id }) => { if (type === 'companion' && states.get(id)?.slots) look(id); });
  runtime.on('destroy', () => end?.());
  // The number of the choice that counts in this slot now (null: this slot has none).
  return { press, choose, saving: () => [...saving], valueOf, numberOf: (id, slot) => (slot === CHUTE ? null : slotOf(id, slot).done) };
}
