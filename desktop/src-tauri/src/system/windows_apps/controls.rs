//! What the controls inside windows are for the shared rules (`role`, `parts`: the rules
//! themselves are in `spots.rs`, `window_spots`); how a browser's own controls are read without
//! ever stepping into its page; and which windows show web content (`Web`), so they aren't read
//! at all but for their page, while that is on (`page.rs` reads it).

use std::time::{Duration, Instant};

use ::windows::core::BOOL;
use ::windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
use ::windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use ::windows::Win32::UI::Accessibility::*;
use ::windows::Win32::UI::WindowsAndMessaging::{EnumChildWindows, GetClassNameW};

use super::super::spots::{Covered, Part, Role, ONE_LINE};
use super::uia::{el_of, El, Uia};

/// Chromium's top-level windows: Chrome and Edge, apps made with Electron (`Chrome_WidgetWin_1`)
/// and with CEF (`Chrome_WidgetWin_0`). Their own controls are read only through `walk_browser`;
/// their page only while it is on (`page.rs`).
pub(super) fn chromium(class: &str) -> bool {
    class.starts_with("Chrome_WidgetWin_")
}

/// What a window shows of the web, told apart without reading anything in it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Web {
    /// Chromium's (Chrome, Edge, Electron, CEF, WebView2): its page is read only while it is
    /// on (`SpotRules::page_on`) and its window is in front (`page.rs`).
    Chromium,
    /// Gecko's (Firefox, Thunderbird) or the old MSHTML engine's: never read. Gecko draws even
    /// their toolbars, so any read would turn on its accessibility for the whole program.
    Sealed,
}

/// A window that shows web content, at the top or inside another: Chromium's and WebView2's
/// (`Chrome_WidgetWin_0`, `Chrome_RenderWidgetHostHWND`), CEF's, Gecko's (Firefox and Thunderbird:
/// `MozillaWindowClass` and the other `Mozilla*` classes) and the old MSHTML engine's
/// (`Internet Explorer_Server`). Chromium's top-level windows are read through `walk_browser`
/// (`chromium`), their page only while it is on.
pub(super) fn web_class(class: &str) -> Option<Web> {
    if class.starts_with("Mozilla") || class == "Internet Explorer_Server" {
        Some(Web::Sealed)
    } else if class.starts_with("Chrome_") || class == "CefBrowserWindow" {
        Some(Web::Chromium)
    } else {
        None
    }
}

/// Elements made by a web engine (UI Automation's framework id), met where a window's read
/// stepped into web content: Chromium's (`Chrome`) and Gecko's.
pub(super) fn web_framework(id: &str) -> Option<Web> {
    if id.eq_ignore_ascii_case("Chrome") {
        Some(Web::Chromium)
    } else if id.eq_ignore_ascii_case("Gecko") {
        Some(Web::Sealed)
    } else {
        None
    }
}

/// Whether a window shows web content in a window of its own inside it (new Outlook, Teams, the
/// Widgets board, apps made with WebView2 or CEF, old MSHTML views), and whose: class names only,
/// no UI Automation. Reading such a window would step into its page, which makes the page build
/// its accessibility tree. Gecko's or MSHTML's anywhere inside wins (`Web::Sealed`).
pub(super) unsafe fn web_inside(hwnd: HWND) -> Option<Web> {
    unsafe extern "system" fn look(child: HWND, found: LPARAM) -> BOOL {
        let mut buf = [0u16; 64];
        let n = GetClassNameW(child, &mut buf).max(0) as usize;
        let found = &mut *(found.0 as *mut Option<Web>);
        *found = (*found).max(web_class(&String::from_utf16_lossy(&buf[..n])));
        BOOL((*found != Some(Web::Sealed)) as i32) // sealed: stop
    }
    let mut found: Option<Web> = None;
    let _ = EnumChildWindows(Some(hwnd), Some(look), LPARAM(&mut found as *mut Option<Web> as isize));
    found
}

/// Whether a process runs WebView2 (its own `msedgewebview2.exe` processes): it may show web
/// content without any window of its own for it (WinUI apps), which class names can't tell.
pub(super) unsafe fn runs_webview(pid: u32) -> bool {
    let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return false };
    let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
    let mut found = false;
    let mut ok = Process32FirstW(snap, &mut e).is_ok();
    while ok {
        if e.th32ParentProcessID == pid {
            let end = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
            if String::from_utf16_lossy(&e.szExeFile[..end]).eq_ignore_ascii_case("msedgewebview2.exe") {
                found = true;
                break;
            }
        }
        ok = Process32NextW(snap, &mut e).is_ok();
    }
    let _ = CloseHandle(snap);
    found
}

