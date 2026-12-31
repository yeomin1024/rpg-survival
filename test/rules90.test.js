// VERSION: v9.0.0 — 2026-12-31 — 속성 무기, 조합 강화, 여러 칸 무기, 고유 스킬(신규)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { key, whyNot, autoSpot, partAt, loose } from '../public/shared/build.js';
import { PARTS, WEAPONS, RULES, EL, COMBO, ULTS, DASHES, enhRate, gunMul, footOf, comboOf, partName, bodyGain, MOB_KEYS } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const GUNS = Object.keys(PARTS).filter((k) => PARTS[k].type === 'weapon');
const mk = (n = 1) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: 'archer' })), { seed: 7 }), p = g.players[0]; g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; for (const [h, q] of p.parts) if (['weapon', 'util', 'block'].includes(PARTS[q.k].type)) p.parts.delete(h); p.inv = {}; p.auto = false; g.recalc(p); return [g, p]; };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) { g.step(); g.flushEvents(); } };
const put = (g, p, k, lv = 1, mx = '') => { const c = autoSpot(p.parts, k, lv); assert.ok(c, `${k} ${lv}`); const q = { x: c[0], y: c[1], z: c[2], k, lv, mx, hp: 1 }; p.parts.set(key(...c), q); g.recalc(p); q.hp = q.mhp; return q; };

test('근거리 무기가 없고, 모든 무기가 네 속성 가운데 하나에 특화돼 있다', () => {
  assert.equal(GUNS.length, 11); for (const k of GUNS) { assert.ok(!PARTS[k].mel, k); assert.ok(EL[PARTS[k].el], k); assert.ok(ULTS[k]?.name, k); } for (const k of ['saw', 'blade', 'ram', 'shotgun', 'orbit']) assert.ok(!PARTS[k], k);
  for (const e of Object.keys(EL)) assert.ok(GUNS.filter((k) => PARTS[k].el === e).length >= 2, e);
  const P = GUNS.filter((k) => PARTS[k].el === 'p' && PARTS[k].dmg), S = GUNS.filter((k) => PARTS[k].el === 's' && PARTS[k].dmg), min = (L, f) => Math.min(...L.map((k) => f(PARTS[k]))), max = (L, f) => Math.max(...L.map((k) => f(PARTS[k]))); assert.ok(min(P, (q) => q.dmg) > max(S, (q) => q.dmg) * 5, '공격력 무기는 한 발이 세다'); assert.ok(max(S, (q) => q.cd) * 5 < min(P, (q) => q.cd), '공격속도 무기는 자주 쏜다');
});

test('같은 무기를 얻어도 저절로 합쳐지지 않고, 여러 개 달 수 있다', () => {
  const [g, p] = mk(); g.give(p, 'mg', 1, 4); assert.equal(p.inv['mg:1'], 4); run(g, 8); assert.equal(p.inv['mg:1'], 4); assert.ok(g.cmd(0, { c: 'mountAll' })); const L = [...p.parts.values()].filter((q) => q.k === 'mg'); assert.equal(L.length, 4); assert.ok(L.every((q) => q.lv === 1));
});

test('강화 확률: 처음에는 반드시 성공하고 오를수록 낮아지며, 재료 등급이 높으면 오른다. 실패하면 재료만 사라진다', () => {
  assert.equal(enhRate(1), 1); for (let i = 2; i < RULES.gunLv; i++) assert.ok(enhRate(i) < enhRate(i - 1), `${i}`); assert.ok(enhRate(9) > 0.1); assert.ok(enhRate(5, 4) > enhRate(5));
  const [g, p] = mk(); p.inv = { 'cannon:1': 1, 'mg:1': 2 }; const a = { k: 'cannon', lv: 1, mx: '' }; assert.ok(g.cmd(0, { c: 'fuse', a, b: { k: 'mg', lv: 1, mx: '' } })); assert.deepEqual(p.inv, { 'mg:1': 1, 'cannon:2:s': 1 });
  g.R = () => 0.999; assert.ok(g.cmd(0, { c: 'fuse', a: { k: 'cannon', lv: 2, mx: 's' }, b: { k: 'mg', lv: 1, mx: '' } })); assert.deepEqual(p.inv, { 'cannon:2:s': 1 }, '실패: 재료만 사라진다');
  p.inv = { 'mg:1': 1, 'engine:1': 1 }; for (const [x, y] of [['mg', 'mg'], ['mg', 'engine'], ['engine', 'mg'], ['iron', 'iron'], ['__proto__', 'mg']]) assert.equal(g.cmd(0, { c: 'fuse', a: { k: x, lv: 1, mx: '' }, b: { k: y, lv: 1, mx: '' } }), false, `${x}+${y}`); assert.deepEqual(p.inv, { 'mg:1': 1, 'engine:1': 1 }); for (const m of [{ c: 'fuse' }, { c: 'fuse', a: 1, b: null }, { c: 'fuse', a: { x: 'q' }, b: {} }]) assert.equal(g.cmd(0, m), false);
});

test('조합: 재료 속성마다 이름과 성능이 다르고, 순서와 상관없이 같은 이름이 붙는다', () => {
  assert.equal(new Set(Object.values(COMBO)).size, 10); assert.equal(comboOf('cannon', 's'), comboOf('mg', 'p')); assert.notEqual(comboOf('cannon', 'p'), comboOf('cannon', 's')); assert.ok(partName('cannon', 2, 'p').includes('파멸'));
  const [g, p] = mk(), stat = (mx) => { const q = put(g, p, 'cannon', 3, mx), o = { pw: q.pw, rate: q.rate, sp: q.sp, ar: q.ar, bar: q.bar }; p.parts.delete(key(q.x, q.y, q.z)); g.recalc(p); return o; }, P = stat('pp'), S = stat('ss'), B = stat('bb'), A = stat('aa'); assert.ok(P.pw > S.pw && S.rate > P.rate && A.ar > P.ar && B.bar > P.bar, JSON.stringify({ P, S, B, A }));
});

