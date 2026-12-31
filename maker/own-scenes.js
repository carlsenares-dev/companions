// The animations with things in them that a person made for a companion: kept, unfinished, renamed, switched on and off, deleted and brought back.
// No page in here. As own-animations.js is for animations of a companion alone, with the same calls and answers (kept-things.js).
//
//   const scenes = createScenes({ runtime, made, drafts, host });        // as createSkins (own-skins.js). For the same runtime it's the same one again
//   const { id, visit, editor } = await scenes.open('ares', { scene });  // the one to go on with; without it a new one begins
//   const answer = await scenes.keep('ares', visit, scene, name, why);   // after every step: the draft
//   const answer = await scenes.use('ares', visit, { scene, name });     // it's kept, and plays from now on
//
// One is named by its companion and its id in every call. A scene is as in its file (engine/scene-file.js): { id, name, as, times, off, rows }.
//
// What is different from the others:
//   - Each is a file of its own, also for a companion that somebody made. So it isn't in that one's file, and when the companion is deleted its scenes stay as
//     they are, what is unfinished of them too. They are there again with it: until then `open` and `use` answer "gone".
//   - Nothing about one is chosen in the settings. Whether it's switched off is said in its file (`off`), by `turn` only. That is no change of the
//     work: a draft doesn't say it, and "Use it" leaves it as it is in the file at that very moment. A new one is on.
//   - While somebody works on one, it needn't have a name, and there can be pictures with nothing on them. "Use it" keeps no such one: it says
//     so, and the draft stays. One without a name gets one then ("My animation 2"). A name that was given is kept as it was given.
//   - As long as they are shut (engine/scene-gate.js) none can be saved as a file.
import { EVERYONE, isMadeId, KINDS, sceneWork } from '../engine/made-file.js';
import { hasEmpty, writeScene } from '../engine/scene-file.js';
import { bindMade } from '../runtime/made.js';
import { t } from '../ui/strings.js';
import { keepThings, ourPlace, refuseWith, say } from './kept-things.js';

const WORDS = { 'too-many': 'made.take.no.no-room', 'too-much': 'made.take.no.no-room', 'too-big': 'made.draft.no.too-big' }, refuse = refuseWith(WORDS);
const SCENE = {
  format: 'companion-scene', draft: 'scene', words: WORDS, texts: 'made.play.', notChosen: 'not-picked', unnamed: 'made.myAnimation', nothing: 'none', onlyBegun: true, hears: ['loaded'],
  idOf: scene => scene.id,
  nameOf: scene => scene.name,
  called: (scene, its) => ({ ...scene, ...its }),
  work: (companion, scene) => sceneWork({ for: companion, scene }),
  inWork: source => source.scene,
  // (What it's called is what is beside it, and only that: see made-file.js.)
  given: ({ name: inside, off, ...scene }, name) => ({ thing: scene, name: name ?? null }),
  stays: ({ off }) => (off ? { off } : {}),
  whenUsed: () => [], refuses: () => null, inPlaceOf: () => [],
};

const known = new WeakMap();                                   // runtime -> { host, scenes }: asked again, the same one

