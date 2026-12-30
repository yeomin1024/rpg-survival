// VERSION: v8.2.0 — 2026-12-30 — 배 모양 본체: 칸 순서, 갑판 위 배치 규칙, 성장 단계, 선체가 갑판을 품는지, 물에 뜨는지(신규)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { SHIP_CELLS, CELLS, cellsOf, bodyN, boxOf, bodyOf, whyNot, autoSpot, inBody, loose, key } from '../public/shared/build.js';
import { PARTS, PART_KEYS, RULES, SHIP_AT, SHIP_NAMES, shipStage, bodyGain } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (o = {}) => new Game([{ name: 'a', cls: 'warrior' }, { name: 'b', cls: 'mage' }], { seed: 4, hull: 'ship', ...o });
const M = (n) => Object.assign(new Map(), { body: n - 9, ship: true });

test('배 갑판: 121칸이 겹치지 않고, 어느 크기에서나 이어져 있으며, 폭보다 길고 앞이 좁다', () => {
  assert.equal(SHIP_CELLS.length, RULES.maxBody); assert.equal(new Set(SHIP_CELLS.map(String)).size, RULES.maxBody); assert.equal(CELLS.length, RULES.maxBody);
  assert.deepEqual(SHIP_CELLS.slice(0, 9).map(String).sort(), CELLS.slice(0, 9).map(String).sort(), '시작 갑판은 똑같이 3×3');
  for (let n = 9; n <= 121; n++) {
    const L = cellsOf(M(n)), S = new Set(L.map(String)), Q = ['0,0'], seen = new Set(Q); while (Q.length) { const [x, z] = Q.pop().split(',').map(Number); for (const c of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]].map(String)) if (S.has(c) && !seen.has(c)) { seen.add(c); Q.push(c); } }
    assert.equal(seen.size, n, `${n}칸이 이어짐`); const [x0, x1, z0, z1] = boxOf(M(n)); assert.ok(z1 - z0 > x1 - x0, `${n}칸: 길다`);
    const w = (z) => L.filter((c) => c[1] === z).length; if (n >= 42) assert.ok(w(Math.max(...L.map((c) => c[1]))) < w(0), '앞이 좁다');
  }
});

test('배치 규칙: 부품은 갑판 위에만, 부력통은 밑에만, 충각은 뱃머리에만. 육지판 규칙은 그대로', () => {
  const m = M(30); m.set(key(0, 1, 0), { x: 0, y: 1, z: 0, k: 'core', lv: 1, hp: 1 });
  assert.equal(whyNot(m, 'frame', 1, 1, 1), null); assert.ok(whyNot(m, 'frame', 3, 0, 0), '옆면에 못 단다'); assert.ok(whyNot(m, 'cannon', 3, 1, 0), '갑판 밖'); assert.equal(whyNot(m, 'hover', 1, -1, 1), null); assert.ok(whyNot(m, 'hover', 1, 1, 1));
  let z = 0; while (inBody(m, 0, 0, z)) z++; assert.equal(whyNot(m, 'ram', 0, 0, z), null); assert.ok(whyNot(m, 'ram', 0, 1, 1)); assert.ok(whyNot(m, 'ram', 0, 0, -9));
  m.set(key(1, 1, 0), { x: 1, y: 1, z: 0, k: 'frame', lv: 1, hp: 1 }); m.set(key(1, 2, 0), { x: 1, y: 2, z: 0, k: 'frame', lv: 1, hp: 1 }); assert.equal(whyNot(m, 'mg', 1, 3, 0), null, '블록 위로 쌓기');
  const land = new Map(); land.body = 0; assert.equal(whyNot(land, 'frame', 2, 0, 0), null); assert.equal(whyNot(land, 'ram', 0, 0, 2), null); assert.deepEqual(boxOf(land), [-1, 1, -1, 1]); assert.deepEqual(bodyOf(land), [1, 1]);
  for (const n of [9, 27, 60]) for (const k of PART_KEYS) if (k !== 'core') { const q = M(n); q.set(key(0, 1, 0), { x: 0, y: 1, z: 0, k: 'core', lv: 1, hp: 1 }); const s = autoSpot(q, k); assert.ok(s, `${k} 자동 장착`); assert.equal(whyNot(q, k, ...s), null); }
});

