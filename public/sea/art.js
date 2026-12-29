// VERSION: v8.0.0 — 2026-12-29 — 바다 2D판 그림(신규)
// 부품·바다 생물·보물섬을 모두 캔버스 도형으로 그린다. 길이 단위는 '칸'이며 부르는 쪽에서 크기를 맞춘다.
import { PARTS, PART_KEYS, ITEM_KEYS, BOXES, LV_COLORS } from '../shared/data.js';

const TAU = Math.PI * 2, INK = '#10283c';
export const disc = (g, x, y, r, fill, stroke = INK, lw = 0.07) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
export const oval = (g, x, y, rx, ry, fill, stroke = INK, lw = 0.07) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const box = (g, x, y, w, h, fill, stroke = INK, lw = 0.07) => { g.fillStyle = fill; g.fillRect(x - w / 2, y - h / 2, w, h); if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.strokeRect(x - w / 2, y - h / 2, w, h); } };
const poly = (g, pts, fill, stroke = INK, lw = 0.07) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const line = (g, pts, color, lw) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); };

const BLOCK = { frame: ['#b9854f', '#8a5a30'], iron: ['#9aa4b0', '#6a7480'], steel: ['#c4d0dc', '#7d8a9a'], stone: ['#8d9288', '#636a60'], alloy: ['#d8c9a0', '#a8946a'], obsid: ['#3a2f55', '#191228'], spike: ['#7b4a7e', '#4a2450'], regrow: ['#ee7f72', '#b8463e'], boom: ['#8a4a2a', '#5a2a18'] };
const UTIL = { engine: '#c8653a', crew: '#c9a15e', radar: '#4a86b8', battery: '#5a4a42', repair: '#a9783c', shield: '#3fb6d8', lens: '#d8c8f0', plate: '#4f9a80', vamp: '#a0405a', layer: '#4a5560', mint: '#d8a830', heart: '#b84a48', magnet: '#8a8f98', booster: '#e8e0cc' };

