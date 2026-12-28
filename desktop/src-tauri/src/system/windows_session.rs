//! Windows: session lock and sleep, power and the display, from a message-only window on a
//! thread of its own. `WTSRegisterSessionNotification` sends `WM_WTSSESSION_CHANGE` (lock,
//! unlock, console and remote connection changes), `RegisterSuspendResumeNotification` sends `WM_POWERBROADCAST` (suspend, resume) and
//! `RegisterPowerSettingNotification` sends `PBT_POWERSETTINGCHANGE` (the power source, battery
//! and energy saver, the session's display on or off; each once right away with its current
//! value). A message-only window gets no broadcasts, so all of them are asked for explicitly.

use std::cell::RefCell;
use std::sync::mpsc;
use std::thread::{self, JoinHandle};

use ::windows::core::{w, GUID, PWSTR};
use ::windows::Win32::Foundation::{HANDLE, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use ::windows::Win32::System::LibraryLoader::GetModuleHandleW;
use ::windows::Win32::System::Power::{
    RegisterPowerSettingNotification, RegisterSuspendResumeNotification, UnregisterPowerSettingNotification,
    UnregisterSuspendResumeNotification, POWERBROADCAST_SETTING,
};
use ::windows::Win32::System::RemoteDesktop::{
    WTSActive, WTSDisconnected, WTSFreeMemory, WTSQuerySessionInformationW, WTSRegisterSessionNotification,
    WTSSessionInfoEx, WTSUnRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION, WTSINFOEXW, WTS_CURRENT_SESSION,
    WTS_SESSIONSTATE_LOCK, WTS_SESSIONSTATE_UNLOCK,
};
use ::windows::Win32::System::SystemServices::{GUID_ACDC_POWER_SOURCE, GUID_POWER_SAVING_STATUS, GUID_SESSION_DISPLAY_STATUS};
use ::windows::Win32::System::Threading::GetCurrentThreadId;
use ::windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, PeekMessageW, PostThreadMessageW,
    RegisterClassW, TranslateMessage, DEVICE_NOTIFY_WINDOW_HANDLE, HWND_MESSAGE, MSG, PBT_APMRESUMEAUTOMATIC,
    PBT_APMRESUMESUSPEND, PBT_APMSUSPEND, PBT_POWERSETTINGCHANGE, PM_NOREMOVE, WINDOW_EX_STYLE, WINDOW_STYLE,
    KillTimer, SetTimer, WM_POWERBROADCAST, WM_QUIT, WM_TIMER, WM_USER, WM_WTSSESSION_CHANGE, WNDCLASSW,
    WTS_CONSOLE_CONNECT, WTS_CONSOLE_DISCONNECT, WTS_REMOTE_CONNECT, WTS_REMOTE_DISCONNECT, WTS_SESSION_LOCK, WTS_SESSION_UNLOCK,
};

use super::{Power, SessionEvent};

/// Energy saver (Windows 11 24H2 on; it replaces battery saver's GUID_POWER_SAVING_STATUS):
/// 0 off, 1 standard, 2 high savings. Not in the windows crate yet; the value is winnt.h's.
const GUID_ENERGY_SAVER_STATUS: GUID = GUID::from_u128(0x550e8400_e29b_41d4_a716_446655440000);

/// The window class; tests find the window by it (`FindWindowExW(HWND_MESSAGE, ...)`).
const CLASS: ::windows::core::PCWSTR = w!("CompanionsSessionWatch");

/// Stops watching when dropped.
pub struct SessionWatcher {
    thread: Option<JoinHandle<()>>,
    thread_id: u32,
}

impl Drop for SessionWatcher {
    fn drop(&mut self) {
        let Some(thread) = self.thread.take() else { return };
        // SAFETY: posting to a thread id; harmless if the thread is already gone.
        let _ = unsafe { PostThreadMessageW(self.thread_id, WM_QUIT, WPARAM(0), LPARAM(0)) };
        if thread.thread().id() != thread::current().id() {
            let _ = thread.join();
        }
    }
}

