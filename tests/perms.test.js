import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { NATION } from '../public/shared/data.js';
import { hasPerm } from '../public/shared/perms.js';
import { walkinGeo } from '../public/shared/interior.js';
import { setup } from './helpers.js';

function world() {
  const t = setup(), { game, join } = t;
  const e = join('황제'), a = join('백성갑'), b = join('백성을');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  const n = { id: 'nP', name: '권한국', emperor: e.p.id, members: [e.p.id, a.p.id, b.p.id], wars: {}, peace: {}, color: '#fff', gold: 1000, stock: { plank: 500, stone: 500 }, capital: pi, garrison: {}, train: [], open: true, req: {} };
  game.nations.set('nP', n);
  for (const x of [e, a, b]) x.p.nation = 'nP';
  return { ...t, e, a, b, n, pi };
}
const tick = (t) => t.clock.advance(1600);
const rankMin = (r) => NATION.ranks[r].min;

test('직급 권한: 처음엔 예전 그대로, 황제만 바꾸고 바꾼 대로 판정', () => {
  const t = world(), { e, a, n } = t;
  a.p.fame = rankMin(2);
  assert.ok(hasPerm(n, a.p.id, a.p.fame, 'build'));
  assert.ok(!hasPerm(n, a.p.id, a.p.fame, 'treasury'));
  tick(t); a.send({ t: 'treaswd', gold: 100 });
  assert.equal(n.gold, 1000);
  tick(t); a.send({ t: 'perm', r: 2, k: 'treasury', on: true });
  assert.ok(!n.perm, '황제만 바꿈');
  e.send({ t: 'perm', r: 2, k: 'treasury', on: true });
  e.send({ t: 'perm', r: 2, k: 'build', on: false });
  const g = a.p.gold;
  tick(t); a.send({ t: 'treaswd', gold: 100 });
  assert.equal(a.p.gold, g + 100);
  assert.ok(!hasPerm(n, a.p.id, a.p.fame, 'build'));
  assert.ok(hasPerm(n, e.p.id, 0, 'build'), '황제는 항상');
});

test('직급 권한: 추방은 낮은 직급만, 노예는 권한 없음', () => {
  const t = world(), { e, a, b, n, game } = t;
  e.send({ t: 'perm', r: 2, k: 'members', on: true });
  a.p.fame = rankMin(2); b.p.fame = rankMin(3);
  tick(t); a.send({ t: 'kick', p: b.p.id });
  assert.ok(n.members.includes(b.p.id));
  tick(t); a.send({ t: 'kick', p: e.p.id });
  assert.ok(n.members.includes(e.p.id));
  b.p.fame = 0;
  tick(t); a.send({ t: 'kick', p: b.p.id });
  assert.ok(!n.members.includes(b.p.id), a.conn.errs().join('/'));
  e.send({ t: 'perm', r: 0, k: 'build', on: true });
  assert.ok(game.can(a.p, n, 'build'));
  a.p.fame = 0;
  assert.ok(game.can(a.p, n, 'build'));
  a.p.sl = { n: n.id, res: 'wood', amt: 10, paid: 0, until: t.clock.now + 1e6 };
  assert.ok(!game.can(a.p, n, 'build'));
});

test('궁전 벽 앞에서 골드 기부가 된다 (큰 건물은 칸 중심까지 못 감)', () => {
  const t = world(), { e, a, n, pi, game, teleport } = t;
  const b = { k: 'capital', lv: 1, done: 0, x: { sz: 'all' } };
  game.parcels.set(pi, { o: 'n:nP', b: [b, { k: 'part', ref: 0 }, { k: 'part', ref: 0 }, { k: 'part', ref: 0 }] });
  const g = walkinGeo(pi, 0, b);
  a.p.gold = 500;
  for (const [x, y] of [[g.door.x, g.door.y + 0.5], [g.cx + g.hw + 0.5, g.cy], [g.cx, g.cy - g.hd - 0.5]]) {
    teleport(a, x, y);
    const before = n.gold;
    tick(t); a.send({ t: 'donate', res: {}, gold: 10 });
    assert.equal(n.gold, before + 10, a.conn.errs().join('/'));
  }
  teleport(a, g.door.x, g.door.y + 12);
  const before = n.gold;
  tick(t); a.send({ t: 'donate', res: {}, gold: 10 });
  assert.equal(n.gold, before, '멀면 안 됨');
  void e;
});
