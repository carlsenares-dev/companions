// Whether something may happen for a companion in a mode, as far as anybody's switches decide that: one place for it, for whoever picks
// what comes next and for the menu that says why it doesn't. Whether there is room for it now, whether its time has come and who is
// free are questions for when it begins (records.js, mode-rules.js): none of them is asked here.
//
//   mayDo(me, what, where)     true or false. null: that can't be told yet (its abilities are loading, or an animation that somebody drew
//                              doesn't go with the skin it wears). undefined: this companion can't do that at all
//   against(me, what, where)   all that stands against it, in the order of the rules, [] when it may (each reason: runtime/README.md). null and
//                              undefined: as above
//     what      a name (mode-names.js), or an action as the engine has it, an id or { id, kind, snow }. What has no switch above it is free
//     where     { mode, screen, event, withFriend, snowing }: the mode the companion goes by, one of the four or 'still', and the screen's. event:
//               for that one alone (an attack for 'fights' or for 'bugs'), undefined where it isn't for that. withFriend: with somebody.
//               snowing: somebody asked for snow just now. Until that is over Snow counts as on in the screen's mode, whatever its switch says
//   tickOf(me, name, mode)     its tick before anything above it, { on, by }, by: 'hand' (this companion's own), 'all' (everybody's), 'size' (its
//                              size's switch) or 'given' (as it starts)
//   isOn(mode, what)           whether an event or a size is on in a mode
//   keeps(me, mode, name)      which events it is the last attack for
//   change(saved, how)         what a person changed, all of it at once (see there). modesNow(all): what is in force, in the same form
//
// The rules, in this order. The first that says no is the answer, whatever comes after it:
//   1. Still: nothing at all
//   2. what belongs to an event goes by the event. Parties, fights, evil and snow are for the whole screen, so the screen's mode has to have
//      them on, too. And the companion's own row for it has to be ticked ("Fights others" for its attacks, "Plays in snow" for a snow game)
//   3. its own tick, if somebody set one: this companion's, else everybody's
//   4. its size, for what comes by itself: a tick that somebody set stands over it. What only comes with an event passes this by, attacks, dances
//      and snow games. A last resort needs its size as well, ticked or not
//   5. what starts off for this companion stays off until it is ticked (a general way to travel for one that has ways of its own, a drawn
//      one that is switched off in its file)
//   6. a last resort also heeds "Less flashing", as a drawn one from a file that somebody opened does
//
// What is different from that, all of it here:
//   - What others do because of an event goes with it and has no name: EVENT_OF.
//   - Each attack is for fights, for bugs or for both. Where none of those it can use is ticked, one stays, for each of the two by itself: a duel
//     without any couldn't be fought. That holds for attacks alone, never for a dance. One that somebody drew as its blow comes for every bug, and
//     the others don't.
//   - Throwing and catching a ball is one thing, and a screen whose mode hasn't got it has no game for one with a mode of its own.
//
// Two forms of what somebody chose. What a person changed for each mode (saved-modes.js) counts where it is in force and the switches from
// before have been taken over. Until then those do: the same in every mode, over what the mode comes with (`before`).
import { STILL } from './activity.js';
import { ACTIONS, EVENTS, attackMoves, can, canByDefault, forEveryone, hasSwitch, ownIdle } from './catalog.js';
import { lessFlashing } from './less-flashing.js';
import { KINDS, MODE_EVENTS, MODE_SIZES, aboutName, nameNow, nameOf, namesFor, sizeOfName } from './mode-names.js';
import { louder, pointerAllowed, row, sizeOf, switchOf } from './mode-rules.js';
import { modeOf, order, screenMode } from './modes.js';
import { goesWith, isLeftOut, playName } from './play-pictures.js';
import { playsFor } from './plays-here.js';
import { doing } from './records.js';
import { MODES_IN_FORCE } from './saved-modes.js';
import { asChosen } from './settings.js';

const GAME = 'does:basketball';
// The screen's mode says whether these come, and each one's own whether it takes part.
const SHARED = new Set(['parties', 'fights', 'evil', 'snow']);
// Off for everybody without modes, and on with one, unless the design says something.
const ON_WITH_MODES = new Set(ACTIONS.filter(action => action.on === false).map(({ id }) => `does:${id}`));

