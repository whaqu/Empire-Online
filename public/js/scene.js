// 장면 구성: 서버 상태 → 인스턴스 목록 → 그림자 패스 + 본 패스
import { NODES, FREEBUILD, WORLD } from '../shared/data.js';
import { unpackBlock, regionOrigin, regionDims } from '../shared/freebuild.js';
import { BLOCK_KEYS } from './blocks.js';
import { isWalkin, walkinGeo } from '../shared/interior.js';
import { coverOf } from '../shared/palace.js';
import { shellGeo, shellChimney, millHub } from './furniture.js';
import { tileAt, T, buildingAt, builtAt, parcelIndex, chunk, posAt, parcelOrigin, slotCenter, parcelCenter, CENTER, CHUNKS_PER_ROW } from '../shared/world.js';
import { buildModels, hex } from './models.js';
import { unclash } from './unclash.js';
import { FORT_ROT } from '../shared/props.js';
import { WATER_Y, ChunkJob, chunksAround, groundH, resetCorners } from './terrain.js';
import { riderSpot } from './trainride.js';
import { S, now, nodeAmount } from './state.js';
import { FxView } from './fxscene.js';
import { boatModels } from './boats.js';
import { TravelView } from './travelview.js';
import { defenseModels } from './defmodels.js';

const GRAY = hex('#9a927f');
const DECOR = ['grass0', 'grass1', 'grassF', 'wild', 'flowerW', 'flowerY', 'flowerR', 'flowerP', 'dandelion', 'clover', 'fern', 'bush', 'bush2', 'pebbles', 'reeds', 'mushroom'];
// 🚜 굴착기로 민 땅: 덤불·자갈·버섯·고사리는 없다 (짧은 풀과 꽃만)
const BULKY = new Set(['bush', 'bush2', 'pebbles', 'mushroom', 'fern', 'wild', 'reeds']);
const bulldozed = (kind, x, y) => BULKY.has(kind) && !!(S.parcels.get(parcelIndex(x, y)) || {}).clr;
const SOFT = ['grass0', 'grass1', 'grassF', 'wild', 'flowerW', 'flowerY', 'flowerR', 'flowerP', 'dandelion', 'clover', 'fern', 'reeds'];
const TREES = ['pine0', 'pine1', 'pine2', 'oak0', 'oak1', 'oak2', 'oak3', 'birch', 'stump'];
const ROCKS = ['rock', 'rockMoss', 'coal', 'ore'];

function hid(id, k) { let h = Math.imul(id ^ Math.imul(k, 0x9e3779b1), 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

// 화면에 보이는 땅 영역(볼록 사각형)을 margin 만큼 넓힌 것. 밖에 있는 물체는 그리지 않는다.
export function viewPoly(cam, margin) {
  if (cam.poly) return cam.poly;   // 1인칭: 보는 방향 부채꼴(사다리꼴)만
  if (cam.box) { const R = cam.box + margin; return [[cam.tx - R, cam.tz - R], [cam.tx + R, cam.tz - R], [cam.tx + R, cam.tz + R], [cam.tx - R, cam.tz + R]]; }
  const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => cam.pick(x, y, 1, 1, cam.ty || 0));
  const cx = pts.reduce((a, p) => a + p.x, 0) / 4, cz = pts.reduce((a, p) => a + p.z, 0) / 4;
  return pts.map((p) => {
    const dx = p.x - cx, dz = p.z - cz, l = Math.hypot(dx, dz) || 1;
    return [p.x + dx / l * margin * 1.42, p.z + dz / l * margin * 1.42];
  });
}
export function inPoly(poly, x, z) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % 4];
    const c = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    if (c !== 0) { const sg = c > 0 ? 1 : -1; if (!sign) sign = sg; else if (sg !== sign) return false; }
  }
  return true;
}

// 1인칭에서 보는 쪽 사다리꼴 (eye 자리에서 yaw 쪽, 거리 R). 조금 돌거나 걷는 동안은 같은 모양을 써서 다시 모으지 않는다
export function setFpPoly(cam, ex, ez, yaw, fov, aspect, R) {
  const fx = Math.sin(yaw), fz = -Math.cos(yaw), sx = -fz, sz = fx;
  const half = Math.atan(Math.tan(fov / 2) * aspect);
  const hw = R * Math.tan(Math.min(1.35, half + 0.3)) + 4, back = 3, nw = 5;
  cam.polyKey = Math.round(yaw / 0.3) + ':' + Math.round(ex / 3) + ':' + Math.round(ez / 3);
  if (cam.polyKey !== cam.lastKey || !cam.polyFix) {
    cam.lastKey = cam.polyKey;
    cam.polyFix = [[ex - fx * back - sx * nw, ez - fz * back - sz * nw], [ex - fx * back + sx * nw, ez - fz * back + sz * nw],
      [ex + fx * R + sx * hw, ez + fz * R + sz * hw], [ex + fx * R - sx * hw, ez + fz * R - sz * hw]];
  }
  cam.poly = cam.polyFix;
}

// 지형을 따라 붙는 띠 (선택 표시·땅 경계). segs: [x0,z0,x1,z1,color]
function stripGeo(segs, w, lift) {
  const v = [];
  const P = (x, z) => [x, groundH(x, z) + lift, z];
  for (const [x0, z0, x1, z1, c] of segs) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.5));
    const nx = -(z1 - z0) / L * w / 2, nz = (x1 - x0) / L * w / 2;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      const ax = x0 + (x1 - x0) * a, az = z0 + (z1 - z0) * a, bx = x0 + (x1 - x0) * b, bz = z0 + (z1 - z0) * b;
      const A = P(ax - nx, az - nz), B2 = P(ax + nx, az + nz), C2 = P(bx + nx, bz + nz), D = P(bx - nx, bz - nz);
      for (const q of [A, B2, C2, A, C2, D]) v.push(q[0], q[1], q[2], 0, 1, 0, c[0], c[1], c[2], 0);
    }
  }
  return new Float32Array(v);
}
const square = (x, z, size, col, inset = 0) => {
  const a = x + inset, b = z + inset, e = x + size - inset, f = z + size - inset;
  return [[a, b, e, b, col], [e, b, e, f, col], [e, f, a, f, col], [a, f, a, b, col]];
};

