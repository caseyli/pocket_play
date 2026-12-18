// Dot Swap: swap two neighbouring dots; three or more in a row pop and new ones fall in. Endless, no fail.
// Swap by dragging a dot onto its neighbour, or by tapping one dot and then the neighbour.
// Module interface: start(container, { audio, muted, hud }) and stop().

import { buzz } from '../../js/audio.js';
import { DOT_COLORS, drawCharacter, idleLook, lookToward } from '../../js/characters.js';
import { spawnShapes, updateShapes, drawShape, drawStar } from '../../js/backdrop.js';
import { MILESTONE, WORLDS, TILE_SHAPES } from './worlds.js';

// ---------- Tunables ----------
const N = 7;              // grid size (N x N). Fewer, bigger cells than Dot Pop, for small fingers.
const G = 55;             // gravity, rows per second^2
const SWAP_S = 0.24;      // swap slide duration, seconds
const SWAP_BACK = false;  // true: a swap that makes no row slides back (classic). false: every swap sticks (no "wrong" moves)
const POP_GAP = 0.045;    // seconds between pops within one match
const DRAG_START = 0.32;  // drag this far (in cells) to swap with the neighbour in that direction
const HINT_MS = 5000;     // after this long without a touch, wiggle a pair that would make a row
const SHUFFLE_S = 0.75;   // shuffle-away duration
const TILE_K = 0.41;      // tile shape half-size, as a fraction of a cell
const DOT_K = 0.29;       // dot radius, as a fraction of a cell
const COLORS = DOT_COLORS;
const CHEERS = [ // level from match size and cascade depth; checked in order, first match wins
  { min: 4, word: 'WOW!',     shake: 14, cheer: true,  buzz: [30, 40, 60] },
  { min: 3, word: 'Awesome!', shake: 9,  cheer: true,  buzz: 40 },
  { min: 2, word: 'Great!',   shake: 5,  cheer: false, buzz: 25 },
];
const STAR_PATH = 'M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.5l1.3-6.6L2.5 9.3l6.6-.8z';

let game = null; // the running instance, if any

export function start(container, opts) {
  if (game) stop();
  game = createGame(container, opts);
}

export function stop() {
  if (!game) return;
  game.destroy();
  game = null;
}

