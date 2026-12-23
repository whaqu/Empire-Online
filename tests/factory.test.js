import { test } from 'node:test';
import { solveGroup, factoryGroup } from '../public/shared/factory.js';
import { PARCELS_PER_ROW } from '../public/shared/world.js';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { FACTORY, NODES, RES } from '../public/shared/data.js';
import { solve, storeCap, beltOuts, cellMap } from '../public/shared/factory.js';
import { setup } from './helpers.js';

test('흐름 계산: 벌목기 → 컨베이어 → 제재기 → 상자, 판매대, 막힘', () => {
  const fx = { m: [[0, 0, 'lumber', 0], [1, 0, 'belt', 0], [2, 0, 'saw', 0], [3, 0, 'box', 0], [0, 3, 'drill', 0], [1, 3, 'sell', 0], [0, 5, 'drill', 1]] };
  const at = (x, y) => (x === 0 && y === 0 ? 'tree' : x === 0 && (y === 3 || y === 5) ? 'ore' : null);
  const s = solve(fx, at);
  const wood = NODES.tree.rate * FACTORY.kinds.lumber.mult;
  assert.ok(Math.abs(s.store.plank - wood / 2) < 1e-6, '나무 2 → 목재 1');
  assert.ok(s.gold > 0, '판매대가 골드로');
  assert.equal(s.mach.get(5 * 8).ok, false, '내보낼 곳 없는 채굴기는 멈춤');
});

test('공장: 숲 땅에 벌목기·컨베이어·상자 놓고 시간 지나면 가져가기, 기계는 못 지나감', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('공장장');
  // 나무가 있고 동쪽 두 칸이 비어 있는 숲 땅
  let pi = -1, tx = 0, ty = 0;
  for (let i = 0; pi < 0 && i < 4096; i++) {
    const inf = W.parcelInfo(i);
    if (!inf.buyable || inf.kind !== 'forest') continue;
    const o = W.parcelOrigin(i);
    for (let y = 0; y < 8 && pi < 0; y++) for (let x = 0; x < 6 && pi < 0; x++) {
      const n = W.nodeAtTile(o.x + x, o.y + y);
      if (n && n.kind === 'tree' && !W.nodeAtTile(o.x + x + 1, o.y + y) && !W.nodeAtTile(o.x + x + 2, o.y + y)
        && W.tileAt(o.x + x + 1.5, o.y + y + 0.5) !== W.T.WATER && W.tileAt(o.x + x + 2.5, o.y + y + 0.5) !== W.T.WATER) { pi = i; tx = x; ty = y; }
    }
  }
  assert.ok(pi >= 0);
  const c = W.parcelCenter(pi);
  teleport(a, c.x, c.y);
  a.p.gold = 9999; a.send({ t: 'land', i: pi });
  a.p.bag = { stone: 100, plank: 100, iron: 100 };
  clock.advance(1100);
  a.send({ t: 'fxput', i: pi, x: tx, y: ty, k: 'lumber', d: 0 });
  a.send({ t: 'fxput', i: pi, x: tx + 1, y: ty, k: 'belt', d: 0 });
  clock.advance(1100);
  a.send({ t: 'fxput', i: pi, x: tx + 2, y: ty, k: 'box', d: 0 });
  // 나무 아닌 곳에 벌목기 X
  a.send({ t: 'fxput', i: pi, x: tx + 1, y: ty, k: 'lumber', d: 0 });
  assert.equal(game.parcels.get(pi).fx.m.length, 3, a.conn.errs().join('/'));
  const o = W.parcelOrigin(pi);
  assert.ok(!W.walkable(o.x + tx + 1.5, o.y + ty + 0.5), '컨베이어 칸은 못 지나감');
  clock.advance(100_000);
  a.p.bag = {};
  a.send({ t: 'fxtake', i: pi });
  const expect = Math.floor(NODES.tree.rate * FACTORY.kinds.lumber.mult * 101);
  assert.ok(Math.abs((a.p.bag.wood || 0) - expect) <= 2, `나무 ${a.p.bag.wood} ≈ ${expect}`);
  // 치우면 설계도가 남음
  clock.advance(1100);
  a.send({ t: 'fxdel', i: pi, x: tx + 2, y: ty });
  assert.equal(a.p.bp.box, 1);
  assert.equal(game.parcels.get(pi).fx.m.length, 2);
});

