// For tests of files that somebody else made, and of "Save as a file": both are only there with the switch in engine/from-others.js,
// which is off. Importing this turns it on for the whole test file.
//   import './lib/files-from-others.mjs';
//   const server = await servePages({ instead: onPages });       // the same for the pages of a browser: desktop/tests/fake-app.mjs
//   const server = await serve({ csp, rewrite: onPage });        // and web/test/harness.mjs
import { readFileSync } from 'node:fs';
import { openOthers } from '../../engine/from-others.js';

const SWITCH = 'engine/from-others.js', text = readFileSync(new URL(`../../${SWITCH}`, import.meta.url), 'utf8'), on = text.replace('let opens = false;', 'let opens = true;');
if (on === text) throw new Error(`${SWITCH} has no switch that is off`);
export const onPages = { [SWITCH]: on };
export const onPage = path => (path === `/${SWITCH}` ? on : null);

openOthers(true);
