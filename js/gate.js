(function () {
  const _m8 = 0x6d, _m16 = 0x55aa;
  const _k = [0x37, 0xce, 0x51, 0xaa];
  const _p = [0x6a3f, 0x650f, 0xd4bc, 0xd182, 0xb792];
  let _ok = false, _deferredPrompt = null;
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
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2200);
  }
  window.AppGate = { isUnlocked: () => _ok, toast: showToast };
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); _deferredPrompt = e; });
  document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('gateInput'), wrap = document.getElementById('codeWrap'), ws = document.getElementById('workspace');
    input.addEventListener('input', () => {
      if (_ok) return;
      if (input.value.length === 4 && _chk(input.value)) {
        _ok = true; ws.classList.remove('locked'); ws.removeAttribute('inert');
        wrap.classList.add('unlocked'); input.type = 'text'; input.value = 'OK'; input.disabled = true; input.blur();
      }
    });
    document.getElementById('btnInstall').addEventListener('click', async () => {
      if (_deferredPrompt) { _deferredPrompt.prompt(); await _deferredPrompt.userChoice; _deferredPrompt = null; }
      else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) showToast('하단 공유(↑) → 홈 화면에 추가');
      else showToast('브라우저 메뉴 → 앱/홈 화면 설치');
    });
    document.getElementById('btnLinkShare').addEventListener('click', async () => {
      if (navigator.share) { try { await navigator.share({ title: '사진 변환기', url: location.href }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(location.href); showToast('링크 복사 완료'); } catch { showToast(location.href); }
    });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
})();