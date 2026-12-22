import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepMove } from '../public/js/walk.js';
import { CENTER, walkable, initWorld } from '../public/shared/world.js';
import { PLAYER } from '../public/shared/data.js';

initWorld();
// 60프레임으로 3초 걷기: 한 번도 멈칫하지 않고(프레임마다 앞으로) 물건 속에 들어가지 않는다
function walk(x, y, dx, dz) {
  let p = { x, y }, stalls = 0, far = 0;
  for (let f = 0; f < 180; f++) {
    const q = stepMove(p.x, p.y, dx, dz, PLAYER.speed / 60);
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < 0.2 * PLAYER.speed / 60) stalls++;
    assert.ok(d <= PLAYER.speed / 60 + 1e-6);
    assert.ok(walkable(q.x, q.y));
    far += d; p = q;
  }
  return { p, stalls, far };
}
test('분수에 부딪혀도 걸음이 끊기지 않고 돌아간다', () => {
  for (const off of [0.05, 0.4, -0.4, 1.2]) {
    const r = walk(CENTER.x + off, CENTER.y + 3.5, 0, -1);
    assert.ok(r.stalls <= 3, `off ${off} 멈칫 ${r.stalls}`);
    assert.ok(r.p.y < CENTER.y - 1, `off ${off} 분수를 지나감 ${r.p.y - CENTER.y}`);
  }
});
