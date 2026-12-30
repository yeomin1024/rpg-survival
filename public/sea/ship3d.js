// VERSION: v8.2.0 — 2026-12-30 — 배 모델(신규): 갑판 칸을 감싸는 곡면 선체, 레벨 단계별 모양 6가지
// 좌표는 부품 칸과 같다(칸 가운데가 정수, 갑판 윗면 y = 0.5, 앞이 +z). 화면 전용이며 규칙에는 영향이 없다.
import * as THREE from '../vendor/three.module.min.js';

const D = 0.5, GOLD = '#e0ae45', CREAM = '#f4ead0', IRON = '#2b323b', GLOW = '#ffe08a', tint = new THREE.Color();
// 면을 모아 도형 하나로 만든다. 면마다 법선이 하나라 블록 모델과 같은 각진 느낌이 난다
class Build {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; }
  quad(a, b, c, d, col, out, two) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], X = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let n = X(u, w); const m = X(w, v); n = [n[0] + m[0], n[1] + m[1], n[2] + m[2]]; const l = Math.hypot(...n); if (l < 1e-7) return; n = n.map((q) => q / l); const flip = out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0; if (flip) n = n.map((q) => -q);
    this.face([a, b, c, d], n, col, flip); if (two) this.face([a, b, c, d], n.map((q) => -q), col, !flip);
  }
  face(L, n, col, flip) { const o = this.P.length / 3; tint.set(col); if (col === GLOW) tint.multiplyScalar(2.6); for (const p of L) { this.P.push(...p); this.N.push(...n); this.C.push(tint.r, tint.g, tint.b); } this.I.push(...(flip ? [o, o + 2, o + 1, o, o + 3, o + 2] : [o, o + 1, o + 2, o, o + 2, o + 3])); }
  box(x, y, z, w, h, d, col, top = 1) {                                 // top: 윗면을 아랫면의 몇 배로 좁힐지
    const a = w / 2, b = h / 2, c = d / 2, p = (i, j, k) => [x + i * a * (j > 0 ? top : 1), y + j * b, z + k * c * (j > 0 ? top : 1)];
    for (const [i, j, k, A, B, G, H] of [[1, 0, 0, [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [-1, 0, 0, [-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]], [0, 1, 0, [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], [0, -1, 0, [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], [0, 0, 1, [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [0, 0, -1, [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]]]) this.quad(p(...A), p(...B), p(...G), p(...H), col, [i, j, k]);
  }
  // 두 점을 잇는 각재. 끝으로 갈수록 t 배로 가늘어진다
  beam(a, b, r, col, t = 1) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), u = d.clone().cross(s), p = (o, i, j, k) => [o[0] + (s.x * i + u.x * j) * k, o[1] + (s.y * i + u.y * j) * k, o[2] + (s.z * i + u.z * j) * k], Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [e, f] = Q[i], [g, h] = Q[(i + 1) % 4], m = [(e + g) / 2, (f + h) / 2]; this.quad(p(a, e, f, r), p(a, g, h, r), p(b, g, h, r * t), p(b, e, f, r * t), col, [s.x * m[0] + u.x * m[1], s.y * m[0] + u.y * m[1], s.z * m[0] + u.z * m[1]]); }
  }
  geo() { const g = new THREE.BufferGeometry(), A = (n, L) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(L), 3)); A('position', this.P); A('normal', this.N); A('color', this.C); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.I), 1)); return g; }
}

