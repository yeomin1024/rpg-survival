// VERSION: v14.0.0 — 2027-01-01 — 부품 사이 틈(GAP), 선원실 단계별 모습(by·coreTall), 부스터 삭제
import * as THREE from '../vendor/three.module.min.js';
import { lvColor, footStep, PARTS, wallTier, shipStage } from '../shared/data.js';
import { DIAG } from '../shared/build.js';
import { ARMS, armGeo, armMat } from './arms.js';

const cube = new THREE.BoxGeometry(1, 1, 1), CP = cube.attributes.position.array, CN = cube.attributes.normal.array, CI = cube.index.array, col = new THREE.Color();
// 상자: [x, y, z, 너비, 높이, 깊이, 색, (Y축 회전)]
export function mesh(list) {
  const n = list.length, P = new Float32Array(n * 72), N = new Float32Array(n * 72), C = new Float32Array(n * 72), I = new Uint32Array(n * 36);
  list.forEach(([x, y, z, w, h, d, c, r = 0], i) => {
    col.set(c); const s = Math.sin(r), k = Math.cos(r);
    for (let v = 0; v < 24; v++) {
      const o = i * 72 + v * 3, a = CP[v * 3] * w, b = CP[v * 3 + 2] * d, na = CN[v * 3], nb = CN[v * 3 + 2];
      P[o] = x + a * k + b * s; P[o + 1] = y + CP[v * 3 + 1] * h; P[o + 2] = z - a * s + b * k; N[o] = na * k + nb * s; N[o + 1] = CN[v * 3 + 1]; N[o + 2] = -na * s + nb * k;
      C[o] = col.r; C[o + 1] = col.g; C[o + 2] = col.b;
    }
    for (let v = 0; v < 36; v++) I[i * 36 + v] = CI[v] + i * 24;
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
const W = '#a8743e', W2 = '#7d5228', ST = '#8d95a3', S2 = '#5c6472', DK = '#33363f', BR = '#d9a441', RD = '#d8452f';
// 벽: 한 종류이고 레벨 구간(wallTier)마다 재질과 모양이 바뀐다. 기둥에서 이웃한 벽 쪽으로 판이 뻗어 이어진다. m = 이어지는 쪽(build.js wallMask)
// [판, 기둥과 띠, 장식]: 나무, 돌, 철, 강철 가시, 재생(산호), 흑요석
const WALL = [[W, W2, '#c8955a'], ['#98917f', '#7b7565', '#b4ad9a'], [ST, S2, '#d5dbe5'], ['#4a5a78', '#33405a', BR], ['#ee7f72', '#b8463e', '#ffd0c0'], ['#2a2238', '#4b3a6a', '#b070ff']];
const SIDE = { r: [1, 0], l: [-1, 0], f: [0, 1], b: [0, -1] };
export const wall = (m = 'rl', lv = 1) => {
  const t = wallTier(lv), [a, b, c] = WALL[t], col = lvColor('wall', lv), up = t * 0.03, L = [[0, -0.02 + up / 2, 0, 0.36, 0.96 + up, 0.36, b], [0, 0.5 + up, 0, 0.44, 0.1, 0.44, c]];
  for (const q of m) {
    // 판 하나: [dx, dz] 쪽으로 n 만큼 뻗는다. 사이 칸이 찬 대각선(5~8)은 내 칸 모서리까지 네모 기둥으로만 잇는다
    const g = +q, [dx, dz] = g ? DIAG[(g - 1) % 4] : SIDE[q]; if (g > 4) { for (const [d, w, h] of [[0.2, 0.28, 0.8], [0.375, 0.25, 0.76]]) L.push([dx * d, -0.1, dz * d, w - 0.006, h, w - 0.006, a], [dx * d, 0.3, dz * d, w, 0.1, w, t ? col : b]); continue; }
    const k = g ? Math.SQRT1_2 : 1, r = g ? Math.atan2(dx, dz) : 0, s = g ? 1.5 : 1, put = (d, y, len, h, th, cc) => { const e = d * k * (g ? 1.42 : 1); L.push(dx && !dz ? [dx * e, y, 0, len, h, th, cc] : [dx * e, y, dz * e, th, h, len * s, cc, r]); };
    put(0.34, -0.12 + up, 0.32, 0.76 + up, 0.22, a); put(0.34, 0.28 + up, 0.32, 0.1, 0.3, b); put(0.34, -0.42, 0.32, 0.14, 0.3, b);
    if (t === 0) { put(0.34, 0.05, 0.32, 0.05, 0.25, b); put(0.34, -0.2, 0.32, 0.05, 0.25, b); } else if (t === 1) put(0.4, 0.42, 0.18, 0.18, 0.24, a); else if (t === 2) { put(0.36, -0.06, 0.1, 0.34, 0.27, c); put(0.34, 0.4, 0.32, 0.06, 0.2, c); }
    else { put(0.36, -0.06, 0.1, 0.3, 0.27, c); put(0.3, 0.5 + up, 0.07, 0.3, 0.07, c); put(0.43, 0.46 + up, 0.07, 0.22, 0.07, c); if (t > 4) put(0.34, 0.05, 0.32, 0.07, 0.25, c); }
    if (lv > 1) put(0.34, 0.345 + up, 0.32, 0.05, 0.315, col);
  }
  if (t > 0) L.push([0, 0.6 + up, 0, 0.34, 0.14, 0.34, t > 2 ? c : a]); if (t > 1) L.push([0, 0.73 + up, 0, 0.2, 0.16, 0.2, col]); if (t > 2) L.push([0, 0.9 + up, 0, 0.1, 0.24, 0.1, c]); if (t > 4) L.push([0, 0.9 + up, 0, 0.26, 0.12, 0.26, col]);
  return L;
};
const ring = (r, y, w, h, c, n = 8) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r, w, h, 0.12, c, a]; });

