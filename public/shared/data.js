// VERSION: v8.0.0 — 2026-12-29 — 성장 5단계 표(ST), 직업·필살기 삭제, 히트스캔/발사체 구분, 부스터 게이지, 레벨별 크기·외형
// 모든 밸런스 수치는 이 파일에서 조정한다. 길이 1 = 블록 1칸, 시간 단위는 초.
export const VERSION = 'v8.0.0';
export const TICK = 1 / 30;

export const RULES = {
  maxPlayers: 20, half: 320,            // 필드는 한 변 640칸의 평지. 양쪽 끝이 이어져 계속 갈 수 있다
  ramMass: 120,                         // 기지가 이 무게 이상이어야 들이받아 피해를 준다(시작 기지는 약 25)
  kingAt: 720, kingEvery: 480,          // 폐허의 왕 첫 등장 시각과, 쓰러진 뒤 더 강해져 돌아오기까지의 시간
  botBack: 10,                          // 파괴된 AI가 처음부터 다시 시작하기까지의 시간(초)
  lowHp: 0.35,                          // 체력이 이 비율 아래인 블록은 빨갛게 깜박인다
  maxLv: 5, lvDmg: 1.9, lvHp: 1.5,      // 같은 부품 2개 합성 = 등급 +1
  maxY: 7, maxParts: 150, maxBody: 121,   // 본체 최대 칸 수(11×11)
  gapCut: 0.06, gapMin: 0.35,           // 레벨이 낮은 상대에게 주는 피해: 1레벨 차이마다 -6%, 최소 35%
  focusR: 100,                          // 클릭해 지정한 대상이 이보다 멀어지면 지정이 풀린다
  pvpMul: 0.22,
  guns: 3, rearm: 3,                    // 시작할 때 무작위로 주는 무기 수. 무기가 모두 부서지면 3초 뒤 같은 수를 다시 준다
  cover: 0.04, coverMax: 0.6,           // 무기를 둘러싼 26칸 중 장벽(블록) 1칸마다 그 무기가 받는 피해 -4%, 최대 -60%
  placeHp: 0.5,                         // 새로 단 부품은 체력 50%로 시작 → 전투 중 떼었다 붙이기 방지
  dropLock: 15,                         // 무너진 부품을 본인이 다시 줍기까지의 시간(초). 상대는 바로 줍는다
  mids: 100, bosses: 42, mines: 75, lavas: 38, towers: 26,   // 맵에 유지되는 꾸러미와 함정 수
  warpT: 3,                             // 안전구역 이동에 걸리는 시간. 싸움 뒤 기다리는 시간은 단계별(ST.calm)
  loungeT: 120,                         // 안전구역에 한 번에 머무는 최대 시간
  sell: 0.4, maxProj: 6,
  bgMin: 12, bgWait: 0.5, bgGain: 13,   // 부스터 게이지: 다시 쓸 수 있는 최소량, 쓰고 나서 차기 시작할 때까지, 초당 회복량
  aimMax: 90,                           // 커서 조준점이 기지에서 떨어질 수 있는 최대 거리
  lootGap: 10,                          // 나보다 이만큼 넘게 낮은 유저가 떨어뜨린 것은 줍지 못한다
  huntGap: 10, huntN: 3, huntT: 300, markCalm: 30,   // 5분 안에 10레벨 이상 낮은 유저를 3번 잡으면 5분 동안 약탈자 표시
  polMax: 10, polV: 0.04, polGold: 1500, polUp: 1.3, // 5등급 연마: 1번에 피해 +4%, 최대 10번
  farm: 1.8,                              // 몬스터가 쫓아오지 않아 줄어든 사냥량을 채우는 일반몹 보상 배율(돈·경험치·전리품 확률)
  koStep: 100, koWait: 5, hitWait: 2.5,
};
// 레벨업 n번째에 늘어나는 본체 칸 수: 6, 5, 4, 3, 2, 이후 1
export const bodyGain = (n) => Math.max(1, 7 - n);
// 이동 속도와 사거리 배율은 레벨만으로 정해진다(강화·부품으로 오르지 않음). n = 레벨 - 1
export const speedAt = (n) => 8 + 11 * Math.exp(-n / 16);                  // 레벨 1: 19 → 10: 14.3 → 20: 11.4 → 40: 9 → 66: 8.2
export const rangeAt = (n) => 0.8 + 0.85 * Math.exp(-n / 16);              // 레벨 1: 1.65배 → 10: 1.28 → 20: 1.06 → 40: 0.87
export const sizeAt = (n) => 1 + Math.min(0.6, n * 0.008);                 // 기지 전체 크기: 레벨 1: 1배 → 20: 1.15 → 40: 1.31 → 76부터 1.6
// 부스터: 레벨이 낮을수록 게이지를 적게 쓰고 더 빠르다
export const boostUse = (n) => Math.min(50, 16 + n * 0.5);                 // 초당 소모량(전체 100). 레벨 1: 6.2초 → 20: 3.9초 → 66: 2초 동안 쓴다
export const boostMul = (n) => 1.6 + 0.5 * Math.exp(-n / 16);              // 부스터 속도 배율. 레벨 1: 2.1배 → 20: 1.75 → 66: 1.61

