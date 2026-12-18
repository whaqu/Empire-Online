import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { FACTORY, NODES } from '../public/shared/data.js';
import { solve } from '../public/shared/factory.js';
import { setup } from './helpers.js';

test('흐름 계산: 벌목기 → 컨베이어 → 제재기 → 상자, 판매대, 막힘', () => {
  const fx = { m: [[0, 0, 'lumber', 0], [1, 0, 'belt', 0], [2, 0, 'saw', 0], [3, 0, 'box', 0], [0, 3, 'drill', 0], [1, 3, 'sell', 0], [0, 5, 'drill', 1]] };
  const at = (x, y) => (x === 0 && y === 0 ? 'tree' : x === 0 && (y === 3 || y === 5) ? 'ore' : null);
  const s = solve(fx, at);
  const wood = NODES.tree.rate * FACTORY.kinds.lumber.mult;
  assert.ok(Math.abs(s.store.plank - wood / 2) < 1e-6, '나무 2 → 목재 1');
  assert.ok(s.gold > 0, '판매대가 골드로');
  assert.equal(s.mach.get(5 * 8).ok, false, '내보낼 곳 없는 채굴기는 멈춤');
});

test('공장: 숲 땅에 벌목기·컨베이어·상자 놓고 시간 지나면 가져가기, 기계는 못 지나감', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('공장장');
  // 나무가 있고 동쪽 두 칸이 비어 있는 숲 땅
  let pi = -1, tx = 0, ty = 0;
  for (let i = 0; pi < 0 && i < 4096; i++) {
    const inf = W.parcelInfo(i);
    if (!inf.buyable || inf.kind !== 'forest') continue;
    const o = W.parcelOrigin(i);
    for (let y = 0; y < 8 && pi < 0; y++) for (let x = 0; x < 6 && pi < 0; x++) {
      const n = W.nodeAtTile(o.x + x, o.y + y);
      if (n && n.kind === 'tree' && !W.nodeAtTile(o.x + x + 1, o.y + y) && !W.nodeAtTile(o.x + x + 2, o.y + y)
        && W.tileAt(o.x + x + 1.5, o.y + y + 0.5) !== W.T.WATER && W.tileAt(o.x + x + 2.5, o.y + y + 0.5) !== W.T.WATER) { pi = i; tx = x; ty = y; }
    }
  }
  assert.ok(pi >= 0);
  const c = W.parcelCenter(pi);
  teleport(a, c.x, c.y);
  a.p.gold = 9999; a.send({ t: 'land', i: pi });
  a.p.bag = { stone: 100, plank: 100, iron: 100 };
  clock.advance(1100);
  a.send({ t: 'fxput', i: pi, x: tx, y: ty, k: 'lumber', d: 0 });
  a.send({ t: 'fxput', i: pi, x: tx + 1, y: ty, k: 'belt', d: 0 });
  clock.advance(1100);
  a.send({ t: 'fxput', i: pi, x: tx + 2, y: ty, k: 'box', d: 0 });
  // 나무 아닌 곳에 벌목기 X
  a.send({ t: 'fxput', i: pi, x: tx + 1, y: ty, k: 'lumber', d: 0 });
  assert.equal(game.parcels.get(pi).fx.m.length, 3, a.conn.errs().join('/'));
  const o = W.parcelOrigin(pi);
  assert.ok(!W.walkable(o.x + tx + 1.5, o.y + ty + 0.5), '컨베이어 칸은 못 지나감');
  clock.advance(100_000);
  a.p.bag = {};
  a.send({ t: 'fxtake', i: pi });
  const expect = Math.floor(NODES.tree.rate * FACTORY.kinds.lumber.mult * 101);
  assert.ok(Math.abs((a.p.bag.wood || 0) - expect) <= 2, `나무 ${a.p.bag.wood} ≈ ${expect}`);
  // 치우면 반 돌려받음
  clock.advance(1100);
  a.send({ t: 'fxdel', i: pi, x: tx + 2, y: ty });
  assert.equal(a.p.bag.plank, Math.floor(FACTORY.kinds.box.cost.plank * FACTORY.refund));
  assert.equal(game.parcels.get(pi).fx.m.length, 2);
});
