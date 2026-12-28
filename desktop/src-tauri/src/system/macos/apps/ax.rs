//! The Accessibility API for the spot finder, used only on its own thread: elements, the few
//! attributes it reads (roles, subroles, frames, children, character ranges, line numbers and
//! the bounds of ranges), each call counted and timed; which window an element is
//! (`_AXUIElementGetWindow`); which app a process is. Never values, titles, descriptions,
//! identifiers, selected text, strings for ranges or addresses: nothing here can ask for
//! them (`Name` lists every attribute it reads), with one exception, `file_of`: which file an icon on the
//! desktop stands for, once the person allowed the app the files there.

use std::cell::Cell;
use std::ffi::{c_void, CStr};
use std::path::PathBuf;
use std::ptr::NonNull;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use objc2_app_kit::NSRunningApplication;
use objc2_application_services::{AXCopyMultipleAttributeOptions, AXError, AXObserver, AXUIElement, AXValue, AXValueType};
use objc2_core_foundation::{CFArray, CFBoolean, CFDictionary, CFNumber, CFRange, CFRetained, CFString, CFType, CGPoint, CGRect, CGSize, Type, CFURL};

use super::super::super::{short_name, Rect};
use super::super::desktop_folder::Allowed;
use super::super::display::rect;
use super::icons::Icon;

pub(super) type Element = CFRetained<AXUIElement>;

/// A call gives up after this long (it waits on the app's main thread).
pub(super) const TIMEOUT_SECONDS: f32 = 0.25;

/// Every attribute the finder reads: geometry and what kind of thing an element is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Name {
    Role,
    Subrole,
    Position,
    Size,
    Children,
    /// Of a table or an outline, its rows on screen; of a list, what of it is.
    VisibleRows,
    VisibleChildren,
    Parent,
    Windows,
    VisibleCharacterRange,
    /// Parameterized: the line a character index is on.
    LineForIndex,
    /// Parameterized: a line's character range.
    RangeForLine,
    /// Parameterized: where a character range is drawn.
    BoundsForRange,
    /// Parameterized: the elements of a web area that a search finds (`on_screen`).
    ElementsForSearch,
}

impl Name {
    fn cf(self) -> CFRetained<CFString> {
        CFString::from_static_str(match self {
            Name::Role => "AXRole",
            Name::Subrole => "AXSubrole",
            Name::Position => "AXPosition",
            Name::Size => "AXSize",
            Name::Children => "AXChildren",
            Name::VisibleRows => "AXVisibleRows",
            Name::VisibleChildren => "AXVisibleChildren",
            Name::Parent => "AXParent",
            Name::Windows => "AXWindows",
            Name::VisibleCharacterRange => "AXVisibleCharacterRange",
            Name::LineForIndex => "AXLineForIndex",
            Name::RangeForLine => "AXRangeForLine",
            Name::BoundsForRange => "AXBoundsForRange",
            Name::ElementsForSearch => "AXUIElementsForSearchPredicate",
        })
    }
}

/// What the calls on this thread cost since the last `take_tally`.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Tally {
    pub calls: u32,
    pub time: Duration,
    pub slowest: Duration,
    /// Calls an app didn't answer in time (or at all).
    pub timeouts: u32,
}

thread_local! {
    static TALLY: Cell<Tally> = const { Cell::new(Tally { calls: 0, time: Duration::ZERO, slowest: Duration::ZERO, timeouts: 0 }) };
}

#[cfg(test)]
thread_local! {
    static AT: Cell<(u32, Duration, Duration)> = const { Cell::new((0, Duration::ZERO, Duration::ZERO)) };
}

/// How often this thread asked an app what is at a point since the last time, how long that took in all, and the slowest.
#[cfg(test)]
pub(super) fn take_at() -> (u32, Duration, Duration) {
    AT.with(|t| t.replace((0, Duration::ZERO, Duration::ZERO)))
}

pub(super) fn take_tally() -> Tally {
    TALLY.with(|t| t.replace(Tally::default()))
}

/// The calls on this thread since the last `take_tally`, and the time in them.
pub(super) fn tally() -> (u32, Duration) {
    TALLY.with(|t| (t.get().calls, t.get().time))
}

/// Runs one call into another process, counted and timed.
fn counted(f: impl FnOnce() -> AXError) -> AXError {
    let t0 = Instant::now();
    let e = f();
    let took = t0.elapsed();
    TALLY.with(|t| {
        let mut v = t.get();
        v.calls += 1;
        v.time += took;
        v.slowest = v.slowest.max(took);
        if e == AXError::CannotComplete {
            v.timeouts += 1;
        }
        t.set(v);
    });
    e
}

