// Observe the host, even when a window catches a refusal or never gets an answer.
import { isDeepStrictEqual as same } from 'node:util';
import { readDraft, readMade, readTaken } from '../../engine/made-file.js';
import { ID, shade } from './drawn-skins.mjs';

const picture = ({ skins, ...rest }) => rest;
const skins = source => source?.skins ?? [];
const has = (source, skin) => skins(source).some(one => same(one, skin));
const sameDrawing = (a, b) => a && b && same(picture(a), picture(b));

export function watch(w) {
  const read = new Map(), finished = new Map(), problems = new Map(), deleted = new Set(), newest = { made: new Map(), drafts: new Map() };
  // Only the reading of an exact text can be reused. Its presence on disk must be checked each time.
  function file(text, parse) {
    if (!text) return null;
    if (!read.has(text)) read.set(text, parse(text, { source: true }));
    return read.get(text);
  }
  const made = id => file(w.made().get(id), readMade), draft = id => file(w.drafts().get(id), readDraft);
  const companions = () => [...w.made().keys()].map(made);
  function fail(what, where) {
    if (!problems.has(what)) problems.set(what, where);
  }

  // The number of the newest change of each companion ("made") and of each draft. After a start the app counts anew.
  function numbered(what, id, { rev }) { newest[what].set(id, rev); }
  function restarts() { newest.made.clear(); newest.drafts.clear(); }

  // Inspect the disk at the call itself, even if this particular request will be refused.
  // A skin's own unfinished coloring is a different kind of draft.
  // One that goes for good says in which companion everything of it is (used). So all of it has to be in that one: no other draft can take its
  // place, since somebody can discard that, and neither can another companion. The wish that the pointer switch is turned on is in no file:
  // it's there once that is on in the window that asks.
  // A request that names an older draft or companion than the one on the disk is about none that is there: its window hasn't heard of the
  // newer one yet, and only the host can know. Returns whether it is one. The host has to refuse it (tookNewer).
  function removing([id, rev, used], window) {
    if (!used) return false;
    if (rev < newest.drafts.get(id) || used.rev < newest.made.get(used.into)) return true;
    const here = draft(id);
    if (here?.source?.plan !== 'free') return false;
    const call = `drafts.remove(${id}, ${rev}, ${JSON.stringify(used)})`, into = made(used.into);
    if (!sameDrawing(into?.source, here.source)) fail('last copy of the drawing', call);
    if (here.name && here.name !== into?.design?.name) fail('last copy of its name', call);
    if (here.enablePointer && !window.made.isPointerOn(used.into)) fail('last copy of the wish for the pointer', call);
    if (here.was === null) for (const skin of skins(here.source)) {
      if (!has(into?.source, skin)) fail(`last copy of skin ${shade(skin)}`, call);
    }
    return false;
  }
  const tookNewer = ([id, rev, used]) => fail('an older number took a newer draft away', `drafts.remove(${id}, ${rev}, ${JSON.stringify(used)})`);

  // A finished skin needs a companion. A draft can never satisfy this check, even a deleted draft.
  function finish(skin) { finished.set(skin.id, skin); deleted.delete(skin.id); }
  // Returns whether it was finished: the skins in the draft of a drawing that never was used aren't yet.
  function forget(id) { deleted.delete(id); return finished.delete(id); }
  function removed(id) { forget(id); deleted.add(id); }
  function copied(id, source) {
    for (const skin of skins(source)) {
      if (!has(made(id)?.source, skin)) fail(`first use omitted skin ${shade(skin)}`, 'made.save');
      // B may have finished a newer version while this save was waiting.
      if (!finished.has(skin.id) && !deleted.has(skin.id)) finish(skin);
    }
  }
  async function check(step) {
    const live = companions();
    for (const id of deleted) {
      if (skins(made(ID)?.source).some(one => one.id === id)) fail('deleted skin came back without Undo', step);
    }
    const missing = [...finished.values()].filter(skin => !live.some(one => has(one.source, skin)));
    if (!missing.length) return;
    const gone = (await w.gone()).made.map(text => file(text, readMade));
    for (const skin of missing) if (!gone.some(one => has(one.source, skin))) fail(`no companion has skin ${shade(skin)}`, step);
  }

  // Distinguish a skin in the wrong place from a loss with no way back. Each version has a unique color.
  async function lost() {
    const gone = await w.gone();
    const files = [...w.made().values(), ...gone.made, ...w.drafts().values(), ...gone.drafts];
    const colors = new Set();
    for (const text of files) {
      const { source } = JSON.parse(text);
      for (const skin of skins(source)) colors.add(shade(skin));
      if (source?.plan === 'skin') colors.add(shade(source.skin));
      if (!source) colors.add(shade(readTaken(text)?.skin));
    }
    for (const skin of finished.values()) if (!colors.has(shade(skin))) fail(`skin ${shade(skin)} gone for good`, 'after autosave');
  }

  function unchanged() {
    return [...w.drafts().keys()].filter(id => {
      const here = draft(id), there = made(id);
      return here.was === null && here.source?.plan === 'free' && there?.source &&
        (!here.name || here.name === there.design.name) && sameDrawing(here.source, there.source) &&
        skins(here.source).every(skin => has(there.source, skin));
    });
  }
  function quiet() { for (const id of unchanged()) fail('unchanged first draft beside its companion', id); }
  function hidden(window, who) {
    const left = unchanged();
    for (const { id } of window.drafts.all()) if (left.includes(id)) fail('unchanged first draft in the list', who);
  }

  function shown(window, who) {
    const { drafts, made: files } = window;
    for (const id of new Set([ID, ...w.made().keys()])) {
      const source = made(id)?.source;
      if (!same(files.get(id)?.source ?? null, source ?? null)) fail('companion differs from disk', who);
      if (source?.plan !== 'free') continue;
      const listed = window.skins.list(id).skins;
      if (listed.length !== skins(source).length || skins(source).some(s => !listed.some(one => one.id === s.id && one.name === s.name))) {
        fail('skin list differs from disk', who);
      }
    }
    const waiting = drafts.unsent();
    for (const { id, source } of drafts.all()) {
      if (waiting.some(one => one.id === id)) continue;
      if (!sameDrawing(draft(id)?.source, source)) fail('listed draft differs from disk', who);
    }
  }

  function saved(answer, source, step) {
    if (!['as-new', 'kept'].includes(answer?.became)) return;
    if (![made(answer.id), draft(answer.id)].some(one => sameDrawing(source, one?.source))) fail('confirmed drawing missing', step);
  }

  return { made, draft, fail, numbered, restarts, removing, tookNewer, check, finish, forget, removed, copied, shown, quiet, hidden, lost, saved, problems };
}
