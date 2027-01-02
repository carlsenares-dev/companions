// page-moves: 63 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): the moves of one companion, the second tab of its page. What stands
// around it is page-frame.js; which move stands where, for all companions, is tools/menu-moves.test.mjs. Here are what a click, the
// keyboard and the engines' layout do with it. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();
const box = node => { const { left, top, right, bottom } = node.getBoundingClientRect(); return { left, top, right, bottom, width: right - left, height: bottom - top }; };
const isIn = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;

// A window with a companion's moves open. stills: { its id: { key: at } }, the file that says which still pictures there are.
async function open(id, { size, way = 'tiles', stills = {}, on = [id] } = {}) {
  const me = await openFresh(size), fetched = me.w.fetch.bind(me.w), asked = [];
  me.w.fetch = async (url, ...more) => {
    const whose = String(url).match(/companions\/([\w-]+)\/stills\.json$/)?.[1];
    if (!whose) return fetched(url, ...more);
    asked.push(whose);
    const its = stills[whose];
    return new me.w.Response(its ? JSON.stringify(Object.fromEntries(Object.entries(its).map(([key, at]) => [key, { at }]))) : '', { status: its ? 200 : 404 });
  };
  me.runtime.setPreference('panel.moves', way);
  me.runtime.setOptions({ companions: on, alive: false });            // (nobody does anything of its own meanwhile)
  const more = {
    asked, frame: menu(me), told: () => me.one('.told').textContent, body: () => me.one('.page > .body'),
    does: (which = id) => me.runtime.getCompanion(which).does ?? {}, gen: (which = id) => me.runtime.inspect.all[which].gen,
    tile: row => me.on(`does:${row}`)?.closest('.movetile, .move'), isOn: row => me.on(`does:${row}`).getAttribute('aria-checked') === 'true',
    // (All its Show me, by their keys: `show:<move>:<key>`.)
    shows: () => me.all('.page [data-focus^="show:"]'), show: key => me.shows().find(node => node.dataset.focus.endsWith(`:${key}`)),
    plays: () => me.shows().filter(node => node.getAttribute('aria-pressed') === 'true').map(node => node.dataset.focus.split(':').slice(2).join(':')),
    async moves(which) { me.panel.choose(which); await pause(40); await me.click('tab:moves'); await pause(80); },
  };
  Object.assign(me, more);
  await me.moves(id);
  return me;
}

let me = await open('bit');
await part('as tiles, without pictures', async () => {
  check('it opens, with its name', me.title(), me.title() === 'Bit' && me.on('tab:moves').getAttribute('aria-selected') === 'true' && !!me.one('.list .lit [data-item="bit"], .list .lit[data-item="bit"]'));
  const titles = me.all('.moves-of').map(node => node.dataset.part);
  check('its groups stand in their order', titles, titles.join() === ['moves.walk', 'editor.sleep', 'moves.travel', 'moves.free', 'editor.when.dance', 'moves.attacks', 'moves.basics'].map(key => STRINGS[key]).join());
  check('without pictures a tile has its sign and its name', me.shows().length, me.shows().length > 8 && !me.one('.still') && !me.one('.film') && me.shows().every(node => node.querySelector('.ic') && node.querySelector('.name').textContent.trim()));
  check('and nothing around its check mark', me.w.getComputedStyle(me.one('.movetile .check.on > span')).filter, me.w.getComputedStyle(me.one('.movetile .check.on > span')).filter === 'none');
  check('its file of pictures is asked for once', me.asked, me.asked.join() === 'bit');
  // (The first of them that is there: which ones a companion shares with the others changes with its own file.)
  const basic = () => me.all('.moves-of').find(node => node.dataset.part === STRINGS['moves.basics']).querySelector('.movetile');
  check('the basics are closed, with nothing but their name', me.on('moves:basics').textContent, me.on('moves:basics').getAttribute('aria-expanded') === 'false' && !basic() && me.on('moves:basics').textContent === STRINGS['moves.basics']);
  const head = me.on('moves:basics');
  await me.click('moves:basics'); await pause(60);
  check('a click opens them in view, and the keyboard stays where it was', me.focus(), me.on('moves:basics') === head && me.d.activeElement === head && head.getAttribute('aria-expanded') === 'true' && !!basic() && isIn(box(basic()), box(me.body())) && isIn(box(head), box(me.body())));
  await me.click('moves:basics');
  check('and another one closes them', String(!!basic()), !basic());
});

