/* =========================================================================
 * PicBox v2.5.0 · ProEffects & Geometry & 15+1 ProBorder Engine
 * ========================================================================= */
window.ProEffects = (function () {
  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const clamp255 = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));
  const POST_FX_TYPES = new Set(['pageCurl', 'tornEdge']);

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
        { id: 'blur', name: '흐림' }, { id: 'scatter', name: '흐트림' },
        { id: 'mosaic', name: '모자이크' }, { id: 'pixelate', name: '픽셀화' },
        { id: 'motionBlur', name: '모션흐림' }, { id: 'zoomBlur', name: '줌흐림' }
      ]
    },
    {
      id: 'distort', label: '왜곡·장식 (9)',
      items: [
        { id: 'wave', name: '물결' }, { id: 'swirl', name: '회오리' },
        { id: 'glitch', name: '글리치' }, { id: 'scanline', name: '스캔라인' },
        { id: 'noise', name: '노이즈' }, { id: 'feather', name: '페더' },
        { id: 'spoiler', name: '스포일러' }, { id: 'pageCurl', name: '3D구부림' },
        { id: 'tornEdge', name: '찢김효과' }
      ]
    },
    {
      id: 'light', label: '빛 (4)',
      items: [
        { id: 'lightLeak', name: '빛번짐' }, { id: 'sparkle', name: '반짝이' },
        { id: 'prism', name: '프리즘빛' }, { id: 'lensFlare', name: '렌즈플레어' }
      ]
    },
    {
      id: 'blend', label: '합성 (4)',
      items: [
        { id: 'doubleExp', name: '이중노출' }, { id: 'mirrorH', name: '좌우대칭' },
        { id: 'mirrorV', name: '상하대칭' }, { id: 'rgbSplit', name: 'RGB색번짐' }
      ]
    },
    {
      id: 'focus', label: '포커스 (3)',
      items: [
        { id: 'focusCircle', name: '원형포커스' }, { id: 'tiltShift', name: '틸트시프트' },
        { id: 'bgBlur', name: '배경흐림' }
      ]
    }
  ]);

  const BORDER_STYLES = Object.freeze([
    { id: 'none',         name: '없음',       cat: 'all' },
    { id: 'solid',        name: '단색',       cat: 'basic' },
    { id: 'double',       name: '이중선',     cat: 'basic' },
    { id: 'round',        name: '둥근/원',    cat: 'basic' },
    { id: 'dashed',       name: '점선',       cat: 'basic' },
    { id: 'polaroid',     name: '폴라로이드', cat: 'photo' },
    { id: 'filmStrip',    name: '필름',       cat: 'photo' },
    { id: 'vintagePaper', name: '빈티지',     cat: 'photo' },
    { id: 'matFrame',     name: '액자',       cat: 'photo' },
    { id: 'shadowCard',   name: '그림자카드', cat: 'effect' },
    { id: 'bevel',        name: '베벨',       cat: 'effect' },
    { id: 'neonGlow',     name: '네온빛',     cat: 'effect' },
    { id: 'vignetteFade', name: '비네팅',     cat: 'effect' },
    { id: 'gradient',     name: '그라데이션', cat: 'decor' },
    { id: 'cornerDecor',  name: '모서리',     cat: 'decor' },
    { id: 'pattern',      name: '패턴',       cat: 'decor' },
    { id: 'fabric',       name: '천조각',     cat: 'decor' }
  ]);

  const GRADIENT_PRESETS = Object.freeze([
    { id: 'sunset',  name: '노을',   c1: '#ff5f6d', c2: '#ffc371' },
    { id: 'aurora',  name: '오로라', c1: '#00c9ff', c2: '#92fe9d' },
    { id: 'pastel',  name: '파스텔', c1: '#fbc2eb', c2: '#a6c1ee' },
    { id: 'metal',   name: '금속',   c1: '#d7dde8', c2: '#4b5563' },
    { id: 'rainbow', name: '무지개', c1: '#ff3b30', c2: '#5856d6', stops: ['#ff3b30','#ff9500','#ffcc00','#34c759','#007aff','#5856d6'] },
    { id: 'ocean',   name: '바다',   c1: '#2193b0', c2: '#6dd5ed' },
    { id: 'sakura',  name: '벚꽃',   c1: '#ff9a9e', c2: '#fecfef' },
    { id: 'forest',  name: '숲',     c1: '#134e5e', c2: '#71b280' }
  ]);

  const FX_NAME_MAP = (function () { const m = { none: '없음' }; EFFECT_GROUPS.forEach((g) => g.items.forEach((it) => { m[it.id] = it.name; })); return m; })();
  const BORDER_NAME_MAP = (function () { const m = {}; BORDER_STYLES.forEach((b) => { m[b.id] = b.name; }); return m; })();

  function defaultGeo() { return { rot90: 0, fineRot: 0, flipH: false, flipV: false, aspect: 'orig', cropRect: { x: 0, y: 0, w: 1, h: 1 } }; }
  function defaultFx() { return { type: 'none', amt: 50, angle: 0, cx: 0.5, cy: 0.5, radius: 0.35, doubleExpUrl: '', brushMode: 'none', brushAmt: 55, brushStrokes: [] }; }
  function defaultBorder() {
    return {
      style: 'none', color: '#ffffff', color2: '#f59e0b', bgColor: '#ffffff',
      width: 12, radius: 0, shadow: 0,
      pos: 'inside', perSide: false, wTop: 12, wRight: 12, wBottom: 12, wLeft: 12,
      dblMode: 'thickThin', innerWidth: 4, dblGap: 6,
      roundShape: 'rect', roundBgMode: 'transparent',
      dashKind: 'dashed', dashLen: 12, dashGap: 8, dashCap: 'butt',
      polBotRatio: 3.0, polText: '', polFont: "'Nanum Pen Script', cursive", polFontSize: 22, polTextColor: '#334155', polAlign: 'center', polTilt: 0,
      filmColor: '#161618', filmHoleShape: 'round', filmHoleSize: 50, filmHoleGap: 50, filmOrient: 'h', filmNumOn: true, filmNumText: '12A',
      vpPaper: '#f5eedc', vpRough: 35, vpNoise: 35, vpStain: 30, vpFade: 18,
      matWidth: 16, frameMat: 'darkWood', matInnerShadow: true,
      scPad: 14, scBlur: 24, scAngle: 135, scDist: 12, scColor: '#0f172a', scAlpha: 45, scBgMode: 'white',
      bvLight: 'tl', bvInvert: false, bvMetal: 'none',
      ngRadius: 24, ngPower: 75, ngMode: 'double', ngBlink: false,
      vfRange: 35, vfPower: 75, vfShape: 'rect',
      gradDir: 'diag', gradPreset: 'custom',
      cdKind: 'bracket', cdSize: 24, cdOutline: false,
      patKind: 'stamp', patSize: 20,
      stampPos: 'none', stampText: '', stampColor: '#ff7b24'
    };
  }

  function hasGeoActive(geo) {
    if (!geo) return false;
    const r = geo.cropRect || { x: 0, y: 0, w: 1, h: 1 };
    const cropped = Math.abs(r.x) > 0.002 || Math.abs(r.y) > 0.002 || Math.abs(r.w - 1) > 0.002 || Math.abs(r.h - 1) > 0.002;
    return !!(geo.rot90 || Math.abs(Number(geo.fineRot) || 0) > 0.05 || geo.flipH || geo.flipV || cropped);
  }
  function hasPostDecorActive(cfg) {
    if (!cfg) return false;
    const fx = cfg.fx || {};
    if (POST_FX_TYPES.has(fx.type) && (Number(fx.amt) || 0) > 0) return true;
    if (Array.isArray(cfg.fxStack) && cfg.fxStack.some((it) => it && POST_FX_TYPES.has(it.type) && (Number(it.amt) || 0) > 0)) return true;
    if (cfg.decor && cfg.decor !== 'none' && (Number(cfg.decorAmt) || 0) > 0) return true;
    return false;
  }
  function hasFxActive(cfg) {
    if (!cfg) return false;
    const fx = cfg.fx || {};
    const hasStack = Array.isArray(cfg.fxStack) && cfg.fxStack.some((it) => it && it.type && it.type !== 'none' && (Number(it.amt) || 0) > 0);
    return !!(hasStack || (fx.type && fx.type !== 'none' && (Number(fx.amt) || 0) > 0) || (Array.isArray(fx.brushStrokes) && fx.brushStrokes.length > 0) || (Number(cfg.blur) || 0) > 0 || hasPostDecorActive(cfg));
  }
  function hasBorderActive(b) {
    if (!b) return false;
    return (b.style && b.style !== 'none') || (Number(b.radius) || 0) > 0 || (Number(b.shadow) || 0) > 0 || (b.stampPos && b.stampPos !== 'none');
  }

  function addRoundRectSubpath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    if (rr <= 0.4) { c.rect(x, y, w, h); return; }
    c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }
  function drawRoundRectPath(c, x, y, w, h, r) { c.beginPath(); addRoundRectSubpath(c, x, y, w, h, r); }
  function strokeBoxOrRound(c, x, y, w, h, r) { if (r > 0.5) { drawRoundRectPath(c, x, y, w, h, r); c.stroke(); } else c.strokeRect(x, y, w, h); }

  function isLightColor(hex) {
    const m = String(hex || '').replace('#', ''); if (m.length !== 6) return false;
    return (parseInt(m.slice(0, 2), 16) * 0.299 + parseInt(m.slice(2, 4), 16) * 0.587 + parseInt(m.slice(4, 6), 16) * 0.114) > 168;
  }
  function hexToRgba(hex, a) {
    const m = String(hex || '#000000').replace('#', '');
    if (m.length !== 6) return 'rgba(0,0,0,' + a + ')';
    return 'rgba(' + parseInt(m.slice(0, 2), 16) + ',' + parseInt(m.slice(2, 4), 16) + ',' + parseInt(m.slice(4, 6), 16) + ',' + a + ')';
  }
  function shadeHex(hex, delta) {
    const m = String(hex || '#cccccc').replace('#', ''); if (m.length !== 6) return hex;
    return '#' + [0, 2, 4].map((i) => clamp255(parseInt(m.slice(i, i + 2), 16) + delta).toString(16).padStart(2, '0')).join('');
  }

  function computeAspectCropRect(w, h, ratio) {
    if (!(ratio > 0) || !(w > 0 && h > 0)) return { x: 0, y: 0, w: 1, h: 1 };
    const cur = w / h; if (Math.abs(cur - ratio) < 0.002) return { x: 0, y: 0, w: 1, h: 1 };
    if (cur > ratio) { const nw = ratio / cur; return { x: (1 - nw) * 0.5, y: 0, w: nw, h: 1 }; }
    const nh = cur / ratio; return { x: 0, y: (1 - nh) * 0.5, w: 1, h: nh };
  }

  function applyGeometry(srcCanvas, geo, fillWhite) {
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) return srcCanvas;
    const g = Object.assign(defaultGeo(), geo || {}); if (!hasGeoActive(g)) return srcCanvas;
    const sw = srcCanvas.width, sh = srcCanvas.height;
    const rot90 = (((Math.round(Number(g.rot90) || 0) % 360) + 360) % 360), swap90 = (rot90 === 90 || rot90 === 270);
    const rw = swap90 ? sh : sw, rh = swap90 ? sw : sh;
    const rotC = document.createElement('canvas'); rotC.width = rw; rotC.height = rh;
    try {
      const rctx = rotC.getContext('2d'); if (fillWhite) { rctx.fillStyle = '#ffffff'; rctx.fillRect(0, 0, rw, rh); }
      rctx.imageSmoothingEnabled = true; rctx.imageSmoothingQuality = 'high';
      const fineRad = (clamp(Number(g.fineRot) || 0, -45, 45) * Math.PI) / 180;
      const absC = Math.abs(Math.cos(fineRad)), absS = Math.abs(Math.sin(fineRad));
      const fitScale = fineRad !== 0 ? Math.max((absC * rw + absS * rh) / rw, (absS * rw + absC * rh) / rh) : 1;
      rctx.save(); rctx.translate(rw * 0.5, rh * 0.5);
      if (fineRad !== 0) { rctx.scale(fitScale, fitScale); rctx.rotate(fineRad); }
      rctx.scale(g.flipH ? -1 : 1, g.flipV ? -1 : 1);
      if (rot90 !== 0) rctx.rotate((rot90 * Math.PI) / 180);
      rctx.drawImage(srcCanvas, -sw * 0.5, -sh * 0.5, sw, sh); rctx.restore();
      const cr = g.cropRect || { x: 0, y: 0, w: 1, h: 1 };
      const cx = clamp(Number(cr.x) || 0, 0, 0.95), cy = clamp(Number(cr.y) || 0, 0, 0.95);
      const cw = clamp(Number(cr.w) || 1, 0.05, 1 - cx), ch = clamp(Number(cr.h) || 1, 0.05, 1 - cy);
      const px = Math.round(cx * rw), py = Math.round(cy * rh), pw = Math.max(16, Math.round(cw * rw)), ph = Math.max(16, Math.round(ch * rh));
      const out = document.createElement('canvas'); out.width = pw; out.height = ph;
      const octx = out.getContext('2d'); if (fillWhite) { octx.fillStyle = '#ffffff'; octx.fillRect(0, 0, pw, ph); }
      octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high'; octx.drawImage(rotC, px, py, pw, ph, 0, 0, pw, ph);
      return out;
    } finally { rotC.width = 0; rotC.height = 0; }
  }

  function makeBlurredCopy(srcCanvas, strengthPct) {
    const w = srcCanvas.width, h = srcCanvas.height, a = clamp(Number(strengthPct) || 0, 1, 100) / 100;
    const div = 1.5 + a * 18, sw = Math.max(8, Math.round(w / div)), sh = Math.max(8, Math.round(h / div));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    try {
      const tctx = tmp.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high'; tctx.drawImage(srcCanvas, 0, 0, sw, sh);
      const tmp2 = document.createElement('canvas'); tmp2.width = Math.max(8, Math.round(sw * 0.82)); tmp2.height = Math.max(8, Math.round(sh * 0.82));
      try { const t2 = tmp2.getContext('2d'); t2.imageSmoothingEnabled = true; t2.imageSmoothingQuality = 'high'; t2.drawImage(tmp, 0, 0, tmp2.width, tmp2.height); const octx = out.getContext('2d'); octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high'; octx.drawImage(tmp2, 0, 0, w, h); } finally { tmp2.width = 0; tmp2.height = 0; }
      return out;
    } finally { tmp.width = 0; tmp.height = 0; }
  }
  function makeMosaicCopy(srcCanvas, strengthPct, quantizeLevels) {
    const w = srcCanvas.width, h = srcCanvas.height, a = clamp(Number(strengthPct) || 0, 1, 100) / 100;
    const blockPx = Math.max(3, Math.min(w, h) * (0.01 + a * 0.068));
    const sw = Math.max(4, Math.round(w / blockPx)), sh = Math.max(4, Math.round(h / blockPx));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    try {
      const tctx = tmp.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'medium'; tctx.drawImage(srcCanvas, 0, 0, sw, sh);
      if (quantizeLevels > 0) { const img = tctx.getImageData(0, 0, sw, sh), d = img.data, step = 255 / quantizeLevels; for (let i = 0; i < d.length; i += 4) { d[i] = clamp255(Math.round(d[i] / step) * step); d[i + 1] = clamp255(Math.round(d[i + 1] / step) * step); d[i + 2] = clamp255(Math.round(d[i + 2] / step) * step); } tctx.putImageData(img, 0, 0); }
      const octx = out.getContext('2d'); octx.imageSmoothingEnabled = false; octx.drawImage(tmp, 0, 0, w, h); return out;
    } finally { tmp.width = 0; tmp.height = 0; }
  }

  function applyMainEffect(canvas, fx, cfg, isPng, doubleExpImg) {
    const type = fx && fx.type ? fx.type : 'none', amt = clamp(Number(fx && fx.amt) || 0, 0, 100);
    if (type === 'none' || amt <= 0 || POST_FX_TYPES.has(type)) return;
    const w = canvas.width, h = canvas.height, minS = Math.min(w, h), a = amt / 100, ctx = canvas.getContext('2d');
    const cx = clamp(Number(fx.cx != null ? fx.cx : 0.5), 0.05, 0.95) * w, cy = clamp(Number(fx.cy != null ? fx.cy : 0.5), 0.05, 0.95) * h;
    const angRad = ((Number(fx.angle) || 0) * Math.PI) / 180;

    if (type === 'blur') { const b = makeBlurredCopy(canvas, amt); try { ctx.clearRect(0, 0, w, h); ctx.drawImage(b, 0, 0); } finally { b.width = 0; b.height = 0; } return; }
    if (type === 'mosaic' || type === 'pixelate') { const m = makeMosaicCopy(canvas, amt, type === 'pixelate' ? 6 : 0); try { ctx.clearRect(0, 0, w, h); ctx.drawImage(m, 0, 0); } finally { m.width = 0; m.height = 0; } return; }
    if (type === 'motionBlur') { const snap = document.createElement('canvas'); snap.width = w; snap.height = h; snap.getContext('2d').drawImage(canvas, 0, 0); try { const dist = minS * 0.08 * a, taps = 11, dx = Math.cos(angRad) * dist, dy = Math.sin(angRad) * dist; ctx.save(); for (let k = 0; k < taps; k++) { const f = (k / (taps - 1)) - 0.5; ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(snap, f * dx, f * dy); } ctx.restore(); } finally { snap.width = 0; snap.height = 0; } return; }
    if (type === 'zoomBlur') { const snap = document.createElement('canvas'); snap.width = w; snap.height = h; snap.getContext('2d').drawImage(canvas, 0, 0); try { const taps = 10, maxZoom = 1 + a * 0.24; ctx.save(); for (let k = 1; k <= taps; k++) { const sc = 1 + (maxZoom - 1) * (k / taps); ctx.globalAlpha = 0.26 * (1 - k / (taps + 2)); ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy); ctx.drawImage(snap, 0, 0); ctx.restore(); } ctx.restore(); } finally { snap.width = 0; snap.height = 0; } return; }
    if (type === 'scatter') { const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s), rad = Math.max(2, Math.round(minS * 0.045 * a)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let h1 = ((x * 374761393) ^ (y * 668265263)) >>> 0; h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177) >>> 0; const h2 = Math.imul(h1 ^ (h1 >>> 16), 2246822519) >>> 0; const ox = clamp(x + Math.round((((h1 & 255) / 255) * 2 - 1) * rad), 0, w - 1), oy = clamp(y + Math.round((((h2 & 255) / 255) * 2 - 1) * rad), 0, h - 1); const di = (y * w + x) << 2, si = (oy * w + ox) << 2; out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3]; } img.data.set(out); ctx.putImageData(img, 0, 0); return; }
    if (type === 'wave') { const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s), amp = minS * 0.035 * a, freq = (Math.PI * 2 * (3 + a * 4)) / h; for (let y = 0; y < h; y++) { const dx = Math.sin(y * freq) * amp; for (let x = 0; x < w; x++) { const dy = Math.cos(x * freq * 0.7) * amp * 0.45, sx = clamp(Math.round(x + dx), 0, w - 1), sy = clamp(Math.round(y + dy), 0, h - 1), di = (y * w + x) << 2, si = (sy * w + sx) << 2; out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3]; } } img.data.set(out); ctx.putImageData(img, 0, 0); return; }
    if (type === 'swirl') { const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s), maxR = minS * 0.48, twist = a * 3.8; for (let y = 0; y < h; y++) { const dy = y - cy; for (let x = 0; x < w; x++) { const dx = x - cx, r = Math.hypot(dx, dy); if (r < maxR && r > 0.01) { const p = 1 - r / maxR, th = p * p * twist, c = Math.cos(th), sn = Math.sin(th), sx = clamp(Math.round(cx + dx * c - dy * sn), 0, w - 1), sy = clamp(Math.round(cy + dx * sn + dy * c), 0, h - 1), di = (y * w + x) << 2, si = (sy * w + sx) << 2; out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3]; } } } img.data.set(out); ctx.putImageData(img, 0, 0); return; }
    if (type === 'glitch' || type === 'rgbSplit') { const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s), shift = Math.max(2, Math.round(minS * 0.032 * a)); const rxOff = Math.round(Math.cos(angRad) * shift), ryOff = Math.round(Math.sin(angRad) * shift); for (let y = 0; y < h; y++) { let sliceOff = 0; if (type === 'glitch') { const band = Math.floor(y / Math.max(4, Math.round(h / 26))), hash = Math.sin(band * 91.3458) * 47453.5453, rnd = hash - Math.floor(hash); if (rnd > 0.72) sliceOff = Math.round((rnd - 0.86) * w * 0.24 * a); } for (let x = 0; x < w; x++) { const di = (y * w + x) << 2, bx = clamp(x + sliceOff, 0, w - 1); out[di] = s[(clamp(y + ryOff, 0, h - 1) * w + clamp(bx + rxOff, 0, w - 1)) << 2]; out[di + 1] = s[((y * w + bx) << 2) + 1]; out[di + 2] = s[((clamp(y - ryOff, 0, h - 1) * w + clamp(bx - rxOff, 0, w - 1)) << 2) + 2]; } } img.data.set(out); ctx.putImageData(img, 0, 0); return; }
    if (type === 'scanline') { const step = Math.max(2, Math.round(minS * 0.008)); ctx.save(); ctx.fillStyle = 'rgba(0,0,0,' + (0.14 + a * 0.44).toFixed(3) + ')'; for (let y = 0; y < h; y += step * 2) ctx.fillRect(0, y, w, step); ctx.restore(); return; }
    if (type === 'noise') { const img = ctx.getImageData(0, 0, w, h), d = img.data, amp = a * 110; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) << 2; if (d[i + 3] === 0) continue; let h1 = ((x * 374761393) ^ (y * 668265263)) >>> 0; h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177) >>> 0; d[i] = clamp255(d[i] + (((h1 & 255) / 255) - 0.5) * amp); d[i + 1] = clamp255(d[i + 1] + ((((h1 >>> 8) & 255) / 255) - 0.5) * amp); d[i + 2] = clamp255(d[i + 2] + ((((h1 >>> 16) & 255) / 255) - 0.5) * amp); } ctx.putImageData(img, 0, 0); return; }
    if (type === 'feather') { const msk = document.createElement('canvas'); msk.width = w; msk.height = h; try { const mctx = msk.getContext('2d'), inner = Math.max(0.18, 0.78 - a * 0.55); const g = mctx.createRadialGradient(w * 0.5, h * 0.5, minS * inner * 0.5, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.52); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.65, 'rgba(0,0,0,0.82)'); g.addColorStop(1, 'rgba(0,0,0,0)'); mctx.fillStyle = g; mctx.fillRect(0, 0, w, h); ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(msk, 0, 0); if (!isPng) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); } ctx.restore(); } finally { msk.width = 0; msk.height = 0; } return; }
    if (type === 'spoiler') { const b = makeBlurredCopy(canvas, 35 + amt * 0.6); try { ctx.clearRect(0, 0, w, h); ctx.drawImage(b, 0, 0); ctx.save(); ctx.fillStyle = 'rgba(15,23,42,' + (0.12 + a * 0.18).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h); const count = Math.min(2600, Math.round((w * h) / 140 * (0.35 + a * 0.9))); for (let k = 0; k < count; k++) { const rx = ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1, ry = ((Math.sin(k * 78.233 + 1.3) * 28461.1353) % 1 + 1) % 1; const sz = Math.max(1, minS * 0.0045 * (0.4 + ((k * 37) % 10) * 0.09)); ctx.fillStyle = (k % 5 === 0) ? 'rgba(255,255,255,0.92)' : 'rgba(226,232,240,0.68)'; ctx.beginPath(); ctx.arc(rx * w, ry * h, sz, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); } finally { b.width = 0; b.height = 0; } return; }
    if (type === 'lightLeak') { const lx = w * (0.5 + Math.cos(angRad) * 0.45), ly = h * (0.5 + Math.sin(angRad) * 0.45); const g1 = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.hypot(w, h) * 0.72); g1.addColorStop(0, 'rgba(255,214,120,' + (0.68 * a).toFixed(3) + ')'); g1.addColorStop(0.32, 'rgba(255,96,68,' + (0.46 * a).toFixed(3) + ')'); g1.addColorStop(0.68, 'rgba(217,70,239,' + (0.18 * a).toFixed(3) + ')'); g1.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h); ctx.restore(); return; }
    if (type === 'sparkle') { const img = ctx.getImageData(0, 0, w, h), d = img.data, pts = [], grid = 14, gw = w / grid, gh = h / grid; for (let gy = 0; gy < grid; gy++) for (let gx = 0; gx < grid; gx++) { const px = Math.min(w - 1, Math.round((gx + 0.5) * gw)), py = Math.min(h - 1, Math.round((gy + 0.5) * gh)), i = (py * w + px) << 2; pts.push({ x: px, y: py, lum: 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] }); } pts.sort((u, v) => v.lum - u.lum); const starCnt = Math.max(6, Math.round(8 + a * 26)); ctx.save(); ctx.globalCompositeOperation = 'screen'; for (let k = 0; k < Math.min(starCnt, pts.length); k++) { const p = pts[k], sz = minS * (0.018 + (1 - k / starCnt) * 0.042) * (0.55 + a * 0.6); const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, sz); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, 'rgba(255,240,196,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, sz, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,' + (0.65 * a + 0.25).toFixed(2) + ')'; ctx.lineWidth = Math.max(1, sz * 0.09); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x - sz * 1.25, p.y); ctx.lineTo(p.x + sz * 1.25, p.y); ctx.moveTo(p.x, p.y - sz * 1.25); ctx.lineTo(p.x, p.y + sz * 1.25); ctx.stroke(); } ctx.restore(); return; }
    if (type === 'prism') { const dx = Math.cos(angRad) * w * 0.5, dy = Math.sin(angRad) * h * 0.5, g = ctx.createLinearGradient(w * 0.5 - dx, h * 0.5 - dy, w * 0.5 + dx, h * 0.5 + dy); g.addColorStop(0, 'rgba(255,60,120,' + (0.26 * a).toFixed(3) + ')'); g.addColorStop(0.22, 'rgba(255,190,60,' + (0.28 * a).toFixed(3) + ')'); g.addColorStop(0.46, 'rgba(80,240,180,' + (0.24 * a).toFixed(3) + ')'); g.addColorStop(0.72, 'rgba(70,150,255,' + (0.28 * a).toFixed(3) + ')'); g.addColorStop(1, 'rgba(180,90,255,' + (0.26 * a).toFixed(3) + ')'); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore(); return; }
    if (type === 'lensFlare') { ctx.save(); ctx.globalCompositeOperation = 'screen'; const coreR = minS * (0.18 + a * 0.24), gc = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR); gc.addColorStop(0, 'rgba(255,255,245,' + (0.92 * a).toFixed(3) + ')'); gc.addColorStop(0.25, 'rgba(255,212,132,' + (0.58 * a).toFixed(3) + ')'); gc.addColorStop(1, 'rgba(255,160,60,0)'); ctx.fillStyle = gc; ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI * 2); ctx.fill(); const stG = ctx.createLinearGradient(0, cy, w, cy); stG.addColorStop(0, 'rgba(120,200,255,0)'); stG.addColorStop(clamp(cx / w, 0.05, 0.95), 'rgba(190,235,255,' + (0.55 * a).toFixed(3) + ')'); stG.addColorStop(1, 'rgba(120,200,255,0)'); ctx.fillStyle = stG; ctx.fillRect(0, cy - minS * 0.012, w, minS * 0.024); const oppX = w - cx, oppY = h - cy; [0.32, 0.58, 0.84, 1.08].forEach((tPos, idx) => { const gx = cx + (oppX - cx) * tPos, gy = cy + (oppY - cy) * tPos, gr = minS * (0.04 + idx * 0.028) * (0.6 + a * 0.5); const gg = ctx.createRadialGradient(gx, gy, gr * 0.4, gx, gy, gr); gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(0.75, idx % 2 === 0 ? 'rgba(96,210,255,' + (0.28 * a).toFixed(3) + ')' : 'rgba(255,180,110,' + (0.26 * a).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill(); }); ctx.restore(); return; }
    if (type === 'doubleExp') { const snap = document.createElement('canvas'); snap.width = w; snap.height = h; snap.getContext('2d').drawImage(canvas, 0, 0); try { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.25 + a * 0.58; if (doubleExpImg && doubleExpImg.naturalWidth > 0) { const sr = doubleExpImg.naturalWidth / doubleExpImg.naturalHeight, dr = w / h; let sx = 0, sy = 0, sw = doubleExpImg.naturalWidth, sh = doubleExpImg.naturalHeight; if (sr > dr) { sw = sh * dr; sx = (doubleExpImg.naturalWidth - sw) * 0.5; } else { sh = sw / dr; sy = (doubleExpImg.naturalHeight - sh) * 0.5; } ctx.drawImage(doubleExpImg, sx, sy, sw, sh, 0, 0, w, h); } else { ctx.translate(w * 0.5 + Math.cos(angRad) * w * 0.05 * a, h * 0.5 + Math.sin(angRad) * h * 0.05 * a); ctx.scale(1 + a * 0.14, 1 + a * 0.14); ctx.drawImage(snap, -w * 0.5, -h * 0.5); } ctx.restore(); } finally { snap.width = 0; snap.height = 0; } return; }
    if (type === 'mirrorH' || type === 'mirrorV') { const snap = document.createElement('canvas'); snap.width = w; snap.height = h; snap.getContext('2d').drawImage(canvas, 0, 0); try { ctx.save(); if (type === 'mirrorH') { const hw = Math.round(w * 0.5); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(snap, 0, 0, hw, h, 0, 0, hw, h); } else { const hh = Math.round(h * 0.5); ctx.translate(0, h); ctx.scale(1, -1); ctx.drawImage(snap, 0, 0, w, hh, 0, 0, w, hh); } ctx.restore(); } finally { snap.width = 0; snap.height = 0; } return; }
    if (type === 'focusCircle' || type === 'tiltShift' || type === 'bgBlur') { const b = makeBlurredCopy(canvas, 24 + amt * 0.72), msk = document.createElement('canvas'); msk.width = w; msk.height = h; try { const mctx = msk.getContext('2d'), rad = clamp(Number(fx.radius != null ? fx.radius : 0.35), 0.12, 0.78); if (type === 'focusCircle' || type === 'bgBlur') { const rIn = minS * rad * (type === 'bgBlur' ? 0.62 : 0.55), rOut = minS * Math.min(0.95, rad * 1.45 + 0.18); mctx.save(); if (type === 'bgBlur') { mctx.translate(cx, cy); mctx.scale(0.86, 1.16); mctx.translate(-cx, -cy); } const g = mctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); mctx.fillStyle = g; mctx.fillRect(-w, -h, w * 3, h * 3); mctx.restore(); } else { mctx.save(); mctx.translate(cx, cy); mctx.rotate(angRad); const band = minS * rad * 0.55, fade = minS * 0.28, g = mctx.createLinearGradient(0, -band - fade, 0, band + fade); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.32, 'rgba(0,0,0,0)'); g.addColorStop(0.68, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); mctx.fillStyle = g; mctx.fillRect(-w * 2, -h * 2, w * 4, h * 4); mctx.restore(); } const bctx = b.getContext('2d'); bctx.save(); bctx.globalCompositeOperation = 'destination-in'; bctx.drawImage(msk, 0, 0); bctx.restore(); ctx.drawImage(b, 0, 0); } finally { b.width = 0; b.height = 0; msk.width = 0; msk.height = 0; } }
  }

  function applyBrushEffects(canvas, strokes) {
    if (!Array.isArray(strokes) || !strokes.length) return;
    const w = canvas.width, h = canvas.height, minS = Math.min(w, h);
    const hasMosaic = strokes.some((s) => s && s.mode === 'mosaic'), hasBlur = strokes.some((s) => s && s.mode === 'blur');
    if (!hasMosaic && !hasBlur) return;
    const applyMode = (mode) => {
      let maxAmt = 55; strokes.forEach((s) => { if (s && s.mode === mode && Number(s.amt) > maxAmt) maxAmt = Number(s.amt); });
      const fxC = mode === 'mosaic' ? makeMosaicCopy(canvas, maxAmt, 0) : makeBlurredCopy(canvas, maxAmt);
      const msk = document.createElement('canvas'); msk.width = w; msk.height = h;
      try {
        const mctx = msk.getContext('2d'); let painted = false;
        for (let i = 0; i < strokes.length; i++) {
          const st = strokes[i]; if (!st || !Array.isArray(st.pts) || !st.pts.length) continue;
          if (st.mode !== mode && st.mode !== 'erase') continue; if (st.mode === mode) painted = true;
          const rad = Math.max(6, (Number(st.r) || 0.06) * minS);
          mctx.save(); mctx.globalCompositeOperation = st.mode === 'erase' ? 'destination-out' : 'source-over';
          for (let p = 0; p < st.pts.length; p++) { const px = st.pts[p].x * w, py = st.pts[p].y * h, g = mctx.createRadialGradient(px, py, rad * 0.45, px, py, rad); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); mctx.fillStyle = g; mctx.beginPath(); mctx.arc(px, py, rad, 0, Math.PI * 2); mctx.fill(); }
          mctx.restore();
        }
        if (painted) { const fctx = fxC.getContext('2d'); fctx.save(); fctx.globalCompositeOperation = 'destination-in'; fctx.drawImage(msk, 0, 0); fctx.restore(); canvas.getContext('2d').drawImage(fxC, 0, 0); }
      } finally { fxC.width = 0; fxC.height = 0; msk.width = 0; msk.height = 0; }
    };
    if (hasMosaic) applyMode('mosaic');
    if (hasBlur) applyMode('blur');
  }

  function applyEffects(canvas, cfg, isPng, doubleExpImg) {
    if (!canvas || !cfg) return canvas;
    const fx = cfg.fx || {};
    if (Array.isArray(cfg.fxStack)) {
      for (let i = 0; i < cfg.fxStack.length; i++) {
        const st = cfg.fxStack[i];
        if (st && st.type && st.type !== 'none' && !POST_FX_TYPES.has(st.type) && (Number(st.amt) || 0) > 0) applyMainEffect(canvas, st, cfg, isPng, doubleExpImg);
      }
    }
    if ((!fx.type || fx.type === 'none') && (Number(cfg.blur) || 0) > 0) applyMainEffect(canvas, { type: 'blur', amt: cfg.blur }, cfg, isPng, doubleExpImg);
    if (fx.type && fx.type !== 'none' && !POST_FX_TYPES.has(fx.type) && (Number(fx.amt) || 0) > 0) applyMainEffect(canvas, fx, cfg, isPng, doubleExpImg);
    if (Array.isArray(fx.brushStrokes) && fx.brushStrokes.length > 0) applyBrushEffects(canvas, fx.brushStrokes);
    return canvas;
  }

  function applyPostDecor(canvas, cfg, isPng) {
    if (!canvas || !cfg || !window.FilterEngine) return canvas;
    if (Array.isArray(cfg.fxStack)) {
      for (let i = 0; i < cfg.fxStack.length; i++) {
        const st = cfg.fxStack[i];
        if (st && POST_FX_TYPES.has(st.type) && (Number(st.amt) || 0) > 0) {
          window.FilterEngine.applyDecor(canvas, { decor: st.type, decorAmt: Number(st.amt) || 0, curlCorner: st.curlCorner || 'br', curlStyle: st.curlStyle || 'curl', curlMode: st.curlMode || 'medium', curlAngle: st.curlAngle || 0, curlLift: st.curlLift != null ? st.curlLift : 38 }, !!isPng);
        }
      }
    }
    const fx = cfg.fx || {};
    let dec = 'none', amt = 0;
    if (POST_FX_TYPES.has(fx.type) && (Number(fx.amt) || 0) > 0) { dec = fx.type; amt = Number(fx.amt) || 0; }
    else if (cfg.decor && cfg.decor !== 'none' && (Number(cfg.decorAmt) || 0) > 0) { dec = cfg.decor; amt = Number(cfg.decorAmt) || 0; }
    if (dec === 'none' || amt <= 0) return canvas;
    window.FilterEngine.applyDecor(canvas, { decor: dec, decorAmt: amt, curlCorner: cfg.curlCorner || 'br', curlStyle: cfg.curlStyle || 'curl', curlMode: cfg.curlMode || 'medium', curlAngle: cfg.curlAngle || 0, curlLift: cfg.curlLift != null ? cfg.curlLift : 38 }, !!isPng);
    return canvas;
  }

  function formatTodayStamp() {
    const d = new Date();
    return "'" + String(d.getFullYear()).slice(-2) + ' ' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + String(d.getDate()).padStart(2, '0');
  }

  function drawDateStamp(c, x, y, w, h, b) {
    if (!b || !b.stampPos || b.stampPos === 'none') return;
    const txt = (b.stampText && String(b.stampText).trim()) || formatTodayStamp();
    const minS = Math.min(w, h), fpx = Math.max(11, Math.round(minS * 0.044));
    const padX = Math.max(10, minS * 0.055), padY = Math.max(10, minS * 0.055), pos = b.stampPos;
    const tx = (pos === 'tl' || pos === 'bl') ? (x + padX) : (x + w - padX);
    const ty = (pos === 'tl' || pos === 'tr') ? (y + padY) : (y + h - padY);
    c.save(); c.font = '700 ' + fpx + 'px "JetBrains Mono", monospace';
    c.textAlign = (pos === 'tl' || pos === 'bl') ? 'left' : 'right';
    c.textBaseline = (pos === 'tl' || pos === 'tr') ? 'top' : 'bottom';
    c.shadowColor = b.stampColor || '#ff6a00'; c.shadowBlur = Math.max(3, fpx * 0.35);
    c.fillStyle = b.stampColor || '#ff8a2b'; c.fillText(txt, tx, ty);
    c.shadowBlur = 0; c.fillStyle = 'rgba(255,244,214,0.85)'; c.fillText(txt, tx, ty); c.restore();
  }

  /* 45도 맞춤 이음새 사다리꼴 4변 헬퍼 (액자 & 베벨 공용) */
  function drawMiterTrapezoids(c, x, y, w, h, f, fills) {
    const drawT = (pts, fill) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fillStyle = fill; c.fill(); };
    drawT([[x, y], [x + w, y], [x + w - f, y + f], [x + f, y + f]], fills[0]);
    drawT([[x + w, y], [x + w, y + h], [x + w - f, y + h - f], [x + w - f, y + f]], fills[1]);
    drawT([[x, y + h], [x + w, y + h], [x + w - f, y + h - f], [x + f, y + h - f]], fills[2]);
    drawT([[x, y], [x, y + h], [x + f, y + h - f], [x + f, y + f]], fills[3]);
  }

  function drawCoverImage(c, src, dx, dy, dw, dh) {
    if (!src || !(dw > 0 && dh > 0)) return;
    const sw = src.width || src.naturalWidth || dw, sh = src.height || src.naturalHeight || dh;
    const sr = sw / Math.max(1, sh), dr = dw / Math.max(1, dh);
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (sr > dr) { cw = sh * dr; sx = (sw - cw) * 0.5; } else { ch = sw / dr; sy = (sh - ch) * 0.5; }
    c.drawImage(src, sx, sy, cw, ch, dx, dy, dw, dh);
  }

  /* =========================================================================
   * v2.5.0 · 15종 테두리·액자스킨 + 천조각 통합 렌더러 (내접/확장 자동 처리)
   * ========================================================================= */
  function renderPhotoWithBorder(c, srcDraw, rawB, x, y, w, h, opt) {
    const b = Object.assign(defaultBorder(), rawB || {});
    const o = opt || {};
    let st = b.style || 'none';
    /* 하위 호환 별칭 */
    if (st === 'bold') { st = 'solid'; b.width = Math.max(14, (Number(b.width) || 12) * 1.6); }
    else if (st === 'whiteFrame' || st === 'classicFrame') { st = 'matFrame'; b.frameMat = st === 'whiteFrame' ? 'lightWood' : 'gold'; }
    else if (st === 'patternDots') { st = 'pattern'; b.patKind = 'dots'; }
    else if (st === 'patternCheck') { st = 'pattern'; b.patKind = 'check'; }

    const minS = Math.min(w, h), pxS = minS / 360;
    const col = b.color || '#ffffff', col2 = b.color2 || '#f59e0b';
    const rVal = clamp(Number(b.radius) || (st === 'round' ? 18 : 0), 0, 50);
    const rPx = rVal > 0 ? minS * 0.5 * (rVal / 50) : 0;

    /* (A) 사진 내접 배치가 필요한 스타일: 폴라로이드 / 그림자카드 / 빈티지인화지 / 액자 / 단색(바깥) */
    if (st === 'polaroid') {
      const side = Math.max(6, clamp(Number(b.width) || 16, 4, 60) * pxS);
      const bot = side * clamp(Number(b.polBotRatio) || 3.0, 1.5, 4.5);
      const tiltRad = (clamp(Number(b.polTilt) || 0, -5, 5) * Math.PI) / 180;
      const padTilt = Math.abs(tiltRad) > 0.002 ? minS * 0.055 : minS * 0.018;
      c.save();
      if (!o.isPng) { c.fillStyle = '#e5e7eb'; c.fillRect(x, y, w, h); }
      c.translate(x + w * 0.5, y + h * 0.5);
      if (tiltRad) c.rotate(tiltRad);
      const cw = w - padTilt * 2, ch = h - padTilt * 2, cx0 = -cw * 0.5, cy0 = -ch * 0.5;
      c.save(); c.shadowColor = 'rgba(15,23,42,0.34)'; c.shadowBlur = Math.max(6, minS * 0.036); c.shadowOffsetY = Math.max(2, minS * 0.014);
      c.fillStyle = col; c.fillRect(cx0, cy0, cw, ch); c.restore();
      const ix = cx0 + side, iy = cy0 + side, iw = Math.max(12, cw - side * 2), ih = Math.max(12, ch - side - bot);
      if (srcDraw) drawCoverImage(c, srcDraw, ix, iy, iw, ih);
      c.strokeStyle = isLightColor(col) ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.24)'; c.lineWidth = Math.max(1, pxS * 1.2);
      c.strokeRect(ix, iy, iw, ih);
      const cap = String(b.polText || '').trim().slice(0, 48);
      if (cap) {
        const fpx = Math.max(10, Math.round(clamp(Number(b.polFontSize) || 22, 10, 44) * pxS));
        c.font = '700 ' + fpx + 'px ' + (b.polFont || "'Nanum Pen Script', cursive");
        c.fillStyle = b.polTextColor || (isLightColor(col) ? '#334155' : '#f8fafc');
        c.textBaseline = 'middle';
        const al = b.polAlign || 'center';
        c.textAlign = al;
        const tx = al === 'left' ? ix + 4 : (al === 'right' ? ix + iw - 4 : 0);
        c.fillText(cap, tx, iy + ih + bot * 0.5, iw - 6);
      }
      c.restore();
      drawDateStamp(c, x, y, w, h, b);
      return;
    }

    if (st === 'shadowCard') {
      const pad = Math.max(8, clamp(Number(b.scPad) || 16, 4, 48) * pxS * 1.3);
      const blur = Math.max(2, clamp(Number(b.scBlur) || 24, 0, 60) * pxS * 1.1);
      const ang = ((Number(b.scAngle) || 135) * Math.PI) / 180;
      const dist = clamp(Number(b.scDist) || 12, 0, 40) * pxS;
      const alpha = clamp(Number(b.scAlpha) || 45, 5, 100) / 100;
      c.save();
      if (b.scBgMode === 'gray') { c.fillStyle = '#e2e8f0'; c.fillRect(x, y, w, h); }
      else if (b.scBgMode === 'grad') { const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#f8fafc'); g.addColorStop(1, '#cbd5e1'); c.fillStyle = g; c.fillRect(x, y, w, h); }
      else { c.fillStyle = '#ffffff'; c.fillRect(x, y, w, h); }
      const ix = x + pad, iy = y + pad, iw = Math.max(16, w - pad * 2), ih = Math.max(16, h - pad * 2);
      const cr = Math.min(iw, ih) * 0.5 * (clamp(Number(b.radius) || 8, 0, 50) / 50);
      c.save();
      c.shadowColor = hexToRgba(b.scColor || '#0f172a', alpha.toFixed(2));
      c.shadowBlur = blur; c.shadowOffsetX = Math.cos(ang) * dist; c.shadowOffsetY = Math.sin(ang) * dist;
      drawRoundRectPath(c, ix, iy, iw, ih, cr); c.fillStyle = '#ffffff'; c.fill();
      c.restore();
      c.save(); drawRoundRectPath(c, ix, iy, iw, ih, cr); c.clip();
      if (srcDraw) drawCoverImage(c, srcDraw, ix, iy, iw, ih);
      c.restore();
      c.restore();
      drawDateStamp(c, ix, iy, iw, ih, b);
      return;
    }

    if (st === 'vintagePaper') {
      const m = Math.max(6, clamp(Number(b.width) || 18, 4, 54) * pxS);
      const rough = clamp(Number(b.vpRough) || 35, 0, 100) / 100;
      const noise = clamp(Number(b.vpNoise) || 35, 0, 100) / 100;
      const stain = clamp(Number(b.vpStain) || 30, 0, 100) / 100;
      const fade = clamp(Number(b.vpFade) || 18, 0, 100) / 100;
      c.save();
      c.fillStyle = b.vpPaper || '#f5eedc'; c.fillRect(x, y, w, h);
      const ix = x + m, iy = y + m, iw = Math.max(14, w - m * 2), ih = Math.max(14, h - m * 2);
      if (srcDraw) drawCoverImage(c, srcDraw, ix, iy, iw, ih);
      if (fade > 0) { c.fillStyle = 'rgba(244,232,206,' + (fade * 0.42).toFixed(3) + ')'; c.fillRect(ix, iy, iw, ih); }
      if (stain > 0) {
        const sg = c.createRadialGradient(x + w * 0.5, y + h * 0.5, minS * 0.28, x + w * 0.5, y + h * 0.5, Math.hypot(w, h) * 0.54);
        sg.addColorStop(0, 'rgba(139,94,42,0)'); sg.addColorStop(0.75, 'rgba(139,94,42,' + (stain * 0.16).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(101,62,24,' + (stain * 0.48).toFixed(3) + ')');
        c.fillStyle = sg; c.fillRect(x, y, w, h);
      }
      if (noise > 0) {
        const cnt = Math.min(1800, Math.round((w * h) / 160 * noise));
        for (let k = 0; k < cnt; k++) {
          const rx = ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1, ry = ((Math.sin(k * 78.233) * 28461.1353) % 1 + 1) % 1;
          c.fillStyle = (k % 2 ? 'rgba(92,64,34,' : 'rgba(255,250,235,') + (noise * 0.22).toFixed(3) + ')';
          c.fillRect(x + rx * w, y + ry * h, Math.max(1, pxS * 1.4), Math.max(1, pxS * 1.4));
        }
      }
      if (rough > 0) {
        const amp = Math.max(1.5, m * 0.24 * rough), seg = Math.max(6, Math.round(minS * 0.025));
        const jag = (idx) => { const v = Math.sin(idx * 19.19) * 43758.54; return (v - Math.floor(v)) - 0.5; };
        c.beginPath(); let idx = 1;
        c.moveTo(ix, iy);
        for (let px = ix; px <= ix + iw; px += seg) c.lineTo(px, iy + jag(idx++) * amp);
        for (let py = iy; py <= iy + ih; py += seg) c.lineTo(ix + iw + jag(idx++) * amp, py);
        for (let px = ix + iw; px >= ix; px -= seg) c.lineTo(px, iy + ih + jag(idx++) * amp);
        for (let py = iy + ih; py >= iy; py -= seg) c.lineTo(ix + jag(idx++) * amp, py);
        c.closePath();
        c.strokeStyle = 'rgba(110,78,42,' + (0.28 + rough * 0.35).toFixed(2) + ')'; c.lineWidth = Math.max(1, pxS * 1.4); c.stroke();
      }
      c.restore();
      drawDateStamp(c, ix, iy, iw, ih, b);
      return;
    }

    if (st === 'matFrame') {
      const fw = Math.max(6, clamp(Number(b.width) || 18, 4, 56) * pxS);
      const mw = Math.max(0, clamp(Number(b.matWidth) || 16, 0, 56) * pxS);
      const mats = {
        darkWood:  ['#5c3a21', '#3b2312', '#2c180b', '#4d2f19'],
        lightWood: ['#e2be8a', '#c99e63', '#b3864d', '#d6ae76'],
        gold:      ['#f6e29c', '#c99e3a', '#a1781e', '#e3c469'],
        black:     ['#374151', '#18181b', '#09090b', '#27272a']
      };
      const pal = mats[b.frameMat || 'darkWood'] || mats.darkWood;
      const tot = fw + mw;
      c.save();
      c.fillStyle = col || '#f8f7f3'; c.fillRect(x, y, w, h);
      const ix = x + tot, iy = y + tot, iw = Math.max(12, w - tot * 2), ih = Math.max(12, h - tot * 2);
      if (srcDraw) drawCoverImage(c, srcDraw, ix, iy, iw, ih);
      if (b.matInnerShadow) {
        c.save(); c.strokeStyle = 'rgba(15,23,42,0.34)'; c.lineWidth = Math.max(1.5, pxS * 2.4);
        c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = Math.max(4, pxS * 6);
        c.strokeRect(ix - 0.5, iy - 0.5, iw + 1, ih + 1); c.restore();
      }
      drawMiterTrapezoids(c, x, y, w, h, fw, pal);
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = Math.max(1, pxS);
      c.strokeRect(x + fw, y + fw, w - fw * 2, h - fw * 2);
      c.restore();
      drawDateStamp(c, ix, iy, iw, ih, b);
      return;
    }

    if (st === 'solid' && b.pos === 'outside') {
      const wt = Math.max(1, (b.perSide ? Number(b.wTop) : Number(b.width)) * pxS);
      const wr = Math.max(1, (b.perSide ? Number(b.wRight) : Number(b.width)) * pxS);
      const wb = Math.max(1, (b.perSide ? Number(b.wBottom) : Number(b.width)) * pxS);
      const wl = Math.max(1, (b.perSide ? Number(b.wLeft) : Number(b.width)) * pxS);
      c.save();
      c.fillStyle = col; c.fillRect(x, y, w, h);
      const ix = x + wl, iy = y + wt, iw = Math.max(12, w - wl - wr), ih = Math.max(12, h - wt - wb);
      if (srcDraw) drawCoverImage(c, srcDraw, ix, iy, iw, ih);
      c.restore();
      drawDateStamp(c, ix, iy, iw, ih, b);
      return;
    }

    /* (B) 기본 이미지 풀 그리기 후 테두리 오버레이 */
    if (st === 'round' && b.roundShape === 'circle') {
      c.save();
      if (b.roundBgMode === 'color' || !o.isPng) {
        c.fillStyle = b.roundBgMode === 'color' ? (b.bgColor || '#ffffff') : '#ffffff';
        c.fillRect(x, y, w, h);
      }
      c.save(); c.beginPath(); c.ellipse(x + w * 0.5, y + h * 0.5, w * 0.49, h * 0.49, 0, 0, Math.PI * 2); c.clip();
      if (srcDraw) c.drawImage(srcDraw, x, y, w, h);
      c.restore();
      const sw = clamp(Number(b.width) || 0, 0, 40) * pxS;
      if (sw > 0.6) {
        c.beginPath(); c.ellipse(x + w * 0.5, y + h * 0.5, Math.max(4, w * 0.49 - sw * 0.5), Math.max(4, h * 0.49 - sw * 0.5), 0, 0, Math.PI * 2);
        c.strokeStyle = col; c.lineWidth = sw; c.stroke();
      }
      c.restore();
      drawDateStamp(c, x, y, w, h, b);
      return;
    }

    if (srcDraw) c.drawImage(srcDraw, x, y, w, h);
    drawProBorderOnCtx(c, b, x, y, w, h, o);
  }

  function drawCornerOrnament(c, kind, sz, lw) {
    if (kind === 'bracket') { c.beginPath(); c.moveTo(0, sz); c.lineTo(0, 0); c.lineTo(sz, 0); c.stroke(); }
    else if (kind === 'roundBracket') { c.beginPath(); c.moveTo(0, sz); c.lineTo(0, sz * 0.35); c.quadraticCurveTo(0, 0, sz * 0.35, 0); c.lineTo(sz, 0); c.stroke(); }
    else if (kind === 'triangle') { c.beginPath(); c.moveTo(0, 0); c.lineTo(sz, 0); c.lineTo(0, sz); c.closePath(); c.fill(); }
    else if (kind === 'vine') {
      c.beginPath(); c.moveTo(0, sz); c.bezierCurveTo(0, sz * 0.35, sz * 0.35, 0, sz, 0); c.stroke();
      c.beginPath(); c.arc(sz * 0.28, sz * 0.28, sz * 0.14, 0, Math.PI * 1.5); c.stroke();
      c.beginPath(); c.arc(sz * 0.62, sz * 0.14, Math.max(1.5, lw * 0.8), 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(sz * 0.14, sz * 0.62, Math.max(1.5, lw * 0.8), 0, Math.PI * 2); c.fill();
    } else if (kind === 'flower') {
      const r = sz * 0.18, cx = sz * 0.28, cy = sz * 0.28;
      for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.62, 0, Math.PI * 2); c.fill(); }
      c.beginPath(); c.arc(sz * 0.72, sz * 0.14, r * 0.42, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(sz * 0.14, sz * 0.72, r * 0.42, 0, Math.PI * 2); c.fill();
    }
  }

  function drawProBorderOnCtx(c, rawB, x, y, w, h, opt) {
    if (!rawB) return;
    const b = Object.assign(defaultBorder(), rawB), o = opt || {};
    let st = b.style || 'none';
    if (st === 'bold') st = 'solid';
    else if (st === 'patternDots') { st = 'pattern'; b.patKind = 'dots'; }
    else if (st === 'patternCheck') { st = 'pattern'; b.patKind = 'check'; }

    const minS = Math.min(w, h), pxS = minS / 360;
    const bw = Math.max(1.2, clamp(Number(b.width) || 12, 1, 100) * pxS);
    const col = b.color || '#ffffff', col2 = b.color2 || '#f59e0b';
    const rVal = clamp(Number(b.radius) || (st === 'round' ? 18 : 0), 0, 50);
    const rPx = rVal > 0 ? minS * 0.5 * (rVal / 50) : 0;

    if ((Number(b.shadow) || 0) > 0) {
      const sh = clamp(Number(b.shadow) || 0, 0, 100) / 100, spread = Math.max(6, minS * (0.04 + sh * 0.08));
      c.save(); c.strokeStyle = 'rgba(0,0,0,' + (0.28 + sh * 0.42).toFixed(3) + ')'; c.lineWidth = spread;
      c.shadowColor = 'rgba(0,0,0,' + (0.45 + sh * 0.4).toFixed(3) + ')'; c.shadowBlur = spread * 1.1;
      strokeBoxOrRound(c, x - spread * 0.45, y - spread * 0.45, w + spread * 0.9, h + spread * 0.9, rPx > 0 ? (rPx + spread * 0.45) : 0);
      c.restore();
    }

    c.save();
    if (st === 'solid') {
      if (b.perSide) {
        const wt = Math.max(0, Number(b.wTop) * pxS), wr = Math.max(0, Number(b.wRight) * pxS), wb = Math.max(0, Number(b.wBottom) * pxS), wl = Math.max(0, Number(b.wLeft) * pxS);
        c.fillStyle = col;
        if (wt > 0) c.fillRect(x, y, w, wt); if (wb > 0) c.fillRect(x, y + h - wb, w, wb);
        if (wl > 0) c.fillRect(x, y, wl, h); if (wr > 0) c.fillRect(x + w - wr, y, wr, h);
      } else {
        const lw = b.pos === 'center' ? bw * 0.65 : bw;
        c.strokeStyle = col; c.lineWidth = lw;
        strokeBoxOrRound(c, x + lw * 0.5, y + lw * 0.5, w - lw, h - lw, Math.max(0, rPx - lw * 0.5));
      }
    } else if (st === 'double') {
      const mode = b.dblMode || 'thickThin';
      const outW = mode === 'thinThick' ? Math.max(1.2, (Number(b.innerWidth) || 4) * pxS) : bw;
      const innW = mode === 'thinThin' ? Math.max(1.2, bw * 0.45) : (mode === 'thinThick' ? bw : Math.max(1.2, (Number(b.innerWidth) || 4) * pxS));
      const gap = Math.max(2, (Number(b.dblGap) || 6) * pxS);
      c.strokeStyle = col; c.lineWidth = outW;
      strokeBoxOrRound(c, x + outW * 0.5 + 1, y + outW * 0.5 + 1, w - outW - 2, h - outW - 2, Math.max(0, rPx - outW * 0.5 - 1));
      const off = outW + gap + innW * 0.5 + 1;
      c.strokeStyle = col2 || col; c.lineWidth = innW;
      strokeBoxOrRound(c, x + off, y + off, Math.max(4, w - off * 2), Math.max(4, h - off * 2), Math.max(0, rPx - off));
    } else if (st === 'round') {
      if ((Number(b.width) || 0) > 0) {
        c.strokeStyle = col; c.lineWidth = bw;
        strokeBoxOrRound(c, x + bw * 0.5, y + bw * 0.5, w - bw, h - bw, Math.max(0, rPx - bw * 0.5));
      }
    } else if (st === 'dashed') {
      const dl = Math.max(2, (Number(b.dashLen) || 12) * pxS), dg = Math.max(2, (Number(b.dashGap) || 8) * pxS);
      const dk = b.dashKind || 'dashed';
      c.strokeStyle = col; c.lineWidth = bw; c.lineCap = b.dashCap === 'round' ? 'round' : 'butt';
      if (dk === 'dotted') c.setLineDash([Math.max(1.5, bw * 0.5), dg]);
      else if (dk === 'dashdot') c.setLineDash([dl, dg, Math.max(2, bw * 0.6), dg]);
      else c.setLineDash([dl, dg]);
      strokeBoxOrRound(c, x + bw * 0.75, y + bw * 0.75, w - bw * 1.5, h - bw * 1.5, Math.max(0, rPx - bw * 0.75));
    } else if (st === 'filmStrip') {
      const vert = b.filmOrient === 'v';
      const bar = Math.max(12, clamp(Number(b.width) || 22, 8, 52) * pxS * 1.35);
      c.fillStyle = b.filmColor || '#161618';
      const hSizeK = 0.28 + (clamp(Number(b.filmHoleSize) || 50, 20, 90) / 100) * 0.34;
      const hGapK = 1.35 + (clamp(Number(b.filmHoleGap) || 50, 20, 100) / 100) * 1.1;
      const isRnd = (b.filmHoleShape || 'round') === 'round';
      if (!vert) {
        c.fillRect(x, y, w, bar); c.fillRect(x, y + h - bar, w, bar);
        c.fillRect(x, y, bar * 0.25, h); c.fillRect(x + w - bar * 0.25, y, bar * 0.25, h);
        const hw = bar * hSizeK * 0.86, hh = bar * hSizeK, step = hw * hGapK;
        c.fillStyle = '#f1f5f9';
        for (let px = x + bar * 0.4; px < x + w - hw; px += step) {
          drawRoundRectPath(c, px, y + (bar - hh) * 0.5, hw, hh, isRnd ? hw * 0.24 : 0); c.fill();
          drawRoundRectPath(c, px, y + h - bar + (bar - hh) * 0.5, hw, hh, isRnd ? hw * 0.24 : 0); c.fill();
        }
        if (b.filmNumOn) {
          c.fillStyle = '#f59e0b'; c.font = '700 ' + Math.max(7, Math.round(bar * 0.26)) + 'px monospace';
          c.textAlign = 'right'; c.textBaseline = 'bottom';
          c.fillText('FILM 400 · ' + (b.filmNumText || '12A'), x + w - bar * 0.4, y + bar * 0.26);
        }
      } else {
        c.fillRect(x, y, bar, h); c.fillRect(x + w - bar, y, bar, h);
        c.fillRect(x, y, w, bar * 0.25); c.fillRect(x, y + h - bar * 0.25, w, bar * 0.25);
        const hh = bar * hSizeK * 0.86, hw = bar * hSizeK, step = hh * hGapK;
        c.fillStyle = '#f1f5f9';
        for (let py = y + bar * 0.4; py < y + h - hh; py += step) {
          drawRoundRectPath(c, x + (bar - hw) * 0.5, py, hw, hh, isRnd ? hw * 0.24 : 0); c.fill();
          drawRoundRectPath(c, x + w - bar + (bar - hw) * 0.5, py, hw, hh, isRnd ? hw * 0.24 : 0); c.fill();
        }
        if (b.filmNumOn) {
          c.save(); c.translate(x + bar * 0.22, y + h - bar * 0.5); c.rotate(-Math.PI * 0.5);
          c.fillStyle = '#f59e0b'; c.font = '700 ' + Math.max(7, Math.round(bar * 0.26)) + 'px monospace';
          c.fillText('FILM · ' + (b.filmNumText || '12A'), 0, 0); c.restore();
        }
      }
    } else if (st === 'bevel') {
      const f = Math.max(4, bw * 1.4);
      const base = b.bvMetal === 'silver' ? '#cfd6de' : (b.bvMetal === 'gold' ? '#e5c158' : (col || '#cbd5e1'));
      const inv = !!b.bvInvert;
      const hi = shadeHex(base, inv ? -58 : 54), md1 = shadeHex(base, inv ? -26 : 22);
      const md2 = shadeHex(base, inv ? 22 : -28), lo = shadeHex(base, inv ? 54 : -64);
      const l = b.bvLight || 'tl';
      const map = { tl: [hi, md2, lo, md1], tr: [hi, md1, lo, md2], bl: [lo, md2, hi, md1], br: [lo, md1, hi, md2] };
      drawMiterTrapezoids(c, x, y, w, h, f, map[l] || map.tl);
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, pxS); c.strokeRect(x + f, y + f, w - f * 2, h - f * 2);
    } else if (st === 'neonGlow') {
      const rad = Math.max(4, clamp(Number(b.ngRadius) || 24, 4, 60) * pxS * 1.1);
      const pwr = clamp(Number(b.ngPower) || 75, 10, 100) / 100;
      const pulse = (b.ngBlink && o.blinkPhase != null) ? (0.48 + 0.52 * (0.5 + 0.5 * Math.sin(o.blinkPhase))) : 1;
      const lw = Math.max(1.8, bw * 0.6);
      const ins = Math.max(lw * 1.6, rad * 0.45);
      c.globalAlpha = pwr * pulse;
      for (let pass = 0; pass < 3; pass++) {
        c.shadowColor = col; c.shadowBlur = rad * (1.2 - pass * 0.28);
        c.strokeStyle = col; c.lineWidth = lw * (1.35 - pass * 0.25);
        strokeBoxOrRound(c, x + ins, y + ins, Math.max(8, w - ins * 2), Math.max(8, h - ins * 2), Math.max(0, rPx - ins));
      }
      if ((b.ngMode || 'double') === 'double') {
        c.shadowBlur = rad * 0.35; c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.2, lw * 0.45);
        strokeBoxOrRound(c, x + ins, y + ins, Math.max(8, w - ins * 2), Math.max(8, h - ins * 2), Math.max(0, rPx - ins));
      }
    } else if (st === 'vignetteFade') {
      const rng = clamp(Number(b.vfRange) || 35, 8, 70) / 100, pwr = clamp(Number(b.vfPower) || 75, 10, 100) / 100;
      const vc = col || '#ffffff';
      if (b.vfShape === 'circle') {
        const g = c.createRadialGradient(x + w * 0.5, y + h * 0.5, minS * Math.max(0.08, 0.5 - rng * 0.65), x + w * 0.5, y + h * 0.5, Math.hypot(w, h) * 0.52);
        g.addColorStop(0, hexToRgba(vc, 0)); g.addColorStop(1, hexToRgba(vc, pwr.toFixed(2)));
        c.fillStyle = g; c.fillRect(x, y, w, h);
      } else {
        const dX = w * rng * 0.6, dY = h * rng * 0.6;
        const dirs = [
          [x, y, x, y + dY, x, y, w, dY], [x, y + h, x, y + h - dY, x, y + h - dY, w, dY],
          [x, y, x + dX, y, x, y, dX, h], [x + w, y, x + w - dX, y, x + w - dX, y, dX, h]
        ];
        dirs.forEach(([x0, y0, x1, y1, rx, ry, rw, rh]) => {
          const g = c.createLinearGradient(x0, y0, x1, y1);
          g.addColorStop(0, hexToRgba(vc, pwr.toFixed(2))); g.addColorStop(1, hexToRgba(vc, 0));
          c.fillStyle = g; c.fillRect(rx, ry, rw, rh);
        });
      }
    } else if (st === 'gradient') {
      const m = Math.max(4, bw * 1.4), innR = Math.max(0, rPx - m);
      const pr = GRADIENT_PRESETS.find((p) => p.id === b.gradPreset);
      let gr;
      if (b.gradDir === 'h') gr = c.createLinearGradient(x, y, x + w, y);
      else if (b.gradDir === 'v') gr = c.createLinearGradient(x, y, x, y + h);
      else if (b.gradDir === 'radial') gr = c.createRadialGradient(x + w * 0.5, y + h * 0.5, minS * 0.15, x + w * 0.5, y + h * 0.5, Math.hypot(w, h) * 0.55);
      else gr = c.createLinearGradient(x, y, x + w, y + h);
      if (pr && pr.stops) pr.stops.forEach((s, i) => gr.addColorStop(i / (pr.stops.length - 1), s));
      else { gr.addColorStop(0, pr ? pr.c1 : col); gr.addColorStop(1, pr ? pr.c2 : col2); }
      c.fillStyle = gr;
      c.beginPath(); addRoundRectSubpath(c, x, y, w, h, rPx); addRoundRectSubpath(c, x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2), innR); c.fill('evenodd');
    } else if (st === 'cornerDecor') {
      const sz = Math.max(12, clamp(Number(b.cdSize) || 24, 10, 64) * pxS * 1.4);
      const lw = Math.max(1.5, clamp(Number(b.width) || 6, 1, 24) * pxS * 0.8);
      const pad = Math.max(6, minS * 0.032);
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
      if (b.cdOutline) { c.save(); c.globalAlpha = 0.72; c.lineWidth = Math.max(1, lw * 0.45); c.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2); c.restore(); }
      [[x + pad, y + pad, 1, 1], [x + w - pad, y + pad, -1, 1], [x + pad, y + h - pad, 1, -1], [x + w - pad, y + h - pad, -1, -1]].forEach(([cx0, cy0, sx, sy]) => {
        c.save(); c.translate(cx0, cy0); c.scale(sx, sy); drawCornerOrnament(c, b.cdKind || 'bracket', sz, lw); c.restore();
      });
    } else if (st === 'pattern') {
      const m = Math.max(6, bw * 1.5), innR = Math.max(0, rPx - m);
      const pk = b.patKind || 'stamp', cell = Math.max(6, clamp(Number(b.patSize) || 20, 8, 48) * pxS);
      c.save();
      c.beginPath(); addRoundRectSubpath(c, x, y, w, h, rPx); addRoundRectSubpath(c, x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2), innR); c.clip('evenodd');
      c.fillStyle = col; c.fillRect(x, y, w, h);
      c.fillStyle = col2; c.strokeStyle = col2; c.lineWidth = Math.max(1.4, cell * 0.14);
      if (pk === 'check') {
        for (let py = y; py < y + h + cell; py += cell) for (let px = x; px < x + w + cell; px += cell) if (((Math.floor((px - x) / cell) + Math.floor((py - y) / cell)) % 2) === 0) c.fillRect(px, py, cell, cell);
      } else if (pk === 'dots') {
        for (let py = y; py < y + h + cell; py += cell) for (let px = x; px < x + w + cell; px += cell) { c.beginPath(); c.arc(px + ((Math.round((py - y) / cell) % 2) ? cell * 0.5 : 0), py, cell * 0.25, 0, Math.PI * 2); c.fill(); }
      } else if (pk === 'stripes') {
        c.beginPath(); for (let d = -h; d < w + h; d += cell) { c.moveTo(x + d, y); c.lineTo(x + d + h, y + h); } c.stroke();
      } else if (pk === 'wave') {
        for (let py = y; py < y + h + cell; py += cell) { c.beginPath(); for (let px = x; px <= x + w + cell; px += cell * 0.5) { const wy = py + Math.sin(((px - x) / cell) * Math.PI) * (cell * 0.24); if (px === x) c.moveTo(px, wy); else c.lineTo(px, wy); } c.stroke(); }
      } else if (pk === 'zigzag') {
        for (let py = y; py < y + h + cell; py += cell) { c.beginPath(); let up = true; for (let px = x; px <= x + w + cell; px += cell * 0.5) { const zy = py + (up ? -cell * 0.22 : cell * 0.22); up = !up; if (px === x) c.moveTo(px, zy); else c.lineTo(px, zy); } c.stroke(); }
      } else if (pk === 'heartStar') {
        c.font = Math.max(8, Math.round(cell * 0.65)) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        let idx = 0; for (let py = y + cell * 0.5; py < y + h; py += cell) for (let px = x + cell * 0.5; px < x + w; px += cell) c.fillText((idx++ % 2 === 0) ? '♥' : '★', px, py);
      }
      c.restore();
      if (pk === 'stamp') {
        /* 우표 톱니: 4변 바깥을 반원으로 도려내기 */
        const rr = Math.max(3, Math.min(m * 0.42, cell * 0.34)), step = rr * 2.8;
        c.save();
        if (o.isPng) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; }
        else { c.fillStyle = b.bgColor || '#e5e7eb'; }
        for (let px = x + step * 0.5; px < x + w; px += step) {
          c.beginPath(); c.arc(px, y, rr, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.arc(px, y + h, rr, 0, Math.PI * 2); c.fill();
        }
        for (let py = y + step * 0.5; py < y + h; py += step) {
          c.beginPath(); c.arc(x, py, rr, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.arc(x + w, py, rr, 0, Math.PI * 2); c.fill();
        }
        c.restore();
      }
    } else if (st === 'fabric') {
      const m = Math.max(bw * 1.5, minS * 0.056), innR = Math.max(0, rPx - m);
      c.save();
      c.beginPath(); addRoundRectSubpath(c, x, y, w, h, rPx); addRoundRectSubpath(c, x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2), innR); c.clip('evenodd');
      c.fillStyle = col; c.fillRect(x, y, w, h);
      const step = Math.max(3, Math.round(minS * 0.008));
      c.strokeStyle = isLightColor(col) ? 'rgba(100,82,62,0.14)' : 'rgba(255,255,255,0.14)'; c.lineWidth = 1;
      for (let py = y; py < y + h; py += step) { c.beginPath(); c.moveTo(x, py); c.lineTo(x + w, py); c.stroke(); }
      for (let px = x; px < x + w; px += step) { c.beginPath(); c.moveTo(px, y); c.lineTo(px, y + h); c.stroke(); }
      c.restore();
      const stOff = m * 0.62;
      c.strokeStyle = col2 || (isLightColor(col) ? '#8b6f4e' : '#f8fafc');
      c.lineWidth = Math.max(1.2, minS * 0.004); c.setLineDash([Math.max(4, minS * 0.014), Math.max(3, minS * 0.01)]);
      strokeBoxOrRound(c, x + stOff, y + stOff, Math.max(4, w - stOff * 2), Math.max(4, h - stOff * 2), Math.max(0, rPx - stOff));
    }
    c.restore();
    drawDateStamp(c, x, y, w, h, b);
  }

  function applyRoundClipToCanvas(canvas, radiusVal, isPng, bgColorOpt) {
    const rVal = clamp(Number(radiusVal) || 0, 0, 50);
    if (!canvas || rVal <= 0) return canvas;
    const w = canvas.width, h = canvas.height, rad = Math.min(w, h) * 0.5 * (rVal / 50), ctx = canvas.getContext('2d');
    ctx.save(); ctx.globalCompositeOperation = 'destination-in'; drawRoundRectPath(ctx, 0, 0, w, h, rad); ctx.fillStyle = '#000'; ctx.fill();
    if (!isPng || bgColorOpt) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = bgColorOpt || '#ffffff'; ctx.fillRect(0, 0, w, h); }
    ctx.restore(); return canvas;
  }

  function summarize(cfg, border) {
    const parts = [];
    if (cfg && hasGeoActive(cfg.geo)) parts.push('자르기·회전');
    if (cfg && Array.isArray(cfg.fxStack) && cfg.fxStack.length) parts.push('누적효과' + cfg.fxStack.length);
    if (cfg && cfg.fx && cfg.fx.type && cfg.fx.type !== 'none' && cfg.fx.amt > 0) parts.push(FX_NAME_MAP[cfg.fx.type] || cfg.fx.type);
    if (cfg && cfg.fx && Array.isArray(cfg.fx.brushStrokes) && cfg.fx.brushStrokes.length) parts.push('부분효과');
    if (border && hasBorderActive(border)) parts.push(BORDER_NAME_MAP[border.style] || '테두리');
    return parts.length ? parts.join('·') : '없음';
  }

  return {
    CROP_ASPECTS, EFFECT_GROUPS, BORDER_STYLES, GRADIENT_PRESETS, FX_NAME_MAP, BORDER_NAME_MAP,
    defaultGeo, defaultFx, defaultBorder, hasGeoActive, hasFxActive, hasPostDecorActive, hasBorderActive,
    computeAspectCropRect, applyGeometry, applyEffects, applyPostDecor,
    renderPhotoWithBorder, drawProBorderOnCtx, applyRoundClipToCanvas,
    drawRoundRectPath, formatTodayStamp, summarize
  };
})();