// 무기: (0,0) 가운데, +y 가 조준 방향
const GUN = {
  mg: (g) => { disc(g, 0, 0, 0.3, '#59636e'); box(g, -0.1, 0.36, 0.1, 0.46, '#2c333b'); box(g, 0.1, 0.36, 0.1, 0.46, '#2c333b'); },
  cannon: (g) => { box(g, 0, -0.05, 0.56, 0.42, '#7a5030'); poly(g, [-0.2, -0.2, 0.2, -0.2, 0.15, 0.6, -0.15, 0.6], '#333b44'); disc(g, 0, 0.6, 0.15, '#20262c'); },
  ballista: (g) => { line(g, [-0.42, 0.1, 0, 0.34, 0.42, 0.1], '#6b4424', 0.11); line(g, [0, -0.34, 0, 0.55], '#d8d0c0', 0.09); poly(g, [-0.11, 0.45, 0, 0.68, 0.11, 0.45], '#c8d4e0'); disc(g, 0, -0.1, 0.17, '#8a5a30'); },
  flame: (g) => { disc(g, 0, -0.1, 0.3, '#a83a28'); poly(g, [-0.1, 0.1, 0.1, 0.1, 0.22, 0.56, -0.22, 0.56], '#3a3032'); disc(g, 0, 0.56, 0.11, '#ffb030', null); },
  tesla: (g) => { disc(g, 0, 0, 0.36, '#3c6a58'); line(g, [-0.2, -0.2, 0.18, -0.06, -0.14, 0.08, 0.2, 0.22], '#aef4ff', 0.1); disc(g, 0, 0, 0.1, '#e8ffff', null); },
  missile: (g) => { for (const x of [-0.2, 0.2]) { oval(g, x, 0.08, 0.13, 0.42, '#7a8894'); disc(g, x, 0.36, 0.09, '#e05040', null); poly(g, [x - 0.14, -0.4, x, -0.22, x + 0.14, -0.4], '#465058'); } },
  saw: (g) => { const p = []; for (let i = 0; i < 20; i++) { const r = i % 2 ? 0.34 : 0.5, a = (i / 20) * TAU; p.push(Math.cos(a) * r, Math.sin(a) * r); } poly(g, p, '#dfe6ec'); disc(g, 0, 0, 0.15, '#7a8894'); },
  frost: (g) => { poly(g, [0, -0.46, 0.4, 0, 0.2, 0.42, -0.24, 0.4, -0.4, -0.04], '#bfeaff'); poly(g, [0, -0.3, 0.16, 0.1, -0.16, 0.14], '#ffffff', null); },
  shotgun: (g) => { box(g, 0, -0.14, 0.5, 0.4, '#7a5030'); for (const x of [-0.18, 0, 0.18]) box(g, x, 0.28, 0.15, 0.5, '#3a424c'); },
  laser: (g) => { disc(g, 0, 0, 0.34, '#f0ead8'); disc(g, 0, 0, 0.2, '#e0483c'); box(g, 0, 0.36, 0.16, 0.36, '#ffe070'); },
  mortar: (g) => { box(g, 0, -0.1, 0.62, 0.34, '#5a4a38'); disc(g, 0, 0.1, 0.3, '#414a3c'); disc(g, 0, 0.14, 0.16, '#15180f'); },
  rail: (g) => { box(g, -0.16, 0.14, 0.12, 0.94, '#35707a'); box(g, 0.16, 0.14, 0.12, 0.94, '#35707a'); box(g, 0, -0.18, 0.5, 0.3, '#244a54'); line(g, [0, -0.05, 0, 0.56], '#8ae8ff', 0.07); },
  poison: (g) => { disc(g, 0, -0.08, 0.32, '#6f9a38'); box(g, 0, 0.34, 0.18, 0.32, '#43602a'); disc(g, -0.08, -0.14, 0.09, '#c8f060', null); disc(g, 0.11, 0, 0.06, '#c8f060', null); },
  gravity: (g) => { disc(g, 0, 0, 0.4, '#3a2a66'); g.beginPath(); for (let i = 0; i < 40; i++) { const a = i * 0.34, r = i * 0.0085; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.strokeStyle = '#c8a8ff'; g.lineWidth = 0.08; g.stroke(); },
  orbit: (g) => { disc(g, 0, 0, 0.42, null, '#8a98a6', 0.08); for (const a of [0, 2.09, 4.19]) poly(g, [Math.cos(a) * 0.55, Math.sin(a) * 0.55, Math.cos(a + 0.5) * 0.32, Math.sin(a + 0.5) * 0.32, Math.cos(a - 0.1) * 0.3, Math.sin(a - 0.1) * 0.3], '#dfe6ec'); disc(g, 0, 0, 0.13, '#56636e'); },
  drone: (g) => { disc(g, 0, 0, 0.34, '#c8a060'); for (const [x, y] of [[-0.12, -0.06], [0.14, 0.02], [-0.02, 0.16]]) { line(g, [x - 0.16, y - 0.05, x, y + 0.04, x + 0.16, y - 0.05], '#ffffff', 0.08); } },
  drill: (g) => { box(g, 0, -0.2, 0.46, 0.34, '#59636e'); poly(g, [-0.22, -0.04, 0.22, -0.04, 0, 0.66], '#e0c060'); line(g, [-0.15, 0.14, 0.11, 0.24], INK, 0.06); line(g, [-0.08, 0.34, 0.06, 0.4], INK, 0.06); },
  blade: (g) => { g.beginPath(); g.moveTo(-0.06, -0.14); g.quadraticCurveTo(0.42, 0.2, 0.1, 0.7); g.quadraticCurveTo(0.08, 0.24, -0.16, -0.04); g.closePath(); g.fillStyle = '#e8eef4'; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.07; g.stroke(); box(g, -0.08, -0.16, 0.38, 0.1, '#d8a830'); box(g, -0.1, -0.34, 0.11, 0.26, '#6b4424'); },
  lance: (g) => { line(g, [0, -0.45, 0, 0.55], '#c8a060', 0.1); line(g, [-0.22, 0.42, -0.22, 0.24, 0.22, 0.24, 0.22, 0.42], '#e8d070', 0.09); for (const x of [-0.22, 0, 0.22]) poly(g, [x - 0.08, x ? 0.4 : 0.52, x, x ? 0.62 : 0.76, x + 0.08, x ? 0.4 : 0.52], '#f0f4f8'); },
  mace: (g) => { line(g, [0, -0.4, 0, 0.16], '#8a5a30', 0.12); disc(g, 0, 0.3, 0.24, '#4a545e'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(g, [Math.cos(a) * 0.22, 0.3 + Math.sin(a) * 0.22, Math.cos(a) * 0.38, 0.3 + Math.sin(a) * 0.38], '#dfe6ec', 0.07); } },
  fist: (g) => { g.beginPath(); g.moveTo(-0.26, -0.36); g.bezierCurveTo(0.5, -0.14, -0.4, 0.2, 0.14, 0.62); g.strokeStyle = INK; g.lineWidth = 0.34; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#c0567a'; g.lineWidth = 0.24; g.stroke(); for (const [x, y] of [[0.04, -0.18], [-0.05, 0.14], [0.03, 0.4]]) disc(g, x, y, 0.06, '#ffd0dc', null); },
  ram: (g) => { poly(g, [-0.46, -0.3, 0.46, -0.3, 0, 0.62], '#c89a40'); line(g, [0, -0.2, 0, 0.44], '#7a5a20', 0.08); },
};

function utilIcon(g, k) {
  if (k === 'engine') { disc(g, 0, 0.05, 0.22, '#3a3438'); disc(g, 0, 0.05, 0.09, '#ffb040', null); disc(g, 0.16, -0.22, 0.09, '#eee', null); } else if (k === 'crew') { disc(g, 0, -0.1, 0.14, '#f0c8a0'); oval(g, 0, 0.18, 0.22, 0.14, '#2f5f9a'); box(g, 0, -0.22, 0.34, 0.1, '#c8402f'); }
  else if (k === 'radar') { line(g, [-0.22, 0.2, 0.2, -0.18], '#d8a830', 0.18); disc(g, 0.22, -0.2, 0.11, '#bfeaff'); } else if (k === 'battery') { for (const [x, y] of [[-0.14, 0.1], [0.14, 0.1], [0, -0.14]]) disc(g, x, y, 0.14, '#24202a'); }
  else if (k === 'repair') { line(g, [-0.2, 0.22, 0.12, -0.1], '#e8d8b0', 0.1); box(g, 0.14, -0.14, 0.3, 0.16, '#8a98a6'); } else if (k === 'shield') { disc(g, 0, 0, 0.28, '#8fe8ff'); disc(g, 0, 0, 0.15, '#e8ffff', null); }
  else if (k === 'lens' || k === 'mint') { poly(g, [0, -0.28, 0.24, 0, 0, 0.28, -0.24, 0], k === 'mint' ? '#ffe070' : '#ffffff'); } else if (k === 'plate') { for (const [x, y] of [[-0.13, -0.08], [0.13, -0.08], [0, 0.13]]) disc(g, x, y, 0.15, '#8ad8b0'); }
  else if (k === 'vamp') { poly(g, [0, -0.28, 0.2, 0.08, 0, 0.26, -0.2, 0.08], '#ff5a78'); } else if (k === 'layer') { disc(g, 0, 0, 0.18, '#20262c'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; line(g, [Math.cos(a) * 0.18, Math.sin(a) * 0.18, Math.cos(a) * 0.3, Math.sin(a) * 0.3], '#20262c', 0.07); } }
  else if (k === 'heart') { box(g, 0, 0.06, 0.46, 0.34, '#e8c890'); poly(g, [-0.3, -0.1, 0, -0.32, 0.3, -0.1], '#8a2f2a'); } else if (k === 'magnet') { g.beginPath(); g.arc(0, 0.04, 0.18, 0, Math.PI); g.strokeStyle = '#e8eef4'; g.lineWidth = 0.1; g.stroke(); line(g, [0.18, 0.04, 0.18, -0.26], '#c8a060', 0.08); }
  else if (k === 'booster') { line(g, [0, -0.34, 0, 0.34], '#6b4424', 0.09); poly(g, [0.02, -0.28, 0.32, 0.12, 0.02, 0.16], '#ffffff'); poly(g, [-0.02, -0.18, -0.26, 0.2, -0.02, 0.22], '#f0e0c0'); }
}

// 부품 한 칸. aim = 무기가 향하는 각도(배 기준, 0 = 뱃머리), kick = 발사 반동 0~1
export function drawPart(g, k, lv = 1, o = {}) {
  const t = PARTS[k].type;
  if (t === 'block') { const [a, b] = BLOCK[k]; box(g, 0, 0, 0.96, 0.96, b); box(g, -0.02, -0.04, 0.8, 0.76, a, null);
    if (k === 'frame' || k === 'alloy') for (const y of [-0.2, 0.08]) line(g, [-0.38, y, 0.36, y], b, 0.05); else if (k === 'spike') for (const [x, y] of [[-0.22, -0.22], [0.22, -0.2], [0, 0.04], [-0.2, 0.22], [0.22, 0.22]]) disc(g, x, y, 0.09, '#e0b0f0');
    else if (k === 'boom') { oval(g, 0, 0, 0.3, 0.34, '#a85a30'); line(g, [-0.28, -0.12, 0.28, -0.12], '#2a2a30', 0.08); line(g, [-0.28, 0.14, 0.28, 0.14], '#2a2a30', 0.08); } else if (k === 'regrow') { line(g, [0, 0.3, 0, -0.26], '#ffd0c0', 0.09); line(g, [-0.24, -0.16, 0, 0.08, 0.24, -0.2], '#ffd0c0', 0.08); }
    else for (const x of [-0.26, 0.26]) for (const y of [-0.26, 0.22]) disc(g, x, y, 0.05, k === 'obsid' ? '#b8a8ff' : '#e8eef4', null); }
  else if (t === 'lift') { const big = k === 'grav'; oval(g, 0, 0, big ? 0.46 : 0.36, big ? 0.56 : 0.46, big ? '#d8663a' : '#c8945a'); for (const y of [-0.22, 0.22]) line(g, [big ? -0.4 : -0.31, y, big ? 0.4 : 0.31, y], '#4a3a30', 0.08); }
  else if (k === 'core') { box(g, 0, 0, 0.96, 0.96, '#7a4a28'); disc(g, 0, 0, 0.3, null, '#ffd860', 0.11); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(g, [0, 0, Math.cos(a) * 0.43, Math.sin(a) * 0.43], '#ffd860', 0.07); } disc(g, 0, 0, 0.11, '#e0483c'); }
  else if (t === 'weapon') { disc(g, 0, 0, 0.43, '#6e5a48'); g.save(); g.rotate(-(o.aim || 0)); if (o.kick) g.translate(0, (PARTS[k].mel ? 1 : -0.4) * o.kick * 0.22); if (o.spin) g.rotate(o.spin); GUN[k](g); g.restore(); }
  else { box(g, 0, 0, 0.86, 0.86, UTIL[k]); utilIcon(g, k); }
  if (lv > 1) for (let i = 0; i < lv - 1; i++) disc(g, -0.3 + i * 0.2, 0.36, 0.085, LV_COLORS[lv - 1], INK, 0.04);
  if (o.evo) disc(g, 0, 0, 0.52, null, '#ffe070', 0.07);
}

// 바다 생물. (0,0) 가운데, +y 가 바라보는 쪽, 반지름 1
export const MOB_ART = {
  slime: (g, t) => jelly(g, t, '#d89af0', '#f4d8ff'), gslime: (g, t) => jelly(g, t, '#ff8ab8', '#ffd0e0'),
  goblin: (g, t) => crab(g, t, '#e86a40'), ogre: (g, t) => crab(g, t, '#b8382c'),
  wolf: (g, t) => { const s = Math.sin(t * 9) * 0.25; poly(g, [s - 0.4, -1.5, 0, -0.8, s + 0.4, -1.5], '#4a6c88'); oval(g, 0, 0, 0.55, 1.1, '#6c92ae'); poly(g, [-0.5, 0.15, -1.15, -0.45, -0.3, -0.3], '#4a6c88'); poly(g, [0.5, 0.15, 1.15, -0.45, 0.3, -0.3], '#4a6c88'); poly(g, [0, -0.5, -0.12, 0.25, 0.12, 0.25], '#3a566e'); disc(g, -0.24, 0.66, 0.11, '#fff'); disc(g, 0.24, 0.66, 0.11, '#fff'); },
  orc: (g, t) => { const s = Math.sin(t * 5) * 0.2; line(g, [0, -0.6, s, -1.1, -s, -1.5], '#4f7a38', 0.35); for (const x of [-0.75, 0.75]) for (const y of [-0.4, 0.3]) oval(g, x, y, 0.28, 0.17, '#4f7a38'); oval(g, 0, -0.1, 0.62, 0.9, '#6a9a48'); oval(g, 0, 0.9, 0.34, 0.6, '#6a9a48'); for (const y of [-0.45, -0.1, 0.25]) disc(g, 0, y, 0.14, '#3e6030', null); disc(g, -0.2, 0.72, 0.1, '#ffe070'); disc(g, 0.2, 0.72, 0.1, '#ffe070'); },
  skeleton: (g) => { oval(g, 0, 0, 0.9, 0.62, '#8ac8b8'); disc(g, 0, 0.1, 0.5, '#e8f0e0'); disc(g, -0.18, 0.24, 0.13, INK, null); disc(g, 0.18, 0.24, 0.13, INK, null); line(g, [-0.8, 0.6, 0, 1.05, 0.8, 0.6], '#6b4424', 0.14); },
  lich: (g, t) => { oval(g, 0, -0.1, 0.95, 0.8, '#2f6a62'); disc(g, 0, 0.14, 0.52, '#dff0e0'); disc(g, -0.2, 0.3, 0.14, '#40f0c0'); disc(g, 0.2, 0.3, 0.14, '#40f0c0'); poly(g, [-0.95, -0.1, 0, -0.75, 0.95, -0.1, 0, -0.25], '#1a2430'); disc(g, 0, -0.34, 0.13, '#e8eef4'); for (let i = 0; i < 3; i++) disc(g, Math.cos(t * 2 + i * 2.1) * 1.2, Math.sin(t * 2 + i * 2.1) * 1.2, 0.14, '#80ffd8', null); },
  imp: (g, t) => { const f = 0.5 + Math.abs(Math.sin(t * 14)) * 0.5; poly(g, [0, 0.2, -1.4 * f, -0.5, -0.3, -0.4], '#bfe4ff'); poly(g, [0, 0.2, 1.4 * f, -0.5, 0.3, -0.4], '#bfe4ff'); oval(g, 0, 0, 0.36, 0.95, '#3a8ac8'); poly(g, [-0.35, -1.2, 0, -0.75, 0.35, -1.2], '#3a8ac8'); disc(g, -0.16, 0.55, 0.1, '#fff'); disc(g, 0.16, 0.55, 0.1, '#fff'); },
  king: (g, t) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39, w = Math.sin(t * 2.4 + i * 1.7) * 0.35; for (const [c, lw] of [[INK, 0.36], ['#8a3a8a', 0.26]]) { g.beginPath(); g.moveTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4); g.quadraticCurveTo(Math.cos(a + w) * 1.2, Math.sin(a + w) * 1.2, Math.cos(a - w * 0.6) * 1.65, Math.sin(a - w * 0.6) * 1.65); g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); } } disc(g, 0, 0, 0.82, '#a0489a'); oval(g, -0.3, 0.3, 0.2, 0.26, '#ffe070'); oval(g, 0.3, 0.3, 0.2, 0.26, '#ffe070'); disc(g, -0.3, 0.36, 0.09, INK, null); disc(g, 0.3, 0.36, 0.09, INK, null); poly(g, [-0.44, -0.3, -0.44, -0.72, -0.22, -0.5, 0, -0.78, 0.22, -0.5, 0.44, -0.72, 0.44, -0.3], '#ffd040'); },
};
function jelly(g, t, a, b) { for (let i = -2; i <= 2; i++) { const w = Math.sin(t * 5 + i) * 0.18; line(g, [i * 0.3, -0.2, i * 0.34 + w, -0.85, i * 0.36 - w, -1.35], a, 0.13); } disc(g, 0, 0.05, 0.85, a); disc(g, -0.22, 0.2, 0.3, b, null); disc(g, -0.24, 0.44, 0.09, INK, null); disc(g, 0.24, 0.44, 0.09, INK, null); }
function crab(g, t, c) { const s = Math.sin(t * 11) * 0.12; for (const d of [-1, 1]) { for (let i = 0; i < 3; i++) line(g, [d * 0.55, -0.1 - i * 0.22, d * 1.12, -0.25 - i * 0.3 + s * (i % 2 ? 1 : -1)], c, 0.15); line(g, [d * 0.6, 0.2, d * 0.92, 0.72], c, 0.2); disc(g, d * 0.9, 0.86, 0.3, c); poly(g, [d * 0.9 - 0.08, 1.2, d * 0.9, 0.86, d * 0.9 + 0.08, 1.2], '#2a6a8a', null); } oval(g, 0, -0.1, 0.82, 0.6, c); for (const d of [-1, 1]) { disc(g, d * 0.24, 0.42, 0.16, '#fff'); disc(g, d * 0.24, 0.47, 0.07, INK, null); } }

