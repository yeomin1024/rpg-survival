// VERSION: v3.0.0 — 2026-12-27 — 3D 이동 기지 조립 + 로그라이크 서바이벌로 전면 개편
// 모든 밸런스 수치는 이 파일에서 조정한다. 길이 1 = 블록 1칸, 시간 단위는 초.
export const VERSION = 'v3.0.0';
export const TICK = 1 / 30;

export const RULES = {
  maxPlayers: 4, half: 110,             // 필드는 한 변 220칸의 평지
  safe: 120,                            // 시작 후 유저끼리 피해가 없는 시간
  kingAt: 720,                          // 폐허의 왕 등장 시각. 가장 큰 피해를 준 사람이 왕관을 얻는다
  maxLv: 5, lvDmg: 1.9, lvHp: 1.5,      // 같은 부품 2개 합성 = 등급 +1
  bound: { x: 3, y: 4, z: 4 }, maxParts: 90,
  pvpMul: 0.35, ultTime: 3, ultPvp: 0.5,
  regenWait: 4, regen: 0.02,            // 4초간 맞지 않으면 초당 2% 자동 수리
  placeHp: 0.5,                         // 새로 단 부품은 체력 50%로 시작 → 전투 중 떼었다 붙이기 방지
  lootKeep: 0.6,                        // 격파된 차량의 부품이 떨어질 확률
  dungeons: 5, arenaR: 34, koStep: 100, koWait: 5, hitWait: 2.5, rerollCost: 15,
};
export const need = (n) => 10 + n * 8 + Math.floor(n * n * 0.35);          // n번째 보급까지 필요한 고철
export const mobHpMul = (min) => 1 + min * 0.4 + min * min * 0.08;       // 시간(분)에 따른 몬스터 강화
export const mobAtkMul = (min) => 1 + min * 0.3;
export const mobCount = (min) => Math.min(105, 38 + min * 9);               // 유저 한 명 주변의 목표 몬스터 수

export const DIFF = { easy: { mob: 0.75, bot: 0.7 }, normal: { mob: 1, bot: 0.9 }, hard: { mob: 1.25, bot: 1.05 } };

