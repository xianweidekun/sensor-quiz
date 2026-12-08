# -*- coding: utf-8 -*-
"""打包：单文件离线版 + 静态托管 zip + 启动脚本（GBK）。"""
import json
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(HERE, "site")


def build_singlefile():
    import base64
    html = open(os.path.join(SITE, "index.html"), encoding="utf-8").read()
    css = open(os.path.join(SITE, "assets", "style.css"), encoding="utf-8").read()
    data = open(os.path.join(SITE, "assets", "data.js"), encoding="utf-8").read()
    app = open(os.path.join(SITE, "assets", "app.js"), encoding="utf-8").read()

    img_dir = os.path.join(SITE, "assets", "img")
    imgs = {}
    for name in sorted(os.listdir(img_dir)):
        if not name.lower().endswith(".png"):
            continue
        with open(os.path.join(img_dir, name), "rb") as f:
            imgs[name] = "data:image/png;base64," + base64.b64encode(f.read()).decode()
    inline_imgs = "<script>window.__IMGS=" + json.dumps(imgs) + ";</script>"
    html = html.replace('<link rel="manifest" href="assets/manifest.json" />', "")
    html = html.replace('<link rel="apple-touch-icon" href="assets/icon-192.png" />', "")
    html = html.replace('<link rel="stylesheet" href="assets/style.css" />', "<style>\n" + css + "\n</style>")
    html = html.replace('<script src="assets/data.js"></script>', inline_imgs + "\n<script>\n" + data + "\n</script>")
    html = html.replace('<script src="assets/app.js"></script>', "<script>\n" + app + "\n</script>")
    assert 'href="assets/' not in html and 'src="assets/' not in html
    out = os.path.join(HERE, "SensorQuiz-offline.html")
    open(out, "w", encoding="utf-8").write(html)
    print("single file", os.path.getsize(out))


def build_zip():
    out = os.path.join(HERE, "部署包-传感器题库.zip")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for root, dirs, files in os.walk(SITE):
            for name in files:
                full = os.path.join(root, name)
                rel = os.path.relpath(full, SITE).replace("\\", "/")
                z.write(full, rel)
    print("zip", os.path.getsize(out))


BAT = r"""@echo off
chcp 936 >nul
title 传感器与检测技术题库 - 本地服务（关闭本窗口即停止）
cd /d "%~dp0"
set "PORT=8124"
set "PY=python"
where python >nul 2>nul || set "PY=C:\Users\22761\AppData\Local\Programs\Python\Python314\python.exe"

echo.
echo   刷题地址： http://127.0.0.1:%PORT%/index.html
echo   保持本窗口开着；关掉窗口就等于停止服务。
echo   进度会自动写进 data/progress.json。
echo.
start "" cmd /c "timeout /t 1 >nul & start http://127.0.0.1:%PORT%/index.html"
"%PY%" "%~dp0server.py"

echo.
echo 服务已停止。手机/朋友访问可双击「局域网分享.bat」。
pause
"""

LAN_BAT = r"""@echo off
chcp 936 >nul
title 传感器题库 - 局域网分享（同一 WiFi 手机可刷）
cd /d "%~dp0"
set "PY=python"
where python >nul 2>nul || set "PY=C:\Users\22761\AppData\Local\Programs\Python\Python314\python.exe"
echo.
echo   局域网分享：手机连同一个 WiFi，扫下面的二维码或输入网址。
echo.
"%PY%" "%~dp0server.py" --lan
echo.
echo 服务已停止。
pause
"""


def build_bats():
    open(os.path.join(HERE, "启动刷题网站.bat"), "w", encoding="gbk", newline="\r\n").write(BAT)
    open(os.path.join(HERE, "局域网分享.bat"), "w", encoding="gbk", newline="\r\n").write(LAN_BAT)
    print("bats ok")


if __name__ == "__main__":
    build_singlefile()
    build_zip()
    build_bats()
