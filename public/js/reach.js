// VERSION: v18.0.0 — 2027-01-02 — 무기가 놓인 자리에서 재고 배를 넘지 못하는 쪽은 비우기(build.js gunArc)
// 모양은 배의 앞을 0 으로 하는 각도 NA 개의 거리와, 마지막 칸의 최소 거리(박격포의 빈 가운데)로 된 배열이다.
import { midOf, isGun, gunDps } from '../shared/data.js';
import { NA, gunArc, arcAt } from '../shared/build.js';

export { gunDps, NA };
const TAU = Math.PI * 2, STEP = [0.34, 0.58, 0.82];
// 무기 하나의 사거리 모양. 가운데는 배가 아니라 무기가 놓인 자리 [x, z](차지한 칸의 가운데)다
export const gunShape = (q, far, dir = q.dir || 0) => gunArc(q.k, dir, ...midOf(q), far);
// 무기마다 칠할 진하기: 초당 피해에 비례한다. 겹친 곳일수록 진해진다. [[무기, 진하기], …] 센 것부터
export function shades(map, k = 0.45, top = 2.3) {
  const G = [...map.values()].filter((q) => isGun(q.k)).map((q) => [q, gunDps(q.k, q.lv || 1, q.mx || '')]), T = G.reduce((a, g) => a + g[1], 0), K = Math.min(top, k * G.length); return G.map(([q, v]) => [q, 1 - Math.exp((-K * v) / T)]).sort((a, b) => b[1] - a[1]);
}
// 배의 무기를 모두 겹친 층: [바깥선, 34%, 58%, 82% 이상 모이는 곳]. 둘 이상 겹친 곳만 안쪽 층이 된다. 상대 배처럼 하나의 모양이 필요할 때 쓴다
export function heat(map, far, steps = STEP) {
  const G = [], sz = far.sz; let T = 0; for (const q of map.values()) if (isGun(q.k)) { const [x, z] = midOf(q), v = gunDps(q.k, q.lv || 1, q.mx || ''); T += v; G.push([gunShape(q, far), x * sz, z * sz, v]); }
  const L = [0, ...steps].map(() => new Float32Array(NA + 1)), R = G.map((g) => [0, g[3]]);
  for (let i = 0; i < NA; i++) {
    const a = (i / NA) * TAU, u = Math.sin(a), v = Math.cos(a);
    G.forEach(([arc, x, z, d], j) => { const along = x * u + z * v, side = x * v - z * u; let r = arc[i] + along; for (let n = 0; n < 2; n++) { const e = arcAt(arc, Math.atan2(r * u - x, r * v - z)); r = along + Math.sqrt(Math.max(0, e * e - side * side)); } R[j][0] = Math.max(0, r); R[j][1] = d; });
    R.sort((p, q) => q[0] - p[0]); if (R.length) L[0][i] = R[0][0]; let sum = 0, s = 0; for (let j = 0; j < R.length && s < steps.length; j++) { sum += R[j][1]; while (s < steps.length && j > 0 && sum >= steps[s] * T - 1e-6) L[++s][i] = R[j][0]; }
  }
  return L.filter((s, i) => !i || (s.some((v) => v > 0) && s.some((v, n) => Math.abs(v - L[i - 1][n]) > 0.05)));
}
export const carShape = (map, far) => heat(map, far, [])[0];
