(function () {
  window.__PICBOX_VER = '2.1.2';

  const FONT_GROUPS = [
    {
      label: '한글 공개 폰트 (7종)',
      items: [
        { name: '본고딕 (Noto Sans)', fam: "'Noto Sans KR', sans-serif", sample: '가나다라 아름다운 사진' },
        { name: '본명조 (Noto Serif)', fam: "'Noto Serif KR', serif", sample: '가나다라 서정적인 시' },
        { name: '배민 주아체 (Jua)', fam: "'Jua', sans-serif", sample: '가나다라 둥글고 귀여운' },
        { name: '나눔손글씨 펜', fam: "'Nanum Pen Script', cursive", sample: '가나다라 감성 손글씨' },
        { name: '검은고딕 (강조)', fam: "'Black Han Sans', sans-serif", sample: '가나다라 힘있는 제목' },
        { name: '배민 도현체 (Do Hyeon)', fam: "'Do Hyeon', sans-serif", sample: '가나다라 또렷한 타이틀' },
        { name: '고운바탕 (시·감성)', fam: "'Gowun Batang', serif", sample: '가나다라 고운 시 한 편' }
      ]
    },
    {
      label: '영문 공개 폰트 (7종)',
      items: [
        { name: 'Roboto', fam: "'Roboto', sans-serif", sample: 'Clean Modern Photo 123' },
        { name: 'Playfair Display', fam: "'Playfair Display', serif", sample: 'Classic Editorial Style' },
        { name: 'Montserrat', fam: "'Montserrat', sans-serif", sample: 'BOLD GEOMETRIC TITLE' },
        { name: 'Pacifico', fam: "'Pacifico', cursive", sample: 'Sweet Memories Forever' },
        { name: 'JetBrains Mono', fam: "'JetBrains Mono', monospace", sample: 'PICBOX 2025.01' },
        { name: 'Dancing Script', fam: "'Dancing Script', cursive", sample: 'Handwritten Lovely Day' },
        { name: 'Oswald', fam: "'Oswald', sans-serif", sample: 'STRONG IMPACT HEADER' }
      ]
    }
  ];

  const BORDER_NAMES = {
    none: '없음', solid: '실선', bold: '굵은선', double: '이중선',
    dashed: '점선', round: '4각라운드', whiteFrame: '화이트액자', classicFrame: '클래식액자'
  };

  const defFilter = () => (window.ProFilters ? window.ProFilters.defaultConfig() : (window.FilterEngine ? window.FilterEngine.defaultConfig() : { tone: 'none', toneAmt: 75, bwDir: 'all', grain: 0, blur: 0, vignette: 0, decor: 'none', curlCorner: 'br', decorAmt: 35 }));

  const state = {
    mode: 'id', presetId: 'passport', fmt: 'jpg', dpi: 300, maxKb: 0,
    pdfMode: 'fit', gifMode: 'single', swapped: false, userDimsDirty: false,
    adjMode: 'zoom', curZoom: 1, curRot: 0, maxPhotos: 30, dimBlocked: false, overCount: false,
    photos: [], activeIdx: -1, editIdx: -1, pvViewIdx: -1, lastResult: null, openAcc: null, inlineEditId: null, inlineScope: 'sel',
    ovStyle: {
      tab: 'shape', fltSub: 'tone', color: '#ef4444', strokeWidth: 3, fill: false,
      fontFamily: "'Noto Sans KR', sans-serif", fontSize: 20, bold: true,
      bgStyle: 'stroke', opacity: 100, borderStyle: 'none', borderWidth: 6, maskMode: 'mosaic', maskAmt: 0
    }
  };

  const $ = (id) => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const isUnlocked = () => !!(window.AppGate && typeof window.AppGate.isUnlocked === 'function' && window.AppGate.isUnlocked());
  const toast = (msg) => { if (window.AppGate && typeof window.AppGate.toast === 'function') window.AppGate.toast(msg); };
  const getLimits = () => (window.ImageConverter && window.ImageConverter.MOBILE_LIMITS) || { MAX_OUT_DIM: 4096, MAX_OUT_PIXELS: 8300000, MAX_PHOTOS_ABS: 30 };
  const nextTick = () => new Promise((r) => setTimeout(r, 0));

  let previewTimer = null, previewSeq = 0, pvBatchSeq = 0, editorLoadSeq = 0;
  let isInitCropCallback = false, suppressNextCropMark = false;
  let customLockRatio = 413 / 531, syncingCustom = false, syncingOvUI = false, openDd = null, isComposing = false, savedRichRange = null;

  const getPresets = () => (Array.isArray(window.AppPresets) && window.AppPresets.length ? window.AppPresets : [{ id: 'passport', name: '여권/운전/민증', cm: '3.5×4.5', w: 413, h: 531, mmW: 35, mmH: 45, isId: true, mode: 'id' }]);
  const getPreset = () => { const list = getPresets(); return list.find((p) => p.id === state.presetId) || list[0]; };
  const clampDim = (v) => Math.max(50, Math.min(9999, Math.round(v)));
  const isDimOverLimit = (w, h) => { const lim = getLimits(); return w > lim.MAX_OUT_DIM || h > lim.MAX_OUT_DIM || (w * h) > lim.MAX_OUT_PIXELS; };
  const snapshotOpts = () => ({ fmt: state.fmt, dpi: state.dpi, maxKb: state.maxKb, pdfMode: state.pdfMode, gifMode: state.gifMode });
  const getPhotoOpts = (ph) => (ph && ph.opts ? ph.opts : snapshotOpts());
  const formatKbLabel = (kb) => (!kb ? '기본' : (kb === 1024 ? '1mb' : (kb === 2048 ? '2mb' : kb + 'kb')));
  const formatFileBytes = (bytes) => (!(bytes > 0) ? '0KB' : (bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(bytes / 1024)) + 'KB'));
  const optsSummary = (o) => `${o.fmt}·${o.dpi}dpi·${formatKbLabel(o.maxKb)}`;
  const isSameOpts = (a, b) => a && b && a.fmt === b.fmt && a.dpi === b.dpi && a.maxKb === b.maxKb && a.pdfMode === b.pdfMode && a.gifMode === b.gifMode;

  /* === v1.8.1 작업 상태 헬퍼 === */
  const getEditPhoto = () => (state.editIdx >= 0 && state.photos[state.editIdx] ? state.photos[state.editIdx] : null);
  const isPhotoWorked = (ph) => !!(ph && (ph.edited03 || ph.edited04));
  const getCheckedIndices = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (state.photos[i] && state.photos[i].checked) r.push(i); return r; };
  const getAppliedIndices = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (state.photos[i] && state.photos[i].applied) r.push(i); return r; };
  const getWorkedIndices = () => { const r = []; for (let i = 0; i < state.photos.length; i++) if (isPhotoWorked(state.photos[i])) r.push(i); return r; };
  const getWorkBadgeText = (ph) => (!ph ? '' : (ph.edited03 && ph.edited04 ? '03+04' : (ph.edited03 ? '03' : (ph.edited04 ? '04' : ''))));

  function computeEdited04(ph) {
    if (!ph) return false;
    const hasOv = Array.isArray(ph.overlays) && ph.overlays.length > 0;
    const hasBd = window.ProEffects ? window.ProEffects.hasBorderActive(ph.frameBorder) : !!(ph.frameBorder && ph.frameBorder.style && ph.frameBorder.style !== 'none');
    const hasFlt = !!(window.ProFilters && window.ProFilters.hasActive(ph.filterCfg)) || !!(window.ProEffects && (window.ProEffects.hasGeoActive(ph.filterCfg && ph.filterCfg.geo) || window.ProEffects.hasFxActive(ph.filterCfg))) || !!(window.FilterEngine && window.FilterEngine.hasActive(ph.filterCfg));
    return hasOv || hasBd || hasFlt;
  }

  function syncWorkedSelection(ph) {
    if (!ph) return;
    if (isPhotoWorked(ph)) {
      if (!ph.userSelOverride) ph.selected = true;
    } else {
      ph.selected = false;
      ph.userSelOverride = false;
    }
  }

  function markEdited03(ph) {
    if (!ph) return;
    const changed = !ph.edited03;
    ph.edited03 = true;
    ph.pvBytes = 0;
    syncWorkedSelection(ph);
    if (changed) { renderEditorNavBars(); renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); }
    else renderEditorNavBars();
  }

  function syncEditorEmptyMessages() {
    const hasEdit = !!getEditPhoto();
    const msg = state.photos.length === 0
      ? '02번 [사진선택/불러오기]에서\n사진을 불러온 뒤 [선택적용]을 눌러주세요'
      : '02번에서 작업할 사진을 선택(✓)한 뒤\n[선택적용] 또는 [일괄적용]을 눌러주세요';
    const cEmp = $('cropEmpty'), oEmp = $('ovEmpty');
    if (cEmp) { cEmp.textContent = msg; cEmp.classList.toggle('hidden', hasEdit); }
    if (oEmp) { oEmp.textContent = msg; oEmp.classList.toggle('hidden', hasEdit); }
  }

  function renderEditorNavBars() {
    const appIds = getAppliedIndices();
    const hasApp = appIds.length > 0 && state.editIdx >= 0 && !!state.photos[state.editIdx];
    const pos = hasApp ? appIds.indexOf(state.editIdx) : -1;
    const ph = hasApp ? state.photos[state.editIdx] : null;
    const infoTxt = hasApp ? `적용 ${pos + 1}/${appIds.length} · #${state.editIdx + 1}번` : '적용 0/0';
    const tagTxt = !ph ? '미작업' : (ph.edited03 && ph.edited04 ? '03+04 완료' : (ph.edited03 ? '03 조정됨' : (ph.edited04 ? '04 꾸밈' : '미작업')));
    const worked = isPhotoWorked(ph);
    [['cropNavBar', 'cropNavInfo', 'cropNavTag', 'btnCropPrev', 'btnCropNext'],
     ['ovNavBar', 'ovNavInfo', 'ovNavTag', 'btnOvPrev', 'btnOvNext']].forEach(([barId, infoId, tagId, prevId, nextId]) => {
      if ($(barId)) $(barId).classList.toggle('hidden', !hasApp);
      if ($(infoId)) $(infoId).textContent = infoTxt;
      if ($(tagId)) { $(tagId).textContent = tagTxt; $(tagId).classList.toggle('worked', worked); }
      if ($(prevId)) $(prevId).disabled = appIds.length <= 1;
      if ($(nextId)) $(nextId).disabled = appIds.length <= 1;
    });
  }

  function stepAppliedPhoto(dir) {
    if (!isUnlocked()) return;
    const appIds = getAppliedIndices();
    if (appIds.length <= 1) return;
    const curPos = appIds.indexOf(state.editIdx);
    const nextPos = ((curPos < 0 ? 0 : curPos) + dir + appIds.length) % appIds.length;
    loadToEditors(appIds[nextPos]);
  }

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
    const willOpen = openDd !== key; closeAllDropdowns();
    if (willOpen && DD_MAP[key]) {
      openDd = key; const b = $(DD_MAP[key].btn), p = $(DD_MAP[key].panel);
      if (b) { b.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
      if (p) { p.classList.add('open'); p.setAttribute('aria-hidden', 'false'); }
    }
  }
  function closeAllAccordions() {
    state.openAcc = null;
    document.querySelectorAll('.acc-card').forEach((card) => { card.classList.remove('open'); const h = card.querySelector('.acc-head'); if (h) h.setAttribute('aria-expanded', 'false'); });
    closeAllDropdowns(); closeInlineEdit(false);
  }
  function toggleAccordion(step) {
    if (!isUnlocked()) return;
    const next = (state.openAcc === step) ? null : step; closeAllAccordions(); if (!next) return;
    state.openAcc = next;
    const card = document.querySelector(`.acc-card[data-step="${next}"]`);
    if (card) { card.classList.add('open'); const h = card.querySelector('.acc-head'); if (h) h.setAttribute('aria-expanded', 'true'); }
    if (next === '3') {
      syncEditorEmptyMessages(); renderEditorNavBars();
      if (state.editIdx >= 0 && window.CropSnapEngine && window.CropSnapEngine.forceResize) {
        requestAnimationFrame(() => window.CropSnapEngine.forceResize());
        setTimeout(() => { if (state.openAcc === '3') window.CropSnapEngine.forceResize(); }, 280);
      }
    } else if (next === '4') {
      syncEditorEmptyMessages(); renderEditorNavBars();
      if ($('ovToolsScroll')) $('ovToolsScroll').scrollTop = 0;
      if (window.ProStudio && window.ProStudio.onBaseCanvasReady) window.ProStudio.onBaseCanvasReady();
      if (window.ProStudio && window.ProStudio.onBaseCanvasReady) window.ProStudio.onBaseCanvasReady();
      setTimeout(() => { if (state.openAcc === '4' && card) { try { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {} } }, 160);
      if (state.editIdx >= 0 && window.OverlayEditor) {
        const sync4 = () => { if (state.openAcc !== '4') return; if (window.OverlayEditor.forceResize) window.OverlayEditor.forceResize(); if (state.editIdx >= 0) updateLivePreview(false); };
        requestAnimationFrame(sync4);
        setTimeout(() => { if (state.openAcc === '4' && window.OverlayEditor.forceResize) window.OverlayEditor.forceResize(); }, 280);
      }
    } else if (next === '5') {
      requestAnimationFrame(() => { renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx); ensureAllPreviews(); });
    }
  }

  const MODE_LABELS = { id: '증명', portrait: '인물', object: '사물·기계', landscape: '풍경' };
  const FRAME_LABELS = { passport: '여권', half: '반명함', id45: '4×5', id57: '5×7', small: '소형', portrait_bust: '3:4', portrait_sns: '4:5', portrait_full: '9:16', obj_square: '1:1', obj_std: '4:3', obj_detail: '4:5', land_wide: '16:9', land_cinema: '21:9', land_pano: '3:1' };

  function revokePhotoUrls(ph) {
    if (!ph) return;
    if (ph.thumbUrl && ph.thumbUrl !== ph.safeUrl) { try { URL.revokeObjectURL(ph.thumbUrl); } catch (_) {} }
    if (ph.safeUrl) { try { URL.revokeObjectURL(ph.safeUrl); } catch (_) {} }
    if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} ph.pvUrl = ''; }
    ph.snapMap = null; ph.overlays = []; ph.frameBorder = { style: 'none', color: '#ffffff', width: 6 }; ph.filterCfg = defFilter();
  }

  function syncAdjUI() {
    const sl = $('adjSlider'), valEl = $('adjVal'), chk = $('adjModeChk');
    if (chk) chk.checked = (state.adjMode === 'rot');
    if (!sl || !valEl) return;
    if (state.adjMode === 'rot') { sl.min = '-15'; sl.max = '15'; sl.step = '0.5'; sl.value = String(state.curRot); valEl.textContent = `${state.curRot.toFixed(1)}°`; }
    else { sl.min = '0.2'; sl.max = '3'; sl.step = '0.01'; sl.value = String(Math.max(0.2, Math.min(3, state.curZoom))); valEl.textContent = `${Math.round(state.curZoom * 100)}%`; }
  }

  function rgbToHex(col) {
    if (!col) return ''; const s = String(col).trim(); if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i); if (!m) return '';
    return '#' + [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0')).join('');
  }
  function getFontLabelByFam(fam) {
    const grps = (window.ProStudio && window.ProStudio.FONT_GROUPS) ? window.ProStudio.FONT_GROUPS : FONT_GROUPS;
    for (let g = 0; g < grps.length; g++) { const f = grps[g].items.find((x) => x.fam === fam); if (f) return f.name; }
    return '본고딕 (Noto Sans)';
  }

  function extractRunsFromRichEl(rootEl, fallbackStyle) {
    const fb = fallbackStyle || { fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: state.ovStyle.bold, sizeRatio: Math.max(0.025, Math.min(0.25, (state.ovStyle.fontSize || 20) / 200)) };
    const runs = [];
    const pushSeg = (text, st) => {
      if (!text) return; const clean = text.replace(/\u200B/g, ''); if (!clean) return;
      const last = runs[runs.length - 1];
      if (last && last.fontFamily === st.fontFamily && last.color === st.color && last.bold === st.bold && Math.abs(last.sizeRatio - st.sizeRatio) < 0.0005) last.text += clean;
      else runs.push({ text: clean, fontFamily: st.fontFamily, color: st.color, bold: !!st.bold, sizeRatio: st.sizeRatio });
    };
    const walk = (node, curSt, isFirst) => {
      if (!node) return; if (node.nodeType === 3) { pushSeg(node.nodeValue || '', curSt); return; }
      if (node.nodeType !== 1) return; if (node.tagName === 'BR') { pushSeg('\n', curSt); return; }
      if ((node.tagName === 'DIV' || node.tagName === 'P') && !isFirst && runs.length > 0 && !runs[runs.length - 1].text.endsWith('\n')) pushSeg('\n', curSt);
      const nextSt = Object.assign({}, curSt);
      if (node.dataset) {
        if (node.dataset.font) nextSt.fontFamily = node.dataset.font;
        if (node.dataset.color) nextSt.color = node.dataset.color;
        if (node.dataset.bold !== undefined) nextSt.bold = (node.dataset.bold === '1');
        if (node.dataset.sr) nextSt.sizeRatio = Math.max(0.025, Math.min(0.25, parseFloat(node.dataset.sr) || curSt.sizeRatio));
      }
      if (node.style) {
        if (node.style.fontFamily && !node.dataset.font) nextSt.fontFamily = node.style.fontFamily;
        if (node.style.color && !node.dataset.color) { const hx = rgbToHex(node.style.color); if (hx) nextSt.color = hx; }
        if (node.style.fontWeight && !node.dataset.bold) nextSt.bold = (node.style.fontWeight === 'bold' || parseInt(node.style.fontWeight, 10) >= 600);
      }
      for (let i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i], nextSt, i === 0);
    };
    if (rootEl) for (let i = 0; i < rootEl.childNodes.length; i++) walk(rootEl.childNodes[i], fb, i === 0);
    return runs;
  }

  function createStyledSpan(text, st, previewScale) {
    const sp = document.createElement('span');
    sp.dataset.font = st.fontFamily || state.ovStyle.fontFamily;
    sp.dataset.color = st.color || state.ovStyle.color;
    sp.dataset.bold = st.bold ? '1' : '0';
    sp.dataset.sr = String(st.sizeRatio || (state.ovStyle.fontSize / 200));
    sp.style.fontFamily = sp.dataset.font; sp.style.color = sp.dataset.color;
    sp.style.fontWeight = st.bold ? '700' : '400';
    sp.style.fontSize = (previewScale ? Math.max(13, Math.min(20, Math.round(13 + ((st.sizeRatio || 0.1) - 0.03) * 42))) : Math.max(12, Math.min(18, Math.round((st.sizeRatio || 0.1) * 135)))) + 'px'; sp.style.lineHeight = '1.34';
    sp.textContent = text; return sp;
  }

  function renderRunsToRichEl(el, runs, fallbackText, previewScale) {
    if (!el) return; el.textContent = '';
    const list = (Array.isArray(runs) && runs.length) ? runs : (fallbackText ? [{ text: fallbackText, fontFamily: state.ovStyle.fontFamily, color: state.ovStyle.color, bold: state.ovStyle.bold, sizeRatio: state.ovStyle.fontSize / 200 }] : []);
    list.forEach((r) => {
      String(r.text || '').split('\n').forEach((part, idx) => {
        if (idx > 0) el.appendChild(document.createElement('br'));
        if (part.length > 0) el.appendChild(createStyledSpan(part, r, previewScale));
      });
    });
  }

  function getActiveRichTarget() { return (state.inlineEditId && $('ovInlineEditor') && !$('ovInlineWrap').classList.contains('hidden')) ? $('ovInlineEditor') : $('ovRichEditor'); }

  function applyStyleToRichSelection(el, patch, previewScale) {
    if (!el) return false; const sel = window.getSelection(); if (!sel || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0); if (!el.contains(range.commonAncestorContainer)) return false;
    const st = { fontFamily: patch.fontFamily !== undefined ? patch.fontFamily : state.ovStyle.fontFamily, color: patch.color !== undefined ? patch.color : state.ovStyle.color, bold: patch.bold !== undefined ? !!patch.bold : state.ovStyle.bold, sizeRatio: patch.fontSize !== undefined ? (patch.fontSize / 200) : (state.ovStyle.fontSize / 200) };
    if (!range.collapsed) {
      const selectedText = range.toString(); if (!selectedText) return false; range.deleteContents();
      const frag = document.createDocumentFragment(); let lastNode = null;
      selectedText.split('\n').forEach((pt, idx) => { if (idx > 0) { const br = document.createElement('br'); frag.appendChild(br); lastNode = br; } if (pt.length > 0) { const sp = createStyledSpan(pt, st, previewScale); frag.appendChild(sp); lastNode = sp; } });
      range.insertNode(frag); if (lastNode) { const nr = document.createRange(); nr.setStartAfter(lastNode); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); }
      return true;
    }
    const sp = createStyledSpan('\u200B', st, previewScale); range.insertNode(sp);
    const nr = document.createRange(); nr.setStart(sp.firstChild, 1); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); return true;
  }

  function renderFontModal() {
    const body = $('fontModalBody'); if (!body) return; body.textContent = '';
    ((window.ProStudio && window.ProStudio.FONT_GROUPS) ? window.ProStudio.FONT_GROUPS : FONT_GROUPS).forEach((grp) => {
      const h = document.createElement('div'); h.className = 'font-group-lbl'; h.textContent = grp.label;
      const grid = document.createElement('div'); grid.className = 'font-grid';
      grp.items.forEach((f) => {
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'font-opt-btn' + (state.ovStyle.fontFamily === f.fam ? ' active' : ''); btn.dataset.fam = f.fam;
        const sm = document.createElement('span'); sm.className = 'font-sample'; sm.style.fontFamily = f.fam; sm.textContent = f.sample;
        const nm = document.createElement('span'); nm.className = 'font-name-sub'; nm.textContent = f.name;
        btn.append(sm, nm); grid.appendChild(btn);
      });
      body.append(h, grid);
    });
  }
    function captureRichRange(ed) {
    if (!ed) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      savedRichRange = sel.getRangeAt(0).cloneRange();
    }
  }
  function expandRangeToCurrentLine(ed) {
    if (!ed) return false;
    const sel = window.getSelection();
    if (!sel) return false;
    if (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer)) {
      try { sel.removeAllRanges(); sel.addRange(savedRichRange.cloneRange()); } catch (_) {}
    }
    if (sel.rangeCount === 0 || !ed.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const rAll = document.createRange(); rAll.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(rAll);
      savedRichRange = rAll.cloneRange(); return true;
    }
    const nodes = Array.from(ed.childNodes);
    if (!nodes.length) return false;
    let cur = sel.getRangeAt(0).startContainer;
    while (cur && cur.parentNode !== ed) cur = cur.parentNode;
    let idx = nodes.indexOf(cur);
    if (idx < 0) idx = Math.max(0, Math.min(nodes.length - 1, sel.getRangeAt(0).startOffset));
    let s = idx, e = idx;
    while (s > 0 && !(nodes[s - 1].nodeType === 1 && nodes[s - 1].tagName === 'BR')) s--;
    while (e < nodes.length - 1 && !(nodes[e + 1].nodeType === 1 && nodes[e + 1].tagName === 'BR')) e++;
    const nr = document.createRange();
    nr.setStartBefore(nodes[s]); nr.setEndAfter(nodes[e]);
    sel.removeAllRanges(); sel.addRange(nr);
    savedRichRange = nr.cloneRange();
    return true;
  }
  function adjustInlineSelectionSize(mult) {
    const ed = $('ovInlineEditor'); if (!ed || !state.inlineEditId) return false;
    if (state.inlineScope === 'line') expandRangeToCurrentLine(ed);
    else if (savedRichRange && ed.contains(savedRichRange.commonAncestorContainer)) {
      const s = window.getSelection(); if (s) { s.removeAllRanges(); s.addRange(savedRichRange.cloneRange()); }
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.getRangeAt(0).collapsed || !ed.contains(sel.getRangeAt(0).commonAncestorContainer)) return false;
    const baseSz = Math.max(5, Math.min(50, Math.round(state.ovStyle.fontSize * mult)));
    state.ovStyle.fontSize = baseSz;
    if ($('ovFontSizeSlider')) $('ovFontSizeSlider').value = String(baseSz);
    if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = String(baseSz);
    applyStyleToRichSelection(ed, { fontSize: baseSz }, 240);
    captureRichRange(ed);
    commitInlineEditToItem();
    return true;
  }

  /* 1-1) 상단 말씀 데이터 로드 + 안개 페이드/랜덤 전환 타이머 */
  let logosTimer = null, logosList = [], logosIdx = 0;
  function renderVerseDom(item) {
    const el = $('mainVerseText'); if (!el || !item) return;
    el.textContent = '';
    el.appendChild(document.createTextNode(item.text + (item.ref ? ' ' : '')));
    const refClean = String(item.ref || '').trim().replace(/^\(+|\)+$/g, '');
    if (refClean) {
      const sp = document.createElement('span'); sp.className = 'verse-ref'; sp.textContent = '(' + refClean + ')';
      el.appendChild(sp);
    }
  }
  async function initLogosDisplay() {
    clearInterval(logosTimer);
    let cfg = null;
    try { const r = await fetch('./data/logos_data.json', { cache: 'no-cache' }); if (r.ok) cfg = await r.json(); } catch (_) {}
    try { const c = JSON.parse(localStorage.getItem('picbox_logos_cache') || 'null'); if (c && Array.isArray(c.items) && c.items.length) cfg = c; } catch (_) {}
    if (!cfg || !Array.isArray(cfg.items) || !cfg.items.length) return;
    logosList = cfg.items.filter((x) => x && x.text && String(x.text).trim());
    if (!logosList.length) return;
    logosIdx = 0; renderVerseDom(logosList[0]);
    const ms = Math.max(1, Math.min(1440, Number(cfg.intervalMin) || 5)) * 60000;
    /* PICBOX_VERSE_5FX_V210 */
    const FX_LIST = ['mist', 'cross', 'mosaic', 'sweep', 'flip'];
    let lastFx = '';
    if (logosList.length > 1) {
      logosTimer = setInterval(() => {
        const el = $('mainVerseText'), box = el ? el.parentElement : null, spark = $('verseCrossSpark');
        if (!el || logosList.length < 2) return;
        const pool = FX_LIST.filter((x) => x !== lastFx);
        const fx = pool[Math.floor(Math.random() * pool.length)] || 'mist'; lastFx = fx;
        const pickNext = () => { let n = logosIdx; while (n === logosIdx) n = Math.floor(Math.random() * logosList.length); logosIdx = n; renderVerseDom(logosList[logosIdx]); };
        const cleanAll = () => { el.classList.remove('mist-out','mist-in','cross-out','cross-in','mosaic-out','mosaic-in','sweep-out','sweep-in','flip-out','flip-in'); if (box) box.classList.remove('mosaic-fx','active'); if (spark) spark.classList.remove('flash'); };
        cleanAll();
        if (fx === 'cross') {
          el.classList.add('cross-out');
          setTimeout(() => {
            if (spark) { spark.classList.remove('flash'); void spark.offsetWidth; spark.classList.add('flash'); }
            setTimeout(() => { pickNext(); el.classList.remove('cross-out'); el.classList.add('cross-in'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('cross-in'))); }, 340);
          }, 820);
        } else if (fx === 'mosaic') {
          if (box) { box.classList.add('mosaic-fx'); requestAnimationFrame(() => box.classList.add('active')); }
          el.classList.add('mosaic-out');
          setTimeout(() => { pickNext(); el.classList.remove('mosaic-out'); el.classList.add('mosaic-in'); requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.remove('mosaic-in'); if (box) box.classList.remove('active'); setTimeout(() => { if (box) box.classList.remove('mosaic-fx'); }, 650); })); }, 760);
        } else {
          const outC = fx + '-out', inC = fx + '-in'; el.classList.add(outC);
          setTimeout(() => { pickNext(); el.classList.remove(outC); el.classList.add(inC); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove(inC))); }, fx === 'mist' ? 1280 : 800);
        }
      }, ms);
    }
  }

  function openFontModal() {
    if (!isUnlocked()) return; const ed = getActiveRichTarget(), sel = window.getSelection();
    savedRichRange = (ed && sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) ? sel.getRangeAt(0).cloneRange() : null;
    renderFontModal(); const m = $('fontModal'); if (m) { m.classList.remove('hidden'); m.setAttribute('aria-hidden', 'false'); }
  }
  function closeFontModal() { const m = $('fontModal'); if (m) { m.classList.add('hidden'); m.setAttribute('aria-hidden', 'true'); } }

  function positionInlineBox(box) {
    const wrap = $('ovInlineWrap'); if (!wrap || !box) return;
    const w = Math.max(84, Math.min(box.stageW - 18, box.w + 16)), h = Math.max(40, Math.min(box.stageH - 42, box.h + 14));
    wrap.style.left = Math.max(8, Math.min(box.stageW - w - 8, box.cx - w * 0.5)) + 'px';
    wrap.style.top = Math.max(28, Math.min(box.stageH - h - 10, box.cy - h * 0.5)) + 'px';
    wrap.style.width = w + 'px'; wrap.style.height = h + 'px';
  }
  function openInlineEdit(item, box) {
    if (!isUnlocked() || !item || !box || !window.OverlayEditor) return; state.inlineEditId = item.id; window.OverlayEditor.setEditingId(item.id);
    const wrap = $('ovInlineWrap'), ed = $('ovInlineEditor'); if (!wrap || !ed) return; positionInlineBox(box);
    const refMin = Math.min(box.imgRect.w, box.imgRect.h);
    if (item.kind === 'text') renderRunsToRichEl(ed, item.runs, item.text || '', refMin); else renderRunsToRichEl(ed, item.innerRuns, item.innerText || '', refMin);
    wrap.classList.remove('hidden');
    setTimeout(() => { ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = window.getSelection(); if (s) { s.removeAllRanges(); s.addRange(r); } }, 30);
  }
  function commitInlineEditToItem() {
    if (!state.inlineEditId || !window.OverlayEditor) return; const ed = $('ovInlineEditor'), it = window.OverlayEditor.getSelected(); if (!ed || !it || it.id !== state.inlineEditId) return;
    const runs = extractRunsFromRichEl(ed, { fontFamily: it.kind === 'text' ? (it.fontFamily || state.ovStyle.fontFamily) : (it.textFontFamily || state.ovStyle.fontFamily), color: it.kind === 'text' ? (it.color || '#ffffff') : (it.textColor || '#ffffff'), bold: it.kind === 'text' ? !!it.bold : (it.textBold !== undefined ? !!it.textBold : true), sizeRatio: it.kind === 'text' ? (it.fontRatio || 0.10) : (it.textSizeRatio || 0.08) });
    if (it.kind === 'text') window.OverlayEditor.updateItem(it.id, { runs }, false); else window.OverlayEditor.updateItem(it.id, { innerRuns: runs }, false);
  }
  function closeInlineEdit(commit) { if (commit) commitInlineEditToItem(); state.inlineEditId = null; if (window.OverlayEditor) window.OverlayEditor.setEditingId(null); if ($('ovInlineWrap')) $('ovInlineWrap').classList.add('hidden'); }

  function setOvTab(tab) {
    state.ovStyle.tab = (tab === 'text' || tab === 'border' || tab === 'filter') ? tab : 'shape';
    const bar = $('ovTabBar');
    if (bar) bar.querySelectorAll('.ov-tab').forEach((b) => { const act = b.dataset.ovtab === state.ovStyle.tab; b.classList.toggle('active', act); b.setAttribute('aria-selected', act ? 'true' : 'false'); });
    if ($('ovPanelShape')) $('ovPanelShape').classList.toggle('hidden', state.ovStyle.tab !== 'shape');
    if ($('ovPanelText')) $('ovPanelText').classList.toggle('hidden', state.ovStyle.tab !== 'text');
    if ($('ovPanelBorder')) $('ovPanelBorder').classList.toggle('hidden', state.ovStyle.tab !== 'border');
    if ($('ovPanelFilter')) $('ovPanelFilter').classList.toggle('hidden', state.ovStyle.tab !== 'filter');
    if ($('ovCommonBar')) $('ovCommonBar').classList.toggle('hidden', state.ovStyle.tab === 'filter');
    if ($('ovShapeCtrlRow')) $('ovShapeCtrlRow').classList.toggle('hidden', state.ovStyle.tab !== 'shape');
    if ($('ovOpWrap')) $('ovOpWrap').classList.toggle('hidden', state.ovStyle.tab === 'border' || state.ovStyle.tab === 'filter');
    syncMaskRowVisibility();
    if ($('ovFlowWrap')) $('ovFlowWrap').dataset.activeTab = state.ovStyle.tab;
    if ($('ovCommonStepLbl')) {
      const map = { shape: '색상 · 채움 · 굵기 · 투명도 · 가리기', text: '문자 색상 · 투명도', border: '테두리 색상 선택', filter: '' };
      $('ovCommonStepLbl').textContent = map[state.ovStyle.tab] || '스타일 설정';
    }
  }

  function setFltSub(sub) {
    state.ovStyle.fltSub = (sub === 'tex' || sub === 'decor') ? sub : 'tone';
    const bar = $('fltSubBar');
    if (bar) bar.querySelectorAll('.flt-sub-btn').forEach((b) => b.classList.toggle('active', b.dataset.fltsub === state.ovStyle.fltSub));
    if ($('fltPaneTone')) $('fltPaneTone').classList.toggle('hidden', state.ovStyle.fltSub !== 'tone');
    if ($('fltPaneTex')) $('fltPaneTex').classList.toggle('hidden', state.ovStyle.fltSub !== 'tex');
    if ($('fltPaneDecor')) $('fltPaneDecor').classList.toggle('hidden', state.ovStyle.fltSub !== 'decor');
  }

  function syncOvColorUI(hex) {
    const col = String(hex || '#ef4444').toLowerCase(); state.ovStyle.color = col;
    if ($('ovColorPicker') && /^#[0-9a-f]{6}$/.test(col)) $('ovColorPicker').value = col;
    if ($('ovPickerWrap')) $('ovPickerWrap').style.borderColor = col;
    const pal = $('ovColorPalette'); if (pal) pal.querySelectorAll('.ov-swatch').forEach((b) => b.classList.toggle('active', (b.dataset.color || '').toLowerCase() === col));
  }
  function syncOvBoldBtnUI(bold) { const btn = $('ovTextBold'); if (btn) { btn.textContent = bold ? '굵게' : '가늘게'; btn.classList.toggle('on', !!bold); } }
  function syncOvBgBtnUI(bgStyle) { const btn = $('ovTextBg'); if (btn) { btn.textContent = bgStyle === 'pill' ? '배경띠' : (bgStyle === 'none' ? '기본' : '글테두리'); btn.classList.toggle('on', bgStyle !== 'none'); } }

  function syncBorderUI(b) {
    const cur = b || { style: 'none', color: '#ffffff', width: 6 };
    state.ovStyle.borderStyle = cur.style || 'none'; state.ovStyle.borderWidth = cur.width || 6;
    const isRound = state.ovStyle.borderStyle === 'round';
    const bg = $('ovBorderGrid'); if (bg) bg.querySelectorAll('.ov-border-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.border === state.ovStyle.borderStyle));
    if ($('ovBorderSliderLbl')) $('ovBorderSliderLbl').textContent = isRound ? '라운드' : '두께';
    const sl = $('ovBorderWidthSlider');
    if (sl) { sl.min = isRound ? '4' : '2'; sl.max = isRound ? '50' : '24'; sl.value = String(Math.max(Number(sl.min), Math.min(Number(sl.max), state.ovStyle.borderWidth))); }
    if ($('ovBorderWidthVal')) $('ovBorderWidthVal').textContent = isRound ? `${state.ovStyle.borderWidth}%` : `${state.ovStyle.borderWidth}px`;
  }

  function syncFilterUI(flt) {
    const f = Object.assign(defFilter(), flt || {});
    if ($('fltToneGrid')) $('fltToneGrid').querySelectorAll('.flt-btn').forEach((b) => b.classList.toggle('active', b.dataset.tone === f.tone));
    if ($('fltBwDirRow')) { $('fltBwDirRow').classList.toggle('hidden', f.tone !== 'bw'); $('fltBwDirRow').querySelectorAll('.flt-mini').forEach((b) => b.classList.toggle('active', b.dataset.bwdir === f.bwDir)); }
    if ($('fltToneAmt')) $('fltToneAmt').value = String(f.toneAmt); if ($('fltToneAmtVal')) $('fltToneAmtVal').textContent = f.toneAmt + '%';
    if ($('fltGrain')) $('fltGrain').value = String(f.grain); if ($('fltGrainVal')) $('fltGrainVal').textContent = f.grain + '%';
    if ($('fltBlur')) $('fltBlur').value = String(f.blur); if ($('fltBlurVal')) $('fltBlurVal').textContent = f.blur + '%';
    if ($('fltVignette')) $('fltVignette').value = String(f.vignette); if ($('fltVignetteVal')) $('fltVignetteVal').textContent = f.vignette + '%';
    if ($('fltDecorGrid')) $('fltDecorGrid').querySelectorAll('.flt-btn').forEach((b) => b.classList.toggle('active', b.dataset.decor === f.decor));
    if ($('fltCurlRow')) { $('fltCurlRow').classList.toggle('hidden', f.decor !== 'pageCurl'); $('fltCurlRow').querySelectorAll('.flt-mini').forEach((b) => b.classList.toggle('active', b.dataset.curl === f.curlCorner)); }
    if ($('fltDecorAmt')) $('fltDecorAmt').value = String(f.decorAmt); if ($('fltDecorAmtVal')) $('fltDecorAmtVal').textContent = f.decorAmt + '%';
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
    const ph = getEditPhoto();
    const list = (ph && Array.isArray(ph.overlays)) ? ph.overlays : [];
    const hasBorder = ph && (window.ProEffects ? window.ProEffects.hasBorderActive(ph.frameBorder) : (ph.frameBorder && ph.frameBorder.style && ph.frameBorder.style !== 'none'));
    const hasFlt = ph && computeEdited04(ph);
    const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
    const hasAny = list.length > 0 || hasBorder || hasFlt;
    if ($('btnOvCompare')) { $('btnOvCompare').disabled = !ph || !hasAny; $('btnOvCompare').classList.toggle('on', !!(window.OverlayEditor && window.OverlayEditor.getCompareOrig && window.OverlayEditor.getCompareOrig())); }
    if ($('btnOvUndo')) $('btnOvUndo').disabled = !(window.OverlayEditor && window.OverlayEditor.canUndo());
    if ($('btnOvRedo')) $('btnOvRedo').disabled = !(window.OverlayEditor && window.OverlayEditor.canRedo && window.OverlayEditor.canRedo());
    if ($('btnOvDel')) $('btnOvDel').disabled = !sel;
    if ($('btnOvClear')) $('btnOvClear').disabled = !hasAny;
    if ($('btnOvAddText')) $('btnOvAddText').textContent = '+ 추가'; syncMaskRowVisibility();
  }

  function syncOverlayControlsFromItem(sel) {
    syncOverlayButtons(); if (!sel) return; syncingOvUI = true;
    syncOvColorUI(sel.color || '#ef4444');
    state.ovStyle.opacity = sel.opacity != null ? sel.opacity : 100;
    if ($('ovOpacitySlider')) $('ovOpacitySlider').value = String(state.ovStyle.opacity);
    if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${state.ovStyle.opacity}%`;
    if (sel.kind === 'shape') {
      if (window.ProStudio) { if (window.ProStudio.getTool() !== 'sticker') window.ProStudio.setTool('sticker'); } else setOvTab('shape');
      state.ovStyle.fill = !!sel.fill; state.ovStyle.strokeWidth = sel.strokeWidth || 3;
      if ($('ovShapeFill')) $('ovShapeFill').checked = state.ovStyle.fill;
      if ($('ovStrokeSlider')) $('ovStrokeSlider').value = String(state.ovStyle.strokeWidth);
      if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${state.ovStyle.strokeWidth}px`;
      const sg = $('ovShapeGrid'); if (sg) sg.querySelectorAll('.ov-shape-btn').forEach((b) => b.classList.toggle('active', b.dataset.shape === sel.shape));
    } else if (sel.kind === 'text') {
      if (window.ProStudio) { if (window.ProStudio.getTool() !== 'text') window.ProStudio.setTool('text'); } else setOvTab('text');
      state.ovStyle.fontFamily = sel.fontFamily || "'Noto Sans KR', sans-serif";
      state.ovStyle.fontSize = Math.max(5, Math.min(50, Math.round((sel.fontRatio || 0.1) * 200)));
      state.ovStyle.bold = !!sel.bold; state.ovStyle.bgStyle = sel.bgStyle || 'stroke';
      if ($('ovFontCurLabel')) $('ovFontCurLabel').textContent = getFontLabelByFam(state.ovStyle.fontFamily);
      if ($('ovFontSizeSlider')) $('ovFontSizeSlider').value = String(state.ovStyle.fontSize);
      if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = String(state.ovStyle.fontSize);
      syncOvBoldBtnUI(state.ovStyle.bold); syncOvBgBtnUI(state.ovStyle.bgStyle);
      /* v1.9.0: 기존 문자 선택 시 하단 입력창 리셋 상태 유지 (편집은 메인창 T) */
    }
    syncingOvUI = false;
  }

  function computeRawPresetDims(p, dpi, photo, swapped) {
    let w = p.w || 800, h = p.h || 800;
    if (p.isId) { const sc = (dpi || 300) / 300; w = clampDim(p.w * sc); h = clampDim(p.h * sc); }
    else if (p.id === 'daily') { const rw = photo ? photo.width : 1080, rh = photo ? photo.height : 1440; if (rw >= rh) { w = 1080; h = clampDim((1080 * rh) / rw); } else { h = 1080; w = clampDim((1080 * rw) / rh); } }
    else if (p.id === 'custom') { w = clampDim(parseInt($('customW') ? $('customW').value : '800', 10) || 800); h = clampDim(parseInt($('customH') ? $('customH').value : '800', 10) || 800); }
    if (swapped) [w, h] = [h, w]; return { w, h };
  }
  function getTargetDims(photo, optsOverride) {
    const p = getPreset(), dpi = optsOverride ? optsOverride.dpi : state.dpi, freeEl = $('customFree'), free = !!(freeEl && freeEl.checked);
    let w, h;
    if (p.id === 'custom' || state.userDimsDirty) { w = clampDim(parseInt($('customW') ? $('customW').value : '800', 10) || p.w || 800); h = clampDim(parseInt($('customH') ? $('customH').value : '800', 10) || p.h || 800); }
    else { const d = computeRawPresetDims(p, dpi, photo, state.swapped); w = d.w; h = d.h; }
    const usePhysicalMm = p.isId && !state.userDimsDirty && !free && p.mmW > 0 && p.mmH > 0;
    return { w, h, aspect: free ? NaN : (w / h), mmW: usePhysicalMm ? (state.swapped ? p.mmH : p.mmW) : 0, mmH: usePhysicalMm ? (state.swapped ? p.mmW : p.mmH) : 0, p };
  }

  /* 03 미작업 + 04만 작업 시 원본 비율 안전 해상도 계산 */
  function getOriginalSafeDims(ph) {
    let w = Math.max(50, Math.round((ph && ph.width) || 800));
    let h = Math.max(50, Math.round((ph && ph.height) || 800));
    const lim = getLimits();
    if (w > lim.MAX_OUT_DIM || h > lim.MAX_OUT_DIM) {
      const sc = lim.MAX_OUT_DIM / Math.max(w, h);
      w = Math.max(50, Math.round(w * sc)); h = Math.max(50, Math.round(h * sc));
    }
    if (w * h > lim.MAX_OUT_PIXELS) {
      const sc = Math.sqrt(lim.MAX_OUT_PIXELS / (w * h));
      w = Math.max(50, Math.round(w * sc)); h = Math.max(50, Math.round(h * sc));
    }
    return { w, h };
  }

  function getEffectiveDims(ph, optsOverride) {
    const base = getTargetDims(ph, optsOverride);
    if (ph && !ph.edited03) {
      const orig = getOriginalSafeDims(ph);
      return Object.assign({}, base, { w: orig.w, h: orig.h, mmW: 0, mmH: 0, isOrigRatio: true });
    }
    return Object.assign({}, base, { isOrigRatio: false });
  }

  async function renderOriginalCanvas(ph, targetW, targetH, fillWhite) {
    const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = ph.safeUrl; });
    const out = document.createElement('canvas'); out.width = targetW; out.height = targetH;
    const ctx = out.getContext('2d');
    if (fillWhite) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, targetW, targetH); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return out;
  }

  function syncCropFrameMeta() {
    if (!window.CropSnapEngine || !window.CropSnapEngine.setFrameMeta) return;
    const ph = getEditPhoto(), opts = ph ? getPhotoOpts(ph) : snapshotOpts(), dims = getTargetDims(ph, opts);
    window.CropSnapEngine.setFrameMeta({ title: ($('customFree') && $('customFree').checked) ? `${dims.p.name}(자유)` : dims.p.name, mmW: dims.mmW, mmH: dims.mmH, targetW: dims.w, targetH: dims.h, dpi: opts.dpi });
  }

  function enforceMobileLimits(silent) {
    const p = getPreset(), ph = getEditPhoto() || (state.activeIdx >= 0 ? state.photos[state.activeIdx] : null), dpiGrp = $('dpiGroup');
    if (dpiGrp) {
      let bestAllowed = 300, curBlocked = false;
      dpiGrp.querySelectorAll('.dd-opt-item').forEach((btn) => {
        const dVal = Number(btn.dataset.dpi), testDims = computeRawPresetDims(p, dVal, ph, state.swapped), over = isDimOverLimit(testDims.w, testDims.h);
        btn.disabled = over; if (!over && dVal <= state.dpi) bestAllowed = dVal; if (over && dVal === state.dpi) curBlocked = true;
      });
      if (curBlocked) {
        state.dpi = bestAllowed;
        dpiGrp.querySelectorAll('.dd-opt-item').forEach((b) => b.classList.toggle('active', Number(b.dataset.dpi) === state.dpi));
        if (!state.userDimsDirty) syncInputsFromPreset(false);
        if (!silent) toast(`모바일 80% 한도 초과로 화질 ${state.dpi}dpi로 자동 조정`);
      }
    }
    const dims = getTargetDims(ph, snapshotOpts()), dimBlocked = isDimOverLimit(dims.w, dims.h); state.dimBlocked = dimBlocked;
    if ($('customW')) $('customW').classList.toggle('over-limit', dimBlocked); if ($('customH')) $('customH').classList.toggle('over-limit', dimBlocked);
    const calc = window.ImageConverter && window.ImageConverter.calcMobileLimits ? window.ImageConverter.calcMobileLimits(dims, snapshotOpts(), state.photos) : { dimExceeded: dimBlocked, gifAnimAllowed: true, gifAnimMax: 10, maxPhotos: 30 };
    const gifGrp = $('gifModeGroup');
    if (gifGrp) {
      gifGrp.querySelectorAll('[data-gif="anim500"], [data-gif="anim1000"]').forEach((b) => { b.disabled = !calc.gifAnimAllowed; });
      if (!calc.gifAnimAllowed && state.gifMode !== 'single') { state.gifMode = 'single'; gifGrp.querySelectorAll('.seg').forEach((b) => b.classList.toggle('active', b.dataset.gif === 'single')); if (!silent && state.fmt === 'gif') toast('모바일 한도 초과로 GIF 움짤 차단 (개별변환 전환)'); }
    }
    const prevOver = state.overCount; state.maxPhotos = calc.maxPhotos; state.overCount = state.photos.length > state.maxPhotos;
    if (state.overCount && !prevOver && !silent) toast(`모바일 한도(${state.maxPhotos}장) 초과 · ${state.photos.length - state.maxPhotos}장 삭제를 권장합니다`);
    syncQuickSaveBtn();
    if ($('btnDelPhoto')) { $('btnDelPhoto').disabled = state.activeIdx < 0; $('btnDelPhoto').classList.toggle('suggest-del', state.overCount); }
    if (state.dimBlocked && $('statusText')) $('statusText').textContent = '초고해상도 차단 (4096px/8.3MP)';
    else if (state.overCount && $('statusText')) $('statusText').textContent = `한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 필요`;
    updateDropdownLabels(); updateApplyUI(); syncCropFrameMeta();
  }

  function updateCardSummaries() {
    const p = getPreset(), editPh = getEditPhoto(), dims = getTargetDims(editPh, editPh ? getPhotoOpts(editPh) : snapshotOpts());
    const ratioTag = ($('customFree') && $('customFree').checked) ? '-자유' : '';
    const extraFmt = state.fmt === 'pdf' ? `(${state.pdfMode})` : (state.fmt === 'gif' ? `(${state.gifMode === 'single' ? '개별' : '움짤'})` : '');
    if ($('sumCard1')) {
      const s1 = $('sumCard1');
      if (state.dimBlocked) { s1.textContent = `차단: ${dims.w}×${dims.h}px (모바일 80% 상한 4096px / 8.3MP 초과)`; s1.classList.add('warn'); }
      else { s1.textContent = `${MODE_LABELS[state.mode] || '증명'}-${p.name}(${dims.w}×${dims.h}${ratioTag})-${state.fmt}${extraFmt}-${state.dpi}dpi-${formatKbLabel(state.maxKb)}`; s1.classList.remove('warn'); }
    }
    if ($('sumCard2')) {
      const s2 = $('sumCard2'), chkCnt = getCheckedIndices().length, appCnt = getAppliedIndices().length, wkCnt = getWorkedIndices().length;
      if (state.overCount) { s2.textContent = `모바일 한도 초과(${state.photos.length}/${state.maxPhotos}장) · ${state.photos.length - state.maxPhotos}장 삭제 권장`; s2.classList.add('warn'); }
      else if (!state.photos.length) { s2.textContent = `사진 없음 (현재 설정 최대 ${state.maxPhotos}장 불러오기 가능)`; s2.classList.remove('warn'); }
      else { s2.textContent = `총 ${state.photos.length}장 · 체크 ${chkCnt}장 · 적용 ${appCnt}장 · 작업완료 ${wkCnt}장`; s2.classList.remove('warn'); }
    }
    if ($('sumCard3')) {
      if (!editPh) { $('sumCard3').textContent = '02번에서 사진 선택 후 [선택적용]을 눌러주세요'; }
      else {
        const snapTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSnap()) ? '자석OFF' : '자석ON', smartTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSmartLines()) ? '기본선' : '지능선ON', gmTxt = (window.CropSnapEngine && window.CropSnapEngine.getGuideMode() === 'grid') ? '3분할' : '얼굴선';
        $('sumCard3').textContent = `#${state.editIdx + 1}번 ${editPh.edited03 ? '[조정됨]' : '[대기]'} · ${FRAME_LABELS[p.id] || p.name}(${dims.w}×${dims.h}) · 확대 ${Math.round(state.curZoom * 100)}% · 회전 ${state.curRot.toFixed(1)}° · ${snapTxt} · ${smartTxt} · ${gmTxt}`;
      }
    }
    if ($('sumCard4')) {
      if (!editPh) { $('sumCard4').textContent = '02번에서 사진 선택 후 [선택적용]을 눌러주세요'; }
      else {
        const ovs = Array.isArray(editPh.overlays) ? editPh.overlays : [];
        const fltTxt = window.ProFilters ? window.ProFilters.summarize(editPh.filterCfg) : (window.FilterEngine ? window.FilterEngine.summarize(editPh.filterCfg) : '원본');
        const fxTxt = window.ProEffects ? window.ProEffects.summarize(editPh.filterCfg, editPh.frameBorder) : '없음';
        $('sumCard4').textContent = `#${state.editIdx + 1}번 · 필터/보정(${fltTxt}) · 효과/테두리(${fxTxt}) · 개체 ${ovs.length}개`;
      }
    }
    if ($('sumCard5')) {
      const workedIds = getWorkedIndices(), selCnt = getSelectedIndices().length;
      const mDim = $('metaDim') ? $('metaDim').textContent : '-', mSize = $('metaSize') ? $('metaSize').textContent : '-', mName = $('metaName') ? $('metaName').textContent : '-';
      if (!workedIds.length) {
        $('sumCard5').textContent = '03 사진 맞추기 또는 04 사진꾸미기에서 작업한 사진만 저장됩니다';
      } else if (workedIds.length > 1) {
        const totTxt = $('metaTotal') ? $('metaTotal').textContent : '-';
        $('sumCard5').textContent = `작업완료 ${workedIds.length}장 중 ${selCnt}장 선택 · 합계 ${totTxt} · 보기(#${state.pvViewIdx >= 0 ? state.pvViewIdx + 1 : workedIds[0] + 1}번: ${mDim.replace(/\s+/g, '')})`;
      } else {
        $('sumCard5').textContent = (mName !== '-') ? `#${workedIds[0] + 1}번(${getWorkBadgeText(state.photos[workedIds[0]])}) · ${mDim.replace(/\s+/g, '')} · ${mSize} · ${mName}` : '미리보기 계산 중';
      }
    }
  }

  function updateDropdownLabels() {
    const p = getPreset(); if ($('presetCurName')) $('presetCurName').textContent = p.name; if ($('presetCurSub')) $('presetCurSub').textContent = p.cm;
    if ($('valFmt')) $('valFmt').textContent = state.fmt; if ($('valDpi')) $('valDpi').textContent = String(state.dpi); if ($('valKb')) $('valKb').textContent = formatKbLabel(state.maxKb);
    updateCardSummaries();
  }
  function getModeFrameSpecs() {
    if ($('customFree') && $('customFree').checked) return []; const cur = getPreset(); if (cur.id === 'daily' || cur.id === 'custom' || state.userDimsDirty) return [];
    return getPresets().filter((p) => p.mode === state.mode && p.w > 0 && p.h > 0).map((p) => ({ id: p.id, label: FRAME_LABELS[p.id] || p.name, w: state.swapped ? p.h : p.w, h: state.swapped ? p.w : p.h, mmW: state.swapped ? p.mmH : p.mmW, mmH: state.swapped ? p.mmW : p.mmH, isId: !!p.isId }));
  }
  function renderCropFrameBar() {
    const bar = $('cropFrameBar'); if (!bar) return; bar.textContent = '';
    const specs = getPresets().filter((p) => p.mode === state.mode && p.w > 0 && p.h > 0);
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
    const ph = getEditPhoto(), dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true, true);
    syncCropFrameMeta(); updateFramesToggleBtn();
    if (ph) { markEdited03(ph); clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 90); toast(`${target.name} (${dims.w}×${dims.h}) 집중 확대`); }
  }

  function syncInputsFromPreset(forceResetDirty) {
    const dims = computeRawPresetDims(getPreset(), state.dpi, getEditPhoto() || state.photos[state.activeIdx], state.swapped);
    if (forceResetDirty) state.userDimsDirty = false; syncingCustom = true; if ($('customW')) $('customW').value = String(dims.w); if ($('customH')) $('customH').value = String(dims.h); syncingCustom = false; customLockRatio = dims.w / dims.h;
  }
  function getActiveBaseRatio() {
    const p = getPreset(), ph = getEditPhoto() || state.photos[state.activeIdx]; if (p.id === 'custom') return (ph && ph.width > 0 && ph.height > 0) ? (state.swapped ? ph.height / ph.width : ph.width / ph.height) : (customLockRatio > 0 ? customLockRatio : 1);
    const base = computeRawPresetDims(p, 300, ph, state.swapped); return base.w / base.h;
  }
  function syncCustomFromRatio(anchor) {
    const cw = $('customW'), ch = $('customH'); if (syncingCustom || !cw || !ch || ($('customFree') && $('customFree').checked)) return;
    const ratio = getActiveBaseRatio(); customLockRatio = ratio; const wVal = parseFloat(cw.value), hVal = parseFloat(ch.value); syncingCustom = true;
    if (anchor === 'h' && hVal > 0) cw.value = String(clampDim(hVal * ratio)); else if (wVal > 0) ch.value = String(clampDim(wVal / ratio)); syncingCustom = false;
  }
  function onCustomDimInput(changed) {
    if (!isUnlocked() || syncingCustom) return; const cw = $('customW'), ch = $('customH'); if (!cw || !ch) return;
    const el = changed === 'w' ? cw : ch, clean = el.value.replace(/[^\d]/g, '').slice(0, 4); if (el.value !== clean) el.value = clean; state.userDimsDirty = true;
    const free = !!($('customFree') && $('customFree').checked), wVal = parseFloat(cw.value), hVal = parseFloat(ch.value);
    if (!free) { const ratio = getActiveBaseRatio(); customLockRatio = ratio; syncingCustom = true; if (changed === 'w' && wVal > 0) ch.value = String(clampDim(wVal / ratio)); else if (changed === 'h' && hVal > 0) cw.value = String(clampDim(hVal * ratio)); syncingCustom = false; }
    else if (wVal > 0 && hVal > 0) customLockRatio = wVal / hVal;
    enforceMobileLimits(true); renderSlots(); syncCropAspect();
  }
  function onCustomDimBlur(changed) {
    if (!isUnlocked()) return; const el = changed === 'w' ? $('customW') : $('customH'); if (!el) return;
    const cur = parseInt(el.value, 10); el.value = String(clampDim(isNaN(cur) ? 800 : cur));
    if (!($('customFree') && $('customFree').checked)) syncCustomFromRatio(changed);
    enforceMobileLimits(false); if (state.dimBlocked) toast('모바일 80% 안전선 초과 (최대 4096px / 8.3MP)'); renderSlots(); syncCropAspect();
  }

  function updateApplyUI() {
    const total = state.photos.length, checkedIds = getCheckedIndices(), btnOne = $('btnApplyOne'), btnAll = $('btnApplyAll');
    if (btnOne && btnAll) {
      btnOne.disabled = checkedIds.length === 0 || state.dimBlocked;
      btnAll.disabled = total === 0 || state.dimBlocked || state.overCount;
      btnOne.textContent = checkedIds.length > 0 ? `선택적용(${checkedIds.length}장)` : '선택적용';
      btnAll.textContent = total > 0 ? `일괄적용(${total}장)` : '일괄적용';
      if (state.dimBlocked || total === 0) { btnOne.classList.remove('pending'); btnAll.classList.remove('pending'); }
      else {
        const pd = snapshotOpts();
        btnOne.classList.toggle('pending', checkedIds.some((i) => !state.photos[i].applied || !isSameOpts(getPhotoOpts(state.photos[i]), pd)));
        btnAll.classList.toggle('pending', !state.overCount && state.photos.some((item) => !item.applied || !isSameOpts(getPhotoOpts(item), pd)));
      }
    }
    updateCardSummaries();
  }

  function renderPresets() {
    const box = $('presetList'); if (!box) return; box.textContent = '';
    const ph = getEditPhoto() || state.photos[state.activeIdx], all = getPresets(), matched = all.filter((p) => p.mode === state.mode || p.mode === 'all');
    (matched.length ? matched : all).forEach((p) => {
      const act = p.id === state.presetId; let px = '직접설정';
      if (p.id === 'daily') px = '비율유지'; else if (p.id !== 'custom') { const d = computeRawPresetDims(p, state.dpi, ph, false); px = `${d.w}×${d.h}`; }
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
        renderPresets(); renderSlots(); syncCropFrames(true); syncCropAspect(); closeAllDropdowns();
      });
      box.appendChild(lb);
    });
    updateDropdownLabels(); const cur = getTargetDims(ph); if ($('presetBadge')) $('presetBadge').textContent = `${cur.w}×${cur.h}`;
  }

  function selectMode(mode) {
    state.mode = mode; if ($('modeBar')) $('modeBar').querySelectorAll('.mode-chip').forEach((b) => { const onChip = b.dataset.mode === mode; b.classList.toggle('active', onChip); b.setAttribute('aria-selected', onChip ? 'true' : 'false'); });
    const all = getPresets(), firstPreset = all.find((p) => p.mode === mode) || all[0]; state.presetId = firstPreset.id; state.swapped = false; syncInputsFromPreset(true); enforceMobileLimits(false);
    const gm = firstPreset.guide || (firstPreset.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) { window.CropSnapEngine.setGuideMode(gm); if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(firstPreset)); }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets(); renderSlots(); syncCropFrames(false, false); syncCropAspect(); closeAllDropdowns();
  }

  function renderSlots() {
    const slots = $('photoSlots');
    if (slots) {
      slots.textContent = '';
      state.photos.forEach((ph, i) => {
        const worked = isPhotoWorked(ph);
        const cls = 'slot-btn filled' + (i === state.activeIdx ? ' active' : '') + (ph.checked ? ' checked' : '') + (ph.applied ? ' applied-item' : '') + (worked ? ' worked-item' : '');
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = cls; btn.dataset.idx = String(i); btn.style.backgroundImage = `url("${ph.thumbUrl || ph.safeUrl}")`;
        const chk = document.createElement('span'); chk.className = 'slot-chk'; chk.textContent = '✓';
        const info = document.createElement('div'); info.className = 'slot-info';
        const r1 = document.createElement('div'); r1.className = 'slot-row1';
        const nE = document.createElement('span'); nE.className = 'slot-num'; nE.textContent = String(i + 1);
        const eE = document.createElement('span'); eE.className = 'slot-ext'; eE.textContent = ph.origExt || getPhotoOpts(ph).fmt;
        r1.append(nE, eE); const r2 = document.createElement('div'); r2.className = 'slot-row2'; r2.textContent = formatFileBytes(ph.origBytes);
        info.append(r1, r2); btn.append(info, chk);
        if (worked) { const wp = document.createElement('span'); wp.className = 'slot-work-pill'; wp.textContent = getWorkBadgeText(ph); btn.appendChild(wp); }
        slots.appendChild(btn);
      });
      const addBtn = document.createElement('button'); addBtn.type = 'button'; addBtn.className = 'slot-btn slot-add-box'; addBtn.dataset.action = 'add';
      const atLimit = state.dimBlocked || state.photos.length >= state.maxPhotos; addBtn.disabled = atLimit;
      const plus = document.createElement('span'); plus.className = 'slot-plus'; plus.textContent = atLimit ? '!' : '+';
      const lbl = document.createElement('span'); lbl.className = 'slot-add-lbl'; lbl.textContent = state.dimBlocked ? '화질초과' : (atLimit ? '한도도달' : '불러오기');
      addBtn.append(plus, lbl); slots.appendChild(addBtn);
    }
    if ($('photoCount')) { $('photoCount').textContent = `${state.photos.length} / ${state.maxPhotos}장`; $('photoCount').classList.toggle('over', state.overCount); }
    if ($('btnDelPhoto')) { $('btnDelPhoto').disabled = state.activeIdx < 0; $('btnDelPhoto').classList.toggle('suggest-del', state.overCount); }
    if ($('adjSlider')) $('adjSlider').disabled = state.editIdx < 0;
    syncQuickSaveBtn(); updateApplyUI();
  }

  function saveCurrentCropData() {
    closeInlineEdit(true);
    const ph = getEditPhoto();
    if (ph) {
      if (ph.edited03 && window.CropSnapEngine) { const d = window.CropSnapEngine.getData(); if (d) ph.cropData = d; }
      if (window.OverlayEditor) { ph.overlays = window.OverlayEditor.getItems(); ph.frameBorder = window.OverlayEditor.getBorder(); ph.filterCfg = window.OverlayEditor.getFilter(); ph.edited04 = computeEdited04(ph); syncWorkedSelection(ph); }
    }
  }

  /* 02 [선택적용]/[일괄적용] 또는 03·04 ◀▶ 전환 시에만 03·04 에디터에 로드 */
  function loadToEditors(idx) {
    saveCurrentCropData();
    const myToken = ++editorLoadSeq;
    state.editIdx = (idx >= 0 && idx < state.photos.length && state.photos[idx]) ? idx : -1;
    const imgEl = $('cropImage');

    if (state.editIdx < 0) {
      if (window.CropSnapEngine) window.CropSnapEngine.destroy();
      if (window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(null); window.OverlayEditor.loadState([], { style: 'none', color: '#ffffff', width: 6 }, defFilter()); }
      syncBorderUI({ style: 'none', color: '#ffffff', width: 6 }); syncFilterUI(defFilter());
      if (imgEl) { imgEl.classList.add('hidden'); imgEl.removeAttribute('src'); }
      state.curZoom = 1; state.curRot = 0; syncAdjUI();
      if ($('adjSlider')) $('adjSlider').disabled = true;
      syncEditorEmptyMessages(); renderEditorNavBars(); syncOverlayButtons();
      renderSlots(); renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx);
      if ($('statusText') && !state.dimBlocked && !state.overCount) $('statusText').textContent = state.photos.length ? '02 선택적용 대기' : '대기';
      updateCardSummaries(); return;
    }

    const ph = state.photos[state.editIdx], opts = getPhotoOpts(ph);
    if (!Array.isArray(ph.overlays)) ph.overlays = [];
    if (!ph.frameBorder) ph.frameBorder = { style: 'none', color: '#ffffff', width: 6 };
    if (!ph.filterCfg) ph.filterCfg = defFilter();
    if (!state.userDimsDirty && (state.presetId === 'daily' || state.presetId === 'custom')) syncInputsFromPreset(false);
    enforceMobileLimits(true);
    const dims = getTargetDims(ph, opts);
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (imgEl) imgEl.src = ph.safeUrl;
    state.curRot = Number((ph.cropData && ph.cropData.rotate) || 0); state.curZoom = 1; syncAdjUI();
    if ($('adjSlider')) $('adjSlider').disabled = false;

    if (window.OverlayEditor) window.OverlayEditor.loadState(ph.overlays, ph.frameBorder, ph.filterCfg);
    syncBorderUI(ph.frameBorder); syncFilterUI(ph.filterCfg);
    syncEditorEmptyMessages(); renderEditorNavBars(); syncOverlayButtons(); renderSlots(); updateCardSummaries();

    if (window.CropSnapEngine) {
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, false, false);
      syncCropFrameMeta(); updateFramesToggleBtn();
      if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(getPreset()));
      isInitCropCallback = true;
      window.CropSnapEngine.init(imgEl, dims.aspect, ph.edited03 ? ph.cropData : null, (resetZoom, relZoom) => {
        if (myToken !== editorLoadSeq) return;
        if (resetZoom) state.curZoom = 1; else if (typeof relZoom === 'number' && isFinite(relZoom)) state.curZoom = Math.max(0.2, Math.min(5, relZoom));
        syncAdjUI();
        if (isInitCropCallback || suppressNextCropMark) {
          isInitCropCallback = false; suppressNextCropMark = false;
        } else if (state.editIdx >= 0 && state.photos[state.editIdx]) {
          markEdited03(state.photos[state.editIdx]);
        }
        updateCardSummaries();
        clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 120);
      }, ph.snapMap || null);
      if (!ph.snapMap && !ph._analyzing && window.CropSnapEngine.analyzeImage) {
        ph._analyzing = true;
        window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => { ph._analyzing = false; ph.snapMap = res; if (getEditPhoto() === ph && window.CropSnapEngine.setSnapData) window.CropSnapEngine.setSnapData(res); });
      }
    }
    /* 03 이미지 로딩 전이라도 04 baseCanvas와 미리보기를 즉시 안전 갱신 */
    if (window.ProStudio) { window.ProStudio.invalidateThumbs(); window.ProStudio.refresh(); }
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => updateLivePreview(false), 60);
  }

  function syncCropAspect() {
    const ph = getEditPhoto(), dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`; syncCropFrameMeta(); updateCardSummaries();
    if (ph && window.CropSnapEngine) {
      suppressNextCropMark = true;
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true);
      window.CropSnapEngine.setAspectRatio(dims.aspect);
      suppressNextCropMark = false;
      clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 140);
    }
  }

  function makeFileName(index, total, optsOverride) {
    const ph = state.photos[index] || state.photos[0], opts = optsOverride || getPhotoOpts(ph), p = getPreset(), dims = getEffectiveDims(ph, opts);
    const clean = (dims.isOrigRatio ? '원본꾸미기' : p.name).replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'picbox';
    return `${clean}_${dims.w}x${dims.h}_${opts.dpi}dpi${total > 1 ? `_${index + 1}` : ''}.${opts.fmt}`;
  }

  /* === v1.8.1: 05번은 03·04에서 작업한 사진만 대상 === */
  function getSelectedIndices() {
    const workedIds = getWorkedIndices(), list = [];
    for (let i = 0; i < workedIds.length; i++) {
      const idx = workedIds[i];
      if (state.photos[idx] && state.photos[idx].selected !== false) list.push(idx);
    }
    return list;
  }

  function syncQuickSaveBtn() {
    const btn = $('btnQuickSave'); if (!btn) return;
    const workedCnt = getWorkedIndices().length, selCnt = getSelectedIndices().length;
    btn.disabled = !(workedCnt > 0 && selCnt > 0 && !state.dimBlocked && !state.overCount);
    if (workedCnt === 0) btn.textContent = '03·04 작업 후 저장 가능';
    else if (selCnt === 0) btn.textContent = '저장할 사진을 선택하세요 (0장)';
    else if (workedCnt > 1) btn.textContent = `저장 및 공유하기 (${selCnt}장)`;
    else btn.textContent = '저장 및 공유하기';
  }

  function openPvZoomModal(idx) {
    if (!isUnlocked() || idx < 0 || !state.photos[idx]) return;
    const ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts);
    const modal = $('pvZoomModal'), img = $('pvZoomImg'), title = $('pvZoomTitle'), meta = $('pvZoomMeta');
    if (!modal || !img) return;
    img.src = ph.pvUrl || ph.safeUrl;
    if (title) title.textContent = `#${idx + 1}번 미리보기 [${getWorkBadgeText(ph) || '대기'}] (${ph.selected !== false ? '선택됨' : '선택해제'})`;
    const sz = ph.pvBytes > 0 ? (ph.pvBytes / 1024).toFixed(1) + ' KB' : formatFileBytes(ph.origBytes);
    if (meta) meta.textContent = `${makeFileName(idx, getWorkedIndices().length || 1, opts)} · ${ph.pvW || dims.w}×${ph.pvH || dims.h}px · ${sz}`;
    modal.classList.remove('hidden'); modal.setAttribute('aria-hidden', 'false');
  }
  function closePvZoomModal() {
    const modal = $('pvZoomModal'); if (!modal) return;
    modal.classList.add('hidden'); modal.setAttribute('aria-hidden', 'true');
  }

  function describePhotoEdits(ph) {
    if (!ph) return '미작업';
    const tags = [];
    if (ph.edited03) tags.push(ph.cropData && ph.cropData.rotate ? '03크롭·회전' + Number(ph.cropData.rotate).toFixed(1) + '°' : '03사진맞추기');
    else tags.push('원본비율');
    const ovs = Array.isArray(ph.overlays) ? ph.overlays : [];
    const shCnt = ovs.filter((x) => x.kind === 'shape').length, txCnt = ovs.filter((x) => x.kind === 'text').length;
    if (shCnt) tags.push('도형' + shCnt);
    if (txCnt) tags.push('문자' + txCnt);
    if (ph.frameBorder && ph.frameBorder.style && ph.frameBorder.style !== 'none') tags.push(BORDER_NAMES[ph.frameBorder.style] || '테두리');
    if (window.FilterEngine && window.FilterEngine.hasActive(ph.filterCfg)) tags.push(window.FilterEngine.summarize(ph.filterCfg).replace('필터 ', ''));
    return tags.join(' · ');
  }

  function renderPreviewMetaAndSmart(idx) {
    const workedIds = getWorkedIndices(), total = workedIds.length, selIds = getSelectedIndices();
    const viewIdx = (idx >= 0 && workedIds.includes(idx)) ? idx : (workedIds.includes(state.editIdx) ? state.editIdx : (total > 0 ? workedIds[0] : -1));
    state.pvViewIdx = viewIdx;
    if (viewIdx < 0 || !state.photos[viewIdx]) {
      ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => { if ($(k)) $(k).textContent = '-'; });
      if ($('metaTotalRow')) $('metaTotalRow').classList.add('hidden');
      if ($('pvSmartFill')) $('pvSmartFill').classList.add('hidden');
      syncQuickSaveBtn(); updateCardSummaries(); return;
    }
    const ph = state.photos[viewIdx], opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts);
    const kbStr = ph.pvBytes > 0 ? (ph.pvBytes / 1024).toFixed(1) + ' KB' : ('계산중…');
    if ($('metaDim')) $('metaDim').textContent = `${ph.pvW || dims.w} × ${ph.pvH || dims.h} px` + (dims.isOrigRatio ? ' (원본비율)' : '');
    if ($('metaSpec')) $('metaSpec').textContent = `${opts.fmt} / ${opts.dpi}dpi / ${formatKbLabel(opts.maxKb)} [${getWorkBadgeText(ph)}]`;
    if ($('metaSize')) $('metaSize').textContent = (opts.fmt === 'jpg' || opts.fmt === 'png') ? kbStr : `약 ${kbStr} (${opts.fmt})`;
    if ($('metaName')) $('metaName').textContent = makeFileName(viewIdx, total, opts);

    const isMulti = total > 1;
    if ($('metaTotalRow')) $('metaTotalRow').classList.toggle('hidden', !isMulti);
    if ($('pvSmartFill')) $('pvSmartFill').classList.toggle('hidden', !isMulti);
    if (isMulti) {
      let sumBytes = 0;
      selIds.forEach((si) => { const pItem = state.photos[si]; sumBytes += (pItem && pItem.pvBytes > 0) ? pItem.pvBytes : ((pItem && pItem.origBytes) || 0); });
      const sumTxt = sumBytes >= 1048576 ? (sumBytes / 1048576).toFixed(2) + ' MB' : (sumBytes / 1024).toFixed(1) + ' KB';
      if ($('metaTotal')) $('metaTotal').textContent = `${sumTxt} (${selIds.length}장)`;
      const pct = total > 0 ? Math.round((selIds.length / total) * 100) : 0;
      if ($('pvSmartSel')) $('pvSmartSel').textContent = `${selIds.length} / ${total}장 (${pct}%)`;
      if ($('pvSmartBar')) $('pvSmartBar').style.width = pct + '%';
      let outDesc = '사진 선택 필요';
      if (selIds.length === 1) outDesc = `단일 ${getPhotoOpts(state.photos[selIds[0]]).fmt.toUpperCase()} 저장`;
      else if (selIds.length > 1) {
        const sOpts = selIds.map((si) => getPhotoOpts(state.photos[si]));
        if (sOpts.every((o) => o.fmt === 'pdf' && o.pdfMode === sOpts[0].pdfMode && o.dpi === sOpts[0].dpi)) outDesc = `통합 PDF (${selIds.length}장)`;
        else if (sOpts.every((o) => o.fmt === 'gif' && o.gifMode !== 'single' && o.gifMode === sOpts[0].gifMode)) outDesc = `GIF 움짤 (${selIds.length}장)`;
        else outDesc = `ZIP 일괄 저장 (${selIds.length}장)`;
      }
      if ($('pvSmartOut')) $('pvSmartOut').textContent = outDesc;
      if ($('pvSmartEdit')) $('pvSmartEdit').textContent = `#${viewIdx + 1}번: ${describePhotoEdits(ph)}`;
    }
    syncQuickSaveBtn(); updateCardSummaries();
  }

  function renderPreviewGrid() {
    const workedIds = getWorkedIndices(), total = workedIds.length;
    const head = $('pvSelHead'), wrap = $('pvThumbWrap'), grid = $('pvThumbGrid'), singleImg = $('previewImg'), none = $('previewNone');
    if (!wrap || !grid) return;
    if (total === 0) {
      if (head) head.classList.add('hidden');
      wrap.classList.remove('is-multi');
      grid.classList.add('hidden'); grid.textContent = '';
      if (singleImg) { singleImg.classList.add('hidden'); singleImg.removeAttribute('src'); }
      if (none) { none.textContent = '03·04 작업 후\n표시됩니다'; none.classList.remove('hidden'); }
      syncQuickSaveBtn(); return;
    }
    if (total === 1) {
      const idx = workedIds[0], ph = state.photos[idx]; ph.selected = true; state.pvViewIdx = idx;
      if (head) head.classList.add('hidden');
      wrap.classList.remove('is-multi');
      grid.classList.add('hidden'); grid.textContent = '';
      if (none) none.classList.add('hidden');
      if (singleImg) { singleImg.src = ph.pvUrl || ph.safeUrl; singleImg.classList.remove('hidden'); }
      syncQuickSaveBtn(); return;
    }
    const selIds = getSelectedIndices();
    if (head) head.classList.remove('hidden');
    if ($('pvSelCount')) $('pvSelCount').textContent = `${selIds.length}/${total} 선택`;
    if ($('btnPvToggleAll')) $('btnPvToggleAll').textContent = selIds.length === total ? '전체해제' : '전체선택';
    wrap.classList.add('is-multi');
    if (singleImg) singleImg.classList.add('hidden');
    if (none) none.classList.add('hidden');
    grid.classList.remove('hidden'); grid.textContent = '';
    if (!workedIds.includes(state.pvViewIdx)) state.pvViewIdx = workedIds.includes(state.editIdx) ? state.editIdx : workedIds[0];
    workedIds.forEach((origIdx) => {
      const ph = state.photos[origIdx], isSel = ph.selected !== false;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pv-th-item' + (isSel ? ' selected' : '') + (origIdx === state.pvViewIdx ? ' viewing' : '');
      btn.dataset.idx = String(origIdx);
      const im = document.createElement('img');
      im.src = ph.pvUrl || ph.thumbUrl || ph.safeUrl; im.alt = (origIdx + 1) + '번'; im.draggable = false;
      const nm = document.createElement('span'); nm.className = 'pv-th-num'; nm.textContent = String(origIdx + 1);
      const ck = document.createElement('span'); ck.className = 'pv-th-chk'; ck.textContent = '✓';
      const wk = document.createElement('span'); wk.className = 'pv-th-work'; wk.textContent = getWorkBadgeText(ph);
      btn.append(im, nm, ck, wk);
      grid.appendChild(btn);
    });
    syncQuickSaveBtn();
  }

  async function renderOnePhotoCanvas(idx) {
    const ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts), isPng = opts.fmt === 'png';
    if (isDimOverLimit(dims.w, dims.h)) throw new Error('ULTRA_RES_BLOCKED');
    let c = null;
    if (ph.edited03) {
      if (idx === state.editIdx && window.CropSnapEngine && window.CropSnapEngine.getInstance()) {
        c = window.CropSnapEngine.renderCanvas(dims.w, dims.h, !isPng);
      }
      if (!c) c = await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, !isPng);
    } else {
      c = await renderOriginalCanvas(ph, dims.w, dims.h, !isPng);
    }
    if (c && ph.edited04 && window.OverlayEditor) {
      window.OverlayEditor.compositeToCanvas(c, ph.overlays, ph.frameBorder, ph.filterCfg, isPng);
    }
    return c;
  }

  async function ensureAllPreviews() {
    const myBatch = ++pvBatchSeq;
    const workedIds = getWorkedIndices();
    if (!workedIds.length) { renderPreviewGrid(); renderPreviewMetaAndSmart(-1); return; }
    if (state.editIdx >= 0 && workedIds.includes(state.editIdx)) await updateLivePreview(false);
    if (myBatch !== pvBatchSeq) return;
    for (let k = 0; k < workedIds.length; k++) {
      if (myBatch !== pvBatchSeq) return;
      const i = workedIds[k];
      if (i === state.editIdx && state.photos[i] && state.photos[i].pvBytes > 0) continue;
      const ph = state.photos[i]; if (!ph || (ph.pvUrl && ph.pvBytes > 0)) continue;
      try {
        const opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts), isPng = opts.fmt === 'png';
        if (isDimOverLimit(dims.w, dims.h)) continue;
        await nextTick();
        const c = await renderOnePhotoCanvas(i); if (!c || myBatch !== pvBatchSeq) { if (c) { c.width = 0; c.height = 0; } continue; }
        const outW = c.width || dims.w, outH = c.height || dims.h;
        const blob = await window.ImageConverter.toRasterBlob(c, isPng ? 'png' : 'jpg', opts.dpi, opts.maxKb);
        c.width = 0; c.height = 0;
        if (myBatch !== pvBatchSeq || !state.photos[i] || state.photos[i] !== ph) continue;
        if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} }
        ph.pvUrl = URL.createObjectURL(blob); ph.pvBytes = blob.size; ph.pvW = outW; ph.pvH = outH;
        if (workedIds.length === 1 && $('previewImg')) $('previewImg').src = ph.pvUrl;
        else {
          const imgNode = $('pvThumbGrid') ? $('pvThumbGrid').querySelector(`.pv-th-item[data-idx="${i}"] img`) : null;
          if (imgNode) imgNode.src = ph.pvUrl;
        }
        renderPreviewMetaAndSmart(state.pvViewIdx);
      } catch (_) {}
    }
    if (myBatch === pvBatchSeq && $('statusText') && !state.dimBlocked && !state.overCount) {
      $('statusText').textContent = `작업완료 ${workedIds.length}장 준비`;
    }
  }

  async function updateLivePreview(skipOvBase) {
    const mySeq = ++previewSeq;
    const ph = getEditPhoto();
    if (!ph) {
      renderPreviewGrid(); renderPreviewMetaAndSmart(-1);
      if ($('statusText') && !state.dimBlocked && !state.overCount) $('statusText').textContent = state.photos.length ? '02 선택적용 대기' : '대기';
      return;
    }
    if (state.dimBlocked) { if ($('statusText')) $('statusText').textContent = '초고해상도 차단 (4096px/8.3MP)'; return; }
    const opts = getPhotoOpts(ph), dims = getEffectiveDims(ph, opts), isPng = opts.fmt === 'png';
    if (isDimOverLimit(dims.w, dims.h)) return;
    let canvas = null;
    try {
      if (ph.edited03 && window.CropSnapEngine && window.CropSnapEngine.getInstance()) {
        canvas = window.CropSnapEngine.renderCanvas(dims.w, dims.h, !isPng);
      }
      if (!canvas) {
        canvas = ph.edited03
          ? await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, !isPng)
          : await renderOriginalCanvas(ph, dims.w, dims.h, !isPng);
      }
      if (!canvas || mySeq !== previewSeq) return;
      if (!skipOvBase && window.OverlayEditor) {
        window.OverlayEditor.setBaseCanvas(canvas);
        syncEditorEmptyMessages();
        if (window.ProStudio && window.ProStudio.onBaseCanvasReady) window.ProStudio.onBaseCanvasReady();
      }
      if (ph.edited04 && window.OverlayEditor) {
        window.OverlayEditor.compositeToCanvas(canvas, ph.overlays, ph.frameBorder, ph.filterCfg, isPng);
      }
      if (isPhotoWorked(ph)) {
        if ($('statusText')) $('statusText').textContent = '계산중…';
        const blob = await window.ImageConverter.toRasterBlob(canvas, isPng ? 'png' : 'jpg', opts.dpi, opts.maxKb);
        if (mySeq !== previewSeq) return;
        if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} }
        ph.pvUrl = URL.createObjectURL(blob); ph.pvBytes = blob.size; ph.pvW = canvas.width || dims.w; ph.pvH = canvas.height || dims.h;
      }
      if (mySeq !== previewSeq) return;
      const workedIds = getWorkedIndices();
      if (workedIds.length > 0 && (!workedIds.includes(state.pvViewIdx) || workedIds.length === 1)) {
        state.pvViewIdx = workedIds.includes(state.editIdx) ? state.editIdx : workedIds[0];
      }
      renderPreviewGrid();
      renderPreviewMetaAndSmart(state.pvViewIdx);
      if ($('statusText')) {
        $('statusText').textContent = state.overCount
          ? `한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 필요`
          : (workedIds.length > 0 ? `작업완료 ${workedIds.length}장 준비` : '03·04 작업 대기');
      }
    } catch (_) {
      if (mySeq === previewSeq && $('statusText')) $('statusText').textContent = '미리보기 대기';
    } finally {
      if (canvas) { canvas.width = 0; canvas.height = 0; }
    }
  }

  async function buildFinalFiles() {
    saveCurrentCropData();
    const selIndices = getSelectedIndices();
    if (!selIndices.length) { toast('03 또는 04에서 작업한 사진을 1장 이상 선택해 주세요'); return []; }
    if (window.ProStudio && window.ProStudio.ensureFontsReady) { const allOv = []; selIndices.forEach((si) => { if (state.photos[si] && Array.isArray(state.photos[si].overlays)) allOv.push(...state.photos[si].overlays); }); await window.ProStudio.ensureFontsReady(allOv); }
    const total = selIndices.length, out = [];
    const metas = selIndices.map((origIdx) => { const ph = state.photos[origIdx], opts = getPhotoOpts(ph); return { ph, opts, dims: getEffectiveDims(ph, opts), idx: origIdx }; });
    const allPdfSame = metas.length > 0 && metas.every((x) => x.opts.fmt === 'pdf' && x.opts.pdfMode === metas[0].opts.pdfMode && x.opts.dpi === metas[0].opts.dpi);
    const allGifAnimSame = metas.length > 1 && metas.every((x) => x.opts.fmt === 'gif' && x.opts.gifMode !== 'single' && x.opts.gifMode === metas[0].opts.gifMode);
    if (allPdfSame && window.ImageConverter.toPdfBlobSequential) {
      const f = metas[0];
      const blob = await window.ImageConverter.toPdfBlobSequential(total, async (i) => { if ($('statusText')) $('statusText').textContent = `PDF 변환 중 (${i + 1}/${total})…`; await nextTick(); return await renderOnePhotoCanvas(metas[i].idx); }, { dpi: f.opts.dpi, pdfMode: f.opts.pdfMode, mmW: f.dims.mmW, mmH: f.dims.mmH });
      if (blob) out.push({ name: makeFileName(f.idx, 1, f.opts), blob });
    } else if (allGifAnimSame) {
      const frames = []; let bw = 0, bh = 0;
      for (let i = 0; i < total; i++) {
        if ($('statusText')) $('statusText').textContent = `GIF 프레임 (${i + 1}/${total})…`; await nextTick();
        const c = await renderOnePhotoCanvas(metas[i].idx); if (!c) continue; if (!bw) { bw = c.width; bh = c.height; }
        let src = c; if (c.width !== bw || c.height !== bh) { const nc = document.createElement('canvas'); nc.width = bw; nc.height = bh; nc.getContext('2d').drawImage(c, 0, 0, bw, bh); c.width = 0; c.height = 0; src = nc; }
        frames.push(src.getContext('2d').getImageData(0, 0, bw, bh)); src.width = 0; src.height = 0;
      }
      if (frames.length) { if ($('statusText')) $('statusText').textContent = 'GIF 인코딩 중…'; await nextTick(); out.push({ name: makeFileName(metas[0].idx, 1, metas[0].opts), blob: window.ImageConverter.toGifBlobFromFrames(frames, bw, bh, metas[0].opts.gifMode === 'anim500' ? 500 : 1000) }); }
    } else {
      for (let i = 0; i < total; i++) {
        const it = metas[i]; if ($('statusText')) $('statusText').textContent = `변환 중 (${i + 1}/${total})…`; await nextTick();
        const c = await renderOnePhotoCanvas(it.idx); if (!c) continue;
        try {
          if (it.opts.fmt === 'pdf') out.push({ name: makeFileName(it.idx, total, it.opts), blob: await window.ImageConverter.toPdfBlob([c], { dpi: it.opts.dpi, pdfMode: it.opts.pdfMode, mmW: it.dims.mmW, mmH: it.dims.mmH }) });
          else if (it.opts.fmt === 'gif') out.push({ name: makeFileName(it.idx, total, it.opts), blob: window.ImageConverter.toGifBlob([c], 0) });
          else out.push({ name: makeFileName(it.idx, total, it.opts), blob: await window.ImageConverter.toRasterBlob(c, it.opts.fmt, it.opts.dpi, it.opts.maxKb) });
        } finally { c.width = 0; c.height = 0; }
      }
    }
    const kb = (out.reduce((s, f) => s + f.blob.size, 0) / 1024).toFixed(1);
    if ($('statusText')) $('statusText').textContent = `변환 완료 (${out.length}개 · ${kb}KB)`; updateCardSummaries();
    state.lastResult = { files: out }; return out;
  }

  function triggerDownload(blob, filename) { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
  async function saveViaPickerOrDownload(blob, filename) {
    if (window.showSaveFilePicker && !/iphone|ipad|android/i.test(navigator.userAgent)) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: '변환 파일', accept: { [blob.type || 'application/octet-stream']: ['.' + filename.split('.').pop()] } }] });
        const w = await h.createWritable(); await w.write(blob); await w.close(); toast('선택 폴더에 저장 완료'); return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    triggerDownload(blob, filename); toast('저장 완료: ' + filename);
  }
  async function runOsShare(files) {
    const sf = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
    if (navigator.canShare && navigator.canShare({ files: sf })) { try { await navigator.share({ files: sf, title: '변환된 사진' }); return true; } catch (e) { if (e && e.name === 'AbortError') return true; } }
    return false;
  }

  window.addEventListener('app:logout', () => {
    closeAllAccordions(); closeFontModal(); closePvZoomModal(); clearTimeout(previewTimer);
    previewSeq++; pvBatchSeq++; editorLoadSeq++;
    state.photos.forEach(revokePhotoUrls); state.photos = [];
    state.activeIdx = -1; state.editIdx = -1; state.pvViewIdx = -1; state.lastResult = null;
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
      syncInputsFromPreset(true); enforceMobileLimits(true); renderPresets(); renderCropFrameBar(); renderSlots();
      syncAdjUI(); syncOvBoldBtnUI(state.ovStyle.bold); syncOvBgBtnUI(state.ovStyle.bgStyle); syncFilterUI(defFilter());
      syncEditorEmptyMessages(); renderEditorNavBars(); renderPreviewGrid(); renderPreviewMetaAndSmart(-1); updateCardSummaries(); initLogosDisplay(); window.addEventListener('storage', (ev) => { if (ev.key === 'picbox_logos_cache') initLogosDisplay(); });
      if (window.CropSnapEngine && window.CropSnapEngine.setOnFrameSelect) window.CropSnapEngine.setOnFrameSelect((id) => switchPresetInPlace(id));
      if (window.OverlayEditor && $('ovStage')) {
        window.OverlayEditor.init($('ovStage'), {
          onChange(list, border, filter, emitPreview) {
            const ph = getEditPhoto();
            if (ph) {
              ph.overlays = list; ph.frameBorder = border; ph.filterCfg = filter;
              ph.edited04 = computeEdited04(ph); ph.pvBytes = 0;
              syncWorkedSelection(ph); renderEditorNavBars(); renderSlots();
            }
            syncBorderUI(border); syncFilterUI(filter); syncOverlayButtons(); updateCardSummaries();
            if (emitPreview) { clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(true), 120); }
          },
          onSelect(sel) { if (state.inlineEditId && (!sel || sel.id !== state.inlineEditId)) closeInlineEdit(true); syncOverlayControlsFromItem(sel); },
          onInlineEdit(item, box) { openInlineEdit(item, box); },
          onQuickTitleTap() { if (window.ProStudio) window.ProStudio.showQuickTitleBar(); }
        });
        /* PICBOX_PROSTUDIO_V200 */
        if (window.ProStudio) {
          const syncLegacySubPanels = (tool) => {
            const stCat = window.ProStudio.getStickerCat ? window.ProStudio.getStickerCat() : 'shape';
            const showShape = (tool === 'sticker' && stCat === 'shape');
            const showText = (tool === 'text');
            const showCommon = showShape || showText || (tool === 'sticker' && stCat === 'webbook');
            if ($('ovPanelShape')) $('ovPanelShape').classList.toggle('hidden', !showShape);
            if ($('ovPanelText')) $('ovPanelText').classList.toggle('hidden', !showText);
            if ($('ovPanelBorder')) $('ovPanelBorder').classList.add('hidden');
            if ($('ovPanelFilter')) $('ovPanelFilter').classList.add('hidden');
            if ($('ovCommonBar')) $('ovCommonBar').classList.toggle('hidden', !showCommon);
            if ($('ovShapeCtrlRow')) $('ovShapeCtrlRow').classList.toggle('hidden', !showShape);
            if ($('ovOpWrap')) $('ovOpWrap').classList.toggle('hidden', !showCommon);
            state.ovStyle.tab = showText ? 'text' : (showShape ? 'shape' : 'filter');
            syncMaskRowVisibility();
          };
          window.ProStudio.init({
            ensureReady: () => {
              if (state.editIdx < 0 || !getEditPhoto()) { toast(state.photos.length ? '02번에서 사진 선택(✓) 후 [선택적용]을 눌러주세요' : '먼저 02번에서 사진을 불러온 뒤 [선택적용]을 눌러주세요'); return false; }
              return !!(isUnlocked() && window.OverlayEditor);
            },
            toast,
            getPhotoId: () => { const p = getEditPhoto(); return p ? p.id : ''; },
            getBaseCanvas: () => (window.OverlayEditor.getDisplayBaseCanvas ? window.OverlayEditor.getDisplayBaseCanvas() : null),
            getRawBaseCanvas: () => (window.OverlayEditor.getRawBaseCanvas ? window.OverlayEditor.getRawBaseCanvas() : null),
            getFilter: () => window.OverlayEditor.getFilter(),
            setFilter: (p, u) => window.OverlayEditor.setFilter(p, u),
            getBorder: () => window.OverlayEditor.getBorder(),
            setBorder: (p, u) => window.OverlayEditor.setBorder(p, u),
            setDoubleExpUrl: (url) => { if (window.OverlayEditor.setDoubleExpUrl) window.OverlayEditor.setDoubleExpUrl(url); },
            setHoldCompare: (on) => { window.OverlayEditor.setCompareOrig(!!on); syncOverlayButtons(); },
            onToolChange: (tool, modeObj) => {
              if (window.OverlayEditor.setCanvasMode) window.OverlayEditor.setCanvasMode(modeObj);
              syncLegacySubPanels(tool);
            },
            onStickerCatChange: () => syncLegacySubPanels('sticker'),
            addShape: (sh) => { closeInlineEdit(true); window.OverlayEditor.addShape(sh, state.ovStyle); },
            addEmojiSticker: (em) => { closeInlineEdit(true); window.OverlayEditor.addEmoji(em, state.ovStyle); },
            addPhotoSticker: (u, clip) => { closeInlineEdit(true); window.OverlayEditor.addPhotoSticker(u, clip, state.ovStyle); },
            addRichTitle: (t) => {
              closeInlineEdit(true);
              const it = window.OverlayEditor.addText(t.text, { fontFamily: t.fontFamily, color: t.color, bold: t.bold, bgStyle: t.bgStyle, shadow: t.shadow, fontSize: t.fontSize, opacity: 100 });
              if (it) { const box = window.OverlayEditor.getItemScreenBox(it.id); if (box) openInlineEdit(it, box); }
            },
            getSelected: () => window.OverlayEditor.getSelected(),
            updateSelected: (p, u) => window.OverlayEditor.updateSelected(p, u),
            duplicateSelected: () => { if (window.OverlayEditor.duplicateSelected()) toast('개체 복제 완료'); },
            reorderSelected: (d) => { window.OverlayEditor.reorderSelected(d); },
            getCurrentTextInput: () => ($('ovRichEditor') ? $('ovRichEditor').textContent : ''),
            applyColor: (col, u) => { syncOvColorUI(col); window.OverlayEditor.updateSelected({ color: col }, u); }
          });
          syncLegacySubPanels(window.ProStudio.getTool());
        }
      }
    } catch (err) { toast('초기화 오류: ' + (err && err.message)); }

    on('modeBar', 'click', (e) => { const b = e.target.closest('.mode-chip'); if (b && isUnlocked()) selectMode(b.dataset.mode); });
    const bindDdOpt = (id, key, cb) => on(id, 'click', (e) => {
      const b = e.target.closest('.dd-opt-item, .seg'); if (!b || b.disabled || !isUnlocked()) return;
      const raw = b.dataset[Object.keys(b.dataset)[0]]; state[key] = isNaN(raw) ? raw : Number(raw);
      if ($(id)) $(id).querySelectorAll('.dd-opt-item, .seg').forEach((x) => x.classList.toggle('active', x === b));
      cb(); enforceMobileLimits(false); renderSlots(); updateDropdownLabels(); updateApplyUI();
    });
    bindDdOpt('fmtGroup', 'fmt', () => { if ($('pdfOptRow')) $('pdfOptRow').classList.toggle('hidden', state.fmt !== 'pdf'); if ($('gifOptRow')) $('gifOptRow').classList.toggle('hidden', state.fmt !== 'gif'); closeAllDropdowns(); });
    bindDdOpt('dpiGroup', 'dpi', () => { if (!state.userDimsDirty) syncInputsFromPreset(false); renderPresets(); syncCropAspect(); closeAllDropdowns(); });
    bindDdOpt('kbGroup', 'maxKb', () => { closeAllDropdowns(); });
    bindDdOpt('pdfModeGroup', 'pdfMode', () => {});
    bindDdOpt('gifModeGroup', 'gifMode', () => {});

    /* 02번 선택적용 / 일괄적용 -> 03·04로 투입 */
    on('btnApplyOne', 'click', () => {
      if (!isUnlocked() || state.dimBlocked) return;
      const checkedIds = getCheckedIndices();
      if (!checkedIds.length) { toast('02번에서 적용할 사진을 먼저 선택(✓)해 주세요'); return; }
      const snap = snapshotOpts();
      checkedIds.forEach((i) => {
        const ph = state.photos[i]; if (!ph) return;
        ph.opts = Object.assign({}, snap); ph.applied = true; ph.pvBytes = 0;
      });
      enforceMobileLimits(true); renderSlots();
      loadToEditors(checkedIds[0]);
      toast(checkedIds.length === 1
        ? `#${checkedIds[0] + 1}번 선택적용 완료 · 03·04에서 작업하세요`
        : `${checkedIds.length}장 선택적용 완료 · 03·04 상단 ◀▶로 넘기며 작업`);
    });

    on('btnApplyAll', 'click', () => {
      if (!isUnlocked() || !state.photos.length || state.dimBlocked || state.overCount) return;
      const snap = snapshotOpts();
      state.photos.forEach((ph) => { ph.opts = Object.assign({}, snap); ph.applied = true; ph.checked = true; ph.pvBytes = 0; });
      enforceMobileLimits(true); renderSlots();
      const startIdx = (state.editIdx >= 0 && state.editIdx < state.photos.length) ? state.editIdx : (state.activeIdx >= 0 ? state.activeIdx : 0);
      loadToEditors(startIdx);
      toast(`전체 ${state.photos.length}장 일괄적용 완료 · 03·04에서 작업하세요`);
    });

    on('btnCropPrev', 'click', () => stepAppliedPhoto(-1));
    on('btnCropNext', 'click', () => stepAppliedPhoto(1));
    on('btnOvPrev', 'click', () => stepAppliedPhoto(-1));
    on('btnOvNext', 'click', () => stepAppliedPhoto(1));

    on('customW', 'input', () => onCustomDimInput('w')); on('customH', 'input', () => onCustomDimInput('h'));
    on('customW', 'blur', () => onCustomDimBlur('w')); on('customH', 'blur', () => onCustomDimBlur('h'));
    on('customFree', 'change', () => { if (!isUnlocked()) return; if ($('customFree') && !$('customFree').checked) syncCustomFromRatio('w'); enforceMobileLimits(true); renderSlots(); syncCropAspect(); });

    /* 02번 썸네일: 다중 체크(✓) 토글 + 삭제 대상 포커스 */
    on('photoSlots', 'click', (e) => {
      if (!isUnlocked()) return;
      const addBox = e.target.closest('.slot-add-box');
      if (addBox) { if (addBox.disabled) { toast(state.dimBlocked ? '초고해상도 차단 상태입니다' : `모바일 한도(${state.maxPhotos}장) 도달`); return; } const fi = $('fileInput'); if (fi) { fi.value = ''; fi.click(); } return; }
      const b = e.target.closest('.slot-btn.filled');
      if (b && !b.disabled) {
        const idx = Number(b.dataset.idx);
        if (idx >= 0 && state.photos[idx]) {
          state.activeIdx = idx;
          state.photos[idx].checked = !state.photos[idx].checked;
          renderSlots();
        }
      }
    });

    on('fileInput', 'change', async (e) => {
      if (!isUnlocked()) return; const rawList = Array.from(e.target.files || []); if (!rawList.length) return;
      if ($('statusText')) $('statusText').textContent = '사진 분석·불러오는 중…';
      let first = -1, addedCount = 0, skippedByLimit = 0; const initOpts = snapshotOpts();
      try {
        for (let i = 0; i < rawList.length; i++) {
          enforceMobileLimits(true); if (state.photos.length >= state.maxPhotos) { skippedByLimit = rawList.length - i; break; }
          const file = rawList[i];
          try {
            if ($('statusText')) $('statusText').textContent = `불러오는 중 (${i + 1}/${rawList.length})…`;
            const safe = await window.ImageConverter.loadSafeImage(file); if (first === -1) first = state.photos.length;
            const ph = {
              id: Date.now() + Math.random(), name: file.name, safeUrl: safe.url, thumbUrl: safe.thumbUrl || safe.url,
              origBytes: safe.origBytes || file.size || 0, origExt: safe.origExt || 'jpg', width: safe.width, height: safe.height,
              cropData: null, snapMap: null, overlays: [], frameBorder: { style: 'none', color: '#ffffff', width: 6 }, filterCfg: defFilter(),
              _analyzing: true, checked: false, applied: false, edited03: false, edited04: false, selected: false, userSelOverride: false,
              pvUrl: '', pvBytes: 0, pvW: 0, pvH: 0, opts: Object.assign({}, initOpts)
            };
            state.photos.push(ph); addedCount++; enforceMobileLimits(true); renderSlots();
            if (window.CropSnapEngine && window.CropSnapEngine.analyzeImage) window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => { ph._analyzing = false; ph.snapMap = res; if (getEditPhoto() === ph && window.CropSnapEngine.setSnapData) window.CropSnapEngine.setSnapData(res); });
            await nextTick();
          } catch (err) {
            const code = err && err.message;
            toast(code === 'FILE_TOO_LARGE' ? '30MB 이하 이미지만 지원' : (code === 'ULTRA_RES_BLOCKED' ? '초고해상도 차단 (8500px / 50MP 이하)' : (code === 'INVALID_MAGIC' ? '유효하지 않은 이미지 형식 차단' : '지원하지 않는 이미지 형식')));
          }
        }
      } finally {
        if (first >= 0 && state.activeIdx < 0) state.activeIdx = first;
        enforceMobileLimits(true); renderSlots(); syncEditorEmptyMessages(); renderEditorNavBars();
        if ($('statusText') && !state.dimBlocked && !state.overCount) {
          const wkCnt = getWorkedIndices().length;
          $('statusText').textContent = wkCnt > 0 ? `작업완료 ${wkCnt}장 준비` : (state.photos.length ? '02 선택적용 대기' : '대기');
        }
        const rem = state.maxPhotos - state.photos.length;
        if (skippedByLimit > 0 || rem < 0) toast(`모바일 한도(${state.photos.length}/${state.maxPhotos}장) · ${rem < 0 ? `${-rem}장 삭제 권장` : `${skippedByLimit}장 제외`}`);
        else if (addedCount > 0) toast(`사진 ${addedCount}장 불러옴 · 선택(✓) 후 [선택적용]을 누르세요`);
      }
    });

    on('btnDelPhoto', 'click', () => {
      if (state.activeIdx < 0 || !isUnlocked()) return;
      const delIdx = state.activeIdx;
      revokePhotoUrls(state.photos.splice(delIdx, 1)[0]);
      state.activeIdx = state.photos.length ? Math.min(delIdx, state.photos.length - 1) : -1;
      let nextEdit = state.editIdx;
      if (state.editIdx === delIdx) {
        const appIds = getAppliedIndices();
        nextEdit = appIds.length ? appIds[0] : -1;
      } else if (state.editIdx > delIdx) {
        nextEdit = state.editIdx - 1;
      }
      state.editIdx = -1;
      enforceMobileLimits(true); renderSlots(); loadToEditors(nextEdit);
      toast(`삭제 완료 (${state.photos.length}/${state.maxPhotos}장)`);
    });

    on('cropFrameBar', 'click', (e) => { const b = e.target.closest('.cf-chip'); if (b && isUnlocked()) switchPresetInPlace(b.dataset.pid); });
    on('btnFramesToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine || !window.CropSnapEngine.setShowPresetFrames) return; const next = (window.CropSnapEngine.isFocusedFrame && window.CropSnapEngine.isFocusedFrame()) ? true : !window.CropSnapEngine.getShowPresetFrames(); suppressNextCropMark = true; window.CropSnapEngine.setShowPresetFrames(next); suppressNextCropMark = false; updateFramesToggleBtn(); toast(next ? '전체 규격선 비교 보기' : '선택 규격 단독 확대 보기'); });
    on('btnSnapToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine) return; const n = !window.CropSnapEngine.getSnap(); window.CropSnapEngine.setSnap(n); if ($('btnSnapToggle')) { $('btnSnapToggle').classList.toggle('on', n); $('btnSnapToggle').textContent = n ? '자석ON' : '자석OFF'; } updateCardSummaries(); });
    on('btnSmartLine', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine || !window.CropSnapEngine.setSmartLines) return; const n = !window.CropSnapEngine.getSmartLines(); window.CropSnapEngine.setSmartLines(n); if ($('btnSmartLine')) { $('btnSmartLine').classList.toggle('on', n); $('btnSmartLine').textContent = n ? '지능형선' : '기본선'; } toast(n ? '지능형 실선 ON' : '기본 실선 모드'); updateCardSummaries(); });
    on('btnGuideToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine) return; const n = window.CropSnapEngine.getGuideMode() === 'face' ? 'grid' : 'face'; window.CropSnapEngine.setGuideMode(n); if ($('btnGuideToggle')) $('btnGuideToggle').textContent = n === 'face' ? '얼굴선' : '3분할'; updateCardSummaries(); });
    on('btnOrient', 'click', () => { if (!isUnlocked()) return; state.swapped = !state.swapped; const cw = $('customW'), ch = $('customH'); if (cw && ch) { const w = cw.value, h = ch.value; syncingCustom = true; cw.value = h; ch.value = w; syncingCustom = false; customLockRatio = (parseFloat(h) || 1) / (parseFloat(w) || 1); } enforceMobileLimits(true); const ph = getEditPhoto(); if (ph) markEdited03(ph); syncCropAspect(); });
    on('btnResetCrop', 'click', () => {
      if (!isUnlocked()) return;
      state.curZoom = 1; state.curRot = 0;
      const ph = getEditPhoto();
      if (ph) { ph.edited03 = false; ph.cropData = null; ph.pvBytes = 0; syncWorkedSelection(ph); }
      if (window.CropSnapEngine) { suppressNextCropMark = true; window.CropSnapEngine.reset(); suppressNextCropMark = false; }
      syncAdjUI(); renderEditorNavBars(); renderSlots(); updateCardSummaries();
      clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 60);
    });

    const applyZoom = (v) => { state.curZoom = Math.max(0.2, Math.min(3, v)); syncAdjUI(); const ph = getEditPhoto(); if (ph) markEdited03(ph); if (window.CropSnapEngine) window.CropSnapEngine.setZoomRel(state.curZoom); updateCardSummaries(); };
    const applyRot = (v) => { const c = Math.max(-15, Math.min(15, v)); const ph = getEditPhoto(); if (ph) markEdited03(ph); state.curRot = window.CropSnapEngine ? window.CropSnapEngine.setRotate(c) : c; syncAdjUI(); updateCardSummaries(); };
    on('adjModeChk', 'change', (e) => { if (!isUnlocked()) return; state.adjMode = e.target.checked ? 'rot' : 'zoom'; syncAdjUI(); });
    on('adjSlider', 'input', (e) => { if (!isUnlocked() || state.editIdx < 0) return; const v = Number(e.target.value); if (state.adjMode === 'rot') applyRot(v); else applyZoom(v); });
    on('adjDec', 'click', () => { if (!isUnlocked() || state.editIdx < 0) return; if (state.adjMode === 'rot') applyRot(state.curRot - 0.5); else applyZoom(state.curZoom - 0.1); });
    on('adjInc', 'click', () => { if (!isUnlocked() || state.editIdx < 0) return; if (state.adjMode === 'rot') applyRot(state.curRot + 0.5); else applyZoom(state.curZoom + 0.1); });

    /* === Card 4: 도형 · 문자 · 테두리 · 필터 === */
    const ensureEditReady = () => {
      if (state.editIdx < 0 || !getEditPhoto()) {
        toast(state.photos.length ? '02번에서 사진을 선택(✓) 후 [선택적용]을 눌러주세요' : '먼저 02번에서 사진을 불러온 뒤 [선택적용]을 눌러주세요');
        return false;
      }
      return !!(isUnlocked() && window.OverlayEditor);
    };

    on('ovTabBar', 'click', (e) => { const b = e.target.closest('.ov-tab'); if (b && isUnlocked()) setOvTab(b.dataset.ovtab); });
    on('fltSubBar', 'click', (e) => { const b = e.target.closest('.flt-sub-btn'); if (b && isUnlocked()) setFltSub(b.dataset.fltsub); });

    on('ovShapeGrid', 'click', (e) => {
      const b = e.target.closest('.ov-shape-btn'); if (!b || !ensureEditReady()) return;
      closeInlineEdit(true); const item = window.OverlayEditor.addShape(b.dataset.shape, state.ovStyle);
      if (item) toast(window.OverlayEditor.isClosedShape(item) ? '도형 추가 · 좌상단 T로 내부 문자 편집' : '도형 추가 · 드래그로 이동·크기·회전');
    });
    on('ovShapeFill', 'change', (e) => { if (!isUnlocked() || syncingOvUI) return; state.ovStyle.fill = !!e.target.checked; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fill: state.ovStyle.fill }, true); });
    on('btnOvMaskToggle', 'click', () => {
      if (!ensureEditReady()) return;
      const next = state.ovStyle.maskAmt > 0 ? 0 : 45;
      state.ovStyle.maskAmt = next;
      if ($('ovMaskSlider')) $('ovMaskSlider').value = String(next);
      if ($('ovMaskVal')) $('ovMaskVal').textContent = next > 0 ? (next + '%') : 'OFF';
      window.OverlayEditor.updateSelected({ maskMode: state.ovStyle.maskMode, maskAmt: next }, true);
      toast(next > 0 ? ('가리기 ON (' + (state.ovStyle.maskMode === 'blur' ? '흐림 ' : '모자이크 ') + next + '%)') : '가리기 OFF');
    });
    on('ovMaskModeChk', 'change', (e) => {
      if (!isUnlocked() || syncingOvUI) return;
      state.ovStyle.maskMode = e.target.checked ? 'blur' : 'mosaic';
      const amt = state.ovStyle.maskAmt > 0 ? state.ovStyle.maskAmt : 45;
      state.ovStyle.maskAmt = amt;
      if ($('ovMaskSlider')) $('ovMaskSlider').value = String(amt);
      if ($('ovMaskVal')) $('ovMaskVal').textContent = amt + '%';
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ maskMode: state.ovStyle.maskMode, maskAmt: amt }, true);
    });
    on('ovMaskSlider', 'input', (e) => {
      if (!isUnlocked() || syncingOvUI) return;
      const v = Number(e.target.value) || 0;
      state.ovStyle.maskAmt = v;
      if ($('ovMaskVal')) $('ovMaskVal').textContent = v > 0 ? (v + '%') : 'OFF';
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ maskMode: state.ovStyle.maskMode, maskAmt: v }, false);
    });
    on('ovStrokeSlider', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; const v = Number(e.target.value) || 3; state.ovStyle.strokeWidth = v; if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${v}px`; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ strokeWidth: v }, false); });

    const bindPlainPaste = (edEl, onDone) => {
      if (!edEl) return;
      edEl.addEventListener('drop', (ev) => { ev.preventDefault(); const pt = (ev.dataTransfer && ev.dataTransfer.getData('text/plain')) || ''; if (pt) { edEl.appendChild(document.createTextNode(pt.replace(/\r\n?/g, '\n'))); if (typeof onDone === 'function') onDone(); } });
      edEl.addEventListener('paste', (ev) => {
        ev.preventDefault(); const plain = (ev.clipboardData && ev.clipboardData.getData('text/plain')) || ''; if (!plain) return;
        const clean = plain.replace(/\r\n?/g, '\n'); const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && edEl.contains(sel.getRangeAt(0).commonAncestorContainer)) {
          const rng = sel.getRangeAt(0); rng.deleteContents(); const frag = document.createDocumentFragment(); let lastN = null;
          clean.split('\n').forEach((pt, idx) => { if (idx > 0) { const br = document.createElement('br'); frag.appendChild(br); lastN = br; } if (pt.length > 0) { const tn = document.createTextNode(pt); frag.appendChild(tn); lastN = tn; } });
          rng.insertNode(frag); if (lastN) { const nr = document.createRange(); nr.setStartAfter(lastN); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); }
        } else edEl.appendChild(document.createTextNode(clean));
        if (typeof onDone === 'function') onDone();
      });
    };
    const richEd = $('ovRichEditor');
    if (richEd) {
      richEd.addEventListener('compositionstart', () => { isComposing = true; });
      richEd.addEventListener('compositionend', () => { isComposing = false; const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null; if (sel && sel.kind === 'text') { const runs = extractRunsFromRichEl(richEd); if (runs.length) window.OverlayEditor.updateSelected({ runs }, false); } });
      richEd.addEventListener('input', () => { if (syncingOvUI || isComposing || !window.OverlayEditor) return; const sel = window.OverlayEditor.getSelected(); if (sel && sel.kind === 'text') { const runs = extractRunsFromRichEl(richEd); if (runs.map((r) => r.text).join('').trim()) window.OverlayEditor.updateSelected({ runs }, false); } });
      bindPlainPaste(richEd, () => { const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null; if (sel && sel.kind === 'text') { const runs = extractRunsFromRichEl(richEd); if (runs.map((r) => r.text).join('').trim()) window.OverlayEditor.updateSelected({ runs }, false); } });
    }
    on('btnOvAddText', 'click', () => {
      if (!ensureEditReady()) return;
      closeInlineEdit(true); const runs = extractRunsFromRichEl($('ovRichEditor'));
      if (!runs.map((r) => r.text).join('').trim()) { toast('넣을 문자를 입력해 주세요'); if ($('ovRichEditor')) $('ovRichEditor').focus(); return; }
      if (window.OverlayEditor.addText(runs, state.ovStyle)) { toast('문자 추가 완료 · 메인창 [T]로 자유 편집'); if ($('ovRichEditor')) { $('ovRichEditor').textContent = ''; $('ovRichEditor').blur(); } }
    });
    const inEd = $('ovInlineEditor');
    if (inEd) {
      inEd.addEventListener('compositionstart', () => { isComposing = true; });
      inEd.addEventListener('compositionend', () => { isComposing = false; commitInlineEditToItem(); });
      inEd.addEventListener('input', () => { if (!isComposing) commitInlineEditToItem(); });
      bindPlainPaste(inEd, () => commitInlineEditToItem());
    }
    on('btnInlineDone', 'click', () => closeInlineEdit(true));
    document.addEventListener('selectionchange', () => { const t = getActiveRichTarget(); if (t) captureRichRange(t); });
    on('btnInlineScope', 'click', () => {
      state.inlineScope = state.inlineScope === 'line' ? 'sel' : 'line';
      const b = $('btnInlineScope'); if (b) { b.textContent = state.inlineScope === 'line' ? '현재줄' : '선택'; b.classList.toggle('on', state.inlineScope === 'line'); }
      if (state.inlineScope === 'line') expandRangeToCurrentLine($('ovInlineEditor'));
      toast(state.inlineScope === 'line' ? '현재 줄 전체 스타일 적용 모드' : '선택 글자 구간 스타일 적용 모드');
    });
    on('btnInlineFont', 'click', () => {
      if (state.inlineScope === 'line') expandRangeToCurrentLine($('ovInlineEditor'));
      else captureRichRange($('ovInlineEditor'));
      openFontModal();
    });
    on('btnInlineDec', 'click', () => {
      if (!isUnlocked() || !state.inlineEditId || !window.OverlayEditor) return;
      if (adjustInlineSelectionSize(0.9)) return;
      commitInlineEditToItem(); const box = window.OverlayEditor.scaleItem(state.inlineEditId, 0.9); if (box) positionInlineBox(box);
    });
    on('btnInlineInc', 'click', () => {
      if (!isUnlocked() || !state.inlineEditId || !window.OverlayEditor) return;
      if (adjustInlineSelectionSize(1.12)) return;
      commitInlineEditToItem(); const box = window.OverlayEditor.scaleItem(state.inlineEditId, 1.12); if (box) positionInlineBox(box);
    });
    const inResize = $('ovInlineResize');
    if (inResize) {
      let rsDrag = null;
      inResize.addEventListener('pointerdown', (e) => { if (!isUnlocked() || !state.inlineEditId || !window.OverlayEditor) return; e.preventDefault(); e.stopPropagation(); try { inResize.setPointerCapture(e.pointerId); } catch (_) {} commitInlineEditToItem(); rsDrag = { pid: e.pointerId, lastX: e.clientX, lastY: e.clientY }; }, { passive: false });
      inResize.addEventListener('pointermove', (e) => { if (!rsDrag || e.pointerId !== rsDrag.pid || !state.inlineEditId || !window.OverlayEditor) return; e.preventDefault(); const delta = ((e.clientX - rsDrag.lastX) + (e.clientY - rsDrag.lastY)) * 0.5; if (Math.abs(delta) < 1.2) return; rsDrag.lastX = e.clientX; rsDrag.lastY = e.clientY; const box = window.OverlayEditor.scaleItem(state.inlineEditId, Math.max(0.92, Math.min(1.09, 1 + delta * 0.0065))); if (box) positionInlineBox(box); }, { passive: false });
      const endRs = (e) => { if (rsDrag && e.pointerId === rsDrag.pid) rsDrag = null; };
      inResize.addEventListener('pointerup', endRs); inResize.addEventListener('pointercancel', endRs);
    }

    on('btnOvFontPopup', 'click', openFontModal); on('btnCloseFontModal', 'click', closeFontModal);
    on('fontModal', 'click', (e) => { if (e.target === $('fontModal')) closeFontModal(); });
    on('fontModalBody', 'click', (e) => {
      const btn = e.target.closest('.font-opt-btn'); if (!btn || !isUnlocked()) return;
      const fam = btn.dataset.fam; state.ovStyle.fontFamily = fam; if ($('ovFontCurLabel')) $('ovFontCurLabel').textContent = getFontLabelByFam(fam); closeFontModal();
      if (window.ProStudio && window.ProStudio.loadFontLazy) window.ProStudio.loadFontLazy(fam);
      const targetEl = getActiveRichTarget();
      if (state.inlineEditId && state.inlineScope === 'line') expandRangeToCurrentLine(targetEl);
      if (targetEl && savedRichRange) {
        const s = window.getSelection(); if (s) { s.removeAllRanges(); s.addRange(savedRichRange); }
        applyStyleToRichSelection(targetEl, { fontFamily: fam }, state.inlineEditId ? 240 : 0);
        if (state.inlineEditId) commitInlineEditToItem(); else if (window.OverlayEditor) { const sel = window.OverlayEditor.getSelected(); if (sel && sel.kind === 'text') window.OverlayEditor.updateSelected({ runs: extractRunsFromRichEl(targetEl) }, true); }
      } else if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fontFamily: fam }, true);
    });
    on('ovTextBold', 'click', () => {
      if (!isUnlocked()) return; state.ovStyle.bold = !state.ovStyle.bold; syncOvBoldBtnUI(state.ovStyle.bold);
      const targetEl = getActiveRichTarget();
      if (targetEl && document.activeElement === targetEl) { applyStyleToRichSelection(targetEl, { bold: state.ovStyle.bold }, state.inlineEditId ? 240 : 0); if (state.inlineEditId) commitInlineEditToItem(); return; }
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bold: state.ovStyle.bold }, true);
    });
    on('ovTextBg', 'click', () => {
      if (!isUnlocked()) return; const order = ['pill', 'stroke', 'none'], next = order[(order.indexOf(state.ovStyle.bgStyle) + 1) % order.length];
      state.ovStyle.bgStyle = next; syncOvBgBtnUI(next); if (window.OverlayEditor) window.OverlayEditor.updateSelected({ bgStyle: next }, true);
    });
    on('ovFontSizeSlider', 'input', (e) => {
      if (!isUnlocked() || syncingOvUI) return; const v = Math.max(5, Math.min(50, Number(e.target.value) || 20));
      state.ovStyle.fontSize = v; if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = String(v);
      const targetEl = getActiveRichTarget();
      if (targetEl && document.activeElement === targetEl) { applyStyleToRichSelection(targetEl, { fontSize: v }, state.inlineEditId ? 240 : 0); if (state.inlineEditId) commitInlineEditToItem(); return; }
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fontSize: v }, false);
    });

    on('ovBorderGrid', 'click', (e) => {
      const b = e.target.closest('.ov-border-btn'); if (!b || !ensureEditReady()) return;
      const st = b.dataset.border || 'none';
      const w = (st === 'round') ? Math.max(12, Math.min(50, state.ovStyle.borderWidth < 8 ? 16 : state.ovStyle.borderWidth)) : Math.max(2, Math.min(24, state.ovStyle.borderWidth));
      const defaultCol = (st === 'whiteFrame') ? '#ffffff' : state.ovStyle.color;
      window.OverlayEditor.setBorder({ style: st, color: defaultCol, width: w }, true);
      syncOvColorUI(defaultCol); toast(st === 'round' ? '사진 4각 라운드 적용 (슬라이더로 둥글기 조절)' : `이미지 테두리: ${BORDER_NAMES[st] || st}`);
    });
    on('ovBorderWidthSlider', 'input', (e) => {
      if (!ensureEditReady()) return; const v = Number(e.target.value) || 6; state.ovStyle.borderWidth = v;
      if ($('ovBorderWidthVal')) $('ovBorderWidthVal').textContent = state.ovStyle.borderStyle === 'round' ? `${v}%` : `${v}px`;
      window.OverlayEditor.setBorder({ width: v }, false);
    });

    on('fltToneGrid', 'click', (e) => {
      const b = e.target.closest('.flt-btn'); if (!b || !ensureEditReady()) return;
      const cur = window.OverlayEditor.getFilter();
      window.OverlayEditor.setFilter({ tone: cur.tone === b.dataset.tone ? 'none' : b.dataset.tone }, true);
    });
    on('btnFltToneReset', 'click', () => { if (ensureEditReady()) window.OverlayEditor.setFilter({ tone: 'none' }, true); });
    on('fltBwDirRow', 'click', (e) => { const b = e.target.closest('.flt-mini'); if (b && ensureEditReady()) window.OverlayEditor.setFilter({ bwDir: b.dataset.bwdir }, true); });
    on('fltToneAmt', 'input', (e) => { if (!ensureEditReady()) return; const v = Number(e.target.value) || 0; if ($('fltToneAmtVal')) $('fltToneAmtVal').textContent = v + '%'; window.OverlayEditor.setFilter({ toneAmt: v }, false); });
    on('fltGrain', 'input', (e) => { if (!ensureEditReady()) return; const v = Number(e.target.value) || 0; if ($('fltGrainVal')) $('fltGrainVal').textContent = v + '%'; window.OverlayEditor.setFilter({ grain: v }, false); });
    on('fltBlur', 'input', (e) => { if (!ensureEditReady()) return; const v = Number(e.target.value) || 0; if ($('fltBlurVal')) $('fltBlurVal').textContent = v + '%'; window.OverlayEditor.setFilter({ blur: v }, false); });
    on('fltVignette', 'input', (e) => { if (!ensureEditReady()) return; const v = Number(e.target.value) || 0; if ($('fltVignetteVal')) $('fltVignetteVal').textContent = v + '%'; window.OverlayEditor.setFilter({ vignette: v }, false); });
    on('fltDecorGrid', 'click', (e) => { const b = e.target.closest('.flt-btn'); if (b && ensureEditReady()) window.OverlayEditor.setFilter({ decor: b.dataset.decor }, true); });
    on('fltCurlRow', 'click', (e) => { const b = e.target.closest('.flt-mini'); if (b && ensureEditReady()) window.OverlayEditor.setFilter({ curlCorner: b.dataset.curl }, true); });
    on('fltDecorAmt', 'input', (e) => { if (!ensureEditReady()) return; const v = Number(e.target.value) || 0; if ($('fltDecorAmtVal')) $('fltDecorAmtVal').textContent = v + '%'; window.OverlayEditor.setFilter({ decorAmt: v }, false); });

    const applyColorChange = (col, recordUndo) => {
      syncOvColorUI(col); if (state.ovStyle.tab === 'border' && window.OverlayEditor && getEditPhoto()) { window.OverlayEditor.setBorder({ color: col }, recordUndo); return; }
      const targetEl = getActiveRichTarget();
      if (state.inlineEditId) { if (state.inlineScope === 'line') expandRangeToCurrentLine(targetEl); else if (savedRichRange && targetEl && targetEl.contains(savedRichRange.commonAncestorContainer)) { const s = window.getSelection(); if (s) { s.removeAllRanges(); s.addRange(savedRichRange.cloneRange()); } } }
      if (targetEl && (document.activeElement === targetEl || state.inlineEditId)) {
        applyStyleToRichSelection(targetEl, { color: col }, state.inlineEditId ? 240 : 0);
        if (state.inlineEditId) commitInlineEditToItem(); else if (window.OverlayEditor) { const sel = window.OverlayEditor.getSelected(); if (sel && sel.kind === 'text') window.OverlayEditor.updateSelected({ runs: extractRunsFromRichEl(targetEl) }, recordUndo); }
        return;
      }
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ color: col }, recordUndo);
    };
    on('ovColorPalette', 'click', (e) => { const sw = e.target.closest('.ov-swatch'); if (sw && isUnlocked()) applyColorChange(sw.dataset.color, true); });
    /* PICBOX_PROCOLOR_V210 */
    on('ovColorPicker', 'click', (e) => { if (window.ProStudio && window.ProStudio.openColorPicker) { e.preventDefault(); e.stopPropagation(); if (!isUnlocked()) return; window.ProStudio.openColorPicker(state.ovStyle.color, (hx) => applyColorChange(hx, true)); } });
    on('ovPickerWrap', 'click', (e) => { if (window.ProStudio && window.ProStudio.openColorPicker) { e.preventDefault(); if (!isUnlocked()) return; window.ProStudio.openColorPicker(state.ovStyle.color, (hx) => applyColorChange(hx, true)); } });
    on('ovColorPicker', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; applyColorChange(e.target.value, false); });
    on('btnOvExpand', 'click', () => { if (!isUnlocked()) return; const st = $('ovStage'), b = $('btnOvExpand'); if (!st || !b) return; const big = st.classList.toggle('expanded'); b.textContent = big ? '기본⤡' : '크게⤢'; b.classList.toggle('on', big); if (window.OverlayEditor && window.OverlayEditor.forceResize) setTimeout(() => window.OverlayEditor.forceResize(), 230); });
    on('ovOpacitySlider', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; const v = Number(e.target.value) || 100; state.ovStyle.opacity = v; if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${v}%`; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ opacity: v }, false); });

    on('btnOvCompare', 'click', () => { if (!ensureEditReady()) return; closeInlineEdit(true); const onCmp = window.OverlayEditor.setCompareOrig(!window.OverlayEditor.getCompareOrig()); syncOverlayButtons(); toast(onCmp ? '원본 사진 비교 중 (다시 누르면 편집 복귀)' : '편집 결과로 복귀'); });
    on('btnOvUndo', 'click', () => { if (ensureEditReady()) { closeInlineEdit(false); window.OverlayEditor.undo(); if (window.ProStudio) window.ProStudio.refresh(); } });
    on('btnOvRedo', 'click', () => { if (ensureEditReady()) { closeInlineEdit(false); window.OverlayEditor.redo(); if (window.ProStudio) window.ProStudio.refresh(); } });
    on('btnOvDel', 'click', () => { if (ensureEditReady()) { closeInlineEdit(false); window.OverlayEditor.deleteSelected(); } });
    on('btnOvClear', 'click', () => { if (!ensureEditReady()) return; closeInlineEdit(false); window.OverlayEditor.clearAll(); toast('도형·문자·테두리·필터 전체 초기화'); });

    /* === Card 5: 작업완료 사진 그리드 토글 · 롱프레스 확대모달 · 전체선택 === */
    on('btnPvToggleAll', 'click', () => {
      const workedIds = getWorkedIndices();
      if (!isUnlocked() || !workedIds.length) return;
      const allOn = getSelectedIndices().length === workedIds.length;
      workedIds.forEach((i) => { state.photos[i].selected = !allOn; state.photos[i].userSelOverride = true; });
      renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx);
      toast(allOn ? '전체 선택 해제됨' : `작업 사진 ${workedIds.length}장 전체 선택`);
    });
    on('btnClosePvZoom', 'click', closePvZoomModal);
    on('pvZoomModal', 'click', (e) => { if (e.target === $('pvZoomModal')) closePvZoomModal(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePvZoomModal(); });

    const pvGridEl = $('pvThumbGrid');
    if (pvGridEl) {
      let lpTimer = null, lpFired = false, lpMoved = false, lpStartX = 0, lpStartY = 0, lpIdx = -1;
      pvGridEl.addEventListener('pointerdown', (e) => {
        if (!isUnlocked()) return;
        const btn = e.target.closest('.pv-th-item'); if (!btn) return;
        lpIdx = Number(btn.dataset.idx); lpFired = false; lpMoved = false;
        lpStartX = e.clientX; lpStartY = e.clientY;
        clearTimeout(lpTimer);
        lpTimer = setTimeout(() => {
          if (!lpMoved && lpIdx >= 0 && state.photos[lpIdx]) {
            lpFired = true;
            if (navigator.vibrate) { try { navigator.vibrate(15); } catch (_) {} }
            state.pvViewIdx = lpIdx; renderPreviewGrid(); renderPreviewMetaAndSmart(lpIdx);
            openPvZoomModal(lpIdx);
          }
        }, 450);
      });
      pvGridEl.addEventListener('pointermove', (e) => {
        if (lpIdx < 0) return;
        if (Math.hypot(e.clientX - lpStartX, e.clientY - lpStartY) > 8) { lpMoved = true; clearTimeout(lpTimer); }
      });
      const endPvPtr = () => {
        clearTimeout(lpTimer);
        if (lpIdx >= 0 && !lpFired && !lpMoved && state.photos[lpIdx]) {
          const ph = state.photos[lpIdx];
          ph.selected = (ph.selected === false);
          ph.userSelOverride = true;
          state.pvViewIdx = lpIdx;
          renderPreviewGrid(); renderPreviewMetaAndSmart(lpIdx);
        }
        lpIdx = -1; lpFired = false; lpMoved = false;
      };
      pvGridEl.addEventListener('pointerup', endPvPtr);
      pvGridEl.addEventListener('pointercancel', () => { clearTimeout(lpTimer); lpIdx = -1; lpFired = false; lpMoved = false; });
    }
    const singlePvEl = $('previewImg');
    if (singlePvEl) {
      let sLp = null;
      singlePvEl.addEventListener('pointerdown', () => { clearTimeout(sLp); sLp = setTimeout(() => { const wk = getWorkedIndices(); if (wk.length === 1) openPvZoomModal(wk[0]); }, 450); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => singlePvEl.addEventListener(ev, () => clearTimeout(sLp)));
    }

    function closeSaveOptModal() {
      const m = $('saveOptModal'); if (!m) return;
      m.classList.add('hidden'); m.setAttribute('aria-hidden', 'true');
    }
    function openSaveOptModal() {
      const selCnt = getSelectedIndices().length;
      if ($('saveOptTitle')) $('saveOptTitle').textContent = '저장 · 공유 방식 선택 (' + selCnt + '장)';
      if ($('saveOptSub')) $('saveOptSub').textContent = selCnt > 1 ? ('편집된 ' + selCnt + '장의 저장 또는 공유 방식을 선택하세요') : '편집된 1장의 저장 또는 공유 방식을 선택하세요';
      if ($('saveModeFileDesc')) $('saveModeFileDesc').textContent = selCnt > 1 ? 'ZIP 또는 통합 PDF/GIF 1개 파일로 저장' : '지정한 포맷 단일 파일로 저장';
      const m = $('saveOptModal'); if (m) { m.classList.remove('hidden'); m.setAttribute('aria-hidden', 'false'); }
    }

    async function buildIndividualImageFiles() {
      saveCurrentCropData();
      const selIndices = getSelectedIndices();
      if (window.ProStudio && window.ProStudio.ensureFontsReady) { const allOv = []; selIndices.forEach((si) => { if (state.photos[si] && Array.isArray(state.photos[si].overlays)) allOv.push(...state.photos[si].overlays); }); await window.ProStudio.ensureFontsReady(allOv); }
      const total = selIndices.length, out = [];
      for (let i = 0; i < total; i++) {
        const idx = selIndices[i], ph = state.photos[idx], opts = getPhotoOpts(ph);
        if ($('statusText')) $('statusText').textContent = '개별 이미지 변환 (' + (i + 1) + '/' + total + ')…';
        await nextTick();
        const c = await renderOnePhotoCanvas(idx); if (!c) continue;
        try {
          const imgFmt = (opts.fmt === 'png' || opts.fmt === 'gif') ? opts.fmt : 'jpg';
          const blob = imgFmt === 'gif'
            ? window.ImageConverter.toGifBlob([c], 0)
            : await window.ImageConverter.toRasterBlob(c, imgFmt, opts.dpi, opts.maxKb);
          const fn = makeFileName(idx, total, Object.assign({}, opts, { fmt: imgFmt }));
          out.push({ name: fn, blob });
        } finally { c.width = 0; c.height = 0; }
      }
      return out;
    }

    async function runSaveAction(mode) {
      closeSaveOptModal();
      if ($('btnQuickSave')) $('btnQuickSave').disabled = true;
      try {
        if (mode === 'file') {
          const files = await buildFinalFiles(); if (!files || !files.length) return;
          if (files.length === 1) {
            await saveViaPickerOrDownload(files[0].blob, files[0].name);
            if ($('statusText')) $('statusText').textContent = '파일 저장 완료';
          } else {
            if ($('statusText')) $('statusText').textContent = 'ZIP 압축 중 (' + files.length + '장)…'; await nextTick();
            const zip = await window.ImageConverter.toZipBlob(files);
            await saveViaPickerOrDownload(zip, '사진변환_' + files.length + '장.zip');
            if ($('statusText')) $('statusText').textContent = '통합 파일 저장 완료';
          }
        } else if (mode === 'each') {
          const files = await buildIndividualImageFiles(); if (!files || !files.length) return;
          if (files.length === 1) {
            await saveViaPickerOrDownload(files[0].blob, files[0].name);
            if ($('statusText')) $('statusText').textContent = '이미지 저장 완료';
          } else {
            const isMobile = /iphone|ipad|ipod|android/i.test(navigator.userAgent);
            if (!isMobile && window.showDirectoryPicker) {
              try {
                const dh = await window.showDirectoryPicker({ mode: 'readwrite' });
                for (let i = 0; i < files.length; i++) {
                  if ($('statusText')) $('statusText').textContent = '폴더 저장 중 (' + (i + 1) + '/' + files.length + ')…';
                  const fh = await dh.getFileHandle(files[i].name, { create: true });
                  const wr = await fh.createWritable(); await wr.write(files[i].blob); await wr.close();
                }
                if ($('statusText')) $('statusText').textContent = '개별 이미지 ' + files.length + '장 저장 완료';
                toast('선택 폴더에 ' + files.length + '장 각각 저장 완료');
                return;
              } catch (e) { if (e && e.name === 'AbortError') return; }
            }
            for (let i = 0; i < files.length; i++) {
              if ($('statusText')) $('statusText').textContent = '개별 저장 중 (' + (i + 1) + '/' + files.length + ')…';
              triggerDownload(files[i].blob, files[i].name);
              await new Promise((r) => setTimeout(r, 280));
            }
            if ($('statusText')) $('statusText').textContent = '개별 이미지 ' + files.length + '장 저장 완료';
            toast('이미지 ' + files.length + '장 각각 저장 완료');
          }
        } else if (mode === 'kakao') {
          const files = await buildIndividualImageFiles(); if (!files || !files.length) return;
          const shared = await runOsShare(files);
          if (shared) {
            if ($('statusText')) $('statusText').textContent = '카톡/공유 전송 완료';
          } else {
            toast('PC에서는 저장된 이미지를 카톡 대화창으로 드래그해 전송하세요');
            if (files.length === 1) await saveViaPickerOrDownload(files[0].blob, files[0].name);
            else {
              const zip = await window.ImageConverter.toZipBlob(files);
              await saveViaPickerOrDownload(zip, '카톡전송용_' + files.length + '장.zip');
            }
            if ($('statusText')) $('statusText').textContent = '공유용 파일 저장 완료';
          }
        }
      } catch (err) {
        toast(err && err.message === 'ULTRA_RES_BLOCKED' ? '초고해상도 차단으로 저장 취소' : '저장·공유 중 오류 발생');
      } finally {
        if (state.lastResult) state.lastResult.files = null;
        enforceMobileLimits(true);
      }
    }

    on('btnSaveModeFile', 'click', () => runSaveAction('file'));
    on('btnSaveModeEach', 'click', () => runSaveAction('each'));
    on('btnSaveModeKakao', 'click', () => runSaveAction('kakao'));
    on('btnCloseSaveOpt', 'click', closeSaveOptModal);
    on('saveOptModal', 'click', (e) => { if (e.target === $('saveOptModal')) closeSaveOptModal(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSaveOptModal(); });
    window.addEventListener('app:logout', closeSaveOptModal);

    on('btnQuickSave', 'click', () => {
      if (!isUnlocked() || !getWorkedIndices().length) { toast('03 또는 04에서 작업한 사진이 없습니다'); return; }
      if (state.dimBlocked) { toast('모바일 초고해상도 차단 상태 (4096px / 8.3MP 이하 필요)'); return; }
      if (state.overCount) { toast('모바일 한도 초과 · ' + (state.photos.length - state.maxPhotos) + '장 삭제 후 저장하세요'); return; }
      if (!getSelectedIndices().length) { toast('저장할 사진을 1장 이상 선택해 주세요'); return; }
      openSaveOptModal();
    });
  });
})();
