/* =========================================================================
 * PicBox Document Export Core Model (js/export-model.js)
 * - A4 세로(210x297mm) / 가로(297x210mm) 자동 전환 및 절대 좌표(mm) 환산
 * - alpha > 0 픽셀 스캔 기반 getTightBoundingBox() 타이트 크롭 + 오프셋 보정
 * - 자유 그리기 연속 획 군집 병합(PNG 폭증 방지) + 저장 전 개체/용량 요약
 * ========================================================================= */
window.PicBoxExportModel = (function () {
  const UNIT = Object.freeze({
    A4_SHORT_MM: 210,
    A4_LONG_MM: 297,
    MM_PER_INCH: 25.4,
    PT_PER_INCH: 72,
    HWPUNIT_PER_MM: (72 / 25.4) * 100,
    HWPUNIT_PER_PT: 100,
    EMU_PER_MM: 36000,
    EMU_PER_PT: 12700,
    EMU_PER_INCH: 914400
  });

  const MAX_CAPTURE_SIDE = 2048;
  const MAX_CAPTURE_PIXELS = 4000000;

  const NATIVE_VECTOR_SHAPES = new Set([
    'rect', 'roundRect', 'circle', 'triangle', 'diamond',
    'pentagon', 'hexagon', 'star', 'heart',
    'line', 'arrow', 'dblArrow'
  ]);

  function xmlEsc(str) {
    return String(str == null ? '' : str)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B\uFFFE\uFFFF]/g, '')
      .replace(/[&<>"']/g, (ch) => (ch === '&' ? '&amp;' : (ch === '<' ? '&lt;' : (ch === '>' ? '&gt;' : (ch === '"' ? '&quot;' : '&apos;')))));
  }

  function safeFontName(fam, fallback) {
    const clean = String(fam || '').split(',')[0].replace(/['"\x00-\x1F<>]/g, '').trim().slice(0, 64);
    return clean || fallback || 'Noto Sans KR';
  }

  function normHex6(col, fallback) {
    const s = String(col || '').replace('#', '').trim();
    if (/^[0-9a-f]{3}$/i.test(s)) return (s[0] + s[0] + s[1] + s[1] + s[2] + s[2]).toUpperCase();
    if (/^[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
    return fallback || '111827';
  }

  function utf8Bytes(str) {
    return new TextEncoder().encode(String(str || ''));
  }

  function sanitizeTextRuns(runs) {
    const out = [];
    (Array.isArray(runs) ? runs : []).forEach((r) => {
      if (!r) return;
      const text = String(r.text == null ? '' : r.text)
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B\uFFFE\uFFFF]/g, '')
        .replace(/\r\n?/g, '\n');
      if (text.length > 0) out.push(Object.assign({}, r, { text }));
    });
    while (out.length > 0) {
      const last = out[out.length - 1];
      const trimmed = last.text.replace(/\n+$/, '');
      if (trimmed.length === 0) out.pop();
      else { last.text = trimmed; break; }
    }
    return out;
  }

  function splitRunsToLines(runs) {
    const lines = [[]];
    sanitizeTextRuns(runs).forEach((r) => {
      const parts = r.text.split('\n');
      parts.forEach((part, idx) => {
        if (idx > 0) lines.push([]);
        if (part.length > 0) lines[lines.length - 1].push(Object.assign({}, r, { text: part }));
      });
    });
    while (lines.length > 1 && lines[lines.length - 1].length === 0) lines.pop();
    return lines;
  }

  /**
   * 알파 채널(alpha > 0) 스캔 기반 타이트 바운딩 박스 계산
   * - 불필요한 투명 여백을 제거하고 안티앨리어싱/그림자 보호용 1~2px 안전 마진 적용
   */
  function getTightBoundingBox(canvas, safeMarginPx) {
    const w = canvas ? canvas.width : 0;
    const h = canvas ? canvas.height : 0;
    if (!(w > 0 && h > 0)) return { cropX: 0, cropY: 0, cropW: 0, cropH: 0, empty: true };

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;

    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 4;
      let rowHit = false;
      for (let x = 0; x < w; x++) {
        if (data[rowOff + (x << 2) + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          rowHit = true;
        }
      }
      if (rowHit) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return { cropX: 0, cropY: 0, cropW: 0, cropH: 0, empty: true };

    const m = Math.max(0, Math.min(2, Math.round(safeMarginPx == null ? 1 : safeMarginPx)));
    const cropX = Math.max(0, minX - m);
    const cropY = Math.max(0, minY - m);
    const right = Math.min(w - 1, maxX + m);
    const bottom = Math.min(h - 1, maxY + m);
    return { cropX, cropY, cropW: right - cropX + 1, cropH: bottom - cropY + 1, empty: false };
  }

  function canvasToBytes(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(async (blob) => {
        if (!blob) { reject(new Error('CANVAS_ENCODE_FAILED')); return; }
        try { resolve(new Uint8Array(await blob.arrayBuffer())); }
        catch (e) { reject(e); }
      }, mime || 'image/png', quality);
    });
  }

  /**
   * 개별 개체 고해상도(2x~3x) 오프스크린 렌더링 + 타이트 크롭 + 좌상단 오프셋 보정
   * finalX = bufOriginX + (cropX / scale), finalY = bufOriginY + (cropY / scale)
   */
  async function captureTightPngObject(opt) {
    const canvasW = opt.canvasW, canvasH = opt.canvasH;
    const estBox = opt.estBox || { x: 0, y: 0, w: canvasW, h: canvasH };
    const pad = opt.bufferPadPx != null ? opt.bufferPadPx : 24;
    const safeMarginPx = opt.safeMarginPx != null ? opt.safeMarginPx : 1;

    const bx0 = Math.max(0, Math.floor(estBox.x - pad));
    const by0 = Math.max(0, Math.floor(estBox.y - pad));
    const bx1 = Math.min(canvasW, Math.ceil(estBox.x + estBox.w + pad));
    const by1 = Math.min(canvasH, Math.ceil(estBox.y + estBox.h + pad));
    const logicalW = Math.max(2, bx1 - bx0);
    const logicalH = Math.max(2, by1 - by0);

    let scale = Math.max(1, Math.min(3, Number(opt.desiredScale) || 2.5));
    if (logicalW * scale > MAX_CAPTURE_SIDE || logicalH * scale > MAX_CAPTURE_SIDE) {
      scale = Math.min(scale, MAX_CAPTURE_SIDE / Math.max(logicalW, logicalH));
    }
    if ((logicalW * scale) * (logicalH * scale) > MAX_CAPTURE_PIXELS) {
      scale = Math.min(scale, Math.sqrt(MAX_CAPTURE_PIXELS / (logicalW * logicalH)));
    }
    scale = Math.max(1, scale);

    const workC = document.createElement('canvas');
    workC.width = Math.max(2, Math.round(logicalW * scale));
    workC.height = Math.max(2, Math.round(logicalH * scale));
    let tightC = null;

    try {
      const wctx = workC.getContext('2d');
      wctx.imageSmoothingEnabled = true;
      wctx.imageSmoothingQuality = 'high';
      wctx.save();
      wctx.scale(scale, scale);
      wctx.translate(-bx0, -by0);
      await opt.renderFn(wctx);
      wctx.restore();

      const tb = getTightBoundingBox(workC, safeMarginPx);
      if (tb.empty || tb.cropW < 1 || tb.cropH < 1) return null;

      tightC = document.createElement('canvas');
      tightC.width = tb.cropW;
      tightC.height = tb.cropH;
      tightC.getContext('2d').drawImage(workC, tb.cropX, tb.cropY, tb.cropW, tb.cropH, 0, 0, tb.cropW, tb.cropH);
      const bytes = await canvasToBytes(tightC, 'image/png');

      return {
        bytes, mime: 'image/png', ext: 'png',
        pixelW: tb.cropW, pixelH: tb.cropH,
        xPx: bx0 + (tb.cropX / scale),
        yPx: by0 + (tb.cropY / scale),
        wPx: tb.cropW / scale,
        hPx: tb.cropH / scale
      };
    } finally {
      workC.width = 0; workC.height = 0;
      if (tightC) { tightC.width = 0; tightC.height = 0; }
    }
  }

  /** 캔버스 논리 px -> A4 물리 mm/pt 매퍼 (가로/세로 자동 전환) */
  function createA4Mapper(canvasW, canvasH, orientation) {
    const cw = Math.max(1, Number(canvasW) || 1080);
    const ch = Math.max(1, Number(canvasH) || 1440);
    const isLandscape = orientation === 'landscape' ? true : (orientation === 'portrait' ? false : (cw > ch));
    const pageWmm = isLandscape ? UNIT.A4_LONG_MM : UNIT.A4_SHORT_MM;
    const pageHmm = isLandscape ? UNIT.A4_SHORT_MM : UNIT.A4_LONG_MM;
    const mmPerPx = Math.min(pageWmm / cw, pageHmm / ch);
    const contentWmm = cw * mmPerPx;
    const contentHmm = ch * mmPerPx;
    const originXmm = (pageWmm - contentWmm) * 0.5;
    const originYmm = (pageHmm - contentHmm) * 0.5;
    const ptPerPx = (mmPerPx * UNIT.PT_PER_INCH) / UNIT.MM_PER_INCH;

    return {
      canvasW: cw, canvasH: ch, isLandscape, pageWmm, pageHmm,
      contentWmm, contentHmm, originXmm, originYmm, mmPerPx, ptPerPx,
      rectPxToMm(xPx, yPx, wPx, hPx) {
        return {
          xMm: originXmm + xPx * mmPerPx,
          yMm: originYmm + yPx * mmPerPx,
          wMm: Math.max(0.5, wPx * mmPerPx),
          hMm: Math.max(0.5, hPx * mmPerPx)
        };
      },
      pxToPt(px) { return Math.max(1, px * ptPerPx); }
    };
  }

  /** 자유 그리기 연속 획 군집 병합기 (mergeMode: 'cluster' | 'layer' | 'each') */
  function groupDrawOpsForExport(ops, canvasW, canvasH, mergeMode, gapPx) {
    const list = Array.isArray(ops) ? ops.filter(Boolean) : [];
    if (!list.length) return [];
    const mode = mergeMode || 'cluster';
    const gap = gapPx != null ? gapPx : 28;

    const calcOpBox = (op) => {
      const minS = Math.min(canvasW, canvasH);
      const pad = Math.max(8, (Number(op.size) || 0.025) * minS * 1.6);
      if (op.type === 'fill') return { x: 0, y: 0, w: canvasW, h: canvasH };
      const pts = Array.isArray(op.pts) ? op.pts : [];
      if (!pts.length) return { x: 0, y: 0, w: canvasW, h: canvasH };
      let minX = canvasW, minY = canvasH, maxX = 0, maxY = 0;
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i].x * canvasW, py = pts[i].y * canvasH;
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
      }
      const x0 = Math.max(0, minX - pad), y0 = Math.max(0, minY - pad);
      const x1 = Math.min(canvasW, maxX + pad), y1 = Math.min(canvasH, maxY + pad);
      return { x: x0, y: y0, w: Math.max(4, x1 - x0), h: Math.max(4, y1 - y0) };
    };

    if (mode === 'layer') return [{ ops: list, estBox: { x: 0, y: 0, w: canvasW, h: canvasH } }];
    if (mode === 'each') return list.map((op) => ({ ops: [op], estBox: calcOpBox(op) }));
    if (list.some((op) => op.tool === 'eraser' || op.type === 'fill' || op.type === 'cutout')) {
      return [{ ops: list, estBox: { x: 0, y: 0, w: canvasW, h: canvasH } }];
    }

    const clusters = [];
    const overlap = (a, b, g) => !(a.x + a.w + g < b.x || b.x + b.w + g < a.x || a.y + a.h + g < b.y || b.y + b.h + g < a.y);
    const merge = (a, b) => {
      const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
      const x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h);
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    };

    list.forEach((op) => {
      const box = calcOpBox(op);
      const prev = clusters[clusters.length - 1];
      if (prev && overlap(prev.estBox, box, gap)) {
        prev.ops.push(op);
        prev.estBox = merge(prev.estBox, box);
      } else {
        clusters.push({ ops: [op], estBox: box });
      }
    });
    return clusters;
  }

  /** 공통 중간 문서 모델 빌드 (mm 절대좌표 + zOrder 정렬 + 텍스트 +4% 여유폭) */
  function buildDocumentModel(pages, meta) {
    const m = meta || {};
    const normPages = (pages || []).map((pg, pageIdx) => {
      const mapper = createA4Mapper(pg.canvasW, pg.canvasH, pg.orientation || 'auto');
      const objects = (pg.objects || []).map((obj, idx) => {
        const padRatio = obj.kind === 'text' ? (Number(obj.widthPadRatio) || 1.04) : 1.0;
        const adjW = obj.wPx * padRatio;
        const adjX = obj.xPx - (adjW - obj.wPx) * 0.5;
        const mmBox = mapper.rectPxToMm(adjX, obj.yPx, adjW, obj.hPx);
        return Object.assign({}, obj, mmBox, {
          id: obj.id || ('p' + (pageIdx + 1) + '_obj' + (idx + 1)),
          zOrder: obj.zOrder != null ? Number(obj.zOrder) : idx,
          rotDeg: Number(obj.rotDeg) || 0,
          opacity: obj.opacity != null ? Math.max(0, Math.min(100, Number(obj.opacity))) : 100
        });
      });
      objects.sort((a, b) => a.zOrder - b.zOrder);
      return {
        pageIndex: pageIdx, mapper,
        pageWmm: mapper.pageWmm, pageHmm: mapper.pageHmm, isLandscape: mapper.isLandscape,
        objects
      };
    });
    return {
      title: String(m.title || 'PicBox Document').slice(0, 80),
      creator: 'PicBox',
      createdAt: new Date().toISOString(),
      pages: normPages
    };
  }

  /** 저장 전 개체 수(텍스트·도형·이미지) 및 예상 용량 요약 */
  function summarizeExportModel(docModel) {
    let textCount = 0, shapeCount = 0, imageCount = 0, bgCount = 0, mediaBytes = 0;
    (docModel && docModel.pages || []).forEach((pg) => {
      (pg.objects || []).forEach((obj) => {
        if (obj.kind === 'bg') { bgCount++; mediaBytes += (obj.bytes && obj.bytes.byteLength) || 0; }
        else if (obj.kind === 'text') textCount++;
        else if (obj.kind === 'shape') shapeCount++;
        else if (obj.kind === 'image') { imageCount++; mediaBytes += (obj.bytes && obj.bytes.byteLength) || 0; }
      });
    });
    const estimatedBytes = mediaBytes + 18000 + ((docModel && docModel.pages && docModel.pages.length) || 1) * 4000;
    const estimatedLabel = estimatedBytes >= 1048576
      ? (estimatedBytes / 1048576).toFixed(2) + ' MB'
      : Math.max(1, Math.round(estimatedBytes / 1024)) + ' KB';
    return {
      pages: (docModel && docModel.pages && docModel.pages.length) || 0,
      bgCount, textCount, shapeCount, imageCount, estimatedBytes, estimatedLabel,
      summaryText: '텍스트 ' + textCount + '개 · 도형 ' + shapeCount + '개 · 개별이미지 ' + imageCount + '개 (배경 ' + bgCount + ') · 예상 ' + estimatedLabel
    };
  }

  /** 공용 ZIP 패키저 (fflate 우선, JSZip 자동 폴백) */
  async function packZipEntries(entriesMap, mimeType) {
    if (window.fflate && typeof window.fflate.zipSync === 'function') {
      const fflateObj = {};
      Object.keys(entriesMap).forEach((path) => {
        const val = entriesMap[path];
        if (val && typeof val === 'object' && val.bytes instanceof Uint8Array) {
          fflateObj[path] = val.store ? [val.bytes, { level: 0 }] : val.bytes;
        } else if (val instanceof Uint8Array) {
          fflateObj[path] = val;
        } else {
          fflateObj[path] = utf8Bytes(String(val || ''));
        }
      });
      return new Blob([window.fflate.zipSync(fflateObj, { level: 1 })], { type: mimeType });
    }
    if (typeof window.JSZip === 'function') {
      const zip = new window.JSZip();
      Object.keys(entriesMap).forEach((path) => {
        const val = entriesMap[path];
        if (val && typeof val === 'object' && val.bytes instanceof Uint8Array) {
          zip.file(path, val.bytes, { compression: val.store ? 'STORE' : 'DEFLATE' });
        } else if (val instanceof Uint8Array) {
          zip.file(path, val);
        } else {
          zip.file(path, String(val || ''));
        }
      });
      return await zip.generateAsync({ type: 'blob', mimeType });
    }
    throw new Error('ZIP_LIBRARY_NOT_FOUND');
  }

  return {
    UNIT, NATIVE_VECTOR_SHAPES, xmlEsc, safeFontName, normHex6, utf8Bytes,
    sanitizeTextRuns, splitRunsToLines, getTightBoundingBox, canvasToBytes,
    captureTightPngObject, createA4Mapper, groupDrawOpsForExport,
    buildDocumentModel, summarizeExportModel, packZipEntries
  };
})();
