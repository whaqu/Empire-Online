import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { EXCAVATOR } from '../public/shared/data.js';
import { MERCHANT } from '../public/shared/travel.js';
import { clearable } from '../public/shared/excavator.js';
import { setup } from './helpers.js';

const none = () => false;
const count = (i) => clearable(i, null, none).length;
// 나무·바위가 있는 땅이 가로로 5곳 이어진 곳
function strip() {
  const ok = (i) => W.parcelInfo(i).buyable && count(i) > 0;
  for (let i = 0; i < 60000; i++) if ([0, 1, 2, 3, 4].every((k) => ok(i + k))) return [0, 1, 2, 3, 4].map((k) => i + k);
  throw new Error('자리 없음');
}

test('굴착기: 마차 상인에게서 1000골드에 빌려, 내 땅 4곳의 나무·바위를 한 번 치운다', () => {
  const t = setup(); const { game, join, teleport } = t;
  const a = join('굴착왕'), b = join('구경꾼');
  const land = strip();
  a.p.gold = 1500;
  a.send({ t: 'excbuy' });
  assert.match(a.conn.errs().at(-1), /마차 상인/);
  teleport(a, MERCHANT.x, MERCHANT.y);
  a.send({ t: 'excbuy' });
  assert.equal(a.p.gold, 1500 - EXCAVATOR.cost);
  assert.equal(a.conn.last('me').exc, 1);
  a.send({ t: 'excbuy' });
  assert.match(a.conn.errs().at(-1), /이미/);
  const c = W.parcelCenter(land[0]);
  teleport(a, c.x, c.y);
  a.send({ t: 'excuse', i: land[0] });
  assert.match(a.conn.errs().at(-1), /내 땅/);
  assert.equal(a.p.exc, 1, '못 쓰면 그대로 남는다');
  for (const i of land) game.parcels.set(i, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  const before = land.map((i) => clearable(i, game.parcels.get(i), (id) => game.nodeGone(id)).length);
  a.send({ t: 'excuse', i: land[0] });
  const after = land.map((i) => clearable(i, game.parcels.get(i), (id) => game.nodeGone(id)).length);
  assert.deepEqual(after, [0, 0, 0, 0, before[4]], a.conn.errs().join('/'));
  assert.equal(a.p.exc, 0, '1회용');
  assert.equal(b.conn.last('clear').gone.length, before.slice(0, 4).reduce((s, v) => s + v, 0));
  a.send({ t: 'excuse', i: land[0] });
  assert.match(a.conn.errs().at(-1), /빌린 굴착기가 없어요/);
});
