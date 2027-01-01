// VERSION: v16.0.0 — 2027-01-01 — 특성은 스탯과 똑같은 6가지만(둔화·지속·무력화·관통 삭제), 변형 21가지, 강화 효과를 크게 올림(gunUp·gunHpUp·wideMul·traitDmg·CELL_UP)
// 모든 밸런스 수치는 이 파일에서 조정한다. 길이 1 = 부품 1칸, 시간 단위는 초.
export const VERSION = 'v16.0.0';
export const TICK = 1 / 30;

export const RULES = {
  maxPlayers: 20, half: 320,            // 필드는 한 변 640칸의 평지. 양쪽 끝이 이어져 계속 갈 수 있다
  kingAt: 720, kingEvery: 480,          // 폐허의 왕 첫 등장 시각과, 쓰러진 뒤 더 강해져 돌아오기까지의 시간
  botBack: 10,                          // 파괴된 AI가 처음부터 다시 시작하기까지의 시간(초)
  lowHp: 0.35,                          // 체력이 이 비율 아래인 부품은 빨갛게 깜박인다
  maxLv: 5, lvDmg: 1.9, lvHp: 1.5,      // 유틸 최고 레벨과 레벨마다의 전투력·체력 배율
  wallHp: 1.2, wallXp: 0.5, wallMat: 0.3,   // 벽: 레벨마다 체력 ×1.2, 필요한 경험치(무기의 절반), 재료로 넣을 때 돌려받는 경험치 비율
  wallHeal: 0.03,                       // 재생하는 벽(13레벨부터)이 맞는 중에도 초당 낫는 비율
  gunLv: 20, gunUp: 0.35, gunHpUp: 0.2, // 무기와 벽의 최고 레벨, 레벨마다 기본으로 오르는 피해·체력(처음 값의 비율)
  wideMul: 1.4, wideHp: 2,              // 2×2 칸이 되는 레벨부터 피해와 체력에 곱한다(네 칸을 쓰는 값)
  traitMax: 5, traitKinds: 4, pickEvery: 2, wideLv: 10,              // 특성 하나의 최고 단계, 한 무기의 특성 수, 무기 레벨이 이만큼 오를 때마다 특성 하나를 고른다, 무기가 2×2 칸이 되는 레벨
  domeCd: 12, bubR: 2,                  // 보호막이 깨진 뒤 다시 켜지기까지(초), 보호막 부품이 덮는 거리(칸)
  goldXp: 0.4, matXp: 0.5, gearXp: 0.8, // 무기 경험치 효율: 돈 1당, 벽·아이템 값 1당, 재료 부품에 쌓인 경험치 1당
  baseBody: 21, maxBody: 121,        // 본체 시작 칸 수(5×5 에서 귀퉁이를 뺀 모양)와 최대 칸 수(11×11)
  maxParts: 150, startGuns: 3,          // 처음에 받는 서로 다른 무작위 무기 수
  gapCut: 0.06, gapMin: 0.35,           // 레벨이 낮은 상대에게 주는 피해: 1레벨 차이마다 -6%, 최소 35%
  focusR: 100,                          // 클릭해 지정한 대상이 이보다 멀어지면 지정이 풀린다
  pvpMul: 0.17, ultTime: 3, ultPvp: 0.5,
  regenWait: 4, regen: 0.02,            // 4초간 맞지 않으면 초당 2% 자동 수리
  coreWait: 5, coreRegen: 0.015,        // 코어가 5초간 맞지 않으면 다른 부품이 맞는 중이어도 초당 1.5% 회복
  mids: 100, bosses: 42, mines: 75, lavas: 38, towers: 26,   // 맵에 유지되는 꾸러미와 함정 수
  lightAt: 0.6, lightTop: 0.25,         // 빈칸 비율이 lightAt 이상이면 가장 가볍다. 그때 이동 속도 +25%
  solid: { mid: 2.2, boss: 3 },   // 꾸러미의 단단한 반지름
  calm: 5,                              // 다른 유저에게 5초 동안 공격받지 않아야 정비를 시작할 수 있다
  dockT: 120, dockGap: 3.5, dockOut: 2, // 정비: 다른 사람이 함께하는 판에서 한 번에 머무는 최대 시간, 배와 방벽 사이 최소 거리, 방벽이 가장 먼 사거리보다 더 나가는 거리
  ultSlots: 4, ultLv: [2, 5, 8, 12],      // 스킬 칸 수와, 칸이 차례로 열리는 기지 레벨
  ultGap: 4, itemSlots: 4, brokeN: 6, // 스킬이 끝난 뒤 다음 스킬까지 기다리는 시간(무적이 이어지지 않게), 아이템 칸 수
  maxProj: 4,
  farm: 1.8,                              // 몬스터가 쫓아오지 않아 줄어든 사냥량을 채우는 일반몹 보상 배율(돈·전리품 확률)
  hitMore: 0.5,                         // 한 번에 여럿을 맞히면 첫 대상은 100%, 나머지는 이 비율의 피해를 받는다
  coverMul: 0.4,                        // 앞의 벽이 먼저 맞으면, 함께 맞는 벽 아닌 부품은 이 비율만 받는다
  traitDmg: 0.3, traitHp: 0.35,         // 공격력·내구도 특성 한 단계: 처음 값의 +30%, +35%. 5칸이 다 찬 스탯을 더 올리면 그 단계도 공격력 +30% 로 친다
  sideDmg: 0.1,                         // 범위와 탄 빠르기는 칸과 함께 공격력도 한 단계에 +10%
  koStep: 100, koWait: 5, hitWait: 2.5,
  // 연사를 올린 만큼 '맞을 때마다' 생기는 효과를 줄인다: 필살기 충전(1타당), 무기의 밀치기·띄우기 기절 배율
  ultHit: 0.105, ultPvpHit: 0.29, ccMul: 0.6,
  coinMul: 1.5,                         // 주운 금화 한 개의 값 배율
  lvlDmg: 0.05, lvlHull: 0.08, lvlDome: 45,   // 기지 레벨마다 무기 피해 +5%, 부품 체력 +8%. 모습이 커지는 레벨마다 기지 전체 보호막 +45
  shipMat: 0.3,                           // 부품과 아이템을 기지 경험치로 넣을 때의 효율(무기에 넣을 때의 경험치에 곱한다)
  shipXp: 0.5, carXp: 0.6,                // 기지 경험치: 몬스터가 주는 양의 배율, 상대를 격파했을 때(그 상대가 다음 레벨에 필요한 양의 비율)
};
// 레벨업 n번째에 늘어나는 본체 칸 수: 6, 5, 4, 3, 2, 이후 1(bodyGain)
// 배의 단계(배 모양 본체에서만): 이 레벨부터 다음 모양이 된다. 모양과 이름만 바뀌고 수치는 그대로다
export const SHIP_AT = [1, 3, 5, 8, 12, 17], SHIP_NAMES = ['조각배', '돛단배', '쌍돛 범선', '호위함', '갈레온', '제왕의 전함'];
export const shipStage = (lv) => { let i = 0; while (i < 5 && lv >= SHIP_AT[i + 1]) i++; return i; };
export const bodyGain = (n) => Math.max(1, 7 - n);
export const ultOpen = (lv) => RULES.ultLv.filter((v) => lv >= v).length;   // 그 레벨에 열려 있는 스킬 칸 수
// 기지 레벨이 주는 모든 효과. 엔진(recalc)과 레벨업 안내(dock.js coreSheet)가 같은 값을 쓴다
export const levelFx = (lv) => ({ dmg: 1 + RULES.lvlDmg * (lv - 1), hull: 1 + RULES.lvlHull * (lv - 1), dome: RULES.lvlDome * shipStage(lv), slots: ultOpen(lv), stage: shipStage(lv), size: sizeAt(lv - 1), top: speedAt(lv - 1), range: rangeAt(lv - 1) });
// 이동 속도와 사거리 배율은 레벨만으로 정해진다(강화·부품으로 오르지 않음). n = 레벨 - 1
export const speedAt = (n) => 8 + 9 * Math.exp(-n / 9);                    // 레벨 1: 17 → 10: 11.3 → 30: 8.4
export const rangeAt = (n) => 0.8 + 0.85 * Math.exp(-n / 9);               // 레벨 1: 1.65배 → 10: 1.11 → 30: 0.83
// 긴 사거리 줄이기: 18칸까지는 그대로, 넘는 만큼은 35%만 더하고 28칸을 넘지 않는다. 무기끼리의 길고 짧은 순서는 지켜진다
export const REACH = { soft: 18, k: 0.35, max: 28 };
export const reachCap = (r) => (r <= REACH.soft ? r : Math.min(REACH.max, REACH.soft + (r - REACH.soft) * REACH.k));
// 배 전체 크기 배율(배 모양 본체에서만): 레벨마다 +2%, 최대 1.6배. 선체, 부품, 충돌 범위가 함께 커진다
export const sizeAt = (n) => 1 + 0.02 * Math.min(30, n);
// 가벼움 0~1: 갑판에 빈칸이 많을수록 커진다. 무게는 없고 부품이 차지한 칸만 센다
export const lightOf = (used, body) => Math.max(0, Math.min(1, (1 - used / body) / RULES.lightAt));
export const baseXp = (n) => Math.round(40 + n * 45 + n * n * 14);           // n레벨 기지가 다음 레벨까지 필요한 경험치. 몬스터와 상대를 잡아 채운다
export const baseCost = (n, xp = 0) => Math.max(1, Math.ceil(baseXp(n) * (1 - xp / baseXp(n))));   // 남은 만큼을 돈으로 내면 바로 오른다(경험치 1 = 돈 1)
export const mobHpMul = (min) => 1 + min * 0.45 + min * min * 0.12;       // 시간(분)에 따른 몬스터 강화
export const mobAtkMul = (min) => 1 + min * 0.3;
export const mobTotal = (min) => Math.min(3000, 2400 + min * 50);           // 필드 전체의 목표 몬스터 수(유저 위치와 무관)

