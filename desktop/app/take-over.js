// What somebody has switched before each mode had switches of its own, taken over once into what is saved for the modes
// (engine/saved-modes.js). Two things hold for all of it: what was off for somebody never happens afterwards, in no mode, and nothing that
// anybody chose is lost. The settings from before are only read. They stay as they are, for an older version of the app.
//
//   takenOver(old, known) → { now, lost, left, waits }      works it out, and asks nobody
//     old      every setting as it is saved, text by key, and what there is under `modes.` already
//     known    designs   { <companion>: its design as it runs, or null when it can't be had }, for everybody with a switch of its own in `old`
//              drawn     { <companion>: { <animation>: true or false } }, the animations somebody drew for it that there is a file of (also a
//                        deleted one), by the ids they have in a design, and whether that file has it on. 'picked': on, as one of those that are
//                        picked in the drawing it belongs to, also while it doesn't fit that and isn't in the design
//     now      { 'modes.…': text }, what is to be saved, or null as long as somebody in `waits` has to come first
//     lost     [{ key, mode, name, on }], what there was no room for in a text (MOST). What stood there under `modes.` before is never moved
//              for it. name null: that was longer itself than any the app takes, and is gone
//     left     [{ key, name }], what isn't taken over because it counts for nothing today: it has no switch any more, or can't be read. name
//              null: nothing in that text can
//     waits    the companions whose design or attack isn't here yet, so that nobody can say what is off for them
//
//   takeOver(host, runtime) → null, or { ok, why, lost, left }      does it. Never rejects
//     host     modes      `calls` of modes.js
//              settings   () => every setting as it is saved (`values` in store.js), or a promise of it
//              made       what a person made (bindMade in runtime/made.js), and deleted: () => the app's list of what can be brought back
//     null     there was nothing to do: it is taken over already, or this app can't save anything for the modes
//     ok, why  as `change` answers (modes.js). With 'readonly' it counts until the app ends. why can also be 'failed' with an `error`, or
//              'waits': for the companions in `waits`, or with none in there for the app to name all that was deleted (it names only so many,
//              and what one of the others has off in its own file nothing else would say). Without ok nothing is written
// It has to be over before anybody can change something in the menu, and only where what is saved for the modes is in force at all:
//   if (MODES_IN_FORCE) await takeOver({ modes: modes.calls, settings: () => store.allSent().then(store.values), made: kept, deleted: host.deleted }, runtime);
//   const isNew = modesCount(modes.calls.saved().is);
// The caller goes by that one answer (saved-modes.js), whatever came back here. Where it is no, none of the new form is in force in this run: the
// settings from before count, the runtime gets no setModes, the page gets no `modes.change` and is today's, and the next start tries again.
//
// Known limits:
//   - What is on for an animation whose size nobody can tell (drawn, and not in the design: deleted, or it doesn't fit) is on in Lively and Wild
//     and not in the calmer two. It is one switch there, which the person sees.
//   - A setting from before that the app refused to write is another one here than there. Both tries end as 'conflict' then, and the next start,
//     which reads what the app has, takes it over.
//   - The longest text there can be for one of ours or a player's skin, with all of its 36 switches off, has 3.6 of the 16 KB there is room for.
//     Each drawn animation that is off takes 0.14 more.
//
// Every setting there is, and what becomes of it:
//   events                   parties, fights, bugs, pointer and evil for everyone. Off: off in all four modes. On: evil is on in Lively and Wild, and
//                            of the others nothing is written, each mode has them as it is given. One that only a later version knows: off is kept
//   weather                  snow: on in Relaxed, Lively and Wild. Any other word: off in all four. (Ambient never went by this one where it was on.)
//   weather.calm             Ambient's own word for snow: it counts there, whatever the one before says
//   pointer.calm             Ambient's own word for playing with the pointer: the same, unless that is off for everyone
//   companion.<id>, "does"   its switches. Off: that tick is off in all four. On: it is on in Lively and Wild, and in the calmer two unless a size
//                            stands over it that is off there (as it is saved already, else as the mode comes with it). What its design rules out
//                            ("no" in its moves) and what has no switch stays and counts for nothing, as before. An attack that came to be
//                            after somebody had chosen among the others, and so was off for them (`later` in engine/abilities.js): off in all four
//     its other fields       stay: how it looks, its size, which drawing it walks, sleeps or fights with ("plays"). "activity" counts for nothing
//                            since there are modes
//   in the files of what was drawn: an animation that isn't picked in the drawing it belongs to, whatever its switch says, or is off in its own
//                            file while no switch has it on: off in all four
//   weather.often, .piles, .balls, .atYou, .bottom, .overFull, .started, .more, .once, .hinted       stay, and count as before: how it snows, and when
//   mode, mode.<id>          stay, and count as before: which mode it is
//   activity, together       stay, and count for nothing since there are modes. So do gatherings and the <id>.color, … of very old versions
//   onScreen, language, gods.wins, files.…, panel.…, desktop.…       stay: none of them is a switch of something a companion does
//   modes.…                  kept. Where there is a word about the same thing already, the one from before counts: that was in force until now

