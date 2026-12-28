(function () {
  const SHARE_CONFIG = {
    KAKAO_JS_KEY: "2d7d28c22961a71699db81f0685d2013",
    TITLE: "PicBox",
    DESCRIPTION: "사진편집, 이제 쉽고 편리하게! 찍고, 꾸미고 저장하는 재미!",
    IMAGE_FILE: 'kpicbox_logo.png'
  };

  const ALLOWED_HOSTS = new Set(['chochomz.github.io', 'localhost', '127.0.0.1']);
  const ENTRY_KEY = 'picbox_entry_ok';
  const _LOCK_KEY = 'picbox_gate_lock';
  const _FAIL_KEY = 'picbox_gate_fail';
  const LOCK_MS = 30000;
  const _m8 = 0x6d, _m16 = 0x55aa;
  const _k = [0x37, 0xce, 0x51, 0xaa];
  const _p = [0x6a3f, 0x650f, 0xd4bc, 0xd182, 0xb792];
  const _d = [0x6378, 0x1ca5, 0x515f, 0x23ae];
  let _ok = false, _blocked = false, _deferredPrompt = null;
  let _failCount = 0, _lockUntil = 0, _kakaoReady = null;

  function readLockUntil() {
    let v = 0;
    try { v = Math.max(v, Number(sessionStorage.getItem(_LOCK_KEY)) || 0); } catch (_) {}
    try { v = Math.max(v, Number(localStorage.getItem(_LOCK_KEY)) || 0); } catch (_) {}
    return v;
  }
  function writeLockUntil(ts) {
    _lockUntil = ts;
    try { if (ts > 0) sessionStorage.setItem(_LOCK_KEY, String(ts)); else sessionStorage.removeItem(_LOCK_KEY); } catch (_) {}
    try { if (ts > 0) localStorage.setItem(_LOCK_KEY, String(ts)); else localStorage.removeItem(_LOCK_KEY); } catch (_) {}
  }
  function readFailCount() { try { return Math.max(0, Number(sessionStorage.getItem(_FAIL_KEY)) || 0); } catch (_) { return 0; } }
  function writeFailCount(n) { _failCount = Math.max(0, n | 0); try { if (_failCount > 0) sessionStorage.setItem(_FAIL_KEY, String(_failCount)); else sessionStorage.removeItem(_FAIL_KEY); } catch (_) {} }
  _lockUntil = readLockUntil();
  _failCount = readFailCount();

  function _chk(s) {
    if (typeof s !== 'string' || s.length !== 4) return false;
    const t = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) t[i] = (((s.charCodeAt(i) ^ (_k[i] ^ _m8)) * 0x83) + 0x11) & 0xffff;
    return (((t[0] ^ t[2]) & 0xffff) ^ _m16) === _p[0] &&
           (((t[1] ^ t[3]) & 0xffff) ^ _m16) === _p[1] &&
           (((t[0] + t[1]) & 0xffff) ^ _m16) === _p[2] &&
           (((t[2] + t[3]) & 0xffff) ^ _m16) === _p[3] &&
           ((((t[0] + t[3]) ^ (t[1] + t[2])) & 0xffff) ^ _m16) === _p[4];
  }
  function _chkAt(idx, ch) {
    if (idx < 0 || idx > 3 || typeof ch !== 'string' || ch.length !== 1) return false;
    const v = (((ch.charCodeAt(0) ^ (_k[idx] ^ _m8)) * 0x83) + 0x11) & 0xffff;
    return ((v ^ ((_m16 + idx * 0x137) & 0xffff)) & 0xffff) === _d[idx];
  }

  function showToast(msg) {
    const el = document.getElementById('topToast');
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2500);
  }

  function cleanEntryQueries() {
    try {
      const u = new URL(location.href);
      let changed = false;
      ['_r', 'open', 'src'].forEach((k) => { if (u.searchParams.has(k)) { u.searchParams.delete(k); changed = true; } });
      if (changed) history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (_) {}
  }

  function showBlockScreen(title, desc) {
    _blocked = true; _ok = false;
    if (document.body) document.body.classList.add('access-blocked');
    const ws = document.getElementById('workspace');
    if (ws) { ws.classList.add('locked'); ws.setAttribute('inert', ''); }
    const ls = document.getElementById('loginStage');
    if (ls) ls.classList.add('hidden');
    let box = document.getElementById('securityBlock');
    if (!box && document.body) {
      box = document.createElement('div'); box.id = 'securityBlock'; box.className = 'sec-block-overlay'; box.setAttribute('role', 'alert');
      const card = document.createElement('div'); card.className = 'sec-block-card';
      const h = document.createElement('h2'); h.id = 'secBlockTitle'; h.className = 'sec-block-title';
      const p = document.createElement('p'); p.id = 'secBlockDesc'; p.className = 'sec-block-desc';
      card.append(h, p); box.appendChild(card); document.body.appendChild(box);
    }
    const tEl = document.getElementById('secBlockTitle'), dEl = document.getElementById('secBlockDesc');
    if (tEl) tEl.textContent = title || '접근이 제한되었습니다';
    if (dEl) dEl.textContent = desc || '공유 링크 또는 홈 화면 아이콘을 통해 접속해 주세요.';
    if (box) box.classList.remove('hidden');
  }

  function enforceEntryGuard() {
    if (window.top !== window.self) { showBlockScreen('외부 삽입 접근 차단', '프레임(iframe) 내부에서는 실행할 수 없습니다.'); return false; }
    const host = (location.hostname || '').toLowerCase(), isLocal = host === 'localhost' || host === '127.0.0.1';
    if (location.protocol.startsWith('http') && !ALLOWED_HOSTS.has(host)) { showBlockScreen('허용되지 않은 도메인', '공식 서비스 경로에서만 실행할 수 있습니다.'); return false; }
    let qOpen = '', qReload = false;
    try { const sp = new URL(location.href).searchParams; qOpen = sp.get('open') || ''; qReload = sp.has('_r'); } catch (_) {}
    const isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    const hasReferrer = !!(document.referrer && document.referrer.trim().length > 0);
    let hasSession = false; try { hasSession = sessionStorage.getItem(ENTRY_KEY) === '1'; } catch (_) {}
    let hasReloadTok = false;
    try { const rt = sessionStorage.getItem('picbox_reload_tok') || ''; if (qReload && rt && rt === (new URL(location.href).searchParams.get('_r') || '')) { hasReloadTok = true; sessionStorage.removeItem('picbox_reload_tok'); } } catch (_) {}
    if (!(isLocal || isStandalone || hasReferrer || hasSession || qOpen === 'app' || qOpen === 'pb' || hasReloadTok)) {
      showBlockScreen('직접 주소 접근 차단', '브라우저 주소창 직접 입력은 제한됩니다.\n카카오톡 공유 링크 또는 홈 화면 아이콘으로 접속해 주세요.');
      return false;
    }
    try { sessionStorage.setItem(ENTRY_KEY, '1'); } catch (_) {}
    if (/KAKAOTALK/i.test(navigator.userAgent || '') && location.protocol === 'https:' && ALLOWED_HOSTS.has(host)) {
      let stayInKt = false;
      try { stayInKt = sessionStorage.getItem('picbox_kt_stay') === '1'; } catch (_) {}
      if (!stayInKt) {
        const extU = new URL(location.href.split('#')[0]);
        extU.searchParams.delete('_r'); extU.searchParams.set('open', 'pb');
        const ktUrl = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(extU.toString());
        try { location.href = ktUrl; } catch (_) {}
        if (/android/i.test(navigator.userAgent || '')) {
          setTimeout(() => { try { if (!document.hidden) location.href = 'kakaotalk://inappbrowser/close'; } catch (_) {} }, 550);
        }
        setTimeout(() => {
          if (document.hidden || document.getElementById('kakaoExtOverlay')) return;
          const ov = document.createElement('div'); ov.id = 'kakaoExtOverlay'; ov.className = 'modal-backdrop kt-ext-backdrop'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
          const card = document.createElement('div'); card.className = 'modal-card mail-modal-card kt-ext-card';
          const h = document.createElement('h3'); h.className = 'modal-title'; h.textContent = '외부 브라우저로 열기';
          const p = document.createElement('p'); p.className = 'modal-desc mail-modal-desc'; p.textContent = '크롬·사파리·엣지 등 외부 브라우저로 열면 사진 저장과 편집이 더욱 쾌적합니다.';
          const acts = document.createElement('div'); acts.className = 'mail-modal-actions';
          const bStay = document.createElement('button'); bStay.type = 'button'; bStay.className = 'mail-btn-cancel'; bStay.textContent = '여기서 계속';
          bStay.onclick = () => { try { sessionStorage.setItem('picbox_kt_stay', '1'); } catch (_) {} ov.remove(); };
          const bGo = document.createElement('a'); bGo.className = 'primary-btn mail-btn-send'; bGo.href = ktUrl; bGo.textContent = '🌐 외부 브라우저 열기';
          acts.append(bStay, bGo); card.append(h, p, acts); ov.appendChild(card); document.body.appendChild(ov);
        }, 700);
      }
    }
    cleanEntryQueries(); return true;
  }

  function isEditableTarget(el) { return !!(el && el.closest && el.closest('#ovRichEditor, input, textarea, select, [contenteditable="true"]')); }

  function initSecurityGuard() {
    document.addEventListener('contextmenu', (e) => { if (!isEditableTarget(e.target)) e.preventDefault(); });
    document.addEventListener('selectstart', (e) => { if (!isEditableTarget(e.target)) e.preventDefault(); });
    document.addEventListener('dragstart', (e) => { if (!isEditableTarget(e.target)) e.preventDefault(); });
    window.addEventListener('keydown', (e) => {
      const k = (e.key || '').toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      if (e.key === 'F12' || e.keyCode === 123) { e.preventDefault(); e.stopPropagation(); return false; }
      if (ctrl && e.shiftKey && (k === 'i' || k === 'j' || k === 'c' || k === 'k')) { e.preventDefault(); e.stopPropagation(); return false; }
      if (e.metaKey && e.altKey && (k === 'i' || k === 'j' || k === 'c' || k === 'u')) { e.preventDefault(); e.stopPropagation(); return false; }
      if (ctrl && (k === 'u' || k === 's')) { e.preventDefault(); e.stopPropagation(); return false; }
    }, true);
    const isTouchDevice = /iphone|ipad|ipod|android/i.test(navigator.userAgent || '') || ((navigator.maxTouchPoints || 0) > 0) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (!isTouchDevice) {
      const checkDevTools = () => { if (_blocked) return; const open = Math.abs((window.outerWidth || 0) - (window.innerWidth || 0)) > 260 || Math.abs((window.outerHeight || 0) - (window.innerHeight || 0)) > 260; if (document.body) document.body.classList.toggle('devtools-blocked', open); };
      setInterval(checkDevTools, 1200); window.addEventListener('resize', checkDevTools);
    }
  }

  async function hardRefreshClearCache() {
    try { if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'HARD_CLEAR_CACHE' }); } catch (_) {}
    try { if ('caches' in window) { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } } catch (_) {}
    try { if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister().catch(() => {}))); } } catch (_) {}
    try { const tok = String(Date.now()); try { sessionStorage.setItem('picbox_reload_tok', tok); } catch (_) {} const u = new URL(location.href); u.searchParams.set('_r', tok); location.replace(u.toString()); } catch (_) { location.reload(); }
  }

  function loadKakaoSdk(apiKey) {
    if (!apiKey) return Promise.resolve(false);
    if (window.Kakao) { try { if (!window.Kakao.isInitialized()) window.Kakao.init(apiKey); } catch (_) {} return Promise.resolve(!!(window.Kakao && window.Kakao.isInitialized())); }
    if (_kakaoReady) return _kakaoReady;
    _kakaoReady = new Promise((resolve) => {
      const s = document.createElement('script'); s.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js'; s.crossOrigin = 'anonymous'; s.async = true;
      s.onload = () => { try { if (window.Kakao && !window.Kakao.isInitialized()) window.Kakao.init(apiKey); resolve(!!(window.Kakao && window.Kakao.isInitialized())); } catch (_) { resolve(false); } };
      s.onerror = () => resolve(false); document.head.appendChild(s);
    });
    return _kakaoReady;
  }

  function openInstallModal() {
    const modal = document.getElementById('installModal'), titleEl = document.getElementById('installModalTitle'), descEl = document.getElementById('installModalDesc');
    if (!modal || !titleEl || !descEl) { showToast('브라우저 메뉴 → 홈 화면에 추가 / 즐겨찾기'); return; }
    const ua = navigator.userAgent || '', isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), isSamsung = /SamsungBrowser/i.test(ua), isAndroid = /android/i.test(ua);
    if (isIOS) { titleEl.textContent = '아이폰·아이패드 홈 화면 추가'; descEl.textContent = '1) Safari 하단(또는 상단) 공유 버튼 [↑] 터치\n2) 메뉴에서 [홈 화면에 추가] 선택\n3) 위 아이콘으로 바탕화면에 바로 등록됩니다.'; }
    else if (isSamsung) { titleEl.textContent = '갤럭시(삼성 인터넷) 홈 화면 추가'; descEl.textContent = '1) 하단 메뉴 [≡] → [현재 페이지 추가] 터치\n2) [홈 화면] 또는 [북마크] 선택\n3) 위 아이콘으로 바탕화면에 등록됩니다.'; }
    else if (isAndroid) { titleEl.textContent = '안드로이드·태블릿 홈 화면 추가'; descEl.textContent = '1) 브라우저 우측 상단 메뉴 [⋮] 터치\n2) [앱 설치] 또는 [홈 화면에 추가] 선택\n3) 위 아이콘으로 바탕화면에 등록됩니다.'; }
    else { titleEl.textContent = 'PC 즐겨찾기 / 바로가기 추가'; descEl.textContent = '• 주소창 우측 설치 아이콘 또는 별표(★) 클릭\n• 단축키 Ctrl+D (Mac: ⌘+D)로 즐겨찾기 추가\n• 위 아이콘(picbox_logo.png)이 자동 지정됩니다.'; }
    modal.classList.remove('hidden'); modal.setAttribute('aria-hidden', 'false');
  }
  function closeInstallModal() { const modal = document.getElementById('installModal'); if (modal) { modal.classList.add('hidden'); modal.setAttribute('aria-hidden', 'true'); } }

  function openWebModal(opts) {
    return new Promise((resolve) => {
      const bd = document.getElementById('appWebModal'), tEl = document.getElementById('appWebModalTitle'), mEl = document.getElementById('appWebModalMsg'), inEl = document.getElementById('appWebModalInput'), bNo = document.getElementById('btnAppModalCancel'), bOk = document.getElementById('btnAppModalOk');
      if (!bd || !bOk) { resolve(opts.mode === 'prompt' ? (opts.defVal || '') : true); return; }
      tEl.textContent = opts.title || '안내';
      mEl.classList.toggle('plain-desc', !!opts.plainBox);
      mEl.textContent = '';
      if (opts.lead || opts.msg) {
        if (opts.lead) { const s1 = document.createElement('span'); s1.className = 'modal-lead-line'; s1.textContent = opts.lead; mEl.appendChild(s1); }
        if (opts.msg) { const s2 = document.createElement('span'); s2.className = 'modal-sub-line'; s2.textContent = opts.msg; mEl.appendChild(s2); }
        mEl.classList.remove('hidden');
      } else { mEl.classList.add('hidden'); }
      if (opts.mode === 'prompt') { inEl.classList.remove('hidden'); inEl.placeholder = opts.placeholder || ''; inEl.value = opts.defVal || ''; } else { inEl.classList.add('hidden'); inEl.value = ''; }
      bNo.classList.toggle('hidden', opts.mode === 'alert'); bOk.textContent = opts.okText || '확인'; bNo.textContent = opts.cancelText || '취소';
      bd.classList.remove('hidden'); bd.setAttribute('aria-hidden', 'false');
      const finish = (val) => { bd.classList.add('hidden'); bd.setAttribute('aria-hidden', 'true'); mEl.classList.remove('plain-desc'); bOk.onclick = null; bNo.onclick = null; bd.onclick = null; inEl.onkeydown = null; resolve(val); };
      bOk.onclick = () => finish(opts.mode === 'prompt' ? inEl.value : true);
      bNo.onclick = () => finish(opts.mode === 'prompt' ? null : false);
      bd.onclick = (ev) => { if (ev.target === bd) finish(opts.mode === 'prompt' ? null : false); };
      inEl.onkeydown = (ev) => { if (ev.key === 'Enter') finish(inEl.value); else if (ev.key === 'Escape') finish(null); };
      if (opts.mode === 'prompt') setTimeout(() => { inEl.focus(); inEl.select(); }, 30);
    });
  }
  window.AppModal = Object.freeze({ alert: (t, m) => openWebModal({ mode: 'alert', title: t, msg: m }), confirm: (t, m, ex) => openWebModal(Object.assign({ mode: 'confirm', title: t, msg: m }, ex || {})), prompt: (t, p, d) => openWebModal({ mode: 'prompt', title: t, placeholder: p, defVal: d }) });

  const STATS_DAY_KEY = 'picbox_stat_day', STATS_URL_KEY = 'picbox_stats_url', STATS_LOCAL_KEY = 'picbox_local_stats';
  let _resolvedStatsUrl = '';
  function getTodayKst() { const d = new Date(Date.now() + 9 * 3600000); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
  function readStatCookie(nm) { try { const ps = (document.cookie || '').split(';'), pre = nm + '='; for (let i = 0; i < ps.length; i++) { const s = ps[i].trim(); if (s.startsWith(pre)) return decodeURIComponent(s.slice(pre.length)); } } catch (_) {} try { return localStorage.getItem(nm) || ''; } catch (_) { return ''; } }
  function writeStatCookie(nm, val) { try { const sec = location.protocol === 'https:' ? '; Secure' : ''; document.cookie = nm + '=' + encodeURIComponent(val) + '; path=/; max-age=86400; SameSite=Lax' + sec; } catch (_) {} try { localStorage.setItem(nm, val); } catch (_) {} }
  function saveLocalStat(ev, today) { try { const st = JSON.parse(localStorage.getItem(STATS_LOCAL_KEY) || 'null') || { totalV: 0, totalS: 0, days: {} }, d = st.days[today] || { v: 0, s: 0 }; if (ev === 'save') { d.s++; st.totalS++; } else { d.v++; st.totalV++; } st.days[today] = d; const ks = Object.keys(st.days).sort(); while (ks.length > 14) delete st.days[ks.shift()]; localStorage.setItem(STATS_LOCAL_KEY, JSON.stringify(st)); } catch (_) {} }
  const STATS_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  async function resolveStatsEndpoint() {
    if (_resolvedStatsUrl) return _resolvedStatsUrl;
    try { const c = (localStorage.getItem(STATS_URL_KEY) || '').trim(); if (STATS_URL_RE.test(c)) { _resolvedStatsUrl = c; return c; } } catch (_) {}
    try { const lc = JSON.parse(localStorage.getItem('picbox_logos_cache') || 'null'); if (lc && STATS_URL_RE.test((lc.statsUrl || '').trim())) { _resolvedStatsUrl = lc.statsUrl.trim(); return _resolvedStatsUrl; } } catch (_) {}
    try { const r = await fetch('./data/logos_data.json', { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); if (j && STATS_URL_RE.test((j.statsUrl || '').trim())) { _resolvedStatsUrl = j.statsUrl.trim(); try { localStorage.setItem(STATS_URL_KEY, _resolvedStatsUrl); } catch (_) {} return _resolvedStatsUrl; } } } catch (_) {}
    return '';
  }
  async function trackStatsEvent(ev) {
    const kind = ev === 'save' ? 'save' : 'visit', today = getTodayKst(); saveLocalStat(kind, today);
    let uniq = 0; if (kind === 'visit' && readStatCookie(STATS_DAY_KEY) !== today) { uniq = 1; writeStatCookie(STATS_DAY_KEY, today); }
    try { const ep = await resolveStatsEndpoint(); if (!ep) return; fetch(ep + (ep.includes('?') ? '&' : '?') + 'action=hit&ev=' + kind + '&u=' + uniq + '&t=' + Date.now(), { method: 'GET', mode: 'no-cors', keepalive: true }).catch(() => {}); } catch (_) {}
  }
  Object.defineProperty(window, 'AppGate', { value: Object.freeze({ isUnlocked: () => _ok && !_blocked, toast: showToast, hardRefresh: hardRefreshClearCache, trackEvent: trackStatsEvent }), writable: false, configurable: false });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); _deferredPrompt = e; });

  function initLongDragRefresh() {
    const bar = document.getElementById('ptrBar'), fill = document.getElementById('ptrFill'), txt = document.getElementById('ptrText');
    if (!bar || !fill || !txt) return;
    const HOLD_MS = 3000, PULL_PX = 55; let tracking = false, holding = false, startY = 0, holdStart = 0, rafId = 0;
    function cancelHold() { holding = false; if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } bar.classList.remove('active', 'ready'); fill.style.width = '0%'; txt.textContent = '계속 당기면 새로고침 (3.0초)'; }
    function tick(now) {
      if (!holding) return;
      const elapsed = now - holdStart, pct = Math.min(100, (elapsed / HOLD_MS) * 100), rem = Math.max(0, (HOLD_MS - elapsed) / 1000);
      fill.style.width = pct.toFixed(1) + '%';
      if (elapsed >= HOLD_MS) { holding = false; tracking = false; bar.classList.add('ready'); txt.textContent = '캐시 완전 삭제·새로고침 중…'; if (navigator.vibrate) { try { navigator.vibrate(30); } catch (_) {} } setTimeout(() => { hardRefreshClearCache(); }, 120); return; }
      txt.textContent = '계속 당기면 새로고침 (' + rem.toFixed(1) + '초)'; rafId = requestAnimationFrame(tick);
    }
    window.addEventListener('touchstart', (e) => { if (e.touches.length !== 1 || window.scrollY > 2) return; if (document.querySelector('.modal-backdrop:not(.hidden)')) return; const t = e.target; if (t && t.closest && t.closest('.modal-backdrop, .modal-card, .about-body, #cropStage, #ovStage, #ovToolsScroll, #ovRichEditor, [contenteditable="true"], #photoSlots, #loginCard, .ps-thumb-strip, .ps-draw-strip, .ps-ruler-track, input, textarea, select, button')) return; startY = e.touches[0].clientY; tracking = true; }, { passive: true });
    window.addEventListener('touchmove', (e) => { if (!tracking || e.touches.length !== 1) return; if (document.querySelector('.modal-backdrop:not(.hidden)')) { tracking = false; if (holding) cancelHold(); return; } const dy = e.touches[0].clientY - startY; if (window.scrollY > 2 || dy < PULL_PX) { if (holding) cancelHold(); return; } if (!holding) { holding = true; holdStart = performance.now(); bar.classList.add('active'); rafId = requestAnimationFrame(tick); } }, { passive: true });
    window.addEventListener('touchend', () => { tracking = false; if (holding) cancelHold(); }, { passive: true });
    window.addEventListener('touchcancel', () => { tracking = false; if (holding) cancelHold(); }, { passive: true });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initSecurityGuard();
    if (!enforceEntryGuard()) return;
    let _shareImgDim = { w: 800, h: 420 };
    const _shareImgAbsUrl = new URL('./' + SHARE_CONFIG.IMAGE_FILE + '?v=2.7.6', location.href).href;
    (function preloadShareAssets() {
      const kKey = (SHARE_CONFIG.KAKAO_JS_KEY || '').trim(); if (kKey) loadKakaoSdk(kKey).catch(() => {});
      try { const im = new Image(); im.onload = () => { const nw = im.naturalWidth || 800, nh = im.naturalHeight || 420, ratio = Math.max(1, Math.min(2, nw / Math.max(1, nh))); _shareImgDim = { w: 800, h: Math.round(800 / ratio) }; }; im.src = _shareImgAbsUrl; } catch (_) {}
    })();

    const input = document.getElementById('gateInput'), ws = document.getElementById('workspace'), slotsWrap = document.getElementById('loginSlots'), slotEls = slotsWrap ? Array.from(slotsWrap.querySelectorAll('.login-slot')) : [];
    let entered = ['', '', '', ''], curPos = 0, errTimer = null, unlockTimer = null;

    function renderSlots() { slotEls.forEach((el, i) => { el.classList.toggle('active', !_ok && i === curPos); if (entered[i]) { el.textContent = '😊'; el.classList.add('ok'); el.classList.remove('err'); } else if (!el.classList.contains('err')) { el.textContent = ''; el.classList.remove('ok'); } }); }
    function resetLoginState() { clearTimeout(errTimer); clearTimeout(unlockTimer); entered = ['', '', '', '']; curPos = 0; if (input) { input.value = ''; input.disabled = false; } slotEls.forEach((el) => { el.textContent = ''; el.classList.remove('ok', 'err', 'active'); }); renderSlots(); }
    function completeUnlock() {
      _ok = true; writeFailCount(0); writeLockUntil(0);
      if (ws) { ws.classList.remove('locked'); ws.removeAttribute('inert'); }
      document.body.classList.remove('login-kb-open', 'is-mobile-kb');
      document.documentElement.style.setProperty('--pb-kb-scale', '1'); document.documentElement.style.setProperty('--pb-kb-credit-y', '0px');
      trackStatsEvent('visit'); document.body.classList.add('unlocked');
      if (input) { input.blur(); input.disabled = true; input.value = ''; }
    }
    function registerFailure(slotEl) {
      writeFailCount(readFailCount() + 1);
      if (slotEl) { slotEl.textContent = '😌'; slotEl.classList.remove('ok'); slotEl.classList.add('err'); }
      if (_failCount >= 5) { writeLockUntil(Date.now() + LOCK_MS); writeFailCount(0); showToast('코드 5회 오류 · 30초간 입력 잠금'); clearTimeout(errTimer); errTimer = setTimeout(() => { resetLoginState(); }, 650); }
      else { showToast('코드 불일치 (' + _failCount + '/5)'); if (slotEl) { clearTimeout(errTimer); errTimer = setTimeout(() => { slotEl.textContent = ''; slotEl.classList.remove('err'); renderSlots(); }, 550); } }
    }

    if (slotEls.length === 4 && input) {
      renderSlots();
      const loginCard = document.getElementById('loginCard');
      let baseVH = Math.max(window.innerHeight || 0, (window.visualViewport && window.visualViewport.height) || 0), kbRaf = 0, lastSc = -1;
      const isTouchMobile = /iphone|ipad|ipod|android/i.test(navigator.userAgent || '') || ((navigator.maxTouchPoints || 0) > 0 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const isPhoneWidth = () => isTouchMobile && Math.min((window.screen && window.screen.width) || window.innerWidth, window.innerWidth) <= 680;
      const resetMobileKb = () => { if (kbRaf) { cancelAnimationFrame(kbRaf); kbRaf = 0; } lastSc = -1; document.body.classList.remove('login-kb-open', 'is-mobile-kb'); document.documentElement.style.setProperty('--pb-kb-scale', '1'); document.documentElement.style.setProperty('--pb-kb-credit-y', '0px'); };
      const applyMobileKbNow = () => {
        kbRaf = 0; if (_ok || _blocked || document.activeElement !== input) { resetMobileKb(); return; }
        const vv = window.visualViewport, vvH = vv ? vv.height : window.innerHeight, shrunk = (baseVH - vvH) > 100 || (window.innerHeight - vvH) > 100, needMobile = isPhoneWidth() || (isTouchMobile && shrunk);
        document.body.classList.toggle('is-mobile-kb', needMobile);
        if (!needMobile || !loginCard) { document.documentElement.style.setProperty('--pb-kb-scale', '1'); document.documentElement.style.setProperty('--pb-kb-credit-y', '0px'); return; }
        try { window.scrollTo(0, 0); } catch (_) {}
        const natH = loginCard.offsetHeight || 340, availH = Math.max(136, vvH - 36), sc = Math.max(0.62, Math.min(0.84, availH / natH));
        if (Math.abs(sc - lastSc) > 0.006) { lastSc = sc; document.documentElement.style.setProperty('--pb-kb-scale', sc.toFixed(3)); document.documentElement.style.setProperty('--pb-kb-credit-y', (-Math.round(natH * (1 - sc))) + 'px'); }
      };
      const scheduleKbSync = () => { if (!kbRaf) kbRaf = requestAnimationFrame(applyMobileKbNow); };
      const focusInput = () => { if (!_ok && !_blocked && !input.disabled) { try { input.focus({ preventScroll: true }); } catch (_) { input.focus(); } renderSlots(); } };
      if (slotsWrap) slotsWrap.addEventListener('click', focusInput);
      if (loginCard) loginCard.addEventListener('click', focusInput);
      const btnLoginAbout = document.getElementById('btnLoginAbout'), aboutModal = document.getElementById('loginAboutModal'), btnCloseAbout = document.getElementById('btnCloseLoginAbout');
      const aboutBody = aboutModal ? aboutModal.querySelector('.about-body') : null;
      const closeAbout = () => { if (!aboutModal) return; aboutModal.classList.add('hidden'); aboutModal.setAttribute('aria-hidden', 'true'); document.body.classList.remove('modal-open-lock'); };
      if (btnLoginAbout && aboutModal) {
        const openAbout = (ev) => { ev.preventDefault(); ev.stopPropagation(); if (input) input.blur(); document.body.classList.add('modal-open-lock'); aboutModal.classList.remove('hidden'); aboutModal.setAttribute('aria-hidden', 'false'); if (aboutBody) { aboutBody.scrollTop = 1; } };
        btnLoginAbout.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        btnLoginAbout.addEventListener('click', openAbout);
        if (btnCloseAbout) btnCloseAbout.addEventListener('click', closeAbout);
        const btnCloseAboutTop = document.getElementById('btnCloseLoginAboutTop');
        if (btnCloseAboutTop) btnCloseAboutTop.addEventListener('click', closeAbout);
        aboutModal.addEventListener('click', (ev) => { if (ev.target === aboutModal) closeAbout(); });
        aboutModal.addEventListener('touchmove', (ev) => { if (!ev.target || !ev.target.closest || !ev.target.closest('.about-body')) ev.preventDefault(); }, { passive: false });
        if (aboutBody) {
          aboutBody.addEventListener('touchstart', () => {
            const max = aboutBody.scrollHeight - aboutBody.clientHeight;
            if (max > 2) { if (aboutBody.scrollTop <= 0) aboutBody.scrollTop = 1; else if (aboutBody.scrollTop >= max) aboutBody.scrollTop = max - 1; }
          }, { passive: true });
        }
        window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeAbout(); });
      }
      input.addEventListener('focus', () => { if (!_ok && !_blocked) { scheduleKbSync(); setTimeout(scheduleKbSync, 240); } renderSlots(); });
      input.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement !== input) resetMobileKb(); }, 50); });
      const onVpChange = () => { if (document.activeElement !== input) { baseVH = Math.max(window.innerHeight || 0, (window.visualViewport && window.visualViewport.height) || 0); return; } scheduleKbSync(); };
      if (window.visualViewport) { window.visualViewport.addEventListener('resize', onVpChange); window.visualViewport.addEventListener('scroll', onVpChange); }
      window.addEventListener('resize', onVpChange);
      input.addEventListener('keydown', (e) => { if (_ok || _blocked) return; if (e.key === 'Backspace' && curPos > 0) { e.preventDefault(); clearTimeout(errTimer); curPos--; entered[curPos] = ''; slotEls[curPos].classList.remove('err', 'ok'); slotEls[curPos].textContent = ''; renderSlots(); } });
      input.addEventListener('input', () => {
        if (_ok || _blocked) { input.value = ''; return; }
        const raw = input.value; input.value = ''; if (!raw) return;
        const now = Date.now(); _lockUntil = Math.max(_lockUntil, readLockUntil());
        if (_lockUntil > now) { showToast('오류 초과 · ' + Math.ceil((_lockUntil - now) / 1000) + '초 후 재시도'); return; }
        for (let ci = 0; ci < raw.length; ci++) {
          if (_ok || curPos >= 4) break; const ch = raw.charAt(ci); if (/\s/.test(ch)) continue;
          clearTimeout(errTimer); slotEls.forEach((el) => el.classList.remove('err'));
          if (_chkAt(curPos, ch)) {
            entered[curPos] = ch; curPos++; renderSlots();
            if (curPos === 4) { if (_chk(entered.join(''))) { input.disabled = true; clearTimeout(unlockTimer); unlockTimer = setTimeout(completeUnlock, 360); } else { resetLoginState(); registerFailure(slotEls[0]); } break; }
          } else { registerFailure(slotEls[curPos]); break; }
        }
      });
    }

    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) btnLogout.addEventListener('click', async () => { if (!_ok) return; const yes = await window.AppModal.confirm('나가기 확인', '이 앱의 모든 작업 결과물은 개인의 기기에만 저장되니 안심하시고 사용하셔도 됩니다.', { plainBox: true, lead: '로그아웃 하시겠습니까.?' }); if (!yes) return; _ok = false; if (ws) { ws.classList.add('locked'); ws.setAttribute('inert', ''); } document.body.classList.remove('unlocked'); resetLoginState(); window.dispatchEvent(new CustomEvent('app:logout')); window.scrollTo({ top: 0, behavior: 'auto' }); showToast('로그아웃 되었습니다'); if (input) setTimeout(() => input.focus(), 80); });
    const btnInstall = document.getElementById('btnInstall');
    if (btnInstall) btnInstall.addEventListener('click', async () => { if (_deferredPrompt) { try { _deferredPrompt.prompt(); const res = await _deferredPrompt.userChoice; _deferredPrompt = null; if (res && res.outcome === 'accepted') { showToast('바탕화면 홈 아이콘 추가 완료'); return; } } catch (_) { _deferredPrompt = null; } } openInstallModal(); });
    const btnCloseModal = document.getElementById('btnCloseInstallModal'); if (btnCloseModal) btnCloseModal.addEventListener('click', closeInstallModal);
    const modalEl = document.getElementById('installModal'); if (modalEl) modalEl.addEventListener('click', (e) => { if (e.target === modalEl) closeInstallModal(); });

    const btnShare = document.getElementById('btnLinkShare');
    if (btnShare) btnShare.addEventListener('click', async () => {
      const u = new URL(location.href.split('#')[0]); u.searchParams.delete('_r'); u.searchParams.set('open', 'pb');
      const pageUrl = u.toString(), shareTitle = SHARE_CONFIG.TITLE || 'PicBox', shareDesc = SHARE_CONFIG.DESCRIPTION || '', kKey = (SHARE_CONFIG.KAKAO_JS_KEY || '').trim();
      const sendKakaoSync = () => { if (!(window.Kakao && window.Kakao.isInitialized && window.Kakao.isInitialized() && window.Kakao.Share)) return false; try { window.Kakao.Share.sendDefault({ objectType: 'feed', installTalk: false, content: { title: shareTitle, description: shareDesc, imageUrl: _shareImgAbsUrl, imageWidth: _shareImgDim.w, imageHeight: _shareImgDim.h, link: { mobileWebUrl: pageUrl, webUrl: pageUrl } }, buttons: [{ title: '바로 열기', link: { mobileWebUrl: pageUrl, webUrl: pageUrl } }] }); return true; } catch (_) { return false; } };
      if (kKey && sendKakaoSync()) return;
      if (kKey) { const ok = await loadKakaoSdk(kKey); if (ok && sendKakaoSync()) return; }
      if (navigator.share) { try { const p = { title: shareTitle, url: pageUrl }; if (shareDesc) p.text = shareDesc; await navigator.share(p); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(shareDesc ? `${shareDesc}\n${pageUrl}` : pageUrl); showToast('링크 복사 완료'); } catch { showToast(pageUrl); }
    });

    const mailModal = document.getElementById('mailModal'), btnCreditMail = document.getElementById('btnCreditMail'), btnCloseMailModal = document.getElementById('btnCloseMailModal'), btnSendMail = document.getElementById('btnSendMail');
    const getMailAddr = () => ['yhpdaddy', 'gmail.com'].join('@');
    const openMailModal = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } if (!_ok || _blocked || !mailModal) return; if (btnSendMail) btnSendMail.setAttribute('href', 'mailto:' + getMailAddr() + '?subject=' + encodeURIComponent('[PicBox] 문의 및 기능 제안')); mailModal.classList.remove('hidden'); mailModal.setAttribute('aria-hidden', 'false'); };
    const closeMailModal = () => { if (!mailModal) return; mailModal.classList.add('hidden'); mailModal.setAttribute('aria-hidden', 'true'); if (btnSendMail) btnSendMail.setAttribute('href', '#'); };
    if (btnCreditMail) btnCreditMail.addEventListener('click', openMailModal); if (btnCloseMailModal) btnCloseMailModal.addEventListener('click', closeMailModal);
    if (mailModal) mailModal.addEventListener('click', (e) => { if (e.target === mailModal) closeMailModal(); });
    if (btnSendMail) btnSendMail.addEventListener('click', (e) => { if (!_ok || _blocked) { e.preventDefault(); return; } showToast('메일 앱을 실행합니다 (' + getMailAddr() + ')'); setTimeout(closeMailModal, 180); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMailModal(); }); window.addEventListener('app:logout', closeMailModal);

    const btnHelp = document.getElementById('btnHelp'), helpModal = document.getElementById('helpOverlayModal'), helpFrame = document.getElementById('helpFrame');
    const closeHelpOverlay = () => { if (!helpModal) return; helpModal.classList.add('hidden'); helpModal.setAttribute('aria-hidden', 'true'); };
    if (btnHelp) btnHelp.addEventListener('click', () => { if (!_ok || _blocked) return; if (helpModal && helpFrame) { if (!helpFrame.getAttribute('src')) helpFrame.setAttribute('src', './picbox_help.html?embed=1&v=2.7.6'); else { try { helpFrame.contentWindow.postMessage({ type: 'PICBOX_SYNC_THEME' }, location.origin); } catch (_) {} } helpModal.classList.remove('hidden'); helpModal.setAttribute('aria-hidden', 'false'); return; } const w = window.open('./picbox_help.html', '_blank', 'noopener,noreferrer'); if (!w) location.href = './picbox_help.html'; });
    window.addEventListener('message', (ev) => { if (ev.origin !== location.origin) return; if (ev.data && ev.data.type === 'PICBOX_CLOSE_HELP') closeHelpOverlay(); });
    window.addEventListener('app:logout', closeHelpOverlay);
    window.addEventListener('keydown', (e) => { if (e.ctrlKey && e.altKey && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); showToast('캐시 완전 삭제·새로고침 실행'); setTimeout(() => { hardRefreshClearCache(); }, 120); } });
    initLongDragRefresh();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
})();