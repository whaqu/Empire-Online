import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModels } from '../public/js/models.js';
import { TOWN_PROPS, townHit, fortHit, FORT_ROT } from '../public/shared/props.js';
import { CENTER, TOWN_R, walkable, clipMove, spawnPoint, forts, parcelCenter, freeNear } from '../public/shared/world.js';
import { findPath } from '../public/shared/path.js';
import { setup } from './helpers.js';

const M = buildModels();
// 사람 몸 높이(0.35~1.2)에 있는 그림의 점은 모두 막혀 있어야 한다 = 그림과 충돌이 어긋나지 않는다
function open(geo, hit, rot = 0) {
  const out = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < geo.length; i += 10) { const [x, y, z] = [geo[i], geo[i + 1], geo[i + 2]]; if (y < 0.35 || y > 1.2) continue; if (!hit(x * c + z * s, -x * s + z * c)) out.push([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]); }
  return out;
}
test('마을: 분수·노점·시계탑·가로등·벤치·화단 그림이 모두 막혀 있다', () => { const o = open(M.town, townHit); assert.equal(o.length, 0, JSON.stringify(o.slice(0, 5))); });
test('요새: 울타리·천막·망루가 막혀 있고 문으로는 들어갈 수 있다', () => {
  const o = open(M.fort, fortHit, FORT_ROT); assert.equal(o.length, 0, JSON.stringify(o.slice(0, 5)));
  const { game, clock } = setup(), f = forts()[0], c = parcelCenter(f.parcel), cs = Math.cos(FORT_ROT), sn = Math.sin(FORT_ROT);
  const at = (a, r) => { const x = Math.cos(a) * r, z = Math.sin(a) * r; return [c.x + x * cs + z * sn, c.y - x * sn + z * cs]; };
  assert.equal(walkable(...at(0, 3.3)), false, '울타리'); assert.equal(fortHit(at(1.52, 3.3)[0] - c.x, at(1.52, 3.3)[1] - c.y), false, '문');
  game.forts.get(f.id).down = clock.now + 60000; game.now = clock.now;
  assert.equal(fortHit(at(0, 3.3)[0] - c.x, at(0, 3.3)[1] - c.y), true);
  assert.equal(walkable(...at(0, 3.3)), true, '무너지면 지나감');
});
test('분수와 노점을 뚫고 갈 수 없다 (서버 이동 판정)', () => {
  const { join, teleport, clock } = setup(), a = join('걷는이');
  teleport(a, CENTER.x, CENTER.y + 3.5); clock.advance(1100);
  a.send({ t: 'move', x: CENTER.x, y: CENTER.y - 5 });
  assert.ok(a.conn.att.mv.ty > CENTER.y + 2.08, '분수 앞에서 멈춤');
  for (const q of TOWN_PROPS) assert.equal(walkable(CENTER.x + q.x, CENTER.y + q.y), false);
});
test('시작 위치·주변 자리는 늘 걸을 수 있고, 마을 어디든 길이 이어진다', () => {
  for (let n = 0; n < 300; n++) { const p = spawnPoint(n); assert.ok(walkable(p.x, p.y), 'spawn ' + n); }
  let bad = 0;
  for (let k = 0; k < 40; k++) {
    const A = spawnPoint(k), a = k * 1.7, B = freeNear(CENTER.x + Math.cos(a) * (3 + k % 8), CENTER.y + Math.sin(a) * (3 + k % 8));
    let p = A; for (const q of findPath(A.x, A.y, B.x, B.y)) p = clipMove(p.x, p.y, q.x, q.y);
    if (Math.hypot(p.x - B.x, p.y - B.y) > 1.2) bad++;   // 1.2 = AI 주민이 도착으로 보는 거리
  }
  assert.equal(bad, 0, '길이 끊긴 곳');
  const free = Array.from({ length: 400 }, (_, i) => { const a = i * 2.4, r = Math.sqrt(i / 400) * (TOWN_R - 1); return walkable(CENTER.x + Math.cos(a) * r, CENTER.y + Math.sin(a) * r); }).filter(Boolean).length;
  assert.ok(free > 260, '걸어 다닐 자리 넉넉 ' + free);
});