// A companion's own rows for an event: one of them has to be ticked for what else belongs to it.
export const ROWS_OF = { parties: ['party.join', 'party.host'], fights: ['fight.duel'], bugs: ['pests'], evil: ['fight.evil'], naps: ['nap'], pointer: ['pointer'], snow: ['weather'] };
const isRow = (event, name) => ROWS_OF[event].some(id => name === `does:${id}`);

// What goes with an event and has no name of its own: [the event, the rows of whoever does it]. Without rows anybody does it, also one who
// takes no part otherwise.
const EVENT_OF = {
  help: ['fights', ['fight.duel']], watch: ['fights', []], cheer: ['fights', []],
  hunt: ['evil', ['fight.evil']], flee: ['evil', []], keepAway: ['evil', []],
  bug: ['bugs', ['pests']], glitch: ['bugs', ['pests']],
  shareBed: ['naps', ['bed']], giveBed: ['naps', ['bed']], dream: ['naps', []],
};

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value), isTick = value => typeof value === 'boolean';
const own = (all, key) => (isObject(all) && Object.hasOwn(all, key) ? all[key] : undefined);
const parted = name => { const at = name.indexOf(':'); return [name.slice(0, at), name.slice(at + 1)]; };

// ---------- what somebody chose ----------
let saved = {}, counts = false, snows = () => null, changes = 0;

// saved: what a person changed, as modesIn in saved-modes.js gives it, with `taken: true` where the switches from before have been taken over:
//   { <mode>: { on: { <event or size>: true or false }, its }, of: { <companion>: { <mode>: { <name>: true or false } } }, all: { <mode>: { … } }, taken }
// All that was there before is gone. Names, modes and fields that nobody here knows stay in it. A field that is broken counts as not there.
// snowsIn(mode): whether it snows there by what is chosen now, or null where there is no weather. Only what was chosen before asks that.
// inForce: for a test.
export function change(next, { inForce = MODES_IN_FORCE, snowsIn = snows } = {}) {
  saved = isObject(next) ? structuredClone(next) : {};
  snows = snowsIn;
  counts = inForce && own(saved, 'taken') === true;
  changes++;
  if (counts) screenMode.verdict = verdict; else delete screenMode.verdict;
}

export const isOn = (mode, what) => (counts ? changed : before).isOn(mode, what);

const changed = {
  isOn(mode, what) {
    const set = own(own(own(saved, mode), 'on'), what);
    return isTick(set) ? set : row(mode)?.on[what] ?? false;      // (a mode of a person's own has no row yet)
  },
  tick({ design }, name, mode) {
    const one = tickIn(own(own(own(saved, 'of'), design.id), mode), name), all = tickIn(own(own(saved, 'all'), mode), name);
    return isTick(one) ? { on: one, by: 'hand' } : isTick(all) ? { on: all, by: 'all' } : null;
  },
};
// (Saved under a name it had once, it counts as long as there is nothing under the one it has now.)
function tickIn(ticks, name) {
  const now = own(ticks, name);
  return isTick(now) ? now : Object.entries(isObject(ticks) ? ticks : {}).find(([was, on]) => isTick(on) && nameNow(was) === name)?.[1];
}

// The switches from before the modes had their own, as the engine goes by them now (can in catalog.js, outside in mode-rules.js): one for all
// modes, and what is off in a mode none of them switches on. Snow and the pointer have a choice of their own in Ambient.
const before = {
  isOn(mode, what) {
    if (Object.hasOwn(EVENTS, what) && forEveryone(EVENTS[what][0]) === false) return false;
    return what === 'snow' ? !!snows(mode) : what === 'pointer' ? pointerAllowed(mode, 'small') : row(mode).on[what];
  },
  tick(me, name) {
    const id = idBefore(me.design, name);
    if (!id || !hasSwitch(id)) return null;
    const chosen = asChosen(me), one = own(chosen.does, id);
    if (isTick(one)) return { on: one, by: 'hand' };
    if (forEveryone(id) === true) return { on: true, by: 'all' };
    // (An attack that came to be after somebody had chosen among the others: "later" in abilities.js.)
    return name.startsWith('attack:') && canByDefault(me.design, id) && !can(chosen, id) ? { on: false, by: 'given' } : null;
  },
};
function idBefore(design, name) {
  const [kind, id] = parted(name);
  return ['does', 'idle', 'travel'].includes(kind) ? id : kind === 'attack' ? `attack.${id}` : kind === 'play' ? playName(design, { id }) : null;
}

