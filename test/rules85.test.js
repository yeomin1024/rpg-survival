// VERSION: v8.5.0 — 2026-12-30 — 사거리 상한, 겹침, 레벨별 크기, 꾸러미 제한, 돌진 게이지, 상점 대기 시간
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { PARTS, WEAPONS, RULES, REACH, TIERS, BUNDLE, bundleRec, bundleCap, reachCap, sizeAt, lightLim, lightOf, shopCd, rangeAt, bodyGain, wd } from '../public/shared/data.js';
import { cellsOf, hullLines, key } from '../public/shared/build.js';
import { setLogLevel } from '../public/shared/log.js';

setLogLevel('SILENT');
const mk = (n = 2, o = {}) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: ['warrior', 'mage', 'archer'][i % 3] })), { seed: 5, hull: 'ship', ...o }); g.objs = []; g.mobs = []; g.spawn = () => {}; g.players.forEach((p, i) => { p.x = i * 90 - 60; p.z = 0; p.a = 0; }); return g; };
const run = (g, s, f) => { for (let i = 0; i < s * 30; i++) { g.mobs = []; f?.(i); g.step(); g.flushEvents(); } }, level = (g, p, lv) => { while (p.n + 1 < lv) { p.n++; g.growBody(p, bodyGain(p.n)); } g.recalc(p); };

