// The live test's checks (live/checks.mjs) on a made-up desktop (live-desktop.mjs): a good app passes all
// of them, each thing that goes wrong is noticed by the checks it concerns and no others, and what the
// app can't help is "not tested", never a pass and never its fault.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MADE_DEFAULTS, MADE_MOVES } from '../../engine/made-moves.js';
import { dragMotion, liveTest, PICK, stableTaskbarTop } from './live/checks.mjs';
import { desktop } from './live-desktop.mjs';
import { CORNERS, RIBBONS } from './live/cast.mjs';

async function run(wrong = [], { system, only } = {}) {
  const pictures = [], traced = [], there = desktop({ wrong, system });
  const { results, notes } = await liveTest({ ...there, ...(only ? { only } : {}), picture: (part, name) => pictures.push(name), trace: text => traced.push(text) });
  const of = status => results.filter(r => r.status === status);
  return { results, notes, pictures, traced, left: there.saving(), failed: of('FAIL'), open: of('not tested'), one: name => results.find(r => r.name.includes(name)) };
}
const names = list => list.map(r => r.name);
const only = (list, ...parts) => { assert.equal(list.length, parts.length, names(list).join(' | ') || 'none'); parts.forEach((part, i) => assert.ok(list[i].name.includes(part), `${list[i].name}: not ${part}`)); };

test('a good app passes everything, on both systems', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await run([], { system });
    assert.deepEqual([names(r.failed), names(r.open), r.pictures], [[], [], []]);
    assert.ok(r.results.length > 60);
    assert.match(r.one('goes full screen').detail, system === 'Windows' ? /hidden and paused/ : /bit on floor/);
  }
});

test('only the parts that are asked for run', async () => {
  const { results } = await run([], { only: ['start'] });
  assert.deepEqual([...new Set(results.map(r => r.part))], ['start']);
});

// ---------- creations in the settings window ----------
const makingOwn = wrong => run(wrong, { only: ['own'] });
test('creations survive the three starts and can all be removed in settings', async () => {
  const r = await makingOwn([]);
  only(r.failed); only(r.open);
  assert.equal(r.results.filter(x => x.name.startsWith('the app starts')).length, 3);
  assert.equal(r.one('leaves the folder empty').status, 'pass');
});

for (const [wrong, check, detail] of [
  ["Bit doesn't wear the saved hat", 'a hat is saved', /the overlay does not show Bit wearing hat/],
  ['another color is not taken', 'a hat is saved', /the hat has 10 red squares, expected 11/],
  ['the own color is lost on restart', 'the files and their choices survive', /the companion-color file .* is missing after restart/],
  ['the used hat keeps its draft', 'a hat is saved', /the used hat has no draft: .* 1 draft remains after use/],
  ['nobody is asked about a file', 'a block from a file is saved', /the question before a file is opened: the settings window shows Nova, editor closed/],
  ['a file is kept before anybody is asked', 'a block from a file is saved', /the block was kept before anybody said that it may be opened/],
  ['Open opens nothing', 'a block from a file is saved', /companion-block was saved: .* found none/],
  ['the picture companion stays off the screen', 'a companion from a picture is saved', /the picture companion appears as it was saved: .* it is not on this screen/],
  ['the unfinished hat is lost on restart', 'the half-done hat survives', /the half-done hat draft is missing or changed after restart \(0 drafts\)/],
]) {
  test(wrong, async () => {
    const r = await makingOwn([wrong]);
    only(r.failed, check); only(r.open);
    assert.match(r.failed[0].detail, detail);
  });
}

// ---------- full screen ----------
test('full screen that never came about is not tested, and one the app misses fails', async () => {
  const refused = await run(['full screen refused'], { only: ['screen'] });
  only(refused.open, 'goes full screen');
  assert.deepEqual(names(refused.failed), []);
  for (const system of ['macOS', 'Windows']) {
    const missed = await run(['full screen not noticed'], { only: ['screen'], system });
    only(missed.failed, 'goes full screen');
    assert.match(missed.failed[0].detail, /the app has not noticed/);
  }
});

test('in full screen, old lines, silence and a companion that is gone are no pass', async () => {
  const silent = await run(['silent in full screen'], { only: ['screen'] });
  assert.match(silent.one('goes full screen').detail, /the log says nothing new/);
  const gone = await run(['one vanishes'], { only: ['screen'] });
  only(gone.failed, 'goes full screen', 'everyone was there to the end');
  assert.match(gone.failed[0].detail, /robot: it is not on this screen/);
  assert.match(gone.failed[1].detail, /robot went missing/);
});

test('a body above the screen fails, also in full screen', async () => {
  const r = await run(['no room above'], { only: ['screen'] });
  only(r.failed, 'too close to the top', 'over the whole screen', 'goes full screen');
  for (const f of r.failed) assert.match(f.detail, /px of its body are off the screen/);
  assert.equal(r.pictures.length >= 3, true);
});

// ---------- who is there ----------
test('the starting count must agree with the companions that appear', async () => {
  const r = await run(['wrong starting count'], { only: ['windows'] });
  only(r.failed, 'the app starts');
  assert.match(r.failed[0].detail, /the page started with 3, but shows 2/);
});

test('the settings log gives the number of companions without their ids', async () => {
  const r = await run(['the panel logs its list'], { only: ['windows'] });
  only(r.failed, 'its log has no errors');
  assert.match(r.failed[0].detail, /settings log includes companion details/);
});

test('a redacted error still fails the check and names its source', async () => {
  const r = await run(['an error without a message'], { only: ['start'] });
  only(r.failed, 'its log has no errors');
  assert.match(r.failed[0].detail, /the first: overlay$/);
});

test('a companion that was asked for and never comes fails the start even if the count is right', async () => {
  for (const wrong of ['one never comes', 'a different companion comes']) {
    const r = await run([wrong], { only: ['windows'] });
    only(r.failed, 'the app starts');
    assert.match(r.failed[0].detail, /asked for bit, robot, but robot did not come/);
  }
});

// ---------- windows ----------
test("only the test's own window counts, and choosing another first is no failure", async () => {
  const other = await run(['another window'], { only: ['windows', 'life', 'travel'] });
  assert.deepEqual([names(other.failed), names(other.open)], [[], []]);
  assert.match(other.one('finds the test').detail, /th time/);
  assert.ok(other.notes.some(n => n.includes('win:7:top')));
  const never = await run(['another window', 'never a window'], { only: ['windows', 'life'] });
  only(never.failed, "finds the test's window by itself", 'left alone');
});

test('a window that moves or closes: left behind and in the air fail', async () => {
  only((await run(['left behind'], { only: ['windows'] })).failed, 'when the window moves');
  const air = await run(['stays in the air'], { only: ['windows'] });
  only(air.failed, 'when the window closes', 'when the settings window closes');
  assert.match(air.failed[0].detail, /it still stands on win:/);
});

test('a long way to where it is sent is no failure', async () => {
  assert.deepEqual(names((await run(['takes its time'], { only: ['windows', 'travel'] })).failed), []);
});

test('one that ignores where it is sent fails there, and what needs it is not tested', async () => {
  const r = await run(['ignores go'], { only: ['windows'] });
  assert.equal(r.one('gets onto the top').status, 'FAIL');
  assert.equal(r.one('when the window moves').status, 'not tested');
  assert.equal(r.one('when the window closes').status, 'not tested');
});

