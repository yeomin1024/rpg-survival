// VERSION: v13.0.0 — 2027-01-01 — 꾸러미는 레벨 범위로 바로 친다
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { PARTS, WEAPONS, RULES, REACH, TIERS, inTier, tierText, reachCap, sizeAt, lightOf, rangeAt, bodyGain, wd } from '../public/shared/data.js';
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
  const g = mk(1), p = g.players[0]; const o = g.addObj('mid', { x: p.x, z: p.z + 12, g: 0 }); p.fuel = 100; for (let i = 0; i < 90; i++) { g.mobs = []; g.setInput(0, { mx: 0, mz: 1 }); g.step(); } assert.ok(g.edge(p, o.x, o.z) >= RULES.solid.mid - 0.05);
});
test('꾸러미: 레벨 범위가 맞으면 쏘는 즉시 대장이 나와 맞고, 범위 밖이면 저절로도 눌러서도 치지 못한다', () => {
  for (let lv = 1; lv <= 60; lv++) assert.ok(TIERS.some((_, i) => inTier(i, lv)), `Lv.${lv} 가 칠 수 있는 꾸러미가 있다`); for (let i = 1; i < TIERS.length; i++) assert.ok(TIERS[i].lv[0] > TIERS[i - 1].lv[0] && TIERS[i].lv[1] > TIERS[i - 1].lv[1]); assert.equal(tierText(0), 'Lv.1~4'); assert.equal(tierText(4), 'Lv.15+');
  const go = (g) => { for (let i = 0; i < 20; i++) g.step(); g.events = []; }, set = (lv, tier, t = 'mid') => { const g = mk(1), p = g.players[0]; level(g, p, lv); for (const [h, q] of p.parts) if (PARTS[q.k].type === 'weapon') p.parts.delete(h); p.parts.set('0,1,2', { x: 0, y: 1, z: 2, k: 'mg', lv: 1, hp: 1 }); g.recalc(p); p.x = p.z = p.a = 0; return [g, p, g.addObj(t, { x: 0, z: p.br + 6, g: tier })]; };
  for (const t of ['mid', 'boss']) { const [g, p, o] = set(2, 0, t); go(g); assert.ok(!g.objs.includes(o), '저절로 친다'); assert.ok(g.mobs.length >= 13); const m = g.mobs.find((q) => q.bundle === t); assert.ok(m.hp < m.mhp, '나오자마자 맞는다'); assert.ok(p.state === 'alive'); }
  for (const [lv, tier] of [[9, 0], [1, 2]]) { const [g, p, o] = set(lv, tier); go(g); assert.ok(g.objs.includes(o)); g.events = []; assert.equal(g.cmd(0, { c: 'target', k: 'obj', id: o.id }), false); assert.ok(g.events.some((e) => e.e === 'msg' && e.m.includes(tierText(tier)))); assert.equal(p.focus, null); }
  const [g, p, o] = set(7, 2); assert.ok(g.cmd(0, { c: 'target', k: 'obj', id: o.id })); assert.deepEqual(g.snapshot(0).my.tg, [2, o.id]); go(g); assert.equal(p.focus.bundle, 'mid', '대장을 이어서 노린다'); assert.equal(g.cmd(0, { c: 'use' }), false);
});
test('돌진 게이지: 누르는 동안 줄고 쉬면 찬다. 바닥나면 다시 찰 때까지 못 쓴다', () => {
  const g = mk(1), p = g.players[0], go = () => g.setInput(0, { mx: 0, mz: 1 }); go(); run(g, 1, go); const v0 = Math.hypot(p.vx, p.vz); assert.ok(g.cmd(0, { c: 'boost', on: true })); run(g, 0.5, go); assert.ok(p.fuel < 95 && Math.hypot(p.vx, p.vz) > v0 * 1.2); g.cmd(0, { c: 'boost', on: false }); run(g, 0.4, go); assert.ok(p.boost <= 0); const f = p.fuel; run(g, 2, go); assert.ok(p.fuel > f + 10);
  p.fuel = 100; g.cmd(0, { c: 'boost', on: true }); run(g, 6, go); assert.equal(p.hold, false); assert.ok(p.boost <= 0 && p.fuel < 100); p.fuel = RULES.boostMin - 1; assert.equal(g.cmd(0, { c: 'boost', on: true }), false); assert.ok(!('bc' in g.snapshot(0, true).my));
});
test('빈칸이 많을수록 빠르고 돌진을 오래 쓴다. 부스터도 게이지를 아낀다', () => {
  for (const n of [21, 60, 121]) { assert.equal(lightOf(n, n), 0); assert.ok(lightOf(n * 0.6, n) > lightOf(n * 0.8, n)); assert.equal(lightOf(n * 0.3, n), 1); }
  const g = mk(1), p = g.players[0], burn = (light, boost) => { p.st.light = light; p.st.boost = boost; p.fuel = 100; p.hold = true; p.boost = 0.1; p.dash = [0, 1]; let t = 0; while (p.hold && t < 900) { g.stepBoost(p, 1, 1 / 30); t++; } return t / 30; };
  const a = burn(0, 0), b = burn(1, 0), c = burn(0, 0.4); assert.ok(a > 1.2 && b > a * 1.8 && c > a * 1.3, `${a} ${b} ${c}`);
});
