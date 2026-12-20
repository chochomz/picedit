/* =========================================================================
 * PicBox v2.5.7 · High-DPI DrawEngine (js/draw-engine.js)
 * 5 Brushes (Pen/Pencil/Calligraphy/SoftBrush/Highlighter) + FloodFill
 * + Eyedropper Loupe + Layer Eraser + Offset TouchPad + Zoom-Fixed Emoji Tip
 * ========================================================================= */
window.DrawEngine = (function () {
  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

  const TOOLS = Object.freeze([
    { id: 'pen',         name: '펜',     emoji: '🖊️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 10 },
    { id: 'pencil',      name: '연필',   emoji: '✏️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 11 },
    { id: 'calli',       name: '붓',     emoji: '🖌️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 18 },
    { id: 'brush',       name: '브러쉬', emoji: '🖍️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 22 },
    { id: 'highlighter', name: '형광펜', emoji: '🖋️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 28 },
    { id: 'fill',        name: '채우기', emoji: '🪣', kind: 'fill',   tipOx: 0.16, tipOy: -0.14, defSize: 14 },
    { id: 'eyedropper',  name: '스포이드', emoji: '💧', kind: 'pick', tipOx: 0.50, tipOy: -0.08, defSize: 14 },
    { id: 'eraser',      name: '지우개', emoji: '🧽', kind: 'stroke', tipOx: 0.50, tipOy: -0.12, defSize: 24 }
  ]);

  const SIZE_DOTS = Object.freeze([
    { label: 'S',  px: 6,  dot: 5 },
    { label: 'M',  px: 14, dot: 8 },
    { label: 'L',  px: 26, dot: 11 },
    { label: 'XL', px: 42, dot: 14 }
  ]);

  const QUICK_COLORS = Object.freeze(['#ef4444', '#f59e0b', '#facc15', '#10b981', '#2563eb', '#111827']);

  function getToolMeta(id) {
    return TOOLS.find((t) => t.id === id) || TOOLS[0];
  }

  function hexToRgbaArr(hex, alpha255) {
    const s = String(hex || '#ef4444').replace('#', '').trim();
    if (s.length === 3) {
      return [parseInt(s[0] + s[0], 16) || 0, parseInt(s[1] + s[1], 16) || 0, parseInt(s[2] + s[2], 16) || 0, alpha255];
    }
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

  function hasDrawActive(ops) {
    return Array.isArray(ops) && ops.length > 0;
  }

  /* 굵기 슬라이더값(2~60) -> 이미지 단변 대비 정규화 크기(0.004 ~ 0.13) */
  function sliderToSizeNorm(pxVal) {
    const v = clamp(Number(pxVal) || 12, 2, 60);
    return Math.round(((0.003 + (v / 60) * 0.115)) * 10000) / 10000;
  }

  /* 굵기 슬라이더값 -> 화면 이모지 크기(px), 캔버스 줌과 무관하게 일정 유지 */
  function getCursorEmojiPx(pxVal) {
    const v = clamp(Number(pxVal) || 12, 2, 60);
    return Math.round(22 + (v / 60) * 18);
  }

  /* 오프셋 터치판 -> 이모지 펜촉(Tip) 화면 좌표 계산 */
  function getPadOffset(hand) {
    if (hand === 'left') return { dx: 38, dy: -34 };
    if (hand === 'direct') return { dx: 0, dy: 0 };
    return { dx: -38, dy: -34 }; /* right (오른손 기본: 손가락 좌상단에 펜촉 노출) */
  }

  function padToTip(padX, padY, hand) {
    const off = getPadOffset(hand);
    return { x: padX + off.dx, y: padY + off.dy };
  }

  function tipToPad(tipX, tipY, hand) {
    const off = getPadOffset(hand);
    return { x: tipX - off.dx, y: tipY - off.dy };
  }

  function hash01(seed) {
    const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return v - Math.floor(v);
  }

  let hiScratch = null;
  function getHiScratch(w, h) {
    if (!hiScratch) hiScratch = document.createElement('canvas');
    if (hiScratch.width !== w || hiScratch.height !== h) { hiScratch.width = w; hiScratch.height = h; }
    return hiScratch;
  }

  /* 단일 스트로크 고DPI 렌더링 (5종 브러시 + 지우개) */
  function renderStrokeOp(ctx, op, w, h) {
    if (!op || !Array.isArray(op.pts) || !op.pts.length) return;
    const pts = op.pts;
    const minS = Math.min(w, h);
    const tool = op.tool || 'pen';
    const baseW = Math.max(1.2, (Number(op.size) || 0.022) * minS);
    const alpha = clamp(Number(op.opacity != null ? op.opacity : 100), 5, 100) / 100;
    const col = op.color || '#ef4444';

    if (tool === 'highlighter') {
      const sc = getHiScratch(w, h), sctx = sc.getContext('2d');
      sctx.clearRect(0, 0, w, h);
      sctx.save();
      sctx.strokeStyle = col; sctx.fillStyle = col;
      sctx.lineWidth = Math.max(3, baseW * 1.45);
      sctx.lineCap = 'square'; sctx.lineJoin = 'round';
      sctx.beginPath();
      if (pts.length === 1) {
        const px = pts[0].x * w, py = pts[0].y * h;
        sctx.moveTo(px - 0.5, py); sctx.lineTo(px + 0.5, py);
      } else {
        sctx.moveTo(pts[0].x * w, pts[0].y * h);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) * 0.5 * w, my = (pts[i].y + pts[i + 1].y) * 0.5 * h;
          sctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, mx, my);
        }
        const last = pts[pts.length - 1];
        sctx.lineTo(last.x * w, last.y * h);
      }
      sctx.stroke(); sctx.restore();
      ctx.save();
      ctx.globalAlpha = clamp(alpha * 0.38, 0.08, 0.55);
      ctx.drawImage(sc, 0, 0);
      ctx.restore();
      return;
    }

    ctx.save();
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000'; ctx.fillStyle = '#000';
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.globalAlpha = alpha;
    }

    if (tool === 'pen' || tool === 'eraser') {
      ctx.lineWidth = baseW;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (pts.length === 1) {
        ctx.beginPath(); ctx.arc(pts[0].x * w, pts[0].y * h, baseW * 0.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(pts[0].x * w, pts[0].y * h);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) * 0.5 * w, my = (pts[i].y + pts[i + 1].y) * 0.5 * h;
          ctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x * w, last.y * h);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    /* 연필 · 붓 · 소프트브러쉬: 거리 보간 스탬프 엔진 */
    const stepPx = Math.max(1, baseW * (tool === 'pencil' ? 0.22 : (tool === 'calli' ? 0.14 : 0.24)));
    const rgb = hexToRgbaArr(col, 255);
    const drawStamp = (sx, sy, vel, idxSeed) => {
      if (tool === 'pencil') {
        const r = Math.max(1, baseW * 0.48);
        const grains = Math.max(5, Math.min(22, Math.round(r * 2.4)));
        for (let g = 0; g < grains; g++) {
          const a = hash01(idxSeed * 13.7 + g * 3.1) * Math.PI * 2;
          const d = Math.sqrt(hash01(idxSeed * 7.3 + g * 5.9)) * r;
          const gx = sx + Math.cos(a) * d, gy = sy + Math.sin(a) * d;
          const gSz = Math.max(0.9, baseW * (0.12 + hash01(idxSeed + g) * 0.14));
          ctx.globalAlpha = alpha * (0.16 + hash01(idxSeed * 2.3 + g * 1.7) * 0.34);
          ctx.fillRect(gx - gSz * 0.5, gy - gSz * 0.5, gSz, gSz);
        }
      } else if (tool === 'calli') {
        const speedK = clamp(1.22 - vel * 0.55, 0.42, 1.25);
        const rx = Math.max(1, baseW * 0.54 * speedK);
        const ry = Math.max(0.8, rx * 0.58);
        ctx.globalAlpha = alpha * 0.84;
        ctx.save();
        ctx.translate(sx, sy); ctx.rotate(-0.52);
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        /* soft brush (에어브러쉬/소프트 페인트) */
        const r = Math.max(2, baseW * 0.72);
        const gr = ctx.createRadialGradient(sx, sy, r * 0.12, sx, sy, r);
        gr.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (alpha * 0.32).toFixed(3) + ')');
        gr.addColorStop(0.55, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (alpha * 0.14).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      }
    };

    if (pts.length === 1) {
      drawStamp(pts[0].x * w, pts[0].y * h, 0, 1);
      ctx.restore(); return;
    }

    let seed = 1;
    for (let i = 1; i < pts.length; i++) {
      const x0 = pts[i - 1].x * w, y0 = pts[i - 1].y * h;
      const x1 = pts[i].x * w, y1 = pts[i].y * h;
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const vel = Number(pts[i].v) || clamp(dist / Math.max(8, minS * 0.05), 0, 1.4);
      const steps = Math.max(1, Math.ceil(dist / stepPx));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        drawStamp(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, vel, seed++);
      }
    }
    ctx.restore();
  }

  /* 고속 Scanline Flood Fill (배경+현재 그리기 경계 인식 -> 그리기 레이어에만 색칠) */
  function renderFillOp(layerCanvas, bgCanvas, op) {
    if (!layerCanvas || !op) return;
    const lw = layerCanvas.width, lh = layerCanvas.height;
    const maxSide = 960;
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
      const tol = clamp(Number(op.tol) || 34, 8, 110);
      const tolSum = tol * 3;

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
        let lx = cx;
        while (lx >= 0 && matchAt(cy * fw + lx)) lx--;
        lx++;
        let rx = cx;
        while (rx < fw && matchAt(cy * fw + rx)) rx++;
        rx--;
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

      /* 1px 안티앨리어싱 경계 확장(틈새 방지) */
      const outImg = maskC.getContext('2d').createImageData(fw, fh);
      const od = outImg.data;
      const fr = fillRgba[0], fg = fillRgba[1], fb = fillRgba[2], fa = fillRgba[3];
      for (let y = 0; y < fh; y++) {
        const ro = y * fw;
        for (let x = 0; x < fw; x++) {
          const idx = ro + x;
          let hit = visited[idx];
          if (!hit) {
            if ((x > 0 && visited[idx - 1]) || (x < fw - 1 && visited[idx + 1]) || (y > 0 && visited[idx - fw]) || (y < fh - 1 && visited[idx + fw])) hit = 2;
          }
          if (hit) {
            const o = idx << 2;
            od[o] = fr; od[o + 1] = fg; od[o + 2] = fb;
            od[o + 3] = hit === 1 ? fa : Math.round(fa * 0.72);
          }
        }
      }
      maskC.getContext('2d').putImageData(outImg, 0, 0);
      const lctx = layerCanvas.getContext('2d');
      lctx.save();
      lctx.imageSmoothingEnabled = true; lctx.imageSmoothingQuality = 'high';
      lctx.drawImage(maskC, 0, 0, lw, lh);
      lctx.restore();
    } finally {
      refC.width = 0; refC.height = 0;
      maskC.width = 0; maskC.height = 0;
    }
  }

  /* 전체 드로잉 히스토리를 지정 해상도(프리뷰 또는 최종 고DPI 출력)로 렌더링 */
  function renderOpsToLayer(layerCanvas, bgCanvas, ops) {
    if (!layerCanvas) return;
    const w = layerCanvas.width, h = layerCanvas.height;
    const ctx = layerCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!Array.isArray(ops) || !ops.length) return;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i]; if (!op) continue;
      if (op.type === 'fill') renderFillOp(layerCanvas, bgCanvas, op);
      else renderStrokeOp(ctx, op, w, h);
    }
  }

  /* 최종 출력 캔버스(300~600dpi 원본 해상도)에 고화질 1:1 재합성 */
  function compositeOpsToTarget(targetCanvas, ops) {
    if (!targetCanvas || !hasDrawActive(ops)) return targetCanvas;
    const w = targetCanvas.width, h = targetCanvas.height;
    const layer = document.createElement('canvas'); layer.width = w; layer.height = h;
    try {
      renderOpsToLayer(layer, targetCanvas, ops);
      targetCanvas.getContext('2d').drawImage(layer, 0, 0, w, h);
    } finally {
      layer.width = 0; layer.height = 0;
      if (hiScratch) { hiScratch.width = 0; hiScratch.height = 0; hiScratch = null; }
    }
    return targetCanvas;
  }

  /* 스포이드: 정규화 좌표 픽셀 HEX 추출 */
  function sampleColorAt(bgCanvas, layerCanvas, nx, ny) {
    const tmp = document.createElement('canvas'); tmp.width = 1; tmp.height = 1;
    try {
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      const x = clamp(Number(nx) || 0.5, 0, 0.9999), y = clamp(Number(ny) || 0.5, 0, 0.9999);
      if (bgCanvas && bgCanvas.width > 0 && bgCanvas.height > 0) {
        tctx.drawImage(bgCanvas, Math.floor(x * bgCanvas.width), Math.floor(y * bgCanvas.height), 1, 1, 0, 0, 1, 1);
      }
      if (layerCanvas && layerCanvas.width > 0 && layerCanvas.height > 0) {
        tctx.drawImage(layerCanvas, Math.floor(x * layerCanvas.width), Math.floor(y * layerCanvas.height), 1, 1, 0, 0, 1, 1);
      }
      const d = tctx.getImageData(0, 0, 1, 1).data;
      return rgbToHex(d[0], d[1], d[2]);
    } catch (_) {
      return '#ef4444';
    } finally {
      tmp.width = 0; tmp.height = 0;
    }
  }

  /* 캔버스 위 줌 독립 이모지 펜촉 + 손가락 오프셋 터치판 + 스포이드 루페 렌더링 */
  function drawCursorOverlay(ctx, opt) {
    if (!ctx || !opt || !opt.visible) return;
    const meta = getToolMeta(opt.tool);
    const tipX = opt.tipX, tipY = opt.tipY;
    const padX = opt.padX, padY = opt.padY;
    const emojiPx = getCursorEmojiPx(opt.sizePx);
    const active = !!opt.drawing;
    const col = opt.color || '#ef4444';
    const hasOffset = Math.hypot(padX - tipX, padY - tipY) > 6;

    ctx.save();

    /* 1) 터치판 <-> 이모지 끝 점선 가이드 + 오프셋 터치판 원 */
    if (hasOffset) {
      ctx.save();
      ctx.strokeStyle = active ? 'rgba(56,189,248,0.88)' : 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(padX, padY); ctx.lineTo(tipX, tipY); ctx.stroke();
      ctx.setLineDash([]);

      const padR = 21;
      ctx.beginPath(); ctx.arc(padX, padY, padR, 0, Math.PI * 2);
      ctx.fillStyle = active ? 'rgba(14,165,233,0.28)' : 'rgba(15,23,42,0.34)';
      ctx.fill();
      ctx.lineWidth = active ? 2.4 : 1.8;
      ctx.strokeStyle = active ? '#38bdf8' : 'rgba(255,255,255,0.88)';
      ctx.stroke();

      ctx.beginPath(); ctx.arc(padX, padY, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#fef08a' : '#ffffff';
      ctx.fill();

      ctx.font = '800 8.5px -apple-system,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 3;
      ctx.fillText(active ? '그리는중' : '터치판', padX, padY + padR + 3);
      ctx.restore();
    }

    /* 2) 실제 그려지는 끝점(Tip) 조준 링 */
    const tipRingR = Math.max(2.5, Math.min(18, (opt.previewBrushPx || 6) * 0.5));
    ctx.save();
    ctx.beginPath(); ctx.arc(tipX, tipY, tipRingR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = opt.tool === 'eraser' ? '#f43f5e' : col; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.restore();

    /* 3) 도구 이모지 (화면 크기 고정: 확대/축소해도 설정한 크기 유지!) */
    ctx.save();
    ctx.font = emojiPx + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(15,23,42,0.48)'; ctx.shadowBlur = 5;
    const drawX = tipX - emojiPx * meta.tipOx;
    const drawY = tipY - emojiPx * meta.tipOy;
    ctx.fillText(meta.emoji, drawX, drawY);
    if (opt.tool === 'highlighter') {
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(tipX, tipY, Math.max(4, tipRingR * 0.8), 0, Math.PI * 2);
      ctx.fillStyle = col; ctx.globalAlpha = 0.42; ctx.fill();
    }
    ctx.restore();

    /* 4) 스포이드 실시간 확대경 색상 루페 */
    if (opt.tool === 'eyedropper' && opt.pickColor) {
      const ly = Math.max(26, tipY - emojiPx - 14);
      ctx.save();
      ctx.beginPath(); ctx.arc(tipX, ly, 16, 0, Math.PI * 2);
      ctx.fillStyle = opt.pickColor; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.lineWidth = 1.2; ctx.strokeStyle = '#0f172a'; ctx.stroke();
      ctx.font = '800 9px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 4;
      ctx.fillText(opt.pickColor.toUpperCase(), tipX, ly - 18);
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    TOOLS, SIZE_DOTS, QUICK_COLORS,
    getToolMeta, cloneOps, hasDrawActive,
    sliderToSizeNorm, getCursorEmojiPx, getPadOffset, padToTip, tipToPad,
    renderStrokeOp, renderFillOp, renderOpsToLayer, compositeOpsToTarget,
    sampleColorAt, drawCursorOverlay
  };
})();
