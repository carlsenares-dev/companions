// The settings window's row for the Accessibility permission on a Mac, in Where companions go:
// every place there (desktop icons, the Dock's icons, boxes and the ends of lines inside apps)
// is found through it (src-tauri/src/macos/accessibility.rs). It builds its own markup in the
// element it is given, so it can move as a whole; its look is in settings.css, its texts in the
// menu's strings (ui/strings.js, menu.access.*), which the window passes in as text(key).
//
// Not given: what it is, in one plain sentence, and "Allow…", which asks macOS (its own dialog
// the first time, else System Settings at the list). After that, until it is given: where to
// switch it on, and a button that opens System Settings there. Given: "On", and a link to change
// it there. It follows the permission live: the app is asked about once a second while the
// window is open, and at once when the window comes back to the front (from System Settings);
// `changed(given)` hears each change (and the state at the start), so the section can follow.

export const PART = 'accessibility';   // the part a companion's offer opens the window at

// What the row shows (the keys of its texts), given or not and whether "Allow…" was pressed while
// this window is open; `open`: its button opens System Settings right away (else it asks macOS first).
export function view(given, asked) {
  if (given) return { on: true, text: 'given', button: 'change', quiet: true, open: true };
  if (asked) return { on: false, text: 'asked', button: 'open', quiet: false, open: true };
  return { on: false, text: 'ask', button: 'allow', quiet: false, open: false };
}

const EVERY = 1000;      // ms between asks while the window is open
const POINT_OUT = 2400;  // ms the row is pointed out for

// `given`: whether the permission is given now; `state()` asks the app again (a promise of a
// boolean), `ask(open)` asks for the permission, or with `open` opens System Settings there.
// `text(key)`: a text of the row in the current language (title, on, ask, asked, given, allow,
// open, change).
export function mountAccess(root, { given, state, ask, text, changed = () => {}, report = console.error }) {
  root.innerHTML = `
    <div class="access-row">
      <div class="access-text">
        <div class="access-title"><span data-ui="title"></span><span data-ui="on" class="access-on" hidden></span></div>
        <p class="hint" data-ui="text"></p>
      </div>
      <button type="button" class="small" data-ui="button"></button>
    </div>`;
  const part = name => root.querySelector(`[data-ui="${name}"]`);
  const row = root.querySelector('.access-row'), button = part('button');
  let asked = false, told = null;

  function show(now) {
    given = Boolean(now);
    if (told !== given) {
      told = given;
      try { changed(given); } catch (e) { report(e); }
    }
    const v = view(given, asked);
    part('title').textContent = text('title');
    part('on').textContent = text('on');
    part('on').hidden = !v.on;
    part('text').textContent = text(v.text);
    button.textContent = text(v.button);
    button.classList.toggle('quiet', v.quiet);
  }

  button.addEventListener('click', () => {
    const { open } = view(given, asked);
    if (!given) asked = true;
    show(given);
    ask(open).catch(report);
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
