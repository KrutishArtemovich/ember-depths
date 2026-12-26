import { RNG } from './rng.js';
import {
  TILE, WEAPONS, WEAPON_IDS, ENEMY_BASE, ENEMY_BULLETS,
  biomeOfFloor, isBossFloor, TOTAL_FLOORS,
} from './data.js';
import { generateDungeon, solidAtPx } from './dungeon.js';

export function createWorld(seed) {
  return {
    rng: new RNG(seed),
    seed,
    floor: 0,
    dungeon: null,
    player: null,
    enemies: [],
    boss: null,
    bullets: [],
    pickups: [],
    hazards: [],
    chests: [],
    events: [],
    kills: 0,
    time: 0,
    portalOpen: false,
    dead: false,
    advance: false,
    won: false,
  };
}

export function createPlayer() {
  return {
    x: 0, y: 0, radius: 13,
    hp: 6, maxHp: 6,
    energy: 100, maxEnergy: 100,
    speed: 178,
    weapons: ['pistol'], weaponIdx: 0,
    fireCd: 0, aim: 0,
    facing: 'down', moving: false, animT: 0,
    dashT: 0, dashCd: 0, dashDir: 0,
    iframes: 0, hitCd: 0, hazardCd: 0, slowT: 0,
    coins: 0,
    flash: 0,
  };
}

export function startFloor(world, floor) {
  world.floor = floor;
  world.dungeon = generateDungeon(world.rng, floor);
  world.bullets = [];
  world.pickups = [];
  world.hazards = [];
  world.enemies = [];
  world.boss = null;
  world.chests = world.dungeon.chests.map((c) => ({ ...c }));
  world.portalOpen = false;
  world.advance = false;

  const p = world.player;
  p.x = world.dungeon.spawn.x;
  p.y = world.dungeon.spawn.y;
  p.iframes = 1.0;
  p.dashT = 0;
  p.slowT = 0;

  const biome = biomeOfFloor(floor);
  if (isBossFloor(floor)) {
    world.boss = createBoss(world, biome);
  } else {
    for (const s of world.dungeon.enemySpawns) {
      world.enemies.push(createEnemy(world, s.type, s.x, s.y, s.elite));
    }
  }
  world.events.push({ type: 'floor', floor, biome: biome.id, boss: isBossFloor(floor) });
}

export function createEnemy(world, type, x, y, elite = false) {
  const base = ENEMY_BASE[type];
  const scale = 1 + world.floor * 0.17;
  const biome = biomeOfFloor(world.floor);
  const e = {
    kind: 'enemy', type, elite,
    sprite: 'enemy_' + biome.enemies[type],
    x, y,
    radius: base.radius * (elite ? 1.3 : 1),
    hp: Math.round(base.hp * scale * (elite ? 2.4 : 1)),
    maxHp: 0,
    speed: base.speed * (1 + world.floor * 0.02),
    dmg: base.dmg + (elite ? 1 : 0),
    coins: base.coins,
    state: 'idle', t: world.rng.float(0, 1), fireCd: world.rng.float(0.5, 1.5),
    dir: world.rng.angle(), chargeDir: 0, hitCd: 0, flash: 0,
    kbx: 0, kby: 0, animT: world.rng.float(0, 3),
    bullet: ENEMY_BULLETS[biome.id],
    fireCdBase: base.fireCd || 0, bulletSpeed: base.bulletSpeed || 0,
    chargeSpeed: base.chargeSpeed || 0,
  };
  e.maxHp = e.hp;
  return e;
}

