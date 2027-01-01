import type { CardKind, ElementId } from '../../core/types';
import { distilledRecipe, essenceId } from '../../data/distilled';
import { getRecipe } from '../../data/recipes';
import { INK, WHITE, at, both, box, circle, eyes, line, oval, path, svg } from './shapes';

// ---------- Elements and weathers, the parts many cards share ----------

const flame = (outer = '#f07b3f', inner = '#ffd24a') =>
  path('M32,3 C37,15 52,22 52,40 C52,53 43,61 32,61 C21,61 12,53 12,40 C12,29 20,26 22,15 C27,19 29,24 29,28 C33,21 34,12 32,3 Z', outer) +
  path('M32,30 C35,37 42,40 42,48 C42,55 38,58 32,58 C26,58 22,55 22,48 C22,42 25,41 26,36 C29,38 30,40 30,42 C32,38 33,34 32,30 Z', inner);
const drop = (fill = '#4aa3df', light = '#bfe6fb') =>
  path('M32,4 C38,18 52,28 52,42 C52,54 43,61 32,61 C21,61 12,54 12,42 C12,28 26,18 32,4 Z', fill) + line('M20,42 C20,49 24,53 29,54', light, 4);
const rock = (fill = '#a0845c', light = '#c4a87c', dark = '#7d6542') =>
  path('M6,48 L14,22 L32,10 L52,20 L60,44 L50,56 H14 Z', fill) + path('M14,22 L32,10 L52,20 L36,28 Z', light) + path('M36,28 L52,20 L60,44 L50,56 H38 Z', dark);
const gust = (color = '#9fd8cb', width = 6) =>
  line('M6,24 H40 C52,24 52,8 41,8 C35,8 33,12 34,16', color, width) + line('M10,36 H52 C62,36 61,52 51,51 C46,50 45,46 46,44', color, width) + line('M4,48 H28 C36,48 35,59 28,58', color, width);
const spark = (fill = '#f5d547') => path('M38,2 L12,36 H29 L23,62 L52,26 H35 L44,2 Z', fill);
const flake = (color = '#bfe3f5', width = 5) =>
  [0, 60, 120].map((turn) => `<g transform="rotate(${turn} 32 32)">${line('M32,5 V59 M24,11 L32,18 L40,11 M24,53 L32,46 L40,53', color, width)}</g>`).join('');
const sun = (fill = '#ffc83d', rays = '#f5a13c') =>
  [0, 45, 90, 135].map((turn) => `<g transform="rotate(${turn} 32 32)">${line('M32,4 V10 M32,54 V60', rays, 5)}</g>`).join('') + circle(32, 32, 15, fill);
const cloud = (fill = '#d5ddee') => circle(18, 36, 12, fill) + circle(33, 27, 16, fill) + circle(48, 36, 11, fill) + box(8, 34, 50, 14, 7, fill);
const rain = (color = '#4aa3df') => line('M18,50 L14,60 M33,50 L29,60 M48,50 L44,60', color, 5);

const ELEMENT_ART: Record<ElementId, string> = { fire: flame(), water: drop(), earth: rock(), air: gust(), spark: spark(), frost: flake() };
const ELEMENT_COLORS: Record<ElementId, string> = { fire: '#f07b3f', water: '#4aa3df', earth: '#a0845c', air: '#9fd8cb', spark: '#f5d547', frost: '#bfe3f5' };

// ---------- Things ----------

const shield = (fill: string, light: string) =>
  path('M32,4 L56,12 V30 C56,46 46,56 32,61 C18,56 8,46 8,30 V12 Z', fill) + path('M32,11 L49,17 V30 C49,42 42,49 32,53 Z', light);
const sword = (blade = '#e6ebf5', shade = '#a9b4cc') =>
  path('M52,4 L60,4 L60,12 L28,46 L18,36 Z', blade) + path('M60,4 V12 L28,46 L23,41 Z', shade) + line('M13,35 L29,51', '#c9a45a', 5) + line('M19,45 L9,55', '#8a5a3c', 6) + circle(8, 56, 4, '#c9a45a');
