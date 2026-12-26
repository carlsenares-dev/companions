// The window around the menu in the menu's look: its title bar, and the ground it has before its page is there
// (src-tauri/src/look.rs keeps it for the next window). The menu puts its look on `root` (themeRoot); the app hears of it now
// and whenever it's another one. `grounds`: what the menu stands on in that look, light and dark (ui/menu-new.js, menu-old.js).
export function followLook({ root, grounds, tell, report = console.error }) {
  let told = null;
  function follow() {
    const { theme } = root.dataset, look = { theme: theme === 'system' ? null : theme, ...grounds(root.dataset) }, now = JSON.stringify(look);
    if (now === told) return;
    told = now;
    tell(look).catch(report);
  }
  new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-color', 'data-colors'] });
  follow();
}
