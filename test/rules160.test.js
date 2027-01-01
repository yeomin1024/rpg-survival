// VERSION: v16.0.0 — 2027-01-01 — 강화의 값어치: 하나를 키운 무기가 여러 개보다 세다
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, WEAPONS, RULES, EL_KEYS, sumXp, matXp, gunDps, partHp, mustPick, canTrait, addEl, trN } from '../public/shared/data.js';
const TWO = { cannon: 'ps', ballista: 'pb', rail: 'ps', mg: 'sp', laser: 'sp', missile: 'bp', drone: 'bp', mortar: 'ap', tesla: 'as', poison: 'ab', gravity: 'ab' };
// 두 특성에 번갈아 쓰는 흔한 방법으로 키운 무기
const grow = (k, lv) => { let mx = PARTS[k].el; while (mustPick(k, lv, mx)) mx = addEl(mx, [...[...TWO[k]].sort((a, b) => trN(mx, a) - trN(mx, b)), 'p', 's', 'b', 'a', ...EL_KEYS].find((e) => canTrait(k, lv, mx, e))); return mx; };
const pow = (k, lv) => gunDps(k, lv, grow(k, lv)) / gunDps(k, 1, PARTS[k].el);

test('한 무기를 키우면, 그 경험치만큼의 1레벨 무기를 모두 단 것보다 세다', () => {
  for (let lv = 2; lv <= 20; lv++) { const cost = 1 + sumXp('mg', lv) / matXp('mg'), L = WEAPONS.map((k) => pow(k, lv)), avg = L.reduce((a, b) => a + b) / L.length; assert.ok(avg > cost * 0.99, `Lv.${lv}: 피해 ${avg.toFixed(1)}배, 1레벨 무기 ${cost.toFixed(1)}개 값`); }
});
test('네 칸을 쓰는 10레벨 무기는 같은 자리의 1레벨 무기 네 개보다 세 배 넘게 세고, 네 배 넘게 단단하다', () => {
  for (const k of WEAPONS) { assert.ok(pow(k, RULES.wideLv) > 12, `${k} ${pow(k, 10)}`); assert.ok(pow(k, 10) > pow(k, 9) * 1.5, k); assert.ok(partHp(k, 10) > partHp(k, 1) * 4); for (let lv = 2; lv <= 20; lv++) assert.ok(gunDps(k, lv, grow(k, lv)) > gunDps(k, lv - 1, grow(k, lv - 1)) * 1.03, `${k} ${lv}`); }
});
