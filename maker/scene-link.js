// The menu's big picture, the menu's end of it: a frame with a page of its own (scene.html), in which the companions a page of the
// menu is about stand, wear what is chosen or tried on, and show their moves. The frame has a runtime of its own, because a page
// can hold only one. A host hands this to the menu, which has a still picture without it (ui/menu/picture.js). frame-link.js
// makes the frame and watches that it lives.
//
//   const scene = createScene(element, { check, label, onState, onOver })
//   scene.show(wants)          what is to be seen from now on, said anew after every change: only what differs goes to the frame.
//                              null: nobody sees it now, and nothing is drawn. wants:
//       scene    'close', 'chute', 'line', 'wide' or 'storm' (scene-world.js)
//       cast     [{ id, design, settings }], in the order they stand in. A design is a new object when it's another one
//       front    in a 'line': the one the page is about. The others are gray shapes
//       size     in a 'line': the size on the screen, 2 to 8
//       blocks   shared building blocks, as in their files
//       hats     those that people made and that somebody in it has on, each as in its file with its `for` (may be left out)
//       hidden   they are hidden on the screen, and pale here
//   scene.play(id, key, how)   a move now, once: resolves to { played, reason } when it's over, with the words of Show me
//                              (runtime/showme.js), and 'elsewhere' for one that needs more of a screen, 'empty' when nobody is
//                              there and 'paused' when the frame is lost or can't play now. key: a Show me key, "walk", or
//                              "attack" with how: { attack: one of its moves }. In a 'line' the key is 'parties', 'fights',
//                              'bugs' or 'evil', and id says nothing. While it plays, changes wait, but for another scene, which ends it
//   scene.shows(id, key)       false for the few moves that can't be seen in here
//   scene.halt()               ends it
//   scene.dress(values)        the menu's colors (DRESS in scene.js)
//   scene.snow(on)
//   scene.points([x, y])       where the person's pointer is over the picture, null when it isn't. The frame itself takes none
//   scene.at([x, y])           resolves to who is there in a line: { id, box: { x, y, width, height } }, or null
//   scene.rest(on)             covered by something, or in the background
//   scene.retry()              another frame, if somebody who is wanted can't be shown in this one
//   scene.destroy()
//
//   check(design) → the design that may be sent, or it throws (scene-check.js). Each is checked by itself: a bad one is missing
//   onState({ state })         'loading' (a frame comes, the first or another one), 'changing' (another scene is about to be put
//                              up: nobody should see them being put in their places) or 'shown', with missing: [ids], those that
//                              can't be shown
//   onOver({ id, box })        in a line: who is under the pointer now, or null for both
//
// All that is wanted is kept here, so a frame that is lost is followed by another one that is told all of it. What was playing
// has ended then.
import { lessFlashing } from '../engine/less-flashing.js';
import { isMadeId } from '../engine/made-name.js';
import { openedText } from '../engine/opened.js';
import { createFrameLink } from './frame-link.js';
import { checkInScene } from './scene-check.js';
import { showsHere } from './scene-keys.js';

const PAGE = new URL('./scene.html', import.meta.url);
const FADE = 80;                                               // ms the menu has to take the old scene out of sight
const PATIENCE = 5000;                                         // ms a move waits for the scene it is asked for in
const ASKED = 1000;                                            // ms until a question about a place has no answer

const inOrder = cast => String(cast.map(({ id }) => id));
// Another size or the like is only a change, not another scene.
const isSameScene = (a, b) => a.scene === b.scene && inOrder(a.cast) === inOrder(b.cast);
const rest = ({ cast, hats, colors, blocks, ...others }) => JSON.stringify(others);
const pause = ms => new Promise(done => setTimeout(done, ms));

