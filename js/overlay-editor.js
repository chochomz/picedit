window.OverlayEditor = (function () {
  let stageEl = null, canvas = null, ctx = null;
  let baseCanvas = null, filteredCanvas = null, baseW = 0, baseH = 0;
  let stageW = 0, stageH = 0, dpr = 1;
  let imgRect = { x: 0, y: 0, w: 100, h: 100 };

  const defFilter = () => (window.FilterEngine ? window.FilterEngine.defaultConfig() : { tone: 'none', toneAmt: 75, bwDir: 'all', grain: 0, blur: 0, vignette: 0, decor: 'none', curlCorner: 'br', decorAmt: 35 });
  let items = [];
  let frameBorder = { style: 'none', color: '#ffffff', width: 6 };
  let filterCfg = defFilter();
  let compareOrig = false, selectedId = null, editingId = null;
  let undoStack = [], redoStack = [], snapLines = [], lastSnapKey = '';
  let rafId = 0, dirty = false, ready = false, resizeObs = null;
  let onChangeCb = null, onSelectCb = null, onInlineEditCb = null;
  let drag = null, lastTap = { time: 0, id: null };

  const HANDLE_R = 10, HANDLE_HIT = 20, ROT_OFFSET = 22, SNAP_PX = 7;
  const OPEN_SHAPES = new Set(['line', 'arrow', 'dblArrow', 'curveArrow']);
  const TAIL_SHAPES = new Set(['bubble', 'bubbleOval', 'bubbleRect', 'bubbleShout', 'cloudThought']);
  const ASYM_SHAPES = new Set(['arrow', 'blockArrow', 'curveArrow', 'triangle', 'heart', 'bubble', 'bubbleOval', 'bubbleRect', 'bubbleShout', 'cloud', 'cloudFluffy', 'cloudThought', 'cloudBurst']);

  const isClosedShape = (it) => !!(it && it.kind === 'shape' && !OPEN_SHAPES.has(it.shape || 'rect'));
  const isAsymShape = (it) => !!(it && it.kind === 'shape' && ASYM_SHAPES.has(it.shape || 'rect'));
  const cloneRuns = (runs) => (Array.isArray(runs) ? runs.map((r) => Object.assign({}, r)) : []);
  const cloneItems = (list) => (list || []).map((it) => { const c = Object.assign({}, it); if (it.runs) c.runs = cloneRuns(it.runs); if (it.innerRuns) c.innerRuns = cloneRuns(it.innerRuns); return c; });
  const cloneBorder = (b) => Object.assign({ style: 'none', color: '#ffffff', width: 6 }, b || {});
  const cloneFilter = (f) => Object.assign(defFilter(), f || {});
  const snapshotState = () => ({ items: cloneItems(items), border: cloneBorder(frameBorder), filter: cloneFilter(filterCfg) });

  function pushUndo() { undoStack.push(snapshotState()); if (undoStack.length > 25) undoStack.shift(); redoStack = []; }
  function isLightColor(hex) { const m = String(hex || '').replace('#', ''); if (m.length !== 6) return false; return (parseInt(m.slice(0, 2), 16) * 0.299 + parseInt(m.slice(2, 4), 16) * 0.587 + parseInt(m.slice(4, 6), 16) * 0.114) > 168; }

  function drawRoundRectPath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    c.beginPath();
    c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }

  function rebuildFilteredCache() {
    if (filteredCanvas) { filteredCanvas.width = 0; filteredCanvas.height = 0; filteredCanvas = null; }
    if (!baseCanvas || !(baseW > 0 && baseH > 0)) return;
    if (!window.FilterEngine || !window.FilterEngine.hasActive(filterCfg)) return;
    filteredCanvas = document.createElement('canvas'); filteredCanvas.width = baseW; filteredCanvas.height = baseH;
    filteredCanvas.getContext('2d').drawImage(baseCanvas, 0, 0, baseW, baseH);
    window.FilterEngine.applyAll(filteredCanvas, filterCfg, false);
  }

  function normalizeRuns(runs, fallbackText, fb) {
    const f = fb || {};
    if (Array.isArray(runs) && runs.length) {
      return runs.map((r) => ({ text: String(r.text != null ? r.text : ''), fontFamily: r.fontFamily || f.fontFamily || "'Noto Sans KR', sans-serif", color: r.color || f.color || '#ffffff', bold: r.bold !== undefined ? !!r.bold : (f.bold !== undefined ? !!f.bold : true), sizeRatio: Number(r.sizeRatio) || f.fontRatio || 0.10 }));
    }
    return [{ text: String(fallbackText != null ? fallbackText : ''), fontFamily: f.fontFamily || "'Noto Sans KR', sans-serif", color: f.color || '#ffffff', bold: f.bold !== undefined ? !!f.bold : true, sizeRatio: f.fontRatio || 0.10 }];
  }

  function splitRunsToLines(runs) {
    const lines = [[]];
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i], parts = String(r.text || '').split('\n');
      for (let p = 0; p < parts.length; p++) { if (p > 0) lines.push([]); if (parts[p].length > 0) lines[lines.length - 1].push(Object.assign({}, r, { text: parts[p] })); }
    }
    return lines;
  }

  function measureRichLines(c, runs, refMin, scaleMult) {
    const mult = scaleMult || 1, rawLines = splitRunsToLines(runs), measured = [];
    let maxW = 0, totalH = 0, maxFontPx = 6;
    for (let li = 0; li < rawLines.length; li++) {
      const segs = rawLines[li], outSegs = [];
      let lineW = 0, lineMaxF = Math.max(5, (runs[0] ? runs[0].sizeRatio : 0.10) * refMin * mult);
      for (let si = 0; si < segs.length; si++) {
        const s = segs[si], fpx = Math.max(5, (s.sizeRatio || 0.10) * refMin * mult);
        if (fpx > lineMaxF) lineMaxF = fpx; if (fpx > maxFontPx) maxFontPx = fpx;
        c.save(); c.font = `${s.bold ? '700' : '400'} ${fpx}px ${s.fontFamily || "'Noto Sans KR', sans-serif"}`;
        const w = c.measureText(s.text).width; c.restore();
        outSegs.push(Object.assign({}, s, { fpx, w })); lineW += w;
      }
      const lineH = lineMaxF * 1.28; if (lineW > maxW) maxW = lineW; totalH += lineH;
      measured.push({ segs: outSegs, lineW, lineH, lineMaxF });
    }
    return { lines: measured, maxW, totalH, maxFontPx };
  }

  function drawRichLines(c, m, bgStyle, fallbackColor) {
    let curY = -m.totalH * 0.5;
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (let li = 0; li < m.lines.length; li++) {
      const ln = m.lines[li], ly = curY + ln.lineH * 0.5;
      let curX = -ln.lineW * 0.5;
      for (let si = 0; si < ln.segs.length; si++) {
        const seg = ln.segs[si], col = seg.color || fallbackColor || '#ffffff', light = isLightColor(col);
        c.save(); c.font = `${seg.bold ? '700' : '400'} ${seg.fpx}px ${seg.fontFamily || "'Noto Sans KR', sans-serif"}`;
        if (bgStyle === 'stroke') { c.strokeStyle = light ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)'; c.lineWidth = Math.max(1.4, seg.fpx * 0.14); c.strokeText(seg.text, curX, ly); }
        else if (bgStyle === 'none') { c.shadowColor = light ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.65)'; c.shadowBlur = Math.max(1.5, seg.fpx * 0.11); c.shadowOffsetY = Math.max(1, seg.fpx * 0.04); }
        c.fillStyle = col; c.fillText(seg.text, curX, ly); c.restore();
        curX += seg.w;
      }
      curY += ln.lineH;
    }
  }

  function measureItemBoxPx(c, it, refW, refH) {
    const refMin = Math.min(refW, refH);
    if (it.kind === 'text') {
      const m = measureRichLines(c, normalizeRuns(it.runs, it.text || '텍스트', it), refMin, 1);
      return { w: Math.max(24, m.maxW + m.maxFontPx * 0.84), h: Math.max(16, m.totalH + m.maxFontPx * 0.56), rich: m };
    }
    return { w: Math.max(20, (it.w || 0.28) * refW), h: Math.max(18, (it.h || 0.22) * refH) };
  }

  function drawRegularPolygon(c, sides, rx, ry, startAngle) {
    c.beginPath();
    for (let i = 0; i < sides; i++) { const a = startAngle + (i * Math.PI * 2) / sides; if (i === 0) c.moveTo(Math.cos(a) * rx, Math.sin(a) * ry); else c.lineTo(Math.cos(a) * rx, Math.sin(a) * ry); }
    c.closePath();
  }

  /* 말풍선 4종(둥근/타원/직각/외침) 상·하·좌·우 꼬리 통합 빌더 */
  function buildBubblePath(c, sh, hw, hh, dir) {
    const d = dir || 'bottom';
    const w = hw * 2, h = hh * 2;
    const tL = (d === 'left') ? w * 0.20 : 0, tR = (d === 'right') ? w * 0.20 : 0;
    const tT = (d === 'top') ? h * 0.22 : 0, tB = (d === 'bottom') ? h * 0.22 : 0;
    const x1 = -hw + tL, x2 = hw - tR, y1 = -hh + tT, y2 = hh - tB;
    const bw = Math.max(8, x2 - x1), bh = Math.max(8, y2 - y1);
    const bCx = (x1 + x2) * 0.5, bCy = (y1 + y2) * 0.5;

    if (sh === 'bubbleOval') {
      const rx = bw * 0.5, ry = bh * 0.5;
      const tailAng = d === 'bottom' ? Math.PI * 0.62 : (d === 'top' ? -Math.PI * 0.38 : (d === 'left' ? Math.PI * 0.88 : Math.PI * 0.12));
      const a1 = tailAng - 0.18, a2 = tailAng + 0.18;
      const tx = d === 'left' ? -hw : (d === 'right' ? hw : bCx + Math.cos(tailAng) * rx * 1.15);
      const ty = d === 'top' ? -hh : (d === 'bottom' ? hh : bCy + Math.sin(tailAng) * ry * 1.15);
      c.beginPath();
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const ang = a2 + (i / steps) * (Math.PI * 2 - (a2 - a1));
        const px = bCx + Math.cos(ang) * rx, py = bCy + Math.sin(ang) * ry;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.lineTo(tx, ty);
      c.closePath();
      return { cx: bCx, cy: bCy, bw, bh };
    }

    if (sh === 'bubbleShout') {
      const rx = bw * 0.5, ry = bh * 0.5, spikes = 14;
      const targetAng = d === 'bottom' ? Math.PI * 0.5 : (d === 'top' ? -Math.PI * 0.5 : (d === 'left' ? Math.PI : 0));
      let bestK = 0, bestDiff = 99;
      for (let k = 0; k < spikes * 2; k += 2) {
        const a = -Math.PI * 0.5 + (k * Math.PI) / spikes;
        let diff = Math.abs(Math.atan2(Math.sin(a - targetAng), Math.cos(a - targetAng)));
        if (diff < bestDiff) { bestDiff = diff; bestK = k; }
      }
      c.beginPath();
      for (let k = 0; k < spikes * 2; k++) {
        const a = -Math.PI * 0.5 + (k * Math.PI) / spikes;
        const isOut = (k % 2 === 0);
        const mult = (k === bestK) ? 1.32 : (isOut ? 1.0 : 0.72);
        const px = bCx + Math.cos(a) * rx * mult, py = bCy + Math.sin(a) * ry * mult;
        if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
      return { cx: bCx, cy: bCy, bw: bw * 0.72, bh: bh * 0.72 };
    }

    const r = (sh === 'bubbleRect') ? 0 : Math.min(bw, bh) * 0.22;
    c.beginPath();
    c.moveTo(x1 + r, y1);
    if (d === 'top') {
      const m = x1 + bw * 0.34;
      c.lineTo(m, y1); c.lineTo(m - bw * 0.08, -hh); c.lineTo(m + bw * 0.16, y1);
    }
    c.lineTo(x2 - r, y1); if (r) c.quadraticCurveTo(x2, y1, x2, y1 + r);
    if (d === 'right') {
      const m = y1 + bh * 0.42;
      c.lineTo(x2, m); c.lineTo(hw, m + bh * 0.08); c.lineTo(x2, m + bh * 0.22);
    }
    c.lineTo(x2, y2 - r); if (r) c.quadraticCurveTo(x2, y2, x2 - r, y2);
    if (d === 'bottom') {
      const m = x1 + bw * 0.30;
      c.lineTo(m + bw * 0.16, y2); c.lineTo(m - bw * 0.06, hh); c.lineTo(m, y2);
    }
    c.lineTo(x1 + r, y2); if (r) c.quadraticCurveTo(x1, y2, x1, y2 - r);
    if (d === 'left') {
      const m = y1 + bh * 0.42;
      c.lineTo(x1, m + bh * 0.22); c.lineTo(-hw, m + bh * 0.08); c.lineTo(x1, m);
    }
    c.lineTo(x1, y1 + r); if (r) c.quadraticCurveTo(x1, y1, x1 + r, y1);
    c.closePath();
    return { cx: bCx, cy: bCy, bw, bh };
  }

  /* 닫힌 도형 통합 경로 생성기 (도형 그리기 + 모자이크/흐림 가리기 공용) */
  function buildClosedShapePath(c, sh, box, tailDir) {
    const hw = box.w * 0.5, hh = box.h * 0.5;
    let textBox = { cx: 0, cy: 0, bw: box.w, bh: box.h };
    if (sh === 'rect') { c.beginPath(); c.rect(-hw, -hh, box.w, box.h); }
    else if (sh === 'roundRect') { drawRoundRectPath(c, -hw, -hh, box.w, box.h, Math.min(box.w, box.h) * 0.22); }
    else if (sh === 'circle') { c.beginPath(); c.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2); }
    else if (sh === 'triangle') { c.beginPath(); c.moveTo(0, -hh); c.lineTo(hw, hh); c.lineTo(-hw, hh); c.closePath(); textBox.cy = hh * 0.22; }
    else if (sh === 'diamond') { c.beginPath(); c.moveTo(0, -hh); c.lineTo(hw, 0); c.lineTo(0, hh); c.lineTo(-hw, 0); c.closePath(); }
    else if (sh === 'pentagon') { drawRegularPolygon(c, 5, hw, hh, -Math.PI * 0.5); }
    else if (sh === 'hexagon') { drawRegularPolygon(c, 6, hw, hh, -Math.PI * 0.5); }
    else if (sh === 'star') { c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI * 0.5 + (k * Math.PI) / 5, r = (k % 2 === 0) ? 1 : 0.42; if (k === 0) c.moveTo(Math.cos(a) * hw * r, Math.sin(a) * hh * r); else c.lineTo(Math.cos(a) * hw * r, Math.sin(a) * hh * r); } c.closePath(); }
    else if (sh === 'heart') { c.beginPath(); c.moveTo(0, hh * 0.92); c.bezierCurveTo(-hw * 1.15, hh * 0.25, -hw * 1.05, -hh * 0.95, 0, -hh * 0.28); c.bezierCurveTo(hw * 1.05, -hh * 0.95, hw * 1.15, hh * 0.25, 0, hh * 0.92); c.closePath(); }
    else if (sh === 'blockArrow') {
      const shY = hh * 0.44, headX = hw * 0.16;
      c.beginPath();
      c.moveTo(-hw, -shY); c.lineTo(headX, -shY); c.lineTo(headX, -hh); c.lineTo(hw, 0);
      c.lineTo(headX, hh); c.lineTo(headX, shY); c.lineTo(-hw, shY); c.closePath();
    }
    else if (sh === 'bubble' || sh === 'bubbleOval' || sh === 'bubbleRect' || sh === 'bubbleShout') {
      textBox = buildBubblePath(c, sh, hw, hh, tailDir);
    }
    else if (sh === 'cloud') {
      c.beginPath();
      c.moveTo(-hw * 0.65, hh * 0.65);
      c.bezierCurveTo(-hw * 1.08, hh * 0.65, -hw * 1.08, -hh * 0.12, -hw * 0.58, -hh * 0.22);
      c.bezierCurveTo(-hw * 0.56, -hh * 0.95, hw * 0.18, -hh * 1.02, hw * 0.36, -hh * 0.36);
      c.bezierCurveTo(hw * 1.02, -hh * 0.42, hw * 1.12, hh * 0.65, hw * 0.58, hh * 0.65);
      c.closePath();
    }
    else if (sh === 'cloudFluffy') {
      c.beginPath();
      c.moveTo(-hw * 0.55, hh * 0.62);
      c.bezierCurveTo(-hw * 1.05, hh * 0.62, -hw * 1.05, -hh * 0.05, -hw * 0.68, -hh * 0.18);
      c.bezierCurveTo(-hw * 0.72, -hh * 0.82, -hw * 0.18, -hh * 0.96, 0, -hh * 0.62);
      c.bezierCurveTo(hw * 0.18, -hh * 0.96, hw * 0.72, -hh * 0.82, hw * 0.68, -hh * 0.18);
      c.bezierCurveTo(hw * 1.05, -hh * 0.05, hw * 1.05, hh * 0.62, hw * 0.55, hh * 0.62);
      c.bezierCurveTo(hw * 0.30, hh * 0.88, -hw * 0.30, hh * 0.88, -hw * 0.55, hh * 0.62);
      c.closePath();
    }
    else if (sh === 'cloudThought') {
      const d = tailDir || 'bottom';
      const offX = d === 'left' ? hw * 0.14 : (d === 'right' ? -hw * 0.14 : 0);
      const offY = d === 'top' ? hh * 0.16 : (d === 'bottom' ? -hh * 0.16 : 0);
      const sx = 0.84, sy = 0.80;
      c.beginPath();
      c.moveTo(offX - hw * 0.55 * sx, offY + hh * 0.58 * sy);
      c.bezierCurveTo(offX - hw * 1.05 * sx, offY + hh * 0.55 * sy, offX - hw * 1.02 * sx, offY - hh * 0.15 * sy, offX - hw * 0.60 * sx, offY - hh * 0.22 * sy);
      c.bezierCurveTo(offX - hw * 0.58 * sx, offY - hh * 0.92 * sy, offX + hw * 0.18 * sx, offY - hh * 0.98 * sy, offX + hw * 0.36 * sx, offY - hh * 0.32 * sy);
      c.bezierCurveTo(offX + hw * 1.02 * sx, offY - hh * 0.36 * sy, offX + hw * 1.08 * sx, offY + hh * 0.58 * sy, offX + hw * 0.55 * sx, offY + hh * 0.58 * sy);
      c.closePath();
      textBox = { cx: offX, cy: offY, bw: box.w * 0.72, bh: box.h * 0.64 };
    }
    else if (sh === 'cloudBurst') {
      const lobes = 12;
      c.beginPath();
      for (let i = 0; i < lobes; i++) {
        const a0 = (i / lobes) * Math.PI * 2, a1 = ((i + 1) / lobes) * Math.PI * 2, am = (a0 + a1) * 0.5;
        const x0 = Math.cos(a0) * hw * 0.78, y0 = Math.sin(a0) * hh * 0.78;
        const x1 = Math.cos(a1) * hw * 0.78, y1 = Math.sin(a1) * hh * 0.78;
        const cx = Math.cos(am) * hw * 1.12, cy = Math.sin(am) * hh * 1.12;
        if (i === 0) c.moveTo(x0, y0);
        c.quadraticCurveTo(cx, cy, x1, y1);
      }
      c.closePath();
    }
    else if (sh === 'ribbon') { const n = Math.min(hw * 0.28, hh * 0.85); c.beginPath(); c.moveTo(-hw, -hh); c.lineTo(hw, -hh); c.lineTo(hw - n, 0); c.lineTo(hw, hh); c.lineTo(-hw, hh); c.lineTo(-hw + n, 0); c.closePath(); }
    else if (sh === 'cross') { const ax = hw * 0.34, ay = hh * 0.34; c.beginPath(); c.moveTo(-ax, -hh); c.lineTo(ax, -hh); c.lineTo(ax, -ay); c.lineTo(hw, -ay); c.lineTo(hw, ay); c.lineTo(ax, ay); c.lineTo(ax, hh); c.lineTo(-ax, hh); c.lineTo(-ax, ay); c.lineTo(-hw, ay); c.lineTo(-hw, -ay); c.lineTo(-ax, -ay); c.closePath(); }
    return textBox;
  }

  /* v1.9.0: 닫힌 도형 내부 ROI 실시간 모자이크/흐림 가리기 렌더러 */
  function renderMaskedRegion(c, it, srcImgCanvas, originX, originY, refW, refH, cx, cy, rotRad, box) {
    if (!srcImgCanvas || !(srcImgCanvas.width > 0 && srcImgCanvas.height > 0)) return;
    const amt = Math.max(1, Math.min(100, Number(it.maskAmt) || 0));
    const mode = it.maskMode === 'blur' ? 'blur' : 'mosaic';
    const refMin = Math.min(refW, refH);
    const radius = Math.hypot(box.w * 0.5, box.h * 0.5) + 4;
    const x0 = Math.max(originX, cx - radius), y0 = Math.max(originY, cy - radius);
    const x1 = Math.min(originX + refW, cx + radius), y1 = Math.min(originY + refH, cy + radius);
    const dw = x1 - x0, dh = y1 - y0;
    if (dw < 2 || dh < 2) return;

    const sx = ((x0 - originX) / refW) * srcImgCanvas.width;
    const sy = ((y0 - originY) / refH) * srcImgCanvas.height;
    const sw = (dw / refW) * srcImgCanvas.width;
    const sh = (dh / refH) * srcImgCanvas.height;
    if (sw < 1 || sh < 1) return;

    const tmp = document.createElement('canvas');
    if (mode === 'mosaic') {
      const blockPx = Math.max(3, refMin * (0.011 + (amt / 100) * 0.056));
      tmp.width = Math.max(2, Math.round(dw / blockPx));
      tmp.height = Math.max(2, Math.round(dh / blockPx));
      const tctx = tmp.getContext('2d');
      tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'medium';
      tctx.drawImage(srcImgCanvas, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
    } else {
      const factor = 1.6 + (amt / 100) * 18;
      tmp.width = Math.max(3, Math.round(dw / factor));
      tmp.height = Math.max(3, Math.round(dh / factor));
      const tctx = tmp.getContext('2d');
      tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(srcImgCanvas, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
    }

    c.save();
    buildClosedShapePath(c, it.shape || 'rect', box, it.tailDir);
    c.clip();
    if (rotRad) c.rotate(-rotRad);
    c.translate(-cx, -cy);
    c.imageSmoothingEnabled = (mode === 'blur');
    if (mode === 'blur') c.imageSmoothingQuality = 'high';
    c.drawImage(tmp, 0, 0, tmp.width, tmp.height, x0, y0, dw, dh);
    c.restore();
    tmp.width = 0; tmp.height = 0;
  }

  function renderFrameBorder(c, b, x, y, w, h) {
    if (!b || !b.style || b.style === 'none' || b.style === 'round') return;
    const minS = Math.min(w, h), bw = Math.max(1.5, ((b.width || 6) / 300) * minS), col = b.color || '#ffffff';
    c.save();
    if (b.style === 'solid') { c.strokeStyle = col; c.lineWidth = bw; c.strokeRect(x + bw * 0.5, y + bw * 0.5, w - bw, h - bw); }
    else if (b.style === 'bold') { const lw = bw * 2.1; c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(x + lw * 0.5, y + lw * 0.5, w - lw, h - lw); }
    else if (b.style === 'double') {
      const o = Math.max(1.5, bw * 0.72), g = Math.max(2, bw * 0.85), inn = Math.max(1.2, bw * 0.42);
      c.strokeStyle = col; c.lineWidth = o; c.strokeRect(x + o * 0.5 + 1, y + o * 0.5 + 1, w - o - 2, h - o - 2);
      const off = o + g + inn * 0.5 + 1; c.lineWidth = inn; c.strokeRect(x + off, y + off, Math.max(4, w - off * 2), Math.max(4, h - off * 2));
    } else if (b.style === 'dashed') { c.strokeStyle = col; c.lineWidth = bw; c.setLineDash([bw * 2.4, bw * 1.4]); c.strokeRect(x + bw * 0.8, y + bw * 0.8, w - bw * 1.6, h - bw * 1.6); }
    else if (b.style === 'whiteFrame') {
      const mat = Math.max(bw * 1.8, minS * 0.032), bot = mat * 1.65;
      c.fillStyle = col; c.beginPath(); c.rect(x, y, w, h); c.rect(x + mat, y + mat, Math.max(4, w - mat * 2), Math.max(4, h - mat - bot)); c.fill('evenodd');
      c.strokeStyle = isLightColor(col) ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, minS * 0.003);
      c.strokeRect(x + mat, y + mat, Math.max(4, w - mat * 2), Math.max(4, h - mat - bot));
    } else if (b.style === 'classicFrame') {
      const m = Math.max(bw * 1.7, minS * 0.032);
      c.fillStyle = col; c.beginPath(); c.rect(x, y, w, h); c.rect(x + m, y + m, Math.max(4, w - m * 2), Math.max(4, h - m * 2)); c.fill('evenodd');
      c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = Math.max(1.5, m * 0.18); c.beginPath(); c.moveTo(x + w, y + 1); c.lineTo(x + 1, y + 1); c.lineTo(x + 1, y + h); c.stroke();
      c.strokeStyle = 'rgba(15,23,42,0.45)'; c.beginPath(); c.moveTo(x + w - 1, y + 1); c.lineTo(x + w - 1, y + h - 1); c.lineTo(x + 1, y + h - 1); c.stroke();
      c.strokeStyle = isLightColor(col) ? 'rgba(180,130,45,0.8)' : 'rgba(253,224,71,0.85)'; c.lineWidth = Math.max(1.2, m * 0.14);
      c.strokeRect(x + m * 0.68, y + m * 0.68, Math.max(4, w - m * 1.36), Math.max(4, h - m * 1.36));
    }
    c.restore();
  }

  function renderItemToCtx(c, it, originX, originY, refW, refH, skipTextIfEditing, srcImgCanvas) {
    const cx = originX + it.x * refW, cy = originY + it.y * refH;
    const box = measureItemBoxPx(c, it, refW, refH), refMin = Math.min(refW, refH), rotRad = ((it.rot || 0) * Math.PI) / 180;
    const isEditingThis = skipTextIfEditing && editingId === it.id;
    c.save();
    c.globalAlpha = Math.max(0.15, Math.min(1, (it.opacity != null ? it.opacity : 100) / 100));
    c.translate(cx, cy);
    if (rotRad) c.rotate(rotRad);
    if (it.kind === 'text') {
      if (!isEditingThis) {
        const col = it.color || '#ffffff', light = isLightColor(col);
        if (it.bgStyle === 'pill') { drawRoundRectPath(c, -box.w * 0.5, -box.h * 0.5, box.w, box.h, Math.min(14, box.h * 0.35)); c.fillStyle = light ? 'rgba(15,23,42,0.78)' : 'rgba(255,255,255,0.88)'; c.fill(); }
        drawRichLines(c, box.rich, it.bgStyle || 'stroke', col);
      }
    } else {
      const hw = box.w * 0.5, hh = box.h * 0.5, lw = Math.max(1.5, (it.strokeWidth || 3) * (refMin / 320)), col = it.color || '#ef4444';
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
      const sh = it.shape || 'rect';
      const hasMask = isClosedShape(it) && (it.maskAmt || 0) > 0 && srcImgCanvas;
      let textBox = { cx: 0, cy: 0, bw: box.w, bh: box.h };

      if (sh === 'line') { c.beginPath(); c.moveTo(-hw, 0); c.lineTo(hw, 0); c.stroke(); }
      else if (sh === 'arrow') { const head = Math.max(lw * 3.4, Math.min(box.w * 0.34, Math.min(box.w, box.h) * 0.52)); c.beginPath(); c.moveTo(-hw, 0); c.lineTo(hw - head * 0.65, 0); c.stroke(); c.beginPath(); c.moveTo(hw, 0); c.lineTo(hw - head, -head * 0.58); c.lineTo(hw - head * 0.78, 0); c.lineTo(hw - head, head * 0.58); c.closePath(); c.fill(); }
      else if (sh === 'dblArrow') { const head = Math.max(lw * 3.2, Math.min(box.w * 0.28, Math.min(box.w, box.h) * 0.5)); c.beginPath(); c.moveTo(-hw + head * 0.65, 0); c.lineTo(hw - head * 0.65, 0); c.stroke(); c.beginPath(); c.moveTo(hw, 0); c.lineTo(hw - head, -head * 0.56); c.lineTo(hw - head * 0.78, 0); c.lineTo(hw - head, head * 0.56); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-hw, 0); c.lineTo(-hw + head, -head * 0.56); c.lineTo(-hw + head * 0.78, 0); c.lineTo(-hw + head, head * 0.56); c.closePath(); c.fill(); }
      else if (sh === 'curveArrow') {
        const sx = -hw * 0.9, sy = hh * 0.58, cpx = -hw * 0.15, cpy = -hh * 1.05, ex = hw * 0.82, ey = -hh * 0.15;
        c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(cpx, cpy, ex, ey); c.stroke();
        const ang = Math.atan2(ey - cpy, ex - cpx), head = Math.max(lw * 3.3, Math.min(box.w, box.h) * 0.34);
        c.save(); c.translate(ex, ey); c.rotate(ang);
        c.beginPath(); c.moveTo(head * 0.35, 0); c.lineTo(-head * 0.72, -head * 0.52); c.lineTo(-head * 0.45, 0); c.lineTo(-head * 0.72, head * 0.52); c.closePath(); c.fill(); c.restore();
      } else {
        if (hasMask) {
          c.save(); c.globalAlpha = 1;
          renderMaskedRegion(c, it, srcImgCanvas, originX, originY, refW, refH, cx, cy, rotRad, box);
          c.restore();
          textBox = buildClosedShapePath(c, sh, box, it.tailDir);
        } else {
          textBox = buildClosedShapePath(c, sh, box, it.tailDir);
          if (it.fill) c.fill(); else c.stroke();
          if (sh === 'cloudThought') {
            const d = it.tailDir || 'bottom';
            const r1 = Math.min(hw, hh) * 0.14, r2 = r1 * 0.62;
            const p1 = d === 'bottom' ? [-hw * 0.25, hh * 0.66] : (d === 'top' ? [-hw * 0.25, -hh * 0.66] : (d === 'left' ? [-hw * 0.72, hh * 0.20] : [hw * 0.72, hh * 0.20]));
            const p2 = d === 'bottom' ? [-hw * 0.40, hh * 0.88] : (d === 'top' ? [-hw * 0.40, -hh * 0.88] : (d === 'left' ? [-hw * 0.90, hh * 0.36] : [hw * 0.90, hh * 0.36]));
            [ [p1, r1], [p2, r2] ].forEach(([pt, rr]) => { c.beginPath(); c.arc(pt[0], pt[1], rr, 0, Math.PI * 2); if (it.fill) c.fill(); else c.stroke(); });
          }
        }
      }

      if (!isEditingThis && isClosedShape(it) && ((it.innerRuns && it.innerRuns.length) || (it.innerText && it.innerText.trim()))) {
        const defCol = it.textColor || (it.fill ? (isLightColor(col) ? '#111827' : '#ffffff') : col);
        const inRuns = normalizeRuns(it.innerRuns, it.innerText || '', { fontFamily: it.textFontFamily || "'Noto Sans KR', sans-serif", color: defCol, bold: it.textBold !== undefined ? !!it.textBold : true, fontRatio: it.textSizeRatio || 0.08 });
        const m = measureRichLines(c, inRuns, refMin, 1);
        const fitSc = Math.min(1, (textBox.bw * 0.78) / Math.max(1, m.maxW), (textBox.bh * 0.76) / Math.max(1, m.totalH));
        c.save(); c.translate(textBox.cx, textBox.cy); if (fitSc < 1) c.scale(fitSc, fitSc);
        drawRichLines(c, m, it.textBgStyle || 'none', defCol); c.restore();
      }
    }
    c.restore();
    return box;
  }

  function requestDraw() { dirty = true; if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; if (dirty && ready) { dirty = false; draw(); } }); }
  function computeImgRect() {
    if (!(stageW > 0 && stageH > 0) || !(baseW > 0 && baseH > 0)) return;
    const availW = Math.max(40, stageW - 32), availH = Math.max(40, stageH - 32), ratio = baseW / baseH;
    let w, h; if (availW / availH > ratio) { h = availH; w = h * ratio; } else { w = availW; h = w / ratio; }
    imgRect = { x: (stageW - w) * 0.5, y: (stageH - h) * 0.5, w, h };
  }
  function resizeStage() {
    if (!stageEl || !canvas) return; const rect = stageEl.getBoundingClientRect(); if (rect.width < 40 || rect.height < 40) return;
    stageW = Math.max(160, Math.round(rect.width)); stageH = Math.max(160, Math.round(rect.height));
    dpr = Math.min(3, window.devicePixelRatio || 1); canvas.width = Math.round(stageW * dpr); canvas.height = Math.round(stageH * dpr);
    computeImgRect(); requestDraw();
  }

  function drawSelectionUI(it) {
    const cx = imgRect.x + it.x * imgRect.w, cy = imgRect.y + it.y * imgRect.h;
    const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h);
    const hw = box.w * 0.5 + 6, hh = box.h * 0.5 + 6, rotRad = ((it.rot || 0) * Math.PI) / 180;
    ctx.save(); ctx.translate(cx, cy); if (rotRad) ctx.rotate(rotRad);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.4; ctx.setLineDash([4, 3]); ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = 1.4; ctx.strokeRect(-hw, -hh, hw * 2, hh * 2); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(0, -hh); ctx.lineTo(0, -hh - ROT_OFFSET); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -hh - ROT_OFFSET, HANDLE_R - 1, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -hh - ROT_OFFSET, 2.5, 0, Math.PI * 2); ctx.fillStyle = '#0284c7'; ctx.fill();
    /* 좌상단 T (문자편집) */
    if (it.kind === 'text' || isClosedShape(it)) {
      ctx.beginPath(); ctx.arc(-hw, -hh, HANDLE_R, 0, Math.PI * 2); ctx.fillStyle = '#0f766e'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 11px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('T', -hw, -hh + 0.5);
    }
    /* 좌하단 🔄 (비대칭 도형 회전 / 말풍선 꼬리 4방향 전환) */
    if (isAsymShape(it)) {
      ctx.beginPath(); ctx.arc(-hw, hh, HANDLE_R, 0, Math.PI * 2); ctx.fillStyle = '#f59e0b'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save(); ctx.translate(-hw, hh); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 4.3, -Math.PI * 0.75, Math.PI * 0.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2.4, -4.6); ctx.lineTo(4.6, -2.1); ctx.lineTo(1.5, -1.6); ctx.stroke();
      ctx.restore();
    }
    /* 우하단 ↘ (크기조절) */
    ctx.beginPath(); ctx.arc(hw, hh, HANDLE_R, 0, Math.PI * 2); ctx.fillStyle = '#0ea5e9'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(hw - 3.5, hh - 3.5); ctx.lineTo(hw + 3.5, hh + 3.5); ctx.moveTo(hw + 0.5, hh + 3.5); ctx.lineTo(hw + 3.5, hh + 3.5); ctx.lineTo(hw + 3.5, hh + 0.5); ctx.stroke();
    /* 우상단 X (삭제) */
    ctx.beginPath(); ctx.arc(hw, -hh, HANDLE_R, 0, Math.PI * 2); ctx.fillStyle = '#ef4444'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(hw - 3.5, -hh - 3.5); ctx.lineTo(hw + 3.5, -hh + 3.5); ctx.moveTo(hw + 3.5, -hh - 3.5); ctx.lineTo(hw - 3.5, -hh + 3.5); ctx.stroke();
    ctx.restore();
  }

  function draw() {
    if (!ctx || !canvas) return;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, stageW, stageH);
    if (baseCanvas && baseW > 0 && baseH > 0) {
      const isRound = !compareOrig && frameBorder && frameBorder.style === 'round';
      const rVal = Math.max(2, Math.min(50, Number(frameBorder && frameBorder.width) || 16));
      const rPx = isRound ? Math.min(imgRect.w, imgRect.h) * 0.5 * (rVal / 50) : 0;

      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12;
      if (isRound) { drawRoundRectPath(ctx, imgRect.x, imgRect.y, imgRect.w, imgRect.h, rPx); ctx.fillStyle = 'rgba(255,255,255,0.02)'; ctx.fill(); }
      else { ctx.fillStyle = '#fff'; ctx.fillRect(imgRect.x, imgRect.y, imgRect.w, imgRect.h); }
      ctx.restore();

      ctx.save();
      if (isRound) drawRoundRectPath(ctx, imgRect.x, imgRect.y, imgRect.w, imgRect.h, rPx);
      else { ctx.beginPath(); ctx.rect(imgRect.x, imgRect.y, imgRect.w, imgRect.h); }
      ctx.clip();
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      const srcDraw = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas;
      ctx.drawImage(srcDraw, imgRect.x, imgRect.y, imgRect.w, imgRect.h);
      if (!compareOrig) {
        renderFrameBorder(ctx, frameBorder, imgRect.x, imgRect.y, imgRect.w, imgRect.h);
        for (let i = 0; i < items.length; i++) renderItemToCtx(ctx, items[i], imgRect.x, imgRect.y, imgRect.w, imgRect.h, true, srcDraw);
      }
      for (let i = 0; i < snapLines.length; i++) {
        ctx.save(); ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 3]); ctx.beginPath();
        if (snapLines[i] === 'v') { ctx.moveTo(imgRect.x + imgRect.w * 0.5, imgRect.y); ctx.lineTo(imgRect.x + imgRect.w * 0.5, imgRect.y + imgRect.h); }
        else { ctx.moveTo(imgRect.x, imgRect.y + imgRect.h * 0.5); ctx.lineTo(imgRect.x + imgRect.w, imgRect.y + imgRect.h * 0.5); }
        ctx.stroke(); ctx.restore();
      }
      ctx.restore();

      if (compareOrig) {
        ctx.save(); drawRoundRectPath(ctx, imgRect.x + 6, imgRect.y + 6, 62, 20, 99);
        ctx.fillStyle = 'rgba(15,23,42,0.82)'; ctx.fill(); ctx.fillStyle = '#fef08a';
        ctx.font = '800 10.5px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('원본 비교', imgRect.x + 37, imgRect.y + 16.5); ctx.restore();
      } else {
        const sel = items.find((x) => x.id === selectedId);
        if (sel && editingId !== sel.id) drawSelectionUI(sel);
      }
    }
    ctx.restore();
  }

  function toItemLocal(pt, it) { const vx = pt.x - (imgRect.x + it.x * imgRect.w), vy = pt.y - (imgRect.y + it.y * imgRect.h), rad = (-(it.rot || 0) * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad); return { lx: vx * c - vy * s, ly: vx * s + vy * c }; }
  function hitTestHandles(pt, it) {
    const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h), hw = box.w * 0.5 + 6, hh = box.h * 0.5 + 6, { lx, ly } = toItemLocal(pt, it);
    if ((it.kind === 'text' || isClosedShape(it)) && Math.hypot(lx + hw, ly + hh) <= HANDLE_HIT) return 'editText';
    if (isAsymShape(it) && Math.hypot(lx + hw, ly - hh) <= HANDLE_HIT) return 'flipDir';
    if (Math.hypot(lx - hw, ly + hh) <= HANDLE_HIT) return 'delete';
    if (Math.hypot(lx - hw, ly - hh) <= HANDLE_HIT) return 'resize';
    if (Math.hypot(lx, ly + hh + ROT_OFFSET) <= HANDLE_HIT) return 'rotate';
    return null;
  }
  function hitTestItem(pt) {
    for (let i = items.length - 1; i >= 0; i--) { const it = items[i], box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h), { lx, ly } = toItemLocal(pt, it); if (Math.abs(lx) <= box.w * 0.5 + 10 && Math.abs(ly) <= box.h * 0.5 + 10) return it; }
    return null;
  }
  function getItemScreenBox(id) {
    const it = items.find((x) => x.id === (id || selectedId)); if (!it || !ctx) return null;
    const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h);
    return { cx: imgRect.x + it.x * imgRect.w, cy: imgRect.y + it.y * imgRect.h, w: box.w, h: box.h, rot: it.rot || 0, imgRect: Object.assign({}, imgRect), stageW, stageH };
  }
  const getLocalPt = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const notifyChange = (emit) => { if (onChangeCb) onChangeCb(cloneItems(items), cloneBorder(frameBorder), cloneFilter(filterCfg), !!emit); };
  const notifySelect = () => { const s = items.find((x) => x.id === selectedId) || null; if (onSelectCb) onSelectCb(s ? cloneItems([s])[0] : null); };
  function blockPinchCollision(e) { if (e.type === 'gesturestart' || e.type === 'gesturechange' || (e.touches && e.touches.length >= 2)) e.preventDefault(); }

  function flipSelectedAsym() {
    const it = items.find((x) => x.id === selectedId);
    if (!it || !isAsymShape(it)) return false;
    compareOrig = false; pushUndo();
    if (TAIL_SHAPES.has(it.shape)) {
      const dirs = ['bottom', 'left', 'top', 'right'];
      const cur = dirs.indexOf(it.tailDir || 'bottom');
      it.tailDir = dirs[(cur + 1) % 4];
    } else {
      let nextRot = (Math.round((it.rot || 0) / 90) * 90 + 90);
      nextRot = ((nextRot + 180) % 360 + 360) % 360 - 180;
      it.rot = nextRot === -180 ? 180 : nextRot;
    }
    notifySelect(); notifyChange(true); requestDraw();
    return true;
  }

  function onPointerDown(e) {
    if (!ready || !baseCanvas || compareOrig) return;
    e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const pt = getLocalPt(e), curSel = items.find((x) => x.id === selectedId);
    if (curSel) {
      const h = hitTestHandles(pt, curSel);
      if (h === 'editText') { if (onInlineEditCb) onInlineEditCb(cloneItems([curSel])[0], getItemScreenBox(curSel.id)); return; }
      if (h === 'flipDir') { flipSelectedAsym(); return; }
      if (h === 'delete') { deleteSelected(); return; }
      if (h === 'resize') { pushUndo(); const cx = imgRect.x + curSel.x * imgRect.w, cy = imgRect.y + curSel.y * imgRect.h; drag = { kind: 'resize', id: curSel.id, pointerId: e.pointerId, cx, cy, startDist: Math.max(12, Math.hypot(pt.x - cx, pt.y - cy)), startW: curSel.w || 0.25, startH: curSel.h || 0.2, startFontRatio: curSel.fontRatio || 0.10, startRuns: cloneRuns(curSel.runs), moved: false }; return; }
      if (h === 'rotate') { pushUndo(); const cx = imgRect.x + curSel.x * imgRect.w, cy = imgRect.y + curSel.y * imgRect.h; drag = { kind: 'rotate', id: curSel.id, pointerId: e.pointerId, cx, cy, startAng: Math.atan2(pt.y - cy, pt.x - cx), startRot: curSel.rot || 0, moved: false }; return; }
    }
    const hit = hitTestItem(pt);
    if (hit) {
      const now = Date.now();
      if ((hit.kind === 'text' || isClosedShape(hit)) && lastTap.id === hit.id && (now - lastTap.time) < 340) { lastTap = { time: 0, id: null }; selectedId = hit.id; notifySelect(); requestDraw(); if (onInlineEditCb) onInlineEditCb(cloneItems([hit])[0], getItemScreenBox(hit.id)); return; }
      lastTap = { time: now, id: hit.id }; selectedId = hit.id;
      const idx = items.indexOf(hit); if (idx >= 0 && idx < items.length - 1) { items.splice(idx, 1); items.push(hit); }
      pushUndo(); drag = { kind: 'move', id: hit.id, pointerId: e.pointerId, startX: pt.x, startY: pt.y, origX: hit.x, origY: hit.y, moved: false };
      notifySelect(); requestDraw();
    } else { selectedId = null; drag = null; notifySelect(); requestDraw(); }
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return; e.preventDefault();
    const it = items.find((x) => x.id === drag.id); if (!it) return;
    const pt = getLocalPt(e);
    if (drag.kind === 'move') {
      if (Math.abs(pt.x - drag.startX) > 2 || Math.abs(pt.y - drag.startY) > 2) drag.moved = true;
      let nx = Math.max(0.03, Math.min(0.97, drag.origX + (pt.x - drag.startX) / Math.max(1, imgRect.w)));
      let ny = Math.max(0.03, Math.min(0.97, drag.origY + (pt.y - drag.startY) / Math.max(1, imgRect.h)));
      const sl = []; if (Math.abs(nx - 0.5) <= SNAP_PX / Math.max(1, imgRect.w)) { nx = 0.5; sl.push('v'); } if (Math.abs(ny - 0.5) <= SNAP_PX / Math.max(1, imgRect.h)) { ny = 0.5; sl.push('h'); }
      snapLines = sl; const key = sl.join('|'); if (key && key !== lastSnapKey && navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} } lastSnapKey = key;
      it.x = nx; it.y = ny; requestDraw();
    } else if (drag.kind === 'resize') {
      drag.moved = true;
      if (it.kind === 'text') {
        const mult = Math.max(10, Math.hypot(pt.x - drag.cx, pt.y - drag.cy)) / drag.startDist;
        const clamped = Math.max(0.025, Math.min(0.25, drag.startFontRatio * mult)), ratio = clamped / Math.max(0.01, drag.startFontRatio);
        it.fontRatio = clamped;
        if (drag.startRuns && drag.startRuns.length) it.runs = drag.startRuns.map((r) => Object.assign({}, r, { sizeRatio: Math.max(0.025, Math.min(0.25, (r.sizeRatio || drag.startFontRatio) * ratio)) }));
      } else {
        const loc = toItemLocal(pt, it);
        it.w = Math.max(0.06, Math.min(0.96, (Math.abs(loc.lx) * 2) / Math.max(1, imgRect.w)));
        it.h = (it.shape === 'line' || it.shape === 'arrow' || it.shape === 'dblArrow') ? Math.max(0.06, drag.startH) : Math.max(0.05, Math.min(0.96, (Math.abs(loc.ly) * 2) / Math.max(1, imgRect.h)));
      }
      notifySelect(); requestDraw();
    } else if (drag.kind === 'rotate') {
      drag.moved = true; let deg = drag.startRot + ((Math.atan2(pt.y - drag.cy, pt.x - drag.cx) - drag.startAng) * 180) / Math.PI;
      deg = ((deg + 180) % 360 + 360) % 360 - 180;
      const snaps = [-180, -90, 0, 90, 180]; for (let i = 0; i < snaps.length; i++) if (Math.abs(deg - snaps[i]) <= 3.5) { deg = snaps[i] === -180 ? 180 : snaps[i]; break; }
      it.rot = Math.round(deg * 10) / 10; requestDraw();
    }
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const didMove = drag.moved; drag = null; snapLines = []; lastSnapKey = '';
    if (!didMove && undoStack.length) undoStack.pop();
    requestDraw(); if (didMove) notifyChange(true);
  }

  function init(stageNode, opts) {
    destroy(); if (!stageNode) return; stageEl = stageNode;
    onChangeCb = opts && opts.onChange; onSelectCb = opts && opts.onSelect; onInlineEditCb = opts && opts.onInlineEdit;
    canvas = document.createElement('canvas'); canvas.className = 'ov-canvas'; ctx = canvas.getContext('2d');
    stageEl.insertBefore(canvas, stageEl.firstChild);
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp); canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('touchstart', blockPinchCollision, { passive: false });
    canvas.addEventListener('gesturestart', blockPinchCollision, { passive: false });
    canvas.addEventListener('gesturechange', blockPinchCollision, { passive: false });
    if (typeof ResizeObserver !== 'undefined') { resizeObs = new ResizeObserver(() => resizeStage()); resizeObs.observe(stageEl); }
    ready = true; resizeStage();
  }

  function setBaseCanvas(srcCanvas) {
    if (baseCanvas) { baseCanvas.width = 0; baseCanvas.height = 0; baseCanvas = null; }
    if (filteredCanvas) { filteredCanvas.width = 0; filteredCanvas.height = 0; filteredCanvas = null; }
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) { baseW = 0; baseH = 0; requestDraw(); return; }
    const sc = Math.min(1, 640 / Math.max(srcCanvas.width, srcCanvas.height));
    baseW = Math.max(32, Math.round(srcCanvas.width * sc)); baseH = Math.max(32, Math.round(srcCanvas.height * sc));
    baseCanvas = document.createElement('canvas'); baseCanvas.width = baseW; baseCanvas.height = baseH;
    const bctx = baseCanvas.getContext('2d'); bctx.imageSmoothingEnabled = true; bctx.imageSmoothingQuality = 'high';
    bctx.drawImage(srcCanvas, 0, 0, baseW, baseH);
    rebuildFilteredCache(); computeImgRect(); requestDraw();
  }

  function loadState(list, border, filter) {
    items = cloneItems(list); frameBorder = cloneBorder(border); filterCfg = cloneFilter(filter);
    compareOrig = false; selectedId = null; editingId = null; undoStack = []; redoStack = [];
    rebuildFilteredCache(); notifySelect(); requestDraw();
  }

  function addShape(shapeType, style) {
    if (!baseCanvas) return null; compareOrig = false; pushUndo();
    const isLine = (shapeType === 'line' || shapeType === 'arrow' || shapeType === 'dblArrow');
    const item = {
      id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      kind: 'shape', shape: shapeType || 'rect', x: 0.5, y: 0.5,
      w: isLine ? 0.44 : 0.34, h: isLine ? 0.10 : 0.26, rot: 0,
      tailDir: 'bottom', maskMode: (style && style.maskMode) || 'mosaic', maskAmt: 0,
      color: (style && style.color) || '#ef4444', strokeWidth: Number(style && style.strokeWidth) || 3,
      fill: !!(style && style.fill), opacity: Number(style && style.opacity) || 100,
      innerText: '', innerRuns: [], textFontFamily: (style && style.fontFamily) || "'Noto Sans KR', sans-serif",
      textBold: style && style.bold !== undefined ? !!style.bold : true, textBgStyle: 'none', textSizeRatio: 0.08
    };
    items.push(item); selectedId = item.id; notifySelect(); notifyChange(true); requestDraw(); return item;
  }

  function preloadRunFonts(runs) {
    if (!document.fonts || !document.fonts.load || !Array.isArray(runs)) return;
    const seen = new Set();
    runs.forEach((r) => { const k = `${r.bold ? '700' : '400'} 24px ${r.fontFamily || "'Noto Sans KR', sans-serif"}`; if (!seen.has(k)) { seen.add(k); document.fonts.load(k).then(() => { requestDraw(); notifyChange(true); }).catch(() => {}); } });
  }

  function addText(textOrRuns, style) {
    if (!baseCanvas) return null; compareOrig = false;
    const fam = (style && style.fontFamily) || "'Noto Sans KR', sans-serif";
    const baseRatio = Math.max(0.025, Math.min(0.25, (Number(style && style.fontSize) || 20) / 200));
    const runs = Array.isArray(textOrRuns) ? cloneRuns(textOrRuns) : [{ text: String(textOrRuns || ''), fontFamily: fam, color: (style && style.color) || '#ffffff', bold: style && style.bold !== undefined ? !!style.bold : true, sizeRatio: baseRatio }];
    const plain = runs.map((r) => r.text).join(''); if (!plain.trim()) return null;
    pushUndo();
    const item = { id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000), kind: 'text', text: plain, runs, x: 0.5, y: 0.5, fontRatio: baseRatio, fontFamily: fam, bold: style && style.bold !== undefined ? !!style.bold : true, bgStyle: (style && style.bgStyle) || 'stroke', color: (style && style.color) || '#ffffff', rot: 0, opacity: Number(style && style.opacity) || 100 };
    items.push(item); selectedId = item.id; preloadRunFonts(runs); notifySelect(); notifyChange(true); requestDraw(); return item;
  }

  function updateItem(id, patch, recordUndo) {
    const it = items.find((x) => x.id === (id || selectedId)); if (!it || !patch) return false;
    compareOrig = false; if (recordUndo) pushUndo();
    if (patch.fontSize != null && it.kind === 'text') {
      const nextR = Math.max(0.025, Math.min(0.25, Number(patch.fontSize) / 200)), mult = nextR / Math.max(0.01, it.fontRatio || 0.10);
      it.fontRatio = nextR;
      if (Array.isArray(it.runs)) it.runs.forEach((r) => { r.sizeRatio = Math.max(0.025, Math.min(0.25, (r.sizeRatio || nextR) * mult)); });
    }
    if (patch.runs !== undefined && it.kind === 'text') { it.runs = cloneRuns(patch.runs); it.text = it.runs.map((r) => r.text).join(''); preloadRunFonts(it.runs); }
    if (patch.innerRuns !== undefined && it.kind === 'shape') { it.innerRuns = cloneRuns(patch.innerRuns); it.innerText = it.innerRuns.map((r) => r.text).join(''); preloadRunFonts(it.innerRuns); }
    ['text', 'color', 'strokeWidth', 'fill', 'opacity', 'fontFamily', 'bold', 'bgStyle', 'w', 'h', 'tailDir', 'maskMode', 'maskAmt', 'innerText', 'textColor', 'textFontFamily', 'textBold', 'textBgStyle', 'textSizeRatio'].forEach((k) => { if (patch[k] !== undefined) it[k] = patch[k]; });
    if (it.kind === 'text' && Array.isArray(it.runs) && it.runs.length && patch.runs === undefined) {
      if (patch.fontFamily !== undefined) it.runs.forEach((r) => { r.fontFamily = patch.fontFamily; });
      if (patch.color !== undefined) it.runs.forEach((r) => { r.color = patch.color; });
      if (patch.bold !== undefined) it.runs.forEach((r) => { r.bold = !!patch.bold; });
    }
    if (patch.fontFamily && it.kind === 'text') preloadRunFonts([{ fontFamily: patch.fontFamily, bold: it.bold }]);
    requestDraw(); notifyChange(true); return true;
  }

  function scaleItem(id, mult) {
    const it = items.find((x) => x.id === (id || selectedId)); if (!it || !(mult > 0)) return null;
    if (it.kind === 'text') {
      const nextR = Math.max(0.025, Math.min(0.25, (it.fontRatio || 0.10) * mult)), realM = nextR / Math.max(0.01, it.fontRatio || 0.10);
      it.fontRatio = nextR; if (Array.isArray(it.runs)) it.runs.forEach((r) => { r.sizeRatio = Math.max(0.025, Math.min(0.25, (r.sizeRatio || nextR) * realM)); });
    } else {
      it.w = Math.max(0.08, Math.min(0.95, (it.w || 0.3) * mult)); it.h = Math.max(0.08, Math.min(0.95, (it.h || 0.24) * mult));
      it.textSizeRatio = Math.max(0.025, Math.min(0.25, (it.textSizeRatio || 0.08) * mult));
      if (Array.isArray(it.innerRuns)) it.innerRuns.forEach((r) => { r.sizeRatio = Math.max(0.025, Math.min(0.25, (r.sizeRatio || 0.08) * mult)); });
    }
    requestDraw(); notifyChange(true); return getItemScreenBox(it.id);
  }

  function setBorder(patch, recordUndo) { if (!patch) return; compareOrig = false; if (recordUndo) pushUndo(); frameBorder = Object.assign(cloneBorder(frameBorder), patch); requestDraw(); notifyChange(true); }
  function setFilter(patch, recordUndo) { if (!patch) return; compareOrig = false; if (recordUndo) pushUndo(); filterCfg = Object.assign(cloneFilter(filterCfg), patch); rebuildFilteredCache(); requestDraw(); notifyChange(true); }
  function setCompareOrig(on) { compareOrig = !!on; requestDraw(); return compareOrig; }

  function deleteSelected() {
    const idx = items.findIndex((x) => x.id === selectedId); if (idx < 0) return false;
    compareOrig = false; pushUndo(); items.splice(idx, 1); selectedId = null; editingId = null; notifySelect(); notifyChange(true); requestDraw(); return true;
  }

  function clearAll() {
    const hasFlt = window.FilterEngine && window.FilterEngine.hasActive(filterCfg);
    if (!items.length && (!frameBorder || frameBorder.style === 'none') && !hasFlt) return false;
    compareOrig = false; pushUndo(); items = []; frameBorder = { style: 'none', color: '#ffffff', width: 6 }; filterCfg = defFilter();
    selectedId = null; editingId = null; rebuildFilteredCache(); notifySelect(); notifyChange(true); requestDraw(); return true;
  }

  function undo() {
    if (!undoStack.length) return false;
    redoStack.push(snapshotState()); if (redoStack.length > 25) redoStack.shift();
    const prev = undoStack.pop(); items = cloneItems(prev.items); frameBorder = cloneBorder(prev.border); filterCfg = cloneFilter(prev.filter);
    compareOrig = false; if (!items.some((x) => x.id === selectedId)) selectedId = null; editingId = null;
    rebuildFilteredCache(); notifySelect(); notifyChange(true); requestDraw(); return true;
  }

  function redo() {
    if (!redoStack.length) return false;
    undoStack.push(snapshotState()); if (undoStack.length > 25) undoStack.shift();
    const next = redoStack.pop(); items = cloneItems(next.items); frameBorder = cloneBorder(next.border); filterCfg = cloneFilter(next.filter);
    compareOrig = false; if (!items.some((x) => x.id === selectedId)) selectedId = null; editingId = null;
    rebuildFilteredCache(); notifySelect(); notifyChange(true); requestDraw(); return true;
  }

  function compositeToCanvas(targetCanvas, overlayList, borderOpt, filterOpt, isPng) {
    if (!targetCanvas) return targetCanvas;
    const hasFlt = window.FilterEngine && window.FilterEngine.hasActive(filterOpt);
    const hasItems = Array.isArray(overlayList) && overlayList.length > 0;
    const bStyle = borderOpt && borderOpt.style ? borderOpt.style : 'none';
    const hasBorder = bStyle !== 'none';
    if (!hasFlt && !hasItems && !hasBorder) return targetCanvas;
    const tctx = targetCanvas.getContext('2d'); if (!tctx) return targetCanvas;
    const w = targetCanvas.width, h = targetCanvas.height;
    if (hasFlt) window.FilterEngine.applyAll(targetCanvas, filterOpt, !!isPng);

    let snapForMask = null;
    try {
      if (hasItems && overlayList.some((it) => isClosedShape(it) && (it.maskAmt || 0) > 0)) {
        snapForMask = document.createElement('canvas'); snapForMask.width = w; snapForMask.height = h;
        snapForMask.getContext('2d').drawImage(targetCanvas, 0, 0, w, h);
      }
      if (hasItems || (hasBorder && bStyle !== 'round')) {
        tctx.save(); tctx.beginPath(); tctx.rect(0, 0, w, h); tctx.clip();
        if (hasBorder && bStyle !== 'round') renderFrameBorder(tctx, borderOpt, 0, 0, w, h);
        if (hasItems) for (let i = 0; i < overlayList.length; i++) renderItemToCtx(tctx, overlayList[i], 0, 0, w, h, false, snapForMask);
        tctx.restore();
      }
      if (bStyle === 'round' && window.FilterEngine) window.FilterEngine.applyRoundCorners(targetCanvas, borderOpt.width || 16, !!isPng);
    } finally {
      if (snapForMask) { snapForMask.width = 0; snapForMask.height = 0; }
    }
    return targetCanvas;
  }

  function destroy() {
    ready = false; if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }
    if (canvas) {
      canvas.removeEventListener('pointerdown', onPointerDown); canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp); canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('touchstart', blockPinchCollision); canvas.removeEventListener('gesturestart', blockPinchCollision); canvas.removeEventListener('gesturechange', blockPinchCollision);
      canvas.width = 0; canvas.height = 0; canvas.remove(); canvas = null;
    }
    if (baseCanvas) { baseCanvas.width = 0; baseCanvas.height = 0; baseCanvas = null; }
    if (filteredCanvas) { filteredCanvas.width = 0; filteredCanvas.height = 0; filteredCanvas = null; }
    ctx = null; stageEl = null; baseW = 0; baseH = 0; items = []; frameBorder = { style: 'none', color: '#ffffff', width: 6 }; filterCfg = defFilter();
    compareOrig = false; selectedId = null; editingId = null; undoStack = []; redoStack = []; snapLines = []; drag = null;
  }

  return {
    init, destroy, forceResize: resizeStage, setBaseCanvas, loadState,
    getItems: () => cloneItems(items), getBorder: () => cloneBorder(frameBorder), setBorder,
    getFilter: () => cloneFilter(filterCfg), setFilter,
    setCompareOrig, getCompareOrig: () => compareOrig,
    getSelected: () => { const s = items.find((x) => x.id === selectedId); return s ? cloneItems([s])[0] : null; },
    getItemScreenBox, setEditingId(id) { editingId = id || null; requestDraw(); },
    isClosedShape, isAsymShape, flipSelectedAsym, canUndo: () => undoStack.length > 0, canRedo: () => redoStack.length > 0,
    addShape, addText, updateSelected: (p, r) => updateItem(selectedId, p, r), updateItem, scaleItem,
    deleteSelected, clearAll, undo, redo, compositeToCanvas
  };
})();