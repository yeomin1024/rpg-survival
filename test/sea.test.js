// VERSION: v17.0.0 — 2027-01-02 — 기관총이 여러 줄기로 보여도 실제 발사 횟수를 센다
import test from 'node:test';
import assert from 'node:assert/strict';
import { gunStat, PARTS, MOBS, WEAPONS } from '../public/shared/data.js';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key } from '../public/shared/build.js';
import { setLogLevel } from '../public/shared/log.js';
import { applyTheme } from '../public/sea/theme.js';

setLogLevel('SILENT');

test('발사 간격: 30Hz 틱에 잘려도 정해진 간격대로 쏜다', () => {
  const g = new Game([{ name: 'a', cls: 'warrior' }], { seed: 3 }); g.objs = []; g.fillMap = g.spawn = () => {}; g.mobs = [];
  const p = g.players[0]; for (const [h, q] of [...p.parts]) if (!['core', 'hover', 'wall'].includes(q.k)) p.parts.delete(h);
  p.parts.delete(key(1, 1, 1)); p.parts.set(key(1, 1, 1), { x: 1, y: 1, z: 1, k: 'mg', lv: 1, hp: 1 }); g.recalc(p); p.x = p.z = 0;
  const m = g.addMob('orc', 0, 6, 0); m.hp = m.mhp = 1e9; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true };
  let shots = 0; const fire = g.fire.bind(g); g.fire = (a, b) => { const r = fire(a, b); if (r) shots++; return r; }; for (let i = 0; i < 1800; i++) { m.x = m.wx = 0; m.z = m.wz = 6; g.step(); g.flushEvents(); }
  const want = 60 * gunStat('mg', PARTS.mg.el).rate * p.st.rate;   /* 타고난 공격속도 특성까지 더한 값 */ assert.ok(Math.abs(shots - want) <= 3, `${shots} / ${want}`);
});

test('바다 테마: 이름과 문장 속 용어가 바뀌고 조사가 맞으며, 두 번 바꿔도 같다', () => {
  const old = { core: PARTS.core.name, king: MOBS.king.name };
  const sea = applyTheme();
  assert.equal(PARTS.hover.name, '부력통'); assert.equal(MOBS.king.name, '크라켄');
  for (const [a, b] of [
    ['기지의 선원실이 파괴되었습니다', '배의 선원실이 파괴되었습니다'], ['나무 벽을 달았습니다', '널빤지 벽을 달았습니다'], ['가까운 꾸러미가 없습니다', '가까운 보물섬이 없습니다'], ['꾸러미를 쳤습니다', '보물섬을 쳤습니다'], ['강철 가시벽 Lv.10', '강철 성게벽 Lv.10'],
    ['지뢰, 용암, 감전탑은 범위 피해', '기뢰, 불기름, 번개 부표는 범위 피해'], [`${old.king}까지 1:00`, '크라켄까지 1:00'], ['엔진 옆에', '증기 기관 옆에'], ['몬스터나 상대', '바다 괴물이나 상대'],
  ]) { assert.equal(sea(a), b); assert.equal(sea(sea(a)), b); }
  // 엔진이 실제로 내보내는 알림에 옛 용어가 남지 않는다
  const g = new Game(Array.from({ length: 20 }, (_, i) => ({ name: `B${i}`, cls: ['warrior', 'mage', 'archer'][i % 3], bot: true })), { seed: 7 }), L = new Set();
  g.time = 700; g.kingT = 705;
  for (let i = 0; i < 1800; i++) { g.step(); for (const e of g.events) if (e.e === 'msg') L.add(sea(e.m)); g.flushEvents(); }
  g.killCar(g.players[0], null); for (const e of g.events) if (e.e === 'msg') L.add(sea(e.m));
  assert.ok(L.size > 3); for (const m of L) assert.doesNotMatch(m, /코어|블록|조타대|꾸러미|바퀴|기지|안전구역|폐허|본체/, m);
  assert.ok(WEAPONS.length > 0);
});
