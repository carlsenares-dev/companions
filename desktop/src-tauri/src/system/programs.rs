//! Which program each window is of, and which windows nobody may use because their program is switched off ("Windows" in the
//! settings, `SpotRules::window_on`).
//!
//! `Programs::follow` goes over every look at the windows, before anything else is made of it. It says of each window whose it is
//! (`Snapshot::programs`, for the list of apps in the settings) and which ones are barred (`Snapshot::barred`): those still hide what
//! is behind them, but no place on them or in them gets into a world (`to_world_in`). Our own settings window is never named, as it's
//! no app in the list, and barred only while "Windows" is off as a whole.
//!
//! No permission is needed for any of this, and nothing is read of a window: a program is told by its process alone, never by a
//! window's title. A process is asked once, for as long as it has a window on screen, and so is the frame that Windows puts around a
//! store app's window, for whose it is. What doesn't answer yet is asked again after 5 seconds, then more and more rarely
//! (`spots::backoff`); until then its windows are barred while any program is switched off (it may be that one), and otherwise like
//! any others. A look at windows that are all known asks the system for nothing.

use std::collections::HashMap;
use std::hash::Hash;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Instant;

use super::spots::backoff;
use super::{AppWindow, Snapshot, SpotRules};

/// A program with windows.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Program {
    /// The key of its switches, as `Spot::app`.
    pub app: String,
    /// Its name for people, as `Spot::app_name`.
    pub name: String,
}

/// What the system is asked about a window (each system's `Processes`). Every call but `is_frame` is one to the system.
pub trait Ask {
    /// Whether the window is only a frame around that of another process, whose program it is then.
    fn is_frame(&self, _: &AppWindow) -> bool {
        false
    }

    /// The process whose window such a frame holds; `None` while there is none in it.
    fn inside(&mut self, _: &AppWindow) -> Option<u32> {
        None
    }

    /// The program of a process; `None` when it can't be told.
    fn program(&mut self, pid: u32) -> Option<Program>;
}

/// What was asked, by what it was asked about: an answer is kept for as long as somebody wants it.
#[derive(Debug, Default)]
struct Answers<K, T>(HashMap<K, Answer<T>>);

#[derive(Debug)]
struct Answer<T> {
    is: Option<T>,
    /// How often it was asked, and when it is asked again while there is no answer.
    times: u32,
    again: Instant,
    /// Somebody wanted it in this look.
    wanted: bool,
}

impl<K: Eq + Hash, T: Clone> Answers<K, T> {
    fn get(&mut self, key: K, now: Instant, ask: impl FnOnce() -> Option<T>) -> Option<T> {
        let answer = self.0.entry(key).or_insert_with(|| Answer { is: None, times: 0, again: now, wanted: true });
        answer.wanted = true;
        if answer.is.is_none() && now >= answer.again {
            answer.is = ask();
            answer.times += 1;
            answer.again = now + backoff(answer.times);
        }
        answer.is.clone()
    }

    /// The look is over: what nobody wanted in it is forgotten (process and window ids are given out again).
    fn keep_wanted(&mut self) {
        self.0.retain(|_, answer| std::mem::take(&mut answer.wanted));
    }
}

/// The programs of the windows on screen.
#[derive(Debug, Default)]
pub struct Programs {
    by_process: Answers<u32, Arc<Program>>,
    /// Whose window a frame holds, by the frame's own (`Ask::is_frame`): one process has the frames of all.
    in_frames: Answers<u64, u32>,
}

impl Programs {
    /// Names the programs of the snapshot's windows and of what fills a monitor, and bars the windows that `rules` switch off.
    pub fn follow(&mut self, snapshot: &mut Snapshot, rules: &SpotRules, now: Instant, system: &mut impl Ask) {
        let own = std::process::id();
        let (mut programs, mut barred) = (Vec::with_capacity(snapshot.windows.len()), Vec::new());
        for w in &snapshot.windows {
            if w.pid == own {
                // (Whoever switches "Windows" off sees it happen on this very window.)
                if !rules.windows {
                    barred.push(w.id);
                }
                continue;
            }
            let pid = if system.is_frame(w) { self.in_frames.get(w.id, now, || system.inside(w)) } else { Some(w.pid) };
            let program = pid.and_then(|pid| self.by_process.get(pid, now, || system.program(pid).map(Arc::new)));
            if !rules.window_on(program.as_ref().map(|p| p.app.as_str())) {
                barred.push(w.id);
            }
            programs.extend(program.map(|p| (w.id, p)));
        }
        // What fills a monitor can be none of the windows: its process says whose it is.
        for o in &snapshot.fullscreen_owners {
            if o.pid != own && !snapshot.windows.iter().any(|w| w.id == o.window) {
                let program = self.by_process.get(o.pid, now, || system.program(o.pid).map(Arc::new));
                programs.extend(program.map(|p| (o.window, p)));
            }
        }
        self.by_process.keep_wanted();
        self.in_frames.keep_wanted();
        (snapshot.programs, snapshot.barred) = (programs, barred);
    }
}

/// The programs of this computer's windows: one memory for the first look (`first_look`) and the watcher.
static KNOWN: LazyLock<Mutex<Programs>> = LazyLock::new(Default::default);

/// `Programs::follow` for a look at this computer's windows.
pub(super) fn follow(snapshot: &mut Snapshot, rules: &SpotRules) {
    KNOWN.lock().unwrap_or_else(|e| e.into_inner()).follow(snapshot, rules, Instant::now(), &mut super::Processes);
}

/// The windows as they are now with the switch "Windows" followed, without the places in them: for the first worlds, before the
/// watcher has looked.
pub fn first_look(rules: &SpotRules) -> Snapshot {
    let mut snapshot = super::snapshot();
    follow(&mut snapshot, rules);
    snapshot
}
