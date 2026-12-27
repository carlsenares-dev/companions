//! The visible lines of a text view, read over as many turns as it takes. All text views of a window share one turn's time: when that is
//! over, what was read stays, and the next turn goes on there, first with the view after the last one served. How a view is asked for its
//! lines is each system's own (`macos/apps/text.rs`, `windows_apps/uia.rs`).

use std::time::Instant;

use super::spots::{full_rows, line_seats, merge_lines, scrolled};
use super::{Rect, Spot};

/// So many ranges of a view are read at most, and so many rectangles of all of them.
pub const MOST: usize = 2000;

/// What is known of a text view's lines. They come in ranges: one a line, or however the app divides its text.
#[derive(Debug, Default)]
pub struct Lines {
    /// The rectangles of each range, from the top. One that this round didn't come to yet has those of the last.
    rects: Vec<Vec<Rect>>,
    /// The first range that this round didn't come to yet, and how many were read since the view last scrolled.
    next: usize,
    known: usize,
    /// The view's turn is still to come, or to go on.
    pub due: bool,
    /// Something changed since this round began, or the view was lost: another one follows.
    pub again: bool,
    /// The lines as last told (to tell a scroll from typing), the generation of the places' ids, and the places at their ends.
    lines: Vec<Rect>,
    generation: u32,
    pub seats: Vec<Spot>,
    /// Every line is as wide as the text (a terminal's rows), so there are no line ends to sit at: not read again until the window is
    /// looked at again.
    pub full_rows: bool,
}

impl Lines {
    /// The view is to be read, or to be looked at whether it changed.
    pub fn ask(&mut self) {
        self.due = !self.full_rows;
    }

    /// Whether a round began and isn't over.
    pub fn pending(&self) -> bool {
        self.next < self.rects.len()
    }

    /// A round begins: so many ranges show now. What is known of them stays until they are read.
    pub fn begin(&mut self, count: usize) {
        (self.next, self.again) = (0, false);
        self.count(count);
    }

    fn count(&mut self, count: usize) {
        self.rects.resize(count.min(MOST), Vec::new());
        (self.next, self.known) = (self.next.min(self.rects.len()), self.known.min(self.rects.len()));
    }

    /// So many ranges show now, the first of them there (None: it couldn't be told). If it was elsewhere the view scrolled, and nothing
    /// known of it counts. Then the round goes on, or the next one begins, with that range read.
    #[cfg_attr(not(windows), allow(dead_code))] // (a Mac tells where a view's text begins without its lines: `text::glance`)
    pub fn resume(&mut self, count: usize, first: Option<Vec<Rect>>) {
        if self.known > 0 && first.as_ref().is_some_and(|f| *f != self.rects[0]) {
            self.forget();
        }
        if self.pending() {
            self.count(count);
        } else {
            self.begin(count);
        }
        if self.next == 0 && self.pending() {
            self.read(first.unwrap_or_default());
        }
    }

    /// The next range is there.
    fn read(&mut self, rects: Vec<Rect>) {
        self.rects[self.next] = rects;
        self.next += 1;
        self.known = self.known.max(self.next);
    }

    /// Reads range after range until the round or the time is over, one at least. `read` gets a range's number and how many rectangles
    /// there is room for; a range it has nothing of is an empty one, and only what ends the turn is an error.
    pub fn go_on<E>(&mut self, deadline: Instant, mut read: impl FnMut(usize, usize) -> Result<Vec<Rect>, E>) -> Result<(), E> {
        let mut room = MOST.saturating_sub(self.rects[..self.next].iter().map(Vec::len).sum());
        while self.pending() {
            let mut rects = read(self.next, room)?;
            rects.truncate(room);
            room -= rects.len();
            self.read(rects);
            if room == 0 {
                self.count(self.next);
            }
            if Instant::now() >= deadline {
                break;
            }
        }
        Ok(())
    }

    /// The view scrolled, or was moved in its window: its ranges are others now.
    pub fn forget(&mut self) {
        self.rects.clear();
        (self.next, self.known) = (0, 0);
    }

    /// The view couldn't be read: nobody goes to its lines any more until they are, all of them, whether it says that something changed
    /// or not.
    fn lose(&mut self) {
        self.forget();
        self.seats.clear();
        (self.due, self.again) = (false, true);
    }