test('보관하면 설계도가 생기고, 다시 놓을 때 재료 대신 쓴다. 금고는 다른 땅 판매대 돈까지 모은다', () => {
  const t = setup(), { game, join, teleport, clock } = t;
  const a = join('금고주인');
  const plain = (i) => { const o = W.parcelOrigin(i); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const k = W.tileAt(o.x + x, o.y + y); if (k === W.T.WATER || k === W.T.MOUNT || W.nodeAtTile(o.x + x, o.y + y)) return false; } return true; };
  let i = 0; while (!(plain(i) && plain(i + 1))) i++;
  for (const j of [i, i + 1]) game.parcels.set(j, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  const c = W.parcelCenter(i); teleport(a, c.x, c.y);
  a.p.bag = { plank: 100, iron: 100, stone: 100 };
  clock.advance(1100); a.send({ t: 'fxput', i, x: 1, y: 1, k: 'belt', d: 0 });
  clock.advance(1100); a.send({ t: 'fxstore', i, x: 1, y: 1 });
  assert.equal(a.p.bp.belt, 1);
  const iron = a.p.bag.iron;
  clock.advance(1100); a.send({ t: 'fxput', i, x: 2, y: 2, k: 'belt', d: 1 });
  assert.equal(a.p.bag.iron, iron, '재료 안 씀'); assert.ok(!a.p.bp.belt);
  clock.advance(1100); a.send({ t: 'fxput', i, x: 3, y: 3, k: 'vault' });
  game.parcels.get(i + 1).fx = { m: [[0, 0, 'sell', 0]], st: { gold: 50.5 }, t: clock.now };
  const gold = a.p.gold;
  clock.advance(1100); a.send({ t: 'fxtake', i });
  assert.equal(a.p.gold, gold + 50);
  assert.ok(game.parcels.get(i + 1).fx.st.gold < 1);
});

test('컨베이어 위 가공기 3종 + 분배기: 절반은 철, 절반은 부품으로 금고에', () => {
  // 채굴기 → 철광석 가공기 → 분배기 ─ 앞: 금고 / 옆: 컨베이어 → 철 가공기 → 컨베이어(꺾임) → 금고
  const fx = { m: [[0, 1, 'drill', 0], [1, 1, 'orep', 0], [2, 1, 'split', 0], [3, 1, 'belt', 0], [4, 1, 'vault', 0],
    [2, 2, 'belt', 0], [3, 2, 'ironp', 0], [4, 2, 'belt', 3]] };
  const s = solve(fx, (x, y) => (x === 0 && y === 1 ? 'ore' : null));
  const ore = NODES.ore.rate * FACTORY.kinds.drill.mult;
  assert.ok(Math.abs(s.store.iron - ore / 4) < 1e-9, `철 ${s.store.iron}`);
  assert.ok(Math.abs(s.store.parts - ore / 8) < 1e-9, `부품 ${s.store.parts}`);
  assert.ok(Math.abs(s.mach.get(1 * 8).rate - ore) < 1e-9, '채굴기는 온전히 내보냄');
  // 옆이 막다른 줄이어도 남는 몫은 앞으로
  const s2 = solve({ m: [...fx.m.slice(0, 5), [2, 2, 'belt', 1]] }, (x, y) => (x === 0 && y === 1 ? 'ore' : null));
  assert.ok(Math.abs(s2.store.iron - ore / 2) < 1e-9, `막다른 줄 ${s2.store.iron}`);
  // 나무 가공기 → 금고, 다른 물건은 그냥 지나감
  const w = solve({ m: [[0, 0, 'lumber', 0], [1, 0, 'ironp', 0], [2, 0, 'woodp', 0], [3, 0, 'vault', 0]] }, (x) => (x === 0 ? 'tree' : null));
  assert.ok(Math.abs(w.store.plank - NODES.tree.rate * FACTORY.kinds.lumber.mult / 2) < 1e-9);
  assert.equal(storeCap(fx), FACTORY.vaultCap);
});

