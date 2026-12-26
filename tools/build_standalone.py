#!/usr/bin/env python3
"""Build a single-file offline version of the game: dist/ember-depths.html.

Bundles all JS modules (import/export stripped, concatenated in dependency
order), inlines CSS and embeds every sprite as a base64 data URL, so the
result works by double-clicking the file — no server, no network.
Run:  python3 tools/build_standalone.py
"""
import base64
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPRITES = os.path.join(ROOT, "assets", "sprites")
OUT_DIR = os.path.join(ROOT, "dist")
os.makedirs(OUT_DIR, exist_ok=True)

MODULES = ["rng.js", "data.js", "dungeon.js", "entities.js", "audio.js", "game.js", "main.js"]

IMPORT_RE = re.compile(r"import\s+[^;]*?from\s+'[^']+';\s*", re.DOTALL)
EXPORT_RE = re.compile(r"^export\s+", re.MULTILINE)


def strip_module(src):
    src = IMPORT_RE.sub("", src)
    src = EXPORT_RE.sub("", src)
    return src.strip()


def main():
    js_parts = []
    for name in MODULES:
        with open(os.path.join(ROOT, "js", name), encoding="utf-8") as fh:
            js_parts.append(f"// ---- {name} ----\n" + strip_module(fh.read()))
    bundle = "\n\n".join(js_parts)

    with open(os.path.join(SPRITES, "manifest.json"), encoding="utf-8") as fh:
        names = json.load(fh)
    embedded = {}
    for name in names:
        with open(os.path.join(SPRITES, name + ".png"), "rb") as fh:
            embedded[name] = "data:image/png;base64," + base64.b64encode(fh.read()).decode()

    with open(os.path.join(ROOT, "css", "style.css"), encoding="utf-8") as fh:
        css = fh.read()

    html = f"""<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Ember Depths — офлайн-версия</title>
<link rel="icon" href="{embedded['portal_0']}">
<style>
{css}
</style>
</head>
<body>
<main>
  <div id="wrap">
    <canvas id="game"></canvas>
    <div id="loading">загрузка спрайтов...</div>
  </div>
  <footer>
    Ember Depths · офлайн-сборка · всё нарисовано кодом ·
    <a href="https://github.com/KrutishArtemovich/ember-depths">исходники</a>
  </footer>
</main>
<script>
window.__EMBEDDED_SPRITES__ = {json.dumps(embedded)};
(function() {{
{bundle}
}})();
</script>
</body>
</html>
"""
    out = os.path.join(OUT_DIR, "ember-depths.html")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(html)
    print(f"built {out} ({os.path.getsize(out) // 1024} KB, {len(embedded)} sprites embedded)")


if __name__ == "__main__":
    main()