/// Whether an error means the app didn't answer in time (busy, hung or gone).
pub(super) fn timed_out(e: AXError) -> bool {
    e == AXError::CannotComplete
}

/// The application element of a process. All that is ever asked of one is here, and `attr` and the
/// others don't take it: to an app of Chromium's, being asked for its application element's role
/// means that somebody reads its pages (`ask_for_pages`), so nothing else may ask that in passing.
#[derive(Clone)]
pub(super) struct Application(Element);

impl Application {
    /// With the finder's timeout.
    pub fn new(pid: u32) -> Application {
        // SAFETY: plain constructors; the timeout applies to calls through this element.
        unsafe {
            let el = AXUIElement::new_application(pid as libc::pid_t);
            el.set_messaging_timeout(TIMEOUT_SECONDS);
            Application(el)
        }
    }

    pub fn windows(&self) -> Result<Vec<Element>, AXError> {
        attr(&self.0, Name::Windows).map(|v| elements(Some(&v)))
    }

    pub fn children(&self) -> Result<Vec<Element>, AXError> {
        attr(&self.0, Name::Children).map(|v| elements(Some(&v)))
    }

    /// What of the app is at this point of the screen; None: nothing. Only of an app whose page is read: Chromium looks
    /// for it in its pages.
    pub fn at(&self, x: i32, y: i32) -> Result<Option<Element>, AXError> {
        let mut out: *const AXUIElement = std::ptr::null();
        #[cfg(test)]
        let started = Instant::now();
        // SAFETY: `out` is a live local; the element follows the Create rule.
        let e = counted(|| unsafe { self.0.copy_element_at_position(x as f32 + 0.5, y as f32 + 0.5, NonNull::from(&mut out)) });
        #[cfg(test)]
        AT.with(|t| {
            let (n, all, slowest) = t.get();
            t.set((n + 1, all + started.elapsed(), slowest.max(started.elapsed())));
        });
        match e {
            // SAFETY: as above.
            AXError::Success => Ok(NonNull::new(out.cast_mut()).map(|p| unsafe { CFRetained::from_raw(p) })),
            AXError::NoValue => Ok(None),
            e => Err(e),
        }
    }

    /// Asks for its role, which makes Chromium tell of its pages from then on, until it quits
    /// (Electron the same). Nothing is set in the app, and what it answers doesn't matter.
    pub fn ask_for_pages(&self) -> Result<(), AXError> {
        attr(&self.0, Name::Role).map(|_| ())
    }

    /// Has `observer` hear one of the notifications of the app and of all that is in it.
    pub fn notify(&self, observer: &AXObserver, name: &CFString, refcon: usize) -> AXError {
        notify(&self.0, observer, name, refcon)
    }

    pub fn stop_notifying(&self, observer: &AXObserver, name: &CFString) {
        stop_notifying(&self.0, observer, name);
    }
}

/// Has `observer` hear one of the notifications of this very element.
pub(super) fn notify(el: &AXUIElement, observer: &AXObserver, name: &CFString, refcon: usize) -> AXError {
    // SAFETY: a live observer and element; the refcon is a number for the callback (never dereferenced).
    counted(|| unsafe { observer.add_notification(el, name, refcon as *mut c_void) })
}

pub(super) fn stop_notifying(el: &AXUIElement, observer: &AXObserver, name: &CFString) {
    // SAFETY: as above.
    let _ = counted(|| unsafe { observer.remove_notification(el, name) });
}

/// An element that stands for any other in a test (nobody asks it anything, or no process answers).
#[cfg(test)]
pub(super) fn some_element(pid: u32) -> Element {
    Application::new(pid).0
}

/// What answers in place of every app, in a test: which element is asked for what, with which parameter.
#[cfg(test)]
type Answers = Box<dyn FnMut(&AXUIElement, Name, Option<&CFType>) -> Result<CFRetained<CFType>, AXError>>;

#[cfg(test)]
thread_local! {
    static ANSWERS: std::cell::RefCell<Option<Answers>> = const { std::cell::RefCell::new(None) };
}

/// As long as this lives, `answers` hears what this thread asks any element by `attr`, `attrs` and `param`, and no app does.
#[cfg(test)]
#[must_use]
pub(super) struct Answering;

