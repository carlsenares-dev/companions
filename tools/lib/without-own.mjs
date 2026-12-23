// Imported before the runtime, it runs as in the website's script: without what follows the skins and animations a person made. In place
// of that module it gets what the website's build puts there (WITHOUT_OWN in web/parts.mjs), read from its text.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const [, source] = /const WITHOUT_OWN = `([^`]+)`;/.exec(readFileSync(new URL('../../web/parts.mjs', import.meta.url), 'utf8'));
registerHooks({ load: (url, context, next) => (url.endsWith('/runtime/follow-own.js') ? { format: 'module', source, shortCircuit: true } : next(url, context)) });
