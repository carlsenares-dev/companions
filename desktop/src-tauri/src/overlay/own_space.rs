//! The overlays' Space of their own at the window server: the functions of SkyLight for it, which aren't public. Nothing else here
//! calls them. What it is for and when the windows are in it is in `space.rs`.
//!
//! They are looked up by name when the first window goes in, so a macOS that lacks one only lacks the Space. Everything is done on
//! the main thread, like all that is done with a window. After each move the Spaces the window is in are read. With the first step
//! that didn't work all windows are taken out, the Space goes, and no window comes into one again in this run (`failed`). A window that came
//! out is asked about until it was seen in an ordinary Space (`Own::back`), also when ours is gone by then: in none nobody would see it.

use std::ffi::{c_void, CStr};
use std::mem::transmute;
use std::ptr::{self, NonNull};
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use objc2::MainThreadMarker;
use objc2_core_foundation::{CFArray, CFNumber, CFRetained, CFType};

use super::space::{inside, outside, MISSING};

const SKYLIGHT: &CStr = c"/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight";
/// The absolute level of ordinary Spaces: a window lies among theirs by its own level. (At 1 it is above the menu bar.)
const ABSOLUTE_LEVEL: i32 = 0;
/// Which Spaces a window leaves that comes into ours: every one somebody can go to.
const LEAVES: i32 = 7;
/// Which Spaces are told of a window: all. (Without the 8 ours isn't among them.)
const TOLD: i32 = 15;
/// How long to wait before each look at where a window is after a move, in milliseconds. It is there at the first one.
const LOOKS: [u64; 5] = [0, 5, 20, 50, 100];

/// Their signatures are those that window managers use them with. Each takes the connection to the window server first; lists are
/// arrays of numbers.
struct Calls {
    /// `SLSMainConnectionID()`
    connection: unsafe extern "C" fn() -> i32,
    /// `SLSSpaceCreate(connection, 1, options or null)`: the Space's number, or 0.
    create: unsafe extern "C" fn(i32, isize, *const c_void) -> u64,
    /// `SLSSpaceSetAbsoluteLevel(connection, space, level)`: 0, or an error.
    set_level: unsafe extern "C" fn(i32, u64, i32) -> i32,
    /// `SLSShowSpaces(connection, spaces)`. (What this and the next one leave behind as an answer is no number on macOS 27.)
    show: unsafe extern "C" fn(i32, *const c_void),
    /// `SLSSpaceAddWindowsAndRemoveFromSpaces(connection, space, windows, LEAVES)`
    put: unsafe extern "C" fn(i32, u64, *const c_void, i32),
    /// `SLSRemoveWindowsFromSpaces(connection, windows, spaces)`: a window that is in no other Space is then in those its collection
    /// behavior says.
    take_out: unsafe extern "C" fn(i32, *const c_void, *const c_void),
    /// `SLSCopySpacesForWindows(connection, TOLD, windows)`: an array of numbers that is ours to release, or null.
    spaces_of: unsafe extern "C" fn(i32, i32, *const c_void) -> *mut c_void,
    /// `SLSSpaceDestroy(connection, space)`: windows in it are then in the ordinary one.
    destroy: unsafe extern "C" fn(i32, u64),
}

impl Calls {
    fn find() -> Result<Calls, String> {
        // SAFETY: loading a system framework (AppKit has loaded it already) and looking up symbols by their names.
        let library = unsafe { libc::dlopen(SKYLIGHT.as_ptr(), libc::RTLD_LAZY) };
        if library.is_null() {
            return Err("SkyLight could not be loaded".into());
        }
        let find = |name: &CStr| {
            // SAFETY: as above; the library stays loaded.
            let found = unsafe { libc::dlsym(library, name.as_ptr()) };
            if found.is_null() { Err(format!("there is no {}", name.to_string_lossy())) } else { Ok(found) }
        };
        // SAFETY: each is a C function with the signature of its field.
        unsafe {
            Ok(Calls {
                connection: transmute::<*mut c_void, unsafe extern "C" fn() -> i32>(find(c"SLSMainConnectionID")?),
                create: transmute::<*mut c_void, unsafe extern "C" fn(i32, isize, *const c_void) -> u64>(find(c"SLSSpaceCreate")?),
                set_level: transmute::<*mut c_void, unsafe extern "C" fn(i32, u64, i32) -> i32>(find(c"SLSSpaceSetAbsoluteLevel")?),
                show: transmute::<*mut c_void, unsafe extern "C" fn(i32, *const c_void)>(find(c"SLSShowSpaces")?),
                put: transmute::<*mut c_void, unsafe extern "C" fn(i32, u64, *const c_void, i32)>(find(c"SLSSpaceAddWindowsAndRemoveFromSpaces")?),
                take_out: transmute::<*mut c_void, unsafe extern "C" fn(i32, *const c_void, *const c_void)>(find(c"SLSRemoveWindowsFromSpaces")?),
                spaces_of: transmute::<*mut c_void, unsafe extern "C" fn(i32, i32, *const c_void) -> *mut c_void>(find(c"SLSCopySpacesForWindows")?),
                destroy: transmute::<*mut c_void, unsafe extern "C" fn(i32, u64)>(find(c"SLSSpaceDestroy")?),
            })
        }
    }
}

