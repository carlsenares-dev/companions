// A place for keepThings. Only the current companion is edited. The editor's
// palette belongs to the visit, even when another window has reused a letter.
import { withoutPlays } from '../engine/lay-plays.js';
import { isMadeId, markOf, newMadeId, validAnimationPicture } from '../engine/made-file.js';
import { MADE_DEFAULTS } from '../engine/made-moves.js';
import { MOMENTS, isSwitched } from '../engine/play-moments.js';
import { cleanName, newColorName } from '../engine/made-name.js';
import { MOST, mayPick, same } from '../engine/made-source.js';
import { LIMBS } from '../engine/own-file.js';
import { t } from '../ui/strings.js';
import { choicesOf, switchOf } from './choices.js';
import { refuse } from './companions.js';
import { build } from './plans/free.js';
import { joinPlay, limbsOf } from './join-plays.js';
import { drawingMarks } from './drawing-marks.js';
import { lettersPlayed, lettersUsed, pickMove, pickPlay, playToOpen, removePlay, renamePlay } from './source.js';

const find = (source, id) => source?.plays?.find(one => one.id === id);
const subset = (object, keys) => Object.fromEntries([...keys].filter(k => Object.hasOwn(object ?? {}, k)).map(k => [k, object[k]]));
const has = (source, play) => [source.picks[play.as]].flat().includes(play.id);
const slotsOf = (picks, id) => Object.keys(picks).filter(as => [picks[as]].flat().includes(id));
const occupied = (source, id) => find(source, id) || source.skins?.some(one => one.id === id) || slotsOf(source.picks, id).length;
const full = () => refuse('too-big', 'failed', 'made.draft.no.');
// removePlay tidies the palette of a drawing. A page press
// must also leave any unused colors that came in with the companion.
function spare(source) {
  const drawn = lettersUsed(source), used = lettersPlayed(source.plays, source.follows);
  return Object.keys(source.colors).filter(ch => !drawn.has(ch) && !used.has(ch));
}
function withSpare(source, next) {
  const left = spare(source);
  if (!left.length) return next;
  const names = { ...next.names, ...subset(source.names, left) };
  return { ...next, colors: { ...next.colors, ...subset(source.colors, left) }, ...(Object.keys(names).length && { names }) };
}

// Count goal letters too. The raw connections include sleeping limbs which
// playToOpen intentionally leaves out of its preview.
function picture({ colors, names, follows }, play, limbs) {
  const used = lettersPlayed([play]), needed = lettersPlayed([play], follows), links = subset(follows, used);
  return { play, colors: subset(colors, needed), names: subset(names, needed), follows: links, limbs: subset(limbs, Object.values(links)) };
}
function snapshot(source, play, design = build(source).design) {
  return play ? picture(source, play, limbsOf(source, design)) : null;
}
function beginning(id, source, play, design) {
  const data = snapshot(source, play, design);
  return { plan: 'animation', by: 2, for: id, id: play.id, ...data, start: markOf(data), choices: source.picks, pointer: !!source.pointerOn };
}

function status(source, id) {
  const play = find(source, id), on = !!play && has(source, play);
  const shown = play && (on ? source : pickPlay(source, id));
  const why = shown && build(shown).plays?.find(one => one.id === id)?.why;
  return { on, why: why ?? null, pushed: [] };
}

// What the page saw is a source, never just a revision. A different choice
// elsewhere doesn't invalidate this press. Absence and [] are distinct.
const unchanged = (a, b, slots) => same(subset(a.picks, slots), subset(b.picks, slots))
  && (!slots.includes('pointer') || a.pointerOn === b.pointerOn);
const listAt = (source, as) => source.picks[as] ?? MADE_DEFAULTS[source.kind][as] ?? [];
const ids = source => (source.plays ?? []).map(one => one.id);
const permutation = (a, b) => Array.isArray(b) && same([...a].sort(), [...b].sort());

