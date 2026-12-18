import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { NATION, WAR, UNITS } from '../public/shared/data.js';
import { setup } from './helpers.js';

function two(t) {
  const { game, join, teleport } = t;
  const mk = (name, nation, start) => {
    const pl = join(name);
    let pi = start; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || game.parcels.has(pi)) pi++;
    const c = W.parcelCenter(pi);
    teleport(pl, c.x, c.y);
    pl.p.gold = 5000;
    pl.send({ t: 'land', i: pi });
    Object.assign(pl.p.bag, NATION.foundCost);
    pl.send({ t: 'found', name: nation, i: pi });
    return { pl, pi, n: game.nations.get(pl.p.nation) };
  };
  return [mk('공격왕', '공격국', 1500), mk('수비왕', '수비국', 1700)];
}
const run = (t, sec) => { for (let k = 0; k < sec; k++) { t.clock.advance(1000); t.game.alarm(t.clock.now); } };

test('필드 전쟁: 적 땅 60초 점령, 성벽은 먼저 부숴야, 자동 포탑이 깎음, 돌아오면 수비군으로', () => {
  const t = setup(); const { game, clock } = t;
  const [A, B] = two(t);
  // 수비국 두 번째 땅 (궁전 아닌 땅)
  let pj = B.pi + 1; while (!(W.parcelInfo(pj).buyable && !W.parcelInfo(pj).res) || game.parcels.has(pj)) pj++;
  game.parcels.set(pj, { o: 'n:' + B.n.id, b: [{ k: 'wall', lv: 1, done: 0 }, null, null, null] });
  A.pl.send({ t: 'war', n: B.n.id });
  clock.advance(NATION.shieldMin * 60000 + NATION.warDelaySec * 1000 + 1000);
  A.n.garrison = { inf: 40, cav: 0, art: 0 };
  A.pl.send({ t: 'sortie', u: { inf: 40 }, ti: pj });
  const a = [...game.armies.values()][0];
  assert.ok(a, A.pl.conn.errs().join('/'));
  assert.equal(A.n.garrison.inf, 0);
  // 도착까지
  const d = Math.hypot(a.mv.tx - a.mv.fx, a.mv.ty - a.mv.fy) / WAR.speed;
  run(t, Math.ceil(d) + 1);
  assert.equal(a.st, 'hold');
  // 성벽이 있는 동안은 점령 안 됨
  run(t, 3);
  assert.equal(a.cp || 0, 0, '성벽 먼저');
  // 성벽 무너질 때까지 + 60초
  run(t, Math.ceil(WAR.wallHp / (40 * UNITS.inf.atk * WAR.atkRate)) + 2);
  assert.ok(!game.parcels.get(pj).b[0], '성벽 무너짐');
  run(t, WAR.captureSec + 1);
  assert.equal(game.parcels.get(pj).o, 'n:' + A.n.id, '점령');
  assert.equal(a.st, 'idle');
  // 돌아오기 → 수비군
  A.pl.send({ t: 'army', id: a.id, cmd: 'back' });
  run(t, 400);
  assert.equal(game.armies.size, 0);
  assert.equal(A.n.garrison.inf, 40);
});

test('자동 포탑·근위대·대포가 군대를 막는다', () => {
  const t = setup(); const { game, clock, teleport } = t;
  const [A, B] = two(t);
  A.pl.send({ t: 'war', n: B.n.id });
  clock.advance(NATION.shieldMin * 60000 + NATION.warDelaySec * 1000 + 1000);
  const cap = game.parcels.get(B.pi);
  const free = cap.b.map((b, s) => (b ? -1 : s)).filter((s) => s >= 0);
  cap.b[free[0]] = { k: 'tower', lv: 3, done: 0, x: { sz: '1' } };
  cap.b[free[1]] = { k: 'cannon', lv: 1, done: 0 };
  B.n.garrison = { inf: 0, cav: 0, art: 0 };
  A.n.garrison = { inf: 10, cav: 0, art: 0 };
  A.pl.send({ t: 'sortie', u: { inf: 10 }, ti: B.pi });
  const a = [...game.armies.values()][0];
  const d = Math.hypot(a.mv.tx - a.mv.fx, a.mv.ty - a.mv.fy) / WAR.speed;
  run(t, Math.ceil(d) - 3);
  // 대포 쏘기
  const c = W.slotCenter(B.pi, free[1]);
  teleport(B.pl, c.x + 1, c.y);
  const before = a.hp.inf;
  B.pl.send({ t: 'fire', i: B.pi, s: free[1] });
  assert.ok(a.hp.inf < before || !game.armies.has(a.id), B.pl.conn.errs().join('/'));
  run(t, 120);
  assert.equal(game.armies.size, 0, '포탑·대포에 전멸');
  assert.ok(game.nations.has(B.n.id));
});

test('섬: 일반 병력은 섬으로 출격 못 함 (병사 그대로)', async () => {
  const { ISLANDS } = await import('../public/shared/data.js');
  const t = setup(); const { game, clock } = t;
  const [A, B] = two(t);
  const il = ISLANDS[0];
  const ii = W.parcelIndex(il.x, il.y);
  game.parcels.set(ii, { o: 'n:' + B.n.id, b: [null, null, null, null] });
  A.pl.send({ t: 'war', n: B.n.id });
  clock.advance(NATION.shieldMin * 60000 + NATION.warDelaySec * 1000 + 1000);
  A.n.garrison = { inf: 20, cav: 0, art: 0 };
  A.pl.send({ t: 'sortie', u: { inf: 20 }, ti: ii });
  assert.equal(game.armies.size, 0);
  assert.ok(A.pl.conn.errs().some((x) => x.includes('섬')));
  assert.equal(A.n.garrison.inf, 20);
  // 육지 목표로 나간 군대를 섬으로 돌릴 수도 없음
  A.pl.send({ t: 'sortie', u: { inf: 20 }, ti: B.pi });
  const a = [...game.armies.values()][0];
  assert.ok(a);
  A.pl.send({ t: 'army', id: a.id, cmd: 'go', ti: ii });
  assert.equal(a.ti, B.pi);
});

test('⚓ 해군: 해군만으로 꾸린 군대는 섬으로 출격, 섞이면 못 감', async () => {
  const { ISLANDS, UNITS } = await import('../public/shared/data.js');
  assert.ok(UNITS.navy.sea && UNITS.navy.cost.gold > UNITS.art.cost.gold * 3, '해군은 비쌈');
  const t = setup(); const { game, clock } = t;
  const [A, B] = two(t);
  const ii = W.parcelIndex(ISLANDS[1].x, ISLANDS[1].y);
  game.parcels.set(ii, { o: 'n:' + B.n.id, b: [null, null, null, null] });
  A.pl.send({ t: 'war', n: B.n.id });
  clock.advance(NATION.shieldMin * 60000 + NATION.warDelaySec * 1000 + 1000);
  A.n.garrison = { inf: 10, cav: 0, art: 0, navy: 8 };
  A.pl.send({ t: 'sortie', u: { inf: 5, navy: 8 }, ti: ii });
  assert.equal(game.armies.size, 0);
  assert.equal(A.n.garrison.navy, 8);
  A.pl.send({ t: 'sortie', u: { navy: 8 }, ti: ii });
  const a = [...game.armies.values()][0];
  assert.ok(a, A.pl.conn.errs().join('/'));
  assert.equal(A.n.garrison.navy, 0);
  assert.equal(a.hp.navy, 8 * UNITS.navy.hp);
});
