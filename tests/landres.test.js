import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { setup } from './helpers.js';

test('숲 땅 사기: 주인만 캐고, 철거하면 사라지고, 나무는 못 지나감', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('벌목왕'), b = join('지나가던');
  let pi = 0, nd = null;
  for (; !nd; pi++) {
    if (!(W.parcelInfo(pi).res && W.parcelInfo(pi).kind === 'forest' && W.parcelInfo(pi).buyable)) continue;
    const o = W.parcelOrigin(pi);
    for (let y = 1; y < 7 && !nd; y++) for (let x = 1; x < 7 && !nd; x++) { const n = W.nodeAtTile(o.x + x, o.y + y); if (n && n.kind === 'tree') nd = n; }
  }
  pi--;
  assert.ok(nd, '숲 땅에 나무');
  // 나무 몸통은 막힘
  assert.ok(!W.walkable(nd.x, nd.y), '나무는 지나갈 수 없음');
  const c = W.parcelCenter(pi);
  teleport(a, c.x, c.y); a.p.gold = 5000;
  a.send({ t: 'land', i: pi });
  assert.equal(game.parcels.get(pi).o, 'p:' + a.p.id);
  assert.equal(a.p.gold, 5000 - W.parcelInfo(pi).price);
  // 남은 못 캠
  teleport(b, nd.x + 1, nd.y);
  b.send({ t: 'gather', node: nd.id });
  assert.ok(b.conn.errs().some((e) => e.includes('남의 땅')));
  // 주인은 철거
  teleport(a, nd.x + 1, nd.y);
  clock.advance(1100);
  a.p.bag = {};
  a.send({ t: 'clearnode', node: nd.id });
  assert.ok(game.nodes.get(nd.id).g);
  assert.ok(a.p.bag.wood > 0, '남은 나무를 받음');
  assert.ok(W.walkable(nd.x, nd.y), '철거하면 지나갈 수 있음');
});
