// The settings window's row for the Accessibility permission on a Mac, in Where companions go:
// every place there (desktop icons, the Dock's icons, boxes and the ends of lines inside apps)
// is found through it (src-tauri/src/macos/accessibility.rs). It builds its own markup in the
// element it is given, so it can move as a whole; its look is in settings.css, its texts in the
// menu's strings (ui/strings.js, menu.access.*), which the window passes in as text(key).
//
// Beside its title stands how it is: "Not allowed", or "Allowed" with the menu's check mark.
// Not given: what it is for and what is looked at, in one plain sentence, and "Allow…", which asks macOS (its own dialog
// the first time, else System Settings at the list). After that, until it is given: where to
// switch it on, and a button that opens System Settings there. Where the list may have an entry that
// is switched on and doesn't count (the permission was given before, macOS showed no dialog, or the
// button is pressed again and it still isn't there), it also says what to do about that. Given: only that it is, and a button
// to change it there. It follows the permission live: the app is asked about once a second while the window is open, and at once when
// the window comes back to the front (from System Settings); `changed(given)` hears each change (and
// the state at the start), so the section can follow.

export const PART = 'accessibility';   // the part a companion's offer opens the window at

// What the row shows (the keys of its texts, null for none): given or not, whether its button was pressed since it was
// last given while this window is open, and whether the list may have an entry that doesn't count
// (`listed`). `open`: its button opens System Settings right away (else it asks macOS first, which
// puts Companions on the list where it isn't).
export function view(given, asked, listed) {
  if (given) return { on: true, text: null, button: 'change', quiet: true, open: true };
  if (listed) return { on: false, text: 'again', button: 'open', quiet: false, open: asked };
  if (asked) return { on: false, text: 'asked', button: 'open', quiet: false, open: true };
  return { on: false, text: 'ask', button: 'allow', quiet: false, open: false };
}

const EVERY = 1000;      // ms between asks while the window is open
const POINT_OUT = 2400;  // ms the row is pointed out for

// A permission's row in the element it is given: its title and whether it is given, a sentence, and one button.
// `text(key)`: its texts in the current language, `sign`: the inside of the menu's check mark. (The row for the pictures on the
// desktop, pictures.js, is one too.)
export function drawRow(root, text, sign) {
  root.innerHTML = `
    <div class="access-row">
      <div class="access-text">
        <div class="access-title"><span data-ui="title"></span><span data-ui="state" class="access-state"><svg viewBox="0 0 16 16" aria-hidden="true">${sign}</svg><span data-ui="is"></span></span></div>
        <p class="hint" data-ui="text"></p>
      </div>
      <button type="button" class="small" data-ui="button"></button>
    </div>`;
  const part = name => root.querySelector(`[data-ui="${name}"]`);
  const button = part('button');
  return {
    row: root.querySelector('.access-row'), button,
    // `v`: see view. Without a button there is nothing to do now.
    show(v) {
      part('title').textContent = text('title');
      part('is').textContent = text(v.on ? 'on' : 'off');
      part('state').classList.toggle('on', v.on);
      part('text').textContent = v.text ? text(v.text) : '';
      part('text').hidden = !v.text;
      button.hidden = !v.button;
      if (v.button) button.textContent = text(v.button);
      button.classList.toggle('quiet', v.quiet);
    },
  };
}

// `given`: whether the permission is given now, `before`: whether it ever was; `state()` asks the app
// again (a promise of a boolean), `ask(open)` asks for the permission, or with `open` opens System
// Settings there (a promise: whether macOS showed its dialog, null when it wasn't asked).
// `text(key)`: a text of the row in the current language (title, on, off, ask, asked, again, allow,
// open, change), `sign`: see drawRow.
export function mountAccess(root, { given, before = false, state, ask, text, sign, changed = () => {}, report = console.error }) {
  const { row, button, show: draw } = drawRow(root, text, sign);
  let asked = false, listed = before, told = null;

  function show(now) {
    given = Boolean(now);
    if (given) { asked = false; listed = true; }               // (what the row says should it be lost)
    if (told !== given) {
      told = given;
      try { changed(given); } catch (e) { report(e); }
    }
    draw(view(given, asked, listed));
  }

  button.addEventListener('click', () => {
    const { open } = view(given, asked, listed);
    if (!given) { listed ||= asked; asked = true; }   // pressed again: switching it on didn't do it, or it wasn't found
    show(given);
    ask(open).then(dialog => { if (dialog === false) { listed = true; show(given); } }).catch(report);
  });

  // Live: about once a second, and at once when the window is back in front. One ask at a time.
  let checking = false;
  async function check() {
    if (checking) return;
    checking = true;
    try { show(await state()); } catch (e) { report(e); } finally { checking = false; }
  }
  setInterval(check, EVERY);
  addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });

  show(given);
  root.hidden = false;

  return {
    // Its texts again, in the language now.
    retext: () => show(given),
    // Scrolls to the row and points it out for a moment (a click on a companion's offer).
    reveal() {
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.classList.remove('flash');
      void row.offsetWidth;   // restart the animation
      row.classList.add('flash');
      setTimeout(() => row.classList.remove('flash'), POINT_OUT);
    },
  };
}
