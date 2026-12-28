// page-small: 45 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): the menu in small windows, and in those that are left of a usual one at 200
// and 400 percent zoom. What stops the companions can be reached in each, whatever opens keeps the keyboard's place, every switch and
// slider is high enough to hit, and every way back of the editor has its name. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();

const WINDOWS = { narrow: [340, 640], wider: [640, 480], 'low and wide': [900, 330], 'at 200 percent': [520, 391], 'at 400 percent': [260, 195] };
const CAST = ['bit', 'clawd', 'tux', 'cat', 'ghost', 'fox', 'chrome', 'clippy', 'ferris', 'santa'], LEAST = 24;      // (more of them than have room, so their rows are the low ones)
const NEW = ['makeentry', 'make:companion'];
// Each page, and what is pressed on the way there from the side bar.
const PAGES = { everyone: ['everyone'], add: ['add'], settings: ['appentry'], clicks: ['appentry', 'clicks'], looks: ['roster:clawd'], moves: ['roster:clawd', 'tab:moves'],
  make: ['makeentry'], 'something new': NEW, 'a skin for whom': ['makeentry', 'make:skin'] };

const isIn = (el, box) => { const at = el.getBoundingClientRect(); return at.top >= box.top - 0.5 && at.bottom <= box.bottom + 0.5 && at.left >= box.left - 0.5 && at.right <= box.right + 0.5; };
const middleOf = el => { const at = el.getBoundingClientRect(); return [at.left + at.width / 2, at.top + at.height / 2]; };
// How high the place is that takes a press meant for this one: along its middle, or beside that where something else lies there on purpose.
function tall(me, el) {
  el.scrollIntoView({ block: 'center' });
  const box = el.getBoundingClientRect(), middle = box.top + box.height / 2, takes = (x, y) => el.contains(me.d.elementFromPoint(x, y));
  return Math.max(...[0.5, 0.25, 0.75].map(part => {
    const x = box.left + box.width * part, reach = way => { let far = 0; while (far < LEAST && takes(x, middle + way * (far + 0.5))) far += 0.5; return far; };
    return takes(x, middle) ? reach(-1) + reach(1) + 0.5 : 0;
  }));
}