const pot = (brew: string, body = '#59648f', dark = '#414b73') =>
  path('M10,26 H54 C60,44 50,60 32,60 C14,60 4,44 10,26 Z', body) + path('M38,26 H54 C60,44 50,60 32,60 C44,54 46,40 38,26 Z', dark) + oval(32, 26, 26, 8, '#8a96c4') + oval(32, 25.5, 20, 5, brew);
const flask = (brew: string, light: string) =>
  path('M24,8 H40 V24 L56,50 C59,57 55,61 49,61 H15 C9,61 5,57 8,50 L24,24 Z', '#dff1fb') + path('M17,36 H47 L56,50 C59,57 55,61 49,61 H15 C9,61 5,57 8,50 Z', brew) + box(20, 3, 24, 7, 3, '#a9c0d6') + circle(26, 48, 4, light) + circle(39, 53, 3, light);
const bottle = (brew: string, light: string) =>
  box(26, 2, 12, 9, 3, '#a0744a') + box(25, 9, 14, 12, 2, '#dff1fb') + circle(32, 41, 20, '#dff1fb') + path('M13,38 C22,34 40,43 51,38 C53,52 44,59 32,59 C20,59 11,52 13,38 Z', brew) + circle(25, 48, 3, light) + circle(37, 51, 2.4, light);
const spoon = line('M52,4 L28,36', '#c99a5e', 6) + `<g transform="rotate(38 22 46)">${oval(22, 46, 10, 14, '#c99a5e')}${oval(22, 46, 6, 9.5, '#8a6238')}</g>`;
const burstStar = (fill: string, inner: string) =>
  path('M32,1 L39,18 L55,8 L47,25 L63,32 L47,39 L55,56 L39,46 L32,63 L25,46 L9,56 L17,39 L1,32 L17,25 L9,8 L25,18 Z', fill) + circle(32, 32, 10, inner);
const wave = (dark: string, light: string) =>
  path('M2,60 C2,30 16,10 38,10 C54,10 62,22 58,32 C54,24 44,24 42,32 C40,42 50,48 62,46 V60 Z', dark) + line('M10,54 C12,34 24,20 38,18', light, 4) + circle(52, 10, 3, light) + circle(60, 17, 2, light);
const arrows = (color: string) => line('M10,28 C12,14 28,6 42,12 L50,18 M50,6 V18 H38', color, 5) + line('M54,36 C52,50 36,58 22,52 L14,46 M14,58 V46 H26', color, 5);
const mountain = (fill: string, shade: string) => path('M2,58 L24,14 L36,34 L44,22 L62,58 Z', fill) + path('M24,14 L36,34 L44,22 L62,58 H34 Z', shade);
const glove = (fill: string, dark: string) =>
  path('M16,60 V38 L8,28 C5,23 11,19 15,23 L20,28 V12 C20,7 27,7 27,12 V8 C27,3 35,3 35,8 V11 C35,6 43,6 43,12 V18 C43,13 50,13 50,19 V40 C50,48 46,52 46,60 Z', fill) + box(14, 50, 34, 11, 3, dark);

