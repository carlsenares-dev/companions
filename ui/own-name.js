// Another name for a skin or an animation that somebody made, and its file: the same for both (skins-menu.js, menu/own-moves.js).
import { t } from './strings.js';

// ctx: { things (maker/own-skins.js or maker/own-animations.js), during(promise), once(job), hasPage(id), forget(one), fail(one, text) and
//   did(change) as in taken-away.js, redraw(), download(text, file) gives a file away where the host saves none }.
export function createOwnName(ctx) {
  const { things, during } = ctx;
  return {
    // The one that is typed last counts.
    async rename(one, name) {
      if (!name.trim() || name.trim() === one.name) return;
      const give = (to, undo) => during(things.rename(one.for, one.id, to, { history: true, undo, ...one.shown }));
      const saving = give(name);
      let step;
      const reverse = async () => {
        const answer = await give('', step.undo);
        if (answer.reverse) step = answer.reverse;
        return answer;
      };
      ctx.did?.(saving.then(answer => {
        if (answer.undo && ctx.restoreStep) return ctx.restoreStep(one, t('moves.own.rename'), answer.undo);
        step = answer.reverse;
        return !answer.refused && step?.untouched() && { name: t('moves.own.rename'), back: reverse, again: reverse, untouched: () => ctx.hasPage(one.for) && step.untouched() };
      }));
      const { refused } = await saving;
      if (refused) { ctx.fail(one, refused.text); return; }
      ctx.forget(one);
      ctx.redraw();
    },
    // It goes where somebody says, or it's a download. say(text): what became of it, unless the window was closed. (Nothing waits for it: the
    // window in which somebody chooses the place can stay open for long.)
    save: ctx.once(async (one, say) => {
      const { refused, saved, text, file } = await things.saveFile(one.for, one.id);
      if (refused) { ctx.fail(one, refused.text); return; }
      if (saved === false) return;
      if (text !== undefined) ctx.download(text, file);
      say(t(saved ? 'made.fileSaved' : 'made.fileSent'));
    }),
  };
}
