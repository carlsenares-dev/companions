//! What the app is to macOS. It is a menu bar app: no Dock icon and no menu bar of its own. While the settings
//! window is open (`panel.rs`) it is an app like any other, so that window is, too: the app is in the Dock and in
//! Cmd+Tab, its menu (`menu.rs`) is in the menu bar, and Mission Control and Stage Manager treat the window as any
//! app's. The overlays are the same in both (`overlay/macos.rs`).
//!
//! - **It opens:** a regular app first, and then the window comes to the front, which brings the menu bar along. Opened
//!   from the Finder or Spotlight the app is active before that, and macOS gives the menu bar only to an app that
//!   becomes active: so the Dock is that for a moment, which has no window and no menu bar (`takes_menu_bar`).
//! - **It is minimized, hidden (Cmd+H) or on another Space:** still a regular app, or there would be no way back to
//!   it in the Dock.
//! - **It closed:** the keyboard goes back first, to the app you used last. Only then the app leaves the Dock, since
//!   the menu bar of an app in front would go with it. Opened again before that, it just stays.
//!
//! In a test on a computer in use (`Overlays::stays_behind`) none of this happens: a Dock icon that comes and goes
//! would be seen.

use std::sync::{mpsc, LazyLock, Mutex};
use std::time::{Duration, Instant};

use objc2::rc::Retained;
use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSApplication, NSApplicationActivationOptions, NSApplicationActivationPolicy, NSRunningApplication, NSWorkspace,
    NSWorkspaceApplicationKey, NSWorkspaceDidActivateApplicationNotification,
};
use objc2_foundation::{NSNotification, NSString};
use tauri::{ActivationPolicy, App, AppHandle};

use crate::system::Observers;

/// An app that leaves the Dock right after it came can leave a second icon behind there (known of macOS; Electron
/// and tao wait as long).
const DOCK_SETTLES: Duration = Duration::from_secs(1);
/// How long another app has to take the keyboard. If none did by then (there may be none that does), this one lets go
/// of it, and again each time this has passed.
const KEYBOARD_GOES: Duration = Duration::from_secs(1);
/// How often it looks whether it can leave the Dock.
const LOOK: Duration = Duration::from_millis(50);
/// How often it looks whether the menu bar is its own, and how many times: macOS takes a moment to make another app the
/// active one.
const MENU_BAR_LOOK: Duration = Duration::from_millis(100);
const MENU_BAR_LOOKS: u32 = 10;
/// The app that is active for that moment.
const DOCK: &str = "com.apple.dock";

/// Whether the app is a regular one now, and what it becomes next.
#[derive(Debug, Default)]
struct Role {
    /// The settings window is open or about to be, however little of it can be seen.
    open: bool,
    /// Since when it is a regular app; none for a menu bar app.
    regular: Option<Instant>,
    /// Since when another app is to have the keyboard: from when the window closed last, or this app let go of it.
    given: Option<Instant>,
}

/// What becomes of the app after the settings window closed (`Role::after_closing`).
#[derive(Debug, PartialEq, Eq)]
enum Next {
    /// It stays what it is.
    Stays,
    /// It leaves the Dock, but not yet.
    Waits,
    /// It still has the keyboard, and lets go of it now. It leaves the Dock only without it.
    LetsGo,
    /// It is a menu bar app again.
    MenuBar,
}

impl Role {
    /// What the app is to macOS.
    fn policy(&self) -> NSApplicationActivationPolicy {
        if self.regular.is_some() { NSApplicationActivationPolicy::Regular } else { NSApplicationActivationPolicy::Accessory }
    }

    /// The settings window is about to come to the front. True when the app has to become a regular one for it.
    fn opens(&mut self, now: Instant) -> bool {
        self.open = true;
        if self.regular.is_some() {
            return false;
        }
        self.regular = Some(now);
        true
    }

    /// The settings window closed. True when the app has something to become since (`after_closing`).
    fn closes(&mut self, now: Instant) -> bool {
        self.open = false;
        self.given = Some(now);
        self.regular.is_some()
    }

