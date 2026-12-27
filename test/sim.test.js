// VERSION: v2.1.0 — 2026-12-27 — 무쌍 전투 검증 추가
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { generateZone, idx, solidAt, solidObj } from '../public/shared/map.js';
import { TILE, MAP_N, mobHp, fieldStr, dungeonStr, needPower, RULES, UNIT_KEYS, UNITS, weaponPower, unitPower } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');

const mk = (cls = ['warrior', 'mage', 'archer', 'warrior'], seed = 5) => new Game(cls.map((c, i) => ({ name: `P${i}`, cls: c, bot: false })), { seed });
const DUNGEONS = RULES.dungeons.reduce((a, b) => a + b);
const run = (g, sec) => { for (let i = 0; i < sec * 30; i++) { g.step(); g.flushEvents(); } };
const quiet = (g) => { g.mobs = []; g.spawnField = () => null; return g; };
const at = (p, q) => { p.x = q.x; p.y = q.y; };
const enter = (g, p, gate) => { g.moveTo(p, 0, gate.x, gate.y + 10); assert.ok(g.cmd(p.id, { c: 'enter', id: gate.id })); assert.equal(p.z, gate.zone); };
const home = (g, p) => enter(g, p, g.base(p.id));

test('필드: 지형이 없고 던전·기지는 입구로만 존재한다', () => {
  for (let s = 0; s < 20; s++) {
    const g = mk(undefined, s * 31), f = g.zones.get(0).map;
    for (let y = 2; y < MAP_N - 2; y++) for (let x = 2; x < MAP_N - 2; x++) assert.ok(!solidAt(f, x, y), `seed ${s} ${x},${y}`);
    assert.equal(f.crates.length, 0);
    assert.equal(g.gates.filter((q) => q.k === 'base').length, 4); assert.equal(g.gates.filter((q) => q.k === 'dungeon').length, DUNGEONS);
    for (const a of g.gates) for (const b of g.gates) if (a !== b) assert.ok(Math.hypot(a.tx - b.tx, a.ty - b.ty) >= RULES.gateGap);
  }
  const pos = (s) => mk(undefined, s).gates.filter((q) => q.k === 'dungeon').map((q) => `${q.tx},${q.ty}`).join();
  assert.notEqual(pos(1), pos(2)); assert.equal(pos(1), pos(1));
});

test('던전·기지 내부: 결정적으로 생성되고 상자·몬스터·우두머리·코어까지 길이 이어진다', () => {
  const shapes = new Set();
  for (let s = 0; s < 40; s++) {
    for (let grade = 1; grade <= 5; grade++) {
      const d = { k: 'dungeon', seed: s * 97 + grade, theme: s % 5, grade }, m = generateZone(d);
      assert.deepEqual(generateZone(d).o, m.o);
      for (const q of [m.boss, ...m.spots, ...m.crates]) assert.ok(m.reach[idx(q.x, q.y)], `seed ${s} grade ${grade}`);
      assert.ok(m.crates.length > 0 && m.o.some(solidObj)); shapes.add(m.o.join(''));
    }
    const b = generateZone({ k: 'base', seed: s * 53 }); assert.ok(b.reach[idx(b.core.x, b.core.y)], `base ${s}`);
  }
  assert.equal(shapes.size, 200, '벽 배치가 매번 달라야 한다');
});

test('시작: 무기 1개·방어구 1개, 레벨 없음, 전투력 = 무기 + 병사', () => {
  const g = mk();
  for (const p of g.players) {
    assert.ok(p.w && p.a); assert.equal(p.gear.length, 0); assert.equal(p.lv, undefined); assert.equal(g.power(p), weaponPower(p.w));
    const u = g.addUnit(p, 'bow', 2); assert.equal(g.power(p), weaponPower(p.w) + unitPower(u));
    const before = g.power(p); p.a = g.makeGear('a', 5); g.calc(p); assert.equal(g.power(p), before, '방어구는 전투력에 들어가지 않는다');
    p.w = g.makeGear('w', 3, p.cls); g.calc(p); assert.ok(g.power(p) > before);
  }
});

