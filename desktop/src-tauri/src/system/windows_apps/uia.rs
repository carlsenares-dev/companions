//! UI Automation for the spot finder: one automation object with its cache requests, elements
//! as cached (control types, rectangles and the few properties that say what a control is), the
//! rectangles of a document's visible lines, and which program a window belongs to. Never names,
//! values or text; class names and automation ids are only matched, never kept.

use std::collections::HashMap;
use std::ffi::c_void;
use std::mem::size_of;

use ::windows::core::{Interface, BSTR, PCWSTR, PWSTR};
use ::windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, RECT};
use ::windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
use ::windows::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW};
use ::windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER, SAFEARRAY};
use ::windows::Win32::System::Ole::{SafeArrayAccessData, SafeArrayGetLBound, SafeArrayGetUBound, SafeArrayUnaccessData};
use ::windows::Win32::System::Threading::{
    GetCurrentProcess, OpenProcess, OpenProcessToken, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION,
};
use ::windows::Win32::System::Variant::{VARENUM, VARIANT, VT_ARRAY, VT_I4};
use ::windows::Win32::UI::Accessibility::*;
use ::windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, GetWindowThreadProcessId};

use super::super::{AppWindow, Rect};
use super::controls::{Web, TAKES_IN};

/// UI Automation gives up on a call after this long (connection and transaction).
const CALL_TIMEOUT_MS: u32 = 1000;
/// Elements of one window taken into account (what is beyond is cut short).
pub(super) const MAX_ELEMENTS: usize = 3000;

pub(super) struct Uia {
    pub automation: IUIAutomation,
    /// A window's whole control view in one call: references kept (documents' text is read
    /// later), the text pattern and the few properties that say what a control is.
    pub tree: IUIAutomationCacheRequest,
    /// One element at a time, for walking a browser's own controls (and whatever else is a window of
    /// Chromium's): as `tree`, but nothing about text. That question, put to something in a page, is the
    /// last of four that Electron takes for a screen reader, and editors work another way then. The walk
    /// stops before a page, so this only makes sure (README, "What an app made with Electron says").
    pub one: IUIAutomationCacheRequest,
    /// The desktop's icons, with their runtime IDs and bounds.
    pub icons: IUIAutomationCacheRequest,
    pub walker: IUIAutomationTreeWalker,
    /// A web page's elements, one level at a time (`page.rs`): what kind, where, whether on screen
    /// and a password, and the automation id (only matched: a search box). No class names (a
    /// page's are long and say more than needed), no text pattern.
    pub page: IUIAutomationCacheRequest,
    /// The same, and with each element all that is right in it, in the same call. Only for links and buttons (`words`): a
    /// list may hold twenty thousand rows.
    pub page_with: IUIAutomationCacheRequest,
    /// Elements on screen (a page's children worth reading), and a page's document.
    pub onscreen: IUIAutomationCondition,
    /// Of those the links and buttons, whose words are read with them.
    pub words: IUIAutomationCondition,
    pub document: IUIAutomationCondition,
}