test('등급이 오르면 피해와 차지하는 칸이 늘고, 자리가 없으면 거절하며 재료를 돌려준다', () => {
  for (let i = 2; i <= 10; i++) assert.ok(gunMul(i) > gunMul(i - 1)); assert.deepEqual([1, 3, 4, 6, 7, 10].map((lv) => footOf({ k: 'cannon', lv }).length), [1, 1, 2, 2, 4, 4]); assert.equal(footOf({ k: 'engine', lv: 5 }).length, 1);
  const [g, p] = mk(); g.R = () => 0; const q = put(g, p, 'cannon', 6, 'ppppp'); p.inv = { 'mg:1': 1 }; const full = []; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (!partAt(p.parts, x, 1, z)) { const f = { x, y: 1, z, k: 'iron', lv: 1, hp: 1 }; p.parts.set(key(x, 1, z), f); full.push(f); } g.recalc(p);
  const go = () => g.cmd(0, { c: 'fuse', a: { x: q.x, y: q.y, z: q.z }, b: { k: 'mg', lv: 1, mx: '' } }), r = go(); if (!r) { assert.deepEqual(p.inv, { 'mg:1': 1 }); assert.equal(q.lv, 6); for (const f of full) p.parts.delete(key(f.x, f.y, f.z)); g.recalc(p); assert.ok(go()); } assert.equal(q.lv, 7); assert.equal(q.mx, 'ppppps'); assert.deepEqual(p.inv, {});
  for (const [i, j] of footOf(q)) { assert.equal(partAt(p.parts, q.x + i, q.y, q.z + j), q); assert.ok(whyNot(p.parts, 'iron', q.x + i, q.y, q.z + j)); } assert.equal(loose(p.parts).length, 0); assert.ok(g.cmd(0, { c: 'remove', x: q.x, y: q.y, z: q.z })); assert.equal(p.inv['cannon:7:ppppps'], 1);
});

test('고유 스킬: 단 부품의 스킬만 고를 수 있고, 무기 11종의 필살기가 모두 피해를 준다', () => {
  const [g, p] = mk(); put(g, p, 'mortar'); put(g, p, 'layer'); assert.equal(g.cmd(0, { c: 'skill', s: 'ult', k: 'rail' }), false); assert.ok(g.cmd(0, { c: 'skill', s: 'ult', k: 'mortar' })); assert.ok(g.cmd(0, { c: 'skill', s: 'dash', k: 'layer' })); assert.equal(g.cmd(0, { c: 'skill', s: 'dash', k: '__proto__' }), false); assert.deepEqual([p.sk, p.dk], ['mortar', 'layer']);
  for (const k of GUNS) { const [h, u] = mk(); u.x = u.z = u.a = 0; put(h, u, k); u.sk = k; const M = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 6.283, m = h.addMob(MOB_KEYS[0], Math.sin(a) * 8, Math.cos(a) * 8, 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true }; return m; }), sum = () => M.reduce((a, m) => a + m.mhp - m.hp, 0), base = (run(h, 3), sum()); for (const m of M) m.hp = m.mhp; u.ult = 100; assert.ok(h.cmd(0, { c: 'ult' }), k); run(h, 3); assert.ok(sum() > base * 1.3, `${k} ${base | 0} ${sum() | 0}`); }
});

test('고유 돌진: 유틸 14종의 돌진이 오류 없이 돌고, 효과가 있다', () => {
  for (const k of Object.keys(DASHES)) { const [g, p] = mk(); p.x = p.z = 0; if (k !== 'base') { put(g, p, k); p.dk = k; } g.setInput(0, { mx: 0, mz: 1, a: 0 }); run(g, 0.5); g.cmd(0, { c: 'boost', on: true }); run(g, 1); assert.ok(p.z > 4, k); assert.ok(Number.isFinite(p.x + p.z), k); if (k === 'layer') assert.ok(g.objs.some((o) => o.t === 'mine' && o.own === 0)); }
});

test('무기 11종은 모두 몬스터에게 피해를 주고, 범위 무기는 무리에 강하다', () => {
  const dps = (k, n) => { const [g, p] = mk(); p.x = p.z = p.a = 0; put(g, p, k); p.st.crit = 0; const M = Array.from({ length: n }, (_, i) => { const m = g.addMob('orc', (i % 5) - 2, 8 + (i / 5 | 0), 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true }; return m; }); run(g, 6); return M.reduce((a, m) => a + m.mhp - m.hp, 0) / 6; };
  const one = {}, many = {}; for (const k of GUNS) { one[k] = dps(k, 1); many[k] = dps(k, 20); assert.ok(one[k] > 0, k); } const avg = (e, T) => { const L = GUNS.filter((k) => PARTS[k].el === e); return L.reduce((a, k) => a + T[k], 0) / L.length; }; assert.ok(avg('p', one) > avg('a', one), '하나에는 공격력'); assert.ok(avg('a', many) / avg('a', one) > 1.8 * (avg('p', many) / avg('p', one)), '무리에는 범위');
});
