// new-everyone: 1 check, on the preview
// Runs inside the preview with the new menu (tools/check-menu.mjs): Everyone, the page the menu opens on. What stands around it is new-frame.js.
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, openWindow, part, pause, results } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();

await part('the page', async () => {
  const me = await openWindow();
  await me.click('everyone');
  await pause(60);
  check('it opens, with its name', me.title(), me.title() === STRINGS.everyone && !!me.one('.list .lit [data-item="everyone"], .list .lit[data-item="everyone"]'));
  me.close();
});
return JSON.stringify(results);
