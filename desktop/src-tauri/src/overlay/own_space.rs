//! The overlays' Space of their own at the window server: the functions of SkyLight for it, which aren't public. Nothing else here
//! calls them. What it is for and when the windows are in it is in `space.rs`.
//!
//! They are looked up by name when the first window goes in, so a macOS that lacks one only lacks the Space. Everything is done on
//! the main thread, like all that is done with a window. After each move the Spaces the window is in are read. With the first step
//! that didn't work all windows are taken out, the Space goes, and no window comes into one again in this run (`failed`).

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
        let space = Space { calls, connection, id, windows: Vec::new() };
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

    /// Whether the window is back in an ordinary one afterwards (`shown`: it is on the screen).
    fn take_out(&mut self, window: u64, shown: bool) -> bool {
        self.forget(window);
        unsafe { (self.calls.take_out)(self.connection, pointer(&numbers(&[window])), pointer(&numbers(&[self.id]))) };
        self.soon(window, |spaces| outside(self.id, shown, spaces))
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

    /// Once a second: whether a window that was put into it hasn't been there for too long.
    fn lost(&mut self, window: u64) -> bool {
        let there = inside(self.id, self.spaces_of(window).as_deref());
        self.windows.iter_mut().find(|(w, _)| *w == window).is_some_and(|(_, missing)| {
            *missing = if there { 0 } else { *missing + 1 };
            *missing >= MISSING
        })
    }

    fn spaces_of(&self, window: u64) -> Option<Vec<u64>> {
        let found = NonNull::new(unsafe { (self.calls.spaces_of)(self.connection, TOLD, pointer(&numbers(&[window]))) })?;
        // SAFETY: an object of Core Foundation, and ours to release (a "Copy" in the function's name says so). Whether it is an array is
        // asked first, and so is each thing in it for its kind: in one from the system these are objects as well.
        let list = unsafe { CFRetained::from_raw(found.cast::<CFType>()) }.downcast::<CFArray>().ok()?;
        let spaces: CFRetained<CFArray<CFType>> = unsafe { CFRetained::cast_unchecked(list) };
        Some(spaces.iter().filter_map(|space| space.downcast_ref::<CFNumber>()?.as_i64()).filter_map(|id| u64::try_from(id).ok()).collect())
    }

    /// Everybody out, and it is gone.
    fn end(self) {
        // (One after the other: one that is gone at the window server says nothing of the others.)
        for &(window, _) in &self.windows {
            unsafe { (self.calls.take_out)(self.connection, pointer(&numbers(&[window])), pointer(&numbers(&[self.id]))) };
        }
        unsafe { (self.calls.destroy)(self.connection, self.id) };
    }
}

struct Own {
    space: Option<Space>,
    failed: Option<String>,
}

static OWN: Mutex<Own> = Mutex::new(Own { space: None, failed: None });

fn own() -> MutexGuard<'static, Own> {
    OWN.lock().unwrap_or_else(|e| e.into_inner())
}

impl Own {
    fn enter(&mut self, window: u64) -> Result<(), String> {
        if self.space.is_none() {
            self.space = Some(Space::make(Calls::find()?)?);
        }
        let put = self.space.as_mut().is_some_and(|space| space.put(window));
        if put { Ok(()) } else { Err("SLSSpaceAddWindowsAndRemoveFromSpaces left a window where it was".into()) }
    }

    fn leave(&mut self, window: u64, shown: bool) {
        if self.space.as_mut().is_some_and(|space| !space.take_out(window, shown)) {
            self.fail("SLSRemoveWindowsFromSpaces left a window where it was".into());
        }
    }

    fn look(&mut self, window: u64) {
        if self.space.as_mut().is_some_and(|space| space.lost(window)) {
            self.fail("a window was no longer in it, or in another one as well, for two seconds".into());
        }
    }

    fn closed(&mut self, window: u64) {
        if let Some(space) = self.space.as_mut() {
            space.forget(window);
        }
    }

    fn fail(&mut self, step: String) {
        if let Some(space) = self.space.take() {
            space.end();
        }
        self.failed = Some(step);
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

/// Back into the ordinary Spaces, as its collection behavior says. `shown`: it is on the screen.
pub(super) fn leave(_main: MainThreadMarker, window: u64, shown: bool) {
    own().leave(window, shown);
}

/// Once a second, for a window on the screen that was put into it: whether it is still there, whatever was done with it since. After
/// two seconds without, that is a step that failed.
pub(super) fn look(_main: MainThreadMarker, window: u64) {
    own().look(window);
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
        /// It answers with a number where a list belongs.
        answers_a_number: bool,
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
            let there = s.ends_in.clone().unwrap_or(vec![DESKTOP]);
            s.taken_out.extend(&windows);
            s.spaces.extend(windows.into_iter().map(|window| (window, there.clone())));
        });
    }
    unsafe extern "C" fn spaces_of(_: i32, _: i32, windows: *const c_void) -> *mut c_void {
        let windows = unsafe { listed(windows) };
        server(|s| {
            if s.answers_a_number {
                return CFRetained::into_raw(CFNumber::new_i64(OURS as i64)).as_ptr().cast();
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
        Own { space: Some(Space::make(calls).unwrap()), failed: None }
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
            own.leave(3, shown);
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
                    own.look(3);
                    own.look(4);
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
            own.look(3);
        }
        assert_eq!(own.failed, None);
        own.fail("a step of it".into());
        assert_eq!(server(|s| s.taken_out.clone()), [4]);
    }

    #[test]
    fn an_answer_that_is_no_list_says_nothing() {
        let mut own = made();
        server(|s| s.answers_a_number = true);
        assert!(own.enter(3).is_err());
    }
}
