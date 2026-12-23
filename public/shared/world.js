// 결정적 월드 생성: 서버와 클라이언트가 같은 시드로 같은 지형을 만든다.
// 지도는 네트워크로 보내지 않는다. 청크 단위로 필요할 때만 계산한다.
import { ISLANDS, WORLD, NODES, NPC, LAND, FREEBUILD, NODE_BLOCK } from './data.js';
import { occupancy, regionOrigin } from './freebuild.js';
import { isWalkin, walkinGeo } from './interior.js';
import { townHit, fortHit } from './props.js';

export const T = { WATER: 0, SAND: 1, GRASS: 2, FOREST: 3, MOUNT: 4, TOWN: 5, ROCKY: 6 };
export const NODE_KINDS = ['tree', 'rock', 'coal', 'ore'];

const S = WORLD.size;
const P = WORLD.parcel;
const C = WORLD.chunk;
export const PARCELS_PER_ROW = S / P;
export const CHUNKS_PER_ROW = S / C;
export const CENTER = { x: S / 2, y: S / 2 };
export const TOWN_R = 11;

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function smooth(t) { return t * t * (3 - 2 * t); }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}
function fbm(x, y, s, oct = 4) {
  let v = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { v += vnoise(x * f, y * f, s + i * 17) * amp; n += amp; amp *= 0.5; f *= 2; }
  return v / n;
}

const seed = WORLD.seed;

// 0..1 높이 (물 < 0.36 < 모래 < 0.40 < 땅 < 0.70 < 바위지대 < 0.78 < 산)
export function heightAt(x, y) {
  const dx = (x - CENTER.x) / (S / 2), dy = (y - CENTER.y) / (S / 2);
  const d2 = dx * dx + dy * dy;
  let h = fbm(x / 110, y / 110, seed) * 0.7 + fbm(x / 28, y / 28, seed + 99, 3) * 0.3;
  h = h + 0.3 - d2 * 0.5;
  for (const il of ISLANDS) {   // 섬: 바다 위로 솟은 땅 (가장자리는 모래, 가운데는 들·숲·바위)
    const d = Math.hypot(x - il.x, y - il.y);
    if (d > il.r * 1.3) continue;
    const q = d / (il.r * (0.72 + 0.56 * vnoise(x / 9, y / 9, seed + 77)));
    if (q < 1) h = Math.max(h, 0.33 + 0.34 * (1 - q * q));
  }
  const dc = Math.hypot(x - CENTER.x, y - CENTER.y);
  if (dc < TOWN_R + 6) h = Math.max(h, 0.5 - Math.max(0, dc - TOWN_R) * 0.01);
  return h;
}

export function mountAt(x, y) {
  const dc = Math.hypot(x - CENTER.x, y - CENTER.y);
  const m = fbm(x / 64, y / 64, seed + 300, 4);
  return m - Math.max(0, 1 - dc / 60) * 0.25;
}

export function tileAtRaw(x, y) {
  if (x < 0 || y < 0 || x >= S || y >= S) return T.WATER;
  if (filled.size && filled.has(parcelIndex(x, y))) return T.GRASS;   // 메운 땅
  const dc = Math.hypot(x + 0.5 - CENTER.x, y + 0.5 - CENTER.y);
  if (dc < TOWN_R) return T.TOWN;
  const h = heightAt(x + 0.5, y + 0.5);
  if (h < 0.36) return T.WATER;
  if (h < 0.40) return T.SAND;
  if (islandAt(x + 0.5, y + 0.5)) return T.GRASS;   // 섬 = 평평한 경작지
  const mt = mountAt(x + 0.5, y + 0.5);
  if (mt > 0.665) return T.MOUNT;
  if (mt > 0.615) return T.ROCKY;
  const m = fbm(x / 45, y / 45, seed + 500, 3);
  if (m > 0.57) return T.FOREST;
  return T.GRASS;
}

