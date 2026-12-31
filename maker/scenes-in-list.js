// The animations with things in them (own-scenes.js) among a person's other ones for a companion (own-animations.js), which says how one of them is named there.
// Nothing is kept in here: each call goes to the part that keeps the one it's about, by its id, its visit or its row, so it's still known when the row is gone.
import { isMadeId } from '../engine/made-file.js';
import { sceneId } from '../engine/play-pictures.js';
import { hasEmpty } from '../engine/scene-file.js';
import { effective } from '../runtime/own.js';
import { t } from '../ui/strings.js';
import { animationStill, tileFrame } from './animation-still.js';

const BEFORE = sceneId('');
// The id of its file, or null for any other animation.
export const fileOf = id => (typeof id === 'string' && id.startsWith(BEFORE) ? id.slice(BEFORE.length) : null);

// rests(companion): those of its animations that can't play now, [{ id, why }], null while its design isn't loaded.
export function withScenes(scenes, animations, { rests, bare, skins, refuse }) {
  // A visit as own-scenes.js has it, and as it's given out: with the id that it has in here.
  const given = new WeakMap(), visits = new WeakMap();
  function giveOut(visit) {
    if (!visit) return visit;
    if (!given.has(visit)) { const its = { get id() { return sceneId(visit.id); }, get for() { return visit.for; } }; given.set(visit, its); visits.set(its, visit); }
    return given.get(visit);
  }
  const which = one => visits.get(one) ?? fileOf(one);
  const answers = new WeakMap();                               // (the same answer always gives the same: whoever listens compares them)
  const rename = answer => ({ ...answer, ...(answer.id && { id: sceneId(answer.id) }), ...(answer.from && fileFrom(answer.from)), ...(answer.visit && { visit: giveOut(answer.visit) }),
    ...(answer.beside?.id && { beside: { ...answer.beside, id: sceneId(answer.beside.id) } }), ...(answer.forGood && { forGood: async () => named(await answer.forGood()) }) });
  function named(answer) {
    if (!answer) return answer;
    if (!answers.has(answer)) answers.set(answer, rename(answer));
    return answers.get(answer);
  }
  // (`from` of an answer can be a word, too: what an editor was opened with.)
  const fileFrom = from => ({ from: from.startsWith('my-') ? sceneId(from) : from });

  // The same call of the one or the other part. take: how many of what is given besides are for a scene: what a drawing's list was is nothing to it.
  const calls = Object.fromEntries(Object.entries({ keep: 3, use: 1, turn: 1, rename: 1, remove: 0, removeForGood: 1, restore: 1, discard: 0, undoDiscard: 0, saveFile: 0 }).map(([call, take]) => [call, (id, one, ...more) => {
    const its = which(one);
    return its ? scenes[call](id, its, ...more.slice(0, take)).then(named) : animations[call](id, one, ...more);
  }]));
  const no = call => (id, one, ...more) => (which(one) ? Promise.resolve(refuse('gone')) : animations[call](id, one, ...more));

  const rowOf = (id, { id: file, ...row }) => ({ ...row, id: sceneId(file), file, for: id, isScene: true });
  const begun = id => scenes.list(id).drafts.map(row => rowOf(id, { ...row, animation: null }));
  function list(id) {
    const its = animations.list(id), canHave = scenes.canHave(id);
    if (canHave === false) return its;
    const resting = rests(id), why = file => resting?.find(one => one.id === sceneId(file))?.why ?? null;
    return { ...its, drafts: [...its.drafts, ...begun(id)],
      animations: [...its.animations, ...scenes.list(id).scenes.map(row => rowOf(id, { ...row, rests: why(row.id), notIn: resting && [] }))] };
  }

  const copies = new WeakMap();
  function byItself(id, its) {
    const file = fileOf(its);
    if (!file && !its?.isScene) return animations.byItself(id, its);
    const base = bare(id), scene = file ? scenes.get(id, file) : its.scene;
    if (!base || !scene) return { design: null, why: 'gone' };
    if (hasEmpty(scene)) return { design: null, why: 'empty' };
    if (!copies.has(base)) copies.set(base, { ...base });
    const named = scene.name ? scene : { ...scene, name: its.name || t('made.myAnimation') };
    const shown = effective(copies.get(base), { skins: skins(id), scenes: [named] }, error => console.error(error));
    return { design: shown.design, why: shown.rests[0]?.why ?? null };
  }

  const pictures = new WeakMap();
  function still(id, row, skin, paint) {
    if (!row?.isScene) return animations.still(id, row, skin, paint);
    if (row.locked) return null;
    const base = bare(id), draft = row.draft && scenes.asItIs(id, row.file)?.unfinished;
    const scene = draft ? draft.source?.scene : row.scene;
    if (!base || !scene) return null;
    const frame = isMadeId(id) ? tileFrame(base) : undefined, worn = skins(id).find(one => one.id === skin), colors = JSON.stringify(paint);
    const was = pictures.get(scene);
    if (was?.base === base && was.frame === frame && was.skin === skin && was.worn === worn && was.colors === colors) return was.canvas;
    const canvas = animationStill(base, () => byItself(id, { ...row, scene, name: draft?.name ?? row.name }), skin, paint, frame);
    pictures.set(scene, { base, frame, skin, worn, colors, canvas });
    return canvas;
  }

  return {
    ...animations, ...calls, list,
    ready: Promise.all([animations.ready, scenes.ready]).then(() => {}),
    open: (id, how = {}) => { const file = fileOf(how.animation); return file ? scenes.open(id, { scene: file }).then(named) : animations.open(id, how); },
    copy: no('copy'), replace: (id, old, by, ...more) => (which(old) || which(by) ? Promise.resolve(refuse('gone')) : animations.replace(id, old, by, ...more)),
    beforeUse: (id, one, ...more) => { const its = which(one); return !its ? animations.beforeUse(id, one, ...more) : Promise.resolve(scenes.canHave(id) === false ? refuse('gone') : { id: sceneId(its.id ?? its), why: null, pushed: [] }); },
    asItIs: (id, one) => { const its = which(one); return its ? scenes.asItIs(id, its) : animations.asItIs(id, one); },
    canSave: (id, one) => { const its = which(one); return its ? scenes.canSave(id, its) : animations.canSave(id, one); },
    byItself,
    still,
    // Of a companion that isn't here: what is unfinished for it.
    draftsOf: id => [...animations.draftsOf(id), ...begun(id)],
    whose: () => [...new Set([...animations.whose(), ...scenes.whose()])],
    flush: async options => { await scenes.flush(options); return animations.flush(options); },
    on(fn) { const stops = [animations.on(fn), scenes.on((id, answer, visit) => fn(id, named(answer), giveOut(visit)))]; return () => { for (const stop of stops) stop(); }; },
  };
}
