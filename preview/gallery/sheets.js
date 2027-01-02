// Every picture in the gallery, drawn by the real engine: everyone lined up, a folder per
// companion (its poses, skins, outfits and moves), the parachutes and props, and each animation
// as a strip of frames for the original companions.
//
// Stills are drawn at one fixed moment. An animation runs the real action code on the
// gallery's clock (clock.js) and is drawn at evenly spaced moments: one run finds out how long
// the action takes, then the same run again (same seed, so the same choices) draws the frames.

import { clock, seedOf } from './clock.js';
import { drawText, textWidth, wrap } from '../../engine/pixelfont.js';
import { clamp, env, startRun, tick, wait, animate, Cancelled } from '../../engine/core.js';
import { blit } from '../../engine/pixels.js';
import { choicesOf, lookFor, skinsFor, skinEffects, usualIn } from '../../engine/skins.js';
import { choose } from '../../engine/paint.js';
import { colorGroups } from '../../ui/colorgroups.js';
import { wardrobe } from '../../engine/outfits.js';
import { cast, makeCompanion, drawCompanion, drawWhole, rigOf, morph, scaleOf, spanOf, spotPoint, setShape, snapShape, applyRest, resetPose, holdIdle, LEAN_ROT } from '../../engine/companion.js';
import { createPreviewWorld } from '../world.js';
import { initWorld, refreshWorld, discoverLedges, FLOOR, floorY } from '../../engine/world.js';
import { drawStage, drawStageFront, props } from '../../engine/stage.js';
import * as fx from '../../engine/particles.js';
import * as fights from '../../engine/fights.js';
import { findWay, getAway } from '../../engine/getaway.js';
import { travelTo, arrive, fallDown, fallOn, generalWay, walkOn } from '../../engine/travel.js';
import { setMode } from '../../engine/modes.js';
import { drawWindow } from '../../engine/skywindows.js';
import { catchFlake, playInSnow } from '../../engine/weather/moves.js';
import { fighters } from '../../engine/abilities/snowballfight.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';
import { dressFor, manSquares, partSquares, pictureOf as manPicture, stamp } from '../../engine/weather/manlook.js';
import { snowFight } from '../../engine/weather/fight.js';
import { createHits } from '../../engine/weather/hits.js';
import { createBury } from '../../engine/weather/bury.js';
import { createClumps, drop, stepClumps, drawClumps } from '../../engine/weather/clumps.js';
import { hangSpot } from '../../engine/abilities/hang.js';
import * as acts from '../../engine/acts.js';
import { hooks } from '../../engine/hooks.js';
import { later } from '../../engine/clock.js';
import { basketball, dance, movesFor, BPM } from '../../engine/together.js';
import { loadDesigns as load } from '../../engine/designs.js';
import { applyPlan } from '../../engine/plans.js';
import { playNow, withPlays } from '../../engine/plays.js';
import { playsFor } from '../../engine/plays-here.js';
import { playName, shapeIn } from '../../engine/play-pictures.js';
import { sceneParts } from '../../engine/scene-file.js';
import { openColoring } from '../../maker/coloring.js';
import { createPlayWork } from '../../maker/editor/play-work.js';
import { build } from '../../maker/plans/free.js';
import { can, canByDefault, possible, ownFight, ownTravel, ownIdle, attackStyle, sleepStyle } from '../../engine/catalog.js';
import { pointerInput, pointerAt, resetPointer } from '../../engine/pointer.js';
import { play as playWithPointer } from '../../engine/pointer-play.js';
import { ability, importMoves, registerAbilities } from '../../engine/abilities.js';
import { hopWithFriend, name as hopWithFriendName, withAttack } from '../../tools/lib/together-attack.mjs';
import wrath from '../../engine/abilities/wrath.js';
import heartquake from '../../engine/abilities/heartquake.js';
import sunwheel from '../../engine/abilities/sunwheel.js';
import heartscale from '../../engine/abilities/heartscale.js';
import heartloop from '../../engine/abilities/heartloop.js';
import express from '../../engine/abilities/express.js';
import owlfall from '../../engine/abilities/owlfall.js';
import ultracode from '../../engine/abilities/ultracode.js';
import ultrathink from '../../engine/abilities/ultrathink.js';
import playergiantfight from '../../engine/abilities/playergiantfight.js';
import { RULES as bedRules } from '../../engine/abilities/playerbedfight.js';
import { COVERS, MATERIALS } from '../../engine/abilities/playercover.js';
import { drawDynamite, toolOf } from '../../engine/abilities/playerbaseparts.js';
import { makeGround } from '../../engine/abilities/playerground.js';
import { hold, inHand } from '../../engine/abilities/playersewing.js';
import playerfight from '../../engine/abilities/playerfight.js';
import { RISE } from '../../engine/abilities/playermace.js';
import { DRAWN } from '../../engine/abilities/playerextras.js';
import whitehorses from '../../engine/abilities/whitehorses.js';
import skybreak from '../../engine/abilities/skybreak.js';
import handfrombelow from '../../engine/abilities/handfrombelow.js';
import moonbow from '../../engine/abilities/moonbow.js';
import greatpaw from '../../engine/abilities/greatpaw.js';
import queenbloom from '../../engine/abilities/queenbloom.js';
import { effective } from '../../runtime/own.js';
import { createShake } from '../../runtime/shake.js';
import { spar, glare } from '../../engine/abilities/rivals.js';
import { sweethearts } from '../../engine/abilities/sweethearts.js';
import { visit } from '../../engine/abilities/gatherflowers.js';
import { withCerberus } from '../../engine/abilities/bellyrub.js';
import { court } from '../../engine/abilities/catcourt.js';
import { weigh } from '../../engine/abilities/weighheart.js';
import { guardians } from '../../engine/abilities/templeguard.js';
import { sneakUp } from '../../engine/abilities/spook.js';
import { lesson as duoLesson } from '../../engine/abilities/greetings.js';
import { share } from '../../engine/abilities/sharesnack.js';
import { hands, nap } from '../../engine/abilities/handhold.js';
import { company } from '../../engine/abilities/company.js';
import { givePresent } from '../../engine/abilities/present.js';
import nicelist from '../../engine/abilities/nicelist.js';
import { giveRide } from '../../engine/abilities/bitride.js';
import { ninthBit } from '../../engine/abilities/ninthbit.js';
import { clickOn } from '../../engine/abilities/clickfriend.js';
import { eggHunt } from '../../engine/abilities/egghunt.js';
import { bigSnowball, splat } from '../../engine/abilities/snowball.js';
import { snowballFight, practise } from '../../engine/abilities/snowballfight.js';
import { fillSack } from '../../engine/abilities/helpsanta.js';
import { rounds, answerList } from '../../engine/abilities/rounds.js';
import { counting as countGold } from '../../engine/abilities/countgold.js';
import { weepOver } from '../../engine/abilities/phoenixtears.js';
import { chase as catchMe } from '../../engine/abilities/catchme.js';
import { ride as foxRide } from '../../engine/abilities/foxride.js';
import { shieldUp } from '../../engine/abilities/reflection.js';
import { ride as snailRide } from '../../engine/abilities/hitchhike.js';
import { visit as monaVisit } from '../../engine/abilities/monastill.js';
import { welcome as kobanWelcome } from '../../engine/abilities/kobancall.js';
import { steal as monaSteal } from '../../engine/abilities/monastolen.js';
import { portrait as monaPortrait } from '../../engine/abilities/monapaints.js';
import { shareWalnut } from '../../engine/abilities/walnut.js';
import { SLOTH as slothRide } from '../../engine/abilities/piggyback.js';
import { rainyDay } from '../../engine/abilities/rainshower.js';
import { highFive as androidHighFive, waveTo as androidWave } from '../../engine/abilities/highfive.js';
import { spookOff } from '../../engine/abilities/spookoff.js';
import { match, cure } from '../../engine/abilities/lovematch.js';
import { hug as cupidHug } from '../../engine/abilities/hugmother.js';
import { touch as hornTouch } from '../../engine/abilities/hornmagic.js';
import { trick as leafTrick } from '../../engine/abilities/leaftrick.js';
import { hug as octoHug } from '../../engine/abilities/bighug.js';
import playerbows, { bowToYou, contest } from '../../engine/abilities/playerbows.js';
import { likeness } from '../../engine/abilities/playerlikeness.js';
import { sortFew, findOne } from '../../engine/abilities/playerpockets.js';
import { swap as swapBlocks } from '../../engine/abilities/playerswap.js';
import armorIdle from '../../engine/abilities/playerarmor.js';
import saveTrip from '../../engine/abilities/playersave.js';
import { cross as buildAcross } from '../../engine/abilities/playerbridge.js';
import { guestFor as bedGuest, share as shareBed } from '../../engine/abilities/playerbedshare.js';
import * as playercake from '../../engine/abilities/playercake.js';
import balconyIdle from '../../engine/abilities/playerbalcony.js';
import fishingIdle from '../../engine/abilities/playerfishing.js';
import { clipped } from '../../engine/abilities/clipnote.js';
import { remind } from '../../engine/abilities/reminder.js';
import { copyTo } from '../../engine/abilities/filecopy.js';
import { entangled } from '../../engine/abilities/entangle.js';
import { twoOfIt } from '../../engine/abilities/superposition.js';
import { carry as payloadCarry } from '../../engine/abilities/payload.js';
import { deliver } from '../../engine/abilities/courier.js';
import { hopAcross } from '../../engine/abilities/nethops.js';
import { goldenTouch } from '../../engine/abilities/midastouch.js';
import { meetLeprechaun } from '../../engine/abilities/goldvisit.js';
import { raid } from '../../engine/abilities/binraid.js';
import { borrow } from '../../engine/abilities/pickpocket.js';
import { heist } from '../../engine/abilities/honeyheist.js';
import { mixBit } from '../../engine/abilities/bitmix.js';
import { swapDimensions } from '../../engine/abilities/flatland.js';
import { stack as voxelStack } from '../../engine/abilities/voxelstack.js';
import { dotBit } from '../../engine/abilities/dotbit.js';
import { asciiByte } from '../../engine/abilities/asciibyte.js';
import { formatted } from '../../engine/abilities/formatted.js';
import { spell } from '../../engine/abilities/spellword.js';
import { deliverDispatch } from '../../engine/abilities/heraldletter.js';
import { sunAndMoon } from '../../engine/abilities/twinlights.js';
import { lyreForCattle } from '../../engine/abilities/lyregift.js';
import { heal } from '../../engine/abilities/healinglight.js';
import { ride as pegasusRide } from '../../engine/abilities/pegasusride.js';
import { livingGraph } from '../../engine/abilities/obsidiangraph.js';
import { earnTogether } from '../../engine/abilities/steamachievement.js';
import { chartWith } from '../../engine/abilities/excelchart.js';
import { writeWithClippy } from '../../engine/abilities/wordclippy.js';
import { callFriend } from '../../engine/abilities/teamscall.js';
import { sharedPage } from '../../engine/abilities/notionshare.js';
import { coffeeBreak } from '../../engine/abilities/dukecoffee.js';
import { remember as slonikRemember } from '../../engine/abilities/slonikmemory.js';
import { game as dinoGame, together as dinoTogether } from '../../engine/abilities/dinogame.js';
import { gameOver as dinoGameOver } from '../../engine/abilities/gameover.js';
import { stopped as berryStopped } from '../../engine/abilities/berrychase.js';
import { askedNicely } from '../../engine/abilities/turnround.js';
import { watched as driftWatched } from '../../engine/abilities/cornerdrift.js';
import { story, TALES } from '../../engine/abilities/storybox.js';
import { wakes as mochaWakes, sniffed as mochaSniffed } from '../../engine/abilities/aroma.js';
import { walkies } from '../../engine/abilities/walkthedog.js';
import { lickAndBoo } from '../../engine/abilities/licksurprise.js';
import { countAll } from '../../engine/abilities/countsheep.js';
import { forecast } from '../../engine/abilities/weatherfrog.js';
import { oops } from '../../engine/abilities/wrongsnack.js';
import { fallInARow } from '../../engine/abilities/dominoes.js';
import regrow from '../../engine/abilities/regrow.js';
import knit from '../../engine/abilities/knit.js';
import { danse } from '../../engine/abilities/dansemacabre.js';
import { giveBack } from '../../engine/abilities/lostfound.js';
import { tipHead } from '../../engine/abilities/headtip.js';
import { fetchWith } from '../../engine/abilities/fetchball.js';
import { headbunt } from '../../engine/abilities/headbunt.js';
import { tailtap } from '../../engine/abilities/tailtap.js';
import { post as insultPost } from '../../engine/abilities/insultpost.js';
import { calm as calmDown } from '../../engine/abilities/paperslip.js';
import { tag as breathTag } from '../../engine/abilities/holdbreath.js';
import { shadowing } from '../../engine/abilities/mimic.js';
import { tryingOn } from '../../engine/abilities/findowner.js';
import { lateHello } from '../../engine/abilities/latereply.js';
import { helped } from '../../engine/abilities/needapush.js';
import { ahead, HOUR, realTime } from '../../engine/abilities/clockhands.js';
import { halted } from '../../engine/abilities/stopwatch.js';
import { filed } from '../../engine/abilities/filefriend.js';
import { remote } from '../../engine/abilities/remotecontrol.js';
import { atLast } from '../../engine/abilities/fullatlast.js';
import { caughtOut } from '../../engine/abilities/halfasleep.js';
import { wrongTurn } from '../../engine/abilities/fallapart.js';
import { impossible } from '../../engine/abilities/breadladder.js';
import { waving } from '../../engine/abilities/flagwave.js';
import { match as sockMatch } from '../../engine/abilities/sockmatch.js';
import { hunt as houseHunt } from '../../engine/abilities/househunt.js';
import { chain as vacancyChain } from '../../engine/abilities/vacancychain.js';
import { perch as cornerPerch } from '../../engine/abilities/cornerperch.js';
import standtall, { meetFriend as meetMaple } from '../../engine/abilities/standtall.js';
import { sharing as shareBamboo } from '../../engine/abilities/leafnibble.js';
import { trial } from '../../engine/abilities/shrugoff.js';
import { borrowed } from '../../engine/abilities/pipette.js';
import { knighted as newRole } from '../../engine/abilities/newrole.js';
import { together as shareEarphones } from '../../engine/abilities/sharedbuds.js';
import { dryUp, plumpUp } from '../../engine/abilities/drydown.js';
import { lead as leadToHoney } from '../../engine/abilities/leadtohoney.js';
import { nothingThere } from '../../engine/abilities/justalog.js';
import { eatDream, sleepWell } from '../../engine/abilities/dreameat.js';
import { fortune } from '../../engine/abilities/fortuneteller.js';
import { SLOW as FOLD_MS, unfold, foldUp } from '../../engine/abilities/folding.js';
import { play as playSong } from '../../engine/abilities/playtape.js';
import { portrait } from '../../engine/abilities/waxportrait.js';
import { thinking, WORDS as THINKING } from '../../engine/abilities/noodling.js';
import { sentOut } from '../../engine/abilities/littlehelpers.js';
import { asking } from '../../engine/abilities/mayi.js';
import { peekaboo } from '../../engine/abilities/nobodyatall.js';
import { watching } from '../../engine/abilities/lookintoit.js';
import { turned } from '../../engine/abilities/runsout.js';
import { early } from '../../engine/abilities/earlyforonce.js';
import { lookingFor } from '../../engine/abilities/findpip.js';
import { saved } from '../../engine/abilities/savepoint.js';
import { speakerPixels, standPixels } from '../../engine/party-props.js';
import { chairPixels, CHAIR_SEAT, bedBackPixels, blanketPixels, BED, castlePixels, thinkPixels, chutePixels, CHUTE_PATTERNS, ITEMS, HEART, ZED, BANG, NOTES, ROPE } from '../../engine/props.js';
import { FILE, PARTY_COLORS } from '../../engine/game-art.js';
import { HOOK_GUN, HOOK, wormholePixels } from '../../engine/way-art.js';
import { makePest, spawnPest, pestAppears, BUG_LOOKS, GLITCH_SCHEMES } from '../../engine/pestkinds.js';
import { wander } from '../../engine/wander.js';
import { testDesign } from '../../tools/skin/test-design.mjs';
import { fightOf } from '../../tools/lib/drawn-fights.mjs';
import { leaningOf, madeOf } from '../../tools/lib/our-plays.mjs';
import { breadLine } from '../../engine/abilities/crumbs.js';
import { courting } from '../../engine/abilities/cooing.js';
import castleagain from '../../engine/abilities/castleagain.js';
import prismbowl from '../../engine/abilities/prismbowl.js';
import { hello } from '../../engine/abilities/nicetomeetyou.js';
import { gently } from '../../engine/abilities/gentlefive.js';
import { admire } from '../../engine/abilities/secretcolors.js';
import { court as falseCourt } from '../../engine/abilities/falseking.js';
import { bout } from '../../engine/abilities/bowback.js';
import { cheese } from '../../engine/abilities/tailears.js';
import { createWeather } from '../../engine/weather/index.js';
import { createBig } from '../../engine/weather/big.js';
import { straightened } from '../../engine/abilities/straighten.js';
import { everywhere } from '../../engine/abilities/multicursor.js';
import { attached } from '../../engine/abilities/attachment.js';
import { seated } from '../../engine/abilities/wireseat.js';
import { along } from '../../engine/abilities/handalong.js';
import { serve } from '../../engine/abilities/dinnerserved.js';
import { voyage } from '../../engine/abilities/landahoy.js';
import { lent } from '../../engine/abilities/foxscarf.js';
import { remade } from '../../engine/abilities/goodasnew.js';
import redbadge from '../../engine/abilities/redbadge.js';
import jiggle from '../../engine/abilities/jiggle.js';
import { mad } from '../../engine/abilities/allmad.js';
import { shave } from '../../engine/abilities/noglass.js';
import { words } from '../../engine/abilities/learnswords.js';
import { frame } from '../../engine/abilities/framed.js';
import { music as nightMusic } from '../../engine/abilities/nightmusic.js';
import { dine } from '../../engine/abilities/supper.js';
import { scene as tellFibs } from '../../engine/abilities/fibs.js';
import { onTheTrail } from '../../engine/abilities/footprints.js';
import { concert } from '../../engine/abilities/violin.js';
import { startled } from '../../engine/abilities/silentscream.js';
import { bottled } from '../../engine/abilities/jarscream.js';
import { seek } from '../../engine/abilities/minefield.js';
import { ask } from '../../engine/abilities/notaask.js';
import { summoned } from '../../engine/abilities/oldonecall.js';
import { tapped } from '../../engine/abilities/oldonetap.js';
import { followed } from '../../engine/abilities/fallin.js';
import { trial as tartTrial } from '../../engine/abilities/herald.js';
import { fall as humptyFalls } from '../../engine/abilities/greatfall.js';
import { lesson as aWordPaid } from '../../engine/abilities/paysextra.js';
import { share as robinShares } from '../../engine/abilities/robinshare.js';
import { declares } from '../../engine/abilities/dulcinea.js';
import { mended } from '../../engine/abilities/silkheart.js';
import { stuffed } from '../../engine/abilities/toomuchstraw.js';
import { looks as redLooks } from '../../engine/abilities/bigeyes.js';
import { named as marquis } from '../../engine/abilities/carabas.js';
import { guess } from '../../engine/abilities/fiftyfifty.js';
import { neighbors } from '../../engine/abilities/nextdoor.js';

// An empty desktop: no windows, only the floor (and a shelf to hang from, for one that hangs: makeWorld; or a window that is dragged: dragTo).
// Behind everything is the sheet's paper (colorAt: the octopus's camouflage).
const desk = createPreviewWorld(document.createElement('div'), { viewport: () => ({ width: env.W, height: env.H }) });
let shelf = null, dragged = null, whole = false;
const onDragged = ({ l, t, r, b }) => ({ occluders: [dragged], surfaces: [{ id: 'dragged:top', ownerId: 'dragged', kind: 'edge', x1: l, x2: r, y: t }],
  undersides: [{ id: 'dragged:under', ownerId: 'dragged', x1: l, x2: r, y: b, room: floorY() - b }] });
const emptyDesk = { ...desk, snapshot: () => ({ ...desk.snapshot(), undersides: shelf ? [shelf] : [], ...(dragged && onDragged(dragged)), ...(whole && { home: null }) }), colorAt: () => PAPER };
initWorld(emptyDesk);
env.READ_S = 0;             // (its pictures are as small as they have to be, words and all)

// Every design as it runs: the animations somebody drew for it are among its idle moves (plays.js).
async function loadDesigns(ids) {
  return Object.fromEntries(Object.entries(await load(ids)).map(([id, design]) => [id, withPlays(design)]));
}

// ---------- the look of a sheet ----------
const INK = '#2B2420', MUTED = '#7A6E64', PAPER = '#F3EFE8', CELLS = ['#F8F5F0', '#ECE6DD'];
const GROUND = '#B9AFA2', WALL = '#8A8178', BLOCK = '#E2DBD0', BLOCK_TOP = '#C2B8AA';
const PAD = 16, GAP = 4, BIG = 3, SMALL = 2;
const line = scale => 5 * scale + 4;            // the height of one line of text
const STILL_AT = 1000;                          // the moment every still is drawn at

// A sheet: a title, a line about it, and a grid of cells (with names down the left if given).
function makeSheet({ file, group, title, about, rows, cols, cellW, cellH, rowLabels = null }) {
  const labelLines = rowLabels?.map(l => l.split('\n'));
  const labelW = labelLines ? Math.max(...labelLines.flat().map(l => textWidth(l, SMALL))) + 14 : 0;
  const width = 2 * PAD + labelW + cols * cellW + (cols - 1) * GAP;
  const aboutLines = about ? wrap(about, SMALL, width - 2 * PAD) : [];
  const top = PAD + line(BIG) + 6 + aboutLines.length * line(SMALL) + 10;
  const height = top + rows * cellH + (rows - 1) * GAP + PAD;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, width, height);
  drawText(ctx, title, PAD, PAD, BIG, INK);
  aboutLines.forEach((text, i) => drawText(ctx, text, PAD, PAD + line(BIG) + 6 + i * line(SMALL), SMALL, MUTED));
  const at = (r, c) => ({ x: PAD + labelW + c * (cellW + GAP), y: top + r * (cellH + GAP), w: cellW, h: cellH });
  labelLines?.forEach((lines, r) => lines.forEach((text, i) => drawText(ctx, text, PAD, at(r, 0).y + 8 + i * line(SMALL), SMALL, INK)));
  // open(r, c) paints a cell's background and returns where it is.
  const open = (r, c) => { const cell = at(r, c); ctx.fillStyle = CELLS[(r + c) % 2]; ctx.fillRect(cell.x, cell.y, cell.w, cell.h); return cell; };
  return { file, group, title, about, canvas, ctx, open };
}

// Draws inside one cell, with (0, 0) at its top-left and nothing spilling out.
function inCell(ctx, cell, draw) {
  ctx.save();
  ctx.beginPath(); ctx.rect(cell.x, cell.y, cell.w, cell.h); ctx.clip();
  ctx.translate(cell.x, cell.y);
  env.ctx = ctx;
  draw(ctx);
  ctx.restore();
}

function caption(ctx, cell, text) {
  wrap(text, SMALL, cell.w - 10).forEach((t, i) => drawText(ctx, t, cell.x + 5, cell.y + 5 + i * line(SMALL), SMALL, MUTED));
}

// The rows a cell needs above its drawing for the longest caption (wrapped to the cell), in drawing pixels.
const captionRoom = (labels, cellW, S) =>
  Math.ceil((3 + Math.max(...labels.map(text => wrap(text, SMALL, cellW - 10).length)) * line(SMALL)) / S);

// A grid of labelled stills: items are [label, draw(x, y)] with (x, y) the cell's surface point.
function stillSheet({ file, group, title, about, S, cols, w, h, items }) {
  const sheet = makeSheet({ file, group, title, about, rows: Math.ceil(items.length / cols), cols, cellW: w * S, cellH: h * S });
  env.S = S;
  items.forEach(([label, draw], i) => {
    const cell = sheet.open(Math.floor(i / cols), i % cols);
    inCell(sheet.ctx, cell, ctx => {
      const y = cell.h - 5 * S;
      ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
      draw(Math.round(cell.w / 2), y);
    });
    caption(sheet.ctx, cell, label);
  });
  return sheet;
}

// ---------- stills ----------
// A companion in one shape and pose, drawn by the same drawCompanion as the preview.
function drawStill(design, S, o, x, y) {
  const c = makeCompanion(design, S);
  c.view = o.view || 'front'; c.face = o.face || 1;
  c.shape = { ...c.shapes[o.shape || (c.view === 'side' ? 'side' : 'normal')], ...o.size };   // size: a look drawn at its own size
  Object.assign(c.pose, o.pose || {});
  if (o.outfit) c.outfit = { body: 'none', head: 'none', ...o.outfit };
  if (o.skin) c.look = lookFor(design, o.skin, o.paint);
  c.rot = o.rot || 0; c.rotAround = o.rotAround || 'feet';
  c.chute = o.chute || 0;
  if (o.parachute) c.parachute = { ...c.parachute, ...o.parachute };
  c.think = !!o.think;
  c.x = x + (o.dx || 0) * S; c.y = y + (o.dy || 0) * S;
  if (design.moves?.always) rigOf(c, STILL_AT);   // (what it does all the time has seen it before, as on the screen)
  drawCompanion(c, STILL_AT);
}

// How far from its feet the top of its back is when it leans, so the wall goes there.
function leanGap(design) {
  const sh = makeCompanion(design, 1).shapes.lean, half = Math.floor(sh.bw / 2), top = -(sh.leg + sh.bh);
  return half * Math.cos(LEAN_ROT) - top * Math.sin(LEAN_ROT);
}

// Every pose, for any companion: the same list for all, so a new design shows at once how
// every move looks on it. Extras come from the design (outfit slots, variants, rolling, a bed),
// and what it never does ("no" in its "moves": a ghost's jetpack, a dog leaning) is left out.
function posesOf(design, S) {
  const d = o => (x, y) => drawStill(design, S, o, x, y);
  const uses = id => possible(design, id);
  const list = [
    ['standing', d({})],
    ['turned right', d({ view: 'side', face: 1 })],
    ['turned left', d({ view: 'side', face: -1 })],
    ['blink', d({ pose: { blink: true } })],
    ['looks left', d({ pose: { eyes: 'left' } })],
    ['looks up', d({ pose: { eyes: 'up' } })],
    ['wide eyes', d({ pose: { eyes: 'wide' } })],
    ['squash', d({ shape: 'squash' })],
    ['stretch (jumping)', d({ shape: 'stretch', pose: { armL: 'up', armR: 'up', legs: 'walkB' } })],
    ['yawn', d({ shape: 'tall', pose: { armL: 'up', armR: 'up', eyes: 'closed' } })],
    ['walking', d({ pose: { legs: 'walkB' } })],
    ['sitting on an edge', d({ pose: { sit: true } })],
    uses('lounge') && ['lounging', d({ pose: { sit: true, armR: 'head', eyes: 'closed' } })],
    uses('lean') && ['leaning on a wall', (x, y) => {
      drawStill(design, S, { view: 'side', face: -1, shape: 'lean', pose: { armR: 'crossed', armL: 'none' }, rot: LEAN_ROT }, x, y);
      env.ctx.fillStyle = WALL; env.ctx.fillRect(Math.round(x + leanGap(design) * S), y - 13 * S, S, 13 * S);
    }],
    ['deck chair', (x, y) => {
      blit(chairPixels(), x, y, S, STILL_AT, null);
      drawStill(design, S, { dy: CHAIR_SEAT.row, pose: { sit: true, armR: 'head', glasses: true } }, x, y);
    }],
    // (Its cap pulled down over its eyes, but not over what stands in the air above it: Almost's number.)
    ['asleep', d({ outfit: { head: 'nightcap' }, pose: { sit: true, eyes: 'sleep', capDown: !design.body.art?.some(row => !/[^. ]/.test(row)), breath: true } })],
    design.bed && ['asleep in bed', (x, y) => {
      blit(bedBackPixels(), x, y, S, STILL_AT, null);
      drawStill(design, S, { dy: BED.surfaceRow, shape: 'lie', outfit: { head: 'nightcap' }, pose: { sit: true, legs: 'none', eyes: 'sleep', capDown: true } }, x, y);
      blit(blanketPixels(true), x, y, S, STILL_AT, null);
    }],
    ['wave', d({ pose: { armR: 'up' } })],
    ['arms up', d({ pose: { armL: 'up', armR: 'up' } })],
    ['reaching', d({ pose: { armR: 'reach', eyes: 'right' } })],
    ['arms crossed', d({ pose: { armR: 'crossed', armL: 'none' } })],
    ['holding a file', d({ pose: { armR: 'hold', hold: 'file' } })],
    ['sunglasses', d({ pose: { glasses: true } })],
    ['thinking', d({ think: true, pose: { eyes: 'up' } })],
    uses('jetpack') && ['jetpack', d({ view: 'side', pose: { pack: 'jetNew', flame: 3 } })],
    uses('parachute') && ['parachute', d({ pose: { armL: 'up', armR: 'up' }, chute: 1 })],
    ['picked up', d({ pose: { legs: 'kick', armL: 'up', armR: 'up', eyes: 'wide' }, rot: 0.3, rotAround: 'top' })],
    ['dancing', d({ pose: { armL: 'up', armR: 'up', legs: 'spread', glasses: true }, rot: 0.14 })],
  ];
  if (Object.hasOwn(wardrobe(design, 'body'), 'suit')) list.push(['suit and top hat', d({ outfit: { body: 'suit', head: 'tophat' } })]);   // every outfit is on the outfits sheet
  // Its looks, but not the frames of its idle animation or pieces drawn as part of something else
  // (the Kitsune's tails behind a disguise): those show in its moves.
  const pieces = Object.keys(design.body.variants || {}).filter(v => design.body.variants[v].piece);
  const frames = new Set([...(design.body.cycle?.variants || []), ...pieces]);
  const art = design.body.art;
  for (const v of Object.keys(design.body.variants || {}).filter(v => !frames.has(v))) {
    // A look drawn at another size than the body (a curled-up nap) is shown at that size, not squeezed.
    const own = design.body.variants[v].art;
    const size = own && art && (own.length !== art.length || own[0].length !== art[0].length) ? { bw: own[0].length, bh: own.length } : null;
    list.push([`look: ${v}`, d({ pose: { variant: v }, size })]);
  }
  if (design.moves?.walk === 'roll') list.push(['rolling', d({ pose: { legs: 'none', armL: 'none', armR: 'none' }, rot: 0.9, rotAround: 'center' })]);
  return list.filter(Boolean);
}

// How big a companion is in its own pixels: its drawing with arms, legs and hovering.
function sizeOf(design) {
  const b = design.body, normal = design.shapes?.normal;
  const W = b.art?.[0].length ?? normal?.[0] ?? 12, H = b.art?.length ?? normal?.[1] ?? 4;
  const arms = b.arms?.style === 'block' ? 2 * (b.arms.width || 2) : b.arms ? 4 : 0;
  return { w: W + arms, h: H + (b.legs?.length ?? normal?.[2] ?? 1) };
}
const scaleFor = (cellW, px) => Math.max(1, Math.min(5, Math.floor(px / cellW)));   // pixels per companion pixel
const groupOf = design => design.group || 'Others';
const folder = design => `companions/${design.id}`;

function companionSheet(design) {
  const { w, h } = sizeOf(design), W = Math.max(34, w + 22), H = Math.max(32, h + 28), S = scaleFor(W, 170);
  return stillSheet({
    file: `${folder(design)}/poses.png`, group: groupOf(design), title: `${design.name}: poses`,
    about: `${design.about} Every pose and piece of gear, drawn by the same code as the preview.`,
    S, cols: 6, w: W, h: H, items: posesOf(design, S),
  });
}

// Every outfit on one companion, facing front and turned.
function outfitsSheet(design) {
  const outfits = ['body', 'head'].flatMap(slot => (design.outfits || []).includes(slot)
    ? Object.entries(wardrobe(design, slot)).filter(([k]) => k !== 'none').map(([key, name]) => ({ slot, key, name })) : []);
  const { w, h } = sizeOf(design), W = Math.max(26, w + 10), H = Math.max(26, h + 16), S = scaleFor(W, 104);
  const sheet = makeSheet({
    file: `${folder(design)}/outfits.png`, group: groupOf(design), title: `${design.name}: outfits`,
    about: (design.outfits || []).includes('body')
      ? 'Clothes and hats, facing front and turned. Clothes cover the body from the arms (or its clothes row) down, so they fit any shape.'
      : 'Its hats, facing front and turned (clothes would look stuck on, so it has none).',
    rows: 2, cols: Math.max(1, outfits.length), cellW: W * S, cellH: H * S, rowLabels: ['front', 'turned'],
  });
  env.S = S;
  ['front', 'side'].forEach((view, r) => outfits.forEach(({ slot, key, name }, c) => {
    const cell = sheet.open(r, c);
    inCell(sheet.ctx, cell, ctx => {
      const y = cell.h - 4 * S;
      ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
      drawStill(design, S, { view, outfit: { [slot]: key } }, Math.round(cell.w / 2), y);
    });
    caption(sheet.ctx, cell, name);
  }));
  return sheet;
}

// Every skin one companion can wear: the shared ones, then its own.
function skinsSheet(design) {
  const keys = skinsFor(design), cols = Math.min(8, keys.length);
  const { w, h } = sizeOf(design), W = Math.max(26, w + 8), S = scaleFor(W, 110);
  const H = Math.max(25, h + 14, h + 4 + captionRoom(keys.map(key => lookFor(design, key).label), W * S, S));
  const sheet = makeSheet({
    file: `${folder(design)}/skins.png`, group: groupOf(design), title: `${design.name}: skins`,
    about: 'Every skin it can wear, standing still: the shared skins, then its own. Rainbow, sparkle and gold move: see its moves.',
    rows: Math.ceil(keys.length / cols), cols, cellW: W * S, cellH: H * S,
  });
  env.S = S;
  keys.forEach((key, i) => {
    const cell = sheet.open(Math.floor(i / cols), i % cols);
    inCell(sheet.ctx, cell, ctx => {
      const y = cell.h - 4 * S;
      ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
      drawStill(design, S, { skin: key }, Math.round(cell.w / 2), y);
    });
    caption(sheet.ctx, cell, lookFor(design, key).label);
  });
  return sheet;
}

// Skins a person painted for a companion whose body is a block (engine/block.js), each a click on the front's squares, in every
// shape it takes: the paint goes along with the block. Its side has the front's, but for the last one, where it's painted, too.
const PAINTED = [
  ['A face and\na shirt', { colors: [[['arms'], '#2f9c5a'], [['legs'], '#2b4fa0']], front: ['............', '.p........p.', '....kkkk....', 'ssssyssyssss'] }],
  ['A heart', { colors: [[['B', 'arms', 'legs'], '#3b6fd4']], front: ['....w..w....', '...wwwwww...', '....wwww....', '.....ww.....'] }],
  ['Begun\nfrom Gold', { from: 'gold', front: ['k.k.k..k.k.k', '............', '............', 'k.k.k..k.k.k'] }],
  ['All of it,\nside too', { colors: [[['eye'], '#ffffff'], [['arms', 'legs'], '#1f2430']], front: ['kkkkkkkkkkkk', 'kk.kkkkkk.kk', 'gggggggggggg', 'bbbbbbbbbbbb'], side: ['kkkkkkkkk', 'kkk.kkk.k', 'ygggggggg', 'ybbbbbbbb'] }],
], PAINT = { p: '#ff8fb0', k: '#1f2430', s: '#2f9c5a', y: '#f2c53a', w: '#ffffff', g: '#48a868', b: '#3b6fd4' };
function colored(design, id, [name, { from, colors = [], ...views }]) {
  const coloring = openColoring(design, { id, name, from });
  for (const [names, color] of colors) coloring.choose(names, color);
  for (const [view, rows] of Object.entries(views)) for (const [ch, color] of Object.entries(PAINT)) coloring.paint(view, rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === ch ? [[x, y]] : []))), color);
  return coloring;
}
function paintedSheet(design) {
  const S = 4, W = 24, H = 21, skin = 'my-000000000001';
  const poses = [
    ['standing', {}], ['turned right', { view: 'side', face: 1 }], ['turned left', { view: 'side', face: -1 }], ['walking', { pose: { legs: 'walkB' } }], ['walking, turned', { view: 'side', face: 1, pose: { legs: 'walkA' } }],
    ['looks up', { pose: { eyes: 'up' } }], ['sitting', { pose: { sit: true } }], ['squash', { shape: 'squash' }], ['stretch', { shape: 'stretch', pose: { armL: 'up', armR: 'up', legs: 'walkB' } }], ['yawn', { shape: 'tall', pose: { armL: 'up', armR: 'up', eyes: 'closed' } }],
    ['leaning', { view: 'side', face: -1, shape: 'lean', pose: { armR: 'crossed', armL: 'none' }, rot: LEAN_ROT }], ['lying', { shape: 'lie', pose: { sit: true, legs: 'none', eyes: 'sleep' } }],
  ];
  const sheet = makeSheet({
    file: `${folder(design)}/painted.png`, group: groupOf(design), title: `${design.name}: painted`,
    about: 'Skins a person painted for it, in every shape it takes. Its body is a block, so the paint is stretched with it: what is outside its eyes stays there, what is between them gets wider and narrower.',
    rows: PAINTED.length, cols: poses.length, cellW: W * S, cellH: H * S, rowLabels: PAINTED.map(([label]) => label),
  });
  env.S = S;
  PAINTED.forEach((one, r) => {
    const painted = { ...design, skins: { [skin]: colored(design, skin, one).worn() } };
    poses.forEach(([label, o], c) => {
      const cell = sheet.open(r, c);
      inCell(sheet.ctx, cell, ctx => {
        const y = cell.h - 4 * S;
        ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
        drawStill(painted, S, { ...o, skin }, Math.round(cell.w / 2), y);
      });
      if (!r) caption(sheet.ctx, cell, label);
    });
  });
  return sheet;
}

// Animations a person made for such a companion, begun with what the editor offers. Each picture of one is a drawing, and before and
// after it there is the block: the first of each row.
const THEIRS = [['hop', 'idle', 'front'], ['wave', 'idle', 'front'], ['step', 'walk', 'side']];
function ownMovesSheet(design) {
  const S = 4, W = 24, H = 24, skin = 'my-000000000001', looks = [['', {}], ['White', { skin: 'white' }], ['a skin of\ntheir own', { skin, outfit: { head: 'party' } }]];
  const skins = [colored(design, skin, PAINTED[0]).result()], made = THEIRS.map(([way, as, view], i) => {
    const id = `my-00000000001${i}`, work = createPlayWork({ design, id, name: way, as });
    work.look(view); work.begin(way);
    const { play, ...file } = work.result().out, { design: laid } = effective(design, { animations: [{ ...file, play }], plays: { [as]: id }, skins }, error => { throw error; });
    return { way, view, laid, play: laid.plays[0] };
  });
  const cols = 1 + Math.max(...made.map(({ play }) => play.steps.length)), rows = made.flatMap(one => looks.map(([label, look]) => ({ ...one, label: label || `${one.way},\nits colors`, look })));
  const sheet = makeSheet({
    file: `${folder(design)}/own-moves.png`, group: groupOf(design), title: `${design.name}: animations somebody made`,
    about: 'As it stands, then each picture: in its own colors, in White, and in a skin somebody painted, with a hat on. Its body is a block, the pictures are drawings.',
    rows: rows.length, cols, cellW: W * S, cellH: H * S, rowLabels: rows.map(({ label }) => label),
  });
  env.S = S;
  rows.forEach(({ laid, play, view, look }, r) => [null, ...play.steps].forEach((step, c) => {
    const cell = sheet.open(r, c);
    inCell(sheet.ctx, cell, ctx => {
      const y = cell.h - 4 * S;
      ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
      drawStill(laid, S, { view, ...look, ...(step && { pose: { variant: step[0] }, size: shapeIn(laid, play, c - 1) }) }, Math.round(cell.w / 2), y);
    });
    if (r % looks.length === 0) caption(sheet.ctx, cell, step ? `picture ${c}` : 'standing');
  }));
  return sheet;
}

// What a person can choose to take a skin's color (ui/recolor.js), on a test skin: a click on a color of its hair or
// its jacket.
const HAIR = '#B4441F', JACKET = '#4E9B47';
function whatColorsSheet() {
  const S = 6, design = testDesign('gardener'), { names } = choicesOf(design), { groups } = colorGroups(design);
  const click = (hex, on, paint = {}) => choose(names, paint, usualIn(design), new Set(groups.find(g => g.colors.includes(hex)).letters.map(letter => names.get(letter))), on);
  const ways = [['As it is\nmade', {}], ['Its hair,\ntoo', click(HAIR, true)], ['Only its\nhair', click(HAIR, true, Object.fromEntries([...names.values()].map(name => [name, false])))], ['Not its\njacket', click(JACKET, false)]], skins = ['red', 'gold'];
  const sheet = makeSheet({
    file: 'what-colors.png', group: 'Skins and props', title: 'What takes the color',
    about: 'On a companion\'s page a click on its hair, its jacket or its shoes says whether that takes the picked color or stays as it is. The same choice counts for every shared skin. Shown on a test skin.',
    rows: skins.length, cols: ways.length * 2, cellW: 18 * S, cellH: 25 * S, rowLabels: skins.map(key => lookFor(design, key).label),
  });
  env.S = S;
  skins.forEach((skin, r) => ways.forEach(([label, paint], i) => ['front', 'side'].forEach((view, k) => {
    const cell = sheet.open(r, i * 2 + k);
    inCell(sheet.ctx, cell, ctx => {
      const y = cell.h - 3 * S;
      ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
      drawStill(design, S, { skin, paint, view }, Math.round(cell.w / 2), y);
    });
    if (!k) caption(sheet.ctx, cell, label);
  })));
  return sheet;
}

// Everyone standing, by group, at the same scale.
function lineupSheet(designs) {
  const list = Object.values(designs), S = 3, cols = 8;
  const W = Math.max(...list.map(d => sizeOf(d).w)) + 8, H = Math.max(...list.map(d => sizeOf(d).h)) + 12;
  return stillSheet({
    file: 'everyone.png', group: 'Everyone', title: 'Everyone', about: 'Every companion standing, at the same scale, in the order of companions/index.json.',
    S, cols, w: W, h: H, items: list.map(d => [d.name, (x, y) => drawStill(d, S, {}, x, y)]),
  });
}

// Every parachute pattern in every color, on Clawd. 'Match' is the color of the companion's skin.
// Patterns with colors of their own (rainbow) are shown once.
function parachutesSheet(designs) {
  const S = 3, design = designs.clawd, colors = ['match', ...skinsFor(design).filter(k => k !== 'original')];
  const patterns = Object.keys(CHUTE_PATTERNS);
  const ownColors = p => !chutePixels(1, -2, [-6, 0], [5, 0], p).canopy.some(([, , tag]) => tag[0] === '@');
  const sheet = makeSheet({
    file: 'parachutes.png', group: 'Skins and props', title: 'Parachutes',
    about: 'Each companion picks a color and a pattern for its parachute. "Match" (the default) takes the color of its skin. Shown on Clawd.',
    rows: patterns.length, cols: colors.length, cellW: 30 * S, cellH: 30 * S, rowLabels: patterns.map(p => CHUTE_PATTERNS[p]),
  });
  env.S = S;
  patterns.forEach((pattern, r) => (ownColors(pattern) ? ['match'] : colors).forEach((color, c) => {
    const cell = sheet.open(r, c);
    inCell(sheet.ctx, cell, ctx => {
      const y = cell.h - 3 * S;
      ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
      drawStill(design, S, { chute: 1, parachute: { color, pattern }, pose: { armL: 'up', armR: 'up' } }, Math.round(cell.w / 2), y);
    });
    caption(sheet.ctx, cell, color === 'match' ? 'Match' : lookFor(design, color).label);
  }));
  return sheet;
}

function propsSheet() {
  const S = 5, at = STILL_AT, b = (px, x, y, s = S) => blit(px, x, y, s, at, null);
  const items = [
    ['deck chair', (x, y) => b(chairPixels(), x, y)],
    ['bed', (x, y) => { b(bedBackPixels(), x, y); b(blanketPixels(true), x, y); }],
    ['speaker', (x, y) => b(speakerPixels(0, false), x, y)],
    ['speaker, playing', (x, y) => b(speakerPixels(1, true), x, y)],
    ['light stand', (x, y) => b(standPixels(0, 0), x, y)],
    ['light stand, lit', (x, y) => b(standPixels(1, 2), x, y)],
    ['wormhole', (x, y) => b(wormholePixels(9, 13, 1, at, 3), x, y)],
    ['sky window', (x, y) => drawWindow({ x, y, s: S, w: 18, h: 17, hue: '#4A86E8', sky: 'day', seed: 3, disc: true, front: true, wide: 1, barAt: 0, dropAt: 0 }, at)],
    ['grappling hook', (x, y) => {
      const gx = x - 11 * S, gy = y - 10 * S, [mc, mr] = HOOK_GUN.muzzle, n = 13;
      b(HOOK_GUN.art, gx, gy);
      b(Array.from({ length: n }, (_, i) => [mc + i, mr, ROPE[(i >> 1) % 2]]), gx, gy);
      b(HOOK.art, gx + (mc + n - HOOK.ring[0]) * S, gy + mr * S);
    }],
    ['sandcastle (home)', (x, y) => b(castlePixels(), x - 12 * S, y)],
    ['thrown file', (x, y) => b(FILE, x - S, y - 3 * S)],
    ['held items', (x, y) => Object.values(ITEMS).forEach((art, i) => b(art, x + (-12 + (i % 4) * 8) * S, y - (2 + Math.floor(i / 4) * 8) * S))],
    ['heart, z, bang, notes', (x, y) => {
      b(HEART, x - 13 * S, y - 6 * S); b(ZED, x - 5 * S, y - 6 * S); b(BANG, x + 2 * S, y - 7 * S);
      NOTES.forEach((art, i) => b(art.map(([c, r]) => [c, r, PARTY_COLORS[i]]), x + (5 + i * 6) * S, y - 6 * S));
    }],
    ['thought bubble', (x, y) => b(thinkPixels(at, -2), x, y)],
  ];
  return stillSheet({ file: 'props.png', group: 'Skins and props', title: 'Props', about: 'Everything the companions pull out or put into the world.', S, cols: 6, w: 34, h: 30, items });
}

// Two figures as somebody colors them in the pixel editor: a thin arm beside a claw that is longer, wider and starts higher, and
// one with a single arm. Each arm turns at its own shoulder, and from the side each is seen when its own side is.
const ARMED = [
  ['two arms', { P: '#8f6fd6', K: '#1b2a40', C: '#f2a33a', D: '#c9741d' }, [
    '.....PPPPPPPP......', '....PPPPPPPPPP.....', '....PPPPPPPPPPCCCC.', '....PPKPPPPKPPCCCC.', '....PPKPPPPKPPCCCC.', '...CPPPPPPPPPPCCCC.', '...CPPPPPPPPPPCCCC.', '...DPPPPPPPPPPDDDD.', '....PPPPPPPPPPD..D.', '.....PP....PP......', '.....PP....PP......',
  ], { eyes: [[6, 3, 6, 4], [11, 3, 11, 4]], legs: [[5, 9, 6, 10], [11, 9, 12, 10]], arms: [[3, 5, 3, 7], [14, 2, 17, 8]] }],
  ['one arm', { P: '#2f9e8f', K: '#1b2a40', C: '#f6d365' }, [
    '....PPPPPPPP....', '...PPPPPPPPPP...', '...PPPPPPPPPP...', '...PPKPPPPKPP...', '...PPKPPPPKPP...', '...PPPPPPPPPPCC.', '...PPPPPPPPPPCC.', '...PPPPPPPPPPCC.', '...PPPPPPPPPP...', '....PP....PP....', '....PP....PP....',
  ], { eyes: [[5, 3, 5, 4], [10, 3, 10, 4]], legs: [[4, 9, 5, 10], [10, 9, 11, 10]], arms: [[13, 5, 14, 7]] }],
];
function armsSheet() {
  const S = 5, painted = boxes => ({ how: 'painted', boxes }), poses = [
    ['standing', {}], ['turned right', { view: 'side', face: 1 }], ['turned left', { view: 'side', face: -1 }], ['arms up', { pose: { armL: 'up', armR: 'up' } }], ['arms out', { pose: { armL: 'reach', armR: 'reach' } }], ['walking', { view: 'side', face: 1, pose: { legs: 'walkB' } }],
  ];
  const items = ARMED.flatMap(([name, colors, art, { eyes, legs, arms }]) => {
    const { design } = build({ plan: 'free', by: 1, kind: 'legs', colors, picks: {}, side: { from: 'front' }, front: { art, eyes: painted(eyes), legs: painted(legs), arms: painted(arms), hanging: { how: 'none' } } });
    const one = applyPlan({ id: 'made', name, ...design });
    return poses.map(([pose, o]) => [`${name}, ${pose}`, (x, y) => drawStill(one, S, o, x, y)]);
  });
  return stillSheet({ file: 'arms.png', group: 'Skins and props', title: 'Each arm its own', about: 'Two figures colored in the pixel editor: a thin arm beside a claw, and one with a single arm. From the side each arm is seen when its own side is.', S, cols: poses.length, w: 32, h: 28, items });
}

// Every pest up close, a row each, over 1.4 seconds: each bug and each glitch color scheme. The bugs walk in the middle frames; the last frame is a hit.
function pestsSheet() {
  const S = 6, frames = 8, ms = 1400, W = 22, H = 14;
  const rows = [...Object.entries(BUG_LOOKS).map(([k, l]) => ['bug', k, `Bug:\n${l.label}`]),
    ...Object.entries(GLITCH_SCHEMES).map(([k, l]) => ['glitch', k, `Glitch:\n${l.label}`])];
  const sheet = makeSheet({
    file: 'pests.png', group: 'Skins and props', title: 'Pests',
    about: 'What turns up for the companions to deal with, up close over 1.4 seconds: bugs (common) and glitches (rare, a color scheme of their own each time). The bugs walk in the middle frames; the last frame is a hit.',
    rows: rows.length, cols: frames, cellW: W * S, cellH: H * S, rowLabels: rows.map(([, , label]) => label),
  });
  env.S = S;
  rows.forEach(([type, look], r) => {
    const pest = makePest(type, { s: S, face: -1, look, seed: r + 1 });
    for (let i = 0; i < frames; i++) {
      const cell = sheet.open(r, i), at = STILL_AT + (i * ms) / frames;
      inCell(sheet.ctx, cell, ctx => {
        const y = cell.h - 3 * S;
        ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
        Object.assign(pest, { x: Math.round(cell.w / 2) - (type === 'bug' && i >= 3 && i <= 5 ? (i - 2) * S : 0), y, hit: i === frames - 1 ? 1 : 0 });
        pest.draw(at);
      });
      drawText(sheet.ctx, `${((at - STILL_AT) / 1000).toFixed(2)}s`, cell.x + 5, cell.y + 5, SMALL, MUTED);
    }
  });
  return sheet;
}

// Snow on a little desktop of its own: windows as { name: [left, top, right, bottom] } in units, the last one in front (c is a dark one), and who stands where. The
// real weather runs through each scene from the start of a shower; `scene` moves its time on, changes its windows, lets somebody walk and shows a moment of it.
const SNOWY = { S: 3, w: 210, h: 104, floor: 97, sky: '#3A4A6E', desk: '#262B3A', window: ['#F4F1EC', '#DAD5CD'], dark: ['#1E1F24', '#2C2D33'] };
function weatherSheet(designs) {
  const { S, w, h } = SNOWY, SECOND = 1000, MINUTE = 60 * SECOND, A = [14, 40, 96, 88], B = [120, 30, 196, 80], both = { a: A, b: B };
  const scenes = [
    ['at the start', both, async o => { await o.play(3 * SECOND); }],
    ['after 20 seconds', both, async o => { await o.pass(20 * SECOND); }],
    ['after a minute', both, async o => { await o.pass(MINUTE); }],
    ['the bottom of the screen without snow', both, async o => { o.bottom(false); await o.pass(4.9 * MINUTE); }],
    ['full', both, async o => { await o.pass(4.9 * MINUTE); }],
    ['a window in front', both, async o => { await o.pass(4.9 * MINUTE); o.windows = { ...both, c: [74, 14, 150, 70] }; await o.play(100); }],
    ['a maximized window: nothing to see of it, so no flakes', { c: [0, 0, w, 97] }, async o => { await o.pass(4.9 * MINUTE); }],
    ['half melted', both, async o => { await o.pass(54 * MINUTE); }],
    ['a window is dragged', both, async o => { await o.pass(4.9 * MINUTE); for (let i = 1; i <= 8; i++) { o.windows = { a: A.map((v, k) => v + (k % 2 ? 0.5 : 2) * i), b: B }; await o.play(33); } }],
    ['a window was closed', both, async o => { await o.pass(4.9 * MINUTE); o.windows = { b: B }; await o.play(580); }],
  ];
  const sheet = makeSheet({ file: 'weather-snow.png', group: 'Weather', title: 'Snow', rows: scenes.length / 2, cols: 2, cellW: w * S, cellH: h * S,
    about: 'A shower of five minutes: flakes, a thin layer where they come down, then soft hills, other ones on every window, and what falls off when a window moves or closes. At the bottom of the screen snow lies only where that is switched on.' });
  return scenes.reduce((before, [label, windows, scene], i) => before.then(async () => {
    const cell = sheet.open(Math.floor(i / 2), i % 2);
    await snowScene(designs, `weather-snow:${label}`, windows, [['snowman', 'a', 26], ['fox', 'b', 52], ['clawd', 'floor', 108]], async o => { await scene(o); inCell(sheet.ctx, cell, o.show); });
    drawText(sheet.ctx, label, cell.x + 5, cell.y + 5, SMALL, '#FFFFFF');
  }), Promise.resolve()).then(() => sheet);
}
// An ordinary shower beside a big snowfall, in the middle of each: on a light wallpaper and on a dark one, with a window without room for snow that somebody reads, light and dark.
async function snowfallsSheet(designs) {
  const S = 4, w = 240, h = 136, SECOND = 1000, windows = { page: [0, 0, 104, 129], b: [124, 62, 176, 100] };
  const looks = [['A light\nwallpaper', { sky: '#C9D6E2', desk: '#AEBCCB', window: ['#FFFFFF', '#E4E6EA'], ink: '#33363D' }], ['A dark\none', { sky: '#232B40', desk: '#171B28', window: ['#1E1F24', '#2C2D33'], ink: '#C8CAD0' }]];
  const falls = [['An ordinary shower', 0], ['A big snowfall', 100]];                        // (asked for so many ms after noon: it goes by the moment)
  const sheet = makeSheet({ file: 'weather-snowfalls.png', group: 'Weather', title: 'A big snowfall', rows: looks.length, cols: falls.length, cellW: w * S, cellH: h * S, rowLabels: looks.map(([label]) => label),
    about: 'One shower in six is a big snowfall: more flakes come down, faster, and gusts of wind blow through them, one after the other. Few fall in front of a window that somebody reads. What lies there comes sooner, but gets no higher than ever.' });
  for (const [r, [, look]] of looks.entries()) for (const [c, [label, started]] of falls.entries()) await snowScene(designs, `snowfalls:${r}:${label}`, windows, [['fox', 'b', 26], ['clawd', 'floor', 204]], async o => {
    // (In steps after each of which the flakes are all over the page anew: what swells slowly is there then.)
    await o.play(150 * SECOND, 2500); await o.play(3 * SECOND);
    const cell = sheet.open(r, c);
    inCell(sheet.ctx, cell, o.show);
    drawText(sheet.ctx, label, cell.x + 5, cell.y + 8, SMALL, look.ink);
  }, { ...SNOWY, ...look, dark: look.window, S, w, h, floor: 129, started });
  return sheet;
}
// What a person chooses who wants a lot of it: more snow now, press after press, on two windows and in front of one as wide as the screen; and how fast it piles up by itself.
async function snowMoreSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 132, h: 80, floor: 73 }, SECOND = 1000, two = { a: [8, 30, 74, 48], b: [88, 26, 124, 44] }, wide = { a: [0, 30, desk.w, 58] }, first = 10 * SECOND, lasts = [20, 40, 60, 120, 180, 300];
  const presses = [['as it began', 0, 0], ['a press, after half a second', 1, 500], ['after two', 1, 1500], ['three presses', 3, 2000], ['eight presses', 8, 2000], ['forty', 40, 2000]];
  const rows = [['More snow\nnow', two, {}, 'fox', 'b', 18], ['A window as\nwide as the\nscreen', wide, {}, 'clawd', 'a', 62], ['Slowly', two, { piles: 'slowly' }, 'fox', 'b', 18], ['Fast', two, { piles: 'fast' }, 'fox', 'b', 18]];
  const sheet = makeSheet({ file: 'weather-snow-more.png', group: 'Weather', title: 'A lot of snow', rows: rows.length, cols: presses.length, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: rows.map(([label]) => label),
    about: 'More snow now brings as much at once as falls in two minutes, as often as somebody asks: the hills get higher for it than by themselves, up to a point, and what there is no more room for slides over the ends. Where snow lies at the bottom of the screen it comes in front of windows, too, that catch what falls. How fast it piles up by itself is a choice, slowly or fast: with as many flakes, that bring three times as much.' });
  for (const [r, [label, windows, choice, id, on, x]] of rows.entries()) await snowScene(designs, `snow-more:${choice.piles ? 'by itself' : label}`, windows, [[id, on, x]], async o => {
    const shows = (c, said) => { const cell = sheet.open(r, c); inCell(sheet.ctx, cell, o.show); drawText(sheet.ctx, said, cell.x + 5, cell.y + 5, SMALL, '#FFFFFF'); };
    if (choice.piles) { o.choose(choice); for (const [c, s] of lasts.entries()) { await o.pass((s - (lasts[c - 1] ?? 0) - 1) * SECOND); await o.play(SECOND); shows(c, s < 60 ? `after ${s} seconds` : s > 60 ? `after ${s / 60} minutes` : 'after a minute'); } }
    else { await o.play(first); for (const [c, [said, more, ms]] of presses.entries()) { if (more) o.choose({ more }); await o.play(ms); shows(c, said); } }
  }, desk);
  return sheet;
}
// What lies behind a window in front, as that goes: after the shower, and in the middle of one.
async function snowCoveredSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 156, h: 66, floor: 70 }, SECOND = 1000, MINUTE = 60 * SECOND, a = [8, 32, 148, 62], c = [58, 0, 104, 52], rows = [['After the\nshower', 6 * MINUTE], ['While it\nsnows', 2.5 * MINUTE]], cols = ['a window in front', 'it is closed', 'two minutes later'];
  const sheet = makeSheet({ file: 'weather-snow-covered.png', group: 'Weather', title: 'Snow behind a window', rows: rows.length, cols: cols.length, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: rows.map(([label]) => label),
    about: 'Behind a window in front no snow comes to lie. Under a dry sky it stays that way when that window is gone: the snow beside it stays where it is, and no more grows. While it snows the bare place fills up slowly.' });
  for (const [r, [label, ms]] of rows.entries()) await snowScene(designs, `snow-covered:${label}`, { a, c }, [['fox', 'a', 122]], async o => {
    const shows = k => { const cell = sheet.open(r, k); inCell(sheet.ctx, cell, o.show); drawText(sheet.ctx, cols[k], cell.x + 5, cell.y + 5, SMALL, '#FFFFFF'); };
    await o.pass(ms); await o.play(20 * SECOND); shows(0);
    o.windows = { a }; await o.play(100); shows(1);
    await o.pass(2 * MINUTE); shows(2);
  }, desk);
  return sheet;
}
// The trails that walkers leave in it: on a window and on the floor, a small one, a huge one, one that has no feet and one that floats.
async function footprintsSheet(designs) {
  const desk = { ...SNOWY, S: 4, w: 118, h: 42, floor: 36, ground: true }, onWindow = { ...desk, floor: 60, ground: false }, from = 17, to = 101, frames = 4;
  const rows = [['Fox, on\na window', 'fox', 'a'], ['Clawd', 'clawd'], ['Zeus, tiny', 'zeus', 'floor', -2], ['Zeus, huge', 'zeus', 'floor', 2], ['Snowman:\na groove', 'snowman'], ['Mallow\nfloats', 'ghost']];
  const sheet = makeSheet({ file: 'weather-footprints.png', group: 'Weather', title: 'Footprints', rows: rows.length, cols: frames, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: rows.map(([label]) => label),
    about: 'Whoever walks through lying snow leaves small dents where its feet come down, as far apart as it is big. One without feet leaves a shallow groove, one that floats nothing.' });
  for (const [r, [label, id, on = 'floor', size = 0]] of rows.entries()) {
    await snowScene(designs, `footprints:${label}`, on === 'a' ? { a: [3, 34, desk.w - 3, 58] } : {}, [[id, on, on === 'a' ? from - 3 : from, size]], async o => {
      await o.pass(6 * 60 * 1000); await o.play(20 * 1000);      // (until its last flakes are down)
      const walk = o.walk(id, to);
      for (let k = 0; k < frames; k++) { while (!walk.over && walk.done() < k / (frames - 1)) await o.play(33); if (k === frames - 1) await o.play(500); inCell(sheet.ctx, sheet.open(r, k), o.show); }
    }, on === 'a' ? onWindow : desk);
  }
  return sheet;
}
// How the snow comes to lie on whoever keeps still, and what becomes of it when that one sets off.
async function snowCapsSheet(designs) {
  const desk = { ...SNOWY, S: 4, w: 62, h: 46, floor: 40, ground: true, effects: true, still: true }, comes = [21, 25, 34, 110], goes = [60, 200, 330, 530];
  const rows = [['Bit', 'bit'], ['Zeus', 'zeus'], ['Slonik', 'slonik'], ['Fox', 'fox'], ['A snail', 'snail'], ['Moby Dock', 'docker']];
  const sheet = makeSheet({ file: 'weather-snow-caps.png', group: 'Weather', title: 'Snow on those that keep still', rows: rows.length, cols: comes.length + goes.length, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: rows.map(([label]) => label),
    about: 'On whoever stands, sits or sleeps in one place while it snows, the snow comes to lie before half a minute is over, column by column, and a second row after a minute more. As soon as that one sets off it falls and stays behind.' });
  for (const [r, [label, id]] of rows.entries()) {
    await snowScene(designs, `snow-caps:${label}`, {}, [[id, 'floor', 26]], async o => {
      o.stands(id);
      for (const [k, s] of comes.entries()) { await o.pass((s - (comes[k - 1] ?? 0)) * 1000); inCell(sheet.ctx, sheet.open(r, k), o.show); }
      o.walk(id, 60);
      for (const [k, ms] of goes.entries()) { await o.play(ms - (goes[k - 1] ?? 0), 16); inCell(sheet.ctx, sheet.open(r, comes.length + k), o.show); }
    }, desk);
  }
  return sheet;
}
// The snowball for the person: how some hold it out beside the pointer, and what becomes of one that is taken.
const HOLDERS = [['Clawd', 'clawd'], ['Bit has\nno hands', 'bit'], ['Zeus, huge', 'zeus', 2], ['Tux, tiny', 'tux', -2], ['Mallow\nfloats', 'ghost'], ['Slonik', 'slonik'], ['A snail', 'snail']];
async function snowballOfferSheet(designs) {
  const desk = { ...SNOWY, S: 4, w: 74, h: 50, floor: 44, ground: true, ball: true }, at = [0.35, 1, 1.25, 1.7, 3, 5];
  const sheet = makeSheet({ file: 'weather-snowball.png', group: 'Weather', title: 'A snowball for the person', rows: HOLDERS.length, cols: at.length, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: HOLDERS.map(([label]) => label),
    about: 'Where snow lies, a companion scoops some up and holds the ball out beside the pointer. One without hands pushes it together beside its feet. If nobody takes it, it does something else with it: the next pictures.' });
  for (const [r, [label, id, size = 0]] of HOLDERS.entries()) {
    await snowScene(designs, `snowball:${label}`, {}, [[id, 'floor', 30, size]], async o => {
      await o.pass(100 * 1000);                             // (they have caught their flakes by then)
      o.point(62, 20);
      const from = await o.asks(id);
      for (const [k, s] of at.entries()) { while (o.now() - from < s * 1000) await o.play(16, 16); inCell(sheet.ctx, sheet.open(r, k), o.show); }
    }, desk);
  }
  return sheet;
}
// What tells somebody that they can throw it, on a page as wide as a phone, wherever whoever holds it out stands: [label, id, size].
const TELLERS = [['Clawd', 'clawd'], ['Chromie', 'chrome'], ['Tux, tiny', 'tux', -1], ['Zeus, huge', 'zeus', 2], ['Moby Dock', 'docker']];
const TELLS = [[66, 60, 40], [12, 60, 40], [118, 60, 40], [66, 22, 18], [16, 22, 60], [116, 22, 60]];      // where it stands, on what height, and to which side of it the pointer is
async function snowHintSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 131, h: 70, floor: 66, ball: true }, { S } = desk;
  const sheet = makeSheet({ file: 'weather-snow-hint.png', group: 'Weather', title: 'Throw it!', rows: TELLERS.length, cols: TELLS.length, cellW: desk.w * S, cellH: desk.h * S, rowLabels: TELLERS.map(([label]) => label),
    about: 'With the first snowball of all somebody says what it is for. The bubble is large enough to read on every screen, stays on the page and covers neither the ball nor whoever holds it, also at the side of the page or right under its top.' });
  for (const [r, [label, id, size = 0]] of TELLERS.entries()) for (const [c, [x, y, off]] of TELLS.entries()) {
    await snowScene(designs, `snow-hint:${label}:${c}`, { a: [0, y, 131, 64] }, [[id, 'a', x, size]], async o => {
      await o.pass(100 * 1000);
      o.point(x > 66 ? x - off : x + off, y - 14);
      await o.asks(id);
      for (let k = 0; !hooks.weather.ball()?.offer?.ready; k++) { if (k > 600) throw new Error(`${label} holds none out at ${x}, ${y}`); await o.play(16, 16); }
      await o.play(700, 16);
      inCell(sheet.ctx, sheet.open(r, c), o.show);
    }, desk);
  }
  return sheet;
}
async function snowballThrowSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 128, h: 100, floor: 94, ball: true }, rolls = 8, flies = 8;
  const sheet = makeSheet({ file: 'weather-snowball-thrown.png', group: 'Weather', title: 'Rolled and thrown', rows: 5, cols: 4, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: ['Out of\na hill', 'Rolled', '', 'Thrown', ''],
    about: 'Whoever presses into a hill of snow and drags has a ball under the pointer at once. Dragged through the snow it takes what lies there, turns and grows. Let go it flies the way the hand moved, and where it comes down it bursts and leaves some of its snow.' });
  await snowScene(designs, 'snowball-pressed', { a: [6, 56, 122, 88] }, [], async o => {
    await o.pass(5 * 60 * 1000); await o.play(1200, 16);
    const top = o.top();
    for (const [k, [x, y, ms]] of [[top - 9, 53, 0], [top - 7, 53, 120], [top + 5, 53, 500], [top + 20, 52, 600]].entries()) {
      if (!k) o.press(x, y); else await o.moves(x, y, ms);
      inCell(sheet.ctx, sheet.open(0, k), o.show);
    }
  }, desk);
  await snowScene(designs, 'snowball-thrown', { a: [6, 56, 122, 88] }, [['clawd', 'a', 10]], async o => {
    await o.pass(4 * 60 * 1000);
    await o.lies();
    o.grab();
    await o.moves(22, 40, 300); await o.moves(22, 48, 160);
    for (let k = 0; k < rolls; k++) { if (k) await o.moves(22 + 11 * k, 50, 260); await o.play(32, 16); inCell(sheet.ctx, sheet.open(1 + (k >> 2), k % 4), o.show); }
    await o.moves(100, 18, 400); await o.moves(20, 20, 600); await o.play(100, 16);
    await o.moves(27, 16, 80);
    o.drop();
    for (let k = 0; k < flies; k++) { inCell(sheet.ctx, sheet.open(3 + (k >> 2), k % 4), o.show); await o.play(112, 16); }
  }, desk);
  return sheet;
}
// What else there is to play with: a ball rubbed together with the pointer, one that bursts beside its tip, somebody going up into the snow, and somebody whose snow is gone as it bends down for it.
async function snowPlaySheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 128, h: 84, floor: 78, ball: true, sparks: true }, { S } = desk, cols = 8, high = 46, windows = { a: [6, high, 122, 74] }, ball = () => hooks.weather.ball(), flies = () => [...props].find(o => o.kind === 'snowball' && !o.held);
  const rows = ['Rubbed\ntogether', 'Beside the\npointer\'s tip', 'Goes up\ninto it', 'No snow\nthere any\nmore'];
  const sheet = makeSheet({ file: 'weather-snow-play.png', group: 'Weather', title: 'To play with in the snow', rows: rows.length, cols, cellW: desk.w * S, cellH: desk.h * S, rowLabels: rows,
    about: 'Rubbing the pointer to and fro through the snow rolls a ball together. A companion lets one burst beside the tip of a pointer that rests not far away. Whoever stands where no snow lies goes up into it to play, and one whose snow is gone as it bends down has no ball.' });
  const row = (r, standing, scene) => snowScene(designs, `snow-play:${r}`, windows, standing, async o => {
    let c = 0;
    await scene(o, () => inCell(sheet.ctx, sheet.open(r, c++), o.show), async (what, there) => { for (const until = o.now() + 12000; !there();) { if (o.now() > until) throw new Error(`snow-play: never ${what}`); await o.play(16, 16); } });
  }, { ...desk, balls: r > 0 });      // (nobody makes the first one before it is wanted)
  await row(0, [['clawd', 'floor', 20]], async (o, show, until) => {
    await o.pass(80 * 1000);                              // (thin still: nobody rubs where there is a hill to press into)
    o.leave(); o.withBall();
    o.point(60, 20); await o.play(1200, 16);
    await o.moves(44, high - 2, 300);
    await o.moves(66, high - 2, 260); show();
    await o.moves(46, high - 2, 260); show();
    await o.moves(66, high - 2, 260); await o.moves(56, high - 2, 130); show();
    await until('a ball', ball); await o.play(160, 16); show();
    await until('it lies there', () => ball()?.state === 'lying'); await o.play(32, 16); show();
    await o.moves(56, 20, 300);
    o.grab(); await o.moves(ball().x / S, ball().y / S - 2, 120); show();
    await o.moves(100, high - 4, 700); show();
    await o.moves(84, 16, 500); show();
  });
  for (const [r, at, moments] of [
    [1, [100, 24], [[() => true, 300], [() => [...props].some(o => o.kind === 'glint'), 200], [() => [...props].some(o => o.kind === 'snowball'), 100], [flies, 32], [flies, 200], [() => !flies(), 32], [() => true, 100], [() => true, 160]]],
  ]) await row(r, [['clawd', 'a', 18]], async (o, show, until) => {
    await o.pass(100 * 1000);
    await o.lies();                                       // (that was the first one)
    const me = o.stands('clawd');
    o.point(at[0] + 30, at[1]); await o.play(200, 16); await o.moves(...at, 400);
    let script = null;
    await until('something for the pointer', () => (script = hooks.weather.notice(me)));
    o.plays(me, script);
    for (const [there, more] of moments) { await until(`that, ${there}`, there); await o.play(more, 16); show(); }
  });
  await row(2, [['clawd', 'floor', 30]], async (o, show) => {
    o.bottom(false);
    await o.pass(100 * 1000);
    const me = o.stands('clawd'), from = o.now();
    o.plays(me, hooks.weather.things(me)[0][2]);
    for (const s of [0.3, 0.8, 1.2, 1.6, 2.4, 3.2, 4, 5]) { while (o.now() - from < s * 1000) await o.play(16, 16); show(); }
  });
  await row(3, [['chrome', 'a', 40]], async (o, show) => {
    await o.pass(100 * 1000);
    const me = o.stands('chrome');
    show();
    await o.asks('chrome');
    await o.play(60, 16); show();
    for (let x = 14 * S; x < 80 * S; x += S) hooks.weather.take(me.anchor.ledge, x, 20);
    for (const ms of [140, 200, 300, 400, 500, 600]) { await o.play(ms, 16); show(); }
  });
  return sheet;
}
// What a Show me for the snow looks like where none lies, at the bottom of the screen with snow switched off there: [label, who, what somebody chose]. The snow comes down at once, very fast, they do it, and the snow is gone again.
const SHOWN = [['Mallow\nfloats', ['ghost']], ['Clawd', ['clawd']], ['The dog\'s\nown way', ['dog']], ['Tux\'s', ['tux']], ['A fight', ['ghost', 'clawd'], 'fight'], ['A snowman', ['ghost'], 'snowman']];
async function snowShownSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 110, h: 60, floor: 54, effects: true, sparks: true }, times = [0, 0.3, 0.6, 0.9, 1.2, 1.7], cols = times.length + 6;
  const sheet = makeSheet({ file: 'weather-snow-shown.png', group: 'Weather', title: 'Show me in the snow, where none lies', rows: SHOWN.length, cols, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: SHOWN.map(([label]) => label),
    about: 'Asked to show what it does in the snow, somebody needs some. Where too little lies a lot of it comes down there at once, very fast, for as long as the play takes. The last two pictures are from just after it.' });
  for (const [r, [, who, what = null]] of SHOWN.entries()) {
    // Once to see how long it takes, and again for the pictures.
    let whole = null;
    for (const shown of [false, true]) await snowScene(designs, `snow-shown:${r}`, {}, who.map((id, i) => [id, 'floor', desk.w / 2 + (who.length > 1 ? 24 * (i ? 1 : -1) : what ? -20 : 0)]), async o => {
      o.bottom(false);
      await o.play(300, 16);
      const all = who.map((id, i) => o.stands(id, !i)), from = o.now();
      let over = false, fought = false;
      const until = async done => { while (!done()) { if (o.now() - from > 3 * LONGEST) throw new Error(`snow-shown ${r}: never ends`); await o.play(16, 16); if (fighters()) fought = true; else if (fought) ends(); } };
      const ends = () => { if (!over) { over = true; whole ??= (o.now() - from) / 1000; for (const me of all) startRun(me); } };      // (as the runtime does: what they do next)
      o.plays(all[0], async g => { await playInSnow(g, undefined, { friend: all[1] ?? null, what, tells: () => {} }); if (!all[1]) ends(); });
      if (!shown) { await until(() => over); return; }
      for (const [c, s] of [...times, ...[0.35, 0.6, 0.8, 0.97].map(part => Math.max(times.at(-1), whole * part)), whole + 0.3, whole + 1.5].entries()) {
        await until(() => o.now() - from >= s * 1000);
        const cell = sheet.open(r, c);
        inCell(sheet.ctx, cell, o.show);
        drawText(sheet.ctx, `${s.toFixed(1)}s`, cell.x + 5, cell.y + 5, SMALL, '#FFFFFF');
      }
    }, desk);
  }
  return sheet;
}
// One thrown at the pointer, from the first look at it to the laugh, by every kind of body: [label, id, size, where the pointer rests, where it goes on to while the ball is in the air].
const TEASERS = [['Clawd', 'clawd', 0, [84, 22]], ['Chromie', 'chrome', 0, [86, 40]], ['Bit has\nno hands', 'bit', 0, [82, 24]], ['Mallow\nfloats', 'ghost', 0, [86, 18]], ['Moby Dock', 'docker', 0, [90, 30]], ['Tux, tiny', 'tux', -2, [74, 40]], ['Clippy', 'clippy', 0, [84, 26]],
  ['The pointer\nmoves on:\nmissed', 'clawd', 0, [76, 26], [92, 40]], ['And by one\nwithout\nhands', 'snail', 0, [76, 26], [92, 14]]];
async function snowTeasesSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 104, h: 66, floor: 60, ground: true, ball: true, balls: true, sparks: true }, { S } = desk, { teases, offers } = SNOW_WEATHER;
  const ball = () => [...props].find(o => o.kind === 'snowball'), flies = () => !!ball() && !ball().held, long = (from, to) => clamp(Math.hypot(to[0] - from.x / S, to[1] - from.y / S) * 7, ...teases.flies);
  const cols = 14, sheet = makeSheet({ file: 'weather-snow-teases.png', group: 'Weather', title: 'Throws one at the pointer', rows: TEASERS.length, cols, cellW: desk.w * S, cellH: desk.h * S, rowLabels: TEASERS.map(([label]) => label),
    about: 'A few times in a snowfall somebody throws a snowball at a pointer that rests. It has its eyes on it from the first moment on, winds up towards it, and the ball bursts right beside the tip, on its own side of it, and slides down there. Then it laughs at it. A pointer that moved on meanwhile was missed: oh well.' });
  // (Nobody has a ball for the pointer that lies there.)
  const had = { ...offers };
  offers.deep = Infinity;
  try { for (const [r, [label, id, size, at, on]] of TEASERS.entries()) {
    await snowScene(designs, `snow-teases:${label}`, {}, [[id, 'floor', 22, size]], async o => {
      const until = async (what, there) => { for (const end = o.now() + 12000; !there();) { if (o.now() > end) throw new Error(`${label}: never ${what}`); await o.play(16, 16); } };
      await o.pass(100 * 1000);
      const me = o.stands(id);
      // (Enough to make one of on both sides of everybody.)
      for (let x = 8; x <= 36; x++) hooks.weather.put(me.anchor.ledge, x * S, 1.4 - hooks.weather.depthAt(me.anchor.ledge, x * S));
      o.point(at[0] + 14, at[1]); await o.play(200, 16); await o.moves(...at, 400);
      let script = null, c = 0;
      await until('something for the pointer', () => (script = hooks.weather.notice(me)));
      const shows = async ms => { if (ms) await o.play(ms, 16); inCell(sheet.ctx, sheet.open(r, c++), o.show); };
      o.plays(me, script);
      await shows(120); await shows(260);
      await until('a ball', ball); await shows(240);
      await until('it winds up', () => Math.abs(me.rot) >= teases.leans * 0.5); await shows(0);
      await until('all of it', () => Math.abs(me.rot) >= teases.leans * 0.99); await shows(60);
      await until('it throws', flies);
      const ms = long(ball(), at);
      await shows(ms * 0.2);
      if (on) await o.moves(...on, ms * 0.35);
      await shows(on ? 0 : ms * 0.35);
      await until('it is there', () => !flies()); await shows(0); await shows(110); await shows(160); await shows(180); await shows(260); await shows(300); await shows(360);
    }, desk);
  } } finally { Object.assign(offers, had); }
  return sheet;
}
// One held out that nobody takes, and what whoever made it does with it, by every kind of body: [label, id, size].
const GIVERS = [['Clawd', 'clawd'], ['Chromie', 'chrome'], ['Bit has\nno hands', 'bit'], ['Mallow\nfloats', 'ghost'], ['Moby Dock', 'docker'], ['Tux, tiny', 'tux', -2]];
const GIFTS = {
  thrown: { title: 'Nobody took it: at somebody', about: 'Nobody took the ball it held out. One more look, a sigh, and then an idea: it throws it at somebody else, who may well throw one back.' },
  man: { title: 'Nobody took it: a snowman', about: 'Nobody took the ball it held out, and nobody is there to throw it at. So it puts it down into the snow, pats it in and builds a snowman out of the heap.' },
  itself: { title: 'Nobody took it: on its own head', about: 'Nobody took the ball it held out, nobody is there, and there is no room for a snowman. Up it goes, and down on its own head. And with less motion it just crumbles.' },
};
async function giftSheet(designs, way) {
  const desk = { ...SNOWY, S: 3, w: 112, h: 72, floor: 66, ground: true, ball: true, balls: true, sparks: true }, { S } = desk, { endings: own, throws, snowman } = SNOW_WEATHER, cols = way === 'thrown' ? 15 : 14, rows = way === 'itself' ? [...GIVERS, ['Less\nmotion', 'clawd', 0, true], ['Less\nmotion,\nno hands', 'bit', 0, true]] : GIVERS;
  const sheet = makeSheet({ file: `weather-snow-gift-${way}.png`, group: 'Weather', ...GIFTS[way], rows: rows.length, cols, cellW: desk.w * S, cellH: desk.h * S, rowLabels: rows.map(([label]) => label) });
  const gift = () => [...props].find(o => o.gift), had = [throws.back, snowman.most], windows = way === 'thrown' ? { b: [70, 40, 108, 64] } : {};
  throws.back = 0;
  if (way === 'itself') snowman.most = 0;                // (nobody builds one here)
  try { for (const [r, [label, id, size = 0, still = false]] of rows.entries()) {
    await snowScene(designs, `snow-gift:${way}:${label}`, windows, [[id, 'floor', way === 'itself' ? 50 : 30, size], ...(way === 'thrown' ? [['cat', 'b', 22]] : [])], async o => {
      let c = 0;
      const until = async (what, there) => { for (const end = o.now() + 40000; !there();) { if (o.now() > end) throw new Error(`${way}, ${label}: never ${what}`); await o.play(16, 16); } };
      const shows = async ms => { if (ms) await o.play(ms, 16); inCell(sheet.ctx, sheet.open(r, c++), o.show); };
      await o.pass((way === 'man' ? 240 : 100) * 1000);
      if (way === 'thrown') o.stands('cat', false);
      const me = o.stands(id, way !== 'thrown');
      let script = null;
      await until('a ball for the person', () => (script = hooks.weather.notice(me)));
      o.plays(me, script);
      await until('holds it out', () => hooks.weather.ball()?.offer?.ready); await shows(700);
      if (still) holdIdle(true);
      await until('nobody takes it', gift); await shows(0);
      await shows(own.looks + own.sinks / 2); await shows(own.sinks);
      if (still) { for (const ms of [100, 200, 200, 200, 300, 400]) await shows(ms); holdIdle(false); return; }
      await until('has an idea', () => me.pose.eyes === 'wide'); await shows(60);
      await shows(own.idea + own.sees / 2);
      if (way === 'thrown') {
        await until('winds up', () => Math.abs(me.rot) >= own.leans * 0.98); await shows(40);
        await until('throws', () => gift()?.held === null); await shows(16);
        await shows(120); await until('is there', () => !gift()); await shows(0);
        for (const ms of [160, 300, 400, 700, 900]) await shows(ms);
      } else if (way === 'man') {
        const y = gift().y;
        await until('puts it down', () => gift().y > y + 1 || me.pose.eyes !== 'down'); await shows(own.puts / 2); await shows(own.puts / 2);
        await shows(own.pat); await until('is patted in', () => !gift()); await shows(100);
        for (const ms of [1500, 2500, 5000, 7000]) await shows(ms);
      } else {
        await until('throws it up', () => gift()?.held === false); await shows(0);
        await shows(160); await until('is down again', () => !gift()); await shows(0);
        for (const ms of [120, 400, 300, 300, 600]) await shows(ms);
      }
    }, desk);
  } } finally { [throws.back, snowman.most] = had; holdIdle(false); }
  return sheet;
}
// At each other: from where it stands in the snow at somebody somewhere else, and what comes of it.
const EACH = [
  ['Up to\na higher\nwindow', { a: [4, 62, 52, 80], b: [66, 30, 116, 80] }, ['clawd', 'a', 26], ['chrome', 'b', 26]],
  ['Down to\nthe ground', { a: [4, 34, 50, 80] }, ['ghost', 'a', 30], ['cat', 'floor', 92]],
  ['Bit has\nno hands', { b: [62, 44, 116, 80] }, ['bit', 'floor', 22], ['docker', 'b', 28]],
  ['Ahead of\none that\nwalks', { b: [40, 38, 117, 80] }, ['tux', 'floor', 24], ['duck', 'b', 60], { walks: 14 }],
  ['Gone in the\nmeantime:\nmissed', { b: [58, 46, 116, 80] }, ['bastet', 'floor', 24], ['elf', 'b', 20], { goes: true }],
  ['Now and\nthen a\nlarger one', { b: [66, 40, 116, 80] }, ['chrome', 'floor', 26], ['tux', 'b', 26], { middle: 1 }],
  ['And kicked', { b: [66, 40, 116, 80] }, ['capybara', 'floor', 26], ['clawd', 'b', 26], { middle: 1 }],
];
async function snowThrowsSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 120, h: 88, floor: 82, ground: true, ball: true, balls: true, sparks: true }, { S } = desk, { throws: own, offers } = SNOW_WEATHER, cols = 14, labels = [...EACH.map(([label]) => label), 'Three to\nand fro', 'Hit on bare\nground: no\nball'];
  const sheet = makeSheet({ file: 'weather-snow-throws.png', group: 'Weather', title: 'Throws at each other', rows: labels.length, cols, cellW: desk.w * S, cellH: desk.h * S, rowLabels: labels,
    about: 'Somebody who stands in the snow throws one at somebody else, in another window, higher or lower, or on its way past. The one it hits looks who that was, and every second time throws one back, if there is snow to be seen beside it. Whoever threw it laughs, and has nothing to do with it as soon as it is looked at. If it missed: oh well.' });
  const balls = () => [...props].filter(o => o.kind === 'snowball'), flying = () => balls().find(o => !o.held && Math.abs(o.owner.y - 1.5 * o.owner.s - o.y) > 3 * o.owner.s && Math.hypot(o.x - o.owner.x, o.y - o.owner.y) > 9 * o.owner.s);
  // (Nobody has a ball for the pointer, and there is none.)
  const had = [{ ...offers }, { ...own }];
  offers.deep = Infinity;
  const row = (r, label, windows, one, other, { walks = null, goes = false, middle = 0, back = 0, bare = null }, scene) => snowScene(designs, `snow-throws:${label}`, windows, [one, other], async o => {
    Object.assign(own, { middle, back, again: [0, 0], turns: 0 });
    let c = 0;
    const until = async (what, there) => { for (const end = o.now() + 20000; !there();) { if (o.now() > end) throw new Error(`${label}: never ${what}`); await o.play(16, 16); } };
    const shows = async ms => { if (ms) await o.play(ms, 16); inCell(sheet.ctx, sheet.open(r, c++), o.show); };
    await o.pass(100 * 1000);
    const me = o.stands(one[0]), it = o.stands(other[0], false), left = o.windows[other[1]]?.[0] ?? 0;
    if (bare) for (let x = bare[0]; x < bare[1]; x++) for (let k = 0; k < 12; k++) hooks.weather.take(it.anchor.ledge, x * S, 1);
    let script = null;
    await until('begins', () => { const next = hooks.weather.notice(me); if (next?.name === 'throwsOne') script = next; return script; });
    if (walks !== null) { o.walk(other[0], left + walks); await o.play(300, 16); }
    o.plays(me, script);
    await scene({ o, me, it, until, shows, leaves() { if (goes) o.goes(other[0]); } });
  }, desk);
  try {
    for (const [r, [label, windows, one, other, how = {}]] of EACH.entries()) await row(r, label, windows, one, other, how, async ({ me, it, until, shows, leaves }) => {
      await shows(160); await shows(260);
      await until('has a ball', () => balls().length); await shows(how.middle ? 1500 : 240);
      await until('winds up', () => Math.abs(me.rot) >= own.leans * 0.99 && Math.sign(me.rot) !== Math.sign(it.x - me.x)); await shows(60);
      await until('throws', flying); await shows(0); leaves();
      const from = Math.abs(flying().x - it.x);
      await until('comes near', () => !flying() || Math.abs(flying().x - it.x) < from * 0.45); await shows(0);
      await until('is there', () => !flying()); await shows(0); await shows(120); await shows(260); await shows(320); await shows(500); await shows(700); await shows(800); await shows(900);
    });
    const both = { a: [4, 58, 50, 80], b: [68, 36, 116, 80] };
    await row(EACH.length, 'to and fro', both, ['clawd', 'a', 26], ['fox', 'b', 24], { back: 1 }, async ({ me, it, until, shows }) => {
      for (const [k, by] of [me, it, me].entries()) {
        await until('has a ball', () => balls().some(o => o.owner === by)); await shows(240);
        await until('throws', flying); await shows(170);
        await until('is there', () => !flying()); await shows(60); await shows(k < 2 ? 900 : 300);
      }
      await shows(700); await shows(900);
    });
    // (Around it the snow was taken away.)
    await row(EACH.length + 1, 'bare', both, ['ghost', 'a', 26], ['gingerbread', 'b', 24], { back: 1, bare: [80, 104] }, async ({ me, it, until, shows }) => {
      await until('throws', flying); await shows(170);
      await until('is there', () => !flying()); await shows(60); await shows(700);
      await until('looks', () => it.pose.eyes !== 'closed' && it.pose.eyes === 'left'); await shows(200);
      for (const ms of [300, 300, 400, 500, 600, 700, 800, 900, 1000]) await shows(ms);
    });
  } finally { Object.assign(offers, had[0]); Object.assign(own, had[1]); }
  return sheet;
}
// The second one that comes back goes against the glass: by one with hands and two without, and wiped off by the pointer.
const AT_GLASS = [['Clawd', 'clawd'], ['Bit has\nno hands', 'bit'], ['Mallow\nfloats', 'ghost'], ['The pointer\nwipes it off', 'clawd', true]];
async function snowGlassSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 104, h: 70, floor: 64, ground: true, ball: true, sparks: true }, S = desk.S, { glass: own, back } = SNOW_WEATHER, ball = () => hooks.weather.ball(), glass = () => hooks.weather.glass(), one = () => glass().splashes[0];
  const cols = 9, sheet = makeSheet({ file: 'weather-snow-glass.png', group: 'Weather', title: 'Throws one at the glass', rows: AT_GLASS.length, cols, cellW: desk.w * S, cellH: desk.h * S, rowLabels: AT_GLASS.map(([label]) => label),
    about: 'Every second snowball that comes back flies out of the screen: it gets larger and larger and bursts on the glass, beside its thrower and never where the pointer is. There it sticks for two seconds, slides down and is gone. What the pointer comes to of it comes off, and when somebody types all of it does.' });
  for (const [r, [label, id, wipes]] of AT_GLASS.entries()) {
    await snowScene(designs, `snow-glass:${label}`, {}, [[id, 'floor', 80]], async o => {
      const me = o.stands(id), middle = () => (me.bbox.t + me.bbox.b) / 2 / S;
      const until = async (what, there, ms = 12000) => { for (const end = o.now() + ms; !there();) { if (o.now() > end) throw new Error(`${id}: ${what} never comes`); await o.play(16, 16); } };
      const hits = async () => { await o.lies(); o.grab(); await o.moves(26, 30, 400); await o.moves(18, middle() - 8, 300); await o.play(100, 16); await o.moves(32, middle() - 12, 80); o.drop(); await o.moves(12, 40, 400); };
      await o.pass(100 * 1000);
      await hits();
      await until('the first one', () => ball()?.let === 'gently');
      await o.play(back.again + 14000, 33);
      o.stands(id);
      await hits();
      let k = 0;
      const shows = async ms => { if (ms) await o.play(ms, 16); inCell(sheet.ctx, sheet.open(r, k++), o.show); };
      await until('winds up', () => Math.abs(me.rot) >= back.leans * 0.95 && ball()); await shows(40);
      await until('flies', () => glass().ball); await shows(own.flies * 0.35); await shows(own.flies * 0.4);
      await until('bursts', () => glass().burst); await shows(40); await shows(500);
      if (wipes) {
        const { x, y } = one(), at = [x / S, y / S];
        await o.moves(at[0] - 14, at[1] - 4, 260); await shows(0); await o.moves(at[0] + 3, at[1], 90); await shows(0); await o.moves(at[0] + 15, at[1] + 5, 90); await shows(30); await shows(420);
      } else { await until('slides', () => o.now() > one().slides); for (const part of [0.3, 0.2, 0.2, 0.2]) await shows(own.falls * part); }
    }, desk);
  }
  return sheet;
}
// Those it hit get back at the person: all of them, here five with two catapults, cover the screen (engine/weather/big.js).
async function snowAtYouSheet(designs) {
  const desk = { ...SNOWY, S: 2, w: 260, h: 146, floor: 104, ground: true, ball: true, sparks: true, atYou: true }, cols = 3, S = desk.S, who = ['clawd', 'terminal', 'explorer', 'fox', 'bit'];
  const sheet = makeSheet({ file: 'weather-snow-at-you.png', group: 'Weather', title: 'All of them get back at the person', rows: 4, cols, cellW: desk.w * S, cellH: desk.h * S, rowLabels: ['They build', 'They throw', 'It covers\nthe screen', 'And it goes'],
    about: 'Whoever has hit several of them with snowballs gets a surprise: everybody who can comes together and puts their heads together. Some roll big snowballs, others put up a catapult, and where they are more than three there are two or more of those, side by side. Then one ball after the other bursts on the screen, until a good part of it is covered, and all of them cheer. The pointer wipes it off, else it slides down by itself; any key or click takes it off at once. They throw only while nobody works, where all of it can be seen and nobody else seems to be watching the screen; and it can be switched off.' });
  await snowScene(designs, 'snow-at-you', {}, who.map((id, i) => [id, 'floor', 50 + 40 * i]), async o => {
    const now = () => o.big().now(), scene = () => now().scene, glass = () => now().cover, its = () => scene().site.teams.map(({ it }) => it).filter(Boolean);
    const until = async (what, there) => { for (const end = o.now() + 30000; !there();) { if (o.now() > end) throw new Error(`${what} never comes`); await o.play(16, 16); } };
    await o.pass(100 * 1000);
    who.forEach((id, i) => o.stands(id, !i)); o.point(214, 40);
    await o.play(200, 16);
    const [me, b, c] = cast;
    for (const it of [me, b, c, me]) o.big().struck(it);
    await until('a place for it', scene);
    let k = 0;
    const shows = async (what, there, ms = 0) => { await until(what, there); if (ms) await o.play(ms, 16); inCell(sheet.ctx, sheet.open(Math.floor(k / cols), k++ % cols), o.show); };
    await shows('a whisper', () => scene()?.n, 420); await shows('the frame', () => its().some(it => it.has.frame > 0.4)); await shows('all of it', () => scene().loads);
    await shows('a swing', () => its().some(it => it.angle > 1)); await shows('one in the air', () => glass().flying.length, 430); await shows('the first one', () => glass().burst, 60);
    await shows('the next one', () => glass().burst > 1, 200); await shows('the last one', () => !glass().flying.length && scene().done, 120); await shows('a cheer', () => true, 500);
    const sweep = [[150, 30, 260], [196, 60, 160], [150, 80, 160]];
    for (const at of sweep) await o.moves(...at);
    await shows('a wipe', () => true); await shows('the slide', () => glass().slides !== null, 900); await shows('the rest', () => true, 800);
  }, desk);
  return sheet;
}
// Somebody it hits throws one back: by whoever has hands, and who hasn't, or is as small as the ball, kicks it.
const THROWERS = [['Clawd', 'clawd'], ['Bit has\nno hands', 'bit'], ['Zeus, huge', 'zeus', 2], ['Tux, tiny', 'tux', -2], ['Mallow\nfloats', 'ghost'], ['Slonik', 'slonik'], ['A snail', 'snail'], ['Moby Dock', 'docker'], ['Clippy', 'clippy'], ['Snowman', 'snowman']];
async function snowballBackSheet(designs) {
  const desk = { ...SNOWY, S: 3, w: 92, h: 66, floor: 60, ground: true, ball: true }, S = desk.S, ball = () => hooks.weather.ball();
  // Each moment of it: how it is known, and how long after that.
  const has = kind => [...props].some(o => o.kind === kind), moments = me => [
    [() => !ball(), 60], [() => me.pose.eyes === 'left', 160], [() => has('glint'), 340], [() => has('snowball'), 300], [() => ball(), 330],
    [() => Math.abs(me.rot) >= SNOW_WEATHER.back.leans, 60], [() => ball().state === 'flying', 80], [() => ball().vy > -20 * S, 0], [() => ball().vy > 90 * S, 0], [() => ball().state === 'lying', 200]];
  const cols = moments().length;
  const sheet = makeSheet({ file: 'weather-snowball-back.png', group: 'Weather', title: 'Throws one back', rows: THROWERS.length, cols, cellW: desk.w * S, cellH: desk.h * S, rowLabels: THROWERS.map(([label]) => label),
    about: 'Hit by a snowball it looks who that was, with a glint in its eye, makes a ball of the snow it got, winds up and lobs it over to beside the pointer, where it lies for the next throw, for twelve seconds. One without hands, or as small as the ball, kicks it.' });
  for (const [r, [label, id, size = 0]] of THROWERS.entries()) {
    await snowScene(designs, `snowball-back:${label}`, {}, [[id, 'floor', 68, size]], async o => {
      await o.pass(100 * 1000);
      await o.lies();
      const me = o.stands(id), middle = () => (me.bbox.t + me.bbox.b) / 2 / S;
      o.grab();
      await o.moves(14, 30, 400); await o.moves(6, middle() - 8, 300); await o.play(100, 16);
      await o.moves(20, middle() - 12, 80);
      o.drop();
      for (const [k, [there, more]] of moments(me).entries()) {
        for (const until = o.now() + 8000; !there();) { if (o.now() > until) throw new Error(`${id} never comes to moment ${k} of throwing one back`); await o.play(16, 16); }
        if (more) await o.play(more, 16);
        inCell(sheet.ctx, sheet.open(r, k), o.show);
      }
    }, desk);
  }
  return sheet;
}
// Rolled up big it takes somebody along inside it, for every kind of body: [label, id, size, how large the ball is made]. And a row of five it goes over.
const RIDERS = [['Clawd', 'clawd', 0, 12], ['Bit', 'bit', 0, 12], ['Zeus, huge', 'zeus', 2, 20], ['Tux, tiny', 'tux', -2, 11], ['Mallow\nfloats', 'ghost', 0, 14], ['Slonik', 'slonik', 0, 15], ['A snail', 'snail', 0, 14], ['Moby Dock', 'docker', 0, 15], ['Clippy', 'clippy', 0, 14], ['Snowman', 'snowman', 0, 17]];
const PINS = ['fox', 'tux', 'clawd', 'bit', 'snail'];
async function snowballRideSheet(designs) {
  const S = 3, desk = { ...SNOWY, S, w: 300, h: 104, floor: 98, ground: true, ball: true }, w = 74, h = 66, pins = 5, turns = [0.8, 1.9, Math.PI, 4.3, 5.7], cols = turns.length + 5;
  const sheet = makeSheet({ file: 'weather-snowball-big.png', group: 'Weather', title: 'Rolled up big', rows: RIDERS.length + 1, cols, cellW: w * S, cellH: h * S, rowLabels: [...RIDERS.map(([label]) => label), 'Five in\na row'],
    about: 'Rolled along a whole edge the ball gets so large that it takes along whom it meets, up to three of them: round and round in it, the face in an opening of the snow, with a bump over whatever sticks out, until it bursts and somebody sits there quite dizzy. Whoever it has no room for is bowled over.' });
  const ball = () => hooks.weather.ball();
  // So much of the desk around x, over `n` cells.
  const shows = (o, r, c, x, n = 1) => { const cell = sheet.open(r, c), wide = n * w * S + (n - 1) * GAP, left = Math.round(clamp(x - wide / 2, 0, desk.w * S - wide)); inCell(sheet.ctx, { ...cell, w: wide }, ctx => { ctx.translate(-left, -(desk.h - h) * S); o.show(ctx); }); };
  const until = async (o, there, what) => { for (const end = o.now() + 20000; !there();) { if (o.now() > end) throw new Error(`Rolled up big: ${what} never comes`); await o.play(16, 16); } };
  // In the hand, as large as that, and let go so that it rolls on, so many units a second; `sees()` before that.
  async function rolled(o, r, speed, sees = () => {}) {
    await o.pass(100 * 1000);
    await o.lies();
    o.grab();
    await o.moves(10, 40, 400);
    ball().r = 0.7 * r;
    await o.moves(12, desk.floor - ball().r, 200); await o.moves(34, desk.floor - ball().r, 500);
    sees();
    ball().r = r;
    await o.moves(36, desk.floor - r, 100); await o.moves(36 + 0.08 * speed, desk.floor - r + 2, 80);
    o.drop();
  }
  for (const [r, [label, id, size, large]] of RIDERS.entries()) {
    await snowScene(designs, `snowball-big:${label}`, {}, [[id, 'floor', 112, size]], async o => {
      const me = o.stands(id);
      await rolled(o, large, 280, () => shows(o, r, 0, ball().x + 12 * S));
      await until(o, () => me.x - ball().x < (large + 16) * S, 'just before'); shows(o, r, 1, (ball().x + me.x) / 2);
      await until(o, () => ball().riders.some(one => one.since !== null), 'the hit'); await o.play(48, 16); shows(o, r, 2, ball().x);
      const from = ball().angle;
      for (const [k, turn] of turns.entries()) { await until(o, () => ball().angle - from >= turn, `turn ${k}`); shows(o, r, 3 + k, ball().x); }
      let x = 0;
      await until(o, () => { x = ball()?.x ?? x; return !ball(); }, 'the end'); await o.play(80, 16); shows(o, r, cols - 2, x);
      await until(o, () => me.anchor && !me.dest && ['left', 'up', 'right', 'down'].includes(me.pose.eyes), 'dizzy'); await o.play(500, 16); shows(o, r, cols - 1, me.x);
    }, desk);
  }
  await snowScene(designs, 'snowball-big:pins', {}, PINS.map((id, i) => [id, 'floor', 100 + 25 * i]), async o => {
    for (const id of PINS) o.stands(id, false);
    await rolled(o, 16, 440);
    for (let k = 0; k < pins; k++) { await until(o, () => ball().x > (84 + 30 * k) * S, `pin ${k}`); shows(o, RIDERS.length, 2 * k, ball().x + 10 * S, 2); }
  }, desk);
  return sheet;
}
// A middle one catches somebody: stuck in it, for every kind of body, frame by frame from the touch on, [label, id, size, how large the ball is, how far beside them it comes down]. And with a way to go it rolls on with them.
const CAUGHT = [['Clawd', 'clawd', 0, 7, -5], ['Chromie', 'chrome', 0, 7, 0], ['Bit', 'bit', 0, 7, 4], ['Mallow\nfloats', 'ghost', 0, 7, -5], ['Moby Dock', 'docker', 0, 6.5, 6], ['Zeus, huge', 'zeus', 2, 12, -3], ['Tux, tiny', 'tux', -2, 5, 0], ['A snail', 'snail', 0, 7, 5], ['Clippy', 'clippy', 0, 6.5, -4], ['An axolotl,\nwide', 'axolotl', 0, 7, 3], ['Cerberus', 'cerberus', 0, 7, -3]];
const CARRIED = [['Clawd\nrolls along', 'clawd', 0, 7], ['Mallow\nrolls along', 'ghost', 0, 7], ['A snail\nrolls along', 'snail', 0, 7]];
async function snowballCaughtSheet(designs) {
  const S = 3, desk = { ...SNOWY, S, w: 300, h: 104, floor: 98, ground: true, ball: true, sparks: true }, w = 56, h = 48, cols = 22, each = 112, at = 140;
  const sheet = makeSheet({ file: 'weather-snowball-caught.png', group: 'Weather', title: 'Caught in a snowball', rows: CAUGHT.length + CARRIED.length, cols, cellW: w * S, cellH: h * S, rowLabels: [...CAUGHT, ...CARRIED].map(([label]) => label),
    about: 'A middle one closes round whom it hits, every second time, until only their face shows, and whatever is longer than the ball. Stuck in it they look down at themselves, rock to and fro, hop a little way and strain until it falls in two. With a way to go it rolls on with them.' });
  const ball = () => hooks.weather.ball(), shows = (o, r, c, left) => inCell(sheet.ctx, sheet.open(r, c), ctx => { ctx.translate(-Math.round(left) * S, -(desk.h - h) * S); o.show(ctx); });
  const until = async (o, there, what) => { for (const end = o.now() + 20000; !there();) { if (o.now() > end) throw new Error(`Caught in a snowball: ${what} never comes`); await o.play(16, 16); } };
  // (Little snow: it stays about as large as that on its way.)
  const takes = async (o, large) => { await o.pass(60 * 1000); await o.lies(); o.grab(); await o.moves(20, 30, 400); ball().r = large; };
  for (const [r, [label, id, size, large, beside]] of CAUGHT.entries()) await snowScene(designs, `snowball-caught:${label}`, {}, [[id, 'floor', at, size]], async o => {
    const me = o.stands(id);
    await takes(o, large);
    await o.moves(at + beside, desk.floor + me.rig.top * me.s / S - large - 12, 500); await o.play(100, 16);
    o.drop();
    await until(o, () => ball().shell, 'the touch');
    for (let c = 0; c < cols; c++) { shows(o, r, c, at - 19); if (!c) await o.moves(at - 60, 20, each); else await o.play(each, 16); }
  }, desk);
  for (const [r, [label, id, size, large]] of CARRIED.entries()) await snowScene(designs, `snowball-caught:${label}`, {}, [[id, 'floor', at, size]], async o => {
    const me = o.stands(id);
    await takes(o, large);
    await o.moves(at - 60, desk.floor - large - 1, 500); await o.moves(at - 44, desk.floor - large, 80);
    o.drop();
    await until(o, () => ball().shell, 'the touch');
    let x = 0;
    for (let c = 0; c < cols; c++) { x = clamp((ball()?.riders.length ? ball().x : me.x) / S - w / 2, 0, desk.w - w); shows(o, CAUGHT.length + r, c, x); await o.play(each, 16); }
  }, desk);
  return sheet;
}
// Runs does() with snowmen of that size only (engine/weather/building.js chooses one of three by chance).
async function onlyMen(size, does) {
  const { sizes } = SNOW_WEATHER.building, often = Object.entries(sizes).map(([name, one]) => [one, one.often, name]);
  for (const [one, , name] of often) one.often = name === size ? 1 : 0;
  try { return await does(); } finally { for (const [one, was] of often) one.often = was; }
}
// The snowman they build in the snow, by every kind of body: [label, id, size, the other's id, size, how much room there is above them, else enough]. Then how it melts, what the three sizes of ball do to it, and its window closed.
const BUILDERS = [['Clawd\nand Bit', 'clawd', 0, 'bit', 0], ['Zeus, huge\nTux, tiny', 'zeus', 2, 'tux', -2], ['Mallow and\na snail', 'ghost', 0, 'snail', 0], ['Slonik and\nClippy', 'slonik', 0, 'clippy', 0], ['Moby Dock\nand a fox', 'docker', 0, 'fox', 0], ['Clawd\nalone', 'clawd', 0], ['Clawd and\nBit, little\nroom above', 'clawd', 0, 'bit', 0, 30]];
const THROWN = [['A small ball', 4, 9], ['A middle one', 8, 0], ['A large one', 13, 0]];     // [label, how large, how many units lower than its head it is aimed]
async function snowmanSheet(designs) {
  const S = 3, MINUTE = 60 * 1000, { building, snowman } = SNOW_WEATHER, w = 84, h = 62, cols = 10, desk = { ...SNOWY, S, w: 260, h: 104, floor: 98, ground: true, ball: true, balls: false, sparks: true }, mid = desk.w / 2;
  const sheet = makeSheet({ file: 'weather-snowman.png', group: 'Weather', title: 'A snowman', rows: BUILDERS.length + THROWN.length + 2, cols, cellW: w * S, cellH: h * S, rowLabels: [...BUILDERS.map(([label]) => label), 'It melts', ...THROWN.map(([label]) => label), 'Its window\nis closed'],
    about: 'Two of them roll a ball each and lift one onto the other, one holding what stands there; then a head, and they dress it by turns: a scarf in the color of one, a hat in the other\'s. Here one alone builds a small one, and so do two where there is little room above them; the next picture has all sizes. It stands there until it melts, winks when nobody is near, and a snowball leaves snow on it, takes its head off or knocks it down.' });
  const man = () => hooks.weather.snowmen().men[0], rolling = (i, fits) => !!man().site?.rolling.some(one => one.i === i && fits(one)), brings = part => !!man().site?.things.some(one => one.part === part);
  const until = async (o, there, what) => { for (const end = o.now() + 40000; !there();) { if (o.now() > end) throw new Error(`A snowman: ${what} never comes`); await o.play(16, 16); } };
  const shows = (o, r, c, x = mid * S, high = desk.h) => { const left = Math.round(clamp(x - w * S / 2, 0, (desk.w - w) * S)); inCell(sheet.ctx, sheet.open(r, c), ctx => { ctx.translate(-left, -(high - h) * S); o.show(ctx); }); };
  // Snow lies there, and these begin.
  async function begins(o, ids) {
    await o.pass(building.first + 20 * 1000);
    const [me, friend] = ids.map((id, i) => o.stands(id, !i)), script = hooks.weather.builds(me, friend ?? null, true);
    if (!script) throw new Error(`No room for a snowman of ${ids.join(' and ')}`);
    o.plays(me, async g => script(g));
    await o.play(32, 16);
  }
  const scene = (size, ...its) => onlyMen(size, () => snowScene(designs, ...its));
  const stood = async (o, ids) => { await begins(o, ids); await until(o, () => hooks.weather.snowmen().finished && !man().site, 'the end'); await o.play(600); };
  for (const [r, [label, id, size, other, small, room]] of BUILDERS.entries()) {
    const ids = other ? [id, other] : [id], head = other ? 2 : 1, page = room ? { ...desk, floor: room, h: room + desk.h - desk.floor } : desk;
    await scene(other && !room ? 'big' : 'small', `snowman:${label}`, {}, other ? [[id, 'floor', mid - 28, size], [other, 'floor', mid + 28, small]] : [[id, 'floor', mid - 28, size]], async o => {
      await begins(o, ids);
      const x = man().x, moments = [
        [() => true, 250], [() => rolling(0, one => one.across > 5), 0], [() => rolling(0, one => one.across > 10), 0],
        // (Of a small one the other's ball is the head, and the first gives the body its buttons meanwhile.)
        ...(room ? [[() => man().n === 1, 0], [() => rolling(1, one => one.held), 560], [() => man().n === 2, 60]]
          : [[() => (other ? rolling(1, one => one.held) : man().n === 1), other ? 500 : 0], [() => rolling(head, one => one.across > 6 && !one.held), 0], [() => rolling(head, one => one.held), 560]]), [() => brings('coal'), 420], [() => brings(other ? 'scarf' : 'stick'), 330], [() => brings('hat'), 420],
        [() => ids.every(who => !cast.find(me => me.design.id === who).moving) && [...ids].some(who => cast.find(me => me.design.id === who).pose.eyes === 'closed'), 160]];
      for (const [k, [there, more]] of moments.entries()) { await until(o, there, `moment ${k} of ${label}`); if (more) await o.play(more, 16); shows(o, r, k, x, page.h); }
    }, page);
  }
  // Nobody is there any more: it winks, and the thaw begins.
  await scene('big', 'snowman:melts', {}, [['fox', 'floor', mid - 28], ['frog', 'floor', mid + 28]], async o => {
    await stood(o, ['fox', 'frog']);
    o.leave();
    for (let ms = 0; man().winks === null; ms += 33) { if (ms > 2 * snowman.stood) throw new Error('A snowman that never winks'); await o.play(33); }
    shows(o, BUILDERS.length, 0, man().x);
    await o.pass(2 * MINUTE);
    const { x } = man();
    for (let stage = 0; stage < 8; stage++) { while (man().stage < stage) await o.pass(20 * 1000); await o.play(64); shows(o, BUILDERS.length, 1 + stage, x); }
    while (man()) await o.pass(20 * 1000);
    shows(o, BUILDERS.length, 9, x);
  }, desk);
  for (const [k, [label, size, lower]] of THROWN.entries()) {
    await scene('big', `snowman:${label}`, {}, [['clawd', 'floor', mid - 28], ['bit', 'floor', mid + 28]], async o => {
      await stood(o, ['clawd', 'bit']);
      const { x, y } = man(), high = y / S - 14 + lower, ball = () => hooks.weather.ball();
      o.withBall();
      await o.lies();
      o.grab();
      await o.moves(x / S - 75, 20, 500); await o.moves(x / S - 75, high - 14, 300); await o.play(100, 16);
      ball().r = size;
      await o.moves(x / S - 50, high - 17, 80);
      o.drop();
      await until(o, () => !ball() || ball().x > x - (size + 12) * S, 'the ball');
      for (let c = 0; c < cols; c++) { shows(o, BUILDERS.length + 1 + k, c, x); await o.play(c < 5 ? 64 : c < 8 ? 160 : 480, 16); }
    }, desk);
  }
  const a = [mid - 64, 74, mid + 64, 96], b = [4, 40, 30, 60];
  await scene('big', 'snowman:window', { a, b }, [['kitsune', 'a', 36], ['cactus', 'a', 92]], async o => {
    await stood(o, ['kitsune', 'cactus']);
    o.leave();
    const { x } = man(), r = BUILDERS.length + THROWN.length + 1;
    shows(o, r, 0, x);
    o.windows = { b };
    for (let c = 1; c < cols; c++) { await o.play(c < 2 ? 300 : c < 3 ? 260 : c < 7 ? 80 : 420, 16); shows(o, r, c, x); }
  }, desk);
  return sheet;
}
// The three sizes of it, each built by two pairs and by two alone, from the first look to the last: [its size, who, how long that takes them]. Then all of them beside Clawd, and how a tiny one with a scarf and one with a hat melt.
const MADE = [['big', ['clawd', 'chrome'], 17.3], ['big', ['slonik', 'cat'], 17], ['big', ['chrome'], 21.4], ['big', ['fox'], 21.6], ['small', ['bit', 'tux'], 13.6], ['small', ['ghost', 'dino'], 13.6], ['small', ['clawd'], 15.6], ['small', ['snail'], 15.2],
  ['tiny', ['clawd', 'bit'], 11.3], ['tiny', ['zeus', 'chrome'], 11.2], ['tiny', ['fox'], 11.6], ['tiny', ['ghost'], 11.4]];
const TINY_ONES = [['scarf', 'c'], ['hat', 'a']];          // [what it wears, a seed with which it does]
const WOOL = ['#3D86E0', '#D97757', '#3FB56C', '#D23FB0', '#E8A62C'];
async function snowmanSizesSheet(designs) {
  const S = 3, MINUTE = 60 * 1000, { building } = SNOW_WEATHER, w = 76, h = 52, cols = 14, desk = { ...SNOWY, S, w: 260, h: 104, floor: 98, ground: true, ball: true, balls: false, sparks: true }, mid = desk.w / 2, sides = 'Side\nby side';
  const melting = TINY_ONES.map(([part]) => `A tiny one\nwith a ${part}\nmelts`), rows = [...MADE.map(([size, who]) => `${size[0].toUpperCase()}${size.slice(1)}:\n${who.map(id => designs[id].name).join('\nand ')}`), sides, ...melting];
  const sheet = makeSheet({ file: 'weather-snowman-sizes.png', group: 'Weather', title: 'Big, small and tiny snowmen', rows: rows.length, cols, cellW: w * S, cellH: h * S, rowLabels: rows,
    about: 'A snowman is a big one of three balls, a small one of two or a tiny one of two little balls, built by two or by one alone, never the same size twice in a row. One alone gets the last ball of a big one up only with the second heave. They bow down to a tiny one: it has a scarf or a hat, one alone strokes it, and a heart goes up. No two that stand there are equally high.' });
  const man = () => hooks.weather.snowmen().men[0], shows = (o, r, c, x) => { const left = Math.round(clamp(x - w * S / 2, 0, (desk.w - w) * S)); inCell(sheet.ctx, sheet.open(r, c), ctx => { ctx.translate(-left, -(desk.h - h) * S); o.show(ctx); }); };
  const scene = (size, seed, who, does) => onlyMen(size, () => snowScene(designs, seed, {}, who.map((id, i) => [id, 'floor', who.length > 1 ? mid + (i ? 28 : -28) : mid - 14]), async o => {
    await o.pass(building.first + 20 * 1000);
    const [me, friend] = who.map((id, i) => o.stands(id, !i)), script = hooks.weather.builds(me, friend ?? null, 'any');
    if (!script) throw new Error(`No room for a ${size} snowman of ${who.join(' and ')}`);
    o.plays(me, async g => script(g));
    await o.play(32, 16);
    await does(o);
  }, desk));
  for (const [r, [size, who, lasts]] of MADE.entries()) await scene(size, `snowman-size:${rows[r]}`, who, async o => {
    const { x } = man();
    for (let c = 0; c < cols; c++) { await o.play(c ? lasts * 1000 / (cols - 1) : 350, 16); shows(o, r, c, x); }
    if (man().site) throw new Error(`A ${size} snowman of ${who.join(' and ')} takes longer than ${lasts} seconds`);
  });
  // (Each by itself in the snow, as they'd stand there: a hat of each kind, and a row higher and lower.)
  await snowScene(designs, 'snowman-size:sides', {}, [['clawd', 'floor', 12]], async o => {
    await o.pass(building.first + 20 * 1000);
    const clawd = o.stands('clawd'), at = { big: 31, small: 53, tiny: 69 };
    for (let c = 0; c < cols; c++) inCell(sheet.ctx, sheet.open(MADE.length, c), ctx => {
      ctx.translate(0, -(desk.h - h) * S); o.show(ctx);
      for (const [size, x] of Object.entries(at)) {
        const look = dressFor({ size, rows: c % 3 - 1, face: c % 2 ? 1 : -1, scarf: size === 'small' && c % 2 ? null : WOOL[c % WOOL.length], cap: WOOL[(c + 2) % WOOL.length] });
        stamp(manPicture(manSquares(look), S), x * S, clawd.y); stamp(manPicture(partSquares(look, 'hat'), S), x * S, clawd.y);
      }
    });
  }, desk);
  for (const [k, [part, seed]] of TINY_ONES.entries()) await scene('tiny', `snowman-size:melts ${seed}`, ['fox', 'frog'], async o => {
    const r = MADE.length + 1 + k;
    for (const end = o.now() + 40000; !hooks.weather.snowmen().finished;) { if (o.now() > end) throw new Error('A tiny snowman is never done'); await o.play(16, 16); }
    if (!man().look[part]) throw new Error(`The tiny snowman of seed ${seed} has no ${part}: take another one`);
    o.leave(); await o.play(3000);
    const { x } = man();
    shows(o, r, 0, x);
    await o.pass(2 * MINUTE);
    for (let stage = 0; stage < 8; stage++) { while (man().stage < stage) await o.pass(20 * 1000); await o.play(64); shows(o, r, 1 + stage, x); }
    while (man()) await o.pass(20 * 1000);
    shows(o, r, 9, x);
  });
  return sheet;
}
// A tiny one beside a big one, built by one alone and by two, from the first look to the last: [who builds the big one, who the tiny one, how long that takes them]. Then the end of it closer by, a large snowball and their window closed.
const FAMILIES = [[['clawd', 'fox'], ['fox'], 11.6], [['ghost', 'bit'], ['ghost'], 11.4], [['clawd', 'bit'], ['clawd', 'bit'], 11.6], [['zeus', 'tux'], ['zeus', 'tux'], 11.6]];
async function snowmanPairSheet(designs) {
  const S = 3, { building } = SNOW_WEATHER, w = 84, h = 52, cols = 14, desk = { ...SNOWY, S, w: 260, h: 104, floor: 98, ground: true, ball: true, balls: false, sparks: true }, mid = desk.w / 2, name = id => designs[id].name;
  const rows = [...FAMILIES.map(([, who]) => who.map(name).join('\nand ')), 'It looks\ndown at it', 'A large\nsnowball', 'Their window\nis closed'], [LOOKS, BALL, CLOSED] = [0, 1, 2].map(k => FAMILIES.length + k);
  const sheet = makeSheet({ file: 'weather-snowman-pair.png', group: 'Weather', title: 'A tiny snowman beside a big one', rows: rows.length, cols, cellW: w * S, cellH: h * S, rowLabels: rows, about: 'Every second big snowman gets a tiny one beside it when it has stood there for two or three minutes, by whoever is free: one alone from the outer side, or two, one of them in front of the big one. Both snowmen look the same way, and when the tiny one is done the big one looks down at it for a moment. A large snowball takes both along; and when their window is closed both come down.' });
  const men = () => hooks.weather.snowmen(), shows = (o, r, c, x) => { const left = Math.round(clamp(x - w * S / 2, 0, (desk.w - w) * S)); inCell(sheet.ctx, sheet.open(r, c), ctx => { ctx.translate(-left, -(desk.h - h) * S); o.show(ctx); }); };
  // These begin one.
  async function build(o, ids) {
    const [me, friend] = ids.map((id, i) => o.stands(id, !i)), script = hooks.weather.builds(me, friend ?? null, 'any');
    if (!script) throw new Error(`No room for a snowman of ${ids.join(' and ')}`);
    o.plays(me, async g => script(g));
    await o.play(32, 16);
  }
  const done = async (o, n) => { for (const end = o.now() + 40000; men().finished < n;) { if (o.now() > end) throw new Error('A snowman that is never done'); await o.play(16, 16); } await o.play(600, 16); };
  // A big one of these stands there, for long enough at once, and they are where they were.
  const scene = (seed, who, does, windows = {}, on = 'floor') => snowScene(designs, `snowman-pair:${seed}`, windows, who.map((id, i) => [id, on, (on === 'floor' ? mid : (windows[on][2] - windows[on][0]) / 2) + (i ? 28 : -28)]), async o => {
    const { stood } = building.beside;
    await o.pass(building.first + 20 * 1000);
    await onlyMen('big', async () => { await build(o, who); await done(o, 1); });
    await o.pass(60 * 1000);
    building.beside.stood = [0, 0];
    try { for (const id of who) o.stands(id, id === who[0]); await does(o); } finally { building.beside.stood = stood; }
  }, desk);
  for (const [r, [who, by, lasts]] of FAMILIES.entries()) await scene(rows[r], who, async o => {
    await build(o, by);
    const [{ x }] = men().men;
    for (let c = 0; c < cols; c++) { await o.play(c ? lasts * 1000 / (cols - 1) : 350, 16); shows(o, r, c, x); }
    if (men().finished < 2) throw new Error(`A tiny snowman of ${by.join(' and ')} takes longer than ${lasts} seconds`);
  });
  await scene('looks', ['cactus', 'chrome'], async o => {
    await build(o, ['chrome']);
    const [big] = men().men;
    for (const end = o.now() + 40000; !big.glances;) { if (o.now() > end) throw new Error('A big snowman that never looks at the tiny one'); await o.play(16, 16); }
    for (let c = 0; c < cols; c++) { shows(o, LOOKS, c, big.x); await o.play(c < 5 ? 64 : 250, 16); }
  });
  await scene('ball', ['frog', 'bit'], async o => {
    await build(o, ['bit']); await done(o, 2);
    const [{ x, y }] = men().men, size = 14, high = y / S - 5, ball = () => hooks.weather.ball();
    o.leave(); o.withBall();
    await o.lies();
    o.grab();
    await o.moves(x / S - 75, 20, 500); await o.moves(x / S - 75, high - 14, 300); await o.play(100, 16);
    ball().r = size;
    await o.moves(x / S - 50, high - 17, 80);
    o.drop();
    while (ball() && ball().x < x - (size + 12) * S) await o.play(16, 16);
    for (let c = 0; c < cols; c++) { shows(o, BALL, c, x); await o.play(c < 9 ? 64 : 300, 16); }
  });
  const a = [mid - 90, 81, mid + 90, 97], b = [4, 40, 30, 60];
  await scene('window', ['kitsune', 'cactus'], async o => {
    await build(o, ['cactus']); await done(o, 2);
    o.leave();
    const [{ x }] = men().men;
    shows(o, CLOSED, 0, x);
    o.windows = { b };
    for (let c = 1; c < cols; c++) { await o.play(c < 2 ? 300 : c < 3 ? 260 : c < 9 ? 80 : 420, 16); shows(o, CLOSED, c, x); }
  }, { a, b }, 'a');
  return sheet;
}
// A hand that sets balls on one another at x on such a desk (the floor is at `floor`).
function stacking(desk, x) {
  const { S } = desk, { stack, ball: { sits } } = SNOW_WEATHER, up = units => desk.floor - units, own = () => hooks.weather.snowmen().men.filter(man => man.own);
  // One of `r` units out of the hill nearest to there, held at (at, high).
  async function takes(o, r, at, high) {
    const hill = o.hills().sort((a, b) => Math.abs(b.x - x) - Math.abs(a.x - x))[0];
    o.press(hill.x, hill.y); await o.moves(hill.x + 5, hill.y - 3, 100); await o.moves(hill.x, high, 200);
    hooks.weather.ball().r = r;
    await o.moves(at, high, 260); await o.play(120, 16);
  }
  // Where the hand is when what it holds is on top of that one.
  const over = (man, r) => { const top = man.balls.at(-1); return [man.x / S + top.dc / 2, (man.y + top.top * man.s) / S - r + 2 * stack.sits * Math.min(r, top.across / 4)]; };
  const setsOn = async (o, man, r) => { const [a, b] = over(man, r), { hand } = hooks.weather.ball(); await o.moves(a - hand.dx / S, b - hand.dy / S - 14, 160); await o.moves(a - hand.dx / S, b - hand.dy / S, 220); await o.play(120, 16); };
  async function begins(o, rs) {
    await o.pass(4 * 60 * 1000);
    await takes(o, rs[0], x, desk.floor - rs[0] - sits - 6);
    o.drop();
    for (let k = 0; !own().length; k++) { if (k > 200) throw new Error('It doesn\'t stay there'); await o.play(16, 16); }
    for (const r of rs.slice(1)) { await takes(o, r, x + 20, up(70)); await setsOn(o, own()[0], r); o.drop(); await o.play(400, 16); }
    return own()[0];
  }
  // It comes to life.
  const awake = o => o.play(stack.wakes.after + stack.wakes.lasts, 16);
  return { own, takes, over, setsOn, begins, awake };
}
// One of the person's own: balls set on one another, with a hand that does it.
async function snowmanOwnSheet(designs) {
  const S = 3, w = 92, h = 74, cols = 9, desk = { ...SNOWY, S, w: 260, h: 240, floor: 234, ground: true, ball: true, sparks: true }, x = 150, up = units => desk.floor - units;
  const rows = ['Set on it', 'Looks', 'A third', 'Its head\ntaken off', 'Too far\nbeside', 'Bit has a\nhat for it', 'Any size', 'It melts'];
  const sheet = makeSheet({ file: 'weather-snowman-own.png', group: 'Weather', title: 'A snowman of one\'s own', rows: rows.length, cols, cellW: w * S, cellH: h * S, rowLabels: rows,
    about: 'A snowball set down in the snow stays there, and another one set on it stays on that. Then it comes to life: two eyes, a carrot, buttons and arms. It looks after the pointer, gets a third ball and a new face on that, and is only balls again without its head. Too far beside, a ball rolls off. Somebody who stands about brings it a hat or a scarf, once.' });
  const { own, takes, over, setsOn, begins, awake } = stacking(desk, x), shows = (o, r, c) => inCell(sheet.ctx, sheet.open(r, c), ctx => { ctx.translate(-(x - w / 2) * S, -(desk.h - h) * S); o.show(ctx); });
  const scene = (r, does, standing = []) => snowScene(designs, `snowman-own:${rows[r]}`, {}, standing, does, desk);
  await scene(0, async o => {
    const man = await begins(o, [11]);
    await takes(o, 8, x + 26, up(64)); shows(o, 0, 0);
    const [a, b] = over(man, 8), { hand } = hooks.weather.ball();
    await o.moves(a - hand.dx / S + 6, b - hand.dy / S - 3, 300); await o.play(120, 16); shows(o, 0, 1);
    await setsOn(o, man, 8); o.drop();
    for (const [c, ms] of [[2, 60], [3, 70], [4, 560], [5, 180], [6, 240], [7, 280], [8, 500]]) { await o.play(ms, 16); shows(o, 0, c); }
  });
  await scene(1, async o => {
    await begins(o, [11, 8]); await awake(o);
    for (const [c, [dx, high]] of [[-40, 28], [-30, 58], [0, 66], [30, 58], [40, 28], [36, 8], [0, 14], [-36, 8]].entries()) { await o.moves(x + dx, up(high), 200); await o.play(700, 16); shows(o, 1, c); }
    own()[0].winks = o.now(); shows(o, 1, 8);
  });
  await scene(2, async o => {
    const man = await begins(o, [11, 8]); await awake(o);
    await takes(o, 6, x + 26, up(70)); shows(o, 2, 0);
    await setsOn(o, man, 6); shows(o, 2, 1); o.drop();
    for (const [c, ms] of [[2, 60], [3, 70], [4, 560], [5, 180], [6, 240], [7, 280], [8, 500]]) { await o.play(ms, 16); shows(o, 2, c); }
  });
  await scene(3, async o => {
    const man = await begins(o, [11, 8]); await awake(o); shows(o, 3, 0);
    const [a, b] = [man.x / S, (man.y + (man.balls[1].top + man.balls[1].tall / 2) * man.s) / S];
    await o.moves(a + 1, b + 1, 200); await o.play(48, 16); o.grabs(/^snowman/); await o.moves(a + 4, b - 3, 60); shows(o, 3, 1);
    await o.moves(a + 22, b - 12, 160); shows(o, 3, 2); await o.play(200, 16); shows(o, 3, 3);
    await setsOn(o, man, 8); shows(o, 3, 4); o.drop();
    for (const [c, ms] of [[5, 80], [6, 700], [7, 400], [8, 700]]) { await o.play(ms, 16); shows(o, 3, c); }
  });
  await scene(4, async o => {
    const man = await begins(o, [11]), [a, b] = over(man, 8);
    await takes(o, 8, a - 10, b - 16); shows(o, 4, 0); o.drop();
    for (const [c, ms] of [[1, 160], [2, 100], [3, 64], [4, 64], [5, 64], [6, 64], [7, 120], [8, 600]]) { await o.play(ms, 16); shows(o, 4, c); }
  });
  await scene(5, async o => {
    const man = await begins(o, [11, 8]); await awake(o);
    await o.moves(x + 70, up(90), 200);
    const me = o.stands('bit');
    Object.assign(man.gets, { what: 'bobble', at: 0 });
    let script = null;
    for (let k = 0; !script; k++) { if (k > 600) throw new Error('Nobody brings it anything'); await o.play(16, 16); script = hooks.weather.notice(me); }
    o.plays(me, script);
    for (const [c, ms] of [[0, 200], [1, 900], [2, 600], [3, 420], [4, 420], [5, 200], [6, 500], [7, 900], [8, 900]]) { await o.play(ms, 16); shows(o, 5, c); }
  }, [['bit', 'floor', x - 34]]);
  for (const [c, rs] of [[4, 4], [6, 5], [9, 7], [13, 10], [5, 9], [4, 11], [6, 5, 4], [10, 8, 6], [8, 5, 8]].entries()) await scene(6, async o => { await begins(o, rs); await o.moves(x + 60, up(80), 100); await awake(o); await o.play(1500, 16); shows(o, 6, c); });
  await scene(7, async o => {
    await begins(o, [11, 8]); await o.moves(x + 70, up(90), 100); await awake(o);
    const [man] = own();
    for (let stage = 0; stage < 8; stage++) { while (man.stage < stage) await o.pass(20 * 1000); await o.play(64); shows(o, 7, stage); }
    while (own().length) await o.pass(20 * 1000);
    shows(o, 7, 8);
  });
  return sheet;
}
// Somebody keeps it company (engine/weather/company.js, moments.js), and builds a tiny one beside it (parents.js): what, how a row says it, and who.
const COMPANY = [['greets', 'greets it'], ['hugs', 'hugs it'], ['sits', 'sits down\nbeside it'], ['dances', 'dances']].flatMap(([what, does]) => ['clawd', 'dog', 'jellyfish'].map(id => [what, does, id])).concat(['bit', 'dog', 'snail'].map(id => ['child', 'builds a\ntiny one', id]));
async function snowmanCompanySheet(designs) {
  const S = 3, w = 92, h = 62, cols = 12, desk = { ...SNOWY, S, w: 260, h: 240, floor: 234, ground: true, ball: true, sparks: true }, { company, building: { beside } } = SNOW_WEATHER, x = 150, { begins, awake } = stacking(desk, x);
  const sheet = makeSheet({ file: 'weather-snowman-company.png', group: 'Weather', title: 'Company for a snowman of one\'s own', rows: COMPANY.length, cols, cellW: w * S, cellH: h * S, rowLabels: COMPANY.map(([, does, id]) => `${designs[id].name}\n${does}`),
    about: 'Now and then somebody keeps a snowman company. It stops beside it and waves or nods, and the snowman winks and looks after it. It hugs it and has snow on its front. It sits down and looks where the snowman looks. Or it dances, and the hat hops along. Two of three snowmen that somebody has stacked also get a tiny one beside them, built by whoever is free.' });
  const shows = (o, r, c, from) => { const cell = sheet.open(r, c); inCell(sheet.ctx, cell, ctx => { ctx.translate(-(x - w * 0.58) * S, -(desk.h - h) * S); o.show(ctx); }); drawText(sheet.ctx, `${((o.now() - from) / 1000).toFixed(1)}s`, cell.x + 5, cell.y + 5, SMALL, '#FFFFFF'); };
  const names = ['greets', 'hugs', 'sits', 'dances'], often = names.map(name => company[name].often), { every } = company, { share, after } = beside.own;
  // Only that one is ever due, and at once.
  const only = what => { Object.assign(beside.own, { share: 1, after: [0, 0] }); company.every = [1, 1]; for (const name of names) company[name].often = name === what ? 1 : 0; };
  const asEver = () => { Object.assign(beside.own, { share, after }); company.every = every; names.forEach((name, i) => { company[name].often = often[i]; }); };
  for (const [r, [what, , id]] of COMPANY.entries()) {
    // Once to see how long it takes, and again for the pictures.
    let whole = null;
    only(what);
    for (const shown of [false, true]) await snowScene(designs, `snowman-company:${what}:${id}`, {}, [[id, 'floor', x - 42]], async o => {
      const man = await begins(o, [10, 8, 6]); await awake(o);
      await o.moves(x + 75, desk.floor - 120, 100);
      man.gets = { what: 'top', color: '#D2483E', at: null }; man.has.add('hat');
      await o.play(3600);
      const me = o.stands(id);
      let script = null, over = false;
      for (let k = 0; !script; k++) { if (k > 400) throw new Error(`${id} never ${what} it`); script = what === 'child' ? hooks.weather.builds(me, null) : hooks.weather.company().turn?.me === me ? hooks.weather.notice(me) : null; if (!script) await o.play(16, 16); }
      o.plays(me, async g => { await script(g); over = true; });
      const from = o.now();
      if (!shown) { while (!over) { if (o.now() - from > LONGEST) throw new Error(`${id} never ends`); await o.play(16, 16); } whole = o.now() - from; return; }
      for (let c = 0; c < cols; c++) { while (o.now() - from < whole * c / (cols - 1)) await o.play(16, 16); shows(o, r, c, from); }
    }, desk);
  }
  asEver();
  return sheet;
}
// What some do in it that only they do ("weather" in their moves): where it lies as after a shower, and without any, as a Show me plays it there. [about, width of a picture, from where]
const OWN_WAYS = {
  fox: ['It hears something in the snow, springs and dives in up to its middle. What it comes up with is snow.', 58, 17],
  cat: ['A paw on it: cold! The next one: wet! In the end it sits on as little of it as it can, and that is your fault.', 58, 24],
  dog: ['Nose down and through it like a plough. It comes up with a white beard, until that tickles.', 70, 15],
  coffee: ['The snow sinks around the hot mug. A flake comes down right into the coffee: where is it now?', 46, 23],
  'baby-dragon': ['It makes a snowball and is so proud of it that it has a closer look. Its breath does the rest, twice.', 50, 20],
  phoenix: ['It would so like to catch a flake, but none gets as far as its beak. In the end the steam does it a favor.', 46, 23],
  'jack-o-lantern': ['A flake falls right into its candle: psst, dark. But it takes more than that.', 46, 23],
  frog: ['Asked in the snow it is right for once. And there comes the proof, right onto its nose.', 44, 22, 58],
  snowman: ['Pats fresh snow onto himself until he is nice and round, and very pleased with that. If only it stayed on.', 50, 25],
  goldfish: ['A few flakes fall right into her bowl, and that gives her an idea: a good shake, and she is a snow globe.', 46, 23],
  dino: ['It would so like to pick up that snowball. But its snout gets there first, every time.', 74, 17],
  tux: ['On its belly, farther than ever, with a bow wave that gets bigger and bigger. In the end it is in it.', 78, 11],
  capybara: ['Nothing like a hot spring in the snow. It piles up on its head, and it does not bat an eye.', 46, 23],
};
async function ownWaySheet(designs, id) {
  const [about, w, x, h = 40] = OWN_WAYS[id], cols = 8, lines = 2, desk = { ...SNOWY, S: 4, w, h, floor: h - 5, ground: true, effects: true, sparks: true }, frames = cols * lines;
  const sheet = makeSheet({ file: `weather-own-${id}.png`, group: 'Weather', title: `${designs[id].name} in the snow`, rows: 2 * lines, cols, cellW: desk.w * desk.S, cellH: desk.h * desk.S, rowLabels: ['In lying\nsnow', '', 'Without\nany', ''], about });
  for (const [k, dry] of [false, true].entries()) {
    // Once to see how long it takes, and again for the pictures.
    let whole = null;
    for (const shown of [false, true]) await snowScene(designs, `own:${id}:${dry}`, {}, [[id, 'floor', x]], async o => {
      if (!dry) { await o.pass(5.1 * 60 * 1000); await o.play(20 * 1000); }
      const me = o.stands(id), from = o.now();
      let over = false;
      o.plays(me, async g => { await playInSnow(g); over = true; });
      if (!shown) { while (!over) { if (o.now() - from > LONGEST) throw new Error(`${id} never ends`); await o.play(16, 16); } whole = o.now() - from; return; }
      for (let i = 0; i < frames; i++) {
        while (o.now() - from < whole * i / (frames - 1)) await o.play(16, 16);
        const cell = sheet.open(2 * k + Math.floor(i / cols), i % cols);
        inCell(sheet.ctx, cell, o.show);
        drawText(sheet.ctx, `${((o.now() - from) / 1000).toFixed(1)}s`, cell.x + 5, cell.y + 5, SMALL, '#FFFFFF');
      }
    }, { ...desk, dry });
  }
  return sheet;
}
// Their snowball fight in the snow (engine/weather/fight.js), by two pairs that couldn't be less alike: what can become of a throw, and both ends. A row is a stretch of one:
// [label, its throws, whether the loser wants the last word, from when to when (ms; below 0: from its end)].
const FIGHTERS = [['Clawd and\nNibbles', ['clawd', 0], ['bat', 0]], ['A snail and\nKrampus, big', ['snail', 0], ['krampus', 1]]];
const THROWS = [['A hit', ['hit', 'hit', 'hit'], false, 900, 3300], ['Too high', ['high', 'hit', 'hit', 'hit'], false, 900, 3300], ['Too short', ['short', 'hit', 'hit', 'hit'], false, 900, 3300],
  ['The loser\nsits down', ['hit', 'hit', 'hit'], false, -3900, -100], ['Or wants the\nlast word', ['hit', 'high', 'hit'], true, -9300, -300]];
async function snowballFightsSheet(designs) {
  const S = 3, w = 100, h = 60, cols = 9, desk = { ...SNOWY, S, w, h, floor: h - 6, ground: true, effects: true, balls: false, sparks: true };
  const rows = FIGHTERS.flatMap(([who, ...two]) => THROWS.map(([label, goes, lastWord, from, to]) => ({ who, two, label, goes, lastWord, from, to })));
  const sheet = makeSheet({ file: 'weather-snowball-fights.png', group: 'Weather', title: 'A snowball fight in the snow', rows: rows.length, cols, cellW: w * S, cellH: h * S, rowLabels: rows.map(({ who, label }) => `${who}:\n${label}`),
    about: 'While snow lies, two that stand in it have a snowball fight now and then, whoever they are, and either can win. They throw in turns: a ball hits and leaves its snow on them, flies over one that ducks, or plops into the snow between them. Whoever was hit twice sits down in the snow, and both laugh, or wants the last word, with a ball much too big.' });
  for (const [r, { who, two, label, goes, lastWord, from, to }] of rows.entries()) {
    // (The left one begins, but where the row shows the end: there it loses.)
    const begins = from < 0 ? 1 : 0, game = { begins, throws: goes.map((what, i) => ({ by: (begins + i) % 2, goes: what, cross: r % 2 === 0 })), loser: 1 - begins, lastWord };
    // Once to see how long it takes, where a row counts from the end.
    let long = from < 0 ? null : 0;
    for (const looks of from < 0 ? [false, true] : [true]) await snowScene(designs, `snowball fight:${who}:${label}`, {}, two.map(([id, size], i) => [id, 'floor', w / 2 + (i ? 27 : -27), size]), async o => {
      await o.pass(70 * 1000);
      const [me, friend] = two.map(([id], i) => o.stands(id, !i));
      let over = false;
      hooks.playWith(me, [friend], async gs => { await snowFight(...gs, game); over = true; });
      let at = 0;
      const on = async ms => { while (at < ms && !(over && ms === Infinity)) { if (at > 30000) throw new Error('A snowball fight that never ends'); await o.play(16, 16); at += 16; } };
      if (!looks) { await on(Infinity); long = at; return; }
      for (let c = 0; c < cols; c++) { await on((from < 0 ? long : 0) + from + (to - from) * c / (cols - 1)); inCell(sheet.ctx, sheet.open(r, c), o.show); }
    }, desk);
  }
  return sheet;
}
// (`desk.atYou`: with the big ones for the person, o.big(). `desk.ball`: with the snowball, for a hand of its own: o.point, grab, moves and drop, in units from the upper left corner. `effects`: props and effects show, as they
// do with the ball. `still`: the snow comes to lie on those that keep still, too; elsewhere they are only put there for the moment that is shown.
// `ground`: 'floor' is the top of a window far wider than the picture: there snow lies everywhere, while on the floor there are drifts with nothing between them.
// `balls`: false, and there is none until o.withBall(). `sparks`: effects are drawn between two pictures, too, so that no old one is left for the next.)
const RUB = 16;                // how far the pointer goes to and fro for a ball of its own (units)
async function snowScene(designs, seed, windows, standing, scene, desk = SNOWY) {
  const { S, w, h, floor, sky, started = 0 } = desk, effects = desk.ball || desk.effects, noon = Date.UTC(2026, 11, 22, 12);
  clock.reset(START, seedOf(seed));
  Object.assign(env, { S, W: w * S, H: h * S });
  let wall = noon;
  const o = { windows,
    // On, frame by frame; `pass` goes through a longer time in few frames.
    async play(ms, wallMs = 33) { for (let t = 0; t < ms; t += wallMs) { await clock.step(Math.min(wallMs, 33)); wall += Math.min(wallMs, ms - t); refreshWorld(); weather.step(clock.now()); env.ctx = scratch; weather.drawBehind(clock.now());
      for (const me of here()) { morph(me, clock.now()); drawCompanion(me, clock.now()); }
      if (desk.still) weather.drawFeet(clock.now()); if (desk.ball) weather.drawFront(clock.now());
      if (desk.sparks) fx.draw(clock.now()); } },
    pass: ms => o.play(ms, 1900),
    // Somebody sets out along what it stands on, to x units from the left: { over, done(): what share of the way is behind it }.
    walk(id, x) {
      const one = who.find(o => o.me.design.id === id), { me } = one, from = me.x, ledge = ledgeOf(one.on), way = { over: false, done: () => (me.x - from) / (x * S - from) };
      walking.add(me); arrive(me, { ledge, dx: from - ledge.geom().x1, rest: 'stand' });
      travelTo({ ledge, dx: x * S - ledge.geom().x1, rest: 'stand' }, startRun(me), 'walk').then(() => { way.over = true; }, e => { way.over = true; if (!(e instanceof Cancelled)) throw e; });
      return way;
    },
    show(ctx) {
      const now = clock.now(), all = here();
      ctx.fillStyle = sky; ctx.fillRect(0, 0, env.W, env.H);
      ctx.fillStyle = desk.desk; ctx.fillRect(0, floor * S, env.W, env.H - floor * S);
      for (const { id, l, t, r, b } of boxes()) if (id !== 'ground') { const [page, bar] = id === 'c' ? desk.dark : desk.window; ctx.fillStyle = page; ctx.fillRect(l, t, r - l, b - t); ctx.fillStyle = bar; ctx.fillRect(l, t, r - l, 7 * S); if (id === 'page') drawPage(ctx, l, t + 7 * S, r - l, b - t - 7 * S, desk.ink); }
      env.ctx = ctx; weather.drawBehind(now);
      if (effects) drawStage(now);
      for (const me of all) drawCompanion(me, walking.has(me) ? now : STILL_AT);
      weather.drawFeet(now);
      if (effects) { drawStageFront(now); fx.draw(now); }
      weather.drawFront(now);
      if (hand.x !== null) drawPointer(ctx, hand.x, hand.y);
    },
    now: () => clock.now(),
    big: () => big,
    // It is there for what comes: at rest on the floor. `alone`: and nobody else is.
    stands(id, alone = true) {
      const { me, on, dx } = who.find(o => o.me.design.id === id), ledge = ledgeOf(on);
      cast.splice(0, alone ? cast.length : 0, me);
      arrive(me, { ledge, dx: ((on === 'floor' ? 0 : o.windows[on][0]) + dx) * S - ledge.geom().x1, rest: 'stand' }); snapShape(me);
      return me;
    },
    // That one is gone, or all of them are.
    goes(id) { const [{ me }] = who.splice(who.findIndex(o => o.me.design.id === id), 1); me.gen++; if (cast.includes(me)) cast.splice(cast.indexOf(me), 1); },
    leave() { for (const { me } of who) me.gen++; who.length = cast.length = 0; },
    plays: (me, script) => plays(me, script),
    // Whether snow lies at the bottom, too.
    bottom: on => o.choose({ bottom: on }),
    // Anything else about the shower that is on.
    choose(more) { weather.set({ kind: 'snow', often: 'only when asked for', started: noon + started, bottom: true, ...more }); },
    withBall() { weather.set({ kind: 'snow', often: 'only when asked for', started: noon, bottom: true }); },
    // It rests there until a snowball is wanted, and makes it: when it began to.
    async asks(id) {
      const me = o.stands(id);
      for (let k = 0; k < 200; k++) {
        const script = hooks.weather.notice(me);
        if (script) { plays(me, script); return clock.now(); }
        await o.play(16, 16);
      }
      throw new Error(`${id} never makes a snowball`);
    },
    // One of the person's own lies there: rubbed together (engine/weather/rub.js) where nobody stands, and the pointer is where it was before.
    async lies() {
      const { x: was, y: up } = hand, { on, x, y, to } = toRub();
      const { deep } = SNOW_WEATHER.press, ledge = ledgeOf(on);
      for (let k = -8; k < 32; k++) { const at = (x + to * k) * S, lies = hooks.weather.depthAt(ledge, at); if (lies > deep - 0.5) hooks.weather.take(ledge, at, lies - deep + 0.5); }
      await o.play(1200, 33);
      o.point(x, y - 14);
      for (const k of [0, 1, 0, 1]) await o.moves(x + to * RUB * k, y - 2, 240);
      for (let k = 0; hooks.weather.ball()?.state !== 'lying'; k++) { if (k > 200) throw new Error('No snowball rolls together'); await o.play(33); }
      if (was === null) { hand.x = hand.y = null; pointerInput({ type: 'out' }, clock.now()); } else o.point(was / S, up / S);
    },
    point(x, y) { Object.assign(hand, { x: x * S, y: y * S }); pointerInput({ type: 'move', x: hand.x, y: hand.y }, clock.now()); hand.holds?.move({ x: hand.x, y: hand.y }); },
    grab() { const { x, y } = hooks.weather.ball(); o.point(x / S, y / S); hand.holds = hand.things.get('snowball').down({ x, y }); },
    // Where the snow on a window is highest; and into the snow there, where a hill can be pressed into.
    top: (on = 'a') => { const [l, , r] = o.windows[on], all = Array.from({ length: r - l - 30 }, (_, k) => l + 15 + k); return all.reduce((best, x) => (hooks.weather.depthAt(ledgeOf(on), x * S) > hooks.weather.depthAt(ledgeOf(on), best * S) ? x : best)); },
    press(x, y) {
      o.point(x, y);
      hand.holds = [...hand.things.values()].find(thing => thing.lets && thing.box()?.some(b => hand.x >= b.x && hand.x <= b.x + b.width && hand.y >= b.y && hand.y <= b.y + b.height))?.down({ x: hand.x, y: hand.y }) ?? null;
      if (!hand.holds) throw new Error(`No hill to press into at ${x}, ${y}`);
    },
    // The middle of each hill that can be pressed into now; and whatever else takes a press there.
    hills: () => [...hand.things.values()].filter(thing => thing.lets).flatMap(thing => thing.box() ?? []).map(b => ({ x: (b.x + b.width / 2) / S, y: (b.y + b.height / 2) / S })),
    grabs(which) { hand.holds = [...hand.things.values()].find(thing => which.test(thing.id) && thing.box())?.down({ x: hand.x, y: hand.y }) ?? null; if (!hand.holds) throw new Error(`Nothing to grab: ${which}`); },
    async moves(x, y, ms) { const x0 = hand.x / S, y0 = hand.y / S; for (let t = 16; t <= ms; t += 16) { await o.play(16, 16); o.point(x0 + (x - x0) * t / ms, y0 + (y - y0) * t / ms); } },
    drop() { hand.holds.up({ x: hand.x, y: hand.y }); hand.holds = null; },
  };
  // Where one can be: which edge, from where to which side the pointer goes (1: right) and how high up that edge is. There is snow enough for it all along, and nobody where the ball rolls together.
  const toRub = () => {
    const edges = [...Object.entries(o.windows).map(([on, [l, t, r]]) => [on, l, r, t]), ['floor', 0, w, floor]].filter(([on]) => ledgeOf(on));
    for (const [on, l, r, y] of edges) for (let x = l + 6; x < r - 6; x++) for (const to of [1, -1]) {
      const end = x + to * (RUB + 18), from = Math.min(x + to * RUB, end), last = Math.max(x + to * RUB, end);
      if (end < l + 4 || end > r - 4 || here().some(me => Math.abs(me.y - y * S) < 1 && me.x + (me.shape.bw / 2 + 2) * me.s > from * S && me.x - (me.shape.bw / 2 + 2) * me.s < last * S)) continue;
      if (Array.from({ length: RUB + 14 }, (_, k) => hooks.weather.depthAt(ledgeOf(on), (x + to * k) * S)).every(deep => deep >= 0.8)) return { on, x, y, to };
    }
    throw new Error('Nowhere to rub a snowball together');
  };
  const plays = (me, script) => { walking.add(me); script(startRun(me)).catch(e => { if (!(e instanceof Cancelled)) throw e; }); };
  const hand = { x: null, y: null, things: new Map(), holds: null };
  const ledgeOf = on => (on === 'floor' && !desk.ground ? FLOOR : discoverLedges().find(edge => edge.ownerId === (on === 'floor' ? 'ground' : on)));
  const boxes = () => Object.entries({ ...(desk.ground && { ground: [-w, floor, 2 * w, h + 20] }), ...o.windows }).map(([id, [l, t, r, b]], i) => ({ id, z: i + 1, l: l * S, t: t * S, r: r * S, b: b * S }));
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, ceiling: 0, floor: { x1: 0, x2: env.W, y: (desk.ground ? h + 10 : floor) * S, z: 99 }, occluders: boxes(),
    surfaces: boxes().map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t })) }) });
  // (Who stands on a window that isn't there isn't there either.)
  const who = standing.map(([id, on, dx, size = 0]) => { const me = makeCompanion(designs[id], S); me.size = size; me.s = scaleOf(me); return { me, on, dx }; }), walking = new Set();
  const here = () => who.filter(({ on }) => on === 'floor' || o.windows[on]).map(({ me, on, dx }) => { if (!walking.has(me)) { const [l, t] = o.windows[on] ?? [0, floor]; me.x = Math.round((l + dx) * S); me.y = t * S; } return me; });
  let big = null;
  const weather = createWeather({ cast: here, ...(desk.atYou && { bigSnow: { alone: () => true } }), idle: () => 0, saving: () => false, wallNow: () => wall, dances: () => ({ dance, BPM }), report: e => { throw e; },
    ...(desk.ball && { things: { add: thing => { hand.things.set(thing.id, thing); }, remove: thing => { hand.things.delete(thing.id); }, open: () => false, lets() {} }, hittable: () => 'yes', hintDue: () => true, resting: () => Infinity,
      // (One on its way stands there then.)
      strike(me, { start }) { if (!me.anchor && me.along) arrive(me, { ledge: me.along, dx: me.x - me.along.geom().x1, rest: 'stand' }); plays(me, g => start(g, { anchor: me.anchor, inAir: !me.anchor })); return true; } }) }, desk.atYou && { createBig: its => (big = createBig(its)) });
  if (effects) { resetPointer(); fx.clear(); props.clear(); }
  // (Two that do something together have a run each, as the runtime gives them.)
  const { playWith, snowRun, handBusy } = hooks;
  // (And for the big snowballs everybody has one that begins by itself.)
  Object.assign(hooks, { snowRun: (me, script) => { if (script) plays(me, script); return true; }, handBusy: () => false });
  hooks.playWith = (me, others, script) => { const all = [me, ...others]; for (const one of all) walking.add(one); script(all.map(startRun)).catch(e => { if (!(e instanceof Cancelled)) throw e; }); return true; };
  try {
    if (!desk.dry) weather.set({ kind: 'snow', often: 'only when asked for', started: noon + started, bottom: true, atYou: 'all', ...(desk.balls === false && { balls: false }) });
    await scene(o);
  } finally {
    Object.assign(hooks, { playWith, snowRun, handBusy });
    weather.destroy(); initWorld(emptyDesk); if (effects) { for (const { me } of who) me.gen++; await clock.step(33); resetPointer(); fx.clear(); props.clear(); cast.length = 0; } }
}
// A page full of text, as somebody reads it.
const WORDS = 'The snow began a little after noon. At first there were only a few flakes, and nobody looked up from what they were doing. Then the roofs turned white, and after them the fences, the parked bicycles and the bench under the lime tree. By three the street had gone quiet. A dog stood at the corner and barked at the sky, and a child in a red coat caught a flake on a glove and carried it inside to show it to someone, who said that it was very fine indeed.';
function drawPage(ctx, x, y, w, h, ink) {
  const lines = wrap(`${WORDS} ${WORDS} ${WORDS}`, SMALL, w - 48), high = SMALL * 9;
  for (let k = 0; k < lines.length && y + 20 + (k + 1) * high < y + h - 16; k++) drawText(ctx, lines[k], x + 24, y + 20 + k * high, SMALL, ink);
}
// A pointer as most screens have it, its tip at (x, y).
const POINTER = ['#', '##', '#o#', '#oo#', '#ooo#', '#oooo#', '#ooooo#', '#oooo###', '#o#oo#', '##.#oo#', '#...#oo#', '....###'];
function drawPointer(ctx, x, y, u = 2) {
  POINTER.forEach((row, r) => [...row].forEach((k, c) => { if (k === '.') return; ctx.fillStyle = k === '#' ? '#15161A' : '#FFFFFF'; ctx.fillRect(Math.round(x) + c * u, Math.round(y) + r * u, u, u); }));
}

// ---------- animations ----------
const FRAME = 16;            // ms per frame, like a 60 Hz screen
const START = 100000;        // the clock's reading when a recording starts
const TAIL = 250;            // keep going a little after the action ends, so it settles
const LONGEST = 40000;       // an action still running after this is a bug

// Where a recording happens: the floor, plus blocks (windows seen from the side) to stand on.
// Sizes are in companion pixels; a block's `rise` is how far its top is above the floor. One that
// hangs in the strip (its `hangs(design)`: a bat roosting) gets a shelf up in the air to hang from.
const SHELF = [4, 40, 22];       // from, to, and how high above the floor its underside is
const sleepHangs = design => !!ability(sleepStyle(design))?.hangs;   // its way of sleeping hangs ("hangs" in the ability)
function makeWorld(strip, design = null) {
  const S = strip.S, k = strip.k || 1;
  whole = !!strip.whole;                       // the picture is the whole screen, up to its right edge (without a sandcastle)
  env.S = S; env.W = strip.w * S + (whole ? 0 : 200 * S); env.H = strip.h * S;   // the sandcastle stays outside the picture
  const [a, b, rise] = SHELF.map(v => v * k * S);
  shelf = design && strip.hangs?.(design) ? { id: 'shelf', ownerId: null, x1: a, x2: b, y: floorY() - rise, room: rise } : null;
  dragged = null;
  if (strip.drags) dragTo(strip, 0); else refreshWorld();
  const blocks = (strip.blocks || []).map(([x1, x2, rise], i) => ({
    x1: x1 * S, x2: x2 * S, rise: rise * S,
    ledge: { id: `block${i}`, ownerId: null, kind: 'edge', weight: 1, geom: () => ({ x1: x1 * S, x2: x2 * S, y: floorY() - rise * S }) },
  }));
  return { S, k, w: strip.w * S, h: strip.h * S, sky: strip.sky, blocks, floor: FLOOR, shelf };
}

// A window that a person drags (`drags` in a strip): from and to, and how high its top and its bottom are above the floor, at first, and
// how far to the side it is after so many ms (`way`). What becomes of who is on it is up to the runtime (runtime/shake.js), whose
// runs and settling are only this much here.
const LIFE = 5;                  // a desktop is so many times as wide as such a picture, and windows are dragged so much further there
function dragTo({ drags: { window: [x1, x2, top, bottom], way } }, ms) {
  const { S } = env, x = way(ms) * S;
  dragged = { id: 'dragged', z: 5, l: x1 * S + x, t: floorY() - top * S, r: x2 * S + x, b: floorY() - bottom * S, look: { at: clock.now(), x: x * LIFE, y: 0, w: null, h: null } };
  refreshWorld();
}
function shakes(failed) {
  const run = (c, action, { settling }) => { const g = startRun(c); tick(g).then(() => { settling(); return action(g); }).catch(e => { if (!(e instanceof Cancelled)) failed(e); }); };
  const settle = c => { Object.assign(c, { moving: false, dest: null, along: null, sleeping: false, bob: 0, alpha: 1 }); resetPose(c); setShape(c, 'normal'); snapShape(c); };
  return createShake({ run, settle, here: () => true, mates: () => [], stood: () => null });
}

// A strip's world made k times bigger (in companion pixels) for a big companion, drawn with
// smaller pixels so the picture stays about the same size.
function zoomed(strip, k) {
  if (k === 1) return strip;
  return { ...strip, k, S: Math.max(1, Math.floor(strip.S / k)), w: strip.w * k, h: strip.h * k,
    start: [strip.start[0], strip.start[1] * k], blocks: (strip.blocks || []).map(([a, b, c]) => [a * k, b * k, c * k]) };
}
const zoomFor = design => { const { w, h } = sizeOf(design); return Math.max(1, Math.ceil(Math.max(w, h) / 20)); };

function drawWorld(ctx, world) {
  if (world.sky) { ctx.fillStyle = world.sky; ctx.fillRect(0, 0, world.w, world.h); }      // (what is white shows on it)
  for (const b of world.blocks) {
    const top = floorY() - b.rise;
    ctx.fillStyle = BLOCK; ctx.fillRect(b.x1, top, b.x2 - b.x1, b.rise);
    ctx.fillStyle = BLOCK_TOP; ctx.fillRect(b.x1, top, b.x2 - b.x1, 2 * world.S);
  }
  if (dragged) {
    const { l, t, r, b } = dragged;
    ctx.fillStyle = BLOCK; ctx.fillRect(l, t, r - l, b - t);
    ctx.fillStyle = BLOCK_TOP; ctx.fillRect(l, t, r - l, 2 * world.S);
  }
  const q = world.shelf;
  if (q) { ctx.fillStyle = BLOCK; ctx.fillRect(q.x1, q.y - 3 * world.S, q.x2 - q.x1, 3 * world.S); ctx.fillStyle = BLOCK_TOP; ctx.fillRect(q.x1, q.y - world.S, q.x2 - q.x1, world.S); }
  ctx.fillStyle = GROUND; ctx.fillRect(0, floorY(), world.w, 2);
}

// Where the pictures of a strip begin (ms): at its start, or where its run says so (world.begins()).
let begins = 0;

// Runs one recording from the start. onFrame(elapsed, draw) is called on every frame; draw(ctx)
// paints the moment. A row can bring others along (row.with: [{ design, start }], put down at
// their own starts): strip.run gets their run tokens too, run(g, world, others). strip.mode: the screen's mode while it plays (modes.js). Every frame is drawn (into a scratch canvas when nobody keeps it), because
// drawing records where the companion's hands are, which some actions use.
const scratch = document.createElement('canvas').getContext('2d');
async function play(strip, row, onFrame) {
  clock.reset(START, seedOf(`${strip.id}:${row.label}`));
  resetPointer();                                    // each recording has its own pointer input
  fx.clear(); props.clear();
  const world = makeWorld({ ...strip, ...row.scene }, row.design);
  scratch.canvas.width = world.w; scratch.canvas.height = world.h;
  const me = makeCompanion(row.design, world.S);
  row.setup?.(me);
  const putDown = (c, [ledgeName, at]) => {
    const ledge = ledgeName === 'floor' ? FLOOR : world.blocks[ledgeName]?.ledge ?? discoverLedges().find(l => l.id === ledgeName);
    arrive(c, { ledge, dx: at * world.S - ledge.geom().x1, rest: 'stand' });
    snapShape(c);
  };
  putDown(me, row.scene?.start ?? strip.start);
  const others = (row.with || []).map(o => { const c = makeCompanion(o.design, world.S); putDown(c, o.start); return c; });
  const everyone = [...others, me];
  cast.splice(0, cast.length, ...everyone);           // they're the ones on screen (so they see each other)
  setMode(strip.mode, cast);
  const g = startRun(me), t0 = clock.now();
  begins = 0;
  world.begins = () => { begins = clock.now() - t0; };
  let done = false, failed = null;
  (async () => {
    try { await strip.run(g, world, others.map(startRun)); } catch (e) { if (!(e instanceof Cancelled)) failed = e; }
    done = true;
  })();
  const shake = strip.drags && shakes(e => { failed = e; });
  const draw = ctx => {
    const letUp = shake?.braces();
    env.ctx = ctx; drawWorld(ctx, world); drawStage(clock.now());
    for (const c of everyone) drawWhole(c, clock.now());
    drawStageFront(clock.now()); fx.draw(clock.now());
    letUp?.();
  };
  let doneAt = null;
  for (;;) {
    const elapsed = clock.now() - t0;
    for (const c of everyone) skinEffects(c, clock.now());
    if (!onFrame(elapsed, draw)) draw(scratch);
    if (failed) throw new Error(`${strip.id}, ${row.label}: ${failed.message}`);
    if (done && doneAt === null) doneAt = elapsed;
    const end = strip.ms ?? (doneAt !== null ? doneAt + TAIL : Infinity);
    if (elapsed >= end) { for (const c of everyone) c.gen++; await clock.step(FRAME); dragged = null; return end; }
    if (elapsed > (strip.longest ?? LONGEST)) throw new Error(`${strip.id}, ${row.label}: still running after ${(strip.longest ?? LONGEST) / 1000} s`);
    await clock.step(FRAME);
    if (shake) { dragTo(strip, clock.now() - t0); shake.step(); for (const c of everyone) fallOn(c, clock.now()); }
    for (const c of everyone) {
      morph(c, clock.now());
      if (c.anchor && !c.moving) { const pt = spotPoint(c, c.anchor); if (pt) { c.x = pt.x; c.y = pt.y; } }
    }
  }
}

// Records one row of frames: n moments of `strip` for `row` (a companion), in row r of the sheet
// (and the rows under it, `per` frames to a row). Fixed-length strips are sampled across their
// length; the others across the whole action. The world sits on the bottom of each cell, so
// worlds of different sizes line up.
async function recordRow(sheet, r, strip, row, n, per = n) {
  const total = strip.ms ?? await play(strip, row, () => false), from = begins;
  const times = row.moments?.(total) ?? Array.from({ length: n }, (_, i) => (strip.ms ? (i * total) / n : from + (i * (total - from)) / (n - 1)));
  let k = 0;
  await play(strip, row, (elapsed, draw) => {
    if (k >= n || elapsed < times[k]) return false;
    const cell = sheet.open(r + Math.floor(k / per), k % per), dy = cell.h - strip.h * strip.S;
    inCell(sheet.ctx, cell, ctx => { ctx.translate(0, dy); draw(ctx); });
    drawText(sheet.ctx, `${(elapsed / 1000).toFixed(2)}s`, cell.x + 5, cell.y + 5, SMALL, MUTED);
    while (k < n && elapsed >= times[k]) k++;
    return true;
  });
}

// A strip: one row per companion that can do it, each frame labelled with its time. A long one
// wraps its frames onto several rows (`wrap`: frames to a row).
async function stripSheet(strip, designs, file = `animations/${strip.id}.png`) {
  const rows = strip.rows ? await strip.rows(designs) : Object.values(designs).map(design => ({ design, label: design.name }));
  await importMoves(rows.map(row => row.design).filter(Boolean));           // (a test skin is in no folder: its moves come here)
  const per = strip.wrap || strip.frames, lines = Math.ceil(strip.frames / per);
  const sheet = makeSheet({
    file, group: 'Animations', title: strip.title, about: strip.about,
    rows: rows.length * lines, cols: per, cellW: strip.w * strip.S, cellH: strip.h * strip.S,
    rowLabels: rows.flatMap(r => [r.label, ...Array(lines - 1).fill('')]),
  });
  for (const [r, row] of rows.entries()) await recordRow(sheet, r * lines, strip, row, strip.frames, per);
  return sheet;
}

// Spots at x companion pixels from the left of the picture (before any zooming out).
const floorSpot = (x, world) => ({ ledge: FLOOR, dx: x * world.k * world.S, rest: 'stand' });
const blockSpot = (i, x, world) => { const b = world.blocks[i]; return { ledge: b.ledge, dx: x * world.k * world.S - b.x1, rest: 'stand' }; };

// How it rests as the snow begins: on the narrow window (sit, lounge), against the wall, side-on, in open air, hanging.
function restAs(me, how, world) {
  const wall = { id: 'wall', kind: 'edge', win: null, weight: 0, geom: () => ({ ...FLOOR.geom(), wallX: world.blocks[1].x1 }) }, air = { x: me.x, y: me.y - 8 * me.s };
  const spot = { sit: () => ({ ...blockSpot(0, 13, world), rest: 'sit' }), lounge: () => ({ ...blockSpot(0, 13, world), rest: 'lounge' }), hang: () => hangSpot(me, { near: me }),
    lean: () => ({ ledge: wall, base: FLOOR, wallSide: 'R', dx: 0, rest: 'lean' }),
    air: () => ({ ledge: { id: 'air', kind: 'air', win: null, weight: 0, geom: () => ({ x1: air.x, x2: air.x, y: air.y }) }, dx: 0, rest: 'air' }) }[how]?.();
  if (spot) arrive(me, spot);
  if (how === 'side') setShape(me, 'side', 'side', -1);
  snapShape(me);
}

// What hits it, and what it does about that (engine/weather/hits.js): a snowball `r` units thick that comes from its left, or (none) the snow off a
// window above it. The reaction runs as the runtime's strike has it: whoever slept is awake, and one that hangs lets go when it's over.
async function hitBy(g, r) {
  const { me } = g, S = env.S, contact = { asleep: me.sleeping, hanging: me.anchor?.rest === 'hang', anchor: me.anchor, inAir: !me.anchor };
  let reaction = null;
  const hits = createHits({ kind: SNOW_WEATHER, host: { cast: () => cast, hittable: () => 'yes', strike: (_, it) => { reaction = it; return true; } } });
  if (r) {
    const mid = (me.bbox.t + me.bbox.b) / 2, to = me.bbox.l - r * S / 2, ball = bigSnowball(me, { r: r * S / me.s });
    await animate(260, g, t => { Object.assign(ball, { x: to - (1 - t) * 24 * S, y: mid + r * S - 14 * S * t * (1 - t), angle: 5 * t }); });
    props.delete(ball);
    splat(to, mid, S);
    hits.hit(me, { x: to, y: mid, r, vx: 90 * S, vy: 10 * S });
  } else {
    const clumps = createClumps(SNOW_WEATHER), bury = createBury({ kind: SNOW_WEATHER, cast: () => cast, hits }), top = me.bbox.t - 16 * S;
    drop(clumps, [-5, -1, 3, 6].map((x, i) => ({ x: me.x + x * S, y: top - (i % 2) * 3 * S, units: 4, got: 0, to: null, toY: me.y })), S);
    let last = clock.now();
    props.add({ kind: 'falling', drawFront(now) { bury.step(clumps, stepClumps(clumps, S, env.H, now - last)); last = now; drawClumps(clumps, S); } });
    for (const until = clock.now() + 1500; !reaction && clock.now() < until;) await tick(g);
  }
  if (!reaction) { await wait(2400, g); return; }
  if (contact.asleep) { me.sleeping = false; applyRest(me, me.anchor); }
  await reaction.start(g, contact);
  if (me.anchor?.rest === 'hang') { me.anchor = null; me.rot = 0; }
  if (!me.anchor) await fallDown(g);
}
// Where it is when it's hit: standing, close to the end of a narrow window, asleep, on its way through the air, or as restAs has it.
function hitAs(me, how, world) {
  if (how === 'edge') arrive(me, blockSpot(0, 17, world));
  else if (how === 'asleep') { me.sleeping = true; me.pose.eyes = 'sleep'; }
  else if (how === 'air') { me.anchor = null; me.moving = true; me.y -= 18 * me.s; }
  else restAs(me, how, world);
}
const HIT_CAST = ['clawd', 'bit', 'zeus', 'snowman', 'docker', 'ghost', 'snail', 'almost', 'clippy', 'medusa', 'spider', 'goldfish', 'duck', 'byte', 'yoyo', 'origami', 'loose-shadow', 'chrome', 'cat', 'bat', 'fox', 'terminal'];
const HIT = { S: 3, w: 72, h: 46, sky: SNOWY.sky, start: ['floor', 42], blocks: [[2, 26, 16], [70, 72, 40]], hangs: design => design.id === 'bat' };
const hitRows = rows => ds => rows.map(([id, how, size = 0]) => ({ design: ds[id], label: [ds[id].name, { edge: 'at the edge', asleep: 'asleep', air: 'in the air', hang: 'hanging', sit: 'sitting', lean: 'leaning' }[how],
  { '-1': 'tiny', 2: 'huge' }[size]].filter(Boolean).join('\n'), setup: me => { me.stripRest = how; me.size = size; } }));

// Who throws a file in file basketball, and to whom: [thrower, catcher, words, where the catcher is, the thrower's size].
const SHOTS = [['clawd', 'explorer', '', 80], ['medusa', 'recycle-bin', 'to the left', 8], ['dino', 'explorer', 'to the left', 8], ['leprechaun', 'recycle-bin', '', 80], ['terminal', 'explorer', 'tiny', 80, -2], ['terminal', 'explorer', 'huge', 80, 2]];

// A stand-in party for the dance strips: the music plays from the moment the strip starts.
function music() {
  const t0 = performance.now(), beatMs = 60000 / BPM;
  return { host: null, t0, beatMs, on: true, live: () => true,
    beat: now => { const k = Math.max(0, now - t0); return { n: Math.floor(k / beatMs), f: (k % beatMs) / beatMs }; } };
}

const ACT = { S: 4, w: 36, h: 28, frames: 8, start: ['floor', 18] };

// One attack with a weapon of the player skins, on another companion that far off: options are attackOnce's (engine/fights.js), and odds how
// likely the mace's second and third landing hit.
const weaponRow = (move, skin, what, foe, at, options = {}) => ({ design: testDesign(skin), label: `${{ gardener: 'Gardener', keeper: 'Lighthouse\nkeeper', knight: 'Knight' }[skin]}\n${what}`,
  with: [{ design: foe, start: ['floor', at] }], setup: me => { registerAbilities({ playerfight }); me.shows = { move, after: 200, ...options }; } });
const WEAPON = { S: 3, frames: 24, wrap: 8, longest: 20000,
  async run(g, w, [foe]) {
    const { odds, ...options } = g.me.shows, usual = RISE.odds;
    RISE.odds = odds ?? usual;
    try { await fights.attackOnce(g, foe, { ...options, area: pictureOf(w), ledges: () => [FLOOR] }); } finally { RISE.odds = usual; }
  } };
// What a player skin has with it beside its weapons (abilities/playerextras.js), in a duel of its own. begins and shown: from when the
// pictures are, and when all of it has been seen (after: ms more); hits: how many each of them takes.
const extraRow = (extra, skin, what, foe, at, options) => ({ ...weaponRow(null, skin, what, foe, at), setup: me => { registerAbilities({ playerfight }); me.shows = { extra, after: 500, ...options }; } });
const EXTRA = { S: 3, longest: 60000,
  async run(g, w, [foe]) {
    const { extra, hits = [3, 3], begins = () => false, shown, after } = g.me.shows, usual = { ...DRAWN };
    Object.assign(DRAWN, { id: { [g.me.design.id]: extra }, late: false });
    try {
      const fight = fights.duel(g, foe, { hits, area: pictureOf(w), ledges: () => [FLOOR] }), D = fights.duelOn(), me = g.me, tell = D.f.get(me).kit.extra;
      fight.catch(() => {});
      let was = false, at = Infinity;
      while (D.live() && clock.now() < at + after) {
        const now = begins(D, me, foe.me);
        if (now && !was && at === Infinity) w.begins();       // (what comes after it is still part of it)
        was = now;
        if (at === Infinity && shown(D, me, foe.me, tell)) at = clock.now();
        await tick(g);
      }
      if (at === Infinity) throw new Error(`Never used: ${extra}`);
      D.over = true;                                 // (nobody waits for how it ends)
      if (extra === 'armor') await wait(700, g);
    } finally { Object.assign(DRAWN, usual); }
  } };
const TRAVEL_UP = { S: 3, w: 64, h: 60, frames: 7, start: ['floor', 8], blocks: [[30, 62, 32]] };
const DUEL = { S: 3, w: 100, h: 46, frames: 18, wrap: 6, start: ['floor', 26], longest: 100000 };   // a whole fight, over three rows
// Two player skins with their beds (abilities/playerbedfight.js): all of it, or from one thing that happens in it to another (what is told there, by
// name; from 'ready': once they fight; whose: for whom that has to happen, 0 the left one, 1 the other), and a bit: { from, until, whose, after ms }. ready(D, sides, blow) puts it as it is to be then, blow(q) beats one of them.
// rules: other ones for this one (without any, they have nothing with them but their swords and blocks), nth: another course of the same.
const BEDFIGHT = { S: 2, w: 186, h: 76, frames: 30, wrap: 6, longest: 90000, start: ['floor', 72],
  async run(g, w, [foe]) {
    const { from, until, whose = null, after = 300, ready = () => {}, rules = {}, nth = 0 } = g.me.shows, usual = { ...bedRules };
    Object.assign(bedRules, { ends: ['row', 'run', 'top', 'caught'], brings: [], rush: 0 }, rules);
    for (let i = 0; i < nth; i++) Math.random();
    try {
      let failed = null, begun = false, done = false;
      const fight = fights.duel(g, foe, { beds: true, area: pictureOf(w) }), D = fights.duelOn(), ids = [g, foe].map(({ me }) => me.design.id), told = what => D.beds.told?.find(q => q.what === what), last = () => until && D.beds.told?.find(q => q.what === until && (whose === null || q.who === ids[whose]));
      const blow = q => { const S = D.support.standIn(D, q.foe.me, q.me); S.close = false; S.power = q.f.hp; S.hit = 1; S.done = true; if (q.f.hp > 0) q.f.hurt = null; };
      fight.catch(e => { failed = e; }).finally(() => { done = true; });
      while (!done && !(last() && seenFor(last(), after))) {
        if (!begun && Number.isFinite(D.endAt)) { begun = true; if (from === 'ready') w.begins(); ready(D, D.beds.sides, blow); }
        await tick(g);
        D.apart(clock.now());                                            // (the runtime does that in every frame: what they stand on, and how they move)
        if (from && told(from) && !told(from).shown) { told(from).shown = true; w.begins(); }
      }
      if (failed) throw failed;
      if (!told('built')) throw new Error('No beds');
    } finally { Object.assign(bedRules, usual); }
  } };
const seenFor = (it, ms) => clock.now() - (it.seen ??= clock.now()) >= ms;
const bedRow = (a, b, what, shows = {}, at = 114, on = 'floor') => ({ design: testDesign(a), label: `${what}`, setup: me => { me.shows = shows; }, with: [{ design: testDesign(b), start: [on, at] }] });
// The covers of blocks round their beds (abilities/playercover.js, playerground.js), without a duel: its owner on the left, the other one on the right. What happens
// is script(it): it has g and gF (their runs), ground, cover, at (screen x of a column's middle) and what one does with it.
const COVER = { S: 2, w: 96, h: 54, frames: 30, wrap: 10, longest: 60000, start: ['floor', 8],
  async run(g, w, [gF]) {
    const { kind = 'wool', room = 2, middle = 42, built = false, script } = g.me.shows, { me } = g, foe = gF.me, S = env.S, D = { fighters: [me, foe], f: new Map([me, foe].map(who => [who, { act: null }])) };
    const ground = D.ground = makeGround(D, FLOOR), cover = ground.raises(me, { at: middle * S - FLOOR.geom().x1, dir: 1, kind, room });
    const eye = { kind: 'eye', draw(now) { ground.keeps(now); } }, at = column => (middle + (column - 0.5) * 9) * S;
    props.add(eye);
    if (built) for (const b of cover.blocks) cover.put(b, clock.now() - 1000);
    // Works on what is next, so many ms or until it is out.
    async function digs(tool, ms = Infinity) {
      const b = cover.next(1), held = inHand(gF, toolOf(foe, tool, MATERIALS[b.of].fine)), t0 = clock.now();
      held.size = 1; setShape(foe, 'side', 'side', -1);
      while (b.there && clock.now() - t0 < ms) { const t = 0.5 - 0.5 * Math.cos((clock.now() - t0) / 38); hold(foe, held, 2.5 - 1.3 * t, -0.3 + 1.6 * t); cover.works(foe, b, clock.now()); await tick(gF); }
      props.delete(held); foe.pose.armR = 'side';
    }
    // Dynamite at a place of the cover, its cord burning for so long.
    async function explodes(place, ms = 900) {
      const t0 = clock.now(), stick = { kind: 'dynamite', drawFront(now) { const t = Math.min(1, (now - t0) / ms); drawDynamite(at(place.at), floorY() - place.up * 9 * S, S, { burnt: t, beat: Math.max(0, Math.sin((now - t0) / 60)) * t, lit: true, now }); } };
      props.add(stick);
      await wait(ms, g);
      props.delete(stick);
      cover.blast(place, clock.now());
    }
    await script({ g, gF, me, foe, S, ground, cover, at, digs, explodes });   // (it stays there for the last pictures)
  } };
const coverRow = (label, shows, foeAt = 86) => ({ design: testDesign(shows.skin ?? 'gardener'), label, setup: me => { me.shows = shows; }, with: [{ design: testDesign('knight'), start: ['floor', foeAt] }] });
// All that becomes of a cover: built, worked on and left alone again, a way in, that filled again, dynamite at its foot, fire.
async function coverLife({ g, gF, cover, foe, S, digs, explodes }) {
  for (const beat of cover.beats) { for (const b of beat) cover.put(b, clock.now()); await wait(60, g); }
  await wait(500, g);
  await walkOn(foe.anchor.ledge, foe.x - 6 * S, gF);
  await digs(MATERIALS[cover.next(1).of].tool, 0.7 * MATERIALS[cover.next(1).of].digs);
  await wait(400, g);
  for (let k = 0; k < 2; k++) await digs(MATERIALS[cover.next(1).of].tool);
  await wait(400, g);
  for (let k = 0; k < 2; k++) { cover.fill(cover.gap(1), clock.now()); await wait(300, g); }
  await wait(300, g);
  await explodes({ at: cover.room, up: 0, near: 2 });
  await wait(1100, g);
  cover.fire({ at: 0, up: 1, near: 2 }, clock.now());
  await wait(4300, g);
}
// A quick drag to the left, then to and fro three times a second for half a second. Then the window stands still.
const jerked = ms => { const t = ms - 150, k = Math.min(Math.max(0, t - 350), 500) * 3 / 1000 % 1; return t < 350 ? -40 * Math.max(0, t) / 350 : -40 + 48 * Math.min(k, 1 - k); };
const JERKED = { S: 3, w: 112, h: 62, frames: 18, wrap: 6, ms: 2700, start: ['dragged:top', 86], drags: { window: [66, 106, 30, 22], way: jerked },
  run: async (g, w) => { const { me } = g; if (me.stripRest === 'hang') { arrive(me, hangSpot(me, { near: me })); snapShape(me); } await wait(60000, g); } };
const TRAVEL_DOWN = { S: 3, w: 64, h: 60, frames: 7, start: [0, 10], blocks: [[2, 26, 40]] };

// Everybody with a way down of its own, by what carries them.
const DOWN = [
  ['cover', 'under something', 'Held up or spread out over them: a leaf, a cloak, a loose sheet of paper.',
    'leprechaun sherlock loose-shadow paint octopus kappa frankenstein blue-jackal nutcracker clippy packet red-hood dracula spider matryoshka'],
  ['wings', 'wings and rotors', 'Real wings, borrowed ones and what turns fast enough to be one.',
    'android duo pigeon pegasus hannah hermes origami mail lisp-alien cthulhu word dino zombie clawd'],
  ['air', 'bubbles, foam and balloons', 'Puffed up, in a bubble or under something light.',
    'coffee duck sheep tardigrade axolotl frog unread steam slime baku mine teams'],
  ['ride', 'something to ride on', 'It comes along under them, and most of them balance.',
    'red-panda hamster heinzel raccoon duke lucky-cat cow capybara nessie slonik kitsune anubis easter-bunny'],
  ['line', 'hung, held and let down', 'By a rope, a vine, a tape, a tail or somebody else.',
    'anansi sloth robin-hood cassette notion jiangshi ratatoskr dog hermit-crab firefox clock pinocchio'],
  ['steps', 'step by step', 'Not in one go: from one thing to the next, or one beat after the other.',
    'chrome spotify discord nota-bot koro skeleton snake terminal vscode excel obsidian cursor mantis-shrimp mona-lisa'],
  ['odd', 'falling in a strange way', 'Nothing falls like this, apart from them.',
    'almost lag qubit rgb kratt scream white-rabbit odd-sock floppy ferris explorer lull cheshire-cat pig'],
  ['landing', 'it is the landing that counts', 'Down they come. What matters is how it ends.',
    'ahuizotl chicken-hut fox hedgehog recycle-bin goldfish humpty-dumpty panda gopher'],
];

const wayDown = design => ownTravel(design).find(name => ability(name)?.down);

// Cupid as his love arrows show him: without his big attack, which has strips of its own.
const onlyArrows = cupid => ({ ...cupid, fight: { ...cupid.fight, ultra: undefined } });

// A night of a player skin in its own bed, woken so many ms after it fell asleep.
const WOKEN = { wakeUp: me => !!me.wakeRequest };
const bedNight = (g, ms, then = () => {}) => {
  let slept = 0;
  return acts.nap(g, { wakeUp: () => { if (!slept) { slept = clock.now(); then(); } return clock.now() - slept > ms; } }, { minMs: 0 });
};
// What they do of their own in a calm mode, where the same thing goes on more quietly (`may` in records.js): [the companion, its ability].
const REST = 'Each of them has a way to rest that only it has, out of what it is: it stays where it is, needs nobody, and puts everything away again.';
const QUIET = [
  ['apps', 'Quiet moments: apps', [['unread', 'deepbreath'], ['packet', 'pingpong'], ['almost', 'timeleft'], ['chrome', 'toomanytabs'], ['explorer', 'bottomless'], ['discord', 'ping'], ['firefox', 'nightside'],
    ['mail', 'letters'], ['excel', 'excelsum'], ['docker', 'spout'], ['obsidian', 'twinkle']]],
  ['animals', 'Quiet moments: animals', [['raccoon', 'foodwash'], ['otter', 'pebblejuggle'], ['red-panda', 'leafnibble'], ['frog', 'throatballoon'], ['bee', 'flowerdust'], ['pigeon', 'cooing'], ['duck', 'debug'],
    ['white-rabbit', 'bylate'], ['snake', 'tailbite'], ['blue-jackal', 'touchup'], ['snail', 'rainshower'], ['jellyfish', 'twinkle']]],
  ['figures', 'Quiet moments: figures', [['krampus', 'chainrattle'], ['jack-o-lantern', 'gutter'], ['pinocchio', 'fibs'], ['dracula', 'noglass'], ['red-hood', 'baddisguise'], ['cthulhu', 'oldonetap'],
    ['scream', 'silentscream'], ['zeus', 'cloudthrone'], ['poseidon', 'fountain'], ['anansi', 'storybox'], ['kratt', 'stackwork'], ['matryoshka', 'findpip']]],
  ['things', 'Quiet moments: things', [['spark', 'twinkle'], ['usb', 'plugin'], ['qubit', 'superposition'], ['rgb', 'colormix'], ['clock', 'windup'], ['cactus', 'rainshower'], ['kasa-obake', 'rainshower'],
    ['yoyo', 'upanddown'], ['odd-sock', 'loosethread']]],
  ['more', 'Quiet moments: more of them', [['glyph', 'moodletters'], ['glyph', 'hideintext'], ['corner', 'cornerdrift'], ['terminal', 'cursorloose'], ['pig', 'truffles'], ['hermit-crab', 'househunt'], ['axolotl', 'regrow'], ['baby-dragon', 'marshmallow'], ['zombie', 'loosearm'], ['spider', 'knit'], ['cassette', 'rewind'], ['recycle-bin', 'burp'], ['paint', 'paintover'], ['duo', 'nudge']]],
  ['others', 'Quiet moments: and others', [['gopher', 'afteryou'], ['dino', 'dinogame'], ['hannah', 'leadtohoney'], ['nutcracker', 'mouseking'], ['mona-lisa', 'monamissing'], ['nota-bot', 'notagrid'], ['nota-bot', 'notaword'], ['hermes', 'cattletrick'], ['bastet', 'catcourt'], ['kitsune', 'inarishrine'], ['ratatoskr', 'worldtree'], ['heinzel', 'unseenwork']]],
  ['second-apps', 'Quiet moments: a second one, apps and things',
    [['lag', 'catchup'], ['loose-shadow', 'sundial'], ['clawd', 'noodling'], ['terminal', 'pipeworks'], ['coffee', 'aroma'],
    ['floppy', 'clickclack'], ['clippy', 'bendwire'], ['recycle-bin', 'bringsback'], ['spotify', 'sharedbuds'], ['vscode', 'straighten'],
    ['mine', 'fiftyfifty'], ['chicken-hut', 'witchbrew'], ['bit', 'colorcycle'], ['camelia', 'colorcycle'], ['lucky-cat', 'kobancall']]],
  ['second-animals', 'Quiet moments: a second one, animals',
    [['hamster', 'sharesnack'], ['hedgehog', 'sharesnack'], ['panda', 'topple'], ['pig', 'mudbath'], ['sheep', 'staticwool'],
    ['chicken', 'proudegg'], ['tardigrade', 'shrugoff'], ['axolotl', 'growup'], ['baby-dragon', 'firesneeze'], ['easter-bunny', 'paintegg'],
    ['dino', 'nightfall'], ['dino', 'dinogame'], ['kappa', 'bowback'], ['ahuizotl', 'pooldip'], ['baku', 'dreameat'], ['pegasus', 'stargaze']]],
  ['second-figures', 'Quiet moments: a second one, figures',
    [['elf', 'workshop'], ['snowman', 'snowfall'], ['gingerbread', 'catchme'], ['gopher', 'popup'], ['lisp-alien', 'flagwave'],
    ['humpty-dumpty', 'greatfall'], ['sherlock', 'threepipes'], ['frankenstein', 'wrongstitch'], ['robin-hood', 'robinbush'], ['hades', 'wisp'],
    ['artemis', 'moonrise'], ['cupid', 'hugmother'], ['jiangshi', 'paperslip'], ['ferris', 'crabrave'], ['hannah', 'leadtohoney']]],
  ['third-apps', 'Quiet moments: apps and things, too',
    [['unread', 'undertherug'], ['usb', 'lightshow'], ['packet', 'courier'], ['rgb', 'squabble'], ['almost', 'stuck99'], ['chrome', 'guessload'],
    ['explorer', 'secondcopy'], ['discord', 'typesforages'], ['clock', 'tentoten'], ['firefox', 'trackers'], ['mail', 'postpile'],
    ['excel', 'excelerror'], ['docker', 'boxinbox'], ['jack-o-lantern', 'carve'], ['qubit', 'entangle']]],
  ['third-animals', 'Quiet moments: animals and more, too',
    [['raccoon', 'binraid'], ['otter', 'shellcrack'], ['red-panda', 'standtall'], ['frog', 'flysnack'], ['bee', 'honeyfill'],
    ['pigeon', 'nothingthere'], ['snake', 'framed'], ['blue-jackal', 'falseking'], ['white-rabbit', 'herald'], ['yoyo', 'cradle'],
    ['odd-sock', 'sockmatch'], ['matryoshka', 'nestopen'], ['cactus', 'seasons'], ['persephone', 'seasons'], ['duck', 'bathtime']]],
  ['third-figures', 'Quiet moments: figures, too',
    [['krampus', 'rawr'], ['pinocchio', 'birdnose'], ['dracula', 'nightmusic'], ['red-hood', 'bigeyes'], ['cthulhu', 'oldonestars'],
    ['scream', 'inthepainting'], ['zeus', 'juggle'], ['poseidon', 'conch'], ['anansi', 'threadswing'], ['kasa-obake', 'umbrellaspin'],
    ['kratt', 'breadladder']]],
  ['rest-apps', 'Having a rest: apps and things',
    [['almost', 'slosh'], ['chrome', 'pinwheel'], ['mine', 'spikesin'], ['packet', 'untape'], ['terminal', 'clearscreen'], ['usb', 'polishplug'],
    ['mail', 'oldletter'], ['excel', 'cellpicture'], ['cassette', 'pencilwind'], ['docker', 'calmwater'], ['rgb', 'leanglow'], ['matryoshka', 'lidpeek']], REST],
  ['rest-animals', 'Having a rest: animals and more',
    [['snake', 'longline'], ['pigeon', 'wingsun'], ['raccoon', 'bottlecap'], ['frog', 'puddleblink'], ['gopher', 'carrotnibble'], ['ferris', 'bubbleblow'],
    ['white-rabbit', 'teasip'], ['blue-jackal', 'brownspot'], ['bee', 'pollenball'], ['cactus', 'sunturn']], REST],
  ['rest-figures', 'Having a rest: figures',
    [['scream', 'earsfree'], ['pinocchio', 'nosesand'], ['poseidon', 'shoreseat'], ['red-hood', 'cakebreak'], ['puss-in-boots', 'bootshine'], ['kasa-obake', 'finedrizzle'], ['anansi', 'catscradle'],
    ['cthulhu', 'feelerstroke'], ['kratt', 'bucketshine']], REST],
  ['rest-screen', 'Having a rest: born on a screen',
    [['bit', 'softspread'], ['byte', 'backtoback'], ['qubit', 'slowswirl'], ['voxel', 'edgerock'], ['glyph', 'italics'], ['lag', 'lateyawn'],
    ['loose-shadow', 'eveningshadow'], ['explorer', 'airpapers'], ['recycle-bin', 'oldnews'], ['paint', 'paintsunset'], ['floppy', 'dustpuff'], ['odd-sock', 'warmradiator']], REST],
  ['rest-more-apps', 'Having a rest: more apps, and mascots',
    [['clippy', 'straightwire'], ['discord', 'bubbleseat'], ['clock', 'halfpastsix'], ['vscode', 'foldaway'], ['duo', 'owlturn'], ['obsidian', 'slowfacets'],
    ['teams', 'quietchat'], ['notion', 'moontodo'], ['ziggy', 'warmpatch'], ['camelia', 'slowwings'], ['lisp-alien', 'flaglean']], REST],
  ['rest-more-animals', 'Having a rest: more animals',
    [['dog', 'chinonball'], ['fox', 'eartwist'], ['hedgehog', 'bellywiggle'], ['otter', 'bellypebble'], ['red-panda', 'branchflop'], ['pig', 'postrub'],
    ['sheep', 'tinycloud'], ['chicken', 'dustbath'], ['octopus', 'spillnoodles'], ['hermit-crab', 'outofshell'], ['jellyfish', 'heartpulse'], ['axolotl', 'toeplay']], REST],
  ['rest-more-figures', 'Having a rest: more figures',
    [['elf', 'shoeout'], ['krampus', 'furcomb'], ['gingerbread', 'milkfeet'], ['jack-o-lantern', 'lowcandle'], ['ghost', 'pegged'], ['lucky-cat', 'pawdown'],
    ['nota-bot', 'untick'], ['humpty-dumpty', 'wallsit'], ['nutcracker', 'atease'], ['sherlock', 'bubblepipe'], ['frankenstein', 'holdsflower']], REST],
  ['rest-tales', 'Having a rest: out of old tales',
    [['robin-hood', 'hatnap'], ['mona-lisa', 'windowsill'], ['artemis', 'newfletching'], ['cupid', 'cloudbelly'], ['persephone', 'wreath'], ['baku', 'dreamcrumb'],
    ['jiangshi', 'armssink'], ['wolpertinger', 'antlershine'], ['chicken-hut', 'soupsteam'], ['ahuizotl', 'tailpat']], REST],
];
const quietStrips = QUIET.map(([id, title, list, about = 'In a calm mode they do things of their own, too, only softly: nothing jumps out, nobody else is in it, and it is soon over.']) => ({ S: 4, w: /^rest-.*(animals|tales)$/.test(id) ? 52 : 40, h: 36, frames: 12, start: ['floor', 20], mode: 'ambient', longest: 25000, id: `quiet-${id}`, title,
  cast: [...new Set(list.map(([who]) => who))], about,
  rows: ds => list.map(([who, thing]) => ({ design: ds[who], label: ds[who].name, setup: me => { me.stripMove = thing; } })), run: g => ability(g.me.stripMove).idle(g) }));

// The same files play on the screen and in the editor. Choose moments on both sides of each change of view.
async function sceneRows(designs) {
  const moments = {
    tower: [120, 280, 400, 530, 650, 800, 960, 1280],
    bench: [100, 220, 350, 480, 560, 900, 1450, 1700],
    ball: [100, 200, 320, 500, 650, 810, 980, 1280],
    'up-on-a-block': [150, 400, 650, 870, 1200, 1660, 1880, 2380],
    spear: [130, 410, 830, 1080, 1420, 1880, 2420, 2850],
  };
  return Promise.all(Object.entries(moments).map(async ([name, times]) => {
    const file = await (await fetch(new URL(`../../tools/scenes/${name}.scene.json`, import.meta.url))).json();
    const { scene } = sceneParts(file), { design, rests } = effective(designs[file.for], { scenes: [scene] }, error => { throw error; });
    if (rests.length) throw new Error(`${name} rests: ${rests[0].why}`);
    const start = { ball: 13, bench: 25, 'up-on-a-block': 24 }[name] ?? 30;
    return { design, label: scene.name, scene: { start: ['floor', start] }, moments: () => times };
  }));
}

const STRIPS = [
  ...quietStrips,
  { id: 'scenes', title: 'Animations with objects', cast: ['ares', 'gingerbread'], S: 4, w: 60, h: 48, frames: 8,
    about: 'Ares climbs, sits and follows a bouncing ball. Gingerbread jumps onto a block. Ares raises his spear in salute.',
    rows: sceneRows, run(g) {
      const { design } = g.me, name = playName(design, design.plays.find(play => play.scene));
      g.me.askedFor = name;
      return ability(name).idle(g);
    } },
  // What an app's icon does, for any companion: a badge that counts up (abilities/redbadge.js), and jiggling (abilities/jiggle.js).
  { ...ACT, id: 'icon-moves', title: 'Like an app\'s icon', S: 4, w: 40, h: 28, frames: 16, wrap: 8, start: ['floor', 16], cast: ['clawd', 'chrome', 'terminal'],
    about: 'A red badge pops up on its corner and counts up, faster and faster, till it shakes it off. And it jiggles, as icons do while they are arranged, doesn\'t like the cross at all, and pokes it away.',
    rows: ds => [redbadge, jiggle].flatMap(move => [ds.clawd, ds.chrome, ds.terminal].map(design => ({ design, label: `${design.name}\n${move === redbadge ? 'a badge' : 'jiggles'}`, setup: me => { me.stripMove = move; } }))),
    run: g => g.me.stripMove.idle(g) },
  { ...ACT, id: 'pegasus-ride', title: 'Zeus rides Pegasus', S: 4, w: 130, h: 80, frames: 15, wrap: 5,
    start: ['floor', 40], cast: ['pegasus', 'zeus'],
    about: 'Zeus comes over, hops up onto Pegasus\'s back behind his neck, and they fly up in a high arc and down a way along, the wings beating on his back; Zeus hops down and a heart floats up.',
    rows: ds => [{ design: ds.pegasus, label: 'A ride through the air', with: [{ design: ds.zeus, start: ['floor', 14] }] }],
    run: (g, w, [zeus]) => pegasusRide(g, zeus) },
  { ...ACT, id: 'obsidian-graph', title: 'Obsidian: a living graph', S: 4, w: 104, h: 58, frames: 8, wrap: 4,
    start: ['floor', 18], cast: ['obsidian', 'vscode', 'clippy', 'chrome'],
    blocks: [[32, 54, 14], [78, 101, 8]],
    about: 'Friends keep their places while thin graph edges connect their nodes. Pulses travel out and back, everyone gives a little hop, and the graph clears away.',
    rows: ds => [{ design: ds.obsidian, label: 'Linked\nfriends', with: [
      { design: ds.vscode, start: [0, 43] }, { design: ds.clippy, start: ['floor', 65] }, { design: ds.chrome, start: [1, 88] }
    ] }],
    run: (g, w, others) => livingGraph([g, ...others]) },
  { ...ACT, id: 'steam-achievements', title: 'Steam: co-op achievements', S: 4, w: 94, h: 48, frames: 10, wrap: 5,
    start: ['floor', 36], cast: ['steam', 'clawd', 'discord'],
    about: 'Steam chuffs over to a friend, cheers its hop, and unlocks a gold-star achievement. They celebrate together. The standard Steam sheets show the engine, sales, downloads, nap and steam blast.',
    rows: ds => ['clawd', 'discord'].map(id => ({ design: ds.steam, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 72] }] })),
    run: (g, w, [other]) => earnTogether(g, other) },
  { ...DUEL, id: 'excel-clippy-chart', title: 'Excel makes a chart with Clippy', S: 3, w: 100, h: 62, frames: 12, start: ['floor', 30], cast: ['excel', 'clippy'],
    about: 'Excel measures the two Office friends and grows a column for each. Clippy jumps to make its column taller; it settles back to its real height, and they share a heart.',
    rows: ds => [{ design: ds.excel, label: 'Office\ncolleagues', with: [{ design: ds.clippy, start: ['floor', 78] }] }],
    run: (g, w, [friend]) => chartWith(g, friend) },
  { ...ACT, id: 'word-clippy', title: 'Word and Clippy: writing a letter', S: 5, w: 78, h: 62, frames: 12, wrap: 4,
    start: ['floor', 23], cast: ['word', 'clippy'],
    about: 'Word starts a letter. Clippy comes over, recognizes it at once and raises his eyebrows. They finish the page together and hop for joy.',
    rows: ds => [{ design: ds.word, label: 'Office\nfriends', with: [{ design: ds.clippy, start: ['floor', 60] }] }],
    run: (g, w, [friend]) => writeWithClippy(g, friend) },
  { ...ACT, id: 'teams-call', title: 'Teams: a little call', S: 4, w: 100, h: 48, frames: 12, wrap: 4,
    start: ['floor', 23], cast: ['teams', 'discord', 'clippy'],
    about: 'Ringing, answering, a wave, the forgotten mute button, and reactions. Both friends stay on their own surfaces.',
    rows: ds => ['discord', 'clippy'].map(id => ({ design: ds.teams, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 76] }] })),
    run: (g, w, [other]) => callFriend([g, other]) },
  { ...ACT, id: 'notion-shared-page', title: 'Notion: a page together', S: 5, w: 92, h: 48, frames: 12, wrap: 4,
    start: ['floor', 24], cast: ['notion', 'clippy', 'vscode'],
    about: 'A friend comes over, they tick a task each, the friend chooses a heart page icon and Notion hands the page over. The recipient hops to say thanks.',
    rows: ds => ['clippy', 'vscode'].map(id => ({ design: ds.notion, label: `With ${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 72] }] })),
    run: (g, w, [friend]) => sharedPage(g, friend) },
  { ...ACT, id: 'duke-coffee', title: 'Duke: a coffee break', S: 4, w: 110, h: 44, frames: 10, wrap: 5,
    start: ['floor', 36], cast: ['duke', 'tux', 'gopher'],
    about: 'Duke calls Tux over, takes out two ordinary mugs and shares a quiet coffee break. Both raise their cups, sip and put them away; a nearer bystander keeps its place.',
    rows: ds => [{ design: ds.duke, label: 'With Tux', with: [{ design: ds.tux, start: ['floor', 72] }] },
      { design: ds.duke, label: 'Gopher\nwatches', with: [{ design: ds.tux, start: ['floor', 72] }, { design: ds.gopher, start: ['floor', 18] }] }],
    run: (g, w, [other]) => coffeeBreak(g, other) },
  { ...ACT, id: 'slonik-memory', title: 'Slonik: an elephant never forgets', S: 5, w: 88, h: 42, frames: 12, wrap: 4,
    start: ['floor', 25], cast: ['slonik', 'gopher'],
    about: 'Gopher shows three colored shapes and hides them. Slonik thinks, recalls the whole order, and Gopher hops for joy.',
    rows: ds => [{ design: ds.slonik, label: 'A memory\ngame', with: [{ design: ds.gopher, start: ['floor', 67] }] }],
    run: (g, w, [friend]) => slonikRemember(g, friend) },
  // Hermes's group handover and myth scenes; the standard sheets show his other moves.
  { ...ACT, id: 'hermes-delivery', title: 'Hermes: messages from Olympus', S: 4, w: 100, h: 50, frames: 10, wrap: 5,
    start: ['floor', 20], cast: ['hermes', 'zeus', 'athena', 'clawd'],
    about: 'He flies over, hands over a sealed dispatch, and the recipient opens it, reads it and hops. Hermes tips his cap before going on his way.',
    rows: ds => ['zeus', 'athena', 'clawd'].map(id => ({ design: ds.hermes, label: `For\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 80] }] })),
    run: (g, w, [other]) => deliverDispatch(g, other) },
  { ...ACT, id: 'hermes-myths', title: 'Hermes: stories at rest', S: 6, w: 92, h: 44, frames: 8, wrap: 4,
    start: ['floor', 20], cast: ['hermes'],
    about: 'The tortoise-shell lyre, Apollo\'s cattle walking backwards, three souls guided safely home, and a nap in his traveller\'s cloak.',
    rows: ds => ['tortoiselyre', 'cattletrick', 'soulguide', 'nap'].map(move => ({ design: ds.hermes, label: move,
      setup: me => { me.hermesIdle = move; } })),
    run: g => g.me.hermesIdle === 'nap' ? acts.sleep(g, () => true, { minMs: 4500, bed: false }) : ability(g.me.hermesIdle).idle(g) },
  { ...ACT, id: 'apollo-idles', title: 'Apollo: at rest', S: 6, w: 80, h: 44, frames: 8, wrap: 4,
    start: ['floor', 30], cast: ['apollo'],
    about: 'His golden lyre and a rainbow of notes off its seven strings, the oracle of Delphi, Daphne\'s laurel, and sleeping as the sun sets.',
    rows: ds => ['kithara', 'delphi', 'daphne', 'nap'].map(move => ({ design: ds.apollo, label: move, setup: me => { me.apolloIdle = move; } })),
    run: g => g.me.apolloIdle === 'nap' ? acts.sleep(g, () => true, { minMs: 4500, bed: false }) : ability(g.me.apolloIdle).idle(g) },
  { ...ACT, id: 'apollo-kin', title: 'Apollo: his twin, Hermes and a friend', S: 4, w: 110, h: 54, frames: 12, wrap: 6,
    start: ['floor', 26], cast: ['apollo', 'artemis', 'hermes', 'clawd'],
    about: 'He lowers the sun as his twin Artemis raises the moon, and back; Hermes makes peace for the cattle with the tortoise-shell lyre; a shaft of sunlight heals Clawd.',
    rows: ds => [['artemis', 'Sun and\nmoon', 84], ['hermes', 'The first\nlyre', 74], ['clawd', 'Healing\nlight', 66]].map(([id, label, x]) => ({ design: ds.apollo, label, with: [{ design: ds[id], start: ['floor', x] }] })),
    run: (g, w, [other]) => ({ artemis: sunAndMoon, hermes: lyreForCattle, clawd: heal })[other.me.design.id](g, other) },
  { ...TRAVEL_UP, id: 'apollo-chariot', title: 'Apollo: the chariot of the sun', S: 4, w: 116, h: 70, frames: 12, wrap: 6, cast: ['apollo'],
    blocks: [[66, 92, 34]],
    about: 'The sun blazes out in the sky, his chariot comes down out of it, and he drives it the sun\'s way, up in a long arc and down onto the shelf.',
    rows: ds => [{ design: ds.apollo, label: 'Sun\nchariot' }],
    run: (g, w) => travelTo(blockSpot(0, 79, w), g, 'sunchariot') },
  { ...ACT, id: 'walk', title: 'Walk', about: 'Walking along the floor. Rollers roll instead.', w: 48, frames: 7, start: ['floor', 8],
    run: (g, w) => travelTo(floorSpot(38, w), g, 'walk') },
  { ...ACT, id: 'hop', title: 'Hop', about: 'A hop up onto something close by: crouch, jump, land with a squash.', w: 48, h: 34, frames: 7, start: ['floor', 8], blocks: [[28, 46, 8]],
    run: (g, w) => travelTo(blockSpot(0, 36, w), g, 'hop') },
  { ...ACT, id: 'happy', title: 'Happy (clicked)', about: 'Clicked: eyes shut, hearts and two little hops.', run: g => acts.clicked(g) },
  // What they do when it snows (engine/weather/moves.js).
  { ...ACT, id: 'catch-flake', title: 'Catches a snowflake', S: 4, w: 50, h: 44, start: ['floor', 34], blocks: [[4, 22, 8], [46, 50, 38]],
    cast: ['clawd', 'chrome', 'terminal', 'bit', 'cat', 'tux', 'duck', 'ghost', 'docker', 'slonik', 'snowman', 'baby-dragon', 'zeus', 'ares', 'bat', 'sloth'],
    about: 'The first flakes: it notices them, looks up and holds out a hand, a flake sinks onto it, twinkles gold and is gone, and it hops for joy. Without a free hand it catches it on its nose or on top of its head, hat and all. Here also on a narrow window, leaning, up in the air and hanging.',
    rows: ds => [['clawd'], ['chrome', 'sit', 'on a\nwindow'], ['terminal', 'lean', 'leaning'], ['bit'], ['cat'], ['tux'], ['duck', 'stand', 'in a hat', { head: 'tophat' }],
      ['ghost', 'air', 'floating'], ['docker'], ['slonik'], ['snowman'], ['baby-dragon', 'side', 'side-on'], ['zeus'], ['ares', 'sit', 'on a\nwindow'], ['bat', 'hang', 'hanging'], ['sloth', 'lounge', 'lounging']]
      .map(([id, rest = 'stand', how = '', outfit]) => ({ design: ds[id], label: [ds[id].name, how].filter(Boolean).join('\n'),
        setup: me => { me.stripRest = rest; me.outfit = { ...me.outfit, ...outfit }; } }))
      .concat({ design: testDesign('gardener'), label: 'Gardener\n(a test skin)', setup: me => { me.stripRest = 'stand'; } }),
    hangs: design => design.id === 'bat',
    run: async (g, w) => { restAs(g.me, g.me.stripRest, w); await catchFlake(g, e => { throw e; }); } },
  { ...ACT, id: 'snowball-up', title: 'Throws a snowball up', S: 4, w: 46, h: 52, frames: 14, wrap: 14, start: ['floor', 23],
    cast: ['clawd', 'chrome', 'terminal', 'bit', 'cat', 'tux', 'duck', 'ghost', 'docker', 'slonik', 'snowman', 'baby-dragon', 'zeus', 'ares', 'bat', 'sloth', 'unicorn', 'snail', 'almost', 'krampus', 'clippy', 'capybara'],
    about: 'Where snow lies: it scoops some up, pats it round and throws it straight up, and it comes down on its own head. One without hands pushes the ball together beside its feet and kicks it up with a hop.',
    rows: ds => Object.values(ds).map(design => ({ design, label: design.name })),
    run: g => practise(g) },
  // What hits them in the snow (engine/weather/hits.js, bury.js).
  { ...HIT, id: 'snowball-hit', title: 'Hit by a small snowball', frames: 12,
    cast: HIT_CAST, rows: hitRows([...HIT_CAST.map(id => [id]), ['clawd', 'stand', 2], ['cat', 'stand', -1], ['terminal', 'sit'], ['fox', 'lean'], ['bat', 'hang'], ['snowman', 'asleep']]),
    about: 'A small snowball hits it: it jolts away from it with its eyes shut, looks who that was, and shakes itself, and the snow that stuck to it flies off. It stays as it sat or leaned. Hanging by its feet it swings; asleep it mostly sleeps on.',
    run: async (g, w) => { hitAs(g.me, g.me.stripRest, w); await wait(60, g); await hitBy(g, 2); } },
  { ...HIT, id: 'snowball-bowls-over', title: 'Bowled over by a snowball', frames: 16,
    cast: HIT_CAST, rows: hitRows([...HIT_CAST.map(id => [id]), ['clawd', 'stand', 2], ['cat', 'stand', -1], ['terminal', 'edge'], ['fox', 'edge'], ['bat', 'hang'], ['snowman', 'asleep'], ['cat', 'air']]),
    about: 'A bigger one bowls it over: it lies there kicking, gets up and is dizzy for a moment. One that floats turns over in the air, a round one rolls. Close to the end of a window it goes over the edge, hangs in the air until it notices, and falls.',
    run: async (g, w) => { hitAs(g.me, g.me.stripRest, w); await wait(60, g); await hitBy(g, 7 * g.me.s / env.S); } },
  { ...HIT, id: 'snow-buried', title: 'Buried by snow', frames: 14,
    cast: ['clawd', 'cat', 'zeus', 'ghost', 'docker', 'snail', 'snowman', 'spider', 'almost', 'bit'], rows: ds => hitRows(Object.keys(ds).map(id => [id]))(ds),
    about: 'What falls off a window comes down on it: a heap up to its eyes. It waits in there, only its eyes moving, then it digs itself out with a jump, the heap falls apart, and it shakes itself.',
    run: async (g, w) => { hitAs(g.me, g.me.stripRest, w); await wait(60, g); await hitBy(g); } },
  { ...JERKED, id: 'shaken-off', title: 'Shaken off a window',
    about: 'A window that is dragged too quickly: they hold on, leaning back with their arms out. Jerked to and fro it throws them off: they turn over in the air, come down, and shake their heads.' },
  { ...JERKED, id: 'shaken-off-ways', title: 'Shaken off, each in its own way', ms: 3600, cast: ['bit', 'snail', 'snake', 'cthulhu', 'zeus', 'bat', 'ghost'],
    rows: ds => ['bit', 'snail', 'snake', 'cthulhu', 'zeus', 'bat', 'ghost'].map(id => ({ design: ds[id], label: id === 'bat' ? `${ds[id].name}\nhanging` : ds[id].name, setup: me => { me.stripRest = id === 'bat' ? 'hang' : ''; } })),
    about: 'Who has no arms leans lower. Who hangs there holds on by the feet, and comes down upright. One that floats isn\'t thrown: it is carried off a little, hovers, and goes back to its place.' },
  { ...ACT, id: 'wave', title: 'Wave', about: 'Three waves with one arm.', run: g => acts.wave(g) },
  { ...ACT, id: 'look-around', title: 'Look around', about: 'Looks left, ahead, right and ahead again.', run: g => acts.lookAround(g) },
  { ...ACT, id: 'think', title: 'Think', about: 'A thought bubble with dots that take turns.', run: g => acts.think(g) },
  { ...ACT, id: 'sunglasses', title: 'Sunglasses', about: 'Puts on sunglasses, looks cool for a while, takes them off.', frames: 10, run: g => acts.sunglasses(g) },
  { ...ACT, id: 'sleep', title: 'Nap', about: 'A yawn, the nightcap goes on and down, a nap with z\'s and breathing, then waking up and a look around. Here the nap is cut to 4 s.',
    frames: 10, hangs: sleepHangs, run: g => acts.sleep(g, () => true, { minMs: 4000, bed: false }) },
  { ...ACT, id: 'sleep-in-bed', title: 'Nap in bed', about: 'Pulls out a bed, hops in under the blanket, sleeps (cut to 4 s), hops out and folds the bed away.',
    S: 3, w: 56, h: 30, start: ['floor', 12], rows: ds => Object.values(ds).filter(d => d.bed).map(design => ({ design, label: design.name })),
    run: g => acts.sleep(g, () => true, { minMs: 4000, bed: true }) },
  { ...ACT, id: 'deck-chair', title: 'Deck chair', about: 'Pulls out a deck chair, hops on with sunglasses, has a sip, hops off and folds it away.',
    S: 3, w: 56, h: 30, start: ['floor', 12], run: g => acts.chairBreak(g) },
  // Flying around (engine/wander.js), for those that float: up off one block, around above them both, down onto the other.
  { id: 'wander', title: 'Fly around', S: 2, w: 120, h: 76, frames: 12, wrap: 6, start: [0, 22], blocks: [[6, 38, 14], [82, 114, 14]], cast: ['spark', 'cupid', 'ghost', 'docker'],
    about: 'One that floats rises off its spot into open air and flies around slowly for a while: a big one in long, slow glides with a gentle sway, a small one in short, quicker, buzzing legs with little pauses to hover. Then it settles on a spot nearby, or stays up where it is. Here it flies for 9 s, then settles on the other block.',
    run: (g, w) => wander(g, { ms: 9000, area: { x1: 0, x2: w.w, y1: 0, y2: floorY() - 14 * w.S }, land: 1, landing: () => blockSpot(1, 98, w) }) },
  // The general ways to travel.
  { ...TRAVEL_UP, id: 'travel-jetpack', title: 'Travel: jetpack', about: 'Straps on the jetpack, the engine sputters, then it flies up.', run: (g, w) => travelTo(blockSpot(0, 33, w), g, 'jetpack') },
  { ...TRAVEL_UP, id: 'travel-hook', title: 'Travel: grappling hook', about: 'Shoots a hook on a rope up there. It bites, the rope reels it in, swinging under the edge, and it climbs up.', run: (g, w) => travelTo(blockSpot(0, 33, w), g, 'hook') },
  { ...TRAVEL_UP, id: 'travel-wormhole', title: 'Travel: wormhole', about: 'Throws a disc that opens a wormhole, and a matching one opens up there. It spins in, spins out of the other, and both close.', run: (g, w) => travelTo(blockSpot(0, 33, w), g, 'wormhole') },
  { id: 'travel-skywindows', title: 'Travel: sky windows', S: 2, w: 150, h: 72, frames: 16, wrap: 4, start: ['floor', 16], blocks: [[114, 148, 18]], cast: ['clawd', 'chrome', 'snowman', 'ghost'],
    about: 'Pulls a little window down by its cord like a roller blind and hops in, behind the desktop, where there is a sky. A row of windows in the colors of the rainbow rolls down ahead of it, never more than four at once, and it sails past behind them; between them it shows through as a soft shape trailing gold. It peeks over the last sill while the row rolls up again, and hops out.',
    run: (g, w) => travelTo(blockSpot(0, 131, w), g, 'skywindows') },
  { ...TRAVEL_DOWN, id: 'travel-parachute', title: 'Travel: parachute', about: 'Jumps off, falls, the parachute opens and it floats down.', run: (g, w) => travelTo(floorSpot(50, w), g, 'parachute') },
  ...DOWN.map(([id, title, about, who]) => ({
    id: 'down-' + id, title: 'Ways down: ' + title, about, cast: who.split(' '), S: 2, w: 84, h: 116, frames: 14, start: [0, 18], blocks: [[2, 26, 78]],
    rows: ds => Object.values(ds).map(design => ({ design, label: design.name })),
    run: (g, w) => travelTo(floorSpot(60, w), g, wayDown(g.me.design)),
  })),
  // The other form of Ares's way down (abilities/warsons.js), and his sons in the war cry.
  { id: 'down-sons', title: 'Ways down: by his sons', S: 3, w: 80, h: 92, frames: 14, wrap: 7, start: [0, 18], blocks: [[2, 26, 54]], cast: ['ares'],
    about: 'Phobos and Deimos, Fear and Dread: two spirits of smoke. Phobos comes out of Ares\'s crest, burning and screaming, and Deimos out of his shield, dark and horned, with a stare. They take him under the arms, let him down, swaying, and go back in once he stands.',
    rows: ds => [{ design: ds.ares, label: 'Ares', setup: me => { me.lastForms = { descend: 'wind' }; } }],
    run: (g, w) => travelTo(floorSpot(54, w), g, 'descend') },
  { id: 'warcry-sons', title: 'War cry: Phobos and Deimos', S: 3, w: 80, h: 46, frames: 18, wrap: 6, start: ['floor', 24], cast: ['ares', 'clawd', 'zeus'],
    about: 'Ares roars, and his sons come out of his mouth with it. They ride the front of the wave to his opponent and blow up to twice their size: Deimos rams it with his horns while Phobos screams down at it. Just for show they go off to either side.',
    rows: ds => [{ design: ds.ares, label: 'vs Clawd', with: [{ design: ds.clawd, start: ['floor', 46] }] }, { design: ds.ares, label: 'vs Zeus', scene: { start: ['floor', 56] }, with: [{ design: ds.zeus, start: ['floor', 32] }] },
      { design: ds.ares, label: 'For show', scene: { start: ['floor', 40] } }],
    run: (g, w, [foe]) => (foe ? fights.attackOnce(g, foe, { move: 'warcry', area: pictureOf(w), ledges: () => [FLOOR] }) : ability('warcry').idle(g)) },
  { id: 'player-calm', title: 'Player skins at rest', S: 3, w: 80, h: 66, frames: 10, start: [0, 29], blocks: [[0, 58, 34]], cast: ['bit'],
    about: 'A slow greeting, a figure that blinks, things found in pockets, a gift, cake and a suit to try on. They cross a short gap crouched and land in a little pool.',
    rows: () => ['Bow', 'Hello', 'Figure', 'Pocket', 'Sort', 'Swap', 'Cake', 'Armor', 'Bridge', 'Pool'].flatMap(move =>
      ['gardener', 'keeper'].map((key, i) => {
        const x = { Hello: 39, Swap: 43, Cake: 49 }[move];
        return { design: testDesign(key), label: move + '\n' + key, setup: me => { me.demo = move; },
          scene: { start: [0, x ? 14 : move === 'Bridge' ? 17 : move === 'Pool' ? 51 : 29],
            blocks: move === 'Bridge' ? [[0, 25, 34], [47, 80, 34]] : [[0, 58, 34]] },
          with: x ? [{ design: testDesign(i ? 'gardener' : 'keeper'), start: [0, x] }] : [] };
      })),
    run: async (g, w, [friend]) => {
      const me = g.me, move = me.demo;
      setMode('ambient', cast);
      try {
        if (move === 'Bow') return await bowToYou(g);
        if (move === 'Hello') return await contest([g, friend]);
        if (move === 'Figure') return await likeness(g);
        if (move === 'Pocket') return await findOne(g, false);
        if (move === 'Sort') return await sortFew(g, [-11, 11]);
        if (move === 'Swap') return await swapBlocks([g, friend]);
        if (move === 'Cake') return await playercake.two([g, friend], playercake.tableForTwo(me, friend.me, true), true);
        if (move === 'Armor') return await armorIdle.idle(g);
        const bridge = move === 'Bridge', spot = bridge ? blockSpot(1, 57, w) : floorSpot(69, w);
        const from = me.anchor.ledge;
        Object.assign(me, { anchor: null, moving: true, dest: spot });
        if (bridge) await buildAcross(spot, g, from, { calm: true });
        else await saveTrip.travel(spot, g, from);
        arrive(me, spot);
      } finally { setMode(null); }
    } },
  // How they say hello (abilities/playerbows.js), and how the others answer (abilities/helloback.js).
  { id: 'player-hello', title: 'Player skins: hello', S: 3, w: 58, h: 34, frames: 18, wrap: 6, start: [0, 18], blocks: [[0, 58, 6]], cast: ['bit', 'fox', 'ares', 'jiangshi', 'ghost'],
    about: 'Down and up again a few times, always at the same speed. Sometimes that is all, sometimes it holds its sword up in between, and sometimes it cuts the air with it. Another player skin answers with a greeting of its own, most others crouch back, a stiff one hops, one that floats dips. A god bends its knees to nobody: it nods, in a light of its own, and a few sparks of it come down on whoever greeted it.',
    rows: ds => [['crouch', null], ['block', null], ['swing', null], ['crouch', ds.bit], ['block', ds.fox], ['swing', testDesign('keeper'), 'block'], ['crouch', ds.ares], ['crouch', ds.jiangshi], ['crouch', ds.ghost]].map(([how, friend, back]) => (
      { design: testDesign('gardener'), label: `${{ crouch: 'Crouching', block: 'Sword up', swing: 'Cutting' }[how]}\n${friend ? `to ${friend.name}` : 'to you'}`, setup: me => { me.demo = { how, back }; },
        scene: { start: [0, friend ? 16 : 28] }, with: friend ? [{ design: friend, start: [0, 40] }] : [] })),
    run: (g, w, [friend]) => (friend ? contest([g, friend], g.me.demo.how, g.me.demo.back) : bowToYou(g, g.me.demo.how)) },
  // ... and how they answer you.
  { id: 'player-hello-you', title: 'Player skins: hello to you', S: 3, w: 36, h: 34, frames: 18, wrap: 9, start: [0, 18], blocks: [[0, 36, 6]],
    about: 'Clicked, it crouches twice and sends a heart. When the pointer comes to it and stays a moment, it looks there and crouches a few times, mostly cutting the air with its sword. Hit by the second snowball, it crouches to ask for peace, mostly with its sword going up again and again, waits whether another one comes, and is friends again.',
    rows: () => [['click', 'Clicked'], ['near', 'The pointer\ncame to it', true], ['near', '... and without\nits sword'], ['peace', 'Peace, after the\nsecond snowball', true], ['peace', '... and without\nits sword']].map(([why, label, armed = false]) => ({ design: testDesign('gardener'), label, setup: me => { me.demo = { why, armed }; } })),
    run: g => playerbows.toYou.greets(g, g.me.demo.why, g.me.demo.armed) },
  // The player skins' own way (abilities/playerbridge.js), with the slip it only sometimes makes.
  { id: 'player-bridge', title: 'Player skins: building their own way', S: 3, w: 128, h: 74, frames: 20, wrap: 5, start: [0, 12], blocks: [[0, 21, 46], [94, 128, 46]], cast: ['bit'],
    about: 'A companion made from a player skin crosses a gap on cushions cut from its own shirt, backwards, faster and faster, waving. Now and then one slips out of its hand: it hangs over nothing, waving both arms, until it notices, falls, and saves itself in a paddling pool that blows itself up. Then it stacks itself up again, finishes the bridge, and gives the rubber duck to a friend.',
    rows: ds => [{ design: testDesign('gardener'), label: 'Gardener\n(a test skin)', with: [{ design: ds.bit, start: [1, 117] }] }],
    run: async (g, w) => {
      const from = g.me.anchor.ledge, spot = blockSpot(1, 102, w);
      Object.assign(g.me, { anchor: null, moving: true, dest: spot });
      await buildAcross(spot, g, from, { slip: true });
      arrive(g.me, spot);
    } },
  // Their nights (abilities/playerbed.js): alone, for two, and with a bed for somebody else.
  { id: 'player-bed', title: 'Player skins: to bed', S: 4, w: 48, h: 34, frames: 24, wrap: 8, start: ['floor', 24], cast: ['bit'],
    about: 'A companion made from a player skin has a bed in its pocket. Put down it grows, plop, and it slips under the blanket: only its face looks out. Woken, it hops down, and the bed is small again and goes back into the pocket. Now and then it builds its fort instead.',
    rows: () => ['gardener', 'keeper'].map(key => ({ design: testDesign(key), label: 'A test skin' })), run: g => bedNight(g, 5000) },
  { id: 'player-bed-shared', title: 'Player skins: sharing the bed', S: 4, w: 66, h: 34, frames: 30, wrap: 6, start: ['floor', 26], cast: ['clawd'], longest: 60000,
    about: 'Somebody comes and looks, so it makes its bed wider, and the other one hops in and has the blanket. It has it back. They both have it, and pull, until it is big enough for two. They sleep side by side, and each wakes by itself; the one left in it has the whole blanket.',
    rows: ds => [{ design: testDesign('gardener'), label: 'Gardener\n(a test skin)', with: [{ design: ds.clawd, start: ['floor', 54] }] }],
    run: async (g, w, [other]) => {
      const naps = [], { napApart, joins } = hooks, up = who => { who.wakeRequest = true; };
      hooks.joins = () => true;
      hooks.napApart = (gs, how) => { for (const { me } of gs) naps.push(acts.nap(startRun(me), WOKEN, { ...how(me), minMs: 0 })); return true; };
      try {
        await shareBed([g, other], bedGuest(g.me));
        later(() => up(g.me), 4500); later(() => up(other.me), 8000);
        await Promise.all(naps);
      } finally { Object.assign(hooks, { napApart, joins }); }
    } },
  { id: 'player-bed-given', title: 'Player skins: a bed for somebody', S: 4, w: 78, h: 38, frames: 30, wrap: 5, start: ['floor', 20], cast: ['chrome'], longest: 60000,
    about: 'With its own bed made it sees somebody asleep on the bare ground. It has another one, brings it on tiptoe and throws it under the sleeper, where it grows very softly. It stands very still when that one stirs. Then the blanket, and back into its own bed. The bed it gave is there until its sleeper wakes.',
    rows: ds => [{ design: testDesign('gardener'), label: 'Gardener\n(a test skin)', with: [{ design: ds.chrome, start: ['floor', 56] }] }],
    run: async (g, w, [other]) => {
      const nap = acts.nap(other, WOKEN, { minMs: 0, bed: false });
      await bedNight(g, 3000, () => { other.me.wakeRequest = true; });
      await nap;
    } },
  // ... and their cake (abilities/playercake.js), for one friend and for everybody.
  { id: 'player-cake', title: 'Player skins: a cake for two', S: 3, w: 92, h: 38, frames: 24, wrap: 6, longest: 20000, start: ['floor', 14], cast: ['clawd'],
    about: 'It brings a friend a big round cake on its hands, iced in its own main color. It cuts one slice and holds it out, and eats that itself. Then it pushes all the rest over: that is for you. The friend eats up to the last slice and pushes that back, and they share it.',
    rows: ds => [{ design: testDesign('gardener'), label: 'Gardener\n(a test skin)', with: [{ design: ds.clawd, start: ['floor', 64] }] }],
    run: (g, w, [friend]) => playercake.two([g, friend], playercake.tableForTwo(g.me, friend.me)) },
  { id: 'player-cake-all', title: 'Player skins: cake for everybody', S: 3, w: 180, h: 78, frames: 20, wrap: 4, longest: 30000, start: ['floor', 80], blocks: [[4, 50, 38], [128, 176, 44]], cast: ['clawd', 'duck', 'chrome', 'cat', 'ghost'],
    about: 'It rings on the plate with its sword, and up to five come from wherever they are. Each gets a slice, eats it and goes back to its place. The last slice was to be its own, but somebody hasn\'t had any. So what is left for the baker is the cherry.',
    rows: ds => [{ design: testDesign('keeper'), label: 'Lighthouse keeper\n(a test skin)', with: [[ds.clawd, 'floor', 57], [ds.duck, 'floor', 122], [ds.chrome, 0, 26], [ds.cat, 1, 162], [ds.ghost, 1, 138]].map(([design, ...start]) => ({ design, start })) }],
    run: (g, w, others) => { const table = playercake.tableForAll(g.me, others.map(o => o.me)); return playercake.all([g, ...table.guests.map(({ o }) => others.find(one => one.me === o))], table); } },
  // ... and their balcony (abilities/playerbalcony.js), with somebody near to wave to.
  { id: 'player-balcony', title: 'Player skins: a balcony', S: 3, w: 110, h: 66, frames: 24, wrap: 6, longest: 40000, start: [0, 40], blocks: [[4, 60, 34]], cast: ['clawd'],
    about: 'It builds itself three blocks out into the open, crouched and backwards, each right under its own heels. Out there it turns round, leans over to look down, and straightens up with a start: that is high. It stands for a while, looks about, waves to a friend, and takes the blocks up again on its way back.',
    rows: ds => [{ design: testDesign('gardener'), label: 'Gardener\n(a test skin)', with: [{ design: ds.clawd, start: ['floor', 92] }] }],
    run: g => balconyIdle.idle(g) },
  // ... and the quietest thing they do (abilities/playerfishing.js): at both ends of a window, and with a puddle where there's no end near.
  { id: 'player-fishing', title: 'Player skins: quiet fishing', S: 3, w: 66, h: 52, frames: 24, wrap: 8, longest: 20000, start: [0, 25], blocks: [[0, 34, 14]],
    about: 'It sits down at the end of a window and lets its line hang over the edge, where there is no water at all; the float lies still on nothing. Elsewhere it sits on a cushion of its own beside a puddle. For a good while nothing happens. Then the float goes down, and up comes a red badge with a 1 on it. It is a 2 by now, and a 3. So it shuts its eyes and lets it down again.',
    rows: () => [{ design: testDesign('gardener'), label: 'Gardener\n(a test skin)' },
      { design: testDesign('keeper'), label: 'Keeper\nwith a puddle', scene: { start: ['floor', 22], blocks: [] } },
      { design: testDesign('soot'), label: 'Soot\nthe other end', scene: { start: [0, 41], blocks: [[32, 66, 14]] } }],
    run: g => fishingIdle.idle(g) },
  // For each companion's own moves sheet: its own way of sleeping, fighting and travelling.
  { ...ACT, id: 'nap', own: true, title: 'Nap', about: 'Its own way of sleeping (cut to 4 s).', frames: 10, w: 56, start: ['floor', 16],   // wide enough for a bed
    hangs: sleepHangs, run: g => acts.sleep(g, () => true, { minMs: 4000, bed: !playNow(g.me, 'sleep') }) },   // (a drawn nap has no bed)
  { ...ACT, id: 'bug', own: true, title: 'Bug', about: 'A bug crawls out from behind the edge: it fights it its own way.', w: 56, start: ['floor', 16],
    run: g => acts.pestFight(g, g.me.anchor, 'bug') },
  // A few companions with different attacks, each meeting a glitch.
  { ...ACT, id: 'glitch', title: 'Glitch', w: 56, start: ['floor', 16], cast: ['clawd', 'vscode', 'ferris', 'duck', 'neko', 'recycle-bin'],
    about: 'Rarely a glitch turns up instead of a bug: a missing-texture cube in a color scheme of its own that loads in out of static, jitters and skips. Hit, it shatters into pixels; scared off, it switches off.',
    run: g => acts.pestFight(g, g.me.anchor, 'glitch') },
  // File basketball (engine/together.js): one shot each, by arms of every kind.
  { id: 'file-basketball', title: 'File basketball', S: 3, w: 88, h: 50, frames: 12, wrap: 6, start: ['floor', 44], cast: ['clawd', 'explorer', 'medusa', 'recycle-bin', 'dino', 'leprechaun', 'terminal'],
    about: 'Now and then, while somebody who can open up is on screen, one with an arm throws files to it, 3 to 5 of them (here one): it takes a file, dribbles it once (or tosses it up, with a hand that is close to the ground) and throws it in a high arc, and the catcher runs or dives to where it comes down. What the thrower carries is put away meanwhile. Not every file goes in.',
    rows: ds => SHOTS.map(([id, to, how, at, size = 0]) => ({ design: ds[id], label: [ds[id].name, how].filter(Boolean).join('\n'), setup: me => { me.size = size; }, with: [{ design: ds[to], start: ['floor', at] }] })),
    run: (g, w, [other]) => basketball(g, other, 1) },
  // Fights (fights.js): two companions in each row (and in one, a third watching), close fighter
  // against ranged, walker against flier, and two whose attacks take the other away.
  { ...DUEL, id: 'duel', title: 'Duel', cast: ['athena', 'artemis', 'hamster', 'clawd', 'spark', 'recycle-bin', 'ferris'],
    about: 'Now and then two that fight have a duel. Beside its own attack, which comes once or twice and never twice running, each has a few plain blows that suit its body: a shove, a kick, a jump on top, a sweep at the feet, a run into the other, or from afar a ball in its own color. One that fights up close goes after the other; one that shoots keeps its distance and pushes the other off when it\'s caught. Every blow winds up first, so the other can get out of its way and often answers at once. A hit lights it up with a bang and throws it back; about four plain ones beat it, its own attack counts double (counted, not shown). Beaten, one sits there dazed until the winner helps it up, and anyone else watches and cheers.',
    rows: ds => [duelists(ds, 'athena', 'artemis', 'hamster'), duelists(ds, 'clawd', 'spark'), duelists(ds, 'recycle-bin', 'ferris')],
    run: (g, w, [foe, fan]) => duelIn(g, foe, fan, w) },
  { ...DUEL, id: 'evil', title: 'Evil', start: ['floor', 14], cast: ['vscode', 'ferris', 'clawd', 'duck'],
    about: 'Rarely one that can turn evil does: its eyes glow red and it goes after the others one by one. One that fights has a duel with it, as above (beaten, the evil one is itself again); one whose switch for fights is off runs. After a while it shakes its head and is itself again.',
    rows: ds => [duelists(ds, 'vscode', 'ferris', null, 54), duelists(ds, 'clawd', 'duck', null, 54)],
    run: (g, w, [victim]) => evilIn(g, victim, w, { runs: victim.me.design.id === 'duck' }) },
  // Beaten in a duel, close up: small, wide and tall ones, ones that float or have no legs, and one
  // with a way of its own ("fall" in its "fight").
  { id: 'duel-defeat', title: 'Duel: beaten', S: 3, w: 44, h: 38, frames: 10, start: ['floor', 22],
    cast: ['clawd', 'ferris', 'krampus', 'medusa', 'ghost', 'duck', 'glyph', 'terminal', 'sticky-note'],
    about: 'An evil one with no hits left (or one struck by the biggest move of a god) reels from foot to foot, its eyes going round and stars circling over its head, sits down with a bump, and with a hiccup it pops like a bubble, into its own colors. It comes back a little later. A few go down a way of their own (Memo crumples up).',
    rows: ds => ['clawd', 'ferris', 'krampus', 'medusa', 'ghost', 'duck', 'glyph', 'terminal', 'sticky-note'].map(id => ({ design: ds[id], label: ds[id].name })),
    run: async g => { const fall = ability(g.me.design.fight?.fall)?.fall; await (fall ? fall(g) : fights.goDown(g)); await wait(350, g); } },
  // Every attack in a duel, landing on Clawd (on Termi for Clawd's own): one row per attack.
  { id: 'duel-attacks', title: 'Duel: every attack', S: 2, w: 90, h: 46, frames: 8, start: ['floor', 18], longest: 20000,
    cast: 'all',
    about: 'Each attack as it lands on another companion in a duel (here the other just stands there): it lights up, the blow that costs it a hit knocks it back a little, and an attack that takes hold of the other throws it about, swallows, mails or ships it away (it pops back a moment later). Ranged attackers shoot from afar.',
    rows: ds => attackRows(ds),
    run: (g, w, [foe]) => fights.attackOnce(g, foe, { area: pictureOf(w), ledges: () => [FLOOR] }) },
  { ...DUEL, id: 'heartscale', title: 'Final weighing', S: 2, w: 220, h: 124, frames: 24, whole: true, start: ['floor', 76], cast: ['anubis', 'terminal', 'clawd', 'duck'],
    about: 'Anubis calls for silence. His golden scales lift his opponent in one pan. Into the other he drops a single feather. For a moment they balance. Then the feather wins. Up goes his opponent, down comes the pan, and Anubis writes down the verdict.',
    rows: ds => [{ design: ds.anubis, label: 'Anubis\nvs one', with: [{ design: ds.terminal, start: ['floor', 170] }] },
      { design: ds.anubis, label: 'Anubis\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 170] }, { design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 122] }] }],
    run: (g, w, others) => heartscale.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(heartscale, 'heartscale', 'Final weighing', 'anubis', 76, 220, 124,
    'The pan drops to scoop up the other god. It hits bare ground and spins away empty.',
    [['ares', 154, 'vs Ares'], ['zeus', 204, 'vs Zeus,\nat the edge']]),
  // Ares's wrath (abilities/wrath.js), what he unleashes when he's losing a fight: on his opponent, and on everyone.
  { ...DUEL, id: 'wrath', title: 'Wrath of Ares', S: 2, w: 170, h: 90, start: ['floor', 70], cast: ['ares', 'terminal', 'clawd', 'duck'],
    about: 'When Ares is losing a fight he unleashes his wrath: he gathers his power, rises into a storm of ash and fire, and his war god form towers up in the clouds and hurls its burning spear straight up into them. It comes back as tall as the sky, down on his opponent, or now and then one on everyone on screen, and the ground burns and breaks. Then he floats back down.',
    rows: ds => [{ design: ds.ares, label: 'Ares\nvs one', with: [{ design: ds.terminal, start: ['floor', 140] }] },
      { design: ds.ares, label: 'Ares\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 140] }, { design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 112] }] }],
    run: (g, w, others) => wrath.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(wrath, 'wrath', 'Wrath of Ares', 'ares', 50, 210, 110,
    'Another god sees the spear come and leaps out from under it at the last moment, each in its own way. The spear comes down on the bare ground, and the war god is gone sooner than he came.',
    [['zeus', 135, 'vs Zeus'], ['hermes', 120, 'vs Hermes']]),
  { ...DUEL, id: 'heartquake', title: 'Crushing kiss', S: 2, w: 224, h: 124, frames: 24, whole: true, start: ['floor', 52], cast: ['aphrodite', 'terminal', 'clawd', 'duck'],
    about: 'Aphrodite checks her reflection and blows a kiss. It floats. It lands. Thump thump. Thump THUMP. She files a nail. Her admirers peel themselves off the floor, each quite sure the kiss was meant for them.',
    rows: ds => [{ design: ds.aphrodite, label: 'Aphrodite\nvs one', with: [{ design: ds.terminal, start: ['floor', 119] }] },
      { design: ds.aphrodite, label: 'Aphrodite\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 166] }, { design: ds.clawd, start: ['floor', 98] }, { design: ds.duck, start: ['floor', 132] }] }],
    run: (g, w, others) => heartquake.ultra(g, others.map(o => o.me), () => true) },
  missedStrip(heartquake, 'heartquake', 'Crushing kiss', 'aphrodite', 52, 224, 124,
    'The other god is gone before the kiss is there. It grows up in the air, comes down on nobody and breaks, and one petal of it finds its way back into her hand.',
    [['ares', 130, 'vs Ares'], ['hades', 200, 'vs Hades']]),
  { ...DUEL, id: 'sunwheel', title: 'Sun wheel', S: 2, w: 240, h: 136, whole: true, frames: 24, start: ['floor', 80], cast: ['apollo', 'terminal', 'clawd', 'duck'],
    about: 'Apollo whistles. Four horses of fire gallop across the sky, pulling the sun. He catches the reins and swings aboard. One turn, the horses split and the sun rolls right over his opponent, or sometimes everyone. Evening falls. Apollo plays two notes.',
    rows: ds => [{ design: ds.apollo, label: 'Apollo\nvs one', with: [{ design: ds.terminal, start: ['floor', 164] }] },
      { design: ds.apollo, label: 'Apollo\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 202] }, { design: ds.clawd, start: ['floor', 24] }, { design: ds.duck, start: ['floor', 128] }] }],
    run: (g, w, others) => sunwheel.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(sunwheel, 'sunwheel', 'Sun wheel', 'apollo', 80, 240, 136,
    'The other god leaps right over the sun and Apollo on top of it, and it rolls on over the bare ground and out.',
    [['artemis', 164, 'vs Artemis'], ['aphrodite', 60, 'vs Aphrodite']]),
  { ...DUEL, id: 'heartloop', title: 'Heart loop', S: 2, w: 240, h: 136, frames: 24, whole: true, start: ['floor', 76], cast: ['cupid', 'terminal', 'clawd', 'duck'],
    about: 'Cupid pulls the wrong arrow out of his quiver. It takes him along for the ride! One enormous heart, a turn and a dive, and he lands on his opponent’s head.',
    rows: ds => [{ design: ds.cupid, label: 'Cupid\nvs one', with: [{ design: ds.terminal, start: ['floor', 162] }] },
      { design: ds.cupid, label: 'Cupid\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 162] }, { design: ds.clawd, start: ['floor', 46] }, { design: ds.duck, start: ['floor', 112] }] }],
    // The friendly opponent stays sitting under him. Only the spectators pop.
    run: (g, w, others) => heartloop.ultra(g, others.map(o => o.me), target => {
      if (target !== others[0].me) return knockedOut(others)(target);
      setShape(target, 'squash', 'front');
      Object.assign(target.pose, { eyes: 'closed', sit: true });
      return true;
    }) },
  missedStrip(heartloop, 'heartloop', 'Heart loop', 'cupid', 76, 240, 136,
    'The other god slips out of the thread. The arrow pins the empty spot to the ground and Cupid flaps backwards.',
    [['zeus', 150, 'vs Zeus'], ['hermes', 50, 'vs Hermes']]),
  { ...DUEL, id: 'express', title: 'Special delivery', S: 2, w: 240, h: 136, frames: 24, whole: true, start: ['floor', 76], cast: ['hermes', 'terminal', 'clawd', 'duck'],
    about: 'Hermes yawns and vanishes. His paths hang in the air like a pair of wings. He takes his time tying a sandal. When he pulls the knot tight, all the blows arrive together. One last parcel needs a signature.',
    rows: ds => [{ design: ds.hermes, label: 'Hermes\nvs one', with: [{ design: ds.terminal, start: ['floor', 172] }] },
      { design: ds.hermes, label: 'Hermes\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 196] }, { design: ds.clawd, start: ['floor', 25] }, { design: ds.duck, start: ['floor', 131] }] }],
    run: (g, w, others) => express.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(express, 'express', 'Special delivery', 'hermes', 76, 240, 136,
    'The other god leaps clear as Hermes pulls the knot. The parcel bounces off the empty spot and flies away unsigned.',
    [['zeus', 148, 'vs Zeus'], ['artemis', 218, 'vs Artemis,\nat the edge']]),
  { ...DUEL, id: 'owlfall', title: 'Night Watch', S: 2, w: 240, h: 136, frames: 24, whole: true, start: ['floor', 76], cast: ['athena', 'terminal', 'clawd', 'duck'],
    about: 'Athena marks a spot with her spear. Two moons open over the battlefield and blink. Her owl sweeps down in silence and drops its catch on her shield. One golden peal for each opponent. Exactly as planned.',
    rows: ds => [{ design: ds.athena, label: 'Athena\nvs one', with: [{ design: ds.terminal, start: ['floor', 180] }] },
      { design: ds.athena, label: 'Athena\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 180] }, { design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 130] }] }],
    run: (g, w, others) => owlfall.ultra(g, others.map(o => o.me), () => true) },
  missedStrip(owlfall, 'owlfall', 'Night Watch', 'athena', 76, 240, 136,
    'The other god darts out from under the talons. They close on bare ground and the owl flies off empty.',
    [['ares', 148, 'vs Ares'], ['hermes', 190, 'vs Hermes']]),
  // Clawd's ultracode (abilities/ultracode.js), its last resort in a fight: on its opponent, and on everyone.
  { ...DUEL, id: 'ultracode', title: 'Clawd: ultracode', S: 2, w: 240, h: 136, frames: 24, whole: true, start: ['floor', 80], cast: ['clawd', 'terminal', 'chrome', 'duck'],
    about: 'It types one word, and presses Enter. The screen is its terminal: code shoots across the sky, Clawd goes up in all colors with its sunglasses on, and windows pop open everywhere, in each of them a little one that types like mad. Then they all jump out and juggle its opponent up into the sky (or now and then everyone on screen), while the others climb onto each other behind it and are one Clawd as high as the screen. One blow, straight down. Done, and ticked off. One of them is late.',
    rows: ds => [{ design: ds.clawd, label: 'Clawd\nvs one', with: [{ design: ds.terminal, start: ['floor', 184] }] },
      { design: ds.clawd, label: 'Clawd\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 200] }, { design: ds.chrome, start: ['floor', 22] }, { design: ds.duck, start: ['floor', 138] }] }],
    run: (g, w, others) => ultracode.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(ultracode, 'ultracode', 'Clawd: ultracode', 'clawd', 80, 240, 136,
    'All the little ones jump out at once, and there is nobody there: they bump into each other in the air and come down on a heap.',
    [['ares', 170, 'vs Ares'], ['hermes', 130, 'vs Hermes']]),
  // Clawd's ultrathink (abilities/ultrathink.js), its other last resort: on its opponent, and on everyone.
  { ...DUEL, id: 'ultrathink', title: 'Clawd: ultrathink', S: 2, w: 240, h: 136, frames: 24, whole: true, start: ['floor', 80], cast: ['clawd', 'terminal', 'chrome', 'duck'],
    about: 'It closes its eyes and thinks. It rises, and its little ones come from everywhere, ring after ring round it, and each of them sends a ray into it. Think, think hard, think harder: with every ray it is larger and hotter, and the wheel of rays turns quicker. Ultrathink: they all go into it, it opens its eyes, and all of it goes out of it in one beam of every color, through its opponent (or now and then through everyone on screen). Then nothing is left in it, and it sinks down as small as one of them. The last one comes running and gives it its ray.',
    rows: ds => [{ design: ds.clawd, label: 'Clawd\nvs one', with: [{ design: ds.terminal, start: ['floor', 184] }] },
      { design: ds.clawd, label: 'Clawd\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 200] }, { design: ds.chrome, start: ['floor', 22] }, { design: ds.duck, start: ['floor', 138] }] }],
    run: (g, w, others) => ultrathink.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(ultrathink, 'ultrathink', 'Clawd: ultrathink', 'clawd', 80, 240, 136,
    'The beam pours down where the other one stood. Clawd has spent its last ray and floats down like a leaf.',
    [['ares', 160, 'vs Ares'], ['hermes', 130, 'vs Hermes']]),
  // The giants of the player skins (abilities/playergiantfight.js), their last resort against each other.
  { ...DUEL, id: 'giant-fight-two', title: 'Player skins: two giants', S: 2, w: 330, h: 146, frames: 48, wrap: 6, whole: true, start: ['floor', 138],
    about: 'Two player skins, and under the feet of each a giant rises that looks just like it. Every blow knocks blocks out, and they roll away. Up on the head its builder sees the hole, has a new block in its hand and closes it, and climbs down for what is further down. A hook into the chest, one from above onto an arm that is put up, head against head, a leg gone. Then one of them is too slow once, and the next blow goes right through. Nothing holds the head any more: down it comes with its builder on top, and all of it is one heap.',
    rows: () => [{ design: testDesign('gardener'), label: 'Gardener\nvs Lighthouse\nkeeper', with: [{ design: testDesign('keeper'), start: ['floor', 192] }] },
      { design: testDesign('knight'), label: 'Knight\nvs the same\nonce more', with: [{ design: { ...testDesign('knight'), id: 'skin-knight-2' }, start: ['floor', 192] }] }],
    run: (g, w, others) => playergiantfight.ultra(g, others.map(o => o.me), knockedOut(others, true)) },
  // Two player skins and their beds (abilities/playerbedfight.js).
  { ...BEDFIGHT, id: 'player-beds', title: 'Player skins: my bed, your bed', w: 200, h: 100, frames: 60, start: ['dragged:top', 80], drags: { window: [2, 198, 20, 6], way: () => 0 },
    about: 'Now and then two of them bring their beds along to a duel, each under a cover of blocks. As long as its bed stands, whoever is beaten comes back. So the other one goes for the bed.',
    rows: () => [bedRow('gardener', 'keeper', 'All of it,\non a window', { nth: 4, rules: { brings: ['dynamite', 'fireball', 'jump'] } }, 120, 'dragged:top')] },
  { ...BEDFIGHT, id: 'player-beds-built', title: 'Player skins: a bed and a cover',
    about: 'A bow, and each runs to its end, puts its bed down and builds a cover round it, of one kind inside and another one outside, the last blocks from on top. A look at each other, and off they go.',
    rows: () => [bedRow('gardener', 'knight', 'Wool,\nstone', { until: 'built', after: 700, rules: { kinds: ['wool', 'stone'] } }), bedRow('courier', 'reefling', 'Glass,\nplanks', { until: 'built', after: 700, rules: { kinds: ['glass', 'hotdog'] } })] },
  { ...BEDFIGHT, id: 'player-beds-hard', title: 'Player skins: what is under the wool', frames: 48,
    about: 'The wool is quickly cut away, and there it is: obsidian. That takes long, and its owner is back sooner. Until the one time it isn\'t.',
    rows: () => [bedRow('courier', 'gardener', 'Obsidian\nunder wool', { nth: 6, from: 'ready', until: 'broken', whose: 1, after: 900, rules: { kinds: ['stone', 'obsidian'] }, ready: (D, [, q], blow) => blow(q) })] },
  { ...BEDFIGHT, id: 'player-beds-back', title: 'Player skins: back above its cover',
    about: 'The blow that would have beaten it, but its bed stands. A small light goes home. Even if the bed breaks on the way, its owner drops onto the remaining blocks for one last life.',
    rows: () => [bedRow('gardener', 'keeper', 'It is home\nin a moment', { from: 'ready', until: 'back', after: 1500, rules: { kinds: ['stone', 'glass'] }, ready: (D, [, q], blow) => blow(q) }),
      bedRow('keeper', 'soot', 'One last\nlife', { nth: 1, from: 'ready', until: 'back', whose: 1, after: 1500, rules: { kinds: ['stone', 'wool'] }, ready: (D, [, q], blow) => { for (const b of q.cover.route(q.dir)) b.there = false; D.ground.changed(); blow(q); } })] },
  { ...BEDFIGHT, id: 'player-beds-broken', title: 'Player skins: no bed any more',
    about: 'The way is open, and the bed breaks. For a moment everything holds its breath. The next defeat is final, but whoever is already on the way home comes back once more.',
    rows: () => [bedRow('courier', 'knight', 'Before\nits eyes', { nth: 8, from: 'ready', until: 'broken', whose: 1, after: 1500, rules: { kinds: ['stone', 'hotdog'] }, ready: (D, [, q], blow) => blow(q) }),
      bedRow('keeper', 'soot', 'On its\nway back', { nth: 1, from: 'ready', until: 'back', whose: 1, after: 1500, rules: { kinds: ['stone', 'wool'] }, ready: (D, [, q], blow) => { for (const b of q.cover.route(q.dir)) b.there = false; D.ground.changed(); blow(q); } })] },
  { ...BEDFIGHT, id: 'player-beds-end', title: 'Player skins: the last one standing', frames: 36,
    about: 'Three cuts in a row, a jump down off a cover, or caught as it runs away: never the same as the last time. The winner jumps on its bed if it still stands. On its last life it jumps with the sword up under two small fireworks. Both say thanks, quickly up and down.',
    rows: () => [['row', 'Three\nin a row', 1, 3, 'gardener', 'knight'], ['top', 'Down off\na cover', 4, 1, 'keeper', 'reefling'], ['run', 'It runs', 4, 1, 'soot', 'courier']].map(([how, what, nth, hits, a, b]) => bedRow(a, b, what, { nth, from: 'ready', rules: { kinds: ['wool', 'glass'], ends: [how] }, ready: (D, [, q]) => { q.cover.breaks(clock.now()); q.f.hp = hits; } }))
      .concat(bedRow('courier', 'keeper', 'On its\nlast life', { from: 'ready', ready: (D, [p, q], blow) => { p.cover.breaks(clock.now()); q.cover.breaks(clock.now()); blow(q); } })) },
  { ...BEDFIGHT, id: 'player-beds-dynamite', title: 'Player skins: dynamite', frames: 36,
    about: 'Put down at the other one\'s cover in passing. As the cord burns nobody waits there: whoever has put it down is off, and back in as it goes off, hides behind a block, or rides up on it. The other one sees it, and runs. Wool and planks are gone then, down to the bed; obsidian only loses the wool it hides under.',
    rows: () => {
      const goes = (D, [p, q], blow) => { p.has.dynamite = 1; blow(q); };
      return [bedRow('gardener', 'keeper', 'At wool', { nth: 1, from: 'dynamite', until: 'blast', after: 1200, rules: { brings: ['dynamite'], kinds: ['stone', 'wool'] }, ready: goes }),
        bedRow('courier', 'knight', 'Obsidian\nunder wool', { nth: 3, from: 'dynamite', until: 'blast', after: 1200, rules: { brings: ['dynamite'], kinds: ['stone', 'obsidian'] }, ready: goes }),
        bedRow('reefling', 'gardener', 'Both of\nthem there', { nth: 7, from: 'dynamite', until: 'blast', after: 1200, rules: { brings: ['dynamite'], kinds: ['wool', 'hotdog'], late: 0 } }),
        bedRow('soot', 'reefling', 'Up on it', { nth: 3, from: 'dynamite', until: 'rode the blast', after: 900, rules: { brings: ['blastjump'], kinds: ['glass', 'hotdog'] }, ready: goes })];
    } },
  { ...BEDFIGHT, id: 'player-beds-fire', title: 'Player skins: fire balls', frames: 24,
    about: 'Thrown with one hand, straight on. Of a cover a block or two go, and others burn for a while. Whoever is hit flies back and runs about in flames until they are out. Or it hops over it, or sends it back with the sword.',
    rows: () => {
      const goes = (D, [p, q], blow) => { p.has.fireball = 1; blow(q); }, at = (kind, nth) => ({ nth, from: 'fire ball', until: 'ball at a cover', after: 1500, rules: { brings: ['fireball'], kinds: ['glass', kind], throws: 1 }, ready: goes });
      // (Just that one ball, and nobody's sword.)
      const alone = (D, [p, q]) => { p.has.fireball = 1; q.has.fireball = 0; p.next = q.next = clock.now() + 9000; };
      return [bedRow('gardener', 'keeper', 'At wool', at('wool', 1)), bedRow('courier', 'soot', 'At planks', at('hotdog', 2)), bedRow('knight', 'reefling', 'At wool over\nstone', at('stone', 1)),
        ...[['Hit, and\nin flames', 'burnt out', [0, 0, 0], 'keeper', 'courier', 0], ['Over it', 'over the ball', [1, 0, 0], 'gardener', 'knight', 1], ['And back', 'knocked back', [0, 1, 0], 'reefling', 'keeper', 12]].map(([what, until, answers, a, b, nth]) => bedRow(a, b, what, { nth, from: 'fire ball', until, after: 700, rules: { brings: ['fireball'], answers, throws: 0, early: 0 }, ready: alone }))];
    } },
  { ...BEDFIGHT, id: 'player-beds-leap', title: 'Player skins: up and over', frames: 36, h: 92,
    about: 'A fire ball at its own feet, and up it goes, in one great leap over the middle and down on the other one\'s cover.',
    rows: () => [bedRow('gardener', 'keeper', 'From its\nown feet', { nth: 7, from: 'ready', until: 'leapt', after: 900, rules: { brings: ['jump'], kinds: ['stone', 'wool'] }, ready: (D, [p, q], blow) => { p.has.fireball = 1; blow(q); } }),
      bedRow('courier', 'knight', 'The other one\nlooks after it', { from: 'leaps', until: 'leapt', after: 1200, rules: { brings: ['jump'], kinds: ['hotdog', 'glass'] } })] },
  { ...BEDFIGHT, id: 'player-beds-drinks', title: 'Player skins: on the way in', frames: 18,
    about: 'One races the light back to the bed, one springs straight to the roof, one slips by while the guard cuts at its footprints.',
    rows: () => ['speed', 'leap', 'unseen'].map((name, i) => bedRow(['gardener', 'keeper', 'knight'][i], 'courier', ['Speed', 'Up high', 'Unseen'][i], { from: 'drinks', until: 'arrived', after: 650, rules: { brings: [name], kinds: ['wool', 'stone'] }, ready: (D, [p, q], blow) => { p.has.food = name; q.has.food = null; if (!i) blow(q); } })) },
  { ...BEDFIGHT, id: 'player-beds-fruit', title: 'Player skins: one hit left', frames: 12,
    about: 'A golden pear buys one hit back if there is time to finish it.',
    rows: () => ['One more', 'Behind wool', 'Too slow'].map((what, i) => bedRow('keeper', 'gardener', what, { nth: i === 2 ? 1 : 0, from: i === 1 ? 'ready' : 'bites', until: i === 2 ? 'dropped' : 'ate', after: 650, rules: { brings: i ? [] : ['fruit'], kinds: ['stone', 'wool'] }, ready: (D, [p, q]) => {
      p.f.hp = 1; p.has.food = 'fruit'; q.has.food = null;
      if (!i) return;
      if (i === 2) {
        // Just the run at the pear, from a clear lane.
        for (const row of D.beds.moves.ROWS) {
          const [name, likes] = row;
          row[1] = (who, k) => !p.has.food || name === 'is thrown' || name === 'takes a mouthful' || name === 'goes for whoever does that'
            ? likes(who, k) : name === 'dances' ? 0.001 : 0;
        }
      }
      const middle = D.beds.place.base.geom().x1 + (p.at + q.at) / 2;
      for (const who of [p, q]) {
        if (who.f.act) who.f.act.cut = true;
        who.next = who.built = clock.now() + 2000;
        D.ground.puts(who.me, middle - who.dir * (i === 1 ? 24 : 34) * who.s);
        Object.assign(who.b, { vx: 0, vy: 0, air: false, go: 0 });
      }
    } })) },
  { ...BEDFIGHT, id: 'player-beds-shots', title: 'Player skins: arrows and hooks', frames: 16, wrap: 4,
    about: 'A needle sends one flying. A hook catches the other and pulls it into reach.',
    rows: () => ['bow', 'rod'].map((name, i) => bedRow('courier', 'keeper', i ? 'Reeled in' : 'Off the top', { from: 'aims', until: i ? 'hooked' : 'pierced', after: 760, rules: { brings: [name], kinds: ['wool', 'stone'] }, ready: (D, [p, q]) => {
      p.has[name] = 2; q.has[name] = 0;
      p.next = q.next = clock.now() + 2000;
      if (q.f.act) q.f.act.cut = true;
      const x = D.beds.place.base.geom().x1 + q.at;
      if (i) {
        for (const b of q.cover.blocks) b.there = false;
        D.ground.changed();
      }
      D.ground.puts(q.me, x - q.s);
      for (const who of [p, q]) Object.assign(who.b, { vx: 0, vy: 0, air: false, go: 0 });
      D.ground.puts(p.me, x - (i ? 63 : 86) * p.s);
    } })) },
  { ...BEDFIGHT, id: 'player-beds-edge', title: 'Player skins: over the edge', w: 240, h: 150, frames: 24, wrap: 4, start: ['dragged:top', 100], drags: { window: [30, 210, 66, 4], way: () => 0 },
    about: 'A cut at the lip of a window. One falls and comes back out of its bed. The other catches itself on wool and climbs back.',
    rows: () => ['fall', 'save'].map((name, i) => bedRow(i ? 'keeper' : 'gardener', 'courier', i ? 'Just in time' : 'Too late', { from: 'shoved', until: i ? 'saved' : 'fell', after: i ? 400 : 1700, rules: { brings: [name], kinds: ['wool', 'stone'] } }, 140, 'dragged:top')) },
  { ...BEDFIGHT, id: 'player-beds-last', title: 'Player skins: with no bed left', w: 240, h: 140, frames: 24, wrap: 4, start: ['dragged:top', 100], drags: { window: [30, 210, 66, 4], way: () => 0 },
    about: 'Caught by an arrow on the run, too close to its own dynamite, or sent right off the window.',
    rows: () => ['arrow', 'blast', 'edge'].map((how, i) => bedRow('keeper', 'courier', ['On the run', 'Its own fuse', 'No way back'][i], { from: i === 2 ? 'backs away' : 'ready', until: 'ends', after: 850, rules: { kinds: ['wool', 'stone'], ends: [how] }, ready: (D, [, q]) => { q.cover.breaks(clock.now()); q.f.hp = 1; } }, 140, 'dragged:top')) },
  { ...COVER, id: 'player-covers', title: 'Player skins: the covers round their beds',
    about: 'Each kind there is: built from the back to the front in quick beats, worked on and let go of (whole again at once), two blocks taken out on the way in, and those filled with wool. Then dynamite at its foot, which wool and planks don\'t stand, but stone, glass and obsidian do, and fire, which takes a few blocks of wool or planks and lets others burn for a while.',
    rows: () => [...COVERS.map(kind => coverRow({ wool: 'Wool', hotdog: 'Planks\nunder wool', stone: 'Stone\nunder wool', glass: 'Stone\nunder glass', obsidian: 'Obsidian\nunder wool' }[kind], { kind, script: coverLife })), coverRow('With little\nroom', { kind: 'hotdog', room: 1, script: coverLife }, 80)] },
  { ...COVER, id: 'player-cover-ground', title: 'Player skins: a cover to stand on', w: 110, h: 66, frames: 20,
    about: 'A cover is in everybody\'s way: a dash ends at its face, and a throw at the next step up. From block to block one gets up on it and stands there, and when the block under its feet goes, it falls onto the next.',
    rows: () => [
      coverRow('Stopped:\na dash,\na throw', { kind: 'hotdog', built: true, middle: 50, async script({ foe, gF, ground, S }) {
        const x0 = foe.x, to = async (x, ms) => { foe.moving = true; const from = foe.x; try { await animate(ms, gF, t => { foe.x = from + (x - from) * t; }); await wait(300, gF); } finally { foe.moving = false; ground.puts(foe, foe.x); } };
        await to(20 * S, 500); await to(x0, 300);
        await ground.flies(gF, { vx: -130, vy: 120, turns: 1 }); await wait(400, gF);
      } }, 102),
      coverRow('Up on it and\ndown again', { kind: 'stone', built: true, middle: 50, async script({ foe, gF, ground, at, S }) { await ground.climbs(gF, at(1)); await wait(500, gF); await ground.climbs(gF, 12 * S + 82 * S); await wait(300, gF); } }, 102),
      coverRow('Its block\ngoes', { kind: 'wool', built: true, middle: 50, async script({ foe, gF, ground, cover, at }) {
        ground.puts(foe, at(1)); setShape(foe, 'side', 'side', -1); await wait(400, gF);
        for (const up of [2, 1, 0]) { for (const b of cover.blocks) if (b.at === 1 && b.up === up && b.near >= 0) while (b.there && cover.works(gF.me, b, clock.now(), 4) !== null) await tick(gF); await wait(600, gF); if (!foe.anchor) ground.puts(foe, foe.x); }
      } }, 102),
      coverRow('Dynamite\nbeside it', { kind: 'hotdog', built: true, middle: 50, async script({ me, g, foe, gF, ground, at, explodes }) { ground.puts(foe, at(2)); await wait(300, gF); await explodes({ at: 3, up: 1, near: 0 }, 700); await wait(1200, gF); } }, 102)] },
  // The weapons of the player skins (abilities/playermace.js, playerarcher.js, playerrod.js, playertower.js), each hitting and missing.
  { ...WEAPON, id: 'player-mace', title: 'Player skins: the mace', w: 92, h: 100, start: ['floor', 24], cast: ['clawd', 'duck'],
    about: 'A pincushion as big as a head on a short stick, so heavy that it takes a wind to get it off the ground. High over the other one it turns over and comes down head first. The air it presses out throws it up again, and it comes down once more, and once more, less and less likely each time. Beside the other one it sticks fast in the ground, stands on its hands up there, topples over and sits in its own dust.',
    rows: ds => [weaponRow('mace', 'gardener', 'three times', ds.clawd, 50, { odds: [1, 1] }), weaponRow('mace', 'keeper', 'once, and past it', ds.duck, 50, { odds: [0, 0] }), weaponRow('mace', 'knight', 'past it', ds.clawd, 50, { fate: 'out' })] },
  { ...WEAPON, id: 'player-bow', title: 'Player skins: the bow', w: 112, h: 48, start: ['floor', 26], cast: ['clawd', 'terminal', 'duck'],
    about: 'A bow taller than its archer, wrapped in strips of its own cloth. What it shoots is a needle as long as an arm, with a thread through its eye. It stays in what it hits for a moment, and the thread sinks down. With the other one close by it leaps back first and shoots from up there.',
    rows: ds => [weaponRow('bow', 'gardener', 'from far off', ds.clawd, 90), weaponRow('bow', 'keeper', 'close by', ds.terminal, 50), weaponRow('bow', 'knight', 'past it', ds.duck, 84, { fate: 'out' }),
      weaponRow('bow', 'gardener', 'stopped', testDesign('keeper'), 84, { fate: 'out', way: 'block' })] },
  { ...WEAPON, id: 'player-rod', title: 'Player skins: the fishing rod', w: 104, h: 54, start: ['floor', 30], cast: ['clawd', 'duck', 'docker'],
    about: 'The hook goes round over its head and off it flies. One pull, and the other one stands right in front of it, for as long as it takes to blink. Somebody much heavier stays where they are, and then it is the rod that pulls. With nothing on the hook it falls on its bottom, and the hook comes back and lands on its own head.',
    rows: ds => [weaponRow('rod', 'keeper', 'caught', ds.clawd, 78), weaponRow('rod', 'knight', 'somebody heavy', ds.docker, 78), weaponRow('rod', 'gardener', 'nothing on it', ds.duck, 74, { fate: 'out' }),
      weaponRow('rod', 'knight', 'a cushion on it', testDesign('gardener'), 76, { fate: 'out', way: 'block' })] },
  { ...WEAPON, id: 'player-net', title: 'Player skins: the stretchy net', S: 3, w: 104, h: 66, frames: 40, start: ['floor', 26], cast: ['clawd', 'duck', 'docker'],
    about: 'A net of elastic cord in its own colors flies out of a hoop and round the other one, and its buttons hold it to the ground. Whoever is in it gets as far as the cords let them and no further, and back they fly, right into the hoop: from this side, from the other side, and straight up. Down again with all the cords have, most of the buttons jump off, and the last one hits the skin on the head.',
    rows: ds => [weaponRow('box', 'gardener', 'caught', ds.clawd, 54), weaponRow('box', 'keeper', 'caught', ds.duck, 54), weaponRow('box', 'knight', 'caught', ds.docker, 56),
      weaponRow('box', 'keeper', 'past it', testDesign('gardener'), 54, { fate: 'out' }), { ...weaponRow('box', 'gardener', 'a bug', null, 0, { pest: 'bug' }), with: [] }],
    run: (g, w, others) => (g.me.shows.pest ? acts.pestFight(g, g.me.anchor, g.me.shows.pest, playerfight.moves.find(m => m.id === 'box').move.attack) : WEAPON.run(g, w, others)) },
  { ...WEAPON, id: 'player-net-low', title: 'Player skins: the stretchy net with little room', S: 3, w: 104, h: 24, frames: 40, start: ['floor', 26], cast: ['clawd', 'docker'],
    about: 'Close under the top of the screen it goes low under the one in the net, which flies over it, and the last blow sends that one off to the side: both stay in the picture.',
    rows: ds => [weaponRow('box', 'gardener', 'Clawd', ds.clawd, 54), weaponRow('box', 'knight', 'a wide one', ds.docker, 56)] },
  { ...WEAPON, id: 'player-blocks', title: 'Player skins: cushions in a fight', w: 88, h: 100, start: ['floor', 30], cast: ['clawd', 'terminal', 'duck'],
    about: 'Three cushions under its own feet, and down it comes from up there, sitting on the biggest of all. Beside the other one that throws it off again, right back into its own tower. And in the last moment before a blow it holds two of them up, or one over its head: there it lands, and feathers fly.',
    rows: ds => [weaponRow('blocks', 'gardener', 'on top', ds.clawd, 54), weaponRow('blocks', 'keeper', 'past it', ds.duck, 54, { fate: 'out' }),
      { ...weaponRow('charge', 'knight', 'stopped', testDesign('knight'), 62, { fate: 'out', way: 'block' }), design: ds.clawd, label: 'Clawd\nstopped' },
      weaponRow('mace', 'knight', 'stopped from\nabove', testDesign('keeper'), 58, { fate: 'out', way: 'block' })] },
  // What they have with them beside those (abilities/playersuit.js, playerdrink.js, playerunseen.js, playercharm.js), each in a duel.
  { ...EXTRA, id: 'player-suit', title: 'Player skins: armor for a duel', w: 92, h: 50, frames: 16, wrap: 8, start: ['floor', 24], cast: ['clawd', 'duck', 'terminal'],
    about: 'A nod in the place of a bow, and its own armor comes clattering down on it, piece after piece, in little more than a second. The other one steps back and has a look at it. What is left of it after the duel falls off it again.',
    rows: ds => [['gardener', ds.clawd], ['keeper', ds.duck], ['knight', ds.terminal]].map(([skin, foe]) => extraRow('armor', skin, 'its own set', foe, 70, { shown: (D, me, foe, tell) => tell.used })) },
  { ...EXTRA, id: 'player-drinks', title: 'Player skins: something to drink', w: 116, h: 78, frames: 30, wrap: 6, start: ['floor', 26], cast: ['clawd', 'duck'],
    about: 'A cup sewn of cloth with a cushion for a lid, one long sip through the straw, and over its shoulder it goes. The orange one makes it quick, with a trail behind its feet. The green one lets it jump twice as high, right over the other one. Somebody who gets there in time knocks the cup out of its hand.',
    rows: ds => [extraRow('quick', 'keeper', 'quick', ds.clawd, 88, { begins: D => D.f.get(D.fighters[0]).doing === 'drinks', shown: (D, me, foe, tell) => tell.used, after: 5200 }),
      extraRow('high', 'gardener', 'over it', ds.duck, 88, { begins: D => D.f.get(D.fighters[0]).doing === 'drinks', shown: (D, me, foe, tell) => tell.used, after: 5200 })] },
  { ...EXTRA, id: 'player-unseen', title: 'Player skins: gone from sight', w: 116, h: 52, frames: 36, wrap: 6, start: ['floor', 26], cast: ['clawd', 'dino'],
    about: 'The violet one, and the other one can\'t see it any more. You still can: a thin line of light shows where it is. The other one looks for it, walks up to where it was and strikes at nothing. Meanwhile it has tiptoed over its head, stands right behind it with its hands to its mouth, and gives it one from there. With that it is back.',
    rows: ds => [['gardener', ds.clawd], ['knight', ds.dino]].map(([skin, foe]) => extraRow('unseen', skin, 'unseen', foe, 88, { begins: D => D.f.get(D.fighters[0]).doing === 'drinks', shown: (D, me, foe, tell) => tell.seen, after: 700 })) },
  { ...EXTRA, id: 'player-charm', title: 'Player skins: the charm', w: 124, h: 70, frames: 28, wrap: 7, start: ['floor', 44], cast: ['terminal', 'dino'],
    about: 'A tiny figure of itself, all of gold, hangs on a cord at its neck. The blow that would beat it breaks that instead: the figure stands behind it, larger than life, in turning rays, and bursts into its squares. It is up again, with a single hit left. The other one leaps back and can\'t believe it. Then it goes on.',
    rows: ds => [['keeper', ds.terminal], ['gardener', ds.dino]].map(([skin, foe]) => extraRow('charm', skin, 'its last hit', foe, 84, { hits: [0.75, 4], begins: (D, me, foe) => !!D.f.get(foe).attack, shown: (D, me, foe, tell) => tell.used, after: 2100 })) },
  // Poseidon's white horses (abilities/whitehorses.js), his last resort: on his opponent, and on everyone.
  { ...DUEL, id: 'whitehorses', title: 'White horses', S: 2, w: 170, h: 90, frames: 24, start: ['floor', 70], cast: ['poseidon', 'terminal', 'clawd', 'duck'], whole: true,
    about: 'When Poseidon is losing a fight he calls the whole sea: it runs off to the side of the screen, stands up there as high as the screen, and horses of foam gallop out of it. The first comes down on his opponent, and now and then the wave takes everyone on screen. It parts around him, runs off, and leaves a rainbow.',
    rows: ds => [{ design: ds.poseidon, label: 'Poseidon\nvs one', with: [{ design: ds.terminal, start: ['floor', 140] }] },
      { design: ds.poseidon, label: 'Poseidon\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 140] }, { design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 112] }] }],
    run: (g, w, others) => whitehorses.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(whitehorses, 'whitehorses', 'White horses', 'poseidon', 60, 216, 114,
    'The other god leaps ahead of the wave, or over it where there is no room. The hooves come down on the bare ground, and the whole wave falls after them.',
    [['apollo', 114, 'vs Apollo'], ['zeus', 192, 'vs Zeus,\nat the edge']]),
  // Zeus's last resort (abilities/skybreak.js): on his opponent, and on everyone.
  { ...DUEL, id: 'skybreak', title: 'Skybreaker', S: 2, w: 170, h: 90, whole: true, start: ['floor', 70], cast: ['zeus', 'terminal', 'clawd', 'duck'],
    about: 'When Zeus is losing a fight he breaks the sky: he hurls his thunderbolt up, it sticks there, and cracks run out from it to above his opponent, or now and then above everyone on screen. He turns away and strokes his beard, and behind him the sky breaks open from top to bottom in the shape of a thunderbolt, with Olympus behind it. Then it closes, and his thunderbolt drops back into his hand.',
    rows: ds => [{ design: ds.zeus, label: 'Zeus\nvs one', with: [{ design: ds.terminal, start: ['floor', 140] }] },
      { design: ds.zeus, label: 'Zeus\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 140] }, { design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 112] }] }],
    run: (g, w, others) => skybreak.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(skybreak, 'skybreak', 'Skybreaker', 'zeus', 50, 200, 106,
    'Zeus closes his eyes and strokes his beard a moment too long. The sky comes down where nobody is any more. He opens one eye.',
    [['poseidon', 120, 'vs Poseidon'], ['clawd', 84, 'vs Clawd,\nclose by']]),
  // Artemis's last resort (abilities/moonbow.js): on her opponent, and on everyone.
  { ...DUEL, id: 'moonbow', title: 'Moon bow', S: 2, w: 200, h: 112, frames: 24, whole: true, start: ['floor', 70], cast: ['artemis', 'terminal', 'clawd', 'duck'],
    about: 'When Artemis is losing a fight she calls the moon with one finger. It comes down out of the sky, a crescent as high as the screen, she leaps up into it, and it turns onto its side and is her bow. She lays on an arrow of moonlight, draws, and the moon bends with it. For one breath nothing moves. Then she lets go, and at once the arrow is through her opponent (now and then through everyone on screen) and stands in the ground behind it, trembling. Out of its trail leaps a whole hunt, stags and hounds of silver light, and runs after it on a path of stars, over her opponent and past it, and away. Small white flowers grow out of the arrow. One fawn is late.',
    rows: ds => [{ design: ds.artemis, label: 'Artemis\nvs one', with: [{ design: ds.terminal, start: ['floor', 140] }] },
      { design: ds.artemis, label: 'Artemis\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 140] }, { design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 112] }] }],
    run: (g, w, others) => moonbow.ultra(g, others.map(o => o.me), knockedOut(others)) },
  missedStrip(moonbow, 'moonbow', 'Moon bow', 'artemis', 70, 220, 124,
    'In the breath before she lets go the other god dives away, low under the arrow. It stands in the bare ground and trembles, and the hunt rushes on, after nobody.',
    [['clawd', 140, 'vs Clawd'], ['apollo', 200, 'vs Apollo,\nat the edge']]),
  // Hades's last resort (abilities/handfrombelow.js): on his opponent, and on everyone.
  { ...DUEL, id: 'handfrombelow', title: 'Hand from below', S: 2, w: 200, h: 112, frames: 24, whole: true, start: ['floor', 70], cast: ['hades', 'terminal', 'clawd', 'duck'],
    about: 'When Hades is losing a fight he taps the ground, once. A soul runs off along the floor, the ground opens, and a hand of shadow as high as the screen comes out, finger by finger. It closes around his opponent (when it is for everyone on screen, each of the others gets a finger) and pulls it under. He looks at his nails. Then the ground burps and spits it out, pale, a small soul on its head, and he whistles that one back.',
    rows: ds => [{ design: ds.hades, label: 'Hades\nvs one', with: [{ design: ds.terminal, start: ['floor', 140] }] },
      { design: ds.hades, label: 'Hades\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 140] }, { design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 112] }] }],
    run: (g, w, others) => handfrombelow.ultra(g, others.map(o => o.me), knockedOut(others, true)) },
  missedStrip(handfrombelow, 'handfrombelow', 'Hand from below', 'hades', 64, 224, 124,
    'The other god leaps away as the fingers spread. The hand closes on air, opens to see what it caught and sinks back into the ground.',
    [['zeus', 128, 'vs Zeus'], ['clawd', 192, 'vs Clawd,\nat the edge']]),
  // Bastet's last resort (abilities/greatpaw.js): on her opponent, and on everyone.
  { ...DUEL, id: 'greatpaw', title: 'Paw of Bastet', S: 2, w: 240, h: 136, frames: 24, whole: true, start: ['floor', 84], cast: ['bastet', 'terminal', 'clawd', 'duck'],
    about: 'When Bastet is losing a fight she yawns, stretches, sits down and lifts one small paw. And out of the top of the screen comes a cat\'s paw as high as the screen, which does whatever her small one does. She bats her opponent away and pulls it back like a toy (or now and then everyone on screen, one after the other), draws her paw far back, and slaps: once, flat, from the side, and it flies off the other side of the screen in one line, the colors of her bracelet behind it. A little later it looks round the edge and hops back in, dizzy.',
    rows: ds => [{ design: ds.bastet, label: 'Bastet\nvs one', with: [{ design: ds.terminal, start: ['floor', 170] }] },
      { design: ds.bastet, label: 'Bastet\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 180] }, { design: ds.clawd, start: ['floor', 22] }, { design: ds.duck, start: ['floor', 134] }] }],
    run: (g, w, others) => greatpaw.ultra(g, others.map(o => o.me), () => {}) },
  missedStrip(greatpaw, 'greatpaw', 'Paw of Bastet', 'bastet', 84, 240, 136,
    'The other god leaps away. Bastet bats at thin air, turns her paw over and looks at it.',
    [['zeus', 160, 'vs Zeus'], ['ares', 38, 'vs Ares']]),
  { ...DUEL, id: 'queenbloom', title: 'Queen of spring', S: 2, w: 240, h: 136, frames: 24, whole: true, start: ['floor', 76], cast: ['persephone', 'terminal', 'clawd', 'duck'],
    about: 'Persephone breathes winter over the ground and plants a single seed. Nothing. Then spring comes all at once. A flower lifts her opponent into the sun. Its petals fold up, chew twice and spit out the guest with a seed on its head. Now and then everyone gets a flower.',
    rows: ds => [{ design: ds.persephone, label: 'Persephone\nvs one', with: [{ design: ds.terminal, start: ['floor', 166] }] },
      { design: ds.persephone, label: 'Persephone\nvs everyone', with: [{ design: ds.terminal, start: ['floor', 166] }, { design: ds.clawd, start: ['floor', 26] }, { design: ds.duck, start: ['floor', 109] }] }],
    run: (g, w, others) => queenbloom.ultra(g, others.map(o => o.me), () => true) },
  missedStrip(queenbloom, 'queenbloom', 'Queen of spring', 'persephone', 76, 240, 136,
    'The other god leaps away just as the first bud breaks through the ground. The flower snaps shut on air and wilts.',
    [['ares', 160, 'vs Ares'], ['zeus', 223, 'vs Zeus,\nat the edge']]),
  ...[false, true].map(big => ({
    ...DUEL, id: big ? 'help-ares' : 'help-blow', title: big ? 'Ares fights back' : 'Ares fights back with a blow',
    S: 2, w: 168, h: 94, frames: big ? 30 : 24, whole: true, start: ['floor', 80], cast: ['ares', 'bit', 'byte'],
    about: big ? 'Byte comes to help Bit. Ares shakes it off and strikes both. Byte gets up first and lends Bit a hand.' :
      'Byte comes to help Bit and strikes Ares from behind. He shakes it off and ends it with a blow. Byte lends Bit a hand.',
    rows: ds => [{ design: ds.ares, label: 'Ares\nvs Bit', with: [{ design: ds.bit, start: ['floor', 132] }, { design: ds.byte, start: ['floor', 16] }] }],
    async run(g, w, [foe, friend]) {
      friend.me.idle = true;
      let helping;
      const fight = fights.duel(g, foe, { hits: [1, 1], area: pictureOf(w), ledges: () => [FLOOR], wins: 4, plan: { pair: null, help: true, big, together: false },
        runHelper(me, action) { helping = action(friend); } });
      const D = fights.duelOn();
      while (!D.over) {
        await tick(g);
        D.apart(clock.now());
        if (Number.isFinite(D.endAt)) D.endAt = clock.now();
      }
      await Promise.all([fight, helping]);
      if (!D.help?.lifted || D.result?.winner?.design.id !== 'ares' || !!D.ultra !== big) throw new Error('Missing rescue');
    },
  })),
  ...[false, true].map(wide => {
    const strip = togetherStrip({
      id: wide ? 'roselance-wide' : 'roselance', title: wide ? 'The winged spear against Zeus' : 'The winged spear',
      pair: ['aphrodite', 'ares'], foe: wide ? 'zeus' : 'bit', stand: 'across', frames: 28, wrap: 4,
      about: 'The opponent lunges at Aphrodite, but Ares leaps over it and takes the shot on his shield. She blows a kiss onto his spear, and when he throws it a pair of white wings opens out. The spear dives and flies back into his hand. The next kiss is for him.',
    });
    if (!wide) return strip;
    return { ...strip, S: 2, w: 240, h: 135, start: ['floor', 180],
      rows: ds => [{ design: ds.aphrodite, label: 'Aphrodite and Ares', with: [
        { design: ds.ares, start: ['floor', 16] }, { design: ds.zeus, start: ['floor', 60] },
      ] }] };
  }),
  togetherStrip({ id: 'overflow', title: 'One bit too many', pair: ['bit', 'byte'], foe: 'ares', S: 2, w: 190, h: 120, frames: 30,
    sky: '#FFFFFF',
    about: 'Byte lights all eight cells. Bit jumps in at 255. The counter rolls over to zero and takes Ares with it.' }),
  { ...togetherStrip({ id: 'overflow-close', title: 'One bit too many, up close', pair: ['byte', 'bit'], foe: 'ares',
    S: 3, w: 164, h: 94, frames: 30, start: ['floor', 88], sky: '#1E1F24',
    about: 'This time Byte wears the paint box and Bit comes to help. One last pixel jumps back to Bit.' }),
    rows: ds => [{ design: ds.byte, label: 'Byte and Bit', setup: me => { me.look = lookFor(ds.byte, 'paintbox'); },
      with: [{ design: ds.bit, start: ['floor', 132] }, { design: ds.ares, start: ['floor', 44] }] }] },
  togetherStrip({ id: 'duel-together', title: 'Two friends end a duel', pair: ['bit', 'byte'], foe: 'ares',
    about: 'Bit and Byte hop together and land a single blow. Ares is knocked out and the friends cheer.',
    // (An attack made for the tests, which has no file: it is registered before stripSheet brings the moves.)
    design: ds => { registerAbilities({ [hopWithFriendName]: hopWithFriend() }); return withAttack(ds.bit, 'byte'); } }),
  togetherStrip({ id: 'eclipse', title: 'Eclipse', pair: ['apollo', 'artemis'], stand: 'across', foe: 'terminal',
    S: 2, w: 208, h: 116, frames: 30,
    about: 'Apollo raises the sun and Artemis draws the moon across it. Their arrows meet inside the ring and bring it down. Their opponent turns a somersault. Apollo catches the moon and Artemis catches the sun.' }),
  togetherStrip({ id: 'eclipse-close', title: 'Eclipse up close', pair: ['artemis', 'apollo'], stand: 'across', foe: 'bit',
    S: 3, w: 208, h: 90, frames: 28, wrap: 4,
    about: 'Artemis and Apollo bring the eclipse down on Bit.' }),
  togetherStrip({ id: 'wholestorm', title: 'The whole storm', pair: ['frankenstein', 'zeus'], foe: 'ares', S: 2, w: 210, h: 130, frames: 30,
    about: 'Zeus calls a storm and three bolts go into the Monster\'s seams. With each of them he is bigger and wider awake. Then he takes the whole cloud in both hands and brings it down on Ares. He looks at his hands.' }),
  { ...togetherStrip({ id: 'wholestorm-close', title: 'The whole storm, up close', pair: ['frankenstein', 'zeus'], foe: 'cthulhu',
    S: 3, w: 152, h: 96, frames: 30, sky: '#1E1F24',
    about: 'The same with little room and a big opponent, from the other side.' }),
    rows: ds => [{ design: ds.frankenstein, label: 'The Monster\nand Zeus', start: ['floor', 88],
      with: [{ design: ds.zeus, start: ['floor', 130] }, { design: ds.cthulhu, start: ['floor', 34] }] }] },
  togetherStrip({ id: 'greatweb', title: 'The great web', pair: ['spider', 'anansi'], stand: 'across', foe: 'ares', S: 2, w: 260, h: 125, frames: 30, start: ['floor', 66],
    about: 'Anansi throws a golden thread over Ares and shoots his spokes down from it. Bobbin leaps to and fro under him, a strand of wool behind it, each time wider and higher. Then both pull, and all of it snaps shut on Ares. He comes down in a knitted jumper, a hat after him, and Bobbin winds its wool up again.' }),
  { ...togetherStrip({ id: 'greatweb-close', title: 'The great web, up close', pair: ['spider', 'anansi'], stand: 'across', foe: 'cthulhu',
    S: 3, w: 190, h: 96, frames: 30, start: ['floor', 155], sky: '#1E1F24',
    about: 'The same with little room and a big opponent, from the other side.' }),
    rows: ds => [{ design: ds.spider, label: 'Bobbin and\nAnansi',
      with: [{ design: ds.anansi, start: ['floor', 28] }, { design: ds.cthulhu, start: ['floor', 92] }] }] },
  // Athena and Ares, the old rivals (abilities/rivals.js): a bout with no winner, or only a glare.
  { ...DUEL, id: 'rivals', title: 'Athena and Ares', S: 2, w: 150, h: 60, start: ['floor', 40], cast: ['athena', 'ares'],
    about: 'When Athena finds Ares on screen she calls him out. Mostly they spar: a thrust each way, spear against shield, then both at once with a great clang that throws them apart. Neither wins: their spears cross in a grudging salute, and they turn their backs and walk off. Now and then they only glare at each other and turn their backs.',
    rows: ds => [{ design: ds.athena, label: 'Spar', with: [{ design: ds.ares, start: ['floor', 100] }] },
      { design: ds.ares, label: 'Glare', with: [{ design: ds.athena, start: ['floor', 100] }] }],
    run: (g, w, [other]) => (g.me.design.id === 'athena' ? spar(g, other) : glare(other, g)) },
  // Aphrodite and Ares, the lovers (abilities/sweethearts.js): she goes over to him, and he blushes.
  { ...DUEL, id: 'sweethearts', title: 'Aphrodite and Ares', S: 2, w: 150, h: 60, start: ['floor', 40], cast: ['aphrodite', 'ares'],
    about: 'When Aphrodite finds Ares on screen she goes over to him and holds out her rose, and the god of war blushes under his helmet: steam puffs from it, he looks away and back. She kisses his cheek, he jumps, and they stroll off together, hearts floating up. Now and then her son Eros shoots him with an arrow first.',
    rows: ds => [{ design: ds.aphrodite, label: 'Sweethearts', with: [{ design: ds.ares, start: ['floor', 100] }] },
      { design: ds.ares, label: 'With Eros', with: [{ design: ds.aphrodite, start: ['floor', 100] }] }],
    run: (g, w, [other]) => (g.me.design.id === 'aphrodite' ? sweethearts(g, other, { eros: false }) : sweethearts(other, g, { eros: true })) },
  // Persephone with Hades and Cerberus (abilities/gatherflowers.js, bellyrub.js).
  { ...DUEL, id: 'persephone-meets', title: 'Persephone with Hades and Cerberus', S: 2, w: 150, h: 60, start: ['floor', 40], cast: ['persephone', 'hades', 'cerberus'],
    about: 'When Persephone finds Hades on screen she goes over to him and holds out a pomegranate; he takes it, she raises her arms and flowers spring up all around him, and he looks about at them, contented. When she finds Cerberus she calls it, and it comes and rolls over onto its back for her to scratch its bellies.',
    rows: ds => [{ design: ds.persephone, label: 'Hades', with: [{ design: ds.hades, start: ['floor', 100] }] },
      { design: ds.persephone, label: 'Cerberus', with: [{ design: ds.cerberus, start: ['floor', 100] }] }],
    run: (g, w, [other]) => (other.me.design.id === 'hades' ? visit(g, other) : withCerberus(g, other)) },
  // Bastet's cat court (abilities/catcourt.js): she shakes her sistrum and the little animals gather round her.
  { ...DUEL, id: 'catcourt', title: 'Bastet\'s cat court', S: 2, w: 150, h: 60, start: ['floor', 70], cast: ['bastet', 'neko', 'kitsune', 'duck'],
    about: 'Now and then Bastet sits up like her statue and shakes her sistrum, and the little animals on screen (Neko first) come over and gather round her, the cat sitting down; hearts float up while she purrs. Then they go about their business again.',
    rows: ds => [{ design: ds.bastet, label: 'Cat court', with: [{ design: ds.neko, start: ['floor', 112] }, { design: ds.kitsune, start: ['floor', 138] }, { design: ds.duck, start: ['floor', 14] }] }],
    run: (g, w, others) => court([g, ...others]) },
  // Anubis weighing a friend's heart (abilities/weighheart.js), and keeping watch with Bastet (abilities/templeguard.js).
  { ...DUEL, id: 'anubis-friends', title: 'Anubis with friends', S: 2, w: 150, h: 60, start: ['floor', 40], cast: ['anubis', 'clawd', 'bastet'],
    about: 'Now and then Anubis weighs a friend\'s heart: a golden balance appears beside him, a little heart floats out of the friend\'s chest onto one pan and Ma\'at\'s feather drifts down onto the other; the beam swings and settles level, the heart floats home and the friend glows gold. With Bastet on screen, the two sacred animals keep watch together: she sits up like her statue, he lies on his shrine, and the sun disk rises between them.',
    rows: ds => [{ design: ds.anubis, label: 'Weighing\nthe heart', with: [{ design: ds.clawd, start: ['floor', 104] }] },
      { design: ds.anubis, label: 'With Bastet', with: [{ design: ds.bastet, start: ['floor', 110] }] }],
    run: (g, w, [other]) => (other.me.design.id === 'bastet' ? guardians(g, other) : weigh(g, other)) },
  // Mallow saying boo to a friend (abilities/spook.js).
  { ...DUEL, id: 'spook', title: 'Mallow says boo', S: 2, w: 150, h: 60, start: ['floor', 30], cast: ['ghost', 'clawd', 'duck'],
    about: 'Now and then Mallow picks a friend standing about close by, turns see-through and drifts up behind it while it looks the other way (it may glance round and see nothing), then pops up solid: "BOO!" The friend jumps out of its skin and trembles while Mallow giggles; then it laughs too, or just catches its breath, and Mallow floats back to where it was.',
    rows: ds => [{ design: ds.ghost, label: 'Boo!', with: [{ design: ds.clawd, start: ['floor', 100] }] },
      { design: ds.ghost, label: 'Boo!', with: [{ design: ds.duck, start: ['floor', 100] }] }],
    run: (g, w, [other]) => sneakUp(g, other) },
  // Duo giving a friend a quick lesson (abilities/greetings.js).
  { ...DUEL, id: 'duo-lesson', title: 'Duo gives a friend a lesson', S: 2, w: 150, h: 60, start: ['floor', 30], cast: ['duo', 'clawd', 'tux'],
    about: 'Now and then Duo walks over to a friend standing about and greets it in another language. The friend says it back, or looks puzzled ("?") and gets Duo\'s meaningful look and the word once more, slowly; when it gets it right, Duo cheers in a burst of confetti and they both hop for joy.',
    rows: ds => [{ design: ds.duo, label: 'Lesson', with: [{ design: ds.clawd, start: ['floor', 100] }] },
      { design: ds.duo, label: 'Lesson', with: [{ design: ds.tux, start: ['floor', 100] }] }],
    run: (g, w, [other]) => duoLesson(g, other) },
  // The hamster and the hedgehog sharing a snack (abilities/sharesnack.js).
  { ...DUEL, id: 'snack', title: 'Peanut and Pippin share a snack', S: 3, w: 100, h: 40, start: ['floor', 26], cast: ['hamster', 'hedgehog'],
    about: 'When Peanut the hamster and Pippin the hedgehog find each other on screen, one calls the other over and they sit nose to nose with an apple between them (the one Pippin carries on its spines, if it has one). They nibble it in turns from both sides, crumbs flying, down to the core and the last bite, then turn to you, full and happy.',
    rows: ds => [{ design: ds.hamster, label: 'Peanut\nstarts it', with: [{ design: ds.hedgehog, start: ['floor', 80] }] },
      { design: ds.hedgehog, label: 'Pippin, with\nan apple', setup: me => { me.pose.form = 'apple'; }, with: [{ design: ds.hamster, start: ['floor', 80] }] }],
    run: (g, w, [other]) => share(g, other) },
  // The capybara and the otter holding hands in the hot spring, or the otter napping on the
  // capybara (abilities/handhold.js), and friends sitting on the capybara (abilities/company.js).
  { ...DUEL, id: 'capybara-otter', title: 'Yuzu and Pebble', S: 3, w: 120, h: 40, start: ['floor', 72], cast: ['capybara', 'otter', 'clawd', 'duck'],
    about: 'When Pebble the otter finds Yuzu the capybara on screen it goes over. Mostly Yuzu makes its hot spring big enough for two and settles in, and Pebble hops in, floats over on its back and takes its paw; they doze off together holding hands. Now and then Yuzu lies down like a loaf and Pebble naps on its back. And now and then others come and sit on Yuzu, as everyone does on a capybara.',
    rows: ds => [{ design: ds.otter, label: 'Holding\nhands', with: [{ design: ds.capybara, start: ['floor', 16] }] },
      { design: ds.capybara, label: 'A nap on\nthe capybara', with: [{ design: ds.otter, start: ['floor', 20] }] },
      { design: ds.capybara, label: 'Friends', with: [{ design: ds.clawd, start: ['floor', 24] }, { design: ds.duck, start: ['floor', 108] }] }],
    run: (g, w, others) => (g.me.design.id === 'otter' ? hands(g, others[0]) : others[0].me.design.id === 'otter' ? nap(others[0], g) : company([g, ...others])) },
  // Beep giving Bit a ride (abilities/bitride.js), and Bit as Byte's ninth bit (abilities/ninthbit.js).
  { ...DUEL, id: 'bit-friends', title: 'Beep and Byte with Bit', S: 2, w: 160, h: 50, start: ['floor', 24], cast: ['robot', 'byte', 'bit'],
    about: 'With Bit on screen, Beep rolls over and beeps hello, Bit hops up onto its head, and off they roll together a little way, Beep\'s screen all hearts, until Bit hops down. And Byte calls Bit over: Bit hops onto its top as a ninth bit, Byte counts its cells up to all eight, and one more is too many: "Overflow!", and Bit is bumped off in a tumble. They both bounce, a heart between them.',
    rows: ds => [{ design: ds.robot, label: 'A ride\nfor Bit', with: [{ design: ds.bit, start: ['floor', 72] }] },
      { design: ds.byte, label: 'The ninth\nbit', with: [{ design: ds.bit, start: ['floor', 74] }] }],
    run: (g, w, [other]) => (g.me.design.id === 'robot' ? giveRide(g, other) : ninthBit(g, other)) },
  // Memo the sticky note with Clippy (abilities/clipnote.js) and on a friend's head
  // (abilities/reminder.js), and Giga the USB stick copying files into Foldi and to a friend
  // (abilities/filecopy.js).
  { ...DUEL, id: 'note-usb-friends', title: 'Memo and Giga with friends', S: 2, w: 150, h: 60, start: ['floor', 24], cast: ['sticky-note', 'usb', 'clippy', 'clawd', 'explorer'],
    about: 'Memo scribbles on itself and Clippy comes over: "It looks like you\'re writing a note!". "Yes!", and Clippy clips himself onto its top edge, and they bounce together. Memo sticks itself onto a friend\'s head a moment: "Don\'t forget!". Giga copies files into Foldi, who opens up and catches every one while its pill counts up to 100%, or to any friend, the files vanishing into it with a sparkle.',
    rows: ds => [{ design: ds['sticky-note'], label: 'Clippy', with: [{ design: ds.clippy, start: ['floor', 70] }] },
      { design: ds['sticky-note'], label: 'Don\'t\nforget!', with: [{ design: ds.clawd, start: ['floor', 60] }] },
      { design: ds.usb, label: 'Into Foldi', with: [{ design: ds.explorer, start: ['floor', 70] }] },
      { design: ds.usb, label: 'To a\nfriend', with: [{ design: ds.clawd, start: ['floor', 70] }] }],
    run: (g, w, [other]) => {
      if (g.me.design.id === 'usb') return copyTo(g, other);
      return other.me.design.id === 'clippy' ? clipped(g, other) : remind(g, other);
    } },
  // Qubit entangled with Bit (abilities/entangle.js) and in two places until a friend looks
  // (abilities/superposition.js); Packet taking Bit along (abilities/payload.js), carrying a message
  // (abilities/courier.js) and pinging a friend (abilities/pingpong.js).
  { ...DUEL, id: 'qubit-packet-friends', title: 'Qubit and Packet with friends', S: 2, w: 160, h: 60, start: ['floor', 24], cast: ['qubit', 'packet', 'bit', 'clawd', 'duck'],
    about: 'Qubit and Bit get entangled wherever they are: a thread of their colors joins them, and whenever one hops the other hops at the very same moment. Qubit is in two places at once until a friend turns and stares at one of them, and it snaps into one right there. Packet takes Bit along as its payload: Bit hops onto it and sinks in, Packet zips off and unpacks it over there, with a check (ACK). It carries a letter from one friend to another, and pings a friend: a pong comes back with how many milliseconds it took.',
    rows: ds => [{ design: ds.qubit, label: 'Entangled\nwith Bit', setup: me => { me.stripPlay = 'entangle'; }, with: [{ design: ds.bit, start: ['floor', 130] }] },
      { design: ds.qubit, label: 'Seen by\na friend', setup: me => { me.stripPlay = 'seen'; }, with: [{ design: ds.clawd, start: ['floor', 110] }] },
      { design: ds.packet, label: 'Bit as its\npayload', setup: me => { me.stripPlay = 'payload'; }, with: [{ design: ds.bit, start: ['floor', 60] }] },
      { design: ds.packet, label: 'A message', setup: me => { me.stripPlay = 'message'; }, with: [{ design: ds.clawd, start: ['floor', 74] }, { design: ds.duck, start: ['floor', 136] }] },
      { design: ds.packet, label: 'A ping', setup: me => { me.stripPlay = 'ping'; }, with: [{ design: ds.clawd, start: ['floor', 120] }] }],
    run: (g, w, others) => ({
      entangle: () => entangled(g, others[0]), seen: () => twoOfIt(g, others[0]), payload: () => payloadCarry(g, others[0]),
      message: () => deliver(g, ...others), ping: () => ability('pingpong').idle(g),
    })[g.me.stripPlay]() },
  // Packet lost on the way and sent again (abilities/nethops.js).
  { ...TRAVEL_UP, id: 'packet-loss', title: 'Packet gets lost and is sent again', S: 2, w: 170, h: 90, frames: 10, start: [0, 12], blocks: [[2, 24, 30], [142, 166, 24]], cast: ['packet'],
    about: 'Far off, Packet hops across like a packet crossing a network, node to node, a dotted route behind it. Now and then it gets lost: it flickers and fades out mid-hop where a red cross marks the spot, and a moment later it\'s sent again from where it started, all the way, and arrives with a check: ACK.',
    run: async (g, w) => {
      const me = g.me, from = me.anchor.ledge, spot = blockSpot(1, 154, w);
      Object.assign(me, { dest: spot, moving: true, anchor: null });   // (on its way, as travelTo has it)
      await hopAcross(spot, g, from, { lost: true });
      arrive(me, spot);
    } },
  // RGB's attack (abilities/mixbeam.js), each of its ways there, and one that got away. The pictures are close together
  // around the blow.
  { ...DUEL, id: 'rgb-lights', title: 'RGB: three lights', w: 104, h: 62, frames: 12, start: ['floor', 24], cast: ['rgb', 'clawd'],
    about: 'One light alone does nothing to anybody, so the three split up. One stays, one leaps past the other companion and one goes up over it, or they climb on each other, or each is light itself for a moment and goes right through it. Where two of their lights meet it\'s yellow, cyan or magenta. With the third it\'s white, and that is the blow: it opens up into all of them, and the other one\'s own colors come apart, too. Then they find back together. If the other one has got away they meet where it was, and go on past each other.',
    rows: ds => [['beam', 'From apart'], ['tower', 'As a tower'], ['flash', 'Right\nthrough'], ['beam', 'It got\naway', 'out']].map(([move, label, fate = 'hit']) => {
      let S = null;
      return { design: ds.rgb, label, with: [{ design: ds.clawd, start: ['floor', 70] }], setup: me => { me.stripMove = { move, fate, began: q => { S = q.S; } }; },
        moments: total => { const at = S.firstAt - START; return [-1500, -1050, -650, -380, -100, 16, 80, 170, 300, 450, 620].map(t => Math.max(0, at + t)).concat(total); } };
    }),
    run: (g, w, [foe]) => fights.attackOnce(g, foe, { ...g.me.stripMove, area: pictureOf(w), ledges: () => [FLOOR] }) },
  // RGB mixing up Bit's color (abilities/bitmix.js); Voxel swapping dimensions with Bit
  // (abilities/flatland.js) and stacking itself up on a friend (abilities/voxelstack.js); the two
  // in a duel, and Voxel evil.
  { ...DUEL, id: 'rgb-voxel-friends', title: 'RGB and Voxel with friends', S: 2, w: 130, h: 60, frames: 12, start: ['floor', 40], cast: ['rgb', 'voxel', 'bit', 'clawd'],
    about: 'RGB fill up like level meters to as much of their colors as Bit has, and huddle up into a second Bit, glowing in its colors, which hops when Bit hops and looks the other way when Bit looks one way. Voxel and Bit swap dimensions: Voxel folds flat, and Bit grows a top and a side and is a little cube for a while. Voxel hops up on top of a friend and balances there. And the two of them in a duel, and Voxel turned evil.',
    rows: ds => [{ design: ds.rgb, label: 'Mixing\nup Bit', with: [{ design: ds.bit, start: ['floor', 90] }] },
      { design: ds.voxel, label: 'Swapping\ndimensions', with: [{ design: ds.bit, start: ['floor', 90] }] },
      { design: ds.voxel, label: 'Stacked\non a friend', with: [{ design: ds.clawd, start: ['floor', 90] }] },
      { design: ds.rgb, label: 'A duel', setup: me => { me.stripPlay = 'duel'; }, with: [{ design: ds.voxel, start: ['floor', 100] }] },
      { design: ds.voxel, label: 'Evil', setup: me => { me.stripPlay = 'evil'; }, with: [{ design: ds.rgb, start: ['floor', 100] }] }],
    run: (g, w, [other]) => {
      if (g.me.stripPlay === 'duel') return duelIn(g, other, null, w);
      if (g.me.stripPlay === 'evil') return evilIn(g, other, w);
      if (g.me.design.id === 'rgb') return mixBit(g, other);
      return other.me.design.id === 'bit' ? swapDimensions(g, other) : voxelStack(g, other);
    } },
  // Glyph with Bit standing in for its dot (abilities/dotbit.js), Byte showing its code
  // (abilities/asciibyte.js), Cursor formatting it (abilities/formatted.js), and spelling a word with
  // friends (abilities/spellword.js).
  { ...DUEL, id: 'glyph-friends', title: 'Glyph with friends', S: 2, w: 150, h: 60, frames: 12, start: ['floor', 40], cast: ['glyph', 'bit', 'byte', 'cursor', 'clawd', 'duck'],
    about: 'Glyph\'s "!" loses its dot, and Bit stands in for it: Glyph hops onto Bit\'s head and stretches tall, one big "!". Byte shows Glyph\'s letters in binary, the number popping up over it (A is 65, ! is 33, ? is 63), until Glyph turns into a heart and every cell flashes. Cursor drags across Glyph as the I-beam, selecting it, and clicks B, I and U: Glyph goes bold, italic and underlined, admires itself and shakes it off. And friends line up beside Glyph, a letter over each one\'s head, and Glyph is the "!" at the end of the word.',
    rows: ds => [{ design: ds.glyph, label: 'Bit as\nits dot', setup: me => { me.stripPlay = 'dot'; }, with: [{ design: ds.bit, start: ['floor', 90] }] },
      { design: ds.glyph, label: 'Its code\nfor Byte', setup: me => { me.stripPlay = 'code'; }, with: [{ design: ds.byte, start: ['floor', 100] }] },
      { design: ds.glyph, label: 'Formatted\nby Cursor', setup: me => { me.stripPlay = 'format'; }, with: [{ design: ds.cursor, start: ['floor', 12] }] },
      { design: ds.glyph, label: 'A word with\nfriends', setup: me => { me.stripPlay = 'spell'; }, with: [{ design: ds.clawd, start: ['floor', 130] }, { design: ds.duck, start: ['floor', 100] }] }],
    run: (g, w, others) => ({
      dot: () => dotBit(g, others[0]), code: () => asciiByte(g, others[0]), format: () => formatted(g, others[0]), spell: () => spell([g, ...others]),
    })[g.me.stripPlay]() },
  // Santa's sleigh with its reindeer (abilities/sleigh.js), Santa handing a friend a present
  // (abilities/present.js), and his list finding someone evil (abilities/nicelist.js).
  { ...DUEL, id: 'santa-friends', title: 'Santa: his sleigh, a present and his list', S: 2, w: 200, h: 80, start: ['floor', 30], blocks: [[110, 196, 30]], cast: ['santa', 'clawd', 'duck'],
    about: 'Two reindeer pull Santa\'s sleigh: he raises a hand, it comes gliding down out of the sky with its bells jingling, he climbs aboard and off they fly; he hops down, and it flies off again and is gone in a twinkle. Santa hands a friend a present, which it opens: a toy pops out. And his list finds anyone evil on screen: "Naughty!", and a lump of coal for it.',
    rows: ds => [{ design: ds.santa, label: 'The sleigh' },
      { design: ds.santa, label: 'A present', with: [{ design: ds.clawd, start: ['floor', 80] }] },
      { design: ds.santa, label: 'His list', with: [{ design: ds.duck, start: ['floor', 90] }] }],
    run: (g, w, [other]) => {
      if (!other) return travelTo(blockSpot(0, 138, w), g, 'sleigh');
      if (other.me.design.id === 'clawd') return givePresent(g, other);
      other.me.evil = { until: Infinity, chased: new Set() };   // (evil, for the list to find)
      return nicelist.idle(g);
    } },
  // The Easter Bunny's egg hunt (abilities/egghunt.js): it hides eggs, and the others find them.
  { ...DUEL, id: 'egghunt', title: 'The Easter Bunny\'s egg hunt', S: 2, w: 150, h: 60, start: ['floor', 46], cast: ['easter-bunny', 'clawd', 'hamster'],
    about: 'Now and then the Easter Bunny takes out its basket of painted eggs and hides them around the screen, each in a tuft of grass with a pat and a sneaky look round. When others are about and free, the hunt is on: each goes to the egg nearest to it and finds it, holds it up over its head with hearts (a golden one in a shower of gold) and puts it away, while the bunny hops with a heart for every egg found, and does a binky at the end.',
    rows: ds => [{ design: ds['easter-bunny'], label: 'Egg hunt', with: [{ design: ds.clawd, start: ['floor', 112] }, { design: ds.hamster, start: ['floor', 136] }] }],
    run: (g, w, others) => eggHunt([g, ...others]) },
  // The Snowman's snowball fight with a friend (abilities/snowballfight.js).
  { ...DUEL, id: 'snowballs', title: 'The Snowman\'s snowball fight', S: 2, w: 120, h: 50, start: ['floor', 26], cast: ['snowman', 'clawd'],
    about: 'Now and then the Snowman picks a friend standing about nearby, scoops up a snowball, pats it round and lets fly. Splat! The friend hops in surprise and shakes it off, then throws one back that lands right on his hat. He shakes it off too, gets the friend once more, and they both have a good laugh.',
    rows: ds => [{ design: ds.snowman, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 92] }] }],
    run: (g, w, [other]) => snowballFight(g, other) },
  // The Jack-o'-lantern's spook-off with Mallow (abilities/spookoff.js).
  { ...DUEL, id: 'spookoff', title: 'The Jack-o\'-lantern\'s spook-off with Mallow', S: 2, w: 120, h: 50, start: ['floor', 26], cast: ['jack-o-lantern', 'ghost'],
    about: 'When the Jack-o\'-lantern finds Mallow on screen, it hops over and pulls its spookiest face, its candle flaring: "BOO!" Mallow, being a ghost, only giggles. Then Mallow says BOO, and the pumpkin jumps so hard its candle blows out, a puff of smoke in the dark. A spark, the candle catches again, and they both have a good laugh.',
    rows: ds => [{ design: ds['jack-o-lantern'], label: 'With Mallow', with: [{ design: ds.ghost, start: ['floor', 90] }] }],
    run: (g, w, [other]) => spookOff(g, other) },
  // The elf bringing Santa presents (abilities/helpsanta.js), and its nap in a stocking hung on an
  // edge (abilities/stockingnap.js; on the floor it naps in a gift box).
  { ...DUEL, id: 'elf-santa', title: 'The elf with Santa', S: 2, w: 200, h: 70, start: ['floor', 24], blocks: [[150, 196, 34]], cast: ['elf', 'santa'],
    about: 'With Santa on screen the elf brings him presents for his sack: it trots over with two in its arms, Santa holds his sack open (or turns his back to it), it tosses them in one by one, and Santa laughs "Ho ho ho!" while the elf cheers. Up on an edge, it naps in a stocking hung there.',
    rows: ds => [{ design: ds.elf, label: 'Presents\nfor Santa', with: [{ design: ds.santa, start: ['floor', 100] }] },
      { design: ds.elf, label: 'A nap in\na stocking' }],
    run: (g, w, [other]) => {
      if (other) return fillSack(g, other);
      arrive(g.me, blockSpot(0, 172, w));
      return acts.sleep(g, () => true, { minMs: 3000 });
    } },
  // Krampus going round with Santa, and coming for the evil one Santa's list finds (abilities/rounds.js).
  { ...DUEL, id: 'krampus-santa', title: 'Krampus and Santa', S: 2, w: 200, h: 70, start: ['floor', 30], cast: ['krampus', 'santa', 'duck'],
    about: 'With Santa on screen Krampus now and then walks his rounds behind him, as he does with St. Nikolaus in the Alps: halfway Santa looks back and wags a finger, and Krampus hides his switches behind his back and looks at the sky, whistling. At the end Santa laughs "Ho ho ho!" and Krampus rattles his chains. When Santa\'s list finds someone evil, Krampus comes for it: he grabs it, flings it into his basket (its red eyes glare out), stomps off a little way and tips it out, dizzy and good again.',
    rows: ds => [{ design: ds.krampus, label: 'Rounds', with: [{ design: ds.santa, start: ['floor', 70] }] },
      { design: ds.krampus, label: 'Naughty!', with: [{ design: ds.santa, start: ['floor', 64] }, { design: ds.duck, start: ['floor', 150] }] }],
    run: (g, w, [santa, other]) => {
      if (!other) return rounds(g, santa);
      other.me.evil = { until: Infinity, chased: new Set() };   // (evil, for the list to find)
      return answerList(g, santa, other);
    } },
  // The leprechaun hiding his gold from a friend who comes nosing about (abilities/countgold.js).
  { ...DUEL, id: 'leprechaun-gold', title: 'The leprechaun hides his gold', S: 2, w: 150, h: 50, start: ['floor', 30], cast: ['leprechaun', 'clawd'],
    about: 'Now and then the leprechaun counts his gold: coins hop out of his pot onto a little stack, a number for each. When a friend standing about wanders over to see, he slams the lid on, hops up and sits on the pot, whistling innocently and peeking at it out of the corner of his eye. The friend has a look about and wanders back; then he hops down, lifts the lid a crack to make sure it\'s all still there, and grins.',
    rows: ds => [{ design: ds.leprechaun, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 120] }] }],
    run: (g, w, others) => countGold([g, ...others]) },
  // King Midas turning a friend gold (abilities/midastouch.js), and coming to see the leprechaun's
  // gold (abilities/goldvisit.js).
  { ...DUEL, id: 'midas-friends', title: 'King Midas with friends', S: 3, w: 120, h: 50, start: ['floor', 22], cast: ['midas', 'clawd', 'leprechaun'],
    about: 'Now and then King Midas walks over to a friend standing about, holds out a finger, its tip twinkling, and taps it: ting! Gold runs down over it from the top, and the friend looks itself over and hops for joy while he laughs "Golden!"; it stays gold a while. When the leprechaun counts his gold, Midas comes to see, eyes shining ("Gold?"), and rubs his hands; the leprechaun slams the lid on and sits on the pot whistling, and Midas reaches out a finger toward it, thinks better of it and strolls back.',
    rows: ds => [{ design: ds.midas, label: 'Golden\ntouch', with: [{ design: ds.clawd, start: ['floor', 76] }] },
      { design: ds.midas, label: 'The leprechaun\'s\ngold', with: [{ design: ds.leprechaun, start: ['floor', 88] }] }],
    run: (g, w, [other]) => (other.me.design.id === 'clawd' ? goldenTouch(g, other) : meetLeprechaun(g, other)) },
  // The phoenix's tears healing a friend (abilities/phoenixtears.js), and how it goes down beaten
  // in a duel (abilities/rebirth.js).
  { ...DUEL, id: 'phoenix-tears', title: 'The phoenix\'s tears, and its fall', S: 2, w: 120, h: 60, start: ['floor', 24], cast: ['phoenix', 'clawd'],
    about: 'Now and then the phoenix flies over to a friend on screen and hovers over it, looking down fondly; a tear of light rolls from its eye and falls on the friend, a sparkle of healing rises round it and it shuts its eyes happily and hops, and the phoenix flies back to where it was. Beaten in a duel, it bursts into flame and burns down to ashes, which blow away.',
    rows: ds => [{ design: ds.phoenix, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 92] }] },
      { design: ds.phoenix, label: 'Beaten in\na duel', setup: me => { me.stripFall = true; }, with: [{ design: ds.clawd, start: ['floor', 92] }] }],
    run: (g, w, [other]) => (g.me.stripFall ? ability('rebirth').fall(g, other.me) : weepOver(g, other)) },
  // The Gingerbread Man's chase that nobody wins (abilities/catchme.js), and the Kitsune's ride across
  // the river (abilities/foxride.js).
  { ...DUEL, id: 'gingerbread-chase', title: 'The Gingerbread Man: you can\'t catch me', S: 2, w: 200, h: 72, frames: 24, wrap: 8, start: ['floor', 40], cast: ['gingerbread', 'clawd', 'kitsune'],
    about: 'Now and then the Gingerbread Man teases a friend standing about into a chase: tongue out, he calls "Run, run, as fast as you can! You can\'t catch me, I\'m the Gingerbread Man!", and off he runs, far faster. He waits at the far end wiggling, and as the friend lunges he leaps right over its head with a somersault; the friend grabs thin air, turns, and runs out of puff. With the Kitsune on screen it\'s the old tale of the fox: a river wells up in his way, the Kitsune offers him a ride ("Hop on!"), he climbs from its back onto its head as it wades across, and at the far side he\'s off its nose with a somersault just before its "Snap!"; the Kitsune splashes back, wades out and shakes itself dry, puzzled.',
    rows: ds => [{ design: ds.gingerbread, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 18] }] },
      { design: ds.gingerbread, label: 'The Kitsune', with: [{ design: ds.kitsune, start: ['floor', 12] }] }],
    run: (g, w, [other]) => (other.me.design.id === 'kitsune' ? foxRide(g, other) : catchMe(g, other)) },
  // Medusa and Athena (abilities/reflection.js): the polished shield, or only a glare.
  { ...DUEL, id: 'medusa-athena', title: 'Medusa and Athena', S: 2, w: 150, h: 60, start: ['floor', 40], cast: ['medusa', 'athena'],
    about: 'Medusa avoids mirrors. When she finds Athena on screen, Athena comes over and, most often, holds up her polished shield: a glint runs across it and Medusa catches sight of herself. Her snakes rear up, "Eek!", and she hides her eyes and trembles until Athena lowers it and walks off with a toss of the head; then Medusa peeks out from behind one hand and slithers away. Now and then they only glare at each other and turn their backs, Medusa with a look back.',
    rows: ds => [{ design: ds.medusa, label: 'The shield', with: [{ design: ds.athena, start: ['floor', 100] }] },
      { design: ds.medusa, label: 'Glare', setup: me => { me.stripGlare = true; }, with: [{ design: ds.athena, start: ['floor', 100] }] }],
    run: (g, w, [other]) => (g.me.stripGlare ? glare(g, other) : shieldUp(g, other)) },
  // The snail's ride on a friend's head (abilities/hitchhike.js), its rainy day with the baby dragon
  // (abilities/rainshower.js) and its way down a thread (abilities/wallclimb.js).
  { ...DUEL, id: 'dragon-snail', title: 'Dewdrop and Nugget', S: 3, w: 150, h: 56, start: ['floor', 40], blocks: [[98, 146, 12], [4, 24, 30]],
    cast: ['snail', 'baby-dragon', 'clawd'],
    about: 'Dewdrop the snail is slow, so now and then it gets a lift: a friend comes over, it hops up onto the friend\'s head in its shell and rides along on top, walking and hopping, all the way there. When it rains on Dewdrop and Nugget the baby dragon is about, Nugget comes through the rain and lights a tiny campfire with its breath, and they sit by it, steaming, until the cloud is gone. And down from high up, Dewdrop lets itself down on a silvery thread.',
    rows: ds => [{ design: ds.snail, label: 'A ride on\nClawd', with: [{ design: ds.clawd, start: ['floor', 74] }] },
      { design: ds.snail, label: 'A rainy day', with: [{ design: ds['baby-dragon'], start: ['floor', 84] }] },
      { design: ds.snail, label: 'Down a silvery\nthread' }],
    run: (g, w, [other]) => {
      const id = other?.me.design.id;
      if (id === 'clawd') return snailRide(g, other, blockSpot(0, 132, w));
      if (id === 'baby-dragon') return rainyDay(g, other);
      arrive(g.me, blockSpot(1, 13, w));
      return travelTo(floorSpot(50, w), g, 'wallclimb');
    } },
  // Its race against nobody (abilities/snailrace.js).
  { ...ACT, id: 'snail-race', title: 'Dewdrop runs a race', S: 3, w: 56, h: 30, frames: 50, wrap: 10, start: ['floor', 25], longest: 30000, cast: ['snail'],
    about: 'A number, a line, a flag. It gives everything, and a snail\'s length later it has won.',
    rows: ds => [{ design: ds.snail, label: '' }, { design: ds.snail, label: 'The other way\nround', scene: { blocks: [[0, 55, 4]], start: [0, 30] } }], run: g => ability('snailrace').idle(g) },
  // The sloth's ride on a friend's head (abilities/piggyback.js, the ride in hitchhike.js).
  { ...DUEL, id: 'sloth-ride', title: 'Poco hitches a ride', S: 3, w: 150, h: 56, frames: 12, wrap: 6, start: ['floor', 24], cast: ['sloth', 'capybara'],
    about: 'Poco the sloth is slow, so now and then, to get somewhere a long way off, it holds up its arms to a friend like a little one asking to be carried ("Up?"). The friend comes over and crouches, Poco floats up onto its head in its slow-motion hop, sits there with its legs dangling and dozes off all the way, and floats down beside its friend at the other end.',
    rows: ds => [{ design: ds.sloth, label: 'A ride on Yuzu', with: [{ design: ds.capybara, start: ['floor', 70] }] }],
    run: (g, w, [other]) => snailRide(g, other, floorSpot(116, w), null, slothRide) },
  // Cursor clicking on a friend, and picking up a small one and setting it back (abilities/clickfriend.js).
  { ...DUEL, id: 'cursor-friends', title: 'Cursor and its friends', frames: 6, w: 80, h: 40, start: ['floor', 20], cast: ['cursor', 'bit'],
    about: 'Cursor glides over beside a friend, turns into the pointing hand, a sight closes in, and click: the friend hops with hearts. A small friend it may pick up by the head instead, carry a little way and back, and set gently down.',
    rows: ds => [{ design: ds.cursor, label: 'Clicks on\na friend', with: [{ design: ds.bit, start: ['floor', 52] }] },
      { design: ds.cursor, label: 'Picks up\na small one', setup: me => { me.stripLift = true; }, with: [{ design: ds.bit, start: ['floor', 52] }] }],
    run: (g, w, [other]) => clickOn(g, other, g.me.stripLift ? 'lift' : 'click') },
  // Dino's game (abilities/dinogame.js): with a friend pressing space or cheering, on its own in the
  // skins that bring a prize into it, and going down the same way in a duel (abilities/gameover.js).
  { ...DUEL, id: 'dino-game', title: 'Dino\'s game', S: 2, w: 160, h: 60, start: ['floor', 50], cast: ['dino', 'bit', 'clawd'],
    about: 'Now and then Dino plays its game where it stands: the ground rolls by, cacti pop up and it jumps them, it ducks under a pterodactyl, and sometimes it\'s GAME OVER. A friend may join in: it says "No internet" and presses space for every jump (and again after a GAME OVER, to start over), or watches and cheers each one. A skin can bring a prize along, and Dino runs right into it: a cake, a big bone, a watering can. Beaten in a duel, it goes down the same way: GAME OVER, and it\'s gone until it\'s back.',
    rows: ds => [
      { design: ds.dino, label: 'Bit\npresses space', setup: me => { me.stripPlay = { mode: 'press', crash: true }; }, with: [{ design: ds.bit, start: ['floor', 12] }] },
      { design: ds.dino, label: 'Clawd\ncheers', setup: me => { me.stripPlay = { mode: 'cheer', crash: false }; }, with: [{ design: ds.clawd, start: ['floor', 12] }] },
      ...['birthday', 'fossil', 'cactus'].map(key => ({ design: ds.dino, label: ds.dino.skins[key].label, setup: me => { me.look = lookFor(me.design, key); me.stripPlay = { crash: false }; } })),
      { design: ds.dino, label: 'Beaten in\na duel', setup: me => { me.stripPlay = { beaten: true }; } }],
    run: (g, w, [other]) => (other ? dinoTogether(g, other, g.me.stripPlay) : g.me.stripPlay.beaten ? dinoGameOver(g) : dinoGame(g, g.me.stripPlay)) },
  // Its falling stars (abilities/littlemeteor.js).
  { ...ACT, id: 'dino-meteor', title: 'Dino and the little meteor', S: 3, w: 46, h: 54, frames: 60, wrap: 12, start: ['floor', 15], longest: 30000, cast: ['dino'],
    about: 'A falling star, how lovely. Then it remembers.',
    rows: ds => [{ design: ds.dino, label: '' }, { design: ds.dino, label: 'At the end of\na window', scene: { blocks: [[0, 42, 4]], start: [0, 28] } }], run: g => ability('littlemeteor').idle(g) },
  // The Android robot and Tux, old friends (abilities/highfive.js).
  { ...DUEL, id: 'android-tux', title: 'The Android robot and Tux', S: 3, w: 100, h: 40, start: ['floor', 26], cast: ['android', 'tux'],
    about: 'Android runs on Linux, so the Android robot and Tux are old friends. When it finds Tux on screen, it calls him over: Tux comes up beside it, they face each other and jump for a high five, stars bursting between their hands, then both turn to you with a hand up. Now and then they just wave to each other from where they are, and a heart floats up between them.',
    rows: ds => [{ design: ds.android, label: 'High five', with: [{ design: ds.tux, start: ['floor', 70] }] },
      { design: ds.android, label: 'A wave', setup: me => { me.stripWave = true; }, with: [{ design: ds.tux, start: ['floor', 70] }] }],
    run: (g, w, [other]) => (g.me.stripWave ? androidWave(g, other) : androidHighFive(g, other)) },
  // The octopus's big hug, and its way across: swinging on its tentacles (abilities/bighug.js, tentacleswing.js).
  { ...DUEL, id: 'octopus-hug', title: 'Noodle gives a friend a big hug', S: 3, w: 90, h: 36, start: ['floor', 24], cast: ['octopus', 'clawd'],
    about: 'Now and then Noodle the octopus goes over to a friend standing about, right up close, and wraps tentacle after tentacle round them. Two squeezes, hearts, eyes shut, and it lets go and they both hop for joy.',
    rows: ds => [{ design: ds.octopus, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 64] }] }],
    run: (g, w, [other]) => octoHug(g, other) },
  { ...TRAVEL_UP, id: 'octopus-swing', title: 'Noodle swings across', S: 2, w: 170, h: 70, frames: 10, start: [0, 12], blocks: [[2, 24, 30], [142, 166, 24]], cast: ['octopus'],
    about: 'Far off, the octopus swings on its tentacles, never flying: each one shoots out to an edge ahead (a window\'s top or bottom) or, with nothing there, sticks to the glass of the screen, leaving a sucker print; it swings across, and at the top of the swing the next one grabs on. At the end it lets go and drops onto the spot.',
    run: (g, w) => travelTo(blockSpot(1, 154, w), g, 'tentacleswing') },
  // Cupid's love arrows for two friends and for an evil one (abilities/lovematch.js), his hug with
  // Aphrodite (abilities/hugmother.js), and his love arrow making peace in a duel (fights.js).
  { ...DUEL, id: 'cupid-love', title: 'Cupid', S: 2, w: 170, h: 70, start: ['floor', 84], cast: ['cupid', 'clawd', 'duck', 'aphrodite', 'terminal', 'ares'],
    about: 'Now and then Cupid flutters up over two friends standing about and shoots each with a love arrow: a heart beats over each, they come together and hop for joy, in turns and together, while he cheers in the air. With his mother Aphrodite on screen he flies into a hug at her cheek, turns a happy loop and shoots an arrow up that bursts into her rose petals. Someone evil he flies over and shoots, and it is itself again. In a duel his love arrow ends the fight at once if it lands: nobody is beaten, hearts float between them and they hop for joy, Ares too, and an evil one that went after him is evil no more.',
    rows: ds => [{ design: ds.cupid, label: 'Love arrows', with: [{ design: ds.clawd, start: ['floor', 36] }, { design: ds.duck, start: ['floor', 130] }] },
      { design: ds.cupid, label: 'A hug for\nAphrodite', with: [{ design: ds.aphrodite, start: ['floor', 130] }] },
      { design: ds.cupid, label: 'Curing an\nevil one', with: [{ design: ds.terminal, start: ['floor', 136] }] },
      { design: onlyArrows(ds.cupid), label: 'A duel\nwith Ares', with: [{ design: ds.ares, start: ['floor', 136] }] },
      { design: ds.terminal, label: 'Evil Termi\ngoes after\nCupid', with: [{ design: onlyArrows(ds.cupid), start: ['floor', 136] }] }],
    run: (g, w, [a, b]) => {
      if (g.me.design.id === 'terminal') return evilIn(g, a, w);
      if (b) return match(g, a, b);
      const id = a.me.design.id;
      if (id === 'aphrodite') return cupidHug(g, a);
      if (id === 'ares') return fights.duel(g, a, { hits: [5, 3], area: pictureOf(w), ledges: () => [FLOOR] });
      a.me.evil = { until: Infinity, chased: new Set(), calmDown: fights.calmDown };   // (evil, for him to cure)
      return cure(g, a);
    } },
  // The Unicorn's horn magic on a friend (abilities/hornmagic.js).
  { ...DUEL, id: 'unicorn-magic', title: 'The Unicorn\'s horn magic', S: 3, w: 100, h: 40, frames: 12, start: ['floor', 24], cast: ['unicorn', 'clawd', 'bit'],
    about: 'Now and then the Unicorn trots over to a friend standing about, lowers its head and touches the friend with the tip of its golden horn: a twinkle, and sparkle spreads over the friend from the top down. The friend hops for joy with hearts and sparkles for a while (its own skin is untouched).',
    rows: ds => [{ design: ds.unicorn, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 74] }] },
      { design: ds.unicorn, label: 'With Bit', with: [{ design: ds.bit, start: ['floor', 74] }] }],
    run: (g, w, [other]) => hornTouch(g, other) },
  // The Kitsune's leaf trick on a friend (abilities/leaftrick.js).
  { ...DUEL, id: 'kitsune-leaf-trick', title: 'The Kitsune\'s leaf trick', S: 3, w: 100, h: 40, frames: 12, start: ['floor', 24], cast: ['kitsune', 'clawd', 'unicorn'],
    about: 'Now and then the Kitsune trots over to a friend with a sly look, a leaf flutters down onto its head, and in a puff of smoke there are two of the friend. The friend looks at its double, and back, and again; the double grins, but the kitsune\'s tails stick out behind it and swish, and give it away. Pop: it\'s itself again, the leaf flutters off and it giggles.',
    rows: ds => [{ design: ds.kitsune, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 74] }] },
      { design: ds.kitsune, label: 'With the\nUnicorn', with: [{ design: ds.unicorn, start: ['floor', 74] }] }],
    run: (g, w, [other]) => leafTrick(g, other) },
  // Ringo the raccoon raiding Binny (abilities/binraid.js), "borrowing" from a friend
  // (abilities/pickpocket.js) and sneaking off with the bee's honey (abilities/honeyheist.js).
  { ...DUEL, id: 'raccoon-friends', title: 'Ringo with Binny, a friend and the bee', S: 2, w: 150, h: 60, frames: 12, start: ['floor', 24], cast: ['raccoon', 'recycle-bin', 'clawd', 'bee'],
    about: 'Ringo the raccoon tiptoes over to Binny, hops onto his rim and dives in; Binny rocks while crumpled paper, an apple core and a fish bone fly out, and up pops Ringo with a banana peel on its head. It sneaks up beside a friend looking the other way and "borrows" its hat or something shiny, hides it behind its back, and hands it back when it\'s caught. And it tiptoes off with the bee\'s honey jar while the bee hums with her eyes shut; she finds it gone, spots Ringo, and comes over to share it.',
    rows: ds => [{ design: ds.raccoon, label: 'Raiding\nBinny', with: [{ design: ds['recycle-bin'], start: ['floor', 80] }] },
      { design: ds.raccoon, label: 'Borrowing', with: [{ design: ds.clawd, start: ['floor', 80] }] },
      { design: ds.raccoon, label: 'The bee\'s\nhoney', with: [{ design: ds.bee, start: ['floor', 90] }] }],
    run: (g, w, [other]) => {
      const id = other.me.design.id;
      return id === 'recycle-bin' ? raid(g, other) : id === 'bee' ? heist(g, other) : borrow(g, other);
    } },
  // Camelia: her beam (abilities/rainbowbeam.js), her wing colors (abilities/colorcycle.js) and a ride on a friend's
  // head (abilities/hitchhike.js). Bloop: its flash of light (abilities/dazzle.js), a hug (abilities/bighug.js) and
  // the rain (abilities/rainshower.js).
  { ...DUEL, id: 'camelia-moves', title: 'Camelia', w: 116, h: 48, frames: 12, wrap: 6, cast: ['camelia', 'clawd'],
    about: 'A beam in the colors of her wings turns a bug into a butterfly that flutters away. She tries on one color of wings after another, then all of them at once. A friend comes over, she settles on its head and rides along.',
    rows: ds => [{ design: ds.camelia, label: 'A bug becomes\na butterfly' },
      { design: ds.camelia, label: 'Trying on\ncolors', setup: me => { me.stripIdle = 'colorcycle'; } },
      { design: ds.camelia, label: 'A ride on\nClawd', with: [{ design: ds.clawd, start: ['floor', 60] }] }],
    run: (g, w, [other]) => (other ? snailRide(g, other, floorSpot(84, w))
      : g.me.stripIdle ? ability(g.me.stripIdle).idle(g) : acts.pestFight(g, g.me.anchor, 'bug')) },
  { ...DUEL, id: 'bloop-moves', title: 'Bloop', w: 90, h: 44, frames: 12, wrap: 6, cast: ['jellyfish', 'clawd'],
    about: 'A flash of its light dazzles a bug. It drifts over to a friend and hugs them with all its tentacles. It beams in the rain.',
    rows: ds => [{ design: ds.jellyfish, label: 'Dazzling\na bug' },
      { design: ds.jellyfish, label: 'A hug for\nClawd', with: [{ design: ds.clawd, start: ['floor', 64] }] },
      { design: ds.jellyfish, label: 'In the rain', setup: me => { me.stripIdle = 'rainshower'; } }],
    run: (g, w, [other]) => (other ? octoHug(g, other)
      : g.me.stripIdle ? ability(g.me.stripIdle).idle(g) : acts.pestFight(g, g.me.anchor, 'bug')) },
  // Koro and the hut on chicken legs: what they do with a friend, and the hut's legs from a window down.
  { ...ACT, id: 'koro-berry', title: 'Koro: a friend stops the berry', S: 4, w: 100, h: 40, frames: 12, wrap: 4,
    start: ['floor', 22], cast: ['koro', 'clawd'],
    about: 'The berry rolls away as Koro bites, but a friend stands in its way. The friend nudges it back, and for once Koro gets it. They share a heart over it.',
    rows: ds => [{ design: ds.koro, label: 'With\nClawd', with: [{ design: ds.clawd, start: ['floor', 82] }] }],
    run: (g, w, [friend]) => berryStopped([g, friend]) },
  { ...ACT, id: 'hut-asked-nicely', title: 'Izbushka: asked nicely', S: 4, w: 100, h: 58, frames: 12, wrap: 4,
    start: ['floor', 32], cast: ['chicken-hut', 'clawd'],
    about: 'The hut turns its back and huffs. A friend comes over and says the words from the tale, and round it turns, its window blazing.',
    rows: ds => [{ design: ds['chicken-hut'], label: 'With\nClawd', with: [{ design: ds.clawd, start: ['floor', 86] }] }],
    run: (g, w, [friend]) => askedNicely([g, friend]) },
  // Anansi telling both his tales to friends (abilities/storybox.js).
  { ...DUEL, id: 'anansi-story', title: 'Anansi tells a story', S: 3, w: 110, h: 46, frames: 12, start: ['floor', 34], cast: ['anansi', 'clawd', 'bit'],
    about: 'Anansi puts his golden box down and opens it, friends come over, and a tale rises out of its light, one little picture at a time: how he won the stories from the Sky God (the python, the hornets, the leopard), and the pot of all the wisdom there is, which he drops, so that everybody has a little.',
    rows: ds => ['How he won\nthe stories', 'The pot of\nwisdom'].map((label, i) => ({ design: ds.anansi, label, setup: me => { me.tale = i; },
      with: [{ design: ds.clawd, start: ['floor', 98] }, { design: ds.bit, start: ['floor', 11] }] })),
    run: (g, w, friends) => story([g, ...friends], TALES[g.me.tale], { side: 1, x: 54 * w.S, ledge: FLOOR, dx: 54 * w.S - FLOOR.geom().x1 }) },
  // Corner drifting about like the screen saver it is (abilities/cornerdrift.js). It starts where its
  // own way leads into the corner, or just past it.
  { ...DUEL, id: 'corner-drift', title: 'Corner drifts, and hits the corner', S: 3, w: 110, h: 64, whole: true, frames: 12, cast: ['corner', 'clawd', 'bit'],
    about: 'Corner drifts off in straight diagonals and takes on a new color at every edge it touches. Friends stop to watch. When its own corner meets the corner of the screen exactly, there\'s confetti, that corner of it turns gold and everyone cheers. Two pixels off is only "So close."',
    rows: ds => [{ design: ds.corner, label: 'An exact\nhit', start: 14 }, { design: ds.corner, label: 'A near\nmiss', start: 16 }].map(row => ({ ...row,
      setup: me => { me.driftFrom = row.start; }, with: [{ design: ds.clawd, start: ['floor', 46] }, { design: ds.bit, start: ['floor', 66] }] })),
    run: async (g, w, friends) => {
      const me = g.me, at = { ledge: FLOOR, dx: me.driftFrom * w.S, rest: 'stand' };
      arrive(me, at);
      const area = { l: 0, r: w.w, t: 0, b: floorY() }, to = { x: -1, y: -1 };
      await driftWatched([g, ...friends], { to, ms: 9000, area });
    } },
  // The Wolpertinger and Mocha.
  { ...ACT, id: 'camera-shy', title: 'The Wolpertinger: camera shy', S: 5, w: 74, h: 42, frames: 18, wrap: 6, start: ['floor', 40], cast: ['wolpertinger'],
    about: 'A camera finds it and it freezes; at the click it\'s in the bush. The picture develops: a brown blur. Two antlers come up like twigs, it peeks over the leaves and hops back out, pleased.',
    rows: ds => [{ design: ds.wolpertinger, label: '' }], run: g => ability('camerashy').idle(g) },
  { ...ACT, id: 'camera-shy-ledge', title: 'The Wolpertinger: camera shy, with no room for a bush', S: 5, w: 44, h: 48, frames: 9, start: [0, 22], blocks: [[10, 34, 12]], cast: ['wolpertinger'],
    about: 'On a narrow edge it\'s simply gone at the click, and after a while it\'s back.',
    rows: ds => [{ design: ds.wolpertinger, label: '' }], run: g => ability('camerashy').idle(g) },
  { ...ACT, id: 'mocha-aroma', title: 'Mocha: the smell of coffee', S: 4, w: 100, h: 46, frames: 12, wrap: 6, start: ['floor', 22], cast: ['coffee', 'clawd', 'wolpertinger'],
    about: 'The scent twines across to a sleeper and in under its nose: awake, with a heart. A friend who\'s up follows it over for a sniff and hops for joy.',
    rows: ds => [{ design: ds.coffee, label: 'Wakes\na sleeper', setup: me => { me.wakesOne = true; }, with: [{ design: ds.clawd, start: ['floor', 78] }] },
      { design: ds.coffee, label: 'Draws\na friend', with: [{ design: ds.wolpertinger, start: ['floor', 78] }] }],
    run: async (g, w, [other]) => {
      if (!g.me.wakesOne) return mochaSniffed(g, other);
      const o = other.me, nap = acts.sleep(other, () => o.wakeRequest, { minMs: 0, bed: false });
      while (!o.sleeping) await tick(g);
      await Promise.all([mochaWakes(g, o), nap]);
    } },
  { ...ACT, id: 'mocha-refill', title: 'Mocha: gone cold, and a refill', S: 5, w: 52, h: 50, frames: 16, wrap: 8, start: ['floor', 22], cast: ['coffee'],
    about: 'One last wisp, and it\'s cold and grumpy. A pot tips over it and pours; its eyes go wide, the steam billows, and it hops.',
    rows: ds => [{ design: ds.coffee, label: '' }], run: g => ability('refill').idle(g) },
  { ...ACT, id: 'mocha-splash', title: 'Mocha: a splash of hot coffee', S: 4, w: 64, h: 36, frames: 16, wrap: 8, start: ['floor', 16], cast: ['coffee'],
    about: 'Back it tips, then forward, and a slosh of coffee flies over the rim and comes down on the bug.',
    rows: ds => [{ design: ds.coffee, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('coffeesplash').attack(g, mite); } } },
  { ...ACT, id: 'mocha-balloon', title: 'Mocha goes by balloon', S: 3, w: 104, h: 104, frames: 24, wrap: 6, start: ['floor', 14], blocks: [[64, 102, 36]], cast: ['coffee'],
    about: 'Its steam draws a hot-air balloon, and this one holds. Slowly up, then across. It nods off, the balloon goes limp like a nightcap, and one big puff catches it.',
    rows: ds => [{ design: ds.coffee, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'steamballoon') },
  // Ferris (abilities/alwayssideways.js).
  { ...ACT, id: 'ferris-sideways', title: 'Ferris only goes sideways', S: 3, w: 104, h: 70, frames: 24, wrap: 6, start: ['floor', 14], blocks: [[64, 102, 36]], cast: ['ferris'],
    about: 'It turns until the way there is sideways, one click too far and back, and scuttles off through thin air. Half way it feels for the ground. There is none.',
    rows: ds => [{ design: ds.ferris, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'alwayssideways') },
  // The Kasa-obake's prank on a friend, its umbrella tricks (abilities/licksurprise.js, umbrellaspin.js,
  // umbrelladrift.js, gustride.js) and its nap in an umbrella stand (umbrellastand.js).
  { ...ACT, id: 'kasa-prank', title: 'Kasa-obake: a lick and a boo', S: 3, w: 84, h: 40, frames: 16, wrap: 8, start: ['floor', 16], cast: ['kasa-obake', 'clawd', 'duck'],
    about: 'It comes up behind a friend, licks it up the side with its long tongue, and as the friend turns round it springs open: "BOO!" Then they both laugh.',
    rows: ds => ['clawd', 'duck'].map(id => ({ design: ds['kasa-obake'], label: `On\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 56] }] })),
    run: (g, w, [friend]) => lickAndBoo(g, friend) },
  { ...ACT, id: 'kasa-tricks', title: 'Kasa-obake: ball and stand', S: 3, w: 60, h: 46, frames: 18, wrap: 9, start: ['floor', 24], cast: ['kasa-obake'],
    about: 'It twirls a ball on its open canopy, and it naps furled up in an umbrella stand.',
    rows: ds => ['ball', 'nap'].map(move => ({ design: ds['kasa-obake'], label: { ball: 'Ball on the\ncanopy', nap: 'In the\nstand' }[move], setup: me => { me.trick = move; } })),
    run: g => (g.me.trick === 'nap' ? acts.sleep(g, () => true, { minMs: 6000, bed: false }) : ability('umbrellaspin').idle(g)) },
  { ...ACT, id: 'kasa-wind', title: 'Kasa-obake: with the wind', S: 3, w: 78, h: 74, frames: 16, wrap: 8, start: ['floor', 10], cast: ['kasa-obake'], blocks: [[40, 74, 36]],
    about: 'A gust of wind carries it up, open wide, and it drifts back down under its own canopy.',
    rows: ds => [{ design: ds['kasa-obake'], label: 'Up and\ndown' }],
    run: async (g, w) => { await travelTo(blockSpot(0, 56, w), g, 'gustride'); await travelTo(floorSpot(14, w), g, 'umbrelladrift'); } },
  // Yoyo's tricks on its string (abilities/upanddown.js, cradle.js, aroundtheworld.js, walkthedog.js).
  { ...ACT, id: 'yoyo-updown', title: 'Yoyo: up and down', S: 3, w: 54, h: 66, frames: 16, wrap: 8, start: [0, 18], cast: ['yoyo'],
    blocks: [[2, 24, 44]],
    about: 'It hooks its loop over the edge, runs down its string, spins on the spot at the bottom, climbs back up, and once more.',
    rows: ds => [{ design: ds.yoyo, label: 'Over the\nedge' }],
    run: g => ability('upanddown').idle(g) },
  { ...ACT, id: 'yoyo-tricks', title: 'Yoyo: tricks on the floor', S: 3, w: 54, h: 42, frames: 18, wrap: 9, start: ['floor', 27], cast: ['yoyo'],
    about: 'Up its string to the loop in the air and down again, and rocking itself in a cradle of string.',
    rows: ds => ['upanddown', 'cradle'].map(move => ({ design: ds.yoyo, label: { upanddown: 'Up and\ndown', cradle: 'Rock the\nbaby' }[move], setup: me => { me.trick = move; } })),
    run: g => ability(g.me.trick).idle(g) },
  { ...ACT, id: 'yoyo-world', title: 'Yoyo: around the world', S: 3, w: 76, h: 56, frames: 14, wrap: 7, start: ['floor', 30], cast: ['yoyo'],
    about: 'Its loop goes up in the air and it swings round on its string, once on a short one and once more on a longer one, and at the bottom of that it hits the bug.',
    rows: ds => [{ design: ds.yoyo, label: 'Full\ncircle' }],
    run: g => acts.pestFight(g, g.me.anchor, 'bug') },
  { ...ACT, id: 'yoyo-walkies', title: 'Yoyo: walk the dog', S: 2, w: 136, h: 32, frames: 16, wrap: 4, start: ['floor', 14], cast: ['yoyo', 'clawd', 'gopher'],
    about: 'Yoyo drops its loop over a friend\'s hand and rolls ahead on its string like a dog on a leash, there and back.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds.yoyo, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 40] }] })),
    run: (g, w, [friend]) => walkies(g, friend) },
  // The farm friends counting sheep: over the fence, one, two, three (abilities/countsheep.js).
  { ...DUEL, id: 'counting-sheep', title: 'Nimbus counts Truffle and Clover', S: 2, w: 240, h: 62, frames: 20, wrap: 4, start: ['floor', 96], cast: ['sheep', 'pig', 'cow'],
    about: 'When Nimbus the sheep finds Truffle the pig or Clover the cow free on the same screen, they line up behind it now and then to be counted. A little fence goes up. Nimbus hops over it, one; Truffle boings over on its curly tail, two; and Clover clears it as if it were the moon, three, and lands with a thump that makes everyone hop. Then they all shut their eyes, and the one who did the counting is asleep first.',
    rows: ds => [{ design: ds.sheep, label: 'All three', with: [{ design: ds.pig, start: ['floor', 60] }, { design: ds.cow, start: ['floor', 24] }] },
      { design: ds.sheep, label: 'With Clover\nonly', with: [{ design: ds.cow, start: ['floor', 200] }] }],
    run: (g, w, others) => countAll([g, ...others]) },
  // Domino, Lychee and Bobbin with friends: a row of dominoes, an old gill as a flower, a knitted hat
  // (abilities/dominoes.js, regrow.js, knit.js).
  { ...DUEL, id: 'panda-dominoes', title: 'Domino and friends fall in a row', S: 3, w: 110, h: 36, frames: 12, wrap: 4, start: ['floor', 14], cast: ['panda', 'clawd', 'bit', 'capybara'],
    about: 'Now and then Domino the panda has friends line up beside it, winks at you and tips over into the first, who tips into the next, and down they all go like dominoes. A moment lying there, and everybody rocks back up.',
    rows: ds => [{ design: ds.panda, label: 'With friends', with: [{ design: ds.clawd, start: ['floor', 50] }, { design: ds.bit, start: ['floor', 74] }, { design: ds.capybara, start: ['floor', 98] }] }],
    run: (g, w, others) => fallInARow([g, ...others]) },
  { ...DUEL, id: 'axolotl-flower', title: 'Lychee gives its old gill away', S: 3, w: 80, h: 36, frames: 12, wrap: 6, start: ['floor', 20], cast: ['axolotl', 'clawd'],
    about: 'One of Lychee\'s feathery gills comes off. It shrugs, holds its breath and grows a new one, as axolotls do, and a friend close by gets the old one to wear as a flower.',
    rows: ds => [{ design: ds.axolotl, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 60] }] }],
    run: g => regrow.idle(g) },
  { ...DUEL, id: 'spider-hat', title: 'Bobbin knits a friend a hat', S: 3, w: 80, h: 40, frames: 12, wrap: 6, start: ['floor', 22], cast: ['spider', 'clawd'],
    about: 'Bobbin the spider knits, click, click, click, and this time it is for a friend: a woolly hat with a bobble in the colors of its socks, tossed over onto their head.',
    rows: ds => [{ design: ds.spider, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 64] }] }],
    run: g => knit.idle(g) },
  // The night folk (Mortimer the zombie, Xylo the skeleton, Dollop the slime): the skeleton playing for the others
  // to dance (abilities/dansemacabre.js), the slime giving back what someone lost (abilities/lostfound.js)
  // and the zombie tipping his head to someone (abilities/headtip.js).
  { ...DUEL, id: 'danse-macabre', title: 'The midnight dance', S: 3, w: 130, h: 46, frames: 15, wrap: 5, start: ['floor', 65], cast: ['skeleton', 'ghost', 'jack-o-lantern', 'zombie', 'slime'],
    about: 'With others of the night on screen, Xylo knocks on its ribs, and over they come. It plays, every bar lighting up in its color, and they all dance: swaying, hopping on the beat, left and right together, and one great jump at the end. "Thank you!"',
    rows: ds => [{ design: ds.skeleton, label: 'With Mallow,\nJack and\nMortimer', with: [{ design: ds.ghost, start: ['floor', 14] }, { design: ds['jack-o-lantern'], start: ['floor', 116] }, { design: ds.zombie, start: ['floor', 98] }] },
      { design: ds.skeleton, label: 'With Dollop', with: [{ design: ds.slime, start: ['floor', 112] }] }],
    run: (g, w, others) => danse([g, ...others]) },
  { ...DUEL, id: 'lost-and-found', title: 'Lost and found', S: 3, w: 110, h: 40, frames: 15, wrap: 5, start: ['floor', 88], cast: ['slime', 'skeleton', 'zombie', 'clawd'],
    about: 'Dollop slides over all sorts of things, and what someone lost stays in its tummy until they turn up. It oozes over, rummages about inside, brings it up and lays it down: "Yours?" It is. Then something else glints on the ground, and in that goes.',
    rows: ds => [{ design: ds.slime, label: 'Xylo\'s bone', with: [{ design: ds.skeleton, start: ['floor', 36] }] },
      { design: ds.slime, label: 'Mortimer\'s\nbutton', with: [{ design: ds.zombie, start: ['floor', 36] }] },
      { design: ds.slime, label: 'Clawd\'s duck?', with: [{ design: ds.clawd, start: ['floor', 36] }] }],
    run: (g, w, [other]) => giveBack(g, other) },
  { ...ACT, id: 'head-tip', title: 'A polite greeting', S: 4, w: 60, h: 34, frames: 10, wrap: 5, start: ['floor', 18], cast: ['zombie', 'ghost'],
    about: 'Others tip their hats. Mortimer tips his head, neck bone and all: "Good evening!"',
    rows: ds => [{ design: ds.zombie, label: 'To Mallow', with: [{ design: ds.ghost, start: ['floor', 44] }] }],
    run: g => tipHead(g, 1) },
  // The dog, the cat and the fox with a friend (abilities/fetchball.js, headbunt.js, tailtap.js), and the
  // fox in the Gingerbread Man's old tale (foxride.js).
  { ...DUEL, id: 'dog-fetch', title: 'Barley plays fetch', S: 2, w: 150, h: 46, frames: 24, wrap: 6, start: ['floor', 60], cast: ['dog', 'clawd'],
    about: 'Barley brings a friend its red ball, puts it down at their feet, sits and looks up at them, tail sweeping. They throw it, it tears off after it and brings it back. The next throw is a trick: off it runs, and the ball never left. It looks for it everywhere, looks back with its head on one side, and then it is thrown after all.',
    rows: ds => [{ design: ds.dog, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 30] }] }],
    run: (g, w, [other]) => fetchWith(g, other) },
  { ...DUEL, id: 'cat-friend', title: 'Pudding likes you', S: 3, w: 100, h: 40, start: ['floor', 26], cast: ['cat', 'clawd'],
    about: 'Pudding strolls up to a friend and rubs along them, back and forth, tail up, purring, and they go soft. The moment they reach out to pet it, it has had enough and strolls off to sit with its back to them.',
    rows: ds => [{ design: ds.cat, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 50] }] }],
    run: (g, w, [other]) => headbunt(g, other) },
  { ...DUEL, id: 'fox-tailtap', title: 'Paprika\'s oldest trick', S: 3, w: 90, h: 40, start: ['floor', 26], cast: ['fox', 'clawd', 'dog'],
    about: 'Paprika stands next to a friend, looking the other way, and taps them on their far shoulder with the tip of its long tail. They look round: nobody there. Again. The third time they look the right way, and both laugh.',
    rows: ds => ['clawd', 'dog'].map(id => ({ design: ds.fox, label: `With ${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 56] }] })),
    run: (g, w, [other]) => tailtap(g, other) },
  { ...ACT, id: 'critter-naps', title: 'Barley, Pudding and Paprika asleep', w: 44, h: 30, frames: 10, start: ['floor', 20], cast: ['dog', 'cat', 'fox'], longest: 60000,
    about: 'A longer nap than their moves show. Barley turns round and round, flops down and dreams of its ball, legs running and tail thumping. Pudding pours itself into a bowl, its tail hanging out. Paprika curls up under its tail while the snow settles on it, and shakes it off.',
    rows: ds => [ds.dog, ds.cat, ds.fox].map(design => ({ design, label: design.name })),
    run: g => acts.sleep(g, () => true, { minMs: 11000, bed: 'no' }) },
  { ...DUEL, id: 'fox-gingerbread', title: 'Paprika and the Gingerbread Man', S: 2, w: 200, h: 56, frames: 16, wrap: 8, start: ['floor', 40], cast: ['gingerbread', 'fox'],
    about: 'The old tale with the fox it was told about: a river wells up in the Gingerbread Man\'s way, Paprika offers him a ride, and at the far side he is off its nose with a somersault just before the snap.',
    rows: ds => [{ design: ds.gingerbread, label: 'The fox', with: [{ design: ds.fox, start: ['floor', 12] }] }],
    run: (g, w, [fox]) => foxRide(g, fox) },
  // Ratatoskr's insult post between two friends (abilities/insultpost.js), the one he runs on the
  // world tree (abilities/worldtree.js), and how he deals with a pest (abilities/grawlix.js).
  { ...DUEL, id: 'ratatoskr-post', title: 'Ratatoskr: the insult post', S: 3, w: 128, h: 46, frames: 18, wrap: 6, start: ['floor', 64], cast: ['ratatoskr', 'clawd', 'duck'],
    about: 'A friend tells him a few rude words (they show as symbols), he writes them down, runs over to the other friend and reads out his own version. That one swears back, and he carries the answer. They get crosser with every letter, until the rudest one is so silly that both burst out laughing. "But that was rude!"',
    rows: ds => [{ design: ds.ratatoskr, label: 'Two friends', with: [{ design: ds.clawd, start: ['floor', 20] }, { design: ds.duck, start: ['floor', 108] }] }],
    run: (g, w, others) => insultPost([g, ...others]) },
  { ...DUEL, id: 'ratatoskr-tree', title: 'Ratatoskr: the world tree', S: 3, w: 80, h: 62, frames: 18, wrap: 6, start: ['floor', 16], cast: ['ratatoskr'],
    about: 'He stamps his foot and Yggdrasil comes up out of the ground, the eagle in its top and the dragon Nidhogg at its roots. Up the trunk with a letter, down the other side head first, and up again with the answer: both of them get crosser every time, till the whole tree shakes. "Just the mail!"',
    rows: ds => [{ design: ds.ratatoskr, label: 'Alone' }],
    run: g => ability('worldtree').idle(g) },
  { ...ACT, id: 'ratatoskr-grawlix', title: 'Ratatoskr: insults a pest until it drops', S: 4, w: 60, h: 36, frames: 12, wrap: 6, start: ['floor', 18], cast: ['ratatoskr'],
    about: 'Out comes the paper, a deep breath, and the words fly over as symbols and bounce off the pest one by one; the last and biggest knocks it flat.',
    rows: ds => [{ design: ds.ratatoskr, label: 'A bug' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('grawlix').attack(g, mite); } } },
  // The Jiangshi with friends (abilities/paperslip.js, abilities/holdbreath.js), alone with his slip,
  // and with a doorsill in his way (abilities/doorsill.js).
  { ...DUEL, id: 'jiangshi-friends', title: 'The Jiangshi with friends', S: 3, w: 90, h: 46, frames: 18, wrap: 6, start: ['floor', 30], cast: ['jiangshi', 'sticky-note', 'duck'],
    about: 'Hold your breath and a jiangshi can\'t tell you\'re there: the duck goes a little blue, he sniffs left and right and finds nobody, and as soon as it lets go he\'s round in a flash. "Tag!" And when a breeze takes his paper slip he gets the zoomies, until Memo jumps onto his hat: a sticky note works just as well.',
    rows: ds => [{ design: ds.jiangshi, label: 'Hold your\nbreath', setup: me => { me.stripPlay = 'tag'; }, with: [{ design: ds.duck, start: ['floor', 66] }] },
      { design: ds.jiangshi, label: 'With Memo', setup: me => { me.stripPlay = 'calm'; }, with: [{ design: ds['sticky-note'], start: ['floor', 66] }] }],
    run: (g, w, others) => (g.me.stripPlay === 'tag' ? breathTag : calmDown)([g, ...others]) },
  { ...DUEL, id: 'jiangshi-alone', title: 'The Jiangshi, his slip and a doorsill', S: 3, w: 64, h: 40, frames: 18, wrap: 6, start: ['floor', 20], cast: ['jiangshi'],
    about: 'The slip on his forehead keeps him calm: off it comes, and he hops about like mad till it lands on him again and he stops dead in mid-air. And a doorsill, which he can\'t hop over: bonk, bonk, and across it like a plank on a seesaw.',
    rows: ds => [{ design: ds.jiangshi, label: 'His slip', setup: me => { me.stripPlay = 'paperslip'; } },
      { design: ds.jiangshi, label: 'A doorsill', setup: me => { me.stripPlay = 'doorsill'; } }],
    run: g => ability(g.me.stripPlay).idle(g) },
  // Lag, always a moment behind (abilities/rubberband.js, latereply.js, catchup.js, earlyhit.js).
  { ...ACT, id: 'lag-walk', title: 'Lag: rubber-banding', S: 3, w: 88, h: 32, frames: 18, wrap: 6, start: ['floor', 14], cast: ['lag'],
    about: 'Its faint copy is on time and walks along smoothly; Lag comes after it at four pictures a second, falling further behind with each. It gets stuck under its loading ring and jumps to where it should have been, or runs ahead of itself and is pulled back. It never leaves its way, and ends where the copy does.',
    rows: ds => ['One walk', 'Another'].map(label => ({ design: ds.lag, label })), run: (g, w) => travelTo(floorSpot(72, w), g, 'walk') },
  { ...ACT, id: 'lag-hello', title: 'Lag: a late hello', S: 3, w: 100, h: 40, frames: 18, wrap: 6, start: ['floor', 24], cast: ['lag', 'clawd', 'gopher'],
    about: 'A friend comes by and says hi. Lag is loading. The friend asks how it is, waits, gives up and walks on, and then Lag is back: "Hi!", to nobody. The answer to the question comes half a minute later.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds.lag, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 60] }] })),
    run: (g, w, [friend]) => lateHello([g, friend]) },
  { ...ACT, id: 'lag-catchup', title: 'Lag: stuck in the air', S: 4, w: 40, h: 34, frames: 16, wrap: 8, start: ['floor', 20], cast: ['lag'],
    about: 'A little dance. At the top of its first hop Lag gets stuck, and its copy finishes the dance without it. Then everything it missed goes by in half a second.',
    rows: ds => [{ design: ds.lag, label: '' }], run: g => ability('catchup').idle(g) },
  { ...ACT, id: 'lag-earlyhit', title: 'Lag: hits before it swings', S: 4, w: 56, h: 32, frames: 16, wrap: 8, start: ['floor', 16], cast: ['lag'],
    about: 'Its copy hits the bug on time. Lag is still loading; then it swings too, at nothing.',
    rows: ds => [{ design: ds.lag, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('earlyhit').attack(g, mite); } } },
  // Dusk, a drop shadow that lost its window (abilities/mimic.js, findowner.js, sundial.js, hushgulp.js, underfoot.js).
  { ...ACT, id: 'dusk-shadowing', title: "Dusk plays a friend's shadow", S: 3, w: 78, h: 44, frames: 28, wrap: 7, start: ['floor', 14], cast: ['loose-shadow', 'clawd', 'gopher'],
    about: 'It slips in behind a friend, comes up in their outline and does what they do, half a beat late. When the friend looks round, it shuts its eyes: an ordinary shadow. Then the friend only pretends to hop.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds['loose-shadow'], label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 44] }] })),
    run: (g, w, [friend]) => shadowing([g, friend]) },
  { ...ACT, id: 'dusk-owner', title: 'Dusk looks for an owner', S: 3, w: 150, h: 44, frames: 24, wrap: 6, start: ['floor', 14], longest: 60000, cast: ['loose-shadow', 'gopher', 'clawd'],
    about: 'It tries on one friend after another. Nobody fits. In the end it stands there as the window it lost, for as long as it can remember it, and then the window closes, once more.',
    rows: ds => [{ design: ds['loose-shadow'], label: '', with: [{ design: ds.gopher, start: ['floor', 44] }, { design: ds.clawd, start: ['floor', 82] }] }],
    run: (g, w, others) => tryingOn([g, ...others]) },
  { ...ACT, id: 'dusk-day', title: 'Dusk: a day as a shadow', S: 3, w: 84, h: 38, frames: 18, wrap: 6, start: ['floor', 42], cast: ['loose-shadow'],
    about: 'A little sun comes up and goes over it: it is long in the morning, tiny at noon and long again in the evening, always away from the sun.',
    rows: ds => [{ design: ds['loose-shadow'], label: '' }], run: g => ability('sundial').idle(g) },
  { ...ACT, id: 'dusk-hushgulp', title: 'Dusk: without a sound', S: 4, w: 56, h: 24, frames: 16, wrap: 8, start: ['floor', 16], cast: ['loose-shadow'],
    about: 'It lies down flat and slides under the bug, comes up round it and lies flat again. There is no bug any more.',
    rows: ds => [{ design: ds['loose-shadow'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('hushgulp').attack(g, mite); } } },
  { ...ACT, id: 'dusk-underfoot', title: 'Dusk sleeps under someone', S: 3, w: 78, h: 32, frames: 16, wrap: 8, start: ['floor', 16], cast: ['loose-shadow', 'gopher'],
    about: 'It slinks over to a friend, lies down flat at their feet and shuts its eyes, and to look at it is just their shadow. The friend walks off: two eyes open and look after them.',
    rows: ds => [{ design: ds['loose-shadow'], label: '', with: [{ design: ds.gopher, start: ['floor', 42] }] }],
    run: (g, w, [friend]) => Promise.all([acts.sleep(g, () => true, { minMs: 11000 }), wait(6500, friend).then(() => travelTo(floorSpot(66, w), friend, 'walk'))]) },
  // The Lisp Alien: its call stack (abilities/recursion.js) and its flag with a friend (abilities/flagwave.js).
  { ...DUEL, id: 'alien-moves', title: 'Lisp Alien', S: 3, w: 84, h: 62, frames: 10, wrap: 5, start: ['floor', 34], cast: ['lisp-alien', 'clawd'],
    about: 'It works out 4 x 3 x 2 x 1 by asking a smaller alien, which asks a smaller one, until the tiniest simply knows. It waves its flag, and a friend close by gets one too. In a duel it throws a closing bracket like a boomerang.',
    rows: ds => [{ design: ds['lisp-alien'], label: 'Asking a\nsmaller self' },
      { design: ds['lisp-alien'], label: 'Waving with\nClawd', with: [{ design: ds.clawd, start: ['floor', 10] }] },
      { design: ds['lisp-alien'], label: 'In a duel', with: [{ design: ds.clawd, start: ['floor', 64] }], setup: me => { me.stripDuel = true; } }],
    run: (g, w, [other]) => (g.me.stripDuel ? fights.attackOnce(g, other, { area: pictureOf(w), ledges: () => [FLOOR] })
      : other ? waving([g, other]) : ability('recursion').idle(g)) },
  // Lefty the odd sock asking others whether they're its twin (abilities/sockmatch.js), its snap and its dream.
  { ...DUEL, id: 'sock-moves', title: 'Lefty', S: 3, w: 90, h: 50, frames: 12, wrap: 6, start: ['floor', 20], cast: ['odd-sock', 'elf', 'spider', 'clawd'],
    about: 'Could this be Righty? It asks everyone, and hopes most at anything stripy: the Elf, whose stockings are taken, and Bobbin, whose eight socks are all odd. Then Clawd. In a duel it snaps like elastic. Asleep, rolled up into a ball, it dreams of a pair of socks.',
    rows: ds => [{ design: ds['odd-sock'], label: 'Asking\nthe Elf', with: [{ design: ds.elf, start: ['floor', 66] }] },
      { design: ds['odd-sock'], label: 'Asking\nBobbin', with: [{ design: ds.spider, start: ['floor', 66] }] },
      { design: ds['odd-sock'], label: 'Asking\nClawd', with: [{ design: ds.clawd, start: ['floor', 66] }] },
      { design: ds['odd-sock'], label: 'In a duel', with: [{ design: ds.clawd, start: ['floor', 42] }], setup: me => { me.stripDuel = true; } },
      { design: ds['odd-sock'], label: 'Dreaming' }],
    run: (g, w, [other]) => (g.me.stripDuel ? fights.attackOnce(g, other, { area: pictureOf(w), ledges: () => [FLOOR] })
      : other ? sockMatch([g, other]) : acts.sleep(g, () => true, { minMs: 9500, bed: false })) },
  // Lodger the hermit crab looking for a new home, and leaving the old one to a friend
  // (abilities/househunt.js, vacancychain.js), and what it does with the one it has.
  { ...ACT, id: 'lodger-homes', title: 'Lodger goes house-hunting', S: 3, w: 90, h: 40, frames: 21, wrap: 7, start: ['floor', 14], cast: ['hermit-crab'],
    about: 'It climbs out of the home it has and tries on what turns up. A bottle cap is too small, a jam jar has no privacy, an ice cream cone melts, and one is taken. Then there is one that fits, and it keeps that one until the next time.',
    rows: ds => [['A bottle cap,\na teacup', 'cap', 'cup'], ['A jam jar,\na dice', 'jar', 'dice'], ['An ice cream\ncone, a can', 'cone', 'can'],
      ['Somebody\'s in,\na cottage', 'taken', 'cottage'], ['A golden\nshell', null, 'gold']].map(([label, bad, next]) => ({ design: ds['hermit-crab'], label, setup: me => { me.stripHunt = { first: bad ? [bad] : [], next }; } })),
    run: g => houseHunt(g, g.me.stripHunt) },
  { ...ACT, id: 'lodger-friends', title: 'Lodger leaves its old home to a friend', S: 3, w: 100, h: 44, frames: 18, wrap: 6, start: ['floor', 46], cast: ['hermit-crab', 'ferris', 'clawd'],
    about: 'When one hermit crab moves house, the next in line gets the one it left. Lodger moves into something new, and the friend tries on the old one and wears it up and down for a bit.',
    rows: ds => ['ferris', 'clawd'].map(id => ({ design: ds['hermit-crab'], label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 80] }] })),
    run: (g, w, [other]) => vacancyChain([g, other]) },
  { ...ACT, id: 'lodger-life', title: 'Lodger at home', S: 4, w: 56, h: 36, frames: 14, wrap: 7, start: ['floor', 20], cast: ['hermit-crab'],
    about: 'Nobody home: it hides, and an eye comes up behind the roof to see whether the coast is clear. A bug at the door is thrown off the property. And at night its slippers stand by the door.',
    rows: ds => [['Nobody\nhome', 'hide', 'cup'], ['A bug at\nthe door', 'bug', 'can'], ['Good night', 'nap', 'cottage'], ['The dice', 'hide', 'dice']]
      .map(([label, move, home]) => ({ design: ds['hermit-crab'], label, setup: me => { me.stripMove = move; me.pose.form = home; } })),
    run: g => (g.me.stripMove === 'bug' ? acts.pestFight(g, g.me.anchor, 'bug') : g.me.stripMove === 'nap' ? acts.sleep(g, () => true, { minMs: 4000 }) : ability('periscope').idle(g)) },
  // Unread, the notification badge: its worries and what it does about them (abilities/worries.js,
  // deepbreath.js, undertherug.js, markread.js, dotpop.js, quiethours.js), and its favorite seat
  // (cornerperch.js).
  { ...ACT, id: 'unread-worries', title: 'Unread and its worries', S: 4, w: 64, h: 34, frames: 21, wrap: 7, start: ['floor', 18], cast: ['unread'],
    about: 'Its number creeps up, faster and faster, and then it breathes out, three times, and there is nothing left but a smile. Or it lets them hop under a rug, one by one, and one comes out again.',
    rows: ds => [['A deep\nbreath', 'deepbreath'], ['Under\nthe rug', 'undertherug']].map(([label, move]) => ({ design: ds.unread, label, setup: me => { me.stripMove = move; } })),
    run: g => ability(g.me.stripMove).idle(g) },
  { ...ACT, id: 'unread-inbox', title: 'Unread at inbox zero', S: 3, w: 56, h: 50, frames: 50, wrap: 10, start: ['floor', 26], longest: 30000, cast: ['unread'],
    about: 'A letter it opens is one less. At 0 it doesn\'t know what to do with itself, until one more comes.',
    rows: ds => [{ design: ds.unread, label: '' }, { design: ds.unread, label: 'At the end of\na window', scene: { blocks: [[0, 52, 4]], start: [0, 33] } }], run: g => ability('inboxzero').idle(g) },
  { ...ACT, id: 'unread-corner', title: 'Unread at the top right corner', S: 3, w: 80, h: 48, frames: 21, wrap: 7, start: ['floor', 62], cast: ['unread', 'clawd', 'mail'],
    about: 'That is where a badge belongs. It hops up onto a friend and sits there, its number goes up, and with every pat from the friend it goes down again.',
    rows: ds => ['mail', 'clawd'].map(id => ({ design: ds.unread, label: `On\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 26] }] })),
    run: (g, w, [friend]) => cornerPerch([g, friend]) },
  { ...ACT, id: 'unread-life', title: 'Unread: a bug, a dot, a moon', S: 4, w: 64, h: 40, frames: 14, wrap: 7, start: ['floor', 18], cast: ['unread'],
    about: 'A bug is one more thing, so it marks it as read. It gets about as a dot. And it sleeps with do not disturb on.',
    rows: ds => [['Marked\nas read', 'bug'], ['As a dot', 'dot'], ['Quiet\nhours', 'nap']].map(([label, move]) => ({ design: ds.unread, label, setup: me => { me.stripMove = move; } })),
    run: (g, w) => (g.me.stripMove === 'bug' ? acts.pestFight(g, g.me.anchor, 'bug') : g.me.stripMove === 'dot' ? travelTo(floorSpot(48, w), g, 'dotpop') : acts.sleep(g, () => true, { minMs: 4000 })) },
  // Maple the red panda: her stance alone, in front of friends, and what she does with a bare stalk (abilities/standtall.js, leafnibble.js).
  { ...ACT, id: 'red-panda-tall', title: 'Maple looks dangerous', S: 4, w: 56, h: 44, frames: 18, wrap: 6, start: ['floor', 28], cast: ['red-panda'],
    about: 'A leaf comes down, and Maple stands up tall with both arms in the air, as red pandas do to look dangerous. The leaf isn\'t afraid.',
    rows: ds => [{ design: ds['red-panda'], label: 'Alone' }], run: g => standtall.idle(g) },
  { ...DUEL, id: 'red-panda-friends', title: 'Nobody is afraid of Maple', S: 3, w: 90, h: 40, frames: 12, wrap: 6, start: ['floor', 26], cast: ['red-panda', 'clawd', 'tardigrade'],
    about: 'Maple stands up tall to frighten a friend, who waves back. Tun the water bear only blinks.',
    rows: ds => [{ design: ds['red-panda'], label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 60] }] },
      { design: ds['red-panda'], label: 'With Tun', with: [{ design: ds.tardigrade, start: ['floor', 62] }] }],
    run: (g, w, [other]) => meetMaple(g, other) },
  { ...DUEL, id: 'red-panda-domino', title: 'Maple and Domino', S: 3, w: 90, h: 40, frames: 12, wrap: 6, start: ['floor', 26], cast: ['red-panda', 'panda'],
    about: 'Domino the panda does fall over when Maple stands up tall, as Domino does several times a day anyway, and she is sure it was her. And they share: Maple likes only the leaves of the bamboo, and tosses the bare stalk over for Domino to crunch up.',
    rows: ds => [{ design: ds['red-panda'], label: 'It worked!' }, { design: ds['red-panda'], label: 'Sharing\nbamboo', setup: me => { me.shares = true; } }]
      .map(row => ({ ...row, with: [{ design: ds.panda, start: ['floor', 62] }] })),
    run: (g, w, [other]) => (g.me.shares ? shareBamboo : meetMaple)(g, other) },
  // Tun the water bear: drying up and coming back (abilities/drydown.js), and all that can't hurt it (shrugoff.js).
  { ...ACT, id: 'tardigrade-dry', title: 'Tun dries up', S: 4, w: 48, h: 42, frames: 24, wrap: 8, start: ['floor', 24], cast: ['tardigrade'],
    about: 'To sleep, Tun pulls in its legs and its head, lets go of its water and shrinks to a little dry barrel, which is called a tun. All it takes to come back is one drop.',
    rows: ds => [{ design: ds.tardigrade, label: 'Tun' }], run: async g => { const dry = await dryUp(g); await wait(700, g); await plumpUp(g, dry); await wait(900, g); } },
  { ...ACT, id: 'tardigrade-trials', title: 'Nothing happens to Tun', S: 3, w: 64, h: 56, frames: 12, wrap: 12, start: ['floor', 32], cast: ['tardigrade'],
    about: 'Tun plods along, and a meteor hits it, it freezes over, lightning strikes it, or it finds itself out in space. It blinks, and plods on.',
    rows: ds => ['meteor', 'frozen', 'struck', 'space'].map(name => ({ design: ds.tardigrade, label: name, setup: me => { me.trial = name; } })), run: g => trial(g, g.me.trial) },
  // Hannah the honeyguide leading the way to honey (abilities/leadtohoney.js).
  { ...DUEL, id: 'hannah-honey', title: 'Hannah leads the way to honey', S: 2, w: 150, h: 50, frames: 24, start: ['floor', 46], cast: ['hannah', 'clawd', 'duck', 'bee'],
    about: 'Hannah calls a friend over, "This way!", flits ahead, looks back and calls again when it dawdles, and sits down on a hollow stump with her wings spread: "Honey!" The friend takes the comb out of it and eats it, and the wax is for her. Polly the bee is led to her own honey just as proudly: "That\'s mine." With nobody about she leads you there, waits, taps on the stump in vain, and gets one drop that runs out by itself.',
    rows: ds => [{ design: ds.hannah, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 16] }] },
      { design: ds.hannah, label: 'With the\nduck', with: [{ design: ds.duck, start: ['floor', 20] }] },
      { design: ds.hannah, label: 'With the\nbee', with: [{ design: ds.bee, start: ['floor', 16] }] },
      { design: ds.hannah, label: 'On her own' }],
    run: (g, w, [other]) => (other ? leadToHoney([g, other]) : ability('leadtohoney').idle(g)) },
  // Nessie: a friend comes to see and finds only a log (abilities/justalog.js), her ways of getting
  // about in her own water (lochglide.js, lochleap.js, dipaway.js, lochcoaster.js), what she does
  // to pests (pullunder.js), her sleep (onehump.js) and her humps (humpcount.js).
  { ...ACT, id: 'just-a-log', title: 'Nessie: just a log', w: 76, h: 40, frames: 20, wrap: 5, start: ['floor', 22], cast: ['nessie', 'clawd'],
    about: 'Every sighting of Nessie has been explained away since, and she sees to that. A friend comes over to look, and there\'s only a log in the water, or a few ducks, or an old boat. As soon as it looks away she\'s up again behind its back, grinning; it looks again, and it\'s something else.',
    rows: ds => [{ design: ds.nessie, label: 'With Clawd', with: [{ design: ds.clawd, start: ['floor', 64] }] }],
    run: (g, w, [other]) => nothingThere([g, other]) },
  { ...ACT, id: 'loch-railway', title: 'Nessie: the scenic railway', S: 3, w: 150, h: 80, frames: 12, wrap: 3, start: ['floor', 14], blocks: [[104, 146, 30]], cast: ['nessie'],
    about: 'A long neck "which moved up and down in the manner of a scenic railway", said a man who saw her in 1933. A ribbon of water runs up through the air and she rides it like a roller coaster, her humps coming after her like wagons.',
    run: (g, w) => travelTo(blockSpot(0, 125, w), g, 'lochcoaster') },
  { ...ACT, id: 'loch-dip', title: 'Nessie: under here, up there', w: 90, h: 44, frames: 16, wrap: 4, start: ['floor', 16], blocks: [[52, 86, 16]], cast: ['nessie'],
    about: 'She dips under, her tail last, with a slap, and her water drains away. Somewhere else a patch of water wells up, two eyes look out of it, left, right, and up she comes, hump after hump.',
    run: (g, w) => travelTo(blockSpot(0, 69, w), g, 'dipaway') },
  { ...ACT, id: 'loch-pest', title: 'Nessie pulls a pest under', w: 64, h: 32, frames: 16, wrap: 4, start: ['floor', 18], cast: ['nessie'],
    about: 'Only her eyes look out of the water as she comes closer. Her water reaches the pest, it floats, the eyes go under. A moment nothing happens. Then it\'s pulled down, bubbles come up, and up comes Nessie, looking innocent.',
    run: g => acts.pestFight(g, g.me.anchor, 'bug') },
  { ...ACT, id: 'hump-count', title: 'Nessie counts her humps', w: 56, h: 32, frames: 16, wrap: 4, start: ['floor', 32], cast: ['nessie'],
    about: 'Some say she has one hump, some two, some three. She counts them, but they go up and down as they please, and in the end it\'s a row of ducks.',
    run: g => ability('humpcount').idle(g) },

  // The Baku eating a friend's nightmare (abilities/dreameat.js), riding a dream (dreamride.js),
  // sending a pest to sleep (nightmarefeast.js), dreaming itself (treasureship.js) and its borrowed
  // parts (spareparts.js).
  { ...ACT, id: 'dream-eat', title: 'The Baku eats a bad dream', w: 76, h: 48, frames: 20, wrap: 5, start: ['floor', 18], cast: ['baku', 'clawd', 'bit'],
    about: 'A dark cloud rises over a sleeping friend: in its nightmare it\'s running from something all eyes and teeth. The Baku stretches out its trunk and sucks it up, gulp, and what\'s left of it is a star. A good dream takes its place, and the sleeper smiles.',
    rows: ds => [{ design: ds.baku, label: 'Clawd,\nasleep', with: [{ design: ds.clawd, start: ['floor', 50] }] },
      { design: ds.baku, label: 'Bit nods off', setup: me => { me.stripNod = true; }, with: [{ design: ds.bit, start: ['floor', 52] }] }],
    run: async (g, w, [other]) => {
      if (g.me.stripNod) return sleepWell([g, other]);
      let up = false;
      const nap = acts.sleep(other, () => up, { minMs: 0, bed: false });
      nap.catch(() => {});
      while (!other.me.sleeping) await wait(100, g);
      await eatDream(g, other.me);
      up = true;
      await nap;
    } },
  { ...ACT, id: 'dream-ride', title: 'The Baku rides on a dream', S: 3, w: 130, h: 70, frames: 12, wrap: 4, start: ['floor', 14], blocks: [[84, 126, 24]], cast: ['baku'],
    about: 'The good dreams it doesn\'t eat. It puffs one out of its trunk, lies down on it and drifts along, stars falling behind; there it gets off and tucks the cloud away again, up its trunk.',
    run: (g, w) => travelTo(blockSpot(0, 104, w), g, 'dreamride') },
  { ...ACT, id: 'dream-pest', title: 'The Baku sends a pest to sleep', w: 60, h: 34, frames: 12, wrap: 4, start: ['floor', 15], cast: ['baku'],
    about: 'A lullaby through its trunk, and the pest nods off. A dark little cloud lifts it off the ground, still asleep, and the Baku sucks it up, cloud and all.',
    run: g => acts.pestFight(g, g.me.anchor, 'bug') },
  { ...ACT, id: 'treasure-ship', title: 'The Baku dreams of a treasure ship', w: 48, h: 44, ms: 14000, frames: 8, wrap: 4, start: ['floor', 24], cast: ['baku'],
    about: 'In Japan a picture of the treasure ship under the pillow at New Year brings a lucky dream, often with the Baku\'s name on its sail to keep the bad ones away. So that\'s what it dreams of itself, on its red cushion.',
    run: g => acts.sleep(g, () => true, { minMs: 11000, bed: false }) },
  { ...ACT, id: 'spare-parts', title: 'The Baku\'s borrowed parts', w: 56, h: 32, frames: 12, wrap: 4, start: ['floor', 20], cast: ['baku'],
    about: 'It was put together from what was left over when the other animals were finished, and now and then the parts remember whose they were: the ox tail moos, the tiger legs creep off with it, the elephant trunk toots.',
    run: g => ability('spareparts').idle(g) },

  // Origami's folds (abilities/folding.js), and what it does as each thing it folds itself into
  // (abilities/refold.js, paperwalk.js, paperplay.js, fortuneteller.js).
  { ...ACT, id: 'origami-folds', title: 'Origami: folding', S: 4, w: 30, h: 26, frames: 16, wrap: 8, start: ['floor', 15], cast: ['origami'],
    about: 'One shape comes undone, fold by fold, until it is a flat sheet, white side up; then its lower half comes up, it is a triangle, and from there it folds itself into the next.',
    rows: ds => [['fox', null], [null, 'frog'], ['frog', 'boat'], ['boat', 'fox']].map(([from, to]) => ({ design: ds.origami, label: `${from || 'crane'} to\n${to || 'crane'}`, setup: me => { me.pose.form = from; me.foldsTo = to || 'crane'; } })),
    run: async g => { await unfold(g, { open: true, ms: FOLD_MS }); await foldUp(g, g.me.foldsTo, { open: true, ms: FOLD_MS }); await wait(300, g); } },
  { ...ACT, id: 'origami-refold', title: 'Origami: what next?', S: 4, w: 44, h: 40, frames: 16, wrap: 8, start: ['floor', 24], cast: ['origami'],
    about: 'As a flat sheet it thinks about what to be next: one idea, then a better one. And beaten, it comes undone and is blown away.',
    rows: ds => ['An idea', 'Beaten'].map(label => ({ design: ds.origami, label, setup: me => { me.isBeaten = label === 'Beaten'; } })),
    run: g => (g.me.isBeaten ? ability('refold').fall(g) : ability('refold').idle(g)) },
  { ...ACT, id: 'origami-walks', title: 'Origami: getting along', S: 3, w: 60, h: 28, frames: 14, wrap: 7, start: ['floor', 14], cast: ['origami'],
    about: 'The crane struts, the frog springs, the boat sails on a bit of water it brings along, and the fox trots.',
    rows: ds => [null, 'frog', 'boat', 'fox'].map(form => ({ design: ds.origami, label: form || 'crane', setup: me => { me.pose.form = form; } })),
    run: (g, w) => travelTo(floorSpot(46, w), g, 'walk') },
  { ...ACT, id: 'origami-plays', title: 'Origami: at play', S: 3, w: 44, h: 50, frames: 18, wrap: 9, start: ['floor', 20], cast: ['origami'],
    about: 'The crane tugs its tail and its wings flap, the frog turns a somersault, the boat rides out a wave, and the fox pounces nose first and gets stuck.',
    rows: ds => [null, 'frog', 'boat', 'fox'].map(form => ({ design: ds.origami, label: form || 'crane', setup: me => { me.pose.form = form; } })),
    run: g => ability('paperplay').idle(g) },
  { ...ACT, id: 'origami-fortune', title: 'Origami tells a fortune', S: 4, w: 72, h: 44, frames: 20, wrap: 5, start: ['floor', 18], cast: ['origami', 'clawd', 'chrome'],
    about: 'Folded into a paper fortune teller it lets a friend pick a color, counts it out, open one way and then the other, and says what it found under the flap.',
    rows: ds => ['clawd', 'chrome'].map(id => ({ design: ds.origami, label: `For\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 60] }] })),
    run: (g, w, [friend]) => fortune([g, friend]) },
  { ...ACT, id: 'origami-jaws', title: 'Origami: paper jaws', S: 3, w: 60, h: 32, frames: 27, wrap: 9, start: ['floor', 14], cast: ['origami'],
    about: 'Its corners fold in, and as a pair of snapping paper jaws it goes at the bug, clack, clack, clack, chews it and spits it out.',
    rows: ds => [{ design: ds.origami, label: 'Snap' }],
    run: g => acts.pestFight(g, g.me.anchor, 'bug') },
  // Mixtape: everything it does it does like a tape (abilities/rewind.js, fastforward.js, playtape.js,
  // tapetangle.js, tapelasso.js, tapecase.js).
  { ...ACT, id: 'mixtape-rewind', title: 'Mixtape: rewind', S: 3, w: 96, h: 62, frames: 30, wrap: 6, start: ['floor', 14], cast: ['cassette'], blocks: [[34, 54, 9], [66, 94, 26]],
    about: 'It hops onto a step and fast-forwards up onto a ledge, a ribbon of its tape streaming out behind. Then the double arrow back lights up, its tape runs out along the way it came, and the whole trip runs backwards, much quicker, as it winds the tape in. Clunk.',
    rows: ds => [{ design: ds.cassette, label: 'There\nand back' }],
    run: async (g, w) => {
      await travelTo(blockSpot(0, 44, w), g, 'hop');
      await travelTo(blockSpot(1, 80, w), g, 'fastforward');
      await wait(400, g);
      await ability('rewind').idle(g);
    } },
  { ...ACT, id: 'mixtape-song', title: 'Mixtape: side A and side B', S: 3, w: 92, h: 40, frames: 20, wrap: 5, start: ['floor', 46], cast: ['cassette', 'clawd', 'chrome'],
    about: 'Side A is for dancing, side B for swaying with your eyes shut. Friends move along where they stand. At the end of the side it turns itself over.',
    rows: ds => ['A', 'B'].map(side => ({ design: ds.cassette, label: `Side ${side}`, setup: me => { if (side === 'B') me.pose.form = 'sideb'; },
      with: [{ design: ds.clawd, start: ['floor', 18] }, { design: ds.chrome, start: ['floor', 74] }] })),
    run: (g, w, friends) => playSong([g, ...friends]) },
  { ...ACT, id: 'mixtape-tangle', title: 'Mixtape: tape everywhere', S: 3, w: 58, h: 40, frames: 24, wrap: 8, start: ['floor', 28], cast: ['cassette'],
    about: 'Its reels jam and its tape spills out, curl after curl. One careful pull doesn\'t help, so it slurps it all back in like spaghetti. Hic.',
    rows: ds => [{ design: ds.cassette, label: 'Oh no' }],
    run: g => ability('tapetangle').idle(g) },
  { ...ACT, id: 'mixtape-lasso', title: 'Mixtape: a loop of tape', S: 3, w: 70, h: 44, frames: 24, wrap: 8, start: ['floor', 18], cast: ['cassette'],
    about: 'It swings a loop of its tape over its head, throws it round the bug, winds it in and spins it off.',
    rows: ds => [{ design: ds.cassette, label: 'Got you' }],
    run: g => acts.pestFight(g, g.me.anchor, 'bug') },
  { ...ACT, id: 'mixtape-case', title: 'Mixtape: asleep in its case', S: 3, w: 58, h: 42, frames: 24, wrap: 8, start: ['floor', 34], cast: ['cassette'],
    about: 'Its song runs down, slower and slower, clunk. The case comes up around it and the lid swings shut. Awake, it steps out and turns over to its other side.',
    rows: ds => [{ design: ds.cassette, label: 'Good\nnight' }],
    run: g => acts.sleep(g, () => true, { minMs: 7000, bed: false }) },
  // Spoti, Disco and Painty: what only they do (abilities/onelongnote.js and the files named in the strips).
  { ...ACT, id: 'spotify-long-note', title: 'Spoti holds a very long note', S: 4, w: 48, h: 56, frames: 24, wrap: 8, start: ['floor', 24], cast: ['spotify'],
    about: 'A microphone, a little tune, a deep breath, and then the one long note. The louder it sings, the higher the level meter lifts it. It looks how it is going down, and down is a long way.',
    rows: ds => [{ design: ds.spotify, label: '' }], run: g => ability('onelongnote').idle(g) },
  { ...ACT, id: 'spotify-groove', title: 'Spoti gets stuck in a groove', S: 4, w: 48, h: 48, frames: 32, wrap: 8, start: ['floor', 22], cast: ['spotify'],
    about: 'A record slides out from behind it, the needle comes down, and it plays itself. The same two notes, the same two notes, the same two notes. It jolts itself loose, and has a hiccup.',
    rows: ds => [{ design: ds.spotify, label: '' }], run: g => ability('onegroove').idle(g) },
  { ...ACT, id: 'spotify-choir', title: 'Spoti conducts the notes', S: 4, w: 48, h: 50, frames: 32, wrap: 8, start: ['floor', 24], cast: ['spotify'],
    about: 'Tap, tap. The left side, the right side, everybody, louder and louder, and cut. Silence. One little note comes in late, and the two beside it move away. All right then: it gets a part of its own, in gold.',
    rows: ds => [{ design: ds.spotify, label: '' }], run: g => ability('notechoir').idle(g) },
  { ...ACT, id: 'spotify-earphones', title: 'Spoti shares its earphones', S: 4, w: 78, h: 42, frames: 35, wrap: 5, start: ['floor', 14], longest: 30000, cast: ['spotify', 'clawd', 'neko'],
    about: 'One for itself, one for a friend, who nods along but not on the beat. Spoti counts it in, and they sway together. At the best bit Spoti jumps, and the cable is not that long. With nobody about, the ground gets the other one, and it dances.',
    rows: ds => [...['clawd', 'neko'].map(id => ({ design: ds.spotify, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 56] }] })), { design: ds.spotify, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? shareEarphones([g, friend]) : ability('sharedbuds').idle(g)) },
  { ...ACT, id: 'discord-typing', title: 'Disco is typing', S: 4, w: 48, h: 46, frames: 40, wrap: 8, start: ['floor', 24], cast: ['discord'],
    about: 'The three dots go up and down, stop, and go again. It takes so long that one of them nods off, and the next one bumps it. The bubble gets bigger and bigger, this will be something really long. Enter.',
    rows: ds => [{ design: ds.discord, label: '' }], run: g => ability('typesforages').idle(g) },
  { ...ACT, id: 'discord-gamepad', title: 'Disco plays itself', S: 4, w: 48, h: 46, frames: 40, wrap: 8, start: ['floor', 24], cast: ['discord'],
    about: 'It takes its face off, and it is a gamepad with the eyes for buttons. Left, it hops to the left. Right, to the right. Both, it jumps. Everything at once, and it is dizzy. The face goes back on. Upside down. Wait.',
    rows: ds => [{ design: ds.discord, label: '' }], run: g => ability('playsitself').idle(g) },
  { ...ACT, id: 'discord-new-role', title: 'Disco gives a friend a new role', S: 4, w: 72, h: 44, frames: 35, wrap: 5, start: ['floor', 14], longest: 30000, cast: ['discord', 'clawd', 'spotify'],
    about: 'The ban hammer! The friend shuts its eyes. It goes all the way back, and comes down as light as a feather: a tap on this side, a tap on that side, a crown, a new color for a while, and confetti. By itself it does the same, with one more for luck.',
    rows: ds => [...['clawd', 'spotify'].map(id => ({ design: ds.discord, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 52] }] })), { design: ds.discord, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? newRole([g, friend]) : ability('newrole').idle(g)) },
  { ...TRAVEL_UP, id: 'discord-dots', title: 'Disco hops along the three dots', w: 120, h: 72, frames: 20, wrap: 4, blocks: [[86, 118, 34]], cast: ['discord'],
    about: 'The three dots come up as when somebody is typing, and it hops from one to the next. The one behind it flies on ahead, so three are enough.',
    rows: ds => [{ design: ds.discord, label: '' }], run: (g, w) => travelTo(blockSpot(0, 102, w), g, 'dothop') },
  { ...TRAVEL_DOWN, id: 'discord-dots-down', title: 'Disco hops down along the three dots', w: 120, h: 72, frames: 20, wrap: 4, blocks: [[2, 30, 44]], cast: ['discord'],
    about: 'The same way down: three dots, each in another color as it lands on it.',
    rows: ds => [{ design: ds.discord, label: '' }], run: (g, w) => travelTo(floorSpot(104, w), g, 'dothop') },
  { ...ACT, id: 'paint-one-gap', title: 'Painty fills in a picture', S: 4, w: 56, h: 32, frames: 48, wrap: 6, start: ['floor', 14], cast: ['paint'],
    about: 'The sun, the roof, lovely. The wall has a gap in its line: the color runs out into the sky, over the edge, down the easel and up Painty, until there is nothing but two eyes. Then it all goes backwards, step by step, and it closes the gap.',
    rows: ds => [{ design: ds.paint, label: '' }], run: g => ability('onegap').idle(g) },
  { ...ACT, id: 'paint-portrait', title: 'Painty paints its own portrait', S: 4, w: 60, h: 34, frames: 42, wrap: 6, start: ['floor', 14], cast: ['paint'],
    about: 'Row by row, with great care, and a golden frame round it. A very good likeness. So good that it blinks, takes out a little brush of its own, and paints Painty a mustache. There is still paint on the brush.',
    rows: ds => [{ design: ds.paint, label: '' }], run: g => ability('paintsback').idle(g) },
  { ...ACT, id: 'paint-borrows', title: 'Painty borrows a color', S: 4, w: 72, h: 36, frames: 40, wrap: 5, start: ['floor', 14], longest: 30000, cast: ['paint', 'clawd', 'discord'],
    about: 'It draws the color out of a friend with a dropper and tries it on. The friend looks at itself, and then at Painty, for quite a while. All right: one drop on its head, and the color runs down it again. By itself it takes the best color it knows, and then notices where that came from.',
    rows: ds => [...['clawd', 'discord'].map(id => ({ design: ds.paint, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 52] }] })), { design: ds.paint, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? borrowed([g, friend]) : ability('pipette').idle(g)) },
  { ...TRAVEL_UP, id: 'paint-door', title: 'Painty paints itself a door', S: 4, w: 96, h: 64, frames: 32, wrap: 4, start: ['floor', 12], blocks: [[56, 94, 26]], cast: ['paint'],
    about: 'It paints a red door, opens it and goes in. Over there a brush pokes out of nothing and paints the way out from the inside: a very small one. Two eyes look out. Rubbed out, painted again, bigger, and out it comes.',
    rows: ds => [{ design: ds.paint, label: '' }], run: (g, w) => travelTo(blockSpot(0, 74, w), g, 'paintdoor') },
  // Almost, a progress bar at 99 % (abilities/percent.js, fillup.js, transfer.js, stuck99.js, timeleft.js, needapush.js, fullatlast.js, lastpercent.js, fillsnore.js).
  { ...ACT, id: 'almost-walk', title: 'Almost fills up as it walks', S: 3, w: 92, h: 30, frames: 14, wrap: 7, start: ['floor', 18], cast: ['almost'],
    about: 'It sets off empty and fills with the way it has come, quickly and then slower and slower. One step before the end it is at 99 %, and stuck, a foot in the air.',
    rows: ds => ['One walk', 'Another'].map(label => ({ design: ds.almost, label })), run: (g, w) => travelTo(floorSpot(74, w), g, 'walk') },
  { ...ACT, id: 'almost-transfer', title: 'Almost sends itself over', S: 3, w: 84, h: 56, frames: 18, wrap: 6, start: ['floor', 18], blocks: [[44, 82, 24]], cast: ['almost'],
    about: 'Piece by piece, tail first, its number counting up over there. At 99 % the last piece still stands at the start. It waits, it looks back, and the last piece comes hopping after.',
    rows: ds => [{ design: ds.almost, label: '' }], run: (g, w) => travelTo(blockSpot(0, 62, w), g, 'transfer') },
  { ...ACT, id: 'almost-nines', title: 'Almost: nine after nine', S: 4, w: 60, h: 36, frames: 18, wrap: 6, start: ['floor', 26], cast: ['almost'],
    about: '99.9 %, 99.99 %, 99.999 %. The sign gets longer with every nine, until it tips over the end and breaks into its nines.',
    rows: ds => [{ design: ds.almost, label: '' }], run: g => ability('stuck99').idle(g) },
  { ...ACT, id: 'almost-timeleft', title: 'Almost: 9000 years left', S: 4, w: 52, h: 42, frames: 18, wrap: 6, start: ['floor', 26], cast: ['almost'],
    about: 'About five minutes. Three seconds! 9000 years. It sits down, and moss, a mushroom and a flower grow on it. Then it shakes them off.',
    rows: ds => [{ design: ds.almost, label: '' }], run: g => ability('timeleft').idle(g) },
  { ...ACT, id: 'almost-push', title: 'Almost gets a push', S: 3, w: 104, h: 40, frames: 24, wrap: 6, start: ['floor', 62], longest: 30000, cast: ['almost', 'clawd', 'gopher'],
    about: 'A friend comes over and pushes, once, twice and with a run-up, and the number moves: 98 %. The friend has never been here. Alone, it jumps, as one does with a ketchup bottle.',
    rows: ds => [...['clawd', 'gopher'].map(id => ({ design: ds.almost, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 14] }] })), { design: ds.almost, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? helped([g, friend]) : ability('needapush').idle(g)) },
  { ...ACT, id: 'almost-hundred', title: 'Almost: 100 %', S: 3, w: 110, h: 44, frames: 24, wrap: 6, start: ['floor', 55], longest: 30000, cast: ['almost', 'clawd', 'bit', 'duck'],
    about: 'Once in a very long while it gets there, and everyone cheers. Then it hears itself say what that was: part 1 of 38.',
    rows: ds => [{ design: ds.almost, label: '', with: [{ design: ds.clawd, start: ['floor', 14] }, { design: ds.bit, start: ['floor', 30] }, { design: ds.duck, start: ['floor', 86] }] }],
    run: (g, w, others) => atLast([g, ...others]) },
  { ...ACT, id: 'almost-attack', title: 'Almost: the last percent', S: 4, w: 70, h: 30, frames: 20, wrap: 5, start: ['floor', 20], cast: ['almost'],
    about: 'It charges to 99 % and is stuck. The bug comes closer and pokes it: 100 %, and everything in it shoots out at once.',
    rows: ds => [{ design: ds.almost, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('lastpercent').attack(g, mite); } } },
  { ...ACT, id: 'almost-sleep', title: 'Almost asleep', S: 4, w: 44, h: 32, frames: 20, wrap: 10, start: ['floor', 20], cast: ['almost'],
    about: 'Its bar fills and empties as it breathes. In, up to 99 %, where the breath catches, and out in one go.',
    rows: ds => [{ design: ds.almost, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9500, bed: false }) },
  // Heinzel, a house gnome who works while nobody looks (abilities/capgone.js, unseenwork.js, capleft.js, nightshift.js, halfasleep.js, daynap.js, onthesly.js, capdive.js, peas.js).
  { ...ACT, id: 'heinzel-work', title: 'Heinzel works while nobody looks', S: 3, w: 84, h: 34, frames: 28, wrap: 7, start: ['floor', 30], cast: ['heinzel'],
    about: 'He sweeps, and he knocks in a nail. Then somebody looks: he is gone, his hammer falls over, and only his cap stands there. After a while it lifts, two eyes look round, and he comes up again.',
    rows: ds => [{ design: ds.heinzel, label: '' }], run: g => ability('unseenwork').idle(g) },
  { ...ACT, id: 'heinzel-pointer', title: 'Heinzel and the pointer', S: 4, w: 56, h: 34, frames: 18, wrap: 6, start: ['floor', 28], cast: ['heinzel'],
    about: 'The pointer comes close, and there is only a cap. It lifts now and then: still there?',
    rows: ds => [{ design: ds.heinzel, label: '' }], run: g => ability('capleft').pointer.play(g, { shown: true }) },
  { ...ACT, id: 'heinzel-night', title: 'Heinzel on the night shift', S: 3, w: 66, h: 50, frames: 28, wrap: 7, start: ['floor', 18], longest: 80000, cast: ['heinzel'],
    about: 'You are away, and he sleeps under his cap, for a moment. Then he builds Cologne Cathedral, stone by stone, and sleeps when it is done. You are back: he is gone.',
    rows: ds => [{ design: ds.heinzel, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 66000, bed: false }) },
  { ...ACT, id: 'heinzel-friend', title: 'Heinzel is nearly caught', S: 3, w: 84, h: 40, frames: 42, wrap: 7, start: ['floor', 26], longest: 45000, cast: ['heinzel', 'clawd', 'gopher'],
    about: 'A friend nods off, and he sweeps. An eye opens: only a cap. The third time he is too slow, and stands there as still as a garden gnome. In the end there is a warm loaf of bread, and a cap. Alone he practises standing still.',
    rows: ds => [...['clawd', 'gopher'].map(id => ({ design: ds.heinzel, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 54] }] })), { design: ds.heinzel, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? caughtOut([g, friend]) : ability('halfasleep').idle(g)) },
  { ...ACT, id: 'heinzel-nap', title: 'Heinzel sleeps by day', S: 4, w: 40, h: 34, frames: 14, wrap: 7, start: ['floor', 20], cast: ['heinzel'],
    about: 'He pulls his cap over his eyes and sleeps until it is time to work.',
    rows: ds => [{ design: ds.heinzel, label: '' }], run: g => ability('daynap').idle(g) },
  { ...ACT, id: 'heinzel-walk', title: 'Heinzel on the sly', S: 3, w: 96, h: 32, frames: 14, wrap: 7, start: ['floor', 12], cast: ['heinzel'],
    about: 'A quick dash, a look round whether anybody noticed, and on he goes.',
    rows: ds => [{ design: ds.heinzel, label: '' }], run: (g, w) => travelTo(floorSpot(84, w), g, 'walk') },
  { ...ACT, id: 'heinzel-dive', title: 'Heinzel goes his own ways', S: 3, w: 74, h: 54, frames: 18, wrap: 6, start: ['floor', 14], blocks: [[40, 72, 22]], cast: ['heinzel'],
    about: 'He pulls the cap down over himself, it turns like a screw and is gone into the ground. Over there a cap comes up.',
    rows: ds => [{ design: ds.heinzel, label: '' }], run: (g, w) => travelTo(blockSpot(0, 56, w), g, 'capdive') },
  { ...ACT, id: 'heinzel-peas', title: 'Heinzel: peas', S: 4, w: 62, h: 32, frames: 20, wrap: 5, start: ['floor', 16], cast: ['heinzel'],
    about: 'A handful of peas on the ground, as in the old story. The bug runs onto them. One rolls back to him, and he hops over it.',
    rows: ds => [{ design: ds.heinzel, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('peas').attack(g, mite); } } },
  // Kratt, a helper made of household tools (abilities/toolpieces.js, stackwork.js, fallapart.js, breadladder.js, loosespoon.js, firetail.js, bucketcatch.js, toolstand.js, dustspointer.js).
  { ...ACT, id: 'kratt-work', title: 'Kratt stacks up its work', S: 3, w: 72, h: 50, frames: 35, wrap: 7, start: ['floor', 36], longest: 30000, cast: ['kratt'],
    about: 'A chest, hay, a cheese, bread, a sack of money: out of its bucket and onto the pile, until there is only the pile. The egg goes on top, very carefully. All of that has to be tidied up now, and it beams.',
    rows: ds => [{ design: ds.kratt, label: '' }], run: g => ability('stackwork').idle(g) },
  { ...ACT, id: 'kratt-pieces', title: 'Kratt without work', S: 4, w: 48, h: 34, frames: 28, wrap: 7, start: ['floor', 24], longest: 30000, cast: ['kratt'],
    about: 'No work. It shakes until it falls to pieces, and puts itself together again: with its broom as hair, standing on its head, or with its head at arm\'s length. Then right.',
    rows: ds => ['Its broom\nas hair', 'On its\nhead', 'At arm\'s\nlength'].map((label, i) => ({ design: ds.kratt, label, setup: me => { wrongTurn.set(me, i); } })), run: g => ability('fallapart').idle(g) },
  { ...ACT, id: 'kratt-ladder', title: 'Kratt and the ladder of bread', S: 3, w: 84, h: 52, frames: 49, wrap: 7, start: ['floor', 42], longest: 45000, cast: ['kratt', 'clawd', 'duck'],
    about: 'A friend who would like some peace gives it a job that cannot be done: a ladder, out of bread. It climbs through every rung of it, tries to understand that, and falls to pieces.',
    rows: ds => [...['clawd', 'duck'].map(id => ({ design: ds.kratt, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 14] }] })), { design: ds.kratt, label: 'Alone' }],
    run: (g, w, [friend]) => impossible([g, friend]) },
  { ...ACT, id: 'kratt-walk', title: 'Kratt loses a spoon', S: 3, w: 110, h: 32, frames: 21, wrap: 7, start: ['floor', 10], cast: ['kratt'],
    about: 'It hurries along, and its ladle comes off. It takes a few more steps, notices, runs back for it and sticks it on again.',
    rows: ds => [{ design: ds.kratt, label: '' }], run: (g, w) => travelTo(floorSpot(98, w), g, 'walk') },
  { ...ACT, id: 'kratt-fire', title: 'Kratt with a tail of fire', S: 3, w: 80, h: 66, frames: 21, wrap: 7, start: ['floor', 14], blocks: [[44, 78, 24]], cast: ['kratt'],
    about: 'The straw of its broom catches fire, and it flies over like a streak of fire, as in the old stories. Then it pats itself out.',
    rows: ds => [{ design: ds.kratt, label: '' }], run: (g, w) => travelTo(blockSpot(0, 60, w), g, 'firetail') },
  { ...ACT, id: 'kratt-bug', title: 'Kratt: the bucket over it', S: 3, w: 70, h: 40, frames: 28, wrap: 7, start: ['floor', 16], cast: ['kratt'],
    about: 'It throws its head over the bug, runs over without it and drums on it. Then it puts it on again, and sees stars.',
    rows: ds => [{ design: ds.kratt, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('bucketcatch').attack(g, mite); } } },
  { ...ACT, id: 'kratt-pointer', title: 'Kratt dusts the pointer', S: 3, w: 80, h: 46, frames: 28, wrap: 7, start: ['floor', 22], cast: ['kratt'],
    about: 'No orders? Then it takes the broom out from under itself and dusts the pointer until it gleams.',
    rows: ds => [{ design: ds.kratt, label: '' }], run: async (g, w) => { pretendPointer(g, w).catch(() => {}); await playWithPointer(g, { shown: true }); } },
  { ...ACT, id: 'kratt-sleep', title: 'Kratt, put away', S: 4, w: 40, h: 36, frames: 21, wrap: 7, start: ['floor', 20], cast: ['kratt'],
    about: 'Its work done, it puts itself away: a bucket with tools in it. Now and then a light comes on and looks for work.',
    rows: ds => [{ design: ds.kratt, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 12500, bed: false }) },
  // Lull, a lamp full of slow wax (abilities/waxblobs.js, waxwork.js, waxslosh.js, waxlift.js, waxstare.js, waxcool.js, eyesapart.js, waxportrait.js, lookintoit.js).
  { ...ACT, id: 'lull-drift', title: 'Lull at rest', S: 4, w: 32, h: 26, frames: 16, wrap: 8, start: ['floor', 16], cast: ['lull'],
    about: 'What its wax does all day: small blobs rise, run into the big one with its face on it, and part again.',
    rows: ds => [{ design: ds.lull, label: '' }], run: g => wait(9600, g) },
  { ...ACT, id: 'lull-walk', title: 'Lull walks', S: 3, w: 76, h: 28, frames: 16, wrap: 8, start: ['floor', 16], cast: ['lull'],
    about: 'Small, level steps, and still it slops. When it stops, the wax goes on for a bit.',
    rows: ds => [{ design: ds.lull, label: '' }], run: (g, w) => travelTo(floorSpot(58, w), g, 'walk') },
  { ...ACT, id: 'lull-lift', title: 'Lull rises as its wax does', S: 3, w: 84, h: 66, frames: 18, wrap: 6, start: ['floor', 16], blocks: [[44, 82, 22]], cast: ['lull'],
    about: 'Its wax gets warm and gathers at the top, and up goes the lamp. The wax cools and sinks, and down it comes.',
    rows: ds => [{ design: ds.lull, label: '' }], run: (g, w) => travelTo(blockSpot(0, 62, w), g, 'waxlift') },
  { ...ACT, id: 'lull-eyes', title: 'Lull: where is the other eye?', S: 4, w: 32, h: 28, frames: 24, wrap: 8, start: ['floor', 16], cast: ['lull'],
    about: 'Its face comes apart, one eye up, one eye down, and they look for each other, the wrong way first.',
    rows: ds => [{ design: ds.lull, label: '' }], run: g => ability('eyesapart').idle(g) },
  { ...ACT, id: 'lull-portrait', title: 'Lull: made of wax', S: 4, w: 58, h: 30, frames: 21, wrap: 7, start: ['floor', 16], longest: 30000, cast: ['lull', 'duck', 'gopher', 'cat'],
    about: 'It makes whoever stands there out of wax. Then they melt. Alone it makes a lamp in the lamp.',
    rows: ds => [...['duck', 'gopher', 'cat'].map(id => ({ design: ds.lull, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 40] }] })), { design: ds.lull, label: 'Alone' }],
    run: (g, w, [friend]) => portrait(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'lull-watch', title: 'Lull: they looked too long', S: 3, w: 100, h: 34, frames: 24, wrap: 6, start: ['floor', 50], longest: 40000, cast: ['lull', 'clawd', 'gopher'],
    about: 'Up go all the eyes, down go all the eyes, and one after the other they fall asleep, Lull too. Until a bubble pops.',
    rows: ds => [{ design: ds.lull, label: '', with: [{ design: ds.clawd, start: ['floor', 12] }, { design: ds.gopher, start: ['floor', 88] }] }, { design: ds.lull, label: 'Alone' }],
    run: (g, w, friends) => watching([g, ...friends]) },
  { ...ACT, id: 'lull-stare', title: 'Lull puts a bug to sleep', S: 4, w: 66, h: 30, frames: 20, wrap: 5, start: ['floor', 16], cast: ['lull'],
    about: 'Spots of its light drift over the bug, up and down, until it falls over asleep. It nearly works on Lull, too.',
    rows: ds => [{ design: ds.lull, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('waxstare').attack(g, mite); } } },
  { ...ACT, id: 'lull-sleep', title: 'Lull cools down', S: 4, w: 34, h: 32, frames: 20, wrap: 10, start: ['floor', 16], cast: ['lull'],
    about: 'Its light goes out and everything sinks. Now and then a dream comes loose. Then the light flickers on.',
    rows: ds => [{ design: ds.lull, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 14000, bed: false }) },
  // Trickle, an hourglass (abilities/runningsand.js, endoverend.js, sandstream.js, quicksand.js, timeoff.js, runsout.js, stuckgrain.js, earlyforonce.js, grainbygrain.js).
  { ...ACT, id: 'hourglass-walk', title: 'Trickle walks', S: 3, w: 84, h: 28, frames: 20, wrap: 5, start: ['floor', 12], cast: ['hourglass'],
    about: 'Over its own edge, flat on its side and up on its head. Its face slips through the neck and is on top again, and so is the sand.',
    rows: ds => [{ design: ds.hourglass, label: '' }], run: (g, w) => travelTo(floorSpot(70, w), g, 'walk') },
  { ...ACT, id: 'hourglass-stream', title: 'Trickle runs off, upward', S: 3, w: 84, h: 66, frames: 20, wrap: 5, start: ['floor', 16], blocks: [[44, 82, 22]], cast: ['hourglass'],
    about: 'Its lid comes apart first, and all of it goes up as a thin stream of sand. Up there it runs in again, from the bottom up.',
    rows: ds => [{ design: ds.hourglass, label: '' }], run: (g, w) => travelTo(blockSpot(0, 62, w), g, 'sandstream') },
  { ...ACT, id: 'hourglass-runsout', title: "Trickle's sand runs out", S: 4, w: 62, h: 46, frames: 30, wrap: 6, start: ['floor', 34], longest: 30000, cast: ['hourglass', 'bit'],
    about: 'Time flies, until the last grain is through. Then it hangs there, and the ball too. A friend turns it over, and all of it goes backwards.',
    rows: ds => [{ design: ds.hourglass, label: `With\n${ds.bit.name}`, with: [{ design: ds.bit, start: ['floor', 9] }] }, { design: ds.hourglass, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? turned([g, friend]) : ability('runsout').idle(g)) },
  { ...ACT, id: 'hourglass-stuck', title: 'Trickle: one grain too big', S: 5, w: 24, h: 26, frames: 30, wrap: 10, start: ['floor', 12], longest: 30000, cast: ['hourglass'],
    about: 'It knocks, it shakes, it goes and has a look, it pushes. Pop. And then there is a purple one.',
    rows: ds => [{ design: ds.hourglass, label: '' }], run: g => ability('stuckgrain').idle(g) },
  { ...ACT, id: 'hourglass-early', title: 'Early for once', S: 3, w: 104, h: 42, frames: 40, wrap: 5, start: ['floor', 14], longest: 40000, cast: ['hourglass', 'white-rabbit'],
    about: 'He is late, and off he runs. It turns over, and he runs all the way back. Now he has time, and no idea what one does with it. Without him there is a leaf.',
    rows: ds => [{ design: ds.hourglass, label: `With\n${ds['white-rabbit'].name}`, with: [{ design: ds['white-rabbit'], start: ['floor', 36] }] }, { design: ds.hourglass, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? early([g, friend]) : ability('earlyforonce').idle(g)) },
  { ...ACT, id: 'hourglass-grains', title: 'Trickle watches the last grains', S: 5, w: 24, h: 26, frames: 30, wrap: 10, start: ['floor', 12], longest: 30000, cast: ['hourglass'],
    about: 'Each has a color of its own and runs down over the last one. The last of them waits until it shuts its eyes.',
    rows: ds => [{ design: ds.hourglass, label: '' }], run: g => ability('grainbygrain').idle(g) },
  { ...ACT, id: 'hourglass-bug', title: 'Trickle puts a bug in order', S: 4, w: 66, h: 42, frames: 28, wrap: 7, start: ['floor', 16], longest: 30000, cast: ['hourglass'],
    about: 'It comes down over the bug and turns itself over. The bug sinks in the sand, and out of the neck it comes sorted by color.',
    rows: ds => [{ design: ds.hourglass, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('quicksand').attack(g, mite); } } },
  { ...ACT, id: 'hourglass-sleep', title: 'Trickle takes time off', S: 4, w: 34, h: 38, frames: 20, wrap: 10, start: ['floor', 17], cast: ['hourglass'],
    about: 'On its side the sand lies still, so no time goes by, and the z’s stay where they are. When it gets up they go on.',
    rows: ds => [{ design: ds.hourglass, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9000, bed: false }) },
  // Clawd, who wants to help with all its heart (abilities/noodling.js, headfull.js, littlehelpers.js, todosteps.js, mayi.js).
  { ...ACT, id: 'clawd-noodling', title: 'Clawd thinks very, very hard', S: 4, w: 46, h: 38, frames: 40, wrap: 10, start: ['floor', 23], longest: 40000, cast: ['clawd'],
    about: 'Its body does what the word over its head says. Then it has it: one tiny step to the side, and one back. Now and then it takes all its colors to get there.',
    rows: ds => [['Three words', 0, 3], ['Three more', 3, 6], ['A big\nthought', 0, 1]].map(([label, from, to]) => ({ design: ds.clawd, label, setup: me => { me.words = [from, to]; } })),
    run: g => thinking(g, { words: THINKING.slice(...g.me.words), big: g.me.words[1] === 1 }) },
  { ...ACT, id: 'clawd-headfull', title: 'Clawd has its head full', S: 4, w: 46, h: 38, frames: 40, wrap: 10, start: ['floor', 23], longest: 40000, cast: ['clawd'],
    about: 'It wants to remember a key. But there is so much else to remember. It squeezes itself small, and what was it about?',
    rows: ds => [{ design: ds.clawd, label: '' }], run: g => ability('headfull').idle(g) },
  { ...ACT, id: 'clawd-list', title: 'Clawd works its way up its list', S: 3, w: 100, h: 84, frames: 28, wrap: 7, start: ['floor', 16], blocks: [[62, 98, 32]], cast: ['clawd'],
    about: 'A to-do list through the air, every line a step. Then one more line pops up.',
    rows: ds => [{ design: ds.clawd, label: '' }], run: (g, w) => travelTo(blockSpot(0, 80, w), g, 'todosteps') },
  { ...ACT, id: 'clawd-little-ones', title: 'Clawd sends out the little ones', S: 4, w: 78, h: 38, frames: 48, wrap: 8, start: ['floor', 26], longest: 40000, cast: ['clawd', 'gopher'],
    about: 'It wants a star. They bring a starfish, a fried egg, and a friend. With nobody about: one more little one, and nobody knows that one.',
    rows: ds => [{ design: ds.clawd, label: `With\n${ds.gopher.name}`, with: [{ design: ds.gopher, start: ['floor', 66] }] }, { design: ds.clawd, label: 'Alone' }],
    run: (g, w, [friend]) => sentOut(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'clawd-may-i', title: 'Clawd asks first', S: 4, w: 56, h: 40, frames: 40, wrap: 10, start: ['floor', 12], longest: 40000, cast: ['clawd', 'gopher'],
    about: 'May it hop? It may. May it stop? With nobody about it waits very politely, until a small hop gets out.',
    rows: ds => [{ design: ds.clawd, label: `With\n${ds.gopher.name}`, with: [{ design: ds.gopher, start: ['floor', 40] }] }, { design: ds.clawd, label: 'Alone' }],
    run: (g, w, [friend]) => asking(friend ? [g, friend] : [g]) },
  // Chromie, curious about everything at once (abilities/chromeparts.js, toomanytabs.js, nobodyatall.js, guessload.js, skipstone.js, closetab.js).
  { ...ACT, id: 'chrome-tabs', title: 'Chromie opens one more tab', S: 4, w: 46, h: 36, frames: 40, wrap: 10, start: ['floor', 23], longest: 40000, cast: ['chrome'],
    about: 'One of them plays music. It finds it, presses the cross, and all the others go. So it dances, and opens one more.',
    rows: ds => [{ design: ds.chrome, label: '' }], run: g => ability('toomanytabs').idle(g) },
  { ...ACT, id: 'chrome-nobody', title: 'Chromie is nobody at all', S: 4, w: 56, h: 36, frames: 40, wrap: 10, start: ['floor', 14], longest: 40000, cast: ['chrome', 'gopher'],
    about: 'On with the hat: gone. Off with it: there it is! A friend falls for it every time. A small bird does not.',
    rows: ds => [{ design: ds.chrome, label: `With\n${ds.gopher.name}`, with: [{ design: ds.gopher, start: ['floor', 40] }] }, { design: ds.chrome, label: 'Alone' }],
    run: (g, w, [friend]) => peekaboo(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'chrome-guess', title: 'Chromie guesses what is loading', S: 4, w: 56, h: 36, frames: 30, wrap: 10, start: ['floor', 14], longest: 40000, cast: ['chrome', 'gopher'],
    about: 'Four big squares, then smaller ones. They are made from somebody who is there, or from itself. Its ring turns while it waits.',
    rows: ds => [{ design: ds.chrome, label: `With\n${ds.gopher.name}`, with: [{ design: ds.gopher, start: ['floor', 48] }] }, { design: ds.chrome, label: 'Alone' }],
    run: g => ability('guessload').idle(g) },
  { ...ACT, id: 'chrome-skip', title: 'Chromie skips across like a flat stone', S: 3, w: 104, h: 60, frames: 24, wrap: 6, start: ['floor', 14], blocks: [[72, 102, 22]], cast: ['chrome'],
    about: 'Rings spread over the air wherever it touches, in its four colors, and the last skips are tiny.',
    rows: ds => [{ design: ds.chrome, label: '' }], run: (g, w) => travelTo(blockSpot(0, 87, w), g, 'skipstone') },
  { ...ACT, id: 'chrome-close', title: 'Chromie closes the tab', S: 4, w: 62, h: 34, frames: 20, wrap: 5, start: ['floor', 16], cast: ['chrome'],
    about: 'It comes down over the pest. Chromie jumps up to the little cross and pushes it, and the tab folds up to a line and a dot.',
    rows: ds => [{ design: ds.chrome, label: 'A bug', setup: me => { me.pest = 'bug'; } }, { design: ds.chrome, label: 'A glitch', setup: me => { me.pest = 'glitch'; } }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, g.me.pest); if (mite) { await pestAppears(g, mite); await ability('closetab').attack(g, mite); } } },
  // Matryoshka, a doll with three smaller ones inside (abilities/dolls.js, lidwalk.js, leapin.js, nestopen.js, playwooden.js, findpip.js, lidtrap.js, foursnores.js).
  { ...ACT, id: 'matryoshka-open', title: 'Matryoshka: who is inside?', S: 4, w: 66, h: 58, frames: 48, wrap: 8, start: ['floor', 12], longest: 40000, cast: ['matryoshka'],
    about: 'One out of the other they come, down to Pip, and climb back in. Pip was looking the other way, so all the lids go up again.',
    rows: ds => [{ design: ds.matryoshka, label: '' }], run: g => ability('nestopen').idle(g) },
  { ...ACT, id: 'matryoshka-narrow', title: 'Matryoshka: no room for a row', S: 4, w: 40, h: 60, frames: 16, wrap: 8, start: [0, 20], blocks: [[6, 34, 4]], longest: 40000, cast: ['matryoshka'],
    about: 'Where there is no room, all the lids go up at once and Pip has a look round from up there.',
    rows: ds => [{ design: ds.matryoshka, label: '' }], run: g => ability('nestopen').idle(g) },
  { ...ACT, id: 'matryoshka-wooden', title: 'Matryoshka: only made of wood', S: 4, w: 66, h: 52, frames: 56, wrap: 8, start: ['floor', 12], longest: 40000, cast: ['matryoshka'],
    about: 'Behind its back they play. When it looks round they are wooden dolls, however they happen to stand.',
    rows: ds => [{ design: ds.matryoshka, label: '' }], run: g => ability('playwooden').idle(g) },
  { ...ACT, id: 'matryoshka-pip', title: 'Matryoshka: where is Pip?', S: 4, w: 66, h: 48, frames: 32, wrap: 8, start: ['floor', 16], longest: 40000, cast: ['matryoshka', 'clawd'],
    about: 'Pip slips out and stands on a friend, as still as a hat. Alone, Pip stands on its own head, and it looks everywhere but there.',
    rows: ds => [{ design: ds.matryoshka, label: `With\n${ds.clawd.name}`, with: [{ design: ds.clawd, start: ['floor', 42] }] }, { design: ds.matryoshka, label: 'Alone' }],
    run: (g, w, [friend]) => lookingFor(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'matryoshka-walk', title: 'Matryoshka walks in halves', S: 4, w: 50, h: 28, frames: 24, wrap: 8, start: ['floor', 12], cast: ['matryoshka'],
    about: 'First the lid goes up, then the rest jumps after it. The one inside comes along.',
    rows: ds => [{ design: ds.matryoshka, label: '' }], run: (g, w) => travelTo(floorSpot(38, w), g, 'walk') },
  { ...ACT, id: 'matryoshka-leap', title: 'Matryoshka goes first', S: 3, w: 100, h: 76, frames: 28, wrap: 7, start: ['floor', 30], blocks: [[62, 98, 22]], cast: ['matryoshka'],
    about: 'It jumps over there alone and opens, and the small ones jump after it, right into it. Pip needs a moment longer.',
    rows: ds => [{ design: ds.matryoshka, label: '' }], run: (g, w) => travelTo(blockSpot(0, 80, w), g, 'leapin') },
  { ...ACT, id: 'matryoshka-trap', title: 'Matryoshka claps its lid over a bug', S: 4, w: 66, h: 40, frames: 20, wrap: 5, start: ['floor', 16], cast: ['matryoshka'],
    about: 'Its lid flies over and comes down on the bug. The one inside looks after it.',
    rows: ds => [{ design: ds.matryoshka, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('lidtrap').attack(g, mite); } } },
  { ...ACT, id: 'matryoshka-sleep', title: 'Matryoshka snores four times', S: 4, w: 34, h: 40, frames: 20, wrap: 10, start: ['floor', 16], cast: ['matryoshka'],
    about: 'The big one snores, then the one inside, then the next, and then, tiny, Pip.',
    rows: ds => [{ design: ds.matryoshka, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 8000, bed: false }) },
  // Clack, a disk with a shutter and a label for a face (abilities/diskparts.js, savepoint.js, clickclack.js, finalfinal.js, driveslot.js, bindit.js, writeprotect.js).
  { ...ACT, id: 'floppy-save', title: 'Clack: saved', S: 4, w: 78, h: 30, frames: 40, wrap: 8, start: ['floor', 14], longest: 40000, cast: ['floppy', 'gopher'],
    about: 'It saves a friend where they stand. They walk off, and it loads them. And again. Then they take the last step back themselves.',
    rows: ds => [{ design: ds.floppy, label: `With\n${ds.gopher.name}`, with: [{ design: ds.gopher, start: ['floor', 38] }] }],
    run: (g, w, [friend]) => saved([g, friend]) },
  { ...ACT, id: 'floppy-try', title: 'Clack saves first', S: 4, w: 50, h: 40, frames: 32, wrap: 8, start: ['floor', 14], longest: 40000, cast: ['floppy'],
    about: 'Before it tries a jump with a turn, it saves itself. It lands on its side, loads, and tries again.',
    rows: ds => [{ design: ds.floppy, label: '' }], run: g => ability('savepoint').idle(g) },
  { ...ACT, id: 'floppy-click', title: 'Clack: click, clack', S: 4, w: 70, h: 40, frames: 40, wrap: 8, start: ['floor', 16], longest: 40000, cast: ['floppy'],
    about: 'It cannot leave its shutter alone, until the shutter flies off. It fetches it and puts it on, on its head to begin with.',
    rows: ds => [{ design: ds.floppy, label: '' }], run: g => ability('clickclack').idle(g) },
  { ...ACT, id: 'floppy-final', title: 'Clack: final', S: 4, w: 46, h: 34, frames: 40, wrap: 10, start: ['floor', 23], longest: 40000, cast: ['floppy'],
    about: 'It saves a page: final. One more little thing: final 2. And so on.',
    rows: ds => [{ design: ds.floppy, label: '' }], run: g => ability('finalfinal').idle(g) },
  { ...ACT, id: 'floppy-drive', title: 'Clack goes by drive', S: 3, w: 84, h: 62, frames: 24, wrap: 6, start: ['floor', 16], blocks: [[44, 82, 22]], cast: ['floppy'],
    about: 'Into one drive, clunk, and out of another one over there, like a slice of toast.',
    rows: ds => [{ design: ds.floppy, label: '' }], run: (g, w) => travelTo(blockSpot(0, 62, w), g, 'driveslot') },
  { ...ACT, id: 'floppy-delete', title: 'Clack takes in a bug', S: 4, w: 66, h: 34, frames: 24, wrap: 6, start: ['floor', 16], cast: ['floppy'],
    about: 'It pulls the bug in, in little squares, thinks about it, and deletes it.',
    rows: ds => [{ design: ds.floppy, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('bindit').attack(g, mite); } } },
  { ...ACT, id: 'floppy-sleep', title: 'Clack sleeps write-protected', S: 4, w: 34, h: 30, frames: 20, wrap: 10, start: ['floor', 16], cast: ['floppy'],
    about: 'The tab in its corner slides over. Its shutter opens as it breathes in and falls shut as it breathes out.',
    rows: ds => [{ design: ds.floppy, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9000, bed: false }) },
  // Termi, a terminal: what it types there happens (abilities/commandline.js, typeaway.js, cursorloose.js, pipeworks.js, lettertrain.js, remotecontrol.js).
  { ...ACT, id: 'terminal-type', title: 'Termi types it, and it happens', S: 4, w: 40, h: 34, frames: 32, wrap: 8, start: ['floor', 20], longest: 30000, cast: ['terminal'],
    about: 'Hop 2: two hops. The same again, and the zero sticks. So it hops, and the number counts down, until it thinks of ^C.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: g => ability('typeaway').idle(g) },
  { ...ACT, id: 'terminal-cursor', title: 'Termi: its cursor gets away', S: 4, w: 48, h: 30, frames: 48, wrap: 8, start: ['floor', 16], longest: 30000, cast: ['terminal'],
    about: 'It blinks, and it is off whenever Termi pounces. So Termi nods along until it knows when.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: g => ability('cursorloose').idle(g) },
  { ...ACT, id: 'terminal-cursor-narrow', title: 'Termi: where is its cursor?', S: 4, w: 32, h: 30, frames: 32, wrap: 8, start: [0, 16], blocks: [[7, 25, 4]], longest: 30000, cast: ['terminal'],
    about: 'Where there is no room, it hops onto its head, and Termi looks everywhere but there.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: g => ability('cursorloose').idle(g) },
  { ...ACT, id: 'terminal-pipe', title: 'Termi goes through a pipe', S: 4, w: 54, h: 36, frames: 56, wrap: 8, start: ['floor', 14], longest: 40000, cast: ['terminal'],
    about: 'What comes out behind it: all its pixels in order, then Termi from the bottom up, then a cat.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: g => ability('pipeworks').idle(g) },
  { ...ACT, id: 'terminal-pipe-narrow', title: 'Termi and a pipe, where there is no room', S: 4, w: 32, h: 36, frames: 40, wrap: 10, start: [0, 16], blocks: [[7, 25, 4]], longest: 40000, cast: ['terminal'],
    about: 'The pipe goes over it instead.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: g => ability('pipeworks').idle(g) },
  { ...ACT, id: 'terminal-train', title: 'Termi takes the letter train', S: 4, w: 110, h: 72, frames: 28, wrap: 4, start: ['floor', 14], blocks: [[72, 108, 34]], cast: ['terminal'],
    about: 'SL is not quite what it meant. So it goes by steam train, and the train falls into its letters over there.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: (g, w) => travelTo(blockSpot(0, 90, w), g, 'lettertrain') },
  { ...ACT, id: 'terminal-train-steep', title: 'The letter train, where it is steep', S: 3, w: 110, h: 90, frames: 20, wrap: 5, start: ['floor', 20], blocks: [[4, 36, 60]], cast: ['terminal'],
    about: 'Up where one long curve would be too steep, it goes out to the side and backwards from there.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: (g, w) => travelTo(blockSpot(0, 20, w), g, 'lettertrain') },
  { ...ACT, id: 'terminal-train-down', title: 'The letter train goes down', S: 4, w: 110, h: 72, frames: 20, wrap: 4, start: [0, 92], blocks: [[72, 108, 34]], cast: ['terminal'],
    about: 'Down and to the left.',
    rows: ds => [{ design: ds.terminal, label: '' }], run: (g, w) => travelTo(floorSpot(16, w), g, 'lettertrain') },
  { ...ACT, id: 'terminal-remote', title: 'Termi types what a friend does', S: 4, w: 72, h: 40, frames: 36, wrap: 6, start: ['floor', 16], longest: 40000, cast: ['terminal', 'clawd', 'duck'],
    about: 'They hop, they spin, and it was not Termi. Then they come over and type something themselves.',
    rows: ds => ['clawd', 'duck'].map(id => ({ design: ds.terminal, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 52] }] })),
    run: (g, w, [friend]) => remote([g, friend]) },
  // Foldi, a folder with room for everything (abilities/folderparts.js, bottomless.js, secondcopy.js, filefriend.js, zipparcel.js, filedunder.js).
  { ...ACT, id: 'explorer-deep', title: 'Foldi looks for something', S: 4, w: 40, h: 46, frames: 40, wrap: 8, start: ['floor', 20], longest: 40000, cast: ['explorer'],
    about: 'A lamp, a ladder, a giraffe. And right at the bottom an old photo: that is Foldi, when it was young.',
    rows: ds => [{ design: ds.explorer, label: '' }], run: g => ability('bottomless').idle(g) },
  { ...ACT, id: 'explorer-copy', title: 'Foldi and Foldi (2)', S: 4, w: 48, h: 32, frames: 48, wrap: 8, start: ['floor', 14], longest: 40000, cast: ['explorer'],
    about: 'It makes a copy of itself, and there is a label on it. Nobody wants the label.',
    rows: ds => [{ design: ds.explorer, label: '' }], run: g => ability('secondcopy').idle(g) },
  { ...ACT, id: 'explorer-copy-narrow', title: 'Foldi (2), where there is no room', S: 4, w: 34, h: 38, frames: 40, wrap: 10, start: [0, 17], blocks: [[8, 26, 4]], longest: 40000, cast: ['explorer'],
    about: 'The copy stands on its head.',
    rows: ds => [{ design: ds.explorer, label: '' }], run: g => ability('secondcopy').idle(g) },
  { ...ACT, id: 'explorer-filed', title: 'Foldi files a friend away', S: 4, w: 58, h: 36, frames: 40, wrap: 8, start: ['floor', 14], longest: 40000, cast: ['explorer', 'clawd', 'gopher'],
    about: 'In they go, under their letter. It bumps. Out they come with a lampshade on. Alone it tidies itself away.',
    rows: ds => [...['clawd', 'gopher'].map(id => ({ design: ds.explorer, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 42] }] })), { design: ds.explorer, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? filed([g, friend]) : ability('filefriend').idle(g)) },
  { ...ACT, id: 'explorer-zip', title: 'Foldi zips itself up', S: 4, w: 84, h: 64, frames: 30, wrap: 5, start: ['floor', 12], blocks: [[46, 82, 22]], cast: ['explorer'],
    about: 'Zipped up small and tight it shoots over there, lands as heavy as ever, and bursts open.',
    rows: ds => [{ design: ds.explorer, label: '' }], run: (g, w) => travelTo(blockSpot(0, 66, w), g, 'zipparcel') },
  { ...ACT, id: 'explorer-sky', title: 'Foldi goes through the sky', S: 2, w: 150, h: 72, frames: 16, wrap: 4, start: ['floor', 16], blocks: [[114, 148, 18]], cast: ['explorer'],
    about: 'Who opens windows all day knows that there is a sky behind them.',
    rows: ds => [{ design: ds.explorer, label: '' }], run: (g, w) => travelTo(blockSpot(0, 131, w), g, 'windowsky') },
  { ...ACT, id: 'explorer-bug', title: 'Foldi files a bug', S: 4, w: 60, h: 34, frames: 30, wrap: 6, start: ['floor', 16], cast: ['explorer'],
    about: 'Under A? No. Under B.',
    rows: ds => [{ design: ds.explorer, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('filedunder').attack(g, mite); } } },
  { ...ACT, id: 'explorer-duel', title: 'Foldi files another companion', S: 3, w: 70, h: 40, frames: 21, wrap: 7, start: ['floor', 16], longest: 20000, cast: ['explorer', 'clawd', 'gopher'],
    about: 'In a duel they come back out, with a B on.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds.explorer, label: `On\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 36] }] })),
    run: (g, w, [foe]) => fights.attackOnce(g, foe, { area: pictureOf(w), ledges: () => [FLOOR] }) },
  // Ticki, an alarm clock that knows what time it is (abilities/clockhands.js, tentoten.js, windup.js, latecuckoo.js, stopwatch.js, beforeitleft.js).
  { ...ACT, id: 'clock-face', title: 'Ticki makes a friendly face', S: 5, w: 26, h: 26, frames: 24, wrap: 8, start: ['floor', 13], cast: ['clock'],
    about: 'A quarter past nine, twenty past eight, and ten past ten, for as long as it can. At ten past ten itself it just beams.',
    rows: ds => [{ design: ds.clock, label: 'At half\npast four', setup: me => { ahead.set(me, 6.35 * HOUR); realTime(me); } }, { design: ds.clock, label: 'At ten\npast ten' }], run: g => ability('tentoten').idle(g) },
  { ...ACT, id: 'clock-key', title: 'Ticki winds itself up', S: 4, w: 58, h: 26, frames: 48, wrap: 8, start: ['floor', 28], cast: ['clock'],
    about: 'One turn too many: off it goes, and it runs down with one foot in the air, until it taps its own bell.',
    rows: ds => [{ design: ds.clock, label: '' }], run: g => ability('windup').idle(g) },
  { ...ACT, id: 'clock-key-narrow', title: 'Ticki winds itself up on a small window', S: 4, w: 40, h: 30, frames: 24, wrap: 8, start: [0, 20], blocks: [[12, 28, 4]], cast: ['clock'],
    about: 'No room to run: on the spot.',
    rows: ds => [{ design: ds.clock, label: '' }], run: g => ability('windup').idle(g) },
  { ...ACT, id: 'clock-cuckoo', title: 'Its cuckoo is late', S: 5, w: 54, h: 38, frames: 48, wrap: 6, start: ['floor', 20], longest: 30000, cast: ['clock'],
    about: 'Nobody on the spring. Then it comes flying in from outside, with its bag. The doors shut on its tail.',
    rows: ds => [{ design: ds.clock, label: '' }], run: g => ability('latecuckoo').idle(g) },
  { ...ACT, id: 'clock-cuckoo-narrow', title: 'Its cuckoo is late, on a small window', S: 4, w: 40, h: 36, frames: 24, wrap: 8, start: [0, 20], blocks: [[11, 29, 6]], longest: 30000, cast: ['clock'],
    about: 'A shorter spring, over its own edge.',
    rows: ds => [{ design: ds.clock, label: '' }], run: g => ability('latecuckoo').idle(g) },
  { ...ACT, id: 'clock-still', title: 'Ticki stops time', S: 4, w: 66, h: 34, frames: 40, wrap: 7, start: ['floor', 14], longest: 40000, cast: ['clock', 'clawd', 'gopher'],
    about: 'A friend hangs in the air. It goes and turns them upside down, and then it was not Ticki.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds.clock, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 46] }] })),
    run: (g, w, [friend]) => halted([g, friend]) },
  { ...ACT, id: 'clock-still-alone', title: 'Ticki stops time by itself', S: 5, w: 34, h: 36, frames: 40, wrap: 8, start: ['floor', 17], longest: 40000, cast: ['clock'],
    about: 'In the middle of its own hop. Now it hangs up there and cannot reach the button.',
    rows: ds => [{ design: ds.clock, label: '' }], run: g => ability('stopwatch').idle(g) },
  { ...ACT, id: 'clock-before', title: 'Ticki arrives before it leaves', S: 4, w: 84, h: 50, frames: 36, wrap: 6, start: ['floor', 14], blocks: [[50, 82, 20]], cast: ['clock'],
    about: 'There is a second one over there already, waving. Then it goes, and remembers that it has not waved yet.',
    rows: ds => [{ design: ds.clock, label: '' }], run: (g, w) => travelTo(blockSpot(0, 66, w), g, 'beforeitleft') },
  { ...TRAVEL_UP, id: 'travel-up', own: true, title: 'Travel up', about: 'Up onto something far: its own way, or the jetpack.', run: (g, w) => travelTo(blockSpot(0, 33, w), g, preferredWay(g.me, 'up')) },
  { ...TRAVEL_DOWN, id: 'travel-down', own: true, title: 'Travel down', about: 'Down from something high: its own way, or the parachute.', run: (g, w) => travelTo(floorSpot(44, w), g, preferredWay(g.me, 'down')) },
  // Coo, a city pigeon (abilities/headbob.js, metroline.js, crumbs.js, cooing.js, nothingthere.js, fromabove.js, fluffup.js).
  { ...ACT, id: 'pigeon-bread', title: 'Coo and a friend with a roll', S: 3, w: 150, h: 54, frames: 30, wrap: 5, start: ['floor', 100], cast: ['pigeon', 'clawd', 'gopher'],
    about: 'She stares until the friend drops a crumb. That is the mistake: down come the others. The friend lets go of the roll, it is gone, and then nothing at all sends every one of them up in the air.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds.pigeon, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 72] }] })),
    run: (g, w, [friend]) => breadLine([g, friend]) },
  { ...ACT, id: 'pigeon-coo', title: 'Coo bows to a friend', S: 4, w: 72, h: 52, frames: 24, wrap: 6, start: ['floor', 14], cast: ['pigeon', 'clawd', 'gopher'],
    about: 'Her neck puffed out and shimmering in every color, she bows, coos and turns round. In the end the friend bows back, to be polite, and nobody has ever done that.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds.pigeon, label: `To\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 48] }] })),
    run: (g, w, [friend]) => courting([g, friend]) },
  { ...ACT, id: 'pigeon-metro', title: 'Coo takes the metro', S: 3, w: 130, h: 76, frames: 18, wrap: 6, start: ['floor', 20], blocks: [[70, 128, 36]], cast: ['pigeon'],
    about: 'A line draws itself across the screen as on the map, the carriage rolls in, and she looks out of the window all the way. On a longer trip it stops in the middle, where she looks out and decides that this is not it.',
    rows: ds => [{ design: ds.pigeon, label: '' }], run: (g, w) => travelTo(blockSpot(0, 100, w), g, 'metroline') },
  { ...ACT, id: 'pigeon-steps', title: 'Coo walks', S: 5, w: 44, h: 26, frames: 16, wrap: 8, ms: 1700, start: ['floor', 10], cast: ['pigeon'],
    about: 'Her head darts ahead, stays where it is while the rest of her walks after it, and darts ahead again.',
    rows: ds => [{ design: ds.pigeon, label: '' }], run: (g, w) => travelTo(floorSpot(34, w), g, 'walk') },
  // Marigold, a goldfish in her bowl (abilities/bowlroll.js, fishleap.js, castleagain.js, nicetomeetyou.js, prismbowl.js, surprisespit.js, castlenap.js).
  { ...ACT, id: 'goldfish-roll', title: 'Marigold gets about', S: 5, w: 96, h: 30, frames: 20, wrap: 5, ms: 5600, start: ['floor', 14], cast: ['goldfish'],
    about: 'She swims against the glass and the bowl rolls. It turns over with its opening, and the water stays level: higher at the back when it sets off, at the front when it stops, and with bubbles while the opening is under it.',
    rows: ds => [{ design: ds.goldfish, label: '' }], run: (g, w) => travelTo(floorSpot(80, w), g, 'walk') },
  { ...ACT, id: 'goldfish-leap', title: 'Marigold leaps ahead', S: 3, w: 130, h: 90, frames: 18, wrap: 6, start: ['floor', 20], blocks: [[70, 128, 36]], cast: ['goldfish'],
    about: 'Out at the top and off in a high arc. The bowl stands there, looks about, hurries after her, goes too far, and is under her just in time.',
    rows: ds => [{ design: ds.goldfish, label: '' }], run: (g, w) => travelTo(blockSpot(0, 98, w), g, 'fishleap') },
  { ...ACT, id: 'goldfish-castle', title: 'Marigold discovers her castle', S: 5, w: 50, h: 40, frames: 24, wrap: 8, start: ['floor', 20], cast: ['goldfish'],
    about: 'A castle! She turns round, blinks and turns back. A castle! And at the other end of the glass there is another fish.',
    rows: ds => [{ design: ds.goldfish, label: '' }], run: g => castleagain.idle(g) },
  { ...ACT, id: 'goldfish-hello', title: 'Marigold meets a friend, three times', S: 4, w: 76, h: 46, frames: 30, wrap: 6, start: ['floor', 14], cast: ['goldfish', 'clawd', 'gopher'],
    about: 'Every time she turns round there is somebody new. The third time the friend gives in and says yes, and half the water comes out at the top.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds.goldfish, label: `Meets\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 50] }] })),
    run: (g, w, [friend]) => hello([g, friend]) },
  { ...ACT, id: 'goldfish-rainbow', title: 'Marigold discovers a rainbow', S: 5, w: 70, h: 44, frames: 16, wrap: 4, start: ['floor', 32], cast: ['goldfish'],
    about: 'The sun comes through the bowl and leaves a little rainbow on the ground, which swings to and fro with the water.',
    rows: ds => [{ design: ds.goldfish, label: '' }], run: g => prismbowl.idle(g) },
  // Kapow, a mantis shrimp (abilities/flashpunch.js, punchoff.js, gentlefive.js, secretcolors.js, eyesmeet.js, oneeyeopen.js).
  { ...ACT, id: 'mantis-five', title: 'Kapow: a gentle high five', S: 3, w: 116, h: 48, frames: 30, wrap: 6, start: ['floor', 16], cast: ['mantis-shrimp', 'clawd', 'gopher'],
    about: 'It takes aim with great care and taps as softly as it can. The friend comes back, only not quite as near.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds['mantis-shrimp'], label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 52] }] })),
    run: (g, w, [friend]) => gently([g, friend]) },
  { ...ACT, id: 'mantis-colors', title: 'Kapow sees a color', S: 4, w: 76, h: 46, frames: 24, wrap: 6, start: ['floor', 16], cast: ['mantis-shrimp', 'clawd', 'gopher'],
    about: 'It sees colors nobody else does. The friend looks itself up and down, and for a moment everyone can see it.',
    rows: ds => ['clawd', 'gopher'].map(id => ({ design: ds['mantis-shrimp'], label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 48] }] })),
    run: (g, w, [friend]) => admire([g, friend]) },
  { ...ACT, id: 'mantis-punch', title: 'Kapow and a pest', S: 5, w: 84, h: 40, frames: 32, wrap: 8, start: ['floor', 22], cast: ['mantis-shrimp'],
    about: 'Both eyes on it, and a flash. The pest is still standing there, for it has not noticed yet.',
    rows: ds => [{ design: ds['mantis-shrimp'], label: '' }], run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('flashpunch').attack(g, mite); } } },
  { ...ACT, id: 'mantis-off', title: 'Kapow travels', S: 3, w: 130, h: 90, frames: 24, wrap: 6, start: ['floor', 20], blocks: [[70, 128, 36]], cast: ['mantis-shrimp'],
    about: 'A punch on the ground and it is off, with bubbles in every color behind it. It stops with another one.',
    rows: ds => [{ design: ds['mantis-shrimp'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 98, w), g, 'punchoff') },
  // Nila, the blue jackal who plays the king (abilities/bluedye.js, bluepaws.js, dyevat.js, jackalpack.js, crowncurl.js, falseking.js, touchup.js).
  { ...ACT, id: 'jackal-king', title: 'Nila is king until somebody howls', S: 3, w: 92, h: 48, frames: 49, wrap: 7, start: ['floor', 46], longest: 45000, cast: ['blue-jackal', 'clawd', 'duck'],
    about: 'Friends bow to him on his red cushion. Then somebody howls far away. He bites his teeth together, he trembles, and he howls back with all his heart. His crown lands on a friend, so now he bows. Alone, the others answer him.',
    rows: ds => [{ design: ds['blue-jackal'], label: 'With\nfriends', with: [{ design: ds.clawd, start: ['floor', 12] }, { design: ds.duck, start: ['floor', 82] }] }, { design: ds['blue-jackal'], label: 'Alone' }],
    run: (g, w, friends) => falseCourt([g, ...friends]) },
  { ...ACT, id: 'jackal-spot', title: 'Nila dyes the spot he missed', S: 3, w: 70, h: 44, frames: 42, wrap: 7, start: ['floor', 36], longest: 30000, cast: ['blue-jackal'],
    about: 'The tip of his tail goes into the pot, and he is blue all over. Then it itches, he shakes himself, and all the dye flies off him but at the tip of his tail. Into the pot with all of him.',
    rows: ds => [{ design: ds['blue-jackal'], label: '' }], run: g => ability('touchup').idle(g) },
  { ...ACT, id: 'jackal-vats', title: 'Nila goes through the dyer\'s vats', S: 3, w: 84, h: 62, frames: 21, wrap: 7, start: ['floor', 16], blocks: [[44, 82, 24]], cast: ['blue-jackal'],
    about: 'Into a vat of indigo, and out of another one over there. Now and then it is the wrong vat.',
    rows: ds => ['One trip', 'Another', 'A third'].map(label => ({ design: ds['blue-jackal'], label })), run: (g, w) => travelTo(blockSpot(0, 62, w), g, 'dyevat') },
  { ...ACT, id: 'jackal-walk', title: 'Nila leaves blue paw prints', S: 3, w: 104, h: 34, frames: 12, wrap: 6, start: ['floor', 14], cast: ['blue-jackal'],
    about: 'Slowly, his nose in the air, as a king walks. His paw prints are blue.',
    rows: ds => [{ design: ds['blue-jackal'], label: '' }], run: (g, w) => travelTo(floorSpot(88, w), g, 'walk') },
  { ...ACT, id: 'jackal-pack', title: 'Nila calls the others', S: 3, w: 92, h: 40, frames: 21, wrap: 7, start: ['floor', 28], cast: ['blue-jackal'],
    about: 'He howls, and three jackals who are not blue at all run right over the bug. He has never seen them before.',
    rows: ds => [{ design: ds['blue-jackal'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('jackalpack').attack(g, mite); } } },
  { ...ACT, id: 'jackal-sleep', title: 'Nila asleep', S: 4, w: 44, h: 34, frames: 18, wrap: 6, start: ['floor', 22], cast: ['blue-jackal'],
    about: 'Curled up, his crown over his eyes. Now and then he howls in his sleep.',
    rows: ds => [{ design: ds['blue-jackal'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9500, bed: false }) },
  // The kappa (abilities/kappadish.js, bowback.js, dishwalk.js, politewave.js, cucumberboat.js, cucumberlove.js, dishsoak.js).
  { ...ACT, id: 'kappa-bow', title: 'The kappa bows back', S: 3, w: 84, h: 44, frames: 63, wrap: 7, start: ['floor', 32], longest: 45000, cast: ['kappa', 'clawd'],
    about: 'Nobody beats him at sumo. But if you bow to him, he has to bow back, and the water on his head, all his strength, runs out. His friend fills it again, and he is so grateful that he bows. Alone, it is a wagtail that bows all day.',
    rows: ds => [{ design: ds.kappa, label: 'With a\nfriend', with: [{ design: ds.clawd, start: ['floor', 74] }] }, { design: ds.kappa, label: 'Alone' }],
    run: (g, w, friends) => bout([g, ...friends]) },
  { ...ACT, id: 'kappa-cucumber', title: 'The kappa eats a cucumber', S: 4, w: 44, h: 38, frames: 32, wrap: 8, start: ['floor', 20], cast: ['kappa'],
    about: 'From one end to the other, all but two slices. Those go on his eyes, until he cannot stand it any longer.',
    rows: ds => [{ design: ds.kappa, label: '' }], run: g => ability('cucumberlove').idle(g) },
  { ...ACT, id: 'kappa-boat', title: 'The kappa rides a cucumber', S: 3, w: 104, h: 70, frames: 18, wrap: 6, start: ['floor', 16], blocks: [[66, 102, 26]], cast: ['kappa'],
    about: 'Down a river of his own to where he is going. Then he eats the boat.',
    rows: ds => [{ design: ds.kappa, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'cucumberboat') },
  { ...ACT, id: 'kappa-walk', title: 'The kappa walks without spilling', S: 4, w: 76, h: 30, frames: 12, wrap: 6, start: ['floor', 12], cast: ['kappa'],
    about: 'The water in his dish slops to and fro, and stays in.',
    rows: ds => [{ design: ds.kappa, label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'kappa-pest', title: 'The kappa bows to a bug', S: 3, w: 78, h: 44, frames: 24, wrap: 8, start: ['floor', 24], cast: ['kappa'],
    about: 'He is polite to everybody. All the water on his head goes over the bug.',
    rows: ds => [{ design: ds.kappa, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('politewave').attack(g, mite); } } },
  { ...ACT, id: 'kappa-sleep', title: 'The kappa asleep', S: 4, w: 44, h: 36, frames: 24, wrap: 8, start: ['floor', 22], cast: ['kappa'],
    about: 'In a small pond, a slice of cucumber on each eye. They are his breakfast.',
    rows: ds => [{ design: ds.kappa, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 6000, bed: false }) },
  // The ahuizotl (abilities/tailhand.js, tailears.js, pooldip.js, tailpull.js, tailflick.js, handheld.js, handwalk.js).
  { ...ACT, id: 'ahuizotl-cheese', title: 'The ahuizotl has his picture taken', S: 3, w: 84, h: 52, frames: 49, wrap: 7, start: ['floor', 26], longest: 45000, cast: ['ahuizotl', 'clawd'],
    about: 'Behind his friend, the hand on his tail puts up two fingers. It was not him! The hand points at him. Alone, it does the same behind his own head, and is never there when he looks.',
    rows: ds => [{ design: ds.ahuizotl, label: 'With a\nfriend', with: [{ design: ds.clawd, start: ['floor', 72] }] }, { design: ds.ahuizotl, label: 'Alone' }],
    run: (g, w, friends) => cheese([g, ...friends]) },
  { ...ACT, id: 'ahuizotl-pool', title: 'What the ahuizotl\'s hand finds in the water', S: 3, w: 64, h: 44, frames: 42, wrap: 7, start: ['floor', 18], longest: 30000, cast: ['ahuizotl'],
    about: 'Somebody\'s boot. No! Somebody\'s umbrella. No! A golden cup. Hmm. No. The water lily is for him.',
    rows: ds => [{ design: ds.ahuizotl, label: '' }], run: g => ability('pooldip').idle(g) },
  { ...ACT, id: 'ahuizotl-pull', title: 'The ahuizotl\'s tail pulls him along', S: 3, w: 104, h: 70, frames: 24, wrap: 6, start: ['floor', 16], blocks: [[66, 102, 26]], cast: ['ahuizotl'],
    about: 'It points, it takes hold, and he goes along backwards, whether he wants to or not.',
    rows: ds => [{ design: ds.ahuizotl, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'tailpull') },
  { ...ACT, id: 'ahuizotl-walk', title: 'The ahuizotl waves as he walks', S: 4, w: 80, h: 30, frames: 12, wrap: 6, start: ['floor', 14], cast: ['ahuizotl'],
    about: 'The hand on his tail waves to everybody he passes.',
    rows: ds => [{ design: ds.ahuizotl, label: '' }], run: (g, w) => travelTo(floorSpot(66, w), g, 'walk') },
  { ...ACT, id: 'ahuizotl-pest', title: 'The ahuizotl and a bug', S: 3, w: 84, h: 44, frames: 24, wrap: 8, start: ['floor', 26], cast: ['ahuizotl'],
    about: 'The hand on his tail taps it on the back and flicks it away. He did not see anything.',
    rows: ds => [{ design: ds.ahuizotl, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('tailflick').attack(g, mite); } } },
  { ...ACT, id: 'ahuizotl-sleep', title: 'The ahuizotl asleep', S: 4, w: 52, h: 32, frames: 24, wrap: 8, start: ['floor', 26], cast: ['ahuizotl'],
    about: 'He holds his own hand. Now and then it pats him on the head.',
    rows: ds => [{ design: ds.ahuizotl, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9500, bed: false }) },
  // Codi: everything straight and in step, only itself never quite.
  { ...ACT, id: 'codi-straighten', title: 'Codi straightens everybody up', S: 3, w: 84, h: 36, frames: 30, wrap: 6, start: ['floor', 24], longest: 30000, cast: ['vscode', 'clawd', 'duck'],
    about: 'A line held to a friend, one eye shut, a pixel over, a pixel back. It turns away, and the friend tips over. It turns back: straight as a post. The third time it tips itself over too. With nobody there it finds its own ribbon, and sorts itself into a brick.',
    rows: ds => [...['clawd', 'duck'].map(id => ({ design: ds.vscode, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 56] }] })), { design: ds.vscode, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? straightened([g, friend]) : ability('straighten').idle(g)) },
  { ...ACT, id: 'codi-conflict', title: 'Codi disagrees with itself', S: 3, w: 76, h: 34, frames: 30, wrap: 6, start: ['floor', 26], longest: 30000, cast: ['vscode'],
    about: 'A blue one and a green one, each wanting it the other way. They run into each other, and everything is there twice: a ribbon on either side, four eyes. With no room for another one it only flickers first.',
    rows: ds => [{ design: ds.vscode, label: '' }], run: g => ability('mergeconflict').idle(g) },
  { ...ACT, id: 'codi-everywhere', title: 'Codi does it everywhere at once', S: 3, w: 116, h: 32, frames: 30, wrap: 5, start: ['floor', 44], longest: 30000, cast: ['vscode', 'clawd', 'duck', 'mail'],
    about: 'A cursor beside everybody, and what it does they all do, the sneeze and the fall, too. Only the last one gets up late. With nobody about it does it with others of itself.',
    rows: ds => [{ design: ds.vscode, label: 'With\nothers', with: [{ design: ds.clawd, start: ['floor', 18] }, { design: ds.duck, start: ['floor', 70] }, { design: ds.mail, start: ['floor', 94] }] }, { design: ds.vscode, label: 'Alone' }],
    run: (g, w, others) => (others.length ? everywhere([g, ...others]) : ability('multicursor').idle(g)) },
  { ...TRAVEL_UP, id: 'codi-steps-up', title: 'Codi stops at every red dot, up', w: 76, h: 62, frames: 18, wrap: 6, start: ['floor', 10], blocks: [[44, 74, 26]], cast: ['vscode'],
    about: 'Three red dots on its way through the air. At each it stops, just as it is, and only its eyes move.',
    rows: ds => [{ design: ds.vscode, label: '' }], run: (g, w) => travelTo(blockSpot(0, 60, w), g, 'stepthrough') },
  // Maili: always one moment behind the post.
  { ...ACT, id: 'maili-unsend', title: 'Maili wants a letter back', S: 3, w: 74, h: 40, frames: 30, wrap: 6, start: ['floor', 32], longest: 30000, cast: ['mail'],
    about: 'Sent, waved after, and: what did it write there? It runs and jumps after the plane until it gives up, and gets it back. A nice letter, really. It sends it again. Oh.',
    rows: ds => [{ design: ds.mail, label: '' }], run: g => ability('unsend').idle(g) },
  { ...ACT, id: 'maili-attached', title: 'Maili forgets the attachment', S: 3, w: 84, h: 44, frames: 30, wrap: 6, start: ['floor', 24], longest: 30000, cast: ['mail', 'clawd', 'duck'],
    about: 'There is nothing in it but a moth. So it clips on whoever stands there, and they are too much for one envelope. With nobody there it clips on the moth.',
    rows: ds => [...['clawd', 'duck'].map(id => ({ design: ds.mail, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 56] }] })), { design: ds.mail, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? attached([g, friend]) : ability('attachment').idle(g)) },
  { ...ACT, id: 'maili-buried', title: 'Maili is buried in post', S: 3, w: 64, h: 44, frames: 30, wrap: 6, start: ['floor', 32], longest: 30000, cast: ['mail'],
    about: 'One letter, two letters, all the letters. It goes through them until it finds the one with a heart. The rest can wait.',
    rows: ds => [{ design: ds.mail, label: '' }], run: g => ability('postpile').idle(g) },
  { ...TRAVEL_UP, id: 'maili-postage', title: 'Maili posts itself', w: 76, h: 56, frames: 24, wrap: 6, start: ['floor', 12], blocks: [[44, 74, 22]], cast: ['mail'],
    about: 'One stamp gets it halfway, and back. With stamps all over it gets there, and they come off one after another.',
    rows: ds => [{ design: ds.mail, label: '' }], run: (g, w) => travelTo(blockSpot(0, 60, w), g, 'postage') },
  // Clippy: so helpful that it bends over backwards, and then can't get back into shape.
  { ...ACT, id: 'clippy-bends', title: 'Clippy bends into shapes', S: 3, w: 50, h: 44, frames: 40, wrap: 8, start: ['floor', 25], longest: 30000, cast: ['clippy'],
    about: 'A heart, a swan, a bicycle. A long straight wire. And then it has to be a paperclip again.',
    rows: ds => [{ design: ds.clippy, label: '' }], run: g => ability('bendwire').idle(g) },
  { ...ACT, id: 'clippy-seat', title: 'Clippy makes itself useful', S: 3, w: 76, h: 52, frames: 30, wrap: 6, start: ['floor', 22], longest: 30000, cast: ['clippy', 'clawd', 'duck'],
    about: 'A stool for a friend. The wire gives, slowly, all the way down, and then springs back. With nobody about a small bird sits down on it.',
    rows: ds => [...['clawd', 'duck'].map(id => ({ design: ds.clippy, label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 52] }] })), { design: ds.clippy, label: 'Alone' }],
    run: (g, w, [friend]) => (friend ? seated([g, friend]) : ability('wireseat').idle(g)) },
  { ...ACT, id: 'clippy-sheets', title: 'Clippy holds a few sheets together', S: 3, w: 72, h: 44, frames: 36, wrap: 6, start: ['floor', 24], longest: 30000, cast: ['clippy'],
    about: 'One, two, three, and no wind gets them. It cannot let go of them either, so it takes them for a walk.',
    rows: ds => [{ design: ds.clippy, label: '' }], run: g => ability('loosesheets').idle(g) },
  { ...TRAVEL_UP, id: 'clippy-magnet', title: 'Clippy is pulled over by a magnet', w: 80, h: 66, frames: 24, wrap: 6, start: ['floor', 14], blocks: [[44, 78, 18]], cast: ['clippy'],
    about: 'It leans, it holds out, and clack. The small paperclips that came along drop off again, the last one onto its head.',
    rows: ds => [{ design: ds.clippy, label: '' }], run: (g, w) => travelTo(blockSpot(0, 62, w), g, 'magnet') },
  // Gopher, who is never only one (abilities/gopherfolk.js, handalong.js, afteryou.js, lastminute.js, seesaw.js).
  { ...ACT, id: 'gopher-along', title: 'Gopher passes a carrot along to itself', S: 4, w: 96, h: 52, frames: 40, wrap: 5, start: ['floor', 10], longest: 40000, cast: ['gopher', 'clawd'],
    about: 'Everyone in the row takes just one bite. What reaches the friend is the green. Alone it gets that back itself.',
    rows: ds => [{ design: ds.gopher, label: `With\n${ds.clawd.name}`, with: [{ design: ds.clawd, start: ['floor', 84] }] }, { design: ds.gopher, label: 'Alone' }],
    run: (g, w, [friend]) => along(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'gopher-cake', title: 'Gopher and Gopher and one slice of cake', S: 4, w: 58, h: 40, frames: 56, wrap: 8, start: ['floor', 12], longest: 40000, cast: ['gopher'],
    about: 'After you. No, after you. Each waits for the other until both are asleep, and there is always one more of it.',
    rows: ds => [{ design: ds.gopher, label: '' }], run: g => ability('afteryou').idle(g) },
  { ...ACT, id: 'gopher-cake-narrow', title: 'Gopher and a slice of cake, where there is room for one', S: 4, w: 34, h: 36, frames: 10, wrap: 10, start: [0, 17], blocks: [[7, 27, 4]], cast: ['gopher'],
    about: 'Then nobody has to be asked.',
    rows: ds => [{ design: ds.gopher, label: '' }], run: g => ability('afteryou').idle(g) },
  { ...ACT, id: 'gopher-later', title: 'Gopher does it at the last moment', S: 4, w: 40, h: 60, frames: 45, wrap: 9, start: ['floor', 12], longest: 40000, cast: ['gopher'],
    about: 'Later, later, later. Then four of it do everything in one second.',
    rows: ds => [{ design: ds.gopher, label: '' }], run: g => ability('lastminute').idle(g) },
  { ...ACT, id: 'gopher-later-narrow', title: 'Gopher does it later, where there is no room beside it', S: 4, w: 34, h: 68, frames: 30, wrap: 10, start: [0, 17], blocks: [[7, 27, 4]], longest: 40000, cast: ['gopher'],
    about: 'Then it all stands on its head.',
    rows: ds => [{ design: ds.gopher, label: '' }], run: g => ability('lastminute').idle(g) },
  { ...ACT, id: 'gopher-seesaw', title: 'Gopher is thrown over by itself', S: 4, w: 118, h: 78, frames: 36, wrap: 6, start: ['floor', 24], blocks: [[82, 114, 34]], longest: 20000, cast: ['gopher'],
    about: 'One on this end, one on that end, and it takes one more.',
    rows: ds => [{ design: ds.gopher, label: '' }], run: (g, w) => travelTo(blockSpot(0, 98, w), g, 'seesaw') },
  { ...ACT, id: 'gopher-seesaw-down', title: 'Gopher is thrown down by itself', S: 4, w: 118, h: 96, frames: 18, wrap: 6, start: [0, 100], blocks: [[66, 114, 34]], longest: 20000, cast: ['gopher'],
    about: 'The seesaw stays on the surface it leaves, inside its ends.',
    rows: ds => [{ design: ds.gopher, label: '' }], run: (g, w) => travelTo(floorSpot(16, w), g, 'seesaw') },
  // Tux, in evening dress down to the belly (abilities/startsup.js, icefloe.js, dinnerserved.js, eggonfeet.js).
  { ...ACT, id: 'tux-starts', title: 'Tux starts up', S: 4, w: 38, h: 54, frames: 60, wrap: 10, start: ['floor', 18], longest: 40000, cast: ['tux'],
    about: 'Eyes, beak, wings, feet. It has to have a look for its feet.',
    rows: ds => [{ design: ds.tux, label: '' }], run: g => ability('startsup').idle(g) },
  { ...ACT, id: 'tux-floe', title: 'Tux drifts over on an ice floe', S: 4, w: 118, h: 74, frames: 42, wrap: 6, start: ['floor', 18], blocks: [[82, 114, 34]], longest: 20000, cast: ['tux'],
    about: 'It looks straight ahead, however little of the floe is left.',
    rows: ds => [{ design: ds.tux, label: '' }], run: (g, w) => travelTo(blockSpot(0, 98, w), g, 'icefloe') },
  { ...ACT, id: 'tux-floe-down', title: 'Tux drifts down on an ice floe', S: 4, w: 118, h: 74, frames: 18, wrap: 6, start: [0, 98], blocks: [[82, 114, 34]], longest: 20000, cast: ['tux'],
    about: 'All the way down on the swell, and off at the cube.',
    rows: ds => [{ design: ds.tux, label: '' }], run: (g, w) => travelTo(floorSpot(16, w), g, 'icefloe') },
  { ...ACT, id: 'tux-dinner', title: 'Tux serves dinner', S: 4, w: 64, h: 40, frames: 40, wrap: 8, start: ['floor', 10], longest: 40000, cast: ['tux', 'clawd'],
    about: 'A silver dish, a bow, and a fishbone. Alone it serves you.',
    rows: ds => [{ design: ds.tux, label: `With\n${ds.clawd.name}`, with: [{ design: ds.clawd, start: ['floor', 50] }] }, { design: ds.tux, label: 'Alone' }],
    run: (g, w, [friend]) => serve(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'tux-egg', title: 'Tux finds an egg on its feet', S: 4, w: 60, h: 36, frames: 48, wrap: 8, start: ['floor', 14], longest: 40000, cast: ['tux', 'duck'],
    about: 'Whoever comes out of it, it takes after Tux.',
    rows: ds => [{ design: ds.tux, label: '' }, { design: ds.tux, label: `With\n${ds.duck.name}`, with: [{ design: ds.duck, start: ['floor', 54] }] }], run: g => ability('eggonfeet').idle(g) },
  { ...ACT, id: 'tux-egg-narrow', title: 'Tux and the egg, where there is no room beside it', S: 4, w: 34, h: 56, frames: 30, wrap: 10, start: [0, 17], blocks: [[8, 26, 4]], longest: 40000, cast: ['tux'],
    about: 'Then it comes from above.',
    rows: ds => [{ design: ds.tux, label: '' }], run: g => ability('eggonfeet').idle(g) },
  // Moby Dock: whatever is in the boxes, it ships them.
  { ...ACT, id: 'moby-boxinbox', title: 'Moby Dock looks into a container', S: 4, w: 76, h: 46, frames: 30, wrap: 5, start: ['floor', 20], longest: 30000, cast: ['docker'],
    about: 'In the container is a small whale, looking into a container. Above it two doors open in the sky. What it does they do too, and when it looks up, so do they.',
    rows: ds => [{ design: ds.docker, label: '' }], run: g => ability('boxinbox').idle(g) },
  { ...ACT, id: 'moby-onemorebox', title: 'Moby Dock takes one more on board', S: 3, w: 84, h: 62, frames: 36, wrap: 6, start: ['floor', 42], longest: 30000, cast: ['docker'],
    about: 'Each one is bigger than the one before. Then a gull sits down on top, and that was one too many.',
    rows: ds => [{ design: ds.docker, label: '' }], run: g => ability('onemorebox').idle(g) },
  { ...ACT, id: 'moby-landahoy', title: 'Moby Dock goes to sea', S: 3, w: 104, h: 52, frames: 32, wrap: 4, start: ['floor', 40], longest: 30000, cast: ['docker', 'clawd'],
    about: 'Up go the waves, past goes an island, and "Land!": they are where they were. With nobody free the gull is captain.',
    rows: ds => [{ design: ds.docker, label: 'with a friend', with: [{ design: ds.clawd, start: ['floor', 68] }] }, { design: ds.docker, label: 'alone' }],
    run: (g, w, [friend]) => (friend ? voyage([g, friend]) : ability('landahoy').idle(g)) },
  { ...TRAVEL_UP, id: 'moby-breach-up', title: 'Moby Dock dives in and breaches, up', w: 84, h: 66, frames: 30, wrap: 6, start: ['floor', 18], blocks: [[46, 82, 22]], cast: ['docker'],
    about: 'Down it goes, and its containers are left bobbing. Over there it comes up out of the edge, all of it, and they come after it, each onto its own place.',
    rows: ds => [{ design: ds.docker, label: '' }], run: (g, w) => travelTo(blockSpot(0, 64, w), g, 'breach') },
  // Foxi: a small round world, and the fox made of fire that keeps it warm. It's still a fox.
  { ...ACT, id: 'foxi-nightside', title: 'Foxi gives the world a spin', S: 5, w: 34, h: 24, frames: 24, wrap: 8, start: ['floor', 17], longest: 20000, cast: ['firefox'],
    about: 'It stops half way round, where it is night and everybody is asleep. Quietly back again.',
    rows: ds => [{ design: ds.firefox, label: '' }], run: g => ability('nightside').idle(g) },
  { ...ACT, id: 'foxi-foxaway', title: 'Foxi: the fox is out', S: 3, w: 92, h: 34, frames: 30, wrap: 5, start: ['floor', 46], longest: 26000, cast: ['firefox'],
    about: 'The fox is off after a spark, and the world gets cold without it. It comes back as soon as it sees that.',
    rows: ds => [{ design: ds.firefox, label: '' }], run: g => ability('foxaway').idle(g) },
  { ...ACT, id: 'foxi-foxscarf', title: 'Foxi keeps a friend warm', S: 3, w: 80, h: 40, frames: 28, wrap: 7, start: ['floor', 26], longest: 26000, cast: ['firefox', 'chrome'],
    about: 'It snows on the friend, and the fox lies round its neck. Then somebody else is cold, and there is fox enough for both.',
    rows: ds => [{ design: ds.firefox, label: '', with: [{ design: ds.chrome, start: ['floor', 48] }] }], run: (g, w, [friend]) => lent([g, friend]) },
  { ...TRAVEL_UP, id: 'foxi-catch-up', title: 'Foxi is thrown over and caught, up', w: 104, h: 66, frames: 24, wrap: 6, start: ['floor', 30], blocks: [[66, 102, 22]], cast: ['firefox'],
    about: 'The fox kicks, the world flies, and the fox runs along underneath. It has time for a scratch.',
    rows: ds => [{ design: ds.firefox, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'catchtheworld') },
  // Binny: it can't throw anything away, not really.
  { ...ACT, id: 'binny-forgood', title: 'Binny throws something away for good', S: 3, w: 84, h: 34, frames: 30, wrap: 6, start: ['floor', 24], longest: 26000, cast: ['recycle-bin'],
    about: 'As long as it looks, it is only paper lying there.',
    rows: ds => [{ design: ds['recycle-bin'], label: '' }], run: g => ability('forgood').idle(g) },
  { ...ACT, id: 'binny-bringsback', title: 'Binny brings something back', S: 3, w: 64, h: 40, frames: 30, wrap: 6, start: ['floor', 22], longest: 26000, cast: ['recycle-bin'],
    about: 'An odd sock, and whose it is.',
    rows: ds => [{ design: ds['recycle-bin'], label: '' }], run: g => ability('bringsback').idle(g) },
  { ...ACT, id: 'binny-goodasnew', title: 'Binny makes something of it', S: 3, w: 68, h: 42, frames: 24, wrap: 6, start: ['floor', 24], longest: 26000, cast: ['recycle-bin', 'duck'],
    about: 'A note that did not work out, and what becomes of it. Alone it is a vase, until it is tickled.',
    rows: ds => [{ design: ds['recycle-bin'], label: 'with a friend', with: [{ design: ds.duck, start: ['floor', 46] }] }, { design: ds['recycle-bin'], label: 'alone' }],
    run: (g, w, [friend]) => (friend ? remade([g, friend]) : ability('goodasnew').idle(g)) },
  { ...TRAVEL_UP, id: 'binny-throws-up', title: 'Binny throws itself over there, up', w: 100, h: 66, frames: 24, wrap: 6, start: ['floor', 18], blocks: [[64, 98, 20]], cast: ['recycle-bin'],
    about: 'There is always a bin. Round the rim, on the edge, and in.',
    rows: ds => [{ design: ds['recycle-bin'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 80, w), g, 'throwsitself') },
  // The Cheshire Cat (abilities/vanishing.js, grinstays.js, grinlast.js, grinbite.js, grinsleep.js, allmad.js).
  { ...ACT, id: 'cheshire-grin', title: 'The Cheshire Cat: a grin without a cat', S: 4, w: 40, h: 26, frames: 36, wrap: 9, start: ['floor', 18], longest: 40000, cast: ['cheshire-cat'],
    about: 'It vanishes quite slowly, from the end of its tail on, and the grin stays for some time after the rest of it has gone. It comes back in the wrong order.',
    rows: ds => [{ design: ds['cheshire-cat'], label: '' }], run: g => ability('grinstays').idle(g) },
  { ...ACT, id: 'cheshire-mad', title: 'The Cheshire Cat: we\'re all mad here', S: 4, w: 56, h: 36, frames: 42, wrap: 7, start: ['floor', 14], longest: 40000, cast: ['cheshire-cat', 'clawd', 'bit'],
    about: 'It tells a friend how things are. The friend doesn\'t think so, and gets the grin.',
    rows: ds => ['bit', 'clawd'].map(id => ({ design: ds['cheshire-cat'], label: `With\n${ds[id].name}`, with: [{ design: ds[id], start: ['floor', 38] }] })),
    run: (g, w, [friend]) => mad([g, friend]) },
  { ...ACT, id: 'cheshire-travel', title: 'The Cheshire Cat goes piece by piece', S: 3, w: 84, h: 62, frames: 24, wrap: 6, start: ['floor', 16], blocks: [[46, 82, 24]], cast: ['cheshire-cat'],
    about: 'What goes here comes there, and the grin is late.',
    rows: ds => [{ design: ds['cheshire-cat'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 64, w), g, 'grinlast') },
  { ...ACT, id: 'cheshire-bite', title: 'The Cheshire Cat: the grin bites', S: 4, w: 56, h: 28, frames: 30, wrap: 6, start: ['floor', 14], cast: ['cheshire-cat'],
    about: 'The pest has nobody to be afraid of any more.',
    rows: ds => [{ design: ds['cheshire-cat'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('grinbite').attack(g, mite); } } },
  { ...ACT, id: 'cheshire-sleep', title: 'The Cheshire Cat asleep', S: 4, w: 30, h: 28, frames: 20, wrap: 10, start: ['floor', 16], cast: ['cheshire-cat'],
    about: 'Only the grin is left, and breathes.',
    rows: ds => [{ design: ds['cheshire-cat'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 6000, bed: false }) },
  // Dracula (abilities/facedown.js, enterfreely.js, noglass.js, nightmusic.js, supper.js, boxofearth.js).
  { ...ACT, id: 'dracula-wall', title: 'Dracula crawls down the wall', S: 3, w: 60, h: 100, frames: 24, wrap: 12, start: [0, 14], blocks: [[2, 26, 74]], cast: ['dracula'],
    about: 'Face down, his cloak spread out. On the way he looks round.',
    rows: ds => [{ design: ds.dracula, label: '' }], run: (g, w) => travelTo(floorSpot(44, w), g, 'facedown') },
  { ...ACT, id: 'dracula-door', title: 'Dracula: welcome to my house', S: 4, w: 64, h: 40, frames: 42, wrap: 6, start: ['floor', 16], longest: 40000, cast: ['dracula'],
    about: 'A polite host. The pest comes in freely, and leaves something of the happiness it brings.',
    rows: ds => [{ design: ds.dracula, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('enterfreely').attack(g, mite); } } },
  { ...ACT, id: 'dracula-glass', title: 'Dracula isn\'t in the glass', S: 4, w: 84, h: 44, frames: 30, wrap: 6, start: ['floor', 42], longest: 40000, cast: ['dracula', 'clawd'],
    about: 'In the glass there\'s a comb, and the friend.',
    rows: ds => [{ design: ds.dracula, label: 'Alone' }, { design: ds.dracula, label: `With\n${ds.clawd.name}`, with: [{ design: ds.clawd, start: ['floor', 24] }] }],
    run: (g, w, [friend]) => shave(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'dracula-night', title: 'Dracula: the children of the night', S: 4, w: 56, h: 40, frames: 28, wrap: 7, start: ['floor', 18], longest: 40000, cast: ['dracula', 'bit'],
    about: 'What music they make.',
    rows: ds => [{ design: ds.dracula, label: 'Alone' }, { design: ds.dracula, label: `With\n${ds.bit.name}`, with: [{ design: ds.bit, start: ['floor', 40] }] }],
    run: (g, w, [friend]) => nightMusic(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'dracula-supper', title: 'Dracula lays the table', S: 3, w: 70, h: 32, frames: 48, wrap: 8, start: ['floor', 18], longest: 40000, cast: ['dracula', 'bit', 'chicken'],
    about: 'He has dined already, and doesn\'t sup.',
    rows: ds => [{ design: ds.dracula, label: 'Alone' }, { design: ds.dracula, label: `With\n${ds.bit.name}`, with: [{ design: ds.bit, start: ['floor', 48] }] },
      { design: ds.dracula, label: `With\n${ds.chicken.name}`, scene: { start: ['floor', 54] }, with: [{ design: ds.chicken, start: ['floor', 20] }] }],
    run: (g, w, [friend]) => dine(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'dracula-sleep', title: 'Dracula in his box of earth', S: 4, w: 44, h: 32, frames: 30, wrap: 10, start: ['floor', 20], cast: ['dracula'],
    about: 'His moustache doesn\'t quite fit in.',
    rows: ds => [{ design: ds.dracula, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 6000, bed: false }) },
  // Frankenstein's Monster (abilities/sewparts.js, sewover.js, wrongstitch.js, patpat.js, learnswords.js, stormwake.js).
  { ...ACT, id: 'monster-seam', title: 'Frankenstein\'s Monster sews two places together', S: 3, w: 90, h: 62, frames: 24, wrap: 6, start: ['floor', 14], blocks: [[52, 88, 24]], cast: ['frankenstein'],
    about: 'He throws the needle over, pulls the thread tight, and there he is.',
    rows: ds => [{ design: ds.frankenstein, label: '' }], run: (g, w) => travelTo(blockSpot(0, 70, w), g, 'sewover') },
  { ...ACT, id: 'monster-stitch', title: 'Frankenstein\'s Monster: a loose thread', S: 4, w: 48, h: 32, frames: 48, wrap: 8, start: ['floor', 20], longest: 40000, cast: ['frankenstein'],
    about: 'That was the one that held his arm, and his leg.',
    rows: ds => [{ design: ds.frankenstein, label: '' }], run: g => ability('wrongstitch').idle(g) },
  { ...ACT, id: 'monster-words', title: 'Frankenstein\'s Monster: fire, milk, bread and wood', S: 4, w: 60, h: 40, frames: 42, wrap: 7, start: ['floor', 18], longest: 40000, cast: ['frankenstein', 'clawd'],
    about: 'He has learned to speak by listening to others. Then he learns a name.',
    rows: ds => [{ design: ds.frankenstein, label: 'Alone' }, { design: ds.frankenstein, label: `With\n${ds.clawd.name}`, with: [{ design: ds.clawd, start: ['floor', 42] }] }],
    run: (g, w, [friend]) => words(friend ? [g, friend] : [g]) },
  { ...ACT, id: 'monster-pat', title: 'Frankenstein\'s Monster pats the pest', S: 4, w: 56, h: 32, frames: 36, wrap: 6, start: ['floor', 14], longest: 40000, cast: ['frankenstein'],
    about: 'He doesn\'t know how strong he is.',
    rows: ds => [{ design: ds.frankenstein, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('patpat').attack(g, mite); } } },
  { ...ACT, id: 'monster-wakes', title: 'Frankenstein\'s Monster wakes up', S: 4, w: 40, h: 40, frames: 30, wrap: 10, start: ['floor', 20], cast: ['frankenstein'],
    about: 'A spark goes into him, and he opens his eyes.',
    rows: ds => [{ design: ds.frankenstein, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 6000, bed: false }) },
  // Ninety, the snake (abilities/snakeline.js, gridwalk.js, rightangles.js, squarehop.js, tailbite.js, framed.js, boxedin.js, squarecurl.js).
  { ...ACT, id: 'ninety-walk', title: 'Ninety goes square by square', S: 4, w: 76, h: 26, frames: 30, wrap: 5, start: ['floor', 12], cast: ['snake'],
    about: 'A line of squares. Every one goes where the one before it has been.',
    rows: ds => [{ design: ds.snake, label: '' }], run: (g, w) => travelTo(floorSpot(60, w), g, 'walk') },
  { ...ACT, id: 'ninety-corner', title: 'Ninety round the corner of a window', S: 3, w: 100, h: 72, frames: 48, wrap: 8, start: ['floor', 14], blocks: [[48, 98, 40]], cast: ['snake'],
    about: 'Straight on, or ninety degrees.',
    rows: ds => [{ design: ds.snake, label: '' }], run: (g, w) => travelTo(blockSpot(0, 78, w), g, 'rightangles') },
  { ...ACT, id: 'ninety-down', title: 'Ninety back down again', S: 3, w: 100, h: 72, frames: 48, wrap: 8, start: [0, 78], blocks: [[48, 98, 40]], cast: ['snake'],
    about: 'Over the edge, square by square.',
    rows: ds => [{ design: ds.snake, label: '' }], run: (g, w) => travelTo(floorSpot(18, w), g, 'rightangles') },
  { ...ACT, id: 'ninety-dots', title: 'Ninety and the dots', S: 4, w: 64, h: 34, frames: 60, wrap: 6, start: ['floor', 14], longest: 40000, cast: ['snake'],
    about: 'One square longer with every dot, until there\'s something in its way.',
    rows: ds => [{ design: ds.snake, label: '' }], run: g => ability('tailbite').idle(g) },
  { ...ACT, id: 'ninety-frame', title: 'Ninety makes a picture of a friend', S: 4, w: 70, h: 44, frames: 54, wrap: 6, start: ['floor', 14], longest: 40000, cast: ['snake', 'bit'],
    about: 'Four right angles. A frame has to be closed, though.',
    rows: ds => [{ design: ds.snake, label: `With\n${ds.bit.name}`, with: [{ design: ds.bit, start: ['floor', 46] }] }],
    run: (g, w, [friend]) => frame([g, friend]) },
  { ...ACT, id: 'ninety-box', title: 'Ninety boxes the pest in', S: 4, w: 68, h: 32, frames: 48, wrap: 6, start: ['floor', 14], longest: 40000, cast: ['snake'],
    about: 'Everything is a dot in the end.',
    rows: ds => [{ design: ds.snake, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('boxedin').attack(g, mite); } } },
  { ...ACT, id: 'ninety-sleep', title: 'Ninety asleep', S: 4, w: 36, h: 26, frames: 40, wrap: 10, start: ['floor', 18], cast: ['snake'],
    about: 'A perfect square.',
    rows: ds => [{ design: ds.snake, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 6000, bed: false }) },
  // Pinocchio (abilities/longnose.js, woodpecker.js, fibs.js, birdnose.js, noseride.js, nosepoke.js, puppetwalk.js, stringnap.js).
  { ...ACT, id: 'pinocchio-fibs', title: 'Pinocchio tells a fib', S: 3, w: 84, h: 48, frames: 63, wrap: 7, start: ['floor', 24], longest: 45000, cast: ['pinocchio', 'clawd'],
    about: 'Everybody can see it, and his friend can feel it. Pushed in again, the nose comes out at the back. It takes a woodpecker. It will not happen again, he says. Alone, he tells you.',
    rows: ds => [{ design: ds.pinocchio, label: 'With a\nfriend', with: [{ design: ds.clawd, start: ['floor', 56] }] }, { design: ds.pinocchio, label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? tellFibs([g, ...friends]) : ability('fibs').idle(g)) },
  { ...ACT, id: 'pinocchio-birds', title: 'Birds sit on Pinocchio\'s nose', S: 3, w: 64, h: 50, frames: 42, wrap: 7, start: ['floor', 20], longest: 30000, cast: ['pinocchio'],
    about: 'He says he does not see any. One bird, two birds, three birds, and one bird too many.',
    rows: ds => [{ design: ds.pinocchio, label: '' }], run: g => ability('birdnose').idle(g) },
  { ...ACT, id: 'pinocchio-ride', title: 'Pinocchio is not going anywhere', S: 3, w: 104, h: 70, frames: 24, wrap: 6, start: ['floor', 16], blocks: [[66, 102, 26]], cast: ['pinocchio'],
    about: 'That is a fib, so out shoots his nose, all the way to where he is not going. Then it goes in again, and he goes with it.',
    rows: ds => [{ design: ds.pinocchio, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'noseride') },
  { ...ACT, id: 'pinocchio-walk', title: 'Pinocchio walks', S: 4, w: 76, h: 30, frames: 12, wrap: 6, start: ['floor', 12], cast: ['pinocchio'],
    about: 'He jerks along as if somebody up there pulled the strings.',
    rows: ds => [{ design: ds.pinocchio, label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'pinocchio-pest', title: 'Pinocchio and a bug', S: 3, w: 84, h: 40, frames: 32, wrap: 8, start: ['floor', 24], cast: ['pinocchio'],
    about: 'He is not scared, he says. And he never hurts anybody.',
    rows: ds => [{ design: ds.pinocchio, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('nosepoke').attack(g, mite); } } },
  { ...ACT, id: 'pinocchio-sleep', title: 'Pinocchio asleep', S: 4, w: 40, h: 46, frames: 32, wrap: 8, start: ['floor', 20], cast: ['pinocchio'],
    about: 'He hangs from his strings. Now and then he dreams, and they pull his arms and legs about.',
    rows: ds => [{ design: ds.pinocchio, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9000, bed: false }) },
  // Sherlock Holmes (abilities/lens.js, footprints.js, deduce.js, threepipes.js, violin.js, sleuth.js, threeyears.js, burningglass.js, cushions.js).
  { ...ACT, id: 'sherlock-footprints', title: 'Sherlock Holmes follows footprints', S: 3, w: 96, h: 48, frames: 70, wrap: 7, start: ['floor', 18], longest: 45000, cast: ['sherlock', 'chrome'],
    about: 'One sees them in his lens. They lead to a friend, whom he looks at from the feet up, and then he says what nobody can know. Alone, he follows them out and back again, to his own shoes.',
    rows: ds => [{ design: ds.sherlock, label: 'With a\nfriend', with: [{ design: ds.chrome, start: ['floor', 70] }] }, { design: ds.sherlock, label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? onTheTrail([g, ...friends]) : ability('footprints').idle(g)) },
  { ...ACT, id: 'sherlock-deduce', title: 'Sherlock Holmes looks at you', S: 4, w: 44, h: 42, frames: 28, wrap: 7, start: ['floor', 20], cast: ['sherlock'],
    about: 'One very large eye. Then he knows it all.',
    rows: ds => [{ design: ds.sherlock, label: '' }], run: g => ability('deduce').idle(g) },
  { ...ACT, id: 'sherlock-pipes', title: 'A three pipe problem', S: 3, w: 44, h: 58, frames: 48, wrap: 8, start: ['floor', 22], cast: ['sherlock'],
    about: 'He blows soap bubbles. Two of them have a question in them. The third one has him in it.',
    rows: ds => [{ design: ds.sherlock, label: '' }], run: g => ability('threepipes').idle(g) },
  { ...ACT, id: 'sherlock-violin', title: 'Sherlock Holmes plays the violin', S: 3, w: 76, h: 46, frames: 49, wrap: 7, start: ['floor', 24], longest: 45000, cast: ['sherlock', 'chrome'],
    about: 'The notes are so bad that they drop to the ground, and so does his friend. Then one that is beautiful, and then the string goes.',
    rows: ds => [{ design: ds.sherlock, label: 'With a\nfriend', with: [{ design: ds.chrome, start: ['floor', 52] }] }, { design: ds.sherlock, label: 'Alone' }],
    run: (g, w, friends) => concert([g, ...friends]) },
  { ...ACT, id: 'sherlock-falls', title: 'Sherlock Holmes is back after three years', S: 3, w: 104, h: 70, frames: 36, wrap: 6, start: ['floor', 16], blocks: [[66, 102, 26]], cast: ['sherlock'],
    about: 'Over the edge he goes, and his hat after him. Three years later an old bookseller stands up there, and takes off his beard.',
    rows: ds => [{ design: ds.sherlock, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'threeyears') },
  { ...ACT, id: 'sherlock-walk', title: 'Sherlock Holmes on a case', S: 4, w: 76, h: 30, frames: 12, wrap: 6, start: ['floor', 12], cast: ['sherlock'],
    about: 'On the tips of his toes, his lens over the ground.',
    rows: ds => [{ design: ds.sherlock, label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'sherlock-pest', title: 'Sherlock Holmes and a bug', S: 3, w: 84, h: 46, frames: 40, wrap: 8, start: ['floor', 24], cast: ['sherlock'],
    about: 'In his lens it is larger than he likes. So he holds the lens up into the sun.',
    rows: ds => [{ design: ds.sherlock, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('burningglass').attack(g, mite); } } },
  { ...ACT, id: 'sherlock-sleep', title: 'Sherlock Holmes thinks all night', S: 4, w: 44, h: 46, frames: 40, wrap: 8, start: ['floor', 22], cast: ['sherlock'],
    about: 'On all the cushions there are, his hat over his eyes. The pipe blows a bubble as he breathes.',
    rows: ds => [{ design: ds.sherlock, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 12000, bed: false }) },
  // Skrik (abilities/skywaves.js, silentscream.js, inthepainting.js, jarscream.js, recoil.js, wavywalk.js, blownaway.js, hushednight.js).
  { ...ACT, id: 'scream-hi', title: 'Skrik gets a fright', S: 3, w: 84, h: 54, frames: 56, wrap: 7, start: ['floor', 32], longest: 45000, cast: ['scream', 'clawd'],
    about: 'A friend says hi. Nobody hears the scream, but the sky runs in waves, and the friend is blown askew. Alone, it is a note that there is no news.',
    rows: ds => [{ design: ds.scream, label: 'With a\nfriend', with: [{ design: ds.clawd, start: ['floor', 56] }] }, { design: ds.scream, label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? startled([g, ...friends]) : ability('silentscream').idle(g)) },
  { ...ACT, id: 'scream-framed', title: 'Skrik is a painting', S: 4, w: 56, h: 40, frames: 42, wrap: 7, start: ['floor', 28], cast: ['scream'],
    about: 'It keeps quite still, until the two at the back come closer.',
    rows: ds => [{ design: ds.scream, label: '' }], run: g => ability('inthepainting').idle(g) },
  { ...ACT, id: 'scream-jar', title: 'Skrik screams into a jar', S: 3, w: 84, h: 46, frames: 49, wrap: 7, start: ['floor', 28], longest: 30000, cast: ['scream', 'chrome'],
    about: 'So as not to bother anybody. Then a friend wonders what is in the jar. Alone, the lid comes off by itself.',
    rows: ds => [{ design: ds.scream, label: 'With a\nfriend', with: [{ design: ds.chrome, start: ['floor', 60] }] }, { design: ds.scream, label: 'Alone' }],
    run: (g, w, friends) => bottled([g, ...friends]) },
  { ...ACT, id: 'scream-recoil', title: 'Skrik flies off on its scream', S: 3, w: 104, h: 70, frames: 30, wrap: 6, start: ['floor', 18], blocks: [[66, 102, 26]], cast: ['scream'],
    about: 'The scream pushes it off backwards. Up there it notices that it is flying.',
    rows: ds => [{ design: ds.scream, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'recoil') },
  { ...ACT, id: 'scream-walk', title: 'Skrik wavers along', S: 4, w: 76, h: 28, frames: 12, wrap: 6, start: ['floor', 12], cast: ['scream'],
    about: 'No feet, only a robe that runs along in waves.',
    rows: ds => [{ design: ds.scream, label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'scream-pest', title: 'Skrik and a bug', S: 3, w: 84, h: 40, frames: 32, wrap: 8, start: ['floor', 24], cast: ['scream'],
    about: 'It hides behind its hands. The bug comes nearer. That was a mistake.',
    rows: ds => [{ design: ds.scream, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('blownaway').attack(g, mite); } } },
  { ...ACT, id: 'scream-sleep', title: 'Skrik asleep', S: 4, w: 48, h: 36, frames: 40, wrap: 8, start: ['floor', 24], cast: ['scream'],
    about: 'Quiet at last, and so is the sky. Now and then there is a bad dream in it.',
    rows: ds => [{ design: ds.scream, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 11000, bed: false }) },
  // Oops (abilities/tiles.js, kaboom.js, minefield.js, fiftyfifty.js, nextdoor.js, blast.js, spikeroll.js, stepon.js, tilenap.js).
  { ...ACT, id: 'mine-seek', title: 'Oops plays hide and seek', S: 2, w: 112, h: 46, frames: 63, wrap: 9, start: ['floor', 40], longest: 45000, cast: ['mine', 'clawd'],
    about: 'It lays tiles and hides under one. The numbers say how many mines are next to them. One friend thinks about it, another one does not. Alone, it waits for somebody.',
    rows: ds => [{ design: ds.mine, label: 'It thinks', setup: me => { me.thought = true; }, with: [{ design: ds.clawd, start: ['floor', 10] }] }, { design: ds.mine, label: 'It steps\non it', with: [{ design: ds.clawd, start: ['floor', 10] }] }, { design: ds.mine, label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? seek([g, ...friends], !!g.me.thought) : ability('minefield').idle(g)) },
  { ...ACT, id: 'mine-guess', title: 'Oops has to guess', S: 4, w: 60, h: 46, frames: 48, wrap: 8, start: ['floor', 30], longest: 30000, cast: ['mine'],
    about: 'It stands on a 1, and there are two tiles left: fifty-fifty. Half the time it goes well.',
    rows: ds => [{ design: ds.mine, label: 'Well', setup: me => { me.lucky = true; } }, { design: ds.mine, label: 'Not so\nwell' }], run: g => guess(g, !!g.me.lucky, 1) },
  { ...ACT, id: 'mine-next', title: 'Oops stands next to somebody', S: 3, w: 84, h: 40, frames: 63, wrap: 7, start: ['floor', 60], longest: 30000, cast: ['mine', 'chrome'],
    about: 'A tile over the friend tells how many mines are next to it. Alone, it has none next to it, until an even smaller one comes up.',
    rows: ds => [{ design: ds.mine, label: 'With a\nfriend', with: [{ design: ds.chrome, start: ['floor', 22] }] }, { design: ds.mine, label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? neighbors([g, ...friends]) : ability('nextdoor').idle(g)) },
  { ...ACT, id: 'mine-blast', title: 'Oops goes off', S: 3, w: 104, h: 74, frames: 30, wrap: 6, start: ['floor', 18], blocks: [[66, 102, 26]], cast: ['mine'],
    about: 'The lamp on its head blinks faster and faster, and then it lands over there.',
    rows: ds => [{ design: ds.mine, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'blast') },
  { ...ACT, id: 'mine-walk', title: 'Oops rolls over its spikes', S: 4, w: 76, h: 28, frames: 18, wrap: 6, start: ['floor', 12], cast: ['mine'],
    about: 'Clack, clack, clack.',
    rows: ds => [{ design: ds.mine, label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'mine-pest', title: 'Oops and a bug', S: 3, w: 92, h: 50, frames: 40, wrap: 8, start: ['floor', 30], cast: ['mine'],
    about: 'It goes under a tile and waits. The tile next door says 1. The bug does not think about it.',
    rows: ds => [{ design: ds.mine, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('stepon').attack(g, mite); } } },
  { ...ACT, id: 'mine-sleep', title: 'Oops asleep', S: 4, w: 48, h: 28, frames: 32, wrap: 8, start: ['floor', 20], cast: ['mine'],
    about: 'Under a tile, and the one next to it says so. The lamp on its head goes on now and then.',
    rows: ds => [{ design: ds.mine, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9000, bed: false }) },
  // Nota Bot (abilities/notaparts.js, notaask.js, notagrid.js, notaword.js, notatiles.js, notacross.js, notahop.js, notawalk.js, notanap.js).
  { ...ACT, id: 'nota-ask', title: 'Nota Bot asks whether you are a robot', S: 2, w: 84, h: 44, frames: 63, wrap: 9, start: ['floor', 58], longest: 45000, cast: ['nota-bot', 'clawd', 'robot'],
    about: 'Nobody passes: too even, too slow. Only a real robot does, at once. Alone, it checks itself.',
    rows: ds => [{ design: ds['nota-bot'], label: 'Clawd', with: [{ design: ds.clawd, start: ['floor', 24] }] }, { design: ds['nota-bot'], label: 'A robot', with: [{ design: ds.robot, start: ['floor', 24] }] }, { design: ds['nota-bot'], label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? ask([g, ...friends]) : ability('notaask').idle(g)) },
  { ...ACT, id: 'nota-grid', title: 'Nota Bot finds the robots', S: 3, w: 64, h: 58, frames: 48, wrap: 8, start: ['floor', 34], longest: 45000, cast: ['nota-bot', 'clawd', 'chrome'],
    about: 'Nine pictures, some of them of whoever is about. It finds every robot but one.',
    rows: ds => [{ design: ds['nota-bot'], label: '', with: [{ design: ds.clawd, start: ['floor', 10] }, { design: ds.chrome, start: ['floor', 56] }] }], run: g => ability('notagrid').idle(g) },
  { ...ACT, id: 'nota-word', title: 'Nota Bot loses a word', S: 3, w: 76, h: 34, frames: 48, wrap: 6, start: ['floor', 14], longest: 40000, cast: ['nota-bot'],
    about: 'It pulls out its label, so that everybody can read what it is not. Then a word comes off.',
    rows: ds => [{ design: ds['nota-bot'], label: '' }], run: g => ability('notaword').idle(g) },
  { ...ACT, id: 'nota-tiles', title: 'Nota Bot goes in nine tiles', S: 3, w: 104, h: 64, frames: 40, wrap: 8, start: ['floor', 18], blocks: [[66, 102, 26]], cast: ['nota-bot'],
    about: 'Over there it is put together again. Not quite right the first time.',
    rows: ds => [{ design: ds['nota-bot'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'notatiles') },
  { ...ACT, id: 'nota-walk', title: 'Nota Bot ticks off its steps', S: 4, w: 76, h: 28, frames: 12, wrap: 6, start: ['floor', 12], cast: ['nota-bot'],
    about: 'One, two, three, four.',
    rows: ds => [{ design: ds['nota-bot'], label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'nota-pest', title: 'Nota Bot and a bug', S: 3, w: 84, h: 34, frames: 24, wrap: 8, start: ['floor', 26], cast: ['nota-bot'],
    about: 'It thinks about it for a moment, and crosses it out.',
    rows: ds => [{ design: ds['nota-bot'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('notacross').attack(g, mite); } } },
  { ...ACT, id: 'nota-hop', title: 'Nota Bot when you click on it', S: 4, w: 40, h: 32, frames: 20, wrap: 10, start: ['floor', 18], cast: ['nota-bot'],
    about: 'Off, on. Off, on.',
    rows: ds => [{ design: ds['nota-bot'], label: '' }], run: g => acts.happyHop(g) },
  { ...ACT, id: 'nota-sleep', title: 'Nota Bot asleep', S: 4, w: 48, h: 32, frames: 40, wrap: 8, start: ['floor', 20], cast: ['nota-bot'],
    about: 'Please wait. The ring goes slower and slower. And then something comes out of its head.',
    rows: ds => [{ design: ds['nota-bot'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 12000, bed: false }) },
  // Cthulhu (abilities/oldoneparts.js, oldonecall.js, oldonestars.js, oldonetap.js, oldonerise.js, oldonetread.js, oldoneshadow.js, oldonedream.js).
  { ...ACT, id: 'cthulhu-call', title: 'Cthulhu calls', S: 2, w: 120, h: 40, frames: 72, wrap: 8, start: ['floor', 60], longest: 45000, cast: ['cthulhu', 'clawd', 'chrome', 'terminal'],
    about: 'Its friends drift over in a trance and bow. Then they wake up, and there is something very small in front of them. Alone, they are only late.',
    rows: ds => [{ design: ds.cthulhu, label: 'With\nfriends', with: [{ design: ds.clawd, start: ['floor', 104] }, { design: ds.chrome, start: ['floor', 12] }, { design: ds.terminal, start: ['floor', 82] }] }, { design: ds.cthulhu, label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? summoned([g, ...friends]) : ability('oldonecall').idle(g)) },
  { ...ACT, id: 'cthulhu-stars', title: 'Cthulhu straightens the stars', S: 3, w: 80, h: 64, frames: 63, wrap: 9, start: ['floor', 40], longest: 45000, cast: ['cthulhu'],
    about: 'One here, and then one there slips off again. And then they are right, and it is the end of the world. Nearly.',
    rows: ds => [{ design: ds.cthulhu, label: '' }], run: g => ability('oldonestars').idle(g) },
  { ...ACT, id: 'cthulhu-tap', title: 'Cthulhu taps on the shoulder', S: 3, w: 84, h: 40, frames: 63, wrap: 9, start: ['floor', 24], longest: 45000, cast: ['cthulhu', 'chrome'],
    about: 'Nobody there. And again. Then the friend is quicker, and the feeler waves. Alone, it is only itself.',
    rows: ds => [{ design: ds.cthulhu, label: 'With a\nfriend', with: [{ design: ds.chrome, start: ['floor', 58] }] }, { design: ds.cthulhu, label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? tapped([g, ...friends]) : ability('oldonetap').idle(g)) },
  { ...ACT, id: 'cthulhu-rise', title: 'Cthulhu rises from the deep', S: 3, w: 104, h: 70, frames: 42, wrap: 6, start: ['floor', 18], blocks: [[66, 102, 26]], cast: ['cthulhu'],
    about: 'Down behind the edge, slowly. Somewhere else a feeler comes up first and has a feel round, then its eyes, and then all of it, on the second try.',
    rows: ds => [{ design: ds.cthulhu, label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'oldonerise') },
  { ...ACT, id: 'cthulhu-walk', title: 'Cthulhu strides along', S: 4, w: 76, h: 28, frames: 18, wrap: 6, start: ['floor', 12], cast: ['cthulhu'],
    about: 'As if it were a mile high.',
    rows: ds => [{ design: ds.cthulhu, label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'cthulhu-pest', title: 'Cthulhu and a bug', S: 3, w: 100, h: 66, frames: 40, wrap: 8, start: ['floor', 42], cast: ['cthulhu'],
    about: 'It lifts one little finger. Behind it something very big does the same.',
    rows: ds => [{ design: ds.cthulhu, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('oldoneshadow').attack(g, mite); } } },
  { ...ACT, id: 'cthulhu-sleep', title: 'Cthulhu asleep', S: 4, w: 60, h: 56, frames: 40, wrap: 8, start: [0, 28], blocks: [[2, 58, 10]], cast: ['cthulhu', 'clawd'],
    about: 'Dead but dreaming. Bubbles come up out of the deep, and in every one of them somebody is bowing.',
    rows: ds => [{ design: ds.cthulhu, label: '', with: [{ design: ds.clawd, start: [0, 8] }] }], run: g => acts.sleep(g, () => true, { minMs: 12000, bed: false }) },
  // Mona Lisa (abilities/monaeyes.js, monaparts.js, monaframe.js, monamissing.js, monastill.js, monastolen.js, monapaints.js, monastilllife.js, monaoneeye.js).
  { ...ACT, id: 'mona-eyes', title: 'Mona Lisa and the pointer', S: 5, w: 64, h: 40, frames: 14, wrap: 7, start: ['floor', 32], cast: ['mona-lisa'],
    about: 'Her eyes never leave it. While it moves near her she is quite serious. Once it has been still for a while, there is the smile.',
    rows: ds => [{ design: ds['mona-lisa'], label: '' }], run: monaWatches },
  { ...ACT, id: 'mona-travel', title: 'Mona Lisa walks into another picture', S: 3, w: 104, h: 70, frames: 30, wrap: 6, start: ['floor', 18], blocks: [[66, 102, 26]], cast: ['mona-lisa'],
    about: 'Out of the one on this wall, and into the one over there.',
    rows: ds => [{ design: ds['mona-lisa'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'monaframe') },
  { ...ACT, id: 'mona-missing', title: 'Mona Lisa finds that something is missing', S: 3, w: 72, h: 42, frames: 48, wrap: 8, start: ['floor', 24], longest: 30000, cast: ['mona-lisa'],
    about: 'She climbs out of her picture to see how it looks from over there. A nice sky. A nice bridge.',
    rows: ds => [{ design: ds['mona-lisa'], label: '' }], run: g => ability('monamissing').idle(g) },
  { ...ACT, id: 'mona-visitor', title: 'Mona Lisa has a visitor', S: 3, w: 72, h: 42, frames: 56, wrap: 8, start: ['floor', 24], longest: 30000, cast: ['mona-lisa', 'clawd'],
    about: 'Nothing moves in a painting, as long as somebody is looking. Alone, she does it as long as you are not.',
    rows: ds => [{ design: ds['mona-lisa'], label: 'With a\nfriend', with: [{ design: ds.clawd, start: ['floor', 56] }] }, { design: ds['mona-lisa'], label: 'Alone' }],
    run: (g, w, friends) => monaVisit([g, ...friends]) },
  { ...ACT, id: 'mona-stolen', title: 'Mona Lisa is stolen', S: 3, w: 104, h: 42, frames: 60, wrap: 6, start: ['floor', 24], longest: 40000, cast: ['mona-lisa', 'fox'],
    about: 'A friend looks left, looks right, and walks off with her, as somebody did in 1911. She walks home. Alone, she has to steal herself.',
    rows: ds => [{ design: ds['mona-lisa'], label: 'With a\nfriend', with: [{ design: ds.fox, start: ['floor', 46] }] }, { design: ds['mona-lisa'], label: 'Alone' }],
    run: (g, w, friends) => monaSteal([g, ...friends]) },
  { ...ACT, id: 'mona-paints', title: 'Mona Lisa paints a portrait', S: 3, w: 84, h: 42, frames: 48, wrap: 8, start: ['floor', 42], longest: 30000, cast: ['mona-lisa', 'clawd', 'chrome'],
    about: 'A good likeness, with her hair, her hands and her smile. Alone, she paints whoever is there.',
    rows: ds => [{ design: ds['mona-lisa'], label: 'Clawd', with: [{ design: ds.clawd, start: ['floor', 66] }] }, { design: ds['mona-lisa'], label: 'Chromie', with: [{ design: ds.chrome, start: ['floor', 66] }] }, { design: ds['mona-lisa'], label: 'Alone' }],
    run: (g, w, friends) => monaPortrait([g, ...friends]) },
  { ...ACT, id: 'mona-pest', title: 'Mona Lisa and a bug', S: 3, w: 84, h: 42, frames: 32, wrap: 8, start: ['floor', 24], cast: ['mona-lisa'],
    about: 'Her frame lands round it. A still life.',
    rows: ds => [{ design: ds['mona-lisa'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('monastilllife').attack(g, mite); } } },
  { ...ACT, id: 'mona-sleep', title: 'Mona Lisa asleep', S: 4, w: 48, h: 42, frames: 40, wrap: 8, start: ['floor', 24], cast: ['mona-lisa'],
    about: 'On the wall, and it is night in the picture, too. One eye stays on duty.',
    rows: ds => [{ design: ds['mona-lisa'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 11000, bed: false }) },
  // The White Rabbit (abilities/lateparts.js, hurry.js, bylate.js, downwell.js, fallin.js, herald.js, eatme.js, umbrellanap.js).
  { ...ACT, id: 'rabbit-late', title: 'The White Rabbit checks the time', S: 3, w: 84, h: 44, frames: 64, wrap: 8, start: ['floor', 28], longest: 45000, cast: ['white-rabbit'],
    about: 'His watch is right. He loses a glove, runs back for it, loses the watch, runs back for it. And then it was yesterday.',
    rows: ds => [{ design: ds['white-rabbit'], label: '' }], run: g => ability('bylate').idle(g) },
  { ...ACT, id: 'rabbit-well', title: 'The White Rabbit goes down the rabbit hole', S: 3, w: 104, h: 76, frames: 40, wrap: 8, start: ['floor', 18], blocks: [[66, 102, 26]], cast: ['white-rabbit'],
    about: 'He has no time to look where he is going. Then he comes down over there, slowly, past the shelves.',
    rows: ds => [{ design: ds['white-rabbit'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'downwell') },
  { ...ACT, id: 'rabbit-followed', title: 'Somebody follows the White Rabbit', S: 3, w: 84, h: 46, frames: 72, wrap: 8, start: ['floor', 24], longest: 45000, cast: ['white-rabbit', 'clawd', 'fox'],
    about: 'So slowly that there is time to look into a jar. It is empty. Alone, he comes out where he was before.',
    rows: ds => [{ design: ds['white-rabbit'], label: 'With a\nfriend', with: [{ design: ds.fox, start: ['floor', 60] }] }, { design: ds['white-rabbit'], label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? followed([g, ...friends]) : ability('fallin').idle(g)) },
  { ...ACT, id: 'rabbit-court', title: 'The White Rabbit holds court', S: 3, w: 84, h: 40, frames: 72, wrap: 8, start: ['floor', 24], longest: 45000, cast: ['white-rabbit', 'chrome'],
    about: 'Who stole the tarts? Alone, he announces somebody who is late.',
    rows: ds => [{ design: ds['white-rabbit'], label: 'With a\nfriend', with: [{ design: ds.chrome, start: ['floor', 60] }] }, { design: ds['white-rabbit'], label: 'Alone' }],
    run: (g, w, friends) => tartTrial([g, ...friends]) },
  { ...ACT, id: 'rabbit-walk', title: 'The White Rabbit in a hurry', S: 4, w: 76, h: 28, frames: 18, wrap: 6, start: ['floor', 12], cast: ['white-rabbit'],
    about: 'Halfway he sees what time it is.',
    rows: ds => [{ design: ds['white-rabbit'], label: '' }], run: (g, w) => travelTo(floorSpot(62, w), g, 'walk') },
  { ...ACT, id: 'rabbit-pest', title: 'The White Rabbit and a bug', S: 3, w: 84, h: 34, frames: 32, wrap: 8, start: ['floor', 26], cast: ['white-rabbit'],
    about: 'A small cake. It makes whoever eats it smaller.',
    rows: ds => [{ design: ds['white-rabbit'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('eatme').attack(g, mite); } } },
  { ...ACT, id: 'rabbit-sleep', title: 'The White Rabbit asleep', S: 4, w: 48, h: 44, frames: 40, wrap: 8, start: ['floor', 24], cast: ['white-rabbit'],
    about: 'In his umbrella, under his watch. He runs in his sleep, too.',
    rows: ds => [{ design: ds['white-rabbit'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 12000, bed: false }) },
  // Humpty Dumpty (abilities/humptyparts.js, greatfall.js, paysextra.js, grinmeets.js, kingshorse.js, offthewall.js, eggcup.js, eggwaddle.js).
  { ...ACT, id: 'humpty-falls', title: 'Humpty Dumpty never falls', S: 3, w: 84, h: 46, frames: 80, wrap: 8, start: ['floor', 42], longest: 60000, cast: ['humpty-dumpty', 'fox', 'chrome'],
    about: 'With two friends, and with the King\'s men. His face is the wrong way up at first.',
    rows: ds => [{ design: ds['humpty-dumpty'], label: 'With two\nfriends', with: [{ design: ds.fox, start: ['floor', 12] }, { design: ds.chrome, start: ['floor', 72] }] }, { design: ds['humpty-dumpty'], label: 'Alone' }],
    run: (g, w, friends) => humptyFalls([g, ...friends]) },
  { ...ACT, id: 'humpty-word', title: 'Humpty Dumpty pays a word extra', S: 3, w: 92, h: 40, frames: 80, wrap: 8, start: ['floor', 18], longest: 60000, cast: ['humpty-dumpty', 'clawd'],
    about: 'It had no idea that it means that. Whoever watches isn\'t a word.',
    rows: ds => [{ design: ds['humpty-dumpty'], label: 'With a\nfriend', with: [{ design: ds.clawd, start: ['floor', 76] }] }, { design: ds['humpty-dumpty'], label: 'Alone' }],
    run: (g, w, friends) => aWordPaid([g, ...friends]) },
  { ...ACT, id: 'humpty-smile', title: 'Humpty Dumpty smiles too much', S: 4, w: 48, h: 40, frames: 48, wrap: 8, start: ['floor', 24], longest: 30000, cast: ['humpty-dumpty'],
    about: 'The ends of it meet behind, and the top comes off. Somebody lives in there.',
    rows: ds => [{ design: ds['humpty-dumpty'], label: '' }], run: g => ability('grinmeets').idle(g) },
  { ...ACT, id: 'humpty-horse', title: 'Humpty Dumpty on the King\'s horse', S: 3, w: 104, h: 76, frames: 32, wrap: 8, start: ['floor', 18], blocks: [[66, 102, 26]], cast: ['humpty-dumpty'],
    about: 'It goes as it does in chess, and never straight there.',
    rows: ds => [{ design: ds['humpty-dumpty'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'kingshorse') },
  { ...ACT, id: 'humpty-walk', title: 'Humpty Dumpty gets along', S: 3, w: 84, h: 28, frames: 24, wrap: 8, start: ['floor', 12], cast: ['humpty-dumpty'],
    about: 'A short way he waddles, a longer one he rolls.',
    rows: ds => [{ design: ds['humpty-dumpty'], label: 'Short', setup: me => { me.goal = 34; } }, { design: ds['humpty-dumpty'], label: 'Longer', setup: me => { me.goal = 70; } }], run: (g, w) => travelTo(floorSpot(g.me.goal, w), g, 'walk') },
  { ...ACT, id: 'humpty-pest', title: 'Humpty Dumpty and a bug', S: 3, w: 84, h: 44, frames: 32, wrap: 8, start: ['floor', 26], cast: ['humpty-dumpty'],
    about: 'This once he falls on purpose.',
    rows: ds => [{ design: ds['humpty-dumpty'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('offthewall').attack(g, mite); } } },
  { ...ACT, id: 'humpty-sleep', title: 'Humpty Dumpty asleep', S: 4, w: 48, h: 40, frames: 48, wrap: 8, start: ['floor', 24], cast: ['humpty-dumpty'],
    about: 'In an egg cup, between two soldiers of toast. One of them keeps looking at him.',
    rows: ds => [{ design: ds['humpty-dumpty'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 14000, bed: false }) },
  { ...ACT, id: 'koban-windfall', title: 'Koban calls a windfall', S: 3, w: 77, h: 42, frames: 30, wrap: 6, start: ['floor', 25],
    cast: ['lucky-cat', 'midas'], previewFor: 'lucky-cat',
    about: 'A coin for a guest. Then another. Then one they both have to make room for.',
    rows: ds => [{ design: ds['lucky-cat'], label: '', with: [{ design: ds.midas, start: ['floor', 60] }] }],
    run: (g, w, friends) => kobanWelcome([g, ...friends]) },
  { ...ACT, id: 'koban-repair', title: 'Koban mends a crack with gold', S: 4, w: 46, h: 29, frames: 24, wrap: 6, start: ['floor', 24],
    cast: ['lucky-cat'], previewFor: 'lucky-cat',
    about: 'The gold climbs the crack from the foot up.',
    rows: ds => [{ design: ds['lucky-cat'], label: '' }], run: g => ability('kobanrepair').idle(g) },
  { ...ACT, id: 'koban-travel', title: 'Koban hails a coin', S: 3, w: 85, h: 55, frames: 24, wrap: 6, start: ['floor', 30], blocks: [[57, 84, 23]],
    cast: ['lucky-cat'], previewFor: 'lucky-cat',
    about: 'One gold coin arrives edge-on and lifts the whole little statue to the next shelf.',
    rows: ds => [{ design: ds['lucky-cat'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 70, w), g, 'kobanslide') },

  { ...ACT, id: 'nutcracker-march', title: 'The Nutcracker on parade', S: 4, w: 60, h: 26, frames: 16, wrap: 4, start: ['floor', 12], cast: ['nutcracker'],
    about: 'Right up to the stop, and down come the boots together.',
    rows: ds => [{ design: ds.nutcracker, label: '' }], run: (g, w) => travelTo(floorSpot(46, w), g, 'walk') },
  { ...ACT, id: 'nutcracker-walnut', title: 'The Nutcracker cracks a walnut', S: 4, w: 64, h: 36, frames: 24, wrap: 6, start: ['floor', 18], cast: ['nutcracker', 'bit'],
    about: 'Up goes the lever, down comes the jaw. Bit gets the kernel.',
    rows: ds => [{ design: ds.nutcracker, label: 'Bit', with: [{ design: ds.bit, start: ['floor', 46] }] }, { design: ds.nutcracker, label: 'Alone' }],
    run: (g, w, friends) => shareWalnut([g, ...friends]) },
  { ...ACT, id: 'nutcracker-king', title: 'The Nutcracker and the Mouse King', S: 4, w: 54, h: 36, frames: 36, wrap: 6, start: ['floor', 27], cast: ['nutcracker'],
    about: 'The Mouse King steals his moustache. It tickles.',
    rows: ds => [{ design: ds.nutcracker, label: '' }], run: g => ability('mouseking').idle(g) },
  { ...ACT, id: 'nutcracker-shot', title: 'The Nutcracker and a pest', S: 3, w: 80, h: 32, frames: 24, wrap: 6, start: ['floor', 22], cast: ['nutcracker'],
    about: 'He loads a walnut and fires the kernel.',
    rows: ds => [{ design: ds.nutcracker, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('walnutshot').attack(g, mite); } } },
  { ...ACT, id: 'nutcracker-cannon', title: 'The Nutcracker and his toy cannon', S: 3, w: 104, h: 84, frames: 30, wrap: 6, start: ['floor', 16], blocks: [[64, 102, 36]], cast: ['nutcracker'],
    about: 'A salute, in he climbs, and nothing. He has a look. Boom! His moustache comes after him by itself.',
    rows: ds => [{ design: ds.nutcracker, label: '' }], run: (g, w) => travelTo(blockSpot(0, 86, w), g, 'toycannon') },
  { ...ACT, id: 'nutcracker-nap', title: 'The Nutcracker asleep on duty', S: 5, w: 40, h: 28, frames: 24, wrap: 6, start: ['floor', 19], cast: ['nutcracker'],
    about: 'A snore comes out, falls back in and cracks in two.',
    rows: ds => [{ design: ds.nutcracker, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 6400, bed: false }) },
  // Robin Hood (abilities/robinparts.js, robinshare.js, robinbush.js, robingold.js, robinrope.js, robinshots.js, robinnap.js).
  { ...ACT, id: 'robin-share', title: 'Robin Hood takes from the rich and gives to the poor', S: 2, w: 132, h: 46, frames: 84, wrap: 7, start: ['floor', 88], longest: 60000, cast: ['robin-hood', 'leprechaun', 'duck', 'fox'],
    about: 'A bush comes creeping up to whoever has the most, and an arrow says thanks. But then the other one is rich. With one friend he finds out sooner, and alone he has two hands.',
    rows: ds => [{ design: ds['robin-hood'], label: 'Rich\nand poor', with: [{ design: ds.leprechaun, start: ['floor', 40] }, { design: ds.duck, start: ['floor', 118] }] },
      { design: ds['robin-hood'], label: 'With one\nfriend', with: [{ design: ds.fox, start: ['floor', 40] }] }, { design: ds['robin-hood'], label: 'Alone' }],
    run: (g, w, friends) => robinShares([g, ...friends]) },
  { ...ACT, id: 'robin-bush', title: 'Robin Hood is a bush', S: 3, w: 84, h: 34, frames: 40, wrap: 8, start: ['floor', 18], longest: 30000, cast: ['robin-hood'],
    about: 'He carries it with him. It creeps along as long as nobody looks.',
    rows: ds => [{ design: ds['robin-hood'], label: '' }], run: g => ability('robinbush').idle(g) },
  { ...ACT, id: 'robin-gold', title: 'Robin Hood practises', S: 3, w: 68, h: 46, frames: 56, wrap: 8, start: ['floor', 16], longest: 30000, cast: ['robin-hood'],
    about: 'Every arrow goes into the end of the one before, until it is too much for the target. He wins the golden arrow. Again.',
    rows: ds => [{ design: ds['robin-hood'], label: '' }], run: g => ability('robingold').idle(g) },
  { ...ACT, id: 'robin-up', title: 'Robin Hood shoots straight up', S: 3, w: 44, h: 60, frames: 30, wrap: 10, start: [0, 17], blocks: [[2, 40, 8]], longest: 30000, cast: ['robin-hood'],
    about: 'Without room for a target. It takes a while.',
    rows: ds => [{ design: ds['robin-hood'], label: '' }], run: g => ability('robingold').idle(g) },
  { ...ACT, id: 'robin-climbs', title: 'Robin Hood climbs his rope', S: 3, w: 76, h: 74, frames: 32, wrap: 8, start: ['floor', 12], blocks: [[34, 74, 46]], cast: ['robin-hood'],
    about: 'An arrow with a rope on it, and up he goes, hand over hand.',
    rows: ds => [{ design: ds['robin-hood'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 54, w), g, 'robinrope') },
  { ...ACT, id: 'robin-balances', title: 'Robin Hood walks along his rope', S: 3, w: 104, h: 56, frames: 36, wrap: 6, start: ['floor', 12], blocks: [[70, 102, 20]], cast: ['robin-hood'],
    about: 'Where it is not steep, with his bow for balance. Nearly.',
    rows: ds => [{ design: ds['robin-hood'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 86, w), g, 'robinrope') },
  { ...ACT, id: 'robin-slides', title: 'Robin Hood slides down his rope', S: 3, w: 104, h: 70, frames: 30, wrap: 6, start: [0, 16], blocks: [[2, 30, 44]], cast: ['robin-hood'],
    about: 'Hanging from his bow, until his heels are on the ground.',
    rows: ds => [{ design: ds['robin-hood'], label: '' }], run: (g, w) => travelTo(floorSpot(84, w), g, 'robinrope') },
  { ...ACT, id: 'robin-sleep', title: 'Robin Hood asleep', S: 4, w: 48, h: 36, frames: 40, wrap: 8, start: ['floor', 24], cast: ['robin-hood'],
    about: 'Nobody would look for him there. The feather goes up and down.',
    rows: ds => [{ design: ds['robin-hood'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 11000, bed: false }) },
  // The Tin Woodman (abilities/tinparts.js, rustystep.js, kindtree.js, funnelcatch.js, rustsovernight.js, ladybird.js, oilshimself.js, silkheart.js, heartbeat.js).
  { ...ACT, id: 'tin-tree', title: 'The Tin Woodman and a tree', S: 3, w: 104, h: 76, frames: 36, wrap: 6, start: ['floor', 20], blocks: [[66, 102, 30]], cast: ['tin-man'],
    about: 'He is a woodcutter and has an axe. He can\'t. The tree sees him over.',
    rows: ds => [{ design: ds['tin-man'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 86, w), g, 'kindtree') },
  { ...ACT, id: 'tin-tree-down', title: 'The tree lets the Tin Woodman down', S: 3, w: 104, h: 62, frames: 30, wrap: 6, start: [0, 16], blocks: [[2, 44, 26]], cast: ['tin-man'],
    about: 'It bows a little further this time.',
    rows: ds => [{ design: ds['tin-man'], label: '' }], run: (g, w) => travelTo(floorSpot(84, w), g, 'kindtree') },
  { ...ACT, id: 'tin-walk', title: 'The Tin Woodman on his way', S: 3, w: 104, h: 30, frames: 30, wrap: 6, start: ['floor', 12], cast: ['tin-man'],
    about: 'Slower and slower, until he sticks. One drop on the knee.',
    rows: ds => [{ design: ds['tin-man'], label: '' }], run: (g, w) => travelTo(floorSpot(92, w), g, 'walk') },
  { ...ACT, id: 'tin-pest', title: 'The Tin Woodman and a pest', S: 4, w: 64, h: 40, frames: 42, wrap: 7, start: ['floor', 20], cast: ['tin-man'],
    about: 'He can\'t. So the funnel goes over it, and out it shoots at the top. Poor thing.',
    rows: ds => [{ design: ds['tin-man'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('funnelcatch').attack(g, mite); } } },
  { ...ACT, id: 'tin-ladybird', title: 'A ladybird visits the Tin Woodman', S: 4, w: 64, h: 42, frames: 30, wrap: 6, start: ['floor', 38], cast: ['tin-man'],
    about: 'Nobody move. Then he has to creak himself loose to wave.',
    rows: ds => [{ design: ds['tin-man'], label: '' }], run: g => ability('ladybird').idle(g) },
  { ...ACT, id: 'tin-oil', title: 'The Tin Woodman oils himself', S: 5, w: 40, h: 34, frames: 36, wrap: 6, start: ['floor', 18], cast: ['tin-man'],
    about: 'The hat is a funnel. One can see the oil run down inside him.',
    rows: ds => [{ design: ds['tin-man'], label: '' }], run: g => ability('oilshimself').idle(g) },
  { ...ACT, id: 'tin-heart', title: 'The Tin Woodman\'s silk heart', S: 4, w: 70, h: 40, frames: 36, wrap: 6, start: ['floor', 20], cast: ['tin-man', 'scarecrow', 'spider'],
    about: 'It loses sawdust. A friend sews it up. It must be nice to have one, he says.',
    rows: ds => [...[ds.scarecrow, ds.spider].map(friend => ({ design: ds['tin-man'], label: `With\n${friend.name}`, with: [{ design: friend, start: ['floor', 52] }] })), { design: ds['tin-man'], label: 'Alone' }],
    run: (g, w, friends) => mended([g, ...friends]) },
  { ...ACT, id: 'tin-listens', title: 'The Tin Woodman listens for a heart', S: 5, w: 40, h: 30, frames: 36, wrap: 6, start: ['floor', 18], cast: ['tin-man'],
    about: 'Nothing. He looks away, and there it is.',
    rows: ds => [{ design: ds['tin-man'], label: '' }], run: g => ability('heartbeat').idle(g) },
  { ...ACT, id: 'tin-sleep', title: 'The Tin Woodman rusts overnight', S: 4, w: 44, h: 36, frames: 36, wrap: 6, start: ['floor', 20], longest: 60000, cast: ['tin-man'],
    about: 'He never sleeps, he says. In the morning only his eyes move.',
    rows: ds => [{ design: ds['tin-man'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 30000, bed: false }) },
  // The Scarecrow (abilities/strawparts.js, floppystep.js, birdlift.js, haystack.js, polehang.js, birdscare.js, brightidea.js, toomuchstraw.js, chewsstraw.js).
  { ...ACT, id: 'straw-birds', title: 'Birds carry the Scarecrow', S: 3, w: 104, h: 76, frames: 36, wrap: 6, start: ['floor', 20], blocks: [[66, 102, 26]], cast: ['scarecrow'],
    about: 'They let go of him a little too early. He sorts himself out, the wrong way round first.',
    rows: ds => [{ design: ds.scarecrow, label: '' }], run: (g, w) => travelTo(blockSpot(0, 86, w), g, 'birdlift') },
  { ...ACT, id: 'straw-walk', title: 'The Scarecrow on his way', S: 3, w: 104, h: 30, frames: 36, wrap: 6, start: ['floor', 12], cast: ['scarecrow'],
    about: 'As if his joints were string. It never hurts him.',
    rows: ds => [{ design: ds.scarecrow, label: '' }], run: (g, w) => travelTo(floorSpot(92, w), g, 'walk') },
  { ...ACT, id: 'straw-pest', title: 'The Scarecrow and a pest', S: 4, w: 64, h: 40, frames: 42, wrap: 7, start: ['floor', 20], cast: ['scarecrow'],
    about: 'It doesn\'t mind his face. So out with all the straw there is in him.',
    rows: ds => [{ design: ds.scarecrow, label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('haystack').attack(g, mite); } } },
  { ...ACT, id: 'straw-scares', title: 'The Scarecrow scares no birds', S: 4, w: 64, h: 42, frames: 36, wrap: 6, start: ['floor', 32], cast: ['scarecrow'],
    about: 'He does what he can. Then he holds quite still, so as not to scare them.',
    rows: ds => [{ design: ds.scarecrow, label: '' }], run: g => ability('birdscare').idle(g) },
  { ...ACT, id: 'straw-idea', title: 'The Scarecrow has an idea', S: 5, w: 40, h: 42, frames: 36, wrap: 6, start: ['floor', 20], cast: ['scarecrow'],
    about: 'Fire! Phew. So he never finds out.',
    rows: ds => [{ design: ds.scarecrow, label: '' }], run: g => ability('brightidea').idle(g) },
  { ...ACT, id: 'straw-stuffed', title: 'The Scarecrow and too much straw', S: 4, w: 70, h: 34, frames: 42, wrap: 6, start: ['floor', 20], cast: ['scarecrow', 'tin-man', 'clawd'],
    about: 'One has no heart and weeps, the other has no brain and knows what to do. With others it is he who leaks.',
    rows: ds => [...[ds['tin-man'], ds.clawd].map(friend => ({ design: ds.scarecrow, label: `With\n${friend.name}`, with: [{ design: friend, start: ['floor', 50] }] })), { design: ds.scarecrow, label: 'Alone' }],
    run: (g, w, friends) => stuffed([g, ...friends]) },
  { ...ACT, id: 'straw-chews', title: 'The Scarecrow chews a straw', S: 5, w: 40, h: 28, frames: 36, wrap: 6, start: ['floor', 20], cast: ['scarecrow'],
    about: 'It is his own. He puts it back.',
    rows: ds => [{ design: ds.scarecrow, label: '' }], run: g => ability('chewsstraw').idle(g) },
  { ...ACT, id: 'straw-sleep', title: 'The Scarecrow hangs on his pole', S: 4, w: 44, h: 42, frames: 24, wrap: 6, start: ['floor', 20], longest: 40000, cast: ['scarecrow'],
    about: 'The larger eye was never painted a lid. It is meant for the birds.',
    rows: ds => [{ design: ds.scarecrow, label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9000, bed: false }) },
  // Don Quixote (abilities/quixoteparts.js, droopinglance.js, windmill.js, lanceround.js, vigil.js, helmettest.js, smallgiant.js, dulcinea.js, bigbook.js).
  { ...ACT, id: 'quixote-windmill', title: 'Don Quixote charges a windmill', S: 3, w: 104, h: 84, frames: 36, wrap: 6, start: ['floor', 26], blocks: [[66, 102, 36]], cast: ['don-quixote'],
    about: 'A giant, clearly. It picks him up and sets him down one window higher. Won.',
    rows: ds => [{ design: ds['don-quixote'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 86, w), g, 'windmill') },
  { ...ACT, id: 'quixote-walk', title: 'Don Quixote on his way', S: 3, w: 92, h: 34, frames: 20, wrap: 5, start: ['floor', 12], cast: ['don-quixote'],
    about: 'The lance is too long. It sinks, it bumps, up with it again.',
    rows: ds => [{ design: ds['don-quixote'], label: '' }], run: (g, w) => travelTo(floorSpot(74, w), g, 'walk') },
  { ...ACT, id: 'quixote-pest', title: 'Don Quixote and a pest', S: 3, w: 88, h: 34, frames: 30, wrap: 6, start: ['floor', 20], cast: ['don-quixote'],
    about: 'He charges past it and looks for it. The lance comes round after him.',
    rows: ds => [{ design: ds['don-quixote'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('lanceround').attack(g, mite); } } },
  { ...ACT, id: 'quixote-helmet', title: 'Don Quixote tests his helmet', S: 4, w: 64, h: 36, frames: 30, wrap: 6, start: ['floor', 26], cast: ['don-quixote'],
    about: 'One blow, one dent. The second blow he thinks over.',
    rows: ds => [{ design: ds['don-quixote'], label: '' }], run: g => ability('helmettest').idle(g) },
  { ...ACT, id: 'quixote-giant', title: 'Don Quixote and a small giant', S: 3, w: 92, h: 42, frames: 30, wrap: 6, start: ['floor', 18], cast: ['don-quixote'],
    about: 'The lance sticks in the ground and lifts him over. The pinwheel turns on.',
    rows: ds => [{ design: ds['don-quixote'], label: '' }], run: g => ability('smallgiant').idle(g) },
  { ...ACT, id: 'quixote-lady', title: 'Don Quixote and his lady', S: 4, w: 78, h: 42, frames: 30, wrap: 6, start: ['floor', 20], cast: ['don-quixote', 'duck'],
    about: 'Today it is the duck. He doesn\'t wait for an answer.',
    rows: ds => [{ design: ds['don-quixote'], label: 'With a\nfriend', with: [{ design: ds.duck, start: ['floor', 58] }] }, { design: ds['don-quixote'], label: 'Alone' }],
    run: (g, w, friends) => declares([g, ...friends]) },
  { ...ACT, id: 'quixote-book', title: 'Don Quixote reads', S: 5, w: 40, h: 32, frames: 30, wrap: 6, start: ['floor', 19], cast: ['don-quixote'],
    about: 'The golden knight on the cover loses every time. Then he looks at the nearest window.',
    rows: ds => [{ design: ds['don-quixote'], label: '' }], run: g => ability('bigbook').idle(g) },
  { ...ACT, id: 'quixote-sleep', title: 'Don Quixote keeps watch', S: 4, w: 44, h: 38, frames: 30, wrap: 6, start: ['floor', 20], cast: ['don-quixote'],
    about: 'Over his weapons, all night, standing up. He snores.',
    rows: ds => [{ design: ds['don-quixote'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 11000, bed: false }) },
  // Red Riding Hood (abilities/wolfparts.js, baddisguise.js, bigeyes.js, wolfride.js, wolfgulp.js, wolfpillow.js).
  { ...ACT, id: 'red-disguises', title: 'Red Riding Hood and the bad disguises', S: 3, w: 76, h: 40, frames: 56, wrap: 8, start: ['floor', 26], longest: 45000, cast: ['red-hood', 'duck', 'bit'],
    about: 'Her grandmother, somebody else, a tree. She knows every time. Trees like cake, too.',
    rows: ds => [{ design: ds['red-hood'], label: 'With a\nfriend\nabout', with: [{ design: ds.duck, start: ['floor', 66] }] }, { design: ds['red-hood'], label: 'Alone' }],
    run: g => ability('baddisguise').idle(g) },
  { ...ACT, id: 'red-eyes', title: 'Red Riding Hood says what big eyes', S: 3, w: 96, h: 42, frames: 48, wrap: 6, start: ['floor', 62], longest: 45000, cast: ['red-hood', 'duo', 'clawd'],
    about: 'She has met somebody in a nightcap before, so she makes sure. Alone, it is him.',
    rows: ds => [{ design: ds['red-hood'], label: 'With a\nfriend', with: [{ design: ds.duo, start: ['floor', 24] }] }, { design: ds['red-hood'], label: 'A flat\none', with: [{ design: ds.clawd, start: ['floor', 24] }] }, { design: ds['red-hood'], label: 'Alone' }],
    run: (g, w, friends) => redLooks([g, ...friends]) },
  { ...ACT, id: 'red-ride', title: 'Red Riding Hood rides the wolf', S: 3, w: 104, h: 76, frames: 30, wrap: 6, start: ['floor', 18], blocks: [[66, 102, 30]], cast: ['red-hood'],
    about: 'She whistles, and he comes up right under her.',
    rows: ds => [{ design: ds['red-hood'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'wolfride') },
  { ...ACT, id: 'red-ride-along', title: 'Red Riding Hood rides along the ground', S: 2, w: 140, h: 44, frames: 28, wrap: 7, start: ['floor', 16], cast: ['red-hood'],
    about: 'In a few leaps.',
    rows: ds => [{ design: ds['red-hood'], label: '' }], run: (g, w) => travelTo(floorSpot(122, w), g, 'wolfride') },
  { ...ACT, id: 'red-pest', title: 'Red Riding Hood, the wolf and a bug', S: 3, w: 104, h: 48, frames: 42, wrap: 6, start: ['floor', 32], cast: ['red-hood'],
    about: 'He has swallowed it before she has said anything. He drops it.',
    rows: ds => [{ design: ds['red-hood'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('wolfgulp').attack(g, mite); } } },
  { ...ACT, id: 'red-sleep', title: 'Red Riding Hood asleep', S: 4, w: 56, h: 36, frames: 32, wrap: 8, start: ['floor', 24], cast: ['red-hood'],
    about: 'He is her pillow, and his tail is the blanket.',
    rows: ds => [{ design: ds['red-hood'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9000, bed: false }) },
  // Puss in Boots (abilities/pussparts.js, bootsahead.js, bootsfirst.js, bagtrap.js, bootnap.js, carabas.js, ogremouse.js, claimsit.js).
  { ...ACT, id: 'puss-marquis', title: 'Puss in Boots names a marquis', S: 3, w: 84, h: 38, frames: 32, wrap: 8, start: ['floor', 52], longest: 20000, cast: ['puss-in-boots', 'clawd'],
    about: 'There is no such man. The friend has never heard of him, either. Alone he looks up with one eye whether that was low enough.',
    rows: ds => [{ design: ds['puss-in-boots'], label: 'With a\nfriend', with: [{ design: ds.clawd, start: ['floor', 22] }] }, { design: ds['puss-in-boots'], label: 'Alone' }],
    run: (g, w, friends) => (friends.length ? marquis([g, ...friends]) : ability('carabas').idle(g)) },
  { ...ACT, id: 'puss-ogre', title: 'Puss in Boots and the ogre', S: 3, w: 84, h: 38, frames: 32, wrap: 8, start: ['floor', 42], longest: 20000, cast: ['puss-in-boots'],
    about: 'He can turn into anything. Nobody has asked him about the small things yet.',
    rows: ds => [{ design: ds['puss-in-boots'], label: '' }], run: g => ability('ogremouse').idle(g) },
  { ...ACT, id: 'puss-sign', title: 'Puss in Boots puts up a sign', S: 3, w: 64, h: 36, frames: 24, wrap: 8, start: ['floor', 28], longest: 20000, cast: ['puss-in-boots'],
    about: 'All this is his. And he meant to lean on it, all the time.',
    rows: ds => [{ design: ds['puss-in-boots'], label: '' }], run: g => ability('claimsit').idle(g) },
  { ...ACT, id: 'puss-boots', title: 'Puss in Boots: the boots go first', S: 3, w: 104, h: 76, frames: 24, wrap: 6, start: ['floor', 26], blocks: [[66, 102, 30]], cast: ['puss-in-boots'],
    about: 'They wait for him over there, and one of them taps.',
    rows: ds => [{ design: ds['puss-in-boots'], label: '' }], run: (g, w) => travelTo(blockSpot(0, 84, w), g, 'bootsfirst') },
  { ...ACT, id: 'puss-walk', title: 'Puss in Boots walks', S: 3, w: 64, h: 32, frames: 24, wrap: 8, start: ['floor', 14], cast: ['puss-in-boots'],
    about: 'The boots are a little too large, and a beat ahead of him.',
    rows: ds => [{ design: ds['puss-in-boots'], label: '' }], run: (g, w) => travelTo(floorSpot(50, w), g, 'walk') },
  { ...ACT, id: 'puss-pest', title: 'Puss in Boots, his bag and a bug', S: 3, w: 84, h: 38, frames: 32, wrap: 8, start: ['floor', 30], cast: ['puss-in-boots'],
    about: 'He is not even looking.',
    rows: ds => [{ design: ds['puss-in-boots'], label: '' }],
    run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await ability('bagtrap').attack(g, mite); } } },
  { ...ACT, id: 'puss-sleep', title: 'Puss in Boots asleep', S: 4, w: 52, h: 42, frames: 32, wrap: 8, start: ['floor', 26], cast: ['puss-in-boots'],
    about: 'He owns no bed. He owns boots.',
    rows: ds => [{ design: ds['puss-in-boots'], label: '' }], run: g => acts.sleep(g, () => true, { minMs: 9000, bed: false }) },
];

// Two companions for a fight strip, the first where the strip starts and the other further on,
// and maybe a third watching from the left.
const duelists = (ds, a, b, fan = null, at = 74) => ({ design: ds[a], label: `${ds[a].name}\nvs ${ds[b].name}`,
  with: [{ design: ds[b], start: ['floor', at] }, ...(fan ? [{ design: ds[fan], start: ['floor', 7] }] : [])] });
const pictureOf = world => ({ x1: 6 * world.S, x2: world.w - 6 * world.S });

// Each pair has its own strip. The ability's stand determines the third mark.
export function togetherStrip({ id, title, pair: [a, b], foe, stand = 'beside', design, ...options }) {
  return {
    ...DUEL, id, title, S: 3, w: 168, h: 82, frames: 18, whole: true,
    start: ['floor', 66], cast: [a, b, foe], ...options,
    rows: ds => [{ design: design?.(ds) ?? ds[a], label: `${ds[a].name} and ${ds[b].name}`, with: [
      { design: ds[b], start: ['floor', stand === 'across' ? 141 : 24] }, { design: ds[foe], start: ['floor', 104] },
    ] }],
    run: async (g, w, [friend, opponent]) => {
      if (!await fights.togetherOnce(g, friend, opponent, { area: pictureOf(w), ledges: () => [FLOOR] })) {
        throw new Error('The pair could not start its attack');
      }
    },
  };
}
async function duelIn(g, foe, fan, world) {
  const fight = fights.duel(g, foe, { hits: [3, 3], area: pictureOf(world), ledges: () => [FLOOR] });
  await Promise.all([fight, fan && fights.watch(fan, fights.duelOn())]);
}
// Struck by an attack outside a fight (Ares's wrath in its strip): it goes down like one beaten in a duel. held: the attack has hold
// of it, or takes hold of it now, and it goes down once it is let go of and stands on something again.
const knockedOut = (tokens, held = false) => target => {
  const g = tokens.find(t => t.me === target);
  if (!g) return false;
  const down = async () => {
    if (held) do await tick(g); while (target.moving || !target.anchor);
    await fights.goDown(g);
  };
  down().catch(() => {});
  return true;
};
// The big attack of one god on another, who gets away (getaway.js). The pictures begin right before that.
async function missedBy(move, g, foe, world) {
  const { me } = foe, S = env.S, here = () => ({ x: me.x, y: me.y });
  const span = () => { const room = Math.max(...spanOf(me).map(Math.abs)) * me.s + 2 * S; return { lo: room, hi: world.w - room, g: FLOOR.geom() }; };
  const face = (c, o) => { const dir = Math.sign(o.x - c.x) || 1; if (c.design.body.side?.art) setShape(c, 'side', 'side', dir); c.pose.eyes = dir > 0 ? 'right' : 'left'; };
  const ways = move.clear(g.me, me), home = { x: g.me.x, y: g.me.y }, way = () => findWay(me, g.me, here(), ways, { span, crowded: () => false, home, ledges: [FLOOR] });
  let gone = null;
  if (!way()) throw new Error(`${me.design.name} has no way out`);
  Object.assign(me.pose, { eyes: 'wide', armL: 'up', armR: 'up' });
  await move.ultra(g, [me], () => { throw new Error('It struck one that has got away'); }, (target, ms) => {
    const place = here();
    world.begins();
    gone = getAway(foe, g.me, place, way(), ms, { face, drop: run => fallDown(run, { dropped: true }) });
    gone.catch(() => {});
    return place;
  });
  if (!gone) throw new Error('It never asked');
  await gone;
}
// Its strip: `at` is where the one with the attack stands, and rows are [who gets away, where from, what the row is called].
function missedStrip(move, id, title, who, at, w, h, about, rows) {
  return { ...DUEL, id: `${id}-missed`, title: `${title}: missed`, S: 2, w, h, frames: 18, whole: true, start: ['floor', at], cast: [who, ...new Set(rows.map(([foe]) => foe))], about,
    rows: ds => rows.map(([foe, from, label]) => ({ design: ds[who], label: `${ds[who].name}\n${label}`, with: [{ design: ds[foe], start: ['floor', from] }] })),
    run: (g, world, [foe]) => missedBy(move, g, foe, world) };
}
// One row per attack (the first companion with it), the target close by or, for one that
// attacks from afar, further off.
function attackRows(ds) {
  const seen = new Set(), rows = [];
  for (const d of Object.values(ds)) {
    const style = attackStyle(d);
    if (seen.has(style)) continue;
    seen.add(style);
    const foe = d.id === 'clawd' ? ds.terminal : ds.clawd, far = ability(style)?.range === 'far';
    rows.push({ design: d, label: `${d.name}\n(${style})`, with: [{ design: foe, start: ['floor', far ? 68 : 18 + Math.ceil(sizeOf(d).w / 2) + 10] }] });
  }
  return rows;
}

// It turns evil and goes after the other: a duel, or the other `runs` (its switch for fights off).
// Then (unless it was beaten) it prowls a little and calms down.
async function evilIn(g, victim, world, { runs = false } = {}) {
  const area = pictureOf(world);
  let fled = null;
  if (runs) victim.me.does = { ...victim.me.does, 'fight.duel': false };
  await fights.turnEvil(g, 8000);
  if (!runs) await fights.duel(g, victim, { hits: [3, 3], area, ledges: () => [FLOOR] });
  else await fights.hunt(g, { victims: [victim.me], area, duelWith: () => {}, scare: (T, E) => { fled = fights.runFrom(victim, E, area); } });
  await fled;
  while (g.me.evil) await fights.hunt(g, { victims: [], area });
}

// The way it would most likely take: its own way if it has one (one that only goes down doesn't
// count for going up), else the general way it prefers.
function preferredWay(me, dir) {
  const own = ownTravel(me.design).find(w => can(me, w) && !(dir === 'up' && ability(w)?.down));
  return own || generalWay(me, dir) || 'hop';
}

// One strip per dance move, with every companion that has the move.
function danceStrips(designs) {
  const companions = Object.values(designs).map(d => makeCompanion(d, 1));
  const names = [...new Set(companions.flatMap(c => movesFor(c, true).map(([m]) => m)))];
  return names.map(move => ({
    ...ACT, id: `dance-${move}`, title: `Dance: ${move}`, h: 34, ms: 4 * (60000 / BPM), frames: 8,
    about: `One bar (four beats at ${BPM} BPM) of the "${move}" move, under the dancer's own spotlight.`,
    rows: () => companions.filter(c => movesFor(c, true).some(([m]) => m === move)).map(c => ({ design: c.design, label: c.design.name })),
    run: g => dance(g, music(), 4, move),
  }));
}

// Dances somebody made (danceIn in plays.js), as the editor begins them, beside somebody without one: from the front, from the side,
// and a wide one close to its neighbor.
const DANCES_MADE = [['clawd', 'wave', 'front', 'bit'], ['dog', 'hop', 'side', 'duck'], ['docker', 'breathe', 'side', 'clawd']];
const danceMadeStrip = {
  ...ACT, id: 'dance-made', title: 'Dances somebody made', w: 56, h: 34, ms: 8 * (60000 / BPM), frames: 18, wrap: 9, start: ['floor', 17], cast: [...new Set(DANCES_MADE.flatMap(([id, , , friend]) => [id, friend]))],
  about: 'Two bars, one a line. The left one has a dance somebody made: a ready move first, then that one, its pictures on the beat. The right one has none and dances ready moves.',
  rows: ds => DANCES_MADE.map(([id, way, view, friend]) => {
    const { design } = effective(ds[id], { animations: [madeOf(ds[id], way, 'dance', { view })] }, error => { throw error; });
    return { design, label: `${design.name}\nbeside\n${ds[friend].name}`, with: [{ design: ds[friend], start: ['floor', 41] }] };
  }),
  run: (g, world, [friend]) => { const party = music(); return Promise.all([dance(g, party, 8), dance(friend, party, 8)]); },
};

function momentStrip(as, title, about, run, options = {}) {
  const { way, view = 'front', sample = 'bit', ...strip } = options;
  return {
    ...ACT, id: `${as}-made`, title, about, cast: [sample], w: 70, h: 42, start: ['floor', 17], run, ...strip,
    rows: designs => {
      const base = designs[sample], animation = way ? madeOf(base, way, as, { view }) : leaningOf(base, as, { view });
      const { design, rests } = effective(base, { animations: [animation], plays: { [as]: animation.play.id } }, error => { throw error; });
      if (rests.length) throw new Error(`${as}: the animation rests (${rests[0].why})`);
      return [{ design, label: design.name }];
    },
  };
}
const momentStrips = [
  momentStrip('hop', 'A hop somebody made', 'The picture follows the small jump between two spots.',
    g => travelTo({ ledge: FLOOR, dx: 38 * g.me.s, rest: 'stand' }, g, 'hop', true), { frames: 8, ms: 750 }),
  momentStrip('travel', 'A trip somebody made', 'The pictures repeat as it glides up to a ledge.',
    (g, world) => travelTo(blockSpot(0, 52, world), g, ownTravel(g.me.design).at(-1)),
    { way: 'breathe', view: 'side', h: 58, blocks: [[36, 68, 23]], frames: 12, ms: 2900 }),
  momentStrip('pointer', 'Pointer play somebody made', 'It goes beside the pointer, faces it and plays its pictures.',
    async (g, world) => {
      resetPointer();
      pretendPointer(g, world, [[0, 42, 24], [0.01, 42.01, 24], [60, 42.01, 24]]).catch(() => {});
      await playWithPointer(g, { shown: true });
    }, { way: 'hop', frames: 14, wrap: 7, ms: 6600 }),
  momentStrip('win', 'A victory somebody made', 'It plays whole rounds of its victory animation.',
    g => playsFor(g.me.design).winIn(playNow(g.me, 'win'), g, 1),
    { sample: 'clawd', way: 'wave', frames: 10, ms: 2120 }),
  momentStrip('lose', 'A defeat somebody made', 'Its pictures play once before it pops.',
    g => fights.defeat(g, null, null), { frames: 10, ms: 850 }),
];

// Attacks somebody drew for a companion's duels, on another companion: drawn back, a long arm out, and back again.
const leans = (rows, by) => rows.map((row, r) => (r >= rows.length / 2 || !by ? row : by > 0 ? '.'.repeat(by) + row.slice(0, -by) : row.slice(-by) + '.'.repeat(-by)));
const FIGHTS_MADE = [['bit', 'dino', 50, 'hits'], ['bit', 'dino', 50, 'and misses', { fate: 'out', way: 'back' }], ['clawd', 'bit', 10, 'hits'], ['fox', 'cerberus', 54, 'hits', null, { main: true }], ['bit', 'bee', 50, 'hits', null, { arm: 14 }]];
const fightMadeStrip = {
  ...ACT, id: 'fight-made', title: 'Attacks somebody drew', S: 3, w: 70, h: 40, frames: 16, wrap: 8, start: ['floor', 28], longest: 20000, cast: [...new Set(FIGHTS_MADE.flatMap(([id, foe]) => [id, foe]))],
  about: 'One of the pictures hits. The companion goes over until that one touches the other, and the blow lands there. When the other gets out of the way, it goes past.',
  rows: ds => FIGHTS_MADE.map(([id, foe, at, what, how, looks]) => {
    const file = fightOf(ds[id], { times: [200, 260, 160], hit: 1, arm: 6, ...looks, art: (rows, i) => leans(rows, [-1, 1, 0][i]) }), { design } = effective(ds[id], { animations: [file] }, error => { throw error; });
    return { design, label: `${design.name}\n${what}`, with: [{ design: ds[foe], start: ['floor', at] }], setup: me => { me.shows = how; } };
  }),
  run: (g, w, [foe]) => fights.attackOnce(g, foe, { move: ownFight(g.me.design)[0], after: 200, ...g.me.shows, area: pictureOf(w), ledges: () => [FLOOR] }),
};

// The skins that move, over one cycle of the gold shine.
const motionStrip = {
  ...ACT, id: 'skins-in-motion', title: 'Skins in motion', about: 'The skins that move, over 2.6 seconds.', w: 30, h: 22, ms: 2600, frames: 8,
  rows: ds => Object.values(ds).flatMap(design => skinsFor(design).map(key => lookFor(design, key)).filter(look => look.fx)
    .map(look => ({ design, label: `${design.name}\n${look.label}`, setup: me => { me.look = look; } }))),
  start: ['floor', 15], run: g => wait(2600, g),
};

// A row for each of its own ways to travel that the up and down rows don't show (Ares's leap). A second way down that is on one
// of the sheets of ways down (DOWN), with more room and more pictures, has none here.
function moreTravelStrips(design) {
  const me = makeCompanion(design, 1), shown = new Set([preferredWay(me, 'up'), preferredWay(me, 'down')]);
  if (DOWN.some(([, , , who]) => who.split(' ').includes(design.id))) shown.add(wayDown(design));
  return ownTravel(design).filter(way => !shown.has(way) && ability(way)?.travel).map(way => ({
    ...(ability(way).down ? TRAVEL_DOWN : TRAVEL_UP), id: `travel-own-${way}`, own: true, title: ability(way).label, about: 'One more way of its own to get somewhere far.',
    run: (g, w) => travelTo(ability(way).down ? floorSpot(44, w) : blockSpot(0, 33, w), g, way),
  }));
}

// A row for each thing of its own it does now and then while it rests (the capybara grazing). Some need more room than one of its size has in its rows (a tower of
// boxes, a game's obstacles, a pinwheel to leap over): so many times as large a world.
const ROOMY = { onemorebox: 2, dinogame: 2, smallgiant: 2, inboxzero: 2, snailrace: 2, littlemeteor: 2 };
const idleStrips = design => ownIdle(design).filter(name => ability(name)?.idle).map(name => ({
  ...ACT, id: `idle-${name}`, title: ability(name).label, about: 'Something of its own it does now and then.', w: 44, frames: 8, roomy: ROOMY[name],
  hangs: () => !!ability(name).hangs, run: g => ability(name).idle(g),
}));

// Pointer play (pointer.js), for one that plays with the pointer by default: a pretend pointer
// drifts in from the top right, lingers by it, wanders off to the left and rests there, drawn as
// the arrow the person sees (its keyframes: seconds, then companion pixels from the top left).
const POINTER_PATH = [[0, 70, 8], [0.6, 70, 8], [2.4, 44, 17], [4.4, 44, 17], [7, 20, 24], [12, 20, 24]];
const ARROW = ['X', 'XX', 'XWX', 'XWWX', 'XWWWX', 'XWWWWX', 'XWWWWWX', 'XWWWWWWX', 'XWWWWWWWX', 'XWWWWWXXXX',
  'XWWXWWX', 'XWX.XWWX', 'XX..XWWX', 'X....XWWX', '.....XWWX', '......XX'];
async function pretendPointer(g, world, path = POINTER_PATH) {
  const t0 = clock.now(), S = world.S, u = world.k * S;   // (a big one's world is zoomed out: zoomed())
  props.add({ kind: 'pointer', drawFront() {
    const p = pointerAt(), k = Math.max(1, Math.round(S / 4)), ctx = env.ctx;
    if (!p) return;
    ARROW.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'X' ? '#111111' : '#FFFFFF';
      ctx.fillRect(Math.round(p.x) + c * k, Math.round(p.y) + r * k, k, k);
    }));
  } });
  for (;;) {
    const t = (clock.now() - t0) / 1000, i = Math.max(0, path.findIndex(([at]) => at > t) - 1);
    const [a, x0, y0] = path[i], [b, x1, y1] = path[Math.min(i + 1, path.length - 1)];
    const k = b > a ? Math.min(1, (t - a) / (b - a)) : 1, wiggle = t > 2.4 && t < 4.4 ? Math.sin(t * 5) * 2 : 0;
    if (path === POINTER_PATH || x0 !== x1 || y0 !== y1) pointerInput({ type: 'move', x: (x0 + (x1 - x0) * k + wiggle) * u, y: (y0 + (y1 - y0) * k) * u }, clock.now());
    await wait(16, g);
  }
}
// The pointer goes round her, comes near, and then keeps still.
const ROUND_HER = [[0, 60, 30], [0.8, 58, 8], [1.6, 34, 4], [2.4, 6, 8], [3.2, 4, 32], [3.9, 14, 26], [60, 14, 26]];
async function monaWatches(g, world) {
  resetPointer();
  pretendPointer(g, world, ROUND_HER).catch(() => {});
  await wait(7600, g);
}
const pointerStrip = { ...ACT, id: 'pointer', own: true, title: 'Plays with the pointer', S: 3, w: 80, h: 40, ms: 12000, frames: 8, start: ['floor', 22],
  about: 'A pretend pointer drifts in, lingers by it, wanders off and rests: it plays with it its own way (as its Show me does).',
  run: async (g, world) => {
    resetPointer();
    pretendPointer(g, world).catch(() => {});
    await playWithPointer(g, { shown: true });
    await wait(60000, g);                                    // (the strip is 12 s long)
  } };

// A row for each move of its attack, when it has several (Ares's: "showcase" in the ability),
// each on a bug.
const attackStrips = design => (ability(attackStyle(design))?.showcase || []).map(([label, attack], i) => ({
  ...ACT, id: `attack-${i}`, title: label, about: 'One of the moves of its attack.', w: 56, h: 40, frames: 8, start: ['floor', 16],
  run: async g => { const mite = spawnPest(g, g.me.anchor, 'bug'); if (mite) { await pestAppears(g, mite); await attack(g, mite); } },
}));

// One companion's key moves, a row each: walking, hopping, being happy, its nap, a dance move,
// meeting a bug, and getting up and down far (its own way), then each move of its attack if it has several, and its own idle moves. Big companions
// get a bigger world.
const MOVES = ['walk', 'hop', 'happy', 'nap', 'dance', 'bug', 'travel-up', 'travel-down'];
async function movesSheet(design) {
  const k = zoomFor(design), me = makeCompanion(design, 1);
  const dances = danceStrips({ [design.id]: design });
  const rowFor = id => {
    if (id === 'dance') return dances.find(st => st.id === `dance-${movesFor(me, true)[0][0]}`);
    const row = STRIPS.find(st => st.id === id);
    // Steam needs space above its disc for the crank wind-up and the rolling arc.
    if (design.id === 'steam' && id === 'travel-down') return { ...row, blocks: [[2, 26, 28]] };
    if (design.id === 'steam' && id === 'travel-up') return { ...row, blocks: [[30, 62, 24]] };
    // Leave room below the timestamps for Excel and the fill selection's raised arc.
    if (design.id === 'excel' && id === 'travel-down') return { ...row, blocks: [[2, 26, 26]] };
    if (design.id === 'excel' && id === 'travel-up') return { ...row, blocks: [[30, 62, 24]] };
    // Word's full page needs headroom beneath the timestamps at either elevated end.
    if (design.id === 'word' && id === 'travel-up') return { ...row, blocks: [[30, 62, 24]] };
    if (design.id === 'word' && id === 'travel-down') return { ...row, start: [0, 14], blocks: [[2, 26, 24]] };
    // Keep both heads and the full call window below the frame times.
    if (design.id === 'teams' && id === 'travel-down') return { ...row, blocks: [[2, 26, 24]] };
    if (design.id === 'teams' && id === 'travel-up') return { ...row, blocks: [[30, 62, 24]] };
    // Leave room for the cube and its block selection below the timestamps in both directions.
    if (design.id === 'notion' && id === 'travel-down') return { ...row, blocks: [[2, 26, 24]] };
    if (design.id === 'notion' && id === 'travel-up') return { ...row, blocks: [[30, 62, 24]] };
    // Duke's pointed head and surfboard need room below the timestamps and inside the frame.
    if (design.id === 'duke' && id === 'travel-up') return { ...row, start: ['floor', 12], blocks: [[30, 62, 20]] };
    if (design.id === 'duke' && id === 'travel-down') return { ...row, start: [0, 12], blocks: [[2, 26, 20]] };
    // Don Quixote runs on past the bug, and his windmill and the lance need headroom at either elevated end.
    if (design.id === 'don-quixote' && id === 'bug') return { ...row, roomy: 2 };
    if (design.id === 'don-quixote' && id === 'travel-up') return { ...row, blocks: [[30, 62, 24]] };
    if (design.id === 'don-quixote' && id === 'travel-down') return { ...row, blocks: [[2, 26, 16]] };
    // The tree lifts the Tin Woodman well over the edge he is going to.
    if (design.id === 'tin-man' && id === 'travel-up') return { ...row, blocks: [[30, 62, 20]] };
    if (design.id === 'tin-man' && id === 'travel-down') return { ...row, blocks: [[2, 26, 16]] };
    // The birds let go of the Scarecrow well over the edge he is going to.
    if (design.id === 'scarecrow' && id === 'travel-up') return { ...row, blocks: [[30, 62, 18]] };
    if (design.id === 'scarecrow' && id === 'travel-down') return { ...row, blocks: [[2, 26, 14]] };
    // Anansi spins his web only where it has room to both sides and over him.
    if (design.id === 'anansi' && id === 'nap') return { ...row, start: ['floor', 22], h: 36 };
    return row;
  };
  const strips = [...MOVES.map(rowFor),
    ...moreTravelStrips(design), ...attackStrips(design), ...idleStrips(design), canByDefault(design, 'pointer') && pointerStrip].filter(Boolean).map(st => zoomed(st, Math.max(k, st.roomy ?? 1)));
  const n = 6, cellW = Math.max(...strips.map(st => st.w * st.S)), cellH = Math.max(...strips.map(st => st.h * st.S));
  const sheet = makeSheet({
    file: `${folder(design)}/moves.png`, group: groupOf(design), title: `${design.name}: moves`,
    about: 'Its key moves, left to right with the time of each frame: walk, hop, happy, its nap, a dance move, a bug, travelling up and down its own way (and any other ways of its own), and its own idle moves.',
    rows: strips.length, cols: n, cellW, cellH, rowLabels: strips.map(st => st.title.replace(/^(Travel|Dance): /, '').toLowerCase()),
  });
  const row = { design, label: design.name };
  for (const [r, strip] of strips.entries()) await recordRow(sheet, r, strip, row, n);
  return sheet;
}

// ---------- a preview of a few companions, while making them ----------
// node tools/gallery.mjs --only duck,snail --out <folder> draws, for each one: a close-up, its pose
// sheet, its skins, a walk and a nap, and how big it is next to Clawd and Chromie. Nothing in
// gallery/ changes, and companions don't need to be in index.json yet. An animation strip's id
// (--only duel) draws that strip, and everyone, what-colors, parachutes, props, arms, pests, weather-snow or footprints that sheet.

function portraitSheet(design) {
  const W = design.body.art?.[0].length ?? 12, H = design.body.art?.length ?? 6;
  const S = Math.max(3, Math.min(10, Math.floor(420 / (W + 14))));
  const d = o => (x, y) => drawStill(design, S, o, x, y);
  return stillSheet({
    file: `${design.id}/portrait.png`, group: 'Preview', title: `${design.name}, up close`,
    about: 'Standing, turned both ways, walking, sitting on an edge, arms up and blinking.',
    S, cols: 3, w: W + 14, h: H + (design.body.legs?.length ?? 1) + 12, items: [
      ['standing', d({})], ['turned right', d({ view: 'side', face: 1 })], ['turned left', d({ view: 'side', face: -1 })],
      ['walking', d({ pose: { legs: 'walkB' } })], ['sitting on an edge', d({ pose: { sit: true } })], ['arms up', d({ pose: { armL: 'up', armR: 'up' } })],
      ['blink', d({ pose: { blink: true } })], ['looks left', d({ pose: { eyes: 'left' } })], ['holding a file', d({ pose: { armR: 'hold', hold: 'file' } })],
    ],
  });
}

function sizeSheet(design, refs) {
  const S = 4, all = [...refs, design];
  const widths = all.map(d => (d.body.art?.[0].length ?? 12) + 8);
  const H = Math.max(...all.map(d => (d.body.art?.length ?? 6) + (d.body.legs?.length ?? 1))) + 10;
  const sheet = makeSheet({ file: `${design.id}/size.png`, group: 'Preview', title: 'Size', about: `${design.name} next to Clawd and Chromie.`,
    rows: 1, cols: 1, cellW: widths.reduce((a, b) => a + b, 0) * S, cellH: H * S });
  env.S = S;
  const cell = sheet.open(0, 0);
  inCell(sheet.ctx, cell, ctx => {
    const y = cell.h - 4 * S;
    ctx.fillStyle = GROUND; ctx.fillRect(6, y, cell.w - 12, 2);
    let x = 0;
    all.forEach((d, i) => { drawStill(d, S, {}, Math.round(x + widths[i] * S / 2), y); x += widths[i] * S; });
  });
  return sheet;
}

async function kobanProof() {
  const ds = await loadDesigns(['lucky-cat', 'clawd', 'bit', 'midas']), design = ds['lucky-cat'];
  const strips = STRIPS.filter(s => s.previewFor === design.id);
  const cols = 5, cellW = Math.max(...strips.map(s => s.w * s.S)), cellH = Math.max(...strips.map(s => s.h * s.S));
  const sheet = makeSheet({ file: 'lucky-cat/proof.png', group: 'Preview', title: 'Koban',
    about: 'A porcelain beckoning cat', rows: strips.length + 1, cols, cellW, cellH,
    rowLabels: ['', 'Windfall', 'Golden repair', 'Coin ride'] });
  const demos = [
    { label: 'Front', figures: [design], s: 8 },
    { label: 'Profile', figures: [design], s: 8, view: 'side' },
    { label: 'Desktop size', figures: [ds.clawd, design, ds.bit], s: 3 },
    { label: 'Desktop size', figures: [ds.clawd, design, ds.bit], s: 3, dark: true },
    { label: 'Profile at desktop size', figures: [ds.clawd, design, ds.bit], s: 3, view: 'side' },
  ];
  demos.forEach(({ label, figures, s, view, dark }, col) => {
    const cell = sheet.open(0, col);
    env.S = s;
    inCell(sheet.ctx, cell, ctx => {
      if (dark) { ctx.fillStyle = '#28333B'; ctx.fillRect(0, 0, cell.w, cell.h); }
      const y = cell.h - 18;
      ctx.fillStyle = dark ? '#768584' : GROUND;
      ctx.fillRect(12, y, cell.w - 24, 2);
      figures.forEach((figure, i) => drawStill(figure, s, figure === design ? { view } : {}, Math.round(cell.w * (i + 1) / (figures.length + 1)), y));
      drawText(ctx, label, 10, 9, SMALL, dark ? '#DBE0DB' : MUTED);
    });
  });
  for (const [i, strip] of strips.entries()) {
    const row = { ...strip.rows(ds)[0], label: '' };
    const center = { ...sheet, open(r, c) {
      const cell = sheet.open(r, c), w = strip.w * strip.S;
      return { ...cell, x: cell.x + Math.floor((cell.w - w) / 2), w };
    } };
    await recordRow(center, i + 1, strip, row, cols);
  }
  return sheet;
}

// A strip's companions in the order of companions/index.json, as the whole gallery has them (who isn't in it yet comes last).
async function castInOrder(ids) {
  const order = await (await fetch(new URL('../../companions/index.json', import.meta.url))).json(), at = id => (order.indexOf(id) + 1 || order.length + 1);
  return loadDesigns([...ids].sort((a, b) => at(a) - at(b)));
}

export async function buildPreviewSheets(ids, onProgress = () => {}, attacks = null) {
  const strips = [...STRIPS, danceMadeStrip, ...momentStrips, fightMadeStrip, motionStrip].filter(st => !st.own && ids.includes(st.id));
  const shared = { everyone: lineupSheet, 'what-colors': whatColorsSheet, parachutes: parachutesSheet, props: propsSheet, arms: armsSheet, pests: pestsSheet, 'weather-snow': weatherSheet, snowfalls: snowfallsSheet, 'snow-more': snowMoreSheet, 'snow-covered': snowCoveredSheet, footprints: footprintsSheet, 'snow-caps': snowCapsSheet, 'snow-man': snowmanSheet, 'snow-man-sizes': snowmanSizesSheet, 'snow-man-pair': snowmanPairSheet, 'snow-man-own': snowmanOwnSheet, 'snow-man-company': snowmanCompanySheet, 'snowball-fights': snowballFightsSheet, snowball: snowballOfferSheet, 'snow-hint': snowHintSheet, 'snowball-thrown': snowballThrowSheet, 'snowball-back': snowballBackSheet, 'snow-glass': snowGlassSheet, 'snow-at-you': snowAtYouSheet, 'snow-play': snowPlaySheet, 'snow-shown': snowShownSheet, 'snow-teases': snowTeasesSheet, 'snow-throws': snowThrowsSheet, ...Object.fromEntries(Object.keys(GIFTS).map(way => [`snow-gift-${way}`, all => giftSheet(all, way)])), 'snowball-big': snowballRideSheet, 'snowball-caught': snowballCaughtSheet, ...Object.fromEntries(Object.keys(OWN_WAYS).map(id => [`snow-own-${id}`, all => ownWaySheet(all, id)])) };
  const designs = await loadDesigns(ids.filter(id => !shared[id] && !strips.some(st => st.id === id))), refs = Object.values(await loadDesigns(['clawd', 'chrome']));
  const sheets = [];
  const add = async make => { const s = await make(); sheets.push(s); await onProgress(s); };
  for (const id of ids) if (shared[id]) await add(async () => shared[id](await loadDesigns()));
  for (const strip of strips) {
    const ds = strip.cast ? await (strip.cast === 'all' ? loadDesigns() : castInOrder(strip.cast)) : plain(await loadDesigns(Object.keys(REFERENCE)));
    if (attacks && strip.id === 'duel-attacks') await add(() => selectedAttacks(strip, ds, attacks));
    else await add(() => stripSheet(strip, ds, `${strip.id}.png`));
  }
  for (const design of Object.values(designs)) {
    const one = { [design.id]: design };
    await add(() => portraitSheet(design));
    await add(() => sizeSheet(design, refs));
    await add(() => ({ ...companionSheet(design), file: `${design.id}/poses.png` }));
    await add(() => ({ ...skinsSheet(design), file: `${design.id}/skins.png` }));
    if (design.body.kind === 'block') for (const [make, name] of [[paintedSheet, 'painted'], [ownMovesSheet, 'own-moves']]) await add(() => ({ ...make(design), file: `${design.id}/${name}.png` }));
    if (design.outfits?.length) await add(() => ({ ...outfitsSheet(design), file: `${design.id}/outfits.png` }));
    await add(async () => ({ ...await movesSheet(design), file: `${design.id}/moves.png` }));
    for (const id of ['walk', 'sleep']) await add(async () => stripSheet(zoomed(STRIPS.find(s => s.id === id), zoomFor(design)), one, `${design.id}/${id}.png`));
    for (const strip of STRIPS.filter(s => s.previewFor === design.id)) {
      await add(async () => stripSheet(strip, await castInOrder(strip.cast), `${design.id}/${strip.id}.png`));
    }
    if (design.id === 'lucky-cat') await add(kobanProof);
  }
  return sheets;
}

// A close look at particular moves, even when their companion has several. For each pest, keep a digest
// of the pixels of every frame in order, including the ones between the moments a strip would show.
async function selectedAttacks(strip, ds, attacks) {
  const rows = [];
  for (const [name, id, move = 'own'] of attacks) {
    const design = ds[id], style = attackStyle(design), label = `${id}\n${name}`;
    const attack = move === 'own' ? acts.attackWith(style) : ability(style).moves.find(m => m.id === move).move.attack;
    for (const type of ['bug', 'glitch']) {
      const frames = [], digest = data => crypto.subtle.digest('SHA-256', data);
      await play({ ...strip, id: type, run: g => acts.pestFight(g, g.me.anchor, type, attack) }, { design, label }, (_, draw) => {
        const { width, height } = scratch.canvas;
        scratch.clearRect(0, 0, width, height);
        draw(scratch);
        frames.push(digest(scratch.getImageData(0, 0, width, height).data));
        return true;
      });
      const sum = await digest(await new Blob(await Promise.all(frames)).arrayBuffer());
      console.log(`@pest ${name} ${type} ${frames.length} ${Array.from(new Uint8Array(sum), v => v.toString(16).padStart(2, '0')).join('')}`);
    }
    const other = [{ design: ds.clawd, start: ['floor', 18 + Math.ceil(sizeOf(design).w / 2) + 10] }];
    for (const way of [null, 'back']) rows.push({ design, label: way ? 'back' : label, with: other,
      setup: me => { me.stripMove = { move, way, fate: way ? 'out' : 'hit' }; } });
    if (['patpat', 'toast', 'bident'].includes(name)) {
      // Use the first pass to find the flurry. Keep the first eight pictures for the wind-up
      // and the touches, the next eight for the tumble, victory and helping the other up.
      let attack;
      rows.push({ design, label: `${name}\nwins`, with: other,
        setup: me => { me.stripMove = { move, final: true, began: ({ S }) => { attack = S; } }; },
        moments(total) {
          if (!attack.counted) throw new Error(`${name} never finished`);
          const first = attack.firstAt - START, last = attack.lastBlow - START;
          return [240, ...Array.from({ length: 7 }, (_, i) => first + (last - first) * i / 6),
            ...[160, 340, 540, 780, 1080, 1300].map(t => last + t), (last + 1300 + total) / 2, total];
        } });
    }
  }
  return stripSheet({ ...strip, frames: 16, wrap: 8, S: 3, rows: () => rows,
    run: (g, w, [foe]) => fights.attackOnce(g, foe, { ...g.me.stripMove, area: pictureOf(w), ledges: () => [FLOOR] }) }, ds, 'duel-attacks.png');
}

// ---------- all of it ----------
// The animation strips show the first four companions as a reference (or the strip's own `cast`;
// 'all': everyone), with only the general moves; every companion's own moves are in its folder.
const REFERENCE = { clawd: {}, chrome: { walk: 'roll' }, terminal: {}, explorer: {} };
const plain = designs => Object.fromEntries(Object.entries(REFERENCE).map(([id, moves]) => [id, { ...designs[id], moves }]));
export async function buildSheets(onProgress = () => {}) {
  const designs = await loadDesigns();
  const sheets = [];
  const add = async make => { const s = await make(); if (s) { sheets.push(s); await onProgress(s); } };
  await add(() => lineupSheet(designs));
  for (const design of Object.values(designs)) {
    await add(() => companionSheet(design));
    await add(() => skinsSheet(design));
    if (design.body.kind === 'block') for (const make of [paintedSheet, ownMovesSheet]) await add(() => make(design));
    if (design.outfits?.length) await add(() => outfitsSheet(design));
    await add(() => movesSheet(design));
  }
  await add(() => whatColorsSheet());
  await add(() => parachutesSheet(designs));
  await add(() => propsSheet());
  await add(() => armsSheet());
  await add(() => pestsSheet());
  await add(() => weatherSheet(designs));
  await add(() => snowfallsSheet(designs));
  await add(() => snowMoreSheet(designs));
  await add(() => snowCoveredSheet(designs));
  await add(() => footprintsSheet(designs));
  await add(() => snowCapsSheet(designs));
  await add(() => snowballOfferSheet(designs));
  for (const way of Object.keys(GIFTS)) await add(() => giftSheet(designs, way));
  await add(() => snowHintSheet(designs));
  await add(() => snowballThrowSheet(designs));
  await add(() => snowballBackSheet(designs));
  await add(() => snowGlassSheet(designs));
  await add(() => snowAtYouSheet(designs));
  await add(() => snowPlaySheet(designs));
  await add(() => snowTeasesSheet(designs));
  await add(() => snowThrowsSheet(designs));
  await add(() => snowballRideSheet(designs));
  await add(() => snowballCaughtSheet(designs));
  await add(() => snowmanSheet(designs));
  await add(() => snowmanSizesSheet(designs));
  await add(() => snowmanPairSheet(designs));
  await add(() => snowmanOwnSheet(designs));
  await add(() => snowmanCompanySheet(designs));
  for (const id of Object.keys(OWN_WAYS)) await add(() => ownWaySheet(designs, id));
  await add(() => snowballFightsSheet(designs));
  await add(() => snowShownSheet(designs));
  const only = ids => Object.fromEntries(Object.entries(designs).filter(([id]) => ids.includes(id)));
  const reference = plain(designs);
  for (const strip of [...STRIPS.filter(st => !st.own), ...danceStrips(reference), danceMadeStrip, ...momentStrips, fightMadeStrip, motionStrip]) await add(() => stripSheet(strip, strip.cast === 'all' ? designs : strip.cast ? only(strip.cast) : reference));
  return sheets;
}