function pageEdit(source, seen, op) {
  const { action, one, as, value, fresh } = op;
  const was = find(seen, one), play = find(source, one);
  const changed = () => refuse('changed');
  if (action === 'restore') return putBack(source, op);
  if (!seen) return changed();
  if (action === 'pointer') {
    if (typeof value !== 'boolean' || !unchanged(source, seen, ['pointer'])) return changed();
    const { pointerOn, ...rest } = source;
    return { source: value ? { ...rest, pointerOn: true } : rest, switchTo: value };
  }
  if (action === 'order' && as === 'plays') {
    if (!same(ids(source), ids(seen)) || !permutation(ids(source), value)) return changed();
    return { source: { ...source, plays: value.map(id => find(source, id)) } };
  }
  if (action === 'pick' || action === 'order') {
    if (!MOMENTS.includes(as) || !unchanged(source, seen, [as])) return changed();
    if (action === 'order' && (!isSwitched(as) || !same(listAt(source, as), listAt(seen, as)) || !permutation(listAt(source, as), value))) return changed();
    if (isMadeId(value) && (find(seen, value)?.as !== as || find(source, value)?.as !== as)) return changed();
    const next = pickMove(source, as, value);
    if (!same(next.picks[as] ?? null, value)) return changed();
    return { source: next, one: Array.isArray(value) ? undefined : value, ...(as === 'pointer' && isMadeId(value) && { switchTo: true }) };
  }
  if (action === 'turn') {
    const moment = as ?? was?.as;
    if (typeof value !== 'boolean' || !isSwitched(moment) || !unchanged(source, seen, [moment])) return changed();
    if (isMadeId(one) ? play?.as !== moment || was?.as !== moment : !mayPick(moment, one)) return changed();
    const list = listAt(source, moment);
    if (!same(list, listAt(seen, moment))) return changed();
    const wanted = value ? [...new Set([...list, one])] : list.filter(id => id !== one);
    const next = pickMove(source, moment, wanted);
    if (!same(next.picks[moment], wanted)) return { refused: { code: 'twelve', text: t('editor.twelve') } };
    return { source: next, one, ...(value && { enable: isMadeId(one) ? switchOf(op.owner, one) : 'does:' + one }) };
  }
  if (!play || !was) return changed();
  if (action === 'rename') {
    if (play.name !== was.name || !cleanName(value)) return changed();
    return { source: renamePlay(source, one, value), one };
  }
  const saved = snapshot(source, play);
  if (!same(saved, snapshot(seen, was))) return changed();
  if (action === 'copy') {
    if ((value !== undefined && typeof value !== 'string') || occupied(source, fresh)) return changed();
    const copy = { ...play, id: fresh, name: cleanName(value ?? '') || play.name };
    if (source.plays.length >= MOST.plays) return full();
    return { source: { ...source, plays: [...source.plays, copy] }, one: fresh };
  }
  const slots = [...new Set([...slotsOf(source.picks, one), ...slotsOf(seen.picks, one)])];
  if (!unchanged(source, seen, slots)) return changed();
  const next = withSpare(source, removePlay(source, one));
  return { source: next, one, undo: { for: op.owner, saved, order: ids(source), slots, left: drawingMarks(next),
    before: subset(source.picks, slots), after: subset(next.picks, slots), pointer: !!source.pointerOn } };
}

// Only the very same drawing can take the original letters verbatim,
// including a nameless palette and sleeping connections.
function returned(source, { saved, left }, one) {
  if (!same(drawingMarks(source), left)) return joinPlay(source, saved, one, false);
  return { ...source, plays: [...source.plays ?? [], { ...saved.play, id: one }], colors: { ...source.colors, ...saved.colors },
    ...(Object.keys(saved.names).length && { names: { ...source.names, ...saved.names } }),
    ...(Object.keys(saved.follows).length && { follows: { ...source.follows, ...saved.follows } }) };
}

