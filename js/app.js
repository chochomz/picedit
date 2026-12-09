(function () {
  window.__PICEDIT_VER = '1.1.0';
  const MAX_OUT_PIXELS = 16000000;
  const state = {
    mode: 'id',
    presetId: 'passport',
    fmt: 'jpg',
    dpi: 300,
    maxKb: 0,
    pdfMode: 'fit',
    gifMode: 'single',
    swapped: false,
    userDimsDirty: false,
    adjMode: 'zoom',
    curZoom: 1,
    curRot: 0,
    photos: [],
    activeIdx: -1,
    lastResult: null
  };
  const $ = (id) => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const isUnlocked = () => {
    if (window.AppGate && typeof window.AppGate.isUnlocked === 'function' && window.AppGate.isUnlocked()) return true;
    const ws = $('workspace');
    return !!(ws && !ws.classList.contains('locked') && !ws.hasAttribute('inert'));
  };
  const toast = (msg) => {
    if (window.AppGate && typeof window.AppGate.toast === 'function') window.AppGate.toast(msg);
  };

  let previewTimer = null;
  let customLockRatio = 413 / 531;
  let syncingCustom = false;
  let openDd = null;

  const getPresets = () => (Array.isArray(window.AppPresets) && window.AppPresets.length ? window.AppPresets : [{ id: 'passport', name: '여권/운전/민증', cm: '3.5×4.5', w: 413, h: 531, mmW: 35, mmH: 45, isId: true, mode: 'id' }]);
  const getPreset = () => {
    const list = getPresets();
    return list.find((p) => p.id === state.presetId) || list[0];
  };
  const clampDim = (v) => Math.max(50, Math.min(9999, Math.round(v)));
  const capSafeDims = (w, h) => {
    const area = w * h;
    if (area <= MAX_OUT_PIXELS) return { w, h, capped: false };
    const k = Math.sqrt(MAX_OUT_PIXELS / area);
    return { w: Math.max(50, Math.round(w * k)), h: Math.max(50, Math.round(h * k)), capped: true };
  };
  const snapshotOpts = () => ({ fmt: state.fmt, dpi: state.dpi, maxKb: state.maxKb, pdfMode: state.pdfMode, gifMode: state.gifMode });
  const getPhotoOpts = (ph) => (ph && ph.opts ? ph.opts : snapshotOpts());
  const formatKbLabel = (kb) => {
    if (!kb) return '기본';
    if (kb === 1024) return '1mb';
    if (kb === 2048) return '2mb';
    return kb + 'kb';
  };
  const optsSummary = (o) => `${o.fmt}·${o.dpi}dpi·${formatKbLabel(o.maxKb)}`;
  const isSameOpts = (a, b) => a && b && a.fmt === b.fmt && a.dpi === b.dpi && a.maxKb === b.maxKb && a.pdfMode === b.pdfMode && a.gifMode === b.gifMode;

  const DD_MAP = {
    preset: { btn: 'presetTrigger', panel: 'presetPanel' },
    fmt: { btn: 'btnDdFmt', panel: 'panelFmt' },
    dpi: { btn: 'btnDdDpi', panel: 'panelDpi' },
    kb: { btn: 'btnDdKb', panel: 'panelKb' }
  };

  function closeAllDropdowns() {
    openDd = null;
    Object.keys(DD_MAP).forEach((k) => {
      const b = $(DD_MAP[k].btn), p = $(DD_MAP[k].panel);
      if (b) { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
      if (p) { p.classList.remove('open'); p.setAttribute('aria-hidden', 'true'); }
    });
  }

  function toggleDropdown(key) {
    if (!isUnlocked()) return;
    const willOpen = openDd !== key;
    closeAllDropdowns();
    if (willOpen && DD_MAP[key]) {
      openDd = key;
      const b = $(DD_MAP[key].btn), p = $(DD_MAP[key].panel);
      if (b) { b.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
      if (p) { p.classList.add('open'); p.setAttribute('aria-hidden', 'false'); }
    }
  }

  const MODE_LABELS = { id: '증명', portrait: '인물', object: '사물·기계', landscape: '풍경' };

  function syncAdjUI() {
    const sl = $('adjSlider'), valEl = $('adjVal'), chk = $('adjModeChk');
    if (chk) chk.checked = (state.adjMode === 'rot');
    if (!sl || !valEl) return;
    if (state.adjMode === 'rot') {
      sl.min = '-15'; sl.max = '15'; sl.step = '0.5';
      sl.value = String(state.curRot);
      valEl.textContent = `${state.curRot.toFixed(1)}°`;
    } else {
      sl.min = '0.2'; sl.max = '3'; sl.step = '0.01';
      sl.value = String(Math.max(0.2, Math.min(3, state.curZoom)));
      valEl.textContent = `${Math.round(state.curZoom * 100)}%`;
    }
  }

  function updateCardSummaries() {
    const p = getPreset();
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;
    const dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    const freeEl = $('customFree');
    const ratioTag = (freeEl && freeEl.checked) ? '-자유' : '';
    const extraFmt = state.fmt === 'pdf' ? `(${state.pdfMode})` : (state.fmt === 'gif' ? `(${state.gifMode === 'single' ? '개별' : '움짤'})` : '');

    if ($('sumCard1')) {
      $('sumCard1').textContent = `${MODE_LABELS[state.mode] || '증명'}-${p.name}(${dims.w}×${dims.h}${ratioTag})-${state.fmt}${extraFmt}-${state.dpi}dpi-${formatKbLabel(state.maxKb)}`;
    }
    if ($('sumCard2')) {
      if (!ph) {
        $('sumCard2').textContent = '사진 없음 (최대 5장)';
      } else {
        const ap = getPhotoOpts(ph), pd = snapshotOpts();
        const waitTxt = !isSameOpts(ap, pd) ? ` ▶ 대기:${optsSummary(pd)}` : '';
        $('sumCard2').textContent = `총 ${state.photos.length}장 · 현재 ${state.activeIdx + 1}번(${optsSummary(ap)})${waitTxt}`;
      }
    }
    if ($('sumCard3')) {
      const snapTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSnap()) ? '자석OFF' : '자석ON';
      const gmTxt = (window.CropSnapEngine && window.CropSnapEngine.getGuideMode() === 'grid') ? '3분할' : '얼굴선';
      const nm = FRAME_LABELS[p.id] || p.name;
      $('sumCard3').textContent = `${nm}(${dims.w}×${dims.h}) · 확대 ${Math.round(state.curZoom * 100)}% · 회전 ${state.curRot.toFixed(1)}° · ${snapTxt} · ${gmTxt}`;
    }
    if ($('sumCard4')) {
      const mDim = $('metaDim') ? $('metaDim').textContent : '-';
      const mSize = $('metaSize') ? $('metaSize').textContent : '-';
      const mName = $('metaName') ? $('metaName').textContent : '-';
      $('sumCard4').textContent = (ph && mName !== '-') ? `${mDim.replace(/\s+/g, '')} · ${mSize} · ${mName}` : '미리보기 대기 중';
    }
  }

  function updateDropdownLabels() {
    const p = getPreset();
    if ($('presetCurName')) $('presetCurName').textContent = p.name;
    if ($('presetCurSub')) $('presetCurSub').textContent = p.cm;
    if ($('valFmt')) $('valFmt').textContent = state.fmt;
    if ($('valDpi')) $('valDpi').textContent = String(state.dpi);
    if ($('valKb')) $('valKb').textContent = formatKbLabel(state.maxKb);
    updateCardSummaries();
  }

  const FRAME_LABELS = {
    passport: '여권', half: '반명함', id45: '4×5', id57: '5×7', small: '소형',
    portrait_bust: '3:4', portrait_sns: '4:5', portrait_full: '9:16',
    obj_square: '1:1', obj_std: '4:3', obj_detail: '4:5',
    land_wide: '16:9', land_cinema: '21:9', land_pano: '3:1'
  };

  function getModeFrameSpecs() {
    const freeEl = $('customFree');
    if (freeEl && freeEl.checked) return [];
    const cur = getPreset();
    if (cur.id === 'daily' || cur.id === 'custom' || state.userDimsDirty) return [];
    return getPresets().filter((p) => p.mode === state.mode && p.w > 0 && p.h > 0).map((p) => ({
      id: p.id,
      label: FRAME_LABELS[p.id] || p.name,
      w: state.swapped ? p.h : p.w,
      h: state.swapped ? p.w : p.h,
      mmW: state.swapped ? p.mmH : p.mmW,
      mmH: state.swapped ? p.mmW : p.mmH,
      isId: !!p.isId
    }));
  }

  function renderCropFrameBar() {
    const bar = $('cropFrameBar');
    if (!bar) return;
    bar.textContent = '';
    const specs = getPresets().filter((p) => p.mode === state.mode && p.w > 0 && p.h > 0);
    if (specs.length < 2) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    specs.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cf-chip' + (p.id === state.presetId ? ' active' : '');
      b.dataset.pid = p.id;
      b.textContent = FRAME_LABELS[p.id] || p.name;
      bar.appendChild(b);
    });
  }

  function updateFramesToggleBtn() {
    if (!$('btnFramesToggle') || !window.CropSnapEngine) return;
    const multiOn = !!(window.CropSnapEngine.getShowPresetFrames && window.CropSnapEngine.getShowPresetFrames()) &&
      !(window.CropSnapEngine.isFocusedFrame && window.CropSnapEngine.isFocusedFrame());
    $('btnFramesToggle').classList.toggle('on', multiOn);
  }

  function syncCropFrames(keepTransform, focusOn) {
    renderCropFrameBar();
    if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) {
      window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, !!keepTransform, focusOn);
    }
    updateFramesToggleBtn();
  }

  function switchPresetInPlace(presetId) {
    if (!isUnlocked()) return;
    const target = getPresets().find((p) => p.id === presetId);
    if (!target) return;
    state.presetId = target.id;
    const freeEl = $('customFree');
    if (freeEl && freeEl.checked) freeEl.checked = false;
    syncInputsFromPreset(true);
    const gm = target.guide || (target.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) {
      window.CropSnapEngine.setGuideMode(gm);
      if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(target));
    }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets();
    renderCropFrameBar();
    const ph = state.photos[state.activeIdx];
    const dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) {
      window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true, true);
    }
    updateFramesToggleBtn();
    if (ph) {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(updateLivePreview, 90);
      toast(`${target.name} (${dims.w}×${dims.h}) 집중 확대 — [규격선]으로 전체비교`);
    }
  }

  function resolveSnapModeForPreset(p) {
    if (p && p.snapMode) return p.snapMode;
    if (state.mode === 'object') return 'object';
    if (state.mode === 'landscape') return 'landscape';
    return 'portrait';
  }

  function computePresetDims(p, dpi, photo, swapped) {
    let w = p.w || 800, h = p.h || 800;
    if (p.isId) {
      const sc = (dpi || 300) / 300;
      w = clampDim(p.w * sc);
      h = clampDim(p.h * sc);
    } else if (p.id === 'daily') {
      const rw = photo ? photo.width : 1080, rh = photo ? photo.height : 1440;
      if (rw >= rh) { w = 1080; h = clampDim((1080 * rh) / rw); }
      else { h = 1080; w = clampDim((1080 * rw) / rh); }
    } else if (p.id === 'custom') {
      const cw = $('customW'), ch = $('customH');
      w = clampDim(parseInt(cw ? cw.value : '800', 10) || 800);
      h = clampDim(parseInt(ch ? ch.value : '800', 10) || 800);
    }
    if (swapped) [w, h] = [h, w];
    const safe = capSafeDims(w, h);
    return { w: safe.w, h: safe.h };
  }

  function syncInputsFromPreset(forceResetDirty) {
    const p = getPreset();
    const ph = state.photos[state.activeIdx];
    const dims = computePresetDims(p, state.dpi, ph, state.swapped);
    if (forceResetDirty) state.userDimsDirty = false;
    syncingCustom = true;
    if ($('customW')) $('customW').value = String(dims.w);
    if ($('customH')) $('customH').value = String(dims.h);
    syncingCustom = false;
    customLockRatio = dims.w / dims.h;
  }

  function getActiveBaseRatio() {
    const p = getPreset();
    if (p.id === 'custom') {
      const ph = state.photos[state.activeIdx];
      if (ph && ph.width > 0 && ph.height > 0) {
        return state.swapped ? (ph.height / ph.width) : (ph.width / ph.height);
      }
      return customLockRatio > 0 ? customLockRatio : 1;
    }
    const ph = state.photos[state.activeIdx];
    const base = computePresetDims(p, 300, ph, state.swapped);
    return base.w / base.h;
  }

  function syncCustomFromRatio(anchor) {
    const freeEl = $('customFree'), cw = $('customW'), ch = $('customH');
    if (syncingCustom || !cw || !ch || (freeEl && freeEl.checked)) return;
    const ratio = getActiveBaseRatio();
    customLockRatio = ratio;
    const wVal = parseFloat(cw.value);
    const hVal = parseFloat(ch.value);
    syncingCustom = true;
    if (anchor === 'h' && hVal > 0) cw.value = String(clampDim(hVal * ratio));
    else if (wVal > 0) ch.value = String(clampDim(wVal / ratio));
    syncingCustom = false;
  }

  function onCustomDimInput(changed) {
    if (syncingCustom) return;
    const cw = $('customW'), ch = $('customH'), freeEl = $('customFree');
    if (!cw || !ch) return;
    const el = changed === 'w' ? cw : ch;
    const clean = el.value.replace(/[^\d]/g, '').slice(0, 4);
    if (el.value !== clean) el.value = clean;
    state.userDimsDirty = true;
    const free = !!(freeEl && freeEl.checked);
    const wVal = parseFloat(cw.value);
    const hVal = parseFloat(ch.value);
    if (!free) {
      const ratio = getActiveBaseRatio();
      customLockRatio = ratio;
      syncingCustom = true;
      if (changed === 'w' && wVal > 0) ch.value = String(clampDim(wVal / ratio));
      else if (changed === 'h' && hVal > 0) cw.value = String(clampDim(hVal * ratio));
      syncingCustom = false;
    } else if (wVal > 0 && hVal > 0) {
      customLockRatio = wVal / hVal;
    }
    syncCropAspect();
  }

  function onCustomDimBlur(changed) {
    const el = changed === 'w' ? $('customW') : $('customH');
    if (!el) return;
    const cur = parseInt(el.value, 10);
    el.value = String(clampDim(isNaN(cur) ? 800 : cur));
    const freeEl = $('customFree');
    if (!freeEl || !freeEl.checked) syncCustomFromRatio(changed);
    syncCropAspect();
  }

  function getTargetDims(photo, optsOverride) {
    const p = getPreset();
    const dpi = optsOverride ? optsOverride.dpi : state.dpi;
    const freeEl = $('customFree');
    const free = !!(freeEl && freeEl.checked);
    let w, h, aspect;
    if (p.id === 'custom' || state.userDimsDirty) {
      const cw = $('customW'), ch = $('customH');
      w = clampDim(parseInt(cw ? cw.value : '800', 10) || p.w || 800);
      h = clampDim(parseInt(ch ? ch.value : '800', 10) || p.h || 800);
      const safe = capSafeDims(w, h);
      w = safe.w; h = safe.h;
      aspect = free ? NaN : (w / h);
    } else {
      const d = computePresetDims(p, dpi, photo, state.swapped);
      w = d.w; h = d.h;
      aspect = free ? NaN : (w / h);
    }
    return { w, h, aspect, mmW: state.swapped ? p.mmH : p.mmW, mmH: state.swapped ? p.mmW : p.mmH, p };
  }

  function updateApplyUI() {
    const total = state.photos.length;
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;
    const btnOne = $('btnApplyOne'), btnAll = $('btnApplyAll');
    if (btnOne && btnAll) {
      btnOne.disabled = !ph;
      btnAll.disabled = total === 0;
      btnOne.textContent = ph ? `선택적용(${state.activeIdx + 1}번)` : '선택적용';
      btnAll.textContent = total > 0 ? `일괄적용(${total}장)` : '일괄적용';
      if (!ph) {
        btnOne.classList.remove('pending');
        btnAll.classList.remove('pending');
      } else {
        const applied = getPhotoOpts(ph);
        const pending = snapshotOpts();
        btnOne.classList.toggle('pending', !isSameOpts(applied, pending));
        btnAll.classList.toggle('pending', state.photos.some((item) => !isSameOpts(getPhotoOpts(item), pending)));
      }
    }
    updateCardSummaries();
  }

  function renderPresets() {
    const box = $('presetList');
    if (!box) return;
    box.textContent = '';
    const ph = state.photos[state.activeIdx];
    const all = getPresets();
    const matched = all.filter((p) => p.mode === state.mode || p.mode === 'all');
    const list = matched.length ? matched : all;
    list.forEach((p) => {
      const act = p.id === state.presetId;
      let px = '직접설정';
      if (p.id === 'daily') px = '비율유지';
      else if (p.id !== 'custom') {
        const d = computePresetDims(p, state.dpi, ph, false);
        px = `${d.w}×${d.h}`;
      }
      const lb = document.createElement('label'); lb.className = 'preset-item' + (act ? ' active' : '');
      const inp = document.createElement('input'); inp.type = 'radio'; inp.name = 'preset'; inp.value = p.id; inp.checked = act;
      const sName = document.createElement('span'); sName.className = 'p-name'; sName.textContent = p.name;
      const sCm = document.createElement('span'); sCm.className = 'p-cm'; sCm.textContent = p.cm;
      const sPx = document.createElement('span'); sPx.className = 'p-px'; sPx.textContent = px;
      lb.append(inp, sName, sCm, sPx);
      lb.addEventListener('click', () => {
        if (!isUnlocked()) return;
        state.presetId = p.id;
        state.swapped = false;
        syncInputsFromPreset(true);
        const gm = p.guide || (p.isId ? 'face' : 'grid');
        if (window.CropSnapEngine) {
          window.CropSnapEngine.setGuideMode(gm);
          if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(p));
        }
        if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
        renderPresets();
        syncCropFrames(true);
        syncCropAspect();
        closeAllDropdowns();
      });
      box.appendChild(lb);
    });
    updateDropdownLabels();
    const cur = getTargetDims(ph);
    if ($('presetBadge')) $('presetBadge').textContent = `${cur.w}×${cur.h}`;
  }

  function selectMode(mode) {
    state.mode = mode;
    const mb = $('modeBar');
    if (mb) {
      mb.querySelectorAll('.mode-chip').forEach((b) => {
        const on = b.dataset.mode === mode;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const all = getPresets();
    const firstPreset = all.find((p) => p.mode === mode) || all[0];
    state.presetId = firstPreset.id;
    state.swapped = false;
    syncInputsFromPreset(true);
    const gm = firstPreset.guide || (firstPreset.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) {
      window.CropSnapEngine.setGuideMode(gm);
      if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(firstPreset));
    }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets();
    syncCropFrames(false, false);
    syncCropAspect();
    closeAllDropdowns();
  }

  function renderSlots() {
    const slots = $('photoSlots');
    if (slots) {
      slots.querySelectorAll('.slot-btn').forEach((btn, i) => {
        const ph = state.photos[i];
        btn.textContent = '';
        if (ph) {
          btn.disabled = false; btn.classList.add('filled'); btn.classList.toggle('active', i === state.activeIdx);
          btn.style.backgroundImage = `url("${ph.safeUrl}")`;
          const numEl = document.createElement('span'); numEl.className = 'slot-num'; numEl.textContent = String(i + 1);
          const tagEl = document.createElement('span'); tagEl.className = 'slot-tag'; tagEl.textContent = getPhotoOpts(ph).fmt;
          btn.append(numEl, tagEl);
        } else {
          btn.disabled = true; btn.classList.remove('filled', 'active'); btn.style.backgroundImage = '';
          btn.textContent = '';
        }
      });
    }
    if ($('photoCount')) $('photoCount').textContent = `${state.photos.length} / 5`;
    const hasPhotos = state.photos.length > 0;
    if ($('btnDelPhoto')) $('btnDelPhoto').disabled = state.activeIdx < 0;
    if ($('btnQuickSave')) $('btnQuickSave').disabled = !hasPhotos;
    if ($('adjSlider')) $('adjSlider').disabled = state.activeIdx < 0;
    updateApplyUI();
  }

  function saveCurrentCropData() {
    if (state.activeIdx >= 0 && state.photos[state.activeIdx] && window.CropSnapEngine) {
      const d = window.CropSnapEngine.getData();
      if (d) state.photos[state.activeIdx].cropData = d;
    }
  }

  function selectPhoto(idx) {
    saveCurrentCropData();
    state.activeIdx = idx;
    renderSlots();
    const imgEl = $('cropImage'), emptyEl = $('cropEmpty');
    if (idx < 0 || !state.photos[idx]) {
      if (window.CropSnapEngine) window.CropSnapEngine.destroy();
      if (imgEl) { imgEl.classList.add('hidden'); imgEl.removeAttribute('src'); }
      if (emptyEl) emptyEl.classList.remove('hidden');
      if ($('previewImg')) { $('previewImg').classList.add('hidden'); $('previewImg').removeAttribute('src'); }
      if ($('previewNone')) $('previewNone').classList.remove('hidden');
      ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => { if ($(k)) $(k).textContent = '-'; });
      if ($('statusText')) $('statusText').textContent = '대기';
      state.curZoom = 1; state.curRot = 0;
      syncAdjUI();
      updateCardSummaries();
      return;
    }
    const ph = state.photos[idx], opts = getPhotoOpts(ph);
    if (!state.userDimsDirty && (state.presetId === 'daily' || state.presetId === 'custom')) {
      syncInputsFromPreset(false);
    }
    const dims = getTargetDims(ph, opts);
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (emptyEl) emptyEl.classList.add('hidden');
    if (imgEl) imgEl.src = ph.safeUrl;
    state.curRot = Number((ph.cropData && ph.cropData.rotate) || 0);
    state.curZoom = 1;
    syncAdjUI();
    updateCardSummaries();

    if (window.CropSnapEngine) {
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, false, false);
      updateFramesToggleBtn();
      if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(getPreset()));
      window.CropSnapEngine.init(imgEl, dims.aspect, ph.cropData, (resetZoom, relZoom) => {
        if (resetZoom) {
          state.curZoom = 1;
        } else if (typeof relZoom === 'number' && isFinite(relZoom)) {
          state.curZoom = Math.max(0.2, Math.min(5, relZoom));
        }
        syncAdjUI();
        updateCardSummaries();
        clearTimeout(previewTimer);
        previewTimer = setTimeout(updateLivePreview, 140);
      }, ph.snapMap || null);

      if (!ph.snapMap && !ph._analyzing && window.CropSnapEngine.analyzeImage) {
        ph._analyzing = true;
        window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => {
          ph._analyzing = false;
          ph.snapMap = res;
          if (state.photos[state.activeIdx] === ph && window.CropSnapEngine.setSnapData) {
            window.CropSnapEngine.setSnapData(res);
          }
        });
      }
    }
  }

  function syncCropAspect() {
    const ph = state.photos[state.activeIdx];
    const opts = ph ? getPhotoOpts(ph) : snapshotOpts();
    const dims = getTargetDims(ph, opts);
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    updateCardSummaries();
    if (ph && window.CropSnapEngine) {
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true);
      window.CropSnapEngine.setAspectRatio(dims.aspect);
      clearTimeout(previewTimer);
      previewTimer = setTimeout(updateLivePreview, 140);
    }
  }

  function makeFileName(index, total, optsOverride) {
    const ph = state.photos[index] || state.photos[0];
    const opts = optsOverride || getPhotoOpts(ph);
    const p = getPreset(), dims = getTargetDims(ph, opts);
    const clean = p.name.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'picedit';
    const suf = total > 1 ? `_${index + 1}` : '';
    return `${clean}_${dims.w}x${dims.h}_${opts.dpi}dpi${suf}.${opts.fmt}`;
  }

  async function updateLivePreview() {
    if (state.activeIdx < 0 || !state.photos[state.activeIdx] || !window.CropSnapEngine) return;
    const ph = state.photos[state.activeIdx], opts = getPhotoOpts(ph);
    const dims = getTargetDims(ph, opts);
    const canvas = window.CropSnapEngine.renderCanvas(dims.w, dims.h, opts.fmt !== 'png');
    if (!canvas) return;
    if ($('statusText')) $('statusText').textContent = '계산중…';
    const blob = await window.ImageConverter.toRasterBlob(canvas, opts.fmt === 'png' ? 'png' : 'jpg', opts.dpi, opts.maxKb);
    canvas.width = 0; canvas.height = 0;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    const pvUrl = URL.createObjectURL(blob);
    state.lastResult = { files: null, previewUrl: pvUrl };
    if ($('previewImg')) { $('previewImg').src = pvUrl; $('previewImg').classList.remove('hidden'); }
    if ($('previewNone')) $('previewNone').classList.add('hidden');
    const kb = (blob.size / 1024).toFixed(1);
    if ($('metaDim')) $('metaDim').textContent = `${dims.w} × ${dims.h} px`;
    if ($('metaSpec')) $('metaSpec').textContent = `${opts.fmt} / ${opts.dpi}dpi / ${formatKbLabel(opts.maxKb)}` + (state.photos.length > 1 ? ` (${state.activeIdx + 1}/${state.photos.length})` : '');
    if ($('metaSize')) $('metaSize').textContent = (opts.fmt === 'jpg' || opts.fmt === 'png') ? `${kb} KB` : `약 ${kb} KB (${opts.fmt})`;
    if ($('metaName')) $('metaName').textContent = makeFileName(state.activeIdx, state.photos.length, opts);
    if ($('statusText')) $('statusText').textContent = '변환 준비 완료';
    updateCardSummaries();
  }

  async function buildFinalFiles() {
    saveCurrentCropData();
    if ($('statusText')) $('statusText').textContent = '변환 중…';
    const items = [], total = state.photos.length;
    for (let i = 0; i < total; i++) {
      const ph = state.photos[i], opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts);
      const c = (i === state.activeIdx && window.CropSnapEngine && window.CropSnapEngine.getInstance())
        ? window.CropSnapEngine.renderCanvas(dims.w, dims.h, opts.fmt !== 'png')
        : await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, opts.fmt !== 'png');
      items.push({ canvas: c, dims, opts, idx: i });
    }
    const out = [];
    const allPdfSame = items.length > 0 && items.every((x) => x.opts.fmt === 'pdf' && x.opts.pdfMode === items[0].opts.pdfMode && x.opts.dpi === items[0].opts.dpi);
    const allGifAnimSame = items.length > 1 && items.every((x) => x.opts.fmt === 'gif' && x.opts.gifMode !== 'single' && x.opts.gifMode === items[0].opts.gifMode);

    if (allPdfSame) {
      const f = items[0];
      out.push({
        name: makeFileName(0, 1, f.opts),
        blob: await window.ImageConverter.toPdfBlob(items.map((x) => x.canvas), { dpi: f.opts.dpi, pdfMode: f.opts.pdfMode, mmW: f.dims.mmW, mmH: f.dims.mmH })
      });
    } else if (allGifAnimSame) {
      const bw = items[0].canvas.width, bh = items[0].canvas.height;
      const norm = items.map((x) => {
        if (x.canvas.width === bw && x.canvas.height === bh) return x.canvas;
        const nc = document.createElement('canvas'); nc.width = bw; nc.height = bh; nc.getContext('2d').drawImage(x.canvas, 0, 0, bw, bh); return nc;
      });
      out.push({ name: makeFileName(0, 1, items[0].opts), blob: window.ImageConverter.toGifBlob(norm, items[0].opts.gifMode === 'anim500' ? 500 : 1000) });
      norm.forEach((c, idx) => { if (c !== items[idx].canvas) { c.width = 0; c.height = 0; } });
    } else {
      for (const it of items) {
        if (it.opts.fmt === 'pdf') {
          out.push({
            name: makeFileName(it.idx, total, it.opts),
            blob: await window.ImageConverter.toPdfBlob([it.canvas], { dpi: it.opts.dpi, pdfMode: it.opts.pdfMode, mmW: it.dims.mmW, mmH: it.dims.mmH })
          });
        } else if (it.opts.fmt === 'gif') {
          out.push({ name: makeFileName(it.idx, total, it.opts), blob: window.ImageConverter.toGifBlob([it.canvas], 0) });
        } else {
          out.push({
            name: makeFileName(it.idx, total, it.opts),
            blob: await window.ImageConverter.toRasterBlob(it.canvas, it.opts.fmt, it.opts.dpi, it.opts.maxKb)
          });
        }
      }
    }
    items.forEach((x) => { x.canvas.width = 0; x.canvas.height = 0; });
    const kb = (out.reduce((s, f) => s + f.blob.size, 0) / 1024).toFixed(1);
    if ($('metaSize')) $('metaSize').textContent = out.length > 1 ? `총 ${kb} KB (${out.length}개)` : `${kb} KB`;
    if ($('statusText')) $('statusText').textContent = '변환 완료';
    updateCardSummaries();
    state.lastResult = Object.assign(state.lastResult || {}, { files: out });
    return out;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function saveViaPickerOrDownload(blob, filename) {
    if (window.showSaveFilePicker && !/iphone|ipad|android/i.test(navigator.userAgent)) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: '변환 파일', accept: { [blob.type || 'application/octet-stream']: ['.' + filename.split('.').pop()] } }] });
        const w = await h.createWritable(); await w.write(blob); await w.close();
        toast('선택 폴더에 저장 완료'); return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    triggerDownload(blob, filename); toast('저장 완료: ' + filename);
  }
  async function runOsShare(files) {
    const sf = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
    if (navigator.canShare && navigator.canShare({ files: sf })) {
      try { await navigator.share({ files: sf, title: '변환된 사진' }); return true; }
      catch (e) { if (e && e.name === 'AbortError') return true; }
    }
    return false;
  }

  window.addEventListener('app:logout', () => {
    closeAllDropdowns();
    clearTimeout(previewTimer);
    if (window.CropSnapEngine) window.CropSnapEngine.destroy();
    state.photos.forEach((ph) => { if (ph && ph.safeUrl) URL.revokeObjectURL(ph.safeUrl); if (ph) ph.snapMap = null; });
    state.photos = [];
    state.activeIdx = -1;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    state.lastResult = null;
    if ($('fileInput')) $('fileInput').value = '';
    selectPhoto(-1);
  });

  // === 풀다운 & 외부 클릭 단일 위임 (DOM 타이밍/부분갱신과 무관하게 100% 동작) ===
  document.addEventListener('click', (e) => {
    const trig = e.target && e.target.closest ? e.target.closest('.dd-trigger[data-dd]') : null;
    if (trig) {
      e.preventDefault();
      toggleDropdown(trig.dataset.dd);
      return;
    }
    if (openDd && !(e.target && e.target.closest && e.target.closest('.dd-wrap, .dd-opt-grid, .dd-opt-panel'))) {
      closeAllDropdowns();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    try {
      syncInputsFromPreset(true);
      renderPresets();
      renderCropFrameBar();
      renderSlots();
      syncAdjUI();
      updateCardSummaries();
      if (window.CropSnapEngine && window.CropSnapEngine.setOnFrameSelect) {
        window.CropSnapEngine.setOnFrameSelect((id) => switchPresetInPlace(id));
      }
    } catch (err) {
      toast('초기화 오류: ' + (err && err.message));
    }

    on('modeBar', 'click', (e) => {
      const b = e.target.closest('.mode-chip');
      if (!b || !isUnlocked()) return;
      selectMode(b.dataset.mode);
    });

    const bindDdOpt = (id, key, cb) => on(id, 'click', (e) => {
      const b = e.target.closest('.dd-opt-item, .seg');
      if (!b || !isUnlocked()) return;
      const raw = b.dataset[Object.keys(b.dataset)[0]];
      state[key] = isNaN(raw) ? raw : Number(raw);
      const grp = $(id);
      if (grp) grp.querySelectorAll('.dd-opt-item, .seg').forEach((x) => x.classList.toggle('active', x === b));
      updateDropdownLabels();
      updateApplyUI();
      cb();
    });
    bindDdOpt('fmtGroup', 'fmt', () => {
      if ($('pdfOptRow')) $('pdfOptRow').classList.toggle('hidden', state.fmt !== 'pdf');
      if ($('gifOptRow')) $('gifOptRow').classList.toggle('hidden', state.fmt !== 'gif');
      closeAllDropdowns();
    });
    bindDdOpt('dpiGroup', 'dpi', () => {
      if (!state.userDimsDirty) syncInputsFromPreset(false);
      renderPresets();
      syncCropAspect();
      closeAllDropdowns();
    });
    bindDdOpt('kbGroup', 'maxKb', () => { closeAllDropdowns(); });
    bindDdOpt('pdfModeGroup', 'pdfMode', () => {});
    bindDdOpt('gifModeGroup', 'gifMode', () => {});

    on('btnApplyOne', 'click', () => {
      if (!isUnlocked() || state.activeIdx < 0 || !state.photos[state.activeIdx]) return;
      const snap = snapshotOpts();
      state.photos[state.activeIdx].opts = snap;
      renderSlots();
      syncCropAspect();
      toast(`${state.activeIdx + 1}번 사진에 ${optsSummary(snap)} 적용`);
    });

    on('btnApplyAll', 'click', () => {
      if (!isUnlocked() || !state.photos.length) return;
      const snap = snapshotOpts();
      state.photos.forEach((ph) => { ph.opts = Object.assign({}, snap); });
      renderSlots();
      syncCropAspect();
      toast(`전체 ${state.photos.length}장에 ${optsSummary(snap)} 일괄적용`);
    });

    on('customW', 'input', () => onCustomDimInput('w'));
    on('customH', 'input', () => onCustomDimInput('h'));
    on('customW', 'blur', () => onCustomDimBlur('w'));
    on('customH', 'blur', () => onCustomDimBlur('h'));
    on('customFree', 'change', () => {
      const f = $('customFree');
      if (f && !f.checked) syncCustomFromRatio('w');
      syncCropAspect();
    });

    on('btnAddPhoto', 'click', () => {
      if (!isUnlocked()) return;
      if (state.photos.length >= 5) { toast('최대 5장까지 가능'); return; }
      const fi = $('fileInput');
      if (fi) { fi.value = ''; fi.click(); }
    });

    on('fileInput', 'change', async (e) => {
      if (!isUnlocked()) return;
      const list = Array.from(e.target.files || []).slice(0, 5 - state.photos.length);
      if (!list.length) return;
      if ($('statusText')) $('statusText').textContent = '사진 불러오는 중…';
      let first = -1;
      const initOpts = snapshotOpts();
      for (const file of list) {
        try {
          const safe = await window.ImageConverter.loadSafeImage(file);
          if (first === -1) first = state.photos.length;
          const ph = { id: Date.now() + Math.random(), name: file.name, safeUrl: safe.url, width: safe.width, height: safe.height, cropData: null, snapMap: null, _analyzing: true, opts: Object.assign({}, initOpts) };
          state.photos.push(ph);
          if (window.CropSnapEngine && window.CropSnapEngine.analyzeImage) {
            window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => {
              ph._analyzing = false;
              ph.snapMap = res;
              if (state.photos[state.activeIdx] === ph && window.CropSnapEngine.setSnapData) {
                window.CropSnapEngine.setSnapData(res);
              }
            });
          }
        } catch (err) {
          toast(err && err.message === 'FILE_TOO_LARGE' ? '50MB 이하 이미지만 지원' : '지원하지 않는 이미지 형식');
        }
      }
      renderSlots();
      if (first >= 0) selectPhoto(first);
    });

    on('photoSlots', 'click', (e) => {
      const b = e.target.closest('.slot-btn');
      if (b && !b.disabled && isUnlocked()) selectPhoto(Number(b.dataset.idx));
    });

    on('btnDelPhoto', 'click', () => {
      if (state.activeIdx < 0 || !isUnlocked()) return;
      const rm = state.photos.splice(state.activeIdx, 1)[0];
      if (rm) { URL.revokeObjectURL(rm.safeUrl); rm.snapMap = null; }
      const next = state.photos.length ? Math.min(state.activeIdx, state.photos.length - 1) : -1;
      state.activeIdx = -1;
      renderSlots();
      selectPhoto(next);
    });

    on('cropFrameBar', 'click', (e) => {
      const b = e.target.closest('.cf-chip');
      if (!b || !isUnlocked()) return;
      switchPresetInPlace(b.dataset.pid);
    });

    on('btnFramesToggle', 'click', () => {
      if (!window.CropSnapEngine || !window.CropSnapEngine.setShowPresetFrames) return;
      const isFocused = !!(window.CropSnapEngine.isFocusedFrame && window.CropSnapEngine.isFocusedFrame());
      const next = isFocused ? true : !window.CropSnapEngine.getShowPresetFrames();
      window.CropSnapEngine.setShowPresetFrames(next);
      updateFramesToggleBtn();
      toast(next ? '전체 규격선 비교 보기' : '선택 규격 단독 확대 보기');
    });

    on('btnSnapToggle', 'click', () => {
      if (!window.CropSnapEngine) return;
      const n = !window.CropSnapEngine.getSnap();
      window.CropSnapEngine.setSnap(n);
      if ($('btnSnapToggle')) {
        $('btnSnapToggle').classList.toggle('on', n);
        $('btnSnapToggle').textContent = n ? '자석ON' : '자석OFF';
      }
      updateCardSummaries();
    });

    on('btnGuideToggle', 'click', () => {
      if (!window.CropSnapEngine) return;
      const n = window.CropSnapEngine.getGuideMode() === 'face' ? 'grid' : 'face';
      window.CropSnapEngine.setGuideMode(n);
      if ($('btnGuideToggle')) $('btnGuideToggle').textContent = n === 'face' ? '얼굴선' : '3분할';
      updateCardSummaries();
    });

    on('btnOrient', 'click', () => {
      state.swapped = !state.swapped;
      const cw = $('customW'), ch = $('customH');
      if (cw && ch) {
        const w = cw.value, h = ch.value;
        syncingCustom = true;
        cw.value = h;
        ch.value = w;
        syncingCustom = false;
        customLockRatio = (parseFloat(h) || 1) / (parseFloat(w) || 1);
      }
      syncCropAspect();
    });

    on('btnResetCrop', 'click', () => {
      state.curZoom = 1;
      state.curRot = 0;
      if (window.CropSnapEngine) window.CropSnapEngine.reset();
      syncAdjUI();
      updateCardSummaries();
    });

    const applyZoom = (v) => {
      state.curZoom = Math.max(0.2, Math.min(3, v));
      syncAdjUI();
      if (window.CropSnapEngine) window.CropSnapEngine.setZoomRel(state.curZoom);
      updateCardSummaries();
    };
    const applyRot = (v) => {
      const clamped = Math.max(-15, Math.min(15, v));
      state.curRot = window.CropSnapEngine ? window.CropSnapEngine.setRotate(clamped) : clamped;
      syncAdjUI();
      updateCardSummaries();
    };
    on('adjModeChk', 'change', (e) => {
      state.adjMode = e.target.checked ? 'rot' : 'zoom';
      syncAdjUI();
    });
    on('adjSlider', 'input', (e) => {
      const v = Number(e.target.value);
      if (state.adjMode === 'rot') applyRot(v);
      else applyZoom(v);
    });
    on('adjDec', 'click', () => {
      if (state.activeIdx < 0) return;
      if (state.adjMode === 'rot') applyRot(state.curRot - 0.5);
      else applyZoom(state.curZoom - 0.1);
    });
    on('adjInc', 'click', () => {
      if (state.activeIdx < 0) return;
      if (state.adjMode === 'rot') applyRot(state.curRot + 0.5);
      else applyZoom(state.curZoom + 0.1);
    });

    on('btnQuickSave', 'click', async () => {
      if (!isUnlocked() || !state.photos.length) return;
      if ($('btnQuickSave')) $('btnQuickSave').disabled = true;
      try {
        const files = await buildFinalFiles();
        if (!files || !files.length) return;
        const isMobile = /iphone|ipad|ipod|android/i.test(navigator.userAgent);
        if (isMobile) {
          const shared = await runOsShare(files);
          if (shared) {
            if ($('statusText')) $('statusText').textContent = '저장·공유 완료';
            return;
          }
        }
        if (files.length === 1) {
          await saveViaPickerOrDownload(files[0].blob, files[0].name);
          if ($('statusText')) $('statusText').textContent = '저장 완료';
        } else {
          const zip = await window.ImageConverter.toZipBlob(files);
          await saveViaPickerOrDownload(zip, `사진변환_${files.length}장.zip`);
          if ($('statusText')) $('statusText').textContent = '일괄 저장 완료';
        }
      } catch {
        toast('저장·공유 중 오류 발생');
      } finally {
        if ($('btnQuickSave')) $('btnQuickSave').disabled = false;
      }
    });
  });
})();