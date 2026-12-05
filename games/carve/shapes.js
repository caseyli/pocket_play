// Dot Carve: the shapes you can carve, and how each one gets painted when it's done.
//
// The log spins on a lathe around a horizontal axis, so every shape is round about that axis:
// it's described by its radius along the log. profile(u) takes u from 0 (left end) to 1 (right end)
// and returns the radius as a fraction of the log's radius (0.1 - 1).
// paint(c, g) draws the finished colours. g gives: X(u) -> screen x, y0 (axis), R (log radius in px),
// r(u) (profile radius in px), len (log length in px). Paint is clipped to the shape; paintOutside()
// (optional) draws bits that stick out, like leaves, wings and flames.

// ---------- Tunables ----------
export const CUT_RATE = 1.6;        // how fast wood comes off (log radii per second) while the chisel touches it
export const CHISEL_HALF = 0.06;    // chisel width each side, as a fraction of the log length (generous for small hands)
export const CHISEL_REACH = 0.32;   // the blade cuts this far (log radii) beyond the fingertip, so small pushes still carve
export const FINISH_AT = 0.12;      // when only this much wood is left (12%), the rest smooths itself away: no hunting for tiny bits
export const CHOICES = 3;           // shapes offered each round

const MIN = 0.1;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, p) => a + (b - a) * clamp01(p);
const ell = (u, c, hw, h) => (Math.abs(u - c) < hw ? h * Math.sqrt(1 - ((u - c) / hw) ** 2) : 0);
const ends = (u, r) => (u < 0.035 || u > 0.965 ? MIN : Math.max(MIN, r)); // the lathe holds the log at both ends

const INK = '#1d2340';
function eye(c, x, y, r) {
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.fillStyle = INK; c.beginPath(); c.arc(x + r * 0.2, y + r * 0.1, r * 0.52, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x + r * 0.05, y - r * 0.12, r * 0.18, 0, 7); c.fill();
}
function smile(c, x, y, r) {
  c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.25); c.lineCap = 'round';
  c.beginPath(); c.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
}
// A vertical band from u1 to u2 across the whole shape (paint is clipped to the shape).
function band(c, g, u1, u2, col) { c.fillStyle = col; c.fillRect(g.X(u1), g.y0 - g.R * 1.2, g.X(u2) - g.X(u1), g.R * 2.4); }