// 단계별 모양. fb 물 위 뱃전 높이, dr 잠긴 깊이, st 고물 길이, bw 뱃머리 길이, rl 난간, rb·rs 앞뒤로 치솟는 높이, ch 선미루 높이, m 돛대 높이
const SPEC = [
  { fb: 0.85, dr: 0.7, st: 0.8, bw: 1.2, rl: 0.2, rb: 0.45, rs: 0.12, ch: 0, m: 0, bul: '#a8743e', band: '#96632f', low: '#7a4a26', foul: '#4a2c16', trim: '#6b4423', deck: ['#d2a468', '#c4955a'] },
  { fb: 1.05, dr: 0.9, st: 1.2, bw: 1.8, rl: 0.26, rb: 0.75, rs: 0.35, ch: 0, m: 3.4, bul: '#b07a42', band: '#8a5a30', low: '#74441f', foul: '#35564c', trim: '#f0e2c0', deck: ['#d8ac70', '#c99c62'] },
  { fb: 1.3, dr: 1.1, st: 1.8, bw: 2.4, rl: 0.32, rb: 0.95, rs: 0.6, ch: 0.8, m: 4.7, bul: '#8f5629', band: '#ecdcb4', low: '#6b3d1e', foul: '#7a2f26', trim: GOLD, deck: ['#d8ac70', '#c99c62'] },
  { fb: 1.65, dr: 1.35, st: 2.4, bw: 3.0, rl: 0.38, rb: 1.2, rs: 0.9, ch: 1.4, m: 5.9, bul: '#5f3418', band: '#1f2630', low: '#70401f', foul: '#8a2f26', trim: GOLD, deck: ['#cfa066', '#bd8d52'] },
  { fb: 2.0, dr: 1.6, st: 3.1, bw: 3.7, rl: 0.44, rb: 1.5, rs: 1.2, ch: 2.1, m: 7.1, bul: '#8a2a24', band: '#2c1712', low: '#6a2c1c', foul: '#1f4a4a', trim: '#f0bf4a', deck: ['#c8965c', '#b5834a'] },
  { fb: 2.45, dr: 1.9, st: 3.9, bw: 4.6, rl: 0.5, rb: 1.9, rs: 1.6, ch: 2.9, m: 8.4, bul: '#1f3160', band: '#0f1730', low: '#33214a', foul: '#8f2620', trim: '#ffd052', deck: ['#c08a52', '#a87440'] },
];
const T0 = 0.42, shape = (t) => (t <= 0 ? 0.84 : t >= 1 ? 0 : t < T0 ? 1 - 0.16 * ((T0 - t) / T0) ** 2 : 1 - ((t - T0) / (1 - T0)) ** 2.4);
const cache = new Map();

// 갑판 칸을 모두 품는 가장 날씬한 선체 치수. 모양은 언제나 좌우 대칭이다
export function lines(cells, stage) {
  const S = SPEC[stage], x1 = Math.max(...cells.map((c) => Math.abs(c[0]))), z0 = Math.min(...cells.map((c) => c[1])), z1 = Math.max(...cells.map((c) => c[1])), zs = z0 - 0.5 - S.st; let best = null, bs = 1e9;
  for (let e = 0; e <= 5; e += 0.2) for (let w = 0.12; w <= 0.95; w += 0.06) {
    const zb = z1 + 0.5 + S.bw + e, B = x1 + 0.5 + w, at = (z) => B * shape((z - zs) / (zb - zs)); if (e + w * 4 >= bs) break;
    if (cells.every(([x, z]) => Math.min(at(z - 0.5), at(z + 0.5)) >= Math.abs(x) + 0.55)) { bs = e + w * 4; best = { B, zs, zb }; }
  }
  best ||= { B: x1 + 1.5, zs, zb: z1 + 6 + S.bw }; const { B, zb } = best;
  return { ...best, S, stage, z0, z1, wl: D - S.fb, fb: S.fb, dr: S.dr, hl: (zb - zs) / 2, mid: (zs + zb) / 2, at: (z) => B * shape((z - zs) / (zb - zs)) };
}

