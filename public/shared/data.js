// VERSION: v2.1.0 — 2026-12-27 — 무쌍 전투: 몬스터 무리, 3연격, 무쌍 게이지 수치
// 게임 밸런스 수치와 정적 데이터. 규칙 코드(sim.js)와 화면(js/*)이 함께 참조한다.
export const VERSION = 'v2.1.0';
export const TILE = 16;
export const MAP_N = 80;                // 필드 한 변. 던전·기지 내부도 같은 격자의 일부만 쓴다
export const TICK = 1 / 30;

export const RULES = {
  maxPlayers: 4,
  safe: 120,                            // 시작 보호 시간(초). 이후 유저 대전 가능
  respawn: 8,
  pvpMul: 0.6,                          // 유저 진영 간 피해 배율
  maxGear: 20, maxPlus: 10,
  maxSquad: 6, maxGuard: 8,             // 동행 / 기지 배치 병사 수
  unitDown: 45,                         // 쓰러진 병사가 복귀하는 시간(초)
  dungeons: [2, 2, 2, 2, 1],            // 1~5등급 던전 입구를 항상 이만큼 유지
  fieldMobs: 170, coreHp: 3000,         // 필드 몬스터는 무리(대장 1 + 졸병)로 나온다
  pack: [9, 13], comboWait: 0.5,        // 무리 크기 / 연격이 끊기기까지의 시간(초)
  hitWait: 2.5, koWait: 6, koStep: 50,  // 연속 타격·연속 격파 유지 시간, 격파 보상 간격
  musouTime: 3,                         // 무쌍난무 지속 시간(초)
  gateGap: 9,                           // 입구 사이 최소 거리(타일)
  campCost: 200,                        // 기지 재건 비용(골드). 다시 지을 때마다 2배
  pickupRadius: 18, useRadius: 40,
};

// 직업별 장단점. wm = 무기 공격력 계수(공격 속도 차이 보정). 기술은 레벨이 아니라 착용 무기 등급(t)으로 열린다
export const CLASSES = {
  warrior: {
    name: '전사', hp: 175, mp: 60, atk: 15, def: 7, spd: 80, crit: 5, cd: 0.45, wm: 1, range: 30, melee: true,
    pros: ['체력·방어력 최고', '한 번에 여러 적을 베기', '내 병사 체력 +10%'],
    cons: ['사거리가 가장 짧음', '멀리서 쏘는 적에게 약함'],
    skills: [
      { name: '회전베기', mp: 12, cd: 4, t: 1, desc: '주위 전체를 1.8배로 베기' },
      { name: '돌진', mp: 14, cd: 6, t: 2, desc: '앞으로 돌진하며 1.5배 피해와 기절' },
      { name: '전투의 함성', mp: 22, cd: 18, t: 3, desc: '8초간 공격 +30%, 받는 피해 -35%' },
    ],
  },
  mage: {
    name: '마법사', hp: 145, mp: 120, atk: 20, def: 4, spd: 76, crit: 5, cd: 0.62, wm: 1.35, range: 140, melee: false,
    pros: ['공격력과 광역 피해 최고', '적을 느리게 만듦', '내 병사 공격력 +25%'],
    cons: ['체력·방어력 최저', '이동이 느리고 MP에 의존'],
    skills: [
      { name: '파이어볼', mp: 14, cd: 3, t: 1, desc: '폭발하는 화염구, 2배 광역 피해' },
      { name: '빙결파', mp: 20, cd: 8, t: 2, desc: '주위 적에게 1.3배 피해, 3초 감속' },
      { name: '메테오', mp: 40, cd: 16, t: 3, desc: '넓은 범위에 3.6배 운석 낙하' },
    ],
  },
  archer: {
    name: '궁수', hp: 150, mp: 80, atk: 15, def: 5, spd: 90, crit: 18, cd: 0.5, wm: 1.2, range: 170, melee: false,
    pros: ['사거리와 이동속도 최고', '치명타 확률 18%', '전리품 획득률 +20%'],
    cons: ['붙은 적에게 피해 -35%', '광역 공격과 방어가 약함'],
    skills: [
      { name: '멀티샷', mp: 12, cd: 3.5, t: 1, desc: '화살 5발을 부채꼴로 발사' },
      { name: '구르기', mp: 10, cd: 5, t: 2, desc: '이동 방향으로 구르며 잠시 무적' },
      { name: '화살비', mp: 32, cd: 14, t: 3, desc: '지정 지역에 3초간 화살 세례' },
    ],
  },
};
export const CLASS_KEYS = Object.keys(CLASSES);

