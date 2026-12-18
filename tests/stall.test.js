import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { STALL } from '../public/shared/data.js';
import { walkinGeo } from '../public/shared/interior.js';
import { setup } from './helpers.js';

test('가게: 아무 건물에 진열하고 사기, 수수료는 국고로, 거두기·철거하면 돌려받기', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const s = join('장사꾼'), b = join('손님'), e = join('황제님');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  // 내 땅의 창고(아무 건물)에서 장사
  game.parcels.set(pi, { o: 'p:' + s.p.id, b: [{ k: 'warehouse', lv: 1, done: 0, own: s.p.id, x: { sz: '1' } }, null, null, null] });
  const g = walkinGeo(pi, 0, game.parcels.get(pi).b[0]);
  teleport(s, g.door.x, g.door.y + 1); teleport(b, g.door.x + 0.5, g.door.y + 1);
  s.p.bag = { wood: 30 }; b.p.gold = 100; b.p.bag = {};
  // 남(손님)은 못 올림
  b.p.bag.stone = 5;
  b.send({ t: 'stallput', i: pi, s: 0, r: 'stone', n: 5, pr: 3 });
  assert.ok(b.conn.errs().some((x) => x.includes('올릴 수 없')));
  clock.advance(1100);
  s.send({ t: 'stallput', i: pi, s: 0, r: 'wood', n: 20, pr: 4 });
  const sl = game.parcels.get(pi).b[0].sl;
  assert.equal(sl.length, 1); assert.equal(sl[0].n, 20); assert.equal(s.p.bag.wood, 10);
  // 밖에 다 보이게 땅 정보로 퍼짐
  assert.equal(b.conn.last('pc').v.b[0].sl[0].pr, 4);
  b.send({ t: 'stallbuy', i: pi, s: 0, k: sl[0].id, n: 5 });
  assert.equal(b.p.gold, 80); assert.equal(b.p.bag.wood, 5); assert.equal(s.p.gold >= 20, true);
  // 멀리서는 못 삼
  clock.advance(1100);
  teleport(b, g.door.x + 20, g.door.y + 20);
  b.send({ t: 'stallbuy', i: pi, s: 0, k: sl[0].id, n: 1 });
  assert.ok(b.conn.errs().some((x) => x.includes('가까이')));
  // 거두기
  clock.advance(1100);
  s.send({ t: 'stalltake', i: pi, s: 0, k: sl[0].id });
  assert.equal(s.p.bag.wood, 25); assert.equal(game.parcels.get(pi).b[0].sl, undefined);
  // 다시 올리고 철거하면 돌려받음
  clock.advance(1100);
  s.send({ t: 'stallput', i: pi, s: 0, r: 'wood', n: 10, pr: 2 });
  clock.advance(1100);
  s.send({ t: 'demolish', i: pi, s: 0 });
  assert.equal(s.p.bag.wood, 25);

  // 나라 땅: 나라 사람 장사 → 수수료 국고, 황제는 국고 물건 판매
  let pj = pi + 1; while (!(W.parcelInfo(pj).buyable && !W.parcelInfo(pj).res) || game.parcels.has(pj)) pj++;
  const n = { id: 'n1', name: '테스트국', emperor: e.p.id, members: [e.p.id, s.p.id], stock: { iron: 50 }, gold: 0, garrison: { inf: 0, cav: 0, art: 0 }, train: [], capital: pj, color: '#c33', last: clock.now };
  game.nations.set('n1', { ...game.nations.get('n1'), ...n });
  e.p.nation = 'n1'; s.p.nation = 'n1';
  game.parcels.set(pj, { o: 'n:n1', b: [{ k: 'sawmill', lv: 1, done: 0, x: { sz: '1' } }, null, null, null] });
  const g2 = walkinGeo(pj, 0, game.parcels.get(pj).b[0]);
  for (const x of [s, b, e]) teleport(x, g2.door.x, g2.door.y + 1);
  // 손님(다른 나라 사람·무소속)도 공장에 들어갈 수 있음
  clock.advance(1100);
  b.send({ t: 'enter', i: pj, s: 0 });
  assert.ok(b.conn.last('in'), '공장 구경');
  s.p.bag = { plank: 10 };
  s.send({ t: 'stallput', i: pj, s: 0, r: 'plank', n: 10, pr: 100 });
  e.send({ t: 'stallput', i: pj, s: 0, r: 'iron', n: 20, pr: 10, nat: true });
  const sl2 = game.parcels.get(pj).b[0].sl;
  assert.equal(sl2.length, 2); assert.equal(game.nations.get('n1').stock.iron, 30);
  b.p.gold = 1000;
  s.p.gold = 0;
  clock.advance(1100);
  b.send({ t: 'stallbuy', i: pj, s: 0, k: sl2[0].id, n: 1 });   // 건물 안에서 사기
  assert.equal(s.p.gold, 100 - Math.floor(100 * STALL.fee));
  assert.equal(game.nations.get('n1').gold, Math.floor(100 * STALL.fee));
  clock.advance(1100);
  b.send({ t: 'stallbuy', i: pj, s: 0, k: sl2[1].id, n: 3 });
  assert.equal(game.nations.get('n1').gold, Math.floor(100 * STALL.fee) + 30, '국고 물건 값은 수수료 없이 국고로');
  // 남의 집은 여전히 못 들어감
  let pk = pj + 1; while (!(W.parcelInfo(pk).buyable && !W.parcelInfo(pk).res) || game.parcels.has(pk)) pk++;
  game.parcels.set(pk, { o: 'p:' + s.p.id, b: [{ k: 'house', lv: 1, done: 0, own: s.p.id, x: { sz: '1' } }, null, null, null] });
  const g3 = walkinGeo(pk, 0, game.parcels.get(pk).b[0]);
  clock.advance(1100);
  b.send({ t: 'exit' });
  teleport(b, g3.door.x, g3.door.y + 0.3);
  clock.advance(1100);
  b.send({ t: 'enter', i: pk, s: 0 });
  assert.ok(b.conn.errs().some((x) => x.includes('들어갈 수 없')));
});

test('지은 사람 이름이 건물에 남는다', () => {
  const t = setup(); const { game, join, teleport } = t;
  const a = join('목수');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  const c = W.slotCenter(pi, 0);
  teleport(a, c.x, c.y);
  a.p.bag = { wood: 100, stone: 100 };
  a.send({ t: 'build', i: pi, s: 0, k: 'house', size: '1' });
  const b = game.parcels.get(pi).b[0];
  assert.equal(b.bn, '목수'); assert.equal(b.by, a.p.id);
});
