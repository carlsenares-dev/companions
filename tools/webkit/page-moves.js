// page-moves: 44 checks, on the preview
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
return JSON.stringify(results);