// ---------- the settings window ----------
test('the settings window is that window, not another one that turns up', async () => {
  const r = await run(['settings left out'], { only: ['windows'] });
  only(r.failed, 'can stand on the settings window');
  assert.match(r.failed[0].detail, /win:5e7\) is not in the companions' world/);
  only(r.open, 'when the settings window closes');
  only((await run(['settings stay open'], { only: ['windows'] })).failed, 'when the settings window closes');
  const ghost = await run(['settings stay in the world'], { only: ['windows'] });
  only(ghost.failed, 'when the settings window closes');
  assert.match(ghost.failed[0].detail, /still in the app's world/);
});
test("a Show me from the settings window counts only when the window's page got its answer", async () => {
  const deaf = await run(['settings hear nothing'], { only: ['windows'] });
  only(deaf.failed, 'Show me in the settings window');
  assert.match(deaf.failed[0].detail, /never got an answer/);
});
test('a settings window that is closed gives the memory of its page back: only a process that stays fails', async () => {
  const ENDS = 'the process of its page ends', windows = (wrong, system) => run(wrong, { only: ['windows'], system });
  const good = await windows([]);
  only(good.failed); only(good.open);
  assert.match(good.one(ENDS).detail, /^90 MB, gone [12] s after it closed$/);
  const stays = await windows(['closed windows stay']);
  only(stays.failed, ENDS);
  assert.match(stays.failed[0].detail, /^the process of its page is still there 3\d s after it closed, with 90 MB$/);
  const shared = await windows(['its page has no process of its own']);
  only(shared.failed); only(shared.open, ENDS);
  // (Nobody says there which process is whose: what counts is that it doesn't add up.)
  const ADDS = 'takes no more memory each time', added = await windows(['closed windows stay'], 'Windows');
  assert.equal(added.one(ENDS), undefined);
  only(added.failed, ADDS);
  assert.match(added.failed[0].detail, /^90 MB for the open window; [89]\d MB more than before after the first time, then each time it closed 1[789]\d, 2[678]\d, 3[567]\d, 4[456]\d, 5[345]\d, and 12\d s later 5[345]\d$/);
  const late = await windows(['closed windows go late'], 'Windows');
  only(late.failed);
  assert.match(late.one(ADDS).detail, /, and [1-9]\d s later -?\d+$/);
  // Far less each time than an open window takes, but each time.
  const little = await windows(['each settings window leaves something behind'], 'Windows');
  only(little.failed, ADDS);
  assert.match(little.failed[0].detail, / 12\d s later [4-7]\d$/);
  const belowBudget = await windows(['each settings window leaves 4 MB'], 'Windows');
  assert.equal(belowBudget.one(ADDS).status, 'pass', belowBudget.one(ADDS).detail);
  only((await windows(['its page has no process of its own'], 'Windows')).open, ADDS);
});
test('while the page of the settings window is busy the companions go on: one that holds the overlay up fails', async () => {
  const GOES_ON = "while the settings window's page is busy";
  for (const system of ['macOS', 'Windows']) {
    const windows = wrong => run(wrong, { only: ['windows'], system });
    assert.match((await windows([])).one(GOES_ON).detail, /^never more than \d+ ms without a line about them$/);
    const held = await windows(["the settings window's page holds the overlay up"]);
    only(held.failed, GOES_ON); only(held.open);
    assert.match(held.failed[0].detail, /^for 3000 of the 3000 ms in which its page was busy the overlay said nothing$/);
    assert.match((await windows(['ignores go'])).one(GOES_ON).detail, /was sent off and did not move/);
  }
});

// ---------- in somebody's hand, and Windows' taskbar ----------
test('on Windows a window is dragged by its title bar: an ordinary drag keeps everyone on it, a jerked one nobody', async () => {
  const DRAG = 'an ordinary drag by the title bar', JERK = 'jerked to and fro by its title bar', dragged = (wrong, system = 'Windows') => run([].concat(wrong), { only: ['windows'], system });
  assert.match((await dragged([])).one(JERK).detail, /^it landed on floor$/);
  const holds = await dragged('nobody is shaken off');
  only(holds.failed, JERK);
  assert.match(holds.failed[0].detail, /it stands on it all the same/);
  // Falling is not being thrown, and still being on it is not going along with it.
  const falls = await dragged('a quick drag takes the place from under them');
  only(falls.failed, JERK);
  assert.match(falls.failed[0].detail, /it went off it and was not thrown/);
  const late = await dragged('they come along only once the window is let go');
  only(late.failed, DRAG);
  assert.match(late.failed[0].detail, /goes along while the window is in the hand: after 3 s it is at x \d+, /);
  only((await dragged('any drag throws them off')).failed, DRAG);
  // (The pointer is at the end of its way before the window is.)
  for (const wrong of ['a dragged window comes along a moment later', 'the machine stalls during the drag']) {
    const slow = await dragged(wrong);
    only(slow.failed);
    assert.equal(slow.one(DRAG).status, 'pass', slow.one(DRAG).detail);
  }
  for (const why of ['a title bar can not be taken', 'the pointer can not be moved']) {
    const r = await dragged(why);
    only(r.failed);
    only(r.open, DRAG, JERK);
  }
  assert.equal((await dragged([], 'macOS')).one(DRAG), undefined);
});
test('a companion that catches up only when the window stops fails the ordinary drag', async () => {
  const r = await run(['they come along only when the moving window stops'], { only: ['windows'], system: 'Windows' });
  only(r.failed, 'an ordinary drag by the title bar');
  assert.match(r.failed[0].detail, /did not go along in any of \d+ samples while the window was moving/);
});
test('ordinary drag samples compare fresh positions in motion and allow a few frames of lag', () => {
  const sample = (at, window, companion, way = 0) => ({ at, window, companion, way });
  const way = [sample(0, 60, null), sample(40, 80, 56), sample(80, 100, 76), sample(120, 100, 100),
    sample(160, 120, null), sample(1800, 200, 200), sample(1840, 220, 220, 1)];
  assert.deepEqual(dragMotion(way, 360), { moving: 2, together: 2 });
  assert.deepEqual(dragMotion(way.map(s => ({ ...s, companion: s.companion === null ? null : 0 })), 360), { moving: 2, together: 0 });
});
test("how close they stand to a window and to Windows' taskbar is measured at each scale, and a gap fails", async () => {
  const CLOSE = 'no more than a pixel below its feet', HIDES = 'a taskbar that hides itself', bar = (wrong, system = 'Windows') => run([].concat(wrong), { only: ['taskbar'], system });
  const good = await bar([]);
  only(good.failed); only(good.open);
  assert.match(good.one(CLOSE).detail, /^100 %: 0 px above the window, 0 px above the taskbar; 125 %: .*; 150 %: .*; 175 %: 0 px above the window, 0 px above the taskbar$/);
  // One that was asked for and didn't come is no pass, and is named. A gap that was seen before that stays a failure.
  const two = await bar('only two larger scales');
  only(two.failed);
  only(two.open, CLOSE);
  assert.match(two.open[0].detail, /150 %: 0 px above the window, 0 px above the taskbar; 175 %: asked for it, the screen is at 150 %$/);
  const none = await bar('the scale stays as it is');
  only(none.failed);
  only(none.open, CLOSE);
  assert.match(none.open[0].detail, /^100 %: 0 px [^;]*; 125 %: asked for it, the screen is at 100 %; 150 %: .*; 175 %: .*; nothing was measured at 125 % or more$/);
  only((await bar(['only two larger scales', 'a gap at a larger scale'])).failed, CLOSE);
  const wide = await bar('a gap at a larger scale');
  only(wide.failed, CLOSE);
  assert.match(wide.failed[0].detail, /^100 %: 0 px .*; 125 %: 2 px above the window, 2 px above the taskbar;/);
  only((await bar('a gap above the taskbar')).failed, CLOSE, HIDES);
  const old = await bar('the app misses another scale');
  only(old.failed, CLOSE);
  assert.match(old.failed[0].detail, /the app draws for 125 %: after 15 s its overlay is for 100 %/);
  const refused = await bar('the scale can not be changed');
  only(refused.open, CLOSE);
  assert.match(refused.open[0].detail, /; 125 %: made up; 150 %: made up; 175 %: made up; nothing was measured/);
  only((await bar('the picture can not tell')).open, CLOSE, HIDES);
  assert.deepEqual((await bar([], 'macOS')).results, []);
});
test('a taskbar that hides itself: the floor has to go down with it, and it is a place while it is out', async () => {
  const HIDES = 'a taskbar that hides itself', bar = wrong => run([].concat(wrong), { only: ['taskbar'], system: 'Windows' });
  const stays = await bar('the floor stays where the taskbar was');
  only(stays.failed, HIDES);
  assert.match(stays.failed[0].detail, /it is on floor, at y 780$/);
  const none = await bar('a taskbar that comes out is no place');
  only(none.failed, HIDES);
  assert.match(none.failed[0].detail, /the world has none/);
  only((await bar('the taskbar can not be hidden')).open, HIDES);
  // Windows is asked where it is: one that never comes out is not the app's fault, and one that does is where Windows has it.
  assert.match((await bar([])).one(HIDES).detail, /^0 px above the bottom of the screen, 0 px above the taskbar; the taskbar's top is at 798 while it hides and at 780 while it shows$/);
  const inside = await bar('the taskbar does not come out');
  only(inside.failed);
  only(inside.open, HIDES);
  assert.match(inside.open[0].detail, /its top is at 798$/);
  const above = await bar('its place is above the taskbar that comes out');
  only(above.failed, HIDES);
  assert.match(above.failed[0].detail, /^0 px above the bottom of the screen, 3 px above the taskbar;/);
});
test('the revealed taskbar has to stand still before its edge counts', async () => {
  assert.equal(stableTaskbarTop([780, 779, 780, 780], 800), null);
  assert.equal(stableTaskbarTop([779, 780, 780, 780], 800), 780);
  const slow = await run(['a look at the taskbar stalls'], { only: ['taskbar'], system: 'Windows' });
  assert.equal(slow.one('a taskbar that hides itself').status, 'pass');
  for (const fault of ['the taskbar never stands still', 'the taskbar moves past the deadline']) {
    const r = await run([fault], { only: ['taskbar'], system: 'Windows' });
    only(r.failed);
    only(r.open, 'a taskbar that hides itself');
    assert.match(r.open[0].detail, /Windows did not keep the revealed taskbar still/);
  }
});
test('the taskbar top is measured again after the companion settles', async () => {
  const r = await run(['the taskbar moves again before the companion settles'], { only: ['taskbar'], system: 'Windows' });
  only(r.failed, 'a taskbar that hides itself');
  assert.match(r.failed[0].detail, /3 px above the taskbar;.*at 780 while it shows/);
});

// ---------- what the app is to macOS ----------
const inDock = wrong => run([].concat(wrong), { only: ['dock'] });
const [IN_FRONT, MINIMIZED, HIDDEN, GOES, AGAIN, STAGE, FROM_DOCK] = ['opens, and it is an app like any other', 'minimized it stays in the Dock', 'hidden like any app', 'the keyboard goes back first',
  'closed and opened again at once', 'with Stage Manager', "Quit in the Dock's menu"];
test('on macOS only, the app is looked at in the Dock, in the menu bar and with Stage Manager', async () => {
  const r = await inDock([]);
  only(r.failed); only(r.open);
  for (const name of [IN_FRONT, MINIMIZED, HIDDEN, GOES, AGAIN, STAGE, FROM_DOCK]) assert.equal(r.one(name)?.status, 'pass', name);
  assert.deepEqual((await run([], { only: ['dock'], system: 'Windows' })).results, []);
});

test('an app that never comes into the Dock, or comes without its menu bar, fails, and nothing later is blamed', async () => {
  const never = await inDock('it never comes into the Dock');
  only(never.failed, IN_FRONT);
  assert.match(never.failed[0].detail, /as accessory, not as a regular app/);
  const foreign = await inDock("the menu bar stays another app's");
  only(foreign.failed, IN_FRONT);
  assert.match(foreign.failed[0].detail, /the menu bar is another one's/);
});

test('a settings window that is in front but gets no keyboard fails, when it opens and each time it comes back from the tray', async () => {
  const opens = await inDock('its window opens without the keyboard');
  only(opens.failed, IN_FRONT);
  assert.match(opens.failed[0].detail, /it is not the active app/);
  const back = await inDock('its window comes without the keyboard');
  only(back.failed, HIDDEN, GOES, STAGE);
  for (const f of back.failed) assert.match(f.detail, /it is not the active app/);
});

test('Finder can come forward on Hide, but the window used last must get the keyboard on close', async () => {
  const hidden = await inDock('Finder comes forward on Hide');
  only(hidden.failed);
  assert.equal(hidden.one(GOES).status, 'pass');
  const wrong = await inDock('it gives the keyboard to Finder on close');
  only(wrong.failed, GOES);
  assert.match(wrong.failed[0].detail, /but Finder/);
});

test('an app that stays in the Dock when its window closed, or leaves it too early, fails', async () => {
  const stays = await inDock('it stays in the Dock');
  only(stays.failed, GOES);
  assert.match(stays.failed[0].detail, /as regular, not as a menu bar app/);
  const early = await inDock('it leaves the Dock with the keyboard');
  only(early.failed, GOES);
  assert.match(early.failed[0].detail, /it left the Dock with the keyboard/);
});

test('companions that go with the settings window fail, hidden and with Stage Manager', async () => {
  const hidden = await inDock('Hide hides the companions');
  only(hidden.failed, HIDDEN);
  assert.match(hidden.failed[0].detail, /the companions are not on the screen any more/);
  // (Another window of the app at their level is still there: it is none of theirs.)
  const along = await inDock('Stage Manager takes the companions along');
  only(along.failed, STAGE);
  assert.match(along.failed[0].detail, /the companions are not on the screen any more/);
  const aside = await inDock('Stage Manager sets the companions aside');
  only(aside.failed, STAGE);
  assert.match(aside.failed[0].detail, /the companions' window is 160 x 100 at 10, 300/);
});

test('one window and one icon: any more fail, and so does an icon that does nothing', async () => {
  const icons = await inDock('a second icon stays in the Dock');
  only(icons.failed, AGAIN);
  assert.equal(icons.failed[0].detail, 'it has 2 icons in the Dock');
  only((await inDock('the old settings window stays there')).failed, AGAIN);
  only((await inDock('a click on its icon does nothing')).failed, MINIMIZED);
});

test('a settings window that stays on the stage fails, and where Stage Manager does nothing the report says so', async () => {
  only((await inDock('Stage Manager leaves the settings window')).failed, STAGE);
  for (const wrong of ['Stage Manager does nothing here', 'Stage Manager can not be switched on']) {
    const r = await inDock(wrong);
    only(r.failed); only(r.open);
    assert.equal(r.one(STAGE), undefined);
    assert.ok(r.notes.some(n => n.startsWith('dock: nothing is known of Stage Manager: ')), r.notes.join(' | '));
  }
  const { windows, ...there } = desktop(), asked = [];
  const { notes } = await liveTest({ ...there, windows: { ...windows, stageManager: async on => { asked.push(on); return null; } }, lent: false, only: ['dock'] });
  assert.deepEqual(asked, [], 'a computer of somebody keeps its settings');
  assert.ok(notes.some(n => n.endsWith('it is a setting of the whole computer')));
});

test("Quit in the Dock has to be the tray's, and one that does nothing fails", async () => {
  const past = await inDock('Quit in the Dock asks nobody');
  only(past.failed, FROM_DOCK);
  assert.equal(past.failed[0].detail, 'it ended without asking its settings window');
  const nothing = await inDock('Quit in the Dock does nothing');
  only(nothing.failed, FROM_DOCK);
  assert.match(nothing.failed[0].detail, /it still ran 15 s after that/);
});

test('a name that is still being typed when Quit is chosen in the Dock has to be kept, whatever the log says', async () => {
  for (const wrong of ['Quit in the Dock only says that it asks', 'a name typed at Quit is lost']) {
    const lost = await inDock(wrong);
    only(lost.failed, FROM_DOCK);
    assert.match(lost.failed[0].detail, /the typed name is lost/);
  }
});

test('an icon or a Quit that is missing in the Dock fails', async () => {
  only((await inDock('it has no icon in the Dock')).failed, MINIMIZED, FROM_DOCK);
  const quit = await inDock('there is no Quit in its menu in the Dock');
  only(quit.failed, FROM_DOCK);
  only(quit.open);
  // What the helper says can't be tested is only what this computer doesn't let it do or read.
  const at = file => readFileSync(new URL(file, import.meta.url), 'utf8'), dock = at('live/windows.swift').match(/\nenum Dock \{.*?\n\}/s)[0];
  assert.deepEqual([...dock.matchAll(/\["why": ([^\]]+)\]/g)].map(why => why[1]), ['Savers.notAllowed', '"the Dock\'s menus are not in English"']);
  assert.doesNotMatch(at('live/windows.mjs').match(/\n {4}async dock\(.*/)[0], /catch|e =>/, 'and an error stays one');
});

test("where the Dock can't be looked at, what needs it is not tested", async () => {
  const r = await inDock('other programs can not be looked at');
  only(r.failed);
  only(r.open, MINIMIZED, AGAIN, FROM_DOCK);
});

// ---------- the modes ----------
const inModes = (wrong, system = 'Windows') => run([].concat(wrong), { only: ['modes'], system });
const IN_WILD = 'started with Wild in the settings', WILD_OVER = 'when the time of Wild is over', TO_AMBIENT = 'Ambient chosen in the settings window', OF_THEIR_OWN = 'a mode of its own for bit and Still for robot',
  TO_STAY = 'Wild chosen there has an end', STILL_WILD = 'at the next start it is Wild still', IN_PLACE = 'Wild stays, and robot at Still';
test('the modes: a good app passes on both systems, in less than three minutes', async () => {
  for (const system of ['Windows', 'macOS']) {
    const r = await inModes([], system);
    only(r.failed); only(r.open);
    for (const check of [IN_WILD, WILD_OVER, STILL_WILD, IN_PLACE, ...(system === 'Windows' ? [TO_AMBIENT, OF_THEIR_OWN, TO_STAY] : [])]) assert.equal(r.one(check).status, 'pass', check);
    assert.equal(r.results.filter(x => x.name.startsWith('its log has no errors')).length, 2);
    assert.match(r.one(WILD_OVER).detail, /^[0-2]\.\d s after its end$/);
    assert.ok(r.results.reduce((sum, { seconds }) => sum + seconds, 0) < 180);
    assert.equal(r.notes.some(n => n.includes('can not be asked on macOS')), system === 'macOS');
  }
});

for (const [wrong, details, system] of [
  ['the overlay is not given the mode at the start', [[IN_WILD, /the page of overlay-0 was given lively at the start, not wild/], [STILL_WILD, /was given lively at the start, not wild/]]],
  ['the overlay is not given the mode at the start', [[IN_WILD, /was given lively at the start, not wild/], [STILL_WILD, /was given lively at the start, not wild/]], 'macOS'],
  ['Wild never ends', [[WILD_OVER, /the app says relaxed, by time: after \d+ s its log says nothing of another mode/]]],
  ['Wild never ends', [[WILD_OVER, /its log says nothing of another mode/]], 'macOS'],
  ['Wild is over too early', [[WILD_OVER, /Wild was over (19|20)\.\d s too early/]]],
  ['the end of Wild stays saved', [[WILD_OVER, /the settings: after 10 s have \{"mode":"relaxed","until":\d+\} as the mode, not \{"mode":"relaxed"\}/]]],
  ['the overlay is not told of another mode', [[WILD_OVER, /relaxed on every page: after 5 s the page of overlay-0 was not told/], [TO_AMBIENT, /ambient on every page: .* was not told/], [TO_STAY, /wild on every page: .* was not told/]]],
  ['the overlay is not told of another mode', [[WILD_OVER, /the page of overlay-0 was not told/]], 'macOS'],
  ['the overlay hears of another mode and stays in the old one', [[WILD_OVER, /the screen's mode: the page of overlay-0 says wild, not relaxed/], [TO_AMBIENT, /says wild, not ambient/]]],
  ['the settings window can not choose a mode', [[TO_AMBIENT, /the settings window answers false to set\(ambient\)/], [TO_STAY, /answers false to set\(wild\)/]]],
  ['the overlay is not told of a mode of their own', [[OF_THEIR_OWN, /bit's own mode: the page of overlay-0 says null, not lively/]]],
  ['one at Still goes about', [[OF_THEIR_OWN, /robot left its place on floor for floor, at Still/], [IN_PLACE, /robot left its place on floor/]]],
  ['one at Still goes about', [[IN_PLACE, /robot left its place on floor/]], 'macOS'],
  ['Wild that is to stay keeps its end', [[TO_STAY, /it is to stay, and the app still says that it ends/]]],
  ['Wild that stays is over at the next start', [[STILL_WILD, /the page of overlay-0 was given ambient at the start, not wild/]]],
  ['Wild that stays is over at the next start', [[STILL_WILD, /was given ambient at the start, not wild/]], 'macOS'],
  ['their own modes are gone at the next start', [[STILL_WILD, /bit's own mode: the page of overlay-0 says null, not lively/], [IN_PLACE, /robot left its place/]]],
  ['their own modes are gone at the next start', [[IN_PLACE, /robot left its place/]], 'macOS'],
]) {
  test(`the modes: ${wrong}${system ? `, on ${system}` : ''}`, async () => {
    const r = await inModes(wrong, system);
    only(r.failed, ...details.map(([check]) => check)); only(r.open);
    details.forEach(([, detail], i) => assert.match(r.failed[i].detail, detail));
  });
}

test('the modes: where the pages of the app can not be asked, that is not tested', async () => {
  const r = await inModes('its pages can not be asked');
  only(r.failed);
  only(r.open, IN_WILD, WILD_OVER, TO_AMBIENT, OF_THEIR_OWN, TO_STAY);
});

// ---------- what isn't saved when the window closes or the app quits ----------
const unsaved = wrong => run([].concat(wrong), { only: ['unsaved'] });
const CLOSED = 'closed while the app can not keep it', QUIT = 'Quit while the app can not keep it';
test('what the app can not keep is named when the window closes and when the app quits, in less than a minute', async () => {
  const r = await unsaved([]);
  only(r.failed); only(r.open);
  assert.match(r.one(QUIT).detail, /^the second one took \d+ ms$/);
  assert.ok(r.results.reduce((sum, { seconds }) => sum + seconds, 0) < 60);
  assert.ok(!r.notes.some(n => n.includes('held')));
});

test('a window that closes and an app that quits without a word fail, each for itself', async () => {
  const closes = await unsaved('closes though something is not saved');
  only(closes.failed, CLOSED);
  assert.equal(closes.failed[0].detail, 'the settings window closed and said nothing');
  const quits = await unsaved('quits though something is not saved');
  only(quits.failed, QUIT);
  assert.match(quits.failed[0].detail, /the app is gone \(exit code 0\)/);
});

test('both have to be named, with how to go on', async () => {
  const one = await unsaved('names only the last');
  only(one.failed, CLOSED, QUIT);
  assert.match(one.failed[0].detail, /but \["Waves: This isn’t saved yet\. Close the window again/);
  const how = await unsaved('after Quit it says how to close');
  only(how.failed, QUIT);
  assert.match(how.failed[0].detail, /and "Quit again to quit anyway, /);
});

test('a held Quit that ends the app all the same later, and one that can not be asked for again, fail', async () => {
  const later = await unsaved('a held Quit goes on');
  only(later.failed, QUIT);
  assert.match(later.failed[0].detail, /the app ended by itself/);
  const never = await unsaved('each Quit is held');
  only(never.failed, QUIT);
  assert.match(never.failed[0].detail, /it still ran 15 s after Quit/);
});

test('what was asked for meanwhile has to be there later', async () => {
  const lost = await unsaved('what waited is lost');
  only(lost.failed, CLOSED);
  assert.match(lost.failed[0].detail, /^both are kept: after 20 s there is Sunset, Waves$/);
});

test('an app that keeps everything all the while had nothing to say', async () => {
  const r = await unsaved('the app keeps things all the while');
  only(r.failed);
  only(r.open, CLOSED, QUIT);
});

test('a Quit that is held for nothing is asked for again, and the report says so', async () => {
  const r = await run(['Quit is held for nothing'], { only: ['start'] });
  only(r.failed);
  assert.deepEqual(r.notes.filter(n => n.includes('held')), ["start: Quit was held, since something wasn't saved, and asked for a second time"]);
});

// ---------- a companion somebody makes ----------
const making = wrong => run([].concat(wrong), { only: ['made'] });
test('a made companion: four starts, and each check says what it saw', async () => {
  const r = await making([]);
  only(r.failed); only(r.open);
  assert.equal(r.results.filter(x => x.name.startsWith('the app starts')).length, 4);
  assert.equal(new Set(names(r.results)).size, r.results.length, 'no two have the same name');
  assert.match(r.one('saved in time').detail, /^\d+ ms$/);
  assert.match(r.one('Pause stops').detail, /^Mila on its way/);
  assert.match(r.one('Resume').detail, /px further/);
  assert.match(r.one('before Quit').detail, /not in the file yet/);
});

test('a dropped skin that becomes no companion, or another one, fails there, and nothing later is blamed', async () => {
  const nothing = await making('a drop does nothing');
  only(nothing.failed, 'a skin file dropped');
  assert.match(nothing.failed[0].detail, /the app saved no companion/);
  const other = await making('drawn differently');
  only(other.failed, 'a skin file dropped');
  assert.match(other.failed[0].detail, /it looks different \(bad, not c0ffee00\)/);
  assert.equal(nothing.results.filter(x => x.name.startsWith('the app starts')).length, 1);
  assert.equal((await making('stays off the screen')).failed[0].name, 'a skin file dropped on the settings window becomes a companion, saved and on its page there');
});

test('animations without their pictures fail, and nothing else', async () => {
  const none = await making('no worker starts');
  only(none.failed, 'have their pictures');
  assert.equal(none.failed[0].detail, '0 of 6 have one');
  only(none.open);
});

test('an editor that no Back leads out of fails, and says what is in the way', async () => {
  const stuck = await making('the editor is never left');
  assert.match(stuck.failed[0].name, /have their pictures$/);
  assert.match(stuck.failed[0].detail, /makeentry is out of reach, behind div\.ed-start/);
});

test('a picked animation that is lost on its way to the screen fails, says where, and nothing later is blamed', async () => {
  const good = await making([]);
  assert.match(good.one('"Use it"').detail, /^tailchase, 5400 ms$/);
  assert.deepEqual(good.notes, []);
  for (const [wrong, why] of [
    ["the pick isn't saved", /its file does not say that tailchase was picked/],
    ['"Use it" saves the old one', /in its file it does peekaboo, topple, colorcycle, without tailchase/],
    ['the screen has the old one', /it looks different \(peekaboo,topple,colorcycle, not peekaboo,topple,colorcycle,tailchase\)/],
    ['the old move plays', /it was peekaboo that played, not tailchase/],
    ['the move is cut short', /tailchase was over after 900 ms/],
    ['nothing plays', /tailchase did not play: unknown/],
    ['a drawing is not kept while it is unfinished', /the drawing is kept while it is unfinished: after 10 s it is not/],
    ['a used drawing stays among the unfinished ones', /its drawing is no longer among the unfinished ones: after 10 s it is still kept/],
  ]) {
    const r = await making(wrong);
    only(r.failed, 'an animation picked in the editor');
    assert.match(r.failed[0].detail, why, wrong);
    assert.deepEqual([names(r.open), r.notes], [[], []], wrong);
  }
});

test('the animation that is picked is one to pick at once, which a companion from a ready shape does not do by itself', () => {
  const { as, more, needs } = MADE_MOVES[PICK.move];
  assert.deepEqual([as.includes(PICK.as), more, needs, MADE_DEFAULTS.legs[PICK.as].includes(PICK.move)], [true, undefined, undefined, false]);
});

test('one that is not back as it was after a restart fails', async () => {
  for (const wrong of ['gone after a restart', 'off the screen after a restart']) {
    const r = await making(wrong);
    assert.match(r.failed[0].name, /^the app starts.*\(start 2\)/, wrong);
    assert.match(r.failed[0].detail, /my-000000000001 did not come/, wrong);
  }
  const drawn = await making('looks different after a restart');
  assert.match(drawn.failed[0].name, /^after a restart the same companion/);
  assert.match(drawn.failed[0].detail, /it looks different/);
});

test('a name that is lost or late when the window closes fails', async () => {
  const lost = await making('a typed name is lost');
  only(lost.failed, 'saved in time');
  only(lost.open);
  const late = await making('a typed name comes late');
  only(late.failed, 'saved in time');
  assert.match(late.failed[0].detail, /it took 2[78]\d\d ms/);
});

test('a skin that is lost when the window closes over it fails, and so does one that is not saved without a word', async () => {
  const lost = await making('an unfinished skin is lost');
  only(lost.failed, 'still being colored');
  assert.match(lost.failed[0].detail, /0 are kept, not one/);
  only((await making('an unfinished skin is not on the page')).failed, 'still being colored');
  const silent = await making('does not say that the skin is not saved');
  only(silent.failed, 'one that can not be saved then');
  assert.match(silent.failed[0].detail, /does not say what is not saved/);
  only((await making('closes though it can not save the skin')).failed, 'one that can not be saved then');
  only((await making('the last color is lost')).failed, 'one that can not be saved then');
});

test('apps that are not listed, have no icon or become no companion fail, and nothing later is blamed', async () => {
  const good = await making([]);
  assert.match(good.one('apps on this computer').detail, /^40 apps; 11 icons and 1 without one after \d+ ms; 2 to choose from$/);
  assert.match(good.one('an app dropped').detail, /^(Safari|Microsoft Edge), one of 3, on /);
  for (const [wrong, which, why] of [
    ['the apps can not be listed', 'apps on this computer', /there are none after/],
    ['no app has its icon', 'apps on this computer', /40 apps, and after \d+ ms 0 have their icon and 40 have none/],
    ['a dropped app is not known', 'an app dropped', /its page did not open/],
    ["an app's companion is not saved", 'an app dropped', /the app saved no companion/],
    ["an app's companion has another name", 'an app dropped', /it is called Companion, not/],
    ["an app's companion looks different on the screen", 'an app dropped', /it looks different/],
  ]) {
    const r = await making(wrong);
    only(r.failed, which);
    assert.match(r.failed[0].detail, why, wrong);
    assert.deepEqual([names(r.open), r.notes], [[], []], wrong);
  }
  assert.equal((await making('nothing is made of an icon')).failed.length, 2);
});

test('a name that is lost when the app quits fails', async () => {
  const lost = await making('a name typed at Quit is lost');
  only(lost.failed, 'when the app quits');
  assert.match(lost.failed[0].detail, /in its file/);
  only(lost.open);
  only((await making(['a typed name is lost', 'a name typed at Quit is lost'])).open, 'after another start it has its new name');
});

test('Pause and Resume: who goes on, who stays, and what the settings window says', async () => {
  const goes = await making('Pause stops nobody');
  assert.match(goes.failed[0].name, /^Pause stops/);
  assert.match(goes.failed[0].detail, /my-000000000001 went from/);
  const stays = await making('stays paused');
  assert.match(stays.failed[0].name, /^Resume lets/);
  only((await making('the settings miss the pause')).failed, 'Pause stops');
  only((await making('the settings miss the end of the pause')).failed, 'Resume lets');
});

test('one that is deleted has to go, for good, and Undo has to bring it back as it was', async () => {
  for (const wrong of ['its file stays', 'stays on the screen when deleted']) assert.match((await making(wrong)).failed[0].name, /^deleted in the settings window/, wrong);
  const none = await making('no Undo');
  only(none.failed, 'Undo brings it back');
  assert.match(none.failed[0].detail, /there is no undo:my-/);
  assert.match((await making('comes back different')).failed[0].detail, /it looks different/);
  only((await making('back after a restart')).failed, 'a deleted companion is not back');
});

test('a change that Quit loses fails, and so does an app that ends badly', async () => {
  const lost = await making('a change is lost on Quit');
  only(lost.failed, 'before Quit');
  assert.match(lost.failed[0].detail, /the file has the skin undefined, not gold/);
  const crash = await making('crashes on quit');
  only(crash.failed, 'it quits cleanly', 'when the app quits', 'it quits cleanly (start 3)', 'before Quit');
});

// ---------- "Save as a file" ----------
const filing = (wrong, system) => run([].concat(wrong), { only: ['files'], system });
const OPENS = 'opens one window of the system', EMPTY = 'confirmed into an empty folder', CANCELLED = 'cancelled, there is no file', TAKEN = 'over a file that is there',
  TWICE = 'pressed twice quickly', MEANWHILE = 'while it is open the companions go on', LOCKED = 'where nothing can be written', CLOSES = 'when the settings window closes with',
  QUITS = "Quit with the system's window open", BIN = 'among the deleted ones', ALL = [OPENS, CANCELLED, EMPTY, TAKEN, TWICE, MEANWHILE, LOCKED, CLOSES, QUITS];
const NOTHING = { open: 0, question: null, documents: [], locked: [] };
test('saving as a file: three starts, each check says what it saw, and nothing of it stays', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await filing([], system), said = name => r.one(name).detail;
    only(r.failed); only(r.open);
    assert.equal(r.results.filter(x => x.name.startsWith('the app starts')).length, 3);
    assert.equal(new Set(names(r.results)).size, r.results.length, 'no two have the same name');
    assert.equal(said(OPENS), 'Nova.companion.json, in front of it');
    assert.match(said(EMPTY), /^\d+ bytes$/);
    assert.match(said(TAKEN), /Replace it\?$/);
    assert.match(said(MEANWHILE), /^Bit went \d+ px/);
    assert.match(said(CLOSES), /^closed after \d+ ms, the system's window went with it$/);
    assert.match(said(QUITS), /^\d+ ms$/);
    assert.match(said(BIN), /^Ada \(my-.*, once it was switched on$/);
    assert.deepEqual(r.notes, system === 'macOS' ? ['into the Documents folder: macOS asks nothing, and the app says "saved"'] : []);
    assert.deepEqual(r.left, NOTHING);
  }
});

test("the next one is asked for only once the app knows that the last one was cancelled", async () => {
  const r = await filing('the app hears a moment later that it was cancelled');
  only(r.failed); only(r.open);
  assert.deepEqual(r.left, NOTHING);
});

test('a skin whose arms are chosen and not kept has no file to save, and fails before anything is saved', async () => {
  const lost = await filing('what is chosen of a skin is not kept');
  only(lost.failed, 'to be saved as a file');
  assert.match(lost.failed[0].detail, /its arms are kept: after 10 s the app saved nothing/);
});

test('each thing that can go wrong with saving fails its own check, and leaves nothing open', async () => {
  for (const [wrong, why, ...failed] of [
    ['the window for saving opens behind', /the settings window is in front of it$/, OPENS],
    ['it proposes another name', /its name for the file is "companion\.companion\.json"/, OPENS],
    ['it writes other bytes', /has another text, (\d+) bytes and not \1, and differs from byte 9 on/, EMPTY, TAKEN],
    ['something half written stays beside it', /the folder has \.companions-1-1\.tmp, companions-live-test\.companion\.json, not just companions-live-test\.companion\.json$/, EMPTY, TAKEN, CLOSES],
    ['the page does not say that it is saved', /the page does not say "Saved as a file"/, EMPTY],
    ['cancelled, it writes all the same', /the folder has companions-live-test\.companion\.json, not none/, CANCELLED],
    ['cancelled, the page says something', /the page says .*oops/, CANCELLED],
    ['cancelled, it says that it is saved', /^the page says "Saved as a file", and nothing was ever saved$/, CANCELLED],
    ['the system never asks first', /nobody was asked first, and the app says "saved"/, TAKEN],
    ['it writes before the answer', /^before the answer companions-live-test\.companion\.json has another text, 3 bytes and not 22/, TAKEN],
    ['its question goes away by itself', /^its question went away before anybody answered it, and the app says "saved"$/, TAKEN, LOCKED],
    ['it leaves the old text there', /companions-live-test\.companion\.json has another text, 22 bytes/, TAKEN],
    ['a second press opens a second window', /another one comes when the first is closed/, TWICE],
    ['the window for saving stops everyone', /^Bit was sent somewhere: after 60 s/, MEANWHILE],
    ['a name typed meanwhile is lost', /^the new name: after 5 s in its file/, MEANWHILE],
    ['the page does not say why it is not saved', /the page does not say "Nothing can be saved in that folder/, LOCKED],
    ['it writes where it may not', /companions-live-test\.companion\.json has another text, \d+ bytes and not 22/, LOCKED],
    ['the settings window hangs while it is open', /the settings window closes: after 10 s it is still open/, CLOSES],
    ['nothing can be saved after that', /no window comes, and the app says "closed"/, CLOSES, QUITS],
    ['Quit waits for the window for saving', /^it took 6\d\d\d ms, and should take 4000 at most$/, QUITS],
    ['the system notes a hang', /the system noted companions\.hang/, QUITS],
    ['a deleted one is not in the list', /there is no made:bin/, BIN],
    ['its file comes back different', /its file is another one/, BIN],
    ['brought back, it can not be switched on', /^it was switched on: after 60 s /, BIN],
  ]) {
    const r = await filing(wrong);
    only(r.failed, ...failed);
    assert.match(r.failed[0].detail, why, wrong);
    only(r.open);
    assert.deepEqual(r.left, NOTHING, wrong);
  }
  // (Windows shows both at once.)
  const both = await filing('a second press opens a second window', 'Windows');
  only(both.failed, TWICE);
  assert.match(both.failed[0].detail, /there are 2 windows/);
});

test('one that is on the screen by itself when it is brought back stays there', async () => {
  const r = await filing('brought back, it is on the screen by itself');
  only(r.failed); only(r.open);
  assert.match(r.one(BIN).detail, /, without being switched on$/);
});

test('a file that is said to be saved and is not where it was typed fails, with the place where it is instead, and is taken away there', async () => {
  const elsewhere = await filing('what is typed there does not count', 'Windows'), nowhere = await filing('it says "saved" and writes nothing', 'Windows');
  only(elsewhere.failed, EMPTY);
  assert.equal(elsewhere.failed[0].detail, 'the app says "saved", and the folder has no file, not just companions-live-test.companion.json. Instead there is Nova.companion.json in /documents, to the byte what the app keeps');
  assert.deepEqual(elsewhere.notes, ['"Save as a file": a file went to /documents/Nova.companion.json, and was taken away there']);
  only(nowhere.failed, EMPTY);
  assert.equal(nowhere.failed[0].detail, 'the app says "saved", and the folder has no file, not just companions-live-test.companion.json. There is no new one either in /documents');
  // (What comes later would go there again, perhaps over a file of somebody's.)
  for (const r of [elsewhere, nowhere]) {
    only(r.open, TAKEN, LOCKED, CLOSES);
    for (const { detail } of r.open) assert.equal(detail, 'no file has gone yet where this test typed it');
    assert.deepEqual(r.left, NOTHING);
  }
  const onMac = await filing('it says "saved" and writes nothing', 'macOS');
  assert.match(onMac.failed[0].detail, /There is no new one either in any other folder this test may look into$/);
  assert.deepEqual(onMac.notes, ['into the Documents folder: not tried: no file has gone yet where this test typed it']);
});

test("what the system asks is answered once all of it is there, and each step can be followed afterwards", async () => {
  const r = await filing('its question is built slowly', 'Windows');
  only(r.failed); only(r.open);
  const from = r.traced.findIndex(text => text.includes(TAKEN)), steps = r.traced.slice(from, r.traced.findIndex(text => text.includes(TWICE)));
  assert.deepEqual(steps.map(text => text.replace(/^(the (?:app's log|system's windows)): .*?("asks":(?:true|null|\{"text)|"done"|"open":\[\]).*$/, '$1 $2')).slice(1), [
    `the app's log "asks":true`, `the system's windows "asks":null`, 'types companions-live-test.companion.json in /saved/taken', 'done', 'presses "save"', 'done',
    `the system's windows "asks":{"text`, `the system's windows "asks":{"text`, 'presses "yes"', 'done', `the system's windows "open":[]`, `the app's log "done"`]);
});

test("the parts of the system's question come in any order on macOS: it's the same question all the same", async () => {
  const r = await filing([], 'macOS');
  only(r.failed); only(r.open);
  const from = r.traced.findIndex(text => text.includes(TAKEN)), steps = r.traced.slice(from, r.traced.findIndex(text => text.includes(TWICE)));
  assert.equal(steps.filter(text => text.startsWith("the system's windows: ") && text.includes('replaces')).length, 1, 'noted once, as it stays the same');
});

test('a window for saving that never comes fails once, and nothing more is asked of it', async () => {
  const r = await filing('the window for saving never comes');
  only(r.failed, OPENS);
  assert.match(r.failed[0].detail, /after 20 s it is not there$/);
  only(r.open, ...ALL.slice(1));
  assert.match(r.notes[0], /not tried: /);
});

test("what the system does not let the test do, or refuses itself, is not tested: no failure, and no pass", async () => {
  for (const system of ['macOS', 'Windows']) {
    for (const [wrong, why, ...open] of [
      ['other programs can not be looked at', /^made up$/, ...ALL],
      ['the window for saving looks unknown', /it is not there, only a sheet with 3 parts$/, ...ALL],
      ['nothing can be typed there', /^made up$/, CANCELLED, EMPTY, TAKEN, LOCKED, CLOSES],
      ['the system refuses the folder itself', /^the system says: You may not save there\.$/, LOCKED],
      ['every folder can be written to', /^here everything can be written to$/, LOCKED],
      ['its question stays after "yes"', /^after "yes": after 5 s it still asks: companions-live-test\.companion\.json is there already\. Replace it\?$/, TAKEN, LOCKED],
    ]) {
      const r = await filing(wrong, system);
      only(r.failed);
      only(r.open, ...open);
      assert.match(r.open[0].detail, why, wrong);
      assert.deepEqual(r.left, NOTHING, wrong);
    }
  }
});

test("a window for saving may outlive the settings window, and macOS may ask about the documents: both are only said", async () => {
  const stays = await filing('the window for saving stays');
  only(stays.failed); only(stays.open);
  assert.match(stays.one(CLOSES).detail, /stayed, until it was cancelled$/);
  const asks = await filing('macOS asks about the documents');
  only(asks.failed); only(asks.open);
  assert.deepEqual(asks.notes, ['into the Documents folder: macOS asks "It would like to access your Documents folder.", answered with no, and the app says no-rights']);
  assert.deepEqual(asks.left.question, null);
  assert.deepEqual(asks.left.documents, []);
});

// ---------- where clicks go ----------
// ---------- text kept free ----------
const free = (wrong, system) => run([].concat(wrong), { only: ['free'], system });

test('text kept free: they leave a window, go out of sight where there is no place, and come back', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await free([], system);
    assert.deepEqual([names(r.failed), names(r.open)], [[], []]);
    assert.match(r.one('opens behind somebody').detail, /^bit on floor at \d+, robot on floor at \d+$/);
  }
});

test('whoever stays over a window, or has no reason to go out of sight, fails, and what needs the first is not tested', async () => {
  for (const wrong of ['they stay over a window', 'they find no room where there is some']) {
    const r = await free(wrong);
    assert.ok(r.failed.some(one => one.name.includes('opens behind somebody')), wrong);
    assert.ok(r.open.length >= 2, wrong);
  }
});

test('with no place left: staying, coming and going, being gone and never coming back fail', async () => {
  only((await free('the last ones stay all the same')).failed, 'there is no place');
  only((await free('they come and go')).failed, 'there is no place');
  only((await free('nobody comes back')).failed, 'they are back by themselves');
  assert.ok((await free('one without a place is taken off the screen')).failed.some(one => one.name.includes('there is no place')));
});

const clicking = (wrong, system) => run([].concat(wrong), { only: ['clicks'], system });
const STILL = 'under a still pointer', ONE_PLACE = 'goes to whoever is there by the log', GAP = 'a click in any gap', BODY = 'a click on each part that can be seen', DRAG = 'a drag that starts there';
test('where clicks go: every check says the place, what is there by the log, and who got it', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await clicking([], system), said = name => r.one(name).detail;
    only(r.failed); only(r.open);
    assert.match(said(STILL), /^at 752,756, where by the log a part of my-ribbons00001 is there, it takes clicks/);
    assert.match(said(ONE_PLACE), /^at 752,756, where by the log a part of my-ribbons00001 is there, it went to my-ribbons00001$/);
    assert.match(said(GAP), /^at 300,708, where by the log nothing of anyone is there \(my-corners00001 has 4 parts, \d+ away, my-ribbons00001 has 1 part, \d+ away\), it went to the window behind \(1 down, 1 up\), and so at 8 more places$/);
    assert.match(said(BODY), /^at 366,642, where by the log a part of my-corners00001 is there, it went to my-corners00001, and so at 3 more places$/);
    assert.match(said(DRAG), /^160 px, and it landed on floor$/);
    assert.ok(r.results.reduce((sum, x) => sum + x.seconds, 0) < 100, 'it takes a minute and a half');
  }
});

test('each thing that can go wrong with clicks fails its own check, and no other', async () => {
  for (const [wrong, name, why, ...open] of [
    ['does not stay where it is', 'two companions somebody made rest', /my-corners00001 stays where it is: after 40 s it has rested for \d\.\d s only/],
    ['the window flickers', STILL, /^at 752,756, where by the log a part of my-ribbons00001 is there, it changed \d\d times in 2\d s, after 0\.0, 0\.\d/],
    ['a click at an edge goes to both', ONE_PLACE, /a part of my-ribbons00001 is there, it went to the window behind \(1 down, 1 up\) and my-ribbons00001$/],
    ['the whole box takes clicks', GAP, /^at 300,708, where by the log a part of my-corners00001 is there, it went to my-corners00001;/],
    ['a place beside it takes clicks', GAP, /^at 204,642, where by the log a part of my-corners00001 is there, it went to my-corners00001$/],
    ['one of its squares takes no clicks', BODY, /^at 234,774, where by the log nothing of anyone is there .*, it went to the window behind \(1 down, 1 up\)$/, DRAG],
    ['a click at an edge is lost half way', ONE_PLACE, /a part of my-ribbons00001 is there, it went to the window behind \(1 down, 0 up\)$/],
    ['a gap takes clicks for nobody', GAP, /nothing of anyone is there .*, it went to the app's window, which had nobody there(;|$)/],
    ['nothing takes clicks', BODY, /nothing of anyone is there \(nobody takes clicks anywhere\), it went to the window behind \(1 down, 1 up\)(;|$)/, STILL, DRAG],
    ['a click on a companion goes to both', BODY, /it went to the window behind \(1 down, 1 up\) and my-corners00001(;|$)/, DRAG],
    ['a drag leaves it behind', DRAG, /it goes with the pointer: after 5 s nobody holds it\. The press at 366,642, where .* it went to my-corners00001$/],
  ]) {
    const r = await clicking(wrong);
    only(r.failed, name);
    assert.match(r.failed[0].detail, why, wrong);
    only(r.open, ...open);
  }
});


test('two that stand too close to each other are sent apart, and a pointer that can not be moved is not tested', async () => {
  const close = await clicking('they start close together');
  only(close.failed); only(close.open);
  assert.match(close.results[1].detail, new RegExp(`${CORNERS.id} at 200,780, ${RIBBONS.id} at 800,780`));
  const stuck = await clicking('the pointer can not be moved');
  only(stuck.failed);
  only(stuck.open, STILL, ONE_PLACE, GAP, BODY, DRAG);
  assert.equal(stuck.open[0].detail, 'made up');
});

test('taking clicks begins at the edge: a window that only stops taking them there has it the wrong way round', async () => {
  const r = await clicking('it takes clicks beside an edge and none at it');
  only(r.failed, STILL, ONE_PLACE);
  assert.match(r.one(STILL).detail, /a part of my-ribbons00001 is there, it stopped taking clicks when the pointer came/);
  assert.match(r.one(ONE_PLACE).detail, /it went to the window behind \(1 down, 1 up\)$/);
});

test('a place where another window is in front, or a button that can not be pressed, is not tested and no failure', async () => {
  const covered = await clicking('another window is in front there');
  only(covered.failed); only(covered.open, GAP, BODY, DRAG);
  assert.match(covered.one(GAP).detail, /^at 366,708 the test's window is not in front: a window of somebody; at /);
  // What is wrong at another place is found all the same.
  const both = await clicking(['another window is in front there', 'a place beside it takes clicks']);
  only(both.failed, GAP);
  assert.match(both.one(GAP).detail, /^at 204,642, where by the log a part of my-corners00001 is there, it went to my-corners00001$/);
  // (The pointer is where it should be. Only the system's own answer says that nothing of the press will come.)
  const refused = await clicking('its button can not be pressed');
  only(refused.failed); only(refused.open, STILL, ONE_PLACE, GAP, BODY, DRAG);
});

// ---------- snowballs ----------
const snowing = (wrong, system) => run([].concat(wrong), { only: ['snow'], system });
const COMES = 'one of them makes a snowball', TAKES = 'a press on it takes it', FALLS = 'let go standing still', STANDS = 'let go on one that stands in the snow', RIGHT_BESIDE = 'a click right beside it', ACROSS = 'goes across it and a companion',
  OVER_ONE = 'let go over a companion', OVER_TOP = 'let go over the top of the screen', FLIES = 'it flies the way it was flung', HITS = 'thrown at a companion', HILL = 'pulled out of a hill of snow', NO_SNOW = 'when the snow is switched off';
const BALLS = [TAKES, FALLS, STANDS, RIGHT_BESIDE, ACROSS, OVER_ONE, OVER_TOP, FLIES, HITS, HILL, NO_SNOW];
test('a snowball: every check says what became of it, and the next click on the window behind arrives', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await snowing([], system), said = name => r.one(name).detail;
    only(r.failed); only(r.open);
    assert.match(said(COMES), /^offered at 772,\d+ after \d+ s$/);
    assert.match(said(TAKES), /^at 120,768, where by the log a part of snowball is there, it went to snowball$/);
    assert.match(said(FALLS), /^48 px down$/);
    assert.match(said(STANDS), /^on it \d\d px higher, and off again$/);
    assert.match(said(RIGHT_BESIDE), /where by the log nothing of anyone is there .*, it went to the window behind \(1 down, 1 up\)$/);
    assert.match(said(ACROSS), /it went to the window behind \(1 down, 1 up\)$/);
    assert.match(said(FLIES), /^flung (left|right) and up, it left with -?\d+,-\d+ px a second, \d° off, and got \d{3} px further; then it was gone$/);
    assert.match(said(HITS), /^bit turned by 0\.2$/);
    assert.match(said(HILL), /^one of 24 px came out at 550,\d+, and is \w+; the title bar 12 px under the hill got its press$/);
    assert.ok(r.results.reduce((sum, x) => sum + x.seconds, 0) < 120, 'it takes less than two minutes');
  }
});

test('a ball that was thrown back onto the edge of a window, where nothing of the test is behind it, is one like any other', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await snowing(['rubbing gives no ball', 'every other ball is one thrown back onto the window'], system), said = name => r.one(name).detail;
    only(r.failed); only(r.open);
    assert.match(said(RIGHT_BESIDE), /where by the log nothing of anyone is there .*, it went to the window behind \(1 down, 1 up\)$/);
  }
});

test('without any snow on the floor, which the window in front of it keeps bare, there are balls all the same', async () => {
  for (const system of ['macOS', 'Windows']) {
    const r = await snowing('no snow lies on the floor', system);
    only(r.failed); only(r.open);
  }
});

test('balls come from the snow or from a companion: where one of the two gives no more, every check has its ball all the same', async () => {
  for (const system of ['macOS', 'Windows']) for (const wrong of ['nobody makes another ball', 'rubbing gives no ball']) {
    const r = await snowing(wrong, system);
    only(r.failed); only(r.open);
  }
});

test('a snowman on the way of a swing is no fault of the app: the ball is thrown again, and where one always stands it is not tested', async () => {
  const once = await snowing('a snowman is in the way of the first swing');
  only(once.failed); only(once.open);
  assert.match(once.one(HITS).detail, /^bit turned by 0\.2$/);
  const always = await snowing('a snowman is always in the way of a swing');
  only(always.failed); only(always.open, HITS);
  assert.match(always.one(HITS).detail, /^3 times a snowman was in the way: swung \d+ px in \d+ ms and let go, it was gone \(it met snowman-1\), not thrown$/);
});

test('a hill is pressed where nobody stands', async () => {
  const r = await snowing('somebody stands at the middle of a hill');
  only(r.failed); only(r.open);
  assert.match(r.one(HILL).detail, /^one of 24 px came out at 6\d\d,\d+/);
});

test('... and one with somebody on the floor well below it can be pressed at its middle', async () => {
  const r = await snowing('somebody stands on the floor under a hill');
  only(r.failed); only(r.open);
  assert.match(r.one(HILL).detail, /^one of 24 px came out at 800,\d+/);
});

test('each thing that can go wrong with a snowball fails its own check, and no other', async () => {
  for (const [wrong, name, why, ...open] of [
    ['no ball ever comes', COMES, /^there was none within 90 s$/],
    ['a ball falls off the one it is set on', STANDS, /^it stands on the other one: after 5 s the uppermost one there is at \d+,\d+, and the first was at \d+,\d+$/],
    ['what stands in the snow takes no clicks', STANDS, /^the first one takes clicks: after 5 s it does not$/],
    ['two on one another take no clicks', STANDS, /^it stands on the other one: after 5 s the uppermost one there is gone, and the first was at/],
    ['no hill takes a press', HILL, /^a hill on the window can be pressed into: after 120 s there is none$/],
    ['a hill takes the title bar too', HILL, /got 0 of 1 press, where by the log a part of snow-1 is there; it went to snowball$/],
    ['nothing comes out of a hill', HILL, /^no ball came out of the hill\. The press at /],
    ['a click beside a ball is taken', RIGHT_BESIDE, /a part of snowball is there, it went to snowball$/],
    ['a ball takes a press that began elsewhere', ACROSS, /it went to the window behind \(1 down, 0 up\) and snowball$/],
    ['a ball flies through everybody', HITS, /^it went through bit, and is gone at/],
    ['nobody minds a hit', HITS, /^it hit bit, which only turned by 0\.01/],
    ['a ball stays in the hand without snow', NO_SNOW, /^the snow is switched off: after 3 s the ball is inHand$/],
    ['the window gets the end of a press on a ball', NO_SNOW, /it went to the window behind \(0 down, 1 up\) and snowball$/],
  ]) {
    const r = await snowing(wrong);
    only(r.failed, name);
    assert.match(r.failed[0].detail, why, wrong);
    only(r.open, ...open);
    assert.ok(r.results.reduce((sum, x) => sum + x.seconds, 0) < 210, `${wrong}: it takes less than three and a half minutes`);
  }
});

test('one that is sent up into the snow and goes down again at once with the first ball: that ball will do', async () => {
  const r = await snowing('off again at once with the first ball');
  only(r.failed); only(r.open);
});

test('one that goes on by itself to where enough snow lies is left to that, and makes the first ball there', async () => {
  const r = await snowing('snow only where it goes by itself');
  only(r.failed); only(r.open);
});

test('what goes wrong with every ball, or after it, fails wherever it matters', async () => {
  const both = await snowing('a press on a ball goes to both');
  only(both.failed, TAKES, FALLS, STANDS, OVER_ONE, HITS);       // (the others take one that is above the window, as a hill is)
  for (const { detail } of both.failed) assert.match(detail, /it went to the window behind \(\d down, 1 up\) and snowball$/);
  const hangs = await snowing('a ball hangs in the air'), others = BALLS.filter(name => name !== TAKES && name !== HILL);
  only(hangs.failed, TAKES, HILL);
  for (const { detail } of hangs.failed) assert.match(detail, /^the ball comes to an end: after 10 s it is flying at \d+,\d+$/);
  only(hangs.open, ...others);
  const sticks = await snowing('a ball sticks to the pointer at the top');
  only(sticks.failed, OVER_TOP, HILL);
  assert.match(sticks.failed[0].detail, /^the ball leaves the hand: after 3 s it is still in it$/);
  only(sticks.open, FLIES, HITS);
  const drops = await snowing('a throw is a drop');
  only(drops.failed, FLIES, HITS);
  assert.match(drops.failed[0].detail, /^swung 224 px in \d+ ms and let go, it was dropped, not thrown$/);
  const wrongWay = await snowing('a ball flies the wrong way');
  only(wrongWay.failed, FLIES);
  assert.match(wrongWay.failed[0].detail, /127° off, and got 0 px further$/);
  only(wrongWay.open, HITS);
  assert.match(wrongWay.open[0].detail, /^it flew past bit 3 times$/);
  const stops = await snowing('clicks stop after a throw');
  only(stops.failed, FLIES, HITS, HILL, NO_SNOW);
  assert.match(stops.failed.find(({ name }) => name.includes(HILL)).detail, /got 0 of 1 press, .*; the app's window got it, which had nobody there$/);
  for (const { detail } of stops.failed.filter(({ name }) => !name.includes(HILL))) assert.match(detail, /But of the next click: at \d+,671, where .*, it went to the app's window, which had nobody there$/);
});

test('without another ball, or with a pointer that can not be moved, the rest is not tested', async () => {
  const one = await snowing('only one ball ever comes');
  only(one.failed);
  only(one.open, ...BALLS.slice(2).filter(name => name !== HILL));       // (the first one is lying there for the next check; the hill's comes out of the snow)
  assert.match(one.open[0].detail, /^nobody made another ball within 75 s; the last one is (put|lying|gone)$/);
  const stuck = await snowing('the pointer can not be moved');
  only(stuck.failed);
  only(stuck.open, COMES);
});

// ---------- the settings window while nobody can see it ----------
const unseen = (wrong, system) => run([].concat(wrong), { only: ['unseen'], system });
const TRAY = 'opened from the tray while it is', NAME = 'saved in time when it closes while it is', OVER = 'when that window goes', REFUSED = 'what can not be saved when the settings window closes while it is';
test('a window nobody can see: each check says whether the system went on drawing it, and either way is fine', async () => {
  for (const system of ['macOS', 'Windows']) {
    const stops = await unseen([], system), goesOn = await unseen('the system goes on drawing it', system);
    for (const [r, how] of [[stops, /the system had stopped drawing it$/], [goesOn, /the system went on drawing it$/]]) {
      assert.deepEqual([names(r.failed), names(r.open), r.pictures, r.notes], [[], [], [], []]);
      const own = r.results.filter(x => [TRAY, NAME, OVER, REFUSED].some(part => x.name.includes(part)));
      assert.equal(own.length, 9);
      for (const { detail } of own) assert.match(detail, how);
      for (const { detail } of own.filter(x => x.name.includes(REFUSED))) assert.match(detail, /^the window in use kept the keyboard/);
    }
  }
});

test('a change the window misses while nobody sees it fails, and so does a page that is never drawn again', async () => {
  const missed = await unseen('misses what changes while nobody sees it');
  only(missed.failed, OVER, TRAY, TRAY, TRAY);
  assert.match(missed.failed[0].detail, /does not say that everyone is paused/);
  const dark = await unseen('never drawn again');
  only(dark.failed, OVER, TRAY, TRAY, TRAY, `${REFUSED} minimized`);
  assert.match(dark.failed[0].detail, /its page has drawn nothing/);
});

test('a window the tray does not bring to the front fails', async () => {
  for (const system of ['macOS', 'Windows']) {
    const { failed } = await unseen('stays behind when opened from the tray', system);
    only(failed, `${TRAY} covered`, `${TRAY} minimized`, `${TRAY} behind a full-screen`);
    assert.match(failed[0].detail, /the test's window is in front of it/);
    assert.match(failed[1].detail, /it is not on the screen/);
  }
});

test('a typed name that is lost or late when a window nobody sees closes fails', async () => {
  const lost = await unseen('a name typed before nobody saw it is lost');
  only(lost.failed, NAME, NAME, NAME, `${REFUSED} behind a full-screen`);
  assert.match(lost.failed[0].detail, /nothing was saved/);
  const late = await unseen('a name typed before nobody saw it comes late');
  only(late.failed, NAME, NAME, NAME);
  assert.match(late.failed[0].detail, /it took 2[78]\d\d ms/);
});

test('a window that closes with something unsaved, or keeps it to itself, fails', async () => {
  const minimized = `${REFUSED} minimized`, behind = `${REFUSED} behind a full-screen`;
  for (const [wrong, why, ...where] of [
    ['closes though it can not save', /it stays open: after 10 s the app does not say so/, minimized, behind],
    ['stays away though it has something to say', /it is not on the screen/, minimized],
    ['does not say that something is not saved', /it does not say what is not saved, but \[\]/, minimized, behind],
    ['does not name what is not saved', /it does not say what is not saved, but \["Close the window again/, minimized, behind]]) {
    const { failed } = await unseen(wrong);
    only(failed, ...where);
    for (const { detail } of failed) assert.match(detail, why, wrong);
  }
});

test('a window that takes the keyboard to say something, or pulls anyone out of full screen for it, fails', async () => {
  for (const system of ['macOS', 'Windows']) {
    const takes = await unseen('takes the keyboard to say something', system);
    only(takes.failed, `${REFUSED} minimized`, `${REFUSED} behind a full-screen`);
    for (const { detail } of takes.failed) assert.match(detail, /it took the keyboard/);
    const pulls = await unseen('pulls everyone out of full screen to say something', system);
    only(pulls.failed, `${REFUSED} behind a full-screen`);
    assert.match(pulls.failed[0].detail, /it came in front of the full-screen window/);
  }
  const never = await unseen("the test's window never gets the keyboard");
  only(never.failed); only(never.open);
  assert.match(never.one(REFUSED).detail, /^not seen: whether it takes the keyboard/);
});

test('a window that was never out of sight is not tested', async () => {
  const minimized = await unseen('is never minimized');
  only(minimized.open, `${TRAY} minimized`, `${NAME} minimized`, `${REFUSED} minimized`);
  only(minimized.failed);
  const beside = await unseen('a new window opens behind');
  only(beside.open, OVER, `${TRAY} covered`, `${NAME} covered`);
  only(beside.failed);
  const refused = await unseen('full screen refused');
  only(refused.open, `${TRAY} behind a full-screen`, `${NAME} behind a full-screen`, `${REFUSED} behind a full-screen`);
  only(refused.failed);
  // (The system says that something is full screen, but the settings window is in front all the time.)
  for (const system of ['macOS', 'Windows']) {
    const still = await unseen('a full-screen window never comes in front', system);
    only(still.open, `${TRAY} behind a full-screen`, `${NAME} behind a full-screen`, `${REFUSED} behind a full-screen`);
    for (const { detail } of still.open) assert.match(detail, /it is still in front/);
    only(still.failed);
  }
});

// ---------- Show me ----------
test('Show me: nothing happening, a trip it denies and an answer to another one all fail', async () => {
  const nothing = await run(['nothing happens'], { only: ['travel'] });
  only(nothing.failed, ...['bit', 'robot'].flatMap(id => ['jetpack', 'parachute'].map(key => `${key} (${id}), nothing but the floor`)));
  assert.match(nothing.failed[0].detail, /says it played, but the companion never set off/);
  const denied = await run(['moves but says no'], { only: ['travel'] });
  assert.equal(denied.failed.length, 16);
  assert.match(denied.failed[0].detail, /says it did not play: room \(the companion travelled\)/);
  const another = await run(['answers another'], { only: ['travel'] });
  assert.equal(another.failed.length, 16);
  assert.match(another.failed[0].detail, /did not answer/);
});

test('Show me: no room is not tested with only the floor, and fails with a window', async () => {
  const floor = await run(['no room on the floor'], { only: ['travel'] });
  assert.deepEqual([floor.failed.length, floor.open.length], [0, 8]);
  const always = await run(['says no and stays'], { only: ['travel'] });
  assert.deepEqual([always.failed.length, always.open.length], [8, 8]);
  assert.ok(always.failed.every(f => f.name.includes('with a window')));
});

// ---------- a picture of the screen ----------
test('where the machine shows nothing else the app draws without the graphics card for that picture, and for nothing else', async () => {
  const starts = [], there = desktop({ system: 'macOS' }), card = { env: { COMPANIONS_DEBUG_NO_CARD: '1' }, note: 'drawn in software' };
  let asked = 0;
  const go = async (only, more = {}) => {
    starts.length = 0;
    const { results, notes } = await liveTest({ ...there, only, picture: () => {}, trace: () => {}, drawing: async () => { asked++; return card; }, startApp: (part, options) => { starts.push([part, options.env?.COMPANIONS_DEBUG_NO_CARD]); const app = there.startApp(part, options); more.started?.(app); return app; } });
    return { notes, one: results.find(r => r.part === 'picture' && r.name.startsWith('a picture')), bad: results.filter(r => r.status !== 'pass') };
  };
  const both = await go(['picture', 'rest']);
  assert.deepEqual([starts, asked, both.bad], [[['picture', '1'], ['rest', undefined]], 1, []]);
  assert.deepEqual([both.one.detail, both.notes.filter(n => n.includes('drawn in software')).length], ['the companion is there, drawn in software', 1]);
  await go(['rest']);
  assert.deepEqual([starts, asked], [[['rest', undefined]], 1], 'nobody asks where no picture is taken');
});

test('an app that could not turn the graphics card off is not blamed for a companion that is missing in the picture', async () => {
  const there = desktop({ system: 'macOS', wrong: ['the companion is not in the picture'] });
  const { results } = await liveTest({ ...there, only: ['picture'], picture: () => {}, trace: () => {}, drawing: async () => ({ env: { COMPANIONS_DEBUG_NO_CARD: '1' }, note: 'drawn in software' }),
    startApp: (part, options) => { const app = there.startApp(part, options); app.log.entries.push({ kind: 'no_card', window: 'overlay-0', problem: 'made up' }); return app; } });
  const one = results.find(r => r.name.startsWith('a picture'));
  assert.deepEqual([one.status, one.detail], ['not tested', 'the companion is MISSING; and the app still draws with the graphics card: made up']);
});

// ---------- the rest ----------
test('a crash on quitting, a busy app at rest and a browser that stays away fail', async () => {
  const crash = await run(['crashes on quit'], { only: ['start'] });
  only(crash.failed, 'quits cleanly');
  assert.match(crash.failed[0].detail, /exit code 3/);
  only((await run(['busy at rest'], { only: ['rest'] })).failed, 'resting, it uses less than 20 %');
  const closed = (await run(['no browser opens'], { only: ['rest'] })).failed;
  only(closed, '"Source code" opens the page with the code in the browser');
  assert.match(closed[0].detail, /it is not there/);
});

test('a companion that is missing in a picture of the screen fails, but on a machine that shows nothing painted it is not judged', async () => {
  const NAME = 'a picture of the screen shows the companion where its log says it is';
  for (const [wrong, system, status, says] of [
    ['', 'macOS', 'pass', /^the companion is there$/],
    ['the companion is not in the picture', 'macOS', 'FAIL', /^the companion is MISSING$/],
    ['the control shows no text', 'macOS', 'FAIL', /^the companion is MISSING; in an ordinary web view: element 100 %, canvas 100 %, text 0 %$/],
    ['the companion is not in the picture', 'Windows', 'FAIL', /^the companion is MISSING$/],
    ['nothing painted is shown', 'macOS', 'not judged', /^this machine shows no painted web content: not judged; the companion is MISSING$/],
    ['the control can not tell', 'macOS', 'not tested', /^the companion is MISSING; .* can't be told: made up$/],
    ['there is no picture of the screen', 'macOS', 'not tested', /^no picture: made up$/],
  ]) {
    const r = await run([wrong].filter(Boolean), { only: ['picture'], system }), one = r.one(NAME);
    assert.deepEqual([one.status, r.results.filter(x => x.status !== 'pass').length, r.pictures], [status, Number(status !== 'pass'), ['FAIL', 'not judged'].includes(status) ? [NAME] : []], `${wrong}, ${system}`);
    assert.match(one.detail, says);
  }
});