const CARDS: Record<string, string> = {
  // ---------- Starter cards ----------
  strike: sword(),
  defend: shield('#3f7fbf', '#7db4e6'),
  emberBolt: line('M4,46 L20,34 M4,58 L26,44 M18,60 L32,50', '#f5a13c', 4) + at(18, 2, 0.72, flame(), 45),
  gatherEmber: at(8, -2, 0.75, flame()) + path('M4,44 C14,40 20,48 32,48 C44,48 50,40 60,44 C56,58 46,62 32,62 C18,62 8,58 4,44 Z', '#e8b98c'),
  gatherDew: at(10, -2, 0.7, drop()) + path('M4,38 C18,48 34,50 60,34 C60,52 46,62 30,62 C14,62 4,52 4,38 Z', '#6fae5a') + line('M8,44 C22,54 38,54 54,42', '#a6d98c', 3),
  gatherStone: at(10, 0, 0.7, rock()) + path('M4,44 C14,40 20,48 32,48 C44,48 50,40 60,44 C56,58 46,62 32,62 C18,62 8,58 4,44 Z', '#e8b98c'),
  gatherGust: gust() + path('M46,62 C44,54 50,50 58,52 C58,60 52,62 46,62 Z', '#6fae5a'),
  stir: at(0, 12, 0.85, pot('#8fe07a')) + at(14, -5, 0.72, spoon),

  // ---------- Weather ----------
  summonRain: cloud('#9fb4d1') + rain(),
  clearSkies: at(16, -2, 0.75, sun()) + at(-2, 20, 0.72, cloud('#eef3fb')),
  kindle: sun('#ff8a3c', '#ffc83d') + at(20, 20, 0.38, flame('#fff0b0', '#ffd24a')),
  callLightning: at(0, -6, 1, cloud('#8d86c4')) + at(18, 30, 0.52, spark()),
  firstFrost: at(0, -6, 1, cloud('#d5e4f2')) + at(6, 42, 0.32, flake('#8fd0f5', 7)) + at(34, 42, 0.32, flake('#8fd0f5', 7)),
  barometricShift: at(14, 14, 0.56, cloud('#eef3fb')) + arrows('#f5d547'),
  holdTheSky: box(12, 2, 40, 7, 3, '#c9a45a') + box(12, 55, 40, 7, 3, '#c9a45a') + path('M16,9 H48 C48,24 38,28 36,32 C38,36 48,40 48,55 H16 C16,40 26,36 28,32 C26,28 16,24 16,9 Z', '#dff1fb') + path('M21,18 H43 C41,25 34,27 32,31 C30,27 23,25 21,18 Z', '#6fa8dc') + path('M19,55 C20,46 28,45 32,40 C36,45 44,46 45,55 Z', '#6fa8dc') + line('M32,30 V42', '#6fa8dc', 2),
  scatterClouds: at(-4, 0, 0.62, cloud('#eef3fb')) + at(26, 26, 0.58, cloud('#a9b8d1')) + line('M40,12 H58 M50,4 L58,12 L50,20', '#9fd8cb', 5) + line('M24,52 H6 M14,44 L6,52 L14,60', '#9fd8cb', 5),
  weatherFront: at(0, 0, 0.72, cloud('#d5ddee')) + line('M6,52 H56 M44,40 L57,52 L44,62 M28,42 L40,52 L28,62', '#6fa8dc', 5),
  cloudburst: at(0, -8, 1, cloud('#6d86b0')) + [6, 24, 42].map((x) => at(x, 38, 0.28, drop())).join('') + at(15, 48, 0.24, drop()) + at(33, 48, 0.24, drop()),
  fogBank: at(4, -6, 0.88, cloud('#c3cbdc')) + line('M4,44 H44 M14,53 H60 M6,61 H38', '#9aa6bf', 5),
  sunbreak: path('M0,46 C12,36 52,36 64,46 V62 H0 Z', '#5d7bb0') + at(6, -2, 0.82, sun()) + path('M0,48 C14,40 30,46 64,42 V62 H0 Z', '#3d5a80'),
  lightningStorm: at(0, -8, 1, cloud('#6a5fa8')) + at(0, 30, 0.5, spark()) + at(17, 32, 0.5, spark('#fff0a0')) + at(34, 30, 0.5, spark()),

  // ---------- Brewing ----------
  doubleBoil: pot('#f5a13c') + line('M22,20 C16,14 28,10 22,3 M41,20 C35,14 47,10 41,3', '#e6ebf5', 4),
  bottleIt: bottle('#c77dff', '#ecd4ff'),
  simmer: at(0, -4, 1, pot('#8fe07a')) + [6, 24, 42].map((x) => at(x, 44, 0.28, flame())).join(''),
  catalyst: bottle('#3fc9a8', '#c4fff0') + at(33, -3, 0.48, burstStar('#ffe27a', WHITE)),
  boilOver: pot('#f07b3f') + path('M6,27 C10,20 20,26 24,22 C32,16 40,26 58,26 C60,34 56,36 54,44 C50,46 50,34 46,34 C40,34 42,46 37,46 C32,46 34,35 26,35 C18,35 20,54 14,52 C8,50 14,36 6,27 Z', '#f5a13c') + circle(22, 11, 4, '#f5a13c') + circle(40, 7, 5, '#f07b3f'),
  whisk: line('M8,58 L26,38', '#c99a5e', 7) + `<g transform="rotate(45 38 24)">${[14, 9, 3.5].map((rx) => `<ellipse cx="38" cy="22" rx="${rx}" ry="21" fill="none" stroke="#d5ddee" stroke-width="3.5"/>`).join('')}</g>`,
  perfectBrew: at(0, 8, 0.9, pot('#ffe27a')) + at(18, -6, 0.5, burstStar('#ffc83d', WHITE)) + circle(52, 12, 3, '#ffe27a') + circle(9, 16, 2.5, '#ffe27a'),
  quickMix: at(-5, 12, 0.66, flask('#e05a9a', '#fbc4de')) + at(27, 0, 0.66, flask('#3fc9a8', '#c4fff0')),
  flaskToss: line('M4,30 L14,26 M4,46 L16,40 M12,60 L22,50', '#9fb4d1', 4) + at(15, 0, 0.78, flask('#8fe07a', '#dcffd0'), 35),
  steadyHands: glove('#e8b98c', '#7b68c8'),
  skyHarvest: line('M12,34 C12,4 52,4 52,34', '#8a6238', 5) + at(6, 6, 0.44, sun()) + at(28, 8, 0.44, cloud('#eef3fb')) + path('M4,32 H60 L53,60 H11 Z', '#c99a5e') + line('M9,42 H55 M12,51 H52 M24,33 L26,59 M40,33 L38,59', '#8a6238', 3),
  catchTheSky: line('M44,40 L60,60', '#8a6238', 6) + circle(26, 24, 21, '#6fa8dc', 'opacity="0.5"') + line('M12,10 L40,38 M5,24 L26,45 M26,3 L47,24 M40,10 L12,38 M26,3 L5,24 M47,24 L26,45', '#dff1fb', 2) + circle(26, 24, 21, 'none', 'stroke="#c99a5e" stroke-width="5"') + at(14, 11, 0.4, spark()),

  // ---------- Tricks on enemy cauldrons ----------
  pilfer:
    pot('#4aa3df') + path('M6,34 C14,28 24,32 32,36 C40,32 50,28 58,34 C58,46 50,52 42,51 C37,50 34,47 32,44 C30,47 27,50 22,51 C14,52 6,46 6,34 Z', INK) + both(oval(21, 41, 6, 4, WHITE) + circle(22, 41, 2.4, INK)) +
    at(21, -3, 0.34, drop()),
  curdle: pot('#9ab83a') + eyes(24, 40, 42, 5) + line('M24,53 C28,49 36,49 40,53', INK, 3) + circle(20, 13, 5, '#9ab83a') + circle(36, 9, 7, '#b9d45a') + circle(47, 16, 3.5, '#9ab83a'),
  slush: path('M4,54 C4,44 14,46 16,36 C18,26 30,30 34,22 C40,24 42,34 50,36 C58,40 62,48 60,54 C50,62 14,62 4,54 Z', '#8fb0c8') + path('M10,54 C14,48 24,52 32,48 C42,46 50,50 54,54 C46,58 18,58 10,54 Z', '#bcd6e6') + at(22, 2, 0.34, flake('#dff1fb', 6)),

  // ---------- Fire ----------
  twinEmbers: at(-6, 10, 0.78, flame('#d9542b', '#ffb03c')) + at(22, 2, 0.78, flame()),
  sunstrike: at(-6, -6, 0.72, sun()) + at(4, 4, 0.94, `<g transform="matrix(-1 0 0 1 64 0)">${sword('#ffe9b0', '#f5a13c')}</g>`),
  fanTheFlames: at(-4, 6, 0.86, flame()) + line('M42,20 H54 C61,20 60,10 53,11 M44,34 H62 M42,48 H54 C61,48 60,58 53,57', '#9fd8cb', 5),
  heatShimmer: path('M0,46 C16,38 30,50 64,42 V62 H0 Z', '#e0a33a') + path('M0,54 C20,46 44,58 64,52 V62 H0 Z', '#c07f2a') + line('M14,38 C8,30 20,22 14,12 M32,36 C26,28 38,20 32,8 M50,36 C44,28 56,22 50,12', '#ff9a4a', 5),
  hearth: path('M4,62 V22 L32,4 L60,22 V62 Z', '#8d6a58') + path('M14,62 V38 C14,24 50,24 50,38 V62 Z', INK) + at(15, 27, 0.55, flame()) + line('M20,60 H44', '#8a5a3c', 5),

  // ---------- Water ----------
  deluge: at(-5, 8, 0.78, drop('#3383ba')) + at(21, 2, 0.78, drop()),
  undertow: [26, 18, 10].map((r, i) => `<path d="M${32 - r},34 A${r},${r * 0.8} 0 1 1 32,${34 + r * 0.8}" fill="none" stroke="${['#3383ba', '#4aa3df', '#8fd0f5'][i]}" stroke-width="6" stroke-linecap="round"/>`).join('') + circle(32, 34, 4, WHITE),
  riptide: path('M32,58 C12,50 4,36 8,18 C14,10 50,10 56,18 C60,36 52,50 32,58 Z', '#f3c9b0') + line('M32,56 L14,17 M32,56 L23,13 M32,56 V12 M32,56 L41,13 M32,56 L50,17', '#d98f78', 3) + path('M22,54 H42 L38,62 H26 Z', '#d98f78'),
  raincoat: path('M22,14 L8,26 L4,46 L14,48 L16,40 V61 H48 V40 L50,48 L60,46 L56,26 L42,14 Z', '#f5c83d') + path('M20,18 C18,2 46,2 44,18 L38,24 H26 Z', '#dca82a') + oval(32, 15, 7, 7, INK) + line('M32,26 V60', '#dca82a', 2.5) + circle(37, 35, 2, '#8a6238') + circle(37, 47, 2, '#8a6238'),
  tidalWave: wave('#2f78b0', '#bfe6fb'),
  risingTide: at(12, -6, 0.62, drop()) + path('M0,40 C8,34 14,34 21,40 C28,46 36,46 43,40 C50,34 58,34 64,40 V62 H0 Z', '#4aa3df') + path('M0,51 C8,45 14,45 21,51 C28,57 36,57 43,51 C50,45 58,45 64,51 V62 H0 Z', '#2f78b0'),

  // ---------- Earth and air ----------
  brace: box(4, 8, 56, 48, 3, '#6b4a3a') + [[6, 10, 25], [33, 10, 25], [6, 26, 12], [20, 26, 24], [46, 26, 12], [6, 42, 25], [33, 42, 25]].map(([x, y, w]) => box(x!, y!, w!, 12, 2, '#c4704f')).join(''),
  earthenWall: path('M4,60 V18 H14 V10 H24 V18 H40 V10 H50 V18 H60 V60 Z', '#a0845c') + line('M4,32 H60 M4,46 H60 M22,19 V31 M44,19 V31 M14,33 V45 M34,33 V45 M52,33 V45 M24,47 V60 M44,47 V60', '#7d6542', 3) + path('M4,60 C12,52 18,58 26,54 C36,50 46,58 60,54 V62 H4 Z', '#6fae5a'),
  galeForce: gust('#d4f2ea', 7) + path('M50,60 C44,52 52,46 62,50 C62,58 56,62 50,60 Z', '#6fae5a') + path('M14,16 C6,14 6,6 14,2 C20,8 20,14 14,16 Z', '#6fae5a'),
  openSky: path('M36,2 L60,26 L32,44 L16,18 Z', '#e0603a') + path('M36,2 L32,44 L16,18 Z', '#f5a13c') + line('M36,2 L32,44 M16,18 L60,26', '#fff0d0', 2) + line('M32,44 C26,50 34,54 24,58 C18,61 12,56 6,62', '#d5ddee', 3) + path('M22,52 L32,58 L31,50 Z', '#4aa3df'),

  // ---------- Spark ----------
  thunderclap: burstStar('#f5a13c', '#ffe27a') + at(18, 16, 0.45, spark(INK)),
  staticShock: spark() + line('M6,12 L14,20 M4,32 H11 M8,50 L15,44 M58,52 L50,45 M60,34 H54 M58,10 L52,15', '#9fd3ff', 4),
  staticCharge: box(24, 2, 16, 8, 2, '#a9b4cc') + box(12, 8, 40, 54, 7, '#59648f') + box(17, 30, 30, 27, 4, '#6fd08a') + at(17, 18, 0.48, spark()),
  forkedLightning: path('M30,0 L38,0 L34,18 H42 L36,34 L58,62 L30,38 L10,60 L24,32 L22,22 H26 Z', '#f5d547') + path('M30,0 L38,0 L34,18 H42 L36,34 L30,38 L33,24 H26 Z', '#fff0a0'),
  conductor: line('M10,56 L54,10', '#e6ebf5', 5) + circle(11, 55, 7, '#8a5a3c') + at(34, 24, 0.44, spark()) + at(4, 2, 0.48, circle(18, 50, 11, '#c7a4ff') + line('M27,50 V10 L50,4 V18', '#c7a4ff', 6)),
  thunderhead: path('M4,50 C0,40 10,34 14,34 C10,20 24,14 30,16 C36,2 56,8 54,22 C64,24 64,42 56,50 Z', '#57479f') + path('M20,50 C18,40 28,36 34,38 C40,28 54,32 54,42 C60,44 58,50 56,50 Z', '#8d86c4') + at(21, 36, 0.42, spark()),

  // ---------- Frost ----------
  frostbite: flake('#8fd0f5', 6) + circle(32, 32, 9, '#d9534f') + circle(29, 29, 2.5, '#f9b4b0'),
  rime: shield('#6fb7de', '#d6eefa') + at(18, 16, 0.44, flake('#2f78b0', 7)),
  snowdrift: circle(32, 46, 17, '#f3f8fc') + circle(32, 20, 13, '#f3f8fc') + eyes(27, 37, 18, 2.2, INK) + path('M32,21 L45,25 L32,26 Z', '#f07b3f') + circle(32, 40, 2, INK) + circle(32, 48, 2, INK) + box(19, 29, 26, 6, 3, '#d9534f') + line('M15,42 L4,34 M49,42 L60,34', '#8a5a3c', 3),
  hailstones: line('M26,4 L20,12 M48,2 L42,12 M60,24 L52,34', '#9fb4d1', 4) + circle(16, 24, 12, '#cfe6f2') + circle(42, 24, 10, '#a9d0e6') + circle(32, 48, 14, '#cfe6f2') + circle(12, 20, 3.5, WHITE) + circle(39, 21, 3, WHITE) + circle(27, 43, 4, WHITE),
  hoarfrost: path('M32,2 L46,16 L40,60 H24 L18,16 Z', '#8fd0f5') + path('M32,2 L46,16 L40,60 H32 Z', '#5cb0e0') + path('M12,26 L20,34 L22,60 H8 L4,36 Z', '#bfe3f5') + path('M52,26 L60,36 L56,60 H42 L44,34 Z', '#bfe3f5'),
  avalanche: mountain('#8fb0c8', '#6a8ca6') + path('M24,14 L32,27 L26,32 L21,27 L15,32 Z', WHITE) + path('M44,22 L51,34 L45,38 L39,30 Z', WHITE) + circle(12, 54, 8, '#eef4fa') + circle(27, 55, 7, '#dbe8f2') + circle(41, 54, 8, '#eef4fa') + circle(54, 56, 6, '#dbe8f2') + circle(32, 42, 4, '#eef4fa'),

  // ---------- Clear skies ----------
  clarity: path('M4,32 C16,14 48,14 60,32 C48,50 16,50 4,32 Z', WHITE) + circle(32, 32, 12, '#6fa8dc') + circle(32, 32, 6, INK) + circle(28, 28, 3, WHITE) + line('M32,3 V9 M12,8 L16,14 M52,8 L48,14', '#ffc83d', 4),
  sunbeam: path('M30,18 L64,40 V62 H34 Z', '#ffe27a', 'opacity="0.75"') + path('M30,18 L64,54 V62 H50 Z', '#fff6c4', 'opacity="0.9"') + at(-6, -6, 0.8, sun()),
  dazzle: path('M32,2 C34,22 42,30 62,32 C42,34 34,42 32,62 C30,42 22,34 2,32 C22,30 30,22 32,2 Z', '#ffe27a') + circle(32, 32, 7, WHITE) + at(42, 0, 0.3, path('M32,2 C34,22 42,30 62,32 C42,34 34,42 32,62 C30,42 22,34 2,32 C22,30 30,22 32,2 Z', WHITE)) + at(2, 42, 0.3, path('M32,2 C34,22 42,30 62,32 C42,34 34,42 32,62 C30,42 22,34 2,32 C22,30 30,22 32,2 Z', WHITE)),
  basking: at(34, -4, 0.48, sun()) + path('M0,54 C16,46 48,46 64,54 V62 H0 Z', '#e8cf94') + line('M28,24 L36,54', '#8a6238', 4) + path('M4,32 C4,14 20,6 32,12 C42,16 50,20 52,24 Z', '#e0603a') + path('M15,29.5 C14,20 20,12 27,10.5 C32,14 38,20 39,26 Z', '#fff0d0'),
  noonSun: sun('#ffc83d', '#ff8a3c') + circle(32, 32, 9, '#fff0a0') + both(line('M9,20 L13,23 M9,44 L13,41', '#ffc83d', 4)),
  skyfall: line('M4,10 L24,28 M18,2 L34,18 M2,30 L18,42', '#9fb4d1', 4) + at(14, 14, 0.8, path('M32,2 L41,22 L62,24 L46,39 L51,61 L32,49 L13,61 L18,39 L2,24 L23,22 Z', '#ffc83d') + path('M32,2 L41,22 L62,24 L46,39 L51,61 L32,49 Z', '#f5a13c')),
};