impl Uia {
    /// On a thread with COM initialized (multithreaded apartment).
    pub unsafe fn new() -> Option<Uia> {
        let automation: IUIAutomation = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).ok()?;
        if let Ok(a2) = automation.cast::<IUIAutomation2>() {
            let _ = a2.SetConnectionTimeout(CALL_TIMEOUT_MS);
            let _ = a2.SetTransactionTimeout(CALL_TIMEOUT_MS);
        }
        let one = automation.CreateCacheRequest().ok()?;
        for p in [
            UIA_ControlTypePropertyId,
            UIA_BoundingRectanglePropertyId,
            UIA_IsOffscreenPropertyId,
            UIA_IsPasswordPropertyId,
            UIA_ClassNamePropertyId,
            UIA_AutomationIdPropertyId,
            UIA_RuntimeIdPropertyId,
            UIA_FrameworkIdPropertyId,
        ] {
            one.AddProperty(p).ok()?;
        }
        one.SetTreeScope(TreeScope_Element).ok()?;
        one.SetTreeFilter(&automation.ControlViewCondition().ok()?).ok()?;
        let tree = one.Clone().ok()?;
        tree.AddProperty(UIA_IsTextPatternAvailablePropertyId).ok()?;
        tree.AddPattern(UIA_TextPatternId).ok()?;
        tree.SetTreeScope(TreeScope(TreeScope_Element.0 | TreeScope_Descendants.0)).ok()?;
        let icons = automation.CreateCacheRequest().ok()?;
        icons.AddProperty(UIA_BoundingRectanglePropertyId).ok()?;
        icons.AddProperty(UIA_IsOffscreenPropertyId).ok()?;
        icons.AddProperty(UIA_RuntimeIdPropertyId).ok()?;
        icons.SetTreeScope(TreeScope_Children).ok()?;
        icons.SetAutomationElementMode(AutomationElementMode_None).ok()?;
        let walker = automation.ControlViewWalker().ok()?;
        let page = automation.CreateCacheRequest().ok()?;
        for p in [
            UIA_ControlTypePropertyId,
            UIA_BoundingRectanglePropertyId,
            UIA_IsOffscreenPropertyId,
            UIA_IsPasswordPropertyId,
            UIA_AutomationIdPropertyId,
            UIA_RuntimeIdPropertyId,
        ] {
            page.AddProperty(p).ok()?;
        }
        page.SetTreeScope(TreeScope_Element).ok()?;
        page.SetTreeFilter(&automation.ControlViewCondition().ok()?).ok()?;
        let page_with = page.Clone().ok()?;
        page_with.SetTreeScope(TreeScope(TreeScope_Element.0 | TreeScope_Children.0)).ok()?;
        let onscreen = automation.CreatePropertyCondition(UIA_IsOffscreenPropertyId, &VARIANT::from(false)).ok()?;
        let of_kind = |kind: UIA_CONTROLTYPE_ID| automation.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(kind.0)).ok();
        let [link, button, split] = TAKES_IN;
        let either = automation.CreateOrCondition(&of_kind(link)?, &automation.CreateOrCondition(&of_kind(button)?, &of_kind(split)?).ok()?).ok()?;
        let words = automation.CreateAndCondition(&onscreen, &either).ok()?;
        let document = of_kind(UIA_DocumentControlTypeId)?;
        Some(Uia { automation, tree, one, icons, walker, page, page_with, onscreen, words, document })
    }
}

/// One element of a window's control view, as cached.
pub(super) struct El {
    pub kind: i32,
    pub rect: Rect,
    /// Index of the parent in the list.
    pub parent: Option<usize>,
    pub offscreen: bool,
    pub password: bool,
    /// Its text can be read as lines (`tree`'s request only: false where nothing about text was asked).
    pub has_text: bool,
    /// A search or address box, by the names its program gives the control.
    pub searchy: bool,
    /// The class name, only for Chromium's walk (`controls::enter`); empty elsewhere.
    pub class: String,
    /// Made by a web engine (Chromium: a web page, WebView2; Gecko): the read stepped into web
    /// content.
    pub web: Option<Web>,
    /// What it holds wasn't read (a page's read is capped): `controls::parts` keeps it free.
    pub unread: bool,
    /// A page's text box that holds its words in parts of their own (a chat's), not a plain field.
    pub worded: bool,
    pub id: u64,
    pub element: IUIAutomationElement,
}

fn siblings<T>(out: &mut Vec<T>, count: i32, mut visit: impl FnMut(i32, &mut Vec<T>)) {
    for i in 0..count {
        if out.len() >= MAX_ELEMENTS {
            break;
        }
        visit(i, out);
    }
}

/// An element and everything cached below it, depth first, at most MAX_ELEMENTS.
pub(super) unsafe fn collect(e: &IUIAutomationElement, parent: Option<usize>, out: &mut Vec<El>) {
    if out.len() >= MAX_ELEMENTS {
        return;
    }
    let me = out.len();
    out.push(el_of(e, parent, false));
    if let Ok(kids) = e.GetCachedChildren() {
        siblings(out, kids.Length().unwrap_or(0), |i, out| {
            if let Ok(k) = kids.GetElement(i) {
                collect(&k, Some(me), out);
            }
        });
    }
}

