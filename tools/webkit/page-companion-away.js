// page-companion-away: 18 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): what somebody made for a companion that isn't here, on “Yours” and on “Recently
// deleted”, as it is seen and with the keyboard, in the two sizes of the app's window. What of it is there when, on both hosts and with lists that
// can't be read, is tools/companion-away.test.mjs. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { newMadeId } = await import('/engine/made-file.js');
const { check, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const { createPlayWork } = await import('/maker/editor/play-work.js'), { openColoring } = await import('/maker/coloring.js');
const { source } = await (await fetch('/tools/maker/saved-free-1.json')).json(), { build } = await import('/maker/plans/free.js');
document.querySelector('#settings').scrollIntoView();
const text = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);

// A window in which somebody has begun an animation for the jellyfish, which the app hasn't got any more, and has deleted a skin and an animation of
// their Rex, and then Rex.
async function open(size) {
  const me = await openFresh(size), rex = newMadeId(), { design } = build(source, { name: 'Rex' });
  me.runtime.setOptions({ alive: false });
  async function animation(whose, as, name, isUsed) {
    const { id, editor } = await me.animations.open(whose, { as }), work = createPlayWork({ ...editor, as, id, name });
    work.begin(work.ways()[0].id);
    const answer = isUsed ? await me.animations.use(whose, id, { ...work.result().out, name }) : await me.animations.keep(whose, id, work.result().out, name);
    if (answer.refused) throw new Error(`${name}: ${answer.refused.text}`);
    return id;
  }
  const drift = await animation('jellyfish', 'idle', 'Drift', false);
  me.runtime.removeDesign('jellyfish');
  const { refused } = await me.made.addDrawn(rex, { design, source, name: 'Rex' });
  if (refused) throw new Error(refused.text);
  await until(() => me.runtime.inspect.all[rex], 'Rex');
  const { id: party, editor } = await me.skins.open(rex), coloring = openColoring(editor.design, { id: party, name: 'Party' });
  coloring.choose([Object.keys(editor.design.body.palette)[0]], '#e5484d');
  await me.skins.use(rex, party, { skin: coloring.result(), name: 'Party' });
  const hop = await animation(rex, 'sleep', 'Doze', true);
  for (const answer of [await me.skins.remove(rex, party), await me.animations.remove(rex, hop, me.animations.list(rex)), await me.drafts.remove(rex)]) if (answer.refused) throw new Error(answer.refused.text);
  await until(() => !me.runtime.inspect.all[rex], 'Rex is gone');
  const box = node => node.getBoundingClientRect();
  return Object.assign(me, {
    rex, drift, party, hop, tiles: () => me.all('.page .tile'), named: name => me.tiles().find(tile => tile.querySelector('.name')?.textContent.startsWith(name)),
    says: name => [...me.named(name).querySelectorAll('small, .waits')].map(one => one.textContent).join(' | '),
    async page(key) { await me.click('makeentry'); await until(() => me.on(key), key); await pause(80); await me.click(key); await pause(80); },
    // What goes over the edge of its tile, or of the page.
    wide() {
      const page = box(me.one('.page > .body'));
      return me.tiles().flatMap(tile => [...tile.querySelectorAll('.sign, .name > span, small, .waits, .btn')].filter(node => { const at = box(node), its = box(tile); return at.left < its.left - 1 || at.right > its.right + 1 || at.right > page.right + 1 || node.scrollWidth > node.clientWidth + 1 && !node.matches('span'); }).map(node => node.textContent));
    },
    // Presses what has the keyboard, as the browser does for Enter on a button.
    async enter() { me.d.activeElement.dispatchEvent(new me.w.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })); await pause(80); },
  });
}

// What this page has kept: gone before the next window. (Not what was there before.)
const ours = Object.keys(localStorage).filter(key => /my-/.test(key));
const cleared = () => { for (const key of Object.keys(localStorage)) if (/my-|companion\./.test(key) && !ours.includes(key)) localStorage.removeItem(key); };

// ---------- what is seen ----------
for (const size of [[1040, 720], [760, 560]]) await part(size.join(' x '), async () => {
  const me = await open(size), at = size.join(' x '), first = text('made.bin.first', { name: 'Rex' }), seen = node => !!node && me.seen(node) && node.getBoundingClientRect().height > 8;
  await me.page('make:yours');
  check(`${at}: an unfinished animation is there without its companion, and says so`, me.says('Drift'), me.tiles().length === 1 && me.says('Drift') === `${text('make.unfinished', { what: STRINGS['make.animation'] })} | ${STRINGS['made.no.companion']}`);
  check(`${at}: with the sign of a file, and all of it on its tile`, me.wide(), seen(me.named('Drift').querySelector('.sign .ic')) && !me.wide().length);
  me.on(`more:animation jellyfish ${me.drift}`).focus();
  await me.enter();
  const items = me.all('.pop button').map(one => one.textContent);
  check(`${at}: with the keyboard it can be discarded, and nothing else`, `${items}; ${me.d.activeElement.textContent}`, items.join() === STRINGS['made.discard'] && me.d.activeElement.textContent === STRINGS['made.discard']);
  await me.enter(); await until(() => me.on(`own:undo:${me.drift}`), 'its Undo');
  check(`${at}: its Undo stands in its place, and has the keyboard`, `${me.focus()}; ${me.named(text('made.discarded', { name: 'Drift' }))?.textContent}`, me.focus() === `own:undo:${me.drift}` && !!me.named(text('made.discarded', { name: 'Drift' })) && me.tiles().length === 1);
  await me.enter(); await until(() => me.named('Drift') && me.on(`own:${me.drift}`), 'the animation');
  check(`${at}: and brings it back, with the keyboard on it`, me.focus(), me.focus() === `own:${me.drift}`);

  await me.page('made:bin');
  const waiting = ['Party', 'Doze'].map(name => me.named(name));
  check(`${at}: what was deleted before its companion says whose it is and what comes first`, ['Party', 'Doze'].map(me.says), ['Party', 'Doze'].every((name, i) => me.says(name).startsWith(text(['editor.skin.title', 'editor.play.title'][i], { name: 'Rex' })) && me.says(name).endsWith(first)) && waiting.every(tile => seen(tile.querySelector('.waits')) && !tile.querySelector('button')));
  check(`${at}: each with its picture, and all of it on its tile`, me.wide(), me.tiles().length === 3 && me.tiles().every(tile => seen(tile.querySelector('.sign canvas'))) && !me.wide().length);
  const back = me.all('.page .tile button');
  check(`${at}: only the companion itself can be brought back, and the keyboard finds that alone`, back.map(one => one.getAttribute('aria-label')), back.length === 1 && back[0].getAttribute('aria-label') === text('made.bin.backOne', { name: 'Rex' }));
  back[0].focus(); await me.enter(); await until(() => me.runtime.inspect.all[me.rex] && me.title() === 'Rex', 'Rex on his page');
  await me.page('made:bin');
  check(`${at}: he’s back, and the others have their button`, me.tiles().map(tile => tile.textContent), me.tiles().length === 2 && me.tiles().every(tile => tile.querySelector('.btn')?.textContent === STRINGS['made.bin.back'] && !tile.querySelector('.waits')));
  me.close();
}).finally(cleared);
return JSON.stringify(results);
