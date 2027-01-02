// Tests only (src-tauri/src/test_commands.rs, tests/live/): what a person does in the settings window, done in its
// page. Each is the event the browser sends for the mouse or the keyboard, to what is really there: a control that
// is missing, covered, locked or switched off can't be used here either. So it goes the way a person's own click
// goes, and can do no more.

// The control the menu calls `key` (data-focus), brought into sight; or `key/2`: the second choice in the small menu that one has open.
// Throws when the mouse wouldn't reach it.
function reach(key) {
  const [, opener, nth] = /^(.+)\/(\d+)$/.exec(key) ?? [];
  const nodes = opener ? [document.querySelectorAll(`.pop[data-opener="${CSS.escape(opener)}"] button`)[nth - 1]].filter(Boolean) : [...document.querySelectorAll(`[data-focus="${CSS.escape(key)}"]`)];
  if (!nodes.length) throw new Error(`there is no ${key}`);
  const over = node => {
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    const { left, top, width, height } = node.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2);
  };
  // (An open editor lies over the page, and each of them has a Back: the one that can be reached is meant.)
  const node = nodes.find(one => one.contains(over(one)));
  if (!node) { const hit = over(nodes[0]); throw new Error(`${key} is out of reach${hit ? `, behind ${hit.localName}.${hit.className}` : ''}`); }
  // (One of the editor's that can't be used yet says why in its tooltip.)
  if (node.disabled || node.getAttribute('aria-disabled') === 'true') throw new Error(`${key} is switched off${node.title ? `: ${node.title}` : ''}`);
  return node;
}

const PAGE = '.page';

const HANDS = {
  // Drops a file in the middle of the window. The page has to take each of these events, or the browser would open
  // the file in its place.
  drop({ name, bytes }) {
    const x = innerWidth / 2, y = innerHeight / 2, dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(bytes)], name, { type: name.endsWith('.png') ? 'image/png' : '' }));
    for (const type of ['dragenter', 'dragover', 'drop']) {
      const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX: x, clientY: y });
      (document.elementFromPoint(x, y) ?? document.documentElement).dispatchEvent(event);
      if (!event.defaultPrevented) throw new Error(`the page left the ${type} to the browser`);
    }
  },
  // (The editor's grid hears where a press is and when it ends, not that there was a click.)
  press({ on }) {
    const node = reach(on);
    if (node.getAttribute('role') !== 'application') { node.click(); return; }
    const { left, top, width, height } = node.getBoundingClientRect(), at = { clientX: left + width / 2, clientY: top + height / 2 };
    for (const [type, buttons] of [['pointerdown', 1], ['pointerup', 0]]) node.dispatchEvent(new PointerEvent(type, { ...at, buttons, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true }));
  },
  // In place of what is in the field, which isn't left: the menu doesn't know yet that the person is done. After
  // that the page does nothing else for `busy` ms, as on a slow computer.
  type({ into, text, busy = 0 }) {
    const field = reach(into);
    field.focus();
    field.value = text;
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    // (once the answer is on its way)
    if (busy) setTimeout(() => { for (const end = performance.now() + busy; performance.now() < end;); }, 50);
  },
  // title: of the page that is open. editor: true while an editor is over it. notices: what the window itself has to say (an open editor has them over it: the last ones there). notes: what the lines on it say, such as why something didn't work. said: what a screen reader was told last.
  // lists: what stands over the companions in the side bar, which says so when everyone is hidden. hidden: the system tells the page that nobody can see its window. With a row of animations open in the editor also how
  // many there are, and how many have their picture (its worker makes those). With the list of apps open how many it has, how
  // many of them have their icon by now, how many are known to have none, and the first with one. With one of them picked how many
  // companions there are to choose from, and what the page says about it. asks: the button that says yes to the first question about a file, while there is one.
  look() {
    const tiles = document.querySelectorAll('.ed-tile').length, texts = where => [...document.querySelectorAll(where)].map(p => p.textContent);
    const all = where => document.querySelectorAll(where).length, LIST = '.app-list:not([hidden]) .tile-pick', PICKED = '.app-one:not([hidden])';
    const asks = document.querySelector('[data-focus^="answer:"][data-focus$=":first"]')?.dataset.focus;
    return { title: document.querySelector(`${PAGE} h1`)?.textContent ?? null, ...(document.querySelector('.companion-editor') && { editor: true }), ...(asks && { asks }),
      notices: [...[...document.querySelectorAll('.notices')].at(-1)?.querySelectorAll('p') ?? []].map(p => p.textContent), notes: texts(`${PAGE} .note p`), said: document.querySelector('.said')?.textContent ?? '', lists: texts('.list h2'), hidden: document.hidden,
      ...(tiles && { tiles, pictures: document.querySelectorAll('.ed-tile .ed-drawn').length }),
      ...(all(LIST) && { apps: all(LIST), icons: all(`${LIST} canvas`), without: all(`${LIST}[aria-disabled]`), first: document.querySelector(`${LIST}:has(canvas)`)?.dataset.focus ?? null }),
      ...(all(PICKED) && { ways: all(`${PICKED} .app-ways canvas`), line: texts(`${PICKED} .app-line`).join() }) };
  },
};

// Does it, and gives `log` the debug log's line about it: whether it could, else why not, and what it saw. With `drawn`
// only when the page draws its next picture. A window that is covered or minimized may not be drawn at all: then that is
// as soon as it can be seen again, and the line says what it shows first.
export function byHand({ does, on, into, name, drawn = false, ...more }, log) {
  const line = { kind: 'settings_did', does, on: on ?? into ?? name, ...(drawn && { drawn }) };
  const act = () => { try { return { ...line, done: true, ...HANDS[does]({ on, into, name, ...more }) }; } catch (e) { return { ...line, done: false, why: e.message }; } };
  if (drawn) requestAnimationFrame(() => log(act())); else log(act());
}
