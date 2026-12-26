import { TILE, isBossFloor } from './data.js';

export const WALL = 0;
export const FLOOR = 1;
export const PILLAR = 2;

function idx(d, x, y) {
  return y * d.w + x;
}

export function tileAt(d, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= d.w || ty >= d.h) return WALL;
  return d.tiles[idx(d, tx, ty)];
}

export function solidAtPx(d, x, y) {
  return tileAt(d, Math.floor(x / TILE), Math.floor(y / TILE)) !== FLOOR;
}

function carveRect(d, x0, y0, x1, y1, v = FLOOR) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x > 0 && y > 0 && x < d.w - 1 && y < d.h - 1) d.tiles[idx(d, x, y)] = v;
    }
  }
}

function carveCorridor(d, ax, ay, bx, by, rng) {
  const wide = 1;
  if (rng.chance(0.5)) {
    carveRect(d, Math.min(ax, bx), ay, Math.max(ax, bx), ay + wide);
    carveRect(d, bx, Math.min(ay, by), bx + wide, Math.max(ay, by));
  } else {
    carveRect(d, ax, Math.min(ay, by), ax + wide, Math.max(ay, by));
    carveRect(d, Math.min(ax, bx), by, Math.max(ax, bx), by + wide);
  }
}

function roomsOverlap(a, b, pad = 1) {
  return !(a.x1 + pad < b.x0 || b.x1 + pad < a.x0 || a.y1 + pad < b.y0 || b.y1 + pad < a.y0);
}

function centerPx(room) {
  return {
    x: (Math.floor((room.x0 + room.x1) / 2) + 0.5) * TILE,
    y: (Math.floor((room.y0 + room.y1) / 2) + 0.5) * TILE,
  };
}

function bfsDistances(d, sx, sy) {
  const dist = new Int32Array(d.w * d.h).fill(-1);
  const q = [[sx, sy]];
  dist[idx(d, sx, sy)] = 0;
  let head = 0;
  while (head < q.length) {
    const [x, y] = q[head++];
    const dd = dist[idx(d, x, y)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= d.w || ny >= d.h) continue;
      if (d.tiles[idx(d, nx, ny)] !== FLOOR || dist[idx(d, nx, ny)] !== -1) continue;
      dist[idx(d, nx, ny)] = dd + 1;
      q.push([nx, ny]);
    }
  }
  return dist;
}

function randomPointInRoom(d, room, rng, inset = 1) {
  const tx = rng.int(room.x0 + inset, room.x1 - inset);
  const ty = rng.int(room.y0 + inset, room.y1 - inset);
  if (tileAt(d, tx, ty) !== FLOOR) return centerPx(room);
  return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
}

function bossArena(rng) {
  const d = { w: 27, h: 19, tiles: null, rooms: [], chests: [], enemySpawns: [], boss: true };
  d.tiles = new Uint8Array(d.w * d.h).fill(WALL);
  carveRect(d, 1, 1, d.w - 2, d.h - 2);
  const pillars = [[6, 5], [20, 5], [6, 13], [20, 13], [13, 9]];
  for (const [px, py] of pillars) {
    if (rng.chance(0.85)) d.tiles[idx(d, px, py)] = PILLAR;
  }
  d.spawn = { x: 13.5 * TILE, y: 16.5 * TILE };
  d.bossSpawn = { x: 13.5 * TILE, y: 4.5 * TILE };
  d.exit = { x: 13.5 * TILE, y: 11.5 * TILE };
  return d;
}

export function generateDungeon(rng, floor) {
  if (isBossFloor(floor)) return bossArena(rng);

  const d = {
    w: 44, h: 30, tiles: null, rooms: [], chests: [], enemySpawns: [], boss: false,
  };
  d.tiles = new Uint8Array(d.w * d.h).fill(WALL);

  const target = rng.int(7, 9);
  for (let attempt = 0; attempt < 90 && d.rooms.length < target; attempt++) {
    const rw = rng.int(5, 10);
    const rh = rng.int(5, 8);
    const x0 = rng.int(1, d.w - rw - 2);
    const y0 = rng.int(1, d.h - rh - 2);
    const room = { x0, y0, x1: x0 + rw - 1, y1: y0 + rh - 1 };
    if (d.rooms.some((r) => roomsOverlap(r, room))) continue;
    d.rooms.push(room);
    carveRect(d, room.x0, room.y0, room.x1, room.y1);
  }

  for (let i = 1; i < d.rooms.length; i++) {
    const a = centerPx(d.rooms[i - 1]);
    const b = centerPx(d.rooms[i]);
    carveCorridor(d, Math.floor(a.x / TILE), Math.floor(a.y / TILE),
      Math.floor(b.x / TILE), Math.floor(b.y / TILE), rng);
  }
  if (d.rooms.length > 3) {
    const a = centerPx(rng.pick(d.rooms));
    const b = centerPx(rng.pick(d.rooms));
    carveCorridor(d, Math.floor(a.x / TILE), Math.floor(a.y / TILE),
      Math.floor(b.x / TILE), Math.floor(b.y / TILE), rng);
  }

  const spawnRoom = d.rooms[0];
  d.spawn = centerPx(spawnRoom);
  const dist = bfsDistances(d, Math.floor(d.spawn.x / TILE), Math.floor(d.spawn.y / TILE));

  let exitRoom = spawnRoom;
  let best = -1;
  for (const room of d.rooms) {
    const c = centerPx(room);
    const dd = dist[idx(d, Math.floor(c.x / TILE), Math.floor(c.y / TILE))];
    if (dd > best) {
      best = dd;
      exitRoom = room;
    }
  }
  if (exitRoom === spawnRoom && d.rooms.length > 1) exitRoom = d.rooms[d.rooms.length - 1];
  d.exit = centerPx(exitRoom);

  const midRooms = d.rooms.filter((r) => r !== spawnRoom && r !== exitRoom);
  if (midRooms.length > 0) {
    const chestRoom = rng.pick(midRooms);
    d.chests.push({ ...centerPx(chestRoom), opened: false });
    if (rng.chance(0.35) && midRooms.length > 1) {
      const second = rng.pick(midRooms.filter((r) => r !== chestRoom));
      d.chests.push({ ...centerPx(second), opened: false });
    }
  }

  const extra = Math.min(3, Math.floor(floor / 2));
  for (const room of d.rooms) {
    if (room === spawnRoom) continue;
    const count = rng.int(2, 3) + extra;
    for (let i = 0; i < count; i++) {
      const roll = rng.next();
      const type = roll < 0.45 ? 'chaser' : roll < 0.75 ? 'shooter' : 'charger';
      const p = randomPointInRoom(d, room, rng);
      d.enemySpawns.push({ ...p, type, elite: rng.chance(0.08 + floor * 0.015) });
    }
  }
  return d;
}

export function isReachable(d, ax, ay, bx, by) {
  const dist = bfsDistances(d, Math.floor(ax / TILE), Math.floor(ay / TILE));
  return dist[idx(d, Math.floor(bx / TILE), Math.floor(by / TILE))] >= 0;
}
