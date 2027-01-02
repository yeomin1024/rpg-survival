// VERSION: v17.0.0 — 2027-01-02 — 스탯은 일정한 간격의 5단계, 특성마다 오르는 수치
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key } from '../public/shared/build.js';
import { PARTS, WEAPONS, RULES, EL_KEYS, STAT_UP, MIX_COST, gunStat, gunDmg, mixWhy, mixCost, mixIn, mixOf, addEl, ptsOf, mustPick, canTrait, trN, trKeys, rollMix, invKey, parseKey } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (n = 1) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: 'archer' })), { seed: 7, hull: 'ship' }), p = g.players[0]; g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; g.players.forEach((q, i) => { q.x = i * 60; q.z = q.a = 0; for (const [h, u] of q.parts) if (['weapon', 'util', 'block'].includes(PARTS[u.k].type)) q.parts.delete(h); q.inv = {}; q.auto = false; g.recalc(q); q.lost = 0; }); docked(g); return [g, p, g.players[1]]; };
const put = (g, p, k, x, z, o = {}) => { const q = { x, y: 1, z, k, lv: 1, mx: PARTS[k].el || '', xp: 0, hp: 1, ...o }; p.parts.set(key(x, 1, z), q); g.recalc(p); q.hp = q.mhp; return q; }, at = (q) => ({ x: q.x, y: q.y, z: q.z });
const run = (g, s) => { for (let i = 0; i < s * 30; i++) { g.step(); g.flushEvents(); } };