// ---------- what it is ----------
const isAttack = name => !!name?.startsWith('attack:');
const drawn = ({ design }, name) => design.plays?.find(play => `play:${play.id}` === name);
// Whether "Less flashing" leaves it out: a drawn one from a file that somebody opened.
const leavesOut = (me, name) => !!name?.startsWith('play:') && isLeftOut(me.design, drawn(me, name));

// What mode-names.js knows of a name, for this companion as it is now. null and undefined as above.
// (The blow that somebody drew comes for every bug, in the place of all others (attackOf in acts.js): none of those is for bugs then.)
export function about(me, name) {
  const found = aboutName(me.design, name);
  if (found?.name.startsWith('play:')) return goesWith(me, drawn(me, found.name)) ? found : null;
  if (!found || !isAttack(found.name) || !playsFor(me.design)?.playNow(me, 'attack')) return found;
  const events = found.events.filter(event => event !== 'bugs');
  return events.length ? { ...found, events } : undefined;
}

// The same for an action of the engine, with the rows that stand over it. Without a name and an event: nothing switches it.
function asked(me, what) {
  if (typeof what === 'string' && what.includes(':')) return about(me, what);
  const { id, kind, snow } = typeof what === 'string' ? { id: what } : what, name = nameOf(me.design, { kind: KINDS.includes(kind) ? kind : undefined, id });
  if (Object.hasOwn(EVENT_OF, id)) return { name: null, events: [EVENT_OF[id][0]], rows: EVENT_OF[id][1], bySize: false };
  if (snow || switchOf({ id }) === 'weather') return { ...(name && name !== 'does:weather' && about(me, name)), name, events: ['snow'], rows: ROWS_OF.snow, bySize: false };
  if (id.startsWith('dance.')) return { name: null, events: ['parties'], rows: ROWS_OF.parties, bySize: false };
  return name ? about(me, name) : { name: null, events: [], rows: [], bySize: false };
}

// Whether it does that before anybody chooses anything.
function starts({ design }, name) {
  const [kind, id] = parted(name);
  // (An idle one that isn't among its own things is somebody else's, and a snow game for this one.)
  if (name === GAME || ['snow', 'epic'].includes(kind) || kind === 'idle' && !ownIdle(design).includes(id)) return true;
  // (Switched off in its own file, a drawn one starts off: withScenes in runtime/own.js puts that into "does".)
  if (kind === 'play') return own(design.does, playName(design, { id })) ?? true;
  if (ON_WITH_MODES.has(name)) return own(design.does, id) ?? true;
  return canByDefault(design, kind === 'attack' ? `attack.${id}` : id);
}

export function tickOf(me, name, mode) {
  const found = about(me, name);
  return found && tick(me, found, mode);
}
function tick(me, { name, size, bySize }, mode) {
  const set = (counts ? changed : before).tick(me, name, mode);
  if (set) return set;
  if (!starts(me, name)) return { on: false, by: 'given' };
  return bySize ? { on: isOn(mode, size), by: 'size' } : { on: true, by: 'given' };
}

// ---------- attacks ----------
// An attack of its own, or one that somebody drew for its duels. (Nothing else that comes with an event has one that stays.)
const isBlow = ({ name, events }) => isAttack(name) || (!!name?.startsWith('play:') && events.includes('fights'));
// What it could use for one of the two events. null: it has one thing for both, which always stays.
function usable(me, event) {
  const { design } = me;
  return attackMoves(design).length ? namesFor(design).filter(isBlow).map(({ name }) => about(me, name)).filter(one => one?.events.includes(event) && !leavesOut(me, one.name)) : null;
}
// Those of them that are ticked. Where none is: the first one it always had, before those that only fit now and then ("later").
function usedFor(me, event, mode) {
  const its = usable(me, event), on = its?.filter(one => tick(me, one, mode).on);
  if (!its?.length || on.length) return on ?? null;
  const later = new Set(attackMoves(me.design).filter(({ move }) => move.later).map(({ id }) => id.replace('.', ':')));
  return [its.find(({ name }) => !later.has(name)) ?? its[0]];
}
const uses = (me, event, mode, name) => !!usedFor(me, event, mode)?.some(one => one.name === name);

export function keeps(me, mode, name) {
  const found = about(me, name);
  return found && (isBlow(found) ? found.events.filter(event => uses(me, event, mode, found.name) && usedFor(me, event, mode).length === 1) : []);
}

