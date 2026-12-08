# -*- coding: utf-8 -*-
"""把 parsed.json + 传感器复习资料 编译成站点数据 data.js"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
PARSED = os.path.join(HERE, "data", "parsed.json")
CAPS_SRC = os.path.join(HERE, "src", "chuanganqi.txt")
OUT_DIR = os.path.join(HERE, "site", "assets")
os.makedirs(OUT_DIR, exist_ok=True)


def tidy(s):
    s = re.sub(r"\s+", " ", s or "").strip()
    s = s.replace("，。", "。").replace("。。", "。").replace("；；", "；")
    return s


def load_caps():
    txt = open(CAPS_SRC, encoding="utf-8").read()
    lines = [tidy(l) for l in txt.split("\n")]
    caps = []
    for l in lines:
        if not l or len(l) < 8:
            continue
        if l.startswith("题型") or l.startswith("和关键") or l.startswith("考试题型") or l.startswith("客观题知识点"):
            continue
        caps.append(l)
    return caps


def main():
    items = json.load(open(PARSED, encoding="utf-8"))
    chapters = {}
    qs = []
    for i, x in enumerate(items, 1):
        ans_raw = tidy(x["answer"])
        opts = [[k, tidy(v)] for k, v in sorted(x["options"].items())]
        letters = [c for c in re.findall(r"[A-D]", ans_raw)] if opts else []
        multi_blank = len(letters) > 1 and "；" in ans_raw
        if x["type"] == "单项选择题" and opts and letters and not multi_blank:
            kind = "choice"
        elif x["type"] == "单项选择题":
            kind = "multiblank"
        elif x["type"] == "填空题":
            kind = "fill"
        elif x["type"] == "计算题":
            kind = "calc"
        else:
            kind = "design"

        q = {
            "id": i,
            "ch": x["chapter"],
            "chTitle": x["chapterTitle"],
            "type": x["type"],
            "kind": kind,
            "no": x["no"],
            "stem": tidy(x["stem"]),
            "options": opts,
            "answer": letters if kind == "choice" else [],
            "answerText": ans_raw,
            "process": tidy(x["process"]),
            "point": tidy(x["point"]),
            "level": (tidy(x["level"])[:1] if tidy(x["level"])[:1] in ("易", "中", "难") else ""),
        }
        qs.append(q)
        c = chapters.setdefault(x["chapter"], {"no": x["chapter"], "title": x["chapterTitle"], "count": 0})
        c["count"] += 1

    ch_list = [chapters[k] for k in sorted(chapters)]
    by_kind = {}
    for q in qs:
        by_kind[q["kind"]] = by_kind.get(q["kind"], 0) + 1

    caps = load_caps()
    bank = {
        "meta": {
            "title": "自动检测技术及应用（第3版）· 题库",
            "subtitle": "自动检测 / 传感器技术 复习刷题",
            "total": len(qs),
            "byKind": by_kind,
            "chapters": ch_list,
            "capsCount": len(caps),
        },
        "questions": qs,
        "caps": caps,
    }
    payload = json.dumps(bank, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT_DIR, "data.js"), "w", encoding="utf-8") as f:
        f.write("/* 由 build_data.py 生成 */\nwindow.__BANK__=" + payload + ";\n")
    print("questions", len(qs), "byKind", by_kind, "caps", len(caps), "bytes", len(payload.encode()))


if __name__ == "__main__":
    main()