export function createBoss(world, biome) {
  const scale = 1 + Math.floor(world.floor / 3) * 0.15;
  const b = {
    kind: 'boss',
    sprite: biome.boss.sprite, name: biome.boss.name,
    x: world.dungeon.bossSpawn.x, y: world.dungeon.bossSpawn.y,
    radius: 34,
    hp: Math.round(biome.boss.hp * scale), maxHp: Math.round(biome.boss.hp * scale),
    patterns: biome.boss.patterns, patternIdx: -1,
    state: 'intro', t: 1.6, step: 0, spin: 0, timer: 0, dashLeft: 0.38,
    dir: 0, dashVX: 0, dashVY: 0,
    hitCd: 0, flash: 0, kbx: 0, kby: 0, animT: 0,
    bullet: biome.boss.bullet,
    biome: biome.id,
    enraged: false,
  };
  return b;
}

// ------------------------------------------------------------ helpers ------
function moveCircle(d, ent, dx, dy) {
  let hit = false;
  const r = ent.radius * 0.82;
  const nx = ent.x + dx;
  if (!solidAtPx(d, nx - r, ent.y - r) && !solidAtPx(d, nx + r, ent.y - r) &&
      !solidAtPx(d, nx - r, ent.y + r) && !solidAtPx(d, nx + r, ent.y + r)) {
    ent.x = nx;
  } else hit = true;
  const ny = ent.y + dy;
  if (!solidAtPx(d, ent.x - r, ny - r) && !solidAtPx(d, ent.x + r, ny - r) &&
      !solidAtPx(d, ent.x - r, ny + r) && !solidAtPx(d, ent.x + r, ny + r)) {
    ent.y = ny;
  } else hit = true;
  return hit;
}

