// The skins of a companion somebody made themselves: they have no files, they lie in its drawing. This is their place, for
// maker/own-skins.js (what a place is: kept-things.js). No page in here.
//
//   const place = theirPlace({ drafts, files, host });        // drafts: createDrafts's, files: bindMade's
//
// Where they are: in the companion's file, and as long as it never was used in its draft (holding and changeSkins in maker/drafts.js,
// which find out which of the two it is by themselves). A change of one is one write of that file as it is by then, and nothing else in
// it changes, and the skin is kept as it is given. What it says of a letter that is something else in the drawing by now waits: that is
// for whoever looks at it (counts, below, and counted in maker/source.js).
//
// ---------- one that is deleted ----------
// It can come back like everything that is deleted: from the host's list, for 30 days, after a restart too. That list has only files. So
// it gets a file for a moment, with an id that nothing else has: a copied companion has skins with the same ids, and a host can keep one
// deleted text for each id. What is in it: writeTaken in engine/made-file.js. In this order:
//   1   that file is saved
//   2   that file is deleted, so it's among the deleted ones
//   3   the companion's file (or the draft) is written without the skin, if the skin is still the one of step 1. Else all of it again
// It can end after each of them: the window is closed, the app ends, the host refuses or never answers. Then there is
//   before 1 is done    the skin, as before
//   after 1             the skin. Nobody wears that file and no list shows it, and the next start deletes it (tidy)
//   after 2             the skin. It's among the deleted ones too, and isn't listed as long as the companion has it
//   after 3             the skin is gone, and it's in the list
// When 2 is refused it goes on only if the host has that file among the deleted ones all the same (another window can have done it).
// Whatever else is refused, the skin stays, and the answer says so. When there is no room for that file, it can only be deleted for
// good, and that is a call of its own (removeForGood).
//
// Bringing it back is one write of the companion's file: the skin as it was, behind the nearest of those that stood before it. The file
// in the list stays there, and isn't listed as long as the companion has a skin with that id, nor while the companion itself is deleted
// (isMissing in maker/drafts.js). So a start never writes into a companion, and it can't come back twice. After it was brought back,
// changed and deleted again there are two in the list, as it was then and as it was last. `which` and the number in a row of the list
// are those of its file.
//
// Known limits:
//   - Those that aren't listed count for how many a host lists (the newest 50 of what was deleted, and 4 MB). So they can push older
//     ones off the list: somebody looks for a companion they deleted and doesn't see it, and it says that there are older ones. In the
//     app it's still on the disk for its 30 days, and is listed again as soon as there is room. The preview page keeps only the texts of
//     those newest 50 (preview/kept.js), so there it's gone for good.
//   - `restore` with the number of a deletion brings back only the last one of that skin here: after another one it answers "gone" to the
//     number before it. Its row among the deleted ones still brings that one back.
//   - An unfinished drawing whose place is taken goes on under another id with its skins (as-new in maker/drafts.js). Unfinished changes
//     of those skins, and those that were deleted before, stay with the one it was.
import { withoutPlays } from '../engine/lay-plays.js';
import { isMadeId, newMadeId, readTaken, writeTaken } from '../engine/made-file.js';
import { MOST, same } from '../engine/made-source.js';
import { STRINGS, t } from '../ui/strings.js';
import { addSkin, counted, removeSkin, replaceSkin } from './source.js';

const NO_ROOM = ['too-many', 'too-much', 'too-big'];
const AGAIN = 5;                                               // times: a skin that somebody else changes at the same moment is deleted as it is then
const NOT_SHOWN = ['not-shown', 'half'];                       // (what companions.js says of these is about a player skin)
const no = (code, text = t(Object.hasOwn(STRINGS, `made.no.${code}`) ? `made.no.${code}` : 'made.no.failed')) => ({ refused: { code, text } });
const rejects = (code, message, more) => Object.assign(new Error(message), { code, ...more });