export const DIFF = { easy: { mob: 0.75, bot: 0.75 }, normal: { mob: 1, bot: 1 }, hard: { mob: 1.25, bot: 1.2 } };

// type: core(선원실)·block(벽)·weapon·util 은 본체 위 한 층에 놓는다. 한 칸에는 부품 하나만. lift(바퀴)는 밑면의 장식으로, 얻거나 옮길 수 없다. cost = 재료로 넣을 때의 값
export const PARTS = {
  core:     { type: 'core', name: '선원실', hp: 420, d: '기지의 중심. 4칸을 차지한다. 체력이 다하면 기지가 부서진다. 본체 위에서 옮길 수 있다' },
  wall:     { type: 'block', name: '벽', hp: 220, cost: 8, d: '레벨이 오를수록 더 좋은 벽으로 바뀐다' },   // 한 종류뿐이다. 레벨별 이름과 능력은 WALLS
  hover:    { type: 'lift', name: '전방향 바퀴', hp: 130, d: '본체 밑면의 장식' },
  // 사거리는 무기가 놓인 자리에서 잰다. arc = 바라보는 쪽에서 좌우로 이만큼(도)까지 range 가 다 나오고, 벗어나면 off 배로 줄어든다. min = 이보다 가까우면 못 쏜다
  // st = 기본 스탯 6가지의 단계(1~5). 차례는 STATS: 공격력, 내구도, 범위, 탄 빠르기, 공격속도, 피격 개수. 합은 모두 18 이라 높은 것이 있으면 낮은 것도 있다. 실제 수치는 STAT 표 하나에서만 나온다
  // el = 타고난 특성(1단계로 갖고 시작한다. 그 효과는 이미 st 에 들어 있다). role·pro·con 은 화면에 보이는 유형과 장단점
  cannon:   { type: 'weapon', el: 'p', name: '대포', st: [3, 3, 3, 3, 3, 3], range: 20, arc: 60, off: 0.5, role: '밸런스형', pro: '약점이 없다', con: '뛰어난 것도 없다', d: '포탄이 날아가 터진다' },
  ballista: { type: 'weapon', el: 'p', name: '노포', st: [3, 2, 1, 4, 3, 5], range: 24, arc: 30, off: 0.4, role: '관통형', pro: '한 줄로 선 적을 가장 많이 꿰뚫는다', con: '폭이 아주 좁고 약하다', d: '굵은 화살이 한 줄을 꿰뚫는다' },
  rail:     { type: 'weapon', el: 'p', name: '레일건', st: [5, 2, 1, 5, 1, 4], range: 32, arc: 22, off: 0.35, role: '한 방형', pro: '가장 센 한 발이 바로 닿는다', con: '발사가 가장 느리고 폭이 좁다', d: '굵은 빛줄기가 곧바로 꽂힌다' },
  mg:       { type: 'weapon', el: 's', name: '기관총', st: [1, 5, 1, 4, 5, 2], range: 15, arc: 180, off: 1, role: '돌격형', pro: '가장 튼튼하고 쉬지 않고 쏜다', con: '한 발이 가장 약하고 사거리가 짧다', d: '약한 탄을 사방으로 쏟아붓는다' },
  laser:    { type: 'weapon', el: 's', name: '레이저', st: [1, 3, 2, 5, 5, 2], range: 17, arc: 50, off: 0.5, role: '연사형', pro: '빗나가지 않는 광선을 쉬지 않고 쏜다', con: '한 발이 가장 약하고 많이 꿰뚫지 못한다', d: '광선이 한 줄을 태운다' },
  missile:  { type: 'weapon', el: 'b', name: '유도탄', st: [2, 4, 4, 2, 3, 3], range: 26, arc: 90, off: 0.55, role: '추적형', pro: '세 발이 적을 따라가 빗나가지 않는다', con: '느리게 날아가고 한 발이 약하다', d: '유도탄 세 발이 가까운 적들을 따라간다' },
  drone:    { type: 'weapon', el: 'b', name: '드론 격납고', st: [1, 3, 5, 2, 4, 3], range: 19, arc: 180, off: 1, role: '수색형', pro: '사방의 흩어진 적을 따로따로 쫓는다', con: '한 발이 가장 약하다', d: '드론 세 대가 저마다 다른 적을 쫀다' },
  mortar:   { type: 'weapon', el: 'a', name: '박격포', st: [4, 3, 5, 1, 2, 3], range: 28, arc: 180, off: 1, min: 7, role: '포격형', pro: '가장 넓게, 세게 터진다', con: '탄이 가장 느려 움직이는 배에 빗나가고 7칸 안은 못 쏜다', d: '높이 쏘아 올려 넓게 터진다' },
  tesla:    { type: 'weapon', el: 'a', name: '번개 코일', st: [2, 1, 3, 5, 3, 4], range: 13, arc: 180, off: 1, role: '전격형', pro: '번개가 바로 닿아 옆으로 옮겨 다닌다', con: '가장 잘 부서지고 사거리가 짧다', d: '번개가 가까운 적들을 옮겨 다닌다' },
  poison:   { type: 'weapon', el: 'a', name: '독 분사기', st: [2, 2, 4, 2, 3, 5], range: 16, arc: 65, off: 0.5, role: '지역형', pro: '넓은 독구름이 가장 많은 적을 늦춘다', con: '약한 피해가 2초에 나뉘어 들어가 벗어나면 덜 아프다', d: '공격력을 2초에 나눠 주는 독구름을 던진다' },
  gravity:  { type: 'weapon', el: 'a', name: '중력포', st: [3, 3, 4, 2, 2, 4], range: 18, arc: 80, off: 0.5, role: '제어형', pro: '적을 한곳으로 끌어모아 묶는다', con: '탄과 발사가 느리다', d: '넓은 범위의 적을 끌어모은다' },
  engine:   { type: 'util', name: '엔진', hp: 90, v: 0.25, d: '가속과 방향 전환 +25%' },
  crew:     { type: 'util', name: '병사 숙소', hp: 80, v: 0.25, d: '병사가 옆 칸 무기의 발사 속도를 25% 올린다' },
  radar:    { type: 'util', name: '조준기', hp: 60, v: 0.05, d: '치명타 확률 +5%' },
  battery:  { type: 'util', name: '축전지', hp: 70, v: 0.07, d: '모든 무기 발사 속도 +7%, 필살기 충전 +20%' },
  repair:   { type: 'util', name: '수리 로봇', hp: 80, v: 5, d: '가장 많이 부서진 부품을 초당 5 수리' },
  shield:   { type: 'util', name: '보호막', hp: 80, v: 90, d: '둘레 2칸 안의 부품이 받을 피해 90을 대신 막는다. 깨지면 12초 뒤에 다시 켜진다' },
  lens:     { type: 'util', name: '증폭 수정', hp: 60, v: 0.06, d: '모든 무기 피해 +6%' },
  plate:    { type: 'util', name: '반응 장갑', hp: 160, v: 0.04, d: '기지 전체가 받는 피해 -4%' },
  vamp:     { type: 'util', name: '흡수 장치', hp: 70, v: 1.2, d: '적을 잡을 때마다 가장 약한 부품 수리 +1.2' },
  layer:    { type: 'util', name: '지뢰 살포기', hp: 80, v: 1, d: '9초마다 뒤쪽에 지뢰를 떨어뜨린다' },
  mint:     { type: 'util', name: '금화 압착기', hp: 60, v: 0.12, d: '줍는 돈 +12%' },
  heart:    { type: 'util', name: '선원실 보강재', hp: 90, v: 0.2, d: '선원실 최대 체력 +20%' },
  magnet:   { type: 'util', name: '자석', hp: 60, v: 3, d: '줍는 거리 +3' },
};
// ── 무기의 기본 스탯 6가지. 단계 1~5 의 실제 값. 공격력과 내구도는 숫자로, 나머지는 5칸으로 보여 준다
// area 피해가 미치는 반지름(칸), vel 탄이 날아가는 빠르기(칸/초, 5단계는 쏘자마자 맞는 히트스캔), rate 한 번 쏘고 다음까지의 시간(초), hits 한 번 쏠 때 맞히는 적이나 부품 수
export const STAT = { dmg: [12, 20, 34, 58, 99], hp: [55, 68, 80, 94, 108], area: [0.7, 1.4, 2.4, 3.8, 5.6], vel: [14, 22, 36, 70, Infinity], rate: [2.8, 1.8, 1.1, 0.6, 0.3], hits: [1, 2, 3, 5, 8] };
export const STATS = ['dmg', 'hp', 'area', 'vel', 'rate', 'hits'];
export const STAT_TXT = {
  dmg: { name: '공격력' }, hp: { name: '내구도' }, area: { name: '범위', w: ['매우 작음', '작음', '보통', '큼', '매우 큼'] }, vel: { name: '탄 빠르기', w: ['매우 느림', '느림', '보통', '빠름', '히트스캔'] },
  rate: { name: '공격속도', w: ['매우 느림', '느림', '보통', '빠름', '매우 빠름'] }, hits: { name: '피격 개수', w: ['매우 적음', '적음', '보통', '많음', '매우 많음'] },
};
for (const d of Object.values(PARTS)) if (d.st) { d.dmg = STAT.dmg[d.st[0] - 1]; d.hp = STAT.hp[d.st[1] - 1]; d.cd = STAT.rate[d.st[4] - 1]; }
export const PART_KEYS = Object.keys(PARTS);
export const WEAPONS = PART_KEYS.filter((k) => PARTS[k].type === 'weapon');
export const UTILS = PART_KEYS.filter((k) => PARTS[k].type === 'util');
export const lvMul = (lv) => RULES.lvDmg ** (lv - 1);
export const isGun = (k) => PARTS[k].type === 'weapon', isWall = (k) => PARTS[k].type === 'block';
// 무기가 바라보는 쪽 f: 0 앞, 1 왼쪽, 2 뒤, 3 오른쪽. 배의 앞을 0 으로 하는 각도
export const DIRS = ['앞', '왼쪽', '뒤', '오른쪽'], DIR_A = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const D2R = Math.PI / 180, SOFT = 0.3;
// 무기가 a(바라보는 쪽에서 벗어난 각도, -π~π) 쪽으로 닿는 거리. 부채꼴 가장자리는 부드럽게 줄어든다. mul = 기지의 사거리 배율
export const reachAt = (k, mul, a) => { const d = PARTS[k], R = reachCap(d.range * mul), t = (Math.abs(a) - d.arc * D2R) / SOFT; return t <= 0 ? R : R * (t >= 1 ? d.off : 1 + (d.off - 1) * t * t * (3 - 2 * t)); };
export const allRound = (k) => PARTS[k].arc >= 180;                        // 사방으로 똑같이 쏘는 무기
// ── 벽은 한 종류. 이 레벨부터 더 좋은 벽이 된다. 능력은 그 뒤로도 그대로 지닌다(spike 반격, regrow 재생, boom 부서질 때 폭발)
export const WALLS = [
  { at: 1, name: '나무 벽', d: '값싼 기본 벽' }, { at: 4, name: '돌벽', d: '단단한 벽' }, { at: 7, name: '철벽', d: '튼튼한 벽' },
  { at: 10, name: '강철 가시벽', spike: 1, d: '물어뜯는 몬스터에게 피해를 되돌려 준다' }, { at: 13, name: '재생벽', spike: 1, regrow: 1, d: '반격하고, 맞는 중에도 초당 3%씩 스스로 낫는다' },
  { at: 16, name: '흑요석 벽', spike: 1, regrow: 1, boom: 1, d: '반격하고 스스로 나으며, 부서질 때 크게 터진다' },
];
export const wallTier = (lv) => { let i = 0; while (i < WALLS.length - 1 && lv >= WALLS[i + 1].at) i++; return i; };
// 정비에서 부품 하나를 끝까지 고치는 값 [기본, 레벨마다]. 잃은 체력의 비율만큼만 낸다. 선원실은 기지 레벨로 센다
export const FIX = { core: [20, 8], weapon: [8, 4], util: [8, 8], block: [2, 1] };
export const fixCost = (k, lv, n, hp) => { const [a, b] = FIX[PARTS[k].type] || [0, 0]; return (a + b * ((k === 'core' ? n + 1 : lv) - 1)) * Math.max(0, 1 - hp); };
// 무기 능력치: 레벨마다 피해는 처음 값의 35%, 체력은 20%씩. 2×2 칸이 되면 한 번 더 크게 오른다. 특성이 더하는 피해는 gunStat 의 over 에 있다
// 기준: 어느 레벨이든 그만큼 키우는 데 드는 경험치로 살 수 있는 1레벨 무기를 모두 합친 것보다 하나가 세다(test/rules160)
const own1 = (mx, e) => trN(mx, e) - (mx && mx[0] === e ? 1 : 0);        // 타고난 1단계는 기본 스탯에 들어 있으므로 빼고 센다
export const gunMul = (lv) => (1 + RULES.gunUp * (lv - 1)) * (lv >= RULES.wideLv ? RULES.wideMul : 1);
export const partHp = (k, lv, mx = '') => PARTS[k].hp * (isGun(k) ? (1 + RULES.gunHpUp * (lv - 1)) * (lv >= RULES.wideLv ? RULES.wideHp : 1) * (1 + RULES.traitHp * own1(mx, 'h')) : isWall(k) ? RULES.wallHp ** (lv - 1) : RULES.lvHp ** (lv - 1));

