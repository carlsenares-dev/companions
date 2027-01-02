// Checks the live preview (maker/stage-link.js) in the engines people see it in, WebKit and Chrome (tools/lib/in-engines.mjs
// has how). The parts are in tools/webkit/stage.js:
//   walk     the tour of three companions in three sizes: they get about and stay in the picture
//   change   a design that changes all the time, hats, backgrounds, moves that are asked for, other sizes
//   loop     a hop, a walk and a bug that somebody made, each over and over, also while its design changes
//   scenes   five animations with objects, in four frame sizes, and the time to show a full scene
//   fail     designs that throw or are refused: named, and the one before comes back
//   stuck    a frame that stops answering is loaded again
//   rights   the app's functions, other addresses, messages from strangers
//   rest     covered, out of sight, and with less motion set in the system
//   close    opened and closed twenty times
//   node tools/check-stage.mjs [part ...] [--engine WebKit|Chrome]
// Two files of the frame are changed on the way to the browser: the check of the designs lets those through
// that throw (webkit/stage-check.js), and the app's functions are put in first (webkit/stage-app.js).
// The rest is as it ships.
import { checkInEngines } from './lib/in-engines.mjs';

await checkInEngines({
  name: 'check-stage', page: '/tools/webkit/stage.html', script: '/tools/webkit/stage.js',
  parts: ['walk', 'change', 'loop', 'scenes', 'fail', 'stuck', 'rights', 'rest', 'close'],
  async file(path, read) {
    if (path === '/maker/stage-check.js') return read('tools/webkit/stage-check.js');
    if (path === '/maker/stage-check.shipped.js') return read('maker/stage-check.js');
    if (path !== '/maker/stage.html') return undefined;
    const lock = '<script src="stage-lock.js">', page = await read(path);
    if (page.split(lock).length !== 2) throw new Error(`stage.html has no ${lock}`);
    return page.replace(lock, `<script src="/tools/webkit/stage-app.js"></script>${lock}`);
  },
});
