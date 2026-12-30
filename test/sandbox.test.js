// VERSION: v8.1.0 — 2026-12-30 — 테스트 설정(상대 수·정지·얻기·무적·거절)과 바다 3D 모델 검증(신규)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { PARTS, PART_KEYS, MOBS, ITEM_KEYS, BOXES } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');

const slots = () => Array.from({ length: 20 }, (_, i) => ({ name: `P${i}`, cls: ['warrior', 'mage', 'archer'][i % 3], bot: i > 0 }));
const mk = (o = {}) => new Game(slots(), { seed: 9, sandbox: true, ...o });
const run = (g, s) => { for (let i = 0; i < s * 30; i++) { g.step(); g.flushEvents(); } };
const T = (g, o) => g.cmd(0, { c: 'test', ...o });
const live = (g) => g.players.filter((p) => !p.off).length - 1;

test('테스트 설정은 혼자 하기(sandbox)에서만 되고, 켜지 않은 판에서는 아무것도 바꾸지 않는다', () => {
  const g = mk({ sandbox: false, test: { foes: 0, foeMove: 'stop', mobs: 'none' } }), p = g.players[0], gold = p.gold;
  assert.equal(live(g), 19); assert.ok(g.mobs.length > 0);
  for (const o of [{ a: 'gold' }, { a: 'god', on: true }, { a: 'part', k: 'cannon' }, { a: 'foes', n: 0 }, { a: 'mobs', v: 'none' }]) assert.equal(T(g, o), false, o.a);
  assert.equal(p.gold, gold); assert.ok(!p.god); assert.equal(live(g), 19); assert.equal(g.tested, false);
});

test('상대 수: 0~19명으로 정해지고, 뺀 상대는 되살아나지 않으며, 다시 늘릴 수 있다', () => {
  const g = mk({ test: { foes: 0 } }); assert.equal(live(g), 0); assert.ok(g.tested);
  run(g, 40); assert.equal(g.players.filter((p) => p.bot && p.state === 'alive').length, 0, '부활 시간이 지나도 없다'); assert.equal(g.snapshot(0).P.length, 1);
  assert.ok(T(g, { a: 'foes', n: 5 })); run(g, 1); assert.equal(live(g), 5); assert.equal(g.players.filter((p) => p.bot && p.state === 'alive').length, 5);
  T(g, { a: 'foes', n: 999 }); assert.equal(live(g), 19); T(g, { a: 'foes', n: -3 }); assert.equal(live(g), 0); T(g, { a: 'foes', n: 'x' }); assert.ok(live(g) >= 0 && live(g) <= 19);
  assert.equal(mk().tested, false, '기본 설정이면 기록에 남는 판');
});

test('상대 정지: 움직이지도 쏘지도 않고, 행동으로 바꾸면 다시 움직인다. 불러온 상대는 가까이 온다', () => {
  const g = mk({ test: { foeMove: 'stop', mobs: 'none' } }), p = g.players[0]; g.objs = []; T(g, { a: 'god', on: true }); T(g, { a: 'gather' });
  const B = g.players.slice(1); for (const b of B) assert.ok(Math.hypot(b.x - p.x, b.z - p.z) < 60 || Math.abs(b.x - p.x) > 100, '가까이');
  for (const q of [...p.parts]) if (['weapon', 'util'].includes(PARTS[q[1].k].type)) p.parts.delete(q[0]); g.recalc(p);
  run(g, 1); const at = B.map((b) => [b.x, b.z]); let shots = 0; for (let i = 0; i < 300; i++) { g.step(); shots += g.events.filter((e) => e.e === 'shot').length; g.flushEvents(); }
  B.forEach((b, i) => assert.ok(Math.hypot(b.x - at[i][0], b.z - at[i][1]) < 0.5, `${i}`)); assert.equal(shots, 0);
  T(g, { a: 'foeMove', v: 'act' }); run(g, 5); assert.ok(B.filter((b, i) => Math.hypot(b.x - at[i][0], b.z - at[i][1]) > 1).length > 10);
});

