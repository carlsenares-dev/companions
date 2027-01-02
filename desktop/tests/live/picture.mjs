// Pictures of the screen for the live test. Taking one can fail or show less than the screen (a
// hosted macOS runner may ask for a permission nobody can give), and that never fails a check:
// take() says what happened, look() whether the test's window and a companion are in it, and rowsUnder()
// how close a companion stands to what it is on. Where something of the app is missing in one, painted.mjs says whether
// this machine shows anything of that kind at all.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { decodePng } from '../../../web/test/png.mjs';
import { shareOf } from './log.mjs';

// The color windows.swift and windows.cs fill their windows with.
export const WINDOW = [0x2E, 0x9E, 0x5B];
const CAPTURE = file => `Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);' -Name Dpi -Namespace Live
[void][Live.Dpi]::SetProcessDPIAware()
[void][Live.Dpi]::SetThreadDpiAwarenessContext([IntPtr](-4))
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$p = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($p)
$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$p.Save('${file.replaceAll("'", "''")}', [System.Drawing.Imaging.ImageFormat]::Png)`;

// Saves the main screen as a PNG, all its pixels, also where Windows' scale was changed since somebody logged in (-4: per
// monitor, version 2). Returns null, or why there is none.
export function take(file) {
  try {
    if (process.platform === 'darwin') execFileSync('screencapture', ['-x', '-m', '-t', 'png', file], { timeout: 20000, stdio: 'pipe' });
    else execFileSync('powershell.exe', ['-NoProfile', '-Command', CAPTURE(file)], { timeout: 40000, stdio: 'pipe' });
  } catch (e) {
    return `no picture: ${e.code === 'ETIMEDOUT' ? 'it took too long (a question on the screen?)' : String(e.stderr || e.message).trim().split('\n')[0]}`;
  }
  return fs.existsSync(file) && fs.statSync(file).size ? null : 'no picture: nothing was saved';
}

// What the picture shows: the test's window at `frame` and a companion's `body` (both in desktop
// units on a screen `width` wide), the companion by its drawing's `colors`. Answers { window, companion, text }: whether each is there,
// and how much of it; or { why } there is nothing to see.
export function look(file, { width, frame, body, colors }) {
  let picture;
  try { picture = decodePng(fs.readFileSync(file)); } catch (e) { return { why: `a picture that can't be read here (${e.message})` }; }
  const scale = picture.width / width, box = b => ({ l: b.l * scale, t: b.t * scale, r: b.r * scale, b: b.b * scale });
  // Inside the window, below its title bar.
  const window = shareOf(picture, box({ l: frame.x + 10, t: frame.y + 45, r: frame.x + frame.width - 10, b: frame.y + frame.height - 10 }), [WINDOW]);
  const companion = shareOf(picture, box(body), colors), isThere = { window: window >= 0.5, companion: companion >= 0.25 };
  const seen = (name, share, is) => `${name} ${is ? 'is there' : 'is MISSING'} (${Math.round(share * 100)} % of its place in its colors)`;
  return { ...isThere, text: `${picture.width} x ${picture.height} pixels: ${seen("the test's window", window, isThere.window)}, ${seen('the companion', companion, isThere.companion)}` };
}

// How many rows of pixels lie between a companion's feet and the edge it stands on: 0 when they touch it, fewer when they reach over it.
// `body` and `edge` (its topmost row) in the picture's pixels, `colors` the companion's. Answers { rows }, or { why } this picture can't tell.
export function rowsUnder(picture, { body, edge, colors }) {
  const LEAST = 4, ABOVE = 12, BELOW = 6, l = Math.round(body.l), r = Math.round(body.r), width = r - l;
  // (Its whites, greys and blacks are also those of title bars and of the taskbar.)
  const own = colors.filter(c => Math.max(...c) - Math.min(...c) > 60);
  const hits = (from, y) => Math.round(shareOf(picture, { l: from, t: y, r: from + width, b: y + 1 }, own, 24) * width);
  // (Beside it there has to be something else, or its colors are those of what is behind it.)
  const beside = [l - 2 * width, r + width].find(from => from >= 0 && from + width <= picture.width);
  if (beside === undefined) return { why: 'there is no room beside it' };
  for (let y = edge + BELOW; y >= edge - ABOVE; y--) {
    if (hits(l, y) < LEAST) continue;
    return hits(beside, y) >= LEAST ? { why: `beside it are the same colors, ${edge - y} px above the edge` } : { rows: edge - 1 - y };
  }
  return { why: `nothing in its colors is within ${ABOVE} px of the edge` };
}
