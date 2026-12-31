// VERSION: v10.0.0 — 2026-12-31 — 동력원 범위와 무기 개수 제한(inPower, gunCap), 전력이 끊긴 무기(unpowered)
// 부품 지도: Map<"x,y,z", { x, y, z, k, lv, mx, hp }>. 여러 칸짜리 부품은 열쇠 칸 하나에 적고 나머지 칸은 partAt 으로 찾는다.
// 지도의 body = 늘어난 본체 칸 수. +z 가 앞.
// 본체는 y=0 층의 판이다. 체력이 없어 부서지지 않으며 부품은 그 위 한 층(y=1)에, 전방향 바퀴는 밑면(y=-1)에 놓는다.
import { PARTS, RULES, SHIP_AT, shipStage, FOOT, footStep, footOf, midOf, isGun } from './data.js';

export const key = (x, y, z) => `${x},${y},${z}`;
// 그 칸을 차지한 부품. 여러 칸짜리(4등급부터의 무기, 선원실)의 나머지 칸도 찾는다
export function partAt(parts, x, y, z) {
  const q = parts.get(key(x, y, z)); if (q || y !== 1) return q;
  for (const [a, b] of NEAR) { const o = parts.get(key(x - a, 1, z - b)); if (!o) continue; const f = footStep(o.k, o.lv || 1); if (f && FOOT[f].some(([i, j]) => i === a && j === b)) return o; }
}
const NEAR = [[1, 0], [0, 1], [1, 1], [-1, 0], [-1, 1]];
// 본체 칸이 늘어나는 순서: 5×5 에서 귀퉁이를 뺀 21칸에서 시작해 한 겹씩, 겹 안에서는 변의 가운데부터 좌우 짝으로 채운다
export const CELLS = (() => { const L = []; for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) L.push([x, z]); const r = ([x, z]) => Math.max(2, Math.abs(x), Math.abs(z)), m = ([x, z]) => Math.abs(x) + Math.abs(z); return L.sort((a, b) => r(a) - r(b) || m(a) - m(b) || Math.abs(b[0]) - Math.abs(a[0]) || b[1] - a[1] || a[0] - b[0]); })();
const index = (L) => new Map(L.map(([x, z], i) => [`${x},${z}`, i])), CI = index(CELLS);
// 배 모양 본체(parts.ship): 좁고 길며 앞이 뾰족하다. 단계별 갑판 [반폭, 뒤끝, 앞끝, 그 앞줄들의 반폭] 을 차례로 채운다. 칸 수는 네모 본체와 같다
export const SHIP_CELLS = (() => {
  const L = [], has = new Set();
  for (const [w, z0, z1, tip] of [[2, -2, 0, [1, 1]], [2, -3, 1, [1, 1, 0]], [2, -4, 2, [1, 1, 0]], [2, -5, 4, [1, 1, 0]], [3, -5, 4, [2, 2, 1, 0]], [4, -6, 4, [3, 3, 2, 1]]]) {
    const N = [], row = (z, r) => { for (let x = -r; x <= r; x++) if (!has.has(`${x},${z}`)) N.push([x, z]); };
    for (let z = z0; z <= z1; z++) row(z, w); tip.forEach((r, i) => row(z1 + 1 + i, r));
    const d = ([x, z]) => x * x + (z * z) / 4; N.sort((a, b) => d(a) - d(b) || Math.abs(a[0]) - Math.abs(b[0]) || b[1] - a[1] || a[0] - b[0]); for (const c of N) { has.add(c.join()); L.push(c); }
  }
  return L;
})();
const SI = index(SHIP_CELLS), SBOX = (() => { let x = 0, a = 0, b = 0; return SHIP_CELLS.map(([i, j]) => [x = Math.max(x, Math.abs(i)), a = Math.min(a, j), b = Math.max(b, j)]); })();
// 선체 외곽선(배 모양 본체): 갑판 칸을 모두 품는 가장 날씬한 모양. 충돌 규칙과 화면(sea/ship3d.js)이 같은 선을 쓴다
// HULL = 단계별 [고물 길이, 뱃머리 길이]. 단계 사이 레벨에서는 다음 단계 쪽으로 조금씩 늘어난다
const HULL = [[0.8, 1.2], [1.2, 1.8], [1.8, 2.4], [2.4, 3], [3.1, 3.7], [3.9, 4.6]], T0 = 0.42, lineC = new Map();
export const shape = (t) => (t <= 0 ? 0.84 : t >= 1 ? 0 : t < T0 ? 1 - 0.16 * ((T0 - t) / T0) ** 2 : 1 - ((t - T0) / (1 - T0)) ** 2.4);
export const stageMix = (lv) => { const s = shipStage(lv); return [s, s < 5 ? Math.min(1, (lv - SHIP_AT[s]) / (SHIP_AT[s + 1] - SHIP_AT[s])) : 0]; };
export function hullLines(n, lv) {
  const [stage, f] = stageMix(lv), h = `${n}/${stage}/${f}`; if (lineC.has(h)) return lineC.get(h);
  const cells = SHIP_CELLS.slice(0, n), up = HULL[Math.min(5, stage + 1)], st = HULL[stage][0] + (up[0] - HULL[stage][0]) * f, bw = HULL[stage][1] + (up[1] - HULL[stage][1]) * f;
  const x1 = Math.max(...cells.map((c) => Math.abs(c[0]))), z0 = Math.min(...cells.map((c) => c[1])), z1 = Math.max(...cells.map((c) => c[1])), zs = z0 - 0.5 - st; let best = null, bs = 1e9;
  for (let e = 0; e <= 5; e += 0.2) for (let w = 0.12; w <= 0.95; w += 0.06) {
    if (e + w * 4 >= bs) break; const zb = z1 + 0.5 + bw + e, B = x1 + 0.5 + w, at = (z) => B * shape((z - zs) / (zb - zs));
    if (cells.every(([x, z]) => Math.min(at(z - 0.5), at(z + 0.5)) >= Math.abs(x) + 0.55)) { bs = e + w * 4; best = { B, zb }; }
  }
  const { B, zb } = best || { B: x1 + 1.5, zb: z1 + 6 + bw }, at = (z) => B * shape((z - zs) / (zb - zs)), len = zb - zs;
  const tab = Float32Array.from({ length: 33 }, (_, i) => at(zs + (len * i) / 32)), half = (z) => { const q = ((z - zs) / len) * 32; return q <= 0 ? tab[0] : q >= 32 ? 0 : tab[q | 0] + (tab[(q | 0) + 1] - tab[q | 0]) * (q % 1); };   // half: at 을 표로 빠르게
  const side = [0, 0.2, T0, 0.62, 0.8, 0.92].map((t) => [B * shape(t), zs + len * t]), poly = [...side, [0, zb], ...side.map(([x, z]) => [-x, z]).reverse()];
  const o = { B, zs, zb, z0, z1, x1, st, bw, stage, f, at, half, poly, hl: len / 2, mid: (zs + zb) / 2 }; lineC.set(h, o); return o;
}
export const bodyN = (parts) => RULES.baseBody + (parts.body || 0);
export const cellsOf = (parts) => (parts.ship ? SHIP_CELLS : CELLS).slice(0, bodyN(parts));
export const bodyOf = (parts) => { const n = bodyN(parts); if (parts.ship) { const [x, a, b] = SBOX[n - 1]; return [x, Math.max(-a, b)]; } const r = n > 81 ? 5 : n > 49 ? 4 : n > 25 ? 3 : 2; return [r, r]; };   // 가운데에서 가장 먼 칸까지
// 부딪히는 범위 [x0, x1, z0, z1]. 배는 칸 밖으로 나온 뱃머리와 고물까지 한 칸씩 더 잡는다
export const boxOf = (parts) => { if (parts.ship) { const [x, a, b] = SBOX[bodyN(parts) - 1]; return [-x, x, a - 1, b + 1]; } const [r] = bodyOf(parts); return [-r, r, -r, r]; };
export const bodyName = (n) => `${RULES.baseBody + n}칸`;
export const inBody = (parts, x, y, z) => y === 0 && ((parts.ship ? SI : CI).get(`${x},${z}`) ?? 1e9) < bodyN(parts);
export const coreOf = (parts) => { for (const q of parts.values()) if (q.k === 'core') return q; return null; };
export const CORE_AT = [0, 1, -1];                                       // 선원실의 처음 자리(가로 3칸 × 앞뒤 2칸의 뒷줄 가운데)
// 기본으로 갖추는 선원실 양옆의 벽 4칸과 전방향 바퀴 4개
export const baseOf = () => [...[-2, 2].flatMap((x) => [-1, 0].map((z) => ['frame', x, 1, z])), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ['hover', x, -1, z]))];
export const GEN_AT = [[0, 1, 1], [0, 1, -2]];                           // 처음 동력원 두 개의 자리: 선원실 앞과 뒤
// ── 동력원: 둘레 genR 칸(정사각형) 안에만 무기를 둘 수 있고, 하나마다 무기 genGuns 개를 감당한다
export const gensOf = (parts) => { const L = []; for (const q of parts.values()) if (q.k === 'gen') L.push(q); return L; };
export const gunCap = (parts) => gensOf(parts).length * RULES.genGuns;
export const inPower = (parts, k, lv, x, z, G = gensOf(parts)) => G.some((g) => FOOT[footStep(k, lv)].some(([i, j]) => Math.max(Math.abs(x + i - g.x), Math.abs(z + j - g.z)) <= RULES.genR));
// 전력이 끊긴 무기들: 범위를 벗어났거나 개수 제한을 넘은 것(레벨이 낮은 것부터 끊긴다)
export const unpowered = (parts) => { const G = gensOf(parts), L = [...parts.values()].filter((q) => isGun(q.k)), ok = L.filter((q) => inPower(parts, q.k, q.lv, q.x, q.z, G)).sort((a, b) => b.lv - a.lv).slice(0, G.length * RULES.genGuns); return new Set(L.filter((q) => !ok.includes(q))); };
const guns = (parts, skip) => { let n = 0; for (const q of parts.values()) if (q !== skip && isGun(q.k)) n++; return n; };
// 놓을 수 없는 이유를 돌려준다. null 이면 가능. 부품은 본체 위 한 층(y=1)에만 놓으며 칸이 겹칠 수 없다. skip: 없는 셈 칠 부품(옮기거나 커지는 자신)
export function whyNot(parts, k, x, y, z, lv = 1, skip = null) {
  const d = Object.hasOwn(PARTS, k) && PARTS[k]; if (!d) return '달 수 없는 부품입니다';
  if (![x, y, z].every(Number.isInteger)) return '본체를 벗어났습니다';
  const lift = d.type === 'lift', C = FOOT[footStep(k, lv)]; if (y !== (lift ? -1 : 1)) return lift ? '전방향 바퀴는 본체 밑면에 답니다' : '부품은 본체 위에만 답니다';
  for (const [i, j] of C) {
    if (!inBody(parts, x + i, 0, z + j)) return C.length > 1 ? `${C.length}칸을 차지합니다. 본체 안에 다 들어가지 않습니다` : '본체를 벗어났습니다';
    const o = partAt(parts, x + i, y, z + j); if (o && o !== skip) return C.length > 1 ? `${C.length}칸을 차지합니다. 빈 칸이 모자랍니다` : '이미 부품이 있습니다';
  }
  if (d.type === 'weapon') {
    const G = gensOf(parts); if (!inPower(parts, k, lv, x, z, G)) return '동력원 둘레 2칸 안에만 무기를 둘 수 있습니다';
    if (!skip && guns(parts, skip) >= G.length * RULES.genGuns) return `무기는 ${G.length * RULES.genGuns}개까지입니다. 동력원을 늘리세요`;
  }
  return !skip && parts.size >= RULES.maxParts ? `부품은 ${RULES.maxParts}개까지입니다` : null;
}
// 여러 칸짜리 부품의 자리 만들기: 막고 있는 부품을 치우고 놓을 자리와 치울 부품을 [자리, 치울 부품들] 로 돌려준다. 없으면 null
// self: 커지는 부품 자신(가까운 자리를 고른다). all=false 면 벽만 치운다. 선원실과 동력원은 치우지 않는다
export function roomFor(parts, k, lv = 1, self = null, all = false) {
  let best = null, bv = Infinity; const F = FOOT[footStep(k, lv)], G = gensOf(parts); if (isGun(k) && !self && guns(parts) >= G.length * RULES.genGuns) return null;
  for (const [cx, cz] of cellsOf(parts)) {
    if (isGun(k) && !inPower(parts, k, lv, cx, cz, G)) continue;
    const out = new Set(); let v = self ? Math.hypot(cx - self.x + (F.length > 1 ? 0.5 : 0), cz - self.z + (F.length > 1 ? 0.5 : 0)) * 1.5 : Math.hypot(cx, cz) * 0.3, ok = true;
    for (const [i, j] of F) {
      if (!inBody(parts, cx + i, 0, cz + j)) { ok = false; break; } const o = partAt(parts, cx + i, 1, cz + j); if (!o || o === self || out.has(o)) continue;
      const t = PARTS[o.k].type; if (t === 'core' || t === 'gen' || (t !== 'block' && !all)) { ok = false; break; } out.add(o); v += t === 'block' ? 1 : t === 'util' ? 4 : 8 * o.lv;
    }
    if (ok && v < bv) { bv = v; best = [[cx, 1, cz], [...out]]; }
  }
  return best;
}

