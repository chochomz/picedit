(function () {
  const STORE_SKIN = 'picbox_skin', STORE_SEASON = 'picbox_season', SVG_NS = 'http://www.w3.org/2000/svg';

  const THEMES = [
    /* === 탭1: 스튜디오 (10선 · 감성 폰트 매칭) === */
    { cat:'studio', id:'darkroom', num:1,  dark:true,  name:'클래식 암실',   sub:'필름 스트립 · 명조', meta:'#131211', gf:'',                              dots:['#181716','#33302e','#b83728'], shapes:[['rect',{x:2.5,y:5.5,width:19,height:13,rx:2}],['rect',{x:5,y:9.2,width:5.8,height:5.6,rx:0.6}],['rect',{x:13.2,y:9.2,width:5.8,height:5.6,rx:0.6}],['path',{d:'M5 7.3h.8M8.3 7.3h.8M11.6 7.3h.8M14.9 7.3h.8M18.2 7.3h.8M5 16.7h.8M8.3 16.7h.8M11.6 16.7h.8M14.9 16.7h.8M18.2 16.7h.8'}]] },
    { cat:'studio', id:'minimal',  num:2,  dark:false, name:'모던 미니멀',   sub:'조리개 · 플렉스',   meta:'#ecece9', gf:'IBM+Plex+Sans+KR:wght@400;700',  dots:['#f4f4f2','#d4d4d0','#222222'], shapes:[['rect',{x:4,y:4,width:16,height:16,rx:3}],['circle',{cx:12,cy:12,r:4}],['circle',{cx:12,cy:12,r:1,fill:'currentColor',stroke:'none'}],['circle',{cx:16.8,cy:7.2,r:1,fill:'currentColor',stroke:'none'}]] },
    { cat:'studio', id:'vintage',  num:3,  dark:false, name:'빈티지 필름',   sub:'옛날 카메라 · 바탕', meta:'#e0d1b4', gf:'',                              dots:['#ede3cf','#d3c3a4','#7d5228'], shapes:[['rect',{x:3,y:7.5,width:18,height:11.5,rx:2}],['path',{d:'M8.5 7.5V5.2h4v2.3M15.2 7.5V6h2.2v1.5'}],['circle',{cx:11.5,cy:13.2,r:3.6}],['circle',{cx:11.5,cy:13.2,r:1.5}],['circle',{cx:17.5,cy:10.5,r:0.9,fill:'currentColor',stroke:'none'}]] },
    { cat:'studio', id:'family',   num:4,  dark:false, name:'웜 패밀리',     sub:'따뜻한 집 · 주아체', meta:'#f9dec2', gf:'Nunito:wght@700',               dots:['#fdf1e4','#f9dec2','#d47635'], shapes:[['path',{d:'M3 11.5L12 4l9 7.5'}],['path',{d:'M5.5 9.8V19.5h13V9.8'}],['path',{d:'M12 17.5s-4-2.4-4-5c0-1.3 1-2.2 2.1-2.2.8 0 1.5.4 1.9 1.1.4-.7 1.1-1.1 1.9-1.1 1.1 0 2.1.9 2.1 2.2 0 2.6-4 5-4 5z'}]] },
    { cat:'studio', id:'pastel',   num:5,  dark:false, name:'파스텔 소프트', sub:'구름 반짝 · 돋움',  meta:'#ffffff', gf:'Gowun+Dodum&family=Quicksand:wght@700', dots:['#e0eeff','#dcfce7','#ede9fe'], shapes:[['path',{d:'M7.5 18.5h9.5a3.5 3.5 0 0 0 .6-6.9A4.8 4.8 0 0 0 8.5 10.8 3.2 3.2 0 0 0 7.5 18.5z'}],['path',{d:'M5.2 6.2v3M3.7 7.7h3M18.2 4.5v3.6M16.4 6.3h3.6'}]] },
    { cat:'studio', id:'season',   num:6,  dark:false, name:'네이처 · 계절', sub:'나뭇잎 · 고운돋움', meta:'#d4e6ca', gf:'Gowun+Dodum',                   dots:['#4c8c2b','#2a857d','#bd5e2a'], shapes:[['path',{d:'M6 18C6 11 11 6 19 5c-1 8-6 13-13 13z'}],['path',{d:'M4.5 19.5L15 9'}]] },
    { cat:'studio', id:'cinema',   num:7,  dark:true,  name:'시네마틱',      sub:'슬레이트 · 함렛',   meta:'#0e181e', gf:'Hahmlet:wght@400;700',          dots:['#122027','#2f7d86','#d67834'], shapes:[['rect',{x:4,y:6,width:16,height:13,rx:1.6}],['path',{d:'M4 10h16M7.5 6l2 4M12 6l2 4M16.5 6l1.5 3M7.5 13.5h9M7.5 16h5.5'}]] },
    { cat:'studio', id:'booth',    num:8,  dark:false, name:'포토부스',      sub:'사진 스트립 · 해바라기', meta:'#fce2ec', gf:'Sunflower:wght@500;700&family=Fredoka:wght@700', dots:['#fdf7e3','#dc5c8a','#60baf0'], shapes:[['rect',{x:7.5,y:2.5,width:9,height:19,rx:1.5}],['rect',{x:9.5,y:4.5,width:5,height:4,rx:0.5}],['rect',{x:9.5,y:10,width:5,height:4,rx:0.5}],['rect',{x:9.5,y:15.5,width:5,height:4,rx:0.5}]] },
    { cat:'studio', id:'gallery',  num:9,  dark:false, name:'갤러리',        sub:'전시 액자 · 본명조', meta:'#f0f0ed', gf:'Cinzel:wght@700',               dots:['#f5f5f3','#ffffff','#1c1c1c'], shapes:[['rect',{x:3.5,y:4,width:17,height:12.5,rx:1.2}],['rect',{x:6,y:6.3,width:12,height:8,rx:0.4}],['circle',{cx:8.8,cy:8.7,r:0.9}],['path',{d:'M6.4 13.8l3.1-3.2 2.3 2.1 2-2.2 3.8 3.3'}],['path',{d:'M9.5 19.5h5'}]] },
    { cat:'studio', id:'darkpro',  num:10, dark:true,  name:'다크 프로',     sub:'프로 보정 · 플렉스', meta:'#0a0c10', gf:'IBM+Plex+Sans+KR:wght@400;700',  dots:['#0e1117','#2ec4a6','#6c5ce7'], shapes:[['path',{d:'M4 7h4M12 7h8M4 12h10M18 12h2M4 17h6M14 17h6'}],['circle',{cx:10,cy:7,r:2}],['circle',{cx:16,cy:12,r:2}],['circle',{cx:12,cy:17,r:2}]] },

    /* === 탭2: 화실 (10선 · 그림·회화·공방 질감) === */
    { cat:'atelier', id:'t_neumorph',   num:1,  dark:false, name:'석고 양각',     sub:'부드러운 석고 부조', meta:'#e4e8ef', gf:'Gowun+Dodum&family=Plus+Jakarta+Sans:wght@700', dots:['#e4e8ef','#b8c0d0','#5a72e8'], shapes:[['rect',{x:4,y:4,width:16,height:16,rx:4}],['circle',{cx:12,cy:12,r:3.6}]] },
    { cat:'atelier', id:'t_glass',      num:2,  dark:true,  name:'스테인드 글라스', sub:'빛이 스미는 유리화', meta:'#4a3aff', gf:'Diphylleia',                    dots:['#4a3aff','#ff9ad5','#5ee7ff'], shapes:[['rect',{x:4,y:5,width:16,height:14,rx:3.5}],['path',{d:'M12 5v14M4 12h16M7 8.5l5 3.5-5 3.5'}]] },
    { cat:'atelier', id:'t_ceramic',    num:3,  dark:false, name:'도자기 유약',   sub:'매끈한 백자 유약',  meta:'#eceff4', gf:'Lora:wght@700',                 dots:['#ffffff','#dfe2e8','#3a63d8'], shapes:[['circle',{cx:12,cy:12,r:8}],['path',{d:'M8.5 8.5a5 5 0 0 1 6.5-.5'}]] },
    { cat:'atelier', id:'t_kraft',      num:4,  dark:false, name:'크래프트 화지', sub:'스케치북 · 손글씨', meta:'#c8a169', gf:'Caveat:wght@700',               dots:['#c8a169','#f5e6c6','#8a5a1f'], shapes:[['rect',{x:4.5,y:4,width:15,height:16,rx:1.5}],['path',{d:'M7.5 4v16M11 9.5l5.5 0M11 13.5l4 0'}]] },
    { cat:'atelier', id:'t_stitch',     num:5,  dark:true,  name:'가죽 화첩',     sub:'새들 브라운 장정',  meta:'#3b2418', gf:'Nanum+Myeongjo:wght@400;700&family=Lora:wght@700', dots:['#3b2418','#8a5a3a','#e8c9a0'], shapes:[['rect',{x:4,y:5,width:16,height:14,rx:2.5}],['path',{d:'M7 8h2M11 8h2M15 8h2M7 16h2M11 16h2M15 16h2'}]] },
    { cat:'atelier', id:'t_camleather', num:6,  dark:true,  name:'클래식 화실',   sub:'가죽 바디 · 송명',  meta:'#2a2422', gf:'Song+Myung',                    dots:['#2a2422','#d5d8dc','#c0392b'], shapes:[['path',{d:'M4 18.5l4-1 9.5-9.5-3-3L5 14.5l-1 4z'}],['path',{d:'M13.5 6l3 3M14 19h6'}]] },
    { cat:'atelier', id:'t_champagne',  num:7,  dark:true,  name:'금박 캔버스',   sub:'18K 골드 액자화',   meta:'#1f1a14', gf:'Cinzel:wght@700',               dots:['#1f1a14','#f6e7b8','#a8812f'], shapes:[['polygon',{points:'12 3 20 9 12 21 4 9'}],['path',{d:'M4 9h16M12 3v18'}]] },
    { cat:'atelier', id:'t_copper',     num:8,  dark:true,  name:'청동 조각',     sub:'로즈코퍼 · 녹청',   meta:'#291b17', gf:'Hahmlet:wght@400;700&family=Cinzel:wght@700', dots:['#b76542','#f0b18a','#3f9b8c'], shapes:[['circle',{cx:12,cy:12,r:7.5}],['circle',{cx:12,cy:12,r:3.2}],['path',{d:'M12 4.5v2M12 17.5v2M4.5 12h2M17.5 12h2'}]] },
    { cat:'atelier', id:'t_concrete',   num:9,  dark:false, name:'목탄 석판',     sub:'차분한 석판화 톤',  meta:'#9a9d9f', gf:'',                              dots:['#9a9d9f','#b5b8ba','#202223'], shapes:[['rect',{x:4,y:4,width:16,height:16,rx:1}],['path',{d:'M7 16l4-5 3 3 3-4'}]] },
    { cat:'atelier', id:'t_brushed',    num:10, dark:false, name:'수채 파스텔',   sub:'은은한 수채화 번짐', meta:'#f4edf7', gf:'Nanum+Brush+Script',            dots:['#f5e4ef','#dbeafe','#9b6cc2'], shapes:[['path',{d:'M12 3.5c-4.8 0-8.5 3.6-8.5 8.2 0 4.3 3.4 7.8 7.7 7.8 1.5 0 2.5-.9 2.5-2.1 0-.6-.2-1.1-.6-1.5-.4-.4-.6-.9-.6-1.4 0-1.1.9-2 2-2h2.3c2.1 0 3.7-1.6 3.7-3.7 0-3-3.8-5.3-8.5-5.3z'}],['circle',{cx:8,cy:10.5,r:1,fill:'currentColor',stroke:'none'}],['circle',{cx:11.5,cy:7.8,r:1,fill:'currentColor',stroke:'none'}],['circle',{cx:15.5,cy:9.5,r:1,fill:'currentColor',stroke:'none'}]] },

    /* === 탭3: 풍경 (10선 · 자연·하늘·바다·숲·야경) === */
    { cat:'scenery', id:'t_titanium',   num:1,  dark:false, name:'새벽 안개',     sub:'고운 쿨블루 미스트', meta:'#dce8f3', gf:'Gowun+Dodum',                   dots:['#e7eff7','#c5d8eb','#4f779e'], shapes:[['path',{d:'M5 12h14M3.5 16h12M7.5 19.5h11'}],['path',{d:'M7 9a5 5 0 0 1 10 0'}]] },
    { cat:'scenery', id:'t_gunmetal',   num:2,  dark:true,  name:'깊은 밤하늘',   sub:'별빛 다크 인디고',  meta:'#101628', gf:'Hahmlet:wght@400;700&family=Cinzel:wght@700', dots:['#101628','#233052','#9db8f2'], shapes:[['path',{d:'M16.5 14.5A6.5 6.5 0 0 1 9.5 7.5a6.5 6.5 0 1 0 7 7z'}],['circle',{cx:17.5,cy:6.5,r:0.9,fill:'currentColor',stroke:'none'}],['circle',{cx:19.5,cy:10,r:0.7,fill:'currentColor',stroke:'none'}]] },
    { cat:'scenery', id:'t_vumeter',    num:3,  dark:true,  name:'노을 지평선',   sub:'따뜻한 앰버 석양',  meta:'#22140d', gf:'Song+Myung',                    dots:['#26160e','#e88b4b','#ffd494'], shapes:[['path',{d:'M3.5 17h17M7.5 17a4.5 4.5 0 0 1 9 0M12 6.5v2.2M6.2 9.5l1.6 1.5M17.8 9.5l-1.6 1.5'}]] },
    { cat:'scenery', id:'t_stainless',  num:4,  dark:false, name:'푸른 동해',     sub:'청량한 오션 블루',  meta:'#d4ecf7', gf:'Gowun+Dodum&family=Plus+Jakarta+Sans:wght@700', dots:['#e5f4fb','#9ed6ee','#1479a8'], shapes:[['path',{d:'M3 13.5c2.2-2 4.4-2 6.6 0s4.4 2 6.6 0 2.8-1.5 4.8 0'}],['path',{d:'M3 18c2.2-2 4.4-2 6.6 0s4.4 2 6.6 0 2.8-1.5 4.8 0'}],['circle',{cx:16.5,cy:7.5,r:2.4}]] },
    { cat:'scenery', id:'t_pcb',        num:5,  dark:true,  name:'소나무 숲',     sub:'깊은 에메랄드 숲길', meta:'#0d291e', gf:'Diphylleia&family=Lora:wght@700', dots:['#0d291e','#1d523c','#7cd4a6'], shapes:[['polygon',{points:'12 3.5 6.5 11.5 17.5 11.5'}],['polygon',{points:'12 8.5 5 17.5 19 17.5'}],['path',{d:'M12 17.5v3.5'}]] },
    { cat:'scenery', id:'t_carbon',     num:6,  dark:true,  name:'제주 현무암',   sub:'현무암 · 감귤 포인트', meta:'#1b1d20', gf:'Gothic+A1:wght@400;700',        dots:['#1b1d20','#3a3f46','#f28c38'], shapes:[['path',{d:'M3.5 18l5.5-9.5 4 6.5 3-4.5L20.5 18z'}],['circle',{cx:17,cy:7,r:2}]] },
    { cat:'scenery', id:'t_segled',     num:7,  dark:true,  name:'가을 단풍길',   sub:'깊은 단풍 레드브라운', meta:'#241311', gf:'Lora:wght@700',                 dots:['#241311','#8c2d23','#f28a63'], shapes:[['path',{d:'M12 3.5l2.2 4.2 4.5-1.2-1.8 4.3 3.6 2.7-4.5 1.1.5 3.6-4.5-2-4.5 2 .5-3.6-4.5-1.1 3.6-2.7-1.8-4.3 4.5 1.2z'}],['path',{d:'M12 16.5v4.5'}]] },
    { cat:'scenery', id:'t_diamond',    num:8,  dark:false, name:'겨울 설원',     sub:'맑은 눈꽃 아이스',  meta:'#e3edf7', gf:'IBM+Plex+Sans+KR:wght@400;700',  dots:['#f0f5fb','#c8dcf0','#3b6ea5'], shapes:[['path',{d:'M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8L4.6 16.2'}],['circle',{cx:12,cy:12,r:2.2}]] },
    { cat:'scenery', id:'t_scope',      num:9,  dark:true,  name:'달빛 호수',     sub:'잔잔한 청록 야경',  meta:'#092124', gf:'',                              dots:['#092124','#17474d','#6be3d4'], shapes:[['path',{d:'M3.5 16h17M6 19.2h12'}],['path',{d:'M14.5 12.5A4.8 4.8 0 0 1 9.5 7.5a4.8 4.8 0 1 0 5 5z'}]] },
    { cat:'scenery', id:'t_nixie',      num:10, dark:true,  name:'모닥불 캠프',   sub:'따뜻한 캠핑 불빛',  meta:'#1c120b', gf:'Sunflower:wght@500;700',        dots:['#1c120b','#4a2812','#ff9947'], shapes:[['path',{d:'M12 4.5c2.6 2.8 4.5 5.4 4.5 8.1a4.5 4.5 0 1 1-9 0c0-2.7 1.9-5.3 4.5-8.1z'}],['path',{d:'M6 19.5l12-2.5M6 17l12 2.5'}]] }
  ];

  const ALLOWED_SKINS = new Set(THEMES.map((t) => t.id));
  const ALLOWED_SEASONS = new Set(['auto', 'spring', 'summer', 'autumn', 'winter']);
  const SEASON_META = { spring: '#d4e6ca', summer: '#cde5e2', autumn: '#ead4c0', winter: '#d5e2f0' };
  const SEASON_NAMES = { auto: '자동', spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };

  function readCookie(name) {
    try {
      const parts = (document.cookie || '').split(';'), pre = name + '=';
      for (let i = 0; i < parts.length; i++) {
        const s = parts[i].trim();
        if (s.startsWith(pre)) return decodeURIComponent(s.slice(pre.length));
      }
    } catch (_) {}
    return '';
  }
  function writeCookie(name, val) {
    try {
      const sec = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = name + '=' + encodeURIComponent(val) + '; path=/; max-age=31536000; SameSite=Lax' + sec;
    } catch (_) {}
  }
  function readPref(k, fb) {
    const ck = readCookie(k); if (ck) return ck;
    try { const ls = window.localStorage && window.localStorage.getItem(k); if (ls) return ls; } catch (_) {}
    return fb;
  }
  function writePref(k, v) {
    writeCookie(k, v);
    try { if (window.localStorage) window.localStorage.setItem(k, v); } catch (_) {}
  }

  const detectSeason = () => { const m = new Date().getMonth() + 1; return (m >= 3 && m <= 5) ? 'spring' : ((m >= 6 && m <= 8) ? 'summer' : ((m >= 9 && m <= 11) ? 'autumn' : 'winter')); };
  function buildSvg(shapes) {
    const svg = document.createElementNS(SVG_NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.95'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
    for (let i = 0; i < shapes.length; i++) {
      const [tag, attrs] = shapes[i], el = document.createElementNS(SVG_NS, tag);
      Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
      svg.appendChild(el);
    }
    return svg;
  }

  let curSkin = readPref(STORE_SKIN, 'season'); if (!ALLOWED_SKINS.has(curSkin)) curSkin = 'season';
  let curSeason = readPref(STORE_SEASON, 'auto'); if (!ALLOWED_SEASONS.has(curSeason)) curSeason = 'auto';
  const getThemeObj = (id) => THEMES.find((t) => t.id === id) || THEMES[5];
  let activeCat = getThemeObj(curSkin).cat || 'studio';

  function syncHelpIframeTheme() {
    const hf = document.getElementById('helpFrame');
    if (hf && hf.contentWindow) {
      try { hf.contentWindow.postMessage({ type: 'PICBOX_SYNC_THEME' }, location.origin); } catch (_) {}
    }
  }

  function loadThemeFont(th) {
    if (!th || !th.gf) return;
    const href = 'https://fonts.googleapis.com/css2?family=' + th.gf + '&display=swap';
    let link = document.getElementById('pb_skin_gf');
    if (link && link.getAttribute('href') === href) return;
    if (!link) { link = document.createElement('link'); link.id = 'pb_skin_gf'; link.rel = 'stylesheet'; document.head.appendChild(link); }
    link.setAttribute('href', href);
  }
  function applySkinToDom(silent) {
    const body = document.body; if (!body) return;
    const th = getThemeObj(curSkin);
    loadThemeFont(th);
    body.dataset.skin = th.id;
    body.dataset.skinDark = th.dark ? '1' : '0';
    let rs = '';
    if (th.id === 'season') { rs = curSeason === 'auto' ? detectSeason() : curSeason; body.dataset.season = rs; }
    else body.removeAttribute('data-season');
    const mEl = document.getElementById('metaThemeColor');
    if (mEl) mEl.setAttribute('content', th.id === 'season' ? (SEASON_META[rs] || th.meta) : th.meta);
    const bIco = document.getElementById('skinBtnIcon');
    if (bIco) { bIco.textContent = ''; bIco.classList.toggle('tex-sw', th.cat !== 'studio'); bIco.dataset.sw = th.id; bIco.appendChild(buildSvg(th.shapes)); }
    const sRow = document.getElementById('skinSeasonRow');
    if (sRow) {
      sRow.classList.toggle('hidden', th.id !== 'season' || activeCat !== 'studio');
      sRow.querySelectorAll('.skin-sea-btn').forEach((b) => b.classList.toggle('active', b.dataset.season === curSeason));
    }
    const tabs = document.getElementById('skinCatTabs');
    if (tabs) {
      tabs.querySelectorAll('.skin-cat-btn').forEach((b) => {
        const on = b.dataset.cat === activeCat;
        b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const grid = document.getElementById('skinGrid');
    if (grid) grid.querySelectorAll('.skin-opt-btn').forEach((b) => b.classList.toggle('active', b.dataset.skin === th.id));
    syncHelpIframeTheme();
    if (!silent && window.AppGate && typeof window.AppGate.toast === 'function') {
      const catTag = th.cat === 'studio' ? '스튜디오' : (th.cat === 'atelier' ? '화실' : '풍경');
      window.AppGate.toast(catTag + ' 테마: ' + th.name + (th.id === 'season' ? ' (' + (SEASON_NAMES[rs] || '') + ')' : ''));
    }
  }

  function renderSkinGrid() {
    const grid = document.getElementById('skinGrid'); if (!grid) return;
    grid.textContent = '';
    const filtered = THEMES.filter((t) => t.cat === activeCat);
    filtered.forEach((th) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skin-opt-btn' + (th.id === curSkin ? ' active' : '');
      btn.dataset.skin = th.id;
      const ico = document.createElement('span');
      ico.className = 'skin-opt-ico' + (th.cat !== 'studio' ? ' tex-sw' : '');
      if (th.cat !== 'studio') ico.dataset.sw = th.id;
      ico.appendChild(buildSvg(th.shapes));
      const info = document.createElement('span'); info.className = 'skin-opt-info';
      const nm = document.createElement('span'); nm.className = 'skin-opt-name'; nm.textContent = th.num + '. ' + th.name;
      const sub = document.createElement('span'); sub.className = 'skin-opt-sub'; sub.textContent = th.sub;
      const dots = document.createElement('span'); dots.className = 'skin-opt-dots';
      th.dots.forEach((hex) => { const d = document.createElement('i'); d.className = 'skin-dot'; d.style.backgroundColor = hex; dots.appendChild(d); });
      info.append(nm, sub, dots); btn.append(ico, info); grid.appendChild(btn);
    });
  }

  function openSkinModal() {
    if (window.AppGate && typeof window.AppGate.isUnlocked === 'function' && !window.AppGate.isUnlocked()) return;
    const m = document.getElementById('skinModal'); if (!m) return;
    activeCat = getThemeObj(curSkin).cat || 'studio';
    renderSkinGrid(); applySkinToDom(true);
    m.classList.remove('hidden'); m.setAttribute('aria-hidden', 'false');
  }
  function closeSkinModal() {
    const m = document.getElementById('skinModal'); if (!m) return;
    m.classList.add('hidden'); m.setAttribute('aria-hidden', 'true');
  }
  function setSkin(id) {
    if (!ALLOWED_SKINS.has(id)) return;
    curSkin = id; activeCat = getThemeObj(id).cat || 'studio';
    writePref(STORE_SKIN, curSkin); applySkinToDom(false);
  }
  function setSeason(sea) {
    if (!ALLOWED_SEASONS.has(sea)) return;
    curSeason = sea; writePref(STORE_SEASON, curSeason); applySkinToDom(false);
  }

  if (document.body) applySkinToDom(true);
  document.addEventListener('DOMContentLoaded', () => {
    renderSkinGrid(); applySkinToDom(true);
    const b = document.getElementById('btnSkin'); if (b) b.addEventListener('click', openSkinModal);
    const c = document.getElementById('btnCloseSkinModal'); if (c) c.addEventListener('click', closeSkinModal);
    const m = document.getElementById('skinModal'); if (m) m.addEventListener('click', (e) => { if (e.target === m) closeSkinModal(); });
    const tabs = document.getElementById('skinCatTabs');
    if (tabs) {
      tabs.addEventListener('click', (e) => {
        const tb = e.target.closest('.skin-cat-btn');
        if (tb && tb.dataset.cat) { activeCat = tb.dataset.cat; renderSkinGrid(); applySkinToDom(true); }
      });
    }
    const g = document.getElementById('skinGrid');
    if (g) g.addEventListener('click', (e) => { const x = e.target.closest('.skin-opt-btn'); if (x && x.dataset.skin) setSkin(x.dataset.skin); });
    const sr = document.getElementById('skinSeasonRow');
    if (sr) sr.addEventListener('click', (e) => { const x = e.target.closest('.skin-sea-btn'); if (x && x.dataset.season) setSeason(x.dataset.season); });
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSkinModal(); });
  window.addEventListener('app:logout', closeSkinModal);
  Object.defineProperty(window, 'AppSkin', { value: Object.freeze({ getSkin: () => curSkin, setSkin, setSeason, open: openSkinModal, close: closeSkinModal }), writable: false, configurable: false });
})();