test('금고는 4방향에서 받고, 분배기는 뒤쪽으로도 내보낸다', () => {
  const ore = (x0, y0) => (x, y) => (x === x0 && y === y0 ? 'ore' : null);
  const rate = NODES.ore.rate * FACTORY.kinds.drill.mult;
  // 금고를 안 보고 있는 채굴기·컨베이어도 옆에 금고가 있으면 들어감
  for (const [vx, vy] of [[4, 3], [3, 4], [2, 3], [3, 2]]) {
    const s = solve({ m: [[3, 3, 'drill', 0], [vx, vy, 'vault', 0]] }, ore(3, 3));
    assert.ok(Math.abs(s.store.ore - rate) < 1e-9, `${vx},${vy}`);
  }
  const b = solve({ m: [[0, 3, 'drill', 0], [1, 3, 'belt', 0], [1, 4, 'vault', 0]] }, ore(0, 3));
  assert.ok(Math.abs(b.store.ore - rate) < 1e-9, '지나는 방향이 달라도');
  // 아래에서 들어온 분배기(방향은 →): 뒤(←)·위·앞 세 곳으로
  const s = solve({ m: [[3, 5, 'drill', 3], [3, 4, 'belt', 3], [3, 3, 'split', 0], [2, 3, 'belt', 2], [1, 3, 'vault', 0],
    [4, 3, 'sell', 0], [3, 2, 'vault', 0]] }, ore(3, 5));
  assert.ok(Math.abs(s.store.ore - rate * 2 / 3) < 1e-9, `${s.store.ore}`);
  assert.ok(s.gold > 0);
});

test('분배기 없이 컨베이어만으로 갈라지고 합쳐진다, 여러 자원이 한 줄로', () => {
  const rate = NODES.ore.rate * FACTORY.kinds.drill.mult;
  // 채굴기 → 컨베이어에서 두 갈래 (앞: 금고 / 아래: 철광석 가공기 → 금고)
  const s = solve({ m: [[0, 0, 'drill', 0], [1, 0, 'belt', 0], [2, 0, 'belt', 0], [3, 0, 'vault', 0],
    [1, 1, 'belt', 1], [1, 2, 'orep', 0], [2, 2, 'belt', 0], [3, 2, 'vault', 0]] }, (x, y) => (x === 0 && y === 0 ? 'ore' : null));
  assert.ok(Math.abs(s.store.ore - rate / 2) < 1e-9, `광석 ${s.store.ore}`);
  assert.ok(Math.abs(s.store.iron - rate / 4) < 1e-9, `철 ${s.store.iron}`);
  // 광석 줄과 나무 줄이 한 줄로 합쳐 금고로. 나란한 남의 줄로는 새지 않음
  const w = solve({ m: [[0, 0, 'drill', 0], [1, 0, 'belt', 0], [2, 0, 'belt', 0], [3, 0, 'vault', 0],
    [0, 1, 'lumber', 0], [1, 1, 'belt', 0], [2, 1, 'belt', 3],
    [0, 2, 'drill', 0], [1, 2, 'belt', 0], [2, 2, 'sell', 0]] }, (x, y) => (x === 0 ? (y === 1 ? 'tree' : 'ore') : null));
  assert.ok(Math.abs(w.store.ore - rate) < 1e-9, `${w.store.ore}`);
  assert.ok(Math.abs(w.store.wood - NODES.tree.rate * FACTORY.kinds.lumber.mult) < 1e-9);
  assert.ok(Math.abs(w.gold - rate * RES.ore.sell * FACTORY.sellMult) < 1e-9);
});

