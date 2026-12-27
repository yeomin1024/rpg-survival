// VERSION: v2.1.0 — 2026-12-27 — 무쌍·고기·분노 아이콘
// 모든 그래픽을 코드로 그리는 도트 스프라이트 공장. 외부 이미지를 쓰지 않는다.
import { TIER_COLORS, PLAYER_COLORS } from '../shared/data.js';

const LINE = '#23142a';
const cache = new Map();
const memo = (k, f) => { let v = cache.get(k); if (!v) cache.set(k, (v = f())); return v; };

export function make(w, h, draw, outline = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  draw((a, b, d, e, col) => { x.fillStyle = col; x.fillRect(Math.round(a), Math.round(b), d, e); }, x);
  if (outline) {                                    // 불투명 픽셀 바깥에 1px 외곽선
    const im = x.getImageData(0, 0, w, h), s = im.data, a = new Uint8Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = s[i * 4 + 3] > 120 ? 1 : 0;
    x.fillStyle = LINE;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i;
      if (!a[q] && ((i && a[q - 1]) || (i < w - 1 && a[q + 1]) || (j && a[q - w]) || (j < h - 1 && a[q + w]))) x.fillRect(i, j, 1, 1);
    }
  }
  return c;
}
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}
const flip = (src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.scale(-1, 1); x.drawImage(src, -src.width, 0); return c; };

// ---------- 인간형 ----------
// dir: 0 아래, 1 옆(오른쪽), 2 위 / fr: 0 대기, 1·2 걷기
function human(o, dir, fr) {
  const { W = 26, H = 34, hw = 14, hh = 12, bw = 10, bh = 8, lh = 4, lw = 4 } = o;
  return make(W, H, (r) => {
    const cx = W / 2, foot = H - 2, bob = fr ? 1 : 0, by = foot - lh - bh - bob, hy = by - hh + 2;
    const dk = shade(o.cloth, -0.28), sk = shade(o.skin, -0.2);
    if (o.back) o.back(r, { cx, by, hy, bw, bh, hw, hh, dir, fr });
    // 다리
    const l1 = fr === 1 ? 2 : 0, l2 = fr === 2 ? 2 : 0;
    if (dir === 1) { r(cx - lw + (fr === 1 ? -2 : fr === 2 ? 2 : 1), foot - lh, lw, lh - (fr === 1 ? 1 : 0), shade(o.boot, -0.25)); r(cx - 1 + (fr === 1 ? 2 : fr === 2 ? -3 : 0), foot - lh, lw, lh - (fr === 2 ? 1 : 0), o.boot); }
    else { r(cx - bw / 2 + 0.5, foot - lh, lw, lh - l1, o.boot); r(cx + bw / 2 - lw - 0.5, foot - lh, lw, lh - l2, shade(o.boot, -0.15)); }
    // 몸통
    const B = dir === 1 ? bw - 2 : bw, bx = cx - B / 2;
    r(bx, by, B, bh + 1, o.cloth); r(bx + B - 3, by, 3, bh + 1, dk);
    if (o.robe) { r(bx - 1, by + bh - 2, B + 2, 4, o.cloth); r(bx - 1, by + bh + 1, B + 2, 1, o.trim); }
    r(bx, by + bh - 2, B, 1, o.belt || dk);
    if (o.trim && dir !== 2) r(cx - 1, by + 1, 2, bh - 3, o.trim);
    // 팔
    const sw = fr === 1 ? 1 : fr === 2 ? -1 : 0;
    if (dir === 1) { r(cx - 2 + sw * 2, by + 2, 4, bh - 3, shade(o.arm || o.cloth, 0.12)); r(cx - 2 + sw * 2, by + bh - 1, 4, 2, o.skin); }
    else { r(bx - 3, by + 1 + sw, 3, bh - 3, o.arm || o.cloth); r(bx - 3, by + bh - 2 + sw, 3, 2, o.skin); r(bx + B, by + 1 - sw, 3, bh - 3, shade(o.arm || o.cloth, -0.15)); r(bx + B, by + bh - 2 - sw, 3, 2, sk); }
    // 머리
    const hx = cx - hw / 2;
    r(hx + 1, hy, hw - 2, hh, o.skin); r(hx, hy + 2, hw, hh - 4, o.skin); r(hx + 2, hy + hh - 1, hw - 4, 1, sk);
    if (dir === 0) {
      const ey = hy + Math.round(hh * 0.5), g = Math.round(hw / 4);
      if (o.glow) { r(cx - g - 1, ey, 3, 2, o.glow); r(cx + g - 2, ey, 3, 2, o.glow); }
      else { r(cx - g - 1, ey, 2, 3, '#fff'); r(cx + g - 1, ey, 2, 3, '#fff'); r(cx - g, ey, 1, 3, o.eye || '#2a2050'); r(cx + g - 1, ey, 1, 3, o.eye || '#2a2050'); r(cx - g - 2, ey + 3, 2, 1, sk); r(cx + g, ey + 3, 2, 1, sk); }
      if (o.tusk) { r(cx - 3, hy + hh - 3, 1, 2, '#fff8e0'); r(cx + 2, hy + hh - 3, 1, 2, '#fff8e0'); }
    } else if (dir === 1) {
      const ey = hy + Math.round(hh * 0.5);
      if (o.glow) r(hx + hw - 4, ey, 3, 2, o.glow); else { r(hx + hw - 4, ey, 2, 3, '#fff'); r(hx + hw - 3, ey, 1, 3, o.eye || '#2a2050'); }
      if (o.tusk) r(hx + hw - 3, hy + hh - 3, 1, 2, '#fff8e0');
    }
    o.top?.(r, { cx, hx, hy, hw, hh, dir, by, bw, bh, bx, B });
  });
}

