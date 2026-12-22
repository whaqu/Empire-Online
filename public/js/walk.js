// 내 걸음: 누르고 있는 동안 프레임마다 직접 한 발씩 옮긴다 (벽·분수에 닿으면 그 자리에서 바로 비켜 감).
// 예전처럼 "먼 목표까지 직선 → 막히면 멈춤 → 잠시 뒤 다시"를 하지 않아 걸음이 끊기지 않는다.
import { clipMove } from '../shared/world.js';

// 바라는 방향(dx,dz, 길이 1)으로 dist 만큼. 막히면 벽을 따라(축), 둥근 것은 비스듬히.
export function stepMove(x, y, dx, dz, dist, boat = false) {
  const go = (cx, cz, k) => {
    const to = clipMove(x, y, x + cx * dist * k, y + cz * dist * k, boat);
    const got = Math.hypot(to.x - x, to.y - y);
    return got > dist * k * 0.5 && got > 1e-4 ? { x: to.x, y: to.y } : null;
  };
  let r = go(dx, dz, 1);
  if (r) return r;
  // 큰 축부터
  const axes = [[Math.sign(dx), 0, Math.abs(dx)], [0, Math.sign(dz), Math.abs(dz)]].filter((a) => a[2] > 0.2).sort((a, b) => b[2] - a[2]);
  for (const [cx, cz, k] of axes) if ((r = go(cx, cz, k))) return r;
  for (const a of [0.6, -0.6, 1.1, -1.1, 1.45, -1.45]) {
    const c = Math.cos(a), s = Math.sin(a);
    if ((r = go(dx * c - dz * s, dx * s + dz * c, 1))) return r;
  }
  const to = clipMove(x, y, x + dx * dist, y + dz * dist, boat);   // 구석: 닿을 때까지는 다가간다
  return { x: to.x, y: to.y };
}
