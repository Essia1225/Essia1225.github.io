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
  var ROTATE_KEY = 'essia-wall-rotate';
  var WALL_ON_KEY = 'essia-wall-on';
  var WALL_SOUND_KEY = 'essia-wall-sound';
  var WALL_VOL_KEY = 'essia-wall-vol';
  var bgList = [];
  var bgPools = { wide: [], tall: [], commonWide: [], commonTall: [] };
  var bgTimer = null;
  var currentWallSrc = '';

  var BG_IMG_EXT = ['.jpg', '.png', '.webp', '.gif'];
  var BG_VID_EXT = ['.mp4', '.webm'];

  function isVideoSrc(src) { return /\.(mp4|webm)(\?|#|$)/i.test(src); }

  /* 壁纸总开关 / 视频声音 / 音量 */
  function wallOn() {
    try { return localStorage.getItem(WALL_ON_KEY) !== '0'; } catch (e) { return true; }
  }
  function wallSoundOn() {
    try { return localStorage.getItem(WALL_SOUND_KEY) === '1'; } catch (e) { return false; }
  }
  function wallVolume() {
    var v = 60;
    try { v = parseInt(localStorage.getItem(WALL_VOL_KEY), 10); } catch (e) {}
    if (!isFinite(v)) v = 60;
    return Math.max(0, Math.min(100, v));
  }

  /* 自动轮换开关：只管「要不要每 12 秒换一张」，不管换的时候随机选哪张 */
  function rotateOn() {
    var v = '1';
    try { v = localStorage.getItem(ROTATE_KEY) || '1'; } catch (e) {}
    return v !== '0';
  }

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
    var i = currentWallSrc ? pool.indexOf(currentWallSrc) : -1;
    // 已经没有正在显示的壁纸（刚打开页面）才随机挑一张；有当前的就留着不动
    if (i < 0) {
      i = Math.floor(Math.random() * pool.length);
      showWallpaper(pool[i]);
    }
    if (!rotateOn() || pool.length < 2) return;
    bgTimer = setInterval(function () {
      i = (i + 1) % pool.length;
      showWallpaper(pool[i]);
    }, 12000);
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

  function clearLayer(el) {
    var v = el.querySelector('video');
    if (v) { try { v.pause(); } catch (e) {} v.removeAttribute('src'); v.remove(); }
    var front = el.querySelector('.wp-front');
    var back = el.querySelector('.wp-back');
    if (front) { front.innerHTML = ''; front.style.backgroundImage = ''; }
    if (back) back.style.backgroundImage = '';
  }

  function showWallpaper(url) {
    ensureLayers();
    currentWallSrc = url;
    var layer = layers[layerIdx];
    var prev = layers[1 - layerIdx];
    var back = layer.querySelector('.wp-back');
    var front = layer.querySelector('.wp-front');

    clearLayer(layer);
    layer.classList.remove('cover');

    // 视频壁纸：直接 cover 铺满，跟着动
    if (isVideoSrc(url)) {
      layer.classList.add('cover');
      var v = document.createElement('video');
      v.className = 'wp-video';
      v.src = url;
      v.muted = !wallSoundOn();
      v.volume = wallVolume() / 100;
      v.loop = true; v.autoplay = true; v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('aria-hidden', 'true');
      front.appendChild(v);
      var act = v.play();
      if (act && act.catch) act.catch(function () {});
      layer.classList.add('on');
      prev.classList.remove('on');
      clearLayer(prev);
      layerIdx = 1 - layerIdx;
      return;
    }

    back.style.backgroundImage = 'url("' + url + '")';
    front.style.backgroundImage = 'url("' + url + '")';

    // 按图片宽高比决定：接近屏幕就铺满，差得多就用 contain + 模糊底
    var probe = new Image();
    probe.onload = function () {
      var ir = probe.naturalWidth / probe.naturalHeight;
      var vr = window.innerWidth / window.innerHeight;
      var diff = Math.max(ir / vr, vr / ir);
      if (diff <= 1.5) layer.classList.add('cover');
      layer.classList.add('on');
      prev.classList.remove('on');
      clearLayer(prev);
      layerIdx = 1 - layerIdx;
    };
    probe.onerror = function () { layer.classList.add('on'); prev.classList.remove('on'); layerIdx = 1 - layerIdx; };
    probe.src = url;
  }

  /* 探测单个壁纸：返回 {ok, portrait}。图用 Image，视频用 metadata */
  function probeWall(url) {
    return new Promise(function (resolve) {
      if (isVideoSrc(url)) {
        var v = document.createElement('video');
        var done = false;
        function finish(r) {
          if (done) return;
          done = true;
          v.removeAttribute('src');
          resolve(r);
        }
        v.preload = 'metadata';
        v.muted = true;
        v.onloadedmetadata = function () { finish({ ok: true, portrait: v.videoHeight >= v.videoWidth }); };
        v.onerror = function () { finish({ ok: false }); };
        setTimeout(function () { finish({ ok: false }); }, 5000);
        v.src = url;
      } else {
        var img = new Image();
        img.onload = function () { resolve({ ok: true, portrait: img.naturalHeight >= img.naturalWidth }); };
        img.onerror = function () { resolve({ ok: false }); };
        img.src = url;
      }
    });
  }

  /* 判断文件在不在：wide/、tall/ 这种已分好方向的目录不需要宽高比，
     用 HEAD 请求秒判（比让浏览器解码几十个 video 稳得多）；file:// 下退回解码探测 */
  function probeAny(url, needRatio) {
    if (!needRatio && window.fetch && location.protocol !== 'file:') {
      return fetch(url, { method: 'HEAD' })
        .then(function (r) { return { ok: r.ok }; })
        .catch(function () { return { ok: false }; });
    }
    return probeWall(url);
  }

  /* 扫一个壁纸目录：1..12 每个序号依次试各扩展名，命中就停。
     forceSide 用来强制整目录算横或竖（wide/ 和 tall/ 目录）。
     用 2 个 worker 串行推进，避免十几个探测同时挂在网络上 */
  function scanWallPool(dir, forceSide) {
    var exts = BG_IMG_EXT.concat(BG_VID_EXT);
    var results = [];
    var next = 1;

    function worker() {
      if (next > MAX) return Promise.resolve();
      var n = next++;
      return (function tryAt(k) {
        if (k >= exts.length) return Promise.resolve();
        return probeAny(dir + n + exts[k], !forceSide).then(function (r) {
          if (!r || !r.ok) return tryAt(k + 1);
          results.push({
            url: dir + n + exts[k],
            portrait: forceSide === 'tall' ? true : forceSide === 'wide' ? false : r.portrait
          });
        });
      })(0).then(worker);
    }

    var runners = [];
    for (var w = 0; w < 2; w++) runners.push(worker());
    return Promise.all(runners).then(function () { return results; });
  }

  /* 当前方向该用哪一组：先看 wide/ tall/ 文件夹，再用根目录按宽高比自动分好的那半 */
  function currentPool() {
    var portrait = window.innerHeight > window.innerWidth;
    var own = portrait ? bgPools.tall : bgPools.wide;
    if (own.length) return own.map(function (x) { return x.url; });
    var common = portrait ? bgPools.commonTall : bgPools.commonWide;
    if (common.length) return common.map(function (x) { return x.url; });
    return bgPools.wide.concat(bgPools.tall, bgPools.commonWide, bgPools.commonTall)
      .map(function (x) { return x.url; });
  }

  (function wallpaper() {
    var BG = BASE + 'assets/backgrounds/';

    function finish() {
      bgList = currentPool();
      applyWallpaperPref();
      window.essiaWallpaper = {
        list: function () { return bgList.slice(); },
        all: function () {
          return bgPools.wide.concat(bgPools.tall, bgPools.commonWide, bgPools.commonTall)
            .map(function (x) { return x.url; });
        },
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

    // 清单优先：list.js 里写了文件名就照清单来，没写就按 1..12 探测
    function pool(dir, key, side) {
      if (MANIFEST[key] && MANIFEST[key].length) {
        return Promise.resolve(MANIFEST[key].map(function (n) {
          return { url: dir + n, portrait: side === 'tall' };
        }));
      }
      return scanWallPool(dir, side);
    }

    Promise.all([
      pool(BG, 'backgrounds', null),
      pool(BG + 'wide/', 'wide', 'wide'),
      pool(BG + 'tall/', 'tall', 'tall')
    ]).then(function (res) {
      bgPools.wide = res[1];
      bgPools.tall = res[2];
      // 根目录的图自动按宽高比分流：横的给电脑，竖的给手机
      bgPools.commonWide = res[0].filter(function (x) { return !x.portrait; });
      bgPools.commonTall = res[0].filter(function (x) { return x.portrait; });
      finish();
    });

    // 转屏 / 改窗口大小：方向变了就换池
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        var next = currentPool();
        if (next.join('|') === bgList.join('|')) return;
        bgList = next;
        applyWallpaperPref();
        document.dispatchEvent(new CustomEvent('wallpaper-ready'));
      }, 400);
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

  /* ---------------- 文章索引（由 js/posts.js 运行时读取 content/posts/*.md） ---------------- */
  function postIndex() {
    return (window.essiaPosts && window.essiaPosts.posts) || [];
  }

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
      var list = postIndex().filter(function (p) {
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
      if (window.essiaPosts) {
        window.essiaPosts.load().then(function () { render(''); }).catch(function () {});
      }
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

  /* ---------------- 隐藏桌面图标圆（原来回桌面那个位置） ---------------- */
  (function deskHideFab() {
    var fab = document.querySelector('.sb-fab');
    if (!fab || document.querySelector('.home-fab')) return;
    var b = make('button', 'home-fab');
    b.type = 'button';
    b.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-eye-off-outline"></use></svg>';
    function paint(hidden) {
      b.classList.toggle('on', hidden);
      var label = hidden ? '显示桌面图标' : '隐藏桌面图标';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.setAttribute('aria-pressed', hidden ? 'true' : 'false');
      var use = b.querySelector('use');
      if (use) use.setAttribute('href', BASE + 'icons.svg#' + (hidden ? 'ic-tabler-eye-outline' : 'ic-tabler-eye-off-outline'));
    }
    paint(false);
    b.addEventListener('click', function () {
      var hidden = !document.body.classList.contains('desk-hidden');
      document.body.classList.toggle('desk-hidden', hidden);
      paint(hidden);
    });
    fab.parentNode.insertBefore(b, fab.nextSibling);
  })();

  /* ---------------- 回到主页圆（只在内容页出现，和「隐藏桌面」圆互斥） ---------------- */
  (function backFab() {
    var fab = document.querySelector('.sb-fab');
    if (!fab || document.querySelector('.back-fab')) return;
    var home = document.querySelector('.home-fab');
    var anchor = home || fab;
    var b = make('button', 'back-fab');
    b.type = 'button';
    b.title = '回到主页';
    b.setAttribute('aria-label', '回到主页');
    b.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-home-outline"></use></svg>';
    b.addEventListener('click', function () { location.hash = '#home'; });
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
  })();

  /* ---------------- 设置圆（第三个，跟其他圆一列、排最下面） ---------------- */
  (function settingsFab() {
    var fab = document.querySelector('.sb-fab');
    if (!fab || document.querySelector('.settings-fab')) return;
    var b = make('button', 'settings-fab');
    b.type = 'button';
    b.title = '设置';
    b.setAttribute('aria-label', '设置');
    b.innerHTML = '<svg class="icon"><use href="' + BASE + 'icons.svg#ic-tabler-settings-outline"></use></svg>';
    b.addEventListener('click', openSettings);
    fab.parentNode.appendChild(b);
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

  /* ---------------- 特效：季节（樱花/雪）、背景光晕、流星 ---------------- */
  function saveSeason(v) {
    try { localStorage.setItem('essia-season', v); } catch (err) {}
    document.documentElement.classList.remove('season-sakura', 'season-snow');
    if (v === 'sakura' || v === 'snow') document.documentElement.classList.add('season-' + v);
    seasonRender();
    paintSeason();
    window.toast(v === 'sakura' ? '樱花飘落中' : v === 'snow' ? '下雪了' : '季节特效已关闭');
  }

  function paintSeason() {
    var seg = document.getElementById('set-season');
    if (!seg) return;
    var html = document.documentElement;
    var cur = html.classList.contains('season-sakura') ? 'sakura'
      : html.classList.contains('season-snow') ? 'snow' : 'none';
    Array.prototype.forEach.call(seg.querySelectorAll('[data-season]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-season') === cur);
    });
  }

  function toggleFx(kind) {
    var cls = kind === 'glow' ? 'fx-no-glow' : 'fx-no-meteor';
    var key = kind === 'glow' ? 'essia-fx-glow' : 'essia-fx-meteor';
    var html = document.documentElement;
    var hidden = !html.classList.contains(cls);
    html.classList.toggle(cls, hidden);
    try { localStorage.setItem(key, hidden ? '0' : '1'); } catch (err) {}
    paintFx();
    var name = kind === 'glow' ? '背景光晕与星点' : '流星';
    window.toast(name + (hidden ? '已关闭' : '已开启'));
  }

  function paintFx() {
    var g = document.getElementById('set-fx-glow');
    var m = document.getElementById('set-fx-meteor');
    var html = document.documentElement;
    var glowOff = html.classList.contains('fx-no-glow');
    var meteorOff = html.classList.contains('fx-no-meteor');
    if (g) { g.textContent = glowOff ? '关闭' : '开启'; g.classList.toggle('on', !glowOff); }
    if (m) { m.textContent = meteorOff ? '关闭' : '开启'; m.classList.toggle('on', !meteorOff); }
  }

  function seasonRender() {
    var box = document.getElementById('season');
    if (!box) return;
    var html = document.documentElement;
    var mode = html.classList.contains('season-sakura') ? 'sakura'
      : html.classList.contains('season-snow') ? 'snow' : '';
    box.innerHTML = '';
    if (!mode) return;
    var n = mode === 'sakura' ? 18 : 28;
    var out = '';
    for (var i = 0; i < n; i++) {
      var x = (Math.random() * 100).toFixed(1);
      var d = (Math.random() * 12).toFixed(1);
      var t = (mode === 'sakura' ? 9 + Math.random() * 8 : 7 + Math.random() * 7).toFixed(1);
      var s = (mode === 'sakura' ? 7 + Math.random() * 5 : 3 + Math.random() * 4).toFixed(1);
      var drift = (Math.random() * 180 - 90).toFixed(0);
      out += '<i style="--x:' + x + '%;--d:' + d + 's;--t:' + t + 's;--s:' + s + 'px;--drift:' + drift + 'px"></i>';
    }
    box.innerHTML = out;
  }

  function paintClockBtn() {
    var btn = document.getElementById('set-clock');
    if (!btn) return;
    var hidden = document.documentElement.classList.contains('clock-hidden');
    btn.textContent = hidden ? '隐藏' : '显示';
    btn.classList.toggle('on', !hidden);
  }

  function paintRotate() {
    var btn = document.getElementById('set-wall-rotate');
    if (!btn) return;
    var on = rotateOn();
    btn.textContent = on ? '开启' : '关闭';
    btn.classList.toggle('on', on);
  }

  function paintWall() {
    var on = document.getElementById('set-wall-on');
    if (on) {
      on.textContent = wallOn() ? '开启' : '关闭';
      on.classList.toggle('on', wallOn());
    }
    var snd = document.getElementById('set-wall-sound');
    if (snd) {
      var s = wallSoundOn();
      snd.textContent = s ? '开启' : '关闭';
      snd.classList.toggle('on', s);
    }
    var vol = document.getElementById('set-wall-vol');
    if (vol) vol.value = String(wallVolume());
    var lab = document.getElementById('set-wall-vol-val');
    if (lab) lab.textContent = String(wallVolume());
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
          '<div class="set-group">基础</div>' +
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
          '<div class="set-row"><span>自动排列</span><button type="button" class="set-btn" id="set-desk-arrange">整理桌面</button></div>' +
          '<div class="set-row"><span>首页时钟</span><button type="button" class="set-btn" id="set-clock">显示</button></div>' +
          '<div class="set-row"><span>桌面快捷方式</span><button type="button" class="set-btn" id="set-desk-reset">恢复默认</button></div>' +
          '<div class="set-row"><span>壁纸自动轮换</span><button type="button" class="set-btn" id="set-wall-rotate">开启</button></div>' +
          '<div class="set-row"><span>显示壁纸</span><button type="button" class="set-btn" id="set-wall-on">开启</button></div>' +
          '<div class="set-row"><span>视频壁纸声音</span><button type="button" class="set-btn" id="set-wall-sound">关闭</button></div>' +
          '<div class="set-row"><span>壁纸音量</span><div class="set-vol">' +
            '<input type="range" id="set-wall-vol" min="0" max="100" step="5" value="60" aria-label="壁纸音量" />' +
            '<b id="set-wall-vol-val">60</b></div></div>' +
          '<div class="set-group">特效</div>' +
          '<div class="set-row"><span>季节特效</span><div class="set-seg" id="set-season">' +
            '<button type="button" data-season="none">无</button>' +
            '<button type="button" data-season="sakura">樱花</button>' +
            '<button type="button" data-season="snow">雪</button>' +
          '</div></div>' +
          '<div class="set-row"><span>背景光晕与星点</span><button type="button" class="set-btn" id="set-fx-glow">开启</button></div>' +
          '<div class="set-row"><span>流星</span><button type="button" class="set-btn" id="set-fx-meteor">开启</button></div>' +
          '<div class="set-row"><span>开场动画</span><button type="button" class="set-btn" id="set-intro">下次完整播放</button></div>' +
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
        if (e.target.id === 'set-desk-arrange') {
          deskAutoArrange();
          panel.classList.remove('open');
          window.toast('桌面图标已自动排列');
          return;
        }
        if (e.target.id === 'set-intro') {
          try { localStorage.removeItem('essia-intro'); } catch (err) {}
          var ib = e.target;
          if (!ib._w) ib._w = ib.offsetWidth;
          ib.style.minWidth = ib._w + 'px';
          clearTimeout(ib._t);
          ib.classList.remove('done');
          void ib.offsetWidth;                 /* 重新触发动画 */
          ib.classList.add('done');
          ib.textContent = '已设置 ✓';
          ib._t = setTimeout(function () {
            ib.classList.remove('done');
            ib.textContent = '下次完整播放';
          }, 1500);
          return;
        }
        if (e.target.id === 'set-clock') {
          var off = document.documentElement.classList.toggle('clock-hidden');
          try { localStorage.setItem('essia-clock-hidden', off ? '1' : '0'); } catch (err) {}
          paintClockBtn();
          window.toast(off ? '首页时钟已隐藏' : '首页时钟已显示');
          return;
        }
        var sea = e.target.closest('[data-season]');
        if (sea) { saveSeason(sea.getAttribute('data-season')); return; }
        if (e.target.id === 'set-fx-glow') { toggleFx('glow'); return; }
        if (e.target.id === 'set-fx-meteor') { toggleFx('meteor'); return; }
        if (e.target.id === 'set-wall-on') {
          var wOn = !wallOn();
          try { localStorage.setItem(WALL_ON_KEY, wOn ? '1' : '0'); } catch (err) {}
          document.documentElement.classList.toggle('wall-off', !wOn);
          paintWall();
          window.toast(wOn ? '壁纸已显示' : '壁纸已隐藏');
          return;
        }
        if (e.target.id === 'set-wall-sound') {
          var wSnd = !wallSoundOn();
          try { localStorage.setItem(WALL_SOUND_KEY, wSnd ? '1' : '0'); } catch (err) {}
          var wv = document.querySelector('.wallpaper.on video');
          if (wv) {
            wv.muted = !wSnd;
            if (wSnd) wv.volume = wallVolume() / 100;
          }
          paintWall();
          window.toast(wSnd ? '视频壁纸会出声' : '视频壁纸已静音');
          return;
        }
        if (e.target.id === 'set-wall-rotate') {
          var rot = !rotateOn();
          try { localStorage.setItem(ROTATE_KEY, rot ? '1' : '0'); } catch (err) {}
          paintRotate();
          if (rot) {
            saveWallpaperPref({ mode: 'random' });
            startRotation(bgList);
          } else {
            stopRotation();
          }
          window.toast(rot ? '壁纸会自动轮换' : '壁纸停在当前这张');
          return;
        }
        if (e.target.id === 'set-desk-reset') {
          deskResetShortcuts();
          return;
        }
      });
      paintSetTheme();

      var volInput = panel.querySelector('#set-wall-vol');
      if (volInput) {
        volInput.addEventListener('input', function () {
          var v = parseInt(volInput.value, 10) || 0;
          try { localStorage.setItem(WALL_VOL_KEY, String(v)); } catch (err) {}
          var lab = document.getElementById('set-wall-vol-val');
          if (lab) lab.textContent = v;
          var vid = document.querySelector('.wallpaper.on video');
          if (vid) vid.volume = v / 100;
        });
      }
    }
    paintEngines();
    paintDeskMode();
    paintClockBtn();
    paintSeason();
    paintFx();
    paintRotate();
    paintWall();
    var statsEl = panel.querySelector('.set-stats');
    if (statsEl) statsEl.innerHTML = statsHtml();
    panel.classList.add('open');
  }

  /* ---------------- 站点看板（显示在设置面板里） ---------------- */
  function statsHtml() {
    var start = new Date('2026-12-09T00:00:00+08:00').getTime();
    var days = Math.max(1, Math.floor((Date.now() - start) / 86400000));
    var st = window.essiaPosts ? window.essiaPosts.stats() : { count: 0, chars: 0 };
    var words = st.chars
      ? (st.chars >= 1000 ? (st.chars / 1000).toFixed(1) + 'k' : String(st.chars))
      : '—';
    return '<b>' + st.count + '</b> 篇文章 · <b>' + words + '</b> 字 · 建站 <b>' + days + '</b> 天';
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
        var media = isVideoSrc(src)
          ? '<video src="' + src + '#t=0.1" muted preload="metadata" playsinline></video><i class="ph-tag">视频</i>'
          : '<img src="' + src + '" alt="" loading="lazy">';
        return '<button type="button" class="ph-item" data-gal-open="' + kind + '" data-index="' + i + '" aria-label="查看大图">' +
          media + '</button>';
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
      galWalls = api.all ? api.all() : api.list();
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
    var lbVideo = null;

    function listOf(k) { return k === 'wallpapers' ? galWalls : galPhotos; }

    function paint() {
      var list = listOf(kind);
      if (!list.length) return;
      index = (index % list.length + list.length) % list.length;
      var src = list[index];
      if (isVideoSrc(src)) {
        img.hidden = true;
        img.removeAttribute('src');
        if (!lbVideo) {
          lbVideo = document.createElement('video');
          lbVideo.className = 'lb-video';
          lbVideo.controls = true;
          lbVideo.loop = true;
          lbVideo.muted = true;
          lbVideo.playsInline = true;
          lbVideo.setAttribute('playsinline', '');
          img.parentNode.appendChild(lbVideo);
        }
        lbVideo.hidden = false;
        if (lbVideo.getAttribute('src') !== src) lbVideo.src = src;
        var pr = lbVideo.play();
        if (pr && pr.catch) pr.catch(function () {});
      } else {
        if (lbVideo) {
          lbVideo.hidden = true;
          try { lbVideo.pause(); } catch (e) {}
          lbVideo.removeAttribute('src');
        }
        img.hidden = false;
        img.src = src;
        img.alt = (kind === 'wallpapers' ? '壁纸 ' : '照片 ') + (index + 1);
      }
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

    /* 壁纸「查看全部」：弹出网格，一次看到所有壁纸，点哪张换哪张 */
    var wallAllEl = null;
    function wallpaperAllOpen() {
      if (!wallAllEl) {
        wallAllEl = document.createElement('div');
        wallAllEl.className = 'wall-all';
        wallAllEl.id = 'wall-all';
        document.body.appendChild(wallAllEl);
        wallAllEl.addEventListener('click', function (e) {
          var b = e.target.closest('.wall-all-item');
          if (b) {
            var src = b.getAttribute('data-src');
            wallAllEl.classList.remove('open');
            if (src && window.essiaWallpaper) {
              window.essiaWallpaper.set(src);
              window.toast('已设为壁纸');
            }
            return;
          }
          if (!e.target.closest('.wall-all-card')) wallAllEl.classList.remove('open');
        });
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') wallAllEl.classList.remove('open');
        });
      }
      wallAllEl.innerHTML = '<div class="wall-all-card" role="dialog" aria-label="所有壁纸">' +
        '<p class="wall-all-title">所有壁纸 <small>' + galWalls.length + '</small></p>' +
        '<div class="wall-all-grid">' +
        galWalls.map(function (src) {
          var media = isVideoSrc(src)
            ? '<video src="' + src + '#t=0.1" muted preload="metadata" playsinline></video><i class="ph-tag">视频</i>'
            : '<img src="' + src + '" alt="" loading="lazy">';
          return '<button type="button" class="wall-all-item" data-src="' + src + '" aria-label="设为壁纸">' + media + '</button>';
        }).join('') +
        '</div></div>';
      wallAllEl.classList.add('open');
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
        var galKind = openBtn.getAttribute('data-gal-open');
        var galIdx = +openBtn.getAttribute('data-index');
        // 壁纸：点缩略图直接切成这张，不打开灯箱；照片仍然打开大图
        if (galKind === 'wallpapers') {
          var wallSrc = galWalls[galIdx];
          if (wallSrc && window.essiaWallpaper) {
            window.essiaWallpaper.set(wallSrc);
            window.toast('已设为壁纸');
          }
          return;
        }
        open(galKind, galIdx);
        return;
      }
      if (t.closest('[data-lb-close]')) { close(); return; }
      if (t.closest('[data-lb-prev]')) { index--; paint(); return; }
      if (t.closest('[data-lb-next]')) { index++; paint(); return; }
      if (t.id === 'photos-more') { open('photos', 0); return; }
      if (t.id === 'wallpapers-more') { wallpaperAllOpen(); return; }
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
  var DESK_VERSION = 8;
  // 安卓式文件夹里的固定几项：站内页面走 hash，其余调函数
  var FOLDER_ITEMS = [
    { name: '文章', href: '#posts', icon: 'ic-tabler-book-outline' },
    { name: '工具', href: '#tools', icon: 'ic-tabler-tools-outline' },
    { name: '图集', href: '#photos', icon: 'ic-tabler-photo-outline' },
    { name: '时间线', href: '#timeline', icon: 'ic-tabler-clock-outline' },
    { name: '友链', href: '#friends', icon: 'ic-tabler-link-outline' },
    { name: '切换主题', action: 'theme', icon: 'ic-tabler-moon-outline' },
    { name: '设置', action: 'settings', icon: 'ic-tabler-settings-outline' }
  ];
  var DESK_DEFAULTS = [
    { id: 'folder-main', name: '常用', type: 'folder', items: FOLDER_ITEMS, icon: '' },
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

  /* ---------------- 桌面网格：图标一律落在格子里，不重叠、不出边界 ---------------- */
  var DESK_PITCH = { x: 112, y: 116, ox: 16, oy: 200 };
  function deskGrid() {
    var root = document.getElementById('desktop');
    var w = root ? root.clientWidth : 800;
    var h = root ? root.clientHeight : 600;
    var cols = Math.max(1, Math.floor((w - 24) / DESK_PITCH.x));
    var rows = Math.max(1, Math.floor((h - DESK_PITCH.oy - 8) / DESK_PITCH.y) + 1);
    return { cols: cols, rows: rows };
  }
  function deskSizeMax() { return window.innerWidth <= 760 ? 52 : 112; }

  function deskSlotOf(it) {
    var g = deskGrid();
    var c = Math.round(((it.x || DESK_PITCH.ox) - DESK_PITCH.ox) / DESK_PITCH.x);
    var r = Math.round(((it.y || DESK_PITCH.oy) - DESK_PITCH.oy) / DESK_PITCH.y);
    return {
      c: Math.max(0, Math.min(g.cols - 1, c)),
      r: Math.max(0, Math.min(g.rows - 1, r))
    };
  }
  function deskPosOf(slot) {
    return {
      x: DESK_PITCH.ox + slot.c * DESK_PITCH.x,
      y: DESK_PITCH.oy + slot.r * DESK_PITCH.y
    };
  }
  /* 目标格被占时按曼哈顿距离找最近的空格 */
  function deskFreeSlot(wantC, wantR, exceptId) {
    var g = deskGrid();
    var used = {};
    (deskState ? deskState.items : []).forEach(function (it) {
      if (it.id === exceptId) return;
      var s = deskSlotOf(it);
      used[s.c + ':' + s.r] = 1;
    });
    if (!used[wantC + ':' + wantR]) return { c: wantC, r: wantR };
    var best = null, bestD = Infinity;
    for (var r = 0; r < g.rows; r++) {
      for (var c = 0; c < g.cols; c++) {
        if (used[c + ':' + r]) continue;
        var dd = Math.abs(c - wantC) + Math.abs(r - wantR);
        if (dd < bestD) { bestD = dd; best = { c: c, r: r }; }
      }
    }
    return best || { c: wantC, r: wantR };
  }

  function deskRepack(items) {
    var g = deskGrid();
    return items.map(function (it, i) {
      it.x = DESK_PITCH.ox + (i % g.cols) * DESK_PITCH.x;
      it.y = DESK_PITCH.oy + Math.floor(i / g.cols) * DESK_PITCH.y;
      return it;
    });
  }

  // 网格吸附：落到最近的格子，不排序、不打乱别的图标
  function deskSnapVal(v, base, pitch) {
    return base + Math.round((v - base) / pitch) * pitch;
  }
  function deskSnapAll() {
    if (!deskState) return;
    var g = deskGrid();
    var used = {};
    deskState.items.forEach(function (it) {
      var s = deskSlotOf(it);
      if (used[s.c + ':' + s.r]) {
        // 撞格了就找第一个空格，保证切换模式后也不会叠在一起
        var got = null;
        for (var r = 0; r < g.rows && !got; r++) {
          for (var c = 0; c < g.cols; c++) {
            if (!used[c + ':' + r]) { got = { c: c, r: r }; break; }
          }
        }
        if (got) s = got;
      }
      used[s.c + ':' + s.r] = 1;
      var p = deskPosOf(s);
      it.x = p.x;
      it.y = p.y;
    });
  }

  /* 自动排列：按当前视觉顺序（先上后下、先左后右）重排成居中的网格 */
  function deskAutoArrange() {
    if (!deskState) return;
    var g = deskGrid();
    var items = deskState.items.slice();
    items.sort(function (a, b) {
      var sa = deskSlotOf(a), sb = deskSlotOf(b);
      if (sa.r !== sb.r) return sa.r - sb.r;
      return sa.c - sb.c;
    });

    var n = items.length;
    var idx = 0;
    var r = 0;
    while (idx < n && r < g.rows) {
      var per = Math.min(g.cols, n - idx);
      var startC = Math.max(0, Math.floor((g.cols - per) / 2));
      for (var k = 0; k < per; k++) {
        var p = deskPosOf({ c: startC + k, r: r });
        items[idx].x = p.x;
        items[idx].y = p.y;
        idx++;
      }
      r++;
    }

    deskState.items = items;
    deskSave(deskState);
    deskRender();
  }

  function deskDefaults() {
    var root = document.getElementById('desktop');
    var w = root ? root.clientWidth : 0;
    if (!w) w = 800;
    var g = deskGrid();
    var n = DESK_DEFAULTS.length;
    var startCol = Math.max(0, Math.floor((g.cols - n) / 2));
    // 默认放「常用文件夹 + bilibili」，按网格居中摆第一行
    var items = DESK_DEFAULTS.map(function (d, i) {
      var p = deskPosOf({ c: Math.min(g.cols - 1, startCol + i), r: 0 });
      return {
        id: d.id, name: d.name, href: d.href || '', icon: d.icon || '',
        type: d.type || 'link', items: d.items || null,
        x: p.x,
        y: p.y,
        size: 64
      };
    });
    return { version: DESK_VERSION, items: items, layoutWidth: w };
  }
  // 找第一个空着的网格位，新图标不会叠在别人身上
  function deskNextSlot() {
    var g = deskGrid();
    var used = {};
    (deskState ? deskState.items : []).forEach(function (it) {
      var s = deskSlotOf(it);
      used[s.c + ':' + s.r] = 1;
    });
    for (var r = 0; r < g.rows; r++) {
      for (var c = 0; c < g.cols; c++) {
        if (!used[c + ':' + r]) return deskPosOf({ c: c, r: r });
      }
    }
    return deskPosOf({ c: 0, r: 0 });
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
    var usedSlots = {};
    deskState.items.forEach(function (it) {
      // 渲染前按网格归位；历史数据跑偏、或两个图标撞在同一格时自动挪到最近的空格
      var slot = deskSlotOf(it);
      if (usedSlots[slot.c + ':' + slot.r]) {
        var gg = deskGrid();
        var got = null;
        for (var rr = 0; rr < gg.rows && !got; rr++) {
          for (var cc = 0; cc < gg.cols; cc++) {
            if (!usedSlots[cc + ':' + rr]) { got = { c: cc, r: rr }; break; }
          }
        }
        if (got) slot = got;
      }
      usedSlots[slot.c + ':' + slot.r] = 1;
      var p = deskPosOf(slot);
      it.x = p.x;
      it.y = p.y;
      var a = document.createElement('a');
      var isFolder = it.type === 'folder';
      a.className = 'desk-item' + (isFolder ? ' is-folder' : '');
      if (isFolder) {
        a.setAttribute('role', 'button');
        a.tabIndex = 0;
        a.dataset.folder = '1';
      } else {
        a.href = it.href;
      }
      a.draggable = false;
      a.addEventListener('dragstart', function (e) { e.preventDefault(); });
      a.dataset.id = it.id;
      // 手机端图标比桌面端小一号，数据里的 size 不动，只在渲染时压一下
      var sz = Math.min(it.size || 64, deskSizeMax());
      a.style.width = (sz + 30) + 'px';
      a.style.left = p.x + 'px';
      a.style.top = p.y + 'px';

      var icon = document.createElement('span');
      icon.className = 'desk-icon' + (isFolder ? ' is-folder' : '');
      icon.style.width = sz + 'px';
      icon.style.height = sz + 'px';
      if (isFolder) {
        icon.innerHTML = (it.items || []).slice(0, 4).map(function (f) {
          return '<i class="mini"><svg class="icon"><use href="' + BASE + 'icons.svg#' + f.icon + '"></use></svg></i>';
        }).join('');
      } else if (it.img) {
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
      if (isFolder) {
        a.addEventListener('click', function (e) {
          e.preventDefault();
          folderOpen(it);
        });
        a.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); folderOpen(it); }
        });
      }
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

  /* ---------------- 桌面文件夹：点开弹出里面的快捷方式（安卓式） ---------------- */
  var folderEl = null;
  function folderClose() {
    if (folderEl) folderEl.classList.remove('open');
  }
  function folderOpen(item) {
    if (!folderEl) {
      folderEl = document.createElement('div');
      folderEl.className = 'folder-pop';
      folderEl.id = 'folder-pop';
      document.body.appendChild(folderEl);
      folderEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-folder-item]');
        if (b) {
          var href = b.getAttribute('data-href');
          var act = b.getAttribute('data-act');
          folderClose();
          if (href) { location.hash = href; return; }
          if (act === 'theme') { switchTheme(); return; }
          if (act === 'settings') { openSettings(); return; }
          return;
        }
        if (!e.target.closest('.folder-card')) folderClose();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') folderClose();
      });
    }
    folderEl.innerHTML = '<div class="folder-card" role="dialog" aria-label="' + item.name + '">' +
      '<p class="folder-title">' + item.name + '</p>' +
      '<div class="folder-grid">' +
      (item.items || []).map(function (f) {
        return '<button type="button" class="folder-item" data-folder-item data-href="' + (f.href || '') + '" data-act="' + (f.action || '') + '">' +
          '<span class="folder-ico"><svg class="icon"><use href="' + BASE + 'icons.svg#' + f.icon + '"></use></svg></span>' +
          '<span class="folder-name">' + f.name + '</span></button>';
      }).join('') +
      '</div></div>';
    folderEl.classList.add('open');
  }

  function deskOpenCtx(item, x, y) {
    var ctx = document.getElementById('ctx');
    if (!ctx) return;
    deskCtxId = item.dataset.id;
    // 文件夹没有链接可编辑，右键菜单里只留放大 / 缩小 / 删除
    var edit = ctx.querySelector('[data-ctx="edit"]');
    if (edit) edit.hidden = item.dataset.folder === '1';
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

  /* 首页双击空白也能开搜索（桌面 + 手机都走这条） */
  document.addEventListener('dblclick', function (e) {
    if (document.body.classList.contains('viewing')) return;
    // 刚点空白关掉搜索的那一下不算双击，否则关掉又立刻被打开
    if (Date.now() - searchClosedAt < 450) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('.desk-item, #desk-search, .desk-search, input, textarea, button, a')) return;
    deskOpenSearch();
  });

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
  var searchClosedAt = 0;
  function deskCloseSearch() {
    var panel = document.getElementById('desk-search');
    if (panel) {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('desk-searching');
    // 记一下关闭时刻：这一次点击不能算进「双击打开」里
    searchClosedAt = Date.now();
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

    var list = deskPages().concat(postIndex().map(function (p) {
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
      html += '<div id="ds-suggest"></div>';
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
    if (ql) dsScheduleSuggest(q); else dsClearSuggest();
  }

  /* ---------------- 相关搜索：百度建议（JSONP，零依赖） ---------------- */
  var dsSuggestSeq = 0;
  var dsSuggestTimer = null;

  function dsFetchSuggest(q, done) {
    var cb = 'dsSuggestCb' + Date.now() + '_' + (dsSuggestSeq);
    var s = document.createElement('script');
    var timer = setTimeout(function () { cleanup(); done([]); }, 2500);
    function cleanup() {
      clearTimeout(timer);
      try { delete window[cb]; } catch (e) { window[cb] = undefined; }
      if (s.parentNode) s.parentNode.removeChild(s);
    }
    window[cb] = function (data) {
      cleanup();
      done((data && data.s) || []);
    };
    s.onerror = function () { cleanup(); done([]); };
    s.src = 'https://suggestion.baidu.com/su?wd=' + encodeURIComponent(q) + '&cb=' + cb;
    document.head.appendChild(s);
  }

  function dsPaintSuggest(q, words) {
    var box = document.getElementById('ds-suggest');
    if (!box) return;
    var input = document.getElementById('ds-input');
    if (!input || input.value.trim() !== q) return;
    var list = (words || []).filter(function (w) {
      return w && w.toLowerCase() !== q.toLowerCase();
    }).slice(0, 10);
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="ds-sec"><div class="ds-sec-head"><span>相关搜索</span></div>' +
      '<div class="ds-related">' +
      list.map(function (w) {
        return '<button type="button" class="ds-rel" data-ds-q="' + dsEsc(w) + '">' + dsEsc(w) + '</button>';
      }).join('') + '</div></div>';
  }

  function dsScheduleSuggest(q) {
    var seq = ++dsSuggestSeq;
    clearTimeout(dsSuggestTimer);
    dsSuggestTimer = setTimeout(function () {
      if (seq !== dsSuggestSeq) return;
      dsFetchSuggest(q, function (words) {
        if (seq !== dsSuggestSeq) return;
        dsPaintSuggest(q, words);
      });
    }, 220);
  }

  function dsClearSuggest() {
    dsSuggestSeq++;
    clearTimeout(dsSuggestTimer);
    var box = document.getElementById('ds-suggest');
    if (box) box.innerHTML = '';
  }

  function deskBind(root) {
    if (root.dataset.bound) return;
    root.dataset.bound = '1';

    var drag = null;
    var suppressClick = false;
    var suppressTimer = 0;
    // 拖完的那次点击要吞掉：click 里消费后复位，另外给个超时兜底（松手在页面外时不会有 click）
    function markSuppress() {
      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(function () { suppressClick = false; }, 400);
    }

    root.addEventListener('pointerdown', function (e) {
      var item = e.target.closest ? e.target.closest('.desk-item') : null;
      if (!item || e.button !== 0) return;
      var r = root.getBoundingClientRect();
      var ir = item.getBoundingClientRect();
      drag = {
        el: item, id: item.dataset.id, rootRect: r,
        pointerId: e.pointerId,
        ox: e.clientX - ir.left, oy: e.clientY - ir.top,
        sx: e.clientX, sy: e.clientY, moved: false
      };
      // 这里先不捕获指针：一旦捕获，click 会派发到容器而不是图标本身，文件夹就点不开了。
      // 等真的拖起来（超过阈值）再捕获，见下面 pointermove。
    });

    function endDrag() {
      if (!drag) return;
      drag.el.classList.remove('dragging');
      drag = null;
    }
    // 指针被系统打断 / 捕获意外丢失：收尾，并挡住紧随其后的那次点击
    function abortDrag() {
      if (!drag) return;
      if (drag.moved) {
        markSuppress();
      }
      endDrag();
    }
    root.addEventListener('pointercancel', abortDrag);
    root.addEventListener('lostpointercapture', abortDrag);

    root.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 5) return;
      if (!drag.moved) {
        // 真正开始拖了才捕获指针：拖出页面也收得到 pointerup，同时不影响普通点击
        try { root.setPointerCapture(drag.pointerId); } catch (err) {}
      }
      drag.moved = true;
      drag.el.classList.add('dragging');
      var grid = deskGrid();
      var edgeX = DESK_PITCH.ox + (grid.cols - 1) * DESK_PITCH.x;
      var edgeY = DESK_PITCH.oy + (grid.rows - 1) * DESK_PITCH.y;
      var x = Math.max(DESK_PITCH.ox, Math.min(edgeX, e.clientX - drag.rootRect.left - drag.ox));
      var y = Math.max(DESK_PITCH.oy, Math.min(edgeY, e.clientY - drag.rootRect.top - drag.oy));
      drag.el.style.left = x + 'px';
      drag.el.style.top = y + 'px';
      drag.nx = x;
      drag.ny = y;
    });

    root.addEventListener('pointerup', function (e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      try { root.releasePointerCapture(e.pointerId); } catch (err) {}
      d.el.classList.remove('dragging');
      if (!d.moved) return;
      markSuppress();
      var it = deskItemById(d.id);
      if (!it) return;
      // 松手落位：两种模式都不允许和别的图标占同一格，也不会跑出网格
      var grid = deskGrid();
      var wantC = Math.max(0, Math.min(grid.cols - 1, Math.round((d.nx - DESK_PITCH.ox) / DESK_PITCH.x)));
      var wantR = Math.max(0, Math.min(grid.rows - 1, Math.round((d.ny - DESK_PITCH.oy) / DESK_PITCH.y)));
      if (deskMode() === 'free') {
        var clash = deskState.items.some(function (o) {
          if (o.id === it.id) return false;
          var s = deskSlotOf(o);
          return s.c === wantC && s.r === wantR;
        });
        if (clash) {
          // 自由模式压到别人身上就弹回原位
          d.el.style.left = (it.x || DESK_PITCH.ox) + 'px';
          d.el.style.top = (it.y || DESK_PITCH.oy) + 'px';
          return;
        }
        it.x = Math.max(DESK_PITCH.ox, Math.min(DESK_PITCH.ox + (grid.cols - 1) * DESK_PITCH.x, d.nx));
        it.y = Math.max(DESK_PITCH.oy, Math.min(DESK_PITCH.oy + (grid.rows - 1) * DESK_PITCH.y, d.ny));
        deskSave(deskState);
        return;
      }
      var slot = deskFreeSlot(wantC, wantR, it.id);
      var pos = deskPosOf(slot);
      it.x = pos.x;
      it.y = pos.y;
      d.el.style.left = pos.x + 'px';
      d.el.style.top = pos.y + 'px';
      deskSave(deskState);
    });

    root.addEventListener('click', function (e) {
      if (suppressClick) {
        suppressClick = false;
        clearTimeout(suppressTimer);
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    // 右键空白唤出搜索：绑在 document 上，隐藏桌面图标后（.desktop 已经不在了）也照样能开
    if (!window.__ctxBound) {
      window.__ctxBound = true;
      document.addEventListener('contextmenu', function (e) {
        if (document.body.classList.contains('viewing')) return;
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('input, textarea, [contenteditable], #desk-search, .desk-search, a, button')) return;
        e.preventDefault();
        var item = t.closest('.desk-item');
        if (item) deskOpenCtx(item, e.clientX, e.clientY);
        else { deskCloseCtx(); deskOpenSearch(); }
      });
    }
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
      setTimeout(spawn, 7000 + Math.random() * 11000);
      if (document.documentElement.classList.contains('fx-no-meteor')) return;
      var m = document.createElement('i');
      m.className = 'meteor';
      m.style.left = (55 + Math.random() * 45) + 'vw';
      m.style.top = (Math.random() * 35) + 'vh';
      document.body.appendChild(m);
      setTimeout(function () { m.remove(); }, 1600);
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

  /* 给 js/posts.js 用：动态文章渲染完要再算一次目录、标题动画和卡片入场 */
  window.essiaToc = initToc;
  window.essiaPlayTitle = playTitle;
  window.essiaStagger = staggerCards;

  (function viewRouter() {
    function currentName() {
      var h = location.hash.replace(/^#\/?/, '');
      return h || 'home';
    }
    function activate(n) {
      deskAddClose();
      // 文章视图由 js/posts.js 在运行时创建（#post-*）；列表页也在那里渲染
      if (window.essiaPosts) window.essiaPosts.onView(n);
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
  seasonRender();

  // giscus 主题初始同步（iframe 异步加载后）
  window.addEventListener('load', function () {
    setTimeout(function () { syncGiscus(root.getAttribute('data-theme') || 'light'); }, 1200);
  });
})();
