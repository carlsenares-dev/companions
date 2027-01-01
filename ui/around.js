// What stands around the pages of the menu, whichever menu draws them: a person's own companions, the editors, what is made of an
// app's icon and the skins of their own, each with what it needs to know of the rest; and who is on screen, with those an error took off it.
//
//   const around = createAround({ runtime, container, main, undo, focus, redraw, hold, putOnScreen, made, drawing, apps, appIcons, frame })
//   around.mine, .maker, .icons, .ownSkins, .ownHats, .ownBlocks, .ownColors     what made.js, drawing.js, app-icons.js, skins-menu.js, hats-menu.js, blocks-menu.js and colors-menu.js give; null where the host has none
//   around.ownMoves     the same of menu/own-moves.js, for a menu with a page for animations (showMoves)
//
// container: the menu's element. main: what scrolls beside the list. undo: undo.js. focus: focus.js. redraw(): draws soon.
// hold(on): something is being dragged, drawing waits.
// scene, asWorn(id, design): the menu's living picture (createPicture's `scene`) and what is to be seen in it of one companion as it is set,
// for the editor of an animation (may be left out).
// did(change): as in made.js.
// The rest is the host's (menu/menu.js says what each is).
// frame: what the menu around them does
//   show(id, looks)     opens a companion's page. looks: which kind of its looks is open there (menu/pages/looks.js): 'skin', or 'made', the card with
//                       what only one that somebody made has
//   sees(page)          whether somebody sees that page now: a companion's id, 'make', or 'bin' for what was deleted lately
//   seesSkins(id), seesCard(id)      the same for its skins there, and for that card. seesHats(): for the hats of whoever's page it is
//   seesApps()          the same for the one with the apps
//   showMoves(id), seesMoves(id)     a companion's page where its animations are, and whether somebody sees that now
//   openMake()          the page that makes a companion of one's own; showMake() also brings the menu into view
//   openApps(app)       the page on which somebody picks an app; leaveApps(), if that has a way back of its own: back to where they came from
//   leavePage(id)       this companion was deleted on its page, and its Undo stands in the list
//   opened(el), closed(el, hadFocus)    an editor's place comes and goes
import { createMadeMenu } from './made.js';
import { takeDrops } from './files.js';
import { sentences, t } from './strings.js';