/// The views a Chrome or Edge window is made of down to its address bar and tabs (Edge names its
/// frame and toolbar views its own way). Its page is elsewhere (a sibling of these: Edge's
/// `SidebarContentsSplitView`), and these are the only elements whose children are asked for. A
/// window without them (an Electron app, a browser laid out otherwise) is not read at all: a
/// client that reaches into a page makes the browser build that page's accessibility tree, which
/// costs it memory and CPU for as long as it runs (measured: 80 to 100 MB, and much more CPU).
const BROWSER_VIEWS: [&str; 9] = [
    "BrowserRootView",
    "NonClientView",
    "BrowserFrameViewWin",
    "EdgeBrowserFrameViewWin",
    "BrowserView",
    "TopContainerView",
    "ToolbarView",
    "EdgeToolbarView",
    "LocationBarView",
];
/// The tab strip's views (its tabs only cover the space above the address bar), Chrome's and
/// Edge's (`EdgeTabStripRegionView`, `EdgeTabStrip`, `EdgeTabContainerImpl`).
const TAB_VIEWS: [&str; 5] = ["HorizontalTabStripRegionView", "TabStrip", "TabContainer", "EdgeTabStrip", "EdgeTabContainer"];
const WALK_ELEMENTS: usize = 300;
const WALK_TIME: Duration = Duration::from_millis(300);

/// Whether the walk may ask for an element's children: only the browser's known views.
pub(super) fn enter(class: &str) -> bool {
    BROWSER_VIEWS.contains(&class) || TAB_VIEWS.iter().any(|p| class.starts_with(p))
}

/// A browser window's own controls, element by element, only through its known views. None
/// when the window isn't laid out as known (no address bar found) or a page's document turned up
/// on the way (its accessibility is on already, or the layout changed): the window is then not
/// read at all.
pub(super) unsafe fn walk_browser(uia: &Uia, hwnd: HWND) -> ::windows::core::Result<Option<Vec<El>>> {
    let started = Instant::now();
    let root = uia.automation.ElementFromHandleBuildCache(hwnd, &uia.one)?;
    let mut out = vec![el_of(&root, None, true)];
    let mut stack = vec![(root, 0usize)];
    let mut address_bar = false;
    while let Some((e, me)) = stack.pop() {
        let mut child = uia.walker.GetFirstChildElementBuildCache(&e, &uia.one).ok();
        while let Some(k) = child {
            if out.len() >= WALK_ELEMENTS || started.elapsed() > WALK_TIME {
                return Ok(None);
            }
            let el = el_of(&k, Some(me), true);
            if el.kind == UIA_DocumentControlTypeId.0 {
                return Ok(None);
            }
            address_bar |= el.class == "LocationBarView";
            let next = uia.walker.GetNextSiblingElementBuildCache(&k, &uia.one).ok();
            let go_in = enter(&el.class);
            out.push(el);
            if go_in {
                stack.push((k, out.len() - 1));
            }
            child = next;
        }
    }
    Ok(address_bar.then_some(out))
}

/// What a control is for the shared rules (`spots::Role`), by its UI Automation control type.
pub(super) fn role(kind: i32) -> Role {
    let is = |types: &[UIA_CONTROLTYPE_ID]| types.iter().any(|t| t.0 == kind);
    if is(&[UIA_EditControlTypeId, UIA_ComboBoxControlTypeId]) {
        Role::Field
    } else if is(&[UIA_ButtonControlTypeId, UIA_SplitButtonControlTypeId]) {
        Role::Button
    } else if is(&[
        UIA_CheckBoxControlTypeId,
        UIA_RadioButtonControlTypeId,
        UIA_HyperlinkControlTypeId,
        UIA_MenuItemControlTypeId,
        UIA_SpinnerControlTypeId,
        UIA_TabItemControlTypeId,
        UIA_HeaderItemControlTypeId,
    ]) {
        Role::Control
    } else if is(&[UIA_SliderControlTypeId, UIA_ProgressBarControlTypeId]) {
        Role::Track
    } else if is(&[UIA_ListItemControlTypeId, UIA_TreeItemControlTypeId, UIA_DataItemControlTypeId]) {
        Role::Item
    } else if is(&[UIA_ImageControlTypeId]) {
        Role::Image
    } else if is(&[UIA_TextControlTypeId]) {
        Role::Label
    } else if is(&[UIA_DocumentControlTypeId]) {
        Role::Document
    } else if is(&[
        UIA_GroupControlTypeId,
        UIA_PaneControlTypeId,
        UIA_CustomControlTypeId,
        UIA_ListControlTypeId,
        UIA_TreeControlTypeId,
        UIA_DataGridControlTypeId,
        UIA_TableControlTypeId,
        UIA_TabControlTypeId,
        UIA_CalendarControlTypeId,
        UIA_SemanticZoomControlTypeId,
        UIA_WindowControlTypeId,
    ]) {
        Role::Container
    } else if is(&[UIA_ToolBarControlTypeId, UIA_AppBarControlTypeId, UIA_StatusBarControlTypeId, UIA_HeaderControlTypeId]) {
        Role::Bar
    } else if is(&[UIA_SeparatorControlTypeId]) {
        Role::Line
    } else {
        // The title bar, menus, scroll bars and their thumbs, tooltips.
        Role::Other
    }
}