type Handler = Box<dyn FnMut(SessionEvent) + Send>;

thread_local! {
    static HANDLER: RefCell<Option<Handler>> = RefCell::new(None);
    static POWER: RefCell<PowerState> = RefCell::new(PowerState::default());
}

/// One power setting's new value, as `PBT_POWERSETTINGCHANGE` reports it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Setting {
    /// 0 plugged in, 1 battery, 2 a short-term source (a UPS).
    Source(u32),
    /// Battery saver (before 24H2): 0 off, 1 on.
    Saving(u32),
    /// Energy saver: 0 off, 1 standard, 2 high savings.
    EnergySaver(u32),
    /// The session's display: 0 off, 1 on, 2 dimmed.
    Display(u32),
}

fn setting_of(guid: &GUID, value: u32) -> Option<Setting> {
    match *guid {
        g if g == GUID_ACDC_POWER_SOURCE => Some(Setting::Source(value)),
        g if g == GUID_POWER_SAVING_STATUS => Some(Setting::Saving(value)),
        g if g == GUID_ENERGY_SAVER_STATUS => Some(Setting::EnergySaver(value)),
        g if g == GUID_SESSION_DISPLAY_STATUS => Some(Setting::Display(value)),
        _ => None,
    }
}

/// What the power settings said last, so only changes are reported.
#[derive(Debug, Default)]
struct PowerState {
    on_battery: Option<bool>,
    saving: bool,
    energy_saver: bool,
    display_on: Option<bool>,
    reported: Option<Power>,
}

impl PowerState {
    fn apply(&mut self, setting: Setting) -> Option<SessionEvent> {
        match setting {
            Setting::Display(v) => {
                let on = v != 0; // dimmed still shows the companions
                if self.display_on == Some(on) {
                    return None;
                }
                self.display_on = Some(on);
                return Some(if on { SessionEvent::DisplayOn } else { SessionEvent::DisplayOff });
            }
            Setting::Source(v) => self.on_battery = Some(v != 0),
            Setting::Saving(v) => self.saving = v != 0,
            Setting::EnergySaver(v) => self.energy_saver = v != 0,
        }
        // Reported once the power source is known (it comes first, right after registering).
        let power = Power { on_battery: self.on_battery?, battery_saver: self.saving || self.energy_saver };
        if self.reported == Some(power) {
            return None;
        }
        self.reported = Some(power);
        Some(SessionEvent::Power(power))
    }
}

/// The setting a `PBT_POWERSETTINGCHANGE` carries (its data is a DWORD for all of ours).
///
/// # Safety
/// `lparam` must be null or point to a `POWERBROADCAST_SETTING` whose `Data` holds `DataLength`
/// bytes (what Windows sends with that message).
unsafe fn setting_from(lparam: LPARAM) -> Option<Setting> {
    let ptr = lparam.0 as *const POWERBROADCAST_SETTING;
    if ptr.is_null() {
        return None;
    }
    // SAFETY: the caller guarantees the struct and its data.
    unsafe {
        let s = &*ptr;
        if s.DataLength < 4 {
            return None;
        }
        let value = std::ptr::read_unaligned(s.Data.as_ptr() as *const u32);
        setting_of(&s.PowerSetting, value)
    }
}

fn report(event: SessionEvent) {
    HANDLER.with(|h| {
        if let Ok(mut handler) = h.try_borrow_mut() {
            if let Some(handler) = handler.as_mut() {
                handler(event);
            }
        }
    });
}

pub fn watch_session<F>(on_event: F) -> SessionWatcher
where
    F: FnMut(SessionEvent) + Send + 'static,
{
    let (ready_tx, ready_rx) = mpsc::channel();
    let spawned = thread::Builder::new()
        .name("companions-session-watch".into())
        .spawn(move || session_thread(Box::new(on_event), ready_tx));
    match spawned {
        Ok(thread) => {
            let thread_id = ready_rx.recv().unwrap_or(0);
            SessionWatcher { thread: Some(thread), thread_id }
        }
        Err(_) => SessionWatcher { thread: None, thread_id: 0 },
    }
}

