import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { RAIL } from '../public/shared/data.js';
import { railNet, lineWith, stopStation, carToWorld, worldToCar } from '../public/shared/rail.js';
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

test('기차 타기: 역에 섰을 때 타고 내린다, 타는 중엔 못 걷고, 끊기면 역에 내려 준다', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('승객');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || game.parcels.has(pi)) pi++;
  const o = W.parcelOrigin(pi);
  let row = -1;
  for (let y = 0; y < 8 && row < 0; y++) { let ok = true; for (let x = 0; x < 8; x++) if (!W.walkable(o.x + x + 0.5, o.y + y + 0.5)) ok = false; if (ok) row = y; }
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [null, null, null, null], fx: { m: [[0, row, 'station', 0, 'load', clock.now], ...[1, 2, 3, 4, 5, 6].map((x) => [x, row, 'rail', 0]), [7, row, 'station', 0, 'unload', clock.now]], st: {}, t: clock.now } });
  const line = lineWith(railNet(game.parcels), { x: o.x, y: o.y + row });
  assert.ok(line);
  const st = { x: o.x, y: o.y + row }, far = { x: o.x + 7, y: o.y + row };
  const waitFor = (s) => { let n = 0; while (!(stopStation(line, clock.now / 1000)?.x === s.x) && n++ < 400) clock.advance(500); };
  const gone = () => { let n = 0; while (stopStation(line, clock.now / 1000) && n++ < 400) clock.advance(500); };
  teleport(a, st.x + 0.5, st.y + 0.5);
  gone();
  a.send({ t: 'board', x: st.x, y: st.y });
  assert.match(a.conn.errs().at(-1), /아직/);
  waitFor(st);
  a.send({ t: 'board', x: st.x, y: st.y });
  assert.deepEqual(a.conn.att.tr, st, a.conn.errs().join('/'));
  assert.deepEqual(a.conn.last('pl').p.tr, st);
  const mv = JSON.stringify(a.conn.att.mv);
  a.send({ t: 'move', x: st.x + 3, y: st.y + 0.5, tx: st.x + 3, ty: st.y + 0.5 });
  assert.equal(JSON.stringify(a.conn.att.mv), mv, '타는 중엔 안 움직임');
  gone(); clock.advance(1500);
  if (!stopStation(line, clock.now / 1000)) { a.send({ t: 'alight' }); assert.ok(a.conn.att.tr, '달리는 중엔 못 내림'); }
  waitFor(far);
  a.send({ t: 'alight' });
  assert.equal(a.conn.att.tr, null);
  assert.ok(Math.hypot(a.conn.att.mv.fx - far.x - 0.5, a.conn.att.mv.fy - far.y - 0.5) < 4, '건너편 역에 내림');
  // 타고 있다가 접속이 끊기면 가까운 역에 내려 저장
  waitFor(far);
  a.send({ t: 'board', x: far.x, y: far.y });
  gone();
  const p = a.p;
  game.close(a.conn, clock.now);
  assert.equal(a.conn.att.tr, null);
  assert.ok([st, far].some((s) => Math.hypot(p.x - s.x - 0.5, p.y - s.y - 0.5) < 4));
});

test('기차 자리: 앉고 일어서기, 같은 자리는 한 사람만, 내리면 풀림', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('앉는이'), b = join('옆사람');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || game.parcels.has(pi)) pi++;
  const o = W.parcelOrigin(pi);
  let row = -1;
  for (let y = 0; y < 8 && row < 0; y++) { let ok = true; for (let x = 0; x < 8; x++) if (!W.walkable(o.x + x + 0.5, o.y + y + 0.5)) ok = false; if (ok) row = y; }
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [null, null, null, null], fx: { m: [[0, row, 'station', 0, 'load', clock.now], ...[1, 2, 3, 4, 5, 6].map((x) => [x, row, 'rail', 0]), [7, row, 'station', 0, 'unload', clock.now]], st: {}, t: clock.now } });
  const st = { x: o.x, y: o.y + row };
  const line = lineWith(railNet(game.parcels), st);
  a.send({ t: 'seat', k: 0 });
  assert.equal(a.conn.att.seat ?? null, null, '안 탔으면 못 앉음');
  let n = 0; while (stopStation(line, clock.now / 1000)?.x !== st.x && n++ < 400) clock.advance(500);
  for (const q of [a, b]) { teleport(q, st.x + 0.5, st.y + 0.5); q.send({ t: 'board', x: st.x, y: st.y }); assert.ok(q.conn.att.tr, q.conn.errs().join('/')); }
  clock.advance(1100);
  a.send({ t: 'seat', k: 2 });
  assert.equal(a.conn.att.seat, 2);
  assert.equal(b.conn.last('pl').p.seat, 2, '다른 사람에게도 보임');
  b.send({ t: 'seat', k: 2 });
  assert.match(b.conn.errs().at(-1), /앉은 자리/);
  b.send({ t: 'seat', k: 99 });
  assert.equal(b.conn.att.seat ?? null, null);
  clock.advance(1100);
  a.send({ t: 'seat', k: null });
  assert.equal(a.conn.att.seat, null);
  b.send({ t: 'seat', k: 2 });
  assert.equal(b.conn.att.seat, 2);
  n = 0; while (!stopStation(line, clock.now / 1000) && n++ < 400) clock.advance(500);
  b.send({ t: 'alight' });
  assert.equal(b.conn.att.seat, null);
  assert.equal(a.conn.last('pl').p.seat, null);
});

test('객차 좌표: 세상 ↔ 객차 변환이 서로 맞다', () => {
  const car = { x: 10, y: 20, ang: 0.7 };
  const w = carToWorld(car, 0.3, -0.9), q = worldToCar(car, w.x - car.x, w.y - car.y);
  assert.ok(Math.abs(q.x - 0.3) < 1e-9 && Math.abs(q.z + 0.9) < 1e-9);
});
