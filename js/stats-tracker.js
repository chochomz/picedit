/* PicBox Detailed Stats Tracker + Owner Separator (v2.9.1) */
(function () {
  var CACHE_KEY = 'picbox_logos_cache';
  var URL_KEY = 'picbox_stats_url';
  var SEEN_KEY = 'picbox_seen_before';
  var META_SENT_KEY = 'picbox_meta_sent_v2';
  var OWNER_MODE_KEY = 'picbox_owner_mode'; /* 'separate' | 'exclude' | 'normal' */
  var STATS_RE = /^https:\/\/script\.google\.com\/(?:macros\/s\/|a\/(?:macros\/)?[A-Za-z0-9.-]+\/(?:macros\/)?s\/)[A-Za-z0-9_-]+\/exec(?:[?#][^\s]*)?$/;
  var WRITE_ACTION_RE = /[?&]action=(?:hit|meta|feat)(?:&|$)/;

  var statsUrl = '';
  var urlPromise = null;
  var sentTools = {};
  var rawFetch = window.fetch ? window.fetch.bind(window) : null;

  function getOwnerMode() {
    try {
      var m = localStorage.getItem(OWNER_MODE_KEY);
      if (m === 'separate' || m === 'exclude' || m === 'normal') return m;
    } catch (_) {}
    return 'normal';
  }

  function rewriteStatsUrl(urlStr) {
    if (typeof urlStr !== 'string' || !STATS_RE.test(urlStr) || !WRITE_ACTION_RE.test(urlStr)) {
      return { skip: false, url: urlStr };
    }
    var mode = getOwnerMode();
    if (mode === 'exclude') return { skip: true, url: urlStr };
    if (mode === 'separate' && !/[?&]owner=/.test(urlStr)) {
      return { skip: false, url: urlStr + (urlStr.indexOf('?') >= 0 ? '&' : '?') + 'owner=1' };
    }
    return { skip: false, url: urlStr };
  }

  /* app.js에서 보내는 기본 hit 요청도 내 기기면 자동으로 owner=1 분리 또는 제외 */
  if (rawFetch) {
    window.fetch = function (input, init) {
      try {
        var u = (typeof input === 'string') ? input : (input && input.url ? input.url : '');
        var rw = rewriteStatsUrl(u);
        if (rw.skip) {
          return Promise.resolve(new Response('', { status: 200 }));
        }
        if (rw.url !== u) {
          input = (typeof input === 'string') ? rw.url : new Request(rw.url, input);
        }
      } catch (_) {}
      return rawFetch(input, init);
    };
  }
  if (navigator.sendBeacon) {
    var rawBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      try {
        var rw = rewriteStatsUrl(String(url || ''));
        if (rw.skip) return true;
        url = rw.url;
      } catch (_) {}
      return rawBeacon(url, data);
    };
  }

  function cleanUrl(u) {
    var s = String(u || '').trim();
    return STATS_RE.test(s) ? s.split(/[?#]/)[0] : '';
  }

  function resolveStatsUrl() {
    if (statsUrl) return Promise.resolve(statsUrl);
    if (urlPromise) return urlPromise;
    try {
      var u0 = cleanUrl(localStorage.getItem(URL_KEY));
      if (u0) { statsUrl = u0; return Promise.resolve(u0); }
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      var u1 = cleanUrl(c && c.statsUrl);
      if (u1) { statsUrl = u1; return Promise.resolve(u1); }
    } catch (_) {}

    urlPromise = (rawFetch || fetch)('./data/logos_data.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        statsUrl = cleanUrl(j && j.statsUrl);
        return statsUrl;
      })
      .catch(function () { return ''; });
    return urlPromise;
  }

  function send(action, params) {
    var mode = getOwnerMode();
    if (mode === 'exclude' || !rawFetch) return;
    resolveStatsUrl().then(function (base) {
      if (!base) return;
      var q = ['action=' + encodeURIComponent(action)];
      if (mode === 'separate') q.push('owner=1');
      Object.keys(params || {}).forEach(function (k) {
        if (params[k]) q.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
      });
      q.push('t=' + Date.now());
      try {
        rawFetch(base + '?' + q.join('&'), {
          method: 'GET',
          mode: 'no-cors',
          credentials: 'omit',
          redirect: 'follow',
          cache: 'no-store',
          keepalive: true
        }).catch(function () {});
      } catch (_) {}
    });
  }

  function detectMeta() {
    var ua = navigator.userAgent || '';
    var isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    var dev = (/iPhone|iPad|iPod/i.test(ua) || isIpadOs) ? 'ios'
      : (/Android/i.test(ua) ? 'android'
      : (/Windows|Macintosh|Linux|CrOS/i.test(ua) ? 'pc' : 'other'));

    var isPwa = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || window.navigator.standalone === true;

    var env = isPwa ? 'pwa'
      : (/KAKAOTALK/i.test(ua) ? 'kakao'
      : (/NAVER/i.test(ua) ? 'naver'
      : (/SamsungBrowser/i.test(ua) ? 'samsung'
      : ((/Chrome|CriOS/i.test(ua) && !/Edg|OPR/i.test(ua)) ? 'chrome'
      : ((/Safari/i.test(ua) && !/Chrome|CriOS|FxiOS/i.test(ua)) ? 'safari' : 'other')))));

    var rf = document.referrer || '';
    var ref = 'direct';
    if (isPwa) ref = 'pwa';
    else if (/KAKAOTALK/i.test(ua) || /kakao\./i.test(rf)) ref = 'kakao';
    else if (!rf) ref = 'direct';
    else if (rf.indexOf(location.origin) === 0) ref = 'internal';
    else if (/google\.|naver\.|daum\.|bing\.|yahoo\./i.test(rf)) ref = 'search';
    else ref = 'external';

    var w = Math.min(window.innerWidth || 0, screen.width || window.innerWidth || 0) || window.innerWidth || 1024;
    var scr = w <= 390 ? 'sm' : (w <= 767 ? 'md' : (w <= 1023 ? 'tb' : 'pc'));

    var ret = 'new';
    try {
      if (localStorage.getItem(SEEN_KEY) === '1') ret = 'return';
      else localStorage.setItem(SEEN_KEY, '1');
    } catch (_) {}

    return { dev: dev, env: env, ref: ref, scr: scr, ret: ret };
  }

  function getActiveMode() {
    var el = document.querySelector('#modeBar .mode-chip.active');
    return (el && el.getAttribute('data-mode')) || 'portrait';
  }

  function getActiveFmt() {
    var el = document.querySelector('#fmtGroup .dd-opt-item.active');
    return (el && el.getAttribute('data-fmt')) || 'jpg';
  }

  function isZipMode() {
    var tabBatch = document.getElementById('pvTabBatch');
    var btnZip = document.getElementById('btnBatchZip');
    return !!(tabBatch && tabBatch.classList.contains('active') && btnZip && btnZip.classList.contains('active'));
  }

  function trackOnce(cat, key) {
    var id = cat + ':' + key;
    if (sentTools[id]) return;
    sentTools[id] = true;
    var p = {};
    p[cat] = key;
    send('feat', p);
  }

  function init() {
    var already = false;
    try { already = sessionStorage.getItem(META_SENT_KEY) === '1'; } catch (_) {}
    if (!already) {
      try { sessionStorage.setItem(META_SENT_KEY, '1'); } catch (_) {}
      send('meta', detectMeta());
    }

    var btnMain = document.getElementById('btnMainSave');
    if (btnMain) btnMain.addEventListener('click', function () {
      if (btnMain.disabled) return;
      var z = isZipMode();
      send('feat', { mode: getActiveMode(), fmt: z ? 'zip' : getActiveFmt(), act: z ? 'zip' : 'save' });
    });

    var btnKakao = document.getElementById('btnKakaoShare');
    if (btnKakao) btnKakao.addEventListener('click', function () {
      if (btnKakao.disabled) return;
      send('feat', { mode: getActiveMode(), fmt: getActiveFmt(), act: 'kakao' });
    });

    var btnPdf = document.getElementById('btnFileZip');
    if (btnPdf) btnPdf.addEventListener('click', function () {
      if (btnPdf.disabled) return;
      send('feat', { mode: getActiveMode(), fmt: 'pdf', act: 'pdf' });
    });

    var quickMap = { btnInstall: 'install', btnLinkShare: 'share', btnSkin: 'skin', btnHelp: 'help' };
    Object.keys(quickMap).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { trackOnce('quick', quickMap[id]); });
    });

    var fileIn = document.getElementById('fileInput');
    if (fileIn) fileIn.addEventListener('change', function () {
      if (fileIn.files && fileIn.files.length) trackOnce('tool', 'upload');
    });

    var acc3 = document.querySelector('.acc-head[data-acc="3"]');
    if (acc3) acc3.addEventListener('click', function () { trackOnce('tool', 'crop'); });

    var shapeGrid = document.getElementById('ovShapeGrid');
    if (shapeGrid) shapeGrid.addEventListener('click', function (e) {
      if (e.target && e.target.closest('.ov-shape-btn')) trackOnce('tool', 'shape');
    });

    var btnText = document.getElementById('btnOvAddText');
    if (btnText) btnText.addEventListener('click', function () { trackOnce('tool', 'text'); });

    var btnMask = document.getElementById('btnOvMaskToggle');
    if (btnMask) btnMask.addEventListener('click', function () { trackOnce('tool', 'mask'); });

    var proGrid = document.getElementById('proToolGrid');
    if (proGrid) proGrid.addEventListener('click', function () { trackOnce('tool', 'studio'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();