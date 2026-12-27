// VERSION: v3.0.0 — 2026-12-27 — 차량 조립·전투·보급 규칙 검증 (전면 재작성)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { key, whyNot, autoSpot, loose } from '../public/shared/build.js';
import { PARTS, PART_KEYS, RULES, GRADES, WEAPONS, UTILS, need, CLASS_KEYS } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');

const mk = (cls = ['warrior', 'mage', 'archer', 'mage'], o = {}) => new Game(cls.map((c, i) => ({ name: `P${i}`, cls: c })), { seed: 5, ...o });
const quiet = (g) => { g.mobs = []; g.spawn = () => {}; g.gateTick = () => {}; return g; };
const run = (g, s, f) => { for (let i = 0; i < s * 30; i++) { f?.(); g.step(); g.flushEvents(); } };
const clearDist = (g) => g.players.forEach((p, i) => { p.x = -80 + i * 50; p.z = 0; });
const strip = (p, g) => { for (const [h, q] of p.parts) if (['weapon', 'util'].includes(PARTS[q.k].type)) p.parts.delete(h); g.recalc(p); };

test('기본 기지는 코어와 바퀴 4개로 시작하고 달린다', () => {
  const g = quiet(mk()); clearDist(g);
  for (const p of g.players) { assert.equal([...p.parts.values()].filter((q) => q.k === 'wheel').length, 4); assert.equal(loose(p.parts).length, 0); }
  const p = g.players[0], x = p.x; g.setInput(0, { mx: 1, mz: 0 }); run(g, 2); assert.ok(p.x > x + 8, `${p.x - x}`);
  g.setInput(0, { mx: NaN, mz: 1e9 }); assert.deepEqual(p.inp, { mx: 0, mz: 1 });
});

test('조립 규칙: 바퀴·충각·무기 자리, 보관함과 고철, 코어 보호', () => {
  const g = quiet(mk()), p = g.players[0]; strip(p, g); p.inv = {}; p.scrap = 100;
  assert.ok(whyNot(p.parts, 'wheel', 0, 1, 0)); assert.ok(whyNot(p.parts, 'mg', 0, 3, 0)); assert.ok(whyNot(p.parts, 'ram', 0, 1, 0)); assert.equal(whyNot(p.parts, 'ram', 0, 0, 3), null); assert.ok(whyNot(p.parts, 'mg', 0.5, 1, 0)); assert.ok(whyNot(p.parts, 'constructor', 0, 1, 0));
  assert.equal(g.cmd(0, { c: 'place', k: 'mg', lv: 1, x: 0, y: 1, z: 0 }), false, '없는 무기');
  p.inv = { 'mg:1': 2 }; assert.ok(g.cmd(0, { c: 'place', k: 'mg', lv: 1, x: 0, y: 1, z: 0 })); assert.ok(g.cmd(0, { c: 'place', k: 'mg', lv: 1, x: 0, y: 1, z: 0 }), '같은 등급 겹치면 합성'); assert.equal(p.parts.get('0,1,0').lv, 2); assert.deepEqual(p.inv, {});
  const s = p.scrap; assert.ok(g.cmd(0, { c: 'place', k: 'frame', lv: 1, x: 0, y: 0, z: -2 })); assert.equal(p.scrap, s - PARTS.frame.cost); assert.equal(p.parts.get('0,0,-2').hp <= p.parts.get('0,0,-2').mhp * 0.51, true);
  assert.equal(g.cmd(0, { c: 'remove', x: 0, y: 0, z: 0 }), false); for (const m of [{ c: 'place' }, { c: 'place', k: 'core', x: 1, y: 1, z: 1 }, { c: 'pick', i: 'x' }, { c: '__proto__' }, { c: 'place', k: 'mg', lv: 99, x: 0, y: 1, z: 1 }]) assert.equal(g.cmd(0, m), false);
});

