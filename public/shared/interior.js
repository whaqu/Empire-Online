// 건물 내부 규칙: 서버 검증과 클라이언트 화면이 같은 코드를 쓴다.
// 방은 원점 중심, x ∈ [-W/2, W/2], z ∈ [-D/2, D/2]. 문은 1층 +z 벽 가운데.
// 가구 한 개 = [종류, x, z, 회전(0~3), 층, 색]
import { INTERIOR, FURNITURE, FURN_COLORS, WALKIN, BUILDINGS, WORLD, FREEBUILD } from './data.js';
import { regionSlots } from './freebuild.js';

// 걸어 들어가는 건물인가 (크기가 정해진 집·상점·주점)
export const isWalkin = (b) => !!(b && BUILDINGS[b.k] && BUILDINGS[b.k].walkin && b.x && b.x.sz);
// 여러 칸 건물: 나머지 칸이면 머리 칸으로
export function headOf(pc, s) {
  const b = pc && pc.b[s];
  if (!b) return null;
  if (b.k === 'part' || (b.k === 'custom' && !b.cb)) { const h = pc.b[b.ref]; return h ? { b: h, s: b.ref } : null; }
  return { b, s };
}
// 세상 안에서 걸어 들어가는 건물의 위치: 중심, 바깥 크기, 문 (세상 좌표)
export function walkinGeo(i, s0, b) {
  const R = roomDims(b.k, b.x), K = WALKIN.scale, P = WORLD.parcel, half = P / 2;
  const row = WORLD.size / P;
  const ox = (i % row) * P + (s0 % 2) * half, oy = Math.floor(i / row) * P + Math.floor(s0 / 2) * half;
  const z = FREEBUILD.sizes[b.x.sz];
  const cx = ox + z.cols * half / 2, cy = oy + z.rows * half / 2;
  const hw = (R.W / 2 + WALKIN.wall) * K, hd = (R.D / 2 + WALKIN.wall) * K;
  return { K, cx, cy, hw, hd, R, door: { x: cx, y: cy + hd }, doorHalf: INTERIOR.doorW / 2 * K };
}

// 회전(0~3)을 반영한 가로·세로
export function footprint(k, r) {
  const d = FURNITURE[k];
  return r % 2 ? { w: d.d, d: d.w } : { w: d.w, d: d.d };
}

// 증축 상태(b.x)를 반영한 방 크기와 층 수
export function roomDims(kind, x) {
  const fl = (x && x.fl) || 1;
  if (x && x.sz && BUILDINGS[kind] && BUILDINGS[kind].walkin) {
    // 땅 크기에서 바로 계산: 칸 4타일 → 안 단위, 벽·여유를 뺀다
    const z = FREEBUILD.sizes[x.sz], per = (WORLD.parcel / 2) / WALKIN.scale, cut = 2 * (WALKIN.wall + WALKIN.margin);
    return { W: +(z.cols * per - cut).toFixed(3), D: +(z.rows * per - cut).toFixed(3), floors: fl, H: INTERIOR.height };
  }
  const base = INTERIOR.size[kind];
  if (!base) return null;
  const ext = (x && x.ext) || 0;
  return { W: base[0] + ext * INTERIOR.extW, D: base[1], floors: fl, H: INTERIOR.height };
}

