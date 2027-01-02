// For a test that loads files of app/ which reach up into engine/, runtime/ or ui/: in the app those lie right beside app/ (scripts/stage.mjs), here
// they are one folder further up. (Not desktop/engine/, which has only what the other tests need.) Import it first.
import { registerHooks } from 'node:module';

const desktop = new URL('..', import.meta.url).href, SHARED = ['engine/', 'runtime/', 'ui/', 'maker/'];
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL?.startsWith(`${desktop}app/`)) {
      const { href } = new URL(specifier, context.parentURL), path = href.slice(desktop.length);
      if (href.startsWith(desktop) && SHARED.some(folder => path.startsWith(folder))) return next(new URL(`../${path}`, desktop).href, context);
    }
    return next(specifier, context);
  },
});
