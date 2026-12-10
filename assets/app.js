/* ===== 自动检测技术及应用 · 题库刷题 ===== */
(function () {
  'use strict';

  var BANK = window.__BANK__;
  var QS = BANK.questions;
  var META = BANK.meta;
  var CAPS = BANK.caps || [];
  var FORMULAS = BANK.formulas || [];
  var BY_ID = {};
  QS.forEach(function (q) { BY_ID[q.id] = q; });

  var KIND_NAME = { choice: '单选题', multiblank: '多空选择题', fill: '填空题', calc: '计算题', design: '设计题' };
  var LS_KEY = 'sensor_quiz_state_v1';

  /* ---------------- 状态 ---------------- */
  var DEFAULTS = {
    progress: {},
    settings: { theme: 'light', filter: 'all', autoNext: true },
    cursors: {},
    session: null
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return clone(DEFAULTS);
      var s = JSON.parse(raw) || {};
      var out = clone(DEFAULTS);
      out.progress = s.progress || {};
      out.cursors = s.cursors || {};
      out.session = s.session || null;
      out.settings = Object.assign(clone(DEFAULTS.settings), s.settings || {});
      return out;
    } catch (e) { return clone(DEFAULTS); }
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var state = loadState();

  var SERVER_MODE = false;
  function saveState() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
    schedulePush();
  }
  var pushTimer = null;
  function schedulePush() {
    if (!SERVER_MODE) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
  }
  function push() {
    pushTimer = null;
    fetch('api/progress', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 1, progress: state.progress, cursors: state.cursors, settings: state.settings, session: state.session })
    }).then(function (r) { setBadge(r.ok); }).catch(function () { setBadge(false); });
  }
  function setBadge(ok) {
    var el = document.getElementById('syncBadge');
    if (!el) return;
    el.textContent = ok ? '已存本地' : '仅本浏览器';
    el.className = 'sync-badge' + (ok ? ' is-on' : '');
  }
  function initServer() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    fetch('api/ping', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (info) {
        if (!info || !info.ok) return;
        SERVER_MODE = true;
        setBadge(true);
        var hadLocal = false;
        try { hadLocal = !!localStorage.getItem(LS_KEY); } catch (e) {}
        return fetch('api/progress', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (remote) {
            if (remote && remote.progress) {
              Object.keys(remote.progress).forEach(function (id) {
                var inc = remote.progress[id], cur = state.progress[id];
                if (!cur || (inc.n || 0) >= (cur.n || 0)) state.progress[id] = inc;
              });
              if (remote.cursors) state.cursors = remote.cursors;
              if (!hadLocal && remote.settings) state.settings = Object.assign(state.settings, remote.settings);
              if (!state.session && remote.session) state.session = remote.session;
              saveState();
              render();
            }
            setBadge(true);
          });
      }).catch(function () {});
  }

  function prog(id) { return state.progress[id] || (state.progress[id] = { n: 0, wrong: 0 }); }
  function isFav(id) { return !!(state.progress[id] && state.progress[id].fav); }

  var S = { practice: null, exam: null, result: null, drawer: false, capsQuery: '' };

  /* ---------------- 工具 ---------------- */
  var ESPN = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ESPN[c]; }); }
  function mathHtml(str) {
    var out = esc(str);
    var re = /\\frac\{([^{}]*)\}\{([^{}]*)\}/g;
    var prev;
    do {
      prev = out;
      out = out.replace(re, function (m, a, b) {
        return '<span class="frac"><span class="num">' + a + '</span><span class="den">' + b + '</span></span>';
      });
    } while (out !== prev);
    return out;
  }

  function imgSrc(f) {
    return (window.__IMGS && window.__IMGS[f]) || ('assets/img/' + f);
  }
  function rich(s) {
    return esc(s).replace(/\[\[IMG:([A-Za-z0-9._-]+)\]\]/g, function (m, f) {
      return '<img class="qimg" src="' + imgSrc(f) + '" alt="公式/示意图">';
    });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function sameSet(a, b) { return a.length === b.length && a.slice().sort().join('') === b.slice().sort().join(''); }
  function fmtClock(ms) {
    if (ms < 0) ms = 0;
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    s = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 1600);
  }

  /* ---------------- 统计 ---------------- */
  function overall() {
    var a = 0, r = 0, w = 0, f = 0;
    Object.keys(state.progress).forEach(function (id) {
      var p = state.progress[id];
      if (p.fav) f++;
      if (p.r === 'right') { a++; r++; } else if (p.r === 'wrong') { a++; w++; }
    });
    return { total: QS.length, answered: a, right: r, wrong: w, fav: f, rate: a ? Math.round(r / a * 100) : 0 };
  }
  function chapterStat(no) {
    var list = QS.filter(function (q) { return q.ch === no; });
    var ans = 0, right = 0;
    list.forEach(function (q) {
      var p = state.progress[q.id];
      if (!p) return;
      if (p.r) ans++;
      if (p.r === 'right') right++;
    });
    return { count: list.length, answered: ans, right: right, rate: ans ? Math.round(right / ans * 100) : 0 };
  }
  function currentFilter() { return state.settings.filter || 'all'; }

  /* ---------------- 路由 ---------------- */
  function route() {
    var raw = (location.hash || '#/home').slice(1);
    var parts = raw.split('?');
    return { path: parts[0] || '/home', params: new URLSearchParams(parts[1] || '') };
  }
  function go(h) { if (location.hash === h) render(); else location.hash = h; }

  /* ---------------- 练习 ---------------- */
  function startPractice(mode, opts) {
    opts = opts || {};
    var chapter = opts.chapter || 0;
    var type = opts.type || currentFilter();
    var list;
    if (mode === 'wrong') {
      list = QS.filter(function (q) { var p = state.progress[q.id]; return p && p.r === 'wrong'; });
    } else if (mode === 'fav') {
      list = QS.filter(function (q) { return isFav(q.id); });
    } else if (mode === 'one') {
      list = BY_ID[opts.id] ? [BY_ID[opts.id]] : [];
    } else {
      list = QS.filter(function (q) {
        if (chapter && q.ch !== chapter) return false;
        if (type !== 'all' && q.kind !== type) return false;
        return true;
      });
      if (mode === 'random') {
        var fresh = list.filter(function (q) { var p = state.progress[q.id]; return !(p && p.r); });
        list = shuffle(fresh.length ? fresh : list);
        if (fresh.length) toast('随机练习：' + fresh.length + ' 道还没刷过');
      }
    }
    if (!list.length) { toast('该范围暂无题目'); return; }

    var key = mode + '|' + chapter + '|' + type;
    if (mode === 'seq' && state.session && state.session.key === key &&
        state.session.qids && state.session.qids.length === list.length && state.session.idx < list.length) {
      S.practice = state.session;
      S.practice.local = S.practice.local || {};
      go('#/practice');
      toast('继续上次：第 ' + (S.practice.idx + 1) + ' / ' + list.length + ' 题');
      return;
    }
    var startIdx = 0;
    if (mode === 'seq') {
      var cur = state.cursors && state.cursors[key];
      if (cur && cur.idx > 0 && cur.idx < list.length) startIdx = cur.idx;
    }
    var title;
    if (mode === 'wrong') title = '错题重练';
    else if (mode === 'fav') title = '收藏练习';
    else if (mode === 'one') title = list[0].chTitle + ' · 第' + list[0].no + '题';
    else title = (chapter ? '第' + chapter + '章 ' + list[0].chTitle : '全部题目') +
      (type !== 'all' ? ' · ' + KIND_NAME[type] : '') + (mode === 'random' ? ' · 随机' : '');

    S.practice = { mode: mode, key: key, qids: list.map(function (q) { return q.id; }), idx: startIdx, title: title, local: {}, startedAt: Date.now() };
    S.drawer = false;
    state.session = S.practice;
    saveState();
    go('#/practice');
    if (startIdx > 0) toast('从上次的第 ' + (startIdx + 1) + ' 题继续');
  }

  function updateCursor() {
    var s = S.practice;
    if (!s || s.mode !== 'seq') return;
    state.cursors[s.key] = { idx: s.idx, at: Date.now() };
    saveState();
  }

  function record(q, correct) {
    var p = prog(q.id);
    p.r = correct ? 'right' : 'wrong';
    p.n = (p.n || 0) + 1;
    p.at = Date.now();
    if (!correct) { p.wrong = (p.wrong || 0) + 1; p.lastWrong = Date.now(); }
    saveState();
  }

  /* ---------------- 首页 ---------------- */
  function tabbar(active) {
    var items = [
      { k: 'home', ico: '📖', label: '练习', act: 'home' },
      { k: 'wrong', ico: '🔁', label: '错题', act: 'start', mode: 'wrong' },
      { k: 'fav', ico: '⭐', label: '收藏', act: 'start', mode: 'fav' },
      { k: 'caps', ico: '📘', label: '考点', act: 'caps' }
    ];
    return '<nav class="tabbar">' + items.map(function (it) {
      var on = (it.k === active) ? ' is-on' : '';
      var attr = 'data-action="' + it.act + '"' + (it.mode ? ' data-mode="' + it.mode + '"' : '');
      return '<button class="tab' + on + '" ' + attr + '>' +
        '<span class="ico">' + it.ico + '</span><span>' + it.label + '</span></button>';
    }).join('') + '</nav>';
  }

  function topbar() {
    var dark = state.settings.theme === 'dark';
    return '<div class="topbar">' +
      '<a class="brand" href="#/home">' +
        '<div class="brand-mark">测</div>' +
        '<div class="brand-text"><div class="brand-title">自动检测技术 · 题库</div>' +
        '<div class="brand-sub">' + META.total + ' 题 · 含答案与解题过程</div></div>' +
      '</a>' +
      '<div class="topbar-actions">' +
        '<span id="syncBadge" class="sync-badge' + (SERVER_MODE ? ' is-on' : '') + '">' + (SERVER_MODE ? '已存本地' : '仅本浏览器') + '</span>' +
        '<button class="icon-btn" data-action="theme" title="切换主题">' + (dark ? '☀️' : '🌙') + '</button>' +
      '</div></div>';
  }

  function stat(v, label, unit) {
    return '<div class="stat"><div class="stat-value">' + v + (unit ? '<span class="unit">' + unit + '</span>' : '') + '</div><div class="stat-label">' + label + '</div></div>';
  }
  function quick(mode, ico, title, desc, disabled) {
    return '<button class="quick" data-action="start" data-mode="' + mode + '"' + (disabled ? ' disabled style="opacity:.55;cursor:not-allowed"' : '') + '>' +
      '<div class="quick-title"><span class="quick-ico">' + ico + '</span>' + title + '</div>' +
      '<div class="quick-desc">' + desc + '</div></button>';
  }

  function homeView() {
    var st = overall();
    var f = currentFilter();
    var freshCount = QS.filter(function (q) {
      if (f !== 'all' && q.kind !== f) return false;
      var p = state.progress[q.id];
      return !(p && p.r);
    }).length;

    var chapters = META.chapters.map(function (c) {
      var cs = chapterStat(c.no);
      var pct = cs.count ? Math.round(cs.answered / cs.count * 100) : 0;
      return '<button class="chapter" data-action="chapter" data-chapter="' + c.no + '">' +
        '<div class="chapter-top"><span class="chapter-name">第' + c.no + '章 ' + esc(c.title) + '</span>' +
          '<span class="chapter-count">' + c.count + ' 题</span></div>' +
        '<div class="chapter-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="chapter-meta"><span>已练 ' + cs.answered + '</span><span>正确率 ' + (cs.answered ? cs.rate + '%' : '—') + '</span></div>' +
      '</button>';
    }).join('');

    var chip = function (v, label) {
      return '<button class="chip" aria-pressed="' + (f === v) + '" data-action="filter" data-filter="' + v + '">' + label + '</button>';
    };

    return '<div class="shell">' + topbar() +
      '<section class="hero">' +
        '<h1>自动检测技术及应用（第3版）· 题库精练</h1>' +
        '<p>' + META.total + ' 道题（单选 ' + META.byKind.choice + ' / 多空选 ' + META.byKind.multiblank + ' / 填空 ' + META.byKind.fill +
          ' / 计算 ' + META.byKind.calc + ' / 设计 ' + META.byKind.design + '），每道都带<b>答案、解题过程、知识点、难度</b>；' +
          '另有 ' + META.capsCount + ' 条考点速记。进度自动保存。</p>' +
        '<div class="stats">' + stat(st.total, '题库总量') + stat(st.answered, '已练习') + stat(st.rate, '正确率', '%') + stat(st.wrong, '错题数') + '</div>' +
      '</section>' +

      '<div class="section-head"><span class="section-title">快速开始</span><span class="section-hint">选择题型后开始</span></div>' +
      '<div class="chips">' + chip('all', '全部题型') + chip('choice', '单选') + chip('multiblank', '多空选') +
        chip('fill', '填空') + chip('calc', '计算') + chip('design', '设计') + '</div>' +
      '<div class="quick-grid">' +
        quick('seq', '📖', '顺序练习', '按章节顺序刷') +
        quick('random', '🎲', '随机练习', freshCount ? '还有 ' + freshCount + ' 题没刷' : '全部刷过，随机重刷') +
        quick('wrong', '🔁', '错题重练', st.wrong ? st.wrong + ' 道待攻克' : '暂无错题', !st.wrong) +
        quick('fav', '⭐', '我的收藏', st.fav ? st.fav + ' 道收藏' : '暂无收藏', !st.fav) +
      '</div>' +

      '<div class="section-head"><span class="section-title">模拟考试</span><span class="section-hint">只考单选题 · 交卷判分</span></div>' +
      '<div class="card exam-setup">' +
        '<div class="exam-row"><span class="exam-label">题量</span>' +
          '<select class="nice" data-action="exam-count">' +
            [10, 20, 30].map(function (n) { return '<option value="' + n + '">' + n + ' 题</option>'; }).join('') +
          '</select>' +
          '<span class="section-hint" style="margin:0">单选共 ' + META.byKind.choice + ' 题</span>' +
        '</div>' +
        '<div class="exam-row"><button class="btn btn--primary" data-action="exam-start">开始考试</button></div>' +
      '</div>' +

      '<div class="section-head"><span class="section-title">章节练习</span><span class="section-hint">共 ' + META.chapters.length + ' 章 · ' + META.total + ' 题</span></div>' +
      '<div class="chapter-list">' + chapters + '</div>' +

      '<div class="section-head"><span class="section-title">考点速记</span><span class="section-hint">' + META.capsCount + ' 条</span></div>' +
      '<button class="resume" data-action="caps" style="margin-top:0">' +
        '<span class="resume-title">📘 打开考点速记清单</span>' +
        '<span class="resume-meta">传感器定义、误差、应变片、热电偶、电感电容、压电、光电…</span></button>' +
      '<button class="resume" data-action="formulas" style="margin-top:10px">' +
        '<span class="resume-title">🧮 计算题公式速查</span>' +
        '<span class="resume-meta">' + META.formulaCount + ' 条公式 · 按 13 章整理，标注对应例题</span></button>' +

      tabbar('home') +
      '<div class="footer-note">题目来源：《自动检测技术及应用（第3版）》习题、答案、解题过程。<br>' +
        '部分计算题的公式在原文中是图片，此处解题过程可能不完整，以教材为准。<br>' +
        '<button data-action="reset">清空本机练习进度</button></div>' +
    '</div>';
  }

  /* ---------------- 练习页 ---------------- */
  function practiceView() {
    var s = S.practice;
    if (!s || !s.qids.length) {
      return '<div class="shell"><div class="empty"><span class="empty-ico">📚</span>没有进行中的练习<br><br>' +
        '<button class="btn btn--primary" data-action="home">返回首页</button></div></div>';
    }
    var q = BY_ID[s.qids[s.idx]];
    var loc = s.local[q.id] || (s.local[q.id] = { pick: [], revealed: false, locked: false, correct: null });
    var total = s.qids.length;
    var pct = Math.round((s.idx + 1) / total * 100);
    var isChoice = q.kind === 'choice';

    var body;
    if (isChoice) {
      body = '<div class="options">' + q.options.map(function (o) {
        var cls = 'opt';
        var mark = '';
        if (loc.locked) {
          var isRight = q.answer.indexOf(o[0]) >= 0;
          var picked = loc.pick.indexOf(o[0]) >= 0;
          if (isRight) { cls += ' is-correct'; mark = '<span class="opt-mark">✓</span>'; }
          else if (picked) { cls += ' is-wrong'; mark = '<span class="opt-mark">✕</span>'; }
          else cls += ' is-dim';
        } else if (loc.pick.indexOf(o[0]) >= 0) cls += ' is-picked';
        return '<button class="' + cls + '" data-action="pick" data-key="' + o[0] + '"' + (loc.locked ? ' disabled' : '') + '>' +
          '<span class="opt-key">' + o[0] + '</span><span class="opt-text">' + esc(o[1]) + '</span>' + mark + '</button>';
      }).join('') + '</div>';

      if (loc.locked) {
        body += '<div class="feedback ' + (loc.correct ? 'is-ok' : 'is-bad') + '">' +
          '<span>' + (loc.correct ? '✅' : '❌') + '</span><div class="feedback-main">' +
          '<b>' + (loc.correct ? '回答正确' : '回答错误') + '</b>' +
          '<div class="feedback-ans">答案：' + q.answer.join('') + '　' + rich(ansText(q)) + '</div>' +
          answerDetail(q, true, true) + '</div></div>';
      } else {
        body += '<div class="toolbar" style="margin:2px 0 12px"><button class="btn btn--ghost btn--sm" data-action="reveal">不会，看答案</button></div>';
      }
    } else {
      var mbOpts = '';
      if (q.kind === 'multiblank' && q.options.length) {
        mbOpts = '<div class="multiblank-opts">' + q.options.map(function (o) {
          return '<div class="mb-opt"><b>' + o[0] + '</b>' + rich(o[1]) + '</div>';
        }).join('') + '</div>';
      }
      body = '<div class="self-q">' + rich(q.stem) + '</div>' + mbOpts + answerDetail(q, loc.revealed);

      if (!loc.revealed) {
        body += '<div class="self-foot"><button class="btn btn--primary" data-action="reveal">显示答案</button>' +
          '<span class="hint">先自己写/算一遍，再对照答案</span></div>';
      } else if (!loc.locked) {
        body += '<div class="self-foot">' +
          '<button class="btn btn--primary" data-action="self-right">我答对了</button>' +
          '<button class="btn" data-action="self-wrong">答错了</button>' +
          '<button class="btn btn--ghost" data-action="next">跳过</button></div>';
      }
    }

    return '<div class="shell shell--narrow">' +
      '<div class="practice-top"><div class="ptop-row">' +
        '<button class="icon-btn" data-action="home" title="返回">←</button>' +
        '<div class="ptop-title">' + esc(s.title) + '</div>' +
        '<div class="ptop-count">' + (s.idx + 1) + ' / ' + total + '</div>' +
        '<button class="icon-btn" data-action="fav" title="收藏">' + (isFav(q.id) ? '⭐' : '☆') + '</button>' +
      '</div><div class="pbar"><i style="width:' + pct + '%"></i></div></div>' +

      '<div class="card qcard">' +
        '<div class="qmeta"><span class="tag ' + (q.kind === 'choice' ? '' : 'tag--multi') + '">' + KIND_NAME[q.kind] + '</span>' +
          '<span>第' + q.ch + '章 ' + esc(q.chTitle) + ' · 第' + q.no + '题</span>' +
          (q.level ? '<span class="qmeta-right">难度：' + esc(q.level) + '</span>' : '') + '</div>' +
        (isChoice ? '<h2 class="stem">' + rich(q.stem) + '</h2>' : '') +
        body +
      '</div>' +

      '<div class="practice-foot">' +
        '<button class="btn" data-action="prev"' + (s.idx === 0 ? ' disabled' : '') + '>上一题</button>' +
        '<button class="btn btn--ghost" data-action="drawer-open">答题卡</button>' +
        '<div class="spacer"></div>' +
        (s.idx === total - 1 ? '<button class="btn btn--primary" data-action="finish">完成练习</button>'
          : '<button class="btn btn--primary" data-action="next">下一题</button>') +
      '</div>' +
      (S.drawer ? drawer(s) : '') +
    '</div>';
  }

  function ansText(q) {
    if (!q.options.length) return '';
    return q.answer.map(function (k) {
      var o = q.options.filter(function (x) { return x[0] === k; })[0];
      return o ? o[1] : '';
    }).join(' / ');
  }

  function answerDetail(q, show, hideAnswer) {
    if (!show) return '';
    var html = '<div class="answer-box"><div class="answer-head">✅ 答案与解析</div><div class="answer-body">';
    if (!hideAnswer) {
      html += '<div class="ans-line"><span class="k">答案</span>' + rich(q.answerText) + '</div>';
    }
    if (q.process) html += '<div class="ans-sub"><span class="k">解题</span>' + rich(q.process) + '</div>';
    if (q.point) html += '<div class="ans-sub"><span class="k pt">知识点</span>' + rich(q.point) + '</div>';
    if (q.level) html += '<div class="ans-sub"><span class="k lv">难度</span>' + esc(q.level) +
      '　<span class="k">来源</span>第' + q.ch + '章 第' + q.no + '题</div>';
    return html + '</div></div>';
  }

  function drawer(s) {
    var cells = s.qids.map(function (id, i) {
      var loc = s.local[id];
      var cls = 'gnum';
      if (i === s.idx) cls += ' is-current';
      if (loc && loc.locked) cls += loc.correct ? ' is-right' : ' is-wrong';
      return '<button class="' + cls + '" data-action="jump" data-idx="' + i + '">' + (i + 1) + '</button>';
    }).join('');
    return '<div class="drawer-mask" data-action="drawer-close"><div class="drawer" data-stop="1">' +
      '<div class="drawer-head"><span class="drawer-title">答题卡</span>' +
      '<span class="drawer-legend"><span><i class="legend-dot dot-right"></i>对</span>' +
      '<span><i class="legend-dot dot-wrong"></i>错</span><span><i class="legend-dot dot-todo"></i>未做</span></span></div>' +
      '<div class="grid-nums">' + cells + '</div></div></div>';
  }

  /* ---------------- 交互 ---------------- */
  function pickOption(key) {
    var s = S.practice; if (!s) return;
    var q = BY_ID[s.qids[s.idx]];
    var loc = s.local[q.id];
    if (!loc || loc.locked) return;
    loc.pick = [key];
    loc.locked = true;
    loc.correct = sameSet(loc.pick, q.answer);
    record(q, loc.correct);
    render();
    if (state.settings.autoNext && loc.correct) setTimeout(nextQ, 700);
  }

  function reveal() {
    var s = S.practice; if (!s) return;
    var q = BY_ID[s.qids[s.idx]];
    var loc = s.local[q.id] || (s.local[q.id] = { pick: [] });
    loc.revealed = true;
    if (q.kind === 'choice' && !loc.locked) { loc.locked = true; loc.correct = false; record(q, false); }
    render();
  }

  function selfJudge(ok) {
    var s = S.practice; if (!s) return;
    var q = BY_ID[s.qids[s.idx]];
    var loc = s.local[q.id];
    if (!loc || loc.locked) return;
    loc.locked = true;
    loc.correct = ok;
    record(q, ok);
    render();
    if (state.settings.autoNext && ok) setTimeout(nextQ, 500);
  }

  function nextQ() {
    var s = S.practice; if (!s) return;
    if (s.idx < s.qids.length - 1) { s.idx++; updateCursor(); saveState(); render(); }
    else finishPractice();
  }
  function prevQ() {
    var s = S.practice; if (!s) return;
    if (s.idx > 0) { s.idx--; updateCursor(); saveState(); render(); }
  }

  function finishPractice() {
    var s = S.practice; if (!s) return;
    var right = 0, wrong = 0, wrongIds = [];
    s.qids.forEach(function (id) {
      var loc = s.local[id];
      if (!loc || !loc.locked) return;
      if (loc.correct) right++; else { wrong++; wrongIds.push(id); }
    });
    S.result = {
      kind: 'practice', title: s.title, total: s.qids.length, right: right, wrong: wrong,
      wrongIds: wrongIds, score: s.qids.length ? Math.round(right / s.qids.length * 100) : 0,
      duration: Date.now() - (s.startedAt || Date.now())
    };
    if (s.key) state.cursors[s.key] = { idx: 0, at: Date.now() };
    state.session = null;
    saveState();
    go('#/summary');
  }

  /* ---------------- 考试 ---------------- */
  function startExam() {
    var pool = QS.filter(function (q) { return q.kind === 'choice'; });
    var n = S.examCount || 20;
    var qids = shuffle(pool).slice(0, Math.min(n, pool.length)).map(function (q) { return q.id; });
    S.exam = { qids: qids, idx: 0, picks: {}, endsAt: Date.now() + qids.length * 60 * 1000, duration: qids.length * 60000 };
    startExamTimer();
    go('#/exam');
  }
  function startExamTimer() {
    if (!S.exam) return;
    clearInterval(S.exam.timer);
    S.exam.timer = setInterval(function () {
      if (!S.exam) { clearInterval(this); return; }
      var left = S.exam.endsAt - Date.now();
      var el = document.getElementById('examLeft');
      if (el) { el.textContent = fmtClock(left); el.parentNode.classList.toggle('is-low', left < 60000); }
      if (left <= 0) { clearInterval(S.exam.timer); submitExam(true); }
    }, 500);
  }
  function examView() {
    var e = S.exam;
    if (!e) return '<div class="shell"><div class="empty"><span class="empty-ico">📝</span>没有进行中的考试<br><br>' +
      '<button class="btn btn--primary" data-action="home">返回首页</button></div></div>';
    var q = BY_ID[e.qids[e.idx]];
    var pick = e.picks[q.id] || [];
    var total = e.qids.length;
    var opts = q.options.map(function (o) {
      var cls = 'opt' + (pick.indexOf(o[0]) >= 0 ? ' is-picked' : '');
      return '<button class="' + cls + '" data-action="exam-pick" data-key="' + o[0] + '">' +
        '<span class="opt-key">' + o[0] + '</span><span class="opt-text">' + rich(o[1]) + '</span></button>';
    }).join('');
    return '<div class="shell shell--narrow">' +
      '<div class="practice-top"><div class="ptop-row">' +
        '<button class="icon-btn" data-action="exam-quit" title="退出">←</button>' +
        '<div class="ptop-title">模拟考试 · ' + total + ' 题</div>' +
        '<div class="ptop-count">' + (e.idx + 1) + ' / ' + total + '</div>' +
        '<span class="exam-clock">⏱ <span id="examLeft">' + fmtClock(e.endsAt - Date.now()) + '</span></span>' +
      '</div><div class="pbar"><i style="width:' + Math.round((e.idx + 1) / total * 100) + '%"></i></div></div>' +
      '<div class="card qcard"><div class="qmeta"><span class="tag">单选题</span>' +
        '<span>第' + q.ch + '章 · 第' + q.no + '题</span></div>' +
        '<h2 class="stem">' + rich(q.stem) + '</h2><div class="options">' + opts + '</div></div>' +
      '<div class="practice-foot"><button class="btn" data-action="exam-prev"' + (e.idx === 0 ? ' disabled' : '') + '>上一题</button>' +
        '<div class="spacer"></div>' +
        (e.idx === total - 1 ? '<button class="btn btn--primary" data-action="exam-submit">交卷</button>'
          : '<button class="btn btn--primary" data-action="exam-next">下一题</button>') +
      '</div></div>';
  }
  function examPick(k) {
    var e = S.exam; if (!e) return;
    var q = BY_ID[e.qids[e.idx]];
    e.picks[q.id] = [k];
    render();
  }
  function submitExam(auto) {
    var e = S.exam; if (!e) return;
    if (!auto) {
      var un = e.qids.filter(function (id) { return !(e.picks[id] && e.picks[id].length); }).length;
      if (!confirm(un ? '还有 ' + un + ' 题未答，确定交卷？' : '确定交卷？')) return;
    }
    clearInterval(e.timer);
    var right = 0, wrongIds = [], picks = {};
    e.qids.forEach(function (id) {
      var q = BY_ID[id], pick = (e.picks[id] || []).slice();
      picks[id] = pick;
      var ok = sameSet(pick, q.answer);
      record(q, ok);
      if (ok) right++; else wrongIds.push(id);
    });
    var total = e.qids.length;
    S.result = {
      kind: 'exam', title: '模拟考试', total: total, right: right, wrong: total - right,
      wrongIds: wrongIds, picks: picks, score: Math.round(right / total * 100),
      duration: e.duration - Math.max(0, e.endsAt - Date.now()), auto: !!auto
    };
    S.exam = null;
    go('#/summary');
  }

  /* ---------------- 结果 ---------------- */
  function summaryView() {
    var r = S.result;
    if (!r) return '<div class="shell"><div class="empty"><span class="empty-ico">📊</span>暂无结果<br><br>' +
      '<button class="btn btn--primary" data-action="home">返回首页</button></div></div>';
    var color = r.score >= 85 ? 'var(--ok)' : r.score >= 60 ? 'var(--gold)' : 'var(--bad)';
    var deg = r.score * 3.6;
    var list = r.wrongIds.slice(0, 60).map(function (id) {
      var q = BY_ID[id];
      return '<div class="list-item" data-action="open" data-id="' + id + '">' +
        '<div class="li-head"><span class="tag">' + KIND_NAME[q.kind] + '</span><span>第' + q.ch + '章 第' + q.no + '题</span>' +
        (r.picks && r.picks[id] && r.picks[id].length ? '<span style="margin-left:auto">你选了 ' + r.picks[id].join('') + '</span>' : '') + '</div>' +
        '<div class="li-stem">' + rich(q.stem) + '</div>' +
        '<div class="li-ans">答案：<b>' + rich(q.answerText) + '</b></div></div>';
    }).join('');
    return '<div class="shell shell--narrow">' + topbar() +
      '<div class="card score-wrap"><div class="score-ring" style="background:conic-gradient(' + color + ' ' + deg + 'deg, var(--line) ' + deg + 'deg)">' +
        '<div class="score-num">' + r.score + '<small>分</small></div></div>' +
        '<div class="score-title">' + (r.kind === 'exam' ? (r.auto ? '时间到，已自动交卷' : '交卷完成') : '本轮练习完成') + '</div>' +
        '<div class="score-sub">' + esc(r.title) + ' · 用时 ' + fmtClock(r.duration) + '</div>' +
        '<div class="result-stats"><div class="mini-stat"><b>' + r.total + '</b><span>总题数</span></div>' +
        '<div class="mini-stat"><b style="color:var(--ok)">' + r.right + '</b><span>答对</span></div>' +
        '<div class="mini-stat"><b style="color:var(--bad)">' + r.wrong + '</b><span>答错</span></div></div></div>' +
      (r.wrongIds.length ? '<div class="section-head"><span class="section-title">错题回顾</span><span class="section-hint">点击查看原题</span></div>' +
        '<div class="list">' + list + '</div>'
        : '<div class="card" style="margin-top:16px"><div class="empty">🎉 全部答对</div></div>') +
      '<div class="toolbar" style="margin-top:20px"><button class="btn btn--primary" data-action="retry-wrong"' +
        (r.wrongIds.length ? '' : ' disabled') + '>重做错题</button>' +
        '<button class="btn" data-action="home">返回首页</button></div></div>';
  }

  /* ---------------- 考点速记 ---------------- */
  function capsView() {
    var q = S.capsQuery || '';
    var list = CAPS.filter(function (c) { return !q || c.indexOf(q) >= 0; });
    return '<div class="shell shell--narrow">' + topbar() +
      '<div class="section-head"><span class="section-title">考点速记</span>' +
      '<span class="section-hint">' + list.length + ' / ' + CAPS.length + ' 条</span></div>' +
      '<input class="input" id="capsSearch" placeholder="搜索考点，例如：应变片、热电偶" value="' + esc(q) + '" />' +
      '<div class="section"></div><div class="list">' +
      list.map(function (c, i) {
        return '<div class="caps-item"><span class="caps-idx">' + (i + 1) + '</span>' + esc(c) + '</div>';
      }).join('') + '</div>' +
      tabbar('caps') +
      '<div class="footer-note">摘自《2024 传感器技术及应用复习资料》<br><button data-action="home">返回首页</button></div></div>';
  }

  /* ---------------- 公式速查 ---------------- */
  function formulasView() {
    var q = S.formulaQuery || '';
    var total = FORMULAS.reduce(function (a, c) { return a + c.items.length; }, 0);
    var html = FORMULAS.map(function (c) {
      var items = c.items.filter(function (it) {
        return !q || (it.f + it.n + it.ex).indexOf(q) >= 0;
      });
      if (!items.length) return '';
      return '<div class="fgroup fg-' + c.lv + '">' +
        '<div class="fg-head"><span class="fg-badge">' + c.lv + '</span>' +
          '<span class="fg-name">' + esc(c.name.replace(/^[SABC] 级 · /, '')) + '</span>' +
          '<span class="fg-count">' + items.length + ' 条</span></div>' +
        (c.note ? '<div class="fg-note">' + esc(c.note) + '</div>' : '') +
        items.map(function (it) {
          return '<div class="formula-row">' +
            '<div class="fml">' + mathHtml(it.f) + '</div>' +
            '<div class="fdesc">' + esc(it.n) + '</div>' +
            '<div class="fex">第' + it.ch + '章 · 例题 ' + esc(it.ex) + '</div>' +
          '</div>';
        }).join('') + '</div>';
    }).join('');

    return '<div class="shell shell--narrow">' + topbar() +
      '<div class="section-head"><span class="section-title">计算题公式速查</span>' +
      '<span class="section-hint">' + total + ' 条 · 按重要度排序</span></div>' +
      '<input class="input" id="formulaSearch" placeholder="搜公式 / 关键词，例如：灵敏度、光栅、分度表" value="' + esc(q) + '" />' +
      '<div class="section"></div>' + html +
      '<div class="footer-note">S 级先过一遍再往下看，时间紧就只背 S 级<br>' +
      '<button data-action="home">返回首页</button>　·　<button data-action="caps">考点速记</button></div></div>';
  }

  /* ---------------- 渲染 ---------------- */
  var app = document.getElementById('app');

  function render() {
    var r = route();
    document.body.dataset.view = (r.path || '/home').replace('/', '') || 'home';
    if (r.path === '/practice' && !S.practice && state.session && state.session.qids && state.session.qids.length) {
      S.practice = state.session;
      S.practice.local = S.practice.local || {};
    }
    var keep = (r.path === '/practice' || r.path === '/exam');
    var y = window.scrollY;
    switch (r.path) {
      case '/practice': app.innerHTML = practiceView(); break;
      case '/exam': app.innerHTML = examView(); break;
      case '/summary': app.innerHTML = summaryView(); break;
      case '/caps': app.innerHTML = capsView(); break;
      case '/formulas': app.innerHTML = formulasView(); break;
      default: app.innerHTML = homeView();
    }
    if (keep) requestAnimationFrame(function () { window.scrollTo(0, y); });
    else window.scrollTo(0, 0);
  }

  /* ---------------- 事件 ---------------- */
  function onClick(ev) {
    var el = ev.target.closest('[data-action]');
    if (!el) return;
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return;
    var a = el.getAttribute('data-action');
    ev.preventDefault();

    switch (a) {
      case 'home': go('#/home'); break;
      case 'theme':
        state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = state.settings.theme;
        saveState(); render(); break;
      case 'filter': state.settings.filter = el.getAttribute('data-filter'); saveState(); render(); break;
      case 'start': startPractice(el.getAttribute('data-mode'), {}); break;
      case 'chapter': startPractice('seq', { chapter: +el.getAttribute('data-chapter') }); break;
      case 'pick': pickOption(el.getAttribute('data-key')); break;
      case 'reveal': reveal(); break;
      case 'self-right': selfJudge(true); break;
      case 'self-wrong': selfJudge(false); break;
      case 'next': nextQ(); break;
      case 'prev': prevQ(); break;
      case 'finish': finishPractice(); break;
      case 'fav': {
        var s = S.practice; if (!s) break;
        var p = prog(s.qids[s.idx]);
        p.fav = !p.fav; saveState();
        toast(p.fav ? '已收藏' : '已取消收藏'); render(); break;
      }
      case 'drawer-open': S.drawer = true; render(); break;
      case 'drawer-close': if (ev.target.closest('[data-stop]')) return; S.drawer = false; render(); break;
      case 'jump': {
        var i = +el.getAttribute('data-idx');
        if (S.exam) S.exam.idx = i; else if (S.practice) S.practice.idx = i;
        S.drawer = false; updateCursor(); saveState(); render(); break;
      }
      case 'open': startPractice('one', { id: +el.getAttribute('data-id') }); break;
      case 'exam-start': startExam(); break;
      case 'exam-pick': examPick(el.getAttribute('data-key')); break;
      case 'exam-next': if (S.exam && S.exam.idx < S.exam.qids.length - 1) { S.exam.idx++; render(); } break;
      case 'exam-prev': if (S.exam && S.exam.idx > 0) { S.exam.idx--; render(); } break;
      case 'exam-submit': submitExam(false); break;
      case 'exam-quit': if (S.exam && confirm('退出后本次作答不计分，确定？')) { clearInterval(S.exam.timer); S.exam = null; go('#/home'); } break;
      case 'caps': go('#/caps'); break;
      case 'formulas': go('#/formulas'); break;
      case 'retry-wrong': {
        var r = S.result; if (!r || !r.wrongIds.length) break;
        S.practice = { mode: 'wrong', key: '', qids: r.wrongIds.slice(), idx: 0, title: '错题重练', local: {}, startedAt: Date.now() };
        S.drawer = false; go('#/practice'); break;
      }
      case 'reset':
        if (confirm('清空全部练习进度、错题、收藏？')) {
          state = clone(DEFAULTS);
          document.documentElement.dataset.theme = state.settings.theme;
          saveState(); render(); toast('已清空');
        }
        break;
    }
  }

  app.addEventListener('click', onClick);

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.matches('[data-action="exam-count"]')) { S.examCount = +el.value; }
  });

  document.addEventListener('input', function (ev) {
    if (ev.target.id === 'formulaSearch') {
      S.formulaQuery = ev.target.value;
      var y0 = window.scrollY;
      render();
      var fi = document.getElementById('formulaSearch');
      if (fi) { fi.focus(); fi.setSelectionRange(fi.value.length, fi.value.length); window.scrollTo(0, y0); }
      return;
    }
    if (ev.target.id === 'capsSearch') {
      S.capsQuery = ev.target.value;
      var y = window.scrollY;
      render();
      var inp = document.getElementById('capsSearch');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); window.scrollTo(0, y); }
    }
  });

  document.addEventListener('keydown', function (ev) {
    var r = route();
    if (r.path !== '/practice' && r.path !== '/exam') return;
    if (ev.target.matches('input, textarea, select')) return;
    var map = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    var k = ev.key.toLowerCase();
    if (map[k]) {
      if (S.exam) examPick(map[k]);
      else {
        var s = S.practice;
        if (s) {
          var q = BY_ID[s.qids[s.idx]];
          if (q.kind === 'choice') pickOption(map[k]);
        }
      }
      ev.preventDefault(); return;
    }
    if (ev.key === 'Enter') {
      if (S.exam) { if (S.exam.idx < S.exam.qids.length - 1) { S.exam.idx++; render(); } else submitExam(false); }
      else if (S.practice) {
        var cur = BY_ID[S.practice.qids[S.practice.idx]];
        var loc = S.practice.local[cur.id];
        if (loc && loc.revealed && !loc.locked) { /* 等自评 */ }
        else nextQ();
      }
      ev.preventDefault(); return;
    }
    if (ev.key === 'ArrowLeft') { if (S.exam) { if (S.exam.idx > 0) { S.exam.idx--; render(); } } else prevQ(); ev.preventDefault(); }
    if (ev.key === 'ArrowRight') { if (S.exam) { if (S.exam.idx < S.exam.qids.length - 1) { S.exam.idx++; render(); } } else nextQ(); ev.preventDefault(); }
  });

  document.documentElement.dataset.theme = state.settings.theme || 'light';
  window.addEventListener('hashchange', render);
  render();
  initServer();
})();
