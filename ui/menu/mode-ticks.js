// What each row of the menu shows in a mode, and what a press on it changes. Every page asks here, and none works it out by itself: so
// a switch that is on means the same everywhere, that it happens in the mode the page names. Nothing of how it looks is in here.
//
// mode: the one a page shows, 'ambient', 'relaxed', 'lively' or 'wild'. It can be another one than the screen's (does.modes.now())
// and than the companion's own (does.modes.of(id)). Nothing in here changes those two.
// name: what a thing is called where it is saved (engine/mode-names.js): 'idle:juggle', 'does:jetpack', 'attack:hoplite.thrust'.
//
// changeable(does)   whether there is any of this: the host saves it, the runtime goes by it, and it is in force. Where it says false a page
//                    stays as it is without all that, and asks nothing else in here.
//     if (!changeable(does)) return todaysPage();
//
// modeOf(does, id)   the mode that counts for a companion now: its own, else the screen's. For one that keeps still the screen's, too.
//
// tickOfRow(design, row)   the name of a row of movesOf (pages/moves-list.js) or withOwn (pages/moves-own.js), or null for one without a
//                    tick of its own: how it walks, its only attack, beds, a row of the host's, an animation that is picked and not switched.
//     const name = tickOfRow(me.design, row);                       // 'travel:chariot'
// offWithout(does, mode, { id, row })   why one of those without a tick can't come all the same: the first of what it belongs to that is off, as `off` of
//                    rowIn below (an only attack comes with its fights or its bugs, beds with its fights). null where it can come, and for all others.
//
// rowIn(does, mode, { id, name })   what a row shows. id: a companion, or EVERYONE. Gives { kind, on, off, mark, keeps, why }:
//   kind 'switch'    a switch, on or off. on: it happens in that mode, as far as switches decide
//        'off'       no switch: it is ticked, and can't come, because something above it is off. off: what that is, one thing:
//                    { what, mode, event, events, size, name, leadsTo }
//                      what 'event'       its event is off in this mode. event: the first, events: all of them (an attack is for two)
//                           'row'         the companion's own row for its event is off in this mode (name, 'does:fight.duel'). event, events: as above
//                           'size'        a last resort needs its size on in this mode (size), ticked or not
//                           'flashing'    "Less flashing" leaves it out, in every mode
//                           'screenMode'  the companion has a mode of its own, and the screen's (mode) hasn't got that event, or that size. Or this thing
//                                         is switched off there for everyone (name): file basketball
//                           'nobody'      nobody on the screen has it
//                      leadsTo: where that is switched, { page, mode, focus }: the page, the mode it is to show, and the key of the control: 'event:fights',
//                               'size:big', or the name of a row, 'does:basketball'. page 'one' is a companion's own, its Moves, and then
//                               id says whose. Following it changes no mode. null: nowhere
//        'none'      nothing to switch. why: 'noTick' (it has none), 'cannot' (not this companion, also an attack for bugs alone while one that
//                    somebody drew comes for those), 'loading' (its moves aren't there yet), 'skin' (a drawn one that doesn't go with the skin it
//                    wears), or 'rests' (it's kept, and has no room or no place in the drawing now). Never to be shown as a switch that is off
//   What a companion somebody made could do, and isn't picked in its file, is a switch that is off in every mode (own-moves.js knows of those).
//   mark             whether somebody set it by hand here
//   keeps            of an attack: what it is the last one for, ['fights'], ['bugs'] or both. Then it can't be switched off: say so, and for what.
//                    (With none ticked the first one comes all the same, and is that.)
//   except           of a row for everyone: the ids of those on the screen that have it set otherwise on their own page. exceptAll: whether that is each
//                    of them who can. exceptTo: where the first one's is switched, as leadsTo above. null: nowhere, with none of them
//     const { kind, on, off } = rowIn(does, 'lively', { id: 'ares', name: 'attack:hoplite.thrust' });
//     if (kind === 'off' && off.what === 'event') …                 // off.leadsTo: { page: 'everyone', mode: 'lively', focus: 'event:fights' }
//
// switchIn(does, mode, what)   the same for the row of an event or a size itself ('fights', 'epic'; MODE_EVENTS, MODE_SIZES).
//     const { kind, on } = switchIn(does, 'ambient', 'fights');
//                    except, exceptAll, exceptTo: of an event that is on, those who take no part in it, by their own page. (Not of snow: that falls for
//                    everybody.)
//
// press(does, target, mode, { name, label }, to)   switches one thing on or off. target: a companion, or EVERYONE: then it is one tick for all,
//                    also for those that come later, and each one's own goes over it. label: what Undo calls it, or what it is called anyway.
//     await press(does, 'bit', 'wild', { name: 'idle:juggle' }, false);
//     await press(does, EVERYONE, 'lively', { name: 'does:text' }, true);
//                    Switched on, what isn't picked in the file of a companion somebody made is picked there first, and both are one step. In the
//                    other modes it goes by what is set there. Switched off in the last one it stays picked.
//
// pressEvent, pressSize(does, mode, { name, label }, to)   switches an event or a size for that mode.
//     await pressEvent(does, 'ambient', { name: 'fights', label: t('everyone.fights') }, true);
//     await pressSize(does, 'lively', { name: 'big', label }, false);
//
// reset(does, mode, label)   the mode as it came: what it switches, and everything ticked for it, by anybody. Other modes stay as they are.
//     if (isChanged(does, 'wild')) await reset(does, 'wild', label);
//                            Right there it can go back by itself: does.canUndoOf('reset', mode), does.undoOf('reset', mode).
// isChanged(does, mode)      whether there is something to reset, also where it is set to what it would be anyway.
//
//   Each of these is one step for Undo and Redo and gives a promise: whether it counts now. If not, that has been said already, and the row
//   shows what is saved. A page only draws what rowIn says, before and after, and nothing in between.
//
// listOf(does, mode, size)   which animations of those on the screen stand under a size, [{ target, things, isLoading }]: first what everybody
//                    does (target: EVERYONE), then by companion. things: [{ target, name, label, state }], state: rowIn. Nobody without any is in it,
//                    only one whose moves aren't there yet (isLoading).
//     for (const { target, things } of listOf(does, 'ambient', 'calm')) for (const { name, label, state } of things) …
import { ability, readyUltras } from '../../engine/abilities.js';
import { ACTIONS, attackMoves, possible } from '../../engine/catalog.js';
import { lessFlashing } from '../../engine/less-flashing.js';
import { MODE_EVENTS, MODE_SIZES, aboutName, known, nameOf, namesFor } from '../../engine/mode-names.js';
import { ROWS_OF } from '../../engine/mode-verdict.js';
import { SAVED_MODES, modesCount, modesIn, withTick } from '../../engine/saved-modes.js';
import { actionName, attackMoveName, companionName, sleepName } from '../content.js';
import { t } from '../strings.js';
import { isSame } from './history.js';
import { modeName } from './modes.js';

