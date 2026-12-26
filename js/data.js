export const TILE = 48;
export const VIEW_W = 960;
export const VIEW_H = 600;
export const FLOORS_PER_BIOME = 3;

export const WEAPONS = {
  pistol: {
    id: 'pistol', name: 'Пистолет', sprite: 'weapon_pistol',
    kind: 'gun', dmg: 3, energy: 0, cooldown: 0.26,
    speed: 430, spread: 0.035, count: 1, life: 0.9, bullet: 'bullet_player',
  },
  smg: {
    id: 'smg', name: 'ПП «Оса»', sprite: 'weapon_smg',
    kind: 'gun', dmg: 2, energy: 1, cooldown: 0.085,
    speed: 470, spread: 0.13, count: 1, life: 0.8, bullet: 'bullet_player',
  },
  shotgun: {
    id: 'shotgun', name: 'Дробовик', sprite: 'weapon_shotgun',
    kind: 'gun', dmg: 2, energy: 3, cooldown: 0.72,
    speed: 400, spread: 0.34, count: 5, life: 0.34, bullet: 'bullet_player',
  },
  laser: {
    id: 'laser', name: 'Лазер «Игла»', sprite: 'weapon_laser',
    kind: 'gun', dmg: 4, energy: 2, cooldown: 0.34,
    speed: 720, spread: 0.01, count: 1, life: 0.8, pierce: 3, bullet: 'bullet_shard',
  },
  rocket: {
    id: 'rocket', name: 'РПГ «Гром»', sprite: 'weapon_rocket',
    kind: 'gun', dmg: 9, energy: 5, cooldown: 0.95,
    speed: 310, spread: 0.02, count: 1, life: 1.6, aoe: 62, aoeDmg: 6, bullet: 'bullet_rocket',
  },
  blade: {
    id: 'blade', name: 'Клинок рассвета', sprite: 'weapon_blade',
    kind: 'melee', dmg: 6, energy: 0, cooldown: 0.38,
    range: 62, arc: 2.1, deflect: true,
  },
};
export const WEAPON_IDS = Object.keys(WEAPONS);

export const BIOMES = [
  {
    id: 'crypt', name: 'Склеп Короля', tint: '#8a7bd8',
    enemies: { chaser: 'ghoul', shooter: 'mage', charger: 'bat' },
    boss: { sprite: 'boss_king', name: 'Король Склепа', hp: 230, patterns: ['radial', 'summon', 'barrage'], bullet: 'bullet_magic' },
    hazard: null,
  },
  {
    id: 'forge', name: 'Кузня Магмы', tint: '#ff8a4c',
    enemies: { chaser: 'imp', shooter: 'shard', charger: 'beetle' },
    boss: { sprite: 'boss_golem', name: 'Голем Магмы', hp: 320, patterns: ['charge', 'lava', 'spiral'], bullet: 'bullet_fire' },
    hazard: 'lava',
  },
  {
    id: 'frost', name: 'Ледяные Пещеры', tint: '#73eff7',
    enemies: { chaser: 'slime', shooter: 'wisp', charger: 'wolf' },
    boss: { sprite: 'boss_wyrm', name: 'Ледяной Змей', hp: 400, patterns: ['fan', 'ring', 'dash', 'summon'], bullet: 'bullet_ice' },
    hazard: 'ice',
  },
];

export const ENEMY_BASE = {
  chaser: { hp: 9, speed: 92, dmg: 1, radius: 15, coins: [1, 3] },
  shooter: { hp: 8, speed: 62, dmg: 1, radius: 15, coins: [1, 3], fireCd: 1.7, bulletSpeed: 210 },
  charger: { hp: 7, speed: 120, dmg: 1, radius: 13, coins: [1, 2], chargeSpeed: 330 },
};

export const ENEMY_BULLETS = {
  crypt: 'bullet_magic',
  forge: 'bullet_fire',
  frost: 'bullet_ice',
};

export function floorLabel(floor) {
  const biome = Math.floor(floor / FLOORS_PER_BIOME);
  const sub = (floor % FLOORS_PER_BIOME) + 1;
  return `${biome + 1}-${sub}`;
}

export function isBossFloor(floor) {
  return floor % FLOORS_PER_BIOME === FLOORS_PER_BIOME - 1;
}

export function biomeOfFloor(floor) {
  return BIOMES[Math.floor(floor / FLOORS_PER_BIOME)];
}

export const TOTAL_FLOORS = BIOMES.length * FLOORS_PER_BIOME;
