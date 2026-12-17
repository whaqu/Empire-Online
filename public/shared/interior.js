// 건물 내부 규칙: 서버 검증과 클라이언트 화면이 같은 코드를 쓴다.
// 방은 원점 중심, x ∈ [-W/2, W/2], z ∈ [-D/2, D/2]. 문은 1층 +z 벽 가운데.
// 가구 한 개 = [종류, x, z, 회전(0~3), 층, 색]
import { INTERIOR, FURNITURE, FURN_COLORS } from './data.js';

// 회전(0~3)을 반영한 가로·세로
export function footprint(k, r) {
  const d = FURNITURE[k];
  return r % 2 ? { w: d.d, d: d.w } : { w: d.w, d: d.d };
}

// 증축 상태(b.x)를 반영한 방 크기와 층 수
export function roomDims(kind, x) {
  const base = INTERIOR.size[kind];
  if (!base) return null;
  const ext = (x && x.ext) || 0, fl = (x && x.fl) || 1;
  return { W: base[0] + ext * INTERIOR.extW, D: base[1], floors: fl, H: INTERIOR.height };
}

// f층에서 f+1층으로 올라가는 계단 (층마다 좌우 번갈아). 오른쪽 벽이면 side=1.
// zb = 아래쪽 끝(문 쪽), zt = 위쪽 끝(안쪽). 계단을 다 오르면 zt 너머에 착지한다.
export function stairsOf(kind, x, f) {
  const R = roomDims(kind, x);
  if (!R || f < 0 || f >= R.floors - 1) return null;
  const S = INTERIOR.stairs;
  const side = f % 2 ? -1 : 1;
  const cx = side * (R.W / 2 - 0.12 - S.w / 2);
  const zb = R.D / 2 - S.front, zt = zb - S.run;
  return { f, side, x: cx, z: (zb + zt) / 2, w: S.w, d: S.run, zb, zt };
}

// 가구를 놓을 수 없는 곳 (층별): 고정 설치물, 올라가는 계단과 그 앞, 내려가는 계단 구멍과 착지 자리
export function blockedOf(kind, x, f) {
  const out = [];
  if (f === 0) for (const q of INTERIOR.fixed[kind] || []) out.push({ x: q.x, z: q.z, w: q.w, d: q.d, fixed: q.k });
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
  for (let f = 0; f < R.floors; f++) out[f] = f === 0 ? (INTERIOR.fixed[kind] || []).map((q) => ({ x: q.x, z: q.z, w: q.w, d: q.d })) : [];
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
export function surfaceY(kind, items, idx) {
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
  if (it.fl === 0) for (const q of INTERIOR.fixed[kind] || []) if (INTERIOR.fixedTop[q.k] && inside(q, q.w, q.d)) y = Math.max(y, INTERIOR.fixedTop[q.k]);
  return y;
}

// 건물의 현재 가구 (아직 꾸미지 않은 집은 기본 가구)
export function furnitureOf(b) {
  if (b.f) return b.f;
  return (INTERIOR.starter[b.k] || []).map((a) => a.slice());
}