export const EVERYONE = 'everyone';
// What stands under Everyone and nowhere else in a list: one tick for all of them.
const FOR_EVERYONE = ['does:text', 'does:basketball'];

export const changeable = ({ modes, runtime }) => !!modes?.change && !!runtime.inspect.tickOf && modesCount(modes.saved().is, modes.inForce);

// ---------- what a row is called ----------
export function tickOfRow(design, row) {
  const { id, own, ready } = row;
  if (row.tick) return row.tick;
  if (row.gone || row.heading || id.startsWith('host:')) return null;
  if (own) return row.isSwitch && !own.isNew ? nameOf(design, { kind: 'play', id: own.id }) : null;
  // (Of a companion somebody made, also what it could do and isn't picked in its file.)
  if (ready) { const name = `${row.as}:${ready.id}`; return ['idle', 'travel'].includes(row.as) && known(name) ? name : null; }
  if (id === 'sleep') return nameOf(design, { kind: 'does', id: 'nap' });
  if (id === 'ultra' || id.startsWith('ultra:')) return nameOf(design, { kind: 'epic', id: id.slice('ultra:'.length) || readyUltras(design)[0] });
  // One game on two rows: its first has the tick.
  if (id === 'basketball') return row.key === 'basketball.throw' || !possible(design, 'basketball.throw') ? nameOf(design, { id: row.key }) : null;
  return row.isSwitch ? nameOf(design, { id }) : null;
}
// What it's called in the menu.
function calledIn(does, target, name) {
  const { design } = does.runtime.inspect.all[target] ?? {}, at = name.indexOf(':'), kind = name.slice(0, at), id = name.slice(at + 1);
  if (kind === 'play') return does.around.ownMoves?.nameOf(target, id) ?? t('made.myAnimation');
  if (kind === 'attack') return attackMoveName(attackMoves(design).find(one => one.id === `attack.${id}`) ?? { id: `attack.${id}`, label: id });
  if (kind !== 'does') return actionName({ id, label: ability(id)?.label ?? id, own: true });
  if (id === 'basketball') return t('playsBasketball');
  return id === 'nap' && design ? sleepName(design) : actionName(ACTIONS.find(action => action.id === id) ?? { id, label: id });
}