export function hasLOS(d, ax, ay, bx, by) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(1, Math.ceil(dist / 16));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (solidAtPx(d, ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

function spawnBullet(world, x, y, angle, speed, opts) {
  world.bullets.push({
    x, y,
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    angle,
    friendly: opts.friendly,
    dmg: opts.dmg,
    radius: opts.radius || 5,
    life: opts.life || 1.2,
    sprite: opts.sprite,
    pierce: opts.pierce || 0,
    aoe: opts.aoe || 0, aoeDmg: opts.aoeDmg || 0,
    rotate: opts.rotate || false,
    hitSet: null,
  });
}

function drop(world, x, y, type, extra = {}) {
  const a = world.rng.angle();
  world.pickups.push({
    x, y, type, t: 0,
    vx: Math.cos(a) * world.rng.float(30, 90),
    vy: Math.sin(a) * world.rng.float(30, 90),
    ...extra,
  });
}

function enemyDrops(world, e) {
  const r = world.rng;
  const coins = r.int(e.coins[0], e.coins[1]) + (e.elite ? 3 : 0);
  for (let i = 0; i < coins; i++) drop(world, e.x, e.y, 'coin');
  if (r.chance(0.11)) drop(world, e.x, e.y, 'heart');
  if (r.chance(0.2)) drop(world, e.x, e.y, 'energy');
}

function damageEnemy(world, e, dmg, fromX, fromY, kb = 90) {
  e.hp -= dmg;
  e.flash = 0.12;
  const a = Math.atan2(e.y - fromY, e.x - fromX);
  const mass = e.kind === 'boss' ? 0.12 : e.elite ? 0.5 : 1;
  e.kbx += Math.cos(a) * kb * mass;
  e.kby += Math.sin(a) * kb * mass;
  world.events.push({ type: 'hit', x: e.x, y: e.y, dmg, boss: e.kind === 'boss' });
  if (e.hp <= 0) killEnemy(world, e);
}

function killEnemy(world, e) {
  world.kills++;
  if (e.kind === 'boss') {
    world.boss = null;
    world.portalOpen = true;
    world.events.push({ type: 'bossdie', x: e.x, y: e.y });
    for (let i = 0; i < 12; i++) drop(world, e.x, e.y, 'coin');
    drop(world, e.x, e.y, 'heart');
    drop(world, e.x, e.y, 'heart');
    drop(world, e.x, e.y, 'energy');
    const p = world.player;
    p.maxHp += 1;
    p.hp = Math.min(p.maxHp, p.hp + 3);
    if (world.floor >= TOTAL_FLOORS - 1) world.won = true;
  } else {
    const i = world.enemies.indexOf(e);
    if (i >= 0) world.enemies.splice(i, 1);
    enemyDrops(world, e);
    world.events.push({ type: 'kill', x: e.x, y: e.y });
  }
}

function damagePlayer(world, dmg, fromX, fromY) {
  const p = world.player;
  if (p.iframes > 0 || p.dashT > 0 || world.dead) return;
  p.hp -= dmg;
  p.iframes = 1.0;
  p.flash = 0.25;
  const a = Math.atan2(p.y - fromY, p.x - fromX);
  moveCircle(world.dungeon, p, Math.cos(a) * 16, Math.sin(a) * 16);
  world.events.push({ type: 'playerhit', x: p.x, y: p.y, dmg });
  if (p.hp <= 0) {
    p.hp = 0;
    world.dead = true;
    world.events.push({ type: 'gameover' });
  }
}

function explode(world, x, y, radius, dmg) {
  world.events.push({ type: 'explosion', x, y, radius });
  const targets = world.boss ? [...world.enemies, world.boss] : world.enemies;
  for (const e of targets.slice()) {
    if (Math.hypot(e.x - x, e.y - y) < radius + e.radius) {
      damageEnemy(world, e, dmg, x, y, 160);
    }
  }
  for (let i = world.bullets.length - 1; i >= 0; i--) {
    const b = world.bullets[i];
    if (!b.friendly && Math.hypot(b.x - x, b.y - y) < radius) world.bullets.splice(i, 1);
  }
}

// ------------------------------------------------------------ weapons ------
function currentWeapon(p) {
  return WEAPONS[p.weapons[p.weaponIdx]];
}

function fireWeapon(world) {
  const p = world.player;
  const w = currentWeapon(p);
  if (p.fireCd > 0) return;
  if (p.energy < w.energy) return;
  p.fireCd = w.cooldown;
  p.energy -= w.energy;

  if (w.kind === 'melee') {
    world.events.push({ type: 'slash', x: p.x, y: p.y, angle: p.aim, range: w.range, arc: w.arc });
    const targets = world.boss ? [...world.enemies, world.boss] : world.enemies;
    for (const e of targets.slice()) {
      const dist = Math.hypot(e.x - p.x, e.y - p.y);
      if (dist > w.range + e.radius) continue;
      let da = Math.atan2(e.y - p.y, e.x - p.x) - p.aim;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) < w.arc / 2 + 0.2) damageEnemy(world, e, w.dmg, p.x, p.y, 220);
    }
    if (w.deflect) {
      for (const b of world.bullets) {
        if (b.friendly) continue;
        const dist = Math.hypot(b.x - p.x, b.y - p.y);
        if (dist > w.range + 10) continue;
        let da = Math.atan2(b.y - p.y, b.x - p.x) - p.aim;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) < w.arc / 2 + 0.25) {
          b.friendly = true;
          b.dmg = Math.max(2, b.dmg * 2);
          const sp = Math.hypot(b.vx, b.vy) * 1.6;
          b.vx = Math.cos(p.aim) * sp;
          b.vy = Math.sin(p.aim) * sp;
          b.sprite = 'bullet_player';
          b.life = Math.max(b.life, 0.8);
          world.events.push({ type: 'deflect', x: b.x, y: b.y });
        }
      }
    }
    return;
  }

  for (let i = 0; i < w.count; i++) {
    const spread = (world.rng.float(-1, 1)) * w.spread;
    const angle = p.aim + spread + (w.count > 1 ? (i - (w.count - 1) / 2) * w.spread * 0.7 : 0);
    spawnBullet(world, p.x + Math.cos(p.aim) * 18, p.y + Math.sin(p.aim) * 18, angle, w.speed, {
      friendly: true, dmg: w.dmg, life: w.life, sprite: w.bullet,
      pierce: w.pierce || 0, aoe: w.aoe || 0, aoeDmg: w.aoeDmg || 0,
      rotate: w.id === 'rocket', radius: w.id === 'rocket' ? 8 : 5,
    });
  }
  world.events.push({ type: 'shoot', x: p.x, y: p.y, weapon: w.id });
}

