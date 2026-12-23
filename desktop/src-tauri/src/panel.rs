//! The settings window: a normal window (title bar, in the taskbar while open, the app's icon) on
//! the primary monitor that shows the shared settings panel (`app/settings.html`, `ui/panel.js`).
//! It is made when asked for (the tray, launching the app again, a click on a companion whose
//! switch says so) and destroyed when closed, so its memory comes back; asking again while it is
//! open brings it to the front. A click on a companion opens it showing that companion
//! (`open_settings`).
//!
//! Its page has a runtime of its own that never runs (no drawing): it knows every companion, and
//! its membership is the cast (`crate::cast`). Turning a companion on or off there is
//! `set_on_screen`; every other change is a setting (`settings::store_set`). The page hears what
//! changes elsewhere over its channel (`PanelEvent`).

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use std::collections::BTreeMap;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::autostart::Autostart;
use crate::identity::Identity;
use crate::made::{asked_by_settings, on_disk, refused, Code, Listing, Now, Problem, Refused};
use crate::overlay::{Failed, Overlays, Shown};
use crate::save_as::SaveAs;
use crate::settings::Settings;
use crate::Parts;

pub const LABEL: &str = "settings";
const PAGE: &str = "app/settings.html";
/// Logical pixels: the panel's two columns and its companion list at full height (620), the
/// desktop row below it (macOS: and Where companions go as it is before the Accessibility
/// permission is given, only its row, 96 more). A longer card ("What it does") or a longer
/// Where companions go scrolls the page.
const WIDTH: f64 = 1040.0;
#[cfg(not(target_os = "macos"))]
const HEIGHT: f64 = 744.0;
#[cfg(target_os = "macos")]
const HEIGHT: f64 = 744.0 + 96.0;
const MIN_WIDTH: f64 = 760.0;
const MIN_HEIGHT: f64 = 520.0;
/// Free above the window where the screen allows it, so companions can stand on it: they show whole or
/// don't stand there (`World::ceiling`), and at the size they start with most need 40 to 60.
const ABOVE: f64 = 72.0;
/// The page's background, also shown while it loads (no white flash): the menu's frame in its
/// Blue colors (ui/theme.js), light or dark like the system.
const BACKGROUND_LIGHT: tauri::window::Color = tauri::window::Color(0xdc, 0xe7, 0xf2, 0xff);
const BACKGROUND_DARK: tauri::window::Color = tauri::window::Color(0x0a, 0x14, 0x20, 0xff);

/// Sent to the settings page over the channel it passed to `settings_attach`.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PanelEvent {
    /// Another page changed a setting.
    Stored { key: String, value: String },
    /// Who is on screen now.
    Cast(OnScreen),
    /// A made companion was saved, new or changed (`made::made_save`), or came back: its whole file.
    /// `rev`: the number of the change (`made.rs`).
    MadeSaved { id: String, rev: u64, text: String },
    /// A made companion was deleted.
    MadeRemoved { id: String, rev: u64 },
    /// The same for a draft (`drafts.rs`), with a number of the drafts' own.
    DraftSaved { id: String, rev: u64, text: String },
    DraftRemoved { id: String, rev: u64 },
    /// A companion stopped with an error on its overlay (`overlay::failed`).
    Failed(Failed),
    /// The window is about to close: the page sends what it hasn't sent yet, then answers with
    /// `settings_sent` and the same `ticket` (`app/closing.js`). It may stay open after all, so nothing
    /// ends here.
    Closing { ticket: u64 },
    /// Starting with the system was switched (from the tray).
    StartWithWindows { on: bool },
    /// The tray's Pause, or its Resume.
    Paused { on: bool },
    /// Show this companion's card (it was clicked).
    Show { id: String },
    /// Scroll to this part of the window and point it out (a companion's offer was clicked).
    Reveal { part: String },
    /// Tests only (`test_commands.rs`): Show me, as the companion's button does.
    TryShowMe { id: String, key: String },
    /// Tests only: what a person does in the window, done in its page.
    ByHand(Hand),
}

/// What a test does in the window as a person would (`test_commands.rs`, `app/by-hand.js`).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "does", rename_all = "camelCase")]
pub enum Hand {
    /// Drops a file with this name and these bytes on it.
    Drop { name: String, bytes: Vec<u8> },
    /// Clicks the control its page calls `on` (`data-focus`).
    Press { on: String },
    /// Types `text` into the field `into`, in place of what is there, and stays in it. Then the page is busy for
    /// `busy` ms, as on a slow computer.
    Type { into: String, text: String, busy: u32 },
    /// Looks at what it says: at once, or `drawn`: when its page draws its next picture. A window the system doesn't
    /// draw now answers that as soon as it can be seen again, with what it shows then.
    Look { drawn: bool },
}

/// Who is on screen since the change `rev` (`made.rs`: one count for all changes). The page takes a list
/// only when its number is higher than that of the one it has.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct OnScreen {
    pub rev: u64,
    pub companions: Vec<String>,
}

/// The parts of the window a click on a companion's offer opens it at (`overlay::Offer`).
#[cfg(target_os = "macos")]
const PARTS: &[&str] = &[crate::macos::accessibility::PART];
#[cfg(not(target_os = "macos"))]
const PARTS: &[&str] = &[];