// 청크 캐시 (타일 배열 + 채집 노드)
const chunkCache = new Map();
// 🌱 심은 나무: 노드 id(= 타일)만 알면 위치·크기는 같은 해시로 정해진다 → 서버·브라우저가 id만 주고받는다
const plantedByChunk = new Map();
export function resetPlanted() { plantedByChunk.clear(); chunkCache.clear(); chunkJobs.clear(); }
// id 칸에 나무를 심는다. 이미 노드가 있으면 그대로 두고 false, 새로 붙였으면 true
export function addPlanted(id, pl = 1) {
  if (!Number.isInteger(id) || id < 0) return false;
  const key = Math.floor(id / (C * C)), lt = id % (C * C);
  if (key >= CHUNKS_PER_ROW * CHUNKS_PER_ROW) return false;
  const cx = key % CHUNKS_PER_ROW, cy = Math.floor(key / CHUNKS_PER_ROW);
  const x = cx * C + (lt % C), y = cy * C + Math.floor(lt / C);
  if ((plantedByChunk.get(key) || []).some((n) => n.id === id)) return false;
  const ch = chunk(cx, cy);
  const nd = {
    id, kind: NODE_KINDS[pl - 1] || 'tree', placed: true,   // pl: 1 나무, 2 바위, 3 석탄, 4 철광
    x: x + 0.5, y: y + 0.5,   // 놓은 것은 격자 칸 정중앙에 딱
    s: 0.9 + hash(x, y, seed + 5) * 0.15,
  };
  if (!plantedByChunk.has(key)) plantedByChunk.set(key, []);
  plantedByChunk.get(key).push(nd);
  putNode(ch, lt, nd);
  return true;
}
// 심은 것은 같은 칸의 (베어 낸) 자연 노드를 대신한다
function putNode(ch, lt, nd) {
  const k = ch.byTile.get(lt);
  if (k === undefined) { ch.byTile.set(lt, ch.nodes.length); ch.nodes.push(nd); } else ch.nodes[k] = nd;
}
// 심은 것 치우기: 청크를 버리고 다시 만들면 원래 자연 상태가 돌아온다
export function removePlanted(id) {
  const key = Math.floor(id / (C * C)), list = plantedByChunk.get(key);
  if (!list) return false;
  const k = list.findIndex((n) => n.id === id);
  if (k < 0) return false;
  list.splice(k, 1); chunkCache.delete(key);
  return true;
}
export function plantedIds() { const out = []; for (const l of plantedByChunk.values()) for (const n of l) out.push(n.id); return out; }
export function nodeIdAt(tx, ty) { return Math.floor(ty / C) * CHUNKS_PER_ROW * C * C + Math.floor(tx / C) * C * C + (ty % C) * C + (tx % C); }
// 타일은 한 줄(ly)씩 만든다. chunkStep 은 시간이 되면 멈췄다가 다음에 이어서, chunk 는 남은 것을 바로 끝낸다
const chunkJobs = new Map();
function chunkRow(job) {
  const { cx, cy, key, tiles, nodes, byTile } = job, ly = job.ly++;
  for (let lx = 0; lx < C; lx++) {
    const x = cx * C + lx, y = cy * C + ly;
    const t = tileAtRaw(x, y);
    tiles[ly * C + lx] = t;
    const r = hash(x, y, seed + 7);
    let kind = -1;
    if (filled.size && filled.has(parcelIndex(x, y))) { /* 메운 땅엔 자연 나무·바위 없음 */ }
    else if (t === T.FOREST && r < 0.32) kind = 0;
    else if (t === T.ROCKY && r < 0.2) {
      const r2 = hash(x, y, seed + 11);
      kind = r2 < 0.5 ? 1 : r2 < 0.8 ? 2 : 3;
    } else if (t === T.GRASS && r < 0.006 && !islandAt(x + 0.5, y + 0.5)) kind = 0; // 들판의 외딴 나무 (섬 경작지엔 없음)
    if (kind >= 0) {
      const id = key * C * C + ly * C + lx;
      byTile.set(ly * C + lx, nodes.length);
      nodes.push({
        id, kind: NODE_KINDS[kind],
        x: x + 0.5 + (hash(x, y, seed + 3) - 0.5) * 0.5,
        y: y + 0.5 + (hash(x, y, seed + 4) - 0.5) * 0.5,
        s: 0.8 + hash(x, y, seed + 5) * 0.5,
      });
    }
  }
}
const newJob = (cx, cy, key) => ({ cx, cy, key, ly: 0, tiles: new Uint8Array(C * C), nodes: [], byTile: new Map() });
export function chunkStep(cx, cy, until) {
  const key = cy * CHUNKS_PER_ROW + cx;
  if (chunkCache.has(key)) return true;
  let job = chunkJobs.get(key);
  if (!job) { if (chunkJobs.size > 32) chunkJobs.clear(); chunkJobs.set(key, job = newJob(cx, cy, key)); }
  while (job.ly < C) { if (performance.now() > until) return false; chunkRow(job); }
  chunk(cx, cy);
  return true;
}
export function chunk(cx, cy) {
  const key = cy * CHUNKS_PER_ROW + cx;
  let ch = chunkCache.get(key);
  if (ch) return ch;
  const job = chunkJobs.get(key) || newJob(cx, cy, key);
  chunkJobs.delete(key);
  while (job.ly < C) chunkRow(job);
  const { tiles, nodes, byTile } = job;
  for (const nd of plantedByChunk.get(key) || []) {   // 심은 나무 (캐시에서 밀려나도 다시 붙는다)
    putNode(job, (Math.floor(nd.y) % C) * C + (Math.floor(nd.x) % C), nd);
  }
  ch = { cx, cy, tiles, nodes, byTile };
  if (chunkCache.size > 96) chunkCache.delete(chunkCache.keys().next().value);
  chunkCache.set(key, ch);
  return ch;
}

