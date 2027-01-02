/* =========================================================================
 * PicBox Adapter -> Common Export Model (js/export-adapter-picbox.js)
 * - overlay-editor.js + draw-engine.js 객체 데이터를 개별 편집 요소로 추출
 * - 배경(zOrder=0) + 자유그리기 군집 타이트 PNG + 네이티브 텍스트/도형 + 스티커 타이트 PNG
 * - 저장 전 개체 수/예상 용량 요약 확인 후 .hwpx / .docx / .pptx 생성
 * ========================================================================= */
window.PicBoxExportAdapter = (function () {
  function canExportAsNativeVector(M, it) {
    if (!it || it.kind !== 'shape') return false;
    if (!M.NATIVE_VECTOR_SHAPES.has(it.shape || '')) return false;
    if (it.is3d || (Number(it.depth3d) || 0) > 0.005) return false;
    if (it.fillImgUrl) return false;
    if ((Number(it.maskAmt) || 0) > 0) return false;
    if (Math.abs(Number(it.bendY) || 0) > 0.01) return false;
    return true;
  }

  function canExportAsNativeText(it) {
    if (!it || it.kind !== 'text') return false;
    if (it.align === 'vertical') return false;
    if (Array.isArray(it.curvePts) && it.curvePts.some((cp) => Math.abs(Number(cp && cp.dy) || 0) > 0.004)) return false;
    return true;
  }

  async function extractPicBoxPage(opt) {
    const M = window.PicBoxExportModel;
    const OE = window.OverlayEditor;
    const DE = window.DrawEngine;
    const baseCanvas = opt.baseCanvas;
    const overlays = Array.isArray(opt.overlays) ? opt.overlays : [];
    const frameBorder = opt.frameBorder || null;
    const filterCfg = opt.filterCfg || null;
    const drawMergeMode = opt.drawMergeMode || 'cluster';

    let workBase = baseCanvas;
    let ownedWorkBase = false;
    if (filterCfg && window.ProEffects && window.ProEffects.hasGeoActive(filterCfg.geo)) {
      workBase = window.ProEffects.applyGeometry(baseCanvas, filterCfg.geo, true);
      ownedWorkBase = workBase !== baseCanvas;
    }

    const canvasW = workBase.width, canvasH = workBase.height, refMin = Math.min(canvasW, canvasH);
    const mapper = M.createA4Mapper(canvasW, canvasH, 'auto');
    const objects = [];
    let zSeq = 0;

    const bgC = document.createElement('canvas');
    bgC.width = canvasW; bgC.height = canvasH;
    try {
      const bctx = bgC.getContext('2d');
      bctx.drawImage(workBase, 0, 0, canvasW, canvasH);
      if (window.ProFilters && filterCfg) window.ProFilters.applyAll(bgC, filterCfg);
      if (window.ProEffects && filterCfg) window.ProEffects.applyEffects(bgC, filterCfg, false, null);
      if (window.ProEffects && window.ProEffects.hasBorderActive(frameBorder)) {
        const snap = document.createElement('canvas');
        snap.width = canvasW; snap.height = canvasH;
        snap.getContext('2d').drawImage(bgC, 0, 0);
        bctx.clearRect(0, 0, canvasW, canvasH);
        window.ProEffects.renderPhotoWithBorder(bctx, snap, Object.assign({}, frameBorder, { stampPos: 'none' }), 0, 0, canvasW, canvasH, { isPng: false });
        snap.width = 0; snap.height = 0;
      }

      const bgBytes = await M.canvasToBytes(bgC, 'image/jpeg', 0.94);
      objects.push({
        kind: 'bg', id: 'bg_layer', zOrder: zSeq++,
        xPx: 0, yPx: 0, wPx: canvasW, hPx: canvasH,
        pixelW: canvasW, pixelH: canvasH,
        bytes: bgBytes, ext: 'jpg', mime: 'image/jpeg'
      });

      // 자유 그리기 레이어(L1 -> L2) 개별 타이트 크롭 투명 PNG 추출
      const drawLayers = (DE && filterCfg) ? DE.cloneLayers(filterCfg.drawLayers, filterCfg.drawOps) : [];
      for (let li = 0; li < drawLayers.length; li++) {
        const ly = drawLayers[li];
        if (!ly || ly.visible === false || !Array.isArray(ly.ops) || !ly.ops.length) continue;
        const clusters = M.groupDrawOpsForExport(ly.ops, canvasW, canvasH, drawMergeMode, 28);
        for (let ci = 0; ci < clusters.length; ci++) {
          const cl = clusters[ci];
          const tight = await M.captureTightPngObject({
            canvasW, canvasH, estBox: cl.estBox, bufferPadPx: 26, desiredScale: 2.0, safeMarginPx: 1,
            renderFn: (octx) => {
              const tmpL = document.createElement('canvas');
              tmpL.width = canvasW; tmpL.height = canvasH;
              try {
                DE.renderOpsToLayer(tmpL, bgC, cl.ops, { preview: false });
                octx.save();
                octx.globalAlpha = Math.max(0, Math.min(100, Number(ly.opacity != null ? ly.opacity : 100))) / 100;
                octx.drawImage(tmpL, 0, 0);
                octx.restore();
              } finally {
                tmpL.width = 0; tmpL.height = 0;
              }
            }
          });
          if (tight) objects.push(Object.assign({ kind: 'image', zOrder: zSeq++ }, tight));
        }
      }

      // 오버레이 개체 (텍스트 / 정형 벡터 도형 / 개별 투명 타이트 PNG)
      for (let i = 0; i < overlays.length; i++) {
        const it = overlays[i]; if (!it) continue;

        if (canExportAsNativeText(it)) {
          const measured = (OE && OE.measureSingleItemBox) ? OE.measureSingleItemBox(it, canvasW, canvasH) : null;
          const wPx = measured ? Math.max(36, measured.w) : Math.max(40, (it.maxWidthRatio || 0.45) * canvasW);
          const hPx = measured ? Math.max(20, measured.h) : Math.max(24, (it.fontRatio || 0.05) * refMin * 1.6);
          const rawRuns = (Array.isArray(it.runs) && it.runs.length) ? it.runs : [{ text: it.text || '' }];
          const runs = rawRuns.map((r) => ({
            text: r.text || '',
            fontFamily: r.fontFamily || it.fontFamily || 'Noto Sans KR',
            color: r.color || it.color || '#111827',
            bold: r.bold !== undefined ? !!r.bold : !!it.bold,
            underline: r.underline || 'none',
            align: r.align || it.align || 'center',
            sizePt: mapper.pxToPt((Number(r.sizeRatio) || it.fontRatio || 0.05) * refMin)
          }));
          objects.push({
            kind: 'text', id: it.id, zOrder: zSeq++,
            xPx: it.x * canvasW - wPx * 0.5, yPx: it.y * canvasH - hPx * 0.5,
            wPx, hPx, widthPadRatio: 1.04,
            rotDeg: Number(it.rot) || 0, align: it.align || 'center', lineHeight: Number(it.lineHeight) || 1.35,
            bgStyle: it.bgStyle || 'none', bgColor: it.bgColor || '', bgOpacity: it.bgOpacity != null ? Number(it.bgOpacity) : 85,
            opacity: it.opacity != null ? Number(it.opacity) : 100, runs
          });
          continue;
        }

        if (canExportAsNativeVector(M, it)) {
          const wPx = Math.max(20, (it.w || 0.28) * canvasW);
          const hPx = Math.max(18, (it.h || 0.22) * canvasH);
          const strokeWidthPt = Math.max(0.75, mapper.pxToPt((Number(it.strokeWidth) || 3) * (refMin / 320)));
          const innerRuns = (it.innerText && it.innerText.trim())
            ? ((Array.isArray(it.innerRuns) && it.innerRuns.length) ? it.innerRuns : [{ text: it.innerText }]).map((r) => ({
              text: r.text || '',
              fontFamily: r.fontFamily || it.textFontFamily || 'Noto Sans KR',
              color: r.color || it.textColor || (it.fill ? '#FFFFFF' : it.color || '#111827'),
              bold: r.bold !== undefined ? !!r.bold : !!it.textBold,
              underline: r.underline || 'none',
              sizePt: mapper.pxToPt((Number(r.sizeRatio) || it.textSizeRatio || 0.06) * refMin)
            }))
            : [];
          objects.push({
            kind: 'shape', id: it.id, zOrder: zSeq++, shape: it.shape,
            xPx: it.x * canvasW - wPx * 0.5, yPx: it.y * canvasH - hPx * 0.5, wPx, hPx,
            rotDeg: Number(it.rot) || 0, color: it.color || '#EF4444', fill: !!it.fill,
            strokeWidthPt, opacity: it.opacity != null ? Number(it.opacity) : 100, innerRuns
          });
          continue;
        }

        if (OE && OE.renderSingleItemToCtx) {
          const measured = OE.measureSingleItemBox ? OE.measureSingleItemBox(it, canvasW, canvasH) : null;
          const rawW = measured ? measured.w : (it.kind === 'emoji' ? (it.sizeRatio || 0.22) * refMin : Math.max(40, (it.w || 0.36) * canvasW));
          const rawH = measured ? measured.h : (it.kind === 'emoji' ? (it.sizeRatio || 0.22) * refMin : Math.max(40, (it.h || 0.36) * canvasH));
          const diag = Math.hypot(rawW, rawH);
          const estBox = { x: it.x * canvasW - diag * 0.65, y: it.y * canvasH - diag * 0.65, w: diag * 1.3, h: diag * 1.3 };
          const tight = await M.captureTightPngObject({
            canvasW, canvasH, estBox, bufferPadPx: 28, desiredScale: 2.5, safeMarginPx: 1,
            renderFn: (octx) => OE.renderSingleItemToCtx(octx, it, canvasW, canvasH, bgC)
          });
          if (tight) objects.push(Object.assign({ kind: 'image', id: it.id, zOrder: zSeq++ }, tight));
        }
      }

      return { canvasW, canvasH, objects };
    } finally {
      bgC.width = 0; bgC.height = 0;
      if (ownedWorkBase && workBase) { workBase.width = 0; workBase.height = 0; }
    }
  }

  async function exportDocument(opt) {
    const M = window.PicBoxExportModel;
    const docModel = M.buildDocumentModel(opt.pagesData, { title: opt.title });
    const summary = M.summarizeExportModel(docModel);
    if (typeof opt.onBeforeSave === 'function') {
      const ok = await opt.onBeforeSave(summary, docModel);
      if (ok === false) return null;
    }
    let blob = null;
    if (opt.format === 'hwpx') blob = await window.PicBoxExportHwpx.exportToHwpx(docModel);
    else if (opt.format === 'docx') blob = await window.PicBoxExportDocx.exportToDocx(docModel);
    else if (opt.format === 'pptx') blob = await window.PicBoxExportPptx.exportToPptx(docModel);
    else throw new Error('UNSUPPORTED_FORMAT');
    return { blob, summary };
  }

  return { extractPicBoxPage, exportDocument };
})();