/// Whether a page's read (`page::read`) goes into an element's children: what holds others
/// (groups, panes, lists and their rows, tables, documents and frames), not what is read whole
/// (text, fields, buttons, links, pictures, menus, scroll bars).
pub(super) fn descend(kind: i32) -> bool {
    matches!(role(kind), Role::Container | Role::Bar | Role::Item | Role::Document)
}

/// Of these a page's read takes in what is right in them, though not deeper: whether a link or a button is drawn as a box
/// shows by the room around its words.
pub(super) const TAKES_IN: [UIA_CONTROLTYPE_ID; 3] = [UIA_HyperlinkControlTypeId, UIA_ButtonControlTypeId, UIA_SplitButtonControlTypeId];

pub(super) fn takes_in(kind: i32) -> bool {
    TAKES_IN.iter().any(|t| t.0 == kind)
}

/// What an element with such an inside is: one whose inside wasn't read (a page's read is capped) is `Role::Other`, kept
/// free, never a top. A page's text box that holds its words in parts of their own is only that line of words when it is
/// lower than `one_line`: the box around it (a chat's) the page doesn't tell of.
fn role_of(kind: i32, unread: bool, worded: bool, height: i32, one_line: i32) -> Role {
    if unread {
        Role::Other
    } else if worded && height < one_line {
        Role::Label
    } else {
        role(kind)
    }
}

/// A window's or a page's elements as the shared rules see them (`spots::window_spots`), on a screen with so many pixels
/// to a unit.
pub(super) fn parts(els: &[El], unit: f64) -> Vec<Part> {
    let one_line = (ONE_LINE as f64 * unit).round() as i32;
    els.iter()
        .map(|e| Part {
            role: role_of(e.kind, e.unread, e.worded, e.rect.height(), one_line),
            rect: e.rect,
            parent: e.parent,
            hidden: e.offscreen,
            password: e.password,
            search: e.searchy,
            text: e.has_text,
            id: e.id,
            page: false,
            clipped: clipped(els, e),
            covered: Covered::default(),
        })
        .collect()
}

/// What shows only as much of what it holds as fits into it.
const SCROLLS: [UIA_CONTROLTYPE_ID; 4] = [UIA_ListControlTypeId, UIA_TreeControlTypeId, UIA_DataGridControlTypeId, UIA_DocumentControlTypeId];