#[cfg(test)]
impl Answering {
    pub fn with(answers: impl FnMut(&AXUIElement, Name, Option<&CFType>) -> Result<CFRetained<CFType>, AXError> + 'static) -> Answering {
        ANSWERS.set(Some(Box::new(answers)));
        Answering
    }
}

#[cfg(test)]
impl Drop for Answering {
    fn drop(&mut self) {
        ANSWERS.set(None);
    }
}

#[cfg(test)]
fn made_up(el: &AXUIElement, name: Name, parameter: Option<&CFType>) -> Option<Result<CFRetained<CFType>, AXError>> {
    ANSWERS.with_borrow_mut(|a| a.as_mut().map(|answers| answers(el, name, parameter)))
}

/// Calls through elements made from it inherit nothing, so the default for every element of
/// this process: set once, on the finder's thread, before any call.
pub(super) fn set_default_timeout() {
    // SAFETY: the system-wide element sets the global default.
    unsafe {
        AXUIElement::new_system_wide().set_messaging_timeout(TIMEOUT_SECONDS);
    }
}

/// What an element holds, one call.
pub(super) fn held(el: &Element) -> Result<Vec<Element>, AXError> {
    attr(el, Name::Children).map(|v| elements(Some(&v)))
}

/// One attribute's value.
pub(super) fn attr(el: &AXUIElement, name: Name) -> Result<CFRetained<CFType>, AXError> {
    #[cfg(test)]
    if let Some(answer) = made_up(el, name, None) {
        return answer;
    }
    value(el, &name.cf())
}

/// The address of the file that an icon on the desktop stands for; None: it has none (a stack of files). By that name
/// other elements tell something else, a web page its address: so it isn't among the `Name`s, and this takes such an icon
/// only, and only where the person allowed the app the files on their desktop. The address is for opening the file right away
/// (`pictures.rs`, `address.rs`), never kept or written anywhere. Nothing asks a disk here.
pub(super) fn file_of(icon: &Icon, _: Allowed) -> Result<Option<String>, AXError> {
    match value(icon.element(), &CFString::from_static_str("AXURL")) {
        Ok(address) => Ok(address.downcast_ref::<CFURL>().map(|a| a.string().to_string())),
        Err(AXError::NoValue | AXError::AttributeUnsupported) => Ok(None),
        Err(e) => Err(e),
    }
}

fn value(el: &AXUIElement, cf: &CFString) -> Result<CFRetained<CFType>, AXError> {
    let mut out: *const CFType = std::ptr::null();
    // SAFETY: `out` is a live local; the value follows the Create rule.
    let e = counted(|| unsafe { el.copy_attribute_value(cf, NonNull::from(&mut out)) });
    if e != AXError::Success {
        return Err(e);
    }
    NonNull::new(out.cast_mut()).map(|p| unsafe { CFRetained::from_raw(p) }).ok_or(AXError::NoValue)
}

/// Several attributes in one call; a value is `None` when the element doesn't have it.
pub(super) fn attrs(el: &AXUIElement, names: &[Name]) -> Result<Vec<Option<CFRetained<CFType>>>, AXError> {
    #[cfg(test)]
    if ANSWERS.with_borrow(|a| a.is_some()) {
        let answer = |name: &Name| match made_up(el, *name, None) {
            Some(Err(AXError::NoValue)) | None => Ok(None),
            Some(answer) => answer.map(Some),
        };
        return names.iter().map(answer).collect();
    }
    let cf: Vec<CFRetained<CFString>> = names.iter().map(|n| n.cf()).collect();
    let array = CFArray::from_retained_objects(&cf);
    let mut out: *const CFArray = std::ptr::null();
    // SAFETY: an array of attribute names; `out` is a live local and follows the Create rule.
    let e = counted(|| unsafe {
        el.copy_multiple_attribute_values(array.as_opaque(), AXCopyMultipleAttributeOptions(0), NonNull::from(&mut out))
    });
    if e != AXError::Success {
        return Err(e);
    }
    let Some(out) = NonNull::new(out.cast_mut()) else { return Err(AXError::NoValue) };
    // SAFETY: Create rule; the values are CF objects (an AXValue of type AXError for a missing one).
    let values: CFRetained<CFArray> = unsafe { CFRetained::from_raw(out) };
    let values: &CFArray<CFType> = unsafe { values.cast_unchecked() };
    Ok((0..names.len())
        .map(|i| values.get(i).filter(|v| !is_error(v) && !is_null(v)))
        .collect())
}