// 자유 건축 블록을 인스턴스로 (재료 색, 기와는 나라 색)
export function addBlocks(r, m, i, s0, cb, team, baseY) {
  const org = regionOrigin(parcelOrigin(i), cb.sz, s0), c = FREEBUILD.cell, dims = regionDims(cb.sz);
  const y0 = baseY !== undefined ? baseY : groundH(org.x + dims.W * c / 2, org.y + dims.D * c / 2) - 0.02;
  for (const v of cb.v) {
    const b = unpackBlock(v), mt = FREEBUILD.mats[b.mat];
    const col = mt.team ? team : matColor(b.mat);
    r.add(m[(mt.glass ? 'blkg' : 'blk') + b.shape], org.x + (b.x + 0.5) * c, y0 + b.y * c, org.y + (b.z + 0.5) * c, b.rot * Math.PI / 2, col[0], col[1], col[2], c);
  }
  return y0;
}
const matCols = [];
export const ROOF = hex('#9a4b35');   // 개인 땅 자유 건축의 기와 색
export function matColor(k) { return matCols[k] || (matCols[k] = hex(FREEBUILD.mats[k].col || '#888888')); }

// 걸어 들어가는 건물의 1층 바닥 높이 (네 모서리 중 가장 높은 땅 위)
export function walkinFloorY(g) {
  let y = -1e9;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) y = Math.max(y, groundH(g.cx + sx * g.hw, g.cy + sz * g.hd));
  return y + 0.06;
}

export class Scene {
  constructor(r) {
    this.r = r;
    const M = Object.assign(buildModels(), defenseModels(), boatModels());
    this.M = M; this.ghostMesh = new Map();   // 건설 미리보기용
    this.blockGeo = Object.fromEntries(BLOCK_KEYS.map((k) => [k, M[k]]));
    this.m = {};
    // 걸어 들어가는 건물의 옛 통짜 모델은 이제 안 그림 → GPU에 올리지 않는다 (로딩·메모리 절약)
    const unused = /^(capital|house|warehouse|sawmill|smelter|workshop|barracks|shop|tavern|tower)\d$/;
    for (const [k, geo] of Object.entries(M)) if (!unused.test(k)) this.m[k] = r.mesh(unclash(geo, 0.003), 16);   // 겹친 면을 떼어 깜빡임을 막는다
    // 흔들리는(캐는 중) 노드용 별도 메시
    this.dm = {};
    for (const k of [...TREES, ...ROCKS]) this.dm[k] = r.mesh(M[k], 4);
    this.fx = new FxView(r);   // 공장 기계
    this.travel = new TravelView(r);   // 말·항구·배
    this.chunks = new Map(); this.jobs = new Map();
    this.visKey = '';
    this.nodeVer = -1;
    this.parcelVer = -1;
    this.lastBuild = 0;
    this.nodeList = [];
    this.decorDensity = 1;
    this.balance = false;   // 밸런스 모드: 해상도·모델은 그대로, 그리기만 아낌
    this.frame = 0;
    this.stats = { inst: 0 };
    this.particles = [];
    this.hits = new Map();       // 노드 id -> 흔들림 세기
    this.active = new Set();     // 지금 누가 캐고 있는 노드
    this.prevStump = new Map();
    this.selKey = '';
    this.selMesh = null;
    this.borderMesh = null;
    this.questTarget = null;
    this.onHit = null; this.onFall = null;
    this.selected = null;
    this.marker = null;
    r.begin(this.m.town); r.add(this.m.town, CENTER.x, 0.0, CENTER.y, 0, 1, 1, 1, 1); r.upload(this.m.town);
    this.buildingKeys = Object.keys(this.m).filter((k) => /^(capital|house|warehouse|sawmill|smelter|workshop|barracks|shop|tavern|wall|cannon|guard)\d$/.test(k));
    this.shells = new Map();   // 걸어 들어가는 건물 바깥 모양 (종류·크기·층·단계별 메시)
    this.moving = ['person', 'personTool', 'soldier', 'boat', 'flag'];   // 움직이는 그림자
    this.casters = [...TREES, ...ROCKS, ...this.buildingKeys, ...BLOCK_KEYS, 'site', 'fort', 'ruin', 'town', 'person', 'personTool', 'soldier', 'boat', 'flag', 'bush', 'bush2', 'post'];
  }

  setBalance(on) {
    this.balance = !!on; this.visKey = ''; this.stillKey = '';
    this.r.setLite(this.balance);
    if (typeof document !== 'undefined') document.body.classList.toggle('lite', this.balance);   // 화면 뒤 흐림 효과 끄기 (style.css)
  }

  colorOf(nid) { const n = S.nations.get(nid); return n ? hex(n.color) : GRAY; }

