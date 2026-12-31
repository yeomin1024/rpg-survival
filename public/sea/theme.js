// VERSION: v9.0.0 — 2026-12-31 — 근거리 무기 이름 삭제, 속성에 맞춘 무기 설명, 스킬 이름
// 규칙과 수치는 그대로 두고 이름·설명·화면 문구만 바다로 바꾼다. 이 파일은 바다판(2D·3D)에서만 불러온다.
import { PARTS, MOBS, ITEMS, BOXES, BUNDLE, CLASSES, RELICS, ULTS, DASHES } from '../shared/data.js';
import { setText } from '../js/text.js';
import { log } from '../shared/log.js';

// [이름, 설명, 각성 이름]
const PART = {
  core: ['조타대', '배의 중심. 체력이 다하면 배가 가라앉는다. 갑판 크기의 범위 안에서 옮길 수 있다'],
  frame: ['나무 선실', '가볍고 싸다'], iron: ['철갑판', '튼튼하지만 무겁다'], steel: ['강철 장갑', '아주 튼튼하고 아주 무겁다'],
  stone: ['암초석 벽', '값싸고 단단하지만 무거운 벽'], alloy: ['유목 합판', '철보다 튼튼하고 나무만큼 가볍다'], obsid: ['흑진주 장갑', '가장 튼튼하고 가장 무겁다'],
  spike: ['성게 장갑', '물어뜯는 바다 괴물에게 피해를 되돌려 준다'], regrow: ['산호벽', '맞는 중에도 초당 4%씩 스스로 자란다'], boom: ['화약통', '부서질 때 크게 터져 주위 적을 날린다'],
  hover: ['부력통', '갑판 밑에 단다. 무게 9를 떠받치고 부서지지 않는다'], grav: ['대형 부력통', '갑판 밑에 단다. 무게 21을 떠받치고 부서지지 않는다'],
  cannon: ['함포', '묵직한 한 발로 하나를 부순다', '거함포'], ballista: ['작살포', '굵은 작살이 여럿을 꿰뚫는다. 뒤로 갈수록 약해진다', '고래잡이 작살'], rail: ['해룡포', '가장 느리고 가장 센 한 발', '용의 숨결'],
  mg: ['속사포', '약한 탄을 쉬지 않고 쏟아붓는다', '폭풍 속사포'], laser: ['등대 광선', '끊기지 않는 광선으로 한 줄을 태운다', '태양 등대'],
  missile: ['어뢰', '작은 어뢰 여섯 발이 흩어져 터진다', '어뢰 탄막'], drone: ['갈매기 둥지', '갈매기 다섯 마리가 저마다 다른 적을 쪼아 댄다', '갈매기 함대'],
  mortar: ['박격포', '멀리, 가장 넓게 터진다', '대구경 박격포'], tesla: ['전기뱀장어 코일', '번개가 적 여섯을 옮겨 다닌다', '폭풍의 신'], poison: ['해파리 독분사', '4초간 남는 넓은 독안개를 던진다', '역병 안개'], gravity: ['소용돌이포', '넓은 범위의 적을 한곳으로 빨아들인다', '대소용돌이'],
  engine: ['증기 기관', '버티는 무게 +11, 가속이 빨라진다'], crew: ['선원실', '선원이 옆 칸 무기의 발사 속도를 25% 올린다'], radar: ['망원경', '치명타 확률 +5%'], battery: ['화약 창고', '모든 무기 발사 속도 +7%, 필살기 충전 +20%'],
  repair: ['목수 작업대', '가장 많이 부서진 부품을 초당 5 수리'], shield: ['물의 장막', '피해 70을 대신 막고 다시 찬다'], lens: ['진주 수정', '모든 무기 피해 +6%'], plate: ['비늘 장갑', '배 전체가 받는 피해 -4%'],
  vamp: ['흡수 장치', '적을 잡을 때마다 가장 약한 부품 수리 +1.2'], layer: ['기뢰 투하기', '9초마다 뒤쪽에 기뢰를 떨어뜨린다'], mint: ['보물 감정사', '줍는 돈 +12%'], heart: ['선장실', '조타대 최대 체력 +20%'],
  magnet: ['갈고리 밧줄', '줍는 거리 +3'], booster: ['큰 돛', '돌진 게이지를 20% 덜 쓰고 20% 빨리 채운다. 돌진 속도도 오른다'],
};
const ULT = { ballista: ['천 개의 작살', '여덟 방향으로 꿰뚫는 작살을 쏜다'], rail: ['해룡의 숨결', '보는 방향으로 굵은 빛줄기를 뿜는다'], laser: ['등대 폭주', '광선 네 줄기가 둘레를 돈다'], missile: ['어뢰 군단', '어뢰가 쉬지 않고 흩어져 터진다'], drone: ['갈매기 습격', '갈매기 떼가 가까운 적을 덮친다'], gravity: ['대해류', '둘레의 적을 끌어모아 짓누른다'] };
const DASH = { engine: ['불꽃 항적', '지나간 자리에 불길을 남긴다'], layer: ['기뢰 항적', '돌진하며 뒤에 기뢰를 떨어뜨린다'], booster: ['순풍 돌진', '돌진 속도가 35% 더 빠르다'], heart: ['선장의 투지', '돌진하는 동안 조타대가 초당 5% 낫는다'] };
const MOB = { slime: '해파리', goblin: '집게발 게', wolf: '상어', skeleton: '유령 사수', orc: '바다악어', imp: '날치', ogre: '대왕게', gslime: '대왕 해파리', lich: '유령 선장', king: '크라켄' };
const ITEM = {
  safe: ['평온의 부표', '20초간 바다 괴물과 피해를 막는 잔잔한 바다. 안에서는 부품도 천천히 낫는다'], mine: ['기뢰 묶음', '뒤쪽에 기뢰 3개를 띄운다. 나에게는 터지지 않는다'],
  lava: ['불기름 통', '뒤쪽에 25초간 불타는 기름을 흘린다'], turret: ['부표 포탑', '30초간 스스로 쏘는 부표 포탑을 띄운다'], repair: ['수리 자재', '모든 부품 체력 40% 회복'], bundle: ['저주받은 보물 지도', '앞쪽에 저주받은 보물섬을 띄운다'],
};
const BOX = { box: ['선박 개조 상자', '선실·부력통, 무기, 장비 중 하나'], ibox: ['표류 보급 상자', '1회용 아이템 하나'], hbox: ['고급 선박 개조 상자', '선실·부력통, 무기, 장비를 하나씩, 더 높은 등급으로'], hibox: ['고급 표류 보급 상자', '서로 다른 1회용 아이템 3개'] };
const CLASS = {
  warrior: { name: '해적', color: '#c8402f', pro: ['부품 체력 +45%', '무기 피해 +15%', '충돌 피해 +50%'], con: '사거리 -10%', kit: '함포와 철갑판 2개' },
  mage: { name: '바다 마녀', color: '#6a4bc4', pro: ['폭발·범위 +25%', '무기 피해 +12%'], con: '부품 체력 -10%', kit: '전기뱀장어 코일' },
  archer: { name: '작살꾼', color: '#2f8f58', pro: ['사거리 +10%', '무기 피해 +15%', '치명타 확률 +10%'], con: '폭발·범위 -12%', kit: '작살포' },
};