// 고정 설치물 (1층). 걸어 들어가는 가게는 방 크기에 맞춰 놓는다
export function fixedOf(kind, x) {
  if (!(x && x.sz)) return INTERIOR.fixed[kind] || [];
  const R = roomDims(kind, x);
  if (kind === 'shop') return [
    { k: 'counter', x: 0, z: -R.D / 2 + 1.75, w: Math.min(6.4, R.W - 1.4), d: 0.9 },
    { k: 'shopshelf', x: 0, z: -R.D / 2 + 0.25, w: Math.min(6, R.W - 0.6), d: 0.45 },
  ];
  if (kind === 'capital') return [{ k: 'throne', x: 0, z: -R.D / 2 + 1.0, w: 2.4, d: 1.4 }];
  // 작업 건물: 안쪽 벽에 붙여 놓는다 (작은 방이면 줄여서)
  const back = (w, d) => -R.D / 2 + 0.15 + d / 2;
  if (kind === 'sawmill') return [{ k: 'sawbench', x: 0, z: back(3.6, 1.5), w: Math.min(3.6, R.W - 0.3), d: 1.5 }];
  if (kind === 'smelter') return [{ k: 'furnace', x: 0, z: back(2.8, 2.0), w: 2.8, d: 2.0 }];
  if (kind === 'workshop') return [{ k: 'anvil', x: 0, z: back(2.6, 1.3), w: 2.6, d: 1.3 }];
  if (kind === 'mill') return [{ k: 'millstone', x: 0, z: back(1.9, 1.5), w: 1.9, d: 1.5 }];
  if (kind === 'warehouse') return [{ k: 'crates', x: 0, z: back(0, 1.2), w: Math.min(5.6, R.W - 0.4), d: 1.2 }];
  if (kind === 'barracks') return [{ k: 'rack', x: 0, z: back(0, 0.7), w: Math.min(3.2, R.W - 0.6), d: 0.7 }];
  if (kind === 'tavern') return [
    { k: 'bar', x: 0, z: -R.D / 2 + 1.95, w: Math.min(7.4, R.W - 1.2), d: 1.0 },
    { k: 'backbar', x: 0, z: -R.D / 2 + 0.4, w: Math.min(7, R.W - 0.6), d: 0.75 },
  ];
  return [];
}
// 작업대 앞 서는 자리 (작업 건물만)
export function workSpotOf(kind, x) {
  if (!(x && x.sz)) return INTERIOR.workSpot[kind] || null;
  const fx = fixedOf(kind, x)[0];
  if (!fx || !['sawmill', 'smelter', 'workshop', 'mill'].includes(kind)) return null;
  return [fx.x, fx.z + fx.d / 2 + 0.55];
}
export function clerkSpotOf(kind, x) {
  if (!(x && x.sz)) return INTERIOR.clerkSpot[kind] || null;
  const R = roomDims(kind, x);
  if (kind === 'shop') return [0, -R.D / 2 + 0.95];
  if (kind === 'tavern') return [0, -R.D / 2 + 1.05];
  return null;
}
// 창문 자리 (안·밖이 같은 곳에): { side: 'f'|'l'|'r'|'b', p: 벽 위치, f: 층 }
export function windowsOf(R, f) {
  const out = [], dw = INTERIOR.doorW;
  if (f === 0) {
    const off = dw / 2 + Math.min(1.3, (R.W - dw) / 4);
    if (off + 0.55 <= R.W / 2 - 0.15) out.push({ side: 'f', p: -off }, { side: 'f', p: off });
  } else if (R.W >= 3.4) {
    if (R.W >= 6) out.push({ side: 'f', p: -R.W / 4 }, { side: 'f', p: R.W / 4 }); else out.push({ side: 'f', p: 0 });
  }
  // 옆벽: 깊이가 있으면 하나씩 (계단 쪽 벽은 피함)
  if (R.D >= 3.4) {
    const st = f % 2 ? 'l' : 'r';
    for (const sd of ['l', 'r']) if (sd !== st || R.floors <= 1 || f === R.floors - 1) out.push({ side: sd, p: R.D >= 7 ? -R.D / 4 : -0.3 });
  }
  if (R.W >= 7) out.push({ side: 'b', p: R.W / 4 });
  return out;
}

// f층에서 f+1층으로 올라가는 계단 (층마다 좌우 번갈아). 오른쪽 벽이면 side=1.
// zb = 아래쪽 끝(문 쪽), zt = 위쪽 끝(안쪽). 계단을 다 오르면 zt 너머에 착지한다.
export function stairsOf(kind, x, f) {
  const R = roomDims(kind, x);
  if (!R || f < 0 || f >= R.floors - 1) return null;
  const S = INTERIOR.stairs;
  const side = f % 2 ? -1 : 1;
  const cx = side * (R.W / 2 - 0.12 - S.w / 2);
  // 좁은 집은 계단을 짧고 가파르게 (위층 내리는 자리 0.7 확보)
  const run = Math.max(S.minRun, Math.min(S.run, R.D - 1.6)), front = Math.max(0.5, Math.min(S.front, R.D - run - 0.9));
  const zb = R.D / 2 - front, zt = zb - run;
  return { f, side, x: cx, z: (zb + zt) / 2, w: S.w, d: run, zb, zt };
}

