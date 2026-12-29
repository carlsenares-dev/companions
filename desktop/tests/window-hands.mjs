// A person at the app's windows (fake-app.mjs), for tests: the mouse and the keyboard, as the browser has them from the system, on what
// is drawn there. A control goes by its key in the menu (data-focus) or by a selector. One that is missing, covered, locked or out of
// the window can't be pressed here either, and says so.
import { sleep } from '../../web/test/harness.mjs';

const MODIFIERS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };
const selectorOf = what => (/^\w[\w:.-]*$/.test(what) ? `[data-focus="${what}"]` : what);   // (a key begins with a letter and has no spaces or brackets)

export async function handsOn(win) {
  await win.page.send('Emulation.setFocusEmulationEnabled', { enabled: true });           // (several windows are open: each has the keyboard's focus)
  const { evaluate, until } = win;
  const mouse = (type, [x, y], button = 'none') => win.page.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? 1 : 0, clickCount: button === 'none' ? 0 : 1 });
  async function click(at) {
    await mouse('mouseMoved', at);
    await mouse('mousePressed', at, 'left');
    await mouse('mouseReleased', at, 'left');
  }
  // Where the mouse goes to press it: its middle, scrolled into sight as somebody would, as soon as it stands still (what is drawn little
  // by little above it moves it; ten seconds at most).
  async function middleOf(what) {
    const found = await evaluate(`(async (selector, what) => {
      const find = () => { const nodes = document.querySelectorAll(selector); return nodes.length === 1 ? nodes[0] : nodes.length; };
      let node = find(), was = '';
      for (const end = performance.now() + 10000; performance.now() < end && typeof node !== 'number';) {
        node.scrollIntoView({ block: 'center', behavior: 'instant' });
        const { x, y, width, height } = node.getBoundingClientRect(), now = [x, y, width, height].join();
        if (now === was) break;
        was = now;
        await new Promise(done => requestIdleCallback(() => setTimeout(done, 50), { timeout: 1000 }));
        node = find();
      }
      if (typeof node === 'number') return node + ' of ' + what + ' on ' + (document.querySelector('.page h1')?.textContent ?? 'a page without a name');
      const { left, top, width, height } = node.getBoundingClientRect(), at = [left + width / 2, top + height / 2], hit = document.elementFromPoint(...at);
      if (!width || !height) return what + ' isn’t drawn';
      if (!node.contains(hit)) return what + ' can’t be reached, there is ' + (hit ? hit.localName + '.' + hit.className : 'nothing');
      if (node.disabled || node.getAttribute('aria-disabled') === 'true') return what + ' is locked: ' + node.title;
      return at;
    })(${JSON.stringify(selectorOf(what))}, ${JSON.stringify(what)})`);
    if (typeof found === 'string') throw new Error(found);
    return found;
  }
  const hands = {
    // Each of them hears its click. (One that moves between the press and the end of it hears none: it's clicked again where it is then.)
    async press(...them) {
      for (const what of them) {
        for (let i = 0; ; i++) {
          const at = await middleOf(what);
          await evaluate(`(window.itsClick = null, addEventListener('click', event => { window.itsClick = event.composedPath().some(node => node.matches?.(${JSON.stringify(selectorOf(what))})); }, { capture: true, once: true }))`);
          await click(at);
          const heard = await evaluate('window.itsClick').catch(() => true);     // (the window can be gone by it)
          if (heard === false) throw new Error(`the click on ${what} went to something else`);
          if (heard) break;
          if (i === 4) throw new Error(`${what} was clicked five times and heard nothing`);
        }
      }
    },
    // A key: key('z', 'meta').
    async key(name, ...held) {
      const letter = name.length === 1, modifiers = held.reduce((sum, one) => sum + MODIFIERS[one], 0), code = letter ? `Key${name.toUpperCase()}` : name;
      const windowsVirtualKeyCode = letter ? name.toUpperCase().charCodeAt(0) : { Escape: 27, Enter: 13, Tab: 9 }[name];
      const now = held.includes('shift') && letter ? name.toUpperCase() : name;
      const down = name === 'Enter' ? { type: 'keyDown', text: '\r' } : { type: 'rawKeyDown' };           // (what presses a button is the character)
      for (const how of [down, { type: 'keyUp' }]) await win.page.send('Input.dispatchKeyEvent', { ...how, key: now, code, modifiers, windowsVirtualKeyCode });
    },
    undo: () => hands.key('z', 'meta'),
    redo: () => hands.key('z', 'meta', 'shift'),
    async type(text) { await win.page.send('Input.insertText', { text }); },
    // ---------- what is to be read ----------
    title: () => evaluate(`document.querySelector('.page h1')?.textContent ?? null`),
    has: what => evaluate(`!!document.querySelector(${JSON.stringify(selectorOf(what))})`),
    text: what => evaluate(`document.querySelector(${JSON.stringify(selectorOf(what))})?.textContent ?? null`),
    // Whether a switch is drawn on: null for one that isn't there.
    isOn: what => evaluate(`(node => node && node.getAttribute('aria-checked') === 'true')(document.querySelector(${JSON.stringify(selectorOf(what))}))`),
    told: () => evaluate(`document.querySelector('.told')?.textContent ?? ''`),
    // ... and to wait for.
    sees: (what, ms) => until(`!!document.querySelector(${JSON.stringify(selectorOf(what))})`, `${what} is there`, ms),
    turned: (what, on) => until(`document.querySelector(${JSON.stringify(selectorOf(what))})?.getAttribute('aria-checked') === '${on}'`, `${what} is ${on ? 'on' : 'off'}`),
    hears: text => until(`document.querySelector('.told')?.textContent.includes(${JSON.stringify(text)})`, `it says “${text}”`),
    reads: (what, text) => until(`document.querySelector(${JSON.stringify(selectorOf(what))})?.textContent.includes(${JSON.stringify(text)})`, `${what} says “${text}”`),
    // The page has nothing left to do: what the app has answered by now is in it. (An overlay can be ahead of a page that is busy drawing.)
    rests: () => evaluate(`new Promise(done => { requestIdleCallback(() => done()); })`),
    middleOf, click,
  };
  return hands;
}

// A click on a companion on an overlay, in the middle of the largest part of it that takes clicks. Gives whether it opened the
// settings, as the app was asked. (One that hops out of the way is clicked again where it is then.)
export async function clickOn(app, i, id) {
  const label = `overlay-${i}`, { page } = app.windows[label], logged = app.logged.length, asked = app.asked.length;
  const box = () => app.asked.filter(one => one.from === label && one.command === 'set_hit_regions').at(-1)?.args.regions.filter(one => one.id === id).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const heard = () => app.logged.slice(logged).find(one => one.overlay === label && one.kind === 'click');
  for (const end = Date.now() + 12000; Date.now() < end; await sleep(20)) {
    const part = box();
    if (!part) continue;
    const at = { x: part.x + part.width / 2, y: part.y + part.height / 2 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at, button: 'none', buttons: 0 });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'left', buttons: 1, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'left', buttons: 0, clickCount: 1 });
    for (const soon = Date.now() + 1500; Date.now() < soon && !heard(); ) await sleep(20);
    if (!heard()) continue;
    if (heard().id !== id) throw new Error(`${heard().id} was clicked in the place of ${id}`);
    const opened = app.asked.slice(asked).filter(one => one.from === label && one.command === 'open_settings').map(one => one.args.id);
    if (opened.length > 1 || (opened.length && opened[0] !== id)) throw new Error(`${id} was clicked, and the app was asked for ${opened}`);
    return opened.length === 1;
  }
  throw new Error(`${id} could not be clicked on ${label}`);
}
