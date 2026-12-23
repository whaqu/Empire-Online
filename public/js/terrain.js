// 지형 청크: 꼭짓점마다 주변 타일 색을 섞고 부드러운 법선을 써서 타일 경계가 보이지 않게 한다.
// 물은 따로 메시를 만들어 깊이(얕은 청록 → 깊은 파랑)와 물가 거품을 표현한다.
import { WORLD } from '../shared/data.js';
import { tileAt, T, mountAt, islandAt, CHUNKS_PER_ROW, chunkStep } from '../shared/world.js';
import { hex } from './models.js';

const S = WORLD.size, C = WORLD.chunk;
export const WATER_Y = -0.24;
const BASE = { [T.WATER]: -0.85, [T.SAND]: -0.1, [T.GRASS]: 0, [T.FOREST]: 0.04, [T.TOWN]: 0.0, [T.ROCKY]: 0.28, [T.MOUNT]: 1.3 };
const COL = {
  [T.WATER]: hex('#b9a77c'), [T.SAND]: hex('#e2cf98'), [T.GRASS]: hex('#7aac50'), [T.FOREST]: hex('#557f3c'),
  [T.TOWN]: hex('#cfc3a6'), [T.ROCKY]: hex('#a59c84'), [T.MOUNT]: hex('#8e8880'),
};

function h2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileBase(x, y) {
  const t = tileAt(x, y);
  if (t === T.MOUNT) return BASE[t] + Math.min(3.4, (mountAt(x + 0.5, y + 0.5) - 0.665) * 32);
  return BASE[t];
}

const cache = new Map();
export function resetCorners() { cache.clear(); }   // 땅을 메우면 높이·색을 다시
function corner(ix, iy) {
  const k = iy * (S + 1) + ix;
  let v = cache.get(k);
  if (v) return v;
  const ts = [tileAt(ix - 1, iy - 1), tileAt(ix, iy - 1), tileAt(ix - 1, iy), tileAt(ix, iy)];
  let h = (tileBase(ix - 1, iy - 1) + tileBase(ix, iy - 1) + tileBase(ix - 1, iy) + tileBase(ix, iy)) / 4;
  const flat = ts.every((t) => t === T.GRASS) && islandAt(ix, iy);   // 섬 경작지는 울퉁불퉁 없이 평평하게
  const rough = ts.some((t) => t === T.MOUNT) ? 0.35 : ts.some((t) => t === T.ROCKY) ? 0.1 : ts.includes(T.TOWN) || flat ? 0 : 0.04;
  h += (h2(ix, iy) - 0.5) * rough;
  let c = [0, 0, 0];
  for (const t of ts) { const q = COL[t]; c[0] += q[0] / 4; c[1] += q[1] / 4; c[2] += q[2] / 4; }
  const r = (h2(ix * 3 + 1, iy * 7 + 2) - 0.5) * 0.05;
  c = [c[0] + r, c[1] + r, c[2] + r * 0.5];
  // 물속 땅은 어둡게
  if (h < WATER_Y) { const k2 = Math.max(0.55, 1 + (h - WATER_Y) * 0.6); c = [c[0] * k2, c[1] * k2, c[2] * k2]; }
  v = { h, c };
  if (cache.size > 500000) cache.clear();
  cache.set(k, v);
  return v;
}
export function cornerH(ix, iy) { return corner(ix, iy).h; }

export function groundH(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const a = cornerH(ix, iy), b = cornerH(ix + 1, iy), c = cornerH(ix, iy + 1), d = cornerH(ix + 1, iy + 1);
  return Math.max(WATER_Y + 0.02, a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy);
}

function normalAt(ix, iy) {
  const dx = cornerH(ix - 1, iy) - cornerH(ix + 1, iy), dz = cornerH(ix, iy - 1) - cornerH(ix, iy + 1);
  const l = Math.hypot(dx, 2, dz);
  return [dx / l, 2 / l, dz / l];
}

function groundRow(out, cx, cy, ly) {
  let o = ly * C * 60;
  const put = (x, y) => {
    const v = corner(x, y), n = normalAt(x, y);
    out[o++] = x; out[o++] = v.h; out[o++] = y; out[o++] = n[0]; out[o++] = n[1]; out[o++] = n[2];
    out[o++] = v.c[0]; out[o++] = v.c[1]; out[o++] = v.c[2]; out[o++] = 0;
  };
  for (let lx = 0; lx < C; lx++) {
    const x = cx * C + lx, y = cy * C + ly;
    // 위에서 볼 때 반시계 (y 위쪽 법선)
    if ((x + y) & 1) { put(x, y); put(x, y + 1); put(x + 1, y + 1); put(x, y); put(x + 1, y + 1); put(x + 1, y); }
    else { put(x, y); put(x, y + 1); put(x + 1, y); put(x + 1, y); put(x, y + 1); put(x + 1, y + 1); }
  }
}
export function chunkGeometry(cx, cy) {
  const out = new Float32Array(C * C * 60);
  for (let ly = 0; ly < C; ly++) groundRow(out, cx, cy, ly);
  return out;
}

