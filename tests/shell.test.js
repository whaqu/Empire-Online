import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shellGeo } from '../public/js/furniture.js';
import { WORLD, WALKIN, FREEBUILD, BUILDINGS, PALACE } from '../public/shared/data.js';

// 이웃 칸 건물과 겹치면 같은 자리에 면이 두 개 생겨 깜빡인다 → 모든 바깥 모양은 자기 칸 안에
test('걸어 들어가는 건물 바깥 모양은 자기 땅 칸을 넘지 않는다 (겹침 깜빡임 방지)', () => {
  const kinds = Object.keys(BUILDINGS).filter((k) => BUILDINGS[k].walkin);
  assert.ok(kinds.length >= 10, '벽을 뺀 모든 건물이 걸어 들어감');
  for (const k of kinds) for (const sz of Object.keys(FREEBUILD.sizes)) for (const fl of [1, 2, 3]) for (const lv of [1, 2, 3]) {
    const v = shellGeo(k, { sz, fl }, lv), z = FREEBUILD.sizes[sz];
    const hx = z.cols * WORLD.parcel / 4 / WALKIN.scale - 0.02, hz = z.rows * WORLD.parcel / 4 / WALKIN.scale - 0.02;
    for (let i = 0; i < v.length; i += 10) {
      assert.ok(Math.abs(v[i]) <= hx && Math.abs(v[i + 2]) <= hz, `${k} ${sz} ${fl}층 Lv${lv}: (${v[i].toFixed(2)}, ${v[i + 2].toFixed(2)}) 칸 밖`);
    }
  }
});

test('2·4필지 궁전 바깥도 자기 땅을 넘지 않는다', () => {
  for (const [sz, lv] of [['p2', 2], ['p4', 3]]) {
    const v = shellGeo('capital', { sz, fl: lv }, lv), z = PALACE.sizes[sz];
    const hx = z.cols * WORLD.parcel / 4 / WALKIN.scale - 0.02, hz = z.rows * WORLD.parcel / 4 / WALKIN.scale - 0.02;
    for (let i = 0; i < v.length; i += 10) assert.ok(Math.abs(v[i]) <= hx && Math.abs(v[i + 2]) <= hz, `${sz}: (${v[i].toFixed(2)}, ${v[i + 2].toFixed(2)}) 칸 밖`);
  }
});