// base: 몸통(고정), top: 조준하며 도는 부분
const slim = (L) => L.map(([x, y, z, w, h, d, ...q]) => [x * 0.655, y, z, w * 0.655, h, d, ...q]);   // 가로를 줄여 2×2칸에 맞춘다
export const PART_MODEL = {
  // 선원실: 2×2칸. 앞이 +z
  core: { base: slim([[0, -0.42, 0, 2.92, 0.16, 1.92, S2], [0, 0.06, -0.04, 2.6, 0.84, 1.62, '#8a6a9a'], [0, 0.54, -0.04, 2.86, 0.14, 1.88, '#4a3a5c'], [0, 0.66, -0.04, 2.5, 0.14, 1.5, '#7a4fc0'], [-0.55, 1.0, -0.2, 1.1, 0.56, 0.96, '#9a7cae'], [-0.55, 1.34, -0.2, 1.3, 0.14, 1.16, '#4a3a5c'], [-0.55, 1.02, 0.3, 0.8, 0.28, 0.06, '#7ff0ff'], [0, -0.08, 0.78, 0.44, 0.62, 0.08, '#54283a'], [0.14, -0.08, 0.83, 0.07, 0.07, 0.05, BR], ...[-0.85, 0.85].flatMap((x) => [[x, 0.1, 0.78, 0.5, 0.4, 0.06, BR], [x, 0.1, 0.8, 0.38, 0.28, 0.06, '#ffe08a']]), ...[-1, 1].flatMap((q) => [[q * 1.31, 0.1, -0.05, 0.06, 0.28, 0.5, '#ffe08a'], [q * 1.36, 0.05, 0.8, 0.14, 0.95, 0.14, BR], [q * 1.36, 0.05, -0.86, 0.14, 0.95, 0.14, BR]]), [0.85, 0.98, -0.4, 0.3, 0.6, 0.3, DK], [0.85, 1.3, -0.4, 0.4, 0.1, 0.4, BR], [0.8, 0.8, 0.3, 0.34, 0.34, 0.34, '#7ff0ff']]) },
  wall: { base: wall() },
  mg: { base: [[0, -0.34, 0, 0.7, 0.3, 0.7, S2]], top: [[0, 0.02, -0.05, 0.44, 0.42, 0.6, '#4f7a52'], [0.1, 0.05, 0.55, 0.12, 0.12, 0.8, DK], [-0.1, 0.05, 0.55, 0.12, 0.12, 0.8, DK], [0.32, -0.05, -0.05, 0.2, 0.3, 0.34, BR]] },
  cannon: { base: [[0, -0.32, 0, 0.9, 0.34, 0.9, W2]], top: [[0, 0.06, 0, 0.62, 0.5, 0.7, S2], [0, 0.12, 0.62, 0.4, 0.4, 0.9, DK], [0, 0.12, 1.02, 0.52, 0.52, 0.18, ST]] },
  ballista: { base: [[0, -0.32, 0, 0.6, 0.34, 0.6, W2]], top: [[0, 0.04, 0.1, 0.2, 0.2, 1.3, W], [0.42, 0.06, 0.5, 0.75, 0.12, 0.14, '#3f8a5c', 0.45], [-0.42, 0.06, 0.5, 0.75, 0.12, 0.14, '#3f8a5c', -0.45], [0, 0.16, 0.3, 0.07, 0.07, 1.4, '#eef2f8']] },
  tesla: { base: [[0, -0.34, 0, 0.8, 0.3, 0.8, '#4a3a5c'], [0, 0, 0, 0.22, 0.6, 0.22, BR], [0, -0.02, 0, 0.54, 0.09, 0.54, '#b4682c'], [0, 0.18, 0, 0.44, 0.09, 0.44, '#b4682c'], [0, 0.48, 0, 0.46, 0.4, 0.46, '#8ad8ff']] },
  missile: { base: [[0, -0.34, 0, 0.8, 0.3, 0.8, S2]], top: [[0, 0.1, 0, 0.8, 0.56, 0.74, '#5a6b46'], [0.2, 0.24, 0.4, 0.22, 0.2, 0.2, RD], [-0.2, 0.24, 0.4, 0.22, 0.2, 0.2, RD], [0.2, -0.04, 0.4, 0.22, 0.2, 0.2, RD], [-0.2, -0.04, 0.4, 0.22, 0.2, 0.2, RD]] },
  engine: { base: [[0, -0.05, 0, 0.86, 0.8, 0.86, S2], [0, 0.38, 0.1, 0.6, 0.12, 0.4, RD], [0.26, 0.55, -0.28, 0.18, 0.6, 0.18, DK], [-0.26, 0.55, -0.28, 0.18, 0.6, 0.18, DK], [0, 0, 0.44, 0.5, 0.4, 0.06, BR]] },
  crew: { base: [[0, -0.36, 0, 0.9, 0.26, 0.9, W], [0, -0.05, -0.36, 0.8, 0.5, 0.14, W2], [0, 0, 0, 0.42, 0.5, 0.32, '#3a6ab0'], [0, 0.42, 0, 0.36, 0.34, 0.34, '#f2c79a'], [0, 0.62, 0, 0.44, 0.16, 0.44, ST], [0.09, 0.42, 0.18, 0.06, 0.08, 0.02, '#222'], [-0.09, 0.42, 0.18, 0.06, 0.08, 0.02, '#222']] },
  radar: { base: [[0, -0.36, 0, 0.6, 0.26, 0.6, S2], [0, 0, 0, 0.14, 0.6, 0.14, DK]], spin: [[0, 0.4, 0.05, 0.9, 0.5, 0.1, '#d8dde6'], [0, 0.4, 0.22, 0.1, 0.1, 0.3, RD]] },
  battery: { base: [[0, -0.05, 0, 0.84, 0.8, 0.84, '#2f7a4e'], [0, -0.05, 0, 0.87, 0.2, 0.87, '#ffe060'], [0.2, 0.42, 0, 0.18, 0.18, 0.18, BR], [-0.2, 0.42, 0, 0.18, 0.18, 0.18, BR]] },
  repair: { base: [[0, -0.1, 0, 0.7, 0.62, 0.7, '#e8e2d0'], [0, 0.0, 0.36, 0.4, 0.13, 0.04, RD], [0, 0.0, 0.36, 0.13, 0.4, 0.04, RD]], spin: [[0, 0.38, 0, 0.3, 0.3, 0.3, ST], [0.3, 0.42, 0, 0.6, 0.1, 0.1, BR]] },
  shield: { base: [[0, -0.34, 0, 0.8, 0.3, 0.8, '#33508a']], spin: [[0, 0.18, 0, 0.5, 0.5, 0.5, '#6fc0ff', 0.78], [0, 0.18, 0, 0.8, 0.08, 0.8, '#cfeaff']] },
  magnet: { base: [[0, -0.34, 0, 0.6, 0.3, 0.6, S2]], spin: [[0, -0.06, 0, 0.7, 0.2, 0.24, RD], [0.26, 0.2, 0, 0.2, 0.4, 0.24, RD], [-0.26, 0.2, 0, 0.2, 0.4, 0.24, RD], [0.26, 0.46, 0, 0.2, 0.16, 0.24, '#fff'], [-0.26, 0.46, 0, 0.2, 0.16, 0.24, '#fff']] },
  hover: { base: [[0, 0.4, 0, 0.6, 0.2, 0.6, S2], [0, 0.26, 0, 0.98, 0.14, 0.98, DK], [0.43, 0.14, 0.43, 0.12, 0.2, 0.12, BR], [-0.43, 0.14, 0.43, 0.12, 0.2, 0.12, BR], [0.43, 0.14, -0.43, 0.12, 0.2, 0.12, BR], [-0.43, 0.14, -0.43, 0.12, 0.2, 0.12, BR]], ball: ['#6a6478', '#ffe9b8', 0.47] },
  laser: { base: [[0, -0.34, 0, 0.7, 0.3, 0.7, S2]], top: [[0, 0.04, -0.05, 0.4, 0.4, 0.7, '#e8ecf4'], [0, 0.04, 0.5, 0.14, 0.14, 0.6, DK], [0, 0.04, 0.82, 0.24, 0.24, 0.1, '#ff4a6a'], [0.24, 0.04, -0.05, 0.1, 0.24, 0.5, '#ff4a6a'], [-0.24, 0.04, -0.05, 0.1, 0.24, 0.5, '#ff4a6a']] },
  mortar: { base: [[0, -0.3, 0, 0.98, 0.38, 0.98, S2]], top: [[0, 0.16, 0.05, 0.62, 0.7, 0.62, '#4d5644'], [0, 0.52, 0.14, 0.76, 0.16, 0.76, '#333b2c'], [0, 0.61, 0.14, 0.46, 0.04, 0.46, '#111']] },
  rail: { base: [[0, -0.34, 0, 0.8, 0.3, 0.8, '#33508a']], top: [[0, 0, -0.2, 0.5, 0.4, 0.5, S2], [0.16, 0.06, 0.45, 0.1, 0.24, 1.4, '#cfd6e6'], [-0.16, 0.06, 0.45, 0.1, 0.24, 1.4, '#cfd6e6'], [0, 0.06, 0.4, 0.14, 0.1, 1.2, '#6fe0ff']] },
  poison: { base: [[0, -0.34, 0, 0.7, 0.3, 0.7, S2]], top: [[0, 0.06, -0.12, 0.56, 0.6, 0.5, '#7ac040'], [0, 0.4, -0.12, 0.3, 0.12, 0.3, DK], [0, 0.04, 0.36, 0.2, 0.2, 0.6, DK], [0, 0.04, 0.68, 0.32, 0.32, 0.12, '#b8f060']] },
  gravity: { base: [[0, -0.32, 0, 0.86, 0.34, 0.86, '#33283f'], [0, 0.18, 0, 0.44, 0.44, 0.44, '#140c20']], spin: ring(0.44, 0.18, 0.2, 0.12, '#b070ff', 8) },
  drone: { base: [[0, -0.24, 0, 0.94, 0.5, 0.94, '#5a6472'], [0, 0.04, 0, 0.7, 0.06, 0.7, '#ffd040'], [0, 0.2, 0, 0.3, 0.16, 0.3, '#e8ecf4'], [0, 0.2, 0.17, 0.12, 0.08, 0.04, '#ff4a4a']], spin: [[0, 0.34, 0, 0.8, 0.04, 0.12, DK], [0, 0.34, 0, 0.12, 0.04, 0.8, DK]] },
  lens: { base: [[0, -0.34, 0, 0.7, 0.3, 0.7, S2]], spin: [[0, 0.16, 0, 0.42, 0.7, 0.42, '#ff8ac0', 0.78], [0, 0.16, 0, 0.3, 0.9, 0.3, '#ffd0e8']] },
  plate: { base: [[0, 0, 0, 0.9, 0.9, 0.9, '#5a6b46'], [0.24, 0.24, 0, 0.42, 0.42, 1, '#7c8f60'], [-0.24, -0.24, 0, 0.42, 0.42, 1, '#7c8f60'], [0, 0.24, 0.24, 1, 0.42, 0.42, '#7c8f60'], [0, -0.24, -0.24, 1, 0.42, 0.42, '#7c8f60']] },
  vamp: { base: [[0, -0.3, 0, 0.8, 0.38, 0.8, '#3a1a28'], [0, 0.14, 0, 0.44, 0.5, 0.44, '#d8304a'], [0, 0.44, 0, 0.6, 0.12, 0.6, '#3a1a28'], [0.3, 0.12, 0.3, 0.1, 0.6, 0.1, BR], [-0.3, 0.12, 0.3, 0.1, 0.6, 0.1, BR], [0.3, 0.12, -0.3, 0.1, 0.6, 0.1, BR], [-0.3, 0.12, -0.3, 0.1, 0.6, 0.1, BR]] },
  layer: { base: [[0, 0, 0.1, 0.84, 0.8, 0.7, '#4d5644'], [0, -0.16, -0.38, 0.6, 0.4, 0.3, DK], [0, -0.16, -0.5, 0.36, 0.16, 0.16, '#e03a2a'], [0, 0.44, 0.1, 0.4, 0.1, 0.4, '#ffd040']] },
  mint: { base: [[0, -0.2, 0, 0.86, 0.5, 0.86, W2], [0.3, 0.2, 0, 0.12, 0.6, 0.2, S2], [-0.3, 0.2, 0, 0.12, 0.6, 0.2, S2], [0, 0.46, 0, 0.72, 0.12, 0.3, S2]], spin: [[0, 0.24, 0, 0.36, 0.36, 0.1, '#ffd440']] },
  heart: { base: [[0, -0.3, 0, 0.84, 0.36, 0.84, '#4a3a5c'], [0.15, 0.3, 0, 0.3, 0.26, 0.26, '#7ff0ff'], [-0.15, 0.3, 0, 0.3, 0.26, 0.26, '#7ff0ff'], [0, 0.14, 0, 0.44, 0.22, 0.26, '#7ff0ff'], [0, -0.02, 0, 0.2, 0.2, 0.26, '#7ff0ff']] },
};
export function merge(L) {
  const g = new THREE.BufferGeometry(); let n = 0, k = 0; for (const q of L) { n += q.attributes.position.count; k += q.index.count; }
  for (const a of ['position', 'normal', 'color']) { const F = new Float32Array(n * 3); let o = 0; for (const q of L) { F.set(q.attributes[a].array, o); o += q.attributes[a].array.length; } g.setAttribute(a, new THREE.BufferAttribute(F, 3)); }
  const I = new Uint32Array(k); let o = 0, b = 0; for (const q of L) { for (const i of q.index.array) I[o++] = i + b; b += q.attributes.position.count; } g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}

