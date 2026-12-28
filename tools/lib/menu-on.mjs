// The menu's part for a person's own companions (ui/made.js), on a page that is only remembered (remembered-page.mjs), with
// a real `made`: for tests that press its buttons and read its rows.
//   const m = menuOn(t, { made, runtime });
//   await m.take(file('nova.json', text));    m.rows()    // what came of the files, [{ file, text, buttons, … }]
//   await m.press(m.rows()[0], 'Replace Nova');
import { Node, control, nodesIn } from './remembered-page.mjs';
const { createMadeMenu } = await import('../../ui/made.js'), { createUndo } = await import('../../ui/undo.js'), { STRINGS } = await import('../../ui/strings.js');

export const words = (name, vars = {}) => (typeof STRINGS[name] === 'object' ? STRINGS[name][vars.n === 1 ? 'one' : 'other'] : STRINGS[name]).replace(/\{(\w+)\}/g, (_, at) => vars[at]);
export const file = (name, ...parts) => new File(parts, name);
const isClass = (node, name) => (node.className ?? '').split(' ').includes(name);
const all = (root, name) => [...nodesIn(root)].filter(node => isClass(node, name));
const buttonsIn = root => [...nodesIn(root)].filter(node => node.tag === 'button');

// coloring: ui/drawing.js, or what of it a test needs. skins: ui/skins-menu.js, or what "Recently deleted" and a card (hasUnfinished) need of it;
// moves: the same of ui/menu/own-moves.js.
// named: with it the menu knows the apps (ui/panel.js: apps). did: hears what an Undo with a list can take back (ui/menu/history.js: add).
export function menuOn(t, { made, runtime, named = null, did = null }, coloring = null, skins = null, moves = null) {
  const container = new Node('div'), went = [], shown = [], told = [], at = { page: 'make', hasBin: true };   // at.page: the page somebody sees, null for another one; hasBin: what was deleted stands on 'make'
  const undo = createUndo({ container, redraw() {} });
  const menu = createMadeMenu({ made, runtime, container, undo, redraw() {}, focus: (...keys) => went.push(keys[0]), goTo: at => went.push(at), leavePage() {}, hold() {},
    show: id => shown.push(id), showMake: () => shown.push('make'), skins: () => skins, moves: () => moves, tell: text => told.push(text), sees: page => (page === 'bin' ? at.page === 'make' && at.hasBin : page === at.page),
    did, named, openApps: named && (app => shown.push(app ? `apps: ${app.name}` : 'apps')) });
  t.after(() => { menu.destroy(); undo.destroy(); });
  const parts = () => menu.page(coloring), bin = () => parts().find(node => control(node, 'made:bin')) ?? null;
  const seen = node => ({ node, text: node.textContent, buttons: buttonsIn(node).map(button => button.textContent) });
  return {
    menu, undo, went, shown, told, at, container, bin,
    said: () => container.children[0].textContent,
    page: () => parts().map(node => node.textContent).join('\n'),
    rows: () => parts().flatMap(node => (control(node, 'made:choose') ? all(node, 'answer') : [])).map(node => ({ ...seen(node), file: all(node, 'answer-file')[0]?.textContent, says: node.children.find(({ tag }) => tag === 'p')?.textContent ?? node.textContent })),
    card: id => menu.card(runtime.inspect.all[id], coloring),
    take: (...files) => menu.takeFiles(files),
    // Presses a button by its words, also one that is off, and waits for what comes of it.
    async press(row, text) {
      const button = buttonsIn(row.node ?? row).find(one => one.textContent === text);
      if (!button) throw new Error(`There is no "${text}" in: ${(row.node ?? row).textContent}`);
      button.click();
      await menu.finish();
    },
    // The deleted ones in the list: [{ name, about, buttons }], with what else stands there.
    deleted: () => all(bin(), 'draft').map(node => { const [name, ...about] = all(node, 'draft-name')[0].children.map(one => one.textContent); return { ...seen(node), name, about: about.join(' | ') }; }),
    title: () => bin()?.children[0].textContent ?? null,
    lines: () => bin()?.children.filter(({ tag }) => tag === 'p').map(node => node.textContent) ?? [],
    async load() { await menu.loadDeleted(); },
  };
}
