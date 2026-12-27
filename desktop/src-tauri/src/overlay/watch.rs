//! A frozen UI thread can leave a whole monitor taking clicks even after the page's boxes expire.
//! Watch the native changes themselves. The tracker can be stuck waiting for one, and its wish
//! to let clicks through means nothing until the window has done so. Never take the app's locks.

use super::platform;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, SystemTime};

const BEAT: Duration = Duration::from_secs(1);
const RELEASE: u8 = 5;
const END: u8 = 8;

/// One window. Its native owner keeps this alive through the last style change.
pub(super) struct Input {
    id: isize,
    pub ignore: Arc<AtomicBool>,
}

impl Input {
    pub fn new(id: isize) -> Arc<Self> {
        Arc::new(Self { id, ignore: Arc::new(AtomicBool::new(true)) })
    }

    /// Begin just before enabling input. End only after the system confirms click-through.
    pub fn taking(&self, on: bool) {
        let mut active = ACTIVE.lock().unwrap();
        if active.set(self.id, &self.ignore, on) {
            WAKE.notify_one();
        }
    }

    /// The window lets the mouse through: that is the wish, and the system has confirmed it.
    pub fn lets_through(&self) -> bool {
        self.ignore.load(Ordering::SeqCst) && (true || !ACTIVE.lock().unwrap().includes(&self.ignore))
    }
}

impl Drop for Input {
    fn drop(&mut self) {
        self.taking(false);
    }
}

type Window = (isize, Arc<AtomicBool>);

struct Active {
    windows: Vec<Window>,
    turn: u64,
}

impl Active {
    /// A new stretch of uninterrupted mouse ownership gets its own full grace period.
    fn set(&mut self, id: isize, ignore: &Arc<AtomicBool>, on: bool) -> bool {
        let was = self.windows.len();
        self.windows.retain(|(_, wish)| !Arc::ptr_eq(wish, ignore));
        if on {
            self.windows.push((id, ignore.clone()));
        }
        if was == 0 && on {
            self.turn += 1;
            return true;
        }
        false
    }

    fn current(&self, turn: u64) -> bool {
        self.turn == turn && !self.windows.is_empty()
    }

    fn includes(&self, ignore: &Arc<AtomicBool>) -> bool {
        self.windows.iter().any(|(_, wish)| Arc::ptr_eq(wish, ignore))
    }
}

static ACTIVE: Mutex<Active> = Mutex::new(Active { windows: Vec::new(), turn: 0 });
static WAKE: Condvar = Condvar::new();

/// Window numbers may be reused after a monitor change.
pub(super) fn needs_release(ignore: &Arc<AtomicBool>) -> bool {
    ignore.load(Ordering::SeqCst) && ACTIVE.lock().unwrap().includes(ignore)
}

#[cfg(target_os = "macos")]
pub(super) fn released(id: isize, ignore: &Arc<AtomicBool>) {
    ACTIVE.lock().unwrap().set(id, ignore, false);
}

enum Job {
    Ask(isize, Arc<AtomicBool>),
    Release(Vec<Window>),
}

impl Job {
    /// `ask` and `release` are the system's: `platform::ask_main` and `platform::release_mouse`.
    fn run(self, ask: impl Fn(isize, Arc<AtomicBool>), release: impl Fn(isize, Arc<AtomicBool>)) {
        match self {
            Job::Ask(id, answer) => ask(id, answer),
            Job::Release(windows) => {
                for (id, ignore) in windows.into_iter().take(1) {
                    release(id, ignore);
                }
            }
        }
    }
}

/// Started once at the end of setup. Neither thread has a timed wakeup at rest. Even
/// queuing a main-loop callback can need a lock, so the one keeping time never does it.
pub(crate) fn start() -> std::io::Result<()> {
    let (send, receive) = sync_channel::<Job>(2);
    std::thread::Builder::new().name("companions-mouse-check".into()).spawn(move || {
        for job in receive {
            job.run(platform::ask_main, platform::release_mouse);
        }
    })?;
    std::thread::Builder::new().name("companions-mouse-watch".into()).spawn(move || watch(send))?;
    Ok(())
}