fn numbers(of: &[u64]) -> CFRetained<CFArray<CFNumber>> {
    let of: Vec<CFRetained<CFNumber>> = of.iter().map(|&number| CFNumber::new_i64(number as i64)).collect();
    CFArray::from_retained_objects(&of)
}

fn pointer(list: &CFArray<CFNumber>) -> *const c_void {
    ptr::from_ref(list).cast()
}

/// One for all overlays: it holds the windows of several displays, also where each display has Spaces of its own.
struct Space {
    calls: Calls,
    connection: i32,
    id: u64,
    /// The windows that were put into it, each with for how many looks in a row it hasn't been there (`lost`).
    windows: Vec<(u64, u32)>,
}

// SAFETY, for all calls in here: the functions have the signatures in `Calls`, the lists live through each call, and it is the main
// thread (whoever comes in has its marker).
impl Space {
    fn make(calls: Calls) -> Result<Space, String> {
        let connection = unsafe { (calls.connection)() };
        if connection == 0 {
            return Err("SLSMainConnectionID gave none".into());
        }
        let id = unsafe { (calls.create)(connection, 1, ptr::null()) };
        if id == 0 {
            return Err("SLSSpaceCreate made none".into());
        }
        let mut space = Space { calls, connection, id, windows: Vec::new() };
        let error = unsafe { (space.calls.set_level)(connection, id, ABSOLUTE_LEVEL) };
        if error != 0 {
            space.end();
            return Err(format!("SLSSpaceSetAbsoluteLevel said {error}"));
        }
        unsafe { (space.calls.show)(connection, pointer(&numbers(&[id]))) };
        Ok(space)
    }

    /// Whether the window is in it afterwards.
    fn put(&mut self, window: u64) -> bool {
        self.windows.push((window, 0));
        unsafe { (self.calls.put)(self.connection, self.id, pointer(&numbers(&[window])), LEAVES) };
        self.soon(window, |spaces| inside(self.id, spaces))
    }

    fn take_out(&mut self, window: u64) {
        self.forget(window);
        unsafe { (self.calls.take_out)(self.connection, pointer(&numbers(&[window])), pointer(&numbers(&[self.id]))) };
    }

    fn forget(&mut self, window: u64) {
        self.windows.retain(|(w, _)| *w != window);
    }

    /// Whether the window is where it should be, at once or within a moment.
    fn soon(&self, window: u64, there: impl Fn(Option<&[u64]>) -> bool) -> bool {
        LOOKS.iter().any(|&wait| {
            if wait > 0 {
                std::thread::sleep(Duration::from_millis(wait));
            }
            there(self.spaces_of(window).as_deref())
        })
    }

    /// Once a second: whether a window that was put into it hasn't been there for too long. An answer that can't be read says nothing, neither
    /// that it is there nor that it isn't.
    fn lost(&mut self, window: u64) -> bool {
        let Some(at) = self.windows.iter().position(|(w, _)| *w == window) else { return false };
        let spaces = self.spaces_of(window);
        let missing = &mut self.windows[at].1;
        if spaces.is_some() {
            *missing = if inside(self.id, spaces.as_deref()) { 0 } else { *missing + 1 };
        }
        *missing >= MISSING
    }

