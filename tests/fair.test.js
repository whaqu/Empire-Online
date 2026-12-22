import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { NATION, WAR, UNITS, CATCHUP, gatherAmount, gatherSecs } from '../public/shared/data.js';
import { walkinGeo } from '../public/shared/interior.js';
import { counterMult } from '../server/war.js';
import { setup, addCitizens, twoNations, passShield, halfPalace } from './helpers.js';

const run = (t, sec) => { for (let k = 0; k < sec; k++) { t.clock.advance(1000); t.game.alarm(t.clock.now); } };

test('보호: 세워진 지 1시간이 안 되면, 접속 3명 이하면 출격할 수 없다. 4명이면 된다', () => {
  const t = setup(), { game, clock } = t;
  const [A, B] = twoNations(t);
  addCitizens(t, B.n, 3);   // 황제까지 4명 접속
  A.pl.send({ t: 'war', n: B.n.id });
  A.n.garrison.inf = 30;
  clock.advance(59 * 60000);
  A.pl.send({ t: 'sortie', u: { inf: 10 }, ti: B.pi });
  assert.equal(game.armies.size, 0); assert.ok(A.pl.conn.errs().at(-1).includes('1시간'));
  clock.advance(61000);
  const [x] = game.online.keys(); void x;
  const c = game.online.get(B.n.members[3]); game.close(c, clock.now);   // 3명
  A.pl.send({ t: 'sortie', u: { inf: 10 }, ti: B.pi });
  assert.equal(game.armies.size, 0); assert.ok(A.pl.conn.errs().at(-1).includes('3명 이하'));
  A.pl.send({ t: 'attack', n: B.n.id, army: { inf: 10 } });
  assert.equal(game.armies.size, 0, '다른 공격 명령도 같은 규칙'); assert.equal(A.n.garrison.inf, 30, '병사 그대로');
  addCitizens(t, B.n, 1);
  A.pl.send({ t: 'sortie', u: { inf: 10 }, ti: B.pi });
  assert.equal(game.armies.size, 1);
});

test('가던 군대: 잠깐 끊긴 것은 봐주고, 30초 넘게 3명 이하면 돌아온다 (점령 안 됨)', () => {
  const t = setup(), { game, clock } = t;
  const [A, B] = twoNations(t); addCitizens(t, B.n, 3);
  A.pl.send({ t: 'war', n: B.n.id }); passShield(t);
  A.n.garrison.inf = 30;
  A.pl.send({ t: 'sortie', u: { inf: 30 }, ti: B.pi });
  const a = [...game.armies.values()][0];
  game.close(game.online.get(B.n.members[3]), clock.now);
  run(t, 5); assert.equal(a.st, 'go');
  run(t, NATION.onlineGraceSec);
  assert.equal(a.st, 'back');
  run(t, 400);
  assert.ok(game.nations.has(B.n.id)); assert.equal(A.n.garrison.inf, 30, '병사는 살아 돌아옴');
});

test('쉬고 온 보너스: 쉰 시간의 1/8, 최대 1시간, 잠깐 나간 것은 안 쌓임, 캔 만큼 줄어든다', () => {
  const t = setup(), { game, clock, join } = t;
  const a = join('쉰이'); a.p.rest = 0;
  const again = () => { game.close(a.conn, clock.now); };
  again(); clock.advance(5 * 60000); let b = join('쉰이'); assert.equal(b.p.rest || 0, 0);
  game.close(b.conn, clock.now); clock.advance(4 * 3600e3); b = join('쉰이'); assert.equal(b.p.rest, 1800);
  game.close(b.conn, clock.now); clock.advance(100 * 3600e3); b = join('쉰이'); assert.equal(b.p.rest, CATCHUP.restMaxSec);
  assert.equal(gatherAmount(2, 10, 0), 20); assert.equal(gatherAmount(2, 10, 100), 30); assert.equal(gatherAmount(2, 10, 4), 24);
  for (const [r, g, s] of [[1.6, 30, 0], [1.6, 30, 5], [1.6, 30, 999]]) assert.ok(Math.abs(gatherAmount(r, gatherSecs(r, g, s), s) - g) < 1e-9);
  // 실제로 캐기
  let nd = null; for (let cx = 0; cx < 8 && !nd; cx++) for (let cy = 0; cy < 8 && !nd; cy++) nd = W.chunk(cx, cy).nodes.find((n) => n.kind === 'tree' && W.walkable(n.x, n.y + 1));
  b.p.bag = {}; b.p.rest = 100; t.teleport(b, nd.x, nd.y + 1); clock.advance(1100);
  b.send({ t: 'gather', node: nd.id }); clock.advance(5000); b.send({ t: 'stop' });
  assert.ok((b.p.bag.wood || 0) >= Math.floor(1.6 * 5 * 1.5)); assert.equal(b.p.rest, 95);
});

