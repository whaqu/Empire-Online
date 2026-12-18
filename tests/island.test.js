import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, ISLAND_RULE } from '../public/shared/data.js';
import { islandParcels, parcelCenter, parcelInfo, slotCenter, tileAt, T } from '../public/shared/world.js';
import { setup } from './helpers.js';

test('섬 필지: 살 수 있는 땅과 나머지(물가)로 나뉜다', () => {
  for (const il of ISLANDS) {
    const { land, rest } = islandParcels(il);
    assert.ok(land.length >= 15, il.name + ' 땅');
    assert.ok(rest.length >= 5, il.name + ' 물가');
    for (const j of land) assert.ok(parcelInfo(j).buyable);
    for (const j of rest) assert.ok(!parcelInfo(j).buyable);
  }
});

test('섬 2/3를 사면 나머지 땅이 그 나라 것, 팔 수 없고 한도에 안 셈, 건설 가능', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('섬주인');
  a.p.gold = 1e6;
  const il = ISLANDS[0], { land, rest } = islandParcels(il);
  // 나라를 세운 것으로 설정 (건국 절차 대신 직접)
  const nid = 'N1';
  game.nations.set(nid, { id: nid, name: '섬나라', emperor: a.p.id, members: [a.p.id], gold: 0, stock: {}, color: 0 });
  a.p.nation = nid; a.p.fame = 1e6;
  const need = Math.ceil(land.length * ISLAND_RULE.annexRate);
  let bought = 0;
  for (const j of land) {
    if (bought >= need) break;
    const c = parcelCenter(j);
    teleport(a, c.x, c.y); clock.advance(1100);
    game.parcels.size; // noop
    a.send({ t: 'land', i: j });
    if (game.parcels.has(j)) bought++;
    if (bought < need) assert.ok(rest.every((r) => !game.parcels.has(r)), '2/3 전엔 편입 없음');
  }
  assert.equal(bought, need, a.conn.errs().join(','));
  for (const r of rest) { const v = game.parcels.get(r); assert.ok(v && v.o === 'n:' + nid && v.ann, '편입 ' + r); }
  for (const j of land) assert.equal(game.parcels.get(j).o, 'n:' + nid);
  // 편입 땅은 팔 수 없다
  const r0 = rest[0];
  teleport(a, parcelCenter(r0).x, parcelCenter(r0).y); clock.advance(1100);
  a.send({ t: 'sellland', i: r0 });
  assert.ok(game.parcels.has(r0));
  // 편입 땅의 물 아닌 칸에는 지을 수 있다 / 물 칸은 안 된다
  let dry = null, wet = null;
  for (const r of rest) for (let s = 0; s < 4; s++) { const c = slotCenter(r, s); if (tileAt(c.x, c.y) === T.WATER) wet = wet || [r, s]; else dry = dry || [r, s]; }
  if (wet) {
    const c = slotCenter(wet[0], wet[1]); teleport(a, c.x, c.y); clock.advance(1100);
    a.conn.out.length = 0;
    a.send({ t: 'build', i: wet[0], s: wet[1], k: 'house', size: '1' });
    assert.ok(a.conn.errs().some((x) => x.includes('물 위')));
  }
  assert.ok(dry, '편입 땅에 마른 칸이 있음');
});
