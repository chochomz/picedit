/* =========================================================================
 * PicBox v2.0.0 · ProStudio Controller (js/pro-studio.js)
 * 04 사진꾸미기 8대 도구(2x4) UI 컨트롤러 · 20종 지연 폰트 로더 ·
 * 원터치 타이틀 6묶음 · 밝기 자동색추천 · 문구저장 · 스티커5종 · 수평눈금자
 * Strict CSP 100% 준수 (innerHTML 미사용, 순수 DOM + Canvas API)
 * ========================================================================= */
window.ProStudio = (function () {
  const PHRASE_KEY = 'picbox_saved_phrases_v2';
  const FONT_CACHE = 'picbox-fonts-v2';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /* === 1. 한·영 20종 무료 글꼴 (로컬 ./fonts/*.woff2 우선 + Cache API + 웹폰트 폴백) === */
  const FONT_GROUPS = Object.freeze([
    {
      label: '한글 무료 폰트 (10종)',
      items: [
        { name: '본고딕 (Noto Sans)',    family: 'Noto Sans KR',     fam: "'Noto Sans KR', sans-serif",     file: 'noto-sans-kr.woff2',     gf: 'Noto+Sans+KR:wght@400;700;900', sample: '가나다라 깔끔한 기본' },
        { name: '본명조 (Noto Serif)',   family: 'Noto Serif KR',    fam: "'Noto Serif KR', serif",         file: 'noto-serif-kr.woff2',    gf: 'Noto+Serif+KR:wght@400;700',    sample: '가나다라 서정적 명조' },
        { name: '배민 주아체 (Jua)',     family: 'Jua',              fam: "'Jua', sans-serif",              file: 'jua.woff2',              gf: 'Jua',                           sample: '가나다라 둥글고 귀여운' },
        { name: '나눔손글씨 펜',          family: 'Nanum Pen Script', fam: "'Nanum Pen Script', cursive",    file: 'nanum-pen.woff2',        gf: 'Nanum+Pen+Script',              sample: '가나다라 감성 손글씨' },
        { name: '검은고딕 (강조)',        family: 'Black Han Sans',   fam: "'Black Han Sans', sans-serif",   file: 'black-han-sans.woff2',   gf: 'Black+Han+Sans',                sample: '가나다라 힘있는 타이틀' },
        { name: '배민 도현체',            family: 'Do Hyeon',         fam: "'Do Hyeon', sans-serif",         file: 'do-hyeon.woff2',         gf: 'Do+Hyeon',                      sample: '가나다라 또렷한 제목' },
        { name: '고운바탕 (시·감성)',     family: 'Gowun Batang',     fam: "'Gowun Batang', serif",          file: 'gowun-batang.woff2',     gf: 'Gowun+Batang:wght@400;700',     sample: '가나다라 고운 시 한 편' },
        { name: '고운돋움 (단정)',        family: 'Gowun Dodum',      fam: "'Gowun Dodum', sans-serif",      file: 'gowun-dodum.woff2',      gf: 'Gowun+Dodum',                   sample: '가나다라 부드러운 돋움' },
        { name: '송명 (클래식)',          family: 'Song Myung',       fam: "'Song Myung', serif",            file: 'song-myung.woff2',       gf: 'Song+Myung',                    sample: '가나다라 클래식 감성' },
        { name: '해바라기 (밝은체)',      family: 'Sunflower',        fam: "'Sunflower', sans-serif",        file: 'sunflower.woff2',        gf: 'Sunflower:wght@500;700',        sample: '가나다라 따뜻한 하루' }
      ]
    },
    {
      label: '영문 무료 폰트 (10종)',
      items: [
        { name: 'Roboto',           family: 'Roboto',           fam: "'Roboto', sans-serif",           file: 'roboto.woff2',           gf: 'Roboto:wght@400;700',           sample: 'Clean Modern Photo 123' },
        { name: 'Playfair Display', family: 'Playfair Display', fam: "'Playfair Display', serif",      file: 'playfair-display.woff2', gf: 'Playfair+Display:wght@400;700', sample: 'Classic Editorial Style' },
        { name: 'Montserrat',       family: 'Montserrat',       fam: "'Montserrat', sans-serif",       file: 'montserrat.woff2',       gf: 'Montserrat:wght@400;700',       sample: 'BOLD GEOMETRIC TITLE' },
        { name: 'Pacifico',         family: 'Pacifico',         fam: "'Pacifico', cursive",            file: 'pacifico.woff2',         gf: 'Pacifico',                      sample: 'Sweet Memories Forever' },
        { name: 'JetBrains Mono',   family: 'JetBrains Mono',   fam: "'JetBrains Mono', monospace",    file: 'jetbrains-mono.woff2',   gf: 'JetBrains+Mono:wght@400;700',   sample: 'PICBOX 2026.12.14' },
        { name: 'Dancing Script',   family: 'Dancing Script',   fam: "'Dancing Script', cursive",      file: 'dancing-script.woff2',   gf: 'Dancing+Script:wght@400;700',   sample: 'Handwritten Lovely Day' },
        { name: 'Oswald',           family: 'Oswald',           fam: "'Oswald', sans-serif",           file: 'oswald.woff2',           gf: 'Oswald:wght@400;700',           sample: 'STRONG IMPACT HEADER' },
        { name: 'Lora',             family: 'Lora',             fam: "'Lora', serif",                  file: 'lora.woff2',             gf: 'Lora:wght@400;700',             sample: 'Warm Travel Story' },
        { name: 'Bebas Neue',       family: 'Bebas Neue',       fam: "'Bebas Neue', sans-serif",       file: 'bebas-neue.woff2',       gf: 'Bebas+Neue',                    sample: 'CINEMA POSTER LOOK' },
        { name: 'Caveat',           family: 'Caveat',           fam: "'Caveat', cursive",              file: 'caveat.woff2',           gf: 'Caveat:wght@500;700',           sample: 'Natural Sketch Note' }
      ]
    }
  ]);

  const ALL_FONTS = FONT_GROUPS[0].items.concat(FONT_GROUPS[1].items);
  const loadedFonts = new Set();
  const loadingPromises = {};

  function findFontInfo(famStr) {
    if (!famStr) return ALL_FONTS[0];
    return ALL_FONTS.find((f) => f.fam === famStr || famStr.includes(f.family)) || ALL_FONTS[0];
  }

  function loadFontLazy(famStr) {
    const info = findFontInfo(famStr);
    if (!info) return Promise.resolve(true);
    if (loadedFonts.has(info.family)) return Promise.resolve(true);
    if (loadingPromises[info.family]) return loadingPromises[info.family];

    loadingPromises[info.family] = (async () => {
      /* 1) 로컬 ./fonts/*.woff2 우선 시도 + Cache API 영구 저장 */
      if (typeof FontFace !== 'undefined' && info.file) {
        const localUrl = './fonts/' + info.file;
        try {
          let buf = null;
          if ('caches' in window) {
            const cache = await caches.open(FONT_CACHE);
            const hit = await cache.match(localUrl);
            if (hit && hit.ok) buf = await hit.arrayBuffer();
          }
          if (!buf) {
            const res = await fetch(localUrl);
            if (res && res.ok) {
              const cp = res.clone();
              buf = await res.arrayBuffer();
              if ('caches' in window) {
                try { const cache = await caches.open(FONT_CACHE); await cache.put(localUrl, cp); } catch (_) {}
              }
            }
          }
          if (buf && buf.byteLength > 1024) {
            const ff = new FontFace(info.family, buf, { weight: '400 900' });
            await ff.load();
            document.fonts.add(ff);
            loadedFonts.add(info.family);
            return true;
          }
        } catch (_) {}
      }

      /* 2) 로컬 woff2 미존재 시 해당 글꼴만 선택 지연 로딩 (Google Fonts) */
      try {
        const id = 'pb_gf_' + info.family.replace(/\s+/g, '_');
        if (!document.getElementById(id) && info.gf) {
          const link = document.createElement('link');
          link.id = id; link.rel = 'stylesheet';
          link.href = 'https://fonts.googleapis.com/css2?family=' + info.gf + '&display=swap';
          document.head.appendChild(link);
        }
        if (document.fonts && document.fonts.load) {
          await Promise.race([
            Promise.all([
              document.fonts.load('400 24px "' + info.family + '"'),
              document.fonts.load('700 24px "' + info.family + '"')
            ]),
            new Promise((r) => setTimeout(r, 1800))
          ]);
        }
        loadedFonts.add(info.family);
      } catch (_) {}
      return true;
    })();
    return loadingPromises[info.family];
  }

  async function ensureFontsReady(overlays) {
    const fams = new Set();
    (overlays || []).forEach((it) => {
      if (!it) return;
      if (it.fontFamily) fams.add(it.fontFamily);
      if (it.textFontFamily) fams.add(it.textFontFamily);
      if (Array.isArray(it.runs)) it.runs.forEach((r) => { if (r && r.fontFamily) fams.add(r.fontFamily); });
      if (Array.isArray(it.innerRuns)) it.innerRuns.forEach((r) => { if (r && r.fontFamily) fams.add(r.fontFamily); });
    });
    const jobs = [];
    fams.forEach((f) => jobs.push(loadFontLazy(f)));
    if (jobs.length) await Promise.allSettled(jobs);
    if (document.fonts && document.fonts.ready) {
      try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]); } catch (_) {}
    }
  }

  /* === 2. 원터치 타이틀 6묶음 (묶음별 최적 글꼴 + 스타일 연결) === */
  function getTodayStrs() {
    const d = new Date();
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    return {
      dot: y + '.' + m + '.' + dd,
      en: months[d.getMonth()] + ' ' + dd + ', ' + y,
      ko: y + '년 ' + Number(m) + '월 ' + Number(dd) + '일'
    };
  }

  function getTitleGroups() {
    const dt = getTodayStrs();
    return [
      {
        id: 'daily', name: '일상',
        items: [
          { text: '오늘의 기록', fam: "'Gowun Dodum', sans-serif", bold: true, bgStyle: 'pill', shadow: false, size: 22 },
          { text: '소소한 하루', fam: "'Gowun Batang', serif", bold: false, bgStyle: 'stroke', shadow: true, size: 22 },
          { text: 'Good Day',   fam: "'Montserrat', sans-serif", bold: true, bgStyle: 'none', shadow: true, size: 24 }
        ]
      },
      {
        id: 'family', name: '가족',
        items: [
          { text: '우리 가족',   fam: "'Jua', sans-serif", bold: false, bgStyle: 'stroke', shadow: true, size: 24 },
          { text: '행복한 시간', fam: "'Sunflower', sans-serif", bold: true, bgStyle: 'pill', shadow: false, size: 21 },
          { text: '사랑해 우리집', fam: "'Do Hyeon', sans-serif", bold: false, bgStyle: 'stroke', shadow: true, size: 22 }
        ]
      },
      {
        id: 'travel', name: '여행',
        items: [
          { text: 'Travel Diary', fam: "'Playfair Display', serif", bold: true, bgStyle: 'none', shadow: true, size: 24 },
          { text: '여행의 기억',   fam: "'Song Myung', serif", bold: false, bgStyle: 'stroke', shadow: true, size: 23 },
          { text: 'WANDERLUST',   fam: "'Bebas Neue', sans-serif", bold: false, bgStyle: 'pill', shadow: false, size: 25 }
        ]
      },
      {
        id: 'mood', name: '감성',
        items: [
          { text: '빛나는 순간',  fam: "'Nanum Pen Script', cursive", bold: false, bgStyle: 'stroke', shadow: true, size: 28 },
          { text: 'Sweet Memory', fam: "'Dancing Script', cursive", bold: true, bgStyle: 'none', shadow: true, size: 26 },
          { text: '너와 나의 계절', fam: "'Gowun Batang', serif", bold: true, bgStyle: 'pill', shadow: false, size: 20 }
        ]
      },
      {
        id: 'date', name: '날짜형',
        items: [
          { text: dt.dot, fam: "'JetBrains Mono', monospace", bold: true, bgStyle: 'pill', shadow: false, size: 19 },
          { text: dt.en,  fam: "'Oswald', sans-serif", bold: true, bgStyle: 'none', shadow: true, size: 22 },
          { text: dt.ko,  fam: "'Noto Serif KR', serif", bold: true, bgStyle: 'stroke', shadow: true, size: 19 }
        ]
      },
      {
        id: 'anniv', name: '기념일',
        items: [
          { text: 'Happy Birthday', fam: "'Pacifico', cursive", bold: false, bgStyle: 'stroke', shadow: true, size: 24 },
          { text: '우리 아기 첫 돌', fam: "'Jua', sans-serif", bold: false, bgStyle: 'pill', shadow: false, size: 22 },
          { text: '졸업을 축하해!',  fam: "'Black Han Sans', sans-serif", bold: false, bgStyle: 'stroke', shadow: true, size: 23 }
        ]
      }
    ];
  }

  /* 밝은 사진엔 짙은 글자, 어두운 사진엔 밝은 글자 자동 추천 */
  function recommendTextColor(canvas) {
    if (!canvas || !(canvas.width > 0 && canvas.height > 0)) return '#ffffff';
    const tmp = document.createElement('canvas'); tmp.width = 24; tmp.height = 24;
    try {
      const ctx = tmp.getContext('2d');
      ctx.drawImage(canvas, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data;
      let sum = 0, cnt = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        cnt++;
      }
      const avg = cnt ? (sum / cnt) : 120;
      return avg > 148 ? '#111827' : '#ffffff';
    } catch (_) {
      return '#ffffff';
    } finally {
      tmp.width = 0; tmp.height = 0;
    }
  }

  /* === 3. 스티커 데이터 (이모지40 · 웹북장식6 · 날짜3 · 날씨6 · 도형28 확장) === */
  const EMOJI_GROUPS = Object.freeze([
    { label: '표정', list: ['😊','😍','🥰','🥳','😎','🤩','🥹','🫶'] },
    { label: '하트', list: ['❤️','🧡','💛','💚','💙','💜','✨','🌟'] },
    { label: '자연', list: ['🌸','🌿','🍀','🌻','🌈','☀️','🌙','❄️'] },
    { label: '기념', list: ['🎂','🎉','🎁','💐','💍','🎓','🎈','📷'] },
    { label: '일상', list: ['☕','🍰','✈️','🚗','🏡','🎵','📌','🔖'] }
  ]);

  const WEBBOOK_STICKERS = Object.freeze([
    { id: 'patchRect',  name: '천조각' },
    { id: 'patchHeart', name: '하트패치' },
    { id: 'button4',    name: '4구단추' },
    { id: 'button2',    name: '2구단추' },
    { id: 'labelTag',   name: '라벨태그' },
    { id: 'laceStrip',  name: '레이스띠' }
  ]);

  const WEATHER_STICKERS = Object.freeze([
    { id: 'sunny',  icon: '☀️', label: '맑음 22°C' },
    { id: 'partly', icon: '⛅', label: '구름조금 19°C' },
    { id: 'cloudy', icon: '☁️', label: '흐림 17°C' },
    { id: 'rainy',  icon: '🌧️', label: '비 15°C' },
    { id: 'snowy',  icon: '❄️', label: '눈 -1°C' },
    { id: 'windy',  icon: '🍃', label: '바람 18°C' }
  ]);

  const EXTRA_SHAPES = Object.freeze([
    { id: 'tape',    name: '테이프' },
    { id: 'tapeDot', name: '도트테잎' },
    { id: 'pin',     name: '압정핀' },
    { id: 'clip',    name: '클립' }
  ]);

  /* 보정 슬라이더 메타 정의 (19항목) */
  const ADJ_GROUPS = Object.freeze({
    basic: [
      { key: 'brightness', label: '밝기',     min: -100, max: 100 },
      { key: 'contrast',   label: '대비',     min: -100, max: 100 },
      { key: 'saturation', label: '채도',     min: -100, max: 100 },
      { key: 'sharpness',  label: '선명도',   min: 0,    max: 100 },
      { key: 'temp',       label: '색온도',   min: -100, max: 100 },
      { key: 'tint',       label: '색조',     min: -100, max: 100 },
      { key: 'exposure',   label: '노출',     min: -100, max: 100 },
      { key: 'highlights', label: '하이라이트', min: -100, max: 100 },
      { key: 'shadows',    label: '그림자',   min: -100, max: 100 }
    ],
    detail: [
      { key: 'detail',    label: '디테일', min: 0,    max: 100 },
      { key: 'structure', label: '구조',   min: -100, max: 100 },
      { key: 'clarity',   label: '또렷함', min: -100, max: 100 }
    ],
    color: [
      { key: 'red',    label: '빨강', min: -100, max: 100 },
      { key: 'yellow', label: '노랑', min: -100, max: 100 },
      { key: 'green',  label: '초록', min: -100, max: 100 },
      { key: 'blue',   label: '파랑', min: -100, max: 100 }
    ],
    tex: [
      { key: 'vignette',  label: '비네트',     min: 0, max: 100, topKey: true },
      { key: 'grain',     label: '그레인',     min: 0, max: 100, topKey: true },
      { key: 'softFocus', label: '소프트포커스', min: 0, max: 100 }
    ]
  });

  /* === 4. 내 문구 저장 (localStorage) === */
  function listPhrases() {
    try {
      const a = JSON.parse(localStorage.getItem(PHRASE_KEY) || '[]');
      return Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.trim()).slice(0, 20) : [];
    } catch (_) { return []; }
  }
  function savePhrase(text) {
    const clean = String(text || '').trim().slice(0, 60);
    if (!clean) return listPhrases();
    const list = listPhrases().filter((x) => x !== clean);
    list.unshift(clean);
    if (list.length > 20) list.length = 20;
    try { localStorage.setItem(PHRASE_KEY, JSON.stringify(list)); } catch (_) {}
    return list;
  }
  function deletePhrase(text) {
    const list = listPhrases().filter((x) => x !== text);
    try { localStorage.setItem(PHRASE_KEY, JSON.stringify(list)); } catch (_) {}
    return list;
  }

  /* === 5. SVG 아이콘 빌더 (8대 메뉴 버튼용 · 이미지 파일 동일 디자인) === */
  function makeSvg(shapes) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    shapes.forEach(([tag, attrs]) => {
      const el = document.createElementNS(SVG_NS, tag);
      Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
      s.appendChild(el);
    });
    return s;
  }

  const TOOL_MENUS = Object.freeze([
    { id: 'filter',  label: '필터',  icon: [['rect',{x:3.5,y:4.5,width:17,height:15,rx:2.2}],['circle',{cx:15.2,cy:9.2,r:1.7}],['path',{d:'M4.2 16.5l4.4-4.6 3.5 3.4 2.4-2.3 5.2 4.6'}]] },
    { id: 'adjust',  label: '보정',  icon: [['path',{d:'M4 6.5h16M4 12h16M4 17.5h16'}],['circle',{cx:9,cy:6.5,r:2,fill:'currentColor'}],['circle',{cx:15.5,cy:12,r:2,fill:'currentColor'}],['circle',{cx:10.5,cy:17.5,r:2,fill:'currentColor'}]] },
    { id: 'crop',    label: '자르기', icon: [['path',{d:'M7 3.5v13.5h13.5'}],['path',{d:'M3.5 7H17v13.5'}]] },
    { id: 'border',  label: '테두리', icon: [['path',{d:'M8 3.5v17M16 3.5v17M3.5 8h17M3.5 16h17'}]] },
    { id: 'effect',  label: '효과',  icon: [['path',{d:'M6.5 6.5h11l2.2 4H4.3z'}],['path',{d:'M4.5 14h15M6 17.8h12'}]] },
    { id: 'text',    label: '텍스트', icon: [['path',{d:'M5.5 6h13M12 6v12.5M9 18.5h6'}]] },
    { id: 'sticker', label: '스티커', icon: [['path',{d:'M6 4h8.5L19 8.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'}],['path',{d:'M14.5 4v4.5H19'}],['circle',{cx:9.2,cy:12,r:0.9,fill:'currentColor',stroke:'none'}],['circle',{cx:14.8,cy:12,r:0.9,fill:'currentColor',stroke:'none'}],['path',{d:'M9.5 15c.7.9 1.6 1.3 2.5 1.3s1.8-.4 2.5-1.3'}]] },
    { id: 'rotate',  label: '회전',  icon: [['path',{d:'M19.2 12a7.2 7.2 0 1 1-2.1-5.1'}],['polyline',{points:'17.5 3.6 17.5 7.4 13.7 7.4'}]] }
  ]);

  /* === 6. 런타임 UI 컨트롤러 === */
  let hostEl = null, gridEl = null, panelEl = null, quickTitleEl = null;
  let hooks = null;
  let activeTool = 'filter';
  let subState = {
    filterCat: 'basic', filterLayer: 1, filterBrushOn: false, filterBrushErase: false, filterBrushR: 0.08,
    adjCat: 'basic',
    fxCat: 'blur', fxBrushMode: 'none', fxBrushR: 0.07,
    titleCat: 'daily',
    stickerCat: 'shape', photoShape: 'circle',
    borderCat: 'basic'
  };
  let thumbCacheKey = '', thumbMap = {}, thumbSeq = 0;

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  function getCfg() { return (hooks && hooks.getFilter ? hooks.getFilter() : null) || (window.ProFilters ? window.ProFilters.defaultConfig() : {}); }
  function getBorder() { return (hooks && hooks.getBorder ? hooks.getBorder() : null) || (window.ProEffects ? window.ProEffects.defaultBorder() : {}); }
  function patchCfg(p, undo) { if (hooks && hooks.setFilter) hooks.setFilter(p, !!undo); }
  function patchBorder(p, undo) { if (hooks && hooks.setBorder) hooks.setBorder(p, !!undo); }
  function toast(m) { if (hooks && hooks.toast) hooks.toast(m); }
  function ensureReady() { return !!(hooks && hooks.ensureReady && hooks.ensureReady()); }

  function renderToolGrid() {
    if (!gridEl) return;
    gridEl.textContent = '';
    TOOL_MENUS.forEach((t) => {
      const btn = el('button', 'ps-tool-btn' + (activeTool === t.id ? ' active' : ''));
      btn.type = 'button'; btn.dataset.tool = t.id;
      btn.setAttribute('aria-pressed', activeTool === t.id ? 'true' : 'false');
      const ico = el('span', 'ps-tool-ico'); ico.appendChild(makeSvg(t.icon));
      const lbl = el('span', 'ps-tool-lbl', t.label);
      btn.append(ico, lbl);
      btn.addEventListener('click', () => setTool(t.id));
      gridEl.appendChild(btn);
    });
  }

  function setTool(toolId) {
    const valid = TOOL_MENUS.some((t) => t.id === toolId) ? toolId : 'filter';
    activeTool = valid;
    if (valid !== 'filter') subState.filterBrushOn = false;
    if (valid !== 'effect') subState.fxBrushMode = 'none';
    if (hooks && hooks.onToolChange) hooks.onToolChange(activeTool, getCanvasMode());
    hideQuickTitleBar();
    renderToolGrid();
    renderActivePanel();
  }

  function getCanvasMode() {
    if (activeTool === 'crop') return { mode: 'crop' };
    if (activeTool === 'rotate') return { mode: 'rotate' };
    if (activeTool === 'filter' && subState.filterBrushOn) {
      return { mode: 'filterBrush', erase: subState.filterBrushErase, r: subState.filterBrushR };
    }
    if (activeTool === 'effect' && subState.fxBrushMode !== 'none') {
      return { mode: 'fxBrush', brushMode: subState.fxBrushMode, r: subState.fxBrushR };
    }
    if (activeTool === 'text') return { mode: 'text' };
    return { mode: 'normal' };
  }

  function notifyCanvasMode() {
    if (hooks && hooks.onToolChange) hooks.onToolChange(activeTool, getCanvasMode());
  }

  function makeSliderRow(label, min, max, step, val, unit, onInput, onDone) {
    const row = el('div', 'ps-sl-row');
    row.appendChild(el('span', 'ps-sl-lbl', label));
    const inp = el('input', 'ps-sl-in');
    inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = String(step || 1); inp.value = String(val);
    const vEl = el('span', 'ps-sl-val', String(val) + (unit || ''));
    inp.addEventListener('input', () => {
      const nv = Number(inp.value);
      vEl.textContent = (step < 1 ? nv.toFixed(1) : String(nv)) + (unit || '');
      if (onInput) onInput(nv);
    });
    if (onDone) inp.addEventListener('change', () => onDone(Number(inp.value)));
    row.append(inp, vEl);
    return row;
  }

  /* --- 1. 필터 패널 --- */
  function buildFilterPanel(wrap) {
    const PF = window.ProFilters; if (!PF) return;
    const cfg = getCfg();
    const curId = subState.filterLayer === 1 ? PF.normalizeFilterId(cfg.tone) : PF.normalizeFilterId(cfg.filter2);
    const curAmt = subState.filterLayer === 1 ? (Number(cfg.toneAmt) || 0) : (Number(cfg.filter2Amt) || 0);

    /* 1겹 / 2겹 전환 + 부분필터 + 내 필터 저장 바 */
    const topBar = el('div', 'ps-row-bar');
    [1, 2].forEach((ly) => {
      const b = el('button', 'ps-chip' + (subState.filterLayer === ly ? ' active' : ''), ly === 1 ? '1차 필터' : '2차 겹치기');
      b.type = 'button';
      b.addEventListener('click', () => { subState.filterLayer = ly; renderActivePanel(); });
      topBar.appendChild(b);
    });
    const bBr = el('button', 'ps-chip' + (subState.filterBrushOn ? ' active' : ''), subState.filterBrushOn ? '부분칠 ON' : '부분필터');
    bBr.type = 'button';
    bBr.addEventListener('click', () => {
      if (!ensureReady()) return;
      subState.filterBrushOn = !subState.filterBrushOn;
      notifyCanvasMode(); renderActivePanel();
      if (subState.filterBrushOn) toast('사진 위를 손가락으로 칠하면 해당 영역만 필터 적용');
    });
    const bSave = el('button', 'ps-chip', '+필터저장');
    bSave.type = 'button';
    bSave.addEventListener('click', () => {
      if (!ensureReady()) return;
      const nm = prompt('저장할 나만의 필터 이름을 입력하세요 (최대 16자)', '내 필터 ' + (PF.listCustomFilters().length + 1));
      if (!nm || !nm.trim()) return;
      if (PF.saveCustomFilter(nm.trim(), getCfg())) { toast('내 필터 저장 완료: ' + nm.trim()); subState.filterCat = 'custom'; renderActivePanel(); }
    });
    topBar.append(bBr, bSave);
    wrap.appendChild(topBar);

    /* 카테고리 탭 */
    const cats = [
      { id: 'basic', label: '기본7' }, { id: 'mood', label: '감성7' },
      { id: 'grade', label: '그레이딩5' }, { id: 'duo', label: '듀오·트리' }, { id: 'custom', label: '내필터' }
    ];
    const catBar = el('div', 'ps-sub-tabs cols-5');
    cats.forEach((c) => {
      const b = el('button', 'ps-sub-tab' + (subState.filterCat === c.id ? ' active' : ''), c.label);
      b.type = 'button';
      b.addEventListener('click', () => { subState.filterCat = c.id; renderActivePanel(); });
      catBar.appendChild(b);
    });
    wrap.appendChild(catBar);

    /* 내 사진 실시간 미리보기 썸네일 한 줄 가로 스크롤 */
    if (subState.filterCat !== 'custom') {
      const grp = PF.FILTER_GROUPS.find((g) => g.id === subState.filterCat) || PF.FILTER_GROUPS[0];
      const strip = el('div', 'ps-thumb-strip');
      const list = [{ id: 'none', name: '원본' }].concat(grp.items);
      const baseC = hooks && hooks.getBaseCanvas ? hooks.getBaseCanvas() : null;
      const key = baseC ? (baseC.width + 'x' + baseC.height + '_' + (hooks.getPhotoId ? hooks.getPhotoId() : '')) : '';
      if (key && key !== thumbCacheKey) { thumbCacheKey = key; thumbMap = {}; }

      list.forEach((it) => {
        const card = el('button', 'ps-th-card' + (curId === it.id ? ' active' : ''));
        card.type = 'button';
        const imgBox = el('div', 'ps-th-pic');
        const img = document.createElement('img'); img.alt = it.name; img.draggable = false;
        if (thumbMap[it.id]) img.src = thumbMap[it.id];
        else if (baseC) {
          const mySeq = ++thumbSeq;
          setTimeout(() => {
            if (!baseC || baseC.width <= 0) return;
            const u = PF.generateThumbnail(baseC, it.id, cfg);
            if (u) { thumbMap[it.id] = u; img.src = u; }
          }, 15);
        }
        imgBox.appendChild(img);
        card.append(imgBox, el('span', 'ps-th-lbl', it.name));
        card.addEventListener('click', () => {
          if (!ensureReady()) return;
          if (subState.filterLayer === 1) patchCfg({ tone: it.id, toneAmt: it.id === 'none' ? 75 : Math.max(20, cfg.toneAmt || 75) }, true);
          else patchCfg({ filter2: it.id, filter2Amt: it.id === 'none' ? 55 : Math.max(20, cfg.filter2Amt || 55) }, true);
          renderActivePanel();
        });
        strip.appendChild(card);
      });
      wrap.appendChild(strip);

      /* 흑백 4방향 분할 유지 */
      if (curId === 'bw') {
        const bwRow = el('div', 'ps-row-bar');
        bwRow.appendChild(el('span', 'ps-mini-lbl', '흑백분할'));
        [['all','전체'],['top','상'],['bottom','하'],['left','좌'],['right','우']].forEach(([k, lb]) => {
          const b = el('button', 'ps-chip' + ((cfg.bwDir || 'all') === k ? ' active' : ''), lb);
          b.type = 'button';
          b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ bwDir: k }, true); renderActivePanel(); });
          bwRow.appendChild(b);
        });
        wrap.appendChild(bwRow);
      }

      /* 듀오톤 / 트리톤 2~3색 선택 & 프리셋 */
      if (curId === 'duotone' || curId === 'tritone') {
        const cols = (cfg.duoColors || ['#1e293b', '#f97316', '#fef3c7']).slice();
        const cnt = curId === 'tritone' ? 3 : 2;
        const cRow = el('div', 'ps-row-bar');
        const names = ['암부색', cnt === 3 ? '중간색' : '명부색', '명부색'];
        for (let ci = 0; ci < cnt; ci++) {
          const lb = el('label', 'ps-color-pill');
          lb.appendChild(el('span', '', names[ci]));
          const inp = document.createElement('input'); inp.type = 'color'; inp.value = cols[ci] || '#000000';
          inp.addEventListener('input', () => {
            if (!ensureReady()) return;
            const next = (getCfg().duoColors || cols).slice(); next[ci] = inp.value;
            patchCfg({ duoColors: next }, false);
          });
          lb.appendChild(inp); cRow.appendChild(lb);
        }
        wrap.appendChild(cRow);
        const pRow = el('div', 'ps-row-bar wrap');
        PF.DUO_PRESETS.forEach((pr) => {
          const b = el('button', 'ps-chip', pr.name); b.type = 'button';
          b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ duoColors: pr.colors.slice() }, true); renderActivePanel(); });
          pRow.appendChild(b);
        });
        wrap.appendChild(pRow);
      }
    } else {
      /* 내가 만든 필터 목록 */
      const saved = PF.listCustomFilters();
      const box = el('div', 'ps-saved-list');
      if (!saved.length) box.appendChild(el('div', 'ps-empty-tip', '저장된 내 필터가 없습니다. 필터·보정 후 [+필터저장]을 눌러주세요.'));
      saved.forEach((item) => {
        const r = el('div', 'ps-saved-item');
        const bApp = el('button', 'ps-saved-name', item.name); bApp.type = 'button';
        bApp.addEventListener('click', () => { if (!ensureReady()) return; patchCfg(item.preset, true); toast('내 필터 적용: ' + item.name); renderActivePanel(); });
        const bDel = el('button', 'ps-saved-del', '삭제'); bDel.type = 'button';
        bDel.addEventListener('click', () => { PF.deleteCustomFilter(item.id); renderActivePanel(); });
        r.append(bApp, bDel); box.appendChild(r);
      });
      wrap.appendChild(box);
    }

    /* 강도 슬라이더 */
    wrap.appendChild(makeSliderRow(
      subState.filterLayer === 1 ? '1차강도' : '2차강도', 0, 100, 1, curAmt, '%',
      (v) => { if (!ensureReady()) return; patchCfg(subState.filterLayer === 1 ? { toneAmt: v } : { filter2Amt: v }, false); }
    ));

    /* 부분필터 브러시 세부 컨트롤 */
    if (subState.filterBrushOn) {
      const brBox = el('div', 'ps-sub-box');
      const r1 = el('div', 'ps-row-bar');
      const bPaint = el('button', 'ps-chip' + (!subState.filterBrushErase ? ' active' : ''), '칠하기');
      bPaint.type = 'button'; bPaint.addEventListener('click', () => { subState.filterBrushErase = false; notifyCanvasMode(); renderActivePanel(); });
      const bEra = el('button', 'ps-chip' + (subState.filterBrushErase ? ' active' : ''), '지우개');
      bEra.type = 'button'; bEra.addEventListener('click', () => { subState.filterBrushErase = true; notifyCanvasMode(); renderActivePanel(); });
      const bClr = el('button', 'ps-chip', '영역초기화');
      bClr.type = 'button'; bClr.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ filterBrush: [] }, true); toast('부분 필터 영역 초기화'); });
      r1.append(bPaint, bEra, bClr); brBox.appendChild(r1);
      brBox.appendChild(makeSliderRow('붓크기', 3, 22, 1, Math.round(subState.filterBrushR * 100), '%', (v) => { subState.filterBrushR = v / 100; notifyCanvasMode(); }));
      wrap.appendChild(brBox);
    }
  }

  /* --- 2. 보정 패널 (19항목 + 자동보정 + 누르는동안 원본비교) --- */
  function buildAdjustPanel(wrap) {
    const PF = window.ProFilters; if (!PF) return;
    const cfg = getCfg();
    const adj = Object.assign(PF.defaultAdj(), cfg.adj || {});

    const top = el('div', 'ps-row-bar');
    const bAuto = el('button', 'ps-chip pri', '✨ 자동보정'); bAuto.type = 'button';
    bAuto.addEventListener('click', () => {
      if (!ensureReady()) return;
      const baseC = hooks && hooks.getBaseCanvas ? hooks.getBaseCanvas() : null;
      if (!baseC) return;
      const best = PF.analyzeAutoAdjust(baseC);
      patchCfg({ adj: best }, true);
      toast('히스토그램·화이트밸런스 자동 보정 완료');
      renderActivePanel();
    });
    const bHold = el('button', 'ps-chip', '👁 누르면 원본'); bHold.type = 'button';
    const setHold = (on) => { if (hooks && hooks.setHoldCompare) hooks.setHoldCompare(on); };
    bHold.addEventListener('pointerdown', (e) => { e.preventDefault(); setHold(true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => bHold.addEventListener(ev, () => setHold(false)));
    const bRst = el('button', 'ps-chip', '보정초기화'); bRst.type = 'button';
    bRst.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ adj: PF.defaultAdj(), grain: 0, vignette: 0 }, true); toast('보정 값 초기화'); renderActivePanel(); });
    top.append(bAuto, bHold, bRst);
    wrap.appendChild(top);

    const tabBar = el('div', 'ps-sub-tabs cols-4');
    [['basic','기본9'],['detail','선명세부3'],['color','색상별4'],['tex','질감3']].forEach(([k, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.adjCat === k ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => { subState.adjCat = k; renderActivePanel(); });
      tabBar.appendChild(b);
    });
    wrap.appendChild(tabBar);

    const list = ADJ_GROUPS[subState.adjCat] || ADJ_GROUPS.basic;
    const slBox = el('div', 'ps-sl-list');
    list.forEach((item) => {
      const curV = item.topKey ? (Number(cfg[item.key]) || 0) : (Number(adj[item.key]) || 0);
      slBox.appendChild(makeSliderRow(item.label, item.min, item.max, 1, curV, '', (v) => {
        if (!ensureReady()) return;
        if (item.topKey) patchCfg({ [item.key]: v }, false);
        else { const nextAdj = Object.assign(PF.defaultAdj(), getCfg().adj || {}); nextAdj[item.key] = v; patchCfg({ adj: nextAdj }, false); }
      }));
    });
    wrap.appendChild(slBox);
  }

  /* --- 3. 자르기 패널 (비파괴 04 독립 자르기) --- */
  function buildCropPanel(wrap) {
    const PE = window.ProEffects; if (!PE) return;
    const cfg = getCfg(), geo = Object.assign(PE.defaultGeo(), cfg.geo || {});
    wrap.appendChild(el('div', 'ps-mini-tip', '캔버스 모서리/내부를 드래그해 자유 자르기 · 03 증명규격과 독립 작동'));

    const grid = el('div', 'ps-btn-grid cols-5');
    PE.CROP_ASPECTS.forEach((asp) => {
      const b = el('button', 'ps-chip' + (geo.aspect === asp.id ? ' active' : ''), asp.label); b.type = 'button';
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        const baseC = hooks && hooks.getRawBaseCanvas ? hooks.getRawBaseCanvas() : (hooks.getBaseCanvas ? hooks.getBaseCanvas() : null);
        const w = baseC ? baseC.width : 100, h = baseC ? baseC.height : 100;
        const nextRect = asp.ratio === 0 ? { x: 0, y: 0, w: 1, h: 1 }
          : (asp.ratio < 0 ? (geo.cropRect || { x: 0.05, y: 0.05, w: 0.9, h: 0.9 }) : PE.computeAspectCropRect(w, h, asp.ratio));
        patchCfg({ geo: Object.assign({}, geo, { aspect: asp.id, cropRect: nextRect }) }, true);
        notifyCanvasMode(); renderActivePanel();
      });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);

    const row = el('div', 'ps-row-bar');
    const bH = el('button', 'ps-chip' + (geo.flipH ? ' active' : ''), '좌우반전'); bH.type = 'button';
    bH.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ geo: Object.assign({}, geo, { flipH: !geo.flipH }) }, true); renderActivePanel(); });
    const bV = el('button', 'ps-chip' + (geo.flipV ? ' active' : ''), '상하반전'); bV.type = 'button';
    bV.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ geo: Object.assign({}, geo, { flipV: !geo.flipV }) }, true); renderActivePanel(); });
    const bLvl = el('button', 'ps-chip', '수평맞추기'); bLvl.type = 'button';
    bLvl.addEventListener('click', () => setTool('rotate'));
    const bRst = el('button', 'ps-chip', '자르기해제'); bRst.type = 'button';
    bRst.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ geo: Object.assign({}, geo, { aspect: 'orig', cropRect: { x: 0, y: 0, w: 1, h: 1 } }) }, true); renderActivePanel(); });
    row.append(bH, bV, bLvl, bRst);
    wrap.appendChild(row);
  }

  /* --- 4. 테두리 패널 (14종 + 둥근모서리 + 그림자 + 날짜스탬프) --- */
  function buildBorderPanel(wrap) {
    const PE = window.ProEffects; if (!PE) return;
    const bd = Object.assign(PE.defaultBorder(), getBorder());

    const catBar = el('div', 'ps-sub-tabs cols-3');
    [['basic','기본'],['style','스타일'],['decor','장식·날짜']].forEach(([k, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.borderCat === k ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => { subState.borderCat = k; renderActivePanel(); });
      catBar.appendChild(b);
    });
    wrap.appendChild(catBar);

    const grid = el('div', 'ps-btn-grid cols-4');
    PE.BORDER_STYLES.filter((s) => s.id === 'none' || s.cat === subState.borderCat).forEach((st) => {
      const b = el('button', 'ps-chip' + (bd.style === st.id ? ' active' : ''), st.name); b.type = 'button';
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        const patch = { style: st.id };
        if (st.id === 'round' && !(bd.radius > 0)) patch.radius = 16;
        if (st.id === 'fabric' && bd.color === '#ffffff') { patch.color = '#e7dcc8'; patch.color2 = '#8b6f4e'; }
        patchBorder(patch, true); renderActivePanel();
      });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);

    const cRow = el('div', 'ps-row-bar');
    const mkCol = (lbl, key, val) => {
      const lb = el('label', 'ps-color-pill'); lb.appendChild(el('span', '', lbl));
      const inp = document.createElement('input'); inp.type = 'color'; inp.value = val || '#ffffff';
      inp.addEventListener('input', () => { if (!ensureReady()) return; patchBorder({ [key]: inp.value }, false); });
      lb.appendChild(inp); return lb;
    };
    cRow.append(mkCol('주색상', 'color', bd.color), mkCol('보조색', 'color2', bd.color2));
    wrap.appendChild(cRow);

    wrap.appendChild(makeSliderRow('두께', 2, 28, 1, Number(bd.width) || 6, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
    wrap.appendChild(makeSliderRow('둥글기', 0, 50, 1, Number(bd.radius != null ? bd.radius : (bd.style === 'round' ? bd.width : 0)), '%', (v) => { if (ensureReady()) patchBorder({ radius: v }, false); }));
    wrap.appendChild(makeSliderRow('그림자', 0, 100, 2, Number(bd.shadow) || 0, '%', (v) => { if (ensureReady()) patchBorder({ shadow: v }, false); }));

    if (subState.borderCat === 'decor') {
      const stRow = el('div', 'ps-row-bar');
      stRow.appendChild(el('span', 'ps-mini-lbl', '날짜스탬프'));
      [['none','없음'],['br','우하'],['bl','좌하'],['tr','우상'],['tl','좌상']].forEach(([k, lb]) => {
        const b = el('button', 'ps-chip' + ((bd.stampPos || 'none') === k ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => {
          if (!ensureReady()) return;
          patchBorder({ stampPos: k, stampText: bd.stampText || PE.formatTodayStamp() }, true); renderActivePanel();
        });
        stRow.appendChild(b);
      });
      wrap.appendChild(stRow);
      if (bd.stampPos && bd.stampPos !== 'none') {
        const tRow = el('div', 'ps-row-bar');
        const tin = el('input', 'ps-text-in'); tin.type = 'text'; tin.maxLength = 18;
        tin.value = bd.stampText || PE.formatTodayStamp(); tin.placeholder = "'26 12 14";
        tin.addEventListener('input', () => { if (ensureReady()) patchBorder({ stampText: tin.value }, false); });
        tRow.append(tin, mkCol('글자색', 'stampColor', bd.stampColor || '#ff7b24'));
        wrap.appendChild(tRow);
      }
    }
  }

  /* --- 5. 효과 패널 (흐림6 · 왜곡/장식9 · 빛4 · 합성4 · 포커스3 · 부분효과) --- */
  function buildEffectPanel(wrap) {
    const PE = window.ProEffects; if (!PE) return;
    const cfg = getCfg(), fx = Object.assign(PE.defaultFx(), cfg.fx || {});

    const cats = [
      { id: 'blur', label: '흐림6' }, { id: 'distort', label: '왜곡9' },
      { id: 'light', label: '빛4' }, { id: 'blend', label: '합성4' },
      { id: 'focus', label: '포커스3' }, { id: 'brush', label: '부분칠' }
    ];
    const tabBar = el('div', 'ps-sub-tabs cols-6');
    cats.forEach((c) => {
      const b = el('button', 'ps-sub-tab' + (subState.fxCat === c.id ? ' active' : ''), c.label); b.type = 'button';
      b.addEventListener('click', () => {
        subState.fxCat = c.id;
        if (c.id !== 'brush') { subState.fxBrushMode = 'none'; notifyCanvasMode(); }
        renderActivePanel();
      });
      tabBar.appendChild(b);
    });
    wrap.appendChild(tabBar);

    if (subState.fxCat === 'brush') {
      wrap.appendChild(el('div', 'ps-mini-tip', '모자이크 또는 흐림을 고른 뒤 사진 위를 손가락으로 문질러 가리세요'));
      const r1 = el('div', 'ps-row-bar');
      [['mosaic','모자이크 칠'],['blur','흐림 칠'],['erase','지우개']].forEach(([m, lb]) => {
        const b = el('button', 'ps-chip' + (subState.fxBrushMode === m ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => {
          if (!ensureReady()) return;
          subState.fxBrushMode = (subState.fxBrushMode === m ? 'none' : m);
          notifyCanvasMode(); renderActivePanel();
        });
        r1.appendChild(b);
      });
      const bClr = el('button', 'ps-chip', '칠 초기화'); bClr.type = 'button';
      bClr.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ fx: Object.assign({}, fx, { brushStrokes: [] }) }, true); toast('부분 효과 초기화'); });
      r1.appendChild(bClr); wrap.appendChild(r1);
      wrap.appendChild(makeSliderRow('붓크기', 3, 20, 1, Math.round(subState.fxBrushR * 100), '%', (v) => { subState.fxBrushR = v / 100; notifyCanvasMode(); }));
      wrap.appendChild(makeSliderRow('강도', 15, 100, 5, Number(fx.brushAmt) || 55, '%', (v) => { if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { brushAmt: v }) }, false); }));
      return;
    }

    const grp = PE.EFFECT_GROUPS.find((g) => g.id === subState.fxCat) || PE.EFFECT_GROUPS[0];
    const grid = el('div', 'ps-btn-grid cols-4');
    const items = [{ id: 'none', name: '없음' }].concat(grp.items);
    items.forEach((it) => {
      const b = el('button', 'ps-chip' + (fx.type === it.id ? ' active' : ''), it.name); b.type = 'button';
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        const nextType = (fx.type === it.id ? 'none' : it.id);
        patchCfg({ fx: Object.assign({}, fx, { type: nextType, amt: nextType === 'none' ? 0 : Math.max(25, fx.amt || 50) }) }, true);
        renderActivePanel();
      });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);

    if (fx.type && fx.type !== 'none') {
      wrap.appendChild(makeSliderRow('강도', 0, 100, 1, Number(fx.amt) || 50, '%', (v) => {
        if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { amt: v }) }, false);
      }));
      if (['motionBlur', 'prism', 'lightLeak', 'rgbSplit', 'tiltShift', 'doubleExp'].includes(fx.type)) {
        wrap.appendChild(makeSliderRow('각도', -180, 180, 5, Number(fx.angle) || 0, '°', (v) => {
          if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { angle: v }) }, false);
        }));
      }
      if (['focusCircle', 'tiltShift', 'bgBlur'].includes(fx.type)) {
        wrap.appendChild(makeSliderRow('보호범위', 15, 75, 1, Math.round((Number(fx.radius) || 0.35) * 100), '%', (v) => {
          if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { radius: v / 100 }) }, false);
        }));
      }
      if (fx.type === 'pageCurl') {
        const cr = el('div', 'ps-row-bar');
        cr.appendChild(el('span', 'ps-mini-lbl', '귀퉁이'));
        [['tl','좌상'],['tr','우상'],['bl','좌하'],['br','우하']].forEach(([c, lb]) => {
          const b = el('button', 'ps-chip' + ((cfg.curlCorner || 'br') === c ? ' active' : ''), lb); b.type = 'button';
          b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ curlCorner: c }, true); renderActivePanel(); });
          cr.appendChild(b);
        });
        wrap.appendChild(cr);
      }
      if (fx.type === 'doubleExp') {
        const dRow = el('div', 'ps-row-bar');
        const bPick = el('button', 'ps-chip pri', '+ 겹칠 사진 선택'); bPick.type = 'button';
        bPick.addEventListener('click', () => {
          if (!ensureReady()) return;
          const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
          inp.addEventListener('change', () => {
            const f = inp.files && inp.files[0]; if (!f) return;
            const u = URL.createObjectURL(f);
            if (hooks && hooks.setDoubleExpUrl) hooks.setDoubleExpUrl(u);
            patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { type: 'doubleExp', doubleExpUrl: u }) }, true);
            toast('이중 노출 사진 합성 완료');
          });
          inp.click();
        });
        dRow.appendChild(bPick); wrap.appendChild(dRow);
      }
    }
  }

  /* --- 6. 텍스트 패널 (원터치 타이틀 6묶음 + 기존 리치텍스트 + 내 문구 저장) --- */
  function applyOneTouchTitle(preset) {
    if (!ensureReady() || !hooks || !hooks.addRichTitle) return;
    const baseC = hooks.getBaseCanvas ? hooks.getBaseCanvas() : null;
    const autoCol = recommendTextColor(baseC);
    loadFontLazy(preset.fam).then(() => {
      hooks.addRichTitle({
        text: preset.text,
        fontFamily: preset.fam,
        color: autoCol,
        bold: !!preset.bold,
        bgStyle: preset.bgStyle || 'stroke',
        shadow: !!preset.shadow,
        fontSize: preset.size || 22
      });
      hideQuickTitleBar();
      toast('타이틀 추가됨 · 글자를 눌러 바로 수정하세요');
    });
  }

  function showQuickTitleBar() {
    if (!quickTitleEl || !ensureReady()) return;
    quickTitleEl.textContent = '';
    const hd = el('div', 'ps-qt-head');
    hd.appendChild(el('span', '', '✨ 원터치 타이틀 선택'));
    const bX = el('button', 'ps-qt-close', '×'); bX.type = 'button';
    bX.addEventListener('click', hideQuickTitleBar);
    hd.appendChild(bX);
    quickTitleEl.appendChild(hd);

    const groups = getTitleGroups();
    const tabs = el('div', 'ps-qt-tabs');
    groups.forEach((g) => {
      const b = el('button', 'ps-qt-tab' + (subState.titleCat === g.id ? ' active' : ''), g.name); b.type = 'button';
      b.addEventListener('click', () => { subState.titleCat = g.id; showQuickTitleBar(); });
      tabs.appendChild(b);
    });
    quickTitleEl.appendChild(tabs);

    const grp = groups.find((g) => g.id === subState.titleCat) || groups[0];
    const items = el('div', 'ps-qt-items');
    grp.items.forEach((it) => {
      const b = el('button', 'ps-qt-item', it.text); b.type = 'button';
      b.style.fontFamily = it.fam;
      b.addEventListener('click', () => applyOneTouchTitle(it));
      items.appendChild(b);
    });
    quickTitleEl.appendChild(items);
    quickTitleEl.classList.remove('hidden');
  }

  function hideQuickTitleBar() {
    if (quickTitleEl) quickTitleEl.classList.add('hidden');
  }

  function buildTextPanel(wrap) {
    /* 원터치 타이틀 6묶음 빠른 바 */
    const qtRow = el('div', 'ps-row-bar');
    const bQt = el('button', 'ps-chip pri', '✨ 원터치 타이틀(사진 1탭)'); bQt.type = 'button';
    bQt.addEventListener('click', showQuickTitleBar);
    const bAutoCol = el('button', 'ps-chip', '🎨 자동색추천'); bAutoCol.type = 'button';
    bAutoCol.addEventListener('click', () => {
      if (!ensureReady()) return;
      const col = recommendTextColor(hooks.getBaseCanvas ? hooks.getBaseCanvas() : null);
      if (hooks.applyColor) hooks.applyColor(col, true);
      toast(col === '#111827' ? '밝은 사진 감지 → 짙은 글자색 추천 적용' : '어두운 사진 감지 → 밝은 글자색 추천 적용');
    });
    qtRow.append(bQt, bAutoCol);
    wrap.appendChild(qtRow);

    /* 타이틀 6묶음 인라인 바로가기 */
    const groups = getTitleGroups();
    const tTabs = el('div', 'ps-sub-tabs cols-6');
    groups.forEach((g) => {
      const b = el('button', 'ps-sub-tab' + (subState.titleCat === g.id ? ' active' : ''), g.name); b.type = 'button';
      b.addEventListener('click', () => { subState.titleCat = g.id; renderActivePanel(); });
      tTabs.appendChild(b);
    });
    wrap.appendChild(tTabs);

    const curG = groups.find((g) => g.id === subState.titleCat) || groups[0];
    const tGrid = el('div', 'ps-btn-grid cols-3');
    curG.items.forEach((it) => {
      const b = el('button', 'ps-chip', it.text); b.type = 'button';
      b.style.fontFamily = it.fam;
      b.addEventListener('click', () => applyOneTouchTitle(it));
      tGrid.appendChild(b);
    });
    wrap.appendChild(tGrid);

    /* 정렬 / 그림자 / 순서 / 복제 확장 바 */
    const actRow = el('div', 'ps-row-bar');
    [['left','좌'],['center','중'],['right','우']].forEach(([al, lb]) => {
      const b = el('button', 'ps-chip', lb + '정렬'); b.type = 'button';
      b.addEventListener('click', () => { if (ensureReady() && hooks.updateSelected) hooks.updateSelected({ align: al }, true); });
      actRow.appendChild(b);
    });
    const bSh = el('button', 'ps-chip', '그림자'); bSh.type = 'button';
    bSh.addEventListener('click', () => {
      if (!ensureReady() || !hooks.getSelected || !hooks.updateSelected) return;
      const sel = hooks.getSelected();
      hooks.updateSelected({ shadow: !(sel && sel.shadow) }, true);
    });
    const bDup = el('button', 'ps-chip', '복제'); bDup.type = 'button';
    bDup.addEventListener('click', () => { if (ensureReady() && hooks.duplicateSelected) hooks.duplicateSelected(); });
    const bUp = el('button', 'ps-chip', '앞으로'); bUp.type = 'button';
    bUp.addEventListener('click', () => { if (ensureReady() && hooks.reorderSelected) hooks.reorderSelected(1); });
    const bDn = el('button', 'ps-chip', '뒤로'); bDn.type = 'button';
    bDn.addEventListener('click', () => { if (ensureReady() && hooks.reorderSelected) hooks.reorderSelected(-1); });
    actRow.append(bSh, bDup, bUp, bDn);
    wrap.appendChild(actRow);

    /* 내 문구 저장 / 불러오기 */
    const pRow = el('div', 'ps-row-bar');
    const bSaveP = el('button', 'ps-chip', '+ 현재 문구 저장'); bSaveP.type = 'button';
    bSaveP.addEventListener('click', () => {
      const txt = hooks && hooks.getCurrentTextInput ? hooks.getCurrentTextInput() : '';
      const val = (txt && txt.trim()) ? txt.trim() : (prompt('자주 쓸 문구를 입력하세요') || '').trim();
      if (!val) return;
      savePhrase(val); toast('문구 저장 완료'); renderActivePanel();
    });
    pRow.appendChild(bSaveP);
    listPhrases().slice(0, 6).forEach((ph) => {
      const chip = el('button', 'ps-chip', ph.length > 8 ? ph.slice(0, 8) + '…' : ph); chip.type = 'button'; chip.title = ph;
      chip.addEventListener('click', () => {
        if (!ensureReady()) return;
        applyOneTouchTitle({ text: ph, fam: "'Noto Sans KR', sans-serif", bold: true, bgStyle: 'stroke', shadow: true, size: 22 });
      });
      pRow.appendChild(chip);
    });
    wrap.appendChild(pRow);
  }

  /* --- 7. 스티커 패널 (도형28 + 이모지40 + 웹북6 + 날짜/날씨 + 내사진) --- */
  function buildStickerPanel(wrap) {
    const tabBar = el('div', 'ps-sub-tabs cols-5');
    [['shape','도형28'],['emoji','이모지'],['webbook','웹북'],['info','날짜·날씨'],['photo','내사진']].forEach(([k, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.stickerCat === k ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => {
        subState.stickerCat = k;
        if (hooks && hooks.onStickerCatChange) hooks.onStickerCatChange(k);
        renderActivePanel();
      });
      tabBar.appendChild(b);
    });
    wrap.appendChild(tabBar);

    if (subState.stickerCat === 'shape') {
      const extRow = el('div', 'ps-btn-grid cols-4');
      EXTRA_SHAPES.forEach((sh) => {
        const b = el('button', 'ps-chip', '+ ' + sh.name); b.type = 'button';
        b.addEventListener('click', () => { if (ensureReady() && hooks.addShape) hooks.addShape(sh.id); });
        extRow.appendChild(b);
      });
      wrap.appendChild(extRow);
      wrap.appendChild(el('div', 'ps-mini-tip', '아래 기본 도형 24종 + 채움/굵기/가리기(모자이크·흐림) 그대로 사용'));
      return;
    }

    if (subState.stickerCat === 'emoji') {
      EMOJI_GROUPS.forEach((eg) => {
        const row = el('div', 'ps-emoji-row');
        row.appendChild(el('span', 'ps-mini-lbl', eg.label));
        eg.list.forEach((em) => {
          const b = el('button', 'ps-emoji-btn', em); b.type = 'button';
          b.addEventListener('click', () => { if (ensureReady() && hooks.addEmojiSticker) hooks.addEmojiSticker(em); });
          row.appendChild(b);
        });
        wrap.appendChild(row);
      });
      return;
    }

    if (subState.stickerCat === 'webbook') {
      const grid = el('div', 'ps-btn-grid cols-3');
      WEBBOOK_STICKERS.forEach((wb) => {
        const b = el('button', 'ps-chip', wb.name); b.type = 'button';
        b.addEventListener('click', () => { if (ensureReady() && hooks.addShape) hooks.addShape(wb.id); });
        grid.appendChild(b);
      });
      wrap.appendChild(grid);
      wrap.appendChild(el('div', 'ps-mini-tip', '웹북 표지용 천조각·단추·라벨 장식 (색상·투명도 자유 변경)'));
      return;
    }

    if (subState.stickerCat === 'info') {
      const dt = getTodayStrs();
      const r1 = el('div', 'ps-btn-grid cols-3');
      [
        { label: '📅 ' + dt.dot, text: '📅 ' + dt.dot, fam: "'JetBrains Mono', monospace", bgStyle: 'pill' },
        { label: '🗓 ' + dt.en,  text: dt.en,          fam: "'Oswald', sans-serif",        bgStyle: 'stroke' },
        { label: '📌 ' + dt.ko,  text: dt.ko,          fam: "'Jua', sans-serif",           bgStyle: 'pill' }
      ].forEach((dObj) => {
        const b = el('button', 'ps-chip', dObj.label); b.type = 'button';
        b.addEventListener('click', () => applyOneTouchTitle({ text: dObj.text, fam: dObj.fam, bold: true, bgStyle: dObj.bgStyle, shadow: false, size: 18 }));
        r1.appendChild(b);
      });
      wrap.appendChild(r1);
      const r2 = el('div', 'ps-btn-grid cols-3');
      WEATHER_STICKERS.forEach((wObj) => {
        const b = el('button', 'ps-chip', wObj.icon + ' ' + wObj.label); b.type = 'button';
        b.addEventListener('click', () => applyOneTouchTitle({ text: wObj.icon + ' ' + wObj.label, fam: "'Noto Sans KR', sans-serif", bold: true, bgStyle: 'pill', shadow: false, size: 18 }));
        r2.appendChild(b);
      });
      wrap.appendChild(r2);
      return;
    }

    if (subState.stickerCat === 'photo') {
      const r = el('div', 'ps-row-bar');
      [['circle','원형 잘라 추가'],['rect','사각 잘라 추가']].forEach(([sh, lb]) => {
        const b = el('button', 'ps-chip' + (subState.photoShape === sh ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => { subState.photoShape = sh; renderActivePanel(); });
        r.appendChild(b);
      });
      const bAdd = el('button', 'ps-chip pri', '+ 내 사진 고르기'); bAdd.type = 'button';
      bAdd.addEventListener('click', () => {
        if (!ensureReady()) return;
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.addEventListener('change', () => {
          const f = inp.files && inp.files[0]; if (!f) return;
          const u = URL.createObjectURL(f);
          if (hooks && hooks.addPhotoSticker) hooks.addPhotoSticker(u, subState.photoShape);
        });
        inp.click();
      });
      r.appendChild(bAdd);
      wrap.appendChild(r);
      wrap.appendChild(el('div', 'ps-mini-tip', '고른 사진을 원형·사각 스티커로 추가해 크기/회전/투명도를 자유 조절'));
    }
  }

  /* --- 8. 회전 패널 (90° · 좌우/상하 반전 · 인터랙티브 수평 눈금자) --- */
  function buildRotatePanel(wrap) {
    const PE = window.ProEffects; if (!PE) return;
    const cfg = getCfg(), geo = Object.assign(PE.defaultGeo(), cfg.geo || {});

    const row = el('div', 'ps-btn-grid cols-5');
    [
      ['↺ 좌90°', () => patchCfg({ geo: Object.assign({}, geo, { rot90: (geo.rot90 + 270) % 360 }) }, true)],
      ['↻ 우90°', () => patchCfg({ geo: Object.assign({}, geo, { rot90: (geo.rot90 + 90) % 360 }) }, true)],
      ['⇄ 좌우',  () => patchCfg({ geo: Object.assign({}, geo, { flipH: !geo.flipH }) }, true)],
      ['⇅ 상하',  () => patchCfg({ geo: Object.assign({}, geo, { flipV: !geo.flipV }) }, true)],
      ['초기화',  () => patchCfg({ geo: Object.assign({}, geo, { rot90: 0, fineRot: 0, flipH: false, flipV: false }) }, true)]
    ].forEach(([lb, fn]) => {
      const b = el('button', 'ps-chip', lb); b.type = 'button';
      b.addEventListener('click', () => { if (!ensureReady()) return; fn(); renderActivePanel(); });
      row.appendChild(b);
    });
    wrap.appendChild(row);

    /* 수평 눈금자 위젯 (터치·드래그 -45° ~ +45°, 0° 자석 스냅) */
    const curFine = Number(geo.fineRot) || 0;
    const dial = el('div', 'ps-ruler-wrap');
    const valBadge = el('div', 'ps-ruler-val', (curFine >= 0 ? '+' : '') + curFine.toFixed(1) + '°');
    const track = el('div', 'ps-ruler-track');
    const ticks = el('div', 'ps-ruler-ticks');
    for (let deg = -45; deg <= 45; deg += 3) {
      const tk = el('span', 'ps-rtick' + (deg === 0 ? ' zero' : (deg % 15 === 0 ? ' major' : '')));
      ticks.appendChild(tk);
    }
    const needle = el('div', 'ps-ruler-needle');
    track.append(ticks, needle);
    dial.append(valBadge, track);

    const updateRulerPos = (deg) => {
      valBadge.textContent = (deg > 0 ? '+' : '') + deg.toFixed(1) + '°';
      ticks.style.transform = 'translateX(' + (-deg * 3.2).toFixed(1) + 'px)';
    };
    updateRulerPos(curFine);

    let dragR = null;
    track.addEventListener('pointerdown', (e) => {
      if (!ensureReady()) return;
      e.preventDefault(); try { track.setPointerCapture(e.pointerId); } catch (_) {}
      dragR = { pid: e.pointerId, startX: e.clientX, startDeg: Number((getCfg().geo || {}).fineRot) || 0 };
    });
    track.addEventListener('pointermove', (e) => {
      if (!dragR || e.pointerId !== dragR.pid) return;
      let next = Math.max(-45, Math.min(45, dragR.startDeg - (e.clientX - dragR.startX) * 0.25));
      if (Math.abs(next) <= 1.2) next = 0;
      next = Math.round(next * 10) / 10;
      updateRulerPos(next);
      const curG = Object.assign(PE.defaultGeo(), getCfg().geo || {});
      patchCfg({ geo: Object.assign({}, curG, { fineRot: next }) }, false);
    });
    const endR = (e) => { if (dragR && e.pointerId === dragR.pid) dragR = null; };
    track.addEventListener('pointerup', endR); track.addEventListener('pointercancel', endR);
    wrap.appendChild(dial);
  }

  function renderActivePanel() {
    if (!panelEl) return;
    panelEl.textContent = '';
    if (activeTool === 'filter') buildFilterPanel(panelEl);
    else if (activeTool === 'adjust') buildAdjustPanel(panelEl);
    else if (activeTool === 'crop') buildCropPanel(panelEl);
    else if (activeTool === 'border') buildBorderPanel(panelEl);
    else if (activeTool === 'effect') buildEffectPanel(panelEl);
    else if (activeTool === 'text') buildTextPanel(panelEl);
    else if (activeTool === 'sticker') buildStickerPanel(panelEl);
    else if (activeTool === 'rotate') buildRotatePanel(panelEl);
  }

  function init(opts) {
    hooks = opts || {};
    hostEl = opts.hostEl || document.getElementById('proStudioHost');
    gridEl = opts.gridEl || document.getElementById('proToolGrid');
    panelEl = opts.panelEl || document.getElementById('proToolPanel');
    quickTitleEl = opts.quickTitleEl || document.getElementById('ovQuickTitleBar');
    renderToolGrid();
    renderActivePanel();
  }

  function invalidateThumbs() { thumbCacheKey = ''; thumbMap = {}; }

  return {
    FONT_GROUPS, ALL_FONTS, TOOL_MENUS, EMOJI_GROUPS, WEBBOOK_STICKERS, WEATHER_STICKERS, EXTRA_SHAPES, ADJ_GROUPS,
    loadFontLazy, ensureFontsReady, findFontInfo, getTitleGroups, recommendTextColor,
    listPhrases, savePhrase, deletePhrase,
    init, setTool, getTool: () => activeTool, getCanvasMode,
    getStickerCat: () => subState.stickerCat,
    refresh: renderActivePanel, invalidateThumbs,
    showQuickTitleBar, hideQuickTitleBar
  };
})();
