// VERSION: v11.0.0 — 2026-12-31 — 타고난 특성에 맞는 변형을 목표로 고른다(traits)
import { PARTS, RULES, BUNDLE, bundleRec, bundleCap, LOUNGE, partCost, wd, isGun, maxLvOf, gunMul, parseKey, ptsOf, trKeys, trN, canTrait, baseCost, ABIL, abilCost, needXp } from './data.js';

// 안전구역: 상점까지 걸어가 사고, 수리가 끝나면 나온다
function shop(g, p, A) {
  const go = ([x, z]) => { const a = LOUNGE.cx + x - p.x, b = z - p.z, d = Math.hypot(a, b) || 1; p.inp = { mx: a / d, mz: b / d }; return d; };
  if (A.shop > 0) {
    if (go(LOUNGE.shop) > 5) return;
    A.shop--; let i = -1, bv = 0; p.stock.forEach((q, j) => {                              // 무기, 높은 등급 순으로 산다
      if (!q || partCost(q.k, q.lv) > p.gold) return; const v = (PARTS[q.k].type === 'weapon' ? 2 : 1) * q.lv; if (v > bv) { bv = v; i = j; }
    });
    if (i >= 0) g.cmd(p.id, { c: 'buy', s: 'part', i }); else if (p.gold > 420) g.cmd(p.id, { c: 'buy', s: 'box', k: 'hbox' }); else if (p.gold > 150) g.cmd(p.id, { c: 'buy', s: g.R() < 0.6 ? 'box' : 'item', k: g.R() < 0.6 ? 'box' : 'repair' }); else A.shop = 0;
    if (A.shop <= 0) { for (let n = 0; n < 6 && p.gold > 60; n++) { p.gold -= PARTS.iron.cost; g.give(p, 'iron', 1); } g.cmd(p.id, { c: 'mountAll' }); }
  } else { p.inp = { mx: 0, mz: 0 }; if (p.loungeT < 90 || ![...p.parts.values()].some((q) => q.hp < q.mhp * 0.9)) { A.cool = g.time + 110; g.cmd(p.id, { c: 'warp' }); } }
}

const far = (a, b) => { const x = wd(a.x - b.x), z = wd(a.z - b.z); return Math.sqrt(x * x + z * z); };
const HAZ = { mine: 3, lava: 0, tower: 0 };

