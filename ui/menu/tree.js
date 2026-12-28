// Draws the menu. A page is a tree of plain objects, made anew for every drawing, and only what differs is changed in the
// document. So the keyboard's focus, the caret, the scrolling and a switch's little movement stay, and a slider can be pulled
// while something else changes.
//
//   h('button', { class: 'btn', key: 'more', onclick: () => … }, 'More')     an element: its tag, what it has, what is in it
//   kept('editor', element)                              an element that somebody else made and draws. It's only put in its place
//   part({ key: 'colors', me, facts: [open], build })    an element that build() makes (with ui/dom.js), made anew only when what
//                                                        it was made from is another: the companion's design, or one of the facts.
//                                                        Not while somebody types in it, unless its field goes on in the next one (goesOn)
//
// key: which one of its neighbors it is. Whatever can come, go or change its place among them needs one: without it an element is
// taken for the next of its kind, and what is pressed or typed in there would go on as something else.
//
// What an element can have, besides attributes:
//   on…       hears that event (onclick, onfocusin, onpointerenter …), as an element's own listener does
//   style     { '--at': .5, width: '20px' }, set from code, which a page with strict rules for its styles allows
//   value, checked        what is in a field now. While somebody has a hand on it, it's theirs (setTo)
//   svg       its content as markup, only ever the menu's own (an icon: ../svg.js)
//   mark, paint(canvas)   a picture: painted anew when `mark`, a text that says what it shows, is another
//   forget(canvas)        when the picture or what holds it goes
//
// Whatever can't be made or drawn takes nobody else with it (attempt): only that isn't there, and the next drawing tries again.
import { svgFrom } from '../svg.js';

// Gives what make() does. When it fails, the console says why, and it's what instead() gives.
export function attempt(make, instead = () => null) {
  try { return make(); } catch (error) { console.error(error); return instead(); }
}

const isTree = child => typeof child === 'object';
export const h = (tag, props, ...children) => ({ tag, props: props ?? {}, children: listOf(children) });
export const kept = (key, node) => ({ kept: node, props: { key } });
export const part = ({ key, me = null, facts = [], goesOn = false, build }) => ({ build, goesOn, props: { key }, facts: [me?.design ?? null, ...facts] });
function listOf(children) {
  const list = children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false && child !== '');
  return list.map(child => (isTree(child) ? child : String(child)));
}

const drawn = new WeakMap();                 // node -> { tree, nodes, kinds, hears, facts, put }: what it was drawn from, what is in it, and what was put into its field last