test('던전: 입장 → 우두머리 처치 시 무기·병사 선택권 확정 → 비우면 입구가 다른 곳에 새로 열린다', () => {
  const g = mk(), p = g.players[0], gate = g.gates.find((q) => q.k === 'dungeon'); p.inv = 1e9;
  p.z = 0; p.x = gate.x + 200; p.y = gate.y; assert.equal(g.cmd(0, { c: 'enter', id: gate.id }), false, '멀면 입장 불가');
  enter(g, p, gate);
  const e = g.snapshot(1, true).E.find((q) => q.id === gate.id); assert.ok(e.need > 0 && e.mobs > 0 && e.crates > 0); assert.deepEqual(e.in, [0], '입구 정보에 안에 있는 유저가 보인다');
  g.damage(g.mobs.find((m) => m.z === gate.zone && m.chief), 1e7, 0);
  assert.ok(g.drops.some((d) => d.g?.s === 'w')); assert.ok(g.drops.some((d) => /^tk/.test(d.k))); assert.equal(p.cleared, 1);
  at(p, g.startOf(p.z)); assert.ok(g.cmd(0, { c: 'exit' })); assert.equal(p.z, 0);
  run(g, 9); assert.ok(!g.gates.includes(gate)); assert.equal(g.gates.filter((q) => q.k === 'dungeon').length, DUNGEONS); assert.ok(!g.zones.has(gate.zone));
});

test('병사: 선택권으로 병과 선택, 동행·배치·승급·합성', () => {
  const g = quiet(mk()), p = g.players[0]; p.gold = 9999; p.items = { tk1: 16, tk2: 2 };
  UNIT_KEYS.forEach((k) => assert.ok(g.cmd(0, { c: 'recruit', tier: 1, k }))); assert.equal(p.items.tk1, 12); assert.deepEqual(p.army.map((u) => u.k), UNIT_KEYS);
  assert.equal(g.cmd(0, { c: 'recruit', tier: 3, k: 'bow' }), false, '없는 선택권');
  assert.ok(g.cmd(0, { c: 'tfuse', tier: 2 })); assert.equal(p.items.tk3, 1);
  assert.ok(g.cmd(0, { c: 'recruit', tier: 1, k: 'sword' })); assert.ok(g.cmd(0, { c: 'merge', id: p.army[0].id })); assert.equal(p.army.length, 4); assert.ok(p.army.some((u) => u.k === 'sword' && u.t === 2));
  const u = p.army[0]; assert.ok(g.cmd(0, { c: 'guard', id: u.id })); assert.equal(u.z, g.base(0).zone); assert.equal(g.squad(p).length, 3); assert.equal(g.guards(p).length, 1);
  assert.equal(g.cmd(0, { c: 'guard', id: u.id, x: 3, y: 3 }), false, '기지 밖에서는 자리 지정 불가');
  home(g, p); const c = g.zones.get(p.z).map.core; assert.equal(g.cmd(0, { c: 'guard', id: u.id, x: c.x, y: c.y }), false, '코어 위 불가'); assert.equal(g.cmd(0, { c: 'guard', id: u.id, x: 0, y: 0 }), false, '벽 위 불가');
  assert.ok(g.cmd(0, { c: 'guard', id: u.id, x: c.x, y: c.y + 1 })); run(g, 4); assert.ok(Math.hypot(u.x - c.x * TILE - 8, u.y - (c.y + 1) * TILE - 8) < 12);
  assert.ok(g.cmd(0, { c: 'follow', id: u.id }));
  while (p.items.tk1 && g.cmd(0, { c: 'recruit', tier: 1, k: 'bow' })); assert.equal(g.squad(p).length, RULES.maxSquad); assert.equal(g.guards(p).length, RULES.maxGuard); assert.ok(p.items.tk1, '정원을 넘으면 선택권은 소모되지 않는다');
  const seen = new Set(p.army.filter((q) => q.guard).map((q) => `${q.guard.x},${q.guard.y}`)); assert.equal(seen.size, RULES.maxGuard, '같은 칸에 겹치지 않는다');
});

