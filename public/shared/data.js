// VERSION: v8.5.0 — 2026-12-30 — 사거리 상한, 레벨별 배 크기, 꾸러미 단계와 전투력 제한, 가벼움 보너스, 돌진 게이지, 상점 대기 시간
// 모든 밸런스 수치는 이 파일에서 조정한다. 길이 1 = 블록 1칸, 시간 단위는 초.
export const VERSION = 'v8.5.0';
export const TICK = 1 / 30;

export const RULES = {
  maxPlayers: 20, half: 320,            // 필드는 한 변 640칸의 평지. 양쪽 끝이 이어져 계속 갈 수 있다
  ramMass: 80,                          // 기지가 이 무게 이상이어야 들이받아 피해를 준다(시작 기지는 약 20)
  kingAt: 720, kingEvery: 480,          // 폐허의 왕 첫 등장 시각과, 쓰러진 뒤 더 강해져 돌아오기까지의 시간
  botBack: 10,                          // 파괴된 AI가 처음부터 다시 시작하기까지의 시간(초)
  lowHp: 0.35,                          // 체력이 이 비율 아래인 블록은 빨갛게 깜박인다
  maxLv: 5, lvDmg: 1.9, lvHp: 1.5,      // 같은 부품 2개 합성 = 등급 +1
  maxY: 7, maxParts: 150, maxBody: 121,   // 본체 최대 칸 수(11×11)
  gapCut: 0.06, gapMin: 0.35,           // 레벨이 낮은 상대에게 주는 피해: 1레벨 차이마다 -6%, 최소 35%
  focusR: 100,                          // 클릭해 지정한 대상이 이보다 멀어지면 지정이 풀린다
  pvpMul: 0.22, ultTime: 3, ultPvp: 0.5,
  regenWait: 4, regen: 0.02,            // 4초간 맞지 않으면 초당 2% 자동 수리
  coreWait: 5, coreRegen: 0.015,        // 코어가 5초간 맞지 않으면 다른 부품이 맞는 중이어도 초당 1.5% 회복
  placeHp: 0.5,                         // 새로 단 부품은 체력 50%로 시작 → 전투 중 떼었다 붙이기 방지
  dropLock: 15,                         // 무너진 부품을 본인이 다시 줍기까지의 시간(초). 상대는 바로 줍는다
  mids: 100, bosses: 42, mines: 75, lavas: 38, towers: 26,   // 맵에 유지되는 꾸러미와 함정 수
  boostMul: 1.7, boostUse: 62, boostFill: 12.5, boostWait: 0.6, boostMin: 12,   // 돌진 게이지(0~100): 속도 배율, 초당 소모, 초당 회복, 쓴 뒤 회복이 시작되기까지, 시작에 필요한 양
  lightTop: 0.25, lightUse: 0.5, lightFill: 0.8,   // 가장 가벼울 때: 이동 속도 +25%, 게이지 소모 -50%, 회복 +80%
  solid: { mid: 2.2, boss: 3 },   // 꾸러미의 단단한 반지름
  calm: 8, warpT: 3,                    // 다른 유저와 8초 동안 싸우지 않아야 안전구역으로 이동할 수 있고, 이동에는 3초가 걸린다
  loungeT: 120,                         // 안전구역에 한 번에 머무는 최대 시간
  sell: 0.4, maxProj: 4,
  farm: 1.8,                              // 몬스터가 쫓아오지 않아 줄어든 사냥량을 채우는 일반몹 보상 배율(돈·경험치·전리품 확률)
  koStep: 100, koWait: 5, hitWait: 2.5,
  // 연사를 올린 만큼 '맞을 때마다' 생기는 효과를 줄인다: 필살기 충전(1타당), 무기의 밀치기·띄우기 기절 배율
  ultHit: 0.085, ultPvpHit: 0.24, ccMul: 0.6,
  coinMul: 0.68,                        // 주운 금화 한 개의 값 배율(연사 상향으로 늘어난 처치 수 보정, 이전 0.8)
};
// 레벨업 n번째에 늘어나는 본체 칸 수: 6, 5, 4, 3, 2, 이후 1
// 배의 단계(배 모양 본체에서만): 이 레벨부터 다음 모양이 된다. 모양과 이름만 바뀌고 수치는 그대로다
export const SHIP_AT = [1, 3, 5, 8, 12, 17], SHIP_NAMES = ['조각배', '돛단배', '쌍돛 범선', '호위함', '갈레온', '제왕의 전함'];
export const shipStage = (lv) => { let i = 0; while (i < 5 && lv >= SHIP_AT[i + 1]) i++; return i; };
export const bodyGain = (n) => Math.max(1, 7 - n);
// 이동 속도와 사거리 배율은 레벨만으로 정해진다(강화·부품으로 오르지 않음). n = 레벨 - 1
export const speedAt = (n) => 8 + 9 * Math.exp(-n / 9);                    // 레벨 1: 17 → 10: 11.3 → 30: 8.4
export const rangeAt = (n) => 0.8 + 0.85 * Math.exp(-n / 9);               // 레벨 1: 1.65배 → 10: 1.11 → 30: 0.83
// 긴 사거리 줄이기: 18칸까지는 그대로, 넘는 만큼은 35%만 더하고 28칸을 넘지 않는다. 무기끼리의 길고 짧은 순서는 지켜진다
export const REACH = { soft: 18, k: 0.35, max: 28 };
export const reachCap = (r) => (r <= REACH.soft ? r : Math.min(REACH.max, REACH.soft + (r - REACH.soft) * REACH.k));
// 배 전체 크기 배율(배 모양 본체에서만): 레벨마다 +2%, 최대 1.6배. 선체, 부품, 충돌 범위가 함께 커진다
export const sizeAt = (n) => 1 + 0.02 * Math.min(30, n);
// 가벼움 0~1: 기준 무게(레벨 1은 45, 레벨마다 +7)보다 가벼울수록 커지고, 기준의 40% 무게에서 최대가 된다
export const lightLim = (n) => 45 + 7 * n;
export const lightOf = (n, mass) => Math.max(0, Math.min(1, (lightLim(n) - mass) / (lightLim(n) * 0.6)));
// 상점(안전구역) 재입장 대기: 레벨 3까지 없음, 이후 레벨마다 +4초, 최대 45초
export const shopCd = (n) => Math.min(45, Math.max(0, n - 2) * 4);
export const need = (n) => Math.round((40 + n * 45 + n * n * 14) * 1.12);   // n레벨에서 다음 레벨까지 필요한 경험치. 1.12 = 연사 상향으로 빨라진 사냥 보정
export const mobHpMul = (min) => 1 + min * 0.45 + min * min * 0.12;       // 시간(분)에 따른 몬스터 강화
export const mobAtkMul = (min) => 1 + min * 0.3;
export const mobTotal = (min) => Math.min(3000, 2400 + min * 50);           // 필드 전체의 목표 몬스터 수(유저 위치와 무관)

