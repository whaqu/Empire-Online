// 배포할 때마다 바꾼다: 서버와 브라우저 버전이 다르면 브라우저가 한 번 새로고침해서 새 화면을 받는다.
export const VERSION = '2026-12-24d';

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
  tpCooldownSec: 120,   // 나라 땅 순간이동 대기 시간 (길게: 말·배 같은 교통을 쓰도록)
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
  wheat: { name: '밀',     sell: 3,  buy: 7 },
  potato:{ name: '감자',   sell: 3,  buy: 7 },
  pumpkin:{ name: '호박',  sell: 10, buy: 22 },
  bread: { name: '빵',     sell: 16, buy: 34 },
  sapling:{ name: '나무 묘목', sell: 6, buy: 20, tool: true },   // 심으면 PLANT.chance 확률로 나무가 자란다
  prospector: { name: '광맥 탐사기', sell: 40, buy: 120, tool: true },   // 1회용: 내 땅 칸에 랜덤 광맥을 만든다 (PROSPECT)
};
// 농사: 밭(공장 칸 'field')에 씨를 뿌리면 자란다. 다 자라면 손으로 거두거나,
// 밭이 바라보는 쪽에 컨베이어·상자·가공기가 있으면 저절로 거두고 다시 심는다(자동 농장).
export const CROPS = {
  wheat:   { name: '밀',   grow: 150, yield: 6, seed: 4 },
  potato:  { name: '감자', grow: 240, yield: 9, seed: 6 },
  pumpkin: { name: '호박', grow: 420, yield: 4, seed: 12 },
};
// 🌱 나무 묘목: 시장에서 사서 땅에 심으면 chance 확률로 나무가 자란다 (실패하면 묘목만 사라짐). 나무는 시작량(startAmt)에서 NODES.tree.regen 속도로 자란다.
export const PLANT = {
  chance: 0.5,
  startAmt: 2,
  reach: 12,          // 내 위치에서 이 거리 안의 칸(지금 땅 8x8 격자)에 심는다
  tooClose: 0.75,     // 내가 서 있는 칸에는 못 심는다
  maxPerPlayer: 60,   // 한 사람이 심어 둔 나무 수 한도 (저장 행·전송량 보호)
  refund: 0.8,        // 심은 나무를 철거하면 이 확률로 묘목 1개만 돌려받는다
};
// ⛏ 광맥 탐사기: 1회용. 랜덤 광맥(가중치 kinds)이 생긴다. 철거하면 남은 자원만 가방에.
export const PROSPECT = {
  startAmt: 12,
  maxPerParcel: 12,   // 한 땅의 광맥 수 (전체 한도는 없음: 땅이 많으면 그만큼 더)
  kinds: { rock: 0.45, coal: 0.35, ore: 0.2 },
};
export const FARM = {
  farmBoost: 0.35,   // 같은 땅에 농가가 있으면 자라는 속도 +35%
  autoMult: 0.4,     // 자동 농장은 씨앗 값이 없는 대신 거두는 양이 손으로 거둘 때의 40%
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
  maxPerPlayer: 10,   // 무소속 개인 최대 필지
  maxPerNationBase: 30,        // 나라 땅 최대 = 30 + 사람 수 × 10 + (황제 레벨 - 1) × 10
  maxPerNationPerLevel: 10,
  maxPerNationPerMember: 10,
  quickSellRate: 0.4,   // 바로 팔기: 시세(땅값)의 이 비율을 즉시 받음
  auction: {
    minStart: 10,                       // 시작가 최소 골드
    durationsMin: [10, 60, 360, 1440],  // 고를 수 있는 경매 시간 (분)
    feeRate: 0.05,                      // 낙찰 수수료(골드 소각)
    stepMin: 5, stepRate: 0.05,         // 최소 입찰 인상폭
    snipeSec: 30,                       // 마지막 30초 안에 입찰하면 30초 연장
    maxPerSeller: 3,                    // 동시에 올릴 수 있는 경매 수
  },
  // 나라 안 개인 땅: 황제가 나라 땅을 나라 사람에게 분양(고정가) 또는 나라 안 경매로 넘긴다.
  // 땅 주인은 나라 그대로, 쓰는 사람(보유자)만 정해진다. 나라가 회수하면 산 값을 국고에서 돌려준다.
  held: { maxPerMember: 3, minPrice: 10, reclaimRefund: 1.0 },
  // 나무·돌이 있는 숲·광산 땅도 살 수 있다 (값 × resMult). 산 땅의 나무·바위는 주인 쪽만 캐고, 철거(다 베기)할 수 있다.
  resMult: 2.2,
};
// 공장 자동화: 내 땅(나라 땅은 고칠 권한 있는 사람)의 칸(1타일)에 기계를 놓는다.
// 채굴기·벌목기는 나무·바위 위에, 나머지는 빈 칸에. 기계는 바라보는 쪽(dir 0:+x 1:+y 2:-x 3:-y) 옆 칸으로 내보낸다.
// 컨베이어는 받은 것을 앞으로 옮기고, 가공기는 재료가 모이면 만들고, 상자는 모으고, 판매대는 바로 골드로 판다.
// 서버는 칸을 따라 '초당 흐름'만 계산해 두고(shared/factory.js solve), 볼 때·가져갈 때 시간만큼 한꺼번에 정산한다.
export const FACTORY = {
  storeCap: 300,          // 상자 하나당 저장 한도 (자원 합)
  vaultCap: 1000,         // 금고 하나당 저장 한도
  sellMult: 0.85,         // 자동 판매대: 시장 파는 값 × 이 비율
  goldCaps: [20000, 50000, 100000, 200000],   // 🏦 정산고 단계별 판매대 골드 한도 (땅마다)
  goldUpCost: [10000, 30000, 80000],          // 다음 단계 업그레이드 값 (나라 땅은 국고, 개인 땅은 내 골드)
  offlineRate: 0.2,                           // 주인(나라는 백성 모두)이 접속 안 한 동안 판매 수익 비율
  refund: 0.5,
  maxCatchSec: 12 * 3600, // 한 번에 정산하는 최대 시간
  kinds: {
    drill:  { name: '광석 채굴기', icon: '⛏', cost: { stone: 20, plank: 10, iron: 8 }, on: ['rock', 'coal', 'ore'], mult: 0.22, desc: '바위·광맥 위에 놓으면 돌·석탄·철광석을 계속 캐요' },
    lumber: { name: '벌목기',      icon: '🪚', cost: { stone: 10, plank: 6, iron: 4 },  on: ['tree'], mult: 0.2, desc: '나무 위에 놓으면 나무를 계속 베요' },
    belt:   { name: '컨베이어',    icon: '➡', cost: { plank: 1, iron: 1 }, desc: '끌어서 길 깔기 · 옆으로 뻗은 줄이 있으면 저절로 나뉘고, 다른 줄에 닿으면 합쳐져요' },
    // onBelt: 깔린 컨베이어 위에 얹는다 (치우면 컨베이어는 남음). conv: 지나가는 per개를 1개로 바꿈, 다른 물건은 그냥 통과
    woodp:  { name: '나무 가공기',   icon: '🪓', cost: { stone: 10, plank: 6, iron: 6 }, onBelt: true, conv: { from: 'wood', to: 'plank', per: 2 }, desc: '컨베이어 위에 설치 · 나무 2 → 목재 1' },
    orep:   { name: '철광석 가공기', icon: '♨', cost: { stone: 30, iron: 8 }, onBelt: true, conv: { from: 'ore', to: 'iron', per: 2 }, desc: '컨베이어 위에 설치 · 철광석 2 → 철 1 (석탄 필요 없음)' },
    ironp:  { name: '철 가공기',     icon: '🔩', cost: { plank: 10, iron: 20 }, onBelt: true, conv: { from: 'iron', to: 'parts', per: 2 }, desc: '컨베이어 위에 설치 · 철 2 → 부품 1' },
    split:  { name: '분배기',        icon: '🔀', cost: { plank: 4, iron: 4 }, onBelt: true, split: true, hidden: true, desc: '이제는 컨베이어만 이어도 저절로 갈라져요 · 옆에 붙은 상자·판매대·가공기에도 나눠 줘요' },
    saw:    { name: '자동 제재기', icon: '🪵', cost: { stone: 20, plank: 10, iron: 10 }, recipe: { in: { wood: 2 }, out: { plank: 1 }, cycle: 3 }, desc: '나무 2 → 목재 1' },
    smelt:  { name: '자동 제련기', icon: '🔥', cost: { stone: 40, iron: 12 }, recipe: { in: { ore: 2, coal: 1 }, out: { iron: 1 }, cycle: 5 }, desc: '철광석 2 + 석탄 1 → 철 1' },
    asm:    { name: '자동 조립기', icon: '⚙', cost: { plank: 20, iron: 25 }, recipe: { in: { iron: 2, plank: 1 }, out: { parts: 1 }, cycle: 8 }, desc: '철 2 + 목재 1 → 부품 1' },
    box:    { name: '상자',        icon: '📦', cost: { plank: 10 }, desc: '들어온 것을 모아요 (가져가기)' },
    sell:   { name: '자동 판매대', icon: '💰', cost: { plank: 15, iron: 5 }, desc: '들어온 것을 바로 골드로 팔아요' },
    vault:  { name: '금고',        icon: '🏦', cost: { stone: 30, iron: 20, plank: 10 }, desc: '4방향 어디서 붙어도 자원을 담고, 모든 자동 판매대와도 저절로 이어져 판 돈까지 한 번에 가져가요' },
    rail:   { name: '선로',        icon: '🛤', cost: { plank: 1, iron: 2 }, rail: true, desc: '이어진 선로를 따라 기차가 달려요 (밟고 지나갈 수 있음)' },
    station:{ name: '역',          icon: '🚉', cost: { plank: 30, stone: 20, iron: 20 }, rail: true, desc: '선로 위 역. 같은 선로에 역이 둘 이상이면 증기기관차가 다녀요. 누르면 보내기/받기 바꾸기' },
    field:  { name: '밭',          icon: '🌾', cost: { wood: 2 }, field: true, desc: '씨를 뿌려 키워요. 앞에 컨베이어·상자가 있으면 저절로 거둬요 (손으로 거둘 때의 40%)' },
    bake:   { name: '자동 제빵기', icon: '🍞', cost: { stone: 30, plank: 10, iron: 6 }, recipe: { in: { wheat: 3 }, out: { bread: 1 }, cycle: 6 }, desc: '밀 3 → 빵 1' },
  },
};

