/* =========================================================================
 * PicBox v2.6.3 · OverlayEditor (js/overlay-editor.js)
 * - Universal 8-Tool Pinch Zoom/Pan + Quick Pinch-In Center Snap Reset
 * - Side Concave Layer Tabs (+ -> L1/+ -> L1/L2, B-Plan Fixed Stack L1->L2)
 * - Cutout Tool (Rect / Polygon + Vertex Add / Freehand Scissors ✂️)
 * - Keep-BG Move & White-Cut Move with High-DPI Non-Destructive Composite
 * ========================================================================= */
window.OverlayEditor = (function () {
  let stageEl = null, canvas = null, ctx = null;
  let baseCanvas = null, filteredCanvas = null, postScratch = null, arrowScratch = null, baseW = 0, baseH = 0, baseHasAlpha = false;

  let drawLayerCanvases = new Map(), liveStrokeCanvas = null, drawView = { zoom: 1, panX: 0, panY: 0 };
  let drawCursor = { visible: false, tipX: 0, tipY: 0, padX: 0, padY: 0, drawing: false, moving: false, pickColor: '' };
  let stagePointers = new Map(), stagePinch = null, activeDrawStroke = null, viewAnimRaf = 0;
  let onDrawColorPickCb = null, onDrawLayerChangeCb = null, onViewChangeCb = null, onToastCb = null, onPencilAutoCb = null, sideLayerBar = null;
  let cutState = null, stabPt = null, brushThrottleTimer = 0, pendingTouch = null, pendingTouchTimer = 0, preDragCursor = null, cropApplied = false;
  let outputMeta = { mmW: 0, mmH: 0, targetW: 0, targetH: 0, dpi: 300 };
  function formatOutputMmLabel() {
    const dpi = Math.max(72, Number(outputMeta.dpi) || 300);
    let mw = Number(outputMeta.mmW) || 0, mh = Number(outputMeta.mmH) || 0;
    if (!(mw > 0 && mh > 0)) {
      const tw = Number(outputMeta.targetW) || baseW || 0, th = Number(outputMeta.targetH) || baseH || 0;
      if (tw > 0 && th > 0) { mw = (tw / dpi) * 25.4; mh = (th / dpi) * 25.4; }
    }
    if (!(mw > 0 && mh > 0)) return '';
    const fmt = (v) => { const r = Math.round(v * 10) / 10; return Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1); };
    return fmt(mw) + '×' + fmt(mh) + 'mm';
  }
  function clearPendingTouch() { if (pendingTouchTimer) { clearTimeout(pendingTouchTimer); pendingTouchTimer = 0; } pendingTouch = null; }
  function flushPendingTouch() { if (!pendingTouch) return false; const fn = pendingTouch.exec; clearPendingTouch(); if (stagePointers.size === 1 && !stagePinch && fn) { fn(); return true; } return false; }
  function getClampedTouchPad() { return { x: (stageW > 52) ? Math.max(22, Math.min(stageW - 22, drawCursor.padX)) : drawCursor.padX, y: (stageH > 58) ? Math.max(22, Math.min(stageH - 30, drawCursor.padY)) : drawCursor.padY }; }
  function getCurMovePad(hand) {
    if (!drawCursor.visible || !window.DrawEngine || !window.DrawEngine.getMovePadPos) return null;
    const em = window.DrawEngine.getCursorEmojiPx ? window.DrawEngine.getCursorEmojiPx(canvasMode.drawSize || 12, canvasMode.drawTool || 'pen') : 20;
    return window.DrawEngine.getMovePadPos(drawCursor.tipX, drawCursor.tipY, hand || 'right', em, stageW, stageH);
  }
  function hasActivePenPtr() { for (const v of stagePointers.values()) if (v && v.type === 'pen') return true; return false; }
  function readPressure(e) { return (e && e.pointerType === 'pen' && typeof e.pressure === 'number' && e.pressure > 0 && Math.abs(e.pressure - 0.5) > 0.005) ? Math.round(Math.max(0.05, Math.min(1, e.pressure)) * 1000) / 1000 : 0; }
  function smoothDrawTip(rawX, rawY, level) {
    if (!level || level <= 0 || !stabPt) { stabPt = { x: rawX, y: rawY }; return stabPt; }
    const dist = Math.hypot(rawX - stabPt.x, rawY - stabPt.y);
    const baseA = level >= 2 ? 0.24 : 0.48;
    const alpha = Math.min(0.92, baseA + Math.min(0.55, dist / 28));
    stabPt = { x: stabPt.x + (rawX - stabPt.x) * alpha, y: stabPt.y + (rawY - stabPt.y) * alpha };
    return stabPt;
  }
  function triggerActivePenAutoOn() {
    if (!canvasMode.pencilMode) {
      canvasMode.pencilMode = true;
      if (onPencilAutoCb) onPencilAutoCb(true);
    }
  }

  let shapePhotoPanId = null, docGuideMode = 0;
  let stageW = 0, stageH = 0, dpr = 1;
  let imgRect = { x: 0, y: 0, w: 100, h: 100 };

  const defFilter = () => (window.ProFilters ? window.ProFilters.defaultConfig() : (window.FilterEngine ? window.FilterEngine.defaultConfig() : { tone: 'none', toneAmt: 75, bwDir: 'all', grain: 0, blur: 0, vignette: 0, decor: 'none', curlCorner: 'br', curlStyle: 'curl', decorAmt: 35 }));
  const defBorder = () => (window.ProEffects ? window.ProEffects.defaultBorder() : { style: 'none', color: '#ffffff', color2: '#f59e0b', width: 12, radius: 0, shadow: 0, stampPos: 'none', stampText: '', stampColor: '#ff7b24' });

  let items = [];
  let frameBorder = defBorder();
  let filterCfg = defFilter();
  let compareOrig = false, selectedId = null, editingId = null, curveEditId = null;
  let canvasMode = { mode: 'normal' };
  let doubleExpImg = null, lastAutoNumTpl = null;
  let blinkTimer = null, blinkPhase = 0;
  const stickerImgCache = new Map();
  window.addEventListener('app:logout', () => { stickerImgCache.clear(); doubleExpImg = null; lastAutoNumTpl = null; stopBlinkTimer(); });

  let undoStack = [], redoStack = [], snapLines = [], lastSnapKey = '', snapEnabled = false;
  let rafId = 0, dirty = false, ready = false, resizeObs = null;
  let onChangeCb = null, onSelectCb = null, onInlineEditCb = null, onShapePhotoCb = null;
  let drag = null, liveResizeBadge = '', dupHold = null, dupHoldRaf = 0, pendingPhotoItem = null, lastTap = { time: 0, id: null };

  const HANDLE_R = 10, HANDLE_HIT = 20, ROT_OFFSET = 22, SNAP_PX = 7;
  const OPEN_SHAPES = new Set(['line', 'arrow', 'dblArrow', 'curveArrow', 'dotArrow', 'tape', 'tapeDot', 'pin', 'clip', 'laceStrip', 'button4', 'button2']);
  const TAIL_SHAPES = new Set(['bubble', 'bubbleOval', 'bubbleRect', 'bubbleShout', 'cloudThought', 'cloudThought2', 'cloudThought3']);
  const ASYM_SHAPES = new Set(['blockArrow', 'triangle', 'heart', 'bubble', 'bubbleOval', 'bubbleRect', 'bubbleShout', 'cloud', 'cloudFluffy', 'cloudThought', 'cloudThought2', 'cloudThought3', 'cloudBurst', 'drop', 'shield', 'patchHeart', 'labelTag', 'pin', 'clip']);
  const NON_TEXT_SHAPES = new Set(['line', 'arrow', 'dblArrow', 'curveArrow', 'dotArrow', 'pin', 'clip']);
  const FILLED_SPECIAL_SHAPES = new Set(['tape', 'tapeDot', 'laceStrip', 'button4', 'button2', 'patchRect', 'patchHeart', 'labelTag']);
  const BENDABLE_ARROWS = new Set(['arrow', 'dblArrow', 'curveArrow', 'dotArrow', 'blockArrow']);
  const THREE_ARROWS = new Set(['arrow', 'dblArrow', 'curveArrow', 'dotArrow']);
  const isBendableArrow = (it) => !!(it && it.kind === 'shape' && BENDABLE_ARROWS.has(it.shape || ''));
  const isStyleableArrow = (it) => !!(it && it.kind === 'shape' && THREE_ARROWS.has(it.shape || ''));

  function stopViewAnim() { if (viewAnimRaf) { cancelAnimationFrame(viewAnimRaf); viewAnimRaf = 0; } }
  function isViewZoomed() { return drawView.zoom > 1.005 || Math.abs(drawView.panX) > 0.5 || Math.abs(drawView.panY) > 0.5; }
  function getViewImgRect() {
    if (!isViewZoomed()) return imgRect;
    const z = drawView.zoom, w = imgRect.w * z, h = imgRect.h * z;
    const cx = imgRect.x + imgRect.w * 0.5 + drawView.panX, cy = imgRect.y + imgRect.h * 0.5 + drawView.panY;
    return { x: cx - w * 0.5, y: cy - h * 0.5, w, h };
  }
  function clampViewPan() {
    if (drawView.zoom <= 1.005) { drawView.zoom = 1; drawView.panX = 0; drawView.panY = 0; return; }
    const maxX = Math.max(40, (imgRect.w * (drawView.zoom - 1)) * 0.65);
    const maxY = Math.max(40, (imgRect.h * (drawView.zoom - 1)) * 0.65);
    drawView.panX = Math.max(-maxX, Math.min(maxX, drawView.panX));
    drawView.panY = Math.max(-maxY, Math.min(maxY, drawView.panY));
  }
  function animateResetView() {
    stopViewAnim();
    const sZ = drawView.zoom, sX = drawView.panX, sY = drawView.panY;
    if (Math.abs(sZ - 1) < 0.01 && Math.abs(sX) < 1 && Math.abs(sY) < 1) { drawView = { zoom: 1, panX: 0, panY: 0 }; syncSideLayerTabs(); requestDraw(); return; }
    const t0 = performance.now(), dur = 180;
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      drawView.zoom = sZ + (1 - sZ) * e;
      drawView.panX = sX * (1 - e);
      drawView.panY = sY * (1 - e);
      syncSideLayerTabs(); requestDraw();
      if (p < 1) viewAnimRaf = requestAnimationFrame(step);
      else { viewAnimRaf = 0; drawView = { zoom: 1, panX: 0, panY: 0 }; syncSideLayerTabs(); requestDraw(); if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState()); }
    };
    viewAnimRaf = requestAnimationFrame(step);
  }
  function screenToViewStage(pt) {
    if (!isViewZoomed()) return pt;
    const vr = getViewImgRect();
    return { x: imgRect.x + ((pt.x - vr.x) / Math.max(1, vr.w)) * imgRect.w, y: imgRect.y + ((pt.y - vr.y) / Math.max(1, vr.h)) * imgRect.h };
  }
  function screenToDrawNorm(pt) {
    const r = getViewImgRect();
    return { x: Math.max(0, Math.min(1, (pt.x - r.x) / Math.max(1, r.w))), y: Math.max(0, Math.min(1, (pt.y - r.y) / Math.max(1, r.h))) };
  }
  function getPreviewDrawDims(src) {
    const isBig = (window.innerWidth || 360) >= 768;
    const maxS = isBig ? 1100 : 900, sc = Math.min(isBig ? 1.4 : 1.25, maxS / Math.max(1, src.width, src.height));
    return { lw: Math.min(maxS, Math.max(32, Math.round(src.width * sc))), lh: Math.min(maxS, Math.max(32, Math.round(src.height * sc))) };
  }

  function getDrawLayers(ensureAtLeastOne) {
    if (!filterCfg) return [];
    const DE = window.DrawEngine;
    if (!Array.isArray(filterCfg.drawLayers) || (!filterCfg.drawLayers.length && Array.isArray(filterCfg.drawOps) && filterCfg.drawOps.length)) {
      filterCfg.drawLayers = DE && DE.cloneLayers ? DE.cloneLayers(filterCfg.drawLayers, filterCfg.drawOps) : [];
      if (filterCfg.drawLayers.length) filterCfg.drawOps = [];
    }
    if (ensureAtLeastOne && !filterCfg.drawLayers.length && DE && DE.createLayer) {
      filterCfg.drawLayers = [DE.createLayer('L1', '레이어 1')];
      filterCfg.activeDrawLayer = 'L1';
    }
    if (filterCfg.drawLayers.length) {
      filterCfg.drawLayers.sort((a, b) => (a.id === 'L1' ? -1 : (b.id === 'L1' ? 1 : 0)));
      if (!filterCfg.drawLayers.some((l) => l && l.id === filterCfg.activeDrawLayer)) filterCfg.activeDrawLayer = filterCfg.drawLayers[0].id;
    } else {
      filterCfg.activeDrawLayer = '';
    }
    return filterCfg.drawLayers;
  }
  function getActiveDrawLayerObj(ensureInit) {
    const list = getDrawLayers(!!ensureInit);
    if (!list.length) return null;
    return list.find((l) => l && l.id === filterCfg.activeDrawLayer) || list[0];
  }
  function ensureDrawCanvases(src, layerId) {
    if (!src) return null;
    const { lw, lh } = getPreviewDrawDims(src);
    if (!liveStrokeCanvas) liveStrokeCanvas = document.createElement('canvas');
    if (liveStrokeCanvas.width !== lw || liveStrokeCanvas.height !== lh) { liveStrokeCanvas.width = lw; liveStrokeCanvas.height = lh; }
    const targetId = layerId || (filterCfg && filterCfg.activeDrawLayer) || 'L1';
    let lc = drawLayerCanvases.get(targetId);
    if (!lc) { lc = document.createElement('canvas'); drawLayerCanvases.set(targetId, lc); }
    if (lc.width !== lw || lc.height !== lh) { lc.width = lw; lc.height = lh; }
    return { lw, lh, lc };
  }
  function clearLiveStrokeCanvas() { if (liveStrokeCanvas) liveStrokeCanvas.getContext('2d').clearRect(0, 0, liveStrokeCanvas.width, liveStrokeCanvas.height); }
  function disposeDrawLayerCanvases() { drawLayerCanvases.forEach((c) => { c.width = 0; c.height = 0; }); drawLayerCanvases.clear(); }
  function rebuildDrawLayer() {
    const src = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas;
    clearLiveStrokeCanvas();
    const list = getDrawLayers(false);
    if (!src || !window.DrawEngine || !list.length) { disposeDrawLayerCanvases(); return; }
    const keepIds = new Set(list.map((l) => l.id));
    drawLayerCanvases.forEach((c, id) => { if (!keepIds.has(id)) { c.width = 0; c.height = 0; drawLayerCanvases.delete(id); } });
    for (let i = 0; i < list.length; i++) {
      const ly = list[i]; if (!ly) continue;
      const info = ensureDrawCanvases(src, ly.id);
      if (info && info.lc) window.DrawEngine.renderOpsToLayer(info.lc, src, ly.ops, { preview: true });
    }
  }
  function getVisibleLayerEntries() {
    const list = getDrawLayers(false), out = [];
    for (let i = 0; i < list.length; i++) {
      const ly = list[i]; if (!ly || ly.visible === false) continue;
      const lc = drawLayerCanvases.get(ly.id);
      if (lc) out.push({ canvas: lc, visible: true, opacity: ly.opacity });
    }
    return out;
  }
  function commitLiveStrokeToLayer(op) {
    if (!op || !liveStrokeCanvas || !window.DrawEngine) return;
    const ly = getActiveDrawLayerObj(true);
    const activeLc = ly ? drawLayerCanvases.get(ly.id) : null;
    if (!activeLc) return;
    const w = activeLc.width, h = activeLc.height;
    const v = op.variant != null ? Number(op.variant) : window.DrawEngine.getDefaultVariant(op.tool);
    const isVec = window.DrawEngine.isVectorLineMode(op.tool, v);
    if (op.tool === 'eraser') {
      if (isVec && op.pts.length >= 2) {
        const pL = op.pts[op.pts.length - 1], pP = op.pts[op.pts.length - 2], dctx = activeLc.getContext('2d');
        dctx.save(); dctx.globalCompositeOperation = 'destination-out'; dctx.strokeStyle = '#000';
        dctx.lineWidth = Math.max(1.2, (Number(op.size) || 0.022) * Math.min(w, h));
        dctx.lineCap = v === 2 ? 'square' : 'round';
        dctx.beginPath(); dctx.moveTo((pP.x + pL.x) * 0.5 * w, (pP.y + pL.y) * 0.5 * h); dctx.lineTo(pL.x * w, pL.y * h); dctx.stroke(); dctx.restore();
      }
      return;
    }
    if (isVec && op.pts.length >= 2) {
      const pL = op.pts[op.pts.length - 1], pP = op.pts[op.pts.length - 2], lctx = liveStrokeCanvas.getContext('2d');
      const baseW = Math.max(1.2, (Number(op.size) || 0.022) * Math.min(w, h));
      const alpha = Math.max(5, Math.min(100, Number(op.opacity != null ? op.opacity : 100))) / 100;
      lctx.save(); lctx.strokeStyle = op.color || '#ef4444'; lctx.globalAlpha = op.tool === 'highlighter' ? 1 : alpha;
      lctx.lineWidth = op.tool === 'highlighter' ? Math.max(3, baseW * (v === 2 ? 1.8 : 1.45)) : baseW;
      lctx.lineCap = (op.tool === 'highlighter' && v === 0) ? 'square' : 'round';
      lctx.beginPath(); lctx.moveTo((pP.x + pL.x) * 0.5 * w, (pP.y + pL.y) * 0.5 * h); lctx.lineTo(pL.x * w, pL.y * h); lctx.stroke(); lctx.restore();
    }
    const dctx = activeLc.getContext('2d');
    dctx.save();
    if (op.tool === 'highlighter') dctx.globalAlpha = window.DrawEngine.getHighlighterAlpha(op);
    dctx.drawImage(liveStrokeCanvas, 0, 0);
    dctx.restore();
    clearLiveStrokeCanvas();
  }
  function drawAllDrawLayersOnCtx(tctx, x, y, w, h) {
    if (compareOrig || !filterCfg) return;
    const list = getDrawLayers(false);
    if (!list.length) return;
    const activeId = filterCfg.activeDrawLayer || list[0].id;
    for (let i = 0; i < list.length; i++) {
      const ly = list[i];
      if (!ly || ly.visible === false) continue;
      const lc = drawLayerCanvases.get(ly.id);
      const alpha = Math.max(0, Math.min(100, Number(ly.opacity != null ? ly.opacity : 100))) / 100;
      tctx.save();
      tctx.globalAlpha = alpha;
      if (lc) tctx.drawImage(lc, x, y, w, h);
      if (ly.id === activeId && activeDrawStroke && activeDrawStroke.tool !== 'eraser' && liveStrokeCanvas) {
        if (activeDrawStroke.tool === 'highlighter' && window.DrawEngine) tctx.globalAlpha = alpha * window.DrawEngine.getHighlighterAlpha(activeDrawStroke);
        tctx.drawImage(liveStrokeCanvas, x, y, w, h);
      }
      tctx.restore();
    }
  }

  /* === 오리기(Cutout) 3종 헬퍼 === */
  function disposeCutSnap() {
    if (cutState && cutState.snapCanvas) { cutState.snapCanvas.width = 0; cutState.snapCanvas.height = 0; cutState.snapCanvas = null; }
  }
  function computePolyCenter(pts) {
    if (!pts || !pts.length) return { cx: 0.5, cy: 0.5, minX: 0.25, maxX: 0.75, minY: 0.25, maxY: 0.75 };
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (let i = 0; i < pts.length; i++) { if (pts[i].x < minX) minX = pts[i].x; if (pts[i].x > maxX) maxX = pts[i].x; if (pts[i].y < minY) minY = pts[i].y; if (pts[i].y > maxY) maxY = pts[i].y; }
    return { cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5, minX, maxX, minY, maxY };
  }
  function pointInPoly(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-7) + xi)) inside = !inside;
    }
    return inside;
  }
  function buildCutoutSnap() {
    const src = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas;
    if (!src) return null;
    const { lw, lh } = getPreviewDrawDims(src);
    const c = document.createElement('canvas'); c.width = lw; c.height = lh;
    const cctx = c.getContext('2d'); cctx.imageSmoothingEnabled = true; cctx.imageSmoothingQuality = 'high';
    cctx.drawImage(src, 0, 0, lw, lh);
    drawAllDrawLayersOnCtx(cctx, 0, 0, lw, lh);
    return c;
  }
  function getVisibleNormBounds() {
    const vr = getViewImgRect();
    if (!(vr.w > 1 && vr.h > 1 && stageW > 1 && stageH > 1)) return { x0: 0, x1: 1, y0: 0, y1: 1, cx: 0.5, cy: 0.5, vw: 1, vh: 1 };
    const x0 = Math.max(0, Math.min(0.92, (0 - vr.x) / vr.w));
    const x1 = Math.max(x0 + 0.08, Math.min(1, (stageW - vr.x) / vr.w));
    const y0 = Math.max(0, Math.min(0.92, (0 - vr.y) / vr.h));
    const y1 = Math.max(y0 + 0.08, Math.min(1, (stageH - vr.y) / vr.h));
    return { x0, x1, y0, y1, cx: (x0 + x1) * 0.5, cy: (y0 + y1) * 0.5, vw: x1 - x0, vh: y1 - y0 };
  }
  function initCutSelection(shapeKind, cutModeStr) {
    disposeCutSnap();
    const sh = shapeKind || 'rect', md = cutModeStr || (canvasMode.cutMode || 'keep');
    const vb = getVisibleNormBounds(), hw = Math.max(0.05, vb.vw * 0.27), hh = Math.max(0.05, vb.vh * 0.27);
    if (sh === 'free') {
      cutState = { shape: 'free', phase: 'freeDraw', pts: [], cx: vb.cx, cy: vb.cy, dx: 0, dy: 0, scale: 1, rot: 0, stamps: [], mode: md, snapCanvas: null };
      initDrawCursorPos();
    } else if (sh === 'poly') {
      const pts = [
        { x: vb.cx, y: Math.max(0.02, vb.cy - hh) },
        { x: Math.min(0.98, vb.cx + hw), y: vb.cy - hh * 0.25 },
        { x: Math.min(0.98, vb.cx + hw * 0.68), y: Math.min(0.98, vb.cy + hh) },
        { x: Math.max(0.02, vb.cx - hw * 0.68), y: Math.min(0.98, vb.cy + hh) },
        { x: Math.max(0.02, vb.cx - hw), y: vb.cy - hh * 0.25 }
      ];
      const b = computePolyCenter(pts);
      cutState = { shape: 'poly', phase: 'edit', pts, cx: b.cx, cy: b.cy, dx: 0, dy: 0, scale: 1, rot: 0, stamps: [], mode: md, snapCanvas: null };
      drawCursor.visible = false;
    } else {
      const x0 = Math.max(0.02, vb.cx - hw), x1 = Math.min(0.98, vb.cx + hw);
      const y0 = Math.max(0.02, vb.cy - hh), y1 = Math.min(0.98, vb.cy + hh);
      const pts = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
      cutState = { shape: 'rect', phase: 'edit', pts, cx: (x0 + x1) * 0.5, cy: (y0 + y1) * 0.5, dx: 0, dy: 0, scale: 1, rot: 0, stamps: [], mode: md, snapCanvas: null };
      drawCursor.visible = false;
    }
    requestDraw();
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
  }
  function enterCutFloating() {
    if (!cutState || cutState.pts.length < 3) return;
    if (cutState.phase !== 'floating') {
      const b = computePolyCenter(cutState.pts);
      cutState.cx = b.cx; cutState.cy = b.cy; cutState.dx = 0; cutState.dy = 0; cutState.scale = 1; cutState.rot = 0;
      if (!Array.isArray(cutState.stamps)) cutState.stamps = [];
      disposeCutSnap(); cutState.snapCanvas = buildCutoutSnap();
      cutState.phase = 'floating'; drawCursor.visible = false;
      if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    }
  }
  function duplicateCutPiece() {
    if (!cutState || cutState.pts.length < 3) return false;
    enterCutFloating();
    cutState.stamps.push({ dx: Math.round(cutState.dx * 10000) / 10000, dy: Math.round(cutState.dy * 10000) / 10000, scale: Math.round((cutState.scale || 1) * 1000) / 1000, rot: Math.round((cutState.rot || 0) * 10) / 10 });
    const vb = getVisibleNormBounds(), step = Math.max(0.02, Math.min(0.055, vb.vw * 0.08));
    cutState.dx = Math.max(-0.9, Math.min(0.9, cutState.dx + step));
    cutState.dy = Math.max(-0.9, Math.min(0.9, cutState.dy + step));
    if (onToastCb) onToastCb('오리기 조각 복사 완료 (' + cutState.stamps.length + '개 찍힘 · ↩️로 취소)');
    requestDraw();
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return true;
  }
  function commitCutout(discardActive) {
    if (!cutState || cutState.pts.length < 3) return false;
    if (cutState.phase !== 'floating') {
      if (discardActive && cutState.mode === 'white') enterCutFloating();
      else if (discardActive) { cancelCutout(); return true; }
      else enterCutFloating();
    }
    const srcBg = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas;
    if (!srcBg || !window.DrawEngine) return false;
    const finalStamps = Array.isArray(cutState.stamps) ? cutState.stamps.slice() : [];
    if (!discardActive) finalStamps.push({ dx: Math.round(cutState.dx * 10000) / 10000, dy: Math.round(cutState.dy * 10000) / 10000, scale: Math.round((cutState.scale || 1) * 1000) / 1000, rot: Math.round((cutState.rot || 0) * 10) / 10 });
    if (!finalStamps.length && cutState.mode !== 'white') { cancelCutout(); return true; }
    compareOrig = false; pushUndo();
    const activeLy = getActiveDrawLayerObj(true);
    if (activeLy.visible === false) activeLy.visible = true;
    const op = {
      type: 'cutout',
      mode: cutState.mode === 'white' ? 'white' : 'keep',
      eraseOnly: finalStamps.length === 0,
      pts: cutState.pts.map((p) => ({ x: Math.round(p.x * 10000) / 10000, y: Math.round(p.y * 10000) / 10000 })),
      cx: Math.round(cutState.cx * 10000) / 10000,
      cy: Math.round(cutState.cy * 10000) / 10000,
      dx: Math.round(cutState.dx * 10000) / 10000,
      dy: Math.round(cutState.dy * 10000) / 10000,
      scale: Math.round((cutState.scale || 1) * 1000) / 1000,
      rot: Math.round((cutState.rot || 0) * 10) / 10,
      stamps: finalStamps
    };
    activeLy.ops.push(op);
    const dims = ensureDrawCanvases(srcBg, activeLy.id);
    if (dims && dims.lc) window.DrawEngine.renderCutoutOp(dims.lc, srcBg, op);
    const keepShape = cutState.shape, keepMode = cutState.mode;
    disposeCutSnap();
    initCutSelection(keepShape, keepMode);
    syncSideLayerTabs(); requestDraw(); notifyChange(true);
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return true;
  }
  function cancelCutout() {
    if (!cutState) return false;
    const sh = cutState.shape, md = cutState.mode;
    disposeCutSnap();
    if (canvasMode.mode === 'draw' && canvasMode.drawTool === 'cut') initCutSelection(sh, md);
    else cutState = null;
    requestDraw();
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return true;
  }
  function setCutMode(mode) {
    canvasMode.cutMode = mode === 'white' ? 'white' : 'keep';
    if (cutState) { cutState.mode = canvasMode.cutMode; requestDraw(); }
  }
  function getCutState() {
    if (!cutState) return null;
    return { shape: cutState.shape, phase: cutState.phase, mode: cutState.mode, count: cutState.pts.length, copies: Array.isArray(cutState.stamps) ? cutState.stamps.length : 0 };
  }
  function getCutTransformedStagePts(cs, stOverride) {
    const st = stOverride || cs;
    const scx = imgRect.x + cs.cx * imgRect.w, scy = imgRect.y + cs.cy * imgRect.h;
    const dcx = imgRect.x + (cs.cx + (st.dx || 0)) * imgRect.w, dcy = imgRect.y + (cs.cy + (st.dy || 0)) * imgRect.h;
    const rad = ((Number(st.rot) || 0) * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad), sc = st.scale || 1;
    return cs.pts.map((p) => {
      const lx = (imgRect.x + p.x * imgRect.w - scx) * sc;
      const ly = (imgRect.y + p.y * imgRect.h - scy) * sc;
      return { x: dcx + lx * cos - ly * sin, y: dcy + lx * sin + ly * cos };
    });
  }
  function getCutHandleLayout(cs) {
    if (!cs || cs.pts.length < 3 || cs.phase === 'freeDraw') return null;
    const tPts = cs.phase === 'floating' ? getCutTransformedStagePts(cs) : cs.pts.map((p) => ({ x: imgRect.x + p.x * imgRect.w, y: imgRect.y + p.y * imgRect.h }));
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < tPts.length; i++) { if (tPts[i].x < minX) minX = tPts[i].x; if (tPts[i].x > maxX) maxX = tPts[i].x; if (tPts[i].y < minY) minY = tPts[i].y; if (tPts[i].y > maxY) maxY = tPts[i].y; }
    const z = Math.max(1, drawView.zoom || 1), invZ = 1 / z;
    const bw = Math.max(10, maxX - minX), bh = Math.max(10, maxY - minY);
    const scaleT = Math.max(0, Math.min(1, (Math.min(bw, bh) * 0.5 - 8) / 36));
    const scrR = 5 + scaleT * (HANDLE_R - 5);
    const hR = scrR * invZ, pad = (scrR + 5) * invZ;
    const vb = getVisibleNormBounds();
    const visL = Math.max(imgRect.x + pad, imgRect.x + vb.x0 * imgRect.w + pad);
    const visR = Math.min(imgRect.x + imgRect.w - pad, imgRect.x + vb.x1 * imgRect.w - pad);
    const visT = Math.max(imgRect.y + pad, imgRect.y + vb.y0 * imgRect.h + pad);
    const visB = Math.min(imgRect.y + imgRect.h - pad, imgRect.y + vb.y1 * imgRect.h - pad);
    const cL = Math.max(visL, Math.min(visR, minX));
    const cR = Math.max(visL, Math.min(visR, maxX));
    const cT = Math.max(visT, Math.min(visB, minY));
    const cB = Math.max(visT, Math.min(visB, maxY));
    const rotGap = Math.max(12, Math.min(20, scrR * 1.9)) * invZ;
    const rotY = Math.max(visT, cT - rotGap);
    const midX = (cL + cR) * 0.5;
    return { tPts, minX, maxX, minY, maxY, cL, cR, cT, cB, hR, invZ, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5, confirm: { x: cL, y: cT }, del: { x: cR, y: cT }, copy: { x: cL, y: cB }, resize: { x: cR, y: cB }, rotate: { x: midX, y: rotY }, topMid: { x: midX, y: cT } };
  }
  function drawCutHandles(lay) {
    const hr = lay.hR, iz = lay.invZ, bdW = Math.max(0.85, (hr / (HANDLE_R * iz)) * 1.55) * iz, arm = hr * 0.36;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.88)'; ctx.lineWidth = 1.4 * iz; ctx.setLineDash([2.8 * iz, 2.2 * iz]);
    ctx.strokeRect(lay.minX, lay.minY, Math.max(2, lay.maxX - lay.minX), Math.max(2, lay.maxY - lay.minY));
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 0.95 * iz;
    ctx.strokeRect(lay.minX, lay.minY, Math.max(2, lay.maxX - lay.minX), Math.max(2, lay.maxY - lay.minY));
    ctx.setLineDash([]);
    if (lay.topMid.y - lay.rotate.y > 2 * iz) { ctx.beginPath(); ctx.moveTo(lay.topMid.x, lay.topMid.y); ctx.lineTo(lay.rotate.x, lay.rotate.y); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.15 * iz; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(lay.rotate.x, lay.rotate.y, Math.max(3.5 * iz, hr * 0.88), 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#0284c7'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.beginPath(); ctx.arc(lay.rotate.x, lay.rotate.y, hr * 0.24, 0, Math.PI * 2); ctx.fillStyle = '#0284c7'; ctx.fill();
    ctx.beginPath(); ctx.arc(lay.confirm.x, lay.confirm.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#059669'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 ' + (hr * 1.18).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✓', lay.confirm.x, lay.confirm.y + hr * 0.05);
    ctx.beginPath(); ctx.arc(lay.del.x, lay.del.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#ef4444'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(0.8 * iz, hr * 0.17); ctx.beginPath(); ctx.moveTo(lay.del.x - arm, lay.del.y - arm); ctx.lineTo(lay.del.x + arm, lay.del.y + arm); ctx.moveTo(lay.del.x + arm, lay.del.y - arm); ctx.lineTo(lay.del.x - arm, lay.del.y + arm); ctx.stroke();
    ctx.beginPath(); ctx.arc(lay.copy.x, lay.copy.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#6366f1'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 ' + (hr * 1.12).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('C', lay.copy.x, lay.copy.y + hr * 0.05);
    ctx.beginPath(); ctx.arc(lay.resize.x, lay.resize.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#0ea5e9'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(0.8 * iz, hr * 0.16); ctx.beginPath(); ctx.moveTo(lay.resize.x - arm, lay.resize.y - arm); ctx.lineTo(lay.resize.x + arm, lay.resize.y + arm); ctx.moveTo(lay.resize.x + arm * 0.12, lay.resize.y + arm); ctx.lineTo(lay.resize.x + arm, lay.resize.y + arm); ctx.lineTo(lay.resize.x + arm, lay.resize.y + arm * 0.12); ctx.stroke();
    ctx.restore();
  }
  function drawCutoutOverlay() {
    if (!cutState || canvasMode.mode !== 'draw' || canvasMode.drawTool !== 'cut') return;
    const cs = cutState, iz = 1 / Math.max(1, drawView.zoom || 1);
    if (cs.phase === 'floating' && cs.snapCanvas && cs.pts.length >= 3) {
      ctx.save();
      if (cs.mode === 'white') {
        ctx.beginPath();
        cs.pts.forEach((p, i) => { const sx = imgRect.x + p.x * imgRect.w, sy = imgRect.y + p.y * imgRect.h; if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
        ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill();
      }
      const drawStampPiece = (st) => {
        const rad = ((Number(st.rot) || 0) * Math.PI) / 180, sc = st.scale || 1;
        ctx.save();
        ctx.translate(imgRect.x + (cs.cx + (st.dx || 0)) * imgRect.w, imgRect.y + (cs.cy + (st.dy || 0)) * imgRect.h);
        if (rad) ctx.rotate(rad);
        ctx.scale(sc, sc);
        ctx.translate(-(imgRect.x + cs.cx * imgRect.w), -(imgRect.y + cs.cy * imgRect.h));
        ctx.beginPath();
        cs.pts.forEach((p, i) => { const sx = imgRect.x + p.x * imgRect.w, sy = imgRect.y + p.y * imgRect.h; if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
        ctx.closePath(); ctx.clip();
        ctx.drawImage(cs.snapCanvas, imgRect.x, imgRect.y, imgRect.w, imgRect.h);
        ctx.restore();
      };
      if (Array.isArray(cs.stamps)) cs.stamps.forEach(drawStampPiece);
      drawStampPiece(cs);
      const lay = getCutHandleLayout(cs);
      if (lay) {
        ctx.beginPath();
        lay.tPts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 1.8 * iz; ctx.setLineDash([4 * iz, 3 * iz]); ctx.stroke();
        ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = 1.1 * iz; ctx.lineDashOffset = 3 * iz; ctx.stroke(); ctx.setLineDash([]);
        drawCutHandles(lay);
      }
      ctx.restore();
      return;
    }
    if (cs.pts.length >= 2) {
      ctx.save();
      ctx.beginPath();
      cs.pts.forEach((p, i) => { const sx = imgRect.x + p.x * imgRect.w, sy = imgRect.y + p.y * imgRect.h; if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
      if (cs.phase === 'edit') ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.0 * iz; ctx.setLineDash([4.5 * iz, 3.5 * iz]); ctx.stroke();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.2 * iz; ctx.lineDashOffset = 3.5 * iz; ctx.stroke(); ctx.setLineDash([]);
      if (cs.phase === 'freeDraw' && cs.pts.length >= 3) {
        const sx0 = imgRect.x + cs.pts[0].x * imgRect.w, sy0 = imgRect.y + cs.pts[0].y * imgRect.h;
        ctx.beginPath(); ctx.arc(sx0, sy0, 6 * iz, 0, Math.PI * 2); ctx.fillStyle = '#fef08a'; ctx.fill(); ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.4 * iz; ctx.stroke();
      }
      if (cs.phase === 'edit') {
        const lay = getCutHandleLayout(cs);
        if (lay) drawCutHandles(lay);
        if (cs.shape === 'poly') {
          cs.pts.forEach((p) => {
            const sx = imgRect.x + p.x * imgRect.w, sy = imgRect.y + p.y * imgRect.h;
            ctx.beginPath(); ctx.arc(sx, sy, 5.5 * iz, 0, Math.PI * 2); ctx.fillStyle = '#0ea5e9'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5 * iz; ctx.stroke();
          });
          if (cs.pts.length < 16) {
            for (let i = 0; i < cs.pts.length; i++) {
              const a = cs.pts[i], b = cs.pts[(i + 1) % cs.pts.length];
              const mx = imgRect.x + (a.x + b.x) * 0.5 * imgRect.w, my = imgRect.y + (a.y + b.y) * 0.5 * imgRect.h;
              ctx.beginPath(); ctx.arc(mx, my, 4.2 * iz, 0, Math.PI * 2); ctx.fillStyle = 'rgba(15,23,42,0.82)'; ctx.fill(); ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.1 * iz; ctx.stroke();
              ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.1 * iz; ctx.beginPath(); ctx.moveTo(mx - 2 * iz, my); ctx.lineTo(mx + 2 * iz, my); ctx.moveTo(mx, my - 2 * iz); ctx.lineTo(mx, my + 2 * iz); ctx.stroke();
            }
          }
        }
      }
      ctx.restore();
    }
  }

  function makeMagnetSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ov-mag-svg');
    const add = (tag, attrs) => { const n = document.createElementNS(ns, tag); Object.keys(attrs).forEach((k) => n.setAttribute(k, String(attrs[k]))); s.appendChild(n); };
    add('path', { d: 'M7 4v8a5 5 0 0 0 10 0V4', fill: 'none', stroke: '#ef4444', 'stroke-width': 3.4, 'stroke-linecap': 'butt' });
    add('rect', { x: 5.3, y: 3.2, width: 3.4, height: 3.2, rx: 0.6, fill: '#f1f5f9' });
    add('rect', { x: 15.3, y: 3.2, width: 3.4, height: 3.2, rx: 0.6, fill: '#f1f5f9' });
    return s;
  }
  function syncSideLayerTabs() {
    if (!sideLayerBar) return;
    const show = !!(ready && baseCanvas && !compareOrig && stageW > 40 && stageH > 40);
    sideLayerBar.classList.toggle('hidden', !show);
    if (!show) return;
    const isDraw = canvasMode.mode === 'draw';
    const vr = getViewImgRect();
    const clL = Math.max(0, vr.x), clR = Math.min(stageW, vr.x + vr.w);
    const clT = Math.max(0, vr.y), clB = Math.min(stageH, vr.y + vr.h);
    const spaces = [
      { dir: 'right',  val: stageW - (vr.x + vr.w) },
      { dir: 'bottom', val: stageH - (vr.y + vr.h) },
      { dir: 'left',   val: vr.x },
      { dir: 'top',    val: vr.y }
    ];
    spaces.sort((a, b) => b.val - a.val);
    const pick = spaces[0].dir;
    sideLayerBar.dataset.dir = pick;
    if (pick === 'right') {
      sideLayerBar.style.left = Math.max(15, Math.min(stageW - 15, Math.round(vr.x + vr.w))) + 'px';
      sideLayerBar.style.top = Math.round((clT + clB) * 0.5) + 'px';
    } else if (pick === 'left') {
      sideLayerBar.style.left = Math.max(15, Math.min(stageW - 15, Math.round(vr.x))) + 'px';
      sideLayerBar.style.top = Math.round((clT + clB) * 0.5) + 'px';
    } else if (pick === 'bottom') {
      sideLayerBar.style.left = Math.round((clL + clR) * 0.5) + 'px';
      sideLayerBar.style.top = Math.max(15, Math.min(stageH - 15, Math.round(vr.y + vr.h))) + 'px';
    } else {
      sideLayerBar.style.left = Math.round((clL + clR) * 0.5) + 'px';
      sideLayerBar.style.top = Math.max(15, Math.min(stageH - 15, Math.round(vr.y))) + 'px';
    }
    sideLayerBar.textContent = '';
    const bMag = document.createElement('button');
    bMag.type = 'button';
    bMag.className = 'ov-slay-btn is-magnet' + (snapEnabled ? ' active' : '');
    bMag.title = snapEnabled ? '자석 정렬 ON' : '자석 정렬 OFF';
    bMag.setAttribute('aria-pressed', snapEnabled ? 'true' : 'false');
    bMag.appendChild(makeMagnetSvg());
    bMag.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    bMag.addEventListener('click', (ev) => {
      ev.stopPropagation();
      snapEnabled = !snapEnabled;
      if (!snapEnabled) { snapLines = []; lastSnapKey = ''; }
      syncSideLayerTabs(); requestDraw();
      if (onToastCb) onToastCb(snapEnabled ? '자석 ON' : '자석 OFF');
    });
    sideLayerBar.appendChild(bMag);
    const bGuide = document.createElement('button');
    bGuide.type = 'button';
    bGuide.className = 'ov-slay-btn is-guide' + (isDraw ? ' has-sep-after' : '') + (docGuideMode > 0 ? ' active' : '');
    bGuide.title = ['안내선 OFF', '가로 줄', '격자 줄', 'HWP 여백+줄'][docGuideMode] || '안내선';
    bGuide.setAttribute('aria-pressed', docGuideMode > 0 ? 'true' : 'false');
    const gns = 'http://www.w3.org/2000/svg', gs = document.createElementNS(gns, 'svg');
    gs.setAttribute('viewBox', '0 0 24 24'); gs.setAttribute('class', 'ov-guide-svg'); gs.setAttribute('aria-hidden', 'true');
    const gPath = docGuideMode === 2 ? 'M4 9h16M4 15h16M9 4v16M15 4v16' : (docGuideMode === 3 ? 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5' : 'M4 7h16M4 12h16M4 17h16');
    const gp = document.createElementNS(gns, 'path');
    gp.setAttribute('d', gPath); gp.setAttribute('fill', 'none'); gp.setAttribute('stroke', 'currentColor'); gp.setAttribute('stroke-width', '2'); gp.setAttribute('stroke-linecap', 'round');
    gs.appendChild(gp); bGuide.appendChild(gs);
    bGuide.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    bGuide.addEventListener('click', (ev) => {
      ev.stopPropagation();
      docGuideMode = (docGuideMode + 1) % 4;
      syncSideLayerTabs(); requestDraw();
      if (onToastCb) onToastCb(['안내선 OFF', '가로 줄', '격자 줄', 'HWP 여백+줄'][docGuideMode]);
    });
    sideLayerBar.appendChild(bGuide);
    if (isDraw) {
      const list = getDrawLayers(false);
      const activeId = filterCfg.activeDrawLayer || '';
      const maxLy = window.DrawEngine ? window.DrawEngine.MAX_LAYERS : 2;
      list.forEach((ly) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ov-slay-btn' + (ly.id === activeId ? ' active' : '') + (ly.visible === false ? ' muted' : '');
        btn.textContent = ly.id;
        btn.title = ly.name + (ly.visible === false ? ' (안보기)' : ' 작업 선택');
        btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        btn.addEventListener('click', (ev) => { ev.stopPropagation(); setActiveDrawLayer(ly.id); });
        sideLayerBar.appendChild(btn);
      });
      if (list.length < maxLy) {
        const bAdd = document.createElement('button');
        bAdd.type = 'button';
        bAdd.className = 'ov-slay-btn is-add';
        bAdd.textContent = '+';
        bAdd.title = list.length === 0 ? '레이어 1 추가' : '레이어 2 추가';
        bAdd.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        bAdd.addEventListener('click', (ev) => { ev.stopPropagation(); addDrawLayer(); });
        sideLayerBar.appendChild(bAdd);
      }
    }
  }
  function initDrawCursorPos() {
    if (!window.DrawEngine || !(stageW > 0 && stageH > 0)) return;
    const tipX = imgRect.x + imgRect.w * 0.5, tipY = imgRect.y + imgRect.h * 0.5;
    const pad = window.DrawEngine.tipToPad(tipX, tipY, canvasMode.drawHand || 'right', true, !!canvasMode.pencilMode);
    drawCursor.visible = true; drawCursor.drawing = false; drawCursor.moving = false;
    drawCursor.tipX = tipX; drawCursor.tipY = tipY; drawCursor.padX = pad.x; drawCursor.padY = pad.y;
  }
  function setDrawZoom(z) {
    stopViewAnim();
    const nz = Math.max(1, Math.min(7.0, Number(z) || 1));
    if (nz <= 1.01) { animateResetView(); return 1; }
    drawView.zoom = nz; clampViewPan(); syncSideLayerTabs(); requestDraw(); return drawView.zoom;
  }
  function getDrawLayerState() {
    const list = getDrawLayers(false);
    return {
      layers: list.map((l) => ({ id: l.id, name: l.id === 'L2' ? '레이어 2' : '레이어 1', visible: l.visible !== false, opacity: l.opacity, count: Array.isArray(l.ops) ? l.ops.length : 0 })),
      activeId: filterCfg.activeDrawLayer || '',
      maxLayers: window.DrawEngine ? window.DrawEngine.MAX_LAYERS : 2,
      cut: getCutState()
    };
  }
  function addDrawLayer() {
    if (!baseCanvas || !window.DrawEngine) return null;
    const list = getDrawLayers(false);
    if (list.length >= window.DrawEngine.MAX_LAYERS) return null;
    compareOrig = false; pushUndo();
    const newId = list.some((l) => l.id === 'L1') ? 'L2' : 'L1';
    const nl = window.DrawEngine.createLayer(newId, newId === 'L2' ? '레이어 2' : '레이어 1');
    filterCfg.drawLayers.push(nl);
    filterCfg.drawLayers.sort((a, b) => (a.id === 'L1' ? -1 : (b.id === 'L1' ? 1 : 0)));
    filterCfg.activeDrawLayer = nl.id;
    rebuildDrawLayer(); syncSideLayerTabs(); requestDraw(); notifyChange(true);
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return nl.id;
  }
  function setActiveDrawLayer(id) {
    const list = getDrawLayers(false);
    const target = list.find((l) => l && l.id === id); if (!target) return false;
    filterCfg.activeDrawLayer = target.id;
    if (target.visible === false) target.visible = true;
    syncSideLayerTabs(); requestDraw();
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return true;
  }
  function toggleDrawLayerVisible(id) {
    const list = getDrawLayers(false);
    const target = list.find((l) => l && l.id === id); if (!target) return false;
    compareOrig = false; pushUndo();
    target.visible = (target.visible === false);
    syncSideLayerTabs(); requestDraw(); notifyChange(true);
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return target.visible;
  }
  function setDrawLayerOpacity(id, val, recordUndo) {
    const list = getDrawLayers(false);
    const target = list.find((l) => l && l.id === id); if (!target) return false;
    compareOrig = false; if (recordUndo) pushUndo();
    target.opacity = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    requestDraw(); notifyChange(true);
    return true;
  }
  function swapDrawLayers() { return false; }
  function deleteDrawLayer(id) {
    const list = getDrawLayers(false);
    const idx = list.findIndex((l) => l && l.id === id); if (idx < 0) return false;
    compareOrig = false; pushUndo();
    filterCfg.drawLayers.splice(idx, 1);
    filterCfg.activeDrawLayer = filterCfg.drawLayers[0] ? filterCfg.drawLayers[0].id : '';
    rebuildDrawLayer(); syncSideLayerTabs(); requestDraw(); notifyChange(true);
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return true;
  }
  function clearDrawOnly(targetId) {
    const list = getDrawLayers(false);
    const ly = targetId ? list.find((l) => l && l.id === targetId) : getActiveDrawLayerObj(false);
    if (!ly || !Array.isArray(ly.ops) || !ly.ops.length) return false;
    compareOrig = false; pushUndo();
    ly.ops = [];
    rebuildDrawLayer(); syncSideLayerTabs(); requestDraw(); notifyChange(true);
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return ly.name || ly.id;
  }

  function stopBlinkTimer() { if (blinkTimer) { clearInterval(blinkTimer); blinkTimer = null; } }
  function syncBlinkTimer() {
    const need = !!(ready && !compareOrig && frameBorder && frameBorder.style === 'neonGlow' && frameBorder.ngBlink);
    if (need && !blinkTimer) blinkTimer = setInterval(() => { blinkPhase = (blinkPhase + 0.55) % (Math.PI * 2); requestDraw(); }, 110);
    else if (!need && blinkTimer) stopBlinkTimer();
  }

  function getArrowCurveGeom(it, box) {
    const hw = box.w * 0.5;
    const bx = (it.bendX != null) ? Number(it.bendX) : (it.shape === 'curveArrow' ? -0.04 : 0);
    const by = (it.bendY != null) ? Number(it.bendY) : (it.shape === 'curveArrow' ? -0.28 : 0);
    const mx = Math.max(-hw * 0.84, Math.min(hw * 0.84, bx * box.w));
    const my = Math.max(-box.w * 1.15, Math.min(box.w * 1.15, by * box.w));
    const p0x = -hw, p0y = 0, p2x = hw, p2y = 0;
    return { p0x, p0y, p2x, p2y, mx, my, c1x: p0x + (mx - p0x) * 0.45, c1y: my, c2x: p2x - (p2x - mx) * 0.45, c2y: my };
  }
  function evalArrowSplineAt(g, u) {
    if (u <= 0.5) {
      const t = u * 2, m = 1 - t;
      return { x: m * m * g.p0x + 2 * m * t * g.c1x + t * t * g.mx, y: m * m * g.p0y + 2 * m * t * g.c1y + t * t * g.my, dx: 2 * m * (g.c1x - g.p0x) + 2 * t * (g.mx - g.c1x), dy: 2 * m * (g.c1y - g.p0y) + 2 * t * (g.my - g.c1y) };
    }
    const t = (u - 0.5) * 2, m = 1 - t;
    return { x: m * m * g.mx + 2 * m * t * g.c2x + t * t * g.p2x, y: m * m * g.my + 2 * m * t * g.c2y + t * t * g.p2y, dx: 2 * m * (g.c2x - g.mx) + 2 * t * (g.p2x - g.c2x), dy: 2 * m * (g.c2y - g.my) + 2 * t * (g.p2y - g.c2y) };
  }
  function drawArrowHead(c, ex, ey, ang, head, headStyle) {
    c.save(); c.translate(ex, ey); c.rotate(ang); c.beginPath(); c.moveTo(0, 0);
    if (headStyle === 'tri') { c.lineTo(-head, -head * 0.577); c.lineTo(-head, head * 0.577); }
    else { c.lineTo(-head, -head * 0.56); c.lineTo(-head * 0.72, 0); c.lineTo(-head, head * 0.56); }
    c.closePath(); c.fill(); c.restore();
  }
  function drawArrowCore(c, it, box, col, lw) {
    const sh = it.shape || 'arrow', g = getArrowCurveGeom(it, box);
    const hs = Math.max(0.30, Math.min(2.2, Number(it.arrowHeadScale) || 0.8));
    const headStyle = sh === 'dotArrow' ? 'tri' : (it.arrowHeadStyle === 'tri' ? 'tri' : 'swallow');
    const trimK = headStyle === 'tri' ? 0.88 : 0.64;
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
    if (sh === 'dotArrow') {
      const head = Math.max(lw * 1.45, Math.max(lw * 1.9, Math.min(box.w * 0.34, Math.min(box.w, box.h) * 0.52)) * hs);
      const angEnd = (Math.abs(g.p2x - g.c2x) < 0.01 && Math.abs(g.p2y - g.c2y) < 0.01) ? 0 : Math.atan2(g.p2y - g.c2y, g.p2x - g.c2x);
      const angFwd = (Math.abs(g.my) < 1.5) ? 0 : Math.atan2(g.c1y - g.p0y, g.c1x - g.p0x);
      const trimE = Math.min(head * trimK, Math.hypot(g.p2x - g.mx, g.p2y - g.my) * 0.85);
      const tStyle = it.dotTailStyle || 'dot';
      const isFlat = Math.abs(g.my) < 1.5;
      const arcL = isFlat ? Math.max(8, g.p2x - g.p0x) : Math.max(8, Math.hypot(g.mx - g.p0x, g.my - g.p0y) + Math.hypot(g.p2x - g.mx, g.p2y - g.my));
      const uEnd = Math.max(0.15, Math.min(0.98, 1 - trimE / arcL));
      let uStart = 0;
      if (tStyle === 'trailRect' || tStyle === 'trailDot') {
        const gap = Math.max(1.8, lw * 0.56);
        const lens = tStyle === 'trailRect' ? [Math.max(2.0, lw * 0.82), Math.max(3.2, lw * 1.38), Math.max(4.6, lw * 2.05)] : [Math.max(2.0, lw * 0.72), Math.max(2.8, lw * 0.96), Math.max(3.6, lw * 1.24)];
        const need = lens[0] + gap + lens[1] + gap + lens[2] + gap;
        const k = need > (arcL * uEnd * 0.52) ? (arcL * uEnd * 0.52) / need : 1;
        let pos = 0;
        for (let ti = 0; ti < 3; ti++) {
          const segL = lens[ti] * k, midD = pos + segL * 0.5, u = Math.max(0, Math.min(uEnd - 0.04, midD / arcL));
          const sp = isFlat ? { x: g.p0x + midD, y: 0, dx: 1, dy: 0 } : evalArrowSplineAt(g, u);
          const ang = isFlat ? 0 : Math.atan2(sp.dy, sp.dx);
          c.save(); c.translate(sp.x, sp.y); c.rotate(ang);
          if (tStyle === 'trailRect') c.fillRect(-segL * 0.5, -lw * 0.5, segL, lw);
          else { c.beginPath(); c.arc(0, 0, segL * 0.5, 0, Math.PI * 2); c.fill(); }
          c.restore();
          pos += segL + gap * k;
        }
        uStart = Math.max(0, Math.min(uEnd - 0.06, pos / arcL));
      } else if (tStyle === 'square') {
        const side = Math.max(lw * 2.0, head * 0.42);
        c.save(); c.translate(g.p0x, g.p0y); c.rotate(angFwd); c.fillRect(-side * 0.5, -side * 0.5, side, side); c.restore();
      } else {
        const dr = Math.max(lw * 1.08, head * 0.23);
        c.beginPath(); c.arc(g.p0x, g.p0y, dr, 0, Math.PI * 2); c.fill();
      }
      c.save();
      c.lineCap = (tStyle === 'trailRect') ? 'butt' : 'round';
      c.beginPath();
      if (isFlat) { c.moveTo(g.p0x + uStart * arcL, 0); c.lineTo(g.p2x - trimE, 0); }
      else {
        const steps = 20;
        for (let si = 0; si <= steps; si++) {
          const u = uStart + (uEnd - uStart) * (si / steps), sp = evalArrowSplineAt(g, u);
          if (si === 0) c.moveTo(sp.x, sp.y); else c.lineTo(sp.x, sp.y);
        }
      }
      c.stroke(); c.restore();
      drawArrowHead(c, g.p2x, g.p2y, angEnd, head, 'tri');
    } else if (sh === 'arrow' || sh === 'curveArrow') {
      const head = Math.max(lw * 1.45, Math.max(lw * 1.9, Math.min(box.w * 0.34, Math.min(box.w, box.h) * 0.52)) * hs);
      const angEnd = (Math.abs(g.p2x - g.c2x) < 0.01 && Math.abs(g.p2y - g.c2y) < 0.01) ? 0 : Math.atan2(g.p2y - g.c2y, g.p2x - g.c2x);
      const trimE = Math.min(head * trimK, Math.hypot(g.p2x - g.mx, g.p2y - g.my) * 0.85);
      c.beginPath();
      if (Math.abs(g.my) < 1.5) { c.moveTo(g.p0x, 0); c.lineTo(g.p2x - trimE, 0); }
      else { c.moveTo(g.p0x, g.p0y); c.quadraticCurveTo(g.c1x, g.c1y, g.mx, g.my); c.quadraticCurveTo(g.c2x, g.c2y, g.p2x - Math.cos(angEnd) * trimE, g.p2y - Math.sin(angEnd) * trimE); }
      c.stroke(); drawArrowHead(c, g.p2x, g.p2y, angEnd, head, headStyle);
    } else {
      const head = Math.max(lw * 1.45, Math.max(lw * 1.85, Math.min(box.w * 0.28, Math.min(box.w, box.h) * 0.5)) * hs);
      const angEnd = (Math.abs(g.p2x - g.c2x) < 0.01 && Math.abs(g.p2y - g.c2y) < 0.01) ? 0 : Math.atan2(g.p2y - g.c2y, g.p2x - g.c2x);
      const angStart = (Math.abs(g.p0x - g.c1x) < 0.01 && Math.abs(g.p0y - g.c1y) < 0.01) ? Math.PI : Math.atan2(g.p0y - g.c1y, g.p0x - g.c1x);
      const trimS = Math.min(head * trimK, Math.hypot(g.mx - g.p0x, g.my - g.p0y) * 0.85), trimE = Math.min(head * trimK, Math.hypot(g.p2x - g.mx, g.p2y - g.my) * 0.85);
      c.beginPath();
      if (Math.abs(g.my) < 1.5) { c.moveTo(g.p0x + trimS, 0); c.lineTo(g.p2x - trimE, 0); }
      else { c.moveTo(g.p0x - Math.cos(angStart) * trimS, g.p0y - Math.sin(angStart) * trimS); c.quadraticCurveTo(g.c1x, g.c1y, g.mx, g.my); c.quadraticCurveTo(g.c2x, g.c2y, g.p2x - Math.cos(angEnd) * trimE, g.p2y - Math.sin(angEnd) * trimE); }
      c.stroke(); drawArrowHead(c, g.p2x, g.p2y, angEnd, head, headStyle); drawArrowHead(c, g.p0x, g.p0y, angStart, head, headStyle);
    }
  }
  function drawArrowNoOverlap(c, it, box, col, lw, alpha) {
    if (alpha >= 0.995) { drawArrowCore(c, it, box, col, lw); return; }
    const g = getArrowCurveGeom(it, box), hs = Math.max(0.6, Math.min(2.2, Number(it.arrowHeadScale) || 1));
    const headMax = Math.max(lw * 3.4, Math.min(box.w * 0.36, Math.min(box.w, box.h) * 0.56)) * hs;
    const padW = Math.min(2048, Math.max(32, Math.ceil(box.w + headMax * 3 + lw * 4)));
    const padH = Math.min(2048, Math.max(32, Math.ceil(Math.max(box.h, Math.abs(g.my) * 2.4) + headMax * 3 + lw * 4)));
    if (!arrowScratch) arrowScratch = document.createElement('canvas');
    if (arrowScratch.width !== padW || arrowScratch.height !== padH) { arrowScratch.width = padW; arrowScratch.height = padH; }
    const sctx = arrowScratch.getContext('2d'); sctx.clearRect(0, 0, padW, padH);
    sctx.save(); sctx.globalAlpha = 1; sctx.translate(padW * 0.5, padH * 0.5); drawArrowCore(sctx, it, box, col, lw); sctx.restore();
    c.drawImage(arrowScratch, -padW * 0.5, -padH * 0.5, padW, padH);
  }
  function drawFilledShapeImage(c, fillImg, box, it) {
    const nw = fillImg.naturalWidth, nh = fillImg.naturalHeight; if (!(nw > 0 && nh > 0)) return;
    const baseS = Math.max(box.w / nw, box.h / nh), zm = Math.max(0.2, Math.min(3.5, Number(it.fillImgZoom) || 1));
    const dw = nw * baseS * zm, dh = nh * baseS * zm;
    const ox = Math.max(-1.4, Math.min(1.4, Number(it.fillImgOffX) || 0)), oy = Math.max(-1.4, Math.min(1.4, Number(it.fillImgOffY) || 0));
    if (it.fill) { c.fillStyle = it.color || '#ffffff'; c.fillRect(-box.w * 0.5, -box.h * 0.5, box.w, box.h); }
    c.drawImage(fillImg, -dw * 0.5 + ox * box.w, -dh * 0.5 + oy * box.h, dw, dh);
  }
  function buildBentBlockArrowPath(c, box, g) {
    const hh = box.h * 0.5, steps = 16, sEnd = 0.72, shaftH = Math.min(hh * 0.42, box.w * 0.12), headH = Math.min(hh * 0.92, shaftH * 2.25);
    const evalN = (u) => { const p = evalArrowSplineAt(g, u), L = Math.max(0.001, Math.hypot(p.dx, p.dy)); return { x: p.x, y: p.y, nx: -p.dy / L, ny: p.dx / L }; };
    const top = [], bot = [];
    for (let i = 0; i <= steps; i++) { const u = (i / steps) * sEnd, q = evalN(u); top.push([q.x + q.nx * shaftH, q.y + q.ny * shaftH]); bot.push([q.x - q.nx * shaftH, q.y - q.ny * shaftH]); }
    const qE = evalN(sEnd);
    c.beginPath(); c.moveTo(top[0][0], top[0][1]); for (let i = 1; i < top.length; i++) c.lineTo(top[i][0], top[i][1]);
    c.lineTo(qE.x + qE.nx * headH, qE.y + qE.ny * headH); c.lineTo(g.p2x, g.p2y); c.lineTo(qE.x - qE.nx * headH, qE.y - qE.ny * headH);
    for (let i = bot.length - 1; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]); c.closePath();
  }

  const isClosedShape = (it) => !!(it && it.kind === 'shape' && !OPEN_SHAPES.has(it.shape || 'rect'));
  const isTextableShape = (it) => !!(it && it.kind === 'shape' && !NON_TEXT_SHAPES.has(it.shape || 'rect'));
  const isAsymShape = (it) => !!(it && it.kind === 'shape' && ASYM_SHAPES.has(it.shape || 'rect'));
  const cloneRuns = (runs) => (Array.isArray(runs) ? runs.map((r) => Object.assign({}, r)) : []);
  const cloneItems = (list) => (list || []).map((it) => { const c = Object.assign({}, it); if (it.runs) c.runs = cloneRuns(it.runs); if (it.innerRuns) c.innerRuns = cloneRuns(it.innerRuns); if (Array.isArray(it.curvePts)) c.curvePts = it.curvePts.map((cp) => ({ u: Number(cp.u) || 0.5, dy: Number(cp.dy) || 0 })); return c; });
  const cloneBorder = (b) => Object.assign(defBorder(), b || {});
  const cloneFilter = (f) => {
    const base = window.ProFilters ? window.ProFilters.cloneConfig(f) : Object.assign(defFilter(), f || {});
    if (f) {
      if (f.curlStyle !== undefined) base.curlStyle = f.curlStyle;
      if (f.curlMode !== undefined) base.curlMode = f.curlMode;
      if (f.curlAngle !== undefined) base.curlAngle = Number(f.curlAngle) || 0;
      if (f.curlLift !== undefined) base.curlLift = Number(f.curlLift);
    }
    if (!base.curlStyle) base.curlStyle = 'curl';
    return base;
  };
  const snapshotState = () => ({ items: cloneItems(items), border: cloneBorder(frameBorder), filter: cloneFilter(filterCfg) });

  function pushUndo() { undoStack.push(snapshotState()); if (undoStack.length > 25) undoStack.shift(); redoStack = []; }
  function isLightColor(hex) { const m = String(hex || '').replace('#', ''); if (m.length !== 6) return false; return (parseInt(m.slice(0, 2), 16) * 0.299 + parseInt(m.slice(2, 4), 16) * 0.587 + parseInt(m.slice(4, 6), 16) * 0.114) > 168; }
  function hexToRgbSimple(hex) { const m = String(hex || '').replace('#', '').trim(); if (m.length === 3) return [parseInt(m[0] + m[0], 16), parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16)]; if (m.length !== 6) return null; return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)]; }

  function drawRoundRectPath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    c.beginPath(); c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }

  function hasAnyFilterOrGeo(cfg) {
    if (!cfg) return false;
    if (window.ProFilters && window.ProFilters.hasActive(cfg)) return true;
    if (window.ProEffects && (window.ProEffects.hasGeoActive(cfg.geo) || window.ProEffects.hasFxActive(cfg))) return true;
    if (window.FilterEngine && window.FilterEngine.hasActive(cfg)) return true;
    if (window.DrawEngine && window.DrawEngine.hasLayersActive(cfg.drawLayers, cfg.drawOps)) return true;
    return false;
  }

  function rebuildFilteredCache() {
    if (filteredCanvas) { filteredCanvas.width = 0; filteredCanvas.height = 0; filteredCanvas = null; }
    if (!baseCanvas || !(baseW > 0 && baseH > 0)) return;
    if (!hasAnyFilterOrGeo(filterCfg)) { computeImgRect(); return; }
    const geoForPrev = (canvasMode && canvasMode.mode === 'crop' && !cropApplied && filterCfg.geo) ? Object.assign({}, filterCfg.geo, { cropRect: { x: 0, y: 0, w: 1, h: 1 } }) : filterCfg.geo;
    let work = null;
    if (window.ProEffects && window.ProEffects.hasGeoActive(geoForPrev)) work = window.ProEffects.applyGeometry(baseCanvas, geoForPrev, false);
    else { work = document.createElement('canvas'); work.width = baseW; work.height = baseH; work.getContext('2d').drawImage(baseCanvas, 0, 0, baseW, baseH); }
    if (window.ProFilters) window.ProFilters.applyAll(work, filterCfg);
    if (window.ProEffects) window.ProEffects.applyEffects(work, filterCfg, false, doubleExpImg);
    filteredCanvas = work; fitStageToImage(); computeImgRect(); syncSideLayerTabs();
  }

  function normalizeRuns(runs, fallbackText, fb) {
    const f = fb || {};
    if (Array.isArray(runs) && runs.length) return runs.map((r) => ({ text: String(r.text != null ? r.text : ''), fontFamily: r.fontFamily || f.fontFamily || "'Noto Sans KR', sans-serif", color: r.color || f.color || '#ffffff', bold: r.bold !== undefined ? !!r.bold : (f.bold !== undefined ? !!f.bold : false), sizeRatio: Number(r.sizeRatio) || f.fontRatio || 0.10, underline: r.underline || f.underline || 'none', ulColor: r.ulColor || f.ulColor || '', align: r.align || f.align || '' }));
    return [{ text: String(fallbackText != null ? fallbackText : ''), fontFamily: f.fontFamily || "'Noto Sans KR', sans-serif", color: f.color || '#ffffff', bold: f.bold !== undefined ? !!f.bold : false, sizeRatio: f.fontRatio || 0.10, underline: f.underline || 'none', ulColor: f.ulColor || '', align: f.align || '' }];
  }
  function splitRunsToLines(runs) {
    const lines = [[]];
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i], parts = String(r.text || '').split('\n');
      for (let p = 0; p < parts.length; p++) { if (p > 0) lines.push([]); if (parts[p].length > 0) lines[lines.length - 1].push(Object.assign({}, r, { text: parts[p] })); }
    }
    return lines;
  }
  function wrapRichParagraph(c, segs, fpxList, maxTextW, paraAlign) {
    if (!(maxTextW > 0)) {
      const out = []; let lw = 0;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i], fpx = fpxList[i];
        c.save(); c.font = `${s.bold ? '700' : '400'} ${fpx}px ${s.fontFamily || "'Noto Sans KR', sans-serif"}, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'`;
        const w = c.measureText(s.text).width; c.restore();
        out.push(Object.assign({}, s, { fpx, w })); lw += w;
      }
      return [{ segs: out, lineW: lw, align: paraAlign }];
    }
    const lines = []; let curSegs = [], curW = 0;
    const sameStyle = (a, b) => a && b && a.fontFamily === b.fontFamily && a.color === b.color && !!a.bold === !!b.bold && (a.underline || 'none') === (b.underline || 'none') && (a.ulColor || '') === (b.ulColor || '') && Math.abs((a.fpx || 0) - (b.fpx || 0)) < 0.05;
    const pushTok = (s, fpx, text, tw) => {
      if (!text) return;
      const last = curSegs[curSegs.length - 1];
      if (last && sameStyle(last, Object.assign({}, s, { fpx }))) { last.text += text; last.w += tw; }
      else curSegs.push(Object.assign({}, s, { text, fpx, w: tw }));
      curW += tw;
    };
    const flush = () => {
      while (curSegs.length && /^\s+$/.test(curSegs[curSegs.length - 1].text)) { curW -= curSegs.pop().w; }
      lines.push({ segs: curSegs, lineW: Math.max(0, curW), align: paraAlign });
      curSegs = []; curW = 0;
    };
    for (let si = 0; si < segs.length; si++) {
      const s = segs[si], fpx = fpxList[si];
      c.save(); c.font = `${s.bold ? '700' : '400'} ${fpx}px ${s.fontFamily || "'Noto Sans KR', sans-serif"}, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'`;
      const toks = String(s.text || '').match(/(\s+|[A-Za-z0-9_.,!?:;'"()\-]+|[\s\S])/g) || [];
      for (let ti = 0; ti < toks.length; ti++) {
        const tk = toks[ti], tw = c.measureText(tk).width;
        if (/^\s+$/.test(tk)) {
          if (curSegs.length === 0) continue;
          if (curW + tw > maxTextW) { flush(); continue; }
          pushTok(s, fpx, tk, tw);
          continue;
        }
        if (curW + tw <= maxTextW || (curSegs.length === 0 && tw <= maxTextW)) {
          pushTok(s, fpx, tk, tw);
        } else if (tw <= maxTextW) {
          flush();
          pushTok(s, fpx, tk, tw);
        } else {
          for (let ci = 0; ci < tk.length; ci++) {
            const ch = tk.charAt(ci), cw = c.measureText(ch).width;
            if (curW + cw > maxTextW && curSegs.length > 0) flush();
            pushTok(s, fpx, ch, cw);
          }
        }
      }
      c.restore();
    }
    if (curSegs.length || !lines.length) flush();
    return lines;
  }
  function measureRichLines(c, runs, refMin, scaleMult, lineHeightMult, maxTextW, alignMode) {
    const mult = scaleMult || 1, lh = Math.max(0.55, Math.min(2.4, Number(lineHeightMult) || 1.3));
    const measured = [];
    let maxW = 0, totalH = 0, maxFontPx = 3;
    const defFpx = Math.max(3, (runs[0] ? runs[0].sizeRatio : 0.10) * refMin * mult);
    if (alignMode === 'vertical') {
      for (let ri = 0; ri < runs.length; ri++) {
        const r = runs[ri]; if (!r || !r.text) continue;
        const clean = String(r.text).replace(/\r?\n+/g, '');
        if (!clean) continue;
        const fpx = Math.max(3, (r.sizeRatio || 0.10) * refMin * mult);
        if (fpx > maxFontPx) maxFontPx = fpx;
        const chars = Array.from(clean);
        c.save(); c.font = `${r.bold ? '700' : '400'} ${fpx}px ${r.fontFamily || "'Noto Sans KR', sans-serif"}, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'`;
        for (let ci = 0; ci < chars.length; ci++) {
          const ch = chars[ci], cw = Math.max(fpx * 0.42, c.measureText(ch).width);
          const lineH = fpx * lh;
          if (cw > maxW) maxW = cw;
          totalH += lineH;
          measured.push({ segs: [Object.assign({}, r, { text: ch, fpx, w: cw, align: 'center' })], lineW: cw, lineH, lineMaxF: fpx, align: 'center' });
        }
        c.restore();
      }
      if (!measured.length) { measured.push({ segs: [], lineW: 0, lineH: defFpx * lh, lineMaxF: defFpx, align: 'center' }); totalH = defFpx * lh; }
      return { lines: measured, maxW, totalH, maxFontPx };
    }
    const rawLines = splitRunsToLines(runs);
    for (let li = 0; li < rawLines.length; li++) {
      const segs = rawLines[li];
      const fpxList = segs.map((s) => Math.max(3, (s.sizeRatio || 0.10) * refMin * mult));
      const paraAl = ((segs.find((s) => s.align) || {}).align) || '';
      const wrapped = segs.length ? wrapRichParagraph(c, segs, fpxList, maxTextW || 0, paraAl) : [{ segs: [], lineW: 0, align: paraAl }];
      for (let wi = 0; wi < wrapped.length; wi++) {
        const wl = wrapped[wi];
        let lineMaxF = defFpx;
        for (let si = 0; si < wl.segs.length; si++) {
          const f = wl.segs[si].fpx || defFpx;
          if (f > lineMaxF) lineMaxF = f;
          if (f > maxFontPx) maxFontPx = f;
        }
        if (wl.segs.length && lineMaxF > maxFontPx) maxFontPx = lineMaxF;
        const lineH = lineMaxF * lh;
        if (wl.lineW > maxW) maxW = wl.lineW;
        totalH += lineH;
        measured.push({ segs: wl.segs, lineW: wl.lineW, lineH, lineMaxF, align: wl.align });
      }
    }
    return { lines: measured, maxW, totalH, maxFontPx };
  }
  function drawRichLines(c, m, bgStyle, fallbackColor, align, shadowOn, customBgColor, customBgAlpha, strokePad, shadowAmt, strokeOnFlag) {
    const stMul = (strokePad != null ? Math.max(0, Math.min(300, Number(strokePad))) : 100) / 100;
    const shMul = (shadowAmt != null ? Math.max(0, Math.min(300, Number(shadowAmt))) : 100) / 100;
    const doStroke = (strokeOnFlag !== undefined ? !!strokeOnFlag : (bgStyle === 'stroke')) && stMul > 0.01;
    const doShadow = (strokeOnFlag !== undefined ? !!shadowOn : (shadowOn || bgStyle === 'none')) && shMul > 0.01;
    let curY = -m.totalH * 0.5;
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (let li = 0; li < m.lines.length; li++) {
      const ln = m.lines[li], ly = curY + ln.lineH * 0.5, lnAl = ln.align || align || 'center';
      let curX = lnAl === 'left' ? -m.maxW * 0.5 : (lnAl === 'right' ? (m.maxW * 0.5 - ln.lineW) : -ln.lineW * 0.5);
      for (let si = 0; si < ln.segs.length; si++) {
        const seg = ln.segs[si], col = seg.color || fallbackColor || '#ffffff', light = isLightColor(col);
        c.save(); c.font = `${seg.bold ? '700' : '400'} ${seg.fpx}px ${seg.fontFamily || "'Noto Sans KR', sans-serif"}, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'`;
        if (doShadow) { c.shadowColor = light ? 'rgba(0,0,0,0.64)' : 'rgba(255,255,255,0.70)'; c.shadowBlur = Math.max(0.8, seg.fpx * (shadowOn ? 0.18 : 0.11) * shMul); c.shadowOffsetY = Math.max(0.4, seg.fpx * (shadowOn ? 0.08 : 0.04) * shMul); }
        const emRe = /(?:[\u2600-\u27BF\u2B50\u2B55\u231A-\u23FA\u25AA-\u25FE\u2934-\u2935\u3030\u303D\u3297\u3299]|[\uD83C-\uDBFF][\uDC00-\uDFFF])(?:\uFE0F|\u200D(?:[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF])\uFE0F?)*/g;
        if (doStroke) {
          let stCol = light ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)';
          if (customBgColor) { const rgb = hexToRgbSimple(customBgColor); if (rgb) stCol = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${customBgAlpha != null ? customBgAlpha : 0.9})`; }
          c.strokeStyle = stCol; c.lineWidth = Math.max(0.4, seg.fpx * 0.14 * stMul);
          if (emRe.test(seg.text)) {
            emRe.lastIndex = 0; let tx = curX, pos = 0, mm;
            while ((mm = emRe.exec(seg.text)) !== null) {
              if (mm.index > pos) { const pt = seg.text.slice(pos, mm.index); c.strokeText(pt, tx, ly); c.fillStyle = col; c.fillText(pt, tx, ly); tx += c.measureText(pt).width; }
              c.fillStyle = col; c.fillText(mm[0], tx, ly); tx += c.measureText(mm[0]).width; pos = mm.index + mm[0].length;
            }
            if (pos < seg.text.length) { const rest = seg.text.slice(pos); c.strokeText(rest, tx, ly); c.fillStyle = col; c.fillText(rest, tx, ly); }
          } else { c.strokeText(seg.text, curX, ly); c.fillStyle = col; c.fillText(seg.text, curX, ly); }
        } else { c.fillStyle = col; c.fillText(seg.text, curX, ly); }
        if (seg.underline && seg.underline !== 'none' && seg.w > 1) {
          const ulW = Math.max(0.45, seg.fpx * 0.058);
          const safeMaxY = ly + Math.min(ln.lineH * 0.44, seg.fpx * 0.51);
          c.shadowBlur = 0; c.shadowOffsetY = 0; c.strokeStyle = seg.ulColor || col; c.lineWidth = ulW; c.lineCap = 'butt';
          if (seg.underline === 'dashed') c.setLineDash([Math.max(1.4, seg.fpx * 0.22), Math.max(1.0, seg.fpx * 0.15)]); else c.setLineDash([]);
          if (seg.underline === 'double') {
            const gap = Math.max(0.85, Math.min(ulW * 1.9, seg.fpx * 0.12));
            const ulY2 = Math.min(safeMaxY, ly + seg.fpx * 0.48);
            const ulY1 = Math.max(ly + seg.fpx * 0.26, ulY2 - gap);
            c.beginPath(); c.moveTo(curX, ulY1); c.lineTo(curX + seg.w, ulY1); c.moveTo(curX, ulY2); c.lineTo(curX + seg.w, ulY2); c.stroke();
          } else {
            const ulY = Math.min(safeMaxY, ly + seg.fpx * 0.46);
            c.beginPath(); c.moveTo(curX, ulY); c.lineTo(curX + seg.w, ulY); c.stroke();
          }
          c.setLineDash([]);
        }
        c.restore(); curX += seg.w;
      }
      curY += ln.lineH;
    }
  }
  function measureItemBoxPx(c, it, refW, refH) {
    const refMin = Math.min(refW, refH);
    if (it.kind === 'text') {
      const runs = normalizeRuns(it.runs, it.text || '텍스트', it);
      const isBoxBg = (it.bgStyle === 'rectBg' || it.bgStyle === 'roundBg' || it.bgStyle === 'pill');
      const bgScale = isBoxBg ? Math.max(0.3, Math.min(2.4, (Number(it.bgPad) || 100) / 100)) : 1;
      const wrapRatio = (it.maxWidthRatio != null && Number(it.maxWidthRatio) > 0) ? Math.max(0.08, Math.min(0.94, Number(it.maxWidthRatio))) : 0.88;
      const estF = Math.max(3, (it.fontRatio || 0.10) * refMin);
      const estPadX = ((it.bgStyle === 'pill') ? estF * 1.12 : (isBoxBg ? estF * 0.88 : estF * 0.36)) * bgScale;
      const maxTextW = Math.max(16, refW * wrapRatio - estPadX);
      const m = measureRichLines(c, runs, refMin, 1, it.lineHeight || 1.3, it.align === 'vertical' ? 0 : maxTextW, it.align);
      const hasUl = runs.some((r) => r && r.underline && r.underline !== 'none');
      const padX = ((it.bgStyle === 'pill') ? m.maxFontPx * 1.12 : (isBoxBg ? m.maxFontPx * 0.88 : m.maxFontPx * 0.36)) * bgScale;
      const padY = ((isBoxBg ? m.maxFontPx * 0.54 : m.maxFontPx * 0.28) + (hasUl ? m.maxFontPx * 0.18 : 0)) * bgScale;
      const curLh = Math.max(0.55, Math.min(2.4, Number(it.lineHeight) || 1.3));
      const extraTightY = curLh < 1.0 ? m.maxFontPx * (1.0 - curLh) : 0;
      return { w: Math.max(12, m.maxW + padX), h: Math.max(10, m.totalH + padY + extraTightY), rich: m, bgScale, padX, padY, maxTextW, wrapRatio };
    }
    if (it.kind === 'emoji') { const sz = Math.max(22, (it.sizeRatio || 0.22) * refMin); return { w: sz, h: sz }; }
    return { w: Math.max(20, (it.w || 0.28) * refW), h: Math.max(18, (it.h || 0.22) * refH) };
  }
  function drawRegularPolygon(c, sides, rx, ry, startAngle) {
    c.beginPath();
    for (let i = 0; i < sides; i++) { const a = startAngle + (i * Math.PI * 2) / sides; if (i === 0) c.moveTo(Math.cos(a) * rx, Math.sin(a) * ry); else c.lineTo(Math.cos(a) * rx, Math.sin(a) * ry); }
    c.closePath();
  }
  function buildBubblePath(c, sh, hw, hh, dir) {
    const d = dir || 'bottom', w = hw * 2, h = hh * 2;
    const tL = (d === 'left') ? w * 0.20 : 0, tR = (d === 'right') ? w * 0.20 : 0, tT = (d === 'top') ? h * 0.22 : 0, tB = (d === 'bottom') ? h * 0.22 : 0;
    const x1 = -hw + tL, x2 = hw - tR, y1 = -hh + tT, y2 = hh - tB, bw = Math.max(8, x2 - x1), bh = Math.max(8, y2 - y1), bCx = (x1 + x2) * 0.5, bCy = (y1 + y2) * 0.5;
    if (sh === 'bubbleOval') {
      const rx = bw * 0.5, ry = bh * 0.5, tailAng = d === 'bottom' ? Math.PI * 0.62 : (d === 'top' ? -Math.PI * 0.38 : (d === 'left' ? Math.PI * 0.88 : Math.PI * 0.12));
      const a1 = tailAng - 0.18, a2 = tailAng + 0.18, tx = d === 'left' ? -hw : (d === 'right' ? hw : bCx + Math.cos(tailAng) * rx * 1.15), ty = d === 'top' ? -hh : (d === 'bottom' ? hh : bCy + Math.sin(tailAng) * ry * 1.15);
      c.beginPath(); for (let i = 0; i <= 40; i++) { const ang = a2 + (i / 40) * (Math.PI * 2 - (a2 - a1)), px = bCx + Math.cos(ang) * rx, py = bCy + Math.sin(ang) * ry; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); } c.lineTo(tx, ty); c.closePath();
      return { cx: bCx, cy: bCy, bw, bh };
    }
    if (sh === 'bubbleShout') {
      const rx = bw * 0.5, ry = bh * 0.5, spikes = 14, targetAng = d === 'bottom' ? Math.PI * 0.5 : (d === 'top' ? -Math.PI * 0.5 : (d === 'left' ? Math.PI : 0));
      let bestK = 0, bestDiff = 99; for (let k = 0; k < spikes * 2; k += 2) { const a = -Math.PI * 0.5 + (k * Math.PI) / spikes, diff = Math.abs(Math.atan2(Math.sin(a - targetAng), Math.cos(a - targetAng))); if (diff < bestDiff) { bestDiff = diff; bestK = k; } }
      c.beginPath(); for (let k = 0; k < spikes * 2; k++) { const a = -Math.PI * 0.5 + (k * Math.PI) / spikes, mult = (k === bestK) ? 1.32 : (k % 2 === 0 ? 1.0 : 0.72), px = bCx + Math.cos(a) * rx * mult, py = bCy + Math.sin(a) * ry * mult; if (k === 0) c.moveTo(px, py); else c.lineTo(px, py); } c.closePath();
      return { cx: bCx, cy: bCy, bw: bw * 0.72, bh: bh * 0.72 };
    }
    const r = (sh === 'bubbleRect') ? 0 : Math.min(bw, bh) * 0.22;
    c.beginPath(); c.moveTo(x1 + r, y1);
    if (d === 'top') { const m = x1 + bw * 0.34; c.lineTo(m, y1); c.lineTo(m - bw * 0.08, -hh); c.lineTo(m + bw * 0.16, y1); }
    c.lineTo(x2 - r, y1); if (r) c.quadraticCurveTo(x2, y1, x2, y1 + r);
    if (d === 'right') { const m = y1 + bh * 0.42; c.lineTo(x2, m); c.lineTo(hw, m + bh * 0.08); c.lineTo(x2, m + bh * 0.22); }
    c.lineTo(x2, y2 - r); if (r) c.quadraticCurveTo(x2, y2, x2 - r, y2);
    if (d === 'bottom') { const m = x1 + bw * 0.30; c.lineTo(m + bw * 0.16, y2); c.lineTo(m - bw * 0.06, hh); c.lineTo(m, y2); }
    c.lineTo(x1 + r, y2); if (r) c.quadraticCurveTo(x1, y2, x1, y2 - r);
    if (d === 'left') { const m = y1 + bh * 0.42; c.lineTo(x1, m + bh * 0.22); c.lineTo(-hw, m + bh * 0.08); c.lineTo(x1, m); }
    c.lineTo(x1, y1 + r); if (r) c.quadraticCurveTo(x1, y1, x1 + r, y1); c.closePath();
    return { cx: bCx, cy: bCy, bw, bh };
  }
  function buildClosedShapePath(c, sh, box, tailDir) {
    const hw = box.w * 0.5, hh = box.h * 0.5;
    let textBox = { cx: 0, cy: 0, bw: box.w, bh: box.h };
    if (sh === 'rect' || sh === 'patchRect') { c.beginPath(); c.rect(-hw, -hh, box.w, box.h); }
    else if (sh === 'roundRect') { drawRoundRectPath(c, -hw, -hh, box.w, box.h, Math.min(box.w, box.h) * 0.22); }
    else if (sh === 'circle') { c.beginPath(); c.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2); }
    else if (sh === 'triangle') { c.beginPath(); c.moveTo(0, -hh); c.lineTo(hw, hh); c.lineTo(-hw, hh); c.closePath(); textBox.cy = hh * 0.22; }
    else if (sh === 'diamond') { c.beginPath(); c.moveTo(0, -hh); c.lineTo(hw, 0); c.lineTo(0, hh); c.lineTo(-hw, 0); c.closePath(); }
    else if (sh === 'pentagon') { drawRegularPolygon(c, 5, hw, hh, -Math.PI * 0.5); }
    else if (sh === 'hexagon') { drawRegularPolygon(c, 6, hw, hh, -Math.PI * 0.5); }
    else if (sh === 'star') { c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI * 0.5 + (k * Math.PI) / 5, r = (k % 2 === 0) ? 1 : 0.42; if (k === 0) c.moveTo(Math.cos(a) * hw * r, Math.sin(a) * hh * r); else c.lineTo(Math.cos(a) * hw * r, Math.sin(a) * hh * r); } c.closePath(); }
    else if (sh === 'heart' || sh === 'patchHeart') { c.beginPath(); c.moveTo(0, hh * 0.92); c.bezierCurveTo(-hw * 1.15, hh * 0.25, -hw * 1.05, -hh * 0.95, 0, -hh * 0.28); c.bezierCurveTo(hw * 1.05, -hh * 0.95, hw * 1.15, hh * 0.25, 0, hh * 0.92); c.closePath(); }
    else if (sh === 'blockArrow') { const shY = hh * 0.44, headX = hw * 0.16; c.beginPath(); c.moveTo(-hw, -shY); c.lineTo(headX, -shY); c.lineTo(headX, -hh); c.lineTo(hw, 0); c.lineTo(headX, hh); c.lineTo(headX, shY); c.lineTo(-hw, shY); c.closePath(); }
    else if (sh === 'bubble' || sh === 'bubbleOval' || sh === 'bubbleRect' || sh === 'bubbleShout') { textBox = buildBubblePath(c, sh, hw, hh, tailDir); }
    else if (sh === 'cloud') { c.beginPath(); c.moveTo(-hw * 0.65, hh * 0.65); c.bezierCurveTo(-hw * 1.08, hh * 0.65, -hw * 1.08, -hh * 0.12, -hw * 0.58, -hh * 0.22); c.bezierCurveTo(-hw * 0.56, -hh * 0.95, hw * 0.18, -hh * 1.02, hw * 0.36, -hh * 0.36); c.bezierCurveTo(hw * 1.02, -hh * 0.42, hw * 1.12, hh * 0.65, hw * 0.58, hh * 0.65); c.closePath(); }
    else if (sh === 'cloudFluffy') { c.beginPath(); c.moveTo(-hw * 0.55, hh * 0.62); c.bezierCurveTo(-hw * 1.05, hh * 0.62, -hw * 1.05, -hh * 0.05, -hw * 0.68, -hh * 0.18); c.bezierCurveTo(-hw * 0.72, -hh * 0.82, -hw * 0.18, -hh * 0.96, 0, -hh * 0.62); c.bezierCurveTo(hw * 0.18, -hh * 0.96, hw * 0.72, -hh * 0.82, hw * 0.68, -hh * 0.18); c.bezierCurveTo(hw * 1.05, -hh * 0.05, hw * 1.05, hh * 0.62, hw * 0.55, hh * 0.62); c.bezierCurveTo(hw * 0.30, hh * 0.88, -hw * 0.30, hh * 0.88, -hw * 0.55, hh * 0.62); c.closePath(); }
    else if (sh === 'cloudThought') {
      const d = tailDir || 'bottom', offX = d === 'left' ? hw * 0.14 : (d === 'right' ? -hw * 0.14 : 0), offY = d === 'top' ? hh * 0.16 : (d === 'bottom' ? -hh * 0.16 : 0);
      c.beginPath(); c.moveTo(offX - hw * 0.46, offY + hh * 0.46); c.bezierCurveTo(offX - hw * 0.88, offY + hh * 0.44, offX - hw * 0.85, offY - hh * 0.12, offX - hw * 0.50, offY - hh * 0.18); c.bezierCurveTo(offX - hw * 0.48, offY - hh * 0.74, offX + hw * 0.15, offY - hh * 0.78, offX + hw * 0.30, offY - hh * 0.26); c.bezierCurveTo(offX + hw * 0.85, offY - hh * 0.28, offX + hw * 0.90, offY + hh * 0.46, offX + hw * 0.46, offY + hh * 0.46); c.closePath();
      textBox = { cx: offX, cy: offY, bw: box.w * 0.72, bh: box.h * 0.64 };
    }
    else if (sh === 'cloudBurst') { c.beginPath(); for (let i = 0; i < 12; i++) { const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2, am = (a0 + a1) * 0.5; const x0 = Math.cos(a0) * hw * 0.78, y0 = Math.sin(a0) * hh * 0.78, x1 = Math.cos(a1) * hw * 0.78, y1 = Math.sin(a1) * hh * 0.78; if (i === 0) c.moveTo(x0, y0); c.quadraticCurveTo(Math.cos(am) * hw * 1.12, Math.sin(am) * hh * 1.12, x1, y1); } c.closePath(); }
    else if (sh === 'ribbon') { const n = Math.min(hw * 0.28, hh * 0.85); c.beginPath(); c.moveTo(-hw, -hh); c.lineTo(hw, -hh); c.lineTo(hw - n, 0); c.lineTo(hw, hh); c.lineTo(-hw, hh); c.lineTo(-hw + n, 0); c.closePath(); }
    else if (sh === 'cross') { const ax = hw * 0.34, ay = hh * 0.34; c.beginPath(); c.moveTo(-ax, -hh); c.lineTo(ax, -hh); c.lineTo(ax, -ay); c.lineTo(hw, -ay); c.lineTo(hw, ay); c.lineTo(ax, ay); c.lineTo(ax, hh); c.lineTo(-ax, hh); c.lineTo(-ax, ay); c.lineTo(-hw, ay); c.lineTo(-hw, -ay); c.lineTo(-ax, -ay); c.closePath(); }
    else if (sh === 'labelTag') { c.beginPath(); c.moveTo(-hw + hw * 0.25, -hh); c.lineTo(hw, -hh); c.lineTo(hw, hh); c.lineTo(-hw + hw * 0.25, hh); c.lineTo(-hw, 0); c.closePath(); textBox = { cx: hw * 0.14, cy: 0, bw: box.w * 0.72, bh: box.h * 0.78 }; }
    else if (sh === 'drop') { c.beginPath(); c.moveTo(0, -hh); c.bezierCurveTo(hw * 0.42, -hh * 0.25, hw, hh * 0.12, hw * 0.88, hh * 0.48); c.bezierCurveTo(hw * 0.74, hh * 0.92, hw * 0.34, hh, 0, hh); c.bezierCurveTo(-hw * 0.34, hh, -hw * 0.74, hh * 0.92, -hw * 0.88, hh * 0.48); c.bezierCurveTo(-hw, hh * 0.12, -hw * 0.42, -hh * 0.25, 0, -hh); c.closePath(); textBox = { cx: 0, cy: hh * 0.24, bw: box.w * 0.66, bh: box.h * 0.56 }; }
    else if (sh === 'cloudThought2') { const d = tailDir || 'bottom', ox = d === 'left' ? hw * 0.16 : (d === 'right' ? -hw * 0.16 : 0), oy = d === 'top' ? hh * 0.18 : (d === 'bottom' ? -hh * 0.18 : 0); c.beginPath(); c.ellipse(ox, oy, hw * 0.84, hh * 0.66, 0, 0, Math.PI * 2); textBox = { cx: ox, cy: oy, bw: box.w * 0.68, bh: box.h * 0.56 }; }
    else if (sh === 'cloudThought3') { const d = tailDir || 'bottom', ox = d === 'left' ? hw * 0.14 : (d === 'right' ? -hw * 0.14 : 0), oy = d === 'top' ? hh * 0.18 : (d === 'bottom' ? -hh * 0.18 : 0); c.beginPath(); c.moveTo(ox - hw * 0.48, oy + hh * 0.42); c.bezierCurveTo(ox - hw * 0.94, oy + hh * 0.42, ox - hw * 0.94, oy - hh * 0.12, ox - hw * 0.56, oy - hh * 0.20); c.bezierCurveTo(ox - hw * 0.52, oy - hh * 0.72, ox - hw * 0.08, oy - hh * 0.78, ox + hw * 0.04, oy - hh * 0.48); c.bezierCurveTo(ox + hw * 0.22, oy - hh * 0.80, ox + hw * 0.68, oy - hh * 0.68, ox + hw * 0.62, oy - hh * 0.18); c.bezierCurveTo(ox + hw * 0.94, oy - hh * 0.08, ox + hw * 0.94, oy + hh * 0.42, ox + hw * 0.48, oy + hh * 0.42); c.closePath(); textBox = { cx: ox, cy: oy, bw: box.w * 0.70, bh: box.h * 0.58 }; }
    else if (sh === 'star6') { c.beginPath(); for (let k = 0; k < 12; k++) { const a = -Math.PI * 0.5 + (k * Math.PI) / 6, r = (k % 2 === 0) ? 1 : 0.54; if (k === 0) c.moveTo(Math.cos(a) * hw * r, Math.sin(a) * hh * r); else c.lineTo(Math.cos(a) * hw * r, Math.sin(a) * hh * r); } c.closePath(); textBox = { cx: 0, cy: 0, bw: box.w * 0.62, bh: box.h * 0.62 }; }
    else if (sh === 'capsule') { drawRoundRectPath(c, -hw, -hh, box.w, box.h, Math.min(hw, hh)); }
    else if (sh === 'shield') { c.beginPath(); c.moveTo(0, -hh); c.lineTo(hw * 0.92, -hh * 0.68); c.lineTo(hw * 0.92, hh * 0.02); c.bezierCurveTo(hw * 0.92, hh * 0.56, hw * 0.42, hh * 0.84, 0, hh); c.bezierCurveTo(-hw * 0.42, hh * 0.84, -hw * 0.92, hh * 0.56, -hw * 0.92, hh * 0.02); c.lineTo(-hw * 0.92, -hh * 0.68); c.closePath(); textBox = { cx: 0, cy: -hh * 0.06, bw: box.w * 0.68, bh: box.h * 0.68 }; }
    return textBox;
  }
  function drawSpecialVectorShape(c, sh, box, col, lw) {
    const hw = box.w * 0.5, hh = box.h * 0.5;
    if (sh === 'tape' || sh === 'tapeDot') {
      c.save(); c.globalAlpha *= 0.82;
      c.beginPath(); c.moveTo(-hw, -hh * 0.58); c.lineTo(hw, -hh * 0.58);
      for (let i = 0; i < 6; i++) c.lineTo(hw - (i % 2 ? 4 : 0), -hh * 0.58 + (i / 5) * hh * 1.16);
      c.lineTo(-hw, hh * 0.58);
      for (let i = 5; i >= 0; i--) c.lineTo(-hw + (i % 2 ? 4 : 0), -hh * 0.58 + (i / 5) * hh * 1.16);
      c.closePath(); c.fillStyle = col; c.fill();
      if (sh === 'tapeDot') { c.clip(); c.fillStyle = 'rgba(255,255,255,0.55)'; const step = Math.max(6, hh * 0.55); for (let x = -hw; x <= hw; x += step) for (let y = -hh * 0.5; y <= hh * 0.5; y += step) { c.beginPath(); c.arc(x, y, step * 0.2, 0, Math.PI * 2); c.fill(); } }
      c.restore(); return true;
    }
    if (sh === 'pin') {
      const r = Math.min(hw, hh) * 0.42; c.save();
      c.strokeStyle = '#64748b'; c.lineWidth = Math.max(2, lw); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, hh * 0.9); c.stroke();
      c.beginPath(); c.arc(0, -hh * 0.15, r, 0, Math.PI * 2); c.fillStyle = col; c.fill();
      c.beginPath(); c.arc(-r * 0.3, -hh * 0.15 - r * 0.3, r * 0.28, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.65)'; c.fill();
      c.restore(); return true;
    }
    if (sh === 'clip') { c.save(); c.strokeStyle = col; c.lineWidth = Math.max(2.2, lw * 1.1); c.beginPath(); c.moveTo(-hw * 0.32, hh * 0.5); c.lineTo(-hw * 0.32, -hh * 0.55); c.arc(0, -hh * 0.55, hw * 0.32, Math.PI, 0); c.lineTo(hw * 0.32, hh * 0.45); c.arc(0, hh * 0.45, hw * 0.22, 0, Math.PI); c.lineTo(-hw * 0.12, -hh * 0.35); c.stroke(); c.restore(); return true; }
    if (sh === 'button4' || sh === 'button2') {
      const r = Math.min(hw, hh) * 0.88; c.save();
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1.5, r * 0.08); c.stroke();
      c.beginPath(); c.arc(0, 0, r * 0.74, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,255,255,0.38)'; c.stroke();
      const hr = r * 0.13, off = r * 0.26, holes = sh === 'button4' ? [[-off, -off], [off, -off], [-off, off], [off, off]] : [[-off, 0], [off, 0]];
      c.fillStyle = isLightColor(col) ? 'rgba(30,41,59,0.75)' : 'rgba(255,255,255,0.85)';
      holes.forEach(([hx, hy]) => { c.beginPath(); c.arc(hx, hy, hr, 0, Math.PI * 2); c.fill(); });
      c.strokeStyle = isLightColor(col) ? '#8b6f4e' : '#fef08a'; c.lineWidth = Math.max(1.4, r * 0.08);
      if (sh === 'button4') { c.beginPath(); c.moveTo(-off, -off); c.lineTo(off, off); c.moveTo(off, -off); c.lineTo(-off, off); c.stroke(); }
      else { c.beginPath(); c.moveTo(-off, 0); c.lineTo(off, 0); c.stroke(); }
      c.restore(); return true;
    }
    if (sh === 'laceStrip') {
      c.save(); c.fillStyle = col; c.strokeStyle = col; const r = Math.max(4, hh * 0.36);
      c.fillRect(-hw, -hh * 0.35, box.w, hh * 0.7);
      for (let x = -hw + r; x <= hw - r; x += r * 1.9) { c.beginPath(); c.arc(x, -hh * 0.35, r * 0.62, Math.PI, 0); c.fill(); c.beginPath(); c.arc(x, hh * 0.35, r * 0.62, 0, Math.PI); c.fill(); }
      c.restore(); return true;
    }
    return false;
  }
  function renderMaskedRegion(c, it, srcImgCanvas, originX, originY, refW, refH, cx, cy, rotRad, box) {
    if (!srcImgCanvas || !(srcImgCanvas.width > 0 && srcImgCanvas.height > 0)) return;
    const amt = Math.max(1, Math.min(100, Number(it.maskAmt) || 0)), mode = it.maskMode === 'blur' ? 'blur' : 'mosaic', refMin = Math.min(refW, refH);
    const radius = Math.hypot(box.w * 0.5, box.h * 0.5) + 4;
    const x0 = Math.max(originX, cx - radius), y0 = Math.max(originY, cy - radius), x1 = Math.min(originX + refW, cx + radius), y1 = Math.min(originY + refH, cy + radius);
    const dw = x1 - x0, dh = y1 - y0; if (dw < 2 || dh < 2) return;
    const sx = ((x0 - originX) / refW) * srcImgCanvas.width, sy = ((y0 - originY) / refH) * srcImgCanvas.height, sw = (dw / refW) * srcImgCanvas.width, sh = (dh / refH) * srcImgCanvas.height;
    if (sw < 1 || sh < 1) return;
    const tmp = document.createElement('canvas');
    if (mode === 'mosaic') { const blockPx = Math.max(3, refMin * (0.011 + (amt / 100) * 0.056)); tmp.width = Math.max(2, Math.round(dw / blockPx)); tmp.height = Math.max(2, Math.round(dh / blockPx)); const tctx = tmp.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'medium'; tctx.drawImage(srcImgCanvas, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height); }
    else { const factor = 1.6 + (amt / 100) * 18; tmp.width = Math.max(3, Math.round(dw / factor)); tmp.height = Math.max(3, Math.round(dh / factor)); const tctx = tmp.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high'; tctx.drawImage(srcImgCanvas, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height); }
    c.save(); buildClosedShapePath(c, it.shape || 'rect', box, it.tailDir); c.clip();
    if (rotRad) c.rotate(-rotRad); c.translate(-cx, -cy);
    c.imageSmoothingEnabled = (mode === 'blur'); if (mode === 'blur') c.imageSmoothingQuality = 'high';
    c.drawImage(tmp, 0, 0, tmp.width, tmp.height, x0, y0, dw, dh); c.restore();
    tmp.width = 0; tmp.height = 0;
  }
  const MAX_CURVE_PTS = 5;
  function isVertTextCurve(it, box) {
    if (!it || it.kind !== 'text') return false;
    if (it.align === 'vertical') return true;
    const m = box && box.rich;
    return !!(m && m.lines && m.lines.length >= 2 && box.h > box.w * 1.38);
  }
  function shadeHex3d(hex, mult) {
    const rgb = hexToRgbSimple(hex);
    if (!rgb) return 'rgba(15,23,42,0.55)';
    const ch = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * mult))));
    return 'rgb(' + ch[0] + ',' + ch[1] + ',' + ch[2] + ')';
  }
  function getShape3dVec(it, box) {
    if (!isClosedShape(it)) return null;
    const d = Math.max(0, Math.min(1.2, Number(it.depth3d) || 0));
    if (!it.is3d && d <= 0.005) return null;
    const ang = it.ang3d != null ? Number(it.ang3d) : 0.785;
    const len = d * Math.min(box.w, box.h) * 0.52;
    return { dx: Math.cos(ang) * len, dy: Math.sin(ang) * len, len, d, ang };
  }
  function hasCurveActive(it) {
    return !!(it && it.kind === 'text' && Array.isArray(it.curvePts) && it.curvePts.some((cp) => Math.abs(Number(cp && cp.dy) || 0) > 0.004));
  }
  function buildCurveAnchors(curvePts) {
    const inner = (Array.isArray(curvePts) ? curvePts : []).map((cp) => ({ u: Math.max(0.06, Math.min(0.94, Number(cp.u) || 0.5)), dy: Math.max(-0.80, Math.min(0.80, Number(cp.dy) || 0)) })).sort((a, b) => a.u - b.u);
    return [{ u: 0, dy: 0 }].concat(inner, [{ u: 1, dy: 0 }]);
  }
  function evalMonotoneSplineY(anchors, u) {
    const n = anchors.length;
    if (n < 2) return 0;
    if (u <= anchors[0].u) return anchors[0].dy;
    if (u >= anchors[n - 1].u) return anchors[n - 1].dy;
    const ds = [], ms = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) ds.push((anchors[i + 1].dy - anchors[i].dy) / Math.max(1e-5, anchors[i + 1].u - anchors[i].u));
    ms[0] = ds[0]; ms[n - 1] = ds[n - 2];
    for (let i = 1; i < n - 1; i++) ms[i] = (ds[i - 1] * ds[i] <= 0) ? 0 : (ds[i - 1] + ds[i]) * 0.5;
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(ds[i]) < 1e-6) { ms[i] = 0; ms[i + 1] = 0; }
      else { const a = ms[i] / ds[i], b = ms[i + 1] / ds[i], h = Math.hypot(a, b); if (h > 3) { const sc = 3 / h; ms[i] = sc * a * ds[i]; ms[i + 1] = sc * b * ds[i]; } }
    }
    let seg = 0;
    while (seg < n - 2 && u > anchors[seg + 1].u) seg++;
    const x0 = anchors[seg].u, x1 = anchors[seg + 1].u, dx = Math.max(1e-5, x1 - x0);
    const t = (u - x0) / dx, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * anchors[seg].dy + (t3 - 2 * t2 + t) * dx * ms[seg] + (-2 * t3 + 3 * t2) * anchors[seg + 1].dy + (t3 - t2) * dx * ms[seg + 1];
  }
  function buildTextCurveLUT(curvePts, spanW) {
    const anchors = buildCurveAnchors(curvePts), N = 64, xs = [], ys = [], ss = [0];
    let totalS = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N, x = (u - 0.5) * spanW, y = evalMonotoneSplineY(anchors, u) * spanW;
      xs.push(x); ys.push(y);
      if (i > 0) { totalS += Math.hypot(x - xs[i - 1], y - ys[i - 1]); ss.push(totalS); }
    }
    return { xs, ys, ss, totalS: Math.max(1, totalS), anchors };
  }
  function sampleTextCurveAtS(lut, sVal) {
    const s = Math.max(0, Math.min(lut.totalS, sVal)), N = lut.ss.length - 1;
    let lo = 0, hi = N;
    while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (lut.ss[mid] <= s) lo = mid; else hi = mid; }
    const s0 = lut.ss[lo], s1 = lut.ss[hi], t = (s1 - s0) > 1e-5 ? (s - s0) / (s1 - s0) : 0;
    const x = lut.xs[lo] + (lut.xs[hi] - lut.xs[lo]) * t;
    const y = lut.ys[lo] + (lut.ys[hi] - lut.ys[lo]) * t;
    const iA = Math.max(0, lo - 1), iB = Math.min(N, hi + 1);
    const rawAng = Math.atan2(lut.ys[iB] - lut.ys[iA], lut.xs[iB] - lut.xs[iA]);
    return { x, y, ang: Math.max(-1.22, Math.min(1.22, rawAng)) };
  }
  const _segIntl = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null;
  function splitTextGraphemes(str) {
    const s = String(str || ''); if (!s) return [];
    if (_segIntl) { const out = []; for (const part of _segIntl.segment(s)) out.push(part.segment); return out; }
    return s.match(/(?:[\u2600-\u27BF\u2B50\u2B55\u231A-\u23FA\u25AA-\u25FE\u2934-\u2935\u3030\u303D\u3297\u3299]|[\uD83C-\uDBFF][\uDC00-\uDFFF])(?:\uFE0F|\u200D(?:[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF])\uFE0F?)*|[\s\S]/g) || Array.from(s);
  }
  function drawCurvedTextBlock(c, it, box, bgs, fallbackColor, align, shadowOn, customBgColor, bgFill, bgAlpha, strokePad, shadowAmt, useStroke) {
    const m = box.rich, isVert = isVertTextCurve(it, box);
    const span = isVert ? Math.max(m.totalH, box.h * 0.85, 24) : Math.max(m.maxW, box.w * 0.85, 24);
    const lut = buildTextCurveLUT(it.curvePts, span);
    const stMul = (strokePad != null ? Math.max(0, Math.min(300, Number(strokePad))) : 100) / 100;
    const shMul = (shadowAmt != null ? Math.max(0, Math.min(300, Number(shadowAmt))) : 100) / 100;
    const doStroke = !!useStroke && stMul > 0.01;
    const doShadow = (it.strokeOn !== undefined ? !!shadowOn : (shadowOn || bgs === 'none')) && shMul > 0.01;
    const emRe = /^(?:[\u2600-\u27BF\u2B50\u2B55\u231A-\u23FA\u25AA-\u25FE\u2934-\u2935\u3030\u303D\u3297\u3299]|[\uD83C-\uDBFF][\uDC00-\uDFFF])/;
    if (bgs === 'rectBg' || bgs === 'roundBg' || bgs === 'pill') {
      c.save(); c.beginPath();
      const contentLen = isVert ? m.totalH : m.maxW;
      const ribPadS = Math.min(lut.totalS * 0.48, Math.max(0, (lut.totalS - contentLen) * 0.5 - ((isVert ? box.padY : box.padX) || 0) * 0.42));
      const sStart = Math.max(0, ribPadS), sEnd = Math.min(lut.totalS, lut.totalS - ribPadS);
      for (let i = 0; i <= 48; i++) {
        const sp = sampleTextCurveAtS(lut, sStart + (sEnd - sStart) * (i / 48));
        const px = isVert ? sp.y : sp.x, py = isVert ? sp.x : sp.y;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.strokeStyle = bgFill; c.lineWidth = Math.max(10, isVert ? box.w : box.h);
      c.lineCap = bgs === 'rectBg' ? 'butt' : 'round'; c.lineJoin = 'round';
      c.stroke(); c.restore();
    }
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    if (isVert) {
      let curS = Math.max(0, (lut.totalS - m.totalH) * 0.5);
      const stretchK = m.totalH > lut.totalS ? (lut.totalS / Math.max(1, m.totalH)) : 1;
      for (let li = 0; li < m.lines.length; li++) {
        const ln = m.lines[li], stepH = ln.lineH * stretchK;
        if (ln.segs.length) {
          const pt = sampleTextCurveAtS(lut, curS + stepH * 0.5);
          c.save(); c.translate(pt.y, pt.x); c.rotate(-pt.ang * 0.55);
          let lx = -ln.lineW * 0.5;
          for (let si = 0; si < ln.segs.length; si++) {
            const seg = ln.segs[si], col = seg.color || fallbackColor || '#ffffff', light = isLightColor(col);
            c.save();
            c.font = `${seg.bold ? '700' : '400'} ${seg.fpx}px ${seg.fontFamily || "'Noto Sans KR', sans-serif"}, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'`;
            if (doShadow) { c.shadowColor = light ? 'rgba(0,0,0,0.64)' : 'rgba(255,255,255,0.70)'; c.shadowBlur = Math.max(0.8, seg.fpx * (shadowOn ? 0.18 : 0.11) * shMul); c.shadowOffsetY = Math.max(0.4, seg.fpx * (shadowOn ? 0.08 : 0.04) * shMul); }
            if (doStroke && !emRe.test(seg.text)) {
              let stCol = light ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)';
              if (customBgColor) { const rgb = hexToRgbSimple(customBgColor); if (rgb) stCol = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${bgAlpha != null ? bgAlpha : 0.9})`; }
              c.strokeStyle = stCol; c.lineWidth = Math.max(0.4, seg.fpx * 0.14 * stMul); c.strokeText(seg.text, lx, 0);
            }
            c.fillStyle = col; c.fillText(seg.text, lx, 0);
            if (seg.underline && seg.underline !== 'none' && seg.w > 0.6) {
              const ulW = Math.max(0.45, seg.fpx * 0.058), ulY = Math.min(stepH * 0.44, seg.fpx * 0.46);
              c.shadowBlur = 0; c.shadowOffsetY = 0; c.strokeStyle = seg.ulColor || col; c.lineWidth = ulW; c.lineCap = 'butt';
              if (seg.underline === 'dashed') c.setLineDash([Math.max(1.4, seg.fpx * 0.22), Math.max(1.0, seg.fpx * 0.15)]); else c.setLineDash([]);
              if (seg.underline === 'double') {
                const gap = Math.max(0.85, Math.min(ulW * 1.9, seg.fpx * 0.12));
                c.beginPath(); c.moveTo(lx, ulY - gap); c.lineTo(lx + seg.w, ulY - gap); c.moveTo(lx, ulY); c.lineTo(lx + seg.w, ulY); c.stroke();
              } else { c.beginPath(); c.moveTo(lx, ulY); c.lineTo(lx + seg.w, ulY); c.stroke(); }
              c.setLineDash([]);
            }
            c.restore(); lx += seg.w;
          }
          c.restore();
        }
        curS += stepH;
      }
      return;
    }
    let curY = -m.totalH * 0.5;
    for (let li = 0; li < m.lines.length; li++) {
      const ln = m.lines[li], lineOffY = curY + ln.lineH * 0.5, lnAl = ln.align || align || 'center';
      let curS = lnAl === 'left' ? Math.max(0, (lut.totalS - m.maxW) * 0.5) : (lnAl === 'right' ? Math.max(0, (lut.totalS + m.maxW) * 0.5 - ln.lineW) : Math.max(0, (lut.totalS - ln.lineW) * 0.5));
      const stretchK = ln.lineW > lut.totalS ? (lut.totalS / Math.max(1, ln.lineW)) : 1;
      for (let si = 0; si < ln.segs.length; si++) {
        const seg = ln.segs[si], col = seg.color || fallbackColor || '#ffffff', light = isLightColor(col);
        const glyphs = splitTextGraphemes(seg.text);
        c.save(); c.font = `${seg.bold ? '700' : '400'} ${seg.fpx}px ${seg.fontFamily || "'Noto Sans KR', sans-serif"}, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'`;
        for (let gi = 0; gi < glyphs.length; gi++) {
          const gCh = glyphs[gi], gw = c.measureText(gCh).width * stretchK;
          const pt = sampleTextCurveAtS(lut, curS + gw * 0.5);
          c.save(); c.translate(pt.x, pt.y + lineOffY); c.rotate(pt.ang);
          if (doShadow) { c.shadowColor = light ? 'rgba(0,0,0,0.64)' : 'rgba(255,255,255,0.70)'; c.shadowBlur = Math.max(0.8, seg.fpx * (shadowOn ? 0.18 : 0.11) * shMul); c.shadowOffsetY = Math.max(0.4, seg.fpx * (shadowOn ? 0.08 : 0.04) * shMul); }
          if (doStroke && !emRe.test(gCh)) {
            let stCol = light ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)';
            if (customBgColor) { const rgb = hexToRgbSimple(customBgColor); if (rgb) stCol = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${bgAlpha != null ? bgAlpha : 0.9})`; }
            c.strokeStyle = stCol; c.lineWidth = Math.max(0.4, seg.fpx * 0.14 * stMul); c.strokeText(gCh, -gw * 0.5, 0);
          }
          c.fillStyle = col; c.fillText(gCh, -gw * 0.5, 0);
          if (seg.underline && seg.underline !== 'none' && gw > 0.6) {
            const ulW = Math.max(0.45, seg.fpx * 0.058), safeMaxY = Math.min(ln.lineH * 0.44, seg.fpx * 0.51);
            c.shadowBlur = 0; c.shadowOffsetY = 0; c.strokeStyle = seg.ulColor || col; c.lineWidth = ulW; c.lineCap = 'butt';
            if (seg.underline === 'dashed') c.setLineDash([Math.max(1.4, seg.fpx * 0.22), Math.max(1.0, seg.fpx * 0.15)]); else c.setLineDash([]);
            if (seg.underline === 'double') {
              const gap = Math.max(0.85, Math.min(ulW * 1.9, seg.fpx * 0.12)), ulY2 = Math.min(safeMaxY, seg.fpx * 0.48), ulY1 = Math.max(seg.fpx * 0.26, ulY2 - gap);
              c.beginPath(); c.moveTo(-gw * 0.52, ulY1); c.lineTo(gw * 0.52, ulY1); c.moveTo(-gw * 0.52, ulY2); c.lineTo(gw * 0.52, ulY2); c.stroke();
            } else {
              const ulY = Math.min(safeMaxY, seg.fpx * 0.46);
              c.beginPath(); c.moveTo(-gw * 0.52, ulY); c.lineTo(gw * 0.52, ulY); c.stroke();
            }
            c.setLineDash([]);
          }
          c.restore(); curS += gw;
        }
        c.restore();
      }
      curY += ln.lineH;
    }
  }
  function getCurveDotsStage(it) {
    if (!it || it.kind !== 'text' || curveEditId !== it.id) return [];
    const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h);
    const isVert = isVertTextCurve(it, box);
    const span = isVert ? Math.max(box.rich.totalH, box.h * 0.85, 24) : Math.max(box.rich.maxW, box.w * 0.85, 24);
    const cx = imgRect.x + it.x * imgRect.w, cy = imgRect.y + it.y * imgRect.h, rotRad = ((it.rot || 0) * Math.PI) / 180;
    const list = (Array.isArray(it.curvePts) && it.curvePts.length) ? it.curvePts : [{ u: 0.5, dy: 0 }];
    const iz = 1 / Math.max(1, drawView.zoom || 1), vb = iz < 0.99 ? getVisibleNormBounds() : null, padV = 12 * iz;
    const visL = vb ? Math.max(imgRect.x + padV, imgRect.x + vb.x0 * imgRect.w + padV) : 10;
    const visR = vb ? Math.min(imgRect.x + imgRect.w - padV, imgRect.x + vb.x1 * imgRect.w - padV) : (stageW - 10);
    const visT = vb ? Math.max(imgRect.y + padV, imgRect.y + vb.y0 * imgRect.h + padV) : 10;
    const visB = vb ? Math.min(imgRect.y + imgRect.h - padV, imgRect.y + vb.y1 * imgRect.h - padV) : (stageH - 10);
    return list.map((cp, idx) => {
      const u = Math.max(0.06, Math.min(0.94, Number(cp.u) || 0.5)), dy = Math.max(-0.80, Math.min(0.80, Number(cp.dy) || 0));
      const lx = isVert ? (dy * span) : ((u - 0.5) * span), ly = isVert ? ((u - 0.5) * span) : (dy * span);
      const raw = itemLocalToStage(lx, ly, cx, cy, rotRad);
      return { idx, u, dy, spanW: span, isVert, x: Math.max(visL, Math.min(visR, raw.x)), y: Math.max(visT, Math.min(visB, raw.y)), rawX: raw.x, rawY: raw.y };
    });
  }
  function renderItemToCtx(c, it, originX, originY, refW, refH, skipTextIfEditing, srcImgCanvas) {
    const cx = originX + it.x * refW, cy = originY + it.y * refH;
    const box = measureItemBoxPx(c, it, refW, refH), refMin = Math.min(refW, refH), rotRad = ((it.rot || 0) * Math.PI) / 180;
    const isEditingThis = skipTextIfEditing && editingId === it.id;
    c.save(); c.globalAlpha = Math.max(0.10, Math.min(1, (it.opacity != null ? it.opacity : 100) / 100)); c.translate(cx, cy); if (rotRad) c.rotate(rotRad);
    if (it.kind === 'text') {
      const col = it.color || '#ffffff', light = isLightColor(col), bgs = it.bgStyle || 'stroke';
      const bgAlpha = Math.max(0, Math.min(1, (it.bgOpacity != null ? Number(it.bgOpacity) : 85) / 100));
      let bgFill = light ? `rgba(15,23,42,${bgAlpha})` : `rgba(255,255,255,${bgAlpha})`;
      if (it.bgColor) { const rgb = hexToRgbSimple(it.bgColor); if (rgb) bgFill = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${bgAlpha})`; }
      const useStroke = it.strokeOn !== undefined ? !!it.strokeOn : (bgs === 'stroke');
      if (hasCurveActive(it)) {
        drawCurvedTextBlock(c, it, box, bgs, col, it.align || 'center', !!it.shadow, it.bgColor, bgFill, bgAlpha, it.strokePad, it.shadowAmt, useStroke);
      } else {
        if (bgs === 'rectBg') { c.fillStyle = bgFill; c.fillRect(-box.w * 0.5, -box.h * 0.5, box.w, box.h); }
        else if (bgs === 'roundBg') { const rr = Math.min(box.h * 0.44, Math.min(16, box.h * 0.24) * Math.max(0.5, Math.min(1.9, box.bgScale || 1))); drawRoundRectPath(c, -box.w * 0.5, -box.h * 0.5, box.w, box.h, rr); c.fillStyle = bgFill; c.fill(); }
        else if (bgs === 'pill') { drawRoundRectPath(c, -box.w * 0.5, -box.h * 0.5, box.w, box.h, box.h * 0.5); c.fillStyle = bgFill; c.fill(); }
        drawRichLines(c, box.rich, bgs, col, it.align || 'center', !!it.shadow, it.bgColor, bgAlpha, it.strokePad, it.shadowAmt, useStroke);
      }
    } else if (it.kind === 'emoji') {
      const sz = Math.max(18, box.w * 0.86);
      c.font = sz + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(it.emoji || '😊', 0, sz * 0.04);
    } else if (it.kind === 'stickerImg') {
      const img = stickerImgCache.get(it.imgUrl), hw = box.w * 0.5, hh = box.h * 0.5, shName = it.clipShape || 'circle';
      const buildClip = () => {
        if (shName === 'circle') { c.beginPath(); c.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2); }
        else if (shName === 'rect') { c.beginPath(); c.rect(-hw, -hh, box.w, box.h); }
        else if (shName === 'heart' || shName === 'star') buildClosedShapePath(c, shName, box);
        else drawRoundRectPath(c, -hw, -hh, box.w, box.h, Math.min(box.w, box.h) * 0.16);
      };
      c.save(); buildClip(); c.save(); c.clip();
      if (img && img.naturalWidth > 0) {
        const sr = img.naturalWidth / img.naturalHeight, dr = box.w / box.h; let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
        if (sr > dr) { sw = sh * dr; sx = (img.naturalWidth - sw) * 0.5; } else { sh = sw / dr; sy = (img.naturalHeight - sh) * 0.5; }
        c.drawImage(img, sx, sy, sw, sh, -hw, -hh, box.w, box.h);
      } else { c.fillStyle = '#334155'; c.fillRect(-hw, -hh, box.w, box.h); }
      c.restore();
      if (!it.fill) { buildClip(); c.strokeStyle = it.color || '#ffffff'; c.lineWidth = Math.max(1.5, (Number(it.strokeWidth) || 3) * (refMin / 320)); c.lineJoin = 'round'; c.stroke(); }
      c.restore();
    } else {
      const hw = box.w * 0.5, hh = box.h * 0.5, lw = Math.max(1.5, (it.strokeWidth || 3) * (refMin / 320)), col = it.color || '#ef4444';
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
      const sh = it.shape || 'rect', hasMask = isClosedShape(it) && (it.maskAmt || 0) > 0 && srcImgCanvas;
      const fillImg = (isClosedShape(it) && it.fillImgUrl) ? stickerImgCache.get(it.fillImgUrl) : null;
      let textBox = { cx: 0, cy: 0, bw: box.w, bh: box.h };
      if (drawSpecialVectorShape(c, sh, box, col, lw)) {
        if (sh === 'tape' || sh === 'tapeDot' || sh === 'laceStrip') textBox = { cx: 0, cy: 0, bw: box.w * 0.86, bh: box.h * 0.62 };
        else if (sh === 'button4' || sh === 'button2') textBox = { cx: 0, cy: 0, bw: box.w * 0.68, bh: box.h * 0.68 };
      } else if (sh === 'line') { c.beginPath(); c.moveTo(-hw, 0); c.lineTo(hw, 0); c.stroke(); }
      else if (sh === 'arrow' || sh === 'curveArrow' || sh === 'dblArrow' || sh === 'dotArrow') drawArrowNoOverlap(c, it, box, col, lw, Math.max(0.10, Math.min(1, (it.opacity != null ? it.opacity : 100) / 100)));
      else if (sh === 'blockArrow' && Math.abs(getArrowCurveGeom(it, box).my) >= 1.5) {
        const g = getArrowCurveGeom(it, box);
        if (fillImg && fillImg.naturalWidth > 0) { c.save(); buildBentBlockArrowPath(c, box, g); c.clip(); drawFilledShapeImage(c, fillImg, box, it); c.restore(); if (!it.fillImgNoStroke) { buildBentBlockArrowPath(c, box, g); c.stroke(); } }
        else { buildBentBlockArrowPath(c, box, g); if (it.fill) c.fill(); else c.stroke(); }
        textBox = { cx: g.mx, cy: g.my, bw: box.w * 0.58, bh: box.h * 0.48 };
      } else {
        const v3 = getShape3dVec(it, box);
        const isSolid3d = !!it.fill || FILLED_SPECIAL_SHAPES.has(sh) || !!(fillImg && fillImg.naturalWidth > 0);
        if (v3 && v3.len > 0.8 && !hasMask) {
          const layers = Math.max(4, Math.min(26, Math.ceil(v3.len * 1.15)));
          c.save(); c.translate(v3.dx * 1.12, v3.dy * 1.12); buildClosedShapePath(c, sh, box, it.tailDir); c.fillStyle = 'rgba(15,23,42,0.20)'; c.fill(); c.restore();
          for (let k = layers; k >= 1; k--) {
            const t = k / layers, sideCol = shadeHex3d(col, 0.56 + (1 - t) * 0.24);
            c.save(); c.translate(v3.dx * t, v3.dy * t); buildClosedShapePath(c, sh, box, it.tailDir);
            if (isSolid3d) { c.fillStyle = sideCol; c.fill(); } else { c.strokeStyle = sideCol; c.lineWidth = lw; c.stroke(); }
            c.restore();
          }
        }
        if (hasMask) { c.save(); c.globalAlpha = 1; renderMaskedRegion(c, it, srcImgCanvas, originX, originY, refW, refH, cx, cy, rotRad, box); c.restore(); textBox = buildClosedShapePath(c, sh, box, it.tailDir); }
        else if (fillImg && fillImg.naturalWidth > 0) { c.save(); textBox = buildClosedShapePath(c, sh, box, it.tailDir); c.clip(); drawFilledShapeImage(c, fillImg, box, it); c.restore(); if (!it.fillImgNoStroke) { buildClosedShapePath(c, sh, box, it.tailDir); c.stroke(); } }
        else {
          textBox = buildClosedShapePath(c, sh, box, it.tailDir);
          if (sh === 'patchRect' || sh === 'patchHeart' || sh === 'labelTag') { c.fillStyle = col; c.fill(); c.save(); c.strokeStyle = isLightColor(col) ? '#785e43' : '#f8fafc'; c.lineWidth = Math.max(1.3, lw * 0.65); c.setLineDash([4, 3]); c.scale(0.88, 0.88); buildClosedShapePath(c, sh, box, it.tailDir); c.stroke(); c.restore(); if (sh === 'labelTag') { c.beginPath(); c.arc(-hw * 0.64, 0, Math.min(hw, hh) * 0.14, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); } }
          else {
            if (it.fill) { c.fill(); if (v3 && v3.len > 0.8) { c.save(); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, lw * 0.55); c.stroke(); c.restore(); } }
            else c.stroke();
          }
          if (sh === 'cloudThought' || sh === 'cloudThought2' || sh === 'cloudThought3') {
            const d = it.tailDir || 'bottom', r1 = Math.min(hw, hh) * 0.14, r2 = r1 * 0.62;
            let p1, p2;
            if (sh === 'cloudThought2') {
              p1 = d === 'bottom' ? [hw * 0.28, hh * 0.64] : (d === 'top' ? [hw * 0.28, -hh * 0.64] : (d === 'left' ? [-hw * 0.72, -hh * 0.18] : [hw * 0.72, -hh * 0.18]));
              p2 = d === 'bottom' ? [hw * 0.48, hh * 0.88] : (d === 'top' ? [hw * 0.48, -hh * 0.88] : (d === 'left' ? [-hw * 0.90, -hh * 0.34] : [hw * 0.90, -hh * 0.34]));
            } else if (sh === 'cloudThought3') {
              p1 = d === 'bottom' ? [0, hh * 0.66] : (d === 'top' ? [0, -hh * 0.66] : (d === 'left' ? [-hw * 0.74, 0] : [hw * 0.74, 0]));
              p2 = d === 'bottom' ? [0, hh * 0.90] : (d === 'top' ? [0, -hh * 0.90] : (d === 'left' ? [-hw * 0.92, 0] : [hw * 0.92, 0]));
            } else {
              p1 = d === 'bottom' ? [-hw * 0.25, hh * 0.66] : (d === 'top' ? [-hw * 0.25, -hh * 0.66] : (d === 'left' ? [-hw * 0.72, hh * 0.20] : [hw * 0.72, hh * 0.20]));
              p2 = d === 'bottom' ? [-hw * 0.40, hh * 0.88] : (d === 'top' ? [-hw * 0.40, -hh * 0.88] : (d === 'left' ? [-hw * 0.90, hh * 0.36] : [hw * 0.90, hh * 0.36]));
            }
            [[p1, r1], [p2, r2]].forEach(([pt, rr]) => {
              if (v3 && v3.len > 0.8) { c.save(); c.beginPath(); c.arc(pt[0] + v3.dx * 0.5, pt[1] + v3.dy * 0.5, rr, 0, Math.PI * 2); c.fillStyle = shadeHex3d(col, 0.64); c.fill(); c.restore(); }
              c.beginPath(); c.arc(pt[0], pt[1], rr, 0, Math.PI * 2); if (it.fill) c.fill(); else c.stroke();
            });
          }
        }
      }
      if (isTextableShape(it) && ((it.innerRuns && it.innerRuns.length) || (it.innerText && it.innerText.trim()))) {
        const isFilledLook = !!it.fill || FILLED_SPECIAL_SHAPES.has(sh) || !!(fillImg && fillImg.naturalWidth > 0);
        const defCol = it.textColor || (isFilledLook ? (isLightColor(col) ? '#111827' : '#ffffff') : col);
        const inRuns = normalizeRuns(it.innerRuns, it.innerText || '', { fontFamily: it.textFontFamily || "'Noto Sans KR', sans-serif", color: defCol, bold: it.textBold !== undefined ? !!it.textBold : false, fontRatio: it.textSizeRatio || 0.08 });
        const m = measureRichLines(c, inRuns, refMin, 1, it.lineHeight || 1.3);
        const fitSc = Math.min(1, (textBox.bw * 0.78) / Math.max(1, m.maxW), (textBox.bh * 0.76) / Math.max(1, m.totalH));
        c.save(); c.translate(textBox.cx, textBox.cy); if (fitSc < 1) c.scale(fitSc, fitSc); drawRichLines(c, m, it.textBgStyle || 'none', defCol, 'center', false); c.restore();
      }
    }
    c.restore(); return box;
  }

  function requestDraw() { dirty = true; if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; if (dirty && ready) { dirty = false; draw(); } }); }
  function fitStageToImage() {
    if (!stageEl) return;
    const src = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas, dw = src ? src.width : baseW, dh = src ? src.height : baseH;
    if (!(dw > 0 && dh > 0)) { stageEl.style.removeProperty('--ov-fit-h'); stageEl.style.removeProperty('--ov-fit-h-exp'); delete stageEl.dataset.fitKey; return; }
    const wNow = Math.max(220, Math.round(stageEl.clientWidth || stageW || 320)), ratio = dw / dh, vh = window.innerHeight || 700, isDesk = window.innerWidth >= 880;
    const maxNorm = Math.min(isDesk ? 320 : 276, Math.round(vh * (isDesk ? 0.42 : 0.38))), maxExp = Math.min(isDesk ? 440 : 390, Math.round(vh * (isDesk ? 0.58 : 0.54)));
    const idealH = Math.round((wNow - 8) / ratio) + 8, fitNorm = Math.max(148, Math.min(maxNorm, idealH)), fitExp = Math.max(Math.min(maxExp, fitNorm + 60), Math.min(maxExp, idealH));
    const fKey = fitNorm + '_' + fitExp;
    if (stageEl.dataset.fitKey !== fKey) { stageEl.dataset.fitKey = fKey; stageEl.style.setProperty('--ov-fit-h', fitNorm + 'px'); stageEl.style.setProperty('--ov-fit-h-exp', fitExp + 'px'); }
  }
  function computeImgRect() {
    const src = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas, dw = src ? src.width : baseW, dh = src ? src.height : baseH;
    if (!(stageW > 0 && stageH > 0) || !(dw > 0 && dh > 0)) return;
    const availW = Math.max(40, stageW - 8), availH = Math.max(40, stageH - 8), ratio = dw / dh;
    let w, h; if (availW / availH > ratio) { h = availH; w = h * ratio; } else { w = availW; h = w / ratio; }
    imgRect = { x: (stageW - w) * 0.5, y: (stageH - h) * 0.5, w, h };
  }
  function resizeStage() {
    if (!stageEl || !canvas) return; fitStageToImage();
    const rect = stageEl.getBoundingClientRect(); if (rect.width < 40 || rect.height < 40) return;
    stageW = Math.max(160, Math.round(rect.width)); stageH = Math.max(120, Math.round(rect.height));
    dpr = Math.min(3, window.devicePixelRatio || 1); canvas.width = Math.round(stageW * dpr); canvas.height = Math.round(stageH * dpr);
    computeImgRect(); clampViewPan(); syncSideLayerTabs(); requestDraw();
  }

  function itemLocalToStage(lx, ly, cx, cy, rotRad) { const c = Math.cos(rotRad), s = Math.sin(rotRad); return { x: cx + lx * c - ly * s, y: cy + lx * s + ly * c }; }
  function clampHandlePt(pt) { const pad = 13; return { x: Math.max(pad, Math.min(Math.max(pad, stageW - pad), pt.x)), y: Math.max(pad, Math.min(Math.max(pad, stageH - pad), pt.y)) }; }
  function getTextCurveBoundsLocal(it, box) {
    if (!it || !hasCurveActive(it)) return { cxOff: 0, cyOff: 0, halfW: box.w * 0.5, halfH: box.h * 0.5 };
    const m = box.rich, isVert = isVertTextCurve(it, box);
    const span = isVert ? Math.max(m.totalH, box.h * 0.85, 24) : Math.max(m.maxW, box.w * 0.85, 24);
    const lut = buildTextCurveLUT(it.curvePts, span);
    const perpHalf = (isVert ? box.w : box.h) * 0.5;
    const tipPad = Math.max(4, (m.maxFontPx || 14) * 0.24);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < lut.xs.length; i += 2) {
      const sx = isVert ? lut.ys[i] : lut.xs[i], sy = isVert ? lut.xs[i] : lut.ys[i];
      if (isVert) {
        if (sx - perpHalf < minX) minX = sx - perpHalf; if (sx + perpHalf > maxX) maxX = sx + perpHalf;
        if (sy - tipPad < minY) minY = sy - tipPad; if (sy + tipPad > maxY) maxY = sy + tipPad;
      } else {
        if (sx - tipPad < minX) minX = sx - tipPad; if (sx + tipPad > maxX) maxX = sx + tipPad;
        if (sy - perpHalf < minY) minY = sy - perpHalf; if (sy + perpHalf > maxY) maxY = sy + perpHalf;
      }
    }
    if (!isFinite(minX)) return { cxOff: 0, cyOff: 0, halfW: box.w * 0.5, halfH: box.h * 0.5 };
    return { cxOff: (minX + maxX) * 0.5, cyOff: (minY + maxY) * 0.5, halfW: Math.max(box.w * 0.5, (maxX - minX) * 0.5), halfH: Math.max(box.h * 0.5, (maxY - minY) * 0.5) };
  }
  function getHandlePtsStage(it) {
    const origCx = imgRect.x + it.x * imgRect.w, origCy = imgRect.y + it.y * imgRect.h;
    const invZ = 1 / Math.max(1, drawView.zoom || 1);
    const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h);
    const rotRad = ((it.rot || 0) * Math.PI) / 180;
    const tb = (it.kind === 'text' && hasCurveActive(it)) ? getTextCurveBoundsLocal(it, box) : { cxOff: 0, cyOff: 0, halfW: box.w * 0.5, halfH: box.h * 0.5 };
    if (it.kind === 'text' && drag && drag.kind === 'resize' && drag.id === it.id && drag.textAxis === 'width' && it.maxWidthRatio > 0) {
      tb.halfW = Math.max(box.w * 0.5, it.maxWidthRatio * imgRect.w * 0.5);
    }
    const bc = (tb.cxOff || tb.cyOff) ? itemLocalToStage(tb.cxOff, tb.cyOff, origCx, origCy, rotRad) : { x: origCx, y: origCy };
    const cx = bc.x, cy = bc.y;
    const isBgText = (it.kind === 'text' && (it.bgStyle === 'rectBg' || it.bgStyle === 'roundBg' || it.bgStyle === 'pill'));
    const padBox = (it.kind === 'text' ? (isBgText ? 2.5 : 2) : 4) * invZ;
    const hw = tb.halfW + padBox, hh = tb.halfH + padBox;
    const minHalf = Math.min(tb.halfW, tb.halfH);
    const scaleT = Math.max(0, Math.min(1, (minHalf - 8) / 36));
    const hR = (5 + scaleT * (HANDLE_R - 5)) * invZ;
    const rotOff = Math.max(12, Math.min(ROT_OFFSET, minHalf * 0.65 + 10)) * invZ;
    const vbVis = invZ < 0.99 ? getVisibleNormBounds() : null;
    const padV = (Math.max(9, hR / invZ) + 5) * invZ;
    const visL = vbVis ? Math.max(imgRect.x + padV, imgRect.x + vbVis.x0 * imgRect.w + padV) : 0;
    const visR = vbVis ? Math.min(imgRect.x + imgRect.w - padV, imgRect.x + vbVis.x1 * imgRect.w - padV) : stageW;
    const visT = vbVis ? Math.max(imgRect.y + padV, imgRect.y + vbVis.y0 * imgRect.h + padV) : 0;
    const visB = vbVis ? Math.min(imgRect.y + imgRect.h - padV, imgRect.y + vbVis.y1 * imgRect.h - padV) : stageH;
    const toS = (lx, ly) => {
      const raw = itemLocalToStage(lx, ly, cx, cy, rotRad);
      if (invZ < 0.99) return { x: Math.max(visL, Math.min(visR, raw.x)), y: Math.max(visT, Math.min(visB, raw.y)) };
      return clampHandlePt(raw);
    };
    const pts = { origCx, origCy, cx, cy, box, hw, hh, hR, invZ, rotRad, topMid: itemLocalToStage(0, -hh, cx, cy, rotRad), rotate: toS(0, -hh - rotOff), delete: toS(hw, -hh), resize: toS(hw, hh) };
    if (it.kind === 'text' || isTextableShape(it)) pts.editText = toS(-hw, -hh);
    if (isStyleableArrow(it)) { pts.arrowStyle = toS(-hw, -hh); pts.arrowSize = toS(0, hh); pts.arrowThick = toS(-hw, hh); }
    else if (isAsymShape(it)) pts.flipDir = toS(-hw, hh);
    else pts.dupC = toS(-hw, hh);
    if (isClosedShape(it)) pts.fillPhoto = toS(0, hh);
    if (isBendableArrow(it)) { const g = getArrowCurveGeom(it, box); pts.bend = toS(g.mx, g.my); pts.bendOrigin = itemLocalToStage(g.mx, 0, cx, cy, rotRad); }
    const v3 = getShape3dVec(it, box);
    if (v3) { const dLen = Math.max(12 * invZ, v3.len), hx3 = Math.cos(v3.ang) * dLen, hy3 = Math.sin(v3.ang) * dLen; pts.handle3d = toS(hx3, hy3); pts.origin3d = { x: cx, y: cy }; }
    return pts;
  }
  function drawSelectionUI(it) {
    const p = getHandlePtsStage(it), hr = p.hR || HANDLE_R, iz = p.invZ || 1, panOn = (shapePhotoPanId === it.id && !!it.fillImgUrl);
    const swW = 1.5 * iz, swC = 1.0 * iz, bdW = Math.max(0.9, (hr / (HANDLE_R * iz)) * 1.6) * iz;
    ctx.save(); ctx.translate(p.cx, p.cy); if (p.rotRad) ctx.rotate(p.rotRad);
    ctx.strokeStyle = 'rgba(255,255,255,0.90)'; ctx.lineWidth = swW; ctx.setLineDash([2.5 * iz, 2 * iz]); ctx.strokeRect(-p.hw, -p.hh, p.hw * 2, p.hh * 2);
    ctx.strokeStyle = panOn ? '#10b981' : (it.isAutoNum ? '#f59e0b' : (it.isDateStamp ? '#ff7b24' : '#0ea5e9')); ctx.lineWidth = swC; ctx.strokeRect(-p.hw, -p.hh, p.hw * 2, p.hh * 2); ctx.setLineDash([]); ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.moveTo(p.topMid.x, p.topMid.y); ctx.lineTo(p.rotate.x, p.rotate.y); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.15 * iz; ctx.stroke();
    ctx.beginPath(); ctx.arc(p.rotate.x, p.rotate.y, Math.max(3.5 * iz, hr * 0.88), 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#0284c7'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.beginPath(); ctx.arc(p.rotate.x, p.rotate.y, hr * 0.24, 0, Math.PI * 2); ctx.fillStyle = '#0284c7'; ctx.fill();
    if (p.editText) { const isEd = (editingId === it.id); ctx.beginPath(); ctx.arc(p.editText.x, p.editText.y, hr, 0, Math.PI * 2); ctx.fillStyle = isEd ? '#059669' : '#0f766e'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '900 ' + (hr * 1.15).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(isEd ? '✓' : 'T', p.editText.x, p.editText.y + hr * 0.05); }
    if (p.arrowStyle) {
      const ax = p.arrowStyle.x, ay = p.arrowStyle.y, ar = hr * 0.48;
      ctx.beginPath(); ctx.arc(ax, ay, hr, 0, Math.PI * 2); ctx.fillStyle = '#7c3aed'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.fillStyle = '#fff';
      if (it.shape === 'dotArrow') {
        const ts = it.dotTailStyle || 'dot';
        if (ts === 'dot') { ctx.beginPath(); ctx.arc(ax, ay, hr * 0.34, 0, Math.PI * 2); ctx.fill(); }
        else if (ts === 'square') { const ss = hr * 0.62; ctx.fillRect(ax - ss * 0.5, ay - ss * 0.5, ss, ss); }
        else if (ts === 'trailRect') { const th = Math.max(1.2 * iz, hr * 0.24); ctx.fillRect(ax - hr * 0.56, ay - th * 0.5, hr * 0.20, th); ctx.fillRect(ax - hr * 0.24, ay - th * 0.5, hr * 0.30, th); ctx.fillRect(ax + hr * 0.18, ay - th * 0.5, hr * 0.40, th); }
        else { ctx.beginPath(); ctx.arc(ax - hr * 0.42, ay, hr * 0.12, 0, Math.PI * 2); ctx.arc(ax - hr * 0.06, ay, hr * 0.17, 0, Math.PI * 2); ctx.arc(ax + hr * 0.36, ay, hr * 0.22, 0, Math.PI * 2); ctx.fill(); }
      } else {
        const isTri = it.arrowHeadStyle === 'tri';
        ctx.beginPath(); if (isTri) { ctx.moveTo(ax + ar, ay); ctx.lineTo(ax - ar * 0.8, ay - ar * 0.9); ctx.lineTo(ax - ar * 0.8, ay + ar * 0.9); } else { ctx.moveTo(ax + ar, ay); ctx.lineTo(ax - ar * 0.9, ay - ar * 0.9); ctx.lineTo(ax - ar * 0.4, ay); ctx.lineTo(ax - ar * 0.9, ay + ar * 0.9); } ctx.closePath(); ctx.fill();
      }
    }
    if (p.arrowSize) { const sc = Number(it.arrowHeadScale) || 0.8; ctx.beginPath(); ctx.arc(p.arrowSize.x, p.arrowSize.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#0284c7'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '900 ' + (hr * 0.80).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sc < 0.45 ? 'XS' : (sc < 0.68 ? 'S' : (sc < 0.95 ? 'M' : (sc < 1.28 ? 'L' : (sc < 1.65 ? 'XL' : '2X')))), p.arrowSize.x, p.arrowSize.y + hr * 0.05); }
    if (p.arrowThick) { const tw = Math.max(1, Math.round(Number(it.strokeWidth) || 3)), tx = p.arrowThick.x, ty = p.arrowThick.y; ctx.beginPath(); ctx.arc(tx, ty, hr, 0, Math.PI * 2); ctx.fillStyle = '#0f766e'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(tx - hr * 0.48, ty - hr * 0.42, hr * 0.96, Math.max(1.1 * iz, Math.min(hr * 0.36, (tw / 12) * hr * 0.42))); ctx.font = '900 ' + (hr * 0.72).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(tw), tx, ty + hr * 0.28); }
    if (p.flipDir) { ctx.beginPath(); ctx.arc(p.flipDir.x, p.flipDir.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#f59e0b'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.save(); ctx.translate(p.flipDir.x, p.flipDir.y); const fr = hr * 0.43; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.0 * iz, hr * 0.16); ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, fr, -Math.PI * 0.75, Math.PI * 0.8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(fr * 0.55, -fr * 1.05); ctx.lineTo(fr * 1.05, -fr * 0.48); ctx.lineTo(fr * 0.34, -fr * 0.37); ctx.stroke(); ctx.restore(); }
    if (p.dupC) { const holding = dupHold && dupHold.id === it.id; ctx.beginPath(); ctx.arc(p.dupC.x, p.dupC.y, hr, 0, Math.PI * 2); ctx.fillStyle = holding ? '#059669' : '#6366f1'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '900 ' + (hr * 1.12).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('C', p.dupC.x, p.dupC.y + hr * 0.05); if (holding) { const pr = Math.max(0, Math.min(1, dupHold.prog || 0)); ctx.beginPath(); ctx.arc(p.dupC.x, p.dupC.y, hr + 2.8 * iz, -Math.PI * 0.5, -Math.PI * 0.5 + pr * Math.PI * 2); ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.6 * iz; ctx.lineCap = 'round'; ctx.stroke(); } }
    if (p.fillPhoto) { const fs = hr / HANDLE_R; ctx.beginPath(); ctx.arc(p.fillPhoto.x, p.fillPhoto.y, hr, 0, Math.PI * 2); ctx.fillStyle = panOn ? '#059669' : '#10b981'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.save(); ctx.translate(p.fillPhoto.x, p.fillPhoto.y); ctx.scale(fs, fs); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3; ctx.strokeRect(-4.6, -3.6, 9.2, 7.2); ctx.beginPath(); ctx.arc(-1.8, -1.2, 1.1, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.beginPath(); ctx.moveTo(-4, 2.8); ctx.lineTo(-1, 0); ctx.lineTo(1, 1.6); ctx.lineTo(2.8, -0.4); ctx.lineTo(4.2, 2.8); ctx.stroke(); ctx.restore(); }
    const arm = hr * 0.36;
    ctx.beginPath(); ctx.arc(p.resize.x, p.resize.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#0ea5e9'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(0.8 * iz, hr * 0.16); ctx.beginPath(); ctx.moveTo(p.resize.x - arm, p.resize.y - arm); ctx.lineTo(p.resize.x + arm, p.resize.y + arm); ctx.moveTo(p.resize.x + arm * 0.12, p.resize.y + arm); ctx.lineTo(p.resize.x + arm, p.resize.y + arm); ctx.lineTo(p.resize.x + arm, p.resize.y + arm * 0.12); ctx.stroke();
    if (it.kind === 'text' && !drag && !stagePinch) {
      ctx.save(); ctx.translate(p.resize.x, p.resize.y); if (p.rotRad) ctx.rotate(p.rotRad);
      const dirs = [[0, 11 * iz], [Math.PI * 0.5, 11 * iz], [Math.PI * 0.25, 12.5 * iz]];
      const gStart = hr + 2.2 * iz, hd = 2.8 * iz;
      dirs.forEach(([ang, len]) => {
        const cA = Math.cos(ang), sA = Math.sin(ang), x0 = cA * gStart, y0 = sA * gStart, x1 = cA * (gStart + len), y1 = sA * (gStart + len);
        const lx = x1 - cA * hd - sA * (hd * 0.55), ly = y1 - sA * hd + cA * (hd * 0.55);
        const rx = x1 - cA * hd + sA * (hd * 0.55), ry = y1 - sA * hd - cA * (hd * 0.55);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.setLineDash([1.8 * iz, 1.9 * iz]); ctx.strokeStyle = 'rgba(15,23,42,0.20)'; ctx.lineWidth = 0.9 * iz;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.strokeStyle = 'rgba(56,189,248,0.58)'; ctx.lineWidth = 0.6 * iz;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(15,23,42,0.22)'; ctx.lineWidth = 0.9 * iz;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x1, y1); ctx.lineTo(rx, ry); ctx.stroke();
        ctx.strokeStyle = 'rgba(56,189,248,0.62)'; ctx.lineWidth = 0.6 * iz;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x1, y1); ctx.lineTo(rx, ry); ctx.stroke();
      });
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(p.delete.x, p.delete.y, hr, 0, Math.PI * 2); ctx.fillStyle = '#ef4444'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(0.8 * iz, hr * 0.17); ctx.beginPath(); ctx.moveTo(p.delete.x - arm, p.delete.y - arm); ctx.lineTo(p.delete.x + arm, p.delete.y + arm); ctx.moveTo(p.delete.x + arm, p.delete.y - arm); ctx.lineTo(p.delete.x - arm, p.delete.y + arm); ctx.stroke();
    if (p.bend) { if (Math.hypot(p.bend.x - p.bendOrigin.x, p.bend.y - p.bendOrigin.y) > 2 * iz) { ctx.save(); ctx.strokeStyle = 'rgba(16,185,129,0.72)'; ctx.lineWidth = 1.1 * iz; ctx.setLineDash([2.5 * iz, 2 * iz]); ctx.beginPath(); ctx.moveTo(p.bendOrigin.x, p.bendOrigin.y); ctx.lineTo(p.bend.x, p.bend.y); ctx.stroke(); ctx.restore(); } ctx.beginPath(); ctx.arc(p.bend.x, p.bend.y, Math.max(3.6 * iz, hr * 0.92), 0, Math.PI * 2); ctx.fillStyle = '#10b981'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.beginPath(); ctx.arc(p.bend.x, p.bend.y, hr * 0.28, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
    if (p.handle3d) { ctx.save(); ctx.strokeStyle = 'rgba(16,185,129,0.75)'; ctx.lineWidth = 1.15 * iz; ctx.setLineDash([2.5 * iz, 2 * iz]); ctx.beginPath(); ctx.moveTo(p.origin3d.x, p.origin3d.y); ctx.lineTo(p.handle3d.x, p.handle3d.y); ctx.stroke(); ctx.setLineDash([]); const r3 = Math.max(4.8 * iz, hr * 0.96); ctx.beginPath(); ctx.arc(p.handle3d.x, p.handle3d.y, r3, 0, Math.PI * 2); ctx.fillStyle = '#10b981'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = bdW; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '900 ' + (r3 * 0.85).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('3D', p.handle3d.x, p.handle3d.y + r3 * 0.05); ctx.restore(); }
    if (it.kind === 'text' && curveEditId === it.id) {
      const cDots = getCurveDotsStage(it);
      if (cDots.length) {
        const span = cDots[0].spanW, isVert = !!cDots[0].isVert, lut = buildTextCurveLUT(it.curvePts, span), bdC = 1.6 * iz;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const ki = Math.round((i / 40) * 64);
          const lx = isVert ? lut.ys[ki] : lut.xs[ki], ly = isVert ? lut.xs[ki] : lut.ys[ki];
          const sp = itemLocalToStage(lx, ly, p.origCx, p.origCy, p.rotRad);
          if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
        }
        ctx.strokeStyle = 'rgba(16,185,129,0.78)'; ctx.lineWidth = 1.4 * iz; ctx.setLineDash([3.5 * iz, 2.5 * iz]); ctx.stroke(); ctx.setLineDash([]);
        const dr = Math.max(5.5 * iz, Math.min(9.5 * iz, hr));
        cDots.forEach((cd) => {
          if (Math.hypot(cd.x - cd.rawX, cd.y - cd.rawY) > 3 * iz) {
            ctx.beginPath(); ctx.moveTo(cd.rawX, cd.rawY); ctx.lineTo(cd.x, cd.y);
            ctx.strokeStyle = 'rgba(16,185,129,0.52)'; ctx.lineWidth = 1.0 * iz; ctx.setLineDash([2 * iz, 2 * iz]); ctx.stroke(); ctx.setLineDash([]);
          }
          const act = drag && drag.kind === 'curvePt' && drag.idx === cd.idx;
          ctx.beginPath(); ctx.arc(cd.x, cd.y, act ? dr * 1.18 : dr, 0, Math.PI * 2);
          ctx.fillStyle = act ? '#059669' : '#10b981'; ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = bdC; ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + (dr * 1.08).toFixed(1) + 'px -apple-system,sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(cd.idx + 1), cd.x, cd.y + dr * 0.04);
        });
        ctx.restore();
      }
    }
    if (liveResizeBadge && drag && drag.kind === 'resize' && drag.id === it.id) { const bw = 48 * iz, bh = 19 * iz, bx = Math.max(4 * iz, Math.min(stageW - bw - 4 * iz, p.resize.x - bw * 0.5)), by = Math.min(stageH - bh - 4 * iz, p.resize.y + hr + 5 * iz); drawRoundRectPath(ctx, bx, by, bw, bh, 99 * iz); ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.fill(); ctx.strokeStyle = 'rgba(56,189,248,0.85)'; ctx.lineWidth = 1 * iz; ctx.stroke(); ctx.fillStyle = '#f8fafc'; ctx.font = '800 ' + (10 * iz).toFixed(1) + 'px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(liveResizeBadge, bx + bw * 0.5, by + bh * 0.5 + 0.5 * iz); }
    ctx.restore();
  }
  function drawCropOverlay() {
    const cr = (filterCfg.geo && filterCfg.geo.cropRect) || { x: 0, y: 0, w: 1, h: 1 };
    const cx = imgRect.x + cr.x * imgRect.w, cy = imgRect.y + cr.y * imgRect.h, cw = cr.w * imgRect.w, ch = cr.h * imgRect.h;
    const iz = 1 / Math.max(1, drawView.zoom || 1);
    ctx.save(); ctx.fillStyle = 'rgba(15,23,42,0.58)'; ctx.beginPath(); ctx.rect(imgRect.x, imgRect.y, imgRect.w, imgRect.h); ctx.rect(cx, cy, cw, ch); ctx.fill('evenodd');
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2 * iz; ctx.strokeRect(cx, cy, cw, ch);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1 * iz; ctx.setLineDash([3 * iz, 3 * iz]);
    ctx.beginPath(); ctx.moveTo(cx + cw / 3, cy); ctx.lineTo(cx + cw / 3, cy + ch); ctx.moveTo(cx + (cw * 2) / 3, cy); ctx.lineTo(cx + (cw * 2) / 3, cy + ch); ctx.moveTo(cx, cy + ch / 3); ctx.lineTo(cx + cw, cy + ch / 3); ctx.moveTo(cx, cy + (ch * 2) / 3); ctx.lineTo(cx + cw, cy + (ch * 2) / 3); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#facc15'; [[cx, cy], [cx + cw, cy], [cx, cy + ch], [cx + cw, cy + ch]].forEach(([hx, hy]) => { ctx.beginPath(); ctx.arc(hx, hy, 6.5 * iz, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5 * iz; ctx.stroke(); });
    ctx.restore();
  }

  function draw() {
    if (!ctx || !canvas) return;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, stageW, stageH);
    if (baseCanvas && baseW > 0 && baseH > 0) {
      const dRect = getViewImgRect(), zoomed = isViewZoomed();
      if (zoomed) { ctx.save(); ctx.translate(dRect.x, dRect.y); ctx.scale(dRect.w / Math.max(1, imgRect.w), dRect.h / Math.max(1, imgRect.h)); ctx.translate(-imgRect.x, -imgRect.y); }
      const skipOuterRound = frameBorder.style === 'shadowCard' || (frameBorder.style === 'round' && frameBorder.roundShape === 'circle');
      const rVal = (!compareOrig && !skipOuterRound) ? (Number(frameBorder.radius) || (frameBorder.style === 'round' ? 18 : 0)) : 0;
      const isRound = rVal > 0, rPx = isRound ? Math.min(imgRect.w, imgRect.h) * 0.5 * (Math.min(50, rVal) / 50) : 0;

      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12;
      if (isRound) {
        if (frameBorder.style === 'round' && frameBorder.roundBgMode === 'color') { ctx.fillStyle = frameBorder.bgColor || '#ffffff'; ctx.fillRect(imgRect.x, imgRect.y, imgRect.w, imgRect.h); }
        else { drawRoundRectPath(ctx, imgRect.x, imgRect.y, imgRect.w, imgRect.h, rPx); ctx.fillStyle = 'rgba(255,255,255,0.02)'; ctx.fill(); }
      } else { ctx.fillStyle = 'rgba(255,255,255,0.02)'; ctx.fillRect(imgRect.x, imgRect.y, imgRect.w, imgRect.h); }
      ctx.restore();

      ctx.save();
      if (isRound) drawRoundRectPath(ctx, imgRect.x, imgRect.y, imgRect.w, imgRect.h, rPx);
      else { ctx.beginPath(); ctx.rect(imgRect.x, imgRect.y, imgRect.w, imgRect.h); }
      ctx.clip(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      if (baseHasAlpha || (frameBorder && frameBorder.roundBgMode === 'transparent' && frameBorder.style === 'round')) { const cs = 10; ctx.fillStyle = '#f8fafc'; ctx.fillRect(imgRect.x, imgRect.y, imgRect.w, imgRect.h); ctx.fillStyle = '#e2e8f0'; for (let py = imgRect.y; py < imgRect.y + imgRect.h; py += cs) for (let px = imgRect.x + (((Math.floor((py - imgRect.y) / cs)) % 2) ? cs : 0); px < imgRect.x + imgRect.w; px += cs * 2) ctx.fillRect(px, py, cs, cs); }
      const srcDraw = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas;
      const hasPost = !compareOrig && window.ProEffects && window.ProEffects.hasPostDecorActive && window.ProEffects.hasPostDecorActive(filterCfg);
      const needOffscreen = hasPost || (!compareOrig && frameBorder.style === 'pattern' && frameBorder.patKind === 'stamp');
      const bdNoStamp = Object.assign({}, frameBorder, { stampPos: 'none' });

      if (needOffscreen) {
        const pw = Math.max(16, Math.round(imgRect.w * dpr)), ph = Math.max(16, Math.round(imgRect.h * dpr));
        if (!postScratch) postScratch = document.createElement('canvas');
        if (postScratch.width !== pw || postScratch.height !== ph) { postScratch.width = pw; postScratch.height = ph; }
        const pctx = postScratch.getContext('2d'); pctx.clearRect(0, 0, pw, ph); pctx.imageSmoothingEnabled = true; pctx.imageSmoothingQuality = 'high';
        if (window.ProEffects && window.ProEffects.renderPhotoWithBorder) window.ProEffects.renderPhotoWithBorder(pctx, srcDraw, bdNoStamp, 0, 0, pw, ph, { isPng: false, blinkPhase });
        else pctx.drawImage(srcDraw, 0, 0, pw, ph);
        drawAllDrawLayersOnCtx(pctx, 0, 0, pw, ph);
        for (let i = 0; i < items.length; i++) renderItemToCtx(pctx, items[i], 0, 0, pw, ph, true, srcDraw);
        if (hasPost) window.ProEffects.applyPostDecor(postScratch, filterCfg, true);
        ctx.drawImage(postScratch, imgRect.x, imgRect.y, imgRect.w, imgRect.h);
      } else if (!compareOrig && window.ProEffects && window.ProEffects.renderPhotoWithBorder) {
        window.ProEffects.renderPhotoWithBorder(ctx, srcDraw, bdNoStamp, imgRect.x, imgRect.y, imgRect.w, imgRect.h, { isPng: false, blinkPhase });
        drawAllDrawLayersOnCtx(ctx, imgRect.x, imgRect.y, imgRect.w, imgRect.h);
        for (let i = 0; i < items.length; i++) renderItemToCtx(ctx, items[i], imgRect.x, imgRect.y, imgRect.w, imgRect.h, true, srcDraw);
      } else {
        ctx.drawImage(srcDraw, imgRect.x, imgRect.y, imgRect.w, imgRect.h);
      }

      const gIz = 1 / Math.max(1, drawView.zoom || 1);
      if (!compareOrig && canvasMode.mode === 'rotate') {
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.52)'; ctx.lineWidth = 1 * gIz; ctx.setLineDash([4 * gIz, 3 * gIz]);
        for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(imgRect.x + (imgRect.w * k) / 4, imgRect.y); ctx.lineTo(imgRect.x + (imgRect.w * k) / 4, imgRect.y + imgRect.h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(imgRect.x, imgRect.y + (imgRect.h * k) / 4); ctx.lineTo(imgRect.x + imgRect.w, imgRect.y + (imgRect.h * k) / 4); ctx.stroke(); }
        ctx.restore();
      }
      if (!compareOrig && docGuideMode > 0) {
        const isPort = imgRect.h >= imgRect.w;
        const pagePtH = (outputMeta && outputMeta.mmH > 0) ? ((outputMeta.mmH / 25.4) * 72) : (isPort ? 841.89 : 595.28);
        const stepY = Math.max(3, imgRect.h * (16 / Math.max(100, pagePtH)));
        const mx = imgRect.w * (docGuideMode === 3 ? 0.115 : 0);
        const myT = imgRect.h * (docGuideMode === 3 ? 0.10 : 0);
        const myB = imgRect.h * (docGuideMode === 3 ? 0.085 : 0);
        const x0 = imgRect.x + mx, x1 = imgRect.x + imgRect.w - mx;
        const y0 = imgRect.y + myT, y1 = imgRect.y + imgRect.h - myB;
        const zNow = Math.max(1, drawView.zoom || 1);
        const lineAlpha = Math.min(0.28, 0.14 + (zNow - 1) * 0.03);
        ctx.save(); ctx.lineWidth = Math.max(0.42, 0.65 * gIz);
        if (docGuideMode === 3) {
          ctx.strokeStyle = 'rgba(100,116,139,' + Math.min(0.38, lineAlpha + 0.10).toFixed(3) + ')';
          ctx.setLineDash([2.8 * gIz, 2.6 * gIz]);
          ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        }
        ctx.strokeStyle = 'rgba(100,116,139,' + lineAlpha.toFixed(3) + ')';
        ctx.setLineDash([2.2 * gIz, 2.6 * gIz]); ctx.beginPath();
        for (let gy = y0 + stepY; gy < y1 - 1; gy += stepY) { ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); }
        if (docGuideMode === 2) {
          for (let gx = x0 + stepY; gx < x1 - 1; gx += stepY) { ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); }
        }
        ctx.stroke();
        if (docGuideMode === 3 && (y1 - y0) > 20) {
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(100,116,139,' + Math.min(0.68, lineAlpha + 0.30).toFixed(3) + ')';
          ctx.font = '700 ' + (7.5 * gIz).toFixed(1) + 'px -apple-system,sans-serif';
          ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
          ctx.fillText('HWP 10pt·160%', x0 + 2 * gIz, y0 - 2 * gIz);
        }
        ctx.restore();
      }
      for (let i = 0; i < snapLines.length; i++) {
        ctx.save(); ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.4 * gIz; ctx.setLineDash([4 * gIz, 3 * gIz]); ctx.beginPath();
        if (snapLines[i] === 'v') { ctx.moveTo(imgRect.x + imgRect.w * 0.5, imgRect.y); ctx.lineTo(imgRect.x + imgRect.w * 0.5, imgRect.y + imgRect.h); }
        else { ctx.moveTo(imgRect.x, imgRect.y + imgRect.h * 0.5); ctx.lineTo(imgRect.x + imgRect.w, imgRect.y + imgRect.h * 0.5); }
        ctx.stroke(); ctx.restore();
      }
      if (!compareOrig) drawCutoutOverlay();
      ctx.restore();

      if (!compareOrig && canvasMode.mode === 'crop' && !cropApplied) drawCropOverlay();
      if (compareOrig) {
        ctx.save(); drawRoundRectPath(ctx, imgRect.x + 6, imgRect.y + 6, 62, 20, 99);
        ctx.fillStyle = 'rgba(15,23,42,0.82)'; ctx.fill(); ctx.fillStyle = '#fef08a';
        ctx.font = '800 10.5px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('원본 비교', imgRect.x + 37, imgRect.y + 16.5); ctx.restore();
      } else if (canvasMode.mode !== 'crop' && canvasMode.mode !== 'filterBrush' && canvasMode.mode !== 'fxBrush' && canvasMode.mode !== 'draw') {
        const sel = items.find((x) => x.id === selectedId);
        if (sel) drawSelectionUI(sel);
      }
      if (zoomed) ctx.restore();

      if (!compareOrig && canvasMode.mode === 'draw' && window.DrawEngine && drawCursor.visible) {
        const isCutFree = canvasMode.drawTool === 'cut' && cutState && cutState.shape === 'free' && cutState.phase === 'freeDraw';
        if (canvasMode.drawTool !== 'cut' || isCutFree) {
          const drNow = getViewImgRect(), szN = window.DrawEngine.sliderToSizeNorm(canvasMode.drawSize || 12);
          window.DrawEngine.drawCursorOverlay(ctx, { visible: true, tool: canvasMode.drawTool || 'pen', variant: canvasMode.drawVariant, hand: canvasMode.drawHand || 'right', pencilMode: !!canvasMode.pencilMode, stageW, stageH, tipX: drawCursor.tipX, tipY: drawCursor.tipY, padX: drawCursor.padX, padY: drawCursor.padY, sizePx: canvasMode.drawSize || 12, color: canvasMode.drawColor || '#ef4444', drawing: drawCursor.drawing, moving: drawCursor.moving, pickColor: drawCursor.pickColor, previewBrushPx: szN * Math.min(drNow.w, drNow.h) });
        }
      }
      if (zoomed && !compareOrig) {
        const zTxt = drawView.zoom.toFixed(1) + 'x', mmTxt = formatOutputMmLabel();
        ctx.save();
        ctx.font = '800 9.5px monospace'; const zw = Math.ceil(ctx.measureText(zTxt).width);
        ctx.font = '600 8.8px monospace'; const mw = mmTxt ? Math.ceil(ctx.measureText(mmTxt).width) : 0;
        const pillW = mmTxt ? (zw + mw + 19) : (zw + 14);
        drawRoundRectPath(ctx, 6, 6, pillW, 18, 99); ctx.fillStyle = 'rgba(15,23,42,0.72)'; ctx.fill();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = '800 9.5px monospace'; ctx.fillStyle = '#e2e8f0'; ctx.fillText(zTxt, 13, 15.5);
        if (mmTxt) { ctx.font = '600 8.8px monospace'; ctx.fillStyle = 'rgba(226,232,240,0.48)'; ctx.fillText(mmTxt, 13 + zw + 5, 15.5); }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function toItemLocal(pt, it) { const vx = pt.x - (imgRect.x + it.x * imgRect.w), vy = pt.y - (imgRect.y + it.y * imgRect.h), rad = (-(it.rot || 0) * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad); return { lx: vx * c - vy * s, ly: vx * s + vy * c }; }
  function hitTestHandles(pt, it) {
    const p = getHandlePtsStage(it), hitR = HANDLE_HIT / Math.max(1, drawView.zoom || 1);
    const check = (k) => p[k] && Math.hypot(pt.x - p[k].x, pt.y - p[k].y) <= hitR;
    if (check('bend')) return 'bend'; if (check('handle3d')) return 'handle3d'; if (check('editText')) return 'editText'; if (check('arrowStyle')) return 'arrowStyle'; if (check('arrowSize')) return 'arrowSize'; if (check('arrowThick')) return 'arrowThick';
    if (check('fillPhoto')) return 'fillPhoto'; if (check('flipDir')) return 'flipDir'; if (check('dupC')) return 'dupC'; if (check('delete')) return 'delete'; if (check('resize')) return 'resize'; if (check('rotate')) return 'rotate';
    return null;
  }
  function hitTestItem(pt) {
    const iz = 1 / Math.max(1, drawView.zoom || 1);
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i], box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h), { lx, ly } = toItemLocal(pt, it);
      if (Math.abs(lx) <= box.w * 0.5 + 10 * iz && Math.abs(ly) <= box.h * 0.5 + 10 * iz) return it;
      if (hasCurveActive(it)) {
        const isVert = isVertTextCurve(it, box);
        const span = isVert ? Math.max(box.rich.totalH, box.h * 0.85, 24) : Math.max(box.rich.maxW, box.w * 0.85, 24);
        const lut = buildTextCurveLUT(it.curvePts, span);
        const hitPad = Math.max(18 * iz, (isVert ? box.w : box.h) * 0.58);
        for (let k = 0; k <= 16; k++) {
          const ki = k * 4, cxL = isVert ? lut.ys[ki] : lut.xs[ki], cyL = isVert ? lut.xs[ki] : lut.ys[ki];
          if (Math.hypot(lx - cxL, ly - cyL) <= hitPad) return it;
        }
      }
      if (isBendableArrow(it)) { const g = getArrowCurveGeom(it, box); for (let k = 0; k <= 12; k++) { const sp = evalArrowSplineAt(g, k / 12); if (Math.hypot(lx - sp.x, ly - sp.y) <= 16 * iz) return it; } }
    }
    return null;
  }
  function getItemScreenBox(id) {
    const it = items.find((x) => x.id === (id || selectedId)); if (!it || !ctx) return null;
    const vr = getViewImgRect(), box = measureItemBoxPx(ctx, it, vr.w, vr.h);
    const refMin = Math.min(vr.w, vr.h);
    return { cx: vr.x + it.x * vr.w, cy: vr.y + it.y * vr.h, w: box.w, h: box.h, padX: box.padX || 0, padY: box.padY || 0, maxTextW: box.maxTextW || (vr.w * 0.84), refMin, zoom: drawView.zoom || 1, rot: it.rot || 0, imgRect: Object.assign({}, vr), stageW, stageH };
  }
  const getLocalPt = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const toNormPt = (pt) => ({ x: Math.max(0, Math.min(1, (pt.x - imgRect.x) / Math.max(1, imgRect.w))), y: Math.max(0, Math.min(1, (pt.y - imgRect.y) / Math.max(1, imgRect.h))) });
  const notifyChange = (emit) => { if (onChangeCb) onChangeCb(cloneItems(items), cloneBorder(frameBorder), cloneFilter(filterCfg), !!emit); };
  const notifySelect = () => { const s = items.find((x) => x.id === selectedId) || null; if (onSelectCb) onSelectCb(s ? cloneItems([s])[0] : null); };
  function blockPinchCollision(e) { if (e.type === 'gesturestart' || e.type === 'gesturechange' || (e.touches && e.touches.length >= 2)) e.preventDefault(); }
  function syncAutoNumTpl(it) { if (it && it.isAutoNum) lastAutoNumTpl = cloneItems([it])[0]; }
  function flipSelectedAsym() {
    const it = items.find((x) => x.id === selectedId); if (!it || !isAsymShape(it)) return false;
    compareOrig = false; pushUndo();
    if (TAIL_SHAPES.has(it.shape)) { const dirs = ['bottom', 'left', 'top', 'right']; it.tailDir = dirs[(dirs.indexOf(it.tailDir || 'bottom') + 1) % 4]; }
    else { let nr = (Math.round((it.rot || 0) / 90) * 90 + 90); nr = ((nr + 180) % 360 + 360) % 360 - 180; it.rot = nr === -180 ? 180 : nr; }
    notifySelect(); notifyChange(true); requestDraw(); return true;
  }

  function onCanvasClick() { if (!pendingPhotoItem) return; const target = pendingPhotoItem; pendingPhotoItem = null; if (onShapePhotoCb) onShapePhotoCb(target); }

  function releasePtr(pid) {
    stagePointers.delete(pid);
    if (canvas && pid != null) { try { canvas.releasePointerCapture(pid); } catch (_) {} }
  }
  function cancelDupHold() {
    if (dupHoldRaf) { cancelAnimationFrame(dupHoldRaf); dupHoldRaf = 0; }
    dupHold = null;
  }
  function startDupHold(itemId, pid, x, y) {
    cancelDupHold();
    dupHold = { id: itemId, pid, x, y, startT: performance.now(), prog: 0 };
    const DUR = 420;
    const tick = (now) => {
      if (!dupHold || dupHold.id !== itemId || dupHold.pid !== pid) { dupHoldRaf = 0; return; }
      const p = Math.min(1, (now - dupHold.startT) / DUR);
      dupHold.prog = p; requestDraw();
      if (p >= 1) {
        const donePid = dupHold.pid; cancelDupHold(); releasePtr(donePid);
        if (navigator.vibrate) { try { navigator.vibrate(18); } catch (_) {} }
        const copied = duplicateSelected();
        if (copied && onToastCb) onToastCb('복제 완료');
        return;
      }
      dupHoldRaf = requestAnimationFrame(tick);
    };
    dupHoldRaf = requestAnimationFrame(tick);
  }
  function clearAllPointers() {
    cancelDupHold(); clearPendingTouch(); preDragCursor = null; stabPt = null;
    if (canvas && stagePointers.size) { stagePointers.forEach((_, pid) => { try { canvas.releasePointerCapture(pid); } catch (__) {} }); }
    stagePointers.clear(); stagePinch = null; drag = null; liveResizeBadge = '';
    if (drawCursor) { drawCursor.drawing = false; drawCursor.moving = false; }
  }
  function beginUniversalPinch() {
    cancelDupHold(); clearPendingTouch(); stopViewAnim();
    const now = performance.now();
    if (preDragCursor && (now - preDragCursor.ts) < 280) {
      drawCursor.tipX = preDragCursor.tipX; drawCursor.tipY = preDragCursor.tipY;
      drawCursor.padX = preDragCursor.padX; drawCursor.padY = preDragCursor.padY;
    }
    preDragCursor = null;
    if (activeDrawStroke) {
      const curLy = getActiveDrawLayerObj(false);
      const isShort = activeDrawStroke.pts.length <= 10 || (drag && (now - (drag.startT || 0)) < 200);
      if (isShort && curLy && Array.isArray(curLy.ops)) { curLy.ops.pop(); if (undoStack.length) undoStack.pop(); rebuildDrawLayer(); }
      else commitLiveStrokeToLayer(activeDrawStroke);
      activeDrawStroke = null;
    }
    if (drag && drag.kind === 'move' && drag.id && (now - (drag.startT || 0)) < 240) {
      const mit = items.find((x) => x.id === drag.id);
      if (mit) { mit.x = drag.origX; mit.y = drag.origY; }
      if (undoStack.length) undoStack.pop();
    } else if (drag && !drag.moved && drag.kind !== 'stagePan' && drag.kind !== 'drawMove' && drag.kind !== 'cutMove' && drag.kind !== 'cutVtx' && drag.kind !== 'cutResize' && drag.kind !== 'cutRotate' && drag.kind !== 'cutFree' && drag.kind !== 'cropTapOut' && undoStack.length) undoStack.pop();
    drag = null; stabPt = null; drawCursor.drawing = false; drawCursor.moving = false;
    const arr = Array.from(stagePointers.values());
    const dist = Math.max(12, Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y));
    stagePinch = {
      startDist: dist, lastDist: dist, lastT: now, shrinkVel: 0,
      startMidX: (arr[0].x + arr[1].x) * 0.5, startMidY: (arr[0].y + arr[1].y) * 0.5,
      startZoom: drawView.zoom, startPanX: drawView.panX, startPanY: drawView.panY
    };
    requestDraw();
  }

  function handleCutPointerDown(e, pt, vpt) {
    const cs = cutState;
    if (!cs) { initCutSelection('rect', canvasMode.cutMode || 'keep'); return; }
    const np = toNormPt(vpt), hitTol = HANDLE_HIT / Math.max(1, drawView.zoom || 1);

    if (cs.shape === 'free' && cs.phase === 'freeDraw') {
      const isPencil = !!canvasMode.pencilMode || e.pointerType === 'pen';
      const hand = canvasMode.drawHand || 'right', isTouchPtr = (e.pointerType === 'touch');
      let ox = 0, oy = 0;
      if (!isPencil) {
        const isDirect = (hand === 'direct');
        const mp = getCurMovePad(hand), cp = getClampedTouchPad();
        const dMove = mp ? Math.hypot(pt.x - mp.x, pt.y - mp.y) : 999;
        const dPad = (!isDirect && drawCursor.visible) ? Math.hypot(pt.x - cp.x, pt.y - cp.y) : 999;
        if (dMove <= 24 && (isDirect || dMove < dPad)) {
          drawCursor.visible = true; drawCursor.drawing = false; drawCursor.moving = true;
          drag = { kind: 'drawMove', pointerId: e.pointerId, byMovePad: true, startX: pt.x, startY: pt.y, startPadX: drawCursor.padX, startPadY: drawCursor.padY, startTipX: drawCursor.tipX, startTipY: drawCursor.tipY, hand };
          requestDraw(); return;
        }
        const hitPad = !isDirect && dPad <= 34;
        if (!isDirect && !hitPad) {
          const hitEmoji = drawCursor.visible && Math.hypot(pt.x - drawCursor.tipX, pt.y - drawCursor.tipY) <= 34;
          const eox = hitEmoji ? (drawCursor.tipX - pt.x) : 0, eoy = hitEmoji ? (drawCursor.tipY - pt.y) : 0;
          const tipX = pt.x + eox, tipY = pt.y + eoy, pad = window.DrawEngine.tipToPad(tipX, tipY, hand, true, false);
          drawCursor.visible = true; drawCursor.drawing = false; drawCursor.moving = true;
          drawCursor.tipX = tipX; drawCursor.tipY = tipY; drawCursor.padX = pad.x; drawCursor.padY = pad.y;
          drag = { kind: 'drawMove', pointerId: e.pointerId, ox: eox, oy: eoy, hand };
          requestDraw(); return;
        }
        if (hitPad) { ox = drawCursor.padX - pt.x; oy = drawCursor.padY - pt.y; }
      }
      const padX = pt.x + ox, padY = pt.y + oy, tip = window.DrawEngine.padToTip(padX, padY, hand, isTouchPtr, isPencil);
      stabPt = { x: tip.x, y: tip.y };
      drawCursor.visible = true; drawCursor.padX = padX; drawCursor.padY = padY; drawCursor.tipX = tip.x; drawCursor.tipY = tip.y; drawCursor.drawing = true; drawCursor.moving = false;
      const fnp = screenToDrawNorm(tip);
      cs.pts = [{ x: fnp.x, y: fnp.y }];
      drag = { kind: 'cutFree', pointerId: e.pointerId, ox, oy, hand, isTouch: isTouchPtr, isPencil, closed: false };
      requestDraw(); return;
    }

    const lay = getCutHandleLayout(cs);
    if (lay) {
      const hitH = (hp) => hp && Math.hypot(vpt.x - hp.x, vpt.y - hp.y) <= hitTol;
      if (hitH(lay.confirm)) { releasePtr(e.pointerId); if (commitCutout(false) && onToastCb) onToastCb('오리기 적용 완료'); return; }
      if (hitH(lay.del)) { releasePtr(e.pointerId); commitCutout(true); if (onToastCb) onToastCb('선택 조각 삭제 완료 (↩️로 복구 가능)'); return; }
      if (hitH(lay.copy)) { releasePtr(e.pointerId); duplicateCutPiece(); return; }
      if (hitH(lay.rotate)) {
        enterCutFloating();
        const scx = imgRect.x + (cs.cx + cs.dx) * imgRect.w, scy = imgRect.y + (cs.cy + cs.dy) * imgRect.h;
        drag = { kind: 'cutRotate', pointerId: e.pointerId, cx: scx, cy: scy, startAng: Math.atan2(vpt.y - scy, vpt.x - scx), startRot: Number(cs.rot) || 0 };
        return;
      }
      if (hitH(lay.resize)) {
        if (cs.phase === 'edit' && cs.shape === 'rect') {
          drag = { kind: 'cutVtx', pointerId: e.pointerId, idx: 2, isRect: true };
          return;
        }
        enterCutFloating();
        const scx = imgRect.x + (cs.cx + cs.dx) * imgRect.w, scy = imgRect.y + (cs.cy + cs.dy) * imgRect.h;
        drag = { kind: 'cutResize', pointerId: e.pointerId, cx: scx, cy: scy, startDist: Math.max(12, Math.hypot(vpt.x - scx, vpt.y - scy)), startScale: cs.scale || 1 };
        return;
      }
    }

    if (cs.phase === 'floating') {
      const tStagePts = lay ? lay.tPts : getCutTransformedStagePts(cs);
      if (pointInPoly(vpt.x, vpt.y, tStagePts)) {
        drag = { kind: 'cutMove', pointerId: e.pointerId, startNx: np.x, startNy: np.y, origDx: cs.dx, origDy: cs.dy };
        return;
      }
      commitCutout(false);
      return;
    }

    if (cs.phase === 'edit') {
      if (cs.shape === 'poly') {
        for (let i = 0; i < cs.pts.length; i++) {
          const sx = imgRect.x + cs.pts[i].x * imgRect.w, sy = imgRect.y + cs.pts[i].y * imgRect.h;
          if (Math.hypot(vpt.x - sx, vpt.y - sy) <= hitTol) { drag = { kind: 'cutVtx', pointerId: e.pointerId, idx: i, isRect: false }; return; }
        }
        if (cs.pts.length < 16) {
          for (let i = 0; i < cs.pts.length; i++) {
            const a = cs.pts[i], b = cs.pts[(i + 1) % cs.pts.length];
            const mx = imgRect.x + (a.x + b.x) * 0.5 * imgRect.w, my = imgRect.y + (a.y + b.y) * 0.5 * imgRect.h;
            if (Math.hypot(vpt.x - mx, vpt.y - my) <= hitTol * 0.85) {
              cs.pts.splice(i + 1, 0, { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
              drag = { kind: 'cutVtx', pointerId: e.pointerId, idx: i + 1, isRect: false };
              requestDraw(); return;
            }
          }
        }
      }
      if (cs.pts.length >= 3 && pointInPoly(np.x, np.y, cs.pts)) {
        enterCutFloating();
        drag = { kind: 'cutMove', pointerId: e.pointerId, startNx: np.x, startNy: np.y, origDx: 0, origDy: 0 };
        requestDraw(); return;
      }
      if (cs.shape === 'rect') {
        cs.pts = [{ x: np.x, y: np.y }, { x: np.x, y: np.y }, { x: np.x, y: np.y }, { x: np.x, y: np.y }];
        drag = { kind: 'cutRectNew', pointerId: e.pointerId, sx: np.x, sy: np.y };
        requestDraw(); return;
      }
      if (cs.shape === 'free') { initCutSelection('free', cs.mode); return; }
    }
  }

  function onPointerDown(e) {
    if (!ready || !baseCanvas || compareOrig) return;
    if (e.pointerType === 'pen') triggerActivePenAutoOn();
    if (e.pointerType === 'touch') {
      if (hasActivePenPtr()) return;
      if (canvasMode.pencilMode && Math.max(Number(e.width) || 0, Number(e.height) || 0) > 44) return;
    }
    const pt = getLocalPt(e), vpt = screenToViewStage(pt);
    pendingPhotoItem = null;
    if (stagePointers.size === 0 && canvasMode.mode !== 'filterBrush' && canvasMode.mode !== 'fxBrush' && canvasMode.mode !== 'crop' && canvasMode.mode !== 'draw') {
      const selPre = items.find((x) => x.id === selectedId);
      if (selPre && hitTestHandles(vpt, selPre) === 'fillPhoto') { pendingPhotoItem = cloneItems([selPre])[0]; return; }
    }
    if (e.pointerType === 'mouse' && stagePointers.size > 0) clearAllPointers();
    e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    stagePointers.set(e.pointerId, { x: pt.x, y: pt.y, type: e.pointerType || 'touch' });
    if (stagePointers.size === 2) {
      if (canvasMode.zoomLock && (canvasMode.mode === 'draw' || canvasMode.pencilMode)) { releasePtr(e.pointerId); return; }
      beginUniversalPinch(); return;
    }
    if (stagePointers.size > 2) { releasePtr(e.pointerId); return; }

    if (canvasMode.mode === 'draw' && window.DrawEngine) {
      const tool = canvasMode.drawTool || 'pen';
      if (tool === 'cut') { handleCutPointerDown(e, pt, vpt); return; }
      const isPencil = !!canvasMode.pencilMode || e.pointerType === 'pen';
      const hand = canvasMode.drawHand || 'right', isTouchPtr = (e.pointerType === 'touch');
      const variant = canvasMode.drawVariant != null ? Number(canvasMode.drawVariant) : window.DrawEngine.getDefaultVariant(tool);
      preDragCursor = { tipX: drawCursor.tipX, tipY: drawCursor.tipY, padX: drawCursor.padX, padY: drawCursor.padY, ts: performance.now() };
      const beginDrawExec = (ox, oy) => {
        const padX = pt.x + ox, padY = pt.y + oy, tip = window.DrawEngine.padToTip(padX, padY, hand, isTouchPtr, isPencil);
        stabPt = { x: tip.x, y: tip.y };
        drawCursor.visible = true; drawCursor.padX = padX; drawCursor.padY = padY; drawCursor.tipX = tip.x; drawCursor.tipY = tip.y; drawCursor.drawing = true; drawCursor.moving = false;
        const np = screenToDrawNorm(tip), srcBg = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas;
        if (tool === 'eyedropper') {
          const rad = window.DrawEngine.getVariantMeta('eyedropper', variant).radius || 0;
          drawCursor.pickColor = window.DrawEngine.sampleColorAt(srcBg, getVisibleLayerEntries(), np.x, np.y, rad);
          drag = { kind: 'drawPick', pointerId: e.pointerId, ox, oy, hand, isTouch: isTouchPtr, isPencil, sampleRad: rad, startT: performance.now() };
          requestDraw(); return;
        }
        if (tool === 'fill') {
          drag = { kind: 'drawFill', pointerId: e.pointerId, ox, oy, hand, isTouch: isTouchPtr, isPencil, variant, startT: performance.now() };
          requestDraw(); return;
        }
        pushUndo();
        const activeLy = getActiveDrawLayerObj(true);
        if (activeLy.visible === false) activeLy.visible = true;
        syncSideLayerTabs();
        const p0 = readPressure(e);
        const firstPt = p0 > 0 ? { x: np.x, y: np.y, v: 0, p: p0 } : { x: np.x, y: np.y, v: 0 };
        const stroke = { type: 'stroke', tool, variant, color: canvasMode.drawColor || '#ef4444', size: window.DrawEngine.sliderToSizeNorm(canvasMode.drawSize || 12), opacity: canvasMode.drawOpacity != null ? canvasMode.drawOpacity : 100, pts: [firstPt] };
        activeLy.ops.push(stroke); activeDrawStroke = stroke;
        const dims = ensureDrawCanvases(srcBg, activeLy.id);
        if (dims && dims.lc) {
          clearLiveStrokeCanvas();
          const tCtx = (tool === 'eraser') ? dims.lc.getContext('2d') : liveStrokeCanvas.getContext('2d');
          window.DrawEngine.renderStrokeSegment(tCtx, stroke, 0, dims.lw, dims.lh, tool === 'highlighter');
        }
        drag = { kind: 'drawStroke', pointerId: e.pointerId, ox, oy, hand, isTouch: isTouchPtr, isPencil, layerId: activeLy.id, lastX: tip.x, lastY: tip.y, lastT: performance.now(), startT: performance.now(), moved: true };
        requestDraw();
      };
      if (isPencil) {
        if (isTouchPtr && !canvasMode.zoomLock) {
          clearPendingTouch();
          pendingTouch = { pointerId: e.pointerId, startX: pt.x, startY: pt.y, exec: () => beginDrawExec(0, 0) };
          pendingTouchTimer = setTimeout(flushPendingTouch, 45);
          return;
        }
        beginDrawExec(0, 0); return;
      }
      const isDirect = (hand === 'direct');
      const mp = getCurMovePad(hand), cp = getClampedTouchPad();
      const dMove = mp ? Math.hypot(pt.x - mp.x, pt.y - mp.y) : 999;
      const dPad = (!isDirect && drawCursor.visible) ? Math.hypot(pt.x - cp.x, pt.y - cp.y) : 999;
      if (dMove <= 24 && (isDirect || dMove < dPad)) {
        drawCursor.visible = true; drawCursor.drawing = false; drawCursor.moving = true;
        drag = { kind: 'drawMove', pointerId: e.pointerId, byMovePad: true, startX: pt.x, startY: pt.y, startPadX: drawCursor.padX, startPadY: drawCursor.padY, startTipX: drawCursor.tipX, startTipY: drawCursor.tipY, hand, startT: performance.now() };
        requestDraw(); return;
      }
      const hitPad = !isDirect && dPad <= 34;
      if (!isDirect && !hitPad) {
        const doFallbackMove = () => {
          const hitEmoji = drawCursor.visible && Math.hypot(pt.x - drawCursor.tipX, pt.y - drawCursor.tipY) <= 34;
          const eox = hitEmoji ? (drawCursor.tipX - pt.x) : 0, eoy = hitEmoji ? (drawCursor.tipY - pt.y) : 0;
          const tipX = pt.x + eox, tipY = pt.y + eoy, pad = window.DrawEngine.tipToPad(tipX, tipY, hand, true, false);
          drawCursor.visible = true; drawCursor.drawing = false; drawCursor.moving = true;
          drawCursor.tipX = tipX; drawCursor.tipY = tipY; drawCursor.padX = pad.x; drawCursor.padY = pad.y;
          drag = { kind: 'drawMove', pointerId: e.pointerId, ox: eox, oy: eoy, hand, startT: performance.now() };
          requestDraw();
        };
        if (isTouchPtr) {
          clearPendingTouch();
          pendingTouch = { pointerId: e.pointerId, startX: pt.x, startY: pt.y, exec: doFallbackMove };
          pendingTouchTimer = setTimeout(flushPendingTouch, 65);
          return;
        }
        doFallbackMove(); return;
      }
      const ox = hitPad ? (cp.x - pt.x) : 0, oy = hitPad ? (cp.y - pt.y) : 0;
      if (isDirect && isTouchPtr) {
        clearPendingTouch();
        pendingTouch = { pointerId: e.pointerId, startX: pt.x, startY: pt.y, exec: () => beginDrawExec(0, 0) };
        pendingTouchTimer = setTimeout(flushPendingTouch, 55);
        return;
      }
      beginDrawExec(ox, oy); return;
    }

    if (canvasMode.mode === 'filterBrush' || canvasMode.mode === 'fxBrush') {
      pushUndo(); const np = toNormPt(vpt);
      if (canvasMode.mode === 'filterBrush') { if (!Array.isArray(filterCfg.filterBrush)) filterCfg.filterBrush = []; const stroke = { erase: !!canvasMode.erase, r: canvasMode.r || 0.08, pts: [np] }; filterCfg.filterBrush.push(stroke); drag = { kind: 'brush', pointerId: e.pointerId, stroke, moved: true }; }
      else { if (!filterCfg.fx) filterCfg.fx = window.ProEffects.defaultFx(); if (!Array.isArray(filterCfg.fx.brushStrokes)) filterCfg.fx.brushStrokes = []; const stroke = { mode: canvasMode.brushMode || 'mosaic', r: canvasMode.r || 0.07, amt: filterCfg.fx.brushAmt || 55, pts: [np] }; filterCfg.fx.brushStrokes.push(stroke); drag = { kind: 'brush', pointerId: e.pointerId, stroke, moved: true }; }
      rebuildFilteredCache(); requestDraw(); return;
    }

    if (canvasMode.mode === 'crop') {
      if (cropApplied) {
        if (isViewZoomed()) drag = { kind: 'stagePan', pointerId: e.pointerId, startX: pt.x, startY: pt.y, origPanX: drawView.panX, origPanY: drawView.panY };
        return;
      }
      const geo = filterCfg.geo || (window.ProEffects ? window.ProEffects.defaultGeo() : { cropRect: { x: 0, y: 0, w: 1, h: 1 } });
      const cr = Object.assign({ x: 0, y: 0, w: 1, h: 1 }, geo.cropRect || {});
      const cx = imgRect.x + cr.x * imgRect.w, cy = imgRect.y + cr.y * imgRect.h, cw = cr.w * imgRect.w, ch = cr.h * imgRect.h, tol = 20 / Math.max(1, drawView.zoom * 0.75);
      let handle = '';
      if (Math.hypot(vpt.x - cx, vpt.y - cy) <= tol) handle = 'nw'; else if (Math.hypot(vpt.x - (cx + cw), vpt.y - cy) <= tol) handle = 'ne';
      else if (Math.hypot(vpt.x - cx, vpt.y - (cy + ch)) <= tol) handle = 'sw'; else if (Math.hypot(vpt.x - (cx + cw), vpt.y - (cy + ch)) <= tol) handle = 'se';
      else if (vpt.x >= cx && vpt.x <= cx + cw && vpt.y >= cy && vpt.y <= cy + ch) handle = 'move';
      if (handle) { pushUndo(); drag = { kind: 'crop', handle, pointerId: e.pointerId, startX: vpt.x, startY: vpt.y, orig: Object.assign({}, cr), moved: false }; }
      else { drag = { kind: 'cropTapOut', pointerId: e.pointerId, startX: pt.x, startY: pt.y, origPanX: drawView.panX, origPanY: drawView.panY, moved: false }; }
      return;
    }

    const curSel = items.find((x) => x.id === selectedId);
    if (curSel) {
      if (curSel.kind === 'text' && curveEditId === curSel.id) {
        const cDots = getCurveDotsStage(curSel), cHitR = 24 / Math.max(1, drawView.zoom || 1);
        for (let ci = cDots.length - 1; ci >= 0; ci--) {
          if (Math.hypot(vpt.x - cDots[ci].x, vpt.y - cDots[ci].y) <= cHitR) {
            pushUndo();
            if (!Array.isArray(curSel.curvePts) || !curSel.curvePts.length) curSel.curvePts = [{ u: 0.5, dy: 0 }];
            drag = { kind: 'curvePt', id: curSel.id, idx: cDots[ci].idx, pointerId: e.pointerId, spanW: cDots[ci].spanW, isVert: !!cDots[ci].isVert, moved: false };
            requestDraw(); return;
          }
        }
      }
      const h = hitTestHandles(vpt, curSel);
      if (h === 'editText') { releasePtr(e.pointerId); if (onInlineEditCb) onInlineEditCb(cloneItems([curSel])[0], getItemScreenBox(curSel.id)); return; }
      if (h === 'arrowStyle') {
        releasePtr(e.pointerId); pushUndo();
        if (curSel.shape === 'dotArrow') {
          const seq = ['dot', 'square', 'trailRect', 'trailDot'];
          curSel.dotTailStyle = seq[(seq.indexOf(curSel.dotTailStyle || 'dot') + 1) % seq.length];
        } else {
          curSel.arrowHeadStyle = (curSel.arrowHeadStyle === 'tri') ? 'swallow' : 'tri';
        }
        notifySelect(); notifyChange(true); requestDraw(); return;
      }
      if (h === 'arrowSize') { releasePtr(e.pointerId); pushUndo(); const steps = [0.35, 0.55, 0.80, 1.10, 1.45, 1.85]; const cur = Number(curSel.arrowHeadScale) || 0.80; const idx = steps.findIndex((v) => Math.abs(v - cur) < 0.08); curSel.arrowHeadScale = steps[(idx + 1) % steps.length]; notifySelect(); notifyChange(true); requestDraw(); return; }
      if (h === 'arrowThick') { releasePtr(e.pointerId); pushUndo(); const tSteps = [1, 2, 3, 5, 8, 12]; const curW = Math.round(Number(curSel.strokeWidth) || 3); const ti = tSteps.findIndex((v) => v >= curW); curSel.strokeWidth = tSteps[((ti < 0 ? tSteps.length - 1 : ti) + 1) % tSteps.length]; notifySelect(); notifyChange(true); requestDraw(); return; }
      if (h === 'fillPhoto') { releasePtr(e.pointerId); if (onShapePhotoCb) onShapePhotoCb(cloneItems([curSel])[0]); return; }
      if (h === 'flipDir') { releasePtr(e.pointerId); flipSelectedAsym(); return; }
      if (h === 'dupC') { startDupHold(curSel.id, e.pointerId, pt.x, pt.y); return; }
      if (h === 'delete') { releasePtr(e.pointerId); deleteSelected(); return; }
      if (h === 'resize') { pushUndo(); const cx = imgRect.x + curSel.x * imgRect.w, cy = imgRect.y + curSel.y * imgRect.h, svx = vpt.x - cx, svy = vpt.y - cy, sLoc = toItemLocal(vpt, curSel); const bNow = curSel.kind === 'text' ? measureItemBoxPx(ctx, curSel, imgRect.w, imgRect.h) : null; const visW = bNow ? (bNow.w / Math.max(1, imgRect.w)) : (curSel.maxWidthRatio || 0.86); const oneChW = (bNow && bNow.rich && bNow.rich.maxFontPx ? bNow.rich.maxFontPx : 18) / Math.max(1, imgRect.w); drag = { kind: 'resize', id: curSel.id, pointerId: e.pointerId, cx, cy, startVx: svx, startVy: svy, startDist: Math.max(10, Math.hypot(svx, svy)), startLocX: sLoc.lx, startLocY: sLoc.ly, startLocLx: Math.max(8, Math.abs(sLoc.lx)), startLocLy: Math.max(8, Math.abs(sLoc.ly)), startW: curSel.w || 0.25, startH: curSel.h || 0.2, startSize: curSel.sizeRatio || 0.22, startFontRatio: curSel.fontRatio || 0.10, startMaxW: curSel.maxWidthRatio || 0.86, startVisualW: visW, startOneCharW: oneChW, textAxis: '', startRuns: cloneRuns(curSel.runs), moved: false }; return; }
      if (h === 'bend') { pushUndo(); drag = { kind: 'bend', id: curSel.id, pointerId: e.pointerId, moved: false }; return; }
      if (h === 'handle3d') { pushUndo(); drag = { kind: 'depth3d', id: curSel.id, pointerId: e.pointerId, moved: false }; return; }
      if (h === 'rotate') { pushUndo(); const cx = imgRect.x + curSel.x * imgRect.w, cy = imgRect.y + curSel.y * imgRect.h; drag = { kind: 'rotate', id: curSel.id, pointerId: e.pointerId, cx, cy, startAng: Math.atan2(vpt.y - cy, vpt.x - cx), startRot: curSel.rot || 0, moved: false }; return; }
    }
    const hit = hitTestItem(vpt);
    if (hit) {
      const now = Date.now();
      if (hit.kind === 'text' && lastTap.id === hit.id && (now - lastTap.time) < 340) { releasePtr(e.pointerId); lastTap = { time: 0, id: null }; selectedId = hit.id; notifySelect(); requestDraw(); if (onInlineEditCb) onInlineEditCb(cloneItems([hit])[0], getItemScreenBox(hit.id)); return; }
      lastTap = { time: now, id: hit.id }; selectedId = hit.id;
      const idx = items.indexOf(hit); if (idx >= 0 && idx < items.length - 1) { items.splice(idx, 1); items.push(hit); }
      if (shapePhotoPanId && shapePhotoPanId !== hit.id) shapePhotoPanId = null;
      if (curveEditId && curveEditId !== hit.id) curveEditId = null;
      pushUndo();
      if (shapePhotoPanId === hit.id && hit.fillImgUrl) drag = { kind: 'panShapePhoto', id: hit.id, pointerId: e.pointerId, startX: vpt.x, startY: vpt.y, origOx: Number(hit.fillImgOffX) || 0, origOy: Number(hit.fillImgOffY) || 0, moved: false };
      else drag = { kind: 'move', id: hit.id, pointerId: e.pointerId, startX: vpt.x, startY: vpt.y, origX: hit.x, origY: hit.y, startT: performance.now(), moved: false };
      notifySelect(); requestDraw();
    } else {
      selectedId = null; curveEditId = null; shapePhotoPanId = null; notifySelect();
      if (isViewZoomed()) drag = { kind: 'stagePan', pointerId: e.pointerId, startX: pt.x, startY: pt.y, origPanX: drawView.panX, origPanY: drawView.panY };
      else drag = null;
      requestDraw();
    }
  }

  function onPointerMove(e) {
    const pt = getLocalPt(e);
    if (!drag && !stagePinch && e.buttons === 0 && e.pointerType === 'pen' && ready && baseCanvas && !compareOrig && canvasMode.mode === 'draw') {
      triggerActivePenAutoOn();
      drawCursor.visible = true; drawCursor.drawing = false; drawCursor.moving = false;
      drawCursor.tipX = pt.x; drawCursor.tipY = pt.y; drawCursor.padX = pt.x; drawCursor.padY = pt.y;
      requestDraw(); return;
    }
    if (stagePointers.has(e.pointerId)) stagePointers.set(e.pointerId, { x: pt.x, y: pt.y, type: e.pointerType || 'touch' });
    if (dupHold && e.pointerId === dupHold.pid && Math.hypot(pt.x - dupHold.x, pt.y - dupHold.y) > 14) { cancelDupHold(); releasePtr(e.pointerId); requestDraw(); return; }
    if (stagePinch && stagePointers.size < 2) stagePinch = null;
    if (stagePinch && stagePointers.size >= 2) {
      e.preventDefault();
      const arr = Array.from(stagePointers.values());
      const dist = Math.max(12, Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y));
      const midX = (arr[0].x + arr[1].x) * 0.5, midY = (arr[0].y + arr[1].y) * 0.5;
      const now = performance.now(), dt = Math.max(8, now - stagePinch.lastT);
      stagePinch.shrinkVel = (dist - stagePinch.lastDist) / dt;
      stagePinch.lastDist = dist; stagePinch.lastT = now;
      const nz = Math.max(0.75, Math.min(7.0, stagePinch.startZoom * (dist / stagePinch.startDist)));
      const k = nz / Math.max(0.75, stagePinch.startZoom);
      drawView.zoom = nz;
      drawView.panX = stagePinch.startPanX * k + (midX - stagePinch.startMidX);
      drawView.panY = stagePinch.startPanY * k + (midY - stagePinch.startMidY);
      if (nz > 1.005) clampViewPan(); else { drawView.panX *= 0.4; drawView.panY *= 0.4; }
      syncSideLayerTabs(); requestDraw(); return;
    }
    if (pendingTouch && e.pointerId === pendingTouch.pointerId) {
      if (Math.hypot(pt.x - pendingTouch.startX, pt.y - pendingTouch.startY) >= 6.5) flushPendingTouch();
      else return;
    }
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const vpt = screenToViewStage(pt);

    if (drag.kind === 'cropTapOut') {
      if (Math.hypot(pt.x - drag.startX, pt.y - drag.startY) > 6) {
        drag.moved = true;
        if (isViewZoomed()) { drawView.panX = drag.origPanX + (pt.x - drag.startX); drawView.panY = drag.origPanY + (pt.y - drag.startY); clampViewPan(); syncSideLayerTabs(); requestDraw(); }
      }
      return;
    }
    if (drag.kind === 'stagePan') {
      drawView.panX = drag.origPanX + (pt.x - drag.startX);
      drawView.panY = drag.origPanY + (pt.y - drag.startY);
      clampViewPan(); syncSideLayerTabs(); requestDraw(); return;
    }
    if (drag.kind === 'drawMove') {
      if (drag.byMovePad) {
        const ddx = pt.x - drag.startX, ddy = pt.y - drag.startY;
        drawCursor.padX = Math.max(8, Math.min(stageW - 8, drag.startPadX + ddx));
        drawCursor.padY = Math.max(8, Math.min(stageH - 8, drag.startPadY + ddy));
        drawCursor.tipX = drawCursor.padX + (drag.startTipX - drag.startPadX);
        drawCursor.tipY = drawCursor.padY + (drag.startTipY - drag.startPadY);
      } else {
        const tipX = pt.x + drag.ox, tipY = pt.y + drag.oy, pad = window.DrawEngine.tipToPad(tipX, tipY, drag.hand, true, false);
        drawCursor.tipX = tipX; drawCursor.tipY = tipY; drawCursor.padX = pad.x; drawCursor.padY = pad.y;
      }
      requestDraw(); return;
    }
    if (drag.kind === 'cutFree' && cutState) {
      const padX = pt.x + drag.ox, padY = pt.y + drag.oy;
      const rawTip = window.DrawEngine.padToTip(padX, padY, drag.hand, drag.isTouch, drag.isPencil);
      const tip = smoothDrawTip(rawTip.x, rawTip.y, drag.isPencil ? (canvasMode.stabilizer != null ? Number(canvasMode.stabilizer) : 1) : 0);
      drawCursor.padX = padX; drawCursor.padY = padY; drawCursor.tipX = tip.x; drawCursor.tipY = tip.y;
      const np = screenToDrawNorm(tip), pts = cutState.pts, last = pts[pts.length - 1];
      const minGap = drag.isPencil ? 0.0045 : 0.007;
      if (!last || Math.hypot(np.x - last.x, np.y - last.y) >= minGap) {
        pts.push({ x: np.x, y: np.y });
        if (pts.length >= 10) {
          const p0 = pts[0], vr = getViewImgRect();
          const dStart = Math.hypot((np.x - p0.x) * vr.w, (np.y - p0.y) * vr.h);
          if (dStart <= 18) { drag.closed = true; cutState.phase = 'edit'; drawCursor.drawing = false; drawCursor.visible = false; drag = null; if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState()); }
        }
      }
      requestDraw(); return;
    }
    if (drag.kind === 'cutVtx' && cutState) {
      const np = toNormPt(vpt);
      if (drag.isRect && cutState.pts.length === 4) {
        const opp = cutState.pts[(drag.idx + 2) % 4];
        const x0 = Math.min(opp.x, np.x), x1 = Math.max(opp.x, np.x), y0 = Math.min(opp.y, np.y), y1 = Math.max(opp.y, np.y);
        if (x1 - x0 >= 0.03 && y1 - y0 >= 0.03) cutState.pts = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
      } else if (cutState.pts[drag.idx]) { cutState.pts[drag.idx] = { x: np.x, y: np.y }; }
      requestDraw(); return;
    }
    if (drag.kind === 'cutRectNew' && cutState) {
      const np = toNormPt(vpt);
      const x0 = Math.min(drag.sx, np.x), x1 = Math.max(drag.sx, np.x), y0 = Math.min(drag.sy, np.y), y1 = Math.max(drag.sy, np.y);
      cutState.pts = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
      requestDraw(); return;
    }
    if (drag.kind === 'cutMove' && cutState) {
      const np = toNormPt(vpt);
      cutState.dx = Math.max(-0.9, Math.min(0.9, drag.origDx + (np.x - drag.startNx)));
      cutState.dy = Math.max(-0.9, Math.min(0.9, drag.origDy + (np.y - drag.startNy)));
      requestDraw(); return;
    }
    if (drag.kind === 'cutResize' && cutState) {
      const dist = Math.max(10, Math.hypot(vpt.x - drag.cx, vpt.y - drag.cy));
      cutState.scale = Math.max(0.15, Math.min(3.5, drag.startScale * (dist / drag.startDist)));
      requestDraw(); return;
    }
    if (drag.kind === 'cutRotate' && cutState) {
      let deg = drag.startRot + ((Math.atan2(vpt.y - drag.cy, vpt.x - drag.cx) - drag.startAng) * 180) / Math.PI;
      deg = ((deg + 180) % 360 + 360) % 360 - 180;
      const snaps = [-180, -90, 0, 90, 180];
      for (let i = 0; i < snaps.length; i++) if (Math.abs(deg - snaps[i]) <= 3.5) { deg = snaps[i] === -180 ? 180 : snaps[i]; break; }
      cutState.rot = Math.round(deg * 10) / 10;
      requestDraw(); return;
    }
    if (drag.kind === 'drawStroke' || drag.kind === 'drawPick' || drag.kind === 'drawFill') {
      if (drag.kind === 'drawPick' || drag.kind === 'drawFill') {
        const padX = pt.x + drag.ox, padY = pt.y + drag.oy, tip = window.DrawEngine.padToTip(padX, padY, drag.hand, drag.isTouch, drag.isPencil);
        drawCursor.padX = padX; drawCursor.padY = padY; drawCursor.tipX = tip.x; drawCursor.tipY = tip.y;
        if (drag.kind === 'drawPick') { const np = screenToDrawNorm(tip), srcBg = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas; drawCursor.pickColor = window.DrawEngine.sampleColorAt(srcBg, getVisibleLayerEntries(), np.x, np.y, drag.sampleRad || 0); }
        requestDraw(); return;
      }
      const activeLc = drawLayerCanvases.get(drag.layerId || (filterCfg && filterCfg.activeDrawLayer) || 'L1');
      if (activeDrawStroke && activeLc && liveStrokeCanvas) {
        const evList = (drag.isPencil && typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : null;
        const samples = (evList && evList.length) ? evList : [e];
        const minStep = drag.isPencil ? Math.max(0.25, 0.7 / Math.max(1, drawView.zoom * 0.5)) : Math.max(0.45, 1.6 / Math.max(1, drawView.zoom * 0.5));
        const stabLv = drag.isPencil ? (canvasMode.stabilizer != null ? Number(canvasMode.stabilizer) : 1) : 0;
        for (let si = 0; si < samples.length; si++) {
          const se = samples[si], spt = getLocalPt(se);
          const padX = spt.x + drag.ox, padY = spt.y + drag.oy;
          const rawTip = window.DrawEngine.padToTip(padX, padY, drag.hand, drag.isTouch, drag.isPencil);
          const tip = smoothDrawTip(rawTip.x, rawTip.y, stabLv);
          drawCursor.padX = padX; drawCursor.padY = padY; drawCursor.tipX = tip.x; drawCursor.tipY = tip.y;
          const dPx = Math.hypot(tip.x - drag.lastX, tip.y - drag.lastY);
          if (dPx >= minStep) {
            const now = performance.now(), dt = Math.max(3, now - drag.lastT), vel = Math.min(1.5, (dPx / dt) * 1.1);
            const np = screenToDrawNorm(tip), pr = readPressure(se);
            activeDrawStroke.pts.push(pr > 0 ? { x: np.x, y: np.y, v: Math.round(vel * 100) / 100, p: pr } : { x: np.x, y: np.y, v: Math.round(vel * 100) / 100 });
            const tCtx = (activeDrawStroke.tool === 'eraser') ? activeLc.getContext('2d') : liveStrokeCanvas.getContext('2d');
            window.DrawEngine.renderStrokeSegment(tCtx, activeDrawStroke, activeDrawStroke.pts.length - 1, activeLc.width, activeLc.height, activeDrawStroke.tool === 'highlighter');
            drag.lastX = tip.x; drag.lastY = tip.y; drag.lastT = now;
          }
        }
        requestDraw();
      }
      return;
    }
    if (drag.kind === 'brush') {
      const np = toNormPt(vpt), last = drag.stroke.pts[drag.stroke.pts.length - 1];
      const th = canvasMode.pencilMode ? 0.009 : 0.015;
      if (!last || Math.hypot(np.x - last.x, np.y - last.y) >= th) {
        drag.stroke.pts.push(np);
        if (!brushThrottleTimer) { brushThrottleTimer = setTimeout(() => { brushThrottleTimer = 0; rebuildFilteredCache(); requestDraw(); }, 95); }
      }
      return;
    }
    if (drag.kind === 'crop') {
      drag.moved = true; const dx = (vpt.x - drag.startX) / Math.max(1, imgRect.w), dy = (vpt.y - drag.startY) / Math.max(1, imgRect.h), o = drag.orig; let x = o.x, y = o.y, w = o.w, h = o.h;
      if (drag.handle === 'move') { x = Math.max(0, Math.min(1 - w, o.x + dx)); y = Math.max(0, Math.min(1 - h, o.y + dy)); }
      else { let l = o.x, t = o.y, r = o.x + o.w, b = o.y + o.h; if (drag.handle.includes('w')) l = Math.max(0, Math.min(r - 0.12, o.x + dx)); if (drag.handle.includes('e')) r = Math.min(1, Math.max(l + 0.12, o.x + o.w + dx)); if (drag.handle.includes('n')) t = Math.max(0, Math.min(b - 0.12, o.y + dy)); if (drag.handle.includes('s')) b = Math.min(1, Math.max(t + 0.12, o.y + o.h + dy)); x = l; y = t; w = r - l; h = b - t; }
      if (!filterCfg.geo) filterCfg.geo = window.ProEffects.defaultGeo(); filterCfg.geo.cropRect = { x, y, w, h }; requestDraw(); return;
    }
    const it = items.find((x) => x.id === drag.id); if (!it) return;
    if (drag.kind === 'move') {
      if (Math.abs(vpt.x - drag.startX) > 2 || Math.abs(vpt.y - drag.startY) > 2) drag.moved = true;
      let nx = Math.max(0.03, Math.min(0.97, drag.origX + (vpt.x - drag.startX) / Math.max(1, imgRect.w))), ny = Math.max(0.03, Math.min(0.97, drag.origY + (vpt.y - drag.startY) / Math.max(1, imgRect.h)));
      const sl = []; if (snapEnabled) { if (Math.abs(nx - 0.5) <= SNAP_PX / Math.max(1, imgRect.w)) { nx = 0.5; sl.push('v'); } if (Math.abs(ny - 0.5) <= SNAP_PX / Math.max(1, imgRect.h)) { ny = 0.5; sl.push('h'); } }
      snapLines = sl; const key = sl.join('|'); if (key && key !== lastSnapKey && navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} } lastSnapKey = key;
      it.x = nx; it.y = ny; requestDraw();
    } else if (drag.kind === 'resize') {
      drag.moved = true;
      const vx = vpt.x - drag.cx, vy = vpt.y - drag.cy, loc = toItemLocal(vpt, it);
      const proj = (vx * drag.startVx + vy * drag.startVy) / Math.max(100, drag.startDist * drag.startDist);
      const axisMax = Math.max(Math.abs(loc.lx) / drag.startLocLx, Math.abs(loc.ly) / drag.startLocLy);
      const mult = proj <= 0.05 ? 0.05 : Math.max(0.05, Math.min(6, proj * 0.72 + axisMax * 0.28));
      if (it.kind === 'text') {
        const dlx = loc.lx - (drag.startLocX || 0), dly = loc.ly - (drag.startLocY || 0);
        const adx = Math.abs(dlx), ady = Math.abs(dly), invZ = 1 / Math.max(1, drawView.zoom || 1);
        if (!drag.textAxis) {
          if (Math.hypot(dlx, dly) < 10 * invZ) { requestDraw(); return; }
          if (adx >= ady * 1.55) drag.textAxis = 'width';
          else if (it.align !== 'vertical' && ady >= adx * 1.55) drag.textAxis = 'vwrap';
          else drag.textAxis = 'scale';
        }
        if (drag.textAxis === 'width') {
          if (it.align === 'vertical' && dlx > 0) it.align = 'center';
          const chW = drag.startOneCharW || 0.06, baseW = drag.startVisualW || drag.startMaxW || 0.6;
          const minW = Math.max(0.08, chW * 1.25);
          const nextW = Math.max(minW, Math.min(0.94, baseW + (dlx * 2) / Math.max(1, imgRect.w)));
          it.maxWidthRatio = nextW;
          const narrowLimit = chW * 2.45;
          liveResizeBadge = (nextW <= narrowLimit ? '세로 ' : '폭 ') + Math.round(nextW * 100) + '%';
        } else if (drag.textAxis === 'vwrap') {
          const chW = drag.startOneCharW || 0.06, baseW = drag.startVisualW || drag.startMaxW || 0.6;
          const minW = Math.max(0.08, chW * 1.25);
          const nextW = Math.max(minW, Math.min(0.94, baseW - (dly * 1.8) / Math.max(1, imgRect.w)));
          it.maxWidthRatio = nextW;
          const narrowLimit = chW * 2.45;
          liveResizeBadge = (nextW <= narrowLimit ? '세로열 ' : '문단 ') + Math.round(nextW * 100) + '%';
        } else {
          const radM = Math.hypot(vx, vy) / Math.max(10, drag.startDist);
          const smoothM = Math.max(0.15, Math.min(5.0, radM));
          const clamped = Math.max(0.01, Math.min(0.30, drag.startFontRatio * smoothM));
          const ratio = clamped / Math.max(0.005, drag.startFontRatio);
          it.fontRatio = clamped;
          it.maxWidthRatio = Math.max(0.08, Math.min(0.94, (drag.startMaxW || 0.86) * ratio));
          if (drag.startRuns && drag.startRuns.length) it.runs = drag.startRuns.map((r) => Object.assign({}, r, { sizeRatio: Math.max(0.01, Math.min(0.30, (r.sizeRatio || drag.startFontRatio) * ratio)) }));
          liveResizeBadge = '크기 ' + Math.max(2, Math.min(60, Math.round(clamped * 200)));
        }
      } else if (it.kind === 'emoji') { it.sizeRatio = Math.max(0.08, Math.min(0.65, drag.startSize * mult)); }
      else if (it.kind === 'stickerImg') { it.w = Math.max(0.06, Math.min(0.96, (Math.abs(loc.lx) * 2) / Math.max(1, imgRect.w))); it.h = Math.max(0.06, Math.min(0.96, (Math.abs(loc.ly) * 2) / Math.max(1, imgRect.h))); }
      else { const isAr = (it.shape === 'line' || it.shape === 'arrow' || it.shape === 'dblArrow' || it.shape === 'dotArrow'); it.w = Math.max(isAr ? 0.04 : 0.06, Math.min(0.96, (Math.abs(loc.lx) * 2) / Math.max(1, imgRect.w))); it.h = isAr ? Math.max(0.05, drag.startH) : Math.max(0.05, Math.min(0.96, (Math.abs(loc.ly) * 2) / Math.max(1, imgRect.h))); }
      requestDraw();
    } else if (drag.kind === 'rotate') {
      drag.moved = true; let deg = drag.startRot + ((Math.atan2(vpt.y - drag.cy, vpt.x - drag.cx) - drag.startAng) * 180) / Math.PI;
      deg = ((deg + 180) % 360 + 360) % 360 - 180;
      const snaps = [-180, -90, 0, 90, 180]; for (let i = 0; i < snaps.length; i++) if (Math.abs(deg - snaps[i]) <= 3.5) { deg = snaps[i] === -180 ? 180 : snaps[i]; break; }
      it.rot = Math.round(deg * 10) / 10; requestDraw();
    } else if (drag.kind === 'panShapePhoto') {
      drag.moved = true; const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h), rad = (-(it.rot || 0) * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      const rawDx = vpt.x - drag.startX, rawDy = vpt.y - drag.startY;
      it.fillImgOffX = Math.max(-1.4, Math.min(1.4, drag.origOx + (rawDx * cos - rawDy * sin) / Math.max(24, box.w)));
      it.fillImgOffY = Math.max(-1.4, Math.min(1.4, drag.origOy + (rawDx * sin + rawDy * cos) / Math.max(24, box.h)));
      requestDraw();
    } else if (drag.kind === 'curvePt') {
      drag.moved = true;
      const loc = toItemLocal(vpt, it), sw = Math.max(24, drag.spanW || imgRect.w * 0.6);
      const mainL = drag.isVert ? loc.ly : loc.lx, perpL = drag.isVert ? loc.lx : loc.ly;
      const u = Math.max(0.06, Math.min(0.94, mainL / sw + 0.5));
      let dy = Math.max(-0.80, Math.min(0.80, perpL / sw));
      if (Math.abs(dy) <= 0.018) dy = 0;
      if (Array.isArray(it.curvePts) && it.curvePts[drag.idx]) {
        const wasZero = it.curvePts[drag.idx].dy === 0;
        it.curvePts[drag.idx] = { u: Math.round(u * 1000) / 1000, dy: Math.round(dy * 1000) / 1000 };
        if (dy === 0 && !wasZero && navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
      }
      requestDraw();
    } else if (drag.kind === 'depth3d') {
      drag.moved = true; const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h), loc = toItemLocal(vpt, it);
      const maxL = Math.max(12, Math.min(box.w, box.h) * 0.52), len = Math.hypot(loc.lx, loc.ly);
      let d = Math.max(0, Math.min(1.2, len / maxL));
      if (d < 0.04) d = 0;
      it.is3d = true; it.depth3d = Math.round(d * 1000) / 1000;
      if (len > 4) it.ang3d = Math.round(Math.atan2(loc.ly, loc.lx) * 1000) / 1000;
      requestDraw();
    } else if (drag.kind === 'bend') {
      drag.moved = true; const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h), loc = toItemLocal(vpt, it), hw = box.w * 0.5;
      const clX = Math.max(-hw * 0.84, Math.min(hw * 0.84, loc.lx)); let clY = Math.max(-box.w * 1.15, Math.min(box.w * 1.15, loc.ly));
      if (Math.abs(clY) <= 5) clY = 0; it.bendX = Math.round((clX / Math.max(1, box.w)) * 1000) / 1000; it.bendY = Math.round((clY / Math.max(1, box.w)) * 1000) / 1000; requestDraw();
    }
  }

  function onPointerUp(e) {
    if (dupHold && e.pointerId === dupHold.pid) {
      const wasShort = dupHold.prog < 1; cancelDupHold(); releasePtr(e.pointerId); requestDraw();
      if (wasShort && onToastCb) onToastCb('C 버튼을 길게(0.4초) 누르면 복제됩니다');
      return;
    }
    if (stagePointers.has(e.pointerId)) {
      stagePointers.delete(e.pointerId);
      if (stagePinch && stagePointers.size < 2) {
        const quickShrink = (stagePinch.shrinkVel < -0.48 && stagePinch.lastDist < stagePinch.startDist * 0.88) || drawView.zoom <= 1.04;
        stagePinch = null;
        if (quickShrink) animateResetView();
        else { clampViewPan(); syncSideLayerTabs(); requestDraw(); if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState()); }
        return;
      }
    }
    if (pendingTouch && e.pointerId === pendingTouch.pointerId) { flushPendingTouch(); }
    if (!drag || e.pointerId !== drag.pointerId) return;
    const prevDrag = drag, kind = prevDrag.kind; drag = null; stabPt = null; preDragCursor = null;
    if (kind === 'brush' && brushThrottleTimer) { clearTimeout(brushThrottleTimer); brushThrottleTimer = 0; rebuildFilteredCache(); }
    if (kind === 'cropTapOut') {
      if (!prevDrag.moved) {
        cropApplied = true; rebuildFilteredCache(); requestDraw(); notifyChange(true);
        if (onToastCb) onToastCb('자르기 즉시 적용 완료 (비율 버튼을 누르면 다시 조절 가능)');
      }
      return;
    }
    if (kind === 'stagePan') { clampViewPan(); syncSideLayerTabs(); requestDraw(); return; }
    if (kind === 'drawMove') { drawCursor.moving = false; requestDraw(); return; }
    if (kind === 'cutFree') {
      drawCursor.drawing = false; drawCursor.moving = false;
      if (cutState && cutState.pts.length >= 4) {
        cutState.phase = 'edit'; drawCursor.visible = false;
        if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
      } else if (cutState) { cutState.pts = []; }
      requestDraw(); return;
    }
    if (kind === 'cutRectNew') {
      if (cutState && cutState.pts.length === 4) {
        const b = computePolyCenter(cutState.pts);
        if ((b.maxX - b.minX) < 0.04 || (b.maxY - b.minY) < 0.04) initCutSelection('rect', cutState.mode);
      }
      requestDraw(); return;
    }
    if (kind === 'cutVtx' || kind === 'cutMove' || kind === 'cutResize' || kind === 'cutRotate') { requestDraw(); return; }
    if (kind === 'drawStroke' || kind === 'drawPick' || kind === 'drawFill') {
      drawCursor.drawing = false; drawCursor.moving = false;
      if (kind === 'drawPick') { const picked = drawCursor.pickColor; drawCursor.pickColor = ''; if (picked && onDrawColorPickCb) onDrawColorPickCb(picked); requestDraw(); return; }
      if (kind === 'drawFill') {
        const fillVariant = prevDrag.variant != null ? prevDrag.variant : (canvasMode.drawVariant != null ? canvasMode.drawVariant : 1);
        const np = screenToDrawNorm({ x: drawCursor.tipX, y: drawCursor.tipY }), srcBg = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas;
        pushUndo();
        const activeLy = getActiveDrawLayerObj(true);
        if (activeLy.visible === false) activeLy.visible = true;
        const tol = window.DrawEngine.getVariantMeta('fill', fillVariant).tol || 34;
        const fillOp = { type: 'fill', variant: fillVariant, x: np.x, y: np.y, color: canvasMode.drawColor || '#ef4444', opacity: canvasMode.drawOpacity != null ? canvasMode.drawOpacity : 100, tol };
        activeLy.ops.push(fillOp);
        const dims = ensureDrawCanvases(srcBg, activeLy.id);
        if (dims && dims.lc) window.DrawEngine.renderFillOp(dims.lc, srcBg, fillOp, { preview: true });
        syncSideLayerTabs(); requestDraw(); notifyChange(true);
        if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
        return;
      }
      if (activeDrawStroke) { commitLiveStrokeToLayer(activeDrawStroke); activeDrawStroke = null; }
      syncSideLayerTabs(); requestDraw(); notifyChange(true);
      if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
      return;
    }
    const didMove = prevDrag.moved, dragId = prevDrag.id; snapLines = []; lastSnapKey = ''; liveResizeBadge = '';
    if (!didMove && undoStack.length) undoStack.pop();
    if (didMove && dragId) { const movedIt = items.find((x) => x.id === dragId); if (movedIt) { if (movedIt.maxWidthRatio != null) movedIt.maxWidthRatio = Math.round(movedIt.maxWidthRatio * 1000) / 1000; if (movedIt.lineHeight != null) movedIt.lineHeight = Math.round(Number(movedIt.lineHeight) * 100) / 100; if (kind === 'curvePt' && Array.isArray(movedIt.curvePts)) movedIt.curvePts.sort((a, b) => a.u - b.u); syncAutoNumTpl(movedIt); } }
    requestDraw(); if (didMove) { if (kind === 'resize') notifySelect(); notifyChange(true); }
  }

  function onStageWheel(e) {
    if (!ready || !baseCanvas || compareOrig) return;
    e.preventDefault(); stopViewAnim();
    const pt = getLocalPt(e), factor = e.deltaY < 0 ? 1.14 : 0.86;
    const nz = Math.max(0.85, Math.min(7.0, drawView.zoom * factor));
    if (nz <= 1.03 && e.deltaY > 0) { animateResetView(); return; }
    const k = nz / Math.max(1, drawView.zoom), cx = imgRect.x + imgRect.w * 0.5, cy = imgRect.y + imgRect.h * 0.5;
    drawView.panX = (drawView.panX + cx - pt.x) * k + pt.x - cx;
    drawView.panY = (drawView.panY + cy - pt.y) * k + pt.y - cy;
    drawView.zoom = Math.max(1, nz); clampViewPan(); syncSideLayerTabs(); requestDraw();
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
  }

  function init(stageNode, opts) {
    destroy(); if (!stageNode) return; stageEl = stageNode;
    onChangeCb = opts && opts.onChange; onSelectCb = opts && opts.onSelect;
    onInlineEditCb = opts && opts.onInlineEdit; onShapePhotoCb = opts && opts.onShapePhoto; onDrawColorPickCb = opts && opts.onDrawColorPick; onDrawLayerChangeCb = opts && opts.onDrawLayerChange; onViewChangeCb = opts && opts.onViewChange; onToastCb = opts && opts.onToast; onPencilAutoCb = opts && opts.onPencilAuto;
    canvas = document.createElement('canvas'); canvas.className = 'ov-canvas'; ctx = canvas.getContext('2d');
    stageEl.insertBefore(canvas, stageEl.firstChild);
    sideLayerBar = document.createElement('div'); sideLayerBar.className = 'ov-side-layers hidden'; sideLayerBar.setAttribute('aria-label', '그리기 레이어 빠른 전환');
    stageEl.appendChild(sideLayerBar);
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false }); canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp); canvas.addEventListener('pointercancel', onPointerUp); canvas.addEventListener('lostpointercapture', onPointerUp); canvas.addEventListener('click', onCanvasClick);
    window.addEventListener('blur', clearAllPointers);
    canvas.addEventListener('wheel', onStageWheel, { passive: false });
    canvas.addEventListener('touchstart', blockPinchCollision, { passive: false }); canvas.addEventListener('gesturestart', blockPinchCollision, { passive: false }); canvas.addEventListener('gesturechange', blockPinchCollision, { passive: false });
    if (typeof ResizeObserver !== 'undefined') { resizeObs = new ResizeObserver(() => resizeStage()); resizeObs.observe(stageEl); }
    ready = true; resizeStage(); syncBlinkTimer();
  }

  function setBaseCanvas(srcCanvas) {
    stopViewAnim(); clearAllPointers(); drawView = { zoom: 1, panX: 0, panY: 0 };
    if (baseCanvas) { baseCanvas.width = 0; baseCanvas.height = 0; baseCanvas = null; }
    if (filteredCanvas) { filteredCanvas.width = 0; filteredCanvas.height = 0; filteredCanvas = null; }
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) { baseW = 0; baseH = 0; stopBlinkTimer(); syncSideLayerTabs(); requestDraw(); return; }
    const capBase = (window.innerWidth || 360) >= 768 ? 1024 : 800;
    const sc = Math.min(1, capBase / Math.max(1, Math.max(srcCanvas.width, srcCanvas.height)));
    baseW = Math.max(32, Math.round(srcCanvas.width * sc)); baseH = Math.max(32, Math.round(srcCanvas.height * sc));
    baseCanvas = document.createElement('canvas'); baseCanvas.width = baseW; baseCanvas.height = baseH;
    const bctx = baseCanvas.getContext('2d'); bctx.imageSmoothingEnabled = true; bctx.imageSmoothingQuality = 'high'; bctx.drawImage(srcCanvas, 0, 0, baseW, baseH);
    try { const pd = bctx.getImageData(0, 0, Math.min(4, baseW), Math.min(4, baseH)).data; baseHasAlpha = false; for (let ai = 3; ai < pd.length; ai += 4) if (pd[ai] < 245) { baseHasAlpha = true; break; } } catch (_) { baseHasAlpha = false; }
    rebuildFilteredCache(); rebuildDrawLayer(); fitStageToImage(); computeImgRect(); syncSideLayerTabs(); syncBlinkTimer(); requestDraw();
  }

  function loadState(list, border, filter) {
    stopViewAnim(); clearAllPointers(); drawView = { zoom: 1, panX: 0, panY: 0 }; disposeCutSnap(); cutState = null;
    items = cloneItems(list); frameBorder = cloneBorder(border); filterCfg = cloneFilter(filter);
    compareOrig = false; selectedId = null; editingId = null; curveEditId = null; undoStack = []; redoStack = [];
    items.forEach((it) => {
      if (it.kind === 'stickerImg' && it.imgUrl && !stickerImgCache.has(it.imgUrl)) loadStickerImage(it.imgUrl);
      if (it.kind === 'shape' && it.fillImgUrl && !stickerImgCache.has(it.fillImgUrl)) loadStickerImage(it.fillImgUrl);
      if (it.isAutoNum) syncAutoNumTpl(it);
    });
    if (filterCfg.fx && filterCfg.fx.doubleExpUrl) setDoubleExpUrl(filterCfg.fx.doubleExpUrl);
    rebuildFilteredCache(); rebuildDrawLayer(); syncSideLayerTabs(); syncBlinkTimer(); notifySelect(); requestDraw();
  }

  function setCanvasMode(m) {
    const prev = canvasMode.mode, prevTool = canvasMode.drawTool, prevVar = canvasMode.drawVariant;
    canvasMode = Object.assign({ mode: 'normal' }, m || {});
    if (canvasMode.mode === 'crop' && (prev !== 'crop' || (m && m.reopenCrop))) cropApplied = false;
    if (prev === 'crop' || canvasMode.mode === 'crop') rebuildFilteredCache();
    if (canvasMode.mode === 'draw') {
      if (prev !== 'draw') rebuildDrawLayer();
      if (canvasMode.drawTool === 'cut') {
        const vMeta = window.DrawEngine ? window.DrawEngine.getVariantMeta('cut', canvasMode.drawVariant) : { shape: 'rect' };
        const needInit = !cutState || prevTool !== 'cut' || prevVar !== canvasMode.drawVariant;
        if (needInit) initCutSelection(vMeta.shape || 'rect', canvasMode.cutMode || 'keep');
        else { cutState.mode = canvasMode.cutMode || cutState.mode; if (cutState.shape === 'free' && cutState.phase === 'freeDraw' && drawCursor.visible && window.DrawEngine) { const pad = window.DrawEngine.tipToPad(drawCursor.tipX, drawCursor.tipY, canvasMode.drawHand || 'right'); drawCursor.padX = pad.x; drawCursor.padY = pad.y; } }
      } else {
        if (cutState) { disposeCutSnap(); cutState = null; }
        if (prev !== 'draw' || prevTool === 'cut' || !drawCursor.visible) initDrawCursorPos();
        else if (drawCursor.visible && window.DrawEngine) { const pad = window.DrawEngine.tipToPad(drawCursor.tipX, drawCursor.tipY, canvasMode.drawHand || 'right', true, !!canvasMode.pencilMode); drawCursor.padX = pad.x; drawCursor.padY = pad.y; }
      }
    } else if (prev === 'draw') {
      if (cutState) { disposeCutSnap(); cutState = null; }
      drawCursor.visible = false; activeDrawStroke = null; drawCursor.moving = false; clearLiveStrokeCanvas();
    }
    syncSideLayerTabs(); requestDraw();
  }

  function setDoubleExpUrl(url) { if (!url) { doubleExpImg = null; return; } const im = new Image(); im.onload = () => { doubleExpImg = im; rebuildFilteredCache(); requestDraw(); notifyChange(true); }; im.src = url; }
  function loadStickerImage(url) { if (!url) return; const im = new Image(); im.onload = () => { stickerImgCache.set(url, im); requestDraw(); notifyChange(true); }; im.src = url; }

  function addShape(shapeType, style) {
    if (!baseCanvas) return null; compareOrig = false; pushUndo();
    const isLine = (shapeType === 'line' || shapeType === 'arrow' || shapeType === 'dblArrow' || shapeType === 'dotArrow' || shapeType === 'tape' || shapeType === 'tapeDot' || shapeType === 'laceStrip');
    const isSq = (shapeType === 'button4' || shapeType === 'button2' || shapeType === 'pin' || shapeType === 'clip');
    const want3d = !!(style && style.shape3d && !OPEN_SHAPES.has(shapeType || 'rect'));
    const item = { id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000), kind: 'shape', shape: shapeType || 'rect', x: 0.5, y: 0.5, w: isLine ? 0.40 : (isSq ? 0.18 : 0.34), h: isLine ? 0.11 : (isSq ? 0.18 : 0.26), rot: 0, tailDir: 'bottom', bendX: shapeType === 'curveArrow' ? -0.04 : 0, bendY: shapeType === 'curveArrow' ? -0.28 : 0, maskMode: (style && style.maskMode) || 'mosaic', maskAmt: 0, fillImgUrl: '', fillImgZoom: 1, fillImgOffX: 0, fillImgOffY: 0, fillImgNoStroke: false, arrowHeadStyle: shapeType === 'dotArrow' ? 'tri' : 'swallow', dotTailStyle: 'dot', arrowHeadScale: 0.80, is3d: want3d, depth3d: want3d ? 0.38 : 0, ang3d: 0.785, color: (style && style.color) || '#ef4444', strokeWidth: Number(style && style.strokeWidth) || 3, fill: want3d ? true : !!(style && style.fill), opacity: Number(style && style.opacity) || 100, innerText: '', innerRuns: [], textFontFamily: (style && style.fontFamily) || "'Noto Sans KR', sans-serif", textBold: style && style.bold !== undefined ? !!style.bold : false, textBgStyle: 'none', textSizeRatio: 0.08, lineHeight: 1.3 };
    items.push(item); selectedId = item.id; notifySelect(); notifyChange(true); requestDraw(); return item;
  }
  function setShapePhoto(id, url) { const it = items.find((x) => x.id === (id || selectedId)); if (!it || !url) return false; compareOrig = false; pushUndo(); it.fillImgUrl = url; it.fillImgZoom = 1; it.fillImgOffX = 0; it.fillImgOffY = 0; loadStickerImage(url); notifySelect(); notifyChange(true); requestDraw(); return true; }
  function clearShapePhoto(id) { const it = items.find((x) => x.id === (id || selectedId)); if (!it || !it.fillImgUrl) return false; compareOrig = false; pushUndo(); it.fillImgUrl = ''; it.fillImgZoom = 1; it.fillImgOffX = 0; it.fillImgOffY = 0; it.fillImgNoStroke = false; if (shapePhotoPanId === it.id) shapePhotoPanId = null; notifySelect(); notifyChange(true); requestDraw(); return true; }
  function setShapePhotoPan(on) { const it = items.find((x) => x.id === selectedId); shapePhotoPanId = (on && it && it.fillImgUrl) ? it.id : null; requestDraw(); return !!shapePhotoPanId; }
  function getActiveBlobUrls() { const s = new Set(); items.forEach((it) => { if (it.imgUrl) s.add(it.imgUrl); if (it.fillImgUrl) s.add(it.fillImgUrl); }); if (filterCfg && filterCfg.fx && filterCfg.fx.doubleExpUrl) s.add(filterCfg.fx.doubleExpUrl); return s; }
  function addEmoji(emoji, style) { if (!baseCanvas || !emoji) return null; compareOrig = false; pushUndo(); const item = { id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000), kind: 'emoji', emoji: String(emoji), x: 0.5, y: 0.5, sizeRatio: 0.22, rot: 0, opacity: Number(style && style.opacity) || 100 }; items.push(item); selectedId = item.id; notifySelect(); notifyChange(true); requestDraw(); return item; }
  function addPhotoSticker(url, clipShape, style) { if (!baseCanvas || !url) return null; compareOrig = false; pushUndo(); const allowed = ['circle', 'roundRect', 'rect', 'heart', 'star'], cs = allowed.includes(clipShape) ? clipShape : 'circle'; const item = { id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000), kind: 'stickerImg', imgUrl: url, clipShape: cs, x: 0.5, y: 0.5, w: 0.34, h: 0.34, rot: 0, color: (style && style.color) || '#ffffff', strokeWidth: Number(style && style.strokeWidth) || 3, fill: !!(style && style.fill), opacity: Number(style && style.opacity) || 100 }; items.push(item); selectedId = item.id; loadStickerImage(url); notifySelect(); notifyChange(true); requestDraw(); return item; }
  function preloadRunFonts(runs) { if (!Array.isArray(runs)) return; runs.forEach((r) => { if (window.ProStudio && window.ProStudio.loadFontLazy) window.ProStudio.loadFontLazy(r.fontFamily).then(() => { requestDraw(); notifyChange(true); }).catch(() => {}); }); }
  function addText(textOrRuns, style) {
    if (!baseCanvas) return null; compareOrig = false;
    const fam = (style && style.fontFamily) || "'Noto Sans KR', sans-serif", baseRatio = Math.max(0.01, Math.min(0.30, (Number(style && style.fontSize) || 20) / 200));
    const runs = Array.isArray(textOrRuns) ? cloneRuns(textOrRuns) : [{ text: String(textOrRuns || ''), fontFamily: fam, color: (style && style.color) || '#ffffff', bold: style && style.bold !== undefined ? !!style.bold : false, sizeRatio: baseRatio }];
    const plain = runs.map((r) => r.text).join(''); if (!plain.trim()) return null;
    pushUndo();
    const initBg = (style && style.bgStyle) || 'none';
    const initStrokeOn = (style && style.strokeOn !== undefined) ? !!style.strokeOn : (initBg === 'stroke');
    const item = { id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000), kind: 'text', text: plain, runs, x: (style && style.x != null) ? Number(style.x) : 0.5, y: (style && style.y != null) ? Number(style.y) : 0.5, maxWidthRatio: (style && style.maxWidthRatio != null) ? Math.max(0.22, Math.min(0.94, Number(style.maxWidthRatio))) : 0.86, fontRatio: baseRatio, fontFamily: fam, bold: style && style.bold !== undefined ? !!style.bold : false, bgStyle: initBg, strokeOn: initStrokeOn, bgPad: (style && style.bgPad != null) ? Number(style.bgPad) : 100, strokePad: (style && style.strokePad != null) ? Number(style.strokePad) : 100, shadowAmt: (style && style.shadowAmt != null) ? Number(style.shadowAmt) : 100, bgColor: (style && style.bgColor) || '', bgOpacity: (style && style.bgOpacity != null) ? Number(style.bgOpacity) : 85, lineHeight: (style && style.lineHeight != null) ? Number(style.lineHeight) : 1.3, align: (style && style.align) || 'center', shadow: !!(style && style.shadow), color: (style && style.color) || '#ffffff', rot: (style && style.rot != null) ? Number(style.rot) : 0, opacity: Number(style && style.opacity) || 100, isAutoNum: !!(style && style.isAutoNum), isDateStamp: !!(style && style.isDateStamp) };
    if (ctx && imgRect.w > 40 && imgRect.h > 40) {
      const box = measureItemBoxPx(ctx, item, imgRect.w, imgRect.h), maxH = imgRect.h * 0.84;
      if (box.h > maxH) { const k = Math.max(0.20, maxH / Math.max(1, box.h)); item.fontRatio = Math.max(0.01, item.fontRatio * k); item.runs.forEach((r) => { r.sizeRatio = Math.max(0.01, (r.sizeRatio || item.fontRatio) * k); }); }
      if ((!style || (style.x == null && style.y == null)) && !item.isAutoNum && !item.isDateStamp && items.length > 0) {
        const nb = measureItemBoxPx(ctx, item, imgRect.w, imgRect.h);
        const nw = Math.min(0.92, nb.w / Math.max(1, imgRect.w)), nh = Math.min(0.84, nb.h / Math.max(1, imgRect.h));
        const pad = 0.025, exBoxes = items.map((ex) => { const eb = measureItemBoxPx(ctx, ex, imgRect.w, imgRect.h); return { x: ex.x, y: ex.y, w: eb.w / Math.max(1, imgRect.w) + pad, h: eb.h / Math.max(1, imgRect.h) + pad }; });
        const ovArea = (cx, cy) => { let s = 0; for (let i = 0; i < exBoxes.length; i++) { const e = exBoxes[i]; const ox = Math.max(0, Math.min(cx + nw * 0.5, e.x + e.w * 0.5) - Math.max(cx - nw * 0.5, e.x - e.w * 0.5)); const oy = Math.max(0, Math.min(cy + nh * 0.5, e.y + e.h * 0.5) - Math.max(cy - nh * 0.5, e.y - e.h * 0.5)); s += ox * oy; } return s; };
        const clampX = (v) => (nw >= 0.88 ? 0.5 : Math.max(nw * 0.5 + 0.03, Math.min(1 - nw * 0.5 - 0.03, v)));
        const clampY = (v) => (nh >= 0.84 ? 0.5 : Math.max(nh * 0.5 + 0.03, Math.min(1 - nh * 0.5 - 0.03, v)));
        const cands = [{ x: 0.5, y: 0.5 }];
        const selEx = items.find((x) => x.id === selectedId) || items[items.length - 1];
        if (selEx) { const sb = measureItemBoxPx(ctx, selEx, imgRect.w, imgRect.h), sh = sb.h / Math.max(1, imgRect.h); cands.push({ x: selEx.x, y: selEx.y + sh * 0.5 + nh * 0.5 + 0.045 }, { x: selEx.x, y: selEx.y - sh * 0.5 - nh * 0.5 - 0.045 }); }
        [0.20, 0.34, 0.66, 0.80, 0.50].forEach((cy) => { [0.50, 0.28, 0.72].forEach((cx) => cands.push({ x: cx, y: cy })); });
        let bestX = 0.5, bestY = 0.5, bestA = Infinity;
        for (let ci = 0; ci < cands.length; ci++) {
          const cx = clampX(cands[ci].x), cy = clampY(cands[ci].y), a = ovArea(cx, cy);
          if (a < 0.0001) { bestX = cx; bestY = cy; bestA = 0; break; }
          if (a < bestA) { bestA = a; bestX = cx; bestY = cy; }
        }
        item.x = Math.round(bestX * 1000) / 1000; item.y = Math.round(bestY * 1000) / 1000;
      }
    }
    items.push(item); selectedId = item.id; if (item.isAutoNum) syncAutoNumTpl(item); preloadRunFonts(runs); notifySelect(); notifyChange(true); requestDraw(); return item;
  }
  function getAutoNumItem() { const it = items.find((x) => x.kind === 'text' && x.isAutoNum); return it ? cloneItems([it])[0] : (lastAutoNumTpl ? cloneItems([lastAutoNumTpl])[0] : null); }
  function upsertAutoNum(text, style) {
    const existing = items.find((x) => x.kind === 'text' && x.isAutoNum);
    if (existing) { compareOrig = false; pushUndo(); existing.text = String(text); existing.runs = [{ text: String(text), fontFamily: existing.fontFamily || "'Noto Sans KR', sans-serif", color: existing.color || '#ffffff', bold: !!existing.bold, sizeRatio: existing.fontRatio || 0.12 }]; selectedId = existing.id; syncAutoNumTpl(existing); notifySelect(); notifyChange(true); requestDraw(); return cloneItems([existing])[0]; }
    if (lastAutoNumTpl) { const t = lastAutoNumTpl; return addText(String(text), { x: t.x, y: t.y, rot: t.rot || 0, fontSize: Math.max(2, Math.min(60, Math.round((t.fontRatio || 0.12) * 200))), fontFamily: t.fontFamily, color: t.color, bold: !!t.bold, bgStyle: t.bgStyle, bgColor: t.bgColor || '', bgOpacity: t.bgOpacity != null ? t.bgOpacity : 85, shadow: !!t.shadow, opacity: t.opacity != null ? t.opacity : 100, lineHeight: t.lineHeight || 1.3, isAutoNum: true }); }
    return addText(String(text), Object.assign({ x: 0.14, y: 0.12, fontSize: 24, bgStyle: 'pill', bold: false, isAutoNum: true }, style || {}));
  }
  function hasDateStamp() { return items.some((x) => x.kind === 'text' && x.isDateStamp); }
  function upsertDateStamp(pos, color) {
    const map = { br: { x: 0.80, y: 0.90, align: 'right' }, bl: { x: 0.20, y: 0.90, align: 'left' }, tr: { x: 0.80, y: 0.10, align: 'right' }, tl: { x: 0.20, y: 0.10, align: 'left' } }, p = map[pos] || map.br, col = color || '#ff7b24';
    const existing = items.find((x) => x.kind === 'text' && x.isDateStamp);
    if (existing) { compareOrig = false; pushUndo(); existing.x = p.x; existing.y = p.y; existing.align = p.align; selectedId = existing.id; notifySelect(); notifyChange(true); requestDraw(); return cloneItems([existing])[0]; }
    const txt = (window.ProEffects && window.ProEffects.formatTodayStamp) ? window.ProEffects.formatTodayStamp() : "'26 12 14";
    return addText(txt, { x: p.x, y: p.y, align: p.align, fontFamily: "'JetBrains Mono', monospace", fontSize: 16, bold: true, bgStyle: 'none', shadow: true, color: col, opacity: 100, isDateStamp: true });
  }
  function removeDateStamp() { const before = items.length; items = items.filter((x) => !x.isDateStamp); if (items.length !== before) { if (!items.some((x) => x.id === selectedId)) selectedId = null; notifySelect(); notifyChange(true); requestDraw(); } }
  function updateDateStampColor(col) { const existing = items.find((x) => x.kind === 'text' && x.isDateStamp); if (existing) updateItem(existing.id, { color: col }, true); }
  function updateItem(id, patch, recordUndo) {
    const it = items.find((x) => x.id === (id || selectedId)); if (!it || !patch) return false;
    compareOrig = false; if (recordUndo) pushUndo();
    if (patch.fontSize != null && it.kind === 'text') { const nextR = Math.max(0.01, Math.min(0.30, Number(patch.fontSize) / 200)), mult = nextR / Math.max(0.005, it.fontRatio || 0.10); it.fontRatio = nextR; if (Array.isArray(it.runs)) it.runs.forEach((r) => { r.sizeRatio = Math.max(0.01, Math.min(0.30, (r.sizeRatio || nextR) * mult)); }); }
    if (patch.runs !== undefined && it.kind === 'text') { it.runs = cloneRuns(patch.runs); it.text = it.runs.map((r) => r.text).join(''); preloadRunFonts(it.runs); }
    if (patch.innerRuns !== undefined && it.kind === 'shape') { it.innerRuns = cloneRuns(patch.innerRuns); it.innerText = it.innerRuns.map((r) => r.text).join(''); preloadRunFonts(it.innerRuns); }
    ['text', 'color', 'strokeWidth', 'fill', 'opacity', 'fontFamily', 'bold', 'bgStyle', 'strokeOn', 'bgPad', 'strokePad', 'shadowAmt', 'bgColor', 'bgOpacity', 'lineHeight', 'align', 'shadow', 'w', 'h', 'tailDir', 'bendX', 'bendY', 'maskMode', 'maskAmt', 'innerText', 'clipShape', 'textColor', 'textFontFamily', 'textBold', 'textBgStyle', 'textSizeRatio', 'arrowHeadStyle', 'dotTailStyle', 'arrowHeadScale', 'fillImgZoom', 'fillImgOffX', 'fillImgOffY', 'fillImgNoStroke', 'maxWidthRatio', 'curvePts', 'is3d', 'depth3d', 'ang3d'].forEach((k) => { if (patch[k] !== undefined) it[k] = patch[k]; });
    if (it.kind === 'text' && Array.isArray(it.runs) && it.runs.length && patch.runs === undefined) { if (patch.fontFamily !== undefined) it.runs.forEach((r) => { r.fontFamily = patch.fontFamily; }); if (patch.color !== undefined) it.runs.forEach((r) => { r.color = patch.color; }); if (patch.bold !== undefined) it.runs.forEach((r) => { r.bold = !!patch.bold; }); if (patch.align !== undefined) it.runs.forEach((r) => { r.align = patch.align; }); if (patch.ulColor !== undefined) it.runs.forEach((r) => { r.ulColor = patch.ulColor; }); }
    if (patch.fontFamily && it.kind === 'text') preloadRunFonts([{ fontFamily: patch.fontFamily, bold: it.bold }]);
    syncAutoNumTpl(it); requestDraw(); notifyChange(true); return true;
  }
  function scaleItem(id, mult) {
    const it = items.find((x) => x.id === (id || selectedId)); if (!it || !(mult > 0)) return null;
    if (it.kind === 'text') { const nextR = Math.max(0.01, Math.min(0.30, (it.fontRatio || 0.10) * mult)), realM = nextR / Math.max(0.005, it.fontRatio || 0.10); it.fontRatio = nextR; if (Array.isArray(it.runs)) it.runs.forEach((r) => { r.sizeRatio = Math.max(0.01, Math.min(0.30, (r.sizeRatio || nextR) * realM)); }); }
    else if (it.kind === 'emoji') it.sizeRatio = Math.max(0.08, Math.min(0.65, (it.sizeRatio || 0.22) * mult));
    else { it.w = Math.max(0.08, Math.min(0.95, (it.w || 0.3) * mult)); it.h = Math.max(0.08, Math.min(0.95, (it.h || 0.24) * mult)); it.textSizeRatio = Math.max(0.01, Math.min(0.30, (it.textSizeRatio || 0.08) * mult)); if (Array.isArray(it.innerRuns)) it.innerRuns.forEach((r) => { r.sizeRatio = Math.max(0.01, Math.min(0.30, (r.sizeRatio || 0.08) * mult)); }); }
    syncAutoNumTpl(it); requestDraw(); notifyChange(true); return getItemScreenBox(it.id);
  }
  function duplicateSelected() {
    const it = items.find((x) => x.id === selectedId); if (!it) return null; compareOrig = false; pushUndo();
    const copy = cloneItems([it])[0]; copy.id = 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000); copy.isAutoNum = false; copy.isDateStamp = false;
    copy.x = Math.min(0.9, (copy.x || 0.5) + 0.05); copy.y = Math.min(0.9, (copy.y || 0.5) + 0.05);
    items.push(copy); selectedId = copy.id; notifySelect(); notifyChange(true); requestDraw(); return copy;
  }
  function reorderSelected(dir) {
    const idx = items.findIndex((x) => x.id === selectedId); if (idx < 0) return false;
    const next = Math.max(0, Math.min(items.length - 1, idx + (dir > 0 ? 1 : -1))); if (next === idx) return false;
    pushUndo(); const [moved] = items.splice(idx, 1); items.splice(next, 0, moved); notifyChange(true); requestDraw(); return true;
  }
  function setBorder(patch, recordUndo) { if (!patch) return; compareOrig = false; if (recordUndo) pushUndo(); frameBorder = Object.assign(cloneBorder(frameBorder), patch); syncBlinkTimer(); requestDraw(); notifyChange(true); }
  function setFilter(patch, recordUndo) {
    if (!patch) return; compareOrig = false; if (recordUndo) pushUndo();
    const next = cloneFilter(filterCfg);
    Object.keys(patch).forEach((k) => { if (k === 'adj' && patch.adj) next.adj = Object.assign(next.adj || {}, patch.adj); else if (k === 'geo' && patch.geo) next.geo = Object.assign(next.geo || {}, patch.geo); else if (k === 'fx' && patch.fx) next.fx = Object.assign(next.fx || {}, patch.fx); else next[k] = patch[k]; });
    if (patch.geo && patch.geo.cropRect) cropApplied = false;
    filterCfg = next; rebuildFilteredCache(); requestDraw(); notifyChange(true);
  }
  function setCompareOrig(on) { compareOrig = !!on; syncBlinkTimer(); computeImgRect(); syncSideLayerTabs(); requestDraw(); return compareOrig; }
  function deleteSelected() { const idx = items.findIndex((x) => x.id === selectedId); if (idx < 0) return false; compareOrig = false; pushUndo(); items.splice(idx, 1); selectedId = null; editingId = null; notifySelect(); notifyChange(true); requestDraw(); return true; }
  function clearAll() {
    const hasBd = window.ProEffects ? window.ProEffects.hasBorderActive(frameBorder) : (frameBorder && frameBorder.style !== 'none');
    if (!items.length && !hasBd && !hasAnyFilterOrGeo(filterCfg)) return false;
    compareOrig = false; pushUndo(); items = []; frameBorder = defBorder(); filterCfg = defFilter(); disposeCutSnap(); cutState = null;
    selectedId = null; editingId = null; curveEditId = null; rebuildFilteredCache(); rebuildDrawLayer(); syncSideLayerTabs(); syncBlinkTimer(); notifySelect(); notifyChange(true); requestDraw(); return true;
  }
  function undo() {
    if (cutState && cutState.phase === 'floating' && Array.isArray(cutState.stamps) && cutState.stamps.length > 0) {
      cutState.stamps.pop();
      requestDraw();
      if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
      return true;
    }
    if (!undoStack.length) return false;
    redoStack.push(snapshotState()); if (redoStack.length > 25) redoStack.shift();
    const prev = undoStack.pop(); items = cloneItems(prev.items); frameBorder = cloneBorder(prev.border); filterCfg = cloneFilter(prev.filter);
    compareOrig = false; if (!items.some((x) => x.id === selectedId)) selectedId = null; editingId = null;
    rebuildFilteredCache(); rebuildDrawLayer(); syncSideLayerTabs(); syncBlinkTimer(); notifySelect(); notifyChange(true); requestDraw();
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return true;
  }
  function redo() {
    if (!redoStack.length) return false;
    undoStack.push(snapshotState()); if (undoStack.length > 25) undoStack.shift();
    const next = redoStack.pop(); items = cloneItems(next.items); frameBorder = cloneBorder(next.border); filterCfg = cloneFilter(next.filter);
    compareOrig = false; if (!items.some((x) => x.id === selectedId)) selectedId = null; editingId = null;
    rebuildFilteredCache(); rebuildDrawLayer(); syncSideLayerTabs(); syncBlinkTimer(); notifySelect(); notifyChange(true); requestDraw();
    if (onDrawLayerChangeCb) onDrawLayerChangeCb(getDrawLayerState());
    return true;
  }

  function compositeToCanvas(targetCanvas, overlayList, borderOpt, filterOpt, isPng) {
    if (!targetCanvas) return targetCanvas;
    const fOpt = cloneFilter(filterOpt), bOpt = Object.assign(cloneBorder(borderOpt), { stampPos: 'none' });
    const hasGeo = window.ProEffects && window.ProEffects.hasGeoActive(fOpt.geo), hasFlt = hasAnyFilterOrGeo(fOpt);
    const hasItems = Array.isArray(overlayList) && overlayList.length > 0;
    const hasBorder = window.ProEffects ? window.ProEffects.hasBorderActive(bOpt) : (bOpt.style && bOpt.style !== 'none');
    if (!hasGeo && !hasFlt && !hasItems && !hasBorder) return targetCanvas;
    if (hasGeo) { const geoC = window.ProEffects.applyGeometry(targetCanvas, fOpt.geo, !isPng); if (geoC && geoC !== targetCanvas) { targetCanvas.width = geoC.width; targetCanvas.height = geoC.height; targetCanvas.getContext('2d').drawImage(geoC, 0, 0); geoC.width = 0; geoC.height = 0; } }
    const tctx = targetCanvas.getContext('2d'); if (!tctx) return targetCanvas;
    const w = targetCanvas.width, h = targetCanvas.height;
    if (window.ProFilters) window.ProFilters.applyAll(targetCanvas, fOpt);
    if (window.ProEffects) window.ProEffects.applyEffects(targetCanvas, fOpt, !!isPng, doubleExpImg);
    let snapForBorder = null, snapForMask = null;
    try {
      if (hasBorder && window.ProEffects && window.ProEffects.renderPhotoWithBorder) { snapForBorder = document.createElement('canvas'); snapForBorder.width = w; snapForBorder.height = h; snapForBorder.getContext('2d').drawImage(targetCanvas, 0, 0, w, h); tctx.clearRect(0, 0, w, h); window.ProEffects.renderPhotoWithBorder(tctx, snapForBorder, bOpt, 0, 0, w, h, { isPng: !!isPng }); }
      if (hasItems && overlayList.some((it) => isClosedShape(it) && (it.maskAmt || 0) > 0)) { snapForMask = document.createElement('canvas'); snapForMask.width = w; snapForMask.height = h; snapForMask.getContext('2d').drawImage(targetCanvas, 0, 0, w, h); }
      if (window.DrawEngine && window.DrawEngine.hasLayersActive(fOpt.drawLayers, fOpt.drawOps)) window.DrawEngine.compositeLayersToTarget(targetCanvas, fOpt.drawLayers, fOpt.drawOps);
      if (hasItems) { tctx.save(); tctx.beginPath(); tctx.rect(0, 0, w, h); tctx.clip(); for (let i = 0; i < overlayList.length; i++) renderItemToCtx(tctx, overlayList[i], 0, 0, w, h, false, snapForMask); tctx.restore(); }
      if (window.ProEffects && window.ProEffects.hasPostDecorActive && window.ProEffects.hasPostDecorActive(fOpt)) window.ProEffects.applyPostDecor(targetCanvas, fOpt, !!isPng);
      const skipOuterRound = bOpt.style === 'shadowCard' || (bOpt.style === 'round' && bOpt.roundShape === 'circle');
      const radVal = skipOuterRound ? 0 : (Number(bOpt.radius) || (bOpt.style === 'round' ? 18 : 0));
      if (radVal > 0 && window.ProEffects) { const bgCol = (bOpt.style === 'round' && bOpt.roundBgMode === 'color') ? (bOpt.bgColor || '#ffffff') : ''; window.ProEffects.applyRoundClipToCanvas(targetCanvas, radVal, !!isPng && !bgCol, bgCol); }
    } finally { if (snapForBorder) { snapForBorder.width = 0; snapForBorder.height = 0; } if (snapForMask) { snapForMask.width = 0; snapForMask.height = 0; } }
    return targetCanvas;
  }

  function destroy() {
    ready = false; cancelDupHold(); stopBlinkTimer(); stopViewAnim(); if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }
    if (canvas) {
      canvas.removeEventListener('pointerdown', onPointerDown); canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp); canvas.removeEventListener('pointercancel', onPointerUp); canvas.removeEventListener('lostpointercapture', onPointerUp); canvas.removeEventListener('click', onCanvasClick);
      window.removeEventListener('blur', clearAllPointers);
      canvas.removeEventListener('wheel', onStageWheel);
      canvas.removeEventListener('touchstart', blockPinchCollision); canvas.removeEventListener('gesturestart', blockPinchCollision); canvas.removeEventListener('gesturechange', blockPinchCollision);
      canvas.width = 0; canvas.height = 0; canvas.remove(); canvas = null;
    }
    if (baseCanvas) { baseCanvas.width = 0; baseCanvas.height = 0; baseCanvas = null; }
    if (filteredCanvas) { filteredCanvas.width = 0; filteredCanvas.height = 0; filteredCanvas = null; }
    if (postScratch) { postScratch.width = 0; postScratch.height = 0; postScratch = null; }
    if (arrowScratch) { arrowScratch.width = 0; arrowScratch.height = 0; arrowScratch = null; }
    disposeDrawLayerCanvases(); disposeCutSnap(); cutState = null;
    if (liveStrokeCanvas) { liveStrokeCanvas.width = 0; liveStrokeCanvas.height = 0; liveStrokeCanvas = null; }
    if (sideLayerBar) { sideLayerBar.remove(); sideLayerBar = null; }
    stagePointers.clear(); stagePinch = null; activeDrawStroke = null; shapePhotoPanId = null; pendingPhotoItem = null;
    ctx = null; stageEl = null; baseW = 0; baseH = 0; items = []; frameBorder = defBorder(); filterCfg = defFilter();
    compareOrig = false; selectedId = null; editingId = null; curveEditId = null; undoStack = []; redoStack = []; snapLines = []; drag = null;
  }

  const NATIVE_SHAPE_SET = new Set(['rect', 'roundRect', 'circle', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'heart', 'line', 'arrow', 'dblArrow']);
  function isNativeTextItem(it) { return !!(it && it.kind === 'text' && !hasCurveActive(it) && it.align !== 'vertical'); }
  function isNativeShapeItem(it) {
    if (!it || it.kind !== 'shape') return false;
    if (!NATIVE_SHAPE_SET.has(it.shape || '')) return false;
    if (it.is3d || (Number(it.depth3d) || 0) > 0.005 || it.fillImgUrl || (Number(it.maskAmt) || 0) > 0 || Math.abs(Number(it.bendY) || 0) > 0.01) return false;
    return true;
  }
  function extractHybridPage(targetCanvas, overlayList, borderOpt, filterOpt, isPng) {
    const list = Array.isArray(overlayList) ? overlayList : [];
    const bgOverlays = [], nativeItems = [];
    const w = targetCanvas ? targetCanvas.width : 1080, h = targetCanvas ? targetCanvas.height : 1440;
    const mctx = targetCanvas ? targetCanvas.getContext('2d') : ctx;
    const refMin = Math.min(w, h);
    for (let i = 0; i < list.length; i++) {
      const it = list[i]; if (!it) continue;
      if (isNativeTextItem(it) && mctx) {
        const box = measureItemBoxPx(mctx, it, w, h);
        const runs = normalizeRuns(it.runs, it.text || '', it).map((r) => {
          const sr = Number(r.sizeRatio) || it.fontRatio || 0.05;
          return {
            text: String(r.text == null ? '' : r.text).replace(/\u200B/g, ''), fontFamily: String(r.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim() || 'Noto Sans KR',
            color: r.color || it.color || '#111827', bold: !!r.bold, underline: r.underline || 'none',
            sizeRatio: sr, sizePt: Math.max(6, Math.min(96, (sr * refMin) * 72 / Math.max(96, (outputMeta && outputMeta.dpi) || 300))),
            align: r.align || it.align || 'center'
          };
        });
        nativeItems.push({
          kind: 'text', x: it.x, y: it.y, wN: Math.min(0.98, (box.w * 1.08) / Math.max(1, w)), hN: Math.min(0.98, (box.h * 1.12) / Math.max(1, h)),
          rot: Number(it.rot) || 0, align: it.align || 'center', lineHeight: Number(it.lineHeight) || 1.6,
          bgStyle: it.bgStyle || 'none', bgColor: it.bgColor || '', bgOpacity: it.bgOpacity != null ? Number(it.bgOpacity) : 85,
          opacity: it.opacity != null ? Number(it.opacity) : 100, runs
        });
      } else if (isNativeShapeItem(it) && mctx) {
        const box = measureItemBoxPx(mctx, it, w, h);
        const inRuns = (it.innerText && it.innerText.trim()) ? normalizeRuns(it.innerRuns, it.innerText, { fontFamily: it.textFontFamily || 'Noto Sans KR', color: it.textColor || (it.fill ? '#ffffff' : it.color || '#111827'), bold: !!it.textBold, fontRatio: it.textSizeRatio || 0.06 }).map((r) => {
          const sr = Number(r.sizeRatio) || it.textSizeRatio || 0.06;
          return {
            text: String(r.text == null ? '' : r.text).replace(/\u200B/g, ''), fontFamily: String(r.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim() || 'Noto Sans KR',
            color: r.color || '#111827', bold: !!r.bold, underline: r.underline || 'none',
            sizeRatio: sr, sizePt: Math.max(6, Math.min(72, (sr * refMin) * 72 / Math.max(96, (outputMeta && outputMeta.dpi) || 300))),
            align: 'center'
          };
        }) : [];
        nativeItems.push({
          kind: 'shape', shape: it.shape, x: it.x, y: it.y, wN: box.w / Math.max(1, w), hN: box.h / Math.max(1, h),
          rot: Number(it.rot) || 0, color: it.color || '#ef4444', fill: !!it.fill,
          strokeWidthPt: Math.max(0.75, Math.min(18, (Number(it.strokeWidth) || 3) * 0.75)),
          opacity: it.opacity != null ? Number(it.opacity) : 100, innerRuns: inRuns
        });
      } else {
        bgOverlays.push(it);
      }
    }
    if (targetCanvas) compositeToCanvas(targetCanvas, bgOverlays, borderOpt, filterOpt, isPng);
    return { canvas: targetCanvas, nativeItems };
  }

  return {
    init, destroy, forceResize: resizeStage, setBaseCanvas, loadState, setCanvasMode, setDoubleExpUrl, extractHybridPage,
    getDocGuideMode: () => docGuideMode, setDocGuideMode: (m) => { docGuideMode = Math.max(0, Math.min(3, Number(m) || 0)); syncSideLayerTabs(); requestDraw(); return docGuideMode; },
    getRawBaseCanvas: () => baseCanvas, getDisplayBaseCanvas: () => filteredCanvas || baseCanvas,
    getItems: () => cloneItems(items), getBorder: () => cloneBorder(frameBorder), setBorder,
    getFilter: () => cloneFilter(filterCfg), setFilter, setCompareOrig, getCompareOrig: () => compareOrig,
    setCurveEdit(on) {
      const it = items.find((x) => x.id === selectedId);
      if (!on || !it || it.kind !== 'text') { curveEditId = null; requestDraw(); return false; }
      curveEditId = it.id;
      if (!Array.isArray(it.curvePts) || !it.curvePts.length) it.curvePts = [{ u: 0.5, dy: 0 }];
      requestDraw(); return true;
    },
    isCurveEdit: () => !!(curveEditId && curveEditId === selectedId),
    getCurveState() {
      const it = items.find((x) => x.id === selectedId);
      const isTxt = !!(it && it.kind === 'text');
      const pts = (isTxt && Array.isArray(it.curvePts)) ? it.curvePts : [];
      return { isText: isTxt, active: isTxt && curveEditId === it.id, count: pts.length, max: MAX_CURVE_PTS, hasCurve: hasCurveActive(it) };
    },
    addCurvePoint() {
      const it = items.find((x) => x.id === selectedId);
      if (!it || it.kind !== 'text') return false;
      if (!Array.isArray(it.curvePts)) it.curvePts = [];
      if (it.curvePts.length >= MAX_CURVE_PTS) return false;
      pushUndo(); compareOrig = false;
      if (!it.curvePts.length) it.curvePts.push({ u: 0.5, dy: 0 });
      else {
        const anc = buildCurveAnchors(it.curvePts);
        let bestI = 0, bestGap = -1;
        for (let i = 0; i < anc.length - 1; i++) { const g = anc[i + 1].u - anc[i].u; if (g > bestGap) { bestGap = g; bestI = i; } }
        const midU = Math.max(0.06, Math.min(0.94, (anc[bestI].u + anc[bestI + 1].u) * 0.5));
        const midDy = Math.max(-0.80, Math.min(0.80, evalMonotoneSplineY(anc, midU)));
        it.curvePts.push({ u: Math.round(midU * 1000) / 1000, dy: Math.round(midDy * 1000) / 1000 });
        it.curvePts.sort((a, b) => a.u - b.u);
      }
      curveEditId = it.id; requestDraw(); notifyChange(true); return true;
    },
    removeCurvePoint() {
      const it = items.find((x) => x.id === selectedId);
      if (!it || it.kind !== 'text' || !Array.isArray(it.curvePts) || !it.curvePts.length) return false;
      pushUndo(); compareOrig = false;
      if (it.curvePts.length <= 1) it.curvePts = [{ u: 0.5, dy: 0 }];
      else it.curvePts.pop();
      requestDraw(); notifyChange(true); return true;
    },
    resetCurve() {
      const it = items.find((x) => x.id === selectedId);
      if (!it || it.kind !== 'text') return false;
      pushUndo(); compareOrig = false; it.curvePts = []; curveEditId = null;
      requestDraw(); notifyChange(true); return true;
    },
    getSelected: () => { const s = items.find((x) => x.id === selectedId); return s ? cloneItems([s])[0] : null; },
    getAutoNumItem, upsertAutoNum, hasDateStamp, upsertDateStamp, removeDateStamp, updateDateStampColor,
    getItemScreenBox, setEditingId(id) { editingId = id || null; requestDraw(); },
    isClosedShape, isTextableShape, isAsymShape, flipSelectedAsym, canUndo: () => undoStack.length > 0, canRedo: () => redoStack.length > 0,
    addShape, setShapePhoto, clearShapePhoto, setShapePhotoPan, isShapePhotoPan: () => !!shapePhotoPanId, getActiveBlobUrls, addEmoji, addPhotoSticker, addText,
    moveItemByScreenDelta(id, dx, dy) { const it = items.find((x) => x.id === (id || selectedId)); if (!it) return null; const vr = getViewImgRect(); it.x = Math.max(0.03, Math.min(0.97, it.x + dx / Math.max(1, vr.w))); it.y = Math.max(0.03, Math.min(0.97, it.y + dy / Math.max(1, vr.h))); syncAutoNumTpl(it); requestDraw(); notifyChange(true); return getItemScreenBox(it.id); },
    setMaxWidthRatio(id, ratio) { const it = items.find((x) => x.id === (id || selectedId)); if (!it || it.kind !== 'text') return null; it.maxWidthRatio = Math.max(0.08, Math.min(0.94, Math.round(Number(ratio) * 1000) / 1000)); syncAutoNumTpl(it); requestDraw(); notifyChange(true); return getItemScreenBox(it.id); },
    sampleItemBgHex(id) { const it = items.find((x) => x.id === (id || selectedId)); const src = (!compareOrig && filteredCanvas) ? filteredCanvas : baseCanvas; if (!it || !src || !window.DrawEngine || !window.DrawEngine.sampleColorAt) return ''; return window.DrawEngine.sampleColorAt(src, getVisibleLayerEntries(), it.x, it.y, 2); },
    updateSelected: (p, r) => updateItem(selectedId, p, r), updateItem, scaleItem,
    duplicateSelected, reorderSelected, deleteSelected, clearAll, undo, redo, compositeToCanvas,
    setDrawZoom, getDrawZoom: () => drawView.zoom, resetStageView: animateResetView, clearDrawOnly, setOutputMeta(m) { outputMeta = Object.assign({ mmW: 0, mmH: 0, targetW: 0, targetH: 0, dpi: 300 }, m || {}); requestDraw(); },
    getSnap: () => snapEnabled, setSnap: (on) => { snapEnabled = !!on; if (!snapEnabled) { snapLines = []; lastSnapKey = ''; } syncSideLayerTabs(); requestDraw(); return snapEnabled; },
    getDrawLayerState, addDrawLayer, setActiveDrawLayer, toggleDrawLayerVisible, setDrawLayerOpacity, swapDrawLayers, deleteDrawLayer,
    getCutState, setCutMode, commitCutout, cancelCutout, resetCutSelection: initCutSelection
  };
})();