// [도형, x, y, z] 목록을 한 덩어리로 굽는다. 부품마다 따로 그리던 것을 한 번에 그려 휴대폰의 그리기 횟수를 줄인다
export function bake(L) {
  let n = 0, k = 0; for (const [q] of L) { n += q.attributes.position.count; k += q.index.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), I = new Uint32Array(k); let b = 0, o = 0;
  for (const [q, x, y, z] of L) {
    const A = q.attributes, p = A.position.array, m = A.position.count, at = b * 3; N.set(A.normal.array, at); C.set(A.color.array, at);
    for (let i = 0; i < m * 3; i += 3) { P[at + i] = p[i] + x; P[at + i + 1] = p[i + 1] + y; P[at + i + 2] = p[i + 2] + z; }
    for (const i of q.index.array) I[o++] = i + b; b += m;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
// 먼 몬스터: 가장 큰 상자 몇 개만 남긴다
export const simple = (L, n = 4) => [...L].sort((a, b) => b[3] * b[4] * b[5] - a[3] * a[4] * a[5]).slice(0, n);

// 본체 판
export function bodyGeo(cells, color) {
  const L = [], has = new Set(cells.map((c) => c.join())); for (const [i, j] of cells) {
    L.push([i, 0, j, 1, 0.62, 1, '#4b5162'], [i, 0.34, j, 0.98, 0.12, 0.98, '#6b7488'], [i, 0.41, j, 0.86, 0.06, 0.86, (i + j) & 1 ? '#7d879c' : '#8a94a8']);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has.has(`${i + a},${j + b}`)) L.push([i + a * 0.5, 0, j + b * 0.5, a ? 0.08 : 1.06, 0.2, b ? 0.08 : 1.06, color]);
  }
  return mesh(L);
}
// 어느 쪽으로든 구르는 공 바퀴. 줄무늬가 있어 구르는 것이 보인다
function ball(dark, light, r) {
  const g = new THREE.SphereGeometry(r, 16, 12), P = g.attributes.position.array, N = P.length / 3, C = new Float32Array(N * 3), a = new THREE.Color(dark), b = new THREE.Color(light);
  for (let i = 0; i < N; i++) { const x = Math.abs(P[i * 3]) / r, y = Math.abs(P[i * 3 + 1]) / r, z = Math.abs(P[i * 3 + 2]) / r, c = Math.min(x, y, z) < 0.12 ? b : a; C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.deleteAttribute('uv'); return g;
}
// 상자 모델도 차지한 칸 밖으로 나가지 않게 가로·앞뒤를 줄인다. 도는 부분은 한 바퀴 돌아도 칸 안이어야 한다
// 벽을 뺀 부품은 칸보다 조금 작게 그려 부품 사이에 틈을 둔다
const GAP = 0.42;
const clampBox = (L, turns, k) => {
  const [hx, hz] = k === 'core' ? [0.9, 0.9] : [GAP, GAP]; let m = 1; if (PARTS[k].type === 'lift') return L;
  for (const [x, , z, w, , d, , r = 0] of L) { const s = Math.abs(Math.sin(r)), c = Math.abs(Math.cos(r)), a = Math.abs(x) + (w * c + d * s) / 2, b = Math.abs(z) + (w * s + d * c) / 2; m = Math.max(m, turns ? Math.hypot(a, b) / hx : Math.max(a / hx, b / hz)); }
  return m > 1 ? L.map(([x, y, z, w, h, d, ...q]) => [x / m, y, z / m, w / m, h, d / m, ...q]) : L;
};
// 선원실은 배의 단계(evo = shipStage)마다 모습이 다르다(PART_MODEL.core.by). 갑판에서 꼭대기까지의 높이
export const coreTall = (evo) => 0.5 + Math.max(...(PART_MODEL.core.by?.[evo] || PART_MODEL.core.base).map((b) => b[1] + b[4] / 2));
const cache = new Map(), mat = new THREE.MeshLambertMaterial({ vertexColors: true });
// 무기는 arms.js 의 둥근 모델을, 나머지 부품은 PART_MODEL 의 블록 모델을 쓴다
export const hasSlot = (k, slot) => (ARMS[k] ? !!ARMS[k][slot] : !!PART_MODEL[k][slot]?.length), topMat = (k) => (ARMS[k] ? armMat : mat);
export const partMat = mat, hotMat = mat.clone();   // hotMat: 곧 부서질 부품. 렌더러가 매 프레임 붉은빛을 바꾼다
export function geo(k, slot, lv = 1, evo = 0, mx = '') {
  const h = `${k}/${slot}/${lv}/${evo}/${mx}`; if (cache.has(h)) return cache.get(h);
  let g; const M = PART_MODEL[k], arm = ARMS[k];
  if (slot === 'ball') g = ball(...M.ball);
  else {
    let L = arm ? [] : k === 'wall' ? wall(mx || 'rl', lv) : clampBox((slot === 'base' && M.by?.[evo]) || M[slot] || [], slot === 'spin' || slot === 'top', k); const w = arm && footStep(k, lv) ? 1.74 : GAP * 2, u = w / 2 - 0.07;
    if (slot === 'base' && lv > 1 && !arm && k !== 'wall') { const c = lvColor(k, lv); L = [...L, ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([p, q]) => [p * u, -0.44, q * u, 0.14, 0.14, 0.14, c]), [0, -0.45, 0, w, 0.1, w, c]]; }
    const a = arm && armGeo(k, slot, lv, mx); g = a ? (L.length ? merge([a, mesh(L)]) : a) : mesh(L);
  }
  cache.set(h, g); if (cache.size > 900) { const [o] = cache.keys(); cache.delete(o); }   // 쓰고 있을 수 있어 해제는 맡겨 둔다
  return g;
}

const F = (x, y, z, w, h, d, c) => [x, y, z, w, h, d, c];
export const MOB_MODEL = {
  slime: [F(0, 0.4, 0, 1.1, 0.8, 1.1, '#4fb0ea'), F(0, 0.86, 0, 0.8, 0.2, 0.8, '#7fd0ff'), F(0.24, 0.5, 0.56, 0.16, 0.24, 0.05, '#152040'), F(-0.24, 0.5, 0.56, 0.16, 0.24, 0.05, '#152040')],
  goblin: [F(0, 0.5, 0, 0.6, 0.6, 0.44, '#7a4a28'), F(0, 1.05, 0, 0.66, 0.54, 0.56, '#7fb040'), F(0.5, 1.12, 0, 0.42, 0.16, 0.12, '#6a9834'), F(-0.5, 1.12, 0, 0.42, 0.16, 0.12, '#6a9834'), F(0, 1.36, 0, 0.7, 0.14, 0.6, '#b0392c'), F(0.16, 1.08, 0.29, 0.12, 0.14, 0.03, '#ffe040'), F(-0.16, 1.08, 0.29, 0.12, 0.14, 0.03, '#ffe040'), F(0.17, 0.12, 0, 0.2, 0.26, 0.26, '#4a2c18'), F(-0.17, 0.12, 0, 0.2, 0.26, 0.26, '#4a2c18'), F(0.44, 0.6, 0.3, 0.1, 0.1, 0.8, '#cfd6e0')],
  wolf: [F(0, 0.72, -0.1, 0.5, 0.5, 1.2, '#7f889a'), F(0, 0.98, 0.62, 0.46, 0.44, 0.5, '#98a2b4'), F(0, 0.88, 0.96, 0.24, 0.2, 0.3, '#5a6272'), F(0.16, 1.28, 0.55, 0.12, 0.2, 0.12, '#5a6272'), F(-0.16, 1.28, 0.55, 0.12, 0.2, 0.12, '#5a6272'), F(0.18, 0.24, 0.35, 0.14, 0.5, 0.14, '#5a6272'), F(-0.18, 0.24, 0.35, 0.14, 0.5, 0.14, '#5a6272'), F(0.18, 0.24, -0.55, 0.14, 0.5, 0.14, '#5a6272'), F(-0.18, 0.24, -0.55, 0.14, 0.5, 0.14, '#5a6272'), F(0, 0.95, -0.85, 0.14, 0.14, 0.5, '#98a2b4'), F(0.14, 1.04, 0.88, 0.08, 0.08, 0.03, '#ff5040'), F(-0.14, 1.04, 0.88, 0.08, 0.08, 0.03, '#ff5040')],
  skeleton: [F(0, 0.62, 0, 0.5, 0.5, 0.26, '#ded8c4'), F(0, 0.62, 0.02, 0.54, 0.08, 0.28, '#8a8474'), F(0, 1.14, 0, 0.52, 0.48, 0.48, '#f2ecd8'), F(0.13, 1.14, 0.25, 0.14, 0.14, 0.03, '#201018'), F(-0.13, 1.14, 0.25, 0.14, 0.14, 0.03, '#201018'), F(0.14, 0.2, 0, 0.12, 0.42, 0.14, '#ded8c4'), F(-0.14, 0.2, 0, 0.12, 0.42, 0.14, '#ded8c4'), F(0.4, 0.8, 0.3, 0.08, 1.1, 0.1, '#8a5528')],
  orc: [F(0, 0.8, 0, 1.2, 0.9, 0.8, '#5f4632'), F(0, 1.55, 0.08, 0.8, 0.66, 0.7, '#4f8a56'), F(0.18, 1.32, 0.46, 0.1, 0.22, 0.08, '#fff'), F(-0.18, 1.32, 0.46, 0.1, 0.22, 0.08, '#fff'), F(0.18, 1.62, 0.44, 0.13, 0.12, 0.03, '#ffd040'), F(-0.18, 1.62, 0.44, 0.13, 0.12, 0.03, '#ffd040'), F(0.76, 1, 0.1, 0.34, 0.8, 0.4, '#4f8a56'), F(-0.76, 1, 0.1, 0.34, 0.8, 0.4, '#4f8a56'), F(0.3, 0.2, 0, 0.36, 0.4, 0.44, '#33251c'), F(-0.3, 0.2, 0, 0.36, 0.4, 0.44, '#33251c'), F(0.8, 1.0, 0.7, 0.16, 0.16, 1.2, '#6b4424'), F(0.8, 1.1, 1.2, 0.2, 0.7, 0.4, '#c5ccd8')],
  imp: [F(0, 0.3, 0, 0.54, 0.56, 0.4, '#c0392c'), F(0, 0.8, 0, 0.56, 0.5, 0.5, '#e05038'), F(0.2, 1.14, 0, 0.12, 0.28, 0.12, '#3a1a20'), F(-0.2, 1.14, 0, 0.12, 0.28, 0.12, '#3a1a20'), F(0.62, 0.55, -0.1, 0.8, 0.5, 0.06, '#7a2030'), F(-0.62, 0.55, -0.1, 0.8, 0.5, 0.06, '#7a2030'), F(0.13, 0.84, 0.26, 0.13, 0.12, 0.03, '#ffe860'), F(-0.13, 0.84, 0.26, 0.13, 0.12, 0.03, '#ffe860')],
  ogre: [F(0, 1.7, 0, 2.6, 2, 1.8, '#8a5a78'), F(0, 0.95, 0, 2.7, 0.5, 1.9, '#5a3a2a'), F(0, 3.2, 0.25, 1.5, 1.2, 1.3, '#a06c8c'), F(0.36, 3.35, 0.93, 0.24, 0.2, 0.05, '#ffe040'), F(-0.36, 3.35, 0.93, 0.24, 0.2, 0.05, '#ffe040'), F(0.4, 2.75, 0.95, 0.2, 0.4, 0.14, '#fff'), F(-0.4, 2.75, 0.95, 0.2, 0.4, 0.14, '#fff'), F(1.65, 1.9, 0.2, 0.75, 1.9, 0.8, '#8a5a78'), F(-1.65, 1.9, 0.2, 0.75, 1.9, 0.8, '#8a5a78'), F(0.65, 0.35, 0, 0.8, 0.75, 0.9, '#6a4460'), F(-0.65, 0.35, 0, 0.8, 0.75, 0.9, '#6a4460'), F(1.7, 1.4, 1.5, 0.5, 0.5, 2.6, '#6b4424')],
  king: [F(0, 2.8, 0, 3.8, 3.2, 2.4, '#3a2f4c'), F(0, 2.8, 0.05, 1.6, 3.2, 2.5, '#6a2fa0'), F(0, 5.3, 0.3, 2, 1.8, 1.8, '#e6dfca'), F(0.5, 5.4, 1.22, 0.4, 0.4, 0.05, '#ff3050'), F(-0.5, 5.4, 1.22, 0.4, 0.4, 0.05, '#ff3050'), F(0, 6.35, 0.3, 2.3, 0.4, 2.1, '#ffc83a'), F(0.9, 6.8, 1.1, 0.4, 0.7, 0.4, '#ffc83a'), F(-0.9, 6.8, 1.1, 0.4, 0.7, 0.4, '#ffc83a'), F(0, 6.95, 1.15, 0.5, 1, 0.4, '#ffe27a'), F(0.9, 6.8, -0.5, 0.4, 0.7, 0.4, '#ffc83a'), F(-0.9, 6.8, -0.5, 0.4, 0.7, 0.4, '#ffc83a'), F(2.4, 3.2, 0.3, 1.1, 2.8, 1.2, '#4c3f62'), F(-2.4, 3.2, 0.3, 1.1, 2.8, 1.2, '#4c3f62'), F(1, 0.6, 0, 1.1, 1.3, 1.3, '#2a2238'), F(-1, 0.6, 0, 1.1, 1.3, 1.3, '#2a2238'), F(2.5, 3, 2.6, 0.5, 0.9, 5, '#cfd6e6'), F(0, 3, -1.4, 3.4, 4.2, 0.2, '#a02838')],
};
const grow = (L, k, c) => L.map((b) => [b[0] * k, b[1] * k, b[2] * k, b[3] * k, b[4] * k, b[5] * k, c?.[b[6]] || b[6]]);
MOB_MODEL.gslime = [...grow(MOB_MODEL.slime, 3.6, { '#4fb0ea': '#58b868', '#7fd0ff': '#8ae08a' }), F(0, 3.7, 0, 1.8, 0.4, 1.8, '#ffc83a'), F(0.7, 4.1, 0.7, 0.35, 0.6, 0.35, '#ffe27a'), F(-0.7, 4.1, 0.7, 0.35, 0.6, 0.35, '#ffe27a'), F(0.7, 4.1, -0.7, 0.35, 0.6, 0.35, '#ffe27a'), F(-0.7, 4.1, -0.7, 0.35, 0.6, 0.35, '#ffe27a')];
MOB_MODEL.lich = [...grow(MOB_MODEL.skeleton, 2.7), F(0, 1.3, -0.1, 1.9, 2.6, 0.9, '#4a2a6a'), F(0, 4, 0, 1.7, 0.4, 1.6, '#4a2a6a'), F(1.08, 4, 0.8, 0.7, 0.7, 0.7, '#7affc0')];
MOB_MODEL.king = MOB_MODEL.king;
// 맵 요소
export const OBJ_MODEL = {
  mid: [F(0, 0.9, 0, 2, 1.7, 2, '#a8743e'), F(0, 1.85, 0, 1.2, 0.4, 1.2, '#8a5a2c'), F(0, 2.2, 0, 1.7, 0.5, 1.7, '#a8743e'), F(0, 1.95, 0, 1.35, 0.16, 1.35, '#e0c070'), F(0, 0.9, 1.02, 0.9, 0.8, 0.06, '#5fb0ff')],
  boss: [F(0, 1.4, 0, 3.2, 2.7, 3.2, '#5a2a4a'), F(0, 2.95, 0, 1.9, 0.6, 1.9, '#40203a'), F(0, 3.5, 0, 2.7, 0.8, 2.7, '#5a2a4a'), F(0, 3.05, 0, 2.1, 0.22, 2.1, '#ffc040'), F(0, 1.6, 1.63, 1.5, 1.3, 0.08, '#f2ecd8'), F(0.36, 1.75, 1.7, 0.36, 0.36, 0.06, '#201018'), F(-0.36, 1.75, 1.7, 0.36, 0.36, 0.06, '#201018'), F(0, 1.15, 1.7, 0.7, 0.16, 0.06, '#201018')],
  mine: [F(0, 0.16, 0, 1.3, 0.3, 1.3, '#3a3f4a'), F(0, 0.16, 0, 1.3, 0.3, 1.3, '#3a3f4a', 0.78), F(0, 0.4, 0, 0.6, 0.24, 0.6, '#e03a2a'), F(0.6, 0.3, 0, 0.2, 0.2, 0.2, '#ffd040'), F(-0.6, 0.3, 0, 0.2, 0.2, 0.2, '#ffd040')],
  lava: [F(0, 0.1, 0, 0.1, 0.1, 0.1, '#ff6a20')],
  tower: [F(0, 0.3, 0, 2, 0.6, 2, '#5a5468'), F(0, 2, 0, 0.7, 3.2, 0.7, '#7d6a94'), F(0, 1.4, 0, 1.2, 0.3, 1.2, BR), F(0, 2.4, 0, 1.2, 0.3, 1.2, BR), F(0, 4, 0, 1.2, 1, 1.2, '#8ae4ff')],
  safe: [F(0, 0.5, 0, 0.3, 1, 0.3, DK), F(0, 1.2, 0, 0.8, 0.5, 0.8, '#6fffb0')],
  turret: [F(0, 0.4, 0, 1.3, 0.8, 1.3, S2), F(0, 1.2, 0, 0.9, 0.7, 1, '#4f7a52'), F(0.2, 1.25, 0.9, 0.18, 0.18, 1.2, DK), F(-0.2, 1.25, 0.9, 0.18, 0.18, 1.2, DK)],
};
export const ITEM_MODEL = {
  safe: OBJ_MODEL.safe.concat([F(0, 0.1, 0, 1.4, 0.2, 1.4, S2)]), mine: OBJ_MODEL.mine, turret: OBJ_MODEL.turret, bundle: grow(OBJ_MODEL.boss, 0.45),
  lava: [F(0, 0.5, 0, 0.8, 0.8, 0.8, '#ff6a20'), F(0, 0.36, 0, 0.84, 0.3, 0.84, '#ffc040'), F(0, 1, 0, 0.36, 0.4, 0.36, '#d8dde6'), F(0, 1.24, 0, 0.46, 0.16, 0.46, W2)],
  repair: [F(0, 0.5, 0, 1.3, 0.8, 0.8, '#d8452f'), F(0, 1.05, 0, 0.7, 0.14, 0.2, DK), F(0, 0.55, 0.42, 0.6, 0.18, 0.05, '#fff'), F(0, 0.55, 0.42, 0.18, 0.6, 0.05, '#fff')],
};
export const DROP_MODEL = {
  coin: [F(0, 0.38, 0, 0.56, 0.56, 0.14, '#ffd440'), F(0, 0.38, 0, 0.3, 0.3, 0.18, '#c8901c')], big: [F(0, 0.45, 0, 0.8, 0.8, 0.2, '#ffd440'), F(0, 0.45, 0, 0.44, 0.44, 0.26, '#c8901c'), F(0, 0.12, 0.3, 0.6, 0.14, 0.6, '#ffd440')],
  part: [F(0, 0.5, 0, 0.8, 0.8, 0.8, '#b0793c'), F(0, 0.5, 0, 0.84, 0.18, 0.84, '#5fb0ff')], heal: [F(0, 0.5, 0, 0.8, 0.7, 0.8, '#f4efe0'), F(0, 0.88, 0, 0.5, 0.06, 0.16, RD), F(0, 0.88, 0, 0.16, 0.06, 0.5, RD)],
  magnet: [F(0, 0.3, 0, 0.8, 0.24, 0.3, RD), F(0.3, 0.6, 0, 0.22, 0.5, 0.3, RD), F(-0.3, 0.6, 0, 0.22, 0.5, 0.3, RD), F(0.3, 0.95, 0, 0.22, 0.2, 0.3, '#fff'), F(-0.3, 0.95, 0, 0.22, 0.2, 0.3, '#fff')],
  bomb: [F(0, 0.5, 0, 0.8, 0.8, 0.8, '#2c2a34'), F(0, 1, 0, 0.2, 0.3, 0.2, '#ff9a30')], item: [F(0, 0.5, 0, 0.8, 0.8, 0.8, '#2f9a8a'), F(0, 0.95, 0, 0.4, 0.2, 0.4, '#e8e2d0'), F(0, 0.5, 0, 0.84, 0.2, 0.84, '#ffe070')],
  box: [F(0, 0.55, 0, 1.1, 1.1, 1.1, '#d8433a'), F(0, 0.55, 0, 1.14, 1.14, 0.26, '#ffe070'), F(0, 0.55, 0, 0.26, 1.14, 1.14, '#ffe070'), F(0, 1.2, 0, 0.6, 0.24, 0.3, '#ffe070')],
  ibox: [F(0, 0.55, 0, 1.1, 1.1, 1.1, '#2f8fd0'), F(0, 0.55, 0, 1.14, 1.14, 0.26, '#f4efe0'), F(0, 0.55, 0, 0.26, 1.14, 1.14, '#f4efe0'), F(0, 1.2, 0, 0.6, 0.24, 0.3, '#f4efe0')],
  hibox: [F(0, 0.5, 0, 1.3, 0.8, 0.9, '#1f8a7a'), F(0, 0.95, 0, 1.36, 0.24, 0.96, '#14584e'), F(0, 0.7, 0.46, 0.3, 0.36, 0.1, '#f4efe0'), F(0.5, 0.6, 0, 0.14, 1, 1, '#c5ccd8'), F(-0.5, 0.6, 0, 0.14, 1, 1, '#c5ccd8')],
  hbox: [F(0, 0.5, 0, 1.3, 0.8, 0.9, '#7a3fc0'), F(0, 0.95, 0, 1.36, 0.24, 0.96, '#54288a'), F(0, 0.7, 0.46, 0.3, 0.36, 0.1, '#ffe070'), F(0.5, 0.6, 0, 0.14, 1, 1, BR), F(-0.5, 0.6, 0, 0.14, 1, 1, BR)],
};

// 카드·보관함에 쓰는 부품 그림
let studio = null;
function shoot(g) {
  if (!studio) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(112, 112, false); const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, 0.1, 20); c.position.set(2.7, 2.3, 3.5); c.lookAt(0, 0.02, 0.1);
    s.add(new THREE.HemisphereLight('#fff', '#8a7090', 2.2)); const d = new THREE.DirectionalLight('#fff', 2.2); d.position.set(3, 5, 2); s.add(d); studio = { r, s, c };
  }
  studio.s.add(g); studio.r.render(studio.s, studio.c); const u = studio.r.domElement.toDataURL(); studio.s.remove(g); return u;
}
function figure(k, lv = 1, mx = '') {
  const evo = k === 'core' ? shipStage(lv) : 0; if (k === 'core') lv = 1;                         // 선원실의 lv 는 배 레벨
  const g = new THREE.Group(); for (const q of ['base', 'top', 'spin', 'ball']) if (q === 'ball' ? PART_MODEL[k].ball : hasSlot(k, q)) g.add(new THREE.Mesh(geo(k, q, lv, evo, mx), q === 'top' || q === 'spin' ? topMat(k) : mat));
  const b = new THREE.Box3().setFromObject(g), z = b.getSize(new THREE.Vector3()), c0 = b.getCenter(new THREE.Vector3()), f = (ARMS[k] ? 1.5 : 1.35) / Math.max(z.z, z.x, z.y); g.scale.setScalar(f); g.position.copy(c0).multiplyScalar(-f); return g;
}
export function thumbs(keys, items = []) {
  const out = {}; for (const k of keys) out[k] = shoot(figure(k));
  for (const k of items) { const g = new THREE.Mesh(mesh(ITEM_MODEL[k] || DROP_MODEL[k]), mat); g.scale.setScalar(0.85); g.position.y = -0.5; const u = shoot(g); out[k in out ? `i_${k}` : k] = out[`i_${k}`] = u; }
  return out;
}
// 등급과 조합이 있는 무기 그림. 한 번 그린 것은 다시 쓴다
const pics = new Map();
export function thumb(k, lv, mx = '') { const h = `${k}:${lv}:${mx}`; let u = pics.get(h); if (!u) { if (pics.size > 300) pics.clear(); pics.set(h, (u = shoot(figure(k, lv, mx)))); } return u; }