// 철도: 선로(rail)·역(station)은 공장 칸. 여러 땅(내 땅·우리 나라 땅)에 걸쳐 이어질 수 있다.
// 이어진 선로에 역이 2개 이상이면 기차 한 대가 역을 차례로 왕복한다.
// '보내기' 역은 그 땅 창고 물건을 싣고, '받기' 역은 내려서 그 땅 창고에 넣는다 (초당 cap/한 바퀴 시간).
export const RAIL = { speed: 3.2, dwell: 8, cap: 60, stationCap: 200, reach: 3.5 };   // reach: 역에서 이만큼 가까우면 탈 수 있음

// 나무·바위는 지나갈 수 없다 (몸통 반지름, 타일)
export const NODE_BLOCK = { tree: 0.3, rock: 0.42, coal: 0.42, ore: 0.42 };

// 나라 시장: 나라에 다 지은 상점이 있으면 열린다. 상점 근처(또는 안)에서 이용.
// 상점·군사 건물 옮기기 (꾹 눌러 들기): 내 위치에서 건물 pickRange 안에서 들고 range 안에 놓는다
export const BUILD_MOVE = { pickRange: 14, range: 40, holdMs: 450 };

export const NATMARKET = {
  shopRange: 8,          // 상점에서 이 거리 안
  autoRange: 30,         // 이 거리 안에 나라 상점이 있으면 나라 땅에 지을 때 모자란 재료를 자동 구매
  defaultRate: 0.85,     // 국고 판매가 기본값 = 중앙 시장 사는 값 × 이 비율 (황제가 바꿈)
  orderMax: 5,           // 한 사람이 올릴 수 있는 매물 수
  ordersMax: 60,         // 나라 전체 매물 수 (나라 행 크기 제한)
  feeRate: 0.03,         // 회원 사이 거래 수수료 → 국고
  priceMax: 100000,
};

