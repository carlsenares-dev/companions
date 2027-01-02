// Checking the texts in the settings window (window-texts.js): the texts of
// every language, what is wrong with one where it stands on the screen, and looking at whatever is shown at the window's smallest size
// and its usual one, with scroll bars that take room and without. Is a text cut off, does it stick out of its card or lie over something
// else, does a title or a button take more lines than it has, is it a text at all, and in this language.
//
//   const texts = createTexts({ … });           // where things are in this menu, below
//   await texts.language('de');                 // the menu speaks that from here on
//   await texts.visit('Settings', page);        // looks at what page() gives, in each of the WAYS
//   texts.found[i]                              // of one way: what is wrong -> { where, kind }. Of the language it speaks now
import { LANGUAGES, addTexts } from '/engine/i18n.js';
import { STRINGS } from '/ui/strings.js';
import { APPS } from './made-up-apps.js';
import { all, bars, frames, one, size, speak, words } from './steps.js';

// The settings window as small as it gets and as it opens (desktop/src-tauri/src/panel.rs), and the narrowest that still has the
// list beside the page (ui/menu/css/frame.js).
export const SMALLEST = [380, 480], BESIDE = [700, 520], USUAL = [1040, 744];
// Each differs from the one before in one thing, and so does the way back.
export const WAYS = [[SMALLEST, true], [SMALLEST, false], [BESIDE, false], [USUAL, false], [USUAL, true]].map(([size, bars]) => ({ size, bars }));

export const results = [];
export const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
const wait = ms => new Promise(done => setTimeout(done, ms));
export async function until(done, what, most = 8000) {
  for (const start = performance.now(); performance.now() - start < most; await wait(10)) if (done()) { await frames(); return; }
  throw new Error(`${what} didn't happen`);
}
// What the app refuses because the check asked for it stands in the page's log exactly once, by its code (settings.js: app.fail). Called
// before; what it gives is called once that is there, and takes it out: every other error counts at the end.
export function expectRefusal(code) {
  const { errors } = window.app, at = errors.length;
  return () => {
    if (errors[at] !== code) throw new Error(`expected ${code}, got ${errors[at]}`);
    errors.splice(at, 1);
  };
}

// ---------- the languages' texts ----------
export const plain = text => text.replace(/\u00AD/g, '').replace(/\s+/g, ' ').trim();   // (names have soft hyphens)
export const formsOf = text => (typeof text === 'object' ? Object.values(text) : [text]);  // (a counted one: any of its forms)
const flat = table => Object.entries(table).flatMap(([key, text]) => formsOf(text).map(form => [key, plain(form)]));
const tableOf = async path => flat(await (await fetch(path)).json());
const ENGLISH = await tableOf('/i18n/source/en.json');
// Which key a text comes from, also one with names and numbers filled in: of several that could be it the one with the most words of its own.
export const formOf = (text, ends = '$') => new RegExp(`${ends && '^'}${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\w+\\\}/g, '.+')}${ends}`, 'u');
function keysIn(texts) {
  const same = new Map(), filled = [], itsWords = text => text.replace(/\{\w+\}/g, '').replace(/[^\p{L}]/gu, '').length;
  for (const [key, text] of texts) if (/\{\w+\}/.test(text)) { if (itsWords(text)) filled.push([key, formOf(text), itsWords(text)]); } else if (!same.has(text)) same.set(text, key);
  filled.sort((a, b) => b[2] - a[2]);
  return text => same.get(text) ?? filled.find(([, form]) => form.test(text))?.[0] ?? null;
}
// The longest names a person can give (engine/made-file.js: 24 characters), each one word of wide letters.
const LONGEST = { ru: 'Щ'.repeat(24), ja: 'ウルトラスーパーハイパーデラックスロボットマスタ' };
// A time is written by the system in the language it's in ("30 min", everyone-snow.js: inWords), and several write it as English does.
const isTime = (text, code) => ['minute', 'hour'].some(unit => plain(new Intl.NumberFormat(code, { style: 'unit', unit, unitDisplay: 'short' }).format(Number(text.match(/\d+/)?.[0]))) === text);
const KEYS = new Set(ENGLISH.flatMap(([key]) => [key, key.replace(/^menu\./, '')]).filter(key => key.includes('.')));

const CONTROLS = 'button, input, summary';
const short = text => (text.length > 60 ? `${text.slice(0, 60)}…` : text);
const round = Math.round, name = node => (node.className ? `.${String(node.className).trim().split(/\s+/)[0]}` : node.localName);
const isHeard = '.said, .ed-said';