function putBack(source, { undo, owner, fresh }) {
  if (!undo || undo.for !== owner || !undo.saved || !validAnimationPicture(undo.saved) || !Array.isArray(undo.slots) || !Array.isArray(undo.order)) return refuse('gone');
  const { saved, order, slots, before, after, pointer } = undo, id = saved.play.id;
  const collision = occupied(source, id), one = collision ? fresh : id;
  const apart = !!collision || !same(subset(source.picks, slots), after)
    || (slots.includes('pointer') && pointer !== !!source.pointerOn);
  if (occupied(source, one)) return refuse('changed');
  const next = returned(source, undo, one);
  if (!next) return full();
  const picks = { ...next.picks };
  if (!apart) Object.assign(picks, before);
  const plays = next.plays.filter(p => p.id !== one), following = order.slice(order.indexOf(id) + 1);
  const index = plays.findIndex(p => following.includes(p.id));
  plays.splice(index < 0 ? plays.length : index, 0, find(next, one));
  return { source: { ...next, plays, picks }, one, apart };
}

// Chain rapid presses from one display. Replay only our own successful
// changes on that display. A concurrent change elsewhere is still unseen.
function pageChanges(made, choices) {
  const tails = new Map();
  const pointerOf = owner => choices.valueOf(owner, 'does:pointer');
  return (owner, operation, options = {}) => {
    const source = isMadeId(owner) && made.drawing(owner)?.source;
    if (!source) return refuse('gone');
    if (!options || typeof options !== 'object') return refuse('changed');
    const { seen = source, pointerSwitch = pointerOf(owner) } = options;
    const previous = tails.get(owner), op = { ...operation, owner, fresh: newMadeId() };
    const number = choices.press(owner), item = { seen };
    item.done = (async () => {
      await previous?.done;
      const expected = item.expected = previous && previous.seen === seen ? previous.expected : seen;
      const pointer = item.pointer = previous && previous.seen === seen ? previous.pointer : pointerSwitch;
      let edit;
      const done = await made.changeActs(owner, source => {
        edit = pageEdit(source, expected, op);
        if (edit.switchTo !== undefined && pointerOf(owner) !== pointer) return refuse('changed');
        return edit;
      });
      if (done.refused) return done;
      if (expected) item.expected = pageEdit(expected, expected, op).source ?? expected;
      const { source, one, undo, apart, switchTo, enable } = edit;
      if (enable && !choices.valueOf(owner, enable)) {
        const how = await choices.choose(owner, number, [[enable, true]]);
        if (how?.[enable] !== 'saved') return refuse('not-picked', 'failed', 'made.play.no.');
      }
      if (switchTo !== undefined) {
        const how = await choices.choose(owner, number, () => {
          const now = made.drawing(owner)?.source;
          return now && unchanged(now, source, ['pointer']) ? [['does:pointer', switchTo]] : [];
        });
        if (how?.['does:pointer'] !== 'saved') return refuse('not-picked', 'failed', 'made.play.no.');
        item.pointer = switchTo;
      }
      return { id: one === undefined ? owner : one, ...(one && (isMadeId(one) ? status(source, one) : { on: op.action !== 'turn' || op.value })), ...(undo && { undo }),
        ...(apart && { became: 'as-new', text: t('made.play.no.backOff') }) };
    })().finally(() => { if (tails.get(owner) === item) tails.delete(owner); });
    tails.set(owner, item);
    return item.done;
  };
}