// ---------- the verdict ----------
// One after the other, in the order of the rules, so that whoever only wants to know whether it may stops at the first.
function* reasons(me, found, { mode, screen = mode, withFriend = false, snowing = false }) {
  if (mode === STILL) { yield { why: 'still' }; return; }
  const { name, size, bySize } = found, isEpic = !!name?.startsWith('epic:'), its = name && tick(me, found, mode);
  // (A blow goes by what it is used for now: it can be the one that stays, unticked.)
  const used = isBlow(found) ? found.events.filter(event => uses(me, event, mode, name)) : [];
  const isOff = !!its && !its.on && !used.length, isSet = ['hand', 'all'].includes(its?.by);

  // 2. The events. It comes as long as one of them can bring it. (An own thing that is a snow game as well comes by itself, too.)
  const closed = (bySize && !isEpic ? [] : used.length ? used : found.events).map(event => shut(me, event, found, { mode, screen, snowing }));
  if (closed.length && closed.every(Boolean)) yield* closed;

  // 3. Its tick, 4. its size, 5. what starts off. (With a friend it needs the size it has then as well.)
  if (isOff && isSet) yield { why: 'one' };
  if (isEpic || (bySize && !isSet)) {
    for (const one of new Set([size, withFriend ? sizeOfName(me.design, name, true) : size])) if (!isOn(mode, one)) yield { why: 'size', size: one, mode };
  }
  if (isOff && its.by === 'given') yield { why: 'one' };

  // 6.
  if (isEpic ? lessFlashing() : leavesOut(me, name)) yield { why: 'lessFlashing' };
  if (name === GAME && screen !== mode) {
    const there = tickIn(own(own(counts ? saved : {}, 'all'), screen), GAME);
    if (!(isTick(there) ? there : isOn(screen, size))) yield { why: 'screenMode', mode: screen, ...(isTick(there) ? { name: GAME } : { size }) };
  }
}
// What keeps one event from bringing it, or null.
function shut(me, event, { name, rows = ROWS_OF[event] }, { mode, screen, snowing }) {
  const isSnow = event === 'snow', on = its => isOn(its, event) || isSnow && snowing && its === screen;
  // (By the switches from before, snow is there for everybody on the screen, whatever mode one of them goes by.)
  if (!on(mode) && !(isSnow && !counts && mode !== screen)) return { why: 'event', event, mode };
  if (SHARED.has(event) && !on(screen)) return { why: 'screenMode', mode: screen, event };
  if (name && isRow(event, name) || !rows.length) return null;
  return rows.some(id => tickOf(me, `does:${id}`, mode)?.on) ? null : { why: 'row', event, name: `does:${rows[0]}` };
}

// For one event alone it comes with that one, and a size counts only for a last resort.
function forOne(found, event) {
  if (!found || !event) return found;
  return found.events.includes(event) ? { ...found, events: [event], bySize: found.bySize && found.name.startsWith('epic:') } : undefined;
}
export function against(me, what, where) {
  const found = forOne(asked(me, what), where.event);
  return found && [...reasons(me, found, where)];
}
export function mayDo(me, what, where) {
  const found = forOne(asked(me, what), where.event);
  return found && !!reasons(me, found, where).next().done;
}

// ---------- for whoever picks ----------
// What they ask, where what a person changed counts (screenMode.verdict in modes.js: they can't import this file, a website goes without).
// Each one is asked in the mode it goes by, and the screen's is the one there is.
//   isOn(mode, what)                          as above
//   may(me, id, asked)                        whether it does that, for `can` in catalog.js. asked: a person wants it, or it has to get
//                                             somewhere safe: then only what is switched off for this very thing stands against it
//   allows(me, what, others, outer, size)     whether that may begin or go on, for everybody who has a part in it
//   goesOn(record)                            the same for what is under way
//   takesPart(me, event, rows)                whether it has a part in an event: the rows it needs one of (without: those of ROWS_OF)
//   attacks(me, event)                        those of its attacks (attackMoves in catalog.js) that it uses for 'bugs' or for 'fights'. null: all it has for that
//   mayGrow(me, id)                           whether something calm that it does by itself may become more than that
const verdict = { isOn, may, allows, goesOn, takesPart, attacks, mayGrow };

// How loud the engine takes something to be (mode-rules.js), as the size a mode switches.
const SIZE = { small: 'calm', medium: 'playful', big: 'big' };
const isCalmer = (a, b) => MODE_SIZES.indexOf(a) < MODE_SIZES.indexOf(b);
// What everybody knows and nobody has a switch for.
const isFree = ({ name, events }) => !name && !events.length;

