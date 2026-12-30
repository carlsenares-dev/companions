// page-not-used: 8 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): "Use it" in each of the four editors while the browser can't keep what comes of
// it, once with an error and once without a word (the write just isn't there afterwards). Everything stays open and says so, and as soon as
// there is room the same button does it. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { readKept } = await import('/engine/made-file.js');
const { check, openFresh, part, pause, results, sourceOf, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();
const NOTE = STRINGS['made.draft.use.write-failed'], OWN = /(?:^|\.)made\.my-\w+$/, UNFINISHED = /(?:^|\.)draft\.(my-\w+)$/;

const me = await openFresh([1040, 752]), { prototype } = me.w.Storage, real = prototype.setItem;
me.runtime.setCompanion('bit', { activity: 'still' });
// How the browser takes what is written to something that is in use: null as ever.
let way = null, asked = 0;
prototype.setItem = function (key, value) {
  if (!way || !OWN.test(key)) return real.call(this, key, value);
  asked++;
  if (way === 'refused') throw new Error('full');
};
const entries = of => Object.entries({ ...localStorage }).filter(([key, value]) => of.test(key) && /^\d+ /.test(value)).map(([key, value]) => ({ key, text: value.slice(value.indexOf(' ') + 1) }));
const unfinished = () => entries(UNFINISHED).map(({ key }) => sourceOf(key.match(UNFINISHED)[1]));
const can = name => !!me.on(name) && !me.on(name).disabled && me.on(name).getAttribute('aria-disabled') !== 'true';
const grid = () => until(() => me.one('.ed-paper') && !me.one('.ed-first') && !me.one('.ed-play-start'), 'the grid');
const forBit = async what => { await me.click('makeentry'); await me.click(`make:${what}`); await me.click('who:bit'); };
function rename(name) {
  const field = me.one('.ed-name');
  field.focus(); field.value = name;
  field.dispatchEvent(new me.w.Event('input', { bubbles: true })); field.dispatchEvent(new me.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
}
const EDITORS = {
  'a companion': async () => { await me.begin(); await me.body(); },
  'a skin': async () => { await forBit('skin'); await grid(); await me.click(me.one('.ed-colors [data-color="#e5484d"]')); for (const square of [[5, 5], [6, 6], [7, 7], [8, 8]]) await me.stroke(square); },
  'an animation': async () => { await forBit('animation'); await until(() => me.on('begin:hop'), 'the beginnings'); await me.click('begin:hop'); await grid(); },
  'a hat': async () => { await forBit('hat'); await until(() => me.on('start:cap'), 'the hats to begin with'); await me.click('start:cap'); await grid(); await me.stroke([7, 4], [9, 4]); },
};

for (const [what, begins] of Object.entries(EDITORS)) await part(what, async () => {
  await begins();
  rename('Evening');
  await until(() => entries(UNFINISHED).some(({ text }) => text.includes('Evening')), 'its name to be kept');
  await me.kept(); await me.canUse();
  const place = me.editor(), before = entries(OWN).length, work = JSON.stringify(unfinished()), seen = [];
  for (way of ['refused', 'dropped']) {
    asked = 0;
    await me.click('use');
    await until(() => asked && me.notices().length && can('use'), `what became of “Use it” (${way})`);
    await pause(300);
    seen.push({ way, open: me.editor() === place, name: me.one('.ed-name')?.value, undo: can('undo'), says: me.notices(), used: entries(OWN).length - before, kept: JSON.stringify(unfinished()) === work });
  }
  way = null;
  check(`${what} that can’t be saved: its editor stays open with all that is in it, and says so`, seen, unfinished().length === 1 && seen.every(one => one.open && one.name === 'Evening' && one.undo && one.says.join() === NOTE && !one.used && one.kept));
  await me.click('use'); await me.gone();
  await until(() => !unfinished().length, 'the unfinished one to go');
  const used = entries(OWN).map(({ text }) => { const kept = readKept(text); return kept.name ?? (kept.design ?? kept.play ?? kept.skin ?? kept.hat)?.name; });
  check(`${what}: once there is room the same button does it`, { used, notices: me.notices() }, used.length === before + 1 && used.filter(name => name === 'Evening').length === Object.keys(EDITORS).indexOf(what) + 1 && !me.notices().length);
}, () => ({ bar: me.bar(), focus: me.focus(), notices: me.notices(), asked, use: me.on('use')?.title }));
way = null;
prototype.setItem = real;
me.close();
return JSON.stringify(results);
