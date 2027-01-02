// VERSION: v18.0.0 — 2027-01-02 — 스킬 쿨타임과 늦은 해금, 아이템 한 칸, 무기별 사거리 모양에 맞춤
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, ultDemo } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key } from '../public/shared/build.js';
import { PARTS, WEAPONS, RULES, DRAWS, EL_KEYS, FORMS, ULTS, gunStat, traitFx, ultStat, sellOf, sellItem, trN, parseKey } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (k = 'cannon', lv = 1, mx) => { const g = new Game([{ name: 'a', cls: 'archer' }], { seed: 7, hull: 'ship' }), p = g.players[0]; g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; p.x = p.z = p.a = 0; for (const [h, u] of p.parts) if (['weapon', 'util', 'block'].includes(PARTS[u.k].type)) p.parts.delete(h); p.inv = {}; p.items = {}; p.auto = false; p.n = RULES.ultLv[0] - 1; const q = { x: 0, y: 1, z: 2, k, lv, mx: mx ?? PARTS[k].el, hp: 1 }; p.parts.set(key(0, 1, 2), q); g.recalc(p); docked(g); return [g, p, q]; };

test('뽑아서 되파는 것은 언제나 손해다', () => {
  for (const [k, d] of Object.entries(DRAWS)) { const [g, p] = mk(); let v = 0; const N = 600; for (let i = 0; i < N; i++) { p.gold = d.cost; p.inv = {}; p.items = {}; assert.ok(g.cmd(0, { c: 'buy', k })); for (const [h, n] of Object.entries(p.inv)) { const o = parseKey(h); v += sellOf(o.k, o.lv) * n; } for (const [i, n] of Object.entries(p.items)) v += sellItem(i) * n; } assert.ok(v / N < d.cost * 0.8, `${k} ${(v / N).toFixed(0)} / ${d.cost}`); assert.ok(v / N > d.cost * 0.2, k); }
});
test('특성 탭의 수치는 실제로 더해지는 값과 같다', () => {
  for (const k of WEAPONS) for (const e of EL_KEYS) for (let n = 1; n <= RULES.traitMax; n++) {
    const a = gunStat(k, ''), b = gunStat(k, e.repeat(n)), F = Object.fromEntries(traitFx(k, e, n).map(([t, v]) => [t, parseFloat(v)])); assert.equal(trN(e.repeat(n), e), n); assert.ok(Math.abs((b.over - 1) * 100 - (F['공격력'] || 0)) < 0.6, `${k} ${e}${n}`); assert.ok(Math.abs(b.area - a.area - (F['범위'] || 0)) < 1e-6); assert.ok(Math.abs(b.pv - a.pv - (F['탄 빠르기'] || 0)) < 1e-6); assert.equal(b.hits - a.hits, F['피격 개수'] || 0); assert.ok(Math.abs((b.rate / a.rate - 1) * 100 - (F['공격속도'] || 0)) < 0.6);
  }
});
test('스킬 탭의 피해와 범위는 엔진이 쓰는 값이고, 기지가 강할수록 커진다', () => {
  for (const k of WEAPONS) { const s = ultStat(k, '', 500); assert.ok(s.hit > 0 && s.R > 0 && s.per > 0 && s.end > 0, k); assert.ok(ULTS[k].R === s.R); assert.ok(ultStat(k, '', 5000).hit > s.hit); assert.ok(Math.abs(ultStat(k, '', 500, 2).hit / s.hit - 2) < 0.05); } for (const f of Object.keys(FORMS)) { const s = ultStat('mg', f, 500); assert.ok(s.x ? s.x > 1 : s.hit > 0 && s.R > 0, f); }
  const [g, p] = mk('tesla'), want = ultStat('tesla', '', p.power, p.st.dmg).hit, L = []; p.st.crit = 0; const m = g.addMob('orc', 0, 7, 0); m.hp = m.mhp = 1e9; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true, shoot: 0 }; p.guns = []; const h = g.hitMob.bind(g); g.hitMob = (a, v, ...r) => { L.push(v); return h(a, v, ...r); }; g.fire = () => false; assert.ok(g.cmd(0, { c: 'ult' })); for (let i = 0; i < 30; i++) { p.st.crit = 0; g.step(); g.flushEvents(); } assert.ok(L.some((v) => Math.abs(v * (p.st.dmg || 1) - want) < want * 0.08 || Math.abs(v - want) < want * 0.08), `${L.slice(0, 4)} / ${want}`);
});
test('스킬 움직임 보기는 효과만 만들고 끝나며, 게임 상태와 난수를 건드리지 않는다', () => {
  for (const f of [...WEAPONS, ...Object.keys(FORMS)]) {
    const k = FORMS[f] ? 'mg' : f, [g, p] = mk(k), s0 = JSON.stringify(g.snapshot(0, true)), r = g.seed, d = ultDemo({ id: 0, x: p.x, z: p.z, a: 0, power: p.power, guns: [[0, 1, 2, k, 1, '']], at: (x, z) => [x, z] }, k, FORMS[f] ? f : ''); let n = 0, t = 0; for (; t < 400; t++) { const L = d.step(1 / 30); if (!L) break; n += L.length; } assert.ok(n > 3, `${f} ${n}`); assert.ok(t < 300 && t > 60, `${f} ${t}틱`); assert.equal(JSON.stringify(g.snapshot(0, true)), s0); assert.equal(g.seed, r);
  }
});
