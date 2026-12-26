// What a person does in the menu, for the scripts that run inside it (menu-scroll.js and
// menu-nav.js, as window.steps). Every step makes sure that it had its effect and throws otherwise:
// a check that only looks at the menu afterwards could pass although nothing happened. menu-steps.js
// checks the steps themselves.
import { companionName } from '/ui/content.js';
import { STRINGS } from '/ui/strings.js';

// Where the same thing is in the new menu and in the one before: the menu itself, its page, and whatever scrolls in it.
// (As preview/menu-here.js has it, but not from there: that one waits for the menu, the preview loads it at the same time, and in WebKit one
// of the two then sometimes never gets it.)
const isNew = new URLSearchParams(location.search).get('menu') !== 'old';
const MENU = isNew ? '.companions-menu' : '.companion-settings', PAGE = isNew ? '.page' : '.main', PANES = isNew ? '.scroll' : '.main, .list, .side';   // (the new one's side bar never shows a scroll bar)
export const one = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
export const frames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
export const focusOn = key => one(`[data-focus="${key}"]`);
// Its name for people: its label or text, that of the picture in it, or that of the <label> around it.
export const words = node => (node.getAttribute('aria-label') || node.textContent).trim()
  || (node.querySelector('[aria-label]')?.getAttribute('aria-label') ?? node.closest('label')?.textContent ?? '').trim();
// Whether a click on its middle gets to it. One that is scrolled out of view would first be scrolled
// to, which a script does itself where it matters: there only that it takes clicks at all.
export function hit(node) {
  const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, at = document.elementFromPoint(x, y);
  if (node === at || node.contains(at)) return true;
  const pane = node.closest(isNew ? '.pop, .them, .scroll' : '.pop, .list, .main')?.getBoundingClientRect();
  return Boolean(pane) && (y < pane.top || y > pane.bottom || x < pane.left || x > pane.right) && getComputedStyle(node).pointerEvents !== 'none';
}
// The companions the list shows, by id.
export const found = () => all('.pick, .tile-pick').map(b => b.dataset.focus.split(':')[1]);

function sure(done, otherwise) { if (!done) throw new Error(otherwise); }

// A person's click (it also gives the button the focus). `done()` tells what it has to bring about:
// it isn't so before the press, and is after it.
export async function press(button, done) {
  sure(button, 'the button to press is missing');
  const label = words(button);
  sure(label, 'the button to press has no name');
  sure(hit(button), `a click on “${label}” misses it`);
  sure(!done(), `“${label}” has nothing to do: it is so already`);
  button.focus({ preventScroll: true });
  button.click();
  await frames();
  sure(done(), `a press on “${label}” didn't do what it should`);
}
export async function size(width, height = 744) {
  Object.assign(one('#panel').style, { width: `${width}px`, height: `${height}px` });
  await frames();
  await frames();
  const { offsetWidth: w, offsetHeight: h } = one(MENU);
  sure(w === width && h === height, `the menu is ${w} x ${h} px, not ${width} x ${height}`);
}
// Scroll bars that are always there and take room (Windows, a Mac with a mouse), or that lie over the page and take none
// (a Mac with a trackpad). The page draws them itself, as the system's own would make a check pass on one computer and
// fail on another. They are as wide as the widest there are: 17 px on macOS 26, and a Mac whose WebKit is older than
// scrollbar-width has no thin ones.
const WIDEST = 17, barRules = document.createElement('style');
export async function bars(there) {
  const room = there ? WIDEST : 0;
  const rules = `* { scrollbar-width: auto !important; scrollbar-color: auto !important; } ::-webkit-scrollbar { width: ${room}px; height: ${room}px; }`;
  // (WebKit keeps the bars it has: they have to go once.)
  for (const text of [`* { overflow: hidden !important; } ${rules}`, rules]) {
    barRules.textContent = text;
    document.head.append(barRules);
    one(PAGE).getBoundingClientRect();
  }
  await frames();
  await frames();
  const taken = all(PANES).filter(pane => pane.scrollHeight > pane.clientHeight).map(pane => pane.offsetWidth - pane.clientWidth);
  sure(taken.every(width => width === room), `the scroll bars take ${taken.join(' and ') || 0} px, not ${room}`);
}
export async function scroll(node, top) {
  node.scrollTop = top;
  await frames();
  sure(Math.abs(node.scrollTop - top) <= 1, `scrolled to ${node.scrollTop}, not ${top}`);
}
// The menu in another language: its own texts, not only the language it says it has.
export async function speak(code) {
  const [key, now] = isNew ? ['everyone', () => focusOn('everyone').textContent] : ['find', () => one('.search input').placeholder];     // (a text that is on every page)
  const text = code === 'en' ? STRINGS[key] : (await (await fetch(`/i18n/${code}.json`)).json())[`menu.${key}`];
  const spoken = () => one(MENU).lang === code && now() === text;
  runtime.setOptions({ language: code });
  for (let i = 0; i < 200 && !spoken(); i++) await new Promise(done => setTimeout(done, 25));
  await frames();
  sure(spoken(), `the menu isn't in “${code}”`);
}
// The menu's colors: light, dark or the system's, blue or neutral.
export async function dress(theme, colors) {
  runtime.setPreference('panel.theme', theme);
  runtime.setPreference('panel.colors', colors);
  await openAgain();
  const { dataset } = one(MENU), { colorScheme } = getComputedStyle(one(MENU));
  sure(dataset.theme === theme && dataset.colors === colors && [colorScheme, 'system'].includes(theme), `the menu isn't in ${theme} ${colors}`);
}
export async function onScreen(ids) {
  runtime.setOptions({ companions: ids });
  await frames();
  const now = runtime.getOptions().companions;
  sure([...now].sort().join() === [...ids].sort().join(), `on screen: ${now.join(', ') || 'nobody'}, not ${ids.join(', ') || 'nobody'}`);
}
// A new menu, as a new window would open it.
export async function openAgain(options) {
  const old = one(MENU);
  openMenu(options);
  await frames();
  sure(one(MENU) && !old.isConnected, "the menu didn't open again");
}
// A companion's page, chosen by the host.
export async function openPage(id) {
  sure(panel.choose(id), `no companion “${id}”`);
  await frames();
  sure(one(`${PAGE} h1`).textContent === companionName(runtime.inspect.all[id].design), `the page of “${id}” didn't open`);
}
// Types into the search, another text than before with another answer.
export async function search(text) {
  const field = one('.search input'), before = found().join();
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await frames();
  sure(found().join() !== before, `searching “${text}” changed nothing`);
}