/// A parameterized attribute's value for a parameter.
pub(super) fn param(el: &AXUIElement, name: Name, parameter: &CFType) -> Result<CFRetained<CFType>, AXError> {
    #[cfg(test)]
    if let Some(answer) = made_up(el, name, Some(parameter)) {
        return answer;
    }
    let mut out: *const CFType = std::ptr::null();
    let cf = name.cf();
    // SAFETY: `out` is a live local; the value follows the Create rule.
    let e = counted(|| unsafe { el.copy_parameterized_attribute_value(&cf, parameter, NonNull::from(&mut out)) });
    if e != AXError::Success {
        return Err(e);
    }
    NonNull::new(out.cast_mut()).map(|p| unsafe { CFRetained::from_raw(p) }).ok_or(AXError::NoValue)
}

/// The elements of a web area that are on screen, in the page's order, `most` of them at most. One call.
pub(super) fn on_screen(area: &AXUIElement, most: usize) -> Result<Vec<Element>, AXError> {
    let text = CFString::from_static_str;
    let (any, next, most) = (text("AXAnyTypeSearchKey"), text("AXDirectionNext"), number(most as isize));
    let (yes, no) = (CFBoolean::new(true), CFBoolean::new(false));
    let keys = ["AXSearchKey", "AXDirection", "AXResultsLimit", "AXVisibleOnly", "AXImmediateDescendantsOnly"].map(text);
    let values: [&CFType; 5] = [&any, &next, &most, yes, no];
    let search = CFDictionary::from_slices(&keys.each_ref().map(|k| &**k), &values);
    match param(area, Name::ElementsForSearch, &search) {
        Ok(found) => Ok(elements(Some(&found))),
        Err(AXError::NoValue) => Ok(Vec::new()),
        Err(e) => Err(e),
    }
}