// 가구를 놓을 수 없는 곳 (층별): 고정 설치물, 올라가는 계단과 그 앞, 내려가는 계단 구멍과 착지 자리
export function blockedOf(kind, x, f) {
  const out = [];
  if (f === 0) for (const q of fixedOf(kind, x)) out.push({ x: q.x, z: q.z, w: q.w, d: q.d, fixed: q.k });
  const up = stairsOf(kind, x, f);
  if (up) out.push({ x: up.x, z: up.z + 0.5, w: up.w, d: up.d + 1.0, stair: true });
  const down = stairsOf(kind, x, f - 1);
  if (down) out.push({ x: down.x, z: down.z - 0.5, w: down.w, d: down.d + 1.0, stair: true });
  return out;
}

const norm = (it) => (Array.isArray(it) ? { k: it[0], x: it[1], z: it[2], r: it[3], fl: it[4] || 0, c: it[5] || 0 } : it);

// 배치 검증. 문제가 있으면 { err, bad }, 없으면 { items }
export function checkLayout(kind, items, xs) {
  const R = roomDims(kind, xs);
  if (!R) return { err: '들어갈 수 없는 건물이에요.', bad: -1 };
  if (!Array.isArray(items) || items.length > INTERIOR.maxItems) return { err: `가구는 최대 ${INTERIOR.maxItems}개까지예요.`, bad: -1 };
  const { W, D } = R;
  const floor = [], walls = [], clean = [];
  for (let f = 0; f < R.floors; f++) { floor[f] = blockedOf(kind, xs, f); walls[f] = []; }
  for (let n = 0; n < items.length; n++) {
    const it = items[n] && norm(items[n]);
    const def = it && FURNITURE[it.k];
    if (!def || !Number.isFinite(it.x) || !Number.isFinite(it.z)) return { err: '가구 정보가 올바르지 않아요.', bad: n };
    const fl = Math.floor(it.fl || 0), c = Math.floor(it.c || 0);
    if (!(fl >= 0 && fl < R.floors)) return { err: '없는 층이에요.', bad: n };
    if (!(c >= 0 && c < FURN_COLORS.length)) return { err: '없는 색이에요.', bad: n };
    const r = ((Math.floor(it.r || 0) % 4) + 4) % 4;
    const { w, d } = footprint(it.k, r);
    const x = Math.round(it.x * 20) / 20, z = Math.round(it.z * 20) / 20;
    if (Math.abs(x) + w / 2 > W / 2 + 1e-6 || Math.abs(z) + d / 2 > D / 2 + 1e-6) return { err: '방 밖으로 나가는 가구가 있어요.', bad: n };
    const hit = (q) => Math.abs(x - q.x) < (w + q.w) / 2 - 0.01 && Math.abs(z - q.z) < (d + q.d) / 2 - 0.01;
    const inDoor = fl === 0 && Math.abs(x) - w / 2 < INTERIOR.doorW / 2;
    if (def.wall) {
      const onWall = Math.abs(x) + w / 2 >= W / 2 - 0.2 || Math.abs(z) + d / 2 >= D / 2 - 0.2;
      if (!onWall) return { err: '벽 장식은 벽에 걸어야 해요.', bad: n };
      if (inDoor && z + d / 2 > D / 2 - 0.2) return { err: '문 자리에는 걸 수 없어요.', bad: n };
      if (walls[fl].some(hit)) return { err: '벽 장식이 서로 겹쳐요.', bad: n };
      walls[fl].push({ x, z, w, d });
    } else if (def.small) {
      if (floor[fl].some((q) => q.stair && hit(q))) return { err: '계단 자리에는 놓을 수 없어요.', bad: n };
    } else if (!def.flat) {
      if (inDoor && z + d / 2 > D / 2 - INTERIOR.doorClear) return { err: '문 앞에는 가구를 놓을 수 없어요.', bad: n };
      if (floor[fl].some(hit)) return { err: def.struct ? '벽이 가구와 겹쳐요.' : '가구가 서로 겹쳐요.', bad: n };
      floor[fl].push({ x, z, w, d });
    } else if (floor[fl].some((q) => q.stair && hit(q))) return { err: '계단 자리에는 놓을 수 없어요.', bad: n };
    clean.push([it.k, x, z, r, fl, c]);
  }
  return { items: clean };
}

