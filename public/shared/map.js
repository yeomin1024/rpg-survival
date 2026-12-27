// VERSION: v2.0.0 — 2026-12-27 — 필드를 평지로, 지형은 던전·기지 내부에만 생성
// 시드 기반 구역 생성. 서버와 클라이언트가 같은 설명(desc)으로 같은 지형을 만들므로 desc 만 전송한다.
import { MAP_N as N, TILE } from './data.js';

export const G = { GRASS: 0, PATH: 1, WATER: 2, SAND: 3, SNOW: 4, FLOOR: 5, WASTE: 6 };
export const O = { NONE: 0, TREE: 1, ROCK: 2, WALL: 3, DECO: 5 };
const GROUND = [G.FLOOR, G.GRASS, G.SNOW, G.SAND, G.WASTE];     // THEMES 순서

export function rng(seed) {          // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const idx = (x, y) => y * N + x;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

// desc: {k:'field'|'dungeon'|'base', seed, theme, grade}
export function generateZone(desc) {
  const R = rng(desc.seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const g = new Uint8Array(N * N), o = new Uint8Array(N * N);
  if (desc.k === 'field') {                        // 막는 것이 하나도 없는 평지. 꽃·풀은 장식일 뿐이다
    for (let i = 0; i < N * N; i++) if (R() < 0.05) o[i] = O.DECO;
    return { desc, w: N, h: N, g, o, crates: [], spots: [], start: { x: N >> 1, y: N >> 1 } };
  }
  o.fill(O.WALL); g.fill(G.FLOOR);
  return desc.k === 'base' ? genBase(desc, R, ri, g, o) : genDungeon(desc, R, ri, g, o);
}

function genBase(desc, R, ri, g, o) {
  const w = 28, h = 24, x0 = 3, x1 = w - 4, y0 = 4, y1 = h - 4;
  const start = { x: w >> 1, y: y1 - 1 }, core = { x: w >> 1, y: y0 + 3 };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) o[idx(x, y)] = O.NONE;
  const zone = { desc, w, h, g, o, start, core, crates: [], spots: [] };
  const open = (x1 - x0 + 1) * (y1 - y0 + 1), far = (x, y, p, r) => Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) > r;
  // 내벽을 하나씩 놓아 보고 길이 막히면 되돌린다
  let walls = 0;
  for (let n = 0; n < 14; n++) {
    const hor = R() < 0.6, len = ri(3, 6), sx = ri(x0, x1 - 2), sy = ri(y0 + 1, y1 - 2), put = [];
    for (let m = 0; m < len; m++) {
      const x = sx + (hor ? m : 0), y = sy + (hor ? 0 : m);
      if (x <= x1 && y <= y1 && !o[idx(x, y)] && far(x, y, core, 2) && far(x, y, start, 2)) put.push(idx(x, y));
    }
    for (const i of put) o[i] = O.WALL;
    if (count(flood(zone, start)) !== open - walls - put.length) for (const i of put) o[i] = O.NONE; else walls += put.length;
  }
  zone.reach = flood(zone, start);
  return zone;
}