// ── 성장 5단계: 레벨 1~10, 11~20, 21~40, 41~65, 66~. 배열은 모두 이 순서. 설명은 docs/BALANCE.md
export const STAGE_AT = [1, 11, 21, 41, 66];
export const STAGE_NAMES = ['초급', '초중반', '중반', '중후반', '후반'];
export const stageOf = (lv) => (lv < 11 ? 0 : lv < 21 ? 1 : lv < 41 ? 2 : lv < 66 ? 3 : 4);
export const ST = {
  regenWait: [3, 3.5, 4, 4.5, 5], regen: [0.04, 0.03, 0.02, 0.016, 0.012],                    // 이만큼(초) 맞지 않으면 초당 이 비율로 수리
  coreWait: [4, 4.5, 5, 6, 7], coreRegen: [0.025, 0.02, 0.015, 0.012, 0.01],                  // 코어는 다른 부품이 맞는 중이어도 회복
  calm: [4, 6, 8, 10, 12],                                                                    // 유저와 싸운 뒤 안전구역으로 이동하기까지(초)
  fixT: [20, 40, 0, 0, 0], gunLv: [1, 1, 2, 3, 3],                                            // 부서진 무기가 저절로 돌아오는 시간(0 = 없음), 무기를 모두 잃었을 때 다시 주는 등급
  trap: [0.5, 0.75, 1, 1, 1], sale: [0.3, 0.1, 0, 0, 0], freeFix: [1, 1, 0, 0, 0],            // 맵 함정에게 받는 피해, 상점 할인, 기본 차체 무료 복구
  safeT: [20, 20, 15, 15, 15], safeCd: [0, 0, 60, 60, 60], callCost: [200, 300, 600, 1000, 1500],   // 간이 안전구역 지속·재사용(초), 보스 호출장 값
  part: [1.5, 1.15, 0.85, 0.65, 0.5], box: [1.3, 1.1, 0.9, 0.7, 0.55], item: [1, 1, 0.8, 0.6, 0.5], heal: [2, 1.5, 1, 0.8, 0.6],   // 일반몹 전리품 확률 배율
  good: [0, 0.08, 0.2, 0.35, 0.5], grade: [[90, 10, 0, 0], [78, 20, 2, 0], [64, 28, 8, 0], [52, 33, 13, 2], [42, 36, 18, 4]],       // 좋은 블록·대형 바퀴 추가 확률, 무기·유틸 1~4등급 비율(%)
  lvHeal: [1, 0.5, 0.3, 0.2, 0.1],                                                            // 레벨이 오를 때 수리되는 비율
  bMin: [2, 7, 16, 30, 50], bLo: [1, 8, 17, 35, 60], bHi: [13, 24, 45, 70, 999],              // 꾸러미 단계별 몬스터 세기(분), 풀 수 있는 레벨
  bossXp: [40, 90, 180, 350, 600], midX: [1, 1.5, 2.5, 4, 6],                                 // 꾸러미 보스 경험치, 중간몹 대장 경험치 배율
};
export const REFILL = { mid: 4, boss: 2, mine: 9, lava: 9, tower: 9 };      // 10초마다 다시 채우는 최대 수
// 합성: [등급] → 다음 등급에 필요한 같은 부품 수와 돈. 1단계(레벨 10까지)는 돈이 들지 않는다. 실패는 없다
export const FUSE = { n: [0, 2, 2, 3, 4], gold: [0, 0, 60, 300, 1500] };
export const fuseGold = (level, lv) => (level < 11 ? 0 : FUSE.gold[lv]);
// 레벨업 선물. main·sub = 가장 센 무기·두 번째 무기, mate = 그 무기를 각성시키는 짝 유틸
export const GIFTS = { 2: ['main'], 3: ['mate'], 4: ['sub'], 5: ['main2'], 6: ['box'], 7: ['submate'], 8: ['sub2'], 9: ['ibox'], 10: ['hbox'], 11: ['box'], 20: ['hbox'], 21: ['hibox'], 30: ['hbox'], 40: ['hbox'], 41: ['hbox', 'hibox'], 50: ['hbox'], 60: ['hbox'], 66: ['hbox', 'hbox'] };
export const giftsAt = (lv) => GIFTS[lv] || (lv > 66 && lv % 10 === 0 ? ['hbox', 'hibox'] : []);
export const massCap = (lv) => 45 + 6 * (lv - 1);                           // 레벨별 무게 한도
// 기지 둘레 몬스터의 세기(분): 살아남은 시간과 레벨별 상한 중 작은 쪽
const lerpAt = (T, v) => { for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const [a, x] = T[i - 1], [c, y] = T[i]; return x + ((y - x) * (v - a)) / (c - a); } const [a, x] = T.at(-2), [c, y] = T.at(-1); return y + ((y - x) / (c - a)) * (v - c); };
const EFF = [[1, 1.5], [10, 6], [20, 14], [40, 32], [65, 55]];
export const effCap = (lv) => lerpAt(EFF, lv);
// n레벨(0부터)에서 다음 레벨까지 필요한 경험치 = (40 + 45n + 14n²) × 단계별 배율
const XPK = [[1, 1], [10, 0.5], [20, 0.36], [40, 0.33], [65, 0.47], [90, 0.65]];
export const need = (n) => Math.round((40 + n * 45 + n * n * 14) * lerpAt(XPK, n + 1));
export const mobHpMul = (min) => 1 + min * 0.45 + min * min * 0.12;       // 시간(분)에 따른 몬스터 강화
export const mobAtkMul = (min) => 1 + min * 0.3;
export const mobTotal = (min) => Math.min(3000, 2400 + min * 50);           // 필드 전체의 목표 몬스터 수(유저 위치와 무관)

