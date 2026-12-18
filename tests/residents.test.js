import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { RENT } from '../public/shared/data.js';
import { setup } from './helpers.js';

test('같이 살기: 동거인·세입자 제안/수락, 월세 자동 정산, 못 내면 계약 끝, 실내 위치 공유', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const o = join('집주인'), f = join('친구일'), g = join('친구이');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  game.parcels.set(pi, { o: 'p:' + o.p.id, b: [{ k: 'house', lv: 1, done: 0, own: o.p.id }, null, null, null] });
  const c = W.slotCenter(pi, 0);
  for (const x of [o, f, g]) teleport(x, c.x, c.y + 2);
  f.send({ t: 'enter', i: pi, s: 0 });
  assert.ok(f.conn.errs().some((e) => e.includes('들어갈 수 없')));
  // 세입자: 하루마다 10골드
  o.send({ t: 'resoffer', i: pi, s: 0, name: '친구일', k: 'tenant', rent: 10, per: 1 });
  const off = f.conn.last('resoffer').o;
  f.p.gold = 25; o.p.gold = 0;
  f.send({ t: 'resaccept', id: off.id });
  assert.equal(f.p.gold, 15); assert.equal(o.p.gold, 10);
  assert.equal(game.parcels.get(pi).b[0].rs[0].k, 'tenant');
  clock.advance(1100);
  f.send({ t: 'enter', i: pi, s: 0 });
  assert.ok(f.conn.last('in').edit, '세입자도 꾸밀 수 있음');
  // 동거인 (무료)
  o.send({ t: 'resoffer', i: pi, s: 0, name: '친구이', k: 'mate' });
  g.send({ t: 'resaccept', id: g.conn.last('resoffer').o.id });
  assert.equal(game.parcels.get(pi).b[0].rs.length, 2);
  g.send({ t: 'enter', i: pi, s: 0 });
  // 실내 위치는 안에 있는 사람에게만
  clock.advance(1100);
  f.send({ t: 'ipos', x: 1.5, z: -2, y: 0, yw: 0.5 });
  const ip = g.conn.last('ipos');
  assert.equal(ip.id, f.p.id); assert.equal(ip.x, 1.5);
  assert.equal(o.conn.last('ipos'), null, '밖에 있는 집주인에게는 안 감');
  // 하루 뒤 월세
  clock.advance(RENT.dayMs);
  game.processDue(clock.now);
  assert.equal(f.p.gold, 5); assert.equal(o.p.gold, 20);
  // 또 하루 뒤: 5골드밖에 없어 계약 끝 + 집에서 나감
  clock.advance(RENT.dayMs);
  game.processDue(clock.now);
  assert.equal(game.parcels.get(pi).b[0].rs.length, 1);
  assert.equal(f.conn.att.in, null);
  // 집주인이 동거인 내보내기
  clock.advance(1100);
  o.send({ t: 'reskick', i: pi, s: 0, p: g.p.id });
  assert.equal(game.parcels.get(pi).b[0].rs, undefined);
});
