// VERSION: v10.0.0 — 2026-12-31 — 특성 9종의 장식(KIT), 변형하면 두 특성의 장식과 떠오르는 관(crown), 1~20레벨 크기(roomOf)
// 좌표는 부품 칸과 같다(칸 가운데 0, 앞이 +z). base 고정, top 조준, spin 계속 회전, tip 포구 자리.
import * as THREE from '../vendor/three.module.min.js';
import { PARTS, EL, RULES, subOf, trN, formOf, footStep } from '../shared/data.js';

const TAU = Math.PI * 2, V = (a) => new THREE.Vector3(...a), col = new THREE.Color();
export const armMat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#5c656f', shininess: 48 });
const IRON = '#363d47', IRON2 = '#565f6c', DARK = '#1c2026', STEEL = '#aab4c0', EDGE = '#eaf0f6', BRASS = '#d9a441', BRASS2 = '#a8742a', WOOD = '#9a6334', WOOD2 = '#6e4322', RED = '#c8402c', COPPER = '#c0703a';

class Arm {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; }
  // glow 가 1보다 크면 스스로 빛나는 것처럼 밝다. 아래를 보는 면은 조금 어둡게 칠해 입체감을 준다
  v(p, n, c, glow = 1) { col.set(c); const k = glow > 1 ? glow : 0.8 + 0.2 * (n[1] * 0.5 + 0.5); this.P.push(...p); this.N.push(...n); this.C.push(col.r * k, col.g * k, col.b * k); return this.P.length / 3 - 1; }
  put(g, c, m, glow) { if (m) g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, o = this.P.length / 3; for (let i = 0; i < P.count; i++) this.v([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], c, glow); if (g.index) for (const i of g.index.array) this.I.push(i + o); else for (let i = 0; i < P.count; i++) this.I.push(i + o); g.dispose(); return this; }
  // 두 점을 잇는 둥근 막대. r0 → r1 로 굵기가 변한다
  rod(a, b, r0, r1, c, n = 10, cap = 3, glow) {
    const A = V(a), B = V(b), d = B.clone().sub(A), L = d.length(); if (L < 1e-5) return this; d.divideScalar(L); const s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), u = d.clone().cross(s), k = (r0 - r1) / L, q = Math.hypot(1, k), o = this.P.length / 3;
    for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, x = Math.cos(t), y = Math.sin(t), e = [s.x * x + u.x * y, s.y * x + u.y * y, s.z * x + u.z * y], m = [(e[0] + d.x * k) / q, (e[1] + d.y * k) / q, (e[2] + d.z * k) / q]; this.v([A.x + e[0] * r0, A.y + e[1] * r0, A.z + e[2] * r0], m, c, glow); this.v([B.x + e[0] * r1, B.y + e[1] * r1, B.z + e[2] * r1], m, c, glow); if (i < n) { const j = o + i * 2; this.I.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); } }
    for (const [f, Q, r, w] of [[1, A, r0, -1], [2, B, r1, 1]]) if (cap & f && r > 0.005) { const m = [d.x * w, d.y * w, d.z * w], j = this.v([Q.x, Q.y, Q.z], m, c, glow); for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, x = Math.cos(t) * r, y = Math.sin(t) * r; this.v([Q.x + s.x * x + u.x * y, Q.y + s.y * x + u.y * y, Q.z + s.z * x + u.z * y], m, c, glow); if (i < n) this.I.push(...(w > 0 ? [j, j + 1 + i, j + 2 + i] : [j, j + 2 + i, j + 1 + i])); } }
    return this;
  }
  // z축 포신: [z, 반지름, 색] 을 차례로 잇는다
  tube(x, y, L, n = 14) { for (let i = 0; i < L.length - 1; i++) this.rod([x, y, L[i][0]], [x, y, L[i + 1][0]], L[i][1], L[i + 1][1], L[i][2], n, (i ? 0 : 1) | (i === L.length - 2 ? 2 : 0)); return this; }
  bore(x, y, z, r) { return this.rod([x, y, z - 0.01], [x, y, z + 0.006], r, r, '#08090b', 12, 2); }
  // 모서리를 깎은 상자. ry·rx 는 회전
  box(x, y, z, w, h, d, c, e = 0.05, ry = 0, rx = 0, glow) {
    const H = [w / 2, h / 2, d / 2], b = Math.min(e, ...H.map((q) => q * 0.8)), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z), face = (L, n) => { const N = V(n).transformDirection(M), o = L.map((p) => { const q = V(p).applyMatrix4(M); return this.v([q.x, q.y, q.z], [N.x, N.y, N.z], c, glow); }), [p, q, r] = L.map(V), f = q.clone().sub(p).cross(r.clone().sub(p)).dot(V(n)) < 0; for (let i = 1; i < o.length - 1; i++) this.I.push(...(f ? [o[0], o[i + 1], o[i]] : [o[0], o[i], o[i + 1]])); };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const i = (a + 1) % 3, j = (a + 2) % 3, n = [0, 0, 0]; n[a] = s; face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const o = [0, 0, 0]; o[a] = s * H[a]; o[i] = p * (H[i] - b); o[j] = q * (H[j] - b); return o; }), n);
      for (const t of [-1, 1]) { const m = [0, 0, 0]; m[a] = s; m[i] = t; const E = (k, big) => { const o = [0, 0, 0]; o[a] = s * (big ? H[a] : H[a] - b); o[i] = t * (big ? H[i] - b : H[i]); o[j] = k * (H[j] - b); return o; }; face([E(-1, 1), E(1, 1), E(1, 0), E(-1, 0)], m); } }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const S = [i, j, k]; face([0, 1, 2].map((a) => H.map((q, t) => S[t] * (t === a ? q : q - b))), S); }
    return this;
  }
  ball(x, y, z, r, c, sy = 1, glow, n = 12) { return this.put(new THREE.SphereGeometry(r, n, Math.max(6, n - 4)), c, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z), glow); }
  // 고리. ax: 구멍이 뚫린 방향
  ring(x, y, z, R, r, c, ax = 'z', glow, n = 16) { const m = new THREE.Matrix4(); if (ax === 'y') m.makeRotationX(Math.PI / 2); else if (ax === 'x') m.makeRotationY(Math.PI / 2); return this.put(new THREE.TorusGeometry(R, r, 6, n), c, m.setPosition(x, y, z), glow); }
  // 외곽선 [가로, 앞뒤] 을 두께 t 의 날로 만든다. m: 놓을 자리
  plate(L, t, c, m = new THREE.Matrix4(), bev = 0.03) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(L.map(([x, y]) => new THREE.Vector2(x, y))), { depth: t, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -t / 2); g.rotateX(Math.PI / 2); return this.put(g, c, m); }
  crystal(x, y, z, r, h, c, glow, tilt = [0, 0]) { const d = V([Math.sin(tilt[0]), 1, Math.sin(tilt[1])]).normalize(), p = (k) => [x + d.x * k, y + d.y * k, z + d.z * k]; this.rod(p(0), p(h * 0.65), r * 0.75, r, c, 6, 1, glow); return this.rod(p(h * 0.65), p(h), r, 0.004, c, 6, 0, glow * 1.15); }
  geo() { const g = new THREE.BufferGeometry(); for (const [n, L] of [['position', this.P], ['normal', this.N], ['color', this.C]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(L), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.I), 1)); return g; }
}
const at = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z), turn = (n, f) => { for (let i = 0; i < n; i++) f((i / n) * TAU, i); };
// 회전 받침
const mount = (c = IRON2, r = 0.42) => (a) => { a.rod([0, -0.49, 0], [0, -0.34, 0], r + 0.05, r, IRON, 14, 2); a.rod([0, -0.34, 0], [0, -0.2, 0], r * 0.86, r * 0.7, c, 14, 2); turn(6, (t) => a.ball(Math.sin(t) * r * 0.93, -0.33, Math.cos(t) * r * 0.93, 0.035, BRASS, 1, 1, 6)); };
const wood = (a) => { a.box(0, -0.38, 0, 0.9, 0.24, 0.9, WOOD2, 0.06); a.rod([0, -0.26, 0], [0, -0.18, 0], 0.36, 0.34, BRASS2, 14, 2); };
const gear = (r0, r1, n) => Array.from({ length: n * 3 }, (_, i) => { const t = ((Math.floor(i / 3) + [0, 0.32, 0.72][i % 3]) / n) * TAU, r = [r0, r1, r0 * 1.04][i % 3]; return [Math.sin(t) * r, Math.cos(t) * r]; });
const chain = (a, p, q, n, c) => { const A = V(p), B = V(q), d = B.clone().sub(A); for (let i = 0; i < n; i++) { const m = A.clone().addScaledVector(d, (i + 0.5) / n), g = new THREE.TorusGeometry(d.length() / n * 0.62, 0.032, 5, 8), Q = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), i & 1 ? Math.PI / 2 : 0))); a.put(g, c, Q.setPosition(m.x, m.y, m.z)); } };
const anchor = (a, m, s = 1) => { const b = new Arm(), z = (k) => k * s; b.rod([0, 0, 0], [0, 0, z(1.25)], z(0.085), z(0.11), IRON2, 8); b.ring(0, 0, z(-0.1), z(0.13), z(0.04), STEEL, 'y'); b.rod([z(-0.38), 0, z(0.18)], [z(0.38), 0, z(0.18)], z(0.06), z(0.06), WOOD2, 8); for (const q of [-1, 1]) { const L = [[0, 1.3], [0.24, 1.24], [0.46, 1.08], [0.6, 0.84]].map(([x, y]) => [q * z(x), 0, z(y)]); for (let i = 0; i < 3; i++) b.rod(L[i], L[i + 1], z(0.13 - i * 0.02), z(0.11 - i * 0.02), IRON2, 8, i ? 2 : 3); b.plate([[-0.16, -0.12], [0.16, -0.12], [0, 0.3]].map(([x, y]) => [x * s, y * s]), z(0.05), STEEL, at(q * z(0.6), 0, z(0.8), q * -0.35 + Math.PI * 0.94)); } a.put(b.geo(), '#fff', m); const C = b.C, o = a.C.length - C.length; for (let i = 0; i < C.length; i++) a.C[o + i] = C[i]; };