export const NATION = {
  foundCost: { gold: 100, wood: 60, stone: 40, coal: 20 },
  nameMax: 14,
  shieldMin: 60,          // 세워진 지 이 시간(현실 분)이 안 된 나라는 공격할 수 없다
  minOnlineToAttack: 4,   // 접속한 백성이 이보다 적은 나라(3명 이하)는 공격할 수 없다
  onlineGraceSec: 30,     // 이미 쳐들어온 군대에게는, 방금 나간 사람도 이 시간 동안 접속 중으로 센다 (끊김·도망 방지)
  warDelaySec: 10,        // 선전포고 후 공격 가능까지 (초)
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
  // 직급별 권한. min = 처음에 그 직급(0 평민·1 시민·2 기사·3 귀족)부터 허용, 없으면 처음엔 황제만. 황제가 직급마다 켜고 끈다.
  perms: [
    { k: 'build',    name: '건물 짓기',     min: 2, desc: '나라 건물·항구 (국고 사용)' },
    { k: 'upgrade',  name: '건물 올리기',   min: 2, desc: '나라 건물 업그레이드' },
    { k: 'demolish', name: '건물 철거',     desc: '나라 건물 철거' },
    { k: 'work',     name: '공장·꾸미기',   min: 2, desc: '나라 땅 기계·나무 철거·실내' },
    { k: 'land',     name: '땅 사기',       min: 2, desc: '나라 땅 넓히기' },
    { k: 'free',     name: '자유 건축',     desc: '블록 건축' },
    { k: 'train',    name: '병사 훈련',     min: 2, desc: '국고 사용' },
    { k: 'war',      name: '선전포고·평화', desc: '외교' },
    { k: 'army',     name: '출격·지휘',     desc: '군대 보내기' },
    { k: 'estate',   name: '분양·땅 팔기',  desc: '분양·경매·회수·팔기' },
    { k: 'market',   name: '시장 관리',     desc: '나라 시장 값·매물·국고 진열' },
    { k: 'treasury', name: '국고 사용',     desc: '국고에서 꺼내기·국고로 사기' },
    { k: 'members',  name: '백성 관리',     desc: '합류 승인·낮은 직급 추방' },
  ],
  donateFame: { wood: 1, stone: 1, coal: 1.5, ore: 2, fish: 1, plank: 3, iron: 6, parts: 15, wheat: 1, potato: 1, pumpkin: 3, bread: 5, gold: 0.1 },
};

// 공격할 수 없는 까닭 (서버·화면 공통). 공격할 수 있으면 null
// 전쟁은 군사력(병사 공격력의 합)이 비슷한 나라끼리만: 약한 쪽이 강한 쪽의 ratio 이상이거나, 차이가 slack 이하
export const WARPOWER = { ratio: 0.7, slack: 60 };
export function powerReason(a, b) {
  if (Math.abs(a - b) <= WARPOWER.slack || Math.min(a, b) >= Math.max(a, b) * WARPOWER.ratio) return null;
  return `군사력이 비슷한 나라끼리만 전쟁할 수 있어요 (우리 ${a} · 상대 ${b}).`;
}
// 시민이 직접 적 군대를 때리기: 거리(타일)·한 번의 피해·간격
export const HAND = { range: 3, dmg: 18, cdMs: 1500, xp: 2 };
// ⛓ 노예 상납 한도
export const SLAVE = { maxAmount: 500, maxHours: 168 };
export function shieldReason(created, online, now) {
  const left = created + NATION.shieldMin * 60000 - now;
  if (left > 0) return `세워진 지 1시간이 안 된 나라라 공격할 수 없어요 (${Math.ceil(left / 60000)}분 남음).`;
  if (online < NATION.minOnlineToAttack) return `접속한 백성이 ${NATION.minOnlineToAttack - 1}명 이하인 나라는 공격할 수 없어요 (지금 ${online}명).`;
  return null;
}