function genDungeon(desc, R, ri, g, o) {
  const gr = desc.grade, w = 28 + gr * 4, h = 24 + gr * 3, ground = GROUND[desc.theme] ?? G.FLOOR;
  g.fill(ground);
  const rooms = [];
  for (let n = 0; n < 200 && rooms.length < 4 + gr; n++) {
    const rw = ri(6, 9), rh = ri(5, 8), x = ri(3, w - rw - 3), y = ri(4, h - rh - 3);
    if (rooms.every((q) => x + rw + 1 < q.x || q.x + q.w + 1 < x || y + rh + 2 < q.y || q.y + q.h + 2 < y)) rooms.push({ x, y, w: rw, h: rh, cx: x + (rw >> 1), cy: y + (rh >> 1) });
  }
  const dig = (x, y) => { if (x > 2 && y > 3 && x < w - 2 && y < h - 2) o[idx(x, y)] = O.NONE; };
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) dig(x, y);
  const link = (a, b) => {                         // 폭 2 통로
    let x = a.cx, y = a.cy; const hf = R() < 0.5;
    const go = (hor) => { while (hor ? x !== b.cx : y !== b.cy) { if (hor) x += Math.sign(b.cx - x); else y += Math.sign(b.cy - y); dig(x, y); dig(x + 1, y); dig(x, y + 1); dig(x + 1, y + 1); } };
    go(hf); go(!hf);
  };
  rooms.sort((a, b) => b.cy - a.cy);
  const first = rooms[0], rest = rooms.slice(1).sort((a, b) => Math.hypot(a.cx - first.cx, a.cy - first.cy) - Math.hypot(b.cx - first.cx, b.cy - first.cy));
  const order = [first, ...rest], last = order[order.length - 1];
  for (let i = 1; i < order.length; i++) link(order[i - 1], order[i]);
  if (order.length > 4) link(order[1], order[order.length - 2]);
  const start = { x: first.cx, y: first.cy }, zone = { desc, w, h, g, o, start, boss: { x: last.cx, y: last.cy }, crates: [], spots: [] };

  // 방 안의 지형: 테마에 맞는 나무·바위·물. 길을 막으면 그 하나만 되돌린다
  const total = () => count(flood(zone, start));
  let floor = total();
  for (const r of order) for (let n = 0; n < 9; n++) {
    const x = ri(r.x, r.x + r.w - 1), y = ri(r.y, r.y + r.h - 1), i = idx(x, y);
    if (o[i] || g[i] === G.WATER || Math.abs(x - r.cx) + Math.abs(y - r.cy) < 3) continue;
    const q = R(), old = g[i];
    if (q < 0.3 && desc.theme !== 0 && desc.theme !== 3) g[i] = G.WATER;
    else if (q < 0.7) o[i] = desc.theme === 0 || R() < 0.35 ? (desc.theme === 0 ? O.WALL : O.ROCK) : O.TREE;
    else { o[i] = O.DECO; continue; }
    const now = total();
    if (now !== floor - 1) { o[i] = O.NONE; g[i] = old; } else floor = now;
  }
  zone.reach = flood(zone, start);
  const free = (x, y) => zone.reach[idx(x, y)] && !zone.crates.some((c) => c.x === x && c.y === y);
  order.forEach((r, k) => {
    const want = k === 0 ? 0 : r === last ? 2 : 1 + (R() < 0.35 ? 1 : 0);
    for (let n = 0, got = 0; n < 40 && got < want; n++) {
      const x = ri(r.x, r.x + r.w - 1), y = R() < 0.6 ? r.y : ri(r.y, r.y + r.h - 1);
      if (free(x, y) && Math.hypot(x - r.cx, y - r.cy) > 1.5) { zone.crates.push({ x, y, big: r === last }); got++; }
    }
    if (k) for (let n = 0, got = 0; n < 40 && got < 2 + gr; n++) { const x = ri(r.x, r.x + r.w - 1), y = ri(r.y, r.y + r.h - 1); if (free(x, y)) { zone.spots.push({ x, y }); got++; } }
  });
  return zone;
}
const count = (a) => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i]; return n; };

export const solidObj = (v) => v === O.TREE || v === O.ROCK || v === O.WALL;
export function solidAt(map, x, y) {
  if (!inMap(x, y)) return true;
  const i = idx(x, y);
  return map.g[i] === G.WATER || solidObj(map.o[i]);
}

export function flood(map, from) {
  const seen = new Uint8Array(N * N), q = [from.x, from.y];
  seen[idx(from.x, from.y)] = 1;
  while (q.length) {
    const y = q.pop(), x = q.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + a, ny = y + b;
      if (!inMap(nx, ny) || seen[idx(nx, ny)] || solidAt(map, nx, ny)) continue;
      seen[idx(nx, ny)] = 1; q.push(nx, ny);
    }
  }
  return seen;
}

// 축 분리 이동. 클라이언트 예측과 서버가 같은 함수를 쓴다.
const H = 5;
export function moveBox(e, dx, dy, solid) {
  const hit = (x, y) => {
    const x0 = Math.floor((x - H) / TILE), x1 = Math.floor((x + H) / TILE), y0 = Math.floor((y - H) / TILE), y1 = Math.floor((y + H) / TILE);
    return solid(x0, y0) || solid(x1, y0) || solid(x0, y1) || solid(x1, y1);
  };
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps, sy = dy / steps;
    if (sx && !hit(e.x + sx, e.y)) e.x += sx;
    if (sy && !hit(e.x, e.y + sy)) e.y += sy;
  }
  const lim = N * TILE - TILE;
  e.x = Math.min(lim, Math.max(TILE, e.x)); e.y = Math.min(lim, Math.max(TILE, e.y));
}
