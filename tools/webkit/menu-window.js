// Windows of the app for the checks that run inside the preview (menu-drawing.js, menu-skins.js): each is a preview of its own in a
// frame, so closing one, opening it again and two at once are what they are. They share what the browser keeps. And what a person does
// in one: a click where the button is, keys, strokes on the grid.
//
//   const { check, openWindow, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
//   const me = await openWindow([760, 520]);      await me.click('makeentry');      me.close();
// (A page loads this once, and each script has a page of its own: `results` is the script's.)
import { readDraft } from '/engine/made-file.js';
import { STRINGS } from '/ui/strings.js';

const MENU = '.companions-menu';
export const results = [];
export const check = (what, saw, ok) => results.push({ what, saw: typeof saw === 'string' ? saw : JSON.stringify(saw), ok: Boolean(ok) });
export const pause = ms => new Promise(done => setTimeout(done, ms));
export async function until(done, what, most = 25000) {              // (a slow computer can take that long)
  for (const end = performance.now() + most; performance.now() < end; await pause(20)) if (done()) { await pause(40); return; }
  throw new Error(`never: ${what}`);
}

// ---------- a window, and what a person does in it ----------
// (`before(w)`: with the window, before its own scripts run.)
export async function openWindow([width, height] = [1040, 782], before = null, mode = null) {
  const frame = document.createElement('iframe');
  Object.assign(frame.style, { position: 'fixed', left: 0, top: 0, width: `${width}px`, height: `${height}px`, zIndex: 99999, border: 0 });
  frame.src = '/preview/index.html?lang=en' + (mode ? '&mode=' + encodeURIComponent(mode) : '');
  document.body.append(frame);
  if (before) {
    while (!frame.contentWindow.location.pathname.startsWith('/preview/')) await pause(0);
    before(frame.contentWindow);
  }
  await until(() => frame.contentWindow.__companion && frame.contentWindow.ready, 'a window', 60000);   // (the first one brings every file: a slow Windows runner took more than 20 s)
  const w = frame.contentWindow, d = w.document, style = d.createElement('style'), its = w.__companion;
  style.textContent = '#settings { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-height: none !important; z-index: 9999; margin: 0 !important; }';
  d.head.append(style);
  const menu = d.querySelector(MENU), one = selector => menu.querySelector(selector), all = selector => [...menu.querySelectorAll(selector)];   // (the preview has a page of its own)
  // (An editor stands over the page, which can have a Back of its own.)
  const on = key => { const found = all(`[data-focus="${CSS.escape(key)}"]`), open = one('.companion-maker'); return found.find(el => open?.contains(el)) ?? found[0]; };
  const at = ([c, r]) => { const paper = one('.ed-paper'), b = paper.getBoundingClientRect(), sq = parseFloat(paper.style.getPropertyValue('--sq')); return { clientX: b.left + (c + 0.5) * sq, clientY: b.top + (r + 0.5) * sq }; };
  const me = {
    ...its, w, d, one, all, on,
    focus: () => d.activeElement?.dataset?.focus ?? d.activeElement?.className ?? '',
    seen: el => !!el && el.checkVisibility({ visibilityProperty: true }),
    // A click where the button is: it has to be there for a person too.
    async click(what) {
      const el = typeof what === 'string' ? on(what) ?? await wayTo(what) : what;
      if (!el) throw new Error(`nothing called ${what}`);
      el.scrollIntoView({ block: 'nearest' });
      const under = () => { const b = el.getBoundingClientRect(); return [b, d.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)]; };
      let [b, there] = under();
      for (let n = 0; n < 40 && !el.contains(there); n++) { await pause(25); [b, there] = under(); }      // (a page that is only just opening: a second at most)
      if (!el.contains(there)) throw new Error(`a click on ${what} at ${[b.left, b.top, b.width, b.height].map(Math.round)} in ${[w.innerWidth, w.innerHeight, menu.dataset.pane]} meets ${there?.outerHTML.slice(0, 60)}`);
      el.focus({ preventScroll: true });
      el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      await pause(40);
    },
    key(key, more = {}, el = d.activeElement ?? d.body) { const event = new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...more }); el.dispatchEvent(event); return event; },
    send: (type, square) => one('.ed-paper').dispatchEvent(new w.PointerEvent(type, { ...at(square), pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true })),
    async stroke(...squares) { me.send('pointerdown', squares[0]); for (const square of squares.slice(1)) me.send('pointermove', square); me.send('pointerup', squares.at(-1)); await pause(30); },
    editor: () => one('.companion-maker'), bar: () => one('.ed-state')?.textContent,
    notices: () => all('.notice p').filter(p => me.seen(p)).map(p => p.textContent),         // (the menu has them in both halves of a narrow window)
    title: () => one('.page h1').textContent,
    // (A busy Mac at GitHub took more than 25 s. When it never can be, the button's title says what it is waiting for.)
    canUse: () => until(() => on('use') && !on('use').hasAttribute('aria-disabled'), '“Use it” can be pressed', 60000).catch(({ message }) => { throw new Error(`${message}: ${on('use')?.title || on('use')?.outerHTML.slice(0, 200) || 'there is no such button'}`); }),
    kept: () => until(() => me.bar()?.includes('Draft kept'), 'the draft is kept'),
    gone: (how = '') => until(() => !me.editor(), `the editor is gone${how && ` (${how})`}`, 30000),   // (a file is read first, on a slow computer for long)
    async begin() { await me.click('makeentry'); await me.click('made:color'); await me.click('start:empty'); await me.click('kind:noLegs'); },
    async body() { for (let r = 5; r < 11; r++) await me.stroke([5, r], [7, r]); },
    row: id => on(`roster:${id}`)?.closest('.row') ?? (on(`continue:${id}`)?.closest('.tile')),
    // Opens a kind of its looks, with its button in the list.
    async kind(name) { if (on(`kind:${name}`)?.getAttribute('aria-selected') === 'false') await me.click(`kind:${name}`); },
    // Whether the files of what others made are opened there, and one is offered of one's own (engine/from-others.js): off, as in the app, until this is called.
    async others(on) { (await w.eval(`import('/engine/from-others.js')`)).openOthers(on); },
    close() { frame.remove(); },
  };
  // The looks of a companion are a list of kinds, and only one of them is open: what it is that a control belongs to.
  const KINDS = { skin: 'skin', own: 'skin', skins: 'skin', recolor: 'skin', hat: 'hat', clothes: 'clothes', block: 'blocks', size: 'size', chute: 'parachute', pattern: 'parachute', made: 'made' };
  // Look for a missing control with the clicks that lead to it.
  async function wayTo(key) {
    const kind = KINDS[key.split(':')[0]];
    if (kind && on(`kind:${kind}`)) { await me.kind(kind); if (on(key)) return on(key); }
    const [, does, id] = key.match(/^(continue|roster|discard):(my-\w+)$/) ?? [], isBegin = ['made:color', 'made:picture', 'made:app'].includes(key);
    if (!(isBegin || id)) return null;
    const isOnScreen = its.runtime.getOptions().companions.includes(id);
    if (does === 'roster' && its.made.isMade(id) && !isOnScreen) { me.panel.choose(id); await pause(40); return one('.page h1'); }     // (its page is reached from somewhere else: it isn't in the list)
    if (isBegin && on('make:companion')) { await me.click('make:companion'); return on(key); }
    for (let n = 0; n < 5 && !me.seen(on('makeentry')); n++) await me.click('back');       // (in a narrow window)
    if (isBegin && on('make:companion') && me.seen(on('make:companion'))) { await me.click('make:companion'); return on(key); }
    await me.click('makeentry');
    await me.click(isBegin ? 'make:companion' : 'make:yours');
    if (does !== 'discard') return on(does === 'roster' ? `continue:${id}` : key);
    await me.click(`more:companion ${id}`);
    return all('.pop button').find(node => node.textContent === STRINGS['made.discard']);
  }
  its.runtime.setOptions({ companions: ['bit'] });
  await pause(40);
  return me;
}
// The menu, on its first page. (Into every page of the preview a file is dropped before it's ready, preview.js, and "Make your
// own" opens for it. That is waited for here, or it would come in the middle of a check. What became of the file still stands there.)
export async function openFresh(size = [1040, 782], before = null, mode = null) {
  const me = await openWindow(size, before, mode);
  await until(() => me.title() === STRINGS['made.entry'], 'the page for the file that was dropped');
  await me.panel.finish();
  await pause(40);
  await me.click(size[0] < 700 ? 'back' : 'everyone');
  await pause(40);
  return me;
}
// What the browser has kept as somebody's draft: its squares, "" when there is none.
export const keyOf = id => [`companion.draft.${id}`, `draft.${id}`].find(key => localStorage.getItem(key) !== null);
export const sourceOf = id => { const file = localStorage.getItem(keyOf(id))?.match(/^\d+ ([\s\S]+)$/)?.[1]; return file ? readDraft(file).source : null; };
export const menu = me => me.d.querySelector(MENU);
export async function part(name, run, details) {
  try { await run(); } catch (error) {
    let saw = `${error?.message ?? error} | ${String(error?.stack ?? '').slice(0, 300)}`;   // (WebKit's stack doesn't have the message)
    if (details) try { saw += ` | ${JSON.stringify(details())}`; } catch { /* the window can be gone */ }
    check(name, saw, false);
  }
}