/// What a companion whose click opens the settings says once at the app's first start (the
/// pixel font is small: keep it short).
pub const CLICK_HINT: &str = "Click me for settings";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PanelConfig {
    store: BTreeMap<String, String>,
    /// Who is on screen, as of the number of `made`.
    cast: Vec<String>,
    /// The made companions, each one's whole file (changes come as `MadeSaved` and `MadeRemoved`),
    /// and the files found at start that couldn't be used.
    made: Listing,
    made_problems: Vec<Problem>,
    /// The drawings somebody still works on (`drafts.rs`), in the same way.
    drafts: Listing,
    draft_problems: Vec<Problem>,
    /// Who stopped with an error in this run and wasn't tried again since (later ones come as `Failed`).
    failed: Vec<Failed>,
    /// Whether settings are saved in this run (`Settings::saves`). The page says so when they aren't.
    saves_settings: bool,
    /// The tray's Pause is on.
    paused: bool,
    start_with_windows: bool,
    /// Whose click opens the settings until it is switched (`desktop.clickOpens.<id>`): the
    /// companions of the first start.
    click_opens_by_default: &'static [&'static str],
    /// "Show over full-screen apps" until it is switched (`desktop.overFullScreen`), or none where
    /// this system has no such switch.
    over_full_screen_default: Option<bool>,
    /// Whether this system finds places inside apps, so the page shows "Where companions go"
    /// (Windows and macOS).
    places: bool,
    /// The taskbar is the Dock (macOS): its row is the Dock's icons, not a search box.
    dock: bool,
    /// Whether the Accessibility permission is given now (macOS: the row "Icons and text in
    /// apps"), or none where this system needs no permission for spots inside apps.
    accessibility: Option<bool>,
    /// The companion to show first (a click on it opened the window).
    show: Option<String>,
    /// The part to point out first (a click on a companion's offer opened the window).
    reveal: Option<String>,
    debug: bool,
}

/// The settings page's channel while the window is open, and the companion to show once it is.
#[derive(Default)]
pub struct Panel {
    state: Mutex<PanelState>,
}

#[derive(Default)]
struct PanelState {
    events: Option<Channel<PanelEvent>>,
    /// Asked for before the page was ready: it gets them when it attaches.
    show: Option<String>,
    reveal: Option<String>,
    /// The window waits for the page's answer to this `Closing`.
    closing: Option<u64>,
    /// It stayed open once because its page had something to say first (`keeps`).
    stayed: bool,
    /// The last ticket given. It goes on over every window, so an old answer never meets a new one.
    tickets: u64,
    /// The window is going, and nothing stops it any more.
    going: bool,
    /// It was asked for since: it opens again once it is gone.
    again: bool,
    /// Quit was asked for: the app is gone by then, and nothing keeps it from that any more (`quit_by`).
    quits: Option<Instant>,
}

/// What becomes of the window when it is asked to close (`Panel::ask_to_close`).
#[derive(Debug, PartialEq, Eq)]
enum Close {
    /// No page to wait for.
    Now,
    /// The page was asked, with this ticket.
    Asked(u64),
    /// The page was asked before and hasn't answered yet.
    Waiting,
}

