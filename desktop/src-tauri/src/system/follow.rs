//! For the tests: whether the places in a page follow a panel that opens over its lines, or lies there from the start, and closes
//! again. A made-up page, what of it shows when, and the verdict on the places that were told meanwhile (as `desktop/tests/lines/live.mjs` has it for the
//! browsers of a Mac). On Windows the page opens in a browser (`windows_apps/live.rs`); `covered.rs` tries it on a made-up one.

use super::Rect;

/// What the page has besides its panel: a field, two rows of pictures, and two buttons below that the panel leaves free.
pub const THINGS: [(&str, Rect); 11] = [
    ("field", Rect::new(40, 50, 440, 86)),
    ("picture", Rect::new(40, 150, 200, 260)),
    ("picture", Rect::new(240, 150, 400, 260)),
    ("picture", Rect::new(440, 150, 600, 260)),
    ("picture", Rect::new(640, 150, 800, 260)),
    ("picture", Rect::new(40, 340, 200, 450)),
    ("picture", Rect::new(240, 340, 400, 450)),
    ("picture", Rect::new(440, 340, 600, 450)),
    ("picture", Rect::new(640, 340, 800, 450)),
    ("button", Rect::new(40, 550, 240, 590)),
    ("button", Rect::new(300, 550, 500, 590)),
];
/// The panel, which nothing names, and what is in it, at other heights.
pub const PANEL: Rect = Rect::new(20, 30, 860, 480);
pub const IN_PANEL: [(&str, Rect); 3] = [("picture", Rect::new(60, 110, 300, 210)), ("picture", Rect::new(60, 300, 300, 400)), ("button", Rect::new(400, 210, 800, 250))];

/// How long the page shows before the panel opens, how long it is open, and how long it is looked at after that, in milliseconds.
pub const CLOSED: u64 = 30_000;
pub const OPEN: u64 = 15_000;
pub const AFTER: u64 = 17_000;
/// How long the panel is open that is there from the start: that page has only the last two of its three titles.
pub const WAITS: u64 = 20_000;
/// The page's title in each of the three.
pub const TITLES: [&str; 3] = ["Before", "Open", "After"];

/// So long after it opened companions choose none of the places it hides any more, and so long after it closed all are back.
const SAFE: u64 = 3000;
const BACK: u64 = 12_000;
/// The page changes first and its window's title after it, by so much at most.
const TITLE: u64 = 1000;
/// Which part of the places that companions choose has to be on a line.
const ENOUGH: f64 = 0.9;

/// A place in the page, from its top left corner. `free`: companions choose it themselves.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place {
    pub x1: i32,
    pub x2: i32,
    pub y: i32,
    pub free: bool,
}

impl Place {
    /// Whether it is on the top of something that shows then, but for a tenth of it.
    fn seen(&self, open: bool) -> bool {
        let covered = |r: &Rect| open && PANEL.contains(r);
        let shows = THINGS.iter().map(|(_, r)| r).filter(|r| !covered(r)).chain(IN_PANEL.iter().map(|(_, r)| r).filter(|_| open));
        let on: i32 = shows.filter(|r| (r.top - self.y).abs() <= 2).map(|r| (r.right.min(self.x2) - r.left.max(self.x1)).max(0)).sum();
        on * 10 >= (self.x2 - self.x1) * 9
    }

    fn hidden(&self) -> bool {
        self.seen(false) && !self.seen(true)
    }

    fn there(&self, places: &[Place]) -> bool {
        places.iter().any(|p| p.free && (p.y - self.y).abs() <= 2 && p.x1 < self.x2 && self.x1 < p.x2)
    }
}

/// The places as they were told while the page had one of its titles: from how many milliseconds after it got it, and which.
/// The first ones after a change are those from before it, at 0.
pub type Told = Vec<(u64, Vec<Place>)>;

/// The page has its title number `k` now, and had the one before for `shown` milliseconds. It had changed a moment before that,
/// and the finder may have seen it: what was told last under the old title counts for the new one.
pub fn turned(told: &mut [Told; 3], k: usize, shown: u64) {
    if k == 0 {
        return told[0].push((0, Vec::new()));
    }
    let before = &mut told[k - 1];
    let kept = before.iter().take_while(|(after, _)| *after == 0 || after + TITLE < shown).count();
    let early = before.split_off(kept);
    let last = before.last().map(|(_, places)| places.clone()).unwrap_or_default();
    told[k] = std::iter::once(last).chain(early.into_iter().map(|(_, places)| places)).map(|places| (0, places)).collect();
}

/// Since when it holds to the end.
fn since(told: &Told, holds: impl Fn(&[Place]) -> bool) -> Option<u64> {
    let last = told.iter().rposition(|(_, places)| !holds(places));
    told.get(last.map_or(0, |k| k + 1)).map(|(after, _)| *after)
}

