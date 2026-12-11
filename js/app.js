(function () {
  window.__PICEDIT_VER = '1.6.0'; window.__PICBOX_VER = '1.8.0';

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

  const defFilter = () => (window.FilterEngine ? window.FilterEngine.defaultConfig() : { tone: "none", toneAmt: 75, bwDir: "all", grain: 0, blur: 0, vignette: 0, decor: "none", curlCorner: "br", decorAmt: 35 });

  const state = {
    mode: 'id', presetId: 'passport', fmt: 'jpg', dpi: 300, maxKb: 0,
    pdfMode: 'fit', gifMode: 'single', swapped: false, userDimsDirty: false,
    adjMode: 'zoom', curZoom: 1, curRot: 0, maxPhotos: 30, dimBlocked: false, overCount: false,
    photos: [], activeIdx: -1, pvViewIdx: -1, lastResult: null, openAcc: null, inlineEditId: null,
    ovStyle: {
      tab: 'shape', fltSub: 'tone', color: '#ef4444', strokeWidth: 3, fill: false,
      fontFamily: "'Noto Sans KR', sans-serif", fontSize: 20, bold: true,
      bgStyle: 'stroke', opacity: 100, borderStyle: 'none', borderWidth: 6
    }
  };

  const $ = (id) => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const isUnlocked = () => !!(window.AppGate && typeof window.AppGate.isUnlocked === 'function' && window.AppGate.isUnlocked());
  const toast = (msg) => { if (window.AppGate && typeof window.AppGate.toast === 'function') window.AppGate.toast(msg); };
  const getLimits = () => (window.ImageConverter && window.ImageConverter.MOBILE_LIMITS) || { MAX_OUT_DIM: 4096, MAX_OUT_PIXELS: 8300000, MAX_PHOTOS_ABS: 30 };
  const nextTick = () => new Promise((r) => setTimeout(r, 0));

  let previewTimer = null, pvBatchSeq = 0, customLockRatio = 413 / 531, syncingCustom = false, syncingOvUI = false, openDd = null, isComposing = false, savedRichRange = null;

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
    if (next === '3' && window.CropSnapEngine && window.CropSnapEngine.forceResize) {
      requestAnimationFrame(() => window.CropSnapEngine.forceResize());
      setTimeout(() => { if (state.openAcc === '3') window.CropSnapEngine.forceResize(); }, 280);
    } else if (next === '4' && window.OverlayEditor) {
      const sync4 = () => { if (state.openAcc !== '4') return; if (window.OverlayEditor.forceResize) window.OverlayEditor.forceResize(); if (state.activeIdx >= 0) updateLivePreview(false); };
      requestAnimationFrame(sync4);
      setTimeout(() => { if (state.openAcc === '4' && window.OverlayEditor.forceResize) window.OverlayEditor.forceResize(); }, 280);
    } else if (next === '5' && state.photos.length > 0) {
      requestAnimationFrame(() => { renderPreviewGrid(); ensureAllPreviews(); });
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
    for (let g = 0; g < FONT_GROUPS.length; g++) { const f = FONT_GROUPS[g].items.find((x) => x.fam === fam); if (f) return f.name; }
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
      if (!node) return; if (node.nodeType === 3) { pushSeg(node.nodeValue || "", curSt); return; }
      if (node.nodeType !== 1) return; if (node.tagName === "BR") { pushSeg("\n", curSt); return; }
      if ((node.tagName === "DIV" || node.tagName === "P") && !isFirst && runs.length > 0 && !runs[runs.length - 1].text.endsWith("\n")) pushSeg("\n", curSt);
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
    sp.style.fontSize = (previewScale ? Math.max(9, Math.min(34, Math.round((st.sizeRatio || 0.1) * previewScale))) : Math.max(11, Math.min(20, Math.round((st.sizeRatio || 0.1) * 140)))) + 'px';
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
    FONT_GROUPS.forEach((grp) => {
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
    if (it.kind === 'text') { window.OverlayEditor.updateItem(it.id, { runs }, false); renderRunsToRichEl($('ovRichEditor'), runs, '', 0); } else window.OverlayEditor.updateItem(it.id, { innerRuns: runs }, false);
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
    if ($('ovFlowWrap')) $('ovFlowWrap').dataset.activeTab = state.ovStyle.tab;
    if ($('ovCommonStepLbl')) {
      const map = { shape: '색상 · 채움 · 굵기 · 투명도', text: '문자 색상 · 투명도', border: '테두리 색상 선택', filter: '' };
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

  function syncOverlayButtons() {
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null;
    const list = (ph && Array.isArray(ph.overlays)) ? ph.overlays : [];
    const hasBorder = ph && ph.frameBorder && ph.frameBorder.style && ph.frameBorder.style !== 'none';
    const hasFlt = ph && window.FilterEngine && window.FilterEngine.hasActive(ph.filterCfg);
    const sel = window.OverlayEditor ? window.OverlayEditor.getSelected() : null;
    const hasAny = list.length > 0 || hasBorder || hasFlt;
    if ($('btnOvCompare')) { $('btnOvCompare').disabled = !ph || !hasAny; $('btnOvCompare').classList.toggle('on', !!(window.OverlayEditor && window.OverlayEditor.getCompareOrig && window.OverlayEditor.getCompareOrig())); }
    if ($('btnOvUndo')) $('btnOvUndo').disabled = !(window.OverlayEditor && window.OverlayEditor.canUndo());
    if ($('btnOvRedo')) $('btnOvRedo').disabled = !(window.OverlayEditor && window.OverlayEditor.canRedo && window.OverlayEditor.canRedo());
    if ($('btnOvDel')) $('btnOvDel').disabled = !sel;
    if ($('btnOvClear')) $('btnOvClear').disabled = !hasAny;
    if ($('btnOvAddText')) $('btnOvAddText').textContent = (sel && sel.kind === 'text') ? '새로추가' : '+ 추가';
  }

  function syncOverlayControlsFromItem(sel) {
    syncOverlayButtons(); if (!sel) return; syncingOvUI = true;
    syncOvColorUI(sel.color || '#ef4444');
    state.ovStyle.opacity = sel.opacity != null ? sel.opacity : 100;
    if ($('ovOpacitySlider')) $('ovOpacitySlider').value = String(state.ovStyle.opacity);
    if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${state.ovStyle.opacity}%`;
    if (sel.kind === 'shape') {
      setOvTab('shape'); state.ovStyle.fill = !!sel.fill; state.ovStyle.strokeWidth = sel.strokeWidth || 3;
      if ($('ovShapeFill')) $('ovShapeFill').checked = state.ovStyle.fill;
      if ($('ovStrokeSlider')) $('ovStrokeSlider').value = String(state.ovStyle.strokeWidth);
      if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${state.ovStyle.strokeWidth}px`;
      const sg = $('ovShapeGrid'); if (sg) sg.querySelectorAll('.ov-shape-btn').forEach((b) => b.classList.toggle('active', b.dataset.shape === sel.shape));
    } else if (sel.kind === 'text') {
      setOvTab('text'); state.ovStyle.fontFamily = sel.fontFamily || "'Noto Sans KR', sans-serif";
      state.ovStyle.fontSize = Math.max(5, Math.min(50, Math.round((sel.fontRatio || 0.1) * 200)));
      state.ovStyle.bold = !!sel.bold; state.ovStyle.bgStyle = sel.bgStyle || 'stroke';
      if ($('ovFontCurLabel')) $('ovFontCurLabel').textContent = getFontLabelByFam(state.ovStyle.fontFamily);
      if ($('ovFontSizeSlider')) $('ovFontSizeSlider').value = String(state.ovStyle.fontSize);
      if ($('ovFontSizeVal')) $('ovFontSizeVal').textContent = String(state.ovStyle.fontSize);
      syncOvBoldBtnUI(state.ovStyle.bold); syncOvBgBtnUI(state.ovStyle.bgStyle);
      if (document.activeElement !== $('ovRichEditor')) renderRunsToRichEl($('ovRichEditor'), sel.runs, sel.text || '', 0);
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
  function syncCropFrameMeta() {
    if (!window.CropSnapEngine || !window.CropSnapEngine.setFrameMeta) return;
    const ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null, opts = ph ? getPhotoOpts(ph) : snapshotOpts(), dims = getTargetDims(ph, opts);
    window.CropSnapEngine.setFrameMeta({ title: ($('customFree') && $('customFree').checked) ? `${dims.p.name}(자유)` : dims.p.name, mmW: dims.mmW, mmH: dims.mmH, targetW: dims.w, targetH: dims.h, dpi: opts.dpi });
  }

  function enforceMobileLimits(silent) {
    const p = getPreset(), ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null, dpiGrp = $('dpiGroup');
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
    const p = getPreset(), ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null, dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    const ratioTag = ($('customFree') && $('customFree').checked) ? '-자유' : '';
    const extraFmt = state.fmt === 'pdf' ? `(${state.pdfMode})` : (state.fmt === 'gif' ? `(${state.gifMode === 'single' ? '개별' : '움짤'})` : '');
    if ($('sumCard1')) {
      const s1 = $('sumCard1');
      if (state.dimBlocked) { s1.textContent = `차단: ${dims.w}×${dims.h}px (모바일 80% 상한 4096px / 8.3MP 초과)`; s1.classList.add('warn'); }
      else { s1.textContent = `${MODE_LABELS[state.mode] || '증명'}-${p.name}(${dims.w}×${dims.h}${ratioTag})-${state.fmt}${extraFmt}-${state.dpi}dpi-${formatKbLabel(state.maxKb)}`; s1.classList.remove('warn'); }
    }
    if ($('sumCard2')) {
      const s2 = $('sumCard2');
      if (state.overCount) { s2.textContent = `모바일 한도 초과(${state.photos.length}/${state.maxPhotos}장) · ${state.photos.length - state.maxPhotos}장 삭제 권장`; s2.classList.add('warn'); }
      else if (!ph) { s2.textContent = `사진 없음 (현재 설정 최대 ${state.maxPhotos}장 불러오기 가능)`; s2.classList.remove('warn'); }
      else { const ap = getPhotoOpts(ph), pd = snapshotOpts(); s2.textContent = `${state.photos.length}/${state.maxPhotos}장(추가 ${Math.max(0, state.maxPhotos - state.photos.length)}장) · ${state.activeIdx + 1}번(${optsSummary(ap)})${!isSameOpts(ap, pd) ? ` ▶ 대기:${optsSummary(pd)}` : ''}`; s2.classList.remove('warn'); }
    }
    if ($('sumCard3')) {
      const snapTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSnap()) ? '자석OFF' : '자석ON', smartTxt = (window.CropSnapEngine && !window.CropSnapEngine.getSmartLines()) ? '기본선' : '지능선ON', gmTxt = (window.CropSnapEngine && window.CropSnapEngine.getGuideMode() === 'grid') ? '3분할' : '얼굴선';
      $('sumCard3').textContent = `${FRAME_LABELS[p.id] || p.name}(${dims.w}×${dims.h}) · 확대 ${Math.round(state.curZoom * 100)}% · 회전 ${state.curRot.toFixed(1)}° · ${snapTxt} · ${smartTxt} · ${gmTxt}`;
    }
    if ($('sumCard4')) {
      const ovs = (ph && Array.isArray(ph.overlays)) ? ph.overlays : [];
      const fltTxt = (ph && window.FilterEngine) ? window.FilterEngine.summarize(ph.filterCfg) : '필터 원본';
      $('sumCard4').textContent = ph ? `도형 ${ovs.filter((x) => x.kind === 'shape').length} · 문자 ${ovs.filter((x) => x.kind === 'text').length} · 테두리 ${BORDER_NAMES[(ph.frameBorder && ph.frameBorder.style) || 'none'] || '없음'} · ${fltTxt}` : '사진 선택 후 도형·문자·테두리·필터 가능';
    }
    if ($('sumCard5')) {
      const selCnt = getSelectedIndices().length;
      const mDim = $('metaDim') ? $('metaDim').textContent : '-', mSize = $('metaSize') ? $('metaSize').textContent : '-', mName = $('metaName') ? $('metaName').textContent : '-';
      if (state.photos.length > 1) {
        const totTxt = $('metaTotal') ? $('metaTotal').textContent : '-';
        $('sumCard5').textContent = `선택 ${selCnt}/${state.photos.length}장 · 합계 ${totTxt} · 보기(${state.pvViewIdx >= 0 ? state.pvViewIdx + 1 : 1}번: ${mDim.replace(/\s+/g, '')})`;
      } else {
        $('sumCard5').textContent = (ph && mName !== '-') ? `${mDim.replace(/\s+/g, '')} · ${mSize} · ${mName}` : '미리보기 대기 중';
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
  function syncCropFrames(keepTransform, focusOn) { renderCropFrameBar(); if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, !!keepTransform, focusOn); syncCropFrameMeta(); updateFramesToggleBtn(); }
  function resolveSnapModeForPreset(p) { return (p && p.snapMode) ? p.snapMode : (state.mode === 'object' ? 'object' : (state.mode === 'landscape' ? 'landscape' : 'portrait')); }

  function switchPresetInPlace(presetId) {
    if (!isUnlocked()) return; const target = getPresets().find((p) => p.id === presetId); if (!target) return;
    state.presetId = target.id; if ($('customFree') && $('customFree').checked) $('customFree').checked = false;
    syncInputsFromPreset(true); enforceMobileLimits(false);
    const gm = target.guide || (target.isId ? 'face' : 'grid');
    if (window.CropSnapEngine) { window.CropSnapEngine.setGuideMode(gm); if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(target)); }
    if ($('btnGuideToggle')) $('btnGuideToggle').textContent = gm === 'face' ? '얼굴선' : '3분할';
    renderPresets(); renderSlots(); renderCropFrameBar();
    const ph = state.photos[state.activeIdx], dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (window.CropSnapEngine && window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true, true);
    syncCropFrameMeta(); updateFramesToggleBtn();
    if (ph) { clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 90); toast(`${target.name} (${dims.w}×${dims.h}) 집중 확대`); }
  }

  function syncInputsFromPreset(forceResetDirty) {
    const dims = computeRawPresetDims(getPreset(), state.dpi, state.photos[state.activeIdx], state.swapped);
    if (forceResetDirty) state.userDimsDirty = false; syncingCustom = true; if ($('customW')) $('customW').value = String(dims.w); if ($('customH')) $('customH').value = String(dims.h); syncingCustom = false; customLockRatio = dims.w / dims.h;
  }
  function getActiveBaseRatio() {
    const p = getPreset(), ph = state.photos[state.activeIdx]; if (p.id === 'custom') return (ph && ph.width > 0 && ph.height > 0) ? (state.swapped ? ph.height / ph.width : ph.width / ph.height) : (customLockRatio > 0 ? customLockRatio : 1);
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
    const total = state.photos.length, ph = state.activeIdx >= 0 ? state.photos[state.activeIdx] : null, btnOne = $('btnApplyOne'), btnAll = $('btnApplyAll');
    if (btnOne && btnAll) {
      btnOne.disabled = !ph || state.dimBlocked; btnAll.disabled = total === 0 || state.dimBlocked || state.overCount;
      btnOne.textContent = ph ? `선택적용(${state.activeIdx + 1}번)` : '선택적용'; btnAll.textContent = total > 0 ? `일괄적용(${total}장)` : '일괄적용';
      if (!ph || state.dimBlocked) { btnOne.classList.remove('pending'); btnAll.classList.remove('pending'); }
      else { const pd = snapshotOpts(); btnOne.classList.toggle('pending', !isSameOpts(getPhotoOpts(ph), pd)); btnAll.classList.toggle('pending', !state.overCount && state.photos.some((item) => !isSameOpts(getPhotoOpts(item), pd))); }
    }
    updateCardSummaries();
  }

  function renderPresets() {
    const box = $('presetList'); if (!box) return; box.textContent = '';
    const ph = state.photos[state.activeIdx], all = getPresets(), matched = all.filter((p) => p.mode === state.mode || p.mode === 'all');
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
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'slot-btn filled' + (i === state.activeIdx ? ' active' : ''); btn.dataset.idx = String(i); btn.style.backgroundImage = `url("${ph.thumbUrl || ph.safeUrl}")`;
        const info = document.createElement('div'); info.className = 'slot-info';
        const r1 = document.createElement('div'); r1.className = 'slot-row1';
        const nE = document.createElement('span'); nE.className = 'slot-num'; nE.textContent = String(i + 1);
        const eE = document.createElement('span'); eE.className = 'slot-ext'; eE.textContent = ph.origExt || getPhotoOpts(ph).fmt;
        r1.append(nE, eE); const r2 = document.createElement('div'); r2.className = 'slot-row2'; r2.textContent = formatFileBytes(ph.origBytes);
        info.append(r1, r2); btn.appendChild(info); slots.appendChild(btn);
      });
      const addBtn = document.createElement('button'); addBtn.type = 'button'; addBtn.className = 'slot-btn slot-add-box'; addBtn.dataset.action = 'add';
      const atLimit = state.dimBlocked || state.photos.length >= state.maxPhotos; addBtn.disabled = atLimit;
      const plus = document.createElement('span'); plus.className = 'slot-plus'; plus.textContent = atLimit ? '!' : '+';
      const lbl = document.createElement('span'); lbl.className = 'slot-add-lbl'; lbl.textContent = state.dimBlocked ? '화질초과' : (atLimit ? '한도도달' : '불러오기');
      addBtn.append(plus, lbl); slots.appendChild(addBtn);
    }
    if ($('photoCount')) { $('photoCount').textContent = `${state.photos.length} / ${state.maxPhotos}장`; $('photoCount').classList.toggle('over', state.overCount); }
    if ($('btnDelPhoto')) { $('btnDelPhoto').disabled = state.activeIdx < 0; $('btnDelPhoto').classList.toggle('suggest-del', state.overCount); }
    syncQuickSaveBtn();
    if ($('adjSlider')) $('adjSlider').disabled = state.activeIdx < 0; updateApplyUI();
  }

  function saveCurrentCropData() {
    closeInlineEdit(true);
    if (state.activeIdx >= 0 && state.photos[state.activeIdx]) {
      if (window.CropSnapEngine) { const d = window.CropSnapEngine.getData(); if (d) state.photos[state.activeIdx].cropData = d; }
      if (window.OverlayEditor) { state.photos[state.activeIdx].overlays = window.OverlayEditor.getItems(); state.photos[state.activeIdx].frameBorder = window.OverlayEditor.getBorder(); state.photos[state.activeIdx].filterCfg = window.OverlayEditor.getFilter(); }
    }
  }

  function selectPhoto(idx) {
    saveCurrentCropData(); state.activeIdx = idx; renderSlots(); const imgEl = $('cropImage'), emptyEl = $('cropEmpty');
    if (idx < 0 || !state.photos[idx]) {
      if (window.CropSnapEngine) window.CropSnapEngine.destroy();
      if (window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(null); window.OverlayEditor.loadState([], { style: 'none', color: '#ffffff', width: 6 }, defFilter()); }
      syncBorderUI({ style: 'none', color: '#ffffff', width: 6 }); syncFilterUI(defFilter());
      if ($('ovEmpty')) $('ovEmpty').classList.remove('hidden'); if (imgEl) { imgEl.classList.add('hidden'); imgEl.removeAttribute('src'); }
      if (emptyEl) emptyEl.classList.remove('hidden'); if ($('previewImg')) { $('previewImg').classList.add('hidden'); $('previewImg').removeAttribute('src'); }
      if ($('previewNone')) $('previewNone').classList.remove('hidden'); ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => { if ($(k)) $(k).textContent = '-'; });
      state.pvViewIdx = -1; renderPreviewGrid(); renderPreviewMetaAndSmart(-1);
      if ($('statusText')) $('statusText').textContent = '대기'; state.curZoom = 1; state.curRot = 0; syncAdjUI(); syncOverlayButtons(); updateCardSummaries(); return;
    }
    const ph = state.photos[idx], opts = getPhotoOpts(ph);
    if (!Array.isArray(ph.overlays)) ph.overlays = []; if (!ph.frameBorder) ph.frameBorder = { style: 'none', color: '#ffffff', width: 6 }; if (!ph.filterCfg) ph.filterCfg = defFilter();
    if (!state.userDimsDirty && (state.presetId === 'daily' || state.presetId === 'custom')) syncInputsFromPreset(false);
    enforceMobileLimits(true); const dims = getTargetDims(ph, opts); if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`;
    if (emptyEl) emptyEl.classList.add('hidden'); if ($('ovEmpty')) $('ovEmpty').classList.add('hidden'); if (imgEl) imgEl.src = ph.safeUrl;
    state.curRot = Number((ph.cropData && ph.cropData.rotate) || 0); state.curZoom = 1; syncAdjUI();
    if (window.OverlayEditor) window.OverlayEditor.loadState(ph.overlays, ph.frameBorder, ph.filterCfg);
    syncBorderUI(ph.frameBorder); syncFilterUI(ph.filterCfg); syncOverlayButtons(); updateCardSummaries();
    if (window.CropSnapEngine) {
      if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, false, false);
      syncCropFrameMeta(); updateFramesToggleBtn(); if (window.CropSnapEngine.setSnapMode) window.CropSnapEngine.setSnapMode(resolveSnapModeForPreset(getPreset()));
      window.CropSnapEngine.init(imgEl, dims.aspect, ph.cropData, (resetZoom, relZoom) => {
        if (resetZoom) state.curZoom = 1; else if (typeof relZoom === "number" && isFinite(relZoom)) state.curZoom = Math.max(0.2, Math.min(5, relZoom));
        syncAdjUI(); updateCardSummaries(); clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 140);
      }, ph.snapMap || null);
      if (!ph.snapMap && !ph._analyzing && window.CropSnapEngine.analyzeImage) {
        ph._analyzing = true;
        window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => { ph._analyzing = false; ph.snapMap = res; if (state.photos[state.activeIdx] === ph && window.CropSnapEngine.setSnapData) window.CropSnapEngine.setSnapData(res); });
      }
    }
  }

  function syncCropAspect() {
    const ph = state.photos[state.activeIdx], dims = getTargetDims(ph, ph ? getPhotoOpts(ph) : snapshotOpts());
    if ($('presetBadge')) $('presetBadge').textContent = `${dims.w}×${dims.h}`; syncCropFrameMeta(); updateCardSummaries();
    if (ph && window.CropSnapEngine) { if (window.CropSnapEngine.setPresetFrames) window.CropSnapEngine.setPresetFrames(getModeFrameSpecs(), state.presetId, true); window.CropSnapEngine.setAspectRatio(dims.aspect); clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(false), 140); }
  }

  function makeFileName(index, total, optsOverride) {
    const ph = state.photos[index] || state.photos[0], opts = optsOverride || getPhotoOpts(ph), p = getPreset(), dims = getTargetDims(ph, opts);
    const clean = p.name.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'picbox';
    return `${clean}_${dims.w}x${dims.h}_${opts.dpi}dpi${total > 1 ? `_${index + 1}` : ''}.${opts.fmt}`;
  }

  /* === PICBOX_V180_HELPERS === */
  function getSelectedIndices() {
    const list = [];
    for (let i = 0; i < state.photos.length; i++) if (state.photos[i] && state.photos[i].selected !== false) list.push(i);
    return list;
  }

  function syncQuickSaveBtn() {
    const btn = $('btnQuickSave'); if (!btn) return;
    const selCnt = getSelectedIndices().length;
    const total = state.photos.length;
    btn.disabled = !(total > 0 && selCnt > 0 && !state.dimBlocked && !state.overCount);
    if (total === 0) btn.textContent = '저장 및 공유하기';
    else if (selCnt === 0) btn.textContent = '사진을 선택하세요 (0장)';
    else if (total > 1) btn.textContent = `저장 및 공유하기 (${selCnt}장)`;
    else btn.textContent = '저장 및 공유하기';
  }

  function openPvZoomModal(idx) {
    if (!isUnlocked() || idx < 0 || !state.photos[idx]) return;
    const ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts);
    const modal = $('pvZoomModal'), img = $('pvZoomImg'), title = $('pvZoomTitle'), meta = $('pvZoomMeta');
    if (!modal || !img) return;
    img.src = ph.pvUrl || ph.safeUrl;
    if (title) title.textContent = `#${idx + 1}번 사진 미리보기 (${ph.selected !== false ? '선택됨' : '선택해제'})`;
    const sz = ph.pvBytes > 0 ? (ph.pvBytes / 1024).toFixed(1) + ' KB' : formatFileBytes(ph.origBytes);
    if (meta) meta.textContent = `${makeFileName(idx, state.photos.length, opts)} · ${dims.w}×${dims.h}px · ${sz}`;
    modal.classList.remove('hidden'); modal.setAttribute('aria-hidden', 'false');
  }
  function closePvZoomModal() {
    const modal = $('pvZoomModal'); if (!modal) return;
    modal.classList.add('hidden'); modal.setAttribute('aria-hidden', 'true');
  }

  function describePhotoEdits(ph) {
    if (!ph) return '원본';
    const tags = [];
    if (ph.cropData && ph.cropData.rotate) tags.push('회전' + Number(ph.cropData.rotate).toFixed(1) + '°');
    const ovs = Array.isArray(ph.overlays) ? ph.overlays : [];
    const shCnt = ovs.filter((x) => x.kind === 'shape').length;
    const txCnt = ovs.filter((x) => x.kind === 'text').length;
    if (shCnt) tags.push('도형' + shCnt);
    if (txCnt) tags.push('문자' + txCnt);
    if (ph.frameBorder && ph.frameBorder.style && ph.frameBorder.style !== 'none') tags.push(BORDER_NAMES[ph.frameBorder.style] || '테두리');
    if (window.FilterEngine && window.FilterEngine.hasActive(ph.filterCfg)) tags.push(window.FilterEngine.summarize(ph.filterCfg).replace('필터 ', ''));
    return tags.length ? tags.join(' · ') : '기본 크롭';
  }

  function renderPreviewMetaAndSmart(idx) {
    const total = state.photos.length;
    const selIds = getSelectedIndices();
    const viewIdx = (idx >= 0 && idx < total) ? idx : (state.activeIdx >= 0 ? state.activeIdx : (total > 0 ? 0 : -1));
    state.pvViewIdx = viewIdx;
    if (viewIdx < 0 || !state.photos[viewIdx]) {
      ['metaDim', 'metaSpec', 'metaSize', 'metaName'].forEach((k) => { if ($(k)) $(k).textContent = '-'; });
      if ($('metaTotalRow')) $('metaTotalRow').classList.add('hidden');
      if ($('pvSmartFill')) $('pvSmartFill').classList.add('hidden');
      syncQuickSaveBtn(); updateCardSummaries(); return;
    }
    const ph = state.photos[viewIdx], opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts);
    const kbStr = ph.pvBytes > 0 ? (ph.pvBytes / 1024).toFixed(1) + ' KB' : ('약 ' + formatFileBytes(ph.origBytes));
    if ($('metaDim')) $('metaDim').textContent = `${ph.pvW || dims.w} × ${ph.pvH || dims.h} px`;
    if ($('metaSpec')) $('metaSpec').textContent = `${opts.fmt} / ${opts.dpi}dpi / ${formatKbLabel(opts.maxKb)}` + (total > 1 ? ` (${viewIdx + 1}/${total})` : '');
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
      if ($('pvSmartEdit')) $('pvSmartEdit').textContent = `${viewIdx + 1}번: ${describePhotoEdits(ph)}`;
    }
    syncQuickSaveBtn(); updateCardSummaries();
  }

  function renderPreviewGrid() {
    const total = state.photos.length;
    const head = $('pvSelHead'), wrap = $('pvThumbWrap'), grid = $('pvThumbGrid'), singleImg = $('previewImg'), none = $('previewNone');
    if (!wrap || !grid) return;
    if (total === 0) {
      if (head) head.classList.add('hidden');
      wrap.classList.remove('is-multi');
      grid.classList.add('hidden'); grid.textContent = '';
      if (singleImg) { singleImg.classList.add('hidden'); singleImg.removeAttribute('src'); }
      if (none) none.classList.remove('hidden');
      syncQuickSaveBtn(); return;
    }
    if (total === 1) {
      const ph = state.photos[0]; ph.selected = true;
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
    if (state.pvViewIdx < 0 || state.pvViewIdx >= total) state.pvViewIdx = Math.max(0, state.activeIdx);
    state.photos.forEach((ph, i) => {
      const isSel = ph.selected !== false;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pv-th-item' + (isSel ? ' selected' : '') + (i === state.pvViewIdx ? ' viewing' : '');
      btn.dataset.idx = String(i);
      const im = document.createElement('img');
      im.src = ph.pvUrl || ph.thumbUrl || ph.safeUrl; im.alt = (i + 1) + '번'; im.draggable = false;
      const nm = document.createElement('span'); nm.className = 'pv-th-num'; nm.textContent = String(i + 1);
      const ck = document.createElement('span'); ck.className = 'pv-th-chk'; ck.textContent = '✓';
      btn.append(im, nm, ck);
      grid.appendChild(btn);
    });
    syncQuickSaveBtn();
  }

  async function ensureAllPreviews() {
    const myBatch = ++pvBatchSeq;
    if (!state.photos.length) return;
    await updateLivePreview(false);
    if (myBatch !== pvBatchSeq || state.photos.length <= 1) return;
    for (let i = 0; i < state.photos.length; i++) {
      if (myBatch !== pvBatchSeq) return;
      if (i === state.activeIdx) continue;
      const ph = state.photos[i]; if (!ph || (ph.pvUrl && ph.pvBytes > 0)) continue;
      try {
        const opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts), isPng = opts.fmt === 'png';
        if (isDimOverLimit(dims.w, dims.h)) continue;
        await nextTick();
        const c = await renderOnePhotoCanvas(i); if (!c || myBatch !== pvBatchSeq) { if (c) { c.width = 0; c.height = 0; } continue; }
        const blob = await window.ImageConverter.toRasterBlob(c, isPng ? 'png' : 'jpg', opts.dpi, opts.maxKb);
        c.width = 0; c.height = 0;
        if (myBatch !== pvBatchSeq || !state.photos[i] || state.photos[i] !== ph) continue;
        if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} }
        ph.pvUrl = URL.createObjectURL(blob); ph.pvBytes = blob.size; ph.pvW = dims.w; ph.pvH = dims.h;
        const imgNode = $('pvThumbGrid') ? $('pvThumbGrid').querySelector(`.pv-th-item[data-idx="${i}"] img`) : null;
        if (imgNode) imgNode.src = ph.pvUrl;
        renderPreviewMetaAndSmart(state.pvViewIdx);
      } catch (_) {}
    }
  }

  async function updateLivePreview(skipOvBase) {
    const mySeq = ++previewSeq;
    if (state.activeIdx < 0 || !state.photos[state.activeIdx] || !window.CropSnapEngine) return;
    if (state.dimBlocked) { if ($('statusText')) $('statusText').textContent = '초고해상도 차단 (4096px/8.3MP)'; return; }
    const ph = state.photos[state.activeIdx], opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts), isPng = opts.fmt === 'png';
    if (isDimOverLimit(dims.w, dims.h)) return;
    const canvas = window.CropSnapEngine.renderCanvas(dims.w, dims.h, !isPng); if (!canvas) return;
    if (!skipOvBase && window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(canvas); if ($('ovEmpty')) $('ovEmpty').classList.add('hidden'); }
    if (window.OverlayEditor) window.OverlayEditor.compositeToCanvas(canvas, ph.overlays, ph.frameBorder, ph.filterCfg, isPng);
    if ($('statusText')) $('statusText').textContent = '계산중…';
    const blob = await window.ImageConverter.toRasterBlob(canvas, isPng ? 'png' : 'jpg', opts.dpi, opts.maxKb);
    canvas.width = 0; canvas.height = 0;
    if (mySeq !== previewSeq) return;
    if (ph.pvUrl) { try { URL.revokeObjectURL(ph.pvUrl); } catch (_) {} }
    ph.pvUrl = URL.createObjectURL(blob); ph.pvBytes = blob.size; ph.pvW = dims.w; ph.pvH = dims.h;
    state.lastResult = { files: null, previewUrl: null };
    if (state.pvViewIdx < 0 || state.pvViewIdx >= state.photos.length || state.photos.length === 1) state.pvViewIdx = state.activeIdx;
    renderPreviewGrid();
    renderPreviewMetaAndSmart(state.pvViewIdx);
    if ($('statusText')) $('statusText').textContent = state.overCount ? `한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 필요` : '변환 준비 완료';
  }

  async function renderOnePhotoCanvas(idx) {
    const ph = state.photos[idx], opts = getPhotoOpts(ph), dims = getTargetDims(ph, opts), isPng = opts.fmt === 'png';
    if (isDimOverLimit(dims.w, dims.h)) throw new Error('ULTRA_RES_BLOCKED');
    const c = (idx === state.activeIdx && window.CropSnapEngine && window.CropSnapEngine.getInstance())
      ? window.CropSnapEngine.renderCanvas(dims.w, dims.h, !isPng)
      : await window.ImageConverter.renderPhotoCanvas(ph, dims.w, dims.h, !isPng);
    if (c && window.OverlayEditor) window.OverlayEditor.compositeToCanvas(c, ph.overlays, ph.frameBorder, ph.filterCfg, isPng);
    return c;
  }

  async function buildFinalFiles() {
    saveCurrentCropData();
    const selIndices = getSelectedIndices();
    if (!selIndices.length) { toast('저장할 사진을 1장 이상 선택해 주세요'); return []; }
    const total = selIndices.length, out = [];
    const metas = selIndices.map((origIdx) => { const ph = state.photos[origIdx], opts = getPhotoOpts(ph); return { ph, opts, dims: getTargetDims(ph, opts), idx: origIdx }; });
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
    state.lastResult = Object.assign(state.lastResult || {}, { files: out }); return out;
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
    closeAllAccordions(); closeFontModal(); closePvZoomModal(); clearTimeout(previewTimer); pvBatchSeq++; state.pvViewIdx = -1;
    if (window.CropSnapEngine) window.CropSnapEngine.destroy();
    if (window.OverlayEditor) { window.OverlayEditor.setBaseCanvas(null); window.OverlayEditor.loadState([], { style: 'none', color: '#ffffff', width: 6 }, defFilter()); }
    state.photos.forEach(revokePhotoUrls); state.photos = []; state.activeIdx = -1;
    if (state.lastResult && state.lastResult.previewUrl) URL.revokeObjectURL(state.lastResult.previewUrl);
    state.lastResult = null; if ($('fileInput')) $('fileInput').value = ''; if ($('ovRichEditor')) $('ovRichEditor').textContent = '';
    enforceMobileLimits(true); selectPhoto(-1);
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
      syncAdjUI(); syncOvBoldBtnUI(state.ovStyle.bold); syncOvBgBtnUI(state.ovStyle.bgStyle); syncFilterUI(defFilter()); updateCardSummaries();
      if (window.CropSnapEngine && window.CropSnapEngine.setOnFrameSelect) window.CropSnapEngine.setOnFrameSelect((id) => switchPresetInPlace(id));
      if (window.OverlayEditor && $('ovStage')) {
        window.OverlayEditor.init($('ovStage'), {
          onChange(list, border, filter, emitPreview) {
            if (state.activeIdx >= 0 && state.photos[state.activeIdx]) { state.photos[state.activeIdx].overlays = list; state.photos[state.activeIdx].frameBorder = border; state.photos[state.activeIdx].filterCfg = filter; }
            syncBorderUI(border); syncFilterUI(filter); syncOverlayButtons(); updateCardSummaries();
            if (emitPreview) { clearTimeout(previewTimer); previewTimer = setTimeout(() => updateLivePreview(true), 120); }
          },
          onSelect(sel) { if (state.inlineEditId && (!sel || sel.id !== state.inlineEditId)) closeInlineEdit(true); syncOverlayControlsFromItem(sel); },
          onInlineEdit(item, box) { openInlineEdit(item, box); }
        });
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

    on('btnApplyOne', 'click', () => { if (!isUnlocked() || state.activeIdx < 0 || !state.photos[state.activeIdx] || state.dimBlocked) return; const snap = snapshotOpts(); state.photos[state.activeIdx].opts = snap; state.photos[state.activeIdx].pvBytes = 0; enforceMobileLimits(true); renderSlots(); syncCropAspect(); toast(`${state.activeIdx + 1}번 사진에 ${optsSummary(snap)} 적용`); });
    on('btnApplyAll', 'click', () => { if (!isUnlocked() || !state.photos.length || state.dimBlocked || state.overCount) return; const snap = snapshotOpts(); state.photos.forEach((ph) => { ph.opts = Object.assign({}, snap); ph.pvBytes = 0; }); enforceMobileLimits(true); renderSlots(); syncCropAspect(); toast(`전체 ${state.photos.length}장에 ${optsSummary(snap)} 일괄적용`); });
    on('customW', 'input', () => onCustomDimInput('w')); on('customH', 'input', () => onCustomDimInput('h'));
    on('customW', 'blur', () => onCustomDimBlur('w')); on('customH', 'blur', () => onCustomDimBlur('h'));
    on('customFree', 'change', () => { if (!isUnlocked()) return; if ($('customFree') && !$('customFree').checked) syncCustomFromRatio('w'); enforceMobileLimits(true); renderSlots(); syncCropAspect(); });

    on('photoSlots', 'click', (e) => {
      if (!isUnlocked()) return; const addBox = e.target.closest('.slot-add-box');
      if (addBox) { if (addBox.disabled) { toast(state.dimBlocked ? '초고해상도 차단 상태입니다' : `모바일 한도(${state.maxPhotos}장) 도달`); return; } const fi = $('fileInput'); if (fi) { fi.value = ''; fi.click(); } return; }
      const b = e.target.closest('.slot-btn.filled'); if (b && !b.disabled) selectPhoto(Number(b.dataset.idx));
    });

    on('fileInput', 'change', async (e) => {
      if (!isUnlocked()) return; const rawList = Array.from(e.target.files || []); if (!rawList.length) return;
      if ($('statusText')) $('statusText').textContent = '사진 분석·불러오는 중…';
      let first = -1, addedCount = 0, skippedByLimit = 0; const initOpts = snapshotOpts();
      for (let i = 0; i < rawList.length; i++) {
        enforceMobileLimits(true); if (state.photos.length >= state.maxPhotos) { skippedByLimit = rawList.length - i; break; }
        const file = rawList[i];
        try {
          if ($('statusText')) $('statusText').textContent = `불러오는 중 (${i + 1}/${rawList.length})…`;
          const safe = await window.ImageConverter.loadSafeImage(file); if (first === -1) first = state.photos.length;
          const ph = { id: Date.now() + Math.random(), name: file.name, safeUrl: safe.url, thumbUrl: safe.thumbUrl || safe.url, origBytes: safe.origBytes || file.size || 0, origExt: safe.origExt || 'jpg', width: safe.width, height: safe.height, cropData: null, snapMap: null, overlays: [], frameBorder: { style: 'none', color: '#ffffff', width: 6 }, filterCfg: defFilter(), _analyzing: true, selected: true, pvUrl: '', pvBytes: 0, pvW: 0, pvH: 0, opts: Object.assign({}, initOpts) };
          state.photos.push(ph); addedCount++; enforceMobileLimits(true); renderSlots();
          if (window.CropSnapEngine && window.CropSnapEngine.analyzeImage) window.CropSnapEngine.analyzeImage(ph.safeUrl).then((res) => { ph._analyzing = false; ph.snapMap = res; if (state.photos[state.activeIdx] === ph && window.CropSnapEngine.setSnapData) window.CropSnapEngine.setSnapData(res); });
          await nextTick();
        } catch (err) {
          const code = err && err.message;
          toast(code === 'FILE_TOO_LARGE' ? '30MB 이하 이미지만 지원' : (code === 'ULTRA_RES_BLOCKED' ? '초고해상도 차단 (8500px / 50MP 이하)' : (code === 'INVALID_MAGIC' ? '유효하지 않은 이미지 형식 차단' : '지원하지 않는 이미지 형식')));
        }
      }
      enforceMobileLimits(true); renderSlots(); if (first >= 0) selectPhoto(first);
      const rem = state.maxPhotos - state.photos.length;
      if (skippedByLimit > 0 || rem < 0) toast(`모바일 한도(${state.photos.length}/${state.maxPhotos}장) · ${rem < 0 ? `${-rem}장 삭제 권장` : `${skippedByLimit}장 제외`}`);
      else if (addedCount > 0) toast(rem === 0 ? `사진 ${state.photos.length}/${state.maxPhotos}장 (한도 도달)` : `사진 ${state.photos.length}/${state.maxPhotos}장 (추가 ${rem}장 가능)`);
    });

    on('btnDelPhoto', 'click', () => {
      if (state.activeIdx < 0 || !isUnlocked()) return; revokePhotoUrls(state.photos.splice(state.activeIdx, 1)[0]);
      const next = state.photos.length ? Math.min(state.activeIdx, state.photos.length - 1) : -1; state.activeIdx = -1;
      enforceMobileLimits(true); renderSlots(); selectPhoto(next); toast(`삭제 완료 (${state.photos.length}/${state.maxPhotos}장)`);
    });

    on('cropFrameBar', 'click', (e) => { const b = e.target.closest('.cf-chip'); if (b && isUnlocked()) switchPresetInPlace(b.dataset.pid); });
    on('btnFramesToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine || !window.CropSnapEngine.setShowPresetFrames) return; const next = (window.CropSnapEngine.isFocusedFrame && window.CropSnapEngine.isFocusedFrame()) ? true : !window.CropSnapEngine.getShowPresetFrames(); window.CropSnapEngine.setShowPresetFrames(next); updateFramesToggleBtn(); toast(next ? '전체 규격선 비교 보기' : '선택 규격 단독 확대 보기'); });
    on('btnSnapToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine) return; const n = !window.CropSnapEngine.getSnap(); window.CropSnapEngine.setSnap(n); if ($('btnSnapToggle')) { $('btnSnapToggle').classList.toggle('on', n); $('btnSnapToggle').textContent = n ? '자석ON' : '자석OFF'; } updateCardSummaries(); });
    on('btnSmartLine', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine || !window.CropSnapEngine.setSmartLines) return; const n = !window.CropSnapEngine.getSmartLines(); window.CropSnapEngine.setSmartLines(n); if ($('btnSmartLine')) { $('btnSmartLine').classList.toggle('on', n); $('btnSmartLine').textContent = n ? '지능형선' : '기본선'; } toast(n ? '지능형 실선 ON' : '기본 실선 모드'); updateCardSummaries(); });
    on('btnGuideToggle', 'click', () => { if (!isUnlocked() || !window.CropSnapEngine) return; const n = window.CropSnapEngine.getGuideMode() === 'face' ? 'grid' : 'face'; window.CropSnapEngine.setGuideMode(n); if ($('btnGuideToggle')) $('btnGuideToggle').textContent = n === 'face' ? '얼굴선' : '3분할'; updateCardSummaries(); });
    on('btnOrient', 'click', () => { if (!isUnlocked()) return; state.swapped = !state.swapped; const cw = $('customW'), ch = $('customH'); if (cw && ch) { const w = cw.value, h = ch.value; syncingCustom = true; cw.value = h; ch.value = w; syncingCustom = false; customLockRatio = (parseFloat(h) || 1) / (parseFloat(w) || 1); } enforceMobileLimits(true); syncCropAspect(); });
    on('btnResetCrop', 'click', () => { if (!isUnlocked()) return; state.curZoom = 1; state.curRot = 0; if (window.CropSnapEngine) window.CropSnapEngine.reset(); syncAdjUI(); updateCardSummaries(); });

    const applyZoom = (v) => { state.curZoom = Math.max(0.2, Math.min(3, v)); syncAdjUI(); if (window.CropSnapEngine) window.CropSnapEngine.setZoomRel(state.curZoom); updateCardSummaries(); };
    const applyRot = (v) => { const c = Math.max(-15, Math.min(15, v)); state.curRot = window.CropSnapEngine ? window.CropSnapEngine.setRotate(c) : c; syncAdjUI(); updateCardSummaries(); };
    on('adjModeChk', 'change', (e) => { if (!isUnlocked()) return; state.adjMode = e.target.checked ? 'rot' : 'zoom'; syncAdjUI(); });
    on('adjSlider', 'input', (e) => { if (!isUnlocked()) return; const v = Number(e.target.value); if (state.adjMode === 'rot') applyRot(v); else applyZoom(v); });
    on('adjDec', 'click', () => { if (!isUnlocked() || state.activeIdx < 0) return; if (state.adjMode === 'rot') applyRot(state.curRot - 0.5); else applyZoom(state.curZoom - 0.1); });
    on('adjInc', 'click', () => { if (!isUnlocked() || state.activeIdx < 0) return; if (state.adjMode === 'rot') applyRot(state.curRot + 0.5); else applyZoom(state.curZoom + 0.1); });

    /* === Card 4: 도형 · 문자 · 테두리 · 필터 === */
    on('ovTabBar', 'click', (e) => { const b = e.target.closest('.ov-tab'); if (b && isUnlocked()) setOvTab(b.dataset.ovtab); });
    on('fltSubBar', 'click', (e) => { const b = e.target.closest('.flt-sub-btn'); if (b && isUnlocked()) setFltSub(b.dataset.fltsub); });

    on('ovShapeGrid', 'click', (e) => {
      const b = e.target.closest('.ov-shape-btn'); if (!b || !isUnlocked() || !window.OverlayEditor) return;
      if (state.activeIdx < 0) { toast('먼저 2번에서 사진을 불러와 주세요'); return; }
      closeInlineEdit(true); const item = window.OverlayEditor.addShape(b.dataset.shape, state.ovStyle);
      if (item) toast(window.OverlayEditor.isClosedShape(item) ? '도형 추가 · 좌상단 T로 내부 문자 편집' : '도형 추가 · 드래그로 이동·크기·회전');
    });
    on('ovShapeFill', 'change', (e) => { if (!isUnlocked() || syncingOvUI) return; state.ovStyle.fill = !!e.target.checked; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ fill: state.ovStyle.fill }, true); });
    on('ovStrokeSlider', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; const v = Number(e.target.value) || 3; state.ovStyle.strokeWidth = v; if ($('ovStrokeVal')) $('ovStrokeVal').textContent = `${v}px`; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ strokeWidth: v }, false); });

    /* 외부 HTML 붙여넣기 순수 텍스트 살균 */
    const bindPlainPaste = (edEl, onDone) => {
      if (!edEl) return;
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
      if (!isUnlocked() || !window.OverlayEditor) return; if (state.activeIdx < 0) { toast('먼저 2번에서 사진을 불러와 주세요'); return; }
      closeInlineEdit(true); const runs = extractRunsFromRichEl($('ovRichEditor'));
      if (!runs.map((r) => r.text).join('').trim()) { toast('넣을 문자를 입력해 주세요'); if ($('ovRichEditor')) $('ovRichEditor').focus(); return; }
      if (window.OverlayEditor.addText(runs, state.ovStyle)) { toast('문자 추가 · 좌상단 T로 이미지 위 직접 편집'); if ($('ovRichEditor')) $('ovRichEditor').blur(); }
    });
    const inEd = $('ovInlineEditor');
    if (inEd) {
      inEd.addEventListener('compositionstart', () => { isComposing = true; });
      inEd.addEventListener('compositionend', () => { isComposing = false; commitInlineEditToItem(); });
      inEd.addEventListener('input', () => { if (!isComposing) commitInlineEditToItem(); });
      bindPlainPaste(inEd, () => commitInlineEditToItem());
    }
    on('btnInlineDone', 'click', () => closeInlineEdit(true));
    on('btnInlineDec', 'click', () => { if (!isUnlocked() || !state.inlineEditId || !window.OverlayEditor) return; commitInlineEditToItem(); const box = window.OverlayEditor.scaleItem(state.inlineEditId, 0.9); if (box) positionInlineBox(box); });
    on('btnInlineInc', 'click', () => { if (!isUnlocked() || !state.inlineEditId || !window.OverlayEditor) return; commitInlineEditToItem(); const box = window.OverlayEditor.scaleItem(state.inlineEditId, 1.12); if (box) positionInlineBox(box); });
    const inResize = $('ovInlineResize');
    if (inResize) {
      let rsDrag = null;
      inResize.addEventListener('pointerdown', (e) => { if (!isUnlocked() || !state.inlineEditId || !window.OverlayEditor) return; e.preventDefault(); e.stopPropagation(); try { inResize.setPointerCapture(e.pointerId); } catch (_) {} commitInlineEditToItem(); rsDrag = { pid: e.pointerId, lastX: e.clientX, lastY: e.clientY }; }, { passive: false });
      inResize.addEventListener('pointermove', (e) => { if (!rsDrag || e.pointerId !== rsDrag.pid || !state.inlineEditId || !window.OverlayEditor) return; e.preventDefault(); const delta = ((e.clientX - rsDrag.lastX) + (e.clientY - rsDrag.lastY)) * 0.5; if (Math.abs(delta) < 3) return; rsDrag.lastX = e.clientX; rsDrag.lastY = e.clientY; const box = window.OverlayEditor.scaleItem(state.inlineEditId, Math.max(0.88, Math.min(1.14, 1 + delta * 0.008))); if (box) positionInlineBox(box); }, { passive: false });
      const endRs = (e) => { if (rsDrag && e.pointerId === rsDrag.pid) rsDrag = null; };
      inResize.addEventListener('pointerup', endRs); inResize.addEventListener('pointercancel', endRs);
    }

    on('btnOvFontPopup', 'click', openFontModal); on('btnCloseFontModal', 'click', closeFontModal);
    on('fontModal', 'click', (e) => { if (e.target === $('fontModal')) closeFontModal(); });
    on('fontModalBody', 'click', (e) => {
      const btn = e.target.closest('.font-opt-btn'); if (!btn || !isUnlocked()) return;
      const fam = btn.dataset.fam; state.ovStyle.fontFamily = fam; if ($('ovFontCurLabel')) $('ovFontCurLabel').textContent = getFontLabelByFam(fam); closeFontModal();
      const targetEl = getActiveRichTarget();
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

    /* 테두리 & 4각 실제 라운드 */
    on('ovBorderGrid', 'click', (e) => {
      const b = e.target.closest('.ov-border-btn'); if (!b || !isUnlocked() || !window.OverlayEditor) return;
      if (state.activeIdx < 0) { toast('먼저 2번에서 사진을 불러와 주세요'); return; }
      const st = b.dataset.border || 'none';
      const w = (st === 'round') ? Math.max(12, Math.min(50, state.ovStyle.borderWidth < 8 ? 16 : state.ovStyle.borderWidth)) : Math.max(2, Math.min(24, state.ovStyle.borderWidth));
      const defaultCol = (st === 'whiteFrame') ? '#ffffff' : state.ovStyle.color;
      window.OverlayEditor.setBorder({ style: st, color: defaultCol, width: w }, true);
      syncOvColorUI(defaultCol); toast(st === 'round' ? '사진 4각 라운드 적용 (슬라이더로 둥글기 조절)' : `이미지 테두리: ${BORDER_NAMES[st] || st}`);
    });
    on('ovBorderWidthSlider', 'input', (e) => {
      if (!isUnlocked() || !window.OverlayEditor) return; const v = Number(e.target.value) || 6; state.ovStyle.borderWidth = v;
      if ($('ovBorderWidthVal')) $('ovBorderWidthVal').textContent = state.ovStyle.borderStyle === 'round' ? `${v}%` : `${v}px`;
      window.OverlayEditor.setBorder({ width: v }, false);
    });

    /* 필터 8종 · 흑백4방향 · 질감3 · 장식4(PageCurl) */
    const ensurePhotoForFilter = () => { if (state.activeIdx < 0) { toast('먼저 2번에서 사진을 불러와 주세요'); return false; } return !!(isUnlocked() && window.OverlayEditor); };
    on('fltToneGrid', 'click', (e) => {
      const b = e.target.closest('.flt-btn'); if (!b || !ensurePhotoForFilter()) return;
      const cur = window.OverlayEditor.getFilter();
      const nextTone = cur.tone === b.dataset.tone ? 'none' : b.dataset.tone;
      window.OverlayEditor.setFilter({ tone: nextTone }, true);
    });
    on('btnFltToneReset', 'click', () => { if (ensurePhotoForFilter()) window.OverlayEditor.setFilter({ tone: 'none' }, true); });
    on('fltBwDirRow', 'click', (e) => { const b = e.target.closest('.flt-mini'); if (b && ensurePhotoForFilter()) window.OverlayEditor.setFilter({ bwDir: b.dataset.bwdir }, true); });
    on('fltToneAmt', 'input', (e) => { if (!ensurePhotoForFilter()) return; const v = Number(e.target.value) || 0; if ($('fltToneAmtVal')) $('fltToneAmtVal').textContent = v + '%'; window.OverlayEditor.setFilter({ toneAmt: v }, false); });
    on('fltGrain', 'input', (e) => { if (!ensurePhotoForFilter()) return; const v = Number(e.target.value) || 0; if ($('fltGrainVal')) $('fltGrainVal').textContent = v + '%'; window.OverlayEditor.setFilter({ grain: v }, false); });
    on('fltBlur', 'input', (e) => { if (!ensurePhotoForFilter()) return; const v = Number(e.target.value) || 0; if ($('fltBlurVal')) $('fltBlurVal').textContent = v + '%'; window.OverlayEditor.setFilter({ blur: v }, false); });
    on('fltVignette', 'input', (e) => { if (!ensurePhotoForFilter()) return; const v = Number(e.target.value) || 0; if ($('fltVignetteVal')) $('fltVignetteVal').textContent = v + '%'; window.OverlayEditor.setFilter({ vignette: v }, false); });
    on('fltDecorGrid', 'click', (e) => { const b = e.target.closest('.flt-btn'); if (b && ensurePhotoForFilter()) window.OverlayEditor.setFilter({ decor: b.dataset.decor }, true); });
    on('fltCurlRow', 'click', (e) => { const b = e.target.closest('.flt-mini'); if (b && ensurePhotoForFilter()) window.OverlayEditor.setFilter({ curlCorner: b.dataset.curl }, true); });
    on('fltDecorAmt', 'input', (e) => { if (!ensurePhotoForFilter()) return; const v = Number(e.target.value) || 0; if ($('fltDecorAmtVal')) $('fltDecorAmtVal').textContent = v + '%'; window.OverlayEditor.setFilter({ decorAmt: v }, false); });

    const applyColorChange = (col, recordUndo) => {
      syncOvColorUI(col); if (state.ovStyle.tab === 'border' && window.OverlayEditor) { window.OverlayEditor.setBorder({ color: col }, recordUndo); return; }
      const targetEl = getActiveRichTarget();
      if (targetEl && (document.activeElement === targetEl || state.inlineEditId)) {
        applyStyleToRichSelection(targetEl, { color: col }, state.inlineEditId ? 240 : 0);
        if (state.inlineEditId) commitInlineEditToItem(); else if (window.OverlayEditor) { const sel = window.OverlayEditor.getSelected(); if (sel && sel.kind === 'text') window.OverlayEditor.updateSelected({ runs: extractRunsFromRichEl(targetEl) }, recordUndo); }
        return;
      }
      if (window.OverlayEditor) window.OverlayEditor.updateSelected({ color: col }, recordUndo);
    };
    on('ovColorPalette', 'click', (e) => { const sw = e.target.closest('.ov-swatch'); if (sw && isUnlocked()) applyColorChange(sw.dataset.color, true); });
    on('ovColorPicker', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; applyColorChange(e.target.value, false); });
    on('ovOpacitySlider', 'input', (e) => { if (!isUnlocked() || syncingOvUI) return; const v = Number(e.target.value) || 100; state.ovStyle.opacity = v; if ($('ovOpacityVal')) $('ovOpacityVal').textContent = `${v}%`; if (window.OverlayEditor) window.OverlayEditor.updateSelected({ opacity: v }, false); });

    on('btnOvCompare', 'click', () => { if (!isUnlocked() || !window.OverlayEditor) return; closeInlineEdit(true); const onCmp = window.OverlayEditor.setCompareOrig(!window.OverlayEditor.getCompareOrig()); syncOverlayButtons(); toast(onCmp ? '원본 사진 비교 중 (다시 누르면 편집 복귀)' : '편집 결과로 복귀'); });
    on('btnOvUndo', 'click', () => { if (isUnlocked() && window.OverlayEditor) { closeInlineEdit(false); window.OverlayEditor.undo(); } });
    on('btnOvRedo', 'click', () => { if (isUnlocked() && window.OverlayEditor) { closeInlineEdit(false); window.OverlayEditor.redo(); } });
    on('btnOvDel', 'click', () => { if (isUnlocked() && window.OverlayEditor) { closeInlineEdit(false); window.OverlayEditor.deleteSelected(); } });
    on('btnOvClear', 'click', () => { if (!isUnlocked() || !window.OverlayEditor) return; closeInlineEdit(false); window.OverlayEditor.clearAll(); toast('도형·문자·테두리·필터 전체 초기화'); });

    /* === Card 5: 다중 썸네일 선택토글 · 롱프레스 확대모달 · 전체선택 === */
    on('btnPvToggleAll', 'click', () => {
      if (!isUnlocked() || !state.photos.length) return;
      const allOn = getSelectedIndices().length === state.photos.length;
      state.photos.forEach((ph) => { ph.selected = !allOn; });
      renderPreviewGrid(); renderPreviewMetaAndSmart(state.pvViewIdx);
      toast(allOn ? '전체 선택 해제됨' : `전체 ${state.photos.length}장 선택됨`);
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
      singlePvEl.addEventListener('pointerdown', () => { clearTimeout(sLp); sLp = setTimeout(() => { if (state.photos.length === 1) openPvZoomModal(0); }, 450); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => singlePvEl.addEventListener(ev, () => clearTimeout(sLp)));
    }

    on('btnQuickSave', 'click', async () => {
      if (!isUnlocked() || !state.photos.length) return;
      if (state.dimBlocked) { toast('모바일 초고해상도 차단 상태 (4096px / 8.3MP 이하 필요)'); return; }
      if (state.overCount) { toast(`모바일 한도 초과 · ${state.photos.length - state.maxPhotos}장 삭제 후 저장하세요`); return; }
      if ($('btnQuickSave')) $('btnQuickSave').disabled = true;
      try {
        const files = await buildFinalFiles(); if (!files || !files.length) return;
        const isMobile = /iphone|ipad|ipod|android/i.test(navigator.userAgent);
        if (files.length === 1) {
          if (isMobile && await runOsShare(files)) { if ($('statusText')) $('statusText').textContent = '저장·공유 완료'; return; }
          await saveViaPickerOrDownload(files[0].blob, files[0].name); if ($('statusText')) $('statusText').textContent = '저장 완료';
        } else {
          if ($('statusText')) $('statusText').textContent = `ZIP 압축 중 (${files.length}장)…`; await nextTick();
          const zip = await window.ImageConverter.toZipBlob(files), zipName = `사진변환_${files.length}장.zip`;
          if (isMobile && await runOsShare([{ name: zipName, blob: zip }])) { if ($('statusText')) $('statusText').textContent = '일괄 공유 완료'; return; }
          await saveViaPickerOrDownload(zip, zipName); if ($('statusText')) $('statusText').textContent = '일괄 저장 완료';
        }
      } catch (err) { toast(err && err.message === 'ULTRA_RES_BLOCKED' ? '초고해상도 차단으로 저장 취소' : '저장·공유 중 오류 발생'); }
      finally { if (state.lastResult) state.lastResult.files = null; enforceMobileLimits(true); }
    });
  });
})();