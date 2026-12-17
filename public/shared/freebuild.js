// 자유 건축 공통 규칙 (서버 검증·화면·걷기 충돌이 같은 코드를 쓴다)
// 블록 하나를 정수 하나로: x(5) z(5) y(5) 재료(4) 모양(3) 회전(2)
import { FREEBUILD, WORLD } from './data.js';

export function packBlock(x, z, y, mat, shape, rot) {
  return ((((x * 32 + z) * 32 + y) * 16 + mat) * 8 + shape) * 4 + rot;
}
export function unpackBlock(v) {
  const rot = v % 4; v = Math.floor(v / 4);
  const shape = v % 8; v = Math.floor(v / 8);
  const mat = v % 16; v = Math.floor(v / 16);
  const y = v % 32; v = Math.floor(v / 32);
  const z = v % 32; const x = Math.floor(v / 32);
  return { x, z, y, mat, shape, rot };
}

// 땅 크기 모양별로 쓰는 칸들 (s0 = 왼쪽 위 칸)
export function regionSlots(size, s0) {
  if (size === '1') return [s0];
  if (size === 'h') return s0 === 0 || s0 === 2 ? [s0, s0 + 1] : null;
  if (size === 'v') return s0 === 0 || s0 === 1 ? [s0, s0 + 2] : null;
  if (size === 'all') return s0 === 0 ? [0, 1, 2, 3] : null;
  return null;
}
// 블록 격자 크기 (칸 4타일 = 블록 8개)
export function regionDims(size) {
  const z = FREEBUILD.sizes[size];
  const per = (WORLD.parcel / 2) / FREEBUILD.cell;
  return { W: z.cols * per, D: z.rows * per };
}
// 블록 격자 원점 (월드 좌표)
export function regionOrigin(parcelOriginXY, size, s0) {
  const half = WORLD.parcel / 2;
  return { x: parcelOriginXY.x + (s0 % 2) * half, y: parcelOriginXY.y + Math.floor(s0 / 2) * half };
}

// 블록 목록 검증 → { err } 또는 { blocks, mats: {재료번호: 개수} }
export function checkBlocks(size, list) {
  if (!FREEBUILD.sizes[size]) return { err: '땅 크기가 올바르지 않아요.' };
  if (!Array.isArray(list) || list.length > FREEBUILD.maxBlocks) return { err: `블록은 최대 ${FREEBUILD.maxBlocks}개까지예요.` };
  const { W, D } = regionDims(size);
  const seen = new Set(), out = [], mats = {};
  for (const v of list) {
    if (!Number.isInteger(v) || v < 0) return { err: '블록 정보가 올바르지 않아요.' };
    const b = unpackBlock(v);
    if (b.x >= W || b.z >= D || b.y >= FREEBUILD.maxH) return { err: '땅 밖으로 나간 블록이 있어요.' };
    if (b.mat >= FREEBUILD.mats.length || b.shape >= FREEBUILD.shapes.length) return { err: '없는 재료나 모양이에요.' };
    const key = (b.x * 32 + b.z) * 32 + b.y;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
    mats[b.mat] = (mats[b.mat] || 0) + 1;
  }
  return { blocks: out, mats };
}
// 재료 개수 → 자원 비용
export function costOf(mats) {
  const c = {};
  for (const [m, n] of Object.entries(mats)) for (const [k, v] of Object.entries(FREEBUILD.mats[m].cost)) c[k] = (c[k] || 0) + v * n;
  return c;
}
export function countMats(list) {
  const mats = {};
  for (const v of list || []) { const m = unpackBlock(v).mat; mats[m] = (mats[m] || 0) + 1; }
  return mats;
}

// 걸음을 막는 칸 (낮은 높이에 지나갈 수 없는 블록이 있는 기둥) — 결과는 캐시
const occCache = new WeakMap();
export function occupancy(cb) {
  let o = occCache.get(cb);
  if (o) return o;
  o = new Set();
  for (const v of cb.v || []) {
    const b = unpackBlock(v);
    if (b.y >= FREEBUILD.walkH || FREEBUILD.mats[b.mat].pass) continue;
    o.add(b.x * 32 + b.z);
  }
  occCache.set(cb, o);
  return o;
}