// type: core·block 은 뼈대(다른 부품을 붙일 수 있음). wheel·weapon·util 은 뼈대 면에만 붙는다.
export const PARTS = {
  core:     { type: 'core', name: '코어', hp: 420, m: 4, d: '부서지면 끝. 블록으로 감싸 지킨다' },
  frame:    { type: 'block', name: '나무 블록', hp: 80, m: 1, cost: 6, d: '가볍고 싸다' },
  iron:     { type: 'block', name: '철 블록', hp: 200, m: 2.2, cost: 18, d: '튼튼하지만 무겁다' },
  steel:    { type: 'block', name: '강철 블록', hp: 460, m: 3.4, cost: 48, d: '아주 튼튼하고 아주 무겁다' },
  wheel:    { type: 'wheel', name: '바퀴', hp: 130, m: 1, load: 9, cost: 14, d: '무게 9를 버틴다. 한쪽만 남으면 그쪽으로 쏠린다' },
  tread:    { type: 'wheel', name: '무한궤도', hp: 320, m: 2.5, load: 20, cost: 55, d: '무게 20을 버틴다' },
  mg:       { type: 'weapon', name: '기관총', hp: 70, m: 1.2, dmg: 7, cd: 0.2, range: 17, evo: 'crew', evoName: '개틀링', d: '가까운 적을 빠르게 쏜다' },
  cannon:   { type: 'weapon', name: '대포', hp: 100, m: 3, dmg: 34, cd: 1.5, range: 20, r: 3.2, evo: 'radar', evoName: '거포', d: '터지는 포탄' },
  ballista: { type: 'weapon', name: '노포', hp: 80, m: 1.8, dmg: 26, cd: 1.0, range: 24, evo: 'crew', evoName: '공성 노포', d: '일직선을 꿰뚫는다' },
  flame:    { type: 'weapon', name: '화염방사기', hp: 80, m: 1.5, dmg: 6, cd: 0.16, range: 7.5, evo: 'engine', evoName: '지옥불', d: '가까운 무리를 태운다' },
  tesla:    { type: 'weapon', name: '번개 코일', hp: 70, m: 1.6, dmg: 17, cd: 0.8, range: 13, n: 4, evo: 'battery', evoName: '뇌신', d: '적 사이를 옮겨 다닌다' },
  missile:  { type: 'weapon', name: '유도탄', hp: 70, m: 1.8, dmg: 18, cd: 1.8, range: 26, n: 3, r: 2.2, evo: 'radar', evoName: '유성 탄막', d: '여러 발이 흩어져 터진다' },
  saw:      { type: 'weapon', name: '톱날', hp: 170, m: 1.8, dmg: 16, cd: 0.25, range: 2.2, evo: 'engine', evoName: '분쇄기', d: '닿은 적을 갈아 버린다. 옆면에 달자' },
  frost:    { type: 'weapon', name: '냉기 방출기', hp: 80, m: 1.5, dmg: 8, cd: 1.6, range: 8, evo: 'battery', evoName: '절대영도', d: '주위를 얼려 느리게 한다' },
  ram:      { type: 'weapon', name: '충각', hp: 260, m: 2.2, dmg: 0, cd: 0, range: 0, d: '앞면 전용. 들이받는 피해 +60%' },
  engine:   { type: 'util', name: '엔진', hp: 90, m: 1.8, v: 11, d: '출력 증가. 무거운 차에 필수' },
  crew:     { type: 'util', name: '병사석', hp: 80, m: 0.8, v: 0.25, d: '병사가 옆 칸 무기의 발사 속도를 25% 올린다' },
  radar:    { type: 'util', name: '조준기', hp: 60, m: 0.6, v: 0.1, d: '모든 무기 사거리 +10%' },
  battery:  { type: 'util', name: '축전지', hp: 70, m: 1.2, v: 0.07, d: '모든 무기 발사 속도 +7%, 필살기 충전 +20%' },
  repair:   { type: 'util', name: '수리 로봇', hp: 80, m: 1, v: 5, d: '가장 많이 부서진 부품을 초당 5 수리' },
  shield:   { type: 'util', name: '보호막', hp: 80, m: 1.4, v: 70, d: '피해 70을 대신 막고 다시 찬다' },
  magnet:   { type: 'util', name: '자석', hp: 60, m: 0.8, v: 3, d: '줍는 거리 +3' },
  booster:  { type: 'util', name: '부스터', hp: 70, m: 1, v: 0.2, d: '돌진 대기 시간 -20%, 돌진 위력 증가' },
};
export const PART_KEYS = Object.keys(PARTS);
export const WEAPONS = PART_KEYS.filter((k) => PARTS[k].type === 'weapon');
export const UTILS = PART_KEYS.filter((k) => PARTS[k].type === 'util');
export const isFrame = (k) => PARTS[k].type === 'block' || k === 'core';
export const lvMul = (lv) => RULES.lvDmg ** (lv - 1);
export const partHp = (k, lv) => PARTS[k].hp * RULES.lvHp ** (lv - 1);

export const RELICS = {
  dmg: { name: '화약 배합', d: '무기 피해 +12%', v: 0.12 }, rate: { name: '윤활유', d: '발사 속도 +8%', v: 0.08 },
  area: { name: '확산 신관', d: '폭발·범위 +12%', v: 0.12 }, range: { name: '망원경', d: '사거리 +8%', v: 0.08 },
  hull: { name: '이중 용접', d: '부품 체력 +12%', v: 0.12 }, armor: { name: '경사 장갑', d: '받는 피해 -6%', v: 0.06 },
  crit: { name: '조준경', d: '치명타 확률 +6%', v: 0.06 }, power: { name: '터보차저', d: '출력 +12%', v: 0.12 },
  ram: { name: '강철 이빨', d: '충돌 피해 +35%', v: 0.35 }, scrap: { name: '고철상', d: '고철 획득 +12%', v: 0.12 },
  mend: { name: '흡혈 기어', d: '적 격파 시 부품 수리 +0.6', v: 0.6 }, luck: { name: '행운의 나사', d: '높은 등급이 더 잘 나옴', v: 0.05 },
};
export const RELIC_KEYS = Object.keys(RELICS);

