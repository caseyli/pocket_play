// The list of games shown in the picker.
// To add a game: create games/<id>/ with a module exporting start(container, opts) and stop(),
// then add an entry here (and add its files to the precache list in sw.js).

const eye = (cx, cy) =>
  `<circle cx="${cx - 5}" cy="${cy - 3}" r="4" fill="#fff"/><circle cx="${cx + 5}" cy="${cy - 3}" r="4" fill="#fff"/>` +
  `<circle cx="${cx - 4}" cy="${cy - 2}" r="2" fill="#1d2340"/><circle cx="${cx + 6}" cy="${cy - 2}" r="2" fill="#1d2340"/>`;
const dot = (cx, cy, fill) => `<circle cx="${cx}" cy="${cy}" r="15" fill="${fill}"/>${eye(cx, cy)}`;

const dotsArt = `
<svg viewBox="0 0 120 100" aria-hidden="true">
  <path d="M30 70 L60 70 L60 40" stroke="#3A86FF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <g class="bob">${dot(30, 70, '#3A86FF')}</g>
  <g class="bob">${dot(60, 70, '#3A86FF')}</g>
  <g class="bob">${dot(60, 40, '#3A86FF')}</g>
  <g class="bob">${dot(92, 40, '#FF4D6D')}</g>
  ${dot(92, 72, '#FFC93C')}
  ${dot(30, 40, '#2EC27E')}
</svg>`;

const kartArt = `
<svg viewBox="0 0 120 100" aria-hidden="true">
  <rect x="99" y="10" width="17" height="46" rx="7" fill="#2b2f45"/>
  <circle cx="107.5" cy="20" r="5" fill="#5a5f78"/><circle cx="107.5" cy="33" r="5" fill="#5a5f78"/>
  <circle cx="107.5" cy="46" r="5.5" fill="#2EC27E"/>
  <path d="M8 62h14M4 72h16M10 82h12" stroke="#b9d4ee" stroke-width="4" stroke-linecap="round"/>
  <g class="bob">
    <rect x="27" y="68" width="15" height="21" rx="5" fill="#2b2f45"/><rect x="78" y="68" width="15" height="21" rx="5" fill="#2b2f45"/>
    <rect x="33" y="57" width="54" height="26" rx="9" fill="#FF4D6D"/>
    <rect x="35" y="51" width="50" height="6" rx="3" fill="#C9184A"/>
    <rect x="30" y="78" width="60" height="7" rx="3.5" fill="#3a3f5a"/>
    <circle cx="44" cy="70" r="3.5" fill="#ff3b3b"/><circle cx="76" cy="70" r="3.5" fill="#ff3b3b"/>
    <circle cx="60" cy="34" r="17" fill="#FF4D6D"/>
    <circle cx="54" cy="31" r="4.5" fill="#fff"/><circle cx="66" cy="31" r="4.5" fill="#fff"/>
    <circle cx="54" cy="29" r="2.3" fill="#1d2340"/><circle cx="66" cy="29" r="2.3" fill="#1d2340"/>
  </g>
</svg>`;

const dinerArt = `
<svg viewBox="0 0 120 100" aria-hidden="true">
  <rect x="4" y="74" width="112" height="10" rx="5" fill="#e8a46a"/>
  <ellipse cx="82" cy="72" rx="28" ry="8" fill="#cfe0ff"/><ellipse cx="82" cy="70" rx="26" ry="7" fill="#fff"/>
  <path d="M64 66c-3-2-3-8 2-9 3-1 5 0 8 0s5-1 8 0c5 1 5 7 2 9v3H64z" fill="#d9964a"/>
  <path d="M66 62h20v5H66z" fill="#b0254f"/>
  <path d="M64 58c-3-2-3-8 2-9 3-1 5 0 8 0s5-1 8 0c5 1 5 7 2 9v4H64z" fill="#ffe0a3"/>
  <g class="bob">
    <circle cx="34" cy="56" r="17" fill="#2EC27E"/>
    <circle cx="28" cy="53" r="4.5" fill="#fff"/><circle cx="40" cy="53" r="4.5" fill="#fff"/>
    <circle cx="29" cy="54" r="2.3" fill="#1d2340"/><circle cx="41" cy="54" r="2.3" fill="#1d2340"/>
    <path d="M29 62a6 6 0 0 0 10 0" stroke="#1d2340" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="28" cy="34" r="6.5" fill="#fff"/><circle cx="40" cy="34" r="6.5" fill="#fff"/><circle cx="34" cy="30" r="7.5" fill="#fff"/>
    <rect x="23" y="34" width="22" height="7" rx="2.5" fill="#e4e9f3"/>
  </g>
  <path d="M104 22l2.4 5 5.4.6-4 3.7 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.7 5.4-.6z" fill="#FFC93C"/>
</svg>`;

const golfArt = `
<svg viewBox="0 0 120 100" aria-hidden="true">
  <ellipse cx="66" cy="62" rx="50" ry="17" fill="#FF4D6D" opacity=".38"/>
  <ellipse cx="66" cy="62" rx="38" ry="13" fill="#2EC27E" opacity=".25"/>
  <ellipse cx="66" cy="62" rx="27" ry="9" fill="#FF4D6D" opacity=".38"/>
  <ellipse cx="66" cy="62" rx="15" ry="5" fill="#fff" opacity=".9"/>
  <ellipse cx="66" cy="62" rx="5" ry="2" fill="#1d2340"/>
  <path d="M66 62V18" stroke="#c9ccd8" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M66 18c8 2 14 5 20 9-6 3-12 6-20 8z" fill="#FF4D6D"/>
  <path d="M22 86c4-14 9-24 14-30" stroke="#b9d4ee" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round" fill="none"/>
  <g class="bob">
    <circle cx="24" cy="80" r="13" fill="#3A86FF"/>
    <circle cx="19.5" cy="77" r="3.8" fill="#fff"/><circle cx="28.5" cy="77" r="3.8" fill="#fff"/>
    <circle cx="20.5" cy="75.6" r="1.9" fill="#1d2340"/><circle cx="29.5" cy="75.6" r="1.9" fill="#1d2340"/>
  </g>
</svg>`;

