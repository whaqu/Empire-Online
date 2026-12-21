import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES, PLANT } from '../public/shared/data.js';
import { CENTER, nodeAtTile, nodeById, tileAt, T, resetPlanted, walkable } from '../public/shared/world.js';
import { setup } from './helpers.js';

// 마을 밖, 주변이 모두 빈 풀밭인 곳 하나
function grassSpot() {
  for (let r = 60; r < 200; r += 3) for (let a = 0; a < 6.28; a += 0.2) {
    const x = Math.floor(CENTER.x + Math.cos(a) * r), y = Math.floor(CENTER.y + Math.sin(a) * r);
    let ok = true;
    for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4; dx++) if (tileAt(x + dx, y + dy) !== T.GRASS || nodeAtTile(x + dx, y + dy)) { ok = false; break; }
    if (ok) return { x: x + 0.5, y: y + 0.5 };
  }
  throw new Error('no grass');
}
const planted = (game) => [...game.nodes.entries()].filter(([, v]) => v.pl);

test('묘목은 시장에서 사고, 심으면 50%: 실패는 묘목만 사라지고 성공은 나무가 생긴다', () => {
  resetPlanted();
  const { game, join, teleport, clock } = setup();
  const a = join('심는이');
  assert.equal(PLANT.chance, 0.5);
  assert.ok(RES.sapling && RES.sapling.buy > RES.sapling.sell);
  a.p.gold = 1000;
  teleport(a, CENTER.x + 2, CENTER.y + 2); clock.advance(1100);
  a.send({ t: 'buy', res: 'sapling', n: 4 });
  assert.equal(a.p.bag.sapling, 4);
  const sp = grassSpot();
  teleport(a, sp.x, sp.y); clock.advance(1100);
  game.rand = () => 0.9;   // 실패
  a.send({ t: 'planttree', dx: 1, dy: 0 });
  assert.equal(a.p.bag.sapling, 3);
  assert.equal(planted(game).length, 0);
  game.rand = () => 0.1;   // 성공
  a.send({ t: 'planttree', dx: 1, dy: 0 });
  assert.equal(a.p.bag.sapling, 2);
  const [[id, st]] = planted(game);
  assert.equal(st.by, a.p.id); assert.equal(st.a, PLANT.startAmt);
  const nd = nodeById(id);
  assert.ok(nd && nd.kind === 'tree');
  assert.ok(nd.x > sp.x, '바라본 쪽(+x)에 심김');
  assert.ok(!walkable(nd.x, nd.y), '자란 나무는 길을 막는다');
  // 또 심으면 다른 칸
  a.send({ t: 'planttree', dx: 1, dy: 0 });
  assert.equal(planted(game).length, 2);
  assert.notEqual(planted(game)[0][0], planted(game)[1][0]);
});

test('묘목이 없거나 마을 안이면 못 심는다', () => {
  resetPlanted();
  const { game, join, teleport, clock } = setup();
  const a = join('빈손');
  const sp = grassSpot();
  teleport(a, sp.x, sp.y); clock.advance(1100);
  a.send({ t: 'planttree' });
  assert.ok(a.conn.errs().some((x) => x.includes('묘목이 없어요')));
  a.p.bag.sapling = 1; game.rand = () => 0;
  teleport(a, CENTER.x, CENTER.y); clock.advance(1100);
  a.send({ t: 'planttree' });
  assert.equal(a.p.bag.sapling, 1, '마을에는 심을 칸이 없어 묘목을 안 씀');
  assert.equal(planted(game).length, 0);
});

test('심은 나무는 저장 후 다시 불러와도 남고, 캐도 심은 표시가 유지된다', () => {
  resetPlanted();
  const { game, store, join, teleport, clock } = setup();
  const a = join('저장이');
  a.p.bag.sapling = 1; game.rand = () => 0;
  const sp = grassSpot();
  teleport(a, sp.x, sp.y); clock.advance(1100);
  a.send({ t: 'planttree', dx: 0, dy: 1 });
  const [[id]] = planted(game);
  // 다 자란 것으로 두고 캐기 → 상태가 바뀌어도 pl·by 유지
  game.nodes.set(id, { ...game.nodes.get(id), a: 20, t: clock.now });
  const nd = nodeById(id);
  teleport(a, nd.x, nd.y - 1); clock.advance(1100);
  a.send({ t: 'gather', node: id }); clock.advance(3000); a.send({ t: 'stop' });
  assert.ok(game.nodes.get(id).pl && game.nodes.get(id).by === a.p.id, '캐도 표시 유지');
  assert.ok((a.p.bag.wood || 0) > 0);
  game.flush();
  resetPlanted();
  assert.equal(nodeAtTile(Math.floor(nd.x), Math.floor(nd.y)), null, '초기화 직후엔 없음');
  const g2 = new (game.constructor)(store, [...store.rows.entries()]);
  assert.ok(g2.nodes.get(id).pl);
  assert.equal(nodeById(id).kind, 'tree', '다시 불러오면 나무가 월드에 다시 생김');
});
