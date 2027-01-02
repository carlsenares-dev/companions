// page-notices: 9 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): what the menu has to say for as long as something can't be saved. It has no
// button, so nobody can put it away, and nothing on any page may be out of reach for it: every control is brought into sight and pressed where
// it is, in windows from large to small. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();
const SIZES = [[1040, 752], [760, 520], [700, 420], [699, 700], [360, 640], [608, 280]];
const PAGES = { everyone: () => ({}), add: () => ({}), make: () => ({}), settings: () => ({}), clicks: () => ({}), looks: () => ({ id: 'bit', tab: 'looks' }), moves: () => ({ id: 'bit', tab: 'moves' }) };

const me = await openFresh([1040, 752]), frame = me.w.frameElement, CONTROLS = 'button, input, [role="slider"], [tabindex="0"]';
const NOTE = STRINGS['made.draft.no.write-failed'], real = me.w.Storage.prototype.setItem;
const isSaid = () => me.notices().some(text => text.endsWith(NOTE)) && !me.one('.notices button');
const saves = on => { me.w.Storage.prototype.setItem = on ? real : function (key, value) { if (key.includes('draft.')) throw new Error('full'); return real.call(this, key, value); }; };
async function size([width, height]) { Object.assign(frame.style, { width: `${width}px`, height: `${height}px` }); await pause(120); }

// The controls that can be seen on the page (or in the side bar, in the editor) and can't be pressed at their middle, once they are in sight.
function outOfReach() {
  const missed = [];
  for (const el of me.all(CONTROLS)) {
    if (!me.seen(el) || !el.getClientRects().length || me.w.getComputedStyle(el).pointerEvents === 'none' || el.closest('[inert]')) continue;
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const { left, top, width, height } = el.getBoundingClientRect(), there = me.d.elementFromPoint(left + width / 2, top + height / 2);
    if (width && height && !el.contains(there) && !there?.contains(el)) missed.push(`${el.dataset.focus ?? el.getAttribute('aria-label') ?? el.className} under ${there?.closest('[data-focus]')?.dataset.focus ?? there?.closest('[class]')?.className ?? 'nothing'}`);
    else if (width && height && there && there !== el && there.contains(el) && there.closest('.notice, .notices')) missed.push(`${el.dataset.focus} under the notice`);
  }
  return missed;
}
async function show(name) {
  if (name === 'list') { for (let n = 0; n < 6 && me.on('back') && me.seen(me.on('back')); n++) { me.on('back').click(); await pause(60); } return; }
  const { id = 'bit', tab } = PAGES[name]();
  await show('list');
  if (name === 'looks' || name === 'moves') { me.panel.choose(id); await pause(60); me.on(`tab:${tab}`).click(); }
  else if (name === 'clicks') { me.on('appentry').click(); await pause(60); me.on('clicks')?.click(); }
  else me.on({ everyone: 'everyone', add: 'add', make: 'makeentry', settings: 'appentry' }[name]).click();
  await pause(120);
}
async function editing() {
  const missed = [];
  for (const its of SIZES) { await size(its); missed.push(...outOfReach().map(one => `${its.join(' x ')}: ${one}`)); }
  return missed;
}
async function walk(says) {
  const found = {};
  for (const its of SIZES) {
    await size(its);
    for (const name of [...(its[0] < 700 ? ['list'] : []), ...Object.keys(PAGES)]) {
      await show(name);
      if (says && !says()) throw new Error(`no notice at ${its} on ${name}: ${me.notices()}`);
      found[`${its.join(' x ')} ${name}`] = outOfReach();
    }
  }
  return found;
}

await part('what can’t be saved', async () => {
  const before = await walk(null);
  await size([1040, 752]);
  await me.begin(); await me.body();
  await until(() => me.bar()?.includes('Draft kept'), 'a draft');
  const quiet = await editing();
  await size([1040, 752]);
  saves(false);
  await me.stroke([8, 12]);
  await until(() => me.bar()?.includes('Not kept'), '“Not kept”');
  check('it says so for as long as that is so, and has no button', me.notices(), isSaid());
  const inEditor = (await editing()).filter(one => !quiet.includes(one));
  check('in the editor everything can be reached', inEditor.slice(0, 12), !inEditor.length);
  await size([1040, 752]);
  me.on('back').click(); await until(() => me.one('.ed-start'), 'what it can begin with');
  me.on('back').click(); await until(() => !me.editor(), 'the menu');
  const after = await walk(isSaid);
  await show('everyone');
  const strip = me.one('.notices');
  Object.assign(strip.style, { position: 'absolute', inset: '0', zIndex: '9' });
  const over = outOfReach();
  strip.removeAttribute('style');
  check('(one that did lie over the page would be found)', over.length, over.length > 0);
  for (const its of SIZES) {
    const key = its.join(' x '), more = Object.entries(after).filter(([where]) => where.startsWith(key)).flatMap(([where, missed]) => missed.filter(one => !before[where].includes(one)).map(one => `${where}: ${one}`));
    check(`${key}: every control of every page can be pressed`, more.slice(0, 12), !more.length);
  }
});
saves(true);
me.close();
return JSON.stringify(results);
