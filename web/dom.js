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

export function reading(doc) {
  const own = doc.createElement('div'), win = doc.defaultView, dom = {};
  for (const [node, names] of [[own, NODE], [doc, PAGE]]) for (const name of names) {
    // (Up the prototypes of a node, not window.Node's: a page may have a function Node of its own.)
    let proto = node, found;
    while (!found) { proto = Object.getPrototypeOf(proto); found = Object.getOwnPropertyDescriptor(proto, name); }
    const { get, value } = found;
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