// More skins can fit a companion than the preview takes. Of somebody's own it needs only what is worn or tried on.
function withWorn(design, worn) {
  const { skins, ...rest } = design;
  if (!skins) return design;
  const all = Object.entries(skins), keep = all.filter(([id]) => !isMadeId(id) || worn.includes(id));
  if (keep.length === all.length) return design;
  return keep.length ? { ...rest, skins: Object.fromEntries(keep) } : rest;
}

export function createScene(parent, { check = checkInScene, label = '', onState = () => {}, onOver = () => {} } = {}) {
  let gone = false, covered = false;
  let wanted = null, next = null, there = null;                // the newest wants; those the frame hasn't heard of; and those it shows
  let passing = false, moving = null, missing = [];            // a scene is on its way; the call of the move that plays; who can't be shown
  let refused = [];                                            // ... and which of them the check here didn't let into the scene that is there
  let calls = 0, halts = 0;
  const sent = new Map(), numbers = new Map();                 // id -> the text of the design the frame has; id -> how many went out
  const kept = new Map(), waiting = new Map();                 // type -> what holds until it's changed; call -> who waits for its answer
  let blocksThere = '[]', colorsThere = '[]', hatsThere = '[]';                                        // the hats the frame has, as text
  const texts = new WeakMap();                                 // a design -> the last choice of skins and a promise of the checked text, or null
  const turnedDown = new Set();                                // ids whose design the frame has refused
  let arriving = 0;                                            // the call of the newest scene the frame was told to put up

  const open = () => link.ready && !link.resting;
  function keep(type, data) { if (gone) return; kept.set(type, data); if (link.ready) link.put(type, data); }
  // An answer to what goes out now, or `none` when there won't be one.
  function ask(type, data, none, most = 0) {
    return new Promise(done => {
      const call = ++calls, answer = value => { waiting.delete(call); clearTimeout(late); done(value); }, late = most ? setTimeout(answer, most, none) : 0;
      waiting.set(call, { answer, none });
      link.put(type, { ...data, call });
      if (type === 'play') moving = call;
      if (type === 'show') arriving = call;
    });
  }
  const answered = ({ call, ...value }) => waiting.get(call)?.answer(value);
  let said = null;                                             // the state as onState heard it last
  function state(name, more) { said = name; if (!gone) onState({ state: name, ...more }); }

  // ---------- the frame ----------
  function load() {
    moving = null; there = null; missing = []; refused = [];
    sent.clear(); turnedDown.clear(); blocksThere = colorsThere = hatsThere = '[]';
    link.load();
    for (const { answer, none } of [...waiting.values()]) answer(none);
    onOver({ id: null, box: null });
    next = wanted;
    said = 'loading';
    queueMicrotask(() => { if (said === 'loading') state('loading'); });   // (the first time, after createScene has returned)
  }
  const HEARS = {
    ready() {
      for (const [type, data] of kept) link.put(type, data);
      if (link.resting) link.put('rest', { on: true });
      pass();
    },
    shown: answered, who: answered,
    refused({ id, n, text }) { if (n !== numbers.get(id)) return; turnedDown.add(id); isMissing(id, text); },
    failed({ id, text }) { isMissing(id, text); },
    played({ call, played, reason, moved }) { ended(call, moved); waiting.get(call)?.answer({ played: !!played, reason: reason ?? null }); },
    halted({ moved }) { if (moving === null) ended(null, moved); },
    over({ id, box }) { onOver({ id: id ?? null, box: box ?? null }); },
  };
  function isMissing(id, text) {
    console.warn(`Companions: ${id} can't be shown in the menu's picture:`, text);
    if (passing || missing.includes(id) || !there?.cast.some(one => one.id === id)) return;   // (a scene that is on its way says it itself)
    missing = [...missing, id];
    state('shown', { missing });
  }
  // A move is over. What it left behind is put up as it was wanted, and what changed meanwhile goes out now.
  function ended(call, moved) {
    if (call !== moving) return;
    moving = null;
    if (moved && there) { next ??= wanted; there = null; }
    pass();
  }

  // What "Less flashing" leaves out (engine/opened.js), for the frame's own engine. It has that before anybody comes into it.
  function giveCalm() {
    const calm = { on: lessFlashing(), opened: openedText() }, was = kept.get('calm') ?? { on: false, opened: '[]' };
    if (calm.on !== was.on || calm.opened !== was.opened) keep('calm', calm);
  }
  // ---------- what is to be seen ----------
  function show(wants) {
    if (gone) return;
    giveCalm();
    wanted = wants && { scene: wants.scene, cast: wants.cast.map(({ id, design, settings }) => ({ id, design, settings: structuredClone(settings ?? {}) })),
      front: wants.front ?? null, size: wants.size ?? 5, hidden: !!wants.hidden, blocks: structuredClone(wants.blocks ?? []), hats: structuredClone(wants.hats ?? []), colors: structuredClone(wants.colors ?? []) };
    if (wanted) next = wanted;
    if (moving !== null && wanted && there && isSameScene(there, wanted)) giveBlocks(wanted.blocks);
    // A changed file changes the layer under a move straight away. A different choice waits until the move ends.
    if (moving !== null && wanted && there && isSameScene(there, wanted) && wanted.cast.every(({ settings }, i) => {
      const was = there.cast[i].settings;
      return settings.skin === was.skin && settings.parachute?.color === was.parachute?.color;
    })) giveColors(wanted.colors);
    // (Whoever is in the one that is on its way can take long, where each companion's moves are a file that has to come first. Another
    // scene doesn't wait for them.)
    if (wanted && there && !isSameScene(there, wanted)) waiting.get(arriving)?.answer(null);
    if (wanted && !link.there) load();
    if (wanted && there && said === 'shown' && !isSameScene(there, wanted)) state('changing');   // (at once: it is out of sight before anything of the next page is seen)
    link.rest(covered || !wanted);                             // (which passes it on, too)
  }
  function giveBlocks(blocks) {
    const text = JSON.stringify(blocks);
    if (text !== blocksThere) { blocksThere = text; link.put('blocks', { blocks }); }
  }
  function giveColors(colors) {
    const text = JSON.stringify(colors);
    if (text !== colorsThere) { colorsThere = text; link.put('colors', { colors }); }
  }
  function textOf({ design, settings }) {
    if (typeof design !== 'object' || design === null) return null;   // (none: it is missing)
    const worn = [settings.skin, settings.parachute?.color].filter(isMadeId), before = texts.get(design);
    if (before?.worn === String(worn)) return before.text;
    const text = (async () => JSON.stringify(await check(withWorn(design, worn))))().catch(e => { console.warn(`Companions: ${design?.id} isn't let into the menu's picture:`, e?.message ?? e); return null; });
    texts.set(design, { worn: String(worn), text });
    return text;
  }
  // The newest wants go out, one after the other. While a move plays, only those with another scene.
  async function pass() {
    if (passing || gone) return;
    passing = true;
    try {
      while (next && open() && !(moving !== null && there && isSameScene(there, next))) {
        const wants = next, at = link.number;
        next = null;
        const all = await Promise.all(wants.cast.map(textOf));
        if (gone) break;
        if (at !== link.number || !open()) { next ??= wants; continue; }   // (another frame meanwhile, or a rest: after that)
        if (next) continue;                                    // (something newer came)
        await putUp(wants, all);
      }
    } finally { passing = false; }                             // (whatever is wrong with one of them, the next ones come)
    if (there && open() && said !== 'shown') state('shown', { missing });
  }
  async function putUp(wants, all) {
    const at = link.number, before = there, isOther = !before || !isSameScene(before, wants), wrong = wants.cast.filter((_, i) => all[i] === null).map(({ id }) => id);
    let isBack = false;
    if (isOther) {
      if (said !== 'changing') state('changing');
      if (before) await pause(FADE);
      if (at !== link.number || gone) { next ??= wants; return; }
      if (!open()) { there = null; next ??= wants; return; }  // (out of sight now, and the old scene has faded already)
      if (next && !isSameScene(next, wants)) return;           // (nobody waits for this one any more)
    }
    wants.cast.forEach(({ id }, i) => {
      // (One that was refused goes out again with another scene: what it was refused for, a file that didn't come, may be there by then.)
      if (all[i] === null || (sent.get(id) === all[i] && !(isOther && turnedDown.has(id)))) return;
      sent.set(id, all[i]); turnedDown.delete(id);
      numbers.set(id, (numbers.get(id) ?? 0) + 1);
      if (missing.includes(id)) isBack = true;
      link.put('design', { id, n: numbers.get(id), text: all[i] });
    });
    giveBlocks(wants.blocks);
    giveColors(wants.colors);
    if (JSON.stringify(wants.hats) !== hatsThere) { hatsThere = JSON.stringify(wants.hats); link.put('hats', { hats: wants.hats }); }
    there = wants;
    if (!isOther && !isBack && rest(before) === rest(wants) && String(wrong) === String(refused)) {
      wants.cast.forEach(({ id, settings }, i) => { if (JSON.stringify(settings) !== JSON.stringify(before.cast[i].settings)) link.put('wear', { id, settings }); });
      return;
    }
    refused = wrong;
    const cast = wants.cast.filter(({ id }) => !wrong.includes(id)).map(({ id, settings }) => ({ id, settings }));
    const shown = await ask('show', { ...wants, cast, blocks: undefined, hats: undefined, colors: undefined }, null);
    if (!shown) { if (there === wants) there = null; next ??= wanted; return; }   // (that frame is lost, or a rest came between)
    const were = String(missing);
    missing = [...new Set([...wrong, ...shown.missing ?? []])];
    if (said === 'shown' && String(missing) !== were) state('shown', { missing });
  }

  // ---------- a move ----------
  // Once what is wanted is there.
  async function play(id, key, how = {}) {
    const no = reason => ({ played: false, reason });
    if (gone || !open()) return no('paused');
    if (!showsHere(id, key)) return no('elsewhere');
    const at = link.number, until = performance.now() + PATIENCE, before = halts;
    if (moving !== null && next) { moving = null; pass(); }    // (this move takes the other's place, so what waited for that one goes ahead)
    while (passing) {
      await pause(16);
      if (before !== halts) return no('replaced');             // (ended before it began)
      if (gone || at !== link.number || !open() || performance.now() > until) return no('paused');
    }
    if (!there) return no('empty');
    return ask('play', { id, key, how }, no('paused'));
  }
  // (Said to the frame each time: one that plays there may not count here any more, because another one was to take its place.)
  function halt() {
    halts++;
    if (!link.ready) return;
    moving = null;
    link.put('halt');
  }

  // ---------- the frame's life ----------
  function rested() {
    if (link.ready) link.put('rest', { on: link.resting });
    pass();
  }
  const link = createFrameLink(parent, { page: PAGE, label, hears: HEARS, lost: load, rests: rested });

  return {
    show, play, halt,
    shows: showsHere,
    dress: values => keep('dress', { values }),
    snow: on => keep('snow', { on: !!on }),
    points(at) { if (at || kept.get('pointer')?.at) keep('pointer', { at }); },
    at: async at => { const found = open() ? await ask('who', { at }, null, ASKED) : null; return found?.id ? found : null; },
    rest(on) { covered = !!on; link.rest(covered || !wanted); },
    // A failed import can stay failed for the life of the frame.
    retry() { if (!gone && wanted?.cast.some(({ id }) => turnedDown.has(id) || missing.includes(id))) load(); },
    destroy() {
      if (gone) return;
      gone = true;
      link.destroy();
      for (const { answer, none } of [...waiting.values()]) answer(none);
    },
  };
}