const HERO = {
  warrior: (pc, t) => {
    const steel = ['', '#9aa3b5', '#a9bccb', '#7fa2d6', '#b48ad8', '#efc65a'][t];
    return {
      skin: '#f6cda0', cloth: steel, arm: steel, boot: '#5a4038', trim: pc, belt: '#7a4a2a', eye: '#4a2010',
      back: (r, q) => { if (q.dir !== 0) { r(q.cx - (q.dir === 1 ? 7 : 5), q.by + 1, q.dir === 1 ? 5 : 10, q.bh + 3, pc); r(q.cx - (q.dir === 1 ? 7 : 5), q.by + q.bh + 3, q.dir === 1 ? 4 : 10, 1, shade(pc, -0.35)); } },
      top: (r, q) => {
        const h = '#c23a26', d = '#8e2318';
        r(q.hx, q.hy - 2, q.hw, 5, h); r(q.hx - 1, q.hy, 3, 7, h); r(q.hx + q.hw - 2, q.hy, 3, q.dir === 1 ? 3 : 7, d);
        r(q.hx + 2, q.hy - 4, 3, 3, h); r(q.hx + 6, q.hy - 5, 3, 4, h); r(q.hx + 10, q.hy - 4, 3, 3, d); r(q.hx + 3, q.hy - 1, 4, 1, '#ea6a4a');
        if (q.dir === 2) { r(q.hx, q.hy, q.hw, q.hh - 2, h); r(q.hx + 2, q.hy + q.hh - 3, 3, 3, d); r(q.hx + 8, q.hy + q.hh - 3, 3, 2, d); r(q.cx - 5, q.by + 1, 10, q.bh + 2, pc); r(q.cx + 2, q.by + 1, 3, q.bh + 2, shade(pc, -0.25)); }
        if (q.dir === 1) { r(q.hx, q.hy, 6, 9, h); r(q.hx - 1, q.hy + 3, 3, 6, d); }
        if (q.dir === 0) { r(q.hx + 3, q.hy + 2, 2, 3, h); r(q.hx + 8, q.hy + 2, 3, 2, h); r(q.hx - 1, q.by, 4, 3, shade(steel, 0.35)); r(q.hx + q.hw - 3, q.by, 4, 3, steel); }
        r(q.hx + 1, q.hy + 2, q.hw - 2, 1, pc);
      },
    };
  },
  mage: (pc, t) => {
    const robe = ['', '#5b4a9c', '#3f6fb0', '#2f8a94', '#8a3a96', '#c9a13a'][t];
    return {
      skin: '#f8d8b8', cloth: robe, boot: '#3a2a50', trim: '#f0d890', robe: true, eye: '#5a2a90', belt: pc,
      top: (r, q) => {
        const hair = '#dfe4f5', d = shade(robe, -0.3);
        r(q.hx, q.hy + 1, 2, 9, hair); r(q.hx + q.hw - 2, q.hy + 1, 2, q.dir === 1 ? 3 : 9, '#b6bddb');
        if (q.dir === 2) { r(q.hx, q.hy, q.hw, q.hh, hair); r(q.hx + 8, q.hy + 3, 4, q.hh, '#b6bddb'); r(q.hx + 2, q.hy + q.hh, 8, 3, hair); }
        if (q.dir === 1) { r(q.hx - 1, q.hy + 1, 6, 11, hair); r(q.hx - 1, q.hy + 8, 3, 4, '#b6bddb'); }
        if (q.dir === 0) r(q.hx + 3, q.hy + 2, 7, 2, hair);
        r(q.hx - 3, q.hy, q.hw + 6, 3, robe); r(q.hx - 3, q.hy + 2, q.hw + 6, 1, d);
        r(q.hx + 1, q.hy - 3, q.hw - 2, 3, robe); r(q.hx + 1, q.hy - 1, q.hw - 2, 1, pc); r(q.hx + 3, q.hy - 6, q.hw - 6, 3, robe); r(q.hx + 6, q.hy - 8, 6, 3, d); r(q.hx + 11, q.hy - 7, 3, 2, '#f0d890');
      },
    };
  },
  archer: (pc, t) => {
    const cl = ['', '#4c8a4a', '#7a6a3a', '#2f7a86', '#7a3f8a', '#d8a83a'][t];
    return {
      skin: '#f8d2a4', cloth: cl, arm: '#e8dcc0', boot: '#7a5230', trim: '#e8dcc0', belt: '#6a4020', eye: '#1f5a3a',
      back: (r, q) => { if (q.dir === 1) { r(q.cx - 7, q.by - 2, 4, 9, '#8a5a30'); r(q.cx - 7, q.by - 4, 1, 2, '#fff'); r(q.cx - 5, q.by - 4, 1, 2, pc); } },
      top: (r, q) => {
        const h = '#f0c850', d = '#c8982c';
        r(q.hx, q.hy - 2, q.hw, 5, h); r(q.hx + 2, q.hy - 3, q.hw - 5, 2, h); r(q.hx - 1, q.hy + 1, 3, 8, h); r(q.hx + q.hw - 2, q.hy + 1, 3, q.dir === 1 ? 2 : 8, d); r(q.hx + 3, q.hy - 2, 5, 1, '#ffe690');
        if (q.dir === 2) { r(q.hx, q.hy, q.hw, q.hh - 2, h); r(q.cx - 2, q.hy + 6, 4, 11, d); r(q.cx - 2, q.hy + 8, 4, 2, pc); r(q.cx + 3, q.by, 4, 8, '#8a5a30'); r(q.cx + 3, q.by - 2, 1, 2, '#fff'); r(q.cx + 5, q.by - 2, 1, 2, '#fff'); }
        if (q.dir === 1) { r(q.hx, q.hy, 6, 8, h); r(q.hx - 3, q.hy + 3, 4, 9, d); r(q.hx - 2, q.hy + 3, 3, 2, pc); }
        if (q.dir === 0) { r(q.hx + 2, q.hy + 2, 5, 2, h); r(q.cx - 5, q.by, 10, 2, pc); }
      },
    };
  },
};