test('몬스터: 정지하면 제자리, 없음이면 0마리로 유지되고, 행동이면 다시 채워진다', () => {
  const g = mk({ test: { foes: 0, mobs: 'stop' } }); g.players[0].god = true; const m = g.mobs.slice(0, 200), at = m.map((q) => [q.x, q.z]); run(g, 3);
  m.forEach((q, i) => assert.ok(Math.hypot(q.x - at[i][0], q.z - at[i][1]) < 0.01));
  T(g, { a: 'mobs', v: 'none' }); run(g, 10); assert.equal(g.mobs.length, 0); T(g, { a: 'mobs', v: 'act' }); run(g, 20); assert.ok(g.mobs.length > 0);
});

test('얻기: 모든 부품·아이템·상자를 얻고, 모르는 이름은 거절하며, 무적이면 피해를 받지 않는다', () => {
  const g = mk({ test: { foes: 1, foeMove: 'stop', mobs: 'none' } }), p = g.players[0]; g.objs = []; p.auto = false;
  const have = (k) => Object.entries(p.inv).filter(([h]) => h.startsWith(`${k}:`)).reduce((a, b) => a + b[1], 0) + [...p.parts.values()].filter((q) => q.k === k).length;
  for (const k of PART_KEYS) { if (k === 'core') { assert.equal(T(g, { a: 'part', k }), false); continue; } const n = have(k); assert.ok(T(g, { a: 'part', k, lv: 1 }), k); assert.ok(have(k) > n, k); }
  T(g, { a: 'part', k: 'cannon', lv: 5 }); assert.ok(p.inv['cannon:5'] || [...p.parts.values()].some((q) => q.k === 'cannon' && q.lv === 5));
  for (const k of ITEM_KEYS) { const n = p.items[k] || 0; assert.ok(T(g, { a: 'item', k })); assert.equal(p.items[k], n + 1, k); }
  for (const k of Object.keys(BOXES)) assert.ok(T(g, { a: 'box', k }), k);
  for (const o of [{ a: 'part', k: '__proto__' }, { a: 'part', k: 'nope' }, { a: 'item', k: 'constructor' }, { a: 'box', k: 'x' }, { a: 'zzz' }, {}]) assert.equal(T(g, o), false, JSON.stringify(o));
  const gold = p.gold, n = p.n; T(g, { a: 'gold' }); assert.equal(p.gold, gold + 1000); T(g, { a: 'level' }); assert.equal(p.n, n + 1); T(g, { a: 'ult' }); assert.equal(p.ult, 100);
  const c = [...p.parts.values()].find((q) => q.k === 'core'), foe = g.players[1]; foe.x = p.x + 6; foe.z = p.z;
  T(g, { a: 'heal' }); T(g, { a: 'god', on: true }); const h = c.hp; g.hitCar(p, 1e6, foe, c); assert.equal(c.hp, h); assert.equal(p.state, 'alive'); T(g, { a: 'god', on: false }); assert.ok(!p.god); assert.ok(g.tested);
});

test('바다 3D 모델: 모든 부품·괴물·맵 요소·아이템에 올바른 모델이 있다', async () => {
  const M = await import('../public/js/models.js'), S = await import('../public/sea/models3d.js'), land = Object.keys(M.OBJ_MODEL), items = Object.keys(M.ITEM_MODEL); S.applyModels();
  const ok = (L, n) => { assert.ok(L?.length, n); for (const b of L) { assert.ok(b.length >= 7 && b.length <= 8, n); for (const v of b.slice(0, 6)) assert.ok(Number.isFinite(v), n); assert.match(b[6], /^#[0-9a-f]{3}([0-9a-f]{3})?$/i, n); } };
  for (const k of PART_KEYS) { const m = M.PART_MODEL[k]; assert.ok(m, k); ok([...(m.base || []), ...(m.top || []), ...(m.spin || [])], k); }
  for (const k of Object.keys(MOBS)) ok(M.MOB_MODEL[k], k); for (const k of land) ok(M.OBJ_MODEL[k], k); for (const k of items) assert.ok(M.ITEM_MODEL[k], k);
  ok(S.harborBoxes(), 'harbor'); for (const L of [[[0, 0]], [[0, 0], [1, 0], [0, 1], [-1, -1]]]) ok(S.shipBoxes(L, '#ffffff'), 'ship');
});
