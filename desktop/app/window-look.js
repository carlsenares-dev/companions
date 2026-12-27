// The window around the menu in the menu's look: its title bar, and the ground it has before its page is there
// (src-tauri/src/look.rs keeps it for the next window). The menu puts its look on `root` (themeRoot); the app hears of it now
// and whenever it's another one. `grounds`: what the menu stands on in that look, light and dark (ui/menu-new.js, menu-old.js).
// They go one after the other: two on their way at once could overtake each other, and the window would keep the older one.
export function followLook({ root, grounds, tell, report = console.error }) {
  let told = null, telling = Promise.resolve();
  function follow() {
    const { theme } = root.dataset, look = { theme: theme === 'system' ? null : theme, ...grounds(root.dataset) }, now = JSON.stringify(look);
    if (now === told) return;
    told = now;
    telling = telling.then(() => (now === told ? tell(look) : null)).catch(report);      // (of those that wait only the last one counts)
  }
  new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-color', 'data-colors'] });
  follow();
}
