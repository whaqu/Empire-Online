// Empire Online — 모든 수치는 이 파일 한 곳에서 관리한다.
// 서버와 클라이언트가 같은 파일을 쓴다.

export const WORLD = {
  seed: 20261210,
  size: 512,          // 타일 수 (가로=세로)
  parcel: 8,          // 땅 한 필지 = 8x8 타일
  slotsPerParcel: 4,  // 필지당 건물 칸 (2x2)
  buildHalf: 1.5,     // 건물 충돌 반폭 (타일) — 건물은 통과할 수 없다
  chunk: 64,          // 렌더링 청크 크기
};

export const PLAYER = {
  startGold: 300,
  bagCap: 120,        // 개인 가방 최대 개수 (전체 합)
  speed: 4.2,         // 타일/초
  gatherRange: 1.8,
  interactRange: 5,   // 시장·수도와 거래 가능한 거리
  nameMax: 12,
  // 이동은 브라우저가 바로 처리하고, 서버는 1초마다 위치를 받아 검증·저장한다
  syncMs: 1000,         // 위치 저장 주기 (움직이는 동안)
  syncRate: 1.5,        // 서버가 인정하는 최대 속도 배율 (지연·방향전환 여유)
  syncCapSec: 2,        // 한꺼번에 인정하는 최대 이동 (초 단위)
  tradeRange: 8,        // 개인 거래는 서로 이 거리 안에 있어야 함 (타일)
  tradeExpireSec: 300,
  tpCooldownSec: 20,    // 나라 땅 순간이동 대기 시간
  rangeSlack: 0.8,      // 거리 판정 여유 (타일) — 위치 저장이 조금 늦어도 되게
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
  quickSellRate: 0.4,   // 바로 팔기: 시세(땅값)의 이 비율을 즉시 받음
  auction: {
    minStart: 10,                       // 시작가 최소 골드
    durationsMin: [10, 60, 360, 1440],  // 고를 수 있는 경매 시간 (분)
    feeRate: 0.05,                      // 낙찰 수수료(골드 소각)
    stepMin: 5, stepRate: 0.05,         // 최소 입찰 인상폭
    snipeSec: 30,                       // 마지막 30초 안에 입찰하면 30초 연장
    maxPerSeller: 3,                    // 동시에 올릴 수 있는 경매 수
  },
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
  moveMinMs: 100,       // 이동 명령 최소 간격 (보통)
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

// 계정
export const AUTH = {
  nameMin: 2,
  pwMin: 4,
  pwMax: 32,
  iterations: 3000,      // 비밀번호 해시 반복 (서버 CPU 수 ms)
  maxTokens: 5,          // 자동 로그인 기기 수
  failLock: 8,           // 이 횟수 틀리면
  lockMin: 10,           // 이만큼(분) 그 계정 로그인 잠금
  connFailMax: 5,        // 한 연결에서 틀릴 수 있는 횟수
};

// 시작 퀘스트 (서버 판정). type: 진행을 올리는 행동
export const QUESTS = [
  { type: 'gather_wood', n: 10, text: '숲에서 나무 10개 캐기', reward: { gold: 40, xp: 30 } },
  { type: 'sell', n: 1, text: '중앙 마을 시장에서 자원 팔기', reward: { gold: 60, xp: 30 } },
  { type: 'land', n: 1, text: '빈 땅 사기', reward: { bag: { stone: 10 }, xp: 40 } },
  { type: 'gather_stone', n: 20, text: '바위지대에서 돌 20개 캐기', reward: { bag: { coal: 6 }, xp: 40 } },
  { type: 'gather_coal', n: 10, text: '석탄 광맥에서 석탄 10개 캐기', reward: { gold: 60, xp: 50 } },
  { type: 'nation', n: 1, text: '내 땅에 나라 세우기 (또는 나라에 합류)', reward: { gold: 200, bag: { wood: 40 }, xp: 120 } },
  { type: 'donate', n: 1, text: '궁전 근처에서 국고에 기부하기', reward: { bag: { stone: 30 }, xp: 50 } },
  { type: 'build', n: 1, text: '건물 하나 짓기', reward: { gold: 100, xp: 80 } },
  { type: 'train', n: 5, text: '병영에서 병사 5명 훈련하기', reward: { gar: { inf: 10 }, xp: 100 } },
  { type: 'fort', n: 1, text: '도적 요새 무너뜨리기', reward: { gold: 300, xp: 250 } },
];

// 레벨: 다음 레벨까지 필요한 경험치 = base + step × 레벨
export const LEVEL = { base: 40, step: 30, goldPerLevel: 25, max: 99 };

// 채집 중 깜짝 보상 (채집 시작 때 서버가 미리 정해서 보냄)
export const BONUS = {
  perSec: { nugget: 0.035, chest: 0.012 },
  maxPerSession: 3,
  horizonSec: 90,
  nugget: { gold: [12, 45], name: '금 조각' },
  chest: { gold: [60, 160], res: 6, name: '보물 상자' },
};

// 가방 넓히기: 시장에서 골드로 단계별 구매. 기본 칸(PLAYER.bagCap)에 더해진다.
export const BAG_TIERS = [
  { add: 30, cost: 200 },
  { add: 40, cost: 600 },
  { add: 50, cost: 1500 },
  { add: 60, cost: 4000 },
  { add: 80, cost: 10000 },
];
export const bagCapFor = (lv) => PLAYER.bagCap + BAG_TIERS.slice(0, Math.max(0, lv | 0)).reduce((s, t) => s + t.add, 0);

// 국가 집 임대: 나라 땅의 집은 국고로 짓고, 기사 미만 등급(평민·시민)이 선불로 빌려 산다.
export const RENT = {
  pricePerDay: 30,      // 집 1단계 하루 임대료 (단계가 높으면 × 단계)
  dayMs: 24 * 3600 * 1000,
  maxDays: 7,           // 한 번에 선불로 낼 수 있는 최대 기간
  maxRank: 1,           // 이 등급(시민)까지만 임대 가능. 기사 이상은 직접 땅을 사서 집을 지음
  bagBonus: 30,         // 입주 중 가방 칸 보너스 (집 단계 × 이 값)
};