const horn = (col) => (r, q) => { r(q.hx - 1, q.hy - 2, 3, 4, col); r(q.hx - 2, q.hy - 4, 2, 3, col); r(q.hx + q.hw - 2, q.hy - 2, 3, 4, col); r(q.hx + q.hw, q.hy - 4, 2, 3, col); };
const MOB = {
  goblin: { skin: '#7fb04a', cloth: '#8a5a34', boot: '#5a3a24', hw: 13, hh: 10, bw: 8, bh: 7, lh: 3, lw: 3, W: 26, H: 26, eye: '#a01818', top: (r, q) => { r(q.hx - 4, q.hy + 3, 5, 3, '#7fb04a'); if (q.dir !== 1) r(q.hx + q.hw - 1, q.hy + 3, 5, 3, '#5f8c34'); r(q.hx + 1, q.hy - 1, q.hw - 2, 3, '#a0402c'); } },
  skeleton: { skin: '#ece6d2', cloth: '#6c6478', arm: '#ece6d2', boot: '#cfc6ac', hw: 12, hh: 11, bw: 8, bh: 8, lh: 4, lw: 2, glow: '#e04040', top: (r, q) => { r(q.hx, q.hy - 1, q.hw, 3, '#54485f'); r(q.hx - 1, q.hy + 1, 2, 7, '#54485f'); if (q.dir === 2) r(q.hx, q.hy, q.hw, q.hh - 1, '#54485f'); else r(q.cx - 3, q.by + 2, 6, 1, '#ece6d2'); } },
  orc: { skin: '#5f8f6a', cloth: '#6a4632', arm: '#5f8f6a', boot: '#3f2c22', hw: 15, hh: 12, bw: 15, bh: 11, lh: 5, lw: 5, W: 32, H: 38, tusk: true, eye: '#c02020', belt: '#c8a050', top: (r, q) => { r(q.cx - 2, q.hy - 4, 4, 6, '#20181c'); if (q.dir !== 0) r(q.cx - 2, q.hy, 4, 9, '#20181c'); r(q.bx - 3, q.by - 1, 5, 4, '#8c8494'); r(q.bx + q.B - 2, q.by - 1, 5, 4, '#6e6678'); } },
  imp: { skin: '#d8432e', cloth: '#8e2420', boot: '#5e1814', hw: 13, hh: 11, bw: 7, bh: 7, lh: 3, lw: 3, W: 34, H: 30, glow: '#ffe060', back: (r, q) => { const u = q.fr === 1 ? -3 : 0; r(q.cx - 13, q.by - 3 + u, 8, 4, '#7a1c28'); r(q.cx - 11, q.by + 1 + u, 6, 3, '#7a1c28'); r(q.cx + 5, q.by - 3 + u, 8, 4, '#7a1c28'); r(q.cx + 5, q.by + 1 + u, 6, 3, '#7a1c28'); }, top: horn('#ffe0a0') },
  ogre: { skin: '#b0705a', cloth: '#4c3a5e', arm: '#b0705a', boot: '#38283f', hw: 22, hh: 17, bw: 28, bh: 20, lh: 7, lw: 9, W: 60, H: 64, tusk: true, eye: '#ffd020', belt: '#e8b840', trim: '#c23a3a', top: (r, q) => { horn('#f0e4c0')(r, q); r(q.hx + 1, q.hy - 3, q.hw - 2, 5, '#e8b840'); for (const a of [2, 9, 16]) r(q.hx + a, q.hy - 6, 4, 4, '#e8b840'); r(q.bx - 5, q.by - 2, 9, 7, '#8c8494'); r(q.bx + q.B - 4, q.by - 2, 9, 7, '#6e6678'); r(q.bx - 3, q.by - 4, 3, 3, '#e8e0d0'); r(q.bx + q.B, q.by - 4, 3, 3, '#e8e0d0'); } },
};
const slime = (fr) => make(24, 22, (r) => {
  const s = fr ? 2 : 0, w = 16 + s, h = 13 - s, x = 12 - w / 2, y = 20 - h;
  r(x + 2, y, w - 4, h, '#4fb0e8'); r(x, y + 3, w, h - 3, '#4fb0e8'); r(x + 1, y + h - 3, w - 2, 3, '#2f7fc0'); r(x + 3, y + 1, 4, 2, '#c8f0ff'); r(x + 2, y + 3, 2, 2, '#c8f0ff');
  r(8, y + 5, 2, 3, '#1a2a50'); r(14, y + 5, 2, 3, '#1a2a50'); r(11, y + 8, 2, 1, '#1a2a50');
});
const wolf = (fr) => make(34, 24, (r) => {
  const f = '#8088a0', d = '#5a6078', y = fr ? 1 : 0;
  r(3, 7 - y, 6, 3, d); r(1, 5 - y, 4, 3, d); r(7, 8 - y, 17, 8, f); r(7, 13 - y, 17, 3, d); r(20, 5 - y, 8, 9, f); r(27, 8 - y, 5, 4, f); r(31, 8 - y, 1, 2, '#20182a'); r(21, 2 - y, 3, 4, d); r(25, 2 - y, 2, 4, f); r(26, 7 - y, 2, 2, '#ffd040'); r(27, 12 - y, 4, 1, '#fff');
  const a = fr === 1 ? 2 : fr === 2 ? -2 : 0; r(8 - a, 16 - y, 3, 6 + y, d); r(12 + a, 16 - y, 3, 6 + y, f); r(18 - a, 16 - y, 3, 6 + y, d); r(21 + a, 16 - y, 3, 6 + y, f);
});