function giveWeapon(world, weaponId) {
  const p = world.player;
  if (p.weapons.includes(weaponId)) {
    p.energy = Math.min(p.maxEnergy, p.energy + 30);
    world.events.push({ type: 'pickup', x: p.x, y: p.y, kind: 'energy' });
    return;
  }
  if (p.weapons.length < 2) {
    p.weapons.push(weaponId);
    p.weaponIdx = p.weapons.length - 1;
  } else {
    const old = p.weapons[p.weaponIdx];
    p.weapons[p.weaponIdx] = weaponId;
    drop(world, p.x, p.y, 'weapon', { weapon: old, t: -0.6 });
  }
  world.events.push({ type: 'pickup', x: p.x, y: p.y, kind: 'weapon' });
}

// ------------------------------------------------------------ enemies ------
function updateEnemy(world, e, dt) {
  const p = world.player;
  const d = world.dungeon;
  const dx = p.x - e.x, dy = p.y - e.y;
  const dist = Math.hypot(dx, dy);
  const toPlayer = Math.atan2(dy, dx);
  e.animT += dt;
  e.hitCd = Math.max(0, e.hitCd - dt);
  e.flash = Math.max(0, e.flash - dt);

  // knockback decay
  moveCircle(d, e, e.kbx * dt, e.kby * dt);
  e.kbx *= Math.pow(0.001, dt);
  e.kby *= Math.pow(0.001, dt);

  const active = dist < 460 || e.hp < e.maxHp;
  if (!active) return;

  if (e.type === 'chaser') {
    if (dist > 1) moveCircle(d, e, Math.cos(toPlayer) * e.speed * dt, Math.sin(toPlayer) * e.speed * dt);
  } else if (e.type === 'shooter') {
    const los = hasLOS(d, e.x, e.y, p.x, p.y);
    let mv = 0;
    if (dist > 270 || !los) mv = 1;
    else if (dist < 160) mv = -1;
    if (mv !== 0) moveCircle(d, e, Math.cos(toPlayer) * e.speed * mv * dt, Math.sin(toPlayer) * e.speed * mv * dt);
    e.fireCd -= dt;
    if (e.fireCd <= 0 && los && dist < 430) {
      e.fireCd = e.fireCdBase * world.rng.float(0.85, 1.2);
      const n = e.elite ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const a = toPlayer + (i - (n - 1) / 2) * 0.22;
        spawnBullet(world, e.x, e.y, a, e.bulletSpeed, {
          friendly: false, dmg: e.dmg, life: 2.4, sprite: e.bullet,
        });
      }
      world.events.push({ type: 'eshoot', x: e.x, y: e.y });
    }
  } else if (e.type === 'charger') {
    e.t -= dt;
    if (e.state === 'idle') {
      if (dist > 120) moveCircle(d, e, Math.cos(toPlayer) * e.speed * 0.55 * dt, Math.sin(toPlayer) * e.speed * 0.55 * dt);
      if (dist < 300 && e.t <= 0 && hasLOS(d, e.x, e.y, p.x, p.y)) {
        e.state = 'telegraph';
        e.t = 0.45;
        e.chargeDir = toPlayer;
      }
    } else if (e.state === 'telegraph') {
      if (e.t <= 0) {
        e.state = 'charge';
        e.t = 0.6;
        world.events.push({ type: 'charge', x: e.x, y: e.y });
      }
    } else if (e.state === 'charge') {
      const hit = moveCircle(d, e, Math.cos(e.chargeDir) * e.chargeSpeed * dt, Math.sin(e.chargeDir) * e.chargeSpeed * dt);
      if (hit || e.t <= 0) {
        e.state = 'recover';
        e.t = 0.7;
      }
    } else if (e.state === 'recover') {
      if (e.t <= 0) {
        e.state = 'idle';
        e.t = world.rng.float(0.4, 1.0);
      }
    }
  }

  if (dist < e.radius + p.radius + 2 && e.hitCd <= 0) {
    e.hitCd = 0.8;
    damagePlayer(world, e.state === 'charge' ? e.dmg + 1 : e.dmg, e.x, e.y);
  }
}

