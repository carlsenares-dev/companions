// new-moves: 1 check, on the preview
// Runs inside the preview with the new menu (tools/check-menu.mjs): the moves of one companion, the second tab of its page. What stands around it is new-frame.js.
// Returns a JSON list of { what, saw, ok }.
const { check, openWindow, part, pause, results } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();

await part('the page', async () => {
  const me = await openWindow();
  me.panel.choose('bit'); await pause(40);
  await me.click('tab:moves');
  await pause(60);
  check('it opens, with its name', me.title(), me.title() === 'Bit' && me.on('tab:moves').getAttribute('aria-selected') === 'true' && !!me.one('.list .lit [data-item="bit"], .list .lit[data-item="bit"]'));
  me.close();
});
return JSON.stringify(results);
