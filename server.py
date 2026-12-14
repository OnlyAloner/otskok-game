"""Раздача игры «Отскок»: статика из static/ на 127.0.0.1:8788.

Наружу её выводит дверь tgc-web: `game.onlyalonery.uz` -> Caddy на VPS ->
туннель -> :80 этой машины -> сюда (маршрут в WEB_ROUTES из ~/tg-claude-bridge/.env).

Отдельный процесс, а не файл внутри моста: игра — своя жизнь, падать и
перезапускаться она должна отдельно от бота.
"""
from __future__ import annotations

import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "static"
BIND = os.environ.get("GAME_BIND", "0.0.0.0")
PORT = int(os.environ.get("GAME_PORT", "8788"))


class Handler(SimpleHTTPRequestHandler):
    server_version = "otskok"
    sys_version = ""

    def do_GET(self) -> None:  # noqa: N802
        if self.path.split("?")[0] == "/healthz":
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", "2")
            self.end_headers()
            self.wfile.write(b"ok")
            return
        super().do_GET()

    def end_headers(self) -> None:
        # Игра — один файл; правки должны доезжать до игрока сразу.
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))


def main() -> None:
    handler = partial(Handler, directory=str(ROOT))
    with ThreadingHTTPServer((BIND, PORT), handler) as httpd:
        print(f"отскок: слушаю {BIND}:{PORT}, раздаю {ROOT}", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
