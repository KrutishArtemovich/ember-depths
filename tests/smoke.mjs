// Node smoke tests for game logic (no DOM needed).
// Run: node tests/smoke.mjs
import { RNG } from '../js/rng.js';
import { generateDungeon, isReachable, tileAt, FLOOR } from '../js/dungeon.js';
import { TILE, WEAPONS, TOTAL_FLOORS, isBossFloor, BIOMES } from '../js/data.js';
import { createWorld, createPlayer, startFloor, updateWorld } from '../js/entities.js';

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) passed++;
  else {
    failed++;
    console.error('FAIL:', msg);
  }
}

function finiteWorld(w) {
  const nums = [w.player.x, w.player.y, w.player.hp, w.player.energy];
  for (const e of w.enemies) nums.push(e.x, e.y, e.hp);
  if (w.boss) nums.push(w.boss.x, w.boss.y, w.boss.hp, w.boss.t, w.boss.timer);
  for (const b of w.bullets) nums.push(b.x, b.y, b.vx, b.vy, b.life);
  for (const k of w.pickups) nums.push(k.x, k.y);
  return nums.every(Number.isFinite);
}

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, shoot: false, dash: false, swap: false };

// 1. dungeon generation across biomes / floors / seeds
for (let floor = 0; floor < TOTAL_FLOORS; floor++) {
  for (let seed = 0; seed < 40; seed++) {
    const d = generateDungeon(new RNG(seed * 7919 + floor), floor);
    const onFloor = (p) => tileAt(d, Math.floor(p.x / TILE), Math.floor(p.y / TILE)) === FLOOR;
    check(onFloor(d.spawn), `floor ${floor} seed ${seed}: spawn on floor`);
    check(onFloor(d.exit), `floor ${floor} seed ${seed}: exit on floor`);
    check(isReachable(d, d.spawn.x, d.spawn.y, d.exit.x, d.exit.y), `floor ${floor} seed ${seed}: exit reachable`);
    for (const c of d.chests) {
      check(isReachable(d, d.spawn.x, d.spawn.y, c.x, c.y), `floor ${floor} seed ${seed}: chest reachable`);
    }
    for (const s of d.enemySpawns) check(onFloor(s), `floor ${floor} seed ${seed}: enemy spawn on floor`);
    if (isBossFloor(floor)) check(onFloor(d.bossSpawn), `floor ${floor}: boss spawn on floor`);
    else check(d.enemySpawns.length > 0, `floor ${floor} seed ${seed}: has enemies`);
  }
}
console.log('dungeon generation OK');

// 2. every weapon fires and consumes energy correctly
for (const id of Object.keys(WEAPONS)) {
  const w = createWorld(42);
  w.player = createPlayer();
  startFloor(w, 0);
  w.player.weapons = [id];
  w.player.weaponIdx = 0;
  w.player.energy = 100;
  const before = w.bullets.length;
  const wpn = WEAPONS[id];
  if (wpn.kind === 'gun') {
    // fire into open space so bullets survive the frame
    w.enemies.length = 0;
    updateWorld(w, { ...idle, aimX: w.player.x + 200, aimY: w.player.y, shoot: true }, 1 / 60);
    check(w.bullets.length >= before + wpn.count, `weapon ${id}: bullets spawned`);
  } else {
    const enemy = w.enemies[0];
    w.player.x = enemy.x - 30;
    w.player.y = enemy.y;
    updateWorld(w, { ...idle, aimX: enemy.x, aimY: enemy.y, shoot: true }, 1 / 60);
    check(enemy.hp < enemy.maxHp || !w.enemies.includes(enemy), `weapon ${id}: melee damaged enemy`);
  }
  check(w.player.energy <= 100 - wpn.energy + 0.1, `weapon ${id}: energy consumed`);
  check(finiteWorld(w), `weapon ${id}: finite state`);
}
console.log('weapons OK');

// 3. blade deflects enemy bullets
{
  const w = createWorld(7);
  w.player = createPlayer();
  startFloor(w, 0);
  w.player.weapons = ['blade'];
  w.player.weaponIdx = 0;
  w.enemies.length = 0;
  w.bullets.push({
    x: w.player.x + 40, y: w.player.y, vx: -100, vy: 0, angle: Math.PI,
    friendly: false, dmg: 1, radius: 5, life: 2, sprite: 'bullet_magic',
    pierce: 0, aoe: 0, aoeDmg: 0, rotate: false, hitSet: null,
  });
  updateWorld(w, { ...idle, aimX: w.player.x + 100, aimY: w.player.y, shoot: true }, 1 / 60);
  const b = w.bullets.find((b) => b.friendly);
  check(!!b, 'blade deflects enemy bullet');
}
console.log('deflect OK');

