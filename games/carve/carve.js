// Dot Carve: a very simple woodcarving game for 2-4 year olds.
// A log spins on a lathe with a dashed outline of a shape on it. Your dot holds a chisel at the bottom:
// drag up to push the chisel into the wood. The chisel can't cut past the outline, so there are no mistakes.
// When it's carved, it gets painted, then you pick the next shape. Endless.
// Module interface: start(container, { audio, muted, hud }) and stop().

import { buzz } from '../../js/audio.js';
import { DOT_COLORS, drawCharacter, idleLook } from '../../js/characters.js';
import { createCharacterPicker } from '../../js/picker.js';
import { SHAPES, CUT_RATE, CHISEL_HALF, CHISEL_REACH, FINISH_AT, CHOICES } from './shapes.js';

const COLS = 140;           // the log is carved in this many slices
const SPIN = 7;             // radians per second while carving
const BARK = '#7a5236', BARK_DARK = '#5e3d27', WOOD = '#f0c58a', WOOD_DARK = '#d9a45f';
const HINT_AFTER_S = 2.5;
const REVEAL_S = 2.6;       // painted shape shows this long before picking the next one
const STAR_PATH = 'M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.5l1.3-6.6L2.5 9.3l6.6-.8z';

let game = null;

export function start(container, opts) {
  if (game) stop();
  game = createGame(container, opts);
}

export function stop() {
  if (!game) return;
  game.destroy();
  game = null;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, p) => a + (b - a) * p;