test('병사 전투: 네 병과가 제 역할을 하고, 쓰러지면 일정 시간 뒤 복귀한다', () => {
  for (const k of UNIT_KEYS) {
    const g = quiet(mk()), p = g.players[0], u = g.addUnit(p, k, 3), m = g.addMob('orc', p.x + 40, p.y, 0, 1); m.hp = m.mhp = 9999; p.hp = 50; m.stun = 99;
    run(g, 5);
    if (k === 'heal') { assert.ok(p.hp > 90, '치유'); assert.equal(m.hp, 9999); } else assert.ok(m.hp < 9999, k);
    g.damage(u, 1e6, -1); assert.ok(u.down > 0); assert.equal(g.force(p), weaponPower(p.w)); run(g, RULES.unitDown + 1); assert.ok(u.down <= 0 && u.hp > 0);
  }
  assert.ok(UNITS.sword.hp > UNITS.bow.hp);
});

test('성장 구간: 시간이 지나도 몬스터 세기는 그대로, 중앙일수록 강하고 등급별 입구 수가 유지된다', () => {
  assert.ok(fieldStr(0) > fieldStr(15) && fieldStr(15) > fieldStr(33)); assert.equal(fieldStr(40), 1);
  for (let k = 1; k < 5; k++) assert.ok(needPower(dungeonStr(k + 1)) > needPower(dungeonStr(k)));
  const g = mk(); for (const p of g.players) p.inv = 1e9; const count = () => RULES.dungeons.map((_, i) => g.gates.filter((q) => q.grade === i + 1).length);
  assert.deepEqual(count(), [...RULES.dungeons]); run(g, 200); assert.deepEqual(count(), [...RULES.dungeons]);
  for (const m of g.mobs.filter((q) => q.z === 0)) { assert.equal(m.s, fieldStr(g.centerDist(m.hx, m.hy))); if (!m.lead) assert.equal(m.mhp, mobHp(m.k, m.s)); }
  for (let i = 0; i < 4; i++) assert.equal(g.base(i).core.hp, RULES.coreHp, '몬스터는 기지를 공격하지 않는다');
});

test('기지 방어: 배치 병사가 침입한 유저를 공격한다', () => {
  const g = quiet(mk()), [a, b] = g.players; g.time = 200; for (let i = 0; i < 6; i++) g.setGuard(b, g.addUnit(b, i % 2 ? 'sword' : 'bow', 2));
  enter(g, a, g.base(1)); const c = g.base(1).core; a.x = c.x; a.y = c.y + 30; a.inv = 0; const hp = a.hp; run(g, 3); assert.ok(a.hp < hp || a.state !== 'alive');
});

test('사망: 기지가 있으면 부활, 없으면 게임 오버, 마지막 1명이 승리', () => {
  const g = quiet(mk()), [a, b, c, d] = g.players;
  g.damage(a, 1e6, -1); assert.equal(a.state, 'dead'); run(g, 9); assert.equal(a.state, 'alive'); assert.equal(a.z, g.base(0).zone);
  g.time = 200; for (const q of [b, c, d]) { g.damage(g.base(q.id).core, 1e7, 0); assert.equal(g.base(q.id), null); }
  g.damage(b, 1e6, -1); assert.equal(b.state, 'out'); assert.equal(g.over, null);
  g.damage(c, 1e6, -1); g.damage(d, 1e6, -1); assert.equal(g.over.winner, a.id); assert.equal(a.rank, 1);
});

test('부활 대기 중 기지가 함락되면 게임 오버', () => {
  const g = quiet(mk()), a = g.players[0]; g.damage(a, 1e6, -1); g.damage(g.base(0).core, 1e7, 1); run(g, 9); assert.equal(a.state, 'out');
});

