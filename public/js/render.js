// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// 스냅샷을 보간해 그리는 렌더러. 게임 규칙은 전혀 모른다.
import { TILE as T, MAP_N as N, MOBS, PLAYER_COLORS, TIER_COLORS, BUILDS, baseRadius } from '../shared/data.js';
import { generateMap, idx, inMap, rng } from '../shared/map.js';
import * as S from './sprites.js';
import { sfx } from './audio.js';

const CH = 16;                                     // 청크 한 변(타일)
const PAL = {
  0: ['#6fae4e', '#64a146', '#82c05c'], 1: ['#cfae78', '#c09c66', '#dfc290'], 2: ['#3f8fc8', '#377fb6', '#63b4e0'], 3: ['#e6cd8c', '#dabd78', '#f2dfa8'],
  4: ['#e4ecf6', '#d2deee', '#f8fbff'], 5: ['#8d8494', '#80778a', '#a097a8'], 6: ['#8a6a72', '#7c5c66', '#9c7c80'],
};
const PRIO = { 2: 0, 1: 1, 3: 2, 6: 3, 0: 4, 4: 5, 5: -1 };
const lerp = (a, b, k) => a + (b - a) * k;
const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Renderer {
  constructor(canvas, seed, delay) {
    this.c = canvas; this.x = canvas.getContext('2d'); this.map = generateMap(seed); this.delay = delay;
    this.snaps = []; this.off = null; this.chunks = new Map(); this.parts = []; this.nums = []; this.fxs = []; this.swing = {}; this.walk = new Map(); this.hit = new Map(); this.hpOld = new Map();
    this.opened = new Set(); this.cam = null; this.shake = 0; this.night = 0; this.names = []; this.light = document.createElement('canvas');
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.biome = (x, y) => { const b = this.map.g[idx(x, y)]; return b === 3 || b === 4 || b === 6 ? b : this.nearBiome(x, y); };
    this.mini = this.makeMini();
  }
  nearBiome(x, y) { for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (inMap(x + a, y + b)) { const g = this.map.g[idx(x + a, y + b)]; if (g === 3 || g === 4 || g === 6) return g; } return 0; }

  makeMini() {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), im = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const o = this.map.o[i], h = o === 3 ? '#5a4a68' : o === 4 ? '#ffd040' : o === 1 ? S.shade(PAL[this.map.g[i]][0], -0.25) : PAL[this.map.g[i]][0], n = parseInt(h.slice(1), 16);
      im.data.set([n >> 16, (n >> 8) & 255, n & 255, 255], i * 4);
    }
    x.putImageData(im, 0, 0);
    return c;
  }

  chunk(cx, cy) {
    const key = cy * 64 + cx;
    let c = this.chunks.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = CH * T;
    const x = c.getContext('2d'), R = rng(this.map.seed + key * 977), { g, o } = this.map, p = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
      const tx = cx * CH + i, ty = cy * CH + j;
      if (!inMap(tx, ty)) continue;
      const t = g[idx(tx, ty)], [base, dark, lite] = PAL[t], X = i * T, Y = j * T;
      p(X, Y, T, T, base);
      if (t === 5) {                               // 석판 바닥
        const big = this.map.ruins.some((r) => r.big && tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1);
        if (big) p(X, Y, T, T, '#877a9c');
        p(X, Y, T, 1, '#6a6074'); p(X, Y, 1, T, '#6a6074'); p(X + 1, Y + 1, T - 2, 1, big ? '#9d90b4' : '#a097a8');
        if (R() < 0.3) { p(X + 4 + R() * 6, Y + 4 + R() * 6, 4, 1, '#6a6074'); p(X + 6 + R() * 4, Y + 6 + R() * 5, 1, 3, '#6a6074'); }
        if (R() < 0.12) { p(X + 2 + R() * 9, Y + 3 + R() * 8, 4, 3, '#7a9058'); }
      } else {
        for (let k = 0; k < 7; k++) p(X + ((R() * 15) | 0), Y + ((R() * 15) | 0), t === 2 ? 3 : 2, 1, R() < 0.6 ? dark : lite);
        if (t === 0 && R() < 0.35) { const a = X + 3 + ((R() * 9) | 0), b = Y + 5 + ((R() * 8) | 0); p(a, b, 1, 3, '#4c8a3a'); p(a + 2, b - 1, 1, 4, '#4c8a3a'); p(a + 4, b, 1, 3, '#4c8a3a'); }
        for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {       // 우선순위가 높은 이웃 지형이 삐죽삐죽 넘어온다
          if (!inMap(tx + a, ty + b)) continue;
          const q = g[idx(tx + a, ty + b)];
          if (PRIO[q] <= PRIO[t] || q === 5) continue;
          const col = PAL[q][0], edge = t === 2 ? '#2f6f9e' : PAL[q][1];
          for (let k = 0; k < T; k += 2) {
            const d = 2 + ((R() * 3) | 0);
            const e = (dd, cc) => (a ? p(a < 0 ? X : X + T - dd, Y + k, dd, 2, cc) : p(X + k, b < 0 ? Y : Y + T - dd, 2, dd, cc));
            e(d + (b < 0 && t === 2 ? 3 : 1), edge); e(d, col);
          }
        }
      }
      if (o[idx(tx, ty)] === 5 && t !== 5) {       // 장식
        const a = X + 3 + ((R() * 8) | 0), b = Y + 4 + ((R() * 8) | 0);
        if (t === 0) { const f = ['#f4f0ff', '#ffd85a', '#f08ab0', '#8ab0f8'][(R() * 4) | 0]; p(a + 1, b + 2, 1, 4, '#3f7a32'); p(a, b, 3, 3, f); p(a + 1, b + 1, 1, 1, '#e08a20'); p(a + 5, b + 3, 3, 2, f); p(a + 6, b + 5, 1, 2, '#3f7a32'); }
        else if (t === 6) { p(a, b, 5, 2, '#d8ccc0'); p(a - 1, b - 1, 2, 2, '#d8ccc0'); p(a + 4, b + 1, 2, 2, '#d8ccc0'); }
        else { p(a, b, 4, 3, PAL[t][1]); p(a, b, 3, 1, PAL[t][2]); p(a + 1, b + 3, 4, 1, S.shade(PAL[t][1], -0.2)); }
      }
    }
    if (this.chunks.size > 60) this.chunks.delete(this.chunks.keys().next().value);
    this.chunks.set(key, c);
    return c;
  }

  push(s) {
    const off = s.now - performance.now() / 1000;
    this.off = this.off === null || Math.abs(off - this.off) > 0.35 ? off : lerp(this.off, off, 0.08);
    s.m = new Map(); for (const e of s.P) s.m.set('p' + e[0], e); for (const e of s.M) s.m.set(e[0], e); for (const e of s.J) s.m.set('j' + e[0], e);
    this.snaps.push(s); if (this.snaps.length > 40) this.snaps.shift();
    if (s.o) this.opened = new Set(s.o);
    for (const e of s.ev) this.event(e, s);
    for (const [pre, L] of [['p', s.P], ['', s.M], ['b', s.B]]) for (const e of L) {     // 체력이 줄면 번쩍
      const k = pre + e[0], hp = pre === 'b' ? e[6] : e[4];
      if (this.hpOld.has(k) && hp < this.hpOld.get(k)) this.hit.set(k, performance.now());
      this.hpOld.set(k, hp);
    }
    if (this.hpOld.size > 900) { this.hpOld.clear(); this.hit.clear(); this.walk.clear(); }
  }

  event(e, s) {
    const now = performance.now();
    if (e.e === 'dmg') { this.nums.push({ x: e.x + (Math.random() * 10 - 5), y: e.y, v: e.v, c: e.c, p: e.p, t: now }); if (this.nums.length > 60) this.nums.shift(); sfx(e.p === 1 ? 'hurt' : 'hit'); if (e.p === 1 && Math.hypot(e.x - (this.cam?.x ?? 0), e.y - (this.cam?.y ?? 0)) < 24) this.shake = Math.min(5, this.shake + 2); return; }
    if (e.e !== 'fx') return;
    sfx(e.k === 'die' && e.m === 'ogre' ? 'meteor' : e.k);
    this.fxs.push({ ...e, t: now });
    if (e.who !== undefined) this.swing[e.who] = { t: now, a: e.a };
    const burst = (n, cols, sp, g = 60) => { if (this.parts.length < 300) for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (0.3 + Math.random()); this.parts.push({ x: e.x, y: e.y - 5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, g, l: 0.3 + Math.random() * 0.4, c: cols[(Math.random() * cols.length) | 0], s: 1 + ((Math.random() * 3) | 0) }); } };
    const B = { die: [10, ['#fff', '#ffd9a0', { slime: '#4fb0e8', goblin: '#7fb04a', wolf: '#8088a0', skeleton: '#ece6d2', orc: '#5f8f6a', imp: '#d8432e', ogre: '#b0705a' }[e.m] || '#ccc'], 60], pdie: [24, ['#fff', '#e04050', '#ffd060'], 90], boom: [12, ['#ff9040', '#ffe080', '#8a7a80'], 80], meteor: [40, ['#ff7030', '#ffe080', '#5a4048'], 150], open: [10, ['#ffe080', '#fff'], 50], build: [10, ['#c8b8a0', '#a09080'], 40], level: [24, ['#ffe080', '#fff', '#8fe0ff'], 70, -60], slam: [20, ['#c8a880', '#8a7060'], 100], frost: [26, ['#c8f0ff', '#fff', '#8fdcf8'], 120, 0], spawn: [14, ['#8a4ab0', '#c070f0', '#301840'], 50, -40], potion: [10, [e.k2 === 'mp' ? '#8ab8ff' : '#ff9090', '#fff'], 30, -60], buff: [16, ['#ff7050', '#ffe080'], 60, -60], dash: [8, ['#fff', '#d8d0c0'], 40], tick: [3, ['#fff', '#c0b0a0'], 30], trap: [4, ['#fff'], 40] }[e.k];
    if (B) burst(...B);
    if (e.k === 'meteor') this.shake = 7; if (e.k === 'slam') this.shake = 4; if (e.k === 'boom' && e.r > 50) this.shake = 6;
    if (this.reduce) this.shake = 0;
  }

  resize() {
    const d = Math.min(3, devicePixelRatio || 1), w = Math.round(this.c.clientWidth * d), h = Math.round(this.c.clientHeight * d);
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    this.z = Math.max(1, Math.floor(Math.min(w / 250, h / 235)));
    while (w / this.z > 780 || h / this.z > 700) this.z++;
    this.vw = w / this.z; this.vh = h / this.z; this.d = d;
  }
  toWorld(cx, cy) { return { x: this.cam.x - this.vw / 2 + (cx * this.d) / this.z, y: this.cam.y - this.vh / 2 + (cy * this.d) / this.z }; }

  // 현재 렌더 시각의 두 스냅샷 사이를 보간
  sample() {
    const t = performance.now() / 1000 + this.off - this.delay, A = this.snaps;
    let i = A.length - 1;
    while (i > 0 && A[i - 1].now > t) i--;
    const b = A[i], a = A[Math.max(0, i - 1)], k = b.now > a.now ? Math.max(0, Math.min(1, (t - a.now) / (b.now - a.now))) : 1;
    const mix = (L, pre) => L.map((e) => { const o = a.m.get(pre + e[0]) ?? a.m.get(e[0]); const r = e.slice(); if (o && Math.hypot(o[1] - e[1], o[2] - e[2]) < 60) { r[1] = lerp(o[1], e[1], k); r[2] = lerp(o[2], e[2], k); if (typeof e[3] === 'number') r[3] = lerpA(o[3], e[3], k); } return r; });
    return { s: b, P: mix(b.P, 'p'), M: mix(b.M, ''), J: mix(b.J, 'j') };
  }

  // self: 예측된 내 위치 {id,x,y,face} / ghost: 건설 미리보기
  draw(dt, { self, ghost, names, myId, hint } = {}) {
    if (!this.snaps.length) return null;
    this.resize();
    const x = this.x, z = this.z, now = performance.now(), F = this.sample(), snap = F.s, map = this.map;
    for (const p of F.P) if (self && p[0] === self.id) { p[1] = self.x; p[2] = self.y; if (self.face !== null) p[3] = self.face; }
    const v = F.P.find((p) => p[0] === snap.v);
    if (v) { if (!this.cam || Math.hypot(this.cam.x - v[1], this.cam.y - v[2]) > 200) this.cam = { x: v[1], y: v[2] }; else { const k = 1 - Math.exp(-dt * 12); this.cam.x = lerp(this.cam.x, v[1], k); this.cam.y = lerp(this.cam.y, v[2] - 6, k); } }
    this.cam ||= { x: N * 8, y: N * 8 };
    this.shake *= Math.exp(-dt * 9);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    const L = Math.max(0, Math.min(N * T - this.vw, this.cam.x - this.vw / 2)) + sx, U = Math.max(0, Math.min(N * T - this.vh, this.cam.y - this.vh / 2)) + sy;
    this.L = L; this.U = U;
    x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = false;
    x.fillStyle = '#23142a'; x.fillRect(0, 0, this.c.width, this.c.height);
    const ox = Math.round(-L * z), oy = Math.round(-U * z);
    x.setTransform(z, 0, 0, z, ox, oy);
    const x0 = Math.floor(L / T) - 1, x1 = Math.ceil((L + this.vw) / T) + 1, y0 = Math.floor(U / T) - 1, y1 = Math.ceil((U + this.vh) / T) + 3;
    for (let cy = Math.max(0, Math.floor(y0 / CH)); cy <= Math.min(N / CH - 1, Math.floor(y1 / CH)); cy++) for (let cx = Math.max(0, Math.floor(x0 / CH)); cx <= Math.min(N / CH - 1, Math.floor(x1 / CH)); cx++) x.drawImage(this.chunk(cx, cy), cx * CH * T, cy * CH * T);

    // 물결
    x.fillStyle = 'rgba(220,245,255,.5)';
    for (let ty = Math.max(0, y0); ty <= Math.min(N - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(N - 1, x1); tx++) if (map.g[idx(tx, ty)] === 2 && (tx * 7 + ty * 13) % 5 === 0) { const q = (now / 260 + tx * 3 + ty * 5) % 16; if (q < 9) x.fillRect(tx * T + q, ty * T + 6 + (tx % 3) * 3, 5, 1); }

    const D = [], sh = (cx, cy, w) => { x.fillStyle = 'rgba(30,14,40,.28)'; x.beginPath(); x.ellipse(cx, cy, w, w * 0.42, 0, 0, 7); x.fill(); };
    // 거점 영역
    for (const b of snap.B) if (b[1] === 'core') { x.strokeStyle = PLAYER_COLORS[b[2]]; x.globalAlpha = 0.45; x.lineWidth = 1; x.setLineDash([5, 4]); x.beginPath(); x.arc(b[3] * T + 8, b[4] * T + 8, baseRadius(b[5]) * T, 0, 7); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; }
    for (const q of snap.Z) {                      // 예고 장판
      x.fillStyle = q[1] === 'meteor' ? 'rgba(255,80,30,.28)' : 'rgba(255,255,255,.18)'; x.beginPath(); x.ellipse(q[2], q[3], q[4], q[4], 0, 0, 7); x.fill();
      x.strokeStyle = q[1] === 'meteor' ? '#ff6030' : '#d8f0c0'; x.stroke();
      if (q[1] === 'meteor') D.push([q[3] + 40, () => { const h = q[5] * 260; x.fillStyle = '#ff9040'; for (let i = 0; i < 5; i++) x.fillRect(q[2] - 6 + i * 4 - h * 0.3 + i * 5, q[3] - h - 10 - i * 9, 9 - i, 9 - i); x.fillStyle = '#6a3028'; x.fillRect(q[2] - 10 - h * 0.3, q[3] - h - 10, 18, 18); x.fillStyle = '#ffd060'; x.fillRect(q[2] - 5 - h * 0.3, q[3] - h - 4, 7, 7); }]);
      else D.push([q[3] + 40, () => { for (let i = 0; i < 12; i++) { const p = (now / 220 + i * 0.37) % 1, a = i * 2.4, r = q[4] * Math.sqrt(((i * 37) % 12) / 12); x.fillStyle = '#f0e0b0'; x.fillRect(q[2] + Math.cos(a) * r, q[3] + Math.sin(a) * r - (1 - p) * 110, 1, 11); x.fillStyle = '#fff'; x.fillRect(q[2] + Math.cos(a) * r - 1, q[3] + Math.sin(a) * r - (1 - p) * 110 + 9, 3, 3); } }]);
    }

    // 지형물
    for (let ty = Math.max(0, y0); ty <= Math.min(N - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(N - 1, x1); tx++) {
      const o = map.o[idx(tx, ty)];
      if (o === 3) {
        const front = !(ty + 1 < N && map.o[idx(tx, ty + 1)] === 3), sp = S.ruinWall((tx * 5 + ty * 3) % 3, front, map.g[idx(tx, ty)] === 5 && Math.abs(tx - N / 2) < 13 && Math.abs(ty - N / 2) < 12);
        D.push([ty * T + 15, () => { x.drawImage(sp, tx * T, ty * T - 12); if (!(ty > 0 && map.o[idx(tx, ty - 1)] === 3)) { x.fillStyle = '#4a3c50'; x.fillRect(tx * T, ty * T - 12, 16, 1); } }]);
      } else if (o === 1 || o === 2) {
        const h = (tx * 73 + ty * 151) % 97, sp = S.objSprite(o, this.biome(tx, ty), o === 1 ? h % 4 : 0), jx = (h % 5) - 2;
        sh(tx * T + 8 + jx, ty * T + 14, o === 1 ? 10 : 9);
        const cover = v && o === 1 && Math.abs(v[1] - tx * T - 8) < 16 && v[2] < ty * T + 12 && v[2] > ty * T - 22;
        D.push([ty * T + 13, () => { if (cover) x.globalAlpha = 0.5; x.drawImage(sp, tx * T + 8 + jx - sp.width / 2, ty * T + 16 - sp.height); x.globalAlpha = 1; }]);
      }
    }
    for (const s of map.shops) if (Math.abs(s.x * T - L - this.vw / 2) < this.vw) { const sp = S.shopSprite(); sh(s.x * T + 8, s.y * T + 14, 32); D.push([s.y * T + 14, () => x.drawImage(sp, s.x * T + 8 - 31, s.y * T + 18 - 58)]); }
    map.crates.forEach((c, i) => { if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) return; const op = this.opened.has(i); sh(c.x * T + 8, c.y * T + 13, 9); D.push([c.y * T + 9, () => { x.drawImage(S.chest(c.big, op), c.x * T - 2, c.y * T - 4); if (!op && (now / 90 + i * 7) % 24 < 3) { x.fillStyle = '#fff'; x.fillRect(c.x * T + 11, c.y * T - 3, 1, 5); x.fillRect(c.x * T + 9, c.y * T - 1, 5, 1); } }]); });

    // 전리품
    for (const d of snap.D) { const b = Math.sin(now / 200 + d[0]) * 2, g = /^g(\d)([wa])$/.exec(d[3]); sh(d[1], d[2] + 5, 5); D.push([d[2], () => { const sp = g ? S.gearIcon(g[2], ['warrior', 'mage', 'archer'][d[0] % 3], +g[1]) : S.icon(d[3]); if (g) { x.globalAlpha = 0.35 + 0.15 * Math.sin(now / 150); x.fillStyle = TIER_COLORS[g[1]]; x.fillRect(d[1] - 2, d[2] - 34, 4, 36); x.globalAlpha = 1; } x.drawImage(sp, d[1] - 6, d[2] - 9 + b, 12, 12); }]); }

    const bar = (cx, y, w, p, c) => { x.fillStyle = '#23142a'; x.fillRect(cx - w / 2 - 1, y - 1, w + 2, 4); x.fillStyle = c; x.fillRect(cx - w / 2, y, Math.max(0, Math.round(w * p)), 2); };
    const flash = (k) => now - (this.hit.get(k) || -999) < 90, bars = [];
    for (const b of snap.B) {
      const [id, k, own, tx, ty, lv, hp, mhp] = b, sp = S.buildSprite(k, own, lv), bx = tx * T + 8, by = ty * T + 16;
      if (k !== 'trap' && k !== 'wall') sh(bx, by - 2, k === 'core' ? 18 : 11);
      D.push([k === 'trap' ? by - 14 : by - 2, () => x.drawImage(flash('b' + id) ? S.whiten(sp) : sp, bx - sp.width / 2, by + (k === 'core' ? 5 : 1) - sp.height)]);
      if (hp < mhp || k === 'core') bars.push([bx, by - sp.height - 2, k === 'core' ? 34 : 14, hp / mhp, own === myId ? '#5ad06a' : '#f0803a']);
    }
    const legs = (k, px, py) => { let w = this.walk.get(k); if (!w) this.walk.set(k, (w = { x: px, y: py, d: 0, t: 0 })); const m = Math.hypot(px - w.x, py - w.y); w.x = px; w.y = py; if (m > 0.05 && m < 20) { w.d += m; w.t = now; } return now - w.t < 90 ? [1, 0, 2, 0][Math.floor(w.d / 7) % 4] : 0; };
    for (const m of F.M) {
      const [id, mx, my, a, hp, mhp, lv, f, k] = m, fr = legs(id, mx, my), sp = S.mobSprite(k, a, k === 'imp' ? Math.floor(now / 120 + id) % 2 : k === 'slime' ? Math.floor(now / 260 + id) % 2 : fr), lift = k === 'imp' ? 5 + Math.sin(now / 200 + id) * 2 : 0;
      sh(mx, my + 5, MOBS[k].r + 1);
      D.push([my, () => { const at = f & 1 ? 3 : 0; x.drawImage(flash(id) ? S.whiten(sp) : sp, Math.round((mx + Math.cos(a) * at) * z) / z - sp.width / 2, Math.round((my + Math.sin(a) * at) * z) / z + 7 - sp.height - lift); if (f & 4) { x.fillStyle = 'rgba(140,220,255,.7)'; x.fillRect(mx - 6, my + 3, 12, 2); } if (f & 8) this.stars(mx, my - sp.height + 6, now); }]);
      if (hp < mhp || k === 'ogre') bars.push([mx, my + 5 - sp.height - lift, k === 'ogre' ? 40 : 16, hp / mhp, f & 64 ? '#ff4a4a' : '#ffa040']);
      this.lvl = lv;
    }
    this.names.length = 0;
    for (const p of F.P) {
      const [id, px, py, a, hp, mhp, lv, f, wt, at] = p, cls = names?.[id]?.cls || 'warrior', fr = legs('p' + id, px, py), sp = S.heroSprite(cls, id, at, a, fr);
      sh(px, py + 5, 8);
      x.strokeStyle = PLAYER_COLORS[id]; x.lineWidth = 1; x.beginPath(); x.ellipse(px, py + 5, 10, 4.5, 0, 0, 7); x.stroke();
      D.push([py + 0.1, () => {
        if (f & 16 && Math.floor(now / 70) % 2) x.globalAlpha = 0.45;
        const wp = S.weaponSprite(cls, wt), sw = this.swing[id], k = sw ? (now - sw.t) / 220 : 2, up = Math.sin(a) < -0.5;
        const gun = () => {
          x.save(); const melee = cls === 'warrior';
          let r = a, d = 6;
          if (melee) { if (k < 1) r = sw.a - 1.3 + 2.6 * Math.min(1, k * 1.6); else { r = Math.cos(a) < -0.1 ? -2.4 : -0.7; d = 5; } } else if (cls === 'mage' && k >= 1) { r = -Math.PI / 2 + (Math.cos(a) < 0 ? -0.2 : 0.2); d = 0; }
          x.translate(px + (Math.cos(a) < -0.1 ? -4 : 4) * (Math.abs(Math.cos(a)) > 0.4 || k >= 1 ? 1 : 0.3), py - 1 + (k < 1 ? 0 : 1)); x.rotate(r);
          x.drawImage(wp, cls === 'archer' ? d - 2 : cls === 'mage' && k >= 1 ? -8 : d - 5, -wp.height / 2); x.restore();
        };
        if (up) gun();
        x.drawImage(flash('p' + id) ? S.whiten(sp) : sp, Math.round(px * z) / z - 13, Math.round(py * z) / z + 7 - 34);
        if (!up) gun();
        x.globalAlpha = 1;
        if (f & 2) { x.strokeStyle = 'rgba(255,110,70,.8)'; x.beginPath(); x.ellipse(px, py + 4, 13 + Math.sin(now / 90) * 2, 6, 0, 0, 7); x.stroke(); }
        if (f & 4) { x.fillStyle = 'rgba(140,220,255,.7)'; x.fillRect(px - 7, py + 3, 14, 2); }
        if (f & 8) this.stars(px, py - 28, now);
      }]);
      bars.push([px, py - 34, 22, hp / mhp, id === myId ? '#5ad06a' : '#f0503a']);
      this.names.push([px, py - 37, `${names?.[id]?.name ?? ''} Lv.${lv}`, PLAYER_COLORS[id]]);
    }
    D.sort((a, b) => a[0] - b[0]); for (const d of D) d[1]();

    // 투사체
    for (const j of F.J) {
      const [, jx, jy, a, k] = j;
      x.save(); x.translate(jx, jy); x.rotate(a);
      if (k === 'arrow' || k === 'bone') { x.fillStyle = k === 'bone' ? '#ece6d2' : '#c89858'; x.fillRect(-9, -1, 13, 2); x.fillStyle = '#fff'; x.fillRect(3, -2, 4, 4); x.fillStyle = '#e04848'; x.fillRect(-10, -2, 3, 4); }
      else { const c = { bolt: ['#a080ff', '#fff'], fireball: ['#ff7030', '#ffe080'], ember: ['#ff5030', '#ffc060'] }[k], r = k === 'fireball' ? 6 : 4; x.fillStyle = c[0]; x.globalAlpha = 0.4; x.fillRect(-r * 3, -r * 0.6, r * 3, r * 1.2); x.globalAlpha = 1; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.fillStyle = c[1]; x.beginPath(); x.arc(1, 0, r * 0.5, 0, 7); x.fill(); }
      x.restore();
    }
    this.effects(x, now);
    for (const p of this.parts) { p.l -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; x.fillStyle = p.c; x.fillRect(p.x, p.y, p.s, p.s); }
    this.parts = this.parts.filter((p) => p.l > 0);

    if (ghost) {
      const sp = S.buildSprite(ghost.k, myId, 1), bx = ghost.x * T + 8, by = ghost.y * T + 16;
      x.globalAlpha = 0.45; x.fillStyle = ghost.ok ? '#5aff7a' : '#ff4a4a'; x.fillRect(ghost.x * T, ghost.y * T, 16, 16); x.globalAlpha = 0.75; x.drawImage(sp, bx - sp.width / 2, by + 1 - sp.height);
      const R = ghost.k === 'core' ? baseRadius(1) * T : BUILDS[ghost.k].range; x.globalAlpha = 0.6;
      if (R) { x.strokeStyle = '#fff'; x.beginPath(); x.arc(bx, by - 8, R, 0, 7); x.stroke(); } x.globalAlpha = 1;
    }

    // 밤(습격) 조명
    const want = snap.ph === 'raid' ? 0.62 : snap.left < 15 ? 0.62 * (1 - snap.left / 15) * 0.7 : 0;
    this.night = lerp(this.night, want, 1 - Math.exp(-dt * 1.5));
    if (this.night > 0.02) {
      const l = this.light, w = Math.ceil(this.vw / 2), h = Math.ceil(this.vh / 2);
      if (l.width !== w || l.height !== h) { l.width = w; l.height = h; }
      const q = l.getContext('2d'); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, w, h); q.fillStyle = `rgba(28,8,62,${this.night})`; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-out';
      const glow = (gx, gy, r) => { gx = (gx - L) / 2; gy = (gy - U) / 2; r /= 2; if (gx < -r || gy < -r || gx > w + r || gy > h + r) return; const g = q.createRadialGradient(gx, gy, 0, gx, gy, r); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(gx - r, gy - r, r * 2, r * 2); };
      for (const p of F.P) glow(p[1], p[2], 95); for (const b of snap.B) if (b[1] !== 'wall' && b[1] !== 'trap') glow(b[3] * T + 8, b[4] * T, b[1] === 'core' ? 130 : 60); for (const j of F.J) glow(j[1], j[2], 34); for (const s of map.shops) glow(s.x * T + 8, s.y * T, 90);
      x.imageSmoothingEnabled = true; x.drawImage(l, L, U, w * 2, h * 2); x.imageSmoothingEnabled = false;
    }
    for (const b of bars) bar(...b);

    // 글자는 실제 해상도로 선명하게
    x.setTransform(1, 0, 0, 1, 0, 0); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
    const text = (s, wx, wy, size, col) => { x.font = `bold ${Math.round(size * this.d)}px Galmuri11, sans-serif`; x.lineWidth = 3.5 * this.d; x.strokeStyle = '#23142a'; const X = wx * z + ox, Y = wy * z + oy; x.strokeText(s, X, Y); x.fillStyle = col; x.fillText(s, X, Y); };
    for (const n of this.names) text(n[2], n[0], n[1], 12, S.shade(n[3], 0.45));
    for (const m of F.M) if (m[8] === 'ogre') text(`${MOBS.ogre.name} Lv.${m[6]}`, m[1], m[2] - 66, 14, '#ff8a6a');
    this.nums = this.nums.filter((n) => now - n.t < 750);
    for (const n of this.nums) { const k = (now - n.t) / 750; x.globalAlpha = Math.min(1, 2.5 - k * 2.5); text(n.v, n.x, n.y - 22 * (1 - (1 - k) ** 3), n.c ? 21 : 14, n.p === 1 ? '#ff6a6a' : n.c ? '#ffd040' : n.p === 2 ? '#d8c8b0' : '#fff'); }
    x.globalAlpha = 1;
    if (hint) text(hint.text, hint.x, hint.y, 13, '#fff4c0');
    return F;
  }

  stars(cx, cy, now) { this.x.fillStyle = '#ffe060'; for (let i = 0; i < 3; i++) { const a = now / 180 + i * 2.1; this.x.fillRect(cx + Math.cos(a) * 8 - 1, cy + Math.sin(a) * 3 - 1, 3, 3); } }

  effects(x, now) {
    this.fxs = this.fxs.filter((f) => now - f.t < 420);
    for (const f of this.fxs) {
      const k = (now - f.t) / 420;
      if (f.k === 'slash' && k < 0.5) {
        const q = k * 2; x.save(); x.translate(f.x, f.y - 3); x.rotate(f.a); x.globalAlpha = 1 - q;
        for (const [r, w, c] of [[24, 9, '#fff'], [19, 5, '#ffd9a0']]) { x.strokeStyle = c; x.lineWidth = w * (1 - q * 0.5); x.beginPath(); x.arc(0, 0, r, -1.2, -1.2 + 2.4 * Math.min(1, q * 1.8)); x.stroke(); } x.restore();
      } else if (f.k === 'spin') { x.globalAlpha = 1 - k; x.lineWidth = 9 * (1 - k); for (const [r, c] of [[38, '#fff'], [30, '#ff9a5a']]) { x.strokeStyle = c; x.beginPath(); x.arc(f.x, f.y - 3, r, k * 9, k * 9 + 4.6); x.stroke(); } }
      else if (['boom', 'frost', 'meteor', 'slam', 'heal', 'level'].includes(f.k)) { const r = (f.r || 24) * Math.min(1, 0.3 + k * 1.2); x.globalAlpha = (1 - k) * (f.k === 'heal' ? 0.35 : 0.8); x.strokeStyle = { frost: '#c8f4ff', heal: '#80ff9a', level: '#ffe080' }[f.k] || '#ffc060'; x.lineWidth = 4 * (1 - k) + 1; x.beginPath(); x.ellipse(f.x, f.y, r, r * (f.k === 'level' ? 0.45 : 1), 0, 0, 7); x.stroke(); if (f.k === 'boom' || f.k === 'meteor') { x.globalAlpha = (1 - k) * 0.4; x.fillStyle = '#ff9040'; x.fill(); } }
      else if (f.k === 'shot') {
        const q = Math.min(1, k * 2.4); x.globalAlpha = 1 - k; const px = lerp(f.x, f.x2, q), py = lerp(f.y, f.y2, q) - (f.k2 === 'cannon' ? Math.sin(q * 3.14) * 26 : 0);
        x.lineWidth = 2; x.strokeStyle = '#ffe9b0'; x.beginPath(); x.moveTo(lerp(f.x, f.x2, Math.max(0, q - 0.3)), lerp(f.y, f.y2, Math.max(0, q - 0.3))); x.lineTo(px, py); x.stroke();
      }
      x.globalAlpha = 1;
    }
    x.lineWidth = 1;
  }

  drawMini(cv, score, myId, big) {
    const x = cv.getContext('2d'), w = cv.width, k = w / N; x.imageSmoothingEnabled = false; x.drawImage(this.mini, 0, 0, w, w);
    const s = this.snaps[this.snaps.length - 1]; if (!s) return;
    const dot = (tx, ty, r, c, b = '#23142a') => { x.fillStyle = b; x.fillRect(tx * k - r - 1, ty * k - r - 1, r * 2 + 2, r * 2 + 2); x.fillStyle = c; x.fillRect(tx * k - r, ty * k - r, r * 2, r * 2); }, u = big ? 2 : 1;
    this.map.crates.forEach((c, i) => { if (!this.opened.has(i)) { x.fillStyle = '#ffb060'; x.fillRect(c.x * k - u / 2, c.y * k - u / 2, u + 1, u + 1); } });
    for (const p of this.map.shops) dot(p.x, p.y, 2 * u, '#ffe060');
    for (const m of s.M) { x.fillStyle = m[7] & 64 ? '#ff3030' : '#c03050'; x.fillRect((m[1] / T) * k - 1, (m[2] / T) * k - 1, 2 * u, 2 * u); }
    for (const p of score || []) if (p.c) { dot(p.c[0], p.c[1], 3 * u + 1, PLAYER_COLORS[p.id], '#fff'); }
    for (const p of s.P) dot(p[1] / T, p[2] / T, p[0] === myId ? 2 * u + 1 : 2 * u, p[0] === myId ? '#fff' : PLAYER_COLORS[p[0]], p[0] === myId ? '#e2483d' : '#23142a');
  }
}
