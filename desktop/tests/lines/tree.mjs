// What a page in the hidden test browser is for macOS: its elements on screen as Chromium tells them there (their
// roles, frames and what holds each), from the browser's own accessibility tree and the page's layout, in the order
// and the number in which the app reads them (`page.rs`). And what lies at every point of it. Never a name or a text.
// Checked against what the app reads from a real one: `live_page` in src-tauri/src/system/macos/apps/tests.rs.

// Chromium's roles as macOS gets them; what isn't here is a group.
const ROLES = {
  RootWebArea: 'AXWebArea', StaticText: 'AXStaticText', heading: 'AXHeading', link: 'AXLink', image: 'AXImage', img: 'AXImage', Canvas: 'AXImage',
  button: 'AXButton', PopUpButton: 'AXPopUpButton', checkbox: 'AXCheckBox', switch: 'AXCheckBox', radio: 'AXRadioButton', tab: 'AXRadioButton',
  textbox: 'AXTextField', searchbox: 'AXTextField', combobox: 'AXComboBox', spinbutton: 'AXIncrementor', ColorWell: 'AXColorWell',
  Date: 'AXDateField', DateTime: 'AXDateField', InputTime: 'AXTimeField', slider: 'AXSlider', progressbar: 'AXProgressIndicator', meter: 'AXLevelIndicator',
  scrollbar: 'AXScrollBar', separator: 'AXSplitter', list: 'AXList', listbox: 'AXList', DescriptionList: 'AXList', ListMarker: 'AXListMarker', option: 'AXStaticText',
  table: 'AXTable', grid: 'AXTable', treegrid: 'AXTable', row: 'AXRow', cell: 'AXCell', gridcell: 'AXCell', columnheader: 'AXCell', rowheader: 'AXCell',
  tree: 'AXOutline', treeitem: 'AXRow', tablist: 'AXTabGroup', toolbar: 'AXToolbar', radiogroup: 'AXRadioGroup',
  menu: 'AXMenu', menubar: 'AXMenuBar', menuitem: 'AXMenuItem', menuitemcheckbox: 'AXMenuItem', menuitemradio: 'AXMenuItem', DisclosureTriangle: 'AXButton',
};
// What tells nothing of what is in it (a button's words are its name); a page's summary is a button that does, and a tab
// does when there is more in it than one text.
const LEAVES = new Set(['AXImage', 'AXSlider', 'AXProgressIndicator', 'AXLevelIndicator', 'AXScrollBar', 'AXSplitter', 'AXStaticText', 'AXTextField', 'AXTextArea',
  'AXButton', 'AXPopUpButton', 'AXCheckBox', 'AXRadioButton', 'AXMenuItem']);
// Left out: what it holds hangs from what holds it.
const LEFT_OUT = new Set(['rowgroup']);
// So many elements the app takes in at most, and so many of them are the page's last ones (`page.rs`: ELEMENTS, LAST).
const ELEMENTS = 900, LAST = 60;

const property = (node, name) => node.properties?.find(p => p.name === name)?.value?.value;

// Where everything in the page is drawn, and what is cut off by what scrolls: by the browser's number for each node.
async function layout(send, view) {
  const dots = (await send('Runtime.evaluate', { expression: 'devicePixelRatio', returnByValue: true })).result.value;
  const shot = await send('DOMSnapshot.captureSnapshot', { computedStyles: ['overflow-x', 'overflow-y', 'position'], includePaintOrder: true });
  const word = i => shot.strings[i] ?? '';
  const nodes = new Map();
  const place = (d, offset, clip) => {
    const doc = shot.documents[d], { parentIndex, backendNodeId, contentDocumentIndex } = doc.nodes, at = new Map();
    doc.layout.nodeIndex.forEach((n, k) => { if (!at.has(n)) at.set(n, k); });
    const [dx, dy] = [offset[0] - (doc.scrollOffsetX || 0), offset[1] - (doc.scrollOffsetY || 0)];
    const seen = new Array(parentIndex.length);
    parentIndex.forEach((parent, n) => {
      const k = at.get(n), up = parent >= 0 ? seen[parent] : null;
      let rect = null, inner = up?.inner ?? clip, fixed = up?.fixed ?? clip;
      if (k !== undefined) {
        const [x, y, w, h] = doc.layout.bounds[k].map(v => v / dots), [ox, oy, position] = (doc.layout.styles[k] ?? []).map(word);
        rect = [x + dx, y + dy, x + dx + w, y + dy + h];
        const within = position === 'fixed' ? clip : inner;
        const cuts = parent >= 0 && [ox, oy].some(v => v && v !== 'visible');
        seen[n] = { rect, clip: within, inner: cuts ? cut(within, rect) : within, fixed };
      } else seen[n] = { rect: null, clip: inner, inner, fixed };
      nodes.set(backendNodeId[n], { ...seen[n], parent: parent >= 0 ? backendNodeId[parent] : up?.outside ?? null });
    });
    contentDocumentIndex.index.forEach((n, k) => {
      const holder = seen[n];
      if (!holder?.rect) return;
      const inside = contentDocumentIndex.value[k];
      place(inside, [holder.rect[0], holder.rect[1]], cut(holder.inner, holder.rect));
      const root = shot.documents[inside].nodes.backendNodeId[0];
      nodes.get(root).parent = backendNodeId[n];
    });
  };
  place(0, [0, 0], view);
  return nodes;
}

const cut = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const empty = r => !(r[2] > r[0] && r[3] > r[1]);