// ---------- what a row shows ----------
const row = (kind, more) => ({ kind, on: false, off: null, mark: false, keeps: [], why: null, ...more });
const none = why => row('none', { why });
const isTick = value => typeof value === 'boolean';
const leadTo = (mode, what) => ({ page: 'everyone', mode, focus: what.includes(':') ? what : `${MODE_SIZES.includes(what) ? 'size' : 'event'}:${what}` });
const offFor = {
  event: (mode, events) => ({ what: 'event', mode, event: events[0], events, leadsTo: leadTo(mode, events[0]) }),
  row: (mode, events, name, id) => ({ what: 'row', mode, event: events[0], events, name, leadsTo: { page: 'one', id, mode, focus: name } }),
  size: (mode, size) => ({ what: 'size', mode, size, leadsTo: leadTo(mode, size) }),
  flashing: () => ({ what: 'flashing', leadsTo: { page: 'settings', mode: null, focus: 'lessFlashing' } }),
  // (One of the three: its event, its own tick under Everyone, or its size.)
  screenMode: ({ mode, why, ...which }) => ({ what: why, mode, ...which, leadsTo: leadTo(mode, which.event ?? which.name ?? which.size) }),
  nobody: () => ({ what: 'nobody', leadsTo: null }),
};
// Those on the screen. (One that waits there, as it was stopped, does nothing.)
const themIn = does => does.onScreen().filter(id => { const me = does.runtime.inspect.all[id]; return me && !does.around.onScreen(me).waits; });
// Whether its moves are there. (A host can bring them later, and somebody has to ask for them: runtime.ready.)
const isHere = ({ runtime: { inspect, isReady } }, id) => isReady(id) && namesFor(inspect.all[id].design) !== null;
const isOn = ({ runtime: { inspect } }, mode, what) => { const set = inspect.modes()[mode]?.on?.[what]; return isTick(set) ? set : inspect.given(mode).on[what]; };

export function modeOf({ modes }, id) { const own = modes.of(id); return own && own !== 'still' ? own : modes.now().mode; }

// A mode of its own counts for a companion together with the screen's. Any other mode is shown as it would be if the whole screen had it.
const askedFor = ({ modes }, id, mode) => ({ mode, screen: modes.of(id) === mode ? modes.now().mode : mode });

