// How the website script reads the nodes of a page: with the DOM's own getters and methods, taken from their prototypes
// once. In a form a field's name hides the form's own property of that name: with <input name="children">, as every
// booking of a room has one, form.children is that field, and with one named "parentElement" the way up the page leads in a
// circle. The document does the same with the names of its forms, images and frames (<iframe name="body">). What the page
// hangs on an element itself doesn't count either.
//
//   const dom = reading(document);         // once
//   dom.localName(el)                      // for el.localName
//   dom.getAttribute(el, 'role')           // for el.getAttribute('role')
//
// NODE and PAGE are all that is read of a page's nodes and of its document this way. A node's children are walked with
// firstChild and nextSibling, the way up with parentNode, parentElement or up() and, out of a shadow tree, host(): the DOM's own
// have no circles, so such a walk ends.
const NODE = ['nodeType', 'nodeName', 'nodeValue', 'textContent', 'parentNode', 'parentElement', 'children', 'firstChild', 'nextSibling', 'isConnected', 'contains', 'getRootNode',
  'localName', 'namespaceURI', 'prefix', 'attributes', 'getAttribute', 'hasAttribute', 'matches', 'closest', 'shadowRoot', 'assignedSlot', 'isContentEditable',
  'getBoundingClientRect', 'getClientRects', 'clientLeft', 'clientTop', 'clientWidth', 'clientHeight', 'scrollHeight'];
const PAGE = ['body', 'documentElement'];

// What the DOM itself has under a name, as the prototypes of a node tell it.
// (Up those, not window.Node's: a page may have a function Node of its own.)
function ownOf(node, name) {
  let proto = node, found;
  while (!found) { proto = Object.getPrototypeOf(proto); found = Object.getOwnPropertyDescriptor(proto, name); }
  return found;
}

// The script that runs right now (null in a module), and all of the page's. Never read them off the document: a visitor's
// <img name="currentScript"> would stand in for the script, and the files next to it would come from that picture's server.
export const runningScript = doc => ownOf(doc, 'currentScript').get.call(doc);
export const scriptsOf = doc => [...ownOf(doc, 'scripts').get.call(doc)];
export const documentElementOf = doc => ownOf(doc, 'documentElement').get.call(doc);
// Whether it is an element at all, also for a window, nothing, or a form with a field named "nodeType". (Not by the page's `Element`: that can be one of its own.)
export function isElement(it) {
  try { return ownOf(it, 'nodeType').get.call(it) === 1; } catch { return false; }
}

export function reading(doc) {
  const own = doc.createElement('div'), win = doc.defaultView, dom = {};
  for (const [node, names] of [[own, NODE], [doc, PAGE]]) for (const name of names) {
    const { get, value } = ownOf(node, name);
    dom[name] = get ? n => get.call(n) : (n, a) => value.call(n, a);
  }
  return Object.assign(dom, {
    style: (el, pseudo) => win.getComputedStyle(el, pseudo),
    // The element a shadow root belongs to; null for any other node. (Neither a shadow root nor a fragment has fields.)
    host: n => (dom.nodeType(n) === 11 && n.host) || null,
    // The way up as the page shows it: out of a slot into the shadow tree around it, and out of that to its element.
    up: n => dom.assignedSlot(n) || dom.parentElement(n) || dom.host(dom.getRootNode(n)),
    // Whether the visitor can write in it. (Only HTML elements can tell: the getter throws for an SVG one.)
    editable: el => dom.namespaceURI(el) === own.namespaceURI && dom.isContentEditable(el),
  });
}
