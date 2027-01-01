// VERSION: v16.0.0 — 2027-01-01 — 특성 6가지에 맞춘 계획
import { PARTS, RULES, BUNDLE, bundleRec, DRAWS, DIR_A, wd, isGun, maxLvOf, matXp, parseKey, gunDps, mixWhy, mixCost, mustPick, trKeys, trN, canTrait, baseXp, baseCost, needXp } from './data.js';

// 정비(방벽 안): 벽이 모자라면 뽑고, 부품을 달고, 재료와 돈을 쓴다. 가장 먼저 돈으로 수리하고, 할 일이 끝나면 나온다
function dock(g, p, A) {
  p.inp = { mx: 0, mz: 0 }; if (!A.done) {
    A.done = true; if (g.fixAll(p)) g.cmd(p.id, { c: 'fix' }); const room = p.parts.size < Math.min(RULES.maxParts - 4, 14 + g.age(p) * 4); let n = 0;
    for (const k of ['p3', 'p2', 'p1']) while (n < 3 && p.gold > DRAWS[k].cost * (room ? 1.1 : 1.6) && g.cmd(p.id, { c: 'buy', k })) n++;
    if (!p.items.repair && p.gold > 200 && g.R() < 0.4) g.cmd(p.id, { c: 'buy', k: 'i1' });
    if (Object.keys(p.inv).length) g.cmd(p.id, { c: 'mountAll' }); invest(g, p);
  }
  if ((A.stay -= 0.12) <= 0) { if (g.fixAll(p) && p.gold >= 1) g.cmd(p.id, { c: 'fix' }); A.cool = g.time + 45 + g.R() * 30; A.run = false; g.cmd(p.id, { c: 'build', on: false }); }
}

const far = (a, b) => { const x = wd(a.x - b.x), z = wd(a.z - b.z); return Math.sqrt(x * x + z * z); };
const HAZ = { mine: 3, lava: 0, tower: 0 };

