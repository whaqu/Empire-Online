// 🐎⛴ 교통 공용 규칙: 마차 상인 자리, 섬별 항구 자리, 말을 탈 수 있는 땅·속도·체력. 서버·브라우저가 같이 쓴다.
import { ISLANDS, PLAYER, RIDE, HORSE, PORT } from './data.js';
import { CENTER, tileAt, T, parcelIndex, parcelInfo, fillVer, parcelCenter, islandAt, PARCELS_PER_ROW } from './world.js';

export const MERCHANT = { x: CENTER.x + 9.8, y: CENTER.y + 1.7, r: 0.8 };

// 섬 가운데에서 지도 가운데로 곧게 가며: 섬 끝(항구) → 바다 → 처음 닿는 육지(맞은편 항구). 뱃길은 모두 물 위.
let harbors = null, seenFill = -1;
export function harborList() {
  if (harbors && seenFill === fillVer) return harbors;
  seenFill = fillVer;   // 메우면 항구는 새 바닷가로
  harbors = ISLANDS.map((il) => {
    const l = Math.hypot(CENTER.x - il.x, CENTER.y - il.y), ux = (CENTER.x - il.x) / l, uy = (CENTER.y - il.y) / l;
    const at = (d) => ({ x: il.x + ux * d, y: il.y + uy * d });
    const water = (d) => tileAt(at(d).x, at(d).y) === T.WATER;
    let a = 0; while (a < l && !water(a)) a += 0.5;
    let b = a; while (b < l && water(b)) b += 0.5;
    let k = a - 1.5;   // 살 수 있는 섬 땅이 나올 때까지 안쪽으로
    while (k > 0 && !parcelInfo(parcelIndex(at(k).x, at(k).y)).buyable) k -= 0.5;
    return { name: il.name, isle: at(k), isleSea: at(a + 0.5), main: at(b + 1), mainSea: at(b - 1), parcel: parcelIndex(at(k).x, at(k).y) };
  });
  return harbors;
}

// ⚓ 섬 나라의 육지 발판: 필지 i 가 궁전(capital)이 있는 섬의 '육지 항구' 근처면 그 섬 번호, 아니면 -1. (항구를 지었는지는 부르는 쪽에서 본다)
export function portLandOf(i, capital) {
  const c = parcelCenter(capital), il = islandAt(c.x, c.y), at = parcelCenter(i);
  if (!il || islandAt(at.x, at.y)) return -1;
  const k = ISLANDS.indexOf(il), R = PARCELS_PER_ROW;
  const h = harborList()[k].main, pi = parcelIndex(h.x, h.y);
  const d = Math.abs(i % R - pi % R) + Math.abs(Math.floor(i / R) - Math.floor(pi / R));
  return d <= PORT.landR ? k : -1;
}

// 그 자리에서 말을 달릴 수 있나: 남이 '말 출입 금지'를 걸어 둔 나라·개인 땅만 빼고 어디든
export function rideAllowed(x, y, pid, nid, parcels, nations) {
  const v = parcels.get(parcelIndex(x, y));
  if (!v || v.o === 'p:' + pid || (nid && v.o === 'n:' + nid)) return true;
  if (v.o.startsWith('n:')) { const n = nations.get(v.o.slice(2)); return !(n && n.nr); }
  return !v.nr;
}
export function speedAt(kind, x, y, pid, nid, parcels, nations) {
  if (!kind || tileAt(x, y) === T.WATER || !rideAllowed(x, y, pid, nid, parcels, nations)) return PLAYER.speed;
  return PLAYER.speed * RIDE[kind].speed;
}
// 쉬고 있는 말의 체력: at 시각의 st 에서 now 까지. fed 시각 전까지는 회복이 빠르다
export function restedStamina(kind, st, at, fed, now) {
  const def = RIDE[kind], dt = Math.max(0, now - at), boost = Math.max(0, Math.min(now, fed || 0) - at);
  return Math.min(def.stamina, st + (dt + boost * (HORSE.feedMult - 1)) * def.stamina / (def.restSec * 1000));
}
