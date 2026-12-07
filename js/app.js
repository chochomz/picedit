(function () {
  const KAKAO_JS_KEY = '';
  const state = { presetId: 'passport', fmt: 'jpg', dpi: 300, maxKb: 0, pdfMode: 'fit', gifMode: 'single', swapped: false, photos: [], activeIdx: -1, lastResult: null };
  const $ = (id) => document.getElementById(id);
  let previewTimer = null;
  let customLockRatio = 1;
  let syncingCustom = false;
  const getPreset = () => window.AppPresets.find((p) => p.id === state.presetId) || window.AppPresets[0];
  const clampDim = (v) => Math.max(50, Math.min(4000, Math.round(v)));

  function getCustomBaseRatio() {
    const ph = state.photos[state.activeIdx];
    if (ph && ph.width > 0 && ph.height > 0) {
      return state.swapped ? (ph.height / ph.width) : (ph.width / ph.height);
    }
    return customLockRatio > 0 ? customLockRatio : 1;
  }

  function syncCustomFromRatio(anchor) {
    if (syncingCustom || $('customFree').checked) return;
    const ratio = getCustomBaseRatio();
    customLockRatio = ratio;
    const wVal = parseFloat($('customW').value);
    const hVal = parseFloat($('customH').value);
    syncingCustom = true;
    if (anchor === 'h' && hVal > 0) {
      $('customW').value = String(clampDim(hVal * ratio));
    } else if (wVal > 0) {
      $('customH').value = String(clampDim(wVal / ratio));
    }
    syncingCustom = false;
  }

  function onCustomDimInput(changed) {
    if (syncingCustom) return;
    const free = $('customFree').checked;
    const wVal = parseFloat($('customW').value);
    const hVal = parseFloat($('customH').value);
    if (!free) {
      const ratio = getCustomBaseRatio();
      customLockRatio = ratio;
      syncingCustom = true;
      if (changed === 'w' && wVal > 0) {
        $('customH').value = String(clampDim(wVal / ratio));
      } else if (changed === 'h' && hVal > 0) {
        $('customW').value = String(clampDim(hVal * ratio));
      }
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

  function getTargetDims(photo) {
    const p = getPreset(), sc = p.isId && state.dpi === 600 ? 2 : 1;
    let w = p.w * sc, h = p.h * sc, aspect = null;
    if (p.id === 'custom') {
      w = Math.max(50, Math.min(4000, parseInt($('customW').value, 10) || 800));
      h = Math.max(50, Math.min(4000, parseInt($('customH').value, 10) || 800));
      if (state.swapped) [w, h] = [h, w];
      aspect = $('customFree').checked ? NaN : w / h;
    } else if (p.id === 'daily') {
      const rw = photo ? photo.width : 1080, rh = photo ? photo.height : 1440;
      if (rw >= rh) { w = 1080; h = Math.round((1080 * rh) / rw); } else { h = 1080; w = Math.round((1080 * rw) / rh); }
      if (state.swapped) [w, h] = [h, w]; aspect = w / h;
    } else { if (state.swapped) [w, h] = [h, w]; aspect = w / h; }
    return { w, h, aspect, mmW: state.swapped ? p.mmH : p.mmW, mmH: state.swapped ? p.mmW : p.mmH, p };
  }

  function renderPresets() {
    const box = $('presetList'); box.innerHTML = ''; const sc = state.dpi === 600 ? 2 : 1;
    window.AppPresets.forEach((p) => {
      const act = p.id === state.presetId, px = p.isId ? `${p.w * sc}×${p.h * sc}` : (p.id === 'daily' ? '비율유지' : '직접설정');
      const lb = document.createElement('label'); lb.className = 'preset-item' + (act ? ' active' : '');
      lb.innerHTML = `<input type="radio" name="preset" value="${p.id}" ${act ? 'checked' : ''} /><span class="p-name">${p.name}</span><span class="p-cm">${p.cm}</span><span class="p-px">${px}</span>`;
      lb.addEventListener('click', () => {
        if (!window.AppGate.isUnlocked()) return;
        state.presetId = p.id; state.swapped = false;
        $('customRow').classList.toggle('hidden', p.id !== 'custom');
        if (p.id === 'custom' && !$('customFree').checked) syncCustomFromRatio('w');
        const gm = p.isId ? 'face' : 'grid'; window.CropSnapEngine.setGuideMode(gm);
        $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
        renderPresets(); syncCropAspect();
      });
      box.appendChild(lb);
    });
    const cur = getTargetDims(state.photos[state.activeIdx]); $('presetBadge').textContent = `${cur.w}×${cur.h}`;
  }

  function renderSlots() {
    $('photoSlots').querySelectorAll('.slot-btn').forEach((btn, i) => {
      const ph = state.photos[i];
      if (ph) { btn.disabled = false; btn.classList.add('filled'); btn.classList.toggle('active', i === state.activeIdx); btn.style.backgroundImage = `url("${ph.safeUrl}")`; }
      else { btn.disabled = true; btn.classList.remove('filled', 'active'); btn.style.backgroundImage = ''; }
      btn.textContent = String(i + 1);
    });
    $('photoCount').textContent = `${state.photos.length} / 5`;
    $('btnDelPhoto').disabled = state.activeIdx < 0; $('btnConvertSave').disabled = state.photos.length === 0;
    $('zoomSlider').disabled = state.activeIdx < 0; $('rotSlider').disabled = state.activeIdx < 0;
  }

  function saveCurrentCropData() {
    if (state.activeIdx >= 0 && state.photos[state.activeIdx]) { const d = window.CropSnapEngine.getData(); if (d) state.photos[state.activeIdx].cropData = d; }
  }

  function selectPhoto(idx) {
    saveCurrentCropData(); state.activeIdx = idx; renderSlots(); $('saveDrawer').classList.add('hidden');
    const imgEl = $('cropImage'), emptyEl = $('cropEmpty');
    if (idx < 0 || !state.photos[idx]) {
      window.CropSnapEngine.destroy(); imgEl.classList.add('hidden'); emptyEl.classList.remove('hidden');
      $('previewImg').classList.add('hidden'); $('previewNone').classList.remove('hidden');
      ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => ($(k).textContent = '-')); $('statusText').textContent = '대기'; return;
    }
    const ph = state.photos[idx];
    if (ph.width > 0 && ph.height > 0) {
      customLockRatio = ph.width / ph.height;
      if (state.presetId === 'custom' && !$('customFree').checked) syncCustomFromRatio('w');
    }
    const dims = getTargetDims(ph);
    $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    emptyEl.classList.add('hidden'); imgEl.classList.remove('hidden'); imgEl.src = ph.safeUrl;
    $('rotSlider').value = (ph.cropData && ph.cropData.rotate) || 0; $('rotVal').textContent = `${Number($('rotSlider').value).toFixed(1)}°`;
    $('zoomSlider').value = 1; $('zoomVal').textContent = '100%';
    window.CropSnapEngine.init(imgEl, dims.aspect, ph.cropData, (r) => {
      if (r) { $('zoomSlider').value = 1; $('zoomVal').textContent = '100%'; }
      clearTimeout(previewTimer); previewTimer = setTimeout(updateLivePreview, 140);
    });
  }

  function syncCropAspect() {
    const ph = state.photos[state.activeIdx], dims = getTargetDims(ph);
    $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (ph) { window.CropSnapEngine.setAspectRatio(dims.aspect); clearTimeout(previewTimer); previewTimer = setTimeout(updateLivePreview, 140); }
  }

  function makeFileName(index, total) {
    const p = getPreset(), dims = getTargetDims(state.photos[index] || state.photos[0]);
    const clean = p.name.replace(/[\/\s]/g, '_'), suf = total > 1 && state.fmt !== 'pdf' && !(state.fmt === 'gif' && state.gifMode !== 'single') ? `_${index + 1}` : '';
    return `${clean}_${dims.w}x${dims.h}_${state.dpi}dpi${suf}.${state.fmt}`;
  }

  async function updateLivePreview() {
    if (state.activeIdx < 0 || !state.photos[state.activeIdx]) return;
    const dims = getTargetDims(state.photos[state.activeIdx]);
    const canvas = window.CropSnapEngine.renderCanvas(dims.w, dims.h, state.fmt !== 'png'); if (!canvas) return;
    $('statusText').textContent = '계산중…';
    const blob = await window.ImageConverter.toRasterBlob(canvas, state.fmt === 'png' ? 'png' : 'jpg', state.dpi, state.maxKb);
    canvas.width = 0; canvas.height = 0;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    const pvUrl = URL.createObjectURL(blob); state.lastResult = { files: null, previewUrl: pvUrl };
    $('previewImg').src = pvUrl; $('previewImg').classList.remove('hidden'); $('previewNone').classList.add('hidden');
    const kb = (blob.size / 1024).toFixed(1);
    $('metaDim').textContent = `${dims.w} × ${dims.h} px`;
    $('metaSpec').textContent = `${state.fmt.toUpperCase()} / ${state.dpi}dpi` + (state.photos.length > 1 ? ` (${state.photos.length}장)` : '');
    $('metaSize').textContent = (state.fmt === 'jpg' || state.fmt === 'png') ? `${kb} KB` : `약 ${kb} KB (${state.fmt.toUpperCase()})`;
    $('metaName').textContent = makeFileName(state.activeIdx, state.photos.length);
    $('statusText').textContent = '변환 준비 완료';
  }

  async function buildFinalFiles() {
    saveCurrentCropData(); $('statusText').textContent = '변환 중…';
    const canvases = [], total = state.photos.length;
    for (let i = 0; i < total; i++) {
      const ph = state.photos[i], dims = getTargetDims(ph);
      const c = (i === state.activeIdx && window.CropSnapEngine.getInstance())
        ? window.CropSnapEngine.renderCanvas(dims.w, dims.h, state.fmt !== 'png')
        : await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, state.fmt !== 'png');
      canvases.push({ canvas: c, dims });
    }
    const out = [];
    if (state.fmt === 'pdf') {
      const f = canvases[0].dims;
      out.push({ name: makeFileName(0, total), blob: await window.ImageConverter.toPdfBlob(canvases.map((x) => x.canvas), { dpi: state.dpi, pdfMode: state.pdfMode, mmW: f.mmW, mmH: f.mmH }) });
    } else if (state.fmt === 'gif') {
      if (state.gifMode !== 'single' && canvases.length > 1) {
        const bw = canvases[0].canvas.width, bh = canvases[0].canvas.height;
        const norm = canvases.map((x) => {
          if (x.canvas.width === bw && x.canvas.height === bh) return x.canvas;
          const nc = document.createElement('canvas'); nc.width = bw; nc.height = bh; nc.getContext('2d').drawImage(x.canvas, 0, 0, bw, bh); return nc;
        });
        out.push({ name: makeFileName(0, 1), blob: window.ImageConverter.toGifBlob(norm, state.gifMode === 'anim500' ? 500 : 1000) });
      } else for (let i = 0; i < canvases.length; i++) out.push({ name: makeFileName(i, total), blob: window.ImageConverter.toGifBlob([canvases[i].canvas], 0) });
    } else {
      for (let i = 0; i < canvases.length; i++) out.push({ name: makeFileName(i, total), blob: await window.ImageConverter.toRasterBlob(canvases[i].canvas, state.fmt, state.dpi, state.maxKb) });
    }
    canvases.forEach((x) => { x.canvas.width = 0; x.canvas.height = 0; });
    const kb = (out.reduce((s, f) => s + f.blob.size, 0) / 1024).toFixed(1);
    $('metaSize').textContent = out.length > 1 ? `총 ${kb} KB (${out.length}개)` : `${kb} KB`;
    $('statusText').textContent = '저장 위치 선택';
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
    triggerDownload(blob, filename); window.AppGate.toast('파일 다운로드 완료');
  }
  async function runOsShare(files) {
    const sf = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
    if (navigator.canShare && navigator.canShare({ files: sf })) {
      try { await navigator.share({ files: sf, title: '변환된 사진' }); return true; } catch (e) { if (e && e.name === 'AbortError') return true; }
    }
    return false;
  }

  window.addEventListener('app:logout', () => {
    clearTimeout(previewTimer);
    window.CropSnapEngine.destroy();
    state.photos.forEach((ph) => { if (ph && ph.safeUrl) URL.revokeObjectURL(ph.safeUrl); });
    state.photos = [];
    state.activeIdx = -1;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    state.lastResult = null;
    $('saveDrawer').classList.add('hidden');
    selectPhoto(-1);
  });

  document.addEventListener('DOMContentLoaded', () => {
    renderPresets(); renderSlots();
    const bindSeg = (id, key, cb) => $(id).addEventListener('click', (e) => {
      const b = e.target.closest('.seg'); if (!b || !window.AppGate.isUnlocked()) return;
      state[key] = isNaN(b.dataset[Object.keys(b.dataset)[0]]) ? b.dataset[Object.keys(b.dataset)[0]] : Number(b.dataset[Object.keys(b.dataset)[0]]);
      $(id).querySelectorAll('.seg').forEach((x) => x.classList.toggle('active', x === b));
      cb();
    });
    bindSeg('fmtGroup', 'fmt', () => { $('pdfOptRow').classList.toggle('hidden', state.fmt !== 'pdf'); $('gifOptRow').classList.toggle('hidden', state.fmt !== 'gif'); $('saveDrawer').classList.add('hidden'); updateLivePreview(); });
    bindSeg('dpiGroup', 'dpi', () => { renderPresets(); syncCropAspect(); });
    bindSeg('kbGroup', 'maxKb', updateLivePreview);
    bindSeg('pdfModeGroup', 'pdfMode', () => $('saveDrawer').classList.add('hidden'));
    bindSeg('gifModeGroup', 'gifMode', () => $('saveDrawer').classList.add('hidden'));

    $('customW').addEventListener('input', () => onCustomDimInput('w'));
    $('customH').addEventListener('input', () => onCustomDimInput('h'));
    $('customW').addEventListener('blur', () => onCustomDimBlur('w'));
    $('customH').addEventListener('blur', () => onCustomDimBlur('h'));
    $('customFree').addEventListener('change', () => {
      if (!$('customFree').checked) {
        const wVal = parseFloat($('customW').value), hVal = parseFloat($('customH').value);
        if (state.photos[state.activeIdx]) syncCustomFromRatio('w');
        else if (wVal > 0 && hVal > 0) customLockRatio = wVal / hVal;
      }
      syncCropAspect();
    });

    $('btnAddPhoto').addEventListener('click', () => { if (!window.AppGate.isUnlocked()) return; if (state.photos.length >= 5) { window.AppGate.toast('최대 5장까지 가능'); return; } $('fileInput').value = ''; $('fileInput').click(); });
    $('fileInput').addEventListener('change', async (e) => {
      if (!window.AppGate.isUnlocked()) return;
      const list = Array.from(e.target.files || []).slice(0, 5 - state.photos.length); if (!list.length) return;
      $('statusText').textContent = '사진 불러오는 중…'; let first = -1;
      for (const file of list) {
        try { const safe = await window.ImageConverter.loadSafeImage(file); if (first === -1) first = state.photos.length; state.photos.push({ id: Date.now() + Math.random(), name: file.name, safeUrl: safe.url, width: safe.width, height: safe.height, cropData: null }); }
        catch { window.AppGate.toast('지원하지 않는 이미지 형식'); }
      }
      renderSlots(); if (first >= 0) selectPhoto(first);
    });
    $('photoSlots').addEventListener('click', (e) => { const b = e.target.closest('.slot-btn'); if (b && !b.disabled && window.AppGate.isUnlocked()) selectPhoto(Number(b.dataset.idx)); });
    $('btnDelPhoto').addEventListener('click', () => {
      if (state.activeIdx < 0 || !window.AppGate.isUnlocked()) return;
      const rm = state.photos.splice(state.activeIdx, 1)[0]; if (rm) URL.revokeObjectURL(rm.safeUrl);
      const next = state.photos.length ? Math.min(state.activeIdx, state.photos.length - 1) : -1;
      state.activeIdx = -1; renderSlots(); selectPhoto(next);
    });
    $('btnSnapToggle').addEventListener('click', () => { const n = !window.CropSnapEngine.getSnap(); window.CropSnapEngine.setSnap(n); $('btnSnapToggle').classList.toggle('on', n); $('btnSnapToggle').textContent = n ? '자석ON' : '자석OFF'; });
    $('btnGuideToggle').addEventListener('click', () => { const n = window.CropSnapEngine.getGuideMode() === 'face' ? 'grid' : 'face'; window.CropSnapEngine.setGuideMode(n); $('btnGuideToggle').textContent = n === 'face' ? '얼굴선' : '3분할'; });
    $('btnOrient').addEventListener('click', () => { state.swapped = !state.swapped; syncCropAspect(); });
    $('btnResetCrop').addEventListener('click', () => { window.CropSnapEngine.reset(); $('zoomSlider').value = 1; $('zoomVal').textContent = '100%'; $('rotSlider').value = 0; $('rotVal').textContent = '0.0°'; });
    const applyZoom = (v) => { v = Math.max(0.2, Math.min(3, v)); $('zoomSlider').value = v; $('zoomVal').textContent = `${Math.round(v * 100)}%`; window.CropSnapEngine.setZoomRel(v); };
    $('zoomSlider').addEventListener('input', (e) => applyZoom(Number(e.target.value)));
    $('zoomOut').addEventListener('click', () => applyZoom(Number($('zoomSlider').value) - 0.1));
    $('zoomIn').addEventListener('click', () => applyZoom(Number($('zoomSlider').value) + 0.1));
    const applyRot = (v) => { const s = window.CropSnapEngine.setRotate(Math.max(-15, Math.min(15, v))); $('rotSlider').value = s; $('rotVal').textContent = `${s.toFixed(1)}°`; };
    $('rotSlider').addEventListener('input', (e) => applyRot(Number(e.target.value)));
    $('rotLeft').addEventListener('click', () => applyRot(Number($('rotSlider').value) - 0.5));
    $('rotRight').addEventListener('click', () => applyRot(Number($('rotSlider').value) + 0.5));

    $('btnConvertSave').addEventListener('click', async () => {
      if (!window.AppGate.isUnlocked() || !state.photos.length) return;
      $('btnConvertSave').disabled = true;
      try { await buildFinalFiles(); $('saveDrawer').classList.remove('hidden'); }
      catch { window.AppGate.toast('변환 오류 발생'); } finally { $('btnConvertSave').disabled = false; }
    });
    $('actImgSave').addEventListener('click', async () => {
      const files = state.lastResult && state.lastResult.files; if (!files || !files.length) return;
      if (state.fmt === 'pdf') { window.AppGate.toast('PDF는 [파일저장] 또는 [공유] 사용'); return; }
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
      if (state.fmt !== 'jpg' && state.fmt !== 'png') { window.AppGate.toast('PDF·GIF는 [공유(카톡·메일)] 사용'); return; }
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