/// One element as cached; `keep_class` keeps its class name (Chromium's walk needs it).
pub(super) unsafe fn el_of(e: &IUIAutomationElement, parent: Option<usize>, keep_class: bool) -> El {
    let flag = |b: ::windows::core::Result<::windows::core::BOOL>| b.is_ok_and(|b| b.as_bool());
    let has_text = e.GetCachedPropertyValue(UIA_IsTextPatternAvailablePropertyId).ok().is_some_and(|v| bool::try_from(&v).unwrap_or(false));
    let class = e.CachedClassName().unwrap_or_default();
    let aid = e.CachedAutomationId().unwrap_or_default();
    El {
        kind: e.CachedControlType().map(|c| c.0).unwrap_or(0),
        rect: e.CachedBoundingRectangle().map(rect).unwrap_or_default(),
        parent,
        offscreen: flag(e.CachedIsOffscreen()),
        password: flag(e.CachedIsPassword()),
        has_text,
        searchy: searchy(&class, &aid),
        class: if keep_class { class.to_string() } else { String::new() },
        web: e.CachedFrameworkId().ok().and_then(|f| super::controls::web_framework(&f.to_string())),
        unread: false,
        worded: false,
        id: runtime_id(e),
        element: e.clone(),
    }
}

/// A search or address box by the names its program gives the control (not what it shows).
fn searchy(class: &BSTR, aid: &BSTR) -> bool {
    let has = |b: &BSTR, words: &[&str]| {
        let s = b.to_string().to_ascii_lowercase();
        words.iter().any(|w| s.contains(w))
    };
    has(class, &["search", "omnibox", "addressband", "autosuggest"]) || has(aid, &["search", "address"])
}

pub(super) fn descends(els: &[El], e: &El, ancestor: usize) -> bool {
    let mut p = e.parent;
    while let Some(i) = p {
        if i == ancestor {
            return true;
        }
        p = els[i].parent;
    }
    false
}

/// The element's runtime id (UI Automation's identity for it while it lives), hashed.
pub(super) unsafe fn runtime_id(e: &IUIAutomationElement) -> u64 {
    let Ok(v) = e.GetCachedPropertyValue(UIA_RuntimeIdPropertyId) else { return 0 };
    let inner = &v.Anonymous.Anonymous;
    if inner.vt != VARENUM(VT_ARRAY.0 | VT_I4.0) {
        return 0;
    }
    let ints: Vec<i32> = read_array(inner.Anonymous.parray, usize::MAX);
    if ints.is_empty() {
        return 0;
    }
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for x in ints {
        h = (h ^ x as u32 as u64).wrapping_mul(0x0100_0000_01b3);
    }
    h & 0xffff_ffff_ffff
}

/// A one-dimensional SAFEARRAY's elements (it stays owned by whoever gave it).
unsafe fn read_array<T: Copy>(sa: *mut SAFEARRAY, limit: usize) -> Vec<T> {
    if sa.is_null() {
        return Vec::new();
    }
    let lo = SafeArrayGetLBound(sa, 1).unwrap_or(0);
    let hi = SafeArrayGetUBound(sa, 1).unwrap_or(-1);
    let n = ((hi as i64 - lo as i64 + 1).max(0) as usize).min(limit);
    let mut p: *mut c_void = std::ptr::null_mut();
    let mut out = Vec::with_capacity(n);
    if n > 0 && SafeArrayAccessData(sa, &mut p).is_ok() {
        out.extend_from_slice(std::slice::from_raw_parts(p as *const T, n));
        let _ = SafeArrayUnaccessData(sa);
    }
    out
}