// menu       the menu's own element. panes: what is looked at from its top. wide: what must not be wider than its place
// sideways   rows that scroll sideways on purpose
// lines      [[which, how many lines it takes at most]]
// leaveOut   what isn't looked at with the page it's on, but only by itself: it comes and goes over the page
// mayBeCut   where a text ends in "…" on purpose, though nothing says the rest there
// inCorner   what lies in the corner of another control on purpose. onto: of which one; then no text of that one may be under it
// names      what is called the same in every language, besides the languages, the apps and the companions of these checks
// apart: keys with the same English words, each beside the selector of its own button.
export function createTexts({ menu, panes, wide, sideways, lines, leaveOut = null, mayBeCut = null, inCorner, onto = null, names = [], apart = {} }) {
  const NAMES = new Set([...Object.values(LANGUAGES), 'W'.repeat(24), 'Nova', 'Zuzu', 'Luma', 'Notes', 'Firefox', 'Discord', ...APPS.map(({ name }) => name), ...names]);
  // (An address is one, too. With a path: a word with a point in it is no address.)
  const isAddress = text => /^(https?:\/\/)?([a-z\d-]+\.)+[a-z]{2,}\/\S+$/.test(text);
  const isName = text => NAMES.has(text) || /^.+\.(png|json|app)$/.test(text) || isAddress(text);
  // A text without what is filled into it: “Pose 2” and “Pose {n}” are the same then, and so are “Delete Nova” and “Delete {name}”. (The
  // longest name first: a short one can be in it.)
  const byLength = [...NAMES].sort((a, b) => b.length - a.length);
  const empty = text => byLength.reduce((its, name) => its.replaceAll(name, '{}'), text.replace(/\{\w+\}/g, '{}')).replace(/\d+(\.\d+)*/g, '{}');

  // ---------- looking at what is there ----------
  // (One whose place is left to what is in it has no box of its own.)
  const isThere = node => node.getClientRects().length > 0 || getComputedStyle(node).display === 'contents';
  // Every text and control under `root`, where it is on the screen, and what is wrong with it: [{ kind, text, says }].
  function look(root) {
    const styles = new Map(), boxes = new Map(), wrong = [];
    const style = node => styles.get(node) ?? styles.set(node, getComputedStyle(node)).get(node);
    const box = node => boxes.get(node) ?? boxes.set(node, node.getBoundingClientRect()).get(node);
    const scrolls = value => ['auto', 'scroll'].includes(value);
    const scrollsAcross = node => node.matches(sideways) && scrolls(style(node).overflowX) && node.scrollWidth > node.clientWidth;
    const isPainted = node => { const s = style(node); return node.matches(CONTROLS) || s.boxShadow !== 'none' || s.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0; };
    const add = (kind, text, says) => wrong.push({ kind, text, says });
    // Where a control stands: one that reaches a little beyond its place on purpose, so that it's easy to hit, has a margin below nothing.
    function placeOf(node) {
      const { x, y, width, height } = box(node), s = style(node), [left, right] = [s.marginLeft, s.marginRight].map(margin => Math.max(0, -parseFloat(margin) || 0));
      return new DOMRect(x + left, y, width - left - right, height);
    }

    // (.heard: a hint that only a screen reader reads out. It takes no room, but its words count as looked at, textsIn.)
    const skips = [isHeard, '.heard', '[hidden], svg, canvas, details:not([open]) > :not(summary)', leaveOut].filter(Boolean).join(', ');
    const things = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      node => (node.nodeType === 1 && (node.matches(skips) || !isThere(node)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      const parent = node.nodeType === 1 ? node : node.parentElement;
      if (style(parent).visibility === 'hidden' || style(parent).clipPath === 'inset(50%)') continue;   // (the words of a button that shows only its sign: for a screen reader)
      if (node.nodeType === 1) {
        if (node.matches(CONTROLS)) things.push({ node, text: plain(node.getAttribute('aria-label') || node.innerText || words(node)), lines: [placeOf(node)] });
      } else if (node.data.trim()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        // (Letters are lower than their line: without a fifth of it above and below, lines that touch don't count.)
        const lines = [...range.getClientRects()].filter(r => r.width > 0).map(r => new DOMRect(r.x, r.y + r.height / 5, r.width, r.height * 3 / 5));
        if (lines.length) things.push({ node, text: plain(node.data), lines, isText: true });
      }
    }

    const readable = (from, text) => {                         // whether all of it can be read in another way
      const more = from.nextElementSibling;
      return plain(from.closest('[title]')?.title ?? '').includes(text) || (more?.matches('.link') && more.getClientRects().length > 0) || (!!mayBeCut && from.matches(mayBeCut));
    };
    const outside = new Set();                                  // the controls that stick out: what is in them isn't said again
    for (const thing of things) {
      const { node, text, lines, isText } = thing, parent = isText ? node.parentElement : node;
      const all = { left: Math.min(...lines.map(r => r.left)), right: Math.max(...lines.map(r => r.right)), top: Math.min(...lines.map(r => r.top)), bottom: Math.max(...lines.map(r => r.bottom)) };
      let across = true, down = true, said = false;
      // (A companion's own moves lie over the whole column when all of them are shown, not only over the card they're in: what is in there is held by them.)
      for (let at = isText ? parent : parent.parentElement; at && (across || down); at = at === root || at.matches('.ed-itself') ? null : at.parentElement) {
        const s = style(at), r = box(at);
        // (An inline element has no box of its own around its text.)
        if (s.display === 'inline' || at.matches('.ed-mark')) continue;   // (nor does a frame on the grid, whose name is on it)
        const overX = across ? Math.max(all.right - r.right, r.left - all.left) : 0, overY = down ? Math.max(all.bottom - r.bottom, r.top - all.top) : 0;
        if (across && scrollsAcross(at)) across = false;
        if (down && scrolls(s.overflowY)) down = false;
        const over = Math.max(across ? overX : 0, down ? overY : 0);
        if (over <= 1 || said) continue;
        const cuts = (across && overX > 1 && s.overflowX !== 'visible' && !scrolls(s.overflowX)) || (down && overY > 1 && s.overflowY !== 'visible' && !scrolls(s.overflowY));
        if (cuts && isText && at !== one(menu)) { if (!readable(at, text)) add('cut', text, `cut off by ${round(Math.max(over, across ? at.scrollWidth - at.clientWidth : 0))} px in ${name(at)}`); said = true; }
        else if (cuts || scrolls(s.overflowX) || isPainted(at)) {
          if (!isText) outside.add(node);
          if (!outside.has(isText ? parent.closest(CONTROLS) : null)) add('out', text, `sticks out of ${name(at)} by ${round(over)} px`);
          said = true;
        }
      }
      // Where it can be seen: what is hidden lies over nothing. (The page and the list are looked at as if all of them
      // were in view.)
      thing.seen = lines.map(({ left, right, top, bottom }) => {
        for (let at = isText ? parent : parent.parentElement; at && at !== root && !at.matches(menu); at = at.parentElement) {
          const { overflowX, overflowY } = style(at), edge = box(at), hides = value => ['hidden', 'clip'].includes(value);
          if (hides(overflowX) || scrollsAcross(at)) { left = Math.max(left, edge.left); right = Math.min(right, edge.right); }
          if (hides(overflowY)) { top = Math.max(top, edge.top); bottom = Math.min(bottom, edge.bottom); }
        }
        return { left, right, top, bottom };
      }).filter(r => r.right > r.left && r.bottom > r.top + 1);   // (of a line that is cut off a hair can be left)
      // (What it scrolls in: what stands beside that is only met by what is in view there.)
      const scrollers = [];
      for (let at = isText ? parent : parent.parentElement; at && at !== root && !at.matches(menu); at = at.parentElement) if (scrolls(style(at).overflowY)) scrollers.push(at);
      thing.scrollers = scrollers;
      // The "…" of a text that is a hair too wide, and the words in an empty field, which are no text of the page.
      if (isText && !said && style(parent).textOverflow === 'ellipsis' && parent.scrollWidth > parent.clientWidth && !readable(parent, text)) add('cut', text, `cut off by ${parent.scrollWidth - parent.clientWidth} px in ${name(parent)}`);
      if (node.placeholder && node.matches(':placeholder-shown')) {
        const paint = document.createElement('canvas').getContext('2d'), s = style(node);
        paint.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const over = paint.measureText(node.placeholder).width - node.clientWidth + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight);
        if (over > 0) add('cut', node.placeholder, `cut off by ${round(over)} px in its field`);
      }
    }
    // (The page behind an open editor isn't seen, and gets its size when it comes back.)
    for (const pane of root.querySelectorAll(wide)) if (pane.scrollWidth > pane.clientWidth + 1 && style(pane).visibility !== 'hidden') {
      const end = pane.getBoundingClientRect().left + pane.clientWidth + 1, first = [...pane.querySelectorAll('*')].find(one => one.getBoundingClientRect().right > end);
      add('out', name(pane), `is ${pane.scrollWidth - pane.clientWidth} px wider than its place${first ? `: ${name(first)}` : ''}`);
    }
    // What comes over the page has to be inside the window.
    if (leaveOut && root.matches(leaveOut)) {
      const its = box(root), edge = one(menu).getBoundingClientRect(), over = Math.max(edge.left - its.left, its.right - edge.right, edge.top - its.top, its.bottom - edge.bottom);
      if (over > 1) add('out', plain(root.textContent), `sticks out of the window by ${round(over)} px`);
    }

    // Over one another: controls, and texts that are in none, or in the same one. (In pictures the switch is in the
    // corner of the button that opens the page.)
    const pieces = things.flatMap(({ node, text, seen, isText, scrollers }) => seen.map(r => ({ node, text, r, isText, scrollers, within: isText ? node.parentElement.closest(CONTROLS) : null }))).sort((a, b) => a.r.top - b.r.top);
    const isCorner = p => !p.isText && p.node.matches(inCorner), isUnder = (p, q) => isCorner(p) && (!onto || q.within?.matches(onto) || (!q.isText && q.node.matches(onto)));
    // Whether these two may not lie over one another. What lies in a corner of a control may, but not over its text.
    function areApart(a, b) {
      if (onto && (isUnder(a, b) || isUnder(b, a))) return a.isText !== b.isText;
      return a.within === b.within && !(!onto && (isCorner(a) || isCorner(b)));
    }
    // Two in the same list that scrolls are looked at as if all of it were in view; of one that is in another list, or in none, only
    // what can be seen of it there counts.
    function meetInView(a, b) {
      const inView = (p, other) => p.scrollers.filter(at => !other.scrollers.includes(at)).map(box).reduce(({ top, bottom }, its) => ({ top: Math.max(top, its.top), bottom: Math.min(bottom, its.bottom) }), p.r);
      const one = inView(a, b), two = inView(b, a);
      return Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 1;
    }
    pieces.forEach((a, i) => {
      for (let k = i + 1; k < pieces.length && pieces[k].r.top < a.r.bottom - 1; k++) {
        const b = pieces[k], wide = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        if (wide <= 1 || a.node === b.node || !areApart(a, b) || !meetInView(a, b)) continue;
        add('over', a.text, `lies over “${short(b.text)}” by ${round(wide)} px`);
      }
    });

    // The most lines one under another. (What stands beside words of two lines, halfway down, is no third one.)
    const linesOf = node => {
      const rows = things.flatMap(({ node: at, seen, isText }) => (isText && node.contains(at) ? seen : [])).sort((a, b) => a.top - b.top), deep = [];
      rows.forEach((r, i) => { deep[i] = 1 + Math.max(0, ...rows.slice(0, i).flatMap((over, k) => (over.bottom <= r.top + 1 && over.left < r.right && r.left < over.right ? deep[k] : []))); });
      return Math.max(0, ...deep);
    };
    for (const [which, most] of lines) for (const node of root.querySelectorAll(which)) {
      const lines = node.getClientRects().length ? linesOf(node) : 0;
      if (lines > most) add('lines', plain(node.textContent), `takes ${lines} lines, not ${most}`);
    }
    // A choice's buttons may take more rows, evenly (dom.js balance), but not one each.
    for (const seg of root.querySelectorAll('.seg')) {
      const tops = [...seg.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => round(box(b).top));
      if (tops.length > 2 && new Set(tops).size === tops.length) add('lines', plain(seg.getAttribute('aria-label') ?? ''), 'has its buttons one under the other');
    }
    return wrong;
  }
  // Every text a person reads, sees when pointing at something, or hears there.
  function textsIn(root) {
    const said = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      node => (node.nodeType === 1 && (node.matches(isHeard) || !isThere(node)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      // The picture's frame has a title, but neither a pointer nor a screen reader can reach it.
      if (node.nodeType === 1 && node.matches('[aria-hidden="true"] iframe') && getComputedStyle(node).pointerEvents === 'none') continue;
      if (node.nodeType === 1) said.push(...['title', 'aria-label', 'placeholder'].map(key => node.getAttribute(key) ?? '')); else said.push(node.data);
    }
    return new Set(said.map(plain).filter(Boolean));
  }

  // ---------- one language ----------
  const seen = new Set(ENGLISH.map(([, text]) => text));       // what English says anywhere, also with names filled in
  const looked = new Set();                                    // the texts that were looked at, in English
  const buttons = new Set();
  let code = 'en', own = [], mine, forms, keyOf = () => null, found = [];   // found: per way, a line for each thing that is wrong
  async function language(next) {
    found = WAYS.map(() => new Map());                         // (first: one the menu doesn't come to speak has nothing of the last one's)
    await speak(code = next);
    own = code === 'en' ? ENGLISH : await tableOf(`/i18n/${code}.json`);
    keyOf = keysIn(own);
    mine = new Set(own.map(([, text]) => text));
    forms = new Set([...mine].map(empty));
  }
  const inWords = ({ text, says }) => `“${short(text)}”${keyOf(text) ? ` (${keyOf(text)})` : ''} ${says}`;
  function strangers(root) {
    // (Two of them with a colon or a comma between, “Skin: Original” or “Bit, Block”: each for itself, since both can be the same word in another language.)
    const isKnown = text => mine.has(text) || isName(text) || isTime(text, code), isMine = text => isKnown(text) || [': ', ', '].some(by => text.includes(by) && text.split(by).every(isKnown)), out = [];
    if (code === 'en') for (const [key, selector] of Object.entries(apart)) {
      const button = root.querySelector(selector);
      if (button && isThere(button) && plain(button.innerText) === STRINGS[key]) buttons.add(key);
    }
    for (const text of textsIn(root)) {
      if (KEYS.has(text) || /\{\w+\}/.test(text)) out.push({ kind: 'key', text, says: 'is a key, not a text' });
      else if (code === 'en') { seen.add(text); looked.add(text); }
      else if (seen.has(text) && /\p{L}{2}/u.test(text) && !isMine(text) && !forms.has(empty(text))) out.push({ kind: 'english', text, says: 'is still English' });
    }
    return out;
  }
  let turn = 0, barsNow = null;
  // ready: brings back what has gone when the window got another size (a small menu, words that stand there for a moment).
  // quick: for what has nothing in it that scrolls, so that the bars change nothing.
  async function visit(where, root = () => one(menu), { ready = async () => {}, quick = false } = {}) {
    const ways = [...WAYS.keys()].filter(i => !quick || !WAYS[i].bars);
    for (const i of turn++ % 2 ? ways.reverse() : ways) {      // (from the one it has, so it changes less often)
      const [width, height] = WAYS[i].size;
      if (one(menu).offsetWidth !== width) await size(width, height);
      if (barsNow !== WAYS[i].bars) await bars(barsNow = WAYS[i].bars);
      const scrolled = all(panes).filter(pane => pane.scrollTop || pane.scrollLeft);
      for (const pane of scrolled) pane.scrollTo(0, 0);
      if (scrolled.length) { await frames(); await frames(); }   // (a small menu goes when what is behind it scrolls)
      await ready();
      if (!root()) throw new Error(`${where} isn't there to be looked at`);
      for (const problem of [...look(root()), ...strangers(root())]) {
        const line = inWords(problem);
        if (!found[i].has(line)) found[i].set(line, { where, kind: problem.kind });
      }
    }
  }

  // ---------- whether it notices ----------
  // Each kind of trouble, made in German, where there is none: one text four times as long, or another one, or a button moved. It has to
  // be found, by the text it is about.
  async function notices(what, kind, key, change, root) {
    await language('de');
    const text = own.find(([k]) => k === key)[1], ofKind = () => [...look(root()), ...strangers(root())].filter(p => p.kind === kind);
    const before = ofKind(), mend = change(text);
    window.panel.refresh();
    await frames();
    await frames();
    const after = ofKind().filter(p => p.text.startsWith(text) || p.text === mend.text || p.says.includes(short(text)));   // (of two that lie over one another either can be the first)
    mend();
    check(`it notices ${what}`, before.length ? `there without it: ${before[0].text} ${before[0].says}` : after.length ? `“${after[0].text.slice(0, 40)}” ${after[0].says}` : 'noticed nothing', !before.length && after.length);
  }
  return {
    language, visit, notices, looked,
    look: root => [...look(root), ...strangers(root)],
    get code() { return code; }, get found() { return found; },
    longest: () => LONGEST[code] ?? 'W'.repeat(24),
    // Whether this language has that one of the menu's texts already.
    has: key => own.some(([its]) => its === `menu.${key}`),
    // At the window's smallest size, where most is found.
    async small() { await size(...SMALLEST); await bars(barsNow = false); },
    // The texts of the menu that nobody has looked at, among these keys. (Of a counted one any of its forms will do.)
    missed(keys) {
      const texts = [...looked];
      return keys.filter(key => Object.hasOwn(apart, key) ? !buttons.has(key) : !formsOf(STRINGS[key]).some(form => texts.some(text => formOf(plain(form), '').test(text))));
    },
  };
}

// What makes the trouble: another text (four times the same one, unless there is another), or a rule for the page.
export const says = (key, other) => text => { const now = other ?? Array(4).fill(text).join(' '); addTexts('de', { [key]: now }); return Object.assign(() => addTexts('de', { [key]: text }), { text: now }); };
export const styled = rule => () => { const sheet = Object.assign(document.createElement('style'), { textContent: rule }); document.head.append(sheet); return () => sheet.remove(); };

// ---------- an editor ----------
export const area = (c0, r0, c1, r1) => Array.from({ length: (c1 - c0 + 1) * (r1 - r0 + 1) }, (_, i) => [c0 + i % (c1 - c0 + 1), r0 + Math.floor(i / (c1 - c0 + 1))]);
export async function stroke(...squares) {
  const paper = one('.ed-paper'), { left, top } = paper.getBoundingClientRect(), sq = parseFloat(paper.style.getPropertyValue('--sq'));
  const send = (type, [c, r]) => paper.dispatchEvent(new PointerEvent(type, { clientX: left + (c + 0.5) * sq, clientY: top + (r + 0.5) * sq, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
  send('pointerdown', squares[0]);
  for (const square of squares.slice(1)) send('pointermove', square);
  send('pointerup', squares.at(-1));
  await frames();
}
// (An open editor lies over the page it came from, which has a Back of its own.)
export const key = which => one(`.companion-maker [data-focus="${which}"]`) ?? one(`[data-focus="${which}"]`);
// A press whose answer takes a while.
export async function pressed(which, done, what = which) { key(which).click(); await until(done, what); }

// What it will be and an empty grid with each of the tools, then what is known of one without eyes. open: presses the button that begins a
// new one. other: one that goes on with that one. The editor is closed again after each.
export async function throughEditor({ visit, open, other, app }) {
  const has = which => () => key(which) !== null;
  await open();
  await until(has('start:empty'), 'the first question');
  await visit('coloring, the first question');
  await pressed('start:templates', () => all('.ed-shape[data-shape]').length, 'the templates');
  await visit('coloring, the templates');
  await pressed('start:empty', () => one('.ed-paper'), 'the grid');
  for (const tool of ['pencil', 'fill', 'picker', 'select', 'size']) {
    await pressed(`tool:${tool}`, () => key(`tool:${tool}`).getAttribute('aria-pressed') === 'true');
    await visit(`coloring, an empty grid: ${tool}`);
  }
  await pressed('back', has('start:empty'), 'Back from an empty grid to the first question');
  await pressed('back', () => !one('.companion-maker'), 'Back from the first question to the menu');
  await other();
  await until(() => one('.ed-paper') && key('known:eyes'), 'the editor');
  await visit('coloring one without eyes');
  for (const [part, kind] of [['eyes', 'round'], ['arms', 'block'], ['legs', 'block2']]) {
    await pressed(`known:${part}`, () => key(`ready:${part}:${kind}`), `the row ${part}`);
    await visit(`coloring, its ${part}`);
    await pressed(`ready:${part}:${kind}`, () => key(`tint:${part}`), 'ready ones');
    await visit(`coloring, ready ${part}`);
  }
  await pressed('tint:legs', has('chooser:cancel'));
  await visit('coloring, the color of its legs');
  await pressed('chooser:cancel', () => !key('chooser:cancel'));
  await pressed('view:side', has('side:drawn'));
  await visit('coloring, its side');
  await pressed('side:drawn', () => key('side:drawn').classList.contains('on'));
  await stroke([1, 1], [2, 1]);
  await pressed('side:front', has('side:keep'));
  await visit('coloring, before its side goes');
  await pressed('side:keep', () => !key('side:keep'));
  app.fail.draft_save = 'write-failed';
  await stroke([1, 3], [2, 3]);
  await until(() => one('.ed-bad') && one('.notice'), '“Not kept”');
  await visit('coloring, not kept');
  delete app.fail.draft_save;
  await pressed('back', () => !one('.companion-maker'), 'Back to the menu after one that was not kept');
  await until(() => !one('.notice'), 'the next try');
}