// 특성을 고르는 차례: 타고난 특성이 들어간 두 글자 변형을 목표로 정하고, 다 되면 나머지를 채운다
const PLANS = ['prs', 'bsp', 'afp', 'acp', 'dsp', 'hpr', 'brp', 'abf', 'psb', 'pfs', 'sbp', 'fap'];
function traits(g, p, q) {
  { const L = PLANS.filter((s) => s.slice(0, 2).includes(PARTS[q.k].el)); q.plan ||= L[Math.floor(g.R() * L.length)]; } const at = { x: q.x, y: q.y, z: q.z };
  while (ptsOf(q.k, q.lv, q.mx) > 0) {
    const mx = q.mx || '', [a, b] = q.plan, open = (e) => canTrait(q.k, q.lv, mx, e), e = [trN(mx, a) <= trN(mx, b) || !open(b) ? a : b, a, b, q.plan[2], ...trKeys(mx), 'h', 's', 'p', 'a'].find(open);
    if (!e || !g.cmd(p.id, { c: 'trait', a: at, e })) return;
  }
}
// 돈과 재료를 쓴다: 능력치 점수 → 특성 → 재료를 가장 센 무기에 → 기지 레벨 → 무기 경험치와 기지 능력
function invest(g, p) {
  const at = (q) => ({ x: q.x, y: q.y, z: q.z }), cmd = (o) => g.cmd(p.id, o);
  while (p.sp > 0) if (!cmd({ c: 'stat', k: ['dmg', 'hull', 'dmg', 'hull', 'rate', 'crit', 'critd', 'regen', 'boss'][Math.floor(g.R() * 9)] })) break;
  const G = [...p.guns].sort((a, b) => b.lv - a.lv || (b.mx || '').length - (a.mx || '').length); for (const q of G) if (ptsOf(q.k, q.lv, q.mx) > 0) traits(g, p, q);
  const top = G.slice(0, 3).filter((q) => q.lv < maxLvOf(q.k)).sort((a, b) => a.lv - b.lv)[0], I = Object.keys(p.inv).map(parseKey).filter((o) => o.k !== 'gen'); let n = 0;
  // 보관함에 남은 것은 달 자리가 없던 것이다. 단 것보다 약하면 재료로 쓴다
  for (const o of I) { if (n++ > 5) break; const same = PARTS[o.k].type === 'util' && [...p.parts.values()].find((u) => u.k === o.k && u.lv < maxLvOf(u.k)); const t = same || top; if (t && p.parts.get(`${t.x},${t.y},${t.z}`) === t && !(isGun(o.k) && G.length && o.lv > G.at(-1).lv && t !== G.at(-1))) cmd({ c: 'feed', a: at(t), b: o, all: true }); }
  const c = baseCost(p.n + 1); if (p.gold >= c + 15 && p.n < 3 + g.age(p) * 1.6) cmd({ c: 'level' });
  const spare = p.gold - c * 0.55; if (spare > 40) {
    if (top && g.R() < 0.6) cmd({ c: 'feed', a: at(top), b: { gold: Math.min(spare, Math.ceil((needXp(top.k, top.lv) - (top.xp || 0)) / RULES.goldXp)) } });
    else { const L = Object.keys(ABIL).filter((k) => abilCost(k, p.ab[k] || 0) <= spare && (p.ab[k] || 0) < (ABIL[k].max ?? 99) && (k !== 'load' || p.st.light < 0.1) && (k !== 'ram' || p.st.mass > RULES.ramMass)), k = L[Math.floor(g.R() * L.length)]; if (k) cmd({ c: 'abil', k }); }
  }
}
// 남는 돈으로 기지를 두껍게 하고, 보관함 부품을 단다. 싸움터에서도 할 수 있다
function grow(g, p, hurt) {
  g.cmd(p.id, { c: 'rebuild', quiet: true }); if (hurt || p.parts.size >= Math.min(RULES.maxParts - 4, 16 + g.age(p) * 4)) return;
  if (Object.keys(p.inv).length) g.cmd(p.id, { c: 'mountAll' });
  const keep = 40 + g.age(p) * 8; for (let n = 0; n < 3; n++) { const k = p.gold > keep + 160 ? 'alloy' : p.gold > keep ? 'iron' : null; if (!k || !g.mount(p, k, 1)) break; p.gold -= PARTS[k].cost; }
}