const rand = (a, b) => a + Math.random() * (b - a);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function createGame(container, { audio, hud }) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ac = new AbortController();
  const on = (el, type, fn, o) => el.addEventListener(type, fn, { ...o, signal: ac.signal });
  const timeouts = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timeouts.delete(id); fn(); }, ms); timeouts.add(id); };

  // ---------- DOM ----------
  const root = document.createElement('div');
  root.className = 'carve';
  root.innerHTML = `
    <div class="carve-hudsize"></div>
    <canvas class="carve-canvas" aria-label="A log spinning on a lathe. Drag up to carve it."></canvas>
    <div class="carve-words" aria-live="polite"></div>
    <div class="carve-choose" hidden>
      <p class="carve-title">What shall we make?</p>
      <div class="carve-cards"></div>
    </div>`;
  container.appendChild(root);
  const canvas = root.querySelector('.carve-canvas'), ctx = canvas.getContext('2d');
  const words = root.querySelector('.carve-words');
  const chooseEl = root.querySelector('.carve-choose'), cardsEl = root.querySelector('.carve-cards');
  const hudSize = root.querySelector('.carve-hudsize');

  const scorePill = document.createElement('div');
  scorePill.className = 'hud-score';
  scorePill.innerHTML = `
    <div class="hud-score-num"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_PATH}" fill="#FFC93C" stroke="#E0A800" stroke-width="1.5" stroke-linejoin="round"/></svg><span>0</span></div>
    <div class="hud-meter" aria-hidden="true"><i></i></div>`;
  hud.appendChild(scorePill);
  const scoreNum = scorePill.querySelector('span'), meter = scorePill.querySelector('i');

  // ---------- State ----------
  // phase: 'pick' (character) -> 'choose' (shape) -> 'carving' -> 'smoothing' -> 'reveal' -> 'choose' ...
  let phase = 'pick', color = 0, made = 0, shape = SHAPES[0], lastShape = null;
  let W = 0, H = 0, dpr = 1, raf = 0, lastT = 0;
  let g = { x0: 0, len: 1, y0: 0, R: 50, floor: 0, charR: 36 };
  let r = new Float32Array(COLS).fill(1), target = new Float32Array(COLS).fill(0.5), cut = new Uint8Array(COLS);
  let startWood = 1, spin = 0, spinRate = SPIN, paintT = 0, smoothT = 0, idle = 0;
  let finger = null; // { id, x, y }
  const chisel = { x: 0, tipY: 0 };
  const cook = { x: 0, y: 0, vy: 0, squash: 0, blinkT: 2, ph: 1, happy: 0 };
  let chips = [], parts = [];

  // ---------- Layout ----------
  function resize() {
    const rc = root.getBoundingClientRect();
    W = rc.width; H = rc.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const hudH = hudSize.offsetHeight || 76;
    const len = Math.min(W * 0.78, 600);
    const R = Math.min(len * 0.23, H * 0.1, 84);   // short and fat (about 2.2 : 1), so round shapes don't look stretched
    g = { x0: (W - len) / 2, len, R, y0: Math.max(hudH + R * 1.75 + 12, H * 0.32), floor: H - Math.max(26, H * 0.05), charR: clamp(Math.min(W, H) * 0.085, 26, 46) };
    if (!cook.x) cook.x = W / 2;
    if (!finger) { cook.y = restY(); cook.vy = 0; }
    chisel.x = cook.x; chisel.tipY = cook.y - grip() - chiselLen();
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(root);

  const colX = (i) => g.x0 + ((i + 0.5) / COLS) * g.len;
  // The chisel is a fixed length, held straight up. Dragging lifts the dot and its chisel together.
  // It's always longer than the log's radius, so the dot can never be pushed into the log.
  const chiselLen = () => Math.max(g.charR * 2.4, g.R * 1.25);
  const grip = () => g.charR * 0.9;               // where the dot holds the handle, above its centre
  const restY = () => g.floor - g.charR;          // dot standing on the floor
  const restTip = () => restY() - grip() - chiselLen();
  const geoFor = (prof) => ({ ...g, X: (u) => g.x0 + u * g.len, r: (u) => prof(clamp(u, 0, 1)) * g.R });

  // ---------- Picker + shape choice ----------
  const picker = createCharacterPicker(root, {
    audio, title: "Who's carving?",
    onPick: (i) => { color = i; picker.hide(); showChoices(); },
  });

  function showChoices() {
    phase = 'choose';
    const options = shuffle(SHAPES.filter((s) => s !== lastShape)).slice(0, CHOICES);
    cardsEl.replaceChildren();
    options.forEach((s, k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'carve-card';
      b.style.setProperty('--d', `${k * 80}ms`);
      b.setAttribute('aria-label', s.name);
      b.innerHTML = `<canvas></canvas><span>${s.name}</span>`;
      on(b, 'click', () => chooseShape(s, b));
      cardsEl.appendChild(b);
    });
    chooseEl.hidden = false;
    // fresh bark log
    r.fill(1); cut.fill(0); paintT = 0; spinRate = SPIN;
    meter.style.width = '0%';
    requestAnimationFrame(drawCards);
  }

  function drawCards() {
    cardsEl.querySelectorAll('.carve-card').forEach((b, k) => {
      const cv = b.querySelector('canvas'), w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = cardShapes()[k];
      const len = w * 0.8, R = Math.min(len * 0.23, h * 0.38);
      const pg = { x0: (w - len) / 2, len, R, y0: h * 0.55, X: (u) => (w - len) / 2 + u * len, r: (u) => s.profile(clamp(u, 0, 1)) * R };
      drawPainted(c, pg, s, 1, 0);
    });
  }
  const cardShapes = () => [...cardsEl.querySelectorAll('.carve-card')].map((b) => SHAPES.find((s) => s.name === b.getAttribute('aria-label')));

  function chooseShape(s, btn) {
    if (phase !== 'choose') return;
    audio.init();
    phase = 'chosen';
    btn.classList.add('chosen');
    audio.connect(4); audio.connect(7);
    buzz(15);
    later(() => {
      chooseEl.hidden = true;
      shape = s; lastShape = s;
      for (let i = 0; i < COLS; i++) target[i] = s.profile((i + 0.5) / COLS);
      r.fill(1); cut.fill(0);
      startWood = wood();
      phase = 'carving'; idle = HINT_AFTER_S * 0.6; paintT = 0; spinRate = SPIN;
      floatWord(s.name + '!', '#FFC93C');
    }, 500);
  }

  const wood = () => { let s = 0; for (let i = 0; i < COLS; i++) s += r[i] - target[i]; return s; };

  // ---------- Input: drag the chisel up into the log ----------
  on(canvas, 'pointerdown', (e) => {
    audio.init();
    if (finger) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    finger = { id: e.pointerId, x: e.offsetX, y: e.offsetY };
  });
  on(canvas, 'pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const rc = canvas.getBoundingClientRect();
    finger.x = e.clientX - rc.left; finger.y = e.clientY - rc.top;
  });
  const lift = (e) => { if (finger && e.pointerId === finger.id) finger = null; };
  on(canvas, 'pointerup', lift);
  on(canvas, 'pointercancel', lift);

  // ---------- Update ----------
  function update(dt, t) {
    cook.blinkT -= dt; if (cook.blinkT < 0) cook.blinkT = rand(1.5, 5);
    cook.happy = Math.max(0, cook.happy - dt);
    spin += spinRate * dt;

    // the dot follows the finger, carrying its chisel up into the log; let go and it drops back to the floor
    // (finger y = the dot's centre; the chisel sticks up above it)
    const tx = finger ? clamp(finger.x, g.x0, g.x0 + g.len) : cook.x;
    cook.x = lerp(cook.x, clamp(tx, g.charR, W - g.charR), Math.min(1, dt * 18));
    if (finger) {
      // your finger holds the dot (not the chisel tip), so the blade stays visible against the wood
      const lowest = restY(), highest = g.y0 + grip() + chiselLen(); // highest: the tip reaches the log's middle, no further
      cook.y = lerp(cook.y, clamp(finger.y, highest, lowest), Math.min(1, dt * 18));
      cook.vy = 0;
    } else if (cook.y < restY()) {
      cook.vy += 2600 * dt;
      cook.y += cook.vy * dt;
      if (cook.y >= restY()) {
        cook.y = restY();
        if (cook.vy > 350) { cook.squash = 1; audio.land(); }
        cook.vy = 0;
      }
    }
    cook.squash = Math.max(0, cook.squash - dt * 5);
    chisel.x = cook.x;
    chisel.tipY = cook.y - grip() - chiselLen();

    if (phase === 'carving') {
      idle = finger ? 0 : idle + dt;
      if (finger) carveAt(dt);
      const left = wood() / Math.max(1e-6, startWood);
      meter.style.width = Math.round((1 - left) * 100) + '%';
      if (left <= FINISH_AT) { phase = 'smoothing'; smoothT = 0; }
    } else if (phase === 'smoothing') {
      // the last bits smooth themselves away
      smoothT += dt;
      for (let i = 0; i < COLS; i++) { r[i] = lerp(r[i], target[i], Math.min(1, dt * 6)); if (r[i] < 0.995) cut[i] = 1; }
      if (smoothT > 0.6) { r.set(target); reveal(); }
    } else if (phase === 'reveal') {
      paintT = Math.min(1, paintT + dt * 1.4);
      spinRate = Math.max(0, spinRate - dt * SPIN * 1.6);
    } else {
      idle = 0;
    }

    for (const p of chips) {
      if (p.rest) { p.life -= dt * 0.12; continue; }
      p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y >= g.floor - 2) { p.y = g.floor - 2 - Math.random() * 3; p.rest = true; }
    }
    chips = chips.filter((p) => p.life > 0).slice(-260);
    for (const p of parts) { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= p.decay * dt; }
    parts = parts.filter((p) => p.life > 0);
  }

  function carveAt(dt) {
    const depth = Math.max(0, (chisel.tipY - g.y0) / g.R); // how far below the axis the chisel tip is, in log radii
    const u = (chisel.x - g.x0) / g.len;
    const i0 = Math.floor((u - CHISEL_HALF) * COLS), i1 = Math.ceil((u + CHISEL_HALF) * COLS);
    let cutting = false;
    for (let i = Math.max(0, i0); i <= Math.min(COLS - 1, i1); i++) {
      if (depth > r[i] + 0.02 || r[i] <= target[i] + 0.001) continue; // not touching, or already down to the line
      const next = Math.max(target[i], depth - CHISEL_REACH, r[i] - CUT_RATE * dt);
      if (next < r[i]) { r[i] = next; cut[i] = 1; cutting = true; }
    }
    if (cutting) {
      audio.chip();
      if (Math.random() < dt * 40) {
        const tipY = g.y0 + depth * g.R;
        chips.push({ x: chisel.x + rand(-6, 6), y: tipY, vx: rand(-160, 160), vy: rand(-260, -60), rot: rand(0, 6), vr: rand(-12, 12),
          w: rand(5, 11), h: rand(2.5, 4.5), col: Math.random() < 0.35 ? BARK : Math.random() < 0.5 ? WOOD : WOOD_DARK, life: 1, rest: false });
      }
      if (Math.random() < dt * 10) buzz(5);
    }
  }

  function reveal() {
    phase = 'reveal';
    paintT = 0;
    made++;
    scoreNum.textContent = made;
    scorePill.classList.remove('bump'); void scorePill.offsetWidth; scorePill.classList.add('bump');
    meter.style.width = '100%';
    cook.happy = REVEAL_S;
    audio.jingle();
    later(() => audio.star(), 400);
    buzz([30, 50, 30]);
    later(() => floatWord('Ta-da!', '#FF4D6D'), 300);
    const cols = DOT_COLORS.map((c) => c.fill).concat('#ffffff');
    for (let k = 0; k < 5; k++) later(() => burst(g.x0 + g.len * rand(0.1, 0.9), g.y0, cols, 18, 1), 300 + k * 110);
    later(() => showChoices(), REVEAL_S * 1000);
  }

  function floatWord(text, col) {
    const el = document.createElement('div');
    el.className = 'float-word';
    el.textContent = text;
    el.style.color = col;
    el.style.top = Math.round(g.y0 + g.R * 2.9) + 'px';
    words.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }

  function burst(x, y, cols, count, power) {
    if (reduceMotion) count = Math.ceil(count / 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = (100 + Math.random() * 220) * power;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 150 * power, r: 3 + Math.random() * 4,
        color: cols[i % cols.length], life: 1, decay: 0.9 + Math.random() * 0.6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10 });
    }
  }

  // ---------- Draw ----------
  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawLathe();
    drawLog(t);
    if (phase === 'carving' || phase === 'chosen') drawGuide(t);
    if (phase === 'reveal' || phase === 'smoothing') drawPainted(ctx, geoFor(shape.profile), shape, phase === 'reveal' ? easeOut(paintT) : 0, t);
    for (const p of chips) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (phase !== 'pick') drawCarver(t);
    if (phase === 'carving' && idle > HINT_AFTER_S && !finger) drawHint(t);
    for (const p of parts) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawLathe() {
    const { x0, len, y0, R } = g;
    // bed
    ctx.fillStyle = '#5b6178';
    rr(x0 - R * 0.9, y0 + R * 1.25, len + R * 1.8, R * 0.28, R * 0.1);
    ctx.fillStyle = '#7a8098';
    rr(x0 - R * 0.9, y0 + R * 1.25, len + R * 1.8, R * 0.08, R * 0.04);
    // headstock (left) and tailstock (right)
    ctx.fillStyle = '#3A86FF';
    rr(x0 - R * 1.05, y0 - R * 0.95, R * 0.85, R * 2.25, R * 0.18);
    ctx.fillStyle = '#2f6fd6';
    rr(x0 - R * 1.05, y0 + R * 0.95, R * 0.85, R * 0.35, R * 0.1);
    ctx.fillStyle = '#3A86FF';
    rr(x0 + len + R * 0.25, y0 - R * 0.6, R * 0.75, R * 1.9, R * 0.18);
    // spindles
    ctx.fillStyle = '#c7cde0';
    rr(x0 - R * 0.24, y0 - R * 0.14, R * 0.26, R * 0.28, R * 0.05);
    rr(x0 + len - 2, y0 - R * 0.12, R * 0.3, R * 0.24, R * 0.05);
  }

  function logPath(i0, i1) { // outline of slices i0..i1-1 of the current log
    const w = g.len / COLS;
    ctx.beginPath();
    ctx.moveTo(g.x0 + i0 * w, g.y0 - r[i0] * g.R);
    for (let i = i0; i < i1; i++) { ctx.lineTo(g.x0 + i * w, g.y0 - r[i] * g.R); ctx.lineTo(g.x0 + (i + 1) * w, g.y0 - r[i] * g.R); }
    for (let i = i1 - 1; i >= i0; i--) { ctx.lineTo(g.x0 + (i + 1) * w, g.y0 + r[i] * g.R); ctx.lineTo(g.x0 + i * w, g.y0 + r[i] * g.R); }
    ctx.closePath();
  }

  function drawLog(t) {
    const { y0, R } = g;
    // fresh wood everywhere, then bark over each untouched stretch (one shape per stretch: no seams)
    logPath(0, COLS); ctx.fillStyle = WOOD; ctx.fill();
    ctx.fillStyle = BARK;
    for (let i = 0; i < COLS;) {
      if (cut[i]) { i++; continue; }
      let j = i; while (j < COLS && !cut[j]) j++;
      logPath(i, j); ctx.fill();
      i = j;
    }
    ctx.save();
    logPath(0, COLS); ctx.clip();
    // spinning grain: lines around the log that roll from top to bottom
    for (let k = 0; k < 6; k++) {
      const a = spin + (k * Math.PI * 2) / 6;
      if (Math.cos(a) < 0.05) continue; // only the front half shows
      const sn = Math.sin(a);
      ctx.strokeStyle = `rgba(60,35,20,${0.16 * Math.cos(a)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < COLS; i++) { const y = y0 + sn * r[i] * R; i ? ctx.lineTo(colX(i), y) : ctx.moveTo(colX(i), y); }
      ctx.stroke();
    }
    // bark ridges rolling round on the untouched parts
    ctx.fillStyle = BARK_DARK;
    for (let k = 0; k < 9; k++) {
      const a = spin + k * 0.7;
      if (Math.cos(a) < 0.2) continue;
      for (let i = (k * 7) % 11; i < COLS; i += 11) {
        if (cut[i]) continue;
        ctx.fillRect(colX(i) - 3, y0 + Math.sin(a) * r[i] * R - 1.5, 8, 3);
      }
    }
    // round shading so it reads as a cylinder
    const gr = ctx.createLinearGradient(0, y0 - R, 0, y0 + R);
    gr.addColorStop(0, 'rgba(40,20,10,.18)'); gr.addColorStop(0.25, 'rgba(255,255,255,.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(40,20,10,.3)');
    ctx.fillStyle = gr; ctx.fillRect(g.x0, y0 - R, g.len, R * 2);
    ctx.restore();
  }

  function profilePath(c, pg, prof) {
    c.beginPath();
    for (let k = 0; k <= 120; k++) { const u = k / 120; const x = pg.X(u), y = pg.y0 - prof(u) * pg.R; k ? c.lineTo(x, y) : c.moveTo(x, y); }
    for (let k = 120; k >= 0; k--) { const u = k / 120; c.lineTo(pg.X(u), pg.y0 + prof(u) * pg.R); }
    c.closePath();
  }

  function drawGuide(t) {
    // dashed outline of the shape to carve, gently pulsing
    const pg = geoFor(shape.profile);
    profilePath(ctx, pg, shape.profile);
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = reduceMotion ? 0 : -t * 20;
    ctx.strokeStyle = `rgba(255,255,255,${0.75 + 0.2 * Math.sin(t * 4)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawPainted(c, pg, s, k, t) {
    if (k <= 0) return;
    c.save();
    c.globalAlpha = k;
    if (s.paintOutside) s.paintOutside(c, pg, t);
    profilePath(c, pg, s.profile);
    c.save(); c.clip();
    s.paint(c, pg, t);
    c.fillStyle = WOOD; // the little nubs at each end, where the lathe holds it, stay bare wood
    c.fillRect(pg.X(0) - 1, pg.y0 - pg.R, pg.X(0.035) - pg.X(0) + 1, pg.R * 2);
    c.fillRect(pg.X(0.965), pg.y0 - pg.R, pg.X(1) - pg.X(0.965) + 1, pg.R * 2);
    // soft round shading over the paint
    const gr = c.createLinearGradient(0, pg.y0 - pg.R, 0, pg.y0 + pg.R);
    gr.addColorStop(0, 'rgba(255,255,255,.28)'); gr.addColorStop(0.35, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.2)');
    c.fillStyle = gr; c.fillRect(pg.X(0), pg.y0 - pg.R, pg.len, pg.R * 2);
    c.restore();
    profilePath(c, pg, s.profile);
    c.strokeStyle = 'rgba(29,35,64,.25)'; c.lineWidth = 1.5; c.stroke();
    c.restore();
  }

  function drawCarver(t) {
    const R = g.charR, cx = cook.x, cy = cook.y;
    const L = chiselLen(), gy = cy - grip();
    // shadow on the floor, smaller the higher the dot goes
    const lifted = clamp((restY() - cy) / (g.floor - g.y0), 0, 1);
    ctx.fillStyle = `rgba(80,45,20,${0.22 * (1 - lifted * 0.7)})`;
    ctx.beginPath(); ctx.ellipse(cx, g.floor - 2, R * 0.85 * (1 - lifted * 0.55), R * 0.2 * (1 - lifted * 0.55), 0, 0, 7); ctx.fill();
    // chisel, held straight up: wooden handle, steel blade, sharp tip
    ctx.fillStyle = '#c98a4b'; rr(cx - R * 0.13, gy - L * 0.5, R * 0.26, L * 0.5 + R * 0.2, R * 0.12);
    ctx.fillStyle = '#a9b2c8'; rr(cx - R * 0.07, gy - L, R * 0.14, L * 0.52, R * 0.04);
    ctx.fillStyle = '#d5dbe8';
    ctx.beginPath(); ctx.moveTo(cx - R * 0.11, gy - L); ctx.lineTo(cx + R * 0.11, gy - L); ctx.lineTo(cx + R * 0.07, gy - L + R * 0.25); ctx.lineTo(cx - R * 0.07, gy - L + R * 0.25); ctx.closePath(); ctx.fill();
    // the dot
    const carving = finger && phase === 'carving';
    const mood = cook.happy > 0 ? 'happy' : carving ? 'excited' : 'normal';
    const bob = reduceMotion || !carving ? 0 : Math.sin(t * 22) * R * 0.03;
    drawCharacter(ctx, cx, cy + bob, R, {
      color, mood, mouth: mood === 'happy' ? 'smile' : null,
      sx: 1 + cook.squash * 0.18, sy: 1 - cook.squash * 0.18, shadow: false,
      look: { x: 0, y: -0.8 },
      open: cook.blinkT < 0.13 ? 0.12 : 1,
    });
    // little hands on the handle
    ctx.fillStyle = DOT_COLORS[color].dark;
    for (const f of [0.12, 0.3]) { ctx.beginPath(); ctx.arc(cx, gy - L * f, R * 0.17, 0, 7); ctx.fill(); }
  }

  function drawHint(t) {
    // a fingertip pushing up from the dot into the thickest part of the log
    let best = 0, bi = COLS >> 1;
    for (let i = 0; i < COLS; i++) { const d = r[i] - target[i]; if (d > best) { best = d; bi = i; } }
    // a fingertip lifting the dot up, so its chisel reaches the thickest part of the log
    const x = colX(bi), y0 = restY(), y1 = Math.max(g.y0 + grip() + chiselLen(), g.y0 + r[bi] * g.R * 0.5 + grip() + chiselLen());
    const k = (t * 0.7) % 1, y = lerp(y0, y1, k);
    ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9;
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y + 10); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(29,35,64,.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function rr(x, y, w, h, rad) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, rad); else ctx.rect(x, y, w, h);
    ctx.fill();
  }
  const easeOut = (p) => 1 - (1 - p) * (1 - p);

  // ---------- Loop ----------
  function frame(now) {
    const dt = Math.min(0.033, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    update(dt, now / 1000);
    draw(now / 1000);
    raf = requestAnimationFrame(frame);
  }

  resize();
  picker.show();
  audio.jingle();
  lastT = performance.now();
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(raf); raf = 0;
      ac.abort();
      ro.disconnect();
      picker.destroy();
      for (const id of timeouts) clearTimeout(id);
      timeouts.clear();
      chips = []; parts = [];
      root.remove();
      scorePill.remove();
    },
  };
}
