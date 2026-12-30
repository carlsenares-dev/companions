// Blocks on Looks and in Make your own. The choice itself goes through the usual Looks setting.
import { opensOthers } from '../engine/from-others.js';
import { blockChoice, blockId } from '../engine/made-name.js';
import { keeps } from '../engine/lost.js';
import { EVERYONE } from '../engine/made-name.js';
import { blockPicture } from './blocks.js';
import { companionName } from './content.js';
import { createOwnName } from './own-name.js';
import { fitScale, picture } from './portrait.js';
import { t } from './strings.js';
import { createTakenAway } from './taken-away.js';

export function createBlocksMenu(ctx) {
  const { blocks, onBlock, visits, runtime, undo, redraw } = ctx;
  const find = ({ id }) => {
    const block = blocks.get(id);
    return block && { id, for: EVERYONE, name: block.name };
  };
  const shared = { ...ctx, things: blocks, find, during: visits.during, hasPage: () => true, forget() {},
    fail: (one, text, why) => visits.tell(why ?? text) };
  const away = createTakenAway({ ...shared, button: 'blocks', tellRefusal: true, key: one => one.id, isKept: one => !!find(one),
    wayTo: one => [blockChoice(one.id), `blocks:delete:${one.id}`, `yours:${one.id}`], afterIt: () => ['block:own', 'kind:blocks'] });
  const { save } = createOwnName({ ...shared, once: away.once });

  const copy = away.once(async one => {
    const answer = await visits.during(blocks.copy(EVERYONE, one.id));
    if (answer.refused) { visits.tell(answer.refused.text); return; }
    undo.say(t('made.take.keptBlock', { name: answer.name }));
    redraw();
    ctx.focus(blockChoice(answer.id), 'yours:' + answer.id);
  });

  // One pass over saved choices, including companions whose designs aren't here.
  function usage() {
    const users = blocks.users(), catalog = new Map((runtime.catalog?.() ?? []).map(one => [one.id, one]));
    const nameOf = id => {
      const design = runtime.inspect.all[id]?.design ?? catalog.get(id);
      return design?.name ? companionName(design) : id;
    };
    return id => users.has(id) ? t('made.block.users', { names: users.get(id).map(nameOf).join(', ') }) : null;
  }

  function about(me) {
    const whom = me.design.id, id = blockId(me.block), one = id && find({ id }), lines = [];
    if (one) {
      const locked = blocks.list().blocks.find(b => b.id === id).locked;
      const button = (what, words, does, more) => ({ focus: `blocks:${what}:${id}`, text: t(words), does, ...more });
      lines.push({ key: id, name: one.name, says: [usage()(id), locked && t('made.draft.no.locked')].filter(Boolean), buttons: [
        !locked && onBlock && button('change', 'editor.own.change', () => onBlock(whom, { block: id }), { sign: 'change', label: t('editor.own.changeOne', one) }),
        !locked && button('copy', 'editor.copy', () => copy(one), { label: t('made.hat.copyOne', one) }),
        opensOthers() && button('save', 'made.saveFile', () => save(one, undo.say)),
        button('delete', 'editor.own.delete', by => away.remove(one, by), { label: t('editor.own.deleteOne', one), kind: 'quiet' }),
      ].filter(Boolean) });
    }
    for (const { one, undo: back } of away.away(EVERYONE)) lines.push({ key: 'gone ' + one.id, name: one.name, text: one.text,
      buttons: back ? [{ ...back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] });
    const full = blocks.noMore();
    return { lines, full, make: onBlock && (() => full ? undo.say(full) : onBlock(whom, { block: null })) };
  }

  // The same picture can appear without a player skin.
  let pictures = new WeakMap();
  const forget = keeps(() => { pictures = new WeakMap(); });
  function drawn(block, size) {
    if (!block) return null;
    const before = pictures.get(block);
    if (before?.w === size.w && before.h === size.h) return before.canvas;
    const sprite = blockPicture({}, block), canvas = picture(sprite, fitScale([sprite], size.w, size.h));
    pictures.set(block, { ...size, canvas });
    return canvas;
  }
  function theirs() {
    const home = blocks.home();
    const usedBy = usage(), rows = blocks.list().blocks.map(({ id, locked }) => {
      const one = find({ id });
      return { ...one, kind: 'block', home, focus: 'yours:' + id, says: usedBy(id), picture: size => drawn(blocks.get(id), size),
        locked: locked ? t('made.draft.no.locked') : null, canSave: true, does: {
          ...(!locked && onBlock && { open: () => onBlock(home, { block: id }) }),
          ...(!locked && { copy: () => copy(one) }), save: say => save(one, say), remove: by => away.remove(one, by),
        } };
    });
    const lines = !home && rows.length ? [{ key: 'builders', text: t('made.block.builders') }] : [];
    for (const { one, undo } of away.away(EVERYONE)) rows.push({ ...one, kind: 'block', gone: { text: one.text, undo } });
    return rows.length ? [{ for: EVERYONE, rows, lines }] : [];
  }
  const off = blocks.on(whose => { if (whose === EVERYONE) redraw(); });
  return { all: () => blocks.all(), about, theirs, canShow: () => true, pictureOf: (row, size) => drawn(row.block, size),
    isBack(row, back) { return away.returned(row, find(back) ?? row, back); },
    destroy() { forget(); off(); } };
}
