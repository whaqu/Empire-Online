// 정산고 업그레이드와 접속 안 했을 때 수익
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACTORY, NODES } from '../public/shared/data.js';
import { parcelCenter, parcelInfo } from '../public/shared/world.js';
import { setup } from './helpers.js';

function seller() {
  const t = setup(), a = t.join('장사꾼');
  let i = 100; while (!parcelInfo(i).buyable) i++;
  const c = parcelCenter(i); t.teleport(a, c.x, c.y);
  t.game.parcels.set(i, { o: 'p:' + a.p.id, b: [null, null, null, null], fx: { m: [[0, 0, 'field', 0, 'wheat', 0], [1, 0, 'sell', 0]], st: {}, t: t.clock.now } });
  return { t, a, i, pc: () => t.game.parcels.get(i) };
}

test('접속 중엔 100%, 나가 있으면 20%만', () => {
  const { t, a, pc } = seller();
  t.clock.advance(1000_000);
  t.game.close(a.conn, t.clock.now);
  const online = pc().fx.st.gold;
  assert.ok(online > 0);
  t.clock.advance(1000_000);
  t.join('장사꾼');
  const off = pc().fx.st.gold - online;
  assert.ok(Math.abs(off / online - FACTORY.offlineRate) < 0.01, `${off}/${online}`);
});

test('정산고: 판매대 땅에서 골드로 올리고 최대 20만, 한도를 넘지 않는다', () => {
  const { t, a, i, pc } = seller();
  a.p.gold = 200000;
  for (let k = 0; k < 4; k++) { t.clock.advance(1100); a.send({ t: 'fxsilo', i }); }
  assert.equal(pc().gl, 3, a.conn.errs().join('/'));
  assert.equal(a.p.gold, 200000 - FACTORY.goldUpCost.reduce((s, x) => s + x, 0));
  assert.equal(FACTORY.goldCaps[3], 200000);
});