import { ability, importMoves } from '../engine/abilities.js';
import { EVENTS, attackMoves, attackStyle, can, canByDefault, hasSwitch } from '../engine/catalog.js';
import { bytesIn, readKept } from '../engine/made-file.js';
import { isMadeId } from '../engine/made-name.js';
import { MODE_EVENTS, MODE_SIZES, aboutName, known as isKnown, nameOf } from '../engine/mode-names.js';
import { order as MODES } from '../engine/modes.js';
import { applyPlan } from '../engine/plans.js';
import { isSwitched } from '../engine/play-moments.js';
import { sceneId } from '../engine/play-pictures.js';
import { SAVED_MODES, modesCount, withTick } from '../engine/saved-modes.js';
import { newSwitches } from '../engine/settings.js';

const COMPANION = 'companion.', OF = `${SAVED_MODES}of.`, TAKEN = `${SAVED_MODES}taken`, FOR_EVERYONE = ['events', 'weather', 'weather.calm', 'pointer.calm'];
const LOUDER = ['lively', 'wild'], BUT_AMBIENT = ['relaxed', ...LOUDER];
// The sizes that are on in the calmer two until somebody switches them. (In the other two all of them are.)
const GIVEN_SIZES = { ambient: ['calm'], relaxed: ['calm', 'playful'] };
function isSizeOn(old, mode, size) {
  const saved = own(recordIn(own(old, SAVED_MODES + mode))?.on, size);
  return typeof saved === 'boolean' ? saved : own(GIVEN_SIZES, mode)?.includes(size) ?? true;
}
const MOST = 16 * 1024;                                        // bytes: the app takes no longer text (MAX_VALUE in src-tauri/src/settings.rs)

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function recordIn(text) {
  try {
    const all = JSON.parse(text);
    return isRecord(all) ? all : null;
  } catch { return null; }
}
const own = (all, key) => (Object.hasOwn(all ?? {}, key) ? all[key] : undefined);
// (Any word can be a key in a setting, also one that every object has.)
const table = (entries = []) => Object.assign(Object.create(null), Object.fromEntries(entries));
const companionsIn = old => Object.keys(old).filter(key => key.startsWith(COMPANION)).map(key => key.slice(COMPANION.length));
function switchesIn(old, id) {
  const does = recordIn(own(old, COMPANION + id))?.does;
  return isRecord(does) ? does : {};
}

