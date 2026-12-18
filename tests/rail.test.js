import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { RAIL } from '../public/shared/data.js';
import { railNet } from '../public/shared/rail.js';
import { setup } from './helpers.js';

test('철도: 선로·역 두 개면 기차가 다니고, 보내기 역 창고 → 받기 역 창고', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('철도왕');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || game.parcels.has(pi)) pi++;
  const c = W.parcelCenter(pi); teleport(a, c.x, c.y);
  a.p.gold = 1000; a.send({ t: 'land', i: pi });
  const o = W.parcelOrigin(pi);
  // 걸을 수 있는 가로줄 찾기
  let row = -1;
  for (let y = 0; y < 8 && row < 0; y++) { let ok = true; for (let x = 0; x < 8; x++) if (!W.walkable(o.x + x + 0.5, o.y + y + 0.5)) ok = false; if (ok) row = y; }
  assert.ok(row >= 0);
  a.p.bag = { plank: 200, iron: 200, stone: 200 };
  const put = (x, k) => { clock.advance(150); a.send({ t: 'fxput', i: pi, x, y: row, k, d: 0 }); };
  put(0, 'station'); for (let x = 1; x < 7; x++) put(x, 'rail'); put(7, 'station');
  assert.equal(game.parcels.get(pi).fx.m.length, 8, a.conn.errs().join('/'));
  assert.ok(W.walkable(o.x + 3.5, o.y + row + 0.5), '선로는 밟고 지나감');
  const lines = railNet(game.parcels).filter((l) => l.T);
  assert.equal(lines.length, 1);
  // 받기 역으로 바꾸고, 보내기 역 땅에 짐 넣기 (같은 땅이라 시험용으로 st 직접)
  clock.advance(1100);
  a.send({ t: 'stmode', i: pi, x: 7, y: row });
  assert.equal(game.parcels.get(pi).fx.m.find((q) => q[0] === 7)[4], 'unload');
  // 다른 땅으로 보내기: 두 번째 땅 만들어 받기 역 옮기기는 생략, 같은 땅 안에서도 창고는 하나라 이동량 0 → 망만 확인
  const T = lines[0].T;
  assert.ok(T > 0 && T < 120, `한 바퀴 ${T}초`);
});

test('철도 화물: 다른 땅으로 실어 나름', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('화물왕');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res && W.parcelInfo(pi + 1).buyable)) pi++;
  const now = clock.now;
  const own = 'p:' + a.p.id;
  const row = (i, k0, k1) => [[0, 3, k0, 0, ...(k0 === 'station' ? ['load', now] : [])], ...[1, 2, 3, 4, 5, 6].map((x) => [x, 3, 'rail', 0]), [7, 3, k1, 0, ...(k1 === 'station' ? ['unload', now] : [])]];
  game.parcels.set(pi, { o: own, b: [null, null, null, null], fx: { m: [...row(pi, 'station', 'rail'), [0, 4, 'box', 0]], st: { wood: 100 }, t: now } });
  game.parcels.set(pi + 1, { o: own, b: [null, null, null, null], fx: { m: [...row(pi + 1, 'rail', 'station'), [7, 4, 'box', 0]], st: {}, t: now } });
  const line = railNet(game.parcels).find((l) => l.T);
  assert.equal(line.stations.length, 2);
  clock.advance(Math.ceil(line.T * 1000));
  const c = W.parcelCenter(pi + 1); teleport(a, c.x, c.y);
  a.p.bag = {};
  a.send({ t: 'fxtake', i: pi + 1 });
  assert.ok(Math.abs((a.p.bag.wood || 0) - RAIL.cap) <= 1, `한 바퀴에 ${RAIL.cap}개 → ${a.p.bag.wood}`);
  assert.ok(game.parcels.get(pi).fx.st.wood <= 100 - RAIL.cap + 1);
});