await part('a check mark', async () => {
  const [one] = me.runtime.inspect.all.bit.design.moves.idle, mark = me.on(`does:${one}`), tile = me.tile(one), before = box(tile), run = me.gen();
  await me.click(`does:${one}`); await pause(60);
  const now = box(me.tile(one));
  check('switches that one move, and no other', me.does(), JSON.stringify(me.does()) === JSON.stringify({ [one]: false }) && !me.isOn(one));
  check('nothing moves, and the keyboard is still on it', [now.top - before.top, now.height - before.height], me.tile(one) === tile && me.on(`does:${one}`) === mark && me.d.activeElement === mark && now.top === before.top && now.height === before.height && now.width === before.width);
  check('it doesn’t play', me.plays(), !me.plays().length && me.gen() === run);
  me.key('z', { metaKey: true }); await until(() => me.isOn(one), 'it is on again');
  check('Undo brings it back, and nothing stays saved', me.does(), !Object.keys(me.does()).length && me.told().includes(tile.textContent.trim()));
});

await part('playing', async () => {
  const [one, other] = me.runtime.inspect.all.bit.design.moves.idle, tile = me.show(one);
  await me.click(tile); await pause(300);                    // (one that can't be played is over by then)
  check('a click plays it, and its tile says so', me.plays(), me.plays().join() === one && tile.closest('.movetile').classList.contains('now') && me.d.activeElement === tile);
  me.panel.refresh(); await pause(40);
  check('redrawing the page leaves it playing', me.plays(), me.plays().join() === one && tile.isConnected);
  await me.click(tile); await pause(60);
  check('a second click stops it', me.plays(), !me.plays().length && !tile.closest('.movetile').classList.contains('now'));
  check('and nobody says that it failed', me.told(), !me.told().includes(STRINGS.showFailed));
  await me.click(tile); await pause(60);
  await me.click(me.show(other)); await pause(60);
  check('another move takes its place', me.plays(), me.plays().join() === other);
  await me.click('tab:looks'); await me.click('tab:moves'); await pause(60);
  check('and with the tab it’s over', me.plays(), !me.plays().length);
});

// (File basketball needs more room than the big picture has: it plays on the screen, whatever else plays up there.)
await part('playing on the screen', async () => {
  const bin = 'recycle-bin', ball = 'basketball.throw', isHere = () => me.runtime.inspect.cast.some(({ design }) => design.id === bin);
  await me.moves(bin);
  await me.click(me.show(ball)); await until(isHere, 'it comes');
  await pause(300);
  await me.click(me.show(ball)); await until(() => !isHere(), 'it goes again');
  check('one that isn’t on the screen comes for it, and goes again when it’s stopped', me.runtime.getOptions().companions, !me.plays().length && me.runtime.getOptions().companions.join() === 'bit');
  me.runtime.setOptions({ companions: ['bit', bin] }); await pause(300);
  const before = me.gen(bin);
  await me.click(me.show(ball)); await until(() => me.gen(bin) > before, 'it plays');
  await pause(300);
  const run = me.gen(bin), was = me.plays();
  await me.click(me.show(ball)); await pause(60);
  check('a second click also stops one that plays there', was, was.join() === ball && !me.plays().length && me.gen(bin) > run);
  // Why one couldn't be played stands on its tile, which grows for it, and so do those beside it.
  const { play } = me.runtime.showMe, middle = node => { const { top, bottom } = box(node); return (top + bottom) / 2; };
  me.runtime.showMe.play = async () => ({ played: false, reason: 'partner' });
  await me.click(me.show(ball)); await pause(60);
  me.runtime.showMe.play = play;
  const tall = me.show(ball), beside = me.all('.page .movetile').filter(tile => tile.querySelector('.check') && Math.abs(box(tile).top - box(tall).top) < 1);
  const uneven = beside.filter(tile => Math.abs(middle(tile.querySelector('.check')) - middle(tile.querySelector('.name > span'))) > 1.5).map(tile => tile.textContent);
  check('beside a tile with more words the check marks stay level with the names', { high: box(tall).height, beside: beside.length, uneven }, tall.textContent.includes(STRINGS['moves.needsOther']) && box(tall).height > 40 && beside.length > 0 && !uneven.length);
  me.runtime.setOptions({ companions: ['bit'] });
  await me.moves('bit');
});