// ------------------------------------------------------------- bosses ------
function bossShoot(world, b, angle, speed, opts = {}) {
  spawnBullet(world, b.x, b.y, angle, speed, {
    friendly: false, dmg: opts.dmg || 1, life: opts.life || 3.2,
    sprite: opts.sprite || b.bullet, radius: opts.radius || 6,
  });
}

function bossNextPattern(world, b) {
  b.patternIdx = (b.patternIdx + 1) % b.patterns.length;
  b.state = b.patterns[b.patternIdx];
  b.step = 0;
  const speedMul = b.enraged ? 0.62 : 1;
  const durations = {
    radial: 2.0, summon: 1.2, barrage: 1.7, charge: 1.5,
    lava: 1.1, spiral: 2.3, fan: 1.8, ring: 1.6, dash: 1.7,
  };
  b.t = (durations[b.state] || 1.5) * speedMul;
  b.timer = 0;
  world.events.push({ type: 'bosscast', x: b.x, y: b.y, pattern: b.state });
}

function updateBoss(world, b, dt) {
  const p = world.player;
  const d = world.dungeon;
  b.animT += dt;
  b.hitCd = Math.max(0, b.hitCd - dt);
  b.flash = Math.max(0, b.flash - dt);
  if (!b.enraged && b.hp < b.maxHp * 0.4) {
    b.enraged = true;
    world.events.push({ type: 'enrage', x: b.x, y: b.y });
  }
  moveCircle(d, b, b.kbx * dt, b.kby * dt);
  b.kbx *= Math.pow(0.001, dt);
  b.kby *= Math.pow(0.001, dt);

  const dx = p.x - b.x, dy = p.y - b.y;
  const dist = Math.hypot(dx, dy);
  const toPlayer = Math.atan2(dy, dx);
  const rate = b.enraged ? 0.62 : 1;
  b.t -= dt;
  b.timer -= dt;

  switch (b.state) {
    case 'intro':
      if (b.t <= 0) {
        b.state = 'idle';
        b.t = 0.8;
      }
      break;
    case 'idle':
      if (dist > 150) moveCircle(d, b, Math.cos(toPlayer) * 55 * dt, Math.sin(toPlayer) * 55 * dt);
      if (b.t <= 0) bossNextPattern(world, b);
      break;
    case 'radial':
      if (b.timer <= 0) {
        b.timer = 0.55 * rate;
        const n = 20;
        const off = b.step * 0.16;
        for (let i = 0; i < n; i++) bossShoot(world, b, off + (i / n) * Math.PI * 2, 150);
        b.step++;
        world.events.push({ type: 'eshoot', x: b.x, y: b.y });
      }
      if (b.t <= 0) endPattern(b);
      break;
    case 'summon': {
      if (b.step === 0) {
        b.step = 1;
        const types = ['chaser', 'shooter'];
        const count = b.enraged ? 3 : 2;
        for (let i = 0; i < count && world.enemies.length < 7; i++) {
          const a = world.rng.angle();
          const sx = b.x + Math.cos(a) * 90;
          const sy = b.y + Math.sin(a) * 90;
          if (!solidAtPx(d, sx, sy)) {
            world.enemies.push(createEnemy(world, world.rng.pick(types), sx, sy));
            world.events.push({ type: 'summon', x: sx, y: sy });
          }
        }
      }
      if (b.t <= 0) endPattern(b);
      break;
    }
    case 'barrage':
      if (b.timer <= 0) {
        b.timer = 0.16 * rate;
        bossShoot(world, b, toPlayer + world.rng.float(-0.14, 0.14), 240);
        world.events.push({ type: 'eshoot', x: b.x, y: b.y });
      }
      if (b.t <= 0) endPattern(b);
      break;
    case 'charge':
      if (b.step === 0) {
        b.step = 1;
        b.dir = toPlayer;
        b.timer = 0.55 * rate;
        world.events.push({ type: 'bosstelegraph', x: b.x, y: b.y });
      } else if (b.step === 1 && b.timer <= 0) {
        b.step = 2;
        b.dashVX = Math.cos(b.dir) * 400;
        b.dashVY = Math.sin(b.dir) * 400;
        world.events.push({ type: 'charge', x: b.x, y: b.y });
      } else if (b.step === 2) {
        const hit = moveCircle(d, b, b.dashVX * dt, b.dashVY * dt);
        if (hit || b.t <= 0) {
          for (let i = 0; i < 10; i++) bossShoot(world, b, (i / 10) * Math.PI * 2, 170);
          world.events.push({ type: 'slam', x: b.x, y: b.y });
          endPattern(b);
        }
      }
      break;
    case 'lava':
      if (b.step === 0) {
        b.step = 1;
        for (let i = 0; i < 5; i++) {
          const hx = p.x + world.rng.float(-130, 130);
          const hy = p.y + world.rng.float(-130, 130);
          if (!solidAtPx(d, hx, hy)) {
            world.hazards.push({ x: hx, y: hy, kind: 'lava', life: 7, r: 26 });
          }
        }
        world.events.push({ type: 'hazardcast', x: b.x, y: b.y });
      }
      if (b.t <= 0) endPattern(b);
      break;
    case 'spiral':
      if (b.timer <= 0) {
        b.timer = 0.075 * rate;
        b.spin += 0.42;
        bossShoot(world, b, b.spin, 165);
        bossShoot(world, b, b.spin + Math.PI, 165);
      }
      if (b.t <= 0) endPattern(b);
      break;
    case 'fan':
      if (b.timer <= 0) {
        b.timer = 0.55 * rate;
        for (let i = 0; i < 7; i++) {
          bossShoot(world, b, toPlayer + (i - 3) * 0.16, 230, { sprite: 'bullet_shard' });
        }
        b.step++;
        world.events.push({ type: 'eshoot', x: b.x, y: b.y });
      }
      if (b.t <= 0) endPattern(b);
      break;
    case 'ring':
      if (b.timer <= 0) {
        b.timer = 0.7 * rate;
        const n = 26;
        const gap = world.rng.int(0, n - 1);
        for (let i = 0; i < n; i++) {
          if (i === gap || i === (gap + 1) % n || i === (gap + 13) % n) continue;
          bossShoot(world, b, (i / n) * Math.PI * 2, 140);
        }
        world.events.push({ type: 'eshoot', x: b.x, y: b.y });
      }
      if (b.t <= 0) endPattern(b);
      break;
    case 'dash':
      if (b.step % 2 === 0) {
        b.dir = toPlayer;
        b.timer = 0.32 * rate;
        b.step++;
        world.events.push({ type: 'bosstelegraph', x: b.x, y: b.y });
      } else if (b.timer <= 0) {
        const hit = moveCircle(d, b, Math.cos(b.dir) * 430 * dt, Math.sin(b.dir) * 430 * dt);
        b.dashLeft = (b.dashLeft ?? 0.38) - dt;
        if (hit || b.dashLeft <= 0) {
          b.dashLeft = 0.38;
          b.step++;
          for (let i = 0; i < 6; i++) bossShoot(world, b, (i / 6) * Math.PI * 2, 150);
          if (b.step >= 4 || b.t <= 0) endPattern(b);
        }
      }
      break;
    default:
      endPattern(b);
  }

  if (dist < b.radius + p.radius && b.hitCd <= 0) {
    b.hitCd = 0.9;
    damagePlayer(world, 2, b.x, b.y);
  }
}