/// Whether an element's top and its bottom are cut off: they lie outside something that scrolls (`SCROLLS`), which shows a part of it.
fn clipped(els: &[El], e: &El) -> [bool; 2] {
    let (mut cut, mut at) = ([false; 2], e.parent);
    while let Some(holder) = at.map(|k| &els[k]) {
        if SCROLLS.iter().any(|t| t.0 == holder.kind) && holder.rect.intersect(&e.rect).is_some() {
            cut = [cut[0] || e.rect.top < holder.rect.top, cut[1] || e.rect.bottom > holder.rect.bottom];
        }
        at = holder.parent;
    }
    cut
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_control_type_has_a_role() {
        use Role::*;
        let cases = [
            (UIA_EditControlTypeId, Field),
            (UIA_ComboBoxControlTypeId, Field),
            (UIA_ButtonControlTypeId, Button),
            (UIA_SplitButtonControlTypeId, Button),
            (UIA_CheckBoxControlTypeId, Control),
            (UIA_HyperlinkControlTypeId, Control),
            (UIA_TabItemControlTypeId, Control),
            (UIA_ProgressBarControlTypeId, Track),
            (UIA_SliderControlTypeId, Track),
            (UIA_ListItemControlTypeId, Item),
            (UIA_TreeItemControlTypeId, Item),
            (UIA_DataItemControlTypeId, Item),
            (UIA_ImageControlTypeId, Image),
            (UIA_TextControlTypeId, Label),
            (UIA_DocumentControlTypeId, Document),
            (UIA_GroupControlTypeId, Container),
            (UIA_PaneControlTypeId, Container),
            (UIA_CustomControlTypeId, Container),
            (UIA_ListControlTypeId, Container),
            (UIA_WindowControlTypeId, Container),
            (UIA_StatusBarControlTypeId, Bar),
            (UIA_ToolBarControlTypeId, Bar),
            (UIA_AppBarControlTypeId, Bar),
            (UIA_HeaderControlTypeId, Bar),
            (UIA_TitleBarControlTypeId, Other),
            (UIA_MenuBarControlTypeId, Other),
            (UIA_ScrollBarControlTypeId, Other),
            (UIA_ThumbControlTypeId, Other),
        ];
        for (kind, expected) in cases {
            assert_eq!(role(kind.0), expected, "control type {}", kind.0);
        }
        assert_eq!(role(0), Other);
    }

    #[test]
    fn a_row_scrolled_half_out_of_its_list_has_no_line_where_it_is_cut() {
        use super::super::super::spots::{window_spots, Find, Measure};
        use super::super::super::Rect;
        use ::windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

        // (Any element does: only what is told of it here counts.)
        let element = unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            Uia::new().expect("UI Automation").automation.GetRootElement().expect("the desktop")
        };
        let el = |kind: UIA_CONTROLTYPE_ID, rect, parent, id| El {
            kind: kind.0,
            rect,
            parent,
            offscreen: false,
            password: false,
            has_text: false,
            searchy: false,
            class: String::new(),
            web: None,
            unread: false,
            worded: false,
            id,
            element: element.clone(),
        };
        let window = Rect::new(0, 0, 1000, 800);
        // A picture in the first row and one in the last, both rows cut; the row between them whole.
        let els = [
            el(UIA_WindowControlTypeId, window, None, 1),
            el(UIA_ListControlTypeId, Rect::new(100, 200, 900, 700), Some(0), 2),
            el(UIA_ListItemControlTypeId, Rect::new(100, 100, 900, 300), Some(1), 3),
            el(UIA_ImageControlTypeId, Rect::new(120, 150, 420, 280), Some(2), 4),
            el(UIA_ListItemControlTypeId, Rect::new(100, 300, 900, 500), Some(1), 5),
            el(UIA_ListItemControlTypeId, Rect::new(100, 500, 900, 750), Some(1), 6),
            el(UIA_ImageControlTypeId, Rect::new(120, 720, 420, 740), Some(5), 7),
        ];
        let parts = parts(&els, 1.0);
        let cut: Vec<_> = parts.iter().map(|p| p.clipped).collect();
        // (The last picture lies wholly outside the list, so nothing of it is cut.)
        assert_eq!(cut, [[false; 2], [false; 2], [true, false], [true, false], [false; 2], [false, true], [false; 2]]);
        let measure = Measure { unit: 1.0, size: 5.0 };
        let spots = window_spots(&parts, &window, measure, ("a.exe", "A"), Find { fields: true, edges: true, by_hand: true });
        assert!(spots.iter().all(|s| s.y != 100 && s.y != 150), "{spots:?}");
        let whole: Vec<Part> = parts.into_iter().map(|p| Part { clipped: [false; 2], ..p }).collect();
        let spots = window_spots(&whole, &window, measure, ("a.exe", "A"), Find { fields: true, edges: true, by_hand: true });
        assert!(spots.iter().any(|s| s.y == 100 || s.y == 150), "uncut, there would be a place: {spots:?}");
    }

    #[test]
    fn a_pages_text_box_as_low_as_a_line_is_only_its_words() {
        let edit = UIA_EditControlTypeId.0;
        assert_eq!(role_of(edit, false, true, 31, ONE_LINE), Role::Label, "a chat's box, a line high");
        assert_eq!(role_of(edit, false, true, 32, ONE_LINE), Role::Field, "with room around its words");
        assert_eq!(role_of(edit, false, false, 21, ONE_LINE), Role::Field, "a plain field");
        assert_eq!(role_of(edit, true, true, 24, ONE_LINE), Role::Other, "not read");
    }

    #[test]
    fn web_content_is_told_by_class_names() {
        // Top-level windows read only through the browser walk: Chrome, Edge, Electron, CEF.
        for class in ["Chrome_WidgetWin_1", "Chrome_WidgetWin_0", "Chrome_WidgetWin_2"] {
            assert!(chromium(class), "{class}");
        }
        for class in ["Notepad", "OpusApp", "CabinetWClass", "ApplicationFrameWindow", "CASCADIA_HOSTING_WINDOW_CLASS", "Chrome"] {
            assert!(!chromium(class), "{class}");
        }
        // Windows showing web content, at the top or inside: Chromium's (WebView2, Chrome, CEF)
        // have a switch for their page; Gecko's (Firefox, Thunderbird) and old MSHTML views'
        // are never read.
        for class in ["Chrome_WidgetWin_0", "Chrome_WidgetWin_1", "Chrome_RenderWidgetHostHWND", "CefBrowserWindow"] {
            assert_eq!(web_class(class), Some(Web::Chromium), "{class}");
        }
        for class in ["MozillaWindowClass", "MozillaDialogClass", "MozillaDropShadowWindowClass", "Internet Explorer_Server"] {
            assert_eq!(web_class(class), Some(Web::Sealed), "{class}");
        }
        for class in ["RichEditD2DPT", "NetUIHWND", "DirectUIHWND", "Windows.UI.Core.CoreWindow", "Intermediate D3D Window", "Notepad", "Internet Explorer", ""] {
            assert_eq!(web_class(class), None, "{class}");
        }
        // Both inside one window: never read.
        assert_eq!(Some(Web::Chromium).max(Some(Web::Sealed)), Some(Web::Sealed));
        // Elements a read met inside web content.
        for id in ["Chrome", "chrome"] {
            assert_eq!(web_framework(id), Some(Web::Chromium), "{id}");
        }
        assert_eq!(web_framework("Gecko"), Some(Web::Sealed));
        for id in ["Win32", "WPF", "XAML", "DirectUI", "WinForm", ""] {
            assert_eq!(web_framework(id), None, "{id}");
        }
    }

    #[test]
    fn a_page_is_read_into_what_holds_others_only() {
        for kind in [
            UIA_DocumentControlTypeId,
            UIA_GroupControlTypeId,
            UIA_PaneControlTypeId,
            UIA_ListControlTypeId,
            UIA_ListItemControlTypeId,
            UIA_TreeItemControlTypeId,
            UIA_TableControlTypeId,
            UIA_DataItemControlTypeId,
            UIA_ToolBarControlTypeId,
            UIA_CustomControlTypeId,
        ] {
            assert!(descend(kind.0), "control type {}", kind.0);
        }
        for kind in [
            UIA_TextControlTypeId,
            UIA_EditControlTypeId,
            UIA_ButtonControlTypeId,
            UIA_HyperlinkControlTypeId,
            UIA_ImageControlTypeId,
            UIA_MenuControlTypeId,
            UIA_ScrollBarControlTypeId,
            UIA_CheckBoxControlTypeId,
        ] {
            assert!(!descend(kind.0), "control type {}", kind.0);
        }
    }

    #[test]
    fn the_walk_enters_only_the_browsers_own_views() {
        // Chrome's and Edge's (as Edge 156 names them).
        for class in [
            "BrowserRootView",
            "BrowserView",
            "ToolbarView",
            "LocationBarView",
            "HorizontalTabStripRegionViewOld",
            "TabStrip",
            "TabContainerImpl",
            "EdgeBrowserFrameViewWin",
            "EdgeToolbarView",
            "EdgeTabStripRegionView",
            "EdgeTabStrip",
            "EdgeTabContainerImpl",
        ] {
            assert!(enter(class), "{class}");
        }
        // Where the page is (Edge's sidebar split holds it and its Copilot pane), and anything
        // unknown: never.
        for class in [
            "MultiContentsView",
            "SidebarContentsSplitView",
            "Chrome_WidgetWin_1",
            "Chrome_RenderWidgetHostHWND",
            "ContentsWebView",
            "TopContainerOverlayView",
            "EdgeTab",
            "View",
            "",
        ] {
            assert!(!enter(class), "{class}");
        }
    }
}