// 0.12초마다 판단한다: ① 위험 피하기 ② 불리하면 후퇴·수리 ③ 이길 상대에게 집중 공격 ④ 꾸러미 ⑤ 돈이 많은 무리 사냥 ⑥ 전리품
export function think(g, p, dt) {
  const A = p.ai; A.t = (A.t || 0) - dt; if (A.t > 0) return; A.t = 0.12;
  if (p.foot) return shop(g, p, A);
  if (p.warp > 0) { p.inp = { mx: 0, mz: 0 }; return; }
  const core = g.core(p), cr = core.hp / core.mhp, wr = g.wreck(p), min = g.age(p); let hp = 0, mh = 0; for (const q of p.parts.values()) { hp += q.hp; mh += q.mhp; } const hr = hp / mh; A.run = A.run ? cr < 0.8 || hr < 0.85 : cr < 0.5 || hr < 0.6; const hurt = A.run;
  if ((A.fix = (A.fix || 0) - 0.12) <= 0) { A.fix = 3; grow(g, p, hurt); if (!hurt && !g.focusOf(p)) invest(g, p); }
  let x = 0, z = 0, n = 0, close = 0, face = null;
  const go = (t, w) => { const a = wd(t.x - p.x), b = wd(t.z - p.z), d = Math.hypot(a, b) || 1; x += (a / d) * w; z += (b / d) * w; return d; };
  // 무기가 실제로 닿는 거리: 가장 센 무기 기준
  let reach = 3, best = 0; for (const q of p.guns) { const d = PARTS[q.k], v = (d.dmg / d.cd) * gunMul(q.lv, q.mx); if (v > best) { best = v; reach = g.gunReach(p, q); } }
  const edge = p.rad;

  // ① 곧 떨어질 공격과 함정에서 비켜선다
  let dodge = false;
  for (const h of g.haz) { const a = wd(p.x - h.x), b = wd(p.z - h.z), d = Math.hypot(a, b) || 0.1, r = h.r + edge + 0.8; if (d < r) { const w = 5 * (1.3 - d / r); x += (a / d) * w; z += (b / d) * w; dodge = true; } }
  for (const o of g.objs) if (o.own !== p.id && o.t in HAZ) { const a = wd(p.x - o.x), b = wd(p.z - o.z), d = Math.hypot(a, b) || 0.1, r = (HAZ[o.t] || o.r) + edge; if (d < r + 3) { const w = 4 / Math.max(0.6, d - r + 2); x += (a / d + (b / d) * 0.7) * w; z += (b / d - (a / d) * 0.7) * w; } }

  // 가까운 몬스터와는 거리를 둔다
  for (const [m, e] of g.near(p.x, p.z, 13)) { n++; if (e < 5 + edge) close++; const k = (m.d.boss ? 5 : m.elite ? 2.5 : 1) / (Math.max(0, e - edge) + 1.2) ** 1.4; const a = wd(p.x - m.x), b = wd(p.z - m.z), d = Math.hypot(a, b) || 1; x += (a / d) * k; z += (b / d) * k; }

  // 상대 유저 살피기
  const chase = g.time > (A.rest || 0); let foe = null, fd = chase ? 48 + min * 2 : 0, big = null, bd = 20;
  for (const q of g.players) if (q !== p && q.state === 'alive' && !q.zone && !q.safe) {
    const d = far(p, q); if (d > 130) continue; const hp = 1 - g.wreck(q) * 0.6, mine = p.power * (1 - wr * 0.6), odds = mine / Math.max(1, q.power * hp);
    if (d < bd && odds < 0.7) { bd = d; big = q; }
    if (min > 1 && q.power > p.power * 0.4 && odds > 1.25 && d - (1 - hp) * 40 < fd) { fd = d - (1 - hp) * 40; foe = q; }
  }
  // 추격은 14초까지만. 상대가 크게 부서졌으면 끝까지 쫓고, 아니면 25초 동안 사냥으로 돌아간다
  if (foe) { A.hunt = (A.hunt || 0) + 0.12; if (A.hunt > 18 && g.wreck(foe) < 0.25) { A.hunt = 0; A.rest = g.time + 25; foe = null; } } else A.hunt = Math.max(0, (A.hunt || 0) - 0.06);
  // ② 후퇴: 센 상대나 무리에서 멀어지고 수리한다
  if (big) { go(big, hurt ? -5 : -2); if (bd < 13 && hurt) g.cmd(p.id, { c: 'boost' }); }
  const hit = g.time - p.hurtT < 2;
  if (hurt && hit) { if (p.items.repair) g.cmd(p.id, { c: 'item', k: 'repair' }); else if (p.items.safe && (cr < 0.4 || big)) g.cmd(p.id, { c: 'item', k: 'safe' }); if (big) for (const k of ['lava', 'mine']) if (p.items[k] && g.R() < 0.2) { g.cmd(p.id, { c: 'item', k }); break; } }
  if (min > 1 && g.time > (A.cool || 0) && g.time - p.pvpT > RULES.calm && (p.gold > 260 + min * 15 || hurt) && !g.players.some((q) => q !== p && q.state === 'alive' && !q.zone && far(p, q) < 45)) { A.shop = 14; p.focus = null; if (g.cmd(p.id, { c: 'warp' }) === true) { p.inp = { mx: 0, mz: 0 }; return; } }

  p.focus = null;
  if (!hurt && !(big && bd < 24)) {
    const king = g.king && p.power > 1500 && far(p, g.king) < 180 ? g.king : null;
    const B = g.objs.reduce((b, o) => { if (!BUNDLE[o.t] || hr < 0.8 || p.power < bundleRec(o.t, o.g) * (o.t === 'mid' ? 0.9 : 1.2) || p.power > bundleCap(o.t, o.g)) return b; const d = far(p, o) - (o.t === 'boss' ? 25 : 0); return d < 70 && (!b || d < b.d) ? { o, d } : b; }, null);
    if (foe) {
      // ③ 사거리 끝에서 옆으로 돌며 약한 상대 하나만 노린다. 상대의 움직임을 앞질러 쫓는다
      const d = far(p, foe), want = reach * 0.75, lead = { x: foe.x + foe.vx * 0.5, z: foe.z + foe.vz * 0.5 }; face = foe; go(lead, d > want + 2 ? 3 : d < want - 3 ? -2 : 0.2);
      if (d < want + 6) { A.side ||= g.R() < 0.5 ? 1 : -1; if (g.R() < 0.02) A.side *= -1; const a = wd(foe.x - p.x) / d, b = wd(foe.z - p.z) / d; x += b * 1.5 * A.side; z -= a * 1.5 * A.side; if (d < reach + foe.rad) p.focus = foe; }
      if ((p.st.mass >= RULES.ramMass && d < 14) || (d > want + 12 && d < 40)) g.cmd(p.id, { c: 'boost' });
    } else if (king) { const d = far(p, king); face = king; go(king, d > reach * 0.8 + 3 ? 3 : -1.5); if (d < reach + 3) p.focus = king; }
    else if (B && n < 25) { if (go(B.o, 2.4) < 5 + edge && g.nearBundle(p)) g.cmd(p.id, { c: 'use' }); }
    // ⑤ 가깝고, 돈이 많고, 이길 만한 몬스터부터
    let t = null, tv = 0; for (const m of g.mobs) if (!m.dead && !m.zone && m.k !== 'king') { const ax = wd(m.x - p.x); if (ax > 90 || ax < -90) continue; const d = far(m, p); if (d > 90 || ((m.d.boss || m.elite) && p.power < m.atk * (m.d.boss ? 7 : 5))) continue; const v = (m.d.xp + 1.5) * (m.elite ? 6 : 1) / (d + 9) ** 1.6; if (v > tv) { tv = v; t = m; } }
    if (t && !foe) { const d = far(t, p); if (d > reach * 0.7) go(t, 1.6); face ||= t; if (t.d.boss && d < reach + t.r) p.focus = t; }
  }
  // ⑥ 전리품: 상자와 부품을 먼저
  let loot = null, ld = 25; for (const d of g.drops) { const q = far(d, p) - (d.t === 'coin' ? 0 : 12); if (q < ld) { ld = q; loot = d; } }
  if (loot) go(loot, hurt || foe ? 0.5 : 1.8);

  A.w = (A.w || g.R() * 6) + 0.03; x += Math.sin(A.w) * 0.4; z += Math.cos(A.w) * 0.4;
  const L = Math.hypot(x, z) || 1; p.inp = { mx: x / L, mz: z / L, ...(face ? { a: Math.atan2(wd(face.x - p.x), wd(face.z - p.z)) } : {}) };
  if (close > 8 || (dodge && hurt)) g.cmd(p.id, { c: 'boost' });
  if (close > 6 && g.R() < 0.06) for (const k of ['turret', 'lava', 'mine']) if (p.items[k]) { g.cmd(p.id, { c: 'item', k }); break; }
  if (p.items.bundle && !hurt && p.power > bundleRec('boss', 0) * 1.2) g.cmd(p.id, { c: 'item', k: 'bundle' });
  if (p.ult >= 100 && (n > 12 || (hurt && hit) || (foe && far(p, foe) < 12))) g.cmd(p.id, { c: 'ult' });
}
