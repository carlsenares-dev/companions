// Pictures of the screen for the live test. Taking one can fail or show less than the screen (a
// hosted macOS runner may ask for a permission nobody can give), and that never fails a check:
// take() says what happened, and look() whether the test's window and a companion are in it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { decodePng } from '../../../web/test/png.mjs';
import { shareOf } from './log.mjs';

// The color windows.swift and windows.cs fill their windows with.
const WINDOW = [0x2E, 0x9E, 0x5B];
const CAPTURE = file => `Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();' -Name Dpi -Namespace Live
[void][Live.Dpi]::SetProcessDPIAware()
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$p = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($p)
$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$p.Save('${file.replaceAll("'", "''")}', [System.Drawing.Imaging.ImageFormat]::Png)`;

// Saves the main screen as a PNG. Returns null, or why there is none.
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
// units on a screen `width` wide), the companion by its drawing's `colors`.
export function look(file, { width, frame, body, colors }) {
  let picture;
  try { picture = decodePng(fs.readFileSync(file)); } catch (e) { return `a picture that can't be read here (${e.message})`; }
  const scale = picture.width / width, box = b => ({ l: b.l * scale, t: b.t * scale, r: b.r * scale, b: b.b * scale });
  // Inside the window, below its title bar.
  const window = shareOf(picture, box({ l: frame.x + 10, t: frame.y + 45, r: frame.x + frame.width - 10, b: frame.y + frame.height - 10 }), [WINDOW]);
  const companion = shareOf(picture, box(body), colors);
  const seen = (name, share, least) => `${name} ${share >= least ? 'is there' : 'is MISSING'} (${Math.round(share * 100)} % of its place in its colors)`;
  return `${picture.width} x ${picture.height} pixels: ${seen("the test's window", window, 0.5)}, ${seen('the companion', companion, 0.25)}`;
}
