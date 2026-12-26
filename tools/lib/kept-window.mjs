// A host that keeps files, and a window on it, for tests of what becomes of a file somebody made: what is written and when.
//   const { host, texts, writes } = await pretendHost({ made: { id: text }, drafts: { id: text } });
//   const { made, drafts } = await windowOn(t, host);         // createMade's and createDrafts', both ready
import { pretendRuntime } from './pretend-runtime.mjs';        // (first: it brings what the engine needs of a page while it loads)
import { createMade } from '../../maker/companions.js';
import { createDrafts } from '../../maker/drafts.js';
import { createKept } from '../../preview/kept.js';
import { bindMade } from '../../runtime/made.js';

// made, drafts: { id: text }, what it has from the beginning. writes: what was saved over it or taken away since. isFull: no
// draft can be written.
export async function pretendHost({ made = {}, drafts = {} }, { isFull = false } = {}) {
  const disk = createKept({ setOnScreen() {} }), texts = { made: new Map(), drafts: new Map() }, writes = [], stores = { made: disk, drafts: disk.drafts };
  for (const [kind, all] of Object.entries({ made, drafts })) for (const [id, text] of Object.entries(all)) { await stores[kind].save(id, text, 0); texts[kind].set(id, text); }
  const side = kind => ({ ...stores[kind],
    async save(id, text, on) {
      if (isFull && kind === 'drafts') throw Object.assign(new Error('There is no room'), { code: 'write-failed' });
      if (texts[kind].has(id)) writes.push(`${kind} ${id} saved`);
      const got = await stores[kind].save(id, text, on);
      texts[kind].set(id, text);
      return got;
    },
    async remove(id, ...more) { writes.push(`${kind} ${id} removed`); const got = await stores[kind].remove(id, ...more); texts[kind].delete(id); return got; } });
  return { host: { ...side('made'), drafts: side('drafts') }, texts, writes };
}
// (A test that fails ends it too: its timers would keep the whole run from ending.)
export async function windowOn(t, host) {
  const runtime = pretendRuntime(), shown = { ...host, setOnScreen: async (id, on) => runtime.setOnScreen(id, on) }, made = createMade({ runtime, host: shown }), drafts = createDrafts({ host: shown, made });
  await made.ready;
  await drafts.ready;
  t.after(() => { drafts.stop(); bindMade(runtime, shown).stop(); });
  return { made, drafts };
}
