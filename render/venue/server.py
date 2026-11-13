"""FC容器的同步HTTP入口：先鉴权、限量校验，再启动独立Blender进程；不在响应后留后台GPU作业。"""
import hmac
import json
import os
import subprocess
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock

from contract import digest, validate

BUSY = Lock()
TOKEN = os.environ.get("VENUE_RENDER_TOKEN", "")
ROOT = Path(__file__).resolve().parent


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, data, kind="application/json", headers=None):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        for key, value in (headers or {}).items():
            self.send_header(key, str(value))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(200 if self.path == "/healthz" else 404, b'{"status":"UP"}' if self.path == "/healthz" else b'{}')

    def do_POST(self):
        if self.path != "/render":
            self.reply(404, b'{}'); return
        # Authorization由FC网关校验RAM签名，应用令牌使用独立头，不能用它代替云端签名。
        if len(TOKEN) < 32 or not hmac.compare_digest(self.headers.get("X-Venue-Render-Token", ""), TOKEN):
            self.reply(401, b'{"code":"UNAUTHORIZED"}'); return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            # 2MB几何加最多4MB图片的Base64封装；图片另有独立总量限制，外部URL仍不接受。
            if self.headers.get_content_type() != "application/json" or not 1 <= size <= 8_000_000:
                raise ValueError("仅接收不超过8MB的场地与主视觉JSON")
            self.connection.settimeout(15)
            scene = validate(json.loads(self.rfile.read(size)))
        except (ValueError, KeyError, TypeError, OSError, RecursionError):
            self.reply(400, b'{"code":"INVALID_SCENE"}'); return
        if not BUSY.acquire(blocking=False):
            self.reply(409, b'{"code":"RENDER_BUSY"}'); return
        try:
            with TemporaryDirectory(prefix="venue-render-") as temporary:
                source, target = Path(temporary)/"scene.json", Path(temporary)/"render.png"
                source.write_text(json.dumps(scene, ensure_ascii=False), encoding="utf-8")
                blender = os.environ.get("BLENDER_EXECUTABLE")
                command = [blender,"-b","--factory-startup","-t","4","--python-exit-code","1","-P",str(ROOT/"render.py"),"--"] if blender else [sys.executable,str(ROOT/"render.py")]
                started = time.monotonic()
                result = subprocess.run(command+["--scene",str(source),"--output",str(target)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=180, check=False)
                if result.returncode or not target.is_file():
                    raise RuntimeError("render failed")
                data = target.read_bytes()
                if len(data) > 12_000_000 or not data.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise RuntimeError("invalid image")
                meta = json.loads(target.with_name(target.name+".json").read_text(encoding="utf-8"))
                self.reply(200, data, "image/png", {"X-Render-Scene-SHA256":digest(scene),"X-Render-Seconds":round(time.monotonic()-started,3),"X-Render-Device":meta["device"]})
        except (OSError, RuntimeError, subprocess.SubprocessError, ValueError):
            # 不向调用方或公共日志输出场地、令牌、子进程日志与内部文件路径；失败不自动重试消耗额度。
            self.reply(502, b'{"code":"RENDER_FAILED","message":"Check GPU compatibility and function logs before retrying"}')
        finally:
            BUSY.release()

    def log_message(self, format, *args):
        # 仅记录状态，不记录调用URL、认证头或场地请求正文。
        print("venue-render-http", args[1] if len(args)>1 else "request", flush=True)


if __name__ == "__main__":
    if len(TOKEN) < 32:
        raise SystemExit("Configure VENUE_RENDER_TOKEN with at least 32 characters")
    ThreadingHTTPServer(("0.0.0.0",9000), Handler).serve_forever()