// 걸을 때 막히는 사각형 (층별). 문 달린 벽은 양옆만 막힌다.
export function walkBlocks(kind, xs, items) {
  const R = roomDims(kind, xs);
  const out = [];
  for (let f = 0; f < R.floors; f++) out[f] = f === 0 ? fixedOf(kind, xs).map((q) => ({ x: q.x, z: q.z, w: q.w, d: q.d })) : [];
  for (const raw of items || []) {
    const it = norm(raw), def = FURNITURE[it.k];
    if (!def || def.flat || def.small || def.wall || !out[it.fl]) continue;
    const { w, d } = footprint(it.k, it.r);
    if (def.gap) {
      // 칸막이의 가운데 구멍을 남기고 양쪽만 막는다
      const along = w >= d, side = ((along ? w : d) - def.gap) / 2, off = def.gap / 2 + side / 2;
      for (const s of [-1, 1]) out[it.fl].push(along ? { x: it.x + s * off, z: it.z, w: side, d } : { x: it.x, z: it.z + s * off, w, d: side });
    } else out[it.fl].push({ x: it.x, z: it.z, w, d });
  }
  return out;
}

// 소품이 올라갈 높이: 같은 층에서 윗면이 있는 가구·설치물 위에 있으면 그 높이
export function surfaceY(kind, items, idx, xs) {
  const it = norm(items[idx]);
  let y = 0;
  const inside = (q, w, d) => Math.abs(it.x - q.x) <= w / 2 && Math.abs(it.z - q.z) <= d / 2;
  for (let n = 0; n < items.length; n++) {
    if (n === idx) continue;
    const q = norm(items[n]), def = FURNITURE[q.k];
    if (!def || !def.top || q.fl !== it.fl) continue;
    const { w, d } = footprint(q.k, q.r);
    if (inside(q, w, d)) y = Math.max(y, def.top);
  }
  if (it.fl === 0) for (const q of fixedOf(kind, xs)) if (INTERIOR.fixedTop[q.k] && inside(q, q.w, q.d)) y = Math.max(y, INTERIOR.fixedTop[q.k]);
  return y;
}

// 건물의 현재 가구 (아직 꾸미지 않은 집은 기본 가구)
export function furnitureOf(b) {
  if (b.f) return b.f;
  return starterFor(b.k, b.x);
}
// 기본 가구를 방 크기에 맞춰 놓는다 (안 맞는 것은 뺀다)
export function starterFor(kind, xs) {
  const R = roomDims(kind, xs), list = INTERIOR.starter[kind] || [];
  if (!R) return [];
  let out = [];
  for (const [k, c, a, bb, r] of list) {
    const x = c === 'nw' ? -R.W / 2 + a : c === 'ne' ? R.W / 2 - a - 0.3 : c === 'w' ? -R.W / 2 + a : 0;
    const z = c === 'w' ? -R.D / 2 + bb + 1.4 : -R.D / 2 + bb;
    const tryIt = [...out, [k, +x.toFixed(2), +z.toFixed(2), r, 0, 0]];
    if (!checkLayout(kind, tryIt, xs).err) out = tryIt;
  }
  return out;
}
// 증축으로 넓힐 수 있는 크기 (머리 칸 그대로, 더 큰 땅 크기)
export function growOptions(pc, s0, sz) {
  const cur = regionSlots(sz, s0) || [s0];
  return ['h', 'v', 'all'].filter((z) => {
    const slots = regionSlots(z, s0);
    return slots && slots.length > cur.length && cur.every((q) => slots.includes(q)) && slots.every((q) => cur.includes(q) || !pc.b[q]);
  });
}