for (const [name, size] of Object.entries(WINDOWS)) await part(name, async () => {
  const me = await openFresh(size), frame = menu(me), isNarrow = size[0] < 700, now = () => me.d.activeElement;
  me.d.documentElement.style.overflow = 'hidden';          // (the preview's own page is wider than that, and its scroll bars would lie over the menu)
  me.runtime.setOptions({ alive: false, companions: CAST, weather: { kind: 'snow' }, events: {} }); await pause(60);
  const isHere = () => { const at = now(), its = at?.getBoundingClientRect(); return frame.contains(at) && me.seen(at) && its.bottom > 0 && its.top < size[1] && its.right > 0 && its.left < size[0]; };
  const isSeen = el => isIn(el, frame.getBoundingClientRect()) && el.contains(me.d.elementFromPoint(...middleOf(el)));
  const isHidden = () => me.on('hide').textContent === STRINGS['frame.show'];
  const where = () => `${now()?.dataset?.focus ?? now()?.className ?? now()?.localName}`;
  async function toList() { for (let n = 0; n < 6 && !me.seen(me.on('hide')); n++) await me.click('back'); }
  async function goTo(page) { await toList(); for (const key of PAGES[page]) { await until(() => me.on(key), `${key} on the way to ${page}`); await me.click(key); } await pause(60); }

  // ---------- what stops them ----------
  // (With the mouse or a finger: click() scrolls to a button, and fails when it can't be seen then.)
  await toList();
  await me.click('hide'); const hidden = isHidden();
  await me.click('hide');
  check(`${name}: “Hide everyone” can be pressed, and brings them back`, [hidden, isHidden()], hidden && !isHidden());
  for (const id of CAST) await me.click(`onscreen:${id}`);
  const left = me.runtime.getOptions().companions;
  check(`${name}: so can each one’s own switch`, left, !left.length);
  me.runtime.setOptions({ companions: CAST }); await toList(); await pause(60);
  // With the arrow keys, which don't scroll by themselves.
  me.on('everyone').focus();
  const list = me.one('.list'), lost = [];
  me.key('Home'); await pause(30);
  for (let n = 0; n < CAST.length + 4; n++) {
    if (!isSeen(now()) || !isIn(now(), list.getBoundingClientRect())) lost.push(where());
    me.key('ArrowDown'); await pause(30);
  }
  check(`${name}: whatever the arrow keys go to in the side bar is seen`, lost.length ? lost : where(), !lost.length && now().dataset.item === 'settings');
  await goTo('everyone');
  if (isNarrow) await me.click('back');
  check(`${name}: from a page it’s one step away`, frame.dataset.pane, me.seen(me.on('hide')));

  // ---------- the keyboard's place, and how high things are ----------
  const gone = [], low = [], cut = [];
  let opened = 0;
  const measured = new Set();
  function measure(page, part) {
    for (const el of me.all(`${part} :is([role="switch"], [role="checkbox"], [role="radio"], input[type="range"])`).filter(me.seen)) {
      const what = `${page}, ${el.dataset.focus ?? el.className}`;
      if (measured.has(what)) continue;
      measured.add(what);
      const high = tall(me, el);
      if (high < LEAST) low.push(`${what}: ${high}`);
    }
  }
  await toList(); measure('the side bar', '.list');
  for (const page of Object.keys(PAGES)) {
    await goTo(page);
    if (!isHere()) gone.push(`${page}: on ${where()}`);
    measure(page, '.page');
    // Whatever opens something: it, or what is in it, has the focus, and closed it's on it again.
    for (const key of me.all('.page :is([aria-expanded], [aria-haspopup])').filter(me.seen).map(node => node.dataset.focus)) {
      const node = me.on(key), isMenu = node?.hasAttribute('aria-haspopup');
      if (!node || node.getAttribute('aria-disabled') === 'true') continue;
      opened++;
      node.scrollIntoView({ block: 'nearest' }); await pause(40);      // (a small menu closes when its page scrolls)
      await me.click(key); await pause(30);
      if (!isHere() || (isMenu ? !now().closest('.pop') : now() !== me.on(key))) gone.push(`${page}, ${key} opened: on ${where()}`);
      if (isMenu && !isSeen(now())) cut.push(`${page}, ${key}: ${now().textContent}, where the keyboard is`);
      if (isMenu) for (const one of me.all('.pop button')) { one.scrollIntoView({ block: 'nearest' }); if (!isSeen(one)) cut.push(`${page}, ${key}: ${one.textContent}`); }
      if (isMenu) me.key('Escape'); else { measure(page, '.page'); await me.click(key); }
      await pause(30);
      if (now() !== me.on(key) || !me.seen(now())) gone.push(`${page}, ${key} closed: on ${where()}`);
    }
  }
  check(`${name}: nothing that opens loses the keyboard’s place`, gone.length ? gone : opened, !gone.length && opened > 10);
  check(`${name}: whatever is in a small menu can be reached`, cut, !cut.length);
  check(`${name}: each switch and slider is ${LEAST} pixels high to hit`, low.length ? low : measured.size, !low.length && measured.size > 20);
  await toList();
  check(`${name}: back in the side bar, the keyboard is there`, where(), isHere());

  // ---------- the editor's first pages ----------
  await goTo('something new'); await me.click('made:color'); await until(() => me.one('.ed-start [data-shape]'), 'the first question');
  const unnamed = [];
  for (const way of [null, 'picture', 'companion']) {
    if (way) { await me.click(`start:from:${way}`); await until(() => me.one('.ed-way'), `the page “${way}”`); }
    const backs = me.all('.companion-maker .ed-back').filter(me.seen);
    if (backs.length !== (way ? 2 : 1) || !backs.every(el => { const words = el.querySelector('span:not(.ic)'); return words?.textContent === STRINGS['editor.back'] && me.seen(words); })) unnamed.push(`${way ?? 'the question'}: ${backs.map(el => el.outerHTML.slice(0, 90))}`);
    if (!isHere()) unnamed.push(`${way ?? 'the question'}: the keyboard is on ${where()}`);
    if (way) { me.key('Escape'); await until(() => !me.one('.ed-way'), 'the question again'); }
  }
  check(`${name}: every way back in the editor has its name, and the keyboard is on its page`, unnamed, !unnamed.length);
  me.close();
});

return JSON.stringify(results);
