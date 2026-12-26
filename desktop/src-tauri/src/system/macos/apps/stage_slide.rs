//! What the window list and a snapshot have while two apps take turns in Stage Manager, and while somebody drags a window out of
//! its strip.

use std::collections::HashMap;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use objc2_app_kit::{NSApplicationActivationOptions, NSRunningApplication};
use objc2_core_foundation::CGPoint;
use objc2_core_graphics::{CGEvent, CGEventTapLocation, CGEventType, CGMouseButton};

use super::super::super::{AppWindow, Rect, Snapshot};
use super::super::{build, display, list, skip_reason, stage_frames, Held, NORMAL_LAYER, STAGE_MANAGER};
use super::ax;

const BEFORE: Duration = Duration::from_millis(300);
const AFTER: Duration = Duration::from_secs(3);
const STEP: Duration = Duration::from_millis(8);
const PREF: [&str; 2] = ["com.apple.WindowManager", "GloballyEnabled"];

fn quiet(command: &mut Command) -> &mut Command {
    command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null())
}

fn set_stage(on: bool) -> std::io::Result<std::process::ExitStatus> {
    quiet(Command::new("/usr/bin/defaults").arg("write").args(PREF).args(["-bool", if on { "true" } else { "false" }]))
        .status()
}

struct Stage(Option<bool>);

impl Stage {
    fn read() -> Result<Self, Box<dyn std::error::Error>> {
        let read = Command::new("/usr/bin/defaults").arg("read").args(PREF).output()?;
        let was = match (read.status.code(), String::from_utf8_lossy(&read.stdout).trim()) {
            (Some(0), "1" | "true" | "YES") => Some(true),
            (Some(0), "0" | "false" | "NO") => Some(false),
            (Some(1), "") => None,
            _ => return Err("could not read the Stage Manager preference".into()),
        };
        Ok(Self(was))
    }
}

impl Drop for Stage {
    fn drop(&mut self) {
        let restored = match self.0 {
            Some(on) => set_stage(on),
            None => quiet(Command::new("/usr/bin/defaults").arg("delete").args(PREF)).status(),
        };
        if !restored.is_ok_and(|s| s.success()) {
            eprintln!("could not restore the Stage Manager preference");
        }
    }
}

struct Files(PathBuf);

impl Drop for Files {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// A child we started. Reap it so its pid cannot be reused before cleanup.
struct Process(Child);

impl Drop for Process {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

/// An app opened for the test, by its pid. It is gone again at the end.
struct Opened(u32);

impl Drop for Opened {
    fn drop(&mut self) {
        let _ = quiet(Command::new("/bin/kill").arg(self.0.to_string())).status();
    }
}

/// Opens the file with this app, which isn't running yet. (Started as the program it is, Safari took no file from `open` on
/// GitHub's Mac.)
fn start(bundle: &str, name: &str, file: &Path) -> Result<Opened, Box<dyn std::error::Error>> {
    if ax::pid_of(bundle).is_some() {
        return Err(format!("{name} is already running").into());
    }
    let said = Command::new("/usr/bin/open")
        .args(["-a", name])
        .arg(file)
        .args(["--args", "-ApplePersistenceIgnoreState", "YES"])
        .stdin(Stdio::null())
        .output()?;
    let wait = Instant::now();
    loop {
        if let Some(pid) = ax::pid_of(bundle) {
            return Ok(Opened(pid));
        }
        if wait.elapsed() >= Duration::from_secs(20) {
            return Err(format!("{name} did not start: {}, {}", said.status, String::from_utf8_lossy(&said.stderr).trim()).into());
        }
        thread::sleep(Duration::from_millis(50));
    }
}

fn activate(pid: u32) -> bool {
    objc2::rc::autoreleasepool(|_| {
        NSRunningApplication::runningApplicationWithProcessIdentifier(pid as libc::pid_t)
            .is_some_and(|app| app.activateWithOptions(NSApplicationActivationOptions::empty()))
    })
}

// NSWorkspace updates its frontmost application on the main run loop. The test harness owns
// ours, so read the same property from a helper with a running main loop.
const FRONT: &str = r#"
ObjC.import('AppKit');
const workspace = $.NSWorkspace.sharedWorkspace;
const output = $.NSFileHandle.fileHandleWithStandardOutput;
const loop = $.NSRunLoop.currentRunLoop;
let before = -1;
while (true) {
    const pid = Number(workspace.frontmostApplication.processIdentifier) || 0;
    if (pid !== before) {
        output.writeData($(pid + '\n').dataUsingEncoding($.NSUTF8StringEncoding));
        before = pid;
    }
    if (!loop.runMode_beforeDate($.NSDefaultRunLoopMode, $.NSDate.dateWithTimeIntervalSinceNow(0.004))) {
        $.NSThread.sleepForTimeInterval(0.004);
    }
}
"#;

struct Front {
    process: Process,
    reader: Option<thread::JoinHandle<()>>,
    pid: Arc<AtomicU32>,
}

impl Front {
    fn start() -> std::io::Result<Self> {
        let mut process = Process(
            quiet(Command::new("/usr/bin/osascript").args(["-l", "JavaScript", "-e", FRONT]))
                .stdout(Stdio::piped())
                .spawn()?,
        );
        let output = process.0.stdout.take().expect("piped output");
        let pid = Arc::new(AtomicU32::new(0));
        let latest = Arc::clone(&pid);
        let reader = thread::spawn(move || {
            for line in BufReader::new(output).lines().map_while(Result::ok) {
                if let Ok(pid) = line.parse() {
                    latest.store(pid, Ordering::Relaxed);
                }
            }
            latest.store(0, Ordering::Relaxed);
        });
        Ok(Self { process, reader: Some(reader), pid })
    }