// ── 모든 판이 함께 쓰는 무기
const COMMON = {
  mg: { tip: [0, 0.14, 1.12], base: mount(), top(a) {
    a.box(0, 0.12, -0.12, 0.4, 0.4, 0.62, BRASS, 0.07); a.box(0, 0.35, -0.12, 0.22, 0.1, 0.4, BRASS2, 0.03); turn(6, (t) => a.rod([Math.sin(t) * 0.115, 0.14 + Math.cos(t) * 0.115, 0.15], [Math.sin(t) * 0.115, 0.14 + Math.cos(t) * 0.115, 1.1], 0.05, 0.045, IRON, 7, 2));
    for (const z of [0.3, 0.66, 1.0]) a.ring(0, 0.14, z, 0.17, 0.035, z === 0.66 ? IRON2 : BRASS); a.rod([0.2, 0.08, -0.1], [0.5, 0.08, -0.1], 0.22, 0.22, RED, 14); a.ring(0.5, 0.08, -0.1, 0.2, 0.03, BRASS, 'x'); a.rod([-0.2, 0.12, -0.22], [-0.38, 0.12, -0.22], 0.04, 0.04, IRON2, 6); a.rod([-0.36, 0.12, -0.22], [-0.36, -0.08, -0.32], 0.035, 0.035, IRON2, 6); a.ball(-0.42, -0.08, -0.32, 0.06, WOOD); a.plate([[-0.46, -0.24], [0.46, -0.24], [0.4, 0.28], [-0.4, 0.28]], 0.04, IRON2, at(0, 0.18, 0.24, 0, -Math.PI / 2)); } },
  cannon: { tip: [0, 0.2, 1.34], base: (a) => { a.rod([0, -0.49, 0], [0, -0.42, 0], 0.5, 0.48, IRON, 16, 2); a.ring(0, -0.42, 0, 0.44, 0.03, BRASS, 'y'); }, top(a) {
    for (const s of [-1, 1]) { a.box(s * 0.3, -0.12, 0.05, 0.13, 0.42, 0.98, WOOD, 0.05); a.box(s * 0.3, -0.02, 0.05, 0.15, 0.07, 1.0, IRON2, 0.02); for (const z of [-0.3, 0.38]) { a.rod([s * 0.36, -0.28, z], [s * 0.5, -0.28, z], 0.17, 0.17, WOOD2, 12); a.rod([s * 0.5, -0.28, z], [s * 0.53, -0.28, z], 0.06, 0.05, BRASS, 8); } } a.box(0, -0.2, -0.28, 0.5, 0.1, 0.3, WOOD2, 0.03);
    a.tube(0, 0.18, [[-0.6, 0.05, BRASS], [-0.52, 0.09, IRON], [-0.46, 0.22, IRON], [-0.38, 0.3, BRASS], [-0.3, 0.31, IRON], [0.12, 0.28, BRASS], [0.22, 0.28, IRON], [0.72, 0.22, BRASS], [0.79, 0.22, IRON], [1.08, 0.2, IRON2], [1.18, 0.28, IRON2], [1.31, 0.26, IRON]], 18); a.ball(0, 0.18, -0.64, 0.08, BRASS); a.bore(0, 0.18, 1.31, 0.17); a.rod([-0.38, 0.14, 0.12], [0.38, 0.14, 0.12], 0.08, 0.08, IRON2, 8); } },
  ballista: { tip: [0, 0.2, 1.2], base: wood, top(a) {
    a.box(0, 0.04, 0.1, 0.24, 0.18, 1.5, WOOD, 0.05); a.box(0, 0.05, 0.72, 0.36, 0.26, 0.2, IRON2, 0.05); a.box(0, 0.14, 0.05, 0.08, 0.05, 1.3, BRASS, 0.01);
    for (const s of [-1, 1]) { const L = [[0.12, 0.72], [0.4, 0.78], [0.68, 0.7], [0.9, 0.5], [1.0, 0.24]].map(([x, z]) => [s * x, 0.08, z]); for (let i = 0; i < 4; i++) { a.rod(L[i], L[i + 1], 0.085 - i * 0.014, 0.071 - i * 0.014, i & 1 ? '#2f7a52' : '#3f9a68', 8); a.ball(...L[i + 1], 0.07 - i * 0.012, BRASS, 1, 1, 6); } a.rod(L[4], [0, 0.13, -0.42], 0.014, 0.014, '#f4ead0', 5); }
    a.rod([0, 0.2, -0.42], [0, 0.2, 0.95], 0.035, 0.035, WOOD2, 7); a.rod([0, 0.2, 0.95], [0, 0.2, 1.05], 0.09, 0.08, STEEL, 6); a.rod([0, 0.2, 1.05], [0, 0.2, 1.36], 0.1, 0.004, EDGE, 4); a.rod([-0.2, 0.0, -0.5], [0.2, 0.0, -0.5], 0.09, 0.09, WOOD2, 10); for (const s of [-1, 1]) a.rod([s * 0.22, -0.14, -0.5], [s * 0.22, 0.14, -0.5], 0.03, 0.03, IRON2, 6); } },
  tesla: { tip: [0, 0.82, 0], base(a) {
    a.rod([0, -0.49, 0], [0, -0.3, 0], 0.48, 0.38, WOOD2, 8, 2); a.ring(0, -0.3, 0, 0.36, 0.045, BRASS, 'y'); a.rod([0, -0.3, 0], [0, 0.6, 0], 0.13, 0.09, IRON2, 10, 2); for (let i = 0; i < 6; i++) a.ring(0, -0.18 + i * 0.12, 0, 0.3 - i * 0.028, 0.045, i & 1 ? COPPER : '#e0905a', 'y');
    a.ring(0, 0.62, 0, 0.22, 0.07, BRASS, 'y'); a.ball(0, 0.8, 0, 0.21, '#7fd0ff', 1, 1.7, 14); turn(3, (t) => { const x = Math.sin(t), z = Math.cos(t); a.rod([x * 0.4, -0.3, z * 0.4], [x * 0.36, 0.45, z * 0.36], 0.035, 0.025, BRASS, 6); a.ball(x * 0.36, 0.47, z * 0.36, 0.055, '#c8f0ff', 1, 1.6, 6); }); } },
  missile: { tip: [0, 0.3, 0.66], base: mount('#4a5a3c', 0.44), top(a) {
    a.box(0, 0.22, -0.02, 0.92, 0.62, 0.82, '#5a6b46', 0.07); a.box(0, 0.22, 0.36, 0.98, 0.68, 0.1, '#3c482f', 0.03); a.box(0, 0.22, -0.34, 0.98, 0.68, 0.1, '#3c482f', 0.03); a.box(0, 0.56, 0, 0.3, 0.06, 0.6, BRASS, 0.02);
    for (const x of [-0.29, 0, 0.29]) for (const y of [0.07, 0.36]) { a.rod([x, y, 0.38], [x, y, 0.45], 0.135, 0.135, IRON, 10, 2); a.rod([x, y, 0.43], [x, y, 0.5], 0.09, 0.09, EDGE, 8, 0); a.rod([x, y, 0.5], [x, y, 0.68], 0.09, 0.01, RED, 8, 0); } for (const s of [-1, 1]) a.rod([s * 0.46, 0.05, 0], [s * 0.54, 0.05, 0], 0.12, 0.12, IRON2, 10); } },
  laser: { tip: [0, 0.12, 1.02], base: mount('#8a94a8'), top(a) { a.tube(0, 0.12, [[-0.5, 0.16, '#c8d0dc'], [-0.42, 0.27, '#eef2f8'], [0.1, 0.27, RED], [0.18, 0.27, '#eef2f8'], [0.4, 0.13, IRON], [0.86, 0.11, BRASS], [1.0, 0.18, IRON]], 16); a.ball(0, 0.12, 0.98, 0.14, '#ff5a7a', 1, 1.8); for (const z of [0.5, 0.62, 0.74]) a.ring(0, 0.12, z, 0.16, 0.025, '#ff5a7a', 'z', 1.5); for (const s of [-1, 1]) a.box(s * 0.31, 0.12, -0.12, 0.08, 0.26, 0.5, RED, 0.03); } },
  mortar: { tip: [0, 0.94, 0.5], base: (a) => { a.box(0, -0.38, 0, 0.98, 0.22, 0.98, IRON2, 0.07); turn(4, (t) => a.ball(Math.sin(t + 0.78) * 0.56, -0.27, Math.cos(t + 0.78) * 0.56, 0.06, BRASS, 1, 1, 6)); }, top(a) {
    const p = (k) => [0, -0.06 + k * 0.88, -0.14 + k * 0.56]; a.rod(p(0), p(0.12), 0.24, 0.38, IRON, 16); a.rod(p(0.12), p(0.4), 0.38, 0.36, '#4d5644', 16, 0); a.rod(p(0.4), p(0.48), 0.4, 0.4, BRASS, 16); a.rod(p(0.48), p(0.92), 0.35, 0.33, '#4d5644', 16, 0); a.rod(p(0.92), p(1.1), 0.41, 0.42, IRON, 16); a.rod(p(1.09), p(1.11), 0.29, 0.29, '#08090b', 14); for (const s of [-1, 1]) { a.box(s * 0.42, 0.0, 0.02, 0.12, 0.62, 0.56, IRON2, 0.05); a.rod([s * 0.34, 0.2, 0.05], [s * 0.52, 0.2, 0.05], 0.12, 0.12, BRASS, 10); } } },
  rail: { tip: [0, 0.14, 1.5], base: mount('#33508a', 0.44), top(a) {
    a.box(0, 0.12, -0.28, 0.54, 0.46, 0.62, '#3c4a68', 0.09); a.box(0, 0.38, -0.28, 0.3, 0.12, 0.44, '#6fe0ff', 0.04, 0, 0, 1.5); for (const s of [-1, 1]) { a.box(s * 0.17, 0.14, 0.72, 0.11, 0.26, 1.54, '#d6deec', 0.04); a.box(s * 0.24, 0.14, 0.6, 0.05, 0.12, 1.2, '#3c4a68', 0.02); a.rod([s * 0.32, 0.1, -0.5], [s * 0.32, 0.1, -0.06], 0.09, 0.09, COPPER, 9); } for (const z of [0.16, 0.5, 0.84, 1.18]) { a.box(0, 0.14, z, 0.6, 0.4, 0.09, IRON, 0.04); a.box(0, 0.36, z, 0.2, 0.05, 0.1, '#6fe0ff', 0.01, 0, 0, 1.6); } a.rod([0, 0.14, 0], [0, 0.14, 1.44], 0.05, 0.05, '#8af0ff', 6, 3, 2); } },
  poison: { tip: [0, 0.12, 1.0], base: mount('#4a5a3c'), top(a) { a.ball(0, 0.18, -0.2, 0.34, '#86d43a', 0.96, 1.25, 16); a.ring(0, 0.18, -0.2, 0.345, 0.03, BRASS, 'y'); a.ring(0, 0.18, -0.2, 0.345, 0.03, BRASS, 'x'); a.rod([0, 0.48, -0.2], [0, 0.62, -0.2], 0.12, 0.09, BRASS, 10); a.ball(0, 0.66, -0.2, 0.07, RED); a.tube(0, 0.12, [[0.1, 0.12, BRASS], [0.2, 0.09, IRON], [0.72, 0.08, BRASS], [0.8, 0.1, BRASS2], [1.0, 0.2, IRON]], 12); a.bore(0, 0.12, 1.0, 0.16); a.rod([0.16, 0.02, 0.02], [0.05, 0.02, 0.4], 0.03, 0.03, '#b8f060', 6, 3, 1.3); } },
  gravity: { tip: [0, 0.3, 0], base(a) { a.rod([0, -0.49, 0], [0, -0.3, 0], 0.46, 0.34, '#33283f', 10, 2); turn(4, (t) => { const x = Math.sin(t), z = Math.cos(t); a.rod([x * 0.32, -0.3, z * 0.32], [x * 0.5, 0.1, z * 0.5], 0.05, 0.04, BRASS2, 6); a.rod([x * 0.5, 0.1, z * 0.5], [x * 0.36, 0.42, z * 0.36], 0.04, 0.02, BRASS, 6); }); a.ball(0, 0.22, 0, 0.23, '#140a24', 1, 1, 14); }, spin(a) { a.ring(0, 0.22, 0, 0.33, 0.03, '#b070ff', 'y', 1.6, 20); a.ring(0, 0.22, 0, 0.38, 0.022, '#e0c0ff', 'x', 1.3, 20); a.ring(0, 0.22, 0, 0.43, 0.022, '#8a5ae0', 'z', 1.3, 20); } },
  drone: { tip: [0, 0.4, 0], base(a) { a.box(0, -0.3, 0, 0.96, 0.36, 0.96, '#5a6472', 0.08); a.rod([0, -0.12, 0], [0, -0.08, 0], 0.4, 0.4, IRON, 18); a.ring(0, -0.08, 0, 0.36, 0.025, '#ffd040', 'y', 1.4); a.ball(0, 0.12, 0, 0.16, '#e8ecf4', 0.7); a.ball(0, 0.12, 0.13, 0.05, '#ff4a4a', 1, 1.8, 8); turn(4, (t) => { const x = Math.sin(t + 0.78) * 0.32, z = Math.cos(t + 0.78) * 0.32; a.rod([0, 0.12, 0], [x, 0.16, z], 0.03, 0.025, IRON, 6); a.ring(x, 0.18, z, 0.13, 0.018, '#cfd6e0', 'y', 1, 12); }); }, spin(a) { a.rod([0, 0.2, 0], [0, 0.27, 0], 0.05, 0.03, IRON, 8); for (const r of [0, 1.57]) a.box(0, 0.26, 0, 0.7, 0.02, 0.07, IRON2, 0.005, r); } },
};
// ── 바다판에서만 바뀌는 무기
const SEA = {
  laser: { tip: [0, 0.36, 0.72], base(a) { a.rod([0, -0.49, 0], [0, -0.38, 0], 0.46, 0.42, IRON2, 14, 2); for (let i = 0; i < 4; i++) a.rod([0, -0.38 + i * 0.13, 0], [0, -0.25 + i * 0.13, 0], 0.36 - i * 0.02, 0.34 - i * 0.02, i & 1 ? RED : '#f6ecd4', 14, 2); a.ring(0, 0.14, 0, 0.36, 0.04, BRASS, 'y'); }, top(a) { a.rod([0, 0.18, 0], [0, 0.54, 0], 0.22, 0.22, '#ffe27a', 12, 3, 1.7); turn(6, (t) => a.rod([Math.sin(t) * 0.27, 0.16, Math.cos(t) * 0.27], [Math.sin(t) * 0.27, 0.56, Math.cos(t) * 0.27], 0.025, 0.025, IRON, 5)); a.rod([0, 0.56, 0], [0, 0.82, 0], 0.38, 0.04, RED, 14); a.ball(0, 0.86, 0, 0.06, BRASS); a.tube(0, 0.36, [[0.24, 0.12, IRON], [0.44, 0.15, BRASS], [0.52, 0.18, IRON], [0.72, 0.25, BRASS]], 14); a.rod([0, 0.36, 0.69], [0, 0.36, 0.73], 0.21, 0.19, '#fff6c0', 14, 2, 1.8); } },
  drone: { tip: [0, 0.4, 0], base(a) { a.rod([0, -0.49, 0], [0, -0.2, 0], 0.34, 0.47, WOOD2, 12, 2); turn(16, (t, i) => a.rod([Math.sin(t) * 0.42, -0.2 + (i % 3) * 0.05, Math.cos(t) * 0.42], [Math.sin(t + 0.6) * 0.4, -0.1 + (i % 2) * 0.05, Math.cos(t + 0.6) * 0.4], 0.045, 0.03, i & 1 ? '#c8a060' : '#a88040', 5)); for (const [x, z] of [[-0.14, 0], [0.13, 0.1], [0.05, -0.15]]) a.ball(x, -0.08, z, 0.11, '#f4ead8', 1.2, 1, 8); }, spin(a) { turn(2, (t) => { const m = (x, y, z) => { const c = Math.cos(t), s = Math.sin(t); return [x * c + z * s, y, z * c - x * s]; }; a.rod(m(0.42, 0.42, -0.24), m(0.42, 0.44, 0.02), 0.03, 0.1, '#ffffff', 8); a.rod(m(0.42, 0.44, 0.02), m(0.42, 0.48, 0.22), 0.1, 0.05, '#ffffff', 8); a.ball(...m(0.42, 0.5, 0.24), 0.075, '#fff', 1, 1, 8); a.rod(m(0.42, 0.49, 0.28), m(0.42, 0.47, 0.4), 0.03, 0.005, '#ffb030', 5); for (const s of [-1, 1]) { a.rod(m(0.42 + s * 0.06, 0.46, 0.04), m(0.42 + s * 0.34, 0.6, 0.02), 0.07, 0.05, '#e8eef4', 5); a.rod(m(0.42 + s * 0.34, 0.6, 0.02), m(0.42 + s * 0.62, 0.52, -0.1), 0.05, 0.008, '#4a5664', 5); } }); } },
  gravity: { tip: [0, 0.5, 0], base(a) { a.rod([0, -0.49, 0], [0, -0.32, 0], 0.46, 0.38, '#1f4660', 12, 2); a.rod([0, -0.32, 0], [0, 0.02, 0], 0.2, 0.46, '#e8d8c0', 12, 2); a.ring(0, 0.02, 0, 0.45, 0.05, BRASS, 'y'); a.rod([0, -0.02, 0], [0, 0.04, 0], 0.41, 0.41, '#1a5a80', 14, 2, 1.2); }, spin(a) { for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) { const f = (j) => { const u = j / 12, w = u * 5 + (k * TAU) / 3, r = 0.08 + u * 0.36; return [Math.sin(w) * r, 0.04 + u * 0.62, Math.cos(w) * r]; }; a.rod(f(i), f(i + 1), 0.03 + i * 0.006, 0.036 + i * 0.006, k === 1 ? '#c8a8ff' : k ? '#eafcff' : '#6fd4ff', 5, 0, 1.35); } } },
};
export let ARMS = COMMON;
export const seaArms = () => { ARMS = { ...COMMON, ...SEA }; };