// 🪨 메운 필지 (섬 편입·물 메우기): 땅 정보(pc.fill)를 보고 서버·브라우저가 똑같이 켠다
const filled = new Set();
export let fillVer = 0;   // 메운 땅이 바뀔 때마다 (해안선을 다시 계산)
function dropTiles(i) {
  const o = parcelOrigin(i), key = Math.floor(o.y / C) * CHUNKS_PER_ROW + Math.floor(o.x / C);
  chunkCache.delete(key); chunkJobs.delete(key); parcelInfoCache.delete(i);
}
export function setFilled(i) {
  if (filled.has(i)) return false;
  filled.add(i); dropTiles(i); fillVer++;
  return true;
}
export function resetFilled() { for (const i of filled) dropTiles(i); filled.clear(); fillVer++; }
export function waterTiles(i) {
  const o = parcelOrigin(i);
  let n = 0;
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) if (tileAt(o.x + x, o.y + y) === T.WATER) n++;
  return n;
}
export const sideParcels = (i) => [i - 1, i + 1, i - PARCELS_PER_ROW, i + PARCELS_PER_ROW].filter((j) => j >= 0 && j < PARCELS_PER_ROW * PARCELS_PER_ROW && parcelsAdjacent(i, j));
// 섬 편입 터: 섬의 살 수 있는 땅을 모두 덮는 정사각형 필지들
const squareCache = new Map();
export function islandSquare(il) {
  let r = squareCache.get(il);
  if (r) return r;
  const xs = [], ys = [];
  for (const i of islandParcels(il).land) { xs.push(i % PARCELS_PER_ROW); ys.push(Math.floor(i / PARCELS_PER_ROW)); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const side = Math.max(x1 - x0, y1 - y0) + 1;
  const from = (a, b) => Math.max(0, Math.min(PARCELS_PER_ROW - side, Math.round((a + b + 1 - side) / 2)));
  const sx = from(x0, x1), sy = from(y0, y1);
  r = [];
  for (let y = sy; y < sy + side; y++) for (let x = sx; x < sx + side; x++) r.push(y * PARCELS_PER_ROW + x);
  squareCache.set(il, r);
  return r;
}

export function tileAt(x, y) {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= S || y >= S) return T.WATER;
  const ch = chunk(Math.floor(x / C), Math.floor(y / C));
  return ch.tiles[(y % C) * C + (x % C)];
}