function createGame(container, { audio, hud }) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ac = new AbortController();
  const on = (el, type, fn, o) => el.addEventListener(type, fn, { ...o, signal: ac.signal });
  const timeouts = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timeouts.delete(id); fn(); }, ms); timeouts.add(id); };

  // ---------- DOM ----------
  const root = document.createElement('div');
  root.className = 'swap';
  root.innerHTML = `
    <div class="swap-bg"></div>
    <div class="swap-bg" style="opacity:0"></div>
    <canvas class="swap-bgcanvas"></canvas>
    <div class="swap-wrap"><div class="swap-panel"><canvas class="swap-board" aria-label="Dot Swap board"></canvas></div></div>
    <canvas class="swap-fxcanvas"></canvas>
    <div class="swap-words" aria-live="polite"></div>`;
  container.appendChild(root);

  const [bgA, bgB] = root.querySelectorAll('.swap-bg');
  const bgCanvas = root.querySelector('.swap-bgcanvas'), bctx = bgCanvas.getContext('2d');
  const fxCanvas = root.querySelector('.swap-fxcanvas'), fctx = fxCanvas.getContext('2d');
  const wrap = root.querySelector('.swap-wrap');
  const panel = root.querySelector('.swap-panel');
  const board = root.querySelector('.swap-board'), ctx = board.getContext('2d');
  const words = root.querySelector('.swap-words');
  let bgActive = bgA, bgIdle = bgB;

  const scorePill = document.createElement('div');
  scorePill.className = 'hud-score';
  scorePill.innerHTML = `
    <div class="hud-score-num"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_PATH}" fill="#FFC93C" stroke="#E0A800" stroke-width="1.5" stroke-linejoin="round"/></svg><span>0</span></div>
    <div class="hud-meter" aria-hidden="true"><i></i></div>`;
  hud.appendChild(scorePill);
  const scoreNum = scorePill.querySelector('span');
  const meter = scorePill.querySelector('i');

  // ---------- State ----------
  // grid[r][c] holds the dot object for that cell; rendering reads from it.
  // phase: 'idle' | 'swapping' | 'popping' | 'falling' | 'shuffling'
  let grid = [], phase = 'idle', score = 0, worldIdx = 0, cascade = 0;
  let size = 320, dpr = 1, boardOff = { x: 0, y: 0 }, gameW = 0, gameH = 0;
  let picked = null;   // {r, c} of the tapped dot waiting for a neighbour
  let drag = null;     // { pointerId, cell, start:{x,y}, wasPicked, moved }
  let pointer = null;  // finger position on the board while touching
  let swap = null;     // { a:{r,c}, b:{r,c}, da, db, t, back }
  let popQueue = [], popTimer = 0, popIndex = 0, shuffleT = 0;
  let lastTouch = performance.now(), hintTimer = 0, shake = 0, landFlag = false;
  let fxParts = [], bgParts = [], raf = 0, lastT = 0;

  const newDot = (y, color) => ({
    color: color ?? Math.floor(Math.random() * COLORS.length), y, vy: 0, sel: 0, squash: 0, wiggle: 0,
    popping: false, pop: 0, blinkT: Math.random() * 5, ph: Math.random() * 6.28, spin: Math.random() < 0.5 ? -1 : 1, happy: 0,
  });
  const inGrid = (r, c) => r >= 0 && c >= 0 && r < N && c < N;
  const adjacent = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  const same = (a, b) => a && b && a.r === b.r && a.c === b.c;

  // ---------- Matching ----------
  /** Length of the same-colour run through (r, c), horizontally and vertically, in a colour grid. */
  function runAt(cols, r, c) {
    const k = cols[r][c];
    let h = 1, v = 1;
    for (let x = c - 1; x >= 0 && cols[r][x] === k; x--) h++;
    for (let x = c + 1; x < N && cols[r][x] === k; x++) h++;
    for (let y = r - 1; y >= 0 && cols[y][c] === k; y--) v++;
    for (let y = r + 1; y < N && cols[y][c] === k; y++) v++;
    return Math.max(h, v);
  }

  /** Every cell that is part of a row or column of 3+ same-colour dots. */
  function findMatches() {
    const hit = [];
    const mark = (r, c) => { if (!hit.some((q) => q.r === r && q.c === c)) hit.push({ r, c }); };
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N;) {
        let e = c + 1;
        while (e < N && grid[r][e].color === grid[r][c].color) e++;
        if (e - c >= 3) for (let x = c; x < e; x++) mark(r, x);
        c = e;
      }
    }
    for (let c = 0; c < N; c++) {
      for (let r = 0; r < N;) {
        let e = r + 1;
        while (e < N && grid[e][c].color === grid[r][c].color) e++;
        if (e - r >= 3) for (let y = r; y < e; y++) mark(y, c);
        r = e;
      }
    }
    return hit;
  }

  /** A swap that would make a row of 3, or null. Used for the idle hint and the "no moves left" check. */
  function findMove() {
    const cols = grid.map((row) => row.map((d) => d.color));
    const moves = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const r2 = r + dr, c2 = c + dc;
        if (!inGrid(r2, c2) || cols[r][c] === cols[r2][c2]) continue;
        [cols[r][c], cols[r2][c2]] = [cols[r2][c2], cols[r][c]];
        if (runAt(cols, r, c) >= 3 || runAt(cols, r2, c2) >= 3) moves.push({ a: { r, c }, b: { r: r2, c: c2 } });
        [cols[r][c], cols[r2][c2]] = [cols[r2][c2], cols[r][c]];
      }
    }
    return moves.length ? moves[Math.floor(Math.random() * moves.length)] : null;
  }

  /** A fresh board with no rows already made, but at least one swap that makes one. */
  function newBoard() {
    do {
      grid = [];
      for (let r = 0; r < N; r++) {
        const row = [];
        for (let c = 0; c < N; c++) {
          let k;
          do k = Math.floor(Math.random() * COLORS.length);
          while ((c >= 2 && row[c - 1].color === k && row[c - 2].color === k) ||
                 (r >= 2 && grid[r - 1][c].color === k && grid[r - 2][c].color === k));
          row.push(newDot(r - N - 1.2 - c * 0.12 - Math.random() * 0.25, k));
        }
        grid.push(row);
      }
    } while (!findMove());
    picked = null;
    phase = 'falling';
  }

  // ---------- Sizing ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const gr = root.getBoundingClientRect();
    gameW = gr.width; gameH = gr.height;
    for (const cv of [bgCanvas, fxCanvas]) { cv.width = Math.round(gameW * dpr); cv.height = Math.round(gameH * dpr); }
    const wr = wrap.getBoundingClientRect();
    const cs = getComputedStyle(wrap);
    const pad = 24; // panel padding, both sides
    const availW = wr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - pad;
    const availH = wr.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - pad;
    size = Math.max(200, Math.floor(Math.min(availW, availH, 560)));
    board.style.width = board.style.height = size + 'px';
    board.width = board.height = Math.round(size * dpr);
    const br = board.getBoundingClientRect();
    boardOff = { x: br.left - gr.left, y: br.top - gr.top };
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(root);

  // ---------- Input ----------
  // Tap a dot to pick it, then tap a neighbour to swap. Or press a dot and drag toward a neighbour.
  const localPt = (e) => { const b = board.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  function cellAt(p) {
    const cs = size / N, c = Math.floor(p.x / cs), r = Math.floor(p.y / cs);
    return inGrid(r, c) ? { r, c } : null;
  }

  function pick(cell) {
    picked = cell;
    const d = grid[cell.r][cell.c];
    d.sel = 1;
    audio.connect(2);
    buzz(8);
  }

  on(board, 'pointerdown', (e) => {
    e.preventDefault();
    audio.init();
    lastTouch = performance.now();
    if (drag) return; // one finger at a time
    const p = localPt(e), cell = cellAt(p);
    if (!cell) return;
    pointer = p;
    if (phase !== 'idle') return; // input blocked during animations
    if (picked && adjacent(picked, cell)) { // second tap on a neighbour: swap
      const from = picked;
      picked = null;
      startSwap(from, cell);
      return;
    }
    try { board.setPointerCapture(e.pointerId); } catch (err) {}
    const wasPicked = same(picked, cell);
    if (!wasPicked) pick(cell);
    drag = { pointerId: e.pointerId, cell, start: p, wasPicked, moved: false };
  });

  on(board, 'pointermove', (e) => {
    if (drag && e.pointerId !== drag.pointerId) return;
    pointer = localPt(e);
    if (!drag || drag.moved || phase !== 'idle') return;
    lastTouch = performance.now();
    const cs = size / N, dx = pointer.x - drag.start.x, dy = pointer.y - drag.start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < cs * DRAG_START) return;
    const horiz = Math.abs(dx) > Math.abs(dy);
    const to = { r: drag.cell.r + (horiz ? 0 : Math.sign(dy)), c: drag.cell.c + (horiz ? Math.sign(dx) : 0) };
    drag.moved = true;
    if (!inGrid(to.r, to.c)) return; // dragged off the edge: nothing to swap with
    picked = null;
    startSwap(drag.cell, to);
  });

  function endPointer(e) {
    if (!drag || e.pointerId !== drag.pointerId) { if (!drag) pointer = null; return; }
    if (!drag.moved && drag.wasPicked) picked = null; // tapping the picked dot again puts it back down
    drag = null;
    pointer = null;
  }
  on(board, 'pointerup', endPointer);
  on(board, 'pointercancel', endPointer);
  on(root, 'contextmenu', (e) => e.preventDefault());

  // ---------- Game flow ----------
  function startSwap(a, b, back = false) {
    const da = grid[a.r][a.c], db = grid[b.r][b.c];
    grid[a.r][a.c] = db; grid[b.r][b.c] = da;
    da.y = b.r; db.y = a.r; da.vy = db.vy = 0;
    swap = { a, b, da, db, t: 0, back };
    phase = 'swapping';
    if (!back) { audio.flick(); buzz(10); }
  }

  function endSwap() {
    const { a, b, da, db, back } = swap;
    swap = null;
    for (const d of [da, db]) d.squash = 0.8;
    cascade = 0;
    if (findMatches().length) { da.happy = db.happy = 1; resolve(); return; }
    if (SWAP_BACK && !back) { audio.nope(); startSwap(a, b, true); return; }
    phase = 'idle';
    audio.land();
    if (!findMove()) startShuffle();
  }

  /** Pop every row of 3+ on the board; when there are none left, hand control back. */
  function resolve() {
    const hits = findMatches();
    if (!hits.length) {
      phase = 'idle';
      cascade = 0;
      if (!findMove()) startShuffle();
      return;
    }
    cascade++;
    // Pop row by row, top-left first, so each match crackles across the board.
    hits.sort((p, q) => p.r - q.r || p.c - q.c);
    popQueue = hits;
    popTimer = 0;
    phase = 'popping';
    const level = Math.max(cascade, hits.length >= 6 ? 3 : hits.length >= 4 ? 2 : 1);
    const cheer = CHEERS.find((x) => level >= x.min);
    if (cheer) {
      const k = grid[hits[0].r][hits[0].c].color;
      floatWord(cheer.word, COLORS[k].fill);
      shake = cheer.shake;
      if (cheer.cheer) audio.cheer();
      buzz(cheer.buzz);
    }
  }

  function collapse() {
    for (let c = 0; c < N; c++) {
      const keep = [];
      for (let r = N - 1; r >= 0; r--) if (!grid[r][c].popping) keep.push(grid[r][c]);
      const missing = N - keep.length;
      for (let r = N - 1, k = 0; r >= 0; r--, k++) {
        grid[r][c] = k < keep.length ? keep[k] : newDot(r - missing - 0.6 - Math.random() * 0.3);
      }
    }
    phase = 'falling';
  }

  function startShuffle() {
    phase = 'shuffling';
    shuffleT = 0;
    picked = null;
    audio.swoosh();
    floatWord('Shuffle!', '#9D4EDD');
  }

  function addScore() {
    score++;
    scoreNum.textContent = score;
    scorePill.classList.remove('bump');
    void scorePill.offsetWidth; // restart the CSS animation
    scorePill.classList.add('bump');
    meter.style.width = ((score % MILESTONE) / MILESTONE) * 100 + '%';
    if (score % MILESTONE === 0) nextWorld();
  }

  function nextWorld() {
    worldIdx = (worldIdx + 1) % WORLDS.length;
    applyWorld(false);
    later(() => {
      audio.jingle();
      floatWord(WORLDS[worldIdx].label, '#FFC93C');
      buzz([40, 60, 40]);
      celebrate();
    }, 250);
  }

  function applyWorld(instant) {
    const w = WORLDS[worldIdx];
    if (instant) {
      bgActive.style.transition = bgIdle.style.transition = 'none';
      bgActive.style.background = w.bg;
      bgActive.style.opacity = 1;
      bgIdle.style.opacity = 0;
      void bgActive.offsetWidth;
      bgActive.style.transition = bgIdle.style.transition = '';
      bgParts = spawnShapes(w.shape, gameW, gameH, true);
    } else {
      bgIdle.style.background = w.bg;
      bgIdle.style.opacity = 1;
      bgActive.style.opacity = 0;
      [bgActive, bgIdle] = [bgIdle, bgActive];
      bgParts.forEach((p) => (p.fade = -1));
      bgParts = bgParts.concat(spawnShapes(w.shape, gameW, gameH, false));
    }
  }

  function floatWord(text, color) {
    const el = document.createElement('div');
    el.className = 'float-word';
    el.textContent = text;
    el.style.color = color;
    el.style.top = boardOff.y + size * 0.42 + 'px';
    words.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }

  // ---------- Particles ----------
  function burst(x, y, color, count, power) {
    if (reduceMotion) count = Math.ceil(count / 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = (120 + Math.random() * 260) * power;
      fxParts.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120 * power, r: 3 + Math.random() * 5, color,
        life: 1, decay: 1.1 + Math.random() * 0.8, star: Math.random() < 0.35, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
      });
    }
  }

  function celebrate() {
    const cols = COLORS.map((c) => c.fill).concat(['#ffffff']);
    for (let i = 0; i < 6; i++) {
      later(() => burst(gameW * (0.15 + Math.random() * 0.7), gameH * (0.2 + Math.random() * 0.5), cols[i % cols.length], 26, 1.3), i * 120);
    }
  }

  // ---------- Update ----------
  function update(dt, t) {
    let moving = false;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const d = grid[r][c];
      if (d.y < r || d.vy !== 0) {
        d.vy += G * dt;
        d.y += d.vy * dt;
        if (d.y >= r) {
          d.y = r;
          if (d.vy > 6) { d.vy = -d.vy * 0.22; d.squash = 1; landFlag = true; } // small bounce
          else { if (d.vy > 0) d.squash = Math.max(d.squash, 0.5); d.vy = 0; }
        }
        moving = true;
      }
      d.sel = Math.max(0, d.sel - dt * 3);
      d.squash = Math.max(0, d.squash - dt * 4);
      d.wiggle = Math.max(0, d.wiggle - dt * 1.1);
      d.happy = Math.max(0, d.happy - dt * 1.5);
      d.blinkT -= dt;
      if (d.blinkT < 0) d.blinkT = 1.5 + Math.random() * 5;
      if (d.popping) d.pop = Math.min(1, d.pop + dt * 6);
    }
    if (landFlag) { audio.land(); landFlag = false; }

    if (phase === 'swapping') {
      swap.t += dt / SWAP_S;
      if (swap.t >= 1) endSwap();
    }

    if (phase === 'falling' && !moving) resolve(); // new dots may have made rows: cascade

    if (phase === 'popping') {
      popTimer -= dt;
      while (popQueue.length && popTimer <= 0) {
        const p = popQueue.shift(), d = grid[p.r][p.c], cs = size / N;
        d.popping = true;
        burst(boardOff.x + (p.c + 0.5) * cs, boardOff.y + (d.y + 0.5) * cs, COLORS[d.color].fill, 10, 1);
        audio.pop(popIndex++ % 6 + (cascade - 1) * 2);
        addScore();
        popTimer += POP_GAP;
      }
      if (!popQueue.length) {
        let done = true;
        for (const row of grid) for (const d of row) if (d.popping && d.pop < 1) done = false;
        if (done) { popIndex = 0; collapse(); buzz(15); }
      }
    }

    if (phase === 'shuffling') {
      shuffleT += dt;
      if (shuffleT > SHUFFLE_S) newBoard();
    }

    // Idle hint: wiggle two dots that would make a row if swapped.
    if (phase === 'idle' && !drag && performance.now() - lastTouch > HINT_MS) {
      hintTimer -= dt;
      if (hintTimer <= 0) {
        const m = findMove();
        if (m) { grid[m.a.r][m.a.c].wiggle = 1; grid[m.b.r][m.b.c].wiggle = 1; }
        hintTimer = 2.2;
      }
    } else hintTimer = 0;

    for (const p of fxParts) {
      p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= p.decay * dt;
    }
    fxParts = fxParts.filter((p) => p.life > 0);

    bgParts = updateShapes(bgParts, dt, t, gameW, gameH);
    shake = reduceMotion ? 0 : shake * Math.pow(0.02, dt);
  }

  // ---------- Draw ----------
  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const cs = size / N;

    // cell wells: a tray of soft rounded squares
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const isPicked = same(picked, { r, c });
      ctx.fillStyle = isPicked ? 'rgba(255,255,255,.95)' : 'rgba(29,35,64,.06)';
      roundRect(ctx, c * cs + cs * 0.05, r * cs + cs * 0.05, cs * 0.9, cs * 0.9, cs * 0.24);
      ctx.fill();
      if (isPicked) {
        ctx.strokeStyle = COLORS[grid[r][c].color].fill;
        ctx.lineWidth = cs * (0.06 + (reduceMotion ? 0 : 0.02 * Math.sin(t * 8)));
        ctx.stroke();
      }
    }

    // Who to look at: the finger, else the picked dot, else wherever.
    let lookAt = pointer;
    if (!lookAt && picked) lookAt = { x: (picked.c + 0.5) * cs, y: (picked.r + 0.5) * cs };

    const shuffleK = phase === 'shuffling' ? Math.min(1, shuffleT / 0.6) : 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const d = grid[r][c];
      if (swap && (d === swap.da || d === swap.db)) continue; // drawn below, on top of the rest
      const x = (c + 0.5) * cs, y = (d.y + 0.5) * cs;
      if (y < -cs) continue;
      drawPiece(x, y, cs, d, same(picked, { r, c }), t, shuffleK, lookAt);
    }
    if (swap) {
      // Slide the two dots past each other along a little arc: one goes over, one under.
      const e = easeInOut(Math.min(1, swap.t));
      const arc = Math.sin(e * Math.PI) * cs * 0.22;
      const horiz = swap.a.r === swap.b.r;
      const place = (d, from, to, side, grow) => {
        const x = (from.c + (to.c - from.c) * e + 0.5) * cs + (horiz ? 0 : arc * side);
        const y = (from.r + (to.r - from.r) * e + 0.5) * cs + (horiz ? arc * side : 0);
        drawPiece(x, y, cs, d, false, t, 0, lookAt, 1 + grow * Math.sin(e * Math.PI));
      };
      place(swap.db, swap.b, swap.a, 1, -0.08);  // behind, dipping
      place(swap.da, swap.a, swap.b, -1, 0.16);  // in front, lifting
    }

    // confetti
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.clearRect(0, 0, gameW, gameH);
    for (const p of fxParts) {
      fctx.globalAlpha = Math.max(0, p.life);
      if (p.star) {
        fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.rot);
        drawStar(fctx, 0, 0, p.r * 1.8, p.r * 0.7, p.color);
        fctx.restore();
      } else {
        fctx.fillStyle = p.color; fctx.beginPath(); fctx.arc(p.x, p.y, p.r, 0, 7); fctx.fill();
      }
    }
    fctx.globalAlpha = 1;

    // background shapes
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.clearRect(0, 0, gameW, gameH);
    for (const p of bgParts) drawShape(bctx, p, t);

    panel.style.transform = shake > 0.3 ? `translate(${(Math.random() - 0.5) * shake}px,${(Math.random() - 0.5) * shake}px)` : '';
  }

  /** One game piece: the colour's shape with a dot character sitting in it. */
  function drawPiece(x, y, cs, d, isPicked, t, shuffleK, lookAt, scale = 1) {
    let sx = scale, sy = scale, rot = 0, alpha = 1, lift = 0;
    if (isPicked && !reduceMotion) lift = Math.abs(Math.sin(t * 6)) * cs * 0.06; // little hop while waiting
    if (d.sel > 0) { const b = 1 + 0.3 * d.sel * Math.sin((1 - d.sel) * Math.PI * 3); sx *= b; sy *= 2 - b; } // boing
    if (d.squash > 0) { sx *= 1 + 0.18 * d.squash; sy *= 1 - 0.18 * d.squash; }
    if (d.wiggle > 0) rot = Math.sin(d.wiggle * 18) * 0.3 * d.wiggle;
    if (d.popping) { sx = sy = 1 + d.pop * 0.6; alpha = 1 - d.pop; }
    if (shuffleK) { sx = sy = 1 - shuffleK; rot = shuffleK * 9 * d.spin; }
    if (alpha <= 0 || sx <= 0.01) return;

    const col = COLORS[d.color], s = cs * TILE_K;
    ctx.save();
    ctx.globalAlpha = alpha;
    // soft shadow under the tile
    if (!d.popping && !shuffleK) {
      ctx.fillStyle = 'rgba(20,30,60,.12)';
      ctx.beginPath(); ctx.ellipse(x, y + s * 0.95, s * 0.7 * sx, s * 0.16, 0, 0, 7); ctx.fill();
    }
    ctx.translate(x, y - lift);
    ctx.rotate(rot);
    ctx.scale(sx, sy);
    // Stroke at double width, then fill over it: an outline around the whole shape only (the flower is overlapping circles).
    tilePath(ctx, TILE_SHAPES[d.color], s);
    ctx.lineJoin = 'round';
    ctx.lineWidth = s * 0.26;
    ctx.strokeStyle = col.fill;
    ctx.stroke();
    ctx.fillStyle = col.light;
    ctx.fill();
    ctx.restore();

    const happy = isPicked || d.popping || d.happy > 0;
    drawCharacter(ctx, x, y - lift, cs * DOT_K, {
      color: col, sx, sy, rot, alpha, shadow: false,
      mood: happy ? 'happy' : 'normal',
      mouth: happy ? 'smile' : null,
      look: lookAt ? lookToward(x, y, lookAt.x, lookAt.y) : idleLook(t, d.ph),
      open: d.blinkT < 0.13 ? 0.12 : 1,
    });
  }

  // ---------- Loop ----------
  function frame(now) {
    const dt = Math.min(0.033, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    update(dt, now / 1000);
    draw(now / 1000);
    raf = requestAnimationFrame(frame);
  }

  // ---------- Go ----------
  resize();
  applyWorld(true);
  newBoard();
  audio.jingle();
  lastT = performance.now();
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      raf = 0;
      ac.abort();
      ro.disconnect();
      for (const id of timeouts) clearTimeout(id);
      timeouts.clear();
      grid = []; popQueue = []; fxParts = []; bgParts = []; swap = null; drag = null;
      root.remove();
      scorePill.remove();
    },
  };
}