export const DIFF = { easy: { mob: 0.75, bot: 0.75 }, normal: { mob: 1, bot: 1 }, hard: { mob: 1.25, bot: 1.2 } };

// type: core·block 은 뼈대(다른 부품을 붙일 수 있음). weapon·util 은 뼈대 면에만, lift(전방향 바퀴)는 본체 밑면에만 붙는다.
export const PARTS = {
  core:     { type: 'core', name: '코어', hp: 420, m: 4, d: '기지의 중심. 체력이 다하면 기지가 부서진다. 본체 크기의 정육면체 안에서 옮길 수 있다' },
  frame:    { type: 'block', name: '나무 블록', hp: 80, m: 1, cost: 6, d: '가볍고 싸다' },
  iron:     { type: 'block', name: '철 블록', hp: 200, m: 2.2, cost: 18, d: '튼튼하지만 무겁다' },
  steel:    { type: 'block', name: '강철 블록', hp: 460, m: 3.4, cost: 48, d: '아주 튼튼하고 아주 무겁다' },
  stone:    { type: 'block', name: '돌벽', hp: 150, m: 2, cost: 10, d: '값싸고 단단하지만 무거운 벽' },
  alloy:    { type: 'block', name: '경량 합금', hp: 240, m: 1.2, cost: 62, d: '철보다 튼튼하고 나무만큼 가볍다' },
  obsid:    { type: 'block', name: '흑요석 벽', hp: 950, m: 5.2, cost: 120, d: '가장 튼튼하고 가장 무겁다' },
  spike:    { type: 'block', name: '가시벽', hp: 190, m: 2.3, cost: 40, d: '물어뜯는 몬스터에게 피해를 되돌려 준다' },
  regrow:   { type: 'block', name: '재생벽', hp: 200, m: 1.8, cost: 55, d: '맞는 중에도 초당 4%씩 스스로 낫는다' },
  boom:     { type: 'block', name: '폭발벽', hp: 110, m: 1.6, cost: 34, d: '부서질 때 크게 터져 주위 적을 날린다' },
  hover:    { type: 'lift', name: '전방향 바퀴', hp: 130, m: 1, load: 9, cost: 14, d: '본체 밑면에 단다. 무게 9를 버티고 부서지지 않는다' },
  grav:     { type: 'lift', name: '대형 전방향 바퀴', hp: 320, m: 2, load: 21, cost: 55, d: '본체 밑면에 단다. 무게 21을 버티고 부서지지 않는다' },
  mg:       { type: 'weapon', name: '기관총', hp: 70, m: 1.2, dmg: 3.88, cd: 0.13, range: 17, evo: 'crew', evoName: '개틀링', d: '가까운 적을 빠르게 쏜다' },
  cannon:   { type: 'weapon', name: '대포', hp: 100, m: 3, dmg: 18.1, cd: 0.8, range: 20, r: 3.2, evo: 'radar', evoName: '거포', d: '터지는 포탄' },
  ballista: { type: 'weapon', name: '노포', hp: 80, m: 1.8, dmg: 13.75, cd: 0.55, range: 22, evo: 'crew', evoName: '공성 노포', d: '일직선을 꿰뚫는다' },
  flame:    { type: 'weapon', name: '화염방사기', mel: 1, hp: 230, m: 1.5, dmg: 5.85, cd: 0.11, range: 7.5, evo: 'engine', evoName: '지옥불', d: '가까운 무리를 태운다' },
  tesla:    { type: 'weapon', name: '번개 코일', hp: 70, m: 1.6, dmg: 9.56, cd: 0.45, range: 13, n: 4, evo: 'battery', evoName: '뇌신', d: '적 사이를 옮겨 다닌다' },
  missile:  { type: 'weapon', name: '유도탄', hp: 70, m: 1.8, dmg: 10, cd: 1, range: 26, n: 3, r: 2.2, evo: 'radar', evoName: '유성 탄막', d: '여러 발이 흩어져 터진다' },
  saw:      { type: 'weapon', name: '톱날', mel: 1, hp: 380, m: 1.8, dmg: 15.7, cd: 0.16, range: 2.4, evo: 'engine', evoName: '분쇄기', d: '닿은 적을 갈아 버린다. 옆면에 달자' },
  frost:    { type: 'weapon', name: '냉기 방출기', mel: 1, hp: 230, m: 1.5, dmg: 10.1, cd: 0.9, range: 8, evo: 'battery', evoName: '절대영도', d: '주위를 얼려 느리게 한다' },
  shotgun:  { type: 'weapon', name: '산탄포', mel: 1, hp: 240, m: 2, dmg: 18, cd: 0.6, range: 9.5, evo: 'crew', evoName: '폭풍 산탄포', d: '앞쪽 부채꼴의 무리를 밀쳐 낸다' },
  laser:    { type: 'weapon', name: '레이저', hp: 60, m: 1.5, dmg: 2.23, cd: 0.12, range: 14, evo: 'lens', evoName: '태양 광선', d: '일직선의 적을 계속 태운다' },
  mortar:   { type: 'weapon', name: '박격포', hp: 100, m: 3.4, dmg: 25.7, cd: 1.5, range: 28, r: 4.4, evo: 'radar', evoName: '대구경 박격포', d: '느리지만 멀리, 넓게 터진다' },
  rail:     { type: 'weapon', name: '레일건', hp: 80, m: 2.8, dmg: 50, cd: 2, range: 30, evo: 'battery', evoName: '전자기 가속포', d: '한 줄을 통째로 꿰뚫는 강한 한 발' },
  poison:   { type: 'weapon', name: '독 분사기', hp: 70, m: 1.4, dmg: 2.92, cd: 1.8, range: 14, r: 3.4, evo: 'vamp', evoName: '역병 구름', d: '4초간 남는 독구름을 던진다' },
  gravity:  { type: 'weapon', name: '중력포', hp: 80, m: 2.2, dmg: 11.6, cd: 1.9, range: 17, r: 6, evo: 'shield', evoName: '블랙홀', d: '적을 한곳으로 끌어모은다' },
  orbit:    { type: 'weapon', name: '회전 칼날', mel: 1, hp: 300, m: 1.8, dmg: 11.5, cd: 0.25, range: 4.2, evo: 'engine', evoName: '칼날 폭풍', d: '둘레를 도는 칼날로 가까운 적을 벤다' },
  drone:    { type: 'weapon', name: '드론 격납고', hp: 70, m: 1.7, dmg: 6.13, cd: 0.7, range: 21, n: 3, evo: 'repair', evoName: '드론 편대', d: '드론 여러 대가 흩어져 공격한다' },
  drill:    { type: 'weapon', name: '드릴', mel: 1, hp: 420, m: 2.2, dmg: 16.9, cd: 0.13, range: 2.6, evo: 'engine', evoName: '천공기', d: '맞닿은 적 하나를 가장 빠르게 뚫는다' },
  blade:    { type: 'weapon', name: '대검', mel: 1, hp: 360, m: 2, dmg: 32.9, cd: 0.55, range: 5.6, evo: 'vamp', evoName: '흡혈 대검', d: '앞쪽을 반원으로 넓게 벤다' },
  lance:    { type: 'weapon', name: '장창', mel: 1, hp: 340, m: 1.8, dmg: 37.6, cd: 0.5, range: 7, evo: 'crew', evoName: '용기병의 창', d: '한 줄의 적을 꿰뚫어 찌른다' },
  mace:     { type: 'weapon', name: '철퇴', mel: 1, hp: 440, m: 3, dmg: 53.8, cd: 0.85, range: 4.6, r: 3.2, evo: 'plate', evoName: '지진추', d: '내리쳐 둘레의 적까지 띄운다' },
  fist:     { type: 'weapon', name: '강철 주먹', mel: 1, hp: 400, m: 2.2, dmg: 49.6, cd: 0.65, range: 4.4, evo: 'battery', evoName: '뇌격권', d: '적 하나를 세게 날려 버린다. 상대 기지도 밀려난다' },
  ram:      { type: 'weapon', name: '충각', mel: 1, hp: 520, m: 2.2, dmg: 0, cd: 0, range: 0, d: '앞면 전용. 들이받는 피해 +60%. 기지 무게 80부터 효과가 난다' },
  engine:   { type: 'util', name: '엔진', hp: 90, m: 1.8, v: 11, d: '버티는 무게 +11, 가속이 빨라진다' },
  crew:     { type: 'util', name: '병사석', hp: 80, m: 0.8, v: 0.25, d: '병사가 옆 칸 무기의 발사 속도를 25% 올린다' },
  radar:    { type: 'util', name: '조준기', hp: 60, m: 0.6, v: 0.05, d: '치명타 확률 +5%' },
  battery:  { type: 'util', name: '축전지', hp: 70, m: 1.2, v: 0.07, d: '모든 무기 발사 속도 +7%, 필살기 충전 +20%' },
  repair:   { type: 'util', name: '수리 로봇', hp: 80, m: 1, v: 5, d: '가장 많이 부서진 부품을 초당 5 수리' },
  shield:   { type: 'util', name: '보호막', hp: 80, m: 1.4, v: 70, d: '피해 70을 대신 막고 다시 찬다' },
  lens:     { type: 'util', name: '증폭 수정', hp: 60, m: 0.8, v: 0.06, d: '모든 무기 피해 +6%' },
  plate:    { type: 'util', name: '반응 장갑', hp: 160, m: 1.8, v: 0.04, d: '기지 전체가 받는 피해 -4%' },
  vamp:     { type: 'util', name: '흡수 장치', hp: 70, m: 1, v: 1.2, d: '적을 잡을 때마다 가장 약한 부품 수리 +1.2' },
  layer:    { type: 'util', name: '지뢰 살포기', hp: 80, m: 1.4, v: 1, d: '9초마다 뒤쪽에 지뢰를 떨어뜨린다' },
  mint:     { type: 'util', name: '금화 압착기', hp: 60, m: 1, v: 0.12, d: '줍는 돈 +12%' },
  heart:    { type: 'util', name: '코어 강화기', hp: 90, m: 1.4, v: 0.2, d: '코어 최대 체력 +20%' },
  magnet:   { type: 'util', name: '자석', hp: 60, m: 0.8, v: 3, d: '줍는 거리 +3' },
  booster:  { type: 'util', name: '부스터', hp: 70, m: 1, v: 0.2, d: '돌진 게이지를 20% 덜 쓰고 20% 빨리 채운다. 돌진 속도도 오른다' },
};
export const PART_KEYS = Object.keys(PARTS);
export const WEAPONS = PART_KEYS.filter((k) => PARTS[k].type === 'weapon');
export const UTILS = PART_KEYS.filter((k) => PARTS[k].type === 'util');
export const isFrame = (k) => PARTS[k].type === 'block' || k === 'core';
export const lvMul = (lv) => RULES.lvDmg ** (lv - 1);
export const partHp = (k, lv) => PARTS[k].hp * RULES.lvHp ** (lv - 1);

