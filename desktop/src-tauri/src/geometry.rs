//! The one rectangle type of the app: desktop coordinates (physical pixels on Windows, see
//! `system`), y growing downwards, `right` and `bottom` exclusive.

use serde::Serialize;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl Rect {
    pub const fn new(left: i32, top: i32, right: i32, bottom: i32) -> Rect {
        Rect { left, top, right, bottom }
    }
    pub const fn width(&self) -> i32 {
        self.right - self.left
    }
    pub const fn height(&self) -> i32 {
        self.bottom - self.top
    }
    pub const fn is_empty(&self) -> bool {
        self.right <= self.left || self.bottom <= self.top
    }
    /// The overlapping part, or `None` when they only touch or don't meet.
    pub fn intersect(&self, other: &Rect) -> Option<Rect> {
        let r = Rect::new(
            self.left.max(other.left),
            self.top.max(other.top),
            self.right.min(other.right),
            self.bottom.min(other.bottom),
        );
        if r.is_empty() { None } else { Some(r) }
    }
    /// Whether `other` lies completely inside this rectangle.
    pub const fn contains(&self, other: &Rect) -> bool {
        self.left <= other.left && self.top <= other.top && self.right >= other.right && self.bottom >= other.bottom
    }
    /// Whether the pixel at (x, y) is inside.
    pub const fn contains_point(&self, x: i32, y: i32) -> bool {
        x >= self.left && x < self.right && y >= self.top && y < self.bottom
    }
}

#[cfg(test)]
mod tests {
    use super::Rect;

    #[test]
    fn points_on_the_far_edges_are_outside() {
        let r = Rect::new(-1920, 0, 0, 1080);
        assert!(r.contains_point(-1920, 0) && r.contains_point(-1, 1079));
        assert!(!r.contains_point(0, 500) && !r.contains_point(-5, 1080));
    }

    #[test]
    fn touching_rectangles_do_not_intersect() {
        let a = Rect::new(0, 0, 100, 100);
        assert_eq!(a.intersect(&Rect::new(100, 0, 200, 100)), None);
        assert_eq!(a.intersect(&Rect::new(50, 50, 200, 200)), Some(Rect::new(50, 50, 100, 100)));
        assert!(a.contains(&Rect::new(10, 10, 100, 100)) && !a.contains(&Rect::new(10, 10, 101, 100)));
    }
}
