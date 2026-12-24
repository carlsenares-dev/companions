// Runs inside menu.html (tools/check-menu.mjs): the steps that the other scripts are made of
// (steps.js) notice when they had no effect. Each is done once in the menu as it is, then once more
// while what it does is broken, and has to fail there. Returns a JSON list of { what, saw, ok }.
const { one, focusOn, press, size, bars, scroll, speak, dress, onScreen, openAgain, openPage, search } = window.steps;
const results = [];
// `broken()` breaks it and returns what mends it again.
async function notices(what, broken, step, again) {
  const outcome = run => run().then(() => null, error => error.message);
  const before = await outcome(step), mend = broken();
  const said = await outcome(again);
  mend();
  results.push({ what, saw: before ? `fails in a menu that works: ${before}` : said ?? 'noticed nothing', ok: before === null && said !== null });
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

const shrink = () => { const { size } = runtime.getOptions(); return press(focusOn('top:smaller'), () => runtime.getOptions().size === size - 1); };
const grow = () => { const { size } = runtime.getOptions(); return press(focusOn('top:bigger'), () => runtime.getOptions().size === size + 1); };
await notices('a press that does nothing', unheard('click'), grow, grow);
await notices('a press on something that is so already', () => () => {}, grow, () => press(focusOn('top:bigger'), () => true));
const styled = text => () => {
  const rule = Object.assign(document.createElement('style'), { textContent: text });
  document.head.append(rule);
  return () => rule.remove();
};
await notices('a press on a button that takes no clicks', styled('[data-focus="top:bigger"] { pointer-events: none !important; }'), grow, grow);
await notices('a press on a button with something over it', () => {
  const { left, top, width, height } = focusOn('top:smaller').getBoundingClientRect(), over = document.createElement('div');
  over.style.cssText = `position: fixed; z-index: 99; left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px`;
  document.body.append(over);
  return () => over.remove();
}, shrink, shrink);
await notices('the size of the menu', styled('#panel { width: 1000px !important; }'), () => size(900), () => size(1040));
await notices('the scroll bars', styled('.list::-webkit-scrollbar { width: 5px !important; }'), () => bars(true), () => bars(false));
const list = one('.list');
await notices('scrolling', () => {
  Object.defineProperty(list, 'scrollTop', { get: () => 0, set() {}, configurable: true });
  return () => { delete list.scrollTop; };
}, () => scroll(list, 300), () => scroll(list, 600));
await notices('another language', ignored, () => speak('de'), () => speak('es'));
await notices('another language without its texts', instead(runtime, 'setOptions', ({ language }) => { one('.companion-settings').lang = language; }), () => speak('fr'), () => speak('it'));
await notices('who is on screen', ignored, () => onScreen(['tux']), () => onScreen(['bit']));
await notices('other colors', instead(runtime, 'setPreference', () => {}), () => dress('dark', 'neutral'), () => dress('light', 'blue'));
await notices('opening the menu again', instead(window, 'openMenu', () => {}), () => openAgain(), () => openAgain());
await notices("a companion's page", instead(panel, 'choose', () => true), () => openPage('tux'), () => openPage('clawd'));
await notices('the search', unheard('input'), () => search('penguin'), () => search('owl'));
return JSON.stringify(results);