test('훈련: 병영 단계가 높으면 빠르고, 군대가 크면 느리고, 약한 나라는 빠르다', () => {
  const t = setup(), { game, clock } = t;
  const [A, B] = twoNations(t);
  assert.equal(game.trainMult(A.n, clock.now), 1);
  B.n.garrison.inf = 250;
  assert.equal(game.trainMult(B.n, clock.now), 2, '250명이면 2배 느림');
  assert.equal(game.trainMult(A.n, clock.now), CATCHUP.weakTrain, '약한 나라는 빠름');
  halfPalace(game, A.pi);
  const s = game.parcels.get(A.pi).b.findIndex((b) => !b);
  game.parcels.get(A.pi).b[s] = { k: 'barracks', lv: 3, done: 0, x: { sz: '1' } };
  assert.ok(game.trainMult(A.n, clock.now) < 0.3);
  A.n.gold = 1000; A.n.stock.iron = 100;
  A.pl.send({ t: 'train', u: 'inf', n: 10 });
  const q = A.n.train[0]; clock.advance(q.per * 10 + 10); game.settleNation(A.n, clock.now);
  assert.equal(A.n.garrison.inf, 10);
});

test('상성: 필드 전투에서도 보병 > 기병 > 포병 > 보병, 같은 값이면 어느 병종도 압도적이지 않다', () => {
  const hp = (k) => ({ [k]: 100 });
  assert.ok(counterMult({ inf: 5 }, hp('cav')) > 1.5); assert.ok(counterMult({ cav: 5 }, hp('inf')) < 0.7);
  assert.ok(counterMult({ cav: 5 }, hp('art')) > 1.5); assert.ok(counterMult({ art: 5 }, hp('inf')) > 1.5);
  assert.equal(counterMult({ inf: 5 }, hp('inf')), 1);
  const val = { gold: 1, iron: 12, plank: 6, parts: 30 };
  const str = (k) => { const u = UNITS[k], c = Object.entries(u.cost).reduce((s, [r, n]) => s + val[r] * n, 0); return u.atk * u.hp / (c * c); };
  const v = ['inf', 'cav', 'art'].map(str);
  assert.ok(Math.max(...v) / Math.min(...v) < 1.2, '같은 값어치: ' + v.map((x) => x.toFixed(3)));
});

test('건물 안에 사람이 있을 때 철거되면 밖으로 나오고 서버 오류가 없다', () => {
  const t = setup(), { game, clock, join, teleport } = t;
  const a = join('집주인'), b = join('손님');
  let i = 1500; while (!(W.parcelInfo(i).buyable && !W.parcelInfo(i).res)) i++;
  game.parcels.set(i, { o: 'p:' + a.p.id, b: [{ k: 'shop', lv: 1, done: 0, x: { sz: '1' }, own: a.p.id }, null, null, null] });
  const d = walkinGeo(i, 0, game.parcels.get(i).b[0]).door;
  teleport(b, d.x, d.y + 0.5); b.send({ t: 'enter', i, s: 0 });
  assert.ok(b.conn.att.in);
  a.send({ t: 'demolish', i, s: 0 });
  assert.equal(b.conn.att.in, null); assert.ok(b.conn.last('out'));
  clock.advance(1000); b.send({ t: 'ipos', x: 0, z: 0, y: 0, yw: 0 });
});
