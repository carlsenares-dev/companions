// Another name for a skin or an animation that somebody made, and its file: the same for both (skins-menu.js, menu/own-moves.js).
import { t } from './strings.js';

// ctx: { things (maker/own-skins.js or maker/own-animations.js), during(promise), once(job), find(one), hasPage(id), forget(one), fail(one, text) and
//   did(change) as in taken-away.js, redraw(), download(text, file) gives a file away where the host saves none }.
export function createOwnName(ctx) {
  const { things, during, find } = ctx;
  return {
    // The one that is typed last counts.
    async rename(one, name) {
      const was = one.name, give = to => during(things.rename(one.for, one.id, to));
      if (!name.trim() || name.trim() === was) return;
      const { refused } = await give(name), now = find(one)?.name;
      if (refused) { ctx.fail(one, refused.text); return; }
      ctx.forget(one);
      if (now !== was) ctx.did?.({ name: t('moves.own.rename'), back: () => give(was), again: () => give(now), untouched: isBack => ctx.hasPage(one.for) && find(one)?.name === (isBack ? was : now) });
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
