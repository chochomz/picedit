(function () {
  const STORE_SKIN = 'picbox_skin', STORE_SEASON = 'picbox_season', SVG_NS = 'http://www.w3.org/2000/svg';

  const THEMES = [
    /* === 탭1: 사진관 테마 (10선) === */
    { cat:'studio', id:'darkroom', num:1,  dark:true,  name:'클래식 암실',   sub:'필름 스트립',   meta:'#131211', dots:['#181716','#33302e','#b83728'], shapes:[['rect',{x:2.5,y:5.5,width:19,height:13,rx:2}],['rect',{x:5,y:9.2,width:5.8,height:5.6,rx:0.6}],['rect',{x:13.2,y:9.2,width:5.8,height:5.6,rx:0.6}],['path',{d:'M5 7.3h.8M8.3 7.3h.8M11.6 7.3h.8M14.9 7.3h.8M18.2 7.3h.8M5 16.7h.8M8.3 16.7h.8M11.6 16.7h.8M14.9 16.7h.8M18.2 16.7h.8'}]] },
    { cat:'studio', id:'minimal',  num:2,  dark:false, name:'모던 미니멀',   sub:'조리개 프레임', meta:'#ecece9', dots:['#f4f4f2','#d4d4d0','#222222'], shapes:[['rect',{x:4,y:4,width:16,height:16,rx:3}],['circle',{cx:12,cy:12,r:4}],['circle',{cx:12,cy:12,r:1,fill:'currentColor',stroke:'none'}],['circle',{cx:16.8,cy:7.2,r:1,fill:'currentColor',stroke:'none'}]] },
    { cat:'studio', id:'vintage',  num:3,  dark:false, name:'빈티지 필름',   sub:'옛날 카메라',   meta:'#e0d1b4', dots:['#ede3cf','#d3c3a4','#7d5228'], shapes:[['rect',{x:3,y:7.5,width:18,height:11.5,rx:2}],['path',{d:'M8.5 7.5V5.2h4v2.3M15.2 7.5V6h2.2v1.5'}],['circle',{cx:11.5,cy:13.2,r:3.6}],['circle',{cx:11.5,cy:13.2,r:1.5}],['circle',{cx:17.5,cy:10.5,r:0.9,fill:'currentColor',stroke:'none'}]] },
    { cat:'studio', id:'family',   num:4,  dark:false, name:'웜 패밀리',     sub:'하트 있는 집',  meta:'#f9dec2', dots:['#fdf1e4','#f9dec2','#d47635'], shapes:[['path',{d:'M3 11.5L12 4l9 7.5'}],['path',{d:'M5.5 9.8V19.5h13V9.8'}],['path',{d:'M12 17.5s-4-2.4-4-5c0-1.3 1-2.2 2.1-2.2.8 0 1.5.4 1.9 1.1.4-.7 1.1-1.1 1.9-1.1 1.1 0 2.1.9 2.1 2.2 0 2.6-4 5-4 5z'}]] },
    { cat:'studio', id:'pastel',   num:5,  dark:false, name:'파스텔 소프트', sub:'구름과 반짝임', meta:'#ffffff', dots:['#e0eeff','#dcfce7','#ede9fe'], shapes:[['path',{d:'M7.5 18.5h9.5a3.5 3.5 0 0 0 .6-6.9A4.8 4.8 0 0 0 8.5 10.8 3.2 3.2 0 0 0 7.5 18.5z'}],['path',{d:'M5.2 6.2v3M3.7 7.7h3M18.2 4.5v3.6M16.4 6.3h3.6'}]] },
    { cat:'studio', id:'season',   num:6,  dark:false, name:'네이처 · 계절', sub:'나뭇잎',       meta:'#d4e6ca', dots:['#4c8c2b','#2a857d','#bd5e2a'], shapes:[['path',{d:'M6 18C6 11 11 6 19 5c-1 8-6 13-13 13z'}],['path',{d:'M4.5 19.5L15 9'}]] },
    { cat:'studio', id:'cinema',   num:7,  dark:true,  name:'시네마틱',      sub:'슬레이트 판',   meta:'#0e181e', dots:['#122027','#2f7d86','#d67834'], shapes:[['rect',{x:4,y:6,width:16,height:13,rx:1.6}],['path',{d:'M4 10h16M7.5 6l2 4M12 6l2 4M16.5 6l1.5 3M7.5 13.5h9M7.5 16h5.5'}]] },
    { cat:'studio', id:'booth',    num:8,  dark:false, name:'포토부스',      sub:'사진 스트립',   meta:'#fce2ec', dots:['#fdf7e3','#dc5c8a','#60baf0'], shapes:[['rect',{x:7.5,y:2.5,width:9,height:19,rx:1.5}],['rect',{x:9.5,y:4.5,width:5,height:4,rx:0.5}],['rect',{x:9.5,y:10,width:5,height:4,rx:0.5}],['rect',{x:9.5,y:15.5,width:5,height:4,rx:0.5}]] },
    { cat:'studio', id:'gallery',  num:9,  dark:false, name:'갤러리',        sub:'액자',         meta:'#f0f0ed', dots:['#f5f5f3','#ffffff','#1c1c1c'], shapes:[['rect',{x:3.5,y:4,width:17,height:12.5,rx:1.2}],['rect',{x:6,y:6.3,width:12,height:8,rx:0.4}],['circle',{cx:8.8,cy:8.7,r:0.9}],['path',{d:'M6.4 13.8l3.1-3.2 2.3 2.1 2-2.2 3.8 3.3'}],['path',{d:'M9.5 19.5h5'}]] },
    { cat:'studio', id:'darkpro',  num:10, dark:true,  name:'다크 프로',     sub:'조절 슬라이더', meta:'#0a0c10', dots:['#0e1117','#2ec4a6','#6c5ce7'], shapes:[['path',{d:'M4 7h4M12 7h8M4 12h10M18 12h2M4 17h6M14 17h6'}],['circle',{cx:10,cy:7,r:2}],['circle',{cx:16,cy:12,r:2}],['circle',{cx:12,cy:17,r:2}]] },

    /* === 탭2: 입체·질감 ① (10선) === */
    { cat:'tex1', id:'t_neumorph',   num:1,  dark:false, name:'네오모피즘',    sub:'부드러운 양각 입체', meta:'#e4e8ef', dots:['#e4e8ef','#b8c0d0','#5a72e8'], shapes:[['rect',{x:4,y:4,width:16,height:16,rx:4}],['circle',{cx:12,cy:12,r:3.6}]] },
    { cat:'tex1', id:'t_glass',      num:2,  dark:true,  name:'글라스모피즘',  sub:'오로라 반투명 유리', meta:'#4a3aff', dots:['#4a3aff','#ff9ad5','#5ee7ff'], shapes:[['rect',{x:4,y:5,width:16,height:14,rx:3.5}],['path',{d:'M7 9l4-2M7 13l7-3.5'}]] },
    { cat:'tex1', id:'t_brushed',    num:3,  dark:true,  name:'브러시드 메탈', sub:'알루미늄 결 광택',   meta:'#23262a', dots:['#2b2e33','#c9cdd2','#ff5a36'], shapes:[['rect',{x:3.5,y:5,width:17,height:14,rx:2}],['path',{d:'M6 9h12M6 12h12M6 15h9'}]] },
    { cat:'tex1', id:'t_camleather', num:4,  dark:true,  name:'카메라 가죽',   sub:'가죽 바디·크롬',    meta:'#2a2422', dots:['#2a2422','#d5d8dc','#c0392b'], shapes:[['rect',{x:3,y:7,width:18,height:12,rx:2}],['circle',{cx:12,cy:13,r:3.5}],['circle',{cx:17.5,cy:9.8,r:1.1,fill:'currentColor',stroke:'none'}]] },
    { cat:'tex1', id:'t_kraft',      num:5,  dark:false, name:'크래프트 박스', sub:'골판지·종이 라벨',  meta:'#c8a169', dots:['#c8a169','#f5e6c6','#8a5a1f'], shapes:[['rect',{x:3.5,y:4.5,width:17,height:15,rx:1.5}],['path',{d:'M3.5 9.5h17M9 4.5v5M15 4.5v5'}]] },
    { cat:'tex1', id:'t_carbon',     num:6,  dark:true,  name:'카본 파이버',   sub:'트윌 스포츠 카본',  meta:'#161616', dots:['#161616','#3a3a3a','#e10600'], shapes:[['rect',{x:4,y:4,width:16,height:16,rx:2}],['path',{d:'M4 12l8-8M8 20L20 8M4 18l14-14'}]] },
    { cat:'tex1', id:'t_champagne',  num:7,  dark:true,  name:'샴페인 골드',   sub:'18K 메탈릭 골드',   meta:'#1f1a14', dots:['#1f1a14','#f6e7b8','#a8812f'], shapes:[['polygon',{points:'12 3 20 9 12 21 4 9'}],['path',{d:'M4 9h16M12 3v18'}]] },
    { cat:'tex1', id:'t_stitch',     num:8,  dark:true,  name:'가죽 스티치',   sub:'새들 브라운 박음질', meta:'#3b2418', dots:['#3b2418','#8a5a3a','#e8c9a0'], shapes:[['rect',{x:4,y:5,width:16,height:14,rx:2.5}],['path',{d:'M7 8h2M11 8h2M15 8h2M7 16h2M11 16h2M15 16h2'}]] },
    { cat:'tex1', id:'t_ceramic',    num:9,  dark:false, name:'세라믹 화이트', sub:'매끈한 도자기 유약', meta:'#eceff4', dots:['#ffffff','#dfe2e8','#3a63d8'], shapes:[['circle',{cx:12,cy:12,r:8}],['path',{d:'M8.5 8.5a5 5 0 0 1 6.5-.5'}]] },
    { cat:'tex1', id:'t_concrete',   num:10, dark:false, name:'콘크리트',      sub:'노출 시멘트 음각',  meta:'#9a9d9f', dots:['#9a9d9f','#b5b8ba','#202223'], shapes:[['rect',{x:4,y:4,width:16,height:16,rx:1}],['path',{d:'M8 9h8M8 15h8M12 9v6'}]] },

    /* === 탭3: 입체·질감 ② (10선) === */
    { cat:'tex2', id:'t_titanium',   num:11, dark:true,  name:'티타늄 새틴',   sub:'쿨블루 새틴 메탈',  meta:'#1c252f', dots:['#252d36','#aebdca','#65798a'], shapes:[['polygon',{points:'12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5'}],['circle',{cx:12,cy:12,r:3}]] },
    { cat:'tex2', id:'t_gunmetal',   num:12, dark:true,  name:'건메탈 블랙',   sub:'무광 PVD 챔퍼 엣지', meta:'#121519', dots:['#16191d','#343a40','#8fa3b3'], shapes:[['rect',{x:4,y:5,width:16,height:14,rx:2}],['path',{d:'M7 8l10 8M17 8L7 16'}]] },
    { cat:'tex2', id:'t_copper',     num:13, dark:true,  name:'구리·청동',     sub:'로즈코퍼·녹청',     meta:'#291b17', dots:['#b76542','#f0b18a','#3f9b8c'], shapes:[['circle',{cx:12,cy:12,r:7.5}],['circle',{cx:12,cy:12,r:3.2}],['path',{d:'M12 4.5v2M12 17.5v2M4.5 12h2M17.5 12h2'}]] },
    { cat:'tex2', id:'t_stainless',  num:14, dark:true,  name:'헤어라인 스틸', sub:'SUS304 단방향 연마', meta:'#1e242a', dots:['#242a30','#edf0f2','#89949d'], shapes:[['rect',{x:3.5,y:5.5,width:17,height:13,rx:1.5}],['path',{d:'M5.5 9h13M5.5 12h13M5.5 15h13'}]] },
    { cat:'tex2', id:'t_diamond',    num:15, dark:true,  name:'다이아몬드 판', sub:'산업용 체커 강판',  meta:'#2a3036', dots:['#353b40','#727b82','#d0d6dc'], shapes:[['polygon',{points:'12 4 17 9 12 14 7 9'}],['polygon',{points:'12 10 17 15 12 20 7 15'}]] },
    { cat:'tex2', id:'t_pcb',        num:16, dark:true,  name:'PCB 기판',      sub:'에메랄드·침금 회로', meta:'#073b2c', dots:['#073b2c','#155b42','#f1d78b'], shapes:[['circle',{cx:7,cy:7,r:2}],['circle',{cx:17,cy:17,r:2}],['path',{d:'M9 7h4l2 2v6M7 9v6l2 2h6'}]] },
    { cat:'tex2', id:'t_segled',     num:17, dark:true,  name:'7세그먼트 LED', sub:'레드 디지털 발광',  meta:'#090b0d', dots:['#090b0d','#240b0b','#ff3b30'], shapes:[['path',{d:'M8 5h8M8 12h8M8 19h8M7 6v5M17 6v5M7 13v5M17 13v5'}]] },
    { cat:'tex2', id:'t_scope',      num:18, dark:true,  name:'오실로스코프',  sub:'CRT 인광 그린 파형', meta:'#071b13', dots:['#071b13','#103b28','#55ff96'], shapes:[['rect',{x:3.5,y:5,width:17,height:14,rx:1.5}],['path',{d:'M5 13h3l2-5 3 8 2-4h4'}]] },
    { cat:'tex2', id:'t_vumeter',    num:19, dark:true,  name:'앰버 VU 미터',  sub:'아날로그 오디오 계기',meta:'#1a120a', dots:['#21170d','#e8a64e','#ffe2a7'], shapes:[['path',{d:'M4.5 16.5a8 8 0 0 1 15 0'}],['path',{d:'M12 16.5L16.5 9.5'}],['circle',{cx:12,cy:16.5,r:1.5,fill:'currentColor',stroke:'none'}]] },
    { cat:'tex2', id:'t_nixie',      num:20, dark:true,  name:'닉시관',        sub:'유리관 웜오렌지 발광',meta:'#0c1116', dots:['#11171c','#263039','#ff9a50'], shapes:[['rect',{x:7,y:3.5,width:10,height:16,rx:5}],['path',{d:'M9.5 19.5h5M10 9.5c0-1.5 4-1.5 4 0 0 2-4 2.5-4 4.5h4'}]] }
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
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.85');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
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

  function applySkinToDom(silent) {
    const body = document.body; if (!body) return;
    const th = getThemeObj(curSkin);
    body.dataset.skin = th.id;
    body.dataset.skinDark = th.dark ? '1' : '0';
    let rs = '';
    if (th.id === 'season') { rs = curSeason === 'auto' ? detectSeason() : curSeason; body.dataset.season = rs; }
    else body.removeAttribute('data-season');
    const mEl = document.getElementById('metaThemeColor');
    if (mEl) mEl.setAttribute('content', th.id === 'season' ? (SEASON_META[rs] || th.meta) : th.meta);
    const bIco = document.getElementById('skinBtnIcon');
    if (bIco) {
      bIco.textContent = '';
      bIco.classList.toggle('tex-sw', th.cat !== 'studio');
      if (th.cat !== 'studio') { bIco.dataset.sw = th.id; bIco.removeAttribute('data-studio-sw'); }
      else { bIco.removeAttribute('data-sw'); bIco.dataset.studioSw = th.id; }
      bIco.appendChild(buildSvg(th.shapes));
    }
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
      const catTag = th.cat === 'studio' ? '사진관' : (th.cat === 'tex1' ? '입체·질감 ①' : '입체·질감 ②');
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