    /// `None` when the system didn't say, or something that can't be read.
    fn spaces_of(&self, window: u64) -> Option<Vec<u64>> {
        let found = NonNull::new(unsafe { (self.calls.spaces_of)(self.connection, TOLD, pointer(&numbers(&[window]))) })?;
        // SAFETY: an object of Core Foundation, and ours to release (a "Copy" in the function's name says so). Whether it is an array is
        // asked first, and so is each thing in it for its kind: in one from the system these are objects as well.
        let list = unsafe { CFRetained::from_raw(found.cast::<CFType>()) }.downcast::<CFArray>().ok()?;
        let spaces: CFRetained<CFArray<CFType>> = unsafe { CFRetained::cast_unchecked(list) };
        spaces.iter().map(|space| u64::try_from(space.downcast_ref::<CFNumber>()?.as_i64()?).ok()).collect()
    }

    /// Everybody out, and it is gone.
    fn end(&mut self) {
        // (One after the other: one that is gone at the window server says nothing of the others.)
        while let Some(&(window, _)) = self.windows.first() {
            self.take_out(window);
        }
        unsafe { (self.calls.destroy)(self.connection, self.id) };
    }
}

struct Own {
    /// Once a step has `failed` it is gone at the window server, and here only for asking where a window is.
    space: Option<Space>,
    /// The windows that came out of it and weren't seen in an ordinary Space since, each with whether that was asked while it was to be on
    /// the screen. (One that is hidden may be in none until it shows.)
    back: Vec<(u64, bool)>,
    failed: Option<String>,
}

static OWN: Mutex<Own> = Mutex::new(Own { space: None, back: Vec::new(), failed: None });

fn own() -> MutexGuard<'static, Own> {
    OWN.lock().unwrap_or_else(|e| e.into_inner())
}

impl Own {
    fn enter(&mut self, window: u64) -> Result<(), String> {
        if self.space.is_none() {
            self.space = Some(Space::make(Calls::find()?)?);
        }
        self.back.retain(|(w, _)| *w != window);
        let put = self.space.as_mut().is_some_and(|space| space.put(window));
        if put { Ok(()) } else { Err("SLSSpaceAddWindowsAndRemoveFromSpaces left a window where it was".into()) }
    }

    /// (A window can be in an ordinary Space only once it is ordered front there, so where it is is asked after that.)
    fn leave(&mut self, window: u64, shown: bool, order_front: impl FnOnce()) {
        if let (Some(space), None) = (self.space.as_mut(), &self.failed) {
            space.take_out(window);
        }
        if shown {
            order_front();
        }
        let Some(space) = &self.space else { return };
        let out = space.soon(window, |spaces| outside(space.id, shown, spaces));
        self.back.retain(|(w, _)| *w != window);
        if !(out && shown) {
            self.back.push((window, shown));
        }
        if !out {
            self.fail("SLSRemoveWindowsFromSpaces left a window where it was".into());
        }
    }

    fn look(&mut self, window: u64, order_front: impl FnOnce()) {
        let Some(space) = self.space.as_mut() else { return };
        let Some(at) = self.back.iter().position(|(w, _)| *w == window) else {
            if space.lost(window) {
                self.fail("a window was no longer in it, or in another one as well, for two seconds".into());
            }
            return;
        };
        let spaces = space.spaces_of(window);
        if outside(space.id, true, spaces.as_deref()) {
            self.back.remove(at);
            return;
        }
        self.back[at].1 = true;
        // (When the answer can't be read it may well be there, in front of everything that came after it.)
        if spaces.is_some() {
            order_front();
        }
    }

    fn astray(&self) -> Vec<u64> {
        self.back.iter().filter(|(_, asked)| *asked).map(|(window, _)| *window).collect()
    }

    fn anew(&mut self, window: u64) {
        let windows = self.space.iter_mut().flat_map(|space| space.windows.iter_mut());
        windows.filter(|(w, _)| *w == window).for_each(|(_, missing)| *missing = 0);
    }

    fn closed(&mut self, window: u64) {
        self.back.retain(|(w, _)| *w != window);
        if let Some(space) = self.space.as_mut() {
            space.forget(window);
        }
    }

    /// The first step counts.
    fn fail(&mut self, step: String) {
        if self.failed.is_none() {
            if let Some(space) = self.space.as_mut() {
                space.end();
            }
            self.failed = Some(step);
        }
    }
}