  updateChunks(cam) {
    // 조금 멀리까지 미리 준비한다. 한 번에 만들면 걷다가 화면이 멈칫하므로, 한 프레임에 조금씩 나눠 만든다
    const want = chunksAround(cam.tx, cam.tz, cam.fogR + 22);
    const near = new Set(chunksAround(cam.tx, cam.tz, cam.fogR).map(([x, y]) => y * CHUNKS_PER_ROW + x));
    const t0 = performance.now();
    let built = 0;
    if (S.dirtyTiles.length) {   // 메운 땅: 그 둘레 청크를 다시 만든다
      resetCorners(); this.jobs.clear();
      for (const i of S.dirtyTiles.splice(0)) {
        const o = parcelOrigin(i), x = Math.floor(o.x / WORLD.chunk), y = Math.floor(o.y / WORLD.chunk);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const k = (y + dy) * CHUNKS_PER_ROW + x + dx, ch = this.chunks.get(k);
          if (ch) { this.r.free(ch.ground); if (ch.water) this.r.free(ch.water); this.chunks.delete(k); }
        }
      }
    }
    want.sort((a, b) => (near.has(b[1] * CHUNKS_PER_ROW + b[0]) ? 1 : 0) - (near.has(a[1] * CHUNKS_PER_ROW + a[0]) ? 1 : 0));
    for (const [cx, cy] of want) {
      const k = cy * CHUNKS_PER_ROW + cx;
      if (this.chunks.has(k)) continue;
      if (built) break;
      const job = this.jobs.get(k) || new ChunkJob(cx, cy, this.decorDensity);
      this.jobs.set(k, job);
      // 이미 보여야 하는 곳이면 바로 끝내고, 아니면 이번 프레임에 2밀리초만
      if (!job.step(near.has(k) ? Infinity : t0 + 2)) break;
      this.jobs.delete(k); built++;
      const ground = this.r.mesh(job.ground, 1); this.r.single(ground);
      const wg = job.water;
      let water = null;
      if (wg.length) { water = this.r.mesh(wg, 1); this.r.single(water); }
      this.chunks.set(k, { ground, water, decor: job.decor, cx, cy });
    }
    const keep = new Set(want.map(([x, y]) => y * CHUNKS_PER_ROW + x));
    for (const [k, ch] of this.chunks) {
      if (this.jobs.size > 12) this.jobs.clear();
      if (!keep.has(k) && this.chunks.size > keep.size + 4) {
        this.r.free(ch.ground); if (ch.water) this.r.free(ch.water);
        this.chunks.delete(k);
      }
    }
    const step = this.balance ? 2 : 4;
    const cell = Math.floor(cam.tx / step) + '_' + Math.floor(cam.tz / step) + '_' + Math.round(cam.zoom * 2);
    const key = [...keep].filter((k) => this.chunks.has(k)).join(',') + '|' + cell + '|' + S.parcelVer + '|' + S.plantVer + '|' + (cam.polyKey || '');
    // 키 큰 나무·건물이 화면 가장자리에서 잘리지 않게 여유를 둔다
    const vp = viewPoly(cam, (this.balance ? 3 : 6) + step);
    this.view = vp;
    if (key !== this.visKey) {
      this.visKey = key;
      this.nodeList = [];
      const r = this.r, m = this.m;
      for (const d of DECOR) r.begin(m[d]);
      for (const k of keep) {
        const ch = this.chunks.get(k);
        if (!ch) continue;
        for (const n of chunk(ch.cx, ch.cy).nodes) if (inPoly(vp, n.x, n.y) && !buildingAt(n.x, n.y) && !(S.nodes.get(n.id) || {}).g) this.nodeList.push(n);
        // 건물 안(바닥·벽)으로 풀·나무가 뚫고 나오지 않게
        // 1인칭: 풀·꽃은 가까운 것만 (멀리 있는 건 안개 속이라 안 보임)
        const dR = cam.decorR ? cam.decorR * cam.decorR : 0;
        for (const [kind, x, y, rot, s] of ch.decor) if ((!dR || (x - cam.tx) ** 2 + (y - cam.tz) ** 2 < dR) && inPoly(vp, x, y) && !builtAt(x, y) && !bulldozed(kind, x, y)) r.add(m[kind], x, groundH(x, y) - 0.02, y, rot, 1, 1, 1, s);
      }
      for (const d of DECOR) r.upload(m[d]);
      this.nodeVer = -1;
    }
  }

  nodeLook(n) {
    const y = groundH(n.x, n.y);
    const rot = hid(n.id, 1) * 6.28;
    const amt = S.nodes.has(n.id) ? nodeAmount(n.id) : NODES[n.kind].max;
    const frac = amt / NODES[n.kind].max;
    if (n.kind === 'tree') {
      if (amt < 3) return ['stump', y, rot, n.s, true];
      const h = hid(n.id, 2);
      const key = h < 0.5 ? 'pine' + Math.floor(hid(n.id, 3) * 3) : h < 0.85 ? 'oak' + Math.floor(hid(n.id, 4) * 4) : 'birch';
      return [key, y - 0.03, rot, n.s * (0.6 + 0.4 * Math.min(1, frac + 0.2)), false];
    }
    const key = n.kind === 'rock' ? (hid(n.id, 5) < 0.3 ? 'rockMoss' : 'rock') : n.kind;
    return [key, y - 0.04, rot, n.s * (0.6 + 0.45 * Math.max(0.3, frac)), false];
  }

  buildNodes(t) {
    const actKey = [...this.active].join(',');
    if (this.nodeVer === S.nodeVer && this.actKey === actKey && t - (this.lastNodes || 0) < 2000) return;
    this.nodeVer = S.nodeVer; this.lastNodes = t; this.actKey = actKey;
    const r = this.r, m = this.m;
    for (const k of [...TREES, ...ROCKS]) r.begin(m[k]);
    for (const n of this.nodeList) {
      const [key, y, rot, sc, stump] = this.nodeLook(n);
      // 방금 나무가 다 베였으면 쓰러지는 연출
      if (n.kind === 'tree') {
        const was = this.prevStump.get(n.id);
        if (stump && was === false) { this.burst(n.x, y + 1.3, n.y, 'leaf', 26, 2.4); if (this.onFall) this.onFall(n); }
        this.prevStump.set(n.id, stump);
      }
      if (this.active.has(n.id)) continue;
      r.add(m[key], n.x, y, n.y, rot, 1, 1, 1, sc);
    }
    for (const k of [...TREES, ...ROCKS]) r.upload(m[k]);
  }

  // 파편 튀기기
  burst(x, y, z, kind, n = 8, sp = 1.6) {
    const pal = {
      wood: [[0.79, 0.6, 0.39], [0.55, 0.37, 0.22], [0.9, 0.75, 0.5]],
      leaf: [[0.36, 0.6, 0.24], [0.5, 0.72, 0.3], [0.62, 0.78, 0.35]],
      stone: [[0.62, 0.6, 0.56], [0.78, 0.75, 0.7], [0.5, 0.48, 0.45]],
      coal: [[0.15, 0.15, 0.15], [0.3, 0.3, 0.3], [0.08, 0.08, 0.08]],
      ore: [[0.77, 0.39, 0.17], [0.9, 0.7, 0.26], [0.6, 0.35, 0.2]],
      gold: [[1, 0.85, 0.3], [1, 0.95, 0.6], [0.95, 0.7, 0.15]],
    }[kind] || [[1, 1, 1]];
    for (let i = 0; i < n; i++) {
      if (this.particles.length > 400) this.particles.shift();
      const a = Math.random() * 6.28, v = sp * (0.4 + Math.random() * 0.8);
      this.particles.push({ x, y, z, vx: Math.cos(a) * v, vy: 1.5 + Math.random() * 2.2 * (sp / 1.6), vz: Math.sin(a) * v, life: 1, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, c: pal[i % pal.length], leaf: kind === 'leaf', s: 0.7 + Math.random() * 0.7 });
    }
  }

  buildParcels(t) {
    if (this.parcelVer === S.parcelVer && this.parcelView === this.visKey && t - this.lastBuild < 1000) return;
    this.parcelVer = S.parcelVer; this.lastBuild = t; this.parcelView = this.visKey;
    const vp = this.view;
    const r = this.r, m = this.m;
    for (const k of this.buildingKeys) r.begin(m[k]);
    for (const k of BLOCK_KEYS) r.begin(m[k]);
    for (const sm of this.shells.values()) r.begin(sm);
    for (const k of ['post', 'site', 'fort', 'ruin']) r.begin(m[k]);
    const borders = [];
    this.emitters = [];
    const tn = now();
    // 큰 궁전 안에서는 그 밑을 지나는 땅 경계선·말뚝을 그리지 않는다
    const hv = S.inside && S.parcels.get(S.inside.i), hb = hv && hv.b[S.inside.s];
    const inPalace = hb && hb.k === 'capital' && hb.x ? new Set(coverOf(S.inside.i, hb.x.sz)) : null;
    for (const [i, v] of S.parcels) {
      const o = parcelOrigin(i);
      if (vp && !inPoly(vp, o.x + 4, o.y + 4) && !v.b.some((b) => b && b.k === 'capital')) continue;   // 큰 궁전은 머리 필지가 화면 밖이어도 그린다
      const col = v.o.startsWith('n:') ? this.colorOf(v.o.slice(2)) : hex('#f4f1ea');
      if (!inPalace || !inPalace.has(i)) {
      borders.push(...square(o.x, o.y, 8, col, 0.12));
      for (const [px, pz] of [[o.x + 0.15, o.y + 0.15], [o.x + 7.85, o.y + 0.15], [o.x + 7.85, o.y + 7.85], [o.x + 0.15, o.y + 7.85]]) r.add(m.post, px, groundH(px, pz) - 0.05, pz, 0, col[0], col[1], col[2], 1);
      }
      v.b.forEach((b, s) => {
        if (!b) return;
        const c = slotCenter(i, s);
        const y = groundH(c.x, c.y) - 0.02;
        if (b.done > tn) { r.add(m.site, c.x, y, c.y, 0, col[0], col[1], col[2], 1); return; }
        if (b.k === 'custom') { if (b.cb) addBlocks(r, m, i, s, b.cb, v.o.startsWith('n:') ? col : ROOF); return; }
        if (b.k === 'part' || b.k === 'wing') return;
        if (isWalkin(b)) {
          const g = walkinGeo(i, s, b), gy = walkinFloorY(g);
          if (b.done > tn) { r.add(m.site, g.cx, gy - 0.05, g.cy, 0, col[0], col[1], col[2], 1.4); return; }
          if (S.inside && S.inside.i === i && S.inside.s === s) return;   // 내가 들어간 건물은 바깥벽을 그리지 않는다
          const key = `${b.k}|${b.x.sz}|${b.x.fl || 1}|${Math.min(3, b.lv)}`;
          let sm = this.shells.get(key);
          if (!sm) { sm = r.mesh(shellGeo(b.k, b.x, b.lv), 4); this.shells.set(key, sm); r.begin(sm); }
          const tc = v.o.startsWith('n:') ? col : ROOF;
          if (b.k === 'mill') r.add(sm, g.cx, gy, g.cy, 0, tc[0], tc[1], tc[2], g.K, b.done <= now() ? 0.9 : 0, millHub(b.x), 0);
          else r.add(sm, g.cx, gy, g.cy, 0, tc[0], tc[1], tc[2], g.K);
          const ch = shellChimney(b.k, b.x);
          if (ch) this.emitters.push([g.cx + ch.x * g.K, gy + ch.y * g.K, g.cy + ch.z * g.K, ch.big ? 1.2 : 0.6, ch.big ? 0.5 : 0.75]);
          return;
        }
        const key = b.k + Math.min(3, b.lv);
        if (m[key]) r.add(m[key], c.x, y, c.y, 0, col[0], col[1], col[2], 1);
        if (b.k === 'smelter') this.emitters.push([c.x - 1.1, y + 3.1 + b.lv * 0.35, c.y - 0.7, 1.2, 0.5]);
        if (b.k === 'house') this.emitters.push(b.lv === 1 ? [c.x + 0.55, y + 2.25, c.y - 0.35, 0.5, 0.75] : b.lv === 2 ? [c.x - 0.75, y + 3.05, c.y - 0.4, 0.5, 0.75] : [c.x - 1.0, y + 3.4, c.y - 0.5, 0.5, 0.75]);
        if (b.k === 'workshop') this.emitters.push([c.x + 1.2, y + 2.8 + b.lv * 0.3, c.y - 0.6, 0.7, 0.6]);
        if (b.k === 'sawmill') this.emitters.push([c.x - 1.1, y + 2.35 + b.lv * 0.2, c.y - 0.65, 0.6, 0.6]);
      });
    }
    for (const f of S.forts) {
      const c = parcelCenter(f.parcel);
      if (vp && !inPoly(vp, c.x, c.y)) continue;
      const y = groundH(c.x, c.y);
      if (f.down > tn) r.add(m.ruin, c.x, y, c.y, 0, 1, 1, 1, 1);
      else { r.add(m.fort, c.x, y, c.y, FORT_ROT, 1, 1, 1, 1); this.emitters.push([c.x - 0.2, y + 0.7, c.y - 0.2, 0.4, 0.5]); }
    }
    for (const k of this.buildingKeys) r.upload(m[k]);
    for (const k of BLOCK_KEYS) r.upload(m[k]);
    for (const sm of this.shells.values()) r.upload(sm);
    for (const k of ['post', 'site', 'fort', 'ruin']) r.upload(m[k]);
    if (this.borderMesh) { r.free(this.borderMesh); this.borderMesh = null; }
    if (borders.length) { this.borderMesh = r.mesh(stripGeo(borders, 0.14, 0.05), 1); r.single(this.borderMesh); }
  }

  dynamic(t, dt) {
    const r = this.r, m = this.m;
    const tn = now();
    for (const k of ['person', 'personTool', 'soldier', 'flag', 'shadow', 'smoke', 'slot', 'marker', 'chip', 'leaf', 'arrow', 'boat']) r.begin(m[k]);
    const nowActive = new Set();
    for (const k in this.dm) r.begin(this.dm[k]);
    this.travel.begin(t, (x, z) => !this.view || inPoly(this.view, x, z), (id) => this.colorOf(id));
    for (const p of S.players.values()) {
      if (!p.mv) continue;
      const pos = (p.id === S.you && S.self) || posAt(p.mv, tn);
      if (p.sx === undefined) { p.sx = pos.x; p.sy = pos.y; p.walk = 0; p.amp = 0; }
      // 내 캐릭터는 늦게 따라가지 않고 그 자리에 (서버가 되돌린 작은 차이만 부드럽게)
      const k = p.id === S.you && Math.hypot(pos.x - p.sx, pos.y - p.sy) < 0.35 ? 1 : Math.min(1, dt * 12);
      const ox = p.sx, oy = p.sy;
      p.sx += (pos.x - p.sx) * k; p.sy += (pos.y - p.sy) * k;
      p.walk += Math.hypot(p.sx - ox, p.sy - oy) * 3.4;
      p.amp += ((pos.moving ? 0.65 : 0) - p.amp) * Math.min(1, dt * 10);
      const dx = p.mv.tx - p.mv.fx, dy = p.mv.ty - p.mv.fy;
      let target = p.rot || 0;
      if (pos.moving && (dx || dy)) target = Math.atan2(dx, dy);
      if (p.g != null) {
        const nd = this.nodeList.find((n) => n.id === p.g);
        if (nd) target = Math.atan2(nd.x - p.sx, nd.y - p.sy);
      }
      let dr = target - (p.rot || 0);
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      p.rot = (p.rot || 0) + dr * Math.min(1, dt * 12);
      p.wy = groundH(p.sx, p.sy);
      if (p.in) continue;   // 건물 안에 있는 사람은 밖에서 보이지 않는다
      if (p.tr) {   // 객차 안: 서 있거나 의자에 앉아 있다 (1인칭인 내 몸만 안 그림)
        const at = riderSpot(p);
        if (at) {
          const car = at.car, c = p.n ? this.colorOf(p.n) : hex('#8f7f62'), base = groundH(car.x, car.y) + 0.06;
          p.sx = at.x; p.sy = at.y; p.wy = base + (at.sit ? 0.16 : 0.3);
          if (!(this.hideMe && p.id === S.you)) r.add(m.person, p.sx, p.wy, p.sy, at.rot, c[0], c[1], c[2], 0.78, 0, 0, at.sit ? 2 : 0);
          continue;
        }
      }
      if (this.view && !inPoly(this.view, p.sx, p.sy)) continue;
      const col = p.n ? this.colorOf(p.n) : hex('#8f7f62');
      // 물 위 = 배를 탄 사람: 배가 물결에 흔들리고, 사람은 앉아 있다 (1인칭이어도 내 배는 보인다)
      if (tileAt(p.sx, p.sy) === T.WATER) {
        const bob = Math.sin(t * 2.1 + (p.sx + p.sy) * 0.3) * 0.04;
        const big = this.travel.ship(p, col, bob);   // 페리·크루즈면 갑판에, 아니면 돛배에
        const py = WATER_Y + (big ? 0.26 : 0.02) + bob;
        if (!big) r.add(m.boat, p.sx, WATER_Y - 0.08 + bob, p.sy, p.rot, col[0], col[1], col[2], 1);
        if (!(this.hideMe && p.id === S.you)) r.add(m.person, p.sx, py, p.sy, p.rot, col[0], col[1], col[2], 0.82, 0, 0, 0);
        p.wy = py;
        continue;
      }
      if (this.hideMe && p.id === S.you) continue;   // 1인칭일 때 내 몸은 안 그림
      let y = p.wy;
      if (p.rk) { y = this.travel.rider(p, y, col, t); p.wy = y; if (p.g == null) { r.add(m.person, p.sx, y - 0.14, p.sy, p.rot, col[0], col[1], col[2], 0.9, 0, 0, 0); continue; } }
      if (p.g != null) {
        nowActive.add(p.g);
        r.add(m.personTool, p.sx, y, p.sy, p.rot, col[0], col[1], col[2], 0.95, t * 7, 1, 1);
        // 도끼가 내려찍는 순간 = 한 번 캐기
        const hi = Math.floor((t * 7 - Math.PI - 0.3) / (Math.PI * 2));
        if (p.hitIdx !== undefined && hi > p.hitIdx) {
          const nd = this.nodeList.find((n) => n.id === p.g);
          if (nd) {
            this.hits.set(nd.id, 1);
            const kind = nd.kind === 'tree' ? 'wood' : nd.kind === 'rock' ? 'stone' : nd.kind;
            const hx = (p.sx + nd.x) / 2, hz = (p.sy + nd.y) / 2;
            this.burst(hx, groundH(hx, hz) + 0.6, hz, kind, 7, 1.4);
            if (nd.kind === 'tree') this.burst(nd.x, groundH(nd.x, nd.y) + 1.6, nd.y, 'leaf', 3, 0.8);
            if (this.onHit) this.onHit(p, nd);
          }
        }
        p.hitIdx = hi;
      } else {
        p.hitIdx = undefined;
        r.add(m.person, p.sx, y + Math.abs(Math.sin(p.walk)) * 0.04 * p.amp, p.sy, p.rot, col[0], col[1], col[2], 0.95, p.walk, p.amp, 0);
      }
      r.add(m.shadow, p.sx, y, p.sy, 0, 0, 0, 0, 0.32);
      p.wy = y;
    }
    for (const mr of S.marches.values()) {
      const k = Math.max(0, Math.min(1, (tn - mr.dep) / (mr.arr - mr.dep)));
      const x = mr.x0 + (mr.x1 - mr.x0) * k, z = mr.y0 + (mr.y1 - mr.y0) * k;
      if (this.view && !inPoly(this.view, x, z)) continue;
      const rot = Math.atan2(mr.x1 - mr.x0, mr.y1 - mr.y0);
      const col = this.colorOf(mr.from);
      const n = Math.min(12, Math.max(3, Math.ceil(mr.size / 5)));
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / 3), cl = (i % 3) - 1;
        const ox = Math.cos(rot) * cl * 0.55 - Math.sin(rot) * row * 0.65;
        const oz = -Math.sin(rot) * cl * 0.55 - Math.cos(rot) * row * 0.65;
        const sx = x + ox, sz = z + oz;
        r.add(m.soldier, sx, groundH(sx, sz), sz, rot, col[0], col[1], col[2], 0.85, t * 8 + row * 0.6, 0.55, 0);
      }
      const fx = x + Math.sin(rot) * 0.8, fz = z + Math.cos(rot) * 0.8;
      r.add(m.flag, fx, groundH(fx, fz), fz, rot - Math.PI / 2, col[0], col[1], col[2], 0.9);
    }
    // 필드 군대: 병사 대형 + 깃발 (병사 수만큼, 최대 16명)
    for (const a of S.armies.values()) {
      const pos = posAt(a.mv, tn);
      if (a.sx === undefined) { a.sx = pos.x; a.sy = pos.y; }
      a.sx += (pos.x - a.sx) * Math.min(1, dt * 8); a.sy += (pos.y - a.sy) * Math.min(1, dt * 8);
      const x = a.sx, z = a.sy;
      if (this.view && !inPoly(this.view, x, z)) continue;
      const rot = pos.moving ? Math.atan2(a.mv.tx - a.mv.fx, a.mv.ty - a.mv.fy) : (a.rot || 0);
      a.rot = rot;
      const col = this.colorOf(a.n), size = Object.values(a.u).reduce((s, v) => s + (v || 0), 0);
      const n = Math.min(16, Math.max(1, Math.ceil(size / 3)));
      const fight = S.shots.some((s) => performance.now() - s.at < 1500 && Math.hypot(s.x1 - x, s.y1 - z) < 3);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / 4), cl = (i % 4) - 1.5;
        const ox = Math.cos(rot) * cl * 0.5 - Math.sin(rot) * row * 0.6;
        const oz = -Math.sin(rot) * cl * 0.5 - Math.cos(rot) * row * 0.6;
        const sx = x + ox, sz = z + oz;
        if (tileAt(sx, sz) === T.WATER) {   // ⚓ 바다 위 해군: 돛배에 탄 병사
          if (i % 2) continue;   // 배 한 척에 둘
          const bob = Math.sin(t * 2.1 + i) * 0.04;
          r.add(m.boat, sx, WATER_Y - 0.08 + bob, sz, rot, col[0], col[1], col[2], 1.1);
          r.add(m.soldier, sx, WATER_Y + 0.02 + bob, sz, rot, col[0], col[1], col[2], 0.8, 0, 0, fight ? 1 : 0);
          continue;
        }
        r.add(m.soldier, sx, groundH(sx, sz), sz, rot + (fight ? Math.sin(t * 9 + i) * 0.3 : 0), col[0], col[1], col[2], 0.85, t * (pos.moving ? 8 : fight ? 14 : 0) + row * 0.6, pos.moving || fight ? 0.55 : 0, fight ? 1 : 0);
        r.add(m.shadow, sx, groundH(sx, sz), sz, 0, 0, 0, 0, 0.28);
      }
      const fx = x + Math.sin(rot) * 0.9, fz = z + Math.cos(rot) * 0.9;
      r.add(m.flag, fx, groundH(fx, fz), fz, rot - Math.PI / 2, col[0], col[1], col[2], 1.1);
    }
    // 포탄·화살: 날아가는 동안 그리고, 떨어지면 폭발
    const pn = performance.now();
    for (const s of S.shots) {
      const dur = s.k === 'guard' ? 450 : 900, k = (pn - s.at) / dur;
      if (k > 1) { if (!s.boom) { s.boom = 1; this.burst(s.x1, groundH(s.x1, s.y1) + 0.4, s.y1, s.k === 'guard' ? 'stone' : 'coal', s.k === 'cannon' ? 26 : 10, s.k === 'cannon' ? 3 : 1.6); } continue; }
      const x = s.x0 + (s.x1 - s.x0) * k, z = s.y0 + (s.y1 - s.y0) * k;
      const y = groundH(x, z) + 1.5 + Math.sin(k * Math.PI) * (s.k === 'guard' ? 1.2 : 3.5);
      r.add(s.k === 'guard' ? m.arrow : m.chip, x, y, z, Math.atan2(s.x1 - s.x0, s.y1 - s.y0), 0.15, 0.15, 0.15, s.k === 'cannon' ? 2.4 : 1.4);
    }
    for (const [x, y, z, s, a] of [...(this.emitters || []), ...(this.fx.smoke || [])]) {
      for (let i = 0; i < 6; i++) {
        const ph = (t * 0.28 * (0.8 + a * 0.4) + i / 6 + x * 0.13) % 1;
        r.add(m.smoke, x + Math.sin(ph * 4 + i) * 0.15 + ph * 0.7, y + ph * 2.6, z - ph * 0.35, ph * 3, 1, 1, 1, s * (0.35 + ph * 1.3));
      }
    }
    // 캐고 있는 노드: 맞을 때마다 흔들림
    if ([...nowActive].join(',') !== [...this.active].join(',')) this.active = nowActive;
    for (const id of this.active) {
      const n = this.nodeList.find((x) => x.id === id);
      if (!n) continue;
      const [key, y, rot, sc] = this.nodeLook(n);
      const h = this.hits.get(id) || 0;
      r.add(this.dm[key], n.x, y, n.y, rot, 1, 1, 1, sc * (1 - h * 0.04), 0, 0, 0, h);
      this.hits.set(id, h * Math.exp(-dt * 7));
    }
    // 파편
    for (const q of this.particles) {
      q.vy -= 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.vr * dt;
      if (q.leaf) { q.vx *= 1 - dt * 2; q.vz *= 1 - dt * 2; q.vy = Math.max(q.vy, -0.8); q.x += Math.sin(t * 4 + q.rot) * dt * 0.6; }
      const gy = groundH(q.x, q.z);
      if (q.y < gy) { q.y = gy; q.vy *= -0.3; q.vx *= 0.5; q.vz *= 0.5; }
      q.life -= dt * (q.leaf ? 0.45 : 0.8);
      if (q.life > 0) r.add(q.leaf ? m.leaf : m.chip, q.x, q.y, q.z, q.rot, q.c[0], q.c[1], q.c[2], q.s * Math.min(1, q.life * 3));
    }
    this.particles = this.particles.filter((q) => q.life > 0);
    // 퀘스트 목표 화살표
    if (this.questTarget) {
      const { x, y } = this.questTarget;
      const gy = groundH(x, y);
      r.add(m.arrow, x, gy + 2.6 + Math.abs(Math.sin(t * 3.2)) * 0.5, y, t * 1.5, 1, 0.82, 0.25, 1);
    }
    // 선택 표시 (지형을 따라감)
    const sk = (this.selected ? this.selected.parcel + '_' + this.selected.slot + '_' + this.visKey : '') + (this.excList ? 'x' + this.excList.join() : '');
    if (sk !== this.selKey) {
      this.selKey = sk;
      if (this.selMesh) { r.free(this.selMesh); this.selMesh = null; }
      if (this.selected || this.excList) {
        const segs = [];
        if (this.selected) {
          const { parcel, slot } = this.selected;
          const o = parcelOrigin(parcel);
          segs.push(...square(o.x, o.y, 8, [1, 1, 1], 0.05));
          if (slot != null) { const c = slotCenter(parcel, slot); segs.push(...square(c.x - 1.85, c.y - 1.85, 3.7, [1, 0.85, 0.35])); }
        }
        for (const i of this.excList || []) { const o = parcelOrigin(i); segs.push(...square(o.x + 0.2, o.y + 0.2, 7.6, [1, 0.25, 0.2], 0.08)); }   // 🚜 치울 땅
        this.selMesh = r.mesh(stripGeo(segs, 0.16, 0.09), 1); r.single(this.selMesh);
      }
    }
    if (this.marker && t - this.marker.t < 0.8) {
      const a = (t - this.marker.t) / 0.8;
      r.add(m.marker, this.marker.x, groundH(this.marker.x, this.marker.y) + 0.6 + Math.sin(a * Math.PI) * 0.3, this.marker.y, t * 3, 1, 1, 1, 1 - a * 0.5);
    }
    for (const k of ['person', 'personTool', 'soldier', 'flag', 'shadow', 'smoke', 'slot', 'marker', 'chip', 'leaf', 'arrow', 'boat']) r.upload(m[k]);
    for (const k in this.dm) r.upload(this.dm[k]);
  }

  // first: 바깥보다 먼저 그릴 것 (실내의 벽·가구). 먼저 그려 두면 벽 뒤 바깥은 계산하지 않는다
  render(cam, t, dt, first) {
    const r = this.r, m = this.m;
    this.updateChunks(cam);
    this.buildNodes(t * 1000);
    this.buildParcels(t * 1000);
    this.dynamic(t, dt);
    this.travel.end();
    this.fx.update(t, (x, z) => !this.view || inPoly(this.view, x, z));
    this.frame++;
    // 그림자: 1인칭이면 3프레임에 한 번 (그림자 지도는 그대로 씀)
    const every = cam.poly ? 3 : 2;   // 그림자는 2프레임에 한 번이면 충분 (태양은 천천히 움직임)
    if (r.shadows && this.balance) {
      // 밸런스: 건물·나무 그림자는 바뀔 때(또는 3초마다)만 다시 그리고, 평소에는 사람·군대·기계 그림자만 그 위에 더한다
      const key = `${this.visKey}|${S.nodeVer}|${S.parcelVer}|${this.shells.size}|${r.shadowGen}`;
      const redo = key !== this.stillKey || t - (this.stillAt || 0) > 3 || t < (this.stillAt || 0);
      if (redo) {
        this.stillKey = key; this.stillAt = t;
        r.shadowBegin(cam, 0, true);   // 흔들림 시각을 0으로 고정: 다시 그릴 때 나뭇잎 그림자가 튀지 않는다
        for (const k of this.casters) if (!this.moving.includes(k)) r.shadowDraw(m[k]);
        for (const sm of this.shells.values()) r.shadowDraw(sm);
        r.shadowEnd();
      }
      if (redo || this.frame % 2 === 0) {
        r.shadowResume(t);
        for (const k of this.moving) r.shadowDraw(m[k]);
        for (const k in this.dm) r.shadowDraw(this.dm[k]);
        this.fx.shadow();
        r.shadowEnd();
      }
    } else if (r.shadows && (this.frame % every === 0 || this.shadowCam !== this.visKey)) {
      this.shadowCam = this.visKey;
      r.shadowBegin(cam, t);
      for (const k of this.casters) r.shadowDraw(m[k]);
      for (const sm of this.shells.values()) r.shadowDraw(sm);
      for (const k in this.dm) r.shadowDraw(this.dm[k]);
      this.fx.shadow();
      r.shadowEnd();
    }
    r.frame(cam, t);
    if (first) first();
    const vp = this.view;
    const C = 64;
    const minx = vp ? Math.min(...vp.map((p) => p[0])) : 0, maxx = vp ? Math.max(...vp.map((p) => p[0])) : 0;
    const minz = vp ? Math.min(...vp.map((p) => p[1])) : 0, maxz = vp ? Math.max(...vp.map((p) => p[1])) : 0;
    r.draw(m.town);
    for (const k of this.buildingKeys) r.draw(m[k]);
    for (const k of BLOCK_KEYS) r.draw(m[k]);
    for (const sm of this.shells.values()) r.draw(sm);
    this.fx.draw();
    this.travel.draw();
    // 건설 미리보기 (반투명, 지을 수 있으면 초록·안 되면 빨강)
    const gh = this.ghost;
    const drawGhost = () => {
      if (!gh) return;
      const key = gh.walkin ? `${gh.k}|${gh.sz}` : gh.k;
      let gm = this.ghostMesh.get(key);
      if (!gm) { gm = r.mesh(gh.walkin ? shellGeo(gh.k, { sz: gh.sz }, 1) : this.M[gh.k + '1'], 1); this.ghostMesh.set(key, gm); }
      const c = gh.ok ? [0.45, 1, 0.55] : [1, 0.35, 0.3];
      r.begin(gm);
      const gy = gh.walkin ? walkinFloorY(gh.g) : groundH(gh.x, gh.z);
      r.add(gm, gh.x, gy + Math.sin(t * 3) * 0.04, gh.z, 0, c[0], c[1], c[2], gh.walkin ? gh.K : 1);
      r.upload(gm);
      r.draw(gm, 0, 0.5, false);
    };
    for (const k of [...ROCKS, 'stump', 'post', 'site', 'fort', 'ruin', 'person', 'personTool', 'soldier', 'boat', 'pebbles', 'mushroom', 'chip', 'arrow']) r.draw(m[k]);
    for (const k in this.dm) r.draw(this.dm[k], 0, 1, k.startsWith('pine') || k.startsWith('oak') || k === 'birch' ? false : true);
    if (this.borderMesh) r.draw(this.borderMesh, 0, 1, false, true);
    for (const k of [...TREES.slice(0, -1), 'bush', 'bush2', 'flag', 'leaf', ...SOFT]) r.draw(m[k], 0, 1, false);
    // 땅은 불투명한 것 중 맨 나중에: 건물·나무에 가린 땅은 계산하지 않는다 (그림은 똑같음)
    // 지형 청크도 시야와 안 겹치면 생략
    for (const ch of this.chunks.values()) {
      if (vp) {
        const x0 = ch.cx * C, z0 = ch.cy * C;
        if (x0 > maxx || x0 + C < minx || z0 > maxz || z0 + C < minz) continue;
      }
      r.draw(ch.ground, 4);
    }
    this.fx.drawEdit();
    drawGhost();
    if (this.selMesh) r.draw(this.selMesh, 0, 0.9, false, true);
    r.draw(m.marker, 0, 0.9);
    r.draw(m.shadow, 2, 0.2);
    for (const ch of this.chunks.values()) {
      if (!ch.water) continue;
      if (vp) { const x0 = ch.cx * C, z0 = ch.cy * C; if (x0 > maxx || x0 + C < minx || z0 > maxz || z0 + C < minz) continue; }
      r.draw(ch.water, 1);
    }
    r.draw(m.smoke, 0, 0.42);
  }
}