    /// Asked again and again after the window closed, until it says `Stays` or `MenuBar`. `active`: the app still has
    /// the keyboard.
    fn after_closing(&mut self, now: Instant, active: bool) -> Next {
        let Some(regular) = self.regular.filter(|_| !self.open) else { return Next::Stays };
        let since = |then: Instant| now.saturating_duration_since(then);
        if active {
            if self.given.is_some_and(|given| since(given) < KEYBOARD_GOES) {
                return Next::Waits;
            }
            self.given = Some(now);
            return Next::LetsGo;
        }
        if since(regular) < DOCK_SETTLES {
            return Next::Waits;
        }
        self.regular = None;
        Next::MenuBar
    }
}

#[derive(Default)]
struct Front {
    role: Role,
    /// The app that was in front last while the settings window was open (its process id), to give the keyboard back
    /// to when it closes. Kept until it leaves the Dock: a click on the icon there can bring the next window before
    /// another app was in front. After that nobody hears any more who was.
    before: Option<libc::pid_t>,
    /// Hears which app comes to the front while the window is open.
    watching: Option<Observers>,
    /// It became a regular app while it was active, so the menu bar isn't its own yet.
    no_menu_bar: bool,
}

impl Front {
    /// The app with this process id came to the front. (This one's own doesn't count.)
    fn came(&mut self, pid: libc::pid_t) {
        self.before = other(pid).or(self.before);
    }

    /// `Role::after_closing`, and what it is to macOS after that.
    fn leaves(&mut self, now: Instant, active: bool) -> (Next, NSApplicationActivationPolicy) {
        let next = self.role.after_closing(now, active);
        if next == Next::MenuBar {
            self.before = None;
        }
        (next, self.role.policy())
    }
}

static FRONT: LazyLock<Mutex<Front>> = LazyLock::new(Mutex::default);

/// Nothing of AppKit's is asked in `change`: an observer that is told something meanwhile would wait here for ever.
fn with<T>(change: impl FnOnce(&mut Front) -> T) -> T {
    change(&mut FRONT.lock().unwrap_or_else(|e| e.into_inner()))
}

/// The app starts, as a menu bar app. Before it runs: the bundle's Info.plist says so from the first moment (LSUIElement),
/// but once macOS has launched the app, tao makes it what it was told before that, or else a regular one. That is before
/// Tauri's `setup`, so said only there, the Dock would show an icon until then.
pub fn start(mut app: App) -> App {
    app.set_activation_policy(ActivationPolicy::Accessory);
    if let Some(mtm) = MainThreadMarker::new() {
        // macOS opens the regular apps of the last session again at the next login. This one starts with the system only
        // where that is switched on (`autostart.rs`), and started twice it would open its settings.
        NSApplication::sharedApplication(mtm).disableRelaunchOnLogin();
    }
    app
}

/// The settings window is about to open or to come to the front, which activates this app: it is a regular app from
/// now on. Before the window shows. Main thread only.
pub fn settings_opening() {
    let Some(mtm) = MainThreadMarker::new() else { return };
    let app = NSApplication::sharedApplication(mtm);
    let in_front = front_app();
    if with(|front| front.watching.is_none()) {
        let watching = watch_apps();
        with(|front| front.watching = Some(watching));
    }
    let becomes = with(|front| {
        front.before = in_front.or(front.before);
        let regular = front.role.opens(Instant::now());
        regular.then(|| front.role.policy())
    });
    if let Some(policy) = becomes {
        let active = app.isActive();
        with(|front| front.no_menu_bar = active);
        app.setActivationPolicy(policy);
    }
    // Hidden, no window of it would come to the front. (Only this one is ever hidden: `overlay/macos.rs`.)
    if app.isHidden() {
        app.unhideWithoutActivation();
    }
}

/// The settings window closed, or didn't open after all. If that left this app active (it has no other window that
/// takes the keyboard), the app you were in last gets it back; then this one is a menu bar app again. Main thread only.
pub fn settings_closed(app: &AppHandle) {
    let (watching, before, regular) = with(|front| (front.watching.take(), front.before, front.role.closes(Instant::now())));
    drop(watching);
    give_keyboard_back(before);
    if !regular {
        return;
    }
    let app = app.clone();
    let waits = std::thread::Builder::new().name("companions-leaves-dock".into()).spawn(move || loop {
        std::thread::sleep(LOOK);
        let (tell, told) = mpsc::channel();
        let asked = app.run_on_main_thread(move || {
            let _ = tell.send(leave_dock());
        });
        if asked.is_err() || !matches!(told.recv(), Ok(Next::Waits | Next::LetsGo)) {
            return;
        }
    });
    if waits.is_err() {
        // No thread to be had: then it is in the Dock until the settings window closes the next time.
        crate::complain(std::io::stderr(), "the Dock icon stays: no thread to wait for the keyboard");
    }
}