/** A distilled card: a flask of its recipe's elements, or the elements themselves (an essence). */
function distilled(elements: readonly ElementId[], essence: boolean): string {
  const colors = elements.map((e) => ELEMENT_COLORS[e]);
  if (essence) {
    const spots = elements.length > 2 ? [[17, 0, 0.47], [0, 31, 0.47], [34, 31, 0.47]] : [[-1, 14, 0.56], [29, 14, 0.56]];
    return circle(32, 32, 30, '#9b6bd6', 'opacity="0.35"') + elements.map((e, i) => at(spots[i]![0]!, spots[i]![1]!, spots[i]![2]!, ELEMENT_ART[e])).join('');
  }
  // Layers of color, one for each element, clipped to the flask by following its slanted sides.
  const top = 30;
  const step = 31 / colors.length;
  const half = (y: number) => (y < 50 ? 8 + (y - 24) * 0.615 : 24);
  const layers = colors.map((color, i) => {
    const y1 = top + i * step;
    const y2 = y1 + step;
    return i === colors.length - 1
      ? path(`M${32 - half(y1)},${y1} H${32 + half(y1)} L56,50 C59,57 55,61 49,61 H15 C9,61 5,57 8,50 Z`, color)
      : path(`M${32 - half(y1)},${y1} H${32 + half(y1)} L${32 + half(y2) + 0.5},${y2 + 0.5} H${32 - half(y2) - 0.5} Z`, color);
  });
  return (
    path('M24,8 H40 V24 L56,50 C59,57 55,61 49,61 H15 C9,61 5,57 8,50 L24,24 Z', '#dff1fb') + layers.join('') +
    box(20, 3, 24, 7, 3, '#a9c0d6') + circle(25, 50, 3.5, WHITE, 'opacity="0.55"') + circle(37, 42, 2.5, WHITE, 'opacity="0.55"') + circle(40, 54, 2.5, WHITE, 'opacity="0.55"')
  );
}

export const CARD_ART_IDS = Object.keys(CARDS);

/** A card's picture: its own, a distilled card's, or a plain one for its kind. */
export function cardArt(def: { id: string; kind: CardKind }): string {
  const own = CARDS[def.id];
  if (own) return svg(own);
  const recipe = distilledRecipe(def.id);
  if (recipe) return svg(distilled(getRecipe(recipe).elements, def.id === essenceId(recipe)));
  return svg(def.kind === 'attack' ? sword() : shield('#3f7fbf', '#7db4e6'));
}
