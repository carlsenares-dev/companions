// Runs inside menu.html (tools/check-menu.mjs): what a person scrolled stays where it is when
// the menu redraws. Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, press, size, scroll, openPage } = window.steps;
const list = one('.list'), main = one('.main'), results = [];
const listTop = () => Math.round(list.scrollTop), pageTop = () => Math.round(main.scrollTop);
// Presses the button that `button()` finds. `done()` tells what the press changes (steps.js); without
// it, the press only has to draw the menu again, which every press here does.
async function stays(what, read, button, done) {
  try {
    await frames();
    const before = read(), drawn = one('.page').firstElementChild, redrawn = () => !drawn.isConnected;
    await press(button(), done ?? redrawn);
    const after = read();
    results.push({ what, saw: `${before} -> ${after}${redrawn() ? '' : ', not drawn again'}`, ok: before > 0 && Math.abs(after - before) <= 1 && redrawn() });
  } catch (error) { results.push({ what, saw: error.message, ok: false }); }
}
const inMiddle = () => {
  const box = list.getBoundingClientRect(), y = box.top + box.height / 2, away = b => { const r = b.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - y); };
  return all('.pick, .tile-pick').reduce((a, b) => (away(b) < away(a) ? b : a)).dataset.focus.split(':')[1];
};
const chosen = id => focusOn(`roster:${id}`).getAttribute('aria-current') === 'page';
const isOn = id => runtime.getOptions().companions.includes(id);

for (const layout of ['list', 'grid']) {
  if (layout === 'grid') await press(focusOn('list:grid'), () => list.classList.contains('grid'));
  for (const part of [0.25, 0.5, 0.9]) {
    await openPage('bit');   // (the first of the list, never in its middle here)
    await scroll(list, Math.round(part * (list.scrollHeight - list.clientHeight)));
    const id = inMiddle(), at = `${layout} at ${listTop()}, ${id}:`, was = isOn(id), { size } = runtime.getOptions();
    await stays(`${at} a click on it`, listTop, () => focusOn(`roster:${id}`), () => chosen(id));
    await stays(`${at} a second click`, listTop, () => focusOn(`roster:${id}`));
    await stays(`${at} its switch in the list`, listTop, () => focusOn(`onscreen:${id}`), () => isOn(id) !== was);
    await stays(`${at} everyone's size`, listTop, () => focusOn('top:bigger'), () => runtime.getOptions().size === size + 1);
    runtime.setOptions({ size });
    await frames();
  }
}
const lowSwitch = () => all('.main .sw').at(-3), isLowOn = () => lowSwitch().getAttribute('aria-checked');
lowSwitch().scrollIntoView({ block: 'center' });
const wasLowOn = isLowOn();
await stays('page: a switch far down', pageTop, lowSwitch, () => isLowOn() !== wasLowOn);
// In a small window the choices don't all fit in their row.
await size(760);
const row = () => all('.strip').find(s => s.scrollWidth > s.clientWidth + 40);
row().scrollLeft = 30;
const choice = () => row().querySelectorAll('button')[4];
await stays('page: a choice in a row scrolled sideways', () => Math.round(row().scrollLeft), choice, () => choice().getAttribute('aria-pressed') === 'true');
await size(1040);
await scroll(main, 400);
const before = pageTop();
await press(focusOn('roster:tux'), () => one('h1').textContent === 'Tux');
results.push({ what: "another companion's page starts at its top", saw: `${before} -> ${pageTop()}`, ok: before > 0 && pageTop() === 0 });
return JSON.stringify(results);
