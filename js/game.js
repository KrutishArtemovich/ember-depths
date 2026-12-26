import {
  TILE, VIEW_W, VIEW_H, WEAPONS, BIOMES, FLOORS_PER_BIOME, TOTAL_FLOORS,
  floorLabel, biomeOfFloor, isBossFloor,
} from './data.js';
import { WALL, FLOOR, PILLAR, tileAt } from './dungeon.js';
import { createWorld, createPlayer, startFloor, updateWorld } from './entities.js';

const S = 3; // sprite scale

function hash2(x, y) {
  let h = (x * 73856093) ^ (y * 19349663);
  h = (h ^ (h >>> 13)) >>> 0;
  return h;
}

export class Game {
  constructor(canvas, sprites, audio) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = sprites;
    this.audio = audio;
    this.state = 'title';
    this.world = null;
    this.keys = new Set();
    this.pressed = { dash: false, swap: false };
    this.mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false };
    this.cam = { x: 0, y: 0 };
    this.particles = [];
    this.slashes = [];
    this.shake = 0;
    this.hurtFlash = 0;
    this.banner = null;
    this.transition = 0;
    this.titleT = 0;
    this.endT = 0;
    this.swingT = 0;
    this.swingAngle = 0;
    this.bindInput();
  }

  // ------------------------------------------------------------- input ----
  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      this.audio.resume();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.pressed.dash = true;
      if (e.code === 'KeyQ' || e.code === 'Tab') this.pressed.swap = true;
      if (e.code === 'KeyM') this.audio.toggleMute();
      if (e.code === 'KeyP' && this.state === 'play') this.state = 'pause';
      else if (e.code === 'KeyP' && this.state === 'pause') this.state = 'play';
      if (e.code === 'Enter' && this.state === 'title') this.newRun();
      if (e.code === 'KeyR' && (this.state === 'gameover' || this.state === 'victory')) this.newRun();
      if (e.code === 'Enter' && (this.state === 'gameover' || this.state === 'victory')) this.newRun();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
      if (this.state === 'play') this.state = 'pause';
    });
    const toCanvas = (e) => {
      const r = this.cv.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * VIEW_W;
      this.mouse.y = ((e.clientY - r.top) / r.height) * VIEW_H;
    };
    this.cv.addEventListener('mousemove', toCanvas);
    this.cv.addEventListener('mousedown', (e) => {
      toCanvas(e);
      this.audio.resume();
      if (e.button === 0) {
        this.mouse.down = true;
        if (this.state === 'title') this.newRun();
        else if (this.state === 'gameover' || this.state === 'victory') this.newRun();
        else if (this.state === 'pause') this.state = 'play';
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.down = false;
    });
    this.cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // -------------------------------------------------------------- run -----
  newRun() {
    const urlSeed = new URLSearchParams(location.search).get('seed');
    const seed = urlSeed !== null ? (parseInt(urlSeed, 10) >>> 0) : (Math.random() * 0xffffffff) >>> 0;
    this.world = createWorld(seed);
    this.world.player = createPlayer();
    startFloor(this.world, 0);
    this.particles = [];
    this.slashes = [];
    this.state = 'play';
    this.endT = 0;
    this.showBanner();
    this.audio.play('portal');
  }

  showBanner() {
    const w = this.world;
    const biome = biomeOfFloor(w.floor);
    this.banner = {
      text: `${floorLabel(w.floor)}  ${biome.name}`,
      sub: isBossFloor(w.floor) ? 'ЛОГОВО БОССА' : 'Зачисти этаж, чтобы открыть портал',
      t: 2.6,
    };
  }

  nextFloor() {
    const w = this.world;
    startFloor(w, w.floor + 1);
    this.particles = [];
    this.slashes = [];
    this.showBanner();
    if (isBossFloor(w.floor)) this.audio.play('bossroar');
  }

  // ------------------------------------------------------------ events ----
  burst(x, y, color, n, speed = 120, size = 4, life = 0.4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life * (0.5 + Math.random() * 0.5), maxLife: life,
        color, size: size * (0.6 + Math.random() * 0.8),
      });
    }
  }

  handleEvents() {
    const w = this.world;
    for (const ev of w.events) {
      switch (ev.type) {
        case 'shoot': {
          const wid = ev.weapon;
          this.audio.play(wid === 'smg' ? 'smg' : wid === 'shotgun' ? 'shotgun' : wid === 'laser' ? 'laser' : wid === 'rocket' ? 'rocket' : 'shoot');
          if (wid === 'rocket') this.shake = Math.max(this.shake, 3);
          break;
        }
        case 'slash':
          this.audio.play('slash');
          this.slashes.push({ x: ev.x, y: ev.y, angle: ev.angle, range: ev.range, arc: ev.arc, t: 0.16 });
          this.swingT = 0.18;
          this.swingAngle = ev.angle;
          break;
        case 'hit':
          this.audio.play('hit');
          this.burst(ev.x, ev.y, ev.boss ? '#ffd97a' : '#ff8a8a', 4, 100, 3, 0.25);
          break;
        case 'kill':
          this.audio.play('kill');
          this.burst(ev.x, ev.y, '#c0c8e0', 12, 150, 4, 0.5);
          break;
        case 'explosion':
          this.audio.play('explosion');
          this.shake = Math.max(this.shake, 9);
          this.burst(ev.x, ev.y, '#ffb347', 26, 240, 6, 0.55);
          this.burst(ev.x, ev.y, '#ff5a3c', 14, 140, 8, 0.4);
          break;
        case 'playerhit':
          this.audio.play('playerhit');
          this.shake = Math.max(this.shake, 7);
          this.hurtFlash = 0.4;
          this.burst(ev.x, ev.y, '#ff5a5a', 10, 160, 4, 0.4);
          break;
        case 'pickup':
          this.audio.play(ev.kind === 'coin' ? 'coin' : ev.kind === 'weapon' ? 'weapon' : 'pickup');
          break;
        case 'chest': this.audio.play('chest'); this.burst(ev.x, ev.y, '#ffd97a', 14, 130, 4, 0.5); break;
        case 'dash': this.audio.play('dash'); break;
        case 'dashtrail':
          this.particles.push({ x: ev.x, y: ev.y, vx: 0, vy: 0, life: 0.22, maxLife: 0.22, color: '#73eff7', size: 9 });
          break;
        case 'swap': this.audio.play('swap'); break;
        case 'portalopen': this.audio.play('portalopen'); break;
        case 'portal': this.audio.play('portal'); break;
        case 'bossdie':
          this.audio.play('bossdie');
          this.shake = Math.max(this.shake, 14);
          this.burst(ev.x, ev.y, '#ffd97a', 40, 260, 7, 0.9);
          this.burst(ev.x, ev.y, '#b77bff', 24, 180, 6, 0.8);
          break;
        case 'enrage': this.audio.play('enrage'); this.burst(ev.x, ev.y, '#ff5a3c', 20, 200, 5, 0.6); break;
        case 'bosscast': break;
        case 'bosstelegraph': this.burst(ev.x, ev.y, '#ffde59', 8, 90, 4, 0.4); break;
        case 'slam': this.audio.play('explosion'); this.shake = Math.max(this.shake, 10); this.burst(ev.x, ev.y, '#c8b89a', 20, 220, 5, 0.5); break;
        case 'summon': this.burst(ev.x, ev.y, '#b77bff', 10, 110, 4, 0.5); break;
        case 'hazardcast': this.audio.play('enrage'); break;
        case 'deflect': this.audio.play('deflect'); this.burst(ev.x, ev.y, '#73eff7', 5, 120, 3, 0.3); break;
        case 'spark': this.burst(ev.x, ev.y, '#aab4d4', 3, 70, 2, 0.2); break;
        case 'eshoot': break;
        case 'charge': break;
        case 'gameover': this.audio.play('gameover'); break;
        case 'floor': break;
        default: break;
      }
    }
    w.events.length = 0;
  }

  // ------------------------------------------------------------ update ----
  update(dt) {
    this.titleT += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.swingT = Math.max(0, this.swingT - dt);
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.02, dt);
      p.vy *= Math.pow(0.02, dt);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].t -= dt;
      if (this.slashes[i].t <= 0) this.slashes.splice(i, 1);
    }

    if (this.state === 'transition') {
      this.transition -= dt;
      if (this.transition <= 0) {
        this.nextFloor();
        this.state = 'play';
      }
      return;
    }
    if (this.state !== 'play') return;

    const w = this.world;
    const k = this.keys;
    const input = {
      moveX: (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
      moveY: (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0),
      aimX: this.mouse.x + this.cam.x,
      aimY: this.mouse.y + this.cam.y,
      shoot: this.mouse.down || k.has('KeyJ'),
      dash: this.pressed.dash,
      swap: this.pressed.swap,
    };
    this.pressed.dash = false;
    this.pressed.swap = false;

    updateWorld(w, input, dt);
    this.handleEvents();

    // camera
    const dw = w.dungeon.w * TILE, dh = w.dungeon.h * TILE;
    const tx = Math.max(0, Math.min(dw - VIEW_W, w.player.x - VIEW_W / 2));
    const ty = Math.max(0, Math.min(dh - VIEW_H, w.player.y - VIEW_H / 2));
    const lerp = 1 - Math.pow(0.0001, dt);
    this.cam.x += (tx - this.cam.x) * lerp;
    this.cam.y += (ty - this.cam.y) * lerp;

    if (w.won) {
      this.endT += dt;
      if (this.endT > 1.4) {
        this.state = 'victory';
        this.audio.play('victory');
      }
    } else if (w.dead) {
      this.endT += dt;
      if (this.endT > 1.2) this.state = 'gameover';
    } else if (w.advance) {
      this.state = 'transition';
      this.transition = 0.7;
    }
  }

  // ------------------------------------------------------------ render ----
  spr(name, x, y, scale = S, rot = 0, flipY = false, alpha = 1) {
    const img = this.sprites[name];
    if (!img) return;
    const ctx = this.ctx;
    const w = img.width * scale, h = img.height * scale;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (flipY) ctx.scale(1, -1);
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0d0e1a';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (this.state === 'title') {
      this.renderTitle();
      return;
    }
    const w = this.world;
    if (!w) return;

    ctx.save();
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(-Math.round(this.cam.x) + sx, -Math.round(this.cam.y) + sy);

    this.renderTiles();
    this.renderHazards();
    this.renderPortal();
    this.renderChests();
    this.renderPickups();
    this.renderEntities();
    this.renderBullets();
    this.renderSlashes();
    this.renderParticles();
    ctx.restore();

    this.renderHUD();
    this.renderOverlays();
  }

  renderTiles() {
    const ctx = this.ctx;
    const d = this.world.dungeon;
    const biome = biomeOfFloor(this.world.floor).id;
    const x0 = Math.max(0, Math.floor(this.cam.x / TILE) - 1);
    const y0 = Math.max(0, Math.floor(this.cam.y / TILE) - 1);
    const x1 = Math.min(d.w - 1, Math.ceil((this.cam.x + VIEW_W) / TILE) + 1);
    const y1 = Math.min(d.h - 1, Math.ceil((this.cam.y + VIEW_H) / TILE) + 1);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = tileAt(d, tx, ty);
        const px = tx * TILE, py = ty * TILE;
        if (t === WALL) {
          const nearFloor = tileAt(d, tx, ty + 1) !== WALL || tileAt(d, tx, ty - 1) !== WALL ||
            tileAt(d, tx + 1, ty) !== WALL || tileAt(d, tx - 1, ty) !== WALL;
          if (nearFloor) this.spr(`tile_${biome}_wall`, px + TILE / 2, py + TILE / 2);
        } else {
          const h = hash2(tx, ty) % 10;
          const v = h < 7 ? 0 : h < 9 ? 1 : 2;
          this.spr(`tile_${biome}_floor${v}`, px + TILE / 2, py + TILE / 2);
          if (t === PILLAR) this.spr(`tile_${biome}_pillar`, px + TILE / 2, py + TILE / 2);
        }
      }
    }
  }

  renderHazards() {
    const f = Math.floor(this.world.time * 4) % 2;
    for (const h of this.world.hazards) {
      const a = h.life < 1 ? h.life : 1;
      this.spr(`hazard_${h.kind}_${f}`, h.x, h.y, S * 1.7, 0, false, 0.85 * a);
    }
  }

  renderPortal() {
    const w = this.world;
    const e = w.dungeon.exit;
    if (w.dungeon.boss && !w.portalOpen && w.boss) return;
    const f = Math.floor(w.time * 5) % 2;
    const alpha = w.portalOpen ? 1 : 0.22;
    const pulse = w.portalOpen ? 1 + Math.sin(w.time * 4) * 0.08 : 0.8;
    this.spr(`portal_${f}`, e.x, e.y, S * 1.4 * pulse, 0, false, alpha);
    if (w.portalOpen && Math.random() < 0.15) {
      this.particles.push({
        x: e.x + (Math.random() - 0.5) * 30, y: e.y + 14,
        vx: 0, vy: -40, life: 0.6, maxLife: 0.6, color: '#c88aff', size: 3,
      });
    }
  }

  renderChests() {
    for (const c of this.world.chests) {
      this.spr('shadow', c.x, c.y + 16);
      this.spr(c.opened ? 'chest_open' : 'chest_closed', c.x, c.y);
    }
  }

  renderPickups() {
    const w = this.world;
    for (const k of w.pickups) {
      const bob = Math.sin((w.time + k.t) * 5) * 3;
      if (k.type === 'weapon') {
        this.spr('shadow', k.x, k.y + 12);
        this.spr(WEAPONS[k.weapon].sprite, k.x, k.y + bob - 4, S, -0.5);
        const ctx = this.ctx;
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(w.time * 5) * 0.2;
        ctx.strokeStyle = '#ffd97a';
        ctx.lineWidth = 2;
        ctx.strokeRect(k.x - 22, k.y - 22 + bob, 44, 44);
        ctx.restore();
      } else {
        const name = k.type === 'heart' ? 'pickup_heart' : k.type === 'energy' ? 'pickup_energy' : 'pickup_coin';
        this.spr(name, k.x, k.y + bob, 2);
      }
    }
  }

  drawEntitySprite(e, name, scale, yOff = -10) {
    const ctx = this.ctx;
    const bob = Math.sin(e.animT * 6) * 2;
    this.spr('shadow', e.x, e.y + e.radius * 0.8, scale / S);
    if (e.flash > 0) ctx.filter = 'brightness(2.6)';
    const telegraph = (e.state === 'telegraph' || (e.kind === 'boss' && e.state === 'charge' && e.step === 1) ||
      (e.kind === 'boss' && e.state === 'dash' && e.step % 2 === 1));
    if (telegraph && Math.floor(e.animT * 12) % 2 === 0) ctx.filter = 'brightness(1.8) sepia(0.5)';
    this.spr(name, e.x, e.y + yOff + bob, scale);
    ctx.filter = 'none';
    if (e.elite) {
      ctx.save();
      ctx.strokeStyle = '#ffd97a';
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y + 4, e.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (e.kind !== 'boss' && e.hp < e.maxHp) {
      const bw = 34;
      ctx.fillStyle = '#1a1c2c';
      ctx.fillRect(e.x - bw / 2, e.y - e.radius - 22, bw, 5);
      ctx.fillStyle = e.elite ? '#ffd97a' : '#ff5a5a';
      ctx.fillRect(e.x - bw / 2 + 1, e.y - e.radius - 21, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3);
    }
  }

  renderEntities() {
    const w = this.world;
    const list = [...w.enemies];
    if (w.boss) list.push(w.boss);
    list.push(w.player);
    list.sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (e === w.player) this.renderPlayer();
      else if (e.kind === 'boss') this.drawEntitySprite(e, e.sprite, 4, -18);
      else this.drawEntitySprite(e, e.sprite, S, -10);
    }
  }

  renderPlayer() {
    const ctx = this.ctx;
    const p = this.world.player;
    const w = this.world;
    const frame = p.moving ? Math.floor(p.animT * 8) % 2 : 0;
    const blink = p.iframes > 0 && Math.floor(w.time * 14) % 2 === 0;
    const alpha = blink ? 0.45 : 1;

    this.spr('shadow', p.x, p.y + 12);
    if (p.flash > 0) ctx.filter = 'brightness(2.2)';
    this.spr(`player_${p.facing}_${frame}`, p.x, p.y - 10, S, 0, false, alpha);
    ctx.filter = 'none';

    // weapon in hands
    const wpn = WEAPONS[p.weapons[p.weaponIdx]];
    const aim = p.aim;
    const flipY = Math.cos(aim) < 0;
    let rot = aim;
    let dist = 17;
    if (wpn.kind === 'melee') {
      if (this.swingT > 0) {
        const prog = 1 - this.swingT / 0.18;
        rot = this.swingAngle - wpn.arc / 2 + wpn.arc * prog;
        dist = 26;
      } else {
        rot = aim - 0.6;
        dist = 14;
      }
      this.spr(wpn.sprite, p.x + Math.cos(rot) * dist, p.y + Math.sin(rot) * dist - 6, 2.4, rot + Math.PI / 4, false, alpha);
    } else {
      this.spr(wpn.sprite, p.x + Math.cos(aim) * dist, p.y + Math.sin(aim) * dist - 4, 2, aim, flipY, alpha);
    }

    if (p.slowT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#73eff7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 4, p.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderBullets() {
    for (const b of this.world.bullets) {
      const rot = b.rotate ? b.angle + Math.PI / 2 : b.sprite === 'bullet_shard' ? b.angle + Math.PI / 2 : 0;
      this.spr(b.sprite, b.x, b.y, b.rotate ? 2.4 : 2.2, rot);
    }
  }

  renderSlashes() {
    const ctx = this.ctx;
    for (const s of this.slashes) {
      const a = s.t / 0.16;
      ctx.save();
      ctx.globalAlpha = a * 0.75;
      ctx.strokeStyle = '#fff2c8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.range * (1.1 - a * 0.25), s.angle - s.arc / 2, s.angle + s.arc / 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderParticles() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      const s = p.size;
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  // --------------------------------------------------------------- HUD ----
  renderHUD() {
    const ctx = this.ctx;
    const w = this.world;
    const p = w.player;

    // hearts
    for (let i = 0; i < p.maxHp; i++) {
      const x = 26 + (i % 12) * 27, y = 26 + Math.floor(i / 12) * 24;
      if (i < p.hp) this.spr('pickup_heart', x, y, 2);
      else {
        ctx.save();
        ctx.filter = 'brightness(0.4)';
        this.spr('pickup_heart', x, y, 2);
        ctx.restore();
      }
    }
    // energy
    ctx.fillStyle = '#1a1c2c';
    ctx.fillRect(14, 44, 164, 12);
    ctx.fillStyle = '#41a6f6';
    ctx.fillRect(16, 46, 160 * (p.energy / p.maxEnergy), 8);
    ctx.strokeStyle = '#73eff7';
    ctx.lineWidth = 1;
    ctx.strokeRect(14.5, 44.5, 163, 11);
    // coins
    this.spr('pickup_coin', 24, 74, 1.8);
    this.text(String(p.coins), 40, 79, 16, '#ffd97a', 'left');

    // floor label
    this.text(`${floorLabel(w.floor)} · ${biomeOfFloor(w.floor).name}`, VIEW_W / 2, 22, 15, '#aab4d4', 'center');
    this.text(`seed ${w.seed}`, VIEW_W / 2, 40, 10, '#5a6180', 'center');

    // weapon slots
    for (let i = 0; i < 2; i++) {
      const x = 16 + i * 66, y = VIEW_H - 76;
      ctx.fillStyle = i === p.weaponIdx ? 'rgba(65,166,246,0.25)' : 'rgba(20,22,38,0.7)';
      ctx.fillRect(x, y, 60, 60);
      ctx.strokeStyle = i === p.weaponIdx ? '#73eff7' : '#3a4060';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, 58, 58);
      const wid = p.weapons[i];
      if (wid) this.spr(WEAPONS[wid].sprite, x + 30, y + 30, 2.6);
    }
    const cur = WEAPONS[p.weapons[p.weaponIdx]];
    this.text(cur.name, 16, VIEW_H - 84, 13, '#e8ecff', 'left');
    this.text('q — смена', 150, VIEW_H - 22, 11, '#5a6180', 'left');

    // dash cooldown
    const ready = p.dashCd <= 0;
    ctx.fillStyle = ready ? '#73eff7' : '#3a4060';
    ctx.fillRect(16, VIEW_H - 96, 124 * (ready ? 1 : 1 - p.dashCd / 1.1), 4);
    this.text('рывок [space]', 16, VIEW_H - 102, 10, ready ? '#73eff7' : '#5a6180', 'left');

    // boss bar
    if (w.boss) {
      const b = w.boss;
      const bw = 420;
      const x = VIEW_W / 2 - bw / 2, y = 54;
      this.text(b.name + (b.enraged ? '  ·  В ЯРОСТИ' : ''), VIEW_W / 2, y - 4, 14, b.enraged ? '#ff5a3c' : '#e8ecff', 'center');
      ctx.fillStyle = 'rgba(15,16,26,0.8)';
      ctx.fillRect(x, y + 4, bw, 14);
      ctx.fillStyle = b.enraged ? '#ff5a3c' : '#b13e53';
      ctx.fillRect(x + 2, y + 6, (bw - 4) * Math.max(0, b.hp / b.maxHp), 10);
      ctx.strokeStyle = '#e8ecff';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 4.5, bw - 1, 13);
    }

    this.renderMinimap();

    if (this.banner) {
      const a = Math.min(1, this.banner.t / 0.5);
      ctx.save();
      ctx.globalAlpha = a;
      this.text(this.banner.text, VIEW_W / 2, VIEW_H / 2 - 60, 34, '#e8ecff', 'center', true);
      this.text(this.banner.sub, VIEW_W / 2, VIEW_H / 2 - 28, 15, '#aab4d4', 'center');
      ctx.restore();
    }

    if (this.hurtFlash > 0) {
      ctx.fillStyle = `rgba(180,30,40,${this.hurtFlash * 0.35})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (p.hp <= 2 && !w.dead) {
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H / 3, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
      g.addColorStop(0, 'rgba(120,10,20,0)');
      g.addColorStop(1, `rgba(120,10,20,${0.25 + Math.sin(w.time * 5) * 0.1})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  renderMinimap() {
    const ctx = this.ctx;
    const w = this.world;
    const d = w.dungeon;
    const sc = 3;
    const mw = d.w * sc, mh = d.h * sc;
    const ox = VIEW_W - mw - 14, oy = 14;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = 'rgba(13,14,26,0.85)';
    ctx.fillRect(ox - 3, oy - 3, mw + 6, mh + 6);
    for (let ty = 0; ty < d.h; ty++) {
      for (let tx = 0; tx < d.w; tx++) {
        const t = d.tiles[ty * d.w + tx];
        if (t === WALL) continue;
        ctx.fillStyle = t === PILLAR ? '#3a4060' : '#565d80';
        ctx.fillRect(ox + tx * sc, oy + ty * sc, sc, sc);
      }
    }
    const dot = (x, y, color, s = 3) => {
      ctx.fillStyle = color;
      ctx.fillRect(ox + (x / TILE) * sc - s / 2, oy + (y / TILE) * sc - s / 2, s, s);
    };
    for (const c of w.chests) if (!c.opened) dot(c.x, c.y, '#ffd97a');
    for (const e of w.enemies) dot(e.x, e.y, '#ff5a5a', 2);
    if (w.boss) dot(w.boss.x, w.boss.y, '#ff5a3c', 5);
    dot(d.exit.x, d.exit.y, w.portalOpen ? '#c88aff' : '#5a6180', 4);
    dot(w.player.x, w.player.y, '#ffffff', 4);
    ctx.restore();
  }

  text(str, x, y, size, color, align = 'left', bold = false) {
    const ctx = this.ctx;
    ctx.font = `${bold ? 'bold ' : ''}${size}px "Courier New", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0d0e1a';
    ctx.fillText(str, x + 2, y + 2);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  renderOverlays() {
    const ctx = this.ctx;
    const w = this.world;
    if (this.state === 'transition') {
      const a = 1 - this.transition / 0.7;
      ctx.fillStyle = `rgba(8,9,16,${Math.min(1, a * 1.6)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.text('спуск глубже...', VIEW_W / 2, VIEW_H / 2, 20, '#8a93b8', 'center');
    } else if (this.state === 'pause') {
      ctx.fillStyle = 'rgba(8,9,16,0.7)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.text('ПАУЗА', VIEW_W / 2, VIEW_H / 2 - 20, 36, '#e8ecff', 'center', true);
      this.text('P или клик — продолжить', VIEW_W / 2, VIEW_H / 2 + 22, 15, '#aab4d4', 'center');
    } else if (this.state === 'gameover' || this.state === 'victory') {
      const win = this.state === 'victory';
      ctx.fillStyle = win ? 'rgba(20,16,40,0.85)' : 'rgba(26,8,12,0.85)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.text(win ? 'ПОБЕДА!' : 'ТЫ ПАЛ', VIEW_W / 2, VIEW_H / 2 - 90, 48, win ? '#ffd97a' : '#ff5a5a', 'center', true);
      this.text(win ? 'Все три глубины очищены' : 'Глубины забрали ещё одного героя', VIEW_W / 2, VIEW_H / 2 - 44, 16, '#aab4d4', 'center');
      const stats = [
        `этаж: ${floorLabel(w.floor)} / ${floorLabel(TOTAL_FLOORS - 1)}`,
        `убийств: ${w.kills}`,
        `монет: ${w.player.coins}`,
        `время: ${Math.floor(w.time / 60)}:${String(Math.floor(w.time % 60)).padStart(2, '0')}`,
        `seed: ${w.seed}`,
      ];
      stats.forEach((s, i) => this.text(s, VIEW_W / 2, VIEW_H / 2 + i * 24, 15, '#e8ecff', 'center'));
      const blink = Math.floor(this.titleT * 2) % 2 === 0;
      if (blink) this.text('R / Enter — новый забег', VIEW_W / 2, VIEW_H / 2 + 150, 17, '#73eff7', 'center');
    }
  }

  renderTitle() {
    const ctx = this.ctx;
    const t = this.titleT;
    // ambient background tiles
    for (let y = 0; y < VIEW_H; y += TILE) {
      for (let x = 0; x < VIEW_W; x += TILE) {
        const h = hash2(x, y) % 10;
        this.spr(`tile_crypt_floor${h < 7 ? 0 : h < 9 ? 1 : 2}`, x + TILE / 2, y + TILE / 2, S, 0, false, 0.35);
      }
    }
    const f = Math.floor(t * 5) % 2;
    this.spr(`portal_${f}`, VIEW_W / 2, 170, 6 + Math.sin(t * 3) * 0.4);
    this.spr('player_down_0', VIEW_W / 2 - 130, 190 + Math.sin(t * 2) * 4, 4);
    this.spr('boss_king', VIEW_W / 2 + 140, 185 + Math.sin(t * 2 + 1) * 4, 3.4);

    this.text('EMBER DEPTHS', VIEW_W / 2, 280, 52, '#ffd97a', 'center', true);
    this.text('рогалик-шутер в духе Soul Knight', VIEW_W / 2, 320, 17, '#aab4d4', 'center');

    const lines = [
      'WASD / стрелки — движение · мышь — прицел · ЛКМ / J — огонь',
      'SPACE — рывок (неуязвимость) · Q — смена оружия · P — пауза · M — звук',
      '3 локации · 9 этажей · 6 видов оружия · 3 босса',
      'Зачисти этаж → войди в портал. Сундуки дают новое оружие.',
    ];
    lines.forEach((s, i) => this.text(s, VIEW_W / 2, 370 + i * 26, 14, '#8a93b8', 'center'));

    BIOMES.forEach((b, i) => {
      const x = VIEW_W / 2 + (i - 1) * 200;
      this.text(b.name, x, 500, 14, b.tint, 'center');
      this.spr(b.boss.sprite, x, 540, 2.2);
    });

    if (Math.floor(t * 2) % 2 === 0) {
      this.text('Enter или клик — начать забег', VIEW_W / 2, 585, 18, '#73eff7', 'center', true);
    }
  }
}