// 특성을 고르는 차례: 타고난 특성이 들어간 두 글자 변형을 목표로 정하고, 다 되면 나머지를 채운다
const PLANS = ['psb', 'pbs', 'prs', 'pas', 'bsp', 'brp', 'bap', 'asp', 'abp', 'spb', 'sbp', 'srp', 'hps'];
function traits(g, p, q) {
  { const L = PLANS.filter((s) => s.slice(0, 2).includes(PARTS[q.k].el)); q.plan ||= L[Math.floor(g.R() * L.length)]; } const at = { x: q.x, y: q.y, z: q.z };
  while (mustPick(q.k, q.lv, q.mx)) {
    const mx = q.mx || '', [a, b] = q.plan, open = (e) => canTrait(q.k, q.lv, mx, e), e = [trN(mx, a) <= trN(mx, b) || !open(b) ? a : b, a, b, q.plan[2], ...trKeys(mx), 'p', 's', 'b', 'a', 'h', 'r'].find(open);
    if (!e || !g.cmd(p.id, { c: 'trait', a: at, e })) return;
  }
}
// 돈과 재료를 쓴다: 특성 → 재료를 가장 센 무기에(벽 재료는 벽에, 일부는 기지 경험치로) → 무기와 벽의 경험치, 기지 레벨. 정비 중에만
function invest(g, p) {
  const at = (q) => ({ x: q.x, y: q.y, z: q.z }), cmd = (o) => g.cmd(p.id, o);
  const G = [...p.guns].sort((a, b) => b.lv - a.lv || (b.mx || '').length - (a.mx || '').length); for (const q of G) if (mustPick(q.k, q.lv, q.mx)) traits(g, p, q);
  const top = G.slice(0, 3).filter((q) => q.lv < maxLvOf(q.k)).sort((a, b) => a.lv - b.lv)[0], I = Object.keys(p.inv).map(parseKey), W = [...p.parts.values()].filter((q) => PARTS[q.k].type === 'block' && q.lv < maxLvOf(q.k)).sort((a, b) => a.lv - b.lv || Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; let n = 0;
  // 조합: 목표한 특성을 더 높은 단계로 가진 재료가 있고 돈이 넉넉하면 옮겨 온다
  for (const o of I) { if (!isGun(o.k)) continue; const q = G.find((q) => q.plan && [...q.plan.slice(0, 2)].some((e) => !mixWhy(q, o, e) && mixCost(q, o, e) < p.gold * 0.5)); if (q && cmd({ c: 'combine', a: at(q), b: o, e: [...q.plan.slice(0, 2)].find((e) => !mixWhy(q, o, e)) })) break; }
  // 보관함에 남은 것은 달 자리가 없던 것이다. 단 것보다 약하면 재료로 쓴다
  for (const o of I) { if (n++ > 5) break; if (PARTS[o.k].type !== 'block' && g.R() < 0.2) { const c = g.core(p); cmd({ c: 'feed', a: at(c), b: o }); continue; } const same = PARTS[o.k].type === 'util' && [...p.parts.values()].find((u) => u.k === o.k && u.lv < maxLvOf(u.k)); const t = same || (PARTS[o.k].type === 'block' && matXp(o.k, o.lv) < 15 && W && g.R() < 0.5 ? W : top); if (t && p.parts.get(`${t.x},${t.y},${t.z}`) === t && !(isGun(o.k) && G.length && o.lv > G.at(-1).lv && t !== G.at(-1))) cmd({ c: 'feed', a: at(t), b: o, all: true }); if (t && mustPick(t.k, t.lv, t.mx)) traits(g, p, t); }
  for (let n = 0; n < 5; n++) {
    const spare = p.gold - 30 - g.age(p) * 8; if (spare <= 40) break;
    const c = baseCost(p.n + 1, p.xp), r = g.R(), t = r < 0.55 ? top : r < 0.8 ? W : null, q = t && p.parts.get(`${t.x},${t.y},${t.z}`) === t && t.lv < maxLvOf(t.k) ? t : null;
    if (q) cmd({ c: 'feed', a: at(q), b: { gold: Math.min(spare, Math.ceil((needXp(q.k, q.lv) - (q.xp || 0)) / RULES.goldXp)) } }) && mustPick(q.k, q.lv, q.mx) && traits(g, p, q); else if (c <= spare) cmd({ c: 'level' });
  }
}
// 0.12초마다 판단한다: ① 위험 피하기 ② 불리하면 후퇴·수리 ③ 이길 상대에게 집중 공격 ④ 꾸러미 ⑤ 돈이 많은 무리 사냥 ⑥ 전리품
export function think(g, p, dt) {
  const A = p.ai; A.t = (A.t || 0) - dt; if (A.t > 0) return; A.t = 0.12;
  if (p.build) return dock(g, p, A);
  const core = g.core(p), cr = core.hp / core.mhp, wr = g.wreck(p), min = g.age(p); let hp = 0, mh = 0; for (const q of p.parts.values()) { hp += q.hp; mh += q.mhp; } const hr = hp / mh; A.run = A.run ? cr < 0.8 || hr < 0.85 : cr < 0.5 || hr < 0.6; const hurt = A.run;
  if ((A.fix = (A.fix || 0) - 0.12) <= 0) { A.fix = 3; const c = baseCost(p.n + 1, p.xp); if (p.xp > baseXp(p.n + 1) * 0.5 && p.gold > c + 60 + min * 10 && g.R() < 0.3) g.cmd(p.id, { c: 'level' }); }   // 싸움터에서는 돈으로 레벨만 올린다
  let x = 0, z = 0, n = 0, close = 0, face = null;
  const go = (t, w) => { const a = wd(t.x - p.x), b = wd(t.z - p.z), d = Math.hypot(a, b) || 1; x += (a / d) * w; z += (b / d) * w; return d; };
  // 무기가 실제로 닿는 거리: 가장 센 무기 기준
  let reach = 3, best = 0, front = null; for (const q of p.guns) { const v = gunDps(q.k, q.lv, q.mx); if (v > best) { best = v; reach = g.gunReach(p, q); front = q; } }
  const edge = p.rad;

  // ① 곧 떨어질 공격과 함정에서 비켜선다
  for (const h of g.haz) { const a = wd(p.x - h.x), b = wd(p.z - h.z), d = Math.hypot(a, b) || 0.1, r = h.r + edge + 0.8; if (d < r) { const w = 5 * (1.3 - d / r); x += (a / d) * w; z += (b / d) * w; } }
  for (const o of g.objs) if (o.own !== p.id && o.t in HAZ) { const a = wd(p.x - o.x), b = wd(p.z - o.z), d = Math.hypot(a, b) || 0.1, r = (HAZ[o.t] || o.r) + edge; if (d < r + 3) { const w = 4 / Math.max(0.6, d - r + 2); x += (a / d + (b / d) * 0.7) * w; z += (b / d - (a / d) * 0.7) * w; } }

  // 가까운 몬스터와는 거리를 둔다
  for (const [m, e] of g.near(p.x, p.z, 13)) { n++; if (e < 5 + edge) close++; const k = (m.d.boss ? 5 : m.elite ? 2.5 : 1) / (Math.max(0, e - edge) + 1.2) ** 1.4; const a = wd(p.x - m.x), b = wd(p.z - m.z), d = Math.hypot(a, b) || 1; x += (a / d) * k; z += (b / d) * k; }

  // 상대 유저 살피기
  const chase = g.time > (A.rest || 0); let foe = null, fd = chase ? 48 + min * 2 : 0, big = null, bd = 20;
  for (const q of g.players) if (q !== p && q.state === 'alive' && !q.safe) {
    const d = far(p, q); if (d > 130) continue; const hp = 1 - g.wreck(q) * 0.6, mine = p.power * (1 - wr * 0.6), odds = mine / Math.max(1, q.power * hp);
    if (d < bd && odds < 0.7) { bd = d; big = q; }
    if (min > 1 && q.power > p.power * 0.4 && odds > 1.25 && d - (1 - hp) * 40 < fd) { fd = d - (1 - hp) * 40; foe = q; }
  }
  // 추격은 14초까지만. 상대가 크게 부서졌으면 끝까지 쫓고, 아니면 25초 동안 사냥으로 돌아간다
  if (foe) { A.hunt = (A.hunt || 0) + 0.12; if (A.hunt > 18 && g.wreck(foe) < 0.25) { A.hunt = 0; A.rest = g.time + 25; foe = null; } } else A.hunt = Math.max(0, (A.hunt || 0) - 0.06);
  // ② 후퇴: 센 상대나 무리에서 멀어지고 수리한다
  if (big) { go(big, hurt ? -5 : -2); }
  const hit = g.time - p.hurtT < 2;
  if (hurt && hit) { if (p.items.repair) g.cmd(p.id, { c: 'item', k: 'repair' }); else if (p.items.safe && (cr < 0.4 || big)) g.cmd(p.id, { c: 'item', k: 'safe' }); if (big) for (const k of ['lava', 'mine']) if (p.items[k] && g.R() < 0.2) { g.cmd(p.id, { c: 'item', k }); break; } }
  // 정비: 다칠 만큼 다쳤거나 돈·재료가 쌓였고 가까이에 다른 배가 없을 때. 공격받은 지 5초가 지나야 시작된다
  if (g.time > (A.cool || 0) && g.dockWait(p) <= 0 && p.ultOn <= 0 && (hurt || (min > 0.7 && p.gold > 160 + min * 20) || Object.keys(p.inv).length > 2) && !g.players.some((q) => q !== p && q.state === 'alive' && !q.safe && far(p, q) < g.dockR(p) + q.br) && g.cmd(p.id, { c: 'build', on: true }) === true) { A.stay = 3; A.done = false; return; }

  p.focus = null; A.isle = null;
  if (!hurt && !(big && bd < 24)) {
    const king = g.king && p.power > 1500 && far(p, g.king) < 180 ? g.king : null;
    const B = g.objs.reduce((b, o) => { if (!BUNDLE[o.t] || hr < 0.8 || p.power < bundleRec(o.t, o.g) * (o.t === 'mid' ? 0.9 : 1.2) || !g.canHit(p, o)) return b; const d = far(p, o) - (o.t === 'boss' ? 25 : 0); return d < 70 && (!b || d < b.d) ? { o, d } : b; }, null);
    if (foe) {
      // ③ 사거리 끝에서 옆으로 돌며 약한 상대 하나만 노린다. 상대의 움직임을 앞질러 쫓는다
      const d = far(p, foe), want = reach * 0.75, lead = { x: foe.x + foe.vx * 0.5, z: foe.z + foe.vz * 0.5 }; face = foe; go(lead, d > want + 2 ? 3 : d < want - 3 ? -2 : 0.2);
      if (d < want + 6) { A.side ||= g.R() < 0.5 ? 1 : -1; if (g.R() < 0.02) A.side *= -1; const a = wd(foe.x - p.x) / d, b = wd(foe.z - p.z) / d; x += b * 1.5 * A.side; z -= a * 1.5 * A.side; if (d < reach + foe.rad) p.focus = foe; }
    } else if (king) { const d = far(p, king); face = king; go(king, d > reach * 0.8 + 3 ? 3 : -1.5); if (d < reach + 3) p.focus = king; }
    else if (B && n < 25) { go(B.o, 2.4); A.isle = B.o; face = B.o; }   // 사거리에 들어오면 무기가 저절로 친다
    // ⑤ 가깝고, 돈이 많고, 이길 만한 몬스터부터
    let t = null, tv = 0; for (const m of g.mobs) if (!m.dead && m.k !== 'king') { const ax = wd(m.x - p.x); if (ax > 90 || ax < -90) continue; const d = far(m, p); if (d > 90 || ((m.d.boss || m.elite) && p.power < m.atk * (m.d.boss ? 7 : 5))) continue; const v = (m.d.xp + 1.5) * (m.elite ? 6 : 1) / (d + 9) ** 1.6; if (v > tv) { tv = v; t = m; } }
    if (t && !foe) { const d = far(t, p); if (d > reach * 0.7) go(t, 1.6); face ||= t; if (t.d.boss && d < reach + t.r) p.focus = t; }
  }
  // ⑥ 전리품: 상자와 부품을 먼저
  let loot = null, ld = 25; for (const d of g.drops) { const q = far(d, p) - (d.t === 'coin' ? 0 : 12); if (q < ld) { ld = q; loot = d; } }
  if (loot) go(loot, hurt || foe ? 0.5 : 1.8);

  A.w = (A.w || g.R() * 6) + 0.03; x += Math.sin(A.w) * 0.4; z += Math.cos(A.w) * 0.4;
  const L = Math.hypot(x, z) || 1; p.inp = { mx: x / L, mz: z / L, ...(face ? { a: Math.atan2(wd(face.x - p.x), wd(face.z - p.z)) - (front ? DIR_A[front.dir] : 0) } : {}) };
  if (close > 6 && g.R() < 0.06) for (const k of ['turret', 'lava', 'mine']) if (p.items[k]) { g.cmd(p.id, { c: 'item', k }); break; }
  if (p.items.bundle && !hurt && p.power > bundleRec('boss', 0) * 1.2) g.cmd(p.id, { c: 'item', k: 'bundle' });
  if (g.ready(p) >= 0 && (n > 12 || (hurt && hit) || (foe && far(p, foe) < 12))) g.cmd(p.id, { c: 'ult' });
}
