# 自动检测技术及应用 · 手机刷题

《自动检测技术及应用（第3版）》习题库的手机端刷题页面 —— 纯静态、无后端、点开即刷。

- **510 道题**：单选 95 / 多空选 41 / 填空 293 / 计算 69 / 设计 12
- 每题带 **答案、解题过程、知识点、难度**
- **77 张公式/示意图**已从 Word 里逐张导出并内嵌
- 13 章，另有 **56 条考点速记**
- 手机优先：底部标签栏、大按钮、固定操作条、可"添加到主屏幕"

## 在线地址

- 站点：https://xianweidekun.github.io/sensor-quiz/
- 仓库：https://github.com/xianweidekun/sensor-quiz

（GitHub Pages 托管，纯静态。国内个别网络访问 `github.io` 可能慢，可换 Cloudflare Pages / 自己的域名。）

手机浏览器打开后，用「添加到主屏幕」可以像 App 一样全屏使用（已带 manifest 与图标）。

## 功能

| 模块 | 说明 |
| --- | --- |
| 顺序 / 章节练习 | 按题型、章节筛选，记住上次位置 |
| 随机练习 | 只抽还没刷过的题 |
| 错题重练 / 收藏 | 自动记录，单独成组 |
| 模拟考试 | 只考单选，10/20/30 题，倒计时判分 |
| 答题卡 | 题号网格，颜色区分对/错/未做 |
| 考点速记 | 56 条，可搜索 |
| 进度 | 存浏览器 localStorage；本地服务模式下额外写 `progress.json` |

单选题点选项立即判分；多空选 / 填空 / 计算 / 设计题走「显示答案 → 自评」流程。

## 目录

```
.
├─ index.html          # 站点入口
├─ assets/
│  ├─ app.js           # 路由 / 练习 / 自测 / 考试
│  ├─ data.js          # 题库数据（510 题 + 考点）
│  ├─ style.css        # 样式（含手机端媒体查询）
│  ├─ manifest.json    # PWA 清单
│  ├─ icon-192/512.png # 主屏图标
│  └─ img/formula*.png # 77 张公式与示意图
└─ tools/              # 数据流水线（可选，不影响部署）
   ├─ parse.py         # Word 文本 → 结构化题库
   ├─ build_data.py    # → assets/data.js
   ├─ export_shapes.py # 逐个导出公式图（需 Word）
   ├─ html2text.py     # Word HTML → 带图片占位的文本
   ├─ pack.py          # 打单文件版 / zip
   ├─ server.py        # 本地服务（静态 + 进度落盘）
   └─ src/             # 原始文本与考点笔记
```

## 本地运行

```bash
python tools/server.py         # http://127.0.0.1:8124
```

或任意静态服务器：`python -m http.server 8124`

## 数据来源

《自动检测技术及应用（第3版）》习题、答案、解题过程（Word），
以及《2024 传感器技术及应用复习资料》（docx，用于考点速记）。

- 原文档中部分公式以图片形式嵌入，已逐张导出为 `assets/img/formula*.png`
- 12 道设计题原文答案为「请上网查阅资料」，无标准答案