export function island(g, boss, t) {
  oval(g, 0, 0, 2.5, 2.1, 'rgba(190,240,250,0.45)', null); oval(g, 0, 0, 2, 1.65, boss ? '#c8a878' : '#f0d898', boss ? '#6a4a80' : '#b89050', 0.14); oval(g, -0.2, -0.15, 1.15, 0.9, boss ? '#4a5a48' : '#7ab850', null);
  const sway = Math.sin(t * 1.6) * 0.06;
  for (const [x, y, s] of [[-0.85, -0.5, 1], [0.55, -0.75, 0.8]]) { line(g, [x, y + 0.6 * s, x + sway, y - 0.15], '#8a5a30', 0.18 * s); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + sway; line(g, [x + sway, y - 0.15, x + sway + Math.cos(a) * 0.75 * s, y - 0.15 + Math.sin(a) * 0.55 * s], boss ? '#56704a' : '#3f8a3a', 0.2 * s); } }
  box(g, 0.45, 0.45, 1.05, 0.68, '#8a5028'); box(g, 0.45, 0.24, 1.05, 0.28, boss ? '#6a3a88' : '#a86a30'); box(g, 0.45, 0.45, 0.2, 0.68, '#ffd040', null); disc(g, 0.45, 0.44, 0.11, '#5a3a18', null);
  if (boss) { disc(g, -0.55, 0.65, 0.34, '#efeadc'); disc(g, -0.67, 0.62, 0.09, INK, null); disc(g, -0.43, 0.62, 0.09, INK, null); box(g, -0.55, 0.88, 0.22, 0.1, '#efeadc'); } else for (const [x, y] of [[-0.3, 0.7], [-0.6, 0.55], [1.25, 0.2]]) disc(g, x, y, 0.15, '#ffd040', '#a87818', 0.05);
}

