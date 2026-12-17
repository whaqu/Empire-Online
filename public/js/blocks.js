// 자유 건축 블록 모양 (한 변 1, 바닥 가운데 원점). 색은 인스턴스 색(재료 색)으로 칠해진다.
// 유리는 밤에 불빛이 비치는 창(part 9).
import { B, TEAM } from './models.js';

const SIDE = [0.86, 0, 0.86];   // 옆면은 조금 어둡게
function shape(b, k) {
  if (k === 0) b.box(0, 0, 0, 1, 1, 1, [TEAM, SIDE]);
  else if (k === 1) {   // 경사: 뒤(-z)가 높음
    const c = [0, 0.3, -0.15];
    b.quad([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], SIDE, [0, 1, 0]);
    b.quad([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5], SIDE, c);
    b.quad([-0.5, 1, -0.5], [0.5, 1, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], TEAM, c);
    b.tri([-0.5, 0, -0.5], [-0.5, 1, -0.5], [-0.5, 0, 0.5], SIDE, c);
    b.tri([0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 0, 0.5], SIDE, c);
  } else if (k === 2) b.box(0, 0, 0, 1, 0.5, 1, [TEAM, SIDE]);
  else if (k === 3) b.cyl(0, 0, 0, 0.22, 1, TEAM, 10);
  else if (k === 4) b.box(0, 0, 0, 1, 1, 0.14, [TEAM, SIDE]);
}
// 5가지 모양 × (보통, 유리)
export function blockGeos() {
  const out = {};
  for (let k = 0; k < 5; k++) {
    out['blk' + k] = (() => { const b = new B(); shape(b, k); return b.done(); })();
    out['blkg' + k] = (() => { const b = new B(); b.P(9); shape(b, k); return b.done(); })();
  }
  return out;
}
export const BLOCK_KEYS = [0, 1, 2, 3, 4].flatMap((k) => ['blk' + k, 'blkg' + k]);