// It snows there only because somebody asked for that.
const isAskedFor = screen => !isOn(screen, 'snow') && !!snows(screen);
const now = me => { const screen = screenMode.mode; return { mode: modeOf(me), screen, withFriend: false, snowing: isAskedFor(screen) }; };

// Asked many times a minute for each of them, and the answer is the same until a switch or a mode is another.
const answers = new WeakMap();
function answersOf(me) {
  const mode = modeOf(me), screen = screenMode.mode, its = answers.get(me);
  if (its && its.changes === changes && its.mode === mode && its.screen === screen && its.design === me.design) return its;
  const fresh = { changes, mode, screen, design: me.design, alone: new Map(), together: new Map(), snow: new Map() };
  answers.set(me, fresh);
  return fresh;
}
// (Not kept: what goes by the skin it wears, by "Less flashing" or by a shower that somebody asked for.)
const isKept = ({ name, events }) => !/^(play|epic|attack):/.test(name ?? '') && (!events.includes('snow') || isOn(screenMode.mode, 'snow'));
function mayIt(me, what, withFriend) {
  const its = answersOf(me), kept = what.snow ? its.snow : withFriend ? its.together : its.alone, known = kept.get(what.id);
  if (known !== undefined) return known;
  const found = asked(me, what), is = !!found && !!reasons(me, found, { ...now(me), withFriend }).next().done;
  if (found && isKept(found)) kept.set(what.id, is);
  return is;
}

function may(me, id, isAsked = doing(me)?.asked) {
  // (A dance that everybody knows goes with what it is danced for.)
  if (id.startsWith('dance.')) return true;
  if (!isAsked) return mayIt(me, { id }, false);
  const found = asked(me, id);
  return !!found && (!found.name || isBlow(found) || tick(me, { ...found, bySize: false }, modeOf(me)).on);
}

function mayGrow(me, id) {
  const mode = modeOf(me), found = asked(me, id);
  return isOn(mode, 'playful') || isOn(mode, 'big') || !!found?.name && isByHand(me, found);
}

function takesPart(me, event, rows = ROWS_OF[event]) {
  return !shut(me, event, { name: null, rows }, now(me));
}

// The event that something under way belongs to (`kind` in runtime/mode-events.js), where its record has one.
const UNDER_WAY = { party: 'parties', duel: 'fights', evil: 'evil' };

// A friend has its own say: in the event, or else in the size the thing has now. In the same mode, what was switched on for the one who does it
// is switched on for both. Who is hunted, or sleeps beside somebody, needs no row of its own for that.
function goesAlong(by, o, { name, events, bySize, rows }, size) {
  if (o === by) return true;
  if (events.length && !bySize) return events.some(event => takesPart(o, event, event === 'evil' || event === 'naps' ? [] : rows));
  return modeOf(o) === modeOf(by) || (name ? !bySize || isOn(modeOf(o), size) : isOn(modeOf(o), size));
}
// Everybody else in it: who is asked along, who set it off, and who is in what it is a part of.
function allGoAlong(by, me, what, others, outer, found, size) {
  const cause = what.by ?? outer?.by, owner = outer?.turn?.owner;
  if (!goesAlong(by, me, found, size) || cause && !goesAlong(by, cause, found, size)) return false;
  for (const o of others) if (!goesAlong(by, o, found, size)) return false;
  for (let r = outer; r; r = r !== owner ? owner : null) for (const o of r.runs.keys()) if (!goesAlong(by, o, found, size)) return false;
  return true;
}