// face(라디안) → 스프라이트. 왼쪽은 오른쪽을 뒤집는다.
const dirOf = (a) => { const c = Math.cos(a), s = Math.sin(a); return Math.abs(c) > Math.abs(s) * 0.9 ? (c > 0 ? 1 : 3) : s > 0 ? 0 : 2; };
export const heroSprite = (cls, pid, tier, face, fr) => {
  const d = dirOf(face);
  return memo(`h${cls}${pid}${tier}${d}${fr}`, () => (d === 3 ? flip(human(HERO[cls](PLAYER_COLORS[pid], tier), 1, fr)) : human(HERO[cls](PLAYER_COLORS[pid], tier), d, fr)));
};
export const mobSprite = (k, face, fr) => {
  const d = dirOf(face), left = Math.cos(face) < 0;
  if (k === 'slime') return memo(`slime${fr ? 1 : 0}`, () => slime(fr));
  if (k === 'wolf') return memo(`wolf${fr}${left}`, () => (left ? flip(wolf(fr)) : wolf(fr)));
  return memo(`m${k}${d}${fr}`, () => (d === 3 ? flip(human(MOB[k], 1, fr)) : human(MOB[k], d, fr)));
};
// 흰색 피격 실루엣
export const whiten = (src) => memo(src, () => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return c; });

// 무기: 손잡이가 왼쪽(원점), 오른쪽을 향함
export const weaponSprite = (cls, t) => memo(`w${cls}${t}`, () => {
  const c = ['', '#b8bfcc', '#8fd0a0', '#7fb4ff', '#d490ff', '#ffc040'][t], d = shade(c, -0.35), L = 15 + t;
  if (cls === 'warrior') return make(L + 6, 11, (r) => { r(1, 4, 4, 3, '#7a4a2a'); r(5, 1, 2, 9, t > 2 ? '#e8b840' : '#8a7a5a'); r(7, 3, L - 5, 3, c); r(7, 6, L - 6, 2, d); r(L + 2, 4, 2, 2, c); r(8, 4, L - 8, 1, shade(c, 0.5)); });
  if (cls === 'mage') return make(L + 9, 11, (r) => { r(1, 4, L, 3, '#8a5a34'); r(1, 6, L, 1, '#5e3a20'); r(L, 2, 2, 7, '#e8c860'); r(L + 2, 2, 5, 7, c); r(L + 3, 3, 2, 2, '#fff'); r(L + 5, 6, 2, 3, d); });
  return make(12, 25, (r) => { r(3, 1, 3, 4, d); r(5, 4, 3, 4, c); r(7, 7, 3, 11, c); r(5, 17, 3, 4, c); r(3, 20, 3, 4, d); r(8, 11, 3, 3, '#7a4a2a'); r(3, 4, 1, 17, '#f0ead8'); });
});

