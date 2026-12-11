/* ============================================================
   文章：运行时读取 content/posts/*.md，自己转成 HTML
   ------------------------------------------------------------
   · 清单：1.md…24.md 自动探测；自定义文件名写在
     content/posts/list.js 的 window.POST_FILES 里
   · 视图：#post-<slug> 由本文件动态创建，样式和原来的手写文章一致
   · 不依赖任何库：Markdown 解析就在本文件里
   ============================================================ */
(function () {
  'use strict';

  var DIR = 'content/posts/';
  var PROBE_MAX = 24;
  var FALLBACK_START = '2026-12-09';   // 建站日期（首次提交那天）
  // 每次页面加载换一个时间戳：改完 md 刷新就能看到新内容，不会被浏览器缓存挡住
  var STAMP = Date.now();

  function src(name) { return DIR + name + '?t=' + STAMP; }

  var list = [];          // 解析好的文章，按日期从新到旧
  var loadTask = null;
  var catNow = 'all';
  var qNow = '';

  /* ---------------- 小工具 ---------------- */
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function dshort(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ''));
    return m ? m[2] + '.' + m[3] : String(dateStr || '');
  }

  function countChars(md) {
    return md
      .replace(/[#>*`\-|\[\]()!]/g, '')
      .replace(/\s+/g, '')
      .length;
  }

  /* ---------------- Markdown：行内 ---------------- */
  function inline(text) {
    var codes = [];
    var t = String(text).replace(/`([^`]+)`/g, function (_, c) {
      codes.push(c);
      return '\u0000' + (codes.length - 1) + '\u0000';
    });

    t = esc(t);

    t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, alt, src, title) {
      return '<img src="' + src + '" alt="' + alt + '"' + (title ? ' title="' + title + '"' : '') + '>';
    });
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, label, href, title) {
      return '<a href="' + href + '"' + (title ? ' title="' + title + '"' : '') + '>' + label + '</a>';
    });

    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    t = t.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    return t.replace(/\u0000(\d+)\u0000/g, function (_, i) {
      return '<code>' + esc(codes[+i]) + '</code>';
    });
  }

  /* ---------------- Markdown：块级 ---------------- */
  function isBlank(line) { return /^\s*$/.test(line); }
  function isTableSep(line) {
    return /\|/.test(line) && /-/.test(line) && /^[\s:|-]+$/.test(line);
  }
  function cells(line) {
    return line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (s) { return s.trim(); });
  }

  function parseBlocks(md) {
    var lines = String(md).replace(/\r\n?/g, '\n').split('\n');
    var out = [];
    var i = 0;
    var n = lines.length;

    while (i < n) {
      var line = lines[i];

      if (isBlank(line)) { i++; continue; }

      /* 代码块 */
      var fence = /^\s*```\s*([\w-]*)\s*$/.exec(line);
      if (fence) {
        var lang = fence[1];
        var buf = [];
        i++;
        while (i < n && !/^\s*```\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        out.push('<pre><code' + (lang ? ' class="lang-' + esc(lang) + '"' : '') + '>' +
          esc(buf.join('\n')) + '</code></pre>');
        continue;
      }

      /* 分隔线 */
      if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) { out.push('<hr>'); i++; continue; }

      /* 标题：# 与 ## 都当二级，避免一篇文章多个 h1 */
      var h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) {
        var level = h[1].length <= 2 ? 2 : Math.min(4, h[1].length);
        out.push('<h' + level + '>' + inline(h[2].trim()) + '</h' + level + '>');
        i++;
        continue;
      }

      /* 引用 */
      if (/^\s*>\s?/.test(line)) {
        var qbuf = [];
        while (i < n && /^\s*>\s?/.test(lines[i])) {
          qbuf.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + parseBlocks(qbuf.join('\n')) + '</blockquote>');
        continue;
      }

      /* 表格 */
      if (/^\s*\|/.test(line) && i + 1 < n && isTableSep(lines[i + 1])) {
        var head = cells(line);
        i += 2;
        var rows = [];
        while (i < n && /^\s*\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
        var th = head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('');
        var tb = rows.map(function (r) {
          return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
        }).join('');
        out.push('<table><thead><tr>' + th + '</tr></thead><tbody>' + tb + '</tbody></table>');
        continue;
      }

      /* 无序列表 */
      if (/^\s*[-*+]\s+/.test(line)) {
        var ul = [];
        while (i < n && /^\s*[-*+]\s+/.test(lines[i])) {
          ul.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
          i++;
        }
        out.push('<ul>' + ul.map(function (t) { return '<li>' + inline(t) + '</li>'; }).join('') + '</ul>');
        continue;
      }

      /* 有序列表 */
      if (/^\s*\d+\.\s+/.test(line)) {
        var ol = [];
        while (i < n && /^\s*\d+\.\s+/.test(lines[i])) {
          ol.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        out.push('<ol>' + ol.map(function (t) { return '<li>' + inline(t) + '</li>'; }).join('') + '</ol>');
        continue;
      }

      /* 段落：连续的非块级行 */
      var pb = [];
      while (i < n && !isBlank(lines[i]) &&
        !/^\s*(```|#{1,6}\s|>|[-*+]\s+|\d+\.\s+)/.test(lines[i])) {
        pb.push(lines[i]);
        i++;
      }
      if (!pb.length) { i++; continue; }
      out.push('<p>' + pb.map(inline).join(' ') + '</p>');
    }

    return out.join('');
  }

  /* ---------------- frontmatter ---------------- */
  function parseFront(md) {
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(md);
    if (!m) return { data: {}, body: md };
    var data = {};
    m[1].split(/\r?\n/).forEach(function (l) {
      var kv = /^([\w-]+)\s*:\s*(.*)$/.exec(l);
      if (!kv) return;
      var v = kv[2].trim().replace(/^["']|["']$/g, '');
      data[kv[1]] = v;
    });
    return { data: data, body: md.slice(m[0].length) };
  }

  function parseArticle(file, md) {
    var fm = parseFront(md);
    if (!fm.data.title) return null;

    var slug = file.replace(/\.md$/i, '');
    var dateStr = fm.data.date || '';
    var time = dateStr ? new Date(dateStr + 'T00:00:00+08:00').getTime() : NaN;
    if (isNaN(time)) time = new Date(FALLBACK_START + 'T00:00:00+08:00').getTime();

    var body = fm.body;
    var chars = countChars(body);
    var tags = (fm.data.tags || '').split(/[,，;；]/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);

    return {
      slug: slug,
      file: file,
      title: fm.data.title,
      date: dateStr,
      time: time,
      cat: fm.data.category || '未分类',
      summary: fm.data.summary || '',
      tags: tags,
      read: Math.max(1, Math.round(chars / 400)),
      chars: chars,
      md: body,
      u: '#post-' + slug,
      t: fm.data.title,
      c: fm.data.category || '未分类',
      d: fm.data.summary || ''
    };
  }

  /* ---------------- 清单：探测 + 读取 ---------------- */
  function fetchText(name) {
    return fetch(src(name)).then(function (r) {
      if (!r.ok) throw new Error(name + ' ' + r.status);
      return r.text();
    });
  }

  function fetchManifest() {
    return fetch(src('list.json'))
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; })
      .then(function (arr) { return Array.isArray(arr) ? arr : []; });
  }

  function probeExists(names) {
    return new Promise(function (resolve) {
      var total = names.length;
      if (!total) return resolve([]);
      var hits = [];
      var i = 0;
      var running = 0;
      var finished = 0;

      function pump() {
        while (running < 3 && i < total) {
          (function (name) {
            running++;
            fetch(src(name), { method: 'HEAD' })
              .then(function (r) { if (r.ok) hits.push(name); })
              .catch(function () {})
              .then(function () {
                running--;
                finished++;
                if (finished === total) resolve(hits);
                else pump();
              });
          })(names[i++]);
        }
      }
      pump();
    });
  }

  function load() {
    if (loadTask) return loadTask;

    var names = [];
    var seen = {};
    for (var i = 1; i <= PROBE_MAX; i++) {
      names.push(i + '.md');
      seen[i + '.md'] = 1;
    }

    loadTask = fetchManifest()
      .then(function (custom) {
        custom.forEach(function (f) {
          f = String(f || '').trim();
          if (!f || !/\.md$/i.test(f) || seen[f]) return;
          seen[f] = 1;
          names.push(f);
        });
        return probeExists(names);
      })
      .then(function (hits) {
        return Promise.all(hits.map(function (name) {
          return fetchText(name)
            .then(function (text) { return { file: name, md: text }; })
            .catch(function () { return null; });
        }));
      })
      .then(function (raws) {
        var out = [];
        raws.forEach(function (raw) {
          if (!raw) return;
          var p = parseArticle(raw.file, raw.md);
          if (p) out.push(p);
        });
        out.sort(function (a, b) { return b.time - a.time; });

        list.length = 0;
        out.forEach(function (p) { list.push(p); });

        if (isPostsView()) renderList();
        return list;
      })
      .catch(function (err) {
        loadTask = null;
        throw err;
      });

    return loadTask;
  }

  /* ---------------- 列表页 ---------------- */
  function isPostsView() {
    return location.hash.replace(/^#\/?/, '') === 'posts';
  }

  function stats() {
    var chars = 0;
    list.forEach(function (p) { chars += p.chars; });
    return { count: list.length, chars: chars };
  }

  function emptyHtml() {
    if (location.protocol === 'file:') {
      return '<p class="empty">用 file:// 直接打开时读不到 md。' +
        '请在项目根目录跑个本地服务器（比如 <code>npx serve .</code>）再预览。</p>';
    }
    return '<p class="empty">还没有文章。把写好的 md 放进 <code>content/posts/</code>，刷新就会出现。</p>';
  }

  function cardHtml(p) {
    return '<a class="post-card card" href="' + esc(p.u) + '"' +
        ' data-cat="' + esc(p.cat) + '"' +
        ' data-text="' + esc((p.title + p.cat + p.summary).toLowerCase()) + '">' +
      '<div class="meta"><span class="date">' + esc(dshort(p.date)) + '</span>' +
      '<span class="cat">' + esc(p.cat) + '</span>' +
      '<span class="read">' + p.read + ' 分钟</span></div>' +
      '<h2>' + esc(p.title) + '</h2>' +
      (p.summary ? '<p>' + esc(p.summary) + '</p>' : '') +
    '</a>';
  }

  function renderFilters() {
    var box = document.getElementById('post-filters');
    if (!box) return;

    var order = [];
    var count = {};
    list.forEach(function (p) {
      if (!count[p.cat]) { count[p.cat] = 0; order.push(p.cat); }
      count[p.cat]++;
    });

    var html = '<a href="#posts" data-post-filter="all"' +
      (catNow === 'all' ? ' aria-current="page"' : '') + '>全部 ' + list.length + '</a>';
    order.forEach(function (c) {
      html += '<a href="#posts" data-post-filter="' + esc(c) + '"' +
        (catNow === c ? ' aria-current="page"' : '') + '>' + esc(c) + ' ' + count[c] + '</a>';
    });
    box.innerHTML = html;
  }

  function applyFilter() {
    var view = document.querySelector('[data-view="posts"]');
    if (!view) return;
    var cards = view.querySelectorAll('.post-card');
    var shown = 0;
    Array.prototype.forEach.call(cards, function (card) {
      var c = card.getAttribute('data-cat');
      var text = card.getAttribute('data-text') || '';
      var ok = (catNow === 'all' || c === catNow) && (!qNow || text.indexOf(qNow) > -1);
      card.hidden = !ok;
      if (ok) shown++;
    });
    var empty = document.getElementById('list-empty');
    if (empty) empty.hidden = shown > 0 || !list.length;
    var clear = document.getElementById('post-search-clear');
    if (clear) clear.hidden = !qNow;
  }

  function renderList() {
    var box = document.getElementById('post-list');
    if (!box) return;

    if (!list.length) {
      box.innerHTML = emptyHtml();
      renderFilters();
      var empty = document.getElementById('list-empty');
      if (empty) empty.hidden = true;
      return;
    }

    box.innerHTML = list.map(cardHtml).join('');
    renderFilters();
    applyFilter();

    var view = document.querySelector('[data-view="posts"]');
    if (view && window.essiaStagger) window.essiaStagger(view);
  }

  function bindList() {
    var input = document.getElementById('post-search');
    var clear = document.getElementById('post-search-clear');
    var filters = document.getElementById('post-filters');

    if (filters) {
      filters.addEventListener('click', function (e) {
        var a = e.target.closest('[data-post-filter]');
        if (!a) return;
        e.preventDefault();
        catNow = a.getAttribute('data-post-filter');
        renderFilters();
        applyFilter();
      });
    }

    if (input) {
      input.addEventListener('input', function () {
        qNow = input.value.trim().toLowerCase();
        applyFilter();
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          input.value = '';
          qNow = '';
          applyFilter();
        }
      });
    }

    if (clear) {
      clear.addEventListener('click', function () {
        qNow = '';
        if (input) { input.value = ''; input.focus(); }
        applyFilter();
      });
    }
  }

  /* ---------------- 文章视图 ---------------- */
  function findPostView(slug) {
    var views = document.querySelectorAll('.view');
    for (var i = 0; i < views.length; i++) {
      if (views[i].getAttribute('data-view') === 'post-' + slug) return views[i];
    }
    return null;
  }

  function shell(slug) {
    var parent = document.querySelector('.app');
    if (!parent) return null;

    var view = document.createElement('section');
    view.className = 'view page';
    view.setAttribute('data-view', 'post-' + slug);
    view.hidden = true;
    view.innerHTML =
      '<article>' +
        '<a class="back" href="#posts"><svg class="icon"><use href="icons.svg#ic-tabler-arrow-left-outline"></use></svg>回文章列表</a>' +
        '<header class="post-head">' +
          '<div class="meta"><span class="date">--</span><span class="cat">文章</span><span class="read">--</span></div>' +
          '<h1>正在读取…</h1>' +
        '</header>' +
        '<div class="prose"><p class="post-loading">正在读取文章…</p></div>' +
      '</article>' +
      '<footer class="foot"><p>© 2026 Essia</p></footer>';
    parent.appendChild(view);
    return view;
  }

  function renderPost(view, p) {
    view.dataset.state = 'done';

    var head = view.querySelector('.post-head');
    head.querySelector('.date').textContent = dshort(p.date);
    head.querySelector('.cat').textContent = p.cat;
    head.querySelector('.read').textContent = p.read + ' 分钟';

    var h1 = head.querySelector('h1');
    h1.textContent = p.title;

    if (p.summary && !head.querySelector('p')) {
      var sp = document.createElement('p');
      sp.textContent = p.summary;
      head.appendChild(sp);
    }

    var prose = view.querySelector('.prose');
    prose.innerHTML = parseBlocks(p.md);

    var article = view.querySelector('article');
    var anchor = prose;   // 标签和翻页都插在正文后面

    if (p.tags.length) {
      var foot = document.createElement('div');
      foot.className = 'post-foot';
      foot.innerHTML = '<span>标签</span>' + p.tags.map(function (t) {
        return '<span class="tag wip">' + esc(t) + '</span>';
      }).join('');
      article.insertBefore(foot, anchor.nextSibling);
      anchor = foot;
    }

    var idx = list.indexOf(p);
    if (idx > -1 && list.length > 1) {
      var prev = list[idx - 1];   // 更新的一篇
      var next = list[idx + 1];   // 更旧的一篇
      var nav = document.createElement('nav');
      nav.className = 'pager post-pager';
      nav.setAttribute('aria-label', '上一篇与下一篇');
      var navHtml = '';
      if (prev) {
        navHtml += '<a class="card" href="' + esc(prev.u) + '"><small>← 上一篇</small><strong>' +
          esc(prev.title) + '</strong></a>';
      }
      if (next) {
        navHtml += '<a class="card next" href="' + esc(next.u) + '"><small>下一篇 →</small><strong>' +
          esc(next.title) + '</strong></a>';
      }
      if (navHtml) {
        nav.innerHTML = navHtml;
        // 只有「下一篇」时放到右列，别挤在左边
        var only = nav.querySelector('.next');
        if (only && nav.children.length === 1) only.style.gridColumn = '2';
        article.insertBefore(nav, anchor.nextSibling);
      }
    }

    document.title = p.title + ' · Essia 的赛博空间';

    if (window.essiaToc) window.essiaToc(view);
    if (window.essiaPlayTitle) window.essiaPlayTitle(h1);
  }

  function renderMissing(view, slug) {
    view.dataset.state = 'error';

    var head = view.querySelector('.post-head');
    head.querySelector('.date').textContent = '--';
    head.querySelector('.cat').textContent = '文章';
    head.querySelector('.read').textContent = '--';
    head.querySelector('h1').textContent = '没找到这篇文章';

    var prose = view.querySelector('.prose');
    prose.innerHTML = location.protocol === 'file:'
      ? '<p>用 file:// 直接打开读不到 md。请在项目根目录跑个本地服务器（比如 <code>npx serve .</code>）再预览。</p>'
      : '<p>地址里的文章不存在：可能是文件名写错了，或者 <code>content/posts/list.js</code> 里还没登记。</p>' +
        '<p><a href="#posts">← 回文章列表</a></p>';

    document.title = '没找到这篇文章 · Essia 的赛博空间';
  }

  function openPost(slug) {
    var view = findPostView(slug);
    if (!view) view = shell(slug);
    if (!view) return;
    if (view.dataset.state) return;
    view.dataset.state = 'loading';

    load()
      .then(function (posts) {
        for (var i = 0; i < posts.length; i++) {
          if (posts[i].slug === slug) return renderPost(view, posts[i]);
        }
        // 没登记在清单里，但文件可能在：直接试一次
        return fetchText(slug + '.md').then(function (text) {
          var one = parseArticle(slug + '.md', text);
          if (!one) throw new Error('missing title');
          return renderPost(view, one);
        });
      })
      .catch(function () {
        renderMissing(view, slug);
      });
  }

  /* ---------------- 路由入口（由 site.js 的 viewRouter 调用） ---------------- */
  function onView(name) {
    if (!name) return;

    if (name === 'posts') {
      if (loadTask) {
        if (list.length) renderList();
      } else {
        var box = document.getElementById('post-list');
        if (box) box.innerHTML = '<p class="loading">正在读取文章…</p>';
        load().catch(function () {
          if (box) box.innerHTML = emptyHtml();
        });
      }
      return;
    }

    if (name.indexOf('post-') === 0) openPost(name.slice(5));
  }

  /* ---------------- 对外接口 ---------------- */
  window.essiaPosts = {
    posts: list,
    load: load,
    onView: onView,
    stats: stats,
    startDate: FALLBACK_START
  };

  function boot() {
    bindList();

    var idle = window.requestIdleCallback || function (fn) { setTimeout(fn, 1200); };
    idle(function () {
      load().catch(function () {
        if (isPostsView()) renderList();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
