// Runs inside menu.html (tools/check-menu.mjs): the steps that the other scripts are made of
// (steps.js) notice when they had no effect. Each is done once in the menu as it is, then once more
// while what it does is broken, and has to fail there. Returns a JSON list of { what, saw, ok }.
const { one, focusOn, press, size, bars, scroll, speak, dress, onScreen, openAgain, openPage, search } = window.steps;
const results = [];
// `broken()` breaks it and returns what mends it again. says: what has to be in what the step says then.
async function notices(what, broken, step, again, says = '') {
  const outcome = run => run().then(() => null, error => error.message);
  const before = await outcome(step), mend = broken();
  const said = await outcome(again);
  mend();
  results.push({ what, saw: before ? `fails in a menu that works: ${before}` : said ?? 'noticed nothing', ok: before === null && said !== null && said.includes(says) });
}
// An event that never reaches the menu; a function that does something else instead.
const unheard = type => () => {
  const stop = event => event.stopImmediatePropagation();
  addEventListener(type, stop, true);
  return () => removeEventListener(type, stop, true);
};
const instead = (object, name, other) => () => {
  const own = object[name];
  object[name] = other;
  return () => { object[name] = own; };
};
const ignored = instead(runtime, 'setOptions', () => {});

const page = key => () => press(focusOn(key), () => focusOn(key).hasAttribute('aria-current'));
const add = page('add'), everyone = page('everyone');
await size(1040);
await openPage('bit');
await notices('a press that does nothing', unheard('click'), add, everyone);
await notices('a press on something that is so already', () => () => {}, everyone, everyone);
const styled = text => () => {
  const rule = Object.assign(document.createElement('style'), { textContent: text });
  document.head.append(rule);
  return () => rule.remove();
};
await notices('a press on a button that takes no clicks', styled('[data-focus="everyone"] { pointer-events: none !important; }'), add, everyone);
await notices('a press on a button with something over it', () => {
  const { left, top, width, height } = focusOn('add').getBoundingClientRect(), over = document.createElement('div');
  over.className = 'in-the-way';
  over.style.cssText = `position: fixed; z-index: 99; left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px`;
  document.body.append(over);
  return () => over.remove();
}, everyone, add, 'lies div.in-the-way');
await notices('the size of the menu', styled('#panel { width: 1000px !important; }'), () => size(900), () => size(1040));
await add();
await notices('the scroll bars', styled('.body::-webkit-scrollbar { width: 5px !important; }'), () => bars(true), () => bars(false));
const list = one('.body');
await notices('scrolling', () => {
  Object.defineProperty(list, 'scrollTop', { get: () => 0, set() {}, configurable: true });
  return () => { delete list.scrollTop; };
}, () => scroll(list, 300), () => scroll(list, 600));
await notices('another language', ignored, () => speak('de'), () => speak('es'));
await notices('another language without its texts', instead(runtime, 'setOptions', ({ language }) => { one('.companions-menu').lang = language; }), () => speak('fr'), () => speak('it'));
await notices('who is on screen', ignored, () => onScreen(['tux']), () => onScreen(['bit']));
await notices('other colors', instead(runtime, 'setPreference', () => {}), () => dress('dark', 'mint'), () => dress('light', 'sky'));
await notices('opening the menu again', instead(window, 'openMenu', () => {}), () => openAgain(), () => openAgain());
await notices("a companion's page", instead(panel, 'choose', () => true), () => openPage('tux'), () => openPage('clawd'));
await speak('en');
await add();
await notices('the search', unheard('input'), () => search('penguin'), () => search('owl'));
return JSON.stringify(results);