// ---------- 지형물 ----------
export const objSprite = (o, biome, v) => memo(`o${o}${biome}${v}`, () => {
  if (o === 1) {
    if (biome === 3) return make(24, 32, (r) => { r(9, 5, 7, 26, '#4f9a5a'); r(13, 6, 3, 25, '#357a48'); r(3, 12, 4, 9, '#4f9a5a'); r(3, 18, 7, 4, '#4f9a5a'); r(18, 8, 4, 9, '#357a48'); r(15, 14, 6, 4, '#357a48'); for (let i = 0; i < 6; i++) r(10 + (i % 2) * 2, 8 + i * 4, 1, 2, '#d8f0c0'); r(10, 3, 4, 3, v % 2 ? '#e86a8a' : '#f0c050'); });
    if (biome === 6) return make(30, 40, (r) => { const c = '#6a5468', d = '#453548'; r(12, 14, 6, 25, c); r(16, 14, 2, 25, d); r(5, 10, 3, 9, c); r(6, 17, 8, 3, c); r(20, 6, 3, 11, d); r(16, 15, 6, 3, d); r(11, 3, 3, 13, c); r(2, 7, 4, 3, c); r(22, 4, 5, 3, d); r(10, 36, 10, 3, d); });
    const snow = biome === 4, c = snow ? '#3f7a78' : ['#4c9440', '#5aa048', '#3f8a4a'][v % 3], d = shade(c, -0.3), l = shade(c, 0.25);
    if (snow || v === 3) return make(30, 44, (r) => { r(12, 34, 6, 9, '#6a4630'); r(15, 34, 3, 9, '#4a3022'); for (let i = 0; i < 4; i++) { const w = 10 + i * 5, y = 4 + i * 8; r(15 - w / 2, y + 4, w, 6, c); r(15 - w / 2 + 2, y, w - 4, 5, c); r(15, y + 3, w / 2, 7, d); if (snow) { r(15 - w / 2 + 1, y + 2, w - 5, 3, '#f0f6ff'); r(15 - w / 2, y + 4, 4, 2, '#d5e2f6'); } } r(13, 1, 4, 5, snow ? '#f0f6ff' : c); });
    return make(34, 42, (r) => { r(14, 28, 7, 13, '#7a5032'); r(18, 28, 3, 13, '#543420'); r(12, 38, 11, 3, '#543420'); r(6, 5, 22, 22, c); r(2, 10, 30, 14, c); r(10, 2, 14, 5, c); r(5, 21, 25, 8, d); r(22, 12, 9, 11, d); r(9, 5, 8, 4, l); r(5, 11, 6, 4, l); r(15, 10, 6, 3, l); r(20, 6, 3, 2, l); r(12, 18, 7, 3, d); if (v === 1) for (const [a, b] of [[8, 16], [20, 14], [15, 23], [25, 20]]) r(a, b, 3, 3, '#e8483c'); });
  }
  const c = biome === 3 ? '#c09a68' : biome === 4 ? '#a9bcd4' : biome === 6 ? '#7a6878' : '#98949c', d = shade(c, -0.3), l = shade(c, 0.3);
  return make(20, 20, (r) => { r(3, 6, 14, 12, c); r(1, 10, 18, 8, c); r(5, 3, 9, 4, c); r(12, 8, 6, 10, d); r(2, 15, 16, 3, d); r(5, 5, 6, 3, l); r(3, 10, 4, 2, l); if (biome === 4) r(4, 2, 11, 3, '#f0f6ff'); });
});

// 폐허 벽: 윗면 16x16 + 앞면 12
export const ruinWall = (v, front, big) => memo(`rw${v}${front}${big}`, () => make(16, 28, (r) => {
  const c = big ? '#a894b8' : '#b5a88e', d = shade(c, -0.32), l = shade(c, 0.25), k = shade(c, -0.5);
  r(0, 0, 16, front ? 16 : 28, c); r(0, 0, 16, 1, l); r(0, 0, 1, 16, l);
  for (const [a, b] of [[3, 4], [10, 7], [5, 11]]) r((a + v * 3) % 14, b, 2, 1, d);
  if (v === 1) { r(9, 2, 5, 4, '#7f9a56'); r(11, 6, 3, 2, '#7f9a56'); }
  if (front) { r(0, 16, 16, 12, d); r(0, 16, 16, 1, k); r(0, 21, 16, 1, k); r(0, 27, 16, 1, k); r(v % 2 ? 5 : 9, 16, 1, 5, k); r(v % 2 ? 11 : 3, 22, 1, 5, k); r(1, 17, 4, 1, shade(d, 0.18)); r(8, 23, 5, 1, shade(d, 0.18)); if (v === 2) { r(2, 16, 3, 7, '#6a8a48'); r(3, 23, 2, 3, '#6a8a48'); } }
}, false));

export const chest = (big, open) => memo(`ch${big}${open}`, () => make(20, 19, (r) => {
  const c = big ? '#8a3f9a' : '#a8642c', d = shade(c, -0.35), g = '#f0c040';
  if (open) { r(2, 1, 16, 5, d); r(2, 6, 16, 4, '#2a1a20'); } else { r(2, 3, 16, 7, c); r(3, 2, 14, 2, shade(c, 0.25)); r(2, 9, 16, 1, d); }
  r(2, 10, 16, 8, c); r(2, 16, 16, 2, d); r(2, open ? 1 : 3, 2, open ? 17 : 15, g); r(16, open ? 1 : 3, 2, open ? 17 : 15, g); if (!open) r(8, 8, 4, 5, g);
}));

// ---------- 기지·입구·병사 ----------
export const coreSprite = (pid) => memo(`core${pid}`, () => {
  const pc = PLAYER_COLORS[pid], pd = shade(pc, -0.35), st = '#a59c94', sd = shade(st, -0.32), sl = shade(st, 0.3);
  return make(38, 54, (r) => {
    r(3, 38, 32, 14, st); r(24, 38, 11, 14, sd); r(3, 38, 32, 2, sl); r(7, 32, 24, 7, st); r(22, 32, 9, 7, sd); r(7, 32, 24, 2, sl); r(1, 50, 36, 3, sd);
    r(14, 9, 10, 22, pc); r(12, 13, 14, 13, pc); r(16, 4, 6, 6, pc); r(20, 9, 5, 19, pd); r(15, 10, 3, 13, shade(pc, 0.55)); r(17, 5, 2, 4, '#fff'); r(16, 28, 6, 5, pd);
    r(4, 18, 2, 21, '#6a4a30'); r(32, 18, 2, 21, '#6a4a30'); r(5, 19, 5, 9, pc); r(28, 19, 5, 9, pc); r(5, 28, 2, 2, pc); r(31, 28, 2, 2, pc);
  });
});