// 레벨이 오를 때 LEVEL_UPS 순서대로 저절로 적용되는 강화. max = 최대 횟수
export const RELICS = {
  dmg:   { name: '공격력', d: '모든 무기 피해 +12%', v: 0.12 }, rate: { name: '공격속도', d: '발사 속도 +8%', v: 0.08 },
  proj:  { name: '발사탄수', d: '모든 무기가 한 발씩 더 쏜다', v: 1, max: 4 },
  area:  { name: '공격 범위', d: '폭발·범위 +12%', v: 0.12 },
  hull:  { name: '부품 체력', d: '코어와 모든 부품 체력 +15%', v: 0.15 }, armor: { name: '방어력', d: '받는 피해 -6%', v: 0.06, max: 8 },
  crit:  { name: '치명타', d: '치명타 확률 +7%', v: 0.07 },
  ram:   { name: '충돌 피해', d: '들이받는 피해 +35%', v: 0.35 }, mend: { name: '흡수 수리', d: '적 격파 시 부품 수리 +0.6', v: 0.6 },
  luck:  { name: '행운', d: '돈 +10%, 전리품이 더 잘 나온다', v: 0.1 },
};
const LEVEL_UPS = ['dmg', 'hull', 'rate', 'armor', 'dmg', 'proj', 'mend', 'rate', 'crit', 'hull', 'dmg', 'proj', 'area', 'rate', 'armor', 'luck', 'ram'];
// n번째 레벨업에서 받을 강화. 최대 횟수에 닿은 것은 건너뛴다
export const upgradeAt = (n, have) => { for (let i = 0; ; i++) { const k = LEVEL_UPS[(n - 1 + i) % LEVEL_UPS.length]; if ((have[k] || 0) < (RELICS[k].max || 99)) return k; } };