export function createAround({ runtime, container, main, undo, focus, redraw, hold, scene = null, asWorn = null, putOnScreen = null, made = null, drawing = null, apps = null, appIcons = null, did, frame }) {
  const hasApps = !!(made && apps && appIcons), { lost, goTo } = focus;
  let ownSkins = null, ownMoves = null, ownHats = null, ownBlocks = null, ownColors = null, maker = null, icons = null;
  const mine = made && createMadeMenu({ made, runtime, container, undo, redraw, hold, did, focus: lost, goTo, held: focus.held, sees: frame.sees, seesCard: frame.seesCard,
    show: frame.show, partFor: kind => ({ 'companion-skin': ownSkins, 'companion-animation': ownMoves, 'companion-scene': ownMoves, 'companion-hat': ownHats, 'companion-block': ownBlocks, 'companion-color': ownColors })[kind] ?? null, tell: text => (maker ? maker.visits.tell(text) : undo.say(text)),
    openApps: hasApps ? frame.openApps : null,
    named: hasApps ? file => apps.named(file) : null,
    showMake: frame.showMake, leavePage: frame.leavePage });
  if (made && drawing) {
    maker = drawing.menu({ ...drawing, made, runtime, undo, redraw, did, focus: lost,
      show: id => frame.show(id),
      settled: () => mine.finish(),
      tellScreen: mine.tellScreen,
      deletedChanged: mine.loadDeleted,
      isOurs: target => container.contains(target) || focus.isFree(),
      opened: el => { undo.clear(); wentOn(); frame.opened(el); },
      closed: (el, hadFocus) => { if (hadFocus) focus.wasIn(); frame.closed(el); } });
    ownMoves = (frame.showMoves && drawing.animations?.menu?.({ animations: drawing.animations.animations, open: drawing.animations.open, check: drawing.check, scene, asWorn, visits: maker.visits, made, runtime, undo, redraw, focus: lost, did,
      show: id => frame.showMoves(id), sees: frame.seesMoves, deletedChanged: mine.loadDeleted, download: mine.download })) || null;
    ownSkins = drawing.skins?.menu({ skins: drawing.skins.skins, open: drawing.skins.open, check: drawing.check, visits: maker.visits, made, runtime, undo, redraw, focus: lost,
      show: frame.show, sees: frame.seesSkins, deletedChanged: mine.loadDeleted, did, download: mine.download }) || null;
    ownBlocks = drawing.blocks?.menu({ ...drawing.blocks, visits: maker.visits, runtime, undo, redraw, focus: lost, did,
      sees: frame.seesBlocks, deletedChanged: mine.loadDeleted, download: mine.download }) || null;
    ownColors = drawing.colors?.menu({ ...drawing.colors, visits: maker.visits, runtime, undo, redraw, focus: lost, did,
      sees: frame.seesColors, deletedChanged: mine.loadDeleted, download: mine.download }) || null;
    ownHats = drawing.hats?.menu({ hats: drawing.hats.hats, open: drawing.hats.open, check: drawing.check, visits: maker.visits, runtime, undo, redraw, focus: lost,
      show: frame.show, sees: frame.seesHats, deletedChanged: mine.loadDeleted, did, download: mine.download }) || null;
  }
  if (hasApps) {
    // Back from an editor that was opened there, with something kept: to that page as it was, if the menu has a way of its own from there
    // (what was begun is in Yours then); else to the one that lists it among those that aren't finished.
    const whenKept = frame.leaveApps ? null : frame.openMake;
    icons = appIcons.menu({ apps, read: appIcons.read, made, main, say: undo.say, redraw, focus: lost, goTo,
      back: frame.leaveApps ?? (() => { frame.openMake(); goTo('made:app'); }),
      addMade: (what, isHere) => mine.addMade(what, () => frame.seesApps() && isHere()),
      change: maker && (what => maker.openNew(what, 'apps:change', whenKept)),
      usePicture: maker && (file => maker.openPicture(file, 'apps:picture', whenKept)) });
  }
  // Another page is open now: what was said on the last one is over.
  function wentOn() { mine?.left(); ownSkins?.left(); ownMoves?.left(); ownHats?.left(); ownColors?.left(); }

  // ---------- who is on screen ----------
  // Those an error took off it (runtime/README.md: When one fails). Nobody switched them off, so the switch stays as it was
  // saved, and a sign beside it says what happened. The runtime says it, or the host when its companions live in other
  // pages. id -> { last: it stays off until the next start, elsewhere }
  const stopped = new Map();
  function savedOn(id) {
    try { return JSON.parse(runtime.getPreference('onScreen', 'null'))?.includes(id) ?? false; } catch { return false; }
  }
  function onScreen(me) {
    const { id } = me.design, here = runtime.getOptions().companions.includes(id), stop = stopped.get(id);
    const waits = !!stop && (stop.elsewhere ? here : !here && savedOn(id));
    return { on: here || waits, waits };
  }
  // Gives the host's answer, for who has to wait for it.
  function toggleOnScreen(me, on = !onScreen(me).on) {
    const { id } = me.design;
    stopped.delete(id);
    const result = (mine?.isMade(id) ? mine.putOnScreen : putOnScreen ?? runtime.setOnScreen)(id, on);
    result?.catch?.(e => console.error(e));
    redraw();                                // (one that was off already says nothing when it's switched off)
    return result;
  }
  // What there is to say about that on its page, under its switch: plain data, or null.
  function aboutScreen(me) {
    const { id } = me.design;
    if (!stopped.has(id)) return mine?.aboutScreen(me) ?? null;
    const isMine = mine?.isMade(id), { last } = stopped.get(id);
    const help = last ? t(isMine ? 'stoppedLastHelp' : 'stoppedLast') : isMine ? t('stoppedHelp') : '';
    return { text: sentences(t('stopped'), help), buttons: last ? [] : [{ focus: 'tryAgain', sign: 'play', text: t('tryAgain'), does: () => { toggleOnScreen(me, true); lost('hero:onScreen'); } }] };
  }

  return {
    mine, maker, icons, ownSkins, ownMoves, ownHats, ownBlocks, ownColors, hasApps, wentOn, onScreen, toggleOnScreen, aboutScreen,
    // The runtime says that something changed.
    heard(change) {
      if (['companion', 'onScreen', 'options', 'designs'].includes(change.type)) undo.clear();
      if (change.type === 'failed') stopped.set(change.id, { last: !!change.last });
      else if ((change.type === 'onScreen' && change.on) || change.type === 'designs') stopped.delete(change.id);
    },
    // One of them stopped in another page of the host (last: it stays off until the next start).
    stopped(id, { last = false } = {}) { stopped.set(id, { last, elsewhere: true }); redraw(); },
    // What there is to say about the whole menu, the host's first.
    notices(theirs) { return [...theirs, ...maker?.notices(theirs) ?? [], ...mine?.notices(theirs) ?? []]; },
    // What is said while files are held over it, [in large, under it].
    dropWords: () => [t('made.dropNow'), t(hasApps ? 'made.dropNowSubApps' : 'made.dropNowSub')],
    // Files held over `on` and dropped there. With the editor's first question on the screen a picture is to begin with. Everything
    // else may be a player skin.
    drops: (on, over) => mine && takeDrops(on, {
      over,
      take(files) {
        const asSkins = () => { if (!container.inert) mine.takeFiles(files); };
        if (container.inert || !maker?.takeFiles(files, asSkins)) asSkins();
      },
    }),
    takeFiles: files => mine?.takeFiles(files),
    asked: () => mine?.asked() ?? null,       // what somebody has to answer before anything else, as plain data (menu/ask.js)
    // Takes over what is typed or picked but not kept yet, and resolves once nothing is under way any more (files still opening,
    // changes on their way to the host): to words for what somebody colored and would lose now (visits.js), or to null. Never rejects.
    finish: async () => (await Promise.all([maker?.finish(), mine?.finish()]))[0] ?? null,
    unsaved: () => (mine?.unsaved() || maker?.unsaved()) ?? false,      // whether finish() would have something to take over or to wait for
    unopened: () => mine?.unopened() ?? [],  // the names of the files that still wait for the word that they may be opened
    destroy() { maker?.destroy(); icons?.left(); ownSkins?.destroy(); ownMoves?.destroy(); ownHats?.destroy(); ownColors?.destroy(); ownBlocks?.destroy(); mine?.destroy(); },
  };
}
