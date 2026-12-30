// page-mode-moves: 9 checks, on the preview
const { check, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
localStorage.removeItem('preview.modes');
let me;
const open = async () => {
  me = await openFresh([1040, 752], null, 'ambient');
  me.panel.choose('bit');
  await pause(40);
  await me.click('tab:moves');
  await until(() => me.on('does:fight.duel'), 'Bit’s moves');
};
const duel = () => me.on('does:fight.duel').closest('.movetile, .move');
const pick = async name => {
  await me.click('mode');
  await me.click(me.all('.pop button').find(node => node.querySelector('b').textContent === name));
};
await part('one companion', async () => {
  await open();
  check('it begins like everyone', me.on('mode').textContent, me.on('mode').textContent === 'Same as everyone (Ambient)' && !me.on('level'));
  await me.click('mode');
  const labels = me.all('.pop b').map(node => node.textContent);
  check('only the screen can go Wild', labels, labels.join('|') === 'Same as everyone (Ambient)|Ambient|Relaxed|Lively|Still');
  await me.click('mode');
  check('a tile explains the mode', duel().textContent, duel().textContent.includes('Not in Ambient'));
  await me.click('does:fight.duel');
  check('a check mark still changes', me.focus(), me.runtime.getCompanion('bit').does['fight.duel'] === false && me.focus() === 'does:fight.duel');
  await me.click('show:fight.duel:fight.duel');
  await until(() => me.on('show:fight.duel:fight.duel').getAttribute('aria-pressed') === 'true', 'the duel starts');
  check('Show me plays even with the switch off', duel().textContent, duel().classList.contains('now'));
  await pick('Still');
  check('Still has a note', me.on('mode').textContent, me.one('.page').textContent.includes('It keeps still and does none of these by itself.'));
  me.close();
  await open();
  check('Still is saved', me.on('mode').textContent, me.runtime.inspect.modeOf('bit') === 'still' && me.on('mode').textContent === 'Still');
  await pick('Lively');
  check('moving again removes the note', me.on('mode').textContent, !me.one('.page').textContent.includes('It keeps still'));
  me.runtime.setPreference('panel.moves', 'groups');
  me.panel.refresh();
  await until(() => me.on('moves:attacks'), 'the groups');
  await me.click('moves:attacks');
  check('a row names the screen mode for a duel', duel().textContent, duel().textContent.includes('Not in Ambient'));
});
me?.close();
return JSON.stringify(results);
