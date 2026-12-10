window.CropSnapEngine = (function () {
  function analyzePixelsCore(rgba, w, h) {
    const n = w * h;
    const gray = new Uint8Array(n);
    const mag = new Uint16Array(n);

    let bgR = 0, bgG = 0, bgB = 0, bgCnt = 0;
    const bMarginX = Math.max(2, Math.floor(w * 0.06));
    const bMarginY = Math.max(2, Math.floor(h * 0.06));
    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      const isTopEdge = y < bMarginY;
      for (let x = 0; x < w; x++) {
        const i = rowOff + x;
        const p = i << 2;
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
        gray[i] = (r * 77 + g * 150 + b * 29) >> 8;
        if (isTopEdge || x < bMarginX || x >= w - bMarginX) {
          bgR += r; bgG += g; bgB += b; bgCnt++;
        }
      }
    }
    bgR = bgCnt ? bgR / bgCnt : 128;
    bgG = bgCnt ? bgG / bgCnt : 128;
    bgB = bgCnt ? bgB / bgCnt : 128;

    const lumaGrid = new Uint8Array(256);
    for (let gy = 0; gy < 16; gy++) {
      const y0 = Math.floor((gy * h) / 16), y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / 16));
      for (let gx = 0; gx < 16; gx++) {
        const x0 = Math.floor((gx * w) / 16), x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / 16));
        let sum = 0, cnt = 0;
        for (let yy = y0; yy < y1; yy++) {
          const ro = yy * w;
          for (let xx = x0; xx < x1; xx++) { sum += gray[ro + xx]; cnt++; }
        }
        lumaGrid[gy * 16 + gx] = cnt ? Math.round(sum / cnt) : 128;
      }
    }

    const rowGy = new Float32Array(h);
    const rowGx = new Float32Array(h);
    const colGx = new Float32Array(w);
    let totalMag = 0;
    for (let y = 1; y < h - 1; y++) {
      const r0 = (y - 1) * w, r1 = y * w, r2 = (y + 1) * w;
      for (let x = 1; x < w - 1; x++) {
        const tl = gray[r0 + x - 1], tc = gray[r0 + x], tr = gray[r0 + x + 1];
        const ml = gray[r1 + x - 1],                    mr = gray[r1 + x + 1];
        const bl = gray[r2 + x - 1], bc = gray[r2 + x], br = gray[r2 + x + 1];
        const gx = -tl + tr - (ml << 1) + (mr << 1) - bl + br;
        const gy = -tl - (tc << 1) - tr + bl + (bc << 1) + br;
        const agx = gx < 0 ? -gx : gx;
        const agy = gy < 0 ? -gy : gy;
        const m = agx + agy;
        const idx = r1 + x;
        mag[idx] = m;
        totalMag += m;
        rowGy[y] += agy;
        rowGx[y] += agx;
        colGx[x] += agx;
      }
    }
    const avgMag = totalMag / Math.max(1, (w - 2) * (h - 2));
    const edgeTh = Math.max(48, avgMag * 1.45);

    const colFg = new Float32Array(w);
    const rowFg = new Float32Array(h);
    let skinCnt = 0, skinXSum = 0, skinYSum = 0, skinMinY = h, skinMaxY = 0;

    for (let y = 1; y < h - 1; y++) {
      const rowOff = y * w;
      const inUpper = y < h * 0.72;
      for (let x = 1; x < w - 1; x++) {
        const idx = rowOff + x;
        const p = idx << 2;
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist > 72 || mag[idx] > edgeTh) {
          const wt = dist > 72 ? 1.0 : 0.65;
          colFg[x] += wt;
          rowFg[y] += wt;
        }
        if (inUpper) {
          const Y = gray[idx];
          const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          if (Y > 45 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && r > g && r > b) {
            skinCnt++;
            skinXSum += x;
            skinYSum += y;
            if (y < skinMinY) skinMinY = y;
            if (y > skinMaxY) skinMaxY = y;
          }
        }
      }
    }

    let maxColFg = 0, maxRowFg = 0;
    for (let x = 0; x < w; x++) if (colFg[x] > maxColFg) maxColFg = colFg[x];
    for (let y = 0; y < h; y++) if (rowFg[y] > maxRowFg) maxRowFg = rowFg[y];
    const colTh = Math.max(h * 0.05, maxColFg * 0.18);
    const rowTh = Math.max(w * 0.05, maxRowFg * 0.18);

    let fgL = 0, fgR = w - 1, fgT = 0, fgB = h - 1;
    for (let x = 2; x < w - 2; x++) { if (colFg[x] >= colTh) { fgL = x; break; } }
    for (let x = w - 3; x >= 2; x--) { if (colFg[x] >= colTh) { fgR = x; break; } }
    for (let y = 2; y < h - 2; y++) { if (rowFg[y] >= rowTh) { fgT = y; break; } }
    for (let y = h - 3; y >= 2; y--) { if (rowFg[y] >= rowTh) { fgB = y; break; } }
    const objValid = (fgR - fgL) > w * 0.08 && (fgB - fgT) > h * 0.08;
    const objLeft = objValid ? fgL / w : 0.1;
    const objRight = objValid ? fgR / w : 0.9;
    const objTop = objValid ? fgT / h : 0.1;
    const objBottom = objValid ? fgB / h : 0.9;
    const objCx = (objLeft + objRight) * 0.5;
    const objCy = (objTop + objBottom) * 0.5;

    const hasSkin = skinCnt > n * 0.012;
    let pCx = objCx, headTop = objTop, eyeY = objTop + (objBottom - objTop) * 0.24;
    let chinY = objTop + (objBottom - objTop) * 0.48;
    if (hasSkin) {
      pCx = Math.max(0.12, Math.min(0.88, (skinXSum / skinCnt) / w));
      const faceCenterY = (skinYSum / skinCnt) / h;
      const faceH = Math.max(0.12, Math.min(0.55, (skinMaxY - skinMinY) / h));
      const cxPx = Math.round(pCx * w);
      const bandL = Math.max(1, cxPx - Math.round(w * 0.14));
      const bandR = Math.min(w - 2, cxPx + Math.round(w * 0.14));
      let detectedHead = Math.max(0.02, (skinMinY / h) - faceH * 0.35);
      for (let y = 2; y < Math.min(h - 2, skinMinY); y++) {
        let hit = 0;
        const ro = y * w;
        for (let x = bandL; x <= bandR; x++) {
          const p = (ro + x) << 2;
          const dist = Math.abs(rgba[p] - bgR) + Math.abs(rgba[p + 1] - bgG) + Math.abs(rgba[p + 2] - bgB);
          if (dist > 60 || mag[ro + x] > edgeTh) hit++;
        }
        if (hit >= (bandR - bandL + 1) * 0.22) {
          detectedHead = y / h;
          break;
        }
      }
      headTop = Math.max(0.01, Math.min(0.65, detectedHead));
      eyeY = Math.max(headTop + 0.06, Math.min(0.82, faceCenterY - faceH * 0.08));
      chinY = Math.max(eyeY + 0.08, Math.min(0.95, skinMaxY / h));
    }
    const portrait = {
      found: hasSkin || objValid,
      headTop, eyeY, chinY,
      bodyBottom: objBottom, left: objLeft, right: objRight, cx: pCx, cy: eyeY
    };

    let bestH = -1, bestHY = Math.round(h * 0.5);
    const yStart = Math.floor(h * 0.14), yEnd = Math.floor(h * 0.86);
    for (let y = yStart; y < yEnd; y++) {
      const score = rowGy[y] - rowGx[y] * 0.35;
      if (score > bestH) { bestH = score; bestHY = y; }
    }
    let bestV = -1, bestVX = Math.round(w * 0.5);
    for (let x = Math.floor(w * 0.14); x < Math.floor(w * 0.86); x++) {
      if (colGx[x] > bestV) { bestV = colGx[x]; bestVX = x; }
    }
    const landscape = {
      found: bestH > w * 18,
      horizonY: bestHY / h,
      vertX: bestVX / w
    };

    return {
      w, h, lumaGrid: Array.from(lumaGrid), portrait,
      object: { found: objValid, left: objLeft, right: objRight, top: objTop, bottom: objBottom, cx: objCx, cy: objCy },
      landscape
    };
  }

  function runAnalyzeAsync(imgData) {
    return new Promise((resolve) => {
      const fallback = () => {
        setTimeout(() => {
          try { resolve(analyzePixelsCore(imgData.data, imgData.width, imgData.height)); }
          catch (_) { resolve(null); }
        }, 0);
      };
      if (typeof Worker === 'undefined' || typeof Blob === 'undefined') { fallback(); return; }
      let workerUrl = null, worker = null;
      try {
        const code = 'var analyzePixelsCore=' + analyzePixelsCore.toString() + ';' +
          'self.onmessage=function(e){try{var d=e.data;var res=analyzePixelsCore(new Uint8ClampedArray(d.buf),d.w,d.h);self.postMessage({ok:true,res:res});}catch(err){self.postMessage({ok:false});}};';
        workerUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
        worker = new Worker(workerUrl);
        URL.revokeObjectURL(workerUrl); workerUrl = null;
        const timer = setTimeout(() => { try { worker.terminate(); } catch (_) {} fallback(); }, 2500);
        worker.onmessage = (e) => {
          clearTimeout(timer);
          try { worker.terminate(); } catch (_) {}
          if (e.data && e.data.ok) resolve(e.data.res); else fallback();
        };
        worker.onerror = () => {
          clearTimeout(timer);
          try { worker.terminate(); } catch (_) {}
          fallback();
        };
        const copy = new Uint8ClampedArray(imgData.data);
        worker.postMessage({ buf: copy.buffer, w: imgData.width, h: imgData.height }, [copy.buffer]);
      } catch (_) {
        if (workerUrl) URL.revokeObjectURL(workerUrl);
        if (worker) { try { worker.terminate(); } catch (__) {} }
        fallback();
      }
    });
  }

  async function analyzeImage(url) {
    try {
      const img = await new Promise((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = url;
      });
      const maxSide = 220;
      const sc = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const sw = Math.max(32, Math.round(img.naturalWidth * sc));
      const sh = Math.max(32, Math.round(img.naturalHeight * sc));
      const oc = document.createElement('canvas');
      oc.width = sw; oc.height = sh;
      const octx = oc.getContext('2d', { willReadFrequently: true });
      octx.drawImage(img, 0, 0, sw, sh);
      const idata = octx.getImageData(0, 0, sw, sh);
      oc.width = 0; oc.height = 0;
      return await runAnalyzeAsync(idata);
    } catch (_) {
      return null;
    }
  }

  function drawRoundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr);
    c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr);
    c.quadraticCurveTo(x, y, x + rr, y);
    c.closePath();
  }

  const SNAP_PX = 16;
  const SNAP_RELEASE_PX = 20;
  const HANDLE_HIT = 18;
  const PAD_TOP = 26;
  const PAD_BOT = 24;
  const PAD_SIDE = 44;

  let stageEl = null, canvas = null, ctx = null, badgeEl = null;
  let sourceImg = null, gpuBitmap = null, natW = 0, natH = 0;
  let stageW = 0, stageH = 0, dpr = 1;
  let aspectRatio = NaN;
  let cb = { left: 0, top: 0, width: 100, height: 100 };
  let imgCx = 0, imgCy = 0, scale = 1, baseScale = 1, rotateDeg = 0;

  let snapEnabled = true;
  let smartLines = true;
  let lastTone = 'dark';
  let guideMode = 'face';
  let snapMode = 'portrait';
  let snapMap = null;
  let activeSnapLines = [];
  let lastSnapKey = '';

  let presetFrames = [];
  let activeFrameId = '';
  let showPresetFrames = true;
  let focusedFrame = false;
  let computedFrames = [];
  let onFrameSelectCb = null;
  let frameMeta = { title: '', mmW: 0, mmH: 0, targetW: 0, targetH: 0, dpi: 300 };
  let snapHoldX = null;
  let snapHoldY = null;
  let snapZoomLabel = '';

  let onChangeCb = null;
  let rafId = 0, dirty = false, ready = false;
  let resizeObs = null;

  const pointers = new Map();
  let gesture = null;

  function requestDraw() {
    dirty = true;
    if (!rafId) {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (dirty && ready) { dirty = false; draw(); }
      });
    }
  }

  function getAvailBox() {
    const maxW = Math.max(80, Math.min(stageW * 0.84, stageW - PAD_SIDE * 2));
    const maxH = Math.max(80, Math.min(stageH * 0.82, stageH - PAD_TOP - PAD_BOT));
    const cx = stageW * 0.5;
    const cy = PAD_TOP + (stageH - PAD_TOP - PAD_BOT) * 0.5;
    return { maxW, maxH, cx, cy };
  }

  function resizeStage() {
    if (!stageEl || !canvas) return;
    const rect = stageEl.getBoundingClientRect();
    const nw = Math.max(160, Math.round(rect.width));
    const nh = Math.max(160, Math.round(rect.height));
    dpr = Math.min(3, window.devicePixelRatio || 1);
    const prevW = stageW, prevH = stageH;
    stageW = nw; stageH = nh;
    canvas.width = Math.round(nw * dpr);
    canvas.height = Math.round(nh * dpr);
    if (prevW > 0 && prevH > 0 && ready) {
      const k = Math.min(nw / prevW, nh / prevH);
      const oldCbCx = cb.left + cb.width / 2, oldCbCy = cb.top + cb.height / 2;
      initCropBox();
      const newCbCx = cb.left + cb.width / 2, newCbCy = cb.top + cb.height / 2;
      scale *= k;
      baseScale *= k;
      imgCx = newCbCx + (imgCx - oldCbCx) * k;
      imgCy = newCbCy + (imgCy - oldCbCy) * k;
    }
    requestDraw();
  }

  function computePresetFrameRects() {
    computedFrames = [];
    if (!showPresetFrames || focusedFrame || !presetFrames.length || !aspectRatio || !isFinite(aspectRatio) || !(stageW > 0 && stageH > 0)) return null;
    const { maxW, maxH, cx, cy } = getAvailBox();
    const allPhysical = presetFrames.every((f) => f.isId && f.mmW > 0 && f.mmH > 0);
    let rects = [];
    if (allPhysical) {
      let maxMmW = 1, maxMmH = 1;
      for (let i = 0; i < presetFrames.length; i++) {
        if (presetFrames[i].mmW > maxMmW) maxMmW = presetFrames[i].mmW;
        if (presetFrames[i].mmH > maxMmH) maxMmH = presetFrames[i].mmH;
      }
      const pxPerMm = Math.min(maxW / maxMmW, maxH / maxMmH);
      rects = presetFrames.map((f) => {
        const w = f.mmW * pxPerMm, h = f.mmH * pxPerMm;
        return { id: f.id, label: f.label, left: cx - w * 0.5, top: cy - h * 0.5, width: w, height: h, area: w * h };
      });
    } else {
      rects = presetFrames.map((f) => {
        const r = (f.w > 0 && f.h > 0) ? (f.w / f.h) : 1;
        let w, h;
        if (maxW / maxH > r) { h = maxH; w = h * r; } else { w = maxW; h = w / r; }
        return { id: f.id, label: f.label, left: cx - w * 0.5, top: cy - h * 0.5, width: w, height: h, area: w * h };
      });
    }
    rects.sort((a, b) => b.area - a.area);
    computedFrames = rects;
    return rects.find((r) => r.id === activeFrameId) || null;
  }

  function initCropBox() {
    const matched = computePresetFrameRects();
    if (matched) {
      cb = { left: matched.left, top: matched.top, width: matched.width, height: matched.height };
      return;
    }
    const { maxW, maxH, cx, cy } = getAvailBox();
    let w, h;
    if (aspectRatio && isFinite(aspectRatio) && aspectRatio > 0) {
      if (maxW / maxH > aspectRatio) { h = maxH; w = h * aspectRatio; }
      else { w = maxW; h = w / aspectRatio; }
    } else {
      const imgR = (natW > 0 && natH > 0) ? (natW / natH) : 1;
      if (maxW / maxH > imgR) { h = maxH; w = h * imgR; }
      else { w = maxW; h = w / imgR; }
    }
    cb = { left: cx - w * 0.5, top: cy - h * 0.5, width: w, height: h };
  }

  function fitImageInitial() {
    if (!natW || !natH) return;
    baseScale = Math.max(cb.width / natW, cb.height / natH);
    scale = baseScale;
    imgCx = cb.left + cb.width / 2;
    imgCy = cb.top + cb.height / 2;
    rotateDeg = 0;
    activeSnapLines = [];
  }

  function imgNormToStage(nx, ny) {
    const rad = (rotateDeg * Math.PI) / 180;
    const lx = (nx - 0.5) * natW * scale;
    const ly = (ny - 0.5) * natH * scale;
    const c = Math.cos(rad), s = Math.sin(rad);
    return { x: imgCx + lx * c - ly * s, y: imgCy + lx * s + ly * c };
  }

  function stageToImgNorm(sx, sy) {
    if (!natW || !natH || !scale) return { nx: 0.5, ny: 0.5 };
    const rad = (-rotateDeg * Math.PI) / 180;
    const vx = sx - imgCx, vy = sy - imgCy;
    const c = Math.cos(rad), s = Math.sin(rad);
    const lx = (vx * c - vy * s) / scale;
    const ly = (vx * s + vy * c) / scale;
    return { nx: lx / natW + 0.5, ny: ly / natH + 0.5 };
  }

  function sampleCropLuma() {
    if (!snapMap || !snapMap.lumaGrid || snapMap.lumaGrid.length < 256) return 100;
    const grid = snapMap.lumaGrid;
    let sum = 0, cnt = 0;
    for (let iy = 0; iy < 5; iy++) {
      const sy = cb.top + cb.height * (0.1 + iy * 0.2);
      for (let ix = 0; ix < 5; ix++) {
        const sx = cb.left + cb.width * (0.1 + ix * 0.2);
        const pt = stageToImgNorm(sx, sy);
        if (pt.nx >= 0 && pt.nx <= 1 && pt.ny >= 0 && pt.ny <= 1) {
          const gx = Math.max(0, Math.min(15, Math.floor(pt.nx * 16)));
          const gy = Math.max(0, Math.min(15, Math.floor(pt.ny * 16)));
          sum += grid[gy * 16 + gx];
          cnt++;
        }
      }
    }
    return cnt ? (sum / cnt) : 100;
  }

  function resolveLinePalette() {
    if (!smartLines) {
      return {
        guideMain: 'rgba(255,255,255,0.65)',
        guideStrong: 'rgba(255,255,255,0.85)',
        guideHalo: '',
        ellipse: 'rgba(250, 204, 21, 0.92)',
        frame: '#facc15',
        frameGlow: 'rgba(250, 204, 21, 0.9)',
        corner: '#fef08a',
        snap: '#00f0ff',
        snapGlow: 'rgba(0, 240, 255, 0.85)',
        otherFrame: 'rgba(255, 255, 255, 0.72)'
      };
    }
    const avg = sampleCropLuma();
    if (lastTone === 'light') {
      if (avg < 152) lastTone = avg < 110 ? 'dark' : 'mid';
    } else if (lastTone === 'dark') {
      if (avg > 125) lastTone = avg > 168 ? 'light' : 'mid';
    } else {
      if (avg > 168) lastTone = 'light';
      else if (avg < 110) lastTone = 'dark';
    }

    if (lastTone === 'light') {
      return {
        guideMain: 'rgba(15, 23, 42, 0.68)',
        guideStrong: 'rgba(15, 23, 42, 0.84)',
        guideHalo: 'rgba(255, 255, 255, 0.55)',
        ellipse: 'rgba(29, 78, 216, 0.88)',
        frame: '#1d4ed8',
        frameGlow: 'rgba(29, 78, 216, 0.65)',
        corner: '#0f172a',
        snap: '#0284c7',
        snapGlow: 'rgba(2, 132, 199, 0.65)',
        otherFrame: 'rgba(15, 23, 42, 0.58)'
      };
    }
    if (lastTone === 'mid') {
      return {
        guideMain: 'rgba(255, 255, 255, 0.84)',
        guideStrong: 'rgba(255, 255, 255, 0.95)',
        guideHalo: 'rgba(15, 23, 42, 0.62)',
        ellipse: 'rgba(250, 204, 21, 0.94)',
        frame: '#facc15',
        frameGlow: 'rgba(15, 23, 42, 0.65)',
        corner: '#fef08a',
        snap: '#06b6d4',
        snapGlow: 'rgba(6, 182, 212, 0.75)',
        otherFrame: 'rgba(255, 255, 255, 0.78)'
      };
    }
    return {
      guideMain: 'rgba(255, 255, 255, 0.78)',
      guideStrong: 'rgba(255, 255, 255, 0.92)',
      guideHalo: '',
      ellipse: 'rgba(253, 224, 71, 0.95)',
      frame: '#fde047',
      frameGlow: 'rgba(253, 224, 71, 0.85)',
      corner: '#fef9c3',
      snap: '#22d3ee',
      snapGlow: 'rgba(34, 211, 238, 0.85)',
      otherFrame: 'rgba(255, 255, 255, 0.76)'
    };
  }

  function formatMm(v) {
    if (!(v > 0) || !isFinite(v)) return '';
    const rounded = Math.round(v * 10) / 10;
    return (Math.abs(rounded - Math.round(rounded)) < 0.05 ? String(Math.round(rounded)) : rounded.toFixed(1)) + 'mm';
  }

  function getCurrentMmDims() {
    const dpi = Math.max(72, frameMeta.dpi || 300);
    if (aspectRatio && isFinite(aspectRatio) && aspectRatio > 0) {
      if (frameMeta.mmW > 0 && frameMeta.mmH > 0) return { mmW: frameMeta.mmW, mmH: frameMeta.mmH };
      if (frameMeta.targetW > 0 && frameMeta.targetH > 0) {
        return { mmW: (frameMeta.targetW / dpi) * 25.4, mmH: (frameMeta.targetH / dpi) * 25.4 };
      }
    }
    const baseW = frameMeta.targetW || 800;
    const curRatio = (cb.width > 0 && cb.height > 0) ? (cb.width / cb.height) : 1;
    const mmW = (baseW / dpi) * 25.4;
    const mmH = ((baseW / curRatio) / dpi) * 25.4;
    return { mmW, mmH };
  }

  function computeMagneticSnap(candCx, candCy) {
    if (!snapEnabled) { activeSnapLines = []; lastSnapKey = ''; snapHoldX = null; snapHoldY = null; return { cx: candCx, cy: candCy }; }
    const savedCx = imgCx, savedCy = imgCy;
    imgCx = candCx; imgCy = candCy;

    const cbL = cb.left, cbR = cb.left + cb.width, cbT = cb.top, cbB = cb.top + cb.height;
    const cbCx = cbL + cb.width * 0.5, cbCy = cbT + cb.height * 0.5;

    const xCands = [], yCands = [];
    const halfW = (natW * scale) * 0.5, halfH = (natH * scale) * 0.5;

    xCands.push({ cur: imgCx, target: cbCx, label: '중심X', prio: 1 });
    xCands.push({ cur: imgCx - halfW, target: cbL, label: '좌측끝', prio: 0 });
    xCands.push({ cur: imgCx + halfW, target: cbR, label: '우측끝', prio: 0 });
    yCands.push({ cur: imgCy, target: cbCy, label: '중심Y', prio: 1 });
    yCands.push({ cur: imgCy - halfH, target: cbT, label: '상단끝', prio: 0 });
    yCands.push({ cur: imgCy + halfH, target: cbB, label: '하단끝', prio: 0 });

    if (snapMap) {
      if (snapMode === 'portrait' && snapMap.portrait && snapMap.portrait.found) {
        const p = snapMap.portrait;
        const pCenter = imgNormToStage(p.cx, p.eyeY);
        const pHead = imgNormToStage(p.cx, p.headTop);
        const pLeft = imgNormToStage(p.left, p.eyeY);
        const pRight = imgNormToStage(p.right, p.eyeY);
        const pBottom = imgNormToStage(p.cx, p.bodyBottom);
        xCands.push({ cur: pCenter.x, target: cbCx, label: '인물중심', prio: 3 });
        xCands.push({ cur: pLeft.x, target: cbL + cb.width * 0.06, label: '인물좌측', prio: 2 });
        xCands.push({ cur: pRight.x, target: cbR - cb.width * 0.06, label: '인물우측', prio: 2 });
        if (guideMode === 'face') {
          yCands.push({ cur: pHead.y, target: cbT + cb.height * 0.10, label: '정수리', prio: 4 });
          yCands.push({ cur: pCenter.y, target: cbT + cb.height * 0.44, label: '눈높이', prio: 3 });
        } else {
          yCands.push({ cur: pHead.y, target: cbT + cb.height * 0.07, label: '머리선', prio: 3 });
          yCands.push({ cur: pBottom.y, target: cbB - cb.height * 0.04, label: '전신하단', prio: 2 });
        }
      } else if (snapMode === 'object' && snapMap.object && snapMap.object.found) {
        const o = snapMap.object;
        const oC = imgNormToStage(o.cx, o.cy);
        const oL = imgNormToStage(o.left, o.cy);
        const oR = imgNormToStage(o.right, o.cy);
        const oT = imgNormToStage(o.cx, o.top);
        const oB = imgNormToStage(o.cx, o.bottom);
        xCands.push({ cur: oC.x, target: cbCx, label: '사물중심X', prio: 3 });
        xCands.push({ cur: oL.x, target: cbL + cb.width * 0.06, label: '사물좌변', prio: 2 });
        xCands.push({ cur: oR.x, target: cbR - cb.width * 0.06, label: '사물우변', prio: 2 });
        yCands.push({ cur: oC.y, target: cbCy, label: '사물중심Y', prio: 3 });
        yCands.push({ cur: oT.y, target: cbT + cb.height * 0.06, label: '사물상변', prio: 2 });
        yCands.push({ cur: oB.y, target: cbB - cb.height * 0.06, label: '사물하변', prio: 2 });
      } else if (snapMode === 'landscape' && snapMap.landscape) {
        const l = snapMap.landscape;
        const h1 = imgNormToStage(0.5, l.horizonY);
        const v1 = imgNormToStage(l.vertX, 0.5);
        yCands.push({ cur: h1.y, target: cbT + cb.height * 0.3333, label: '지평선(상1/3)', prio: 4 });
        yCands.push({ cur: h1.y, target: cbT + cb.height * 0.6667, label: '지평선(하1/3)', prio: 4 });
        yCands.push({ cur: h1.y, target: cbCy, label: '지평선(중앙)', prio: 3 });
        xCands.push({ cur: v1.x, target: cbL + cb.width * 0.3333, label: '수직1/3', prio: 2 });
        xCands.push({ cur: v1.x, target: cbL + cb.width * 0.6667, label: '수직2/3', prio: 2 });
      }
    }

    let bestX = null, bestY = null;
    for (let i = 0; i < xCands.length; i++) {
      const c = xCands[i], d = Math.abs(c.target - c.cur);
      const th = (snapHoldX === c.label) ? SNAP_RELEASE_PX : SNAP_PX;
      if (d <= th && (!bestX || c.prio > bestX.prio || (c.prio === bestX.prio && d < bestX.dist))) {
        bestX = { delta: c.target - c.cur, target: c.target, label: c.label, prio: c.prio, dist: d };
      }
    }
    for (let i = 0; i < yCands.length; i++) {
      const c = yCands[i], d = Math.abs(c.target - c.cur);
      const th = (snapHoldY === c.label) ? SNAP_RELEASE_PX : SNAP_PX;
      if (d <= th && (!bestY || c.prio > bestY.prio || (c.prio === bestY.prio && d < bestY.dist))) {
        bestY = { delta: c.target - c.cur, target: c.target, label: c.label, prio: c.prio, dist: d };
      }
    }

    imgCx = savedCx; imgCy = savedCy;
    let outCx = candCx, outCy = candCy;
    const lines = [];
    snapHoldX = bestX ? bestX.label : null;
    snapHoldY = bestY ? bestY.label : null;
    if (bestX) { outCx += bestX.delta; lines.push({ type: 'v', pos: bestX.target, label: bestX.label }); }
    if (bestY) { outCy += bestY.delta; lines.push({ type: 'h', pos: bestY.target, label: bestY.label }); }
    activeSnapLines = lines;

    const key = lines.map((l) => l.label).join('|');
    if (key && key !== lastSnapKey && navigator.vibrate) {
      try { navigator.vibrate(14); } catch (_) {}
    }
    lastSnapKey = key;
    return { cx: outCx, cy: outCy };
  }

  function updateBadge() {
    if (!badgeEl) return;
    if (activeSnapLines.length || snapZoomLabel) {
      const parts = activeSnapLines.map((l) => l.label);
      if (snapZoomLabel) parts.push(snapZoomLabel);
      badgeEl.textContent = '자석 스냅: ' + parts.join(' · ');
      badgeEl.classList.remove('hidden');
      return;
    }
    if (snapMap) {
      const lbl = snapMode === 'portrait'
        ? (snapMap.portrait && snapMap.portrait.found ? '인물 경계 인식됨' : '인물 모드')
        : (snapMode === 'object'
          ? (snapMap.object && snapMap.object.found ? '사물 외곽 인식됨' : '사물·기계 모드')
          : (snapMap.landscape && snapMap.landscape.found ? '지평선 인식됨' : '풍경 모드'));
      badgeEl.textContent = lbl;
      badgeEl.classList.remove('hidden');
    } else {
      badgeEl.classList.add('hidden');
    }
  }

  function rectsOverlap(a, b) {
    return !(a.x + a.w + 2 < b.x || b.x + b.w + 2 < a.x || a.y + a.h + 2 < b.y || b.y + b.h + 2 < a.y);
  }

  function draw() {
    if (!ctx || !canvas) return;
    const pal = resolveLinePalette();
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, stageW, stageH);

    const drawable = gpuBitmap || sourceImg;
    if (drawable && natW > 0 && natH > 0) {
      ctx.save();
      ctx.translate(imgCx, imgCy);
      ctx.rotate((rotateDeg * Math.PI) / 180);
      ctx.scale(scale, scale);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(drawable, -natW / 2, -natH / 2, natW, natH);
      ctx.restore();
    }

    if (snapEnabled && snapMap && natW > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      if (snapMode === 'portrait' && snapMap.portrait && snapMap.portrait.found) {
        const p = snapMap.portrait;
        const p1 = imgNormToStage(p.left, p.headTop);
        const p2 = imgNormToStage(p.right, p.bodyBottom);
        ctx.strokeRect(Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
      } else if (snapMode === 'object' && snapMap.object && snapMap.object.found) {
        const o = snapMap.object;
        const p1 = imgNormToStage(o.left, o.top);
        const p2 = imgNormToStage(o.right, o.bottom);
        ctx.strokeRect(Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
      } else if (snapMode === 'landscape' && snapMap.landscape && snapMap.landscape.found) {
        const hy = imgNormToStage(0.5, snapMap.landscape.horizonY).y;
        ctx.beginPath(); ctx.moveTo(cb.left, hy); ctx.lineTo(cb.left + cb.width, hy); ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    ctx.beginPath();
    ctx.rect(0, 0, stageW, stageH);
    ctx.rect(cb.left, cb.top, cb.width, cb.height);
    ctx.fill('evenodd');
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(cb.left, cb.top, cb.width, cb.height);
    ctx.clip();

    const drawGuide = (x1, y1, x2, y2, color, lw, dash) => {
      ctx.save();
      ctx.setLineDash(dash || [4, 3]);
      if (pal.guideHalo) {
        ctx.strokeStyle = pal.guideHalo;
        ctx.lineWidth = lw + 1.4;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    };

    const cbL = cb.left, cbT = cb.top, cbW = cb.width, cbH = cb.height;
    drawGuide(cbL + cbW * 0.5, cbT, cbL + cbW * 0.5, cbT + cbH, pal.guideMain, 1.1, [4, 3]);
    drawGuide(cbL, cbT + cbH * 0.5, cbL + cbW, cbT + cbH * 0.5, pal.guideMain, 1.1, [4, 3]);

    if (guideMode === 'face') {
      drawGuide(cbL, cbT + cbH * 0.10, cbL + cbW, cbT + cbH * 0.10, pal.guideStrong, 1.15, [4, 3]);
      drawGuide(cbL, cbT + cbH * 0.44, cbL + cbW, cbT + cbH * 0.44, pal.guideStrong, 1.15, [4, 3]);
      drawGuide(cbL, cbT + cbH * 0.855, cbL + cbW, cbT + cbH * 0.855, pal.guideStrong, 1.15, [4, 3]);
      ctx.save();
      ctx.setLineDash([4, 3]);
      if (pal.guideHalo) {
        ctx.strokeStyle = pal.guideHalo;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.ellipse(cbL + cbW * 0.5, cbT + cbH * 0.48, cbW * 0.27, cbH * 0.375, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.ellipse;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cbL + cbW * 0.5, cbT + cbH * 0.48, cbW * 0.27, cbH * 0.375, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      drawGuide(cbL + cbW / 3, cbT, cbL + cbW / 3, cbT + cbH, pal.guideMain, 1.1, [4, 3]);
      drawGuide(cbL + (cbW * 2) / 3, cbT, cbL + (cbW * 2) / 3, cbT + cbH, pal.guideMain, 1.1, [4, 3]);
      drawGuide(cbL, cbT + cbH / 3, cbL + cbW, cbT + cbH / 3, pal.guideMain, 1.1, [4, 3]);
      drawGuide(cbL, cbT + (cbH * 2) / 3, cbL + cbW, cbT + (cbH * 2) / 3, pal.guideMain, 1.1, [4, 3]);
    }

    for (let i = 0; i < activeSnapLines.length; i++) {
      const s = activeSnapLines[i];
      ctx.save();
      ctx.strokeStyle = pal.snap;
      ctx.shadowColor = pal.snapGlow;
      ctx.shadowBlur = 7;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([]);
      ctx.beginPath();
      if (s.type === 'v') { ctx.moveTo(s.pos, cbT); ctx.lineTo(s.pos, cbT + cbH); }
      else { ctx.moveTo(cbL, s.pos); ctx.lineTo(cbL + cbW, s.pos); }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    if (showPresetFrames && !focusedFrame && computedFrames.length > 1) {
      ctx.save();
      ctx.font = '800 13.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
      ctx.textBaseline = 'middle';
      const placed = [];
      for (let i = 0; i < computedFrames.length; i++) {
        const fr = computedFrames[i];
        const isAct = fr.id === activeFrameId;
        if (!isAct) {
          ctx.save();
          ctx.strokeStyle = pal.otherFrame;
          ctx.lineWidth = 1.15;
          ctx.setLineDash([3, 2.5]);
          ctx.strokeRect(fr.left + 0.5, fr.top + 0.5, fr.width - 1, fr.height - 1);
          ctx.restore();
        }
        const tw = Math.ceil(ctx.measureText(fr.label).width) + 12;
        const th = 22;
        const candidates = [
          { x: fr.left + 3, y: fr.top + 3 },
          { x: Math.max(fr.left + 3, fr.left + fr.width - tw - 3), y: fr.top + 3 },
          { x: fr.left + 3, y: Math.max(fr.top + 3, fr.top + fr.height - th - 3) },
          { x: Math.max(fr.left + 3, fr.left + fr.width - tw - 3), y: Math.max(fr.top + 3, fr.top + fr.height - th - 3) }
        ];
        let chosen = null;
        for (let ci = 0; ci < candidates.length; ci++) {
          const cand = { x: candidates[(i + ci) % 4].x, y: candidates[(i + ci) % 4].y, w: tw, h: th };
          if (!placed.some((p) => rectsOverlap(p, cand))) { chosen = cand; break; }
        }
        if (!chosen) {
          chosen = { x: candidates[i % 2].x, y: candidates[i % 2].y, w: tw, h: th };
          for (let tries = 0; tries < 6 && placed.some((p) => rectsOverlap(p, chosen)); tries++) {
            chosen.y += th + 3;
          }
          chosen.y = Math.min(fr.top + fr.height - th - 2, chosen.y);
        }
        placed.push(chosen);
        fr.tagRect = chosen;

        drawRoundRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, 4);
        ctx.fillStyle = isAct ? 'rgba(250, 204, 21, 0.96)' : 'rgba(15, 23, 42, 0.80)';
        ctx.fill();
        ctx.strokeStyle = isAct ? '#fef08a' : 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([]);
        ctx.stroke();
        ctx.fillStyle = isAct ? '#111827' : '#ffffff';
        ctx.fillText(fr.label, chosen.x + 6, chosen.y + chosen.h * 0.5 + 0.5);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = pal.frame;
    ctx.lineWidth = (activeSnapLines.length || snapZoomLabel) ? 2.8 : 2.2;
    if (activeSnapLines.length || snapZoomLabel) {
      ctx.shadowColor = pal.frameGlow;
      ctx.shadowBlur = 9;
    }
    ctx.strokeRect(cbL, cbT, cbW, cbH);
    ctx.shadowBlur = 0;

    const cl = 15;
    ctx.strokeStyle = pal.corner;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cbL, cbT + cl); ctx.lineTo(cbL, cbT); ctx.lineTo(cbL + cl, cbT);
    ctx.moveTo(cbL + cbW - cl, cbT); ctx.lineTo(cbL + cbW, cbT); ctx.lineTo(cbL + cbW, cbT + cl);
    ctx.moveTo(cbL, cbT + cbH - cl); ctx.lineTo(cbL, cbT + cbH); ctx.lineTo(cbL + cl, cbT + cbH);
    ctx.moveTo(cbL + cbW - cl, cbT + cbH); ctx.lineTo(cbL + cbW, cbT + cbH); ctx.lineTo(cbL + cbW, cbT + cbH - cl);
    ctx.stroke();

    if (!aspectRatio || !isFinite(aspectRatio)) {
      ctx.fillStyle = pal.frame;
      const pts = [
        [cbL + cbW / 2, cbT], [cbL + cbW / 2, cbT + cbH],
        [cbL, cbT + cbH / 2], [cbL + cbW, cbT + cbH / 2]
      ];
      pts.forEach(([px, py]) => { ctx.fillRect(px - 4.5, py - 4.5, 9, 9); });
    }
    ctx.restore();

    // === v1.2.0: 선택 틀 상단 줄 위 중앙 기능 이름 + 가로/세로 mm 치수 ===
    const title = frameMeta && frameMeta.title ? frameMeta.title : '';
    if (title) {
      ctx.save();
      ctx.font = '800 12px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = Math.ceil(ctx.measureText(title).width) + 14;
      const th = 19;
      const tx = Math.max(4 + tw * 0.5, Math.min(stageW - 4 - tw * 0.5, cbL + cbW * 0.5));
      const ty = Math.max(th * 0.5 + 2, cbT - th * 0.5 - 3);
      drawRoundRect(ctx, tx - tw * 0.5, ty - th * 0.5, tw, th, 4);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillText(title, tx, ty + 0.5);
      ctx.restore();
    }

    const mm = getCurrentMmDims();
    const wTxt = formatMm(mm.mmW);
    const hTxt = formatMm(mm.mmH);
    if (wTxt && hTxt) {
      ctx.save();
      ctx.font = '700 10.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const bw = Math.ceil(ctx.measureText(wTxt).width) + 10;
      const bh = 16;
      const wx = Math.max(bw * 0.5 + 3, Math.min(stageW - bw * 0.5 - 3, cbL + cbW * 0.5));
      const wy = Math.min(stageH - bh * 0.5 - 2, cbT + cbH + bh * 0.5 + 3);
      drawRoundRect(ctx, wx - bw * 0.5, wy - bh * 0.5, bw, bh, 3);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(wTxt, wx, wy + 0.5);

      const hw = Math.ceil(ctx.measureText(hTxt).width) + 10;
      const hh = 16;
      const fitsRight = (cbL + cbW + hw + 5) <= stageW;
      const hx = fitsRight ? (cbL + cbW + hw * 0.5 + 3) : (cbL + cbW - hw * 0.5 - 4);
      const hy = Math.max(hh * 0.5 + 4, Math.min(stageH - hh * 0.5 - 4, cbT + cbH * 0.5));
      drawRoundRect(ctx, hx - hw * 0.5, hy - hh * 0.5, hw, hh, 3);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(hTxt, hx, hy + 0.5);
      ctx.restore();
    }

    ctx.restore();
    updateBadge();
  }

  function hitPresetTag(x, y) {
    if (!showPresetFrames || focusedFrame || computedFrames.length < 2) return null;
    for (let i = computedFrames.length - 1; i >= 0; i--) {
      const tr = computedFrames[i].tagRect;
      if (!tr) continue;
      if (x >= tr.x - 6 && x <= tr.x + tr.w + 6 && y >= tr.y - 6 && y <= tr.y + tr.h + 6) {
        return computedFrames[i];
      }
    }
    return null;
  }

  function hitResizeHandle(x, y) {
    if (aspectRatio && isFinite(aspectRatio)) return null;
    const l = cb.left, r = cb.left + cb.width, t = cb.top, b = cb.top + cb.height;
    const nearL = Math.abs(x - l) <= HANDLE_HIT, nearR = Math.abs(x - r) <= HANDLE_HIT;
    const nearT = Math.abs(y - t) <= HANDLE_HIT, nearB = Math.abs(y - b) <= HANDLE_HIT;
    if (nearL && nearT) return 'nw';
    if (nearR && nearT) return 'ne';
    if (nearL && nearB) return 'sw';
    if (nearR && nearB) return 'se';
    if (nearL && y > t && y < b) return 'w';
    if (nearR && y > t && y < b) return 'e';
    if (nearT && x > l && x < r) return 'n';
    if (nearB && x > l && x < r) return 's';
    return null;
  }

  function getLocalPt(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onPointerDown(e) {
    if (!ready) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const pt = getLocalPt(e);
    pointers.set(e.pointerId, pt);

    if (pointers.size === 1) {
      const hitFr = hitPresetTag(pt.x, pt.y);
      if (hitFr) {
        pointers.delete(e.pointerId);
        gesture = null;
        if (onFrameSelectCb) onFrameSelectCb(hitFr.id);
        else selectPresetFrame(hitFr.id, true, true);
        return;
      }
      const h = hitResizeHandle(pt.x, pt.y);
      if (h) {
        gesture = { kind: 'resize', handle: h, startX: pt.x, startY: pt.y, startCb: Object.assign({}, cb) };
      } else {
        gesture = { kind: 'pan', startX: pt.x, startY: pt.y, startCx: imgCx, startCy: imgCy };
      }
    } else if (pointers.size === 2) {
      const arr = Array.from(pointers.values());
      const dist = Math.max(10, Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y));
      const mid = { x: (arr[0].x + arr[1].x) * 0.5, y: (arr[0].y + arr[1].y) * 0.5 };
      gesture = { kind: 'pinch', startDist: dist, startMid: mid, startScale: scale, startCx: imgCx, startCy: imgCy };
    }
  }

  function onPointerMove(e) {
    if (!ready || !pointers.has(e.pointerId)) return;
    e.preventDefault();
    const pt = getLocalPt(e);
    pointers.set(e.pointerId, pt);
    if (!gesture) return;

    if (gesture.kind === 'pan' && pointers.size === 1) {
      const dx = pt.x - gesture.startX, dy = pt.y - gesture.startY;
      const snapped = computeMagneticSnap(gesture.startCx + dx, gesture.startCy + dy);
      imgCx = snapped.cx; imgCy = snapped.cy;
      requestDraw();
    } else if (gesture.kind === 'resize' && pointers.size === 1) {
      const dx = pt.x - gesture.startX, dy = pt.y - gesture.startY;
      const s = gesture.startCb, h = gesture.handle;
      let l = s.left, t = s.top, r = s.left + s.width, b = s.top + s.height;
      const minSize = 48;
      if (h.includes('w')) l = Math.max(4, Math.min(r - minSize, s.left + dx));
      if (h.includes('e')) r = Math.min(stageW - 4, Math.max(l + minSize, s.left + s.width + dx));
      if (h.includes('n')) t = Math.max(PAD_TOP, Math.min(b - minSize, s.top + dy));
      if (h.includes('s')) b = Math.min(stageH - PAD_BOT, Math.max(t + minSize, s.top + s.height + dy));
      cb = { left: l, top: t, width: r - l, height: b - t };
      requestDraw();
    } else if (gesture.kind === 'pinch' && pointers.size >= 2) {
      const arr = Array.from(pointers.values());
      const dist = Math.max(10, Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y));
      const mid = { x: (arr[0].x + arr[1].x) * 0.5, y: (arr[0].y + arr[1].y) * 0.5 };
      const mult = dist / gesture.startDist;
      let newScale = Math.max(baseScale * 0.2, Math.min(baseScale * 5, gesture.startScale * mult));
      let zLbl = '';
      if (snapEnabled && baseScale > 0) {
        const zTargets = [{ val: baseScale, lbl: '배율 100%' }];
        if (snapMap && snapMode === 'portrait' && snapMap.portrait && snapMap.portrait.found && guideMode === 'face') {
          const fSpan = Math.max(0.18, snapMap.portrait.chinY - snapMap.portrait.headTop);
          zTargets.push({ val: (0.75 * cb.height) / (fSpan * natH), lbl: '얼굴배율 맞춤' });
        } else if (snapMap && snapMode === 'object' && snapMap.object && snapMap.object.found) {
          const ow = Math.max(0.15, snapMap.object.right - snapMap.object.left) * natW;
          const oh = Math.max(0.15, snapMap.object.bottom - snapMap.object.top) * natH;
          zTargets.push({ val: Math.min((cb.width * 0.86) / ow, (cb.height * 0.86) / oh), lbl: '사물배율 맞춤' });
        }
        for (let i = 0; i < zTargets.length; i++) {
          const zt = zTargets[i];
          if (zt.val > 0 && Math.abs(newScale - zt.val) / zt.val <= 0.045) {
            newScale = Math.max(baseScale * 0.2, Math.min(baseScale * 5, zt.val));
            zLbl = zt.lbl;
            break;
          }
        }
      }
      if (zLbl && zLbl !== snapZoomLabel && navigator.vibrate) { try { navigator.vibrate(12); } catch (_) {} }
      snapZoomLabel = zLbl;
      const ratio = newScale / gesture.startScale;
      scale = newScale;
      const candCx = mid.x + (gesture.startCx - gesture.startMid.x) * ratio;
      const candCy = mid.y + (gesture.startCy - gesture.startMid.y) * ratio;
      const snapped = computeMagneticSnap(candCx, candCy);
      imgCx = snapped.cx; imgCy = snapped.cy;
      requestDraw();
      if (onChangeCb) onChangeCb(false, scale / (baseScale || 1));
    }
  }

  function onPointerUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      gesture = null;
      snapZoomLabel = '';
      if (onChangeCb) onChangeCb(false, scale / (baseScale || 1));
    } else if (pointers.size === 1) {
      const rem = Array.from(pointers.values())[0];
      gesture = { kind: 'pan', startX: rem.x, startY: rem.y, startCx: imgCx, startCy: imgCy };
    }
  }

  function onWheel(e) {
    if (!ready) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.925;
    const pt = getLocalPt(e);
    const newScale = Math.max(baseScale * 0.2, Math.min(baseScale * 5, scale * factor));
    const ratio = newScale / scale;
    scale = newScale;
    imgCx = pt.x + (imgCx - pt.x) * ratio;
    imgCy = pt.y + (imgCy - pt.y) * ratio;
    activeSnapLines = [];
    requestDraw();
    if (onChangeCb) onChangeCb(false, scale / (baseScale || 1));
  }

  function applySavedData(d) {
    if (!d || !(d.width > 0) || !(d.height > 0) || !natW || !natH) return;
    rotateDeg = Number(d.rotate) || 0;
    const rad = (rotateDeg * Math.PI) / 180;
    scale = Math.max(baseScale * 0.2, Math.min(baseScale * 5, cb.width / d.width));
    const localCx = d.x + d.width * 0.5 - natW * 0.5;
    const localCy = d.y + d.height * 0.5 - natH * 0.5;
    const c = Math.cos(rad), s = Math.sin(rad);
    const vx = (localCx * c - localCy * s) * scale;
    const vy = (localCx * s + localCy * c) * scale;
    imgCx = cb.left + cb.width * 0.5 - vx;
    imgCy = cb.top + cb.height * 0.5 - vy;
  }

  function getData() {
    if (!ready || !natW || !natH || !scale) return null;
    const rad = (rotateDeg * Math.PI) / 180;
    const cbCx = cb.left + cb.width * 0.5, cbCy = cb.top + cb.height * 0.5;
    const vx = cbCx - imgCx, vy = cbCy - imgCy;
    const c = Math.cos(-rad), s = Math.sin(-rad);
    const localCx = (vx * c - vy * s) / scale;
    const localCy = (vx * s + vy * c) / scale;
    const w = cb.width / scale, h = cb.height / scale;
    return {
      x: Math.round(natW * 0.5 + localCx - w * 0.5),
      y: Math.round(natH * 0.5 + localCy - h * 0.5),
      width: Math.max(1, Math.round(w)),
      height: Math.max(1, Math.round(h)),
      rotate: rotateDeg,
      scaleX: 1,
      scaleY: 1
    };
  }

  function renderCanvas(width, height, fillWhite) {
    if (!ready || !sourceImg || !natW || !natH) return null;
    const out = document.createElement('canvas');
    out.width = width; out.height = height;
    const octx = out.getContext('2d');
    if (fillWhite) { octx.fillStyle = '#ffffff'; octx.fillRect(0, 0, width, height); }
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    const sx = width / cb.width, sy = height / cb.height;
    octx.save();
    octx.scale(sx, sy);
    octx.translate(imgCx - cb.left, imgCy - cb.top);
    octx.rotate((rotateDeg * Math.PI) / 180);
    octx.scale(scale, scale);
    octx.drawImage(sourceImg, -natW / 2, -natH / 2, natW, natH);
    octx.restore();
    return out;
  }

  function destroy() {
    ready = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }
    if (canvas) {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.width = 0; canvas.height = 0;
      canvas.remove();
      canvas = null;
    }
    if (badgeEl) { badgeEl.remove(); badgeEl = null; }
    if (gpuBitmap) { try { gpuBitmap.close(); } catch (_) {} gpuBitmap = null; }
    pointers.clear();
    gesture = null;
    ctx = null; sourceImg = null; natW = 0; natH = 0; activeSnapLines = []; lastSnapKey = ''; focusedFrame = false; snapHoldX = null; snapHoldY = null; snapZoomLabel = '';
  }

  function init(imgEl, ratio, savedData, onChange, snapDataOpt) {
    destroy();
    if (!imgEl || !imgEl.parentElement) return;
    stageEl = imgEl.parentElement;
    aspectRatio = (ratio && isFinite(ratio) && ratio > 0) ? ratio : NaN;
    onChangeCb = onChange || null;
    if (snapDataOpt !== undefined) snapMap = snapDataOpt;

    imgEl.classList.add('hidden');
    canvas = document.createElement('canvas');
    canvas.className = 'ce-canvas';
    ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
    stageEl.appendChild(canvas);

    badgeEl = document.createElement('div');
    badgeEl.className = 'ce-badge hidden';
    stageEl.appendChild(badgeEl);

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => resizeStage());
      resizeObs.observe(stageEl);
    }

    const startWithImg = (img) => {
      if (!canvas) return;
      sourceImg = img;
      natW = img.naturalWidth; natH = img.naturalHeight;
      resizeStage();
      initCropBox();
      fitImageInitial();
      if (savedData) applySavedData(savedData);
      ready = true;
      requestDraw();
      if (onChangeCb) onChangeCb(!savedData, scale / (baseScale || 1));

      if (typeof createImageBitmap === 'function') {
        createImageBitmap(img).then((bm) => {
          if (!ready || sourceImg !== img) { try { bm.close(); } catch (_) {} return; }
          if (gpuBitmap) { try { gpuBitmap.close(); } catch (_) {} }
          gpuBitmap = bm;
          requestDraw();
        }).catch(() => {});
      }
    };

    const loader = new Image();
    loader.onload = () => startWithImg(loader);
    loader.onerror = () => { ready = false; };
    loader.src = imgEl.src;
  }

  function rescaleTransformForBox(srcRect, dstRect) {
    if (!srcRect || !dstRect || !(srcRect.width > 0 && srcRect.height > 0 && dstRect.width > 0 && dstRect.height > 0)) return;
    const oldCx = srcRect.left + srcRect.width * 0.5;
    const oldCy = srcRect.top + srcRect.height * 0.5;
    const newCx = dstRect.left + dstRect.width * 0.5;
    const newCy = dstRect.top + dstRect.height * 0.5;
    const k = Math.max(dstRect.width / srcRect.width, dstRect.height / srcRect.height);
    baseScale = Math.max(dstRect.width / natW, dstRect.height / natH);
    scale = Math.max(baseScale * 0.2, Math.min(baseScale * 5, scale * k));
    imgCx = newCx + (imgCx - oldCx) * k;
    imgCy = newCy + (imgCy - oldCy) * k;
  }

  function applyFrameLayout(keepTransform, prevRect) {
    const tf = presetFrames.find((f) => f.id === activeFrameId);
    if (tf && tf.w > 0 && tf.h > 0) aspectRatio = tf.w / tf.h;
    const matched = computePresetFrameRects();
    if (matched) {
      aspectRatio = matched.width / matched.height;
      cb = { left: matched.left, top: matched.top, width: matched.width, height: matched.height };
    } else {
      initCropBox();
    }
    if (!ready || !natW || !natH) return;
    if (keepTransform && prevRect) {
      rescaleTransformForBox(prevRect, cb);
    } else if (keepTransform) {
      baseScale = Math.max(cb.width / natW, cb.height / natH);
    } else {
      const oldRel = baseScale ? (scale / baseScale) : 1;
      baseScale = Math.max(cb.width / natW, cb.height / natH);
      scale = Math.max(baseScale * 0.2, Math.min(baseScale * 5, baseScale * oldRel));
    }
    activeSnapLines = []; snapHoldX = null; snapHoldY = null; snapZoomLabel = '';
    requestDraw();
    if (onChangeCb) onChangeCb(false, scale / (baseScale || 1));
  }

  function selectPresetFrame(id, keepTransform, focusOn) {
    const prevMatched = computedFrames.find((r) => r.id === (id || activeFrameId)) || Object.assign({}, cb);
    activeFrameId = id || '';
    if (typeof focusOn === 'boolean') focusedFrame = focusOn;
    applyFrameLayout(keepTransform, prevMatched);
  }

  return {
    init,
    destroy,
    analyzeImage,
    getInstance: () => (ready ? canvas : null),
    getBaseZoom: () => baseScale,
    getZoomRel: () => (baseScale ? scale / baseScale : 1),
    setSnapData(data) { snapMap = data || null; requestDraw(); },
    setFrameMeta(meta) { frameMeta = Object.assign({ title: '', mmW: 0, mmH: 0, targetW: 0, targetH: 0, dpi: 300 }, meta || {}); requestDraw(); },
    setSmartLines(on) { smartLines = !!on; requestDraw(); },
    getSmartLines: () => smartLines,
    setOnFrameSelect(cbFn) { onFrameSelectCb = typeof cbFn === 'function' ? cbFn : null; },
    isFocusedFrame: () => focusedFrame,
    setFocusedFrame(on) {
      const prevRect = (!focusedFrame && on && computedFrames.find((r) => r.id === activeFrameId)) || Object.assign({}, cb);
      focusedFrame = !!on;
      if (!ready) { computePresetFrameRects(); return; }
      applyFrameLayout(true, prevRect);
    },
    setShowPresetFrames(on) {
      const prevRect = Object.assign({}, cb);
      showPresetFrames = !!on;
      focusedFrame = false;
      if (!ready) { computePresetFrameRects(); return; }
      applyFrameLayout(true, prevRect);
    },
    getShowPresetFrames: () => showPresetFrames,
    setPresetFrames(frames, actId, keepTransform, focusOn) {
      const prevMatched = computedFrames.find((r) => r.id === (actId || activeFrameId)) || Object.assign({}, cb);
      presetFrames = Array.isArray(frames) ? frames : [];
      activeFrameId = actId || '';
      if (typeof focusOn === 'boolean') focusedFrame = focusOn;
      if (!ready) { computePresetFrameRects(); return; }
      applyFrameLayout(keepTransform, prevMatched);
    },
    selectPresetFrame,
    setSnapMode(mode) { snapMode = mode || 'portrait'; activeSnapLines = []; snapHoldX = null; snapHoldY = null; requestDraw(); },
    getSnapMode: () => snapMode,
    setAspectRatio(ratio) {
      const prevRect = Object.assign({}, cb);
      aspectRatio = (ratio && isFinite(ratio) && ratio > 0) ? ratio : NaN;
      if (!ready) return;
      initCropBox();
      rescaleTransformForBox(prevRect, cb);
      activeSnapLines = []; snapHoldX = null; snapHoldY = null;
      requestDraw();
      if (onChangeCb) onChangeCb(false, scale / (baseScale || 1));
    },
    setGuideMode(mode) { guideMode = mode; requestDraw(); },
    getGuideMode: () => guideMode,
    setSnap(on) { snapEnabled = !!on; if (!snapEnabled) { activeSnapLines = []; lastSnapKey = ''; snapHoldX = null; snapHoldY = null; snapZoomLabel = ''; } requestDraw(); },
    getSnap: () => snapEnabled,
    setZoomRel(mult) {
      if (!ready) return;
      const cbCx = cb.left + cb.width * 0.5, cbCy = cb.top + cb.height * 0.5;
      const newScale = Math.max(baseScale * 0.2, Math.min(baseScale * 5, baseScale * mult));
      const ratio = newScale / scale;
      scale = newScale;
      imgCx = cbCx + (imgCx - cbCx) * ratio;
      imgCy = cbCy + (imgCy - cbCy) * ratio;
      requestDraw();
      if (onChangeCb) onChangeCb(false, scale / (baseScale || 1));
    },
    setRotate(deg) {
      if (!ready) return deg;
      const hitZero = snapEnabled && Math.abs(deg) <= 2.0;
      const t = hitZero ? 0 : deg;
      if (hitZero && rotateDeg !== 0 && navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
      rotateDeg = t;
      requestDraw();
      if (onChangeCb) onChangeCb(false, scale / (baseScale || 1));
      return t;
    },
    reset() {
      if (!ready) return;
      snapHoldX = null; snapHoldY = null; snapZoomLabel = '';
      initCropBox();
      fitImageInitial();
      requestDraw();
      if (onChangeCb) onChangeCb(true, 1);
    },
    getData,
    renderCanvas
  };
})();