export function createScenes({ runtime, made, drafts, host }) {
  const before = known.get(runtime);
  if (before?.host === host) return before.scenes;
  const files = bindMade(runtime, host), { all } = runtime.inspect;
  // Every change this page has written, by the number before it: a second press goes on from the first one's.
  const own = new Map();                                       // a scene -> { last, numbers }: the numbers its file had without anybody else in between
  const plain = ourPlace(runtime, files, { format: SCENE.format, idOf: SCENE.idOf, thingIn: file => file.scene, write: (companion, scene) => writeScene({ for: companion, scene }), needsRoom: true });
  const place = { ...plain, isFor: () => true, async change(id, scene, on) {
    const its = await plain.change(id, scene, on), { rev } = its.kept, was = own.get(scene.id);
    if (was?.last === on) { was.last = rev; was.numbers.add(rev); } else own.set(scene.id, { last: rev, numbers: new Set([on, rev]) });
    return its;
  } };

  // Whether that companion can have any: every one that is here. Null: its design isn't loaded, so nobody can say yet.
  function canHave(id) {
    if (typeof id !== 'string' || id === EVERYONE || (isMadeId(id) && !made.isMade(id))) return false;
    return all[id] ? true : isMadeId(id) || runtime.getCompanions().includes(id) ? null : false;
  }
  const kept = keepThings({ runtime, made, drafts, host, places: [place], kind: { ...SCENE, canHave,
    editor: (companion, design, { id, thing, name }) => ({ id, name, for: companion, design, scene: thing ?? null }),
  } }), { ready, get, answering } = kept;
  // Whether what an editor gives can be read again as a draft: nothing takes the place of the last good state that can't be opened any more.
  const isReadable = (companion, scene) => !!scene && !!KINDS[SCENE.format].workIn(sceneWork({ for: companion, scene }));

  const open = answering((id, { scene = null } = {}) => kept.open(id, scene));
  // name: "" or null as long as it has none. scene null: there is nothing to keep. why: "none" when there is nothing any more, so what was begun goes again.
  const keep = answering((id, one, scene, name, why) => (scene && !isReadable(id, scene) ? refuse('failed') : kept.keep(id, one, scene, name, why)));
  const use = answering(async (id, one, { scene, name, draft } = {}) => {
    if (!isReadable(id, scene)) return refuse('failed');
    const isHere = canHave(id) !== false;
    if (!isHere || hasEmpty(scene)) {
      const saved = await kept.keep(id, one, scene, name);
      return saved.refused ? saved : isHere ? say('empty', 'editor.own.no.empty') : refuse('gone');
    }
    return (await kept.use(id, one, scene, name, id, draft)).answer;
  });
  // The switch: { id, on }. It's about the file that is there when it's pressed, or what this page itself has made of that by its turn. When somebody else has changed it
  // meanwhile the answer is "changed" and nothing is written. The next press is about what is there then.
  const turn = answering(async (id, one, on) => {
    await ready;
    if (!get(id, one)) {
      const draft = kept.unfinishedOf(id).get(one);
      return draft ? say('unfinished', 'made.play.no.unfinished', { name: draft.name ?? kept.nameOf(id, one) ?? t(SCENE.unnamed) }) : refuse('gone');
    }
    const seen = files.rev(one), isIt = now => now === seen || (own.get(one)?.last === now && own.get(one).numbers.has(seen));
    const { off: _, ...its } = await kept.press(id, one, (scene, now) => {
      if (!isIt(now)) return null;
      if (!scene.off === !!on) return scene;
      const { off, ...without } = scene;
      return on ? without : { ...without, off: true };
    });
    return its.refused ? its : { ...its, on: !!on };
  });

  // ---------- for the list ----------
  // What there is for this companion, whether it's here or not:
  //   scenes   [{ id, name, as, on, draft, locked, scene }] in the order of their ids. draft: there are unfinished changes. locked: its draft can't be opened here. scene:
  //            the kept one, for a picture, the same object for as long as the file is the same
  //   drafts   [{ id, name, as, locked, scene }], those that were never used, or whose file is gone. name null: none yet. scene null: a locked one that can't be shown
  function list(id) {
    const its = kept.unfinishedOf(id);
    const scenes = place.all(id).map(({ thing, locked }) => {
      const { id: one, name, as, off } = thing, draft = its.get(one);
      its.delete(one);
      return { id: one, name, as, on: !off, draft: !!draft, locked: locked || !!draft?.locked, scene: thing };
    });
    return { scenes: scenes.sort(byId), drafts: [...its].map(([one, { name, locked, source }]) => ({ id: one, name: name ?? kept.nameOf(id, one), as: source?.scene.as ?? null, locked, scene: source?.scene ?? null })).sort(byId) };
  }

  const { rename, remove, removeForGood, restore, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs } = kept;
  const scenes = {
    ready, canHave, list, open, keep, use, turn,
    get: (id, one) => get(id, one)?.thing ?? null,
    // The companions that have some, here or not.
    whose: () => kept.whose(list, () => false),
    // Why there can't be one more, { code, text }, or null: they have 50 together.
    noMore: place.noMore,
    rename, remove, removeForGood, restore, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs,
  };
  known.set(runtime, { host, scenes });
  return scenes;
}
const byId = (a, b) => (a.id < b.id ? -1 : 1);