// 4. boss patterns run for 60 simulated seconds without breaking
for (let bi = 0; bi < BIOMES.length; bi++) {
  const floor = bi * 3 + 2;
  const w = createWorld(1000 + bi);
  w.player = createPlayer();
  startFloor(w, floor);
  check(!!w.boss, `biome ${bi}: boss spawned`);
  const seen = new Set();
  w.player.hp = 99999;
  w.player.maxHp = 99999;
  for (let f = 0; f < 3600 && w.boss; f++) {
    w.player.iframes = 10;
    // wander around the arena
    const t = f / 60;
    const input = {
      ...idle,
      moveX: Math.cos(t * 0.7), moveY: Math.sin(t * 0.9),
      aimX: w.boss ? w.boss.x : 0, aimY: w.boss ? w.boss.y : 0,
    };
    updateWorld(w, input, 1 / 60);
    if (w.boss) seen.add(w.boss.state);
    if (f % 300 === 0) check(finiteWorld(w), `biome ${bi}: finite at frame ${f}`);
  }
  for (const pat of BIOMES[bi].boss.patterns) {
    check(seen.has(pat), `biome ${bi}: pattern ${pat} executed (saw: ${[...seen].join(',')})`);
  }
  check(w.bullets.length < 800, `biome ${bi}: bullets bounded (${w.bullets.length})`);
  check(w.enemies.length <= 8, `biome ${bi}: summons bounded`);
}
console.log('boss patterns OK');

// 5. full auto-playthrough of all 9 floors using a buffed blade
{
  const savedDmg = WEAPONS.blade.dmg;
  WEAPONS.blade.dmg = 99999;
  const w = createWorld(2026);
  w.player = createPlayer();
  w.player.weapons = ['blade'];
  w.player.weaponIdx = 0;
  w.player.hp = 9999;
  w.player.maxHp = 9999;
  startFloor(w, 0);

  const killAt = (target) => {
    w.player.x = target.x - 30;
    w.player.y = target.y;
    w.player.fireCd = 0;
    w.player.iframes = 5;
    updateWorld(w, { ...idle, aimX: target.x, aimY: target.y, shoot: true }, 1 / 60);
  };

  for (let floor = 0; floor < TOTAL_FLOORS; floor++) {
    check(w.floor === floor, `playthrough: on floor ${floor}`);
    let guard = 0;
    while ((w.enemies.length > 0 || w.boss) && guard++ < 500) {
      w.player.iframes = 5;
      const target = w.boss || w.enemies[0];
      killAt(target);
    }
    check(w.enemies.length === 0 && !w.boss, `playthrough: floor ${floor} cleared`);
    if (floor === TOTAL_FLOORS - 1) {
      check(w.won, 'playthrough: victory after final boss');
      break;
    }
    check(w.portalOpen, `playthrough: portal open on floor ${floor}`);
    // collect pickups by walking over them (teleport)
    for (const k of w.pickups.slice()) {
      if (k.type === 'weapon') continue;
      w.player.x = k.x;
      w.player.y = k.y;
      k.t = 1;
      updateWorld(w, idle, 1 / 60);
    }
    w.player.x = w.dungeon.exit.x;
    w.player.y = w.dungeon.exit.y;
    w.player.iframes = 5;
    updateWorld(w, idle, 1 / 60);
    check(w.advance, `playthrough: portal entered on floor ${floor}`);
    startFloor(w, floor + 1);
    check(finiteWorld(w), `playthrough: finite on floor ${floor + 1}`);
  }
  check(w.player.maxHp > 6, 'playthrough: boss kills raised max hp');
  WEAPONS.blade.dmg = savedDmg;
}
console.log('full playthrough OK');

// 6. chest gives a weapon; weapon swap keeps 2 slots
{
  const w = createWorld(99);
  w.player = createPlayer();
  startFloor(w, 0);
  if (w.chests.length === 0) {
    w.chests.push({ x: w.player.x + 10, y: w.player.y, opened: false });
  }
  const c = w.chests[0];
  w.player.x = c.x;
  w.player.y = c.y;
  updateWorld(w, idle, 1 / 60);
  check(c.opened, 'chest opened on contact');
  const wp = w.pickups.find((k) => k.type === 'weapon');
  check(!!wp, 'chest dropped a weapon');
  wp.t = 1;
  w.player.x = wp.x;
  w.player.y = wp.y;
  updateWorld(w, idle, 1 / 60);
  check(w.player.weapons.length === 2, 'second weapon slot filled');
  // force a third weapon pickup -> swap current slot
  w.pickups.push({ x: w.player.x, y: w.player.y, type: 'weapon', weapon: 'rocket', t: 1, vx: 0, vy: 0 });
  updateWorld(w, idle, 1 / 60);
  check(w.player.weapons.length === 2 && w.player.weapons.includes('rocket'), 'weapon swap keeps 2 slots');
  check(w.pickups.some((k) => k.type === 'weapon'), 'old weapon dropped on swap');
}
console.log('chests & swap OK');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
