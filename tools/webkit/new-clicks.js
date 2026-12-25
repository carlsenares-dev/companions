// new-clicks: 1 check, on the preview
// Runs inside the preview with the new menu (tools/check-menu.mjs): which companions open the menu when they're clicked, a page that is
// opened from Settings. What stands around it is new-frame.js.
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, openWindow, part, pause, results } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();

await part('the page', async () => {
  const me = await openWindow(), { PAGES } = await me.w.eval("import('/ui/menu/menu.js')");
  await me.click('appentry'); await pause(60);
  // (Shown in the place of Settings: this is about the page, and Settings' own check about the way there.)
  PAGES.settings = PAGES.clicks;
  me.panel.refresh(); await pause(60);
  check('it opens, with its name', me.title(), me.title() === STRINGS['clicks.title'] && !!me.one('.list .lit[data-item="settings"]'));
  me.close();
});
return JSON.stringify(results);