/// Puts a window that is on the screen into the Space. The first one makes it. Nothing after a step has failed.
pub(super) fn enter(_main: MainThreadMarker, window: u64) {
    let mut own = own();
    if own.failed.is_none() {
        if let Err(step) = own.enter(window) {
            own.fail(step);
        }
    }
}

/// Back into the ordinary Spaces, as its collection behavior says. `shown`: it is to be on the screen, and `order_front` puts it there.
/// (Nothing that AppKit does in that comes back to here.)
pub(super) fn leave(_main: MainThreadMarker, window: u64, shown: bool, order_front: impl FnOnce()) {
    own().leave(window, shown, order_front);
}

/// Once a second, for a window that is to be on the screen, and when it shows again. One that was put into it: whether it is still there,
/// whatever was done with it since. After two seconds without, that is a step that failed. One that came out of it: whether it is in an
/// ordinary Space by now, and if not, `order_front` once more.
pub(super) fn look(_main: MainThreadMarker, window: u64, order_front: impl FnOnce()) {
    own().look(window, order_front);
}

/// The windows that came out of it, are to be on the screen and weren't seen in an ordinary Space yet.
pub(super) fn astray() -> Vec<u64> {
    own().astray()
}

/// That window is hidden, or shows again: since when it hasn't been where it should be counts from here on.
pub(super) fn anew(_main: MainThreadMarker, window: u64) {
    own().anew(window);
}

/// That window is gone.
pub(super) fn closed(_main: MainThreadMarker, window: u64) {
    own().closed(window);
}