/// Out of the Dock, if it is time for that. Main thread only.
fn leave_dock() -> Next {
    let Some(mtm) = MainThreadMarker::new() else { return Next::Stays };
    let app = NSApplication::sharedApplication(mtm);
    let active = app.isActive();
    let (next, policy) = with(|front| front.leaves(Instant::now(), active));
    match next {
        Next::Stays | Next::Waits => {}
        Next::LetsGo => app.deactivate(),
        Next::MenuBar => {
            app.setActivationPolicy(policy);
        }
    }
    next
}

fn watch_apps() -> Observers {
    let mut observers = Observers::default();
    let center = NSWorkspace::sharedWorkspace().notificationCenter();
    // SAFETY: reading AppKit's notification name constant.
    let activated = unsafe { NSWorkspaceDidActivateApplicationNotification };
    observers.add_told(&center, activated, |told| {
        if let Some(pid) = who_came(told) {
            with(|front| front.came(pid));
        }
    });
    observers
}

/// The app that came to the front, as the notification has it (its process id). Not who is in front now: when it is told,
/// that can be the next one already. The Dock isn't one: nobody was in it (`settings_in_front`).
fn who_came(told: &NSNotification) -> Option<libc::pid_t> {
    // SAFETY: reading AppKit's constant for the app in the notification.
    let key = unsafe { NSWorkspaceApplicationKey };
    let app = told.userInfo()?.objectForKey(key)?.downcast::<NSRunningApplication>().ok()?;
    (!is_dock(&app)).then(|| app.processIdentifier())
}

/// This app comes to the front: somebody just asked for a window of it.
pub(super) fn activate(mtm: MainThreadMarker) {
    #[allow(deprecated)]
    NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
}

/// The same, for the settings window (`panel::come_forward`). Main thread only.
pub fn settings_in_front(app: &AppHandle) {
    let Some(mtm) = MainThreadMarker::new() else { return };
    if with(|front| std::mem::take(&mut front.no_menu_bar)) && dock_in_front() {
        let app = app.clone();
        let looks = std::thread::Builder::new().name("companions-menu-bar".into()).spawn(move || {
            for look in 1..=MENU_BAR_LOOKS {
                std::thread::sleep(MENU_BAR_LOOK);
                let (tell, told) = mpsc::channel();
                let asked = app.run_on_main_thread(move || {
                    let _ = tell.send(takes_menu_bar(look));
                });
                if asked.is_err() || !matches!(told.recv(), Ok(false)) {
                    return;
                }
            }
        });
        if looks.is_ok() {
            return;
        }
    }
    activate(mtm);
}

/// Makes the Dock the active app. False when it can't be, and then this one stays that.
fn dock_in_front() -> bool {
    NSRunningApplication::runningApplicationsWithBundleIdentifier(&NSString::from_str(DOCK))
        .firstObject()
        .is_some_and(|dock| dock.activateWithOptions(NSApplicationActivationOptions::empty()))
}

/// Active again after the Dock was, and with that the menu bar's app. True when it is, or when that is over: the settings
/// window closed, or you went to another app meanwhile. `look`: which one of its looks this is. Main thread only.
fn takes_menu_bar(look: u32) -> bool {
    let Some(mtm) = MainThreadMarker::new() else { return true };
    let workspace = NSWorkspace::sharedWorkspace();
    let id = |app: Option<Retained<NSRunningApplication>>| app.map(|a| a.processIdentifier());
    let (front, menu_bar) = (workspace.frontmostApplication(), id(workspace.menuBarOwningApplication()));
    let dock = front.as_deref().is_some_and(is_dock);
    let ours = |pid: Option<libc::pid_t>| pid.is_some_and(|pid| other(pid).is_none());
    let step = again(with(|front| front.role.open), ours(id(front)), dock, ours(menu_bar), look);
    if step == Again::Activate {
        activate(mtm);
    }
    step == Again::Done
}

/// What `takes_menu_bar` does now.
#[derive(Debug, PartialEq, Eq)]
enum Again {
    Activate,
    /// Nothing yet: it is the active app, and the menu bar is on its way, or the Dock is.
    Waits,
    Done,
}

