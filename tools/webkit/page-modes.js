// page-modes: 43 checks, on the preview
const { check, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
localStorage.removeItem('preview.modes');
const me = await openFresh([760, 532], null, 'lively');
const toolbar = me.d.querySelector('#mode select');
const checked = key => me.on(key)?.getAttribute('aria-checked') === 'true';
const row = id => me.one('[data-line="' + id + '"]')?.textContent;
await part('Everyone', async () => {
  check('four modes replace the old settings', row('mode'), checked('mode:lively') && me.all('[data-line="mode"] button').length === 4 && !me.on('level') && !me.on('together'));
  me.on('mode:lively').focus();
  me.key('ArrowRight');
  await until(() => me.on('stay'), 'Wild');
  check('the keyboard chooses Wild in both places', me.focus(), toolbar.value === 'wild' && me.focus() === 'mode:wild');
  check('Wild counts down quietly', row('countdown'), row('countdown') === 'Back to Lively in 30 min' && !me.one('[data-line="countdown"]').closest('[aria-live], [role="status"]'));
  await me.click('stay');
  check('Stay hides the time', row('stay'), checked('stay') && !row('countdown'));
  me.key('z', { metaKey: true });
  await until(() => row('countdown'), 'the return time');
  check('Undo restarts the time without moving focus', me.focus(), !checked('stay') && me.focus() === 'stay');
  toolbar.value = 'ambient';
  toolbar.dispatchEvent(new me.w.Event('change'));
  await until(() => checked('mode:ambient'), 'the toolbar changes the menu');
  check('focus returns to the row', me.focus(), !me.on('stay') && me.focus().startsWith('mode:'));
  check('parties keep their switch', row('parties'), row('parties').includes('Not in Ambient') && !me.on('event:parties').hasAttribute('aria-disabled'));
  check('Ambient starts without snow or pointer play', row('snow'), me.runtime.inspect.inForce().kind === 'off' && !me.on('weather.fold') && !checked('event:pointer'));
  // (The last one in the list: times of one's own.)
  await me.click('weather'); me.key('End'); me.d.activeElement.click();
  await until(() => me.on('weather.every'), 'times of its own');
  await me.click('event:pointer');
  check('Ambient has every choice for snow', row('snow'), me.runtime.getOptions().weather.calm === 'snow' && ['weather.fold', 'weather.every', 'weather.lasts', 'weather.stop'].every(me.on));
  await me.click('mode:relaxed');
  check('Relaxed has the same menu for it', row('snow'), toolbar.value === 'relaxed' && me.on('weather').hasAttribute('aria-haspopup') && me.runtime.getOptions().pointer.calm === 'on');
});
me.close();

// Where a person can change what each mode does.
const MODES = ['ambient', 'relaxed', 'lively', 'wild'], EVENTS = ['parties', 'fights', 'bugs', 'evil', 'snow', 'pointer', 'naps'], SIZES = ['calm', 'playful', 'big', 'epic'], THEM = ['bit', 'clawd', 'tux', 'ares'];
const box = node => { const { left, top, width, height } = node.getBoundingClientRect(); return [left, top, width, height].map(Math.round); };
async function openChangeable(size, mode = 'lively', saved = {}) {
  for (const key of ['preview.modes', 'preview.modes.changes', 'weather.once', 'weather.started']) localStorage.removeItem(key);
  if (Object.keys(saved).length) localStorage.setItem('preview.modes.changes', JSON.stringify({ is: { 'modes.taken': '1', ...saved }, rev: 1 }));
  const me = await openFresh(size, null, mode, true);
  me.runtime.setOptions({ alive: true, companions: THEM });
  await me.runtime.ready(THEM);
  // (The page keeps its order until it's left: this is how somebody finds it who comes now.)
  if (size[0] >= 700) await me.click('appentry');
  await me.click('everyone');
  await pause(80);
  return me;
}
const isOn = node => node?.getAttribute('aria-checked') === 'true', keysIn = me => me.all('.of-mode [data-focus]').map(node => node.dataset.focus).filter(key => !['reset', 'weather.stop'].includes(key));
const texts = () => JSON.parse(localStorage.getItem('preview.modes.changes'))?.is ?? {};
async function openAll(me) { for (const size of SIZES) { const key = `all:${size}`; if (me.on(key)?.getAttribute('aria-expanded') === 'false') await me.click(key); } if (me.on('weather.fold')?.getAttribute('aria-expanded') === 'false') await me.click('weather.fold'); }
// (A last resort that Fights or "Less flashing" keeps away has no switch: then it is on.)
async function turn(me, key, to) { const node = me.on(key); if (node.getAttribute('role') === 'switch' && isOn(node) !== to) { await me.click(key); await until(() => me.on(key).getAttribute('role') !== 'switch' || isOn(me.on(key)) === to, key); } }

await part('a mode’s own switches', async () => {
  const me = await openChangeable([1040, 782]), { inspect } = me.runtime, heading = () => me.one('.mode-name').textContent;
  check('its name stands over them, and what counts in every mode apart', heading(), heading() === 'Lively' && me.one('.of-mode').compareDocumentPosition(me.on('size')) === 4 && !me.on('reset') && !me.one('.mode-head small'));
  const wrong = [], rows = {};
  let seen = 0;
  for (const mode of MODES) {
    await me.click(`mode:${mode}`);
    await until(() => me.one('.of-mode').dataset.mode === mode, mode);
    for (const [events, sizes] of [[false, false], [false, true], [true, false], [true, true]]) {
      for (const event of EVENTS) await turn(me, `event:${event}`, events);
      if (!events) await turn(me, 'size:epic', sizes);
      for (const size of SIZES) await turn(me, `size:${size}`, sizes);
      await openAll(me);
      for (const tile of me.all('.size .movetile')) {
        const key = tile.querySelector('.play-tile').dataset.focus.slice(5), [target, name] = key.includes(' ') ? key.split(' ') : [null, key], tick = tile.querySelector('.check');
        const whys = (target ? [target] : THEM).map(id => inspect.whyNot(id, name, { mode, screen: mode })).filter(Boolean);
        seen++;
        if (tick ? isOn(tick) !== whys.every(why => !why.length) : !whys.every(why => why.length)) wrong.push(`${mode}, events ${events}, sizes ${sizes}: ${key} ${tick?.getAttribute('aria-checked')} ${JSON.stringify(whys)}`);
      }
      if (me.one('[data-part="Epic"]').textContent.includes('Fights: off') === events) wrong.push(`${mode}: Epic says ${me.one('[data-part="Epic"] .size-head').textContent}`);
    }
    if (me.all('.of-mode :is(.sw, .check)').some(node => !isOn(node) && !node.dataset.focus.startsWith('weather.'))) wrong.push(`${mode}: not all of it is on`);
    rows[mode] = keysIn(me).join();
  }
  check('each row in each mode, with what is above it on and off, says what the engine says', wrong.length ? wrong.slice(0, 5) : `${seen} tiles`, !wrong.length && seen > 600);
  check('with everything on, the four modes have the same rows', Object.fromEntries(MODES.map(mode => [mode, rows[mode].split(',').length])), MODES.every(mode => rows[mode] === rows.ambient) && rows.ambient.length > 1000);
  me.close();
});

await part('pressed', async () => {
  const me = await openChangeable([1040, 782]), { runtime } = me, body = me.one('.body');
  const moved = [];
  for (const key of ['event:fights', 'size:calm', 'does:basketball']) {
    me.on(key).scrollIntoView({ block: 'nearest' });
    const node = me.on(key), was = isOn(node), at = body.scrollTop, place = box(node)[1];
    await me.click(key); await until(() => isOn(me.on(key)) !== was, key);
    if (me.on(key) !== node || me.focus() !== key || body.scrollTop !== at || box(node)[1] !== place) moved.push(`${key}: ${me.focus()}, ${place} to ${box(node)[1]}`);
  }
  check('a switch stays where it is, with the focus on it', moved, !moved.length);
  check('and is saved for this mode alone', texts(), texts()['modes.lively'] === '{"on":{"fights":false,"calm":false}}' && texts()['modes.all'] === '{"lively":{"does:basketball":false}}');
  await me.click(me.all('[data-part="Epic"] .link.is-off')[0]); await pause(80);
  check('“Fights: off” leads to that switch, and no mode is changed', me.focus(), me.focus() === 'event:fights' && runtime.inspect.mode === 'lively');
  await me.click('reset'); await until(() => me.on('reset')?.textContent === 'Undo', 'Undo in its place');
  check('Reset puts the mode back, and its Undo has its place and the focus', me.focus(), me.focus() === 'reset' && !texts()['modes.lively'] && !texts()['modes.all']);
  await me.click('reset'); await until(() => me.on('reset')?.textContent === 'Reset', 'Reset again');
  check('Undo brings all of it again', texts(), texts()['modes.lively'] === '{"on":{"fights":false,"calm":false}}' && !isOn(me.on('does:basketball')));
  await me.click('event:fights'); await until(() => isOn(me.on('event:fights')), 'Fights');
  me.key('z', { metaKey: true }); await until(() => !isOn(me.on('event:fights')), 'its Undo');
  check('a switch has its Undo with the keyboard, too', me.focus(), me.focus() === 'event:fights');
  const first = me.all('[data-part="Calm"] .play-tile').map(node => node.dataset.focus);
  runtime.setOptions({ companions: THEM.filter(id => id !== 'clawd') }); await pause(80);
  const without = me.all('[data-part="Calm"] .play-tile').map(node => node.dataset.focus);
  runtime.setOptions({ companions: THEM }); await pause(80);
  check('who goes is missing, the others stay in their order, and who comes again has its place', { first, without }, without.slice(0, 3).join() === first.filter(key => !key.startsWith('show:clawd')).join() && me.all('[data-part="Calm"] .play-tile').map(node => node.dataset.focus).join() === first.join());
  await me.click('all:calm'); await pause(60);
  const open = me.all('[data-part="Calm"] .theirs h4').map(node => node.textContent);
  check('“All” opens the rest right there, for everyone first', open, open.join() === 'Everyone,Bit,Clawd,Tux,Ares' && me.focus() === 'all:calm' && me.on('all:calm').getAttribute('aria-expanded') === 'true');
  runtime.setOptions({ companions: ['bit', 'tux'] }); await pause(80);
  check('also while somebody goes', me.focus(), me.all('[data-part="Calm"] .theirs h4').map(node => node.textContent).join() === 'Everyone,Bit,Tux' && me.focus() === 'all:calm');
  runtime.setOptions({ companions: ['bit'] }); await pause(80);
  const big = me.one('[data-part="Big"]');
  check('a size nobody has is pale and has no switch', big.textContent, big.matches('.nobodys') && !big.querySelector('button'));
  const unnamed = me.all('.page button').filter(node => !(node.getAttribute('aria-label') ?? node.textContent).trim()), twice = me.all('.page [data-focus]').map(node => node.dataset.focus).filter((key, i, all) => all.indexOf(key) !== i);
  check('every button has a name, and a key of its own', { unnamed: unnamed.length, twice }, !unnamed.length && !twice.length);
  me.close();
});

await part('the big picture', async () => {
  const me = await openChangeable([1040, 782]);
  await until(() => !me.one('.little').hasAttribute('data-still'), 'the picture lives');
  const tile = me.on('show:does:text').closest('.movetile'), hover = (type, related = null) => tile.dispatchEvent(new me.w.PointerEvent(type, { pointerType: 'mouse', relatedTarget: related })), plays = () => tile.matches('.now');
  hover('pointerenter'); await pause(100); hover('pointerleave'); await pause(300);
  check('a pointer that only passes starts nothing', plays(), !plays());
  hover('pointerenter'); await until(plays, 'the tile plays');
  hover('pointerleave'); await until(() => !plays(), 'it is over');
  check('a tile plays while the pointer is on it', true, true);
  await me.click('show:does:text'); await until(plays, 'it plays by a click'); hover('pointerleave'); await pause(150);
  check('by a click it goes on', plays(), plays());
  await me.click('show:naps'); await until(() => me.on('show:naps').getAttribute('aria-pressed') === 'true', 'a nap');
  check('a nap can be seen, one at a time', plays(), !plays());
  await me.click('show:naps'); await pause(80);
  me.close();
});

await part('snow', async () => {
  const me = await openChangeable([1040, 782], 'ambient'), { inspect } = me.runtime;
  await until(() => !me.on('weather.now').hasAttribute('aria-disabled'), 'snow can be asked for');
  await me.click('weather.now'); await until(() => me.on('weather.stop'), 'it snows');
  check('it snows once while the switch is off, and nothing is changed', texts(), inspect.inForce().kind === 'snow' && !isOn(me.on('event:snow')) && !texts()['modes.ambient'] && !me.on('reset') && !me.on('weather.often'));
  const rows = () => me.all('[data-focus^="weather."]').map(node => node.dataset.focus).filter(key => !['weather.now', 'weather.stop'].includes(key));
  const over = (key, y = 0.5) => { const node = me.on(key), [left, top, wide, high] = box(node); node.dispatchEvent(new me.w.PointerEvent('pointerover', { pointerType: 'mouse', bubbles: true, clientX: left + wide / 2, clientY: top + high * y })); };
  check('how it snows is there as long, without how often', rows(), rows().join() === 'weather.fold');
  await me.click('weather.fold'); await until(() => me.on('weather.balls'), 'the rows');
  await me.click('weather.piles'); await until(() => isOn(me.on('weather.piles')), 'piles up fast');
  over('weather.piles');
  await me.click('weather.stop'); await until(() => !me.on('weather.stop'), 'it is over'); await pause(80);
  check('it can be stopped, and nothing goes from under the pointer', { focus: me.focus(), rows: rows() }, me.focus() === 'weather.now' && rows().includes('weather.piles'));
  over('event:snow'); await pause(80);
  check('above them it lets them go', rows(), !rows().length && me.focus() === 'weather.now');
  await me.click('weather.now'); await until(() => me.on('weather.balls'), 'the rows again');
  me.on('weather.balls').focus(); me.runtime.commands.stopSnow(); await until(() => !me.on('weather.stop'), 'it is over again'); await pause(80);
  check('nor does one that has the focus', me.focus(), me.focus() === 'weather.balls');
  me.on('event:naps').focus(); await pause(80);
  check('they go when it has left them', { focus: me.focus(), rows: rows() }, me.focus() === 'event:naps' && !rows().length);
  me.close();
});

// The words themselves: where a text is, and not the box it stands in.
function wordsIn(me, node) {
  const all = [], walk = me.d.createTreeWalker(node, 4);
  while (walk.nextNode()) if (walk.currentNode.data.trim()) { const range = me.d.createRange(); range.selectNodeContents(walk.currentNode); all.push(...[...range.getClientRects()].map(({ left, top, right, bottom }) => ({ text: walk.currentNode.data, left, top, right, bottom }))); }
  return all;
}
await part('who has it otherwise', async () => {
  const off = (...names) => JSON.stringify({ lively: Object.fromEntries(names.map(name => [`does:${name}`, false])) }), some = ['text', 'party.join', 'party.host', 'fight.duel', 'fight.evil'];
  for (const size of [[1040, 782], [380, 720]]) {
    const me = await openChangeable(size, 'lively', { 'modes.lively': '{"on":{"evil":true}}', 'modes.of.bit': off(...some, 'pests', 'pointer'), 'modes.of.tux': off('party.join', 'party.host', 'pests', 'pointer'), 'modes.of.clawd': off('fight.duel', 'pests', 'pointer'), 'modes.of.ares': off('fight.duel', 'pests', 'pointer') });
    const [epic, inFights] = wordsIn(me, me.one('[data-part="Epic"] h3')), usual = inFights.left - epic.right, events = [], tiles = [], crossed = [];
    for (const event of ['parties', 'fights', 'bugs', 'evil', 'pointer']) {
      const [name] = wordsIn(me, me.one(`[data-line="${event}"] > .name`)), says = wordsIn(me, me.on(`except:${event}`));
      const isBeside = says[0].top < name.bottom - 2, isRight = says.length === 1 && (isBeside ? says[0].left - name.right >= usual - 0.5 : Math.abs(says[0].left - name.left) < 1 && says[0].top - name.bottom < 6);
      if (!isRight) events.push([event, isBeside ? says[0].left - name.right : says[0].top - name.bottom, usual]);
    }
    check(`${size[0]} wide: who takes no part in an event stands beside its name, with the usual gap, or under it`, events, usual > 4 && !events.length);
    const tile = me.on('except:does:text').closest('.movetile'), name = wordsIn(me, tile.querySelector('.name')).at(-1), says = wordsIn(me, me.on('except:does:text')), other = me.all('[data-part="Calm"] .movetile').find(node => node.querySelector('small')), whose = wordsIn(me, other.querySelector('small'))[0], its = wordsIn(me, other.querySelector('.name')).at(-1);
    if (Math.abs((says[0].top - name.bottom) - (whose.top - its.bottom)) > 2 || Math.abs((says[0].left - name.left) - (whose.left - its.left)) > 1) tiles.push([says[0], name, whose, its]);
    if (says.at(-1).bottom > tile.getBoundingClientRect().bottom + 0.5) tiles.push(['below its tile', says.at(-1).bottom, tile.getBoundingClientRect().bottom]);
    check(`${size[0]} wide: who doesn’t do it stands where the tiles beside it say whose they are`, tiles, !tiles.length);
    const lines = me.all('.page .body *').filter(node => node.getClientRects().length && !node.closest('svg')).flatMap(node => { const { left, right, top, bottom } = node.getBoundingClientRect(), { borderTopWidth, borderBottomWidth } = me.w.getComputedStyle(node); return [parseFloat(borderTopWidth) && { left, right, y: top }, parseFloat(borderBottomWidth) && { left, right, y: bottom }].filter(Boolean); });
    for (const words of wordsIn(me, me.one('.page .body'))) for (const { left, right, y } of lines) if (left < words.right && right > words.left && y > words.top + 1 && y < words.bottom - 1) crossed.push([words.text, y]);
    check(`${size[0]} wide: no dividing line goes through any words`, crossed.length ? crossed : `${lines.length} lines`, lines.length > 8 && !crossed.length);
    me.close();
  }
});

await part('every size', async () => {
  for (const size of [[1040, 782], [760, 532], [380, 720]]) {
    // (With who has it otherwise under each tile and each event where that can stand.)
    const names = ['text', 'party.join', 'party.host', 'fight.duel', 'pests', 'fight.evil', 'nap', 'pointer'], off = JSON.stringify({ wild: Object.fromEntries(names.map(name => [`does:${name}`, false])) });
    const me = await openChangeable(size, 'wild', { 'modes.wild': '{"on":{"naps":true}}', 'modes.of.tux': off, ...(size[0] === 760 && { 'modes.of.bit': off }) }), wrong = [];
    for (const key of ['does:text', ...EVENTS.filter(event => event !== 'snow')]) if (!/^All but (Tux|2)$/.test(me.on(`except:${key}`)?.textContent)) wrong.push(`${key} doesn’t say who has it otherwise`);
    await openAll(me); await pause(80);
    for (const node of me.all('.page .body, .page .body *')) {
      if (!me.seen(node) || node.matches('.sw, .sw *, .still *, input') || node.closest('svg')) continue;
      const [left, , wide] = box(node);
      if (left < 0 || left + wide > size[0]) wrong.push(`${node.dataset.focus ?? node.className} is outside: ${[left, wide]}`);
      if (node.matches('.name, .btn, .value, .is-off') && node.scrollWidth > node.clientWidth + 1) wrong.push(`${node.textContent.slice(0, 30)} is cut off`);
    }
    check(`${size[0]} wide: nothing is outside or cut off`, wrong.slice(0, 6), !wrong.length);
    me.close();
  }
});
return JSON.stringify(results);