export function animationsInDrawing({ made, files, runtime }) {
  const sourceOf = id => made.drawing(id)?.source, choices = choicesOf(runtime);
  const visits = new Map(), key = (id, one) => id + ' ' + one;
  const whose = () => files.all('companion').filter(sourceOf);
  const designOf = id => files.kept(id)?.design;
  function all(id) {
    const now = made.drawing(id);
    return (now?.source?.plays ?? []).map(play => ({
      thing: beginning(id, now.source, play, designOf(id)), kept: now.kept, locked: now.locked, on: now.kept.rev,
    }));
  }
  function editor(id, design, { id: one, thing, name }, { as, from }) {
    const source = sourceOf(id), data = thing ?? from;
    const shown = data ? joinPlay(source, data, one, false) : source;
    if (!shown) return null;
    const options = playToOpen(shown, design, data ? one : null);
    const start = thing ?? { start: null, choices: source.picks, pointer: !!source.pointerOn };
    visits.set(key(id, one), { source: shown, start, limbs: limbsOf(shown, design), names: new Map() });
    return { ...options, id: one, name, ...(as && { as }), ...(options.play && { play: { ...options.play, name } }) };
  }
  function step(id, { play, colors, follows }, opened = play.id) {
    const visit = visits.get(key(id, play.id)) ?? visits.get(key(id, opened));
    if (visit && opened !== play.id) visits.set(key(id, play.id), visit);
    if (!visit) throw new Error('Open the animation before changing it.');
    const { source, start, limbs, names } = visit, links = {}, named = {}, palette = { ...colors };
    for (const ch of lettersPlayed([play])) {
      const was = source.follows?.[ch], goal = follows?.[ch] ?? (LIMBS.includes(was) && source.colors[ch] === colors[ch] ? was : null);
      if (LIMBS.includes(goal) || Object.hasOwn(source.colors, goal)) {
        links[ch] = goal;
        if (!LIMBS.includes(goal)) palette[goal] ??= source.colors[goal];
      }
    }
    for (const ch of lettersPlayed([play], links)) {
      if (source.colors[ch] === palette[ch]) {
        if (source.names?.[ch]) named[ch] = source.names[ch];
      } else {
        const k = ch + palette[ch];
        if (!names.has(k)) names.set(k, newColorName());
        named[ch] = names.get(k);
      }
    }
    const data = picture({ colors: palette, names: named, follows: links }, play, limbs);
    const { pending } = start;
    return { plan: 'animation', by: 2, for: id, id: play.id, ...data, start: start.start, choices: start.choices,
      pointer: start.pointer, ...(pending && { pending }) };
  }

  function proof(work) {
    const { for: id, pending } = work;
    const now = made.drawing(id), source = now?.source;
    if (!pending || !source || now.locked || pending.input !== markOf(picture(work, work.play, work.limbs))) return null;
    const { result, slots, picks, pointer, enable } = pending;
    if (!same(snapshot(source, find(source, result.play.id)), result) || !same(subset(source.picks, slots), picks)
        || (pointer !== null && pointer !== !!source.pointerOn) || (enable && (!runtime.inspect.all[id] || choices.saving().includes(id) || choices.valueOf(id, 'does:pointer') !== true))) return null;
    return now.kept;
  }

  function plan(source, work, press) {
    const { play, start, pending, choices: before } = work;
    const previous = pending?.result, current = find(source, play.id);
    const already = previous && same(snapshot(source, find(source, previous.play.id)), previous);
    const input = picture(work, play, work.limbs);
    const exact = pending && ((already && (pending.input === markOf(input)
      || same(previous, { ...input, play: { ...play, id: previous.play.id } }))) || (current && same(snapshot(source, current), input)));
    const slots = new Set([play.as, ...slotsOf(before, play.id), ...slotsOf(source.picks, play.id)]);
    const changed = (current ? markOf(snapshot(source, current)) : null) !== start ||
      !same(subset(before, slots), subset(source.picks, slots)) || (slots.has('pointer') && work.pointer !== !!source.pointerOn);
    const retryNew = pending && start === null && !current && !find(source, previous.play.id);
    const continued = already && same(subset(source.picks, pending.slots), pending.picks)
      && (pending.pointer === null || pending.pointer === !!source.pointerOn);
    const replaced = previous && !already && find(source, previous.play.id) && previous.play.id !== play.id;
    const apart = !exact && (already ? !continued : !!replaced || (changed && !retryNew));
    const id = apart ? newMadeId() : already ? previous.play.id : retryNew ? newMadeId() : play.id;
    if (!exact && !current && occupied(source, id)) return refuse('changed');
    const next = exact ? pickPlay(source, id) : joinPlay(source, work, id, !apart);
    if (!next) return full();
    for (const as of slotsOf(next.picks, id)) slots.add(as);
    const result = snapshot(next, find(next, id)), enable = !apart && play.as === 'pointer';
    const intent = { press, input: markOf(input), result, slots: [...slots], picks: subset(next.picks, slots), pointer: slots.has('pointer') ? !!next.pointerOn : null, enable };
    return { source: next, intent, apart };
  }

  async function publish(work, pressed, record) {
    const id = work.for, press = newMadeId();
    let attempt;
    const done = await made.changeActs(id, source => {
      attempt = plan(source, work, press);
      if (attempt.refused) return attempt;
      return { source: attempt.source, async beforeWrite() {
        const failed = await record(attempt.intent);
        const visit = visits.get(key(id, work.id));
        if (!failed && visit) visit.start = { ...work, pending: attempt.intent };
        return failed;
      } };
    });
    if (done.refused) return done;
    const { intent, apart } = attempt, destination = intent.result.play.id;
    if (intent.enable) {
      const how = await choices.choose(id, pressed.number, () => sourceOf(id)?.picks.pointer === destination ? [['does:pointer', true]] : []);
      if (how?.['does:pointer'] === 'refused') return refuse('not-picked', 'failed', 'made.play.no.');
    }
    if (!proof({ ...work, pending: intent })) return refuse('changed');
    const visit = visits.get(key(id, work.id));
    if (visit) visit.start = beginning(id, attempt.source, intent.result.play, designOf(id));
    const how = status(attempt.source, destination);
    return { destination, ...how, became: apart ? 'as-new' : 'kept',
      ...(!apart && !how.on && { says: 'twelve' }),
      ...(apart && { from: work.id, text: t('made.play.no.beside') }) };
  }

  return {
    ready: files.ready, isFor: isMadeId, whose, all, on: files.on, prepare: () => {}, canHave: id => !!sourceOf(id),
    nameOf: id => made.nameOf(id), bare: id => designOf(id) && withoutPlays(designOf(id)),
    isFree: one => !whose().some(id => occupied(sourceOf(id), one)), get: (id, one) => all(id).find(row => row.thing.id === one),
    fullTrip(id, one) {
      const source = sourceOf(id);
      return !!source && listAt(source, 'travel').filter(it => it !== one).length >= MOST.idle;
    },
    noMore: id => sourceOf(id)?.plays?.length >= MOST.plays ? full().refused : null,
    editor, step, proof, publish, change: pageChanges(made, choices),
    before(id, out) {
      const result = plan(sourceOf(id), step(id, out), newMadeId());
      return result.refused ? result : { id: out.play.id, ...status(result.source, result.intent.result.play.id) };
    },
    byItself(id, data) {
      const source = sourceOf(id);
      if (!data) return { design: withoutPlays(designOf(id)), why: null };
      if (!validAnimationPicture(data)) return { design: null, why: 'gone' };
      const next = joinPlay(source, data, data.play.id, true);
      if (!next) return { design: null, why: 'room' };
      const built = build({ ...next, plays: [find(next, data.play.id)] });
      return { design: built.design, why: built.plays?.[0]?.why ?? null };
    },
    list(id, drafts) {
      const source = sourceOf(id);
      const animations = all(id).map(({ thing: { play }, locked }) => {
        const draft = drafts.get(play.id);
        drafts.delete(play.id);
        const { on, why } = status(source, play.id);
        return { id: play.id, name: play.name, as: play.as, on, rests: why, notIn: [], draft: !!draft, locked: !!(locked || draft?.locked) };
      });
      return { seen: source, pointerSwitch: runtime.inspect.all[id] ? choices.valueOf(id, 'does:pointer') : null, animations, drafts: [...drafts].map(([one, { name, source, locked }]) =>
        ({ id: one, name: name ?? source?.play.name, as: source?.play.as, locked, animation: source })), missing: [] };
    },
  };
}