// 필드의 입구: 던전은 테마별 돌문, 기지는 유저 색 깃발이 걸린 성문
const GATE = [['#8d8494', '#8a4ab0'], ['#6f8a5a', '#2f7a4a'], ['#a9c0dc', '#3a7ac0'], ['#d0ac70', '#a86a20'], ['#7a5a62', '#e04a20']];
export const dungeonGate = (theme, done) => memo(`dg${theme}${done}`, () => make(56, 56, (r) => {
  const [st, glow] = GATE[theme], sd = shade(st, -0.32), sl = shade(st, 0.3);
  r(4, 48, 48, 6, sd); r(6, 45, 44, 5, st); r(6, 45, 44, 1, sl);
  r(8, 14, 10, 32, st); r(38, 14, 10, 32, sd); r(8, 14, 3, 32, sl); r(12, 6, 32, 10, st); r(16, 3, 24, 5, st); r(16, 3, 24, 1, sl); r(12, 13, 32, 3, sd);
  for (const [x, y] of [[9, 22], [12, 32], [40, 20], [42, 34], [20, 8], [33, 9]]) r(x, y, 4, 1, shade(st, -0.45));
  r(18, 16, 20, 30, '#180c20'); if (!done) { r(20, 19, 16, 27, shade(glow, -0.5)); r(23, 24, 10, 20, glow); r(26, 30, 4, 11, shade(glow, 0.5)); }
  if (theme === 0) { r(24, 5, 8, 6, '#ece6d2'); r(25, 7, 2, 2, '#180c20'); r(29, 7, 2, 2, '#180c20'); r(26, 11, 4, 1, '#ece6d2'); }
  if (theme === 1) { r(6, 12, 8, 4, '#4c9440'); r(8, 16, 2, 9, '#4c9440'); r(40, 8, 8, 6, '#4c9440'); r(44, 14, 2, 12, '#3f7a32'); }
  if (theme === 2) { r(12, 2, 32, 4, '#f4faff'); for (const x of [19, 25, 31, 35]) r(x, 16, 2, 5 + (x % 3) * 2, '#d8f0ff'); }
  if (theme === 3) { r(26, 4, 4, 8, '#f0c840'); r(22, 6, 12, 3, '#f0c840'); }
  if (theme === 4) { r(8, 40, 6, 6, '#ff7030'); r(42, 38, 6, 8, '#ff7030'); r(10, 42, 2, 4, '#ffe080'); r(44, 41, 2, 5, '#ffe080'); }
}));
export const baseGate = (pid) => memo(`bg${pid}`, () => make(72, 62, (r) => {
  const pc = PLAYER_COLORS[pid], pd = shade(pc, -0.3), st = '#b0a698', sd = shade(st, -0.3), sl = shade(st, 0.3);
  r(14, 22, 44, 36, st); r(14, 40, 44, 1, sd); r(14, 49, 44, 1, sd);
  for (const x of [2, 54]) { r(x, 14, 16, 45, st); r(x + 11, 14, 5, 45, sd); r(x, 14, 3, 45, sl); for (const a of [0, 6, 12]) r(x + a, 9, 4, 6, st); r(x + 6, 30, 3, 7, '#2a1a30'); }
  for (let i = 0; i < 5; i++) r(19 + i * 7, 17, 4, 6, st);
  r(24, 32, 24, 26, '#241428'); r(26, 29, 20, 4, '#241428'); r(26, 34, 9, 24, '#7a4a2a'); r(37, 34, 9, 24, '#6a3e22'); r(26, 42, 20, 2, '#c8a050'); r(26, 51, 20, 2, '#c8a050');
  for (const x of [6, 58]) { r(x, 18, 8, 13, pc); r(x + 5, 18, 3, 13, pd); r(x, 31, 3, 2, pc); r(x + 5, 31, 3, 2, pd); }
  r(35, 1, 2, 18, '#6a4a30'); r(37, 2, 12, 8, pc); r(45, 3, 6, 8, pd);
}));

