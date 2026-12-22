// 🌱⛏ 묘목·광맥을 놓을 수 있는 칸인지: 서버 판정과 화면 격자가 같은 규칙을 쓴다.
import { tileAt, T, nodeAtTile, buildingAt, builtAt, parcelIndex, parcelOrigin } from './world.js';

export const PLACE_WHY = {
  land: '내 땅이나 우리 나라 땅에만 놓을 수 있어요.',
  water: '물가·바다에는 놓을 수 없어요.',
  ground: '여기는 놓을 수 없는 땅이에요.',
  built: '건물이 있는 자리예요.',
  machine: '밭·기계·선로가 있는 칸이에요.',
  node: '이미 나무나 광맥이 있는 칸이에요.',
};
// 모래칸은 물과 붙어 있으면 화면에서 물에 잠겨 보인다 → 금지
export function wetTile(tx, ty) {
  const t = tileAt(tx, ty);
  if (t === T.WATER) return true;
  if (t !== T.SAND) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tileAt(tx + dx, ty + dy) === T.WATER) return true;
  return false;
}
// v = 그 칸의 땅(parcels 값), pid·nid = 나·우리 나라, gone(id) = 베어 낸 노드인가, vein = 광맥이면 true. 되면 null
export function placeBlock(tx, ty, v, pid, nid, gone, vein = false) {
  if (!v || v.au || !(v.o === 'p:' + pid || (nid && v.o === 'n:' + nid))) return 'land';
  if (wetTile(tx, ty)) return 'water';
  const t = tileAt(tx, ty);
  if (!(t === T.GRASS || t === T.FOREST || t === T.SAND || (vein && t === T.ROCKY))) return 'ground';
  const cx = tx + 0.5, cy = ty + 0.5;
  if (builtAt(cx, cy)) return 'built';
  for (const [ax, ay] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) if (buildingAt(cx + ax, cy + ay)) return 'built';
  const o = parcelOrigin(parcelIndex(cx, cy));
  if (v.fx && v.fx.m.some((q) => q[0] === tx - o.x && q[1] === ty - o.y)) return 'machine';
  const nd = nodeAtTile(tx, ty);
  if (nd && !gone(nd.id)) return 'node';
  return null;
}
