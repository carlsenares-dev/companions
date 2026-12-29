// A companion somebody drew, its animations and its page, by chance: in two windows somebody draws, uses, chooses, switches off, calls things
// something else, copies, deletes, puts back, brings back from “Recently deleted” and puts in another order, with the pixel editor and editors of
// animations open, and the companion itself is deleted and brought back, while the host holds what it's asked to write, refuses it, or does it and
// never answers. A window can be closed at any moment. What has to hold is in actions-outside.test.mjs, and only that is looked at:
//   - each write of a companion is held against what was pressed in that window and hasn't been answered yet: it does that one thing
//   - in the end, after a start, every state that was answered as kept is there, or one that somebody made of it; nothing deleted is back,
//     and nothing is there twice, unless somebody pressed for it. What was deleted is in “Recently deleted”
//   - as long as the drawing is the very same, the pictures go along with its colors as before. In each second and third sequence the companion is from before
//     colors had names, all of it or only its drawing
//
//   node --test tools/actions-chance-outside.test.mjs                  some sequences: half a minute
//   ACTION_RUNS=1000 node --test tools/actions-chance-outside.test.mjs     so many (ACTION_START: the first one's number, ACTION_TRACE=1: what happened)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { quietly, refusal } from './lib/skin-hosts.mjs';                   // (first: it brings what the engine needs of a page while it loads)
import { animate, BELLY, BODY, bodyOf, choices, differences, done, draw, hatIn, HOSTS, ID, isKept, isOn, listIn, numberOf, OURS, pebble, placesOf, playIn, repainted, same, settle, short, shown, sourceOf, starIn, start, tiesOf, unfinished, unfinishedAnimations, until } from './lib/actions-outside.mjs';
import { drawnIn } from './lib/drawn-sources.mjs';
import { readKept } from '../engine/made-file.js';
import { isSwitched } from '../engine/play-moments.js';
import { changeColor, pickMove, pickPlay, removePlay, renamePlay } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const RUNS = Number(process.env.ACTION_RUNS) || 60, START = Number(process.env.ACTION_START) || 0, TRACE = !!process.env.ACTION_TRACE, MOST = 12;
mock.timers.enable({ apis: ['setTimeout'] });
// (The ids are by chance too: the same ones each time a sequence is played.)
let byId = Math.random;
mock.method(globalThis.crypto, 'getRandomValues', bytes => bytes.map(() => Math.floor(byId() * 256)));

const READY = { walk: [null, 'waddle', 'hop'], sleep: [null, 'sit'], idle: [null, []] }, COLORS = ['#ffa94d', '#8ce99a', '#e599f7', BELLY, BODY];
const sourceIn = text => (text ? readKept(text, { source: true }).source : null), starOfPlay = (source, id) => { const play = source && playIn(source, id); return play ? starIn({ play, colors: source.colors }) : null; };
const withoutSkins = ({ skins, ...rest }) => rest, others = (found, ...mine) => found.filter(what => !mine.some(one => (one instanceof RegExp ? one.test(what) : one === what)));