// 병사: 갑옷 색은 등급, 투구·망토 색은 주인
const METAL = ['', '#a8a096', '#6fb07c', '#6f9ee0', '#b07ae0', '#f0c04a'];
const UNIT = {
  sword: (pc, m) => ({ skin: '#f0c49a', cloth: m, boot: '#4a3a3a', trim: pc, top: (r, q) => { r(q.hx - 1, q.hy - 2, q.hw + 2, 6, m); r(q.hx - 1, q.hy + 2, 2, 5, shade(m, -0.3)); r(q.hx + q.hw - 1, q.hy + 2, 2, 5, shade(m, -0.3)); r(q.cx - 1, q.hy - 5, 3, 4, pc); if (q.dir === 2) r(q.hx, q.hy, q.hw, q.hh - 2, m); r(q.dir === 1 ? q.cx + 1 : q.cx - 9, q.by, 6, 8, pc); r(q.dir === 1 ? q.cx + 2 : q.cx - 8, q.by + 1, 4, 6, shade(pc, 0.35)); if (q.dir !== 1) { r(q.cx + 7, q.by - 5, 2, 9, '#e8ecf4'); r(q.cx + 6, q.by + 3, 4, 1, '#c8a050'); } else r(q.cx + 6, q.by + 1, 7, 2, '#e8ecf4'); } }),
  bow: (pc, m) => ({ skin: '#f0c49a', cloth: shade(m, -0.1), boot: '#6a4a30', belt: '#6a4020', top: (r, q) => { r(q.hx - 1, q.hy - 1, q.hw + 2, 5, pc); r(q.hx + 1, q.hy - 3, q.hw - 2, 3, pc); r(q.hx - 1, q.hy + 3, 2, 6, shade(pc, -0.3)); if (q.dir === 2) r(q.hx, q.hy, q.hw, q.hh, pc); const x = q.dir === 1 ? q.cx + 7 : q.cx + 8; r(x, q.by - 4, 2, 13, '#a06a38'); r(x - 2, q.by - 5, 2, 2, '#a06a38'); r(x - 2, q.by + 8, 2, 2, '#a06a38'); r(x - 2, q.by - 3, 1, 11, '#f0ead8'); } }),
  magic: (pc, m) => ({ skin: '#f0c49a', cloth: pc, boot: '#3a2a50', trim: m, robe: true, top: (r, q) => { r(q.hx - 2, q.hy, q.hw + 4, 2, m); r(q.hx + 1, q.hy - 3, q.hw - 2, 3, m); r(q.hx + 3, q.hy - 6, q.hw - 6, 3, m); if (q.dir === 2) r(q.hx, q.hy + 2, q.hw, q.hh - 4, '#7a5a40'); const x = q.dir === 1 ? q.cx + 7 : q.cx + 8; r(x, q.by - 4, 2, 14, '#8a5a34'); r(x - 1, q.by - 8, 4, 4, '#b080ff'); r(x, q.by - 7, 1, 1, '#fff'); } }),
  heal: (pc, m) => ({ skin: '#f6d4b0', cloth: '#f4eee4', boot: '#8a7a6a', trim: pc, robe: true, belt: m, top: (r, q) => { r(q.hx - 1, q.hy - 2, q.hw + 2, 5, '#f4eee4'); r(q.hx - 1, q.hy + 2, 2, 8, '#d8d0c4'); r(q.hx + q.hw - 1, q.hy + 2, 2, 8, '#d8d0c4'); if (q.dir === 2) r(q.hx, q.hy, q.hw, q.hh, '#f4eee4'); r(q.cx - 1, q.hy - 1, 2, 4, pc); r(q.cx - 2, q.hy, 4, 2, pc); const x = q.dir === 1 ? q.cx + 7 : q.cx + 8; r(x, q.by - 5, 2, 15, m); r(x - 2, q.by - 3, 6, 2, m); } }),
};
export const unitSprite = (k, pid, t, face, fr) => {
  const d = dirOf(face), f = (a) => human({ W: 26, H: 28, hw: 11, hh: 9, bw: 8, bh: 7, lh: 3, lw: 3, eye: '#2a2050', ...UNIT[k](PLAYER_COLORS[pid], METAL[t]) }, a, fr);
  return memo(`u${k}${pid}${t}${d}${fr}`, () => (d === 3 ? flip(f(1)) : f(d)));
};