function endPattern(b) {
  b.state = 'idle';
  b.t = b.enraged ? 0.6 : 1.1;
}

// ------------------------------------------------------------- bullets -----
function updateBullets(world, dt) {
  const d = world.dungeon;
  const p = world.player;
  for (let i = world.bullets.length - 1; i >= 0; i--) {
    const b = world.bullets[i];
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    let dead = b.life <= 0;

    if (solidAtPx(d, b.x, b.y)) {
      dead = true;
      if (b.aoe) explode(world, b.x, b.y, b.aoe, b.aoeDmg);
      else world.events.push({ type: 'spark', x: b.x, y: b.y });
    }

    if (!dead && b.friendly) {
      const targets = world.boss ? [...world.enemies, world.boss] : world.enemies;
      for (const e of targets) {
        if (e.hp <= 0) continue;
        if (b.hitSet && b.hitSet.has(e)) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.radius + b.radius) {
          if (b.aoe) {
            explode(world, b.x, b.y, b.aoe, b.aoeDmg);
            damageEnemy(world, e, b.dmg, b.x - b.vx, b.y - b.vy);
            dead = true;
          } else {
            damageEnemy(world, e, b.dmg, b.x - b.vx, b.y - b.vy);
            if (b.pierce > 0) {
              b.pierce--;
              if (!b.hitSet) b.hitSet = new Set();
              b.hitSet.add(e);
            } else dead = true;
          }
          break;
        }
      }
    } else if (!dead && !b.friendly) {
      if (p.iframes <= 0 && p.dashT <= 0 &&
          Math.hypot(p.x - b.x, p.y - b.y) < p.radius + b.radius) {
        damagePlayer(world, b.dmg, b.x - b.vx, b.y - b.vy);
        dead = true;
      }
    }

    if (dead) world.bullets.splice(i, 1);
  }
}