/// The step that didn't work, if one didn't.
pub(super) fn failed() -> Option<String> {
    own().failed.clone()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    use std::collections::HashMap;

    use objc2_core_foundation::CFString;

    /// The ordinary Space, and the one that is made.
    const DESKTOP: u64 = 1;
    const OURS: u64 = 12;

    /// A made-up window server, one for each test (they run on threads of their own): in which Spaces each window is, and what was asked
    /// of it about windows.
    #[derive(Default)]
    struct Server {
        spaces: HashMap<u64, Vec<u64>>,
        /// Where a window is once it was put into the Space or taken out of it, when that isn't where it should be.
        ends_in: Option<Vec<u64>>,
        /// How often a window that was taken out has to be ordered front until it is in an ordinary Space. It is in none before.
        fronts: u32,
        /// It answers with a number where a list belongs, with a list of something else, or with nothing.
        answers: Option<&'static str>,
        taken_out: Vec<u64>,
        destroyed: bool,
    }
    thread_local!(static SERVER: RefCell<Server> = RefCell::default());

    fn server<T>(f: impl FnOnce(&mut Server) -> T) -> T {
        SERVER.with_borrow_mut(f)
    }

    unsafe fn listed(list: *const c_void) -> Vec<u64> {
        let list = unsafe { &*list.cast::<CFArray<CFNumber>>() };
        list.iter().filter_map(|number| number.as_i64()).map(|number| number as u64).collect()
    }
    unsafe extern "C" fn connection() -> i32 {
        7
    }
    unsafe extern "C" fn create(_: i32, _: isize, _: *const c_void) -> u64 {
        OURS
    }
    unsafe extern "C" fn set_level(_: i32, _: u64, _: i32) -> i32 {
        0
    }
    unsafe extern "C" fn show(_: i32, _: *const c_void) {}
    unsafe extern "C" fn put(_: i32, space: u64, windows: *const c_void, _: i32) {
        let windows = unsafe { listed(windows) };
        server(|s| {
            let there = s.ends_in.clone().unwrap_or(vec![space]);
            s.spaces.extend(windows.into_iter().map(|window| (window, there.clone())));
        });
    }
    unsafe extern "C" fn take_out(_: i32, windows: *const c_void, _: *const c_void) {
        let windows = unsafe { listed(windows) };
        server(|s| {
            let there = s.ends_in.clone().unwrap_or(if s.fronts == 0 { vec![DESKTOP] } else { Vec::new() });
            s.taken_out.extend(&windows);
            s.spaces.extend(windows.into_iter().map(|window| (window, there.clone())));
        });
    }
    unsafe extern "C" fn spaces_of(_: i32, _: i32, windows: *const c_void) -> *mut c_void {
        let windows = unsafe { listed(windows) };
        server(|s| {
            match s.answers {
                Some("a number") => return CFRetained::into_raw(CFNumber::new_i64(OURS as i64)).as_ptr().cast(),
                Some("words") => return CFRetained::into_raw(CFArray::from_retained_objects(&[CFString::from_static_str("one")])).as_ptr().cast(),
                Some(_) => return ptr::null_mut(),
                None => {}
            }
            let spaces: Vec<u64> = windows.iter().filter_map(|window| s.spaces.get(window)).flatten().copied().collect();
            CFRetained::into_raw(numbers(&spaces)).as_ptr().cast()
        })
    }
    unsafe extern "C" fn destroy(_: i32, _: u64) {
        server(|s| s.destroyed = true);
    }

    fn made() -> Own {
        let calls = Calls { connection, create, set_level, show, put, take_out, spaces_of, destroy };
        Own { space: Some(Space::make(calls).unwrap()), back: Vec::new(), failed: None }
    }

    /// What AppKit does with a window that is ordered front.
    fn order_front(window: u64) {
        server(|s| {
            s.fronts = s.fronts.saturating_sub(1);
            if s.fronts == 0 {
                s.spaces.insert(window, vec![DESKTOP]);
            }
        });
    }
    fn not_ordered() {
        panic!("it is where it should be, or nobody knows");
    }

    #[test]
    fn a_window_that_is_in_an_ordinary_space_as_well_is_not_where_it_should_be() {
        let mut own = made();
        assert_eq!(own.enter(3), Ok(()));
        for elsewhere in [vec![DESKTOP, OURS], vec![DESKTOP], vec![]] {
            server(|s| s.ends_in = Some(elsewhere.clone()));
            assert!(own.enter(4).is_err(), "{elsewhere:?}");
        }
    }

    #[test]
    fn a_window_on_the_screen_that_comes_out_is_in_an_ordinary_space_or_that_failed() {
        for (ends_in, shown, holds) in [(vec![DESKTOP], true, true), (vec![], true, false), (vec![], false, true), (vec![OURS], false, false)] {
            let mut own = made();
            assert_eq!(own.enter(3), Ok(()));
            server(|s| s.ends_in = Some(ends_in.clone()));
            own.leave(3, shown, || {});
            assert_eq!(own.failed.is_none(), holds, "{ends_in:?}, on the screen: {shown}");
            server(|s| s.ends_in = None);
        }
    }

    #[test]
    fn a_window_that_lost_the_space_is_noticed_after_two_seconds() {
        for elsewhere in [vec![DESKTOP], vec![DESKTOP, OURS], vec![]] {
            let mut own = made();
            assert_eq!([own.enter(3), own.enter(4)], [Ok(()), Ok(())]);
            let mut looks = |times: usize| {
                for _ in 0..times {
                    own.look(3, not_ordered);
                    own.look(4, not_ordered);
                }
                own.failed.clone()
            };
            assert_eq!(looks(5), None);
            server(|s| s.spaces.insert(4, elsewhere.clone()));
            assert_eq!(looks(2), None);
            // There again in time: that starts anew.
            server(|s| s.spaces.insert(4, vec![OURS]));
            assert_eq!(looks(1), None);
            server(|s| s.spaces.insert(4, elsewhere.clone()));
            assert_eq!(looks(2), None);
            assert!(looks(1).unwrap().contains("no longer in it"), "{elsewhere:?}");
            assert!(server(|s| s.destroyed), "and everybody is out of it");
        }
    }

    #[test]
    fn a_window_that_was_closed_is_left_alone() {
        let mut own = made();
        assert_eq!([own.enter(3), own.enter(4)], [Ok(()), Ok(())]);
        own.closed(3);
        server(|s| s.spaces.remove(&3));
        for _ in 0..5 {
            own.look(3, not_ordered);
        }
        assert_eq!(own.failed, None);
        own.fail("a step of it".into());
        assert_eq!(server(|s| s.taken_out.clone()), [4]);
    }

    #[test]
    fn an_answer_that_cannot_be_read_says_nothing() {
        for answer in ["a number", "words", "nothing"] {
            let mut own = made();
            assert_eq!(own.enter(3), Ok(()));
            let mut looks = |times: usize, answers: Option<&'static str>| {
                server(|s| s.answers = answers);
                (0..times).for_each(|_| own.look(3, not_ordered));
                own.failed.is_none()
            };
            assert!(looks(9, Some(answer)), "{answer}: no miss");
            server(|s| s.spaces.insert(3, vec![DESKTOP]));
            assert!(looks(2, None) && looks(9, Some(answer)), "{answer}");
            assert!(!looks(1, None), "{answer}: nor was it there in between");
            // Where it went is not known then, so that step failed.
            let mut own = made();
            server(|s| s.answers = Some(answer));
            assert!(own.enter(3).is_err(), "{answer}");
            server(|s| s.answers = None);
        }
    }

    #[test]
    fn a_window_that_was_hidden_meanwhile_is_missed_anew() {
        let mut own = made();
        assert_eq!([own.enter(3), own.enter(4)], [Ok(()), Ok(())]);
        let looks = |own: &mut Own, times: usize| {
            (0..times).for_each(|_| own.look(3, not_ordered));
            own.failed.is_none()
        };
        // Not where it should be twice before Mission Control, and twice after it.
        server(|s| s.spaces.insert(3, vec![DESKTOP]));
        assert!(looks(&mut own, 2));
        own.anew(3);
        assert!(looks(&mut own, 2));
        // That another one was hidden says nothing of this one.
        own.anew(4);
        assert!(!looks(&mut own, 1));
    }

    #[test]
    fn on_the_way_back_a_window_is_ordered_front_before_it_is_looked_where_it_is() {
        let mut own = made();
        assert_eq!(own.enter(3), Ok(()));
        server(|s| s.fronts = 1);
        own.leave(3, true, || order_front(3));
        assert_eq!((&own.failed, own.astray()), (&None, vec![]));
        // And nothing more is done with it.
        own.look(3, not_ordered);
    }

    #[test]
    fn a_window_that_is_in_no_ordinary_space_is_asked_for_until_it_is() {
        let mut own = made();
        assert_eq!([own.enter(3), own.enter(4)], [Ok(()), Ok(())]);
        server(|s| s.fronts = 4);
        own.leave(3, true, || order_front(3));
        assert!(own.failed.is_some() && server(|s| s.destroyed), "that step failed, and ours is gone");
        for left in [2, 1] {
            own.look(3, || order_front(3));
            assert_eq!((own.astray(), server(|s| s.fronts)), (vec![3], left));
        }
        // When nobody knows where it is, it isn't done with, and nothing is done with it.
        server(|s| s.answers = Some("nothing"));
        own.look(3, not_ordered);
        assert_eq!(own.astray(), [3]);
        server(|s| s.answers = None);
        own.look(3, || order_front(3));
        own.look(3, not_ordered);
        assert!(own.astray().is_empty());
        // The other one went with the Space, and comes out as well: nothing is asked of what is gone.
        server(|s| {
            s.fronts = 2;
            s.spaces.insert(4, vec![]);
            s.taken_out.clear();
        });
        own.leave(4, true, || order_front(4));
        assert_eq!((own.astray(), server(|s| s.taken_out.clone())), (vec![4], vec![]));
        own.look(4, || order_front(4));
        own.look(4, not_ordered);
        assert!(own.astray().is_empty());
    }

    #[test]
    fn a_window_that_came_out_while_it_was_hidden_is_looked_at_when_it_shows() {
        let mut own = made();
        assert_eq!([own.enter(3), own.enter(4)], [Ok(()), Ok(())]);
        server(|s| s.fronts = 3);
        for window in [3, 4] {
            own.leave(window, false, not_ordered);
        }
        assert_eq!((&own.failed, own.astray()), (&None, vec![]), "hidden it may be in none");
        // It shows, which orders it front, and that isn't enough.
        order_front(3);
        own.look(3, || order_front(3));
        assert_eq!(own.astray(), [3]);
        own.look(3, || order_front(3));
        own.look(3, not_ordered);
        // The other one goes back into ours before it shows.
        assert_eq!((own.enter(4), own.astray()), (Ok(()), vec![]));
        (0..5).for_each(|_| own.look(4, not_ordered));
        assert_eq!(own.failed, None);
        // And one that is closed meanwhile isn't asked for any more.
        server(|s| s.fronts = 9);
        own.leave(4, true, || order_front(4));
        assert_eq!(own.astray(), [4]);
        own.closed(4);
        assert!(own.astray().is_empty());
    }
}
