/* =========================================================================
 * PicBox v2.5.1 · ProStudio Controller (js/pro-studio.js)
 * - 텍스트 부제목 '글꼴28 · 배경5종' (말줄임표 제거) & 샘플 기본값 '가늘게'
 * - 스마트 번호넣기 파서 (1 / 01 / a / A / - 1 - 등) + 최근 사용 샘플 4개
 * - 테두리 날짜 검은입력창 삭제 + 이미지 위 직접 편집 날짜 연동
 * - 스티커 '내사진' +추가사진넣기 1줄 고정
 * ========================================================================= */
window.ProStudio = (function () {
  const PHRASE_KEY = 'picbox_saved_phrases_v2';
  const RECENT_COL_KEY = 'picbox_recent_colors_v2';
  const RECENT_NUM_KEY = 'picbox_recent_autonum_v2';
  const FONT_CACHE = 'picbox-fonts-v2';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const FONT_GROUPS = Object.freeze([
    {
      label: '한글 무료 폰트 (36종)',
      items: [
        { name: '본고딕',       family: 'Noto Sans KR',            fam: "'Noto Sans KR', sans-serif",            file: 'noto-sans-kr.woff2',       gf: 'Noto+Sans+KR:wght@400;700;900',       sample: '깔끔한 기본 고딕' },
        { name: '본명조',       family: 'Noto Serif KR',           fam: "'Noto Serif KR', serif",                file: 'noto-serif-kr.woff2',      gf: 'Noto+Serif+KR:wght@400;700',          sample: '서정적 명조 감성' },
        { name: '배민 주아체',   family: 'Jua',                     fam: "'Jua', sans-serif",                     file: 'jua.woff2',                gf: 'Jua',                                 sample: '둥글고 귀여운 글씨' },
        { name: '나눔손글씨 펜', family: 'Nanum Pen Script',        fam: "'Nanum Pen Script', cursive",           file: 'nanum-pen.woff2',          gf: 'Nanum+Pen+Script',                    sample: '감성 가득 손글씨' },
        { name: '검은고딕',     family: 'Black Han Sans',          fam: "'Black Han Sans', sans-serif",          file: 'black-han-sans.woff2',     gf: 'Black+Han+Sans',                      sample: '힘있는 제목 타이틀' },
        { name: '배민 도현체',   family: 'Do Hyeon',                fam: "'Do Hyeon', sans-serif",                file: 'do-hyeon.woff2',           gf: 'Do+Hyeon',                            sample: '또렷한 포스터 제목' },
        { name: '고운바탕',     family: 'Gowun Batang',            fam: "'Gowun Batang', serif",                 file: 'gowun-batang.woff2',       gf: 'Gowun+Batang:wght@400;700',           sample: '고운 시 한 편' },
        { name: '고운돋움',     family: 'Gowun Dodum',             fam: "'Gowun Dodum', sans-serif",             file: 'gowun-dodum.woff2',        gf: 'Gowun+Dodum',                         sample: '단정하고 부드러운' },
        { name: '송명',         family: 'Song Myung',              fam: "'Song Myung', serif",                   file: 'song-myung.woff2',         gf: 'Song+Myung',                          sample: '클래식 감성 글꼴' },
        { name: '해바라기',     family: 'Sunflower',               fam: "'Sunflower', sans-serif",               file: 'sunflower.woff2',          gf: 'Sunflower:wght@500;700',              sample: '따뜻하고 밝은 하루' },
        { name: '나눔고딕',     family: 'Nanum Gothic',            fam: "'Nanum Gothic', sans-serif",            file: '',                         gf: 'Nanum+Gothic:wght@400;700;800',       sample: '정석 깔끔 산세리프' },
        { name: '나눔명조',     family: 'Nanum Myeongjo',          fam: "'Nanum Myeongjo', serif",               file: '',                         gf: 'Nanum+Myeongjo:wght@400;700',         sample: '단아한 편지와 기록' },
        { name: '나눔붓글씨',   family: 'Nanum Brush Script',      fam: "'Nanum Brush Script', cursive",         file: '',                         gf: 'Nanum+Brush+Script',                  sample: '멋스러운 붓 캘리' },
        { name: '개구쟁이',     family: 'Gaegu',                   fam: "'Gaegu', cursive",                      file: '',                         gf: 'Gaegu:wght@400;700',                  sample: '친근한 귀염 손글씨' },
        { name: '감자꽃',       family: 'Gamja Flower',            fam: "'Gamja Flower', cursive",               file: '',                         gf: 'Gamja+Flower',                        sample: '아기자기 일기장체' },
        { name: '귀여운폰트',   family: 'Cute Font',               fam: "'Cute Font', cursive",                  file: '',                         gf: 'Cute+Font',                           sample: '톡톡 튀는 아기감성' },
        { name: '연성체',       family: 'Yeon Sung',               fam: "'Yeon Sung', cursive",                  file: '',                         gf: 'Yeon+Sung',                           sample: '멋진 캘리 포스터' },
        { name: '동글',         family: 'Dongle',                  fam: "'Dongle', sans-serif",                  file: '',                         gf: 'Dongle:wght@400;700',                 sample: '몽글몽글 둥근 제목' },
        { name: '플렉스고딕',   family: 'IBM Plex Sans KR',        fam: "'IBM Plex Sans KR', sans-serif",        file: '',                         gf: 'IBM+Plex+Sans+KR:wght@400;700',       sample: '세련된 현대 고딕' },
        { name: '고딕 A1',      family: 'Gothic A1',               fam: "'Gothic A1', sans-serif",               file: '',                         gf: 'Gothic+A1:wght@400;700',              sample: '균형 잡힌 깔끔 고딕' },
        { name: '함렛명조',     family: 'Hahmlet',                 fam: "'Hahmlet', serif",                      file: '',                         gf: 'Hahmlet:wght@400;700',                sample: '깊이 있는 모던 명조' },
        { name: '하이멜로디',   family: 'Hi Melody',               fam: "'Hi Melody', cursive",                  file: '',                         gf: 'Hi+Melody',                           sample: '발랄한 감성 손글씨' },
        { name: '푸어스토리',   family: 'Poor Story',              fam: "'Poor Story', cursive",                 file: '',                         gf: 'Poor+Story',                          sample: '동화 같은 따뜻한체' },
        { name: '싱글데이',     family: 'Single Day',              fam: "'Single Day', cursive",                 file: '',                         gf: 'Single+Day',                          sample: '편안한 일상 손글씨' },
        { name: '독도체',       family: 'Dokdo',                   fam: "'Dokdo', cursive",                      file: '',                         gf: 'Dokdo',                               sample: '힘찬 붓터치 여행' },
        { name: '동해독도',     family: 'East Sea Dokdo',          fam: "'East Sea Dokdo', cursive",             file: '',                         gf: 'East+Sea+Dokdo',                      sample: '시원한 바다 캘리' },
        { name: '구기체',       family: 'Gugi',                    fam: "'Gugi', sans-serif",                    file: '',                         gf: 'Gugi',                                sample: '개성 있는 간판체' },
        { name: '산하엽',       family: 'Diphylleia',              fam: "'Diphylleia', serif",                   file: '',                         gf: 'Diphylleia',                          sample: '투명하고 고운 명조' },
        { name: '모이라이',     family: 'Moirai One',              fam: "'Moirai One', cursive",                 file: '',                         gf: 'Moirai+One',                          sample: '몽환적 선 장식체' },
        { name: '스타일리시',   family: 'Stylish',                 fam: "'Stylish', sans-serif",                 file: '',                         gf: 'Stylish',                             sample: '부드러운 감성 돋움' },
        { name: '나눔코딩',     family: 'Nanum Gothic Coding',     fam: "'Nanum Gothic Coding', monospace",      file: '',                         gf: 'Nanum+Gothic+Coding:wght@400;700',    sample: '2026.05.12 기록체' },
        { name: '오르빗',       family: 'Orbit',                   fam: "'Orbit', sans-serif",                   file: '',                         gf: 'Orbit',                               sample: '미래지향 깔끔 고딕' },
        { name: '흑백사진',     family: 'Black And White Picture', fam: "'Black And White Picture', sans-serif", file: '',                         gf: 'Black+And+White+Picture',             sample: '복고풍 필름 타이틀' },
        { name: '베이글팻',     family: 'Bagel Fat One',           fam: "'Bagel Fat One', cursive",              file: '',                         gf: 'Bagel+Fat+One',                       sample: '통통 튀는 빵글제목' },
        { name: '가석체',       family: 'Gasoek One',              fam: "'Gasoek One', sans-serif",              file: '',                         gf: 'Gasoek+One',                          sample: '묵직한 포스터 임팩트' },
        { name: '기랑해랑',     family: 'Kirang Haerang',          fam: "'Kirang Haerang', cursive",             file: '',                         gf: 'Kirang+Haerang',                      sample: '유쾌한 축제 캘리' }
      ]
    },
    {
      label: '영문 무료 폰트 (36종)',
      items: [
        { name: 'Roboto',             family: 'Roboto',             fam: "'Roboto', sans-serif",             file: 'roboto.woff2',           gf: 'Roboto:wght@400;700',             sample: 'Clean Modern 123' },
        { name: 'Playfair Display',   family: 'Playfair Display',   fam: "'Playfair Display', serif",        file: 'playfair-display.woff2', gf: 'Playfair+Display:wght@400;700',   sample: 'Classic Editorial' },
        { name: 'Montserrat',         family: 'Montserrat',         fam: "'Montserrat', sans-serif",         file: 'montserrat.woff2',       gf: 'Montserrat:wght@400;700',         sample: 'BOLD GEOMETRIC' },
        { name: 'Pacifico',           family: 'Pacifico',           fam: "'Pacifico', cursive",              file: 'pacifico.woff2',         gf: 'Pacifico',                        sample: 'Sweet Memories' },
        { name: 'JetBrains Mono',     family: 'JetBrains Mono',     fam: "'JetBrains Mono', monospace",      file: 'jetbrains-mono.woff2',   gf: 'JetBrains+Mono:wght@400;700',     sample: 'PICBOX 2026.12' },
        { name: 'Dancing Script',     family: 'Dancing Script',     fam: "'Dancing Script', cursive",        file: 'dancing-script.woff2',   gf: 'Dancing+Script:wght@400;700',     sample: 'Lovely Day' },
        { name: 'Oswald',             family: 'Oswald',             fam: "'Oswald', sans-serif",             file: 'oswald.woff2',           gf: 'Oswald:wght@400;700',             sample: 'STRONG IMPACT' },
        { name: 'Lora',               family: 'Lora',               fam: "'Lora', serif",                    file: 'lora.woff2',             gf: 'Lora:wght@400;700',               sample: 'Warm Travel Story' },
        { name: 'Bebas Neue',         family: 'Bebas Neue',         fam: "'Bebas Neue', sans-serif",         file: 'bebas-neue.woff2',       gf: 'Bebas+Neue',                      sample: 'CINEMA POSTER' },
        { name: 'Caveat',             family: 'Caveat',             fam: "'Caveat', cursive",                file: 'caveat.woff2',           gf: 'Caveat:wght@500;700',             sample: 'Sketch Note' },
        { name: 'Inter',              family: 'Inter',              fam: "'Inter', sans-serif",              file: '',                       gf: 'Inter:wght@400;700',              sample: 'Crisp UI Sans' },
        { name: 'Open Sans',          family: 'Open Sans',          fam: "'Open Sans', sans-serif",          file: '',                       gf: 'Open+Sans:wght@400;700',          sample: 'Friendly Readable' },
        { name: 'Nunito',             family: 'Nunito',             fam: "'Nunito', sans-serif",             file: '',                       gf: 'Nunito:wght@400;700',             sample: 'Soft Round Family' },
        { name: 'Quicksand',          family: 'Quicksand',          fam: "'Quicksand', sans-serif",          file: '',                       gf: 'Quicksand:wght@500;700',          sample: 'Light Warm Day' },
        { name: 'Sacramento',         family: 'Sacramento',         fam: "'Sacramento', cursive",            file: '',                       gf: 'Sacramento',                      sample: 'Handwritten Love' },
        { name: 'Space Mono',         family: 'Space Mono',         fam: "'Space Mono', monospace",          file: '',                       gf: 'Space+Mono:wght@400;700',         sample: '2026.05.12 MON' },
        { name: 'Great Vibes',        family: 'Great Vibes',        fam: "'Great Vibes', cursive",           file: '',                       gf: 'Great+Vibes',                     sample: 'Happy Celebration' },
        { name: 'Righteous',          family: 'Righteous',          fam: "'Righteous', sans-serif",          file: '',                       gf: 'Righteous',                       sample: 'PARTY TIME' },
        { name: 'Poppins',            family: 'Poppins',            fam: "'Poppins', sans-serif",            file: '',                       gf: 'Poppins:wght@400;700',            sample: 'Geometric Chic' },
        { name: 'Lato',               family: 'Lato',               fam: "'Lato', sans-serif",               file: '',                       gf: 'Lato:wght@400;700',               sample: 'Balanced Daily' },
        { name: 'Plus Jakarta Sans',  family: 'Plus Jakarta Sans',  fam: "'Plus Jakarta Sans', sans-serif",  file: '',                       gf: 'Plus+Jakarta+Sans:wght@400;700',  sample: 'Modern Editorial' },
        { name: 'Comfortaa',          family: 'Comfortaa',          fam: "'Comfortaa', sans-serif",          file: '',                       gf: 'Comfortaa:wght@400;700',          sample: 'Warm Rounded Joy' },
        { name: 'Fredoka',            family: 'Fredoka',            fam: "'Fredoka', sans-serif",            file: '',                       gf: 'Fredoka:wght@400;700',            sample: 'Playful Family' },
        { name: 'Baloo 2',            family: 'Baloo 2',            fam: "'Baloo 2', sans-serif",            file: '',                       gf: 'Baloo+2:wght@500;700',            sample: 'Cozy Friendly' },
        { name: 'Cinzel',             family: 'Cinzel',             fam: "'Cinzel', serif",                  file: '',                       gf: 'Cinzel:wght@400;700',             sample: 'GRAND JOURNEY' },
        { name: 'Abril Fatface',      family: 'Abril Fatface',      fam: "'Abril Fatface', serif",           file: '',                       gf: 'Abril+Fatface',                   sample: 'Magazine Cover' },
        { name: 'Anton',              family: 'Anton',              fam: "'Anton', sans-serif",              file: '',                       gf: 'Anton',                           sample: 'BOLD HEADLINE' },
        { name: 'Satisfy',            family: 'Satisfy',            fam: "'Satisfy', cursive",               file: '',                       gf: 'Satisfy',                         sample: 'Dreamy Script' },
        { name: 'Amatic SC',          family: 'Amatic SC',          fam: "'Amatic SC', cursive",             file: '',                       gf: 'Amatic+SC:wght@400;700',          sample: 'HANDCRAFT MOOD' },
        { name: 'Shadows Into Light', family: 'Shadows Into Light', fam: "'Shadows Into Light', cursive",    file: '',                       gf: 'Shadows+Into+Light',              sample: 'Soft Diary Note' },
        { name: 'IBM Plex Mono',      family: 'IBM Plex Mono',      fam: "'IBM Plex Mono', monospace",       file: '',                       gf: 'IBM+Plex+Mono:wght@400;700',      sample: '2026-04-21 LOG' },
        { name: 'Fira Code',          family: 'Fira Code',          fam: "'Fira Code', monospace",           file: '',                       gf: 'Fira+Code:wght@400;700',          sample: '04.21 TIMELINE' },
        { name: 'Inconsolata',        family: 'Inconsolata',        fam: "'Inconsolata', monospace",         file: '',                       gf: 'Inconsolata:wght@400;700',        sample: 'CLEAN STAMP 99' },
        { name: 'Lobster',            family: 'Lobster',            fam: "'Lobster', cursive",               file: '',                       gf: 'Lobster',                         sample: 'Special Moment' },
        { name: 'Permanent Marker',   family: 'Permanent Marker',   fam: "'Permanent Marker', cursive",      file: '',                       gf: 'Permanent+Marker',                sample: 'FESTIVAL DAY!' },
        { name: 'Bangers',            family: 'Bangers',            fam: "'Bangers', cursive",               file: '',                       gf: 'Bangers',                         sample: 'HAPPY PARTY!' }
      ]
    }
  ]);

  const ALL_FONTS = FONT_GROUPS[0].items.concat(FONT_GROUPS[1].items);
  const loadedFonts = new Set(), loadingPromises = {};
  const findFontInfo = (famStr) => (!famStr ? ALL_FONTS[0] : (ALL_FONTS.find((f) => f.fam === famStr || famStr.includes(f.family)) || ALL_FONTS[0]));

  function loadFontLazy(famStr) {
    const info = findFontInfo(famStr);
    if (!info || loadedFonts.has(info.family)) return Promise.resolve(true);
    if (loadingPromises[info.family]) return loadingPromises[info.family];
    loadingPromises[info.family] = (async () => {
      if (typeof FontFace !== 'undefined' && info.file) {
        const localUrl = './fonts/' + info.file;
        try {
          let buf = null;
          if ('caches' in window) { const cache = await caches.open(FONT_CACHE); const hit = await cache.match(localUrl); if (hit && hit.ok) buf = await hit.arrayBuffer(); }
          if (!buf) {
            const res = await fetch(localUrl);
            if (res && res.ok) { const cp = res.clone(); buf = await res.arrayBuffer(); if ('caches' in window) { try { const cache = await caches.open(FONT_CACHE); await cache.put(localUrl, cp); } catch (_) {} } }
          }
          if (buf && buf.byteLength > 1024) { const ff = new FontFace(info.family, buf, { weight: '400 900' }); await ff.load(); document.fonts.add(ff); loadedFonts.add(info.family); return true; }
        } catch (_) {}
      }
      try {
        const id = 'pb_gf_' + info.family.replace(/\s+/g, '_');
        if (!document.getElementById(id) && info.gf) { const link = document.createElement('link'); link.id = id; link.rel = 'stylesheet'; link.href = 'https://fonts.googleapis.com/css2?family=' + info.gf + '&display=swap'; document.head.appendChild(link); }
        if (document.fonts && document.fonts.load) { await Promise.race([Promise.all([document.fonts.load('400 20px "' + info.family + '"'), document.fonts.load('700 20px "' + info.family + '"')]), new Promise((r) => setTimeout(r, 1500))]); }
        loadedFonts.add(info.family);
      } catch (_) {}
      return true;
    })();
    return loadingPromises[info.family];
  }

  const KO_FAMILY_SET = new Set((FONT_GROUPS[0] && FONT_GROUPS[0].items || []).map((f) => f.family));
  const previewBatchLoaded = new Set();
  function injectSubsetLink(infos, textPool, linkId) {
    if (!infos.length || document.getElementById(linkId)) return;
    const uniqChars = Array.from(new Set(Array.from(textPool.replace(/\s+/g, ' ')))).join('').slice(0, 100);
    const link = document.createElement('link');
    link.id = linkId; link.rel = 'stylesheet';
    const famQuery = infos.map((f) => 'family=' + f.gf).join('&');
    link.href = 'https://fonts.googleapis.com/css2?' + famQuery + (uniqChars ? '&text=' + encodeURIComponent(uniqChars) : '') + '&display=swap';
    document.head.appendChild(link);
  }
  function loadFontPreviewBatch(items, batchKey) {
    if (!Array.isArray(items) || !items.length) return;
    const key = String(batchKey || '');
    if (key && previewBatchLoaded.has(key)) return;
    const koInfos = [], enInfos = [], seenFam = new Set();
    let koPool = '', enPool = '';
    items.forEach((it) => {
      if (!it) return;
      const info = findFontInfo(it.fam || it.family);
      if (!info || !info.gf || loadedFonts.has(info.family) || seenFam.has(info.family)) return;
      if (document.getElementById('pb_gf_' + info.family.replace(/\s+/g, '_'))) return;
      seenFam.add(info.family);
      const txt = String(it.text || it.sample || info.name || '');
      if (KO_FAMILY_SET.has(info.family)) { koInfos.push(info); koPool += txt; }
      else { enInfos.push(info); enPool += txt; }
    });
    if (key) previewBatchLoaded.add(key);
    const safeKey = key ? key.replace(/[^a-zA-Z0-9_-]/g, '_') : String(Date.now());
    injectSubsetLink(koInfos, koPool, 'pb_gfp_ko_' + safeKey);
    injectSubsetLink(enInfos, enPool, 'pb_gfp_en_' + safeKey);
  }
  function preloadFontGroup(groupIdx) {
    const grp = FONT_GROUPS[groupIdx];
    if (grp && Array.isArray(grp.items)) loadFontPreviewBatch(grp.items.slice(0, 9), 'grp_' + groupIdx + '_p0');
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
    const jobs = []; fams.forEach((f) => jobs.push(loadFontLazy(f)));
    if (jobs.length) await Promise.allSettled(jobs);
    if (document.fonts && document.fonts.ready) { try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]); } catch (_) {} }
  }

  function alphaToNum(str) {
    const up = str.toUpperCase();
    let v = 0;
    for (let i = 0; i < up.length; i++) v = v * 26 + (up.charCodeAt(i) - 64);
    return Math.max(0, v - 1);
  }
  function numToAlpha(idx, isUpper) {
    let n = Math.max(0, Math.floor(idx)), out = '';
    do { out = String.fromCharCode((isUpper ? 65 : 97) + (n % 26)) + out; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return out;
  }
  function parseAutoNumPattern(rawStr) {
    const s = String(rawStr == null ? '1' : rawStr).slice(0, 20);
    if (!s.trim()) return { kind: 'num', prefix: '', start: 1, pad: 0, suffix: '' };
    const cm = s.match(/^(.*?)([\u2460-\u2473])([^\u2460-\u2473]*)$/);
    if (cm) return { kind: 'circle', prefix: cm[1], start: cm[2].charCodeAt(0) - 0x2460 + 1, pad: 0, suffix: cm[3] };
    const nm = s.match(/^(.*?)(\d+)([^\d]*)$/);
    if (nm) {
      const ns = nm[2];
      return { kind: 'num', prefix: nm[1], start: parseInt(ns, 10), pad: (ns.length >= 2 && ns.startsWith('0')) ? ns.length : 0, suffix: nm[3] };
    }
    const am = s.match(/^(.*?)([a-zA-Z]+)([^a-zA-Z]*)$/);
    if (am) return { kind: 'alpha', prefix: am[1], start: alphaToNum(am[2]), upper: am[2] === am[2].toUpperCase(), suffix: am[3] };
    return { kind: 'num', prefix: s, start: 1, pad: 0, suffix: '' };
  }
  function formatPatternAt(rawStr, offset) {
    const p = parseAutoNumPattern(rawStr), off = Math.max(0, Math.floor(offset || 0));
    if (p.kind === 'circle') {
      const v = p.start + off;
      const body = (v >= 1 && v <= 20) ? String.fromCharCode(0x2460 + v - 1) : '(' + v + ')';
      return p.prefix + body + p.suffix;
    }
    if (p.kind === 'alpha') return p.prefix + numToAlpha(p.start + off, p.upper) + p.suffix;
    const v = p.start + off;
    const body = p.pad > 0 ? String(v).padStart(p.pad, '0') : String(v);
    return p.prefix + body + p.suffix;
  }
  function listRecentAutoNums() {
    const def = ['1', '01', 'a', '- 1 -'];
    try {
      const arr = JSON.parse(localStorage.getItem(RECENT_NUM_KEY) || 'null');
      if (Array.isArray(arr) && arr.length) return arr.filter((x) => typeof x === 'string' && x.trim()).slice(0, 4);
    } catch (_) {}
    return def;
  }
  function pushRecentAutoNum(pat) {
    const clean = String(pat || '').slice(0, 20); if (!clean.trim()) return listRecentAutoNums();
    const list = listRecentAutoNums().filter((x) => x !== clean);
    list.unshift(clean); if (list.length > 4) list.length = 4;
    try { localStorage.setItem(RECENT_NUM_KEY, JSON.stringify(list)); } catch (_) {}
    return list;
  }

  function getTodayStrs() {
    const d = new Date(), y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    return { dot: y + '.' + m + '.' + dd, en: months[d.getMonth()] + ' ' + dd + ', ' + y, ko: y + '년 ' + Number(m) + '월 ' + Number(dd) + '일' };
  }

  function getTitleGroups() {
    return [
      { id: 'daily', name: '일상', pages: [
        [
          { text: '고운바탕', fam: "'Gowun Batang', serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '고운돋움', fam: "'Gowun Dodum', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '본고딕', fam: "'Noto Sans KR', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: 'Roboto', fam: "'Roboto', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Inter', fam: "'Inter', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Open Sans', fam: "'Open Sans', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'en' }
        ],
        [
          { text: '플렉스고딕', fam: "'IBM Plex Sans KR', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '고딕 A1', fam: "'Gothic A1', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '함렛명조', fam: "'Hahmlet', serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: 'Poppins', fam: "'Poppins', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Lato', fam: "'Lato', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Jakarta', fam: "'Plus Jakarta Sans', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'en' }
        ]
      ] },
      { id: 'family', name: '가족', pages: [
        [
          { text: '주아체', fam: "'Jua', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: '해바라기', fam: "'Sunflower', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '동글', fam: "'Dongle', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 28, lang: 'ko' },
          { text: 'Nunito', fam: "'Nunito', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Quicksand', fam: "'Quicksand', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'en' },
          { text: 'Lora', fam: "'Lora', serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' }
        ],
        [
          { text: '하이멜로디', fam: "'Hi Melody', cursive", bold: false, bgStyle: 'none', shadow: false, size: 25, lang: 'ko' },
          { text: '푸어스토리', fam: "'Poor Story', cursive", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'ko' },
          { text: '싱글데이', fam: "'Single Day', cursive", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'ko' },
          { text: 'Comfortaa', fam: "'Comfortaa', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'en' },
          { text: 'Fredoka', fam: "'Fredoka', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Baloo 2', fam: "'Baloo 2', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' }
        ]
      ] },
      { id: 'travel', name: '여행', pages: [
        [
          { text: '송명', fam: "'Song Myung', serif", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: '도현체', fam: "'Do Hyeon', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: '나눔고딕', fam: "'Nanum Gothic', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: 'Playfair', fam: "'Playfair Display', serif", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'en' },
          { text: 'Bebas Neue', fam: "'Bebas Neue', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 25, lang: 'en' },
          { text: 'Oswald', fam: "'Oswald', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'en' }
        ],
        [
          { text: '독도체', fam: "'Dokdo', cursive", bold: false, bgStyle: 'none', shadow: false, size: 26, lang: 'ko' },
          { text: '동해독도', fam: "'East Sea Dokdo', cursive", bold: false, bgStyle: 'none', shadow: false, size: 28, lang: 'ko' },
          { text: '구기체', fam: "'Gugi', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'ko' },
          { text: 'Cinzel', fam: "'Cinzel', serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Abril', fam: "'Abril Fatface', serif", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'en' },
          { text: 'Anton', fam: "'Anton', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'en' }
        ]
      ] },
      { id: 'mood', name: '감성', pages: [
        [
          { text: '나눔펜', fam: "'Nanum Pen Script', cursive", bold: false, bgStyle: 'none', shadow: false, size: 28, lang: 'ko' },
          { text: '나눔명조', fam: "'Nanum Myeongjo', serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '나눔붓글씨', fam: "'Nanum Brush Script', cursive", bold: false, bgStyle: 'none', shadow: false, size: 26, lang: 'ko' },
          { text: 'Dancing', fam: "'Dancing Script', cursive", bold: false, bgStyle: 'none', shadow: false, size: 25, lang: 'en' },
          { text: 'Caveat', fam: "'Caveat', cursive", bold: false, bgStyle: 'none', shadow: false, size: 26, lang: 'en' },
          { text: 'Sacramento', fam: "'Sacramento', cursive", bold: false, bgStyle: 'none', shadow: false, size: 25, lang: 'en' }
        ],
        [
          { text: '산하엽', fam: "'Diphylleia', serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '모이라이', fam: "'Moirai One', cursive", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: '스타일리시', fam: "'Stylish', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'ko' },
          { text: 'Satisfy', fam: "'Satisfy', cursive", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'en' },
          { text: 'Amatic SC', fam: "'Amatic SC', cursive", bold: false, bgStyle: 'none', shadow: false, size: 26, lang: 'en' },
          { text: 'Shadows', fam: "'Shadows Into Light', cursive", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'en' }
        ]
      ] },
      { id: 'date', name: '날짜형', pages: [
        [
          { text: '본명조', fam: "'Noto Serif KR', serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'ko' },
          { text: '개구쟁이', fam: "'Gaegu', cursive", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: '감자꽃', fam: "'Gamja Flower', cursive", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: 'JetBrains', fam: "'JetBrains Mono', monospace", bold: false, bgStyle: 'none', shadow: false, size: 20, lang: 'en' },
          { text: 'Space Mono', fam: "'Space Mono', monospace", bold: false, bgStyle: 'none', shadow: false, size: 20, lang: 'en' },
          { text: 'Montserrat', fam: "'Montserrat', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'en' }
        ],
        [
          { text: '나눔코딩', fam: "'Nanum Gothic Coding', monospace", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'ko' },
          { text: '오르빗', fam: "'Orbit', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'ko' },
          { text: '흑백사진', fam: "'Black And White Picture', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: 'Plex Mono', fam: "'IBM Plex Mono', monospace", bold: false, bgStyle: 'none', shadow: false, size: 20, lang: 'en' },
          { text: 'Fira Code', fam: "'Fira Code', monospace", bold: false, bgStyle: 'none', shadow: false, size: 20, lang: 'en' },
          { text: 'Inconsolata', fam: "'Inconsolata', monospace", bold: false, bgStyle: 'none', shadow: false, size: 21, lang: 'en' }
        ]
      ] },
      { id: 'anniv', name: '기념일', pages: [
        [
          { text: '검은고딕', fam: "'Black Han Sans', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'ko' },
          { text: '연성체', fam: "'Yeon Sung', cursive", bold: false, bgStyle: 'none', shadow: false, size: 25, lang: 'ko' },
          { text: '귀여운폰트', fam: "'Cute Font', cursive", bold: false, bgStyle: 'none', shadow: false, size: 26, lang: 'ko' },
          { text: 'Pacifico', fam: "'Pacifico', cursive", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'en' },
          { text: 'Great Vibes', fam: "'Great Vibes', cursive", bold: false, bgStyle: 'none', shadow: false, size: 24, lang: 'en' },
          { text: 'Righteous', fam: "'Righteous', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' }
        ],
        [
          { text: '베이글팻', fam: "'Bagel Fat One', cursive", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'ko' },
          { text: '가석체', fam: "'Gasoek One', sans-serif", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'ko' },
          { text: '기랑해랑', fam: "'Kirang Haerang', cursive", bold: false, bgStyle: 'none', shadow: false, size: 25, lang: 'ko' },
          { text: 'Lobster', fam: "'Lobster', cursive", bold: false, bgStyle: 'none', shadow: false, size: 23, lang: 'en' },
          { text: 'Marker', fam: "'Permanent Marker', cursive", bold: false, bgStyle: 'none', shadow: false, size: 22, lang: 'en' },
          { text: 'Bangers', fam: "'Bangers', cursive", bold: false, bgStyle: 'none', shadow: false, size: 25, lang: 'en' }
        ]
      ] }
    ];
  }

  function recommendTextColor(canvas) {
    if (!canvas || !(canvas.width > 0 && canvas.height > 0)) return '#ffffff';
    const tmp = document.createElement('canvas'); tmp.width = 24; tmp.height = 24;
    try {
      const ctx = tmp.getContext('2d'); ctx.drawImage(canvas, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data; let sum = 0, cnt = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; cnt++; }
      return (cnt ? (sum / cnt) : 120) > 148 ? '#111827' : '#ffffff';
    } catch (_) { return '#ffffff'; } finally { tmp.width = 0; tmp.height = 0; }
  }

  const EMOJI_GROUPS = Object.freeze([
    { label: '표정', list: ['😊','😍','🥰','🥳','😎','🤩','🥹','🫶'] },
    { label: '하트', list: ['❤️','🧡','💛','💚','💙','💜','✨','🌟'] },
    { label: '자연', list: ['🌸','🌿','🍀','🌻','🌈','☀️','🌙','❄️'] },
    { label: '기념', list: ['🎂','🎉','🎁','💐','💍','🎓','🎈','📷'] },
    { label: '일상', list: ['☕','🍰','✈️','🚗','🏡','🎵','📌','🔖'] }
  ]);
  const WEBBOOK_STICKERS = Object.freeze([
    { id: 'patchRect', name: '천조각' }, { id: 'patchHeart', name: '하트패치' },
    { id: 'button4', name: '4구단추' }, { id: 'button2', name: '2구단추' },
    { id: 'labelTag', name: '라벨태그' }, { id: 'laceStrip', name: '레이스띠' }
  ]);
  const WEATHER_STICKERS = Object.freeze([
    { id: 'sunny', icon: '☀️', label: '맑음 22°C' }, { id: 'partly', icon: '⛅', label: '구름 19°C' },
    { id: 'cloudy', icon: '☁️', label: '흐림 17°C' }, { id: 'rainy', icon: '🌧️', label: '비 15°C' },
    { id: 'snowy', icon: '❄️', label: '눈 -1°C' }, { id: 'windy', icon: '🍃', label: '바람 18°C' }
  ]);
  const EXTRA_SHAPES = Object.freeze([
    { id: 'tape', name: '테이프' }, { id: 'tapeDot', name: '도트테잎' },
    { id: 'pin', name: '압정핀' }, { id: 'clip', name: '클립' }
  ]);
  const ADJ_GROUPS = Object.freeze({
    basic: [
      { key: 'brightness', label: '밝기', min: -100, max: 100 }, { key: 'contrast', label: '대비', min: -100, max: 100 },
      { key: 'saturation', label: '채도', min: -100, max: 100 }, { key: 'sharpness', label: '선명도', min: 0, max: 100 },
      { key: 'temp', label: '색온도', min: -100, max: 100 }, { key: 'tint', label: '색조', min: -100, max: 100 },
      { key: 'exposure', label: '노출', min: -100, max: 100 }, { key: 'highlights', label: '하이라이트', min: -100, max: 100 },
      { key: 'shadows', label: '그림자', min: -100, max: 100 }
    ],
    detail: [{ key: 'detail', label: '디테일', min: 0, max: 100 }, { key: 'structure', label: '구조', min: -100, max: 100 }, { key: 'clarity', label: '또렷함', min: -100, max: 100 }],
    color: [{ key: 'red', label: '빨강', min: -100, max: 100 }, { key: 'yellow', label: '노랑', min: -100, max: 100 }, { key: 'green', label: '초록', min: -100, max: 100 }, { key: 'blue', label: '파랑', min: -100, max: 100 }],
    tex: [{ key: 'vignette', label: '비네트', min: 0, max: 100, topKey: true }, { key: 'grain', label: '그레인', min: 0, max: 100, topKey: true }, { key: 'softFocus', label: '소프트포커스', min: 0, max: 100 }]
  });

  function normPhraseEntry(x, idx) {
    if (typeof x === 'string' && x.trim()) return { id: 'legacy_' + idx + '_' + x.trim().slice(0, 8), text: x.trim().slice(0, 80), legacy: true, color: '#ffffff', fontFamily: "'Noto Sans KR', sans-serif", fontSize: 22, bgStyle: 'stroke', shadow: true, bold: false };
    if (x && typeof x === 'object' && String(x.text || '').trim()) {
      const txt = String(x.text).trim().slice(0, 200);
      return Object.assign({ id: 'ph_' + Date.now() + '_' + idx, color: '#ffffff', fontFamily: "'Noto Sans KR', sans-serif", fontSize: 22, bgStyle: 'stroke', shadow: false, bold: false }, x, { text: txt });
    }
    return null;
  }
  function listPhrases() { try { const a = JSON.parse(localStorage.getItem(PHRASE_KEY) || '[]'); return Array.isArray(a) ? a.map(normPhraseEntry).filter(Boolean).slice(0, 10) : []; } catch (_) { return []; } }
  function savePhrase(entryOrText) {
    let obj = (entryOrText && typeof entryOrText === 'object') ? normPhraseEntry(Object.assign({ id: 'ph_' + Date.now() + '_' + Math.floor(Math.random() * 999) }, entryOrText), 0) : normPhraseEntry(entryOrText, 0);
    if (!obj) return listPhrases();
    const l = listPhrases().filter((x) => !(x.id === obj.id || (x.legacy && obj.legacy && x.text === obj.text)));
    l.unshift(obj); if (l.length > 10) l.length = 10;
    try { localStorage.setItem(PHRASE_KEY, JSON.stringify(l)); } catch (_) {}
    return l;
  }
  function deletePhrase(idOrText) { const l = listPhrases().filter((x) => x.id !== idOrText && x.text !== idOrText); try { localStorage.setItem(PHRASE_KEY, JSON.stringify(l)); } catch (_) {} return l; }

  function normalizeHex(hex) { const s = String(hex || '').trim().replace(/^#/, ''); if (/^[0-9a-f]{6}$/i.test(s)) return '#' + s.toLowerCase(); if (/^[0-9a-f]{3}$/i.test(s)) return '#' + (s[0] + s[0] + s[1] + s[1] + s[2] + s[2]).toLowerCase(); return '#ef4444'; }
  function hexToRgbArr(hex) { const h = normalizeHex(hex).slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgbToHexStr(r, g, b) { return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function rgbToHsv(r, g, b) { const rn = r / 255, gn = g / 255, bn = b / 255, mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn), d = mx - mn; let h = 0; const s = mx === 0 ? 0 : d / mx, v = mx; if (d > 1e-5) { if (mx === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60; else if (mx === gn) h = ((bn - rn) / d + 2) * 60; else h = ((rn - gn) / d + 4) * 60; } return [h, s, v]; }
  function hsvToRgb(h, s, v) { const hh = (((h % 360) + 360) % 360) / 60, i = Math.floor(hh), f = hh - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s); let r = v, g = t, b = p; if (i === 1) { r = q; g = v; b = p; } else if (i === 2) { r = p; g = v; b = t; } else if (i === 3) { r = p; g = q; b = v; } else if (i === 4) { r = t; g = p; b = v; } else if (i === 5) { r = v; g = p; b = q; } return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)]; }
  function listRecentColors() { try { const a = JSON.parse(localStorage.getItem(RECENT_COL_KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 8) : []; } catch (_) { return []; } }
  function pushRecentColor(hex) { const c = normalizeHex(hex), l = listRecentColors().filter((x) => x !== c); l.unshift(c); if (l.length > 8) l.length = 8; try { localStorage.setItem(RECENT_COL_KEY, JSON.stringify(l)); } catch (_) {} }

  function extractPhotoPalette(canvas) {
    if (!canvas || !(canvas.width > 0 && canvas.height > 0)) return [];
    const tmp = document.createElement('canvas'); tmp.width = 36; tmp.height = 36;
    try {
      const ctx = tmp.getContext('2d'); ctx.drawImage(canvas, 0, 0, 36, 36);
      const d = ctx.getImageData(0, 0, 36, 36).data, buckets = new Map();
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const r = d[i], g = d[i + 1], b = d[i + 2], k = (((r >> 5) << 5) << 16) | (((g >> 5) << 5) << 8) | ((b >> 5) << 5), cur = buckets.get(k) || { cnt: 0, rs: 0, gs: 0, bs: 0 }; cur.cnt++; cur.rs += r; cur.gs += g; cur.bs += b; buckets.set(k, cur); }
      const sorted = Array.from(buckets.values()).sort((a, b) => b.cnt - a.cnt), picked = [];
      for (let i = 0; i < sorted.length && picked.length < 6; i++) { const rr = Math.round(sorted[i].rs / sorted[i].cnt), gg = Math.round(sorted[i].gs / sorted[i].cnt), bb = Math.round(sorted[i].bs / sorted[i].cnt); if (picked.every((p) => Math.hypot(p[0] - rr, p[1] - gg, p[2] - bb) > 42)) picked.push([rr, gg, bb]); }
      return picked.map((p) => rgbToHexStr(p[0], p[1], p[2]));
    } catch (_) { return []; } finally { tmp.width = 0; tmp.height = 0; }
  }

  let cpBackdrop = null;
  function openColorPicker(initHex, onApply, baseCanvasOpt, opt) {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); const ws = window.getSelection && window.getSelection(); if (ws && ws.rangeCount) ws.removeAllRanges(); } catch (_) {}
    const allowTrans = !!(opt && opt.allowTransparent);
    const initIsTrans = allowTrans && initHex === 'transparent';
    const startHex = normalizeHex(initIsTrans ? '#ffffff' : initHex), [r0, g0, b0] = hexToRgbArr(startHex);
    let [curH, curS, curV] = rgbToHsv(r0, g0, b0), curHex = initIsTrans ? 'transparent' : startHex;
    if (cpBackdrop) { cpBackdrop.remove(); cpBackdrop = null; }
    const bd = el('div', 'modal-backdrop cp-backdrop'); bd.setAttribute('role', 'dialog'); bd.setAttribute('aria-modal', 'true');
    const card = el('div', 'modal-card cp-card');
    const head = el('div', 'font-modal-head'); head.appendChild(el('h3', 'modal-title', '전문 색도표 선택'));
    const bClose = el('button', 'mini-pill', '닫기'); bClose.type = 'button'; head.appendChild(bClose); card.appendChild(head);
    const svWrap = el('div', 'cp-sv-wrap'), svCanvas = document.createElement('canvas'); svCanvas.width = 260; svCanvas.height = 148; svCanvas.className = 'cp-sv-canvas';
    const svDot = el('span', 'cp-sv-dot'); svWrap.append(svCanvas, svDot); card.appendChild(svWrap);
    const hueWrap = el('div', 'cp-hue-wrap'), hueCanvas = document.createElement('canvas'); hueCanvas.width = 260; hueCanvas.height = 20; hueCanvas.className = 'cp-hue-canvas';
    const hueThumb = el('span', 'cp-hue-thumb'); hueWrap.append(hueCanvas, hueThumb); card.appendChild(hueWrap);
    const infoRow = el('div', 'cp-info-row'), cmpBox = el('div', 'cp-cmp-box');
    const swOld = el('span', 'cp-cmp-old' + (initIsTrans ? ' is-trans' : '')); if (!initIsTrans) swOld.style.backgroundColor = startHex;
    const swNew = el('span', 'cp-cmp-new' + (initIsTrans ? ' is-trans' : '')); if (!initIsTrans) swNew.style.backgroundColor = curHex;
    cmpBox.append(swOld, swNew);
    const hexIn = el('input', 'cp-hex-in'); hexIn.type = 'text'; hexIn.maxLength = 11; hexIn.value = initIsTrans ? 'TRANSPARENT' : curHex.toUpperCase();
    infoRow.append(cmpBox, hexIn);
    if (allowTrans) {
      const bTrans = el('button', 'cp-trans-btn', '투명'); bTrans.type = 'button'; bTrans.title = '투명(배경없음) 선택';
      bTrans.addEventListener('click', () => { curHex = 'transparent'; swNew.classList.add('is-trans'); swNew.style.backgroundColor = ''; hexIn.value = 'TRANSPARENT'; });
      infoRow.appendChild(bTrans);
    }
    card.appendChild(infoRow);
    const drawSv = () => { const sctx = svCanvas.getContext('2d'), w = svCanvas.width, h = svCanvas.height, [hr, hg, hb] = hsvToRgb(curH, 1, 1); sctx.fillStyle = rgbToHexStr(hr, hg, hb); sctx.fillRect(0, 0, w, h); const gw = sctx.createLinearGradient(0, 0, w, 0); gw.addColorStop(0, '#ffffff'); gw.addColorStop(1, 'rgba(255,255,255,0)'); sctx.fillStyle = gw; sctx.fillRect(0, 0, w, h); const gb = sctx.createLinearGradient(0, 0, 0, h); gb.addColorStop(0, 'rgba(0,0,0,0)'); gb.addColorStop(1, '#000000'); sctx.fillStyle = gb; sctx.fillRect(0, 0, w, h); svDot.style.left = (curS * 100).toFixed(1) + '%'; svDot.style.top = ((1 - curV) * 100).toFixed(1) + '%'; svDot.style.backgroundColor = curHex; };
    const drawHue = () => { const hctx = hueCanvas.getContext('2d'), w = hueCanvas.width, h = hueCanvas.height, g = hctx.createLinearGradient(0, 0, w, 0); [0, 60, 120, 180, 240, 300, 360].forEach((deg, idx) => g.addColorStop(idx / 6, 'hsl(' + deg + ',100%,50%)')); hctx.fillStyle = g; hctx.fillRect(0, 0, w, h); hueThumb.style.left = ((curH / 360) * 100).toFixed(1) + '%'; };
    const syncColor = (fromHexInput) => { const [rr, gg, bb] = hsvToRgb(curH, curS, curV); curHex = rgbToHexStr(rr, gg, bb); swNew.classList.remove('is-trans'); swNew.style.backgroundColor = curHex; if (!fromHexInput) hexIn.value = curHex.toUpperCase(); drawSv(); drawHue(); };
    const pickDirectHex = (hx) => { const c = normalizeHex(hx), [rr, gg, bb] = hexToRgbArr(c); [curH, curS, curV] = rgbToHsv(rr, gg, bb); curHex = c; syncColor(false); };
    const mkSwatchRow = (titleTxt, hexList) => { if (!hexList || !hexList.length) return; const sec = el('div', 'cp-sw-sec'); sec.appendChild(el('div', 'cp-sw-lbl', titleTxt)); const row = el('div', 'cp-sw-grid'); hexList.forEach((hx) => { const b = el('button', 'cp-sw-btn'); b.type = 'button'; b.style.backgroundColor = hx; b.title = hx; b.addEventListener('click', () => pickDirectHex(hx)); row.appendChild(b); }); sec.appendChild(row); card.appendChild(sec); };
    const photoCols = extractPhotoPalette(baseCanvasOpt || (hooks && hooks.getBaseCanvas ? hooks.getBaseCanvas() : null));
    if (photoCols.length) mkSwatchRow('사진에서 추출한 추천색', photoCols);
    const recentCols = listRecentColors(); if (recentCols.length) mkSwatchRow('최근 사용색', recentCols);
    mkSwatchRow('감성 파스텔 · 모노톤', ['#ffffff','#f8fafc','#cbd5e1','#64748b','#1e293b','#000000','#fecdd3','#fed7aa','#fef08a','#bbf7d0','#a5f3fc','#bfdbfe','#ddd6fe','#f5d0fe','#d6c7b2','#9a7b5c']);
    const actRow = el('div', 'mail-modal-actions'), bCancel = el('button', 'mail-btn-cancel', '취소'); bCancel.type = 'button';
    const bOk = el('button', 'primary-btn mail-btn-send', '색상 적용'); bOk.type = 'button'; actRow.append(bCancel, bOk); card.appendChild(actRow);
    bd.appendChild(card); document.body.appendChild(bd); cpBackdrop = bd;
    const closeModal = () => { if (cpBackdrop) { cpBackdrop.remove(); cpBackdrop = null; } };
    bClose.addEventListener('click', closeModal); bCancel.addEventListener('click', closeModal); bd.addEventListener('click', (e) => { if (e.target === bd) closeModal(); });
    bOk.addEventListener('click', () => { if (curHex !== 'transparent') pushRecentColor(curHex); if (typeof onApply === 'function') onApply(curHex); closeModal(); });
    swOld.addEventListener('click', () => { if (initIsTrans) { curHex = 'transparent'; swNew.classList.add('is-trans'); swNew.style.backgroundColor = ''; hexIn.value = 'TRANSPARENT'; } else pickDirectHex(startHex); });
    hexIn.addEventListener('input', () => { const v = hexIn.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { const c = normalizeHex(v), [rr, gg, bb] = hexToRgbArr(c); [curH, curS, curV] = rgbToHsv(rr, gg, bb); curHex = c; syncColor(true); } });
    const bindCanvasDrag = (cEl, onPt) => { let down = false; const move = (e) => { const r = cEl.getBoundingClientRect(); onPt(Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))), Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)))); }; cEl.addEventListener('pointerdown', (e) => { e.preventDefault(); down = true; try { cEl.setPointerCapture(e.pointerId); } catch (_) {} move(e); }, { passive: false }); cEl.addEventListener('pointermove', (e) => { if (!down) return; e.preventDefault(); move(e); }, { passive: false }); const up = () => { down = false; }; cEl.addEventListener('pointerup', up); cEl.addEventListener('pointercancel', up); };
    bindCanvasDrag(svCanvas, (nx, ny) => { curS = nx; curV = 1 - ny; syncColor(false); });
    bindCanvasDrag(hueCanvas, (nx) => { curH = nx * 359.9; syncColor(false); });
    if (initIsTrans) { drawSv(); drawHue(); } else syncColor(false);
  }

  function askWebInput(title, placeholder, defVal) {
    if (window.AppModal && typeof window.AppModal.prompt === 'function') return window.AppModal.prompt(title, placeholder, defVal);
    return Promise.resolve(defVal || '');
  }

  function makeSvg(shapes) {
    const s = document.createElementNS(SVG_NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    shapes.forEach(([tag, attrs]) => { const n = document.createElementNS(SVG_NS, tag); Object.keys(attrs).forEach((k) => n.setAttribute(k, String(attrs[k]))); s.appendChild(n); });
    return s;
  }

  const TOOL_MENUS = Object.freeze([
    { id: 'filter',  label: '필터',      sub: '고급 필터 21 · 2겹 · 부분칠', icon: [['rect',{x:3.5,y:4.5,width:17,height:15,rx:2.2}],['circle',{cx:15.2,cy:9.2,r:1.7}],['path',{d:'M4.2 16.5l4.4-4.6 3.5 3.4 2.4-2.3 5.2 4.6'}]] },
    { id: 'adjust',  label: '보정',      sub: '정밀 19항목 · 자동보정',      icon: [['path',{d:'M4 6.5h16M4 12h16M4 17.5h16'}],['circle',{cx:9,cy:6.5,r:2,fill:'currentColor'}],['circle',{cx:15.5,cy:12,r:2,fill:'currentColor'}],['circle',{cx:10.5,cy:17.5,r:2,fill:'currentColor'}]] },
    { id: 'effect',  label: '효과',      sub: '26효과·3D',                  icon: [['path',{d:'M6.5 6.5h11l2.2 4H4.3z'}],['path',{d:'M4.5 14h15M6 17.8h12'}]] },
    { id: 'crop',    label: '자르기·회전', sub: '9비율 자르기 · 90° · 수평눈금', icon: [['path',{d:'M7 3.5v13.5h13.5'}],['path',{d:'M3.5 7H17v13.5'}]] },
    { id: 'border',  label: '배경·테두리', sub: '테두리15 · 배경표지17',        icon: [['path',{d:'M8 3.5v17M16 3.5v17M3.5 8h17M3.5 16h17'}]] },
    { id: 'text',    label: '텍스트',     sub: '글꼴72 · 배경5종',            icon: [['path',{d:'M5.5 6h13M12 6v12.5M9 18.5h6'}]] },
    { id: 'draw',    label: '그리기',     sub: '5종붓 · 터치판 · 채우기', icon: [['path',{d:'M4 20l4.2-1.1L18.6 8.5a2.1 2.1 0 0 0-3-3L5.2 15.9 4 20z'}],['path',{d:'M13.8 7.3l3 3'}]] },
    { id: 'sticker', label: '스티커',     sub: '도형34 · 3D · 이모지',      icon: [['path',{d:'M6 4h8.5L19 8.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'}],['path',{d:'M14.5 4v4.5H19'}],['circle',{cx:9.2,cy:12,r:0.9,fill:'currentColor',stroke:'none'}],['circle',{cx:14.8,cy:12,r:0.9,fill:'currentColor',stroke:'none'}],['path',{d:'M9.5 15c.7.9 1.6 1.3 2.5 1.3s1.8-.4 2.5-1.3'}]] }
  ]);

  let hostEl = null, gridEl = null, panelEl = null, hooks = null;
  let activeTool = 'border';
  let subState = {
    filterCat: 'basic', filterLayer: 1, filterBrushOn: false, filterBrushErase: false, filterBrushR: 0.08,
    adjCat: 'basic', fxCat: 'blur', fxBrushMode: 'none', fxBrushR: 0.07,
    titleCat: 'daily', stickerCat: 'shape', photoShape: 'circle', borderCat: 'basic',
    autoNumOpen: false, autoNumPattern: '1', rotatingNow: false, drawTab: 'draw', drawTool: 'pen', drawVariants: { pen: 0, pencil: 1, calli: 1, brush: 0, spray: 0, highlighter: 0, fill: 1, eyedropper: 0, cut: 0, eraser: 0 }, cutMode: 'keep', drawColor: '#ef4444', drawSize: 12, drawSizeTouched: false, drawOpacity: 100, drawHand: 'right', pencilMode: false, stabilizer: 1, zoomLock: false, bgRatio: '3:4', bgCat: 'solid', bgKey: 'white', bgColor1: '#ffffff', bgColor2: '#a6c1ee', bgGradDir: 'tl'
  };
  const studioBlobUrls = new Set();
  window.addEventListener('app:logout', () => { studioBlobUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} }); studioBlobUrls.clear(); });
  async function loadSafeLocalUrl(file) {
    if (window.ImageConverter && window.ImageConverter.loadSafeImage) {
      const safe = await window.ImageConverter.loadSafeImage(file);
      if (safe.thumbUrl && safe.thumbUrl !== safe.url) { try { URL.revokeObjectURL(safe.thumbUrl); } catch (_) {} }
      studioBlobUrls.add(safe.url); return safe.url;
    }
    if (!file || file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) throw new Error('INVALID_MAGIC');
    const u = URL.createObjectURL(file); studioBlobUrls.add(u); return u;
  }
  function pickLocalImageUrl(onLoaded) {
    let inp = document.getElementById('psLocalImgInput');
    if (!inp) {
      inp = document.createElement('input'); inp.id = 'psLocalImgInput';
      inp.type = 'file'; inp.accept = 'image/*,.heic,.heif'; inp.className = 'hidden';
      document.body.appendChild(inp);
    }
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      try { const u = await loadSafeLocalUrl(f); if (onLoaded) onLoaded(u); }
      catch (err) { toast(err && err.message === 'INVALID_MAGIC' ? '유효하지 않은 이미지 형식 차단' : '지원하지 않거나 용량이 큰 이미지입니다'); }
    };
    inp.value = ''; inp.click();
  }
  function pruneUnusedBlobUrls() {
    if (studioBlobUrls.size === 0) return;
    const active = (hooks && typeof hooks.getReferencedBlobUrls === 'function') ? hooks.getReferencedBlobUrls() : (window.OverlayEditor && window.OverlayEditor.getActiveBlobUrls ? window.OverlayEditor.getActiveBlobUrls() : new Set());
    studioBlobUrls.forEach((u) => { if (!active.has(u)) { try { URL.revokeObjectURL(u); } catch (_) {} studioBlobUrls.delete(u); } });
  }

  const BG_RATIOS = { '3:4':[1080,1440], 'a4':[2480,3508], '1:1':[1080,1080], '4:3':[1440,1080], '16:9':[1600,900] };
  let myWorkSlots = [null, null, null, null, null];
  let myWorkLoaded = false;
  async function refreshMyWorkSlots() {
    if (!window.PresetDB) return;
    if (window.PresetDB.listFast) {
      const fast = window.PresetDB.listFast();
      if (Array.isArray(fast) && fast.length === 5) {
        myWorkSlots = fast; myWorkLoaded = true;
        if (window.PresetDB.warmUp) window.PresetDB.warmUp();
        if (activeTool === 'border' && panelEl && panelEl.isConnected) renderActivePanel();
        return;
      }
    }
    if (!window.PresetDB.list) return;
    try {
      const rows = await window.PresetDB.list();
      if (Array.isArray(rows) && rows.length === 5) myWorkSlots = rows;
      myWorkLoaded = true;
      if (activeTool === 'border' && panelEl && panelEl.isConnected) renderActivePanel();
    } catch (_) {}
  }

  const BG_GRADS = {
    sunset:['#ff7e5f','#feb47b'], sky:['#a1c4fd','#c2e9fb'], mint:['#84fab0','#8fd3f4'],
    lavender:['#d4c2fc','#f3e7e9'], peach:['#ffecd2','#fcb69f'], midnight:['#141e30','#243b55']
  };
  function generateBgSheetBlob(opts) {
    const dim = BG_RATIOS[opts.ratio] || [1080, 1440], w = dim[0], h = dim[1];
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'), k = opts.key || 'white';
    const drawAndExport = (asPng) => new Promise((res) => c.toBlob((blob) => { c.width = 0; c.height = 0; res({ blob, w, h, name: opts.label || '배경지', isTransparent: !!asPng, isA4: opts.ratio === 'a4' }); }, asPng ? 'image/png' : 'image/jpeg', asPng ? undefined : 0.95));
    if (opts.key === 'transparent') { ctx.clearRect(0, 0, w, h); return drawAndExport(true); }
    if (opts.imgUrl) {
      return new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => {
          const sr = im.naturalWidth / Math.max(1, im.naturalHeight), dr = w / h;
          let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
          if (sr > dr) { sw = sh * dr; sx = (im.naturalWidth - sw) * 0.5; } else { sh = sw / dr; sy = (im.naturalHeight - sh) * 0.5; }
          ctx.drawImage(im, sx, sy, sw, sh, 0, 0, w, h); drawAndExport().then(res);
        };
        im.onerror = rej; im.src = opts.imgUrl;
      });
    }
    if (opts.cat === 'solid') {
      const map = { white:'#ffffff', ivory:'#faf6ee', gray:'#eef2f6', custom: opts.c1 || '#ffffff' };
      ctx.fillStyle = map[k] || '#ffffff'; ctx.fillRect(0, 0, w, h);
    } else if (opts.cat === 'ppt') {
      if (k === 'pptCover') {
        ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#2563eb'; ctx.fillRect(0, 0, Math.round(w * 0.04), h);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(Math.round(w * 0.09), Math.round(h * 0.48), Math.round(w * 0.16), Math.max(8, Math.round(h * 0.006)));
      } else if (k === 'pptHeader') {
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 0, w, Math.round(h * 0.12));
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(0, Math.round(h * 0.12), w, Math.max(6, Math.round(h * 0.004)));
      } else if (k === 'pptSplit') {
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, Math.round(w * 0.34), h);
        ctx.fillStyle = '#0ea5e9'; ctx.fillRect(Math.round(w * 0.34), 0, Math.max(6, Math.round(w * 0.004)), h);
      } else if (k === 'pptDark') {
        const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#111827'); g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(148,163,184,0.22)'; ctx.lineWidth = Math.max(4, Math.round(Math.min(w, h) * 0.003));
        const m = Math.round(Math.min(w, h) * 0.045); ctx.strokeRect(m, m, w - m * 2, h - m * 2);
      } else {
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
      }
    } else if (opts.cat === 'grad') {
      const pair = (k === 'customGrad') ? [opts.c1 || '#a1c4fd', opts.c2 || '#fbc2eb'] : (BG_GRADS[k] || BG_GRADS.sunset);
      const gd = opts.gradDir || 'tl';
      let g;
      if (gd === 'center') g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.54);
      else if (gd === 'tr') g = ctx.createLinearGradient(w, 0, 0, h);
      else if (gd === 'bl') g = ctx.createLinearGradient(0, h, w, 0);
      else if (gd === 'br') g = ctx.createLinearGradient(w, h, 0, 0);
      else g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, pair[0]); g.addColorStop(1, pair[1]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } else {
      if (k === 'grid') {
        ctx.fillStyle = '#fcfcfd'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = 'rgba(100,116,139,.18)'; ctx.lineWidth = 1.5;
        const step = Math.round(Math.min(w, h) / 22);
        for (let x = step; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = step; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      } else if (k === 'lined') {
        ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = 'rgba(148,163,184,.34)'; ctx.lineWidth = 1.6;
        const step = Math.round(h / 20);
        for (let y = step * 2; y < h - step; y += step) { ctx.beginPath(); ctx.moveTo(w * 0.08, y); ctx.lineTo(w * 0.92, y); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(239,68,68,.28)'; ctx.beginPath(); ctx.moveTo(w * 0.14, 0); ctx.lineTo(w * 0.14, h); ctx.stroke();
      } else if (k === 'hanji') {
        ctx.fillStyle = '#f3e8d2'; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 2400; i++) {
          const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1, ry = ((Math.sin(i * 78.233) * 28461.1353) % 1 + 1) % 1;
          ctx.fillStyle = i % 2 ? 'rgba(139,94,42,.08)' : 'rgba(255,252,240,.22)'; ctx.fillRect(rx * w, ry * h, 4, 2);
        }
      } else if (k === 'dots') {
        ctx.fillStyle = '#fff5f7'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = 'rgba(244,114,182,.26)';
        const step = Math.round(Math.min(w, h) / 14);
        for (let y = step * 0.5; y < h; y += step) for (let x = step * 0.5; x < w; x += step) { ctx.beginPath(); ctx.arc(x + ((Math.round(y / step) % 2) ? step * 0.5 : 0), y, step * 0.14, 0, Math.PI * 2); ctx.fill(); }
      } else if (k === 'invite') {
        ctx.fillStyle = '#faf7f0'; ctx.fillRect(0, 0, w, h);
        const m = Math.round(Math.min(w, h) * 0.065);
        ctx.strokeStyle = '#c59d45'; ctx.lineWidth = 4; ctx.strokeRect(m, m, w - m * 2, h - m * 2);
        ctx.lineWidth = 1.6; ctx.strokeRect(m + 14, m + 14, w - (m + 14) * 2, h - (m + 14) * 2);
      } else {
        /* v2.6.0 에디토리얼 매거진 아트지 디자인 */
        ctx.fillStyle = '#f7f5f0'; ctx.fillRect(0, 0, w, h);
        const topH = Math.max(18, Math.round(h * 0.068));
        ctx.fillStyle = '#18181b'; ctx.fillRect(0, 0, w, topH);
        ctx.fillStyle = '#c9a96e'; ctx.fillRect(0, topH, w, Math.max(3, Math.round(h * 0.0055)));
        const padX = Math.round(w * 0.065), padTop = topH + Math.round(h * 0.045), padBot = Math.round(h * 0.078);
        const fw = w - padX * 2, fh = h - padTop - padBot;
        ctx.strokeStyle = 'rgba(24,24,27,0.16)'; ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.0022));
        ctx.strokeRect(padX, padTop, fw, fh);
        ctx.strokeStyle = 'rgba(201,169,110,0.62)'; ctx.lineWidth = Math.max(1.2, Math.round(Math.min(w, h) * 0.0014));
        const ins = Math.max(8, Math.round(Math.min(w, h) * 0.012));
        ctx.strokeRect(padX + ins, padTop + ins, fw - ins * 2, fh - ins * 2);
        const botY = h - Math.round(h * 0.042);
        ctx.fillStyle = '#c9a96e'; ctx.fillRect(w * 0.42, botY, w * 0.16, Math.max(2, Math.round(h * 0.0032)));
        ctx.fillStyle = 'rgba(24,24,27,0.42)';
        ctx.fillRect(padX, botY + 1, w * 0.24, Math.max(1.2, Math.round(h * 0.0015)));
        ctx.fillRect(w - padX - w * 0.24, botY + 1, w * 0.24, Math.max(1.2, Math.round(h * 0.0015)));
      }
    }
    return drawAndExport();
  }
  let thumbCacheKey = '', thumbMap = {}, thumbSeq = 0, thumbQueueSlots = [];

  function runThumbQueue(forceClear) {
    const PF = window.ProFilters; if (!PF) return;
    const baseC = hooks && hooks.getBaseCanvas ? hooks.getBaseCanvas() : null;
    if (!baseC || !(baseC.width > 0 && baseC.height > 0)) return;
    const key = baseC.width + 'x' + baseC.height + '_' + (hooks.getPhotoId ? hooks.getPhotoId() : '');
    if (forceClear || (key && key !== thumbCacheKey)) { thumbCacheKey = key; thumbMap = {}; }
    const cfg = getCfg(), mySeq = ++thumbSeq, slots = thumbQueueSlots.slice();
    const step = (idx) => {
      if (mySeq !== thumbSeq || idx >= slots.length) return;
      const sl = slots[idx]; if (!sl || !sl.img || !sl.img.isConnected) { step(idx + 1); return; }
      if (thumbMap[sl.id]) { sl.img.src = thumbMap[sl.id]; sl.img.classList.add('loaded'); if (sl.box) sl.box.classList.remove('loading'); step(idx + 1); return; }
      const curBase = hooks && hooks.getBaseCanvas ? hooks.getBaseCanvas() : baseC; if (!curBase || curBase.width <= 0) return;
      const u = PF.generateThumbnail(curBase, sl.id, cfg); if (mySeq !== thumbSeq) return;
      if (u) { thumbMap[sl.id] = u; sl.img.src = u; sl.img.classList.add('loaded'); if (sl.box) sl.box.classList.remove('loading'); }
      requestAnimationFrame(() => step(idx + 1));
    };
    requestAnimationFrame(() => step(0));
  }

  function onBaseCanvasReady() {
    const baseC = hooks && hooks.getBaseCanvas ? hooks.getBaseCanvas() : null;
    if (!baseC || !(baseC.width > 0 && baseC.height > 0)) return;
    const key = baseC.width + 'x' + baseC.height + '_' + (hooks.getPhotoId ? hooks.getPhotoId() : '');
    if (key !== thumbCacheKey) { thumbCacheKey = key; thumbMap = {}; }
    if (activeTool === 'filter') {
      if (thumbQueueSlots.length && thumbQueueSlots[0].img && thumbQueueSlots[0].img.isConnected) runThumbQueue(false);
      else renderActivePanel();
    }
  }
  function el(tag, cls, txt) { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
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
      btn.type = 'button'; btn.dataset.tool = t.id; btn.setAttribute('aria-pressed', activeTool === t.id ? 'true' : 'false');
      const ico = el('span', 'ps-tool-ico'); ico.appendChild(makeSvg(t.icon));
      btn.append(ico, el('span', 'ps-tool-lbl', t.label));
      btn.addEventListener('click', () => setTool(t.id));
      gridEl.appendChild(btn);
    });
    const flowWrap = document.getElementById('ovFlowWrap');
    if (flowWrap) flowWrap.dataset.activeTool = activeTool;
  }

  function scrollToPanelStart() {
    const scroller = document.getElementById('ovToolsScroll');
    const grp = document.getElementById('psLinkedGroup');
    if (!scroller || !grp) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      try {
        const sr = scroller.getBoundingClientRect(), gr = grp.getBoundingClientRect();
        if (gr.bottom > sr.bottom + 2 || gr.top < sr.top - 2 || scroller.scrollTop > 4) {
          const targetTop = Math.max(0, scroller.scrollTop + (gr.top - sr.top) - 4);
          scroller.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
        const vh = window.innerHeight || 700;
        if (sr.bottom > vh - 8) {
          const lift = Math.min(Math.max(0, sr.top - 10), Math.round(sr.bottom - vh + 22));
          if (lift > 12) window.scrollBy({ top: lift, behavior: 'smooth' });
        }
      } catch (_) {}
    }));
  }

  function setTool(toolId, opt) {
    activeTool = TOOL_MENUS.some((t) => t.id === toolId) ? toolId : 'filter';
    if (activeTool !== 'filter') subState.filterBrushOn = false;
    if (activeTool !== 'effect') subState.fxBrushMode = 'none';
    if (hooks && hooks.onToolChange) hooks.onToolChange(activeTool, getCanvasMode());
    renderToolGrid(); renderActivePanel();
    if (!myWorkLoaded) refreshMyWorkSlots();
    if (!(opt && opt.skipScroll)) scrollToPanelStart();
  }

  function getCurDrawVariant(toolId) {
    const t = toolId || subState.drawTool || 'pen';
    if (subState.drawVariants && subState.drawVariants[t] != null) return Number(subState.drawVariants[t]);
    return (window.DrawEngine && window.DrawEngine.getDefaultVariant) ? window.DrawEngine.getDefaultVariant(t) : 0;
  }
  function makeOverlapShapesSvg() {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ps-dt-svg');
    const add = (tag, attrs) => { const n = document.createElementNS(SVG_NS, tag); Object.keys(attrs).forEach((k) => n.setAttribute(k, String(attrs[k]))); s.appendChild(n); };
    add('rect', { x: 3.5, y: 9.8, width: 10.5, height: 10.5, rx: 1.8, fill: '#3b82f6', stroke: '#ffffff', 'stroke-width': 1.2 });
    add('polygon', { points: '13.5,2.6 21.2,15.6 5.8,15.6', fill: '#f59e0b', stroke: '#ffffff', 'stroke-width': 1.2, 'stroke-linejoin': 'round' });
    add('circle', { cx: 15.8, cy: 15.8, r: 5.3, fill: '#ef4444', stroke: '#ffffff', 'stroke-width': 1.2 });
    return s;
  }
  function makeDashedRectSvg() {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ps-dt-svg');
    const r = document.createElementNS(SVG_NS, 'rect');
    r.setAttribute('x', '3.5'); r.setAttribute('y', '4.5'); r.setAttribute('width', '17'); r.setAttribute('height', '15'); r.setAttribute('rx', '2');
    r.setAttribute('fill', 'none'); r.setAttribute('stroke', 'currentColor'); r.setAttribute('stroke-width', '2.1'); r.setAttribute('stroke-dasharray', '3.2 2.2');
    s.appendChild(r); return s;
  }
  function makeVerticalPencilSvg() {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ps-dt-svg ps-vpen-svg');
    const add = (tag, attrs) => { const n = document.createElementNS(SVG_NS, tag); Object.keys(attrs).forEach((k) => n.setAttribute(k, String(attrs[k]))); s.appendChild(n); };
    add('rect', { x: 9.2, y: 2.0, width: 5.6, height: 2.7, rx: 1.3, fill: '#ffffff', stroke: '#334155', 'stroke-width': 1.05 });
    add('rect', { x: 9.2, y: 5.2, width: 5.6, height: 11.4, rx: 0.7, fill: '#ffffff', stroke: '#334155', 'stroke-width': 1.05 });
    add('line', { x1: 12, y1: 6.2, x2: 12, y2: 15.6, stroke: 'rgba(51,65,85,0.28)', 'stroke-width': 0.9 });
    add('polygon', { points: '9.3,16.7 14.7,16.7 12,22.2', fill: '#ffffff', stroke: '#334155', 'stroke-width': 1.05, 'stroke-linejoin': 'round' });
    add('circle', { cx: 12, cy: 21.7, r: 0.85, fill: '#334155' });
    return s;
  }
  let activeStripDrag = null, stripGlobalBound = false;
  function ensureStripGlobalListeners() {
    if (stripGlobalBound) return;
    stripGlobalBound = true;
    window.addEventListener('pointermove', (e) => {
      if (!activeStripDrag) return;
      const dx = e.clientX - activeStripDrag.startX;
      if (Math.abs(dx) >= 5) activeStripDrag.moved = true;
      if (activeStripDrag.moved) activeStripDrag.el.scrollLeft = activeStripDrag.startSL - dx;
    }, { passive: true });
    const snapCarouselPage = (el, startSL) => {
      const pages = Array.from(el.querySelectorAll('.ps-font-page'));
      if (pages.length < 2) return;
      const pw = Math.max(1, el.clientWidth), delta = el.scrollLeft - startSL;
      let startIdx = 0, bestD = Infinity;
      pages.forEach((pg, idx) => { const dist = Math.abs(pg.offsetLeft - startSL); if (dist < bestD) { bestD = dist; startIdx = idx; } });
      let targetIdx = startIdx;
      if (Math.abs(delta) >= pw * 0.18) targetIdx = Math.max(0, Math.min(pages.length - 1, startIdx + (delta > 0 ? 1 : -1)));
      else { let bestCur = Infinity; pages.forEach((pg, idx) => { const dist = Math.abs(pg.offsetLeft - el.scrollLeft); if (dist < bestCur) { bestCur = dist; targetIdx = idx; } }); }
      el.scrollTo({ left: pages[targetIdx].offsetLeft, behavior: 'smooth' });
    };
    const endDrag = () => {
      if (!activeStripDrag) return;
      const d = activeStripDrag; activeStripDrag = null;
      const isSnap = d.el.classList.contains('ps-font-carousel');
      d.el.classList.remove('is-grabbing');
      if (d.moved) { d.el._pbGuardUntil = Date.now() + 260; if (isSnap) snapCarouselPage(d.el, d.startSL); }
    };
    window.addEventListener('pointerup', endDrag, { passive: true });
    window.addEventListener('pointercancel', endDrag, { passive: true });
    window.addEventListener('blur', endDrag, { passive: true });
  }
  function bindMouseDragScroll(stripEl) {
    if (!stripEl || stripEl._pbDragBound) return;
    stripEl._pbDragBound = true;
    ensureStripGlobalListeners();
    let tStartX = 0, tStartY = 0;
    stripEl.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) { tStartX = e.touches[0].clientX; tStartY = e.touches[0].clientY; }
    }, { passive: true });
    stripEl.addEventListener('touchmove', (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      if (Math.hypot(e.touches[0].clientX - tStartX, e.touches[0].clientY - tStartY) >= 8) stripEl._pbGuardUntil = Date.now() + 260;
    }, { passive: true });
    stripEl.addEventListener('scroll', () => { stripEl._pbGuardUntil = Date.now() + 240; }, { passive: true });
    stripEl.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      if (activeStripDrag && activeStripDrag.el) activeStripDrag.el.classList.remove('is-grabbing');
      activeStripDrag = { el: stripEl, startX: e.clientX, startSL: stripEl.scrollLeft, moved: false };
      stripEl.classList.add('is-grabbing');
    });
    stripEl.addEventListener('click', (e) => {
      if (Date.now() < (stripEl._pbGuardUntil || 0)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    stripEl.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && stripEl.scrollWidth > stripEl.clientWidth) {
        e.preventDefault();
        if (stripEl.classList.contains('ps-font-carousel')) {
          const pages = Array.from(stripEl.querySelectorAll('.ps-font-page'));
          let curIdx = 0, bestD = Infinity;
          pages.forEach((pg, idx) => { const dist = Math.abs(pg.offsetLeft - stripEl.scrollLeft); if (dist < bestD) { bestD = dist; curIdx = idx; } });
          const nextIdx = Math.max(0, Math.min(pages.length - 1, curIdx + (e.deltaY > 0 ? 1 : -1)));
          stripEl.scrollTo({ left: pages[nextIdx].offsetLeft, behavior: 'smooth' });
        } else {
          stripEl.scrollLeft += e.deltaY;
        }
      }
    }, { passive: false });
  }
  function getCanvasMode() {
    const common = { pencilMode: !!subState.pencilMode, stabilizer: Number(subState.stabilizer) || 0, zoomLock: !!subState.zoomLock };
    if (activeTool === 'crop') return Object.assign({ mode: subState.rotatingNow ? 'rotate' : 'crop' }, common);
    if (activeTool === 'draw') return Object.assign({ mode: 'draw', drawTool: subState.drawTool, drawVariant: getCurDrawVariant(), cutMode: subState.cutMode || 'keep', drawColor: subState.drawColor, drawSize: subState.drawSize, drawOpacity: subState.drawOpacity, drawHand: subState.drawHand }, common);
    if (activeTool === 'filter' && subState.filterBrushOn) return Object.assign({ mode: 'filterBrush', erase: subState.filterBrushErase, r: subState.filterBrushR }, common);
    if (activeTool === 'effect' && subState.fxBrushMode !== 'none') return Object.assign({ mode: 'fxBrush', brushMode: subState.fxBrushMode, r: subState.fxBrushR }, common);
    return Object.assign({ mode: 'normal' }, common);
  }
  function notifyCanvasMode() { if (hooks && hooks.onToolChange) hooks.onToolChange(activeTool, getCanvasMode()); }

  function makeToolHeader(rightNodes) {
    const info = TOOL_MENUS.find((t) => t.id === activeTool) || TOOL_MENUS[0];
    const hd = el('div', 'ps-panel-hd'), left = el('div', 'ps-panel-hd-l');
    left.append(el('span', 'ps-panel-dot'), el('strong', 'ps-panel-title', info.label), el('span', 'ps-panel-sub', info.sub));
    hd.appendChild(left);
    if (rightNodes) {
      const rWrap = el('div', 'ps-hd-acts');
      (Array.isArray(rightNodes) ? rightNodes : [rightNodes]).forEach((n) => { if (n) rWrap.appendChild(n); });
      hd.appendChild(rWrap);
    }
    return hd;
  }

  function makeSliderRow(label, min, max, step, val, unit, onInput, onDone) {
    const row = el('div', 'ps-sl-row'); row.appendChild(el('span', 'ps-sl-lbl', label));
    const inp = el('input', 'ps-sl-in'); inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = String(step || 1); inp.value = String(val);
    const vEl = el('span', 'ps-sl-val', (step < 1 ? Number(val).toFixed(1) : String(val)) + (unit || ''));
    inp.addEventListener('input', () => { const nv = Number(inp.value); vEl.textContent = (step < 1 ? nv.toFixed(1) : String(nv)) + (unit || ''); if (onInput) onInput(nv); });
    if (onDone) inp.addEventListener('change', () => onDone(Number(inp.value)));
    row.append(inp, vEl); return row;
  }

  function makeColorTriggerBtn(lbl, hexVal, onPick, opt) {
    const btn = el('button', 'ps-color-pill'); btn.type = 'button';
    const dot = el('span', 'ps-col-dot' + (hexVal === 'transparent' ? ' is-trans' : '')); if (hexVal !== 'transparent') dot.style.backgroundColor = hexVal || '#ffffff';
    btn.append(el('span', '', lbl), dot);
    btn.addEventListener('click', () => { if (!ensureReady()) return; openColorPicker(hexVal === 'transparent' ? 'transparent' : (hexVal || '#ffffff'), (newHex) => { if (newHex === 'transparent') { dot.classList.add('is-trans'); dot.style.backgroundColor = ''; } else { dot.classList.remove('is-trans'); dot.style.backgroundColor = newHex; } onPick(newHex); }, null, opt); });
    return btn;
  }

  function buildFilterPanel(wrap) {
    const PF = window.ProFilters; if (!PF) return;
    const cfg = getCfg(), curId = subState.filterLayer === 1 ? PF.normalizeFilterId(cfg.tone) : PF.normalizeFilterId(cfg.filter2);
    const curAmt = subState.filterLayer === 1 ? (Number(cfg.toneAmt) || 0) : (Number(cfg.filter2Amt) || 0);
    wrap.appendChild(makeToolHeader());

    const topBar = el('div', 'ps-btn-grid cols-4');
    [1, 2].forEach((ly) => { const b = el('button', 'ps-chip' + (subState.filterLayer === ly ? ' active' : ''), ly === 1 ? '1차 필터' : '2차 겹치기'); b.type = 'button'; b.addEventListener('click', () => { subState.filterLayer = ly; renderActivePanel(); }); topBar.appendChild(b); });
    const bBr = el('button', 'ps-chip' + (subState.filterBrushOn ? ' active' : ''), subState.filterBrushOn ? '부분칠 ON' : '부분필터'); bBr.type = 'button';
    bBr.addEventListener('click', () => { if (!ensureReady()) return; subState.filterBrushOn = !subState.filterBrushOn; notifyCanvasMode(); renderActivePanel(); if (subState.filterBrushOn) toast('사진 위를 손가락으로 칠하면 해당 영역만 필터 적용'); });
    const bSave = el('button', 'ps-chip', '+필터저장'); bSave.type = 'button';
    bSave.addEventListener('click', async () => { if (!ensureReady()) return; const nm = await askWebInput('나만의 필터 저장', '필터 이름 입력 (최대 16자)', '내 필터 ' + (PF.listCustomFilters().length + 1)); if (!nm || !nm.trim()) return; if (PF.saveCustomFilter(nm.trim(), getCfg())) { toast('내 필터 저장 완료: ' + nm.trim()); subState.filterCat = 'custom'; renderActivePanel(); } });
    topBar.append(bBr, bSave); wrap.appendChild(topBar);

    const catBar = el('div', 'ps-sub-tabs cols-5');
    [['basic','기본7'],['mood','감성7'],['grade','그레이5'],['duo','듀오·트리'],['custom','내필터']].forEach(([id, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.filterCat === id ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => { subState.filterCat = id; renderActivePanel(); }); catBar.appendChild(b);
    });
    wrap.appendChild(catBar);

    if (subState.filterCat !== 'custom') {
      const fGrps = Array.isArray(PF.FILTER_GROUPS) ? PF.FILTER_GROUPS : [];
      const grp = fGrps.find((g) => g.id === subState.filterCat) || fGrps[0];
      const strip = el('div', 'ps-thumb-strip'), list = [{ id: 'none', name: '원본' }].concat((grp && Array.isArray(grp.items)) ? grp.items : []);
      thumbQueueSlots = [];
      list.forEach((it) => {
        const card = el('button', 'ps-th-card' + (curId === it.id ? ' active' : '')); card.type = 'button';
        const imgBox = el('div', 'ps-th-pic loading'), img = document.createElement('img'); img.alt = it.name; img.draggable = false;
        if (thumbMap[it.id]) { img.src = thumbMap[it.id]; img.classList.add('loaded'); imgBox.classList.remove('loading'); }
        imgBox.appendChild(img); card.append(imgBox, el('span', 'ps-th-lbl', it.name));
        thumbQueueSlots.push({ id: it.id, img, box: imgBox });
        card.addEventListener('click', () => {
          if (!ensureReady()) return;
          if (subState.filterLayer === 1) patchCfg({ tone: it.id, toneAmt: it.id === 'none' ? 75 : Math.max(20, cfg.toneAmt || 75) }, true);
          else patchCfg({ filter2: it.id, filter2Amt: it.id === 'none' ? 55 : Math.max(20, cfg.filter2Amt || 55) }, true);
          renderActivePanel();
        });
        strip.appendChild(card);
      });
      bindMouseDragScroll(strip); wrap.appendChild(strip); runThumbQueue(false);

      if (curId === 'bw') {
        const bwRow = el('div', 'ps-btn-grid cols-5');
        [['all','전체흑백'],['top','상단'],['bottom','하단'],['left','좌측'],['right','우측']].forEach(([k, lb]) => { const b = el('button', 'ps-chip' + ((cfg.bwDir || 'all') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ bwDir: k }, true); renderActivePanel(); }); bwRow.appendChild(b); });
        wrap.appendChild(bwRow);
      }
      if (curId === 'duotone' || curId === 'tritone') {
        const cols = (cfg.duoColors || ['#1e293b', '#f97316', '#fef3c7']).slice(), cnt = curId === 'tritone' ? 3 : 2;
        const cRow = el('div', 'ps-btn-grid cols-' + cnt), names = ['암부색', cnt === 3 ? '중간색' : '명부색', '명부색'];
        for (let ci = 0; ci < cnt; ci++) cRow.appendChild(makeColorTriggerBtn(names[ci], cols[ci], (hx) => { const n = (getCfg().duoColors || cols).slice(); n[ci] = hx; patchCfg({ duoColors: n }, true); }));
        wrap.appendChild(cRow);
        const pRow = el('div', 'ps-btn-grid cols-6');
        (PF.DUO_PRESETS || []).forEach((pr) => { const b = el('button', 'ps-chip slim', pr.name); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ duoColors: pr.colors.slice() }, true); renderActivePanel(); }); pRow.appendChild(b); });
        wrap.appendChild(pRow);
      }
    } else {
      const saved = PF.listCustomFilters(), box = el('div', 'ps-saved-list');
      if (!saved.length) box.appendChild(el('div', 'ps-empty-tip', '저장된 내 필터가 없습니다. 필터·보정 후 [+필터저장]을 눌러주세요.'));
      saved.forEach((item) => {
        const r = el('div', 'ps-saved-item');
        const bApp = el('button', 'ps-saved-name', item.name); bApp.type = 'button'; bApp.addEventListener('click', () => { if (!ensureReady()) return; patchCfg(item.preset, true); toast('내 필터 적용: ' + item.name); renderActivePanel(); });
        const bDel = el('button', 'ps-saved-del', '삭제'); bDel.type = 'button'; bDel.addEventListener('click', () => { PF.deleteCustomFilter(item.id); renderActivePanel(); });
        r.append(bApp, bDel); box.appendChild(r);
      });
      wrap.appendChild(box);
    }

    wrap.appendChild(makeSliderRow(subState.filterLayer === 1 ? '1차강도' : '2차강도', 0, 100, 1, curAmt, '%', (v) => { if (!ensureReady()) return; patchCfg(subState.filterLayer === 1 ? { toneAmt: v } : { filter2Amt: v }, false); }));
    if (subState.filterBrushOn) {
      const brBox = el('div', 'ps-sub-box'), r1 = el('div', 'ps-btn-grid cols-3');
      const bPaint = el('button', 'ps-chip' + (!subState.filterBrushErase ? ' active' : ''), '칠하기'); bPaint.type = 'button'; bPaint.addEventListener('click', () => { subState.filterBrushErase = false; notifyCanvasMode(); renderActivePanel(); });
      const bEra = el('button', 'ps-chip' + (subState.filterBrushErase ? ' active' : ''), '지우개'); bEra.type = 'button'; bEra.addEventListener('click', () => { subState.filterBrushErase = true; notifyCanvasMode(); renderActivePanel(); });
      const bClr = el('button', 'ps-chip', '영역초기화'); bClr.type = 'button'; bClr.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ filterBrush: [] }, true); toast('부분 필터 영역 초기화'); });
      r1.append(bPaint, bEra, bClr); brBox.appendChild(r1);
      brBox.appendChild(makeSliderRow('붓크기', 3, 22, 1, Math.round(subState.filterBrushR * 100), '%', (v) => { subState.filterBrushR = v / 100; notifyCanvasMode(); }));
      wrap.appendChild(brBox);
    }
  }

  function buildAdjustPanel(wrap) {
    const PF = window.ProFilters; if (!PF) return;
    const cfg = getCfg(), adj = Object.assign(PF.defaultAdj(), cfg.adj || {});
    wrap.appendChild(makeToolHeader());
    const top = el('div', 'ps-btn-grid cols-3');
    const bAuto = el('button', 'ps-chip pri', '자동보정'); bAuto.type = 'button'; bAuto.addEventListener('click', () => { if (!ensureReady()) return; const baseC = hooks && hooks.getBaseCanvas ? hooks.getBaseCanvas() : null; if (!baseC) return; patchCfg({ adj: PF.analyzeAutoAdjust(baseC) }, true); toast('히스토그램·화이트밸런스 자동 보정 완료'); renderActivePanel(); });
    const bHold = el('button', 'ps-chip ps-no-copy', '누름 원본보기'); bHold.type = 'button';
    const setHold = (on) => { if (hooks && hooks.setHoldCompare) hooks.setHoldCompare(on); };
    bHold.addEventListener('contextmenu', (e) => e.preventDefault()); bHold.addEventListener('selectstart', (e) => e.preventDefault());
    bHold.addEventListener('pointerdown', (e) => { e.preventDefault(); setHold(true); }, { passive: false });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => bHold.addEventListener(ev, () => setHold(false)));
    const bRst = el('button', 'ps-chip', '보정초기화'); bRst.type = 'button'; bRst.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ adj: PF.defaultAdj(), grain: 0, vignette: 0 }, true); toast('보정 값 초기화'); renderActivePanel(); });
    top.append(bAuto, bHold, bRst); wrap.appendChild(top);

    const tabBar = el('div', 'ps-sub-tabs cols-4');
    [['basic','기본9'],['detail','선명세부3'],['color','색상별4'],['tex','질감3']].forEach(([k, lb]) => { const b = el('button', 'ps-sub-tab' + (subState.adjCat === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { subState.adjCat = k; renderActivePanel(); }); tabBar.appendChild(b); });
    wrap.appendChild(tabBar);
    const list = ADJ_GROUPS[subState.adjCat] || ADJ_GROUPS.basic, slBox = el('div', 'ps-sl-list');
    list.forEach((item) => {
      const curV = item.topKey ? (Number(cfg[item.key]) || 0) : (Number(adj[item.key]) || 0);
      slBox.appendChild(makeSliderRow(item.label, item.min, item.max, 1, curV, '', (v) => { if (!ensureReady()) return; if (item.topKey) patchCfg({ [item.key]: v }, false); else { const nextAdj = Object.assign(PF.defaultAdj(), getCfg().adj || {}); nextAdj[item.key] = v; patchCfg({ adj: nextAdj }, false); } }));
    });
    wrap.appendChild(slBox);
  }

  function buildCropPanel(wrap) {
    const PE = window.ProEffects; if (!PE) return;
    const cfg = getCfg(), geo = Object.assign(PE.defaultGeo(), cfg.geo || {});
    wrap.appendChild(makeToolHeader());

    const cSec = el('div', 'ps-sec-card');
    const cHd = el('div', 'ps-sec-hd');
    const cT = el('span', 'ps-sec-title'); cT.append(el('span', 'ps-sec-num', '1'), document.createTextNode('자르기 (9비율)'));
    cHd.append(cT, el('span', 'ps-sec-sub', '빈곳 터치 시 즉시 적용'));
    cSec.appendChild(cHd);
    const grid = el('div', 'ps-btn-grid cols-5');
    (PE.CROP_ASPECTS || []).forEach((asp) => {
      const b = el('button', 'ps-chip' + (asp.id === '4:5' ? ' ps-crop-wide' : '') + (geo.aspect === asp.id ? ' active' : ''), asp.label); b.type = 'button';
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        const baseC = hooks && hooks.getRawBaseCanvas ? hooks.getRawBaseCanvas() : (hooks.getBaseCanvas ? hooks.getBaseCanvas() : null), w = baseC ? baseC.width : 100, h = baseC ? baseC.height : 100;
        const nextRect = asp.ratio === 0 ? { x: 0, y: 0, w: 1, h: 1 } : (asp.ratio < 0 ? (geo.cropRect || { x: 0.05, y: 0.05, w: 0.9, h: 0.9 }) : PE.computeAspectCropRect(w, h, asp.ratio));
        patchCfg({ geo: Object.assign({}, geo, { aspect: asp.id, cropRect: nextRect }) }, true); notifyCanvasMode(); renderActivePanel();
      });
      grid.appendChild(b);
    });
    const bRstCrop = el('button', 'ps-chip ps-crop-wide', '자르기해제'); bRstCrop.type = 'button';
    bRstCrop.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ geo: Object.assign({}, geo, { aspect: 'orig', cropRect: { x: 0, y: 0, w: 1, h: 1 } }) }, true); renderActivePanel(); });
    grid.appendChild(bRstCrop);
    cSec.appendChild(grid);
    wrap.appendChild(cSec);

    const rSec = el('div', 'ps-sec-card');
    const rHd = el('div', 'ps-sec-hd');
    const rT = el('span', 'ps-sec-title'); rT.append(el('span', 'ps-sec-num', '2'), document.createTextNode('회전 · 반전 · 눈금자'));
    rHd.append(rT, el('span', 'ps-sec-sub', '드래그 시 격자'));
    rSec.appendChild(rHd);
    const row = el('div', 'ps-btn-grid cols-5');
    [
      ['↺ 좌90°', () => patchCfg({ geo: Object.assign({}, geo, { rot90: (geo.rot90 + 270) % 360 }) }, true)],
      ['↻ 우90°', () => patchCfg({ geo: Object.assign({}, geo, { rot90: (geo.rot90 + 90) % 360 }) }, true)],
      ['⇄ 좌우',  () => patchCfg({ geo: Object.assign({}, geo, { flipH: !geo.flipH }) }, true)],
      ['⇅ 상하',  () => patchCfg({ geo: Object.assign({}, geo, { flipV: !geo.flipV }) }, true)],
      ['초기화',  () => patchCfg({ geo: Object.assign({}, geo, { rot90: 0, fineRot: 0, flipH: false, flipV: false }) }, true)]
    ].forEach(([lb, fn]) => { const b = el('button', 'ps-chip slim', lb); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; fn(); renderActivePanel(); }); row.appendChild(b); });
    rSec.appendChild(row);

    const curFine = Number(geo.fineRot) || 0, dial = el('div', 'ps-ruler-wrap');
    const valBadge = el('div', 'ps-ruler-val', (curFine >= 0 ? '+' : '') + curFine.toFixed(1) + '°');
    const track = el('div', 'ps-ruler-track'), ticks = el('div', 'ps-ruler-ticks');
    for (let deg = -45; deg <= 45; deg += 3) ticks.appendChild(el('span', 'ps-rtick' + (deg === 0 ? ' zero' : (deg % 15 === 0 ? ' major' : ''))));
    track.append(ticks, el('div', 'ps-ruler-needle')); dial.append(valBadge, track);
    const updateRulerPos = (deg) => { valBadge.textContent = (deg > 0 ? '+' : '') + deg.toFixed(1) + '°'; ticks.style.transform = 'translateX(' + (-deg * 3.2).toFixed(1) + 'px)'; };
    updateRulerPos(curFine);
    let dragR = null;
    track.addEventListener('pointerdown', (e) => {
      if (!ensureReady()) return; e.preventDefault();
      try { track.setPointerCapture(e.pointerId); } catch (_) {}
      subState.rotatingNow = true; notifyCanvasMode();
      dragR = { pid: e.pointerId, startX: e.clientX, startDeg: Number((getCfg().geo || {}).fineRot) || 0 };
    });
    track.addEventListener('pointermove', (e) => {
      if (!dragR || e.pointerId !== dragR.pid) return;
      let next = Math.max(-45, Math.min(45, dragR.startDeg - (e.clientX - dragR.startX) * 0.25));
      if (Math.abs(next) <= 1.2) next = 0;
      next = Math.round(next * 10) / 10;
      updateRulerPos(next);
      patchCfg({ geo: Object.assign(PE.defaultGeo(), getCfg().geo || {}, { fineRot: next }) }, false);
    });
    const endR = (e) => { if (dragR && e.pointerId === dragR.pid) { dragR = null; subState.rotatingNow = false; notifyCanvasMode(); } };
    track.addEventListener('pointerup', endR); track.addEventListener('pointercancel', endR);
    rSec.appendChild(dial);
    wrap.appendChild(rSec);
  }

  function buildBorderPanel(wrap) {
    const PE = window.ProEffects; if (!PE) return;
    const bd = Object.assign(PE.defaultBorder(), getBorder()), st = bd.style || 'none';
    wrap.appendChild(makeToolHeader());

    const bgCard = el('div', 'ps-sec-card');
    const bgHd = el('div', 'ps-sec-hd');
    const bgTitle = el('span', 'ps-sec-title'); bgTitle.append(el('span', 'ps-sec-num', '1'), document.createTextNode('배경 만들기'));
    bgHd.append(bgTitle, el('span', 'ps-sec-sub', '04 전용 · 바로 꾸미기'));
    bgCard.appendChild(bgHd);
    const runBg = (opts) => {
      if (!hooks || !hooks.applyBackgroundSheet) return;
      generateBgSheetBlob(Object.assign({ ratio: subState.bgRatio, c1: subState.bgColor1, c2: subState.bgColor2, gradDir: subState.bgGradDir }, opts)).then((res) => { if (res && res.blob) hooks.applyBackgroundSheet(res); }).catch(() => toast('배경 생성 오류'));
    };
    const topActRow = el('div', 'ps-bg-top-row');
    const bUpload = el('button', 'ps-bg-upload-btn', '🖼 배경불러오기'); bUpload.type = 'button';
    bUpload.addEventListener('click', () => pickLocalImageUrl((u) => { runBg({ cat: 'photo', imgUrl: u, label: '배경사진' }); setTimeout(pruneUnusedBlobUrls, 1500); }));
    const bBgUndo = el('button', 'ps-bg-hist-btn', '↩️'); bBgUndo.id = 'btnBgUndo'; bBgUndo.type = 'button'; bBgUndo.title = '되돌리기 (최대 10회 창비우기·편집 복구)';
    bBgUndo.disabled = !(hooks && hooks.canUndoStage04 && hooks.canUndoStage04());
    bBgUndo.addEventListener('click', () => { if (hooks && hooks.undoStage04) hooks.undoStage04(); });
    const bClearStage = el('button', 'ps-bg-clear-btn', '창 비우기'); bClearStage.type = 'button';
    bClearStage.addEventListener('click', () => { if (hooks && hooks.clearStage04) hooks.clearStage04(); });
    const bBgRedo = el('button', 'ps-bg-hist-btn', '↪️'); bBgRedo.id = 'btnBgRedo'; bBgRedo.type = 'button'; bBgRedo.title = '앞으로 (다시 실행)';
    bBgRedo.disabled = !(hooks && hooks.canRedoStage04 && hooks.canRedoStage04());
    bBgRedo.addEventListener('click', () => { if (hooks && hooks.redoStage04) hooks.redoStage04(); });
    topActRow.append(bUpload, bBgUndo, bClearStage, bBgRedo); bgCard.appendChild(topActRow);
    const ratRow = el('div', 'ps-btn-grid cols-5');
    [['a4','A4세로'],['3:4','세로3:4'],['1:1','정사각'],['4:3','가로4:3'],['16:9','와이드']].forEach(([rk, lb]) => {
      const b = el('button', 'ps-chip slim' + (subState.bgRatio === rk ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => {
        subState.bgRatio = rk;
        if (rk !== 'a4') {
          if (subState.bgCat === 'hwp' || subState.bgCat === 'ppt') subState.bgCat = 'solid';
          if (window.OverlayEditor && window.OverlayEditor.setSheetKind) window.OverlayEditor.setSheetKind('other');
        }
        renderActivePanel();
      }); ratRow.appendChild(b);
    });
    bgCard.appendChild(ratRow);
    const isA4Mode = subState.bgRatio === 'a4';
    if (isA4Mode) { if (!['hwp','ppt','solid','grad','cover'].includes(subState.bgCat)) subState.bgCat = 'hwp'; }
    else { if (!['solid','grad','cover'].includes(subState.bgCat)) subState.bgCat = 'solid'; }
    const bgTabs = el('div', 'ps-sub-tabs ' + (isA4Mode ? 'cols-5' : 'cols-3'));
    const tabDefs = isA4Mode ? [['hwp','HWP'],['ppt','PPT'],['solid','단색'],['grad','그라데6'],['cover','표지6']] : [['solid','단색 4'],['grad','그라데 6'],['cover','표지 6']];
    tabDefs.forEach(([ck, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.bgCat === ck ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => {
        subState.bgCat = ck;
        if (ck === 'hwp') {
          subState.bgKey = 'white';
          runBg({ cat: 'solid', key: 'white', label: 'A4문서' });
          if (window.OverlayEditor && window.OverlayEditor.setSheetKind) window.OverlayEditor.setSheetKind('hwp');
          if (window.OverlayEditor && window.OverlayEditor.setDocGuideMode) window.OverlayEditor.setDocGuideMode(3);
        } else if (ck === 'ppt') {
          if (window.OverlayEditor && window.OverlayEditor.setSheetKind) window.OverlayEditor.setSheetKind('ppt');
          if (window.OverlayEditor && window.OverlayEditor.setDocGuideMode) window.OverlayEditor.setDocGuideMode(0);
        } else {
          if (window.OverlayEditor && window.OverlayEditor.setSheetKind) window.OverlayEditor.setSheetKind('other');
        }
        renderActivePanel();
      }); bgTabs.appendChild(b);
    });
    bgCard.appendChild(bgTabs);
    if (subState.bgCat === 'hwp') {
      const r = el('div', 'ps-btn-grid cols-3');
      [['white','순백 A4'],['ivory','미색 A4'],['gray','연회색 A4']].forEach(([k, lb]) => {
        const b = el('button', 'ps-chip slim' + (subState.bgKey === k ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => {
          subState.bgKey = k;
          runBg({ cat: 'solid', key: k, label: 'HWP_' + lb });
          if (window.OverlayEditor && window.OverlayEditor.setSheetKind) window.OverlayEditor.setSheetKind('hwp');
          if (window.OverlayEditor && window.OverlayEditor.setDocGuideMode) window.OverlayEditor.setDocGuideMode(3);
          renderActivePanel();
        }); r.appendChild(b);
      });
      bgCard.appendChild(r);
    } else if (subState.bgCat === 'ppt') {
      const r = el('div', 'ps-btn-grid cols-5');
      [['pptClean','순백'],['pptCover','표지형'],['pptHeader','헤더형'],['pptSplit','2단분할'],['pptDark','다크']].forEach(([k, lb]) => {
        const b = el('button', 'ps-chip slim' + (subState.bgKey === k ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => {
          subState.bgKey = k;
          runBg({ cat: 'ppt', key: k, label: 'PPT_' + lb });
          if (window.OverlayEditor && window.OverlayEditor.setSheetKind) window.OverlayEditor.setSheetKind('ppt');
          if (window.OverlayEditor && window.OverlayEditor.setDocGuideMode) window.OverlayEditor.setDocGuideMode(0);
          renderActivePanel();
        }); r.appendChild(b);
      });
      bgCard.appendChild(r);
    } else if (subState.bgCat === 'solid') {
      const r = el('div', 'ps-btn-grid cols-4');
      [['white','순백'],['ivory','미색'],['gray','연회색']].forEach(([k, lb]) => {
        const b = el('button', 'ps-chip slim' + (subState.bgKey === k ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => { subState.bgKey = k; runBg({ cat: 'solid', key: k, label: lb + '배경' }); renderActivePanel(); }); r.appendChild(b);
      });
      const bCol = el('button', 'ps-color-pill'); bCol.type = 'button';
      const isTr = subState.bgKey === 'transparent';
      const dot = el('span', 'ps-col-dot' + (isTr ? ' is-trans' : '')); if (!isTr) dot.style.backgroundColor = subState.bgColor1;
      bCol.append(el('span', '', '색도표'), dot);
      bCol.addEventListener('click', () => openColorPicker(isTr ? 'transparent' : subState.bgColor1, (hx) => { if (hx === 'transparent') { subState.bgKey = 'transparent'; runBg({ cat: 'solid', key: 'transparent', label: '투명배경' }); } else { subState.bgColor1 = hx; subState.bgKey = 'custom'; runBg({ cat: 'solid', key: 'custom', c1: hx, label: '단색배경' }); } renderActivePanel(); }, null, { allowTransparent: true }));
      r.appendChild(bCol); bgCard.appendChild(r);
    } else if (subState.bgCat === 'grad') {
      const r = el('div', 'ps-btn-grid cols-3');
      [['sunset','노을'],['sky','하늘'],['mint','민트'],['lavender','라벤더'],['peach','피치'],['midnight','미드나잇']].forEach(([k, lb]) => {
        const b = el('button', 'ps-chip slim' + (subState.bgKey === k ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => { subState.bgKey = k; runBg({ cat: 'grad', key: k, label: lb + '배경' }); renderActivePanel(); }); r.appendChild(b);
      });
      bgCard.appendChild(r);
      const cRow = el('div', 'ps-btn-grid cols-3');
      const mkGC = (lb, cur, onP) => { const bt = el('button', 'ps-color-pill'); bt.type = 'button'; const d = el('span', 'ps-col-dot'); d.style.backgroundColor = cur; bt.append(el('span', '', lb), d); bt.addEventListener('click', () => openColorPicker(cur, onP)); return bt; };
      const bAppG = el('button', 'ps-chip slim pri', '2색 적용'); bAppG.type = 'button'; bAppG.addEventListener('click', () => { subState.bgKey = 'customGrad'; runBg({ cat: 'grad', key: 'customGrad', label: '맞춤그라데' }); });
      cRow.append(mkGC('시작색', subState.bgColor1, (hx) => { subState.bgColor1 = hx; renderActivePanel(); }), mkGC('끝색', subState.bgColor2, (hx) => { subState.bgColor2 = hx; renderActivePanel(); }), bAppG);
      bgCard.appendChild(cRow);
      const dirRow = el('div', 'ps-btn-grid cols-5');
      [['tl','좌상'],['tr','우상'],['center','중앙'],['bl','좌하'],['br','우하']].forEach(([dk, dl]) => {
        const bdBtn = el('button', 'ps-chip slim' + (subState.bgGradDir === dk ? ' active' : ''), dl); bdBtn.type = 'button';
        bdBtn.addEventListener('click', () => { subState.bgGradDir = dk; const curK = BG_GRADS[subState.bgKey] ? subState.bgKey : 'customGrad'; runBg({ cat: 'grad', key: curK, gradDir: dk, label: '그라데배경' }); renderActivePanel(); });
        dirRow.appendChild(bdBtn);
      });
      bgCard.appendChild(dirRow);
    } else {
      const r = el('div', 'ps-btn-grid cols-3');
      [['grid','모눈노트'],['lined','줄노트'],['hanji','한지종이'],['dots','도트카드'],['invite','초대장금선'],['magazine','매거진표지']].forEach(([k, lb]) => {
        const b = el('button', 'ps-chip slim' + (subState.bgKey === k ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => { subState.bgKey = k; runBg({ cat: 'cover', key: k, label: lb }); renderActivePanel(); }); r.appendChild(b);
      });
      bgCard.appendChild(r);
    }
    const preWrap = el('div', 'ps-bg-preset-wrap');
    preWrap.appendChild(el('span', 'ps-bg-preset-lbl', '빠른 배경 프리셋'));
    const preRow = el('div', 'ps-bg-preset-row');
    [
      { key: 'transparent', cat: 'solid', name: '투명배경' },
      { key: 'grid', cat: 'cover', name: '모눈노트' },
      { key: 'customGrad', cat: 'grad', name: '자유색상' },
      { key: 'invite', cat: 'cover', name: '초대장' },
      { key: 'hanji', cat: 'cover', name: '한지' }
    ].forEach((pr) => {
      const b = el('button', 'ps-bg-thumb-btn' + (subState.bgKey === pr.key ? ' active' : '')); b.type = 'button';
      const sw = el('span', 'ps-bg-thumb-sw'); sw.dataset.pre = pr.key;
      if (pr.key === 'customGrad') sw.style.background = 'linear-gradient(135deg, ' + subState.bgColor1 + ', ' + subState.bgColor2 + ')';
      b.append(sw, el('span', 'ps-bg-thumb-nm', pr.name));
      b.addEventListener('click', () => {
        subState.bgCat = pr.cat; subState.bgKey = pr.key;
        if (pr.key === 'customGrad') runBg({ cat: 'grad', key: 'customGrad', c1: subState.bgColor1, c2: subState.bgColor2, gradDir: subState.bgGradDir, label: '자유색상' });
        else runBg({ cat: pr.cat, key: pr.key, label: pr.name });
        renderActivePanel();
      });
      preRow.appendChild(b);
    });
    preWrap.appendChild(preRow);

    const myLbl = el('span', 'ps-bg-preset-lbl ps-mywork-lbl', '내 작품 프리셋 (5칸 · 편집상태 통째 저장)');
    preWrap.appendChild(myLbl);
    const myWrap = el('div', 'ps-bg-preset-row ps-mywork-row');
    for (let si = 0; si < 5; si++) {
      const saved = myWorkSlots[si];
      if (!saved) {
        const bEmpty = el('button', 'ps-bg-thumb-btn ps-mywork-empty'); bEmpty.type = 'button';
        bEmpty.title = '내 작품 ' + (si + 1) + '번 칸에 현재 04 편집화면 저장';
        const sw = el('span', 'ps-bg-thumb-sw ps-mywork-plus', '+');
        bEmpty.append(sw);
        bEmpty.addEventListener('click', async () => {
          if (!hooks || !hooks.saveWorkPreset) return;
          const res = await hooks.saveWorkPreset(si);
          if (res) { myWorkSlots[si] = res; renderActivePanel(); }
        });
        myWrap.appendChild(bEmpty);
      } else {
        const card = el('div', 'ps-bg-thumb-btn ps-mywork-filled');
        const bUse = el('button', 'ps-mywork-use'); bUse.type = 'button';
        bUse.title = (saved.name || ('내작품' + (si + 1))) + ' 불러오기';
        const sw = el('span', 'ps-bg-thumb-sw ps-mywork-pic');
        if (saved.thumbUrl) {
          const im = document.createElement('img');
          im.src = saved.thumbUrl; im.alt = '저장작품 ' + (si + 1); im.className = 'ps-mywork-img'; im.draggable = false;
          sw.appendChild(im);
        }
        bUse.append(sw);
        bUse.addEventListener('click', () => {
          if (hooks && hooks.loadWorkPreset) hooks.loadWorkPreset(si);
        });
        const bDel = el('button', 'ps-mywork-del', '×'); bDel.type = 'button';
        bDel.title = '내 작품 ' + (si + 1) + '번 삭제';
        bDel.setAttribute('aria-label', '내 작품 ' + (si + 1) + '번 삭제');
        bDel.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          if (window.PresetDB && window.PresetDB.remove) {
            try { await window.PresetDB.remove(si); } catch (_) {}
          }
          myWorkSlots[si] = null;
          toast('내 작품 ' + (si + 1) + '번 삭제됨');
          renderActivePanel();
        });
        card.append(bUse, bDel);
        myWrap.appendChild(card);
      }
    }
    preWrap.appendChild(myWrap);
    bgCard.appendChild(preWrap);
    wrap.appendChild(bgCard);

    const bdCard = el('div', 'ps-sec-card');
    const bdHd = el('div', 'ps-sec-hd');
    const bdTitle = el('span', 'ps-sec-title'); bdTitle.append(el('span', 'ps-sec-num', '2'), document.createTextNode('테두리 · 액자 15종'));
    bdHd.append(bdTitle, el('span', 'ps-sec-sub', '테두리 · 날짜스탬프'));
    bdCard.appendChild(bdHd);
    const wrapOrig = wrap;
    wrap = bdCard;

    const catBar = el('div', 'ps-sub-tabs cols-4');
    [['basic','기본 4'],['photo','사진 4'],['effect','입체 4'],['decor','장식 4']].forEach(([k, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.borderCat === k ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => { subState.borderCat = k; renderActivePanel(); }); catBar.appendChild(b);
    });
    wrap.appendChild(catBar);

    const list = (PE.BORDER_STYLES || []).filter((s) => s.id === 'none' || s.cat === subState.borderCat);
    const stGrid = el('div', 'ps-btn-grid cols-5');
    list.forEach((item) => {
      const b = el('button', 'ps-chip slim' + (st === item.id ? ' active' : ''), item.name); b.type = 'button';
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        if (item.id === 'none') { patchBorder({ style: 'none', radius: 0, ngBlink: false }, true); renderActivePanel(); return; }
        const p = { style: item.id };
        if (item.id === 'round' && !(Number(bd.radius) > 0)) p.radius = 18;
        if (item.id === 'fabric' && bd.color === '#ffffff') { p.color = '#e7dcc8'; p.color2 = '#8b6f4e'; }
        if (item.id === 'neonGlow' && bd.color === '#ffffff') p.color = '#00f0ff';
        if (item.id === 'vignetteFade' && bd.color === '#ffffff') p.color = '#000000';
        patchBorder(p, true); renderActivePanel();
      });
      stGrid.appendChild(b);
    });
    wrap.appendChild(stGrid);

    const optBox = el('div', 'ps-sub-box');
    const mkRow = (cols, arr, curVal, key) => {
      const g = el('div', 'ps-btn-grid cols-' + cols);
      arr.forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + (curVal === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; patchBorder({ [key]: k }, true); renderActivePanel(); }); g.appendChild(b); });
      return g;
    };

    if (st === 'solid') {
      const r1 = el('div', 'ps-btn-grid cols-4');
      [['inside','안쪽'],['center','중앙'],['outside','바깥']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.pos || 'inside') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ pos: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      const bSide = el('button', 'ps-chip slim' + (bd.perSide ? ' active' : ''), '변별두께'); bSide.type = 'button'; bSide.addEventListener('click', () => { if (ensureReady()) { patchBorder({ perSide: !bd.perSide }, true); renderActivePanel(); } });
      r1.appendChild(bSide); optBox.appendChild(r1);
      const r2 = el('div', 'ps-btn-grid cols-2'); r2.append(makeColorTriggerBtn('선 색상', bd.color, (hx) => patchBorder({ color: hx }, true)));
      optBox.appendChild(r2);
      if (!bd.perSide) optBox.appendChild(makeSliderRow('두께', 1, 100, 1, Number(bd.width) || 12, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      else [['wTop','위'],['wBottom','아래'],['wLeft','좌'],['wRight','우']].forEach(([k, lb]) => optBox.appendChild(makeSliderRow(lb, 0, 80, 1, Number(bd[k]) || 12, 'px', (v) => { if (ensureReady()) patchBorder({ [k]: v }, false); })));
    } else if (st === 'double') {
      optBox.appendChild(mkRow(3, [['thickThin','굵+가'],['thinThick','가+굵'],['thinThin','가는2선']], bd.dblMode || 'thickThin', 'dblMode'));
      const cRow = el('div', 'ps-btn-grid cols-2'); cRow.append(makeColorTriggerBtn('바깥색', bd.color, (hx) => patchBorder({ color: hx }, true)), makeColorTriggerBtn('안쪽색', bd.color2, (hx) => patchBorder({ color2: hx }, true)));
      optBox.appendChild(cRow);
      optBox.appendChild(makeSliderRow('바깥두께', 2, 40, 1, Number(bd.width) || 12, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      optBox.appendChild(makeSliderRow('안쪽두께', 1, 24, 1, Number(bd.innerWidth) || 4, 'px', (v) => { if (ensureReady()) patchBorder({ innerWidth: v }, false); }));
      optBox.appendChild(makeSliderRow('선 간격', 2, 30, 1, Number(bd.dblGap) || 6, 'px', (v) => { if (ensureReady()) patchBorder({ dblGap: v }, false); }));
    } else if (st === 'round') {
      const r1 = el('div', 'ps-btn-grid cols-4');
      [['rect','사각둥글'],['circle','원형마스크']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.roundShape || 'rect') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ roundShape: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      [['transparent','투명PNG'],['color','배경색']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.roundBgMode || 'transparent') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ roundBgMode: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      optBox.appendChild(r1);
      const cRow = el('div', 'ps-btn-grid cols-2');
      cRow.append(makeColorTriggerBtn('테두리색', bd.color, (hx) => patchBorder({ color: hx }, true)), makeColorTriggerBtn('바깥배경', bd.roundBgMode === 'transparent' ? 'transparent' : bd.bgColor, (hx) => patchBorder(hx === 'transparent' ? { roundBgMode: 'transparent', bgColor: '' } : { bgColor: hx, roundBgMode: 'color' }, true), { allowTransparent: true }));
      optBox.appendChild(cRow);
      if ((bd.roundShape || 'rect') === 'rect') optBox.appendChild(makeSliderRow('모서리', 0, 50, 1, Number(bd.radius) || 18, '%', (v) => { if (ensureReady()) patchBorder({ radius: v }, false); }));
      optBox.appendChild(makeSliderRow('선 두께', 0, 40, 1, Number(bd.width) || 6, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
    } else if (st === 'dashed') {
      const r1 = el('div', 'ps-btn-grid cols-5');
      [['dotted','점선'],['dashed','파선'],['dashdot','점파선']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.dashKind || 'dashed') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ dashKind: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      [['butt','각진끝'],['round','둥근끝']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.dashCap || 'butt') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ dashCap: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      optBox.appendChild(r1);
      optBox.appendChild(makeColorTriggerBtn('선 색상', bd.color, (hx) => patchBorder({ color: hx }, true)));
      optBox.appendChild(makeSliderRow('선 두께', 1, 30, 1, Number(bd.width) || 6, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      optBox.appendChild(makeSliderRow('선 길이', 3, 40, 1, Number(bd.dashLen) || 12, 'px', (v) => { if (ensureReady()) patchBorder({ dashLen: v }, false); }));
      optBox.appendChild(makeSliderRow('간격', 2, 36, 1, Number(bd.dashGap) || 8, 'px', (v) => { if (ensureReady()) patchBorder({ dashGap: v }, false); }));
    } else if (st === 'polaroid') {
      const r1 = el('div', 'ps-btn-grid cols-4');
      [['#ffffff','흰색'],['#faf3e0','크림'],['#18181b','검정']].forEach(([hx, lb]) => { const b = el('button', 'ps-chip slim' + (bd.color === hx ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ color: hx }, true); renderActivePanel(); } }); r1.appendChild(b); });
      r1.appendChild(makeColorTriggerBtn('직접색', bd.color, (hx) => patchBorder({ color: hx }, true)));
      optBox.appendChild(r1);
      const tRow = el('div', 'ps-h-row'), tin = el('input', 'ps-text-in'); tin.type = 'text'; tin.maxLength = 42; tin.value = bd.polText || ''; tin.placeholder = '폴라로이드 하단 한 줄 문구 입력';
      tin.addEventListener('input', () => { if (ensureReady()) patchBorder({ polText: tin.value }, false); });
      const fSel = el('select', 'ps-sel-in');
      ALL_FONTS.slice(0, 18).forEach((f) => { const op = document.createElement('option'); op.value = f.fam; op.textContent = f.name; if (bd.polFont === f.fam) op.selected = true; fSel.appendChild(op); });
      fSel.addEventListener('change', () => { if (ensureReady()) { loadFontLazy(fSel.value); patchBorder({ polFont: fSel.value }, true); } });
      tRow.append(tin, fSel); optBox.appendChild(tRow);
      const r2 = el('div', 'ps-btn-grid cols-4');
      [['left','좌정렬'],['center','중정렬'],['right','우정렬']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.polAlign || 'center') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ polAlign: k }, true); renderActivePanel(); } }); r2.appendChild(b); });
      r2.appendChild(makeColorTriggerBtn('글자색', bd.polTextColor, (hx) => patchBorder({ polTextColor: hx }, true)));
      optBox.appendChild(r2);
      optBox.appendChild(makeSliderRow('여백', 6, 44, 1, Number(bd.width) || 16, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      optBox.appendChild(makeSliderRow('하단비율', 1.5, 4.5, 0.1, Number(bd.polBotRatio) || 3.0, 'x', (v) => { if (ensureReady()) patchBorder({ polBotRatio: v }, false); }));
      optBox.appendChild(makeSliderRow('글자크기', 12, 40, 1, Number(bd.polFontSize) || 22, 'px', (v) => { if (ensureReady()) patchBorder({ polFontSize: v }, false); }));
      optBox.appendChild(makeSliderRow('기울임', -5, 5, 0.5, Number(bd.polTilt) || 0, '°', (v) => { if (ensureReady()) patchBorder({ polTilt: v }, false); }));
    } else if (st === 'filmStrip') {
      const r1 = el('div', 'ps-btn-grid cols-5');
      [['#161618','검정'],['#3f3f46','진회'],['#7c3a18','주황갈']].forEach(([hx, lb]) => { const b = el('button', 'ps-chip slim' + (bd.filmColor === hx ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ filmColor: hx }, true); renderActivePanel(); } }); r1.appendChild(b); });
      [['h','가로형'],['v','세로형']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.filmOrient || 'h') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ filmOrient: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      optBox.appendChild(r1);
      const r2 = el('div', 'ps-btn-grid cols-4');
      [['round','둥근구멍'],['rect','사각구멍']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.filmHoleShape || 'round') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ filmHoleShape: k }, true); renderActivePanel(); } }); r2.appendChild(b); });
      const bNum = el('button', 'ps-chip slim' + (bd.filmNumOn ? ' active' : ''), '번호표시'); bNum.type = 'button'; bNum.addEventListener('click', () => { if (ensureReady()) { patchBorder({ filmNumOn: !bd.filmNumOn }, true); renderActivePanel(); } });
      const numIn = el('input', 'ps-text-in slim'); numIn.type = 'text'; numIn.maxLength = 8; numIn.value = bd.filmNumText || '12A'; numIn.placeholder = '12A';
      numIn.addEventListener('input', () => { if (ensureReady()) patchBorder({ filmNumText: numIn.value }, false); });
      r2.append(bNum, numIn); optBox.appendChild(r2);
      optBox.appendChild(makeSliderRow('띠 두께', 10, 46, 1, Number(bd.width) || 22, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      optBox.appendChild(makeSliderRow('구멍크기', 20, 90, 2, Number(bd.filmHoleSize) || 50, '%', (v) => { if (ensureReady()) patchBorder({ filmHoleSize: v }, false); }));
      optBox.appendChild(makeSliderRow('구멍간격', 20, 100, 2, Number(bd.filmHoleGap) || 50, '%', (v) => { if (ensureReady()) patchBorder({ filmHoleGap: v }, false); }));
    } else if (st === 'vintagePaper') {
      const r1 = el('div', 'ps-btn-grid cols-4');
      [['#f5eedc','크림'],['#ebdca8','누런색'],['#e7e5e0','회백색']].forEach(([hx, lb]) => { const b = el('button', 'ps-chip slim' + (bd.vpPaper === hx ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ vpPaper: hx }, true); renderActivePanel(); } }); r1.appendChild(b); });
      r1.appendChild(makeColorTriggerBtn('종이색', bd.vpPaper, (hx) => patchBorder({ vpPaper: hx }, true)));
      optBox.appendChild(r1);
      optBox.appendChild(makeSliderRow('여백', 6, 48, 1, Number(bd.width) || 18, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      optBox.appendChild(makeSliderRow('거친가장', 0, 100, 2, Number(bd.vpRough) || 35, '%', (v) => { if (ensureReady()) patchBorder({ vpRough: v }, false); }));
      optBox.appendChild(makeSliderRow('종이질감', 0, 100, 2, Number(bd.vpNoise) || 35, '%', (v) => { if (ensureReady()) patchBorder({ vpNoise: v }, false); }));
      optBox.appendChild(makeSliderRow('얼룩', 0, 100, 2, Number(bd.vpStain) || 30, '%', (v) => { if (ensureReady()) patchBorder({ vpStain: v }, false); }));
      optBox.appendChild(makeSliderRow('바램', 0, 100, 2, Number(bd.vpFade) || 18, '%', (v) => { if (ensureReady()) patchBorder({ vpFade: v }, false); }));
    } else if (st === 'matFrame') {
      const r1 = el('div', 'ps-btn-grid cols-5');
      [['darkWood','진나무'],['lightWood','밝나무'],['gold','금색'],['black','검정']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.frameMat || 'darkWood') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ frameMat: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      const bIn = el('button', 'ps-chip slim' + (bd.matInnerShadow ? ' active' : ''), '안그림자'); bIn.type = 'button'; bIn.addEventListener('click', () => { if (ensureReady()) { patchBorder({ matInnerShadow: !bd.matInnerShadow }, true); renderActivePanel(); } });
      r1.appendChild(bIn); optBox.appendChild(r1);
      optBox.appendChild(makeColorTriggerBtn('매트색', bd.color, (hx) => patchBorder({ color: hx }, true)));
      optBox.appendChild(makeSliderRow('프레임', 6, 48, 1, Number(bd.width) || 18, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      optBox.appendChild(makeSliderRow('매트두께', 0, 48, 1, Number(bd.matWidth) || 16, 'px', (v) => { if (ensureReady()) patchBorder({ matWidth: v }, false); }));
    } else if (st === 'shadowCard') {
      const r1 = el('div', 'ps-btn-grid cols-4');
      [['white','흰배경'],['gray','연회색'],['grad','그라데']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.scBgMode || 'white') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ scBgMode: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      r1.appendChild(makeColorTriggerBtn('그림자색', bd.scColor, (hx) => patchBorder({ scColor: hx }, true)));
      optBox.appendChild(r1);
      optBox.appendChild(makeSliderRow('여백', 6, 44, 1, Number(bd.scPad) || 14, 'px', (v) => { if (ensureReady()) patchBorder({ scPad: v }, false); }));
      optBox.appendChild(makeSliderRow('번짐', 0, 60, 1, Number(bd.scBlur) || 24, 'px', (v) => { if (ensureReady()) patchBorder({ scBlur: v }, false); }));
      optBox.appendChild(makeSliderRow('방향', 0, 360, 5, Number(bd.scAngle) || 135, '°', (v) => { if (ensureReady()) patchBorder({ scAngle: v }, false); }));
      optBox.appendChild(makeSliderRow('거리', 0, 36, 1, Number(bd.scDist) || 12, 'px', (v) => { if (ensureReady()) patchBorder({ scDist: v }, false); }));
      optBox.appendChild(makeSliderRow('진하기', 5, 100, 5, Number(bd.scAlpha) || 45, '%', (v) => { if (ensureReady()) patchBorder({ scAlpha: v }, false); }));
      optBox.appendChild(makeSliderRow('둥글기', 0, 50, 1, Number(bd.radius) || 8, '%', (v) => { if (ensureReady()) patchBorder({ radius: v }, false); }));
    } else if (st === 'bevel') {
      optBox.appendChild(mkRow(4, [['tl','광원좌상'],['tr','광원우상'],['bl','광원좌하'],['br','광원우하']], bd.bvLight || 'tl', 'bvLight'));
      const r2 = el('div', 'ps-btn-grid cols-5');
      const bInv = el('button', 'ps-chip slim' + (bd.bvInvert ? ' active' : ''), bd.bvInvert ? '오목' : '볼록'); bInv.type = 'button'; bInv.addEventListener('click', () => { if (ensureReady()) { patchBorder({ bvInvert: !bd.bvInvert }, true); renderActivePanel(); } });
      r2.appendChild(bInv);
      [['none','기본색'],['silver','은색'],['gold','금색']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.bvMetal || 'none') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ bvMetal: k }, true); renderActivePanel(); } }); r2.appendChild(b); });
      r2.appendChild(makeColorTriggerBtn('색상', bd.color, (hx) => patchBorder({ color: hx, bvMetal: 'none' }, true)));
      optBox.appendChild(r2);
      optBox.appendChild(makeSliderRow('입체두께', 4, 44, 1, Number(bd.width) || 12, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
    } else if (st === 'neonGlow') {
      const r1 = el('div', 'ps-btn-grid cols-4');
      [['single','단색네온'],['double','이중네온']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.ngMode || 'double') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ ngMode: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      const bBlk = el('button', 'ps-chip slim' + (bd.ngBlink ? ' active' : ''), '깜빡임'); bBlk.type = 'button'; bBlk.addEventListener('click', () => { if (ensureReady()) { patchBorder({ ngBlink: !bd.ngBlink }, true); renderActivePanel(); } });
      r1.append(bBlk, makeColorTriggerBtn('빛 색상', bd.color, (hx) => patchBorder({ color: hx }, true)));
      optBox.appendChild(r1);
      optBox.appendChild(makeSliderRow('빛 반경', 4, 60, 1, Number(bd.ngRadius) || 24, 'px', (v) => { if (ensureReady()) patchBorder({ ngRadius: v }, false); }));
      optBox.appendChild(makeSliderRow('빛 세기', 15, 100, 5, Number(bd.ngPower) || 75, '%', (v) => { if (ensureReady()) patchBorder({ ngPower: v }, false); }));
      optBox.appendChild(makeSliderRow('선 두께', 2, 24, 1, Number(bd.width) || 8, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
    } else if (st === 'vignetteFade') {
      const r1 = el('div', 'ps-btn-grid cols-5');
      [['rect','사각형'],['circle','원형']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.vfShape || 'rect') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ vfShape: k }, true); renderActivePanel(); } }); r1.appendChild(b); });
      [['#000000','검정'],['#ffffff','흰색']].forEach(([hx, lb]) => { const b = el('button', 'ps-chip slim' + (bd.color === hx ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ color: hx }, true); renderActivePanel(); } }); r1.appendChild(b); });
      r1.appendChild(makeColorTriggerBtn('직접색', bd.color, (hx) => patchBorder({ color: hx }, true)));
      optBox.appendChild(r1);
      optBox.appendChild(makeSliderRow('범위', 8, 70, 1, Number(bd.vfRange) || 35, '%', (v) => { if (ensureReady()) patchBorder({ vfRange: v }, false); }));
      optBox.appendChild(makeSliderRow('세기', 10, 100, 5, Number(bd.vfPower) || 75, '%', (v) => { if (ensureReady()) patchBorder({ vfPower: v }, false); }));
    } else if (st === 'gradient') {
      optBox.appendChild(mkRow(4, [['h','가로'],['v','세로'],['diag','대각선'],['radial','원형']], bd.gradDir || 'diag', 'gradDir'));
      const pRow = el('div', 'ps-btn-grid cols-4');
      (PE.GRADIENT_PRESETS || []).forEach((pr) => { const b = el('button', 'ps-chip slim' + (bd.gradPreset === pr.id ? ' active' : ''), pr.name); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ gradPreset: pr.id, color: pr.c1, color2: pr.c2 }, true); renderActivePanel(); } }); pRow.appendChild(b); });
      optBox.appendChild(pRow);
      const cRow = el('div', 'ps-btn-grid cols-2'); cRow.append(makeColorTriggerBtn('시작색', bd.color, (hx) => patchBorder({ color: hx, gradPreset: 'custom' }, true)), makeColorTriggerBtn('끝색', bd.color2, (hx) => patchBorder({ color2: hx, gradPreset: 'custom' }, true)));
      optBox.appendChild(cRow);
      optBox.appendChild(makeSliderRow('두께', 4, 48, 1, Number(bd.width) || 14, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
    } else if (st === 'cornerDecor') {
      optBox.appendChild(mkRow(5, [['bracket','직각'],['roundBracket','둥근'],['triangle','삼각'],['vine','넝쿨'],['flower','별꽃']], bd.cdKind || 'bracket', 'cdKind'));
      const r2 = el('div', 'ps-btn-grid cols-2');
      const bOut = el('button', 'ps-chip slim' + (bd.cdOutline ? ' active' : ''), '가는 외곽선 함께'); bOut.type = 'button'; bOut.addEventListener('click', () => { if (ensureReady()) { patchBorder({ cdOutline: !bd.cdOutline }, true); renderActivePanel(); } });
      r2.append(bOut, makeColorTriggerBtn('장식색', bd.color, (hx) => patchBorder({ color: hx }, true)));
      optBox.appendChild(r2);
      optBox.appendChild(makeSliderRow('크기', 10, 64, 1, Number(bd.cdSize) || 24, 'px', (v) => { if (ensureReady()) patchBorder({ cdSize: v }, false); }));
      optBox.appendChild(makeSliderRow('선 두께', 1, 20, 1, Number(bd.width) || 6, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
    } else if (st === 'pattern') {
      const pRow1 = el('div', 'ps-btn-grid cols-7');
      [['stamp','우표'],['check','체크'],['dots','점'],['stripes','줄'],['wave','물결'],['zigzag','지그'],['heartStar','♥★']].forEach(([k, lb]) => { const b = el('button', 'ps-chip slim' + ((bd.patKind || 'stamp') === k ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady()) { patchBorder({ patKind: k }, true); renderActivePanel(); } }); pRow1.appendChild(b); });
      optBox.appendChild(pRow1);
      const cRow = el('div', 'ps-btn-grid cols-2'); cRow.append(makeColorTriggerBtn('바탕색', bd.color, (hx) => patchBorder({ color: hx }, true)), makeColorTriggerBtn('무늬색', bd.color2, (hx) => patchBorder({ color2: hx }, true)));
      optBox.appendChild(cRow);
      optBox.appendChild(makeSliderRow('띠 두께', 6, 48, 1, Number(bd.width) || 14, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
      optBox.appendChild(makeSliderRow('패턴크기', 8, 48, 1, Number(bd.patSize) || 20, 'px', (v) => { if (ensureReady()) patchBorder({ patSize: v }, false); }));
    } else if (st === 'fabric') {
      const cRow = el('div', 'ps-btn-grid cols-2'); cRow.append(makeColorTriggerBtn('천 색상', bd.color, (hx) => patchBorder({ color: hx }, true)), makeColorTriggerBtn('실 색상', bd.color2, (hx) => patchBorder({ color2: hx }, true)));
      optBox.appendChild(cRow);
      optBox.appendChild(makeSliderRow('두께', 6, 40, 1, Number(bd.width) || 14, 'px', (v) => { if (ensureReady()) patchBorder({ width: v }, false); }));
    }

    if (st !== 'none') wrap.appendChild(optBox);

    const footBox = el('div', 'ps-sub-box');
    if (st !== 'none' && st !== 'round' && st !== 'shadowCard') {
      footBox.appendChild(makeSliderRow('둥글기', 0, 50, 1, Number(bd.radius) || 0, '%', (v) => { if (ensureReady()) patchBorder({ radius: v }, false); }));
    }
    const dsOn = (hooks && hooks.hasDateStamp && hooks.hasDateStamp()) || false;
    const curPos = dsOn ? (bd.stampPos && bd.stampPos !== 'none' ? bd.stampPos : 'br') : 'none';
    const stRow = el('div', 'ps-btn-grid cols-5');
    [['none','날짜OFF'],['br','우하'],['bl','좌하'],['tr','우상'],['tl','좌상']].forEach(([k, lb]) => {
      const b = el('button', 'ps-chip slim' + (curPos === k ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        if (k === 'none') {
          if (hooks && hooks.removeDateStamp) hooks.removeDateStamp();
          patchBorder({ stampPos: 'none' }, true);
        } else {
          if (hooks && hooks.upsertDateStamp) hooks.upsertDateStamp(k, bd.stampColor || '#ff7b24');
          patchBorder({ stampPos: k }, false);
          toast('날짜 생성됨 · 이미지 위에서 이동·회전·[T]수정 가능');
        }
        renderActivePanel();
      });
      stRow.appendChild(b);
    });
    footBox.appendChild(stRow);
    if (curPos !== 'none') {
      footBox.appendChild(makeColorTriggerBtn('날짜색', bd.stampColor || '#ff7b24', (hx) => {
        patchBorder({ stampColor: hx }, false);
        if (hooks && hooks.updateDateStampColor) hooks.updateDateStampColor(hx);
      }));
    }
    wrap.appendChild(footBox);
    wrapOrig.appendChild(bdCard);
  }
  function buildEffectPanel(wrap) {
    const PE = window.ProEffects; if (!PE) return;
    const cfg = getCfg(), fx = Object.assign(PE.defaultFx(), cfg.fx || {});
    const stack = Array.isArray(cfg.fxStack) ? cfg.fxStack : [], redo = Array.isArray(cfg.fxRedo) ? cfg.fxRedo : [];
    const hdBtns = [];
    if (stack.length > 0) {
      const bBack = el('button', 'ps-hd-act ps-fx-nav', '◀'); bBack.type = 'button'; bBack.title = '직전 누적 효과 뒤로';
      bBack.addEventListener('click', () => {
        if (!ensureReady()) return;
        const c = getCfg(), st = (c.fxStack || []).slice(), rd = (c.fxRedo || []).slice();
        if (!st.length) return;
        rd.push(st.pop());
        patchCfg({ fxStack: st, fxRedo: rd }, true);
        toast('누적 효과 뒤로 (남은 누적 ' + st.length + '개)'); renderActivePanel();
      });
      hdBtns.push(bBack);
    }
    const hasCurFx = !!(fx.type && fx.type !== 'none' && (Number(fx.amt) || 0) > 0);
    const bCommit = el('button', 'ps-hd-act' + (hasCurFx ? ' active' : ''), stack.length > 0 ? ('적용(' + stack.length + ')') : '적용');
    bCommit.type = 'button'; bCommit.title = '현재 효과를 누적 확정하고 다음 효과 이어서 적용';
    bCommit.addEventListener('click', () => {
      if (!ensureReady()) return;
      const c = getCfg(), curF = Object.assign(PE.defaultFx(), c.fx || {}), st = (c.fxStack || []).slice();
      if (!curF.type || curF.type === 'none' || !(Number(curF.amt) > 0)) { toast('먼저 누적할 효과를 선택해 주세요'); return; }
      if (st.length >= 6) { toast('효과는 최대 6개까지 누적할 수 있습니다'); return; }
      const item = Object.assign({}, curF);
      if (curF.type === 'pageCurl' || curF.type === 'tornEdge') {
        item.curlCorner = c.curlCorner || 'br'; item.curlStyle = c.curlStyle || 'curl';
        item.curlMode = c.curlMode || 'medium'; item.curlAngle = Number(c.curlAngle) || 0;
        item.curlLift = c.curlLift != null ? Number(c.curlLift) : 38;
      }
      st.push(item);
      patchCfg({ fxStack: st, fxRedo: [], fx: Object.assign({}, curF, { type: 'none', amt: 50 }) }, true);
      toast('효과 적용 완료 (누적 ' + st.length + '개) · 다음 효과를 이어서 선택하세요');
      renderActivePanel();
    });
    hdBtns.push(bCommit);
    if (redo.length > 0) {
      const bFwd = el('button', 'ps-hd-act ps-fx-nav', '▶'); bFwd.type = 'button'; bFwd.title = '취소한 누적 효과 다시 적용';
      bFwd.addEventListener('click', () => {
        if (!ensureReady()) return;
        const c = getCfg(), st = (c.fxStack || []).slice(), rd = (c.fxRedo || []).slice();
        if (!rd.length) return;
        st.push(rd.pop());
        patchCfg({ fxStack: st, fxRedo: rd }, true);
        toast('누적 효과 앞으로 (누적 ' + st.length + '개)'); renderActivePanel();
      });
      hdBtns.push(bFwd);
    }
    wrap.appendChild(makeToolHeader(hdBtns));

    const tabBar = el('div', 'ps-sub-tabs cols-6');
    [['blur','흐림6'],['distort','왜곡9'],['light','빛4'],['blend','합성4'],['focus','포커스'],['brush','부분칠']].forEach(([id, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.fxCat === id ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => { subState.fxCat = id; if (id !== 'brush') { subState.fxBrushMode = 'none'; notifyCanvasMode(); } renderActivePanel(); }); tabBar.appendChild(b);
    });
    wrap.appendChild(tabBar);

    if (subState.fxCat === 'brush') {
      wrap.appendChild(el('div', 'ps-mini-tip', '모자이크 또는 흐림을 고른 뒤 사진 위를 손가락으로 문질러 가리세요'));
      const r1 = el('div', 'ps-btn-grid cols-4');
      [['mosaic','모자이크'],['blur','흐림 칠'],['erase','지우개']].forEach(([m, lb]) => { const b = el('button', 'ps-chip' + (subState.fxBrushMode === m ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; subState.fxBrushMode = (subState.fxBrushMode === m ? 'none' : m); notifyCanvasMode(); renderActivePanel(); }); r1.appendChild(b); });
      const bClr = el('button', 'ps-chip', '초기화'); bClr.type = 'button'; bClr.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ fx: Object.assign({}, fx, { brushStrokes: [] }) }, true); toast('부분 효과 초기화'); });
      r1.appendChild(bClr); wrap.appendChild(r1);
      wrap.appendChild(makeSliderRow('붓크기', 3, 20, 1, Math.round(subState.fxBrushR * 100), '%', (v) => { subState.fxBrushR = v / 100; notifyCanvasMode(); }));
      wrap.appendChild(makeSliderRow('강도', 15, 100, 5, Number(fx.brushAmt) || 55, '%', (v) => { if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { brushAmt: v }) }, false); }));
      return;
    }

    const eGrps = Array.isArray(PE.EFFECT_GROUPS) ? PE.EFFECT_GROUPS : [], grp = eGrps.find((g) => g.id === subState.fxCat) || eGrps[0];
    const grid = el('div', 'ps-btn-grid cols-5'), items = [{ id: 'none', name: '없음' }].concat((grp && Array.isArray(grp.items)) ? grp.items : []);
    items.forEach((it) => {
      const b = el('button', 'ps-chip slim' + (fx.type === it.id ? ' active' : ''), it.name); b.type = 'button';
      b.addEventListener('click', () => { if (!ensureReady()) return; const nextType = (fx.type === it.id ? 'none' : it.id); patchCfg({ fx: Object.assign({}, fx, { type: nextType, amt: nextType === 'none' ? 0 : Math.max(25, fx.amt || 50) }) }, true); if (nextType === 'pageCurl') toast('3D구부림 뒤쪽 투명 적용 · 투명 저장은 01 포맷 [PNG] 선택'); renderActivePanel(); });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);

    if (fx.type && fx.type !== 'none') {
      const cStyle = cfg.curlStyle || 'curl';
      if (fx.type === 'pageCurl') {
        const subBox = el('div', 'ps-sub-box');
        const sr = el('div', 'ps-btn-grid cols-3');
        [['curl','말림 (3D)'],['fold','접기 (종이)'],['lift','들뜸 (부양)']].forEach(([st, lb]) => { const b = el('button', 'ps-chip' + (cStyle === st ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ curlStyle: st }, true); renderActivePanel(); }); sr.appendChild(b); });
        subBox.appendChild(sr);
        const mr = el('div', 'ps-btn-grid cols-4');
        [['small','작게'],['medium','중간'],['large','크게'],['page','페이지']].forEach(([m, lb]) => { const b = el('button', 'ps-chip slim' + ((cfg.curlMode || 'medium') === m ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ curlMode: m }, true); renderActivePanel(); }); mr.appendChild(b); });
        subBox.appendChild(mr);
        const cr = el('div', 'ps-btn-grid cols-4');
        [['tl','좌상'],['tr','우상'],['bl','좌하'],['br','우하']].forEach(([c, lb]) => { const b = el('button', 'ps-chip slim' + ((cfg.curlCorner || 'br') === c ? ' active' : ''), lb); b.type = 'button'; b.addEventListener('click', () => { if (!ensureReady()) return; patchCfg({ curlCorner: c }, true); renderActivePanel(); }); cr.appendChild(b); });
        subBox.appendChild(cr);
        const amtLbl = cStyle === 'fold' ? '접기크기' : (cStyle === 'lift' ? '들뜸범위' : '말림크기');
        const liftLbl = cStyle === 'fold' ? '눌림여유' : (cStyle === 'lift' ? '들뜸강도' : '띄우기');
        subBox.appendChild(makeSliderRow(amtLbl, 5, 100, 1, Number(fx.amt) || 50, '%', (v) => { if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { amt: v }) }, false); }));
        subBox.appendChild(makeSliderRow('각도기울', -30, 30, 1, Number(cfg.curlAngle) || 0, '°', (v) => { if (ensureReady()) patchCfg({ curlAngle: v }, false); }));
        subBox.appendChild(makeSliderRow(liftLbl, 0, 100, 2, cfg.curlLift != null ? Number(cfg.curlLift) : 38, '%', (v) => { if (ensureReady()) patchCfg({ curlLift: v }, false); }));
        wrap.appendChild(subBox);
      } else {
        wrap.appendChild(makeSliderRow('강도', 0, 100, 1, Number(fx.amt) || 50, '%', (v) => { if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { amt: v }) }, false); }));
      }
      if (['motionBlur', 'prism', 'lightLeak', 'rgbSplit', 'tiltShift', 'doubleExp'].includes(fx.type)) wrap.appendChild(makeSliderRow('각도', -180, 180, 5, Number(fx.angle) || 0, '°', (v) => { if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { angle: v }) }, false); }));
      if (['focusCircle', 'tiltShift', 'bgBlur'].includes(fx.type)) wrap.appendChild(makeSliderRow('보호범위', 15, 75, 1, Math.round((Number(fx.radius) || 0.35) * 100), '%', (v) => { if (ensureReady()) patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { radius: v / 100 }) }, false); }));
      if (fx.type === 'doubleExp') {
        const dRow = el('div', 'ps-btn-grid cols-1'), bPick = el('button', 'ps-chip pri', '+ 겹칠 사진 선택'); bPick.type = 'button';
        bPick.addEventListener('click', () => { if (!ensureReady()) return; pickLocalImageUrl((u) => { if (hooks && hooks.setDoubleExpUrl) hooks.setDoubleExpUrl(u); patchCfg({ fx: Object.assign({}, getCfg().fx || fx, { type: 'doubleExp', doubleExpUrl: u }) }, true); toast('이중 노출 사진 합성 완료'); }); });
        dRow.appendChild(bPick); wrap.appendChild(dRow);
      }
    }
  }

  function applyOneTouchTitle(preset) {
    if (!ensureReady() || !hooks || !hooks.addRichTitle) return;
    const keepCol = (hooks && hooks.getCurrentTextColor && hooks.getCurrentTextColor()) || '#ef4444';
    loadFontLazy(preset.fam).then(() => {
      hooks.addRichTitle({ text: preset.text, fontFamily: preset.fam, color: keepCol, bold: !!preset.bold, bgStyle: preset.bgStyle || 'none', strokeOn: false, shadow: !!preset.shadow, fontSize: preset.size || 22 });
      toast('글꼴 문구 추가됨 · 좌상단 [T]로 자유 편집');
    });
  }

  function buildTextPanel(wrap) {
    const bAutoCol = el('button', 'ps-hd-act', '자동색추천'); bAutoCol.type = 'button';
    bAutoCol.addEventListener('click', () => {
      if (!ensureReady()) return;
      const col = recommendTextColor(hooks.getBaseCanvas ? hooks.getBaseCanvas() : null);
      if (hooks.applyColor) hooks.applyColor(col, true);
      toast(col === '#111827' ? '밝은 사진 감지 → 짙은 글자색 추천' : '어두운 사진 감지 → 밝은 글자색 추천');
    });

    const bAutoNum = el('button', 'ps-hd-act num-act' + (subState.autoNumOpen ? ' active' : ''), '번호넣기'); bAutoNum.type = 'button';
    bAutoNum.addEventListener('click', () => {
      if (!ensureReady()) return;
      subState.autoNumOpen = !subState.autoNumOpen;
      if (subState.autoNumOpen && hooks && hooks.upsertAutoNumPreview) {
        hooks.upsertAutoNumPreview(formatPatternAt(subState.autoNumPattern || '1', 0));
      }
      renderActivePanel();
    });
    wrap.appendChild(makeToolHeader([bAutoCol, bAutoNum]));

    if (subState.autoNumOpen) {
      const nb = el('div', 'ps-autonum-box');
      const r1 = el('div', 'ps-h-row');
      r1.appendChild(el('span', 'ps-mini-lbl', '시작'));
      const nIn = el('input', 'ps-num-text-in'); nIn.type = 'text'; nIn.maxLength = 20; nIn.value = subState.autoNumPattern; nIn.placeholder = '1, 01, a, - 1 -';
      nIn.addEventListener('input', () => {
        subState.autoNumPattern = nIn.value;
        if (hooks && hooks.upsertAutoNumPreview) hooks.upsertAutoNumPreview(formatPatternAt(nIn.value || '1', 0));
      });
      r1.appendChild(nIn);
      const recents = listRecentAutoNums(), recGrid = el('div', 'ps-btn-grid cols-4'); recGrid.style.flex = '1';
      recents.forEach((pat) => {
        const b = el('button', 'ps-chip slim' + (subState.autoNumPattern === pat ? ' active' : ''), pat); b.type = 'button';
        b.addEventListener('click', () => {
          subState.autoNumPattern = pat; nIn.value = pat;
          if (hooks && hooks.upsertAutoNumPreview) hooks.upsertAutoNumPreview(formatPatternAt(pat, 0));
          renderActivePanel();
        });
        recGrid.appendChild(b);
      });
      r1.appendChild(recGrid); nb.appendChild(r1);

      const targetCnt = (hooks && hooks.getAutoNumTargetCount) ? hooks.getAutoNumTargetCount() : 1;
      const r2 = el('div', 'ps-h-row');
      const bApplyAllNum = el('button', 'ps-chip pri', targetCnt > 1 ? `선택 ${targetCnt}장에 연번 자동넣기` : '현재 사진에 번호 확정');
      bApplyAllNum.type = 'button'; bApplyAllNum.style.flex = '1.6';
      bApplyAllNum.addEventListener('click', () => {
        if (!ensureReady() || !hooks || !hooks.applyAutoNumToAll) return;
        const pat = (subState.autoNumPattern || '1').trim() ? subState.autoNumPattern : '1';
        pushRecentAutoNum(pat);
        hooks.applyAutoNumToAll(pat);
        renderActivePanel();
      });
      const bClrNum = el('button', 'ps-chip', '전체 번호삭제'); bClrNum.type = 'button'; bClrNum.style.flex = '1';
      bClrNum.addEventListener('click', () => { if (hooks && hooks.clearAutoNumAll) hooks.clearAutoNumAll(); });
      r2.append(bApplyAllNum, bClrNum); nb.appendChild(r2);
      nb.appendChild(el('div', 'ps-mini-tip', '예) 01→02 · a→b · A→B · - 1 -→- 2 - | 첫 번호 위치·서식을 다음 사진도 그대로 승계합니다.'));
      wrap.appendChild(nb);
    }

    const recBox = el('div', 'ps-sub-box');
    const groups = getTitleGroups(), tTabs = el('div', 'ps-sub-tabs cols-6');
    const tViewport = el('div', 'ps-font-viewport'), tTrack = el('div', 'ps-font-track');
    tViewport.appendChild(tTrack);
    let curFontPage = Math.max(0, Number(subState.titlePage) || 0), fontPageCnt = 1, guardUntil = 0, wheelLock = 0;
    const loadCatFonts = (grp) => {
      if (!grp || !Array.isArray(grp.pages)) return;
      const flat = grp.pages.reduce((a, pg) => a.concat(pg || []), []);
      loadFontPreviewBatch(flat, 'cat_' + grp.id);
    };
    const applyTrackPos = (pxOff, animate) => {
      tTrack.classList.toggle('no-anim', !animate);
      tTrack.style.transform = 'translate3d(calc(' + (-curFontPage * 100) + '% + ' + (pxOff || 0).toFixed(1) + 'px), 0, 0)';
    };
    const renderFontCards = (triggerLoad) => {
      tTabs.querySelectorAll('.ps-sub-tab').forEach((tb) => tb.classList.toggle('active', tb.dataset.tcat === subState.titleCat));
      tTrack.textContent = '';
      const curG = groups.find((g) => g.id === subState.titleCat) || groups[0];
      const pages = (curG && Array.isArray(curG.pages)) ? curG.pages : [];
      fontPageCnt = Math.max(1, pages.length);
      curFontPage = Math.max(0, Math.min(fontPageCnt - 1, curFontPage));
      subState.titlePage = curFontPage;
      if (triggerLoad) loadCatFonts(curG);
      pages.forEach((pgItems) => {
        const pg = el('div', 'ps-btn-grid cols-3 ps-font-pair-grid ps-font-page');
        (pgItems || []).forEach((it) => {
          const b = el('button', 'ps-chip ps-fcard' + (it.lang === 'en' ? ' is-en' : ' is-ko'), it.text);
          b.type = 'button'; b.style.fontFamily = it.fam;
          b.addEventListener('click', (ev) => { if (Date.now() < guardUntil) { ev.preventDefault(); ev.stopPropagation(); return; } applyOneTouchTitle(it); });
          pg.appendChild(b);
        });
        tTrack.appendChild(pg);
      });
      applyTrackPos(0, false);
    };
    const finishSlide = (dx, dt) => {
      const vw = Math.max(120, tViewport.clientWidth || 260), vel = dx / Math.max(16, dt);
      if ((dx < -vw * 0.15 || vel < -0.35) && curFontPage < fontPageCnt - 1) curFontPage++;
      else if ((dx > vw * 0.15 || vel > 0.35) && curFontPage > 0) curFontPage--;
      subState.titlePage = curFontPage;
      if (curFontPage > 0) loadCatFonts(groups.find((g) => g.id === subState.titleCat) || groups[0]);
      applyTrackPos(0, true);
    };
    let ts = null;
    tViewport.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      ts = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), axis: '', dx: 0 };
    }, { passive: true });
    tViewport.addEventListener('touchmove', (e) => {
      if (!ts || !e.touches || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - ts.x, dy = e.touches[0].clientY - ts.y;
      if (!ts.axis) {
        if (Math.hypot(dx, dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.15) { ts.axis = 'y'; return; }
        ts.axis = 'x'; loadCatFonts(groups.find((g) => g.id === subState.titleCat) || groups[0]);
      }
      if (ts.axis !== 'x') return;
      e.preventDefault(); ts.dx = dx;
      const edge = (curFontPage === 0 && dx > 0) || (curFontPage >= fontPageCnt - 1 && dx < 0);
      applyTrackPos(edge ? dx * 0.28 : dx, false);
    }, { passive: false });
    const endTouchSlide = () => {
      if (!ts) return; const s = ts; ts = null;
      if (s.axis === 'x') { guardUntil = Date.now() + 280; finishSlide(s.dx, Date.now() - s.t); }
    };
    tViewport.addEventListener('touchend', endTouchSlide, { passive: true });
    tViewport.addEventListener('touchcancel', endTouchSlide, { passive: true });
    let md = null;
    tViewport.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      md = { pid: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), axis: '', dx: 0 };
    });
    tViewport.addEventListener('pointermove', (e) => {
      if (!md || e.pointerId !== md.pid) return;
      const dx = e.clientX - md.x, dy = e.clientY - md.y;
      if (!md.axis) {
        if (Math.hypot(dx, dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.2) { md = null; return; }
        md.axis = 'x'; tViewport.classList.add('is-dragging');
        try { tViewport.setPointerCapture(e.pointerId); } catch (_) {}
        loadCatFonts(groups.find((g) => g.id === subState.titleCat) || groups[0]);
      }
      e.preventDefault(); md.dx = dx;
      const edge = (curFontPage === 0 && dx > 0) || (curFontPage >= fontPageCnt - 1 && dx < 0);
      applyTrackPos(edge ? dx * 0.28 : dx, false);
    });
    const endMouseSlide = (e) => {
      if (!md || (e && e.pointerId !== undefined && e.pointerId !== md.pid)) return;
      const s = md; md = null; tViewport.classList.remove('is-dragging');
      if (s.axis === 'x') { guardUntil = Date.now() + 280; finishSlide(s.dx, Date.now() - s.t); }
    };
    tViewport.addEventListener('pointerup', endMouseSlide);
    tViewport.addEventListener('pointercancel', endMouseSlide);
    tViewport.addEventListener('lostpointercapture', endMouseSlide);
    tViewport.addEventListener('click', (e) => { if (Date.now() < guardUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
    tViewport.addEventListener('wheel', (e) => {
      if (fontPageCnt < 2) return;
      const mag = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(mag) < 6) return;
      e.preventDefault();
      const now = Date.now(); if (now < wheelLock) return; wheelLock = now + 260;
      const next = Math.max(0, Math.min(fontPageCnt - 1, curFontPage + (mag > 0 ? 1 : -1)));
      if (next !== curFontPage) { curFontPage = next; subState.titlePage = next; loadCatFonts(groups.find((g) => g.id === subState.titleCat) || groups[0]); applyTrackPos(0, true); }
    }, { passive: false });
    groups.forEach((g) => {
      const b = el('button', 'ps-sub-tab' + (subState.titleCat === g.id ? ' active' : ''), g.name);
      b.type = 'button'; b.dataset.tcat = g.id;
      b.addEventListener('click', () => { subState.titleCat = g.id; curFontPage = 0; subState.titlePage = 0; renderFontCards(true); });
      tTabs.appendChild(b);
    });
    recBox.append(tTabs, tViewport); renderFontCards(false); wrap.appendChild(recBox);

    const phrases = listPhrases();
    const mpBox = el('div', 'ps-my-phrases-box'), mpHead = el('div', 'ps-mp-head');
    mpHead.appendChild(el('span', 'ps-mp-title', '🔖 내 저장 문구 (' + phrases.length + '/10)'));
    const bSaveP = el('button', 'ps-mp-add', '+ 문구 저장'); bSaveP.type = 'button';
    bSaveP.addEventListener('click', async () => {
      const wasFull = listPhrases().length >= 10;
      const rich = (hooks && hooks.getRichPhrasePayload) ? hooks.getRichPhrasePayload() : null;
      if (rich && String(rich.text || '').trim()) { savePhrase(rich); toast(wasFull ? '문구+서식 저장 (최대 10개 · 오래된 항목 교체)' : '문구+서식(색·글꼴·크기·배경) 저장 완료'); renderActivePanel(); return; }
      const val = ((await askWebInput('내 문구 저장', '자주 쓰는 문구를 입력하세요', '')) || '').trim();
      if (!val) return; savePhrase(val); toast(wasFull ? '내 문구 저장 (최대 10개 · 오래된 항목 교체)' : '내 문구 저장 완료'); renderActivePanel();
    });
    mpHead.appendChild(bSaveP); mpBox.appendChild(mpHead);
    const mpTags = el('div', 'ps-mp-tags');
    if (!phrases.length) mpTags.appendChild(el('span', 'ps-mp-empty', '서식 포함 문구를 저장해 꺼내 쓰세요.'));
    else phrases.forEach((ph) => {
      const firstLine = String(ph.text || '').replace(/\n+/g, ' ').trim();
      const tag = el('span', 'ps-mp-chip ps-mp-styled');
      const txtCol = ph.color || '#111827', hm = String(txtCol).replace('#', '');
      const isBrightTxt = hm.length === 6 && (parseInt(hm.slice(0,2),16)*0.299 + parseInt(hm.slice(2,4),16)*0.587 + parseInt(hm.slice(4,6),16)*0.114) > 158;
      const hasBox = (ph.bgStyle === 'rectBg' || ph.bgStyle === 'roundBg' || ph.bgStyle === 'pill');
      const chipBg = (hasBox && ph.bgColor && ph.bgColor !== 'transparent') ? ph.bgColor : (isBrightTxt ? '#334155' : '#f5f7fa');
      tag.style.backgroundColor = chipBg;
      tag.style.borderRadius = ph.bgStyle === 'rectBg' ? '4px' : (ph.bgStyle === 'roundBg' ? '7px' : '99px');
      const bUse = el('button', 'ps-mp-use'); bUse.type = 'button'; bUse.title = ph.text;
      bUse.style.color = txtCol;
      if (ph.fontFamily) bUse.style.fontFamily = ph.fontFamily;
      bUse.style.fontWeight = ph.bold ? '700' : '400';
      const ul = ph.underline || (Array.isArray(ph.runs) && ph.runs[0] && ph.runs[0].underline) || 'none';
      if (ph.shadow) bUse.style.textShadow = isBrightTxt ? '0 1px 2px rgba(0,0,0,0.75)' : '0 1px 2px rgba(15,23,42,0.32)';
      else if (ph.bgStyle === 'stroke') bUse.style.textShadow = isBrightTxt ? '0 0 2px rgba(15,23,42,0.85)' : '0 0 2px rgba(255,255,255,0.9)';
      if (Array.isArray(ph.runs) && ph.runs.length) {
        let rem = 10, cut = false;
        for (let ri = 0; ri < ph.runs.length && rem > 0; ri++) {
          const r = ph.runs[ri]; if (!r || !r.text) continue;
          let seg = String(r.text).replace(/\n+/g, ' ');
          if (seg.length > rem) { seg = seg.slice(0, rem); cut = true; }
          rem -= seg.length;
          const sp = document.createElement('span');
          sp.textContent = seg;
          if (r.color) sp.style.color = r.color;
          if (r.fontFamily) sp.style.fontFamily = r.fontFamily;
          sp.style.fontWeight = r.bold ? '700' : '400';
          const rul = r.underline || ul;
          if (rul && rul !== 'none') { sp.style.textDecoration = 'underline ' + rul; sp.style.textUnderlineOffset = '0.16em'; if (r.ulColor) sp.style.textDecorationColor = r.ulColor; }
          bUse.appendChild(sp);
        }
        if (cut) bUse.appendChild(document.createTextNode('..'));
      } else {
        if (ul && ul !== 'none') { bUse.style.textDecoration = 'underline ' + ul; bUse.style.textUnderlineOffset = '0.16em'; }
        bUse.textContent = firstLine.length > 10 ? firstLine.slice(0, 10) + '..' : firstLine;
      }
      bUse.addEventListener('click', () => {
        if (!ensureReady()) return;
        if (hooks && hooks.applyRichPhrase && !ph.legacy) { hooks.applyRichPhrase(ph); return; }
        applyOneTouchTitle({ text: ph.text, fam: ph.fontFamily || "'Noto Sans KR', sans-serif", bold: !!ph.bold, bgStyle: ph.bgStyle || 'stroke', shadow: !!ph.shadow, size: ph.fontSize || 22 });
      });
      const bDel = el('button', 'ps-mp-del', '×'); bDel.type = 'button'; bDel.setAttribute('aria-label', firstLine + ' 삭제');
      bDel.addEventListener('click', (e) => { e.stopPropagation(); deletePhrase(ph.id); toast('저장 문구 삭제됨'); renderActivePanel(); });
      tag.append(bUse, bDel); mpTags.appendChild(tag);
    });
    mpBox.appendChild(mpTags); wrap.appendChild(mpBox);
  }

  function buildStickerPanel(wrap) {
    wrap.appendChild(makeToolHeader());
    const tabBar = el('div', 'ps-sub-tabs cols-5');
    [['shape','도형34'],['emoji','이모지'],['webbook','웹북'],['info','날짜·날씨'],['photo','내사진']].forEach(([k, lb]) => {
      const b = el('button', 'ps-sub-tab' + (subState.stickerCat === k ? ' active' : ''), lb); b.type = 'button';
      b.addEventListener('click', () => { subState.stickerCat = k; if (hooks && hooks.onStickerCatChange) hooks.onStickerCatChange(k); renderActivePanel(); }); tabBar.appendChild(b);
    });
    wrap.appendChild(tabBar);

    if (subState.stickerCat === 'shape') {
      const extRow = el('div', 'ps-btn-grid cols-4');
      EXTRA_SHAPES.forEach((sh) => { const b = el('button', 'ps-chip', '+ ' + sh.name); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady() && hooks.addShape) hooks.addShape(sh.id); }); extRow.appendChild(b); });
      wrap.appendChild(extRow);
      const sel = hooks && hooks.getSelected ? hooks.getSelected() : null;
      if (sel && sel.kind === 'shape' && window.OverlayEditor && window.OverlayEditor.isClosedShape(sel)) {
        if (!sel.fillImgUrl) {
          const bFill = el('button', 'ps-chip pri', '🖼 선택한 도형 안에 사진 채우기'); bFill.type = 'button';
          bFill.addEventListener('click', () => { if (!ensureReady()) return; pickLocalImageUrl((u) => { window.OverlayEditor.setShapePhoto(sel.id, u); pruneUnusedBlobUrls(); toast('도형에 사진 채우기 완료'); renderActivePanel(); }); });
          wrap.appendChild(bFill);
        } else {
          const pBox = el('div', 'ps-shape-photo-bar'), r1 = el('div', 'ps-btn-grid cols-5');
          const panOn = !!(window.OverlayEditor.isShapePhotoPan && window.OverlayEditor.isShapePhotoPan());
          const bPan = el('button', 'ps-chip slim' + (panOn ? ' active' : ''), panOn ? '이동ON' : '사진이동'); bPan.type = 'button';
          bPan.addEventListener('click', () => { if (!ensureReady()) return; const on = window.OverlayEditor.setShapePhotoPan(!panOn); toast(on ? '도형 안을 상하좌우로 끌어 사진 위치 이동' : '도형 이동 모드로 복귀'); renderActivePanel(); });
          const bNoSt = el('button', 'ps-chip slim' + (sel.fillImgNoStroke ? ' active' : ''), sel.fillImgNoStroke ? '선OFF' : '선ON'); bNoSt.type = 'button';
          bNoSt.addEventListener('click', () => { if (!ensureReady()) return; window.OverlayEditor.updateItem(sel.id, { fillImgNoStroke: !sel.fillImgNoStroke }, true); renderActivePanel(); });
          const bRep = el('button', 'ps-chip slim', '교체'); bRep.type = 'button';
          bRep.addEventListener('click', () => { if (!ensureReady()) return; pickLocalImageUrl((u) => { window.OverlayEditor.setShapePhoto(sel.id, u); pruneUnusedBlobUrls(); toast('도형 사진 교체 완료'); renderActivePanel(); }); });
          const bRst = el('button', 'ps-chip slim', '초기화'); bRst.type = 'button';
          bRst.addEventListener('click', () => { if (!ensureReady()) return; window.OverlayEditor.updateItem(sel.id, { fillImgZoom: 1, fillImgOffX: 0, fillImgOffY: 0 }, true); renderActivePanel(); });
          const bRm = el('button', 'ps-chip slim', '제거'); bRm.type = 'button';
          bRm.addEventListener('click', () => { if (!ensureReady()) return; window.OverlayEditor.clearShapePhoto(sel.id); pruneUnusedBlobUrls(); toast('도형 사진 제거됨'); renderActivePanel(); });
          r1.append(bPan, bNoSt, bRep, bRst, bRm); pBox.appendChild(r1);
          const curZ = Math.max(0.2, Math.min(3.0, Number(sel.fillImgZoom) || 1));
          const zToSl = (z) => z <= 1 ? Math.round(((z - 0.2) / 0.8) * 50) : Math.round(50 + ((z - 1) / 2.0) * 50);
          const slToZ = (s) => s <= 50 ? (0.2 + (s / 50) * 0.8) : (1.0 + ((s - 50) / 50) * 2.0);
          const zRow = el('div', 'ps-sl-row'); zRow.appendChild(el('span', 'ps-sl-lbl', '사진크기'));
          const zBox = el('div', 'ps-mid-sl-box'), zIn = el('input', 'ps-sl-in');
          zIn.type = 'range'; zIn.min = '0'; zIn.max = '100'; zIn.step = '1'; zIn.value = String(zToSl(curZ));
          const zVal = el('span', 'ps-sl-val', Math.round(curZ * 100) + '%');
          zIn.addEventListener('input', () => { const nz = Math.round(slToZ(Number(zIn.value)) * 100) / 100; zVal.textContent = Math.round(nz * 100) + '%'; if (ensureReady()) window.OverlayEditor.updateItem(sel.id, { fillImgZoom: nz }, false); });
          zBox.appendChild(zIn); zRow.append(zBox, zVal); pBox.appendChild(zRow);
          wrap.appendChild(pBox);
        }
      }
      return;
    }
    if (subState.stickerCat === 'emoji') {
      EMOJI_GROUPS.forEach((eg) => {
        const row = el('div', 'ps-emoji-row');
        row.appendChild(el('span', 'ps-mini-lbl', eg.label));
        eg.list.forEach((em) => { const b = el('button', 'ps-emoji-btn', em); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady() && hooks.addEmojiSticker) hooks.addEmojiSticker(em); }); row.appendChild(b); });
        wrap.appendChild(row);
      });
      return;
    }
    if (subState.stickerCat === 'webbook') {
      const grid = el('div', 'ps-btn-grid cols-3');
      WEBBOOK_STICKERS.forEach((wb) => { const b = el('button', 'ps-chip', wb.name); b.type = 'button'; b.addEventListener('click', () => { if (ensureReady() && hooks.addShape) hooks.addShape(wb.id); }); grid.appendChild(b); });
      wrap.appendChild(grid); wrap.appendChild(el('div', 'ps-mini-tip', '웹북 장식(천조각·단추·라벨·레이스) 선택 후 좌상단 [T]로 글자 입력 가능')); return;
    }
    if (subState.stickerCat === 'info') {
      const dt = getTodayStrs(), r1 = el('div', 'ps-btn-grid cols-3');
      [{ label: dt.dot, text: dt.dot, fam: "'JetBrains Mono', monospace", bgStyle: 'pill' }, { label: dt.en, text: dt.en, fam: "'Oswald', sans-serif", bgStyle: 'stroke' }, { label: dt.ko, text: dt.ko, fam: "'Jua', sans-serif", bgStyle: 'pill' }].forEach((dObj) => { const b = el('button', 'ps-chip', dObj.label); b.type = 'button'; b.addEventListener('click', () => applyOneTouchTitle({ text: dObj.text, fam: dObj.fam, bold: false, bgStyle: dObj.bgStyle, shadow: false, size: 18 })); r1.appendChild(b); });
      wrap.appendChild(r1);
      const r2 = el('div', 'ps-btn-grid cols-3');
      WEATHER_STICKERS.forEach((wObj) => { const b = el('button', 'ps-chip', wObj.icon + ' ' + wObj.label); b.type = 'button'; b.addEventListener('click', () => applyOneTouchTitle({ text: wObj.icon + ' ' + wObj.label, fam: "'Noto Sans KR', sans-serif", bold: false, bgStyle: 'pill', shadow: false, size: 18 })); r2.appendChild(b); });
      wrap.appendChild(r2); return;
    }
    if (subState.stickerCat === 'photo') {
      const sel = hooks && hooks.getSelected ? hooks.getSelected() : null;
      const curShape = (sel && sel.kind === 'stickerImg' && sel.clipShape) ? sel.clipShape : subState.photoShape;
      const sr = el('div', 'ps-btn-grid cols-5');
      [['circle','원형'],['roundRect','둥근'],['rect','사각'],['heart','하트'],['star','별']].forEach(([sh, lb]) => {
        const b = el('button', 'ps-chip slim' + (curShape === sh ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => { subState.photoShape = sh; if (sel && sel.kind === 'stickerImg' && hooks.updateSelected) hooks.updateSelected({ clipShape: sh }, true); renderActivePanel(); });
        sr.appendChild(b);
      });
      wrap.appendChild(sr);
      const aRow = el('div', 'ps-btn-grid cols-2');
      const bAdd = el('button', 'ps-chip pri', '+ 내 사진 스티커 추가'); bAdd.type = 'button';
      bAdd.addEventListener('click', () => { if (!ensureReady()) return; pickLocalImageUrl((u) => { if (hooks && hooks.addPhotoSticker) hooks.addPhotoSticker(u, subState.photoShape); pruneUnusedBlobUrls(); }); });
      const isNoEdge = !!(sel && sel.kind === 'stickerImg' && sel.fill);
      const bEdge = el('button', 'ps-chip' + (isNoEdge ? ' active' : ''), isNoEdge ? '외곽선 OFF' : '외곽선 ON'); bEdge.type = 'button';
      bEdge.addEventListener('click', () => { if (!ensureReady()) return; if (sel && sel.kind === 'stickerImg' && hooks.updateSelected) { hooks.updateSelected({ fill: !sel.fill }, true); renderActivePanel(); } else toast('내사진 스티커를 먼저 선택하세요'); });
      aRow.append(bAdd, bEdge); wrap.appendChild(aRow);
      wrap.appendChild(el('div', 'ps-mini-tip', '아래 (3)에서 테두리 색상 · 테두리/채움(선OFF) · 굵기 · 투명도를 조절하세요'));
    }
  }

  function buildDrawPanel(wrap) {
    const DE = window.DrawEngine;
    wrap.appendChild(makeToolHeader());
    if (!DE) { wrap.appendChild(el('div', 'ps-empty-tip', '그리기 엔진 로딩 중…')); return; }

    const lyState = (hooks && hooks.getDrawLayerState) ? hooks.getDrawLayerState() : { layers: [], activeId: '', maxLayers: 2, cut: null };
    const lyCount = lyState.layers.length, maxLy = lyState.maxLayers || 2;

    const slideTabs = el('div', 'ps-slide-tabs' + (subState.drawTab === 'layer' ? ' is-right' : ''));
    slideTabs.appendChild(el('span', 'ps-slide-thumb'));
    [['draw', '그리기'], ['layer', '레이어' + (lyCount > 0 ? (' (' + lyCount + '/' + maxLy + ')') : '')]].forEach(([tk, lb]) => {
      const tb = el('button', 'ps-slide-btn' + (subState.drawTab === tk ? ' active' : ''), lb);
      tb.type = 'button';
      tb.addEventListener('click', () => { subState.drawTab = tk; renderActivePanel(); });
      slideTabs.appendChild(tb);
    });
    wrap.appendChild(slideTabs);

    const box = el('div', 'ps-draw-box');

    if (subState.drawTab === 'layer') {
      const lyList = el('div', 'ps-layer-list');
      if (!lyState.layers.length) {
        lyList.appendChild(el('div', 'ps-empty-tip', '추가된 레이어가 없습니다. 배경창 측면 [+] 탭을 누르거나 바로 그리면 레이어 1이 생성됩니다.'));
      } else {
        const ordered = lyState.layers.slice().reverse();
        ordered.forEach((ly) => {
          const isAct = ly.id === lyState.activeId;
          const card = el('div', 'ps-layer-card' + (isAct ? ' active' : '') + (!ly.visible ? ' muted' : ''));
          const row1 = el('div', 'ps-layer-row1');
          const bSel = el('button', 'ps-layer-sel'); bSel.type = 'button';
          const dispName = ly.id === 'L2' ? '레이어 2' : '레이어 1';
          bSel.append(el('span', 'ps-layer-badge', dispName), el('span', 'ps-layer-meta', (isAct ? '선택됨 · ' : '') + '획 ' + (ly.count || 0)));
          bSel.addEventListener('click', () => {
            if (!ensureReady() || !hooks.setActiveDrawLayer) return;
            hooks.setActiveDrawLayer(ly.id); renderActivePanel();
          });
          const acts = el('div', 'ps-layer-acts');
          const bVis = el('button', 'ps-layer-abtn' + (ly.visible ? ' on' : ''), ly.visible ? '보기' : '안보기');
          bVis.type = 'button';
          bVis.addEventListener('click', (e) => {
            e.stopPropagation(); if (!ensureReady() || !hooks.toggleDrawLayerVisible) return;
            hooks.toggleDrawLayerVisible(ly.id); renderActivePanel();
          });
          const bDel = el('button', 'ps-layer-abtn del', '삭제');
          bDel.type = 'button'; bDel.title = dispName + ' 삭제';
          bDel.addEventListener('click', (e) => {
            e.stopPropagation(); if (!ensureReady() || !hooks.deleteDrawLayer) return;
            if (hooks.deleteDrawLayer(ly.id)) { toast(dispName + ' 삭제 완료'); renderActivePanel(); }
          });
          acts.append(bVis, bDel);
          row1.append(bSel, acts);
          card.appendChild(row1);
          card.appendChild(makeSliderRow('투명도', 0, 100, 5, ly.opacity != null ? ly.opacity : 100, '%', (v) => {
            if (ensureReady() && hooks.setDrawLayerOpacity) hooks.setDrawLayerOpacity(ly.id, v, false);
          }));
          lyList.appendChild(card);
        });
      }
      box.appendChild(lyList);
      wrap.appendChild(box);
      wrap.appendChild(el('div', 'ps-mini-tip', '배경창 측면 +, L1, L2 탭으로 추가·전환 · 05 저장 시 원본과 레이어가 모두 종합됩니다'));
      return;
    }

    const topBar = el('div', 'ps-draw-top ps-draw-top-clean');
    const mkTopBtn = (ico, lbl, title, act, fn) => {
      const b = el('button', 'ps-dt-btn' + (act ? ' active' : '')); b.type = 'button'; b.title = title;
      b.append(el('span', 'ps-dt-em', ico));
      if (lbl) b.append(el('span', 'ps-dt-lb', lbl));
      b.addEventListener('click', fn);
      return b;
    };

    const curZ = (hooks && hooks.getDrawZoom) ? hooks.getDrawZoom() : 1;
    const handMap = { right: '오른손', left: '왼손', direct: '직접' };
    const handIcoMap = { right: '👉', left: '👈', direct: '👆' };
    const handKey = subState.drawHand || 'right';

    const isPenOn = !!subState.pencilMode;
    const bPencil = el('button', 'ps-dt-btn ps-dt-pencil' + (isPenOn ? ' active' : ''));
    bPencil.type = 'button'; bPencil.title = '정전식·액티브 펜슬 모드 (0px 정밀 타점 · 터치판 숨김)';
    const penWrap = el('span', 'ps-vpen-wrap'); penWrap.appendChild(makeVerticalPencilSvg());
    bPencil.appendChild(penWrap);
    bPencil.addEventListener('click', () => {
      if (!ensureReady()) return;
      subState.pencilMode = !subState.pencilMode;
      if (!subState.pencilMode) subState.zoomLock = false;
      notifyCanvasMode();
      if (hooks && hooks.onPencilModeChange) hooks.onPencilModeChange(subState.pencilMode);
      toast(subState.pencilMode ? '펜슬 모드 ON (0px 정밀 타점 · 손떨림 보정)' : '손가락 터치 모드 복귀 (터치판·이동판)');
      renderActivePanel();
    });
    const bHand = mkTopBtn(handIcoMap[handKey] || '👉', handMap[handKey] || '오른손', '터치판 위치 전환 (오른손·왼손·직접)', !isPenOn, () => {
      if (!ensureReady()) return;
      if (subState.pencilMode) {
        subState.pencilMode = false; subState.zoomLock = false;
        notifyCanvasMode();
        if (hooks && hooks.onPencilModeChange) hooks.onPencilModeChange(false);
        toast('👆 손가락 터치 모드 복귀 (' + handMap[subState.drawHand] + ')');
        renderActivePanel(); return;
      }
      const seq = ['right', 'left', 'direct'];
      subState.drawHand = seq[(seq.indexOf(handKey) + 1) % seq.length];
      notifyCanvasMode();
      toast('터치판: ' + handMap[subState.drawHand] + ' 모드 (45° 이동판 지원)');
      renderActivePanel();
    });
    if (isPenOn) bHand.classList.add('is-muted');
    topBar.append(
      mkTopBtn('↩️', '', '되돌리기', false, () => { if (ensureReady() && hooks.undo) { hooks.undo(); renderActivePanel(); } }),
      mkTopBtn('↪️', '', '다시실행', false, () => { if (ensureReady() && hooks.redo) { hooks.redo(); renderActivePanel(); } }),
      mkTopBtn('🔍', (Math.abs(curZ - Math.round(curZ)) < 0.05 ? Math.round(curZ) : curZ.toFixed(1)) + 'x', '확대 순환 (1x→2x→4x→7x→1x)', curZ > 1.05, () => {
        if (!ensureReady() || !hooks.setDrawZoom) return;
        const next = curZ < 1.5 ? 2.0 : (curZ < 3.0 ? 4.0 : (curZ < 5.5 ? 7.0 : 1.0));
        hooks.setDrawZoom(next);
        toast(next === 1 ? '화면 배율 100% 복원' : ('확대 ' + next + 'x'));
        renderActivePanel();
      }),
      bPencil,
      bHand,
      mkTopBtn('🗑️', '비움', '현재 선택된 레이어만 비우기', false, () => {
        if (ensureReady() && hooks.clearDrawOnly) { hooks.clearDrawOnly(); renderActivePanel(); }
      })
    );
    box.appendChild(topBar);
    if (isPenOn) {
      const pBar = el('div', 'ps-pencil-optbar');
      pBar.appendChild(el('span', 'ps-mini-lbl', '떨림보정'));
      const stGrp = el('div', 'ps-btn-grid cols-3'); stGrp.style.flex = '1';
      [[0, 'OFF'], [1, '약'], [2, '강']].forEach(([lv, lb]) => {
        const b = el('button', 'ps-chip slim' + (Number(subState.stabilizer) === lv ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => { subState.stabilizer = lv; notifyCanvasMode(); renderActivePanel(); });
        stGrp.appendChild(b);
      });
      const bLock = el('button', 'ps-chip slim ps-zlock-btn' + (subState.zoomLock ? ' active' : ''), subState.zoomLock ? '🔒줌잠금' : '🔓줌허용');
      bLock.type = 'button'; bLock.title = '손바닥 닿음 방지를 위해 그리는 중 두 손가락 확대 잠금';
      bLock.addEventListener('click', () => {
        subState.zoomLock = !subState.zoomLock; notifyCanvasMode();
        toast(subState.zoomLock ? '🔒 줌잠금 ON (손바닥 닿음 완벽 차단)' : '🔓 줌잠금 OFF (두 손가락 확대·이동 허용)');
        renderActivePanel();
      });
      pBar.append(stGrp, bLock);
      box.appendChild(pBar);
    }

    const strip = el('div', 'ps-draw-strip');
    DE.TOOLS.forEach((t) => {
      if (t.sepBefore) strip.appendChild(el('span', 'ps-draw-sep'));
      const b = el('button', 'ps-draw-tool' + (subState.drawTool === t.id ? ' active' : ''));
      b.type = 'button'; b.title = t.name;
      if (t.id === 'cut') {
        const cutIco = el('span', 'ps-dt-em ps-dt-svg-wrap'); cutIco.appendChild(makeDashedRectSvg());
        b.append(cutIco, el('span', 'ps-dt-nm', t.name));
      } else {
        const vMeta = (t.id === 'spray' && DE.getVariantMeta) ? DE.getVariantMeta('spray', getCurDrawVariant('spray')) : null;
        const showEmoji = (vMeta && vMeta.emoji) ? vMeta.emoji : t.emoji;
        const emSpan = el('span', 'ps-dt-em' + (t.flipX ? ' ps-em-flip-x' : ''), showEmoji);
        b.append(emSpan, el('span', 'ps-dt-nm', t.name));
      }
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        subState.drawTool = t.id;
        if (t.defSize && !subState.drawSizeTouched) subState.drawSize = t.defSize;
        notifyCanvasMode(); renderActivePanel();
      });
      strip.appendChild(b);
    });
    strip.appendChild(el('span', 'ps-draw-sep'));
    const bShapeLink = el('button', 'ps-draw-tool link-tool'); bShapeLink.type = 'button'; bShapeLink.title = '도형 도구로 바로 연결';
    const shIco = el('span', 'ps-dt-em ps-dt-svg-wrap'); shIco.appendChild(makeOverlapShapesSvg());
    bShapeLink.append(shIco, el('span', 'ps-dt-nm', '도형'));
    bShapeLink.addEventListener('click', () => { subState.stickerCat = 'shape'; setTool('sticker'); if (hooks.onStickerCatChange) hooks.onStickerCatChange('shape'); });
    strip.appendChild(bShapeLink);
    [
      ['🔤', '텍스트', () => setTool('text')],
      ['😀', '스티커', () => { subState.stickerCat = 'emoji'; setTool('sticker'); if (hooks.onStickerCatChange) hooks.onStickerCatChange('emoji'); }]
    ].forEach(([em, nm, fn]) => {
      const b = el('button', 'ps-draw-tool link-tool'); b.type = 'button'; b.title = nm + ' 도구로 바로 연결';
      b.append(el('span', 'ps-dt-em', em), el('span', 'ps-dt-nm', nm));
      b.addEventListener('click', fn);
      strip.appendChild(b);
    });
    bindMouseDragScroll(strip);
    box.appendChild(strip);

    if (subState.drawTool === 'cut') {
      const cutBox = el('div', 'ps-cut-box');
      const curV = getCurDrawVariant('cut'), cutInfo = lyState.cut || { phase: 'edit', shape: 'rect', mode: subState.cutMode };
      const shapeRow = el('div', 'ps-btn-grid cols-3');
      [[0, '⬚ 사각점선'], [1, '⬠ 다각형'], [2, '✂️ 자유가위']].forEach(([vid, lb]) => {
        const b = el('button', 'ps-chip slim' + (curV === vid ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => {
          if (!ensureReady()) return;
          subState.drawVariants.cut = vid;
          notifyCanvasMode(); renderActivePanel();
        });
        shapeRow.appendChild(b);
      });
      cutBox.appendChild(shapeRow);
      const modeRow = el('div', 'ps-btn-grid cols-2');
      [['keep', '배경유지 이동'], ['white', '잘라이동 (흰바탕)']].forEach(([mk, lb]) => {
        const b = el('button', 'ps-chip slim' + (subState.cutMode === mk ? ' active' : ''), lb); b.type = 'button';
        b.addEventListener('click', () => {
          if (!ensureReady()) return;
          subState.cutMode = mk;
          if (hooks && hooks.setCutMode) hooks.setCutMode(mk);
          renderActivePanel();
        });
        modeRow.appendChild(b);
      });
      cutBox.appendChild(modeRow);
      const actRow = el('div', 'ps-btn-grid cols-2');
      const bOk = el('button', 'ps-chip pri', cutInfo.copies > 0 ? ('✓ 확정 (' + (cutInfo.copies + 1) + '조각)') : '✓ 오리기 확정'); bOk.type = 'button'; bOk.disabled = cutInfo.phase === 'freeDraw';
      bOk.addEventListener('click', () => {
        if (!ensureReady() || !hooks.commitCutout) return;
        if (hooks.commitCutout()) { toast('오리기 이동 확정 완료'); renderActivePanel(); }
      });
      const bNo = el('button', 'ps-chip', '↺ 영역 다시잡기'); bNo.type = 'button';
      bNo.addEventListener('click', () => {
        if (!ensureReady() || !hooks.cancelCutout) return;
        hooks.cancelCutout(); renderActivePanel();
      });
      actRow.append(bOk, bNo); cutBox.appendChild(actRow);
      box.appendChild(cutBox);
      wrap.appendChild(box);
      const tipTxt = curV === 2 ? '가위(✂️)로 폐회로를 그려 점선으로 바꾼 뒤 안쪽을 눌러 이동하세요' : (curV === 1 ? '꼭지점을 끌어 모양 변경 · 변 중간(+)으로 꼭지점 추가 · 안쪽을 눌러 이동' : '모서리로 크기 조절 · 점선 안쪽을 눌러 이동 · 우하단 점으로 조각 확대');
      wrap.appendChild(el('div', 'ps-mini-tip', tipTxt));
      return;
    }

    const colBar = el('div', 'ps-draw-colbar');
    const bPickCol = el('button', 'ps-draw-cpbtn'); bPickCol.type = 'button'; bPickCol.title = '색도표 열기';
    bPickCol.style.borderColor = subState.drawColor;
    bPickCol.append(el('span', 'ps-dt-em', '🎨'));
    bPickCol.addEventListener('click', () => {
      if (!ensureReady()) return;
      openColorPicker(subState.drawColor, (hx) => { subState.drawColor = hx; notifyCanvasMode(); renderActivePanel(); });
    });
    colBar.appendChild(bPickCol);

    const swWrap = el('div', 'ps-draw-sws');
    DE.QUICK_COLORS.forEach((hx) => {
      const s = el('button', 'ps-draw-sw' + (subState.drawColor.toLowerCase() === hx ? ' active' : ''));
      s.type = 'button'; s.style.backgroundColor = hx; s.setAttribute('aria-label', hx);
      s.addEventListener('click', () => { if (!ensureReady()) return; subState.drawColor = hx; notifyCanvasMode(); renderActivePanel(); });
      swWrap.appendChild(s);
    });
    colBar.appendChild(swWrap);

    const variants = DE.getVariants ? DE.getVariants(subState.drawTool) : [];
    const curVar = getCurDrawVariant(), curVarMeta = DE.getVariantMeta ? DE.getVariantMeta(subState.drawTool, curVar) : null;
    const dotWrap = el('div', 'ps-draw-dots');
    variants.forEach((vr) => {
      const b = el('button', 'ps-draw-dotbtn' + (curVar === vr.id ? ' active' : '') + (vr.emoji ? ' is-em' : ''));
      b.type = 'button'; b.title = vr.name;
      if (vr.emoji) {
        b.appendChild(el('span', 'ps-draw-vem', vr.emoji));
      } else {
        const d = el('span', 'ps-draw-dot'); d.style.width = vr.dot + 'px'; d.style.height = vr.dot + 'px';
        b.appendChild(d);
      }
      b.addEventListener('click', () => {
        if (!ensureReady()) return;
        if (!subState.drawVariants) subState.drawVariants = {};
        subState.drawVariants[subState.drawTool] = vr.id;
        notifyCanvasMode();
        toast((DE.getToolMeta(subState.drawTool).name || '') + ' · ' + vr.name);
        renderActivePanel();
      });
      dotWrap.appendChild(b);
    });
    colBar.appendChild(dotWrap);
    box.appendChild(colBar);

    const slBox = el('div', 'ps-draw-sls');
    const vBadgeRow = el('div', 'ps-draw-vrow');
    if (lyState.activeId) vBadgeRow.appendChild(el('span', 'ps-draw-vchip', lyState.activeId + ' 작업중'));
    vBadgeRow.appendChild(el('span', 'ps-draw-vname', '형태: ' + (curVarMeta ? ((curVarMeta.emoji ? curVarMeta.emoji + ' ' : '') + curVarMeta.name) : '기본')));
    slBox.appendChild(vBadgeRow);
    slBox.appendChild(makeSliderRow('굵기', 1, 100, 1, subState.drawSize, 'px', (v) => { subState.drawSize = v; subState.drawSizeTouched = true; notifyCanvasMode(); }));
    slBox.appendChild(makeSliderRow('투명도', 15, 100, 5, subState.drawOpacity, '%', (v) => { subState.drawOpacity = v; notifyCanvasMode(); }));
    box.appendChild(slBox);

    wrap.appendChild(box);
    wrap.appendChild(el('div', 'ps-mini-tip', isPenOn ? '✏️ 펜슬 정밀 모드 (0px 타점) · 두 손가락 확대/빠른 축소 복귀 · 손바닥 닿음 시 [🔒줌잠금]' : '펜 머리쪽 [이동] 판으로 위치 이동 · [터치판]으로 실행 · 두 손가락 확대/빠른 축소 복귀'));
  }

  function renderActivePanel() {
    if (!panelEl) return;
    const prevDrawEl = panelEl.querySelector('.ps-draw-strip');
    const prevThumbEl = panelEl.querySelector('.ps-thumb-strip');
    const keepDrawSL = prevDrawEl ? prevDrawEl.scrollLeft : 0;
    const keepThumbSL = prevThumbEl ? prevThumbEl.scrollLeft : 0;
    panelEl.textContent = '';
    if (activeTool === 'filter') buildFilterPanel(panelEl);
    else if (activeTool === 'adjust') buildAdjustPanel(panelEl);
    else if (activeTool === 'crop') buildCropPanel(panelEl);
    else if (activeTool === 'border') buildBorderPanel(panelEl);
    else if (activeTool === 'effect') buildEffectPanel(panelEl);
    else if (activeTool === 'text') buildTextPanel(panelEl);
    else if (activeTool === 'draw') buildDrawPanel(panelEl);
    else if (activeTool === 'sticker') buildStickerPanel(panelEl);
    const nextDrawEl = panelEl.querySelector('.ps-draw-strip');
    if (nextDrawEl && keepDrawSL > 0) { nextDrawEl.scrollLeft = keepDrawSL; requestAnimationFrame(() => { if (nextDrawEl.isConnected) nextDrawEl.scrollLeft = keepDrawSL; }); }
    const nextThumbEl = panelEl.querySelector('.ps-thumb-strip');
    if (nextThumbEl && keepThumbSL > 0) { nextThumbEl.scrollLeft = keepThumbSL; requestAnimationFrame(() => { if (nextThumbEl.isConnected) nextThumbEl.scrollLeft = keepThumbSL; }); }
  }

  function init(opts) {
    hooks = opts || {};
    hostEl = opts.hostEl || document.getElementById('proStudioHost');
    gridEl = opts.gridEl || document.getElementById('proToolGrid');
    panelEl = opts.panelEl || document.getElementById('proToolPanel');
    refreshMyWorkSlots();
    renderToolGrid(); renderActivePanel();
  }

  return {
    FONT_GROUPS, ALL_FONTS, TOOL_MENUS, EMOJI_GROUPS, WEBBOOK_STICKERS, WEATHER_STICKERS, EXTRA_SHAPES, ADJ_GROUPS,
    loadFontLazy, loadFontPreviewBatch, preloadFontGroup, ensureFontsReady, findFontInfo, sanitizeFontFamily: (fam) => findFontInfo(fam).fam,
    parseAutoNumPattern, formatPatternAt, getTitleGroups, recommendTextColor,
    listPhrases, savePhrase, deletePhrase, openColorPicker, extractPhotoPalette, pickLocalImageUrl, pruneUnusedBlobUrls,
    init, setTool, getTool: () => activeTool, getCanvasMode,
    setDrawColor: (hx) => { if (!hx) return; subState.drawColor = hx; if (subState.drawTool === 'eyedropper') subState.drawTool = 'pen'; notifyCanvasMode(); if (activeTool === 'draw') renderActivePanel(); }, setPencilMode: (on, silent) => { const nx = !!on; if (subState.pencilMode === nx) return; subState.pencilMode = nx; if (!nx) subState.zoomLock = false; notifyCanvasMode(); if (hooks && hooks.onPencilModeChange) hooks.onPencilModeChange(nx); if (!silent) toast(nx ? '✏️ 펜슬 감지 · 정밀 펜슬 모드 자동 ON' : '👆 손가락 터치 모드'); if (activeTool === 'draw') renderActivePanel(); }, getPencilMode: () => !!subState.pencilMode, getStickerCat: () => subState.stickerCat, setStickerCat: (c) => { subState.stickerCat = c; renderActivePanel(); },
    refresh: renderActivePanel, invalidateThumbs: () => { thumbCacheKey = ''; thumbMap = {}; thumbSeq++; }, onBaseCanvasReady
  };
})();