// ------------------------------------------------------------- pickups -----
function updatePickups(world, dt) {
  const p = world.player;
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const k = world.pickups[i];
    k.t += dt;
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    k.vx *= Math.pow(0.01, dt);
    k.vy *= Math.pow(0.01, dt);
    if (solidAtPx(world.dungeon, k.x, k.y)) {
      k.x -= k.vx * dt * 2;
      k.y -= k.vy * dt * 2;
      k.vx = 0;
      k.vy = 0;
    }
    const dist = Math.hypot(p.x - k.x, p.y - k.y);
    if (k.t > 0.25 && dist < 80 && k.type !== 'weapon') {
      const a = Math.atan2(p.y - k.y, p.x - k.x);
      k.vx += Math.cos(a) * 900 * dt;
      k.vy += Math.sin(a) * 900 * dt;
    }
    if (dist < p.radius + 12 && k.t > 0.15) {
      if (k.type === 'heart') {
        if (p.hp >= p.maxHp) continue;
        p.hp = Math.min(p.maxHp, p.hp + 1);
      } else if (k.type === 'energy') {
        p.energy = Math.min(p.maxEnergy, p.energy + 30);
      } else if (k.type === 'coin') {
        p.coins += 1;
      } else if (k.type === 'weapon') {
        if (k.t < 0.6) continue;
        giveWeapon(world, k.weapon);
      }
      world.events.push({ type: 'pickup', x: k.x, y: k.y, kind: k.type });
      world.pickups.splice(i, 1);
    }
  }
}

function updateHazards(world, dt) {
  const p = world.player;
  p.hazardCd = Math.max(0, p.hazardCd - dt);
  for (let i = world.hazards.length - 1; i >= 0; i--) {
    const h = world.hazards[i];
    h.life -= dt;
    if (h.life <= 0) {
      world.hazards.splice(i, 1);
      continue;
    }
    if (Math.hypot(p.x - h.x, p.y - h.y) < h.r + p.radius * 0.5) {
      if (h.kind === 'lava') {
        if (p.hazardCd <= 0) {
          p.hazardCd = 0.9;
          damagePlayer(world, 1, h.x, h.y);
        }
      } else if (h.kind === 'ice') {
        p.slowT = 0.4;
      }
    }
  }
}

