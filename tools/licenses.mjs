// The text of LICENSES.txt, the file every build carries: the code's license (LICENSE), whose the
// characters are and their credits (NOTICE.md, as it is) and the license texts some characters come
// with (companions/<id>/LICENSE.txt). The website's build (web/build.mjs) puts it next to
// companions.min.js, the desktop app's (desktop/scripts/stage.mjs) into the app.
//
// NOTICE.md links the license text of every character that needs one, so a link to a file that isn't
// there stops the build.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LICENSES = 'LICENSES.txt';

const ABOUT = `The licenses and credits of Companions: the code's license, then the characters and their owners, then
the license texts that come along with some of the characters and parts. Each has its name above it.`;

// `more`: a build's own parts, [{ title, text }], after the rest.
export function licenses({ root = ROOT, more = [] } = {}) {
  const read = file => ({ title: file, text: fs.readFileSync(path.join(root, file), 'utf8') });
  const notice = read('NOTICE.md');
  const texts = fs.readdirSync(path.join(root, 'companions')).sort()
    .map(id => `companions/${id}/LICENSE.txt`).filter(file => fs.existsSync(path.join(root, file)));
  const missing = [...notice.text.matchAll(/\]\((companions\/[^)\s]+\/LICENSE\.txt)\)/g)].map(m => m[1]).filter(file => !texts.includes(file));
  if (missing.length) throw new Error(`NOTICE.md links a license text that isn't there: ${missing.join(', ')}`);

  const rule = '='.repeat(100);
  const parts = [read('LICENSE'), notice, ...texts.map(read), ...more];
  return [ABOUT, ...parts.map(({ title, text }) => `${rule}\n${title}\n${rule}\n\n${text.replace(/\r\n/g, '\n').trim()}`)].join('\n\n\n') + '\n';
}