function hear(event) { return drawn.get(this)?.hears?.[event.type]?.call(this, event); }
function listen(node, type, does) {
  const mine = drawn.get(node), hears = mine.hears ??= {};
  if (!(type in hears)) node.addEventListener(type, hear);
  hears[type] = does;
}
function dressStyle(node, now, was) {
  for (const name of Object.keys(was)) if (!(name in now)) node.style.removeProperty(name);
  for (const [name, value] of Object.entries(now)) if (value !== was[name]) node.style.setProperty(name, value);
}
const NONE = {}, OWN = new Set(['key', 'mark', 'paint', 'forget', 'value', 'checked']);
function dress(node, tree, was, now) {
  const { props } = tree;
  for (const name of new Set([...Object.keys(was), ...Object.keys(props)])) {
    const value = props[name];
    if (OWN.has(name) || value === was[name]) continue;
    if (name.startsWith('on')) listen(node, name.slice(2), value ?? null);
    else if (name === 'style') dressStyle(node, value || NONE, was.style || NONE);
    else if (name === 'svg') { node.replaceChildren(...value ? [svgFrom(value)] : []); Object.assign(drawn.get(node), { nodes: [], kinds: [] }); }
    else if (value === null || value === undefined || value === false) node.removeAttribute(name);
    else if (now.idPrefix && (name === 'id' || name === 'aria-describedby')) node.setAttribute(name, value.replace(/\S+/g, id => now.idPrefix + id));
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  if (!('svg' in props)) fill(node, tree.children, now);
  for (const name of ['value', 'checked']) if (name in props) setTo(node, name, props[name], now);
  if (props.paint && props.mark !== was.mark) props.paint(node);
}
// What is in a field is a person's as well. While they hold a slider it stays under their finger, and what they write stays until the page
// itself wants something else there: something else than was put there last, since while a hand was on it nothing was.
function setTo(node, name, value, now) {
  const put = drawn.get(node).put ??= {};
  if (node[name] !== value) {
    if (put[name] === value && now.isTypedIn(node)) return;
    if (now.isHeld(node)) { now.waiting = true; return; }
    node[name] = value;
  }
  put[name] = value;
}

function make(tree, now) {
  if (!isTree(tree)) return document.createTextNode(tree);
  if (tree.kept) return tree.kept;
  if (tree.build) return build(tree, now);
  const node = document.createElement(tree.tag);
  drawn.set(node, { tree, nodes: [], kinds: [] });
  dress(node, tree, NONE, now);
  return node;
}
// (The menu's own facts hold for every part, so nobody has to think of them. One with nothing to show is an empty text.)
const factsOf = (tree, now) => [...tree.facts, ...now.facts];
function build(tree, now) {
  const node = tree.build() ?? document.createTextNode('');
  drawn.set(node, { tree, facts: factsOf(tree, now) });
  return node;
}
// What it says now, in the node that is there already. Only a part whose facts are others is a new one, once nobody has a hand on it.
function goOn(node, tree, now) {
  if (!isTree(tree)) { if (node.textContent !== tree) node.textContent = tree; return node; }
  const mine = drawn.get(node), was = mine.tree;
  if (!tree.build) { mine.tree = tree; dress(node, tree, was.props, now); return node; }
  if (factsOf(tree, now).every((fact, i) => Object.is(fact, mine.facts[i]))) return node;
  if (now.isHeld(node) || (now.isTypedIn(node) && !tree.goesOn)) { now.waiting = true; return node; }
  return build(tree, now);
}

// Which node of the last time goes on as this tree: the one with its key, else the next of its kind.
const kindOf = tree => (!isTree(tree) ? 'text' : tree.kept ? null : `${tree.build ? 'part' : tree.tag} ${tree.props.key ?? ''}`);
function fill(parent, trees, now) {
  const mine = drawn.get(parent), old = mine.nodes, spare = new Map();
  old.forEach((node, i) => { const kind = mine.kinds[i]; if (kind === null) return; if (spare.has(kind)) spare.get(kind).push(node); else spare.set(kind, [node]); });
  mine.kinds = trees.map(kindOf);
  // (One that fails leaves an empty text, which is of no kind: nothing goes on as it.)
  mine.nodes = trees.map((tree, i) => { const node = spare.get(mine.kinds[i])?.shift(); return attempt(() => (node ? goOn(node, tree, now) : make(tree, now)), () => { mine.kinds[i] = null; return document.createTextNode(''); }); });
  const stays = new Set(mine.nodes);
  // (One that somebody else made can stand in another place by now.)
  for (const node of old) if (!stays.has(node) && node.parentNode === parent) remove(node);
  place(parent, mine.nodes, now);
}
export function remove(node) {
  node.remove();
  if (node.nodeType !== 1) return;
  for (const canvas of node.tagName === 'CANVAS' ? [node] : node.querySelectorAll('canvas')) drawn.get(canvas)?.tree?.props.forget?.(canvas);
}
// Puts them in their order. The one that has the keyboard's focus or the pointer isn't moved, the others go round it: an element that is
// taken out and put in again has lost both.
function place(parent, nodes, now) {
  let next = parent.firstChild;
  if (nodes.every(node => { const isNext = node === next; next = next?.nextSibling; return isNext; })) return;
  const still = nodes.findIndex(node => node.nodeType === 1 && node.parentNode === parent && now.isInUse(node));
  let at = parent.firstChild;
  nodes.forEach((node, i) => {
    if (i === still) at = node.nextSibling;
    else if (node === at) at = at.nextSibling;
    else parent.insertBefore(node, at);
  });
}

const NOBODY = { facts: [], isHeld: () => false, isTypedIn: () => false, isInUse: () => false };
// Draws these trees as what is in `root`, which is nobody else's. Gives whether a part waits until somebody lets go of it: it has to be
// drawn again then.
//   idPrefix            what comes before each id and each reference to it, for two menus in one document
//   facts               what every part is made from, besides its own (the language, whether pictures were lost)
//   isHeld(node)        a finger or the mouse is down in there
//   isTypedIn(node)     somebody is writing or picking in one of its fields
//   isInUse(node)       it has the pointer or the keyboard's focus in it
export function draw(root, trees, hands = NOBODY) {
  if (!drawn.has(root)) drawn.set(root, { nodes: [], kinds: [] });
  const now = { ...NOBODY, ...hands, waiting: false };
  fill(root, listOf([trees]), now);
  return now.waiting;
}
