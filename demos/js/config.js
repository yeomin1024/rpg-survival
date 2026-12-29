// VERSION: v0.1.0 — 2026-12-29 — 데모 3종의 확률·수치 설정
// 확률과 수치는 모두 여기서 고친다.
export const VERSION = '0.1.0';
export const LOG_LEVEL = 'INFO'; // DEBUG | INFO | WARN | SILENT

export const MINE = {
  miners: 5,            // AI 광부 수
  maxDepth: 5,
  bag: 10, bagUp: 6,    // 배낭 칸, 확장 시 추가
  digSec: 0.45,         // 캐기 간격
  downSec: 1.0,         // 한 층 내려가기
  upSec: 0.7,           // 한 층 올라가기
  collapseSec: 1.8,     // 붕괴 시작 → 매몰까지 (3층 이상은 붕괴 후 출발하면 늦다)
  limit: [55, 110],     // 붕괴를 부르는 불안정도 범위 (판마다 무작위)
  ratePerSec: 1.0,      // 시간당 불안정도
  ratePerDig: 0.35,     // 내가 캘 때 추가
  ratePerDepth: 0.12,   // 한 층당 시간 증가율
  cueNoise: 0.4,        // 징조 표시 오차 (±). 클수록 징조를 믿기 어렵다
  ore: [10, 22, 45, 90, 180],  // 층별 광석 가치
  gemChance: 0.025,     // 거대 보석 확률 (1층)
  gemPerDepth: 0.008,   // 층당 추가
  gemMult: 10,
};

export const DOOM = {
  seconds: 30,
  revealAt: 10,         // 남은 시간이 이 값이면 재난 공개, 상점 마감, 벙커 개방
  survivors: 7,         // AI 생존자
  seats: 4,             // 벙커 자리
  bag: 3,               // 두 재난의 물건 4개를 다 담지 못하는 크기
  grabSec: 1.5,
  runSec: 4,            // 벙커까지 달리는 시간
  fastRunSec: 2.5,      // 빠른 신발
  stock: 4,             // 물건별 재고
  duckStock: 2,
  duckChance: 0.25,     // 오리가 정답이 될 확률
  aiDelay: [0.3, 4],    // 공개 후 AI 가 출발하기까지
};

export const MIMIC = {
  boxes: 12, mimics: 3, golds: 1,
  coins: [20, 80],
  goldCoins: 300,
  tameChance: 0.08,     // 괴물 길들이기 확률
  tameCoins: 500,
  turnSec: 8,
  aiSec: 1.4,           // AI 가 생각하는 시간
};