const bare = new WeakMap();                                    // the source of a drawing -> its design without the skins and animations somebody made
// names: those of its colors, for a skin that is colored on it (maker/coloring.js). They're in its source, and in no design that is kept.
function bareIn(design, source) {
  if (!bare.has(source)) { const { skins, ...rest } = withoutPlays(design), { names } = source; bare.set(source, { ...rest, ...(names && { names }) }); }
  return bare.get(source);
}

export function theirPlace({ drafts, files, host }) {
  let step = null;                                             // the build step (plans/with-skins.js), once it's here: only a drawing that was never used needs it
  const taken = new Map();                                     // the id of a deleted one's file -> what is in it (readTaken), as far as this page has read it
  const last = new Map();                                      // "companion skin" -> { rev, file }: its last deletion here
  const went = new Set();                                      // "companion skin": deleted here. What somebody still colors of it is a new one, as with a file that was deleted
  const skinsIn = id => drafts.holding(id)?.skins ?? [], find = (skins, id) => skins?.find(one => one.id === id);
  const keyOf = (id, skin) => `${id} ${skin}`;
  // make(source) as in maker/drafts.js. Rejects with its code, as a host does.
  async function write(id, make) {
    const { refused } = await drafts.changeSkins(id, make);
    if (refused) throw rejects(refused.code, refused.text, { refused: NOT_SHOWN.includes(refused.code) ? no(refused.code, t(`made.draft.use.${refused.code}`)).refused : refused });
  }
  // Writes this skin and resolves to it as it's in there then. isIt(now, source): whether it can go in, or an answer that says why not.
  async function put(id, skin, isIt, after) {
    let its;
    await write(id, source => {
      const is = find(source.skins, skin.id), why = isIt(is, source);
      if (why) return why;
      if (is && same(is, skin)) { its = is; return source; }
      its = skin;
      const next = is ? replaceSkin(source, skin) : addSkin(source, skin, after);
      return next === source ? no('failed') : next;
    });
    return its;
  }
  const isFull = (id, { skins = [] }) => (skins.length < MOST.skins ? null : no('too-many', t('made.skin.no.too-many', { name: drafts.holding(id)?.name ?? t('made.myDrawing'), n: MOST.skins })));
  const hasId = ({ skins = [], plays = [] }, id) => [...skins, ...plays].some(one => one.id === id);

  // What the host has among the deleted ones under this id, or null.
  const isDeleted = async file => (host.deleted ? (await host.deleted()).all.find(({ id }) => id === file) ?? null : null);
  // Step 1 and 2. Resolves to the number of the deletion and that file's id.
  async function setAside(id, skin) {
    const { skins } = drafts.holding(id), at = skins.findIndex(one => one.id === skin.id), its = { for: id, skin, after: skins.slice(0, at).map(one => one.id), colors: {} };   // (colors: writeTaken)
    let file;
    do file = newMadeId(); while (files.rev(file));
    let rev;
    try { rev = await files.save(file, writeTaken(its), 0); } catch (error) {
      if (NO_ROOM.includes(error?.code)) throw rejects('no-undo', error.message, no('no-undo', t('made.skin.no.no-undo', { name: skin.name })));
      throw error;
    }
    try { rev = await files.remove(file, rev); } catch (error) {
      const found = await isDeleted(file);
      // Only the copy. The skin is still in the drawing.
      if (!found && error?.noRoom) await host.removeForGood([], { id: file, rev });
      if (!found) throw error;
      rev = found.rev;
    }
    taken.set(file, its);
    return { rev, file };
  }
  // A file of step 1 whose deletion was stopped there. (Only one that can come back whole from the list. Any other file stays where it is.)
  async function tidy() {
    const { files: found } = await host.list();
    await Promise.all(found.filter(({ text }) => readTaken(text)).map(({ id, rev }) => files.remove(id, rev).catch(error => console.error(error))));
  }
  files.ready.then(tidy).catch(error => console.error(error));   // (nobody waits for that)

  const whose = () => [...files.all('companion'), ...drafts.all({ every: true }).filter(one => one.new).map(({ id }) => id)].filter(id => drafts.holding(id));
  const without = (id, skin, isIt) => write(id, source => {
    const is = find(source.skins, skin);
    return !is ? no('gone') : isIt(is) ? removeSkin(source, skin) : no('changed');
  });

  return {
    ready: Promise.all([files.ready, drafts.ready]),
    isFor: isMadeId,
    whose,
    canHave(id) { const its = drafts.holding(id); return !!its && (!its.isNew || !step || !!step.bareOf(its.source)); },
    nameOf: id => drafts.holding(id)?.name ?? t('made.myDrawing'),
    async prepare(id) { if (drafts.holding(id)?.isNew) step ??= await import('./plans/with-skins.js'); },
    bare(id) { const its = drafts.holding(id), design = its?.isNew ? step?.bareOf(its.source) : its && files.kept(id).design; return design ? bareIn(design, its.source) : null; },
    on(fn) {
      const heard = new Set(), tell = id => { if (files.kept(id)) heard.add(id); if (heard.has(id)) fn(id); }, stops = [host.subscribe(({ id }) => tell(id)), drafts.on(id => fn(id))];
      return () => stops.forEach(stop => stop?.());
    },
    isFree: skin => !whose().some(id => hasId(drafts.holding(id).source, skin) || find(skinsIn(id), skin)),
    isThere: () => false,
    noMore(id) { const its = drafts.holding(id); return its && (isFull(id, its.source)?.refused ?? null); },
    all: id => { const { skins = [], locked } = drafts.holding(id) ?? {}; return skins.map(skin => ({ thing: skin, locked, on: skin })); },
    get(id, skin) { const is = find(skinsIn(id), skin); return is ? { thing: is, locked: drafts.holding(id).locked, on: is } : null; },
    add: (id, skin) => put(id, skin, (is, source) => (hasId(source, skin.id) || went.has(keyOf(id, skin.id)) ? no('changed') : isFull(id, source))),
    // (Only for looking at it and for coloring it. Whatever is written or compared is the skin as it's kept, or what waits in it would be lost.)
    counts(id, skin) { const its = drafts.holding(id); return its ? counted(skin, its.source) : skin; },
    change: (id, skin, on) => put(id, skin, is => (is && same(is, on) ? null : no('changed'))),
    // (Whoever deletes it at the same moment as another one has it among the deleted ones, too: the same twice is listed once.)
    async remove(id, skin) {
      for (let tries = 1; ; tries++) {
        const is = find(skinsIn(id), skin);
        if (!is) throw rejects('not-found', `${id} has no skin ${skin}.`);
        const { rev, file } = await setAside(id, is);
        try { await without(id, skin, now => same(now, is)); } catch (error) {
          if (error.code === 'changed' && tries < AGAIN) continue;
          if (error.code !== 'gone' || !drafts.holding(id)) throw error;
        }
        last.set(keyOf(id, skin), { rev, file });
        went.add(keyOf(id, skin));
        return rev;
      }
    },
    async removeForGood(id, skin, was) { await without(id, skin, now => same(now, was)); went.add(keyOf(id, skin)); },
    // which: the id of its file, as the list has it. Without it it's the deletion with that number here.
    async restore(id, skin, rev, which) {
      const its = last.get(keyOf(id, skin)), file = which ?? (its?.rev === rev ? its.file : null);
      if (file && !taken.has(file)) taken.set(file, readTaken((await isDeleted(file))?.text));
      const was = taken.get(file);
      if (!was) { taken.delete(file); throw rejects('not-found', `The deleted skin ${skin} isn't there any more.`); }
      await put(id, was.skin, (is, source) => (is && same(is, was.skin) ? null : hasId(source, skin) ? no('gone') : isFull(id, source)), was.after);
    },
    // The number of its last deletion here, 0 while it's there.
    revOf: (id, skin) => (find(skinsIn(id), skin) ? 0 : last.get(keyOf(id, skin))?.rev ?? 0),
  };
}