impl Panel {
    fn lock(&self) -> std::sync::MutexGuard<'_, PanelState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn send(&self, event: PanelEvent) {
        if let Some(events) = self.lock().events.as_ref() {
            let _ = events.send(event);
        }
    }

    /// The same for a test, which has to know that there is a page.
    fn by_test(&self, event: PanelEvent) -> Result<(), String> {
        if self.lock().events.is_none() {
            return Err("the settings window's page is not ready".into());
        }
        self.send(event);
        Ok(())
    }

    /// Show the companion `id`: now if the page is ready, else when it attaches.
    fn show(&self, id: &str) {
        let mut st = self.lock();
        match st.events.as_ref() {
            Some(events) => {
                let _ = events.send(PanelEvent::Show { id: id.to_string() });
            }
            None => st.show = Some(id.to_string()),
        }
    }

    /// Point out the part `part`: now if the page is ready, else when it attaches.
    fn reveal(&self, part: &str) {
        let mut st = self.lock();
        match st.events.as_ref() {
            Some(events) => {
                let _ = events.send(PanelEvent::Reveal { part: part.to_string() });
            }
            None => st.reveal = Some(part.to_string()),
        }
    }

    /// A setting changed on the page `from`.
    pub fn stored(&self, from: &str, key: &str, value: &str) {
        if from != LABEL {
            self.send(PanelEvent::Stored { key: key.to_string(), value: value.to_string() });
        }
    }

    /// The app itself changed a setting the page shows (the list of apps companions have been in).
    pub fn changed(&self, key: &str, value: &str) {
        self.send(PanelEvent::Stored { key: key.to_string(), value: value.to_string() });
    }

    pub fn autostart(&self, on: bool) {
        self.send(PanelEvent::StartWithWindows { on });
    }

    /// A companion stopped with an error on its overlay.
    pub fn failed(&self, who: Failed) {
        self.send(PanelEvent::Failed(who));
    }

    /// The tray's Pause was switched.
    pub fn paused(&self, on: bool) {
        self.send(PanelEvent::Paused { on });
    }

    /// A made companion was saved: its whole file.
    pub fn made_saved(&self, id: &str, rev: u64, text: &str) {
        self.send(PanelEvent::MadeSaved { id: id.to_string(), rev, text: text.to_string() });
    }

    pub fn made_removed(&self, id: &str, rev: u64) {
        self.send(PanelEvent::MadeRemoved { id: id.to_string(), rev });
    }

    /// A draft was saved: its whole file.
    pub fn draft_saved(&self, id: &str, rev: u64, text: &str) {
        self.send(PanelEvent::DraftSaved { id: id.to_string(), rev, text: text.to_string() });
    }

    pub fn draft_removed(&self, id: &str, rev: u64) {
        self.send(PanelEvent::DraftRemoved { id: id.to_string(), rev });
    }

    /// The window should close: asks the page to send what still waits there.
    fn ask_to_close(&self) -> Close {
        let mut st = self.lock();
        if st.closing.is_some() {
            return Close::Waiting;
        }
        let ticket = st.tickets + 1;
        if !st.events.as_ref().is_some_and(|events| events.send(PanelEvent::Closing { ticket }).is_ok()) {
            st.goes();
            return Close::Now;
        }
        st.tickets = ticket;
        st.closing = Some(ticket);
        Close::Asked(ticket)
    }

    /// The app should quit: asks the page the same way. Asked twice, it waits for nothing any more.
    fn ask_to_quit(&self) -> Close {
        let mut st = self.lock();
        let now = Instant::now();
        if st.quits.is_some() {
            st.quits = Some(now);
            st.goes();
            return Close::Now;
        }
        st.quits = Some(now + QUIT_WAIT);
        drop(st);
        self.ask_to_close()
    }

    /// How long whatever is still being written may take when the app ends (`save_all`): the rest of QUIT_WAIT,
    /// all of it when nobody asked to quit (the session ends, an update starts), and always a MOMENT, which is
    /// enough on a disk that works.
    pub fn quit_by(&self) -> Instant {
        let now = Instant::now();
        self.lock().quits.unwrap_or(now + QUIT_WAIT).max(now + MOMENT)
    }

    /// Whether the window goes now that the page answered `ticket`, or had its time: once for a
    /// ticket, and not when the window was asked for again meanwhile.
    fn may_go(&self, ticket: u64) -> bool {
        let mut st = self.lock();
        if st.closing != Some(ticket) {
            return false;
        }
        st.goes();
        true
    }

    /// The page answered `ticket` with something to say first, so the window stays open: true, but only
    /// the first time. The next time it is closed it goes, whatever its page answers, unless everything was
    /// saved in between (`all_saved`), and so it does when the app quits.
    fn keeps(&self, ticket: u64) -> bool {
        let mut st = self.lock();
        if st.quits.is_some() || st.stayed || st.closing != Some(ticket) {
            return false;
        }
        st.closing = None;
        st.stayed = true;
        true
    }

    /// Whether the window that stayed open for `ticket` still has that to say, when it is about to come to the front
    /// for it (`say_first`): not once it is gone or going, even if there is a new one, nor when it was asked to close
    /// again, everything is saved, or the app quits.
    fn still_says(&self, ticket: u64) -> bool {
        let st = self.lock();
        st.stayed && st.tickets == ticket && st.closing.is_none() && !st.going && st.quits.is_none()
    }

    /// The page of a window that stayed open says that nothing is unsaved there any more, with the ticket it
    /// stayed for: what it has to say the next time is new, and keeps the window once again.
    fn all_saved(&self, ticket: u64) {
        let mut st = self.lock();
        if st.closing.is_none() && st.tickets == ticket {
            st.stayed = false;
        }
    }

    /// Asked for again while it was about to close: true when it stays, false when it is too late for
    /// that and it opens again once it is gone, or when the app quits.
    fn stays(&self) -> bool {
        let mut st = self.lock();
        if st.quits.is_some() {
            return false;
        }
        st.closing = None;
        st.again = st.going;
        !st.going
    }

    /// A page hears from now on what the settings window is told, and gets what it was to show first. None for one whose
    /// window is on its way out: that is for the next one.
    fn attached(&self, events: Channel<PanelEvent>) -> Option<(Option<String>, Option<String>)> {
        let mut st = self.lock();
        if st.going {
            return None;
        }
        st.events = Some(events);
        Some((st.show.take(), st.reveal.take()))
    }

    /// Whether a new window waits for this one to be gone.
    fn opens_again(&self) -> bool {
        self.lock().again
    }

    /// It is gone. True when it was asked for meanwhile; the new one shows what was asked for.
    fn closed(&self) -> bool {
        let mut st = self.lock();
        let old = std::mem::take(&mut *st);
        st.tickets = old.tickets;
        st.quits = old.quits;
        if old.again {
            st.show = old.show;
            st.reveal = old.reveal;
        }
        old.again
    }

    /// A page that is there, for tests: what it hears, in order.
    #[cfg(test)]
    pub(crate) fn listen(&self) -> std::sync::Arc<Mutex<Vec<serde_json::Value>>> {
        let heard = std::sync::Arc::new(Mutex::new(Vec::new()));
        let into = std::sync::Arc::clone(&heard);
        self.lock().events = Some(Channel::new(move |body| {
            if let tauri::ipc::InvokeResponseBody::Json(text) = body {
                into.lock().unwrap().push(serde_json::from_str(&text).unwrap());
            }
            Ok(())
        }));
        heard
    }
}

impl PanelState {
    /// The window goes, and its page with it: what is to be shown from now on is for the next one.
    fn goes(&mut self) {
        self.closing = None;
        self.going = true;
        self.events = None;
    }
}

/// Opens the settings window, or brings it to the front when it is open. From any thread.
pub fn open(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        // Opened a second time while an update took the place of a version that didn't start properly
        // (`updater::repair`): this copy only ends, and has no settings to show.
        if handle.try_state::<Settings>().is_none() {
            return;
        }
        // macOS: the app in front now gets the keyboard back when the window closes.
        #[cfg(target_os = "macos")]
        crate::macos::settings_opening();
        if let Some(window) = handle.get_webview_window(LABEL) {
            let panel = handle.state::<Panel>();
            if panel.stays() {
                let _ = come_forward(&handle, &window);
            } else if panel.opens_again() {
                crate::take_down::at_once(&window);
            }
            return;
        }
        if let Err(e) = build(&handle) {
            handle.state::<Overlays>().logger()(serde_json::json!({ "kind": "error", "message": format!("the settings window did not open: {e}") }));
        }
    });
}

/// Shows the window in front with the keyboard, as the person who asked for it expects; in a test on a
/// computer in use (`Overlays::stays_behind`) behind everything instead.
fn come_forward(app: &AppHandle, window: &WebviewWindow) -> tauri::Result<()> {
    if app.state::<Overlays>().stays_behind() {
        crate::overlay::show_behind(window);
        return Ok(());
    }
    window.unminimize()?;
    window.show()?;
    window.set_focus()?;
    // macOS: a window comes in front of another app's only with its own app, and whether that becomes the active one
    // is up to the system (macOS 14). In front it is all the same.
    #[cfg(target_os = "macos")]
    crate::overlay::show_in_front(window);
    Ok(())
}

