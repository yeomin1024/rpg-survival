// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { generateMap, idx, solidAt } from '../public/shared/map.js';
import { TILE, mobHp, RULES, CORE_COST } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');

const mk = (cls = ['warrior', 'mage', 'archer', 'warrior'], seed = 5) => new Game(cls.map((c, i) => ({ name: `P${i}`, cls: c, bot: false })), { seed });
const put = (e, tx, ty) => { e.x = tx * TILE + 8; e.y = ty * TILE + 8; };
const run = (g, sec) => { for (let i = 0; i < sec * 30; i++) { g.step(); g.flushEvents(); } };
const base = (g, p, r) => { const q = g.map.ruins[r]; put(p, q.cx, q.cy + 1); assert.ok(g.cmd(p.id, { c: 'build', k: 'core', x: q.cx, y: q.cy })); return g.core(p.id); };
const quiet = (g) => { g.mobs = []; g.spawnWild = () => null; return g; };

test('맵: 60개 시드에서 결정적이고 모든 주요 지점이 연결된다', () => {
  assert.deepEqual(generateMap(9).o, generateMap(9).o);
  const shapes = new Set();
  for (let s = 0; s < 60; s++) {
    const m = generateMap(s * 101);
    for (const p of m.spawns) assert.ok(m.reach[idx(p.x, p.y)], `spawn seed ${s}`);
    for (const p of m.shops) assert.ok(m.reach[idx(p.x, p.y + 2)], `shop seed ${s}`);
    for (const r of m.ruins) assert.ok(m.reach[idx(r.cx, r.cy)] && !solidAt(m, r.cx, r.cy), `ruin seed ${s}`);
    for (const c of m.crates) assert.ok(m.reach[idx(c.x, c.y)], `crate seed ${s}`);
    assert.ok(m.crates.length >= 40);
    shapes.add(m.o.join(''));
  }
  assert.equal(shapes.size, 60, '벽 배치가 시드마다 달라야 한다');
});

test('시작: 무기 1개·방어구 1개, 레벨 1, 직업별 능력치가 다르다', () => {
  const g = mk();
  for (const p of g.players) { assert.ok(p.w && p.a); assert.equal(p.gear.length, 0); assert.equal(p.lv, 1); assert.equal(p.w.c, p.cls); }
  const [w, m, a] = g.players;
  assert.ok(w.st.hp > a.st.hp && a.st.hp > m.st.hp && m.st.atk > w.st.atk && a.st.spd > w.st.spd);
});

test('사망: 거점이 있으면 부활, 없으면 게임 오버, 마지막 1명이 승리', () => {
  const g = quiet(mk()), [a, b, c, d] = g.players;
  base(g, a, 0);
  g.damage(a, 1e6, -1); assert.equal(a.state, 'dead');
  run(g, 7); assert.equal(a.state, 'alive'); assert.equal(a.hp, a.st.hp);
  g.damage(b, 1e6, -1); assert.equal(b.state, 'out'); assert.equal(g.over, null);
  g.damage(c, 1e6, -1); g.damage(d, 1e6, -1);
  assert.equal(g.over.winner, a.id); assert.equal(a.rank, 1);
});

test('부활 대기 중 거점이 부서지면 게임 오버', () => {
  const g = quiet(mk()), a = g.players[0], c = base(g, a, 0);
  g.damage(a, 1e6, -1); g.damage(c, 1e6, -1); run(g, 7);
  assert.equal(a.state, 'out');
});

test('유저 대전: 보호 시간에는 피해 없음, 승리하면 패자의 소지품을 주울 수 있다', () => {
  const g = quiet(mk()), [a, b] = g.players;
  base(g, b, 0); put(a, 20, 56); put(b, 21, 56); g.map.o.fill(0); g.map.g.fill(0);
  assert.equal(g.hostile(a.id, b), false);
  g.wave = 2; assert.equal(g.hostile(a.id, b), true);
  b.items = { iron: 9, arrow: 1 }; b.gear = [g.makeGear('a', 3)]; b.gold = 100;
  const before = a.items.iron || 0;
  g.damage(b, 1e6, a.id); assert.equal(a.pk, 1); assert.deepEqual(b.items, {}); assert.equal(b.gear.length, 0); assert.ok(b.w, '거점이 있으면 착용 장비는 유지');
  run(g, 0.5); for (const q of [...g.drops]) { a.x = q.x; a.y = q.y; g.step(); }
  assert.equal(a.items.iron, before + 9); assert.equal(a.gear.length, 1); assert.equal(a.items.arrow, 1);
});

