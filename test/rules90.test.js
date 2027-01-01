// VERSION: v13.0.0 — 2027-01-01 — 스킬 칸에 맞춤
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key, autoSpot } from '../public/shared/build.js';
import { PARTS, EL, ULTS, DASHES, FORMS, MOB_KEYS } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const GUNS = Object.keys(PARTS).filter((k) => PARTS[k].type === 'weapon');
const mk = (n = 1) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: 'archer' })), { seed: 7 }), p = g.players[0]; g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; for (const [h, q] of p.parts) if (['weapon', 'util', 'block'].includes(PARTS[q.k].type)) p.parts.delete(h); p.inv = {}; p.auto = false; g.recalc(p); docked(g); return [g, p]; };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) { g.step(); g.flushEvents(); } };
const put = (g, p, k, lv = 1, mx = '') => { const c = autoSpot(p.parts, k, lv); assert.ok(c, `${k} ${lv}`); const q = { x: c[0], y: c[1], z: c[2], k, lv, mx, hp: 1 }; p.parts.set(key(...c), q); g.recalc(p); q.hp = q.mhp; return q; };

test('근거리 무기가 없고, 모든 무기가 네 속성 가운데 하나에 특화돼 있다', () => {
  assert.equal(GUNS.length, 11); for (const k of GUNS) { assert.ok(!PARTS[k].mel, k); assert.ok(EL[PARTS[k].el], k); assert.ok(ULTS[k]?.name, k); } for (const k of ['saw', 'blade', 'ram', 'shotgun', 'orbit']) assert.ok(!PARTS[k], k);
  for (const e of ['p', 's', 'b', 'a']) assert.ok(GUNS.filter((k) => PARTS[k].el === e).length >= 2, e);
  const P = GUNS.filter((k) => PARTS[k].el === 'p' && PARTS[k].dmg), S = GUNS.filter((k) => PARTS[k].el === 's' && PARTS[k].dmg), min = (L, f) => Math.min(...L.map((k) => f(PARTS[k]))), max = (L, f) => Math.max(...L.map((k) => f(PARTS[k]))); assert.ok(min(P, (q) => q.dmg) > max(S, (q) => q.dmg) * 5, '공격력 무기는 한 발이 세다'); assert.ok(max(S, (q) => q.cd) * 5 < min(P, (q) => q.cd), '공격속도 무기는 자주 쏜다');
});

test('같은 무기를 얻어도 저절로 합쳐지지 않고, 여러 개 달 수 있다', () => {
  const [g, p] = mk(); g.give(p, 'mg', 1, 4); assert.equal(p.inv['mg:1:s'], 4); run(g, 8); assert.equal(p.inv['mg:1:s'], 4); assert.ok(g.cmd(0, { c: 'mountAll' })); const L = [...p.parts.values()].filter((q) => q.k === 'mg'); assert.equal(L.length, 4); assert.ok(L.every((q) => q.lv === 1));
});

test('고유 스킬: 단 부품의 스킬만 고를 수 있고, 무기 11종과 변형 19가지의 필살기가 모두 피해를 준다', () => {
  const [g, p] = mk(); put(g, p, 'mortar'); put(g, p, 'layer'); assert.equal(g.cmd(0, { c: 'skill', s: 'ult', i: 0, k: 'rail' }), false); assert.ok(g.cmd(0, { c: 'skill', s: 'ult', i: 0, k: 'mortar' })); assert.ok(g.cmd(0, { c: 'skill', s: 'dash', k: 'layer' })); assert.equal(g.cmd(0, { c: 'skill', s: 'dash', k: '__proto__' }), false); assert.deepEqual([p.us[0].k, p.dk], ['mortar', 'layer']);
  for (const f of [...GUNS, ...Object.keys(FORMS)]) { const F = FORMS[f], k = F ? 'mg' : f, [h, u] = mk(); u.x = u.z = u.a = 0; put(h, u, k, F ? 9 : 1, F ? [...f].map((e) => e.repeat(f.length > 1 ? 3 : 5)).join('') : ''); assert.deepEqual(u.us[0], { k, f: F ? f : '' }); u.st.crit = 0; const M = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 6.283, m = h.addMob(MOB_KEYS[0], Math.sin(a) * 8, Math.cos(a) * 8, 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true }; return m; }), sum = () => M.reduce((a, m) => a + m.mhp - m.hp, 0), base = (run(h, 3), sum()); for (const m of M) m.hp = m.mhp; u.uc[k] = 100; assert.ok(h.cmd(0, { c: 'ult' }), k); run(h, 3); assert.ok(sum() > base * 1.3, `${f} ${base | 0} ${sum() | 0}`); }
});

test('고유 돌진: 유틸 14종의 돌진이 오류 없이 돌고, 효과가 있다', () => {
  for (const k of Object.keys(DASHES)) { const [g, p] = mk(); p.x = p.z = 0; if (k !== 'base') { put(g, p, k); p.dk = k; } g.setInput(0, { mx: 0, mz: 1, a: 0 }); run(g, 0.5); g.cmd(0, { c: 'boost', on: true }); run(g, 1); assert.ok(p.z > 4, k); assert.ok(Number.isFinite(p.x + p.z), k); if (k === 'layer') assert.ok(g.objs.some((o) => o.t === 'mine' && o.own === 0)); }
});

test('무기 11종은 모두 몬스터에게 피해를 주고, 범위 무기는 무리에 강하다', () => {
  const dps = (k, n) => { const [g, p] = mk(); p.x = p.z = p.a = 0; put(g, p, k); p.st.crit = 0; const M = Array.from({ length: n }, (_, i) => { const m = g.addMob('orc', (i % 5) - 2, 8 + (i / 5 | 0), 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true }; return m; }); run(g, 6); return M.reduce((a, m) => a + m.mhp - m.hp, 0) / 6; };
  const one = {}, many = {}; for (const k of GUNS) { one[k] = dps(k, 1); many[k] = dps(k, 20); assert.ok(one[k] > 0, k); } const avg = (e, T) => { const L = GUNS.filter((k) => PARTS[k].el === e); return L.reduce((a, k) => a + T[k], 0) / L.length; }; assert.ok(avg('p', one) > avg('a', one), '하나에는 공격력'); assert.ok(avg('a', many) / avg('a', one) > 1.8 * (avg('p', many) / avg('p', one)), '무리에는 범위');
});