// 고정 문장 속 용어. 조사(이/가, 을/를, 은/는, 과/와, 으로/로, 이나/나)는 바꾼 낱말의 받침에 맞춰 다시 고른다
const TERMS = {
  '폐허의 왕관': '심해의 왕관', '폐허의 왕': '크라켄', '대형 전방향 바퀴': '대형 부력통', '전방향 바퀴': '부력통', '바퀴': '부력통', '꾸러미': '보물섬', '안전구역': '항구',
  '기지 강화 상자': '선박 개조 상자', '1회용 상자': '표류 보급 상자', '랜덤상자': '표류 상자', '기지': '배', '코어': '조타대', '본체': '갑판', '차체': '선체', '차량': '배', '몬스터': '바다 괴물',
  '간이 안전구역': '평온의 부표', '빈 땅': '빈 바다', '왕은 더 강해져': '크라켄은 더 강해져', '대, 최다 연속': '척, 최다 연속',
  '정비대': '조선대', '지뢰': '기뢰', '용암': '불기름', '감전탑': '번개 부표', '아바타': '선원', '맵': '바다', '필드': '먼바다', '땅': '물', '유틸': '장비', '블록과 바퀴': '선체와 부력통',
};
const PAIRS = [['이', '가'], ['을', '를'], ['은', '는'], ['과', '와'], ['으로', '로'], ['이나', '나']];
const fixJosa = (word, josa) => {
  const pair = PAIRS.find((q) => q.includes(josa)); if (!pair) return josa;
  const j = (word.charCodeAt(word.length - 1) - 0xac00) % 28, hard = j > 0 && !(pair[1] === '로' && j === 8);
  return pair[hard ? 0 : 1];
};

export function applyTheme(edition = 'sea2d') {
  const dict = { ...TERMS }, put = (obj, name) => { if (obj.name && obj.name !== name) dict[obj.name] = name; dict[name] = name; obj.name = name; };
  for (const [k, [name, d, evo]] of Object.entries(PART)) { put(PARTS[k], name); PARTS[k].d = d; if (evo) { dict[PARTS[k].evoName] = evo; dict[evo] = evo; PARTS[k].evoName = evo; } }
  for (const [T, L] of [[ULTS, ULT], [DASHES, DASH]]) for (const [k, [name, d]] of Object.entries(L)) { dict[name] = name; T[k].name = name; T[k].d = d; }
  for (const [k, name] of Object.entries(MOB)) put(MOBS[k], name);
  for (const [k, [name, d]] of Object.entries(ITEM)) { put(ITEMS[k], name); ITEMS[k].d = d; }
  for (const [k, [name, d]] of Object.entries(BOX)) { put(BOXES[k], name); BOXES[k].d = d; }
  put(BUNDLE.mid, '보물섬'); put(BUNDLE.boss, '저주받은 보물섬');
  for (const [k, c] of Object.entries(CLASS)) { dict[CLASSES[k].name] = c.name; dict[c.name] = c.name; Object.assign(CLASSES[k], c); }
  RELICS.hull.d = '조타대와 모든 부품 체력 +15%';
  // 긴 낱말부터 한 번에 바꾼다. 바뀐 낱말도 목록에 넣어 두 번 바뀌지 않게 한다(예: 증기 기관)
  for (const v of Object.values(TERMS)) dict[v] ??= v;
  const re = new RegExp(`(${Object.keys(dict).sort((a, b) => b.length - a.length).join('|')})((?:으로|이나|나|이|가|을|를|은|는|과|와|로)(?![가-힣]))?`, 'g');
  const sea = (s) => String(s).replace(re, (m, w, josa) => (dict[w] === w ? m : dict[w] + (josa ? fixJosa(dict[w], josa) : '')));
  setText(sea);
  log.info('INIT', { event: 'theme', edition, terms: Object.keys(dict).length });
  return sea;
}