/// The page of the closing window has something to say first (`Panel::keeps`), and now it is where that can be read:
/// it can be closed from the taskbar, while it's minimized or other windows are over it. Never with the keyboard:
/// whoever closed it may be typing somewhere else by now. From any thread.
fn say_first(app: &AppHandle, ticket: u64) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let overlays = handle.state::<Overlays>();
        let window = handle.get_webview_window(LABEL).filter(|_| handle.state::<Panel>().still_says(ticket));
        overlays.logger()(serde_json::json!({ "kind": "panel", "says_first": ticket, "raised": window.is_some() }));
        match window {
            Some(window) if overlays.stays_behind() => crate::overlay::show_behind(&window),
            Some(window) => overlays.raise_quietly(&window),
            None => {}
        }
    });
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    // Made at the size it keeps: on macOS a change of size waits for the event loop, so
    // `place_on_primary` would still measure the window as it was, and put it too high.
    let (width, height) = app.primary_monitor().ok().flatten().map_or((WIDTH, HEIGHT), |monitor| size_on(&monitor));
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App(PAGE.into()))
        .title(app.state::<Identity>().name())
        .inner_size(width, height)
        .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
        .background_color(BACKGROUND_LIGHT)
        .additional_browser_args(crate::BROWSER_ARGS)
        // Files dropped here are the page's (`app/drops.js`): Tauri would keep them from it.
        .disable_drag_drop_handler()
        .visible(false);
    // macOS: Tauri's usual title bar lays the page under it, so the page would be the title bar's
    // height short (the desktop row at the bottom cut off). This one has the page below it, in
    // the window's background, with the title in the system's letters for it.
    #[cfg(target_os = "macos")]
    let builder = builder.title_bar_style(tauri::TitleBarStyle::Transparent);
    let window = builder.build()?;
    // Dark like the system: the window can tell once it's made (it isn't shown yet).
    if matches!(window.theme(), Ok(tauri::Theme::Dark)) {
        let _ = window.set_background_color(Some(BACKGROUND_DARK));
    }
    let closing = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            // It never goes by itself, not even with nothing to wait for: `gone` takes it down.
            api.prevent_close();
            if !waits_for_page(&closing) {
                gone(&closing);
            }
        }
        if let WindowEvent::Destroyed = event {
            let again = closing.state::<Panel>().closed();
            closing.state::<SaveAs>().settings_closed();
            closing.state::<Overlays>().logger()(serde_json::json!({ "kind": "panel", "closed": true }));
            if again {
                // From another thread, so it is built after this event and not in the middle of it.
                let app = closing.clone();
                tauri::async_runtime::spawn(async move { open(&app) });
            }
        }
    });
    place_on_primary(app, &window);
    come_forward(app, &window)?;
    // Which window it is, for the debug log: it can stand in the companions' world like any other.
    app.state::<Overlays>().logger()(serde_json::json!({ "kind": "panel", "window": crate::overlay::world_name(&window) }));
    Ok(())
}

/// The longest the closing window waits for its page. It answers in a moment, but on a slow computer it can be busy
/// for a second or two after it opened, and what was typed there would be lost.
const CLOSE_WAIT: Duration = Duration::from_secs(3);
/// The longest that Quit takes, counted from when it is asked for: the page's answer, a made companion or draft whose
/// change is still running and the settings share it. The last MOMENT of the four seconds is for the app's end
/// (Windows gives an app five when its session ends).
const QUIT_WAIT: Duration = Duration::from_millis(3800);
const MOMENT: Duration = Duration::from_millis(200);

/// The window was asked to close. True when it has to wait: its page may still have changes to send,
/// since a change waits for the one before it (`app/store.js`, `app/made-host.js`), or something typed
/// that isn't saved yet. It then goes when the page answers (`settings_sent`; the page can keep it
/// once), or after CLOSE_WAIT without an answer: the limit is kept here, so a page that hangs can't
/// keep the window.
fn waits_for_page(app: &AppHandle) -> bool {
    waits(app, app.state::<Panel>().ask_to_close())
}

/// Quit was asked for (`tray::quit_app`). True when it waits for the page of the open window, in the same way
/// and no longer; the page can't keep it. The app then quits by itself (`go`). What it takes to save the rest
/// comes after that (`quit_by`).
pub fn quit_waits(app: &AppHandle) -> bool {
    waits(app, app.state::<Panel>().ask_to_quit())
}

fn waits(app: &AppHandle, close: Close) -> bool {
    match close {
        Close::Now => false,
        Close::Waiting => true,
        Close::Asked(ticket) => {
            let later = app.clone();
            let limit = std::thread::Builder::new().name("companions-closing".into()).spawn(move || {
                std::thread::sleep(CLOSE_WAIT);
                go(&later, ticket);
            });
            // Without the limit it doesn't wait at all.
            limit.is_ok() || !app.state::<Panel>().may_go(ticket)
        }
    }
}

/// The window goes, if it is still waiting on `ticket`, or the whole app when it is about to quit. From any
/// thread.
fn go(app: &AppHandle, ticket: u64) {
    let panel = app.state::<Panel>();
    if !panel.may_go(ticket) {
        return;
    }
    if panel.lock().quits.is_some() {
        // Gone from the screen at once: what is typed from now on would be lost.
        if let Some(window) = app.get_webview_window(LABEL) {
            let _ = window.hide();
        }
        crate::tray::quit_now(app);
        return;
    }
    gone(app);
}

/// The window goes from the screen now, and is taken down (`WindowEvent::Destroyed`). From any thread.
fn gone(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window(LABEL) {
            crate::take_down::take_down(window);
            // macOS: the app you were in gets the keyboard back.
            #[cfg(target_os = "macos")]
            crate::macos::settings_closed();
        }
    });
}

