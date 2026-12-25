// new-settings: 1 check, on the preview
// Runs inside the preview with the new menu (tools/check-menu.mjs): Settings. What stands around it is new-frame.js.
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, openWindow, part, pause, results } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();

await part('the page', async () => {
  const me = await openWindow();
  await me.click('appentry');
  await pause(60);
  check('it opens, with its name', me.title(), me.title() === STRINGS['frame.settings'] && !!me.one('.list .lit [data-item="settings"], .list .lit[data-item="settings"]'));
  me.close();
});
return JSON.stringify(results);