export const DIFF = { easy: { mob: 0.75, bot: 0.75 }, normal: { mob: 1, bot: 1 }, hard: { mob: 1.25, bot: 1.2 } };

// scan: 히트스캔(쏘는 즉시 맞는다). pj: 발사체(커서 위치로 날아가 부딪혀야 맞는다) — v 탄속, w 탄 굵기, n 기본 탄수, fan 탄 사이 벌어짐, far 사거리 끝까지 관통하며 날아감,
// lob 곡사(땅에 떨어진 곳에서만 터짐), seek 커서 둘레 이 거리 안의 적을 나눠 노림, ex 탄막 강화 1번에 늘어나는 탄수. mel: 근거리(즉시 맞음). aura: 둘레 전체 공격이라 장벽에 가리지 않는다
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
  mg:       { type: 'weapon', name: '기관총', scan: 1, hp: 70, m: 1.2, dmg: 7, cd: 0.2, range: 17, evo: 'crew', evoName: '개틀링', d: '가까운 적을 빠르게 쏜다' },
  cannon:   { type: 'weapon', name: '대포', pj: { v: 32, w: 0.55, fan: 0.1 }, hp: 100, m: 3, dmg: 34, cd: 1.5, range: 20, r: 3.2, evo: 'radar', evoName: '거포', d: '부딪히거나 커서 위치에 닿으면 터지는 포탄' },
  ballista: { type: 'weapon', name: '노포', pj: { v: 46, w: 0.55, fan: 0.08, far: 1 }, hp: 80, m: 1.8, dmg: 25, cd: 1.0, range: 22, evo: 'crew', evoName: '공성 노포', d: '일직선을 꿰뚫는다' },
  flame:    { type: 'weapon', name: '화염방사기', mel: 1, hp: 230, m: 1.5, dmg: 8.5, cd: 0.16, range: 7.5, evo: 'engine', evoName: '지옥불', d: '가까운 무리를 태운다' },
  tesla:    { type: 'weapon', name: '번개 코일', scan: 1, hp: 70, m: 1.6, dmg: 17, cd: 0.8, range: 13, n: 4, evo: 'battery', evoName: '뇌신', d: '적 사이를 옮겨 다닌다' },
  missile:  { type: 'weapon', name: '유도탄', pj: { v: 26, w: 0.5, n: 3, seek: 9 }, hp: 70, m: 1.8, dmg: 18, cd: 1.8, range: 26, r: 2.2, evo: 'radar', evoName: '유성 탄막', d: '커서 둘레의 적들에게 흩어져 날아가 터진다' },
  saw:      { type: 'weapon', name: '톱날', mel: 1, aura: 1, hp: 380, m: 1.8, dmg: 26, cd: 0.25, range: 2.4, evo: 'engine', evoName: '분쇄기', d: '닿은 적을 갈아 버린다. 옆면에 달자' },
  frost:    { type: 'weapon', name: '냉기 방출기', mel: 1, aura: 1, hp: 230, m: 1.5, dmg: 18, cd: 1.6, range: 8, evo: 'battery', evoName: '절대영도', d: '주위를 얼려 느리게 한다' },
  shotgun:  { type: 'weapon', name: '산탄포', pj: { v: 44, w: 0.4, n: 7, fan: 0.11, far: 1, ex: 2 }, mel: 1, hp: 240, m: 2, dmg: 10, cd: 1.1, range: 9.5, evo: 'crew', evoName: '폭풍 산탄포', d: '산탄 7발을 부채꼴로 뿌린다. 붙을수록 많이 맞는다' },
  laser:    { type: 'weapon', name: '레이저', scan: 1, hp: 60, m: 1.5, dmg: 4.6, cd: 0.2, range: 14, evo: 'lens', evoName: '태양 광선', d: '일직선의 적을 계속 태운다' },
  mortar:   { type: 'weapon', name: '박격포', pj: { v: 32, lob: 0.7, fan: 3.2 }, hp: 100, m: 3.4, dmg: 48, cd: 2.8, range: 28, r: 4.4, evo: 'radar', evoName: '대구경 박격포', d: '커서 위치에 떨어져 넓게 터진다. 장벽을 넘겨 쏜다' },
  rail:     { type: 'weapon', name: '레일건', scan: 1, hp: 80, m: 2.8, dmg: 95, cd: 3.8, range: 30, evo: 'battery', evoName: '전자기 가속포', d: '한 줄을 통째로 꿰뚫는 강한 한 발' },
  poison:   { type: 'weapon', name: '독 분사기', pj: { v: 24, lob: 0.1, fan: 3.4 }, hp: 70, m: 1.4, dmg: 5, cd: 3.2, range: 14, r: 3.4, evo: 'vamp', evoName: '역병 구름', d: '커서 위치에 4초간 남는 독구름을 던진다' },
  gravity:  { type: 'weapon', name: '중력포', pj: { v: 22, w: 0.7, fan: 0.3 }, hp: 80, m: 2.2, dmg: 22, cd: 3.4, range: 17, r: 6, evo: 'shield', evoName: '블랙홀', d: '부딪히거나 커서 위치에 닿으면 적을 한곳으로 끌어모은다' },
  orbit:    { type: 'weapon', name: '회전 칼날', mel: 1, aura: 1, hp: 300, m: 1.8, dmg: 20, cd: 0.4, range: 4.2, evo: 'engine', evoName: '칼날 폭풍', d: '둘레를 도는 칼날로 가까운 적을 벤다' },
  drone:    { type: 'weapon', name: '드론 격납고', pj: { v: 26, w: 0.6, n: 3, seek: 9 }, hp: 70, m: 1.7, dmg: 11, cd: 1.3, range: 21, evo: 'repair', evoName: '드론 편대', d: '드론 여러 대가 커서 둘레의 적들에게 날아가 부딪힌다' },
  drill:    { type: 'weapon', name: '드릴', mel: 1, hp: 420, m: 2.2, dmg: 30, cd: 0.2, range: 2.6, evo: 'engine', evoName: '천공기', d: '맞닿은 적 하나를 가장 빠르게 뚫는다' },
  blade:    { type: 'weapon', name: '대검', mel: 1, hp: 360, m: 2, dmg: 62, cd: 1.0, range: 5.6, evo: 'vamp', evoName: '흡혈 대검', d: '앞쪽을 반원으로 넓게 벤다' },
  lance:    { type: 'weapon', name: '장창', mel: 1, hp: 340, m: 1.8, dmg: 70, cd: 0.9, range: 7, evo: 'crew', evoName: '용기병의 창', d: '한 줄의 적을 꿰뚫어 찌른다' },
  mace:     { type: 'weapon', name: '철퇴', mel: 1, hp: 440, m: 3, dmg: 95, cd: 1.5, range: 4.6, r: 3.2, evo: 'plate', evoName: '지진추', d: '내리쳐 둘레의 적까지 띄운다' },
  fist:     { type: 'weapon', name: '강철 주먹', mel: 1, hp: 400, m: 2.2, dmg: 84, cd: 1.1, range: 4.4, evo: 'battery', evoName: '뇌격권', d: '적 하나를 세게 날려 버린다. 상대 기지도 밀려난다' },
  ram:      { type: 'weapon', name: '충각', mel: 1, hp: 520, m: 2.2, dmg: 0, cd: 0, range: 0, d: '앞면 전용. 들이받는 피해 +60%. 기지 무게 120부터 효과가 난다' },
  engine:   { type: 'util', name: '엔진', hp: 90, m: 1.8, v: 11, d: '버티는 무게 +11, 가속이 빨라진다' },
  crew:     { type: 'util', name: '병사석', hp: 80, m: 0.8, v: 0.25, d: '병사가 옆 칸 무기의 발사 속도를 25% 올린다' },
  radar:    { type: 'util', name: '조준기', hp: 60, m: 0.6, v: 0.05, d: '치명타 확률 +5%' },
  battery:  { type: 'util', name: '축전지', hp: 70, m: 1.2, v: 0.07, d: '모든 무기 발사 속도 +7%, 부스터 게이지 회복 +15%' },
  repair:   { type: 'util', name: '수리 로봇', hp: 80, m: 1, v: 5, d: '가장 많이 부서진 부품을 초당 5 수리' },
  shield:   { type: 'util', name: '보호막', hp: 80, m: 1.4, v: 70, d: '피해 70을 대신 막고 다시 찬다' },
  lens:     { type: 'util', name: '증폭 수정', hp: 60, m: 0.8, v: 0.06, d: '모든 무기 피해 +6%' },
  plate:    { type: 'util', name: '반응 장갑', hp: 160, m: 1.8, v: 0.04, d: '기지 전체가 받는 피해 -4%' },
  vamp:     { type: 'util', name: '흡수 장치', hp: 70, m: 1, v: 1.2, d: '적을 잡을 때마다 가장 약한 부품 수리 +1.2' },
  layer:    { type: 'util', name: '지뢰 살포기', hp: 80, m: 1.4, v: 1, d: '9초마다 뒤쪽에 지뢰를 떨어뜨린다' },
  mint:     { type: 'util', name: '금화 압착기', hp: 60, m: 1, v: 0.12, d: '줍는 돈 +12%' },
  heart:    { type: 'util', name: '코어 강화기', hp: 90, m: 1.4, v: 0.2, d: '코어 최대 체력 +20%' },
  magnet:   { type: 'util', name: '자석', hp: 60, m: 0.8, v: 3, d: '줍는 거리 +3' },
  booster:  { type: 'util', name: '부스터', hp: 70, m: 1, v: 0.2, d: '부스터 게이지 소모 -20%(최대 -50%), 부스터 속도 증가' },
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
  proj:  { name: '탄막', d: '모든 무기가 한 발씩 더 쏜다', v: 1, max: 6 }, pspd: { name: '탄속', d: '발사체가 15% 빨라진다', v: 0.15, max: 8 },
  area:  { name: '공격 범위', d: '폭발·범위 +12%', v: 0.12 },
  hull:  { name: '부품 체력', d: '코어와 모든 부품 체력 +15%', v: 0.15 }, armor: { name: '방어력', d: '받는 피해 -6%', v: 0.06, max: 8 },
  crit:  { name: '치명타', d: '치명타 확률 +7%', v: 0.07 },
  ram:   { name: '충돌 피해', d: '들이받는 피해 +35%', v: 0.35 }, mend: { name: '흡수 수리', d: '적 격파 시 부품 수리 +0.6', v: 0.6 },
  luck:  { name: '행운', d: '돈 +10%, 전리품이 더 잘 나온다', v: 0.1 },
};
const LEVEL_UPS = ['dmg', 'hull', 'proj', 'pspd', 'rate', 'armor', 'dmg', 'mend', 'rate', 'proj', 'crit', 'hull', 'pspd', 'dmg', 'area', 'rate', 'armor', 'luck', 'ram'];
// n번째 레벨업에서 받을 강화. 최대 횟수에 닿은 것은 건너뛴다
export const upgradeAt = (n, have) => { for (let i = 0; ; i++) { const k = LEVEL_UPS[(n - 1 + i) % LEVEL_UPS.length]; if ((have[k] || 0) < (RELICS[k].max || 99)) return k; } };

