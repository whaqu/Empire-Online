// Empire Online — 모든 수치는 이 파일 한 곳에서 관리한다.
// 서버와 클라이언트가 같은 파일을 쓴다.

export const WORLD = {
  seed: 20261210,
  size: 512,          // 타일 수 (가로=세로)
  parcel: 8,          // 땅 한 필지 = 8x8 타일
  slotsPerParcel: 4,  // 필지당 건물 칸 (2x2)
  chunk: 64,          // 렌더링 청크 크기
};

export const PLAYER = {
  startGold: 300,
  bagCap: 120,        // 개인 가방 최대 개수 (전체 합)
  speed: 4.2,         // 타일/초
  gatherRange: 1.8,
  interactRange: 5,   // 시장·수도와 거래 가능한 거리
  nameMax: 12,
};

// 자원: 이름, 시장 판매가, 시장 구매가
export const RES = {
  wood:  { name: '나무',   sell: 2,  buy: 5 },
  stone: { name: '돌',     sell: 2,  buy: 5 },
  coal:  { name: '석탄',   sell: 3,  buy: 7 },
  ore:   { name: '철광석', sell: 4,  buy: 9 },
  fish:  { name: '생선',   sell: 3,  buy: 6 },
  plank: { name: '목재',   sell: 6,  buy: 14 },
  iron:  { name: '철',     sell: 12, buy: 28 },
  parts: { name: '부품',   sell: 30, buy: 70 },
};
export const RES_KEYS = Object.keys(RES);
export const RAW_KEYS = ['wood', 'stone', 'coal', 'ore'];

// 채집 대상: 초당 채집량, 최대량, 초당 회복량
export const NODES = {
  tree:  { res: 'wood',  rate: 1.6, max: 30, regen: 0.05, name: '나무' },
  rock:  { res: 'stone', rate: 1.4, max: 40, regen: 0.05, name: '바위' },
  coal:  { res: 'coal',  rate: 1.0, max: 30, regen: 0.04, name: '석탄 광맥' },
  ore:   { res: 'ore',   rate: 0.8, max: 25, regen: 0.03, name: '철광맥' },
};

export const LAND = {
  basePrice: 80,
  centerBonus: 120,   // 중심(시장)에 가까울수록 최대 이만큼 비쌈
  maxPerPlayer: 6,    // 무소속 개인 최대 필지
  maxPerNationBase: 12,
  maxPerNationPerMember: 6,
};

export const NATION = {
  foundCost: { gold: 100, wood: 60, stone: 40, coal: 20 },
  nameMax: 14,
  shieldMin: 30,          // 신생 제국 보호 (분). 0이면 즉시 공격 가능
  warDelaySec: 300,       // 선전포고 후 공격 가능까지 (초)
  baseMembers: 4,
  storageBase: 600,       // 국고 자원별 기본 한도
  colors: ['#d9534f', '#3e7cc9', '#e0a526', '#3fa66b', '#8e5cc4', '#e07b39', '#2fa3a3', '#c94f8a', '#6b7f3a', '#5a6270'],
  // 명성에 따른 계급
  ranks: [
    { min: 0,   name: '평민' },
    { min: 30,  name: '시민' },
    { min: 120, name: '기사' },
    { min: 300, name: '귀족' },
  ],
  buildRankMin: 2,        // 기사 이상이 국가 건물 건설 가능 (황제는 항상)
  donateFame: { wood: 1, stone: 1, coal: 1.5, ore: 2, fish: 1, plank: 3, iron: 6, parts: 15, gold: 0.1 },
};

// 건물: 비용(국고), 건설 시간(초), 크기 등급, 효과
// personal: true 면 개인 자원으로 개인이 짓는다.
export const BUILDINGS = {
  capital:   { name: '궁전',   cost: {}, time: 0, hp: 400, maxLevel: 3, unique: true, buildable: false },
  house:     { name: '집',     cost: { wood: 30, stone: 20 }, time: 20, personal: true, maxLevel: 3, members: 2 },
  warehouse: { name: '창고',   cost: { wood: 60, stone: 60 }, time: 40, maxLevel: 3, storage: 400, protect: 0.12 },
  sawmill:   { name: '제재소', cost: { wood: 80, stone: 40 }, time: 45, maxLevel: 3,
               recipe: { in: { wood: 2 }, out: { plank: 1 }, cycle: 6 } },
  smelter:   { name: '제련소', cost: { stone: 100, plank: 20 }, time: 60, maxLevel: 3,
               recipe: { in: { ore: 2, coal: 1 }, out: { iron: 1 }, cycle: 10 } },
  workshop:  { name: '공방',   cost: { plank: 40, iron: 20 }, time: 80, maxLevel: 3,
               recipe: { in: { iron: 2, plank: 1 }, out: { parts: 1 }, cycle: 15 } },
  barracks:  { name: '병영',   cost: { plank: 40, stone: 60 }, time: 60, maxLevel: 3 },
  tower:     { name: '포탑',   cost: { stone: 80, iron: 20 }, time: 60, maxLevel: 3, defense: 18 },
  wall:      { name: '성벽',   cost: { stone: 120 }, time: 50, maxLevel: 3, hpBonus: 0.15 },
};
export const BUILD_KEYS = Object.keys(BUILDINGS).filter((k) => BUILDINGS[k].buildable !== false);
export const LEVEL_COST_MULT = 1.8;   // 업그레이드 비용 = 기본 × 이 값^(현재 레벨)
export const LEVEL_EFFECT_MULT = 0.6; // 레벨당 효과 +60%

// 유닛: 보병 > 기병 > 포병 > 보병
export const UNITS = {
  inf: { name: '보병', atk: 6,  hp: 30, cost: { gold: 10, iron: 1 },           time: 4,  beats: 'cav' },
  cav: { name: '기병', atk: 9,  hp: 40, cost: { gold: 18, iron: 2, plank: 1 },   time: 7,  beats: 'art' },
  art: { name: '포병', atk: 16, hp: 22, cost: { gold: 25, iron: 3, parts: 1 },   time: 10, beats: 'inf' },
};
export const UNIT_KEYS = Object.keys(UNITS);

export const COMBAT = {
  counterMult: 1.6,
  rounds: 8,
  marchSpeed: 3.0,     // 타일/초
  loot: 0.3,           // 승리 시 국고 약탈 비율
  maxQueue: 200,
};

// 서버 사용량 안전장치 (Cloudflare 무료 한도 기준, 하루 UTC 0시 리셋)
export const USAGE = {
  requestsPerDay: 100000,
  rowsWrittenPerDay: 100000,
  share: 0.85,          // 이 게임이 쓸 수 있는 비율
  slowAt: 0.7,
  closeAt: 0.9,
  wsMsgRatio: 20,       // 수신 메시지 20개 = 요청 1개
  msgPerSecMax: 8,      // 연결당 초당 최대 메시지
  moveMinMs: 150,       // 이동 명령 최소 간격 (보통)
  moveMinMsSlow: 600,   // 절약 모드
};

export const NPC = {
  // 연습용 도적 요새: 무찌르면 보상, 일정 시간 뒤 재건
  forts: 6,
  garrison: { inf: 12, cav: 4, art: 2 },
  growPerLevel: 0.5,
  respawnSec: 600,
  reward: { gold: 120, iron: 10, coal: 20 },
};
