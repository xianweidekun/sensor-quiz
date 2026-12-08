# -*- coding: utf-8 -*-
"""把 doc 里每个内联公式/图片单独导出为高清 PNG。

做法：Word COM 逐个复制 InlineShape → 粘贴到新文档 → 导出单页 PDF
      → PyMuPDF 4 倍渲染 → PIL 自动裁白边 → site/assets/img/formulaNNN.png
"""
import os
import shutil
import sys

import pymupdf
import win32com.client as win32
from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = (r"C:\Users\22761\.dsh\attachments\v1\files\f9\f95e2f625ed7b75e66a0e9affd19c60180bb5b29967df8a985669c9bc19c75ea"
       r"\《自动检测技术及应用（第3版）》习题、答案、解题过程.doc")
TMP = os.path.join(HERE, "src", "shape_pdf")
OUT = os.path.join(HERE, "site", "assets", "img")
os.makedirs(TMP, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

SCALE = 4
MAX_W = 900


def trim(im):
    bg = Image.new(im.mode, im.size, (255, 255, 255))
    diff = ImageChops.difference(im.convert("RGB"), bg)
    bbox = diff.getbbox()
    return im.crop(bbox) if bbox else im


def main(limit=None):
    word = win32.Dispatch("Word.Application")
    word.Visible = False
    word.DisplayAlerts = 0
    doc = word.Documents.Open(SRC, ReadOnly=True)
    total = doc.InlineShapes.Count
    n = total if limit is None else min(limit, total)
    made = 0
    for i in range(1, n + 1):
        pdf = os.path.join(TMP, "s%03d.pdf" % i)
        try:
            doc.InlineShapes(i).Range.Copy()
            d = word.Documents.Add()
            d.Content.Paste()
            d.ExportAsFixedFormat(pdf, 17)
            d.Close(0)
        except Exception as e:
            print("shape", i, "fail", e)
            continue
        try:
            pg = pymupdf.open(pdf)[0]
            pix = pg.get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE))
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            img = trim(img)
            if img.width > MAX_W:
                img = img.resize((MAX_W, int(img.height * MAX_W / img.width)), Image.LANCZOS)
            img.save(os.path.join(OUT, "formula%03d.png" % i), optimize=True)
            made += 1
        except Exception as e:
            print("render", i, "fail", e)
        if i % 10 == 0:
            print("done", i, "/", n, flush=True)
    doc.Close(False)
    word.Quit()
    shutil.rmtree(TMP, ignore_errors=True)
    print("shapes", total, "exported", made)


if __name__ == "__main__":
    lim = int(sys.argv[1]) if len(sys.argv) > 1 else None
    main(lim)