export const CLASSES = {
  warrior: { name: '전사', color: '#c8402f', start: ['saw', 'ram'], mod: { hull: 0.45, ram: 0.5, dmg: 0.15, range: -0.1 }, pro: ['부품 체력 +45%', '무기 피해 +15%', '충돌 피해 +50%'], con: '사거리 -10%', kit: '톱날과 충각', ult: '폭풍 회전' },
  mage:    { name: '마법사', color: '#6a4bc4', start: ['tesla'], mod: { area: 0.25, dmg: 0.12, hull: -0.1 }, pro: ['폭발·범위 +25%', '무기 피해 +12%'], con: '부품 체력 -10%', kit: '번개 코일', ult: '별의 폭우' },
  archer:  { name: '궁수', color: '#2f8f58', start: ['ballista'], mod: { range: 0.1, crit: 0.1, dmg: 0.15, area: -0.12 }, pro: ['사거리 +10%', '무기 피해 +15%', '치명타 확률 +10%'], con: '폭발·범위 -12%', kit: '노포', ult: '천 개의 화살' },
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
  gslime:   { name: '킹 슬라임', hp: 780, atk: 20, spd: 3.6, r: 2.1, xp: 40, boss: true, split: 'slime' },
  lich:     { name: '해골 군주', hp: 520, atk: 20, spd: 3.4, r: 1.5, xp: 40, boss: true, ring: true },
  king:     { name: '폐허의 왕', hp: 9000, atk: 40, spd: 4.4, r: 3, xp: 300, boss: true },
};
export const MOB_KEYS = Object.keys(MOBS);
export const PICKUPS = ['coin', 'part', 'heal', 'magnet', 'bomb', 'box', 'hbox', 'item', 'ibox', 'hibox'];
// 한 번 쓰면 사라지는 아이템. 대부분 맵에 새 요소를 만든다
export const ITEMS = {
  safe:   { name: '간이 안전구역', cost: 160, d: '20초간 몬스터와 피해를 막는 구역. 안에서는 부품도 천천히 낫는다' },
  mine:   { name: '지뢰 묶음', cost: 60, d: '뒤쪽에 지뢰 3개를 깐다. 나에게는 터지지 않는다' },
  lava:   { name: '용암병', cost: 80, d: '뒤쪽에 25초간 용암 웅덩이를 만든다' },
  turret: { name: '임시 포탑', cost: 110, d: '30초간 스스로 쏘는 포탑을 세운다' },
  repair: { name: '수리 키트', cost: 90, d: '모든 부품 체력 40% 회복' },
  bundle: { name: '보스 호출장', cost: 200, d: '앞쪽에 보스 꾸러미를 만든다' },
};
export const ITEM_KEYS = Object.keys(ITEMS);
// 랜덤상자는 두 종류: 기지 강화(부품)와 1회용(아이템). 고급은 3개가 나온다
export const BOXES = {
  box: { name: '기지 강화 상자', cost: 130, d: '블록·바퀴, 무기, 유틸 중 하나' }, ibox: { name: '1회용 상자', cost: 90, d: '1회용 아이템 하나' },
  hbox: { name: '고급 기지 강화 상자', cost: 380, hi: 1, d: '블록·바퀴, 무기, 유틸을 하나씩, 더 높은 등급으로' }, hibox: { name: '고급 1회용 상자', cost: 230, hi: 1, d: '서로 다른 1회용 아이템 3개' },
};
export const partCost = (k, lv = 1) => PARTS[k].cost || (PARTS[k].type === 'weapon' ? 110 : 85) * 2 ** (lv - 1);
export const OBJS = ['mid', 'boss', 'mine', 'lava', 'tower', 'safe', 'turret'];
// 꾸러미 단계: min = 몬스터 세기(생존 분 기준), rec = 권장 전투력, w = 나오는 비율. 다음 단계 권장의 1.5배를 넘는 유저는 풀 수 없다. 마지막 단계는 제한이 없다
export const TIERS = [{ min: 0, rec: 50, w: 0.3 }, { min: 2.5, rec: 200, w: 0.25 }, { min: 5, rec: 600, w: 0.2 }, { min: 8, rec: 1800, w: 0.15 }, { min: 12, rec: 5000, w: 0.1 }];
export const BUNDLE = { mid: { name: '중간몹 꾸러미', mul: 1 }, boss: { name: '보스 꾸러미', mul: 2.4 } };
export const bundleRec = (t, g) => Math.round((TIERS[g].rec * BUNDLE[t].mul) / 10) * 10;
export const bundleCap = (t, g) => (g < TIERS.length - 1 ? Math.round((TIERS[g + 1].rec * BUNDLE[t].mul * 1.5) / 10) * 10 : Infinity);
export const SAFE = -1;                                                       // 안전구역 공간 번호
export const LOUNGE = { cx: 5000, hx: 40, hz: 23, shop: [0, 10], pads: Array.from({ length: 20 }, (_, i) => [[-21, 21, -33, 33][i % 4], 18 - (i >> 2) * 9]) };   // 정비대는 유저마다 하나
export const PLAYER_COLORS = ['#e8483c', '#3a86e8', '#f0a828', '#a058d8', '#3ec46a', '#ff7ac0', '#30c8d0', '#f0ead8', '#a87048', '#c8e040', '#7a7fe8', '#8a2f4a', '#2f7a5a', '#ffb8a0', '#7fd8b0', '#b0b8c8', '#d8a0ff', '#8a8a30', '#ff6a20', '#406080'];
export const BOT_NAMES = ['칼리온', '세이라', '드레이크', '루시안', '브리엔', '카이론', '미라벨', '오르단', '페넬라', '타르곤', '아르벤', '실비아', '고르단', '에이라', '발더', '이졸데', '라그나', '셀렌', '토르빈', '노아'];
// 이어진 맵에서 두 좌표의 차이를 가까운 쪽으로 잰다. 안전구역(멀리 떨어진 별도 공간)과의 차이는 그대로 둔다
const H = RULES.half, H2 = H * 2; export const wd = (v) => (v > H ? (v < H * 3 ? v - H2 : v) : v < -H ? (v > -H * 3 ? v + H2 : v) : v);
export const LV_COLORS = ['#d8cbb0', '#7fd070', '#5fb0ff', '#c980ff', '#ffb830'];

export const fmtTime = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
