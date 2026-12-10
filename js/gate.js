(function () {
  const _m8 = 0x6d, _m16 = 0x55aa;
  const _k = [0x37, 0xce, 0x51, 0xaa];
  const _p = [0x6a3f, 0x650f, 0xd4bc, 0xd182, 0xb792];
  let _ok = false, _deferredPrompt = null;
  let _failCount = 0, _lockUntil = 0;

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
      if (t && t.closest && t.closest('#cropStage, #photoSlots, input, textarea, select, button')) return;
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
          _failCount = 0;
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
    document.getElementById('btnInstall').addEventListener('click', async () => {
      if (_deferredPrompt) { _deferredPrompt.prompt(); await _deferredPrompt.userChoice; _deferredPrompt = null; }
      else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) showToast('하단 공유(↑) → 홈 화면에 추가');
      else showToast('브라우저 메뉴 → 앱/홈 화면 설치');
    });
    document.getElementById('btnLinkShare').addEventListener('click', async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Pic-edit 사진 변환기', url: location.href }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(location.href); showToast('링크 복사 완료'); } catch { showToast(location.href); }
    });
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