#!/usr/bin/env python3
"""One-command game launcher: starts a local server and opens the browser.

Usage: python3 play.py [port]   (default port 8080, auto-picks a free one)
Stop with Ctrl+C. Works on Windows / macOS / Linux, stdlib only.
"""
import functools
import http.server
import os
import socket
import sys
import threading
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def free_port(preferred):
    for port in [preferred] + list(range(preferred + 1, preferred + 20)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise SystemExit("Не нашёл свободный порт рядом с %d" % preferred)


def main():
    preferred = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    port = free_port(preferred)
    handler = functools.partial(QuietHandler, directory=ROOT)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    url = f"http://localhost:{port}/"
    print(f"Ember Depths запущена: {url}")
    print("Остановить сервер: Ctrl+C")
    threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nСервер остановлен.")
        server.server_close()


if __name__ == "__main__":
    main()
