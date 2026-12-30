// Checks the menu's big picture (ui/menu/picture.js with maker/scene-link.js) in the engines people see it in, WebKit and Chrome
// (tools/lib/in-engines.mjs has how). The parts are in tools/webkit/scene.js:
//   scenes   each scene in the two sizes the menu has: they stand where they should, all of them in the picture
//   tries    a skin, a hat, clothes and a parachute that are tried on
//   row      the name under the pointer, a click on one, what the pointer still does to the page around, and what they do together
//   moves    one of each kind: a walk, a trip, a nap, something in its free time, an attack, one with a friend, and one that can't be shown
//   still    without a frame, with one that never comes, that comes late and that is lost: the still picture, and the menu goes on
//   rights   the app's functions, other addresses, messages from strangers
//   rest     covered, out of sight, and with less motion set in the system
//   cost     how long fifteen take to come, and how much of its time the page has left with them
//   close    opened and closed ten times
//   every    (only when it's named) every move of every companion, quickly: those that come to nothing, but for the ones that
//            scene-keys.js names, and those that are played as another one (webkit/move-seen.js) are what fails: a trip that is
//            only a hop, a thing of its own that is only a look around, an attack with another weapon. The made-up player skins
//            (tools/skin/test-skins.mjs) are in it as skin-<name>. --who bit,skin-keeper: only theirs. All of them take longer
//            than one run may
//   node tools/check-scene.mjs [part ...] [--engine WebKit|Chrome] [--who id,id]
// Three files of the frame are changed on the way to the browser: the check of the designs lets those through that throw, and
// shows the page what is in the frame (webkit/scene-check.js), the app's functions are put in first (webkit/stage-app.js), and
// for `every` its clock runs as fast as it can, and the page gets at the scene. The rest is as it ships.
import { checkInEngines } from './lib/in-engines.mjs';

const replaced = (text, old, next, file) => { if (text.split(old).length !== 2) throw new Error(`${file} has no ${old}`); return text.replace(old, next); };
await checkInEngines({
  name: 'check-scene', page: '/tools/webkit/scene.html', script: '/tools/webkit/scene.js', limit: 580000,
  parts: ['scenes', 'tries', 'row', 'moves', 'still', 'rights', 'rest', 'cost', 'close'], more: ['every'], asks: ['who'],
  async file(path, read) {
    if (path === '/maker/scene-check.js') return read('tools/webkit/scene-check.js');
    if (path === '/maker/scene-check.shipped.js') return read('maker/scene-check.js');
    if (path === '/maker/scene.html') return replaced(await read(path), '<script src="stage-lock.js">', '<script src="/tools/webkit/stage-app.js"></script><script src="stage-lock.js">', path);
    if (path === '/maker/scene.js') return replaced(await read(path), 'const show = createSceneShow({ ', 'const show = window.show = createSceneShow({ clock: window.quick, bring: window.bring, ', path);
    return undefined;
  },
});