const carveArt = `
<svg viewBox="0 0 120 100" aria-hidden="true">
  <rect x="6" y="18" width="14" height="34" rx="4" fill="#3A86FF"/>
  <rect x="100" y="22" width="12" height="26" rx="4" fill="#3A86FF"/>
  <rect x="18" y="20" width="84" height="30" rx="4" fill="#7a5236"/>
  <path d="M60 20h42v30H60z" fill="#f0c58a"/>
  <circle cx="65" cy="36" r="5.5" fill="#86E6B9"/><circle cx="73" cy="35.5" r="6" fill="#2EC27E"/>
  <circle cx="81" cy="35" r="6.3" fill="#86E6B9"/>
  <circle cx="91" cy="34" r="9" fill="#2EC27E"/>
  <path d="M88 26c-1-3-2-5-4-6M94 26c1-3 2-5 4-6" stroke="#1d2340" stroke-width="1.4" stroke-linecap="round" fill="none"/>
  <circle cx="84" cy="20" r="1.6" fill="#FF4D6D"/><circle cx="98" cy="20" r="1.6" fill="#FF4D6D"/>
  <circle cx="88" cy="32" r="2.4" fill="#fff"/><circle cx="94.5" cy="32" r="2.4" fill="#fff"/>
  <circle cx="88.5" cy="32.3" r="1.2" fill="#1d2340"/><circle cx="95" cy="32.3" r="1.2" fill="#1d2340"/>
  <path d="M88.5 36.5a3 3 0 0 0 5.5 0" stroke="#1d2340" stroke-width="1.2" fill="none" stroke-linecap="round"/>
  <path d="M22 28h34M22 40h34" stroke="#5e3d27" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 7"/>
  <rect x="62" y="52" width="4" height="22" rx="2" fill="#a9b2c8"/>
  <rect x="61" y="66" width="6" height="16" rx="3" fill="#c98a4b"/>
  <g class="bob">
    <circle cx="64" cy="86" r="11" fill="#FFC93C"/>
    <circle cx="60" cy="83" r="3.4" fill="#fff"/><circle cx="68" cy="83" r="3.4" fill="#fff"/>
    <circle cx="60.5" cy="81.6" r="1.7" fill="#1d2340"/><circle cx="68.5" cy="81.6" r="1.7" fill="#1d2340"/>
  </g>
  <g fill="#f0c58a"><rect x="40" y="88" width="7" height="3" rx="1" transform="rotate(20 43 89)"/><rect x="82" y="90" width="8" height="3" rx="1" transform="rotate(-15 86 91)"/><rect x="92" y="86" width="6" height="3" rx="1"/></g>
</svg>`;

const swapArt = `
<svg viewBox="0 0 120 100" aria-hidden="true">
  <path d="M36 34c8-14 40-14 48 0" stroke="#9aa6c2" stroke-width="4" stroke-linecap="round" fill="none"/>
  <path d="M78 27l7 8-10 2" stroke="#9aa6c2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M84 78c-8 14-40 14-48 0" stroke="#9aa6c2" stroke-width="4" stroke-linecap="round" fill="none"/>
  <path d="M42 85l-7-8 10-2" stroke="#9aa6c2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <g class="bob">
    <path d="M32 84C4 66 8 34 32 48C56 34 60 66 32 84z" fill="#FF9DB0" stroke="#FF4D6D" stroke-width="4" stroke-linejoin="round"/>
    ${dot(32, 61, '#FF4D6D').replace('r="15"', 'r="12"')}
  </g>
  <g class="bob">
    <rect x="66" y="36" width="40" height="40" rx="11" fill="#8DBBFF" stroke="#3A86FF" stroke-width="4"/>
    ${dot(86, 56, '#3A86FF').replace('r="15"', 'r="12"')}
  </g>
</svg>`;

export const GAMES = [
  {
    id: 'dots',
    name: 'Dot Pop',
    art: dotsArt,
    module: new URL('../games/dots/dots.js', import.meta.url).href,
    styles: new URL('../games/dots/dots.css', import.meta.url).href,
  },
  {
    id: 'kart',
    name: 'Dot Dash',
    art: kartArt,
    module: new URL('../games/kart/kart.js', import.meta.url).href,
    styles: new URL('../games/kart/kart.css', import.meta.url).href,
  },
  {
    id: 'diner',
    name: 'Dot Diner',
    art: dinerArt,
    module: new URL('../games/diner/diner.js', import.meta.url).href,
    styles: new URL('../games/diner/diner.css', import.meta.url).href,
  },
  {
    id: 'golf',
    name: 'Dot Golf',
    art: golfArt,
    module: new URL('../games/golf/golf.js', import.meta.url).href,
    styles: new URL('../games/golf/golf.css', import.meta.url).href,
  },
  {
    id: 'carve',
    name: 'Dot Carve',
    art: carveArt,
    module: new URL('../games/carve/carve.js', import.meta.url).href,
    styles: new URL('../games/carve/carve.css', import.meta.url).href,
  },
  {
    id: 'swap',
    name: 'Dot Swap',
    art: swapArt,
    module: new URL('../games/swap/swap.js', import.meta.url).href,
    styles: new URL('../games/swap/swap.css', import.meta.url).href,
  },
];
