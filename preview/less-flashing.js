// "Less flashing" (engine/less-flashing.js) in the preview, and what came in through a file (engine/opened.js): kept in this browser, and
// in every tab as it is in one of them.
// The desktop app does the same in its store (desktop/app/store.js).
import { setLessFlashing } from '../engine/less-flashing.js';
import { OPENED, setOpened } from '../engine/opened.js';

export const LESS_FLASHING = 'lessFlashing';

// The same storage (runtime/storage.js), which also tells the engine: now, so before anybody comes, and at every change of it.
// page: where the storage events of other tabs come in (window).
export function tellsFlashing(store, page) {
  const says = { [LESS_FLASHING]: value => setLessFlashing(value === 'true'), [OPENED]: setOpened };
  const tell = key => says[key](store.get(key));
  Object.keys(says).forEach(tell);
  page.addEventListener('storage', ({ key }) => Object.keys(says).filter(one => key === one || key === null).forEach(tell));   // (null: all of it was cleared)
  return { ...store, set(key, value) { store.set(key, value); if (Object.hasOwn(says, key)) tell(key); } };
}
