(function () {
  window.__PICEDIT_VER = '1.3.0';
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
    maxPhotos: 30,
    dimBlocked: false,
    overCount: false,
    photos: [],
    activeIdx: -1,
    lastResult: null,
    ovStyle: {
      tab: 'shape',
      color: '#ef4444',
      strokeWidth: 3,
      fill: false,
      fontFamily: "'Noto Sans KR', sans-serif",
      fontSize: 36,
      bold: true,
      bgStyle: 'stroke',
      opacity: 100
    }
  };
  const $ = (id) => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const isUnlocked = () => !!(window.AppGate && typeof window.AppGate.isUnlocked === 'function' && window.AppGate.isUnlocked());
  const toast = (msg) => {
    if (window.AppGate && typeof window.AppGate.toast === 'function') window.AppGate.toast(msg);
  };
  const getLimits = () => (window.ImageConverter && window.ImageConverter.MOBILE_LIMITS) || {
    MAX_OUT_DIM: 4096, MAX_OUT_PIXELS: 8300000, MAX_PHOTOS_ABS: 30
  };
  const nextTick = () => new Promise((r) => setTimeout(r, 0));

  let previewTimer = null;
  let customLockRatio = 413 / 531;
  let syncingCustom = false;
  let syncingOvUI = false;
  let openDd = null;

  const getPresets = () => (Array.isArray(window.AppPresets) && window.AppPresets.length ? window.AppPresets : [{ id: 'passport', name: '여권/운전/민증', cm: '3.5×4.5', w: 413, h: 531, mmW: 35, mmH: 45, isId: true, mode: 'id' }]);
  const getPreset = () => {
    const list = getPresets();
    return list.find((p) => p.id === state.presetId) || list[0];
  };
  const clampDim = (v) => Math.max(50, Math.min(9999, Math.round(v)));
  const isDimOverLimit = (w, h) => {
    const lim = getLimits();
    return w > lim.MAX_OUT_DIM || h > lim.MAX_OUT_DIM || (w * h) > lim.MAX_OUT_PIXELS;
  };
  const snapshotOpts = () => ({ fmt: state.fmt, dpi: state.dpi, maxKb: state.maxKb, pdfMode: state.pdfMode, gifMode: state.gifMode });
  const getPhotoOpts = (ph) => (ph && ph.opts ? ph.opts : snapshotOpts());
  const formatKbLabel = (kb) => {
    if (!kb) return '기본';
    if (kb === 1024) return '1mb';
    if (kb === 2048) return '2mb';
    return kb + 'kb';
  };
  const formatFileBytes = (bytes) => {
    if (!(bytes > 0)) return '0KB';
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + 'MB';
    return Math.max(1, Math.round(bytes / 1024)) + 'KB';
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

  const FRAME_LABELS = {
    passport: '여권', half: '반명함', id45: '4×5', id57: '5×7', small: '소형',
    portrait_bust: '3:4', portrait_sns: '4:5', portrait_full: '9:16',
    obj_square: '1:1', obj_std: '4:3', obj_detail: '4:5',
    land_wide: '16:9', land_cinema: '21:9', land_pano: '3:1'
  };

  function revokePhotoUrls(ph) {
    if (!ph) return;
    if (ph.thumbUrl && ph.thumbUrl !== ph.safeUrl) {
      try { URL.revokeObjectURL(ph.thumbUrl); } catch (_) {}
    }
    if (ph.safeUrl) {
      try { URL.revokeObjectURL(ph.safeUrl); } catch (_) {}
    }
    ph.snapMap = null;
    ph.overlays = [];
  }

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

  function setOvTab(tab) {
    state.ovStyle.tab = tab === 'text' ? 'text' : 'shape';
    const bar = $('ovTabBar');
    if (bar) {
      bar.querySelectorAll('.ov-tab').forEach((b) => {
        const act = b.dataset.ovtab === state.ovStyle.tab;
        b.classList.toggle('active', act);
        b.setAttribute('aria-selected', act ? 'true' : 'false');
      });
    }
    if ($('ovPanelShape')) $('ovPanelShape').classList.toggle('hidden', state.ovStyle.tab !== 'shape');
    if ($('ovPanelText')) $('ovPanelText').classList.toggle('hidden', state.ovStyle.tab !== 'text');
  }

  function syncOvColorUI(hex) {
    const col = String(hex || '#ef4444').toLowerCase();
    state.ovStyle.color = col;
    if ($('ovColorPicker') && /^#[0-9a-f]{6}$/.test(col)) $('ovColorPicker').value = col;
    const pal = $('ovColorPalette');
    if (pal) pal.querySelectorAll('.ov-swatch').forEach((b) => b.classList.toggle('active', (b.dataset.color || '').toLowerCase() === col));
  }

  function syncOvBgBtnUI(bgStyle) {
    const btn = $('ovTextBg');
    if (!btn) return;
    const lbl = bgStyle === 'pill' ? '배경띠' : (bgStyle === 'none' ? '기본' : '테두리');
    btn.textContent = lbl;
    btn.classList.toggle('on', bgStyle !== 'none');
  }

  function syncOverlayButtons() {
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;
    const list = (ph && Array.isArray(ph.overlays)) ? ph.overlays : [];
    const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
    if ($('btnOvUndo')) $('btnOvUndo').disabled = !(window.OverlayEditor && window.OverlayEditor.canUndo());
    if ($('btnOvDel')) $('btnOvDel').disabled = !sel;
    if ($('btnOvClear')) $('btnOvClear').disabled = list.length === 0;
    if ($('btnOvAddText')) $('btnOvAddText').textContent = (sel && sel.kind === 'text') ? '새로추가' : '+ 추가';
  }

  function syncOverlayControlsFromItem(sel) {
    syncOverlayButtons();
    if (!sel) return;
    syncingOvUI = true;
    syncOvColorUI(sel.color || '#ef4444');
    state.ovStyle.opacity = sel.opacity != null ? sel.opacity : 100;
    if ($('ovOpacitySlider')) $('ovOpacitySlider').value = String(state.ovStyle.opacity);
    if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${state.ovStyle.opacity}%`;

    if (sel.kind === 'shape') {
      setOvTab('shape');
      state.ovStyle.fill = !!sel.fill;
      state.ovStyle.strokeWidth = sel.strokeWidth || 3;
      if ($('ovShapeFill')) $('ovShapeFill').checked = state.ovStyle.fill;
      if ($('ovStrokeSlider')) $('ovStrokeSlider').value = String(state.ovStyle.strokeWidth);
      if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${state.ovStyle.strokeWidth}px`;
      const sg = $('ovShapeGrid');
      if (sg) sg.querySelectorAll('.ov-shape-btn').forEach((b) => b.classList.toggle('active', b.dataset.shape === sel.shape));
    } else if (sel.kind === 'text') {
      setOvTab('text');
      state.ovStyle.fontFamily = sel.fontFamily || "'Noto Sans KR', sans-serif";
      state.ovStyle.fontSize = Math.max(14, Math.min(96, Math.round((sel.fontRatio || 0.1) * 360)));
      state.ovStyle.bold = !!sel.bold;
      state.ovStyle.bgStyle = sel.bgStyle || 'stroke';
      if ($('ovTextInput')) $('ovTextInput').value = sel.text || '';
      if ($('ovFontSelect')) $('ovFontSelect').value = state.ovStyle.fontFamily;
      if ($('ovFontSizeSlider')) $('ovFontSizeSlider').value = String(state.ovStyle.fontSize);
      if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = String(state.ovStyle.fontSize);
      if ($('ovTextBold')) $('ovTextBold').classList.toggle('on', state.ovStyle.bold);
      syncOvBgBtnUI(state.ovStyle.bgStyle);
    }
    syncingOvUI = false;
  }

  function computeRawPresetDims(p, dpi, photo, swapped) {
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
    return { w, h };
  }

  function getTargetDims(photo, optsOverride) {
    const p = getPreset();
    const dpi = optsOverride ? optsOverride.dpi : state.dpi;
    const freeEl = $('customFree');
    const free = !!(freeEl && freeEl.checked);
    let w, h;
    if (p.id === 'custom' || state.userDimsDirty) {
      const cw = $('customW'), ch = $('customH');
      w = clampDim(parseInt(cw ? cw.value : '800', 10) || p.w || 800);
      h = clampDim(parseInt(ch ? ch.value : '800', 10) || p.h || 800);
    } else {
      const d = computeRawPresetDims(p, dpi, photo, state.swapped);
      w = d.w; h = d.h;
    }
    const aspect = free ? NaN : (w / h);
    const usePhysicalMm = p.isId && !state.userDimsDirty && !free && p.mmW > 0 && p.mmH > 0;
    return {
      w, h, aspect,
      mmW: usePhysicalMm ? (state.swapped ? p.mmH : p.mmW) : 0,
      mmH: usePhysicalMm ? (state.swapped ? p.mmW : p.mmH) : 0,
      p
    };
  }

  function syncCropFrameMeta() {
    if (!window.CropSnapEngine || !window.CropSnapEngine.setFrameMeta) return;
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;
    const opts = ph ? getPhotoOpts(ph) : snapshotOpts();
    const dims = getTargetDims(ph, opts);
    const freeEl = $('customFree');
    const title = (freeEl && freeEl.checked) ? `${dims.p.name}(자유)` : dims.p.name;
    window.CropSnapEngine.setFrameMeta({
      title,
      mmW: dims.mmW,
      mmH: dims.mmH,
      targetW: dims.w,
      targetH: dims.h,
      dpi: opts.dpi
    });
  }

  function enforceMobileLimits(silent) {
    const p = getPreset();
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;

    const dpiGrp = $('dpiGroup');
    if (dpiGrp) {
      let bestAllowed = 300;
      let curBlocked = false;
      dpiGrp.querySelectorAll('.dd-opt-item').forEach((btn) => {
        const dVal = Number(btn.dataset.dpi);
        const testDims = computeRawPresetDims(p, dVal, ph, state.swapped);
        const over = isDimOverLimit(testDims.w, testDims.h);
        btn.disabled = over;
        if (!over && dVal <= state.dpi) bestAllowed = dVal;
        if (over && dVal === state.dpi) curBlocked = true;
      });
      if (curBlocked) {
        state.dpi = bestAllowed;
        dpiGrp.querySelectorAll('.dd-opt-item').forEach((b) => b.classList.toggle('active', Number(b.dataset.dpi) === state.dpi));
        if (!state.userDimsDirty) syncInputsFromPreset(false);
        if (!silent) toast(`모바일 80% 한도 초과로 화질 ${state.dpi}dpi로 자동 조정`);
      }
    }

    const dims = getTargetDims(ph, snapshotOpts());
    const dimBlocked = isDimOverLimit(dims.w, dims.h);
    state.dimBlocked = dimBlocked;

    if ($('customW')) $('customW').classList.toggle('over-limit', dimBlocked);
    if ($('customH')) $('customH').classList.toggle('over-limit', dimBlocked);

    const calc = window.ImageConverter && window.ImageConverter.calcMobileLimits
      ? window.ImageConverter.calcMobileLimits(dims, snapshotOpts(), state.photos)
      : { dimExceeded: dimBlocked, gifAnimAllowed: true, gifAnimMax: 10, maxPhotos: 30 };

    const gifGrp = $('gifModeGroup');
    if (gifGrp) {
      const animBtns = gifGrp.querySelectorAll('[data-gif="anim500"], [data-gif="anim1000"]');
      animBtns.forEach((b) => { b.disabled = !calc.gifAnimAllowed; });
      if (!calc.gifAnimAllowed && state.gifMode !== 'single') {
        state.gifMode = 'single';
        gifGrp.querySelectorAll('.seg').forEach((b) => b.classList.toggle('active', b.dataset.gif === 'single'));
        if (!silent && state.fmt === 'gif') toast('모바일 한도 초과로 GIF 움짤 차단 (개별변환 전환)');
      }
    }

    const prevOver = state.overCount;
    state.maxPhotos = calc.maxPhotos;
    state.overCount = state.photos.length > state.maxPhotos;

    if (state.overCount && !prevOver && !silent) {
      const diff = state.photos.length - state.maxPhotos;
      toast(`모바일 한도(${state.maxPhotos}장) 초과 · ${diff}장 삭제를 권장합니다`);
    }

    const hasPhotos = state.photos.length > 0;
    const canSave = hasPhotos && !state.dimBlocked && !state.overCount;
    if ($('btnQuickSave')) $('btnQuickSave').disabled = !canSave;
    if ($('btnDelPhoto')) {
      $('btnDelPhoto').disabled = state.activeIdx < 0;
      $('btnDelPhoto').classList.toggle('suggest-del', state.overCount);
    }

    if (state.dimBlocked && $('statusText')) {
      $('statusText').textContent = '초고해상도 차단 (4096px/8.3MP)';
    } else if (state.overCount && $('statusText')) {
      const diff = state.photos.length - state.maxPhotos;
      $('statusText').textContent = `한도 초과 · ${diff}장 삭제 필요`;
    }

    updateDropdownLabels();
    updateApplyUI();
    syncCropFrameMeta();
  }

  function updateCardSummaries() {
    const p = getPreset();
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;
    const dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    const freeEl = $('customFree');
    const ratioTag = (freeEl && freeEl.checked) ? '-자유' : '';
    const extraFmt = state.fmt === 'pdf' ? `(${state.pdfMode})` : (state.fmt === 'gif' ? `(${state.gifMode === 'single' ? '개별' : '움짤'})` : '');

    if ($('sumCard1')) {
      const s1 = $('sumCard1');
      if (state.dimBlocked) {
        s1.textContent = `차단: ${dims.w}×${dims.h}px (모바일 80% 상한 4096px / 8.3MP 초과)`;
        s1.classList.add('warn');
      } else {
        s1.textContent = `${MODE_LABELS[state.mode] || '증명'}-${p.name}(${dims.w}×${dims.h}${ratioTag})-${state.fmt}${extraFmt}-${state.dpi}dpi-${formatKbLabel(state.maxKb)}`;
        s1.classList.remove('warn');
      }
    }
    if ($('sumCard2')) {
      const s2 = $('sumCard2');
      if (state.overCount) {
        const diff = state.photos.length - state.maxPhotos;
        s2.textContent = `모바일 한도 초과(${state.photos.length}/${state.maxPhotos}장) · ${diff}장 삭제를 권장합니다`;
        s2.classList.add('warn');
      } else if (!ph) {
        s2.textContent = `사진 없음 (현재 설정 최대 ${state.maxPhotos}장 불러오기 가능)`;
        s2.classList.remove('warn');
      } else {
        const ap = getPhotoOpts(ph), pd = snapshotOpts();
        const rem = Math.max(0, state.maxPhotos - state.photos.length);
        const waitTxt = !isSameOpts(ap, pd) ? ` ▶ 대기:${optsSummary(pd)}` : '';
        s2.textContent = `${state.photos.length}/${state.maxPhotos}장(추가 ${rem}장) · ${state.activeIdx + 1}번(${optsSummary(ap)})${waitTxt}`;
        s2.classList.remove('warn');
      }
    }
    if ($('sumCard3')) {
      const snapTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSnap()) ? '자석OFF' : '자석ON';
      const smartTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSmartLines()) ? '기본선' : '지능선ON';
      const gmTxt = (window.CropSnapEngine && window.CropSnapEngine.getGuideMode() === 'grid') ? '3분할' : '얼굴선';
      const nm = FRAME_LABELS[p.id] || p.name;
      $('sumCard3').textContent = `${nm}(${dims.w}×${dims.h}) · 확대 ${Math.round(state.curZoom * 100)}% · 회전 ${state.curRot.toFixed(1)}° · ${snapTxt} · ${smartTxt} · ${gmTxt}`;
    }
    if ($('sumCard4')) {
      const ovs = (ph && Array.isArray(ph.overlays)) ? ph.overlays : [];
      const shCnt = ovs.filter((x) => x.kind === 'shape').length;
      const txCnt = ovs.filter((x) => x.kind === 'text').length;
      $('sumCard4').textContent = ph
        ? `도형 ${shCnt}개 · 문자 ${txCnt}개 적용됨 (드래그로 이동 · 우하단 크기 · 상단 회전)`
        : '사진 선택 후 도형·문자 꾸미기 가능';
    }
    if ($('sumCard5')) {
      const mDim = $('metaDim') ? $('metaDim').textContent : '-';
      const mSize = $('metaSize') ? $('metaSize').textContent : '-';
      const mName = $('metaName') ? $('metaName').textContent : '-';
      $('sumCard5').textContent = (ph && mName !== '-') ? `${mDim.replace(/\s+/g, '')} · ${mSize} · ${mName}` : '미리보기 대기 중';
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
    syncCropFrameMeta();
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
    enforceMobileLimits(false);
    const gm = target.guide || (target.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) {
      window.CropSnapEngine.setGuideMode(gm);
      if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(target));
    }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets();
    renderSlots();
    renderCropFrameBar();
    const ph = state.photos[state.activeIdx];
    const dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) {
      window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true, true);
    }
    syncCropFrameMeta();
    updateFramesToggleBtn();
    if (ph) {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => updateLivePreview(false), 90);
      toast(`${target.name} (${dims.w}×${dims.h}) 집중 확대`);
    }
  }

  function resolveSnapModeForPreset(p) {
    if (p && p.snapMode) return p.snapMode;
    if (state.mode === 'object') return 'object';
    if (state.mode === 'landscape') return 'landscape';
    return 'portrait';
  }

  function syncInputsFromPreset(forceResetDirty) {
    const p = getPreset();
    const ph = state.photos[state.activeIdx];
    const dims = computeRawPresetDims(p, state.dpi, ph, state.swapped);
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
    const base = computeRawPresetDims(p, 300, ph, state.swapped);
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
    enforceMobileLimits(true);
    renderSlots();
    syncCropAspect();
  }

  function onCustomDimBlur(changed) {
    const el = changed === 'w' ? $('customW') : $('customH');
    if (!el) return;
    const cur = parseInt(el.value, 10);
    el.value = String(clampDim(isNaN(cur) ? 800 : cur));
    const freeEl = $('customFree');
    if (!freeEl || !freeEl.checked) syncCustomFromRatio(changed);
    enforceMobileLimits(false);
    if (state.dimBlocked) toast('모바일 80% 안전선 초과 (최대 4096px / 8.3MP)');
    renderSlots();
    syncCropAspect();
  }

  function updateApplyUI() {
    const total = state.photos.length;
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;
    const btnOne = $('btnApplyOne'), btnAll = $('btnApplyAll');
    if (btnOne && btnAll) {
      btnOne.disabled = !ph || state.dimBlocked;
      btnAll.disabled = total === 0 || state.dimBlocked || state.overCount;
      btnOne.textContent = ph ? `선택적용(${state.activeIdx + 1}번)` : '선택적용';
      btnAll.textContent = total > 0 ? `일괄적용(${total}장)` : '일괄적용';
      if (!ph || state.dimBlocked) {
        btnOne.classList.remove('pending');
        btnAll.classList.remove('pending');
      } else {
        const applied = getPhotoOpts(ph);
        const pending = snapshotOpts();
        btnOne.classList.toggle('pending', !isSameOpts(applied, pending));
        btnAll.classList.toggle('pending', !state.overCount && state.photos.some((item) => !isSameOpts(getPhotoOpts(item), pending)));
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
        const d = computeRawPresetDims(p, state.dpi, ph, false);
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
        enforceMobileLimits(false);
        const gm = p.guide || (p.isId ? 'face' : 'grid');
        if (window.CropSnapEngine) {
          window.CropSnapEngine.setGuideMode(gm);
          if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(p));
        }
        if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
        renderPresets();
        renderSlots();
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
        const onChip = b.dataset.mode === mode;
        b.classList.toggle('active', onChip);
        b.setAttribute('aria-selected', onChip ? 'true' : 'false');
      });
    }
    const all = getPresets();
    const firstPreset = all.find((p) => p.mode === mode) || all[0];
    state.presetId = firstPreset.id;
    state.swapped = false;
    syncInputsFromPreset(true);
    enforceMobileLimits(false);
    const gm = firstPreset.guide || (firstPreset.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) {
      window.CropSnapEngine.setGuideMode(gm);
      if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(firstPreset));
    }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets();
    renderSlots();
    syncCropFrames(false, false);
    syncCropAspect();
    closeAllDropdowns();
  }

  function renderSlots() {
    const slots = $('photoSlots');
    if (slots) {
      slots.textContent = '';
      state.photos.forEach((ph, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'slot-btn filled' + (i === state.activeIdx ? ' active' : '');
        btn.dataset.idx = String(i);
        btn.style.backgroundImage = `url("${ph.thumbUrl || ph.safeUrl}")`;

        const info = document.createElement('div');
        info.className = 'slot-info';

        const row1 = document.createElement('div');
        row1.className = 'slot-row1';
        const numEl = document.createElement('span');
        numEl.className = 'slot-num';
        numEl.textContent = String(i + 1);
        const extEl = document.createElement('span');
        extEl.className = 'slot-ext';
        extEl.textContent = ph.origExt || getPhotoOpts(ph).fmt;
        row1.append(numEl, extEl);

        const row2 = document.createElement('div');
        row2.className = 'slot-row2';
        row2.textContent = formatFileBytes(ph.origBytes);

        info.append(row1, row2);
        btn.appendChild(info);
        slots.appendChild(btn);
      });

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'slot-btn slot-add-box';
      addBtn.dataset.action = 'add';
      const atLimit = state.dimBlocked || state.photos.length >= state.maxPhotos;
      addBtn.disabled = atLimit;
      addBtn.setAttribute('aria-label', atLimit ? '불러오기 한도 도달' : '사진 불러오기');
      const plus = document.createElement('span');
      plus.className = 'slot-plus';
      plus.textContent = atLimit ? '!' : '+';
      const lbl = document.createElement('span');
      lbl.className = 'slot-add-lbl';
      lbl.textContent = state.dimBlocked ? '화질초과' : (atLimit ? '한도도달' : '불러오기');
      addBtn.append(plus, lbl);
      slots.appendChild(addBtn);
    }

    const cntEl = $('photoCount');
    if (cntEl) {
      cntEl.textContent = `${state.photos.length} / ${state.maxPhotos}장`;
      cntEl.classList.toggle('over', state.overCount);
    }
    const hasPhotos = state.photos.length > 0;
    if ($('btnDelPhoto')) {
      $('btnDelPhoto').disabled = state.activeIdx < 0;
      $('btnDelPhoto').classList.toggle('suggest-del', state.overCount);
    }
    if ($('btnQuickSave')) $('btnQuickSave').disabled = !(hasPhotos && !state.dimBlocked && !state.overCount);
    if ($('adjSlider')) $('adjSlider').disabled = state.activeIdx < 0;
    updateApplyUI();
  }

  function saveCurrentCropData() {
    if (state.activeIdx >= 0 && state.photos[state.activeIdx]) {
      if (window.CropSnapEngine) {
        const d = window.CropSnapEngine.getData();
        if (d) state.photos[state.activeIdx].cropData = d;
      }
      if (window.OverlayEditor) {
        state.photos[state.activeIdx].overlays = window.OverlayEditor.getItems();
      }
    }
  }

  function selectPhoto(idx) {
    saveCurrentCropData();
    state.activeIdx = idx;
    renderSlots();
    const imgEl = $('cropImage'), emptyEl = $('cropEmpty');
    if (idx < 0 || !state.photos[idx]) {
      if (window.CropSnapEngine) window.CropSnapEngine.destroy();
      if (window.OverlayEditor) {
        window.OverlayEditor.setBaseCanvas(null);
        window.OverlayEditor.loadItems([]);
      }
      if ($('ovEmpty')) $('ovEmpty').classList.remove('hidden');
      if (imgEl) { imgEl.classList.add('hidden'); imgEl.removeAttribute('src'); }
      if (emptyEl) emptyEl.classList.remove('hidden');
      if ($('previewImg')) { $('previewImg').classList.add('hidden'); $('previewImg').removeAttribute('src'); }
      if ($('previewNone')) $('previewNone').classList.remove('hidden');
      ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => { if ($(k)) $(k).textContent = '-'; });
      if ($('statusText')) $('statusText').textContent = '대기';
      state.curZoom = 1; state.curRot = 0;
      syncAdjUI();
      syncOverlayButtons();
      updateCardSummaries();
      return;
    }
    const ph = state.photos[idx], opts = getPhotoOpts(ph);
    if (!Array.isArray(ph.overlays)) ph.overlays = [];
    if (!state.userDimsDirty && (state.presetId === 'daily' || state.presetId === 'custom')) {
      syncInputsFromPreset(false);
    }
    enforceMobileLimits(true);
    const dims = getTargetDims(ph, opts);
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (emptyEl) emptyEl.classList.add('hidden');
    if ($('ovEmpty')) $('ovEmpty').classList.add('hidden');
    if (imgEl) imgEl.src = ph.safeUrl;
    state.curRot = Number((ph.cropData && ph.cropData.rotate) || 0);
    state.curZoom = 1;
    syncAdjUI();

    if (window.OverlayEditor) {
      window.OverlayEditor.loadItems(ph.overlays);
    }
    syncOverlayButtons();
    updateCardSummaries();

    if (window.CropSnapEngine) {
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, false, false);
      syncCropFrameMeta();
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
        previewTimer = setTimeout(() => updateLivePreview(false), 140);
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
    syncCropFrameMeta();
    updateCardSummaries();
    if (ph && window.CropSnapEngine) {
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true);
      window.CropSnapEngine.setAspectRatio(dims.aspect);
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => updateLivePreview(false), 140);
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

  async function updateLivePreview(skipOvBase) {
    if (state.activeIdx < 0 || !state.photos[state.activeIdx] || !window.CropSnapEngine) return;
    if (state.dimBlocked) {
      if ($('statusText')) $('statusText').textContent = '초고해상도 차단 (4096px/8.3MP)';
      return;
    }
    const ph = state.photos[state.activeIdx], opts = getPhotoOpts(ph);
    const dims = getTargetDims(ph, opts);
    if (isDimOverLimit(dims.w, dims.h)) return;
    const canvas = window.CropSnapEngine.renderCanvas(dims.w, dims.h, opts.fmt !== 'png');
    if (!canvas) return;

    // 3번 크롭 완료 이미지를 4번 고정 편집 스테이지에 반영
    if (!skipOvBase && window.OverlayEditor) {
      window.OverlayEditor.setBaseCanvas(canvas);
      if ($('ovEmpty')) $('ovEmpty').classList.add('hidden');
    }
    // 4번 도형·문자를 최종 출력 캔버스에 합성
    if (window.OverlayEditor && ph.overlays && ph.overlays.length) {
      window.OverlayEditor.compositeToCanvas(canvas, ph.overlays);
    }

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
    if ($('statusText')) {
      $('statusText').textContent = state.overCount
        ? `한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 필요`
        : '변환 준비 완료';
    }
    updateCardSummaries();
  }

  async function renderOnePhotoCanvas(idx) {
    const ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts);
    if (isDimOverLimit(dims.w, dims.h)) throw new Error('ULTRA_RES_BLOCKED');
    let c;
    if (idx === state.activeIdx && window.CropSnapEngine && window.CropSnapEngine.getInstance()) {
      c = window.CropSnapEngine.renderCanvas(dims.w, dims.h, opts.fmt !== 'png');
    } else {
      c = await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, opts.fmt !== 'png');
    }
    if (c && window.OverlayEditor && ph.overlays && ph.overlays.length) {
      window.OverlayEditor.compositeToCanvas(c, ph.overlays);
    }
    return c;
  }

  async function buildFinalFiles() {
    saveCurrentCropData();
    const total = state.photos.length;
    const out = [];
    const metas = state.photos.map((ph, i) => {
      const opts = getPhotoOpts(ph);
      return { ph, opts, dims: getTargetDims(ph, opts), idx: i };
    });

    const allPdfSame = metas.length > 0 && metas.every((x) => x.opts.fmt === 'pdf' && x.opts.pdfMode === metas[0].opts.pdfMode && x.opts.dpi === metas[0].opts.dpi);
    const allGifAnimSame = metas.length > 1 && metas.every((x) => x.opts.fmt === 'gif' && x.opts.gifMode !== 'single' && x.opts.gifMode === metas[0].opts.gifMode);

    if (allPdfSame && window.ImageConverter.toPdfBlobSequential) {
      const f = metas[0];
      const blob = await window.ImageConverter.toPdfBlobSequential(total, async (i) => {
        if ($('statusText')) $('statusText').textContent = `PDF 변환 중 (${i + 1}/${total})…`;
        await nextTick();
        return await renderOnePhotoCanvas(i);
      }, { dpi: f.opts.dpi, pdfMode: f.opts.pdfMode, mmW: f.dims.mmW, mmH: f.dims.mmH });
      if (blob) out.push({ name: makeFileName(0, 1, f.opts), blob });
    } else if (allGifAnimSame) {
      const frames = [];
      let bw = 0, bh = 0;
      for (let i = 0; i < total; i++) {
        if ($('statusText')) $('statusText').textContent = `GIF 프레임 (${i + 1}/${total})…`;
        await nextTick();
        const c = await renderOnePhotoCanvas(i);
        if (!c) continue;
        if (!bw) { bw = c.width; bh = c.height; }
        let src = c;
        if (c.width !== bw || c.height !== bh) {
          const nc = document.createElement('canvas'); nc.width = bw; nc.height = bh;
          nc.getContext('2d').drawImage(c, 0, 0, bw, bh);
          c.width = 0; c.height = 0;
          src = nc;
        }
        frames.push(src.getContext('2d').getImageData(0, 0, bw, bh));
        src.width = 0; src.height = 0;
      }
      if (frames.length) {
        if ($('statusText')) $('statusText').textContent = 'GIF 인코딩 중…';
        await nextTick();
        const blob = window.ImageConverter.toGifBlobFromFrames(frames, bw, bh, metas[0].opts.gifMode === 'anim500' ? 500 : 1000);
        out.push({ name: makeFileName(0, 1, metas[0].opts), blob });
      }
    } else {
      for (let i = 0; i < total; i++) {
        const it = metas[i];
        if ($('statusText')) $('statusText').textContent = `변환 중 (${i + 1}/${total})…`;
        await nextTick();
        const c = await renderOnePhotoCanvas(i);
        if (!c) continue;
        try {
          if (it.opts.fmt === 'pdf') {
            out.push({
              name: makeFileName(it.idx, total, it.opts),
              blob: await window.ImageConverter.toPdfBlob([c], { dpi: it.opts.dpi, pdfMode: it.opts.pdfMode, mmW: it.dims.mmW, mmH: it.dims.mmH })
            });
          } else if (it.opts.fmt === 'gif') {
            out.push({ name: makeFileName(it.idx, total, it.opts), blob: window.ImageConverter.toGifBlob([c], 0) });
          } else {
            out.push({
              name: makeFileName(it.idx, total, it.opts),
              blob: await window.ImageConverter.toRasterBlob(c, it.opts.fmt, it.opts.dpi, it.opts.maxKb)
            });
          }
        } finally {
          c.width = 0; c.height = 0;
        }
      }
    }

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
    if (window.OverlayEditor) {
      window.OverlayEditor.setBaseCanvas(null);
      window.OverlayEditor.loadItems([]);
    }
    state.photos.forEach(revokePhotoUrls);
    state.photos = [];
    state.activeIdx = -1;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    state.lastResult = null;
    if ($('fileInput')) $('fileInput').value = '';
    enforceMobileLimits(true);
    selectPhoto(-1);
  });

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
      enforceMobileLimits(true);
      renderPresets();
      renderCropFrameBar();
      renderSlots();
      syncAdjUI();
      updateCardSummaries();
      if (window.CropSnapEngine && window.CropSnapEngine.setOnFrameSelect) {
        window.CropSnapEngine.setOnFrameSelect((id) => switchPresetInPlace(id));
      }
      if (window.OverlayEditor && $('ovStage')) {
        window.OverlayEditor.init($('ovStage'), {
          onChange(list, emitPreview) {
            if (state.activeIdx >= 0 && state.photos[state.activeIdx]) {
              state.photos[state.activeIdx].overlays = list;
            }
            syncOverlayButtons();
            updateCardSummaries();
            if (emitPreview) {
              clearTimeout(previewTimer);
              previewTimer = setTimeout(() => updateLivePreview(true), 110);
            }
          },
          onSelect(sel) {
            syncOverlayControlsFromItem(sel);
          },
          onTextDblTap(item) {
            setOvTab('text');
            if ($('ovTextInput')) {
              $('ovTextInput').value = item.text || '';
              $('ovTextInput').focus();
              $('ovTextInput').select();
            }
          }
        });
      }
    } catch (err) {
      toast('초기화 오류: ' + (err && err.message));
    }

    // === Card 1~3 기존 이벤트 ===
    on('modeBar', 'click', (e) => {
      const b = e.target.closest('.mode-chip');
      if (!b || !isUnlocked()) return;
      selectMode(b.dataset.mode);
    });

    const bindDdOpt = (id, key, cb) => on(id, 'click', (e) => {
      const b = e.target.closest('.dd-opt-item, .seg');
      if (!b || b.disabled || !isUnlocked()) return;
      const raw = b.dataset[Object.keys(b.dataset)[0]];
      state[key] = isNaN(raw) ? raw : Number(raw);
      const grp = $(id);
      if (grp) grp.querySelectorAll('.dd-opt-item, .seg').forEach((x) => x.classList.toggle('active', x === b));
      cb();
      enforceMobileLimits(false);
      renderSlots();
      updateDropdownLabels();
      updateApplyUI();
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
      if (!isUnlocked() || state.activeIdx < 0 || !state.photos[state.activeIdx] || state.dimBlocked) return;
      const snap = snapshotOpts();
      state.photos[state.activeIdx].opts = snap;
      enforceMobileLimits(true);
      renderSlots();
      syncCropAspect();
      toast(`${state.activeIdx + 1}번 사진에 ${optsSummary(snap)} 적용`);
    });

    on('btnApplyAll', 'click', () => {
      if (!isUnlocked() || !state.photos.length || state.dimBlocked || state.overCount) return;
      const snap = snapshotOpts();
      state.photos.forEach((ph) => { ph.opts = Object.assign({}, snap); });
      enforceMobileLimits(true);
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
      enforceMobileLimits(true);
      renderSlots();
      syncCropAspect();
    });

    on('photoSlots', 'click', (e) => {
      if (!isUnlocked()) return;
      const addBox = e.target.closest('.slot-add-box');
      if (addBox) {
        if (addBox.disabled) {
          toast(state.dimBlocked ? '초고해상도 차단 상태입니다' : `모바일 한도(${state.maxPhotos}장) 도달 · 삭제 후 추가 가능`);
          return;
        }
        const fi = $('fileInput');
        if (fi) { fi.value = ''; fi.click(); }
        return;
      }
      const b = e.target.closest('.slot-btn.filled');
      if (b && !b.disabled) selectPhoto(Number(b.dataset.idx));
    });

    on('fileInput', 'change', async (e) => {
      if (!isUnlocked()) return;
      const rawList = Array.from(e.target.files || []);
      if (!rawList.length) return;
      if ($('statusText')) $('statusText').textContent = '사진 분석·불러오는 중…';
      let first = -1;
      let addedCount = 0;
      let skippedByLimit = 0;
      const initOpts = snapshotOpts();

      for (let i = 0; i < rawList.length; i++) {
        enforceMobileLimits(true);
        if (state.photos.length >= state.maxPhotos) {
          skippedByLimit = rawList.length - i;
          break;
        }
        const file = rawList[i];
        try {
          if ($('statusText')) $('statusText').textContent = `불러오는 중 (${i + 1}/${rawList.length})…`;
          const safe = await window.ImageConverter.loadSafeImage(file);
          if (first === -1) first = state.photos.length;
          const ph = {
            id: Date.now() + Math.random(),
            name: file.name,
            safeUrl: safe.url,
            thumbUrl: safe.thumbUrl || safe.url,
            origBytes: safe.origBytes || file.size || 0,
            origExt: safe.origExt || 'jpg',
            width: safe.width,
            height: safe.height,
            cropData: null,
            snapMap: null,
            overlays: [],
            _analyzing: true,
            opts: Object.assign({}, initOpts)
          };
          state.photos.push(ph);
          addedCount++;
          enforceMobileLimits(true);
          renderSlots();

          if (window.CropSnapEngine && window.CropSnapEngine.analyzeImage) {
            window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => {
              ph._analyzing = false;
              ph.snapMap = res;
              if (state.photos[state.activeIdx] === ph && window.CropSnapEngine.setSnapData) {
                window.CropSnapEngine.setSnapData(res);
              }
            });
          }
          await nextTick();
        } catch (err) {
          const code = err && err.message;
          if (code === 'FILE_TOO_LARGE') toast('30MB 이하 이미지만 지원 (모바일 한도)');
          else if (code === 'ULTRA_RES_BLOCKED') toast('초고해상도 차단 (8500px / 50MP 이하만 가능)');
          else if (code === 'INVALID_MAGIC') toast('유효하지 않은 이미지 파일 형식 차단');
          else toast('지원하지 않는 이미지 형식');
        }
      }

      enforceMobileLimits(true);
      renderSlots();
      if (first >= 0) selectPhoto(first);

      const rem = state.maxPhotos - state.photos.length;
      if (skippedByLimit > 0 || rem < 0) {
        const extra = rem < 0 ? `${-rem}장 삭제 권장` : `${skippedByLimit}장 제외 · 더 추가하려면 기존 사진 삭제`;
        toast(`모바일 한도(${state.photos.length}/${state.maxPhotos}장) · ${extra}`);
      } else if (addedCount > 0) {
        toast(rem === 0
          ? `사진 ${state.photos.length}/${state.maxPhotos}장 (한도 도달 · 추가 시 삭제 필요)`
          : `사진 ${state.photos.length}/${state.maxPhotos}장 (추가 ${rem}장 가능)`);
      }
    });

    on('btnDelPhoto', 'click', () => {
      if (state.activeIdx < 0 || !isUnlocked()) return;
      const rm = state.photos.splice(state.activeIdx, 1)[0];
      revokePhotoUrls(rm);
      const next = state.photos.length ? Math.min(state.activeIdx, state.photos.length - 1) : -1;
      state.activeIdx = -1;
      enforceMobileLimits(true);
      renderSlots();
      selectPhoto(next);
      const rem = Math.max(0, state.maxPhotos - state.photos.length);
      toast(`삭제 완료 (${state.photos.length}/${state.maxPhotos}장 · 추가 ${rem}장 가능)`);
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

    on('btnSmartLine', 'click', () => {
      if (!window.CropSnapEngine || !window.CropSnapEngine.setSmartLines) return;
      const n = !window.CropSnapEngine.getSmartLines();
      window.CropSnapEngine.setSmartLines(n);
      if ($('btnSmartLine')) {
        $('btnSmartLine').classList.toggle('on', n);
        $('btnSmartLine').textContent = n ? '지능형선' : '기본선';
      }
      toast(n ? '지능형 실선 ON (밝기 자동 대비)' : '기본 실선 모드');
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
      enforceMobileLimits(true);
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

    // === v1.3.0 Card 4: 도형·문자 꾸미기 이벤트 ===
    on('ovTabBar', 'click', (e) => {
      const b = e.target.closest('.ov-tab');
      if (!b || !isUnlocked()) return;
      setOvTab(b.dataset.ovtab);
    });

    on('ovShapeGrid', 'click', (e) => {
      const b = e.target.closest('.ov-shape-btn');
      if (!b || !isUnlocked() || !window.OverlayEditor) return;
      if (state.activeIdx < 0) { toast('먼저 사진을 선택해 주세요'); return; }
      const item = window.OverlayEditor.addShape(b.dataset.shape, state.ovStyle);
      if (item) toast('도형 추가 · 드래그로 이동·크기·회전');
    });

    on('ovShapeFill', 'change', (e) => {
      if (syncingOvUI) return;
      state.ovStyle.fill = !!e.target.checked;
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fill: state.ovStyle.fill }, true);
    });

    on('ovStrokeSlider', 'input', (e) => {
      if (syncingOvUI) return;
      const v = Number(e.target.value) || 3;
      state.ovStyle.strokeWidth = v;
      if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${v}px`;
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ strokeWidth: v }, false);
    });

    const addTextFromInput = () => {
      if (!isUnlocked() || !window.OverlayEditor) return;
      if (state.activeIdx < 0) { toast('먼저 사진을 선택해 주세요'); return; }
      const inp = $('ovTextInput');
      const txt = inp ? inp.value.trim() : '';
      if (!txt) { toast('넣을 문자를 입력해 주세요'); if (inp) inp.focus(); return; }
      const item = window.OverlayEditor.addText(txt, state.ovStyle);
      if (item) {
        toast('문자 추가 · 드래그로 이동·크기·회전');
        if (inp) inp.blur();
      }
    };
    on('btnOvAddText', 'click', addTextFromInput);
    on('ovTextInput', 'input', (e) => {
      if (syncingOvUI || !window.OverlayEditor) return;
      const sel = window.OverlayEditor.getSelected();
      if (sel && sel.kind === 'text') {
        const v = e.target.value;
        if (v.trim()) window.OverlayEditor.updateSelected({ text: v }, false);
      }
    });
    on('ovTextInput', 'keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
        if (sel && sel.kind === 'text') {
          e.target.blur();
        } else {
          addTextFromInput();
        }
      }
    });

    on('ovFontSelect', 'change', (e) => {
      if (syncingOvUI) return;
      state.ovStyle.fontFamily = e.target.value;
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fontFamily: state.ovStyle.fontFamily }, true);
    });

    on('ovTextBold', 'click', () => {
      if (!isUnlocked()) return;
      state.ovStyle.bold = !state.ovStyle.bold;
      if ($('ovTextBold')) $('ovTextBold').classList.toggle('on', state.ovStyle.bold);
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bold: state.ovStyle.bold }, true);
    });

    on('ovTextBg', 'click', () => {
      if (!isUnlocked()) return;
      const order = ['stroke', 'pill', 'none'];
      const next = order[(order.indexOf(state.ovStyle.bgStyle) + 1) % order.length];
      state.ovStyle.bgStyle = next;
      syncOvBgBtnUI(next);
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bgStyle: next }, true);
    });

    on('ovFontSizeSlider', 'input', (e) => {
      if (syncingOvUI) return;
      const v = Number(e.target.value) || 36;
      state.ovStyle.fontSize = v;
      if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = String(v);
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fontSize: v }, false);
    });

    on('ovColorPalette', 'click', (e) => {
      const sw = e.target.closest('.ov-swatch');
      if (!sw || !isUnlocked()) return;
      syncOvColorUI(sw.dataset.color);
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ color: state.ovStyle.color }, true);
    });

    on('ovColorPicker', 'input', (e) => {
      if (syncingOvUI) return;
      syncOvColorUI(e.target.value);
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ color: state.ovStyle.color }, false);
    });

    on('ovOpacitySlider', 'input', (e) => {
      if (syncingOvUI) return;
      const v = Number(e.target.value) || 100;
      state.ovStyle.opacity = v;
      if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${v}%`;
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ opacity: v }, false);
    });

    on('btnOvUndo', 'click', () => { if (isUnlocked() && window.OverlayEditor) window.OverlayEditor.undo(); });
    on('btnOvDel', 'click', () => { if (isUnlocked() && window.OverlayEditor) window.OverlayEditor.deleteSelected(); });
    on('btnOvClear', 'click', () => {
      if (!isUnlocked() || !window.OverlayEditor) return;
      window.OverlayEditor.clearAll();
      toast('도형·문자 전체 삭제');
    });

    // === Card 5: 저장 및 공유하기 ===
    on('btnQuickSave', 'click', async () => {
      if (!isUnlocked() || !state.photos.length) return;
      if (state.dimBlocked) { toast('모바일 초고해상도 차단 상태 (4096px / 8.3MP 이하 필요)'); return; }
      if (state.overCount) { toast(`모바일 한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 후 저장하세요`); return; }
      if ($('btnQuickSave')) $('btnQuickSave').disabled = true;
      try {
        const files = await buildFinalFiles();
        if (!files || !files.length) return;
        const isMobile = /iphone|ipad|ipod|android/i.test(navigator.userAgent);
        if (files.length === 1) {
          if (isMobile) {
            const shared = await runOsShare(files);
            if (shared) {
              if ($('statusText')) $('statusText').textContent = '저장·공유 완료';
              return;
            }
          }
          await saveViaPickerOrDownload(files[0].blob, files[0].name);
          if ($('statusText')) $('statusText').textContent = '저장 완료';
        } else {
          if ($('statusText')) $('statusText').textContent = `ZIP 압축 중 (${files.length}장)…`;
          await nextTick();
          const zip = await window.ImageConverter.toZipBlob(files);
          const zipName = `사진변환_${files.length}장.zip`;
          if (isMobile) {
            const shared = await runOsShare([{ name: zipName, blob: zip }]);
            if (shared) {
              if ($('statusText')) $('statusText').textContent = '일괄 공유 완료';
              return;
            }
          }
          await saveViaPickerOrDownload(zip, zipName);
          if ($('statusText')) $('statusText').textContent = '일괄 저장 완료';
        }
      } catch (err) {
        toast(err && err.message === 'ULTRA_RES_BLOCKED' ? '초고해상도 차단으로 저장 취소' : '저장·공유 중 오류 발생');
      } finally {
        enforceMobileLimits(true);
      }
    });
  });
})();