    fn pid(&self) -> Option<u32> {
        match self.pid.load(Ordering::Relaxed) {
            0 => None,
            pid => Some(pid),
        }
    }
}

impl Drop for Front {
    fn drop(&mut self) {
        let _ = self.process.0.kill();
        if let Some(reader) = self.reader.take() {
            let _ = reader.join();
        }
    }
}

#[derive(Clone, Copy, PartialEq)]
struct Row {
    id: u32,
    who: &'static str,
    rank: usize,
    layer: i32,
    alpha: f64,
    frame: Rect,
    skip: Option<&'static str>,
}

struct Look {
    at: Instant,
    read: Duration,
    rows: Vec<Row>,
    snap: Snapshot,
    front: Option<u32>,
}

struct Desk {
    pids: [u32; 2],
    front: Front,
    held: Held,
    manager: HashMap<u32, bool>,
}

impl Desk {
    fn look(&mut self) -> Look {
        objc2::rc::autoreleasepool(|_| {
            let at = Instant::now();
            let listed = list::windows();
            let read = at.elapsed();
            let front = self.front.pid();
            let snap = build(&display::displays(), &listed, &display::dock_prefs(), front, &mut self.held);
            let stage = stage_frames(&listed);
            let rows = listed
                .iter()
                .enumerate()
                .map(|(rank, w)| {
                    let who = if w.pid == self.pids[0] {
                        "A"
                    } else if w.pid == self.pids[1] {
                        "B"
                    } else if w.exe == STAGE_MANAGER
                        || (w.exe.is_empty()
                            && *self.manager.entry(w.pid).or_insert_with(|| list::exe_name(w.pid) == STAGE_MANAGER))
                    {
                        "manager"
                    } else {
                        "other"
                    };
                    Row {
                        id: w.id,
                        who,
                        rank,
                        layer: w.layer,
                        alpha: w.alpha,
                        frame: w.bounds,
                        skip: skip_reason(w, &stage, &snap.monitors),
                    }
                })
                .collect();
            Look { at, read, rows, snap, front }
        })
    }

    fn first_window(&mut self, pid: u32) -> Option<AppWindow> {
        let start = Instant::now();
        let mut before = None;
        while start.elapsed() < Duration::from_secs(30) {
            let look = self.look();
            let window = look
                .snap
                .windows
                .into_iter()
                .find(|w| w.pid == pid && w.bounds.width() >= 240 && w.bounds.height() >= 160);
            if window.is_some() && window == before {
                return window;
            }
            before = window;
            thread::sleep(BEFORE);
        }
        self.look().rows.iter().for_each(|r| println!("{}#{} L{} a{} {} {}", r.who, r.id, r.layer, r.alpha, frame(r.frame), r.skip.unwrap_or("pass")));
        None
    }

    /// Looks from a little before this is done until `after` its beginning. It is done beside the looks: bringing an app to the
    /// front takes a second on GitHub's Mac, and the slide begins meanwhile.
    fn during<T: Send + 'static>(
        &mut self,
        after: Duration,
        act: impl FnOnce() -> T + Send + 'static,
    ) -> (Instant, T, Vec<Look>) {
        let due = Instant::now() + BEFORE;
        let (mut act, mut begun, mut looks) = (Some(act), None, Vec::new());
        loop {
            if Instant::now() >= due {
                if let Some(act) = act.take() {
                    begun = Some((Instant::now(), thread::spawn(act)));
                }
            }
            let look = self.look();
            let at = look.at;
            looks.push(look);
            let end = begun.as_ref().map_or(due, |(t, _)| *t + after);
            if begun.is_some() && at >= end {
                break;
            }
            thread::sleep((at + STEP).min(end).saturating_duration_since(Instant::now()));
        }
        let (at, call) = begun.expect("it was begun");
        (at, call.join().expect("it came to its end"), looks)
    }