// ── 강화: 무기와 벽, 유틸은 저마다 레벨과 경험치가 있다. 돈, 재료, 다른 장비를 넣어 경험치를 채운다. 실패는 없다
export const needXp = (k, lv) => (PARTS[k].type !== 'util' ? Math.round(40 * 1.2 ** (lv - 1) * (isGun(k) ? 1 : RULES.wallXp)) : Math.round(90 * 1.9 ** (lv - 1)));       // lv 에서 다음 레벨까지
export const sumXp = (k, lv, xp = 0) => { let n = xp; for (let i = 1; i < lv; i++) n += needXp(k, i); return n; };       // 지금까지 쌓인 경험치
export const maxLvOf = (k) => (isGun(k) || isWall(k) ? RULES.gunLv : PARTS[k].type === 'util' ? RULES.maxLv : 1);
export const canFeed = (k) => maxLvOf(k) > 1;
// 재료로 넣었을 때의 경험치. 좋은 장비일수록 많다
export const matXp = (k, lv = 1, xp = 0) => Math.round((isGun(k) ? 100 : isWall(k) ? (PARTS[k].cost || 0) * RULES.matXp : 75) + sumXp(k, lv, xp) * (isWall(k) ? RULES.wallMat : RULES.gearXp));
export const itemXp = (k) => Math.round(ITEMS[k].cost * RULES.matXp);
// 경험치 v 를 넣은 뒤의 [레벨, 남은 경험치]
// mx 를 주면 특성을 골라야 하는 레벨에서 멈추고 남은 경험치를 그대로 둔다
export const addXp = (k, lv, xp, v, mx = null) => { xp += v; while (lv < maxLvOf(k) && xp >= needXp(k, lv) && !(mx !== null && mustPick(k, lv, mx))) xp -= needXp(k, lv++); return [lv, lv >= maxLvOf(k) ? 0 : Math.floor(xp)]; };
// 차지하는 칸: 무기 1~9레벨 1칸, 10레벨부터 2×2 칸. 선원실도 2×2 칸. 열쇠 칸은 왼쪽 뒤(x, z 가 가장 작은 칸). 나머지는 1칸
export const footStep = (k, lv) => (k === 'core' || (isGun(k) && lv >= RULES.wideLv) ? 1 : 0);
export const FOOT = [[[0, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]]];
export const footOf = (q) => FOOT[footStep(q.k, q.lv || 1)];
export const midOf = (q) => { const f = footStep(q.k, q.lv || 1); return [q.x + f * 0.5, q.z + f * 0.5]; };   // 차지한 칸의 가운데
// 특성. mx = 특성을 순서대로 적은 글자열. 첫 글자는 타고난 특성(PARTS[k].el)이고, 무기 레벨이 pickEvery 오를 때마다 고른 특성 한 글자를 더한다. 글자 하나가 한 단계
// 점(.) 뒤는 조합으로 얻은 단계다. 레벨로 고른 것과 따로 세어, 조합해도 앞으로 고를 기회가 줄지 않는다
// 특성은 기본 스탯 6가지와 똑같다(차례도 STATS 와 같다). 다른 효과를 거는 특성은 없다
export const EL = {
  p: { name: '공격력', s: '공격력', c: '#ff5a3c', c2: '#ffb0a0', d: '공격력이 처음 값의 30%씩 오른다' },
  h: { name: '내구도', s: '내구도', c: '#a8bccf', c2: '#eaf4ff', d: '내구도가 처음 값의 35%씩 오른다' },
  a: { name: '범위', s: '범위', c: '#22c9a4', c2: '#b0ffe8', d: '범위가 두 단계에 한 칸씩 오르고 공격력도 조금 오른다' },
  r: { name: '탄 빠르기', s: '탄 빠르기', c: '#ff4fa8', c2: '#ffc0e0', d: '탄 빠르기가 두 단계에 한 칸씩 오르고 공격력도 조금 오른다' },
  s: { name: '공격속도', s: '공격속도', c: '#ffc21a', c2: '#fff0a8', d: '공격속도가 세 단계에 한 칸씩 오른다' },
  b: { name: '피격 개수', s: '피격 개수', c: '#b46bff', c2: '#e6ccff', d: '피격 개수가 두 단계에 한 칸씩 오른다' },
};
// 특성이 올리는 칸 [스탯, st 의 차례, 특성, 한 단계에 오르는 칸]
const CELL_UP = [['area', 2, 'a', 1 / 2], ['vel', 3, 'r', 1 / 2], ['rate', 4, 's', 1 / 3], ['hits', 5, 'b', 1 / 2]];
export const EL_KEYS = Object.keys(EL);
export const SLOT_AT = [1, 2, 6, 12];                                       // 이 무기 레벨에서 특성 자리가 하나씩 열린다. 첫 자리는 타고난 특성
export const slotsOf = (lv) => SLOT_AT.filter((v) => lv >= v).length;
export const trN = (mx, e) => { let n = 0; for (const c of mx || '') if (c === e) n++; return n; };
export const trKeys = (mx) => [...new Set((mx || '').replace('.', ''))];
export const ownOf = (mx) => (mx || '').split('.')[0];                     // 레벨로 고른 특성(타고난 것 포함)
export const addEl = (mx, e) => { const [a, b] = (mx || '').split('.'); return a + e + (b ? `.${b}` : ''); };   // 레벨로 고른 특성 한 단계를 더한다
export const ptsOf = (k, lv, mx) => (isGun(k) ? Math.max(0, Math.floor(lv / RULES.pickEvery) - Math.max(0, ownOf(mx).length - 1)) : 0);   // 아직 고르지 않은 특성 수
// 다음에 올릴 수 있는 특성들: 가진 특성 가운데 끝나지 않은 것, 빈 자리가 있으면 새 특성도
export const canTrait = (k, lv, mx, e) => { if (!(ptsOf(k, lv, mx) > 0) || !Object.hasOwn(EL, e) || trN(mx, e) >= RULES.traitMax) return false; const o = ownOf(mx), A = trKeys(mx); return o.includes(e) || (trKeys(o).length < slotsOf(lv) && (A.includes(e) || A.length < RULES.traitKinds)); };
// 특성을 골라야만 다음 레벨로 넘어간다
export const mustPick = (k, lv, mx) => ptsOf(k, lv, mx) > 0 && EL_KEYS.some((e) => canTrait(k, lv, mx, e));
// 특성까지 더한 스탯. c = 칸(1~5, 소수는 다음 칸이 차는 중), 나머지는 실제 값. over = 특성이 올린 피해 배율(공격력 특성, 범위·탄 빠르기에 딸린 것, 5칸을 넘은 단계)
const at5 = (L, c) => { const i = Math.floor(c) - 1, f = c - 1 - i; return f < 1e-6 ? L[i] : L[i] * ((L[i + 1] === Infinity ? 400 : L[i + 1]) / L[i]) ** f; }, GS = new Map();
export const gunStat = (k, mx = '') => {
  const h = `${k}${mx}`; let o = GS.get(h); if (o) return o; if (GS.size > 2000) GS.clear(); const S = PARTS[k].st, c = {}; let over = 1 + own1(mx, 'p') * RULES.traitDmg + (own1(mx, 'a') + own1(mx, 'r')) * RULES.sideDmg;
  for (const [n, i, e, up] of CELL_UP) { const v = S[i] + own1(mx, e) * up; c[n] = Math.min(5, Math.round(v * 1e6) / 1e6); over += (Math.max(0, v - 5) / up) * (RULES.traitDmg - (e === 'a' || e === 'r' ? RULES.sideDmg : 0)); }
  o = { c, over, r: at5(STAT.area, c.area), vel: at5(STAT.vel, c.vel), cd: at5(STAT.rate, c.rate), hits: at5(STAT.hits, c.hits) }; GS.set(h, o); return o;
};
// 한 발 공격력(기지의 배율 제외)과 초당 피해(맞힐 수 있는 수를 모두 맞혔을 때)
export const gunDmg = (k, lv, mx = '') => PARTS[k].dmg * gunMul(lv) * (formOf(mx) ? FORM_MUL : 1) * gunStat(k, mx).over;
export const gunDps = (k, lv, mx = '') => { const g = gunStat(k, mx); return (gunDmg(k, lv, mx) * (1 + RULES.hitMore * (g.hits - 1))) / g.cd; };
// ── 조합: 재료 무기의 특성 하나를 그 단계 그대로 옮겨 온다. 레벨은 오르지 않는다. 값은 좋은 특성일수록, 단계와 대상 레벨이 높을수록 비싸다
export const MIX_COST = { p: 300, s: 300, b: 280, a: 200, r: 200, h: 140 };
export const mixCost = (a, o, e) => Math.round((MIX_COST[e] * (trN(o.mx, e) - trN(a.mx, e)) * (1 + 0.1 * (a.lv - 1))) / 10) * 10;
// 조합할 수 없는 까닭. 할 수 있으면 빈 글자. a 대상, o 재료 { k, lv, mx }
export const mixWhy = (a, o, e) => (!isGun(a.k) || !isGun(o.k) ? '무기끼리만 조합할 수 있습니다' : o.lv < a.lv ? `재료는 Lv.${a.lv} 이상이어야 합니다` : !Object.hasOwn(EL, e) || !trN(o.mx, e) ? '재료에 없는 특성입니다' : trN(o.mx, e) <= trN(a.mx, e) ? '이미 같거나 더 높은 단계입니다' : !trN(a.mx, e) && trKeys(a.mx).length >= RULES.traitKinds ? `특성은 ${RULES.traitKinds}개까지입니다` : '');
export const mixIn = (a, o, e) => a.mx + (a.mx.includes('.') ? '' : '.') + e.repeat(trN(o.mx, e) - trN(a.mx, e));
// 글씨가 보이는 거리(칸): 상대 이름, 몬스터 이름, 꾸러미 단계, 전리품 이름, 시설 이름(2D). hp·part = 몬스터와 상대 부품의 체력바가 보이는 거리
export const NEAR_TXT = { hp: 18, name: 24, mob: 12, bundle: 26, loot: 9, spot: 9 };
// 믿을 수 없는 특성 글자열을 규칙에 맞는 만큼만 남긴다
export const mixOf = (k, lv, mx = '') => {
  if (!isGun(k)) return ''; const el = PARTS[k].el, [A, B = ''] = String(mx).split('.'); let o = el, own = false, x = '';
  for (const e of A) { if (e === el && !own) own = true; else if (canTrait(k, lv, o, e)) o += e; }   // 타고난 특성은 늘 맨 앞에 있다
  for (const e of B) { const K = trKeys(o + x); if (Object.hasOwn(EL, e) && trN(o + x, e) < RULES.traitMax && (K.includes(e) || K.length < RULES.traitKinds)) x += e; } return x ? `${o}.${x}` : o;
};
// 레벨이 붙은 채로 얻은 무기: 타고난 특성은 그대로 두고 나머지 점수를 무작위 특성에 쓴다. R = 시드 난수
export const rollMix = (k, lv, R, mx = '') => { let o = mixOf(k, lv, mx); while (ptsOf(k, lv, o) > 0) { const L = EL_KEYS.filter((e) => canTrait(k, lv, o, e)); if (!L.length) break; o = addEl(o, L[Math.floor(R() * L.length)]); } return o; };
// 직접 가장 많이 올린 특성(타고난 1단계는 빼고 센다). 같으면 먼저 고른 것. 아직 올리지 않았으면 빈 글자
export const subOf = (mx) => { let b = '', bn = 0; for (const e of trKeys(mx)) { const n = trN(mx, e) - (e === mx[0] ? 1 : 0); if (n > bn) { bn = n; b = e; } } return b; };
// ── 변형: 두 특성을 3단계씩 올리거나(두 글자), 한 특성을 끝까지 올리면(한 글자) 모습과 필살기가 바뀌고 피해가 25% 오른다
// t 필살기 방식: rain 폭격, line 광선·화살, bolt 번개, field 둘레, wave 퍼지는 물결, pool 웅덩이, volley 난사. n 개수, r 반지름·길이, m 위력, g 간격(초), w 효과
export const FORM_PAIR = 3, FORM_MUL = 1.25;
export const FORMS = {
  pr: { name: '용살', ult: '용의 창', d: '가까운 적에게 굵은 빛줄기를 꿰뚫어 쏜다', t: 'line', n: 1, r: 36, wd: 3, m: 2.1, g: 0.15, w: 'rail', aim: 1 },
  bs: { name: '폭우', ult: '강철 폭우', d: '작은 탄이 쉬지 않고 쏟아진다', t: 'rain', n: 8, r: 3, m: 0.8, g: 0.2, w: 'missile' },
  hp: { name: '거신', ult: '거신의 발구르기', d: '충격파로 밀쳐 내며 부품을 고친다', t: 'wave', r: 17, m: 1.4, g: 0.3, w: 'boom', kb: 16, heal: 0.03 },
  br: { name: '천궁', ult: '천 개의 화살', d: '열두 방향으로 꿰뚫는 화살을 쏜다', t: 'line', n: 12, r: 23, wd: 1, m: 1.1, g: 0.2, w: 'ballista' },
  ab: { name: '유성', ult: '유성우', d: '하늘에서 넓은 폭격이 쏟아진다', t: 'rain', n: 5, r: 5.5, m: 1.2, g: 0.35, w: 'mortar' },
  ps: { name: '맹격', ult: '쌍룡 섬광', d: '광선 두 줄기가 둘레를 휩쓴다', t: 'line', n: 2, r: 24, wd: 2, m: 1.5, g: 0.12, w: 'laser', spin: 3 },
  pa: { name: '붕괴', ult: '대지 붕괴', d: '거대한 폭발 세 개가 한꺼번에 터진다', t: 'rain', n: 3, r: 7, m: 2, g: 0.45, w: 'mortar' },
  pb: { name: '철우', ult: '포탄 세례', d: '무거운 포탄이 여러 적에게 떨어진다', t: 'rain', n: 6, r: 3.5, m: 1.4, g: 0.3, w: 'cannon' },
  ha: { name: '해일', ult: '성난 해일', d: '큰 물결이 퍼지며 적을 밀어내고 부품을 고친다', t: 'wave', r: 21, m: 1.1, g: 0.25, w: 'frost', kb: 14, heal: 0.03 },
  hr: { name: '파성', ult: '성문 파쇄', d: '무거운 화살로 가까운 적을 꿰뚫어 멀리 밀어낸다', t: 'line', n: 1, r: 30, wd: 2.4, m: 1.9, g: 0.2, w: 'ballista', aim: 1, kb: 18, heal: 0.02 },
  hs: { name: '불굴', ult: '불굴의 난사', d: '모든 무기가 3배 빠르게 쏘며 부품을 고친다', t: 'volley', x: 3, g: 0.3, heal: 0.04 },
  hb: { name: '방진', ult: '철벽 방진', d: '열여섯 방향으로 쏘아 둘레를 비운다', t: 'line', n: 16, r: 15, wd: 1, m: 0.8, g: 0.25, w: 'cannon', kb: 12, heal: 0.02 },
  ar: { name: '낙뢰', ult: '낙뢰 폭풍', d: '번개가 넓은 둘레의 적을 잇달아 친다', t: 'bolt', n: 8, r: 24, m: 1.3, g: 0.3 },
  as: { name: '섬광', ult: '섬광 파동', d: '빛의 물결이 쉬지 않고 터져 나간다', t: 'field', r: 15, m: 0.55, g: 0.2, w: 'frost' },
  rs: { name: '전광', ult: '천둥 연타', d: '번개가 쉬지 않고 내리친다', t: 'bolt', n: 12, r: 18, m: 0.9, g: 0.25 },
  p: { name: '파멸', ult: '파멸의 일격', d: '가장 가까운 적에게 거대한 포탄을 떨어뜨린다', t: 'rain', n: 1, r: 8, m: 4.5, g: 0.5, w: 'mortar', aim: 1 },
  h: { name: '철옹', ult: '철옹성', d: '둘레를 밀쳐 내며 모든 부품을 빠르게 고친다', t: 'field', r: 13, m: 0.6, g: 0.3, w: 'spin', kb: 14, heal: 0.05 },
  a: { name: '천지', ult: '천지 붕괴', d: '폭발이 물결처럼 점점 멀리 퍼진다', t: 'wave', r: 24, m: 1.5, g: 0.25, w: 'boom' },
  r: { name: '일섬', ult: '일섬', d: '가까운 적을 향해 긴 창을 잇달아 꿰뚫는다', t: 'line', n: 1, r: 34, wd: 1.6, m: 2.4, g: 0.2, w: 'ballista', aim: 1 },
  s: { name: '질풍', ult: '질풍 난사', d: '모든 무기가 4배 빠르게 쏜다', t: 'volley', x: 4 },
  b: { name: '만개', ult: '탄막 개화', d: '열 갈래 탄막이 소용돌이친다', t: 'line', n: 10, r: 17, wd: 0.9, m: 0.65, g: 0.15, w: 'mg', spin: 2.2 },
};
const PAIRS = Object.keys(FORMS).filter((k) => k.length === 2);
export const formOf = (mx) => { let b = '', bn = 0; for (const k of PAIRS) { const u = trN(mx, k[0]), v = trN(mx, k[1]); if (u >= FORM_PAIR && v >= FORM_PAIR && u + v > bn) { bn = u + v; b = k; } } return b || trKeys(mx).find((e) => trN(mx, e) >= RULES.traitMax) || ''; };
export const formNeed = (k) => (k.length === 2 ? [...k].map((e) => `${EL[e].name} ${FORM_PAIR}`).join(' + ') : `${EL[k].name} ${RULES.traitMax}`);
export const partName = (k, lv = 0, mx = '') => { const f = isGun(k) && formOf(mx); return `${f ? `${FORMS[f].name}의 ` : ''}${isWall(k) && lv ? WALLS[wallTier(lv)].name : PARTS[k].name}${lv && canFeed(k) ? ` Lv.${lv}` : ''}`; };
// 보관함 열쇠: 부품:레벨:특성:경험치. 뒤의 빈 값은 적지 않는다
export const invKey = (k, lv, mx = '', xp = 0) => `${k}:${lv}${mx || xp ? `:${mx}` : ''}${xp ? `:${xp}` : ''}`;
export const parseKey = (h) => { const [k, lv, mx = '', xp = 0] = h.split(':'); return { k, lv: +lv, mx, xp: +xp }; };

