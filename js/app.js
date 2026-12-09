(function () {
  const KAKAO_JS_KEY = '';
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
    photos: [],
    activeIdx: -1,
    lastResult: null
  };
  const $ = (id) => document.getElementById(id);
  let previewTimer = null;
  let customLockRatio = 413 / 531;
  let syncingCustom = false;
  let openDd = null;

  const getPreset = () => window.AppPresets.find((p) => p.id === state.presetId) || window.AppPresets[0];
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
    if (!window.AppGate.isUnlocked()) return;
    const willOpen = openDd !== key;
    closeAllDropdowns();
    if (willOpen && DD_MAP[key]) {
      openDd = key;
      const b = $(DD_MAP[key].btn), p = $(DD_MAP[key].panel);
      if (b) { b.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
      if (p) { p.classList.add('open'); p.setAttribute('aria-hidden', 'false'); }
    }
  }

  function updateDropdownLabels() {
    const p = getPreset();
    $('presetCurName').textContent = p.name;
    $('presetCurSub').textContent = p.cm;
    $('valFmt').textContent = state.fmt;
    $('valDpi').textContent = String(state.dpi);
    $('valKb').textContent = formatKbLabel(state.maxKb);
  }

  function resolveSnapModeForPreset(p) {
    if (p && p.snapMode) return p.snapMode;
    if (state.mode === 'object') return 'object';
    if (state.mode === 'landscape') return 'landscape';
    return 'portrait';
  }

  function computePresetDims(p, dpi, photo, swapped) {
    let w = p.w, h = p.h;
    if (p.isId) {
      const sc = (dpi || 300) / 300;
      w = clampDim(p.w * sc);
      h = clampDim(p.h * sc);
    } else if (p.id === 'daily') {
      const rw = photo ? photo.width : 1080, rh = photo ? photo.height : 1440;
      if (rw >= rh) { w = 1080; h = clampDim((1080 * rh) / rw); }
      else { h = 1080; w = clampDim((1080 * rw) / rh); }
    } else if (p.id === 'custom') {
      w = clampDim(parseInt($('customW').value, 10) || 800);
      h = clampDim(parseInt($('customH').value, 10) || 800);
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
    $('customW').value = String(dims.w);
    $('customH').value = String(dims.h);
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
    if (syncingCustom || $('customFree').checked) return;
    const ratio = getActiveBaseRatio();
    customLockRatio = ratio;
    const wVal = parseFloat($('customW').value);
    const hVal = parseFloat($('customH').value);
    syncingCustom = true;
    if (anchor === 'h' && hVal > 0) $('customW').value = String(clampDim(hVal * ratio));
    else if (wVal > 0) $('customH').value = String(clampDim(wVal / ratio));
    syncingCustom = false;
  }

  function onCustomDimInput(changed) {
    if (syncingCustom) return;
    const el = changed === 'w' ? $('customW') : $('customH');
    const clean = el.value.replace(/[^\d]/g, '').slice(0, 4);
    if (el.value !== clean) el.value = clean;
    state.userDimsDirty = true;
    const free = $('customFree').checked;
    const wVal = parseFloat($('customW').value);
    const hVal = parseFloat($('customH').value);
    if (!free) {
      const ratio = getActiveBaseRatio();
      customLockRatio = ratio;
      syncingCustom = true;
      if (changed === 'w' && wVal > 0) $('customH').value = String(clampDim(wVal / ratio));
      else if (changed === 'h' && hVal > 0) $('customW').value = String(clampDim(hVal * ratio));
      syncingCustom = false;
    } else if (wVal > 0 && hVal > 0) {
      customLockRatio = wVal / hVal;
    }
    syncCropAspect();
  }

  function onCustomDimBlur(changed) {
    const el = changed === 'w' ? $('customW') : $('customH');
    const cur = parseInt(el.value, 10);
    el.value = String(clampDim(isNaN(cur) ? 800 : cur));
    if (!$('customFree').checked) syncCustomFromRatio(changed);
    syncCropAspect();
  }

  function getTargetDims(photo, optsOverride) {
    const p = getPreset();
    const dpi = optsOverride ? optsOverride.dpi : state.dpi;
    const free = $('customFree').checked;
    let w, h, aspect;
    if (p.id === 'custom' || state.userDimsDirty) {
      w = clampDim(parseInt($('customW').value, 10) || p.w || 800);
      h = clampDim(parseInt($('customH').value, 10) || p.h || 800);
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
    const btnOne = $('btnApplyOne'), btnAll = $('btnApplyAll'), stEl = $('applyStatus');
    btnOne.disabled = !ph;
    btnAll.disabled = total === 0;
    btnOne.textContent = ph ? `선택적용 (${state.activeIdx + 1}번)` : '선택적용';
    btnAll.textContent = total > 0 ? `일괄적용 (${total}장)` : '일괄적용';

    if (!ph) {
      btnOne.classList.remove('pending');
      btnAll.classList.remove('pending');
      stEl.classList.remove('pending');
      stEl.textContent = '사진 불러오기 후 포맷·화질·용량을 [선택적용] 또는 [일괄적용] 하세요';
      return;
    }

    const applied = getPhotoOpts(ph);
    const pending = snapshotOpts();
    const diffOne = !isSameOpts(applied, pending);
    const diffAny = state.photos.some((item) => !isSameOpts(getPhotoOpts(item), pending));

    btnOne.classList.toggle('pending', diffOne);
    btnAll.classList.toggle('pending', diffAny);
    stEl.classList.toggle('pending', diffOne);

    if (diffOne) {
      stEl.textContent = `${state.activeIdx + 1}번 적용값: ${optsSummary(applied)} ▶ 변경대기: ${optsSummary(pending)} (적용 클릭)`;
    } else {
      stEl.textContent = `${state.activeIdx + 1}번 적용됨: ${optsSummary(applied)}`;
    }
  }

  function renderPresets() {
    const box = $('presetList');
    box.textContent = '';
    const ph = state.photos[state.activeIdx];
    const filtered = window.AppPresets.filter((p) => p.mode === state.mode || p.mode === 'all');
    filtered.forEach((p) => {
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
        if (!window.AppGate.isUnlocked()) return;
        state.presetId = p.id;
        state.swapped = false;
        syncInputsFromPreset(true);
        const gm = p.guide || (p.isId ? 'face' : 'grid');
        window.CropSnapEngine.setGuideMode(gm);
        window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(p));
        $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
        renderPresets();
        syncCropAspect();
        closeAllDropdowns();
      });
      box.appendChild(lb);
    });
    updateDropdownLabels();
    const cur = getTargetDims(ph);
    $('presetBadge').textContent = `${cur.w}×${cur.h}`;
  }

  function selectMode(mode) {
    state.mode = mode;
    $('modeBar').querySelectorAll('.mode-chip').forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const firstPreset = window.AppPresets.find((p) => p.mode === mode) || window.AppPresets[0];
    state.presetId = firstPreset.id;
    state.swapped = false;
    syncInputsFromPreset(true);
    const gm = firstPreset.guide || (firstPreset.isId ? 'face' : 'grid');
    window.CropSnapEngine.setGuideMode(gm);
    window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(firstPreset));
    $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets();
    syncCropAspect();
    closeAllDropdowns();
  }

  function renderSlots() {
    $('photoSlots').querySelectorAll('.slot-btn').forEach((btn, i) => {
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
        btn.textContent = String(i + 1);
      }
    });
    $('photoCount').textContent = `${state.photos.length} / 5`;
    const hasPhotos = state.photos.length > 0;
    $('btnDelPhoto').disabled = state.activeIdx < 0;
    $('btnQuickSave').disabled = !hasPhotos;
    $('btnConvertSave').disabled = !hasPhotos;
    $('zoomSlider').disabled = state.activeIdx < 0;
    $('rotSlider').disabled = state.activeIdx < 0;
    updateApplyUI();
  }

  function saveCurrentCropData() {
    if (state.activeIdx >= 0 && state.photos[state.activeIdx]) {
      const d = window.CropSnapEngine.getData();
      if (d) state.photos[state.activeIdx].cropData = d;
    }
  }

  function selectPhoto(idx) {
    saveCurrentCropData();
    state.activeIdx = idx;
    renderSlots();
    $('saveDrawer').classList.add('hidden');
    $('btnConvertSave').setAttribute('aria-expanded', 'false');
    const imgEl = $('cropImage'), emptyEl = $('cropEmpty');
    if (idx < 0 || !state.photos[idx]) {
      window.CropSnapEngine.destroy();
      imgEl.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      $('previewImg').classList.add('hidden');
      $('previewNone').classList.remove('hidden');
      ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => ($(k).textContent = '-'));
      $('statusText').textContent = '대기';
      return;
    }
    const ph = state.photos[idx], opts = getPhotoOpts(ph);
    if (!state.userDimsDirty && (state.presetId === 'daily' || state.presetId === 'custom')) {
      syncInputsFromPreset(false);
    }
    const dims = getTargetDims(ph, opts);
    $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    emptyEl.classList.add('hidden');
    imgEl.src = ph.safeUrl;
    $('rotSlider').value = (ph.cropData && ph.cropData.rotate) || 0;
    $('rotVal').textContent = `${Number($('rotSlider').value).toFixed(1)}°`;
    $('zoomSlider').value = 1;
    $('zoomVal').textContent = '100%';

    window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(getPreset()));
    window.CropSnapEngine.init(imgEl, dims.aspect, ph.cropData, (resetZoom, relZoom) => {
      if (resetZoom) {
        $('zoomSlider').value = 1;
        $('zoomVal').textContent = '100%';
      } else if (typeof relZoom === 'number' && isFinite(relZoom)) {
        const clamped = Math.max(0.2, Math.min(3, relZoom));
        $('zoomSlider').value = clamped;
        $('zoomVal').textContent = `${Math.round(clamped * 100)}%`;
      }
      clearTimeout(previewTimer);
      previewTimer = setTimeout(updateLivePreview, 140);
    }, ph.snapMap || null);

    if (!ph.snapMap && !ph._analyzing) {
      ph._analyzing = true;
      window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => {
        ph._analyzing = false;
        ph.snapMap = res;
        if (state.photos[state.activeIdx] === ph) {
          window.CropSnapEngine.setSnapData(res);
        }
      });
    }
  }

  function syncCropAspect() {
    const ph = state.photos[state.activeIdx];
    const opts = ph ? getPhotoOpts(ph) : snapshotOpts();
    const dims = getTargetDims(ph, opts);
    $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (ph) {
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
    if (state.activeIdx < 0 || !state.photos[state.activeIdx]) return;
    const ph = state.photos[state.activeIdx], opts = getPhotoOpts(ph);
    const dims = getTargetDims(ph, opts);
    const canvas = window.CropSnapEngine.renderCanvas(dims.w, dims.h, opts.fmt !== 'png');
    if (!canvas) return;
    $('statusText').textContent = '계산중…';
    const blob = await window.ImageConverter.toRasterBlob(canvas, opts.fmt === 'png' ? 'png' : 'jpg', opts.dpi, opts.maxKb);
    canvas.width = 0; canvas.height = 0;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    const pvUrl = URL.createObjectURL(blob);
    state.lastResult = { files: null, previewUrl: pvUrl };
    $('previewImg').src = pvUrl;
    $('previewImg').classList.remove('hidden');
    $('previewNone').classList.add('hidden');
    const kb = (blob.size / 1024).toFixed(1);
    $('metaDim').textContent = `${dims.w} × ${dims.h} px`;
    $('metaSpec').textContent = `${opts.fmt} / ${opts.dpi}dpi / ${formatKbLabel(opts.maxKb)}` + (state.photos.length > 1 ? ` (${state.activeIdx + 1}/${state.photos.length})` : '');
    $('metaSize').textContent = (opts.fmt === 'jpg' || opts.fmt === 'png') ? `${kb} KB` : `약 ${kb} KB (${opts.fmt})`;
    $('metaName').textContent = makeFileName(state.activeIdx, state.photos.length, opts);
    $('statusText').textContent = '변환 준비 완료';
  }

  async function buildFinalFiles() {
    saveCurrentCropData();
    $('statusText').textContent = '변환 중…';
    const items = [], total = state.photos.length;
    for (let i = 0; i < total; i++) {
      const ph = state.photos[i], opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts);
      const c = (i === state.activeIdx && window.CropSnapEngine.getInstance())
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
    $('metaSize').textContent = out.length > 1 ? `총 ${kb} KB (${out.length}개)` : `${kb} KB`;
    $('statusText').textContent = '변환 완료';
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
        window.AppGate.toast('선택 폴더에 저장 완료'); return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    triggerDownload(blob, filename); window.AppGate.toast('저장 완료: ' + filename);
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
    window.CropSnapEngine.destroy();
    state.photos.forEach((ph) => { if (ph && ph.safeUrl) URL.revokeObjectURL(ph.safeUrl); if (ph) ph.snapMap = null; });
    state.photos = [];
    state.activeIdx = -1;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    state.lastResult = null;
    $('saveDrawer').classList.add('hidden');
    selectPhoto(-1);
  });

  document.addEventListener('DOMContentLoaded', () => {
    syncInputsFromPreset(true);
    renderPresets();
    renderSlots();

    $('modeBar').addEventListener('click', (e) => {
      const b = e.target.closest('.mode-chip');
      if (!b || !window.AppGate.isUnlocked()) return;
      selectMode(b.dataset.mode);
    });

    document.querySelectorAll('.dd-trigger[data-dd]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDropdown(btn.dataset.dd);
      });
    });
    document.addEventListener('click', (e) => {
      if (!openDd) return;
      if (!e.target.closest('.dd-wrap, .dd-opt-grid, .dd-opt-panel')) closeAllDropdowns();
    });

    const bindDdOpt = (id, key, cb) => $(id).addEventListener('click', (e) => {
      const b = e.target.closest('.dd-opt-item, .seg');
      if (!b || !window.AppGate.isUnlocked()) return;
      const raw = b.dataset[Object.keys(b.dataset)[0]];
      state[key] = isNaN(raw) ? raw : Number(raw);
      $(id).querySelectorAll('.dd-opt-item, .seg').forEach((x) => x.classList.toggle('active', x === b));
      updateDropdownLabels();
      updateApplyUI();
      cb();
    });
    bindDdOpt('fmtGroup', 'fmt', () => {
      $('pdfOptRow').classList.toggle('hidden', state.fmt !== 'pdf');
      $('gifOptRow').classList.toggle('hidden', state.fmt !== 'gif');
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

    $('btnApplyOne').addEventListener('click', () => {
      if (!window.AppGate.isUnlocked() || state.activeIdx < 0 || !state.photos[state.activeIdx]) return;
      const snap = snapshotOpts();
      state.photos[state.activeIdx].opts = snap;
      $('saveDrawer').classList.add('hidden');
      renderSlots();
      syncCropAspect();
      window.AppGate.toast(`${state.activeIdx + 1}번 사진에 ${optsSummary(snap)} 적용`);
    });

    $('btnApplyAll').addEventListener('click', () => {
      if (!window.AppGate.isUnlocked() || !state.photos.length) return;
      const snap = snapshotOpts();
      state.photos.forEach((ph) => { ph.opts = Object.assign({}, snap); });
      $('saveDrawer').classList.add('hidden');
      renderSlots();
      syncCropAspect();
      window.AppGate.toast(`전체 ${state.photos.length}장에 ${optsSummary(snap)} 일괄적용`);
    });

    $('customW').addEventListener('input', () => onCustomDimInput('w'));
    $('customH').addEventListener('input', () => onCustomDimInput('h'));
    $('customW').addEventListener('blur', () => onCustomDimBlur('w'));
    $('customH').addEventListener('blur', () => onCustomDimBlur('h'));
    $('customFree').addEventListener('change', () => {
      if (!$('customFree').checked) {
        syncCustomFromRatio('w');
      }
      syncCropAspect();
    });

    $('btnAddPhoto').addEventListener('click', () => {
      if (!window.AppGate.isUnlocked()) return;
      if (state.photos.length >= 5) { window.AppGate.toast('최대 5장까지 가능'); return; }
      $('fileInput').value = '';
      $('fileInput').click();
    });

    $('fileInput').addEventListener('change', async (e) => {
      if (!window.AppGate.isUnlocked()) return;
      const list = Array.from(e.target.files || []).slice(0, 5 - state.photos.length);
      if (!list.length) return;
      $('statusText').textContent = '사진 불러오는 중…';
      let first = -1;
      const initOpts = snapshotOpts();
      for (const file of list) {
        try {
          const safe = await window.ImageConverter.loadSafeImage(file);
          if (first === -1) first = state.photos.length;
          const ph = { id: Date.now() + Math.random(), name: file.name, safeUrl: safe.url, width: safe.width, height: safe.height, cropData: null, snapMap: null, _analyzing: true, opts: Object.assign({}, initOpts) };
          state.photos.push(ph);
          window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => {
            ph._analyzing = false;
            ph.snapMap = res;
            if (state.photos[state.activeIdx] === ph) {
              window.CropSnapEngine.setSnapData(res);
            }
          });
        } catch (err) {
          window.AppGate.toast(err && err.message === 'FILE_TOO_LARGE' ? '50MB 이하 이미지만 지원' : '지원하지 않는 이미지 형식');
        }
      }
      renderSlots();
      if (first >= 0) selectPhoto(first);
    });

    $('photoSlots').addEventListener('click', (e) => {
      const b = e.target.closest('.slot-btn');
      if (b && !b.disabled && window.AppGate.isUnlocked()) selectPhoto(Number(b.dataset.idx));
    });

    $('btnDelPhoto').addEventListener('click', () => {
      if (state.activeIdx < 0 || !window.AppGate.isUnlocked()) return;
      const rm = state.photos.splice(state.activeIdx, 1)[0];
      if (rm) { URL.revokeObjectURL(rm.safeUrl); rm.snapMap = null; }
      const next = state.photos.length ? Math.min(state.activeIdx, state.photos.length - 1) : -1;
      state.activeIdx = -1;
      renderSlots();
      selectPhoto(next);
    });

    $('btnAutoFit').addEventListener('click', () => {
      if (!window.AppGate.isUnlocked() || state.activeIdx < 0) return;
      const ok = window.CropSnapEngine.autoFitToSubject();
      window.AppGate.toast(ok ? '인식된 피사체 경계에 자동 맞춤 완료' : '기본 중앙 맞춤 적용');
    });

    $('btnSnapToggle').addEventListener('click', () => {
      const n = !window.CropSnapEngine.getSnap();
      window.CropSnapEngine.setSnap(n);
      $('btnSnapToggle').classList.toggle('on', n);
      $('btnSnapToggle').textContent = n ? '자석ON' : '자석OFF';
    });

    $('btnGuideToggle').addEventListener('click', () => {
      const n = window.CropSnapEngine.getGuideMode() === 'face' ? 'grid' : 'face';
      window.CropSnapEngine.setGuideMode(n);
      $('btnGuideToggle').textContent = n === 'face' ? '얼굴선' : '3분할';
    });

    $('btnOrient').addEventListener('click', () => {
      state.swapped = !state.swapped;
      const w = $('customW').value, h = $('customH').value;
      syncingCustom = true;
      $('customW').value = h;
      $('customH').value = w;
      syncingCustom = false;
      customLockRatio = (parseFloat(h) || 1) / (parseFloat(w) || 1);
      syncCropAspect();
    });

    $('btnResetCrop').addEventListener('click', () => {
      window.CropSnapEngine.reset();
      $('zoomSlider').value = 1; $('zoomVal').textContent = '100%';
      $('rotSlider').value = 0; $('rotVal').textContent = '0.0°';
    });

    const applyZoom = (v) => {
      v = Math.max(0.2, Math.min(3, v));
      $('zoomSlider').value = v;
      $('zoomVal').textContent = `${Math.round(v * 100)}%`;
      window.CropSnapEngine.setZoomRel(v);
    };
    $('zoomSlider').addEventListener('input', (e) => applyZoom(Number(e.target.value)));
    $('zoomOut').addEventListener('click', () => applyZoom(Number($('zoomSlider').value) - 0.1));
    $('zoomIn').addEventListener('click', () => applyZoom(Number($('zoomSlider').value) + 0.1));

    const applyRot = (v) => {
      const s = window.CropSnapEngine.setRotate(Math.max(-15, Math.min(15, v)));
      $('rotSlider').value = s;
      $('rotVal').textContent = `${s.toFixed(1)}°`;
    };
    $('rotSlider').addEventListener('input', (e) => applyRot(Number(e.target.value)));
    $('rotLeft').addEventListener('click', () => applyRot(Number($('rotSlider').value) - 0.5));
    $('rotRight').addEventListener('click', () => applyRot(Number($('rotSlider').value) + 0.5));

    $('btnQuickSave').addEventListener('click', async () => {
      if (!window.AppGate.isUnlocked() || !state.photos.length) return;
      $('btnQuickSave').disabled = true;
      $('btnConvertSave').disabled = true;
      try {
        const files = await buildFinalFiles();
        if (!files || !files.length) return;
        const isMobile = /iphone|ipad|ipod|android/i.test(navigator.userAgent);
        if (files.length === 1) {
          if (isMobile && !/\.pdf$/i.test(files[0].name)) {
            const shared = await runOsShare(files);
            if (!shared) triggerDownload(files[0].blob, files[0].name);
          } else {
            triggerDownload(files[0].blob, files[0].name);
          }
          $('statusText').textContent = '즉시 저장 완료';
          window.AppGate.toast('즉시 저장 완료: ' + files[0].name);
        } else {
          const zip = await window.ImageConverter.toZipBlob(files);
          triggerDownload(zip, `사진변환_${files.length}장.zip`);
          $('statusText').textContent = '일괄 저장 완료';
          window.AppGate.toast(`${files.length}장 ZIP 즉시 저장 완료`);
        }
      } catch {
        window.AppGate.toast('저장 중 오류 발생');
      } finally {
        $('btnQuickSave').disabled = false;
        $('btnConvertSave').disabled = false;
      }
    });

    $('btnConvertSave').addEventListener('click', async () => {
      if (!window.AppGate.isUnlocked() || !state.photos.length) return;
      const drawer = $('saveDrawer');
      if (!drawer.classList.contains('hidden') && state.lastResult && state.lastResult.files) {
        drawer.classList.add('hidden');
        $('btnConvertSave').setAttribute('aria-expanded', 'false');
        return;
      }
      $('btnConvertSave').disabled = true;
      $('btnQuickSave').disabled = true;
      try {
        await buildFinalFiles();
        drawer.classList.remove('hidden');
        $('btnConvertSave').setAttribute('aria-expanded', 'true');
        $('statusText').textContent = '저장 위치 선택';
      } catch {
        window.AppGate.toast('변환 오류 발생');
      } finally {
        $('btnConvertSave').disabled = false;
        $('btnQuickSave').disabled = false;
      }
    });

    $('actImgSave').addEventListener('click', async () => {
      const files = state.lastResult && state.lastResult.files; if (!files || !files.length) return;
      if (files.some((f) => /\.pdf$/i.test(f.name))) { window.AppGate.toast('pdf 포함 시 [파일저장] 또는 [공유] 사용'); return; }
      if (/iphone|ipad|ipod|android/i.test(navigator.userAgent) && (await runOsShare(files))) return;
      if (files.length === 1) await saveViaPickerOrDownload(files[0].blob, files[0].name);
      else await saveViaPickerOrDownload(await window.ImageConverter.toZipBlob(files), `사진변환_${files.length}장.zip`);
    });
    $('actFileSave').addEventListener('click', async () => {
      const files = state.lastResult && state.lastResult.files; if (!files || !files.length) return;
      if (files.length === 1) await saveViaPickerOrDownload(files[0].blob, files[0].name);
      else await saveViaPickerOrDownload(await window.ImageConverter.toZipBlob(files), `사진변환_${files.length}장.zip`);
    });
    $('actOsShare').addEventListener('click', async () => {
      const files = state.lastResult && state.lastResult.files; if (!files || !files.length) return;
      if (!(await runOsShare(files))) window.AppGate.toast('PC에서는 [파일저장] 후 첨부해 주세요');
    });
    $('actKakaoApi').addEventListener('click', async () => {
      const files = state.lastResult && state.lastResult.files; if (!files || !files.length) return;
      if (!/\.(jpg|jpeg|png)$/i.test(files[0].name)) { window.AppGate.toast('pdf·gif는 [공유(카톡·메일)] 사용'); return; }
      if (!KAKAO_JS_KEY) { window.AppGate.toast('js/app.js 상단에 카카오 JS 키 입력 필요'); return; }
      if (!window.Kakao) { window.AppGate.toast('오프라인 상태 또는 카카오 SDK 미로드'); return; }
      try {
        if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY);
        $('statusText').textContent = '카카오 전송 중…';
        const up = await window.Kakao.Share.uploadImage({ file: [new File([files[0].blob], files[0].name, { type: files[0].blob.type })] });
        window.Kakao.Share.sendDefault({ objectType: 'feed', content: { title: files[0].name, description: `${$('metaDim').textContent} · ${$('metaSize').textContent}`, imageUrl: up.infos.original.url, link: { mobileWebUrl: up.infos.original.url, webUrl: up.infos.original.url } } });
        $('statusText').textContent = '카카오 전송 완료';
      } catch { window.AppGate.toast('카카오 도메인 등록·키 확인 필요'); }
    });
  });
})();