// ── 특성에 따라 바뀌는 모습. 가장 많이 올린 특성이 장식의 종류를, 그 단계가 장식의 양과 크기를 정한다. 변형하면 두 특성의 장식을 모두 단다
// H 포신 높이, L 포구까지의 길이, t 단계 1~3
const KIT = {
  // 공격력: 두꺼운 장갑판, 포구의 뿔, 뒤쪽 붉은 왕관
  p(a, H, L, t) {
    const c = EL.p.c; for (const q of [-1, 1]) { a.box(q * 0.44, H - 0.02, 0.02, 0.1, 0.4, 0.78, '#3a2a2e', 0.05); a.box(q * 0.5, H + 0.02, 0.02, 0.03, 0.1, 0.6, c, 0.01, 0, 0, 1.5); a.crystal(q * 0.44, H + 0.12, 0.34, 0.07, 0.34, c, 1.4, [q * 0.35, 0.9]); }
    a.ring(0, H, L * 0.86, 0.25, 0.06, '#2a2024'); a.ring(0, H, L * 0.94, 0.23, 0.035, c, 'z', 1.6);
    if (t > 1) { turn(6, (u) => a.rod([Math.sin(u) * 0.24, H + Math.cos(u) * 0.24, L * 0.86], [Math.sin(u) * 0.4, H + Math.cos(u) * 0.4, L * 1.06], 0.05, 0.004, STEEL, 5, 1)); for (const q of [-1, 1]) a.plate([[0, -0.5], [0.34, -0.3], [0.46, 0.3], [0.1, 0.5]].map(([x, y]) => [q * x, y]), 0.05, '#8a2c26', at(q * 0.4, H + 0.06, -0.12, 0, 0, q * 0.45)); }
    if (t > 2) for (const [x, h] of [[-0.34, 0.55], [-0.17, 0.78], [0, 1.0], [0.17, 0.78], [0.34, 0.55]]) a.crystal(x, H + 0.12, -0.42, 0.075, h, c, 1.45, [x * 0.9, -0.45]);
  },
  // 공격속도: 덧붙은 가는 포신, 금빛 가속 고리, 뒤로 뻗은 날개
  s(a, H, L, t) {
    const c = EL.s.c, n = t > 1 ? [[-0.27, 0.02], [0.27, 0.02], [-0.18, 0.24], [0.18, 0.24]] : [[-0.27, 0.02], [0.27, 0.02]]; for (const [x, y] of n) { a.tube(x, H + y, [[-0.2, 0.075, IRON], [0.1, 0.075, BRASS], [0.14, 0.05, IRON2], [L * 0.92, 0.042, IRON], [L * 0.97, 0.06, c]], 8); a.bore(x, H + y, L * 0.97, 0.035); }
    for (let i = 0; i < t + 2; i++) a.ring(0, H, L * (0.34 + i * 0.16), 0.19 - i * 0.01, 0.024, c, 'z', 1.7);
    for (const q of [-1, 1]) for (let i = 0; i < t; i++) a.plate([[0.08, 0.16], [0.24, 0.1], [0.62 + t * 0.1, -0.62 - t * 0.12], [0.3, -0.34]].map(([x, y]) => [q * x, y]), 0.035, i ? '#ffe9a8' : '#e6a020', at(q * 0.2, H + 0.02 + i * 0.13, -0.18, 0, 0, q * (0.15 + i * 0.35)));
    if (t > 2) for (const q of [-1, 1]) { a.tube(q * 0.24, H - 0.04, [[-0.78, 0.15, IRON2], [-0.62, 0.1, IRON], [-0.34, 0.13, BRASS]], 10); a.rod([q * 0.24, H - 0.04, -0.8], [q * 0.24, H - 0.04, -1.02], 0.11, 0.01, '#fff0a0', 8, 1, 1.9); }
  },
  // 탄막: 양옆 다연장 발사관, 등 위의 받침, 떠 있는 보랏빛 조각
  b(a, H, L, t) {
    const c = EL.b.c, pod = (x, y, z, nx, ny, r) => { a.box(x, y, z, nx * r * 2.5, ny * r * 2.5, 0.5, '#33283f', 0.04); a.box(x, y, z - 0.2, nx * r * 2.6, ny * r * 2.6, 0.06, c, 0.01, 0, 0, 1.4); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = x + (i - (nx - 1) / 2) * r * 2.4, w = y + (j - (ny - 1) / 2) * r * 2.4; a.rod([u, w, z + 0.2], [u, w, z + 0.36], r, r, '#54406a', 8); a.rod([u, w, z + 0.361], [u, w, z + 0.366], r * 0.72, r * 0.72, c, 8, 2, 1.8); } };
    for (const q of [-1, 1]) pod(q * 0.5, H + 0.04, 0.12, 2, t > 1 ? 3 : 2, 0.075); if (t > 1) pod(0, H + 0.46, -0.1, 4, 2, 0.075);
    if (t > 2) for (let i = 0; i < 7; i++) { const u = (i / 6 - 0.5) * 2.4; a.crystal(Math.sin(u) * 0.78, H + 0.28 + Math.cos(u) * 0.62, -0.34, 0.06, 0.34, c, 1.6, [u * 0.8, -0.1]); }
  },
  // 범위: 포구의 넓은 고리와 집게, 뒤쪽 후광, 떠 있는 수정
  a(a, H, L, t) {
    const c = EL.a.c; a.ring(0, H, L * 0.9, 0.3, 0.045, '#28434a'); a.ring(0, H, L * 0.98, 0.36, 0.028, c, 'z', 1.7); turn(3, (u) => { const x = Math.sin(u) * 0.33, y = H + Math.cos(u) * 0.33; a.rod([x * 0.6, H + (y - H) * 0.6, L * 0.5], [x, y, L * 0.98], 0.035, 0.03, '#3a6468', 6); a.ball(x, y, L * 1.02, 0.07, c, 1, 1.7, 8); });
    if (t > 1) { a.ring(0, H + 0.12, -0.36, 0.56, 0.035, BRASS); a.ring(0, H + 0.12, -0.36, 0.48, 0.025, c, 'z', 1.7, 22); turn(8, (u) => a.rod([Math.sin(u) * 0.56, H + 0.12 + Math.cos(u) * 0.56, -0.36], [Math.sin(u) * 0.72, H + 0.12 + Math.cos(u) * 0.72, -0.36], 0.035, 0.005, BRASS, 5, 1)); }
    if (t > 2) { a.ring(0, H + 0.12, -0.46, 0.84, 0.03, c, 'z', 1.6, 26); for (const q of [-1, 1]) for (const z of [-0.2, 0.34]) { a.crystal(q * 0.66, H + 0.28, z, 0.075, 0.26, c, 1.6); a.rod([q * 0.66, H + 0.28, z], [q * 0.66, H + 0.12, z], 0.055, 0.004, c, 6, 0, 1.6); } }
  },
  // 내구도: 앞을 막는 방패와 겹겹의 장갑판, 굵은 리벳
  h(a, H, L, t) {
    const c = EL.h.c; for (const q of [-1, 1]) { for (let i = 0; i < t; i++) a.box(q * (0.4 + i * 0.09), H - 0.04 - i * 0.05, 0.06 - i * 0.06, 0.08, 0.5 - i * 0.06, 0.8, i % 2 ? c : '#5e6e80', 0.04); for (const z of [-0.24, 0.06, 0.36]) a.ball(q * (0.45 + (t - 1) * 0.09), H + 0.08, z, 0.045, '#eaf4ff', 1, 1.1, 6); a.plate([[0.12, -0.36], [0.5, -0.3], [0.56, 0.24], [0.34, 0.42], [0.12, 0.3]].map(([x, y]) => [q * x, y]), 0.06, '#7f93a8', at(0, H, L * 0.42)); a.plate([[0.18, -0.24], [0.42, -0.2], [0.46, 0.16], [0.2, 0.2]].map(([x, y]) => [q * x, y]), 0.03, c, at(0, H, L * 0.42 + 0.07)); }
    if (t > 1) a.box(0, H + 0.36, -0.12, 0.7, 0.1, 0.62, '#5e6e80', 0.04); if (t > 2) for (const [x, h] of [[-0.24, 0.34], [0, 0.5], [0.24, 0.34]]) a.crystal(x, H + 0.4, -0.16, 0.08, h, '#eaf4ff', 1.2, [x * 0.8, -0.2]);
  },
  // 공격 둔화: 서리 낀 포구 고리와 자라난 얼음
  c(a, H, L, t) {
    const c = EL.c.c; a.ring(0, H, L * 0.92, 0.25, 0.05, '#d8f4ff', 'z', 1.2); for (let i = 0; i < 4 + t * 3; i++) { const u = i * 2.4, z = -0.4 + ((i * 0.37) % 1) * (L * 0.8 + 0.3); a.crystal(Math.sin(u) * 0.26, H + 0.06 + Math.cos(u) * 0.2, z, 0.055 + t * 0.012, 0.24 + t * 0.09, i % 3 ? c : '#f2fcff', 1.35, [Math.sin(u) * 1.1, 0.3]); }
    if (t > 1) for (const q of [-1, 1]) { a.crystal(q * 0.46, H - 0.12, -0.2, 0.12, 0.7, '#b8ecff', 1.3, [q * 0.5, -0.3]); a.crystal(q * 0.52, H - 0.14, 0.14, 0.09, 0.5, c, 1.3, [q * 0.7, 0.1]); }
    if (t > 2) turn(6, (u) => a.crystal(Math.sin(u) * 0.62, H + 0.34 + Math.cos(u) * 0.62, -0.36, 0.06, 0.3, '#f2fcff', 1.5, [Math.sin(u) * 1.2, -0.1]));
  },
  // 지속 피해: 부글거리는 독 탱크와 관
  f(a, H, L, t) {
    const c = EL.f.c; for (const q of [-1, 1]) { a.ball(q * 0.4, H + 0.1, -0.2, 0.15 + t * 0.025, c, 1.25, 1.25, 12); a.ring(q * 0.4, H + 0.1, -0.2, 0.17 + t * 0.025, 0.03, '#33402a', 'y'); a.rod([q * 0.4, H + 0.02, -0.05], [q * 0.2, H, L * 0.8], 0.045, 0.04, '#4a5a30', 7); a.ball(q * 0.2, H, L * 0.82, 0.07, '#e2ffa8', 1, 1.5, 7); }
    if (t > 1) { a.ring(0, H, L * 0.94, 0.24, 0.05, '#4a5a30'); for (let i = 0; i < 5; i++) a.ball(Math.sin(i * 2.1) * 0.24, H + 0.34 + (i % 3) * 0.1, -0.3 + i * 0.14, 0.05 + (i % 2) * 0.03, i % 2 ? c : '#e2ffa8', 1, 1.5, 7); }
    if (t > 2) for (const q of [-1, 1]) { a.rod([q * 0.3, H + 0.2, -0.42], [q * 0.44, H + 0.9, -0.5], 0.09, 0.07, '#33402a', 8, 0); a.ring(q * 0.44, H + 0.9, -0.5, 0.09, 0.03, c, 'y', 1.7); a.ball(q * 0.44, H + 0.98, -0.5, 0.09, c, 1, 1.5, 8); }
  },
  // 관통: 포신을 따라 뻗은 창날과 분홍 유도 레일
  r(a, H, L, t) {
    const c = EL.r.c; for (const q of [-1, 1]) { a.box(q * 0.2, H + 0.02, L * 0.5, 0.05, 0.1, L * 0.9, '#4a3040', 0.02); a.box(q * 0.235, H + 0.02, L * 0.5, 0.02, 0.05, L * 0.84, c, 0.005, 0, 0, 1.6); a.rod([q * 0.2, H + 0.02, L * 0.94], [q * 0.12, H + 0.02, L * 1.16], 0.05, 0.004, STEEL, 5, 1); }
    if (t > 1) for (const q of [-1, 1]) { a.plate([[0.06, 0.52], [0.24, -0.3], [0.1, -0.42]].map(([x, y]) => [q * x, y]), 0.035, '#ffc0e0', at(q * 0.2, H + 0.12, 0.1, 0, 0, q * 0.5)); a.ring(0, H, L * (0.5 + q * 0.18), 0.2, 0.026, c, 'z', 1.6); }
    if (t > 2) { a.rod([0, H + 0.2, -0.3], [0, H + 0.26, L * 1.1], 0.07, 0.004, STEEL, 6, 1); a.rod([0, H + 0.2, -0.3], [0, H + 0.34, -0.8], 0.06, 0.004, c, 6, 1, 1.5); for (const q of [-1, 1]) a.crystal(q * 0.34, H + 0.1, -0.44, 0.07, 0.66, c, 1.5, [q * 0.5, -0.8]); }
  },
  // 무력화: 전자 코일과 갈라진 안테나
  d(a, H, L, t) {
    const c = EL.d.c; for (let i = 0; i < t + 1; i++) a.ring(0, H, L * (0.3 + i * 0.18), 0.21, 0.035, i % 2 ? '#c87a3a' : c, 'z', i % 2 ? 1 : 1.7); for (const q of [-1, 1]) { a.rod([q * 0.34, H, -0.24], [q * 0.4, H + 0.4 + t * 0.12, -0.28], 0.05, 0.03, '#3a4468', 7); a.ball(q * 0.4, H + 0.44 + t * 0.12, -0.28, 0.08 + t * 0.012, '#ccd6ff', 1, 1.6, 8); }
    if (t > 1) { for (const q of [-1, 1]) for (let i = 0; i < 3; i++) a.ring(q * (0.35 + i * 0.012), H + 0.12 + i * 0.12, -0.25, 0.1, 0.02, '#c87a3a', 'y'); a.rod([-0.1, H + 0.16, L * 0.7], [-0.16, H + 0.24, L * 1.04], 0.035, 0.01, c, 5, 1, 1.6); a.rod([0.1, H + 0.16, L * 0.7], [0.16, H + 0.24, L * 1.04], 0.035, 0.01, c, 5, 1, 1.6); }
    if (t > 2) { a.ring(0, H + 0.5, -0.3, 0.5, 0.03, c, 'y', 1.7, 24); a.ring(0, H + 0.62, -0.3, 0.36, 0.025, '#ccd6ff', 'y', 1.6, 20); }
  },
};
export const kitTier = (n) => (n < 1 ? 0 : n < 3 ? 1 : n < 5 ? 2 : 3);                                   // 특성 단계 → 장식 단계
// 레벨별 반지름(칸). 조준하며 한 바퀴 돌아도 차지한 칸(1칸 = 0.5, 2×2 칸 = 1) 밖으로 나가지 않는다
export const roomOf = (lv) => (lv < RULES.wideLv ? 0.41 + ((lv - 1) / (RULES.wideLv - 2)) * 0.07 : 0.76 + ((lv - RULES.wideLv) / (RULES.gunLv - RULES.wideLv)) * 0.22);
// 변형한 무기: 뒤쪽에 떠오르는 관. 두 빛깔이 번갈아 빛난다
const crown = (a, H, c, c2) => { a.ring(0, H + 0.42, -0.46, 0.42, 0.04, BRASS, 'z', 1, 26); a.ring(0, H + 0.42, -0.46, 0.34, 0.025, c, 'z', 1.8, 24); for (let i = -3; i <= 3; i++) { const u = i * 0.5; a.crystal(Math.sin(u) * 0.46, H + 0.42 + Math.cos(u) * 0.46, -0.46, 0.055, i % 2 ? 0.26 : 0.42, i % 2 ? c2 : c, 1.7, [Math.sin(u) * 1.1, 0]); } a.ball(0, H + 0.42, -0.46, 0.11, c2, 1, 1.8, 10); };
const TOP = (k) => (ARMS[k].top ? 'top' : 'base');                                                       // 장식을 다는 부분
const raw = (k, slot, lv, mx) => {
  const f = ARMS[k][slot], a = new Arm(), e = subOf(mx || ''), form = formOf(mx || ''), t = kitTier(trN(mx, e)), own = PARTS[k].el; f(a); a.n0 = a.P.length;      // n0 뒤는 장식
  if (e) {
    // 많이 올릴수록 쇠붙이에 특성의 빛깔이 밴다. 변형하면 더 진하다
    const m = form ? 0.34 : [0, 0.12, 0.2, 0.28][t]; col.set(EL[e].c); for (let i = 0; i < a.C.length; i += 3) { a.C[i] += (col.r * 0.8 - a.C[i]) * m; a.C[i + 1] += (col.g * 0.8 - a.C[i + 1]) * m; a.C[i + 2] += (col.b * 0.8 - a.C[i + 2]) * m; }
    if (slot === TOP(k)) {
      const [, y, z] = ARMS[k].tip, long = z > 0.55, H = long ? Math.min(y, 0.45) : 0.12, L = long ? z : 0.72, two = form.length === 2;
      KIT[two ? form[0] : e](a, H, L, two ? 2 : t); if (two) KIT[form[1]](a, H + 0.02, L * 0.96, 2); if (form) crown(a, H, EL[form[0]].c, EL[form[1] || form[0]][two ? 'c' : 'c2']);
    }
    // 받침: 특성 빛깔 고리. 한 특성을 끝까지 올리면 네 귀퉁이에 큰 수정이 솟는다
    if (slot === 'base') { a.ring(0, -0.4, 0, 0.5, 0.045, EL[form[1] || own].c, 'y', 1.6, 20); if (form.length === 1) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) a.crystal(x * 0.42, -0.42, z * 0.42, 0.1, 0.55, EL[e].c, 1.5, [x * 0.35, z * 0.35]); }
  }
  return a;
};
// 칸에 맞추기: 앞뒤로 긴 포신은 가운데가 회전축에 오게 뒤로 당기고(oz), 원 안에 들 때까지 앞뒤를 먼저 줄인 뒤 전체를 줄인다
const fits = new Map();
export function fit(k, lv = 1, mx = '') {
  const h = `${k}/${lv}/${mx}`; if (fits.has(h)) return fits.get(h);
  const R = roomOf(lv), S = R * 2.15, o = { sy: S, h: 0 };
  for (const slot of ['top', 'spin', 'base']) {
    if (!ARMS[k][slot]) continue; const { P, n0 } = raw(k, slot, lv, mx), turns = slot !== 'base'; let z0 = 0, z1 = 0, y1 = 0; for (let i = 0; i < P.length; i += 3) { if (i < n0) { z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); } y1 = Math.max(y1, P[i + 1]); }
    const oz = slot === 'top' ? -(z0 + z1) / 2 : 0, size = (x, z, i0 = 0, i1 = n0) => { let m = 0; for (let i = i0; i < i1; i += 3) { const a = Math.abs(P[i]) * x, b = Math.abs(P[i + 2] + oz) * z, d = turns ? Math.sqrt(a * a + b * b) : Math.max(a, b); if (d > m) m = d; } return m; };
    let x = S, z = S; for (let n = 0; n < 120 && size(x, z) > R; n++) if (turns && z > x * 0.62) z *= 0.96; else { x *= 0.97; z *= 0.97; }
    const deco = size(x, z, n0, P.length); o[slot] = { x, z, oz, e: deco > R ? R / deco : 1 };   // 장식은 따로 줄여 무기 본체가 작아지지 않게 한다
    if (slot === 'top') o.sy = Math.min(S, x * 1.15); o.h = Math.max(o.h, (y1 + 0.5) * o.sy - 0.5);
  }
  const T = o.top || { x: o.base.x, z: o.base.z, oz: 0 }, [a, b, c] = ARMS[k].tip; o.tip = [a * T.x, (b + 0.5) * o.sy - 0.5, (c + T.oz) * T.z]; fits.set(h, o); if (fits.size > 900) fits.delete(fits.keys().next().value); return o;
}
export const armGeo = (k, slot, lv = 1, mx = '') => {
  if (!ARMS[k]?.[slot]) return null; const a = raw(k, slot, lv, mx), F = fit(k, lv, mx), q = F[slot], P = a.P, N = a.N;
  for (let i = 0; i < P.length; i += 3) { const e = i < a.n0 ? 1 : q.e, X = q.x * e, Z = q.z * e; P[i] *= X; P[i + 1] = (P[i + 1] + 0.5) * F.sy - 0.5; P[i + 2] = (P[i + 2] + q.oz) * Z; const x = N[i] / X, y = N[i + 1] / F.sy, z = N[i + 2] / Z, L = Math.hypot(x, y, z) || 1; N[i] = x / L; N[i + 1] = y / L; N[i + 2] = z / L; }
  // 2×2 칸 무기는 차지한 칸을 덮는 받침판을 깐다
  if (slot === 'base' && footStep(k, lv)) { const c = EL[subOf(mx || '') || PARTS[k].el].c; a.box(0, -0.42, 0, 1.94, 0.16, 1.94, '#3a4250', 0.05); for (const u of [-1, 1]) { a.box(u * 0.95, -0.4, 0, 0.05, 0.08, 1.8, c, 0.01, 0, 0, 1.5); a.box(0, -0.4, u * 0.95, 1.75, 0.08, 0.05, c, 0.01, 0, 0, 1.5); for (const v of [-1, 1]) a.ball(u * 0.88, -0.33, v * 0.87, 0.06, BRASS, 1, 1, 6); } }
  return a.geo();
};
