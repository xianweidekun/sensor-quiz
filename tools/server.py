# -*- coding: utf-8 -*-
"""刷题网站本地服务：静态文件 + 进度自动落盘。

- 网站： http://127.0.0.1:8123/index.html
- 进度： data/progress.json（每题答完约 1.5 秒后自动写入，可随时备份/拷走）
"""
import argparse
import json
import os
import socket
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(ROOT, "site")
STATE_DIR = os.path.join(ROOT, "data")
STATE = os.path.join(STATE_DIR, "progress.json")
PORT = 8124
HOST = "127.0.0.1"

_lock = threading.Lock()


def read_state():
    try:
        with open(STATE, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def write_state(data):
    os.makedirs(STATE_DIR, exist_ok=True)
    tmp = STATE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, STATE)


class Handler(SimpleHTTPRequestHandler):
    server_version = "XsxQuiz/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SITE, **kwargs)

    # ---------- 工具 ----------
    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        # 开发期避免浏览器缓存旧版前端
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def log_message(self, fmt, *args):
        if "/api/" in (args[0] if args else ""):
            sys.stderr.write("  [api] %s\n" % (fmt % args))

    # ---------- 路由 ----------
    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/api/progress":
            with _lock:
                data = read_state()
            data["_savedAt"] = os.path.getmtime(STATE) if os.path.exists(STATE) else None
            return self._json(data)
        if path == "/api/ping":
            return self._json({"ok": True, "mode": "server"})
        return super().do_GET()

    def do_HEAD(self):
        path = self.path.split("?")[0]
        if path in ("/api/progress", "/api/ping"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            return
        return super().do_HEAD()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path != "/api/progress":
            self.send_error(404)
            return
        try:
            n = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(n)
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("not an object")
        except Exception as e:
            return self._json({"ok": False, "error": str(e)}, 400)

        try:
            with _lock:
                write_state(data)
            return self._json({"ok": True, "bytes": len(raw), "savedAt": os.path.getmtime(STATE)})
        except Exception as e:
            return self._json({"ok": False, "error": str(e)}, 500)


def lan_ips():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ips.append(s.getsockname()[0])
        s.close()
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips and not ip.startswith("127."):
                ips.append(ip)
    except Exception:
        pass
    return ips


def make_qr(text, path):
    try:
        import qrcode
        img = qrcode.make(text)
        img.save(path)
        return True
    except Exception:
        return False


def port_busy(port):
    s = socket.socket()
    s.settimeout(0.3)
    try:
        return s.connect_ex(("127.0.0.1", port)) == 0
    except Exception:
        return False
    finally:
        s.close()


def main():
    global HOST, PORT
    parser = argparse.ArgumentParser(description="传感器与检测技术题库本地服务")
    parser.add_argument("--lan", action="store_true", help="允许同一 WiFi 下的手机/朋友访问")
    parser.add_argument("--port", type=int, default=PORT)
    args = parser.parse_args()

    PORT = args.port
    if args.lan:
        HOST = "0.0.0.0"

    os.makedirs(STATE_DIR, exist_ok=True)
    url = "http://%s:%d/index.html" % ("127.0.0.1" if HOST == "0.0.0.0" else HOST, PORT)

    if port_busy(PORT):
        print("\n端口 %d 已经被占用了，可能已经开着一个刷题窗口。" % PORT)
        print("请先关掉那个黑窗口，或换端口： python server.py --port 8124\n")
        return 1

    if os.name == "nt":
        ThreadingHTTPServer.allow_reuse_address = False

    try:
        httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    except OSError as e:
        print("\n启动失败：%s 端口起不来（可能被占用）。%s\n" % (PORT, e))
        return 1
    print("=" * 62, flush=True)
    print(" 刷题地址： %s" % url)
    print(" 进度文件： %s" % STATE)
    print(" 关掉这个窗口 = 停止服务；进度文件不会丢。")
    if HOST == "0.0.0.0":
        print("-" * 62, flush=True)
        print(" 局域网分享已开启（同一 WiFi 可用）：")
        for ip in lan_ips():
            link = "http://%s:%d/index.html" % (ip, PORT)
            print("   %s" % link)
            qr = os.path.join(STATE_DIR, "qr-share.png")
            if make_qr(link, qr):
                print("   二维码： %s（手机微信扫一扫）" % qr)
        print(" 首次运行若手机打不开，请在 Windows 防火墙允许 Python 的专用网络访问。")
    print("=" * 62, flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
