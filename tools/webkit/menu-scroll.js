// Runs inside menu.html (tools/check-menu-scroll.mjs): what a person scrolled stays where it is when
// the menu redraws. Returns a JSON list of { what, before, after, ok }.
const one = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
const frames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
const list = one('.list'), main = one('.main'), results = [];
const focusOn = key => one(`[data-focus="${key}"]`);
async function stays(what, read, act) {
  await frames();
  const before = read();
  act();
  await frames();
  const after = read();
  results.push({ what, before, after, ok: before > 0 && Math.abs(after - before) <= 1 });
}
const listTop = () => Math.round(list.scrollTop), pageTop = () => Math.round(main.scrollTop);
const middle = async id => { focusOn(`roster:${id}`).scrollIntoView({ block: 'center' }); await frames(); };

for (const layout of ['list', 'grid']) {
  focusOn(`list:${layout}`).click();
  await frames();
  await middle('mail');
  await stays(`${layout}: a click on a companion`, listTop, () => focusOn('roster:mail').click());
  await stays(`${layout}: a second click on it`, listTop, () => focusOn('roster:mail').click());
  await stays(`${layout}: its switch in the list`, listTop, () => focusOn('onscreen:mail').click());
  await stays(`${layout}: everyone's size`, listTop, () => focusOn('top:bigger').click());
}
const lowSwitch = () => all('.main .sw').at(-3);
lowSwitch().scrollIntoView({ block: 'center' });
await stays('page: a switch far down', pageTop, () => lowSwitch().click());
const row = () => all('.strip').find(s => s.scrollWidth > s.clientWidth + 40);
row().scrollLeft = 30;
await stays('page: a choice in a row scrolled sideways', () => Math.round(row().scrollLeft), () => row().querySelectorAll('button')[4].click());
main.scrollTop = 400;
await frames();
focusOn('roster:tux').click();
await frames();
results.push({ what: "another companion's page starts at its top", before: 400, after: pageTop(), ok: pageTop() === 0 && one('h1').textContent !== '' });
return JSON.stringify(results);