// 물만 못 지나간다 (산은 오를 수 있음)
// 건물은 통과할 수 없다. 건물이 있는 필지 목록을 알려 주는 쪽(서버·브라우저)이 setBlocker로 연결한다.
let blockerMap = null;
export function setBlocker(parcelMap) { blockerMap = parcelMap; }
export function buildingAt(x, y) {
  if (!blockerMap || x < 0 || y < 0 || x >= S || y >= S) return false;
  const i = parcelIndex(x, y);
  const v = blockerMap.get(i);
  if (!v) return false;
  const o = parcelOrigin(i);
  const slot = Math.min(1, Math.floor((x - o.x) / (P / 2))) + 2 * Math.min(1, Math.floor((y - o.y) / (P / 2)));
  let b = v.b[slot];
  if (!b) return false;
  if (b.k === 'wing') {
    const h = blockerMap.get(b.pi), head = h && h.b[0];
    if (!isWalkin(head)) return false;
    const g = walkinGeo(b.pi, 0, head);
    return Math.abs(x - g.cx) <= g.hw && Math.abs(y - g.cy) <= g.hd;
  }
  if (b.k === 'part') {
    // 여러 칸 건물: 머리 칸의 바깥벽 사각형으로 막는다
    const h = v.b[b.ref];
    if (!isWalkin(h)) return false;
    const g = walkinGeo(i, b.ref, h);
    return Math.abs(x - g.cx) <= g.hw && Math.abs(y - g.cy) <= g.hd;
  }
  if (isWalkin(b)) {
    const g = walkinGeo(i, slot, b);
    return Math.abs(x - g.cx) <= g.hw && Math.abs(y - g.cy) <= g.hd;
  }
  if (b.k === 'custom') {
    // 자유 건축: 낮은 곳에 블록이 있는 칸만 막힌다 (문·빈 곳은 지나감)
    const s0 = b.cb ? slot : b.ref, head = v.b[s0];
    if (!head || !head.cb) return false;
    const org = regionOrigin(o, head.cb.sz, s0), c = FREEBUILD.cell;
    return occupancy(head.cb).has(Math.floor((x - org.x) / c) * 32 + Math.floor((y - org.y) / c));
  }
  const c = slotCenter(i, slot), h = WORLD.buildHalf;
  return Math.abs(x - c.x) <= h && Math.abs(y - c.y) <= h;
}
// 그 자리에 건물이 지어져 있나 (자유 건축은 땅 전체) — 풀·나무 장식을 숨길 때 쓴다
export function builtAt(x, y) {
  if (buildingAt(x, y)) return true;
  if (!blockerMap || x < 0 || y < 0 || x >= S || y >= S) return false;
  const i = parcelIndex(x, y), v = blockerMap.get(i);
  if (!v) return false;
  const o = parcelOrigin(i);
  const slot = Math.min(1, Math.floor((x - o.x) / (P / 2))) + 2 * Math.min(1, Math.floor((y - o.y) / (P / 2)));
  const b = v.b[slot];
  return !!(b && b.k === 'custom' && (b.cb ? b.cb.v.length : (v.b[b.ref] && v.b[b.ref].cb && v.b[b.ref].cb.v.length)));
}
// 나무·바위: 베어 없앤 것(gone)과 건물 밑에 깔린 것은 막지 않는다
let nodeGone = () => false;
export function setNodeGone(fn) { nodeGone = fn; }
export function nodeAtTile(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= S || ty >= S) return null;
  const ch = chunk(Math.floor(tx / C), Math.floor(ty / C));
  const k = ch.byTile.get((ty % C) * C + (tx % C));
  return k === undefined ? null : ch.nodes[k];
}
export function nodeBlockAt(x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = nodeAtTile(tx + dx, ty + dy);
    if (!n) continue;
    const r = NODE_BLOCK[n.kind] * n.s;
    if ((x - n.x) ** 2 + (y - n.y) ** 2 < r * r && !nodeGone(n.id) && !builtAt(n.x, n.y)) return n;
  }
  return null;
}
// 공장 기계 칸 (공장 모듈이 연결)
let machineAt = () => false;
export function setMachineAt(fn) { machineAt = fn; }
// 마을의 분수·노점·시계탑·가로등·벤치·화단, 도적 요새의 울타리·천막 (무너진 요새는 안 막음)
let fortDown = () => false;
export function setFortDown(fn) { fortDown = fn; }
export function propAt(x, y) {
  if (townHit(x - CENTER.x, y - CENTER.y)) return true;
  if (Math.hypot(x - CENTER.x - 9.8, y - CENTER.y - 1.7) < 0.98) return true;   // 마차 상인 (shared/travel.js MERCHANT)
  if (!fortList || x < 0 || y < 0 || x >= S || y >= S) return false;
  const i = parcelIndex(x, y);
  for (const f of fortList) if (f.parcel === i) { const c = parcelCenter(i); return fortHit(x - c.x, y - c.y) && !fortDown(f.id); }
  return false;
}
// 막힌 자리면 가장 가까운 걸을 수 있는 자리
export function freeNear(x, y, max = 6) {
  if (walkable(x, y)) return { x, y };
  for (let r = 0.3; r <= max; r += 0.3) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, q = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }; if (walkable(q.x, q.y)) return q; }
  return { x, y };
}
// boat: 배가 있는 사람은 물 위로도 다닌다 (물에는 건물·노드·기계가 없음)
export function walkable(x, y, boat = false) {
  if (tileAt(x, y) === T.WATER) return !!boat && x >= 0.5 && y >= 0.5 && x <= S - 0.5 && y <= S - 0.5;
  return !buildingAt(x, y) && !nodeBlockAt(x, y) && !machineAt(x, y) && !propAt(x, y);
}
function floorOk(x, y, boat) { return boat || tileAt(x, y) !== T.WATER; }
// 이 자리가 섬이면 그 섬 (물 위 포함, 섬 둘레 조금 넓게)
export function islandAt(x, y) {
  for (const il of ISLANDS) if (Math.hypot(x - il.x, y - il.y) < il.r * 1.25) return il;
  return null;
}

