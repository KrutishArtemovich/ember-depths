import { Game } from './game.js';
import { AudioFX } from './audio.js';
import { VIEW_W, VIEW_H } from './data.js';

async function loadSprites() {
  let sources;
  if (window.__EMBEDDED_SPRITES__) {
    sources = Object.entries(window.__EMBEDDED_SPRITES__);
  } else {
    const res = await fetch('assets/sprites/manifest.json');
    const names = await res.json();
    sources = names.map((name) => [name, `assets/sprites/${name}.png`]);
  }
  const entries = await Promise.all(sources.map(async ([name, src]) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return [name, img];
  }));
  return Object.fromEntries(entries);
}

async function boot() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const loading = document.getElementById('loading');
  try {
    const sprites = await loadSprites();
    loading.remove();
    const game = new Game(canvas, sprites, new AudioFX());
    window.__game = game;
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      game.update(dt);
      game.render();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  } catch (err) {
    loading.textContent = 'Ошибка загрузки: ' + err.message + ' (запусти через локальный сервер, не file://)';
    console.error(err);
  }
}

boot();
