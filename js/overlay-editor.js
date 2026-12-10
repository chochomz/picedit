window.OverlayEditor = (function () {
  let stageEl = null, canvas = null, ctx = null;
  let baseCanvas = null, baseW = 0, baseH = 0;
  let stageW = 0, stageH = 0, dpr = 1;
  let imgRect = { x: 0, y: 0, w: 100, h: 100 };

  let items = [];
  let selectedId = null;
  let undoStack = [];
  let snapLines = [];
  let lastSnapKey = '';
  let rafId = 0, dirty = false, ready = false;
  let resizeObs = null;

  let onChangeCb = null;
  let onSelectCb = null;
  let onTextDblTapCb = null;

  let drag = null;
  let lastTap = { time: 0, id: null };

  const HANDLE_R = 10;
  const HANDLE_HIT = 20;
  const ROT_OFFSET = 22;
  const SNAP_PX = 7;

  function cloneItems(list) {
    return (list || []).map((it) => Object.assign({}, it));
  }

  function pushUndo() {
    undoStack.push(cloneItems(items));
    if (undoStack.length > 25) undoStack.shift();
  }

  function isLightColor(hex) {
    const m = String(hex || '').replace('#', '');
    if (m.length !== 6) return false;
    const r = parseInt(m.slice(0, 2), 16);
    const g = parseInt(m.slice(2, 4), 16);
    const b = parseInt(m.slice(4, 6), 16);
    return (r * 0.299 + g * 0.587 + b * 0.114) > 168;
  }

  function drawRoundRectPath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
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

  function measureItemBoxPx(c, it, refW, refH) {
    if (it.kind === 'text') {
      const refMin = Math.min(refW, refH);
      const fontPx = Math.max(10, (it.fontRatio || 0.09) * refMin);
      const wt = it.bold ? '700' : '400';
      const fam = it.fontFamily || "'Noto Sans KR', sans-serif";
      c.save();
      c.font = `${wt} ${fontPx}px ${fam}`;
      const lines = String(it.text || '텍스트').split('\n');
      let maxW = 0;
      for (let i = 0; i < lines.length; i++) {
        const tw = c.measureText(lines[i] || ' ').width;
        if (tw > maxW) maxW = tw;
      }
      c.restore();
      const padX = fontPx * 0.42;
      const padY = fontPx * 0.28;
      const lineH = fontPx * 1.24;
      return { w: Math.max(28, maxW + padX * 2), h: Math.max(20, lines.length * lineH + padY * 2), fontPx, lineH, lines };
    }
    const w = Math.max(18, (it.w || 0.28) * refW);
    const h = Math.max(18, (it.h || 0.22) * refH);
    return { w, h };
  }

  function renderItemToCtx(c, it, originX, originY, refW, refH) {
    const cx = originX + it.x * refW;
    const cy = originY + it.y * refH;
    const box = measureItemBoxPx(c, it, refW, refH);
    const refMin = Math.min(refW, refH);
    const rotRad = ((it.rot || 0) * Math.PI) / 180;

    c.save();
    c.globalAlpha = Math.max(0.15, Math.min(1, (it.opacity != null ? it.opacity : 100) / 100));
    c.translate(cx, cy);
    if (rotRad) c.rotate(rotRad);

    if (it.kind === 'text') {
      const wt = it.bold ? '700' : '400';
      const fam = it.fontFamily || "'Noto Sans KR', sans-serif";
      c.font = `${wt} ${box.fontPx}px ${fam}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      const col = it.color || '#ffffff';
      const light = isLightColor(col);

      if (it.bgStyle === 'pill') {
        drawRoundRectPath(c, -box.w * 0.5, -box.h * 0.5, box.w, box.h, Math.min(14, box.h * 0.35));
        c.fillStyle = light ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.88)';
        c.fill();
      }

      const startY = -((box.lines.length - 1) * box.lineH) * 0.5;
      for (let i = 0; i < box.lines.length; i++) {
        const ly = startY + i * box.lineH;
        const line = box.lines[i];
        if (it.bgStyle === 'stroke') {
          c.strokeStyle = light ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)';
          c.lineWidth = Math.max(2.2, box.fontPx * 0.14);
          c.strokeText(line, 0, ly);
        } else if (it.bgStyle === 'none') {
          c.shadowColor = light ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.65)';
          c.shadowBlur = Math.max(2, box.fontPx * 0.12);
          c.shadowOffsetY = Math.max(1, box.fontPx * 0.04);
        }
        c.fillStyle = col;
        c.fillText(line, 0, ly);
      }
    } else {
      const hw = box.w * 0.5, hh = box.h * 0.5;
      const lw = Math.max(1.5, (it.strokeWidth || 3) * (refMin / 320));
      const col = it.color || '#ef4444';
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      c.lineCap = 'round';
      c.lineJoin = 'round';

      const sh = it.shape || 'rect';
      if (sh === 'line') {
        c.beginPath();
        c.moveTo(-hw, 0);
        c.lineTo(hw, 0);
        c.stroke();
      } else if (sh === 'arrow') {
        const head = Math.max(lw * 3.4, Math.min(box.w * 0.34, Math.min(box.w, box.h) * 0.52));
        c.beginPath();
        c.moveTo(-hw, 0);
        c.lineTo(hw - head * 0.65, 0);
        c.stroke();
        c.beginPath();
        c.moveTo(hw, 0);
        c.lineTo(hw - head, -head * 0.58);
        c.lineTo(hw - head * 0.78, 0);
        c.lineTo(hw - head, head * 0.58);
        c.closePath();
        c.fill();
      } else if (sh === 'rect') {
        c.beginPath();
        c.rect(-hw, -hh, box.w, box.h);
        if (it.fill) c.fill(); else c.stroke();
      } else if (sh === 'roundRect') {
        drawRoundRectPath(c, -hw, -hh, box.w, box.h, Math.min(box.w, box.h) * 0.22);
        if (it.fill) c.fill(); else c.stroke();
      } else if (sh === 'circle') {
        c.beginPath();
        c.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
        if (it.fill) c.fill(); else c.stroke();
      } else if (sh === 'triangle') {
        c.beginPath();
        c.moveTo(0, -hh);
        c.lineTo(hw, hh);
        c.lineTo(-hw, hh);
        c.closePath();
        if (it.fill) c.fill(); else c.stroke();
      } else if (sh === 'star') {
        c.beginPath();
        for (let k = 0; k < 10; k++) {
          const ang = -Math.PI * 0.5 + (k * Math.PI) / 5;
          const rad = (k % 2 === 0) ? 1 : 0.42;
          const sx = Math.cos(ang) * hw * rad;
          const sy = Math.sin(ang) * hh * rad;
          if (k === 0) c.moveTo(sx, sy); else c.lineTo(sx, sy);
        }
        c.closePath();
        if (it.fill) c.fill(); else c.stroke();
      } else if (sh === 'bubble') {
        const bodyH = box.h * 0.78;
        const topY = -hh;
        const botY = topY + bodyH;
        const r = Math.min(box.w, bodyH) * 0.22;
        const tailX = -hw + box.w * 0.28;
        c.beginPath();
        c.moveTo(-hw + r, topY);
        c.lineTo(hw - r, topY);
        c.quadraticCurveTo(hw, topY, hw, topY + r);
        c.lineTo(hw, botY - r);
        c.quadraticCurveTo(hw, botY, hw - r, botY);
        c.lineTo(tailX + box.w * 0.14, botY);
        c.lineTo(tailX - box.w * 0.06, hh);
        c.lineTo(tailX, botY);
        c.lineTo(-hw + r, botY);
        c.quadraticCurveTo(-hw, botY, -hw, botY - r);
        c.lineTo(-hw, topY + r);
        c.quadraticCurveTo(-hw, topY, -hw + r, topY);
        c.closePath();
        if (it.fill) c.fill(); else c.stroke();
      }
    }

    c.restore();
    return box;
  }

  function requestDraw() {
    dirty = true;
    if (!rafId) {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (dirty && ready) { dirty = false; draw(); }
      });
    }
  }

  function computeImgRect() {
    if (!(stageW > 0 && stageH > 0) || !(baseW > 0 && baseH > 0)) return;
    const pad = 16;
    const availW = Math.max(40, stageW - pad * 2);
    const availH = Math.max(40, stageH - pad * 2);
    const ratio = baseW / baseH;
    let w, h;
    if (availW / availH > ratio) { h = availH; w = h * ratio; }
    else { w = availW; h = w / ratio; }
    imgRect = { x: (stageW - w) * 0.5, y: (stageH - h) * 0.5, w, h };
  }

  function resizeStage() {
    if (!stageEl || !canvas) return;
    const rect = stageEl.getBoundingClientRect();
    stageW = Math.max(160, Math.round(rect.width));
    stageH = Math.max(160, Math.round(rect.height));
    dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(stageW * dpr);
    canvas.height = Math.round(stageH * dpr);
    computeImgRect();
    requestDraw();
  }

  function drawSelectionUI(it) {
    const cx = imgRect.x + it.x * imgRect.w;
    const cy = imgRect.y + it.y * imgRect.h;
    const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h);
    const pad = 6;
    const hw = box.w * 0.5 + pad;
    const hh = box.h * 0.5 + pad;
    const rotRad = ((it.rot || 0) * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    if (rotRad) ctx.rotate(rotRad);

    // 선택 점선 박스
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.setLineDash([]);

    // 상단 회전 연결선 + 원형 노브
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(0, -hh - ROT_OFFSET);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -hh - ROT_OFFSET, HANDLE_R - 1, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 회전 아이콘(작은 점)
    ctx.beginPath();
    ctx.arc(0, -hh - ROT_OFFSET, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();

    // 우하단 크기조절 핸들
    ctx.beginPath();
    ctx.arc(hw, hh, HANDLE_R, 0, Math.PI * 2);
    ctx.fillStyle = '#0ea5e9';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hw - 3.5, hh - 3.5); ctx.lineTo(hw + 3.5, hh + 3.5);
    ctx.moveTo(hw + 0.5, hh + 3.5); ctx.lineTo(hw + 3.5, hh + 3.5); ctx.lineTo(hw + 3.5, hh + 0.5);
    ctx.stroke();

    // 우상단 즉시 삭제(X) 핸들
    ctx.beginPath();
    ctx.arc(hw, -hh, HANDLE_R, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hw - 3.5, -hh - 3.5); ctx.lineTo(hw + 3.5, -hh + 3.5);
    ctx.moveTo(hw + 3.5, -hh - 3.5); ctx.lineTo(hw - 3.5, -hh + 3.5);
    ctx.stroke();

    ctx.restore();
  }

  function draw() {
    if (!ctx || !canvas) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, stageW, stageH);

    if (baseCanvas && baseW > 0 && baseH > 0) {
      // 고정 이미지 외곽 그림자 + 프레임
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(imgRect.x, imgRect.y, imgRect.w, imgRect.h);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(imgRect.x, imgRect.y, imgRect.w, imgRect.h);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(baseCanvas, imgRect.x, imgRect.y, imgRect.w, imgRect.h);

      for (let i = 0; i < items.length; i++) {
        renderItemToCtx(ctx, items[i], imgRect.x, imgRect.y, imgRect.w, imgRect.h);
      }

      // 중앙 자석 스냅 가이드선
      for (let i = 0; i < snapLines.length; i++) {
        const sl = snapLines[i];
        ctx.save();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        if (sl === 'v') {
          ctx.moveTo(imgRect.x + imgRect.w * 0.5, imgRect.y);
          ctx.lineTo(imgRect.x + imgRect.w * 0.5, imgRect.y + imgRect.h);
        } else {
          ctx.moveTo(imgRect.x, imgRect.y + imgRect.h * 0.5);
          ctx.lineTo(imgRect.x + imgRect.w, imgRect.y + imgRect.h * 0.5);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 선택 UI는 이미지 클립 바깥까지 선명히 표시
      const sel = items.find((x) => x.id === selectedId);
      if (sel) drawSelectionUI(sel);
    }
    ctx.restore();
  }

  function toItemLocal(pt, it) {
    const cx = imgRect.x + it.x * imgRect.w;
    const cy = imgRect.y + it.y * imgRect.h;
    const vx = pt.x - cx, vy = pt.y - cy;
    const rad = (-(it.rot || 0) * Math.PI) / 180;
    const c = Math.cos(rad), s = Math.sin(rad);
    return { lx: vx * c - vy * s, ly: vx * s + vy * c };
  }

  function hitTestHandles(pt, it) {
    const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h);
    const pad = 6;
    const hw = box.w * 0.5 + pad;
    const hh = box.h * 0.5 + pad;
    const { lx, ly } = toItemLocal(pt, it);
    if (Math.hypot(lx - hw, ly + hh) <= HANDLE_HIT) return 'delete';
    if (Math.hypot(lx - hw, ly - hh) <= HANDLE_HIT) return 'resize';
    if (Math.hypot(lx, ly + hh + ROT_OFFSET) <= HANDLE_HIT) return 'rotate';
    return null;
  }

  function hitTestItem(pt) {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const box = measureItemBoxPx(ctx, it, imgRect.w, imgRect.h);
      const { lx, ly } = toItemLocal(pt, it);
      const pad = 10;
      if (Math.abs(lx) <= box.w * 0.5 + pad && Math.abs(ly) <= box.h * 0.5 + pad) {
        return it;
      }
    }
    return null;
  }

  function getLocalPt(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function notifyChange(emitPreview) {
    if (onChangeCb) onChangeCb(cloneItems(items), !!emitPreview);
  }

  function notifySelect() {
    const sel = items.find((x) => x.id === selectedId) || null;
    if (onSelectCb) onSelectCb(sel ? Object.assign({}, sel) : null);
  }

  function onPointerDown(e) {
    if (!ready || !baseCanvas) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const pt = getLocalPt(e);

    const curSel = items.find((x) => x.id === selectedId);
    if (curSel) {
      const h = hitTestHandles(pt, curSel);
      if (h === 'delete') {
        deleteSelected();
        return;
      }
      if (h === 'resize') {
        pushUndo();
        const cx = imgRect.x + curSel.x * imgRect.w;
        const cy = imgRect.y + curSel.y * imgRect.h;
        drag = {
          kind: 'resize', id: curSel.id, pointerId: e.pointerId,
          cx, cy, startDist: Math.max(12, Math.hypot(pt.x - cx, pt.y - cy)),
          startW: curSel.w || 0.25, startH: curSel.h || 0.2, startFontRatio: curSel.fontRatio || 0.09,
          moved: false
        };
        return;
      }
      if (h === 'rotate') {
        pushUndo();
        const cx = imgRect.x + curSel.x * imgRect.w;
        const cy = imgRect.y + curSel.y * imgRect.h;
        drag = {
          kind: 'rotate', id: curSel.id, pointerId: e.pointerId,
          cx, cy, startAng: Math.atan2(pt.y - cy, pt.x - cx), startRot: curSel.rot || 0,
          moved: false
        };
        return;
      }
    }

    const hit = hitTestItem(pt);
    if (hit) {
      const now = Date.now();
      if (hit.kind === 'text' && lastTap.id === hit.id && (now - lastTap.time) < 340) {
        lastTap = { time: 0, id: null };
        selectedId = hit.id;
        notifySelect();
        requestDraw();
        if (onTextDblTapCb) onTextDblTapCb(Object.assign({}, hit));
        return;
      }
      lastTap = { time: now, id: hit.id };
      selectedId = hit.id;
      // 선택한 요소를 최상단 레이어로 올림
      const idx = items.indexOf(hit);
      if (idx >= 0 && idx < items.length - 1) {
        items.splice(idx, 1);
        items.push(hit);
      }
      pushUndo();
      drag = {
        kind: 'move', id: hit.id, pointerId: e.pointerId,
        startX: pt.x, startY: pt.y, origX: hit.x, origY: hit.y,
        moved: false
      };
      notifySelect();
      requestDraw();
    } else {
      selectedId = null;
      drag = null;
      notifySelect();
      requestDraw();
    }
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const it = items.find((x) => x.id === drag.id);
    if (!it) return;
    const pt = getLocalPt(e);

    if (drag.kind === 'move') {
      const dx = (pt.x - drag.startX) / Math.max(1, imgRect.w);
      const dy = (pt.y - drag.startY) / Math.max(1, imgRect.h);
      if (Math.abs(pt.x - drag.startX) > 2 || Math.abs(pt.y - drag.startY) > 2) drag.moved = true;
      let nx = Math.max(0.03, Math.min(0.97, drag.origX + dx));
      let ny = Math.max(0.03, Math.min(0.97, drag.origY + dy));

      const sl = [];
      const snapTolX = SNAP_PX / Math.max(1, imgRect.w);
      const snapTolY = SNAP_PX / Math.max(1, imgRect.h);
      if (Math.abs(nx - 0.5) <= snapTolX) { nx = 0.5; sl.push('v'); }
      if (Math.abs(ny - 0.5) <= snapTolY) { ny = 0.5; sl.push('h'); }
      snapLines = sl;
      const key = sl.join('|');
      if (key && key !== lastSnapKey && navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
      lastSnapKey = key;

      it.x = nx; it.y = ny;
      requestDraw();
    } else if (drag.kind === 'resize') {
      drag.moved = true;
      if (it.kind === 'text') {
        const curDist = Math.max(10, Math.hypot(pt.x - drag.cx, pt.y - drag.cy));
        const mult = curDist / drag.startDist;
        it.fontRatio = Math.max(0.035, Math.min(0.32, drag.startFontRatio * mult));
      } else {
        const loc = toItemLocal(pt, it);
        const nw = Math.max(0.06, Math.min(0.96, (Math.abs(loc.lx) * 2) / Math.max(1, imgRect.w)));
        const nh = Math.max(0.05, Math.min(0.96, (Math.abs(loc.ly) * 2) / Math.max(1, imgRect.h)));
        it.w = nw;
        it.h = (it.shape === 'line') ? Math.max(0.06, drag.startH) : nh;
      }
      notifySelect();
      requestDraw();
    } else if (drag.kind === 'rotate') {
      drag.moved = true;
      const curAng = Math.atan2(pt.y - drag.cy, pt.x - drag.cx);
      let deg = drag.startRot + ((curAng - drag.startAng) * 180) / Math.PI;
      deg = ((deg + 180) % 360 + 360) % 360 - 180;
      const snaps = [-180, -90, 0, 90, 180];
      for (let i = 0; i < snaps.length; i++) {
        if (Math.abs(deg - snaps[i]) <= 3.5) { deg = snaps[i] === -180 ? 180 : snaps[i]; break; }
      }
      it.rot = Math.round(deg * 10) / 10;
      requestDraw();
    }
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const didMove = drag.moved;
    drag = null;
    snapLines = [];
    lastSnapKey = '';
    if (!didMove && undoStack.length) undoStack.pop();
    requestDraw();
    if (didMove) notifyChange(true);
  }

  function init(stageNode, opts) {
    destroy();
    if (!stageNode) return;
    stageEl = stageNode;
    onChangeCb = opts && opts.onChange;
    onSelectCb = opts && opts.onSelect;
    onTextDblTapCb = opts && opts.onTextDblTap;

    canvas = document.createElement('canvas');
    canvas.className = 'ov-canvas';
    ctx = canvas.getContext('2d');
    stageEl.appendChild(canvas);

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => resizeStage());
      resizeObs.observe(stageEl);
    }
    ready = true;
    resizeStage();
  }

  function setBaseCanvas(srcCanvas) {
    if (baseCanvas) { baseCanvas.width = 0; baseCanvas.height = 0; baseCanvas = null; }
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) {
      baseW = 0; baseH = 0;
      requestDraw();
      return;
    }
    const maxSide = 640;
    const sc = Math.min(1, maxSide / Math.max(srcCanvas.width, srcCanvas.height));
    baseW = Math.max(32, Math.round(srcCanvas.width * sc));
    baseH = Math.max(32, Math.round(srcCanvas.height * sc));
    baseCanvas = document.createElement('canvas');
    baseCanvas.width = baseW;
    baseCanvas.height = baseH;
    const bctx = baseCanvas.getContext('2d');
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'high';
    bctx.drawImage(srcCanvas, 0, 0, baseW, baseH);
    computeImgRect();
    requestDraw();
  }

  function loadItems(list) {
    items = cloneItems(list);
    selectedId = null;
    undoStack = [];
    notifySelect();
    requestDraw();
  }

  function addShape(shapeType, style) {
    if (!baseCanvas) return null;
    pushUndo();
    const isLine = shapeType === 'line' || shapeType === 'arrow';
    const item = {
      id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      kind: 'shape',
      shape: shapeType || 'rect',
      x: 0.5,
      y: 0.5,
      w: isLine ? 0.42 : 0.30,
      h: isLine ? 0.10 : 0.24,
      rot: 0,
      color: (style && style.color) || '#ef4444',
      strokeWidth: Number(style && style.strokeWidth) || 3,
      fill: !!(style && style.fill),
      opacity: Number(style && style.opacity) || 100
    };
    items.push(item);
    selectedId = item.id;
    notifySelect();
    notifyChange(true);
    requestDraw();
    return item;
  }

  function addText(text, style) {
    if (!baseCanvas) return null;
    const clean = String(text || '').trim();
    if (!clean) return null;
    pushUndo();
    const fam = (style && style.fontFamily) || "'Noto Sans KR', sans-serif";
    const sizeVal = Number(style && style.fontSize) || 36;
    const item = {
      id: 'ov_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      kind: 'text',
      text: clean,
      x: 0.5,
      y: 0.5,
      fontRatio: Math.max(0.035, Math.min(0.32, sizeVal / 360)),
      fontFamily: fam,
      bold: style && style.bold !== undefined ? !!style.bold : true,
      bgStyle: (style && style.bgStyle) || 'stroke',
      color: (style && style.color) || '#ffffff',
      rot: 0,
      opacity: Number(style && style.opacity) || 100
    };
    items.push(item);
    selectedId = item.id;
    if (document.fonts && document.fonts.load) {
      document.fonts.load(`${item.bold ? '700' : '400'} 24px ${fam}`).then(() => { requestDraw(); notifyChange(true); }).catch(() => {});
    }
    notifySelect();
    notifyChange(true);
    requestDraw();
    return item;
  }

  function updateSelected(patch, recordUndo) {
    const it = items.find((x) => x.id === selectedId);
    if (!it || !patch) return false;
    if (recordUndo) pushUndo();
    if (patch.fontSize != null && it.kind === 'text') {
      it.fontRatio = Math.max(0.035, Math.min(0.32, Number(patch.fontSize) / 360));
    }
    const keys = ['text', 'color', 'strokeWidth', 'fill', 'opacity', 'fontFamily', 'bold', 'bgStyle'];
    keys.forEach((k) => { if (patch[k] !== undefined) it[k] = patch[k]; });
    if (patch.fontFamily && it.kind === 'text' && document.fonts && document.fonts.load) {
      document.fonts.load(`${it.bold ? '700' : '400'} 24px ${patch.fontFamily}`).then(() => { requestDraw(); notifyChange(true); }).catch(() => {});
    }
    requestDraw();
    notifyChange(true);
    return true;
  }

  function deleteSelected() {
    const idx = items.findIndex((x) => x.id === selectedId);
    if (idx < 0) return false;
    pushUndo();
    items.splice(idx, 1);
    selectedId = null;
    notifySelect();
    notifyChange(true);
    requestDraw();
    return true;
  }

  function clearAll() {
    if (!items.length) return false;
    pushUndo();
    items = [];
    selectedId = null;
    notifySelect();
    notifyChange(true);
    requestDraw();
    return true;
  }

  function undo() {
    if (!undoStack.length) return false;
    items = undoStack.pop();
    if (!items.some((x) => x.id === selectedId)) selectedId = null;
    notifySelect();
    notifyChange(true);
    requestDraw();
    return true;
  }

  function compositeToCanvas(targetCanvas, overlayList) {
    if (!targetCanvas || !Array.isArray(overlayList) || !overlayList.length) return targetCanvas;
    const tctx = targetCanvas.getContext('2d');
    if (!tctx) return targetCanvas;
    const w = targetCanvas.width, h = targetCanvas.height;
    tctx.save();
    tctx.beginPath();
    tctx.rect(0, 0, w, h);
    tctx.clip();
    for (let i = 0; i < overlayList.length; i++) {
      renderItemToCtx(tctx, overlayList[i], 0, 0, w, h);
    }
    tctx.restore();
    return targetCanvas;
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
      canvas.width = 0; canvas.height = 0;
      canvas.remove();
      canvas = null;
    }
    if (baseCanvas) { baseCanvas.width = 0; baseCanvas.height = 0; baseCanvas = null; }
    ctx = null; stageEl = null; baseW = 0; baseH = 0;
    items = []; selectedId = null; undoStack = []; snapLines = []; drag = null;
  }

  return {
    init,
    destroy,
    setBaseCanvas,
    loadItems,
    getItems: () => cloneItems(items),
    getSelected: () => { const s = items.find((x) => x.id === selectedId); return s ? Object.assign({}, s) : null; },
    canUndo: () => undoStack.length > 0,
    addShape,
    addText,
    updateSelected,
    deleteSelected,
    clearAll,
    undo,
    compositeToCanvas
  };
})();