export function nodeTile(id) {   // nodeIdAt 의 반대
  const key = Math.floor(id / (C * C)), k = id % (C * C);
  return { x: (key % CHUNKS_PER_ROW) * C + (k % C), y: Math.floor(key / CHUNKS_PER_ROW) * C + Math.floor(k / C) };
}
export function nodeById(id) {
  if (!Number.isInteger(id) || id < 0) return null;
  const key = Math.floor(id / (C * C));
  if (key >= CHUNKS_PER_ROW * CHUNKS_PER_ROW) return null;
  const ch = chunk(key % CHUNKS_PER_ROW, Math.floor(key / CHUNKS_PER_ROW));
  return ch.nodes.find((n) => n.id === id) || null;
}

export function nodeDef(kind) { return NODES[kind]; }

// 직선 이동을 막히는 곳 직전에서 자른다
export function clipMove(fx, fy, tx, ty, boat = false) {
  tx = Math.max(0.5, Math.min(S - 0.5, tx));
  ty = Math.max(0.5, Math.min(S - 0.5, ty));
  const d = Math.hypot(tx - fx, ty - fy);
  if (d < 1e-6) return { x: fx, y: fy };
  const steps = Math.ceil(d / 0.25);
  let lx = fx, ly = fy;
  let inside = !walkable(fx, fy, boat) && floorOk(fx, fy, boat);   // 막힌 곳에서 시작하면(건물이 막 지어진 경우 등) 나올 때까지는 허용
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const x = fx + (tx - fx) * k, y = fy + (ty - fy) * k;
    if (inside) { if (!floorOk(x, y, boat)) return { x: lx, y: ly }; if (walkable(x, y, boat)) inside = false; }
    else if (!walkable(x, y, boat)) return { x: lx, y: ly };
    lx = x; ly = y;
  }
  return { x: tx, y: ty };
}

// 이동 상태 {fx,fy,tx,ty,t0,sp} 에서 시각 t의 위치
export function posAt(mv, t) {
  const d = Math.hypot(mv.tx - mv.fx, mv.ty - mv.fy);
  if (d < 1e-6) return { x: mv.tx, y: mv.ty, moving: false };
  const k = Math.min(1, Math.max(0, ((t - mv.t0) / 1000) * mv.sp / d));
  return { x: mv.fx + (mv.tx - mv.fx) * k, y: mv.fy + (mv.ty - mv.fy) * k, moving: k < 1 };
}

// ---------- 필지 ----------
export function parcelIndex(x, y) {
  return Math.floor(y / P) * PARCELS_PER_ROW + Math.floor(x / P);
}
export function parcelOrigin(i) {
  return { x: (i % PARCELS_PER_ROW) * P, y: Math.floor(i / PARCELS_PER_ROW) * P };
}
export function parcelCenter(i) {
  const o = parcelOrigin(i);
  return { x: o.x + P / 2, y: o.y + P / 2 };
}
export function slotCenter(i, slot) {
  const o = parcelOrigin(i);
  return { x: o.x + (slot % 2) * (P / 2) + P / 4, y: o.y + Math.floor(slot / 2) * (P / 2) + P / 4 };
}

