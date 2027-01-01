// VERSION: v12.0.0 — 2027-01-01 — 방향별 사거리 모양(신규): 무기 하나와 배 전체의 바깥선을 각도마다 계산한다
// 모양은 배의 앞을 0 으로 하는 각도 NA 개의 거리와, 마지막 칸의 최소 거리(박격포의 빈 가운데)로 된 배열이다.
import { PARTS, DIR_A, reachAt, allRound, midOf, isGun } from '../shared/data.js';

export const NA = 96;
const TAU = Math.PI * 2, wrap = (a) => a - Math.round(a / TAU) * TAU, one = new Map();
export function gunShape(k, mul, dir = 0) {
  const h = `${k}/${mul}/${allRound(k) ? 0 : dir}`; let s = one.get(h); if (s) return s; if (one.size > 300) one.clear();
  s = new Float32Array(NA + 1); for (let i = 0; i < NA; i++) s[i] = reachAt(k, mul, wrap((i / NA) * TAU - DIR_A[dir])); s[NA] = PARTS[k].min || 0; one.set(h, s); return s;
}
// 배의 무기 전부를 합친 바깥선. 거리는 맵 단위, 무기 자리는 배 크기 배율 sz 를 거친다
export function carShape(map, mul, sz, skip = null) {
  const s = new Float32Array(NA + 1), G = []; for (const q of map.values()) if (isGun(q.k) && q !== skip) { const [x, z] = midOf(q); G.push([q.k, x * sz, z * sz, DIR_A[q.dir || 0]]); }
  for (let i = 0; i < NA; i++) { const a = (i / NA) * TAU, u = Math.sin(a), v = Math.cos(a); for (const [k, x, z, d] of G) { const along = x * u + z * v, side = x * v - z * u; let r = reachAt(k, mul, wrap(a - d)) + along; for (let n = 0; n < 2; n++) { const e = reachAt(k, mul, wrap(Math.atan2(r * u - x, r * v - z) - d)); r = along + Math.sqrt(Math.max(0, e * e - side * side)); } if (r > s[i]) s[i] = r; } }
  return s;
}