await part('Back while Show me is loading', async () => {
  const { mountSettings } = await me.w.eval("import('/ui/menu/menu.js')"), { runtime } = me, { play } = runtime.showMe;
  const [key] = runtime.inspect.all.bit.design.moves.idle, answers = [];
  for (const host of ['runtime', 'here', 'elsewhere']) {
    const root = me.d.createElement('div'), click = name => root.querySelector(`[data-focus="${name}"]`).click();
    root.style.cssText = 'width: 540px; height: 680px'; me.d.body.append(root);
    let release, answer;
    const wait = (id, move, how) => new Promise(done => { release = () => play(id, move, how).then(value => { answer = value; done(value); }); });
    if (host === 'runtime') runtime.showMe.play = wait;
    const panel = mountSettings({ root, runtime, ...(host !== 'runtime' && { showMe: wait, playsHere: host === 'here' }) });
    try {
      panel.choose('bit'); click('tab:moves');
      const before = me.gen();
      root.querySelector(`[data-focus^="show:"][data-focus$=":${key}"]`).click();
      click('back'); release();
      await until(() => answer || me.gen() !== before, 'a move or its answer');
      answers.push([host, answer?.reason, me.gen() === before]);
    } finally { runtime.showMe.play = play; panel.destroy(); root.remove(); }
  }
  check('nothing starts after Back on any host', answers, answers.every(([, why, still]) => why === 'replaced' && still));
});

await part('one that keeps still', async () => {
  const before = !!me.one('.page .note');
  me.runtime.setCompanion('bit', { activity: 'still' }); await pause(60);
  check('says that it does none of this by itself', me.one('.page .note')?.textContent, !before && me.one('.page .note')?.textContent === STRINGS['one.still']);
  me.runtime.setCompanion('bit', { activity: null }); await pause(60);
});

await part('its Activity', async () => {
  check('stands beside the tabs, with the screen’s level', me.one('.aside')?.textContent, me.on('level').textContent === STRINGS['moves.sameAsEveryone'].replace('{level}', 'Normal'));
  await me.click('level');
  const names = me.all('.pop button').map(node => node.querySelector('b').textContent), means = me.all('.pop button > b + span').map(node => node.textContent), list = box(me.one('.pop'));
  check('its menu has the levels and what each means, inside the window', [names, means, list], names.length === 7 && means.length === 6 && isIn(list, box(me.frame)));
  me.all('.pop button')[1].click(); await pause(60);
  check('a choice is taken', me.runtime.getCompanion('bit').activity, me.runtime.getCompanion('bit').activity === 'lively' && !me.one('.pop') && me.focus() === 'level');
  me.key('z', { metaKey: true }); await until(() => !me.runtime.getCompanion('bit').activity, 'it is as everyone again');
  await me.click('tab:looks'); await pause(40);
  check('with the looks it isn’t there', String(!!me.on('level')), !me.on('level'));
});

// (The preview's own row: chatting with Clawd.)
await part('a row of the host’s', async () => {
  await me.moves('clawd');
  const row = me.on('host:0:0'), chat = me.d.querySelector('#chatbar'), field = me.d.querySelector('#chatInput'), before = chat.classList.contains('open');
  await me.click(row); await pause(80);
  check('stands with what that one does when it’s free, and does what the host says: the chat opens, ready to write in', [row.textContent, row.closest('.moves-of').dataset.part, me.d.activeElement?.id], !before && chat.classList.contains('open')
    && row.closest('.moves-of').dataset.part === STRINGS['moves.free'] && row.textContent.includes(STRINGS.chatsWithYou) && me.d.activeElement === field && !me.plays().length);
  me.key('Escape', {}, field); await pause(60);
  check('and Escape closes it', chat.className, !chat.classList.contains('open') && me.title() === 'Clawd');
});
me.close();