export const TIERS = ['', '일반', '고급', '희귀', '영웅', '전설'];
export const TIER_COLORS = ['', '#6b5a4e', '#2f7d3a', '#1f63b8', '#8a35b0', '#c4581a'];
export const GEAR = {
  warrior: ['', '낡은 철검', '강철 장검', '기사의 대검', '용살검', '태양검 솔라리스'],
  mage: ['', '견습 지팡이', '수정 지팡이', '현자의 지팡이', '용혼 지팡이', '별의 지팡이 아스트라'],
  archer: ['', '사냥꾼 활', '합성궁', '바람의 활', '용골궁', '달의 활 루나리아'],
  armor: ['', '천 갑옷', '가죽 갑옷', '사슬 갑옷', '용린 갑옷', '수호자의 성갑'],
};
export const WEAPON_ATK = [0, 6, 16, 32, 58, 96];
export const ARMOR_DEF = [0, 3, 8, 15, 25, 38];
export const ARMOR_HP = [0, 30, 80, 160, 290, 480];
export const plusMul = (p) => 1 + 0.13 * p;
export const OPTIONS = {
  crit: ['치명타', '%', 4], hp: ['최대 HP', '', 22], ls: ['흡혈', '%', 1.5], spd: ['이동속도', '%', 2.5], atk: ['공격력', '', 4],
};

// 병사: 등급(t)만 있고 레벨은 없다
export const UNITS = {
  sword: { name: '검병', hp: 130, atk: 10, spd: 84, range: 18, cd: 0.9, desc: '앞을 막는 튼튼한 근접 병사. 받는 피해 -25%' },
  bow: { name: '궁병', hp: 65, atk: 10, spd: 82, range: 130, cd: 1.0, desc: '멀리서 한 명씩 쏘는 병사' },
  magic: { name: '마법병', hp: 58, atk: 13, spd: 78, range: 105, cd: 1.8, aoe: 26, desc: '느리지만 여러 적을 폭발로 공격' },
  heal: { name: '치유사', hp: 75, atk: 9, spd: 82, range: 85, cd: 1.5, desc: '나와 병사들을 치료' },
};
export const UNIT_KEYS = Object.keys(UNITS);
export const UNIT_MUL = [0, 1, 1.8, 3.1, 5.2, 8.5];

export const ITEMS = {
  hp: { name: 'HP 물약', desc: 'HP 45% 회복' },
  mp: { name: 'MP 물약', desc: 'MP 60% 회복' },
  recall: { name: '귀환석', desc: '즉시 내 기지로 이동' },
  enh: { name: '강화석', desc: '무기·방어구 강화에 사용' },
};
for (let t = 1; t <= 5; t++) ITEMS[`tk${t}`] = { name: `${TIERS[t]} 병사 선택권`, desc: `원하는 ${TIERS[t]} 병사 1명을 고릅니다`, ticket: t };

export const enhCost = (plus) => ({ enh: 1 + Math.floor(plus / 3), gold: 20 + plus * 25 });
export const enhChance = (plus) => [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3][plus] ?? 0;
export const fuseCost = (t) => 25 * t * t;                 // 장비·선택권·병사 합성 공통(골드)
export const dismantle = (g) => ({ gold: 10 * g.t * g.t, enh: g.t + (g.p > 2 ? 1 : 0) });

// ---------- 전투력: 무기 + 병사 (방어구는 생존력만 올리고 전투력에는 넣지 않는다) ----------
export const weaponPower = (w) => (w ? Math.round(WEAPON_ATK[w.t] * plusMul(w.p) * 4) : 0);
export const unitPower = (u) => Math.round(28 * UNIT_MUL[u.t]);
export const armyPower = (list) => list.reduce((s, u) => s + unitPower(u), 0);

