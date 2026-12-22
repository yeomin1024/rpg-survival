// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// 시드 기반 맵 생성. 같은 시드면 서버와 모든 클라이언트가 같은 맵을 얻으므로 시드만 전송한다.
import { MAP_N as N, TILE } from './data.js';

export const G = { GRASS: 0, PATH: 1, WATER: 2, SAND: 3, SNOW: 4, FLOOR: 5, WASTE: 6 };
export const O = { NONE: 0, TREE: 1, ROCK: 2, WALL: 3, SHOP: 4, DECO: 5 };

export function rng(seed) {          // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(R, cell) {
  const W = Math.ceil(N / cell) + 2;
  const v = Array.from({ length: W * W }, R);
  return (x, y) => {
    const fx = x / cell, fy = y / cell, ix = fx | 0, iy = fy | 0;
    const sx = (fx - ix) ** 2 * (3 - 2 * (fx - ix)), sy = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
    const a = v[iy * W + ix], b = v[iy * W + ix + 1], c = v[(iy + 1) * W + ix], d = v[(iy + 1) * W + ix + 1];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
}

export const idx = (x, y) => y * N + x;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

export function generateMap(seed) {
  const R = rng(seed);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const g = new Uint8Array(N * N), o = new Uint8Array(N * N);
  const nb = noise(R, 18), nw = noise(R, 11), nt = noise(R, 7);
  const mid = N / 2;

  // 1) 지형: 중앙 초원, 동북 설원, 서남 사막, 동남 황무지
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y), w = (nb(x, y) - 0.5) * 34, dx = x - mid + w, dy = y - mid - w;
    let t = G.GRASS;
    if (dx > 14 && dy < -8) t = G.SNOW;
    else if (dx < -14 && dy > 8) t = G.SAND;
    else if (dx > 14 && dy > 8) t = G.WASTE;
    if (nw(x, y) > 0.78) t = G.WATER;
    g[i] = t;
    if (t === G.WATER) continue;
    const dens = (t === G.GRASS ? 0.13 : 0.06) * (nt(x, y) > 0.5 ? 1.7 : 0.35);
    const r = R();
    if (r < dens) o[i] = R() < 0.8 ? O.TREE : O.ROCK;
    else if (r < dens + 0.07) o[i] = O.DECO;
  }

  const clear = (cx, cy, r, ground) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (!inMap(x, y) || Math.hypot(x - cx, y - cy) > r + 0.5) continue;
      o[idx(x, y)] = O.NONE;
      if (g[idx(x, y)] === G.WATER) g[idx(x, y)] = G.GRASS;
      if (ground !== undefined) g[idx(x, y)] = ground;
    }
  };
  // 넓이 3타일짜리 구불구불한 길
  const road = (x0, y0, x1, y1) => {
    let x = x0, y = y0, guard = 0;
    while ((x !== x1 || y !== y1) && guard++ < 500) {
      if (R() < Math.abs(x1 - x) / (Math.abs(x1 - x) + Math.abs(y1 - y))) x += Math.sign(x1 - x);
      else y += Math.sign(y1 - y);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const i = idx(x + a, y + b);
        if (!inMap(x + a, y + b)) continue;
        o[i] = O.NONE;
        if (g[i] === G.WATER || (a * b === 0 && R() < 0.85)) g[i] = G.PATH;
      }
    }
  };

  // 2) 위치 배치 → 길 연결 (폐허는 길 위에 덮어쓴다)
  const c = Math.floor(N / 6), third = Math.floor(N / 3);
  const sites = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const big = i === 1 && j === 1;
    sites.push({
      cx: c + third * i + (big ? 0 : ri(-4, 4)), cy: c + third * j + (big ? 0 : ri(-4, 4)),
      w: big ? 21 : ri(13, 17), h: big ? 19 : ri(12, 15), big,
    });
  }
  const shops = [[1, 1], [2, 1], [1, 2], [2, 2]].map(([a, b]) => ({ x: third * a + ri(-1, 1), y: third * b + ri(-1, 1) }));
  shops.push({ x: third * 2, y: 7 }, { x: third, y: N - 8 });
  const spawns = [[third, c], [N - 1 - c, third], [third * 2, N - 1 - c], [c, third * 2]].map(([x, y]) => ({ x, y }));

  const near = (p, list, k) => [...list].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, k);
  const sitePts = sites.map((s) => ({ x: s.cx, y: s.cy }));
  for (const s of shops) for (const q of near(s, sitePts, 3)) road(s.x, s.y + 2, q.x, q.y);
  for (const s of spawns) for (const q of near(s, sitePts, 2)) road(s.x, s.y, q.x, q.y);

  // 3) 파밍 구조물: 무너진 외벽 + 무작위 내벽
  const crates = [];
  const ruins = sites.map((s, k) => {
    const x0 = s.cx - (s.w >> 1), y0 = s.cy - (s.h >> 1), x1 = x0 + s.w - 1, y1 = y0 + s.h - 1;
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
      const inside = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      o[idx(x, y)] = O.NONE;
      if (inside) g[idx(x, y)] = G.FLOOR; else if (g[idx(x, y)] === G.WATER) g[idx(x, y)] = G.PATH;
    }
    const wall = (x, y, p = 0.94) => { if (R() < p) o[idx(x, y)] = O.WALL; };
    for (let x = x0; x <= x1; x++) { wall(x, y0); wall(x, y1); }
    for (let y = y0; y <= y1; y++) { wall(x0, y); wall(x1, y); }
    // 내벽: 가로/세로 벽을 무작위 위치·길이로
    for (let n = s.big ? 9 : ri(4, 6); n > 0; n--) {
      const len = ri(3, s.big ? 7 : 5), hor = R() < 0.5;
      let x = ri(x0 + 2, x1 - 2), y = ri(y0 + 2, y1 - 2);
      for (let m = 0; m < len; m++) {
        if (x > x0 && x < x1 && y > y0 && y < y1) wall(x, y, 0.92);
        if (hor) x++; else y++;
      }
    }
    // 출입구 2~3곳 (폭 2)
    const doors = [0, 1, 2, 3].sort(() => R() - 0.5).slice(0, s.big ? 4 : ri(2, 3));
    for (const d of doors) {
      const px = ri(x0 + 2, x1 - 3), py = ri(y0 + 2, y1 - 3);
      for (let m = 0; m < 2; m++) for (let q = 0; q < 2; q++) {
        const [x, y] = d === 0 ? [px + m, y0 + q] : d === 1 ? [px + m, y1 - q] : d === 2 ? [x0 + q, py + m] : [x1 - q, py + m];
        o[idx(x, y)] = O.NONE;
      }
    }
    for (let y = s.cy - 1; y <= s.cy + 1; y++) for (let x = s.cx - 1; x <= s.cx + 1; x++) o[idx(x, y)] = O.NONE;
    return { x0, y0, x1, y1, cx: s.cx, cy: s.cy, big: s.big, k };
  });

  // 4) 상점·시작 지점
  for (const s of shops) {
    clear(s.x, s.y, 4, G.PATH);
    for (let y = s.y - 1; y <= s.y; y++) for (let x = s.x - 1; x <= s.x + 1; x++) o[idx(x, y)] = O.SHOP;
  }
  for (const s of spawns) clear(s.x, s.y, 3);

  // 5) 외곽 봉쇄
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) { o[idx(x, y)] = O.TREE; if (g[idx(x, y)] === G.WATER) g[idx(x, y)] = G.GRASS; }
  }

  // 6) 연결성 보장: 닿지 않는 중요 지점이 있으면 벽을 뚫는다
  const map = { seed, n: N, g, o, ruins, shops, spawns, crates };
  let reach = flood(map, spawns[0]);
  const carve = (x, y) => {
    let cx = x, cy = y;
    for (let k = 0; k < N * 2 && !reach[idx(cx, cy)]; k++) {
      const i = idx(cx, cy);
      if (o[i] !== O.SHOP) o[i] = O.NONE;
      if (g[i] === G.WATER) g[i] = G.PATH;
      if (Math.abs(cx - mid) > Math.abs(cy - mid)) cx += Math.sign(mid - cx) || 1; else cy += Math.sign(mid - cy) || 1;
    }
    reach = flood(map, spawns[0]);
  };
  for (const s of spawns) if (!reach[idx(s.x, s.y)]) carve(s.x, s.y);
  for (const s of shops) if (!reach[idx(s.x, s.y + 2)]) carve(s.x, s.y + 2);
  for (const r of ruins) {
    for (let guard = 0; guard < 60; guard++) {
      let hole = null;
      for (let y = r.y0 + 1; y < r.y1 && !hole; y++) for (let x = r.x0 + 1; x < r.x1; x++) {
        if (o[idx(x, y)] !== O.NONE || reach[idx(x, y)]) continue;
        // 막힌 방: 도달 가능한 칸과 맞닿은 벽 하나를 연다
        hole = [x, y]; break;
      }
      if (!hole) break;
      let [x, y] = hole;
      while (!reach[idx(x, y)] && inMap(x, y + 1)) {
        o[idx(x, y)] = O.NONE;
        if (x !== r.cx) x += Math.sign(r.cx - x); else if (y !== r.cy) y += Math.sign(r.cy - y); else y++;
      }
      reach = flood(map, spawns[0]);
    }
  }

  // 7) 상자 배치: 벽에 붙은 바닥 우선, 코어 추천 자리는 비움
  for (const r of ruins) {
    const spots = [];
    for (let y = r.y0 + 1; y < r.y1; y++) for (let x = r.x0 + 1; x < r.x1; x++) {
      if (o[idx(x, y)] || !reach[idx(x, y)] || Math.abs(x - r.cx) + Math.abs(y - r.cy) < 3) continue;
      const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => o[idx(x + a, y + b)] === O.WALL).length;
      spots.push({ x, y, s: adj + R() });
    }
    spots.sort((a, b) => b.s - a.s);
    const want = r.big ? 10 : ri(5, 7), got = [];
    for (const s of spots) {
      if (got.length >= want) break;
      if (got.every((q) => Math.abs(q.x - s.x) + Math.abs(q.y - s.y) > 2)) got.push(s);
    }
    for (const s of got) crates.push({ x: s.x, y: s.y, big: r.big, ruin: r.k });
  }
  map.reach = reach;
  return map;
}