// ── 고유 스킬: 단 무기마다 하나. 열린 스킬 칸(ultOpen)에 넣어 쓴다
export const ULTS = {
  cannon: { name: '일제 포격', d: '가까운 적들에게 큰 포탄을 잇달아 퍼붓는다' }, ballista: { name: '천 개의 화살', d: '여덟 방향으로 꿰뚫는 화살을 쏜다' }, rail: { name: '용의 숨결', d: '보는 방향으로 굵은 빛줄기를 뿜는다' },
  mg: { name: '강철 폭풍', d: '사방으로 돌며 탄을 흩뿌린다' }, laser: { name: '태양 광륜', d: '광선 네 줄기가 둘레를 돈다' },
  missile: { name: '유도탄 군단', d: '유도탄이 쉬지 않고 흩어져 터진다' }, drone: { name: '드론 습격', d: '드론 떼가 가까운 적을 덮친다' },
  mortar: { name: '별의 폭우', d: '하늘에서 넓은 폭격이 쏟아진다' }, tesla: { name: '뇌신 강림', d: '둘레의 적 모두에게 번개가 친다' }, poison: { name: '역병 안개', d: '오래 남는 독안개로 둘레를 덮는다' }, gravity: { name: '블랙홀', d: '둘레의 적을 끌어모아 짓누른다' },
};
// 무기의 필살기. 변형한 무기는 변형의 필살기로 바뀐다
export const ultOf = (k, f) => (f ? { name: FORMS[f].ult, d: FORMS[f].d } : ULTS[k]);

