/* =========================================================================
 * PicBox v2.0.0 · ProEffects & Geometry & ProBorder Engine (js/pro-effects.js)
 * 순수 HTML5 Canvas + JS (외부 라이브러리 0KB · iOS Safari 메모리 안전 설계)
 * ========================================================================= */
window.ProEffects = (function () {
  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const clamp255 = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const CROP_ASPECTS = Object.freeze([
    { id: 'orig',  label: '원본',      ratio: 0 },
    { id: 'free',  label: '자유',      ratio: -1 },
    { id: '1:1',   label: '1:1',       ratio: 1 },
    { id: '4:3',   label: '4:3',       ratio: 4 / 3 },
    { id: '3:4',   label: '3:4',       ratio: 3 / 4 },
    { id: '16:9',  label: '16:9',      ratio: 16 / 9 },
    { id: '9:16',  label: '9:16',      ratio: 9 / 16 },
    { id: '4:5',   label: '인스타피드', ratio: 4 / 5 },
    { id: 'story', label: '스토리',    ratio: 9 / 16 }
  ]);

  const EFFECT_GROUPS = Object.freeze([
    {
      id: 'blur', label: '흐림 (6)',
      items: [
        { id: 'blur',       name: '흐림' },
        { id: 'scatter',    name: '흐트림' },
        { id: 'mosaic',     name: '모자이크' },
        { id: 'pixelate',   name: '픽셀화' },
        { id: 'motionBlur', name: '모션흐림' },
        { id: 'zoomBlur',   name: '줌흐림' }
      ]
    },
    {
      id: 'distort', label: '왜곡·장식 (9)',
      items: [
        { id: 'wave',     name: '물결' },
        { id: 'swirl',    name: '회오리' },
        { id: 'glitch',   name: '글리치' },
        { id: 'scanline', name: '스캔라인' },
        { id: 'noise',    name: '노이즈' },
        { id: 'feather',  name: '페더' },
        { id: 'spoiler',  name: '스포일러' },
        { id: 'pageCurl', name: '3D구부림' },
        { id: 'tornEdge', name: '찢김효과' }
      ]
    },
    {
      id: 'light', label: '빛 (4)',
      items: [
        { id: 'lightLeak', name: '빛번짐' },
        { id: 'sparkle',   name: '반짝이' },
        { id: 'prism',     name: '프리즘빛' },
        { id: 'lensFlare', name: '렌즈플레어' }
      ]
    },
    {
      id: 'blend', label: '합성 (4)',
      items: [
        { id: 'doubleExp', name: '이중노출' },
        { id: 'mirrorH',   name: '좌우대칭' },
        { id: 'mirrorV',   name: '상하대칭' },
        { id: 'rgbSplit',  name: 'RGB색번짐' }
      ]
    },
    {
      id: 'focus', label: '포커스 (3)',
      items: [
        { id: 'focusCircle', name: '원형포커스' },
        { id: 'tiltShift',   name: '틸트시프트' },
        { id: 'bgBlur',      name: '배경흐림' }
      ]
    }
  ]);

  const BORDER_STYLES = Object.freeze([
    { id: 'none',         name: '없음',       cat: 'basic' },
    { id: 'solid',        name: '단색실선',   cat: 'basic' },
    { id: 'bold',         name: '굵은선',     cat: 'basic' },
    { id: 'double',       name: '이중테두리', cat: 'style' },
    { id: 'dashed',       name: '점선',       cat: 'basic' },
    { id: 'round',        name: '4각라운드',  cat: 'basic' },
    { id: 'polaroid',     name: '폴라로이드', cat: 'style' },
    { id: 'filmStrip',    name: '필름스트립', cat: 'style' },
    { id: 'whiteFrame',   name: '화이트액자', cat: 'style' },
    { id: 'classicFrame', name: '클래식액자', cat: 'style' },
    { id: 'gradient',     name: '그라데이션', cat: 'decor' },
    { id: 'patternDots',  name: '물방울패턴', cat: 'decor' },
    { id: 'patternCheck', name: '체크패턴',   cat: 'decor' },
    { id: 'fabric',       name: '천조각표지', cat: 'decor' }
  ]);

  const FX_NAME_MAP = (function () {
    const m = { none: '없음' };
    EFFECT_GROUPS.forEach((g) => g.items.forEach((it) => { m[it.id] = it.name; }));
    return m;
  })();

  const BORDER_NAME_MAP = (function () {
    const m = {};
    BORDER_STYLES.forEach((b) => { m[b.id] = b.name; });
    return m;
  })();

  function defaultGeo() {
    return { rot90: 0, fineRot: 0, flipH: false, flipV: false, aspect: 'orig', cropRect: { x: 0, y: 0, w: 1, h: 1 } };
  }
  function defaultFx() {
    return { type: 'none', amt: 50, angle: 0, cx: 0.5, cy: 0.5, radius: 0.35, doubleExpUrl: '', brushMode: 'none', brushAmt: 55, brushStrokes: [] };
  }
  function defaultBorder() {
    return {
      style: 'none', color: '#ffffff', color2: '#f59e0b',
      width: 6, radius: 0, shadow: 0,
      stampPos: 'none', stampText: '', stampColor: '#ff7b24'
    };
  }

  function hasGeoActive(geo) {
    if (!geo) return false;
    const r = geo.cropRect || { x: 0, y: 0, w: 1, h: 1 };
    const cropped = Math.abs(r.x) > 0.002 || Math.abs(r.y) > 0.002 || Math.abs(r.w - 1) > 0.002 || Math.abs(r.h - 1) > 0.002;
    return !!(geo.rot90 || Math.abs(Number(geo.fineRot) || 0) > 0.05 || geo.flipH || geo.flipV || cropped);
  }

  function hasFxActive(cfg) {
    if (!cfg) return false;
    const fx = cfg.fx || {};
    const hasMain = fx.type && fx.type !== 'none' && (Number(fx.amt) || 0) > 0;
    const hasBrush = Array.isArray(fx.brushStrokes) && fx.brushStrokes.length > 0;
    const hasLegacy = (Number(cfg.blur) || 0) > 0 || (cfg.decor && cfg.decor !== 'none' && (Number(cfg.decorAmt) || 0) > 0);
    return !!(hasMain || hasBrush || hasLegacy);
  }

  function hasBorderActive(b) {
    if (!b) return false;
    return (b.style && b.style !== 'none') || (Number(b.radius) || 0) > 0 || (Number(b.shadow) || 0) > 0 || (b.stampPos && b.stampPos !== 'none');
  }

  function drawRoundRectPath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    c.beginPath();
    c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }

  function isLightColor(hex) {
    const m = String(hex || '').replace('#', '');
    if (m.length !== 6) return false;
    return (parseInt(m.slice(0, 2), 16) * 0.299 + parseInt(m.slice(2, 4), 16) * 0.587 + parseInt(m.slice(4, 6), 16) * 0.114) > 168;
  }

  /* =========================================================================
   * 1. 비파괴 3.자르기 & 8.회전 Geometry 엔진 (자동 내접 스케일 보정 포함)
   * ========================================================================= */
  function computeAspectCropRect(w, h, ratio) {
    if (!(ratio > 0) || !(w > 0 && h > 0)) return { x: 0, y: 0, w: 1, h: 1 };
    const cur = w / h;
    if (Math.abs(cur - ratio) < 0.002) return { x: 0, y: 0, w: 1, h: 1 };
    if (cur > ratio) {
      const nw = ratio / cur;
      return { x: (1 - nw) * 0.5, y: 0, w: nw, h: 1 };
    }
    const nh = cur / ratio;
    return { x: 0, y: (1 - nh) * 0.5, w: 1, h: nh };
  }

  function applyGeometry(srcCanvas, geo, fillWhite) {
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) return srcCanvas;
    const g = Object.assign(defaultGeo(), geo || {});
    if (!hasGeoActive(g)) return srcCanvas;

    const sw = srcCanvas.width, sh = srcCanvas.height;
    const rot90 = (((Math.round(Number(g.rot90) || 0) % 360) + 360) % 360);
    const swap90 = (rot90 === 90 || rot90 === 270);
    const rw = swap90 ? sh : sw;
    const rh = swap90 ? sw : sh;

    /* 1단계: 90도 회전 + 반전 + 미세 수평회전(빈 모서리 없는 자동 내접 배율) */
    const rotC = document.createElement('canvas'); rotC.width = rw; rotC.height = rh;
    try {
      const rctx = rotC.getContext('2d');
      if (fillWhite) { rctx.fillStyle = '#ffffff'; rctx.fillRect(0, 0, rw, rh); }
      rctx.imageSmoothingEnabled = true; rctx.imageSmoothingQuality = 'high';
      const fineRad = (clamp(Number(g.fineRot) || 0, -45, 45) * Math.PI) / 180;
      const absC = Math.abs(Math.cos(fineRad)), absS = Math.abs(Math.sin(fineRad));
      /* 회전 후에도 캔버스 사각형에 빈 모서리가 0px가 되도록 최소 내접 배율 산출 */
      const fitScale = fineRad !== 0 ? Math.max((absC * rw + absS * rh) / rw, (absS * rw + absC * rh) / rh) : 1;

      rctx.save();
      rctx.translate(rw * 0.5, rh * 0.5);
      if (fineRad !== 0) { rctx.scale(fitScale, fitScale); rctx.rotate(fineRad); }
      rctx.scale(g.flipH ? -1 : 1, g.flipV ? -1 : 1);
      if (rot90 !== 0) rctx.rotate((rot90 * Math.PI) / 180);
      rctx.drawImage(srcCanvas, -sw * 0.5, -sh * 0.5, sw, sh);
      rctx.restore();

      /* 2단계: 정규화 cropRect 자르기 */
      const cr = g.cropRect || { x: 0, y: 0, w: 1, h: 1 };
      const cx = clamp(Number(cr.x) || 0, 0, 0.95);
      const cy = clamp(Number(cr.y) || 0, 0, 0.95);
      const cw = clamp(Number(cr.w) || 1, 0.05, 1 - cx);
      const ch = clamp(Number(cr.h) || 1, 0.05, 1 - cy);
      const px = Math.round(cx * rw), py = Math.round(cy * rh);
      const pw = Math.max(16, Math.round(cw * rw)), ph = Math.max(16, Math.round(ch * rh));

      const out = document.createElement('canvas'); out.width = pw; out.height = ph;
      const octx = out.getContext('2d');
      if (fillWhite) { octx.fillStyle = '#ffffff'; octx.fillRect(0, 0, pw, ph); }
      octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high';
      octx.drawImage(rotC, px, py, pw, ph, 0, 0, pw, ph);
      return out;
    } finally {
      rotC.width = 0; rotC.height = 0;
    }
  }

  /* =========================================================================
   * 2. 5.고급 효과 26종 개별 알고리즘 (순수 Canvas · iOS 안전)
   * ========================================================================= */
  function makeBlurredCopy(srcCanvas, strengthPct) {
    const w = srcCanvas.width, h = srcCanvas.height;
    const a = clamp(Number(strengthPct) || 0, 1, 100) / 100;
    const div = 1.5 + a * 18;
    const sw = Math.max(8, Math.round(w / div)), sh = Math.max(8, Math.round(h / div));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    try {
      const tctx = tmp.getContext('2d');
      tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(srcCanvas, 0, 0, sw, sh);
      /* 2회 재블러로 블록 아티팩트 없는 부드러운 가우시안 근사 */
      const tmp2 = document.createElement('canvas'); tmp2.width = Math.max(8, Math.round(sw * 0.82)); tmp2.height = Math.max(8, Math.round(sh * 0.82));
      try {
        const t2 = tmp2.getContext('2d'); t2.imageSmoothingEnabled = true; t2.imageSmoothingQuality = 'high';
        t2.drawImage(tmp, 0, 0, tmp2.width, tmp2.height);
        const octx = out.getContext('2d'); octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high';
        octx.drawImage(tmp2, 0, 0, w, h);
      } finally { tmp2.width = 0; tmp2.height = 0; }
      return out;
    } finally {
      tmp.width = 0; tmp.height = 0;
    }
  }

  function makeMosaicCopy(srcCanvas, strengthPct, quantizeLevels) {
    const w = srcCanvas.width, h = srcCanvas.height;
    const a = clamp(Number(strengthPct) || 0, 1, 100) / 100;
    const blockPx = Math.max(3, Math.min(w, h) * (0.01 + a * 0.068));
    const sw = Math.max(4, Math.round(w / blockPx)), sh = Math.max(4, Math.round(h / blockPx));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    try {
      const tctx = tmp.getContext('2d');
      tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'medium';
      tctx.drawImage(srcCanvas, 0, 0, sw, sh);
      if (quantizeLevels > 0) {
        const img = tctx.getImageData(0, 0, sw, sh), d = img.data, step = 255 / quantizeLevels;
        for (let i = 0; i < d.length; i += 4) {
          d[i]     = clamp255(Math.round(d[i] / step) * step);
          d[i + 1] = clamp255(Math.round(d[i + 1] / step) * step);
          d[i + 2] = clamp255(Math.round(d[i + 2] / step) * step);
        }
        tctx.putImageData(img, 0, 0);
      }
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.drawImage(tmp, 0, 0, w, h);
      return out;
    } finally {
      tmp.width = 0; tmp.height = 0;
    }
  }

  function applyMainEffect(canvas, fx, cfg, isPng, doubleExpImg) {
    const type = fx && fx.type ? fx.type : 'none';
    const amt = clamp(Number(fx && fx.amt) || 0, 0, 100);
    if (type === 'none' || amt <= 0) return;

    const w = canvas.width, h = canvas.height, minS = Math.min(w, h);
    const a = amt / 100, ctx = canvas.getContext('2d');
    const cx = clamp(Number(fx.cx != null ? fx.cx : 0.5), 0.05, 0.95) * w;
    const cy = clamp(Number(fx.cy != null ? fx.cy : 0.5), 0.05, 0.95) * h;
    const angRad = ((Number(fx.angle) || 0) * Math.PI) / 180;

    if (type === 'blur') {
      const b = makeBlurredCopy(canvas, amt);
      try { ctx.clearRect(0, 0, w, h); ctx.drawImage(b, 0, 0); } finally { b.width = 0; b.height = 0; }
      return;
    }
    if (type === 'mosaic' || type === 'pixelate') {
      const m = makeMosaicCopy(canvas, amt, type === 'pixelate' ? 6 : 0);
      try { ctx.clearRect(0, 0, w, h); ctx.drawImage(m, 0, 0); } finally { m.width = 0; m.height = 0; }
      return;
    }
    if (type === 'motionBlur') {
      const snap = document.createElement('canvas'); snap.width = w; snap.height = h;
      snap.getContext('2d').drawImage(canvas, 0, 0);
      try {
        const dist = minS * 0.08 * a, taps = 11, dx = Math.cos(angRad) * dist, dy = Math.sin(angRad) * dist;
        ctx.save();
        for (let k = 0; k < taps; k++) {
          const f = (k / (taps - 1)) - 0.5;
          ctx.globalAlpha = 1 / (k + 1);
          ctx.drawImage(snap, f * dx, f * dy);
        }
        ctx.restore();
      } finally { snap.width = 0; snap.height = 0; }
      return;
    }
    if (type === 'zoomBlur') {
      const snap = document.createElement('canvas'); snap.width = w; snap.height = h;
      snap.getContext('2d').drawImage(canvas, 0, 0);
      try {
        const taps = 10, maxZoom = 1 + a * 0.24;
        ctx.save();
        for (let k = 1; k <= taps; k++) {
          const sc = 1 + (maxZoom - 1) * (k / taps);
          ctx.globalAlpha = 0.26 * (1 - k / (taps + 2));
          ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
          ctx.drawImage(snap, 0, 0); ctx.restore();
        }
        ctx.restore();
      } finally { snap.width = 0; snap.height = 0; }
      return;
    }
    if (type === 'scatter') {
      const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s);
      const rad = Math.max(2, Math.round(minS * 0.045 * a));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let h1 = ((x * 374761393) ^ (y * 668265263)) >>> 0;
          h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177) >>> 0;
          const h2 = Math.imul(h1 ^ (h1 >>> 16), 2246822519) >>> 0;
          const ox = clamp(x + Math.round((((h1 & 255) / 255) * 2 - 1) * rad), 0, w - 1);
          const oy = clamp(y + Math.round((((h2 & 255) / 255) * 2 - 1) * rad), 0, h - 1);
          const di = (y * w + x) << 2, si = (oy * w + ox) << 2;
          out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3];
        }
      }
      img.data.set(out); ctx.putImageData(img, 0, 0);
      return;
    }
    if (type === 'wave') {
      const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s);
      const amp = minS * 0.035 * a, freq = (Math.PI * 2 * (3 + a * 4)) / h;
      for (let y = 0; y < h; y++) {
        const dx = Math.sin(y * freq) * amp;
        for (let x = 0; x < w; x++) {
          const dy = Math.cos(x * freq * 0.7) * amp * 0.45;
          const sx = clamp(Math.round(x + dx), 0, w - 1), sy = clamp(Math.round(y + dy), 0, h - 1);
          const di = (y * w + x) << 2, si = (sy * w + sx) << 2;
          out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3];
        }
      }
      img.data.set(out); ctx.putImageData(img, 0, 0);
      return;
    }
    if (type === 'swirl') {
      const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s);
      const maxR = minS * 0.48, twist = a * 3.8;
      for (let y = 0; y < h; y++) {
        const dy = y - cy;
        for (let x = 0; x < w; x++) {
          const dx = x - cx, r = Math.hypot(dx, dy);
          if (r < maxR && r > 0.01) {
            const p = 1 - r / maxR, theta = p * p * twist;
            const c = Math.cos(theta), sn = Math.sin(theta);
            const sx = clamp(Math.round(cx + dx * c - dy * sn), 0, w - 1);
            const sy = clamp(Math.round(cy + dx * sn + dy * c), 0, h - 1);
            const di = (y * w + x) << 2, si = (sy * w + sx) << 2;
            out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3];
          }
        }
      }
      img.data.set(out); ctx.putImageData(img, 0, 0);
      return;
    }
    if (type === 'glitch' || type === 'rgbSplit') {
      const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s);
      const shift = Math.max(2, Math.round(minS * 0.032 * a));
      const rxOff = Math.round(Math.cos(angRad) * shift), ryOff = Math.round(Math.sin(angRad) * shift);
      for (let y = 0; y < h; y++) {
        let sliceOff = 0;
        if (type === 'glitch') {
          const band = Math.floor(y / Math.max(4, Math.round(h / 26)));
          const hash = Math.sin(band * 91.3458) * 47453.5453;
          const rnd = hash - Math.floor(hash);
          if (rnd > 0.72) sliceOff = Math.round((rnd - 0.86) * w * 0.24 * a);
        }
        for (let x = 0; x < w; x++) {
          const di = (y * w + x) << 2;
          const bx = clamp(x + sliceOff, 0, w - 1);
          const rx = clamp(bx + rxOff, 0, w - 1), ry = clamp(y + ryOff, 0, h - 1);
          const blx = clamp(bx - rxOff, 0, w - 1), bly = clamp(y - ryOff, 0, h - 1);
          out[di]     = s[(ry * w + rx) << 2];
          out[di + 1] = s[((y * w + bx) << 2) + 1];
          out[di + 2] = s[((bly * w + blx) << 2) + 2];
        }
      }
      img.data.set(out); ctx.putImageData(img, 0, 0);
      return;
    }
    if (type === 'scanline') {
      const step = Math.max(2, Math.round(minS * 0.008));
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,' + (0.14 + a * 0.44).toFixed(3) + ')';
      for (let y = 0; y < h; y += step * 2) ctx.fillRect(0, y, w, step);
      ctx.restore();
      return;
    }
    if (type === 'noise') {
      const img = ctx.getImageData(0, 0, w, h), d = img.data, amp = a * 110;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) << 2;
          if (d[i + 3] === 0) continue;
          let h1 = ((x * 374761393) ^ (y * 668265263)) >>> 0;
          h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177) >>> 0;
          const nR = (((h1 & 255) / 255) - 0.5) * amp;
          const nG = ((((h1 >>> 8) & 255) / 255) - 0.5) * amp;
          const nB = ((((h1 >>> 16) & 255) / 255) - 0.5) * amp;
          d[i] = clamp255(d[i] + nR); d[i + 1] = clamp255(d[i + 1] + nG); d[i + 2] = clamp255(d[i + 2] + nB);
        }
      }
      ctx.putImageData(img, 0, 0);
      return;
    }
    if (type === 'feather') {
      const msk = document.createElement('canvas'); msk.width = w; msk.height = h;
      try {
        const mctx = msk.getContext('2d');
        const inner = Math.max(0.18, 0.78 - a * 0.55);
        const g = mctx.createRadialGradient(w * 0.5, h * 0.5, minS * inner * 0.5, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.52);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.65, 'rgba(0,0,0,0.82)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        mctx.fillStyle = g; mctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(msk, 0, 0);
        if (!isPng) {
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
        }
        ctx.restore();
      } finally { msk.width = 0; msk.height = 0; }
      return;
    }
    if (type === 'spoiler') {
      const b = makeBlurredCopy(canvas, 35 + amt * 0.6);
      try {
        ctx.clearRect(0, 0, w, h); ctx.drawImage(b, 0, 0);
        ctx.save();
        ctx.fillStyle = 'rgba(15,23,42,' + (0.12 + a * 0.18).toFixed(3) + ')';
        ctx.fillRect(0, 0, w, h);
        const count = Math.min(2600, Math.round((w * h) / 140 * (0.35 + a * 0.9)));
        for (let k = 0; k < count; k++) {
          const rx = ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1;
          const ry = ((Math.sin(k * 78.233 + 1.3) * 28461.1353) % 1 + 1) % 1;
          const sz = Math.max(1, minS * 0.0045 * (0.4 + ((k * 37) % 10) * 0.09));
          ctx.fillStyle = (k % 5 === 0) ? 'rgba(255,255,255,0.92)' : 'rgba(226,232,240,0.68)';
          ctx.beginPath(); ctx.arc(rx * w, ry * h, sz, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      } finally { b.width = 0; b.height = 0; }
      return;
    }
    if (type === 'lightLeak') {
      const lx = w * (0.5 + Math.cos(angRad) * 0.45), ly = h * (0.5 + Math.sin(angRad) * 0.45);
      const g1 = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.hypot(w, h) * 0.72);
      g1.addColorStop(0, 'rgba(255,214,120,' + (0.68 * a).toFixed(3) + ')');
      g1.addColorStop(0.32, 'rgba(255,96,68,' + (0.46 * a).toFixed(3) + ')');
      g1.addColorStop(0.68, 'rgba(217,70,239,' + (0.18 * a).toFixed(3) + ')');
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h); ctx.restore();
      return;
    }
    if (type === 'sparkle') {
      /* 밝은 영역 샘플링 + 감성 스타버스트 입자 배치 */
      const img = ctx.getImageData(0, 0, w, h), d = img.data;
      const pts = [];
      const grid = 14, gw = w / grid, gh = h / grid;
      for (let gy = 0; gy < grid; gy++) {
        for (let gx = 0; gx < grid; gx++) {
          const px = Math.min(w - 1, Math.round((gx + 0.5) * gw));
          const py = Math.min(h - 1, Math.round((gy + 0.5) * gh));
          const i = (py * w + px) << 2;
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          pts.push({ x: px, y: py, lum });
        }
      }
      pts.sort((u, v) => v.lum - u.lum);
      const starCnt = Math.max(6, Math.round(8 + a * 26));
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let k = 0; k < Math.min(starCnt, pts.length); k++) {
        const p = pts[k], sz = minS * (0.018 + (1 - k / starCnt) * 0.042) * (0.55 + a * 0.6);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, sz);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.35, 'rgba(255,240,196,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, sz, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.65 * a + 0.25).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1, sz * 0.09); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - sz * 1.25, p.y); ctx.lineTo(p.x + sz * 1.25, p.y);
        ctx.moveTo(p.x, p.y - sz * 1.25); ctx.lineTo(p.x, p.y + sz * 1.25);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (type === 'prism') {
      const dx = Math.cos(angRad) * w * 0.5, dy = Math.sin(angRad) * h * 0.5;
      const g = ctx.createLinearGradient(w * 0.5 - dx, h * 0.5 - dy, w * 0.5 + dx, h * 0.5 + dy);
      g.addColorStop(0.0, 'rgba(255,60,120,' + (0.26 * a).toFixed(3) + ')');
      g.addColorStop(0.22, 'rgba(255,190,60,' + (0.28 * a).toFixed(3) + ')');
      g.addColorStop(0.46, 'rgba(80,240,180,' + (0.24 * a).toFixed(3) + ')');
      g.addColorStop(0.72, 'rgba(70,150,255,' + (0.28 * a).toFixed(3) + ')');
      g.addColorStop(1.0, 'rgba(180,90,255,' + (0.26 * a).toFixed(3) + ')');
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
      return;
    }
    if (type === 'lensFlare') {
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      const coreR = minS * (0.18 + a * 0.24);
      const gc = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      gc.addColorStop(0, 'rgba(255,255,245,' + (0.92 * a).toFixed(3) + ')');
      gc.addColorStop(0.25, 'rgba(255,212,132,' + (0.58 * a).toFixed(3) + ')');
      gc.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = gc; ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI * 2); ctx.fill();
      /* 아나모픽 수평 스트릭 */
      const stG = ctx.createLinearGradient(0, cy, w, cy);
      stG.addColorStop(0, 'rgba(120,200,255,0)');
      stG.addColorStop(clamp(cx / w, 0.05, 0.95), 'rgba(190,235,255,' + (0.55 * a).toFixed(3) + ')');
      stG.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = stG; ctx.fillRect(0, cy - minS * 0.012, w, minS * 0.024);
      /* 대각선 광축 고스트 링 4개 */
      const oppX = w - cx, oppY = h - cy;
      [0.32, 0.58, 0.84, 1.08].forEach((tPos, idx) => {
        const gx = cx + (oppX - cx) * tPos, gy = cy + (oppY - cy) * tPos;
        const gr = minS * (0.04 + idx * 0.028) * (0.6 + a * 0.5);
        const gg = ctx.createRadialGradient(gx, gy, gr * 0.4, gx, gy, gr);
        gg.addColorStop(0, 'rgba(255,255,255,0)');
        gg.addColorStop(0.75, idx % 2 === 0 ? 'rgba(96,210,255,' + (0.28 * a).toFixed(3) + ')' : 'rgba(255,180,110,' + (0.26 * a).toFixed(3) + ')');
        gg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
      return;
    }
    if (type === 'doubleExp') {
      const snap = document.createElement('canvas'); snap.width = w; snap.height = h;
      snap.getContext('2d').drawImage(canvas, 0, 0);
      try {
        ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.25 + a * 0.58;
        if (doubleExpImg && doubleExpImg.naturalWidth > 0) {
          const sr = doubleExpImg.naturalWidth / doubleExpImg.naturalHeight, dr = w / h;
          let sx = 0, sy = 0, sw = doubleExpImg.naturalWidth, sh = doubleExpImg.naturalHeight;
          if (sr > dr) { sw = sh * dr; sx = (doubleExpImg.naturalWidth - sw) * 0.5; }
          else { sh = sw / dr; sy = (doubleExpImg.naturalHeight - sh) * 0.5; }
          ctx.drawImage(doubleExpImg, sx, sy, sw, sh, 0, 0, w, h);
        } else {
          ctx.translate(w * 0.5 + Math.cos(angRad) * w * 0.05 * a, h * 0.5 + Math.sin(angRad) * h * 0.05 * a);
          ctx.scale(1 + a * 0.14, 1 + a * 0.14);
          ctx.drawImage(snap, -w * 0.5, -h * 0.5);
        }
        ctx.restore();
      } finally { snap.width = 0; snap.height = 0; }
      return;
    }
    if (type === 'mirrorH' || type === 'mirrorV') {
      const snap = document.createElement('canvas'); snap.width = w; snap.height = h;
      snap.getContext('2d').drawImage(canvas, 0, 0);
      try {
        ctx.save();
        if (type === 'mirrorH') {
          const hw = Math.round(w * 0.5);
          ctx.translate(w, 0); ctx.scale(-1, 1);
          ctx.drawImage(snap, 0, 0, hw, h, 0, 0, hw, h);
        } else {
          const hh = Math.round(h * 0.5);
          ctx.translate(0, h); ctx.scale(1, -1);
          ctx.drawImage(snap, 0, 0, w, hh, 0, 0, w, hh);
        }
        ctx.restore();
      } finally { snap.width = 0; snap.height = 0; }
      return;
    }
    if (type === 'focusCircle' || type === 'tiltShift' || type === 'bgBlur') {
      const b = makeBlurredCopy(canvas, 24 + amt * 0.72);
      const msk = document.createElement('canvas'); msk.width = w; msk.height = h;
      try {
        const mctx = msk.getContext('2d');
        const rad = clamp(Number(fx.radius != null ? fx.radius : 0.35), 0.12, 0.78);
        if (type === 'focusCircle' || type === 'bgBlur') {
          const rIn = minS * rad * (type === 'bgBlur' ? 0.62 : 0.55);
          const rOut = minS * Math.min(0.95, rad * 1.45 + 0.18);
          mctx.save();
          if (type === 'bgBlur') { mctx.translate(cx, cy); mctx.scale(0.86, 1.16); mctx.translate(-cx, -cy); }
          const g = mctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(1, 'rgba(0,0,0,1)');
          mctx.fillStyle = g; mctx.fillRect(-w, -h, w * 3, h * 3);
          mctx.restore();
        } else {
          /* 틸트시프트 선형 밴드 */
          mctx.save();
          mctx.translate(cx, cy); mctx.rotate(angRad);
          const band = minS * rad * 0.55, fade = minS * 0.28;
          const g = mctx.createLinearGradient(0, -band - fade, 0, band + fade);
          g.addColorStop(0, 'rgba(0,0,0,1)');
          g.addColorStop(0.32, 'rgba(0,0,0,0)');
          g.addColorStop(0.68, 'rgba(0,0,0,0)');
          g.addColorStop(1, 'rgba(0,0,0,1)');
          mctx.fillStyle = g; mctx.fillRect(-w * 2, -h * 2, w * 4, h * 4);
          mctx.restore();
        }
        const bctx = b.getContext('2d');
        bctx.save(); bctx.globalCompositeOperation = 'destination-in'; bctx.drawImage(msk, 0, 0); bctx.restore();
        ctx.drawImage(b, 0, 0);
      } finally { b.width = 0; b.height = 0; msk.width = 0; msk.height = 0; }
      return;
    }
    if ((type === 'pageCurl' || type === 'tornEdge') && window.FilterEngine) {
      window.FilterEngine.applyAll(canvas, { tone: 'none', grain: 0, blur: 0, vignette: 0, decor: type, curlCorner: (cfg && cfg.curlCorner) || 'br', decorAmt: amt }, isPng);
    }
  }

  /* 손가락 부분 효과 브러시(모자이크 / 흐림 / 지우개) */
  function applyBrushEffects(canvas, strokes) {
    if (!Array.isArray(strokes) || !strokes.length) return;
    const w = canvas.width, h = canvas.height, minS = Math.min(w, h);
    const hasMosaic = strokes.some((s) => s && s.mode === 'mosaic');
    const hasBlur = strokes.some((s) => s && s.mode === 'blur');
    if (!hasMosaic && !hasBlur) return;

    const applyMode = (mode) => {
      let maxAmt = 55;
      strokes.forEach((s) => { if (s && s.mode === mode && Number(s.amt) > maxAmt) maxAmt = Number(s.amt); });
      const fxC = mode === 'mosaic' ? makeMosaicCopy(canvas, maxAmt, 0) : makeBlurredCopy(canvas, maxAmt);
      const msk = document.createElement('canvas'); msk.width = w; msk.height = h;
      try {
        const mctx = msk.getContext('2d');
        let painted = false;
        for (let i = 0; i < strokes.length; i++) {
          const st = strokes[i];
          if (!st || !Array.isArray(st.pts) || !st.pts.length) continue;
          if (st.mode !== mode && st.mode !== 'erase') continue;
          if (st.mode === mode) painted = true;
          const rad = Math.max(6, (Number(st.r) || 0.06) * minS);
          mctx.save();
          mctx.globalCompositeOperation = st.mode === 'erase' ? 'destination-out' : 'source-over';
          for (let p = 0; p < st.pts.length; p++) {
            const px = st.pts[p].x * w, py = st.pts[p].y * h;
            const g = mctx.createRadialGradient(px, py, rad * 0.45, px, py, rad);
            g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
            mctx.fillStyle = g; mctx.beginPath(); mctx.arc(px, py, rad, 0, Math.PI * 2); mctx.fill();
          }
          mctx.restore();
        }
        if (painted) {
          const fctx = fxC.getContext('2d');
          fctx.save(); fctx.globalCompositeOperation = 'destination-in'; fctx.drawImage(msk, 0, 0); fctx.restore();
          canvas.getContext('2d').drawImage(fxC, 0, 0);
        }
      } finally { fxC.width = 0; fxC.height = 0; msk.width = 0; msk.height = 0; }
    };

    if (hasMosaic) applyMode('mosaic');
    if (hasBlur) applyMode('blur');
  }

  function applyEffects(canvas, cfg, isPng, doubleExpImg) {
    if (!canvas || !cfg) return canvas;
    const fx = cfg.fx || {};
    /* 기존 v1.9.0 단독 blur/decor 하위 호환 */
    if ((!fx.type || fx.type === 'none') && (Number(cfg.blur) || 0) > 0) {
      applyMainEffect(canvas, { type: 'blur', amt: cfg.blur }, cfg, isPng, doubleExpImg);
    }
    if (fx.type && fx.type !== 'none' && (Number(fx.amt) || 0) > 0) {
      applyMainEffect(canvas, fx, cfg, isPng, doubleExpImg);
    }
    if (Array.isArray(fx.brushStrokes) && fx.brushStrokes.length > 0) {
      applyBrushEffects(canvas, fx.brushStrokes);
    }
    if (cfg.decor && cfg.decor !== 'none' && (Number(cfg.decorAmt) || 0) > 0 && fx.type !== cfg.decor && window.FilterEngine) {
      window.FilterEngine.applyAll(canvas, { tone: 'none', grain: 0, blur: 0, vignette: 0, decor: cfg.decor, curlCorner: cfg.curlCorner || 'br', decorAmt: cfg.decorAmt }, isPng);
    }
    return canvas;
  }

  /* =========================================================================
   * 3. 4.고급 테두리 14종 + 그림자 + 둥근모서리 + 날짜스탬프 렌더러
   * ========================================================================= */
  function formatTodayStamp() {
    const d = new Date();
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    return "'" + String(y).slice(-2) + ' ' + m + ' ' + dd;
  }

  function drawDateStamp(c, x, y, w, h, b) {
    if (!b || !b.stampPos || b.stampPos === 'none') return;
    const txt = (b.stampText && String(b.stampText).trim()) || formatTodayStamp();
    const minS = Math.min(w, h), fpx = Math.max(11, Math.round(minS * 0.044));
    const padX = Math.max(10, minS * 0.045), padY = Math.max(10, minS * 0.045);
    const pos = b.stampPos;
    const tx = (pos === 'tl' || pos === 'bl') ? (x + padX) : (x + w - padX);
    const ty = (pos === 'tl' || pos === 'tr') ? (y + padY) : (y + h - padY);
    c.save();
    c.font = '700 ' + fpx + 'px "JetBrains Mono", monospace';
    c.textAlign = (pos === 'tl' || pos === 'bl') ? 'left' : 'right';
    c.textBaseline = (pos === 'tl' || pos === 'tr') ? 'top' : 'bottom';
    c.shadowColor = b.stampColor || '#ff6a00';
    c.shadowBlur = Math.max(3, fpx * 0.35);
    c.fillStyle = b.stampColor || '#ff8a2b';
    c.fillText(txt, tx, ty);
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,244,214,0.85)';
    c.fillText(txt, tx, ty);
    c.restore();
  }

  function drawProBorderOnCtx(c, b, x, y, w, h) {
    if (!b) return;
    const style = b.style || 'none';
    const minS = Math.min(w, h);
    const bw = Math.max(1.5, ((Number(b.width) || 6) / 300) * minS);
    const col = b.color || '#ffffff', col2 = b.color2 || '#f59e0b';

    /* 그림자(내부 프레임 입체 그림자) */
    if ((Number(b.shadow) || 0) > 0) {
      const sh = clamp(Number(b.shadow) || 0, 0, 100) / 100;
      const spread = Math.max(6, minS * (0.04 + sh * 0.08));
      c.save();
      c.strokeStyle = 'rgba(0,0,0,' + (0.28 + sh * 0.42).toFixed(3) + ')';
      c.lineWidth = spread;
      c.shadowColor = 'rgba(0,0,0,' + (0.45 + sh * 0.4).toFixed(3) + ')';
      c.shadowBlur = spread * 1.1;
      c.strokeRect(x - spread * 0.45, y - spread * 0.45, w + spread * 0.9, h + spread * 0.9);
      c.restore();
    }

    if (style !== 'none' && style !== 'round') {
      c.save();
      if (style === 'solid') {
        c.strokeStyle = col; c.lineWidth = bw; c.strokeRect(x + bw * 0.5, y + bw * 0.5, w - bw, h - bw);
      } else if (style === 'bold') {
        const lw = bw * 2.1; c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(x + lw * 0.5, y + lw * 0.5, w - lw, h - lw);
      } else if (style === 'double') {
        const o = Math.max(1.5, bw * 0.72), g = Math.max(2, bw * 0.85), inn = Math.max(1.2, bw * 0.42);
        c.strokeStyle = col; c.lineWidth = o; c.strokeRect(x + o * 0.5 + 1, y + o * 0.5 + 1, w - o - 2, h - o - 2);
        const off = o + g + inn * 0.5 + 1; c.lineWidth = inn; c.strokeRect(x + off, y + off, Math.max(4, w - off * 2), Math.max(4, h - off * 2));
      } else if (style === 'dashed') {
        c.strokeStyle = col; c.lineWidth = bw; c.setLineDash([bw * 2.4, bw * 1.4]); c.strokeRect(x + bw * 0.8, y + bw * 0.8, w - bw * 1.6, h - bw * 1.6);
      } else if (style === 'whiteFrame' || style === 'polaroid') {
        const isPol = (style === 'polaroid');
        const mat = Math.max(bw * 1.8, minS * (isPol ? 0.048 : 0.032));
        const bot = mat * (isPol ? 3.2 : 1.65);
        c.fillStyle = isPol ? '#fdfbf7' : col;
        c.beginPath(); c.rect(x, y, w, h); c.rect(x + mat, y + mat, Math.max(4, w - mat * 2), Math.max(4, h - mat - bot)); c.fill('evenodd');
        c.strokeStyle = isLightColor(isPol ? '#fdfbf7' : col) ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.28)';
        c.lineWidth = Math.max(1, minS * 0.003);
        c.strokeRect(x + mat, y + mat, Math.max(4, w - mat * 2), Math.max(4, h - mat - bot));
      } else if (style === 'classicFrame') {
        const m = Math.max(bw * 1.7, minS * 0.032);
        c.fillStyle = col; c.beginPath(); c.rect(x, y, w, h); c.rect(x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2)); c.fill('evenodd');
        c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = Math.max(1.5, m * 0.18); c.beginPath(); c.moveTo(x + w, y + 1); c.lineTo(x + 1, y + 1); c.lineTo(x + 1, y + h); c.stroke();
        c.strokeStyle = 'rgba(15,23,42,0.45)'; c.beginPath(); c.moveTo(x + w - 1, y + 1); c.lineTo(x + w - 1, y + h - 1); c.lineTo(x + 1, y + h - 1); c.stroke();
        c.strokeStyle = isLightColor(col) ? 'rgba(180,130,45,0.8)' : 'rgba(253,224,71,0.85)'; c.lineWidth = Math.max(1.2, m * 0.14);
        c.strokeRect(x + m * 0.68, y + m * 0.68, Math.max(4, w - m * 1.36), Math.max(4, h - m * 1.36));
      } else if (style === 'filmStrip') {
        const bar = Math.max(bw * 2.1, minS * 0.072);
        c.fillStyle = '#141518';
        c.fillRect(x, y, w, bar); c.fillRect(x, y + h - bar, w, bar);
        c.fillRect(x, y, bar * 0.28, h); c.fillRect(x + w - bar * 0.28, y, bar * 0.28, h);
        const hw = bar * 0.40, hh = bar * 0.50, step = hw * 1.95;
        c.fillStyle = '#f1f5f9';
        for (let px = x + bar * 0.4; px < x + w - hw; px += step) {
          drawRoundRectPath(c, px, y + (bar - hh) * 0.5, hw, hh, hw * 0.22); c.fill();
          drawRoundRectPath(c, px, y + h - bar + (bar - hh) * 0.5, hw, hh, hw * 0.22); c.fill();
        }
        c.fillStyle = '#f59e0b'; c.font = '700 ' + Math.max(7, Math.round(bar * 0.26)) + 'px monospace';
        c.textAlign = 'right'; c.textBaseline = 'bottom';
        c.fillText('KODAK 400 · 36A', x + w - bar * 0.45, y + bar * 0.26);
      } else if (style === 'gradient') {
        const m = Math.max(bw * 1.9, minS * 0.042);
        const gr = c.createLinearGradient(x, y, x + w, y + h);
        gr.addColorStop(0, col); gr.addColorStop(1, col2);
        c.fillStyle = gr;
        c.beginPath(); c.rect(x, y, w, h); c.rect(x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2)); c.fill('evenodd');
      } else if (style === 'patternDots' || style === 'patternCheck') {
        const m = Math.max(bw * 2.1, minS * 0.052);
        c.beginPath(); c.rect(x, y, w, h); c.rect(x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2)); c.clip('evenodd');
        c.fillStyle = col; c.fillRect(x, y, w, h);
        const cell = Math.max(8, Math.round(m * 0.55));
        c.fillStyle = col2;
        if (style === 'patternDots') {
          for (let py = y; py < y + h + cell; py += cell) {
            for (let px = x; px < x + w + cell; px += cell) {
              c.beginPath(); c.arc(px + ((Math.round((py - y) / cell) % 2) ? cell * 0.5 : 0), py, cell * 0.24, 0, Math.PI * 2); c.fill();
            }
          }
        } else {
          c.globalAlpha = 0.42;
          for (let py = y; py < y + h + cell; py += cell) {
            for (let px = x; px < x + w + cell; px += cell) {
              if (((Math.floor((px - x) / cell) + Math.floor((py - y) / cell)) % 2) === 0) c.fillRect(px, py, cell, cell);
            }
          }
        }
      } else if (style === 'fabric') {
        const m = Math.max(bw * 2.2, minS * 0.056);
        c.save();
        c.beginPath(); c.rect(x, y, w, h); c.rect(x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2)); c.clip('evenodd');
        c.fillStyle = col; c.fillRect(x, y, w, h);
        /* 리넨 직조 가로/세로 텍스처 */
        const step = Math.max(3, Math.round(minS * 0.008));
        c.strokeStyle = isLightColor(col) ? 'rgba(100,82,62,0.14)' : 'rgba(255,255,255,0.14)';
        c.lineWidth = 1;
        for (let py = y; py < y + h; py += step) { c.beginPath(); c.moveTo(x, py); c.lineTo(x + w, py); c.stroke(); }
        for (let px = x; px < x + w; px += step) { c.beginPath(); c.moveTo(px, y); c.lineTo(px, y + h); c.stroke(); }
        c.restore();
        /* 바느질 스티치 라인 */
        const stOff = m * 0.62;
        c.strokeStyle = col2 || (isLightColor(col) ? '#8b6f4e' : '#f8fafc');
        c.lineWidth = Math.max(1.2, minS * 0.004);
        c.setLineDash([Math.max(4, minS * 0.014), Math.max(3, minS * 0.01)]);
        c.strokeRect(x + stOff, y + stOff, Math.max(4, w - stOff * 2), Math.max(4, h - stOff * 2));
      }
      c.restore();
    }

    drawDateStamp(c, x, y, w, h, b);
  }

  function applyRoundClipToCanvas(canvas, radiusVal, isPng) {
    const rVal = clamp(Number(radiusVal) || 0, 0, 50);
    if (!canvas || rVal <= 0) return canvas;
    const w = canvas.width, h = canvas.height, rad = Math.min(w, h) * 0.5 * (rVal / 50);
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    drawRoundRectPath(ctx, 0, 0, w, h, rad);
    ctx.fillStyle = '#000'; ctx.fill();
    if (!isPng) {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    return canvas;
  }

  function summarize(cfg, border) {
    const parts = [];
    if (cfg && hasGeoActive(cfg.geo)) parts.push('자르기·회전');
    if (cfg && cfg.fx && cfg.fx.type && cfg.fx.type !== 'none' && cfg.fx.amt > 0) parts.push(FX_NAME_MAP[cfg.fx.type] || cfg.fx.type);
    if (cfg && cfg.fx && Array.isArray(cfg.fx.brushStrokes) && cfg.fx.brushStrokes.length) parts.push('부분효과');
    if (border && hasBorderActive(border)) parts.push(BORDER_NAME_MAP[border.style] || '테두리');
    return parts.length ? parts.join('·') : '없음';
  }

  return {
    CROP_ASPECTS, EFFECT_GROUPS, BORDER_STYLES, FX_NAME_MAP, BORDER_NAME_MAP,
    defaultGeo, defaultFx, defaultBorder,
    hasGeoActive, hasFxActive, hasBorderActive,
    computeAspectCropRect, applyGeometry,
    applyEffects, drawProBorderOnCtx, applyRoundClipToCanvas,
    drawRoundRectPath, formatTodayStamp, summarize
  };
})();