function updateChests(world) {
  const p = world.player;
  for (const c of world.chests) {
    if (c.opened) continue;
    if (Math.hypot(p.x - c.x, p.y - c.y) < p.radius + 26) {
      c.opened = true;
      const pool = WEAPON_IDS.filter((w) => !p.weapons.includes(w));
      const weapon = world.rng.pick(pool.length ? pool : WEAPON_IDS);
      drop(world, c.x, c.y - 10, 'weapon', { weapon, t: -0.4 });
      const coins = world.rng.int(3, 6);
      for (let i = 0; i < coins; i++) drop(world, c.x, c.y, 'coin');
      if (world.rng.chance(0.4)) drop(world, c.x, c.y, 'heart');
      world.events.push({ type: 'chest', x: c.x, y: c.y });
    }
  }
}

// -------------------------------------------------------------- player -----
function updatePlayer(world, input, dt) {
  const p = world.player;
  const d = world.dungeon;
  p.fireCd = Math.max(0, p.fireCd - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.iframes = Math.max(0, p.iframes - dt);
  p.flash = Math.max(0, p.flash - dt);
  p.slowT = Math.max(0, p.slowT - dt);
  p.energy = Math.min(p.maxEnergy, p.energy + 4.5 * dt);

  if (input.swap) {
    if (p.weapons.length > 1) {
      p.weaponIdx = (p.weaponIdx + 1) % p.weapons.length;
      world.events.push({ type: 'swap' });
    }
  }

  let mx = input.moveX, my = input.moveY;
  const ml = Math.hypot(mx, my);
  if (ml > 0) {
    mx /= ml;
    my /= ml;
  }
  p.moving = ml > 0;
  if (p.moving) p.animT += dt;

  if (Math.abs(mx) > Math.abs(my)) p.facing = mx > 0 ? 'side' : 'left';
  else if (ml > 0) p.facing = my > 0 ? 'down' : 'up';

  p.aim = Math.atan2(input.aimY - p.y, input.aimX - p.x);

  if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
    p.dashT = 0.18;
    p.dashCd = 1.1;
    p.dashDir = ml > 0 ? Math.atan2(my, mx) : p.aim;
    world.events.push({ type: 'dash', x: p.x, y: p.y });
  }

  const slowMul = p.slowT > 0 ? 0.55 : 1;
  if (p.dashT > 0) {
    p.dashT -= dt;
    moveCircle(d, p, Math.cos(p.dashDir) * 430 * dt, Math.sin(p.dashDir) * 430 * dt);
    world.events.push({ type: 'dashtrail', x: p.x, y: p.y });
  } else if (ml > 0) {
    moveCircle(d, p, mx * p.speed * slowMul * dt, my * p.speed * slowMul * dt);
  }

  if (input.shoot) fireWeapon(world);
}

// -------------------------------------------------------------- update -----
export function updateWorld(world, input, dt) {
  if (world.dead || world.won || world.advance) return;
  dt = Math.min(dt, 0.033);
  world.time += dt;

  updatePlayer(world, input, dt);
  for (const e of world.enemies.slice()) updateEnemy(world, e, dt);
  if (world.boss) updateBoss(world, world.boss, dt);
  updateBullets(world, dt);
  updatePickups(world, dt);
  updateHazards(world, dt);
  updateChests(world);

  if (!world.dungeon.boss && world.enemies.length === 0 && !world.portalOpen) {
    world.portalOpen = true;
    world.events.push({ type: 'portalopen' });
  }

  const p = world.player;
  const exit = world.dungeon.exit;
  if (world.portalOpen && Math.hypot(p.x - exit.x, p.y - exit.y) < 30) {
    if (world.won) return;
    world.advance = true;
    world.events.push({ type: 'portal', x: exit.x, y: exit.y });
  }
}