test('블록이 부서지면 이어진 부품이 떨어져 나가 주울 수 있다', () => {
  const g = quiet(mk()), p = g.players[0]; strip(p, g);
  p.parts.set('0,0,3', { x: 0, y: 0, z: 3, k: 'mg', lv: 2, hp: 1 }); g.recalc(p); p.parts.get('0,0,2').hp = 0.1; p.inv0 = 0;
  g.drops = []; const [x, z] = g.world(p, 0, 2.4), R = g.R; g.R = () => 0; g.hitCar(p, x, z, 5, null); g.R = R;
  assert.ok(!p.parts.has('0,0,2') && !p.parts.has('0,0,3')); assert.ok(g.drops.some((d) => d.k === 'mg' && d.lv === 2));
});

test('무게와 균형: 무거우면 느리고, 한쪽 바퀴를 잃으면 쏠린다', () => {
  const g = quiet(mk()), p = g.players[0], v = p.st.top; for (let i = 0; i < 8; i++) { const s = autoSpot(p.parts, 'steel'); p.parts.set(key(...s), { x: s[0], y: s[1], z: s[2], k: 'steel', lv: 1, hp: 1 }); }
  g.recalc(p); assert.ok(p.st.top < v * 0.85); const q = g.players[1]; assert.ok(Math.abs(q.st.pull) < 0.05); q.parts.delete('2,0,1'); q.parts.delete('2,0,-1'); g.recalc(q); assert.ok(q.st.pull < -0.3);
});

test('모든 무기가 몬스터에게 피해를 주고, 3등급 무기는 짝 부품 옆에서 각성한다', () => {
  for (const k of WEAPONS.filter((w) => PARTS[w].dmg)) {
    const g = quiet(mk()), p = g.players[2]; clearDist(g); strip(p, g); p.parts.set('1,1,0', { x: 1, y: 1, z: 0, k, lv: 3, hp: 1 }); p.a = 0; g.recalc(p); assert.equal(p.guns[0].evo, false);
    const m = g.addMob('orc', p.x + 3.3, p.z, 0); m.hp = m.mhp = 1e6; m.d = { ...m.d, spd: 0, boss: true }; run(g, 3); assert.ok(m.hp < 1e6, k); const d1 = 1e6 - m.hp;
    p.parts.set('1,1,1', { x: 1, y: 1, z: 1, k: PARTS[k].evo, lv: 1, hp: 1 }); g.recalc(p); assert.equal(p.guns[0].evo, true, k); m.hp = 1e6; run(g, 3); assert.ok(1e6 - m.hp > d1 * 1.2, `${k} ${d1} ${1e6 - m.hp}`);
  }
});

test('보급: 고철로 카드 3장, 고르면 장착되거나 합성된다', () => {
  const g = quiet(mk()), p = g.players[1]; clearDist(g); g.drop({ t: 'scrap', v: need(0) }, p.x, p.z); run(g, 1); assert.equal(p.cards?.length, 3); assert.equal(new Set(p.cards.map((c) => c.k)).size, 3);
  p.cards = [{ t: 'part', k: 'tesla', lv: 1, n: 1 }]; g.cmd(1, { c: 'pick', i: 0 }); assert.ok([...p.parts.values()].some((q) => q.k === 'tesla' && q.lv === 2)); assert.equal(p.cards, null);
  p.auto = false; g.give(p, 'mg', 1); assert.equal(p.inv['mg:1'], 1); p.auto = true; g.cmd(1, { c: 'mountAll' }); assert.deepEqual(p.inv, {});
  for (let i = 0; i < 60; i++) for (const c of g.genCards(p, i % 2)) assert.ok(c.t === 'relic' || (PART_KEYS.includes(c.k) && c.lv >= 1 && c.lv <= 5));
});

test('자동 장착은 과적으로 멈추지 않는다', () => { const g = quiet(mk()), p = g.players[0]; p.scrap = 0; for (let i = 0; i < 40; i++) g.give(p, ['steel', 'cannon', 'engine', 'frame'][i % 4], 1); assert.ok(p.st.top > 5, `${p.st.top}`); assert.ok(Object.keys(p.inv).length); });

