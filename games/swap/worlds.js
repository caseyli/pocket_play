// Dot Swap tunables: background worlds, milestone, and the shape each colour sits in.
// The drifting background shapes are drawn by js/backdrop.js.

/** Dots cleared to move on to the next world. */
export const MILESTONE = 60;

/** Worlds cycle in this order. `shape` picks the drifting background shapes (see js/backdrop.js). */
export const WORLDS = [
  { label: 'Balloons!',    bg: 'linear-gradient(180deg,#9fd8ff 0%,#d7ecff 55%,#ffe3f1 100%)', shape: 'balloon' },
  { label: 'Snowy day!',   bg: 'linear-gradient(180deg,#6f9fd8 0%,#9cc3ec 55%,#d9ecfb 100%)', shape: 'snow' },
  { label: 'Deep sea!',    bg: 'linear-gradient(180deg,#2bb8c9 0%,#167fb0 55%,#0f4a80 100%)', shape: 'bubble' },
  { label: 'Starry night!', bg: 'radial-gradient(120% 90% at 50% 10%,#4a3f9c 0%,#221c5a 55%,#100c30 100%)', shape: 'star' },
  { label: 'Garden!',      bg: 'linear-gradient(180deg,#d9f5a6 0%,#94d777 55%,#4fa95b 100%)', shape: 'leaf' },
  { label: 'Candy!',       bg: 'linear-gradient(160deg,#ffc9e4 0%,#f0d2ff 50%,#d2f0ff 100%)', shape: 'heart' },
];

/**
 * The shape behind each dot, by colour index (same order as DOT_COLORS: red, blue, yellow, green, purple).
 * Shape + colour together keep the pieces easy to tell apart for colour-blind players.
 */
export const TILE_SHAPES = ['heart', 'square', 'star', 'flower', 'diamond'];
