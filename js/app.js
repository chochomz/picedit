(function () {
  window.__PICBOX_VER = '2.8.18';

  const defFilter = () => (window.ProFilters ? window.ProFilters.defaultConfig() : (window.FilterEngine ? window.FilterEngine.defaultConfig() : { tone: 'none', toneAmt: 75, bwDir: 'all', grain: 0, blur: 0, vignette: 0, decor: 'none', curlCorner: 'br', curlStyle: 'curl', decorAmt: 35 }));
  const getDev = () => (window.ImageConverter && window.ImageConverter.detectDeviceProfile ? window.ImageConverter.detectDeviceProfile() : { kind: 'phone', isDesktop: false, isTablet: false, isPhone: true, isIOS: false, isIPad: false, isAndroid: false, isSamsung: false, isMobile: true, memGb: 3, maxPhotosAbs: 30, useStreaming: false });

  /* v2.5.1: 기본 규격 'daily' (일상 고화질 1080px), 문자 기본 굵기 '가늘게'(bold: false) */
  const state = {
    mode: 'portrait', presetId: 'daily', fmt: 'jpg', dpi: 300, maxKb: 0,
    pdfMode: 'fit', gifMode: 'single', swapped: false, userDimsDirty: false,
    adjMode: 'zoom', curZoom: 1, curRot: 0, maxPhotos: 30, dimBlocked: false, overCount: false,
    photos: [], activeIdx: -1, editIdx: -1, editIdx03: -1, pvViewIdx: -1, openAcc: null, inlineEditId: null, wordEditId: null,
    fontTab: 0, fontPage: 0, pvTab: 'worked', batchOutMode: 'each', iosBatchOffset: 0, slotShowLimit: 100,
    isSaving: false, saveAborted: false,
    ovStyle: {
      tab: 'shape', color: '#ef4444', bgColor: '', bgOpacity: 85, colorTarget: 'text',
      inlineAdjMode: 'size', lineHeight: 1.3, strokeWidth: 3, fill: false, shape3d: false,
      fontFamily: "'Noto Sans KR', sans-serif", fontSize: 20, bold: false, underline: 'none', ulColor: '', align: 'center',
      bgStyle: 'none', strokeOn: false, bgPad: 100, strokePad: 100, shadowAmt: 100, sizeSliderMode: '', shadow: false, opacity: 100, borderStyle: 'none', borderWidth: 12, maskMode: 'mosaic', maskAmt: 0
    }
  };

  const $ = (id) => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const isUnlocked = () => !!(window.AppGate && typeof window.AppGate.isUnlocked === 'function' && window.AppGate.isUnlocked());
  const toast = (msg) => { if (window.AppGate && typeof window.AppGate.toast === 'function') window.AppGate.toast(msg); };
  const getLimits = () => (window.ImageConverter && window.ImageConverter.MOBILE_LIMITS) || { MAX_OUT_DIM: 4096, MAX_OUT_PIXELS: 8300000, ORIG_MAX_OUT_DIM: 4096, ORIG_MAX_OUT_PIXELS: 16777216, MAX_PHOTOS_ABS: 30 };
  const nextTick = () => new Promise((r) => setTimeout(r, 0));

  let previewTimer = null, previewSeq = 0, pvBatchSeq = 0, editorLoadSeq = 0;
  let isInitCropCallback = false, suppressNextCropMark = false, isRestoringSpec = false;
  let customLockRatio = 413 / 531, syncingCustom = false, syncingOvUI = false, openDd = null, isComposing = false, savedRichRange = null;
  let editOrigSnap = null, pendingTypingStyle = null, pendingStyleFromBlur = false, wordEmojiCat = 0;
  const MAX_STAGE_UNDO = 10;
  let stage04UndoStack = [], stage04RedoStack = [];
  function revokeDetachedSnap(snap) {
    if (!snap || !Array.isArray(snap.removedBgSheets)) return;
    snap.removedBgSheets.forEach((ph) => { if (ph && state.photos.indexOf(ph) < 0) revokePhotoUrls(ph); });
  }
  function disposeStage04Stacks() {
    stage04UndoStack.forEach(revokeDetachedSnap); stage04UndoStack = [];
    stage04RedoStack.forEach(revokeDetachedSnap); stage04RedoStack = [];
  }
  function captureCurrentStage04Snap(detachBg) {
    const prevPh = getEditPhoto(), removedBgSheets = [];
    if (detachBg) {
      for (let i = state.photos.length - 1; i >= 0; i--) {
        if (state.photos[i] && state.photos[i].isBgSheet) {
          removedBgSheets.unshift(state.photos.splice(i, 1)[0]);
          if (state.editIdx03 > i) state.editIdx03--;
          if (state.activeIdx > i) state.activeIdx--;
        }
      }
      if (state.activeIdx >= state.photos.length) state.activeIdx = state.photos.length - 1;
    }
    return { prevPhoto: prevPh, removedBgSheets };
  }
  function pushStage04Undo(snap) {
    stage04RedoStack.forEach(revokeDetachedSnap); stage04RedoStack = [];
    stage04UndoStack.push(snap);
    while (stage04UndoStack.length > MAX_STAGE_UNDO) revokeDetachedSnap(stage04UndoStack.shift());
  }
  function canUndoStage04() { return stage04UndoStack.length > 0 || !!(window.OverlayEditor && window.OverlayEditor.canUndo()); }
  function canRedoStage04() { return stage04RedoStack.length > 0 || !!(window.OverlayEditor && window.OverlayEditor.canRedo && window.OverlayEditor.canRedo()); }
  function applyStage04Snap(snap, pushOppositeArr, toastMsg) {
    saveCurrentCropData(); closeInlineEdit(false); exitWordEditMode(true);
    const curSnap = captureCurrentStage04Snap(true);
    pushOppositeArr.push(curSnap);
    while (pushOppositeArr.length > MAX_STAGE_UNDO) revokeDetachedSnap(pushOppositeArr.shift());
    if (!snap || !snap.prevPhoto) {
      state.editIdx = -1;
      if (window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(null); window.OverlayEditor.loadState([], { style: 'none', color: '#ffffff', width: 12 }, defFilter()); }
      syncEditorEmptyMessages(); renderEditorNavBars(); syncOverlayButtons(); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); updateCardSummaries();
      if (toastMsg) toast(toastMsg);
      return;
    }
    (snap.removedBgSheets || []).forEach((bgPh) => { if (bgPh && state.photos.indexOf(bgPh) < 0) state.photos.push(bgPh); });
    const rIdx = state.photos.indexOf(snap.prevPhoto);
    if (rIdx >= 0) {
      renderSlots();
      loadToEditors(rIdx, { only04: !!(state.photos[rIdx] && state.photos[rIdx].isBgSheet) });
      if (toastMsg) toast(toastMsg);
    } else syncOverlayButtons();
  }
  function runStage04Undo() {
    if (!isUnlocked()) return;
    if (state.editIdx >= 0 && window.OverlayEditor && window.OverlayEditor.canUndo()) { closeInlineEdit(false); window.OverlayEditor.undo(); if (window.ProStudio) window.ProStudio.refresh(); syncOverlayButtons(); return; }
    if (stage04UndoStack.length > 0) { const snap = stage04UndoStack.pop(); applyStage04Snap(snap, stage04RedoStack, '이전 04 작업 화면을 복구했습니다 (남은 복구 ' + stage04UndoStack.length + '회)'); if (window.ProStudio) window.ProStudio.refresh(); }
  }
  function runStage04Redo() {
    if (!isUnlocked()) return;
    if (state.editIdx >= 0 && window.OverlayEditor && window.OverlayEditor.canRedo && window.OverlayEditor.canRedo()) { closeInlineEdit(false); window.OverlayEditor.redo(); if (window.ProStudio) window.ProStudio.refresh(); syncOverlayButtons(); return; }
    if (stage04RedoStack.length > 0) { const snap = stage04RedoStack.pop(); applyStage04Snap(snap, stage04UndoStack, snap && snap.prevPhoto ? '다음 04 화면으로 앞으로 이동했습니다' : '04 창 비우기를 다시 적용했습니다'); if (window.ProStudio) window.ProStudio.refresh(); }
  }
  function flashOvEmptyNotice() {
    const emp = $('ovEmpty'), st = $('ovStage');
    if (st) { const r = st.getBoundingClientRect(); if (r.top < 0 || r.bottom < 40) { try { st.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {} } }
    if (emp) { emp.classList.remove('ov-empty-flash'); void emp.offsetWidth; emp.classList.add('ov-empty-flash'); }
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (_) {} }
  }

  const getPresets = () => (Array.isArray(window.AppPresets) && window.AppPresets.length ? window.AppPresets : [{ id: 'daily', name: '일상 고화질', cm: '1080px', w: 1080, h: 0, mmW: 0, mmH: 0, isId: false, mode: 'all' }]);
  const getPreset = () => { const list = getPresets(); return list.find((p) => p.id === state.presetId) || list[0]; };
  const clampDim = (v) => Math.max(50, Math.min(9999, Math.round(v)));
  const isDimOverLimit = (w, h, allowOrigCap) => {
    if (!(w > 0 && h > 0)) return false;
    const dev = getDev(), lim = getLimits();
    if (allowOrigCap) {
      const maxD = dev.isDesktop ? 8192 : (lim.ORIG_MAX_OUT_DIM || 4096);
      const maxP = dev.isDesktop ? 36000000 : (lim.ORIG_MAX_OUT_PIXELS || 16777216);
      return w > maxD || h > maxD || (w * h) > maxP;
    }
    const maxD = dev.isDesktop ? 8192 : lim.MAX_OUT_DIM;
    const maxP = dev.isDesktop ? 25000000 : lim.MAX_OUT_PIXELS;
    return w > maxD || h > maxD || (w * h) > maxP;
  };
  const snapshotOpts = () => ({ fmt: state.fmt, dpi: state.dpi, maxKb: state.maxKb, pdfMode: state.pdfMode, gifMode: state.gifMode });
  const getPhotoOpts = (ph) => (ph && ph.opts ? ph.opts : snapshotOpts());
  const formatKbLabel = (kb) => (!kb ? '기본' : (kb === 1024 ? '1mb' : (kb === 2048 ? '2mb' : kb + 'kb')));
  const formatFileBytes = (bytes) => (!(bytes > 0) ? '0KB' : (bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(bytes / 1024)) + 'KB'));
  const isSameOpts = (a, b) => a && b && a.fmt === b.fmt && a.dpi === b.dpi && a.maxKb === b.maxKb && a.pdfMode === b.pdfMode && a.gifMode === b.gifMode;

  function blurActiveBeforeSave() { try { if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur(); } catch (_) {} }

  const getEditPhoto = () => (state.editIdx >= 0 && state.photos[state.editIdx] ? state.photos[state.editIdx] : null);
  const getEditPhoto03 = () => (state.editIdx03 >= 0 && state.photos[state.editIdx03] ? state.photos[state.editIdx03] : null);
  const isPhotoWorked = (ph) => !!(ph && (ph.edited03 || ph.edited04));
  const getCheckedIndices = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (state.photos[i] && state.photos[i].checked) r.push(i); return r; };
  const getAppliedIndices = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (state.photos[i] && state.photos[i].applied) r.push(i); return r; };
  const getAppliedIndices03 = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (state.photos[i] && state.photos[i].applied && !state.photos[i].isBgSheet) r.push(i); return r; };
  const getWorkedIndices = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (isPhotoWorked(state.photos[i])) r.push(i); return r; };
  const getBatchIndices = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (state.photos[i] && state.photos[i].batchReady) r.push(i); return r; };
  const getTabPhotoIndices = () => (state.pvTab === 'batch' ? getBatchIndices() : getWorkedIndices());
  const getTabSelectedIndices = () => {
    const ids = getTabPhotoIndices(), out = [];
    for (let i = 0; i < ids.length; i++) { const ph = state.photos[ids[i]]; if (!ph) continue; if (state.pvTab === 'batch' ? ph.batchSelected !== false : ph.selected !== false) out.push(ids[i]); }
    return out;
  };
  const getWorkBadgeText = (ph) => (!ph ? '' : (ph.edited03 && ph.edited04 ? '03+04' : (ph.edited03 ? '03' : (ph.edited04 ? '04' : (ph.batchReady ? '01규격' : '')))));

  function computeEdited04(ph) {
    if (!ph) return false;
    const hasOv = Array.isArray(ph.overlays) && ph.overlays.length > 0;
    const hasBd = window.ProEffects ? window.ProEffects.hasBorderActive(ph.frameBorder) : !!(ph.frameBorder && ph.frameBorder.style && ph.frameBorder.style !== 'none');
    const hasFlt = !!(window.ProFilters && window.ProFilters.hasActive(ph.filterCfg)) || !!(window.ProEffects && (window.ProEffects.hasGeoActive(ph.filterCfg && ph.filterCfg.geo) || window.ProEffects.hasFxActive(ph.filterCfg))) || !!(window.FilterEngine && window.FilterEngine.hasActive(ph.filterCfg));
    return hasOv || hasBd || hasFlt;
  }

  function syncWorkedSelection(ph) {
    if (!ph) return;
    if (isPhotoWorked(ph)) { if (!ph.userSelOverride) ph.selected = true; }
    else { ph.selected = false; ph.userSelOverride = false; }
  }

  function markEdited03(ph) {
    if (!ph) return;
    const changed = !ph.edited03;
    ph.edited03 = true; ph.pvBytes = 0; syncWorkedSelection(ph);
    if (changed) { renderEditorNavBars(); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); }
    else renderEditorNavBars();
  }

  function syncEditorEmptyMessages() {
    const has03 = !!getEditPhoto03(), has04 = !!getEditPhoto();
    const msg03 = state.photos.length === 0 ? '02번 [사진선택/불러오기]에서\n사진을 불러온 뒤 [선택적용]을 눌러주세요' : '02번에서 작업할 사진을 선택(✓)한 뒤\n[선택적용] 또는 [모두적용]을 눌러주세요';
    const msg04 = '02번 사진선택/불러오기 또는\n배경·테두리 기능에서 불러와서 작업하세요.';
    const cEmp = $('cropEmpty'), oEmp = $('ovEmpty');
    if (cEmp) { cEmp.textContent = msg03; cEmp.classList.toggle('hidden', has03); }
    if (oEmp) { oEmp.textContent = msg04; oEmp.classList.toggle('hidden', has04); }
  }

  function renderEditorNavBars() {
    const renderOne = (ids, curIdx, barId, infoId, tagId, prevId, nextId) => {
      const hasApp = ids.length > 0 && curIdx >= 0 && !!state.photos[curIdx];
      const pos = hasApp ? ids.indexOf(curIdx) : -1, ph = hasApp ? state.photos[curIdx] : null;
      const specPid = (ph && ph.presetSpec && ph.presetSpec.presetId) ? ph.presetSpec.presetId : state.presetId;
      const specLbl = (ph && ph.isBgSheet) ? '04배경' : (FRAME_LABELS[specPid] || (getPresets().find((x) => x.id === specPid) || getPreset()).name);
      const infoTxt = hasApp ? `적용 ${pos + 1}/${ids.length} · #${curIdx + 1}번(${specLbl})` : '적용 0/0';
      const tagTxt = !ph ? '미작업' : (ph.isBgSheet ? '04 배경' : (ph.edited03 && ph.edited04 ? '03+04 완료' : (ph.edited03 ? '03 조정됨' : (ph.edited04 ? '04 꾸밈' : '미작업'))));
      const worked = isPhotoWorked(ph);
      if ($(barId)) $(barId).classList.toggle('hidden', !hasApp);
      if ($(infoId)) $(infoId).textContent = infoTxt;
      if ($(tagId)) { $(tagId).textContent = tagTxt; $(tagId).classList.toggle('worked', worked); }
      if ($(prevId)) $(prevId).disabled = ids.length <= 1;
      if ($(nextId)) $(nextId).disabled = ids.length <= 1;
    };
    renderOne(getAppliedIndices03(), state.editIdx03, 'cropNavBar', 'cropNavInfo', 'cropNavTag', 'btnCropPrev', 'btnCropNext');
    renderOne(getAppliedIndices(), state.editIdx, 'ovNavBar', 'ovNavInfo', 'ovNavTag', 'btnOvPrev', 'btnOvNext');
  }

  function stepAppliedPhoto(dir, stepNum) {
    if (!isUnlocked()) return;
    const is03 = stepNum === '3';
    const appIds = is03 ? getAppliedIndices03() : getAppliedIndices();
    if (appIds.length <= 1) return;
    const curIdx = is03 ? state.editIdx03 : state.editIdx;
    const curPos = appIds.indexOf(curIdx), nextPos = ((curPos < 0 ? 0 : curPos) + dir + appIds.length) % appIds.length;
    const nextIdx = appIds[nextPos], nextPh = state.photos[nextIdx];
    loadToEditors(nextIdx, { only04: !is03 && !!(nextPh && nextPh.isBgSheet) });
  }

  const DD_MAP = { preset: { btn: 'presetTrigger', panel: 'presetPanel' }, fmt: { btn: 'btnDdFmt', panel: 'panelFmt' }, dpi: { btn: 'btnDdDpi', panel: 'panelDpi' }, kb: { btn: 'btnDdKb', panel: 'panelKb' } };

  function closeAllDropdowns() { openDd = null; Object.keys(DD_MAP).forEach((k) => { const b = $(DD_MAP[k].btn), p = $(DD_MAP[k].panel); if (b) { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); } if (p) { p.classList.remove('open'); p.setAttribute('aria-hidden', 'true'); } }); }
  function toggleDropdown(key) { if (!isUnlocked()) return; const willOpen = openDd !== key; closeAllDropdowns(); if (willOpen && DD_MAP[key]) { openDd = key; const b = $(DD_MAP[key].btn), p = $(DD_MAP[key].panel); if (b) { b.classList.add('open'); b.setAttribute('aria-expanded', 'true'); } if (p) { p.classList.add('open'); p.setAttribute('aria-hidden', 'false'); } } }
  function closeAllAccordions() { state.openAcc = null; document.querySelectorAll('.acc-card').forEach((card) => { card.classList.remove('open'); const h = card.querySelector('.acc-head'); if (h) h.setAttribute('aria-expanded', 'false'); }); closeAllDropdowns(); closeInlineEdit(false); }
  function syncBgSheetOpts(forceClear) {
    const snap = snapshotOpts();
    state.photos.forEach((ph) => {
      if (!ph || (!ph.isBgSheet && !(ph.edited04 && !ph.batchReady))) return;
      if (forceClear || !isSameOpts(ph.opts, snap)) { ph.opts = Object.assign({}, snap); ph.pvBytes = 0; if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} ph.pvUrl = ''; } }
    });
  }
  function toggleAccordion(step) {
    if (!isUnlocked()) return;
    const next = (state.openAcc === step) ? null : step; closeAllAccordions(); if (!next) return;
    state.openAcc = next;
    const card = document.querySelector(`.acc-card[data-step="${next}"]`);
    if (card) { card.classList.add('open'); const h = card.querySelector('.acc-head'); if (h) h.setAttribute('aria-expanded', 'true'); }
    const flashEdgeHint = (wrapId) => { const w = $(wrapId); if (!w || w.dataset.hinted === '1') return; w.dataset.hinted = '1'; w.classList.add('edge-hint'); setTimeout(() => w.classList.remove('edge-hint'), 2600); };
    if (next === '3') {
      syncEditorEmptyMessages(); renderEditorNavBars(); flashEdgeHint('cropStageWrap');
      if (state.editIdx03 >= 0 && window.CropSnapEngine && window.CropSnapEngine.forceResize) { requestAnimationFrame(() => window.CropSnapEngine.forceResize()); setTimeout(() => { if (state.openAcc === '3') window.CropSnapEngine.forceResize(); }, 280); }
    } else if (next === '4') {
      syncEditorEmptyMessages(); renderEditorNavBars(); flashEdgeHint('ovStageWrap');
      if ($('ovToolsScroll')) $('ovToolsScroll').scrollTop = 0;
      if (window.ProStudio && window.ProStudio.onBaseCanvasReady) window.ProStudio.onBaseCanvasReady();
      setTimeout(() => { if (state.openAcc === '4' && card) { try { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {} } }, 160);
      if (state.editIdx >= 0 && window.OverlayEditor) {
        const sync4 = () => { if (state.openAcc !== '4') return; if (window.OverlayEditor.forceResize) window.OverlayEditor.forceResize(); if (state.editIdx >= 0) updateLivePreview(false); };
        requestAnimationFrame(sync4); setTimeout(() => { if (state.openAcc === '4' && window.OverlayEditor.forceResize) window.OverlayEditor.forceResize(); }, 280);
      }
    } else if (next === '5') {
      syncBgSheetOpts();
      autoSelectBestPvTab();
      requestAnimationFrame(() => { renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); ensureAllPreviews(); });
    }
  }

  function autoSelectBestPvTab() { const wk = getWorkedIndices().length, bt = getBatchIndices().length; if (state.pvTab === 'worked' && wk === 0 && bt > 0) state.pvTab = 'batch'; else if (state.pvTab === 'batch' && bt === 0 && wk > 0) state.pvTab = 'worked'; }

  const MODE_LABELS = { id: '증명', portrait: '인물', object: '사물·기계', landscape: '풍경' };
  const FRAME_LABELS = { passport: '여권', half: '반명함', id45: '4×5', id57: '5×7', small: '소형', daily: '일상', portrait_orig: '원본', portrait_bust: '3:4', portrait_sns: '4:5', portrait_full: '9:16', obj_square: '1:1', obj_std: '4:3', obj_detail: '4:5', land_wide: '16:9', land_cinema: '21:9', land_pano: '3:1' };

  function revokePhotoUrls(ph) {
    if (!ph) return;
    if (ph.thumbUrl && ph.thumbUrl !== ph.safeUrl) { try { URL.revokeObjectURL(ph.thumbUrl); } catch (_) {} }
    if (ph.safeUrl) { try { URL.revokeObjectURL(ph.safeUrl); } catch (_) {} }
    if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} ph.pvUrl = ''; }
    if (Array.isArray(ph.presetAssetUrls)) { ph.presetAssetUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} }); ph.presetAssetUrls = []; }
    ph.rawFile = null; ph.snapMap = null; ph.overlays = []; ph.frameBorder = { style: 'none', color: '#ffffff', width: 12 }; ph.filterCfg = defFilter();
  }

  function syncAdjUI() {
    const sl = $('adjSlider'), valEl = $('adjVal'), chk = $('adjModeChk');
    if (chk) chk.checked = (state.adjMode === 'rot'); if (!sl || !valEl) return;
    if (state.adjMode === 'rot') { sl.min = '-15'; sl.max = '15'; sl.step = '0.5'; sl.value = String(state.curRot); valEl.textContent = `${state.curRot.toFixed(1)}°`; }
    else { sl.min = '0.2'; sl.max = '3'; sl.step = '0.01'; sl.value = String(Math.max(0.2, Math.min(3, state.curZoom))); valEl.textContent = `${Math.round(state.curZoom * 100)}%`; }
  }

  function rgbToHex(col) { if (!col) return ''; const s = String(col).trim(); if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase(); const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i); if (!m) return ''; return '#' + [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0')).join(''); }
  function getFontLabelByFam(fam) { const grps = (window.ProStudio && window.ProStudio.FONT_GROUPS) ? window.ProStudio.FONT_GROUPS : []; for (let g = 0; g < grps.length; g++) { const f = grps[g].items.find((x) => x.fam === fam); if (f) return f.name; } return '본고딕'; }
  function srToEditorPx(sr) { const sz = Math.max(2, Math.min(60, Math.round((sr || 0.10) * 200))); return Math.max(14, Math.min(28, Math.round(11 + sz * 0.32))); }

  function isLightHexColor(hex) {
    const m = String(hex || '').replace('#', '').trim();
    if (m.length !== 6) return false;
    return (parseInt(m.slice(0, 2), 16) * 0.299 + parseInt(m.slice(2, 4), 16) * 0.587 + parseInt(m.slice(4, 6), 16) * 0.114) > 152;
  }
  function wcagLum(col) {
    const hx = rgbToHex(col); if (!hx) return 0.2;
    const m = hx.slice(1);
    const ch = [0, 2, 4].map((i) => { const v = parseInt(m.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }
  function wcagContrast(a, b) { const l1 = wcagLum(a), l2 = wcagLum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  function syncEditorAutoContrast(hexColor) {
    const ed = $('ovRichEditor'); if (!ed) return;
    ed.classList.remove('dark-bg', 'bg-slate', 'bg-mixed');
    const spans = Array.from(ed.querySelectorAll('span[data-color]'));
    spans.forEach((sp) => sp.removeAttribute('data-halo'));
    const activeSpans = spans.filter((sp) => (sp.textContent || '').replace(/\u200B/g, '').trim().length > 0);
    if (!activeSpans.length) {
      const c = rgbToHex(hexColor || state.ovStyle.color || '#111827') || '#111827';
      if (wcagContrast('#ffffff', c) < 3.0) ed.classList.add('bg-slate');
      return;
    }
    let lowW = 0, lowS = 0;
    activeSpans.forEach((sp) => {
      const c = rgbToHex(sp.dataset.color) || '#111827';
      if (wcagContrast('#ffffff', c) < 3.0) lowW++;
      if (wcagContrast('#1e293b', c) < 3.0) lowS++;
    });
    if (lowW > 0 && lowS > 0) {
      ed.classList.add('bg-mixed');
      activeSpans.forEach((sp) => {
        const c = rgbToHex(sp.dataset.color) || '#111827';
        if (wcagContrast('#e2e8f0', c) < 2.6) sp.dataset.halo = wcagLum(c) > 0.35 ? 'dark' : 'light';
      });
    } else if (lowW > 0) {
      ed.classList.add('bg-slate');
    }
  }
  function extractRunsFromRichEl(rootEl, fallbackStyle) {
    const fb = fallbackStyle || { fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: state.ovStyle.bold, underline: state.ovStyle.underline || 'none', ulColor: state.ovStyle.ulColor || '', align: state.ovStyle.align || 'center', sizeRatio: Math.max(0.025, Math.min(0.25, (state.ovStyle.fontSize || 20) / 200)) };
    const runs = [];
    const pushSeg = (text, st) => { if (!text) return; const clean = text.replace(/\u200B/g, ''); if (!clean) return; const ul = st.underline || 'none', uc = st.ulColor || '', al = st.align || ''; const last = runs[runs.length - 1]; if (last && last.fontFamily === st.fontFamily && last.color === st.color && last.bold === st.bold && (last.underline || 'none') === ul && (last.ulColor || '') === uc && (last.align || '') === al && Math.abs(last.sizeRatio - st.sizeRatio) < 0.0005) last.text += clean; else runs.push({ text: clean, fontFamily: st.fontFamily, color: st.color, bold: !!st.bold, underline: ul, ulColor: uc, align: al, sizeRatio: st.sizeRatio }); };
    const walk = (node, curSt, isFirst) => {
      if (!node) return; if (node.nodeType === 3) { pushSeg(node.nodeValue || '', curSt); return; }
      if (node.nodeType !== 1) return; if (node.tagName === 'BR') { pushSeg('\n', curSt); return; }
      if ((node.tagName === 'DIV' || node.tagName === 'P') && !isFirst && runs.length > 0 && !runs[runs.length - 1].text.endsWith('\n')) pushSeg('\n', curSt);
      const nextSt = Object.assign({}, curSt);
      if (node.dataset) { if (node.dataset.font) nextSt.fontFamily = node.dataset.font; if (node.dataset.color) nextSt.color = node.dataset.color; if (node.dataset.bold !== undefined) nextSt.bold = (node.dataset.bold === '1'); if (node.dataset.ul) nextSt.underline = node.dataset.ul; if (node.dataset.ulColor !== undefined) nextSt.ulColor = node.dataset.ulColor; if (node.dataset.align) nextSt.align = node.dataset.align; if (node.dataset.sr) nextSt.sizeRatio = Math.max(0.01, Math.min(0.30, parseFloat(node.dataset.sr) || curSt.sizeRatio)); }
      const sanF = (f) => (window.ProStudio && window.ProStudio.sanitizeFontFamily ? window.ProStudio.sanitizeFontFamily(f) : f);
      if (node.tagName === 'FONT') { const fc = node.getAttribute('face'), cl = node.getAttribute('color'); if (fc && !node.dataset.font) nextSt.fontFamily = sanF(fc); if (cl && !node.dataset.color) { const hx = rgbToHex(cl); if (hx) nextSt.color = hx; } }
      if (node.style) { if (node.style.fontFamily && !node.dataset.font) nextSt.fontFamily = sanF(node.style.fontFamily); if (node.style.color && !node.dataset.color) { const hx = rgbToHex(node.style.color); if (hx) nextSt.color = hx; } if (node.style.fontWeight && !node.dataset.bold) nextSt.bold = (node.style.fontWeight === 'bold' || parseInt(node.style.fontWeight, 10) >= 600); if (node.style.textAlign && !node.dataset.align) nextSt.align = node.style.textAlign; }
      for (let i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i], nextSt, i === 0);
    };
    if (rootEl) for (let i = 0; i < rootEl.childNodes.length; i++) walk(rootEl.childNodes[i], fb, i === 0);
    return runs;
  }

  function createStyledSpan(text, st, isInline) {
    const sp = document.createElement('span');
    sp.dataset.font = st.fontFamily || state.ovStyle.fontFamily; sp.dataset.color = st.color || state.ovStyle.color;
    sp.dataset.bold = st.bold ? '1' : '0'; sp.dataset.ul = st.underline || 'none'; sp.dataset.ulColor = st.ulColor || ''; sp.dataset.sr = String(st.sizeRatio || (state.ovStyle.fontSize / 200));
    sp.style.fontFamily = sp.dataset.font; sp.style.color = sp.dataset.color; sp.style.fontWeight = st.bold ? '700' : '400';
    if (sp.dataset.ulColor) sp.style.textDecorationColor = sp.dataset.ulColor;
    sp.style.fontSize = srToEditorPx(st.sizeRatio || (state.ovStyle.fontSize / 200), !!isInline) + 'px';
    sp.textContent = text; return sp;
  }

  function renderRunsToRichEl(el, runs, fallbackText, isInline) {
    if (!el) return; el.textContent = '';
    const list = (Array.isArray(runs) && runs.length) ? runs : (fallbackText ? [{ text: fallbackText, fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: state.ovStyle.bold, underline: state.ovStyle.underline || 'none', align: state.ovStyle.align || 'center', sizeRatio: state.ovStyle.fontSize / 200 }] : []);
    const lines = [[]];
    list.forEach((r) => { String(r.text || '').split('\n').forEach((part, idx) => { if (idx > 0) lines.push([]); if (part.length > 0) lines[lines.length - 1].push(Object.assign({}, r, { text: part })); }); });
    lines.forEach((ln) => {
      const al = (ln[0] && ln[0].align) || state.ovStyle.align || 'center';
      const div = document.createElement('div'); div.className = 'ov-p' + (!ln.length ? ' ov-empty' : ''); div.dataset.align = al; div.style.textAlign = al;
      const lineSr = (ln[0] && ln[0].sizeRatio) || ((state.ovStyle.fontSize || 20) / 200);
      div.style.fontSize = srToEditorPx(lineSr) + 'px';
      if (!ln.length) div.appendChild(document.createElement('br'));
      else ln.forEach((seg) => div.appendChild(createStyledSpan(seg.text, seg, isInline)));
      el.appendChild(div);
    });
  }
  function applyAlignToCursorParagraph(ed, align) {
    if (!ed) return false;
    const sel = window.getSelection(); let rng = null;
    if (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) rng = sel.getRangeAt(0);
    else if (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer)) rng = savedRichRange.cloneRange();
    if (!rng) return false;
    const findBlock = (n) => { let c = n; while (c && c.parentNode !== ed) c = c.parentNode; return c; };
    const topNodes = Array.from(ed.childNodes);
    if (!topNodes.length) { const d = document.createElement('div'); d.className = 'ov-p'; d.dataset.align = align; d.style.textAlign = align; d.appendChild(document.createElement('br')); ed.appendChild(d); return true; }
    let bStart = findBlock(rng.startContainer === ed ? topNodes[Math.min(topNodes.length - 1, rng.startOffset)] : rng.startContainer);
    let bEnd = findBlock(rng.endContainer === ed ? topNodes[Math.min(topNodes.length - 1, Math.max(0, rng.endOffset - 1))] : rng.endContainer);
    let i0 = topNodes.indexOf(bStart), i1 = topNodes.indexOf(bEnd);
    if (i0 < 0) i0 = 0; if (i1 < 0) i1 = i0; if (i0 > i1) [i0, i1] = [i1, i0];
    const targetBlocks = topNodes.slice(i0, i1 + 1);
    let hit = false;
    if (targetBlocks.every((n) => n.nodeType === 1 && (n.tagName === 'DIV' || n.tagName === 'P'))) {
      targetBlocks.forEach((d) => { d.classList.add('ov-p'); d.dataset.align = align; d.style.textAlign = align; hit = true; });
    } else {
      const pNodes = getCursorParagraphNodes(ed);
      if (pNodes.length) {
        const wrap = document.createElement('div'); wrap.className = 'ov-p'; wrap.dataset.align = align; wrap.style.textAlign = align;
        ed.insertBefore(wrap, pNodes[0]);
        pNodes.forEach((n) => wrap.appendChild(n));
        hit = true;
      }
    }
    return hit;
  }
  function syncWordBarFromCursor(ed) {
    if (!ed) return;
    const pNodes = getCursorParagraphNodes(ed); if (!pNodes.length) return;
    const first = pNodes[0];
    if (first && first.nodeType === 1) {
      const al = (first.dataset && first.dataset.align) || (first.style && first.style.textAlign) || '';
      if (al && ['left', 'center', 'right'].includes(al)) {
        state.ovStyle.align = al;
        const ag = $('ovWordAlignGroup');
        if (ag) ag.querySelectorAll('.ov-wb-al').forEach((b) => b.classList.toggle('active', b.dataset.align === al));
      }
    }
    if (!pendingTypingStyle) {
      const sp = getCaretSpan(ed);
      if (sp && sp.dataset) {
        if (sp.dataset.font) state.ovStyle.fontFamily = sp.dataset.font;
        if (sp.dataset.color) state.ovStyle.color = sp.dataset.color;
        if (sp.dataset.bold !== undefined) state.ovStyle.bold = (sp.dataset.bold === '1');
        if (sp.dataset.ul) state.ovStyle.underline = sp.dataset.ul;
        state.ovStyle.ulColor = sp.dataset.ulColor || '';
        if (sp.dataset.sr) state.ovStyle.fontSize = Math.max(2, Math.min(60, Math.round(parseFloat(sp.dataset.sr) * 200)));
        syncWordBarUI(); syncTextColorTargetUI();
      }
    }
  }

  function getActiveRichTarget() { return $('ovRichEditor'); }

  function applyStyleToRichSelection(el, patch, isInline) {
    if (!el) return false; const sel = window.getSelection(); let range = null;
    if (sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) range = sel.getRangeAt(0);
    else if (savedRichRange && el.contains(savedRichRange.commonAncestorContainer)) { range = savedRichRange.cloneRange(); if (sel) { sel.removeAllRanges(); sel.addRange(range); } }
    if (!range) return false;
    if (range.collapsed) {
      const st = { fontFamily: patch.fontFamily !== undefined ? patch.fontFamily : state.ovStyle.fontFamily, color: patch.color !== undefined ? patch.color : state.ovStyle.color, bold: patch.bold !== undefined ? !!patch.bold : state.ovStyle.bold, underline: patch.underline !== undefined ? patch.underline : (state.ovStyle.underline || 'none'), ulColor: patch.ulColor !== undefined ? patch.ulColor : (state.ovStyle.ulColor || ''), sizeRatio: patch.fontSize !== undefined ? (patch.fontSize / 200) : (state.ovStyle.fontSize / 200) };
      const sp = createStyledSpan('\u200B', st, isInline); range.insertNode(sp);
      if (sel) { const nr = document.createRange(); nr.setStart(sp.firstChild, 1); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); savedRichRange = nr.cloneRange(); }
      return true;
    }
    const rStartC = range.startContainer, rStartO = range.startOffset, rEndC = range.endContainer, rEndO = range.endOffset;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    const targets = []; let tn;
    while ((tn = walker.nextNode())) {
      if (!tn.nodeValue || !tn.nodeValue.replace(/\u200B/g, '').length) continue;
      if (range.intersectsNode(tn)) targets.push(tn);
    }
    if (!targets.length) return false;
    const readParentStyle = (node) => {
      let cur = node.parentNode;
      while (cur && cur !== el) {
        if (cur.nodeType === 1 && cur.tagName === 'SPAN' && cur.dataset) {
          return {
            fontFamily: cur.dataset.font || state.ovStyle.fontFamily,
            color: cur.dataset.color || state.ovStyle.color,
            bold: cur.dataset.bold !== undefined ? (cur.dataset.bold === '1') : !!state.ovStyle.bold,
            underline: cur.dataset.ul || state.ovStyle.underline || 'none',
            ulColor: cur.dataset.ulColor || '',
            sizeRatio: cur.dataset.sr ? (parseFloat(cur.dataset.sr) || ((state.ovStyle.fontSize || 20) / 200)) : ((state.ovStyle.fontSize || 20) / 200)
          };
        }
        cur = cur.parentNode;
      }
      return { fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: !!state.ovStyle.bold, underline: state.ovStyle.underline || 'none', ulColor: state.ovStyle.ulColor || '', sizeRatio: (state.ovStyle.fontSize || 20) / 200 };
    };
    const styledSpans = [];
    for (let i = 0; i < targets.length; i++) {
      let node = targets[i];
      const isFirst = (node === rStartC), isLast = (node === rEndC);
      const sOff = isFirst ? rStartO : 0;
      const eOff = isLast ? rEndO : node.length;
      if (eOff <= sOff) continue;
      if (isLast && eOff < node.length) node.splitText(eOff);
      if (isFirst && sOff > 0) node = node.splitText(sOff);
      const base = readParentStyle(node);
      const merged = {
        fontFamily: patch.fontFamily !== undefined ? patch.fontFamily : base.fontFamily,
        color: patch.color !== undefined ? patch.color : base.color,
        bold: patch.bold !== undefined ? !!patch.bold : base.bold,
        underline: patch.underline !== undefined ? patch.underline : base.underline,
        ulColor: patch.ulColor !== undefined ? patch.ulColor : (base.ulColor || ''),
        sizeRatio: patch.fontSize !== undefined ? (patch.fontSize / 200) : base.sizeRatio
      };
      const parent = node.parentNode;
      if (parent && parent.nodeType === 1 && parent.tagName === 'SPAN' && parent.childNodes.length === 1) {
        parent.dataset.font = merged.fontFamily; parent.dataset.color = merged.color;
        parent.dataset.bold = merged.bold ? '1' : '0'; parent.dataset.ul = merged.underline; parent.dataset.ulColor = merged.ulColor || ''; parent.dataset.sr = String(merged.sizeRatio);
        parent.style.fontFamily = merged.fontFamily; parent.style.color = merged.color; parent.style.textDecorationColor = merged.ulColor || '';
        parent.style.fontWeight = merged.bold ? '700' : '400'; parent.style.fontSize = srToEditorPx(merged.sizeRatio, isInline) + 'px';
        styledSpans.push(parent);
      } else if (parent && parent.nodeType === 1 && parent.tagName === 'SPAN' && parent.parentNode) {
        const grand = parent.parentNode, before = [];
        let curN = parent.firstChild;
        while (curN && curN !== node) { before.push(curN); curN = curN.nextSibling; }
        if (before.length) {
          const preSp = parent.cloneNode(false);
          before.forEach((bn) => preSp.appendChild(bn));
          grand.insertBefore(preSp, parent);
        }
        const sp = createStyledSpan(node.nodeValue, merged, isInline);
        grand.insertBefore(sp, parent);
        parent.removeChild(node);
        if (!parent.childNodes.length) parent.remove();
        styledSpans.push(sp);
      } else if (parent) {
        const sp = createStyledSpan(node.nodeValue, merged, isInline);
        parent.replaceChild(sp, node);
        styledSpans.push(sp);
      }
    }
    if (styledSpans.length && sel) {
      const nr = document.createRange();
      nr.setStartBefore(styledSpans[0]);
      nr.setEndAfter(styledSpans[styledSpans.length - 1]);
      sel.removeAllRanges(); sel.addRange(nr); savedRichRange = nr.cloneRange();
    }
    return styledSpans.length > 0;
  }

  const FONT_PAGE_SIZE = 9;
  function renderFontModal() {
    const body = $('fontModalBody'), tabs = $('fontTabBar'), pager = $('fontModalPager');
    if (!body) return;
    body.textContent = '';
    const grps = (window.ProStudio && window.ProStudio.FONT_GROUPS) ? window.ProStudio.FONT_GROUPS : [];
    const tabIdx = (state.fontTab === 1 && grps[1]) ? 1 : 0; state.fontTab = tabIdx;
    if (tabs) tabs.querySelectorAll('.font-tab-btn').forEach((b) => { const onT = Number(b.dataset.ftab) === tabIdx; b.classList.toggle('active', onT); b.setAttribute('aria-selected', onT ? 'true' : 'false'); });
    const grp = grps[tabIdx]; if (!grp || !Array.isArray(grp.items)) return;
    const totalPages = Math.max(1, Math.ceil(grp.items.length / FONT_PAGE_SIZE));
    const page = Math.max(0, Math.min(totalPages - 1, Number(state.fontPage) || 0));
    state.fontPage = page;
    const pageItems = grp.items.slice(page * FONT_PAGE_SIZE, (page + 1) * FONT_PAGE_SIZE);
    if (window.ProStudio && window.ProStudio.loadFontPreviewBatch) window.ProStudio.loadFontPreviewBatch(pageItems, 'modal_' + tabIdx + '_p' + page);
    const grid = document.createElement('div'); grid.className = 'font-grid';
    pageItems.forEach((f) => {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'font-opt-btn' + (state.ovStyle.fontFamily === f.fam ? ' active' : ''); btn.dataset.fam = f.fam;
      const sm = document.createElement('span'); sm.className = 'font-sample'; sm.style.fontFamily = f.fam; sm.textContent = f.sample;
      const nm = document.createElement('span'); nm.className = 'font-name-sub'; nm.textContent = f.name;
      btn.append(sm, nm); grid.appendChild(btn);
    });
    body.appendChild(grid);
    body.scrollTop = 0;
    requestAnimationFrame(syncFontModalScrollState);
    if (pager) {
      pager.textContent = '';
      const bPrev = document.createElement('button'); bPrev.type = 'button'; bPrev.className = 'font-pg-btn'; bPrev.textContent = '‹'; bPrev.disabled = page <= 0; bPrev.dataset.fpg = String(Math.max(0, page - 1)); bPrev.setAttribute('aria-label', '이전 페이지');
      pager.appendChild(bPrev);
      for (let pi = 0; pi < totalPages; pi++) {
        const bp = document.createElement('button'); bp.type = 'button';
        bp.className = 'font-pg-btn' + (pi === page ? ' active' : ''); bp.textContent = String(pi + 1); bp.dataset.fpg = String(pi);
        if (pi === page) bp.setAttribute('aria-current', 'page');
        pager.appendChild(bp);
      }
      const bNext = document.createElement('button'); bNext.type = 'button'; bNext.className = 'font-pg-btn'; bNext.textContent = '›'; bNext.disabled = page >= totalPages - 1; bNext.dataset.fpg = String(Math.min(totalPages - 1, page + 1)); bNext.setAttribute('aria-label', '다음 페이지');
      pager.appendChild(bNext);
    }
  }

  function syncSelPinUI() {
    const bar = $('ovSelPinBar'), txtEl = $('ovSelPinTxt'), ed = $('ovRichEditor');
    if (!bar || !txtEl) return;
    const hasRng = !!(savedRichRange && !savedRichRange.collapsed && ed && ed.contains(savedRichRange.commonAncestorContainer));
    const selStr = hasRng ? String(savedRichRange.toString() || '').replace(/\s+/g, ' ').trim() : '';
    if (!selStr) { bar.classList.add('hidden'); return; }
    txtEl.textContent = '📌 선택범위: "' + (selStr.length > 14 ? selStr.slice(0, 14) + '…' : selStr) + '"';
    bar.classList.remove('hidden');
  }
  function dismissOvKeyboard(keepSelection) {
    const ed = $('ovRichEditor');
    if (keepSelection && ed) captureRichRange(ed);
    try {
      if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
      const ws = window.getSelection && window.getSelection();
      if (ws && ws.rangeCount) ws.removeAllRanges();
    } catch (_) {}
    if (!keepSelection) savedRichRange = null;
    syncSelPinUI();
  }
  function captureRichRange(ed) { if (!ed) return; const sel = window.getSelection(); if (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) { savedRichRange = sel.getRangeAt(0).cloneRange(); syncSelPinUI(); } }
  function getCaretSpan(ed) {
    if (!ed) return null; const sel = window.getSelection();
    let n = (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) ? sel.getRangeAt(0).startContainer : (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer) ? savedRichRange.startContainer : null);
    while (n && n !== ed) { if (n.nodeType === 1 && n.tagName === 'SPAN' && n.dataset) return n; n = n.parentNode; }
    return null;
  }
  function getCurTypingBase(ed) {
    if (pendingTypingStyle) return Object.assign({}, pendingTypingStyle);
    const sp = getCaretSpan(ed);
    if (sp && sp.dataset) return { fontFamily: sp.dataset.font || state.ovStyle.fontFamily, color: sp.dataset.color || state.ovStyle.color, bold: sp.dataset.bold === '1', underline: sp.dataset.ul || 'none', ulColor: sp.dataset.ulColor || '', sizeRatio: parseFloat(sp.dataset.sr) || ((state.ovStyle.fontSize || 20) / 200) };
    return { fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: !!state.ovStyle.bold, underline: state.ovStyle.underline || 'none', ulColor: state.ovStyle.ulColor || '', sizeRatio: (state.ovStyle.fontSize || 20) / 200 };
  }
  function ensureParagraphWrappers(ed) {
    if (!ed || isComposing) return;
    const rawTxt = (ed.textContent || '').replace(/\u200B/g, '');
    if (!rawTxt.length && ed.querySelectorAll('br').length <= 1 && ed.children.length <= 1 && !ed.textContent.trim()) { if (ed.childNodes.length) { ed.textContent = ''; savedRichRange = null; } return; }
    Array.from(ed.children).forEach((ch) => {
      if (ch.tagName !== 'DIV' && ch.tagName !== 'P') return;
      const vis = (ch.textContent || '').replace(/\u200B/g, '');
      if (vis.length > 0) {
        ch.querySelectorAll('br').forEach((br) => { if (br.parentNode) br.parentNode.removeChild(br); });
      }
    });
    const sel = window.getSelection(), hadSel = sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer);
    let markNode = null, markOff = 0;
    if (hadSel) { markNode = sel.getRangeAt(0).startContainer; markOff = sel.getRangeAt(0).startOffset; }
    const hasBare = Array.from(ed.childNodes).some((n) => !(n.nodeType === 1 && (n.tagName === 'DIV' || n.tagName === 'P')));
    if (hasBare) {
      const defAl = state.ovStyle.align === 'vertical' ? 'center' : (state.ovStyle.align || 'center');
      const nodes = Array.from(ed.childNodes); let wrap = null;
      nodes.forEach((n) => {
        if (n.nodeType === 1 && (n.tagName === 'DIV' || n.tagName === 'P')) { n.classList.add('ov-p'); wrap = null; return; }
        if (!wrap) { wrap = document.createElement('div'); wrap.className = 'ov-p'; wrap.dataset.align = defAl; wrap.style.textAlign = defAl; ed.insertBefore(wrap, n); }
        wrap.appendChild(n);
      });
    }
    const refSp = ed.querySelector('span[data-font]');
    const readSpSt = (sp) => (sp && sp.dataset ? { fontFamily: sp.dataset.font || state.ovStyle.fontFamily, color: sp.dataset.color || state.ovStyle.color, bold: sp.dataset.bold === '1', underline: sp.dataset.ul || 'none', sizeRatio: parseFloat(sp.dataset.sr) || ((state.ovStyle.fontSize || 20) / 200) } : { fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: !!state.ovStyle.bold, underline: state.ovStyle.underline || 'none', sizeRatio: (state.ovStyle.fontSize || 20) / 200 });
    Array.from(ed.children).forEach((div) => {
      if (!div || (div.tagName !== 'DIV' && div.tagName !== 'P')) return;
      Array.from(div.childNodes).forEach((ch) => {
        if (ch.nodeType === 3 && ch.nodeValue && ch.nodeValue.replace(/\u200B/g, '').length > 0) {
          const near = (ch.previousSibling && ch.previousSibling.tagName === 'SPAN' ? ch.previousSibling : null) || (ch.nextSibling && ch.nextSibling.tagName === 'SPAN' ? ch.nextSibling : null) || div.querySelector('span[data-font]') || refSp;
          const stUse = (pendingTypingStyle && markNode === ch) ? pendingTypingStyle : readSpSt(near);
          const sp = createStyledSpan(ch.nodeValue, stUse, false);
          const wasCaret = (markNode === ch);
          div.replaceChild(sp, ch);
          if (wasCaret && sp.firstChild) markNode = sp.firstChild;
        }
      });
    });
    const curPx = srToEditorPx((state.ovStyle.fontSize || 20) / 200);
    Array.from(ed.children).forEach((div) => {
      if (!div || (div.tagName !== 'DIV' && div.tagName !== 'P')) return;
      const vis = (div.textContent || '').replace(/\u200B/g, '');
      div.classList.toggle('ov-empty', vis.length === 0);
      const sp0 = div.querySelector('span[data-sr]');
      div.style.fontSize = (sp0 && sp0.dataset.sr ? srToEditorPx(parseFloat(sp0.dataset.sr)) : curPx) + 'px';
    });
    if (hadSel && markNode && ed.contains(markNode)) { try { const nr = document.createRange(); nr.setStart(markNode, Math.min(markOff, markNode.nodeType === 3 ? markNode.length : markNode.childNodes.length)); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); savedRichRange = nr.cloneRange(); } catch (_) {} }
  }
  function insertFlatAnchorSpan(ed, st, textOpt) {
    if (!ed || !st) return null;
    const sel = window.getSelection(); let rng = null;
    if (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) rng = sel.getRangeAt(0);
    else if (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer)) { rng = savedRichRange.cloneRange(); if (sel) { sel.removeAllRanges(); sel.addRange(rng); } }
    if (!rng) return null;
    if (!rng.collapsed) rng.deleteContents();
    const txt = textOpt !== undefined ? String(textOpt) : '\u200B';
    const sp = createStyledSpan(txt, st, false);
    let cur = rng.startContainer, spanHost = null;
    while (cur && cur !== ed) { if (cur.nodeType === 1 && cur.tagName === 'SPAN') { spanHost = cur; break; } cur = cur.parentNode; }
    if (spanHost && spanHost.parentNode) {
      const preR = document.createRange(); preR.setStart(spanHost, 0); preR.setEnd(rng.startContainer, rng.startOffset);
      const postR = document.createRange(); postR.setStart(rng.startContainer, rng.startOffset); postR.setEnd(spanHost, spanHost.childNodes.length);
      const preTxt = (preR.toString() || ''), postTxt = (postR.toString() || '');
      const parent = spanHost.parentNode;
      if (preTxt.length === 0) {
        parent.insertBefore(sp, spanHost);
      } else if (postTxt.length === 0) {
        parent.insertBefore(sp, spanHost.nextSibling);
      } else {
        const stHost = { fontFamily: spanHost.dataset.font || state.ovStyle.fontFamily, color: spanHost.dataset.color || state.ovStyle.color, bold: spanHost.dataset.bold === '1', underline: spanHost.dataset.ul || 'none', sizeRatio: parseFloat(spanHost.dataset.sr) || ((state.ovStyle.fontSize || 20) / 200) };
        const preSp = createStyledSpan(preTxt, stHost, false), postSp = createStyledSpan(postTxt, stHost, false);
        parent.replaceChild(postSp, spanHost);
        parent.insertBefore(sp, postSp);
        parent.insertBefore(preSp, sp);
      }
    } else {
      rng.insertNode(sp);
    }
    if (sel && sp.firstChild) {
      const nr = document.createRange(); nr.setStart(sp.firstChild, txt.length); nr.collapse(true);
      sel.removeAllRanges(); sel.addRange(nr); savedRichRange = nr.cloneRange();
    }
    return sp;
  }
  function trySafeMergePrevLine(ed) {
    if (!ed) return false;
    const sel = window.getSelection(); if (!sel || sel.rangeCount === 0) return false;
    const rng = sel.getRangeAt(0); if (!rng.collapsed || !ed.contains(rng.startContainer)) return false;
    let curDiv = rng.startContainer;
    if (curDiv === ed) { curDiv = ed.children[Math.min(ed.children.length - 1, Math.max(0, rng.startOffset))]; }
    while (curDiv && curDiv.parentNode !== ed) curDiv = curDiv.parentNode;
    if (!curDiv || (curDiv.tagName !== 'DIV' && curDiv.tagName !== 'P')) return false;
    const divs = Array.from(ed.children), curIdx = divs.indexOf(curDiv);
    if (curIdx <= 0) return false;
    const preR = document.createRange(); preR.setStart(curDiv, 0); preR.setEnd(rng.startContainer, rng.startOffset);
    if ((preR.toString() || '').replace(/\u200B/g, '').length > 0) return false;
    const prevDiv = divs[curIdx - 1];
    if (!prevDiv || (prevDiv.tagName !== 'DIV' && prevDiv.tagName !== 'P')) return false;
    const prevVis = (prevDiv.textContent || '').replace(/\u200B/g, '');
    const curVis = (curDiv.textContent || '').replace(/\u200B/g, '');
    if (prevVis.length === 0) prevDiv.querySelectorAll('br').forEach((br) => br.remove());
    else { const lastBr = prevDiv.querySelector('br:last-child'); if (lastBr) lastBr.remove(); }
    let firstMoved = null;
    if (curVis.length > 0) {
      const kids = Array.from(curDiv.childNodes);
      for (let i = 0; i < kids.length; i++) {
        const kn = kids[i];
        if (kn.nodeType === 1 && kn.tagName === 'BR') continue;
        if (kn.nodeType === 1 && kn.tagName === 'SPAN' && (kn.textContent || '').replace(/\u200B/g, '').length === 0) continue;
        if (!firstMoved) firstMoved = kn;
        prevDiv.appendChild(kn);
      }
    }
    curDiv.remove();
    if (prevDiv.childNodes.length === 0) prevDiv.appendChild(document.createElement('br'));
    const nr = document.createRange();
    if (firstMoved && prevDiv.contains(firstMoved)) { nr.setStartBefore(firstMoved); nr.collapse(true); }
    else { nr.selectNodeContents(prevDiv); nr.collapse(false); }
    sel.removeAllRanges(); sel.addRange(nr); savedRichRange = nr.cloneRange();
    pendingTypingStyle = null; pendingStyleFromBlur = false;
    ensureParagraphWrappers(ed); syncWordBarFromCursor(ed);
    if (state.inlineEditId) commitInlineEditToItem();
    return true;
  }
  function wrapTextBeforeCaret(ed, text, st) {
    if (!ed || !text || !st) return false;
    const sel = window.getSelection(); if (!sel || sel.rangeCount === 0) return false;
    const rng = sel.getRangeAt(0); if (!rng.collapsed || !ed.contains(rng.startContainer)) return false;
    const n = rng.startContainer, off = rng.startOffset;
    if (n.nodeType === 3 && off >= text.length) {
      const val = n.nodeValue || '', start = off - text.length;
      if (val.slice(start, off) === text) {
        const sp = createStyledSpan(text, st, false);
        const parent = n.parentNode;
        if (parent && parent.tagName === 'SPAN' && parent.dataset && parent.dataset.color === sp.dataset.color && parent.dataset.font === sp.dataset.font && parent.dataset.bold === sp.dataset.bold && (parent.dataset.ul || 'none') === (sp.dataset.ul || 'none') && Math.abs((parseFloat(parent.dataset.sr) || 0) - (parseFloat(sp.dataset.sr) || 0)) < 0.001) { return true; }
        const rWrap = document.createRange(); rWrap.setStart(n, start); rWrap.setEnd(n, off); rWrap.deleteContents(); rWrap.insertNode(sp);
        const nr = document.createRange(); nr.setStart(sp.firstChild, text.length); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); savedRichRange = nr.cloneRange(); return true;
      }
    }
    return false;
  }

  function getCursorParagraphNodes(ed) {
    if (!ed) return [];
    const sel = window.getSelection(); let rng = null;
    if (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) rng = sel.getRangeAt(0);
    else if (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer)) rng = savedRichRange;
    const topNodes = Array.from(ed.childNodes); if (!topNodes.length) return []; if (!rng) return topNodes;
    let cur = rng.startContainer;
    if (cur === ed) { const idx = Math.max(0, Math.min(topNodes.length - 1, rng.startOffset >= topNodes.length ? topNodes.length - 1 : rng.startOffset)); cur = topNodes[idx]; }
    while (cur && cur.parentNode !== ed) cur = cur.parentNode; if (!cur) return topNodes;
    if (cur.nodeType === 1 && (cur.tagName === 'DIV' || cur.tagName === 'P')) return [cur];
    let idx = topNodes.indexOf(cur); if (idx < 0) idx = topNodes.length - 1;
    if (topNodes[idx] && topNodes[idx].nodeType === 1 && topNodes[idx].tagName === 'BR' && idx > 0) idx--;
    const isBreak = (n) => n && n.nodeType === 1 && (n.tagName === 'BR' || n.tagName === 'DIV' || n.tagName === 'P');
    let s = idx, e = idx; while (s > 0 && !isBreak(topNodes[s - 1])) s--; while (e < topNodes.length - 1 && !isBreak(topNodes[e + 1])) e++;
    return topNodes.slice(s, e + 1).filter((n) => !(n.nodeType === 1 && n.tagName === 'BR'));
  }

  function getCurrentParagraphSize(ed) {
    const nodes = getCursorParagraphNodes(ed);
    for (let i = 0; i < nodes.length; i++) { const n = nodes[i]; if (n.nodeType === 1) { if (n.dataset && n.dataset.sr) return Math.max(2, Math.min(60, Math.round(parseFloat(n.dataset.sr) * 200))); const sp = n.querySelector && n.querySelector('span[data-sr]'); if (sp && sp.dataset.sr) return Math.max(2, Math.min(60, Math.round(parseFloat(sp.dataset.sr) * 200))); } }
    return state.ovStyle.fontSize || 20;
  }

  function setNodeTreeSize(node, nextSr, isInline) {
    if (!node) return;
    if (node.nodeType === 3) { if (!node.nodeValue) return; const sp = createStyledSpan(node.nodeValue, { fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: state.ovStyle.bold, sizeRatio: nextSr }, isInline); if (node.parentNode) node.parentNode.replaceChild(sp, node); return; }
    if (node.nodeType !== 1 || node.tagName === 'BR') return;
    if (node.tagName === 'SPAN') { node.dataset.sr = String(nextSr); node.style.fontSize = srToEditorPx(nextSr, isInline) + 'px'; return; }
    Array.from(node.childNodes).forEach((ch) => setNodeTreeSize(ch, nextSr, isInline));
  }

  function scrollToRichEditor() {
    const scroller = $('ovToolsScroll'), panel = $('ovPanelText');
    const doScroll = () => {
      if (!scroller || !panel) return;
      try {
        const sr = scroller.getBoundingClientRect(), pr = panel.getBoundingClientRect();
        const nextTop = Math.max(0, scroller.scrollTop + (pr.top - sr.top) - 4);
        scroller.scrollTo({ top: nextTop, behavior: 'smooth' });
        const vh = window.innerHeight || 700;
        if (sr.bottom > vh - 8) {
          const lift = Math.min(Math.max(0, sr.top - 12), Math.round(sr.bottom - vh + 24));
          if (lift > 10) window.scrollBy({ top: lift, behavior: 'smooth' });
        }
      } catch (_) {}
    };
    requestAnimationFrame(() => requestAnimationFrame(doScroll));
    setTimeout(doScroll, 260);
  }

  function applyRichOrWhole(patch) {
    const ed = $('ovRichEditor'); if (!ed) return false;
    const sel = window.getSelection();
    const activeRng = (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) ? sel.getRangeAt(0) : (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer) ? savedRichRange : null);
    if (activeRng && !activeRng.collapsed) {
      if (sel) { sel.removeAllRanges(); sel.addRange(activeRng.cloneRange()); }
      applyStyleToRichSelection(ed, patch, false);
      pendingTypingStyle = null;
      syncEditorAutoContrast(patch.color || state.ovStyle.color);
      if (state.inlineEditId) commitInlineEditToItem();
      return true;
    }
    if (activeRng && activeRng.collapsed) {
      const base = getCurTypingBase(ed);
      pendingTypingStyle = {
        fontFamily: patch.fontFamily !== undefined ? patch.fontFamily : base.fontFamily,
        color: patch.color !== undefined ? patch.color : base.color,
        bold: patch.bold !== undefined ? !!patch.bold : base.bold,
        underline: patch.underline !== undefined ? patch.underline : base.underline,
        ulColor: patch.ulColor !== undefined ? patch.ulColor : (base.ulColor || ''),
        sizeRatio: patch.fontSize !== undefined ? (patch.fontSize / 200) : base.sizeRatio
      };
      pendingStyleFromBlur = (document.activeElement !== ed);
      if (!pendingStyleFromBlur && ed.textContent.replace(/\u200B/g, '').length > 0) insertFlatAnchorSpan(ed, pendingTypingStyle);
      syncEditorAutoContrast(pendingTypingStyle.color);
      return ed.textContent.replace(/\u200B/g, '').length > 0;
    }
    pendingTypingStyle = null; pendingStyleFromBlur = false;
    syncEditorAutoContrast(patch.color || state.ovStyle.color);
    return false;
  }

  let logosTimer = null, logosList = [], logosIdx = 0;
  function renderVerseDom(item) {
    const el = $('mainVerseText'); if (!el || !item) return;
    el.textContent = ''; el.appendChild(document.createTextNode(item.text + (item.ref ? ' ' : '')));
    const refClean = String(item.ref || '').trim().replace(/^\(+|\)+$/g, '');
    if (refClean) { const sp = document.createElement('span'); sp.className = 'verse-ref'; sp.textContent = '(' + refClean + ')'; el.appendChild(sp); }
  }
  async function initLogosDisplay() {
    clearInterval(logosTimer); let srv = null, loc = null;
    try { const r = await fetch('./data/logos_data.json', { cache: 'no-cache' }); if (r.ok) srv = await r.json(); } catch (_) {}
    try { const c = JSON.parse(localStorage.getItem('picbox_logos_cache') || 'null'); if (c && Array.isArray(c.items) && c.items.length) loc = c; } catch (_) {}
    let cfg = srv; if (loc && (!srv || (Date.parse(loc.updatedAt || '') || 0) >= (Date.parse(srv.updatedAt || '') || 0))) cfg = loc;
    if (!cfg || !Array.isArray(cfg.items) || !cfg.items.length) return;
    logosList = cfg.items.filter((x) => x && x.text && String(x.text).trim()); if (!logosList.length) return;
    logosIdx = 0; renderVerseDom(logosList[0]);
    const ms = Math.max(0.1, Math.min(1440, Number(cfg.intervalMin) || 5)) * 60000;
    const FX_LIST = ['mist', 'cross', 'mosaic', 'sweep', 'flip']; let lastFx = '';
    if (logosList.length > 1) {
      logosTimer = setInterval(() => {
        const el = $('mainVerseText'), box = el ? el.parentElement : null, spark = $('verseCrossSpark');
        if (!el || logosList.length < 2) return;
        const pool = FX_LIST.filter((x) => x !== lastFx), fx = pool[Math.floor(Math.random() * pool.length)] || 'mist'; lastFx = fx;
        const pickNext = () => { let n = logosIdx; while (n === logosIdx) n = Math.floor(Math.random() * logosList.length); logosIdx = n; renderVerseDom(logosList[logosIdx]); };
        el.classList.remove('mist-out','mist-in','cross-out','cross-in','mosaic-out','mosaic-in','sweep-out','sweep-in','flip-out','flip-in');
        if (box) box.classList.remove('mosaic-fx','active'); if (spark) spark.classList.remove('flash');
        if (fx === 'cross') { el.classList.add('cross-out'); setTimeout(() => { if (spark) { spark.classList.remove('flash'); void spark.offsetWidth; spark.classList.add('flash'); } setTimeout(() => { pickNext(); el.classList.remove('cross-out'); el.classList.add('cross-in'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('cross-in'))); }, 340); }, 820); }
        else if (fx === 'mosaic') { if (box) { box.classList.add('mosaic-fx'); requestAnimationFrame(() => box.classList.add('active')); } el.classList.add('mosaic-out'); setTimeout(() => { pickNext(); el.classList.remove('mosaic-out'); el.classList.add('mosaic-in'); requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.remove('mosaic-in'); if (box) box.classList.remove('active'); setTimeout(() => { if (box) box.classList.remove('mosaic-fx'); }, 650); })); }, 760); }
        else { const outC = fx + '-out', inC = fx + '-in'; el.classList.add(outC); setTimeout(() => { pickNext(); el.classList.remove(outC); el.classList.add(inC); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove(inC))); }, fx === 'mist' ? 1280 : 800); }
      }, ms);
    }
  }

  let fontModalScrollY = 0, fontModalLocked = false;
  function syncFontModalScrollState() {
    const b = $('fontModalBody'); if (!b) return;
    const can = (b.scrollHeight - b.clientHeight) > 2;
    b.classList.toggle('can-scroll', can);
    if (can && b.scrollTop <= 0) b.scrollTop = 1;
  }
  function openFontModal() {
    if (!isUnlocked()) return;
    const ed = getActiveRichTarget(), sel = window.getSelection();
    if (ed && sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) savedRichRange = sel.getRangeAt(0).cloneRange();
    dismissOvKeyboard(true);
    const grps = (window.ProStudio && window.ProStudio.FONT_GROUPS) ? window.ProStudio.FONT_GROUPS : [];
    for (let gi = 0; gi < grps.length; gi++) {
      const idx = (grps[gi].items || []).findIndex((x) => x.fam === state.ovStyle.fontFamily);
      if (idx >= 0) { state.fontTab = gi; state.fontPage = Math.floor(idx / FONT_PAGE_SIZE); break; }
    }
    renderFontModal();
    if (!fontModalLocked) {
      fontModalScrollY = window.scrollY || window.pageYOffset || 0;
      fontModalLocked = true;
      document.documentElement.classList.add('font-modal-lock');
      document.body.style.top = (-fontModalScrollY) + 'px';
      document.body.classList.add('font-modal-lock');
    }
    const m = $('fontModal');
    if (m) { m.classList.remove('hidden'); m.setAttribute('aria-hidden', 'false'); }
    requestAnimationFrame(syncFontModalScrollState);
  }
  function closeFontModal() {
    const m = $('fontModal');
    if (m) { m.classList.add('hidden'); m.setAttribute('aria-hidden', 'true'); }
    if (fontModalLocked) {
      fontModalLocked = false;
      document.documentElement.classList.remove('font-modal-lock');
      document.body.classList.remove('font-modal-lock');
      document.body.style.top = '';
      window.scrollTo(0, fontModalScrollY);
    }
  }

  function openInlineEdit(item) {
    if (!isUnlocked() || !item || !window.OverlayEditor) return;
    if (state.inlineEditId === item.id) { closeInlineEdit(true); toast('문자 편집 완료'); return; }
    if (state.inlineEditId) closeInlineEdit(true);
    const richEd = $('ovRichEditor'); if (!richEd) return;
    const cloneArr = (a) => (Array.isArray(a) ? a.map((x) => Object.assign({}, x)) : []);
    editOrigSnap = item.kind === 'text'
      ? { id: item.id, kind: 'text', runs: cloneArr(item.runs), text: item.text || '', fontRatio: item.fontRatio, fontFamily: item.fontFamily, bold: !!item.bold, align: item.align || 'center', lineHeight: Number(item.lineHeight || 1.3), bgStyle: item.bgStyle || 'stroke', strokeOn: item.strokeOn !== undefined ? !!item.strokeOn : ((item.bgStyle || 'stroke') === 'stroke'), bgPad: Number(item.bgPad != null ? item.bgPad : 100), strokePad: Number(item.strokePad != null ? item.strokePad : 100), shadowAmt: Number(item.shadowAmt != null ? item.shadowAmt : 100), bgColor: item.bgColor || '', bgOpacity: Number(item.bgOpacity != null ? item.bgOpacity : 85), shadow: !!item.shadow, color: item.color || '#ffffff', opacity: Number(item.opacity != null ? item.opacity : 100) }
      : { id: item.id, kind: 'shape', innerRuns: cloneArr(item.innerRuns), innerText: item.innerText || '', textSizeRatio: item.textSizeRatio, textFontFamily: item.textFontFamily, textBold: item.textBold, textColor: item.textColor, lineHeight: Number(item.lineHeight || 1.3) };
    state.inlineEditId = item.id;
    if (window.ProStudio && window.ProStudio.getTool() !== 'text') window.ProStudio.setTool('text', { skipScroll: true });
    window.OverlayEditor.setEditingId(item.id);
    const firstRun = item.kind === 'text' ? (Array.isArray(item.runs) && item.runs[0]) : (Array.isArray(item.innerRuns) && item.innerRuns[0]);
    const baseSr = (firstRun && Number(firstRun.sizeRatio) > 0) ? Number(firstRun.sizeRatio) : (item.kind === 'text' ? (item.fontRatio || 0.10) : (item.textSizeRatio || 0.08));
    state.ovStyle.lineHeight = Number(item.lineHeight || 1.3);
    state.ovStyle.fontSize = Math.max(2, Math.min(60, Math.round(baseSr * 200)));
    if (item.kind === 'text') {
      state.ovStyle.fontFamily = item.fontFamily || state.ovStyle.fontFamily;
      state.ovStyle.bold = !!item.bold; state.ovStyle.align = item.align || 'center';
      state.ovStyle.bgStyle = item.bgStyle || 'stroke'; state.ovStyle.strokeOn = item.strokeOn !== undefined ? !!item.strokeOn : ((item.bgStyle || 'stroke') === 'stroke'); state.ovStyle.bgPad = item.bgPad != null ? Number(item.bgPad) : 100; state.ovStyle.strokePad = item.strokePad != null ? Number(item.strokePad) : 100; state.ovStyle.shadowAmt = item.shadowAmt != null ? Number(item.shadowAmt) : 100; state.ovStyle.sizeSliderMode = '';
      state.ovStyle.color = item.color || '#ffffff'; state.ovStyle.bgColor = item.bgColor || '';
      state.ovStyle.bgOpacity = item.bgOpacity != null ? item.bgOpacity : 85; state.ovStyle.shadow = !!item.shadow;
      state.ovStyle.opacity = item.opacity != null ? item.opacity : 100;
      renderRunsToRichEl(richEd, item.runs, item.text || '', false);
    } else {
      state.ovStyle.fontFamily = item.textFontFamily || state.ovStyle.fontFamily;
      state.ovStyle.bold = item.textBold !== undefined ? !!item.textBold : false;
      state.ovStyle.color = item.textColor || '#ffffff';
      renderRunsToRichEl(richEd, item.innerRuns, item.innerText || '', false);
    }
    const wBox = richEd.closest('.ov-word-box'); if (wBox) wBox.classList.add('is-editing-item');
    if ($('btnOvAddText')) { $('btnOvAddText').textContent = '✓ 확인'; $('btnOvAddText').classList.add('is-check'); }
    if ($('btnOvWordCancel')) $('btnOvWordCancel').classList.remove('hidden');
    syncWordBarUI(); syncOvBgBtnUI(state.ovStyle.bgStyle); syncOvShadowBtnUI(state.ovStyle.shadow); syncTextColorTargetUI();
    if (window.OverlayEditor.sampleItemBgHex) { const bgHx = window.OverlayEditor.sampleItemBgHex(item.id); if (bgHx && wcagContrast(bgHx, state.ovStyle.color || '#ffffff') < 2.0 && (!item.bgStyle || item.bgStyle === 'none')) toast('04 배경과 문자색이 비슷합니다 · 색상을 조정해 보세요'); }
    scrollToRichEditor();
    setTimeout(() => { if (state.inlineEditId !== item.id) return; try { richEd.focus({ preventScroll: true }); } catch (_) { richEd.focus(); } const r = document.createRange(); r.selectNodeContents(richEd); r.collapse(false); const s = window.getSelection(); if (s) { s.removeAllRanges(); s.addRange(r); } captureRichRange(richEd); syncWordBarFromCursor(richEd); }, 60);
  }
  function commitInlineEditToItem() {
    if (!state.inlineEditId || !window.OverlayEditor) return;
    const ed = $('ovRichEditor'), it = window.OverlayEditor.getSelected(); if (!ed || !it || it.id !== state.inlineEditId) return;
    const curRuns = it.kind === 'text' ? it.runs : it.innerRuns;
    const firstF = (Array.isArray(curRuns) && curRuns[0] && curRuns[0].fontFamily) || (it.kind === 'text' ? (it.fontFamily || state.ovStyle.fontFamily) : (it.textFontFamily || state.ovStyle.fontFamily));
    const runs = extractRunsFromRichEl(ed, { fontFamily: firstF, color: it.kind === 'text' ? (it.color || '#ffffff') : (it.textColor || '#ffffff'), bold: it.kind === 'text' ? !!it.bold : (it.textBold !== undefined ? !!it.textBold : false), align: state.ovStyle.align === 'vertical' ? 'center' : (state.ovStyle.align || 'center'), sizeRatio: it.kind === 'text' ? (it.fontRatio || 0.10) : (it.textSizeRatio || 0.08) });
    const nextFam = (runs[0] && runs[0].fontFamily) || firstF;
    if (it.kind === 'text') window.OverlayEditor.updateItem(it.id, { runs, fontFamily: nextFam }, false); else window.OverlayEditor.updateItem(it.id, { innerRuns: runs, textFontFamily: nextFam }, false);
  }
  function cancelInlineEdit() {
    const snap = editOrigSnap;
    if (snap && window.OverlayEditor) {
      if (snap.kind === 'text') window.OverlayEditor.updateItem(snap.id, { runs: snap.runs, text: snap.text, fontRatio: snap.fontRatio, fontFamily: snap.fontFamily, bold: snap.bold, align: snap.align, lineHeight: snap.lineHeight, bgStyle: snap.bgStyle, strokeOn: snap.strokeOn, bgPad: snap.bgPad, strokePad: snap.strokePad, shadowAmt: snap.shadowAmt, bgColor: snap.bgColor, bgOpacity: snap.bgOpacity, shadow: snap.shadow, color: snap.color, opacity: snap.opacity }, false);
      else window.OverlayEditor.updateItem(snap.id, { innerRuns: snap.innerRuns, innerText: snap.innerText, textSizeRatio: snap.textSizeRatio, textFontFamily: snap.textFontFamily, textBold: snap.textBold, textColor: snap.textColor, lineHeight: snap.lineHeight }, false);
    }
    closeInlineEdit(false);
    toast('편집을 취소하고 원래대로 복구했습니다');
  }
  function closeInlineEdit(commit) {
    if (commit) commitInlineEditToItem();
    const wasEditing = !!state.inlineEditId;
    state.inlineEditId = null; editOrigSnap = null;
    if (window.OverlayEditor) window.OverlayEditor.setEditingId(null);
    const richEd = $('ovRichEditor');
    if (richEd) {
      const wBox = richEd.closest('.ov-word-box'); if (wBox) wBox.classList.remove('is-editing-item');
      pendingTypingStyle = null;
    if ($('ovWordEmojiTray')) $('ovWordEmojiTray').classList.add('hidden');
    if ($('btnWordEmoji')) $('btnWordEmoji').setAttribute('aria-expanded', 'false');
    if (wasEditing) { richEd.textContent = ''; richEd.blur(); savedRichRange = null; syncSelPinUI(); syncEditorAutoContrast('#111827'); }
    }
    if ($('btnOvAddText')) { $('btnOvAddText').textContent = '+ 추가'; $('btnOvAddText').classList.remove('is-check'); }
    if ($('btnOvWordCancel')) $('btnOvWordCancel').classList.add('hidden');
  }

  function syncOvColorUI(hex) {
    const col = String(hex || '#ef4444').toLowerCase();
    if ($('ovPickerWrap')) $('ovPickerWrap').style.borderColor = col;
    const pal = $('ovColorPalette'); if (pal) pal.querySelectorAll('.ov-swatch').forEach((b) => b.classList.toggle('active', (b.dataset.color || '').toLowerCase() === col));
  }
  const UL_NAMES = { none: '없음', solid: '실선', dashed: '점선', double: '이중' };
  function lhStepToMult(step) {
    const s = Math.max(-8, Math.min(2, Math.round(Number(step) || 0)));
    return s <= 0 ? Math.round((1.3 + s * 0.08) * 100) / 100 : Math.round((1.3 + s * 0.35) * 100) / 100;
  }
  function lhMultToStep(mult) {
    const m = Number(mult) || 1.3;
    const s = m <= 1.3 ? Math.round((m - 1.3) / 0.08) : Math.round((m - 1.3) / 0.35);
    return Math.max(-8, Math.min(2, s));
  }
  const fmtLhStep = (s) => (s > 0 ? ('+' + s) : String(s));
  function getActiveTextSliderMode() {
    const bgs = state.ovStyle.bgStyle || 'none';
    const stOn = state.ovStyle.strokeOn !== undefined ? !!state.ovStyle.strokeOn : (bgs === 'stroke');
    const isBox = (bgs === 'rectBg' || bgs === 'roundBg' || bgs === 'pill');
    if (state.ovStyle.sizeSliderMode === 'lh') return 'lh';
    if (state.ovStyle.sizeSliderMode === 'font') return 'font';
    if (state.ovStyle.sizeSliderMode === 'shadow' && state.ovStyle.shadow) return 'shadow';
    if (state.ovStyle.sizeSliderMode === 'stroke' && stOn) return 'stroke';
    if (state.ovStyle.sizeSliderMode === 'bg' && isBox) return 'bg';
    if (isBox) return 'bg';
    if (stOn) return 'stroke';
    return 'font';
  }
  function syncTextSizeSliderUI() {
    const bgs = state.ovStyle.bgStyle || 'stroke', mode = getActiveTextSliderMode();
    const sl = $('ovFontSizeSlider'), vl = $('ovFontSizeVal'), lb = $('ovSizeLbl');
    if (lb) lb.textContent = mode === 'lh' ? '줄간격' : (mode === 'shadow' ? '그림자' : (mode === 'stroke' ? '테두리' : (mode === 'bg' ? (bgs === 'rectBg' ? '사각크기' : (bgs === 'roundBg' ? '둥근크기' : '반구크기')) : '글크기')));
    if (!sl || !vl) return;
    if (mode === 'lh') {
      const stStep = lhMultToStep(state.ovStyle.lineHeight || 1.3);
      sl.min = '-8'; sl.max = '2'; sl.step = '1'; sl.value = String(stStep); vl.textContent = fmtLhStep(stStep);
    } else if (mode === 'bg') {
      const pad = Math.max(30, Math.min(200, Number(state.ovStyle.bgPad) || 100));
      sl.min = '30'; sl.max = '200'; sl.step = '5'; sl.value = String(pad); vl.textContent = pad + '%';
    } else if (mode === 'stroke') {
      const sp = Math.max(0, Math.min(300, state.ovStyle.strokePad != null ? Number(state.ovStyle.strokePad) : 100));
      sl.min = '0'; sl.max = '300'; sl.step = '5'; sl.value = String(sp); vl.textContent = sp + '%';
    } else if (mode === 'shadow') {
      const sa = Math.max(0, Math.min(300, state.ovStyle.shadowAmt != null ? Number(state.ovStyle.shadowAmt) : 100));
      sl.min = '0'; sl.max = '300'; sl.step = '5'; sl.value = String(sa); vl.textContent = sa + '%';
    } else {
      const sz = Math.round(Math.max(2, Math.min(60, Number(state.ovStyle.fontSize) || 20)) * 2) / 2;
      sl.min = '2'; sl.max = '60'; sl.step = '0.5'; sl.value = String(sz); vl.textContent = Number.isInteger(sz) ? String(sz) : sz.toFixed(1);
    }
  }
  function syncWordCurveBarUI() {
    const btn = $('btnWordCurve'), bar = $('ovWordCurveBar'), stat = $('ovCurveStat');
    if (!btn || !bar) return;
    const cs = (window.OverlayEditor && window.OverlayEditor.getCurveState) ? window.OverlayEditor.getCurveState() : { isText: false, active: false, count: 0, max: 5, hasCurve: false };
    const isEditOn = !!cs.active;
    btn.classList.toggle('active', isEditOn);
    btn.classList.toggle('has-curve', !isEditOn && !!cs.hasCurve);
    btn.setAttribute('aria-pressed', isEditOn ? 'true' : 'false');
    const svgEl = $('ovWordCurveSvg');
    if (svgEl && svgEl.dataset.state !== (isEditOn ? 'on' : 'off')) {
      svgEl.dataset.state = isEditOn ? 'on' : 'off';
      svgEl.innerHTML = isEditOn
        ? '<path d="M2.5 14.5 C7 5, 11 5, 12 12 C13 19, 17 19, 21.5 9.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="8" cy="7.2" r="2.2" fill="currentColor"/><circle cx="16" cy="16.8" r="2.2" fill="currentColor"/>'
        : '<line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/>';
    }
    bar.classList.toggle('hidden', !isEditOn);
    if (stat) stat.textContent = '변곡 ' + (cs.count || 0) + '/' + (cs.max || 5);
    if ($('btnCurveAdd')) $('btnCurveAdd').disabled = !cs.active || cs.count >= (cs.max || 5);
    if ($('btnCurveDel')) $('btnCurveDel').disabled = !cs.active || cs.count <= 1;
    if ($('btnCurveReset')) $('btnCurveReset').disabled = !cs.active || (!cs.hasCurve && cs.count <= 1);
  }
  function syncWordBarUI() {
    const st = state.ovStyle;
    const lhClamped = Math.max(0.55, Math.min(2.4, Number(st.lineHeight) || 1.3));
    if ($('ovFontCurLabel')) $('ovFontCurLabel').textContent = getFontLabelByFam(st.fontFamily);
    if ($('btnWordBold')) { $('btnWordBold').classList.toggle('active', !!st.bold); $('btnWordBold').setAttribute('aria-pressed', st.bold ? 'true' : 'false'); }
    const ul = st.underline || 'none';
    if ($('btnWordUnderline')) { $('btnWordUnderline').dataset.ul = ul; $('btnWordUnderline').classList.toggle('active', ul !== 'none'); $('btnWordUnderline').style.setProperty('--ul-col', st.ulColor || st.color || '#ef4444'); }
    if ($('ovWordUlLbl')) $('ovWordUlLbl').textContent = UL_NAMES[ul] || '없음';
    if ($('ovWordSizeVal')) { $('ovWordSizeVal').textContent = String(st.fontSize || 20); const szAct = state.ovStyle.sizeSliderMode === 'font'; $('ovWordSizeVal').classList.toggle('active', szAct); $('ovWordSizeVal').setAttribute('aria-pressed', szAct ? 'true' : 'false'); }
    if ($('ovWordLHLbl')) $('ovWordLHLbl').textContent = fmtLhStep(lhMultToStep(lhClamped));
    if ($('btnWordLH')) $('btnWordLH').classList.toggle('active', state.ovStyle.sizeSliderMode === 'lh');
    const ag = $('ovWordAlignGroup');
    if (ag) ag.querySelectorAll('.ov-wb-al').forEach((b) => b.classList.toggle('active', b.dataset.align === (st.align || 'center')));
    const ed = $('ovRichEditor');
    if (ed) { ed.style.textAlign = (st.align === 'vertical' ? 'center' : (st.align || 'center')); ed.style.setProperty('--word-lh', String(lhClamped)); }
    syncEditorAutoContrast(st.color || '#ef4444');
  }
  function exitWordEditMode(clearEditor) {
    state.wordEditId = null;
    if (!state.inlineEditId && $('btnOvAddText')) $('btnOvAddText').textContent = '+ 추가';
    if ($('btnOvWordCancel')) $('btnOvWordCancel').classList.add('hidden');
    if (clearEditor && $('ovRichEditor')) { $('ovRichEditor').textContent = ''; $('ovRichEditor').blur(); }
  }
  function syncOvShadowBtnUI(shadow) { const btn = $('ovTextShadow'); if (btn) btn.classList.toggle('on', !!shadow); }
  function syncOvBgBtnUI(bgStyle) {
    const grp = $('ovTextBgGroup'), cur = bgStyle !== undefined ? bgStyle : (state.ovStyle.bgStyle || 'none');
    const stOn = state.ovStyle.strokeOn !== undefined ? !!state.ovStyle.strokeOn : (cur === 'stroke');
    const isBox = (cur === 'rectBg' || cur === 'roundBg' || cur === 'pill');
    const isNoneAll = (!stOn && !state.ovStyle.shadow && !isBox);
    if (grp) {
      grp.querySelectorAll('[data-bg]').forEach((b) => {
        const k = b.dataset.bg;
        if (k === 'stroke') b.classList.toggle('active', stOn);
        else if (k === 'none') b.classList.toggle('active', isNoneAll);
        else b.classList.toggle('active', cur === k);
      });
    }
    syncTextSizeSliderUI();
  }

  function syncTextColorTargetUI() {
    const isTextTool = (state.ovStyle.tab === 'text');
    const isBg = isTextTool && (state.ovStyle.colorTarget === 'bg');
    const isUl = isTextTool && (state.ovStyle.colorTarget === 'ul') && (state.ovStyle.underline && state.ovStyle.underline !== 'none');
    if ($('ovTextColorTargetChk')) $('ovTextColorTargetChk').checked = isBg;
    if ($('ovCommonStepLbl')) {
      $('ovCommonStepLbl').textContent = isTextTool ? (isBg ? '배경 색상 · 투명도' : (isUl ? '밑줄 색상 · 투명도' : '문구 색상 · 투명도')) : (state.ovStyle.tab === 'photo' ? '내사진 테두리 · 색상 · 굵기 · 투명도' : '도형 색상 · 채움 · 굵기 · 투명도');
    }
    const showCol = isBg ? (state.ovStyle.bgColor || '#111827') : (isUl ? (state.ovStyle.ulColor || state.ovStyle.color) : state.ovStyle.color);
    const showOp = isBg ? (state.ovStyle.bgOpacity != null ? state.ovStyle.bgOpacity : 85) : state.ovStyle.opacity;
    syncOvColorUI(showCol);
    if ($('ovOpacitySlider')) $('ovOpacitySlider').value = String(showOp);
    if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${showOp}%`;
  }

  function syncMaskRowVisibility() {
    const row = $('ovMaskRow'); if (!row) return;
    const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
    const isClosed = !sel || (window.OverlayEditor && window.OverlayEditor.isClosedShape(sel));
    row.classList.toggle('hidden', state.ovStyle.tab !== 'shape' || !isClosed);
    const amt = (sel && sel.kind === 'shape' && sel.maskAmt != null) ? Number(sel.maskAmt) : state.ovStyle.maskAmt;
    const mode = (sel && sel.kind === 'shape' && sel.maskMode) ? sel.maskMode : state.ovStyle.maskMode;
    state.ovStyle.maskAmt = amt; state.ovStyle.maskMode = mode;
    if ($('ovMaskModeChk')) $('ovMaskModeChk').checked = (mode === 'blur');
    if ($('ovMaskSlider')) $('ovMaskSlider').value = String(amt);
    if ($('ovMaskVal')) $('ovMaskVal').textContent = amt > 0 ? (amt + '%') : 'OFF';
  }

  function syncOverlayButtons() {
    const ph = getEditPhoto(), list = (ph && Array.isArray(ph.overlays)) ? ph.overlays : [];
    const hasBorder = ph && (window.ProEffects ? window.ProEffects.hasBorderActive(ph.frameBorder) : (ph.frameBorder && ph.frameBorder.style && ph.frameBorder.style !== 'none'));
    const hasFlt = ph && computeEdited04(ph), sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null, hasAny = list.length > 0 || hasBorder || hasFlt;
    if ($('btnOvCompare')) { $('btnOvCompare').disabled = !ph || !hasAny; $('btnOvCompare').classList.toggle('on', !!(window.OverlayEditor && window.OverlayEditor.getCompareOrig && window.OverlayEditor.getCompareOrig())); }
    const canU = canUndoStage04(), canR = canRedoStage04();
    if ($('btnOvUndo')) $('btnOvUndo').disabled = !canU;
    if ($('btnOvRedo')) $('btnOvRedo').disabled = !canR;
    if ($('btnBgUndo')) $('btnBgUndo').disabled = !canU;
    if ($('btnBgRedo')) $('btnBgRedo').disabled = !canR;
    if ($('btnOvDel')) $('btnOvDel').disabled = !sel; if ($('btnOvClear')) $('btnOvClear').disabled = !hasAny;
    if ($('btnOvAddText')) { $('btnOvAddText').textContent = state.inlineEditId ? '✓ 확인' : '+ 추가'; $('btnOvAddText').classList.toggle('is-check', !!state.inlineEditId); }
    syncMaskRowVisibility();
    syncWordCurveBarUI();
  }

  function syncOverlayControlsFromItem(sel) {
    syncOverlayButtons(); if (!sel || (state.inlineEditId && sel.id === state.inlineEditId)) return; syncingOvUI = true;
    state.ovStyle.color = sel.color || state.ovStyle.color || '#ef4444';
    state.ovStyle.opacity = sel.opacity != null ? sel.opacity : 100;
    if (sel.kind === 'shape') {
      if (window.ProStudio && window.ProStudio.getTool() !== 'sticker') window.ProStudio.setTool('sticker');
      state.ovStyle.fill = !!sel.fill; state.ovStyle.strokeWidth = sel.strokeWidth || 3;
      const on3d = !!(sel.is3d || (Number(sel.depth3d) || 0) > 0.005);
      if ($('btnOvShape3D')) { $('btnOvShape3D').classList.toggle('active', on3d || !!state.ovStyle.shape3d); $('btnOvShape3D').setAttribute('aria-pressed', (on3d || !!state.ovStyle.shape3d) ? 'true' : 'false'); }
      if ($('ovShapeFill')) $('ovShapeFill').checked = state.ovStyle.fill; if ($('ovStrokeSlider')) $('ovStrokeSlider').value = String(state.ovStyle.strokeWidth); if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${state.ovStyle.strokeWidth}px`;
      const sg = $('ovShapeGrid'); if (sg) sg.querySelectorAll('.ov-shape-btn').forEach((b) => b.classList.toggle('active', b.dataset.shape === sel.shape));
      syncTextColorTargetUI();
      if (window.ProStudio && window.ProStudio.getTool() === 'sticker') window.ProStudio.refresh();
    } else if (sel.kind === 'stickerImg') {
      if (window.ProStudio) { if (window.ProStudio.getTool() !== 'sticker') window.ProStudio.setTool('sticker'); if (window.ProStudio.getStickerCat && window.ProStudio.getStickerCat() !== 'photo' && window.ProStudio.setStickerCat) window.ProStudio.setStickerCat('photo'); }
      state.ovStyle.tab = 'photo'; state.ovStyle.fill = !!sel.fill; state.ovStyle.strokeWidth = sel.strokeWidth || 3;
      if ($('ovShapeFill')) $('ovShapeFill').checked = state.ovStyle.fill; if ($('ovStrokeSlider')) $('ovStrokeSlider').value = String(state.ovStyle.strokeWidth); if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${state.ovStyle.strokeWidth}px`;
      if ($('ovCommonBar')) $('ovCommonBar').classList.remove('hidden'); if ($('ovShapeCtrlRow')) $('ovShapeCtrlRow').classList.remove('hidden'); if ($('ovOpWrap')) $('ovOpWrap').classList.remove('hidden');
      syncTextColorTargetUI();
    } else if (sel.kind === 'text') {
      if (window.ProStudio && window.ProStudio.getTool() !== 'text') window.ProStudio.setTool('text');
      const fRun = Array.isArray(sel.runs) && sel.runs[0]; state.ovStyle.fontFamily = sel.fontFamily || "'Noto Sans KR', sans-serif"; state.ovStyle.fontSize = Math.max(2, Math.min(60, Math.round(((fRun && Number(fRun.sizeRatio) > 0) ? Number(fRun.sizeRatio) : (sel.fontRatio || 0.1)) * 200)));
      state.ovStyle.bold = !!sel.bold; state.ovStyle.bgStyle = sel.bgStyle || 'stroke'; state.ovStyle.strokeOn = sel.strokeOn !== undefined ? !!sel.strokeOn : ((sel.bgStyle || 'stroke') === 'stroke'); state.ovStyle.bgPad = sel.bgPad != null ? Number(sel.bgPad) : 100; state.ovStyle.strokePad = sel.strokePad != null ? Number(sel.strokePad) : 100; state.ovStyle.shadowAmt = sel.shadowAmt != null ? Number(sel.shadowAmt) : 100; state.ovStyle.shadow = !!sel.shadow;
      state.ovStyle.bgColor = sel.bgColor || ''; state.ovStyle.bgOpacity = sel.bgOpacity != null ? sel.bgOpacity : 85;
      state.ovStyle.lineHeight = sel.lineHeight || 1.3; state.ovStyle.align = sel.align || 'center';
      syncWordBarUI(); syncOvBgBtnUI(state.ovStyle.bgStyle); syncOvShadowBtnUI(state.ovStyle.shadow);
      syncTextColorTargetUI();
      if (window.ProStudio && window.ProStudio.getTool() === 'text') window.ProStudio.refresh();
    }
    syncingOvUI = false;
  }

  function getOriginalSafeDims(ph, swapped) {
    let w = Math.max(50, Math.round((ph && (ph.origWidth || ph.width)) || 1080)), h = Math.max(50, Math.round((ph && (ph.origHeight || ph.height)) || 1440));
    if (swapped) [w, h] = [h, w];
    const dev = getDev(), lim = getLimits(), maxD = dev.isDesktop ? 8192 : (lim.ORIG_MAX_OUT_DIM || 4096), maxP = dev.isDesktop ? 36000000 : (lim.ORIG_MAX_OUT_PIXELS || 16777216);
    if (w > maxD || h > maxD) { const sc = maxD / Math.max(w, h); w = Math.max(50, Math.round(w * sc)); h = Math.max(50, Math.round(h * sc)); }
    if (w * h > maxP) { const sc = Math.sqrt(maxP / (w * h)); w = Math.max(50, Math.round(w * sc)); h = Math.max(50, Math.round(h * sc)); }
    return { w, h };
  }
  function computeRawPresetDims(p, dpi, photo, swapped) {
    if (p.id === 'portrait_orig') { if (photo) return getOriginalSafeDims(photo, swapped); let w = 1080, h = 1440; if (swapped) [w, h] = [h, w]; return { w, h, isPlaceholder: true }; }
    let w = p.w || 800, h = p.h || 800;
    if (p.isId) { const sc = (dpi || 300) / 300; w = clampDim(p.w * sc); h = clampDim(p.h * sc); }
    else if (p.id === 'daily') {
      const rw = photo ? (photo.origWidth || photo.width) : 1080, rh = photo ? (photo.origHeight || photo.height) : 1440;
      if (rw >= rh) { w = 1080; h = clampDim((1080 * rh) / rw); } else { h = 1080; w = clampDim((1080 * rw) / rh); }
      if (!photo) return { w: swapped ? h : w, h: swapped ? w : h, isPlaceholder: true };
    }
    else if (p.id === 'custom') { w = clampDim(parseInt($('customW') ? $('customW').value : '800', 10) || 800); h = clampDim(parseInt($('customH') ? $('customH').value : '800', 10) || 800); }
    if (swapped) [w, h] = [h, w]; return { w, h };
  }
  function getTargetDims(photo, optsOverride) {
    const p = getPreset(), dpi = optsOverride ? optsOverride.dpi : state.dpi, freeEl = $('customFree'), free = !!(freeEl && freeEl.checked);
    const isOrigPreset = (p.id === 'portrait_orig' && !state.userDimsDirty);
    let w, h, isPlaceholder = false;
    if (p.id === 'custom' || state.userDimsDirty) { w = clampDim(parseInt($('customW') ? $('customW').value : '800', 10) || p.w || 800); h = clampDim(parseInt($('customH') ? $('customH').value : '800', 10) || p.h || 800); }
    else { const d = computeRawPresetDims(p, dpi, photo, state.swapped); w = d.w; h = d.h; isPlaceholder = !!d.isPlaceholder; }
    const usePhysicalMm = p.isId && !state.userDimsDirty && !free && p.mmW > 0 && p.mmH > 0;
    return { w, h, aspect: free ? NaN : (w / h), mmW: usePhysicalMm ? (state.swapped ? p.mmH : p.mmW) : 0, mmH: usePhysicalMm ? (state.swapped ? p.mmW : p.mmH) : 0, p, isOrigPreset, isPlaceholder };
  }
  function captureCurrentPresetSpec(photo) {
    const p = getPreset(), free = !!($('customFree') && $('customFree').checked), d = getTargetDims(photo, photo ? getPhotoOpts(photo) : snapshotOpts());
    const focused = !!(window.CropSnapEngine && window.CropSnapEngine.isFocusedFrame && window.CropSnapEngine.isFocusedFrame());
    return { mode: state.mode, presetId: p.id, w: d.w, h: d.h, mmW: d.mmW || 0, mmH: d.mmH || 0, swapped: !!state.swapped, free, userDimsDirty: !!state.userDimsDirty, focusedFrame: focused };
  }
  function syncActivePhotoPresetSpec() { if (isRestoringSpec) return; const ph = getEditPhoto03(); if (!ph) return; ph.presetSpec = captureCurrentPresetSpec(ph); ph.pvBytes = 0; renderEditorNavBars(); }
  function resolveDimsFromSpec(spec, photo, optsOverride) {
    if (!spec) return getTargetDims(photo, optsOverride);
    const p = getPresets().find((x) => x.id === spec.presetId) || getPreset(), dpi = optsOverride ? optsOverride.dpi : (photo ? getPhotoOpts(photo).dpi : state.dpi);
    const isOrigPreset = (p.id === 'portrait_orig' && !spec.userDimsDirty);
    let w, h, isPlaceholder = false;
    if (spec.userDimsDirty || p.id === 'custom') { w = clampDim(spec.w || p.w || 800); h = clampDim(spec.h || p.h || 800); }
    else if (isOrigPreset) {
      if (photo && photo.edited03 && photo.cropData && spec.free && photo.cropData.width > 0 && photo.cropData.height > 0) {
        const orig = getOriginalSafeDims(photo, false), refW = Math.max(1, photo.width || orig.w), refH = Math.max(1, photo.height || orig.h);
        w = Math.max(50, Math.round(photo.cropData.width * (orig.w / refW))); h = Math.max(50, Math.round(photo.cropData.height * (orig.h / refH)));
        const dev = getDev(), lim = getLimits(), maxD = dev.isDesktop ? 8192 : (lim.ORIG_MAX_OUT_DIM || 4096), maxP = dev.isDesktop ? 36000000 : (lim.ORIG_MAX_OUT_PIXELS || 16777216);
        if (w > maxD || h > maxD) { const sc = maxD / Math.max(w, h); w = Math.max(50, Math.round(w * sc)); h = Math.max(50, Math.round(h * sc)); }
        if (w * h > maxP) { const sc = Math.sqrt(maxP / (w * h)); w = Math.max(50, Math.round(w * sc)); h = Math.max(50, Math.round(h * sc)); }
      } else { const d = computeRawPresetDims(p, dpi, photo, !!spec.swapped); w = d.w; h = d.h; isPlaceholder = !!d.isPlaceholder; }
    } else { const d = computeRawPresetDims(p, dpi, photo, !!spec.swapped); w = d.w; h = d.h; isPlaceholder = !!d.isPlaceholder; }
    const usePhysicalMm = p.isId && !spec.userDimsDirty && !spec.free && p.mmW > 0 && p.mmH > 0;
    return { w, h, aspect: spec.free ? NaN : (w / h), mmW: usePhysicalMm ? (spec.swapped ? p.mmH : p.mmW) : 0, mmH: usePhysicalMm ? (spec.swapped ? p.mmW : p.mmH) : 0, p, isOrigPreset, isPlaceholder };
  }
  function applyPresetSpecToUI(spec, photo) {
    if (!spec) return; isRestoringSpec = true;
    try {
      const p = getPresets().find((x) => x.id === spec.presetId) || getPresets()[0];
      state.mode = spec.mode || (p.mode && p.mode !== 'all' ? p.mode : state.mode);
      state.presetId = p.id; state.swapped = !!spec.swapped; state.userDimsDirty = !!spec.userDimsDirty;
      if ($('customFree')) $('customFree').checked = !!spec.free;
      if ($('modeBar')) $('modeBar').querySelectorAll('.mode-chip').forEach((b) => { const onChip = b.dataset.mode === state.mode; b.classList.toggle('active', onChip); b.setAttribute('aria-selected', onChip ? 'true' : 'false'); });
      const dims = resolveDimsFromSpec(spec, photo, photo ? getPhotoOpts(photo) : snapshotOpts());
      syncingCustom = true;
      if ($('customW')) { $('customW').value = dims.isPlaceholder ? '' : String(dims.w); $('customW').placeholder = dims.isPlaceholder ? '원본' : '가로'; }
      if ($('customH')) { $('customH').value = dims.isPlaceholder ? '' : String(dims.h); $('customH').placeholder = dims.isPlaceholder ? '원본' : '세로'; }
      syncingCustom = false;
      if (dims.w > 0 && dims.h > 0) customLockRatio = dims.w / dims.h;
      const gm = p.guide || (p.isId ? 'face' : 'grid');
      if (window.CropSnapEngine) { window.CropSnapEngine.setGuideMode(gm); if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(p)); }
      if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
      renderPresets(); renderCropFrameBar();
    } finally { isRestoringSpec = false; }
  }

  function getEffectiveDims(ph, optsOverride, forceBatchSpec) {
    const useSpec = forceBatchSpec || (state.pvTab === 'batch' && ph && ph.batchReady);
    if (useSpec && ph && ph.batchSpec) {
      const bs = ph.batchSpec, bp = getPresets().find((x) => x.id === bs.presetId) || getPreset();
      if (bs.presetId === 'portrait_orig' && !bs.userDimsDirty) { const orig = getOriginalSafeDims(ph, !!bs.swapped); return { w: orig.w, h: orig.h, mmW: 0, mmH: 0, p: bp, isOrigRatio: true, isOrigPreset: true, autoMode: bs.autoMode || 'center' }; }
      if (bs.presetId === 'daily') { const d = computeRawPresetDims({ id: 'daily', w: 1080, h: 0 }, (optsOverride || getPhotoOpts(ph)).dpi, ph, bs.swapped); return { w: d.w, h: d.h, mmW: 0, mmH: 0, p: bp, isOrigRatio: true, isOrigPreset: false, autoMode: bs.autoMode || 'center' }; }
      return { w: bs.w, h: bs.h, mmW: bs.mmW || 0, mmH: bs.mmH || 0, p: bp, isOrigRatio: false, isOrigPreset: false, autoMode: bs.autoMode || 'center' };
    }
    if (useSpec) { const base = getTargetDims(ph, optsOverride); return Object.assign({}, base, { isOrigRatio: !!(base.isOrigPreset || base.p.id === 'daily'), autoMode: (state.mode === 'id' || state.mode === 'portrait') ? 'portrait' : 'center' }); }
    if (ph && ph.presetSpec && ph.edited03) { const sd = resolveDimsFromSpec(ph.presetSpec, ph, optsOverride); return Object.assign({}, sd, { isOrigRatio: !!(sd.isOrigPreset || sd.p.id === 'daily'), autoMode: 'center' }); }
    if (ph && !ph.edited03) {
      const curP = getPreset();
      const orig = getOriginalSafeDims(ph, false);
      if (ph.isBgSheet && ph.isA4Sheet) {
        return { w: orig.w, h: orig.h, aspect: orig.w / orig.h, mmW: 210, mmH: 297, p: curP, isOrigRatio: true, isOrigPreset: false, autoMode: 'center' };
      }
      if ((ph.isBgSheet || ph.edited04) && curP.id !== 'portrait_orig') {
        const tDims = getTargetDims(ph, optsOverride || getPhotoOpts(ph));
        const maxSide = Math.max(tDims.w || 1080, tDims.h || 1080);
        const sc = Math.min(1, maxSide / Math.max(orig.w, orig.h));
        const fw = Math.max(50, Math.round(orig.w * sc)), fh = Math.max(50, Math.round(orig.h * sc));
        return { w: fw, h: fh, aspect: fw / fh, mmW: 0, mmH: 0, p: curP, isOrigRatio: true, isOrigPreset: false, autoMode: 'center' };
      }
      const pid = (ph.presetSpec && ph.presetSpec.presetId) || state.presetId;
      if (pid === 'daily' && !state.userDimsDirty) {
        const d = computeRawPresetDims({ id: 'daily', w: 1080, h: 0 }, (optsOverride || getPhotoOpts(ph)).dpi, ph, false);
        const dp = getPresets().find((x) => x.id === 'daily') || getPreset();
        return { w: d.w, h: d.h, aspect: d.w / d.h, mmW: 0, mmH: 0, p: dp, isOrigRatio: true, isOrigPreset: false, autoMode: 'center' };
      }
      const spP = (ph.presetSpec && getPresets().find((x) => x.id === ph.presetSpec.presetId)) || getPreset();
      return { w: orig.w, h: orig.h, aspect: orig.w / orig.h, mmW: 0, mmH: 0, p: spP, isOrigRatio: true, isOrigPreset: true, autoMode: 'center' };
    }
    const base = getTargetDims(ph, optsOverride);
    return Object.assign({}, base, { isOrigRatio: !!(base.isOrigPreset || base.p.id === 'daily'), autoMode: 'center' });
  }

  async function renderOriginalCanvas(ph, targetW, targetH, fillWhite, preferOriginal) {
    let srcUrl = ph.safeUrl, tmpUrl = '';
    if ((preferOriginal && ph.rawFile) || (!srcUrl && ph.rawFile)) { tmpUrl = URL.createObjectURL(ph.rawFile); srcUrl = tmpUrl; }
    try {
      const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = srcUrl; });
      const out = document.createElement('canvas'); out.width = targetW; out.height = targetH;
      const ctx = out.getContext('2d'); if (fillWhite) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, targetW, targetH); }
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, targetW, targetH);
      return out;
    } finally { if (tmpUrl) URL.revokeObjectURL(tmpUrl); }
  }

  function syncCropFrameMeta() {
    if (!window.CropSnapEngine || !window.CropSnapEngine.setFrameMeta) return;
    const ph = getEditPhoto03(), opts = ph ? getPhotoOpts(ph) : snapshotOpts(), dims = getTargetDims(ph, opts);
    window.CropSnapEngine.setFrameMeta({ title: ($('customFree') && $('customFree').checked) ? `${dims.p.name}(자유)` : dims.p.name, mmW: dims.mmW, mmH: dims.mmH, targetW: dims.w, targetH: dims.h, dpi: opts.dpi });
    if (window.OverlayEditor && window.OverlayEditor.setOutputMeta) {
      const ph4 = getEditPhoto(), o4 = ph4 ? getPhotoOpts(ph4) : snapshotOpts(), d4 = ph4 ? getEffectiveDims(ph4, o4, state.pvTab === 'batch') : dims;
      window.OverlayEditor.setOutputMeta({ mmW: d4.mmW || 0, mmH: d4.mmH || 0, targetW: d4.w || 0, targetH: d4.h || 0, dpi: o4.dpi || 300 });
    }
  }

  function formatBadge1(ph, dims) {
    if (ph && ph.origWidth > 0 && ph.origHeight > 0 && dims.p && dims.p.id === 'daily' && !state.userDimsDirty) {
      return `원본 ${ph.origWidth}×${ph.origHeight}`;
    }
    return (dims.isOrigPreset && dims.isPlaceholder) ? '원본유지' : (dims.p && dims.p.id === 'daily' && dims.isPlaceholder ? '1080px' : `${dims.w}×${dims.h}`);
  }

  function enforceMobileLimits(silent) {
    const dev = getDev(), p = getPreset(), ph = getEditPhoto() || (state.activeIdx >= 0 ? state.photos[state.activeIdx] : null), dpiGrp = $('dpiGroup');
    if (dpiGrp) {
      let bestAllowed = 300, curBlocked = false; const allowOrig = (p.id === 'portrait_orig' && !state.userDimsDirty);
      dpiGrp.querySelectorAll('.dd-opt-item').forEach((btn) => {
        const dVal = Number(btn.dataset.dpi), testDims = computeRawPresetDims(p, dVal, ph, state.swapped), over = isDimOverLimit(testDims.w, testDims.h, allowOrig);
        btn.disabled = over; if (!over && dVal <= state.dpi) bestAllowed = dVal; if (over && dVal === state.dpi) curBlocked = true;
      });
      if (curBlocked) {
        state.dpi = bestAllowed; dpiGrp.querySelectorAll('.dd-opt-item').forEach((b) => b.classList.toggle('active', Number(b.dataset.dpi) === state.dpi));
        if (!state.userDimsDirty) syncInputsFromPreset(false);
        if (!silent) toast(`기기 안전 한도 초과로 화질 ${state.dpi}dpi로 자동 조정`);
      }
    }
    const dims = getTargetDims(ph, snapshotOpts()), dimBlocked = dims.isOrigPreset ? false : isDimOverLimit(dims.w, dims.h, false); state.dimBlocked = dimBlocked;
    if ($('customW')) $('customW').classList.toggle('over-limit', dimBlocked); if ($('customH')) $('customH').classList.toggle('over-limit', dimBlocked);
    const calc = window.ImageConverter && window.ImageConverter.calcMobileLimits ? window.ImageConverter.calcMobileLimits(dims, snapshotOpts(), state.photos) : { dimExceeded: dimBlocked, gifAnimAllowed: true, gifAnimMax: 10, maxPhotos: dev.maxPhotosAbs || 30 };
    const gifGrp = $('gifModeGroup');
    if (gifGrp) {
      gifGrp.querySelectorAll('[data-gif="anim500"], [data-gif="anim1000"]').forEach((b) => { b.disabled = !calc.gifAnimAllowed; });
      if (!calc.gifAnimAllowed && state.gifMode !== 'single') { state.gifMode = 'single'; gifGrp.querySelectorAll('.seg').forEach((b) => b.classList.toggle('active', b.dataset.gif === 'single')); if (!silent && state.fmt === 'gif') toast('메모리 한도 초과로 GIF 움짤 차단 (개별변환 전환)'); }
    }
    const prevOver = state.overCount; state.maxPhotos = calc.maxPhotos; state.overCount = state.photos.length > state.maxPhotos;
    if (state.overCount && !prevOver && !silent) toast(`현재 기기 한도(${state.maxPhotos}장) 초과 · ${state.photos.length - state.maxPhotos}장 삭제를 권장합니다`);
    syncSaveActionUI();
    if ($('btnDelPhoto')) { $('btnDelPhoto').disabled = state.activeIdx < 0; $('btnDelPhoto').classList.toggle('suggest-del', state.overCount); }
    if (state.dimBlocked && $('statusText')) $('statusText').textContent = '초고해상도 차단';
    else if (state.overCount && $('statusText')) $('statusText').textContent = `한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 필요`;
    if ($('presetBadge')) $('presetBadge').textContent = formatBadge1(ph, dims);
    updateDropdownLabels(); updateApplyUI(); syncCropFrameMeta();
  }

  function updateCardSummaries() {
    const dev = getDev(), p = getPreset(), editPh = getEditPhoto() || (state.activeIdx >= 0 ? state.photos[state.activeIdx] : null);
    const dims = getTargetDims(editPh, editPh ? getPhotoOpts(editPh) : snapshotOpts());
    const ratioTag = ($('customFree') && $('customFree').checked) ? '-자유' : '';
    const extraFmt = state.fmt === 'pdf' ? `(${state.pdfMode})` : (state.fmt === 'gif' ? `(${state.gifMode === 'single' ? '개별' : '움짤'})` : '');
    if ($('sumCard1')) {
      const s1 = $('sumCard1');
      if (state.dimBlocked) { s1.textContent = `차단: ${dims.w}×${dims.h}px (기기 해상도 상한 초과)`; s1.classList.add('warn'); }
      else {
        let dTxt = (dims.isOrigPreset && dims.isPlaceholder) ? '원본화질' : (p.id === 'daily' && dims.isPlaceholder ? '1080px 비율유지' : `${dims.w}×${dims.h}${ratioTag}`);
        if (editPh && editPh.origWidth > 0 && p.id === 'daily' && !state.userDimsDirty) dTxt = `원본 ${editPh.origWidth}×${editPh.origHeight}·${formatFileBytes(editPh.origBytes)} → ${dims.w}×${dims.h}`;
        s1.textContent = `${MODE_LABELS[state.mode] || '인물'}-${p.name}(${dTxt})-${state.fmt}${extraFmt}-${state.dpi}dpi-${formatKbLabel(state.maxKb)}`;
        s1.classList.remove('warn');
      }
    }
    if ($('sumCard2')) {
      const s2 = $('sumCard2'), chkCnt = getCheckedIndices().length, wkCnt = getWorkedIndices().length, btCnt = getBatchIndices().length;
      const devLabel = dev.isDesktop ? `PC 대량모드 최대 ${state.maxPhotos}장` : (dev.isTablet ? `태블릿 대량모드 최대 ${state.maxPhotos}장` : `최대 ${state.maxPhotos}장 가능`);
      if (state.overCount) { s2.textContent = `한도 초과(${state.photos.length}/${state.maxPhotos}장) · ${state.photos.length - state.maxPhotos}장 삭제 권장`; s2.classList.add('warn'); }
      else if (!state.photos.length) { s2.textContent = `사진 없음 (${devLabel})`; s2.classList.remove('warn'); }
      else {
        const curP = state.activeIdx >= 0 ? state.photos[state.activeIdx] : state.photos[0];
        const origTag = (curP && curP.origWidth) ? ` · 원본 ${curP.origWidth}×${curP.origHeight}` : '';
        s2.textContent = `총 ${state.photos.length}장${origTag} · 체크 ${chkCnt} · 꾸밈 ${wkCnt} · 모두적용 ${btCnt}`; s2.classList.remove('warn');
      }
    }
    const edPh03 = getEditPhoto03(), edPh = getEditPhoto();
    if ($('sumCard3')) {
      if (!edPh03) $('sumCard3').textContent = '02번에서 사진 선택 후 [선택적용] 또는 [모두적용]을 눌러주세요';
      else {
        const snapTxt = (window.CropSnapEngine && window.CropSnapEngine.getSnap()) ? '자석ON' : '자석OFF';
        const smartTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSmartLines()) ? '기본선' : '지능선ON', gmTxt = (window.CropSnapEngine && window.CropSnapEngine.getGuideMode() === 'grid') ? '3분할' : '얼굴선';
        $('sumCard3').textContent = `#${state.editIdx03 + 1}번 ${edPh03.edited03 ? '[조정됨]' : '[대기]'} · ${FRAME_LABELS[p.id] || p.name}(${dims.w}×${dims.h}) · 확대 ${Math.round(state.curZoom * 100)}% · 회전 ${state.curRot.toFixed(1)}° · ${snapTxt} · ${smartTxt} · ${gmTxt}`;
      }
    }
    if ($('sumCard4')) {
      if (!edPh) $('sumCard4').textContent = '02번에서 사진 선택 후 [선택적용] 또는 [모두적용]을 눌러주세요';
      else {
        const ovs = Array.isArray(edPh.overlays) ? edPh.overlays : [], fltTxt = window.ProFilters ? window.ProFilters.summarize(edPh.filterCfg) : '원본', fxTxt = window.ProEffects ? window.ProEffects.summarize(edPh.filterCfg, edPh.frameBorder) : '없음';
        $('sumCard4').textContent = `#${state.editIdx + 1}번 · 필터/보정(${fltTxt}) · 효과/테두리(${fxTxt}) · 개체 ${ovs.length}개`;
      }
    }
    if ($('sumCard5')) {
      const tabIds = getTabPhotoIndices(), selCnt = getTabSelectedIndices().length, mDim = $('metaDim') ? $('metaDim').textContent : '-', mSize = $('metaSize') ? $('metaSize').textContent : '-';
      if (!tabIds.length) $('sumCard5').textContent = state.pvTab === 'batch' ? '02번에서 [모두적용]을 누르면 01 규격 대량저장이 준비됩니다' : '03 사진 맞추기 또는 04 사진꾸미기에서 작업한 사진이 표시됩니다';
      else $('sumCard5').textContent = `${state.pvTab === 'batch' ? '모두저장(01규격)' : '개별·꾸밈'} ${tabIds.length}장 중 ${selCnt}장 선택 · 보기(#${state.pvViewIdx >= 0 ? state.pvViewIdx + 1 : tabIds[0] + 1}번: ${mDim.replace(/\s+/g, '')} · ${mSize})`;
    }
  }

  function updateDropdownLabels() {
    const p = getPreset(), ph = getEditPhoto() || (state.activeIdx >= 0 ? state.photos[state.activeIdx] : null);
    if ($('presetCurName')) $('presetCurName').textContent = p.name;
    if ($('presetCurSub')) $('presetCurSub').textContent = (p.id === 'daily' && ph && ph.origWidth > 0) ? `원본 ${ph.origWidth}×${ph.origHeight}` : p.cm;
    if ($('valFmt')) $('valFmt').textContent = state.fmt; if ($('valDpi')) $('valDpi').textContent = String(state.dpi); if ($('valKb')) $('valKb').textContent = formatKbLabel(state.maxKb);
    updateCardSummaries();
  }
  function getModeFrameSpecs() {
    if ($('customFree') && $('customFree').checked) return []; const cur = getPreset(); if (cur.id === 'daily' || cur.id === 'custom' || cur.id === 'portrait_orig' || state.userDimsDirty) return [];
    return getPresets().filter((p) => p.mode === state.mode && p.w > 0 && p.h > 0).map((p) => ({ id: p.id, label: FRAME_LABELS[p.id] || p.name, w: state.swapped ? p.h : p.w, h: state.swapped ? p.w : p.h, mmW: state.swapped ? p.mmH : p.mmW, mmH: state.swapped ? p.mmW : p.mmH, isId: !!p.isId }));
  }
  function renderCropFrameBar() {
    const bar = $('cropFrameBar'); if (!bar) return; bar.textContent = '';
    const specs = getPresets().filter((p) => (p.mode === state.mode && ((p.w > 0 && p.h > 0) || p.id === 'portrait_orig')) || (state.mode === 'portrait' && p.id === 'daily'));
    if (specs.length < 2) { bar.classList.add('hidden'); return; } bar.classList.remove('hidden');
    specs.forEach((p) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'cf-chip' + (p.id === state.presetId ? ' active' : ''); b.dataset.pid = p.id; b.textContent = FRAME_LABELS[p.id] || p.name; bar.appendChild(b); });
  }
  function updateFramesToggleBtn() { if (!$('btnFramesToggle') || !window.CropSnapEngine) return; $('btnFramesToggle').classList.toggle('on', !!(window.CropSnapEngine.getShowPresetFrames && window.CropSnapEngine.getShowPresetFrames()) && !(window.CropSnapEngine.isFocusedFrame && window.CropSnapEngine.isFocusedFrame())); }
  function syncCropFrames(keepTransform, focusOn) { renderCropFrameBar(); if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) { suppressNextCropMark = true; window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, !!keepTransform, focusOn); suppressNextCropMark = false; } syncCropFrameMeta(); updateFramesToggleBtn(); }
  function resolveSnapModeForPreset(p) { return (p && p.snapMode) ? p.snapMode : (state.mode === 'object' ? 'object' : (state.mode === 'landscape' ? 'landscape' : 'portrait')); }

  function switchPresetInPlace(presetId) {
    if (!isUnlocked()) return; const target = getPresets().find((p) => p.id === presetId); if (!target) return;
    state.presetId = target.id; if ($('customFree') && $('customFree').checked) $('customFree').checked = false;
    syncInputsFromPreset(true); enforceMobileLimits(false);
    const gm = target.guide || (target.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) { window.CropSnapEngine.setGuideMode(gm); if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(target)); }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets(); renderSlots(); renderCropFrameBar();
    const ph = getEditPhoto03(), dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = formatBadge1(ph, dims);
    const isFlexible = (target.id === 'portrait_orig' || target.id === 'daily');
    if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true, !isFlexible);
    if (isFlexible && window.CropSnapEngine && window.CropSnapEngine.setAspectRatio) window.CropSnapEngine.setAspectRatio(dims.aspect);
    syncCropFrameMeta(); updateFramesToggleBtn();
    if (ph) { syncActivePhotoPresetSpec(); markEdited03(ph); clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 90); toast(`${target.name} (${dims.w}×${dims.h}) 적용`); }
  }

  function syncInputsFromPreset(forceResetDirty) {
    const dims = computeRawPresetDims(getPreset(), state.dpi, getEditPhoto() || state.photos[state.activeIdx], state.swapped);
    if (forceResetDirty) state.userDimsDirty = false; syncingCustom = true;
    if ($('customW')) { $('customW').value = dims.isPlaceholder ? '' : String(dims.w); $('customW').placeholder = dims.isPlaceholder ? '1080' : '가로'; }
    if ($('customH')) { $('customH').value = dims.isPlaceholder ? '' : String(dims.h); $('customH').placeholder = dims.isPlaceholder ? '자동' : '세로'; }
    syncingCustom = false; customLockRatio = dims.w / dims.h;
  }
  function getActiveBaseRatio() { const p = getPreset(), ph = getEditPhoto() || state.photos[state.activeIdx]; if (p.id === 'custom') return (ph && ph.width > 0 && ph.height > 0) ? (state.swapped ? ph.height / ph.width : ph.width / ph.height) : (customLockRatio > 0 ? customLockRatio : 1); const base = computeRawPresetDims(p, 300, ph, state.swapped); return base.w / base.h; }
  function syncCustomFromRatio(anchor) { const cw = $('customW'), ch = $('customH'); if (syncingCustom || !cw || !ch || ($('customFree') && $('customFree').checked)) return; const ratio = getActiveBaseRatio(); customLockRatio = ratio; const wVal = parseFloat(cw.value), hVal = parseFloat(ch.value); syncingCustom = true; if (anchor === 'h' && hVal > 0) cw.value = String(clampDim(hVal * ratio)); else if (wVal > 0) ch.value = String(clampDim(wVal / ratio)); syncingCustom = false; }
  function onCustomDimInput(changed) { if (!isUnlocked() || syncingCustom) return; const cw = $('customW'), ch = $('customH'); if (!cw || !ch) return; const el = changed === 'w' ? cw : ch, clean = el.value.replace(/[^\d]/g, '').slice(0, 4); if (el.value !== clean) el.value = clean; state.userDimsDirty = true; const free = !!($('customFree') && $('customFree').checked), wVal = parseFloat(cw.value), hVal = parseFloat(ch.value); if (!free) { const ratio = getActiveBaseRatio(); customLockRatio = ratio; syncingCustom = true; if (changed === 'w' && wVal > 0) ch.value = String(clampDim(wVal / ratio)); else if (changed === 'h' && hVal > 0) cw.value = String(clampDim(hVal * ratio)); syncingCustom = false; } else if (wVal > 0 && hVal > 0) customLockRatio = wVal / hVal; enforceMobileLimits(true); syncActivePhotoPresetSpec(); renderSlots(); syncCropAspect(); }
  function onCustomDimBlur(changed) { if (!isUnlocked()) return; const el = changed === 'w' ? $('customW') : $('customH'); if (!el) return; const cur = parseInt(el.value, 10); el.value = String(clampDim(isNaN(cur) ? 800 : cur)); if (!($('customFree') && $('customFree').checked)) syncCustomFromRatio(changed); enforceMobileLimits(false); if (state.dimBlocked) toast('기기 해상도 상한 초과'); syncActivePhotoPresetSpec(); syncBgSheetOpts(true); renderSlots(); syncCropAspect(); }

  function updateApplyUI() {
    const total = state.photos.length, checkedIds = getCheckedIndices(), btnOne = $('btnApplyOne'), btnAll = $('btnApplyAll');
    if (btnOne && btnAll) {
      btnOne.disabled = checkedIds.length === 0 || state.dimBlocked; btnAll.disabled = total === 0 || state.dimBlocked || state.overCount;
      btnOne.textContent = checkedIds.length > 0 ? `선택적용(${checkedIds.length}장)` : '선택적용'; btnAll.textContent = total > 0 ? `모두적용(${total}장)` : '모두적용';
      if (state.dimBlocked || total === 0) { btnOne.classList.remove('pending'); btnAll.classList.remove('pending'); }
      else { const pd = snapshotOpts(); btnOne.classList.toggle('pending', checkedIds.some((i) => !state.photos[i].applied || !isSameOpts(getPhotoOpts(state.photos[i]), pd))); btnAll.classList.toggle('pending', !state.overCount && state.photos.some((item) => !item.batchReady || !isSameOpts(getPhotoOpts(item), pd))); }
    }
    updateCardSummaries();
  }

  function renderPresets() {
    const box = $('presetList'); if (!box) return; box.textContent = '';
    const ph = getEditPhoto() || state.photos[state.activeIdx], all = getPresets(), matched = all.filter((p) => (p.mode === state.mode || p.mode === 'all') && !(state.mode === 'portrait' && p.id === 'custom'));
    const ordered = state.mode === 'portrait' ? matched.slice().sort((a, b) => (a.id === 'daily' ? -1 : (b.id === 'daily' ? 1 : 0))) : matched;
    (ordered.length ? ordered : all).forEach((p) => {
      const act = p.id === state.presetId; let px = '직접설정';
      if (p.id === 'portrait_orig') { const d = computeRawPresetDims(p, state.dpi, ph, false); px = d.isPlaceholder ? '원본유지' : `${d.w}×${d.h}`; }
      else if (p.id === 'daily') { const d = computeRawPresetDims(p, state.dpi, ph, false); px = d.isPlaceholder ? '비율유지' : `${d.w}×${d.h}`; }
      else if (p.id !== 'custom') { const d = computeRawPresetDims(p, state.dpi, ph, false); px = `${d.w}×${d.h}`; }
      const lb = document.createElement('label'); lb.className = 'preset-item' + (act ? ' active' : '');
      const inp = document.createElement('input'); inp.type = 'radio'; inp.name = 'preset'; inp.value = p.id; inp.checked = act;
      const sN = document.createElement('span'); sN.className = 'p-name'; sN.textContent = p.name;
      const sC = document.createElement('span'); sC.className = 'p-cm'; sC.textContent = p.cm;
      const sP = document.createElement('span'); sP.className = 'p-px'; sP.textContent = px;
      lb.append(inp, sN, sC, sP);
      lb.addEventListener('click', () => {
        if (!isUnlocked()) return; state.presetId = p.id; state.swapped = false; syncInputsFromPreset(true); enforceMobileLimits(false);
        const gm = p.guide || (p.isId ? 'face' : 'grid');
        if (window.CropSnapEngine) { window.CropSnapEngine.setGuideMode(gm); if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(p)); }
        if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
        renderPresets(); renderSlots(); syncCropFrames(true); syncCropAspect(); syncActivePhotoPresetSpec(); syncBgSheetOpts(true); closeAllDropdowns();
      });
      box.appendChild(lb);
    });
    updateDropdownLabels(); const cur = getTargetDims(ph); if ($('presetBadge')) $('presetBadge').textContent = formatBadge1(ph, cur);
  }

  function selectMode(mode) {
    state.mode = mode; if ($('modeBar')) $('modeBar').querySelectorAll('.mode-chip').forEach((b) => { const onChip = b.dataset.mode === mode; b.classList.toggle('active', onChip); b.setAttribute('aria-selected', onChip ? 'true' : 'false'); });
    const all = getPresets(), firstPreset = (mode === 'portrait' ? all.find((p) => p.id === 'daily') : all.find((p) => p.mode === mode)) || all[0];
    state.presetId = firstPreset.id; state.swapped = false; syncInputsFromPreset(true); enforceMobileLimits(false);
    const gm = firstPreset.guide || (firstPreset.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) { window.CropSnapEngine.setGuideMode(gm); if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(firstPreset)); }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets(); renderSlots(); syncCropFrames(false, false); syncCropAspect(); syncActivePhotoPresetSpec(); syncBgSheetOpts(true); closeAllDropdowns();
  }

  function renderSlots() {
    const slots = $('photoSlots');
    if (slots) {
      slots.textContent = '';
      const showN = Math.min(state.photos.length, state.slotShowLimit);
      for (let i = 0; i < showN; i++) {
        const ph = state.photos[i], worked = isPhotoWorked(ph);
        const cls = 'slot-btn filled' + (i === state.activeIdx ? ' active' : '') + (ph.checked ? ' checked' : '') + ((ph.applied || ph.batchReady) ? ' applied-item' : '') + (worked ? ' worked-item' : '');
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = cls; btn.dataset.idx = String(i);
        const bgUrl = ph.thumbUrl || ph.safeUrl;
        if (bgUrl && /^(blob:|data:image\/)/i.test(bgUrl)) btn.style.backgroundImage = `url("${bgUrl.replace(/["\\\n\r)]/g, '')}")`;
        const chk = document.createElement('span'); chk.className = 'slot-chk'; chk.textContent = '✓';
        const info = document.createElement('div'); info.className = 'slot-info';
        const r1 = document.createElement('div'); r1.className = 'slot-row1';
        const nE = document.createElement('span'); nE.className = 'slot-num'; nE.textContent = String(i + 1);
        const eE = document.createElement('span'); eE.className = 'slot-ext'; eE.textContent = ph.origExt || getPhotoOpts(ph).fmt;
        r1.append(nE, eE); const r2 = document.createElement('div'); r2.className = 'slot-row2'; r2.textContent = formatFileBytes(ph.origBytes);
        info.append(r1, r2); btn.append(info, chk);
        if (worked) { const wp = document.createElement('span'); wp.className = 'slot-work-pill'; wp.textContent = getWorkBadgeText(ph); btn.appendChild(wp); }
        slots.appendChild(btn);
      }
      if (state.photos.length > showN) { const more = document.createElement('button'); more.type = 'button'; more.className = 'slot-more-btn'; more.dataset.action = 'more'; more.textContent = `나머지 ${state.photos.length - showN}장 더 보기 (전체 ${state.photos.length}장 준비됨)`; slots.appendChild(more); }
      const addBtn = document.createElement('button'); addBtn.type = 'button'; addBtn.className = 'slot-btn slot-add-box'; addBtn.dataset.action = 'add';
      const atLimit = state.dimBlocked || state.photos.length >= state.maxPhotos; addBtn.disabled = atLimit;
      const plus = document.createElement('span'); plus.className = 'slot-plus'; plus.textContent = atLimit ? '!' : '+';
      const lbl = document.createElement('span'); lbl.className = 'slot-add-lbl'; lbl.textContent = state.dimBlocked ? '화질초과' : (atLimit ? '한도도달' : '불러오기');
      addBtn.append(plus, lbl); slots.appendChild(addBtn);
    }
    if ($('photoCount')) { $('photoCount').textContent = `${state.photos.length} / ${state.maxPhotos}장`; $('photoCount').classList.toggle('over', state.overCount); }
    if ($('btnDelPhoto')) { $('btnDelPhoto').disabled = state.activeIdx < 0; $('btnDelPhoto').classList.toggle('suggest-del', state.overCount); }
    if ($('adjSlider')) $('adjSlider').disabled = state.editIdx03 < 0;
    syncSaveActionUI(); updateApplyUI();
  }
  function saveCurrentCropData() {
    closeInlineEdit(true);
    const ph03 = getEditPhoto03();
    if (ph03) {
      if (!isRestoringSpec && !ph03.isBgSheet) ph03.presetSpec = captureCurrentPresetSpec(ph03);
      if (ph03.edited03 && window.CropSnapEngine) { const d = window.CropSnapEngine.getData(); if (d) ph03.cropData = d; }
    }
    const ph04 = getEditPhoto();
    if (ph04 && window.OverlayEditor) {
      ph04.overlays = window.OverlayEditor.getItems(); ph04.frameBorder = window.OverlayEditor.getBorder(); ph04.filterCfg = window.OverlayEditor.getFilter();
      ph04.edited04 = ph04.isBgSheet ? true : computeEdited04(ph04); syncWorkedSelection(ph04);
    }
  }

  async function loadToEditors(idx, loadOpt) {
    saveCurrentCropData();
    exitWordEditMode(false);
    const only04 = !!(loadOpt && loadOpt.only04);
    const myToken = ++editorLoadSeq;
    const validIdx = (idx >= 0 && idx < state.photos.length && state.photos[idx]) ? idx : -1;
    state.editIdx = validIdx;
    if (!only04) state.editIdx03 = (validIdx >= 0 && !state.photos[validIdx].isBgSheet) ? validIdx : -1;
    const imgEl = $('cropImage');

    if (state.editIdx < 0) {
      if (!only04 && window.CropSnapEngine) window.CropSnapEngine.destroy();
      if (window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(null); window.OverlayEditor.loadState([], { style: 'none', color: '#ffffff', width: 12 }, defFilter()); }
      if (!only04 && imgEl) { imgEl.classList.add('hidden'); imgEl.removeAttribute('src'); state.curZoom = 1; state.curRot = 0; syncAdjUI(); if ($('adjSlider')) $('adjSlider').disabled = true; }
      syncEditorEmptyMessages(); renderEditorNavBars(); syncOverlayButtons(); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx);
      if ($('statusText') && !state.dimBlocked && !state.overCount) $('statusText').textContent = state.photos.length ? '02 선택·모두적용 대기' : '대기';
      updateCardSummaries(); return;
    }

    const ph = state.photos[state.editIdx];
    if (!ph.safeUrl && ph.rawFile && window.ImageConverter && window.ImageConverter.ensurePhotoDecoded) {
      if ($('statusText')) $('statusText').textContent = `#${state.editIdx + 1}번 로딩 중…`;
      try { await window.ImageConverter.ensurePhotoDecoded(ph); } catch (_) { toast('이미지 로딩 오류'); return; }
      if (myToken !== editorLoadSeq) return;
    }

    const opts = getPhotoOpts(ph);
    if (!Array.isArray(ph.overlays)) ph.overlays = [];
    if (!ph.frameBorder) ph.frameBorder = { style: 'none', color: '#ffffff', width: 12 };
    if (!ph.filterCfg) ph.filterCfg = defFilter();
    if (!only04 && !ph.isBgSheet) {
      if (ph.presetSpec) applyPresetSpecToUI(ph.presetSpec, ph);
      else { if (!state.userDimsDirty && (state.presetId === 'portrait_orig' || state.presetId === 'daily' || state.presetId === 'custom')) syncInputsFromPreset(false); ph.presetSpec = captureCurrentPresetSpec(ph); }
      enforceMobileLimits(true);
      const dims = getTargetDims(ph, opts);
      if ($('presetBadge')) $('presetBadge').textContent = formatBadge1(ph, dims);
      if (imgEl) imgEl.src = ph.safeUrl;
      state.curRot = Number((ph.cropData && ph.cropData.rotate) || 0); state.curZoom = 1; syncAdjUI();
      if ($('adjSlider')) $('adjSlider').disabled = false;
      if (window.CropSnapEngine) {
        if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, false, !!(ph.presetSpec && ph.presetSpec.focusedFrame));
        syncCropFrameMeta(); updateFramesToggleBtn();
        if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(getPreset()));
        isInitCropCallback = true;
        window.CropSnapEngine.init(imgEl, dims.aspect, ph.edited03 ? ph.cropData : null, (resetZoom, relZoom) => {
          if (resetZoom) state.curZoom = 1; else if (typeof relZoom === 'number' && isFinite(relZoom)) state.curZoom = Math.max(0.2, Math.min(5, relZoom));
          syncAdjUI();
          if (isInitCropCallback || suppressNextCropMark) { isInitCropCallback = false; suppressNextCropMark = false; }
          else { const p3 = getEditPhoto03(); if (p3) markEdited03(p3); }
          updateCardSummaries(); clearTimeout(previewTimer);
          previewTimer = setTimeout(() => { if (state.editIdx === state.editIdx03) updateLivePreview(false); else ensureAllPreviews(); }, 120);
        }, ph.snapMap || null);
        if (!ph.snapMap && !ph._analyzing && ph.safeUrl && window.CropSnapEngine.analyzeImage) {
          ph._analyzing = true;
          window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => { ph._analyzing = false; ph.snapMap = res; if (getEditPhoto03() === ph && window.CropSnapEngine.setSnapData) window.CropSnapEngine.setSnapData(res); });
        }
      }
    }

    if (window.OverlayEditor) window.OverlayEditor.loadState(ph.overlays, ph.frameBorder, ph.filterCfg);
    syncEditorEmptyMessages(); renderEditorNavBars(); syncOverlayButtons(); renderSlots(); updateCardSummaries();
    if (window.ProStudio) { window.ProStudio.invalidateThumbs(); window.ProStudio.refresh(); }
    clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 60);
  }

  function syncCropAspect() {
    const ph = getEditPhoto03(), dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = formatBadge1(ph, dims); syncCropFrameMeta(); updateCardSummaries();
    if (ph && window.CropSnapEngine) {
      suppressNextCropMark = true;
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true);
      window.CropSnapEngine.setAspectRatio(dims.aspect); suppressNextCropMark = false;
      clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 140);
    }
  }

  function sanitizeAsciiFilePart(str, fb) {
    return String(str || '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || (fb || 'photo');
  }
  function getAsciiDateTag() {
    const d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  }
  function makeFileName(index, total, optsOverride, forceBatchSpec) {
    const ph = state.photos[index] || state.photos[0], opts = optsOverride || getPhotoOpts(ph), dims = getEffectiveDims(ph, opts, forceBatchSpec);
    const rawId = dims.isOrigPreset ? 'original' : ((ph && ph.isA4Sheet) ? 'a4' : ((ph && ph.isBgSheet) ? 'canvas' : ((dims.p && dims.p.id) || getPreset().id || 'photo')));
    const clean = sanitizeAsciiFilePart(rawId.replace(/^portrait_/, ''), 'photo');
    const pad = total >= 100 ? String(index + 1).padStart(3, '0') : (total > 1 ? String(index + 1).padStart(2, '0') : '');
    const safeFmt = sanitizeAsciiFilePart(opts.fmt || 'jpg', 'jpg').toLowerCase();
    return `PicBox_${clean}_${dims.w}x${dims.h}_${opts.dpi}dpi${pad ? `_${pad}` : ''}.${safeFmt}`;
  }

  function syncSaveActionUI() {
    const dev = getDev(), wkCnt = getWorkedIndices().length, btCnt = getBatchIndices().length;
    if ($('pvTabWorked')) { $('pvTabWorked').classList.toggle('active', state.pvTab === 'worked'); $('pvTabWorked').setAttribute('aria-selected', state.pvTab === 'worked' ? 'true' : 'false'); }
    if ($('pvTabBatch')) { $('pvTabBatch').classList.toggle('active', state.pvTab === 'batch'); $('pvTabBatch').setAttribute('aria-selected', state.pvTab === 'batch' ? 'true' : 'false'); }
    if ($('pvTabWorkedCnt')) $('pvTabWorkedCnt').textContent = wkCnt + '장';
    if ($('pvTabBatchCnt')) $('pvTabBatchCnt').textContent = btCnt + '장';

    const selIds = getTabSelectedIndices(), selCnt = selIds.length;
    if (state.iosBatchOffset >= selCnt) state.iosBatchOffset = 0;
    const disabled = state.isSaving || selCnt === 0 || state.dimBlocked || state.overCount;

    const showBatchOpt = (state.pvTab === 'batch' && !dev.isIOS && selCnt > 1);
    if ($('pvBatchOptBar')) $('pvBatchOptBar').classList.toggle('hidden', !showBatchOpt);
    if ($('btnBatchEach')) { $('btnBatchEach').classList.toggle('active', state.batchOutMode === 'each'); $('btnBatchEach').textContent = dev.isDesktop && window.showDirectoryPicker ? '폴더에 각각' : '1장씩 바로'; }
    if ($('btnBatchZip')) $('btnBatchZip').classList.toggle('active', state.batchOutMode === 'zip');
    if ($('pvBatchOptLbl')) { if (dev.isDesktop) $('pvBatchOptLbl').textContent = window.showDirectoryPicker ? 'PC 모두저장 방식 (폴더 자동추천)' : 'PC 모두저장 방식 (ZIP 추천)'; else $('pvBatchOptLbl').textContent = selCnt >= 6 ? '저장방식 (6장↑ ZIP 추천)' : '저장방식 (5장↓ 갤러리 바로 추천)'; }

    const isIosSplit = (dev.isIOS && selCnt > 10);
    if ($('pvIosBatchBar')) $('pvIosBatchBar').classList.toggle('hidden', !isIosSplit);
    if (isIosSplit) {
      const totalRounds = Math.ceil(selCnt / 10), curRound = Math.floor(state.iosBatchOffset / 10) + 1, endPos = Math.min(selCnt, state.iosBatchOffset + 10);
      if ($('pvIosStepPill')) $('pvIosStepPill').textContent = `${curRound}/${totalRounds} 회차`;
      if ($('pvIosBatchTxt')) $('pvIosBatchTxt').textContent = state.iosBatchOffset === 0 ? `ZIP 없이 10장씩 안전 사진첩 저장 (${state.iosBatchOffset + 1}~${endPos}번)` : `이전 10장 완료! 이어서 ${state.iosBatchOffset + 1}~${endPos}번 저장`;
    }

    const bMain = $('btnMainSave'), bKakao = $('btnKakaoShare'), bFile = $('btnFileZip');
    if (bMain) {
      bMain.disabled = disabled;
      if (selCnt === 0) bMain.textContent = state.pvTab === 'batch' ? '02 [모두적용] 후 저장 가능' : '03·04 작업 후 저장 가능';
      else if (dev.isIOS) { const endPos = Math.min(selCnt, state.iosBatchOffset + 10), chunk = endPos - state.iosBatchOffset; bMain.textContent = isIosSplit ? `📲 사진첩 바로저장 (${state.iosBatchOffset + 1}~${endPos}번 · ${chunk}장)` : `📲 사진첩 바로저장 (${selCnt}장)`; }
      else if (dev.isDesktop) { const useZip = (state.pvTab === 'batch' && selCnt > 1 && state.batchOutMode === 'zip') || (selCnt > 1 && !window.showDirectoryPicker); bMain.textContent = selCnt === 1 ? '💾 내 컴퓨터에 바로저장 (1장)' : (useZip ? `📦 파일 묶음 저장 (${selCnt}장)` : `📁 폴더 선택해 모두저장 (${selCnt}장)`); }
      else { const useZip = (state.pvTab === 'batch' && selCnt > 1 && state.batchOutMode === 'zip'); bMain.textContent = useZip ? `📦 ZIP/PDF 파일 저장 (${selCnt}장)` : `🖼️ 갤러리 바로저장 (${selCnt}장)`; }
    }
    if (bKakao) { bKakao.disabled = disabled; bKakao.textContent = selCnt > 10 && dev.isMobile ? '💬 카톡·공유 (10장씩)' : '💬 카톡 · 공유'; }
    if (bFile) { bFile.disabled = disabled; bFile.textContent = selCnt > 1 ? '📄 PDF 파일저장 (' + selCnt + '장)' : '📄 PDF 파일저장'; }
    ['btnDocxSave', 'btnHwpxSave', 'btnPptxSave'].forEach((id) => { if ($(id)) $(id).disabled = disabled; });
  }

  function openPvZoomModal(idx) {
    if (!isUnlocked() || idx < 0 || !state.photos[idx]) return;
    const ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts, state.pvTab === 'batch');
    const modal = $('pvZoomModal'), img = $('pvZoomImg'), title = $('pvZoomTitle'), meta = $('pvZoomMeta'); if (!modal || !img) return;
    img.src = ph.pvUrl || ph.safeUrl || ph.thumbUrl;
    const isSel = state.pvTab === 'batch' ? ph.batchSelected !== false : ph.selected !== false;
    if (title) title.textContent = `#${idx + 1}번 미리보기 [${getWorkBadgeText(ph) || '01규격'}] (${isSel ? '선택됨' : '해제됨'})`;
    const sz = ph.pvBytes > 0 ? (ph.pvBytes / 1024).toFixed(1) + ' KB' : formatFileBytes(ph.origBytes);
    if (meta) meta.textContent = `${makeFileName(idx, getTabPhotoIndices().length || 1, opts, state.pvTab === 'batch')} · ${ph.pvW || dims.w}×${ph.pvH || dims.h}px (원본 ${ph.origWidth}×${ph.origHeight}) · ${sz}`;
    modal.classList.remove('hidden'); modal.setAttribute('aria-hidden', 'false');
  }
  function closePvZoomModal() { const modal = $('pvZoomModal'); if (!modal) return; modal.classList.add('hidden'); modal.setAttribute('aria-hidden', 'true'); }

  function describePhotoEdits(ph) {
    if (!ph) return '미작업'; const tags = [];
    if (ph.edited03) tags.push(ph.cropData && ph.cropData.rotate ? '03크롭·회전' + Number(ph.cropData.rotate).toFixed(1) + '°' : '03사진맞추기');
    else tags.push(state.pvTab === 'batch' ? '01규격 자동맞춤' : '일상고화질');
    const ovs = Array.isArray(ph.overlays) ? ph.overlays : [];
    const shCnt = ovs.filter((x) => x.kind === 'shape').length, txCnt = ovs.filter((x) => x.kind === 'text').length;
    if (shCnt) tags.push('도형' + shCnt); if (txCnt) tags.push('문자' + txCnt);
    if (window.ProEffects && window.ProEffects.hasBorderActive(ph.frameBorder)) tags.push((window.ProEffects.BORDER_NAME_MAP && window.ProEffects.BORDER_NAME_MAP[ph.frameBorder.style]) || '테두리');
    if (window.ProFilters && window.ProFilters.hasActive(ph.filterCfg)) tags.push(window.ProFilters.summarize(ph.filterCfg));
    if (window.ProEffects && window.ProEffects.hasFxActive(ph.filterCfg)) tags.push(window.ProEffects.summarize(ph.filterCfg, null));
    return tags.join(' · ');
  }

  function renderPreviewMetaAndSmart(idx) {
    const dev = getDev(), tabIds = getTabPhotoIndices(), total = tabIds.length, selIds = getTabSelectedIndices();
    const viewIdx = (idx >= 0 && tabIds.includes(idx)) ? idx : (tabIds.includes(state.editIdx) ? state.editIdx : (total > 0 ? tabIds[0] : -1));
    state.pvViewIdx = viewIdx;
    if (viewIdx < 0 || !state.photos[viewIdx]) {
      ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => { if ($(k)) $(k).textContent = '-'; });
      if ($('metaTotalRow')) $('metaTotalRow').classList.add('hidden'); if ($('pvSmartFill')) $('pvSmartFill').classList.add('hidden');
      syncSaveActionUI(); updateCardSummaries(); return;
    }
    const ph = state.photos[viewIdx], opts = getPhotoOpts(ph), isBatch = state.pvTab === 'batch', dims = getEffectiveDims(ph, opts, isBatch);
    const outW = ph.pvW || dims.w, outH = ph.pvH || dims.h;
    const kbStr = ph.pvBytes > 0 ? (ph.pvBytes / 1024).toFixed(1) + ' KB' : (ph.lazy ? '스트리밍 대기' : '계산중…');
    const isCompactMobile = !!dev.isPhone;
    const origSuffix = (!isCompactMobile && ph.origWidth > 0 && (ph.origWidth !== outW || ph.origHeight !== outH)) ? ` (원본 ${ph.origWidth}×${ph.origHeight})` : '';
    if ($('metaDim')) $('metaDim').textContent = `${outW}×${outH} px${origSuffix}`;
    if ($('metaSpec')) {
      if (isCompactMobile) {
        const kbTag = opts.maxKb > 0 ? ` / ${formatKbLabel(opts.maxKb)}` : '';
        $('metaSpec').textContent = `${opts.fmt} / ${opts.dpi}dpi${kbTag}`;
      } else {
        const badgeTxt = getWorkBadgeText(ph) || '01규격';
        $('metaSpec').textContent = `${String(opts.fmt || 'jpg').toUpperCase()} / ${opts.dpi}dpi / ${formatKbLabel(opts.maxKb)} [${badgeTxt}]`;
      }
    }
    if ($('metaSize')) $('metaSize').textContent = (opts.fmt === 'jpg' || opts.fmt === 'png') ? kbStr : `약 ${kbStr} (${opts.fmt})`;
    if ($('metaName')) $('metaName').textContent = makeFileName(viewIdx, total, opts, isBatch);

    const isMulti = total > 1;
    if ($('metaTotalRow')) $('metaTotalRow').classList.toggle('hidden', !isMulti);
    if ($('pvSmartFill')) $('pvSmartFill').classList.toggle('hidden', !isMulti);
    if (isMulti) {
      let sumBytes = 0, estCnt = 0;
      selIds.forEach((si) => { const pItem = state.photos[si]; if (pItem && pItem.pvBytes > 0) sumBytes += pItem.pvBytes; else { sumBytes += Math.min(240000, ((pItem && pItem.origBytes) || 120000) * 0.25); estCnt++; } });
      const sumTxt = (estCnt > 0 ? '약 ' : '') + (sumBytes >= 1048576 ? (sumBytes / 1048576).toFixed(1) + ' MB' : (sumBytes / 1024).toFixed(0) + ' KB');
      if ($('metaTotal')) $('metaTotal').textContent = `${sumTxt} (${selIds.length}장)`;
      const pct = total > 0 ? Math.round((selIds.length / total) * 100) : 0;
      if ($('pvSmartSel')) $('pvSmartSel').textContent = `${selIds.length} / ${total}장 (${pct}%)`;
      if ($('pvSmartBar')) $('pvSmartBar').style.width = pct + '%';
      let outDesc = '사진 선택 필요';
      if (selIds.length > 0) {
        if (dev.isIOS) outDesc = selIds.length > 10 ? `iOS 사진첩 (10장씩 ${Math.ceil(selIds.length / 10)}회)` : `iOS 사진첩 (${selIds.length}장)`;
        else if (dev.isDesktop) outDesc = (state.batchOutMode === 'zip' || !window.showDirectoryPicker) ? `PC ZIP/PDF (${selIds.length}장)` : `PC 폴더 스트리밍 (${selIds.length}장)`;
        else outDesc = (isBatch && selIds.length > 1 && state.batchOutMode === 'zip') ? `ZIP/PDF (${selIds.length}장)` : `삼성 갤러리 바로저장 (${selIds.length}장)`;
      }
      if ($('pvSmartOut')) $('pvSmartOut').textContent = outDesc;
      if ($('pvSmartEdit')) $('pvSmartEdit').textContent = `#${viewIdx + 1}번: ${describePhotoEdits(ph)}`;
    }
    syncSaveActionUI(); updateCardSummaries();
  }

  function renderPreviewGrid() {
    const tabIds = getTabPhotoIndices(), total = tabIds.length;
    const head = $('pvSelHead'), wrap = $('pvThumbWrap'), grid = $('pvThumbGrid'), singleImg = $('previewImg'), none = $('previewNone');
    if (!wrap || !grid) return;
    if (total === 0) {
      if (head) head.classList.add('hidden'); wrap.classList.remove('is-multi'); grid.classList.add('hidden'); grid.textContent = '';
      if (singleImg) { singleImg.classList.add('hidden'); singleImg.removeAttribute('src'); }
      if (none) { none.textContent = state.pvTab === 'batch' ? '02번에서 [모두적용]을\n눌러주세요' : '03·04 작업 후\n표시됩니다'; none.classList.remove('hidden'); }
      syncSaveActionUI(); return;
    }
    if (total === 1) {
      const idx = tabIds[0], ph = state.photos[idx]; if (state.pvTab === 'batch') ph.batchSelected = true; else ph.selected = true; state.pvViewIdx = idx;
      if (head) head.classList.add('hidden'); wrap.classList.remove('is-multi'); grid.classList.add('hidden'); grid.textContent = '';
      if (none) none.classList.add('hidden'); if (singleImg) { singleImg.src = ph.pvUrl || ph.safeUrl || ph.thumbUrl; singleImg.classList.remove('hidden'); }
      syncSaveActionUI(); return;
    }
    const selIds = getTabSelectedIndices();
    if (head) head.classList.remove('hidden'); if ($('pvSelCount')) $('pvSelCount').textContent = `${selIds.length}/${total} 선택`;
    if ($('btnPvToggleAll')) $('btnPvToggleAll').textContent = selIds.length === total ? '전체해제' : '전체선택';
    wrap.classList.add('is-multi'); if (singleImg) singleImg.classList.add('hidden'); if (none) none.classList.add('hidden');
    grid.classList.remove('hidden'); grid.textContent = '';
    if (!tabIds.includes(state.pvViewIdx)) state.pvViewIdx = tabIds.includes(state.editIdx) ? state.editIdx : tabIds[0];
    const maxRender = Math.min(tabIds.length, 120);
    for (let k = 0; k < maxRender; k++) {
      const origIdx = tabIds[k], ph = state.photos[origIdx], isSel = state.pvTab === 'batch' ? ph.batchSelected !== false : ph.selected !== false;
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'pv-th-item' + (isSel ? ' selected' : '') + (origIdx === state.pvViewIdx ? ' viewing' : ''); btn.dataset.idx = String(origIdx);
      const im = document.createElement('img'); im.src = ph.pvUrl || ph.thumbUrl || ph.safeUrl || ''; im.alt = (origIdx + 1) + '번'; im.draggable = false;
      const nm = document.createElement('span'); nm.className = 'pv-th-num'; nm.textContent = String(origIdx + 1);
      const ck = document.createElement('span'); ck.className = 'pv-th-chk'; ck.textContent = '✓';
      const wk = document.createElement('span'); wk.className = 'pv-th-work' + (isPhotoWorked(ph) ? '' : ' spec'); wk.textContent = getWorkBadgeText(ph) || '01규격';
      btn.append(im, nm, ck, wk); grid.appendChild(btn);
    }
    syncSaveActionUI();
  }

  async function renderOnePhotoCanvas(idx, forceBatchSpec, forFinalSave, hybridOut) {
    const ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts, forceBatchSpec), isPng = opts.fmt === 'png';
    if (isDimOverLimit(dims.w, dims.h, !!dims.isOrigPreset)) throw new Error('ULTRA_RES_BLOCKED');
    const preferOrig = !!(forFinalSave && dims.isOrigPreset && ph.rawFile);
    let c = null;
    if (ph.edited03) {
      if (!preferOrig && idx === state.editIdx03 && window.CropSnapEngine && window.CropSnapEngine.getInstance()) c = window.CropSnapEngine.renderCanvas(dims.w, dims.h, !isPng);
      if (!c) c = await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, !isPng, dims.autoMode, preferOrig);
    } else if (forceBatchSpec || state.pvTab === 'batch') {
      c = dims.isOrigPreset ? await renderOriginalCanvas(ph, dims.w, dims.h, !isPng, preferOrig) : await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, !isPng, dims.autoMode, preferOrig);
    } else {
      c = await renderOriginalCanvas(ph, dims.w, dims.h, !isPng, preferOrig);
    }
    if (hybridOut && c && window.OverlayEditor && window.OverlayEditor.extractHybridPage) {
      return window.OverlayEditor.extractHybridPage(c, ph.overlays, ph.frameBorder, ph.filterCfg, false);
    }
    if (c && ph.edited04 && window.OverlayEditor) window.OverlayEditor.compositeToCanvas(c, ph.overlays, ph.frameBorder, ph.filterCfg, isPng);
    return c;
  }

  async function ensureAllPreviews() {
    const myBatch = ++pvBatchSeq, tabIds = getTabPhotoIndices();
    if (!tabIds.length) { renderPreviewGrid(); renderPreviewMetaAndSmart(-1); return; }
    if (state.editIdx >= 0 && tabIds.includes(state.editIdx)) await updateLivePreview(false);
    if (myBatch !== pvBatchSeq) return;
    const maxPreRender = tabIds.length > 30 ? Math.min(2, tabIds.length) : tabIds.length;
    for (let k = 0; k < maxPreRender; k++) {
      if (myBatch !== pvBatchSeq) return;
      const i = tabIds[k]; if (i === state.editIdx && state.photos[i] && state.photos[i].pvBytes > 0) continue;
      const ph = state.photos[i]; if (!ph || (ph.pvUrl && ph.pvBytes > 0)) continue;
      try {
        const opts = getPhotoOpts(ph), isBatch = state.pvTab === 'batch', dims = getEffectiveDims(ph, opts, isBatch), isPng = opts.fmt === 'png';
        if (isDimOverLimit(dims.w, dims.h, !!dims.isOrigPreset)) continue;
        await nextTick();
        const c = await renderOnePhotoCanvas(i, isBatch); if (!c || myBatch !== pvBatchSeq) { if (c) { c.width = 0; c.height = 0; } continue; }
        const outW = c.width || dims.w, outH = c.height || dims.h, blob = await window.ImageConverter.toRasterBlob(c, isPng ? 'png' : 'jpg', opts.dpi, opts.maxKb);
        c.width = 0; c.height = 0;
        if (myBatch !== pvBatchSeq || !state.photos[i] || state.photos[i] !== ph) continue;
        if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} }
        ph.pvUrl = URL.createObjectURL(blob); ph.pvBytes = blob.size; ph.pvW = outW; ph.pvH = outH;
        if (tabIds.length === 1 && $('previewImg')) $('previewImg').src = ph.pvUrl;
        else { const imgNode = $('pvThumbGrid') ? $('pvThumbGrid').querySelector(`.pv-th-item[data-idx="${i}"] img`) : null; if (imgNode) imgNode.src = ph.pvUrl; }
        renderPreviewMetaAndSmart(state.pvViewIdx);
      } catch (_) {}
    }
    if (myBatch === pvBatchSeq && $('statusText') && !state.dimBlocked && !state.overCount) $('statusText').textContent = (state.pvTab === 'batch' ? '모두저장 ' : '꾸밈저장 ') + `${tabIds.length}장 준비`;
  }

  async function updateLivePreview(skipOvBase) {
    const mySeq = ++previewSeq, ph = getEditPhoto();
    if (!ph) { renderPreviewGrid(); renderPreviewMetaAndSmart(-1); if ($('statusText') && !state.dimBlocked && !state.overCount) $('statusText').textContent = state.photos.length ? '02 선택·모두적용 대기' : '대기'; return; }
    if (state.dimBlocked) { if ($('statusText')) $('statusText').textContent = '초고해상도 차단'; return; }
    const opts = getPhotoOpts(ph), isBatch = state.pvTab === 'batch', dims = getEffectiveDims(ph, opts, isBatch), isPng = opts.fmt === 'png';
    if (window.OverlayEditor && window.OverlayEditor.setOutputMeta) window.OverlayEditor.setOutputMeta({ mmW: dims.mmW || 0, mmH: dims.mmH || 0, targetW: dims.w || 0, targetH: dims.h || 0, dpi: opts.dpi || 300 });
    if (isDimOverLimit(dims.w, dims.h, !!dims.isOrigPreset)) return;
    let canvas = null;
    try {
      const keepAlpha04 = isPng || !!ph.isTransparentSheet;
      if (ph.edited03 && state.editIdx === state.editIdx03 && window.CropSnapEngine && window.CropSnapEngine.getInstance()) canvas = window.CropSnapEngine.renderCanvas(dims.w, dims.h, !keepAlpha04);
      if (!canvas) canvas = (ph.edited03 || isBatch) ? await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, !keepAlpha04, dims.autoMode) : await renderOriginalCanvas(ph, dims.w, dims.h, !keepAlpha04);
      if (!canvas || mySeq !== previewSeq) return;
      if (!skipOvBase && window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(canvas); syncEditorEmptyMessages(); if (window.ProStudio && window.ProStudio.onBaseCanvasReady) window.ProStudio.onBaseCanvasReady(); }
      if (ph.edited04 && window.OverlayEditor) window.OverlayEditor.compositeToCanvas(canvas, ph.overlays, ph.frameBorder, ph.filterCfg, isPng);
      if (isPhotoWorked(ph) || ph.batchReady) {
        if (keepAlpha04 && !isPng) { const jctx = canvas.getContext('2d'); jctx.save(); jctx.globalCompositeOperation = 'destination-over'; jctx.fillStyle = '#ffffff'; jctx.fillRect(0, 0, canvas.width, canvas.height); jctx.restore(); }
        const blob = await window.ImageConverter.toRasterBlob(canvas, isPng ? 'png' : 'jpg', opts.dpi, opts.maxKb);
        if (mySeq !== previewSeq) return;
        if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} }
        ph.pvUrl = URL.createObjectURL(blob); ph.pvBytes = blob.size; ph.pvW = canvas.width || dims.w; ph.pvH = canvas.height || dims.h;
      }
      if (mySeq !== previewSeq) return;
      autoSelectBestPvTab();
      const tabIds = getTabPhotoIndices();
      if (tabIds.length > 0 && (!tabIds.includes(state.pvViewIdx) || tabIds.length === 1)) state.pvViewIdx = tabIds.includes(state.editIdx) ? state.editIdx : tabIds[0];
      renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx);
    } catch (_) { if (mySeq === previewSeq && $('statusText')) $('statusText').textContent = '미리보기 대기'; }
    finally { if (canvas) { canvas.width = 0; canvas.height = 0; } }
  }

  function showProgress(onShow, cur, total, label) {
    const wrap = $('pvProgWrap'); if (!wrap) return; wrap.classList.toggle('hidden', !onShow); if (!onShow) return;
    const pct = total > 0 ? Math.min(100, Math.round((cur / total) * 100)) : 0;
    if ($('pvProgBar')) $('pvProgBar').style.width = pct + '%'; if ($('pvProgTxt')) $('pvProgTxt').textContent = label || `처리 중 ${cur} / ${total}장 (${pct}%)`;
  }

  async function ensureSelectedFonts(indices) {
    if (!window.ProStudio || !window.ProStudio.ensureFontsReady) return;
    const allOv = [];
    indices.forEach((si) => {
      const ph = state.photos[si]; if (!ph) return;
      if (Array.isArray(ph.overlays)) allOv.push(...ph.overlays);
      if (ph.frameBorder && ph.frameBorder.style === 'polaroid' && ph.frameBorder.polFont) allOv.push({ fontFamily: ph.frameBorder.polFont });
    });
    if (allOv.length) await window.ProStudio.ensureFontsReady(allOv);
  }

  async function encodeOneFile(origIdx, total, forceImage, forceBatchSpec) {
    const ph = state.photos[origIdx], opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts, forceBatchSpec);
    const c = await renderOnePhotoCanvas(origIdx, forceBatchSpec, true); if (!c) return null;
    try {
      const targetFmt = forceImage ? ((opts.fmt === 'png' || opts.fmt === 'gif') ? opts.fmt : 'jpg') : opts.fmt;
      let blob = null;
      if (targetFmt === 'pdf') blob = await window.ImageConverter.toPdfBlob([c], { dpi: opts.dpi, pdfMode: opts.pdfMode, mmW: dims.mmW, mmH: dims.mmH });
      else if (targetFmt === 'gif') blob = window.ImageConverter.toGifBlob([c], 0);
      else blob = await window.ImageConverter.toRasterBlob(c, targetFmt, opts.dpi, opts.maxKb, (dims.isOrigPreset && !opts.maxKb) ? 0.97 : 0.92);
      const name = makeFileName(origIdx, total, Object.assign({}, opts, { fmt: targetFmt }), forceBatchSpec);
      return { name, blob };
    } finally { c.width = 0; c.height = 0; }
  }

  function triggerDownload(blob, filename) { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
  async function saveViaPickerOrDownload(blob, filename) {
    if (window.showSaveFilePicker && getDev().isDesktop) {
      try { const h = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: '변환 파일', accept: { [blob.type || 'application/octet-stream']: ['.' + filename.split('.').pop()] } }] }); const w = await h.createWritable(); await w.write(blob); await w.close(); toast('선택 폴더에 저장 완료'); return true; }
      catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    triggerDownload(blob, filename); toast('저장 완료: ' + filename); return true;
  }
  async function runOsSharePureFiles(files) {
    const sf = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
    if (navigator.canShare && navigator.canShare({ files: sf })) { try { await navigator.share({ files: sf }); return 'ok'; } catch (e) { if (e && e.name === 'AbortError') return 'abort'; } }
    return 'unsupported';
  }
  async function deliverPackFile(blob, filename) {
    if (getDev().isMobile) {
      showProgress(false); const res = await runOsSharePureFiles([{ name: filename, blob }]);
      if (res === 'ok') { toast('공유·파일저장 창에서 저장 완료'); return true; } if (res === 'abort') return false;
      triggerDownload(blob, filename); toast('다운로드 폴더에 저장 완료: ' + filename); return true;
    }
    return await saveViaPickerOrDownload(blob, filename);
  }

  async function savePackFiles(selIndices, forceBatchSpec) {
    const total = selIndices.length;
    const metas = selIndices.map((idx) => { const ph = state.photos[idx], opts = getPhotoOpts(ph); return { idx, ph, opts, dims: getEffectiveDims(ph, opts, forceBatchSpec) }; });
    const allPdfSame = metas.length > 0 && metas.every((x) => x.opts.fmt === 'pdf' && x.opts.pdfMode === metas[0].opts.pdfMode && x.opts.dpi === metas[0].opts.dpi);
    const allGifAnimSame = metas.length > 1 && metas.every((x) => x.opts.fmt === 'gif' && x.opts.gifMode !== 'single' && x.opts.gifMode === metas[0].opts.gifMode);
    if (total === 1) { showProgress(true, 1, 1, '단일 파일 생성 중…'); const f = await encodeOneFile(selIndices[0], 1, false, forceBatchSpec); if (f) await deliverPackFile(f.blob, f.name); return true; }
    if (allPdfSame && window.ImageConverter.toPdfBlobSequential) {
      const f0 = metas[0];
      const blob = await window.ImageConverter.toPdfBlobSequential(total, async (i) => { if (state.saveAborted) return null; showProgress(true, i + 1, total, `통합 PDF 생성 (${i + 1}/${total})…`); await nextTick(); return await renderOnePhotoCanvas(metas[i].idx, forceBatchSpec, true); }, { dpi: f0.opts.dpi, pdfMode: f0.opts.pdfMode, mmW: f0.dims.mmW, mmH: f0.dims.mmH });
      if (blob && !state.saveAborted) await deliverPackFile(blob, makeFileName(f0.idx, 1, f0.opts, forceBatchSpec));
      return !state.saveAborted;
    }
    if (allGifAnimSame) {
      const frames = []; let bw = 0, bh = 0;
      for (let i = 0; i < total; i++) {
        if (state.saveAborted) return false; showProgress(true, i + 1, total, `GIF 프레임 (${i + 1}/${total})…`); await nextTick();
        const c = await renderOnePhotoCanvas(metas[i].idx, forceBatchSpec, true); if (!c) continue;
        if (!bw) { bw = c.width; bh = c.height; }
        let src = c; if (c.width !== bw || c.height !== bh) { const nc = document.createElement('canvas'); nc.width = bw; nc.height = bh; nc.getContext('2d').drawImage(c, 0, 0, bw, bh); c.width = 0; c.height = 0; src = nc; }
        frames.push(src.getContext('2d').getImageData(0, 0, bw, bh)); src.width = 0; src.height = 0;
      }
      if (frames.length) { showProgress(true, total, total, 'GIF 움짤 인코딩 중…'); await nextTick(); const blob = window.ImageConverter.toGifBlobFromFrames(frames, bw, bh, metas[0].opts.gifMode === 'anim500' ? 500 : 1000); await deliverPackFile(blob, makeFileName(metas[0].idx, 1, metas[0].opts, forceBatchSpec)); }
      return true;
    }
    const CHUNK = 100, parts = Math.ceil(total / CHUNK);
    for (let pt = 0; pt < parts; pt++) {
      if (state.saveAborted) return false;
      const start = pt * CHUNK, end = Math.min(total, start + CHUNK), bucket = [];
      for (let i = start; i < end; i++) { if (state.saveAborted) return false; showProgress(true, i + 1, total, `파일 변환 중 (${i + 1}/${total}장)…`); await nextTick(); const f = await encodeOneFile(selIndices[i], total, false, forceBatchSpec); if (f) bucket.push(f); }
      if (bucket.length) { showProgress(true, end, total, parts > 1 ? `ZIP 압축 (${pt + 1}/${parts})…` : `ZIP 압축 (${bucket.length}장)…`); await nextTick(); const zip = await window.ImageConverter.toZipBlob(bucket); await deliverPackFile(zip, parts > 1 ? `PicBox_${start + 1}-${end}_${getAsciiDateTag()}.zip` : `PicBox_${bucket.length}pcs_${getAsciiDateTag()}.zip`); if (parts > 1) await new Promise((r) => setTimeout(r, 350)); }
    }
    return true;
  }

  async function saveStreamToDirectory(selIndices, forceBatchSpec) {
    let dh = null; try { dh = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { if (e && e.name === 'AbortError') return 'abort'; return 'unsupported'; }
    const total = selIndices.length; let saved = 0;
    for (let i = 0; i < total; i++) { if (state.saveAborted) break; showProgress(true, i + 1, total, `폴더 자동저장 중 (${i + 1}/${total}장)…`); await nextTick(); const f = await encodeOneFile(selIndices[i], total, false, forceBatchSpec); if (!f) continue; const fh = await dh.getFileHandle(f.name, { create: true }); const wr = await fh.createWritable(); await wr.write(f.blob); await wr.close(); saved++; }
    toast(state.saveAborted ? `사용자 중단 · ${saved}장까지 저장 완료` : `선택 폴더에 ${saved}장 스트리밍 저장 완료!`);
    return 'ok';
  }

  async function executeSaveAction(actionType) {
    if (!isUnlocked() || state.isSaving) return;
    blurActiveBeforeSave(); saveCurrentCropData();
    const selIndices = getTabSelectedIndices();
    if (!selIndices.length) { toast(state.pvTab === 'batch' ? '02번에서 [모두적용]을 눌러주세요' : '저장할 사진을 1장 이상 선택해 주세요'); return; }
    if (state.dimBlocked) { toast('기기 해상도 상한 초과 상태입니다'); return; }
    if (state.overCount) { toast(`한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 후 저장하세요`); return; }

    const dev = getDev(), forceBatch = (state.pvTab === 'batch'), markStat = () => { if (window.AppGate && window.AppGate.trackEvent) window.AppGate.trackEvent('save'); };
    state.isSaving = true; state.saveAborted = false; syncSaveActionUI();
    try {
      await ensureSelectedFonts(selIndices);
      if (actionType === 'file') {
        const f0Opts = getPhotoOpts(state.photos[selIndices[0]]);
        const pdfBlob = await window.ImageConverter.toSmartPhotoPdfSequential(selIndices.length, async (i) => {
          if (state.saveAborted) return null;
          showProgress(true, i + 1, selIndices.length, `무왜곡 PDF 생성 중 (${i + 1}/${selIndices.length}장)…`);
          await nextTick();
          return await renderOnePhotoCanvas(selIndices[i], forceBatch, true);
        }, { dpi: f0Opts.dpi });
        if (pdfBlob && !state.saveAborted) {
          const pdfName = selIndices.length === 1 ? makeFileName(selIndices[0], 1, Object.assign({}, f0Opts, { fmt: 'pdf' }), forceBatch) : `PicBox_doc_${selIndices.length}p_${getAsciiDateTag()}.pdf`;
          await deliverPackFile(pdfBlob, pdfName);
          if ($('statusText')) $('statusText').textContent = `PDF 저장 완료 (${selIndices.length}장)`;
          markStat();
        }
      } else if (actionType === 'docx' || actionType === 'hwpx' || actionType === 'pptx') {
        const f0Opts = getPhotoOpts(state.photos[selIndices[0]]);
        const labelMap = { docx: '워드(.docx)', hwpx: '한글(.hwpx)', pptx: 'PPT(.pptx)' };
        const tipMap = { docx: '워드(.docx) 개별 개체 분리 저장 완료 · Word/한글 편집 가능', hwpx: '한글(.hwpx) 개별 개체 분리 저장 완료 · 한컴 2018+/한컴독스 편집 가능', pptx: 'PPT(.pptx) 개별 개체 분리 저장 완료 · 1장=1슬라이드 편집 가능' };
        if (window.PicBoxExportAdapter && window.PicBoxExportModel) {
          const pagesData = [];
          for (let i = 0; i < selIndices.length; i++) {
            if (state.saveAborted) break;
            showProgress(true, i + 1, selIndices.length, `${labelMap[actionType]} 개별 개체 추출 (${i + 1}/${selIndices.length}장)…`);
            await nextTick();
            const idx = selIndices[i], ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts, forceBatch);
            if (isDimOverLimit(dims.w, dims.h, !!dims.isOrigPreset)) throw new Error('ULTRA_RES_BLOCKED');
            const preferOrig = !!(dims.isOrigPreset && ph.rawFile);
            let baseC = null;
            if (ph.edited03) {
              if (!preferOrig && idx === state.editIdx03 && window.CropSnapEngine && window.CropSnapEngine.getInstance()) baseC = window.CropSnapEngine.renderCanvas(dims.w, dims.h, true);
              if (!baseC) baseC = await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, true, dims.autoMode, preferOrig);
            } else if (forceBatch || state.pvTab === 'batch') {
              baseC = dims.isOrigPreset ? await renderOriginalCanvas(ph, dims.w, dims.h, true, preferOrig) : await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, true, dims.autoMode, preferOrig);
            } else {
              baseC = await renderOriginalCanvas(ph, dims.w, dims.h, true, preferOrig);
            }
            if (!baseC) continue;
            try {
              const pgObj = await window.PicBoxExportAdapter.extractPicBoxPage({
                baseCanvas: baseC,
                overlays: ph.edited04 ? ph.overlays : [],
                frameBorder: ph.edited04 ? ph.frameBorder : null,
                filterCfg: ph.edited04 ? ph.filterCfg : null,
                drawMergeMode: 'cluster'
              });
              if (pgObj) pagesData.push(pgObj);
            } finally {
              baseC.width = 0; baseC.height = 0;
            }
          }
          if (pagesData.length && !state.saveAborted) {
            const expRes = await window.PicBoxExportAdapter.exportDocument({
              format: actionType,
              pagesData,
              title: actionType === 'pptx' ? 'PicBox Presentation' : 'PicBox Document',
              onBeforeSave: async (summary) => {
                showProgress(false);
                if (window.AppModal && typeof window.AppModal.confirm === 'function') {
                  return await window.AppModal.confirm(
                    `${labelMap[actionType]} 내보내기 요약`,
                    summary.summaryText + '\n개별 텍스트·도형·투명 PNG로 분리 저장할까요?',
                    { okText: '저장하기', cancelText: '취소' }
                  );
                }
                return true;
              }
            });
            if (expRes && expRes.blob && !state.saveAborted) {
              const prefix = actionType === 'pptx' ? 'ppt' : 'doc';
              const outName = selIndices.length === 1 ? makeFileName(selIndices[0], 1, Object.assign({}, f0Opts, { fmt: actionType }), forceBatch) : `PicBox_${prefix}_${selIndices.length}p_${getAsciiDateTag()}.${actionType}`;
              await deliverPackFile(expRes.blob, outName);
              toast(tipMap[actionType]);
              if ($('statusText')) $('statusText').textContent = `${labelMap[actionType]} 저장 완료 (${selIndices.length}장)`;
              markStat();
            }
          }
        }
      } else if (actionType === 'kakao') {
        const shareIds = (dev.isMobile && selIndices.length > 10) ? selIndices.slice(0, 10) : selIndices;
        if (dev.isMobile && selIndices.length > 10) toast('모바일 카톡 공유는 1회 최대 10장까지 안전 전송됩니다');
        const files = [];
        for (let i = 0; i < shareIds.length; i++) { if (state.saveAborted) break; showProgress(true, i + 1, shareIds.length, `공유용 사진 준비 (${i + 1}/${shareIds.length})…`); await nextTick(); const f = await encodeOneFile(shareIds[i], shareIds.length, true, forceBatch); if (f) files.push(f); }
        if (files.length && !state.saveAborted) { showProgress(false); const res = await runOsSharePureFiles(files); if (res === 'ok') { if ($('statusText')) $('statusText').textContent = `카톡·공유 전송 완료 (${files.length}장)`; markStat(); } else if (res === 'unsupported') { toast('PC에서는 저장된 이미지를 카톡 대화창으로 드래그해 전송하세요'); await savePackFiles(shareIds, forceBatch); if ($('statusText')) $('statusText').textContent = '공유용 파일 저장 완료'; markStat(); } }
      } else if (actionType === 'main') {
        if (dev.isIOS) {
          const start = state.iosBatchOffset >= selIndices.length ? 0 : state.iosBatchOffset, end = Math.min(selIndices.length, start + 10), chunkIds = selIndices.slice(start, end), files = [];
          for (let i = 0; i < chunkIds.length; i++) { if (state.saveAborted) break; showProgress(true, i + 1, chunkIds.length, `사진첩 저장 준비 (${start + i + 1}/${selIndices.length})…`); await nextTick(); const f = await encodeOneFile(chunkIds[i], selIndices.length, true, forceBatch); if (f) files.push(f); }
          if (files.length && !state.saveAborted) {
            showProgress(false); const res = await runOsSharePureFiles(files);
            if (res === 'ok') { markStat(); if (end < selIndices.length) { state.iosBatchOffset = end; toast(`${start + 1}~${end}번 저장 완료! 버튼을 한 번 더 눌러 나머지 ${selIndices.length - end}장 저장`); if ($('statusText')) $('statusText').textContent = `사진첩 ${end}/${selIndices.length}장 완료`; } else { state.iosBatchOffset = 0; toast(`사진첩 ${selIndices.length}장 저장 완료!`); if ($('statusText')) $('statusText').textContent = `사진첩 ${selIndices.length}장 완료`; } }
            else if (res === 'unsupported') { for (let i = 0; i < files.length; i++) { triggerDownload(files[i].blob, files[i].name); await new Promise((r) => setTimeout(r, 260)); } state.iosBatchOffset = 0; markStat(); }
          }
        } else if (dev.isDesktop) {
          const useZip = (forceBatch && selIndices.length > 1 && state.batchOutMode === 'zip') || (selIndices.length > 1 && !window.showDirectoryPicker);
          if (selIndices.length === 1 || useZip) { const ok = await savePackFiles(selIndices, forceBatch); if (ok) { if ($('statusText')) $('statusText').textContent = `PC 저장 완료 (${selIndices.length}장)`; markStat(); } }
          else { const st = await saveStreamToDirectory(selIndices, forceBatch); if (st === 'ok') { if ($('statusText')) $('statusText').textContent = `폴더 저장 완료 (${selIndices.length}장)`; markStat(); } else if (st === 'unsupported') { await savePackFiles(selIndices, forceBatch); markStat(); } }
        } else {
          const useZip = (forceBatch && selIndices.length > 1 && state.batchOutMode === 'zip');
          if (useZip) { const ok = await savePackFiles(selIndices, forceBatch); if (ok) { if ($('statusText')) $('statusText').textContent = `ZIP 저장 완료 (${selIndices.length}장)`; markStat(); } }
          else {
            let saved = 0;
            for (let i = 0; i < selIndices.length; i++) { if (state.saveAborted) break; showProgress(true, i + 1, selIndices.length, `갤러리 바로저장 (${i + 1}/${selIndices.length}장)…`); await nextTick(); const f = await encodeOneFile(selIndices[i], selIndices.length, true, forceBatch); if (!f) continue; triggerDownload(f.blob, f.name); saved++; if (selIndices.length > 1) await new Promise((r) => setTimeout(r, 280)); }
            if (saved > 0) { toast(`갤러리(다운로드)에 ${saved}장 바로 저장 완료!`); if ($('statusText')) $('statusText').textContent = `갤러리 저장 완료 (${saved}장)`; markStat(); }
          }
        }
      }
    } catch (err) { toast(err && err.message === 'ULTRA_RES_BLOCKED' ? '초고해상도 차단으로 저장 취소' : '저장·공유 중 오류 발생'); }
    finally { state.isSaving = false; state.saveAborted = false; showProgress(false); enforceMobileLimits(true); }
  }

  function getAutoNumTargets() {
    const appIds = getAppliedIndices();
    if (appIds.length > 0) return appIds;
    const chkIds = getCheckedIndices();
    if (chkIds.length > 0) return chkIds;
    return state.photos.map((_, idx) => idx);
  }

  function applyAutoNumAcrossPhotos(patternStr) {
    if (!window.OverlayEditor || !window.ProStudio) return;
    saveCurrentCropData();
    const targets = getAutoNumTargets();
    if (!targets.length) { toast('번호를 넣을 사진이 없습니다'); return; }
    let tpl = window.OverlayEditor.getAutoNumItem();
    if (!tpl) {
      const firstStr = window.ProStudio.formatPatternAt(patternStr, 0);
      tpl = window.OverlayEditor.upsertAutoNum(firstStr, {
        fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: state.ovStyle.bold,
        bgStyle: state.ovStyle.bgStyle || 'pill', bgColor: state.ovStyle.bgColor || '', bgOpacity: state.ovStyle.bgOpacity != null ? state.ovStyle.bgOpacity : 85,
        shadow: state.ovStyle.shadow, opacity: state.ovStyle.opacity, lineHeight: state.ovStyle.lineHeight || 1.3
      });
    }
    if (!tpl) return;

    for (let k = 0; k < targets.length; k++) {
      const idx = targets[k], ph = state.photos[idx]; if (!ph) continue;
      const numStr = window.ProStudio.formatPatternAt(patternStr, k);
      const ovs = Array.isArray(ph.overlays) ? ph.overlays.filter((x) => !x.isAutoNum) : [];
      const item = Object.assign({}, tpl, {
        id: 'ov_num_' + Date.now() + '_' + k,
        text: numStr,
        runs: [{ text: numStr, fontFamily: tpl.fontFamily || state.ovStyle.fontFamily, color: tpl.color || state.ovStyle.color, bold: !!tpl.bold, sizeRatio: tpl.fontRatio || 0.12 }],
        isAutoNum: true
      });
      ovs.push(item);
      ph.overlays = ovs;
      ph.applied = true; ph.edited04 = true; ph.selected = true; ph.pvBytes = 0;
      if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} ph.pvUrl = ''; }
    }

    const curPh = getEditPhoto();
    if (curPh) window.OverlayEditor.loadState(curPh.overlays, curPh.frameBorder, curPh.filterCfg);
    state.pvTab = 'worked';
    renderEditorNavBars(); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx);
    clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(true), 80);
    const firstStr = window.ProStudio.formatPatternAt(patternStr, 0);
    const lastStr = window.ProStudio.formatPatternAt(patternStr, targets.length - 1);
    toast(`${targets.length}장에 연번(${firstStr} ~ ${lastStr}) 자동적용 완료 · 05에서 저장하세요!`);
  }

  function clearAutoNumAcrossPhotos() {
    if (!window.OverlayEditor) return;
    saveCurrentCropData();
    let removed = 0;
    state.photos.forEach((ph) => {
      if (!ph || !Array.isArray(ph.overlays)) return;
      const before = ph.overlays.length;
      ph.overlays = ph.overlays.filter((x) => !x.isAutoNum);
      if (ph.overlays.length !== before) {
        removed++; ph.edited04 = computeEdited04(ph); syncWorkedSelection(ph); ph.pvBytes = 0;
        if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} ph.pvUrl = ''; }
      }
    });
    const curPh = getEditPhoto();
    if (curPh) window.OverlayEditor.loadState(curPh.overlays, curPh.frameBorder, curPh.filterCfg);
    renderEditorNavBars(); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx);
    clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(true), 80);
    toast(removed > 0 ? `${removed}장의 자동 번호를 모두 삭제했습니다` : '삭제할 자동 번호가 없습니다');
  }

  window.addEventListener('app:logout', () => {
    disposeStage04Stacks(); closeAllAccordions(); closeFontModal(); closePvZoomModal(); clearTimeout(previewTimer);
    previewSeq++; pvBatchSeq++; editorLoadSeq++;
    state.photos.forEach(revokePhotoUrls); state.photos = [];
    state.activeIdx = -1; state.editIdx = -1; state.editIdx03 = -1; state.pvViewIdx = -1; exitWordEditMode(true);
    state.pvTab = 'worked'; state.iosBatchOffset = 0; state.slotShowLimit = 100;
    if ($('fileInput')) $('fileInput').value = ''; if ($('ovRichEditor')) $('ovRichEditor').textContent = '';
    enforceMobileLimits(true); loadToEditors(-1);
  });

  document.addEventListener('click', (e) => {
    const accHead = e.target && e.target.closest ? e.target.closest('.acc-head[data-acc]') : null; if (accHead) { e.preventDefault(); toggleAccordion(accHead.dataset.acc); return; }
    const trig = e.target && e.target.closest ? e.target.closest('.dd-trigger[data-dd]') : null; if (trig) { e.preventDefault(); toggleDropdown(trig.dataset.dd); return; }
    if (openDd && !(e.target && e.target.closest && e.target.closest('.dd-wrap, .dd-opt-grid, .dd-opt-panel'))) closeAllDropdowns();
  });
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('acc-head')) { e.preventDefault(); toggleAccordion(e.target.dataset.acc); } });

  document.addEventListener('DOMContentLoaded', () => {
    try {
      if ($('modeBar')) $('modeBar').querySelectorAll('.mode-chip').forEach((b) => { const onC = b.dataset.mode === state.mode; b.classList.toggle('active', onC); b.setAttribute('aria-selected', onC ? 'true' : 'false'); });
      if (window.CropSnapEngine) {
        window.CropSnapEngine.setGuideMode('grid');
        if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode('portrait');
        const snapOn = !!window.CropSnapEngine.getSnap();
        if ($('btnSnapToggle')) { $('btnSnapToggle').classList.toggle('on', snapOn); $('btnSnapToggle').textContent = snapOn ? '자석ON' : '자석OFF'; }
      }
      if ($('btnGuideToggle')) $('btnGuideToggle').textContent = '3분할';
      syncInputsFromPreset(true); enforceMobileLimits(true); renderPresets(); renderCropFrameBar(); renderSlots();
      syncAdjUI(); syncWordBarUI(); syncOvBgBtnUI(state.ovStyle.bgStyle); syncOvShadowBtnUI(state.ovStyle.shadow); syncTextColorTargetUI();
      syncEditorEmptyMessages(); renderEditorNavBars(); renderPreviewGrid(); renderPreviewMetaAndSmart(-1); updateCardSummaries(); initLogosDisplay();
      window.addEventListener('storage', (ev) => { if (ev.key === 'picbox_logos_cache') initLogosDisplay(); });
      if (window.CropSnapEngine && window.CropSnapEngine.setOnFrameSelect) window.CropSnapEngine.setOnFrameSelect((id) => switchPresetInPlace(id));
      if (window.OverlayEditor && $('ovStage')) {
        window.OverlayEditor.init($('ovStage'), {
          onChange(list, border, filter, emitPreview) {
            const ph = getEditPhoto();
            if (ph) { ph.overlays = list; ph.frameBorder = border; ph.filterCfg = filter; ph.edited04 = computeEdited04(ph); ph.pvBytes = 0; syncWorkedSelection(ph); renderEditorNavBars(); renderSlots(); }
            syncOverlayButtons(); updateCardSummaries();
            if (emitPreview) { clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(true), 120); }
          },
          onSelect(sel) { if (state.inlineEditId && (!sel || sel.id !== state.inlineEditId)) closeInlineEdit(true); syncOverlayControlsFromItem(sel); },
          onInlineEdit(item, box) { openInlineEdit(item, box); },
          onToast(msg) { toast(msg); },
          onShapePhoto(item) {
            if (!item || !window.ProStudio || !window.ProStudio.pickLocalImageUrl) return;
            window.ProStudio.pickLocalImageUrl((u) => { window.OverlayEditor.setShapePhoto(item.id, u); toast('도형에 사진 채우기 완료'); });
          },
          onDrawColorPick(hex) {
            if (window.ProStudio && window.ProStudio.setDrawColor) window.ProStudio.setDrawColor(hex);
            toast('스포이드 색상 추출: ' + String(hex).toUpperCase());
          },
          onDrawLayerChange() {
            if (window.ProStudio && window.ProStudio.getTool && window.ProStudio.getTool() === 'draw') window.ProStudio.refresh();
          },
          onPencilAuto(on) {
            if (window.ProStudio && window.ProStudio.setPencilMode) window.ProStudio.setPencilMode(!!on, false);
          }
        });
        if (window.ProStudio) {
          const clearStage04 = () => {
            if (!isUnlocked()) return;
            saveCurrentCropData(); closeInlineEdit(false); exitWordEditMode(true);
            const snap = captureCurrentStage04Snap(true);
            if (snap.prevPhoto || snap.removedBgSheets.length) pushStage04Undo(snap);
            state.editIdx = -1;
            if (window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(null); window.OverlayEditor.loadState([], { style: 'none', color: '#ffffff', width: 12 }, defFilter()); }
            if (window.ProStudio && window.ProStudio.pruneUnusedBlobUrls) window.ProStudio.pruneUnusedBlobUrls();
            syncEditorEmptyMessages(); renderEditorNavBars(); syncOverlayButtons(); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); updateCardSummaries();
            toast(stage04UndoStack.length ? ('04 창 비움 · [↩️]로 최대 ' + MAX_STAGE_UNDO + '회 복구 가능 (' + stage04UndoStack.length + '건)') : '04 편집창을 비웠습니다');
          };
          const applyBackgroundSheet = ({ blob, w, h, name, isTransparent, isA4 }) => {
            if (!isUnlocked() || !blob) return;
            let switchedPng = false;
            if (isTransparent && state.fmt !== 'png') {
              state.fmt = 'png'; switchedPng = true;
              if ($('fmtGroup')) $('fmtGroup').querySelectorAll('.dd-opt-item').forEach((x) => x.classList.toggle('active', x.dataset.fmt === 'png'));
              if ($('pdfOptRow')) $('pdfOptRow').classList.add('hidden');
              if ($('gifOptRow')) $('gifOptRow').classList.add('hidden');
              syncBgSheetOpts(true); enforceMobileLimits(true); updateDropdownLabels();
            }
            const ext = isTransparent ? 'png' : 'jpg', mime = isTransparent ? 'image/png' : 'image/jpeg';
            const url = URL.createObjectURL(blob), fname = (name || '배경지') + '.' + ext;
            const fObj = new File([blob], fname, { type: mime });
            const curPh = getEditPhoto();
            if (curPh && curPh.isBgSheet) {
              saveCurrentCropData();
              if (curPh.safeUrl) { try { URL.revokeObjectURL(curPh.safeUrl); } catch (_) {} }
              if (curPh.thumbUrl && curPh.thumbUrl !== curPh.safeUrl) { try { URL.revokeObjectURL(curPh.thumbUrl); } catch (_) {} }
              if (curPh.pvUrl) { try { URL.revokeObjectURL(curPh.pvUrl); } catch (_) {} curPh.pvUrl = ''; }
              curPh.name = fname; curPh.rawFile = fObj; curPh.safeUrl = url; curPh.thumbUrl = url; curPh.origExt = ext;
              curPh.isTransparentSheet = !!isTransparent;
              curPh.isA4Sheet = !!isA4;
              curPh.width = w; curPh.height = h; curPh.origWidth = w; curPh.origHeight = h; curPh.origBytes = blob.size;
              curPh.edited03 = false; curPh.cropData = null; curPh.edited04 = true; curPh.selected = true; curPh.pvBytes = 0;
              curPh.opts = snapshotOpts();
              loadToEditors(state.editIdx, { only04: true });
              toast(isTransparent ? (switchedPng ? '투명배경 적용 · 01 포맷 [PNG] 자동 전환됨' : '투명배경으로 변경됨 (04 꾸밈 유지)') : (name + ' 배경으로 변경됨 (03 미지정 · 04 꾸밈 유지)'));
              return;
            }
            const initOpts = snapshotOpts();
            const ph = {
              id: Date.now() + Math.random(), name: fname, rawFile: fObj, lazy: false, isBgSheet: true, isTransparentSheet: !!isTransparent, isA4Sheet: !!isA4,
              safeUrl: url, thumbUrl: url, origBytes: blob.size, origExt: ext, width: w, height: h, origWidth: w, origHeight: h,
              presetSpec: { mode: state.mode, presetId: 'portrait_orig', w, h, mmW: 0, mmH: 0, swapped: false, free: false, userDimsDirty: false, focusedFrame: false },
              cropData: null, snapMap: null, overlays: [], frameBorder: { style: 'none', color: '#ffffff', width: 12 }, filterCfg: defFilter(),
              _analyzing: false, checked: false, applied: true, batchReady: false, batchSelected: false, batchSpec: null,
              edited03: false, edited04: true, selected: true, userSelOverride: false, pvUrl: '', pvBytes: 0, pvW: 0, pvH: 0, opts: Object.assign({}, initOpts)
            };
            state.photos.push(ph); const idx = state.photos.length - 1;
            renderSlots(); loadToEditors(idx, { only04: true });
            toast(isTransparent ? (switchedPng ? '투명배경 열림 · 01 포맷을 [PNG]로 자동 전환했습니다' : '투명배경 열림 · PNG 투명도로 저장됩니다') : (name + ' 04 전용 배경 열림 · 문자·스티커로 꾸며 저장하세요'));
          };
          const syncLegacySubPanels = (tool) => {
            const stCat = window.ProStudio.getStickerCat ? window.ProStudio.getStickerCat() : 'shape';
            const showShape = (tool === 'sticker' && stCat === 'shape');
            const showPhotoSt = (tool === 'sticker' && stCat === 'photo');
            const showText = (tool === 'text');
            const showCommon = showShape || showPhotoSt || showText || (tool === 'sticker' && stCat === 'webbook');
            if ($('ovPanelShape')) $('ovPanelShape').classList.toggle('hidden', !showShape);
            if ($('ovPanelText')) $('ovPanelText').classList.toggle('hidden', !showText);
            if ($('ovCommonBar')) $('ovCommonBar').classList.toggle('hidden', !showCommon);
            if ($('ovShapeCtrlRow')) $('ovShapeCtrlRow').classList.toggle('hidden', !(showShape || showPhotoSt));
            if ($('ovOpWrap')) $('ovOpWrap').classList.toggle('hidden', !showCommon);
            if ($('ovTextColorTargetWrap')) $('ovTextColorTargetWrap').classList.toggle('hidden', !showText);
            if ($('ovFlowWrap')) $('ovFlowWrap').dataset.activeTool = tool;
            state.ovStyle.tab = showText ? 'text' : (showPhotoSt ? 'photo' : (showShape ? 'shape' : 'filter'));
            syncTextColorTargetUI();
            syncMaskRowVisibility();
          };
          window.ProStudio.init({
            ensureReady: () => { if (state.editIdx < 0 || !getEditPhoto()) { flashOvEmptyNotice(); return false; } return !!(isUnlocked() && window.OverlayEditor); },
            canUndoStage04, canRedoStage04, undoStage04: runStage04Undo, redoStage04: runStage04Redo,
            toast,
            getPhotoId: () => { const p = getEditPhoto(); return p ? p.id : ''; },
            getBaseCanvas: () => (window.OverlayEditor.getDisplayBaseCanvas ? window.OverlayEditor.getDisplayBaseCanvas() : null),
            getRawBaseCanvas: () => (window.OverlayEditor.getRawBaseCanvas ? window.OverlayEditor.getRawBaseCanvas() : null),
            getFilter: () => window.OverlayEditor.getFilter(),
            setFilter: (p, u) => window.OverlayEditor.setFilter(p, u),
            getBorder: () => window.OverlayEditor.getBorder(),
            applyBackgroundSheet, clearStage04,
            setBorder: (p, u) => window.OverlayEditor.setBorder(p, u),
            hasDateStamp: () => !!(window.OverlayEditor.hasDateStamp && window.OverlayEditor.hasDateStamp()),
            upsertDateStamp: (pos, col) => window.OverlayEditor.upsertDateStamp && window.OverlayEditor.upsertDateStamp(pos, col),
            removeDateStamp: () => window.OverlayEditor.removeDateStamp && window.OverlayEditor.removeDateStamp(),
            updateDateStampColor: (col) => window.OverlayEditor.updateDateStampColor && window.OverlayEditor.updateDateStampColor(col),
            setDoubleExpUrl: (url) => { if (window.OverlayEditor.setDoubleExpUrl) window.OverlayEditor.setDoubleExpUrl(url); },
            setHoldCompare: (on) => { window.OverlayEditor.setCompareOrig(!!on); syncOverlayButtons(); },
            onToolChange: (tool, modeObj) => {
              if (window.OverlayEditor.setCanvasMode) window.OverlayEditor.setCanvasMode(modeObj);
              syncLegacySubPanels(tool);
              const sw4 = $('ovStageWrap'), sw3 = $('cropStageWrap'), penOn = !!(modeObj && modeObj.pencilMode);
              if (sw4) { sw4.classList.toggle('draw-active', tool === 'draw'); sw4.classList.toggle('pencil-active', penOn); }
              if (sw3) sw3.classList.toggle('pencil-active', penOn);
            },
            onPencilModeChange: (on) => {
              const sw4 = $('ovStageWrap'), sw3 = $('cropStageWrap');
              if (sw4) sw4.classList.toggle('pencil-active', !!on);
              if (sw3) sw3.classList.toggle('pencil-active', !!on);
            },
            onStickerCatChange: () => syncLegacySubPanels('sticker'),
            addShape: (sh) => { closeInlineEdit(true); window.OverlayEditor.addShape(sh, state.ovStyle); },
            addEmojiSticker: (em) => { closeInlineEdit(true); window.OverlayEditor.addEmoji(em, state.ovStyle); },
            addPhotoSticker: (u, clip) => { closeInlineEdit(true); window.OverlayEditor.addPhotoSticker(u, clip, state.ovStyle); },
            addRichTitle: (t) => { closeInlineEdit(true); const it = window.OverlayEditor.addText(t.text, { fontFamily: t.fontFamily, color: t.color, bold: !!t.bold, bgStyle: t.bgStyle || 'none', strokeOn: !!t.strokeOn, shadow: !!t.shadow, fontSize: t.fontSize, opacity: 100 }); if (it) { const box = window.OverlayEditor.getItemScreenBox(it.id); if (box) openInlineEdit(it, box); } },
            getAutoNumTargetCount: () => getAutoNumTargets().length,
            upsertAutoNumPreview: (txt) => { closeInlineEdit(true); window.OverlayEditor.upsertAutoNum(txt, { fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: state.ovStyle.bold, bgStyle: state.ovStyle.bgStyle || 'pill', bgColor: state.ovStyle.bgColor || '', bgOpacity: state.ovStyle.bgOpacity != null ? state.ovStyle.bgOpacity : 85, shadow: state.ovStyle.shadow, opacity: state.ovStyle.opacity, lineHeight: state.ovStyle.lineHeight || 1.3 }); },
            applyAutoNumToAll: (pat) => applyAutoNumAcrossPhotos(pat),
            clearAutoNumAll: () => clearAutoNumAcrossPhotos(),
            getSelected: () => window.OverlayEditor.getSelected(),
            updateSelected: (p, u) => window.OverlayEditor.updateSelected(p, u),
            duplicateSelected: () => { if (window.OverlayEditor.duplicateSelected()) toast('개체 복제 완료'); },
            reorderSelected: (d) => { window.OverlayEditor.reorderSelected(d); },
            getCurrentTextInput: () => ($('ovRichEditor') ? $('ovRichEditor').textContent : ''),
            getCurrentTextColor: () => state.ovStyle.color || '#ef4444',
            getRichPhrasePayload: () => {
              const ed = $('ovRichEditor');
              if (ed && ed.textContent.trim()) {
                const runs = extractRunsFromRichEl(ed);
                return { text: runs.map((r) => r.text).join('').trim(), runs, fontFamily: state.ovStyle.fontFamily, fontSize: state.ovStyle.fontSize, color: state.ovStyle.color, bgColor: state.ovStyle.bgColor || '', bgOpacity: state.ovStyle.bgOpacity != null ? state.ovStyle.bgOpacity : 85, bgStyle: state.ovStyle.bgStyle || 'stroke', strokeOn: !!state.ovStyle.strokeOn, bgPad: state.ovStyle.bgPad != null ? state.ovStyle.bgPad : 100, strokePad: state.ovStyle.strokePad != null ? state.ovStyle.strokePad : 100, shadowAmt: state.ovStyle.shadowAmt != null ? state.ovStyle.shadowAmt : 100, bold: !!state.ovStyle.bold, underline: state.ovStyle.underline || 'none', align: state.ovStyle.align || 'center', lineHeight: state.ovStyle.lineHeight || 1.3, shadow: !!state.ovStyle.shadow, opacity: state.ovStyle.opacity != null ? state.ovStyle.opacity : 100 };
              }
              const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
              if (sel && sel.kind === 'text' && (sel.text || '').trim()) {
                return { text: sel.text, runs: Array.isArray(sel.runs) ? sel.runs.map((r) => Object.assign({}, r)) : null, fontFamily: sel.fontFamily, fontSize: Math.max(2, Math.min(60, Math.round((sel.fontRatio || 0.1) * 200))), color: sel.color, bgColor: sel.bgColor || '', bgOpacity: sel.bgOpacity != null ? sel.bgOpacity : 85, bgStyle: sel.bgStyle || 'stroke', strokeOn: sel.strokeOn !== undefined ? !!sel.strokeOn : ((sel.bgStyle || 'stroke') === 'stroke'), bgPad: sel.bgPad != null ? sel.bgPad : 100, strokePad: sel.strokePad != null ? sel.strokePad : 100, shadowAmt: sel.shadowAmt != null ? sel.shadowAmt : 100, bold: !!sel.bold, underline: (sel.runs && sel.runs[0] && sel.runs[0].underline) || 'none', align: sel.align || 'center', lineHeight: sel.lineHeight || 1.3, shadow: !!sel.shadow, opacity: sel.opacity != null ? sel.opacity : 100 };
              }
              return null;
            },
            applyRichPhrase: (ph) => {
              if (!ph || !window.OverlayEditor) return;
              closeInlineEdit(true);
              const jobs = [window.ProStudio.loadFontLazy(ph.fontFamily || "'Noto Sans KR', sans-serif")];
              if (Array.isArray(ph.runs)) ph.runs.forEach((r) => { if (r && r.fontFamily) jobs.push(window.ProStudio.loadFontLazy(r.fontFamily)); });
              Promise.allSettled(jobs).then(() => {
                const st = { fontFamily: ph.fontFamily || state.ovStyle.fontFamily, fontSize: ph.fontSize || 22, color: ph.color || '#ffffff', bgColor: ph.bgColor || '', bgOpacity: ph.bgOpacity != null ? ph.bgOpacity : 85, bgStyle: ph.bgStyle || 'stroke', strokeOn: ph.strokeOn !== undefined ? !!ph.strokeOn : ((ph.bgStyle || 'stroke') === 'stroke'), bgPad: ph.bgPad != null ? ph.bgPad : 100, strokePad: ph.strokePad != null ? ph.strokePad : 100, shadowAmt: ph.shadowAmt != null ? ph.shadowAmt : 100, bold: !!ph.bold, align: ph.align || 'center', lineHeight: ph.lineHeight || 1.3, shadow: !!ph.shadow, opacity: ph.opacity != null ? ph.opacity : 100 };
                const it = window.OverlayEditor.addText(Array.isArray(ph.runs) && ph.runs.length ? ph.runs : ph.text, st);
                if (it) { const box = window.OverlayEditor.getItemScreenBox(it.id); if (box) openInlineEdit(it, box); toast('저장된 문구·서식 그대로 불러옴'); }
              });
            },
            getReferencedBlobUrls: () => {
              const s = window.OverlayEditor && window.OverlayEditor.getActiveBlobUrls ? window.OverlayEditor.getActiveBlobUrls() : new Set();
              const collect = (p) => {
                if (!p) return; if (p.safeUrl) s.add(p.safeUrl); if (p.thumbUrl) s.add(p.thumbUrl);
                if (Array.isArray(p.overlays)) p.overlays.forEach((o) => { if (o && o.imgUrl) s.add(o.imgUrl); if (o && o.fillImgUrl) s.add(o.fillImgUrl); });
                if (p.filterCfg && p.filterCfg.fx && p.filterCfg.fx.doubleExpUrl) s.add(p.filterCfg.fx.doubleExpUrl);
              };
              state.photos.forEach(collect);
              stage04UndoStack.forEach((st) => { if (st && Array.isArray(st.removedBgSheets)) st.removedBgSheets.forEach(collect); });
              stage04RedoStack.forEach((st) => { if (st && Array.isArray(st.removedBgSheets)) st.removedBgSheets.forEach(collect); });
              return s;
            },
            undo: () => window.OverlayEditor.undo(),
            redo: () => window.OverlayEditor.redo(),
            setDrawZoom: (z) => window.OverlayEditor.setDrawZoom && window.OverlayEditor.setDrawZoom(z),
            getDrawZoom: () => (window.OverlayEditor.getDrawZoom ? window.OverlayEditor.getDrawZoom() : 1),
            saveWorkPreset: async (slotIdx) => {
              if (!isUnlocked() || !window.PresetDB) return null;
              const curPh = getEditPhoto();
              if (!curPh || !window.OverlayEditor) { toast('저장할 04 편집 화면이 없습니다 · 배경이나 사진을 먼저 열어주세요'); return null; }
              saveCurrentCropData();
              const rawBase = window.OverlayEditor.getRawBaseCanvas ? window.OverlayEditor.getRawBaseCanvas() : null;
              if (!rawBase || !(rawBase.width > 0 && rawBase.height > 0)) { toast('04 편집창의 기본 이미지가 준비되지 않았습니다'); return null; }
              const thC = document.createElement('canvas'); thC.width = rawBase.width; thC.height = rawBase.height;
              try {
                thC.getContext('2d').drawImage(rawBase, 0, 0);
                window.OverlayEditor.compositeToCanvas(thC, curPh.overlays, curPh.frameBorder, curPh.filterCfg, false);
                const baseBlobOpt = (curPh.rawFile instanceof Blob && curPh.rawFile.size <= 1800000 && Math.max(curPh.width || 0, curPh.height || 0) <= 1600) ? curPh.rawFile : null;
                const saved = await window.PresetDB.save(slotIdx, {
                  name: curPh.name || ('내작품' + (slotIdx + 1)),
                  baseCanvas: rawBase, baseBlob: baseBlobOpt,
                  w: curPh.width || curPh.origWidth || rawBase.width,
                  h: curPh.height || curPh.origHeight || rawBase.height,
                  overlays: curPh.overlays, frameBorder: curPh.frameBorder, filterCfg: curPh.filterCfg,
                  thumbCanvas: thC
                });
                toast('내 작품 ' + (slotIdx + 1) + '번 저장 완료 (기기 영구보관)');
                return saved;
              } catch (err) {
                const msg = err && err.message === 'QUOTA_EXCEEDED' ? '기기 저장공간이 부족합니다' : '작품 저장 오류 (시크릿모드 여부를 확인하세요)';
                toast(msg); return null;
              } finally { thC.width = 0; thC.height = 0; }
            },
            loadWorkPreset: async (slotIdx) => {
              if (!isUnlocked() || !window.PresetDB) return false;
              try {
                const rec = await window.PresetDB.get(slotIdx);
                if (!rec || !(rec.baseBlob instanceof Blob)) { toast('저장된 작품이 없습니다'); return false; }
                const ovs = Array.isArray(rec.overlays) ? rec.overlays : [];
                if (window.ProStudio && window.ProStudio.sanitizeFontFamily) {
                  const san = window.ProStudio.sanitizeFontFamily;
                  ovs.forEach((it) => {
                    if (!it) return;
                    if (it.fontFamily) it.fontFamily = san(it.fontFamily);
                    if (it.textFontFamily) it.textFontFamily = san(it.textFontFamily);
                    if (Array.isArray(it.runs)) it.runs.forEach((r) => { if (r && r.fontFamily) r.fontFamily = san(r.fontFamily); });
                    if (Array.isArray(it.innerRuns)) it.innerRuns.forEach((r) => { if (r && r.fontFamily) r.fontFamily = san(r.fontFamily); });
                  });
                  if (rec.frameBorder && rec.frameBorder.polFont) rec.frameBorder.polFont = san(rec.frameBorder.polFont);
                }
                if (window.ProStudio && window.ProStudio.ensureFontsReady) {
                  const fArr = ovs.slice();
                  if (rec.frameBorder && rec.frameBorder.style === 'polaroid' && rec.frameBorder.polFont) fArr.push({ fontFamily: rec.frameBorder.polFont });
                  await Promise.race([window.ProStudio.ensureFontsReady(fArr), new Promise((r) => setTimeout(r, 350))]);
                }
                saveCurrentCropData();
                const url = URL.createObjectURL(rec.baseBlob);
                const fname = (rec.name || ('내작품' + (slotIdx + 1) + '.jpg'));
                const fObj = new File([rec.baseBlob], fname, { type: rec.baseBlob.type || 'image/jpeg' });
                const curPh = getEditPhoto();
                let targetIdx = -1;
                if (curPh && curPh.isBgSheet) {
                  state.editIdx = -1;
                  if (curPh.safeUrl) { try { URL.revokeObjectURL(curPh.safeUrl); } catch (_) {} }
                  if (curPh.thumbUrl && curPh.thumbUrl !== curPh.safeUrl) { try { URL.revokeObjectURL(curPh.thumbUrl); } catch (_) {} }
                  if (curPh.pvUrl) { try { URL.revokeObjectURL(curPh.pvUrl); } catch (_) {} curPh.pvUrl = ''; }
                  curPh.name = fname; curPh.rawFile = fObj; curPh.safeUrl = url; curPh.thumbUrl = url;
                  curPh.width = rec.w; curPh.height = rec.h; curPh.origWidth = rec.w; curPh.origHeight = rec.h; curPh.origBytes = rec.baseBlob.size;
                  if (Array.isArray(curPh.presetAssetUrls)) curPh.presetAssetUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} });
                  curPh.presetAssetUrls = Array.isArray(rec.assetUrls) ? rec.assetUrls.slice() : [];
                  curPh.overlays = ovs; curPh.frameBorder = rec.frameBorder || { style: 'none', color: '#ffffff', width: 12 };
                  curPh.filterCfg = rec.filterCfg || defFilter();
                  curPh.edited03 = false; curPh.cropData = null; curPh.edited04 = true; curPh.selected = true; curPh.pvBytes = 0;
                  targetIdx = state.photos.indexOf(curPh);
                } else {
                  const initOpts = snapshotOpts();
                  const ph = {
                    id: Date.now() + Math.random(), name: fname, rawFile: fObj, lazy: false, isBgSheet: true,
                    safeUrl: url, thumbUrl: url, origBytes: rec.baseBlob.size, origExt: 'jpg', width: rec.w, height: rec.h, origWidth: rec.w, origHeight: rec.h,
                    presetSpec: { mode: state.mode, presetId: 'portrait_orig', w: rec.w, h: rec.h, mmW: 0, mmH: 0, swapped: false, free: false, userDimsDirty: false, focusedFrame: false },
                    cropData: null, snapMap: null, presetAssetUrls: Array.isArray(rec.assetUrls) ? rec.assetUrls.slice() : [], overlays: ovs, frameBorder: rec.frameBorder || { style: 'none', color: '#ffffff', width: 12 }, filterCfg: rec.filterCfg || defFilter(),
                    _analyzing: false, checked: false, applied: true, batchReady: false, batchSelected: false, batchSpec: null,
                    edited03: false, edited04: true, selected: true, userSelOverride: false, pvUrl: '', pvBytes: 0, pvW: 0, pvH: 0, opts: Object.assign({}, initOpts)
                  };
                  state.photos.push(ph); targetIdx = state.photos.length - 1;
                }
                renderSlots();
                await loadToEditors(targetIdx, { only04: true });
                toast('내 작품 ' + (slotIdx + 1) + '번 불러오기 완료 · 자유롭게 이어서 편집하세요!');
                return true;
              } catch (_) { toast('작품 불러오기 중 오류가 발생했습니다'); return false; }
            },
            clearDrawOnly: (id) => { const cleared = window.OverlayEditor.clearDrawOnly && window.OverlayEditor.clearDrawOnly(id); if (cleared) toast(cleared + ' 레이어 내용을 비웠습니다'); },
            getDrawLayerState: () => (window.OverlayEditor.getDrawLayerState ? window.OverlayEditor.getDrawLayerState() : { layers: [{ id: 'L1', name: 'L1', visible: true, opacity: 100, count: 0 }], activeId: 'L1', maxLayers: 2 }),
            addDrawLayer: () => (window.OverlayEditor.addDrawLayer ? window.OverlayEditor.addDrawLayer() : null),
            setActiveDrawLayer: (id) => (window.OverlayEditor.setActiveDrawLayer ? window.OverlayEditor.setActiveDrawLayer(id) : false),
            toggleDrawLayerVisible: (id) => (window.OverlayEditor.toggleDrawLayerVisible ? window.OverlayEditor.toggleDrawLayerVisible(id) : false),
            setDrawLayerOpacity: (id, v, u) => (window.OverlayEditor.setDrawLayerOpacity ? window.OverlayEditor.setDrawLayerOpacity(id, v, u) : false),
            swapDrawLayers: () => (window.OverlayEditor.swapDrawLayers ? window.OverlayEditor.swapDrawLayers() : false),
            deleteDrawLayer: (id) => (window.OverlayEditor.deleteDrawLayer ? window.OverlayEditor.deleteDrawLayer(id) : false),
            setCutMode: (m) => { if (window.OverlayEditor.setCutMode) window.OverlayEditor.setCutMode(m); },
            commitCutout: (discard) => (window.OverlayEditor.commitCutout ? window.OverlayEditor.commitCutout(!!discard) : false),
            cancelCutout: () => (window.OverlayEditor.cancelCutout ? window.OverlayEditor.cancelCutout() : false),
            applyColor: (col, u) => { state.ovStyle.colorTarget = 'text'; state.ovStyle.color = col; syncTextColorTargetUI(); syncWordBarUI(); window.OverlayEditor.updateSelected({ color: col }, u); }
          });
          syncLegacySubPanels(window.ProStudio.getTool());
        }
      }
    } catch (err) { toast('초기화 오류: ' + (err && err.message)); }

    on('modeBar', 'click', (e) => { const b = e.target.closest('.mode-chip'); if (b && isUnlocked()) selectMode(b.dataset.mode); });
    const bindDdOpt = (id, key, cb) => on(id, 'click', (e) => { const b = e.target.closest('.dd-opt-item, .seg'); if (!b || b.disabled || !isUnlocked()) return; const raw = b.dataset[Object.keys(b.dataset)[0]]; state[key] = isNaN(raw) ? raw : Number(raw); if ($(id)) $(id).querySelectorAll('.dd-opt-item, .seg').forEach((x) => x.classList.toggle('active', x === b)); cb(); syncBgSheetOpts(true); if (state.fmt === 'png' && state.maxKb > 0 && (key === 'fmt' || key === 'maxKb')) toast('PNG는 무손실이라 용량 제한이 미적용됩니다 (JPG 권장)'); enforceMobileLimits(false); renderSlots(); updateDropdownLabels(); updateApplyUI(); if (getEditPhoto()) { clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 60); } });
    bindDdOpt('fmtGroup', 'fmt', () => { if ($('pdfOptRow')) $('pdfOptRow').classList.toggle('hidden', state.fmt !== 'pdf'); if ($('gifOptRow')) $('gifOptRow').classList.toggle('hidden', state.fmt !== 'gif'); closeAllDropdowns(); });
    bindDdOpt('dpiGroup', 'dpi', () => { if (!state.userDimsDirty) syncInputsFromPreset(false); renderPresets(); syncCropAspect(); closeAllDropdowns(); });
    bindDdOpt('kbGroup', 'maxKb', () => { closeAllDropdowns(); });
    bindDdOpt('pdfModeGroup', 'pdfMode', () => {});
    bindDdOpt('gifModeGroup', 'gifMode', () => {});

    on('btnApplyOne', 'click', () => {
      if (!isUnlocked() || state.dimBlocked) return;
      const checkedIds = getCheckedIndices(); if (!checkedIds.length) { toast('02번에서 적용할 사진을 먼저 선택(✓)해 주세요'); return; }
      const snap = snapshotOpts();
      checkedIds.forEach((i) => { const ph = state.photos[i]; if (!ph) return; ph.opts = Object.assign({}, snap); ph.applied = true; if (!ph.edited03 || !ph.presetSpec) ph.presetSpec = captureCurrentPresetSpec(ph); ph.pvBytes = 0; });
      enforceMobileLimits(true); renderSlots(); loadToEditors(checkedIds[0]);
      toast(checkedIds.length === 1 ? `#${checkedIds[0] + 1}번 선택적용 완료 · 03·04에서 작업하세요` : `${checkedIds.length}장 선택적용 완료 · 03·04 상단 ◀▶로 넘기며 작업`);
    });

    on('btnApplyAll', 'click', () => {
      if (!isUnlocked() || !state.photos.length || state.dimBlocked || state.overCount) return;
      const dev = getDev(), snap = snapshotOpts(), dims = getTargetDims(state.photos[0], snap);
      const specSnap = { presetId: state.presetId, mode: state.mode, swapped: state.swapped, userDimsDirty: !!state.userDimsDirty, w: dims.w, h: dims.h, mmW: dims.mmW, mmH: dims.mmH, autoMode: (state.mode === 'id' || state.mode === 'portrait') ? 'portrait' : 'center' };
      state.photos.forEach((ph) => { if (ph.isBgSheet) return; ph.opts = Object.assign({}, snap); ph.applied = true; ph.checked = true; ph.batchReady = true; ph.batchSelected = true; ph.batchSpec = Object.assign({}, specSnap); if (!ph.edited03 || !ph.presetSpec) ph.presetSpec = captureCurrentPresetSpec(ph); ph.pvBytes = 0; if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} ph.pvUrl = ''; } });
      state.pvTab = 'batch'; state.iosBatchOffset = 0;
      if (dev.isDesktop) state.batchOutMode = window.showDirectoryPicker ? 'each' : 'zip';
      else if (dev.isAndroid) state.batchOutMode = state.photos.length >= 6 ? 'zip' : 'each';
      else state.batchOutMode = 'each';
      enforceMobileLimits(true); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(0);
      loadToEditors((state.editIdx >= 0 && state.editIdx < state.photos.length) ? state.editIdx : (state.activeIdx >= 0 ? state.activeIdx : 0));
      toast(`전체 ${state.photos.length}장 01규격 모두적용 완료 · 05 [모두저장] 준비됨`);
    });

    on('btnCropPrev', 'click', () => stepAppliedPhoto(-1, '3')); on('btnCropNext', 'click', () => stepAppliedPhoto(1, '3'));
    on('btnOvPrev', 'click', () => stepAppliedPhoto(-1, '4')); on('btnOvNext', 'click', () => stepAppliedPhoto(1, '4'));
    on('customW', 'input', () => onCustomDimInput('w')); on('customH', 'input', () => onCustomDimInput('h'));
    on('customW', 'blur', () => onCustomDimBlur('w')); on('customH', 'blur', () => onCustomDimBlur('h'));
    on('customFree', 'change', () => { if (!isUnlocked()) return; if ($('customFree') && !$('customFree').checked) syncCustomFromRatio('w'); enforceMobileLimits(true); syncActivePhotoPresetSpec(); renderSlots(); syncCropAspect(); });

    on('photoSlots', 'click', (e) => {
      if (!isUnlocked()) return;
      const moreBtn = e.target.closest('.slot-more-btn'); if (moreBtn) { state.slotShowLimit += 100; renderSlots(); return; }
      const addBox = e.target.closest('.slot-add-box');
      if (addBox) { if (addBox.disabled) { toast(state.dimBlocked ? '초고해상도 차단 상태입니다' : `현재 기기 한도(${state.maxPhotos}장) 도달`); return; } const fi = $('fileInput'); if (fi) { fi.value = ''; fi.click(); } return; }
      const b = e.target.closest('.slot-btn.filled');
      if (b && !b.disabled) { const idx = Number(b.dataset.idx); if (idx >= 0 && state.photos[idx]) { state.activeIdx = idx; state.photos[idx].checked = !state.photos[idx].checked; renderSlots(); enforceMobileLimits(true); } }
    });

    on('fileInput', 'change', async (e) => {
      if (!isUnlocked()) return; const rawList = Array.from(e.target.files || []); if (!rawList.length) return;
      const dev = getDev(), useLazyStream = dev.useStreaming && (state.photos.length + rawList.length > 20);
      if ($('statusText')) $('statusText').textContent = '사진 분석·불러오는 중…';
      let first = -1, addedCount = 0, skippedByLimit = 0; const initOpts = snapshotOpts();
      try {
        for (let i = 0; i < rawList.length; i++) {
          enforceMobileLimits(true); if (state.photos.length >= state.maxPhotos) { skippedByLimit = rawList.length - i; break; }
          const file = rawList[i];
          try {
            if ($('statusText') && (i % 5 === 0 || i === rawList.length - 1)) $('statusText').textContent = `불러오는 중 (${i + 1}/${rawList.length})…`;
            const makeThumb = !useLazyStream || state.photos.length < 100;
            const safe = useLazyStream ? await window.ImageConverter.loadLazyMeta(file, makeThumb) : await window.ImageConverter.loadSafeImage(file);
            if (first === -1) first = state.photos.length;
            const ph = {
              id: Date.now() + Math.random(), name: file.name, rawFile: file, lazy: !!safe.lazy,
              safeUrl: safe.url || '', thumbUrl: safe.thumbUrl || safe.url || '',
              origBytes: safe.origBytes || file.size || 0, origExt: safe.origExt || 'jpg', width: safe.width, height: safe.height,
              origWidth: safe.origWidth || safe.width, origHeight: safe.origHeight || safe.height, presetSpec: null,
              cropData: null, snapMap: null, overlays: [], frameBorder: { style: 'none', color: '#ffffff', width: 12 }, filterCfg: defFilter(),
              _analyzing: !useLazyStream, checked: false, applied: false, batchReady: false, batchSelected: false, batchSpec: null,
              edited03: false, edited04: false, selected: false, userSelOverride: false,
              pvUrl: '', pvBytes: 0, pvW: 0, pvH: 0, opts: Object.assign({}, initOpts)
            };
            state.photos.push(ph); addedCount++;
            if (!useLazyStream && window.CropSnapEngine && window.CropSnapEngine.analyzeImage) {
              window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => { ph._analyzing = false; ph.snapMap = res; if (getEditPhoto() === ph && window.CropSnapEngine.setSnapData) window.CropSnapEngine.setSnapData(res); });
            }
            if (!useLazyStream || i % 10 === 9 || i === rawList.length - 1) { renderSlots(); await nextTick(); }
          } catch (err) {
            const code = err && err.message;
            if (i < 3) toast(code === 'FILE_TOO_LARGE' ? '30MB 이하 이미지만 지원' : (code === 'ULTRA_RES_BLOCKED' ? '초고해상도 차단 (8500px/50MP 이하)' : '지원하지 않는 이미지 형식'));
          }
        }
      } finally {
        if (first >= 0 && state.activeIdx < 0) state.activeIdx = first;
        if (!state.userDimsDirty) syncInputsFromPreset(false);
        enforceMobileLimits(true); renderPresets(); renderSlots(); syncEditorEmptyMessages(); renderEditorNavBars();
        if ($('statusText') && !state.dimBlocked && !state.overCount) $('statusText').textContent = `${state.photos.length}장 불러옴`;
        if (skippedByLimit > 0) toast(`기기 한도(${state.maxPhotos}장) 도달 · ${skippedByLimit}장 제외됨`);
        else if (addedCount > 0) toast(useLazyStream ? `대량 스트리밍 ${addedCount}장 준비 완료 · [모두적용]으로 일괄변환!` : `사진 ${addedCount}장 불러옴 · [선택적용] 또는 [모두적용]을 누르세요`);
      }
    });

    on('btnDelPhoto', 'click', () => {
      if (state.activeIdx < 0 || !isUnlocked()) return;
      const delIdx = state.activeIdx; revokePhotoUrls(state.photos.splice(delIdx, 1)[0]);
      state.activeIdx = state.photos.length ? Math.min(delIdx, state.photos.length - 1) : -1;
      let nextEdit = state.editIdx, next03 = state.editIdx03;
      if (state.editIdx === delIdx) { const appIds = getAppliedIndices(); nextEdit = appIds.length ? appIds[0] : -1; } else if (state.editIdx > delIdx) nextEdit = state.editIdx - 1;
      if (state.editIdx03 === delIdx) { const app3 = getAppliedIndices03(); next03 = app3.length ? app3[0] : -1; } else if (state.editIdx03 > delIdx) next03 = state.editIdx03 - 1;
      state.editIdx = -1; state.editIdx03 = next03; enforceMobileLimits(true); renderSlots();
      loadToEditors(nextEdit, { only04: nextEdit >= 0 && state.photos[nextEdit] && state.photos[nextEdit].isBgSheet });
      if (next03 < 0 && window.CropSnapEngine) { window.CropSnapEngine.destroy(); if ($('cropImage')) $('cropImage').classList.add('hidden'); syncEditorEmptyMessages(); renderEditorNavBars(); }
      toast(`삭제 완료 (${state.photos.length}/${state.maxPhotos}장)`);
    });

    on('cropFrameBar', 'click', (e) => { const b = e.target.closest('.cf-chip'); if (b && isUnlocked()) switchPresetInPlace(b.dataset.pid); });
    on('btnFramesToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine || !window.CropSnapEngine.setShowPresetFrames) return; const next = (window.CropSnapEngine.isFocusedFrame && window.CropSnapEngine.isFocusedFrame()) ? true : !window.CropSnapEngine.getShowPresetFrames(); suppressNextCropMark = true; window.CropSnapEngine.setShowPresetFrames(next); suppressNextCropMark = false; updateFramesToggleBtn(); toast(next ? '전체 규격선 비교 보기' : '선택 규격 단독 확대 보기'); });
    on('btnSnapToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine) return; const n = !window.CropSnapEngine.getSnap(); window.CropSnapEngine.setSnap(n); if ($('btnSnapToggle')) { $('btnSnapToggle').classList.toggle('on', n); $('btnSnapToggle').textContent = n ? '자석ON' : '자석OFF'; } updateCardSummaries(); });
    on('btnSmartLine', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine || !window.CropSnapEngine.setSmartLines) return; const n = !window.CropSnapEngine.getSmartLines(); window.CropSnapEngine.setSmartLines(n); if ($('btnSmartLine')) { $('btnSmartLine').classList.toggle('on', n); $('btnSmartLine').textContent = n ? '지능형선' : '기본선'; } toast(n ? '지능형 실선 ON' : '기본 실선 모드'); updateCardSummaries(); });
    on('btnGuideToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine) return; const n = window.CropSnapEngine.getGuideMode() === 'face' ? 'grid' : 'face'; window.CropSnapEngine.setGuideMode(n); if ($('btnGuideToggle')) $('btnGuideToggle').textContent = n === 'face' ? '얼굴선' : '3분할'; updateCardSummaries(); });
    on('btnOrient', 'click', () => { if (!isUnlocked()) return; state.swapped = !state.swapped; const cw = $('customW'), ch = $('customH'); if (cw && ch && cw.value && ch.value) { const w = cw.value, h = ch.value; syncingCustom = true; cw.value = h; ch.value = w; syncingCustom = false; customLockRatio = (parseFloat(h) || 1) / (parseFloat(w) || 1); } else if (!state.userDimsDirty) syncInputsFromPreset(false); enforceMobileLimits(true); const ph = getEditPhoto03(); if (ph) { syncActivePhotoPresetSpec(); markEdited03(ph); } syncCropAspect(); });
    on('btnResetCrop', 'click', () => { if (!isUnlocked()) return; state.curZoom = 1; state.curRot = 0; const ph = getEditPhoto03(); if (ph) { ph.edited03 = false; ph.cropData = null; ph.pvBytes = 0; syncWorkedSelection(ph); } if (window.CropSnapEngine) { suppressNextCropMark = true; window.CropSnapEngine.reset(); suppressNextCropMark = false; } syncAdjUI(); renderEditorNavBars(); renderSlots(); updateCardSummaries(); clearTimeout(previewTimer); previewTimer = setTimeout(() => { if (state.editIdx === state.editIdx03) updateLivePreview(false); else ensureAllPreviews(); }, 60); });

    const applyZoom = (v) => { state.curZoom = Math.max(0.2, Math.min(3, v)); syncAdjUI(); const ph = getEditPhoto03(); if (ph) markEdited03(ph); if (window.CropSnapEngine) window.CropSnapEngine.setZoomRel(state.curZoom); updateCardSummaries(); };
    const applyRot = (v) => { const c = Math.max(-15, Math.min(15, v)); const ph = getEditPhoto03(); if (ph) markEdited03(ph); state.curRot = window.CropSnapEngine ? window.CropSnapEngine.setRotate(c) : c; syncAdjUI(); updateCardSummaries(); };
    on('adjModeChk', 'change', (e) => { if (!isUnlocked()) return; state.adjMode = e.target.checked ? 'rot' : 'zoom'; syncAdjUI(); });
    on('adjSlider', 'input', (e) => { if (!isUnlocked() || state.editIdx03 < 0) return; const v = Number(e.target.value); if (state.adjMode === 'rot') applyRot(v); else applyZoom(v); });
    on('adjDec', 'click', () => { if (!isUnlocked() || state.editIdx03 < 0) return; if (state.adjMode === 'rot') applyRot(state.curRot - 0.5); else applyZoom(state.curZoom - 0.1); });
    on('adjInc', 'click', () => { if (!isUnlocked() || state.editIdx03 < 0) return; if (state.adjMode === 'rot') applyRot(state.curRot + 0.5); else applyZoom(state.curZoom + 0.1); });

    const ensureEditReady = () => { if (state.editIdx < 0 || !getEditPhoto()) { flashOvEmptyNotice(); return false; } return !!(isUnlocked() && window.OverlayEditor); };
    on('ovShapeGrid', 'click', (e) => { const b = e.target.closest('.ov-shape-btn'); if (!b || !ensureEditReady()) return; closeInlineEdit(true); const item = window.OverlayEditor.addShape(b.dataset.shape, state.ovStyle); if (item) toast(window.OverlayEditor.isTextableShape(item) ? '도형 추가 · 좌상단 T 문자 · 하단 사진 아이콘' : '도형 추가 · 드래그로 이동·크기·회전'); });
    on('ovShapeFill', 'change', (e) => { if (!isUnlocked() || syncingOvUI) return; state.ovStyle.fill = !!e.target.checked; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fill: state.ovStyle.fill }, true); });
    on('btnOvShape3D', 'click', () => {
      if (!isUnlocked()) return;
      state.ovStyle.shape3d = !state.ovStyle.shape3d;
      if ($('btnOvShape3D')) { $('btnOvShape3D').classList.toggle('active', state.ovStyle.shape3d); $('btnOvShape3D').setAttribute('aria-pressed', state.ovStyle.shape3d ? 'true' : 'false'); }
      const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
      if (sel && window.OverlayEditor.isClosedShape(sel)) {
        if (state.ovStyle.shape3d) {
          state.ovStyle.fill = true; if ($('ovShapeFill')) $('ovShapeFill').checked = true;
          window.OverlayEditor.updateSelected({ is3d: true, depth3d: Math.max(0.36, Number(sel.depth3d) || 0), ang3d: sel.ang3d != null ? sel.ang3d : 0.785, fill: true }, true);
        } else {
          window.OverlayEditor.updateSelected({ is3d: false, depth3d: 0 }, true);
        }
      }
      toast(state.ovStyle.shape3d ? '🧊 3D 도형 ON · 닫힌 도형 추가 시 입체 3D로 생성(녹색 3D 점 조절)' : '3D 도형 OFF (일반 2D 도형)');
    });
    on('btnOvMaskToggle', 'click', () => { if (!ensureEditReady()) return; const next = state.ovStyle.maskAmt > 0 ? 0 : 45; state.ovStyle.maskAmt = next; if ($('ovMaskSlider')) $('ovMaskSlider').value = String(next); if ($('ovMaskVal')) $('ovMaskVal').textContent = next > 0 ? (next + '%') : 'OFF'; window.OverlayEditor.updateSelected({ maskMode: state.ovStyle.maskMode, maskAmt: next }, true); toast(next > 0 ? ('가리기 ON (' + (state.ovStyle.maskMode === 'blur' ? '흐림 ' : '모자이크 ') + next + '%)') : '가리기 OFF'); });
    on('ovMaskModeChk', 'change', (e) => { if (!isUnlocked() || syncingOvUI) return; state.ovStyle.maskMode = e.target.checked ? 'blur' : 'mosaic'; const amt = state.ovStyle.maskAmt > 0 ? state.ovStyle.maskAmt : 45; state.ovStyle.maskAmt = amt; if ($('ovMaskSlider')) $('ovMaskSlider').value = String(amt); if ($('ovMaskVal')) $('ovMaskVal').textContent = amt + '%'; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ maskMode: state.ovStyle.maskMode, maskAmt: amt }, true); });
    on('ovMaskSlider', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; const v = Number(e.target.value) || 0; state.ovStyle.maskAmt = v; if ($('ovMaskVal')) $('ovMaskVal').textContent = v > 0 ? (v + '%') : 'OFF'; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ maskMode: state.ovStyle.maskMode, maskAmt: v }, false); });
    on('ovStrokeSlider', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; const v = Number(e.target.value) || 3; state.ovStyle.strokeWidth = v; if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${v}px`; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ strokeWidth: v }, false); });

    const bindPlainPaste = (edEl, onDone) => {
      if (!edEl) return;
      edEl.addEventListener('drop', (ev) => { ev.preventDefault(); const pt = (ev.dataTransfer && ev.dataTransfer.getData('text/plain')) || ''; if (pt) { edEl.appendChild(document.createTextNode(pt.replace(/\r\n?/g, '\n'))); if (typeof onDone === 'function') onDone(); } });
      edEl.addEventListener('paste', (ev) => { ev.preventDefault(); const plain = (ev.clipboardData && ev.clipboardData.getData('text/plain')) || ''; if (!plain) return; const clean = plain.replace(/\r\n?/g, '\n'); const sel = window.getSelection(); if (sel && sel.rangeCount > 0 && edEl.contains(sel.getRangeAt(0).commonAncestorContainer)) { const rng = sel.getRangeAt(0); rng.deleteContents(); const frag = document.createDocumentFragment(); let lastN = null; clean.split('\n').forEach((pt, idx) => { if (idx > 0) { const br = document.createElement('br'); frag.appendChild(br); lastN = br; } if (pt.length > 0) { const tn = document.createTextNode(pt); frag.appendChild(tn); lastN = tn; } }); rng.insertNode(frag); if (lastN) { const nr = document.createRange(); nr.setStartAfter(lastN); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); } } else edEl.appendChild(document.createTextNode(clean)); if (typeof onDone === 'function') onDone(); });
    };
    const richEd = $('ovRichEditor');
    if (richEd) {
      richEd.addEventListener('keydown', (ev) => {
        if (!isComposing && ev.key === 'Backspace' && trySafeMergePrevLine(richEd)) { ev.preventDefault(); }
      });
      richEd.addEventListener('beforeinput', (ev) => {
        if (!isComposing && ev.inputType === 'deleteContentBackward' && trySafeMergePrevLine(richEd)) { ev.preventDefault(); return; }
        if (isComposing || !pendingTypingStyle || ev.inputType !== 'insertText' || !ev.data) return;
        ev.preventDefault();
        insertFlatAnchorSpan(richEd, pendingTypingStyle, ev.data);
        pendingStyleFromBlur = false;
        ensureParagraphWrappers(richEd);
        if (state.inlineEditId) commitInlineEditToItem();
      });
      richEd.addEventListener('compositionstart', () => {
        isComposing = true;
        if (pendingTypingStyle) { insertFlatAnchorSpan(richEd, pendingTypingStyle); pendingStyleFromBlur = false; }
      });
      richEd.addEventListener('compositionend', (ev) => {
        isComposing = false;
        if (pendingTypingStyle && ev && ev.data) {
          const spNow = getCaretSpan(richEd);
          const same = spNow && spNow.dataset && spNow.dataset.font === pendingTypingStyle.fontFamily && (spNow.dataset.color || '').toLowerCase() === (pendingTypingStyle.color || '').toLowerCase() && (spNow.dataset.bold === '1') === !!pendingTypingStyle.bold && (spNow.dataset.ul || 'none') === (pendingTypingStyle.underline || 'none');
          if (!same) wrapTextBeforeCaret(richEd, ev.data, pendingTypingStyle);
        }
        ensureParagraphWrappers(richEd);
        if (state.inlineEditId) commitInlineEditToItem();
      });
      richEd.addEventListener('input', () => {
        if (syncingOvUI || isComposing || !window.OverlayEditor) return;
        ensureParagraphWrappers(richEd);
        if (state.inlineEditId) commitInlineEditToItem();
      });
      richEd.addEventListener('keyup', (ev) => { if (ev.key === 'Enter' || ev.key === 'Backspace' || ev.key === 'Delete') ensureParagraphWrappers(richEd); if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(ev.key)) { pendingTypingStyle = null; pendingStyleFromBlur = false; } captureRichRange(richEd); syncWordBarFromCursor(richEd); });
      richEd.addEventListener('click', () => {
        if (pendingStyleFromBlur && pendingTypingStyle) { pendingStyleFromBlur = false; return; }
        pendingTypingStyle = null; captureRichRange(richEd); syncWordBarFromCursor(richEd);
      });
      richEd.addEventListener('contextmenu', (ev) => { if (/android/i.test(navigator.userAgent || '')) ev.preventDefault(); });
      bindPlainPaste(richEd, () => { ensureParagraphWrappers(richEd); if (state.inlineEditId) commitInlineEditToItem(); });
    }
    on('btnOvWordCancel', 'click', () => { if (state.inlineEditId) cancelInlineEdit(); else exitWordEditMode(true); });
    on('btnOvAddText', 'click', () => {
      if (!ensureEditReady()) return;
      if (state.inlineEditId) { closeInlineEdit(true); toast('문자 수정 완료'); return; }
      const runs = extractRunsFromRichEl($('ovRichEditor'));
      if (!runs.map((r) => r.text).join('').trim()) { toast('넣을 문자를 입력해 주세요'); if ($('ovRichEditor')) $('ovRichEditor').focus(); return; }
      if (window.OverlayEditor.addText(runs, state.ovStyle)) { toast('자동 줄바꿈 배치 완료 · [T]로 수정'); if ($('ovRichEditor')) { $('ovRichEditor').textContent = ''; $('ovRichEditor').blur(); } }
    });
    document.addEventListener('selectionchange', () => { const t = getActiveRichTarget(); if (t) captureRichRange(t); });

    on('btnOvFontPopup', 'click', openFontModal); on('btnCloseFontModal', 'click', closeFontModal);
    on('fontModal', 'click', (e) => { if (e.target === $('fontModal')) closeFontModal(); });
    on('fontTabBar', 'click', (e) => { const b = e.target.closest('.font-tab-btn'); if (!b) return; state.fontTab = Number(b.dataset.ftab) === 1 ? 1 : 0; state.fontPage = 0; renderFontModal(); });
    on('fontModalPager', 'click', (e) => { const b = e.target.closest('.font-pg-btn'); if (!b || b.disabled) return; state.fontPage = Number(b.dataset.fpg) || 0; renderFontModal(); });
    const fmEl = $('fontModal'), fmBody = $('fontModalBody');
    if (fmEl) {
      let fmLastY = 0;
      fmEl.addEventListener('touchstart', (ev) => {
        if (ev.touches && ev.touches.length === 1) fmLastY = ev.touches[0].clientY;
        if (fmBody && ev.target && ev.target.closest && ev.target.closest('#fontModalBody')) {
          const maxSc = fmBody.scrollHeight - fmBody.clientHeight;
          if (maxSc > 2) {
            if (fmBody.scrollTop <= 0) fmBody.scrollTop = 1;
            else if (fmBody.scrollTop >= maxSc) fmBody.scrollTop = maxSc - 1;
          }
        }
      }, { passive: true });
      fmEl.addEventListener('touchmove', (ev) => {
        if (!fmBody || !ev.target || !ev.target.closest || !ev.target.closest('#fontModalBody')) { ev.preventDefault(); return; }
        const maxSc = fmBody.scrollHeight - fmBody.clientHeight;
        if (maxSc <= 2 || !fmBody.classList.contains('can-scroll')) { ev.preventDefault(); return; }
        const curY = (ev.touches && ev.touches[0]) ? ev.touches[0].clientY : fmLastY;
        const dy = curY - fmLastY;
        fmLastY = curY;
        if ((fmBody.scrollTop <= 0 && dy > 0) || (fmBody.scrollTop >= maxSc - 1 && dy < 0)) ev.preventDefault();
      }, { passive: false });
      fmEl.addEventListener('wheel', (ev) => {
        if (!fmBody || !ev.target || !ev.target.closest || !ev.target.closest('#fontModalBody')) { ev.preventDefault(); return; }
        const maxSc = fmBody.scrollHeight - fmBody.clientHeight;
        if (maxSc <= 1 || (fmBody.scrollTop <= 0 && ev.deltaY < 0) || (fmBody.scrollTop >= maxSc - 1 && ev.deltaY > 0)) ev.preventDefault();
      }, { passive: false });
    }
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFontModal(); });
    on('fontModalBody', 'click', (e) => {
      const btn = e.target.closest('.font-opt-btn'); if (!btn || !isUnlocked()) return;
      const fam = btn.dataset.fam; state.ovStyle.fontFamily = fam; if ($('ovFontCurLabel')) $('ovFontCurLabel').textContent = getFontLabelByFam(fam); closeFontModal();
      if (window.ProStudio && window.ProStudio.loadFontLazy) window.ProStudio.loadFontLazy(fam);
      if (applyRichOrWhole({ fontFamily: fam })) return;
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fontFamily: fam }, true);
    });

    const wbEl = $('ovWordBar');
    if (wbEl) wbEl.addEventListener('pointerdown', (e) => { if (e.target && e.target.closest('button')) e.preventDefault(); });
    const applyWordInlineFmt = (patch) => applyRichOrWhole(patch);
    on('btnWordBold', 'click', () => { if (!isUnlocked()) return; state.ovStyle.bold = !state.ovStyle.bold; syncWordBarUI(); if (!applyWordInlineFmt({ bold: state.ovStyle.bold }) && window.OverlayEditor) window.OverlayEditor.updateSelected({ bold: state.ovStyle.bold }, true); });
    on('btnWordUnderline', 'click', () => { if (!isUnlocked()) return; const seq = ['none', 'solid', 'dashed', 'double']; const next = seq[(seq.indexOf(state.ovStyle.underline || 'none') + 1) % seq.length]; state.ovStyle.underline = next; state.ovStyle.colorTarget = (next !== 'none') ? 'ul' : 'text'; syncWordBarUI(); syncTextColorTargetUI(); if (next !== 'none') toast('밑줄 ' + (UL_NAMES[next] || '') + ' 선택 · 아래 색상 점으로 밑줄 색 변경 가능'); if (!applyWordInlineFmt({ underline: next, ulColor: next === 'none' ? '' : (state.ovStyle.ulColor || '') }) && window.OverlayEditor) { const sel = window.OverlayEditor.getSelected(); if (sel && sel.kind === 'text' && Array.isArray(sel.runs)) window.OverlayEditor.updateSelected({ runs: sel.runs.map((r) => Object.assign({}, r, { underline: next, ulColor: next === 'none' ? '' : (r.ulColor || state.ovStyle.ulColor || '') })) }, true); } });
    const stepWordSize = (d) => { if (!isUnlocked()) return; const cur = Number(state.ovStyle.fontSize) || 20; const next = Math.max(2, Math.min(60, cur + (d < 0 ? -1 : 1))); state.ovStyle.fontSize = next; syncWordBarUI(); syncTextSizeSliderUI(); if (!applyWordInlineFmt({ fontSize: next }) && window.OverlayEditor) window.OverlayEditor.updateSelected({ fontSize: next }, true); };
    on('btnWordSizeDec', 'click', () => stepWordSize(-1));
    on('btnWordSizeInc', 'click', () => stepWordSize(1));
    on('ovWordSizeVal', 'click', () => { if (!isUnlocked()) return; const entering = state.ovStyle.sizeSliderMode !== 'font'; state.ovStyle.sizeSliderMode = entering ? 'font' : ''; if (entering) dismissOvKeyboard(true); syncWordBarUI(); syncTextSizeSliderUI(); if (entering) toast('아래 슬라이더로 글크기(2~60)를 조절하세요'); });
    on('btnWordLH', 'click', () => { if (!isUnlocked()) return; const entering = state.ovStyle.sizeSliderMode !== 'lh'; state.ovStyle.sizeSliderMode = entering ? 'lh' : ''; if (entering) dismissOvKeyboard(true); syncWordBarUI(); syncTextSizeSliderUI(); if (entering) toast('아래 슬라이더로 줄간격(-8 ~ +2)을 조절하세요'); });
    on('btnOvSelClear', 'click', () => { savedRichRange = null; syncSelPinUI(); try { const ws = window.getSelection && window.getSelection(); if (ws && ws.rangeCount) ws.removeAllRanges(); } catch (_) {} });
    const syncOvKbState = () => {
      const ae = document.activeElement;
      const inStep4In = !!(ae && ae.closest && ae.closest('.card[data-step="4"] input, .card[data-step="4"] [contenteditable="true"]'));
      const vvH = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 700;
      const winH = window.innerHeight || vvH;
      document.body.classList.toggle('ov-kb-open', inStep4In && ((winH - vvH > 110) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)));
    };
    document.addEventListener('focusin', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('.card[data-step="4"]')) setTimeout(syncOvKbState, 60); });
    document.addEventListener('focusout', () => setTimeout(syncOvKbState, 120));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', syncOvKbState);
    on('ovWordAlignGroup', 'click', (e) => { const b = e.target.closest('.ov-wb-al'); if (!b || !isUnlocked()) return; const prevAl = state.ovStyle.align || 'center', nextAl = b.dataset.align || 'center'; state.ovStyle.align = nextAl; const ag = $('ovWordAlignGroup'); if (ag) ag.querySelectorAll('.ov-wb-al').forEach((x) => x.classList.toggle('active', x.dataset.align === nextAl)); if (nextAl === 'vertical') { syncWordBarUI(); if (window.OverlayEditor) window.OverlayEditor.updateSelected({ align: 'vertical' }, true); toast('세로정렬 적용 (엔터 무시 · 줄간격으로 세로 간격 조절)'); return; } const targetEl = getActiveRichTarget(); if (prevAl !== 'vertical' && targetEl && targetEl.textContent.trim() && (state.inlineEditId || document.activeElement === targetEl || (savedRichRange && targetEl.contains(savedRichRange.commonAncestorContainer)))) { if (applyAlignToCursorParagraph(targetEl, nextAl)) { if (state.inlineEditId) commitInlineEditToItem(); return; } } syncWordBarUI(); if (window.OverlayEditor) window.OverlayEditor.updateSelected({ align: nextAl }, true); });
    const syncMarksUI = (onM) => { if ($('ovRichEditor')) $('ovRichEditor').classList.toggle('show-marks', !!onM); if ($('btnWordMarks')) { $('btnWordMarks').classList.toggle('active', !!onM); $('btnWordMarks').setAttribute('aria-pressed', onM ? 'true' : 'false'); } };
    let marksOn = true; try { marksOn = (localStorage.getItem('picbox_word_marks') !== '0'); } catch (_) {}
    syncMarksUI(marksOn);
    on('btnWordMarks', 'click', () => { if (!isUnlocked()) return; marksOn = !marksOn; syncMarksUI(marksOn); try { localStorage.setItem('picbox_word_marks', marksOn ? '1' : '0'); } catch (_) {} toast(marksOn ? '엔터(↵) 표시 ON (저장 미포함)' : '엔터(↵) 표시 OFF'); });
    const renderWordEmojiTray = () => {
      const tray = $('ovWordEmojiTray'), grps = (window.ProStudio && window.ProStudio.EMOJI_GROUPS) ? window.ProStudio.EMOJI_GROUPS : [];
      if (!tray || !grps.length) return; tray.textContent = '';
      const tabs = document.createElement('div'); tabs.className = 'ov-we-tabs';
      grps.forEach((g, idx) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ov-we-tab' + (wordEmojiCat === idx ? ' active' : ''); b.textContent = g.label; b.onclick = () => { wordEmojiCat = idx; renderWordEmojiTray(); }; tabs.appendChild(b); });
      const grid = document.createElement('div'); grid.className = 'ov-we-grid';
      ((grps[wordEmojiCat] && grps[wordEmojiCat].list) || []).forEach((em) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ov-we-btn'; b.textContent = em;
        b.onclick = () => {
          const ed = $('ovRichEditor'); if (!ed || !isUnlocked()) return;
          const sel = window.getSelection(); let rng = (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) ? sel.getRangeAt(0) : (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer) ? savedRichRange.cloneRange() : null);
          const sp = createStyledSpan(em, getCurTypingBase(ed), false);
          if (rng) { rng.deleteContents(); rng.insertNode(sp); } else { ed.appendChild(sp); }
          if (sel) { const nr = document.createRange(); nr.setStart(sp.firstChild, em.length); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); savedRichRange = nr.cloneRange(); }
          ensureParagraphWrappers(ed); if (state.inlineEditId) commitInlineEditToItem(); ed.focus();
        };
        grid.appendChild(b);
      });
      tray.append(tabs, grid);
    };
    if ($('ovWordEmojiTray')) $('ovWordEmojiTray').addEventListener('pointerdown', (e) => { if (e.target && e.target.closest('button')) e.preventDefault(); });
    on('btnWordEmoji', 'click', () => { if (!isUnlocked()) return; const tray = $('ovWordEmojiTray'), btn = $('btnWordEmoji'); if (!tray || !btn) return; const open = tray.classList.toggle('hidden') === false; btn.classList.toggle('active', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) renderWordEmojiTray(); });
    on('btnWordCurve', 'click', () => {
      if (!isUnlocked() || !window.OverlayEditor || !window.OverlayEditor.setCurveEdit) return;
      const cs = window.OverlayEditor.getCurveState();
      if (!cs.isText) { toast('편집창에서 곡선을 줄 문자를 먼저 선택하세요'); return; }
      const next = !cs.active;
      window.OverlayEditor.setCurveEdit(next);
      if (next && $('ovWordEmojiTray')) { $('ovWordEmojiTray').classList.add('hidden'); if ($('btnWordEmoji')) $('btnWordEmoji').setAttribute('aria-expanded', 'false'); }
      syncWordCurveBarUI();
      toast(next ? '곡선 변곡 ON · 녹색 점을 끌어 무지개/S자 변형 (＋점추가 최대 5개)' : '변곡점 숨김 · 만든 곡선 모양은 그대로 유지됩니다');
    });
    on('btnCurveAdd', 'click', () => { if (!isUnlocked() || !window.OverlayEditor || !window.OverlayEditor.addCurvePoint) return; if (window.OverlayEditor.addCurvePoint()) { syncWordCurveBarUI(); toast('새 변곡점 추가됨 · 기존 곡선을 유지한 채 추가로 휘어 보세요'); } });
    on('btnCurveDel', 'click', () => { if (!isUnlocked() || !window.OverlayEditor || !window.OverlayEditor.removeCurvePoint) return; if (window.OverlayEditor.removeCurvePoint()) { syncWordCurveBarUI(); toast('마지막 변곡점 제거됨'); } });
    on('btnCurveReset', 'click', () => { if (!isUnlocked() || !window.OverlayEditor || !window.OverlayEditor.resetCurve) return; if (window.OverlayEditor.resetCurve()) { syncWordCurveBarUI(); toast('직선 문자로 복원되었습니다'); } });
    on('ovTextShadow', 'click', () => { if (!isUnlocked()) return; state.ovStyle.shadow = !state.ovStyle.shadow; state.ovStyle.sizeSliderMode = state.ovStyle.shadow ? 'shadow' : ''; syncOvShadowBtnUI(state.ovStyle.shadow); syncOvBgBtnUI(state.ovStyle.bgStyle); if (window.OverlayEditor) window.OverlayEditor.updateSelected({ shadow: state.ovStyle.shadow }, true); });
    on('ovTextBgGroup', 'click', (e) => {
      const b = e.target.closest('[data-bg]'); if (!b || !isUnlocked()) return;
      const k = b.dataset.bg || 'none';
      if (k === 'none') {
        state.ovStyle.bgStyle = 'none'; state.ovStyle.strokeOn = false; state.ovStyle.shadow = false; state.ovStyle.sizeSliderMode = 'font';
        syncOvShadowBtnUI(false); syncOvBgBtnUI('none');
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bgStyle: 'none', strokeOn: false, shadow: false }, true);
        return;
      }
      if (k === 'stroke') {
        state.ovStyle.strokeOn = !state.ovStyle.strokeOn;
        state.ovStyle.sizeSliderMode = state.ovStyle.strokeOn ? 'stroke' : '';
        syncOvBgBtnUI(state.ovStyle.bgStyle);
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ strokeOn: state.ovStyle.strokeOn }, true);
        return;
      }
      const isSameBox = (state.ovStyle.bgStyle === k);
      state.ovStyle.bgStyle = isSameBox ? 'none' : k;
      state.ovStyle.sizeSliderMode = isSameBox ? '' : 'bg';
      syncOvBgBtnUI(state.ovStyle.bgStyle);
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bgStyle: state.ovStyle.bgStyle, strokeOn: !!state.ovStyle.strokeOn }, true);
    });
    on('ovFontSizeSlider', 'pointerdown', () => { if (document.body.classList.contains('ov-kb-open')) dismissOvKeyboard(true); });
    on('ovFontSizeSlider', 'input', (e) => {
      if (!isUnlocked() || syncingOvUI) return;
      const mode = getActiveTextSliderMode();
      if (mode === 'lh') {
        const stStep = Math.max(-8, Math.min(2, Math.round(Number(e.target.value) || 0)));
        const mult = lhStepToMult(stStep);
        state.ovStyle.lineHeight = mult;
        if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = fmtLhStep(stStep);
        syncWordBarUI();
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ lineHeight: mult }, false);
        return;
      }
      if (mode === 'bg') {
        const pad = Math.max(30, Math.min(200, Number(e.target.value) || 100));
        state.ovStyle.bgPad = pad; if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = pad + '%';
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bgPad: pad }, false);
        return;
      }
      if (mode === 'stroke') {
        const sp = Math.max(0, Math.min(300, Number(e.target.value) || 0));
        state.ovStyle.strokePad = sp; if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = sp + '%';
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ strokePad: sp }, false);
        return;
      }
      if (mode === 'shadow') {
        const sa = Math.max(0, Math.min(300, Number(e.target.value) || 0));
        state.ovStyle.shadowAmt = sa; if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = sa + '%';
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ shadowAmt: sa }, false);
        return;
      }
      const v = Math.round(Math.max(2, Math.min(60, Number(e.target.value) || 20)) * 2) / 2; state.ovStyle.fontSize = v;
      if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = Number.isInteger(v) ? String(v) : v.toFixed(1); syncWordBarUI();
      if (!applyWordInlineFmt({ fontSize: v }) && window.OverlayEditor) window.OverlayEditor.updateSelected({ fontSize: v }, false);
    });

    on('ovTextColorTargetChk', 'change', (e) => { if (!isUnlocked()) return; state.ovStyle.colorTarget = e.target.checked ? 'bg' : 'text'; syncTextColorTargetUI(); });

    const applyColorChange = (col, recordUndo) => {
      if (state.ovStyle.tab === 'text' && state.ovStyle.colorTarget === 'bg') {
        if (col === 'transparent') { state.ovStyle.bgColor = ''; state.ovStyle.bgOpacity = 0; const s = window.OverlayEditor ? window.OverlayEditor.getSelected() : null; if (s && s.kind === 'text') window.OverlayEditor.updateSelected({ bgColor: '', bgOpacity: 0 }, recordUndo); syncTextColorTargetUI(); return; }
        state.ovStyle.bgColor = col;
        const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
        if (sel && sel.kind === 'text') {
          const patch = { bgColor: col };
          if (!sel.bgStyle || sel.bgStyle === 'none' || sel.bgStyle === 'stroke') { patch.bgStyle = 'rectBg'; patch.strokeOn = !!state.ovStyle.strokeOn; state.ovStyle.bgStyle = 'rectBg'; syncOvBgBtnUI('rectBg'); }
          window.OverlayEditor.updateSelected(patch, recordUndo);
        }
        syncTextColorTargetUI();
        return;
      }
      if (col === 'transparent') return;
      if (state.ovStyle.tab === 'text' && state.ovStyle.colorTarget === 'ul' && state.ovStyle.underline && state.ovStyle.underline !== 'none') {
        state.ovStyle.ulColor = col; syncTextColorTargetUI(); syncWordBarUI();
        const edU = $('ovRichEditor'), selU = window.getSelection();
        const activeRngU = (edU && selU && selU.rangeCount > 0 && edU.contains(selU.getRangeAt(0).commonAncestorContainer)) ? selU.getRangeAt(0) : (edU && savedRichRange && edU.contains(savedRichRange.commonAncestorContainer) ? savedRichRange : null);
        if (edU && activeRngU && !activeRngU.collapsed) {
          if (selU) { selU.removeAllRanges(); selU.addRange(activeRngU.cloneRange()); }
          applyStyleToRichSelection(edU, { ulColor: col }, false);
          if (state.inlineEditId) commitInlineEditToItem();
          return;
        }
        if (edU) { edU.querySelectorAll('span[data-ul]').forEach((sp) => { if (sp.dataset.ul && sp.dataset.ul !== 'none') { sp.dataset.ulColor = col; sp.style.textDecorationColor = col; } }); }
        if (state.inlineEditId) commitInlineEditToItem();
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ ulColor: col }, recordUndo);
        return;
      }
      state.ovStyle.color = col;
      syncTextColorTargetUI();
      const ed = $('ovRichEditor'), selObj = window.getSelection();
      const activeRng = (ed && selObj && selObj.rangeCount > 0 && ed.contains(selObj.getRangeAt(0).commonAncestorContainer)) ? selObj.getRangeAt(0) : (ed && savedRichRange && ed.contains(savedRichRange.commonAncestorContainer) ? savedRichRange : null);
      if (ed && activeRng && !activeRng.collapsed && state.ovStyle.tab === 'text') {
        if (selObj) { selObj.removeAllRanges(); selObj.addRange(activeRng.cloneRange()); }
        applyStyleToRichSelection(ed, { color: col }, false);
        pendingTypingStyle = null; pendingStyleFromBlur = false;
        syncEditorAutoContrast(col);
        if (state.inlineEditId) commitInlineEditToItem();
        return;
      }
      if (ed && state.ovStyle.tab === 'text') {
        ed.querySelectorAll('span[data-color]').forEach((sp) => { sp.dataset.color = col; sp.style.color = col; });
        pendingTypingStyle = null; pendingStyleFromBlur = false;
      }
      syncEditorAutoContrast(col);
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ color: col }, recordUndo);
    };
    if ($('ovColorPalette')) $('ovColorPalette').addEventListener('pointerdown', (e) => { if (e.target && e.target.closest('button')) e.preventDefault(); });
    on('ovColorPalette', 'click', (e) => { const sw = e.target.closest('.ov-swatch'); if (sw && isUnlocked()) applyColorChange(sw.dataset.color, true); });
    on('ovPickerWrap', 'click', (e) => { e.preventDefault(); e.stopPropagation(); if (!isUnlocked() || !window.ProStudio || !window.ProStudio.openColorPicker) return; const isBgTgt = (state.ovStyle.tab === 'text' && state.ovStyle.colorTarget === 'bg'); const isUlTgt = (state.ovStyle.tab === 'text' && state.ovStyle.colorTarget === 'ul' && state.ovStyle.underline && state.ovStyle.underline !== 'none'); const cur = isBgTgt ? (state.ovStyle.bgOpacity === 0 ? 'transparent' : (state.ovStyle.bgColor || '#111827')) : (isUlTgt ? (state.ovStyle.ulColor || state.ovStyle.color) : state.ovStyle.color); window.ProStudio.openColorPicker(cur, (hx) => applyColorChange(hx, true), null, { allowTransparent: isBgTgt }); });
    on('btnOvExpand', 'click', () => { if (!isUnlocked()) return; const st = $('ovStage'), b = $('btnOvExpand'); if (!st || !b) return; const big = st.classList.toggle('expanded'); b.textContent = big ? '기본⤡' : '크게⤢'; b.classList.toggle('on', big); setTimeout(() => { if (window.OverlayEditor && window.OverlayEditor.forceResize) window.OverlayEditor.forceResize(); const ts = $('ovToolsScroll'); if (big && ts) { const r = ts.getBoundingClientRect(), vh = window.innerHeight || 700; if (r.bottom > vh - 10) { const lift = Math.min(Math.max(0, r.top - 12), Math.round(r.bottom - vh + 24)); if (lift > 10) window.scrollBy({ top: lift, behavior: 'smooth' }); } } }, 240); });
    on('ovOpacitySlider', 'pointerdown', () => { if (document.body.classList.contains('ov-kb-open')) dismissOvKeyboard(true); });
    on('ovOpacitySlider', 'input', (e) => {
      if (!isUnlocked() || syncingOvUI) return;
      const v = Number(e.target.value) || 100;
      if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${v}%`;
      if (state.ovStyle.tab === 'text' && state.ovStyle.colorTarget === 'bg') {
        state.ovStyle.bgOpacity = v;
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bgOpacity: v }, false);
      } else {
        state.ovStyle.opacity = v;
        if (window.OverlayEditor) window.OverlayEditor.updateSelected({ opacity: v }, false);
      }
    });

    on('btnOvCompare', 'click', () => { if (!ensureEditReady()) return; closeInlineEdit(true); const onCmp = window.OverlayEditor.setCompareOrig(!window.OverlayEditor.getCompareOrig()); syncOverlayButtons(); toast(onCmp ? '원본 사진 비교 중 (다시 누르면 편집 복귀)' : '편집 결과로 복귀'); });
    on('btnOvUndo', 'click', runStage04Undo);
    on('btnOvRedo', 'click', runStage04Redo);
    const toolsSc = $('ovToolsScroll');
    if (toolsSc) {
      let liftLock = 0;
      const smartLiftIfAtBottom = () => {
        if (state.openAcc !== '4') return;
        const now = Date.now(); if (now - liftLock < 180) return;
        const nearEnd = (toolsSc.scrollTop + toolsSc.clientHeight) >= (toolsSc.scrollHeight - 10);
        if (!nearEnd) return;
        const r = toolsSc.getBoundingClientRect(), vh = window.innerHeight || 700;
        if (r.bottom > vh - 10) {
          const lift = Math.min(Math.max(0, r.top - 12), Math.round(r.bottom - vh + 24));
          if (lift > 10) { liftLock = now; window.scrollBy({ top: lift, behavior: 'smooth' }); }
        }
      };
      toolsSc.addEventListener('scroll', smartLiftIfAtBottom, { passive: true });
      toolsSc.addEventListener('touchend', smartLiftIfAtBottom, { passive: true });
    }
    on('btnOvDel', 'click', () => { if (ensureEditReady()) { closeInlineEdit(false); window.OverlayEditor.deleteSelected(); } });
    on('btnOvClear', 'click', () => { if (!ensureEditReady()) return; closeInlineEdit(false); window.OverlayEditor.clearAll(); toast('도형·문자·테두리·필터 전체 초기화'); });

    on('pvModeTabs', 'click', (e) => { const b = e.target.closest('.pv-mtab'); if (!b || !isUnlocked()) return; state.pvTab = b.dataset.pvtab === 'batch' ? 'batch' : 'worked'; state.iosBatchOffset = 0; renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); ensureAllPreviews(); });
    on('btnBatchEach', 'click', () => { if (!isUnlocked()) return; state.batchOutMode = 'each'; renderPreviewMetaAndSmart(state.pvViewIdx); });
    on('btnBatchZip', 'click', () => { if (!isUnlocked()) return; state.batchOutMode = 'zip'; renderPreviewMetaAndSmart(state.pvViewIdx); });
    on('btnAbortSave', 'click', () => { state.saveAborted = true; toast('현재 사진 완료 후 저장을 중단합니다…'); });

    on('btnPvToggleAll', 'click', () => { const tabIds = getTabPhotoIndices(); if (!isUnlocked() || !tabIds.length) return; const allOn = getTabSelectedIndices().length === tabIds.length; tabIds.forEach((i) => { if (state.pvTab === 'batch') state.photos[i].batchSelected = !allOn; else { state.photos[i].selected = !allOn; state.photos[i].userSelOverride = true; } }); state.iosBatchOffset = 0; renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); toast(allOn ? '전체 선택 해제됨' : `${tabIds.length}장 전체 선택`); });
    on('btnClosePvZoom', 'click', closePvZoomModal);
    on('pvZoomModal', 'click', (e) => { if (e.target === $('pvZoomModal')) closePvZoomModal(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePvZoomModal(); });

    const pvGridEl = $('pvThumbGrid');
    if (pvGridEl) {
      let lpTimer = null, lpFired = false, lpMoved = false, lpStartX = 0, lpStartY = 0, lpIdx = -1;
      pvGridEl.addEventListener('pointerdown', (e) => { if (!isUnlocked()) return; const btn = e.target.closest('.pv-th-item'); if (!btn) return; lpIdx = Number(btn.dataset.idx); lpFired = false; lpMoved = false; lpStartX = e.clientX; lpStartY = e.clientY; clearTimeout(lpTimer); lpTimer = setTimeout(() => { if (!lpMoved && lpIdx >= 0 && state.photos[lpIdx]) { lpFired = true; if (navigator.vibrate) { try { navigator.vibrate(15); } catch (_) {} } state.pvViewIdx = lpIdx; renderPreviewGrid(); renderPreviewMetaAndSmart(lpIdx); openPvZoomModal(lpIdx); } }, 450); });
      pvGridEl.addEventListener('pointermove', (e) => { if (lpIdx < 0) return; if (Math.hypot(e.clientX - lpStartX, e.clientY - lpStartY) > 8) { lpMoved = true; clearTimeout(lpTimer); } });
      const endPvPtr = () => { clearTimeout(lpTimer); if (lpIdx >= 0 && !lpFired && !lpMoved && state.photos[lpIdx]) { const ph = state.photos[lpIdx]; if (state.pvTab === 'batch') ph.batchSelected = (ph.batchSelected === false); else { ph.selected = (ph.selected === false); ph.userSelOverride = true; } state.iosBatchOffset = 0; state.pvViewIdx = lpIdx; renderPreviewGrid(); renderPreviewMetaAndSmart(lpIdx); } lpIdx = -1; lpFired = false; lpMoved = false; };
      pvGridEl.addEventListener('pointerup', endPvPtr);
      pvGridEl.addEventListener('pointercancel', () => { clearTimeout(lpTimer); lpIdx = -1; lpFired = false; lpMoved = false; });
    }
    const singlePvEl = $('previewImg');
    if (singlePvEl) {
      let sLp = null;
      singlePvEl.addEventListener('pointerdown', () => { clearTimeout(sLp); sLp = setTimeout(() => { const ids = getTabPhotoIndices(); if (ids.length === 1) openPvZoomModal(ids[0]); }, 450); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => singlePvEl.addEventListener(ev, () => clearTimeout(sLp)));
    }

    on('btnMainSave', 'click', () => executeSaveAction('main'));
    on('btnKakaoShare', 'click', () => executeSaveAction('kakao'));
    on('btnFileZip', 'click', () => executeSaveAction('file'));
    on('btnDocxSave', 'click', () => executeSaveAction('docx'));
    on('btnHwpxSave', 'click', () => executeSaveAction('hwpx'));
    on('btnPptxSave', 'click', () => executeSaveAction('pptx'));
  });
})();