await part('with pictures', async () => {
  const [first, second] = (await (await fetch('/companions/bit/design.json')).json()).moves.idle;
  me = await open('bit', { stills: { bit: { near: 0, nap: 1, [first]: 2 } } });
  await until(() => me.one('.film'), 'its pictures');
  const film = me.show(first).querySelector('.film'), still = film.parentElement, its = me.w.getComputedStyle(film), wide = box(film).width;
  check('each move has its own piece of the file', [its.backgroundPositionX, wide], me.all('.film').length === 3 && Math.abs(parseFloat(its.backgroundPositionX) + 2 * wide) < 1 && Math.abs(wide / box(film).height - 236 / 116) < 0.02 && its.backgroundImage.includes('/companions/bit/stills.png'));
  check('it fills its tile, whose edge cuts it', [wide, box(still).width], box(film).left <= box(still).left + 1 && box(film).right >= box(still).right - 1 && me.w.getComputedStyle(still).overflow === 'hidden');
  const without = me.show(second);
  check('one that nobody filmed stands with its sign and its name, as high as the others', without.textContent, !without.querySelector('.film') && !!without.querySelector('.still .ic') && without.textContent.trim() && box(without.querySelector('.still')).height === box(still).height);
  // (A picture can have any color at the place where a sign lies: the wormhole's upper end is as blue as the check mark.)
  const plate = me.w.getComputedStyle(still).backgroundColor, around = node => me.w.getComputedStyle(node).filter;
  check('the signs on a picture have the color of its ground around them, the check mark behind it, too', [plate, around(still.querySelector('.ic'))], [still.querySelector('.ic'), me.on(`does:${first}`).querySelector('span')].every(node => around(node).split(plate).length === 5) && me.w.getComputedStyle(me.on(`does:${first}`).querySelector('span')).backgroundImage.includes(plate));
  await me.click(`does:${first}`); await pause(60);
  check('switched off its picture is pale, and its name stays readable', me.w.getComputedStyle(me.show(first).querySelector('.film')).opacity, Number(me.w.getComputedStyle(me.show(first).querySelector('.film')).opacity) < 0.9 && me.w.getComputedStyle(me.show(first).querySelector('.name')).opacity === '1');
  me.close();
});

await part('the only attack that is left', async () => {
  me = await open('ares', { on: ['bit', 'ares'] });
  const marks = me.all('[data-focus^="does:attack."]').map(node => node.dataset.focus);
  for (const mark of marks.slice(1)) await me.click(mark);
  const last = me.on(marks[0]);
  check('is locked, the others can come back', marks.length, marks.length > 2 && last.getAttribute('aria-disabled') === 'true' && marks.slice(1).every(mark => !me.on(mark).hasAttribute('aria-disabled')));
  last.click(); await pause(60);
  check('a click on it says why, and changes nothing', me.told(), me.told() === STRINGS['moves.keepOne'] && last.getAttribute('aria-checked') === 'true');
  await me.click(marks[1]); await pause(40);
  check('and with a second one it’s free again', String(last.getAttribute('aria-disabled')), !me.on(marks[0]).hasAttribute('aria-disabled'));
  me.runtime.setOptions({ events: { bugs: false } }); await pause(60);
  await me.click('moves:basics'); await pause(40);
  me.on('does:pests').click(); await pause(60);
  check('what is off for everyone says so', me.told(), me.told() === STRINGS['moves.offForAll'] && !me.isOn('pests') && me.tile('pests').textContent.includes(STRINGS['moves.offForAll']));
  me.close();
});

await part('as groups', async () => {
  me = await open('ares', { way: 'groups', size: [760, 532], on: ['bit', 'ares'] });
  const isOpen = () => me.all('.grouprow[aria-expanded="true"]').map(node => node.dataset.focus);
  check('each group is a row that says what is on in it', me.on('moves:free').textContent, !isOpen().length && !me.shows().length && me.all('.grouprow').length === 7 && me.on('moves:free').querySelector('.count').textContent.length > 4 && !me.on('moves:walk').querySelector('.count'));
  await me.click('moves:travel'); await me.click('moves:attacks'); await pause(60);
  const its = box(me.on('moves:attacks').closest('section')), inner = box(me.body()), isWhole = isIn(its, inner), isFromTop = its.height > inner.height - 60 && its.top >= inner.top && its.top < inner.top + 40;
  check('one is open at a time, all of it in view, or from its name on when it’s higher than the page', [isOpen(), its, inner], isOpen().join() === 'moves:attacks' && (isWhole || isFromTop) && me.focus() === 'moves:attacks');
  const mark = me.all('[data-focus^="does:attack."]')[0], count = me.on('moves:attacks').querySelector('.count').textContent;
  await me.click(mark); await pause(60);
  check('a check mark in it counts at once', `${count}, ${me.on('moves:attacks').querySelector('.count').textContent}`, count !== me.on('moves:attacks').querySelector('.count').textContent && isOpen().join() === 'moves:attacks');
  const one = me.shows()[1];
  await me.click(one); await pause(300);
  check('a click on a name plays that move', me.plays(), me.plays().length === 1 && one.classList.contains('now'));
  await me.click(one); await pause(40);
  check('and a second one stops it', me.plays(), !me.plays().length);
  me.close();
});