/// Centered on the primary monitor's work area, but with room for companions above it (`ABOVE`), and no
/// bigger than the area. Moving onto a monitor at another scale makes Windows resize the window, so it
/// gets its size again there and the second pass places the final one.
fn place_on_primary(app: &AppHandle, window: &WebviewWindow) {
    let Ok(Some(monitor)) = app.primary_monitor() else { return };
    let work = *monitor.work_area();
    let scale = monitor.scale_factor();
    let (w, h) = size_on(&monitor);
    let _ = window.set_size(tauri::LogicalSize::new(w, h));
    for _ in 0..2 {
        let Ok(outer) = window.outer_size() else { return };
        let x = work.position.x + (work.size.width as i32 - outer.width as i32) / 2;
        let y = work.position.y + room_above(work.size.height as i32 - outer.height as i32, scale);
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
}

/// The page's size on this monitor, in logical pixels.
fn size_on(monitor: &tauri::Monitor) -> (f64, f64) {
    let (area, scale) = (monitor.work_area().size, monitor.scale_factor());
    size_in(f64::from(area.width) / scale, f64::from(area.height) / scale)
}

/// The page's size in a work area (all in logical pixels). 48: the title bar and a little space around.
fn size_in(width: f64, height: f64) -> (f64, f64) {
    let most = height - 48.0;
    (WIDTH.min(width - 16.0), HEIGHT.min(most).min((most - ABOVE).max(MIN_HEIGHT)))
}

/// How much of the `spare` height goes above the window: half, or what companions need.
fn room_above(spare: i32, scale: f64) -> i32 {
    let spare = spare.max(0);
    (spare / 2).max((ABOVE * scale).ceil() as i32).min(spare)
}

// ---------- commands (the settings page calls these) ----------

pub(crate) fn check(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == LABEL {
        Ok(())
    } else {
        Err(format!("{} is not the settings window", window.label()))
    }
}

/// Opens the settings window showing the companion `id`, or brings it to the front showing it.
pub fn open_showing(app: &AppHandle, id: &str) {
    app.state::<Panel>().show(id);
    open(app);
}

/// Opens the settings window at the part `part`, or brings it to the front there.
fn open_revealing(app: &AppHandle, part: &str) {
    app.state::<Panel>().reveal(part);
    open(app);
}

/// Tests only (`test_commands.rs`): the open window's page asks for a Show me as its button does.
pub fn try_show_me(app: &AppHandle, id: &str, key: &str) -> Result<(), String> {
    app.state::<Panel>().by_test(PanelEvent::TryShowMe { id: id.to_string(), key: key.to_string() })
}

/// Tests only: the open window's page does this as a person's mouse and keyboard would, and logs whether it could.
pub fn by_hand(app: &AppHandle, hand: Hand) -> Result<(), String> {
    app.state::<Panel>().by_test(PanelEvent::ByHand(hand))
}

/// The page is ready: every setting, who is on screen and whether the app starts with the system.
/// The channel is in place before any of them is read, so nothing changed meanwhile is missed.
/// The made companions come along, and none comes or goes meanwhile: everyone on screen is known. The
/// drafts are read after that, so neither waits for the other.
#[tauri::command]
pub async fn settings_attach(
    window: WebviewWindow,
    panel: tauri::State<'_, Panel>,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    autostart: tauri::State<'_, Autostart>,
    made: tauri::State<'_, crate::made::Made>,
    drafts: tauri::State<'_, crate::drafts::Drafts>,
    events: Channel<PanelEvent>,
) -> Result<PanelConfig, String> {
    check(&window)?;
    let mut config = {
        let _still = made.hold();
        let (show, reveal) = panel.attached(events).ok_or("this window is closing")?;
        PanelConfig {
            store: settings.values(),
            cast: overlays.cast(),
            made: made.whole(),
            made_problems: made.problems(),
            drafts: Listing::default(),
            draft_problems: Vec::new(),
            failed: overlays.failures(),
            saves_settings: settings.saves(),
            paused: overlays.is_paused(),
            start_with_windows: autostart.is_on(),
            click_opens_by_default: crate::cast::DEFAULT_CAST,
            over_full_screen_default: crate::overlay::OVER_FULL_SCREEN_DEFAULT,
            places: cfg!(any(windows, target_os = "macos")),
            dock: cfg!(target_os = "macos"),
            #[cfg(target_os = "macos")]
            accessibility: Some(crate::system::trusted()),
            #[cfg(not(target_os = "macos"))]
            accessibility: None,
            show,
            reveal,
            debug: overlays.logging(),
        }
    };
    config.drafts = drafts.whole();
    config.draft_problems = drafts.problems();
    overlays.logger()(serde_json::json!({
        "kind": "panel", "cast": config.cast, "settings": config.store.len(), "autostart": autostart.describe(), "show": config.show,
        "reveal": config.reveal, "accessibility": config.accessibility,
    }));
    Ok(config)
}

/// A companion turned on or off in the settings, or on again after it stopped with an error. Answers
/// with who is on screen now (also when nothing changed), once that is saved in the file too. With the
/// code `list-not-saved` the screen has changed all the same, and the refusal's `now` says who is on it,
/// but at the next start it may be as it was before; the settings try again.
#[tauri::command]
pub async fn set_on_screen(window: WebviewWindow, id: String, on: bool) -> Result<OnScreen, Refused> {
    // Off the threads the pages' commands share: saving waits for the disk.
    on_disk(asked_by_settings(&window)?, move |parts| switch(parts, &id, on)).await
}

/// Turns the companion `id` on or off (`set_on_screen`).
pub(crate) fn switch(parts: &Parts<'_>, id: &str, on: bool) -> Result<OnScreen, Refused> {
    // No made companion comes or goes meanwhile: nobody who was just deleted appears, and every
    // overlay knows a new one before it is told to show it.
    let _still = parts.made.hold();
    if !parts.is_companion(id) {
        return Err(refused(Code::NotFound, format!("{id} is not a companion")));
    }
    put_on_screen(parts, id, on, None)
}

/// Puts `id` on screen or takes it off, tells the settings window who is on screen now, and saves
/// that at once. `place` is where in the saved list it comes back (none: where it is, or at the end).
/// The caller holds `Made::hold`. Refused with `list-not-saved` when it couldn't be saved; the settings
/// try again.
pub(crate) fn put_on_screen(parts: &Parts<'_>, id: &str, on: bool, place: Option<usize>) -> Result<OnScreen, Refused> {
    let Parts { settings, overlays, panel, made, .. } = parts;
    let mut stored = Ok(false);
    let mut now = OnScreen::default();
    overlays.set_on_screen(id, on, |companions| {
        let mut before = settings.get(crate::cast::SAVED_KEY);
        if let Some(place) = place {
            before = Some(crate::cast::saved_with(before.as_deref(), id, place));
        }
        let removed = (!on).then_some(id);
        let list = crate::cast::saved_after(before.as_deref(), companions, removed, |x| parts.is_companion(x));
        stored = settings.set(crate::cast::SAVED_KEY, &list);
        now = OnScreen { rev: made.next_rev(), companions: companions.to_vec() };
        panel.send(PanelEvent::Cast(now.clone()));
    });
    let saved = stored.map_err(|e| e.to_string()).and_then(|_| settings.flush().map_err(|e| e.to_string()));
    match saved {
        Ok(()) => Ok(now),
        Err(e) => Err(Refused { now: Some(Now::Screen(now)), ..refused(Code::ListNotSaved, format!("who is on screen could not be saved: {e}")) }),
    }
}

/// Where `id` is in the saved list of who is on screen, if it is in there.
pub(crate) fn place_on_screen(parts: &Parts<'_>, id: &str) -> Option<usize> {
    crate::cast::place(parts.settings.get(crate::cast::SAVED_KEY).as_deref(), id)
}

/// The page's answer to `Closing`: everything it had to send is in the app, and the window goes. With
/// `stay` something of it isn't: the window stays open, once, and comes to the front (without the keyboard),
/// where its page says what (`say_first`). Once nothing is unsaved there any more, the page answers the same ticket again
/// without `stay` (`Panel::all_saved`).
#[tauri::command]
pub async fn settings_sent(window: WebviewWindow, panel: tauri::State<'_, Panel>, ticket: u64, stay: bool) -> Result<(), String> {
    check(&window)?;
    if !stay {
        panel.all_saved(ticket);
    }
    if stay && panel.keeps(ticket) {
        say_first(window.app_handle(), ticket);
    } else {
        go(window.app_handle(), ticket);
    }
    Ok(())
}

/// A click on a companion whose switch says so (an overlay's page): the settings window opens, or
/// comes to the front, showing that companion. A click on a companion's offer (`overlay::Offer`)
/// opens it at the offer's `part` instead.
#[tauri::command]
pub async fn open_settings(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    id: String,
    part: Option<String>,
) -> Result<(), String> {
    if !overlays.is_overlay(window.label()) {
        return Err(format!("{} is not an overlay", window.label()));
    }
    if !crate::is_companion(window.app_handle(), &id) {
        return Err(format!("{id} is not a companion"));
    }
    if let Some(part) = part.as_deref().filter(|p| !PARTS.contains(p)) {
        return Err(format!("{part} is not a part of the settings window"));
    }
    overlays.logger()(serde_json::json!({ "kind": "panel", "open": "click", "show": id, "part": part, "overlay": window.label() }));
    match part {
        Some(part) => open_revealing(window.app_handle(), &part),
        None => open_showing(window.app_handle(), &id),
    }
    Ok(())
}

/// The longest a Show me is waited for: a page that never answers (it was reloaded, its monitor
/// went away) counts as not played after this.
const SHOW_ME_WAIT: std::time::Duration = std::time::Duration::from_secs(6 * 60);

/// Show me (the menu's button): the companion `id` does `key` now (`runtime/showme.js`), with the
/// partner `with` if it needs one, on the overlay that has it, or visiting the primary monitor
/// (`Overlays::show_me`). Resolves once it is over: whether it played, and the reason why not.
/// The settings window's own runtime never runs, so it plays on an overlay.
#[tauri::command]
pub async fn show_me(window: WebviewWindow, overlays: tauri::State<'_, Overlays>, id: String, key: String, with: Option<String>) -> Result<Shown, String> {
    check(&window)?;
    for who in std::iter::once(&id).chain(with.as_ref()) {
        if !crate::is_companion(window.app_handle(), who) {
            return Err(format!("{who} is not a companion"));
        }
    }
    if key.is_empty() || key.len() > 64 || key.chars().any(char::is_control) {
        return Err("not a Show me".into());
    }
    let answer = overlays.show_me(&id, &key, with.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || answer.recv_timeout(SHOW_ME_WAIT).unwrap_or_default())
        .await
        .map_err(|e| e.to_string())
}

/// The settings window's switch: returns whether the app starts with the system now.
#[tauri::command]
pub async fn set_start_with_windows(window: WebviewWindow, on: bool) -> Result<bool, String> {
    check(&window)?;
    crate::tray::set_autostart(window.app_handle(), on)
}

/// The menu's row "Source code": the page where the code is (the bundle's homepage in tauri.conf.json), in the person's
/// browser. The page can't say another address. `COMPANIONS_DEBUG_SOURCE=0` keeps the browser closed (tests on a
/// computer in use, where it would come to the front).
#[tauri::command]
pub async fn open_source(window: WebviewWindow, overlays: tauri::State<'_, Overlays>) -> Result<(), String> {
    check(&window)?;
    let page = window.app_handle().config().bundle.homepage.clone().ok_or("tauri.conf.json has no homepage")?;
    let stays_closed = std::env::var("COMPANIONS_DEBUG_SOURCE").is_ok_and(|v| v.trim() == "0");
    let opened = match stays_closed {
        true => Ok(()),
        false => {
            let address = page.clone();
            tauri::async_runtime::spawn_blocking(move || crate::system::open_page(&address)).await.map_err(|e| e.to_string())?
        }
    };
    overlays.logger()(serde_json::json!({ "kind": "panel", "source": page, "opened": opened.is_ok() && !stays_closed, "error": opened.as_ref().err() }));
    opened
}

/// The icon of an app in the list of apps companions have been in (`places::SEEN`), `size`
/// pixels square (16 to 64), as RGBA bytes row by row from the top. Only apps in that list: the
/// page names the app, the app knows its file.
#[tauri::command]
pub async fn app_icon(window: WebviewWindow, settings: tauri::State<'_, Settings>, app: String, size: u32) -> Result<tauri::ipc::Response, String> {
    check(&window)?;
    let key = crate::system::app_key(&app);
    let list = crate::places::seen_list(settings.get(crate::places::SEEN).as_deref());
    let file = list.into_iter().find(|e| crate::system::app_key(&e.app) == key).map(|e| e.file).unwrap_or_default();
    if file.is_empty() {
        return Err(format!("no file known for {app}"));
    }
    let size = size.clamp(16, 64);
    crate::system::app_icon(&file, size).map(tauri::ipc::Response::new).ok_or_else(|| format!("no icon for {app}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_closing_window_waits_for_its_page_and_goes_once() {
        let panel = Panel::default();
        assert_eq!(panel.ask_to_close(), Close::Now, "no page yet: nothing to wait for");
        assert!(!panel.closed());
        let heard = panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert_eq!(panel.ask_to_close(), Close::Waiting, "a second click asks no second time");
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "closing", "ticket": 1 })]);
        assert!(!panel.may_go(7), "not its ticket");
        assert!(panel.may_go(1), "the page answered");
        assert!(!panel.may_go(1), "its time is over too, but the window went already");
    }

    #[test]
    fn a_window_asked_for_again_stays_and_old_answers_close_nothing() {
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert!(panel.stays());
        assert!(!panel.may_go(1));
        // Closed again: a new ticket, and the old answer or limit doesn't cut its wait short.
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        assert!(!panel.may_go(1));
        assert!(panel.may_go(2));
        // The same over two windows.
        assert!(!panel.closed(), "nobody asked for it again");
        assert_eq!(panel.ask_to_close(), Close::Now, "the page went with its window");
        panel.closed();
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(3));
    }

    #[test]
    fn a_page_with_something_to_say_keeps_its_window_once() {
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert!(!panel.keeps(7), "not its ticket");
        assert!(panel.keeps(1));
        assert!(!panel.may_go(1), "its time is over later, and that closes nothing any more");
        // Closed again: it goes, whatever the page answers.
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        assert!(!panel.keeps(2));
        assert!(panel.may_go(2));
        assert!(!panel.keeps(2), "too late");
        panel.closed();
        // The next window can say something again.
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(3));
        assert!(panel.keeps(3));
    }

    #[test]
    fn a_window_that_stayed_comes_to_the_front_only_while_that_still_counts() {
        let stayed = || {
            let panel = Panel::default();
            panel.listen();
            assert_eq!(panel.ask_to_close(), Close::Asked(1));
            assert!(!panel.still_says(1), "nothing was said yet");
            assert!(panel.keeps(1));
            assert!(panel.still_says(1));
            panel
        };
        // Asked for from the tray meanwhile, it is the same window.
        let panel = stayed();
        assert!(panel.stays());
        assert!(panel.still_says(1));
        // Closed meanwhile, and opened again: that one has nothing to say.
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        assert!(!panel.still_says(1), "its page was asked again");
        assert!(panel.may_go(2));
        assert!(!panel.still_says(1) && !panel.still_says(2), "it goes");
        panel.closed();
        assert!(!panel.still_says(1) && !panel.still_says(2), "it is gone");
        panel.listen();
        assert!(!panel.still_says(1) && !panel.still_says(2), "a new one");
        // Quitting meanwhile.
        let panel = stayed();
        assert_eq!(panel.ask_to_quit(), Close::Asked(2));
        assert!(!panel.still_says(1));
        // Everything was saved meanwhile.
        let panel = stayed();
        panel.all_saved(1);
        assert!(!panel.still_says(1));
    }

    #[test]
    fn once_everything_was_saved_the_page_can_keep_its_window_again() {
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert!(panel.keeps(1));
        panel.all_saved(1);
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        panel.all_saved(1);
        assert!(panel.keeps(2), "what it has to say now is new");
        // What it said late, or while the window closes, changes nothing.
        panel.all_saved(1);
        assert_eq!(panel.ask_to_close(), Close::Asked(3));
        panel.all_saved(3);
        assert!(!panel.keeps(3), "closed twice in a row it goes");
        assert!(panel.may_go(3));
    }

    #[test]
    fn quitting_gives_the_page_the_same_moment_and_nothing_keeps_it() {
        assert_eq!(Panel::default().ask_to_quit(), Close::Now, "no page: nothing to wait for");
        let panel = Panel::default();
        let heard = panel.listen();
        assert_eq!(panel.ask_to_quit(), Close::Asked(1));
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "closing", "ticket": 1 })]);
        assert!(!panel.keeps(1), "whatever its page has to say");
        assert!(!panel.stays(), "and when somebody asks for the window");
        assert!(panel.may_go(1));
        assert!(panel.lock().quits.is_some(), "it is the app that goes");
    }

    #[test]
    fn asked_twice_to_quit_it_waits_no_longer() {
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_quit(), Close::Asked(1));
        assert_eq!(panel.ask_to_quit(), Close::Now);
        assert!(!panel.may_go(1), "the answer to the first comes too late");
    }

    #[test]
    fn asked_to_quit_while_the_window_closes_it_waits_for_that() {
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert_eq!(panel.ask_to_quit(), Close::Waiting);
        assert!(!panel.keeps(1));
        assert!(panel.may_go(1) && panel.lock().quits.is_some());
    }

    #[test]
    fn quitting_has_one_end_for_everything_and_asked_twice_it_is_now() {
        let moment = |by: Instant| by <= Instant::now() + MOMENT;
        let panel = Panel::default();
        panel.listen();
        assert!(!moment(panel.quit_by()), "the app ends without anybody asking: there is time to save");
        let before = Instant::now();
        assert_eq!(panel.ask_to_quit(), Close::Asked(1));
        let by = panel.quit_by();
        assert!(by >= before + QUIT_WAIT && by <= Instant::now() + QUIT_WAIT);
        assert!(by > before + CLOSE_WAIT + MOMENT, "a page that never answers leaves time to save");
        std::thread::sleep(Duration::from_millis(5));
        assert!(panel.may_go(1));
        assert_eq!(panel.quit_by(), by, "counted from when it was asked for, not from the page's answer");
        assert!(!panel.closed());
        assert_eq!(panel.quit_by(), by, "nor from when the window was gone");
        assert_eq!(panel.ask_to_quit(), Close::Now);
        assert!(moment(panel.quit_by()));
        assert!(panel.quit_by() > Instant::now(), "a disk that works still gets to save");
    }

    #[test]
    fn a_page_that_comes_while_its_window_goes_takes_nothing_from_the_next_one() {
        let (panel, nobody) = (Panel::default(), || Channel::new(|_| Ok(())));
        assert_eq!(panel.ask_to_close(), Close::Now, "closed before its page was ready");
        panel.lock().goes();
        assert!(!panel.stays(), "asked for again, with a companion to show");
        panel.lock().show = Some("bit".into());
        assert_eq!(panel.attached(nobody()), None);
        assert!(panel.lock().events.is_none(), "nobody waits for its answer");
        assert!(panel.closed(), "the next one opens");
        assert_eq!(panel.attached(nobody()), Some((Some("bit".into()), None)));
    }

    #[test]
    fn a_window_asked_for_while_it_goes_opens_again_with_what_was_asked_for() {
        // Its page answered, or there was none: either way it can't be kept any more.
        for with_page in [true, false] {
            let panel = Panel::default();
            if with_page {
                panel.listen();
                assert_eq!(panel.ask_to_close(), Close::Asked(1));
                assert!(panel.may_go(1));
            } else {
                assert_eq!(panel.ask_to_close(), Close::Now);
            }
            assert!(!panel.opens_again(), "nobody waits for it to be gone");
            panel.show("bit");
            assert!(!panel.stays(), "too late");
            assert!(panel.opens_again(), "somebody does now, so it goes at once");
            assert!(panel.closed(), "so it opens again");
            assert!(!panel.opens_again());
            assert_eq!(panel.lock().show.as_deref(), Some("bit"));
            assert!(panel.stays(), "and the new one is a window like any other");
            assert!(!panel.closed());
            assert_eq!(panel.lock().show, None);
        }
    }

    #[test]
    fn the_page_hears_of_the_trays_pause() {
        let panel = Panel::default();
        panel.paused(true);
        let heard = panel.listen();
        panel.paused(false);
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "paused", "on": false })], "and gets how it is when it attaches");
    }

    #[test]
    fn a_page_that_is_there_does_what_a_test_asks() {
        let panel = Panel::default();
        assert!(panel.by_test(PanelEvent::ByHand(Hand::Look { drawn: false })).is_err(), "no page yet");
        let heard = panel.listen();
        for hand in [
            Hand::Drop { name: "Nova.png".into(), bytes: vec![137, 80] },
            Hand::Press { on: "made:delete".into() },
            Hand::Type { into: "made:name".into(), text: "Ada".into(), busy: 0 },
            Hand::Look { drawn: true },
        ] {
            panel.by_test(PanelEvent::ByHand(hand)).unwrap();
        }
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "byHand", "does": "drop", "name": "Nova.png", "bytes": [137, 80] }),
            json!({ "type": "byHand", "does": "press", "on": "made:delete" }),
            json!({ "type": "byHand", "does": "type", "into": "made:name", "text": "Ada", "busy": 0 }),
            json!({ "type": "byHand", "does": "look", "drawn": true }),
        ]);
    }

    #[test]
    fn the_page_hears_of_made_companions_and_who_is_on_screen() {
        let panel = Panel::default();
        let heard = panel.listen();
        panel.made_saved("my-aaaaaaaaaaaa", 3, r#"{"a":1}"#);
        panel.made_removed("my-aaaaaaaaaaaa", 4);
        panel.send(PanelEvent::Cast(OnScreen { rev: 5, companions: vec!["bit".into()] }));
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "madeSaved", "id": "my-aaaaaaaaaaaa", "rev": 3, "text": r#"{"a":1}"# }),
            json!({ "type": "madeRemoved", "id": "my-aaaaaaaaaaaa", "rev": 4 }),
            json!({ "type": "cast", "rev": 5, "companions": ["bit"] }),
        ]);
    }

    #[test]
    fn the_page_hears_of_drafts() {
        let panel = Panel::default();
        let heard = panel.listen();
        panel.draft_saved("my-aaaaaaaaaaaa", 3, r#"{"a":1}"#);
        panel.draft_removed("my-aaaaaaaaaaaa", 4);
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "draftSaved", "id": "my-aaaaaaaaaaaa", "rev": 3, "text": r#"{"a":1}"# }),
            json!({ "type": "draftRemoved", "id": "my-aaaaaaaaaaaa", "rev": 4 }),
        ]);
    }

    #[test]
    fn companions_have_room_above_the_window() {
        // A title bar of 32, on work areas from a small laptop's to a large monitor's.
        for height in [674.0, 728.0, 800.0, 875.0, 950.0, 1032.0, 1400.0] {
            for scale in [1.0, 1.25, 2.0] {
                let (_, h) = size_in(1440.0, height);
                let spare = ((height - h - 32.0) * scale) as i32;
                let above = room_above(spare, scale);
                assert!(f64::from(above) >= ABOVE * scale, "{height} at {scale}: {above} above");
                assert!(above <= spare && h >= MIN_HEIGHT, "{height} at {scale}: it stays in the area, {h} high");
            }
        }
        assert_eq!(size_in(2560.0, 1400.0), (WIDTH, HEIGHT), "its own size where there is room");
        assert_eq!(room_above(400, 1.0), 200, "and then in the middle");
    }

    #[test]
    fn on_a_very_small_screen_it_still_fits() {
        let (w, h) = size_in(800.0, 560.0);
        assert_eq!((w, h), (784.0, 512.0));
        assert_eq!(room_above(16, 1.0), 16);
        assert_eq!(room_above(-20, 1.0), 0);
    }
}
