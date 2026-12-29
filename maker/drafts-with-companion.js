// A drawing and the skins still being colored for it share one Delete. The companion goes last
// and comes back first. While it's here, any marked drafts in Recently deleted belong back here,
// too. That holds after a stop between writes, including while putting them back.
import { listOfWork, markLockedDraft, readDraft, writeDraft } from '../engine/made-file.js';
import { refuse } from './companions.js';

export function withCompanion({ host, made, ask, live }) {
  const drafts = host.drafts;
  function mark({ id, rev, ...file }, on) {
    if (!file.owner) return ask(drafts.save(id, writeDraft({ ...file, withCompanion: on }), rev));
    const text = !!file.withCompanion === on ? file.text : markLockedDraft(file.text, on);
    if (!text) throw new Error('Cannot mark this draft.');
    return ask(drafts.save(id, text, rev));
  }

  // The host can have more than fits in one answer. A draft that's back makes room for the next.
  async function recover(owner) {
    const tried = new Set();
    let failed = false, more = false;
    try {
      for (;;) {
        const list = await drafts.deleted();
        more = list.more;
        let progress = false;
        for (const one of list.all) {
          const file = readDraft(one?.text);
          if (!file.withCompanion) continue;
          const { id, rev, which } = one, whose = file.kind ? listOfWork(file.owner ?? file.source) : id;
          if ((owner && owner !== whose) || !made.isMade(whose) || tried.has(id)) continue;
          tried.add(id);
          try {
            await ask(drafts.restore(id, rev, which, whose));
            progress = true;
          } catch { failed = true; }
        }
        if (!more || !progress) break;
      }
      for (const file of live()) if (file.withCompanion) {
        const whose = file.kind ? listOfWork(file.owner ?? file.source) : file.id;
        if ((!owner || owner === whose) && made.isMade(whose)) await mark(file, false);
      }
    } catch { failed = true; }
    if (more) return refuse('more', 'not-restored', 'made.draft.').refused;
    return failed ? refuse('not-restored').refused : null;
  }

  async function remove(id, files, finish) {
    const marked = [];
    let answer;
    try {
      for (const file of files) {
        const one = { file, rev: (await mark(file, true)).rev };
        marked.push(one);
        one.gone = await ask(drafts.remove(file.id, one.rev, false, true));
      }
      answer = await finish();
    } catch (error) { answer = error?.noRoom ? { ...refuse('not-deleted'), noRoom: true } : refuse(error?.code, 'not-deleted'); }
    // We know exactly what went this time, even when Recently deleted can't list it all.
    if (answer.refused && made.isMade(id)) {
      for (const { file, rev, gone } of marked) try {
        const on = gone ? (await ask(drafts.restore(file.id, gone.rev, gone.which, id))).rev : rev;
        await mark({ ...file, rev: on }, false);
      } catch { answer.draft = refuse('not-restored').refused; }
    }
    return answer;
  }
  return { recover, remove };
}
