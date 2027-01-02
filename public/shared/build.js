// VERSION: v18.0.0 — 2027-01-02 — 배 갑판을 먼저 사방으로 넓히고 칸을 조금씩 열기(deckOf), 무기 자리에서 잰 사거리(gunArc)와 놓을 수 없는 자리(noReach)
// 부품 지도: Map<"x,y,z", { x, y, z, k, lv, mx, hp }>. 여러 칸짜리 부품은 열쇠 칸 하나에 적고 나머지 칸은 partAt 으로 찾는다.
// 지도의 body = 늘어난 본체 칸 수. +z 가 앞.
// 본체는 y=0 층의 판이다. 체력이 없어 부서지지 않으며 부품은 그 위 한 층(y=1)에, 전방향 바퀴는 밑면(y=-1)에 놓는다.
import { PARTS, RULES, SHIP_AT, shipStage, FOOT, footStep, footOf, midOf, isGun, allRound, reachAt, sizeAt, dirA } from './data.js';

export const key = (x, y, z) => `${x},${y},${z}`;
// 그 칸을 차지한 부품. 여러 칸짜리(10레벨부터의 무기, 선원실)의 나머지 칸도 찾는다
export function partAt(parts, x, y, z) {
  const q = parts.get(key(x, y, z)); if (q || y !== 1) return q;
  for (const [a, b] of NEAR) { const o = parts.get(key(x - a, 1, z - b)); if (!o) continue; const f = footStep(o.k, o.lv || 1); if (f && FOOT[f].some(([i, j]) => i === a && j === b)) return o; }
}
const NEAR = [[1, 0], [0, 1], [1, 1]];
// 본체 칸이 늘어나는 순서: 5×5 에서 귀퉁이를 뺀 21칸에서 시작해 한 겹씩, 겹 안에서는 변의 가운데부터 좌우 짝으로 채운다
export const CELLS = (() => { const L = []; for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) L.push([x, z]); const r = ([x, z]) => Math.max(2, Math.abs(x), Math.abs(z)), m = ([x, z]) => Math.abs(x) + Math.abs(z); return L.sort((a, b) => r(a) - r(b) || m(a) - m(b) || Math.abs(b[0]) - Math.abs(a[0]) || b[1] - a[1] || a[0] - b[0]); })();
const index = (L) => new Map(L.map(([x, z], i) => [`${x},${z}`, i])), CI = index(CELLS);
// 배 모양 본체(parts.ship): 갑판이 먼저 사방으로 넓어지고, 그 안에서 쓸 수 있는 칸이 가운데부터 조금씩 열린다. 다 열리면 갑판이 다시 넓어진다
// DECKS = 갑판 단계마다 [맨 뒤 줄, 뒤에서 앞으로 줄마다의 반폭]. 칸 수는 21, 41, 51, 71, 121
const DECKS = [[-2, [2, 2, 2, 1, 1]], [-3, [2, 3, 3, 3, 3, 2, 1]], [-4, [1, 2, 3, 4, 4, 3, 3, 1, 0]], [-5, [1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0]], [-6, [3, 4, 5, 5, 5, 6, 6, 5, 5, 4, 3, 2, 1]]], DECK_N = [];
export const SHIP_CELLS = (() => {
  const L = [], has = new Set(), d = ([x, z]) => x * x + z * z;
  for (const [z0, W] of DECKS) { const N = []; W.forEach((w, i) => { for (let x = -w; x <= w; x++) if (!has.has(`${x},${z0 + i}`)) N.push([x, z0 + i]); }); N.sort((a, b) => d(a) - d(b) || Math.abs(a[0]) - Math.abs(b[0]) || b[1] - a[1] || a[0] - b[0]); for (const c of N) { has.add(c.join()); L.push(c); } DECK_N.push(L.length); }
  return L;
})();
export const deckN = (n) => DECK_N.find((v) => v >= n) ?? DECK_N.at(-1);    // 쓸 수 있는 칸이 n 개일 때 갑판 전체의 칸 수
const SI = index(SHIP_CELLS), SBOX = (() => { let x = 0, a = 0, b = 0; return SHIP_CELLS.map(([i, j]) => [x = Math.max(x, Math.abs(i)), a = Math.min(a, j), b = Math.max(b, j)]); })();
// 선체 외곽선(배 모양 본체): 갑판 칸을 모두 품는 가장 날씬한 모양. 충돌 규칙과 화면(sea/ship3d.js)이 같은 선을 쓴다
// HULL = 단계별 [고물 길이, 뱃머리 길이]. 단계 사이 레벨에서는 다음 단계 쪽으로 조금씩 늘어난다
const HULL = [[0.8, 1.2], [1.2, 1.8], [1.8, 2.4], [2.4, 3], [3.1, 3.7], [3.9, 4.6]], T0 = 0.42, lineC = new Map();
export const shape = (t) => (t <= 0 ? 0.84 : t >= 1 ? 0 : t < T0 ? 1 - 0.16 * ((T0 - t) / T0) ** 2 : 1 - ((t - T0) / (1 - T0)) ** 2.4);
export const stageMix = (lv) => { const s = shipStage(lv); return [s, s < 5 ? Math.min(1, (lv - SHIP_AT[s]) / (SHIP_AT[s + 1] - SHIP_AT[s])) : 0]; };
export function hullLines(n, lv) {
  n = deckN(n);   // 선체는 아직 열리지 않은 칸까지 품는다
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
export const deckOf = (parts) => (parts.ship ? SHIP_CELLS.slice(0, deckN(bodyN(parts))) : cellsOf(parts));   // 아직 열리지 않은 칸까지 갑판 전체
export const bodyOf = (parts) => { const n = bodyN(parts); if (parts.ship) { const [x, a, b] = SBOX[deckN(n) - 1]; return [x, Math.max(-a, b)]; } const r = n > 81 ? 5 : n > 49 ? 4 : n > 25 ? 3 : 2; return [r, r]; };   // 가운데에서 가장 먼 칸까지
// 부딪히는 범위 [x0, x1, z0, z1]. 배는 칸 밖으로 나온 뱃머리와 고물까지 한 칸씩 더 잡는다
export const boxOf = (parts) => { if (parts.ship) { const [x, a, b] = SBOX[deckN(bodyN(parts)) - 1]; return [-x, x, a - 1, b + 1]; } const [r] = bodyOf(parts); return [-r, r, -r, r]; };
export const bodyName = (n) => `${RULES.baseBody + n}칸`;
export const inBody = (parts, x, y, z) => y === 0 && ((parts.ship ? SI : CI).get(`${x},${z}`) ?? 1e9) < bodyN(parts);
export const locked = (parts, x, z) => !!parts.ship && !inBody(parts, x, 0, z) && (SI.get(`${x},${z}`) ?? 1e9) < deckN(bodyN(parts));   // 갑판이지만 아직 열리지 않은 칸
export const coreOf = (parts) => { for (const q of parts.values()) if (q.k === 'core') return q; return null; };
export const CORE_AT = [0, 1, -1];                                       // 선원실(2×2칸)의 처음 자리. 가운데 칸을 포함한다
// 기본으로 갖추는 선원실 양옆의 벽 4칸과 전방향 바퀴 4개
export const baseOf = () => [...[-2, 2].flatMap((x) => [-1, 0].map((z) => ['wall', x, 1, z])), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ['hover', x, -1, z]))];
export const usedN = (parts) => { let n = 0; for (const q of parts.values()) if (q.y === 1) n += FOOT[footStep(q.k, q.lv)].length; return n; };   // 부품이 차지한 칸 수(무게 대신 쓴다)
// 무기가 저절로 바라보는 쪽: 뱃머리와 가운데는 앞, 고물 쪽은 뒤, 양옆은 바깥. 정비에서 직접 돌리면 그쪽을 지킨다(q.f)
export const autoDir = (parts, q) => {
  if (allRound(q.k)) return 0; const [x0, x1, z0, z1] = boxOf(parts), [x, z] = midOf(q), v = (z - (z0 + z1) / 2) / ((z1 - z0) / 2 || 1), u = x / (Math.max(-x0, x1) || 1);
  return v < -0.5 && Math.abs(v) > Math.abs(u) ? 180 : Math.abs(u) > 0.6 && Math.abs(u) > v ? (u > 0 ? 90 : 270) : 0;
};
export const dirOf = (parts, q) => q.f ?? autoDir(parts, q);
// ── 무기가 놓인 자리에서 잰 사거리. far = { mul 사거리 배율, sz 배 크기 배율, poly 배의 겉모양(칸 단위) }. 지도에 parts.far 로 적어 둔다
export const NA = 96;
const boxes = new Map(), rays = new WeakMap(), arcs = new WeakMap(), TAU = Math.PI * 2;
export const farOf = (parts, lv, mul) => {
  if (parts.ship) return { mul, sz: sizeAt(lv - 1), poly: hullLines(bodyN(parts), lv).poly }; const [a, b, c, d] = boxOf(parts), h = `${a},${b},${c},${d}`;
  if (!boxes.has(h)) boxes.set(h, [[a - 0.5, c - 0.5], [b + 0.5, c - 0.5], [b + 0.5, d + 0.5], [a - 0.5, d + 0.5]]); return { mul, sz: 1, poly: boxes.get(h) };
};
// 칸 (x, z)에서 NA 방향으로 배 겉면까지의 거리(칸)
function rayOf(poly, x, z) {
  let M = rays.get(poly); if (!M) rays.set(poly, (M = new Map())); const h = `${x},${z}`; let r = M.get(h); if (r) return r; r = new Float32Array(NA);
  for (let i = 0; i < NA; i++) { const a = (i / NA) * TAU, u = Math.sin(a), v = Math.cos(a); for (let j = 0; j < poly.length; j++) { const [x0, z0] = poly[j], [x1, z1] = poly[(j + 1) % poly.length], ex = x1 - x0, ez = z1 - z0, D = u * ez - v * ex; if (Math.abs(D) < 1e-9) continue; const t = ((x0 - x) * ez - (z0 - z) * ex) / D, s = ((x0 - x) * v - (z0 - z) * u) / D; if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) r[i] = Math.max(r[i], t); } }
  M.set(h, r); return r;
}
// 배의 앞을 0 으로 하는 NA 방향마다 닿는 거리. 배 밖으로 나가지 못하는 방향은 0(쏘지 못한다). 마지막 칸은 최소 거리(박격포의 빈 가운데)
// 엔진의 발사 판정, 놓을 수 있는지, 화면의 사거리 모양이 모두 이 표 하나를 쓴다. (x, z)는 무기가 차지한 칸의 가운데
export function gunArc(k, dir, x, z, far) {
  let M = arcs.get(far.poly); if (!M) arcs.set(far.poly, (M = new Map())); const h = `${k}/${far.mul}/${far.sz}/${allRound(k) ? 0 : dir || 0}/${x},${z}`; let r = M.get(h); if (r) return r; if (M.size > 800) M.clear();
  const R = rayOf(far.poly, x, z), d = allRound(k) ? 0 : dirA(dir); r = new Float32Array(NA + 1); for (let i = 0; i < NA; i++) { const a = (i / NA) * TAU - d, v = reachAt(k, far.mul, a - Math.round(a / TAU) * TAU); r[i] = v > R[i] * far.sz ? v : 0; } r[NA] = PARTS[k].min || 0; M.set(h, r); return r;
}
export const arcAt = (arc, a) => arc[((Math.round((a / TAU) * NA) % NA) + NA) % NA];
// 그 자리와 방향에서는 어느 쪽으로도 배 밖에 닿지 않는가. dir 을 주지 않으면 저절로 정해지는 방향
export const noReach = (parts, k, lv, x, z, dir) => { if (!parts.far) return false; const q = { k, lv, x, z }, [a, b] = midOf(q), r = gunArc(k, dir ?? autoDir(parts, q), a, b, parts.far); for (let i = 0; i < NA; i++) if (r[i]) return false; return true; };
export const NO_REACH = '사거리가 배를 넘지 못해 여기에는 달 수 없습니다. 가장자리로 옮기거나 방향을 돌리세요';
// 놓을 수 없는 이유를 돌려준다. null 이면 가능. 부품은 본체 위 한 층(y=1)에만 놓으며 칸이 겹칠 수 없다. skip: 없는 셈 칠 부품(옮기거나 커지는 자신)
export function whyNot(parts, k, x, y, z, lv = 1, skip = null, dir = skip?.f) {
  const d = Object.hasOwn(PARTS, k) && PARTS[k]; if (!d) return '달 수 없는 부품입니다';
  if (![x, y, z].every(Number.isInteger)) return '본체를 벗어났습니다';
  const lift = d.type === 'lift', C = FOOT[footStep(k, lv)]; if (y !== (lift ? -1 : 1)) return lift ? '바퀴는 본체 밑면의 장식입니다' : '부품은 본체 위에만 답니다';
  for (const [i, j] of C) {
    if (locked(parts, x + i, z + j)) return '아직 열리지 않은 칸입니다. 기지 레벨을 올리면 열립니다';
    if (!inBody(parts, x + i, 0, z + j)) return C.length > 1 ? `${C.length}칸을 차지합니다. 본체 안에 다 들어가지 않습니다` : '본체를 벗어났습니다';
    const o = partAt(parts, x + i, y, z + j); if (o && o !== skip) return C.length > 1 ? `${C.length}칸을 차지합니다. 빈 칸이 모자랍니다` : '이미 부품이 있습니다';
  }
  if (isGun(k) && noReach(parts, k, lv, x, z, dir)) return NO_REACH;
  return !skip && parts.size >= RULES.maxParts ? `부품은 ${RULES.maxParts}개까지입니다` : null;
}
// 여러 칸짜리 부품의 자리 만들기: 막고 있는 부품을 치우고 놓을 자리와 치울 부품을 [자리, 치울 부품들] 로 돌려준다. 없으면 null
// self: 커지는 부품 자신(가까운 자리를 고른다). all=false 면 벽만 치운다. 선원실은 치우지 않는다
export function roomFor(parts, k, lv = 1, self = null, all = false) {
  let best = null, bv = Infinity; const F = FOOT[footStep(k, lv)];
  for (const [cx, cz] of cellsOf(parts)) {
    const out = new Set(); let v = self ? Math.hypot(cx - self.x + (F.length > 1 ? 0.5 : 0), cz - self.z + (F.length > 1 ? 0.5 : 0)) * 1.5 : Math.hypot(cx, cz) * 0.3, ok = true;
    for (const [i, j] of F) {
      if (!inBody(parts, cx + i, 0, cz + j)) { ok = false; break; } const o = partAt(parts, cx + i, 1, cz + j); if (!o || o === self || out.has(o)) continue;
      const t = PARTS[o.k].type; if (t === 'core' || (t !== 'block' && !all)) { ok = false; break; } out.add(o); v += t === 'block' ? 1 + o.lv * 0.3 : t === 'util' ? 4 : 8 * o.lv;
    }
    if (ok && v < bv && !(isGun(k) && noReach(parts, k, lv, cx, cz, self?.f))) { bv = v; best = [[cx, 1, cz], [...out]]; }
  }
  return best;
}