test('유저 대전: 시작 보호 시간, 승리하면 패자의 소지품을 줍는다', () => {
  const g = quiet(mk()), [a, b] = g.players;
  assert.equal(g.hostile(a.id, b), false); g.moveTo(a, 0, g.base(1).x, g.base(1).y + 10); assert.equal(g.cmd(0, { c: 'enter', id: g.base(1).id }), false);
  g.time = 200; assert.equal(g.hostile(a.id, b), true);
  b.items = { enh: 9, tk3: 1 }; b.gear = [g.makeGear('a', 3)]; b.gold = 100;
  g.damage(b, 1e6, a.id); assert.equal(a.pk, 1); assert.deepEqual(b.items, {}); assert.equal(b.gear.length, 0); assert.ok(b.w, '기지가 있으면 착용 장비는 유지');
  run(g, 0.5); for (const q of [...g.drops]) { at(a, q); g.step(); }
  assert.equal(a.items.enh, 9); assert.equal(a.items.tk3, 1); assert.equal(a.gear.length, 1);
});

test('기지 함락: 안의 유저는 밖으로, 배치 병사는 선택권으로 빼앗기고 재건에는 골드가 든다', () => {
  const g = quiet(mk()), [a, b] = g.players; g.time = 200;
  for (let i = 0; i < 3; i++) g.setGuard(b, g.addUnit(b, 'sword', 2)); g.addUnit(b, 'bow', 1);
  const gate = g.base(1); enter(g, a, gate); g.damage(gate.core, 1e7, a.id);
  assert.equal(a.z, 0); assert.equal(g.base(1), null); assert.equal(b.army.length, 1); assert.equal(g.drops.filter((d) => d.k === 'tk2').length, 3); run(g, 1);
  b.z = 0; b.x = 600; b.y = 640; b.gold = 10; assert.equal(g.cmd(1, { c: 'camp' }), false); b.gold = RULES.campCost;
  for (let i = 0; i < 40 && !g.base(1); i++) { b.x = 300 + i * 20; g.cmd(1, { c: 'camp' }); } assert.ok(g.base(1)); assert.equal(b.gold, 0);
});

test('합성·강화·분해', () => {
  const g = quiet(mk()), p = g.players[0]; p.gold = 9999; p.items = { enh: 99 }; p.gear = [g.makeGear('w', 1, 'mage'), g.makeGear('a', 2)];
  const pw = g.power(p);
  assert.equal(g.cmd(0, { c: 'fuse', a: p.w.id, b: p.gear[1].id }), false, '종류가 다르면 실패');
  assert.ok(g.cmd(0, { c: 'fuse', a: p.w.id, b: p.gear[0].id })); assert.equal(p.w.t, 2); assert.equal(p.w.c, 'warrior'); assert.ok(g.power(p) > pw);
  for (let i = 0; i < 3; i++) assert.ok(g.cmd(0, { c: 'enh', id: p.w.id })); assert.equal(p.w.p, 3);
  assert.ok(g.cmd(0, { c: 'dis', id: p.gear[0].id })); assert.equal(p.gear.length, 0);
});

