import { waitForFile } from '../runtime/later.js';

// Other directions last at most as long as this page, a place for a companion as long as
// nothing newer is asked of it (orders.js). A snowfall or a placed build has its own
// lifetime, from before either file until removal.
export async function request(page, load, action, ...args) {
  const snow = action === 'snow';
  const can = () => page?.motion === 'moving' && page.runtime.inspect.cast.length;
  if (snow && !can()) return false;
  const { builds } = page, old = builds.current;
  if (snow && old?.kind === action) return old.again?.() ?? old.answer;
  if (!snow && action !== 'build') return begin(action === 'putAt' ? args[2] : page.signal);

  const job = builds.begin(action, args[0]?.tell);
  if (!job) return false;
  const off = snow && page.on('change', () => { if (!can() && !job.drawn) job.stop(); });
  args.unshift(job);
  try { return await (job.answer = begin(job.signal)); }
  finally {
    if (off) off();
    if (!job.drawn) job.end();
  }

  async function begin(signal) {
    const part = await waitForFile(load(), signal);
    if (part && !signal.aborted) return part[action](page, ...args);
    return action === 'party' ? [] : false;
  }
}