async function trees(send) {
  const frames = [], walk = f => { frames.push(f.frame.id); f.childFrames?.forEach(walk); };
  walk((await send('Page.getFrameTree')).frameTree);
  const all = new Map();
  for (const frameId of frames) {
    const { nodes } = await send('Accessibility.getFullAXTree', { frameId }).catch(() => ({ nodes: [] }));
    for (const n of nodes) all.set(`${frameId} ${n.nodeId}`, { ...n, frameId, key: `${frameId} ${n.nodeId}` });
  }
  return { all, top: frames[0] };
}

// The page's elements on screen: `{ role, subrole, rect: [left, top, right, bottom], parent, whole }`, the page itself first.
export async function elements(send, view, { system = 'mac', most = ELEMENTS } = {}) {
  const [{ all, top }, drawn] = [await trees(send), await layout(send, view)];
  const byDom = new Map(), roots = new Map();
  for (const n of all.values()) {
    if (n.backendDOMNodeId !== undefined) byDom.set(n.backendDOMNodeId, n);
    if (n.role?.value === 'RootWebArea') roots.set(n.frameId, n);
  }
  const els = [], index = new Map();
  const visit = (n, parent) => {
    let me = parent;
    const chromium = n.role?.value, root = chromium === 'RootWebArea' && n.frameId === top;
    const kids = (n.childIds ?? []).map(id => all.get(`${n.frameId} ${id}`)).filter(Boolean);
    if (chromium === 'InlineTextBox' || chromium === 'LineBreak') return;
    if ((!n.ignored && !LEFT_OUT.has(chromium)) || root) {
      const where = drawn.get(n.backendDOMNodeId), rect = root ? view : where?.rect;
      // (Its frame ends where what scrolls or the window cuts it off.)
      const shown = rect && !empty(rect) ? cut(where?.clip && !root ? where.clip : view, rect) : null;
      if (shown && !empty(shown)) {
        const el = as(n, chromium, kids);
        el.rect = outward(shown); el.parent = root ? null : parent; el.dom = n.backendDOMNodeId;
        me = els.length; els.push(el);
      }
    }
    if (me !== parent) index.set(n.backendDOMNodeId, me);
    if (me !== parent && LEAVES.has(els[me].role) && !opens(n, chromium, kids)) return;
    for (const k of kids) visit(k, me);
    if (chromium === 'Iframe' || chromium === 'IframePresentational') {
      for (const [dom, place_] of drawn) if (place_.parent === n.backendDOMNodeId) { const inside = byDom.get(dom); if (inside?.role?.value === 'RootWebArea' && inside.frameId !== n.frameId) visit(inside, me); }
    }
  };
  visit(roots.get(top), null);
  const read = system === 'windows' ? levels(els, most) : some(els, most);
  // The element any node of the page belongs to: its own, or the nearest that holds it.
  const known = k => { while (!read.at.has(k)) k = els[k].parent; return read.at.get(k); };
  const of = dom => { for (let d = dom; d !== null && d !== undefined; d = drawn.get(d)?.parent) if (index.has(d)) return known(index.get(d)); return 0; };
  return { els: read.els, of };
}

// What the app takes in of a page with more than that on screen: the first and the last ones. One whose parent isn't
// among them hangs from the page, and what holds the last one before the gap wasn't read whole.
export function some(els, most = ELEMENTS) {
  const found = els.length - 1, out = found > most ? [most - LAST, found - LAST] : [found, found];
  const at = new Map([[0, 0]]), read = [els[0]];
  els.forEach((e, k) => {
    if (k === 0) return;
    if (k - 1 === out[0] && out[1] > out[0]) for (let p = read.at(-1).parent; p !== null; p = read[p].parent) read[p].whole = false;
    if (k - 1 >= out[0] && k - 1 < out[1]) return;
    at.set(k, read.length);
    read.push({ ...e, parent: at.get(e.parent) ?? 0 });
  });
  return { els: read, at };
}

// The same on Windows (windows_apps/page.rs): level by level from the page down, until it has that many. What still holds
// some then wasn't read whole.
function levels(els, most) {
  const kids = els.map(() => []), at = new Map([[0, 0]]), read = [els[0]], queue = [0];
  els.forEach((e, k) => { if (k) kids[e.parent].push(k); });
  for (const holder of queue) for (const k of kids[holder]) {
    if (read.length >= most) { read[at.get(holder)].whole = false; break; }
    at.set(k, read.length);
    read.push({ ...els[k], parent: at.get(holder) });
    queue.push(k);
  }
  return { els: read, at };
}

// (macOS gets whole points: the smallest frame around it.)
const outward = r => [Math.floor(r[0]), Math.floor(r[1]), Math.ceil(r[2]), Math.ceil(r[3])];

const opens = (n, chromium, kids) => chromium === 'DisclosureTriangle' || (chromium === 'tab' && kids.length > 1) || (chromium === 'textbox' && property(n, 'editable') === 'richtext');

function as(n, chromium, kids) {
  let role = ROLES[chromium] ?? 'AXGroup', subrole = '';
  if (chromium === 'textbox' && property(n, 'multiline')) role = 'AXTextArea';
  if (chromium === 'searchbox') subrole = 'AXSearchField';
  if (chromium === 'switch') subrole = 'AXSwitch';
  if (chromium === 'tab') subrole = 'AXTabButton';
  // (A page's select, not a field with a list under it.)
  if (chromium === 'combobox' && kids.some(k => k.role?.value === 'MenuListPopup')) role = 'AXPopUpButton';
  if (chromium === 'button' && property(n, 'pressed') !== undefined) { role = 'AXCheckBox'; subrole = 'AXToggleButton'; }
  if (chromium === 'button' && property(n, 'hasPopup')) role = 'AXPopUpButton';
  return { role, subrole, rect: null, parent: null, whole: true };
}