test('거점 파괴: 부속 건물이 함께 무너지고 재건에는 재료가 든다', () => {
  const g = quiet(mk()), [a, b] = g.players, c = base(g, b, 0);
  b.items.arrow = 1; let ok = false;
  for (let y = -3; y <= 3 && !ok; y++) for (let x = -3; x <= 3 && !ok; x++) ok = g.cmd(b.id, { c: 'build', k: 'arrow', x: c.tx + x, y: c.ty + y });
  assert.ok(ok); assert.equal(g.builds.length, 2);
  g.wave = 2; g.damage(c, 1e6, a.id);
  assert.equal(g.builds.length, 0); assert.equal(g.bgrid.size, 0); assert.ok(g.drops.length);
  assert.equal(g.cmd(b.id, { c: 'build', k: 'core', x: c.tx, y: c.ty }), false);
  Object.assign(b.items, CORE_COST); assert.ok(g.cmd(b.id, { c: 'build', k: 'core', x: c.tx, y: c.ty })); assert.equal(b.items.wood, undefined);
});

test('합성·강화·제작·분해', () => {
  const g = quiet(mk()), p = g.players[0];
  p.gold = 9999; p.items = { enh: 99, wood: 4, stone: 2 };
  p.gear = [g.makeGear('w', 1, 'mage'), g.makeGear('a', 2)];
  const atk = p.st.atk;
  assert.equal(g.cmd(0, { c: 'fuse', a: p.w.id, b: p.gear[1].id }), false, '종류가 다르면 실패');
  assert.ok(g.cmd(0, { c: 'fuse', a: p.w.id, b: p.gear[0].id })); assert.equal(p.w.t, 2); assert.equal(p.w.c, 'warrior'); assert.ok(p.st.atk > atk);
  for (let i = 0; i < 3; i++) assert.ok(g.cmd(0, { c: 'enh', id: p.w.id })); assert.equal(p.w.p, 3);
  assert.ok(g.cmd(0, { c: 'craft', k: 'wall' })); assert.equal(p.items.wall, 3); assert.equal(g.cmd(0, { c: 'craft', k: 'wall' }), false);
  assert.ok(g.cmd(0, { c: 'dis', id: p.gear[0].id })); assert.equal(p.gear.length, 0);
});

test('웨이브: 정비→습격→정비, 모든 몬스터 레벨 상승, 상자 보급', () => {
  const g = mk(), a = g.players[0];
  for (const p of g.players) { p.inv = 1e9; }
  g.opened.add(0); g.left = 0.01; g.step(); assert.equal(g.phase, 'raid');
  run(g, 10); assert.ok(g.mobs.some((m) => m.raid));
  g.left = 0.01; g.step();
  assert.equal(g.wave, 2); assert.equal(g.phase, 'prep'); assert.equal(g.opened.size, 0);
  assert.ok(g.mobs.length && g.mobs.every((m) => m.lv === 2 && m.mhp === mobHp(m.k, 2)));
  assert.ok(mobHp('orc', 5) > mobHp('orc', 4)); assert.equal(a.state, 'alive');
});

test('방벽: 적은 막고 주인은 통과, 포탑은 범위 안 적을 공격', () => {
  const g = quiet(mk()), a = g.players[0], c = base(g, a, 4);
  g.map.o.fill(0); a.items = { wall: 1, arrow: 1 };
  assert.ok(g.cmd(0, { c: 'build', k: 'wall', x: c.tx + 2, y: c.ty })); assert.ok(g.cmd(0, { c: 'build', k: 'arrow', x: c.tx - 2, y: c.ty }));
  assert.equal(g.solidFor(-1)(c.tx + 2, c.ty), true); assert.equal(g.solidFor(0)(c.tx + 2, c.ty), false);
  const m = g.addMob('orc', c.x + 60, c.y); a.x += 2000; run(g, 2); assert.ok(m.hp < m.mhp);
});

