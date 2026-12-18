// Background worlds for Dot Pop. Tweak MILESTONE or the THEMES list freely.
// The drifting shapes themselves live in js/backdrop.js.

/** Points needed to move on to the next world. */
export const MILESTONE = 100;

/** Worlds cycle in this order. `shape` picks the drifting background shapes. */
export const THEMES = [
  { label: 'Sunny sky!',     bg: 'linear-gradient(180deg,#86cfff 0%,#c4eaff 60%,#fff2c9 100%)', shape: 'cloud' },
  { label: 'Under the sea!', bg: 'linear-gradient(180deg,#3fd0e0 0%,#1b93c9 55%,#155a96 100%)', shape: 'bubble' },
  { label: 'Outer space!',   bg: 'radial-gradient(120% 90% at 50% 10%,#3b3a8c 0%,#1a1b4b 55%,#0c0d2a 100%)', shape: 'star' },
  { label: 'Candy land!',    bg: 'linear-gradient(160deg,#ffd3ea 0%,#e6d6ff 50%,#cff2ff 100%)', shape: 'heart' },
  { label: 'Forest!',        bg: 'linear-gradient(180deg,#c6f0a6 0%,#76c870 60%,#3c9150 100%)', shape: 'leaf' },
  { label: 'Sunset!',        bg: 'linear-gradient(180deg,#ff8f70 0%,#ffbd66 50%,#ffe6a1 100%)', shape: 'sparkle' },
];