// 따라잡기: 오래 접속한 나라만 앞서 나가지 않게. 오래 한 사람을 깎지 않고, 쉬었다 온 사람·약한 나라를 밀어 준다.
export const CATCHUP = {
  restMinAwaySec: 600,    // 이만큼은 쉬어야 쌓인다
  restRate: 0.125,        // 쉰 시간의 1/8 만큼 보너스 시간 (8시간 → 1시간)
  restMaxSec: 3600,       // 최대 1시간치
  restNewSec: 1800,       // 새로 시작한 사람
  restMult: 1.5,          // 보너스 동안 채집 속도
  bigArmyFrom: 100, bigArmyStep: 150, bigArmyMax: 4,   // 군대 100명부터 150명 늘 때마다 훈련 시간 +100% (최대 4배)
  weakUnder: 0.5, weakTrain: 0.6,                      // 가장 큰 군대의 절반보다 작은 나라: 훈련 시간 ×0.6
};
// 쉬고 온 보너스를 반영해 secs초 동안 캔 양 (서버·화면 공통)
export function gatherAmount(rate, secs, rest) { return rate * (secs + Math.min(secs, rest || 0) * (CATCHUP.restMult - 1)); }
// got개를 캐는 데 걸리는 시간(초)
export function gatherSecs(rate, got, rest) {
  const fast = Math.min(rest || 0, got / (rate * CATCHUP.restMult));
  return fast + Math.max(0, got - fast * rate * CATCHUP.restMult) / rate;
}

// 건물: 비용(국고), 건설 시간(초), 크기 등급, 효과
// personal: true 면 개인 자원으로 개인이 짓는다.
export const BUILDINGS = {
  capital:   { name: '궁전',   cost: {}, time: 0, hp: 400, maxLevel: 3, unique: true, buildable: false, walkin: true },
  house:     { name: '집',     cost: { wood: 30, stone: 20 }, time: 20, personal: true, holdable: true, walkin: true, maxLevel: 3, members: 2 },
  warehouse: { name: '창고',   cost: { wood: 60, stone: 60 }, time: 40, maxLevel: 3, storage: 400, protect: 0.12, walkin: true },
  sawmill:   { name: '제재소', cost: { wood: 80, stone: 40 }, time: 45, maxLevel: 3, walkin: true,
               recipe: { in: { wood: 2 }, out: { plank: 1 }, cycle: 6 } },
  smelter:   { name: '제련소', cost: { stone: 100, plank: 20 }, time: 60, maxLevel: 3, walkin: true,
               recipe: { in: { ore: 2, coal: 1 }, out: { iron: 1 }, cycle: 10 } },
  workshop:  { name: '공방',   cost: { plank: 40, iron: 20 }, time: 80, maxLevel: 3, walkin: true,
               recipe: { in: { iron: 2, plank: 1 }, out: { parts: 1 }, cycle: 15 } },
  barracks:  { name: '병영', movable: true,   cost: { plank: 40, stone: 60 }, time: 60, maxLevel: 3, walkin: true },
  shop:      { name: '상점', movable: true,   cost: { plank: 30, stone: 30 }, time: 50, maxLevel: 3, enterable: true, holdable: true, walkin: true },
  farm:      { name: '농가',   cost: { wood: 40, stone: 20 }, time: 30, personal: true, holdable: true, walkin: true, maxLevel: 3 },
  mill:      { name: '방앗간', cost: { wood: 60, stone: 50 }, time: 50, maxLevel: 3, walkin: true,
               recipe: { in: { wheat: 3 }, out: { bread: 1 }, cycle: 8 } },
  tavern:    { name: '주점', movable: true,   cost: { plank: 40, stone: 40 }, time: 55, maxLevel: 3, enterable: true, holdable: true, walkin: true },
  tower:     { name: '자동 포탑', movable: true, cost: { stone: 80, iron: 20 }, time: 60, maxLevel: 3, defense: 18, walkin: true },
  wall:      { name: '성벽', movable: true,   cost: { stone: 120 }, time: 50, maxLevel: 3, hpBonus: 0.15 },
  cannon:    { name: '대포', movable: true,   cost: { stone: 40, iron: 30 }, time: 40, maxLevel: 3 },
  guard:     { name: '근위대 초소', movable: true, cost: { plank: 40, stone: 40, iron: 15 }, time: 45, maxLevel: 3 },
  custom:    { name: '자유 건축', cost: {}, time: 0, maxLevel: 1, buildable: false },
  wing:      { name: '궁전', cost: {}, time: 0, maxLevel: 1, buildable: false },   // 여러 필지 궁전의 나머지 땅 (pi = 궁전 머리 필지)
  part:      { name: '건물', cost: {}, time: 0, maxLevel: 1, buildable: false },   // 여러 칸 건물의 나머지 칸 (ref = 머리 칸)
};
export const BUILD_KEYS = Object.keys(BUILDINGS).filter((k) => BUILDINGS[k].buildable !== false);
export const LEVEL_COST_MULT = 1.8;   // 업그레이드 비용 = 기본 × 이 값^(현재 레벨)
// 업그레이드 비용 (서버·화면 공통). 궁전만 따로 정한 값.
export function levelCost(kind, lv) {
  if (kind === 'capital') return { stone: 150 * lv, plank: 60 * lv, iron: 20 * lv };
  const m = Math.pow(LEVEL_COST_MULT, lv);
  return Object.fromEntries(Object.entries(BUILDINGS[kind].cost).map(([k, v]) => [k, Math.ceil(v * m)]));
}
export const LEVEL_EFFECT_MULT = 0.6; // 레벨당 효과 +60%

