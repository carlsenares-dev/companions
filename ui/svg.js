// The small drawings of the menu and the editor (their icons, the line around squares), made element by element from their markup:
// a page can forbid innerHTML (Trusted Types: Content-Security-Policy: require-trusted-types-for 'script').
//   svgFrom('<svg viewBox="0 0 16 16"><path d="M4 4l8 8"/></svg>')     the element
// Only ever our own markup: elements in one another, attributes in double quotes, no texts. Anything else is a mistake, and it says so.
const TAG = /\s*<(\/?)([a-z]+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>/gyi, ATTRIBUTE = /([\w-]+)="([^"]*)"/g;

export function svgFrom(markup) {
  const around = [];                       // the elements that are open
  let all = null, read = 0;
  for (const [text, isEnd, tag, attributes, isWhole] of markup.matchAll(TAG)) {
    read += text.length;
    if (isEnd) { around.pop(); continue; }
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [, name, value] of attributes.matchAll(ATTRIBUTE)) node.setAttribute(name, value);
    if (around.length) around.at(-1).append(node); else all = node;
    if (!isWhole) around.push(node);
  }
  if (!all || around.length || read !== markup.length) throw new Error(`This can't be drawn: ${markup}`);
  return all;
}