// Whatever its size and the way it's shown: nothing beyond the edge, no two things over each other, and a check mark on its own move.
await part('every size', async () => {
  const wrong = [];
  let looked = 0;
  for (const size of [[1040, 752], [760, 532], [699, 700], [360, 640]]) {
    me = await open('ares', { size, on: ['bit', 'ares'], stills: { santa: { near: 0 } } });
    for (const id of ['ares', 'santa', 'bit']) for (const way of ['tiles', 'groups']) {
      me.runtime.setPreference('panel.moves', way);
      await me.moves(id);
      for (const row of way === 'tiles' ? ['basics'] : ['travel', 'attacks', 'basics']) {
        if (me.on(`moves:${row}`).getAttribute('aria-expanded') === 'false') await me.click(`moves:${row}`);
        const at = `${size[0]} ${id} ${way} ${row}`, body = me.body(), inner = box(body), moves = me.all('.page :is(.movetile, .move)'), boxes = moves.map(box);
        looked += moves.length;
        if (body.scrollWidth > body.clientWidth + 1) wrong.push(`${at}: it scrolls sideways`);
        if (box(me.on('level')).bottom > box(me.one('.tabs')).bottom - 2) wrong.push(`${at}: its Activity lies on the line`);
        if (way === 'groups' && new Set(boxes.map(({ left }) => left)).size !== (size[0] < 700 ? 1 : 2)) wrong.push(`${at}: ${size[0] < 700 ? 'more than one column' : 'not two columns'}`);
        for (const [i, move] of moves.entries()) {
          const mark = move.querySelector('.check'), name = move.querySelector('.name > span') ?? move.querySelector('.name') ?? move;
          if (boxes[i].left < inner.left - 1 || boxes[i].right > inner.right + 1) wrong.push(`${at}: ${move.textContent} is outside`);
          if (boxes.some((other, j) => j > i && boxes[i].left < other.right - 1 && other.left < boxes[i].right - 1 && boxes[i].top < other.bottom - 1 && other.top < boxes[i].bottom - 1)) wrong.push(`${at}: ${move.textContent} lies over another one`);
          if (name.scrollWidth > name.clientWidth + 1 && name.clientWidth) wrong.push(`${at}: ${move.textContent} is cut off`);
          if (mark && !isIn(box(mark), boxes[i])) wrong.push(`${at}: the check mark of ${move.textContent} isn’t on it`);
          if (mark && way === 'groups' && box(mark).left < box(name).right - 1) wrong.push(`${at}: the check mark of ${move.textContent} lies on its name`);
        }
      }
      if (way === 'tiles') await me.click('moves:basics');
    }
    // (Longer, letter by letter, as in the languages with the longest ones, until there is no room beside the tabs any more: it goes under them
    // then. How long that is depends on the computer's letters.)
    await me.moves('ares');
    const level = me.on('level'), words = level.querySelector('span') ?? level, beside = box(me.one('.tabs')).height, its = level.textContent.trim();
    let longer = its, isUnder = false;
    for (const letter of ` ${its} ${its}`) {
      (words === level ? level.firstChild : words).textContent = longer += letter;
      const tabs = box(me.one('.tabs')), at = box(level);
      isUnder ||= tabs.height > beside;
      if (at.right > tabs.right + 1 || at.bottom > tabs.bottom - 1 || !level.textContent.includes(longer)) { wrong.push(`${size[0]}: a longer Activity goes over the edge: “${longer}”, ${Math.round(at.right)} of ${Math.round(tabs.right)}`); break; }
    }
    if (size[0] === 760 && !isUnder) wrong.push('760: a longer Activity stays beside the tabs');
    me.close();
  }
  check('nothing is outside, cut off or over something else, with longer words either', wrong.slice(0, 8), looked > 300 && !wrong.length);
});

