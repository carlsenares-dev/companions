// What is pressed in the open settings stays there. Else a page around them plays its video at a space bar, or closes something of its own
// at every click.
//
//   keepInside({ root, dialog, signal })      root: the ShadowRoot that `dialog`, a <dialog>, stands in
//
// Every press and click stays. Of the keys it's those that write, press or go from one thing to the next (OURS), and any other that
// something in the dialog has taken (preventDefault), like the Escape that closes a small menu. All else goes on: shortcuts with Ctrl, Cmd
// or Alt, the function keys, an Escape that closes the dialog itself. A key's release goes where its press went.
//
// OURS are taken at the window, before they are on their way into the page, and the dialog hears a copy of each: so whoever on the page
// listens on the way down (`capture`) hears nothing either, but for who does at the window and was there first. What the browser itself does
// at a key isn't touched. All else can only be stopped on its way up, where it leaves the shadow root: who listens on the way down has
// heard it by then.
const PRESSES = ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'touchcancel', 'click', 'auxclick', 'dblclick', 'contextmenu'];
const KEYS = ['keydown', 'keypress', 'keyup'], OURS = /^(.|Enter|Tab|Backspace|Delete|Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down)|Dead|Process|Unidentified)$/u;

function isOurs(event) {
  if (!OURS.test(event.key)) return false;
  if (!event.ctrlKey && !event.metaKey && !event.altKey) return true;
  // (Many a keyboard writes an @ with Alt or AltGr.)
  const writes = event.getModifierState('AltGraph') || (event.altKey && !event.ctrlKey && !event.metaKey);
  return writes && [...event.key].length === 1 && event.composedPath()[0].matches?.('input, textarea');
}
const copyOf = ({ type, key, code, location, repeat, isComposing, ctrlKey, metaKey, altKey, shiftKey }) =>
  new KeyboardEvent(type, { key, code, location, repeat, isComposing, ctrlKey, metaKey, altKey, shiftKey, bubbles: true, cancelable: true });   // (not `composed`: it ends at the shadow root)

export function keepInside({ root, dialog, signal }) {
  const isInside = event => event.composedPath().includes(dialog);
  for (const type of PRESSES) root.addEventListener(type, event => { if (isInside(event)) event.stopPropagation(); }, { signal });

  const stayed = new Set();                  // the keys whose press stayed, or is still on its way through the dialog
  function atWindow(event) {
    const { type, code } = event, isPress = type === 'keydown', did = stayed.has(code), at = event.composedPath()[0], isIn = isInside(event);
    if (type !== 'keypress') stayed.delete(code);
    if (!dialog.open) { if (did && !isPress) event.stopPropagation(); return; }
    // (While nothing has the keyboard's focus, after a click beside everything for example, a key is for the dialog as well.)
    if (!isIn && at !== document.body && at !== document.documentElement) return;
    let stays = isPress ? isOurs(event) : did;
    if (isIn && !stays) { if (isPress) stayed.add(code); return; }
    const copy = copyOf(event);
    (isIn ? at : dialog).dispatchEvent(copy);
    if (copy.defaultPrevented) { event.preventDefault(); stays = true; }
    if (!stays) return;
    event.stopPropagation();
    if (isPress) stayed.add(code);
  }
  function leaves(event) {
    if (!event.composed || !isInside(event)) return;
    if (event.defaultPrevented) event.stopPropagation(); else if (event.type === 'keydown') stayed.delete(event.code);
  }
  for (const type of KEYS) {
    globalThis.addEventListener(type, atWindow, { capture: true, signal });
    root.addEventListener(type, leaves, { signal });
  }
}