test('컨베이어 끌어서 깔기: 채굴기 방향, 길, 합치기, 재료', () => {
  const t = setup(), { game, join, teleport, clock } = t;
  const a = join('끌기');
  const plain = (i) => { const o = W.parcelOrigin(i); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const k = W.tileAt(o.x + x, o.y + y); if (k === W.T.WATER || k === W.T.MOUNT || W.nodeAtTile(o.x + x, o.y + y)) return false; } return true; };
  let i = 0; while (!plain(i)) i++;
  game.parcels.set(i, { o: 'p:' + a.p.id, b: [null, null, null, null], fx: { m: [[0, 0, 'drill', 0], [3, 3, 'vault', 0]], st: {}, t: clock.now } });
  const c = W.parcelCenter(i); teleport(a, c.x, c.y);
  a.p.bag = { plank: 100, iron: 100 };
  const drag = (path) => { clock.advance(1100); a.send({ t: 'fxpath', i, path }); };
  drag([[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [3, 3]]);
  const at = (x, y) => game.parcels.get(i).fx.m.find((q) => q[0] === x && q[1] === y);
  assert.equal(at(0, 0)[3], 1, a.conn.errs().join('/'));
  assert.deepEqual([at(0, 3)[3], at(2, 3)[3], at(3, 3)[2]], [0, 0, 'vault']);
  assert.equal(a.p.bag.iron, 95);
  drag([[5, 1], [4, 1], [3, 1], [3, 2], [3, 3]]);
  assert.equal(at(3, 2)[3], 1);
  drag([[1, 1], [2, 1], [3, 1]]);
  assert.equal(at(3, 1)[3], 1, '끝 칸은 그대로 (합치기)');
  // 돌아가는 줄 가운데에서 옆 상자로 끌면: 원래 줄은 그대로, 갈래가 생긴다
  game.parcels.get(i).fx.m.push([1, 4, 'box', 0]);
  drag([[1, 3], [1, 4]]);
  assert.equal(at(1, 3)[3], 0);
  assert.deepEqual(beltOuts(cellMap(game.parcels.get(i).fx), at(1, 3)).sort(), [0, 1]);
  clock.advance(1100); a.send({ t: 'fxrot', i, x: 1, y: 3, d: 0 });
  assert.deepEqual(beltOuts(cellMap(game.parcels.get(i).fx), at(1, 3)), [0]);
  drag([[6, 6], [6, 7], [5, 5]]);
  assert.ok(!at(6, 6), '끊긴 길은 안 됨');
});

test('채굴기는 옆으로 뻗은 컨베이어로도 내보낸다 · 기계 옮기기', () => {
  const rate = NODES.ore.rate * FACTORY.kinds.drill.mult;
  const s = solve({ m: [[1, 1, 'drill', 0], [1, 2, 'belt', 1], [1, 3, 'box', 0]] }, (x, y) => (x === 1 && y === 1 ? 'ore' : null));
  assert.ok(Math.abs(s.store.ore - rate) < 1e-9);
  const t = setup(), { game, join, teleport, clock } = t;
  const a = join('옮김');
  const plain = (i) => { const o = W.parcelOrigin(i); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const k = W.tileAt(o.x + x, o.y + y); if (k === W.T.WATER || k === W.T.MOUNT || W.nodeAtTile(o.x + x, o.y + y)) return false; } return true; };
  let i = 0; while (!plain(i)) i++;
  game.parcels.set(i, { o: 'p:' + a.p.id, b: [null, null, null, null], fx: { m: [[0, 0, 'box', 0], [2, 2, 'orep', 1], [3, 3, 'belt', 0]], st: {}, t: clock.now } });
  const c = W.parcelCenter(i); teleport(a, c.x, c.y);
  const move = (x, y, tx, ty) => { clock.advance(1100); a.send({ t: 'fxmove', i, x, y, tx, ty }); };
  const at = (x, y) => game.parcels.get(i).fx.m.find((q) => q[0] === x && q[1] === y);
  move(0, 0, 5, 5);
  assert.equal(at(5, 5)[2], 'box', a.conn.errs().join('/'));
  move(2, 2, 3, 3);
  assert.deepEqual([at(2, 2)[2], at(3, 3)[2], at(3, 3)[3]], ['belt', 'orep', 0]);
  move(5, 5, 3, 3);
  assert.equal(at(5, 5)[2], 'box', '있는 칸에는 못 옮김');
});

