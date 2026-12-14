window.FilterEngine = (function () {
  const TONE_NAMES = {
    none: '원본', warm: '따뜻', cool: '차갑', vintage: '빈티지',
    bw: '흑백', pastel: '파스텔', cinematic: '시네마', matte: '매트필름', glow: '글로우'
  };
  const DECOR_NAMES = {
    none: '없음', pageCurl: '3D구부림', polaroid: '즉석사진', filmFrame: '필름컷', tornEdge: '찢김'
  };

  function defaultConfig() {
    return {
      tone: 'none', toneAmt: 75, bwDir: 'all',
      grain: 0, blur: 0, vignette: 0,
      decor: 'none', curlCorner: 'br', decorAmt: 35,
      curlMode: 'medium', curlAngle: 0, curlLift: 38
    };
  }

  function cloneConfig(cfg) { return Object.assign(defaultConfig(), cfg || {}); }

  function hasActive(cfg) {
    if (!cfg) return false;
    return (cfg.tone && cfg.tone !== 'none' && cfg.toneAmt > 0) ||
      (cfg.grain > 0) || (cfg.blur > 0) || (cfg.vignette > 0) ||
      (cfg.decor && cfg.decor !== 'none' && cfg.decorAmt > 0);
  }

  function summarize(cfg) {
    if (!hasActive(cfg)) return '필터 원본';
    const p = [];
    if (cfg.tone && cfg.tone !== 'none' && cfg.toneAmt > 0) p.push((TONE_NAMES[cfg.tone] || cfg.tone) + ' ' + cfg.toneAmt + '%');
    if (cfg.grain > 0) p.push('그레인' + cfg.grain);
    if (cfg.blur > 0) p.push('블러' + cfg.blur);
    if (cfg.vignette > 0) p.push('비네팅' + cfg.vignette);
    if (cfg.decor && cfg.decor !== 'none' && cfg.decorAmt > 0) p.push(DECOR_NAMES[cfg.decor] || cfg.decor);
    return '필터 ' + p.join('+');
  }

  const clamp255 = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));
  const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function drawRoundRectPath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    c.beginPath();
    c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }

  function applySoftBlur(canvas, blurAmt) {
    const b = Math.max(0, Math.min(100, Number(blurAmt) || 0));
    if (b <= 0) return;
    const w = canvas.width, h = canvas.height, factor = 1 + (b / 100) * 14;
    const sw = Math.max(12, Math.round(w / factor)), sh = Math.max(12, Math.round(h / factor));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    const tctx = tmp.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(canvas, 0, 0, sw, sh);
    const ctx = canvas.getContext('2d');
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = Math.min(1, 0.35 + (b / 100) * 0.65);
    ctx.drawImage(tmp, 0, 0, w, h); ctx.restore();
    tmp.width = 0; tmp.height = 0;
  }

  function applyGlowBloom(canvas, strength) {
    if (!(strength > 0)) return;
    const w = canvas.width, h = canvas.height;
    const sw = Math.max(18, Math.round(w / 10)), sh = Math.max(18, Math.round(h / 10));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    const tctx = tmp.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(canvas, 0, 0, sw, sh);
    const ctx = canvas.getContext('2d');
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(0.58, strength * 0.52);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tmp, 0, 0, w, h); ctx.restore();
    tmp.width = 0; tmp.height = 0;
  }

  function applyToneAndGrain(canvas, cfg) {
    const tone = cfg.tone || 'none';
    const t = tone !== 'none' ? Math.max(0, Math.min(1, (Number(cfg.toneAmt) || 0) / 100)) : 0;
    const gr = Math.max(0, Math.min(1, (Number(cfg.grain) || 0) / 100));
    if (t <= 0 && gr <= 0) return;
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, w, h), d = img.data, bwDir = cfg.bwDir || 'all', grAmp = gr * 54;
    for (let y = 0; y < h; y++) {
      const ny = y / Math.max(1, h - 1);
      let yMask = 1;
      if (tone === 'bw') { if (bwDir === 'top') yMask = 1 - smoothstep(0.43, 0.57, ny); else if (bwDir === 'bottom') yMask = smoothstep(0.43, 0.57, ny); }
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const i = (rowOff + x) << 2; if (d[i + 3] === 0) continue;
        let r = d[i], g = d[i + 1], b = d[i + 2];
        if (t > 0) {
          let nr = r, ng = g, nb = b, k = t;
          if (tone === 'warm') { nr = r + 30; ng = g + 11; nb = b - 24; }
          else if (tone === 'cool') { nr = r - 22; ng = g + 5; nb = b + 30; }
          else if (tone === 'vintage') {
            const sr = r * 0.393 + g * 0.769 + b * 0.189, sg = r * 0.349 + g * 0.686 + b * 0.168, sb = r * 0.272 + g * 0.534 + b * 0.131;
            nr = sr * 0.92 + 16; ng = sg * 0.90 + 12; nb = sb * 0.86 + 6;
          } else if (tone === 'bw') {
            let m = yMask; if (bwDir === 'left') m = 1 - smoothstep(0.43, 0.57, x / Math.max(1, w - 1)); else if (bwDir === 'right') m = smoothstep(0.43, 0.57, x / Math.max(1, w - 1));
            k = t * m; const l = 0.299 * r + 0.587 * g + 0.114 * b, c = (l - 128) * 1.12 + 128; nr = c; ng = c; nb = c;
          } else if (tone === 'pastel') { nr = r * 0.84 + 42; ng = g * 0.84 + 36; nb = b * 0.84 + 46; }
          else if (tone === 'cinematic') {
            const l = 0.299 * r + 0.587 * g + 0.114 * b, hi = smoothstep(95, 210, l), lo = 1 - hi;
            nr = (r - 128) * 1.12 + 128 + hi * 26 - lo * 18; ng = (g - 128) * 1.06 + 128 + hi * 8 + lo * 8; nb = (b - 128) * 1.10 + 128 - hi * 22 + lo * 22;
          } else if (tone === 'matte') {
            const l = 0.299 * r + 0.587 * g + 0.114 * b; nr = 24 + (r * 0.82 + l * 0.18) * 0.86; ng = 23 + (g * 0.82 + l * 0.18) * 0.86; nb = 25 + (b * 0.82 + l * 0.18) * 0.86;
          } else if (tone === 'glow') { nr = r * 1.06 + 12; ng = g * 1.05 + 10; nb = b * 1.02 + 8; }
          r = r + (nr - r) * k; g = g + (ng - g) * k; b = b + (nb - b) * k;
        }
        if (gr > 0) {
          let hsh = ((x * 374761393) ^ (y * 668265263)) >>> 0;
          hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177) >>> 0;
          const n = (((hsh ^ (hsh >>> 16)) & 255) / 255 - 0.5) * grAmp;
          r += n; g += n; b += n;
        }
        d[i] = clamp255(r); d[i + 1] = clamp255(g); d[i + 2] = clamp255(b);
      }
    }
    ctx.putImageData(img, 0, 0);
    if (tone === 'glow' && t > 0) applyGlowBloom(canvas, t);
  }

  function applyVignette(canvas, amt) {
    const v = Math.max(0, Math.min(1, (Number(amt) || 0) / 100)); if (v <= 0) return;
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d'), cx = w * 0.5, cy = h * 0.5;
    const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.30, cx, cy, Math.hypot(cx, cy) * 1.05);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.62, 'rgba(0,0,0,' + (v * 0.22).toFixed(3) + ')'); g.addColorStop(1, 'rgba(8,10,14,' + (v * 0.78).toFixed(3) + ')');
    ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
  }

  /* v2.1.0: 다각도(-30°~+30°) · 부양감(살짝 떠있음) · 4단계 시작크기 정밀 3D 구부림 */
  function applyPageCurl(canvas, corner, amt, isPng, opt) {
    const a = Math.max(0, Math.min(1, (Number(amt) || 0) / 100));
    if (a <= 0) return;
    const o = opt || {};
    const mode = o.curlMode || 'medium';
    const angDeg = Math.max(-30, Math.min(30, Number(o.curlAngle) || 0));
    const lift = Math.max(0, Math.min(1, (o.curlLift != null ? Number(o.curlLift) : 38) / 100));

    const w = canvas.width, h = canvas.height, minS = Math.min(w, h), ctx = canvas.getContext('2d');
    const rangeMap = { small: [0.06, 0.20], medium: [0.10, 0.34], large: [0.16, 0.46], page: [0.24, 0.56] };
    const [baseR, spanR] = rangeMap[mode] || rangeMap.medium;
    const sBase = minS * (baseR + a * spanR);

    /* 각도에 따른 가로/세로 구부림 시작점 (A: 하변, B: 우변) */
    const tanK = Math.tan(((45 + angDeg) * Math.PI) / 180);
    const sx = Math.min(w * 0.88, Math.max(minS * 0.06, sBase / Math.sqrt(tanK)));
    const sy = Math.min(h * 0.88, Math.max(minS * 0.06, sBase * Math.sqrt(tanK)));

    /* 접힘선 A(w-sx, h) - B(w, h-sy) 의 단위 법선 벡터 (코너 방향) */
    const ax = w - sx, ay = h, bx = w, by = h - sy;
    const vx = bx - ax, vy = by - ay, vLen = Math.max(1, Math.hypot(vx, vy));
    const nx = -vy / vLen, ny = vx / vLen; /* 코너 (w,h) 쪽 단위법선 */
    const dLine = (w - ax) * nx + (h - ay) * ny; /* 코너에서 접힘선까지의 수직거리 */

    /* Householder 거울 반사 공식: 코너 (w,h)의 정확 대칭점 R */
    const rx = w - 2 * dLine * nx, ry = h - 2 * dLine * ny;
    /* 3D 원통 말림 + 부양감(lift)에 따른 실제 들린 꼭짓점(tip) & 곡면 정점 */
    const curlPull = 0.08 + lift * 0.22;
    const tipX = rx + dLine * nx * curlPull;
    const tipY = ry + dLine * ny * curlPull;
    const midX = (ax + bx) * 0.5, midY = (ay + by) * 0.5;
    const bulge = dLine * (0.14 + lift * 0.26);
    const foldCtrlX = midX + nx * bulge, foldCtrlY = midY + ny * bulge;

    /* 원본 스냅샷 (뒷면 비침 Householder 대칭 투영용) */
    const snap = document.createElement('canvas');
    snap.width = w; snap.height = h;
    const sctx = snap.getContext('2d');
    sctx.save();
    if (corner === 'bl') { sctx.translate(w, 0); sctx.scale(-1, 1); }
    else if (corner === 'tr') { sctx.translate(0, h); sctx.scale(1, -1); }
    else if (corner === 'tl') { sctx.translate(w, h); sctx.scale(-1, -1); }
    sctx.drawImage(canvas, 0, 0, w, h);
    sctx.restore();

    try {
      ctx.save();
      if (corner === 'bl') { ctx.translate(w, 0); ctx.scale(-1, 1); }
      else if (corner === 'tr') { ctx.translate(0, h); ctx.scale(1, -1); }
      else if (corner === 'tl') { ctx.translate(w, h); ctx.scale(-1, -1); }

      /* 1) 사진 표면에 드리워지는 다단 3D 부양 그림자 (lift에 비례해 넓고 부드럽게) */
      const shSpan = dLine * (0.55 + lift * 1.15);
      const ao = ctx.createLinearGradient(midX - nx * shSpan, midY - ny * shSpan, midX + nx * dLine * 0.25, midY + ny * dLine * 0.25);
      ao.addColorStop(0, 'rgba(6, 10, 18, 0)');
      ao.addColorStop(0.38, 'rgba(6, 10, 18, ' + (0.08 + lift * 0.10).toFixed(3) + ')');
      ao.addColorStop(0.75, 'rgba(6, 10, 18, ' + (0.24 + lift * 0.18).toFixed(3) + ')');
      ao.addColorStop(1, 'rgba(6, 10, 18, ' + (0.42 + lift * 0.22).toFixed(3) + ')');
      ctx.beginPath();
      ctx.moveTo(ax - sx * (0.20 + lift * 0.24), ay);
      ctx.quadraticCurveTo(tipX - nx * shSpan * 0.55, tipY - ny * shSpan * 0.55, bx, by - sy * (0.20 + lift * 0.24));
      ctx.lineTo(w, h); ctx.closePath();
      ctx.fillStyle = ao; ctx.fill();

      /* 2) 말려 들린 뒤쪽 절개 영역 (PNG 투명 / JPG 부양 바닥 그림자) */
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(foldCtrlX, foldCtrlY, bx, by);
      ctx.lineTo(w, h); ctx.closePath();
      if (isPng) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000'; ctx.fill();
      } else {
        const under = ctx.createLinearGradient(midX, midY, w, h);
        under.addColorStop(0, lift > 0.35 ? '#475569' : '#64748b');
        under.addColorStop(0.28, '#cbd5e1');
        under.addColorStop(0.68, '#f1f5f9');
        under.addColorStop(1, '#ffffff');
        ctx.fillStyle = under; ctx.fill();
      }
      ctx.restore();

      /* 3) 3D 원통 곡면 플랩 경로 (살짝 떠있는 곡률 반영) */
      const cAx = ax + (tipX - ax) * 0.52 - nx * dLine * (0.06 + lift * 0.14);
      const cAy = ay + (tipY - ay) * 0.52 - ny * dLine * (0.06 + lift * 0.14);
      const cBx = bx + (tipX - bx) * 0.52 - nx * dLine * (0.06 + lift * 0.14);
      const cBy = by + (tipY - by) * 0.52 - ny * dLine * (0.06 + lift * 0.14);
      const buildFlap = () => {
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cAx, cAy, tipX, tipY);
        ctx.quadraticCurveTo(cBx, cBy, bx, by);
        ctx.quadraticCurveTo(foldCtrlX, foldCtrlY, ax, ay);
        ctx.closePath();
      };

      /* 플랩 부양 드롭섀도우 (살짝 떠있는 느낌 극대화) */
      ctx.save();
      buildFlap();
      ctx.shadowColor = 'rgba(8, 13, 26, ' + (0.32 + lift * 0.30).toFixed(3) + ')';
      ctx.shadowBlur = Math.max(4, dLine * (0.14 + lift * 0.32));
      ctx.shadowOffsetX = -nx * dLine * (0.03 + lift * 0.16);
      ctx.shadowOffsetY = -ny * dLine * (0.03 + lift * 0.16);
      ctx.fillStyle = '#e8edf3'; ctx.fill();
      ctx.restore();

      /* 플랩 내부 클리핑 -> 일반화 Householder 거울 반사 뒷면 비침 + 3D 원통 셰이딩 */
      ctx.save();
      buildFlap(); ctx.clip();
      ctx.fillStyle = '#eff3f7'; ctx.fillRect(0, 0, w, h);

      /* 일반화 반사행렬 M = I - 2 n n^T, 이동 t = 2(n·A)n */
      const mA = 1 - 2 * nx * nx, mB = -2 * nx * ny, mC = -2 * nx * ny, mD = 1 - 2 * ny * ny;
      const dotA = nx * ax + ny * ay;
      const mE = 2 * dotA * nx, mF = 2 * dotA * ny;
      ctx.save();
      ctx.globalAlpha = 0.24 + (1 - lift) * 0.10;
      ctx.transform(mA, mB, mC, mD, mE, mF);
      ctx.drawImage(snap, 0, 0, w, h);
      ctx.restore();

      /* 3D 원통 곡률 Lambert + Specular 음영 */
      const cyl = ctx.createLinearGradient(tipX, tipY, foldCtrlX + nx * dLine * 0.15, foldCtrlY + ny * dLine * 0.15);
      cyl.addColorStop(0.00, 'rgba(30, 41, 59, ' + (0.28 + lift * 0.14).toFixed(3) + ')');
      cyl.addColorStop(0.16, 'rgba(148, 163, 184, 0.22)');
      cyl.addColorStop(0.40, 'rgba(255, 255, 255, ' + (0.82 + lift * 0.14).toFixed(3) + ')');
      cyl.addColorStop(0.56, 'rgba(255, 255, 255, 0.94)');
      cyl.addColorStop(0.74, 'rgba(186, 200, 218, 0.36)');
      cyl.addColorStop(0.90, 'rgba(51, 65, 85, 0.42)');
      cyl.addColorStop(1.00, 'rgba(15, 23, 42, 0.64)');
      ctx.fillStyle = cyl; ctx.fillRect(0, 0, w, h);

      /* 원통 빛반사 하이라이트 라인 */
      ctx.beginPath();
      ctx.moveTo(ax + (bx - ax) * 0.10 - nx * dLine * 0.18, ay + (by - ay) * 0.10 - ny * dLine * 0.18);
      ctx.quadraticCurveTo(midX - nx * dLine * (0.28 + lift * 0.12), midY - ny * dLine * (0.28 + lift * 0.12), bx - (bx - ax) * 0.10 - nx * dLine * 0.18, by - (by - ay) * 0.10 - ny * dLine * 0.18);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.42 + lift * 0.26).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, dLine * 0.075);
      ctx.lineCap = 'round'; ctx.stroke();
      ctx.restore();

      /* 4) 종이 단면 림라이트 */
      buildFlap();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = Math.max(1, minS * 0.0028); ctx.stroke();
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.30)';
      ctx.lineWidth = Math.max(0.8, minS * 0.0018); ctx.stroke();

      ctx.restore();
    } finally {
      snap.width = 0; snap.height = 0;
    }
  }

  function applyDecor(canvas, cfg, isPng) {
    const dec = cfg.decor || 'none', a = Math.max(0, Math.min(1, (Number(cfg.decorAmt) || 0) / 100));
    if (dec === 'none' || a <= 0) return;
    if (dec === 'pageCurl') {
      applyPageCurl(canvas, cfg.curlCorner || 'br', cfg.decorAmt, isPng, {
        curlMode: cfg.curlMode || 'medium',
        curlAngle: cfg.curlAngle || 0,
        curlLift: cfg.curlLift != null ? cfg.curlLift : 38
      });
      return;
    }

    const w = canvas.width, h = canvas.height, minS = Math.min(w, h), ctx = canvas.getContext('2d');
    if (dec === 'polaroid') {
      const side = Math.max(4, minS * (0.032 + a * 0.045)), bot = side * 2.9;
      ctx.save(); ctx.fillStyle = '#fcfbf7';
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(side, side, Math.max(8, w - side * 2), Math.max(8, h - side - bot)); ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(15,23,42,0.16)'; ctx.lineWidth = Math.max(1, minS * 0.0025);
      ctx.strokeRect(side, side, Math.max(8, w - side * 2), Math.max(8, h - side - bot)); ctx.restore();
    } else if (dec === 'filmFrame') {
      const bar = Math.max(8, minS * (0.055 + a * 0.05));
      ctx.save(); ctx.fillStyle = '#141518';
      ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar); ctx.fillRect(0, 0, bar * 0.25, h); ctx.fillRect(w - bar * 0.25, 0, bar * 0.25, h);
      const holeW = bar * 0.42, holeH = bar * 0.52, step = holeW * 1.95; ctx.fillStyle = '#f1f5f9';
      for (let x = bar * 0.45; x < w - holeW; x += step) {
        drawRoundRectPath(ctx, x, (bar - holeH) * 0.5, holeW, holeH, holeW * 0.22); ctx.fill();
        drawRoundRectPath(ctx, x, h - bar + (bar - holeH) * 0.5, holeW, holeH, holeW * 0.22); ctx.fill();
      }
      ctx.restore();
    } else if (dec === 'tornEdge') {
      const depth = Math.max(4, minS * (0.018 + a * 0.042)), seg = Math.max(6, Math.round(minS * 0.028));
      const jag = (idx) => { const v = Math.sin(idx * 12.9898) * 43758.5453; return (v - Math.floor(v)); };
      ctx.save();
      ctx.beginPath(); let idx = 1;
      ctx.moveTo(depth * jag(idx++), depth * jag(idx++));
      for (let x = seg; x < w; x += seg) ctx.lineTo(x, depth * (0.25 + 0.75 * jag(idx++)));
      for (let y = seg; y < h; y += seg) ctx.lineTo(w - depth * (0.25 + 0.75 * jag(idx++)), y);
      for (let x = w - seg; x > 0; x -= seg) ctx.lineTo(x, h - depth * (0.25 + 0.75 * jag(idx++)));
      for (let y = h - seg; y > 0; y -= seg) ctx.lineTo(depth * (0.25 + 0.75 * jag(idx++)), y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(15,23,42,0.22)'; ctx.lineWidth = Math.max(1.5, depth * 0.35); ctx.stroke();
      ctx.beginPath(); ctx.rect(0, 0, w, h); idx = 1;
      ctx.moveTo(depth * jag(idx++), depth * jag(idx++));
      for (let x = seg; x < w; x += seg) ctx.lineTo(x, depth * (0.25 + 0.75 * jag(idx++)));
      for (let y = seg; y < h; y += seg) ctx.lineTo(w - depth * (0.25 + 0.75 * jag(idx++)), y);
      for (let x = w - seg; x > 0; x -= seg) ctx.lineTo(x, h - depth * (0.25 + 0.75 * jag(idx++)));
      for (let y = h - seg; y > 0; y -= seg) ctx.lineTo(depth * (0.25 + 0.75 * jag(idx++)), y);
      ctx.closePath();
      if (isPng) { ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fill('evenodd'); }
      else { ctx.fillStyle = '#faf8f5'; ctx.fill('evenodd'); }
      ctx.restore();
    }
  }

  function applyRoundCorners(canvas, radiusVal, isPng) {
    if (!canvas) return canvas;
    const w = canvas.width, h = canvas.height, v = Math.max(2, Math.min(50, Number(radiusVal) || 12));
    const rad = Math.min(w, h) * 0.5 * (v / 50), ctx = canvas.getContext('2d');
    ctx.save(); ctx.globalCompositeOperation = 'destination-in'; drawRoundRectPath(ctx, 0, 0, w, h, rad); ctx.fillStyle = '#000'; ctx.fill();
    if (!isPng) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
    ctx.restore(); return canvas;
  }

  function applyAll(canvas, cfg, isPng) {
    if (!canvas || !hasActive(cfg)) return canvas;
    const c = cloneConfig(cfg);
    if (c.blur > 0) applySoftBlur(canvas, c.blur);
    applyToneAndGrain(canvas, c);
    if (c.vignette > 0) applyVignette(canvas, c.vignette);
    if (c.decor && c.decor !== 'none' && c.decorAmt > 0) applyDecor(canvas, c, !!isPng);
    return canvas;
  }

  return { defaultConfig, cloneConfig, hasActive, summarize, applyAll, applyPageCurl, applyRoundCorners, drawRoundRectPath };
})();
