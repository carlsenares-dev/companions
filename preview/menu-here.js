// Which settings menu a page has: the new one (ui/menu/) with ?menu=new in its address, else today's (ui/panel.js). The preview and the
// menu's checks (tools/check-menu.mjs) ask here, and nowhere else.
export const isNew = new URLSearchParams(location.search).get('menu') === 'new';
export const { mountSettings } = await import(isNew ? '../ui/menu/menu.js' : '../ui/panel.js');