// what: an action, or (`raise`) a part of the one under way around it, `outer`, which then goes by that. size: how loud it is now.
function allows(me, what, others, outer, size) {
  if (what.kind === 'crossing') return !louder(size, row(modeOf(me)).travel.limit);
  // (An evil one fights because it hunts. Whoever fights back does because it fights.)
  if (what.id === 'fight.duel' && me.evil?.event) return takesPart(me, 'evil') && others.every(o => takesPart(o, 'fights'));
  let found = what.raise ? null : asked(me, what), by = me, its = what;
  if (!found && !what.raise) return false;
  // What has no switch goes with what it is a part of.
  if (!found || isFree(found)) for (let r = outer; r; r = r.outer) {
    const around = asked(r.asker, r);
    if (!around || isFree(around)) continue;
    found = around; by = r.asker; its = r;
    break;
  }
  if (!found || isFree(found)) return size === 'small' || !SIZE[size] || isOn(modeOf(me), SIZE[size]) && allGoAlong(me, me, what, others, outer, FREE, SIZE[size]);
  // What an event under way needs comes with it, whatever its size. (Whoever comes along only now is asked as for its beginning.)
  const event = its === what && UNDER_WAY[outer?.event?.kind];
  if (event) return (found.events.includes(event) ? mayIt(me, what, false) : takesPart(me, event, []) && may(me, what.id, true)) && others.every(o => takesPart(o, event, []));
  const isPart = its !== what, withFriend = others.length > 0 || isPart && its.runs.size > 1;
  if (!mayIt(by, its, withFriend)) return false;
  let is = withFriend && found.name ? sizeOfName(by.design, found.name, true) ?? found.size : found.size;
  // Louder than it is by itself, it has grown, and needs the size it has now.
  if (found.bySize && isPart && louder(size, sizeOf(by, { id: its.id, snow: its.snow }, withFriend ? 2 : 1)) && isCalmer(is, SIZE[size])) {
    is = SIZE[size];
    if (!isOn(modeOf(by), is) && !isByHand(by, found)) return false;
  }
  return allGoAlong(by, me, what, others, outer, found, is);
}
const FREE = { name: null, events: [], bySize: false };
const isByHand = (me, found) => ['hand', 'all'].includes(tick(me, found, modeOf(me)).by);

function goesOn(r) {
  const others = [...r.runs.keys()].filter(o => o !== r.asker), grown = louder(r.size, sizeOf(r.asker, { id: r.id, snow: r.snow }, r.runs.size));
  return allows(r.asker, { id: r.id, kind: r.kind, snow: r.snow, by: r.by, raise: grown }, others, grown ? r : r.outer, r.size);
}

// (What somebody drew as its blow isn't among them: whoever picks has that first. Where only that is ticked and can't be done now, the first one it
// always had comes.)
function attacks(me, event) {
  const all = usable(me, event), names = usedFor(me, event, modeOf(me));
  if (!names || names.length === all.length) return null;
  const among = its => attackMoves(me.design).filter(({ id }) => its.some(({ name }) => name === id.replace('.', ':'))), on = among(names);
  if (on.length) return on;
  const could = among(all);
  return could.length ? [could.find(({ move }) => !move.later) ?? could[0]] : null;
}

// ---------- what is in force ----------
// { on }: the events and sizes a mode comes with.
export const given = mode => (row(mode) ? { on: { ...row(mode).on } } : null);

// All of it as `change` takes it: every event and size of the four modes, and the ticks there are. all: the companions, by id.
export function modesNow(all) {
  const on = mode => Object.fromEntries([...MODE_EVENTS, ...MODE_SIZES].map(what => [what, isOn(mode, what)]));
  if (!counts) return { ...Object.fromEntries(order.map(mode => [mode, { on: on(mode), its: {} }])), of: ticksBefore(all), all: {} };
  const { of, all: everybody, ...modes } = structuredClone(saved);
  const ticks = ({ ...byMode }) => Object.fromEntries(Object.entries(byMode).filter(([, its]) => isObject(its)).map(([mode, its]) => [mode, Object.fromEntries(Object.entries(its).filter(([, tick]) => isTick(tick)))]));
  const sound = value => (isObject(value) ? value : {});
  return {
    ...modes,
    ...Object.fromEntries(order.map(mode => {
      const its = sound(own(modes, mode));
      return [mode, { ...its, on: { ...Object.fromEntries(Object.entries(sound(its.on)).filter(([, is]) => isTick(is))), ...on(mode) }, its: sound(its.its) }];
    })),
    of: Object.fromEntries(Object.entries(sound(of)).filter(([, byMode]) => isObject(byMode)).map(([id, byMode]) => [id, ticks(byMode)])),
    all: ticks(sound(everybody)),
  };
}
function ticksBefore(all) {
  const of = {};
  for (const me of Object.values(all)) {
    const its = Object.entries(asChosen(me).does).map(([id, on]) => [nameOf(me.design, { id }), on]).filter(([name]) => name);
    if (its.length) of[me.design.id] = Object.fromEntries(order.map(mode => [mode, Object.fromEntries(its)]));
  }
  return of;
}
