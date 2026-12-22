// Runs inside made-designs.html (tools/check-made-designs.mjs), beside Bit, which has to go on whatever
// happens to the made one. Returns a JSON list of { what, ok, ...what was seen }.
const { wait, tick } = await import('/engine/core.js');
const { duelOn } = await import('/engine/fights.js');
const { all, cast } = runtime.inspect, { run, runPair, startDuel } = runtime.commands, bit = all.bit;
const canvas = document.getElementById('canvas'), results = [];
const pause = ms => new Promise(done => setTimeout(done, ms));
const until = async (done, ms = 6000) => { const end = performance.now() + ms; while (!done() && performance.now() < end) await pause(30); return !!done(); };
const broken = () => { throw new Error('broken'); };
const FIRST = [18, 171, 52], SECOND = [171, 18, 52];           // colors no companion has
const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
const made = rgb => ({ ...designs.duck, id: 'mine', name: 'Mine',
  body: { ...designs.duck.body, palette: { ...designs.duck.body.palette, [designs.duck.body.main]: hex(rgb) } } });
// How many pixels of the page have this color.
function pixels([r, g, b]) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255) n++;
  return n;
}
// Bit moves (its run's frames go on) and is there to see.
async function bitGoesOn() {
  let ticks = 0;
  run(bit, async g => { for (;;) { await tick(g); ticks++; } });
  const moved = await until(() => ticks > 10), box = bit.bbox;
  const [x, y, w, h] = [box.l, box.t, box.r - box.l, box.b - box.t].map(Math.round), seen = canvas.getContext('2d').getImageData(x, y, w, h).data;
  let n = 0;
  for (let i = 3; i < seen.length; i += 4) if (seen[i] > 200) n++;
  run(bit, async () => {});
  return moved && n > w * h / 2;
}
const names = () => changes.filter(c => c.type !== 'showMe').map(c => [c.type, c.id, c.how ?? c.on ?? c.text].join(' ')).join(', ');
async function check(what, expected, act, seen = () => true, errors = 0) {
  changes.length = reported.length = 0;
  let threw = null, sees = null;
  // (What it should say comes when it comes, on a slow computer later. Then a moment more, for what it shouldn't.)
  try { await act(); await until(() => names() === expected); await pause(200); sees = seen(); } catch (e) { threw = e.message; }
  const heard = names(), goesOn = await bitGoesOn();
  results.push({ what, ok: !threw && !!sees && heard === expected && goesOn && reported.length === errors && !uncaught.length,
    heard, threw, sees, bit: goesOn, reported: reported.length, uncaught: uncaught.splice(0) });
}
const on = async () => { runtime.setOnScreen('mine', true); await pause(900); };
const back = async () => { runtime.removeDesign('mine'); await runtime.addDesign(made(FIRST)); await on(); };
const failed = 'failed mine broken', shows = rgb => pixels(rgb) > 100;

await pause(700);
await check('added, not on screen yet', 'designs mine added', () => runtime.addDesign(made(FIRST)), () => cast.length === 1 && !pixels(FIRST));
await check('put on screen', 'onScreen mine true', on, () => shows(FIRST) && saved().join() === 'bit,mine');
await check('replaced: the new drawing shows', 'designs mine replaced', () => runtime.replaceDesign('mine', made(SECOND)), () => shows(SECOND) && !pixels(FIRST));
await check('a replacement that names a missing move changes nothing', '',
  () => runtime.replaceDesign('mine', { ...made(FIRST), moves: { idle: ['nosuchmove'] } }).then(broken, () => {}), () => shows(SECOND) && !pixels(FIRST));
await check('replaced in a duel', 'designs mine replaced', async () => {
  startDuel(bit, all.mine); await until(() => duelOn()); await pause(400);
  await runtime.replaceDesign('mine', made(FIRST));
}, () => !duelOn() && shows(FIRST) && !pixels(SECOND));
await check('its drawing throws', failed, () => { all.mine.pose.swap = broken; }, () => !pixels(FIRST) && cast.length === 1 && saved().join() === 'bit,mine', 1);
await back();
await check('its drawing throws with the canvas clipped', failed, () => { all.mine.sink = 0.5; all.mine.tint = broken; }, () => !pixels(FIRST), 1);
await back();
await check('a move of it throws in the middle', failed, () => { run(all.mine, async g => { await wait(150, g); broken(); }); }, () => !pixels(FIRST), 1);
await back();
await check('its part of a game throws', failed, () => { runPair(bit, all.mine, (a, b) => Promise.all([wait(5000, a), wait(150, b).then(broken)])); }, () => !pixels(FIRST), 1);
await back();
await check('a move that is cut short is no failure', '', async () => { run(all.mine, g => wait(9000, g)); await pause(100); run(all.mine, async () => {}); }, () => shows(FIRST));
await check('removed in a duel', 'onScreen mine false, designs mine removed', async () => {
  startDuel(all.mine, bit); await until(() => duelOn()); await pause(400);
  runtime.removeDesign('mine');
}, () => !duelOn() && !pixels(FIRST) && !all.mine && saved().join() === 'bit');
return JSON.stringify(results);
