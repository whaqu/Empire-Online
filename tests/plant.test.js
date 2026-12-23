import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES, PLANT, PROSPECT, GIFTS, BAG_TIERS, bagCapFor } from '../public/shared/data.js';
import { CENTER, nodeAtTile, nodeById, nodeIdAt, tileAt, T, resetPlanted, walkable, parcelIndex, parcelOrigin, parcelInfo } from '../public/shared/world.js';
import { wetTile } from '../public/shared/plant.js';
import { setup } from './helpers.js';

// 마을 밖, 8x8 전체가 빈 풀밭인 땅 하나
function grassLand() {
  for (let r = 60; r < 260; r += 5) for (let a = 0; a < 6.28; a += 0.15) {
    const i = parcelIndex(CENTER.x + Math.cos(a) * r, CENTER.y + Math.sin(a) * r), o = parcelOrigin(i);
    if (parcelInfo(i).kind === 'town') continue;
    let ok = true;
    for (let y = 0; y < 8 && ok; y++) for (let x = 0; x < 8; x++) if (tileAt(o.x + x, o.y + y) !== T.GRASS || nodeAtTile(o.x + x, o.y + y)) { ok = false; break; }
    if (ok) return { i, o };
  }
  throw new Error('no grass');
}
const placed = (game) => [...game.nodes.entries()].filter(([, v]) => v.pl && !v.g);
function world(name) {
  resetPlanted();
  const env = setup(), a = env.join(name), land = grassLand();
  env.game.parcels.set(land.i, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  const { o } = land;
  env.teleport(a, o.x + 2.5, o.y + 2.5); env.clock.advance(1100);
  return { ...env, a, o, i: land.i };
}

test('묘목: 내 땅의 고른 칸에 딱 심고, 실패하면 묘목만 사라진다', () => {
  const { game, a, o, clock } = world('심는이');
  assert.ok(RES.sapling && RES.sapling.buy > RES.sapling.sell);
  a.p.bag.sapling = 4;
  game.rand = () => 0.9;
  a.send({ t: 'planttree', x: o.x + 4, y: o.y + 2 });
  assert.equal(a.p.bag.sapling, 3); assert.equal(placed(game).length, 0);
  game.rand = () => 0.1; clock.advance(1100);
  a.send({ t: 'planttree', x: o.x + 4, y: o.y + 2 });
  const [[id, st]] = placed(game);
  assert.equal(st.by, a.p.id); assert.equal(st.a, PLANT.startAmt);
  const nd = nodeById(id);
  assert.equal(nd.kind, 'tree');
  assert.equal(Math.floor(nd.x), o.x + 4); assert.equal(Math.floor(nd.y), o.y + 2);
  assert.ok(!walkable(nd.x, nd.y));
  clock.advance(1100);
  a.send({ t: 'planttree', x: o.x + 4, y: o.y + 2 });
  assert.equal(a.p.bag.sapling, 2, '이미 심은 칸은 묘목을 안 씀');
  assert.ok(a.conn.errs().some((x) => x.includes('이미')));
});

test('남의 땅·주인 없는 땅·바다·내 칸에는 못 심는다', () => {
  const { game, a, o, i, teleport, clock } = world('막힘');
  a.p.bag.sapling = 3; game.rand = () => 0;
  const no = (x, y) => { clock.advance(1100); a.send({ t: 'planttree', x, y }); };
  no(o.x + 2, o.y + 2);
  game.parcels.set(i, { o: 'p:other', b: [null, null, null, null] }); no(o.x + 4, o.y + 2);
  game.parcels.delete(i); no(o.x + 4, o.y + 2);
  // 바다: 물 칸을 내 땅으로 만들어도 거절
  let w = null;
  for (let y = 0; y < CENTER.y * 2 && !w; y += 3) for (let x = 0; x < CENTER.x * 2; x += 3) if (tileAt(x, y) === T.WATER) { w = [x, y]; break; }
  assert.ok(wetTile(...w));
  game.parcels.set(parcelIndex(w[0] + 0.5, w[1] + 0.5), { o: 'p:' + a.p.id, b: [null, null, null, null] });
  teleport(a, w[0] + 2.5, w[1] + 0.5); no(...w);
  assert.equal(a.p.bag.sapling, 3); assert.equal(placed(game).length, 0);
});

test('심은 나무 철거: 자원 없이 80% 확률로 묘목만 돌아온다', () => {
  const { game, a, o, clock } = world('철거');
  assert.equal(PLANT.refund, 0.8);
  a.p.bag.sapling = 2; game.rand = () => 0;
  for (const [x, roll, back] of [[3, 0.5, 1], [3, 0.9, 0]]) {
    game.rand = () => 0; clock.advance(1100);
    a.send({ t: 'planttree', x: o.x + x, y: o.y + 2 });
    const [[id]] = placed(game), before = a.p.bag.sapling || 0;
    game.nodes.set(id, { ...game.nodes.get(id), a: 20, t: clock.now });
    game.rand = () => roll; clock.advance(1100);
    a.send({ t: 'clearnode', node: id });
    assert.equal((a.p.bag.sapling || 0) - before, back);
    assert.equal(a.p.bag.wood || 0, 0);
    assert.equal(game.nodes.has(id), false);
    assert.equal(nodeById(id), null);
  }
});

test('광맥 탐사기: 랜덤 광맥을 만들고, 저장 후에도 남고, 부술 수 있다', () => {
  const { game, store, a, o, clock } = world('광부');
  a.p.bag.prospector = 3;
  for (const [n, roll, kind] of [[3, 0.1, 'rock'], [4, 0.6, 'coal'], [5, 0.95, 'ore']]) {
    game.rand = () => roll; clock.advance(1100);
    a.send({ t: 'prospect', x: o.x + n, y: o.y + 2 });
    assert.equal(nodeAtTile(o.x + n, o.y + 2).kind, kind);
  }
  assert.equal(a.p.bag.prospector, undefined);
  game.flush();
  resetPlanted();
  const g2 = new (game.constructor)(store, [...store.rows.entries()]);
  assert.equal(g2.nodes.size >= 3, true);
  assert.equal(nodeAtTile(o.x + 5, o.y + 2).kind, 'ore');
  const id = nodeAtTile(o.x + 3, o.y + 2).id;
  clock.advance(1100);
  a.send({ t: 'clearnode', node: id });
  assert.equal(a.p.bag.stone, PROSPECT.startAmt);
  assert.equal(nodeById(id), null);
});

test('치토스 선물: 묘목·탐사기 빼고 자원 50개씩', () => {
  const g = GIFTS.find((x) => x.id === 'g20261222-cheetos-res50');
  assert.equal(g.give.wood, 50); assert.equal(g.give.bread, 50);
  assert.ok(!('sapling' in g.give) && !('prospector' in g.give) && !('gold' in g.give));
  resetPlanted();
  const { game, join } = setup(), a = join('치토스');
  assert.equal(a.p.bagLv, BAG_TIERS.length, '가방 최대');
  assert.ok(a.p.bag.iron >= 50 && game.capOf(a.p) >= bagCapFor(BAG_TIERS.length));
});

test('광맥 한도는 땅마다: 한 땅이 차도 다른 땅에는 놓을 수 있다', () => {
  resetPlanted();
  const { game, a, o, clock } = world('광맥왕');
  a.p.bag.prospector = 2;
  const fill = (ox, oy) => { for (let k = 0; k < PROSPECT.maxPerParcel; k++) game.nodes.set(nodeIdAt(ox + (k % 8), oy + 6 + Math.floor(k / 8)), { a: 1, t: 0, pl: 2, by: a.p.id }); };
  fill(o.x + 64, o.y);   // 다른 땅의 광맥 12개는 이 땅에 영향 없음
  game.rand = () => 0.1; clock.advance(1100);
  a.send({ t: 'prospect', x: o.x + 3, y: o.y + 2 });
  assert.equal(a.p.bag.prospector, 1, a.conn.errs().join('/'));
  fill(o.x, o.y);
  clock.advance(1100);
  a.send({ t: 'prospect', x: o.x + 4, y: o.y + 2 });
  assert.equal(a.p.bag.prospector, 1, '한 땅 12개를 넘으면 안 됨');
  assert.ok(a.conn.errs().some((e) => e.includes('한 땅에 광맥')));
});