// ---------- for everyone ----------
// { <mode>: { <event>: true or false } }
function switchesForAll(old, left) {
  const on = Object.fromEntries(MODES.map(mode => [mode, table()]));
  const set = (modes, name, is) => { for (const mode of modes) on[mode][name] = is; };
  for (const [event, is] of Object.entries(recordIn(own(old, 'events')) ?? {})) {
    // (Snow, naps and the sizes have no switch here. Under their names it would be another one.)
    const isOurs = Object.hasOwn(EVENTS, event), isLater = event && !isOurs && ![...MODE_EVENTS, ...MODE_SIZES].includes(event);
    if (is === false && (isOurs || isLater)) set(MODES, event, false);
    else if (is === true && event === 'evil') set(LOUDER, event, true);
    else if (is !== true || !isOurs) left.push({ key: 'events', name: event });
  }
  // (A word that only a later version knows was no snow here, and the pointer was left alone. '' is no choice.)
  const { weather, 'weather.calm': calm, 'pointer.calm': pointer } = old;
  if (weather) set(weather === 'snow' ? BUT_AMBIENT : MODES, 'snow', weather === 'snow');
  if (calm) on.ambient.snow = calm === 'snow';
  if (pointer && on.ambient.pointer !== false) on.ambient.pointer = pointer === 'on';
  return on;
}

// ---------- of one companion ----------
// One that has nothing but this. It stands in for a design that can't be had, and for one that hasn't got this any more: what was chosen
// for it says enough about what that is.
function onlyWith(companion, id) {
  const kind = ['idle', 'travel'].find(one => isKnown(`${one}:${id}`)), [what, style] = id.split('.');
  return { id: companion, body: {}, bed: true, babies: {}, moves: { ...(kind && { [kind]: [id] }), ...(what === 'attack' && { attack: style }) } };
}
// What something is called from now on that had this id in a companion's settings. A name nobody knows stays as it is, and a later version
// can still tell what it was. (None of those has a colon, or it would be the name of something else here: null.)
const nameFor = (design, companion, id) => (design && nameOf(design, { id })) ?? nameOf(onlyWith(companion, id), { id }) ?? (id.includes(':') ? null : id);

const styleOf = id => (id.startsWith('attack.') ? id.split('.')[1] : null);
const stylesIn = does => [...new Set(Object.keys(does).map(styleOf).filter(Boolean))];
// The attacks that are off because somebody chose among the others before these came. (catalog.js knows which, and newSwitches which choices count.)
function heldBack(design, does) {
  const me = { design, does: newSwitches({ design, chosen: { does: {} } }, does) };
  return attackMoves(design).map(({ id }) => id).filter(id => canByDefault(design, id) && !can(me, id));
}

// What counts for nothing today, whatever is saved for it: what has no switch (the only attack somebody has is none of several, either), and
// what the design rules out.
function countsForNothing(design, id) {
  const moves = ability(styleOf(id))?.moves, isOnlyAttack = moves?.length === 1 && id === `attack.${styleOf(id)}.${moves[0].id}`;
  return !hasSwitch(id) || isOnlyAttack || !!design?.moves?.no?.includes(id);
}

// Its ticks, [{ mode, name, on, loss }], the oldest choice first. loss: how much somebody would miss it, if there isn't room for all.
// isOn: whether a size is on in a mode.
function ticksOf(companion, does, { design, drawn = {}, isOn }, leave) {
  const ticks = new Map(), inFile = new Set();
  // (Two of them can be one thing now, and a drawn one can have a switch in two places: off in one of them is off.)
  const tick = (id, on) => {
    const name = nameFor(design, companion, id);
    if (name) ticks.set(name, on && ticks.get(name) !== false); else leave(id);
    return name;
  };
  for (const [id, on] of Object.entries(does)) if (typeof on === 'boolean' && !countsForNothing(design, id)) tick(id, on); else leave(id);
  for (const style of stylesIn(does)) {
    const its = design && attackStyle(design) === style ? design : onlyWith(companion, `attack.${style}`);
    for (const id of heldBack(its, does)) tick(id, false);
  }
  // (A file only says how its animation starts: a switch of somebody's own counts more. But one that isn't picked in the drawing it belongs to
  // isn't in the design of that, so it never came, whatever its switch says. Those with things in them have files of their own, and no picks.)
  const isOnByHand = id => ticks.get(nameFor(design, companion, id));
  const isUnpicked = (id, on) => !!design && isMadeId(companion) && isMadeId(id) && on !== 'picked' && !design.plays?.some(play => play.id === id);
  for (const [id, on] of Object.entries(drawn)) if (isUnpicked(id, on) || (!on && !isOnByHand(id))) inFile.add(tick(id, false));

  return [...ticks].flatMap(([name, on]) => {
    const id = name.slice(name.indexOf(':') + 1), its = design && aboutName(design, name), about = its ?? aboutName(onlyWith(companion, id), name);
    const isDrawn = name.startsWith('play:'), isGone = isDrawn ? !Object.hasOwn(drawn, id) && !its : design ? its === undefined : isKnown(name) === false;
    const isOver = mode => about?.bySize && !isOn(mode, about.size);    // (its size is off there)
    const lossOf = mode => (inFile.has(name) ? 0 : isGone ? 1 : on ? 3 : isOver(mode) ? 2 : 4);
    return MODES.filter(mode => !on || LOUDER.includes(mode) || (about && !isOver(mode))).map(mode => ({ mode, name, on, loss: lossOf(mode) }));
  });
}

