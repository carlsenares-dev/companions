// Which settings menu a page has: the new one (ui/menu-new.js), or with ?menu=old in its address the one before (ui/menu-old.js). The
// preview, the menu's checks (tools/check-menu.mjs) and the runtime's (tools/check-runtime.html) ask here, and nowhere else.
const which = new URLSearchParams(location.search).get('menu') === 'old' ? 'old' : 'new';
export const { isNew, mountSettings } = await import(`../ui/menu-${which}.js`);