fn is_error(v: &CFType) -> bool {
    // SAFETY: reading the type of an AXValue.
    v.downcast_ref::<AXValue>().is_some_and(|a| unsafe { a.r#type() } == AXValueType::AXError)
}

fn is_null(v: &CFType) -> bool {
    v.downcast_ref::<objc2_core_foundation::CFNull>().is_some()
}

// ---------- values ----------

fn ax_value<T>(v: Option<&CFType>, kind: AXValueType, mut out: T) -> Option<T> {
    let a = v?.downcast_ref::<AXValue>()?;
    // SAFETY: `out` has the layout of the type asked for (CGPoint, CGSize, CGRect, CFRange).
    unsafe { a.value(kind, NonNull::from(&mut out).cast::<c_void>()) }.then_some(out)
}

/// A frame from an element's position and size (top-left global points, like CoreGraphics).
pub(super) fn frame(position: Option<&CFType>, size: Option<&CFType>) -> Option<Rect> {
    let p = ax_value(position, AXValueType::CGPoint, CGPoint::default())?;
    let s = ax_value(size, AXValueType::CGSize, CGSize::default())?;
    let r = CGRect { origin: p, size: s };
    finite(&r).then(|| rect(r))
}

/// A CGRect value (the bounds of a range).
pub(super) fn bounds(v: &CFType) -> Option<Rect> {
    let r = ax_value(Some(v), AXValueType::CGRect, CGRect::default())?;
    finite(&r).then(|| rect(r))
}

pub(super) fn range(v: &CFType) -> Option<CFRange> {
    ax_value(Some(v), AXValueType::CFRange, CFRange { location: 0, length: 0 })
}

fn finite(r: &CGRect) -> bool {
    [r.origin.x, r.origin.y, r.size.width, r.size.height].iter().all(|v| v.is_finite() && v.abs() < 1e6)
}

/// A role or subrole.
pub(super) fn string(v: Option<&CFType>) -> String {
    v.and_then(|v| v.downcast_ref::<CFString>()).map(|s| s.to_string()).unwrap_or_default()
}

pub(super) fn integer(v: &CFType) -> Option<isize> {
    v.downcast_ref::<CFNumber>()?.as_isize()
}

/// The element a value is (a parent).
pub(super) fn element(v: &CFType) -> Option<Element> {
    v.downcast_ref::<AXUIElement>().map(|e| e.retain())
}

/// The elements of an array value (children, windows).
pub(super) fn elements(v: Option<&CFType>) -> Vec<Element> {
    let Some(array) = v.and_then(|v| v.downcast_ref::<CFArray>()) else { return Vec::new() };
    // SAFETY: reinterpreting as an array of CF objects; each is checked below.
    let array: &CFArray<CFType> = unsafe { array.cast_unchecked() };
    (0..array.len()).filter_map(|i| array.get(i)?.downcast::<AXUIElement>().ok()).collect()
}

pub(super) fn number(n: isize) -> CFRetained<CFNumber> {
    CFNumber::new_isize(n)
}

pub(super) fn range_value(location: isize, length: isize) -> Option<CFRetained<AXValue>> {
    let mut r = CFRange { location, length };
    // SAFETY: `r` is a live CFRange.
    unsafe { AXValue::new(AXValueType::CFRange, NonNull::from(&mut r).cast::<c_void>()) }
}

/// A position, a size or the bounds of a range, as an app would tell of it (`kind` says which `v` is).
#[cfg(test)]
pub(super) fn a_value<T>(kind: AXValueType, mut v: T) -> CFRetained<CFType> {
    // SAFETY: `v` is live, and has the layout of `kind`.
    unsafe { AXValue::new(kind, NonNull::from(&mut v).cast::<c_void>()) }.unwrap().into()
}

// ---------- windows and apps ----------

type GetWindow = unsafe extern "C" fn(*const AXUIElement, *mut u32) -> AXError;

/// `_AXUIElementGetWindow` (private, but every window manager uses it): a window element's
/// CGWindowID. Looked up at run time, so a system without it only has no spots inside windows.
fn get_window() -> Option<GetWindow> {
    static FOUND: OnceLock<Option<usize>> = OnceLock::new();
    let address = *FOUND.get_or_init(|| {
        const NAME: &CStr = c"_AXUIElementGetWindow";
        // SAFETY: looking up a symbol in the process's loaded images.
        let p = unsafe { libc::dlsym(libc::RTLD_DEFAULT, NAME.as_ptr()) };
        (!p.is_null()).then_some(p as usize)
    });
    // SAFETY: the symbol has this signature (AXError (AXUIElementRef, CGWindowID *)).
    address.map(|a| unsafe { std::mem::transmute::<usize, GetWindow>(a) })
}

/// Whether window elements can be matched with the window list at all.
pub(super) fn can_match_windows() -> bool {
    get_window().is_some()
}

/// The CGWindowID of a window element.
pub(super) fn window_id(el: &AXUIElement) -> Option<u32> {
    let f = get_window()?;
    let mut id = 0u32;
    // SAFETY: a live element and a live local.
    let e = counted(|| unsafe { f(el, &mut id) });
    (e == AXError::Success && id != 0).then_some(id)
}

/// The app a process is: its bundle id (the key of the per-app switches) and its name for
/// people; a process without a bundle is its executable's file name.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(super) struct Program {
    pub bundle: String,
    pub name: String,
    /// Where its bundle is.
    pub path: PathBuf,
}

pub(super) fn program(pid: u32, exe: impl FnOnce() -> String) -> Program {
    objc2::rc::autoreleasepool(|_| {
        let app = NSRunningApplication::runningApplicationWithProcessIdentifier(pid as libc::pid_t);
        let bundle = app.as_ref().and_then(|a| a.bundleIdentifier()).map(|s| s.to_string()).filter(|s| !s.is_empty());
        let name = app.as_ref().and_then(|a| a.localizedName()).map(|s| s.to_string()).filter(|s| !s.is_empty());
        let path = app.as_ref().and_then(|a| a.bundleURL()?.path()).map(|s| PathBuf::from(s.to_string())).unwrap_or_default();
        let bundle = bundle.unwrap_or_else(exe);
        let name = short_name(name.as_deref().unwrap_or(&bundle));
        Program { bundle, name, path }
    })
}

/// The pid of a running app by its bundle id (the Dock, Finder).
pub(super) fn pid_of(bundle: &str) -> Option<u32> {
    objc2::rc::autoreleasepool(|_| {
        let apps = NSRunningApplication::runningApplicationsWithBundleIdentifier(&objc2_foundation::NSString::from_str(bundle));
        apps.iter().filter(|a| !a.isTerminated()).map(|a| a.processIdentifier()).find(|&p| p > 0).map(|p| p as u32)
    })
}

/// An element's identity for spot ids (CFHash): the same element gives the same hash while it
/// lives.
pub(super) fn hash(el: &AXUIElement) -> u64 {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    el.hash(&mut h);
    h.finish() & 0xffff_ffff_ffff
}
