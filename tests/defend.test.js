import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { NATION, WAR, UNITS, HAND, powerReason } from '../public/shared/data.js';
import { setup, addCitizens, twoNations } from './helpers.js';

const run = (t, sec) => { for (let k = 0; k < sec; k++) { t.clock.advance(1000); t.game.alarm(t.clock.now); } };
function war(t) {
  const [A, B] = twoNations(t); addCitizens(t, B.n, 3);
  t.clock.advance(NATION.shieldMin * 60000 + 1000);
  return [A, B];
}

test('군사력이 비슷한 나라끼리만 선전포고·출격', () => {
  assert.equal(powerReason(0, 60), null); assert.equal(powerReason(700, 1000), null); assert.ok(powerReason(600, 1000));
  const t = setup(); t.game.anyPower = false;
  const [A, B] = war(t);
  A.n.garrison = { inf: 40, cav: 0, art: 0 }; B.n.garrison = { inf: 5, cav: 0, art: 0 };
  A.pl.send({ t: 'war', n: B.n.id });
  assert.match(A.pl.conn.errs().at(-1), /군사력/);
  assert.equal(A.n.wars[B.n.id], undefined);
  B.n.garrison.inf = 35;
  A.pl.send({ t: 'war', n: B.n.id });
  assert.ok(A.n.wars[B.n.id] !== undefined);
  t.clock.advance(NATION.warDelaySec * 1000 + 100);
  B.n.garrison.inf = 2;   // 그 뒤에 차이가 벌어지면 새로 출격 못 함
  A.pl.send({ t: 'sortie', u: { inf: 40 }, ti: B.pi });
  assert.match(A.pl.conn.errs().at(-1), /군사력/);
  assert.equal(t.game.armies.size, 0);
});

test('시민이 직접 적 군대를 물리친다: 가까이서, 간격 있게, 싸우는 동안 점령 멈춤', () => {
  const t = setup(); const { game, clock, teleport } = t;
  const [A, B] = war(t);
  let pj = B.pi + 1; while (!(W.parcelInfo(pj).buyable && !W.parcelInfo(pj).res) || game.parcels.has(pj)) pj++;
  game.parcels.set(pj, { o: 'n:' + B.n.id, b: [null, null, null, null] });
  A.pl.send({ t: 'war', n: B.n.id });
  clock.advance(NATION.warDelaySec * 1000 + 100);
  A.n.garrison = { inf: 6, cav: 0, art: 0 };
  A.pl.send({ t: 'sortie', u: { inf: 6 }, ti: pj });
  const a = [...game.armies.values()][0];
  run(t, Math.ceil(Math.hypot(a.mv.tx - a.mv.fx, a.mv.ty - a.mv.fy) / WAR.speed) + 3);
  assert.equal(a.st, 'hold');
  const me = B.pl, q = game.armyPos(a, clock.now), hp = () => a.hp.inf;
  teleport(me, q.x + HAND.range + 4, q.y);
  me.send({ t: 'strike', id: a.id });
  assert.match(me.conn.errs().at(-1), /가까이/);
  teleport(me, q.x + 1, q.y);
  const before = hp();
  me.send({ t: 'strike', id: a.id }); me.send({ t: 'strike', id: a.id });
  assert.equal(before - hp(), HAND.dmg, '간격 안에서는 한 번만');
  const cp = a.cp;
  run(t, 2);
  assert.equal(a.cp, cp, '점령 멈춤');
  A.pl.send({ t: 'strike', id: a.id });
  assert.ok(A.pl.conn.errs().length, '내 군대는 못 때림');
  for (let k = 0; k < 20 && game.armies.size; k++) { me.send({ t: 'strike', id: a.id }); run(t, 2); }
  assert.equal(game.armies.size, 0, '전멸');
  assert.equal(game.parcels.get(pj).o, 'n:' + B.n.id);
});
