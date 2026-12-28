/* =========================================================================
 * PicBox v2.0.0 · ProFilters Engine (js/pro-filters.js)
 * 순수 HTML5 Canvas + JS (외부 라이브러리 0KB · iOS Safari 메모리 안전 설계)
 * 1. 고급 필터 21종 (기본7 · 감성7 · 컬러그레이딩5 · 듀오톤/트리톤 · 내장 LUT)
 *    + 필터 2개 겹치기 + 손가락 부분필터 브러시 + 내 필터 저장 + 실시간 썸네일
 * 2. 정밀 보정 19항목 (기본9 · 선명도세부3 · 색상별4 · 질감3) + 자동보정
 * ========================================================================= */
window.ProFilters = (function () {
  const STORE_CUSTOM_KEY = 'picbox_custom_filters_v2';
  const MAX_CUSTOM_FILTERS = 20;

  const FILTER_GROUPS = Object.freeze([
    {
      id: 'basic', label: '기본 (7)',
      items: [
        { id: 'bw',       name: '흑백',     desc: '은염 흑백 · 4방향 분할' },
        { id: 'sepia',    name: '세피아',   desc: '고전 따뜻한 갈색 톤' },
        { id: 'vintage',  name: '빈티지',   desc: '바랜 필름 레트로' },
        { id: 'warm',     name: '따뜻한 톤', desc: '황금빛 온기 보정' },
        { id: 'cool',     name: '차가운 톤', desc: '맑고 청량한 블루' },
        { id: 'film',     name: '필름',     desc: '코닥 감성 S-커브' },
        { id: 'negative', name: '네거티브', desc: '필름 반전 효과' }
      ]
    },
    {
      id: 'mood', label: '감성 (7)',
      items: [
        { id: 'analog',       name: '아날로그',   desc: '그레인 + RGB 색번짐' },
        { id: 'polaroidTone', name: '폴라로이드', desc: '즉석필름 시안·옐로우' },
        { id: 'camcorder90',  name: '90s 캠코더', desc: 'VHS 색번짐·주사선' },
        { id: 'dreamy',       name: '몽환',       desc: '소프트 글로우 블룸' },
        { id: 'fog',          name: '안개',       desc: '부드러운 대기 헤이즈' },
        { id: 'sunset',       name: '석양빛',     desc: '매직아워 노을 광선' },
        { id: 'dawn',         name: '새벽빛',     desc: '청아한 여명 블루로즈' }
      ]
    },
    {
      id: 'grade', label: '그레이딩 (5)',
      items: [
        { id: 'cinematic',    name: '틸&오렌지',  desc: '시네마틱 블록버스터' },
        { id: 'fadeMatte',    name: '페이드매트', desc: '부드러운 암부 리프트' },
        { id: 'vintageGreen', name: '빈티지그린', desc: '후지 에메랄드 필름' },
        { id: 'pinkPastel',   name: '핑크파스텔', desc: '화사한 로즈 파스텔' },
        { id: 'monotoneBlue', name: '모노톤블루', desc: '깊은 청색 단색 톤' }
      ]
    },
    {
      id: 'duo', label: '듀오·트리톤',
      items: [
        { id: 'duotone', name: '듀오톤 (2색)', desc: '암부·명부 2색 선택' },
        { id: 'tritone', name: '트리톤 (3색)', desc: '암부·중간·명부 3색' }
      ]
    }
  ]);

  const DUO_PRESETS = Object.freeze([
    { name: '선셋블루', colors: ['#1e293b', '#f97316', '#fef3c7'] },
    { name: '민트베리', colors: ['#134e4a', '#ec4899', '#fdf2f8'] },
    { name: '로열골드', colors: ['#1e1b4b', '#eab308', '#fefce8'] },
    { name: '에메랄드', colors: ['#064e3b', '#22d3ee', '#ecfeff'] },
    { name: '와인로즈', colors: ['#3b0764', '#f43f5e', '#fff1f2'] },
    { name: '에스프레소', colors: ['#291810', '#d97706', '#fffbeb'] }
  ]);

  /* v1.9.0 하위 호환 별칭 매핑 */
  const LEGACY_MAP = { pastel: 'pinkPastel', matte: 'fadeMatte', glow: 'dreamy' };
  const normalizeFilterId = (id) => (!id || id === 'none' ? 'none' : (LEGACY_MAP[id] || id));

  const FILTER_NAME_MAP = (function () {
    const m = { none: '원본' };
    FILTER_GROUPS.forEach((g) => g.items.forEach((it) => { m[it.id] = it.name; }));
    return m;
  })();

  function defaultAdj() {
    return {
      brightness: 0, contrast: 0, saturation: 0, sharpness: 0,
      temp: 0, tint: 0, exposure: 0, highlights: 0, shadows: 0,
      detail: 0, structure: 0, clarity: 0,
      red: 0, yellow: 0, green: 0, blue: 0,
      softFocus: 0
    };
  }

  function defaultConfig() {
    return {
      tone: 'none', toneAmt: 75, bwDir: 'all',
      filter2: 'none', filter2Amt: 55,
      duoColors: ['#1e293b', '#f97316', '#fef3c7'],
      filterBrush: [],
      drawOps: [],
      drawLayers: [],
      activeDrawLayer: 'L1',
      grain: 0, blur: 0, vignette: 0,
      decor: 'none', curlCorner: 'br', decorAmt: 35,
      adj: defaultAdj(),
      geo: { rot90: 0, fineRot: 0, flipH: false, flipV: false, aspect: 'orig', cropRect: { x: 0, y: 0, w: 1, h: 1 } },
      fx: { type: 'none', amt: 50, angle: 0, cx: 0.5, cy: 0.5, radius: 0.35, doubleExpUrl: '', brushMode: 'none', brushAmt: 55, brushStrokes: [] },
      fxStack: [],
      fxRedo: []
    };
  }

  function cloneConfig(cfg) {
    const def = defaultConfig();
    if (!cfg || typeof cfg !== 'object') return def;
    const out = Object.assign({}, def, cfg);
    out.adj = Object.assign(defaultAdj(), cfg.adj || {});
    out.duoColors = Array.isArray(cfg.duoColors) && cfg.duoColors.length >= 3
      ? [String(cfg.duoColors[0]), String(cfg.duoColors[1]), String(cfg.duoColors[2])]
      : def.duoColors.slice();
    out.filterBrush = Array.isArray(cfg.filterBrush)
      ? cfg.filterBrush.map((st) => ({
          erase: !!st.erase,
          r: Number(st.r) || 0.07,
          pts: Array.isArray(st.pts) ? st.pts.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 })) : []
        }))
      : [];
    out.drawOps = (window.DrawEngine && window.DrawEngine.cloneOps) ? window.DrawEngine.cloneOps(cfg.drawOps) : (Array.isArray(cfg.drawOps) ? cfg.drawOps.slice() : []);
    out.drawLayers = (window.DrawEngine && window.DrawEngine.cloneLayers) ? window.DrawEngine.cloneLayers(cfg.drawLayers, cfg.drawOps) : [];
    out.activeDrawLayer = (cfg.activeDrawLayer === 'L2' && out.drawLayers.some((l) => l.id === 'L2')) ? 'L2' : (out.drawLayers[0] ? out.drawLayers[0].id : 'L1');
    out.geo = Object.assign({}, def.geo, cfg.geo || {});
    out.geo.cropRect = Object.assign({ x: 0, y: 0, w: 1, h: 1 }, (cfg.geo && cfg.geo.cropRect) || {});
    out.fx = Object.assign({}, def.fx, cfg.fx || {});
    out.fx.brushStrokes = Array.isArray(cfg.fx && cfg.fx.brushStrokes)
      ? cfg.fx.brushStrokes.map((st) => ({
          mode: st.mode || 'mosaic',
          r: Number(st.r) || 0.06,
          amt: Number(st.amt) || 55,
          pts: Array.isArray(st.pts) ? st.pts.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 })) : []
        }))
      : [];
    const cloneFxList = (arr) => (Array.isArray(arr) ? arr.filter((x) => x && x.type && x.type !== 'none').slice(0, 6).map((x) => Object.assign({}, x)) : []);
    out.fxStack = cloneFxList(cfg.fxStack);
    out.fxRedo = cloneFxList(cfg.fxRedo);
    return out;
  }

  function hasAdjActive(cfg) {
    if (!cfg) return false;
    if ((Number(cfg.grain) || 0) > 0 || (Number(cfg.vignette) || 0) > 0) return true;
    const a = cfg.adj;
    if (!a) return false;
    const ks = Object.keys(defaultAdj());
    for (let i = 0; i < ks.length; i++) if (Math.abs(Number(a[ks[i]]) || 0) > 0.01) return true;
    return false;
  }

  function hasFilterActive(cfg) {
    if (!cfg) return false;
    const f1 = normalizeFilterId(cfg.tone);
    const f2 = normalizeFilterId(cfg.filter2);
    return (f1 !== 'none' && (Number(cfg.toneAmt) || 0) > 0) || (f2 !== 'none' && (Number(cfg.filter2Amt) || 0) > 0);
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const clamp255 = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  function hexToRgb(hex) {
    const s = String(hex || '#000000').replace('#', '').trim();
    if (s.length === 3) return [parseInt(s[0] + s[0], 16) || 0, parseInt(s[1] + s[1], 16) || 0, parseInt(s[2] + s[2], 16) || 0];
    if (s.length !== 6) return [0, 0, 0];
    return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
  }

  /* =========================================================================
   * 1. 내장 정밀 LUT 생성기 (모노톤 3차 에르미트 스플라인 256-entry 톤커브)
   * ========================================================================= */
  function buildCurveLUT(points) {
    const lut = new Uint8Array(256);
    const pts = points.slice().sort((a, b) => a[0] - b[0]);
    const n = pts.length;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const ds = [], ms = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) {
      const dx = Math.max(1e-5, xs[i + 1] - xs[i]);
      ds.push((ys[i + 1] - ys[i]) / dx);
    }
    ms[0] = ds[0] || 0;
    ms[n - 1] = ds[n - 2] || 0;
    for (let i = 1; i < n - 1; i++) {
      if (ds[i - 1] * ds[i] <= 0) ms[i] = 0;
      else ms[i] = (ds[i - 1] + ds[i]) * 0.5;
    }
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(ds[i]) < 1e-6) { ms[i] = 0; ms[i + 1] = 0; }
      else {
        const a = ms[i] / ds[i], b = ms[i + 1] / ds[i], h = Math.hypot(a, b);
        if (h > 3) { const sc = 3 / h; ms[i] = sc * a * ds[i]; ms[i + 1] = sc * b * ds[i]; }
      }
    }
    let seg = 0;
    for (let x = 0; x < 256; x++) {
      if (x <= xs[0]) { lut[x] = clamp255(Math.round(ys[0])); continue; }
      if (x >= xs[n - 1]) { lut[x] = clamp255(Math.round(ys[n - 1])); continue; }
      while (seg < n - 2 && x > xs[seg + 1]) seg++;
      const x0 = xs[seg], x1 = xs[seg + 1], dx = Math.max(1e-5, x1 - x0);
      const t = (x - x0) / dx, t2 = t * t, t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      const y = h00 * ys[seg] + h10 * dx * ms[seg] + h01 * ys[seg + 1] + h11 * dx * ms[seg + 1];
      lut[x] = clamp255(Math.round(y));
    }
    return lut;
  }

  /* 19종 정밀 LUT(R,G,B 톤커브 + 3x3 매트릭스 + 스플릿토닝) 사전 컴파일 캐시 */
  const LUT_CACHE = {};
  const FILTER_SPECS = {
    bw: {
      curve: [[0, 6], [56, 42], [128, 128], [200, 214], [255, 250]],
      bw: true
    },
    sepia: {
      rCurve: [[0, 14], [128, 146], [255, 250]],
      gCurve: [[0, 8],  [128, 124], [255, 232]],
      bCurve: [[0, 4],  [128, 94],  [255, 198]],
      mat: [0.393, 0.769, 0.189,  0.349, 0.686, 0.168,  0.272, 0.534, 0.131]
    },
    vintage: {
      rCurve: [[0, 24], [64, 72], [128, 136], [196, 206], [255, 244]],
      gCurve: [[0, 18], [64, 66], [128, 130], [196, 198], [255, 238]],
      bCurve: [[0, 28], [64, 64], [128, 114], [196, 174], [255, 216]],
      sat: 0.78
    },
    warm: {
      rCurve: [[0, 4],  [128, 144], [255, 255]],
      gCurve: [[0, 2],  [128, 133], [255, 252]],
      bCurve: [[0, 0],  [128, 108], [255, 238]],
      sat: 1.08
    },
    cool: {
      rCurve: [[0, 0],  [128, 112], [255, 242]],
      gCurve: [[0, 4],  [128, 132], [255, 250]],
      bCurve: [[0, 14], [128, 148], [255, 255]],
      sat: 1.04
    },
    film: {
      rCurve: [[0, 12], [58, 56], [128, 134], [198, 214], [255, 248]],
      gCurve: [[0, 14], [58, 58], [128, 130], [198, 208], [255, 246]],
      bCurve: [[0, 22], [58, 62], [128, 124], [198, 198], [255, 238]],
      sat: 0.92, grainAdd: 14
    },
    negative: { negative: true },
    analog: {
      rCurve: [[0, 18], [64, 66], [128, 136], [196, 208], [255, 244]],
      gCurve: [[0, 16], [64, 62], [128, 128], [196, 204], [255, 242]],
      bCurve: [[0, 26], [64, 70], [128, 122], [196, 190], [255, 228]],
      sat: 0.88, grainAdd: 28, chromaBleed: true
    },
    polaroidTone: {
      rCurve: [[0, 20], [64, 70], [128, 140], [200, 214], [255, 246]],
      gCurve: [[0, 26], [64, 74], [128, 138], [200, 206], [255, 240]],
      bCurve: [[0, 34], [64, 76], [128, 124], [200, 184], [255, 218]],
      sat: 0.86, grainAdd: 10
    },
    camcorder90: {
      rCurve: [[0, 16], [64, 60], [128, 132], [200, 210], [255, 242]],
      gCurve: [[0, 20], [64, 68], [128, 136], [200, 212], [255, 246]],
      bCurve: [[0, 14], [64, 58], [128, 124], [200, 196], [255, 236]],
      sat: 1.18, grainAdd: 24, vhsScan: true
    },
    dreamy: {
      rCurve: [[0, 16], [128, 142], [255, 255]],
      gCurve: [[0, 14], [128, 138], [255, 254]],
      bCurve: [[0, 20], [128, 144], [255, 255]],
      sat: 0.94, bloom: 0.56
    },
    fog: {
      rCurve: [[0, 44], [96, 114], [180, 184], [255, 236]],
      gCurve: [[0, 48], [96, 118], [180, 188], [255, 240]],
      bCurve: [[0, 54], [96, 124], [180, 194], [255, 244]],
      sat: 0.72, hazeOverlay: true
    },
    sunset: {
      rCurve: [[0, 16], [84, 108], [168, 198], [255, 255]],
      gCurve: [[0, 8],  [84, 82],  [168, 164], [255, 236]],
      bCurve: [[0, 18], [84, 68],  [168, 122], [255, 196]],
      sat: 1.14, gradLight: 'sunset'
    },
    dawn: {
      rCurve: [[0, 14], [84, 88],  [168, 176], [255, 248]],
      gCurve: [[0, 18], [84, 96],  [168, 182], [255, 250]],
      bCurve: [[0, 36], [84, 122], [168, 204], [255, 255]],
      sat: 0.92, gradLight: 'dawn'
    },
    cinematic: {
      rCurve: [[0, 4],  [60, 46], [128, 130], [196, 214], [255, 252]],
      gCurve: [[0, 10], [60, 56], [128, 128], [196, 204], [255, 248]],
      bCurve: [[0, 22], [60, 74], [128, 122], [196, 184], [255, 232]],
      sat: 1.06,
      split: { sh: [0, 26, 36], hi: [32, 12, -24] }
    },
    fadeMatte: {
      rCurve: [[0, 32], [64, 72], [128, 130], [196, 192], [255, 234]],
      gCurve: [[0, 31], [64, 71], [128, 129], [196, 191], [255, 233]],
      bCurve: [[0, 34], [64, 74], [128, 131], [196, 192], [255, 235]],
      sat: 0.80
    },
    vintageGreen: {
      rCurve: [[0, 10], [64, 58], [128, 124], [196, 198], [255, 240]],
      gCurve: [[0, 24], [64, 76], [128, 138], [196, 206], [255, 244]],
      bCurve: [[0, 18], [64, 62], [128, 118], [196, 182], [255, 226]],
      sat: 0.86,
      split: { sh: [-10, 22, 10], hi: [14, 10, -8] }
    },
    pinkPastel: {
      rCurve: [[0, 34], [84, 114], [172, 200], [255, 254]],
      gCurve: [[0, 26], [84, 98],  [172, 184], [255, 246]],
      bCurve: [[0, 34], [84, 108], [172, 196], [255, 250]],
      sat: 0.88,
      split: { sh: [18, 4, 14], hi: [14, 8, 12] }
    },
    monotoneBlue: {
      rCurve: [[0, 8],  [128, 72],  [255, 218]],
      gCurve: [[0, 18], [128, 118], [255, 236]],
      bCurve: [[0, 44], [128, 174], [255, 255]],
      mono: true
    }
  };

  function getCompiledSpec(fid) {
    if (LUT_CACHE[fid]) return LUT_CACHE[fid];
    const sp = FILTER_SPECS[fid];
    if (!sp) return null;
    const identity = buildCurveLUT([[0, 0], [255, 255]]);
    const base = sp.curve ? buildCurveLUT(sp.curve) : identity;
    const comp = Object.assign({}, sp, {
      rLut: sp.rCurve ? buildCurveLUT(sp.rCurve) : base,
      gLut: sp.gCurve ? buildCurveLUT(sp.gCurve) : base,
      bLut: sp.bCurve ? buildCurveLUT(sp.bCurve) : base
    });
    LUT_CACHE[fid] = comp;
    return comp;
  }

  /* =========================================================================
   * 2. RGB <-> HSL 고속 변환 (색상별 4종 보정용)
   * ========================================================================= */
  function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = rn > gn ? (rn > bn ? rn : bn) : (gn > bn ? gn : bn);
    const min = rn < gn ? (rn < bn ? rn : bn) : (gn < bn ? gn : bn);
    const l = (max + min) * 0.5;
    let h = 0, s = 0;
    const d = max - min;
    if (d > 1e-5) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
      else if (max === gn) h = ((bn - rn) / d + 2) * 60;
      else h = ((rn - gn) / d + 4) * 60;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    if (s <= 1e-5) { const v = l * 255; return [v, v, v]; }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hk = (((h % 360) + 360) % 360) / 360;
    const hue2 = (t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 0.5) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    return [hue2(hk + 1 / 3) * 255, hue2(hk) * 255, hue2(hk - 1 / 3) * 255];
  }

  function hueWeight(h, center, width) {
    let diff = Math.abs(h - center);
    if (diff > 180) diff = 360 - diff;
    if (diff >= width) return 0;
    return 0.5 * (1 + Math.cos((Math.PI * diff) / width));
  }

  /* =========================================================================
   * 3. 선명도 · 디테일 · 구조 · 또렷함(Clarity) · 소프트포커스 공간 필터
   * ========================================================================= */
  function applyMultiScaleDetail(canvas, sharp, detail, structure, clarity) {
    const sh = clamp(Number(sharp) || 0, 0, 100);
    const dt = clamp(Number(detail) || 0, 0, 100);
    const st = clamp(Number(structure) || 0, -100, 100);
    const cl = clamp(Number(clarity) || 0, -100, 100);
    if (sh === 0 && dt === 0 && st === 0 && cl === 0) return;

    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    const srcImg = ctx.getImageData(0, 0, w, h);
    const src = srcImg.data;
    const out = new Uint8ClampedArray(src);

    /* (A) 고주파: 선명도 + 디테일 (3x3 언샤프 마스크, 할로 억제) */
    if (sh > 0 || dt > 0) {
      const amount = (sh / 100) * 1.15 + (dt / 100) * 0.95;
      const th = dt > 0 ? 3 : 6;
      for (let y = 1; y < h - 1; y++) {
        const r0 = (y - 1) * w, r1 = y * w, r2 = (y + 1) * w;
        for (let x = 1; x < w - 1; x++) {
          const i = (r1 + x) << 2;
          if (src[i + 3] === 0) continue;
          const iU = (r0 + x) << 2, iD = (r2 + x) << 2;
          const iL = (r1 + x - 1) << 2, iR = (r1 + x + 1) << 2;
          for (let c = 0; c < 3; c++) {
            const blurV = (src[i + c] * 4 + src[iU + c] + src[iD + c] + src[iL + c] + src[iR + c]) * 0.125;
            const diff = src[i + c] - blurV;
            if (Math.abs(diff) >= th) {
              out[i + c] = clamp255(src[i + c] + diff * amount);
            }
          }
        }
      }
    }

    /* (B) 중·저주파: 구조(Structure) & 또렷함(Clarity) 다운샘플 차분 로컬대비 */
    const applyBand = (div, strength, midWeight) => {
      if (Math.abs(strength) < 0.01) return;
      const bw = Math.max(8, Math.round(w / div)), bh = Math.max(8, Math.round(h / div));
      const tmp = document.createElement('canvas'); tmp.width = bw; tmp.height = bh;
      const up = document.createElement('canvas'); up.width = w; up.height = h;
      try {
        const tctx = tmp.getContext('2d');
        tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
        tctx.drawImage(canvas, 0, 0, bw, bh);
        const uctx = up.getContext('2d');
        uctx.imageSmoothingEnabled = true; uctx.imageSmoothingQuality = 'high';
        uctx.drawImage(tmp, 0, 0, w, h);
        const blurD = uctx.getImageData(0, 0, w, h).data;
        const k = (strength / 100) * (midWeight ? 0.85 : 0.72);
        for (let i = 0; i < out.length; i += 4) {
          if (out[i + 3] === 0) continue;
          const l = (0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2]) / 255;
          const mw = midWeight ? Math.sin(Math.PI * l) : 1;
          const kk = k * (0.35 + 0.65 * mw);
          out[i]     = clamp255(out[i]     + (out[i]     - blurD[i])     * kk);
          out[i + 1] = clamp255(out[i + 1] + (out[i + 1] - blurD[i + 1]) * kk);
          out[i + 2] = clamp255(out[i + 2] + (out[i + 2] - blurD[i + 2]) * kk);
        }
      } finally {
        tmp.width = 0; tmp.height = 0;
        up.width = 0; up.height = 0;
      }
    };

    if (st !== 0) applyBand(4, st, false);
    if (cl !== 0) applyBand(12, cl, true);

    srcImg.data.set(out);
    ctx.putImageData(srcImg, 0, 0);
  }

  function applySoftFocus(canvas, amt) {
    const a = clamp(Number(amt) || 0, 0, 100) / 100;
    if (a <= 0) return;
    const w = canvas.width, h = canvas.height;
    const div = 6 + a * 12;
    const bw = Math.max(12, Math.round(w / div)), bh = Math.max(12, Math.round(h / div));
    const tmp = document.createElement('canvas'); tmp.width = bw; tmp.height = bh;
    try {
      const tctx = tmp.getContext('2d');
      tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(canvas, 0, 0, bw, bh);
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a * 0.42;
      ctx.drawImage(tmp, 0, 0, w, h);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = a * 0.28;
      ctx.drawImage(tmp, 0, 0, w, h);
      ctx.restore();
    } finally {
      tmp.width = 0; tmp.height = 0;
    }
  }

  function applyVignette(canvas, amt) {
    const v = clamp(Number(amt) || 0, 0, 100) / 100;
    if (v <= 0) return;
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    const cx = w * 0.5, cy = h * 0.5;
    const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, Math.hypot(cx, cy) * 1.05);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.58, 'rgba(0,0,0,' + (v * 0.20).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(8,10,14,' + (v * 0.80).toFixed(3) + ')');
    ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
  }

  /* =========================================================================
   * 4. 정밀 보정 19항목 단일 패스 픽셀 엔진 (ApplyAdjustments)
   * ========================================================================= */
  function applyAdjustments(canvas, cfg) {
    if (!canvas || !hasAdjActive(cfg)) return canvas;
    const a = Object.assign(defaultAdj(), cfg.adj || {});
    const exp = clamp(Number(a.exposure) || 0, -100, 100);
    const bri = clamp(Number(a.brightness) || 0, -100, 100);
    const con = clamp(Number(a.contrast) || 0, -100, 100);
    const sat = clamp(Number(a.saturation) || 0, -100, 100);
    const tmp = clamp(Number(a.temp) || 0, -100, 100);
    const tnt = clamp(Number(a.tint) || 0, -100, 100);
    const hi  = clamp(Number(a.highlights) || 0, -100, 100);
    const sh  = clamp(Number(a.shadows) || 0, -100, 100);
    const cR  = clamp(Number(a.red) || 0, -100, 100);
    const cY  = clamp(Number(a.yellow) || 0, -100, 100);
    const cG  = clamp(Number(a.green) || 0, -100, 100);
    const cB  = clamp(Number(a.blue) || 0, -100, 100);
    const gr  = clamp(Number(cfg.grain) || 0, 0, 100) / 100;

    const needPixelPass = (exp || bri || con || sat || tmp || tnt || hi || sh || cR || cY || cG || cB || gr > 0);
    if (needPixelPass) {
      const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
      const img = ctx.getImageData(0, 0, w, h), d = img.data;
      const expMult = Math.pow(2, (exp / 100) * 1.35);
      const briShift = (bri / 100) * 68;
      const conF = con >= 0 ? (1 + (con / 100) * 1.15) : (1 + (con / 100) * 0.65);
      const satF = sat >= 0 ? (1 + (sat / 100) * 1.1) : (1 + (sat / 100));
      const hasColorBand = !!(cR || cY || cG || cB);
      const grAmp = gr * 52;

      for (let y = 0; y < h; y++) {
        const ro = y * w;
        for (let x = 0; x < w; x++) {
          const i = (ro + x) << 2;
          if (d[i + 3] === 0) continue;
          let r = d[i], g = d[i + 1], b = d[i + 2];

          /* 1) 노출 (EV 곱셈 + 하이라이트 소프트 롤오프) */
          if (exp !== 0) {
            r *= expMult; g *= expMult; b *= expMult;
            if (exp > 0) {
              if (r > 220) r = 220 + (r - 220) * 0.45;
              if (g > 220) g = 220 + (g - 220) * 0.45;
              if (b > 220) b = 220 + (b - 220) * 0.45;
            }
          }

          /* 2) 밝기 (미드톤 보호 리프트) */
          if (bri !== 0) {
            const l0 = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            const bW = 0.65 + 0.35 * Math.sin(Math.PI * clamp(l0, 0, 1));
            const sB = briShift * bW;
            r += sB; g += sB; b += sB;
          }

          /* 3) 하이라이트 & 그림자 선택적 톤 복원 */
          if (hi !== 0 || sh !== 0) {
            const lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
            let delta = 0;
            if (hi !== 0) delta += smoothstep(0.42, 0.96, lum) * (hi / 100) * 76;
            if (sh !== 0) delta += (1 - smoothstep(0.04, 0.58, lum)) * (sh / 100) * 78;
            r += delta; g += delta; b += delta;
          }

          /* 4) 대비 */
          if (con !== 0) {
            r = (r - 128) * conF + 128;
            g = (g - 128) * conF + 128;
            b = (b - 128) * conF + 128;
          }

          /* 5) 색온도 & 색조(Green-Magenta Tint) */
          if (tmp !== 0) {
            const k = tmp / 100;
            r += k * 34; g += k * 6; b -= k * 34;
          }
          if (tnt !== 0) {
            const k = tnt / 100;
            r += k * 20; g -= k * 26; b += k * 18;
          }

          /* 6) 채도 (Rec.709 휘도 보존) */
          if (sat !== 0) {
            const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            r = l + (r - l) * satF;
            g = l + (g - l) * satF;
            b = l + (b - l) * satF;
          }

          /* 7) 색상별 4종 보정 (빨강·노랑·초록·파랑 HSL 구간별) */
          if (hasColorBand) {
            const cr = clamp255(r), cg = clamp255(g), cb = clamp255(b);
            const hsl = rgbToHsl(cr, cg, cb);
            if (hsl[1] > 0.04) {
              let dSat = 0, dLum = 0;
              if (cR) { const wt = hueWeight(hsl[0], 0, 42);   dSat += wt * (cR / 100) * 0.58; dLum += wt * (cR / 100) * 0.12; }
              if (cY) { const wt = hueWeight(hsl[0], 55, 38);  dSat += wt * (cY / 100) * 0.55; dLum += wt * (cY / 100) * 0.13; }
              if (cG) { const wt = hueWeight(hsl[0], 125, 52); dSat += wt * (cG / 100) * 0.58; dLum += wt * (cG / 100) * 0.11; }
              if (cB) { const wt = hueWeight(hsl[0], 222, 56); dSat += wt * (cB / 100) * 0.58; dLum += wt * (cB / 100) * 0.12; }
              if (dSat !== 0 || dLum !== 0) {
                const rgb = hslToRgb(hsl[0], clamp(hsl[1] * (1 + dSat), 0, 1), clamp(hsl[2] + dLum * hsl[1], 0, 1));
                r = rgb[0]; g = rgb[1]; b = rgb[2];
              }
            }
          }

          /* 8) 유기적 필름 그레인 (미드톤 가중) */
          if (gr > 0) {
            let hsh = ((x * 374761393) ^ (y * 668265263)) >>> 0;
            hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177) >>> 0;
            const l = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
            const gW = 0.4 + 0.6 * Math.sin(Math.PI * l);
            const n = (((hsh ^ (hsh >>> 16)) & 255) / 255 - 0.5) * grAmp * gW;
            r += n; g += n; b += n;
          }

          d[i] = clamp255(r); d[i + 1] = clamp255(g); d[i + 2] = clamp255(b);
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    /* 공간 주파수 선명도(선명도/디테일/구조/또렷함) & 소프트포커스 & 비네트 */
    applyMultiScaleDetail(canvas, a.sharpness, a.detail, a.structure, a.clarity);
    if ((Number(a.softFocus) || 0) > 0) applySoftFocus(canvas, a.softFocus);
    if ((Number(cfg.vignette) || 0) > 0) applyVignette(canvas, cfg.vignette);
    return canvas;
  }

  /* =========================================================================
   * 5. 단일 필터 레이어 실행기 (LUT + 감성 광학 효과 + 듀오/트리톤)
   * ========================================================================= */
  function applyChromaBleed(canvas, strength) {
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    const shift = Math.max(1, Math.round(Math.min(w, h) * 0.0055 * strength));
    const img = ctx.getImageData(0, 0, w, h), s = img.data, out = new Uint8ClampedArray(s);
    for (let y = 0; y < h; y++) {
      const ro = y * w;
      for (let x = 0; x < w; x++) {
        const i = (ro + x) << 2;
        const rx = Math.min(w - 1, x + shift), bx = Math.max(0, x - shift);
        out[i]     = s[((ro + rx) << 2)];
        out[i + 2] = s[((ro + bx) << 2) + 2];
      }
    }
    img.data.set(out);
    ctx.putImageData(img, 0, 0);
  }

  function applySingleFilterLayer(canvas, rawId, amtPct, cfg) {
    const fid = normalizeFilterId(rawId);
    const t = clamp(Number(amtPct) || 0, 0, 100) / 100;
    if (fid === 'none' || t <= 0) return;

    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, w, h), d = img.data;

    /* 듀오톤 / 트리톤 */
    if (fid === 'duotone' || fid === 'tritone') {
      const cols = (cfg && Array.isArray(cfg.duoColors) && cfg.duoColors.length >= 3)
        ? cfg.duoColors : ['#1e293b', '#f97316', '#fef3c7'];
      const c0 = hexToRgb(cols[0]), c1 = hexToRgb(cols[1]), c2 = hexToRgb(cols[2]);
      const isTri = (fid === 'tritone');
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const l = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
        let nr, ng, nb;
        if (!isTri) {
          const p = Math.pow(l, 0.92);
          nr = c0[0] + (c1[0] - c0[0]) * p;
          ng = c0[1] + (c1[1] - c0[1]) * p;
          nb = c0[2] + (c1[2] - c0[2]) * p;
        } else if (l < 0.5) {
          const p = l * 2;
          nr = c0[0] + (c1[0] - c0[0]) * p;
          ng = c0[1] + (c1[1] - c0[1]) * p;
          nb = c0[2] + (c1[2] - c0[2]) * p;
        } else {
          const p = (l - 0.5) * 2;
          nr = c1[0] + (c2[0] - c1[0]) * p;
          ng = c1[1] + (c2[1] - c1[1]) * p;
          nb = c1[2] + (c2[2] - c1[2]) * p;
        }
        d[i]     = clamp255(r + (nr - r) * t);
        d[i + 1] = clamp255(g + (ng - g) * t);
        d[i + 2] = clamp255(b + (nb - b) * t);
      }
      ctx.putImageData(img, 0, 0);
      return;
    }

    const sp = getCompiledSpec(fid);
    if (!sp) return;

    const bwDir = (cfg && cfg.bwDir) || 'all';
    const rLut = sp.rLut, gLut = sp.gLut, bLut = sp.bLut;
    const mat = sp.mat || null, sat = sp.sat != null ? sp.sat : 1, spSplit = sp.split || null;
    const grAmp = (sp.grainAdd || 0) * t;

    for (let y = 0; y < h; y++) {
      const ny = y / Math.max(1, h - 1);
      let yMask = 1;
      if (sp.bw) {
        if (bwDir === 'top') yMask = 1 - smoothstep(0.43, 0.57, ny);
        else if (bwDir === 'bottom') yMask = smoothstep(0.43, 0.57, ny);
      }
      const ro = y * w;
      const scanMul = (sp.vhsScan && (y % 3 === 0)) ? (1 - 0.14 * t) : 1;

      for (let x = 0; x < w; x++) {
        const i = (ro + x) << 2;
        if (d[i + 3] === 0) continue;
        const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
        let nr = r0, ng = g0, nb = b0, k = t;

        if (sp.negative) {
          nr = 255 - r0; ng = 255 - g0; nb = 255 - b0;
        } else if (sp.bw) {
          let m = yMask;
          if (bwDir === 'left') m = 1 - smoothstep(0.43, 0.57, x / Math.max(1, w - 1));
          else if (bwDir === 'right') m = smoothstep(0.43, 0.57, x / Math.max(1, w - 1));
          k = t * m;
          const lum = clamp255(Math.round(0.299 * r0 + 0.587 * g0 + 0.114 * b0));
          const v = rLut[lum];
          nr = v; ng = v; nb = v;
        } else if (sp.mono) {
          const lum = clamp255(Math.round(0.299 * r0 + 0.587 * g0 + 0.114 * b0));
          nr = rLut[lum]; ng = gLut[lum]; nb = bLut[lum];
        } else {
          if (mat) {
            nr = clamp255(r0 * mat[0] + g0 * mat[1] + b0 * mat[2]);
            ng = clamp255(r0 * mat[3] + g0 * mat[4] + b0 * mat[5]);
            nb = clamp255(r0 * mat[6] + g0 * mat[7] + b0 * mat[8]);
          }
          nr = rLut[clamp255(Math.round(nr))];
          ng = gLut[clamp255(Math.round(ng))];
          nb = bLut[clamp255(Math.round(nb))];

          if (sat !== 1) {
            const l = 0.299 * nr + 0.587 * ng + 0.114 * nb;
            nr = l + (nr - l) * sat;
            ng = l + (ng - l) * sat;
            nb = l + (nb - l) * sat;
          }
          if (spSplit) {
            const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
            const hiW = smoothstep(0.36, 0.85, lum), shW = 1 - hiW;
            nr += shW * spSplit.sh[0] + hiW * spSplit.hi[0];
            ng += shW * spSplit.sh[1] + hiW * spSplit.hi[1];
            nb += shW * spSplit.sh[2] + hiW * spSplit.hi[2];
          }
        }

        let r = r0 + (nr - r0) * k;
        let g = g0 + (ng - g0) * k;
        let b = b0 + (nb - b0) * k;

        if (grAmp > 0) {
          let hsh = ((x * 374761393) ^ (y * 668265263)) >>> 0;
          hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177) >>> 0;
          const n = (((hsh ^ (hsh >>> 16)) & 255) / 255 - 0.5) * grAmp;
          r += n; g += n; b += n;
        }
        if (scanMul !== 1) { r *= scanMul; g *= scanMul; b *= scanMul; }

        d[i] = clamp255(r); d[i + 1] = clamp255(g); d[i + 2] = clamp255(b);
      }
    }
    ctx.putImageData(img, 0, 0);

    /* 감성 광학 후처리 레이어 */
    if (sp.chromaBleed || sp.vhsScan) applyChromaBleed(canvas, t * (sp.vhsScan ? 1.35 : 0.9));
    if (sp.bloom) {
      const sw = Math.max(18, Math.round(w / 10)), sh = Math.max(18, Math.round(h / 10));
      const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
      try {
        const tctx = tmp.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
        tctx.drawImage(canvas, 0, 0, sw, sh);
        ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(0.62, t * sp.bloom);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(tmp, 0, 0, w, h); ctx.restore();
      } finally { tmp.width = 0; tmp.height = 0; }
    }
    if (sp.hazeOverlay) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(235,244,252,' + (0.36 * t).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(226,236,245,' + (0.14 * t).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(216,228,238,' + (0.28 * t).toFixed(3) + ')');
      ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
    }
    if (sp.gradLight === 'sunset') {
      const g = ctx.createRadialGradient(w * 0.82, h * 0.18, 0, w * 0.72, h * 0.28, Math.hypot(w, h) * 0.9);
      g.addColorStop(0, 'rgba(255,176,84,' + (0.42 * t).toFixed(3) + ')');
      g.addColorStop(0.5, 'rgba(244,114,132,' + (0.18 * t).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(67,56,120,' + (0.12 * t).toFixed(3) + ')');
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
    } else if (sp.gradLight === 'dawn') {
      const g = ctx.createLinearGradient(0, 0, w * 0.6, h);
      g.addColorStop(0, 'rgba(99,138,224,' + (0.26 * t).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(244,178,204,' + (0.18 * t).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(30,58,108,' + (0.14 * t).toFixed(3) + ')');
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
    }
  }

  /* =========================================================================
   * 6. 필터 2겹 합성 + 손가락 부분필터(정규화 벡터 마스크) 합성
   * ========================================================================= */
  function drawBrushMask(maskCtx, strokes, w, h) {
    const minS = Math.min(w, h);
    maskCtx.clearRect(0, 0, w, h);
    for (let i = 0; i < strokes.length; i++) {
      const st = strokes[i];
      if (!st || !Array.isArray(st.pts) || !st.pts.length) continue;
      const rad = Math.max(6, (Number(st.r) || 0.07) * minS);
      maskCtx.save();
      maskCtx.globalCompositeOperation = st.erase ? 'destination-out' : 'source-over';
      for (let p = 0; p < st.pts.length; p++) {
        const px = st.pts[p].x * w, py = st.pts[p].y * h;
        const g = maskCtx.createRadialGradient(px, py, rad * 0.25, px, py, rad);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        maskCtx.fillStyle = g;
        maskCtx.beginPath(); maskCtx.arc(px, py, rad, 0, Math.PI * 2); maskCtx.fill();
      }
      maskCtx.restore();
    }
  }

  function applyFilters(canvas, cfg) {
    if (!canvas || !hasFilterActive(cfg)) return canvas;
    const strokes = Array.isArray(cfg.filterBrush) && cfg.filterBrush.length > 0 ? cfg.filterBrush : null;
    if (!strokes) {
      applySingleFilterLayer(canvas, cfg.tone, cfg.toneAmt, cfg);
      if (normalizeFilterId(cfg.filter2) !== 'none' && (Number(cfg.filter2Amt) || 0) > 0) {
        applySingleFilterLayer(canvas, cfg.filter2, cfg.filter2Amt, cfg);
      }
      return canvas;
    }

    /* 부분 필터: 원본 유지 + 칠한 영역만 페더 마스크로 필터본 합성 */
    const w = canvas.width, h = canvas.height;
    const fltC = document.createElement('canvas'); fltC.width = w; fltC.height = h;
    const mskC = document.createElement('canvas'); mskC.width = w; mskC.height = h;
    try {
      fltC.getContext('2d').drawImage(canvas, 0, 0, w, h);
      applySingleFilterLayer(fltC, cfg.tone, cfg.toneAmt, cfg);
      if (normalizeFilterId(cfg.filter2) !== 'none' && (Number(cfg.filter2Amt) || 0) > 0) {
        applySingleFilterLayer(fltC, cfg.filter2, cfg.filter2Amt, cfg);
      }
      drawBrushMask(mskC.getContext('2d'), strokes, w, h);
      const fctx = fltC.getContext('2d');
      fctx.save();
      fctx.globalCompositeOperation = 'destination-in';
      fctx.drawImage(mskC, 0, 0, w, h);
      fctx.restore();
      canvas.getContext('2d').drawImage(fltC, 0, 0, w, h);
    } finally {
      fltC.width = 0; fltC.height = 0;
      mskC.width = 0; mskC.height = 0;
    }
    return canvas;
  }

  function applyAll(canvas, cfg) {
    if (!canvas || !cfg) return canvas;
    applyAdjustments(canvas, cfg);
    applyFilters(canvas, cfg);
    return canvas;
  }

  /* =========================================================================
   * 7. 자동 보정 분석기 (히스토그램 1%~99% 스트레칭 + Gray-World 화이트밸런스)
   * ========================================================================= */
  function analyzeAutoAdjust(srcCanvas) {
    const res = defaultAdj();
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) return res;
    const sc = Math.min(1, 160 / Math.max(srcCanvas.width, srcCanvas.height));
    const sw = Math.max(16, Math.round(srcCanvas.width * sc)), sh = Math.max(16, Math.round(srcCanvas.height * sc));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    try {
      const tctx = tmp.getContext('2d');
      tctx.drawImage(srcCanvas, 0, 0, sw, sh);
      const d = tctx.getImageData(0, 0, sw, sh).data;
      const hist = new Uint32Array(256);
      let n = 0, sumR = 0, sumG = 0, sumB = 0, sumL = 0, sumSat = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const l = clamp255(Math.round(0.299 * r + 0.587 * g + 0.114 * b));
        hist[l]++; sumR += r; sumG += g; sumB += b; sumL += l;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        sumSat += mx > 0 ? (mx - mn) / mx : 0;
        n++;
      }
      if (n < 16) return res;
      const pLoTarget = n * 0.02, pHiTarget = n * 0.98;
      let acc = 0, pLo = 0, pHi = 255;
      for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= pLoTarget) { pLo = v; break; } }
      acc = 0;
      for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= pHiTarget) { pHi = v; break; } }

      const meanL = sumL / n, meanR = sumR / n, meanG = sumG / n, meanB = sumB / n, meanSat = sumSat / n;
      const spread = Math.max(20, pHi - pLo);

      /* 노출/밝기: 평균 휘도를 자연스러운 124~132 부근으로 보정 */
      const lumDiff = 128 - meanL;
      res.exposure = Math.round(clamp(lumDiff * 0.36, -32, 34));
      res.brightness = Math.round(clamp(lumDiff * 0.18, -18, 22));

      /* 대비: 다이내믹 레인지가 좁으면 부드럽게 확장 */
      if (spread < 195) res.contrast = Math.round(clamp((205 - spread) * 0.24, 6, 30));
      else if (spread > 242) res.contrast = -4;

      /* 암부/명부 복원 */
      if (pLo < 16 && meanL < 115) res.shadows = Math.round(clamp((120 - meanL) * 0.55, 8, 36));
      if (pHi > 244 && meanL > 140) res.highlights = -Math.round(clamp((meanL - 135) * 0.55, 8, 32));

      /* 화이트밸런스(색온도/색조) 완만 보정 */
      const rbDiff = meanB - meanR;
      res.temp = Math.round(clamp(rbDiff * 0.32, -22, 22));
      const gBias = meanG - (meanR + meanB) * 0.5;
      res.tint = Math.round(clamp(gBias * 0.25, -14, 14));

      /* 채도 & 또렷함 살짝 부여 */
      if (meanSat < 0.34) res.saturation = Math.round(clamp((0.36 - meanSat) * 65, 6, 22));
      res.clarity = 12;
      res.sharpness = 14;
      return res;
    } finally {
      tmp.width = 0; tmp.height = 0;
    }
  }

  /* =========================================================================
   * 8. 내 사진 실시간 미리보기 썸네일 생성 & 커스텀 필터 저장소
   * ========================================================================= */
  function generateThumbnail(srcCanvas, filterId, baseCfg) {
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) return '';
    const size = 68;
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    try {
      const ctx = c.getContext('2d');
      const sw = srcCanvas.width, sh = srcCanvas.height, sMin = Math.min(sw, sh);
      const sx = (sw - sMin) * 0.5, sy = (sh - sMin) * 0.5;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(srcCanvas, sx, sy, sMin, sMin, 0, 0, size, size);
      if (filterId && filterId !== 'none') {
        const tmpCfg = Object.assign(defaultConfig(), baseCfg || {}, { tone: filterId, toneAmt: 85, filter2: 'none', filterBrush: [] });
        applySingleFilterLayer(c, filterId, 85, tmpCfg);
      }
      return c.toDataURL('image/jpeg', 0.72);
    } catch (_) {
      return '';
    } finally {
      c.width = 0; c.height = 0;
    }
  }

  function listCustomFilters() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_CUSTOM_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.filter((x) => x && x.id && x.name && x.preset).slice(0, MAX_CUSTOM_FILTERS);
    } catch (_) { return []; }
  }

  function saveCustomFilter(name, cfg) {
    const cleanName = String(name || '').trim().slice(0, 16);
    if (!cleanName || !cfg) return null;
    const list = listCustomFilters();
    const item = {
      id: 'cf_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      name: cleanName,
      preset: {
        tone: normalizeFilterId(cfg.tone),
        toneAmt: Number(cfg.toneAmt) || 75,
        bwDir: cfg.bwDir || 'all',
        filter2: normalizeFilterId(cfg.filter2),
        filter2Amt: Number(cfg.filter2Amt) || 55,
        duoColors: Array.isArray(cfg.duoColors) ? cfg.duoColors.slice(0, 3) : ['#1e293b', '#f97316', '#fef3c7'],
        grain: Number(cfg.grain) || 0,
        vignette: Number(cfg.vignette) || 0,
        adj: Object.assign(defaultAdj(), cfg.adj || {})
      }
    };
    list.unshift(item);
    if (list.length > MAX_CUSTOM_FILTERS) list.length = MAX_CUSTOM_FILTERS;
    try { localStorage.setItem(STORE_CUSTOM_KEY, JSON.stringify(list)); } catch (_) {}
    return item;
  }

  function deleteCustomFilter(id) {
    const next = listCustomFilters().filter((x) => x.id !== id);
    try { localStorage.setItem(STORE_CUSTOM_KEY, JSON.stringify(next)); } catch (_) {}
    return next;
  }

  function summarize(cfg) {
    if (!cfg) return '원본';
    const parts = [];
    const f1 = normalizeFilterId(cfg.tone), f2 = normalizeFilterId(cfg.filter2);
    if (f1 !== 'none' && (Number(cfg.toneAmt) || 0) > 0) parts.push((FILTER_NAME_MAP[f1] || f1) + ' ' + cfg.toneAmt + '%');
    if (f2 !== 'none' && (Number(cfg.filter2Amt) || 0) > 0) parts.push('+' + (FILTER_NAME_MAP[f2] || f2));
    if (Array.isArray(cfg.filterBrush) && cfg.filterBrush.length) parts.push('부분칠');
    if (hasAdjActive(cfg)) parts.push('보정');
    if ((window.DrawEngine && window.DrawEngine.hasLayersActive) ? window.DrawEngine.hasLayersActive(cfg.drawLayers, cfg.drawOps) : (Array.isArray(cfg.drawOps) && cfg.drawOps.length > 0)) parts.push('그리기');
    return parts.length ? parts.join('·') : '원본';
  }

  return {
    FILTER_GROUPS, DUO_PRESETS, FILTER_NAME_MAP, normalizeFilterId,
    defaultAdj, defaultConfig, cloneConfig,
    hasAdjActive, hasFilterActive,
    hasActive: (cfg) => hasAdjActive(cfg) || hasFilterActive(cfg) || !!(cfg && ((window.DrawEngine && window.DrawEngine.hasLayersActive) ? window.DrawEngine.hasLayersActive(cfg.drawLayers, cfg.drawOps) : (Array.isArray(cfg.drawOps) && cfg.drawOps.length > 0))),
    applyAdjustments, applyFilters, applyAll,
    analyzeAutoAdjust, generateThumbnail,
    listCustomFilters, saveCustomFilter, deleteCustomFilter,
    summarize
  };
})();