/// `open`: the settings window is. `ours`, `dock`: who is in front. `menu_bar`: it is this app's. `look`: the first one can
/// come before the Dock, which was only asked to be the active app; and with the last one it is active once more, so that a
/// Dock that came late doesn't keep the keyboard.
fn again(open: bool, ours: bool, dock: bool, menu_bar: bool, look: u32) -> Again {
    match (open, ours, dock) {
        (true, true, _) if menu_bar && look > 1 => Again::Done,
        (true, true, _) if look < MENU_BAR_LOOKS => Again::Waits,
        (true, true, _) | (true, _, true) => Again::Activate,
        _ => Again::Done,
    }
}

fn is_dock(app: &NSRunningApplication) -> bool {
    app.bundleIdentifier().is_some_and(|id| id.to_string() == DOCK)
}

/// The app in front now, unless it is this one.
pub(super) fn front_app() -> Option<libc::pid_t> {
    other(NSWorkspace::sharedWorkspace().frontmostApplication()?.processIdentifier())
}

/// The process id, unless it is this app's.
fn other(pid: libc::pid_t) -> Option<libc::pid_t> {
    (pid != std::process::id() as libc::pid_t).then_some(pid)
}

/// If this app is active, the app `before` (if it still runs) gets the keyboard back; else this
/// app steps back and the system chooses.
pub(super) fn give_keyboard_back(before: Option<libc::pid_t>) {
    let Some(mtm) = MainThreadMarker::new() else { return };
    let app = NSApplication::sharedApplication(mtm);
    if !app.isActive() {
        return; // you went to another app already
    }
    let before = before.and_then(NSRunningApplication::runningApplicationWithProcessIdentifier).filter(|a| !a.isTerminated());
    if !before.is_some_and(|a| a.activateWithOptions(NSApplicationActivationOptions::empty())) {
        app.deactivate();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2::runtime::AnyObject;
    use objc2_foundation::NSDictionary;

    const REGULAR: NSApplicationActivationPolicy = NSApplicationActivationPolicy::Regular;
    const MENU_BAR: NSApplicationActivationPolicy = NSApplicationActivationPolicy::Accessory;

    fn ms(ms: u64) -> Duration {
        Duration::from_millis(ms)
    }

    #[test]
    fn it_steps_back_for_its_menu_bar_only_while_nobody_went_elsewhere() {
        assert_eq!(again(true, false, true, false, 1), Again::Activate, "the Dock is in front: now this app becomes active");
        assert_eq!(again(true, true, false, false, 2), Again::Waits, "it is, and the menu bar is still another one's");
        assert_eq!(again(true, true, false, true, 2), Again::Done);
        assert_eq!(again(true, true, false, true, 1), Again::Waits, "the Dock may only be on its way");
        assert_eq!(again(true, true, false, false, MENU_BAR_LOOKS), Again::Activate, "it never came, or too late");
        assert_eq!(again(true, false, false, false, 1), Again::Done, "you went to another app: it keeps the keyboard");
        assert_eq!(again(false, false, true, false, 1), Again::Done, "the window closed meanwhile");
    }

    #[test]
    fn who_was_in_front_before_is_forgotten_once_it_left_the_dock() {
        let start = Instant::now();
        let mut front = Front { before: Some(1), ..Front::default() };
        front.role.opens(start);
        let closed = start + ms(60_000);
        front.role.closes(closed);
        assert_eq!(front.leaves(closed + ms(50), true).0, Next::Waits);
        assert_eq!(front.before, Some(1), "a click on its icon in the Dock can still open it again");
        assert_eq!(front.leaves(closed + ms(100), false), (Next::MenuBar, MENU_BAR));
        assert_eq!(front.before, None, "others were in front since, and nobody heard of it");
    }

    #[test]
    fn it_is_in_the_dock_from_before_the_window_shows_until_the_keyboard_is_back() {
        let start = Instant::now();
        let mut role = Role::default();
        assert_eq!(role.policy(), MENU_BAR, "at the start");
        assert!(role.opens(start), "it becomes a regular app");
        assert_eq!(role.policy(), REGULAR, "about to open");
        // Shown, minimized, hidden or on another Space: none of it changes anything.
        assert_eq!(role.after_closing(start + ms(60_000), false), Next::Stays);
        assert_eq!(role.policy(), REGULAR, "open, whatever else has the keyboard");
        assert!(!role.opens(start + ms(60_000)), "brought to the front it is one already");

        let closed = start + ms(70_000);
        assert!(role.closes(closed));
        assert_eq!(role.after_closing(closed + ms(50), true), Next::Waits);
        assert_eq!(role.policy(), REGULAR, "it still has the keyboard");
        assert_eq!(role.after_closing(closed + ms(100), false), Next::MenuBar);
        assert_eq!(role.policy(), MENU_BAR);
        assert_eq!(role.after_closing(closed + ms(150), false), Next::Stays, "once is enough");
    }

    #[test]
    fn it_never_leaves_the_dock_with_the_keyboard_but_lets_go_of_it_when_no_other_app_takes_it() {
        let start = Instant::now();
        let mut role = Role::default();
        role.opens(start);
        let closed = start + ms(5000);
        role.closes(closed);
        assert_eq!(role.after_closing(closed + ms(950), true), Next::Waits);
        assert_eq!(role.after_closing(closed + ms(1000), true), Next::LetsGo);
        assert_eq!(role.after_closing(closed + ms(1050), true), Next::Waits, "that takes a moment, too");
        assert_eq!(role.after_closing(closed + ms(2000), true), Next::LetsGo, "once more");
        assert_eq!(role.policy(), REGULAR, "it still has the keyboard");
        assert_eq!(role.after_closing(closed + ms(2050), false), Next::MenuBar);
        assert_eq!(role.policy(), MENU_BAR);
    }

    #[test]
    fn the_keyboard_goes_back_to_the_app_used_last_also_when_that_is_told_late() {
        let own = std::process::id() as libc::pid_t;
        let mut front = Front { before: Some(own + 1), ..Front::default() };
        // The settings window is in front again by the time this is told.
        front.came(own + 2);
        front.came(own);
        assert_eq!(front.before, Some(own + 2));
    }

    #[test]
    fn who_came_to_the_front_is_the_app_in_the_notification() {
        // SAFETY: reading AppKit's constants.
        let (name, key) = unsafe { (NSWorkspaceDidActivateApplicationNotification, NSWorkspaceApplicationKey) };
        let about = |objects: &[&AnyObject]| {
            let info: Retained<NSDictionary<NSString, AnyObject>> = NSDictionary::from_slices(&vec![key; objects.len()], objects);
            // SAFETY: a dictionary from strings to objects, which is what a notification has, and no object it is from.
            unsafe { NSNotification::notificationWithName_object_userInfo(name, None, Some(&Retained::cast_unchecked::<NSDictionary>(info))) }
        };
        let app = NSRunningApplication::currentApplication();
        assert_eq!(who_came(&about(&[&app])), Some(app.processIdentifier()));
        assert_eq!(who_came(&about(&[])), None, "it names no app");
        assert_eq!(who_came(&about(&[key])), None, "that is none");
    }

    #[test]
    fn closed_at_once_it_stays_in_the_dock_for_a_moment() {
        let start = Instant::now();
        let mut role = Role::default();
        role.opens(start);
        role.closes(start + ms(200));
        assert_eq!(role.after_closing(start + ms(250), false), Next::Waits);
        assert_eq!(role.after_closing(start + ms(950), false), Next::Waits);
        assert_eq!(role.after_closing(start + ms(1000), false), Next::MenuBar);
    }

    #[test]
    fn opened_again_before_it_left_it_never_leaves() {
        let start = Instant::now();
        let mut role = Role::default();
        role.opens(start);
        role.closes(start + ms(3000));
        assert_eq!(role.after_closing(start + ms(3050), true), Next::Waits);
        assert!(!role.opens(start + ms(3100)), "it is a regular app still");
        assert_eq!(role.after_closing(start + ms(9000), false), Next::Stays);
        assert_eq!(role.policy(), REGULAR);
        // What still waited for the first closing doesn't shorten the second one's time.
        role.closes(start + ms(9000));
        assert_eq!(role.after_closing(start + ms(9050), true), Next::Waits);
        assert_eq!(role.after_closing(start + ms(9100), false), Next::MenuBar);
        assert!(role.opens(start + ms(9200)), "after that it becomes one again");
    }

    #[test]
    fn a_window_that_never_made_it_a_regular_app_changes_nothing_when_it_closes() {
        let mut role = Role::default();
        assert!(!role.closes(Instant::now()));
        assert_eq!(role.after_closing(Instant::now(), true), Next::Stays);
        assert_eq!(role.policy(), MENU_BAR);
    }
}