test('상점: 거리 검증과 구매·판매', () => {
  const g = quiet(mk()), p = g.players[0]; p.gold = 500;
  assert.equal(g.cmd(0, { c: 'buy', k: 'hp', n: 1 }), false, '멀면 구매 불가');
  const s = g.map.shops[0]; put(p, s.x, s.y + 2);
  assert.ok(g.cmd(0, { c: 'buy', k: 'arrow', n: 1 })); assert.equal(p.gold, 370); assert.ok(g.cmd(0, { c: 'sell', k: 'arrow', n: 1 })); assert.equal(p.gold, 410);
});

test('조작된 명령은 거부되고 상태가 깨지지 않는다', () => {
  const g = quiet(mk()), p = g.players[0], s = g.map.shops[0]; put(p, s.x, s.y + 2); p.gold = 1000;
  const bad = [null, 1, {}, { c: '__proto__' }, { c: 'constructor' }, { c: 'buy', k: 'constructor' }, { c: 'sell', k: '__proto__', n: 1 }, { c: 'sell', k: 'hp', n: 50 }, { c: 'build', k: 'toString', x: 1, y: 1 }, { c: 'build', k: 'core', x: 1.5, y: NaN }, { c: 'build', k: 'core', x: -5, y: 9e9 }, { c: 'fuse', a: p.w.id, b: p.w.id }, { c: 'skill', i: 'x' }, { c: 'skill', i: 99 }, { c: 'pot', k: 'wood' }];
  for (const m of bad) assert.equal(g.cmd(0, m), false, JSON.stringify(m));
  g.cmd(0, { c: 'buy', k: 'hp', n: -5 }); assert.ok(p.gold < 1000 && p.items.hp >= 2);
  g.setInput(0, { mx: NaN, my: 1e9, aim: 'a', atk: 1 }); run(g, 1); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('기술: 모든 직업의 기술 3종이 피해 또는 효과를 낸다', () => {
  for (const cls of ['warrior', 'mage', 'archer']) for (let i = 0; i < 3; i++) {
    const g = quiet(mk([cls, 'mage', 'mage', 'mage'])), p = g.players[0]; g.map.o.fill(0); g.map.g.fill(0);
    p.lv = 10; g.calc(p); p.mp = p.st.mp; const m = g.addMob('orc', p.x + 25, p.y); m.hp = m.mhp = 5000;
    p.inp.aim = 0; assert.ok(g.cmd(0, { c: 'skill', i }), `${cls}${i}`); assert.equal(g.cmd(0, { c: 'skill', i }), false, '재사용 대기');
    const x = p.x; run(g, 1.5);
    if (cls === 'warrior' && i === 2) assert.ok(p.buff > 0); else if (cls === 'archer' && i === 1) assert.ok(Math.abs(p.x - x) > 40); else assert.ok(m.hp < 5000, `${cls}${i} 피해`);
  }
});

test('AI 4인 자동 대전 6분: 예외 없음, 전원 거점 설치, 수치 정상', () => {
  const g = new Game(['warrior', 'mage', 'archer', 'mage'].map((cls, i) => ({ name: `B${i}`, cls, bot: true })), { seed: 77 }), had = new Set();
  for (let i = 0; i < 360 * 30 && !g.over; i++) { g.step(); g.flushEvents(); for (const b of g.builds) if (b.k === 'core') had.add(b.own); }
  assert.equal(had.size, 4);
  for (const p of g.players) { assert.ok(Number.isFinite(p.x + p.y + p.hp + p.mp + p.gold) && p.gold >= 0); assert.ok(Object.values(p.items).every((n) => Number.isInteger(n) && n > 0)); assert.ok(p.gear.length <= RULES.maxGear + 1); }
  assert.ok(g.players.some((p) => p.lv >= 4));
});
