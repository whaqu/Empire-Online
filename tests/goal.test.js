import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progress, haveOf } from '../public/js/goal.js';
import { setup } from './helpers.js';
import * as W from '../public/shared/world.js';

test('자원 모으기: 가진 양·모자란 양 (가방·국고, 캐는 중 포함)', () => {
  const me = { gold: 40, bag: { wood: 10 } }, goal = { cost: { gold: 100, wood: 60 }, src: 'bag' };
  assert.deepEqual(progress(goal, me, null, { wood: 5 }).map((r) => [r.k, r.have, r.left]), [['gold', 40, 60], ['wood', 15, 45]]);
  assert.equal(haveOf('wood', 'nation', me, { gold: 0, stock: { wood: 70 } }), 70);
  assert.equal(haveOf('wood', 'nation', me, null), 0);
});

function findTree() {
  for (let cy = 0; cy < 20; cy++) for (let cx = 0; cx < 20; cx++) { const n = W.chunk(cx, cy).nodes.find((x) => x.kind === 'tree'); if (n) return n; }
}
test('연결이 끊겨도 채집이 이어진다: 다시 들어오면 끊긴 동안 캔 것까지', () => {
  const { game, clock, join, teleport, fakeConn } = setup();
  const a = join('탭쓰는이'), tree = findTree(), pid = a.p.id, token = a.conn.last('session').token;
  teleport(a, tree.x + 1, tree.y);
  a.send({ t: 'gather', node: tree.id });
  assert.ok(a.conn.att.g, JSON.stringify(a.conn.errs()));
  clock.advance(3000);
  game.close(a.conn, clock.now);
  const p = game.players.get(pid), first = p.bag.wood;
  assert.ok(first > 0);
  clock.advance(8000);
  const c = fakeConn();
  game.message(c, JSON.stringify({ t: 'hello', token }), clock.now);
  assert.equal(c.att.g.node, tree.id, '이어서 캐는 중');
  assert.ok(c.last('g').t0 < clock.now);
  game.message(c, JSON.stringify({ t: 'stop' }), clock.now);
  assert.ok(p.bag.wood >= first + 8, '끊긴 8초 몫 ' + p.bag.wood);
  // 페이지를 새로 열면 캔 것만 받고 멈춘다
  game.message(c, JSON.stringify({ t: 'gather', node: tree.id }), clock.now);
});