test('조작된 명령은 거부되고 상태가 깨지지 않는다', () => {
  const g = quiet(mk()), p = g.players[0]; p.gold = 1000; p.items = { tk1: 1 }; const u = g.addUnit(p, 'bow', 1);
  const bad = [null, 1, {}, { c: '__proto__' }, { c: 'constructor' }, { c: 'recruit', tier: 1, k: 'constructor' }, { c: 'recruit', tier: '1', k: 'bow' }, { c: 'recruit', tier: NaN, k: 'bow' }, { c: 'tfuse', tier: 1 }, { c: 'tfuse', tier: -1 }, { c: 'guard', id: u.id, x: 1.5, y: NaN }, { c: 'guard', id: 'x' }, { c: 'merge', id: u.id }, { c: 'follow', id: u.id }, { c: 'enter', id: '__proto__' }, { c: 'exit' }, { c: 'camp' }, { c: 'fuse', a: p.w.id, b: p.w.id }, { c: 'skill', i: 'x' }, { c: 'skill', i: 99 }, { c: 'pot', k: 'tk1' }, { c: 'buy', k: 'hp', n: 1 }, { c: 'build', k: 'core' }];
  for (const m of bad) assert.equal(g.cmd(0, m), false, JSON.stringify(m));
  home(g, p); for (const [x, y] of [[-5, 9e9], ['3', 3], [null, 4], [2.5, 3]]) assert.equal(g.cmd(0, { c: 'guard', id: u.id, x, y }), false);
  assert.equal(p.gold, 1000); g.setInput(0, { mx: NaN, my: 1e9, aim: 'a', atk: 1 }); run(g, 1); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('기술: 무기 등급으로 열리고 직업별 3종이 모두 효과를 낸다', () => {
  for (const cls of ['warrior', 'mage', 'archer']) for (let i = 0; i < 3; i++) {
    const g = quiet(mk([cls, 'mage', 'mage', 'mage'])), p = g.players[0];
    if (i) assert.equal(g.cmd(0, { c: 'skill', i }), false, '무기 등급 부족');
    p.w = g.makeGear('w', 3, cls); g.calc(p); p.mp = p.st.mp; const m = g.addMob('orc', p.x + 25, p.y, 0, 1); m.hp = m.mhp = 5000;
    p.inp.aim = 0; assert.ok(g.cmd(0, { c: 'skill', i }), `${cls}${i}`); assert.equal(g.cmd(0, { c: 'skill', i }), false, '재사용 대기');
    const x = p.x; run(g, 1.5);
    if (cls === 'warrior' && i === 2) assert.ok(p.buff > 0); else if (cls === 'archer' && i === 1) assert.ok(Math.abs(p.x - x) > 40); else assert.ok(m.hp < 5000, `${cls}${i} 피해`);
  }
});

test('무쌍: 3연격이 이어지고 3타가 졸병을 띄우며, 게이지가 차면 무쌍난무로 무리를 쓸어버린다', () => {
  for (const cls of ['warrior', 'mage', 'archer']) {
    const g = quiet(mk([cls, 'mage', 'mage', 'mage'])), p = g.players[0]; g.addPack('goblin', p.x + 30, p.y, 0, 12, () => 1, true); for (const m of g.mobs) m.hp = m.mhp = 9999;
    p.inp = { mx: 0, my: 0, aim: 0, atk: true }; let air = false; const seen = new Set();
    for (let i = 0; i < 75; i++) { g.step(); g.flushEvents(); seen.add(p.combo); air ||= g.mobs.some((m) => m.air > 0); p.hp = p.st.hp; }
    assert.equal(seen.size, 3, cls); assert.ok(air, `${cls} 띄우기`); assert.ok(p.hits > 5 && p.mu > 0);
    p.mu = 50; assert.equal(g.cmd(0, { c: 'musou' }), false); p.mu = 100; assert.ok(g.cmd(0, { c: 'musou' }));
    g.mobs.forEach((m, i) => { m.hp = 5; m.x = p.x + 20 + (i % 4) * 8; m.y = p.y + (i % 3) * 8; }); const hp = p.hp; run(g, 3.3); assert.equal(g.mobs.filter((m) => !m.dead).length, 0, `${cls} 전멸`); assert.ok(p.hp >= hp && p.ko >= 12);
  }
});

test('AI 4인 자동 대전 6분: 예외 없음, 던전 정복·병사 운용, 수치 정상', () => {
  const g = new Game(['warrior', 'mage', 'archer', 'mage'].map((cls, i) => ({ name: `B${i}`, cls, bot: true })), { seed: 77 }); let guards = 0;
  for (let i = 0; i < 360 * 30 && !g.over; i++) { g.step(); g.flushEvents(); if (i % 300 === 0) guards = Math.max(guards, ...g.players.map((p) => g.guards(p).length)); }
  assert.ok(guards >= 3); assert.ok(g.players.filter((p) => p.cleared > 0).length >= 2);
  for (const p of g.players) { assert.ok(Number.isFinite(p.x + p.y + p.hp + p.mp + p.gold) && p.gold >= 0); assert.ok(Object.values(p.items).every((n) => Number.isInteger(n) && n > 0)); assert.ok(p.gear.length <= RULES.maxGear + 1); assert.ok(g.squad(p).length <= RULES.maxSquad && g.guards(p).length <= RULES.maxGuard); }
  assert.ok(g.zones.size <= DUNGEONS + 5 && g.fields.size < 900, `누수 ${g.zones.size}/${g.fields.size}`);
});