export function rowIn(does, mode, { id, name }) {
  if (!name) return none('noTick');
  if (id === EVERYONE) return forEveryone(does, mode, name);
  const { inspect, isReady } = does.runtime, tick = inspect.tickOf(id, name, mode);
  if (tick === undefined) {
    const isPicked = inspect.all[id] ? does.around.ownMoves?.isPicked(id, name) ?? null : null;
    return isPicked === false ? row('switch', { mark: isTick(inspect.modes().of?.[id]?.[mode]?.[name]) }) : none(isPicked ? 'rests' : 'cannot');
  }
  const reasons = tick && inspect.whyNot(id, name, askedFor(does, id, mode))?.filter(({ why }) => why !== 'still');
  if (!reasons) return none(isReady(id) ? 'skin' : 'loading');
  const mark = tick.by === 'hand', first = (...whys) => reasons.find(({ why }) => whys.includes(why));
  const shut = first('event', 'row'), size = first('size'), there = first('screenMode'), needsSize = size && name.startsWith('epic:');
  // (Switched off itself, by hand or with its size, it is a switch whatever else is off: a press ticks it, and a tick goes over its size. Not over that
  // of a last resort, so there a press wouldn't bring it.)
  if (needsSize || (!size && !first('one'))) {
    const off = shut ? offFor[shut.why](mode, reasons.filter(({ why }) => why === shut.why).map(({ event }) => event), shut.name, id)
      : size ? offFor.size(mode, size.size) : first('lessFlashing') ? offFor.flashing() : there ? offFor.screenMode(there) : null;
    if (off) return row('off', { off, mark });
  }
  return row('switch', { on: !reasons.length, mark, keeps: inspect.keepsOne(id, mode, name) ?? [] });
}
const WITH = { attack: ['does:fight.duel', 'does:pests'], beds: ['does:fight.duel'], basketball: ['does:basketball'] };
export function offWithout(does, mode, { id, row: { id: its } }) {
  const all = (Object.hasOwn(WITH, its) ? WITH[its] : []).map(name => ({ name, ...rowIn(does, mode, { id, name }) })).filter(({ kind }) => kind !== 'none');
  if (!all.length || all.some(({ kind, on }) => kind === 'switch' && on)) return null;
  const [{ name, off }] = all;
  return off ?? offFor.row(mode, aboutName(does.runtime.inspect.all[id].design, name).events, name, id);
}
// Who has it otherwise on a page of their own (ids), out of so many who can.
const otherwise = (ids, able, mode, name) => ({ except: ids, exceptAll: ids.length > 0 && ids.length === able, exceptTo: ids.length ? { page: 'one', id: ids[0], mode, focus: name } : null });
function forEveryone(does, mode, name) {
  const { inspect } = does.runtime, them = themIn(does);
  // (With nobody on the screen it goes by all there are: then it's still to be switched.)
  const able = (them.length ? them : Object.keys(inspect.all)).map(id => ({ id, tick: inspect.tickOf(id, name, mode) })).filter(({ tick }) => tick !== undefined);
  const set = inspect.modes().all?.[mode]?.[name], mark = isTick(set);
  if (!able.length) return row('off', { off: offFor.nobody(), mark, ...otherwise([], 0) });
  const known = able.filter(({ tick }) => tick);
  if (!known.length) return none('loading');
  const size = inspect.sizeOf(known[0].id, name), on = mark ? set : !size || isOn(does, mode, size);
  return row('switch', { on, mark, ...otherwise(them.length ? known.filter(({ tick }) => tick.by === 'hand' && tick.on !== on).map(({ id }) => id) : [], able.length, mode, name) });
}
// The same for an event: with all of its rows off somebody takes no part in it.
function without({ runtime: { inspect } }, mode, event, able) {
  const rowsFor = id => ROWS_OF[event].map(row => ({ name: `does:${row}`, tick: inspect.tickOf(id, `does:${row}`, mode) })).filter(({ tick }) => tick !== undefined);
  const ids = able.filter(id => { const rows = rowsFor(id); return rows.length > 0 && rows.every(({ tick }) => tick?.on === false); });
  return otherwise(ids, able.length, mode, ids.length ? rowsFor(ids[0])[0].name : null);
}

