// VERSION: v13.0.0 — 2027-01-01 — 겹침 층(heat): 무기가 겹쳐 공격력이 오르는 곳의 바깥선을 세기별로 나눈다
// 모양은 배의 앞을 0 으로 하는 각도 NA 개의 거리와, 마지막 칸의 최소 거리(박격포의 빈 가운데)로 된 배열이다.
import { PARTS, DIR_A, reachAt, allRound, midOf, isGun, gunMul, formOf, FORM_MUL, trN } from '../shared/data.js';

export const NA = 96;
const TAU = Math.PI * 2, STEP = [0.34, 0.58, 0.82], wrap = (a) => a - Math.round(a / TAU) * TAU, one = new Map();
// 무기 하나의 초당 피해(배의 능력치 제외). 겹친 세기와 상태창에 쓴다
export const gunDps = (k, lv, mx = '') => (PARTS[k].dmg * gunMul(lv, mx) * (formOf(mx) ? FORM_MUL : 1) * (PARTS[k].n || (k === 'poison' ? 8 : 1)) * (1 + 0.25 * trN(mx, 'b')) * (1 + 0.08 * trN(mx, 's'))) / PARTS[k].cd;
export function gunShape(k, mul, dir = 0) {
  const h = `${k}/${mul}/${allRound(k) ? 0 : dir}`; let s = one.get(h); if (s) return s; if (one.size > 300) one.clear();
  s = new Float32Array(NA + 1); for (let i = 0; i < NA; i++) s[i] = reachAt(k, mul, wrap((i / NA) * TAU - DIR_A[dir])); s[NA] = PARTS[k].min || 0; one.set(h, s); return s;
}
// 배의 무기를 모두 겹친 층: [바깥선, 34%, 58%, 82% 이상 모이는 곳]. 둘 이상 겹친 곳만 안쪽 층이 된다. 거리는 맵 단위, 무기 자리는 배 크기 배율 sz 를 거친다
export function heat(map, mul, sz, steps = STEP) {
  const G = []; let T = 0; for (const q of map.values()) if (isGun(q.k)) { const [x, z] = midOf(q), v = gunDps(q.k, q.lv || 1, q.mx || ''); T += v; G.push([q.k, x * sz, z * sz, DIR_A[q.dir || 0], v]); }
  const L = [0, ...steps].map(() => new Float32Array(NA + 1)), R = G.map((g) => [0, g[4]]);
  for (let i = 0; i < NA; i++) {
    const a = (i / NA) * TAU, u = Math.sin(a), v = Math.cos(a);
    G.forEach(([k, x, z, d], j) => { const along = x * u + z * v, side = x * v - z * u; let r = reachAt(k, mul, wrap(a - d)) + along; for (let n = 0; n < 2; n++) { const e = reachAt(k, mul, wrap(Math.atan2(r * u - x, r * v - z) - d)); r = along + Math.sqrt(Math.max(0, e * e - side * side)); } R[j][0] = Math.max(0, r); R[j][1] = G[j][4]; });
    R.sort((p, q) => q[0] - p[0]); if (R.length) L[0][i] = R[0][0]; let sum = 0, s = 0; for (let j = 0; j < R.length && s < steps.length; j++) { sum += R[j][1]; while (s < steps.length && j > 0 && sum >= steps[s] * T - 1e-6) L[++s][i] = R[j][0]; }
  }
  return L.filter((s, i) => !i || (s.some((v) => v > 0) && s.some((v, n) => Math.abs(v - L[i - 1][n]) > 0.05)));
}
export const carShape = (map, mul, sz) => heat(map, mul, sz, [])[0];