export const SHAPES = [
  {
    id: 'rocket', name: 'Rocket',
    profile: (u) => ends(u, u < 0.2 ? lerp(0.85, 0.42, (u - 0.04) / 0.16) : u < 0.68 ? 0.42 : ell(u, 0.68, 0.28, 0.42)),
    paint(c, g) {
      band(c, g, 0, 1, '#f2f4fa');
      band(c, g, 0, 0.2, '#FF4D6D');
      band(c, g, 0.68, 1, '#FF4D6D');
      band(c, g, 0.6, 0.63, '#3A86FF');
      c.fillStyle = '#3A86FF'; c.beginPath(); c.arc(g.X(0.45), g.y0, g.R * 0.2, 0, 7); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = g.R * 0.06; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(g.X(0.43), g.y0 - g.R * 0.07, g.R * 0.06, 0, 7); c.fill();
    },
    paintOutside(c, g, t) { // flames out the back
      const f = 1 + Math.sin(t * 20) * 0.12;
      c.fillStyle = '#FFC93C';
      c.beginPath(); c.moveTo(g.X(0.035), g.y0 - g.R * 0.3); c.quadraticCurveTo(g.X(0.035) - g.R * 0.9 * f, g.y0, g.X(0.035), g.y0 + g.R * 0.3); c.fill();
      c.fillStyle = '#FF8C42';
      c.beginPath(); c.moveTo(g.X(0.035), g.y0 - g.R * 0.16); c.quadraticCurveTo(g.X(0.035) - g.R * 0.5 * f, g.y0, g.X(0.035), g.y0 + g.R * 0.16); c.fill();
    },
  },
  {
    id: 'carrot', name: 'Carrot',
    profile: (u) => ends(u, u < 0.12 ? 0.22 : u < 0.2 ? lerp(0.22, 0.62, (u - 0.12) / 0.08) : 0.62 * Math.pow(Math.max(0, 1 - (u - 0.2) / 0.76), 0.8)),
    paint(c, g) {
      band(c, g, 0, 0.13, '#2EC27E');
      band(c, g, 0.12, 1, '#ff8c42');
      c.strokeStyle = '#e0702a'; c.lineWidth = Math.max(2, g.R * 0.05); c.lineCap = 'round';
      for (const [u, s] of [[0.3, -1], [0.42, 1], [0.55, -1], [0.66, 1], [0.78, -1]]) {
        const h = g.r(u) * 0.55;
        c.beginPath(); c.moveTo(g.X(u) - h * 0.15, g.y0 + s * h * 0.25); c.lineTo(g.X(u) + h * 0.15, g.y0 + s * h * 0.95); c.stroke();
      }
    },
    paintOutside(c, g, t) { // leafy top
      const x = g.X(0.06);
      c.fillStyle = '#2EC27E';
      for (const a of [-0.55, 0, 0.55]) {
        const w = Math.sin(t * 3 + a * 4) * 0.05;
        c.save(); c.translate(x, g.y0); c.rotate(Math.PI + a + w);
        c.beginPath(); c.ellipse(g.R * 0.55, 0, g.R * 0.55, g.R * 0.16, 0, 0, 7); c.fill();
        c.restore();
      }
    },
  },
  {
    id: 'fish', name: 'Fish',
    profile: (u) => ends(u, u < 0.26 ? lerp(0.72, 0.18, (u - 0.04) / 0.22) : Math.max(0.18, ell(u, 0.61, 0.35, 0.72))),
    paint(c, g) {
      band(c, g, 0, 1, '#3A86FF');
      c.fillStyle = '#8DBBFF'; c.fillRect(g.X(0.27), g.y0 + g.R * 0.08, g.X(0.97) - g.X(0.27), g.R);
      for (const u of [0.45, 0.58]) band(c, g, u, u + 0.04, '#FFC93C');
      eye(c, g.X(0.84), g.y0 - g.R * 0.18, g.R * 0.15);
      smile(c, g.X(0.89), g.y0 + g.R * 0.04, g.R * 0.08);
    },
  },
  {
    id: 'sweet', name: 'Sweet',
    profile: (u) => ends(u, Math.max(ell(u, 0.5, 0.2, 0.72), u < 0.5 ? lerp(0.62, 0.16, (u - 0.04) / 0.26) : lerp(0.16, 0.62, (u - 0.7) / 0.26))),
    paint(c, g) {
      band(c, g, 0, 1, '#ffb3c8');
      band(c, g, 0.3, 0.7, '#FF4D6D');
      c.strokeStyle = '#ffffff'; c.lineWidth = g.R * 0.1; c.lineCap = 'round';
      for (let k = -2; k <= 2; k++) {
        c.beginPath(); c.moveTo(g.X(0.5) + k * g.R * 0.32 - g.R * 0.3, g.y0 - g.R); c.lineTo(g.X(0.5) + k * g.R * 0.32 + g.R * 0.3, g.y0 + g.R); c.stroke();
      }
      c.strokeStyle = '#ff8fab'; c.lineWidth = Math.max(1.5, g.R * 0.03);
      for (const u of [0.08, 0.14, 0.2, 0.8, 0.86, 0.92]) { c.beginPath(); c.moveTo(g.X(u), g.y0 - g.r(u)); c.lineTo(g.X(u), g.y0 + g.r(u)); c.stroke(); }
    },
  },
  {
    id: 'pencil', name: 'Pencil',
    profile: (u) => ends(u, u < 0.14 ? Math.min(0.4, 0.2 + (u - 0.035) * 6) : u < 0.74 ? 0.43 : lerp(0.43, 0.06, (u - 0.74) / 0.23)),
    paint(c, g) {
      band(c, g, 0, 0.14, '#ff9db0');
      band(c, g, 0.14, 0.2, '#c7cde0');
      band(c, g, 0.2, 0.74, '#FFC93C');
      c.fillStyle = '#e0a800'; c.fillRect(g.X(0.2), g.y0 - g.R * 0.15, g.X(0.74) - g.X(0.2), g.R * 0.08);
      c.fillRect(g.X(0.2), g.y0 + g.R * 0.1, g.X(0.74) - g.X(0.2), g.R * 0.08);
      band(c, g, 0.74, 1, '#f3d2a2');
      band(c, g, 0.9, 1, '#3a3f5a');
      c.strokeStyle = '#a9b2c8'; c.lineWidth = Math.max(1.5, g.R * 0.03);
      for (const u of [0.16, 0.18]) { c.beginPath(); c.moveTo(g.X(u), g.y0 - g.R); c.lineTo(g.X(u), g.y0 + g.R); c.stroke(); }
    },
  },
  {
    id: 'icecream', name: 'Ice cream',
    profile: (u) => ends(u, Math.max(ell(u, 0.24, 0.2, 0.78), u > 0.38 ? lerp(0.55, 0.06, (u - 0.4) / 0.56) : 0)),
    paint(c, g) {
      band(c, g, 0.38, 1, '#e8b26a');
      c.strokeStyle = '#c98a4b'; c.lineWidth = Math.max(1.5, g.R * 0.04);
      for (let k = 0; k < 7; k++) {
        const x = g.X(0.4) + k * g.R * 0.32;
        c.beginPath(); c.moveTo(x, g.y0 - g.R); c.lineTo(x + g.R * 0.9, g.y0 + g.R); c.stroke();
        c.beginPath(); c.moveTo(x, g.y0 + g.R); c.lineTo(x + g.R * 0.9, g.y0 - g.R); c.stroke();
      }
      c.fillStyle = '#ff9db0'; c.beginPath(); c.ellipse(g.X(0.24), g.y0, g.X(0.44) - g.X(0.24), g.R * 0.78, 0, 0, 7); c.fill();
      const cols = ['#3A86FF', '#FFC93C', '#2EC27E', '#ffffff', '#9D4EDD'];
      for (let k = 0; k < 14; k++) {
        const a = k * 2.4, d = 0.15 + (k % 5) * 0.13;
        c.save(); c.translate(g.X(0.24) + Math.cos(a) * d * (g.X(0.44) - g.X(0.24)), g.y0 + Math.sin(a) * d * g.R * 0.78); c.rotate(a);
        c.fillStyle = cols[k % cols.length]; c.fillRect(-g.R * 0.06, -g.R * 0.018, g.R * 0.12, g.R * 0.036);
        c.restore();
      }
    },
  },
  {
    id: 'caterpillar', name: 'Caterpillar',
    profile: (u) => ends(u, Math.max(0.12, ell(u, 0.14, 0.085, 0.5), ell(u, 0.3, 0.085, 0.52), ell(u, 0.46, 0.085, 0.54), ell(u, 0.62, 0.085, 0.56), ell(u, 0.8, 0.15, 0.72))),
    paint(c, g) {
      band(c, g, 0, 1, '#2EC27E');
      for (const u of [0.14, 0.46]) band(c, g, u - 0.085, u + 0.085, '#86E6B9');
      eye(c, g.X(0.77), g.y0 - g.R * 0.2, g.R * 0.14);
      eye(c, g.X(0.86), g.y0 - g.R * 0.2, g.R * 0.14);
      smile(c, g.X(0.815), g.y0 + g.R * 0.12, g.R * 0.14);
      c.fillStyle = '#ff9db0';
      c.beginPath(); c.arc(g.X(0.73), g.y0 + g.R * 0.15, g.R * 0.07, 0, 7); c.arc(g.X(0.9), g.y0 + g.R * 0.15, g.R * 0.07, 0, 7); c.fill();
    },
    paintOutside(c, g, t) { // antennae
      c.strokeStyle = '#1d2340'; c.lineWidth = Math.max(2, g.R * 0.05); c.lineCap = 'round';
      for (const [u, k] of [[0.76, -1], [0.86, 1]]) {
        const x = g.X(u), y = g.y0 - g.R * 0.66, w = Math.sin(t * 3 + k) * g.R * 0.05;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + k * g.R * 0.1, y - g.R * 0.3, x + k * g.R * 0.2 + w, y - g.R * 0.45); c.stroke();
        c.fillStyle = '#FF4D6D'; c.beginPath(); c.arc(x + k * g.R * 0.2 + w, y - g.R * 0.45, g.R * 0.07, 0, 7); c.fill();
      }
    },
  },
  {
    id: 'bee', name: 'Bee',
    profile: (u) => ends(u, Math.max(u < 0.18 ? lerp(0.05, 0.3, (u - 0.05) / 0.13) : 0, ell(u, 0.47, 0.32, 0.66), ell(u, 0.82, 0.13, 0.48))),
    paint(c, g) {
      band(c, g, 0, 1, '#FFC93C');
      for (const u of [0.25, 0.4, 0.55]) band(c, g, u, u + 0.07, '#1d2340');
      band(c, g, 0, 0.12, '#1d2340');
      eye(c, g.X(0.84), g.y0 - g.R * 0.12, g.R * 0.12);
      smile(c, g.X(0.86), g.y0 + g.R * 0.12, g.R * 0.1);
    },
    paintOutside(c, g, t) { // wings
      const flap = Math.sin(t * 18) * 0.12;
      c.fillStyle = 'rgba(220,240,255,.85)'; c.strokeStyle = 'rgba(29,35,64,.25)'; c.lineWidth = 2;
      for (const [u, k] of [[0.42, -0.4], [0.55, -0.15]]) {
        c.save(); c.translate(g.X(u), g.y0 - g.R * 0.55); c.rotate(k + flap);
        c.beginPath(); c.ellipse(0, -g.R * 0.42, g.R * 0.3, g.R * 0.52, 0, 0, 7); c.fill(); c.stroke();
        c.restore();
      }
    },
  },
];
