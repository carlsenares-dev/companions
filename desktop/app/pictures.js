// The settings window's row for the pictures on a Mac's desktop, in Where companions go, below the one for the
// Accessibility permission (access.js) and drawn like it: companions stand right on a picture there, not above it, once the app
// may open the files on the desktop to see how wide and high they are (src-tauri/src/macos/desktop_pictures.rs). Its texts are in the
// menu's strings (ui/strings.js, menu.pictures.*; its buttons' are access.js's), which the window passes in as text(key).
//
// Nobody asked yet: what it is for and which files macOS will ask about, and "Allow…", which has it ask. Then what macOS says: allowed,
// only that and a button to change it; refused, one that opens System Settings, since macOS asks only once. The app is asked about it once a second while the row
// shows, so it follows what is changed there.
import { drawRow } from './access.js';

// What the row shows (the keys of its texts) for what the app knows: 'unasked', 'asking', 'allowed' or 'refused'
// (Access in src-tauri/src/system/macos/desktop_folder.rs). `open`: its button opens System Settings.
export function view(access) {
  switch (access) {
    case 'allowed': return { on: true, text: null, button: 'change', quiet: true, open: true };
    case 'refused': return { on: false, text: 'refused', button: 'open', quiet: false, open: true };
    case 'asking': return { on: false, text: 'asking', button: null, quiet: false, open: false };
    default: return { on: false, text: 'ask', button: 'allow', quiet: false, open: false };
  }
}

const EVERY = 1000;   // ms between asks while it shows

// `access`: what the app knows now; `state()` asks again, `ask(open)` has macOS ask, or with `open` opens System Settings
// there (both a promise of what is known then). `showing()`: whether the row is in the window now.
export function mountPictures(root, { access, state, ask, text, sign, showing, report = console.error }) {
  const row = drawRow(root, text, sign);
  function show(now) {
    access = now;
    row.show(view(access));
  }
  // What was asked before the last press says nothing any more.
  let checking = false, presses = 0;
  const since = press => now => { if (press === presses) show(now); };
  row.button.addEventListener('click', () => {
    const { open } = view(access), heard = since(++presses);
    if (!open) show('asking');
    ask(open).then(heard).catch(report);
  });
  // One at a time.
  async function check() {
    if (checking) return;
    checking = true;
    const heard = since(presses);
    try { heard(await state()); } catch (e) { report(e); } finally { checking = false; }
  }
  setInterval(() => { if (showing()) check(); }, EVERY);
  addEventListener('focus', () => { if (showing()) check(); });

  show(access);
  return { retext: () => show(access) };   // its texts again, in the language now
}
