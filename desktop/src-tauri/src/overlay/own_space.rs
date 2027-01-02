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

use super::space::arrived;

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
    /// The windows that were put into it.
    windows: Vec<u64>,
}

// SAFETY, for all calls in here: the functions have the signatures in `Calls`, the lists live through each call, and it is the main
// thread (whoever comes in has its marker).
impl Space {
    fn make() -> Result<Space, String> {
        let calls = Calls::find()?;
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
        self.windows.push(window);
        unsafe { (self.calls.put)(self.connection, self.id, pointer(&numbers(&[window])), LEAVES) };
        self.arrives(window, true)
    }

    /// Whether the window is no longer in it afterwards.
    fn take_out(&mut self, window: u64) -> bool {
        self.windows.retain(|w| *w != window);
        unsafe { (self.calls.take_out)(self.connection, pointer(&numbers(&[window])), pointer(&numbers(&[self.id]))) };
        self.arrives(window, false)
    }

    fn arrives(&self, window: u64, into: bool) -> bool {
        LOOKS.iter().any(|&wait| {
            if wait > 0 {
                std::thread::sleep(Duration::from_millis(wait));
            }
            arrived(into, self.id, self.spaces_of(window).as_deref())
        })
    }

    fn spaces_of(&self, window: u64) -> Option<Vec<u64>> {
        let found = NonNull::new(unsafe { (self.calls.spaces_of)(self.connection, TOLD, pointer(&numbers(&[window]))) })?;
        // SAFETY: an array, and ours to release (a "Copy" in the function's name says so). What is in it is asked for its kind.
        let spaces: CFRetained<CFArray<CFType>> = unsafe { CFRetained::from_raw(found.cast()) };
        Some(spaces.iter().filter_map(|space| space.downcast_ref::<CFNumber>()?.as_i64()).filter_map(|id| u64::try_from(id).ok()).collect())
    }

    /// Everybody out, and it is gone.
    fn end(self) {
        // (One after the other: the window of a monitor that was taken away is no longer there.)
        for &window in &self.windows {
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
            self.space = Some(Space::make()?);
        }
        let put = self.space.as_mut().is_some_and(|space| space.put(window));
        if put { Ok(()) } else { Err("SLSSpaceAddWindowsAndRemoveFromSpaces left a window where it was".into()) }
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

/// Back into the ordinary Spaces, as its collection behavior says.
pub(super) fn leave(_main: MainThreadMarker, window: u64) {
    let mut own = own();
    if own.space.as_mut().is_some_and(|space| !space.take_out(window)) {
        own.fail("SLSRemoveWindowsFromSpaces left a window where it was".into());
    }
}

/// The step that didn't work, if one didn't.
pub(super) fn failed() -> Option<String> {
    own().failed.clone()
}
