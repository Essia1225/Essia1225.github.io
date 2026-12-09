/* ===========================================================
   Essia 站点 · 全站效果
   ------------------------------------------------------------
   所有页面共用：<script src="site.js" defer></script>
   内容：
   · 深色模式（记忆 + 跟随系统）
   · Toast 提示（window.toast("...")）
   · 点击特效
   · 页面切换淡出
   · 萤火虫 + 底部草丛
   · 开场屏（每个标签页只播一次）
   · 随机壁纸 + 分组轮播（assets/backgrounds/wide|tall）
   · 随机头像（assets/avatars + assets/list.js 清单）
   · 工具箱（计算器 / 取色卡）
   · 音乐播放器 + 歌词（assets/music，可选）
   =========================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  // 页面在子目录时（如 posts/tech/xxx.html），页面会先设 window.SITE_ROOT = '../../'
  var BASE = window.SITE_ROOT || '';
  // 站内链接可以局部切换（不整页重载）
  var MANIFEST = window.ASSETS || { avatars: [], wide: [], tall: [], music: [] };
  var MAX = 12;

  function make(tag, cls, html) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (html != null) el.innerHTML = html;
    return el;
  }

  /* ---------------- 深色模式 ---------------- */
  var THEME_KEY = 'essia-theme';
  var THEME_ICON = function (t) {
    return '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-' +
      (t === 'dark' ? 'sun' : 'moon') + '-outline"></use></svg>';
  };

  function setTheme(t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    var b = document.querySelector('.theme-btn');
    if (b) b.innerHTML = THEME_ICON(t) + '<span>切换主题</span>';
    syncGiscus(t);
  }

  // 评论框（giscus）跟随站点深浅色
  function syncGiscus(t) {
    var frame = document.querySelector('iframe.giscus-frame');
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage(
        { giscus: { setConfig: { theme: t === 'dark' ? 'dark' : 'light' } } },
        'https://giscus.app'
      );
    }
  }

  (function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    if (!saved) {
      saved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    setTheme(saved);
  })();

  /* ---------------- Toast ---------------- */
  window.toast = function (msg) {
    var el = make('div', 'toast', msg);
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    setTimeout(function () {
      el.classList.remove('show');
      setTimeout(function () { el.remove(); }, 320);
    }, 2000);
  };

  /* ---------------- 深浅色切换（从按钮位置圆形扩散） ---------------- */
  function switchTheme(fromBtn) {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    function announce() {
      paintSetTheme();
      window.toast(next === 'dark' ? '已切到夜间模式' : '已切到白天模式');
    }
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduced) {
      setTheme(next);
      announce();
      return;
    }
    var box = (fromBtn || document.documentElement).getBoundingClientRect();
    var x = box.left + box.width / 2;
    var y = box.top + box.height / 2;
    var radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );
    root.classList.add('theme-vt');
    // 文案和 toast 放在切换回调里，别依赖 finished（被打断时也要有反馈）
    var vt = document.startViewTransition(function () {
      setTheme(next);
      announce();
    });
    var duration = Math.round(Math.max(320, Math.min(900, radius * 0.45)));
    vt.ready.then(function () {
      root.animate({
        clipPath: [
          'circle(0px at ' + x + 'px ' + y + 'px)',
          'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'
        ]
      }, {
        duration: duration,
        easing: 'cubic-bezier(.22,1,.36,1)',
        pseudoElement: '::view-transition-new(root)'
      });
    });
    vt.finished.then(function () {
      root.classList.remove('theme-vt');
    }, function () {
      root.classList.remove('theme-vt');
    });
  }

  function paintSetTheme() {
    var b = document.getElementById('set-theme');
    if (b) b.textContent = root.getAttribute('data-theme') === 'dark' ? '切到浅色' : '切到深色';
  }

  /* ---------------- 主题按钮（侧栏底部，设置上面） ---------------- */
  (function themeButton() {
    var foot = document.querySelector('.sidebar-foot');
    if (!foot) return;
    var btn = make('button', 'theme-btn');
    btn.type = 'button';
    btn.setAttribute('aria-label', '切换深浅色');
    btn.innerHTML = THEME_ICON(root.getAttribute('data-theme') || 'light') + '<span>切换主题</span>';
    btn.addEventListener('click', function () { switchTheme(btn); });
    foot.insertBefore(btn, foot.firstChild);
  })();

  /* ---------------- 点击特效 ---------------- */
  document.addEventListener('click', function (e) {
    var fx = make('span', 'click-fx');
    fx.style.left = e.clientX + 'px';
    fx.style.top = e.clientY + 'px';
    document.body.appendChild(fx);
    setTimeout(function () { fx.remove(); }, 720);
  }, { passive: true });



  /* ---------------- 头像弹窗（点头像开，× / 背景 / Esc 关） ----------------
     只用 class 控制显隐，完全不碰 URL / history —— 之前用 replaceState 清 hash
     会让「第二次之后关不掉」。事件委托绑在 document 上，DOM 变了也不会丢。 */
  (function nowModal() {
    var modal = document.getElementById('now');
    if (!modal) return;

    function open() {
      modal.classList.add('open');
      document.body.classList.add('modal-open');
    }
    function close() {
      modal.classList.remove('open');
      document.body.classList.remove('modal-open');
    }

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.closest) return;
      if (t.closest('[data-now-open]')) {
        e.preventDefault();
        var menu = document.getElementById('sb-menu');
        var av = document.getElementById('sb-avatar');
        if (menu) menu.classList.remove('open');
        if (av) av.setAttribute('aria-expanded', 'false');
        open();
        return;
      }
      if (t.closest('.modal-close') || t.closest('.modal-bg')) {
        e.preventDefault();
        close();
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('open')) close();
    });
    // 带 #now 打开页面时也显示
    if (location.hash === '#now') open();
  })();

  /* ---------------- RSS：点一下复制订阅地址，不跳走 ---------------- */
  (function rssCopy() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href$="rss.xml"]') : null;
      if (!a) return;
      e.preventDefault();
      var url = new URL('rss.xml', location.href).href;
      var copied = function () { window.toast('RSS 地址已复制'); };
      var fallback = function () { window.prompt('复制这个 RSS 地址', url); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(copied, fallback);
      } else {
        fallback();
      }
    });
  })();

  /* ---------------- 萤火虫 ---------------- */
  (function fireflies() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (var i = 0; i < 8; i++) {
      var f = make('i', 'firefly');
      f.style.left = (Math.random() * 100) + '%';
      f.style.top = (Math.random() * 100) + '%';
      f.style.animationDelay = (Math.random() * 7) + 's';
      f.style.animationDuration = (7 + Math.random() * 6) + 's';
      document.body.appendChild(f);
    }
  })();

  /* ---------------- 壁纸视差 ---------------- */
  (function parallax() {
    if (!window.matchMedia('(pointer:fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var raf = null;
    document.addEventListener('pointermove', function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        var layer = document.querySelector('.wallpaper.on');
        if (!layer) return;
        var x = (e.clientX / window.innerWidth - 0.5) * -18;
        var y = (e.clientY / window.innerHeight - 0.5) * -12;
        layer.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(1.02)';
      });
    }, { passive: true });
  })();

  /* ---------------- 底部极光光带 ---------------- */
  (function aurora() {
    var g = make('div', 'aurora');
    g.innerHTML = '<i></i><i></i><i></i>';
    document.body.appendChild(g);
  })();

  /* ---------------- 开场屏 ---------------- */
  (function splash() {
    // 自动化截图环境跳过开场屏，免得遮住页面
    if (navigator.webdriver) return;
    var seen = false;
    try { seen = sessionStorage.getItem('essia-splash') === '1'; } catch (e) {}
    if (seen) return;
    try { sessionStorage.setItem('essia-splash', '1'); } catch (e) {}
    var s = make('div', 'splash', '<div class="splash-logo">Essia</div>');
    document.body.appendChild(s);
    setTimeout(function () {
      s.classList.add('hide');
      setTimeout(function () { s.remove(); }, 560);
    }, 820);
  })();

  /* ================= 图片池 ================= */
  function scanDir(dir, exts, done) {
    if (typeof exts === 'string') exts = [exts];
    var list = [];
    var pending = MAX;
    for (var i = 1; i <= MAX; i++) {
      (function (n) {
        var idx = 0;
        function attempt() {
          if (idx >= exts.length) { tick(); return; }
          var src = dir + n + exts[idx++];
          var img = new Image();
          img.onload = function () { list.push(src); tick(); };
          img.onerror = attempt;
          img.src = src;
        }
        attempt();
      })(i);
    }
    function tick() { if (--pending === 0) done(list); }
  }

  function listFor(dir, key, ext) {
    if (MANIFEST[key] && MANIFEST[key].length) {
      return Promise.resolve(MANIFEST[key].map(function (n) { return dir + n; }));
    }
    return new Promise(function (resolve) {
      scanDir(dir, ext || ['.jpg', '.gif'], resolve);
    });
  }

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  /* ---------------- 随机头像 ---------------- */
  function initAvatar() {
    var faces = document.querySelectorAll('.face');
    if (!faces.length) return;
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(AVATAR_KEY) || 'null'); } catch (e) {}
    if (typeof saved === 'string' && saved) { applyFaces({ src: saved }); return; }
    if (saved && saved.src) { applyFaces(saved); return; }
    listFor(BASE + 'assets/avatars/', 'avatars', ['.jpg', '.gif']).then(function (list) {
      if (!list.length) return;
      applyFaces({ src: pick(list) });
    });
  }

  /* ---------------- 壁纸：随机 + 轮播 + 固定（localStorage） ---------------- */
  var layers = [];
  var layerIdx = 0;
  var WP_KEY = 'essia-wallpaper';
  var bgList = [];
  var bgTimer = null;

  function readWallpaperPref() {
    try {
      var raw = localStorage.getItem(WP_KEY);
      var p = raw ? JSON.parse(raw) : null;
      return p && typeof p === 'object' ? p : null;
    } catch (e) { return null; }
  }
  function saveWallpaperPref(pref) {
    try { localStorage.setItem(WP_KEY, JSON.stringify(pref)); } catch (e) {}
  }
  function stopRotation() {
    if (bgTimer) { clearInterval(bgTimer); bgTimer = null; }
  }
  function startRotation(list) {
    stopRotation();
    if (!list || !list.length) return;
    var pool = list.slice();
    var i = Math.floor(Math.random() * pool.length);
    showWallpaper(pool[i]);
    if (pool.length > 1) {
      bgTimer = setInterval(function () {
        i = (i + 1) % pool.length;
        showWallpaper(pool[i]);
      }, 12000);
    }
  }
  function applyWallpaperPref() {
    var pref = readWallpaperPref();
    if (pref && pref.mode === 'fixed' && pref.src && bgList.indexOf(pref.src) > -1) {
      stopRotation();
      showWallpaper(pref.src);
    } else {
      startRotation(bgList);
    }
  }

  function ensureLayers() {
    if (layers.length) return;
    for (var i = 0; i < 2; i++) {
      var d = make('div', 'wallpaper');
      d.innerHTML = '<i class="wp-back"></i><i class="wp-front"></i>';
      document.body.insertBefore(d, document.body.firstChild);
      layers.push(d);
    }
  }

  function showWallpaper(url) {
    ensureLayers();
    var layer = layers[layerIdx];
    var back = layer.querySelector('.wp-back');
    var front = layer.querySelector('.wp-front');

    back.style.backgroundImage = 'url("' + url + '")';
    front.style.backgroundImage = 'url("' + url + '")';
    layer.classList.remove('cover');

    // 按图片宽高比决定：接近屏幕就铺满，差得多就用 contain + 模糊底
    var probe = new Image();
    probe.onload = function () {
      var ir = probe.naturalWidth / probe.naturalHeight;
      var vr = window.innerWidth / window.innerHeight;
      var diff = Math.max(ir / vr, vr / ir);
      if (diff <= 1.5) layer.classList.add('cover');
      layer.classList.add('on');
      layers[1 - layerIdx].classList.remove('on');
      layerIdx = 1 - layerIdx;
    };
    probe.onerror = function () { layer.classList.add('on'); layerIdx = 1 - layerIdx; };
    probe.src = url;
  }

  (function wallpaper() {
    var BG = BASE + 'assets/backgrounds/';

    function finish(list) {
      bgList = list;
      applyWallpaperPref();
      window.essiaWallpaper = {
        list: function () { return bgList.slice(); },
        get: function () { return readWallpaperPref() || { mode: 'random' }; },
        set: function (url) {
          saveWallpaperPref({ mode: 'fixed', src: url });
          stopRotation();
          showWallpaper(url);
        },
        random: function () {
          saveWallpaperPref({ mode: 'random' });
          startRotation(bgList);
        }
      };
      document.dispatchEvent(new CustomEvent('wallpaper-ready'));
    }

    // 图直接放 assets/backgrounds/ 就行，横竖由宽高比自动判断
    listFor(BG, 'backgrounds', ['.jpg', '.gif']).then(function (list) {
      if (list.length) { finish(list); return; }
      // 兼容以前分好的 wide / tall 目录
      Promise.all([
        listFor(BG + 'wide/', 'wide', ['.jpg', '.gif']),
        listFor(BG + 'tall/', 'tall', ['.jpg', '.gif'])
      ]).then(function (res) { finish(res[0].concat(res[1])); });
    });
  })();

  /* ---------------- 工具箱 ---------------- */
  (function toolbox() {
    var box = make('div', 'toolbox');
    box.innerHTML =
      '<div class="toolbox-panel">' +
        '<h3>计算器</h3>' +
        '<output class="calc-out">0</output>' +
        '<div class="calc-keys">' +
          '<button data-val="7">7</button><button data-val="8">8</button><button data-val="9">9</button><button data-val="/" data-op>÷</button>' +
          '<button data-val="4">4</button><button data-val="5">5</button><button data-val="6">6</button><button data-val="*" data-op>×</button>' +
          '<button data-val="1">1</button><button data-val="2">2</button><button data-val="3">3</button><button data-val="-" data-op>−</button>' +
          '<button data-val="0">0</button><button data-val=".">.</button><button data-val="=">＝</button><button data-val="+" data-op>＋</button>' +
          '<button data-val="C" data-op>C</button>' +
        '</div>' +
        '<h3 style="margin-top:8px">取色卡</h3>' +
        '<div class="picker">' +
          '<span class="picker-swatch"></span>' +
          '<span class="picker-hex">#FF7EB3</span>' +
          '<button class="picker-new">换一个</button>' +
        '</div>' +
      '</div>' +
      '<button class="toolbox-toggle" aria-label="工具箱"><svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-tools-outline"></use></svg></button>';
    document.body.appendChild(box);

    var toggle = box.querySelector('.toolbox-toggle');
    var out = box.querySelector('.calc-out');
    var expr = '';

    toggle.addEventListener('click', function () { box.classList.toggle('open'); });

    box.querySelector('.calc-keys').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var v = b.dataset.val;
      if (v === 'C') { expr = ''; }
      else if (v === '=') {
        if (!expr) return;
        try {
          var val = Function('"use strict";return (' + expr.replace(/[^0-9+\-*/.()\s]/g, '') + ')')();
          expr = String(val);
        } catch (err) { expr = ''; out.textContent = '算不出'; return; }
      } else { expr += v; }
      out.textContent = expr || '0';
    });

    var swatch = box.querySelector('.picker-swatch');
    var hexText = box.querySelector('.picker-hex');

    function newColor() {
      var hex = '#' + Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0').toUpperCase();
      swatch.style.background = hex;
      hexText.textContent = hex;
      return hex;
    }
    newColor();

    box.querySelector('.picker-new').addEventListener('click', newColor);
    swatch.addEventListener('click', function () {
      var hex = newColor();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(hex).then(function () { window.toast('已复制 ' + hex); });
      } else { window.toast(hex); }
    });
  })();

  /* ---------------- 音乐播放器 + 歌词 ---------------- */
  (function music() {
    var DIR = BASE + 'assets/music/';
    var pool = (MANIFEST.music && MANIFEST.music.length)
      ? MANIFEST.music.map(function (n) { return DIR + n; })
      : null;

    if (!pool) {
      // 没有清单就探测 1.mp3…（不存在则不显示播放器）
      pool = [];
      var left = MAX;
      for (var i = 1; i <= MAX; i++) {
        (function (n) {
          var a = new Audio();
          a.onloadedmetadata = function () { pool.push(DIR + n + '.mp3'); tick(); };
          a.onerror = tick;
          a.src = DIR + n + '.mp3';
        })(i);
      }
      function tick() { if (--left === 0) build(); }
      return;
    }
    build();

    function build() {
      if (!pool.length) return;
      var audio = new Audio();
      var idx = 0;
      var playing = false;

      var bar = make('div', 'player');
      bar.innerHTML =
        '<button class="player-btn" aria-label="播放/暂停">' +
          '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5v14l11-7z"/></svg>' +
        '</button>' +
        '<div><div class="player-title">未播放</div><div class="player-sub">点一下听歌</div></div>';
      document.body.appendChild(bar);

      var btn = bar.querySelector('.player-btn');
      var title = bar.querySelector('.player-title');
      var sub = bar.querySelector('.player-sub');
      var lyric = make('div', 'lyric');
      lyric.style.display = 'none';
      document.body.appendChild(lyric);

      function play(i) {
        idx = i % pool.length;
        audio.src = pool[idx];
        title.textContent = pool[idx].split('/').pop().replace(/\.mp3$/i, '');
        sub.textContent = '播放中';
        audio.play();
        playing = true;
        btn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
      }

      btn.addEventListener('click', function () {
        if (!playing) { play(idx); return; }
        if (audio.paused) { audio.play(); btn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'; }
        else { audio.pause(); btn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5v14l11-7z"/></svg>'; }
      });

      audio.addEventListener('ended', function () { play(idx + 1); });
    }
  })();

  /* ---------------- 文章数据（搜索用） ---------------- */
  var POSTS = [
    { t: '把抽奖转盘写成 40KB 的纯前端', u: '#post-wheel-in-40kb', c: '折腾记录', d: '不用框架、不用构建，把 canvas 和状态管理塞进一个文件。' },
    { t: 'GitHub Pages 免费托管的边界在哪', u: '#post-github-pages-limits', c: '技术', d: '静态站能做什么、不能做什么，什么时候该换服务器。' },
    { t: '十月读的三本闲书', u: '#post-october-books', c: '生活', d: '一本讲排版，一本讲城市，一本读到一半放下了。' },
    { t: '字幕组式的笔记整理法', u: '#post-subtitle-notes', c: '折腾记录', d: '打完时间轴再回想一遍内容。' }
  ];

  /* ---------------- 文章目录 TOC ---------------- */
  function initToc(scope) {
    var old = document.querySelector('.toc');
    if (old) old.remove();
    var prose = (scope || document).querySelector('.prose');
    if (!prose) return;
    var heads = prose.querySelectorAll('h2, h3');
    if (heads.length < 2) return;

    var nav = make('nav', 'toc');
    var html = '<p class="toc-title">目录</p>';
    for (var i = 0; i < heads.length; i++) {
      var h = heads[i];
      if (!h.id) h.id = 'sec-' + i;
      html += '<a href="#' + h.id + '"' + (h.tagName === 'H3' ? ' class="toc-h3"' : '') + '>' + h.textContent + '</a>';
    }
    nav.innerHTML = html;
    document.body.appendChild(nav);
  }

  /* ---------------- 侧栏：首页 / 搜索 / 设置 ---------------- */
  (function sideNav() {
    var nav = document.querySelector('.sidenav');
    if (!nav) return;

    var home = make('a', 'sidenav-link');
    home.href = '#home';
    home.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-home-outline"></use></svg><span>首页</span>';
    nav.appendChild(home);

    var posts = make('a', 'sidenav-link');
    posts.href = '#posts';
    posts.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-book-outline"></use></svg><span>文章</span>';
    nav.appendChild(posts);

    var tools = make('a', 'sidenav-link');
    tools.href = '#tools';
    tools.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-tools-outline"></use></svg><span>工具</span>';
    nav.appendChild(tools);

    var photos = make('a', 'sidenav-link');
    photos.href = '#photos';
    photos.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-photo-outline"></use></svg><span>图集</span>';
    nav.appendChild(photos);

    var here = location.pathname.replace(/\\/g, '/').split('/').pop() || 'index.html';
    Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) {
      if (a.getAttribute('href').indexOf(here) > -1 && here) a.setAttribute('aria-current', 'page');
    });

    var btn = make('button', 'search-btn');
    btn.type = 'button';
    btn.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-search-outline"></use></svg><span>搜索</span>';
    nav.appendChild(btn);

    var setBtn = make('button', 'search-btn');
    setBtn.type = 'button';
    setBtn.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-settings-outline"></use></svg><span>设置</span>';
    var foot = document.querySelector('.sidebar-foot');
    if (foot) foot.appendChild(setBtn);
    else nav.appendChild(setBtn);
    setBtn.addEventListener('click', openSettings);

    // 关于已并进侧栏头像面板，底部不再单独放「关于」链接

    var modal = make('div', 'search-modal');
    modal.innerHTML =
      '<div class="search-bg"></div>' +
      '<div class="search-box">' +
        '<input type="search" placeholder="搜文章标题、分类…" aria-label="搜索文章">' +
        '<div class="search-results"></div>' +
      '</div>';
    document.body.appendChild(modal);

    var input = modal.querySelector('input');
    var results = modal.querySelector('.search-results');

    function render(kw) {
      var q = kw.trim().toLowerCase();
      var list = POSTS.filter(function (p) {
        if (!q) return true;
        return (p.t + p.c + p.d).toLowerCase().indexOf(q) > -1;
      });
      if (!list.length) {
        results.innerHTML = '<p class="search-empty">没有找到相关文章</p>';
        return;
      }
      results.innerHTML = list.map(function (p) {
        return '<a class="search-item" href="' + BASE + p.u + '">' +
          '<strong>' + p.t + '</strong>' +
          '<small>' + p.c + ' · ' + p.d + '</small>' +
        '</a>';
      }).join('');
    }

    function open() {
      modal.classList.add('open');
      input.value = '';
      render('');
      setTimeout(function () { input.focus(); }, 30);
    }
    function close() { modal.classList.remove('open'); }

    btn.addEventListener('click', function () {
      if (window.essiaDesk && document.getElementById('desk-search')) { window.essiaDesk.search(); return; }
      open();
    });
    modal.querySelector('.search-bg').addEventListener('click', close);
    input.addEventListener('input', function () { render(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
      if (e.key === 'Enter') {
        var first = results.querySelector('.search-item');
        if (first) window.location.href = first.getAttribute('href');
      }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (window.essiaDesk && document.getElementById('desk-search')) window.essiaDesk.search();
        else open();
      }
      if (e.key === 'Escape') close();
    });
  })();

  /* ---------------- 侧栏头像：点开个人卡片弹窗 ---------------- */
  (function sideAvatarMenu() {
    var btn = document.getElementById('sb-avatar');
    var menu = document.getElementById('sb-menu');
    if (!btn || !menu) return;

    function open() {
      menu.classList.add('open');
      document.body.classList.add('sb-menu-open');
      btn.setAttribute('aria-expanded', 'true');
    }
    function close() {
      menu.classList.remove('open');
      document.body.classList.remove('sb-menu-open');
      btn.setAttribute('aria-expanded', 'false');
    }
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      if (menu.classList.contains('open')) close();
      else open();
    });
    document.addEventListener('click', function (e) {
      if (!menu.classList.contains('open')) return;
      if (btn.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.sb-menu-card')) return;
      close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
    });
    window.addEventListener('resize', close);
    // 卡片里点「最近在忙什么」时先收起，别两层弹窗叠着
    menu.addEventListener('click', function (e) {
      if (e.target.closest('[data-now-open]')) close();
    });
    var sb = document.getElementById('sb');
    if (sb) sb.addEventListener('change', close);
  })();

  /* ---------------- 回到桌面按钮（侧栏收起时跟着出现） ---------------- */
  (function homeFab() {
    var fab = document.querySelector('.sb-fab');
    if (!fab || document.querySelector('.home-fab')) return;
    var a = make('a', 'home-fab');
    a.href = '#home';
    a.title = '回到桌面';
    a.setAttribute('aria-label', '回到桌面');
    a.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-home-outline"></use></svg>';
    fab.parentNode.insertBefore(a, fab.nextSibling);
  })();

  /* ---------------- 搜索圆（侧栏收起时和回桌面圆排在同一行） ---------------- */
  (function searchFab() {
    var fab = document.querySelector('.sb-fab');
    if (!fab || document.querySelector('.search-fab')) return;
    var b = make('button', 'search-fab');
    b.type = 'button';
    b.title = '搜索';
    b.setAttribute('aria-label', '搜索');
    b.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-search-outline"></use></svg>';
    b.addEventListener('click', function () {
      if (window.essiaDesk && document.getElementById('desk-search')) { window.essiaDesk.search(); return; }
      var btn = document.querySelector('.search-btn');
      if (btn) btn.click();
    });
    fab.parentNode.insertBefore(b, fab.nextSibling);
  })();

  /* ---------------- 设置面板（全站） ---------------- */
  function searchEngine() {
    var v = 'bing';
    try { v = localStorage.getItem('essia-search-engine') || 'bing'; } catch (e) {}
    return v;
  }
  function saveEngine(v) {
    try { localStorage.setItem('essia-search-engine', v); } catch (e) {}
    window.toast('搜索引擎已切换');
  }
  function engineUrl(q) {
    var e = searchEngine();
    if (e === 'google') return 'https://www.google.com/search?q=' + encodeURIComponent(q);
    if (e === 'baidu') return 'https://www.baidu.com/s?wd=' + encodeURIComponent(q);
    return 'https://www.bing.com/search?q=' + encodeURIComponent(q);
  }
  function engineLabel() {
    var e = searchEngine();
    return e === 'google' ? 'Google' : e === 'baidu' ? '百度' : 'Bing';
  }
  function paintEngines() {
    var box = document.getElementById('set-engines');
    if (!box) return;
    var cur = searchEngine();
    Array.prototype.forEach.call(box.querySelectorAll('[data-engine]'), function (b) {
      if (b.getAttribute('data-engine') === cur) b.classList.add('on');
      else b.classList.remove('on');
    });
  }

  function openSettings() {
    var panel = document.getElementById('set-panel');
    if (!panel) {
      panel = make('div', 'set-panel');
      panel.id = 'set-panel';
      panel.innerHTML =
        '<div class="set-bg" data-close></div>' +
        '<div class="set-box">' +
          '<h2>设置</h2>' +
          '<div class="set-row"><span>搜索引擎</span><div class="set-seg" id="set-engines">' +
            '<button type="button" data-engine="bing">Bing</button>' +
            '<button type="button" data-engine="google">Google</button>' +
            '<button type="button" data-engine="baidu">百度</button>' +
          '</div></div>' +
          '<div class="set-row"><span>主题</span><button type="button" class="set-btn" id="set-theme">切到浅色</button></div>' +
          '<div class="set-row"><span>桌面布局</span><div class="set-seg" id="set-desk-mode">' +
            '<button type="button" data-desk-mode="grid">网格</button>' +
            '<button type="button" data-desk-mode="free">自由</button>' +
          '</div></div>' +
          '<div class="set-row"><span>开场动画</span><button type="button" class="set-btn" id="set-intro">下次完整播放</button></div>' +
          '<div class="set-row"><span>桌面快捷方式</span><button type="button" class="set-btn" id="set-desk-reset">恢复默认</button></div>' +
          '<p class="set-hint">桌面空白处右键打开搜索；首页右上角「+」新建快捷方式；拖动图标换位置，右键图标可以编辑或删除。</p>' +
          '<div class="set-stats"></div>' +
          '<button type="button" class="set-close" data-close>关闭</button>' +
        '</div>';
      document.body.appendChild(panel);

      panel.addEventListener('click', function (e) {
        if (e.target.closest('[data-close]')) { panel.classList.remove('open'); return; }
        var eng = e.target.closest('[data-engine]');
        if (eng) { saveEngine(eng.getAttribute('data-engine')); paintEngines(); return; }
        var dm = e.target.closest('[data-desk-mode]');
        if (dm) {
          var dmv = dm.getAttribute('data-desk-mode');
          saveDeskMode(dmv);
          if (dmv === 'grid') { deskSnapAll(); deskSave(deskState); }
          paintDeskMode();
          deskRender();
          window.toast(dmv === 'free' ? '已切到自由摆放' : '已切到网格吸附');
          return;
        }
        if (e.target.id === 'set-theme') {
          switchTheme(e.target);
          return;
        }
        if (e.target.id === 'set-intro') {
          try { localStorage.removeItem('essia-intro'); } catch (err) {}
          window.toast('下次打开首页会完整播放开场');
          return;
        }
        if (e.target.id === 'set-desk-reset') {
          deskResetShortcuts();
          return;
        }
      });
      paintSetTheme();
    }
    paintEngines();
    paintDeskMode();
    var statsEl = panel.querySelector('.set-stats');
    if (statsEl) statsEl.innerHTML = statsHtml();
    panel.classList.add('open');
  }

  /* ---------------- 站点看板（显示在设置面板里） ---------------- */
  function statsHtml() {
    var start = new Date('2026-11-01T00:00:00+08:00').getTime();
    var days = Math.max(1, Math.floor((Date.now() - start) / 86400000));
    return '<b>' + POSTS.length + '</b> 篇文章 · <b>4.2k</b> 字 · 建站 <b>' + days + '</b> 天';
  }

  /* ---------------- 图集：照片 / 壁纸 两个分类 ---------------- */
  var GAL_PREVIEW = 6;
  var galPhotos = [];
  var galWalls = [];

  function galSetCount(kind, n) {
    var el = document.querySelector('.gal-tab[data-gal="' + kind + '"] small');
    if (el) el.textContent = n;
  }

  function galRender(kind, list) {
    var box = document.getElementById(kind === 'photos' ? 'photo-wall' : 'wallpaper-wall');
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '<p class="empty">' + (kind === 'photos'
        ? '还没有照片。把图放进 <code>assets/photos/</code>，命名 1.jpg、2.gif… 刷新就会出现。'
        : '还没有壁纸。把图放进 <code>assets/backgrounds/</code>，刷新就会出现。') + '</p>';
    } else {
      box.innerHTML = list.slice(0, GAL_PREVIEW).map(function (src, i) {
        return '<button type="button" class="ph-item" data-gal-open="' + kind + '" data-index="' + i + '" aria-label="查看大图">' +
          '<img src="' + src + '" alt="" loading="lazy"></button>';
      }).join('');
    }
    var more = document.getElementById(kind === 'photos' ? 'photos-more' : 'wallpapers-more');
    if (more) {
      more.hidden = list.length <= GAL_PREVIEW;
      more.textContent = '查看全部 ' + list.length + ' 张';
    }
    galSetCount(kind, list.length);
  }

  function initPhotoWall() {
    var wall = document.getElementById('photo-wall');
    if (!wall) return;
    scanDir(BASE + 'assets/photos/', ['.jpg', '.gif'], function (list) {
      list.sort(function (a, b) {
        return parseInt(a.split('/').pop(), 10) - parseInt(b.split('/').pop(), 10);
      });
      galPhotos = list;
      galRender('photos', galPhotos);
    });
  }

  /* 壁纸列表来自 wallpaper 模块（localStorage 决定固定/轮换） */
  function initWallpaperPicker() {
    var box = document.getElementById('wallpaper-wall');
    if (!box) return;

    function render() {
      var api = window.essiaWallpaper;
      if (!api) return;
      galWalls = api.list();
      galRender('wallpapers', galWalls);
    }

    if (window.essiaWallpaper) render();
    if (!window.__wpReady) {
      window.__wpReady = true;
      document.addEventListener('wallpaper-ready', render);
    }
  }

  /* ---------------- 图集：分类切换 + 全图浏览 ---------------- */
  (function galleryUI() {
    var tabs = document.getElementById('gal-tabs');
    var lb = document.getElementById('lightbox');
    if (!tabs || !lb) return;
    var img = document.getElementById('lb-img');
    var counter = document.getElementById('lb-count');
    var setBtn = document.getElementById('lb-set');
    var randBtn = document.getElementById('lb-rand');
    var prevBtn = lb.querySelector('[data-lb-prev]');
    var nextBtn = lb.querySelector('[data-lb-next]');
    var kind = 'photos';
    var index = 0;

    function listOf(k) { return k === 'wallpapers' ? galWalls : galPhotos; }

    function paint() {
      var list = listOf(kind);
      if (!list.length) return;
      index = (index % list.length + list.length) % list.length;
      img.src = list[index];
      img.alt = (kind === 'wallpapers' ? '壁纸 ' : '照片 ') + (index + 1);
      counter.textContent = (index + 1) + ' / ' + list.length;
      var multi = list.length > 1;
      prevBtn.hidden = !multi;
      nextBtn.hidden = !multi;
      setBtn.hidden = kind !== 'wallpapers';
      randBtn.hidden = kind !== 'wallpapers';
    }
    function open(k, i) {
      kind = k;
      index = i || 0;
      lb.classList.add('open');
      lb.setAttribute('aria-hidden', 'false');
      document.body.classList.add('lb-open');
      paint();
    }
    function close() {
      lb.classList.remove('open');
      lb.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('lb-open');
    }

    tabs.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-gal]');
      if (!btn) return;
      var k = btn.getAttribute('data-gal');
      Array.prototype.forEach.call(tabs.querySelectorAll('[data-gal]'), function (b) {
        b.classList.toggle('on', b === btn);
      });
      Array.prototype.forEach.call(document.querySelectorAll('.gal-pane'), function (p) {
        p.hidden = p.getAttribute('data-pane') !== k;
      });
    });

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.closest) return;
      var openBtn = t.closest('[data-gal-open]');
      if (openBtn) {
        open(openBtn.getAttribute('data-gal-open'), +openBtn.getAttribute('data-index'));
        return;
      }
      if (t.closest('[data-lb-close]')) { close(); return; }
      if (t.closest('[data-lb-prev]')) { index--; paint(); return; }
      if (t.closest('[data-lb-next]')) { index++; paint(); return; }
      if (t.id === 'photos-more') { open('photos', 0); return; }
      if (t.id === 'wallpapers-more') { open('wallpapers', 0); return; }
      if (t.closest('#wallpapers-rand')) {
        var api = window.essiaWallpaper;
        if (api) { api.random(); window.toast('已切回随机轮换'); }
        return;
      }
      if (t.closest('#lb-rand')) {
        var apiRand = window.essiaWallpaper;
        if (apiRand) { apiRand.random(); window.toast('已切回随机轮换'); }
        close();
        return;
      }
      if (t.closest('#lb-set')) {
        var apiSet = window.essiaWallpaper;
        var list = listOf(kind);
        if (apiSet && list.length) { apiSet.set(list[index]); window.toast('已固定这张壁纸'); }
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') { index--; paint(); }
      else if (e.key === 'ArrowRight') { index++; paint(); }
    });
  })();

  /* ---------------- 桌面快捷方式 ---------------- */
  var DESK_KEY = 'essia-shortcuts';
  var DESK_VERSION = 4;
  var DESK_DEFAULTS = [
    { id: 'bilibili', name: 'bilibili', href: 'https://www.bilibili.com/', icon: 'bilibili' }
  ];
  var SITE_PAGES = [
    { name: '首页', href: 'index.html' },
    { name: '文章', href: '#posts' },
    { name: '说说', href: '#moments' },
    { name: '图集', href: '#photos' },
    { name: '工具', href: '#tools' },
    { name: '时间线', href: '#timeline' },
    { name: '友链', href: '#friends' }
  ];
  // 新建面板里可选的内置图标（完整 symbol id，避免拼出 icons.svg 里不存在的 id）
  var DESK_ICONS = [
    { id: 'ic-tabler-bilibili-outline', label: 'bilibili' },
    { id: 'ic-tabler-link-outline', label: '链接' },
    { id: 'ic-tabler-home-outline', label: '首页' },
    { id: 'ic-tabler-book-outline', label: '文章' },
    { id: 'ic-tabler-code-outline', label: '代码' },
    { id: 'ic-tabler-photo-outline', label: '图片' },
    { id: 'ic-tabler-message-outline', label: '说说' },
    { id: 'ic-tabler-mail-outline', label: '邮箱' },
    { id: 'ic-tabler-star-filled', label: '收藏' },
    { id: 'ic-tabler-clock-outline', label: '时间' },
    { id: 'ic-tabler-tools-outline', label: '工具' },
    { id: 'ic-tabler-search-outline', label: '搜索' }
  ];
  var PAGE_ICON = {
    '首页': 'ic-tabler-home-outline',
    '文章': 'ic-tabler-book-outline',
    '说说': 'ic-tabler-message-outline',
    '图集': 'ic-tabler-photo-outline',
    '工具': 'ic-tabler-tools-outline',
    '时间线': 'ic-tabler-clock-outline',
    '友链': 'ic-tabler-link-outline'
  };
  // 旧数据里存的是短名（bilibili / star），这里统一成完整 symbol id
  function deskIconRef(icon) {
    var id = icon || 'ic-tabler-star-filled';
    return id.indexOf('ic-') === 0 ? id : 'ic-tabler-' + id + '-outline';
  }
  var deskState = null;
  var deskAnimTimer = 0;
  var deskCtxId = null;
  var DESK_MODE_KEY = 'essia-desk-mode';

  function deskMode() {
    try { return localStorage.getItem(DESK_MODE_KEY) === 'free' ? 'free' : 'grid'; } catch (e) { return 'grid'; }
  }
  function saveDeskMode(mode) {
    try { localStorage.setItem(DESK_MODE_KEY, mode === 'free' ? 'free' : 'grid'); } catch (e) {}
  }
  function paintDeskMode() {
    var box = document.getElementById('set-desk-mode');
    if (!box) return;
    var cur = deskMode();
    Array.prototype.forEach.call(box.querySelectorAll('[data-desk-mode]'), function (b) {
      if (b.getAttribute('data-desk-mode') === cur) b.classList.add('on');
      else b.classList.remove('on');
    });
  }

  function deskRepack(items, w) {
    var cols = Math.max(1, Math.min(4, Math.floor((w - 24) / 112)));
    return items.map(function (it, i) {
      it.x = 16 + (i % cols) * 112;
      // 从时钟/搜索条下面开始排
      it.y = 200 + Math.floor(i / cols) * 116;
      return it;
    });
  }

  // 网格吸附：落到最近的格子，不排序、不打乱别的图标
  function deskSnapVal(v, base, pitch) {
    return base + Math.round((v - base) / pitch) * pitch;
  }
  function deskSnapAll() {
    var root = document.getElementById('desktop');
    if (!root) return;
    var maxX = Math.max(4, root.clientWidth - 110);
    var maxY = Math.max(4, root.clientHeight - 110);
    deskState.items.forEach(function (it) {
      it.x = Math.min(maxX, Math.max(4, deskSnapVal(it.x || 16, 16, 112)));
      it.y = Math.min(maxY, Math.max(4, deskSnapVal(it.y || 200, 200, 116)));
    });
  }

  function deskDefaults() {
    var root = document.getElementById('desktop');
    var w = root ? root.clientWidth : 0;
    if (!w) w = 800;
    // 默认只放一个 bilibili，摆在时钟下方居中
    var items = DESK_DEFAULTS.map(function (d) {
      return {
        id: d.id, name: d.name, href: d.href, icon: d.icon,
        x: Math.max(16, Math.round((w - 94) / 2)),
        y: 220,
        size: 64
      };
    });
    return { version: DESK_VERSION, items: items, layoutWidth: w };
  }
  // 找第一个空着的网格位，新图标不会叠在别人身上
  function deskNextSlot() {
    var root = document.getElementById('desktop');
    var w = root ? root.clientWidth : 800;
    var cols = Math.max(1, Math.min(4, Math.floor((w - 24) / 112)));
    var used = {};
    (deskState ? deskState.items : []).forEach(function (it) {
      var c = Math.round(((it.x || 16) - 16) / 112);
      var r = Math.round(((it.y || 200) - 200) / 116);
      if (isFinite(c) && isFinite(r) && c >= 0 && c < cols && r >= 0) used[c + ':' + r] = 1;
    });
    for (var r = 0; r < 24; r++) {
      for (var c = 0; c < cols; c++) {
        if (!used[c + ':' + r]) return { x: 16 + c * 112, y: 200 + r * 116 };
      }
    }
    return { x: 16, y: 200 };
  }

  // 只补协议，不改用户写的相对路径 / 站内 hash
  function deskNormHref(v) {
    v = String(v || '').trim();
    if (!v || /^javascript:/i.test(v)) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
    if (v.charAt(0) === '#' || v.charAt(0) === '/' || v.charAt(0) === '.') return v;
    if (/^[\w\-./]+\.html?(#.*|\?.*)?$/i.test(v)) return v;
    if (/^[\w-]+(\.[\w-]+)+([\/?#].*)?$/.test(v)) return 'https://' + v;
    return v;
  }

  function deskHrefName(href) {
    href = String(href || '');
    for (var i = 0; i < SITE_PAGES.length; i++) {
      if (SITE_PAGES[i].href === href) return SITE_PAGES[i].name;
    }
    if (href.charAt(0) === '#') {
      var h = href.replace(/^#\/?/, '');
      return h ? h.slice(0, 10) : '新快捷方式';
    }
    var host = '';
    try { host = new URL(href, location.href).hostname; } catch (e) {}
    if (host && host !== location.hostname) return host.replace(/^www\./, '').split('.')[0].slice(0, 10);
    var seg = href.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop();
    return seg ? seg.replace(/\.html?$/i, '').slice(0, 10) || '新快捷方式' : '新快捷方式';
  }

  // 输入链接时猜一个合适的图标；猜不到就沿用当前选择
  function deskGuessIcon(href) {
    var s = String(href || '').toLowerCase();
    if (s.indexOf('bilibili') > -1) return 'ic-tabler-bilibili-outline';
    if (s.indexOf('github') > -1) return 'ic-tabler-code-outline';
    if (/^mailto:|mailto:|@/.test(s)) return 'ic-tabler-mail-outline';
    if (/photo|pinterest|unsplash|壁纸|图集|^#photos/.test(s)) return 'ic-tabler-photo-outline';
    if (/blog|notion|文章|^#posts/.test(s)) return 'ic-tabler-book-outline';
    return '';
  }

  var addDraft = null;

  function deskAddIconHtml() {
    if (addDraft.img) return '<img src="' + addDraft.img + '" alt="" />';
    return '<svg class="icon"><use href="' + BASE + 'icons.svg#' + deskIconRef(addDraft.icon) + '"></use></svg>';
  }

  function deskAddPaint() {
    if (!addDraft) return;
    var pvIcon = document.getElementById('da-pv-icon');
    if (pvIcon) pvIcon.innerHTML = deskAddIconHtml();
    var pvName = document.getElementById('da-pv-name');
    if (pvName) pvName.textContent = addDraft.name || '新快捷方式';
    var pvHref = document.getElementById('da-pv-href');
    if (pvHref) pvHref.textContent = addDraft.href || '还没填链接';
    var icons = document.getElementById('da-icons');
    if (icons) {
      Array.prototype.forEach.call(icons.querySelectorAll('.da-ico'), function (b) {
        b.classList.toggle('on', !addDraft.img && b.getAttribute('data-icon') === deskIconRef(addDraft.icon));
      });
    }
    var pages = document.getElementById('da-pages');
    if (pages) {
      Array.prototype.forEach.call(pages.querySelectorAll('.da-chip'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-href') === addDraft.href);
      });
    }
  }

  function deskAddBuild() {
    var icons = document.getElementById('da-icons');
    if (icons && !icons.dataset.built) {
      icons.dataset.built = '1';
      icons.innerHTML = DESK_ICONS.map(function (ic) {
        return '<button type="button" class="da-ico" data-icon="' + ic.id + '" title="' + ic.label + '" aria-label="' + ic.label + '">' +
          '<svg class="icon"><use href="' + BASE + 'icons.svg#' + ic.id + '"></use></svg></button>';
      }).join('');
    }
    var pages = document.getElementById('da-pages');
    if (pages && !pages.dataset.built) {
      pages.dataset.built = '1';
      pages.innerHTML = SITE_PAGES.map(function (p) {
        return '<button type="button" class="da-chip" data-name="' + p.name + '" data-href="' + p.href + '">' + p.name + '</button>';
      }).join('');
    }
  }

  function deskAddShake() {
    var box = document.querySelector('#desk-add .da-box');
    if (!box) return;
    box.classList.remove('shake');
    void box.offsetWidth;
    box.classList.add('shake');
  }

  function deskAddOpen(item) {
    var panel = document.getElementById('desk-add');
    if (!panel || !deskState) return;
    deskAddBuild();
    var editing = !!(item && item.id);
    addDraft = {
      name: editing ? item.name : '',
      href: editing ? item.href : '',
      icon: editing ? deskIconRef(item.icon) : 'ic-tabler-star-filled',
      img: editing ? (item.img || '') : '',
      iconTouched: editing,
      targetId: editing ? item.id : ''
    };
    var name = document.getElementById('da-name');
    var href = document.getElementById('da-href');
    if (name) name.value = addDraft.name;
    if (href) href.value = addDraft.href;
    var kicker = document.querySelector('.da-kicker');
    if (kicker) kicker.textContent = editing ? '编辑' : '新建';
    var ok = document.getElementById('da-ok');
    if (ok) ok.textContent = editing ? '保存' : '添加';
    deskAddPaint();
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    document.body.classList.add('desk-adding');
    setTimeout(function () { if (name) name.focus(); }, 60);
  }

  function deskAddClose() {
    var panel = document.getElementById('desk-add');
    if (panel) {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('desk-adding');
    addDraft = null;
  }

  function deskAddSubmit() {
    if (!addDraft || !deskState) return;
    var hrefInput = document.getElementById('da-href');
    var href = deskNormHref(hrefInput ? hrefInput.value : addDraft.href);
    if (!href) {
      deskAddShake();
      if (hrefInput) hrefInput.focus();
      window.toast(hrefInput && hrefInput.value.trim() ? '这个链接填不了' : '先填个链接');
      return;
    }
    var nameInput = document.getElementById('da-name');
    var name = ((nameInput ? nameInput.value : addDraft.name) || '').trim().slice(0, 10) || deskHrefName(href);

    // 编辑已有快捷方式：原地更新，不新增
    if (addDraft.targetId) {
      var target = deskItemById(addDraft.targetId);
      if (!target) return;
      target.name = name;
      target.href = href;
      target.icon = deskIconRef(addDraft.icon);
      if (addDraft.img) target.img = addDraft.img;
      else delete target.img;
      deskSave(deskState);
      deskRender();
      deskAddClose();
      window.toast('已保存');
      return;
    }

    var slot = deskNextSlot();
    var item = {
      id: 'c' + Date.now().toString(36),
      name: name,
      href: href,
      icon: deskIconRef(addDraft.icon),
      x: slot.x,
      y: slot.y,
      size: 64
    };
    if (addDraft.img) item.img = addDraft.img;
    deskState.items.push(item);
    deskSave(deskState);
    deskRender();
    deskAddClose();
    window.toast('已添加「' + name + '」');
  }

  /* ---------------- 图片取景范围（图标 / 头像共用） ---------------- */
  var AVATAR_KEY = 'essia-avatar';
  var cropState = null;

  // 头像不做像素导出，只记住取景参数用 CSS 铺图：本地 file:// 也能用
  function applyFaces(pref) {
    var src = typeof pref === 'string' ? pref : (pref && pref.src);
    if (!src) return;
    var kx = pref && pref.kx;
    var px = pref && typeof pref.px === 'number' ? pref.px : 50;
    var py = pref && typeof pref.py === 'number' ? pref.py : 50;
    Array.prototype.forEach.call(document.querySelectorAll('.face'), function (face) {
      face.textContent = '';
      if (kx) {
        var pic = document.createElement('i');
        pic.className = 'face-pic';
        pic.style.backgroundImage = 'url("' + src + '")';
        pic.style.backgroundSize = (kx * 100) + '% auto';
        pic.style.backgroundPosition = px + '% ' + py + '%';
        face.appendChild(pic);
        return;
      }
      var img = new Image();
      img.src = src;
      img.alt = 'Essia 的头像';
      face.appendChild(img);
    });
  }

  // 图片按 cover 铺满正方形取景框，拖动 + 缩放决定露出哪一块
  function cropFit() {
    var base = Math.max(cropState.S / cropState.iw, cropState.S / cropState.ih);
    cropState.scale = base * cropState.zoom;
    cropState.w = cropState.iw * cropState.scale;
    cropState.h = cropState.ih * cropState.scale;
  }
  function cropClamp() {
    cropState.dx = Math.min(0, Math.max(cropState.S - cropState.w, cropState.dx));
    cropState.dy = Math.min(0, Math.max(cropState.S - cropState.h, cropState.dy));
  }
  function cropPaint() {
    var img = document.getElementById('crop-img');
    if (!img || !cropState) return;
    img.style.width = cropState.w + 'px';
    img.style.height = cropState.h + 'px';
    img.style.transform = 'translate(' + cropState.dx + 'px,' + cropState.dy + 'px)';
  }
  function cropZoomTo(zoom) {
    if (!cropState || !cropState.iw) return;
    var u = (cropState.S / 2 - cropState.dx) / cropState.w;
    var v = (cropState.S / 2 - cropState.dy) / cropState.h;
    cropState.zoom = zoom;
    cropFit();
    cropState.dx = cropState.S / 2 - u * cropState.w;
    cropState.dy = cropState.S / 2 - v * cropState.h;
    cropClamp();
    cropPaint();
  }
  function cropExport(size) {
    var img = document.getElementById('crop-img');
    if (!cropState || !img) return '';
    var k = size / cropState.S;
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var g = c.getContext('2d');
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, size, size);
    g.drawImage(img, cropState.dx * k, cropState.dy * k, cropState.w * k, cropState.h * k);
    return c.toDataURL('image/jpeg', 0.86);
  }
  function cropReady() {
    var img = document.getElementById('crop-img');
    var stage = document.getElementById('crop-stage');
    if (!img || !stage || !cropState) return;
    cropState.iw = img.naturalWidth;
    cropState.ih = img.naturalHeight;
    if (!cropState.iw || !cropState.ih) return;
    // clientWidth 不受入场动画 scale() 影响，量到的就是最终框宽
    cropState.S = stage.clientWidth || 240;
    cropState.zoom = 1;
    cropFit();
    cropState.dx = (cropState.S - cropState.w) / 2;
    cropState.dy = (cropState.S - cropState.h) / 2;
    // 再次调整时按上次的取景恢复，不跳回居中
    var init = cropState.init;
    if (init && init.kx) {
      var base0 = Math.max(cropState.S / cropState.iw, cropState.S / cropState.ih);
      cropState.zoom = Math.min(2.6, Math.max(1, init.kx * cropState.S / (cropState.iw * base0)));
      cropFit();
      cropState.dx = (init.px / 100) * (cropState.S - cropState.w);
      cropState.dy = (init.py / 100) * (cropState.S - cropState.h);
      cropClamp();
    }
    var zoomInput = document.getElementById('crop-zoom');
    if (zoomInput) zoomInput.value = Math.round(cropState.zoom * 100);
    cropPaint();
  }
  function cropOpen(src, mode, target, initial) {
    var panel = document.getElementById('crop');
    var img = document.getElementById('crop-img');
    var stage = document.getElementById('crop-stage');
    if (!panel || !img || !stage || !src) return;
    cropState = { mode: mode, target: target, zoom: 1, src: src, init: initial || null };
    stage.classList.toggle('round', mode === 'avatar');
    var hint = document.getElementById('crop-hint');
    if (hint) {
      hint.textContent = mode === 'avatar'
        ? '拖动图片，把想显示的脸放进圆里'
        : '拖动图片，把想显示的那块放进框里';
    }
    // 先显示面板，才能量到取景框的实际尺寸
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    document.body.classList.add('crop-open');
    img.onload = function () { img.onload = null; cropReady(); };
    img.onerror = function () { window.toast('这张图打不开'); };
    img.src = src;
    if (img.complete && img.naturalWidth) { img.onload = null; cropReady(); }
  }
  function cropClose() {
    var panel = document.getElementById('crop');
    if (panel) {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('crop-open');
    cropState = null;
  }
  function cropConfirm() {
    if (!cropState) return;
    var state = cropState;
    // 头像只存取景参数，不做像素导出
    if (state.mode === 'avatar') {
      var prefs = {
        src: state.src,
        kx: state.w / state.S,
        px: state.w > state.S ? (state.dx / (state.S - state.w)) * 100 : 50,
        py: state.h > state.S ? (state.dy / (state.S - state.h)) * 100 : 50
      };
      try { localStorage.setItem(AVATAR_KEY, JSON.stringify(prefs)); } catch (e) {}
      applyFaces(prefs);
      cropClose();
      window.toast('头像范围已更新');
      return;
    }
    var data = '';
    try {
      data = cropExport(128);
    } catch (err) {
      window.toast('浏览器不让读这张图，换一张试试');
      return;
    }
    cropClose();
    if (!data) return;
    if (state.target === 'new') {
      if (addDraft) {
        addDraft.img = data;
        addDraft.iconTouched = true;
        deskAddPaint();
      }
      window.toast('图标范围选好了，点「添加」放上桌面');
      return;
    }
    var it = deskItemById(state.target);
    if (it) {
      it.img = data;
      deskSave(deskState);
      deskRender();
      window.toast('图标范围已更新');
    }
  }
  function initCrop() {
    if (window.__cropBound) return;
    window.__cropBound = true;
    var panel = document.getElementById('crop');
    if (!panel) return;
    var stage = document.getElementById('crop-stage');
    var zoomInput = document.getElementById('crop-zoom');
    var drag = null;

    if (stage) {
      stage.addEventListener('pointerdown', function (e) {
        if (!cropState || !cropState.iw) return;
        drag = { x: e.clientX, y: e.clientY, dx: cropState.dx, dy: cropState.dy };
        if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId);
      });
      stage.addEventListener('pointermove', function (e) {
        if (!drag || !cropState) return;
        cropState.dx = drag.dx + (e.clientX - drag.x);
        cropState.dy = drag.dy + (e.clientY - drag.y);
        cropClamp();
        cropPaint();
      });
      var endDrag = function (e) {
        drag = null;
        if (stage.releasePointerCapture && e && e.pointerId !== undefined) {
          try { stage.releasePointerCapture(e.pointerId); } catch (err) {}
        }
      };
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
    }
    panel.addEventListener('click', function (e) {
      if (e.target.closest('[data-crop-close]')) cropClose();
    });
    if (zoomInput) {
      zoomInput.addEventListener('input', function () {
        cropZoomTo((parseInt(zoomInput.value, 10) || 100) / 100);
      });
    }
    var okBtn = document.getElementById('crop-ok');
    if (okBtn) okBtn.addEventListener('click', cropConfirm);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.classList.contains('open')) cropClose();
    });

    // 头像面板里的「调整头像显示范围」
    var sbCrop = document.getElementById('sb-crop');
    if (sbCrop) {
      sbCrop.addEventListener('click', function () {
        var img = document.querySelector('.face img');
        var pic = document.querySelector('.face .face-pic');
        var src = '';
        if (img) src = img.getAttribute('src') || '';
        else if (pic) {
          var m = (pic.style.backgroundImage || '').match(/url\(["']?([^"')]+)["']?\)/);
          if (m) src = m[1];
        }
        if (!src) { window.toast('头像还没加载好，稍等一下'); return; }
        var initial = null;
        try { initial = JSON.parse(localStorage.getItem(AVATAR_KEY) || 'null'); } catch (e) {}
        if (!initial || typeof initial !== 'object') initial = null;
        var menu = document.getElementById('sb-menu');
        if (menu) menu.classList.remove('open');
        var sbBtn = document.getElementById('sb-avatar');
        if (sbBtn) sbBtn.setAttribute('aria-expanded', 'false');
        cropOpen(src, 'avatar', 'avatar', initial);
      });
    }

    // 恢复随机头像：清掉取景记录，重新扫文件夹
    var sbCropReset = document.getElementById('sb-crop-reset');
    if (sbCropReset) {
      sbCropReset.addEventListener('click', function () {
        try { localStorage.removeItem(AVATAR_KEY); } catch (e) {}
        initAvatar();
        window.toast('已恢复随机头像');
      });
    }
  }

  function deskResetShortcuts() {
    deskState = deskDefaults();
    deskSave(deskState);
    deskRender();
    window.toast('桌面已恢复默认');
  }

  function deskLoad() {
    var root = document.getElementById('desktop');
    var w = root ? root.clientWidth : 800;
    try {
      var raw = localStorage.getItem(DESK_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (data && data.items && data.items.length && data.version === DESK_VERSION) {
        // 窗口宽度变化大（电脑 ↔ 手机）时重排，避免图标跑出屏幕
        if (!data.layoutWidth || Math.abs(data.layoutWidth - w) > 100) {
          data.items = deskRepack(data.items, w);
          data.layoutWidth = w;
          deskSave(data);
        }
        return data;
      }
    } catch (e) {}
    // 首次访问或旧版布局（8 项）升级到 4 项
    var d = deskDefaults();
    deskSave(d);
    return d;
  }
  function deskSave(data) {
    var root = document.getElementById('desktop');
    if (root) data.layoutWidth = root.clientWidth;
    try { localStorage.setItem(DESK_KEY, JSON.stringify(data)); } catch (e) {}
  }
  function deskItemById(id) {
    if (!deskState) return null;
    for (var i = 0; i < deskState.items.length; i++) {
      if (deskState.items[i].id === id) return deskState.items[i];
    }
    return null;
  }

  function deskRender() {
    var root = document.getElementById('desktop');
    if (!root) return;
    deskState = deskState || deskLoad();
    var mode = deskMode();
    root.classList.toggle('free', mode === 'free');
    root.innerHTML = '';
    deskState.items.forEach(function (it) {
      var p = { x: it.x || 16, y: it.y || 72 };
      var a = document.createElement('a');
      a.className = 'desk-item';
      a.href = it.href;
      a.draggable = false;
      a.addEventListener('dragstart', function (e) { e.preventDefault(); });
      a.dataset.id = it.id;
      a.style.left = p.x + 'px';
      a.style.top = p.y + 'px';
      a.style.width = (it.size + 30) + 'px';

      var icon = document.createElement('span');
      icon.className = 'desk-icon';
      icon.style.width = it.size + 'px';
      icon.style.height = it.size + 'px';
      if (it.img) {
        var im = document.createElement('img');
        im.src = it.img;
        im.alt = '';
        im.draggable = false;
        icon.appendChild(im);
      } else {
        icon.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#' + deskIconRef(it.icon) + '"></use></svg>';
      }

      var name = document.createElement('span');
      name.className = 'desk-name';
      name.textContent = it.name;

      a.appendChild(icon);
      a.appendChild(name);
      root.appendChild(a);
    });
    // 交错弹出
    var all = root.querySelectorAll('.desk-item');
    Array.prototype.forEach.call(all, function (a, i) {
      a.classList.add('desk-anim');
      a.style.animationDelay = (i * 45) + 'ms';
    });
    // 动画跑完就摘掉类：动画被打断/冻结时图标也不会停在透明
    clearTimeout(deskAnimTimer);
    deskAnimTimer = setTimeout(function () {
      Array.prototype.forEach.call(all, function (a) { a.classList.remove('desk-anim'); });
    }, all.length * 45 + 700);
  }

  function deskOpenCtx(item, x, y) {
    var ctx = document.getElementById('ctx');
    if (!ctx) return;
    deskCtxId = item.dataset.id;
    ctx.classList.add('open');
    var w = 160, h = 210;
    ctx.style.left = Math.min(x, window.innerWidth - w - 8) + 'px';
    ctx.style.top = Math.min(y, window.innerHeight - h - 8) + 'px';
  }
  function deskCloseCtx() {
    var ctx = document.getElementById('ctx');
    if (ctx) ctx.classList.remove('open');
  }

  /* ---------------- 主页搜索：历史 + 相关搜索 ---------------- */
  var SEARCH_HISTORY_KEY = 'essia-search-history';
  function dsClockTick() {
    var el = document.getElementById('home-clock');
    if (!el) return;
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    el.textContent = p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  dsClockTick();
  setInterval(dsClockTick, 1000);
  function dsHistory() {
    try {
      var v = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]');
      return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 8) : [];
    } catch (e) { return []; }
  }
  function dsRemember(q) {
    q = (q || '').trim();
    if (!q) return;
    var h = dsHistory().filter(function (x) { return x !== q; });
    h.unshift(q);
    try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(h.slice(0, 8))); } catch (e) {}
  }
  function dsClearHistory() {
    try { localStorage.removeItem(SEARCH_HISTORY_KEY); } catch (e) {}
  }
  function dsEsc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function deskOpenSearch(retry) {
    // 内容页没有首页时钟/搜索条，先回首页再开
    if (document.body.classList.contains('viewing')) {
      if (retry) return;
      location.hash = '#home';
      setTimeout(function () { deskOpenSearch(true); }, 60);
      return;
    }
    var panel = document.getElementById('desk-search');
    if (!panel) return;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    document.body.classList.add('desk-searching');
    var input = document.getElementById('ds-input');
    if (input) input.value = '';
    deskSearchRender('');
    if (input) setTimeout(function () { input.focus(); }, 30);
  }
  function deskCloseSearch() {
    var panel = document.getElementById('desk-search');
    if (panel) {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('desk-searching');
  }
  function deskPages() {
    return SITE_PAGES.map(function (p) {
      return { name: p.name, href: p.href, sub: '页面' };
    });
  }
  function deskSearchRender(q) {
    var box = document.getElementById('ds-results');
    if (!box) return;
    q = (q || '').trim();
    var ql = q.toLowerCase();
    var clearBtn = document.getElementById('ds-clear');
    if (clearBtn) clearBtn.hidden = !q;

    var list = deskPages().concat(POSTS.map(function (p) {
      return { name: p.t, href: p.u, sub: '文章 · ' + p.c };
    }));
    if (deskState) {
      deskState.items.forEach(function (it) {
        list.push({ name: it.name, href: it.href, sub: '快捷方式' });
      });
    }
    var seen = {};
    list = list.filter(function (x) {
      if (!x.href || seen[x.href]) return false;
      seen[x.href] = 1;
      return true;
    });

    var html = '';

    if (!ql) {
      var hist = dsHistory();
      if (hist.length) {
        html += '<div class="ds-sec"><div class="ds-sec-head"><span>最近搜索</span>' +
          '<button type="button" class="ds-link" data-ds-clear-history>清空</button></div><div class="ds-chips">' +
          hist.map(function (h) {
            return '<button type="button" class="ds-chip" data-ds-q="' + dsEsc(h) + '">' + dsEsc(h) + '</button>';
          }).join('') + '</div></div>';
      } else {
        html += '<p class="ds-empty">输入页面名、文章名，或直接搜网页</p>';
      }
    } else {
      var related = [];
      list.forEach(function (x) {
        if (related.length >= 4) return;
        var hit = (x.name + ' ' + (x.sub || '')).toLowerCase().indexOf(ql) > -1;
        if (hit && x.name.toLowerCase() !== ql && related.indexOf(x.name) < 0) related.push(x.name);
      });
      if (related.length) {
        html += '<div class="ds-sec"><div class="ds-sec-head"><span>相关搜索</span></div><div class="ds-chips">' +
          related.map(function (r) {
            return '<button type="button" class="ds-chip" data-ds-q="' + dsEsc(r) + '">' + dsEsc(r) + '</button>';
          }).join('') + '</div></div>';
      }
    }

    var filtered = ql ? list.filter(function (x) {
      return (x.name + ' ' + (x.sub || '')).toLowerCase().indexOf(ql) > -1;
    }) : [];

    if (filtered.length) {
      html += filtered.slice(0, 12).map(function (x) {
        return '<a class="ds-item" href="' + x.href + '" data-ds-item="' + dsEsc(x.name) + '">' +
          '<strong>' + dsEsc(x.name) + '</strong><small>' + dsEsc(x.sub || '') + '</small></a>';
      }).join('');
    } else if (ql) {
      html += '<p class="ds-empty">站内没有匹配，换个词或试试网页搜索 ↓</p>';
    }

    if (ql) {
      html += '<a class="ds-item ds-web" href="' + engineUrl(q) + '" target="_blank" rel="noopener">' +
        '<strong>用 ' + engineLabel() + ' 搜索「' + dsEsc(q) + '」</strong><small>网页搜索</small></a>';
    }
    box.innerHTML = html;
  }

  function deskBind(root) {
    if (root.dataset.bound) return;
    root.dataset.bound = '1';

    var drag = null;
    var suppressClick = false;

    root.addEventListener('pointerdown', function (e) {
      var item = e.target.closest ? e.target.closest('.desk-item') : null;
      if (!item || e.button !== 0) return;
      var r = root.getBoundingClientRect();
      var ir = item.getBoundingClientRect();
      drag = {
        el: item, id: item.dataset.id, rootRect: r,
        ox: e.clientX - ir.left, oy: e.clientY - ir.top,
        sx: e.clientX, sy: e.clientY, moved: false
      };
    });

    root.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 5) return;
      drag.moved = true;
      drag.el.classList.add('dragging');
      var x = Math.max(4, Math.min(drag.rootRect.width - 110, e.clientX - drag.rootRect.left - drag.ox));
      var y = Math.max(4, Math.min(drag.rootRect.height - 110, e.clientY - drag.rootRect.top - drag.oy));
      drag.el.style.left = x + 'px';
      drag.el.style.top = y + 'px';
      drag.nx = x;
      drag.ny = y;
    });

    root.addEventListener('pointerup', function () {
      if (!drag) return;
      var d = drag;
      drag = null;
      d.el.classList.remove('dragging');
      if (!d.moved) return;
      suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 0);
      var it = deskItemById(d.id);
      if (!it) return;
      if (deskMode() === 'free') {
        it.x = d.nx;
        it.y = d.ny;
        deskSave(deskState);
        return;
      }
      // 网格模式：只把这个图标吸附到最近的格子，其他图标原地不动
      var maxX = Math.max(4, root.clientWidth - 110);
      var maxY = Math.max(4, root.clientHeight - 110);
      it.x = Math.min(maxX, Math.max(4, deskSnapVal(d.nx, 16, 112)));
      it.y = Math.min(maxY, Math.max(4, deskSnapVal(d.ny, 200, 116)));
      d.el.style.left = it.x + 'px';
      d.el.style.top = it.y + 'px';
      deskSave(deskState);
    });

    root.addEventListener('click', function (e) {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    root.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      var item = e.target.closest ? e.target.closest('.desk-item') : null;
      if (item) deskOpenCtx(item, e.clientX, e.clientY);
      else { deskCloseCtx(); deskOpenSearch(); }
    });
  }

  function deskBindOnce() {
    if (window.__deskBound) return;
    window.__deskBound = true;

    var ctx = document.getElementById('ctx');
    if (ctx) {
      ctx.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-ctx]');
        if (!btn) return;
        var it = deskItemById(deskCtxId);
        if (!it) return;
        var act = btn.getAttribute('data-ctx');
        deskCloseCtx();
        if (act === 'edit') {
          deskAddOpen(it);
        } else if (act === 'bigger' || act === 'smaller') {
          it.size = Math.max(48, Math.min(112, it.size + (act === 'bigger' ? 12 : -12)));
          deskSave(deskState);
          deskRender();
        } else if (act === 'delete') {
          deskState.items = deskState.items.filter(function (x) { return x.id !== it.id; });
          deskSave(deskState);
          deskRender();
        }
      });
    }

    var file = document.getElementById('desk-file');
    if (file) {
      file.addEventListener('change', function () {
        var f = file.files && file.files[0];
        if (!f) return;
        var isNew = file.dataset.target === 'new';
        var target = isNew ? null : deskItemById(file.dataset.target);
        if (!target && !isNew) return;
        var reader = new FileReader();
        reader.onload = function () {
          cropOpen(reader.result, 'icon', isNew ? 'new' : target.id);
        };
        reader.readAsDataURL(f);
      });
    }

    // 首页右上角「+」新建快捷方式
    var addBtn = document.getElementById('home-add');
    if (addBtn) addBtn.addEventListener('click', deskAddOpen);

    var addPanel = document.getElementById('desk-add');
    if (addPanel) {
      addPanel.addEventListener('click', function (e) {
        if (e.target.closest('[data-da-close]')) { deskAddClose(); return; }
        if (!addDraft) return;
        var ico = e.target.closest('.da-ico');
        if (ico) {
          addDraft.icon = ico.getAttribute('data-icon');
          addDraft.img = '';
          addDraft.iconTouched = true;
          deskAddPaint();
          return;
        }
        var chip = e.target.closest('.da-chip');
        if (chip) {
          var pickHref = chip.getAttribute('data-href');
          addDraft.href = pickHref;
          if (!addDraft.iconTouched) addDraft.icon = PAGE_ICON[chip.getAttribute('data-name')] || addDraft.icon;
          var chipHref = document.getElementById('da-href');
          if (chipHref) chipHref.value = pickHref;
          deskAddPaint();
        }
      });
      addPanel.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); deskAddClose(); return; }
        // 输入法组词时的回车不算提交
        if (e.key === 'Enter' && !e.isComposing && e.target && e.target.tagName === 'INPUT') {
          e.preventDefault();
          deskAddSubmit();
        }
      });

      var addName = document.getElementById('da-name');
      var addHref = document.getElementById('da-href');
      var addUpload = document.getElementById('da-upload');
      var addOk = document.getElementById('da-ok');

      if (addName) addName.addEventListener('input', function () {
        if (!addDraft) return;
        addDraft.name = addName.value.slice(0, 10);
        deskAddPaint();
      });
      if (addHref) addHref.addEventListener('input', function () {
        if (!addDraft) return;
        addDraft.href = addHref.value.trim();
        if (!addDraft.iconTouched && !addDraft.img) {
          var guess = deskGuessIcon(addDraft.href);
          if (guess) addDraft.icon = guess;
        }
        deskAddPaint();
      });
      if (addUpload) addUpload.addEventListener('click', function () {
        var picker = document.getElementById('desk-file');
        if (!picker) return;
        picker.value = '';
        picker.dataset.target = 'new';
        picker.click();
      });
      if (addOk) addOk.addEventListener('click', deskAddSubmit);

      // 焦点不在面板里（比如点过桌面）时，Esc 也要能关；取景器在上层时先让它关
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var cropPanel = document.getElementById('crop');
        if (cropPanel && cropPanel.classList.contains('open')) return;
        var openPanel = document.getElementById('desk-add');
        if (openPanel && openPanel.classList.contains('open')) deskAddClose();
      });
    }

    var panel = document.getElementById('desk-search');
    if (panel) {
      panel.addEventListener('click', function (e) {
        // 清空输入
        if (e.target.closest('[data-ds-clear]')) {
          var clearInput = document.getElementById('ds-input');
          if (clearInput) { clearInput.value = ''; deskSearchRender(''); clearInput.focus(); }
          return;
        }
        // 清空历史
        if (e.target.closest('[data-ds-clear-history]')) {
          dsClearHistory();
          deskSearchRender('');
          return;
        }
        // 历史 / 相关搜索芯片
        var chip = e.target.closest('[data-ds-q]');
        if (chip) {
          var qInput = document.getElementById('ds-input');
          if (qInput) {
            qInput.value = chip.getAttribute('data-ds-q');
            deskSearchRender(qInput.value);
            qInput.focus();
          }
          return;
        }
        // 点结果时把关键词记进历史，并收起搜索
        var hit = e.target.closest('.ds-item');
        if (hit) {
          dsRemember(hit.getAttribute('data-ds-item') || (document.getElementById('ds-input') || {}).value || '');
          deskCloseSearch();
        }
      });
      var input = document.getElementById('ds-input');
      if (input) {
        input.addEventListener('input', function () { deskSearchRender(input.value); });
        input.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter') return;
          var q = input.value.trim();
          if (/^https?:\/\//i.test(q)) { dsRemember(q); window.open(q, '_blank', 'noopener'); return; }
          var first = panel.querySelector('.ds-item:not(.ds-web)') || panel.querySelector('.ds-web');
          if (!first) return;
          dsRemember(q);
          deskCloseSearch();
          if (first.classList.contains('ds-web')) { window.open(first.href, '_blank', 'noopener'); return; }
          if (first.host === location.host) {
            var link = first.cloneNode(true);
            first.replaceWith(link);
            link.click();
          } else {
            location.href = first.href;
          }
        });
      }
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { deskCloseSearch(); deskCloseCtx(); }
      });
      document.addEventListener('mousedown', function (e) {
        if (panel.classList.contains('open') && !e.target.closest('.ds-box')) deskCloseSearch();
        var ctxEl = document.getElementById('ctx');
        if (ctxEl && ctxEl.classList.contains('open') && !e.target.closest('#ctx')) deskCloseCtx();
      });
    }
  }

  function initDesktop() {
    var root = document.getElementById('desktop');
    if (!root) return;
    deskRender();
    deskBind(root);
    deskBindOnce();
    window.essiaDesk = { search: deskOpenSearch };
  }

  /* ---------------- 偶尔划过的流星 ---------------- */
  (function meteors() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    function spawn() {
      var m = document.createElement('i');
      m.className = 'meteor';
      m.style.left = (55 + Math.random() * 45) + 'vw';
      m.style.top = (Math.random() * 35) + 'vh';
      document.body.appendChild(m);
      setTimeout(function () { m.remove(); }, 1600);
      setTimeout(spawn, 7000 + Math.random() * 11000);
    }
    setTimeout(spawn, 4000 + Math.random() * 5000);
  })();

  /* ---------------- 开场动画（完整版一次，之后简单版） ---------------- */
  function deskIntro() {
    var intro = document.getElementById('intro');
    if (!intro) return;
    var app = document.querySelector('.app');
    var done = false;
    try { done = localStorage.getItem('essia-intro') === 'done'; } catch (e) {}

    // 自动化截图环境直接跳过开场，免得遮住页面
    if (navigator.webdriver) {
      intro.remove();
      if (app) app.classList.add('desk-in');
      return;
    }

    var finish = function () {
      if (intro.classList.contains('hide')) return;
      intro.classList.add('hide');
      try { localStorage.setItem('essia-intro', 'done'); } catch (e) {}
      if (app) app.classList.add('desk-in');
      setTimeout(function () { intro.remove(); }, 650);
    };

    if (done) {
      intro.remove();
      if (app) app.classList.add('desk-in');
      return;
    }
    var skip = document.getElementById('intro-skip');
    if (skip) skip.addEventListener('click', finish);
    setTimeout(finish, 2800);
  }

  /* ---------------- 页面级初始化（整页加载和局部切换后都要跑） ---------------- */
  function initPageContent() {
    initAvatar();
    initPhotoWall();
    initWallpaperPicker();
    initDesktop();
    initCrop();
  }
  window.essiaPageInit = initPageContent;

  /* ---------------- 文章列表实时筛选 ---------------- */
  (function postFilter() {
    var input = document.getElementById('post-search');
    var view = document.querySelector('[data-view="posts"]');
    if (!input || !view) return;
    var cards = view.querySelectorAll('.post-card');
    var empty = document.getElementById('list-empty');
    var clear = document.getElementById('post-search-clear');

    function run() {
      var q = input.value.trim().toLowerCase();
      var shown = 0;
      Array.prototype.forEach.call(cards, function (card) {
        var hit = !q || card.textContent.toLowerCase().indexOf(q) > -1;
        card.hidden = !hit;
        if (hit) shown++;
      });
      if (empty) empty.hidden = shown > 0;
      if (clear) clear.hidden = !q;
    }
    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; run(); }
    });
    if (clear) clear.addEventListener('click', function () {
      input.value = '';
      run();
      input.focus();
    });
  })();



  /* ---------------- 单文件视图路由（hash 切换，不跳转地址） ---------------- */
  /* ---------------- 动画：标题逐字 / 卡片错落 / 扫光 ---------------- */
  function splitTitle(h1) {
    if (!h1 || h1.dataset.split === '1') return;
    if (h1.children.length) return;
    var text = h1.textContent;
    if (!text) return;
    h1.dataset.split = '1';
    h1.textContent = '';
    Array.prototype.forEach.call(text, function (ch, i) {
      var s = document.createElement('span');
      s.className = 'tl-char';
      s.style.setProperty('--i', i);
      s.textContent = ch === ' ' ? '\u00A0' : ch;
      h1.appendChild(s);
    });
  }
  function playTitle(h1) {
    splitTitle(h1);
    h1.classList.remove('tl-play');
    void h1.offsetWidth;
    h1.classList.add('tl-play');
  }
  function staggerCards(view) {
    var cards = view.querySelectorAll('.post-card, .tool-card');
    Array.prototype.forEach.call(cards, function (c, i) {
      c.classList.remove('card-in');
      c.style.setProperty('--i', i);
    });
    void view.offsetWidth;
    Array.prototype.forEach.call(cards, function (c) { c.classList.add('card-in'); });
  }

  (function viewRouter() {
    function currentName() {
      var h = location.hash.replace(/^#\/?/, '');
      return h || 'home';
    }
    function activate(n) {
      deskAddClose();
      var found = null;
      Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
        var on = v.getAttribute('data-view') === n;
        v.classList.toggle('active', on);
        if (on) found = v;
      });
      document.body.classList.toggle('viewing', !!found);
      if (found) {
        initToc(found);
        var h1 = found.querySelector('h1');
        if (h1) {
          document.title = h1.textContent.replace(/。$/, '') + ' · Essia 的赛博空间';
          playTitle(h1);
        }
        staggerCards(found);
        window.scrollTo(0, 0);
      } else {
        document.title = '首页 · Essia';
        initDesktop();
        window.scrollTo(0, 0);
      }
    }
    window.addEventListener('hashchange', function () { activate(currentName()); });
    activate(currentName());
  })();

  initPageContent();
  deskIntro();

  // giscus 主题初始同步（iframe 异步加载后）
  window.addEventListener('load', function () {
    setTimeout(function () { syncGiscus(root.getAttribute('data-theme') || 'light'); }, 1200);
  });
})();