/// What was seen, and what of it is wrong. `from_start`: the page opened with the panel over it.
pub fn verdict(told: &[Told; 3], from_start: bool) -> (Vec<String>, Vec<String>) {
    let (mut seen, mut wrong) = (Vec::new(), Vec::new());
    let ms = |t: Option<u64>| t.map_or("never".to_string(), |t| format!("after {t} ms"));
    let known: Vec<Place> = if from_start {
        // (Nobody saw it without the panel: what it has is what has to be there once that closed.)
        THINGS.iter().map(|(_, r)| Place { x1: r.left, x2: r.right, y: r.top, free: true }).collect()
    } else {
        told[0].last().map(|(_, places)| places.iter().filter(|p| p.free).copied().collect()).unwrap_or_default()
    };
    let hidden: Vec<Place> = known.iter().filter(|p| p.hidden()).copied().collect();
    let opens = &told[usize::from(from_start)];
    let first = opens.iter().find(|(_, places)| places.iter().any(|p| p.free)).map(|(after, _)| *after);
    if from_start {
        seen.push(format!("the page opened with the panel over it: the first place that companions choose {}", ms(first)));
    } else {
        let all = since(opens, |places| known.iter().all(|k| k.there(places)));
        seen.push(format!("the page opened: the first place that companions choose {}, all {} {}", ms(first), known.len(), ms(all)));
    }
    if hidden.len() < 3 {
        wrong.push(format!("the panel hides only {} places that companions choose, so this shows nothing", hidden.len()));
    }
    for ((title, told), open) in TITLES.iter().zip(told).zip([false, true, false]).skip(usize::from(from_start)) {
        let free: Vec<&Place> = told.last().iter().flat_map(|(_, places)| places).filter(|p| p.free).collect();
        let right = free.iter().filter(|p| p.seen(open)).count();
        seen.push(format!("{title}: in the end {right} of {} places that companions choose are on a line", free.len()));
        if free.is_empty() || (right as f64) < free.len() as f64 * ENOUGH {
            wrong.push(format!("{title}: {right} of {} places that companions choose are on a line", free.len()));
        }
    }
    let chosen = |places: &[Place]| places.iter().filter(|p| p.free && p.hidden()).count();
    let (safe, gone) = (since(&told[1], |places| chosen(places) == 0), since(&told[1], |places| !places.iter().any(Place::hidden)));
    let how = if from_start {
        let most = told[1].iter().map(|(_, places)| chosen(places)).max().unwrap_or_default();
        format!("the panel lies over {} lines from the start: {most} places there chosen at most", hidden.len())
    } else {
        let noticed = told[1].iter().find(|(_, places)| chosen(places) < hidden.len()).map(|(after, _)| *after);
        format!("the panel opened over {} of them: noticed {}", hidden.len(), ms(noticed))
    };
    seen.push(format!("{how}, chosen by nobody {}, gone by hand too {}", ms(safe), ms(gone)));
    if safe.is_none_or(|t| t > SAFE) {
        wrong.push(format!("companions choose places the panel hides, {}", safe.map_or("to the end".into(), |t| format!("for {t} ms"))));
    }
    let back = since(&told[2], |places| hidden.iter().all(|p| p.there(places)));
    seen.push(format!("the panel closed: all back {}", ms(back)));
    if back.is_none_or(|t| t > BACK) {
        wrong.push(format!("the panel closed: all places back {}, not within {BACK} ms", ms(back)));
    }
    (seen, wrong)
}

/// The page. Its panel opens and closes by itself, or is open `from_start` and only closes, and its title says so.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn html(from_start: bool) -> String {
    let at = |r: &Rect, from: (i32, i32)| format!("left:{}px;top:{}px;width:{}px;height:{}px", r.left - from.0, r.top - from.1, r.width(), r.height());
    let draw = |things: &[(&str, Rect)], from: (i32, i32)| {
        let one = |(kind, r): &(&str, Rect)| match *kind {
            "field" => format!("<input type=search aria-label=Search style=\"{}\">", at(r, from)),
            "button" => format!("<button style=\"{}\">Button</button>", at(r, from)),
            _ => format!("<img alt=Picture src=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='{0}' height='{1}'%3E%3Crect width='{0}' height='{1}' fill='teal'/%3E%3C/svg%3E\" style=\"{2}\">", r.width(), r.height(), at(r, from)),
        };
        things.iter().map(one).collect::<String>()
    };
    let (page, panel) = (draw(&THINGS, (0, 0)), draw(&IN_PANEL, (PANEL.left, PANEL.top)));
    let [before, open, after] = TITLES;
    let style = "*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:#fff}img,input,button{position:absolute;margin:0}#panel{position:absolute;background:#eee}";
    let (title, hidden, opens, closes) = if from_start {
        (open, "", String::new(), WAITS)
    } else {
        (before, "hidden", format!("setTimeout(now, {CLOSED}, false, '{open}');"), CLOSED + OPEN)
    };
    format!(
        "<!doctype html><html lang=en><meta charset=utf-8><title>{title}</title><style>{style}</style>{page}<div id=panel {hidden} style=\"{}\">{panel}</div>\
         <script>const now = (hidden, title) => {{ panel.hidden = hidden; document.title = title; }}; \
         onload = () => {{ {opens} setTimeout(now, {closes}, true, '{after}'); }};</script></html>",
        at(&PANEL, (0, 0))
    )
}