export const solidObj = (v) => v === O.TREE || v === O.ROCK || v === O.WALL || v === O.SHOP;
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

// 축 분리 이동. solid(tx,ty) 가 true 인 타일에는 들어가지 않는다. 클라이언트 예측과 서버가 같은 함수를 쓴다.
const H = 5;
export function moveBox(e, dx, dy, solid) {
  const hit = (x, y) => {
    const x0 = Math.floor((x - H) / TILE), x1 = Math.floor((x + H) / TILE), y0 = Math.floor((y - H) / TILE), y1 = Math.floor((y + H) / TILE);
    return solid(x0, y0) || solid(x1, y0) || solid(x0, y1) || solid(x1, y1);
  };
  const stuck = hit(e.x, e.y);          // 이미 끼어 있으면 빠져나올 수 있게 허용
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
  let moved = false;
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps, sy = dy / steps;
    if (sx && (stuck || !hit(e.x + sx, e.y))) { e.x += sx; moved = true; }
    if (sy && (stuck || !hit(e.x, e.y + sy))) { e.y += sy; moved = true; }
  }
  const lim = N * TILE - 2.5 * TILE;
  e.x = Math.min(lim, Math.max(2.5 * TILE, e.x)); e.y = Math.min(lim, Math.max(2.5 * TILE, e.y));
  return moved;
}