async function sequence(kind, seed, counts) {
  byId = randomFrom(seedOf(`ids ${seed}`));
  const random = randomFrom(seedOf(`actions ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)], count = what => { counts[what] = (counts[what] ?? 0) + 1; };
  const says = text => { if (TRACE) console.log(text); }, faults = [], fault = text => { if (!faults.includes(text)) { faults.push(text); says(`  !! ${text}`); } };
  const names = ['all', 'none', 'new'][seed % 3];
  byId = randomFrom(seedOf('the companion')); pebble(names); byId = randomFrom(seedOf(`ids ${seed}`));
  const { w, one: first } = await start(kind, pebble(names)), all = [], held = [];
  const calm = { is: false };
  const copies = new Map(), gone = new Set(), dropped = new Set();   // number -> how many more there may be; the ids of deleted animations; numbers somebody threw away for good
  const hands = [];                                            // what an answer gave to put one back with
  let isDeleted = false;                                       // the companion, by a press
  // (The preview keeps one deleted file of an id. What was deleted before that is gone: a known limit in runtime/README.md.)
  const lastDeleted = new Map();
  function drafted(before, after) {
    for (const [id, text] of before) if (!after.has(id)) { if (lastDeleted.has(id)) dropped.add(lastDeleted.get(id)); lastDeleted.set(id, numberOf(text)); }
    for (const [id, text] of after) if (!before.has(id) && lastDeleted.has(id)) { if (lastDeleted.get(id) !== numberOf(text)) dropped.add(lastDeleted.get(id)); lastDeleted.delete(id); }
  }

  // ---------- one window ----------
  function sits(window) {
    const it = { window, name: 'AB'[all.length % 2], body: null, animations: [], pending: new Set(), hangs: false };
    window.hook = async (go, what, [id]) => {
      if (it.window.closed) return new Promise(() => {});          // (a closed window doesn't go on)
      if (what === 'settings.save') return go();
      if (!/\.(save|remove|restore)$/.test(what)) return go();
      const dice = calm.is ? 1 : random();
      if (dice < 0.12) { count('writes held'); await new Promise(release => held.push({ it, release })); } else if (dice < 0.2) { count('writes refused'); says(`  ${it.name}: ${what} refused`); throw refusal('write-failed'); }
      if (it.window.closed) count('written after the window was closed');
      const before = what === 'made.save' ? w.made().get(id) ?? null : null, drafts = kind === 'preview' ? new Map(w.drafts()) : null;
      let answer;
      try { answer = await go(); } catch (error) { if (error?.code === 'changed') count('conflicts'); throw error; }
      if (drafts) drafted(drafts, w.drafts());
      if (id === ID && ['made.remove', 'made.restore'].includes(what)) {
        isDeleted = what === 'made.remove'; count(isDeleted ? 'companions deleted' : 'companions brought back');
        if (![...it.pending].some(({ goes }) => goes === what)) fault(`${it.name}: ${what} of the companion, and nobody pressed for it`);
      }
      if (what === 'made.save' && id) judge(it, id, before, w.made().get(id) ?? null);
      if (dice >= 0.2 && dice < 0.23) { count('answers lost'); says(`  ${it.name}: ${what} done, and no answer`); it.hangs = true; return new Promise(() => {}); }
      return answer;
    };
    all.push(it);
    return it;
  }
  // A write of a companion, held against everything that was pressed there and isn't answered.
  function judge(it, id, before, after) {
    const [was, now] = [before, after].map(sourceIn);
    if (!now) { fault(`${it.name} wrote a file that can't be read`); return; }
    const tries = [...it.pending].flatMap(press => (press.writes ? [[press, press.writes(was, now, id)]] : []));
    if (!tries.length) { if (was && !differences(was, now).length) return; fault(`${it.name} wrote into ${short(id)}, and nothing was pressed: ${was ? differences(was, now) : 'a new one'}`); return; }
    const [press, why] = tries.sort(([, a], [, b]) => a.length - b.length)[0];
    if (why.length) fault(`${it.name}, ${press.what}: ${why.slice(0, 4).join('; ')}`);
    // What its pictures go along with, while the drawing is the very same.
    if (was && same(bodyOf(was), bodyOf(now))) for (const { id: its } of now.plays ?? []) if (playIn(was, its)) {
      count('looked at what goes along');
      if (!same(tiesOf(was).get(its), tiesOf(now).get(its)) && !press.isOther?.(was, its)) fault(`${it.name}, ${press.what}: ${short(its)} doesn’t go along with the same colors`);
    }
    if (was || !why.length) press.wrote?.(was, now, id);
  }
  // What somebody presses. writes(was, now, id): what is wrong with that write of a companion, for this press. wrote: it's
  // written. then(answer): what they know then. goes: the other write of a companion that it may ask for.
  function press(it, what, go, { writes, wrote, then, goes, isOther } = {}) {
    count('presses'); says(`${it.name}: ${what}`);
    const its = { what, writes, wrote, goes, isOther }; it.pending.add(its);
    its.done = Promise.resolve(go()).then(answer => { it.pending.delete(its); says(`  ${it.name}: ${what} -> ${answer?.refused ? `refused (${answer.refused.code})` : answer?.became ?? 'done'}${answer?.became === 'as-new' ? ` ${short(answer.id)}` : ''}`); if (answer?.refused) count(`refused: ${answer.refused.code}`); then?.(answer); return answer; }, error => { it.pending.delete(its); fault(`${what} threw: ${error?.stack ?? error}`); });
  }
  const refusedNow = (it, n, answer) => { if (answer?.refused) (it.refusals ??= new Map()).set(n, isDeleted ? 'deleted' : answer.refused.code); };
  const only = (...may) => (was, now) => (was ? [...others(differences(was, now, { exact: true }), ...may), ...repainted(was, now)] : ['it made a companion']);

  // ---------- what somebody does ----------
  const see = it => { try { const list = listIn(it.window); return list?.seen && it.window.made.drawing(ID) ? list : null; } catch { return null; } };
  const page = {
    choose(it, list) {
      const as = one(['walk', 'sleep', 'idle']), own = isSwitched(as) ? [] : list.seen.plays?.filter(play => play.as === as).map(({ id }) => id) ?? [], value = one([...READY[as], ...own]);
      press(it, `${as} is ${JSON.stringify(value && short(String(value)))}`, () => it.window.animations.pick(ID, as, value, list), { writes: (was, now) => [...only(`choice: ${as}`)(was, now), ...(same(choices(now, as), value) ? [] : [`it's ${JSON.stringify(choices(now, as))}`])] });
    },
    turn(it, list) {
      const own = list.seen.plays?.filter(({ as }) => isSwitched(as)) ?? [], play = own.length && chance(0.8) ? one(own) : null, id = play?.id ?? one(OURS), as = play?.as ?? 'idle', on = play ? chance(0.9) ? !isOn(list.seen, play) : isOn(list.seen, play) : chance(0.5);
      press(it, `${short(id)} ${on ? 'on' : 'off'}`, () => it.window.animations.turn(ID, id, on, play ? list : { ...list, as }), { writes: (was, now) => { const [b, a] = [was, now].map(source => source && (choices(source, as) ?? (as === 'idle' ? OURS : []))); return [...only(`choice: ${as}`)(was, now), ...(was && (a.includes(id) !== on || !same(b.filter(x => x !== id).toSorted(), a.filter(x => x !== id).toSorted())) ? [`it was ${b.map(short)} and is ${a.map(short)}`] : [])]; } });
    },
    order(it, list) {
      const isAll = chance(0.5), ids = isAll ? list.seen.plays?.map(({ id }) => id) ?? [] : [...choices(list.seen, 'idle') ?? []];
      if (ids.length < 2) return;
      const next = ids.map(id => [random(), id]).sort(([a], [b]) => a - b).map(([, id]) => id);
      press(it, `another order ${isAll ? 'of all' : 'now and then'}`, () => it.window.animations.order(ID, isAll ? 'plays' : 'idle', next, list), { writes: (was, now) => [...only(isAll ? 'order' : 'choice: idle')(was, now), ...(!was || isAll || same(choices(was, 'idle').toSorted(), choices(now, 'idle').toSorted()) ? [] : ['others are on now'])] });
    },
    rename(it, list) {
      const play = list.seen.plays?.length ? one(list.seen.plays) : null, name = `Name ${w.next++}`;
      if (play) press(it, `${short(play.id)} is called ${name}`, () => it.window.animations.rename(ID, play.id, name, list), { writes: (was, now) => [...only(`${short(play.id)}: name`)(was, now), ...(playIn(now, play.id)?.name === name ? [] : ['it has another name'])] });
    },
    copy(it, list) {
      const play = list.seen.plays?.length ? one(list.seen.plays) : null;
      if (!play) return;
      const n = starOfPlay(list.seen, play.id), name = `Copy ${w.next++}`;
      press(it, `a copy of ${short(play.id)}`, () => it.window.animations.copy(ID, play.id, name, list), { writes: (was, now) => { const fresh = now.plays?.filter(({ id }) => !was || !playIn(was, id)) ?? []; return [...only(/: new$/)(was, now), ...(fresh.length === 1 && fresh[0].name === name && !isOn(now, fresh[0]) ? [] : ['it isn’t one copy, off'])]; }, wrote: () => { copies.set(n, (copies.get(n) ?? 0) + 1); } });
    },
    remove(it, list) {
      const play = list.seen.plays?.length ? one(list.seen.plays) : null;
      if (play) press(it, `${short(play.id)} deleted`, () => it.window.animations.remove(ID, play.id, list), { writes: (was, now) => [...only(`${short(play.id)}: gone`, /^choice: /)(was, now), ...(!playIn(now, play.id) && same(Object.fromEntries(Object.entries(now.picks).filter(([as]) => as !== play.as)), Object.fromEntries(Object.entries(was.picks).filter(([as, value]) => as !== play.as))) ? [] : ['something else was chosen, too'])],
        wrote: was => { gone.add(play.id); hands.push({ id: play.id, number: starOfPlay(was, play.id), undo: null, was: standing(was, play.id, play.as), on: bodyOf(was), ties: tiesOf(was).get(play.id) }); forget(play.id); }, then: answer => { const hand = hands.findLast(({ id }) => id === play.id); if (answer?.undo && hand) hand.undo = structuredClone(answer.undo); } });
    },
    pointer(it, list) { const on = chance(0.5); press(it, `playing with the pointer ${on ? 'on' : 'off'}`, () => it.window.animations.pointer(ID, on, list), { writes: only('pointer') }); },
  };
  // What was unfinished of it is deleted along, so whoever goes on with that makes one of its own, also when it's back.
  const forget = id => { for (const editor of [a, b].flatMap(({ animations: open }) => open)) if (editor.id === id) editor.began = null; for (const one of w.book.values()) if (one.id === id) one.began = null; };
  // The very one that was deleted, and it's there: its id, its name and what is seen.
  const isThere = (source, id, number) => { const hand = hands.findLast(one => one.id === id && one.number === number), play = source && playIn(source, id); if (!hand || !play) return false; const { choice: _, ...now } = standing(source, id, play.as), { choice: __, ...then } = hand.was; return same(now, then); };
  // Back on the very drawing it was deleted from, it goes along with what it went along with.
  const isTied = (it, now, id, number) => { const hand = hands.findLast(one => one.id === id && one.number === number && same(one.on, bodyOf(now))); if (!hand || !playIn(now, id)) return; count('back, and looked at what goes along'); if (!same(tiesOf(now).get(id), hand.ties)) fault(`${it.name}: ${short(id)} is back and doesn’t go along with the same colors`); };
  // Another one with that number, by a press.
  const oneMore = (source, number) => { if (source?.plays?.some(({ id }) => starOfPlay(source, id) === number)) copies.set(number, (copies.get(number) ?? 0) + 1); };
  // From “Recently deleted”, as the list is now or as this window read it a while ago.
  async function bringBack(it) {
    if (!it.rows?.length || chance(0.6)) { try { it.rows = (await it.window.drafts.deleted()).rows.filter(({ source }) => source?.play); } catch { return; } }
    const row = it.rows.length ? one(it.rows) : null;
    if (!row) return;
    const number = starIn(row.source), isWhole = !!row.source.deleted;
    count(isWhole ? 'brought back from the list' : 'unfinished ones brought back from the list');
    press(it, `${short(row.id)} from the list, ${number}${isWhole ? '' : ', unfinished'}`, () => it.window.drafts.restoreDeleted(structuredClone(row)), { ...(isWhole && { writes: (was, now) => {
      const fresh = now.plays?.filter(({ id }) => !was || !playIn(was, id)) ?? [];
      return [...others(only(/: new$/, /^choice: /)(was, now)), ...(fresh.length === 1 && starOfPlay(now, fresh[0].id) === number && !isOn(now, fresh[0]) ? [] : ['it isn’t that one, off']), ...(isThere(was, row.id, number) ? ['it was there already'] : [])];
    }, wrote: (was, now) => { if (playIn(now, row.id) && !playIn(was, row.id)) gone.delete(row.id); isTied(it, now, row.id, number); oneMore(was, number); } }),
    then: answer => { if (!answer?.refused && !isWhole) oneMore(sourceOf(w), number); } });
  }
  const putBack = it => {
    const hand = one(hands.filter(({ undo }) => undo));
    press(it, `${short(hand.id)} put back`, () => it.window.animations.restore(ID, structuredClone(hand.undo)), { writes: (was, now) => { const fresh = now.plays?.filter(({ id }) => !was || !playIn(was, id)) ?? []; return [...others(only(/: new$/, /^choice: /, 'pointer')(was, now)), ...(fresh.length === 1 && starOfPlay(now, fresh[0].id) === hand.number ? [] : ['it isn’t that one']), ...(isThere(was, hand.id, hand.number) ? ['it was there already'] : [])]; },
      wrote: (was, now) => { if (playIn(now, hand.id) && !playIn(was, hand.id)) gone.delete(hand.id); isTied(it, now, hand.id, hand.number); oneMore(was, hand.number); } });
  };
  // A first Use compares the drawing, including what its colors follow.
  // Restoring also compares the name. A retry counts the choice too.
  function standing(source, id, as) {
    const play = playIn(source, id), choice = isSwitched(as) ? play && isOn(source, play) : choices(source, as), { names = {}, follows = {} } = source;
    const used = play ? [...new Set(play.pictures.flatMap(({ art }) => [...art.join('').replaceAll('.', '')]))] : [];
    return { id, as: play?.as ?? as, choice, ...(play && { name: play.name, shown: shown(source, play), ties: used.map(ch => `${names[ch]} ${follows[ch] === ch ? 'itself' : names[follows[ch]] ?? follows[ch] ?? ''}`).toSorted() }) };
  }
  const pictureOf = ({ name, choice, ...picture }) => picture;
  const animations = {
    async open(it, list) {
      const rows = [...list.seen.plays ?? [], ...list.drafts], of = rows.length && chance(0.65) ? one(rows).id : null, asked = it.window.animations.open(ID, of ? { animation: of } : { as: one(['walk', 'sleep', 'attack', 'idle', 'idle', 'dance']) });
      if (it.isOpening) return;
      it.isOpening = true;
      const opened = await until(asked, 3); it.isOpening = false;
      if (!opened || opened.refused) { says(`${it.name}: ${short(of ?? 'a new one')} can't be opened: ${opened?.refused?.code}`); return; }
      const editor = await animate(it.window, { opened, w, name: opened.editor.name || `Fresh ${w.next}` });
      says(`${it.name}: opens ${short(editor.id)}, ${editor.from}, ${editor.n}`);
      // (A page has one editor for one animation: whoever opens it again has left the other one.)
      for (const older of it.animations.filter(({ id }) => id === editor.id)) { older.stop(); it.animations.splice(it.animations.indexOf(older), 1); }
      // began: what it was when work on it began. null: nobody knows.
      const as = editor.out().play.as, [seen, there] = [list.seen, sourceOf(w)].map(source => source && standing(source, editor.id, as));
      editor.began = editor.from === 'draft' ? w.book.get(editor.n)?.began ?? null : same(seen, there) ? there : null;
      if (editor.from === 'draft' && editor.began?.name && editor.name === there?.name) editor.began = { ...editor.began, name: editor.name };
      // first: what it was opened with. Whatever is kept under its id later, and isn't what this one was made of, is the other window's.
      editor.first = editor.n;
      // isRetry: whether a “Use it” of this work was asked for and never answered as kept.
      editor.isRetry = editor.from === 'draft' && unfinishedAnimations(w).some(draft => draft.of === editor.id && draft.source.pending);
      // on: the drawing it was opened on, as far as that's known.
      const [older, newer] = [list.seen, sourceOf(w)].map(source => source && bodyOf(source));
      editor.on = editor.from === 'draft' ? w.book.get(editor.n)?.on ?? null : same(older, newer) ? newer : null;
      it.animations.push(editor);
      animations.step(it, editor);
    },
    step(it, editor = one(it.animations)) { if (!editor) return; editor.step(); const { n } = editor; Object.assign(w.book.get(n), { began: editor.began, on: editor.on }); press(it, `${short(editor.id)} is ${n} now`, editor.sends, { then: answer => refusedNow(it, n, answer) }); },
    use(it) {
      const editor = one(it.animations);
      if (!editor || editor.isUsing) return;                       // (the button waits for the press before)
      editor.isUsing = true;
      const { n, name } = editor, { as } = editor.out().play, { id } = editor;
      // (What stays unfinished after a “Use it” that was answered is no attempt of this editor any more.)
      const retry = editor.isRetry;
      const usedName = was => !retry && editor.began?.name === name ? playIn(was, id)?.name ?? name : name;
      press(it, `“Use it” of ${short(id)}, ${n}`, editor.presses, { isOther: (was, its) => its === id && !same(editor.on, bodyOf(was)), writes(was, now) {
        if (!was) return ['it made a companion'];
        const mine = now.plays?.filter(play => starOfPlay(now, play.id) === n && (starOfPlay(was, play.id) !== n || !same(play, playIn(was, play.id)))).map(play => play.id) ?? [], found = differences(was, now), it = found.length ? mine.at(-1) : null;
        const its = it ? playIn(now, it) : null, before = it ? playIn(was, it) : null, wrong = [];
        if (!it) { if (others(found, /^choice: /, 'pointer').length) wrong.push(...found); } else if (its.name !== usedName(was) || its.as !== as) wrong.push(`it's ${its.name} for ${its.as}`);
        // (One that somebody else has changed since isn't written over: whatever was there has to be what this one was made of.)
        if (before && starOfPlay(was, it) !== null && !comesFrom(n, starOfPlay(was, it))) wrong.push(`it's written over ${starOfPlay(was, it)}`);
        // (It takes the place of the one it was made of, or is chosen when it's new, as long as nothing of that is another one.)
        // (Nor when the other window has drawn on with the same unfinished one: that is the other's then.)
        const isTheirs = [...w.book].some(([number, one]) => number > editor.first && number !== n && one.id === id && w.sure.has(number) && !comesFrom(n, number)), began = isTheirs ? null : editor.began;
        if (it && began) {
          const last = standing(was, began.id, as);
          const unchanged = retry ? same(last, began) : same(pictureOf(last), pictureOf(began));
          if (unchanged && ((began.name && !before) || !isOn(now, its))) wrong.push(`it went apart, and nothing of ${short(began.id)} was another one`);
        }
        return [...wrong, ...others(found, `${short(it ?? '')}: pictures`, `${short(it ?? '')}: name`, `${short(it ?? '')}: new`, `choice: ${as}`, `choice: ${before?.as}`, 'pointer'), ...repainted(was, now, it ? [it] : [])];
      }, wrote: (was, now) => { const mine = now.plays.findLast(play => starOfPlay(now, play.id) === n && play.name === usedName(was)); if (mine) editor.began = standing(now, mine.id, as); count(unfinished(w).length ? 'animations used beside an unfinished drawing' : 'animations used'); const [fresh] = now.plays?.filter(({ id: its }) => !playIn(was, its)) ?? []; if (fresh) { gone.delete(fresh.id); if (was.plays?.some(({ id: its }) => starOfPlay(was, its) === n)) copies.set(n, (copies.get(n) ?? 0) + 1); } }, then: answer => { editor.isUsing = false; editor.isRetry = !answer || !!answer.refused; if (answer?.became === 'as-new') count('animations gone apart'); } });
    },
    leave(it) { const editor = one(it.animations); if (editor) { it.animations.splice(it.animations.indexOf(editor), 1); editor.stop(); says(`${it.name}: leaves ${short(editor.id)}`); } },
    discard(it) { const editor = one(it.animations); if (editor) { const { id } = editor; it.animations.splice(it.animations.indexOf(editor), 1); press(it, `what is unfinished of ${short(id)} discarded`, () => it.window.animations.discard(ID, id), { then: answer => { if (!answer?.refused) { it.discarded = id; count('discarded'); } } }); } },
    undo(it) { const id = it.discarded; if (id) { it.discarded = null; press(it, `the discarded ${short(id)} back`, () => it.window.animations.undoDiscard(ID, id)); } },
  };
  const comesFrom = (n, was) => { for (let now = n, i = 0; now !== null && now !== undefined && i < 200; now = w.book.get(now)?.from, i++) if (now === was) return true; return false; };
  const drawing = {
    async open(it) {
      if (it.isOpening) return;
      it.isOpening = true;
      const opened = await until(it.window.drafts.open(ID), 3); it.isOpening = false;
      if (!opened || opened.refused) { says(`${it.name}: the drawing can't be opened: ${opened?.refused?.code}`); return; }
      it.body = await draw(it.window, { opened, w });
      // copy: what its animations were when somebody opened it on the companion. isTouched: whether one was changed in the drawing itself since.
      Object.assign(it.body, opened.from === 'companion' ? { copy: opened.source, isTouched: false } : w.book.get(it.body.n)?.began ?? { copy: null, isTouched: true });
      says(`${it.name}: opens the drawing, ${it.body.from}, ${it.body.n}`);
      drawing.step(it);
    },
    step(it) {
      const { body } = it;
      if (chance(0.25)) { const letters = [...drawnIn(body.source)].filter(ch => /^#(?!b1)/.test(body.source.colors[ch])), ch = one(letters), color = one(COLORS); body.does(source => changeColor(source, ch, color)); }
      if (chance(0.15)) {
        const plays = body.source.plays ?? [], play = plays.length ? one(plays) : null;
        const [what, does] = one([['one off or on', source => pickPlay(source, play.id, !isOn(source, play))], ['one called something else', source => renamePlay(source, play.id, `Tab ${w.next++}`)], ['one gone', source => { dropped.add(starOfPlay(source, play.id)); return removePlay(source, play.id); }], ['asleep another way', source => pickMove(source, 'sleep', source.picks.sleep === 'sit' ? null : 'sit')]]);
        if (play) { body.does(does); body.isTouched = true; says(`${it.name}: in the drawing, ${what}`); count('changed in the drawing itself'); }
      }
      body.step();
      w.book.get(body.n).began = { copy: body.copy, isTouched: body.isTouched };
      const { n } = body;
      press(it, `the drawing is ${n} now`, body.sends, { then: answer => refusedNow(it, n, answer) });
    },
    use(it) {
      const { body } = it;
      if (body.isUsing) return;
      body.isUsing = true;
      const { source, n, isTouched, used = 0 } = body, acts = (one, other) => others(differences(one, other, { exact: false }), 'body', 'skins', / pictures$/);
      press(it, `“Use it” of the drawing, ${n}`, body.presses, {
        writes(was, now) {
          const isScreen = same(withoutSkins(now), withoutSkins(source)), { copy } = body, wrong = [];
          if (!was) return isScreen ? [] : ['one of its own that isn’t what was on the screen'];
          if (!same(bodyOf(now), bodyOf(source))) wrong.push('it isn’t the drawing on the screen');
          if (!same(was.skins ?? [], now.skins ?? [])) wrong.push('other skins');
          if (hatIn(was) !== null && !comesFrom(n, hatIn(was))) wrong.push(`it's written over ${hatIn(was)}`);
          // The page did something: that stays, to the last choice. Else it's all as on the screen.
          const page = copy ? acts(copy, was) : null;
          if (isScreen && !page?.length) return wrong;
          return [...wrong, ...acts(was, now), ...repainted(was, now), ...(isTouched && page?.length && used === (body.used ?? 0) ? ['somebody changed one in the drawing itself, and it was joined'] : [])];
        },
        wrote(was, now) {
          const isJoined = was && !same(withoutSkins(now), withoutSkins(source));
          count(!was ? 'drawings gone apart' : isJoined ? 'drawings joined' : 'drawings used');
          if (!isJoined) { body.copy = now; body.used = (body.used ?? 0) + 1; if (body.source === source) body.isTouched = false; }
        }, then() { body.isUsing = false; } });
    },
    leave(it) { it.body.stop(); it.body = null; says(`${it.name}: leaves the drawing`); },
    discard(it) { press(it, 'the unfinished drawing discarded', () => it.window.drafts.discard(ID), { then: answer => { if (!answer?.refused) { it.isBodyDiscarded = true; count('discarded'); } } }); it.body.stop(); it.body = null; },
    undo(it) { it.isBodyDiscarded = false; press(it, 'the discarded drawing back', () => it.window.drafts.undoDiscard(ID)); },
  };
  const companion = {
    remove(it) { press(it, 'the companion deleted', () => it.window.drafts.remove(ID), { goes: 'made.remove', then: answer => { if (!answer?.refused) it.undo = answer.rev; } }); },
    async restore(it) {
      if (it.undo !== undefined && chance(0.6)) { const { undo } = it; delete it.undo; press(it, 'the companion back, by Undo', () => it.window.drafts.restore(ID, undo), { goes: 'made.restore' }); return; }
      const rows = (await until(it.window.drafts.deleted(), 3))?.rows ?? [], row = rows.find(({ id, kind: its }) => id === ID && its !== 'companion-animation');
      if (row) press(it, 'the companion back, from the list', () => it.window.drafts.restoreDeleted(row), { goes: 'made.restore' });
    },
  };

  // ---------- the days ----------
  async function closes(it, isAll = false) {
    if (it.pending.size) count('closed in the middle of something');
    says(`${it.name}: closed${isAll ? ', and so is the app' : ''}`);
    it.window.close();
    // What it had asked for is still done, or never.
    for (const one of held.filter(one => one.it === it)) { held.splice(held.indexOf(one), 1); if (!isAll && chance(0.5)) one.release(); }
  }
  async function opens(name) { const next = sits(await w.open()); next.name = name; return next; }
  let [a, b] = [sits(first), null];
  b = await opens('B');
  const pressed = { A: 0, B: 0 };
  while (pressed.A < MOST || pressed.B < MOST) {
    let it = pressed.A >= MOST ? b : pressed.B >= MOST ? a : chance(0.5) ? a : b;
    if (it.hangs || chance(0.03)) {
      if (chance(0.3)) { count('starts of the app'); await closes(a, true); await closes(b, true); w.app?.restart(); a = await opens('A'); b = await opens('B'); } else { await closes(it); const { name } = it; it = await opens(name); if (name === 'A') a = it; else b = it; }
      continue;
    }
    pressed[it.name]++;
    const list = see(it), can = [];
    if (list) for (const [name, share] of Object.entries({ choose: 2, turn: 3, order: 1, rename: 2, copy: 1, remove: 2, pointer: 0.5 })) can.push([share, () => page[name](it, list)]);
    if (list && hands.some(({ undo }) => undo)) can.push([2, () => putBack(it)]);
    if (list) can.push([2, () => bringBack(it)]);
    if (list && it.animations.length < 3) can.push([5, () => animations.open(it, list)]);
    if (it.animations.length) can.push([4, () => animations.step(it)], [7, () => animations.use(it)], [1, () => animations.leave(it)], [0.7, () => animations.discard(it)]);
    if (it.discarded) can.push([2, () => animations.undo(it)]);
    if (it.body) can.push([3, () => drawing.step(it)], [6, () => drawing.use(it)], [0.7, () => drawing.leave(it)], [0.4, () => drawing.discard(it)]); else if (list) can.push([4, () => drawing.open(it)]);
    if (it.isBodyDiscarded) can.push([2, () => drawing.undo(it)]);
    if (list) can.push([0.6, () => companion.remove(it)]); else can.push([6, () => companion.restore(it)]);
    let at = random() * can.reduce((sum, [share]) => sum + share, 0);
    if (held.length) count('presses while something is held');
    await can.find(([share]) => (at -= share) <= 0)[1]();
    // Somebody waits a moment, or doesn't.
    if (chance(0.7)) await settle(chance(0.5) ? 2 : 12);
    if (chance(0.3)) { mock.timers.tick(900); await settle(6); }
    while (held.length && chance(0.45)) held.splice(Math.floor(random() * held.length), 1)[0].release();
  }

  // ---------- the evening ----------
  calm.is = true;
  while (held.length) { held.shift().release(); await settle(); }
  for (let i = 0; i < 4; i++) { await settle(); mock.timers.tick(6000); }
  await settle();
  for (const it of [a, b]) for (const press of it.pending) if (!it.hangs) fault(`${it.name}: “${press.what}” was never answered`);
  // Nothing is refused any more, and time has passed: what is on a screen now is kept as well. (But an animation of a companion that is
  // deleted, or was when it was asked for, can't be, and the editor says so.)
  const onScreen = [a, b].flatMap(it => (it.hangs || it.pending.size ? [] : [...(isDeleted ? [] : it.animations), ...(it.body ? [it.body] : [])].map(({ n, id }) => ({ it, n, id }))));
  const next = await w.restart();
  const places = await placesOf(w), inHand = new Set(dropped), now = sourceOf(w);
  for (const { it, n, id } of onScreen) if (!w.sure.has(n) && !isKept(w, places, n) && it.refusals?.get(n) !== 'deleted') fault(`${it.name}: ${n} is on the screen and wasn't kept (${short(id)}, refused: ${it.refusals?.get(n)})`);
  for (const n of [1, 2, 3, 4, 5, ...w.sure]) if (!isKept(w, places, n) && ![...inHand].some(one => comesFrom(one, n))) fault(`${n}, which was kept, is gone (${w.book.get(n)?.kind ?? 'from the start'})`);
  if (isDeleted && now) fault('the companion is back by itself');
  if (now) {
    for (const id of gone) if (playIn(now, id)) fault(`${short(id)} was deleted, and is back`);
    const stars = (now.plays ?? []).map(({ id }) => starOfPlay(now, id));
    for (const n of new Set(stars)) { const many = stars.filter(one => one === n).length; if (n !== null && many > 1 + (copies.get(n) ?? 0)) fault(`${n} is there ${many} times`); }
    for (const { number, of } of unfinishedAnimations(w)) if (starOfPlay(now, of) === number) count('used, and unfinished as well');
    // What is unfinished can be used the next day. (Two presses: the first one can hear that something was changed meanwhile.)
    for (const { of, number } of unfinishedAnimations(w)) {
      const opened = await until(next.animations.open(ID, { animation: of })), it = opened.refused ? null : await animate(next, { opened, w });
      let answer = it ? await until(it.use()) : opened;
      if (it && answer.refused) answer = await until(it.use());
      count('unfinished animations used the next day');
      if (answer.refused) fault(`${number}, unfinished, can't be used the next day: ${answer.refused.text}`);
    }
  }
  done(w);
  return faults;
}

// What was red here once has small tests of its own in actions-outside.test.mjs:
//   "on the screen and wasn't kept"   an animation got another id, and what somebody drew after that in the same editor was lost with it
//   "it went apart"                   its drawing was used meanwhile, with a new color, or another one was switched on or off, and “Use it” made a
//                                     second one, off, beside the one that was there
for (const kind of HOSTS) test(`Two windows, up to ${MOST} presses each, by chance (${kind})`, { timeout: 600000 }, t => quietly(async () => {
  const counts = {}, red = [], runs = Math.ceil(RUNS / HOSTS.length);
  for (let i = 0; i < runs; i++) { const seed = START + i; const faults = await sequence(kind, seed, counts); if (faults.length) red.push(`${seed}: ${faults.slice(0, 3).join(' | ')}`); }
  t.diagnostic(`${kind}: ${runs} sequences, ${Object.entries(counts).toSorted(([, a], [, b]) => b - a).map(([what, n]) => `${n} ${what}`).join(', ')}`);
  assert.deepEqual(red, [], `${red.length} of ${runs}`);
}));
