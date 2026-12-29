// tools/many-made.mjs menu --engine Chrome or WebKit. Start with the files ready, as in the settings window.
const raf = requestAnimationFrame, wait = setTimeout, now = () => performance.now();
const frame = () => new Promise(done => raf(() => done(now()))), pause = ms => new Promise(done => wait(done, ms));
const { loadDesigns } = await import('/engine/designs.js'), { createRuntime } = await import('/runtime/index.js');
const { createKept } = await import('/preview/kept.js'), { createScene } = await import('/maker/scene-link.js');
const { createMade } = await import('/maker/companions.js'), { createDrafts } = await import('/maker/drafts.js');
const { createColors } = await import('/maker/own-colors.js'), { createColorsMenu } = await import('/ui/colors-menu.js'), { chooseColor } = await import('/maker/editor/chooser.js');
const { createSkins } = await import('/maker/own-skins.js'), { createAnimations } = await import('/maker/own-animations.js'), { createHats } = await import('/maker/own-hats.js');
const { createDrawingMenu } = await import('/ui/drawing.js'), { createSkinsMenu } = await import('/ui/skins-menu.js'), { createHatsMenu } = await import('/ui/hats-menu.js');
const { createOwnMoves } = await import('/ui/menu/own-moves.js'), { mountSettings } = await import('/ui/menu.js');
const { keptPictures } = await import('/ui/portrait.js');
const designs = await loadDesigns(), full = await (await fetch('/many.json')).json(), results = [];
const canvas = document.querySelector('#cast'), root = document.querySelector('#panel');
const find = selector => root.querySelector(selector), button = focus => find(`[data-focus="${focus}"]`);
const scene = () => find('iframe')?.contentWindow;
const middle = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
await import('/tools/webkit/menu-counts.js');
const sum = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, a[k] + (b?.[k] ?? 0)]));
const left = () => ({ ...sum(window.menuLeft(), scene()?.menuLeft?.()), cached: keptPictures() });
const work = () => sum(window.menuWork, scene()?.menuWork);
const since = before => Object.fromEntries(Object.entries(work()).map(([k, n]) => [k, n - before[k]]));
function painted() {
  const box = find('.page .body').getBoundingClientRect();
  const seen = [...root.querySelectorAll('.tile canvas.pic')].filter(node => {
    const rect = node.getBoundingClientRect();
    return rect.bottom > box.top && rect.top < box.bottom;
  });
  return seen.length && seen.every(node => node.width !== 300);
}
async function until(test) {
  const start = now();
  while (!test()) {
    if (now() - start > 10000) throw new Error(String(test) + ' ' + find('.page')?.innerText.slice(0, 100));
    await frame();
  }
}
for (const files of [[], full]) {
  const runtime = await createRuntime({ canvas, designs: structuredClone(designs), options: { companions: ['bit'], alive: false },
    world: { snapshot: () => ({ viewport: { width: 400, height: 300 }, surfaces: [], occluders: [] }) } });
  const host = { ...createKept({ setOnScreen: (id, on) => runtime.setOnScreen(id, on) }), list: () => ({ files, rev: files.length }) };
  const made = createMade({ runtime, host }), drafts = createDrafts({ host, made }), own = { runtime, host, made, drafts };
  const skins = createSkins(own), animations = createAnimations(own), hats = createHats(own), colors = createColors(own);
  await Promise.all([made.ready, drafts.ready]);
  const ids = Object.keys(runtime.inspect.all), rows = new Map();
  if (ids.length !== Object.keys(designs).length + files.filter(({ text }) => JSON.parse(text).format === 'companion').length) throw new Error('incomplete collection');
  function record(what, sample) {
    if (!rows.has(what)) rows.set(what, []);
    rows.get(what).push(sample);
  }
  // Time in the handler, then to the next frame with its answer. Don't charge an intentional scene fade to a press.
  async function press(what, act, done = () => true) {
    const before = work(), start = now();
    act();
    const sync = now() - start;
    await frame();
    await until(done);
    record(what, { ms: now() - start, sync, ...since(before) });
  }
  for (let turn = 0; turn < 3; turn++) {
    let panel, state;
    const live = (node, options) => createScene(node, { ...options, onState(next) { state = next; options.onState(next); } });
    await frame();
    const start = now();
    await press('first picture', () => {
      panel = mountSettings({ root, runtime, scene: live, made, drawing: { menu: createDrawingMenu, drafts,
        skins: { menu: createSkinsMenu, skins }, animations: { menu: createOwnMoves, animations }, colors: { menu: createColorsMenu, colors, open: chooseColor }, hats: { menu: createHatsMenu, hats } } });
    }, () => find('.little-still')?.width > 0 && find('.little-still').width !== 300);
    await until(() => button('add')?.offsetWidth && !button('add').disabled && find('.list canvas.pic')?.width > 0 && find('.list canvas.pic').width !== 300);
    record('usable', { ms: now() - start });
    await until(() => state?.state === 'shown' || now() - start > 5000);
    if (find('.little:not([data-still]):not(.changing)')) record('live', { ms: now() - start });
    else results.push({ what: files.length + ' files still picture', ok: false, state, frame: scene()?.menuLeft?.() });
    await press('Add', () => button('add').click(), painted);
    const body = find('.page .body'), end = body.scrollHeight - body.clientHeight, gaps = [], before = work();
    let last = await frame(), worst = { gap: 0 };
    for (let y = 0; y < end; y += 80) {
      const from = work();
      body.scrollTop = Math.min(end, y + 80);
      const time = await frame();
      gaps.push(time - last);
      if (time - last > worst.gap) {
        const { reads, paints } = since(from);
        worst = { gap: time - last, step: gaps.length, reads, paints };
      }
      last = time;
    }
    await until(painted);
    results.push({ what: files.length + ' files longest scroll frame ' + turn, ok: true, ms: +worst.gap.toFixed(1), step: worst.step, reads: worst.reads, paints: worst.paints });
    record('scroll', { ms: gaps.reduce((a, b) => a + b), steps: gaps.length, gap: Math.max(...gaps), over25: gaps.filter(n => n > 25).length, ...since(before) });
    const field = button('find');
    field.focus();
    for (const letter of 'crown') await press('type ' + letter, () => {
      field.value += letter;
      field.dispatchEvent(new InputEvent('input', { bubbles: true, data: letter }));
    });
    await press('clear', () => button('clear').click(), painted);
    const first = find('.tile-pick');
    first.dispatchEvent(new PointerEvent('pointerenter'));
    await pause(400);
    panel.hide();
    await pause(100);
    const closed = work();
    const callsHere = window.menuCalls = new Set(), picture = scene();
    if (picture) picture.menuCalls = new Set();
    await pause(1200);
    const { calls, paints } = since(closed);
    const kept = left();
    record('closed', { ms: 1200, ...kept, calls, paints });
    if (calls || paints || kept.frames || kept.timers) results.push({ what: 'while closed', ok: !paints && !kept.frames && !kept.timers,
      ms: 1200, menu: [...callsHere], scene: [...picture?.menuCalls ?? []], calls, paints, ...kept });
    window.menuCalls = null;
    if (picture) picture.menuCalls = null;
    await press('reopen', panel.show, painted);
    const ten = now();
    for (const id of ids.slice(1, 11)) await press('choose', () => panel.choose(id));
    record('ten', { ms: now() - ten });
    await press('Bit Looks', () => panel.choose('bit'), () => button('tab:moves'));
    await press('Bit Moves', () => button('tab:moves').click(), () => button('tab:looks'));
    await until(() => find('.moves-tiles, .move'));
    if (turn === 2) {
      for (const id of ids) {
        if (!panel.choose(id)) throw new Error(id);
        await frame();
        await frame();
      }
      record('visited', { ms: 0, ...left() });
    }
    panel.hide();
    await pause(300);
    record('hidden ' + turn, { ms: 0, ...left() });
    panel.destroy();
    await frame();
    record('destroyed ' + turn, { ms: 0, ...left() });
  }
  for (const [what, samples] of rows) {
    if (what === 'scroll') {
      const { canvases, reads, paints } = samples[0];
      results.push({ what: files.length + ' files first scroll', ok: true, ms: 'work', canvases, reads, paints });
    }
    const values = Object.fromEntries(Object.keys(samples[0]).map(k => [k, +middle(samples.map(one => one[k])).toFixed(1)]));
    results.push({ what: files.length + ' files ' + what, ok: true, ...values, ms: values.ms || 'snapshot' });
  }
  drafts.stop();
  await runtime.destroy();
}
return JSON.stringify(results);