export function drawDrop(g, t, d) {
  if (t === 'coin') { disc(g, 0, 0, d ? 0.46 : 0.32, '#ffd23a', '#9a6a10', 0.08); disc(g, 0, 0, d ? 0.22 : 0.14, null, '#9a6a10', 0.06); }
  else if (t === 'heal') { disc(g, 0, 0, 0.5, '#fff'); box(g, 0, 0, 0.6, 0.18, '#e0483c', null); box(g, 0, 0, 0.18, 0.6, '#e0483c', null); }
  else if (t === 'magnet') { g.beginPath(); g.arc(0, -0.08, 0.32, 0, Math.PI, true); g.strokeStyle = '#e0483c'; g.lineWidth = 0.24; g.stroke(); box(g, -0.32, 0.12, 0.24, 0.34, '#e8eef4'); box(g, 0.32, 0.12, 0.24, 0.34, '#e8eef4'); }
  else if (t === 'bomb') { disc(g, 0, 0.06, 0.42, '#242028'); line(g, [0.2, -0.3, 0.36, -0.52], '#c8a060', 0.1); disc(g, 0.4, -0.56, 0.12, '#ffb030', null); }
  else { const item = t === 'item' || t === 'ibox' || t === 'hibox', hi = t === 'hbox' || t === 'hibox'; box(g, 0, 0.04, 0.9, 0.7, item ? '#3f8a90' : '#a86a30'); box(g, 0, -0.18, 0.9, 0.26, item ? '#5fb0b0' : '#c88a40'); box(g, 0, 0.04, 0.16, 0.7, hi ? '#d890ff' : '#ffd040', null); if (hi) disc(g, 0, 0.02, 0.15, '#ffffff'); }
}

