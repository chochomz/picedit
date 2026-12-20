/* =========================================================================
 * PicBox v2.5.8 · High-DPI Fast Incremental DrawEngine (js/draw-engine.js)
 * - O(1) Incremental Segment Rendering (Zero Freeze on Mixed Tools)
 * - Cached Soft Brush Tip Stamp (No per-stamp RadialGradient GC Thrash)
 * - Compact Emoji Cursors (16~26px Brush, 17~19px Fill/Eyedropper/Eraser)
 * - TouchPad Execute vs Emoji Drag Reposition + Zoom-Fixed Emoji Size
 * ========================================================================= */
window.DrawEngine = (function () {
  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

  const TOOLS = Object.freeze([
    { id: 'pen',         name: '펜',      emoji: '🖊️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 10 },
    { id: 'pencil',      name: '연필',    emoji: '✏️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 11 },
    { id: 'calli',       name: '붓',      emoji: '🖌️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 18 },
    { id: 'brush',       name: '브러쉬',  emoji: '🖍️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 22 },
    { id: 'highlighter', name: '형광펜',  emoji: '🖋️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 26 },
    { id: 'fill',        name: '채우기',  emoji: '🪣', kind: 'fill',   tipOx: 0.16, tipOy: -0.14, defSize: 14 },
    { id: 'eyedropper',  name: '스포이드', emoji: '💧', kind: 'pick',  tipOx: 0.50, tipOy: -0.08, defSize: 14 },
    { id: 'eraser',      name: '지우개',  emoji: '🧽', kind: 'stroke', tipOx: 0.50, tipOy: -0.12, defSize: 22 }
  ]);

  const SIZE_DOTS = Object.freeze([
    { label: 'S',  px: 1,  dot: 4 },
    { label: 'M',  px: 10, dot: 7 },
    { label: 'L',  px: 24, dot: 10 },
    { label: 'XL', px: 42, dot: 13 }
  ]);

  const QUICK_COLORS = Object.freeze(['#ef4444', '#f59e0b', '#facc15', '#10b981', '#2563eb', '#111827']);
  const COMPACT_TOOLS = new Set(['fill', 'eyedropper', 'eraser']);

  function getToolMeta(id) { return TOOLS.find((t) => t.id === id) || TOOLS[0]; }

  function hexToRgbaArr(hex, alpha255) {
    const s = String(hex || '#ef4444').replace('#', '').trim();
    if (s.length === 3) return [parseInt(s[0] + s[0], 16) || 0, parseInt(s[1] + s[1], 16) || 0, parseInt(s[2] + s[2], 16) || 0, alpha255];
    if (s.length !== 6) return [239, 68, 68, alpha255];
    return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0, alpha255];
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  function cloneOps(ops) {
    if (!Array.isArray(ops)) return [];
    return ops.map((op) => {
      if (!op) return null;
      const c = Object.assign({}, op);
      if (Array.isArray(op.pts)) c.pts = op.pts.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0, v: Number(p.v) || 0 }));
      return c;
    }).filter(Boolean);
  }
  function hasDrawActive(ops) { return Array.isArray(ops) && ops.length > 0; }

  function sliderToSizeNorm(pxVal) {
    const v = clamp(Number(pxVal) || 1, 1, 60);
    return Math.round((0.0014 + ((v - 1) / 59) * 0.114) * 10000) / 10000;
  }

  /* v2.5.8: 이모지 사이즈 축소 (양동이·스포이드·지우개 17~19px 콤팩트 / 브러시 16~26px, 줌과 무관하게 일정 유지) */
  function getCursorEmojiPx(pxVal, toolId) {
    if (COMPACT_TOOLS.has(toolId)) return toolId === 'eraser' ? 19 : 18;
    const v = clamp(Number(pxVal) || 1, 1, 60);
    return Math.round(16 + ((v - 1) / 59) * 10);
  }

  function getPadOffset(hand, isTouch) {
    if (hand === 'left') return { dx: 42, dy: -36 };
    if (hand === 'direct') return (isTouch === false) ? { dx: 0, dy: 0 } : { dx: 0, dy: -26 };
    return { dx: -42, dy: -36 };
  }
  function padToTip(padX, padY, hand, isTouch) { const off = getPadOffset(hand, isTouch); return { x: padX + off.dx, y: padY + off.dy }; }
  function tipToPad(tipX, tipY, hand, isTouch) { const off = getPadOffset(hand, isTouch); return { x: tipX - off.dx, y: tipY - off.dy }; }
  function hash01(seed) { const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return v - Math.floor(v); }

  /* 사전 캐싱된 소프트 브러쉬 팁 (초당 수천회 RadialGradient 생성 제거 -> 멈춤 원천 차단) */
  let brushTipCanvas = null, brushTipKey = '';
  function getSoftBrushTip(col) {
    const key = String(col || '#ef4444').toLowerCase();
    if (brushTipCanvas && brushTipKey === key) return brushTipCanvas;
    if (!brushTipCanvas) { brushTipCanvas = document.createElement('canvas'); brushTipCanvas.width = 64; brushTipCanvas.height = 64; }
    brushTipKey = key;
    const tctx = brushTipCanvas.getContext('2d'), rgb = hexToRgbaArr(key, 255);
    tctx.clearRect(0, 0, 64, 64);
    const gr = tctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.36)');
    gr.addColorStop(0.55, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.15)');
    gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
    tctx.fillStyle = gr; tctx.fillRect(0, 0, 64, 64);
    return brushTipCanvas;
  }

  let hiScratch = null;
  function getHiScratch(w, h) {
    if (!hiScratch) hiScratch = document.createElement('canvas');
    if (hiScratch.width !== w || hiScratch.height !== h) { hiScratch.width = w; hiScratch.height = h; }
    return hiScratch;
  }

  function drawStampAt(ctx, tool, sx, sy, baseW, alpha, vel, col, idxSeed) {
    if (tool === 'pencil') {
      const r = Math.max(1, baseW * 0.48);
      const grains = Math.max(4, Math.min(14, Math.round(r * 1.8)));
      for (let g = 0; g < grains; g++) {
        const a = hash01(idxSeed * 13.7 + g * 3.1) * Math.PI * 2;
        const d = Math.sqrt(hash01(idxSeed * 7.3 + g * 5.9)) * r;
        const gSz = Math.max(0.9, baseW * (0.12 + hash01(idxSeed + g) * 0.13));
        ctx.globalAlpha = alpha * (0.18 + hash01(idxSeed * 2.3 + g * 1.7) * 0.34);
        ctx.fillRect(sx + Math.cos(a) * d - gSz * 0.5, sy + Math.sin(a) * d - gSz * 0.5, gSz, gSz);
      }
    } else if (tool === 'calli') {
      const speedK = clamp(1.22 - vel * 0.55, 0.42, 1.25);
      const rx = Math.max(1, baseW * 0.54 * speedK), ry = Math.max(0.8, rx * 0.58);
      ctx.globalAlpha = alpha * 0.84;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(-0.52);
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      const tip = getSoftBrushTip(col), r = Math.max(2, baseW * 0.72);
      ctx.globalAlpha = alpha;
      ctx.drawImage(tip, sx - r, sy - r, r * 2, r * 2);
    }
  }

  /* O(1) 증분 1세그먼트 렌더러 (pointermove 매 프레임 < 0.5ms 초고속 처리) */
  function renderStrokeSegment(ctx, op, ptIdx, w, h, forHighlighterLive) {
    if (!ctx || !op || !Array.isArray(op.pts) || !op.pts.length) return;
    const pts = op.pts, i = Math.max(0, Math.min(pts.length - 1, ptIdx));
    const minS = Math.min(w, h), tool = op.tool || 'pen';
    const baseW = Math.max(0.8, (Number(op.size) || 0.022) * minS);
    const alpha = clamp(Number(op.opacity != null ? op.opacity : 100), 5, 100) / 100;
    const col = op.color || '#ef4444';

    ctx.save();
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000'; ctx.fillStyle = '#000'; ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.globalAlpha = (tool === 'highlighter' && forHighlighterLive) ? 1 : alpha;
    }

    if (tool === 'pen' || tool === 'eraser' || tool === 'highlighter') {
      ctx.lineWidth = tool === 'highlighter' ? Math.max(3, baseW * 1.45) : baseW;
      ctx.lineCap = tool === 'highlighter' ? 'square' : 'round';
      ctx.lineJoin = 'round';
      if (i === 0) {
        const px = pts[0].x * w, py = pts[0].y * h;
        if (tool === 'highlighter') { ctx.beginPath(); ctx.moveTo(px - 0.5, py); ctx.lineTo(px + 0.5, py); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(px, py, baseW * 0.5, 0, Math.PI * 2); ctx.fill(); }
      } else if (i === 1) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x * w, pts[0].y * h);
        ctx.lineTo((pts[0].x + pts[1].x) * 0.5 * w, (pts[0].y + pts[1].y) * 0.5 * h);
        ctx.stroke();
      } else {
        const p0 = pts[i - 2], p1 = pts[i - 1], p2 = pts[i];
        const m0x = (p0.x + p1.x) * 0.5 * w, m0y = (p0.y + p1.y) * 0.5 * h;
        const m1x = (p1.x + p2.x) * 0.5 * w, m1y = (p1.y + p2.y) * 0.5 * h;
        ctx.beginPath(); ctx.moveTo(m0x, m0y); ctx.quadraticCurveTo(p1.x * w, p1.y * h, m1x, m1y); ctx.stroke();
      }
      ctx.restore();
      return;
    }

    /* 연필·붓·브러쉬 O(1) 증분 스탬프 */
    const stepPx = Math.max(1.5, baseW * (tool === 'pencil' ? 0.28 : (tool === 'calli' ? 0.18 : 0.28)));
    if (i === 0) {
      drawStampAt(ctx, tool, pts[0].x * w, pts[0].y * h, baseW, alpha, 0, col, 1);
      ctx.restore(); return;
    }
    const x0 = pts[i - 1].x * w, y0 = pts[i - 1].y * h;
    const x1 = pts[i].x * w, y1 = pts[i].y * h;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const vel = Number(pts[i].v) || clamp(dist / Math.max(8, minS * 0.05), 0, 1.4);
    const steps = Math.max(1, Math.min(28, Math.ceil(dist / stepPx)));
    const seedBase = i * 31 + 1;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      drawStampAt(ctx, tool, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, baseW, alpha, vel, col, seedBase + s);
    }
    ctx.restore();
  }

  /* 단일 스트로크 전체 렌더 (Undo/Redo·최종 고DPI 저장용) */
  function renderStrokeOp(ctx, op, w, h) {
    if (!op || !Array.isArray(op.pts) || !op.pts.length) return;
    const tool = op.tool || 'pen';
    const alpha = clamp(Number(op.opacity != null ? op.opacity : 100), 5, 100) / 100;
    if (tool === 'highlighter') {
      const sc = getHiScratch(w, h), sctx = sc.getContext('2d');
      sctx.clearRect(0, 0, w, h);
      for (let i = 0; i < op.pts.length; i++) renderStrokeSegment(sctx, op, i, w, h, true);
      if (op.pts.length >= 2) {
        const pLast = op.pts[op.pts.length - 1], pPrev = op.pts[op.pts.length - 2];
        const minS = Math.min(w, h), baseW = Math.max(1.2, (Number(op.size) || 0.022) * minS);
        sctx.save(); sctx.strokeStyle = op.color || '#ef4444'; sctx.lineWidth = Math.max(3, baseW * 1.45); sctx.lineCap = 'square';
        sctx.beginPath(); sctx.moveTo((pPrev.x + pLast.x) * 0.5 * w, (pPrev.y + pLast.y) * 0.5 * h); sctx.lineTo(pLast.x * w, pLast.y * h); sctx.stroke(); sctx.restore();
      }
      ctx.save(); ctx.globalAlpha = clamp(alpha * 0.38, 0.08, 0.55); ctx.drawImage(sc, 0, 0); ctx.restore();
      return;
    }
    for (let i = 0; i < op.pts.length; i++) renderStrokeSegment(ctx, op, i, w, h, false);
    if ((tool === 'pen' || tool === 'eraser') && op.pts.length >= 2) {
      const pLast = op.pts[op.pts.length - 1], pPrev = op.pts[op.pts.length - 2];
      const minS = Math.min(w, h), baseW = Math.max(1.2, (Number(op.size) || 0.022) * minS);
      ctx.save();
      if (tool === 'eraser') { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; ctx.globalAlpha = 1; }
      else { ctx.strokeStyle = op.color || '#ef4444'; ctx.globalAlpha = alpha; }
      ctx.lineWidth = baseW; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo((pPrev.x + pLast.x) * 0.5 * w, (pPrev.y + pLast.y) * 0.5 * h); ctx.lineTo(pLast.x * w, pLast.y * h); ctx.stroke();
      ctx.restore();
    }
  }

  /* 고속 Scanline Flood Fill (프리뷰 560px 초고속 / 최종저장 1024px 고화질) */
  function renderFillOp(layerCanvas, bgCanvas, op, opt) {
    if (!layerCanvas || !op) return;
    const lw = layerCanvas.width, lh = layerCanvas.height;
    const maxSide = (opt && opt.preview) ? 560 : 1024;
    const sc = Math.min(1, maxSide / Math.max(lw, lh));
    const fw = Math.max(16, Math.round(lw * sc)), fh = Math.max(16, Math.round(lh * sc));

    const refC = document.createElement('canvas'); refC.width = fw; refC.height = fh;
    const maskC = document.createElement('canvas'); maskC.width = fw; maskC.height = fh;
    try {
      const rctx = refC.getContext('2d', { willReadFrequently: true });
      if (bgCanvas && bgCanvas.width > 0 && bgCanvas.height > 0) rctx.drawImage(bgCanvas, 0, 0, fw, fh);
      rctx.drawImage(layerCanvas, 0, 0, fw, fh);
      const src = rctx.getImageData(0, 0, fw, fh).data;

      const sx = clamp(Math.round((Number(op.x) || 0.5) * fw), 0, fw - 1);
      const sy = clamp(Math.round((Number(op.y) || 0.5) * fh), 0, fh - 1);
      const si = (sy * fw + sx) << 2;
      const sr = src[si], sg = src[si + 1], sb = src[si + 2], sa = src[si + 3];
      const tol = clamp(Number(op.tol) || 34, 8, 110), tolSum = tol * 3;
      const alpha = clamp(Number(op.opacity != null ? op.opacity : 100), 5, 100) / 100;
      const fillRgba = hexToRgbaArr(op.color || '#ef4444', Math.round(alpha * 255));

      const visited = new Uint8Array(fw * fh);
      const matchAt = (pIdx) => {
        if (visited[pIdx]) return false;
        const o = pIdx << 2;
        return (Math.abs(src[o] - sr) + Math.abs(src[o + 1] - sg) + Math.abs(src[o + 2] - sb) + Math.abs(src[o + 3] - sa)) <= tolSum;
      };

      const stack = [sx, sy];
      let filledCnt = 0;
      while (stack.length > 0) {
        const cy = stack.pop(), cx = stack.pop();
        let lx = cx; while (lx >= 0 && matchAt(cy * fw + lx)) lx--; lx++;
        let rx = cx; while (rx < fw && matchAt(cy * fw + rx)) rx++; rx--;
        let spanUp = false, spanDn = false;
        for (let x = lx; x <= rx; x++) {
          const pIdx = cy * fw + x;
          visited[pIdx] = 1; filledCnt++;
          if (cy > 0) {
            const upM = matchAt((cy - 1) * fw + x);
            if (!spanUp && upM) { stack.push(x, cy - 1); spanUp = true; }
            else if (spanUp && !upM) spanUp = false;
          }
          if (cy < fh - 1) {
            const dnM = matchAt((cy + 1) * fw + x);
            if (!spanDn && dnM) { stack.push(x, cy + 1); spanDn = true; }
            else if (spanDn && !dnM) spanDn = false;
          }
        }
      }
      if (!filledCnt) return;

      const outImg = maskC.getContext('2d').createImageData(fw, fh), od = outImg.data;
      const fr = fillRgba[0], fg = fillRgba[1], fb = fillRgba[2], fa = fillRgba[3];
      for (let y = 0; y < fh; y++) {
        const ro = y * fw;
        for (let x = 0; x < fw; x++) {
          const idx = ro + x;
          let hit = visited[idx];
          if (!hit && ((x > 0 && visited[idx - 1]) || (x < fw - 1 && visited[idx + 1]) || (y > 0 && visited[idx - fw]) || (y < fh - 1 && visited[idx + fw]))) hit = 2;
          if (hit) {
            const o = idx << 2;
            od[o] = fr; od[o + 1] = fg; od[o + 2] = fb;
            od[o + 3] = hit === 1 ? fa : Math.round(fa * 0.72);
          }
        }
      }
      maskC.getContext('2d').putImageData(outImg, 0, 0);
      const lctx = layerCanvas.getContext('2d');
      lctx.save(); lctx.imageSmoothingEnabled = true; lctx.imageSmoothingQuality = 'high';
      lctx.drawImage(maskC, 0, 0, lw, lh); lctx.restore();
    } finally { refC.width = 0; refC.height = 0; maskC.width = 0; maskC.height = 0; }
  }

  function renderOpsToLayer(layerCanvas, bgCanvas, ops, opt) {
    if (!layerCanvas) return;
    const w = layerCanvas.width, h = layerCanvas.height, ctx = layerCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!Array.isArray(ops) || !ops.length) return;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i]; if (!op) continue;
      if (op.type === 'fill') renderFillOp(layerCanvas, bgCanvas, op, opt);
      else renderStrokeOp(ctx, op, w, h);
    }
  }

  function compositeOpsToTarget(targetCanvas, ops) {
    if (!targetCanvas || !hasDrawActive(ops)) return targetCanvas;
    const w = targetCanvas.width, h = targetCanvas.height;
    const layer = document.createElement('canvas'); layer.width = w; layer.height = h;
    try {
      renderOpsToLayer(layer, targetCanvas, ops, { preview: false });
      targetCanvas.getContext('2d').drawImage(layer, 0, 0, w, h);
    } finally {
      layer.width = 0; layer.height = 0;
      if (hiScratch) { hiScratch.width = 0; hiScratch.height = 0; hiScratch = null; }
    }
    return targetCanvas;
  }

  function sampleColorAt(bgCanvas, layerCanvas, nx, ny) {
    const tmp = document.createElement('canvas'); tmp.width = 1; tmp.height = 1;
    try {
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      const x = clamp(Number(nx) || 0.5, 0, 0.9999), y = clamp(Number(ny) || 0.5, 0, 0.9999);
      if (bgCanvas && bgCanvas.width > 0 && bgCanvas.height > 0) tctx.drawImage(bgCanvas, Math.floor(x * bgCanvas.width), Math.floor(y * bgCanvas.height), 1, 1, 0, 0, 1, 1);
      if (layerCanvas && layerCanvas.width > 0 && layerCanvas.height > 0) tctx.drawImage(layerCanvas, Math.floor(x * layerCanvas.width), Math.floor(y * layerCanvas.height), 1, 1, 0, 0, 1, 1);
      const d = tctx.getImageData(0, 0, 1, 1).data;
      return rgbToHex(d[0], d[1], d[2]);
    } catch (_) { return '#ef4444'; } finally { tmp.width = 0; tmp.height = 0; }
  }

  function drawCursorOverlay(ctx, opt) {
    if (!ctx || !opt || !opt.visible) return;
    const meta = getToolMeta(opt.tool);
    const tipX = opt.tipX, tipY = opt.tipY, padX = opt.padX, padY = opt.padY;
    const emojiPx = getCursorEmojiPx(opt.sizePx, opt.tool);
    const active = !!opt.drawing, moving = !!opt.moving, col = opt.color || '#ef4444';
    const hasOffset = Math.hypot(padX - tipX, padY - tipY) > 6;

    ctx.save();
    if (hasOffset && opt.hand !== 'direct') {
      ctx.save();
      ctx.strokeStyle = active ? 'rgba(56,189,248,0.9)' : (moving ? 'rgba(250,204,21,0.85)' : 'rgba(255,255,255,0.68)');
      ctx.lineWidth = 1.3; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(padX, padY); ctx.lineTo(tipX, tipY); ctx.stroke(); ctx.setLineDash([]);

      const padR = 20;
      ctx.beginPath(); ctx.arc(padX, padY, padR, 0, Math.PI * 2);
      ctx.fillStyle = active ? 'rgba(14,165,233,0.34)' : 'rgba(15,23,42,0.38)';
      ctx.fill();
      ctx.lineWidth = active ? 2.5 : 1.8;
      ctx.strokeStyle = active ? '#38bdf8' : 'rgba(255,255,255,0.92)';
      ctx.stroke();

      ctx.beginPath(); ctx.arc(padX, padY, 4, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#fef08a' : '#ffffff'; ctx.fill();

      ctx.font = '800 8px -apple-system,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.shadowColor = 'rgba(0,0,0,0.88)'; ctx.shadowBlur = 3;
      ctx.fillText(active ? '실행중' : (moving ? '이동중' : '터치판'), padX, padY + padR + 3);
      ctx.restore();
    }

    const tipRingR = Math.max(2.2, Math.min(16, (opt.previewBrushPx || 5) * 0.5));
    ctx.save();
    ctx.beginPath(); ctx.arc(tipX, tipY, tipRingR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = opt.tool === 'eraser' ? '#f43f5e' : col; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();

    if (hasOffset && opt.hand === 'direct') {
      ctx.save();
      ctx.strokeStyle = active ? 'rgba(56,189,248,0.85)' : 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.2; ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath(); ctx.moveTo(padX, padY); ctx.lineTo(tipX, tipY); ctx.stroke();
      ctx.beginPath(); ctx.arc(padX, padY, 4.5, 0, Math.PI * 2); ctx.fillStyle = active ? '#38bdf8' : 'rgba(255,255,255,0.78)'; ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.scale(1.06, 1.18);
    ctx.font = emojiPx + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(15,23,42,0.45)'; ctx.shadowBlur = 4;
    ctx.fillText(meta.emoji, -emojiPx * meta.tipOx, -emojiPx * meta.tipOy);
    if (opt.tool === 'highlighter') {
      ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(0, 0, Math.max(3.5, tipRingR * 0.75), 0, Math.PI * 2);
      ctx.fillStyle = col; ctx.globalAlpha = 0.42; ctx.fill();
    }
    ctx.restore();

    if (opt.tool === 'eyedropper' && opt.pickColor) {
      const ly = Math.max(24, tipY - emojiPx - 12);
      ctx.save();
      ctx.beginPath(); ctx.arc(tipX, ly, 14, 0, Math.PI * 2);
      ctx.fillStyle = opt.pickColor; ctx.fill();
      ctx.lineWidth = 2.6; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.lineWidth = 1.1; ctx.strokeStyle = '#0f172a'; ctx.stroke();
      ctx.font = '800 8.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 4;
      ctx.fillText(opt.pickColor.toUpperCase(), tipX, ly - 16);
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    TOOLS, SIZE_DOTS, QUICK_COLORS,
    getToolMeta, cloneOps, hasDrawActive,
    sliderToSizeNorm, getCursorEmojiPx, getPadOffset, padToTip, tipToPad,
    renderStrokeSegment, renderStrokeOp, renderFillOp, renderOpsToLayer, compositeOpsToTarget,
    sampleColorAt, drawCursorOverlay
  };
})();
