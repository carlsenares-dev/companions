// page-modes: 10 checks, on the preview
const { check, openFresh, part, results, until } = await import('/tools/webkit/menu-window.js');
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
return JSON.stringify(results);