// 상점·정비 화면에 쓰는 작은 그림(data URL)
export function thumbs2d() {
  const out = {}, make = (key, f, zoom = 80) => { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.translate(48, 48); g.scale(zoom, zoom); f(g); out[key] = c.toDataURL(); };
  for (const k of PART_KEYS) make(k, (g) => drawPart(g, k, 1, { aim: Math.PI }));
  const ICON = { safe: (g) => { disc(g, 0, 0, 0.45, 'rgba(120,255,200,.5)', '#2a8a6a'); disc(g, 0, 0, 0.16, '#e0483c'); }, mine: (g) => utilIcon(g, 'layer'), lava: (g) => { box(g, 0, 0, 0.6, 0.72, '#5a3a28'); poly(g, [0, -0.24, 0.2, 0.12, 0, 0.28, -0.2, 0.12], '#ff8a20', null); }, turret: (g) => { disc(g, 0, 0.18, 0.32, '#e0483c'); GUN.mg(g); }, repair: (g) => utilIcon(g, 'repair'), bundle: (g) => { box(g, 0, 0, 0.8, 0.62, '#f0dca8'); line(g, [-0.3, 0.18, -0.08, -0.06, 0.08, 0.08], '#8a5a30', 0.06); line(g, [0.1, -0.2, 0.3, 0], '#c8302a', 0.09); line(g, [0.3, -0.2, 0.1, 0], '#c8302a', 0.09); } };
  for (const k of ITEM_KEYS) make(`i_${k}`, ICON[k]);
  for (const k of [...Object.keys(BOXES), 'coin']) make(k, (g) => drawDrop(g, k, 1), 90);
  return out;
}