test('스탯: 다섯 단계가 일정한 간격이고, 특성 한 레벨마다 정해진 만큼 오르며, 탄 빠르기 100%를 넘으면 공격력이 오른다', () => {
  for (const k of WEAPONS) { const d = PARTS[k], g = gunStat(k); assert.deepEqual([d.dmg, d.hp, g.area, g.pv, +g.rate.toFixed(6), g.hits], [d.st[0] * 10, d.st[1] * 30, d.st[2] * 20, d.st[3] * 20, +(d.st[4] * 0.3).toFixed(6), d.st[5]], k); } assert.deepEqual(STAT_UP, { dmg: 10, hp: 30, area: 20, vel: 20, rate: 0.3, hits: 1 });
  for (const [e, c, v] of [['a', 'area', 10], ['r', 'pv', 10], ['b', 'hits', 1]]) for (let n = 1; n <= 4; n++) assert.equal(gunStat('cannon', `p${e.repeat(n)}`)[c], gunStat('cannon', 'p')[c] + v * n, e); for (let n = 1; n <= 5; n++) { assert.ok(Math.abs(gunStat('cannon', `p${'s'.repeat(n)}`).rate / 0.9 - 1 - 0.2 * n) < 1e-9); assert.ok(Math.abs(gunStat('mg', 'p'.repeat(n)).over - 1 - 0.3 * n) < 1e-9); }
  assert.equal(gunStat('ballista', 'prr').pv, 100); assert.ok(gunStat('ballista', 'prr').vel === Infinity); assert.ok(gunStat('ballista', 'prrr').over - gunStat('ballista', 'prr').over > RULES.velDmg, '100%를 넘은 레벨은 공격력 30%'); assert.equal(gunStat('laser').vel, Infinity);
  for (const k of WEAPONS) for (const e of EL_KEYS) for (let n = 1; n <= 5; n++) { const g = gunStat(k, PARTS[k].el + e.repeat(n)); assert.ok(g.r > 0 && g.cd > 0.2 && g.hits >= 1 && g.hits <= 11 && g.vel > 0, `${k} ${e}${n}`); }
});
test('피격 개수: 한 번 쏠 때 그 수까지만 맞고, 첫 대상이 가장 많이 맞는다', () => {
  for (const k of WEAPONS) {
    const [g, p] = mk(); const q = put(g, p, k, 0, 2); p.st.crit = 0; const M = Array.from({ length: 12 }, (_, i) => { const m = g.addMob('orc', ((i % 3) - 1) * 0.3, p.br + 7 + (i / 3 | 0) * 0.4, 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true, shoot: 0 }; return m; }), n = gunStat(k, q.mx).hits;
    let tick = -1; const seen = new Map(), h = g.hitMob.bind(g); g.hitMob = (m, v, ...r) => { if (k === 'poison' && tick !== g.time) { seen.clear(); tick = g.time; } seen.set(m, (seen.get(m) || 0) + 1); return h(m, v, ...r); }; q.cd = 0; g.R = () => 0.999; let fired = 0; const f = g.fire.bind(g); g.fire = (a, b) => (fired ? false : (fired = f(a, b) ? 1 : 0)); run(g, 4); assert.ok(fired, k); assert.ok(seen.size >= Math.min(n, 2) && seen.size <= n, `${k}: ${seen.size} / ${n}`);
    const D = M.map((m) => 1e7 - m.hp).filter((v) => v > 0).sort((a, b) => b - a); if (D.length > 1 && !['missile', 'drone', 'poison'].includes(k)) assert.ok(Math.abs(D[1] / D[0] - RULES.hitMore) < 0.3, `${k} ${D}`);
  }
});
test('배를 맞히면 여러 부품이 함께 맞지만, 앞의 벽이 뒤의 부품을 지킨다', () => {
  const [g, p, q] = mk(2); g.growBody(q, 30); const w = put(g, q, 'wall', 0, 2), c = put(g, q, 'cannon', 0, 1), z = q.z + 20, L = g.carParts(q, q.x, z, 3, 3); assert.equal(L[0][0], w); assert.equal(L[0][1], 1); assert.ok(L.length > 1 && L.slice(1).every(([o, v]) => v === (o.k === 'wall' ? 1 : RULES.coverMul)));
  q.parts.delete(key(0, 1, 2)); g.recalc(q); const M = g.carParts(q, q.x, z, 3, 3); assert.equal(M[0][0], c); assert.ok(M.slice(1).every(([, v]) => v === 1)); assert.equal(g.carParts(q, q.x, z, 1, 3).length, 1); assert.ok(p);
});
test('조합: 재료의 특성을 단계 그대로 옮기고, 레벨은 그대로이며, 돈과 재료를 쓴다', () => {
  const [g, p] = mk(), q = put(g, p, 'mg', 1, 1, { lv: 4, mx: 'sp' }), go = (b, e) => g.cmd(0, { c: 'combine', a: at(q), b, e }), m = { k: 'cannon', lv: 6, mx: 'paaa' }, h = invKey('cannon', 6, 'paaa'); p.inv = { [h]: 2 }; p.gold = 1e5; const c = mixCost(q, m, 'a'); assert.ok(c >= 400, `${c}`);
  p.gold = c - 1; assert.equal(go(m, 'a'), false, '돈이 모자라면 안 된다'); assert.equal(p.inv[h], 2); p.gold = c + 5; assert.ok(go(m, 'a')); assert.deepEqual([q.lv, q.mx, p.gold, p.inv[h]], [4, 'sp.aaa', 5, 1]); assert.equal(trN(q.mx, 'a'), 3); p.gold = 1e5;
  assert.equal(go(m, 'a'), false, '같은 단계'); assert.equal(go(m, 'p'), false); assert.equal(go(m, 'd'), false, '재료에 없는 특성'); for (const b of [at(q), null, {}, { k: 'cannon', lv: 9, mx: 'p' }]) assert.equal(go(b, 'a'), false);
  p.inv = { 'rail:3:ph': 1, 'wall:9': 1 }; assert.equal(go({ k: 'rail', lv: 3, mx: 'ph' }, 'h'), false, '대상보다 레벨이 낮은 재료'); assert.equal(go({ k: 'wall', lv: 9 }, 'p'), false); assert.equal(p.inv['rail:3:ph'], 1); assert.equal(p.gold, 1e5);
  // 보관함을 거쳐도 남고, 조합해도 앞으로 고를 기회는 줄지 않는다
  assert.equal(mixOf('mg', 4, q.mx), q.mx); assert.deepEqual(parseKey(invKey('mg', 4, q.mx)), { k: 'mg', lv: 4, mx: 'sp.aaa' }); assert.equal(ptsOf('mg', 4, 'sp.aaa'), ptsOf('mg', 4, 'sp')); assert.ok(g.cmd(0, { c: 'remove', ...at(q) })); assert.equal(p.inv['mg:4:sp.aaa'], 1); assert.ok(g.cmd(0, { c: 'place', k: 'mg', lv: 4, mx: 'sp.aaa', x: 1, y: 1, z: 1 })); const o = p.parts.get('1,1,1'); assert.equal(o.mx, 'sp.aaa'); assert.ok(g.cmd(0, { c: 'trait', a: at(o), e: 's' })); assert.equal(o.mx, 'sps.aaa');
});
test('조합 규칙: 특성은 4개, 한 특성은 5단계까지이고, 좋은 특성일수록 비싸며, 무엇을 섞어도 막다른 상태가 없다', () => {
  const a = { k: 'mg', lv: 6, mx: 'sprh' }, o = { k: 'rail', lv: 8, mx: 'paaaa' }; assert.ok(mixWhy(a, o, 'a')); assert.equal(mixWhy({ ...a, mx: 'sp' }, o, 'a'), ''); assert.ok(mixCost({ ...a, mx: 's' }, { ...o, mx: 'pppp' }, 'p') > mixCost({ ...a, mx: 's' }, { ...o, mx: 'phhhh' }, 'h')); assert.ok(MIX_COST.p > MIX_COST.h); assert.ok(mixCost({ ...a, lv: 12 }, o, 'a') > mixCost({ ...a, lv: 6 }, o, 'a'));
  let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 400; i++) { const k = WEAPONS[i % 11]; let lv = 1, mx = PARTS[k].el; while (lv < 20) { lv++; if (R() < 0.3) { const k2 = WEAPONS[Math.floor(R() * 11)], b = { k: k2, lv: 20, mx: rollMix(k2, 20, R) }, e = trKeys(b.mx).find((e) => !mixWhy({ k, lv, mx }, b, e)); if (e) mx = mixIn({ k, lv, mx }, b, e); } while (mustPick(k, lv, mx)) { const L = EL_KEYS.filter((e) => canTrait(k, lv, mx, e)); mx = addEl(mx, L[Math.floor(R() * L.length)]); } assert.equal(mixOf(k, lv, mx), mx); assert.ok(trKeys(mx).length <= 4 && trKeys(mx).every((e) => trN(mx, e) <= 5), mx); } }
});
