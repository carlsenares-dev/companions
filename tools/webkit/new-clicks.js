// new-clicks: 23 checks, on the preview
// Runs inside the preview with the new menu (tools/check-menu.mjs): which companions open the menu when they're clicked, a page that is
// opened from Settings. Who is in it, the rule and its exceptions are tools/menu-settings.test.mjs; here is what only a browser knows. What
// stands around it is new-frame.js. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();
const box = node => { const { left, top, width, height } = node.getBoundingClientRect(); return [left, top, width, height].map(Math.round); };
const told = me => me.one('.told').textContent, undo = me => me.key('z', { metaKey: true });
const all = me => me.all('.whos .sw'), first = me => [...me.one('.whos').querySelectorAll('.sw')].map(node => node.dataset.focus.slice(7)), isOn = node => node.getAttribute('aria-checked') === 'true';
async function open(size, on = ['bit', 'clawd', 'tux']) {
  const me = await openFresh(size);
  me.runtime.setOptions({ companions: on });
  me.panel.openApp(); await pause(40);
  await me.click('clicks'); await pause(60);
  return me;
}

let me = null;
await part('the page', async () => {
  me = await open();
  check('it opens from Settings, with its name', me.title(), me.title() === STRINGS['clicks.title'] && !!me.one('.list .lit[data-item="settings"]') && !!me.on('back'));
  const those = me.runtime.getCompanions(), keys = all(me).map(node => node.dataset.focus);
  check('everybody has a switch, once, with a name', [keys.length, those.length], keys.length === those.length && new Set(keys).size === keys.length && all(me).every(node => node.getAttribute('aria-label')));
  check('those on the screen stand on top', first(me), first(me).join() === 'bit,clawd,tux' && me.one('.body h2').textContent === STRINGS.onScreen);
  const canvases = me.all('.whos canvas'), drawn = () => canvases.filter(node => node.width !== 300).length;
  await until(() => drawn() > 10, 'the pictures that are seen');
  check('only the pictures near what is seen are drawn', `${drawn()} of ${canvases.length}`, drawn() < canvases.length);
  check('all switches of a column stand under each other', new Set(all(me).map(node => box(node)[0])).size, new Set(all(me).map(node => box(node)[0])).size === 3);
});

await part('a switch', async () => {
  const body = me.one('.body'), node = all(me).at(-5), key = node.dataset.focus;
  node.scrollIntoView({ block: 'center' }); await pause(40);
  const at = [body.scrollTop, box(node)].join();
  await me.click(key); await pause(60);
  check('far down on the page: the same one after a press, where it was, with the focus on it', [isOn(node), at], !isOn(node) && me.on(key) === node && me.focus() === key && [body.scrollTop, box(node)].join() === at);
  undo(me); await pause(60);
  check('it has its Undo', told(me), isOn(node) && told(me).includes(STRINGS['clicks.title']));
  await me.click('onscreen:tux'); await until(() => !me.runtime.getOptions().companions.includes('tux'), 'Tux has gone');
  await pause(60);
  check('who leaves the screen meanwhile stays where it stands', first(me), first(me).join() === 'bit,clawd,tux');
});

await part('all of them', async () => {
  const before = all(me);
  me.one('.body').scrollTop = 0;
  await me.click('allOff'); await pause(60);
  check('“All off” switches everybody off, and they are the same switches', all(me).filter(isOn).length, !all(me).some(isOn) && all(me).every((node, i) => node === before[i]) && me.focus() === 'allOff');
  await me.click('clicks:bit'); await me.click('clicks:clawd');
  await me.click('back'); await pause(40);
  check('Settings says who is left', me.on('clicks').textContent, me.on('clicks').textContent.endsWith('Bit and Clawd') && me.focus() === 'clicks');
  await me.click('clicks'); await pause(40);
  await me.click('allOn'); await pause(60);
  check('“All on” switches everybody on', all(me).filter(isOn).length, all(me).every(isOn));
  for (let i = 0; i < 3; i++) { undo(me); await pause(40); }
  check('each of them is one Undo', [all(me).filter(isOn).length, told(me)], !all(me).some(isOn) && told(me).includes('Bit'));
  undo(me); await pause(40);
  check('and “All off” too', told(me), all(me).every(isOn) && told(me).includes(STRINGS.allOff));
});

await part('the keyboard', async () => {
  const stops = me.all('.body .sw').filter(node => node.tabIndex >= 0).length, parts = me.all('.body section').length;
  check('each part is one stop for the Tab key', [stops, parts], stops === parts && parts > 5);
  const those = [...me.all('.whos')[1].querySelectorAll('.sw')].map(node => node.dataset.focus);
  me.on(those[0]).focus();
  me.key('ArrowRight'); const right = me.focus(); me.key('End'); const end = me.focus(); me.key('Home');
  check('the arrow keys, Home and End go on from there', [right, end, me.focus()], those.length > 3 && right === those[1] && end === those.at(-1) && me.focus() === those[0]);
});

await part('the search', async () => {
  me.on('clicks:bit').focus();
  me.key('t');
  const field = me.on('find');
  check('what is typed anywhere goes into it', me.focus(), me.focus() === 'find');
  const type = async text => { field.value = text; field.dispatchEvent(new me.w.InputEvent('input', { bubbles: true })); await pause(60); }, [x] = box(field);
  await type('foldi');
  check('it shows whom it finds, and nothing that would hold for everybody', [all(me).map(node => node.dataset.focus), !!me.on('allOn')], all(me)[0].dataset.focus === 'clicks:explorer' && !me.on('allOn') && !me.on('allOff') && me.focus() === 'find' && me.on('find') === field);
  check('the field stays where it is', [x, box(field)[0]], box(field)[0] === x);
  await me.click('clicks:explorer'); await pause(40);
  check('who is found can be switched, and stays there', isOn(me.on('clicks:explorer')), !isOn(me.on('clicks:explorer')));
  await type('qqqq'); await pause(700);
  const none = me.one('.nobody').textContent;
  const heard = me.one('.said[role="status"]').textContent;
  await me.click('showAll'); await pause(40);
  check('nobody found: it says so aloud, and leads back to all', [none, heard, me.focus()], heard === STRINGS['add.none'] && none.startsWith(heard) && first(me)[0] === 'bit' && !!me.on('allOn') && me.focus() === 'find');
  me.close();
});

await part('every size', async () => {
  for (const [width, height] of [[1040, 752], [760, 532], [360, 640]]) {
    me = await open([width, height]);
    const wrong = [], look = how => {
      for (const node of me.all('.above *, .body, .body *')) {
        if (!me.seen(node) || node.matches('.sw, .sw *, input') || node.closest('svg')) continue;
        const [left, , wide] = box(node);
        if (left < 0 || left + wide > width) wrong.push(`${how}: ${node.dataset.focus ?? node.className} is outside, ${[left, wide]}`);
        if (node.matches('.name, .btn') && node.scrollWidth > node.clientWidth + 1) wrong.push(`${how}: ${node.textContent.slice(0, 30)} is cut off`);
      }
    };
    look('in English');
    for (const node of me.all('.above .btn, .whos .name')) node.textContent += ' lorem ipsum'.slice(0, 1 + Math.ceil(node.textContent.length / 3));
    look('in longer words');
    menu(me).dir = 'rtl'; await pause(40);
    look('from right to left');
    check(`at ${width}: nothing is cut off or outside`, wrong.slice(0, 6), !wrong.length);
    me.close();
  }
});
return JSON.stringify(results);