// 두 부품이 맞닿았는지(대각선 포함)
export const touching = (a, b) => Math.abs(a.y - b.y) < 2 && footOf(a).some(([i, j]) => footOf(b).some(([u, w]) => Math.max(Math.abs(a.x + i - b.x - u), Math.abs(a.z + j - b.z - w)) <= 1));
// 본체 가장자리인 정도: 본체 밖과 맞닿은 면의 수
const rim = (parts, x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((n, [a, b]) => n + (inBody(parts, x + a, 0, z + b) ? 0 : 1), 0);
// 바로 옆(앞뒤좌우)에 붙은 벽 아닌 부품의 수만큼 자리 점수를 깎는다: 자리가 넉넉하면 한 칸씩 띄워 놓고, 꽉 차면 그래도 붙여 놓는다. 포수석은 무기에 붙어야 하므로 세지 않는다
const GAP = 1.1, crowd = (parts, k, lv, x, z) => {
  const F = footOf({ k, lv }), S = new Set(); for (const [i, j] of F) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (F.some(([u, w]) => u === i + a && w === j + b)) continue; const o = partAt(parts, x + i + a, 1, z + j + b); if (o && PARTS[o.k].type !== 'block' && o.k !== 'crew') S.add(o); }
  return S.size * GAP;
};
// 자동 장착 위치. 벽은 가장자리를 두르고, 무기는 가운데 가까이 고른다. 자리가 없으면 null
export function autoSpot(parts, k, lv = 1, skip = null) {
  const t = PARTS[k].type, y = 1, C = cellsOf(parts); let best = null, bs = -Infinity;
  for (const [x, z] of C) {
    if (whyNot(parts, k, x, y, z, lv, skip)) continue; const m = midOf({ k, lv, x, z }); let s = -Math.hypot(m[0], m[1]);
    if (t === 'block') { const r = rim(parts, x, z); if (!r) continue; s = r + Math.abs(x) * 0.5 + z * 0.1 + (PARTS[parts.get(key(-x, 1, z))?.k]?.type === 'block' ? 3 : 0); }                       // 가장자리에만, 좌우 짝을 맞춰서
    else { if (t === 'util') s += rim(parts, x, z) * 0.8; if (k !== 'crew') s -= crowd(parts, k, lv, x, z); if (k === 'crew' || t === 'weapon') for (const q of parts.values()) if (q.y === 1 && (k === 'crew' ? isGun(q.k) : q.k === 'crew') && touching(q, { k, lv, x, y, z })) s += 0.7; }
    if (s > bs) { bs = s; best = [x, y, z]; }
  }
  return best;
}
// 이웃한 벽을 보고 뻗을 쪽을 정한다. r l f b = 네 방향, 1~4 = 대각선(DIAG 차례). 사이의 두 칸 가운데 하나라도 벽이면 이미 그쪽으로 이어졌으므로 대각선은 긋지 않는다
// 사이의 두 칸에 다른 부품이 있으면(busy) 그 칸을 침범하지 않도록 모서리까지만 뻗는 5~8 을 쓴다
// 혼자 있으면 본체 가장자리를 따라, 한쪽만 이어지면 반대쪽까지 곧게 뻗는다
export const DIAG = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
export const wallMask = (has, out, x, z, busy = () => false) => {
  const D = [['r', 1, 0], ['l', -1, 0], ['f', 0, 1], ['b', 0, -1]]; let m = D.filter(([, a, b]) => has(x + a, z + b)).map((d) => d[0]).join('');
  const g = DIAG.map(([a, b], i) => (has(x + a, z + b) && !has(x + a, z) && !has(x, z + b) ? i + (busy(x + a, z) || busy(x, z + b) ? 5 : 1) : '')).join('');
  if (!g) { if (!m) m = out(x + 1, z) || out(x - 1, z) ? 'fb' : 'rl'; else if (m.length === 1) m = m === 'r' || m === 'l' ? 'rl' : 'fb'; } return m + g;
};
