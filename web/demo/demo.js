// The demo page's own parts: the copy button, the version, "Forget my choices" and the "Meet them"
// list. The list is built on window.Companions the way a site's own menu would be (web/README.md):
// designs() and groups() for what there is, drawPortrait() for the pictures, setOnScreen() to bring
// one onto the page, and the events to stay in step with the settings sheet.
const Companions = window.Companions;
const $ = selector => document.querySelector(selector);
const PORTRAIT = { width: 96, height: 72 };           // CSS pixels (demo.css: .pick canvas)

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// ---------- the copy button ----------
function copyButton(button) {
  const code = document.getElementById(button.dataset.copy);
  let timer = 0;
  const say = text => {
    button.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = 'Copy'; }, 1800);
  };
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      say('Copied');
    } catch {
      // No clipboard here (an older browser, a page without https): select it for Ctrl+C instead.
      getSelection().selectAllChildren(code);
      say('Selected');
    }
  });
}
for (const button of document.querySelectorAll('[data-copy]')) copyButton(button);

// ---------- the companions ----------
const list = $('#picks'), find = $('#find'), forget = $('#forget');
const empty = $('#picks-empty'), off = $('#picks-off'), count = $('[data-count]');
const picks = new Map();                              // id -> { button, canvas, name, words }

function notRunning() {
  off.hidden = false;
  find.disabled = forget.disabled = true;
}

// While they restart (Forget my choices) the list can't change anything.
function setReady(on) {
  find.disabled = forget.disabled = !on;
  for (const { button } of picks.values()) button.disabled = !on;
}

function mark(id, on) {
  const pick = picks.get(id);
  if (!pick) return;
  pick.button.setAttribute('aria-pressed', String(on));
  pick.button.title = `${on ? 'Take' : 'Bring'} ${pick.name} ${on ? 'off' : 'onto'} the page`;
}
function draw(id) {
  const pick = picks.get(id);
  if (pick) Companions.drawPortrait(pick.canvas, id);
}

// The pictures need every design, and those take longest: the list shows at once, its pictures a
// moment later (those on the page could be drawn now, but all at once looks calmer). A card whose design
// can't be had stays empty, and the design is asked for again when somebody next uses the list.
let isMissing = false;
async function bringPictures() {
  isMissing = false;
  let failed = null;
  try { await Companions.load(); } catch (e) { failed = e; }
  for (const id of picks.keys()) {
    try { draw(id); } catch (e) { failed ??= e; }
  }
  isMissing = failed !== null;
  if (isMissing) console.warn(failed.message);
}
const askAgain = () => { if (isMissing) bringPictures(); };

function card(design) {
  const canvas = el('canvas');
  const dpr = Math.min(3, Math.max(1, Math.round(globalThis.devicePixelRatio || 1)));
  canvas.width = PORTRAIT.width * dpr;
  canvas.height = PORTRAIT.height * dpr;
  canvas.setAttribute('aria-hidden', 'true');
  const button = el('button', 'pick', canvas, el('span', '', design.name));
  button.type = 'button';
  button.addEventListener('click', () => {
    try {
      Companions.setOnScreen(design.id, button.getAttribute('aria-pressed') !== 'true');
    } catch (e) {
      console.warn(e.message);                        // not running (restarting): nothing to change
    }
  });
  picks.set(design.id, { button, canvas, name: design.name, words: `${design.name} ${design.id} ${design.group}`.toLowerCase() });
  mark(design.id, design.onScreen);
  return button;
}

function build() {
  const designs = Companions.designs();
  picks.clear();
  list.replaceChildren(...Companions.groups().map(group => {
    const grid = el('div', 'grid', ...designs.filter(d => d.group === group).map(card));
    return el('section', 'group', el('h3', '', group), grid);
  }));
  bringPictures();
  count.textContent = `All ${designs.length} companions`;
  off.hidden = true;
  filter();
  setReady(true);
}

// Every word typed must appear in the name, the id or the group.
function filter() {
  const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const pick of picks.values()) {
    pick.button.hidden = !words.every(word => pick.words.includes(word));
    if (!pick.button.hidden) shown++;
  }
  for (const group of list.children) group.hidden = !group.querySelector('.pick:not([hidden])');
  empty.hidden = shown > 0 || picks.size === 0;
}

if (!Companions) {
  notRunning();                                        // the script didn't load
} else {
  for (const node of document.querySelectorAll('[data-version]')) node.textContent = Companions.version;
  find.addEventListener('input', filter);
  find.addEventListener('focusin', askAgain);
  forget.addEventListener('click', async () => {
    setReady(false);
    try { await Companions.reset(); } catch (e) { console.error(e); notRunning(); }
  });
  Companions.on('change', change => {
    if (change.type === 'onScreen') { mark(change.id, change.on); askAgain(); }
    else if (change.type === 'failed') mark(change.id, false);
    else if (change.type === 'companion') draw(change.id);
  });
  Companions.on('start', build);
  Companions.on('destroy', () => setReady(false));
  // The tag starts them; this is the same start, so it only waits for it (and builds the list if
  // it was already running before this script).
  Companions.start().then(() => { if (!picks.size) build(); }, notRunning);
}