// ---------- where a person can change what each mode does ----------
const GROUPS = ['walk', 'sleep', 'travel', 'free', 'dances', 'attacks'], PEBBLE = 'my-000000007777';
const texts = () => JSON.parse(localStorage.getItem('preview.modes.changes'))?.is ?? {};
async function openModes(id, { size, mode = 'lively', way = 'tiles', on = [id], stills = true } = {}) {
  for (const key of ['preview.modes', 'preview.modes.changes']) localStorage.removeItem(key);
  // (Everyone, which comes first, asks for pictures too.)
  const without = w => { const fetched = w.fetch.bind(w); w.fetch = async (url, ...more) => (String(url).endsWith('/stills.json') ? new w.Response('', { status: 404 }) : fetched(url, ...more)); };
  const me = await openFresh(size, stills ? null : without, mode, true);
  Object.assign(me, {
    heading: () => me.one('.mode-head').textContent, mark: row => me.on(`does:${row}`), tile: row => me.on(`does:${row}`)?.closest('.movetile, .move'), isOn: row => me.mark(row)?.getAttribute('role') === 'checkbox' && me.mark(row).getAttribute('aria-checked') === 'true',
    group: key => me.all('.page section').find(node => node.dataset.part === STRINGS[{ sleep: 'editor.sleep', dances: 'editor.when.dance' }[key] ?? `moves.${key}`]), seenIn: key => [...me.group(key).querySelectorAll('.movetile, .move')].filter(node => me.seen(node) && node.offsetWidth), body: () => me.one('.page > .body'),
    async moves(which) { me.panel.choose(which); await pause(40); await me.click('tab:moves'); await pause(80); },
    async openAll() { for (const key of GROUPS) if (me.on(`moves:${key}`)?.offsetWidth && me.on(`moves:${key}`).getAttribute('aria-expanded') === 'false') await me.click(`moves:${key}`); await pause(40); },
    async choose(mode) { await me.click('mode'); await me.click(me.all('.pop button').find(node => (node.querySelector('b') ?? node).textContent.trim() === mode)); await pause(60); },
  });
  me.runtime.setPreference('panel.moves', way);
  me.runtime.setOptions({ companions: on, alive: false });
  await me.runtime.ready(on);
  await me.moves(id);
  return me;
}

await part('the switches of a mode', async () => {
  const me = await openModes('bit', { on: ['bit', 'ares'] }), [travel] = me.runtime.inspect.all.bit.design.moves.travel, top = row => { const { top, left, width, height } = box(me.tile(row)); return [top, left, width, height].map(Math.round).join(); };
  const name = box(me.one('.page h1')), kind = box(me.one('.page .head small'));
  check('what it is stands under its name', [name, kind], me.one('.page .head small').textContent === 'pixel' && kind.top >= name.bottom - 2 && Math.abs(kind.left - name.left) < 6);
  check('the page says whose switches these are, and has no basics', me.heading(), me.heading() === 'Lively' && !me.on('moves:basics') && me.all('.in-modes .moves-of').length === 6 && !me.one('.page').textContent.includes('Not in'));
  const before = top(travel), mark = me.mark(travel);
  await me.click(`does:${travel}`); await until(() => !me.isOn(travel), 'it is off');
  check('a press is saved for this one and this mode, nothing moves and the keyboard stays', texts(), texts()['modes.of.bit'] === JSON.stringify({ lively: { [`travel:${travel}`]: false } }) && top(travel) === before && me.d.activeElement === mark && me.mark(travel) === mark);
  await me.click('everyone'); await me.click('event:parties'); await until(() => texts()['modes.lively'], 'Parties are off');
  await me.moves('bit');
  const dances = me.group('dances'), off = dances.querySelector('.is-off');
  check('what is off for all of them is said once, and no switch there says that it happens', dances.textContent, off.textContent === 'Parties: off' && off.closest('.moves-head') && !dances.querySelector('.check') && dances.textContent.split('Parties: off').length === 2);
  await me.click(off); await pause(80);
  check('a click on that leads to its switch', [me.title(), me.focus()], me.title() === STRINGS.everyone && me.focus() === 'event:parties');
  me.key('z', { metaKey: true }); await until(() => !texts()['modes.lively'], 'Parties are on again');
  check('Undo goes back over both pages', texts(), !!texts()['modes.of.bit']);
  me.key('z', { metaKey: true }); await until(() => !texts()['modes.of.bit'], 'and the other one');
  await me.moves('bit');
  check('and its switch is on again', texts(), me.isOn(travel));
  await me.choose('Ambient');
  check('another mode of its own: those are its switches now, and it says what the others have', me.heading(), me.heading().startsWith('Ambient') && me.heading().includes('Lively') && !me.isOn(travel) && me.mark(travel).getAttribute('role') === 'checkbox' && me.focus() === 'mode');
  await me.choose('Still');
  check('at Still the page shows the switches it will have after that, and says so', me.heading(), me.heading() === 'LivelyBit now: Still' && me.isOn(travel));
  me.close();
});

