// A drawing and the skins still being colored for it share one Delete. The companion goes last
// and comes back first. While it's here, any marked drafts in Recently deleted belong back here,
// too. That holds after a stop between writes, including while putting them back.
import { readDraft, writeDraft } from '../engine/made-file.js';
import { refuse } from './companions.js';

export function withCompanion({ host, made, ask, live }) {
  const drafts = host.drafts;
  const mark = ({ id, rev, ...file }, on) => ask(drafts.save(id, writeDraft({ ...file, withCompanion: on }), rev, true));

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
          const { id, rev, which } = one, whose = file.kind ? file.source.for : id;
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
        const whose = file.kind ? file.source.for : file.id;
        if ((!owner || owner === whose) && made.isMade(whose)) await mark(file, false);
      }
    } catch { failed = true; }
    if (more) return refuse('more', 'not-restored', 'made.draft.').refused;
    return failed ? refuse('not-restored').refused : null;
  }

  async function remove(id, files, finish) {
    let answer;
    try {
      for (const file of files) {
        const marked = await mark(file, true);
        await ask(drafts.remove(file.id, marked.rev, false, true));
      }
      answer = await finish();
    } catch (error) { answer = error?.noRoom ? { ...refuse('not-deleted'), noRoom: true } : refuse(error?.code, 'not-deleted'); }
    if (answer.refused) {
      const draft = await recover(id);
      if (draft) return { ...answer, draft };
    }
    return answer;
  }
  return { recover, remove };
}