// ---------- 아이콘 (18x18) ----------
const ICON = {
  meat: (r) => { r(3, 5, 10, 9, '#b8582e'); r(5, 4, 7, 3, '#e08a50'); r(4, 11, 8, 2, '#7a3418'); r(12, 3, 3, 4, '#fff4e0'); r(14, 2, 2, 3, '#fff4e0'); },
  rage: (r) => { r(5, 6, 8, 9, '#ff5a30'); r(7, 2, 4, 6, '#ff5a30'); r(3, 9, 3, 5, '#ff5a30'); r(12, 8, 3, 6, '#ff5a30'); r(7, 9, 4, 6, '#ffd050'); r(8, 12, 2, 3, '#fff'); },
  musou: (r) => { r(8, 1, 2, 16, '#ffe070'); r(1, 8, 16, 2, '#ffe070'); r(4, 4, 3, 3, '#ff9a40'); r(11, 4, 3, 3, '#ff9a40'); r(4, 11, 3, 3, '#ff9a40'); r(11, 11, 3, 3, '#ff9a40'); r(6, 6, 6, 6, '#fff'); },
  gold: (r) => { r(5, 3, 8, 12, '#f4c430'); r(3, 5, 12, 8, '#f4c430'); r(12, 5, 3, 9, '#c08a18'); r(6, 4, 4, 2, '#fff0a0'); r(8, 6, 2, 6, '#a87010'); },
  enh: (r) => { r(4, 4, 10, 10, '#48c8b8'); r(6, 2, 6, 14, '#48c8b8'); r(10, 6, 4, 8, '#1f8a88'); r(6, 5, 3, 4, '#e0fff8'); r(8, 8, 2, 2, '#fff'); },
  hp: (r) => { r(7, 2, 4, 4, '#e8e0d0'); r(6, 1, 6, 2, '#a87040'); r(4, 6, 10, 10, '#e04050'); r(11, 7, 3, 9, '#a02038'); r(5, 7, 3, 4, '#ffb0b0'); },
  mp: (r) => { r(7, 2, 4, 4, '#e8e0d0'); r(6, 1, 6, 2, '#a87040'); r(4, 6, 10, 10, '#4080f0'); r(11, 7, 3, 9, '#2050b0'); r(5, 7, 3, 4, '#b8d8ff'); },
  recall: (r) => { r(4, 3, 10, 12, '#6ad0f0'); r(6, 5, 6, 8, '#2060a0'); r(8, 7, 2, 4, '#fff'); r(3, 14, 12, 2, '#8890a8'); },
  bag: (r) => { r(3, 6, 12, 10, '#a06a38'); r(5, 3, 8, 4, '#c08a50'); r(4, 7, 10, 2, '#74461f'); r(8, 9, 3, 3, '#f0c040'); },
  map: (r) => { r(2, 3, 14, 12, '#ead8a8'); r(6, 3, 1, 12, '#c8a870'); r(11, 3, 1, 12, '#c8a870'); r(4, 9, 3, 1, '#d04030'); r(8, 7, 3, 1, '#d04030'); r(12, 5, 2, 2, '#d04030'); },
  army: (r) => { r(3, 6, 12, 9, '#a8b0c0'); r(5, 3, 8, 4, '#a8b0c0'); r(8, 1, 3, 4, '#e2483d'); r(5, 8, 8, 2, '#2a1a30'); r(8, 8, 2, 6, '#2a1a30'); r(11, 5, 3, 9, '#788094'); },
  hand: (r) => { r(5, 7, 9, 9, '#f6cda0'); r(5, 3, 2, 6, '#f6cda0'); r(8, 2, 2, 6, '#f6cda0'); r(11, 3, 2, 6, '#f6cda0'); r(3, 9, 3, 3, '#f6cda0'); r(5, 14, 9, 2, '#c08a60'); },
  warrior0: (r) => { r(3, 8, 12, 3, '#e8ecf4'); r(3, 3, 3, 6, '#ff9050'); r(4, 2, 9, 2, '#ff9050'); r(12, 10, 3, 5, '#ff9050'); r(6, 14, 8, 2, '#ff9050'); },
  warrior1: (r) => { r(8, 4, 6, 10, '#e8ecf4'); r(14, 7, 3, 4, '#e8ecf4'); r(1, 5, 5, 2, '#ffd060'); r(1, 8, 6, 2, '#ffd060'); r(1, 11, 5, 2, '#ffd060'); },
  warrior2: (r) => { r(3, 5, 5, 8, '#ff6040'); r(8, 3, 4, 12, '#ff6040'); r(13, 4, 2, 2, '#ffe080'); r(14, 8, 3, 2, '#ffe080'); r(13, 12, 2, 2, '#ffe080'); },
  mage0: (r) => { r(5, 5, 9, 9, '#ff7030'); r(7, 7, 5, 5, '#ffe080'); r(2, 2, 4, 4, '#e03820'); r(1, 7, 3, 2, '#e03820'); r(7, 1, 2, 3, '#e03820'); },
  mage1: (r) => { r(8, 1, 2, 16, '#a0e8ff'); r(1, 8, 16, 2, '#a0e8ff'); r(4, 4, 2, 2, '#fff'); r(12, 4, 2, 2, '#fff'); r(4, 12, 2, 2, '#fff'); r(12, 12, 2, 2, '#fff'); r(7, 7, 4, 4, '#fff'); },
  mage2: (r) => { r(7, 7, 9, 9, '#8a4a3a'); r(9, 9, 5, 5, '#ff9040'); r(4, 4, 4, 4, '#ff7030'); r(1, 1, 4, 4, '#ffd060'); r(9, 3, 3, 3, '#ff7030'); r(3, 9, 3, 3, '#ff7030'); },
  archer0: (r) => { for (const y of [3, 8, 13]) { r(2, y, 11, 2, '#c89858'); r(13, y - 1, 3, 4, '#e8ecf4'); r(1, y - 1, 2, 4, '#50c070'); } },
  archer1: (r) => { r(5, 9, 8, 6, '#50c070'); r(11, 5, 5, 5, '#f6cda0'); r(1, 4, 5, 2, '#d0f0d8'); r(1, 8, 3, 2, '#d0f0d8'); r(1, 12, 3, 2, '#d0f0d8'); },
  archer2: (r) => { for (const [x, y] of [[3, 2], [8, 5], [13, 1]]) { r(x, y, 2, 8, '#c89858'); r(x - 1, y + 8, 4, 3, '#e8ecf4'); } r(2, 15, 14, 1, '#50c070'); },
};
export const icon = (k) => memo(`i${k}`, () => {
  if (ICON[k]) return make(18, 18, ICON[k]);
  if (k.startsWith('tk')) return make(18, 18, (r) => {             // 병사 선택권: 등급 색 문장이 찍힌 두루마리
    const c = METAL[+k[2]], d = shade(c, -0.35);
    r(3, 3, 12, 12, '#f4e6c0'); r(2, 2, 14, 3, '#d8b878'); r(2, 13, 14, 3, '#d8b878'); r(6, 6, 6, 5, c); r(7, 11, 4, 1, c); r(8, 12, 2, 1, d); r(9, 6, 3, 5, d); r(8, 7, 2, 3, '#fff');
  });
  return make(18, 18, ICON.bag);
});
export const gearIcon = (s, c, t) => memo(`gi${s}${c}${t}`, () => {
  if (s === 'a') return make(18, 18, (r) => { const m = ['', '#c8b08a', '#a06a3a', '#9aa8ba', '#4fa080', '#f0c850'][t], d = shade(m, -0.3); r(4, 3, 10, 13, m); r(1, 3, 4, 6, m); r(13, 3, 4, 6, d); r(11, 5, 3, 11, d); r(7, 2, 4, 3, '#3a2430'); r(5, 11, 8, 2, TIER_COLORS[t]); r(6, 6, 2, 3, shade(m, 0.4)); });
  const w = weaponSprite(c, t), k = document.createElement('canvas'); k.width = k.height = 22;
  const x = k.getContext('2d'); x.imageSmoothingEnabled = false; x.translate(11, 11);
  if (c !== 'archer') x.rotate(-Math.PI / 4);
  x.drawImage(w, -w.width / 2, -w.height / 2);
  return k;
});
export const url = (canvas) => (canvas._u ||= canvas.toDataURL());
