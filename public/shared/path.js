// 길찾기 (A*, 타일 격자, 8방향). 막힘은 world.walkable 그대로 → 서버·브라우저 같은 규칙.
// 찾은 길은 직선으로 갈 수 있는 곳은 건너뛰어(clipMove) 꼭짓점만 남긴다.
import { walkable, clipMove } from './world.js';

const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export function findPath(sx, sy, tx, ty, maxNodes = 6000) {
  const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.floor(tx), y1 = Math.floor(ty);
  const okT = new Map();
  const ok = (x, y) => { const k = y * 4096 + x; let v = okT.get(k); if (v === undefined) { v = walkable(x + 0.5, y + 0.5); okT.set(k, v); } return v; };
  const key = (x, y) => y * 4096 + x;
  const open = [[0, x0, y0]], g = new Map([[key(x0, y0), 0]]), from = new Map();
  const h = (x, y) => Math.hypot(x - x1, y - y1);
  let best = [x0, y0], bh = h(x0, y0), n = 0;
  while (open.length && n++ < maxNodes) {
    // 작은 힙 대신 최소값 꺼내기 (노드 수가 작아 충분히 빠름)
    let mi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[mi][0]) mi = i;
    const [, x, y] = open[mi];
    open[mi] = open[open.length - 1]; open.pop();
    const hh = h(x, y);
    if (hh < bh) { bh = hh; best = [x, y]; }
    if (x === x1 && y === y1) break;
    const gc = g.get(key(x, y));
    for (const [dx, dy, c] of D8) {
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny) && !(nx === x1 && ny === y1)) continue;
      if (dx && dy && (!ok(x + dx, y) || !ok(x, y + dy))) continue;   // 모서리 끼어가기 금지
      if (ok(nx, ny) && !walkable(x + 0.5 + dx / 2, y + 0.5 + dy / 2)) continue;   // 칸 사이에 가로등 같은 얇은 것
      const ng = gc + c, k = key(nx, ny);
      if (ng >= (g.get(k) ?? Infinity)) continue;
      g.set(k, ng); from.set(k, [x, y]);
      open.push([ng + h(nx, ny) * 1.05, nx, ny]);
    }
  }
  // 목표(또는 가장 가까이 간 곳)까지 거꾸로
  let cur = from.has(key(x1, y1)) ? [x1, y1] : best;
  const pts = [];
  while (cur && !(cur[0] === x0 && cur[1] === y0)) { pts.push({ x: cur[0] + 0.5, y: cur[1] + 0.5 }); cur = from.get(key(cur[0], cur[1])); }
  pts.reverse();
  if (from.has(key(x1, y1)) && pts.length) { if (ok(x1, y1)) pts.push({ x: tx, y: ty }); else pts[pts.length - 1] = { x: tx, y: ty }; }
  if (ok(x0, y0)) pts.unshift({ x: x0 + 0.5, y: y0 + 0.5 });   // 첫걸음이 막히면 내 칸 가운데로 비켜서 출발
  // 줄이기: 지금 자리에서 직선으로 닿는 가장 먼 점만
  const out = [];
  let px = sx, py = sy, i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    for (; j > i; j--) { const c = clipMove(px, py, pts[j].x, pts[j].y); if (Math.hypot(c.x - pts[j].x, c.y - pts[j].y) < 0.05) break; }
    out.push(pts[j]); px = pts[j].x; py = pts[j].y; i = j + 1;
  }
  return out;
}