    /// The places at the ends of the lines known by now. `shown`: the part of the view that shows, which is the window's text view number
    /// `k`; `s`: desktop units per pixel of a companion at its default size.
    pub fn tell(&mut self, shown: &Rect, s: f64, k: usize, app: (&str, &str)) {
        let lines = merge_lines(&self.rects.concat(), shown);
        if scrolled(&self.lines, &lines) {
            self.generation = self.generation.wrapping_add(1);
        }
        self.lines = lines;
        let rows = full_rows(&self.lines, shown);
        self.full_rows = rows && !self.pending();
        self.seats = if rows { Vec::new() } else { line_seats(&self.lines, shown, s, k, self.generation, app) };
        // What is under the last line isn't known yet, so nobody's legs go there.
        if let Some(last) = self.lines.last().filter(|_| self.known < self.rects.len()) {
            self.seats.retain(|seat| seat.y < last.top);
        }
    }

    /// Moved with its window.
    pub fn shift(&mut self, dx: i32, dy: i32) {
        let by = |r: &mut Rect| *r = Rect::new(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy);
        self.rects.iter_mut().flatten().chain(&mut self.lines).for_each(by);
        for seat in &mut self.seats {
            (seat.x1, seat.x2, seat.y) = (seat.x1 + dx, seat.x2 + dx, seat.y + dy);
        }
    }
}

