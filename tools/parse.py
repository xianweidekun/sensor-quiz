# -*- coding: utf-8 -*-
"""解析《自动检测技术及应用（第3版）》习题文档（已用 Word COM 转成纯文本）。"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src", "doc_html.txt")
OUT = os.path.join(HERE, "data")

CH_RE = re.compile(r"《自动检测技术及应用》对应第(\d+)章习题(.*)")
TYPE_RE = re.compile(r"^[一二三四五六七八九十]+、\s*(单项选择题|填空题|计算题|设计题|判断题|简答题)\s*$")
Q_RE = re.compile(r"^(\d+)、\s*(.*)$")
OPT_SPLIT = re.compile(r"([A-DＡ-Ｄ])[．.、]\s*")
IMG_RAW = re.compile(r"\[\[IMG:image\d+\.(?:gif|jpg|png)\]\]")
IMG_SEQ = [0]


def tag_images(line):
    """按文档顺序把图片占位重命名为 formulaNNN.png（与导出的高清图编号一致）。"""
    def sub(m):
        IMG_SEQ[0] += 1
        return "[[IMG:formula%03d.png]]" % IMG_SEQ[0]
    return IMG_RAW.sub(sub, line)


def clean(s):
    return s.replace("\u0001", "").replace("\u3000", " ").strip()


def split_options(text):
    """把 'A．xx    B．yy C．zz' 拆成 {A:..,B:..}"""
    parts = OPT_SPLIT.split(text)
    if len(parts) < 3:
        return {}
    opts = {}
    # parts[0] 是 A 之前的残留
    for i in range(1, len(parts) - 1, 2):
        key = parts[i]
        if "Ａ" <= key <= "Ｚ":
            key = chr(ord(key) - 0xFEE0)
        val = clean(parts[i + 1])
        if key in opts:
            opts[key] += " " + val
        else:
            opts[key] = val
    return opts


def parse():
    raw = open(SRC, encoding="utf-8").read().replace("\r", "\n")
    lines = [l for l in raw.split("\n")]

    items = []
    chapter = None
    chapter_title = ""
    qtype = None
    cur = None
    expect_title = False

    def flush():
        nonlocal cur
        if cur and cur["stem"].strip():
            items.append(cur)
        cur = None

    for raw_line in lines:
        line = tag_images(clean(raw_line))
        if not line:
            continue

        m = CH_RE.search(line)
        if m:
            flush()
            chapter = int(m.group(1))
            chapter_title = clean(m.group(2))
            expect_title = not chapter_title
            continue

        if expect_title:
            if "答案、解题过程" in line:
                expect_title = False
                continue
            if TYPE_RE.match(line):
                expect_title = False  # 本章没有章名
            else:
                chapter_title = re.sub(r"的?(练习题|习题|复习题|题)$", "", line).strip()
                expect_title = False
                continue

        if "答案、解题过程" in line:
            continue

        mt = TYPE_RE.match(line)
        if mt:
            flush()
            qtype = mt.group(1)
            continue

        mq = Q_RE.match(line)
        if mq and qtype:
            flush()
            cur = {
                "chapter": chapter,
                "chapterTitle": chapter_title,
                "type": qtype,
                "no": int(mq.group(1)),
                "stem": mq.group(2),
                "options": {},
                "answer": "",
                "process": "",
                "point": "",
                "level": "",
                "_field": "stem",
            }
            continue

        if cur is None:
            continue

        hit = False
        for key, field in (("答案：", "answer"), ("解题过程：", "process"),
                           ("知识点：", "point"), ("难易程度：", "level")):
            if line.startswith(key):
                cur[field] = clean(line[len(key):])
                cur["_field"] = field
                hit = True
                break
        if hit:
            continue

        # 选项行（含全角）
        if re.search(r"[ＡA][．.]", line) and cur["_field"] == "stem":
            opts = split_options(line)
            if opts:
                cur["options"].update(opts)
                cur["_field"] = "options"
                continue

        field = cur.get("_field", "stem")
        if field == "options":
            extra = split_options(line)
            if extra:
                cur["options"].update(extra)
            elif cur["options"]:
                last = sorted(cur["options"])[-1]
                cur["options"][last] += " " + line
            continue

        if field in ("answer", "process", "point", "level", "stem"):
            sep = " " if field in ("answer", "process") else ""
            cur[field] = (cur[field] + sep + line).strip() if cur[field] else line
    flush()
    return items


def main():
    os.makedirs(OUT, exist_ok=True)
    items = parse()
    # 统计
    from collections import Counter
    c = Counter((i["type"]) for i in items)
    img = sum(1 for i in items if "\u0001" in i["stem"] or "\u0001" in i["process"])
    noans = sum(1 for i in items if not i["answer"])
    json.dump(items, open(os.path.join(OUT, "parsed.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    report = ["total=%d" % len(items), str(dict(c)),
              "no-answer=%d" % noans, "img=%d" % img]
    open(os.path.join(HERE, "parse_report.txt"), "w", encoding="utf-8").write("\n".join(report))
    report.append("images=%d" % IMG_SEQ[0])
    print("\n".join(report))


if __name__ == "__main__":
    main()