// ---------- the texts ----------
// What stands there already. None of it has counted yet. What of it can't be read counts as not there, each part by itself.
function readable(text, parts) {
  const all = recordIn(text) ?? {}, sound = Object.entries(all).filter(([part, its]) => !parts.includes(part) || isRecord(its));
  if (!sound.length) return null;
  return sound.length === Object.keys(all).length ? text : JSON.stringify(Object.fromEntries(sound));
}
// The text with these ticks in it, [{ part, name, on, loss }]. Where that gets too long it goes without those that are missed least, the
// oldest first: what its own file says all the same, then what there is no more, then what is off by its size anyway, and only then a choice.
function withThese(text, ticks) {
  const put = (all, { part, name, on }) => withTick(all, part, name, on), missing = ticks.filter(tick => put(text, tick) !== text);
  const least = [...missing].sort((a, b) => a.loss - b.loss), without = new Set();
  for (;;) {
    const next = missing.filter(tick => !without.has(tick)).reduce(put, text);
    let over = bytesIn(next ?? '') - MOST;
    if (over <= 0 || without.size === least.length) return { text: next, lost: [...without] };
    for (const tick of least.slice(without.size)) {
      if (over <= 0) break;
      without.add(tick);
      over -= bytesIn(`${JSON.stringify(tick.name)}:${tick.on},`);
    }
  }
}

// The same. (The app never took one that is too long by itself, and wouldn't now: that one can't stay.)
function withAll(text, ticks) {
  if (bytesIn(text ?? '') <= MOST) return withThese(text, ticks);
  const { text: alone, lost } = withThese(null, ticks);
  return { text: alone, lost: [{ name: null }, ...lost] };
}

export function takenOver(old, { designs = {}, drawn = {} } = {}) {
  const now = {}, lost = [], left = [], waits = [];
  function write(key, ticks) {
    if (!ticks.length) return;
    const before = own(old, key) ?? null, sound = before === null ? null : readable(before, ticks.map(({ part }) => part)), all = withAll(sound, ticks);
    if (all.text !== before) now[key] = all.text;
    if (sound !== before) left.push({ key, name: null });
    lost.push(...all.lost.map(({ mode, name, on }) => ({ key, mode, name, on })));
  }
  for (const key of ['events', ...companionsIn(old).map(id => COMPANION + id)]) if (Object.hasOwn(old, key) && !recordIn(old[key])) left.push({ key, name: null });
  for (const [mode, switches] of Object.entries(switchesForAll(old, left))) {
    write(SAVED_MODES + mode, Object.entries(switches).map(([name, on]) => ({ part: 'on', mode, name, on, loss: MODE_EVENTS.includes(name) ? 4 : 1 })));
  }
  for (const id of new Set([...companionsIn(old), ...Object.keys(drawn)])) {
    const does = switchesIn(old, id), design = own(designs, id);
    // (Nobody has looked for it yet, or the attacks it has are still on their way.)
    const isMissing = design === undefined && Object.keys(does).some(hasSwitch);
    const isLoading = !!design && Object.keys(does).some(one => styleOf(one) === attackStyle(design) && isKnown(one.replace('.', ':')) === null);
    if (isMissing || isLoading) { waits.push(id); continue; }
    write(OF + id, ticksOf(id, does, { design, drawn: own(drawn, id), isOn: (mode, size) => isSizeOn(old, mode, size) }, name => left.push({ key: COMPANION + id, name })).map(tick => ({ part: tick.mode, ...tick })));
  }
  return waits.length ? { now: null, lost: [], left, waits } : { now, lost, left, waits };
}