/// One turn for a window's text views (`lines` of each) that are due, from number `first` on, which it leaves at the one to begin the next
/// with. At least one is served, the others while there is time. `read` reads on in one. If that fails nothing of the view is left; if
/// its app doesn't even answer (`gone`) no other is asked, and those that were due have nothing left either.
pub fn turn<V, E>(
    views: &mut [V],
    first: &mut usize,
    deadline: Instant,
    lines: impl Fn(&mut V) -> &mut Lines,
    gone: impl Fn(&E) -> bool,
    mut read: impl FnMut(usize, &mut V) -> Result<(), E>,
) -> Option<E> {
    let (n, from) = (views.len(), *first);
    let (mut served, mut failed) = (false, None);
    for k in (0..n).map(|i| (from + i) % n) {
        if !lines(&mut views[k]).due {
            continue;
        }
        if served && Instant::now() >= deadline {
            break;
        }
        (served, *first) = (true, (k + 1) % n);
        match read(k, &mut views[k]) {
            Ok(()) => {
                let l = lines(&mut views[k]);
                l.due = !l.full_rows && (l.pending() || l.again);
            }
            Err(e) if gone(&e) => {
                views.iter_mut().map(&lines).filter(|l| l.due).for_each(Lines::lose);
                return Some(e);
            }
            Err(e) => {
                lines(&mut views[k]).lose();
                failed = Some(e);
            }
        }
    }
    failed
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    const VIEW: Rect = Rect::new(100, 100, 900, 1900);

    /// Line `k`: every second one is short, so there are places at the ends of the others.
    fn line(k: usize) -> Vec<Rect> {
        let top = 300 + 20 * k as i32;
        vec![Rect::new(100, top, if k % 2 == 0 { 800 } else { 200 }, top + 18)]
    }

    fn tell(lines: &mut Lines) -> usize {
        lines.tell(&VIEW, crate::system::DEFAULT_SIZE, 0, ("a", "A"));
        lines.seats.len()
    }

    /// One more turn whose time is over at once: it reads one range.
    fn one_more(lines: &mut Lines, read: impl FnMut(usize, usize) -> Result<Vec<Rect>, ()>) {
        lines.go_on(Instant::now(), read).unwrap();
    }

    #[test]
    fn what_a_turn_had_no_time_for_is_read_in_the_next_and_what_is_known_stays() {
        let mut lines = Lines::default();
        lines.begin(6);
        for k in 0..6usize {
            assert!(lines.pending());
            one_more(&mut lines, |i, _| Ok(line(i)));
            // Lines 0, 2 and 4 have a place, each once the line under it is known.
            assert_eq!(tell(&mut lines), k.div_ceil(2), "after range {k}");
        }
        assert!(!lines.pending());
        // Another round: the places stay while it lasts, with their ids.
        let ids = |l: &Lines| l.seats.iter().map(|s| s.id.clone()).collect::<Vec<_>>();
        let before = ids(&lines);
        lines.begin(6);
        for _ in 0..6 {
            one_more(&mut lines, |i, _| Ok(line(i)));
            tell(&mut lines);
            assert_eq!(ids(&lines), before);
        }
    }

    #[test]
    fn no_more_ranges_and_rectangles_than_two_thousand() {
        let far = Instant::now() + Duration::from_secs(60);
        let mut lines = Lines::default();
        lines.begin(5000);
        let mut asked = 0;
        lines.go_on::<()>(far, |_, _| { asked += 1; Ok(Vec::new()) }).unwrap();
        assert_eq!((asked, lines.pending()), (2000, false));
        // Three rectangles a range, over two turns.
        lines.begin(5000);
        let three = |k: usize, room: usize| -> Result<Vec<Rect>, ()> { Ok([line(k), line(k), line(k)].concat().into_iter().take(room).collect()) };
        one_more(&mut lines, three);
        assert!(lines.pending());
        one_more(&mut lines, three);
        lines.go_on::<()>(far, three).unwrap();
        assert_eq!((lines.rects.concat().len(), lines.rects.len(), lines.pending()), (2000, 667, false));
    }

    #[test]
    fn a_view_that_scrolled_in_the_middle_of_a_round_begins_anew() {
        let mut lines = Lines::default();
        lines.resume(6, Some(line(0)));
        one_more(&mut lines, |i, _| Ok(line(i)));
        // The first range is where it was: on with the third. One that can't be told changes nothing.
        lines.resume(6, Some(line(0)));
        assert_eq!((lines.next, lines.known), (2, 2));
        lines.resume(6, None);
        assert_eq!((lines.next, lines.known), (2, 2));
        lines.resume(6, Some(line(1)));
        assert_eq!((lines.next, lines.known), (1, 1));
        assert!(lines.rects[1..].iter().all(Vec::is_empty));
        // Fewer than were read already: the round is over.
        one_more(&mut lines, |i, _| Ok(line(i + 1)));
        lines.resume(2, Some(line(1)));
        assert_eq!((lines.pending(), lines.rects.len()), (false, 2));
        lines.resume(0, None);
        assert!(lines.rects.is_empty() && !lines.pending());
    }

    #[test]
    fn each_view_gets_its_turn_and_an_app_that_does_not_answer_is_asked_once() {
        let mut views: Vec<Lines> = (0..3).map(|_| Lines::default()).collect();
        let ask = |views: &mut Vec<Lines>| views.iter_mut().for_each(Lines::ask);
        let (mut first, over) = (0, Instant::now());
        ask(&mut views);
        // Each takes all the time there is, the first one for ever.
        let mut order = Vec::new();
        for _ in 0..5 {
            let failed = turn(&mut views, &mut first, over, |l| l, |_: &()| false, |k, l| {
                order.push(k);
                if !l.pending() {
                    l.begin(if k == 0 { 100 } else { 1 });
                }
                l.go_on(over, |i, _| Ok(line(i)))
            });
            assert!(failed.is_none());
        }
        assert_eq!(order, [0, 1, 2, 0, 0]);
        // One that fails is passed over; one that times out ends the turn, and what was due is gone.
        for l in &mut views {
            l.begin(3);
            l.go_on::<()>(over + Duration::from_secs(60), |i, _| Ok(line(i))).unwrap();
            assert_eq!(tell(l), 2);
        }
        let far = Instant::now() + Duration::from_secs(60);
        let mut asked = |views: &mut Vec<Lines>, timed_out: bool| {
            ask(views);
            (first, order) = (0, Vec::new());
            let failed = turn(views, &mut first, far, |l| l, |e| *e, |k, _| { order.push(k); if k == 1 { Err(timed_out) } else { Ok(()) } });
            (failed, order.clone(), views.iter().map(|l| l.seats.len()).collect::<Vec<_>>())
        };
        assert_eq!(asked(&mut views, false), (Some(false), vec![0, 1, 2], vec![2, 0, 2]));
        assert_eq!(asked(&mut views, true), (Some(true), vec![0, 1], vec![2, 0, 0]));
        // Both are to be read once more, whatever a look at them says.
        assert_eq!(views.iter().map(|l| (l.due, l.again)).collect::<Vec<_>>(), [(false, false), (false, true), (false, true)]);
    }
}