// ---------- 몬스터: s = 세기 지수(필드는 fieldStr, 던전은 dungeonStr). 화면에는 전투력으로 표시 ----------
export const MOBS = {
  slime: { name: '슬라임', hp: 13, atk: 4, spd: 34, gold: 6, r: 7, range: 14, cd: 1.1, from: 1 },
  goblin: { name: '고블린', hp: 19, atk: 5, spd: 50, gold: 9, r: 7, range: 16, cd: 1.0, from: 1 },
  wolf: { name: '늑대', hp: 17, atk: 5, spd: 68, gold: 8, r: 8, range: 16, cd: 0.9, from: 2 },
  skeleton: { name: '해골 궁수', hp: 18, atk: 5, spd: 42, gold: 11, r: 7, range: 105, cd: 1.7, ranged: true, from: 2 },
  orc: { name: '오크', hp: 50, atk: 9, spd: 38, gold: 18, r: 10, range: 20, cd: 1.4, from: 3 },
  imp: { name: '화염 임프', hp: 30, atk: 9, spd: 50, gold: 20, r: 7, range: 100, cd: 2.0, ranged: true, from: 5 },
  ogre: { name: '오우거 군주', hp: 750, atk: 36, spd: 32, gold: 160, r: 18, range: 32, cd: 1.6, boss: true, from: 99 },
};
export const mobHp = (k, s) => Math.round(MOBS[k].hp * (1 + 0.28 * (s - 1)) * Math.pow(1.08, s - 1));
export const mobAtk = (k, s) => Math.round(MOBS[k].atk * (1 + 0.2 * (s - 1) + 0.006 * (s - 1) ** 2));
export const needPower = (s) => Math.round((28 * Math.pow(1.26, s - 1)) / 5) * 5;   // 권장 전투력
export const dungeonStr = (grade) => 1 + (grade - 1) * 3.8;
// 시간이 지나도 몬스터는 강해지지 않는다. 대신 맵 중앙에 가까울수록 강하다 (d = 중앙까지 거리/타일)
export const fieldStr = (d) => 1 + 8 * Math.max(0, 1 - d / 34);

// 무리 대장·우두머리 배율(졸병 기준)
export const RANK = { lead: { hp: 6, atk: 2.2 }, chief: { hp: 8, atk: 2.8 } };
// 줍는 즉시 효과가 나는 전리품
export const BUFFS = { meat: '고기! HP 20% 회복', rage: '분노! 6초간 공격 +30%, 받는 피해 -35%' };
export const COMBO = { warrior: '베기 → 넓게 베기 → 회전 참격', mage: '마력탄 → 쌍둥이 탄 → 대폭발', archer: '관통 화살 → 두 발 → 부채꼴 5발' };
export const MUSOU = { warrior: '폭풍검무', mage: '별의 폭우', archer: '천 개의 화살' };

export const THEMES = [
  { name: '고대 무덤', mobs: ['skeleton', 'slime', 'goblin'] },
  { name: '숲 동굴', mobs: ['slime', 'goblin', 'wolf'] },
  { name: '얼음 동굴', mobs: ['wolf', 'skeleton', 'slime'] },
  { name: '모래 유적', mobs: ['goblin', 'skeleton', 'orc'] },
  { name: '잿빛 화산', mobs: ['imp', 'orc', 'goblin'] },
];

export const PLAYER_COLORS = ['#e2483d', '#2f7fe0', '#e9a521', '#9a4fd0'];
export const gearName = (g) => `${g.s === 'w' ? GEAR[g.c][g.t] : GEAR.armor[g.t]}${g.p ? ` +${g.p}` : ''}`;
// 장비끼리 비교하는 내부 점수(옵션 포함)
export const gearScore = (g) => (g.s === 'w' ? WEAPON_ATK[g.t] : ARMOR_DEF[g.t]) * plusMul(g.p)
  + g.o.reduce((s, [k, v]) => s + (k === 'hp' ? v / 12 : k === 'atk' ? v : v / 3), 0);
// 이름 뒤 조사 고르기: josa('하나', '이', '가') → '하나가'
export const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1) - 0xac00; return `${w}${c >= 0 && c < 11172 && c % 28 ? a : b}`; };
