// page-itself: 15 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): somebody makes an animation for Ares and looks how he does it by himself, in
// the real editor inside the real menu, with the picture alive. How the editor's part of it behaves is in itself.js (tools/check-editor.mjs)
// and tools/play-itself.test.mjs; here is what the menu hands over and what stays kept. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const { createPlayWork } = await import('/maker/editor/play-work.js');
document.querySelector('#settings').scrollIntoView();
const text = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]), THRUST = 'itself:attack.hoplite.thrust:attack.hoplite.thrust';
const ours = new Set(Object.keys(localStorage)), stored = () => JSON.stringify(Object.entries(localStorage).filter(([key]) => !key.startsWith('panel.')).sort());

async function open(size) {
  const me = await openFresh(size), { runtime, animations } = me, box = what => { const b = me.one(what).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(); };
  runtime.setOptions({ companions: ['ares'], alive: false });
  Object.assign(me, {
    // Who is in the editor's picture, or in the page's.
    who(where) {
      const page = me.one(`${where} iframe`)?.contentDocument;
      if (page?.querySelector('canvas') && !page.querySelector('[src*="see-cast"]')) page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
      return page?.defaultView?.cast?.[0];
    },
    places: () => ['.ed-paper', '.ed-preview', '.ed-play-card'].map(box).join(' | '),
    async moves(id) { me.panel.choose(id); await pause(40); await me.click('tab:moves'); await pause(80); },
    async anew(group) { await me.click(`moves:new:${group}`); await me.click(me.one('.pop button')); await until(() => me.one('.ed-begin'), 'the editor, with how to begin'); },
    // An attack somebody made, which he has instead of his own from now on.
    async replaces(name) {
      const { id, editor } = await animations.open('ares', { as: 'attack' }), work = createPlayWork({ ...editor, as: 'attack', id, name: '' });
      work.begin(work.ways()[0].id);
      await animations.use('ares', id, { ...work.result().out, name }); await pause(60);
      return id;
    },
  });
  await me.moves('ares');
  return me;
}

for (const size of [[1040, 720], [760, 560]]) await part(`in a window of ${size.join(' × ')}`, async () => {
  const me = await open(size), at = size.join('x'), { runtime } = me, own = await me.replaces('My thrust');
  runtime.setCompanion('ares', { skin: 'gold', outfit: { head: 'tophat' } }); await pause(60);
  const chosen = () => JSON.stringify(runtime.getCompanion('ares')), was = chosen();
  check(`${at}: Ares has an attack of somebody’s own now`, runtime.inspect.all.ares.design.plays?.map(play => play.id), runtime.getCompanion('ares').plays.attack === own && runtime.inspect.all.ares.design.plays?.some(play => play.id === own));
  await me.moves('ares'); await me.anew('attacks'); await pause(300);
  const before = stored(), ids = me.animations.list('ares').drafts.length;
  await me.click('begin:itself');
  const first = me.all('.ed-itself .ed-tile').map(el => el.dataset.focus);
  check(`${at}: for an attack its own attacks come first, the spear thrust before all`, first, first.length === 6 && first[0] === THRUST && first.every(one => one.startsWith('itself:attack.')) && !first.some(one => one.includes(own)));
  await me.click(THRUST);
  await until(() => me.one('.ed-itself .little') && !me.one('.ed-itself .little[data-still]') && me.who('.ed-itself'), 'Ares, alive');
  const him = me.who('.ed-itself'), seen = me.seen(me.one('.ed-itself .little')), pages = me.all('.little').filter(el => !el.closest('.ed-itself')).filter(me.seen).length;
  check(`${at}: he is there as he is on the screen, but without that one`, { plays: him.design.plays ?? null, look: him.look.id, outfit: him.outfit, seen, pages }, !him.design.plays?.length && /^gold\b/.test(him.look.id) && him.outfit.head === 'tophat' && seen && !pages);
  // (What he looks like, and how he stands: an animation of somebody's changes only the first, the thrust the second.)
  const looks = new Set(), poses = new Set();
  // (On a busy computer a few pictures are all there is in that time: then it goes on until there are enough.)
  for (const from = performance.now(), took = () => performance.now() - from; took() < 2500 || (poses.size <= 8 && took() < 15000); await pause(16)) { looks.add(him.pose.variant ?? ''); poses.add(JSON.stringify([him.x, ...Object.values(him.pose).filter(one => typeof one === 'number')].map(one => Math.round(one * 10)))); }
  check(`${at}: and does his own`, { looks: [...looks], poses: poses.size }, poses.size > 8 && ![...looks].some(one => one.startsWith(own)) && me.one('.ed-itself-line p').textContent === '');
  await me.click('back'); await pause(60);
  check(`${at}: the bar’s Back leads to the page where one begins, and the keyboard to the way there`, me.focus(), !me.one('.ed-itself') && me.seen(me.one('.ed-begin')) && !me.on('itself:back') && me.focus() === 'begin:itself');
  // Beside the paper: All, and back again.
  await me.click(me.one('.ed-begin')); await until(() => me.all('.ed-picture').length, 'its pictures'); await pause(900);
  const places = me.places();
  await me.click('itself'); await me.click('itself:all');
  const tiles = me.all('.ed-itself .ed-tile').length, labels = me.all('.ed-itself .ed-tile b').map(el => el.textContent);
  check(`${at}: “All” has every move of his tab, and none somebody made`, tiles, tiles > 25 && !labels.includes('My thrust') && new Set(me.all('.ed-itself .ed-tile').map(el => el.dataset.focus)).size === tiles && me.places() === places);
  await me.click('itself:chariot:chariot'); await until(() => me.who('.ed-itself')?.moving, 'he sets off'); await me.click('itself:back'); await me.click('back'); await me.click('back'); await me.gone();
  check(`${at}: looked at and left, nothing is kept and nothing is chosen`, { drafts: me.animations.list('ares').drafts.length - ids }, stored() === before && chosen() === was && me.animations.list('ares').drafts.length === ids);
  await until(() => me.who('.menu > .little'), 'the page’s picture');
  me.close();
  for (const key of Object.keys(localStorage)) if (!ours.has(key) && /my-|companion\./.test(key)) localStorage.removeItem(key);
});
await part('a narrow window', async () => {
  const me = await open([430, 740]); await me.anew('attacks'); await me.click(me.one('.ed-begin')); await until(() => me.all('.ed-picture').length, 'its pictures'); await pause(300);
  await me.click('itself'); await me.click(THRUST); await until(() => me.who('.ed-itself'), 'Ares, alive'); await me.click('itself:other'); me.key('Escape'); await pause(60);
  check('it goes in a narrow window, too', me.focus(), !me.one('.ed-itself') && !!me.editor() && me.seen(me.on('itself')));
  me.close();
});
for (const key of Object.keys(localStorage)) if (!ours.has(key)) localStorage.removeItem(key);
return JSON.stringify(results);