/// The rectangles of a document's visible text, one or more per line: one call for the visible
/// ranges, one per range. Positions only.
pub(super) unsafe fn visible_lines(text: &IUIAutomationTextPattern, deadline: std::time::Instant) -> Option<Vec<Rect>> {
    let ranges = text.GetVisibleRanges().ok()?;
    if std::time::Instant::now() >= deadline {
        return None;
    }
    super::super::spots::text_ranges(deadline, 0..ranges.Length().ok()?, (), |k, out| {
        let range = ranges.GetElement(k).map_err(|_| ())?;
        if std::time::Instant::now() >= deadline {
            return Err(());
        }
        let sa = range.GetBoundingRectangles().map_err(|_| ())?;
        let d: Vec<f64> = read_array(sa, 4 * (2000 - out.len()));
        let _ = ::windows::Win32::System::Ole::SafeArrayDestroy(sa);
        for q in d.chunks_exact(4) {
            if q[2] >= 1.0 && q[3] >= 2.0 {
                out.push(Rect::new(q[0] as i32, q[1] as i32, (q[0] + q[2]).ceil() as i32, (q[1] + q[3]).ceil() as i32));
            }
        }
        Ok(())
    }).ok()
}

// ---------- programs ----------

/// The program a window belongs to: its executable's file name and its name for people.
#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Program {
    pub exe: String,
    pub name: String,
    /// Running as administrator while we don't: out of reach for UI Automation (UIPI).
    pub out_of_reach: bool,
}

/// Programs by process id, and names by file, asked once.
#[derive(Default)]
pub(super) struct Programs {
    by_pid: HashMap<u32, Program>,
    names: HashMap<String, String>,
    elevated_self: Option<bool>,
}

/// The process of the program a window belongs to: the app inside a frame host (Settings and
/// other store apps), else the window's own.
pub(super) unsafe fn app_pid(w: &AppWindow) -> u32 {
    if w.owner.eq_ignore_ascii_case("ApplicationFrameHost.exe") {
        let core = wide("Windows.UI.Core.CoreWindow");
        if let Ok(inner) = FindWindowExW(Some(hwnd(w.id)), None, PCWSTR(core.as_ptr()), PCWSTR::null()) {
            return pid_of(inner);
        }
    }
    w.pid
}

impl Programs {
    /// The program of a window; the app inside a frame host (Settings and other store apps).
    pub unsafe fn of_window(&mut self, w: &AppWindow) -> Program {
        self.of_pid(app_pid(w))
    }

    pub unsafe fn of_pid(&mut self, pid: u32) -> Program {
        if let Some(p) = self.by_pid.get(&pid) {
            return p.clone();
        }
        let path = image_path(pid);
        let exe = path.rsplit('\\').next().unwrap_or_default().to_string();
        let name = match self.names.get(&path) {
            Some(n) => n.clone(),
            None => {
                let n = people_name(&exe, |field| version_string(&path, field));
                self.names.insert(path.clone(), n.clone());
                n
            }
        };
        let elevated_self = *self.elevated_self.get_or_insert_with(|| elevated(GetCurrentProcess()).unwrap_or(false));
        let out_of_reach = !elevated_self && elevated_pid(pid);
        let p = Program { exe, name, out_of_reach };
        if self.by_pid.len() > 512 {
            self.by_pid.clear();
        }
        self.by_pid.insert(pid, p.clone());
        p
    }

    /// Forgets programs that ended (process ids are reused).
    pub fn keep_only(&mut self, pids: &[u32]) {
        self.by_pid.retain(|pid, _| pids.contains(pid));
    }
}

/// Whether a process runs as administrator; true also when it can't be asked (out of reach).
unsafe fn elevated_pid(pid: u32) -> bool {
    let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return true };
    let answer = elevated(process);
    let _ = CloseHandle(process);
    answer.unwrap_or(true)
}

unsafe fn elevated(process: HANDLE) -> Option<bool> {
    let mut token = HANDLE::default();
    OpenProcessToken(process, TOKEN_QUERY, &mut token).ok()?;
    let mut e = TOKEN_ELEVATION::default();
    let mut len = 0u32;
    let got = GetTokenInformation(token, TokenElevation, Some(&mut e as *mut _ as *mut c_void), size_of::<TOKEN_ELEVATION>() as u32, &mut len);
    let _ = CloseHandle(token);
    got.ok().map(|_| e.TokenIsElevated != 0)
}