export function switchIn(does, mode, what) {
  const on = isOn(does, mode, what), mark = isTick(modesIn(does.modes.saved().is)[mode]?.on?.[what]), them = themIn(does);
  // (First whether anybody has it: with none of them, what is switched on for it would bring nothing. Snow falls for everybody, whoever plays in
  // it. And null is one that isn't there yet.)
  const able = what === 'snow' ? [] : them.filter(id => !isHere(does, id) || ![false, undefined].includes(does.runtime.inspect.canAt(id, what))), isNobodys = what !== 'snow' && them.length > 0 && !able.length;
  const off = isNobodys ? offFor.nobody()
    : on && what === 'epic' && !isOn(does, mode, 'fights') ? offFor.event(mode, ['fights'])
    : on && what === 'epic' && lessFlashing() ? offFor.flashing() : null;
  return off ? row('off', { off, mark }) : row('switch', { on, mark, ...(MODE_EVENTS.includes(what) && without(does, mode, what, on ? able : [])) });
}

export function listOf(does, mode, size) {
  const { all } = does.runtime.inspect, them = themIn(does), ready = them.filter(id => isHere(does, id)), isOfSize = one => one?.bySize && one.size === size;
  const thing = (target, name) => ({ target, name, label: calledIn(does, target, name), state: rowIn(does, mode, { id: target, name }) });
  const shared = FOR_EVERYONE.filter(name => ready.some(id => isOfSize(aboutName(all[id].design, name))));
  const theirs = them.map(id => {
    const isLoading = !ready.includes(id);
    return { target: id, isLoading, things: isLoading ? [] : namesFor(all[id].design).filter(one => isOfSize(one) && !FOR_EVERYONE.includes(one.name)).map(({ name }) => thing(id, name)) };
  });
  return [{ target: EVERYONE, isLoading: false, things: shared.map(name => thing(EVERYONE, name)) }, ...theirs].filter(({ things, isLoading }) => things.length || isLoading);
}

// ---------- what is saved, part by part ----------
const ALL = `${SAVED_MODES}all`, ITS = `${SAVED_MODES}of.`;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function read(text) { try { const value = JSON.parse(text); return isObject(value) ? value : null; } catch { return null; } }

// Every single thing a text says: [{ path, value }], the path [mode, name] or ['on', event]. Of one that can't be read, all of it: [].
function partsOf(text) {
  if (text === null) return [];
  const all = read(text);
  if (!all) return [{ path: [], value: text }];
  return Object.entries(all).flatMap(([group, its]) => (isObject(its) ? Object.entries(its).map(([name, value]) => ({ path: [group, name], value })) : [{ path: [group], value: its }]));
}
// What stands at one of those paths. At a shorter one that is all there is under it: what can't be read was there alone, and goes back only
// where nothing else is by then.
function partIn(text, path) {
  if (!path.length) return text ?? undefined;
  const [group, name] = path, its = text === null ? undefined : read(text)?.[group];
  return name === undefined ? its : isObject(its) ? its[name] : undefined;
}
// The text with that in it, or without it (undefined). All else stays.
function withPart(text, path, value) {
  if (!path.length) return value ?? null;
  const [group, name] = path;
  if (name !== undefined && (value === undefined || isTick(value))) return withTick(text, group, name, value ?? null);
  const all = text === null ? {} : read(text);
  if (!all) throw new Error('what is saved there is not to be read');
  const { [group]: its, ...others } = all, next = name === undefined ? value : { ...its, [name]: value };
  const now = next === undefined ? others : { ...all, [group]: next };
  return Object.keys(now).length ? JSON.stringify(now) : null;
}
function withoutMode(text, mode) {
  const all = read(text);
  if (!all || !Object.hasOwn(all, mode)) return text;
  const { [mode]: its, ...others } = all;
  return Object.keys(others).length ? JSON.stringify(others) : null;
}