// 두 부품이 맞닿았는지(대각선 포함)
export const touching = (a, b) => Math.abs(a.y - b.y) < 2 && footOf(a).some(([i, j]) => footOf(b).some(([u, w]) => Math.max(Math.abs(a.x + i - b.x - u), Math.abs(a.z + j - b.z - w)) <= 1));
// 본체 가장자리인 정도: 본체 밖과 맞닿은 면의 수
const rim = (parts, x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((n, [a, b]) => n + (inBody(parts, x + a, 0, z + b) ? 0 : 1), 0);
// 자동 장착 위치. 벽은 가장자리를 두르고, 무기는 가운데 가까이, 동력원은 아직 덮이지 않은 칸을 가장 많이 덮는 곳을 고른다. 자리가 없으면 null
export function autoSpot(parts, k, lv = 1, skip = null) {
  const t = PARTS[k].type, y = t === 'lift' ? -1 : 1, C = cellsOf(parts), G = gensOf(parts); let best = null, bs = -Infinity; if (t === 'weapon' && !skip && guns(parts) >= G.length * RULES.genGuns) return null;
  const bare = t === 'gen' && C.filter(([x, z]) => partAt(parts, x, 1, z)?.k !== 'core' && !inPower(parts, k, 1, x, z, G));
  for (const [x, z] of C) {
    if (whyNot(parts, k, x, y, z, lv, skip)) continue; const m = midOf({ k, lv, x, z }); let s = -Math.hypot(m[0], m[1]);
    if (t === 'block') { const r = rim(parts, x, z); if (!r) continue; s = r + Math.abs(x) * 0.5 + z * 0.1 + (PARTS[parts.get(key(-x, 1, z))?.k]?.type === 'block' ? 3 : 0); }                       // 가장자리에만, 좌우 짝을 맞춰서
    else if (t === 'lift') s = Math.hypot(x, z) + (parts.has(key(-x, -1, -z)) ? 4 : 0) + (parts.has(key(-x, -1, z)) ? 2 : 0);   // 짝이 맞게 바깥부터
    else if (t === 'gen') s = bare.filter(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - z)) <= RULES.genR).length + rim(parts, x, z) * 0.6 + s * 0.05;
    else { if (t === 'util') s += rim(parts, x, z) * 0.8; if (k === 'crew' || t === 'weapon') for (const q of parts.values()) if (q.y === 1 && (k === 'crew' ? isGun(q.k) : q.k === 'crew') && touching(q, { k, lv, x, y, z })) s += 0.7; }
    if (s > bs) { bs = s; best = [x, y, z]; }
  }
  return best;
}
// 이웃한 벽을 보고 뻗을 쪽을 정한다. 혼자 있으면 본체 가장자리를 따라, 한쪽만 이어지면 반대쪽까지 곧게 뻗는다
export const wallMask = (has, out, x, z) => {
  const D = [['r', 1, 0], ['l', -1, 0], ['f', 0, 1], ['b', 0, -1]]; let m = D.filter(([, a, b]) => has(x + a, z + b)).map((d) => d[0]).join('');
  if (!m) m = out(x + 1, z) || out(x - 1, z) ? 'fb' : 'rl'; else if (m.length === 1) m = m === 'r' || m === 'l' ? 'rl' : 'fb'; return m;
};