    /// Where the strip has this app's window: the middle of the small one.
    fn in_strip(&mut self, i: usize) -> Option<(f64, f64)> {
        let look = self.look();
        let row = look.rows.iter().find(|r| r.who == app(i) && r.skip == Some("stage manager thumbnail"))?;
        Some((f64::from(row.frame.left + row.frame.right) / 2.0, f64::from(row.frame.top + row.frame.bottom) / 2.0))
    }
}

/// Drags what is there with the pointer to somewhere else, holds it there for this long, and lets go. When each began.
fn drag(from: (f64, f64), to: (f64, f64), hold: Duration) -> Vec<(&'static str, Instant)> {
    let mouse = |kind, (x, y)| {
        let event = CGEvent::new_mouse_event(None, kind, CGPoint { x, y }, CGMouseButton::Left);
        CGEvent::post(CGEventTapLocation::HIDEventTap, event.as_deref());
        thread::sleep(Duration::from_millis(16));
    };
    let mut told = vec![("pointer there", Instant::now())];
    mouse(CGEventType::MouseMoved, from);
    thread::sleep(Duration::from_millis(400));
    told.push(("pressed", Instant::now()));
    mouse(CGEventType::LeftMouseDown, from);
    thread::sleep(Duration::from_millis(150));
    told.push(("dragged", Instant::now()));
    for k in 1..=30 {
        let part = f64::from(k) / 30.0;
        mouse(CGEventType::LeftMouseDragged, (from.0 + (to.0 - from.0) * part, from.1 + (to.1 - from.1) * part));
    }
    told.push(("held", Instant::now()));
    let held = Instant::now();
    while held.elapsed() < hold {
        // (A hand is never quite still.)
        let x = to.0 + if held.elapsed().as_millis() / 100 % 2 == 0 { 0.0 } else { 1.0 };
        mouse(CGEventType::LeftMouseDragged, (x, to.1));
    }
    told.push(("let go", Instant::now()));
    mouse(CGEventType::LeftMouseUp, to);
    told
}

fn ms(t: Duration) -> f64 {
    t.as_secs_f64() * 1_000.0
}

fn since(at: Instant, switch: Instant) -> f64 {
    ms(at.saturating_duration_since(switch)) - ms(switch.saturating_duration_since(at))
}

fn frame(r: Rect) -> String {
    format!("{},{},{}x{}", r.left, r.top, r.width(), r.height())
}

fn app(index: usize) -> &'static str {
    ["A", "B"][index]
}

fn front_label(front: Option<u32>, pids: [u32; 2]) -> &'static str {
    match front {
        Some(pid) => pids.iter().position(|&p| p == pid).map_or("other", app),
        None => "?",
    }
}

fn built(look: &Look, incoming: u32, outgoing: u32) -> Vec<(u64, Rect, Option<bool>)> {
    let other = look.snap.windows.iter().find(|w| w.pid == outgoing);
    look.snap.windows.iter().filter(|w| w.pid == incoming).map(|w| (w.id, w.bounds, other.map(|o| w.z > o.z))).collect()
}

/// Replay watch.rs's Pace for a quiet input session, using the observed focus change as the
/// activation wake and the first sample as an idle poll. A poll uses the next recorded sample.
fn watcher_looks(looks: &[Look], switch: Instant) -> Vec<(Instant, usize)> {
    const FRAME: Duration = Duration::from_micros(16_667);
    const HOT_FOR: Duration = Duration::from_millis(500);
    const IDLE: Duration = Duration::from_millis(250);
    let (mut last, mut hot, mut wake) = ((looks[0].at, 0), looks[0].at, None);
    let mut polls = vec![last];
    for (i, pair) in looks.windows(2).enumerate() {
        let look = &pair[1];
        if look.at >= switch && pair[0].front != look.front && look.front.is_some() {
            hot = look.at + HOT_FOR;
            wake = Some(look.at);
        }
        let fast = last.0 + FRAME;
        let due = if let Some(at) = wake {
            fast.max(at)
        } else if fast < hot {
            fast
        } else {
            (last.0 + IDLE).max(hot)
        };
        if look.at >= due {
            if look.snap != looks[last.1].snap {
                hot = due + HOT_FOR;
            }
            last = (due, i + 1);
            polls.push(last);
            wake = None;
        }
    }
    polls
}

