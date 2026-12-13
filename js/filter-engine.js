window.FilterEngine = (function () {
  const TONE_NAMES = {
    none: '원본', warm: '따뜻', cool: '차갑', vintage: '빈티지',
    bw: '흑백', pastel: '파스텔', cinematic: '시네마', matte: '매트필름', glow: '글로우'
  };
  const DECOR_NAMES = {
    none: '없음', pageCurl: '구부림', polaroid: '즉석사진', filmFrame: '필름컷', tornEdge: '찢김'
  };

  function defaultConfig() {
    return {
      tone: 'none', toneAmt: 75, bwDir: 'all',
      grain: 0, blur: 0, vignette: 0,
      decor: 'none', curlCorner: 'br', decorAmt: 35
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

  /* v1.9.0: 3D 원통 투영(Cylindrical Curl) 사실적 구부림 효과 */
  function applyPageCurl(canvas, corner, amt, isPng) {
    const a = Math.max(0, Math.min(1, (Number(amt) || 0) / 100));
    if (a <= 0) return;
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    const s = Math.min(w, h) * (0.09 + a * 0.38);

    /* 원본 귀퉁이 반사 텍스처 스냅샷 (실제 사진 뒷면 은은한 투영용) */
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

      const ax = w - s, ay = h;
      const bx = w, by = h - s;
      /* 3D 원통 축에서 말려 올라간 꼭짓점 (자연스러운 호 곡률 반영) */
      const tipX = w - s * 0.89, tipY = h - s * 0.89;
      const midX = w - s * 0.44, midY = h - s * 0.44;

      /* 1) 사진 표면 위로 투사되는 입체 AO 접촉 음영 */
      const ao = ctx.createLinearGradient(w - s * 1.28, h - s * 1.28, w - s * 0.36, h - s * 0.36);
      ao.addColorStop(0, 'rgba(6, 10, 18, 0)');
      ao.addColorStop(0.45, 'rgba(6, 10, 18, 0.14)');
      ao.addColorStop(0.76, 'rgba(6, 10, 18, 0.34)');
      ao.addColorStop(1, 'rgba(6, 10, 18, 0.54)');
      ctx.beginPath();
      ctx.moveTo(w - s * 1.26, h);
      ctx.bezierCurveTo(w - s * 1.06, h - s * 0.56, w - s * 0.56, h - s * 1.06, w, h - s * 1.26);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = ao;
      ctx.fill();

      /* 2) 말려 올라간 뒤쪽 절개 영역 (PNG 투명 / JPG 입체 바닥그림자) */
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(w - s * 0.34, h - s * 0.34, bx, by);
      ctx.lineTo(w, h);
      ctx.closePath();
      if (isPng) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000';
        ctx.fill();
      } else {
        const under = ctx.createLinearGradient(midX, midY, w, h);
        under.addColorStop(0, '#64748b');
        under.addColorStop(0.24, '#cbd5e1');
        under.addColorStop(0.62, '#f1f5f9');
        under.addColorStop(1, '#ffffff');
        ctx.fillStyle = under;
        ctx.fill();
      }
      ctx.restore();

      /* 3) 3D 원통 곡면 말림 플랩 경로 */
      const buildFlapPath = () => {
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        /* 좌하단 곡선 모서리: 종이가 원통을 타고 둥글게 들림 */
        ctx.bezierCurveTo(w - s * 0.97, h - s * 0.36, w - s * 0.96, h - s * 0.68, tipX, tipY);
        /* 우상단 곡선 모서리 */
        ctx.bezierCurveTo(w - s * 0.68, h - s * 0.96, w - s * 0.36, h - s * 0.97, bx, by);
        /* 원통 안쪽 접힘 곡선 */
        ctx.quadraticCurveTo(w - s * 0.34, h - s * 0.34, ax, ay);
        ctx.closePath();
      };

      /* 플랩 외곽 부드러운 드롭 섀도우 */
      ctx.save();
      buildFlapPath();
      ctx.shadowColor = 'rgba(10, 15, 28, 0.42)';
      ctx.shadowBlur = Math.max(4, s * 0.14);
      ctx.shadowOffsetX = -s * 0.04;
      ctx.shadowOffsetY = -s * 0.04;
      ctx.fillStyle = '#e8edf3';
      ctx.fill();
      ctx.restore();

      /* 플랩 내부 클리핑 -> 실제 사진 반전 비침 + 3D 원통 명암/광택 */
      ctx.save();
      buildFlapPath();
      ctx.clip();

      /* 3-a) 종이 뒷면 기본지 */
      ctx.fillStyle = '#eef2f6';
      ctx.fillRect(w - s * 1.1, h - s * 1.1, s * 1.2, s * 1.2);

      /* 3-b) 실제 사진 귀퉁이를 45도 접힘선 대칭 반전하여 뒷면 비침 표현 */
      ctx.save();
      ctx.globalAlpha = 0.28;
      /* 대칭 축: x + y = w + h - s  -> (x', y') = (w+h-s-y, w+h-s-x) */
      const k = w + h - s;
      ctx.transform(0, -1, -1, 0, k, k);
      ctx.drawImage(snap, 0, 0, w, h);
      ctx.restore();

      /* 3-c) 3D 원통 곡면 Lambert + Specular 하이라이트 (접힘축 직교) */
      const cyl = ctx.createLinearGradient(tipX, tipY, midX + s * 0.14, midY + s * 0.14);
      cyl.addColorStop(0.00, 'rgba(30, 41, 59, 0.34)');
      cyl.addColorStop(0.14, 'rgba(148, 163, 184, 0.22)');
      cyl.addColorStop(0.36, 'rgba(255, 255, 255, 0.86)');
      cyl.addColorStop(0.52, 'rgba(255, 255, 255, 0.94)');
      cyl.addColorStop(0.70, 'rgba(203, 213, 225, 0.34)');
      cyl.addColorStop(0.88, 'rgba(51, 65, 85, 0.38)');
      cyl.addColorStop(1.00, 'rgba(15, 23, 42, 0.62)');
      ctx.fillStyle = cyl;
      ctx.fillRect(w - s * 1.1, h - s * 1.1, s * 1.2, s * 1.2);

      /* 3-d) 원통 곡률 보조 광택선 (종이 굴곡 빛반사) */
      ctx.beginPath();
      ctx.moveTo(ax + s * 0.12, ay - s * 0.12);
      ctx.quadraticCurveTo(w - s * 0.62, h - s * 0.62, bx - s * 0.12, by + s * 0.12);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = Math.max(1.5, s * 0.055);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.restore();

      /* 4) 종이 단면 림 라이트 & 미세 테두리 */
      buildFlapPath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0028);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.32)';
      ctx.lineWidth = Math.max(0.8, Math.min(w, h) * 0.0018);
      ctx.stroke();

      ctx.restore();
    } finally {
      snap.width = 0; snap.height = 0;
    }
  }

  function applyDecor(canvas, cfg, isPng) {
    const dec = cfg.decor || 'none', a = Math.max(0, Math.min(1, (Number(cfg.decorAmt) || 0) / 100));
    if (dec === 'none' || a <= 0) return;
    if (dec === 'pageCurl') { applyPageCurl(canvas, cfg.curlCorner || 'br', cfg.decorAmt, isPng); return; }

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

  return { defaultConfig, cloneConfig, hasActive, summarize, applyAll, applyRoundCorners, drawRoundRectPath };
})();