// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// 게임 밸런스 수치와 정적 데이터. 규칙 코드(sim.js)와 화면(js/*)이 함께 참조한다.
export const VERSION = 'v1.0.0';
export const TILE = 16;
export const MAP_N = 112;
export const TICK = 1 / 30;

export const RULES = {
  maxPlayers: 4,
  firstPrep: 100, prep: 75, raid: 60,   // 초
  pvpMul: 0.6,                          // 유저 간 피해 배율
  maxGear: 20,
  baseGap: 12,                          // 거점 간 최소 거리(타일)
  shopGap: 7,                           // 상점에서 떨어져야 하는 거리(타일)
  maxWalls: 40,
  maxPlus: 10,
  wildMobs: 60,
  pickupRadius: 18,
  useRadius: 34,
  shopRadius: 46,
};

// 직업별 장단점. per = 레벨당 증가량
export const CLASSES = {
  warrior: {
    name: '전사', hp: 145, mp: 50, atk: 13, def: 5, spd: 78, crit: 5,
    per: { hp: 18, mp: 5, atk: 2.7, def: 1.2 },
    cd: 0.45, range: 30, melee: true,
    pros: ['체력·방어력 최고', '한 번에 여러 적을 베기', '방벽·포탑 체력 +25%'],
    cons: ['사거리가 가장 짧음', '포탑이 많은 거점 공략이 힘듦'],
    skills: [
      { name: '회전베기', mp: 12, cd: 4, lv: 1, desc: '주위 전체를 1.8배로 베기' },
      { name: '돌진', mp: 14, cd: 6, lv: 3, desc: '앞으로 돌진하며 1.5배 피해와 기절' },
      { name: '전투의 함성', mp: 22, cd: 18, lv: 6, desc: '8초간 공격 +30%, 받는 피해 -35%' },
    ],
  },
  mage: {
    name: '마법사', hp: 95, mp: 110, atk: 17, def: 3, spd: 74, crit: 5,
    per: { hp: 15, mp: 14, atk: 4.0, def: 0.9 },
    cd: 0.62, range: 140, melee: false,
    pros: ['공격력과 광역 피해 최고', '적을 느리게 만듦', '포탑 피해 +20%'],
    cons: ['체력·방어력 최저', '이동이 느리고 MP에 의존'],
    skills: [
      { name: '파이어볼', mp: 14, cd: 3, lv: 1, desc: '폭발하는 화염구, 2배 광역 피해' },
      { name: '빙결파', mp: 20, cd: 8, lv: 3, desc: '주위 적에게 1.3배 피해, 3초 감속' },
      { name: '메테오', mp: 40, cd: 16, lv: 6, desc: '넓은 범위에 3.6배 운석 낙하' },
    ],
  },
  archer: {
    name: '궁수', hp: 115, mp: 70, atk: 13, def: 4, spd: 88, crit: 18,
    per: { hp: 17, mp: 8, atk: 3.4, def: 1.1 },
    cd: 0.5, range: 170, melee: false,
    pros: ['사거리와 이동속도 최고', '치명타 확률 18%', '전리품 획득률 +20%'],
    cons: ['붙은 적에게 피해 -35%', '광역 공격과 방어가 약함'],
    skills: [
      { name: '멀티샷', mp: 12, cd: 3.5, lv: 1, desc: '화살 5발을 부채꼴로 발사' },
      { name: '구르기', mp: 10, cd: 5, lv: 3, desc: '이동 방향으로 구르며 잠시 무적' },
      { name: '화살비', mp: 32, cd: 14, lv: 6, desc: '지정 지역에 3초간 화살 세례' },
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
export const WEAPON_ATK = [0, 6, 13, 24, 40, 62];
export const ARMOR_DEF = [0, 3, 7, 13, 21, 32];
export const ARMOR_HP = [0, 15, 35, 70, 120, 190];
export const OPTIONS = {
  crit: ['치명타', '%', 4], hp: ['최대 HP', '', 18], ls: ['흡혈', '%', 1.5], spd: ['이동속도', '%', 2.5], atk: ['공격력', '', 3],
};

// 쌓이는 아이템. buy=구매가, sell=판매가
export const ITEMS = {
  wood: { name: '나무', buy: 6, sell: 2, desc: '제작 재료' },
  stone: { name: '돌', buy: 8, sell: 3, desc: '제작 재료' },
  iron: { name: '철', buy: 18, sell: 7, desc: '제작 재료' },
  crystal: { name: '마정석', buy: 40, sell: 15, desc: '제작·거점 강화 재료' },
  enh: { name: '강화석', buy: 60, sell: 20, desc: '장비 강화에 사용' },
  hp: { name: 'HP 물약', buy: 25, sell: 8, desc: 'HP 45% 회복' },
  mp: { name: 'MP 물약', buy: 20, sell: 6, desc: 'MP 60% 회복' },
  recall: { name: '귀환석', buy: 45, sell: 15, desc: '즉시 내 거점으로 이동' },
  wall: { name: '방벽', buy: 22, sell: 6, desc: '적만 막는 벽 (나는 통과)', build: true },
  arrow: { name: '화살탑', buy: 130, sell: 40, desc: '빠른 단일 공격', build: true },
  cannon: { name: '대포탑', buy: 210, sell: 65, desc: '느린 광역 포격', build: true },
  ice: { name: '얼음탑', buy: 180, sell: 55, desc: '광역 감속', build: true },
  totem: { name: '치유 토템', buy: 200, sell: 60, desc: '나와 건물을 회복', build: true },
  trap: { name: '가시 함정', buy: 35, sell: 10, desc: '밟은 적에게 피해', build: true },
};
export const RECIPES = [
  { out: 'wall', n: 3, need: { wood: 4, stone: 2 } },
  { out: 'trap', n: 2, need: { wood: 3, iron: 2 } },
  { out: 'arrow', n: 1, need: { wood: 8, stone: 4, iron: 2 } },
  { out: 'cannon', n: 1, need: { stone: 10, iron: 6, crystal: 1 } },
  { out: 'ice', n: 1, need: { stone: 6, iron: 3, crystal: 3 } },
  { out: 'totem', n: 1, need: { wood: 8, crystal: 4 } },
  { out: 'hp', n: 2, need: { wood: 2, crystal: 1 } },
  { out: 'enh', n: 1, need: { iron: 3, crystal: 2 } },
  { out: 'recall', n: 1, need: { stone: 2, crystal: 1 } },
];
export const SHOP = ['hp', 'mp', 'recall', 'enh', 'wood', 'stone', 'iron', 'crystal', 'wall', 'trap', 'arrow', 'cannon', 'ice', 'totem'];

export const BUILDS = {
  core: { name: '거점 코어', hp: 700 },
  wall: { name: '방벽', hp: 220 },
  arrow: { name: '화살탑', hp: 200, dmg: 13, cd: 0.8, range: 115, tower: true },
  cannon: { name: '대포탑', hp: 260, dmg: 28, cd: 2.0, range: 125, aoe: 30, tower: true },
  ice: { name: '얼음탑', hp: 220, dmg: 6, cd: 1.5, range: 95, aoe: 34, slow: 2, tower: true },
  totem: { name: '치유 토템', hp: 180, cd: 1, range: 70, tower: true },
  trap: { name: '가시 함정', hp: 60, dmg: 22, cd: 1 },
};
export const CORE_COST = { wood: 15, stone: 15, iron: 4 };              // 재건 비용 (첫 설치는 무료)
export const coreUpCost = (lv) => ({ stone: 10 * lv, iron: 5 * lv, crystal: 2 * lv });
export const buildUpCost = (k, lv) => (k === 'wall' ? { stone: 2 * lv } : { iron: 3 * lv, crystal: lv });
export const baseRadius = (lv) => 6 + lv;                               // 타일
export const maxTowers = (lv) => 3 + 2 * lv;
export const enhCost = (plus) => ({ enh: 1 + Math.floor(plus / 3), gold: 20 + plus * 25 });
export const enhChance = (plus) => [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3][plus] ?? 0;
export const fuseCost = (t) => 30 * t * t;
export const gachaPrice = (wave) => 90 + 25 * Math.min(wave, 12);
export const xpNeed = (lv) => Math.floor(28 * Math.pow(lv, 1.5));

export const MOBS = {
  slime: { name: '슬라임', hp: 32, atk: 8, spd: 34, xp: 8, gold: 6, r: 7, range: 14, cd: 1.1, from: 1 },
  goblin: { name: '고블린', hp: 48, atk: 11, spd: 50, xp: 12, gold: 10, r: 7, range: 16, cd: 1.0, from: 1 },
  wolf: { name: '늑대', hp: 42, atk: 12, spd: 68, xp: 14, gold: 8, r: 8, range: 16, cd: 0.9, from: 2 },
  skeleton: { name: '해골 궁수', hp: 44, atk: 12, spd: 42, xp: 16, gold: 12, r: 7, range: 105, cd: 1.7, ranged: true, from: 2 },
  orc: { name: '오크', hp: 130, atk: 20, spd: 38, xp: 28, gold: 20, r: 10, range: 20, cd: 1.4, from: 3 },
  imp: { name: '화염 임프', hp: 75, atk: 21, spd: 50, xp: 30, gold: 22, r: 7, range: 100, cd: 2.0, ranged: true, from: 5 },
  ogre: { name: '오우거 군주', hp: 1100, atk: 40, spd: 32, xp: 260, gold: 220, r: 18, range: 32, cd: 1.6, boss: true, from: 99 },
};
export const mobHp = (k, lv) => Math.round(MOBS[k].hp * (1 + 0.28 * (lv - 1)) * Math.pow(1.08, lv - 1));
export const mobAtk = (k, lv) => Math.round(MOBS[k].atk * (1 + 0.2 * (lv - 1) + 0.006 * (lv - 1) ** 2));

export const PLAYER_COLORS = ['#e2483d', '#2f7fe0', '#e9a521', '#9a4fd0'];
export const gearName = (g) => `${g.s === 'w' ? GEAR[g.c][g.t] : GEAR.armor[g.t]}${g.p ? ` +${g.p}` : ''}`;
export const gearPower = (g) => (g.s === 'w' ? WEAPON_ATK[g.t] : ARMOR_DEF[g.t]) * (1 + 0.13 * g.p)
  + g.o.reduce((s, [k, v]) => s + (k === 'hp' ? v / 12 : k === 'atk' ? v : v / 3), 0);
export const gearSell = (g) => Math.round(14 * g.t * g.t * (1 + g.p * 0.3));
export const dismantle = (g) => ({ iron: 1 + g.t, ...(g.t > 1 ? { crystal: g.t - 1 } : { wood: 2 }), ...(g.t > 2 || g.p > 2 ? { enh: Math.max(1, g.t - 2) } : {}) });
