import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { CROPS, FARM } from '../public/shared/data.js';
import { solve } from '../public/shared/factory.js';
import { setup } from './helpers.js';

test('농사: 밭 놓고 심고, 다 자라면 거두고, 앞에 상자가 있으면 자동 농장', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('농부');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || game.parcels.has(pi)) pi++;
  const c = W.parcelCenter(pi); teleport(a, c.x, c.y);
  a.p.gold = 1000; a.send({ t: 'land', i: pi });
  a.p.bag = { wood: 20, plank: 20 };
  // 빈 칸 찾기 (물·건물 없음)
  const o = W.parcelOrigin(pi);
  const free = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) if (W.walkable(o.x + x + 0.5, o.y + y + 0.5) && W.walkable(o.x + x + 1.5, o.y + y + 0.5)) free.push([x, y]);
  const [fx0, fy0] = free[0];
  clock.advance(1100);
  a.send({ t: 'fxput', i: pi, x: fx0, y: fy0, k: 'field', d: 0 });
  assert.ok(game.parcels.get(pi).fx, a.conn.errs().join('/'));
  assert.ok(W.walkable(o.x + fx0 + 0.5, o.y + fy0 + 0.5), '밭은 지나갈 수 있음');
  const g0 = a.p.gold;
  a.send({ t: 'plant', i: pi, x: fx0, y: fy0, c: 'wheat' });
  assert.equal(a.p.gold, g0 - CROPS.wheat.seed);
  a.send({ t: 'harvest', i: pi });
  assert.ok(a.conn.errs().some((e) => e.includes('다 자란')), '아직 안 자람');
  clock.advance(CROPS.wheat.grow * 1000 + 10);
  a.p.bag = {};
  a.send({ t: 'harvest', i: pi });
  assert.equal(a.p.bag.wheat, CROPS.wheat.yield);
  // 앞에 상자 → 자동
  clock.advance(1100);
  a.p.bag.plank = 20;
  a.send({ t: 'fxput', i: pi, x: fx0 + 1, y: fy0, k: 'box', d: 0 });
  const s = solve(game.parcels.get(pi).fx, () => null);
  assert.ok(Math.abs(s.store.wheat - CROPS.wheat.yield / CROPS.wheat.grow * FARM.autoMult) < 1e-9, '자동 수확 흐름');
  const s2 = solve(game.parcels.get(pi).fx, () => null, { grow: 1 + FARM.farmBoost });
  assert.ok(s2.store.wheat > s.store.wheat, '농가 보너스');
});