// ---------- doing it ----------
// Everything that is known of whoever is here, or was deleted and can be brought back, and whether that is all of it. Rejects when one of the
// lists can't be had.
async function whatIsKnown({ made, deleted }, runtime, old) {
  await made?.ready;
  const noList = made?.problems().find(({ id }) => id === null);
  if (noList) throw noList.error ?? new Error('There is no list of what was made.');
  const designs = table(Object.entries(runtime.inspect.all).map(([id, { design }]) => [id, design])), drawn = table();
  // (Of two with one id the first counts: what is here goes before what was deleted, and of that the newest.)
  const add = (all, id, what) => { if (!Object.hasOwn(all, id)) all[id] = what; };
  const draw = (companion, id, on) => { add(drawn, companion, table()); add(drawn[companion], id, on); };
  const here = ['companion', 'companion-animation', 'companion-scene'].flatMap(kind => (made?.all(kind) ?? []).map(id => made.file(id)));
  const { all: bin = [], more = false } = await deleted?.() ?? {}, gone = bin.map(({ id, text }) => readKept(text, { id, source: true }));
  for (const { kind, problem, design, source, play, scene, for: whose } of [...here, ...gone]) {
    if (problem) continue;
    if (kind === 'companion') {
      add(designs, design.id, applyPlan(design));
      for (const { id, as } of source?.plays ?? []) if (isSwitched(as)) draw(design.id, id, [source.picks?.[as] ?? []].flat().includes(id) && 'picked');
    } else if (kind === 'companion-animation' && isSwitched(play.as)) draw(whose, play.id, true);     // (its switch is among the companion's)
    else if (kind === 'companion-scene') draw(whose, sceneId(scene.id), !scene.off);
  }
  const styles = new Set();
  for (const id of companionsIn(old)) {
    add(designs, id, null);
    for (const style of stylesIn(switchesIn(old, id))) styles.add(style);
  }
  // Which attacks came later only their ability says. (One that can't be had is in no version any more, or its companion waits.)
  await Promise.all([...styles].filter(style => /^[a-z]\w*$/i.test(style)).map(attack => importMoves([{ moves: { attack } }]).catch(() => {})));
  return { designs, drawn, isAll: !more };
}

export async function takeOver(host, runtime) {
  const { modes } = host;
  if (!modes?.change) return null;
  try {
    for (let isAgain = false; ; isAgain = true) {
      const { is, rev } = modes.saved();
      if (modesCount(is, true)) return null;
      const old = { ...await host.settings(), ...is }, known = await whatIsKnown(host, runtime, old), { now, waits, ...told } = takenOver(old, known);
      if (!known.isAll) return { ok: false, why: 'waits', waits, lost: [], left: [] };
      if (!now) return { ok: false, why: 'waits', waits, ...told };
      // (All that was looked at is in `was`, also what wasn't there.)
      const read = [...FOR_EVERYONE, ...Object.keys(known.designs).map(id => COMPANION + id), ...Object.keys(now), TAKEN];
      const { ok, why } = await modes.change({ was: Object.fromEntries(read.map(key => [key, own(old, key) ?? null])), now: { ...now, [TAKEN]: '1' }, rev });
      if (why !== 'conflict' || isAgain) return { ok, why, ...told };
    }
  } catch (error) {
    return { ok: false, why: 'failed', error, lost: [], left: [] };
  }
}
