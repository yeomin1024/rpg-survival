// VERSION: v15.0.0 — 2027-01-01 — 무기 스탯 6가지의 단계 합과 여럿을 맞히는 무기 확인
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key, autoSpot } from '../public/shared/build.js';
import { PARTS, EL, ULTS, RULES, FORMS, MOB_KEYS } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const GUNS = Object.keys(PARTS).filter((k) => PARTS[k].type === 'weapon');
const mk = (n = 1) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: 'archer' })), { seed: 7 }), p = g.players[0]; g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; for (const [h, q] of p.parts) if (['weapon', 'util', 'block'].includes(PARTS[q.k].type)) p.parts.delete(h); p.inv = {}; p.auto = false; g.recalc(p); docked(g); return [g, p]; };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) { g.step(); g.flushEvents(); } };
const put = (g, p, k, lv = 1, mx = '') => { const c = autoSpot(p.parts, k, lv); assert.ok(c, `${k} ${lv}`); const q = { x: c[0], y: c[1], z: c[2], k, lv, mx, hp: 1 }; p.parts.set(key(...c), q); g.recalc(p); q.hp = q.mhp; return q; };

test('근거리 무기가 없고, 모든 무기가 네 속성 가운데 하나에 특화돼 있다', () => {
  assert.equal(GUNS.length, 11); for (const k of GUNS) { assert.ok(!PARTS[k].mel, k); assert.ok(EL[PARTS[k].el], k); assert.ok(ULTS[k]?.name, k); } for (const k of ['saw', 'blade', 'ram', 'shotgun', 'orbit']) assert.ok(!PARTS[k], k);
  for (const e of ['p', 's', 'b', 'a']) assert.ok(GUNS.filter((k) => PARTS[k].el === e).length >= 2, e);
  for (const k of GUNS) { const t = PARTS[k].st; assert.equal(t.length, 6); assert.ok(t.every((v) => Number.isInteger(v) && v >= 1 && v <= 5), k); assert.equal(t.reduce((a, b) => a + b), 18, `${k}: 단계 합이 같다`); assert.ok(PARTS[k].role && PARTS[k].pro && PARTS[k].con); if (k !== 'cannon') assert.ok(Math.max(...t) >= 4 && Math.min(...t) <= 2, `${k}: 장점과 단점이 있다`); }
  assert.deepEqual(PARTS.cannon.st, [3, 3, 3, 3, 3, 3], '밸런스형'); assert.equal(new Set(GUNS.map((k) => PARTS[k].st.join())).size, 11);
});

test('같은 무기를 얻어도 저절로 합쳐지지 않고, 여러 개 달 수 있다', () => {
  const [g, p] = mk(); g.give(p, 'mg', 1, 4); assert.equal(p.inv['mg:1:s'], 4); run(g, 8); assert.equal(p.inv['mg:1:s'], 4); assert.ok(g.cmd(0, { c: 'mountAll' })); const L = [...p.parts.values()].filter((q) => q.k === 'mg'); assert.equal(L.length, 4); assert.ok(L.every((q) => q.lv === 1));
});

test('고유 스킬: 단 부품의 스킬만 고를 수 있고, 무기 11종과 변형 19가지의 필살기가 모두 피해를 준다', () => {
  const [g, p] = mk(); p.n = RULES.ultLv[0] - 1; put(g, p, 'mortar'); put(g, p, 'layer'); assert.equal(g.cmd(0, { c: 'skill', s: 'ult', i: 0, k: 'rail' }), false); assert.ok(g.cmd(0, { c: 'skill', s: 'ult', i: 0, k: 'mortar' })); assert.equal(g.cmd(0, { c: 'skill', s: 'dash', k: 'layer' }), false, '돌진은 없다'); assert.equal(p.us[0].k, 'mortar');
  for (const f of [...GUNS, ...Object.keys(FORMS)]) { const F = FORMS[f], k = F ? 'mg' : f, [h, u] = mk(); u.x = u.z = u.a = 0; u.n = 1; put(h, u, k, F ? 9 : 1, F ? [...f].map((e) => e.repeat(f.length > 1 ? 3 : 5)).join('') : ''); assert.deepEqual(u.us[0], { k, f: F ? f : '' }); u.st.crit = 0; const M = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 6.283, m = h.addMob(MOB_KEYS[0], Math.sin(a) * 8, Math.cos(a) * 8, 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true }; return m; }), sum = () => M.reduce((a, m) => a + m.mhp - m.hp, 0), base = (run(h, 3), sum()); for (const m of M) m.hp = m.mhp; u.uc[k] = 100; assert.ok(h.cmd(0, { c: 'ult' }), k); run(h, 3); assert.ok(sum() > base * 1.3, `${f} ${base | 0} ${sum() | 0}`); }
});

test('무기 11종은 모두 몬스터에게 피해를 주고, 범위 무기는 무리에 강하다', () => {
  const dps = (k, n) => { const [g, p] = mk(); p.x = p.z = p.a = 0; put(g, p, k); p.st.crit = 0; const M = Array.from({ length: n }, (_, i) => { const m = g.addMob('orc', (i % 5) - 2, 8 + (i / 5 | 0), 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true }; return m; }); run(g, 6); return M.reduce((a, m) => a + m.mhp - m.hp, 0) / 6; };
  const one = {}, many = {}; for (const k of GUNS) { one[k] = dps(k, 1); many[k] = dps(k, 20); assert.ok(one[k] > 0, k); } const avg = (L) => L.reduce((a, k) => a + many[k] / one[k], 0) / L.length, H = (f) => GUNS.filter((k) => f(PARTS[k].st[5])); assert.ok(avg(H((v) => v >= 4)) > avg(H((v) => v <= 2)) * 1.2, '피격 개수가 많을수록 무리에 강하다'); const v = Object.values(one); assert.ok(Math.max(...v) / Math.min(...v) < 3, `한 대상 피해 차이 ${JSON.stringify(one)}`);
});
