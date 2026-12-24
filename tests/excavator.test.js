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

test('굴착기: 마차 상인에게서 여러 대를 빌리고, 고른 땅(최대 4곳)만 나무·바위·광맥까지 민다', () => {
  const t = setup(); const { game, join, teleport } = t;
  const a = join('굴착왕'), b = join('구경꾼');
  const land = strip();
  a.p.gold = 6500;
  a.send({ t: 'excbuy', n: 1 });
  assert.match(a.conn.errs().at(-1), /마차 상인/);
  teleport(a, MERCHANT.x, MERCHANT.y);
  a.send({ t: 'excbuy', n: 5 });
  assert.equal(a.p.gold, 6500 - 5 * EXCAVATOR.cost);
  a.send({ t: 'excbuy' });
  assert.equal(a.conn.last('me').exc, 6, '한 번에 여러 대');
  a.send({ t: 'excbuy', n: 15 });
  assert.match(a.conn.errs().at(-1), /20대까지/);
  const c = W.parcelCenter(land[0]);
  teleport(a, c.x, c.y);
  a.send({ t: 'excuse', list: [land[0]] });
  assert.match(a.conn.errs().at(-1), /내 땅/);
  assert.equal(a.p.exc, 6, '못 쓰면 그대로');
  for (const i of land) game.parcels.set(i, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  const left = () => land.map((i) => clearable(i, game.parcels.get(i), (id) => game.nodeGone(id)).length);
  const before = left();
  a.send({ t: 'excuse', list: land });
  assert.deepEqual(left(), before, '5곳은 안 됨');
  const pick = [land[0], land[2], land[4]];   // 떨어진 땅도 골라서
  a.send({ t: 'excuse', list: pick });
  assert.deepEqual(left(), [0, before[1], 0, before[3], 0], a.conn.errs().join('/'));
  assert.equal(a.p.exc, 5);
  assert.equal(game.parcels.get(land[0]).clr, 1, '덤불·자갈도 밀린 땅');
  assert.equal(game.parcels.get(land[1]).clr, undefined);
  assert.equal(b.conn.last('clear').gone.length, before[0] + before[2] + before[4]);
  t.clock.advance(5000);
  a.send({ t: 'excuse', list: [land[0]] });
  assert.match(a.conn.errs().at(-1), /이미 다 민/);
  assert.equal(a.p.exc, 5);
});

test('굴착기: 광맥도 밀지만 채굴기가 올라간 칸은 남긴다', () => {
  const i = strip()[0], o = W.parcelOrigin(i);
  const all = clearable(i, null, none), n = all[0], t = W.nodeTile(n.id);
  const v = { fx: { m: [[t.x - o.x, t.y - o.y, 'drill', 0]] } };
  assert.equal(clearable(i, v, none).length, all.length - 1);
});
