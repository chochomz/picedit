/* =========================================================================
 * PicBox v2.6.3 · High-DPI Fast Incremental DrawEngine (js/draw-engine.js)
 * - Pencil Left-Tip Flip + 1~100px Brush Size + Spray (💨/🫧/🌫️)
 * - Cutout Tool (Rect / Polygon / Freehand Scissors ✂️, Keep-BG / White-Cut)
 * - Max 2-Layer Fixed Stack (L1 Bottom -> L2 Top) + 100% Legacy Compatibility
 * ========================================================================= */
window.DrawEngine = (function () {
  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const MAX_LAYERS = 2;

  const TOOLS = Object.freeze([
    { id: 'pen',         name: '펜',      emoji: '🖊️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 10 },
    { id: 'pencil',      name: '연필',    emoji: '✏️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 11, flipX: true },
    { id: 'calli',       name: '붓',      emoji: '🖌️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 18 },
    { id: 'brush',       name: '브러쉬',  emoji: '🖍️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 22 },
    { id: 'spray',       name: '스프레이', emoji: '💨', kind: 'stroke', tipOx: 0.22, tipOy: -0.10, defSize: 28 },
    { id: 'highlighter', name: '형광펜',  emoji: '🖋️', kind: 'stroke', tipOx: 0.08, tipOy: -0.06, defSize: 26 },
    { id: 'fill',        name: '채우기',  emoji: '🪣', kind: 'fill',   tipOx: 0.16, tipOy: -0.14, defSize: 14 },
    { id: 'eyedropper',  name: '스포이드', emoji: '💧', kind: 'pick',   tipOx: 0.50, tipOy: -0.08, defSize: 14 },
    { id: 'cut',         name: '오리기',  emoji: '✂️', kind: 'cut',    tipOx: 0.14, tipOy: -0.10, defSize: 16, sepBefore: true },
    { id: 'eraser',      name: '지우개',  emoji: '🧽', kind: 'stroke', tipOx: 0.50, tipOy: -0.12, defSize: 22 }
  ]);

  const TOOL_VARIANTS = Object.freeze({
    pen: Object.freeze([
      { id: 0, name: '매끈한 펜',  dot: 5 },
      { id: 1, name: '약간 거친펜', dot: 8 },
      { id: 2, name: '더 거친 펜', dot: 11 }
    ]),
    pencil: Object.freeze([
      { id: 0, name: '가는 2H',   dot: 5 },
      { id: 1, name: '기본 HB',   dot: 8 },
      { id: 2, name: '거친 4B',   dot: 11 }
    ]),
    calli: Object.freeze([
      { id: 0, name: '둥근 세필', dot: 5 },
      { id: 1, name: '납작 캘리', dot: 8 },
      { id: 2, name: '거친 갈필', dot: 11 }
    ]),
    brush: Object.freeze([
      { id: 0, name: '에어브러쉬', dot: 5 },
      { id: 1, name: '수채 번짐', dot: 8 },
      { id: 2, name: '거친 유화', dot: 11 }
    ]),
    spray: Object.freeze([
      { id: 0, name: '일반 분사', emoji: '💨', dot: 5 },
      { id: 1, name: '방울 분사', emoji: '🫧', dot: 8 },
      { id: 2, name: '고운 안개', emoji: '🌫️', dot: 11 }
    ]),
    highlighter: Object.freeze([
      { id: 0, name: '각진 기본', dot: 5 },
      { id: 1, name: '둥근 마커', dot: 8 },
      { id: 2, name: '연한 파스텔', dot: 11 }
    ]),
    fill: Object.freeze([
      { id: 0, name: '정밀 채움', tol: 18, dot: 5 },
      { id: 1, name: '기본 채움', tol: 34, dot: 8 },
      { id: 2, name: '넓은 채움', tol: 60, dot: 11 }
    ]),
    eyedropper: Object.freeze([
      { id: 0, name: '1px 정밀', radius: 0, dot: 5 },
      { id: 1, name: '3px 평균', radius: 1, dot: 8 },
      { id: 2, name: '5px 평균', radius: 2, dot: 11 }
    ]),
    cut: Object.freeze([
      { id: 0, name: '사각 점선',   shape: 'rect', dot: 5 },
      { id: 1, name: '다각형 점선', shape: 'poly', dot: 8 },
      { id: 2, name: '자유형 가위', shape: 'free', emoji: '✂️', dot: 11 }
    ]),
    eraser: Object.freeze([
      { id: 0, name: '선명 원형', dot: 5 },
      { id: 1, name: '부드런 페더', dot: 8 },
      { id: 2, name: '각진 정밀', dot: 11 }
    ])
  });

  const DEFAULT_VARIANTS = Object.freeze({
    pen: 0, pencil: 1, calli: 1, brush: 0, spray: 0, highlighter: 0, fill: 1, eyedropper: 0, cut: 0, eraser: 0
  });

  const SIZE_DOTS = Object.freeze([
    { label: 'S', px: 1, dot: 4 },
    { label: 'M', px: 10, dot: 7 },
    { label: 'L', px: 24, dot: 10 },
    { label: 'XL', px: 42, dot: 13 }
  ]);

  const QUICK_COLORS = Object.freeze(['#ef4444', '#f59e0b', '#facc15', '#10b981', '#2563eb', '#111827']);
  const COMPACT_TOOLS = new Set(['fill', 'eyedropper', 'eraser', 'cut']);

  function getToolMeta(id) { return TOOLS.find((t) => t.id === id) || TOOLS[0]; }
  function getVariants(toolId) { return TOOL_VARIANTS[toolId] || TOOL_VARIANTS.pen; }
  function getDefaultVariant(toolId) { return DEFAULT_VARIANTS[toolId] != null ? DEFAULT_VARIANTS[toolId] : 0; }
  function getVariantMeta(toolId, variant) {
    const list = getVariants(toolId);
    const v = clamp(variant != null ? Number(variant) : getDefaultVariant(toolId), 0, list.length - 1);
    return list[v] || list[0];
  }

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
      if (Array.isArray(op.pts)) c.pts = op.pts.map((p) => (p.p != null ? { x: Number(p.x) || 0, y: Number(p.y) || 0, v: Number(p.v) || 0, p: Number(p.p) } : { x: Number(p.x) || 0, y: Number(p.y) || 0, v: Number(p.v) || 0 }));
      if (Array.isArray(op.stamps)) c.stamps = op.stamps.map((s) => ({ dx: Number(s.dx) || 0, dy: Number(s.dy) || 0, scale: Number(s.scale != null ? s.scale : 1), rot: Number(s.rot) || 0 }));
      return c;
    }).filter(Boolean);
  }

  function createLayer(id, name) {
    const lid = id === 'L2' ? 'L2' : 'L1';
    return { id: lid, name: name || (lid === 'L2' ? '레이어 2' : '레이어 1'), visible: true, opacity: 100, ops: [] };
  }

  function cloneLayers(layers, fallbackOps) {
    if (Array.isArray(layers) && layers.length > 0) {
      const seen = new Set(), out = [];
      for (let i = 0; i < layers.length && out.length < MAX_LAYERS; i++) {
        const ly = layers[i]; if (!ly) continue;
        const lid = (ly.id === 'L2' && !seen.has('L2')) ? 'L2' : (!seen.has('L1') ? 'L1' : 'L2');
        if (seen.has(lid)) continue;
        seen.add(lid);
        out.push({
          id: lid,
          name: lid === 'L2' ? '레이어 2' : '레이어 1',
          visible: ly.visible !== false,
          opacity: clamp(ly.opacity != null ? Number(ly.opacity) : 100, 0, 100),
          ops: cloneOps(ly.ops)
        });
      }
      out.sort((a, b) => (a.id === 'L1' ? -1 : (b.id === 'L1' ? 1 : 0)));
      if (out.length) return out;
    }
    const fb = cloneOps(fallbackOps);
    if (fb.length > 0) {
      const l1 = createLayer('L1', '레이어 1');
      l1.ops = fb;
      return [l1];
    }
    return [];
  }

  function hasDrawActive(ops) { return Array.isArray(ops) && ops.length > 0; }
  function hasLayersActive(layers, fallbackOps) {
    if (Array.isArray(layers) && layers.length > 0) {
      for (let i = 0; i < layers.length; i++) if (layers[i] && Array.isArray(layers[i].ops) && layers[i].ops.length > 0) return true;
      return false;
    }
    return hasDrawActive(fallbackOps);
  }

  function sliderToSizeNorm(pxVal) {
    const v = clamp(Number(pxVal) || 1, 1, 100);
    if (v <= 60) return Math.round((0.0014 + ((v - 1) / 59) * 0.114) * 10000) / 10000;
    return Math.round((0.1154 + ((v - 60) / 40) * 0.082) * 10000) / 10000;
  }

  function getCursorEmojiPx(pxVal, toolId) {
    if (COMPACT_TOOLS.has(toolId)) return toolId === 'cut' ? 20 : (toolId === 'eraser' ? 19 : 18);
    const v = clamp(Number(pxVal) || 1, 1, 100);
    return Math.round(16 + (v / 100) * 12);
  }

  function getPadOffset(hand, isTouch, pencilMode) {
    if (pencilMode || hand === 'pencil') return { dx: 0, dy: 0 };
    if (hand === 'left') return { dx: 42, dy: -36 };
    if (hand === 'direct') return (isTouch === false) ? { dx: 0, dy: 0 } : { dx: 0, dy: -26 };
    return { dx: -42, dy: -36 };
  }
  function padToTip(padX, padY, hand, isTouch, pencilMode) { const off = getPadOffset(hand, isTouch, pencilMode); return { x: padX + off.dx, y: padY + off.dy }; }
  function tipToPad(tipX, tipY, hand, isTouch, pencilMode) { const off = getPadOffset(hand, isTouch, pencilMode); return { x: tipX - off.dx, y: tipY - off.dy }; }
  function getMovePadPos(tipX, tipY, hand, emojiPx, stageW, stageH) {
    const em = clamp(Number(emojiPx) || 20, 16, 28);
    const dist = Math.round(em * 1.72);
    const ox = hand === 'left' ? -dist : dist;
    const oy = -dist;
    let x = tipX + ox, y = tipY + oy;
    if (stageW > 40 && stageH > 40) { x = clamp(x, 16, stageW - 16); y = clamp(y, 16, stageH - 22); }
    return { x, y };
  }
  function hash01(seed) { const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return v - Math.floor(v); }

  let brushTipCanvas = null, brushTipKey = '';
  function getSoftBrushTip(col, styleKind) {
    const key = String(col || '#ef4444').toLowerCase() + '|' + (styleKind || 'air');
    if (brushTipCanvas && brushTipKey === key) return brushTipCanvas;
    if (!brushTipCanvas) { brushTipCanvas = document.createElement('canvas'); brushTipCanvas.width = 64; brushTipCanvas.height = 64; }
    brushTipKey = key;
    const tctx = brushTipCanvas.getContext('2d'), rgb = hexToRgbaArr(col, 255);
    tctx.clearRect(0, 0, 64, 64);
    const gr = tctx.createRadialGradient(32, 32, 3, 32, 32, 32);
    if (styleKind === 'water') {
      gr.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.14)');
      gr.addColorStop(0.68, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.22)');
      gr.addColorStop(0.88, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.30)');
      gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
    } else if (styleKind === 'mist') {
      gr.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.16)');
      gr.addColorStop(0.45, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.08)');
      gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
    } else {
      gr.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.36)');
      gr.addColorStop(0.55, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.15)');
      gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
    }
    tctx.fillStyle = gr; tctx.fillRect(0, 0, 64, 64);
    return brushTipCanvas;
  }

  let softEraserCanvas = null;
  function getSoftEraserTip() {
    if (softEraserCanvas) return softEraserCanvas;
    softEraserCanvas = document.createElement('canvas'); softEraserCanvas.width = 64; softEraserCanvas.height = 64;
    const ectx = softEraserCanvas.getContext('2d');
    const gr = ectx.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.38)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ectx.fillStyle = gr; ectx.fillRect(0, 0, 64, 64);
    return softEraserCanvas;
  }

  let hiScratch = null;
  function getHiScratch(w, h) {
    if (!hiScratch) hiScratch = document.createElement('canvas');
    if (hiScratch.width !== w || hiScratch.height !== h) { hiScratch.width = w; hiScratch.height = h; }
    return hiScratch;
  }

  function drawStampAt(ctx, tool, variant, sx, sy, baseW, alpha, vel, col, idxSeed) {
    if (tool === 'pen') {
      const rough = variant === 2 ? 1.0 : 0.48;
      const r = Math.max(0.9, baseW * 0.5);
      const jitter = r * 0.24 * rough;
      const ox = (hash01(idxSeed * 3.7) - 0.5) * jitter * 2;
      const oy = (hash01(idxSeed * 7.1) - 0.5) * jitter * 2;
      ctx.globalAlpha = alpha * (variant === 2 ? 0.78 : 0.9);
      ctx.beginPath(); ctx.arc(sx + ox, sy + oy, r * (0.86 + hash01(idxSeed * 5.3) * 0.22), 0, Math.PI * 2); ctx.fill();
      const specks = variant === 2 ? 6 : 3;
      for (let g = 0; g < specks; g++) {
        const a = hash01(idxSeed * 11.3 + g * 4.1) * Math.PI * 2;
        const d = r * (0.65 + hash01(idxSeed * 6.7 + g * 2.9) * (0.55 * rough));
        const sz = Math.max(0.8, r * (0.18 + hash01(idxSeed + g * 3.3) * 0.24 * rough));
        ctx.globalAlpha = alpha * (0.32 + hash01(idxSeed * 2.1 + g) * 0.42);
        ctx.fillRect(sx + Math.cos(a) * d - sz * 0.5, sy + Math.sin(a) * d - sz * 0.5, sz, sz);
      }
      return;
    }
    if (tool === 'pencil') {
      const rScale = variant === 0 ? 0.36 : (variant === 2 ? 0.68 : 0.48);
      const r = Math.max(1, baseW * rScale);
      const grains = variant === 0 ? Math.max(3, Math.min(9, Math.round(r * 1.4))) : (variant === 2 ? Math.max(8, Math.min(20, Math.round(r * 2.4))) : Math.max(4, Math.min(14, Math.round(r * 1.8))));
      const alphaBase = variant === 0 ? 0.14 : (variant === 2 ? 0.28 : 0.18);
      const szMult = variant === 0 ? 0.10 : (variant === 2 ? 0.22 : 0.13);
      for (let g = 0; g < grains; g++) {
        const a = hash01(idxSeed * 13.7 + g * 3.1) * Math.PI * 2;
        const d = Math.sqrt(hash01(idxSeed * 7.3 + g * 5.9)) * r;
        const gSz = Math.max(0.8, baseW * (szMult + hash01(idxSeed + g) * szMult));
        ctx.globalAlpha = alpha * (alphaBase + hash01(idxSeed * 2.3 + g * 1.7) * 0.36);
        ctx.fillRect(sx + Math.cos(a) * d - gSz * 0.5, sy + Math.sin(a) * d - gSz * 0.5, gSz, gSz);
      }
      return;
    }
    if (tool === 'calli') {
      const speedK = clamp(1.22 - vel * 0.55, 0.42, 1.25);
      if (variant === 0) {
        const r = Math.max(0.9, baseW * 0.46 * speedK);
        ctx.globalAlpha = alpha * 0.88;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      } else if (variant === 2) {
        const span = Math.max(2, baseW * 0.62 * speedK), bristles = 7;
        for (let b = 0; b < bristles; b++) {
          const frac = (b / (bristles - 1)) - 0.5;
          if (hash01(idxSeed * 4.3 + b * 7.7) < 0.22) continue;
          const bx = sx + frac * span * 0.85, by = sy - frac * span * 0.52;
          const br = Math.max(0.8, (baseW * 0.14) * (0.65 + hash01(idxSeed + b * 2.1) * 0.6));
          ctx.globalAlpha = alpha * (0.42 + hash01(idxSeed * 3.1 + b) * 0.45);
          ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const rx = Math.max(1, baseW * 0.54 * speedK), ry = Math.max(0.8, rx * 0.58);
        ctx.globalAlpha = alpha * 0.84;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(-0.52);
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      return;
    }
    if (tool === 'brush') {
      if (variant === 2) {
        const r = Math.max(2, baseW * 0.54), strands = 6;
        for (let b = 0; b < strands; b++) {
          const f = ((b / (strands - 1)) - 0.5) * r * 1.4;
          const j = (hash01(idxSeed * 5.1 + b * 3.7) - 0.5) * r * 0.26;
          ctx.globalAlpha = alpha * (0.34 + hash01(idxSeed * 2.7 + b) * 0.36);
          ctx.beginPath(); ctx.ellipse(sx + f * 0.85 + j, sy + f * 0.45, Math.max(1.2, r * 0.34), Math.max(1, r * 0.2), -0.45, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const tip = getSoftBrushTip(col, variant === 1 ? 'water' : 'air');
        const r = Math.max(2, baseW * (variant === 1 ? 0.80 : 0.72));
        ctx.globalAlpha = alpha * (variant === 1 ? 0.86 : 1);
        ctx.drawImage(tip, sx - r, sy - r, r * 2, r * 2);
      }
      return;
    }
    if (tool === 'spray') {
      const radius = Math.max(4, baseW * (variant === 2 ? 1.55 : (variant === 1 ? 1.35 : 1.25)));
      if (variant === 2) {
        const tip = getSoftBrushTip(col, 'mist');
        ctx.globalAlpha = alpha * 0.55;
        ctx.drawImage(tip, sx - radius, sy - radius, radius * 2, radius * 2);
        const dots = Math.max(10, Math.min(26, Math.round(radius * 0.75)));
        for (let g = 0; g < dots; g++) {
          const a = hash01(idxSeed * 9.7 + g * 5.3) * Math.PI * 2;
          const d = (hash01(idxSeed * 4.1 + g * 2.3) + hash01(idxSeed * 6.3 + g * 7.1)) * 0.5 * radius;
          const sz = Math.max(0.8, baseW * (0.04 + hash01(idxSeed + g * 1.9) * 0.05));
          ctx.globalAlpha = alpha * (0.14 + hash01(idxSeed * 2.9 + g) * 0.24);
          ctx.fillRect(sx + Math.cos(a) * d, sy + Math.sin(a) * d, sz, sz);
        }
      } else if (variant === 1) {
        const bubbles = Math.max(4, Math.min(11, Math.round(radius * 0.28)));
        for (let g = 0; g < bubbles; g++) {
          const a = hash01(idxSeed * 15.1 + g * 4.7) * Math.PI * 2;
          const d = Math.sqrt(hash01(idxSeed * 8.3 + g * 6.1)) * radius;
          const br = Math.max(1.2, baseW * (0.08 + hash01(idxSeed * 3.3 + g * 2.7) * 0.20));
          const bx = sx + Math.cos(a) * d, by = sy + Math.sin(a) * d;
          ctx.globalAlpha = alpha * (0.42 + hash01(idxSeed * 2.1 + g) * 0.44);
          ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
          if (br >= 2.2) {
            ctx.save(); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = alpha * 0.42;
            ctx.beginPath(); ctx.arc(bx - br * 0.30, by - br * 0.30, br * 0.28, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        }
      } else {
        const dots = Math.max(14, Math.min(34, Math.round(radius * 1.05)));
        for (let g = 0; g < dots; g++) {
          const a = hash01(idxSeed * 13.3 + g * 3.9) * Math.PI * 2;
          const d = (hash01(idxSeed * 5.7 + g * 2.9) + hash01(idxSeed * 8.9 + g * 4.3)) * 0.5 * radius;
          const sz = Math.max(0.9, baseW * (0.045 + hash01(idxSeed + g * 2.5) * 0.085));
          ctx.globalAlpha = alpha * (0.34 + hash01(idxSeed * 3.1 + g * 1.7) * 0.56);
          ctx.beginPath(); ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, sz * 0.55, 0, Math.PI * 2); ctx.fill();
        }
      }
      return;
    }
    if (tool === 'eraser' && variant === 1) {
      const tip = getSoftEraserTip(), r = Math.max(3, baseW * 0.72);
      ctx.globalAlpha = 1;
      ctx.drawImage(tip, sx - r, sy - r, r * 2, r * 2);
    }
  }

  function isVectorLineMode(tool, variant) {
    if (tool === 'highlighter') return true;
    if (tool === 'pen') return variant === 0;
    if (tool === 'eraser') return variant === 0 || variant === 2;
    return false;
  }

  function renderStrokeSegment(ctx, op, ptIdx, w, h, forHighlighterLive) {
    if (!ctx || !op || !Array.isArray(op.pts) || !op.pts.length) return;
    const pts = op.pts, i = Math.max(0, Math.min(pts.length - 1, ptIdx));
    const minS = Math.min(w, h), tool = op.tool || 'pen';
    const variant = op.variant != null ? Number(op.variant) : getDefaultVariant(tool);
    const pRaw = (pts[i] && pts[i].p > 0) ? Number(pts[i].p) : 0;
    const pScale = (pRaw > 0 && tool !== 'eraser' && tool !== 'highlighter') ? clamp(0.38 + pRaw * 0.92, 0.35, 1.35) : 1;
    const baseW = Math.max(0.7, (Number(op.size) || 0.022) * minS * pScale);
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

    if (isVectorLineMode(tool, variant)) {
      let lw = baseW, cap = 'round';
      if (tool === 'highlighter') {
        lw = Math.max(3, baseW * (variant === 2 ? 1.8 : 1.45));
        cap = variant === 0 ? 'square' : 'round';
      } else if (tool === 'eraser' && variant === 2) {
        cap = 'square';
      }
      ctx.lineWidth = lw; ctx.lineCap = cap; ctx.lineJoin = cap === 'square' ? 'bevel' : 'round';
      if (i === 0) {
        const px = pts[0].x * w, py = pts[0].y * h;
        if (cap === 'square') { ctx.beginPath(); ctx.moveTo(px - 0.5, py); ctx.lineTo(px + 0.5, py); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(px, py, lw * 0.5, 0, Math.PI * 2); ctx.fill(); }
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

    const stepRatio = tool === 'spray' ? 0.34 : (tool === 'pen' ? 0.22 : (tool === 'calli' ? 0.18 : 0.26));
    const stepPx = Math.max(1.5, baseW * stepRatio);
    if (i === 0) {
      drawStampAt(ctx, tool, variant, pts[0].x * w, pts[0].y * h, baseW, alpha, 0, col, 1);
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
      drawStampAt(ctx, tool, variant, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, baseW, alpha, vel, col, seedBase + s);
    }
    ctx.restore();
  }

  function getHighlighterAlpha(op) {
    const alpha = clamp(Number(op && op.opacity != null ? op.opacity : 100), 5, 100) / 100;
    const v = op && op.variant != null ? Number(op.variant) : 0;
    return v === 2 ? clamp(alpha * 0.24, 0.06, 0.38) : clamp(alpha * 0.38, 0.08, 0.55);
  }

  function renderStrokeOp(ctx, op, w, h) {
    if (!op || !Array.isArray(op.pts) || !op.pts.length) return;
    const tool = op.tool || 'pen';
    const variant = op.variant != null ? Number(op.variant) : getDefaultVariant(tool);
    const alpha = clamp(Number(op.opacity != null ? op.opacity : 100), 5, 100) / 100;
    if (tool === 'highlighter') {
      const sc = getHiScratch(w, h), sctx = sc.getContext('2d');
      sctx.clearRect(0, 0, w, h);
      for (let i = 0; i < op.pts.length; i++) renderStrokeSegment(sctx, op, i, w, h, true);
      if (op.pts.length >= 2) {
        const pLast = op.pts[op.pts.length - 1], pPrev = op.pts[op.pts.length - 2];
        const minS = Math.min(w, h), baseW = Math.max(1.2, (Number(op.size) || 0.022) * minS);
        sctx.save(); sctx.strokeStyle = op.color || '#ef4444';
        sctx.lineWidth = Math.max(3, baseW * (variant === 2 ? 1.8 : 1.45));
        sctx.lineCap = variant === 0 ? 'square' : 'round';
        sctx.beginPath(); sctx.moveTo((pPrev.x + pLast.x) * 0.5 * w, (pPrev.y + pLast.y) * 0.5 * h); sctx.lineTo(pLast.x * w, pLast.y * h); sctx.stroke(); sctx.restore();
      }
      ctx.save(); ctx.globalAlpha = getHighlighterAlpha(op); ctx.drawImage(sc, 0, 0); ctx.restore();
      return;
    }
    for (let i = 0; i < op.pts.length; i++) renderStrokeSegment(ctx, op, i, w, h, false);
    if (isVectorLineMode(tool, variant) && op.pts.length >= 2) {
      const pLast = op.pts[op.pts.length - 1], pPrev = op.pts[op.pts.length - 2];
      const minS = Math.min(w, h), baseW = Math.max(1.2, (Number(op.size) || 0.022) * minS);
      ctx.save();
      if (tool === 'eraser') { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; ctx.globalAlpha = 1; }
      else { ctx.strokeStyle = op.color || '#ef4444'; ctx.globalAlpha = alpha; }
      ctx.lineWidth = baseW; ctx.lineCap = (tool === 'eraser' && variant === 2) ? 'square' : 'round';
      ctx.beginPath(); ctx.moveTo((pPrev.x + pLast.x) * 0.5 * w, (pPrev.y + pLast.y) * 0.5 * h); ctx.lineTo(pLast.x * w, pLast.y * h); ctx.stroke();
      ctx.restore();
    }
  }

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
      const tolDef = getVariantMeta('fill', op.variant).tol || 34;
      const tol = clamp(Number(op.tol != null ? op.tol : tolDef), 8, 110), tolSum = tol * 3;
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

  function tracePolyPath(ctx, pts, w, h, cx, cy, dx, dy, sc) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = (cx + (pts[i].x - cx) * sc + dx) * w;
      const py = (cy + (pts[i].y - cy) * sc + dy) * h;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function renderCutoutOp(layerCanvas, bgCanvas, op) {
    if (!layerCanvas || !op || !Array.isArray(op.pts) || op.pts.length < 3) return;
    const w = layerCanvas.width, h = layerCanvas.height;
    const pts = op.pts;
    const cx = op.cx != null ? Number(op.cx) : 0.5;
    const cy = op.cy != null ? Number(op.cy) : 0.5;
    const stamps = (Array.isArray(op.stamps) && op.stamps.length)
      ? op.stamps
      : (op.eraseOnly ? [] : [{ dx: Number(op.dx) || 0, dy: Number(op.dy) || 0, scale: clamp(Number(op.scale != null ? op.scale : 1), 0.15, 4.0), rot: Number(op.rot) || 0 }]);

    const snap = document.createElement('canvas'); snap.width = w; snap.height = h;
    try {
      if (stamps.length > 0) {
        const sctx = snap.getContext('2d');
        sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
        if (bgCanvas && bgCanvas.width > 0 && bgCanvas.height > 0) sctx.drawImage(bgCanvas, 0, 0, w, h);
        sctx.drawImage(layerCanvas, 0, 0, w, h);
      }
      const lctx = layerCanvas.getContext('2d');
      if (op.mode === 'white' && !op.skipHole) {
        lctx.save();
        tracePolyPath(lctx, pts, w, h, cx, cy, 0, 0, 1);
        lctx.fillStyle = '#ffffff';
        lctx.fill();
        lctx.restore();
      }
      for (let si = 0; si < stamps.length; si++) {
        const st = stamps[si];
        const sdx = Number(st.dx) || 0, sdy = Number(st.dy) || 0;
        const ssc = clamp(Number(st.scale != null ? st.scale : 1), 0.15, 4.0);
        const srot = ((Number(st.rot) || 0) * Math.PI) / 180;
        lctx.save();
        lctx.translate((cx + sdx) * w, (cy + sdy) * h);
        if (srot) lctx.rotate(srot);
        lctx.scale(ssc, ssc);
        lctx.translate(-cx * w, -cy * h);
        tracePolyPath(lctx, pts, w, h, cx, cy, 0, 0, 1);
        lctx.clip();
        lctx.imageSmoothingEnabled = true; lctx.imageSmoothingQuality = 'high';
        lctx.drawImage(snap, 0, 0, w, h);
        lctx.restore();
      }
    } finally { snap.width = 0; snap.height = 0; }
  }

  function renderOpsToLayer(layerCanvas, bgCanvas, ops, opt) {
    if (!layerCanvas) return;
    const w = layerCanvas.width, h = layerCanvas.height, ctx = layerCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!Array.isArray(ops) || !ops.length) return;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i]; if (!op) continue;
      if (op.type === 'fill') renderFillOp(layerCanvas, bgCanvas, op, opt);
      else if (op.type === 'cutout') renderCutoutOp(layerCanvas, bgCanvas, op);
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

  function compositeLayersToTarget(targetCanvas, layers, fallbackOps) {
    if (!targetCanvas) return targetCanvas;
    const list = cloneLayers(layers, fallbackOps);
    if (!list.length) return targetCanvas;
    const w = targetCanvas.width, h = targetCanvas.height;
    const tctx = targetCanvas.getContext('2d');
    const layerC = document.createElement('canvas'); layerC.width = w; layerC.height = h;
    try {
      for (let i = 0; i < list.length; i++) {
        const ly = list[i];
        if (!ly || !ly.visible || !ly.ops || !ly.ops.length) continue;
        renderOpsToLayer(layerC, targetCanvas, ly.ops, { preview: false });
        tctx.save();
        tctx.globalAlpha = clamp(ly.opacity != null ? ly.opacity : 100, 0, 100) / 100;
        tctx.drawImage(layerC, 0, 0, w, h);
        tctx.restore();
      }
    } finally {
      layerC.width = 0; layerC.height = 0;
      if (hiScratch) { hiScratch.width = 0; hiScratch.height = 0; hiScratch = null; }
    }
    return targetCanvas;
  }

  function sampleColorAt(bgCanvas, layerCanvasOrList, nx, ny, sampleRadius) {
    const rad = clamp(Number(sampleRadius) || 0, 0, 2), side = rad * 2 + 1;
    const tmp = document.createElement('canvas'); tmp.width = side; tmp.height = side;
    try {
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      const x = clamp(Number(nx) || 0.5, 0, 0.9999), y = clamp(Number(ny) || 0.5, 0, 0.9999);
      const drawSrc = (src, alpha) => {
        if (!src || !(src.width > 0 && src.height > 0)) return;
        const sx = clamp(Math.floor(x * src.width) - rad, 0, Math.max(0, src.width - side));
        const sy = clamp(Math.floor(y * src.height) - rad, 0, Math.max(0, src.height - side));
        tctx.save(); tctx.globalAlpha = alpha != null ? alpha : 1;
        tctx.drawImage(src, sx, sy, Math.min(side, src.width), Math.min(side, src.height), 0, 0, side, side);
        tctx.restore();
      };
      drawSrc(bgCanvas, 1);
      if (Array.isArray(layerCanvasOrList)) {
        layerCanvasOrList.forEach((entry) => {
          if (!entry) return;
          if (entry.canvas) { if (entry.visible !== false) drawSrc(entry.canvas, clamp(entry.opacity != null ? entry.opacity : 100, 0, 100) / 100); }
          else drawSrc(entry, 1);
        });
      } else if (layerCanvasOrList) {
        drawSrc(layerCanvasOrList, 1);
      }
      const d = tctx.getImageData(0, 0, side, side).data;
      let rs = 0, gs = 0, bs = 0, cnt = 0;
      for (let i = 0; i < d.length; i += 4) { rs += d[i]; gs += d[i + 1]; bs += d[i + 2]; cnt++; }
      return cnt ? rgbToHex(rs / cnt, gs / cnt, bs / cnt) : '#ef4444';
    } catch (_) { return '#ef4444'; } finally { tmp.width = 0; tmp.height = 0; }
  }

  function drawCursorOverlay(ctx, opt) {
    if (!ctx || !opt || !opt.visible) return;
    const meta = getToolMeta(opt.tool);
    const vMeta = getVariantMeta(opt.tool, opt.variant);
    const curEmoji = ((opt.tool === 'spray' || opt.tool === 'cut') && vMeta && vMeta.emoji) ? vMeta.emoji : meta.emoji;
    const tipX = opt.tipX, tipY = opt.tipY, padX = opt.padX, padY = opt.padY;
    const emojiPx = getCursorEmojiPx(opt.sizePx, opt.tool);
    const active = !!opt.drawing, moving = !!opt.moving, isPencil = !!opt.pencilMode, col = opt.color || '#ef4444';
    const hasOffset = Math.hypot(padX - tipX, padY - tipY) > 6;
    const tipRingR = opt.tool === 'cut' ? 3.2 : Math.max(2.2, Math.min(46, (opt.previewBrushPx || 5) * (opt.tool === 'spray' ? 0.95 : 0.5)));

    ctx.save();
    if (isPencil) {
      ctx.save();
      ctx.beginPath(); ctx.arc(tipX, tipY, tipRingR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = opt.tool === 'eraser' ? '#f43f5e' : (opt.tool === 'cut' ? '#38bdf8' : col); ctx.lineWidth = 0.95; ctx.stroke();
      ctx.beginPath(); ctx.arc(tipX, tipY, 1.15, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.globalAlpha = active ? 0.24 : 0.36;
      ctx.font = '14px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(curEmoji, tipX + Math.max(7, tipRingR + 4), tipY - Math.max(5, tipRingR + 2));
      ctx.restore();
      if (opt.tool === 'eyedropper' && opt.pickColor) {
        const ly = Math.max(24, tipY - 26);
        ctx.save();
        ctx.beginPath(); ctx.arc(tipX, ly, 14, 0, Math.PI * 2); ctx.fillStyle = opt.pickColor; ctx.fill();
        ctx.lineWidth = 2.4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.lineWidth = 1.0; ctx.strokeStyle = '#0f172a'; ctx.stroke();
        ctx.font = '800 8.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 4;
        ctx.fillText(opt.pickColor.toUpperCase(), tipX, ly - 16);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    const mp = getMovePadPos(tipX, tipY, opt.hand || 'right', emojiPx, opt.stageW, opt.stageH);
    const cPadX = (opt.stageW > 52) ? clamp(padX, 22, opt.stageW - 22) : padX;
    const cPadY = (opt.stageH > 58) ? clamp(padY, 22, opt.stageH - 30) : padY;
    const showTouch = !moving, showMove = !active;
    const drawMovePad = () => {
      ctx.save();
      ctx.globalAlpha = moving ? 0.86 : 0.28;
      const mR = 13;
      ctx.beginPath(); ctx.arc(mp.x, mp.y, mR, 0, Math.PI * 2);
      ctx.fillStyle = moving ? 'rgba(245,158,11,0.34)' : 'rgba(15,23,42,0.44)'; ctx.fill();
      ctx.lineWidth = moving ? 2.1 : 1.4;
      ctx.strokeStyle = moving ? '#fde047' : 'rgba(255,255,255,0.88)'; ctx.stroke();
      ctx.strokeStyle = moving ? '#fef08a' : '#ffffff'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mp.x - 4.5, mp.y); ctx.lineTo(mp.x + 4.5, mp.y);
      ctx.moveTo(mp.x, mp.y - 4.5); ctx.lineTo(mp.x, mp.y + 4.5);
      ctx.stroke();
      ctx.font = '800 7.5px -apple-system,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 2.5;
      ctx.fillText(moving ? '이동중' : '이동', mp.x, mp.y + mR + 2);
      ctx.restore();
    };

    if (opt.hand !== 'direct') {
      ctx.save();
      ctx.strokeStyle = active ? 'rgba(56,189,248,0.9)' : (moving ? 'rgba(250,204,21,0.88)' : 'rgba(255,255,255,0.68)');
      ctx.lineWidth = 1.3; ctx.setLineDash([3, 3]);
      ctx.beginPath();
      if (moving) { ctx.moveTo(mp.x, mp.y); ctx.lineTo(tipX, tipY); }
      else if (hasOffset) { ctx.moveTo(cPadX, cPadY); ctx.lineTo(tipX, tipY); }
      ctx.stroke(); ctx.setLineDash([]);
      if (showTouch && hasOffset) {
        const padR = 20;
        ctx.beginPath(); ctx.arc(cPadX, cPadY, padR, 0, Math.PI * 2);
        ctx.fillStyle = active ? 'rgba(14,165,233,0.34)' : 'rgba(15,23,42,0.38)'; ctx.fill();
        ctx.lineWidth = active ? 2.5 : 1.8;
        ctx.strokeStyle = active ? '#38bdf8' : 'rgba(255,255,255,0.92)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(cPadX, cPadY, 4, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#fef08a' : '#ffffff'; ctx.fill();
        ctx.font = '800 8px -apple-system,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.shadowColor = 'rgba(0,0,0,0.88)'; ctx.shadowBlur = 3;
        ctx.fillText(active ? '실행중' : '터치판', cPadX, cPadY + padR + 3);
      }
      ctx.restore();
      if (showMove) drawMovePad();
    } else {
      ctx.save();
      ctx.strokeStyle = active ? 'rgba(56,189,248,0.85)' : (moving ? 'rgba(250,204,21,0.88)' : 'rgba(255,255,255,0.65)');
      ctx.lineWidth = 1.2; ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath();
      if (moving) { ctx.moveTo(mp.x, mp.y); ctx.lineTo(tipX, tipY); }
      else if (hasOffset) { ctx.moveTo(cPadX, cPadY); ctx.lineTo(tipX, tipY); }
      ctx.stroke(); ctx.setLineDash([]);
      if (showTouch && hasOffset) { ctx.beginPath(); ctx.arc(cPadX, cPadY, 4.5, 0, Math.PI * 2); ctx.fillStyle = active ? '#38bdf8' : 'rgba(255,255,255,0.78)'; ctx.fill(); }
      ctx.restore();
      if (showMove) drawMovePad();
    }

    ctx.save();
    ctx.beginPath(); ctx.arc(tipX, tipY, tipRingR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = opt.tool === 'eraser' ? '#f43f5e' : (opt.tool === 'cut' ? '#38bdf8' : col); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(tipX, tipY);
    if (meta.flipX) {
      ctx.scale(-1.06, 1.18);
      ctx.font = emojiPx + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(15,23,42,0.45)'; ctx.shadowBlur = 4;
      ctx.fillText(curEmoji, emojiPx * meta.tipOx, -emojiPx * meta.tipOy);
    } else {
      ctx.scale(1.06, 1.18);
      ctx.font = emojiPx + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(15,23,42,0.45)'; ctx.shadowBlur = 4;
      ctx.fillText(curEmoji, -emojiPx * meta.tipOx, -emojiPx * meta.tipOy);
    }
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
    MAX_LAYERS, TOOLS, TOOL_VARIANTS, SIZE_DOTS, QUICK_COLORS,
    getToolMeta, getVariants, getDefaultVariant, getVariantMeta,
    cloneOps, createLayer, cloneLayers, hasDrawActive, hasLayersActive,
    sliderToSizeNorm, getCursorEmojiPx, getPadOffset, padToTip, tipToPad, getMovePadPos,
    isVectorLineMode, getHighlighterAlpha, tracePolyPath,
    renderStrokeSegment, renderStrokeOp, renderFillOp, renderCutoutOp, renderOpsToLayer,
    compositeOpsToTarget, compositeLayersToTarget,
    sampleColorAt, drawCursorOverlay
  };
})();