// 직업은 고르지 않는다. 시작할 때 무작위로 정해지고 무기 3개도 무작위로 받는다
export const CLASSES = {
  warrior: { name: '전사', color: '#c8402f', mod: { hull: 0.45, dmg: 0.15, range: -0.1 }, pro: ['부품 체력 +45%', '무기 피해 +15%'], con: '사거리 -10%' },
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
  box: { name: '기지 강화 상자', d: '벽, 무기, 유틸 중 하나' }, ibox: { name: '1회용 상자', d: '1회용 아이템 하나' },
  hbox: { name: '고급 기지 강화 상자', hi: 1, d: '벽, 무기, 유틸을 하나씩, 더 높은 레벨로' }, hibox: { name: '고급 1회용 상자', hi: 1, d: '서로 다른 1회용 아이템 3개' },
};
// 상점: 정비 화면에서만 연다. 등급별 부품 뽑기와 아이템 뽑기만 판다
// 부품: lv = 무기와 벽의 레벨 범위, u = 유틸 레벨. 아이템: n = 서로 다른 개수, from = 나올 수 있는 아이템
export const DRAWS = {
  p1: { t: 'part', name: '초급 부품 뽑기', cost: 120, lv: [1, 3], u: 1, d: '무기와 벽 Lv.1~3, 유틸 Lv.1' },
  p2: { t: 'part', name: '중급 부품 뽑기', cost: 360, lv: [4, 7], u: 2, d: '무기와 벽 Lv.4~7, 유틸 Lv.2' },
  p3: { t: 'part', name: '고급 부품 뽑기', cost: 950, lv: [8, 12], u: 3, hi: 1, d: '무기와 벽 Lv.8~12, 유틸 Lv.3' },
  i1: { t: 'item', name: '초급 아이템 뽑기', cost: 60, n: 1, from: ['mine', 'lava', 'repair'], d: '지뢰 묶음, 용암병, 수리 키트 중 하나' },
  i2: { t: 'item', name: '중급 아이템 뽑기', cost: 130, n: 1, from: ['safe', 'turret', 'bundle'], d: '간이 안전구역, 임시 포탑, 보스 호출장 중 하나' },
  i3: { t: 'item', name: '고급 아이템 뽑기', cost: 260, n: 3, hi: 1, from: ['safe', 'mine', 'lava', 'turret', 'repair', 'bundle'], d: '서로 다른 아이템 3개' },
};
export const DRAW_P = { weapon: 0.5, util: 0.3, block: 0.2 };              // 부품 뽑기에서 종류별 확률. 벽은 2개씩 나온다
export const OBJS = ['mid', 'boss', 'mine', 'lava', 'tower', 'safe', 'turret'];
// 꾸러미 단계: lv = 공격할 수 있는 기지 레벨 [부터, 까지], min = 몬스터 세기(생존 분 기준), rec = 권장 전투력(AI 판단용), w = 나오는 비율
export const TIERS = [{ lv: [1, 4], min: 0, rec: 50, w: 0.3 }, { lv: [3, 7], min: 2.5, rec: 200, w: 0.25 }, { lv: [6, 12], min: 5, rec: 600, w: 0.2 }, { lv: [10, 20], min: 8, rec: 1800, w: 0.15 }, { lv: [15, 999], min: 12, rec: 5000, w: 0.1 }];
export const inTier = (g, lv) => lv >= TIERS[g].lv[0] && lv <= TIERS[g].lv[1];
export const tierText = (g) => `Lv.${TIERS[g].lv[0]}${TIERS[g].lv[1] > 99 ? '+' : `~${TIERS[g].lv[1]}`}`;
export const BUNDLE = { mid: { name: '중간몹 꾸러미', mul: 1 }, boss: { name: '보스 꾸러미', mul: 2.4 } };
export const bundleRec = (t, g) => Math.round((TIERS[g].rec * BUNDLE[t].mul) / 10) * 10;
export const bundleCap = () => Infinity;                                   // 전투력 제한은 v13.0.0 에서 레벨 범위(inTier)로 바뀌었다. 2D 화면이 읽어 남긴다
// 안전구역은 v12.0.0 에서 없앴다. 아래 두 값은 이전 버전으로 둔 2D 화면(sea/view2d.js)이 읽으므로 남긴다
export const SAFE = -1;
export const LOUNGE = { cx: 5000, hx: 40, hz: 23, shop: [0, 10], pads: Array.from({ length: 20 }, (_, i) => [[-21, 21, -33, 33][i % 4], 18 - (i >> 2) * 9]) };
export const PLAYER_COLORS = ['#e8483c', '#3a86e8', '#f0a828', '#a058d8', '#3ec46a', '#ff7ac0', '#30c8d0', '#f0ead8', '#a87048', '#c8e040', '#7a7fe8', '#8a2f4a', '#2f7a5a', '#ffb8a0', '#7fd8b0', '#b0b8c8', '#d8a0ff', '#8a8a30', '#ff6a20', '#406080'];
export const BOT_NAMES = ['칼리온', '세이라', '드레이크', '루시안', '브리엔', '카이론', '미라벨', '오르단', '페넬라', '타르곤', '아르벤', '실비아', '고르단', '에이라', '발더', '이졸데', '라그나', '셀렌', '토르빈', '노아'];
// 이어진 맵에서 두 좌표의 차이를 가까운 쪽으로 잰다. 안전구역(멀리 떨어진 별도 공간)과의 차이는 그대로 둔다
const H = RULES.half, H2 = H * 2; export const wd = (v) => (v > H ? (v < H * 3 ? v - H2 : v) : v < -H ? (v > -H * 3 ? v + H2 : v) : v);
export const LV_COLORS = ['#d8cbb0', '#7fd070', '#5fb0ff', '#c980ff', '#ffb830', '#ff7a3c', '#ff4a6a', '#ff5ad0', '#6ff0ff', '#fff4a0'];
export const lvColor = (k, lv = 1) => LV_COLORS[Math.min(9, isGun(k) || isWall(k) ? (lv - 1) >> 1 : lv - 1)];   // 무기와 벽은 두 레벨마다 다음 색

export const fmtTime = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