/// What a message means, if anything (pure, for the tests).
fn event_of(msg: u32, wparam: usize) -> Option<SessionEvent> {
    match (msg, wparam as u32) {
        (WM_WTSSESSION_CHANGE, WTS_CONSOLE_DISCONNECT | WTS_REMOTE_DISCONNECT) => Some(SessionEvent::Inactive),
        (WM_WTSSESSION_CHANGE, WTS_CONSOLE_CONNECT | WTS_REMOTE_CONNECT) => Some(SessionEvent::Active),
        (WM_WTSSESSION_CHANGE, WTS_SESSION_LOCK) => Some(SessionEvent::Locked),
        (WM_WTSSESSION_CHANGE, WTS_SESSION_UNLOCK) => Some(SessionEvent::Unlocked),
        (WM_POWERBROADCAST, PBT_APMSUSPEND) => Some(SessionEvent::Suspended),
        (WM_POWERBROADCAST, PBT_APMRESUMESUSPEND | PBT_APMRESUMEAUTOMATIC) => Some(SessionEvent::Resumed),
        _ => None,
    }
}

/// Only known states change a pause. Set new reasons before clearing old ones.
fn session_state(info: &WTSINFOEXW, tell: impl FnMut(SessionEvent)) {
    if info.Level != 1 {
        return;
    }
    // SAFETY: the level selects this arm of the union.
    let state = unsafe { &info.Data.WTSInfoExLevel1 };
    let active = if state.SessionState == WTSActive {
        Some(true)
    } else if state.SessionState == WTSDisconnected {
        Some(false)
    } else {
        None
    };
    let locked = match state.SessionFlags as u32 {
        WTS_SESSIONSTATE_LOCK => Some(true),
        WTS_SESSIONSTATE_UNLOCK => Some(false),
        _ => None,
    };
    super::session_status(active, locked, tell);
}

fn reconcile() {
    let (mut buffer, mut length) = (PWSTR::null(), 0);
    // SAFETY: WTS allocates a WTSINFOEXW for this query. Read it only while held, after checking the size.
    unsafe {
        if WTSQuerySessionInformationW(None, WTS_CURRENT_SESSION, WTSSessionInfoEx, &mut buffer, &mut length).is_ok() {
            if !buffer.0.is_null() && length as usize >= std::mem::size_of::<WTSINFOEXW>() {
                session_state(&*buffer.0.cast::<WTSINFOEXW>(), report);
            }
            WTSFreeMemory(buffer.0.cast());
        }
    }
}

unsafe extern "system" fn session_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if let Some(event) = event_of(msg, wparam.0) {
        if matches!(event, SessionEvent::Active | SessionEvent::Resumed) {
            reconcile();
        }
        report(event);
    }
    if msg == WM_POWERBROADCAST && wparam.0 as u32 == PBT_POWERSETTINGCHANGE {
        // SAFETY: Windows sends a POWERBROADCAST_SETTING with this message.
        if let Some(setting) = unsafe { setting_from(lparam) } {
            if let Some(event) = POWER.with(|p| p.borrow_mut().apply(setting)) {
                report(event);
            }
        }
    }
    if msg == WM_POWERBROADCAST {
        return LRESULT(1); // TRUE: nothing to object to
    }
    // SAFETY: the default handling for this thread's own window.
    unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
}