#[derive(Debug, PartialEq)]
enum Action {
    Wait,
    Release,
    End,
}

#[derive(Default)]
struct Silence(u8);

impl Silence {
    /// Count consecutive unanswered checks, never elapsed seconds. A gap (sleep, suspension,
    /// or a change to the wall clock) and a debugger both start the count over.
    fn check(&mut self, gap: Option<Duration>, answered: bool, debugging: bool) -> Action {
        if answered || debugging || !gap.is_some_and(|d| d < 2 * BEAT) {
            self.0 = 0;
        } else {
            self.0 += 1;
        }
        match self.0 {
            RELEASE => Action::Release,
            END.. => Action::End,
            _ => Action::Wait,
        }
    }
}

fn watch(send: SyncSender<Job>) {
    loop {
        let turn = WAKE.wait_while(ACTIVE.lock().unwrap(), |a| a.windows.is_empty()).unwrap().turn;
        let mut last = SystemTime::now();
        let wait = || {
            std::thread::sleep(BEAT);
            let now = SystemTime::now();
            now.duration_since(std::mem::replace(&mut last, now)).ok()
        };
        guard(&ACTIVE, turn, &send, wait, platform::debugging, || platform::end_process());
    }
}

/// One stretch of accepting input. A late answer from an earlier one cannot count here.
fn guard(
    active: &Mutex<Active>,
    turn: u64,
    send: &SyncSender<Job>,
    mut wait: impl FnMut() -> Option<Duration>,
    debugging: impl Fn() -> bool,
    end: impl FnOnce(),
) {
    let mut silence = Silence::default();
    let answered = Arc::new(AtomicBool::new(true));
    loop {
        let gap = wait();
        if !active.lock().unwrap().current(turn) {
            return;
        }
        let heard = answered.swap(false, Ordering::SeqCst);
        let debug = !heard && debugging();
        let action = silence.check(gap, heard, debug);
        let active = active.lock().unwrap();
        if !active.current(turn) {
            return;
        }
        if debug || answered.load(Ordering::SeqCst) {
            continue;
        }
        match action {
            Action::Wait => {}
            Action::Release => {
                // Changing the wish alone cannot disarm the watch. Wait for the native confirmation.
                for (_, ignore) in &active.windows {
                    ignore.store(true, Ordering::SeqCst);
                }
                let _ = send.try_send(Job::Release(active.windows.clone()));
            }
            Action::End => return end(),
        }
        let _ = send.try_send(Job::Ask(active.windows[0].0, answered.clone()));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn taking() -> (Mutex<Active>, Arc<AtomicBool>) {
        let ignore = Arc::new(AtomicBool::new(false));
        let mut active = Active { windows: Vec::new(), turn: 0 };
        assert!(active.set(1, &ignore, true));
        (Mutex::new(active), ignore)
    }

    #[test]
    fn a_stalled_main_thread_gets_a_release_attempt_then_the_process_ends_even_if_that_call_sticks() {
        let (active, ignore) = taking();
        let (send, receive) = sync_channel::<Job>(2);
        let mut beats = 0;
        let mut ended = false;
        guard(&active, 1, &send, || {
            beats += 1;
            assert!(beats <= 9);
            if beats == 1 {
                assert!(receive.try_recv().is_err());
            } else if beats <= 6 {
                assert!(matches!(receive.try_recv(), Ok(Job::Ask(1, _))));
                // The cursor left. The tracker asked the UI thread to restore click-through and is stuck there.
                if beats == 3 {
                    ignore.store(true, Ordering::SeqCst);
                }
            } else if beats == 7 {
                let Ok(Job::Release(windows)) = receive.try_recv() else { panic!("no release") };
                assert_eq!(windows.len(), 1);
                assert!(Arc::ptr_eq(&windows[0].1, &ignore));
                // From now on even the thread asking for answers is stuck. Its queue fills.
            }
            Some(BEAT)
        }, || false, || ended = true);
        assert!(ended);
        assert_eq!(beats, 9);
    }

    #[test]
    fn it_asks_once_a_second_lets_the_mouse_through_every_window_and_ends_the_app_last() {
        let (active, _) = taking();
        active.lock().unwrap().set(2, &Arc::new(AtomicBool::new(false)), true);
        let (send, receive) = sync_channel::<Job>(2);
        let did = std::cell::RefCell::new(Vec::new());
        guard(&active, 1, &send, || {
            assert!(did.borrow().len() < 20);
            for job in receive.try_iter() {
                job.run(|id, _| did.borrow_mut().push(format!("ask {id}")), |id, ignore| {
                    assert!(ignore.load(Ordering::SeqCst));
                    did.borrow_mut().push(format!("release {id}"));
                });
            }
            Some(BEAT)
        }, || false, || did.borrow_mut().push("end".into()));
        assert_eq!(did.into_inner(), ["ask 1", "ask 1", "ask 1", "ask 1", "ask 1", "release 1", "release 2", "ask 1", "ask 1", "ask 1", "end"]);
    }

    #[test]
    fn a_window_lets_the_mouse_through_only_once_the_system_has_done_it() {
        let input = Input::new(3);
        assert!(input.lets_through());
        input.ignore.store(false, Ordering::SeqCst);
        assert!(!input.lets_through());
        input.taking(true);
        // What the watch wishes after five seconds of silence, and then what the window says.
        input.ignore.store(true, Ordering::SeqCst);
        assert!(!input.lets_through());
        input.taking(false);
        assert!(input.lets_through());
    }

    #[test]
    fn a_native_release_disarms_the_watch_and_a_new_hover_has_its_own_deadline() {
        let (active, ignore) = taking();
        let (send, receive) = sync_channel::<Job>(2);
        let mut beats = 0;
        guard(&active, 1, &send, || {
            beats += 1;
            assert!(beats <= 7);
            if let Ok(Job::Release(_)) = receive.try_recv() {
                assert!(ignore.load(Ordering::SeqCst));
                let mut a = active.lock().unwrap();
                a.set(1, &ignore, false);
                assert!(!a.current(1));
                assert!(a.set(1, &ignore, true));
                assert!(a.current(2));
            }
            Some(BEAT)
        }, || false, || panic!("ended after the release"));
        assert_eq!(beats, 7);
    }

    #[test]
    fn a_long_nested_event_loop_can_keep_answering_and_there_are_no_more_questions_after_release() {
        let (active, ignore) = taking();
        let (send, receive) = sync_channel::<Job>(2);
        let mut beats = 0;
        guard(&active, 1, &send, || {
            beats += 1;
            assert!(beats <= 60);
            if beats > 1 {
                let Ok(Job::Ask(1, answer)) = receive.try_recv() else { panic!("expected a question") };
                answer.store(true, Ordering::SeqCst);
            }
            if beats == 60 {
                active.lock().unwrap().set(1, &ignore, false);
            }
            Some(BEAT)
        }, || panic!("every question was answered"), || panic!("ended in a nested loop"));
        assert!(receive.try_recv().is_err());
        assert!(!ignore.load(Ordering::SeqCst));
    }

    #[test]
    fn answers_sleep_and_debugging_each_reset_the_whole_wait() {
        let mut silence = Silence::default();
        for (gap, answer, debugger) in [(Some(BEAT), true, false), (Some(3600 * BEAT), false, false), (None, false, false), (Some(BEAT), false, true)] {
            for _ in 0..4 {
                assert_eq!(silence.check(Some(BEAT), false, false), Action::Wait);
            }
            for _ in 0..30 {
                assert_eq!(silence.check(gap, answer, debugger), Action::Wait);
            }
        }
    }
}