const parcelInfoCache = new Map();
// 공용(숲·광산·마을·물) 여부, 구매 가능 여부
export function parcelInfo(i) {
  let info = parcelInfoCache.get(i);
  if (info) return info;
  const o = parcelOrigin(i);
  const cnt = [0, 0, 0, 0, 0, 0, 0];
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) cnt[tileAt(o.x + x, o.y + y)]++;
  const walk = P * P - cnt[T.WATER] - cnt[T.MOUNT];
  let kind = 'land';
  if (cnt[T.TOWN] > 0) kind = 'town';
  else if (cnt[T.FOREST] >= 16) kind = 'forest';
  else if (cnt[T.ROCKY] + cnt[T.MOUNT] >= 8) kind = 'mine';
  else if (cnt[T.WATER] >= 24 || walk < 44) kind = 'water';
  const c = parcelCenter(i);
  const dc = Math.hypot(c.x - CENTER.x, c.y - CENTER.y) / (S / 2);
  const price = Math.round(LAND.basePrice + LAND.centerBonus * Math.max(0, 1 - dc));
  const res = kind === 'forest' || kind === 'mine';
  info = { kind, buyable: (kind === 'land' || res) && !isFortParcel(i), price: res ? Math.round(price * LAND.resMult) : price, res };
  parcelInfoCache.set(i, info);
  return info;
}

// 섬 하나에 속한 필지 (중심이 섬 안인 것). land = 살 수 있는 땅, rest = 나머지(물가·바다·요새 등)
const islandParcelCache = new Map();
export function islandParcels(il) {
  let r = islandParcelCache.get(il);
  if (r) return r;
  r = { land: [], rest: [] };
  for (let i = 0; i < PARCELS_PER_ROW * PARCELS_PER_ROW; i++) {
    const c = parcelCenter(i);
    if (Math.hypot(c.x - il.x, c.y - il.y) > il.r * 1.6 || islandAt(c.x, c.y) !== il) continue;
    (parcelInfo(i).kind === 'land' && parcelInfo(i).buyable ? r.land : r.rest).push(i);
  }
  islandParcelCache.set(il, r);
  return r;
}

export function parcelsAdjacent(a, b) {
  const ax = a % PARCELS_PER_ROW, ay = Math.floor(a / PARCELS_PER_ROW);
  const bx = b % PARCELS_PER_ROW, by = Math.floor(b / PARCELS_PER_ROW);
  return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
}

// ---------- 도적 요새 (연습용 NPC) ----------
let fortList = null;
export function forts() {
  if (fortList) return fortList;
  fortList = [];
  for (let k = 0; k < NPC.forts; k++) {
    const ang = (k / NPC.forts) * Math.PI * 2 + 0.4;
    const r0 = S * 0.27;
    let found = -1;
    for (let r = r0; r > 40 && found < 0; r -= 6) {
      for (let da = 0; da < 0.6 && found < 0; da += 0.1) {
        const x = CENTER.x + Math.cos(ang + da) * r, y = CENTER.y + Math.sin(ang + da) * r;
        const i = parcelIndex(x, y);
        const o = parcelOrigin(i);
        let ok = true;
        for (let yy = 0; yy < P && ok; yy++) for (let xx = 0; xx < P && ok; xx++) {
          const t = tileAtRaw(o.x + xx, o.y + yy);
          if (t !== T.GRASS && t !== T.SAND) ok = false;
        }
        if (ok) found = i;
      }
    }
    if (found >= 0) fortList.push({ id: 'fort' + k, parcel: found, level: 1 + (k % 3) });
  }
  return fortList;
}
function isFortParcel(i) {
  return forts().some((f) => f.parcel === i);
}

export function spawnPoint(n = 0) {
  const a = (n * 2.39996) % (Math.PI * 2);
  return freeNear(CENTER.x + Math.cos(a) * 4, CENTER.y + 6 + Math.sin(a) * 2);   // 노점 안에서 시작하지 않게
}

export function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

export function initWorld() { forts(); }