const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
}

/** Path for a tile shape centred on the origin, about `s` from centre to edge. */
function tilePath(c, shape, s) {
  c.beginPath();
  switch (shape) {
    case 'heart':
      c.moveTo(0, s * 0.95);
      c.bezierCurveTo(-s * 1.3, s * 0.1, -s * 0.95, -s * 1.1, 0, -s * 0.52);
      c.bezierCurveTo(s * 0.95, -s * 1.1, s * 1.3, s * 0.1, 0, s * 0.95);
      break;
    case 'square':
      if (c.roundRect) c.roundRect(-s * 0.86, -s * 0.86, s * 1.72, s * 1.72, s * 0.34);
      else c.rect(-s * 0.86, -s * 0.86, s * 1.72, s * 1.72);
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? s * 0.6 : s * 1.06;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr + s * 0.06);
      }
      c.closePath();
      break;
    case 'flower':
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        c.moveTo(Math.cos(a) * s * 0.56 + s * 0.4, Math.sin(a) * s * 0.56);
        c.arc(Math.cos(a) * s * 0.56, Math.sin(a) * s * 0.56, s * 0.4, 0, Math.PI * 2);
      }
      c.moveTo(s * 0.62, 0);
      c.arc(0, 0, s * 0.62, 0, Math.PI * 2);
      break;
    case 'diamond':
      c.moveTo(0, -s * 1.08); c.lineTo(s * 0.92, 0); c.lineTo(0, s * 1.08); c.lineTo(-s * 0.92, 0);
      c.closePath();
      break;
  }
}
