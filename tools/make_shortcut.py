#!/usr/bin/env python3
"""Создаёт ярлык Ember Depths на рабочем столе (Linux / Windows / macOS).

Двойной клик по ярлыку запускает игру: поднимает локальный сервер через
play.py и открывает браузер. Ярлык идемпотентен — повторный запуск
перезаписывает файл, а `play.py` переиспользует уже запущенный сервер,
так что лишних процессов не появляется.

Использование:
    python3 tools/make_shortcut.py                 # ярлык на рабочий стол
    python3 tools/make_shortcut.py --mode offline   # ярлык на dist/ember-depths.html
    python3 tools/make_shortcut.py --dest ~/Игры    # в конкретную папку
    python3 tools/make_shortcut.py --print-only     # показать, не записывая
    python3 tools/make_shortcut.py --remove         # удалить ярлык

Только стандартная библиотека; Pillow (если установлен) даёт крупную иконку,
без него используется готовый спрайт портала.
"""
import argparse
import os
import shlex
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP_ID = "ember-depths"
NAME = "Ember Depths"
DESC_RU = "Рогалик-шутер в духе Soul Knight: 9 этажей, 3 босса, 6 видов оружия"

# Ресурсы ярлыка (иконки) держим вне репозитория, чтобы не засорять git status.
DATA_DIR = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / APP_ID


def desktop_dir():
    """Папка «Рабочий стол»: сначала XDG-настройка, потом типовые имена."""
    if sys.platform == "win32":
        return Path.home() / "Desktop"
    if sys.platform == "darwin":
        return Path.home() / "Desktop"
    dirs = Path.home() / ".config" / "user-dirs.dirs"
    if dirs.exists():
        for line in dirs.read_text(encoding="utf-8", errors="replace").splitlines():
            line = line.strip()
            if line.startswith("XDG_DESKTOP_DIR="):
                raw = line.split("=", 1)[1].strip().strip('"')
                return Path(os.path.expandvars(os.path.expanduser(raw.replace("$HOME", str(Path.home())))))
    for name in ("Desktop", "Рабочий стол", "РабочийСтол", "Área de trabalho"):
        cand = Path.home() / name
        if cand.is_dir():
            return cand
    return Path.home() / "Desktop"


def play_py():
    return ROOT / "play.py"


def python_bin():
    return shutil.which("python3") or shutil.which("python") or sys.executable


def dist_html():
    return ROOT / "dist" / "ember-depths.html"


