// Checks the editor of a hat (maker/editor/hat-editor.js) on the page of tools/check-editor.mjs. Parts:
//   hat         from the row of hats to one on the companion's head: begun, colored, a whole color changed, on another head, kept
//   hatSizes    every size of the window, light and dark: at first, for one companion alone, with the pencil and with a color open; on one with a
//               name as long as it can be, too
//   hatClose    opened and closed, nothing is left
// kit: what editor.js has for all of them (see its open()).
import { hatOf } from '/engine/own-file.js';
import { SIZES, look } from './look.js';

const ID = 'my-000000000001', RED = '#e5484d', LONG = 'Maximiliankonstantinopel';   // LONG: 24 letters, and no space

export function hatParts({ at: tellAt, open: openAny, check, until, frame, pause, place }) {
  const load = async id => (await fetch(`/companions/${id}/design.json`)).json();
  async function open(id, { others = ['clawd', 'chrome', 'ghost', 'cat', 'robot'], called = null, ...more } = {}) {
    const its = await load(id), design = { ...its, name: called ?? its.name }, them = await Promise.all(others.map(load)), told = [], me = Object.assign(openAny({ create: createHatEditor, design, id: ID, people: () => [design, ...them],
      onChange: async (hat, name, why) => { told.push({ hat, name, why }); }, ...more }), { told });
    // Who is in the preview, as it is there (see-cast.js).
    function companion() {
      const page = me.one('iframe')?.contentDocument;
      if (page?.querySelector('canvas') && !page.querySelector('[src*="see-cast"]')) page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
      return page?.defaultView?.cast?.[0];
    }
    return Object.assign(me, { companion, wears: () => companion()?.outfit.head ?? null, hat: () => me.now().hat });
  }
  return {
    async hat() {
      const me = await open('bit');
      check('a new hat begins with a choice of hats and nothing else', me.all('.ed-starts .ed-begin').length >= 5 && !me.one('.ed-grid').getClientRects().length && me.hat() === null, { hats: me.all('.ed-starts .ed-begin').length });
      const narrow = await open('bit', { size: [360, 640] }), cards = narrow.all('.ed-starts .ed-begin');
      narrow.one('[data-focus="start:wizard"] b').textContent = 'Шляпа волшебника'; await frame(); await frame();
      const cut = cards.filter(card => {
        const its = card.getBoundingClientRect(), words = document.createRange(); words.selectNodeContents(card.querySelector('b'));
        return [...words.getClientRects(), card.querySelector('canvas').getBoundingClientRect()].some(b => b.left < its.left - 0.5 || b.right > its.right + 0.5);
      });
      check('in a narrow window the picture and the words of each stay on its card, also long ones', cards.length > 4 && !cut.length, { cut: cut.map(card => card.dataset.focus) });
      narrow.close();
      await me.click('[data-focus="start:cap"]');
      check('one that is taken is a hat at once, and it’s on the grid', !!hatOf(me.hat()) && !!me.one('.ed-grid').getClientRects().length && me.hat().over === 'bit', me.hat());
      await until(() => /^my-000000000001:/.test(me.wears() ?? ''), 15000);
      const first = me.wears(), before = me.hat();
      await me.click('[data-focus="tool:pencil"]'); await me.color(RED);
      const top = me.paper().getBoundingClientRect(), sq = parseFloat(me.paper().style.getPropertyValue('--sq')), columns = Math.round(top.width / sq);
      await me.stroke([[2, 2], [4, 2]]);
      check('a stroke is in the hat, and the companion beside it wears it as it is now', me.hat().rows.join().length > before.rows.join().length && Object.values(me.hat().colors).some(color => color.toLowerCase() === RED), { rows: me.hat().rows, columns });
      await until(() => me.wears() && me.wears() !== first, 8000);
      await me.click('[data-focus="do:undo"]').catch(() => me.key('z', { ctrlKey: true, metaKey: true }));
      check('Undo takes it back', JSON.stringify(me.hat().rows) === JSON.stringify(before.rows), me.hat().rows);
      await me.click('.ed-hue'); await frame();
      check('a press on one of its colors opens that one', !!me.one('.ed-chooser-head, .ed-chooser'));
      await me.key('Escape'); await frame();
      await me.click('[data-focus="on:clawd"]');
      check('a press on another companion draws it over that one’s head, and the hat stays', me.hat().over === 'clawd' && JSON.stringify(me.hat().rows) === JSON.stringify(before.rows), me.hat());
      const { name: called } = await load('clawd'), others = () => (me.one('.ed-others').getClientRects().length ? me.all('.ed-others [data-focus]').map(el => el.dataset.focus) : []);
      check('that one walks about with it now, and the first one is among the others', await until(() => me.companion()?.design.name === called && /^my-000000000001:/.test(me.wears() ?? ''), 15000) && others().includes('on:bit') && !others().includes('on:clawd'), { there: me.companion()?.design.name, wears: me.wears(), others: others() });
      await me.click('[data-focus="all"]');
      check('“For everyone” off: it is for that one alone, which is said by name, and nobody else is shown with it', me.hat().for === 'clawd' && !!me.one('.ed-only')?.textContent.includes(called) && await until(() => !others().length), { for: me.hat().for, says: me.one('.ed-only')?.textContent, others: others() });
      await me.click('[data-focus="all"]');
      check('and on again: they are back', me.hat().for === 'everyone' && await until(() => others().includes('on:bit')), { for: me.hat().for, others: others() });
      await me.click('[data-focus="all"]');
      await me.click('[data-focus="use"]'); await until(() => me.done.length);
      check('the button at the end hands over the hat', !!hatOf(me.done[0]?.hat) && me.done[0].hat.for === 'clawd', me.done[0]);
      me.close();
    },

    async hatSizes() {
      const bad = [];
      for (const [theme, dir] of [['light', 'ltr'], ['dark', 'rtl']]) for (const size of SIZES) {
        wear(place, { theme, color: 'sky', density: 'comfortable' }); place.dir = dir;
        const named = `${size.join('x')} ${theme}`, seeing = (me, when) => bad.push(...look(me, { size, name: `${when} | ${named}`, row: '.ed-starts, .ed-on-others' }));
        for (const [id, called, who = called ?? id] of [['bit'], ['baby-dragon'], ['bit', LONG]]) {
          let me = null;
          tellAt(`hatSizes, ${named} ${dir}, ${who}`);
          try {
            me = await open(id, { size, called }); await frame(); await frame(); await frame(); seeing(me, `${who}, at first`);
            await me.click('[data-focus="start:wizard"]'); await frame(); await frame(); seeing(me, `${who}, a hat`);
            await me.click('[data-focus="all"]'); await frame(); await frame(); seeing(me, `${who}, for one alone`);
            if (called && !me.one('.ed-only').title.includes(called)) bad.push(`${who}: the words don’t say all of it in their title | ${named}`);
            await me.click('[data-focus="all"]'); await frame();
            await me.click('[data-focus="tool:pencil"]'); await frame(); seeing(me, `${who}, the pencil`);
            await me.click('.ed-hue'); await frame(); seeing(me, `${who}, a color`);
          } catch (e) { bad.push(`${who}: ${e.message} | ${named}`); } finally { me?.close(); }
        }
      }
      wear(place, { theme: 'light', color: 'sky', density: 'comfortable' }); place.dir = 'ltr';
      // (What is wrong, and in which windows: "all is 20 px high": "1040x782 light bit, a hat; …".)
      const where = new Map();
      for (const line of new Set(bad)) { const [, when, size, what] = /^(.*?) \| (\S+ \S+)(?:: (.*))?$/s.exec(line) ?? [, line, '', '']; where.set(what || when, [...(where.get(what || when) ?? []), what ? `${size} ${when}` : size]); }
      check('a hat’s editor: in every size nothing is cut off or covered, and only narrow pages scroll', !bad.length, { bad: Object.fromEntries([...where].map(([what, when]) => [what, when.join('; ')])) });
    },

    async hatClose() {
      const first = await open('bit'); await pause(300); first.close(); await pause(500);
      const count = () => ({ timers: running.timers.size, listeners: running.listeners, sizes: running.sizes, elements: document.querySelectorAll('*').length, sheets: document.adoptedStyleSheets.length }), before = JSON.stringify(count());
      for (let i = 0; i < 6; i++) {
        const me = await open(['bee', 'bit', 'clawd'][i % 3]);
        await me.click('[data-focus="start:cap"]');
        if (i % 2) await until(() => me.companion(), 15000);
        me.close();
      }
      await pause(800);
      check('a hat’s editor, opened and closed: nothing is left', JSON.stringify(count()) === before && !place.childElementCount, { before, after: JSON.stringify(count()) });
    },
  };
}