// 유닛: 보병 > 기병 > 포병 > 보병
export const UNITS = {
  inf: { name: '보병', atk: 6,  hp: 30, cost: { gold: 30, iron: 3 },           time: 20,  beats: 'cav' },
  cav: { name: '기병', atk: 9,  hp: 40, cost: { gold: 40, iron: 3, plank: 3 },   time: 30,  beats: 'art' },
  art: { name: '포병', atk: 22, hp: 34, cost: { gold: 45, parts: 3 },            time: 40, beats: 'inf' },
  // ⚓ 해군: 비싸지만 바다를 건넌다. 해군만으로 꾸린 군대만 섬으로(섬에서) 출격할 수 있다.
  navy: { name: '해군', atk: 14, hp: 45, cost: { gold: 180, iron: 9, plank: 15, parts: 3 }, time: 60, sea: true },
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

// 필드 전쟁: 황제가 병영의 병사를 적 땅으로 출격시킨다. 적 땅에 captureSec 초 버티면 그 땅은 우리 나라 땅.
// 막는 법: 자동 포탑(사거리 안 적을 저절로 쏨), 대포(사람이 옆에서 쏨, 한 방이 셈), 근위대 초소(근위병이 나와 싸움),
// 성벽(그 땅의 성벽을 다 부숴야 점령 시작), 궁전 땅은 수비군(병영 병사)도 싸움. 궁전 땅을 빼앗기면 나라 전체가 넘어감.
export const WAR = {
  captureSec: 60,
  tickMs: 1000,
  speed: 2.2,            // 행군 속도 (타일/초)
  atkRate: 0.22,         // 1초 전투 피해 = 공격력 합 × 이 값
  armyRange: 4,          // 군대끼리 싸우는 거리
  towerRange: 9, towerDps: 7,          // 자동 포탑 (× 레벨 배율)
  cannonRange: 13, cannonDmg: 140, cannonCd: 8,
  guardRange: 6, guardHp: 160, guardDps: 9, guardRegen: 2,   // 근위대 초소 하나 (× 레벨)
  wallHp: 450,           // 성벽 하나 (× 레벨)
  maxArmies: 4,          // 나라당 동시에 나가 있는 군대
  saveEverySec: 15,      // 전투 중 군대 저장 간격 (행 쓰기 절약)
};

// AI 주민: 사람이 접속해 있는 동안 중앙 시장 주변에서만 지낸다 (캐고, 시장에 팔고, 마을을 거닐기).
// 나라에 들지 않고 땅도 사지 않는다. 사람이 아무도 없으면 쉰다 (알람 요청 0). 저장은 모아서 saveEverySec 마다.
export const AI = {
  count: 6,
  thinkMs: 4000,         // 생각 주기 (사람이 있을 때만). 알람 = 요청이라 하루 최대 약 2만
  saveEverySec: 120,
  townR: 34,             // 시장 중심에서 이 거리 안에서만 캔다
  bagFill: 30,           // 이만큼 모이면 팔러 감
  names: ['돌쇠', '마당쇠', '복순', '갑순', '칠복', '순돌', '덕배', '말순', '봉구', '삼월', '억쇠', '옥분'],
  roles: ['나무꾼', '광부', '상인', '농부', '행상'],
};

export const NPC = {
  // 연습용 도적 요새: 무찌르면 보상, 일정 시간 뒤 재건
  forts: 6,
  garrison: { inf: 12, cav: 4, art: 2, navy: 0 },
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
  { type: 'train', n: 2, text: '병영에서 병사 2명 훈련하기', reward: { gar: { inf: 10 }, xp: 100 } },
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

// 가게: 어느 건물에서나 물건을 진열해 판다. 주인·입주자·그 나라 사람이 내 가방(황제는 국고)에서 올린다.
// 산 돈은 판 사람에게, 나라 땅이면 수수료는 그 나라 국고로. 건물 안이나 가까이에서 살 수 있다.
export const STALL = {
  max: 8,              // 건물 하나 진열 칸
  maxN: 999,           // 한 칸 최대 개수
  priceMax: 100000,    // 개당 최대 값
  fee: 0.03,           // 나라 땅 수수료 → 국고
  near: 3,             // 건물 벽에서 이 거리(칸) 안이면 밖에서도 살 수 있음
};

// 걸어 들어가는 건물 (집·상점·주점): 밖 모양 = 안 모양. 크기는 지을 때 고른다(자유 건축과 같은 땅 크기).
// 안 단위 1 = 세상 scale 칸 (사람 크기가 안팎 똑같도록). 밖 벽 = 안 벽 두께 + 마감.
export const WALKIN = {
  scale: 0.76,
  wall: 0.36,          // 안 벽(0.3) + 바깥 마감(0.06)
  margin: 0.33,        // 칸 경계와 바깥벽 사이 여유 (안 단위)
  costMult: { 1: 1, h: 2, v: 2, all: 3 },   // 크게 지으면 재료도 더
  enterDist: 0.8,      // 문 앞 이 거리 안에서 문 쪽으로 걸으면 들어감 (세상 칸)
};

// 자유 건축: 내 재료로 블록을 쌓아 원하는 모양을 만든다. 땅 크기(1칸·가로2칸·세로2칸·한 필지)를 고른다.
// 블록 1개 = 0.5칸 정육면체. 지우면 재료를 그대로 돌려받는다. 문 블록은 지나갈 수 있다.
export const FREEBUILD = {
  cell: 0.5,
  maxH: 16,                // 높이 16블록 = 8칸
  maxBlocks: 500,          // 한 건물 최대 블록 (한 행 약 4KB)
  walkH: 4,                // 이 높이(블록)보다 낮은 블록만 걸음을 막는다 (위는 지나다님)
  sizes: { 1: { name: '1칸 (4×4)', cols: 1, rows: 1 }, h: { name: '가로 2칸 (8×4)', cols: 2, rows: 1 }, v: { name: '세로 2칸 (4×8)', cols: 1, rows: 2 }, all: { name: '한 필지 (8×8)', cols: 2, rows: 2 } },
  shapes: ['정육면체', '경사', '반 블록', '기둥', '얇은 판'],
  mats: [
    { k: 'log',   name: '통나무', cost: { wood: 1 },  col: '#7a4f2e' },
    { k: 'plank', name: '판자',   cost: { plank: 1 }, col: '#b8834f' },
    { k: 'dark',  name: '흑목',   cost: { plank: 1 }, col: '#4a2f1c' },
    { k: 'stone', name: '돌',     cost: { stone: 1 }, col: '#8d8881' },
    { k: 'brick', name: '벽돌',   cost: { stone: 1, coal: 1 }, col: '#a24b36' },
    { k: 'white', name: '회벽',   cost: { stone: 1 }, col: '#e9e1cd' },
    { k: 'slate', name: '슬레이트', cost: { stone: 1 }, col: '#4d5560' },
    { k: 'roof',  name: '기와(나라 색)', cost: { plank: 1 }, team: true },
    { k: 'glass', name: '유리',   cost: { stone: 1, coal: 1 }, col: '#a9d3e6', glass: true },
    { k: 'iron',  name: '철판',   cost: { iron: 1 },  col: '#5b5c62' },
    { k: 'hedge', name: '생울타리', cost: { wood: 1 }, col: '#4f8a3c' },
    { k: 'door',  name: '문(지나감)', cost: { plank: 2 }, col: '#6b4024', pass: true },
  ],
};

// 같이 살기: 집주인이 동거인(무료)·세입자(월세)를 정한다. 월세는 주기마다 세입자 골드에서 집주인에게 자동으로.
export const HOUSING = {
  maxResidents: 6,            // 집 하나에 함께 사는 사람 수 (주인 제외)
  periodsDays: [1, 7, 30],    // 월세 주기 (일)
  rentMax: 100000,
  offerExpireSec: 300,        // 제안은 5분 동안 유효
  iposMs: 150,                // 실내 위치 공유 최소 간격 (서버 판정)
  iposSendMs: 200,            // 실내 위치 보내는 간격 (다른 사람이 있을 때만)
};

// ---------- 건물 내부 ----------
// 실내 좌표: 방 중앙이 (0,0), x는 오른쪽, z는 문(앞쪽 벽, +z) 방향. 단위는 타일(≈1m).
// 🏰 궁전: 단계 = 층수. 1층 1필지 → 2층 2필지 → 3층 4필지
export const PALACE = {
  moveSec: 30,          // 이사 시간
  upgradeSec: 30,       // 증축 공사 = 30초 × 새 단계
  tiers: [null, { name: '성채', sz: 'all' }, { name: '왕궁', sz: 'p2' }, { name: '대궁전', sz: 'p4' }],
  sizes: { p2: { name: '2필지', cols: 4, rows: 2 }, p4: { name: '4필지', cols: 4, rows: 4 } },   // cols/rows = 4×4칸 단위
};
export const sizeInfo = (sz) => FREEBUILD.sizes[sz] || PALACE.sizes[sz];

export const INTERIOR = {
  height: 3.2,         // 한 층 높이
  doorW: 2.2,          // 문 폭 (문 앞 1.6칸은 가구를 놓을 수 없음)
  doorClear: 1.6,
  maxItems: 80,        // 건물 하나(모든 층 합계)에 놓을 수 있는 가구 수 — 한 행 약 3KB
  refund: 0.5,         // 가구를 치우면 값의 이 비율을 돌려받음
  extW: 4,             // 방 넓히기 한 번에 가로 +4칸 (양쪽 2칸씩)
  maxFloors: 3,
  // 증축: 건물 레벨 1당 한 번 (Lv2 = 1번, Lv3 = 2번). 2층 올리기 또는 방 넓히기 중 고른다.
  slotsFor: (lv) => Math.max(0, (lv || 1) - 1),
  stairs: { w: 1.3, run: 3.6, front: 2.2, minRun: 2.3 },   // 옆벽을 따라 놓이는 계단 (문 쪽에서 안쪽으로 오름). 좁은 집은 가파르게
  size: {
    house: [8, 8], warehouse: [12, 10], sawmill: [12, 10], smelter: [12, 10], workshop: [12, 10],
    barracks: [14, 10], tower: [7, 7], capital: [16, 12], shop: [10, 8], tavern: [12, 9],
  },
  // 고정 설치물 (작업대·카운터 등, 1층에만). 가구는 이 자리에 못 놓음.
  fixed: {
    sawmill:  [{ k: 'sawbench', x: 0, z: -3.2, w: 3.6, d: 1.5 }],
    smelter:  [{ k: 'furnace', x: 0, z: -3.6, w: 2.8, d: 2.0 }],
    workshop: [{ k: 'anvil', x: -2.2, z: -3.4, w: 2.6, d: 1.3 }],
    shop:     [{ k: 'counter', x: 0, z: -0.9, w: 6.4, d: 0.9 }],
    tavern:   [{ k: 'bar', x: 0, z: -1.6, w: 7.4, d: 1.0 }],
    capital:  [{ k: 'throne', x: 0, z: -4.8, w: 2.4, d: 1.4 }],
  },
  // 고정 설치물 윗면 높이 (소품을 올려 둘 수 있음)
  fixedTop: { millstone: 0.95, sawbench: 0.85, counter: 1.0, bar: 1.05, anvil: 0.9 },
  workSpot: { sawmill: [0, -1.7], smelter: [0, -1.9], workshop: [-2.2, -2.2] },
  clerkSpot: { shop: [0, -2.4], tavern: [0, -3.2] },
  // 벽·바닥 마감 (무료로 바꿀 수 있음)
  wallColors: ['#e9dcc0', '#c9b08a', '#a7b7a0', '#b9c6d6', '#d8b4a0', '#8c7a66', '#f3efe6', '#7d8a96'],
  floorKinds: ['참나무 마루', '어두운 마루', '돌바닥', '붉은 벽돌', '체크 타일', '흰 대리석'],
  // 처음 들어가면 놓여 있는 기본 가구 (집만): 침대·식탁·의자
  // 처음 들어가면 놓여 있는 기본 가구 (집만). 위치는 방 크기에 맞춰 [모서리 기준] 으로 계산
  starter: { house: [['bed', 'nw', 0.65, 1.15, 0], ['table', 'ne', 1.0, 1.2, 0], ['chair', 'ne', 1.0, 2.05, 2], ['clock', 'w', 0.3, 0.6, 1]] },
};
// 가구. w×d = 바닥 차지 크기. flat: 밟고 지나감, wall: 벽에 거는 것, small: 바닥·탁자 위 어디든(겹쳐도 됨),
// struct: 칸막이 (방 구조 바꾸기), top: 윗면 높이(소품을 올릴 수 있음)
export const FURNITURE = {
  bed:      { name: '침대',     price: 60, w: 1.1, d: 2.1, cat: 'live' },
  table:    { name: '식탁',     price: 40, w: 1.7, d: 1.0, top: 0.78, cat: 'live' },
  chair:    { name: '의자',     price: 15, w: 0.6, d: 0.6, cat: 'live' },
  stool:    { name: '술통 의자', price: 10, w: 0.5, d: 0.5, cat: 'live' },
  sofa:     { name: '소파',     price: 80, w: 1.9, d: 0.9, cat: 'live' },
  desk:     { name: '책상',     price: 45, w: 1.5, d: 0.8, top: 0.78, cat: 'live' },
  shelf:    { name: '책장',     price: 35, w: 1.4, d: 0.5, cat: 'live' },
  wardrobe: { name: '옷장',     price: 55, w: 1.3, d: 0.6, cat: 'live' },
  chest:    { name: '궤짝',     price: 30, w: 0.9, d: 0.6, top: 0.55, cat: 'live' },
  bathtub:  { name: '욕조',     price: 90, w: 1.7, d: 0.8, cat: 'live' },
  stove:    { name: '난로',     price: 70, w: 0.9, d: 0.9, top: 0.9, cat: 'live' },
  fireplace:{ name: '벽난로',   price: 110, w: 1.8, d: 0.6, cat: 'live' },
  piano:    { name: '피아노',   price: 150, w: 1.5, d: 0.6, top: 1.25, cat: 'live' },
  clock:    { name: '괘종시계', price: 65, w: 0.6, d: 0.45, cat: 'deco' },
  lamp:     { name: '스탠드',   price: 20, w: 0.4, d: 0.4, cat: 'deco' },
  plant:    { name: '화분',     price: 12, w: 0.55, d: 0.55, cat: 'deco' },
  rug:      { name: '양탄자',   price: 25, w: 2.2, d: 1.5, flat: true, cat: 'deco' },
  candle:   { name: '촛대',     price: 8, w: 0.25, d: 0.25, small: true, cat: 'deco' },
  vase:     { name: '꽃병',     price: 10, w: 0.3, d: 0.3, small: true, cat: 'deco' },
  books:    { name: '책 더미',  price: 8, w: 0.4, d: 0.3, small: true, cat: 'deco' },
  globe:    { name: '지구본',   price: 30, w: 0.4, d: 0.4, small: true, cat: 'deco' },
  teaset:   { name: '찻잔 세트', price: 12, w: 0.45, d: 0.35, small: true, cat: 'deco' },
  painting: { name: '벽 그림',  price: 25, w: 1.0, d: 0.1, wall: true, cat: 'wall' },
  wallclock:{ name: '벽시계',   price: 20, w: 0.5, d: 0.1, wall: true, cat: 'wall' },
  mirror:   { name: '거울',     price: 30, w: 0.7, d: 0.1, wall: true, cat: 'wall' },
  sconce:   { name: '벽 등',    price: 15, w: 0.3, d: 0.1, wall: true, cat: 'wall' },
  wallwin:  { name: '창문',     price: 35, w: 1.1, d: 0.1, wall: true, cat: 'wall' },
  pwall:    { name: '칸막이 벽', price: 20, w: 2.0, d: 0.16, struct: true, cat: 'struct' },
  pdoor:    { name: '문 달린 벽', price: 30, w: 2.0, d: 0.16, struct: true, gap: 1.0, cat: 'struct' },
  parch:    { name: '아치 벽',  price: 30, w: 2.0, d: 0.16, struct: true, gap: 1.4, cat: 'struct' },
};
export const FURN_KEYS = Object.keys(FURNITURE);
export const FURN_CATS = { live: '가구', deco: '소품', wall: '벽 장식', struct: '방 구조' };
// 가구 색 (0 = 나라 색)
export const FURN_COLORS = [null, '#a8392d', '#2f5d9e', '#3f8a4e', '#d6a93c', '#6c4199', '#ece6d8', '#3b3836'];

// 생산 건물 안 작업대에서 직접 작업: 국고 재료로 한 번의 생산 주기를 바로 끝낸다.
export const WORK = {
  hits: 5,             // 작업 한 번에 두드리는 횟수 (브라우저 연출)
  cooldownSec: 8,
  xp: 6,
  fame: 0.15,
  dailyMax: 120,
  names: { sawmill: '톱질하기', smelter: '쇳물 붓기', workshop: '망치질하기', mill: '맷돌 돌리기' },
};
// 상점·주점: 점원이 있어야 주문할 수 있고, 대금의 일부는 점원이, 나머지는 국고로 간다.
export const SERVICE = {
  clerkShare: 0.6,
  perMinMax: 8,        // 한 사람이 분당 주문할 수 있는 최대 횟수
  tavern: { items: { beer: { name: '맥주', price: 6, xp: 2 }, stew: { name: '스튜', price: 14, xp: 5 }, wine: { name: '포도주', price: 22, xp: 8 } } },
  shop:   { items: { bread: { name: '빵', price: 5, xp: 2 }, polish: { name: '연장 손질', price: 20, xp: 6 }, map: { name: '지도', price: 30, xp: 9 } } },
};

// 🏝 섬과 배: 바다 위 섬 = 평평한 경작지(풀밭만, 나무·바위·산 없음 → 밭·공장 짓기 좋음). 배를 한 번 사면 물 위로 다닐 수 있다.
// 섬 위치는 지형을 만드는 값이라 바꾸면 그 자리 땅이 바뀐다 (이미 산 땅이 생기기 전 바다였던 곳만 고를 것).
export const ISLANDS = [
  { name: '갈매기섬', x: 46, y: 46, r: 24 },
  { name: '노을섬', x: 470, y: 58, r: 22 },
  { name: '거북섬', x: 62, y: 470, r: 26 },
  { name: '보물섬', x: 452, y: 474, r: 24 },
];
// 섬 편입: 한 나라가 섬의 살 수 있는 땅(필지)의 annexRate 이상을 가지면, 그 섬의 나머지 필지(물가·바다 포함)가 그 나라 땅이 된다.
// 🪨 물 메우기: 물가 땅 한 필지를 국고로 메워 평지로
export const FILL = { gold: 100, stone: 40 };
export const ISLAND_RULE = {
  annexRate: 2 / 3,
};
// 🐎 마차 상인(마을 동쪽)에서 사는 탈것. speed = 걷기 대비 배율, stamina = 달릴 수 있는 거리(타일), restSec = 빈 체력이 다 차는 시간
// 🚜 1회용 다목적 굴착기 (마차 상인에게서 빌림): 직접 고른 내 땅 parcels 곳의 나무·바위·광맥·덤불을 모두 민다
export const EXCAVATOR = { cost: 1000, parcels: 4, max: 20, reach: 48 };   // max: 한 번에 빌려 둘 수 있는 수, reach: 고를 수 있는 거리(칸)
export const RIDE = {
  horse: { name: '말', cost: 800, speed: 1.8, stamina: 500, restSec: 180 },
  cart: { name: '마차', cost: 1500, speed: 1.6, stamina: 1500, restSec: 360 },   // 말이 있어야 산다
};
export const HORSE = { minStart: 0.3, foods: ['bread', 'fish', 'wheat', 'potato', 'pumpkin'], feedSec: 45, feedMult: 4, feedMaxSec: 180 };   // 먹이 1개 = feedSec 동안 회복 feedMult 배
// ⛴ 항구: 섬마다 정해진 자리의 땅을 가진 나라가 짓는다 (비용은 국고). 지으면 육지 맞은편에도 항구가 생긴다.
export const PORT = {
  landR: 3,   // 섬 나라(궁전이 섬)는 항구를 지으면 육지 항구에서 이 칸 수(가로+세로) 안의 땅을 살 수 있다
  levels: [
    { name: '나룻배', speed: 5, gold: 1000, res: { wood: 100, stone: 50 } },
    { name: '페리', speed: 9, gold: 3000, res: { plank: 80, iron: 30 } },
    { name: '크루즈', speed: 15, gold: 8000, res: { plank: 200, iron: 80, parts: 20 } },
  ],
};
export const BOAT = {
  cost: 400,          // 배 값 (중앙 시장에서 한 번 사면 계속 씀)
};


// 🎁 운영자 선물: 이름이 같은 사람에게 한 번만 준다 (id로 중복 방지). found: true = 건국 비용(NATION.foundCost)만큼.
export const GIFTS = [
  { id: 'g20261218-cheetos-found', name: '치토스', found: true },
  { id: 'g20261222-cheetos-res50', name: '치토스', bagMax: true, give: Object.fromEntries(Object.keys(RES).filter((k) => !RES[k].tool).map((k) => [k, 50])), msg: '가방 최대 확장 + 자원 50개씩' },
  { id: 'g20261218-cheetos-res50', name: '치토스', give: { gold: 1000, ...Object.fromEntries(Object.keys(RES).map((k) => [k, 50])) }, msg: '모든 자원 50개씩 + 1000골드' },
];