test('유저 대전: 보호 시간에는 무피해, 이후 격파하면 부품이 떨어지고 마지막 생존자가 이긴다', () => {
  const g = quiet(mk()), [a, b, c, d] = g.players; clearDist(g); a.x = b.x - 6; run(g, 3); assert.equal(b.hurtT, -99);
  g.time = RULES.safe; run(g, 0.2); for (const p of g.players) p.inv0 = 0; g.core(b).hp = 1; for (const q of [...b.parts.keys()]) if (q !== '0,0,0') b.parts.delete(q); g.recalc(b); b.inv = { 'mg:2': 2 }; g.drops = []; g.hitCar(b, b.x, b.z, 50, a);
  assert.equal(b.state, 'dead'); assert.equal(a.pk, 1); assert.ok(g.drops.some((q) => q.k === 'mg')); assert.equal(g.cmd(1, { c: 'boost' }), false);
  g.killCar(c, null); g.killCar(d, a); assert.deepEqual(g.over, { id: 0, why: 'last' });
});

test('폐허의 왕: 가장 큰 피해를 준 사람이 왕관을 얻는다', () => {
  const g = quiet(mk()); clearDist(g); g.time = RULES.kingAt; run(g, 0.1); assert.ok(g.king); g.king.dm = null; g.hitMob(g.king, 500, g.players[2]); g.king.hp = 1; g.hitMob(g.king, 5, g.players[0]); assert.deepEqual(g.over, { id: 2, why: 'king' });
});

test('던전: 입구로 들어가 우두머리를 잡으면 고급 보급, 나오면 새 입구가 열린다', () => {
  const g = mk(); g.spawn = () => {}; const p = g.players[0], t = g.gates[0]; assert.equal(g.cmd(0, { c: 'enter' }), false); p.x = t.x; p.z = t.z; assert.ok(g.cmd(0, { c: 'enter' })); assert.equal(p.zone, t.id);
  g.hitMob(t.boss, 1e9, p); assert.ok(p.cards && p.wasRare); assert.equal(g.mobs.filter((m) => m.zone === t.id && !m.dead).length, 0); p.x = t.cx; p.z = -RULES.arenaR + 5; assert.ok(g.cmd(0, { c: 'enter' })); assert.equal(p.zone, 0); assert.ok(Math.hypot(p.x - t.x, p.z - t.z) < 10); t.cleared = 0.01; g.time = 20; g.gateTick(); assert.ok(!g.gates.includes(t)); assert.equal(g.gates.length, RULES.dungeons);
});

test('돌진과 필살기: 게이지가 차야 쓰고, 쓰는 동안 무적으로 무리를 쓸어버린다', () => {
  for (const cls of CLASS_KEYS) { const g = quiet(mk([cls, 'mage', 'mage', 'mage'])), p = g.players[0]; clearDist(g); p.x = -80; assert.equal(g.cmd(0, { c: 'ult' }), false); p.ult = 100; for (let i = 0; i < 20; i++) g.addMob('goblin', p.x + 5 * Math.sin(i), p.z + 5 * Math.cos(i), 0); const hp = g.core(p).hp; assert.ok(g.cmd(0, { c: 'ult' })); run(g, 3.4); assert.equal(g.mobs.length, 0, cls); assert.ok(g.core(p).hp >= hp && p.ko === 20); assert.ok(g.cmd(0, { c: 'boost' })); assert.equal(g.cmd(0, { c: 'boost' }), false); }
});

test('같은 시드는 같은 결과, 스냅샷은 통신 가능한 크기', () => {
  const play = () => { const g = new Game([0, 1, 2, 3].map((i) => ({ name: `B${i}`, cls: CLASS_KEYS[i % 3], bot: true })), { seed: 11 }); run(g, 60); return g; }, a = play(), b = play();
  assert.deepEqual(a.players.map((p) => [p.x, p.kills, p.power]), b.players.map((p) => [p.x, p.kills, p.power])); const s = JSON.stringify(a.snapshot(0)); assert.ok(s.length < 24000, `${s.length}`); assert.ok(JSON.parse(JSON.stringify(a.snapshot(0, true))).me);
});
