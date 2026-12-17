// 건물 내부 배치 규칙: 서버 검증과 클라이언트 미리보기가 같은 코드를 쓴다.
import { INTERIOR, FURNITURE } from './data.js';

// 가구의 회전(0~3)을 반영한 가로·세로
export function footprint(k, r) {
  const d = FURNITURE[k];
  return r % 2 ? { w: d.d, d: d.w } : { w: d.w, d: d.d };
}

// 배치를 검증한다. 문제가 있으면 { err, bad } (bad = 문제 가구 번호), 없으면 { items, rects }
// rects = 걸어다닐 때 막히는 사각형(고정 시설 + 바닥 가구)
export function checkLayout(kind, items) {
  const size = INTERIOR.size[kind];
  if (!size) return { err: '들어갈 수 없는 건물이에요.', bad: -1 };
  if (!Array.isArray(items) || items.length > INTERIOR.maxItems) return { err: `가구는 최대 ${INTERIOR.maxItems}개까지예요.`, bad: -1 };
  const [W, D] = size;
  const floor = (INTERIOR.fixed[kind] || []).map((f) => ({ x: f.x, z: f.z, w: f.w, d: f.d }));
  const walls = [], clean = [];
  for (let n = 0; n < items.length; n++) {
    const it = items[n];
    const def = it && FURNITURE[it.k];
    if (!def || !Number.isFinite(it.x) || !Number.isFinite(it.z)) return { err: '가구 정보가 올바르지 않아요.', bad: n };
    const r = ((Math.floor(it.r) % 4) + 4) % 4;
    const { w, d } = footprint(it.k, r);
    const x = Math.round(it.x * 20) / 20, z = Math.round(it.z * 20) / 20;
    if (Math.abs(x) + w / 2 > W / 2 + 1e-6 || Math.abs(z) + d / 2 > D / 2 + 1e-6) return { err: '방 밖으로 나가는 가구가 있어요.', bad: n };
    const hit = (q) => Math.abs(x - q.x) < (w + q.w) / 2 - 0.01 && Math.abs(z - q.z) < (d + q.d) / 2 - 0.01;
    if (def.wall) {
      const onWall = Math.abs(x) + w / 2 >= W / 2 - 0.2 || Math.abs(z) + d / 2 >= D / 2 - 0.2;
      if (!onWall) return { err: '벽 그림은 벽에 걸어야 해요.', bad: n };
      if (z + d / 2 > D / 2 - 0.2 && Math.abs(x) - w / 2 < INTERIOR.doorW / 2) return { err: '문 자리에는 걸 수 없어요.', bad: n };
      if (walls.some(hit)) return { err: '그림이 서로 겹쳐요.', bad: n };
      walls.push({ x, z, w, d });
    } else if (!def.flat) {
      if (Math.abs(x) - w / 2 < INTERIOR.doorW / 2 && z + d / 2 > D / 2 - INTERIOR.doorClear) return { err: '문 앞에는 가구를 놓을 수 없어요.', bad: n };
      if (floor.some(hit)) return { err: '가구가 서로 겹쳐요.', bad: n };
      floor.push({ x, z, w, d });
    }
    clean.push([it.k, x, z, r]);
  }
  return { items: clean, rects: floor };
}