test('가공기는 컨베이어 위에만 설치되고, 치우면 컨베이어가 남는다', () => {
  const t = setup(), { game, join, teleport, clock } = t;
  const a = join('가공장');
  const plain = (i) => { const o = W.parcelOrigin(i); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const k = W.tileAt(o.x + x, o.y + y); if (k === W.T.WATER || k === W.T.MOUNT || W.nodeAtTile(o.x + x, o.y + y)) return false; } return true; };
  let i = 0; while (!plain(i)) i++;
  game.parcels.set(i, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  const c = W.parcelCenter(i); teleport(a, c.x, c.y);
  a.p.bag = { plank: 100, iron: 100, stone: 100 };
  const put = (k, x, d = 0) => { clock.advance(1100); a.send({ t: 'fxput', i, x, y: 2, k, d }); };
  put('split', 2);
  assert.ok(!game.parcels.get(i).fx, '빈 칸에는 안 됨');
  put('belt', 2, 1); put('split', 2, 3);
  assert.deepEqual(game.parcels.get(i).fx.m, [[2, 2, 'split', 1]], '방향은 컨베이어 그대로');
  clock.advance(1100); a.send({ t: 'fxdel', i, x: 2, y: 2 });
  assert.deepEqual(game.parcels.get(i).fx.m, [[2, 2, 'belt', 1]]);
});

test('땅당 기계 수 제한이 없다 (옛 48개 상수 제거)', () => {
  assert.equal(FACTORY.maxPerParcel, undefined);
});

test('컨베이어는 맞붙은 같은 주인 땅으로 이어진다 (남의 땅은 끊김)', () => {
  const P = PARCELS_PER_ROW, a = 10 * P + 10, b = a + 1;
  const parcels = new Map([
    [a, { o: 'p:x', b: [], fx: { m: [[6, 3, 'drill', 0], [7, 3, 'belt', 0]] } }],
    [b, { o: 'p:x', b: [], fx: { m: [[0, 3, 'belt', 0], [1, 3, 'box', 0]] } }],
  ]);
  const run = () => solveGroup(factoryGroup(parcels, a).map((i) => ({ i, fx: parcels.get(i).fx, nodeAt: () => 'rock' })));
  let r = run();
  assert.ok(r.get(b).store.stone > 0, '옆 땅 상자에 들어감');
  assert.ok(r.get(a).load.size === 1 && r.get(b).load.size === 1);
  assert.ok(!r.get(a).store.stone);
  parcels.get(b).o = 'p:y';
  r = run();
  assert.equal(r.size, 1);
  assert.equal(r.get(a).load.size, 0, '남의 땅으로는 안 감');
});

test('이어진 땅은 어느 쪽에서 계산해도 같은 결과', () => {
  const P = PARCELS_PER_ROW, a = 20 * P + 20, b = a + 1;
  const line = (n) => Array.from({ length: 8 }, (_, x) => [x, n, 'belt', 0]);
  const drills = (n) => Array.from({ length: 8 }, (_, x) => [x, n, 'drill', 1]);
  const parcels = new Map([
    [a, { o: 'p:x', fx: { m: [...drills(0), ...line(1)] } }],
    [b, { o: 'p:x', fx: { m: [...drills(0), ...line(1).slice(0, 7), [7, 1, 'sell', 0]] } }],
  ]);
  const run = (i) => {
    const r = solveGroup(factoryGroup(parcels, i).map((j) => ({ i: j, fx: parcels.get(j).fx, nodeAt: () => 'rock' })));
    return [a, b].map((j) => [r.get(j).gold.toFixed(4), [...r.get(j).load].map(([k, L]) => k + ':' + L.n.toFixed(3)).sort()]);
  };
  assert.deepEqual(run(a), run(b));
});

test('컨베이어 한 줄에 상한이 없다: 채굴기를 많이 합쳐도 모두 들어간다', () => {
  const m = [];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 7; x++) m.push([x, y * 2, 'drill', 1]);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 8; x++) m.push([x, y * 2 + 1, 'belt', x === 7 ? 1 : 0]);
  m.push([7, 2, 'belt', 1], [7, 4, 'belt', 1], [7, 6, 'box', 0]);
  const sol = solve({ m }, () => 'rock');
  const each = NODES.rock.rate * FACTORY.kinds.drill.mult;
  assert.ok(21 * each > 6 && Math.abs(sol.store.stone - 21 * each) < 1e-6, String(sol.store.stone));
});
