import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { setup, addCitizens, twoNations } from './helpers.js';

function nation() {
  const t = setup(); const [A] = twoNations(t); addCitizens(t, A.n, 2);
  const [, x, y] = A.n.members.map((id) => t.game.players.get(id));
  const conn = (p) => t.game.online.get(p.id);
  const send = (p, m) => t.game.message(conn(p), JSON.stringify(m), t.clock.now);
  const err = (p) => conn(p).errs().at(-1);
  const atPalace = (p) => { const c = W.parcelCenter(A.n.capital); conn(p).att.mv = { fx: c.x, fy: c.y + 2, tx: c.x, ty: c.y + 2, t0: t.clock.now, sp: 4 }; };
  return { t, A, x, y, send, err, atPalace };
}

test('왕위 물려주기: 황제만, 물려준 뒤에는 떠나도 새 황제 유지', () => {
  const { t, A, x, y, send, err } = nation(), king = A.pl.p;
  send(x, { t: 'abdicate', p: y.id });
  assert.match(err(x), /황제만/);
  A.pl.send({ t: 'abdicate', p: x.id });
  assert.equal(A.n.emperor, x.id);
  A.pl.send({ t: 'leave' });
  assert.equal(king.nation, null);
  assert.equal(t.game.nations.get(x.nation).emperor, x.id);
});

test('노예: 평민만, 상납을 다 하면 풀리고 그동안 못 떠남', () => {
  const { A, x, y, send, err, atPalace } = nation();
  y.fame = 200;
  A.pl.send({ t: 'enslave', p: y.id, res: 'wood', n: 10, h: 1 });
  assert.match(A.pl.conn.errs().at(-1), /평민/);
  A.pl.send({ t: 'enslave', p: x.id, res: 'wood', n: 10, h: 1 });
  assert.equal(x.sl.amt, 10);
  send(x, { t: 'leave' });
  assert.match(err(x), /떠날 수 없/);
  assert.equal(x.nation, A.n.id);
  A.pl.send({ t: 'abdicate', p: x.id });
  assert.equal(A.n.emperor, A.pl.p.id, '노예에게는 못 물려줌');
  x.bag.wood = 4; atPalace(x); send(x, { t: 'tribute' });
  assert.equal(x.sl.paid, 4);
  x.bag.wood = 20; send(x, { t: 'tribute' });
  assert.equal(x.sl, undefined, '풀림');
  assert.equal(x.bag.wood, 14, '정한 만큼만');
});

test('노예: 기한을 넘기면 황제가 풀 때까지 남는다. 추방하면 사라진다', () => {
  const { t, A, x, y, send, err, atPalace } = nation();
  A.pl.send({ t: 'enslave', p: x.id, res: 'stone', n: 10, h: 1 });
  t.clock.advance(3600e3 + 1000);
  x.bag.stone = 20; atPalace(x); send(x, { t: 'tribute' });
  assert.match(err(x), /기한/);
  send(x, { t: 'leave' });
  assert.equal(x.nation, A.n.id);
  A.pl.send({ t: 'free', p: x.id });
  assert.equal(x.sl, undefined);
  A.pl.send({ t: 'enslave', p: y.id, res: 'stone', n: 10, h: 1 });
  A.pl.send({ t: 'kick', p: y.id });
  assert.equal(y.nation, null);
  assert.equal(y.sl, undefined);
});