fn ordinary(row: &Row, original: &AppWindow) -> bool {
    row.layer == NORMAL_LAYER
        && row.frame.width() >= original.bounds.width() / 2
        && row.frame.height() >= original.bounds.height() / 2
}

fn report(looks: &[Look], switch: Instant, to: usize, pids: [u32; 2], originals: &[AppWindow; 2]) -> (bool, bool) {
    let (incoming, outgoing) = (pids[to], pids[1 - to]);
    let target = app(to);
    let other = app(1 - to);
    let mut changed = false;
    let mut rows = Vec::<Row>::new();
    let mut built_before = None;
    for look in looks {
        let t = since(look.at, switch);
        for r in &look.rows {
            if !rows.contains(r) {
                println!(
                    "{t:+7.1} {}#{} @{} L{} a{} {} {}",
                    r.who,
                    r.id,
                    r.rank,
                    r.layer,
                    r.alpha,
                    frame(r.frame),
                    r.skip.unwrap_or("pass")
                );
                changed |= !rows.is_empty() && [target, other].contains(&r.who);
            }
        }
        for r in &rows {
            if !look.rows.iter().any(|w| w.id == r.id) {
                println!("{t:+7.1} {}#{} gone", r.who, r.id);
                changed |= [target, other].contains(&r.who);
            }
        }
        rows.clone_from(&look.rows);
        let now = (look.front, look.snap.foreground, built(look, incoming, outgoing));
        if built_before.as_ref() != Some(&now) {
            let windows = now
                .2
                .iter()
                .map(|(id, r, above)| {
                    let order = match above {
                        Some(true) => "above",
                        Some(false) => "below",
                        None => "outgoing absent",
                    };
                    format!("#{id} {} {order}", frame(*r))
                })
                .collect::<Vec<_>>()
                .join(", ");
            println!("{t:+7.1} build {target} [{}] front {} window {:?}", windows, front_label(now.0, pids), now.1);
            changed |= built_before.as_ref().is_some_and(|(_, _, before)| before != &now.2);
            built_before = Some(now);
        }
    }

    let last = looks.last().expect("final sample");
    let final_row = last.rows.iter().find(|r| r.who == target && ordinary(r, &originals[to]));
    let entry = |look: &Look| final_row.and_then(|end| look.rows.iter().find(|r| r.id == end.id).copied());
    let stamp = |look: Option<&Look>| look.map_or("—".into(), |l| format!("{:+.1}", since(l.at, switch)));
    let final_frame = looks
        .iter()
        .find(|look| final_row.is_some_and(|end| look.rows.iter().any(|r| r.who == target && r.frame == end.frame)));
    let still =
        final_row.map(|_| looks.windows(2).rposition(|pair| entry(&pair[0]) != entry(&pair[1])).map_or(0, |i| i + 1));
    let passed = looks
        .iter()
        .find_map(|look| look.rows.iter().find(|r| r.who == target && r.skip.is_none()).map(|r| (look, r.id)));
    let ready = |look: &Look| {
        final_row
            .is_some_and(|end| built(look, incoming, outgoing).contains(&(u64::from(end.id), end.frame, Some(true))))
    };
    let polls = watcher_looks(looks, switch);
    let poll_times = polls.iter().map(|&(at, _)| format!("{:+.0}", since(at, switch))).collect::<Vec<_>>().join(",");
    let watched_above = polls
        .iter()
        .find(|&&(_, i)| ready(&looks[i]))
        .map_or("—".into(), |&(at, _)| format!("{:+.1}", since(at, switch)));
    let mut reads: Vec<_> = looks.iter().map(|l| l.read).collect();
    reads.sort_unstable();
    let median = (ms(reads[(reads.len() - 1) / 2]) + ms(reads[reads.len() / 2])) / 2.0;
    println!("summary {other}→{target} ms  final {} at {}  entry stable {}  pass {}  build above {}  watcher above {} polls [{}]  list n={} median {:.3} max {:.3}",
        final_row.map_or("—".into(), |r| format!("#{} {}", r.id, frame(r.frame))), stamp(final_frame),
        stamp(still.map(|i| &looks[i])), passed.map_or("—".into(), |(l, id)| format!("{} #{id}", stamp(Some(l)))),
        stamp(looks.iter().find(|l| ready(l))), watched_above, poll_times,
        reads.len(), median, ms(*reads.last().expect("timed readings")));

    let off = |look: &Look, i: usize| {
        let original = &originals[i];
        look.rows.iter().any(|r| r.who == "manager" && r.layer == NORMAL_LAYER)
            && !look.rows.iter().any(|r| r.who == app(i) && r.alpha > 0.0 && ordinary(r, original))
    };
    let staged = final_row.is_some() && off(last, 1 - to)
        || looks[0].rows.iter().any(|r| r.who == other && ordinary(r, &originals[1 - to]) && r.skip.is_none())
            && off(&looks[0], to);
    (changed, staged)
}