await part('one row, and all of them', async () => {
  const me = await openModes('ares', { on: ['ares'], stills: false }), one = me.seenIn('free'), rows = nodes => new Set(nodes.map(node => Math.round(box(node).top))).size, [, all] = me.on('moves:free').textContent.match(/(\d+)/);
  check('a group is one row of tiles', one.length, rows(one) === 1 && one.length < +all && me.on('moves:free').getAttribute('aria-expanded') === 'false');
  const first = one.map(node => node.textContent), head = me.on('moves:free');
  await me.click('moves:free'); await pause(80);
  const open = me.seenIn('free').filter(node => !node.classList.contains('add'));
  check('the button opens the rest there, in view, and keeps the keyboard', [open.length, all, me.focus()], open.length === +all && me.d.activeElement === head && isIn(box(head), box(me.body())) && first.every((text, i) => text === STRINGS['moves.own.new'] || open[i].textContent === text));
  await me.click('moves:free'); await pause(60);
  check('and closes them', me.seenIn('free').length, me.seenIn('free').length === one.length && me.focus() === 'moves:free');
  // (No pictures here: then each one stands on its tile. The end of his spear is lower than his feet.)
  const stands = me.one('.stands canvas'), plate = box(stands.closest('.still')), its = box(stands), paint = stands.getContext('2d').getImageData(0, 0, stands.width, stands.height), ratio = stands.height / its.height, lowest = Math.round((plate.bottom - its.top) * ratio) - 1;
  const filled = y => Array.from({ length: paint.width }, (_, x) => paint.data[4 * (y * paint.width + x) + 3] > 99).filter(Boolean).length, spear = Math.max(...Array.from({ length: paint.height - 1 - lowest }, (_, i) => filled(lowest + 1 + i)));
  check('without a picture he stands on his feet, and his spear goes over the edge', { over: its.bottom - plate.bottom, feet: filled(lowest), spear }, its.bottom > plate.bottom + 1 && spear > 0 && filled(lowest) > 3 * spear);
  me.close();
});

await part('a tile somebody is on', async () => {
  const me = await openModes('bit'), play = me.one('.in-modes [data-focus^="show:"]'), tile = play.closest('.movetile'), isNow = () => play.getAttribute('aria-pressed') === 'true', send = type => tile.dispatchEvent(new me.w.PointerEvent(type, { pointerType: 'mouse' }));
  send('pointerenter'); await pause(100); send('pointerleave'); await pause(300);
  const passed = isNow();
  send('pointerenter'); await until(isNow, 'it plays');
  check('shows its move above, and a pointer that only passes starts nothing', String(passed), !passed && !me.d.activeElement?.closest('.movetile'));
  send('pointerleave'); await pause(60);
  check('until it leaves', String(isNow()), !isNow());
  me.close();
});

// A companion somebody made, with animations of its own: picked, and not.
async function withPebble(me) {
  const { build } = await import('/maker/plans/free.js'), { keepPlay } = await import('/maker/source.js'), { PAINT_LETTERS } = await import('/engine/made-source.js'), { drawing, marked } = await import('/tools/lib/drawn-sources.mjs');
  const colors = Object.fromEntries(['#3db4f5', '#1f78c2', '#ffffff', '#1b2a40'].map((color, i) => [PAINT_LETTERS[i], color])), inLetters = rows => rows.map(row => row.replace(/[A-D]/g, letter => PAINT_LETTERS['ABCD'.indexOf(letter)]));
  const art = inLetters(['AAAAAAAA', 'AAAAAAAA', 'ADAAAADA', 'AAACCAAA', 'AAACCAAA', 'AAAAAAAA', '.BB..BB.', '.BB..BB.']), other = inLetters(['BBBBBBBB', 'AAAAAAAA', 'ADAAAADA', 'AAACCAAA', 'AAACCAAA', 'AAAAAAAA', '.BB..BB.', '.BB..BB.']);
  let source = drawing(art, { kind: 'legs', colors, legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), arms: { how: 'added', row: 3, color: '#1f78c2' } });
  for (const [n, as, name, pick, more] of [[1, 'idle', 'Blue hat', true, { times: 1 }], [2, 'idle', 'Hat off', false, { times: 1 }], [3, 'sleep', 'Curls up', false, {}], [4, 'dance', 'Hat dance', true, {}]]) {
    const { problem, source: next } = keepPlay(source, { play: { as, id: `my-${String(5000 + n).padStart(12, '0')}`, name, view: 'front', pictures: [art, other].map(art => ({ art, ms: 200 })), ...more }, colors, follows: {} }, { pick });
    if (problem) throw new Error(`${name}: ${problem}`);
    source = next;
  }
  const { refused } = me.made.isMade(PEBBLE) ? {} : await me.made.addDrawn(PEBBLE, { design: build(source, { name: 'Pebble' }).design, source, name: 'Pebble' });
  if (refused) throw new Error(refused.text);
  me.runtime.setOptions({ companions: [PEBBLE] });
  await me.runtime.ready([PEBBLE]);
  await me.moves(PEBBLE);
}
await part('one that somebody made', async () => {
  const me = await openModes('bit'); await withPebble(me);
  const its = n => me.all('.in-modes .movetile.own').find(node => node.querySelector(`[data-focus$="${5000 + n}"]`)), mark = n => its(n).querySelector('.check'), isOn = n => mark(n).getAttribute('aria-checked') === 'true';
  check('its own animations stand first, and one that isn’t picked is a switch that is off', me.seenIn('free').map(node => node.textContent), me.seenIn('free')[0] === its(1) && isOn(1) && !isOn(2) && mark(2).getAttribute('role') === 'checkbox');
  await me.click(mark(2)); await until(() => isOn(2), 'it is on');
  me.key('z', { metaKey: true }); await until(() => !isOn(2), 'and off again');
  check('on picks it and ticks it, and one Undo takes both back', texts(), !texts()[`modes.of.${PEBBLE}`]);
  check('whether it sleeps is a switch, and how it does is a choice beside it', me.seenIn('sleep').map(node => node.textContent), me.mark('nap').getAttribute('role') === 'checkbox' && mark(3).getAttribute('role') === 'radio');
  me.close();
});

