// The menu's icons, in a field of 16 by 16 and in the color of the text beside them. Lines (class l) are as wide as the look says.
const line = d => `<path class="l" d="${d}"/>`, ring = (x, y, r) => `<circle class="l" cx="${x}" cy="${y}" r="${r}"/>`, dot = (x, y, r = 1.35) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`;
const make = line('M3 13l.7-3L10.8 2.9a1.3 1.3 0 0 1 1.9 0l.4.4a1.3 1.3 0 0 1 0 1.9L6 12.3 3 13z');
export const ICONS = {
  play: '<path fill="currentColor" d="M5 3.2v9.6c0 .5.5.8.9.5l7.3-4.8c.4-.3.4-.8 0-1.1L5.9 2.7c-.4-.3-.9 0-.9.5z"/>', stop: '<rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/>',
  back: line('M10 3 5 8l5 5'), open: line('M6 3l5 5-5 5'), choose: line('M5 6l3-3 3 3M5 10l3 3 3-3'),
  plus: line('M8 3v10M3 8h10'), away: line('M4.4 4.4l7.2 7.2M11.6 4.4l-7.2 7.2'), check: line('M3.3 8.4 6.5 11.5 12.7 4.6'),
  everyone: line('M2 7.5h4.5V12H2zM9.5 4H14v8H9.5zM1 14.5h14'),
  make, change: make,                        // (`change`: as today's menu calls it, whose lines are shown here, too: ui/dom.js)
  settings: line('M2 4.7h6.7M12.7 4.7H14M2 11.3h1.3M7.3 11.3H14') + ring(10.7, 4.7, 2) + ring(5.3, 11.3, 2),
  hide: line('M2 6.5c1.4 2.1 3.5 3.3 6 3.3s4.6-1.2 6-3.3M8 9.8v2.7M4.3 9l-1.5 2.1M11.7 9l1.5 2.1'),
  seen: line('M1.8 8s2.3-4.2 6.2-4.2S14.2 8 14.2 8 11.9 12.2 8 12.2 1.8 8 1.8 8z') + ring(8, 8, 1.8),
  search: ring(7, 7, 4.5) + line('M10.4 10.4 14 14'), more: dot(3.5, 8) + dot(8, 8) + dot(12.5, 8),
  special: '<path fill="currentColor" d="M8 1.6l1.9 4.1 4.5.5-3.3 3 .9 4.4L8 11.4 4 13.6l.9-4.4-3.3-3 4.5-.5z"/>',
  file: line('M4 2.5h5l3 3v8H4zM9 2.5v3h3'), undo: line('M3.2 6.2h6a3.4 3.4 0 0 1 0 6.8H6M5.8 3.4 3 6.2 5.8 9'),
  still: ring(8, 8, 6) + line('M6.5 6v4M9.5 6v4'), stopped: line('M8 2.6 14.4 13.4H1.6zM8 6.8v2.8') + dot(8, 11.4, 0.9),
};
