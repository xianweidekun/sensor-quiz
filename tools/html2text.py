# -*- coding: utf-8 -*-
"""把 Word 导出的 HTML 还原成「文本 + 图片占位」的线性流。

图片在原文中是公式/示意图，占位写成 [[IMG:imageNNN.gif]]，
后续 parse.py 会把它们保留在题干 / 答案 / 解题过程里。
"""
import os
import re

from bs4 import BeautifulSoup

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src", "html", "doc.html")
OUT = os.path.join(HERE, "src", "doc_html.txt")


def read_html(path):
    raw = open(path, "rb").read()
    m = re.search(rb'charset=([\w-]+)', raw[:2000], re.I)
    enc = m.group(1).decode("ascii", "ignore") if m else "utf-8"
    low = enc.lower()
    if low in ("gb2312", "gbk", "x-cp20936", "cp936", "gb_2312-80"):
        enc = "gb18030"
    elif low.startswith("x-cp"):
        enc = "cp" + low[4:]
    return raw.decode(enc, "replace"), enc


def main():
    html, enc = read_html(SRC)
    soup = BeautifulSoup(html, "html.parser")
    lines = []
    for p in soup.find_all(["p", "h1", "h2", "h3"]):
        if p.find(["p"]):
            continue
        buf = []
        for node in p.descendants:
            if getattr(node, "name", None) == "img":
                src = node.get("src") or ""
                name = os.path.basename(src)
                if name:
                    buf.append("[[IMG:%s]]" % name)
            elif getattr(node, "name", None) == "br":
                buf.append("\n")
            elif isinstance(node, str):
                buf.append(node)
        text = re.sub(r"[ \t\u00a0]+", " ", "".join(buf)).strip()
        if text:
            lines.append(text)
    open(OUT, "w", encoding="utf-8").write("\n".join(lines))
    imgs = sum(l.count("[[IMG:") for l in lines)
    print("encoding", enc, "blocks", len(lines), "img refs", imgs)


if __name__ == "__main__":
    main()