// 물 메시: 물에 닿는 타일만. col.r = 깊이, col.g = 물가 거품
function waterRow(v, cx, cy, ly) {
  const depthAt = (x, y) => Math.max(0, (WATER_Y - cornerH(x, y)) / 0.6);
  const put = (x, y) => {
    const d = depthAt(x, y);
    const foam = Math.max(0, 1 - d * 6);
    v.push(x, WATER_Y, y, 0, 1, 0, d, foam, 0, 0);
  };
  for (let lx = 0; lx < C; lx++) {
    const x = cx * C + lx, y = cy * C + ly;
    const lo = Math.min(cornerH(x, y), cornerH(x + 1, y), cornerH(x, y + 1), cornerH(x + 1, y + 1));
    if (lo >= WATER_Y) continue;
    put(x, y); put(x, y + 1); put(x + 1, y + 1); put(x, y); put(x + 1, y + 1); put(x + 1, y);
  }
}
export function waterGeometry(cx, cy) { const v = []; for (let ly = 0; ly < C; ly++) waterRow(v, cx, cy, ly); return new Float32Array(v); }

export function chunksAround(x, y, r) {
  const out = [];
  const x0 = Math.max(0, Math.floor((x - r) / C)), x1 = Math.min(CHUNKS_PER_ROW - 1, Math.floor((x + r) / C));
  const y0 = Math.max(0, Math.floor((y - r) / C)), y1 = Math.min(CHUNKS_PER_ROW - 1, Math.floor((y + r) / C));
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) out.push([cx, cy]);
  return out;
}

// 바닥 장식 (결정적): [종류, x, y, 회전, 크기]
function decorRow(out, cx, cy, ly, density) {
  for (let lx = 0; lx < C; lx++) {
    const x = cx * C + lx, y = cy * C + ly;
    const t = tileAt(x, y);
    const r = h2(x * 5 + 11, y * 3 + 7);
    if (r > 0.62 * density) continue;
    const jx = x + h2(x, y * 9) , jy = y + h2(x * 9, y);
    const rot = h2(x + 3, y + 5) * 6.28, s = 0.8 + h2(x * 2, y * 2) * 0.5;
    const r2 = h2(x * 7, y * 13);
    if (t === T.GRASS) {
      if (r < 0.42) out.push([r2 < 0.5 ? 'grass0' : 'grass1', jx, jy, rot, s]);
      else if (r < 0.46) out.push(['wild', jx, jy, rot, s]);
      else if (r < 0.335 + 0.16) out.push([['flowerW', 'flowerY', 'flowerR', 'flowerP'][Math.floor(r2 * 4)], jx, jy, rot, s]);
      else if (r < 0.515) out.push(['dandelion', jx, jy, rot, s]);
      else if (r < 0.535) out.push(['clover', jx, jy, rot, s]);
      else if (r < 0.545) out.push([r2 < 0.5 ? 'bush' : 'bush2', jx, jy, rot, s]);
    } else if (t === T.FOREST) {
      if (r < 0.3) out.push(['grassF', jx, jy, rot, s]);
      else if (r < 0.38) out.push(['fern', jx, jy, rot, s]);
      else if (r < 0.43) out.push([r2 < 0.5 ? 'bush2' : 'bush', jx, jy, rot, s * 1.1]);
      else if (r < 0.45) out.push(['mushroom', jx, jy, rot, s]);
    } else if (t === T.ROCKY) {
      if (r < 0.2) out.push(['pebbles', jx, jy, rot, s]);
      else if (r < 0.26) out.push(['grass0', jx, jy, rot, s * 0.8]);
    } else if (t === T.SAND) {
      const nearW = tileAt(x + 1, y) === T.WATER || tileAt(x - 1, y) === T.WATER || tileAt(x, y + 1) === T.WATER || tileAt(x, y - 1) === T.WATER;
      if (nearW && r < 0.3) out.push(['reeds', jx, jy, rot, s]);
      else if (r < 0.06) out.push(['pebbles', jx, jy, rot, s * 0.8]);
    }
  }
}
export function decorations(cx, cy, density = 1) { const out = []; for (let ly = 0; ly < C; ly++) decorRow(out, cx, cy, ly, density); return out; }

// 청크 하나를 여러 프레임에 나눠 만든다: 타일(이웃까지) → 땅 → 물 → 장식. step(마감 시각)이 다 되면 true
export class ChunkJob {
  constructor(cx, cy, density) {
    Object.assign(this, { cx, cy, density, row: 0, ground: new Float32Array(C * C * 60), wv: [], decor: [], water: null });
    this.tiles = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < CHUNKS_PER_ROW && y < CHUNKS_PER_ROW) this.tiles.push([x, y]); }
  }
  step(until) {
    while (this.tiles.length) { if (!chunkStep(...this.tiles[0], until)) return false; this.tiles.shift(); }
    while (this.row < C) {
      if (performance.now() > until) return false;
      groundRow(this.ground, this.cx, this.cy, this.row); waterRow(this.wv, this.cx, this.cy, this.row); decorRow(this.decor, this.cx, this.cy, this.row, this.density);
      this.row++;
    }
    this.water = new Float32Array(this.wv);
    return true;
  }
}
