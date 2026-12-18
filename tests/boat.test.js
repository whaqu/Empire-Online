import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, BOAT } from '../public/shared/data.js';
import { tileAtRaw, tileAt, T, walkable, clipMove, islandAt, CENTER, chunk, CHUNKS_PER_ROW } from '../public/shared/world.js';
import { setup } from './helpers.js';

test('섬: 가운데는 땅, 육지와는 바다로 떨어져 있다', () => {
  for (const il of ISLANDS) {
    let land = 0;
    for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) if (tileAtRaw(il.x + dx, il.y + dy) !== T.WATER) land++;
    assert.ok(land >= 20, il.name + ' 가운데가 땅');
    // 섬에서 중앙 마을 쪽으로 가다 보면 반드시 물이 나온다
    let water = false;
    for (let k = 0; k <= 1; k += 0.005) { const x = il.x + (CENTER.x - il.x) * k, y = il.y + (CENTER.y - il.y) * k; if (tileAt(x, y) === T.WATER) { water = true; break; } }
    assert.ok(water, il.name + ' 은 바다 건너');
    assert.equal(islandAt(il.x, il.y), il);
  }
  assert.equal(islandAt(CENTER.x, CENTER.y), null);
});

test('섬은 평평한 경작지: 풀밭·모래·물뿐, 나무·바위 없음', () => {
  for (const il of ISLANDS) {
    for (let y = Math.floor(il.y - il.r * 1.3); y <= il.y + il.r * 1.3; y++) for (let x = Math.floor(il.x - il.r * 1.3); x <= il.x + il.r * 1.3; x++) {
      if (!islandAt(x + 0.5, y + 0.5)) continue;
      assert.ok([T.GRASS, T.SAND, T.WATER].includes(tileAt(x, y)), `${il.name} ${x},${y}`);
    }
  }
  for (let cy = 0; cy < CHUNKS_PER_ROW; cy++) for (let cx = 0; cx < CHUNKS_PER_ROW; cx++) for (const n of chunk(cx, cy).nodes) assert.ok(!islandAt(n.x, n.y), '섬에 나무·바위 없음');
});

test('물: 배 없으면 못 가고, 배 있으면 간다', () => {
  const il = ISLANDS[0];
  let wx = null, wy = null;   // 섬 근처 물 한 칸
  for (let d = il.r; d < il.r * 2 && wx === null; d++) if (tileAt(il.x + d, il.y) === T.WATER) { wx = il.x + d + 0.5; wy = il.y + 0.5; }
  assert.ok(wx !== null);
  assert.equal(walkable(wx, wy), false);
  assert.equal(walkable(wx, wy, true), true);
  const a = clipMove(wx, wy, wx + 3, wy, false);   // 배 없이 물에서 시작하면 못 움직임
  assert.deepEqual(a, { x: wx, y: wy });
  const b = clipMove(wx, wy, wx + 3, wy, true);
  assert.ok(Math.abs(b.x - (wx + 3)) < 0.01);
});

test('배 사기·물 위 이동: 서버 판정', () => {
  const t = setup(); const { join, teleport, clock } = t;
  const a = join('뱃사공');
  const il = ISLANDS[0];
  let wx = null;
  for (let d = 1; d < il.r * 2 && wx === null; d++) if (tileAt(il.x + d, il.y) === T.WATER && tileAt(il.x + d - 1, il.y) !== T.WATER) wx = il.x + d;   // 섬 동쪽 물가 첫 물 칸
  assert.ok(wx !== null);
  // 배 없이: 섬 물가에서 바다 쪽으로 가려 하면 물가에서 멈춘다
  teleport(a, wx - 1.5, il.y + 0.5);
  clock.advance(1100); a.send({ t: 'move', x: wx + 6, y: il.y + 0.5 });
  assert.ok(a.conn.att.mv.tx < wx + 0.01, '배 없으면 물 못 감');
  // 시장 밖에서는 못 산다
  a.p.gold = 1000;
  a.send({ t: 'boat' });
  assert.ok(a.conn.errs().some((x) => x.includes('시장')));
  teleport(a, CENTER.x + 2, CENTER.y + 2);
  clock.advance(1100); a.send({ t: 'boat' });
  assert.equal(a.p.boat, true);
  assert.equal(a.p.gold, 1000 - BOAT.cost);
  a.send({ t: 'boat' });
  assert.equal(a.p.gold, 1000 - BOAT.cost, '두 번 안 삼');
  teleport(a, wx - 1.5, il.y + 0.5);
  clock.advance(1100); a.send({ t: 'move', x: wx + 6, y: il.y + 0.5 });
  assert.ok(a.conn.att.mv.tx > wx + 5, '배 있으면 물 위로');
});
