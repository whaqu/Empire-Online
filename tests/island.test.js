import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, ISLAND_RULE } from '../public/shared/data.js';
import { islandParcels, islandSquare, waterTiles, sideParcels, setFilled, resetFilled, parcelCenter, parcelInfo, slotCenter, tileAt, T } from '../public/shared/world.js';
import { harborList } from '../public/shared/travel.js';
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
  const square = islandSquare(il), side = Math.sqrt(square.length);
  assert.ok(Number.isInteger(side));
  for (const j of land) assert.ok(square.includes(j));
  for (const r of square) { const v = game.parcels.get(r); assert.ok(v && v.o === 'n:' + nid && v.fill, '편입 ' + r); assert.equal(waterTiles(r), 0, '메워짐'); }
  for (const j of land) assert.equal(game.parcels.get(j).o, 'n:' + nid);
  // 편입 땅은 팔 수 없다
  const r0 = square.find((j) => !land.includes(j));
  teleport(a, parcelCenter(r0).x, parcelCenter(r0).y); clock.advance(1100);
  a.send({ t: 'sellland', i: r0 });
  assert.ok(game.parcels.has(r0));
  // 메운 땅에는 어디든 지을 수 있다 (물 칸이 없음)
  assert.ok(square.every((r) => [0, 1, 2, 3].every((q) => { const c = slotCenter(r, q); return tileAt(c.x, c.y) !== T.WATER; })));
});

test('물 메우기: 나라 땅에 맞붙은 물가를 국고로, 한도는 황제 레벨마다 10필지', () => {
  resetFilled();
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('간척왕');
  const n = { id: 'N2', name: '간척국', emperor: a.p.id, members: [a.p.id], gold: 1000, stock: { stone: 100 }, color: '#fff', wars: {}, peace: {}, capital: 0, garrison: {}, train: [], req: {} };
  game.nations.set('N2', n); a.p.nation = 'N2';
  assert.equal(game.landMax(n), 40);
  a.p.lv = 3;
  assert.equal(game.landMax(n), 60);
  let wet = 0;
  while (!(parcelInfo(wet).kind === 'water' && sideParcels(wet).some((j) => parcelInfo(j).buyable))) wet++;
  const next = sideParcels(wet).find((j) => parcelInfo(j).buyable);
  const c = parcelCenter(wet); teleport(a, c.x, c.y); clock.advance(1100);
  a.send({ t: 'fill', i: wet });
  assert.ok(!game.parcels.has(wet), '맞붙은 땅이 없으면 안 됨');
  game.parcels.set(next, { o: 'n:N2', b: [null, null, null, null] });
  clock.advance(1100); a.send({ t: 'fill', i: wet });
  assert.ok(game.parcels.get(wet)?.fill, a.conn.errs().join('/'));
  assert.equal(waterTiles(wet), 0);
  assert.equal(n.gold, 900); assert.equal(n.stock.stone, 60);
  resetFilled();
});

test('섬을 메워도 항구는 새 바닷가에, 뱃길은 물 위', () => {
  resetFilled();
  ISLANDS.forEach((il, k) => {
    for (const j of islandSquare(il)) setFilled(j);
    const h = harborList()[k];
    assert.notEqual(tileAt(h.isle.x, h.isle.y), T.WATER, il.name + ' 항구는 땅');
    for (let s = 0; s <= 1; s += 0.02) {
      const x = h.isleSea.x + (h.mainSea.x - h.isleSea.x) * s, y = h.isleSea.y + (h.mainSea.y - h.isleSea.y) * s;
      assert.equal(tileAt(x, y), T.WATER, `${il.name} 뱃길 ${s.toFixed(2)}`);
    }
  });
  resetFilled();
});

test('서버를 켤 때: 정사각형 밖에 남은 편입 물가는 없애고, 건물 있는 곳은 둔다', () => {
  resetFilled();
  const { game } = setup();
  const il = ISLANDS[0], { land, rest } = islandParcels(il), square = islandSquare(il);
  const out = [];
  for (let i = 0; out.length < 2; i++) if (!ISLANDS.some((x) => islandSquare(x).includes(i))) out.push(i);
  for (const j of [...land, ...rest.filter((r) => square.includes(r)), out[0]]) game.parcels.set(j, { o: 'n:N3', b: [null, null, null, null], ann: 1 });
  game.parcels.set(out[1], { o: 'n:N3', b: [{ k: 'house' }, null, null, null], ann: 1 });
  game.initFill();
  assert.ok(!game.parcels.has(out[0]), '빈 물가는 사라짐');
  assert.ok(game.parcels.has(out[1]), '건물 있는 곳은 남음');
  assert.deepEqual([...game.parcels.keys()].filter((i) => i !== out[1]).sort((a, b) => a - b), [...square].sort((a, b) => a - b));
  resetFilled();
});