// 합성해 등급이 오를 때도 탄막과 탄속이 강해진다(발사체 무기)
export const gradeShots = (lv) => (lv >= 5 ? 2 : lv >= 3 ? 1 : 0);
export const gradeSpeed = (lv) => 1 + (lv - 1) * 0.08;
export const START_GUNS = WEAPONS.filter((k) => PARTS[k].dmg);              // 무작위 지급 대상(충각 제외)
// 무기 하나의 실제 사거리. 엔진과 정비 화면이 같이 쓴다
export const gunRange = (k, st, evo) => { const d = PARTS[k]; return d.range * (d.mel ? st.area * (evo ? 1.2 : 1) * (0.6 + 0.4 * st.range) * st.size : st.range); };
// 장벽에 사거리가 가려지는 무기인가: 곡사와 둘레 공격은 가려지지 않는다
export const direct = (k) => { const d = PARTS[k]; return d.type === 'weapon' && !!d.dmg && !d.aura && !d.pj?.lob; };

// 10레벨마다 바뀌는 기지 외형
export const LOOKS = ['떠돌이 수레', '나무 망루', '돌 성채', '철갑 요새', '공성 전차', '강철 병기', '마력 성채', '흑요석 거성', '용골 요새', '하늘 왕성', '폐허의 왕성'];
export const lookAt = (lv) => Math.min(LOOKS.length - 1, Math.floor(lv / 10));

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
  safe:   { name: '간이 안전구역', cost: 160, d: '20초간(레벨 21부터 15초) 몬스터와 피해를 막는 구역. 안에서는 부품도 천천히 낫는다' },
  mine:   { name: '지뢰 묶음', cost: 60, d: '뒤쪽에 지뢰 3개를 깐다. 나에게는 터지지 않는다' },
  lava:   { name: '용암병', cost: 80, d: '뒤쪽에 25초간 용암 웅덩이를 만든다' },
  turret: { name: '임시 포탑', cost: 110, d: '30초간 스스로 쏘는 포탑을 세운다' },
  repair: { name: '수리 키트', cost: 90, d: '모든 부품 체력 40% 회복' },
  bundle: { name: '보스 호출장', cost: 200, d: '앞쪽에 내 단계의 보스 꾸러미를 만든다' },
};
export const ITEM_KEYS = Object.keys(ITEMS);
// 랜덤상자는 두 종류: 기지 강화(부품)와 1회용(아이템). 고급은 3개가 나온다
export const BOXES = {
  box: { name: '기지 강화 상자', cost: 130, d: '블록·바퀴, 무기, 유틸 중 하나' }, ibox: { name: '1회용 상자', cost: 90, d: '1회용 아이템 하나' },
  hbox: { name: '고급 기지 강화 상자', cost: 380, hi: 1, d: '블록·바퀴, 무기, 유틸을 하나씩, 더 높은 등급으로' }, hibox: { name: '고급 1회용 상자', cost: 230, hi: 1, d: '서로 다른 1회용 아이템 3개' },
};
export const itemCost = (k, level) => Math.round((k === 'bundle' ? ST.callCost[stageOf(level)] : ITEMS[k].cost) * (1 - ST.sale[stageOf(level)]));
export const offPrice = (c, level) => Math.round(c * (1 - ST.sale[stageOf(level)]));
export const partCost = (k, lv = 1) => PARTS[k].cost || (PARTS[k].type === 'weapon' ? 110 : 85) * 2 ** (lv - 1);
export const OBJS = ['mid', 'boss', 'mine', 'lava', 'tower', 'safe', 'turret'];
export const BUNDLE = { mid: { name: '중간몹 꾸러미', rec: (min) => Math.round((50 + min * 55) / 10) * 10 }, boss: { name: '보스 꾸러미', rec: (min) => Math.round((130 + min * 130) / 10) * 10 } };
export const SAFE = -1;                                                       // 안전구역 공간 번호
export const LOUNGE = { cx: 5000, hx: 56, hz: 46, shop: [0, 10], pads: Array.from({ length: 20 }, (_, i) => [[-22, 22, -42, 42][i % 4], 36 - (i >> 2) * 18]) };   // 정비대는 유저마다 하나
export const PLAYER_COLORS = ['#e8483c', '#3a86e8', '#f0a828', '#a058d8', '#3ec46a', '#ff7ac0', '#30c8d0', '#f0ead8', '#a87048', '#c8e040', '#7a7fe8', '#8a2f4a', '#2f7a5a', '#ffb8a0', '#7fd8b0', '#b0b8c8', '#d8a0ff', '#8a8a30', '#ff6a20', '#406080'];
export const BOT_NAMES = ['칼리온', '세이라', '드레이크', '루시안', '브리엔', '카이론', '미라벨', '오르단', '페넬라', '타르곤', '아르벤', '실비아', '고르단', '에이라', '발더', '이졸데', '라그나', '셀렌', '토르빈', '노아'];
// 이어진 맵에서 두 좌표의 차이를 가까운 쪽으로 잰다. 안전구역(멀리 떨어진 별도 공간)과의 차이는 그대로 둔다
const H = RULES.half, H2 = H * 2; export const wd = (v) => (v > H ? (v < H * 3 ? v - H2 : v) : v < -H ? (v > -H * 3 ? v + H2 : v) : v);
export const LV_COLORS = ['#d8cbb0', '#7fd070', '#5fb0ff', '#c980ff', '#ffb830'];

export const fmtTime = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
