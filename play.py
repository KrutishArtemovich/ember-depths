#!/usr/bin/env python3
"""Ember Depths — запуск игры локально: сервер + автооткрытие браузера.

Только стандартная библиотека Python; никаких зависимостей.
Игра обязана грузиться через HTTP (спрайты читаются fetch'ом), поэтому
двойной клик по index.html не работает — этот скрипт и закрывает проблему.

Примеры:
    python3 play.py                     # порт 8080, открыть браузер
    python3 play.py 9000                # порт позиционным аргументом
    python3 play.py -p 9000 --no-browser
    python3 play.py --seed 777          # зафиксировать забег
    python3 play.py --stop              # остановить предыдущий сервер
    python3 play.py --help
"""
import argparse
import functools
import http.server
import os
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PORT = 8080
MARKER = "Ember Depths"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """HTTP-обработчик без лога каждого запроса в консоль."""

    def log_message(self, fmt, *args):
        pass


def pid_path(port):
    return os.path.join(tempfile.gettempdir(), "ember-depths-%d.pid" % port)


def free_port(preferred):
    """Ближайший свободный порт, начиная с preferred."""
    for port in [preferred] + list(range(preferred + 1, preferred + 60)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.2)
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise SystemExit("Не нашёл свободный порт рядом с %d" % preferred)


def serves_game(port, timeout=0.6):
    """True, если на порту уже крутится эта игра."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/" % port, timeout=timeout) as r:
            return r.status == 200 and MARKER in r.read(4096).decode("utf-8", "replace")
    except (urllib.error.URLError, OSError, socket.timeout):
        return False


def running_port(preferred):
    """Порт уже запущенной игры рядом сpreferred, либо None."""
    for port in [preferred] + list(range(preferred + 1, preferred + 60)):
        if serves_game(port):
            return port
    return None


def stop_servers(preferred):
    """Закрыть серверы, запущенные этим лаунчером. Возвращает число убитых."""
    stopped = 0
    for port in [preferred] + list(range(preferred + 1, preferred + 60)):
        path = pid_path(port)
        if not os.path.exists(path):
            continue
        try:
            with open(path) as f:
                pid = int(f.read().strip())
        except (OSError, ValueError):
            os.remove(path)
            continue
        if _terminate(pid):
            print("Остановлен сервер на порту %d (pid %d)" % (port, pid))
            stopped += 1
        else:
            print("Процесс %d уже не жив, убираю pid-файл" % pid)
        try:
            os.remove(path)
        except OSError:
            pass
    return stopped


def _terminate(pid):
    if os.name == "nt":
        try:
            subprocess.run(
                ["taskkill", "/PID", str(pid), "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            return True
        except OSError:
            return False
    for sig in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.kill(pid, sig)
        except (ProcessLookupError, PermissionError):
            return False
        except OSError:
            return False
        for _ in range(20):
            if not _alive(pid):
                return True
            threading.Event().wait(0.1)
    return False


def _alive(pid):
    if os.name == "nt":
        out = subprocess.run(
            ["tasklist", "/FI", "PID eq %d" % pid],
            capture_output=True,
            text=True,
        )
        return str(pid) in out.stdout
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def parse_args(argv):
    p = argparse.ArgumentParser(
        prog="play.py",
        description="Локальный запуск Ember Depths (HTTP-сервер + браузер).",
        epilog="Если браузер не открылся — скопируй адрес из вывода в адресную строку.",
    )
    p.add_argument("port_pos", nargs="?", type=int, metavar="PORT",
                   help=argparse.SUPPRESS)  # обратная совместимость: play.py 9000
    p.add_argument("-p", "--port", type=int,
                   help="порт сервера (по умолчанию %d; если занят — ближайший свободный "
                        "или переиспользование уже запущенной игры)" % DEFAULT_PORT)
    p.add_argument("--no-browser", action="store_true",
                   help="только поднять сервер, браузер не открывать")
    p.add_argument("--seed", metavar="N", help="открыть игру с фиксированным seed (?seed=N)")
    p.add_argument("--host", default="127.0.0.1",
                   help="адрес для прослушивания (по умолчанию 127.0.0.1; 0.0.0.0 — доступ из локальной сети)")
    p.add_argument("--stop", action="store_true",
                   help="остановить сервер(ы), поднятые этим лаунчером, и выйти")
    p.add_argument("--print-url", action="store_true",
                   help="напечатать только URL (удобно для скриптов и .desktop-ярлыков)")
    args = p.parse_args(argv)
    args.port = args.port or args.port_pos or DEFAULT_PORT
    return args


def main(argv=None):
    args = parse_args(sys.argv[1:] if argv is None else argv)

    if args.stop:
        n = stop_servers(args.port)
        if not n:
            print("Запущенных серверов лаунчера не найдено.")
        return 0

    # Повторный двойной клик по ярлыку не плодит второй сервер, а просто
    # снова открывает браузер у уже работающего.
    busy = running_port(args.port)
    if busy:
        url = reuse_url(busy, args.seed)
        if not args.print_url:
            print("Ember Depths уже запущена: %s" % url)
        if not args.no_browser:
            webbrowser.open(url)
        return 0

    port = free_port(args.port)
    handler = functools.partial(QuietHandler, directory=ROOT)
    try:
        server = http.server.ThreadingHTTPServer((args.host, port), handler)
    except OSError:
        print("Не удалось занять %s:%d, пробую 127.0.0.1" % (args.host, port))
        args.host = "127.0.0.1"
        port = free_port(args.port)
        server = http.server.ThreadingHTTPServer((args.host, port), handler)

    url = reuse_url(port, args.seed, args.host)
    with open(pid_path(port), "w") as f:
        f.write(str(os.getpid()))

    if args.print_url:
        print(url)
    else:
        print("Ember Depths запущена: %s" % url)
        print("Остановить: Ctrl+C  (или python3 play.py --stop)")
        print("Если Python не нужен вовсе — можно открыть двойным кликом "
              "dist/ember-depths.html (вся игра в одном файле).")
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        try:
            os.remove(pid_path(port))
        except OSError:
            pass
    if not args.print_url:
        print("\nСервер остановлен.")
    return 0


def reuse_url(port, seed=None, host="127.0.0.1"):
    show_host = "localhost" if host in ("127.0.0.1", "0.0.0.0") else host
    url = "http://%s:%d/" % (show_host, port)
    return url + ("?seed=%s" % urllib.parse.quote(str(seed)) if seed else "")


if __name__ == "__main__":
    sys.exit(main())