// Whatever its size and the way it's shown, in the quietest mode and with something off: nothing beyond the edge, over something else or cut off.
await part('every size, with modes', async () => {
  const wrong = [];
  let looked = 0;
  for (const size of [[1280, 860], [1040, 782], [760, 532], [480, 700], [380, 700]]) for (const mode of ['ambient', 'lively']) {
    const me = await openModes('ares', { size, mode });
    await withPebble(me);
    for (const id of ['ares', PEBBLE]) for (const way of ['tiles', 'groups']) for (const isOpen of [false, true]) {
      me.runtime.setPreference('panel.moves', way);
      await me.moves(id);
      if (isOpen) await me.openAll(); else if (way === 'tiles') for (const key of GROUPS) if (me.on(`moves:${key}`)?.offsetWidth && me.on(`moves:${key}`).getAttribute('aria-expanded') === 'true') await me.click(`moves:${key}`);
      const at = `${size[0]} ${mode} ${id} ${way} ${isOpen ? 'open' : 'closed'}`, body = me.body(), inner = box(body), all = me.all('.page :is(.movetile, .move, .moves-head, .mode-head, .grouprow)').filter(node => node.offsetWidth && me.seen(node)), boxes = all.map(box);
      looked += all.length;
      if (body.scrollWidth > body.clientWidth + 1) wrong.push(`${at}: it scrolls sideways`);
      for (const [i, node] of all.entries()) {
        if (boxes[i].left < inner.left - 1 || boxes[i].right > inner.right + 1) wrong.push(`${at}: ${node.textContent} is outside`);
        if (boxes.some((other, j) => j > i && boxes[i].left < other.right - 1 && other.left < boxes[i].right - 1 && boxes[i].top < other.bottom - 1 && other.top < boxes[i].bottom - 1)) wrong.push(`${at}: ${node.textContent} lies over another one`);
        for (const words of node.querySelectorAll('.name > span, .is-off, h2, .all')) if (words.clientWidth && words.scrollWidth > words.clientWidth + 1) wrong.push(`${at}: ${words.textContent} is cut off`);
      }
      if (way === 'tiles' && !isOpen) for (const key of GROUPS) {
        const tiles = me.seenIn(key), rows = new Set(tiles.map(node => Math.round(box(node).top))).size, hasMore = !!me.on(`moves:${key}`)?.offsetWidth, isAll = [...me.group(key).querySelectorAll('.movetile')].length === tiles.length;
        if (rows !== 1) wrong.push(`${at}: ${key} has ${rows} rows`);
        if (hasMore === isAll) wrong.push(`${at}: ${key} ${isAll ? 'has a button for nothing' : 'hides some without a button'}`);
      }
    }
    me.close();
  }
  check('each group is one row, and nothing is outside, cut off or over something else', wrong.slice(0, 8), looked > 600 && !wrong.length);
});
return JSON.stringify(results);