fn session_thread(on_event: Handler, ready: mpsc::Sender<u32>) {
    // SAFETY: Win32 calls for this thread's own queue and window; everything is undone below.
    unsafe {
        // Make the message queue before handing out the thread id, so WM_QUIT can't get lost.
        let mut msg = MSG::default();
        let _ = PeekMessageW(&mut msg, None, WM_USER, WM_USER, PM_NOREMOVE);
        let _ = ready.send(GetCurrentThreadId());
        drop(ready);

        let module = GetModuleHandleW(None).map(|m| HINSTANCE(m.0)).unwrap_or_default();
        let class = WNDCLASSW { lpfnWndProc: Some(session_proc), hInstance: module, lpszClassName: CLASS, ..Default::default() };
        RegisterClassW(&class); // fails harmlessly if a previous watcher registered it
        let Ok(hwnd) = CreateWindowExW(
            WINDOW_EX_STYLE(0),
            CLASS,
            w!(""),
            WINDOW_STYLE(0),
            0,
            0,
            0,
            0,
            Some(HWND_MESSAGE),
            None,
            Some(module),
            None,
        ) else {
            return;
        };
        HANDLER.with(|h| *h.borrow_mut() = Some(on_event));
        let mut session = WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION).is_ok();
        reconcile();
        // Remote Desktop Services can still be starting. Poll until notifications are available.
        if !session {
            SetTimer(Some(hwnd), 1, 2000, None);
        }
        let power = RegisterSuspendResumeNotification(HANDLE(hwnd.0), DEVICE_NOTIFY_WINDOW_HANDLE).ok();
        // The power source first: the power is reported once it is known.
        let settings: Vec<_> =
            [GUID_ACDC_POWER_SOURCE, GUID_POWER_SAVING_STATUS, GUID_ENERGY_SAVER_STATUS, GUID_SESSION_DISPLAY_STATUS]
                .iter()
                .filter_map(|guid| RegisterPowerSettingNotification(HANDLE(hwnd.0), guid, DEVICE_NOTIFY_WINDOW_HANDLE).ok())
                .collect();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            if !session && msg.message == WM_TIMER && msg.hwnd == hwnd {
                session = WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION).is_ok();
                if session {
                    let _ = KillTimer(Some(hwnd), 1);
                }
                reconcile();
                continue;
            }
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        if session {
            let _ = WTSUnRegisterSessionNotification(hwnd);
        }
        if let Some(power) = power {
            let _ = UnregisterSuspendResumeNotification(power);
        }
        for setting in settings {
            let _ = UnregisterPowerSettingNotification(setting);
        }
        POWER.with(|p| *p.borrow_mut() = PowerState::default());
        let _ = DestroyWindow(hwnd);
        HANDLER.with(|h| h.borrow_mut().take());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_disconnected_unlocked_session_still_rests_and_a_connected_locked_one_does_too() {
        let read = |state, flags: u32| {
            let mut info = WTSINFOEXW { Level: 1, ..Default::default() };
            // SAFETY: level 1 selects this union member.
            let data = unsafe { &mut info.Data.WTSInfoExLevel1 };
            data.SessionState = state;
            data.SessionFlags = flags as i32;
            let mut events = Vec::new();
            session_state(&info, |event| events.push(event));
            events
        };
        assert_eq!(read(WTSDisconnected, WTS_SESSIONSTATE_UNLOCK), [SessionEvent::Inactive, SessionEvent::Unlocked]);
        assert_eq!(read(WTSActive, WTS_SESSIONSTATE_LOCK), [SessionEvent::Locked, SessionEvent::Active]);
        assert_eq!(read(WTSActive, u32::MAX), [SessionEvent::Active]);
    }

    #[test]
    fn messages_become_events() {
        assert_eq!(event_of(WM_WTSSESSION_CHANGE, WTS_SESSION_LOCK as usize), Some(SessionEvent::Locked));
        assert_eq!(event_of(WM_WTSSESSION_CHANGE, WTS_SESSION_UNLOCK as usize), Some(SessionEvent::Unlocked));
        assert_eq!(event_of(WM_POWERBROADCAST, PBT_APMSUSPEND as usize), Some(SessionEvent::Suspended));
        assert_eq!(event_of(WM_POWERBROADCAST, PBT_APMRESUMEAUTOMATIC as usize), Some(SessionEvent::Resumed));
        assert_eq!(event_of(WM_POWERBROADCAST, PBT_APMRESUMESUSPEND as usize), Some(SessionEvent::Resumed));
        for code in [WTS_REMOTE_DISCONNECT, WTS_CONSOLE_DISCONNECT] {
            assert_eq!(event_of(WM_WTSSESSION_CHANGE, code as usize), Some(SessionEvent::Inactive));
        }
        for code in [WTS_REMOTE_CONNECT, WTS_CONSOLE_CONNECT] {
            assert_eq!(event_of(WM_WTSSESSION_CHANGE, code as usize), Some(SessionEvent::Active));
        }
        assert_eq!(event_of(WM_POWERBROADCAST, 10), None);
        assert_eq!(event_of(WM_USER, WTS_SESSION_LOCK as usize), None);
    }

    #[test]
    fn power_settings_become_events_once_they_change() {
        let mut p = PowerState::default();
        let power = |on_battery, battery_saver| Some(SessionEvent::Power(Power { on_battery, battery_saver }));
        // The saver alone says nothing until the power source is known.
        assert_eq!(p.apply(Setting::Saving(0)), None);
        assert_eq!(p.apply(Setting::Source(0)), power(false, false));
        assert_eq!(p.apply(Setting::Source(0)), None, "the same again is no change");
        assert_eq!(p.apply(Setting::Source(1)), power(true, false));
        // Battery saver or energy saver (standard or high savings): either counts.
        assert_eq!(p.apply(Setting::EnergySaver(2)), power(true, true));
        assert_eq!(p.apply(Setting::Saving(1)), None);
        assert_eq!(p.apply(Setting::EnergySaver(0)), None, "battery saver is still on");
        assert_eq!(p.apply(Setting::Saving(0)), power(true, false));
        // A UPS counts as battery.
        assert_eq!(p.apply(Setting::Source(2)), None);
        // The display: on, dimmed (still on), off, on.
        assert_eq!(p.apply(Setting::Display(1)), Some(SessionEvent::DisplayOn));
        assert_eq!(p.apply(Setting::Display(2)), None);
        assert_eq!(p.apply(Setting::Display(0)), Some(SessionEvent::DisplayOff));
        assert_eq!(p.apply(Setting::Display(0)), None);
        assert_eq!(p.apply(Setting::Display(1)), Some(SessionEvent::DisplayOn));
    }

    #[test]
    fn power_setting_messages() {
        assert_eq!(setting_of(&GUID_ACDC_POWER_SOURCE, 1), Some(Setting::Source(1)));
        assert_eq!(setting_of(&GUID_POWER_SAVING_STATUS, 1), Some(Setting::Saving(1)));
        assert_eq!(setting_of(&GUID_ENERGY_SAVER_STATUS, 2), Some(Setting::EnergySaver(2)));
        assert_eq!(setting_of(&GUID_SESSION_DISPLAY_STATUS, 0), Some(Setting::Display(0)));
        assert_eq!(setting_of(&GUID::from_u128(1), 0), None);
        // What Windows sends: the GUID, the data's length, then the data (here 4 bytes).
        #[repr(C)]
        struct Message {
            guid: GUID,
            length: u32,
            data: u32,
        }
        let message = Message { guid: GUID_SESSION_DISPLAY_STATUS, length: 4, data: 2 };
        // SAFETY: `Message` has POWERBROADCAST_SETTING's layout with 4 bytes of data.
        assert_eq!(unsafe { setting_from(LPARAM(&message as *const Message as isize)) }, Some(Setting::Display(2)));
        let short = Message { guid: GUID_SESSION_DISPLAY_STATUS, length: 1, data: 0 };
        assert_eq!(unsafe { setting_from(LPARAM(&short as *const Message as isize)) }, None);
        assert_eq!(unsafe { setting_from(LPARAM(0)) }, None);
    }
}