/// The full path of a process's executable; empty when it can't be asked.
pub(super) unsafe fn image_path(pid: u32) -> String {
    let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() };
    let mut buf = [0u16; 1024];
    let mut len = buf.len() as u32;
    let ok = QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
    let _ = CloseHandle(process);
    if !ok {
        return String::new();
    }
    String::from_utf16_lossy(&buf[..(len as usize).min(buf.len())])
}

/// The program's name for people, from its version resource: the file's description (`Google
/// Chrome`), else (missing, or just the file's name, as Notepad's) the product's name (`Notepad`),
/// else the file's name without `.exe`.
fn people_name(exe: &str, field: impl Fn(&str) -> Option<String>) -> String {
    let usable = |s: &String| !s.is_empty() && !s.to_ascii_lowercase().ends_with(".exe");
    let field = |name: &str| field(name).map(|s| s.trim().to_string()).filter(usable);
    field("FileDescription").or_else(|| field("ProductName")).unwrap_or_else(|| {
        let stem = if exe.to_ascii_lowercase().ends_with(".exe") { &exe[..exe.len() - 4] } else { exe };
        stem.to_string()
    })
}

/// A string of the file's version resource (`FileDescription`, `ProductName`), in the first
/// language it lists.
unsafe fn version_string(path: &str, field: &str) -> Option<String> {
    if path.is_empty() {
        return None;
    }
    let file = wide(path);
    let size = GetFileVersionInfoSizeW(PCWSTR(file.as_ptr()), None);
    if size == 0 {
        return None;
    }
    let mut data = vec![0u8; size as usize];
    GetFileVersionInfoW(PCWSTR(file.as_ptr()), None, size, data.as_mut_ptr() as *mut c_void).ok()?;
    // The first language and code page it lists.
    let mut p: *mut c_void = std::ptr::null_mut();
    let mut len = 0u32;
    let query = wide(r"\VarFileInfo\Translation");
    if !VerQueryValueW(data.as_ptr() as *const c_void, PCWSTR(query.as_ptr()), &mut p, &mut len).as_bool() || len < 4 {
        return None;
    }
    let lang = *(p as *const u16);
    let page = *((p as *const u16).add(1));
    let query = wide(&format!(r"\StringFileInfo\{lang:04x}{page:04x}\{field}"));
    if !VerQueryValueW(data.as_ptr() as *const c_void, PCWSTR(query.as_ptr()), &mut p, &mut len).as_bool() || len == 0 {
        return None;
    }
    let s = std::slice::from_raw_parts(p as *const u16, len as usize);
    let end = s.iter().position(|&c| c == 0).unwrap_or(s.len());
    Some(String::from_utf16_lossy(&s[..end]))
}

// ---------- small helpers ----------

pub(super) unsafe fn pid_of(h: HWND) -> u32 {
    let mut pid = 0u32;
    GetWindowThreadProcessId(h, Some(&mut pid));
    pid
}

pub(super) fn hwnd(id: u64) -> HWND {
    HWND(id as usize as *mut c_void)
}

pub(super) fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub(super) fn rect(r: RECT) -> Rect {
    Rect::new(r.left, r.top, r.right, r.bottom)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_more_siblings_are_fetched_after_a_subtree_fills_the_limit() {
        let mut calls = 0;
        siblings(&mut Vec::new(), 10000, |_, out| {
            calls += 1;
            out.resize(MAX_ELEMENTS, ());
        });
        assert_eq!(calls, 1);
    }

    #[test]
    fn a_program_is_named_as_people_know_it() {
        let resource = |pairs: &'static [(&'static str, &'static str)]| move |f: &str| pairs.iter().find(|(k, _)| *k == f).map(|(_, v)| v.to_string());
        assert_eq!(people_name("chrome.exe", resource(&[("FileDescription", "Google Chrome"), ("ProductName", "Google Chrome")])), "Google Chrome");
        // Notepad's description is its file's name: the product's name instead.
        assert_eq!(people_name("Notepad.exe", resource(&[("FileDescription", "Notepad.exe"), ("ProductName", "Notepad")])), "Notepad");
        assert_eq!(people_name("tool.EXE", resource(&[("FileDescription", "  ")])), "tool");
        assert_eq!(people_name("tool.exe", resource(&[])), "tool");
    }
}