#[test]
#[ignore]
fn live_stage_manager_slides() -> Result<(), Box<dyn std::error::Error>> {
    if !std::env::var("RUNNER_ENVIRONMENT").is_ok_and(|v| v == "github-hosted") {
        return Err("only on a Mac of GitHub's: this changes Stage Manager and opens windows".into());
    }
    // SAFETY: read once, for a test: nothing else uses AppKit in this program meanwhile.
    println!("screens: {:?}", display::refresh(unsafe { objc2::MainThreadMarker::new_unchecked() }));
    let stage = Stage::read()?;
    println!(
        "Stage Manager was {}. Activation uses NSRunningApplication.",
        if stage.0 == Some(true) { "on" } else { "off" }
    );
    if !set_stage(true)?.success() {
        return Err("could not enable Stage Manager".into());
    }
    let folder = std::env::temp_dir().join(format!("companions-stage-slide-{}", std::process::id()));
    std::fs::create_dir(&folder)?;
    let files = Files(folder);
    let text = files.0.join("stage.txt");
    let page = files.0.join("stage.html");
    std::fs::write(&text, "Stage Manager\n")?;
    std::fs::write(&page, "<!doctype html><meta charset=utf-8><title>Stage Manager</title><p>Stage Manager</p>")?;
    let mut desk = Desk { pids: [0; 2], front: Front::start()?, held: Held::default(), manager: HashMap::new() };

    let b = start("com.apple.Safari", "Safari", &page)?;
    desk.pids[1] = b.0;
    let b_window = desk.first_window(b.0).expect("B showed a window");
    let a = start("com.apple.TextEdit", "TextEdit", &text)?;
    desk.pids[0] = a.0;
    let a_window = desk.first_window(a.0).expect("A showed a window");
    let originals = [a_window, b_window];
    activate(a.0);
    thread::sleep(Duration::from_secs(1));
    if desk.front.pid().is_none() {
        eprintln!("frontmost app is unavailable from the run-loop helper");
    }
    println!("Rank 0 is front. Watcher estimate from macos/watch.rs: idle 250 ms, 16.667 ms for 500 ms after wake/change, 50 ms for input (no click in this run).");
    let (mut changed, mut staged) = (false, false);
    for round in 1..=3 {
        for to in [1, 0] {
            let pid = desk.pids[to];
            let (switch, (accepted, took), looks) = desk.during(AFTER, move || {
                let at = Instant::now();
                (activate(pid), at.elapsed())
            });
            println!("round {round} {}→{} activate={accepted} ({:.1} ms)", app(1 - to), app(to), ms(took));
            let (moved, off) = report(&looks, switch, to, desk.pids, &originals);
            changed |= moved;
            staged |= off;
        }
    }

    // B comes out of the strip in somebody's hand and is put down beside A.
    let from = desk.in_strip(1).expect("B is in the strip");
    let hold = Duration::from_millis(1200);
    let (began, told, looks) = desk.during(Duration::from_secs(5), move || drag(from, (560.0, 380.0), hold));
    let (still, let_go) = (told[3].1 + Duration::from_millis(300), told[4].1);
    let told: Vec<_> = told.into_iter().map(|(what, at)| format!("{what} {:+.0}", since(at, began))).collect();
    println!("B dragged out of the strip, ms: {}", told.join(", "));
    report(&looks, began, 1, desk.pids, &originals);
    let held: Vec<_> = looks.iter().filter(|l| l.at > still && l.at < let_go).collect();
    let z = |look: &Look, pid: u32| look.snap.windows.iter().filter(|w| w.pid == pid).map(|w| w.z).max();
    let behind = held.iter().filter(|l| z(l, desk.pids[1]).is_none_or(|b| z(l, desk.pids[0]).is_some_and(|a| a > b))).count();
    println!("held: {} looks, B missing or behind A in {behind}", held.len());

    assert!(held.len() > 5 && behind == 0, "the window in somebody's hand is in front of the other one");
    assert!(staged, "Stage Manager did not take either test app off the stage");
    assert!(changed, "no test window changed during the switches");
    Ok(())
}