export const CLASSES = {
  warrior: { name: '전사', color: '#c8402f', start: ['saw', 'ram'], mod: { hull: 0.35, ram: 0.5, dmg: 0.1, range: -0.1 }, pro: ['부품 체력 +35%', '무기 피해 +10%', '충돌 피해 +50%'], con: '사거리 -10%', kit: '톱날과 충각', ult: '폭풍 회전' },
  mage:    { name: '마법사', color: '#6a4bc4', start: ['tesla'], mod: { area: 0.25, dmg: 0.12, hull: -0.1 }, pro: ['폭발·범위 +25%', '무기 피해 +12%'], con: '부품 체력 -10%', kit: '번개 코일', ult: '별의 폭우' },
  archer:  { name: '궁수', color: '#2f8f58', start: ['ballista'], mod: { range: 0.12, power: 0.15, area: -0.12 }, pro: ['사거리 +12%', '엔진 출력 +15%'], con: '폭발·범위 -12%', kit: '노포', ult: '천 개의 화살' },
};
export const CLASS_KEYS = Object.keys(CLASSES);

export const MOBS = {
  slime:    { name: '슬라임', hp: 14, atk: 3, spd: 3.4, r: 0.55, xp: 1, from: 0, w: 5 },
  goblin:   { name: '고블린', hp: 22, atk: 4, spd: 4.6, r: 0.5, xp: 1, from: 0.4, w: 6 },
  wolf:     { name: '늑대', hp: 20, atk: 4, spd: 7.6, r: 0.6, xp: 2, from: 1.5, w: 3 },
  skeleton: { name: '해골 궁수', hp: 22, atk: 7, spd: 3.8, r: 0.5, xp: 2, from: 2.5, w: 3, shoot: 13 },
  orc:      { name: '오크', hp: 70, atk: 9, spd: 3.7, r: 0.85, xp: 4, from: 4, w: 3 },
  imp:      { name: '임프', hp: 34, atk: 9, spd: 5.4, r: 0.5, xp: 3, from: 6, w: 3, shoot: 15, fly: 1.6 },
  ogre:     { name: '오우거', hp: 620, atk: 24, spd: 4, r: 1.9, xp: 40, boss: true },
  king:     { name: '폐허의 왕', hp: 9000, atk: 40, spd: 4.4, r: 3, xp: 300, boss: true },
};
export const MOB_KEYS = Object.keys(MOBS);
export const GRADES = [
  { name: '일반', min: 2, rec: 130, color: '#9fd080' }, { name: '희귀', min: 5, rec: 480, color: '#6fb8ff' },
  { name: '영웅', min: 8, rec: 1200, color: '#d08aff' }, { name: '전설', min: 11, rec: 2600, color: '#ffc040' },
];
export const THEMES = [{ name: '고대 무덤', mobs: ['skeleton', 'goblin'] }, { name: '늑대 굴', mobs: ['wolf', 'goblin'] }, { name: '오크 요새', mobs: ['orc', 'goblin'] }, { name: '불타는 균열', mobs: ['imp', 'orc'] }];
export const PICKUPS = ['scrap', 'part', 'heal', 'magnet', 'bomb', 'chest'];
export const PLAYER_COLORS = ['#e8483c', '#3a86e8', '#f0a828', '#a058d8'];
export const LV_COLORS = ['#d8cbb0', '#7fd070', '#5fb0ff', '#c980ff', '#ffb830'];

export const fmtTime = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
