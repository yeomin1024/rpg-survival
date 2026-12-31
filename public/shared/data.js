// VERSION: v9.1.0 — 2026-12-31 — 선원실(코어) 6칸, 벽, 한 층 배치, 무작위 무기 3개, 부스터 강화 없음
// 모든 밸런스 수치는 이 파일에서 조정한다. 길이 1 = 부품 1칸, 시간 단위는 초.
export const VERSION = 'v9.1.0';
export const TICK = 1 / 30;

export const RULES = {
  maxPlayers: 20, half: 320,            // 필드는 한 변 640칸의 평지. 양쪽 끝이 이어져 계속 갈 수 있다
  ramMass: 80,                          // 기지가 이 무게 이상이어야 들이받아 피해를 준다(시작 기지는 약 20)
  kingAt: 720, kingEvery: 480,          // 폐허의 왕 첫 등장 시각과, 쓰러진 뒤 더 강해져 돌아오기까지의 시간
  botBack: 10,                          // 파괴된 AI가 처음부터 다시 시작하기까지의 시간(초)
  lowHp: 0.35,                          // 체력이 이 비율 아래인 부품은 빨갛게 깜박인다
  maxLv: 5, lvDmg: 1.9, lvHp: 1.5,      // 유틸 최고 등급과 등급마다의 전투력·체력 배율. 무기는 아래 ENH·GROW 를 쓴다
  gunLv: 10, gunHp: 1.3,                // 무기 최고 등급, 등급마다의 체력 배율
  baseBody: 21, maxBody: 121, cellMass: 0.35,   // 본체 시작 칸 수(5×5 에서 귀퉁이를 뺀 모양)와 최대 칸 수(11×11), 한 칸의 무게
  maxParts: 150, startGuns: 3,          // 처음에 받는 서로 다른 무작위 무기 수
  gapCut: 0.06, gapMin: 0.35,           // 레벨이 낮은 상대에게 주는 피해: 1레벨 차이마다 -6%, 최소 35%
  focusR: 100,                          // 클릭해 지정한 대상이 이보다 멀어지면 지정이 풀린다
  pvpMul: 0.22, ultTime: 3, ultPvp: 0.5,
  regenWait: 4, regen: 0.02,            // 4초간 맞지 않으면 초당 2% 자동 수리
  coreWait: 5, coreRegen: 0.015,        // 코어가 5초간 맞지 않으면 다른 부품이 맞는 중이어도 초당 1.5% 회복
  placeHp: 0.5,                         // 새로 단 부품은 체력 50%로 시작 → 전투 중 떼었다 붙이기 방지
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
// 레벨업 n번째에 늘어나는 본체 칸 수: 6, 5, 4, 3, 2, 이후 1(bodyGain)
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
export const need = (n) => Math.round((40 + n * 45 + n * n * 14) * 1.35);   // n레벨에서 다음 레벨까지 필요한 경험치. 1.35 = 무기 3개로 시작해 빨라진 사냥 보정(이전 1.12)
export const mobHpMul = (min) => 1 + min * 0.45 + min * min * 0.12;       // 시간(분)에 따른 몬스터 강화
export const mobAtkMul = (min) => 1 + min * 0.3;
export const mobTotal = (min) => Math.min(3000, 2400 + min * 50);           // 필드 전체의 목표 몬스터 수(유저 위치와 무관)

export const DIFF = { easy: { mob: 0.75, bot: 0.75 }, normal: { mob: 1, bot: 1 }, hard: { mob: 1.25, bot: 1.2 } };

// type: core(선원실)·block(벽)·weapon·util 은 본체 위 한 층에 놓고, lift(전방향 바퀴)는 본체 밑면에 단다. 한 칸에는 부품 하나만.
export const PARTS = {
  core:     { type: 'core', name: '선원실', hp: 420, m: 4, d: '기지의 중심. 6칸을 차지한다. 체력이 다하면 기지가 부서진다. 본체 위에서 옮길 수 있다' },
  frame:    { type: 'block', name: '나무 벽', hp: 80, m: 1, cost: 6, d: '가볍고 싸다' },
  iron:     { type: 'block', name: '철벽', hp: 200, m: 2.2, cost: 18, d: '튼튼하지만 무겁다' },
  steel:    { type: 'block', name: '강철 벽', hp: 460, m: 3.4, cost: 48, d: '아주 튼튼하고 아주 무겁다' },
  stone:    { type: 'block', name: '돌벽', hp: 150, m: 2, cost: 10, d: '값싸고 단단하지만 무거운 벽' },
  alloy:    { type: 'block', name: '합금 벽', hp: 240, m: 1.2, cost: 62, d: '철보다 튼튼하고 나무만큼 가볍다' },
  obsid:    { type: 'block', name: '흑요석 벽', hp: 950, m: 5.2, cost: 120, d: '가장 튼튼하고 가장 무겁다' },
  spike:    { type: 'block', name: '가시벽', hp: 190, m: 2.3, cost: 40, d: '물어뜯는 몬스터에게 피해를 되돌려 준다' },
  regrow:   { type: 'block', name: '재생벽', hp: 200, m: 1.8, cost: 55, d: '맞는 중에도 초당 4%씩 스스로 낫는다' },
  boom:     { type: 'block', name: '폭발벽', hp: 110, m: 1.6, cost: 34, d: '부서질 때 크게 터져 주위 적을 날린다' },
  hover:    { type: 'lift', name: '전방향 바퀴', hp: 130, m: 1, load: 9, cost: 14, d: '본체 밑면에 단다. 무게 9를 버티고 부서지지 않는다' },
  grav:     { type: 'lift', name: '대형 전방향 바퀴', hp: 320, m: 2, load: 21, cost: 55, d: '본체 밑면에 단다. 무게 21을 버티고 부서지지 않는다' },
  // 무기는 속성(el) 하나에 특화된다. p 공격력, s 공격속도, b 탄막, a 범위
  cannon:   { type: 'weapon', el: 'p', name: '대포', hp: 100, m: 3, dmg: 48, cd: 1.6, range: 20, r: 1.5, evo: 'radar', evoName: '거포', d: '묵직한 한 발로 하나를 부순다' },
  ballista: { type: 'weapon', el: 'p', name: '노포', hp: 80, m: 1.8, dmg: 26, cd: 0.95, range: 22, evo: 'crew', evoName: '공성 노포', d: '굵은 화살이 여럿을 꿰뚫는다. 뒤로 갈수록 약해진다' },
  rail:     { type: 'weapon', el: 'p', name: '레일건', hp: 80, m: 2.8, dmg: 80, cd: 2.8, range: 30, evo: 'battery', evoName: '전자기 가속포', d: '가장 느리고 가장 센 한 발' },
  mg:       { type: 'weapon', el: 's', name: '기관총', hp: 70, m: 1.2, dmg: 3.5, cd: 0.1, range: 17, evo: 'crew', evoName: '개틀링', d: '약한 탄을 쉬지 않고 쏟아붓는다' },
  laser:    { type: 'weapon', el: 's', name: '레이저', hp: 60, m: 1.5, dmg: 2.1, cd: 0.1, range: 15, evo: 'lens', evoName: '태양 광선', d: '끊기지 않는 광선으로 한 줄을 태운다' },
  missile:  { type: 'weapon', el: 'b', name: '유도탄', hp: 70, m: 1.8, dmg: 6.2, cd: 1, range: 26, n: 6, r: 1.6, evo: 'radar', evoName: '유성 탄막', d: '작은 탄 여섯 발이 흩어져 터진다' },
  drone:    { type: 'weapon', el: 'b', name: '드론 격납고', hp: 70, m: 1.7, dmg: 4.2, cd: 0.7, range: 21, n: 5, evo: 'repair', evoName: '드론 편대', d: '드론 다섯 대가 저마다 다른 적을 쫀다' },
  mortar:   { type: 'weapon', el: 'a', name: '박격포', hp: 100, m: 3.4, dmg: 22, cd: 1.6, range: 28, r: 5.6, evo: 'radar', evoName: '대구경 박격포', d: '멀리, 가장 넓게 터진다' },
  tesla:    { type: 'weapon', el: 'a', name: '번개 코일', hp: 70, m: 1.6, dmg: 11, cd: 0.5, range: 13, n: 6, evo: 'battery', evoName: '뇌신', d: '번개가 적 여섯을 옮겨 다닌다' },
  poison:   { type: 'weapon', el: 'a', name: '독 분사기', hp: 70, m: 1.4, dmg: 3, cd: 1.8, range: 14, r: 4.4, evo: 'vamp', evoName: '역병 구름', d: '4초간 남는 넓은 독구름을 던진다' },
  gravity:  { type: 'weapon', el: 'a', name: '중력포', hp: 80, m: 2.2, dmg: 15, cd: 1.9, range: 17, r: 7.5, evo: 'shield', evoName: '블랙홀', d: '넓은 범위의 적을 한곳으로 끌어모은다' },
  engine:   { type: 'util', name: '엔진', hp: 90, m: 1.8, v: 11, d: '버티는 무게 +11, 가속이 빨라진다' },
  crew:     { type: 'util', name: '병사 숙소', hp: 80, m: 0.8, v: 0.25, d: '병사가 옆 칸 무기의 발사 속도를 25% 올린다' },
  radar:    { type: 'util', name: '조준기', hp: 60, m: 0.6, v: 0.05, d: '치명타 확률 +5%' },
  battery:  { type: 'util', name: '축전지', hp: 70, m: 1.2, v: 0.07, d: '모든 무기 발사 속도 +7%, 필살기 충전 +20%' },
  repair:   { type: 'util', name: '수리 로봇', hp: 80, m: 1, v: 5, d: '가장 많이 부서진 부품을 초당 5 수리' },
  shield:   { type: 'util', name: '보호막', hp: 80, m: 1.4, v: 70, d: '피해 70을 대신 막고 다시 찬다' },
  lens:     { type: 'util', name: '증폭 수정', hp: 60, m: 0.8, v: 0.06, d: '모든 무기 피해 +6%' },
  plate:    { type: 'util', name: '반응 장갑', hp: 160, m: 1.8, v: 0.04, d: '기지 전체가 받는 피해 -4%' },
  vamp:     { type: 'util', name: '흡수 장치', hp: 70, m: 1, v: 1.2, d: '적을 잡을 때마다 가장 약한 부품 수리 +1.2' },
  layer:    { type: 'util', name: '지뢰 살포기', hp: 80, m: 1.4, v: 1, d: '9초마다 뒤쪽에 지뢰를 떨어뜨린다' },
  mint:     { type: 'util', name: '금화 압착기', hp: 60, m: 1, v: 0.12, d: '줍는 돈 +12%' },
  heart:    { type: 'util', name: '선원실 보강재', hp: 90, m: 1.4, v: 0.2, d: '선원실 최대 체력 +20%' },
  magnet:   { type: 'util', name: '자석', hp: 60, m: 0.8, v: 3, d: '줍는 거리 +3' },
  booster:  { type: 'util', name: '부스터', hp: 70, m: 1, v: 0.2, d: '돌진 게이지를 20% 덜 쓰고 20% 빨리 채운다. 돌진 속도도 오른다. 강화되지 않는다' },
};
export const PART_KEYS = Object.keys(PARTS);
export const WEAPONS = PART_KEYS.filter((k) => PARTS[k].type === 'weapon');
export const UTILS = PART_KEYS.filter((k) => PARTS[k].type === 'util');
export const lvMul = (lv) => RULES.lvDmg ** (lv - 1);
export const isGun = (k) => PARTS[k].type === 'weapon';
export const partHp = (k, lv) => PARTS[k].hp * (isGun(k) ? RULES.gunHp : RULES.lvHp) ** (lv - 1);

// ── 강화: 무기 + 무기(속성 무관), 유틸 + 같은 유틸. 재료는 늘 사라지고, 실패해도 등급은 떨어지지 않는다
export const ENH = [1, 0.9, 0.8, 0.65, 0.5, 0.4, 0.3, 0.22, 0.15];          // 지금 등급(1~9)에서 다음 등급으로 오를 확률
export const enhRate = (lv, mat = 1) => Math.min(1, ENH[lv - 1] + (mat - 1) * 0.06);   // 재료 등급이 하나 높을 때마다 +6%p
export const GROW = [1, 2.1, 3.3, 4.7, 6.3, 8.2, 10.5, 13.2, 16.5, 20.5];    // 무기 등급별 피해 배율
export const gunMul = (lv) => GROW[lv - 1];
export const maxLvOf = (k) => (PARTS[k].type === 'weapon' ? RULES.gunLv : PARTS[k].type === 'util' && k !== 'booster' ? RULES.maxLv : 1);   // 부스터는 강화되지 않는다
// 차지하는 칸: 무기 1~3등급 1칸, 4등급부터 2×2 칸. 선원실은 가로 3 × 앞뒤 2 칸(열쇠 칸은 뒷줄 가운데). 나머지는 1칸
export const footStep = (k, lv) => (k === 'core' ? 2 : isGun(k) && lv > 3 ? 1 : 0);
export const FOOT = [[[0, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]]];
export const footOf = (q) => FOOT[footStep(q.k, q.lv || 1)];
export const midOf = (q) => { const f = footStep(q.k, q.lv || 1); return [q.x + (f === 1 ? 0.5 : 0), q.z + (f ? 0.5 : 0)]; };   // 차지한 칸의 가운데
export const partMass = (k, lv) => PARTS[k].m * (!isGun(k) || lv < 4 ? 1 : lv < 7 ? 1.5 : 2.2);
// 속성. mx = 강화에 쓴 재료의 속성을 순서대로 적은 글자열(길이 = 등급 - 1). 글자마다 그 속성이 조금씩 오른다
export const EL_KEYS = ['p', 's', 'b', 'a'];
export const EL = {
  p: { name: '공격력', c: '#ff5a3c', c2: '#ffb0a0', d: '피해 +10%' }, s: { name: '공격속도', c: '#ffc21a', c2: '#fff0a8', d: '발사 속도 +10%' },
  b: { name: '탄막', c: '#b46bff', c2: '#e6ccff', d: '약한 탄 추가' }, a: { name: '범위', c: '#22c9a4', c2: '#b0ffe8', d: '범위 +8%, 터지는 탄' },
};
// 글씨가 보이는 거리(칸): 상대 이름, 몬스터 이름, 꾸러미 단계, 전리품 이름, 시설 이름
export const NEAR_TXT = { name: 24, mob: 12, bundle: 18, loot: 9, spot: 9 };
export const PURE = 1.3;                                                   // 무기와 같은 속성으로 강화하면 그 효과 1.3배
export const COMBO = { pp: '파멸', ps: '맹격', bp: '철우', ap: '붕괴', ss: '질풍', bs: '폭우', as: '섬광', bb: '만개', ab: '유성', aa: '천지' };
export const mixOf = (k, lv, mx = '') => (isGun(k) ? (EL_KEYS.includes(mx[0]) ? String(mx).replace(/[^psba]/g, '') : '').padEnd(lv - 1, PARTS[k].el).slice(0, lv - 1) : '');
export const mixN = (q, e) => { let n = 0; for (const c of q.mx || '') if (c === e) n++; return n * (PARTS[q.k].el === e ? PURE : 1); };
// 외형과 이름을 정하는 두 번째 속성: 가장 많이 넣은 것, 같으면 나중에 넣은 것
export const subOf = (mx) => { let b = '', bn = 0; for (const e of EL_KEYS) { let n = 0; for (let i = 0; i < mx.length; i++) if (mx[i] === e) n += 1 + i * 0.001; if (n > bn) { bn = n; b = e; } } return b; };
export const comboOf = (k, mx) => { const e = subOf(mx || ''); return e ? COMBO[[PARTS[k].el, e].sort().join('')] : ''; };
export const partName = (k, lv = 1, mx = '') => { const c = isGun(k) ? comboOf(k, mx) : ''; return `${c ? `${c}의 ` : ''}${PARTS[k].name}${lv > 1 ? ` ${lv}등급` : ''}`; };
export const invKey = (k, lv, mx) => (mx ? `${k}:${lv}:${mx}` : `${k}:${lv}`);

// ── 고유 스킬. 필살기는 단 무기 가운데 하나, 돌진은 단 유틸 가운데 하나를 골라 쓴다(고르지 않으면 가장 등급이 높은 것)
export const ULTS = {
  cannon: { name: '일제 포격', d: '가까운 적들에게 큰 포탄을 잇달아 퍼붓는다' }, ballista: { name: '천 개의 화살', d: '여덟 방향으로 꿰뚫는 화살을 쏜다' }, rail: { name: '용의 숨결', d: '보는 방향으로 굵은 빛줄기를 뿜는다' },
  mg: { name: '강철 폭풍', d: '사방으로 돌며 탄을 흩뿌린다' }, laser: { name: '태양 광륜', d: '광선 네 줄기가 둘레를 돈다' },
  missile: { name: '유도탄 군단', d: '유도탄이 쉬지 않고 흩어져 터진다' }, drone: { name: '드론 습격', d: '드론 떼가 가까운 적을 덮친다' },
  mortar: { name: '별의 폭우', d: '하늘에서 넓은 폭격이 쏟아진다' }, tesla: { name: '뇌신 강림', d: '둘레의 적 모두에게 번개가 친다' }, poison: { name: '역병 안개', d: '오래 남는 독안개로 둘레를 덮는다' }, gravity: { name: '블랙홀', d: '둘레의 적을 끌어모아 짓누른다' },
};
export const DASHES = {
  base: { name: '돌진', d: '움직이는 방향으로 빠르게 나아간다' },
  engine: { name: '화염 항적', d: '지나간 자리에 불길을 남긴다' }, crew: { name: '일제 사격', d: '돌진하는 동안 발사 속도 +40%' }, radar: { name: '약점 포착', d: '돌진하는 동안 치명타 확률 +30%p' }, battery: { name: '번개 질주', d: '돌진하며 가까운 적에게 번개를 친다' },
  repair: { name: '응급 수리', d: '돌진하는 동안 모든 부품이 초당 3% 낫는다' }, shield: { name: '방벽 돌진', d: '돌진하는 동안 받는 피해 -50%' }, lens: { name: '집속 돌진', d: '돌진하는 동안 무기 피해 +25%' }, plate: { name: '철벽 돌진', d: '돌진하며 둘레의 몬스터를 밀쳐 낸다' },
  vamp: { name: '흡수 질주', d: '돌진하며 가까운 적의 힘을 빼앗아 수리한다' }, layer: { name: '지뢰 항적', d: '돌진하며 뒤에 지뢰를 떨어뜨린다' }, mint: { name: '황금 질주', d: '돌진하는 동안 줍는 돈이 1.5배' }, heart: { name: '심장 박동', d: '돌진하는 동안 코어가 초당 5% 낫는다' },
  magnet: { name: '자석 질주', d: '돌진하는 동안 줍는 거리 +18' }, booster: { name: '제트 돌진', d: '돌진 속도가 35% 더 빠르다' },
};

// 레벨이 오를 때 LEVEL_UPS 순서대로 저절로 적용되는 강화. max = 최대 횟수
export const RELICS = {
  dmg:   { name: '공격력', d: '모든 무기 피해 +12%', v: 0.12 }, rate: { name: '공격속도', d: '발사 속도 +8%', v: 0.08 },
  proj:  { name: '발사탄수', d: '모든 무기가 한 발씩 더 쏜다', v: 1, max: 4 },
  area:  { name: '공격 범위', d: '폭발·범위 +12%', v: 0.12 },
  hull:  { name: '부품 체력', d: '선원실과 모든 부품 체력 +15%', v: 0.15 }, armor: { name: '방어력', d: '받는 피해 -6%', v: 0.06, max: 8 },
  crit:  { name: '치명타', d: '치명타 확률 +7%', v: 0.07 },
  ram:   { name: '충돌 피해', d: '들이받는 피해 +35%', v: 0.35 }, mend: { name: '흡수 수리', d: '적 격파 시 부품 수리 +0.6', v: 0.6 },
  luck:  { name: '행운', d: '돈 +10%, 전리품이 더 잘 나온다', v: 0.1 },
};
const LEVEL_UPS = ['dmg', 'hull', 'rate', 'armor', 'dmg', 'proj', 'mend', 'rate', 'crit', 'hull', 'dmg', 'proj', 'area', 'rate', 'armor', 'luck', 'ram'];
// n번째 레벨업에서 받을 강화. 최대 횟수에 닿은 것은 건너뛴다
export const upgradeAt = (n, have) => { for (let i = 0; ; i++) { const k = LEVEL_UPS[(n - 1 + i) % LEVEL_UPS.length]; if ((have[k] || 0) < (RELICS[k].max || 99)) return k; } };

// 직업은 고르지 않는다. 시작할 때 무작위로 정해지고 무기 3개도 무작위로 받는다
export const CLASSES = {
  warrior: { name: '전사', color: '#c8402f', mod: { hull: 0.45, ram: 0.5, dmg: 0.15, range: -0.1 }, pro: ['부품 체력 +45%', '무기 피해 +15%', '충돌 피해 +50%'], con: '사거리 -10%' },
  mage:    { name: '마법사', color: '#6a4bc4', mod: { area: 0.25, dmg: 0.12, hull: -0.1 }, pro: ['폭발·범위 +25%', '무기 피해 +12%'], con: '부품 체력 -10%' },
  archer:  { name: '궁수', color: '#2f8f58', mod: { range: 0.1, crit: 0.1, dmg: 0.15, area: -0.12 }, pro: ['사거리 +10%', '무기 피해 +15%', '치명타 확률 +10%'], con: '폭발·범위 -12%' },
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
  box: { name: '기지 강화 상자', cost: 130, d: '벽·바퀴, 무기, 유틸 중 하나' }, ibox: { name: '1회용 상자', cost: 90, d: '1회용 아이템 하나' },
  hbox: { name: '고급 기지 강화 상자', cost: 380, hi: 1, d: '벽·바퀴, 무기, 유틸을 하나씩, 더 높은 등급으로' }, hibox: { name: '고급 1회용 상자', cost: 230, hi: 1, d: '서로 다른 1회용 아이템 3개' },
};
export const partCost = (k, lv = 1) => PARTS[k].cost || (isGun(k) ? Math.round(110 * gunMul(lv)) : 85 * 2 ** (lv - 1));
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
export const LV_COLORS = ['#d8cbb0', '#7fd070', '#5fb0ff', '#c980ff', '#ffb830', '#ff7a3c', '#ff4a6a', '#ff5ad0', '#6ff0ff', '#fff4a0'];

export const fmtTime = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