// ---------- a change, and its way back ----------
// What the app refuses while the window closes would be said to nobody: the host hears of it under its name, and keeps the window open.
function heard({ modes }, name, work) {
  modes.track?.(name, work.then(({ ok }) => (ok ? null : { refused: { text: t('made.no.failed') } })));
  return work;
}
// Saves what make(is) gives, the new texts by their keys (or null, for no change), worked out from what is saved once it is its turn. Gives
// { ok, why, made }, made: { was, now } of what really changed, by key, or null.
async function save(does, mode, make, { whole = false } = {}) {
  let made = null;
  const { ok, why } = await does.modes.change(({ is, rev }) => {
    made = null;
    const now = make(is) ?? {}, keys = Object.keys(now).filter(key => now[key] !== (is[key] ?? null));
    if (!keys.length) return null;
    const of = from => Object.fromEntries(keys.map(key => [key, from[key] ?? null]));
    made = { was: of(is), now: of(now) };
    return { of: mode === 'wild' ? mode : null, ...made, ...(whole && { rev }) };
  });
  return { ok, why, made: ok ? made : null };
}
// One step for Undo and Redo. It is over when any of what it set was changed by something newer. The texts go back to the letter where nothing
// else in them is another by then, else part by part, so what is beside it stays. Refused, it isn't tried again by itself.
function stepOf(does, mode, name, { was, now }, id) {
  const parts = Object.keys(was).flatMap(key => {
    const [before, after] = [was[key], now[key]].map(partsOf), paths = [...before, ...after.filter(one => !before.some(other => isSame(one.path, other.path)))].map(({ path }) => path);
    return paths.map(path => ({ key, path, was: partIn(was[key], path), now: partIn(now[key], path) })).filter(part => !isSame(part.was, part.now));
  });
  const keys = parts.map(({ key, path }) => [key, ...path].join(' ')), within = [...new Set(parts.flatMap(({ key, path }) => path.map((_, i) => [key, ...path.slice(0, i)].join(' '))))];
  const isAt = (is, when) => parts.every(({ key, path, ...part }) => isSame(partIn(is[key] ?? null, path), part[when]));
  async function put(from, to) {
    let isStill = false;
    const { ok } = await save(does, mode, is => {
      isStill = isAt(is, from);
      const [texts, next] = from === 'now' ? [now, was] : [was, now];
      const goesTo = (key, text) => (text === texts[key] ? next[key] : parts.filter(part => part.key === key).reduce((all, part) => withPart(all, part.path, part[to]), text));
      return isStill ? Object.fromEntries(Object.keys(texts).map(key => [key, goesTo(key, is[key] ?? null)])) : null;
    });
    return { ok, isDone: ok && isStill };
  }
  const go = async (from, to) => (await heard(does, name, put(from, to))).isDone;
  return {
    name, keys, within, untouched: () => true,
    // (A companion that was deleted can come back, and its step waits for it.)
    matches: isBack => (id && !does.runtime.inspect.all[id] ? undefined : isAt(does.modes.saved().is, isBack ? 'was' : 'now')),
    back: () => go('now', 'was'), again: () => go('was', 'now'),
  };
}
const isRefused = answer => answer === false || !!answer?.refused;
// The same with what was picked in the file for it: both go back together, or neither. (The file first: only that can have a reason that lasts.)
function withPick(file, ticks, { does, id, name, picks }) {
  const both = (way, other) => async () => {
    const answer = await file[way]();
    if (isRefused(answer) || !ticks || await ticks[way]()) return answer;
    await file[other]();
    return false;
  };
  return {
    name, keys: [...ticks?.keys ?? [], pickKey(id, picks)], within: ticks?.within, untouched: () => true, back: both('back', 'again'), again: both('again', 'back'),
    matches(isBack) {
      const isPicked = does.runtime.inspect.all[id] ? does.around.ownMoves.isPicked(id, picks) : null;
      return isPicked === null ? undefined : isPicked !== isBack && (ticks?.matches(isBack) ?? true);
    },
  };
}
const pickKey = (id, name) => `${id} picks ${name}`;
// A change in its turn: after every one pressed before it, and after every Undo and Redo of those (history.js). Refused because something else was
// saved meanwhile, it is worked out once more from that. keys: what it can change, if that is known already. no(): why there is no change at all, in
// words. picks: what has to be picked in the file of its companion before, if it isn't.
async function changed(does, mode, name, make, { keys = null, id = null, whole = false, no = () => null, picks = null, also = [] } = {}) {
  let isSaved = false, isSaid = false;
  const turn = does.inTurn(async () => {
    const { ownMoves } = does.around, file = picks && ownMoves?.isPicked(id, picks) === false ? await ownMoves.pickIn(id, picks) : undefined;
    if (file === null) { isSaid = true; return null; }
    let done = await save(does, mode, make, { whole });
    if (done.why === 'conflict') done = await save(does, mode, make, { whole });
    isSaved = done.ok;
    const ticks = done.made && stepOf(does, mode, name, done.made, id);
    ticks?.keys.push(...also);
    if (!file) return ticks;
    // (Picked and not ticked is half of it. It is put back; what can't be put back has its Undo.)
    return done.ok || isRefused(await file.back()) ? withPick(file, ticks, { does, id, name, picks }) : null;
  }, keys);
  // (Why something wasn't picked is heard of where it was asked for.)
  await heard(does, name, turn.then(() => ({ ok: isSaved || isSaid })));
  if (isSaid) { does.redraw(); return false; }
  const says = isSaved ? no() : t('made.no.failed');
  if (says) does.say(says);
  does.redraw();
  return !says;
}