def make_icon():
    """Возвращает путь к иконке (PNG для Linux/macOS, ICO для Windows) или None."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    src = ROOT / "assets" / "sprites" / "portal_0.png"
    png = DATA_DIR / "icon.png"
    ico = DATA_DIR / "icon.ico"
    try:
        from PIL import Image  # опционально: апскейл без зависимостей не нужен для работы ярлыка

        img = Image.open(src).convert("RGBA")
        if png.parent.exists():
            img.resize((256, 256), Image.NEAREST).save(png)
            img.save(ico, sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    except Exception:
        pass
    if not png.exists() and src.exists():
        shutil.copyfile(src, png)
    return png, (ico if ico.exists() else None)


# ---------------------------------------------------------------- Linux

def linux_desktop_file(target_dir, mode, icon_png):
    if mode == "offline":
        exec_line = shlex.quote(str(dist_html())) if dist_html().exists() else 'echo "нет dist/ember-depths.html — выполни npm run build"'
    else:
        exec_line = "%s %s" % (shlex.quote(python_bin()), shlex.quote(str(play_py())))
    lines = [
        "[Desktop Entry]",
        "Type=Application",
        "Version=1.0",
        "Name=%s" % NAME,
        "GenericName=Roguelike shooter",
        "GenericName[ru]=Рогалик-шутер",
        "Comment=%s" % DESC_RU,
        "Comment[ru]=%s" % DESC_RU,
        "Exec=%s" % exec_line,
        "Path=%s" % ROOT,
        "Terminal=false",
        "Categories=Game;",
        "Keywords=game;roguelike;shooter;pixel;ember;",
        "StartupNotify=false",
    ]
    if icon_png:
        lines.append("Icon=%s" % icon_png)
    out = target_dir / ("%s.desktop" % APP_ID)
    return out, "\n".join(lines) + "\n"


def install_linux(args):
    target_dir = args.dest or desktop_dir()
    icon = None
    if args.mode == "serve":
        png, _ = make_icon()
        icon = str(png) if png.exists() else None
    path, body = linux_desktop_file(target_dir, args.mode, icon)
    if args.print_only:
        print("# %s\n%s" % (path, body))
        return path if args.remove else None
    if args.remove:
        return remove(path)
    target_dir.mkdir(parents=True, exist_ok=True)
    path.write_text(body, encoding="utf-8")
    path.chmod(0o755)
    # GNOME требует явного доверия к .desktop на рабочем столе.
    if _has("gio"):
        subprocess.run(["gio", "set", str(path), "metadata::trusted", "true"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if _has("update-desktop-database"):
        subprocess.run(["update-desktop-database", str(target_dir)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # Дополнительно — в меню приложений, если рабочий стол недоступен.
    menu = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / "applications"
    if menu.is_dir() and target_dir != menu:
        shutil.copyfile(path, menu / path.name)
    return path


# -------------------------------------------------------------- Windows

def install_windows(args):
    target_dir = args.dest or desktop_dir()
    target_dir.mkdir(parents=True, exist_ok=True)
    lnk = target_dir / ("%s.lnk" % NAME)
    if args.remove:
        return remove(lnk)

    _, ico = (None, None)
    if args.mode == "serve":
        _, ico = make_icon()
    py = shutil.which("pythonw") or shutil.which("python") or python_bin()

    if args.mode == "offline" or not Path(py).exists() or not play_py().exists():
        target, arguments, working = str(dist_html()), "", str(ROOT)
        if not dist_html().exists():
            sys.exit("Нет ни Python, ни dist/ember-depths.html — выполни npm run build.")
        print("Python не найден — ярлык будет открывать однофайловую версию.")
    else:
        target, arguments, working = py, '"%s"' % play_py(), str(ROOT)

    ps = [
        "$ws = New-Object -ComObject WScript.Shell",
        "$s = $ws.CreateShortcut('%s')" % _ps_quote(str(lnk)),
        "$s.TargetPath = '%s'" % _ps_quote(target),
        "$s.Arguments = '%s'" % _ps_quote(arguments),
        "$s.WorkingDirectory = '%s'" % _ps_quote(working),
        "$s.Description = '%s'" % _ps_quote(DESC_RU),
    ]
    if ico:
        ps.append("$s.IconLocation = '%s,0'" % _ps_quote(str(ico)))
    ps.append("$s.Save()")
    if args.print_only:
        print("\n".join(ps))
        return None
    code = "; ".join(ps)
    res = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", code])
    if res.returncode != 0:
        sys.exit("PowerShell не смог создать .lnk — создай ярлык вручную: %s → %s" % (lnk, target))
    return lnk


def _ps_quote(text):
    return str(text).replace("'", "''")


# ---------------------------------------------------------------- macOS

def install_macos(args):
    target_dir = args.dest or desktop_dir()
    out = target_dir / ("%s.command" % NAME)
    if args.remove:
        return remove(out)
    if args.mode == "offline":
        body = '#!/bin/bash\nopen "%s"\n' % dist_html()
    else:
        body = '#!/bin/bash\ncd "%s" || exit 1\nexec "%s" play.py\n' % (ROOT, python_bin())
    if args.print_only:
        print("# %s\n%s" % (out, body))
        return None
    target_dir.mkdir(parents=True, exist_ok=True)
    out.write_text(body, encoding="utf-8")
    out.chmod(0o755)
    return out


def remove(path):
    if path.exists():
        path.unlink()
        print("Удалён ярлык: %s" % path)
    else:
        print("Ярлык не найден: %s" % path)
    return None


def _has(cmd):
    return shutil.which(cmd) is not None


def main(argv=None):
    p = argparse.ArgumentParser(
        prog="make_shortcut.py",
        description="Создать ярлык Ember Depths на рабочем столе.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="После создания двойной клик по ярлыку запустит игру в браузере.\n"
               "Остановить сервер: python3 play.py --stop",
    )
    p.add_argument("--dest", type=Path, help="папка для ярлыка (по умолчанию — рабочий стол)")
    p.add_argument("--mode", choices=("serve", "offline"), default="serve",
                   help="serve: сервер+браузер (нужен Python); offline: открыть dist/ember-depths.html")
    p.add_argument("--remove", action="store_true", help="удалить ранее созданный ярлык")
    p.add_argument("--print-only", action="store_true", help="показать содержимое, ничего не записывая")
    args = p.parse_args(argv)
    args.dest = Path(os.path.expanduser(args.dest)).resolve() if args.dest else None

    if sys.platform.startswith("linux") or "bsd" in sys.platform:
        path = install_linux(args)
    elif sys.platform == "win32":
        path = install_windows(args)
    elif sys.platform == "darwin":
        path = install_macos(args)
    else:
        sys.exit("Неизвестная платформа: %s — запусти play.py вручную." % sys.platform)

    if path:
        print("Ярлык создан: %s" % path)
        if args.mode == "serve" and sys.platform.startswith("linux"):
            print("Если в GNOME клик даёт ошибку доверия: right-click → Allow Launching.")
        print("Удалить ярлык: python3 tools/make_shortcut.py --remove")


if __name__ == "__main__":
    sys.exit(main())
