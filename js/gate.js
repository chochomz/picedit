(function () {
  /* =========================================================================
   * [개발자 직접 설정 영역] 링크공유 문구 & 카카오 JavaScript API Key
   * -------------------------------------------------------------------------
   * 1) KAKAO_JS_KEY : Kakao Developers > 앱 키 > JavaScript 키를 입력하세요.
   *    (보안 필수: Kakao Developers > 플랫폼 > Web 도메인에 본인 서비스 도메인
   *     예: https://chochomz.github.io 만 허용 등록해야 도용을 방지합니다.)
   *    * 비워두면('') 외부 카카오 SDK를 로드하지 않고 OS 기본 공유로 동작합니다.
   * 2) DESCRIPTION  : 링크 공유 시 함께 보낼 문구 (기본 빈칸, 직접 입력 가능)
   * 3) TITLE        : 링크 공유 카드 제목
   * 4) IMAGE_FILE   : 공유 시 첨부/표시할 루트 PNG 이미지 파일명
   * ========================================================================= */
  const SHARE_CONFIG = {
    KAKAO_JS_KEY: '',         // <-- 여기에 카카오 JavaScript API Key 입력
    TITLE: 'PicBox',        // <-- 공유 제목 (필요 시 수정)
    DESCRIPTION: '',          // <-- 공유 문구 (빈칸: 원하시는 문구 입력)
    IMAGE_FILE: 'kconv_logo.png'
  };

  const _m8 = 0x6d, _m16 = 0x55aa;
  const _k = [0x37, 0xce, 0x51, 0xaa];
  const _p = [0x6a3f, 0x650f, 0xd4bc, 0xd182, 0xb792];
  let _ok = false, _deferredPrompt = null;
  const _LOCK_KEY = 'picbox_gate_lock';
  let _failCount = 0, _lockUntil = 0;
  try { _lockUntil = Number(sessionStorage.getItem(_LOCK_KEY)) || 0; } catch (_) {}
  let _kakaoReady = null;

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
  function showToast(msg) {
    const el = document.getElementById('topToast');
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2500);
  }
  function cleanReloadQuery() {
    try {
      const u = new URL(location.href);
      if (u.searchParams.has('_r')) {
        u.searchParams.delete('_r');
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch (_) {}
  }

  async function hardRefreshClearCache() {
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'HARD_CLEAR_CACHE' });
      }
    } catch (_) {}
    try {
      if ('caches' in window) {
        const ks = await caches.keys();
        await Promise.all(ks.map((k) => caches.delete(k)));
      }
    } catch (_) {}
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
      }
    } catch (_) {}
    try {
      const u = new URL(location.href);
      u.searchParams.set('_r', String(Date.now()));
      location.replace(u.toString());
    } catch (_) {
      location.reload();
    }
  }

  function loadKakaoSdk(apiKey) {
    if (!apiKey) return Promise.resolve(false);
    if (window.Kakao) {
      try { if (!window.Kakao.isInitialized()) window.Kakao.init(apiKey); } catch (_) {}
      return Promise.resolve(!!(window.Kakao && window.Kakao.isInitialized()));
    }
    if (_kakaoReady) return _kakaoReady;
    _kakaoReady = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';
      s.async = true;
      s.onload = () => {
        try {
          if (window.Kakao && !window.Kakao.isInitialized()) window.Kakao.init(apiKey);
          resolve(!!(window.Kakao && window.Kakao.isInitialized()));
        } catch (_) { resolve(false); }
      };
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
    return _kakaoReady;
  }

  function openInstallModal() {
    const modal = document.getElementById('installModal');
    const titleEl = document.getElementById('installModalTitle');
    const descEl = document.getElementById('installModalDesc');
    if (!modal || !titleEl || !descEl) {
      showToast('브라우저 메뉴 → 홈 화면에 추가 / 즐겨찾기');
      return;
    }
    const ua = navigator.userAgent || '';
    const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isSamsung = /SamsungBrowser/i.test(ua);
    const isAndroid = /android/i.test(ua);

    if (isIOS) {
      titleEl.textContent = '아이폰·아이패드 홈 화면 추가';
      descEl.textContent = '1) Safari 하단(또는 상단) 공유 버튼 [↑] 터치\n2) 메뉴에서 [홈 화면에 추가] 선택\n3) 위 아이콘으로 바탕화면에 바로 등록됩니다.';
    } else if (isSamsung) {
      titleEl.textContent = '갤럭시(삼성 인터넷) 홈 화면 추가';
      descEl.textContent = '1) 하단 메뉴 [≡] → [현재 페이지 추가] 터치\n2) [홈 화면] 또는 [북마크] 선택\n3) 위 아이콘으로 바탕화면에 등록됩니다.';
    } else if (isAndroid) {
      titleEl.textContent = '안드로이드·태블릿 홈 화면 추가';
      descEl.textContent = '1) 브라우저 우측 상단 메뉴 [⋮] 터치\n2) [앱 설치] 또는 [홈 화면에 추가] 선택\n3) 위 아이콘으로 바탕화면에 등록됩니다.';
    } else {
      titleEl.textContent = 'PC 즐겨찾기 / 바로가기 추가';
      descEl.textContent = '• 주소창 우측 설치 아이콘 또는 별표(★) 클릭\n• 단축키 Ctrl+D (Mac: ⌘+D)로 즐겨찾기 추가\n• 위 아이콘(conv_logo.png)이 자동 지정됩니다.';
    }
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeInstallModal() {
    const modal = document.getElementById('installModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }

  Object.defineProperty(window, 'AppGate', {
    value: Object.freeze({ isUnlocked: () => _ok, toast: showToast, hardRefresh: hardRefreshClearCache }),
    writable: false,
    configurable: false
  });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); _deferredPrompt = e; });

  function initLongDragRefresh() {
    const bar = document.getElementById('ptrBar');
    const fill = document.getElementById('ptrFill');
    const txt = document.getElementById('ptrText');
    if (!bar || !fill || !txt) return;
    const HOLD_MS = 3000, PULL_PX = 55;
    let tracking = false, holding = false, startY = 0, holdStart = 0, rafId = 0;

    function cancelHold() {
      holding = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      bar.classList.remove('active', 'ready');
      fill.style.width = '0%';
      txt.textContent = '계속 당기면 새로고침 (3.0초)';
    }

    function tick(now) {
      if (!holding) return;
      const elapsed = now - holdStart;
      const pct = Math.min(100, (elapsed / HOLD_MS) * 100);
      const rem = Math.max(0, (HOLD_MS - elapsed) / 1000);
      fill.style.width = pct.toFixed(1) + '%';
      if (elapsed >= HOLD_MS) {
        holding = false;
        tracking = false;
        bar.classList.add('ready');
        txt.textContent = '캐시 완전 삭제·새로고침 중…';
        if (navigator.vibrate) { try { navigator.vibrate(30); } catch (_) {} }
        setTimeout(() => { hardRefreshClearCache(); }, 120);
        return;
      }
      txt.textContent = '계속 당기면 새로고침 (' + rem.toFixed(1) + '초)';
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || window.scrollY > 2) return;
      const t = e.target;
      if (t && t.closest && t.closest('#cropStage, #ovStage, #photoSlots, input, textarea, select, button')) return;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      if (window.scrollY > 2 || dy < PULL_PX) {
        if (holding) cancelHold();
        return;
      }
      if (!holding) {
        holding = true;
        holdStart = performance.now();
        bar.classList.add('active');
        rafId = requestAnimationFrame(tick);
      }
    }, { passive: true });

    window.addEventListener('touchend', () => { tracking = false; if (holding) cancelHold(); }, { passive: true });
    window.addEventListener('touchcancel', () => { tracking = false; if (holding) cancelHold(); }, { passive: true });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('gateInput'), wrap = document.getElementById('codeWrap'), ws = document.getElementById('workspace');
    input.addEventListener('input', () => {
      if (_ok) return;
      const now = Date.now();
      if (_lockUntil > now) {
        input.value = '';
        showToast(`오류 초과 · ${Math.ceil((_lockUntil - now) / 1000)}초 후 재시도`);
        return;
      }
      if (input.value.length === 4) {
        if (_chk(input.value)) {
          _ok = true;
          _failCount = 0; _lockUntil = 0;
          try { sessionStorage.removeItem(_LOCK_KEY); } catch (_) {}
          ws.classList.remove('locked');
          ws.removeAttribute('inert');
          wrap.classList.add('unlocked');
          document.body.classList.add('unlocked');
          input.type = 'text'; input.value = 'OK'; input.disabled = true; input.blur();
        } else {
          _failCount++;
          input.value = '';
          if (_failCount >= 5) {
            _lockUntil = Date.now() + 15000;
            try { sessionStorage.setItem(_LOCK_KEY, String(_lockUntil)); } catch (_) {}
            _failCount = 0;
            showToast('코드 5회 오류 · 15초간 입력 잠금');
          } else {
            showToast(`코드 불일치 (${_failCount}/5)`);
          }
        }
      }
    });

    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) {
      btnLogout.addEventListener('click', () => {
        if (!_ok) return;
        if (!confirm('로그아웃 하시겠습니까?\n작업 중인 사진이 초기화됩니다.')) return;
        _ok = false;
        ws.classList.add('locked');
        ws.setAttribute('inert', '');
        wrap.classList.remove('unlocked');
        document.body.classList.remove('unlocked');
        input.type = 'password'; input.value = ''; input.disabled = false;
        window.dispatchEvent(new CustomEvent('app:logout'));
        window.scrollTo({ top: 0, behavior: 'auto' });
        showToast('로그아웃 되었습니다');
        setTimeout(() => input.focus(), 60);
      });
    }

    const btnInstall = document.getElementById('btnInstall');
    if (btnInstall) {
      btnInstall.addEventListener('click', async () => {
        if (_deferredPrompt) {
          try {
            _deferredPrompt.prompt();
            const res = await _deferredPrompt.userChoice;
            _deferredPrompt = null;
            if (res && res.outcome === 'accepted') {
              showToast('바탕화면 홈 아이콘 추가 완료');
              return;
            }
          } catch (_) { _deferredPrompt = null; }
        }
        openInstallModal();
      });
    }
    const btnCloseModal = document.getElementById('btnCloseInstallModal');
    if (btnCloseModal) btnCloseModal.addEventListener('click', closeInstallModal);
    const modalEl = document.getElementById('installModal');
    if (modalEl) modalEl.addEventListener('click', (e) => { if (e.target === modalEl) closeInstallModal(); });

    const btnShare = document.getElementById('btnLinkShare');
    if (btnShare) {
      btnShare.addEventListener('click', async () => {
        const pageUrl = location.href.split('#')[0];
        const imgAbsUrl = new URL('./' + SHARE_CONFIG.IMAGE_FILE, location.href).href;
        const shareTitle = SHARE_CONFIG.TITLE || 'PicBox';
        const shareDesc = SHARE_CONFIG.DESCRIPTION || '';

        // 1순위: 개발자가 KAKAO_JS_KEY를 설정한 경우 카카오 공유 실행
        const kKey = (SHARE_CONFIG.KAKAO_JS_KEY || '').trim();
        if (kKey) {
          const ok = await loadKakaoSdk(kKey);
          if (ok && window.Kakao && window.Kakao.Share) {
            try {
              window.Kakao.Share.sendDefault({
                objectType: 'feed',
                content: {
                  title: shareTitle,
                  description: shareDesc,
                  imageUrl: imgAbsUrl,
                  link: { mobileWebUrl: pageUrl, webUrl: pageUrl }
                },
                buttons: [{ title: '바로 열기', link: { mobileWebUrl: pageUrl, webUrl: pageUrl } }]
              });
              return;
            } catch (_) {}
          }
        }

        // 2순위: 모바일 OS 공유 시트 (kconv_logo.png 이미지 + 링크/문구)
        if (navigator.share) {
          try {
            const resp = await fetch('./' + SHARE_CONFIG.IMAGE_FILE, { cache: 'force-cache' });
            if (resp && resp.ok) {
              const blob = await resp.blob();
              const imgFile = new File([blob], SHARE_CONFIG.IMAGE_FILE, { type: 'image/png' });
              const payload = { files: [imgFile], title: shareTitle, url: pageUrl };
              if (shareDesc) payload.text = shareDesc;
              if (navigator.canShare && navigator.canShare({ files: [imgFile] })) {
                await navigator.share(payload);
                return;
              }
            }
          } catch (e) {
            if (e && e.name === 'AbortError') return;
          }
          try {
            const fallbackPayload = { title: shareTitle, url: pageUrl };
            if (shareDesc) fallbackPayload.text = shareDesc;
            await navigator.share(fallbackPayload);
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') return;
          }
        }

        // 3순위: PC/미지원 환경 클립보드 복사
        const copyText = shareDesc ? `${shareDesc}\n${pageUrl}` : pageUrl;
        try {
          await navigator.clipboard.writeText(copyText);
          showToast('링크 복사 완료 (공유 이미지: kconv_logo.png)');
        } catch {
          showToast(pageUrl);
        }
      });
    }

    cleanReloadQuery();
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.altKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        showToast('캐시 완전 삭제·새로고침 실행');
        setTimeout(() => { hardRefreshClearCache(); }, 120);
      }
    });
    initLongDragRefresh();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
})();