test('원거리 사거리는 28칸을 넘지 않고 무기끼리의 순서는 그대로다', () => {
  const far = WEAPONS.filter((k) => !PARTS[k].mel && PARTS[k].range); for (let n = 0; n < 40; n++) { const L = far.map((k) => [PARTS[k].range, reachCap(PARTS[k].range * rangeAt(n))]).sort((a, b) => a[0] - b[0]); for (let i = 1; i < L.length; i++) assert.ok(L[i][1] >= L[i - 1][1]); assert.ok(L.at(-1)[1] <= REACH.max); }
  assert.equal(reachCap(12), 12); const g = mk(), p = g.players[0]; assert.ok(p.reach > 0 && p.reach <= REACH.max + p.br); assert.ok(Math.abs(g.snapshot(0, true).P[0][15] - p.reach) < 0.06, '화면에 넘기는 값');
});
test('레벨마다 배 전체가 커지고 충돌 범위도 같이 커진다', () => {
  for (let n = 1; n <= 30; n++) { assert.ok(sizeAt(n) > sizeAt(n - 1)); const a = hullLines(49, n), b = hullLines(49, n + 1); assert.ok((b.zb - b.zs) * sizeAt(n) > (a.zb - a.zs) * sizeAt(n - 1), `${n}`); } assert.ok(sizeAt(99) <= 1.6);
  const g = mk(), p = g.players[0], L = []; for (let lv = 1; lv <= 14; lv++) { level(g, p, lv); const H = p.H; L.push([(H.zb - H.zs) * p.sz, (H.zb - H.zs) * H.B * p.sz ** 2]); for (const [x, z] of cellsOf(p.parts)) assert.ok(H.at(z) >= Math.abs(x) + 0.5, '갑판 칸은 선체 안'); const [x, z] = g.world(p, 1, 2), q = g.local(p, x, z); assert.ok(Math.abs(q[0] - 1) + Math.abs(q[1] - 2) < 1e-6); } for (let i = 1; i < L.length; i++) assert.ok(L[i][0] > L[i - 1][0] && L[i][1] > L[i - 1][1], '길이와 넓이가 레벨마다 커진다');
});
test('배끼리, 배와 보물섬은 겹치지 않는다', () => {
  for (const [a0, a1, off] of [[0, 0, 0.3], [1.2, 0, 2], [0.4, 2.9, 1], [Math.PI / 2, 0, 3]]) {
    const g = mk(); const [p, q] = g.players; level(g, p, 9); level(g, q, 4); p.x = p.z = 0; q.x = off; q.z = 1; p.a = a0; q.a = a1; assert.ok(g.overlap(p, q)); g.bump(); run(g, 0.5); const o = g.overlap(p, q); assert.ok(!o || o[0] < 0.05, `남은 겹침 ${o?.[0]}`); assert.ok(Math.hypot(wd(p.x - q.x), wd(p.z - q.z)) < 40);
  }
  const g = mk(1), p = g.players[0]; const o = g.addObj('mid', { x: p.x, z: p.z + 12, g: 0 }); p.fuel = 100; for (let i = 0; i < 90; i++) { g.mobs = []; g.setInput(0, { mx: 0, mz: 1 }); g.step(); } assert.ok(g.edge(p, o.x, o.z) >= RULES.solid.mid - 0.05); assert.equal(g.nearBundle(p), o, '멈춘 자리에서 풀 수 있다');
});
test('낮은 단계 꾸러미는 전투력이 높으면 풀 수 없다', () => {
  for (const t of ['mid', 'boss']) { for (let i = 0; i < TIERS.length - 1; i++) { assert.ok(bundleCap(t, i) > bundleRec(t, i + 1), '다음 단계 권장까지는 풀 수 있다'); assert.ok(bundleCap(t, i + 1) > bundleCap(t, i)); } assert.equal(bundleCap(t, TIERS.length - 1), Infinity); }
  const g = mk(1), p = g.players[0], put = (tier) => { g.objs = []; return g.addObj('mid', { x: p.x + p.br, z: p.z, g: tier }); }, use = () => g.cmd(0, { c: 'use' });
  let o = put(0); p.power = bundleCap('mid', 0) + 1; assert.ok(!use()); assert.ok(g.objs.includes(o)); assert.equal(g.snapshot(0, true).my.bu[1], 1); assert.ok(g.events.some((e) => e.e === 'msg' && /전투력/.test(e.m)));
  p.power = bundleCap('mid', 0); assert.ok(use()); assert.ok(!g.objs.includes(o)); o = put(4); p.power = 1e6; assert.ok(use(), '마지막 단계는 제한 없음');
});
test('돌진 게이지: 누르는 동안 줄고 쉬면 찬다. 바닥나면 다시 찰 때까지 못 쓴다', () => {
  const g = mk(1), p = g.players[0], go = () => g.setInput(0, { mx: 0, mz: 1 }); go(); run(g, 1, go); const v0 = Math.hypot(p.vx, p.vz); assert.ok(g.cmd(0, { c: 'boost', on: true })); run(g, 0.5, go); assert.ok(p.fuel < 95 && Math.hypot(p.vx, p.vz) > v0 * 1.2); g.cmd(0, { c: 'boost', on: false }); run(g, 0.4, go); assert.ok(p.boost <= 0); const f = p.fuel; run(g, 2, go); assert.ok(p.fuel > f + 10);
  p.fuel = 100; g.cmd(0, { c: 'boost', on: true }); run(g, 6, go); assert.equal(p.hold, false); assert.ok(p.boost <= 0 && p.fuel < 100); p.fuel = RULES.boostMin - 1; assert.equal(g.cmd(0, { c: 'boost', on: true }), false); assert.ok(!('bc' in g.snapshot(0, true).my));
});
test('기준보다 가벼울수록 빠르고 돌진을 오래 쓴다. 부스터도 게이지를 아낀다', () => {
  for (const n of [0, 5, 12]) { const m = lightLim(n); assert.equal(lightOf(n, m), 0); assert.equal(lightOf(n, m + 20), 0); assert.ok(lightOf(n, m * 0.7) > lightOf(n, m * 0.9)); assert.equal(lightOf(n, m * 0.3), 1); }
  const g = mk(1), p = g.players[0], burn = (light, boost) => { p.st.light = light; p.st.boost = boost; p.fuel = 100; p.hold = true; p.boost = 0.1; p.dash = [0, 1]; let t = 0; while (p.hold && t < 900) { g.stepBoost(p, 1, 1 / 30); t++; } return t / 30; };
  const a = burn(0, 0), b = burn(1, 0), c = burn(0, 0.4); assert.ok(a > 1.2 && b > a * 1.8 && c > a * 1.3, `${a} ${b} ${c}`);
});
test('상점 대기: 낮은 레벨은 없고 레벨이 오를수록 길어지며 45초를 넘지 않는다', () => {
  assert.deepEqual([0, 1, 2].map(shopCd), [0, 0, 0]); for (let n = 3; n < 40; n++) assert.ok(shopCd(n) >= shopCd(n - 1) && shopCd(n) <= 45); assert.equal(shopCd(39), 45);
  const g = mk(1), p = g.players[0]; g.enterLounge(p); g.leaveLounge(p); assert.ok(p.shopT <= g.time); assert.ok(g.cmd(0, { c: 'warp' })); p.warp = 0; level(g, p, 10); g.enterLounge(p); g.leaveLounge(p); assert.ok(!g.cmd(0, { c: 'warp' })); assert.ok(g.snapshot(0, true).my.sc > 0); p.shopT = 0; assert.ok(g.cmd(0, { c: 'warp' }));
});