test('성장: 정해진 레벨에서 배 단계가 올라 알림이 가고, 칸 수는 육지판과 같으며, 부품이 떨어지지 않는다', () => {
  assert.equal(SHIP_NAMES.length, SHIP_AT.length); for (let i = 0; i < 6; i++) { assert.equal(shipStage(SHIP_AT[i]), i); if (i) assert.equal(shipStage(SHIP_AT[i] - 1), i - 1); }
  const run = (hull) => { const g = mk({ hull, sandbox: true, test: { foes: 0, mobs: 'none' } }), p = g.players[0], seen = []; g.objs = []; p.god = true; for (let i = 0; i < 19; i++) { g.cmd(0, { c: 'test', a: 'level' }); g.cmd(0, { c: 'test', a: 'part', k: ['ram', 'saw', 'mg', 'iron'][i % 4], lv: 1 }); for (let t = 0; t < 40; t++) { g.step(); for (const e of g.events) if (e.e === 'msg' && /커졌습니다/.test(e.m)) seen.push(e.m); g.flushEvents(); } assert.equal(loose(p.parts).length, 0); } return { n: bodyN(p.parts), seen, p, s: g.snapshot(0, true) }; };
  const a = run('ship'), b = run('land'); assert.equal(a.n, b.n); assert.equal(a.n, 9 + Array.from({ length: 19 }, (_, i) => bodyGain(i + 1)).reduce((x, y) => x + y, 0));
  assert.deepEqual(a.seen.map((m) => SHIP_NAMES.findIndex((n) => m.includes(n))), [1, 2, 3, 4, 5]); assert.equal(b.seen.length, 0); assert.equal(a.s.ship, 1); assert.equal(b.s.ship, 0);
  for (const q of a.p.parts.values()) if (PARTS[q.k].type !== 'lift' && q.k !== 'ram') assert.ok(q.y >= 1 && inBody(a.p.parts, q.x, 0, q.z), `${q.k} 는 갑판 위`);
});

test('온라인 방: 방을 만든 사람의 판에 따라 본체 모양이 정해지고, 모르는 값은 네모 본체로 처리한다', async () => {
  const { Room } = await import('../server/room.js'); for (const [v, w] of [['ship', 'ship'], [undefined, 'land'], ['<x>', 'land']]) assert.equal(new Room('1234', 'normal', () => {}, v).hull, w);
});

test('선체: 모든 크기와 단계에서 갑판 칸을 품고, 뱃전은 물 위에, 바닥은 물 밑에 있다. 단계가 오를수록 커진다', async () => {
  const { lines, ship } = await import('../public/sea/ship3d.js'); let old = 0;
  for (let s = 0; s < 6; s++) for (const n of [9, 15, 24, 30, 36, 42, 57, 84, 121]) { const C = SHIP_CELLS.slice(0, n), L = lines(C, s); for (const [x, z] of C) assert.ok(Math.min(L.at(z - 0.5), L.at(z + 0.5)) >= Math.abs(x) + 0.5, `${s}단계 ${n}칸 ${x},${z}`); assert.ok(L.wl < 0.5 && L.wl - L.dr < L.wl); }
  let body = 9; for (let lv = 1; lv <= 20; lv++) { if (lv > 1) body += bodyGain(lv - 1); const s = shipStage(lv), o = ship(SHIP_CELLS.slice(0, body), '#ff0000', s), v = o.hl * o.B * (o.fb + o.dr); assert.ok(v >= old * 0.97, `레벨 ${lv}`); old = Math.max(old, v); for (const g of [o.geo, o.rig]) for (const q of g.attributes.position.array) assert.ok(Number.isFinite(q)); }
});

test('물: 높이 식이 유한하고 시간에 따라 흐르며, 보이는 물마루와 어긋나지 않는다', async () => {
  const { heightAt } = await import('../public/sea/water.js'); let lo = 9, hi = -9; for (let i = 0; i < 4000; i++) { const h = heightAt(i * 3.7 - 5000, i * 1.9, i * 0.37); assert.ok(Number.isFinite(h)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  assert.ok(hi > 0.4 && hi < 0.8 && lo < -0.4 && lo > -0.8, `${lo}~${hi}`); assert.notEqual(heightAt(5, 5, 1).toFixed(3), heightAt(5, 5, 2).toFixed(3));
});