export function press(does, target, mode, { name, label = null }, to) {
  const { inspect } = does.runtime, id = target === EVERYONE ? null : target, key = id ? ITS + id : ALL, design = id && inspect.all[id]?.design;
  if (id && !design) return Promise.resolve(false);          // (it went while somebody pressed)
  const what = label ?? calledIn(does, target, name);
  let isLast = false;
  return changed(does, mode, id ? t('frame.of', { name: companionName(design), what }) : what, is => {
    isLast = !!id && !to && inspect.keepsOne(id, mode, name)?.length > 0;
    return isLast ? null : { [key]: withTick(is[key] ?? null, mode, name, to) };
  }, { id, picks: id && to ? name : null, keys: [`${key} ${mode} ${name}`, `${key} ${mode}`, key, ...(id ? [pickKey(id, name)] : [])], no: () => (isLast ? t('moves.keepOne') : null) });
}

function pressOf(does, mode, { name, label = name }, to) {
  const key = SAVED_MODES + mode;
  return changed(does, mode, t('frame.of', { name: modeName(mode), what: label }), is => ({ [key]: withTick(is[key] ?? null, 'on', name, to) }), { keys: [`${key} on ${name}`, `${key} on`, key] });
}
export const pressEvent = pressOf, pressSize = pressOf;

// What is set for a mode: [its key, the text without that], for each text that has something of it.
function setFor(is, mode) {
  const own = SAVED_MODES + mode, hasTicks = key => key === ALL || key.startsWith(ITS);
  const has = (key, text) => (key === own ? partsOf(text).length > 0 : hasTicks(key) && partsOf(text).some(({ path }) => path[0] === mode));
  return Object.entries(is).filter(([key, text]) => has(key, text)).map(([key, text]) => [key, key === own ? null : withoutMode(text, mode)]);
}
export const isChanged = (does, mode) => setFor(does.modes.saved().is, mode).length > 0;
export const reset = (does, mode, label) => changed(does, mode, label, is => Object.fromEntries(setFor(is, mode)), { whole: true, also: [`reset ${mode}`] });