export function ship(cells, color, stage) {
  const h = `${cells.length}/${color}/${stage}`; if (cache.has(h)) return cache.get(h);
  const L = lines(cells, stage), { B, zs, zb, S, wl, z0, z1 } = L, g = new Build(), N = 26, bw = zb - z1 - 0.5, st = S.st, smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rail = (t) => S.rl + S.rb * smooth(0.66, 1, t) ** 1.5 + S.rs * (1 - smooth(0, 0.24, t));
  // 뱃전 단면: [높이, 폭 배율, 앞이 짧아지는 길이, 뒤가 짧아지는 길이, 아래 띠의 색]
  const J = [[(t) => D + rail(t), 1.05, 0, 0, S.bul], [() => D - 0.02, 1.03, 0.1 * bw, 0, color], [() => D - 0.02 - S.fb * 0.14, 1.05, 0.14 * bw, 0.02 * st, S.band], [() => D - S.fb * 0.62, 1.02, 0.28 * bw, 0.08 * st, S.low], [() => wl - 0.04, 0.95, 0.44 * bw, 0.16 * st, S.foul], [() => wl - S.dr * 0.55, 0.72, 0.68 * bw, 0.4 * st, S.foul], [() => wl - S.dr, 0.12, 0.95 * bw, 0.62 * st, S.foul]];
  const pt = (j, i, s) => { const [y, f, a, b] = J[j], t = i / N, u = zs + b, v = zb - a; return [s * B * shape(t) * f, y(t), u + (v - u) * t]; };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
    for (let j = 0; j < J.length - 1; j++) g.quad(pt(j, i, s), pt(j, i + 1, s), pt(j + 1, i + 1, s), pt(j + 1, i, s), J[j][4], [s, -0.1, 0.4]);
    const a = pt(0, i, s), b = pt(0, i + 1, s), inn = (p) => [Math.sign(p[0] || s) * Math.max(0, Math.abs(p[0]) - 0.16), p[1], p[2]], c = inn(a), d = inn(b);
    g.quad([a[0] * 1.02, a[1], a[2]], [b[0] * 1.02, b[1], b[2]], d, c, S.trim, [0, 1, 0]); g.quad(c, d, [d[0], D, d[2]], [c[0], D, c[2]], S.low, [-s, 0, 0]);
  }
  for (let j = 0; j < J.length - 1; j++) g.quad(pt(j, 0, -1), pt(j, 0, 1), pt(j + 1, 0, 1), pt(j + 1, 0, -1), J[j][4], [0, 0, -1]);   // 고물 판
  g.beam([0, wl - S.dr, zs + st * 0.7], [0, wl - S.dr, zb - bw * 0.95], 0.1, S.foul); g.beam([0, wl + 0.1, zs - 0.12], [0, wl - S.dr, zs + st * 0.3], 0.13, '#3a2412');   // 용골과 키
  // 갑판 널
  const M = 34, q = 0.42, dz = (zb - zs - 0.1) / M; for (let i = 0; i < M; i++) { const a = zs + 0.05 + dz * i, b = a + dz, wa = L.at(a) * 1.0, wb = L.at(b) * 1.0; for (let k = -Math.ceil(B / q); k < B / q; k++) { const x0 = k * q, x1 = x0 + q - 0.025, c = (v, w) => Math.max(-w, Math.min(w, v)); g.quad([c(x0, wa), D, a], [c(x1, wa), D, a], [c(x1, wb), D, b], [c(x0, wb), D, b], S.deck[(k + ((i / 5) | 0)) & 1], [0, 1, 0]); } }
  g.quad([-B * 0.9, D - 0.02, zs + 0.1], [B * 0.9, D - 0.02, zs + 0.1], [B * 0.9, D - 0.02, z1 + 0.5], [-B * 0.9, D - 0.02, z1 + 0.5], S.low, [0, 1, 0]);
  // 포문: 단계가 오르면 한 줄에서 두 줄로
  if (stage >= 3) for (const y of stage >= 5 ? [D - S.fb * 0.27, D - S.fb * 0.5] : [D - S.fb * 0.38]) for (let z = z0; z <= z1 - 1; z += 1.15) for (const s of [-1, 1]) { const x = s * (L.at(z) * 1.04); g.box(x, y, z, 0.12, 0.42, 0.5, S.trim); g.box(x + s * 0.05, y, z, 0.1, 0.28, 0.36, '#0c0f14'); g.box(x + s * 0.22, y, z, 0.44, 0.17, 0.17, IRON); }
  // 선미루: 창, 난간, 등불
  if (S.ch) {
    const w = L.at(zs + 0.2) * 2 - 0.36, d = st - 0.3, zc = zs + 0.12 + d / 2, tiers = stage >= 4 ? [[S.ch * 0.56, 1, zc], [S.ch * 0.44, 0.62, zs + 0.12 + d * 0.31]] : [[S.ch, 1, zc]]; let y = D, back = zs - 0.02;
    tiers.forEach(([ch, k, z], n) => {
      const dd = d * k, ww = w - n * 0.24; g.box(0, y + ch / 2, z, ww, ch, dd, n ? S.band : S.bul); g.box(0, y + ch + 0.05, z, ww + 0.26, 0.1, dd + 0.26, S.trim); g.box(0, y + ch + 0.11, z, ww + 0.02, 0.04, dd, S.deck[0]);
      const c = Math.max(2, Math.round(ww / 0.8)), wy = y + ch * 0.52, wh = Math.min(0.62, ch * 0.5); for (let i = 0; i < c; i++) { const x = (i - (c - 1) / 2) * (ww / c); g.box(x, wy, back + 0.1, 0.46, wh + 0.14, 0.12, S.trim); g.box(x, wy, back + 0.05, 0.32, wh, 0.12, GLOW); g.box(x, wy, back + 0.02, 0.04, wh, 0.1, S.trim); }
      for (const s of [-1, 1]) for (let i = 0; i < Math.floor(dd / 0.95); i++) { const zz = z - dd / 2 + 0.55 + i * 0.95; g.box(s * ww / 2, wy, zz, 0.08, wh * 0.9, 0.42, S.trim); g.box(s * (ww / 2 + 0.02), wy, zz, 0.08, wh * 0.7, 0.28, GLOW); }
      y += ch; const top = y + 0.1; for (const s of [-1, 1]) { g.box(s * (ww / 2), top + 0.4, z, 0.08, 0.08, dd, S.trim); for (let i = 0; i <= 4; i++) g.box(s * (ww / 2), top + 0.2, z - dd / 2 + (dd * i) / 4, 0.09, 0.42, 0.09, S.trim); } g.box(0, top + 0.4, z - dd / 2, ww, 0.08, 0.08, S.trim); for (let i = 1; i < 6; i++) g.box((i / 6 - 0.5) * ww, top + 0.2, z - dd / 2, 0.09, 0.42, 0.09, S.trim);
    });
    const lamps = stage >= 5 ? [-1, 0, 1] : stage >= 3 ? [-1, 1] : [0]; for (const s of lamps) { const x = s * w * 0.42, yy = y + 0.5 + (s ? 0 : 0.35); g.beam([x, y, zs + 0.1], [x, yy + 0.2, zs - 0.2], 0.05, S.trim); g.box(x, yy + 0.42, zs - 0.24, 0.32, 0.42, 0.32, GLOW); g.box(x, yy + 0.7, zs - 0.24, 0.42, 0.14, 0.42, S.trim, 0.3); g.box(x, yy + 0.2, zs - 0.24, 0.38, 0.07, 0.38, S.trim); }
    if (stage >= 4) { g.box(0, D - S.fb * 0.3, zs - 0.02, w * 0.92, 0.12, 0.14, S.trim); g.box(0, D - S.fb * 0.62, zs + 0.12, w * 0.8, 0.12, 0.14, S.trim); for (const s of [-1, 1]) { g.box(s * w * 0.5, D + 0.1, zs + 0.02, 0.24, S.fb * 0.9, 0.24, S.trim, 0.6); } g.box(0, D - S.fb * 0.12, zs - 0.06, 0.6, 0.5, 0.14, S.trim); g.box(0, D - S.fb * 0.12, zs - 0.12, 0.34, 0.3, 0.1, color); }
  } else { g.beam([0, D + 0.05, zs + 0.15], [0, D + 0.55, zs + 0.75], 0.05, '#5a3819'); g.box(0, D + 0.2, zs + 0.45, L.at(zs + 0.4) * 1.5, 0.12, 0.34, S.trim); }
  // 뱃머리: 제1사장과 선수상
  const by = D + S.rl + S.rb; g.beam([0, D + 0.25, zb - bw * 0.55], [0, by + 0.35 + stage * 0.16, zb + 0.7 + stage * 0.5], 0.09 + stage * 0.022, '#7a4a26', 0.55);
  if (stage === 1 || stage === 2) { g.box(0, by - 0.05, zb + 0.02, 0.24, 0.4, 0.26, S.trim); g.box(0, by + 0.22, zb + 0.08, 0.32, 0.26, 0.34, S.trim); }
  if (stage === 3 || stage === 4) { const k = stage - 2, y = D + S.rb * 0.45, z = zb - 0.12; g.box(0, y, z, 0.5 + k * 0.1, 0.7, 0.5, S.trim); g.box(0, y + 0.5, z + 0.24, 0.72 + k * 0.1, 0.66, 0.42, '#c98f2e'); g.box(0, y + 0.5, z + 0.44, 0.46, 0.46, 0.4, S.trim); g.box(0, y + 0.38, z + 0.7, 0.28, 0.24, 0.2, '#fff0c0'); for (const s of [-1, 1]) { g.box(s * 0.13, y + 0.6, z + 0.65, 0.08, 0.1, 0.04, '#5a1010'); g.box(s * 0.24, y + 0.88, z + 0.3, 0.16, 0.2, 0.14, S.trim); if (k > 1) { g.beam([s * 0.3, y + 0.1, z], [s * 1.25, y + 0.75, z - 1.1], 0.16, S.trim, 0.4); g.beam([s * 0.3, y - 0.1, z - 0.1], [s * 1.2, y + 0.35, z - 1.4], 0.13, '#c98f2e', 0.4); } } }
  if (stage === 5) {                                                      // 황금 용머리
    const N0 = [[0, D - 0.3, zb - 0.9], [0, D + 0.5, zb - 0.15], [0, D + 1.5, zb + 0.3], [0, D + 2.5, zb + 0.45], [0, D + 3.2, zb + 0.95]]; for (let i = 0; i < 4; i++) { g.beam(N0[i], N0[i + 1], 0.46 - i * 0.05, S.trim, 0.9); g.box(0, N0[i + 1][1] + 0.1, N0[i + 1][2] - 0.42, 0.12, 0.42, 0.34, color, 0.3); }
    const [, y, z] = N0[4]; g.box(0, y + 0.08, z + 0.2, 0.86, 0.66, 0.9, S.trim); g.box(0, y + 0.02, z + 0.92, 0.58, 0.34, 0.8, S.trim); g.box(0, y - 0.32, z + 0.8, 0.5, 0.16, 0.8, '#c98f2e'); g.box(0, y - 0.19, z + 0.85, 0.42, 0.12, 0.7, '#c02a20'); for (const s of [-1, 1]) { g.box(s * 0.44, y + 0.2, z + 0.42, 0.06, 0.2, 0.24, '#ff3a20'); g.beam([s * 0.28, y + 0.36, z], [s * 0.6, y + 1.05, z - 0.85], 0.1, '#fff0c8', 0.2); g.box(s * 0.2, y - 0.13, z + 1.24, 0.07, 0.16, 0.07, '#fff'); g.beam([s * 0.36, D + 0.7, zb - 0.6], [s * 1.9, D + 1.6, zb - 2.2], 0.2, S.trim, 0.3); g.beam([s * 0.36, D + 0.4, zb - 0.7], [s * 1.8, D + 0.9, zb - 2.6], 0.16, '#c98f2e', 0.3); }
  }
  for (const s of stage >= 2 ? [-1, 1] : []) { const z = z1 + 0.5 + bw * 0.3, x = s * (L.at(z) + 0.14); g.box(x, D - S.fb * 0.3, z, 0.12, 0.8, 0.14, IRON); g.box(x, D - S.fb * 0.3 - 0.38, z, 0.12, 0.14, 0.6, IRON); }   // 닻

  // 돛과 돛대: 갑판 칸을 막지 않게 뱃머리와 선미루에만 세운다. 정비 중에는 숨긴다
  const r = new Build(), flag = (x, y, z, w, hh, k = 1) => { for (let i = 0; i < 5; i++) { const f = (u) => [x + Math.sin(u * 5) * 0.12 * u, 0, z - u * w], a = f(i / 5), b = f((i + 1) / 5), cut = (u) => hh * (k === 1 ? 1 : 1 - u * 0.85); r.quad([a[0], y + cut(i / 5) / 2, a[2]], [b[0], y + cut((i + 1) / 5) / 2, b[2]], [b[0], y - cut((i + 1) / 5) / 2, b[2]], [a[0], y - cut(i / 5) / 2, a[2]], i === 2 && k === 1 ? CREAM : color, null, true); } };
  const sail = (z, y0, y1, w0, w1, bulge, mark) => {
    const n = 6, m = 4, p = (i, j) => { const u = i / n, v = j / m, w = w0 + (w1 - w0) * v; return [(u - 0.5) * w, y0 + (y1 - y0) * v + 0.1 * Math.sin(u * Math.PI) * (1 - v), z + bulge * Math.sin(u * Math.PI) * (0.35 + 0.65 * Math.sin((0.15 + v * 0.75) * Math.PI))]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) r.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), mark && (i === 1 || i === 4) ? color : CREAM, null, true);
    r.beam([-w1 / 2 - 0.2, y1 + 0.05, z - 0.02], [w1 / 2 + 0.2, y1 + 0.05, z - 0.02], 0.07, '#6b4423'); r.beam([-w0 / 2 - 0.15, y0 - 0.04, z], [w0 / 2 + 0.15, y0 - 0.04, z], 0.06, '#6b4423');
  };
  if (S.m) {
    const z = z1 + 0.5 + bw * 0.34, top = D + S.m, W0 = Math.min(B * 1.9, 2.4 + stage * 0.75), n = stage >= 5 ? 3 : stage >= 3 ? 2 : 1, y0 = D + 1.25 + stage * 0.12, span = (top - 0.5 - y0) / n; r.beam([0, D, z], [0, top, z], 0.13 + stage * 0.02, '#6b4423', 0.55);
    for (let i = 0; i < n; i++) sail(z + 0.16, y0 + span * i + 0.08, y0 + span * (i + 1) - 0.12, W0 * (1 - i * 0.2), W0 * (0.9 - i * 0.2), 0.5 + stage * 0.09, stage >= 2);
    flag(0, top + 0.12, z, 1.3 + stage * 0.2, 0.42, 2); const tip = [0, by + 0.35 + stage * 0.16, zb + 0.6 + stage * 0.45]; r.beam([0, top - 0.2, z], tip, 0.025, '#d8c8a0'); for (const s of [-1, 1]) r.beam([0, top - 0.5, z], [s * L.at(z) * 0.98, D + 0.4, z - 0.8], 0.025, '#d8c8a0');
    if (stage >= 2) r.quad([0, top - 0.8, z + 0.3], [0, y0 + 0.2, z + 0.5], [0, by + 0.6, zb + 0.4], [0, by + 0.6, zb + 0.4], CREAM, null, true);   // 삼각돛
    if (stage >= 4) { g.box(0, top - 1, z, 0.9, 0.36, 0.9, '#6b4423', 1.2); }
  }
  if (stage >= 3) {                                                       // 뒷돛대: 뒤에서 보는 내 시야를 가리지 않게 돛은 말아 둔다
    const z = zs + st * 0.62, y = D + S.ch * (stage >= 4 ? 0.56 : 1), top = D + S.ch + S.m * 0.86; r.beam([0, y, z], [0, top, z], 0.06 + stage * 0.012, '#6b4423', 0.6);
    for (let i = 0; i < stage - 2; i++) { const yy = top - 0.4 - i * 0.95, w = B * (0.62 + i * 0.16); r.beam([-w, yy, z - 0.12], [w, yy, z - 0.12], 0.06, '#6b4423'); for (let k = -2; k <= 2; k++) r.box((k * w) / 2.9, yy - 0.15, z - 0.12, w / 3.1, 0.24, 0.26, k & 1 ? color : CREAM); } flag(0, top + 0.1, z, 1.1, 0.34, 2);
  }
  { const y = D + S.ch + S.rl + S.rs * 0.6, z = zs + 0.15, H = 1.5 + stage * 0.42; r.beam([0, D + S.ch, z], [0, y + H, z - 0.35], 0.06, S.trim, 0.7); flag(0, y + H - 0.5, z - 0.35, 1.1 + stage * 0.32, 0.7 + stage * 0.16); }
  if (stage >= 4) for (const s of [-1, 1]) { const z = zs + st * 0.72, x = s * L.at(z) * 0.86, y = D + S.ch * 0.56; r.beam([x, y, z], [x, y + 2.6, z], 0.06, S.trim); flag(x, y + 2.3, z, 1.2, 0.5, 2); }
  const o = { ...L, geo: g.geo(), rig: r.geo() }; cache.set(h, o); return o;
}

// 갑판 밑 부력통은 뱃전에 매달고, 충각은 뱃머리 곡면에 붙인다. 규칙의 칸과 보이는 자리를 잇는다
export function spot(L, type, x, y, z) {
  if (type === 'lift') { const s = x ? Math.sign(x) : (z & 1 ? 1 : -1), n = x ? Math.abs(x) - 1 : 3, w = L.at(z); return [s * (Math.max(w, Math.abs(x) * 0.6) * (1 - n * 0.09) + 0.2), L.wl + 0.12 - n * 0.5, z]; }
  if (type === 'ram') { let q = L.zb - (L.zb - L.z1) * 0.3; while (q > z - 0.4 && L.at(q) < Math.abs(x) * 0.95 + 0.12) q -= 0.1; return [x, L.wl + 0.28, q + 0.25]; }
  return [x, y, z];
}
