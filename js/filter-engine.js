window.FilterEngine = (function () {
  const TONE_NAMES = {
    none: '원본', warm: '따뜻', cool: '차갑', vintage: '빈티지',
    bw: '흑백', pastel: '파스텔', cinematic: '시네마', matte: '매트필름', glow: '글로우'
  };
  const DECOR_NAMES = {
    none: '없음', pageCurl: 'PageCurl', polaroid: '폴라로이드', filmFrame: '필름컷', tornEdge: '찢김'
  };

  function defaultConfig() {
    return {
      tone: 'none', toneAmt: 75, bwDir: 'all',
      grain: 0, blur: 0, vignette: 0,
      decor: 'none', curlCorner: 'br', decorAmt: 35
    };
  }

  function cloneConfig(cfg) {
    return Object.assign(defaultConfig(), cfg || {});
  }

  function hasActive(cfg) {
    if (!cfg) return false;
    return (cfg.tone && cfg.tone !== 'none' && cfg.toneAmt > 0) ||
      (cfg.grain > 0) || (cfg.blur > 0) || (cfg.vignette > 0) ||
      (cfg.decor && cfg.decor !== 'none' && cfg.decorAmt > 0);
  }

  function summarize(cfg) {
    if (!hasActive(cfg)) return "필터 원본";
    const p = [];
    if (cfg.tone && cfg.tone !== 'none' && cfg.toneAmt > 0) p.push((TONE_NAMES[cfg.tone] || cfg.tone) + ' ' + cfg.toneAmt + '%');
    if (cfg.grain > 0) p.push("그레인" + cfg.grain);
    if (cfg.blur > 0) p.push("블러" + cfg.blur);
    if (cfg.vignette > 0) p.push("비네팅" + cfg.vignette);
    if (cfg.decor && cfg.decor !== 'none' && cfg.decorAmt > 0) p.push(DECOR_NAMES[cfg.decor] || cfg.decor);
    return "필터 " + p.join("+");
  }

  const clamp255 = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));
  const smoothstep = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  function drawRoundRectPath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    c.beginPath();
    c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }

  /* Safari/Chrome 100% 호환 다단 소프트 블러 */
  function applySoftBlur(canvas, blurAmt) {
    const b = Math.max(0, Math.min(100, Number(blurAmt) || 0));
    if (b <= 0) return;
    const w = canvas.width, h = canvas.height;
    const factor = 1 + (b / 100) * 14;
    const sw = Math.max(12, Math.round(w / factor)), sh = Math.max(12, Math.round(h / factor));
    const tmp = document.createElement("canvas"); tmp.width = sw; tmp.height = sh;
    const tctx = tmp.getContext("2d");
    tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = "high";
    tctx.drawImage(canvas, 0, 0, sw, sh);
    const ctx = canvas.getContext("2d");
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = Math.min(1, 0.35 + (b / 100) * 0.65);
    ctx.drawImage(tmp, 0, 0, w, h);
    ctx.restore();
    tmp.width = 0; tmp.height = 0;
  }

  /* 글로우 빛번짐 합성 */
  function applyGlowBloom(canvas, strength) {
    if (!(strength > 0)) return;
    const w = canvas.width, h = canvas.height;
    const sw = Math.max(18, Math.round(w / 10)), sh = Math.max(18, Math.round(h / 10));
    const tmp = document.createElement("canvas"); tmp.width = sw; tmp.height = sh;
    const tctx = tmp.getContext("2d");
    tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = "high";
    tctx.drawImage(canvas, 0, 0, sw, sh);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = Math.min(0.58, strength * 0.52);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tmp, 0, 0, w, h);
    ctx.restore();
    tmp.width = 0; tmp.height = 0;
  }

  /* 색감 8종 + 흑백 4방향 + 결정적 필름 그레인 단일 픽셀 패스 */
  function applyToneAndGrain(canvas, cfg) {
    const tone = cfg.tone || "none";
    const t = tone !== "none" ? Math.max(0, Math.min(1, (Number(cfg.toneAmt) || 0) / 100)) : 0;
    const gr = Math.max(0, Math.min(1, (Number(cfg.grain) || 0) / 100));
    if (t <= 0 && gr <= 0) return;
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext("2d");
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const bwDir = cfg.bwDir || "all";
    const grAmp = gr * 54;

    for (let y = 0; y < h; y++) {
      const ny = y / Math.max(1, h - 1);
      let yMask = 1;
      if (tone === "bw") {
        if (bwDir === "top") yMask = 1 - smoothstep(0.43, 0.57, ny);
        else if (bwDir === "bottom") yMask = smoothstep(0.43, 0.57, ny);
      }
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const i = (rowOff + x) << 2;
        if (d[i + 3] === 0) continue;
        let r = d[i], g = d[i + 1], b = d[i + 2];

        if (t > 0) {
          let nr = r, ng = g, nb = b, k = t;
          if (tone === "warm") {
            nr = r + 30; ng = g + 11; nb = b - 24;
          } else if (tone === "cool") {
            nr = r - 22; ng = g + 5; nb = b + 30;
          } else if (tone === "vintage") {
            const sr = r * 0.393 + g * 0.769 + b * 0.189;
            const sg = r * 0.349 + g * 0.686 + b * 0.168;
            const sb = r * 0.272 + g * 0.534 + b * 0.131;
            nr = sr * 0.92 + 16; ng = sg * 0.90 + 12; nb = sb * 0.86 + 6;
          } else if (tone === "bw") {
            let m = yMask;
            if (bwDir === "left") m = 1 - smoothstep(0.43, 0.57, x / Math.max(1, w - 1));
            else if (bwDir === "right") m = smoothstep(0.43, 0.57, x / Math.max(1, w - 1));
            k = t * m;
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            const c = (l - 128) * 1.12 + 128;
            nr = c; ng = c; nb = c;
          } else if (tone === "pastel") {
            nr = r * 0.84 + 42; ng = g * 0.84 + 36; nb = b * 0.84 + 46;
          } else if (tone === "cinematic") {
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            const hi = smoothstep(95, 210, l);
            const lo = 1 - hi;
            nr = (r - 128) * 1.12 + 128 + hi * 26 - lo * 18;
            ng = (g - 128) * 1.06 + 128 + hi * 8 + lo * 8;
            nb = (b - 128) * 1.10 + 128 - hi * 22 + lo * 22;
          } else if (tone === "matte") {
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            nr = 24 + (r * 0.82 + l * 0.18) * 0.86;
            ng = 23 + (g * 0.82 + l * 0.18) * 0.86;
            nb = 25 + (b * 0.82 + l * 0.18) * 0.86;
          } else if (tone === "glow") {
            nr = r * 1.06 + 12; ng = g * 1.05 + 10; nb = b * 1.02 + 8;
          }
          r = r + (nr - r) * k;
          g = g + (ng - g) * k;
          b = b + (nb - b) * k;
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
    if (tone === "glow" && t > 0) applyGlowBloom(canvas, t);
  }

  /* 방사형 비네팅 */
  function applyVignette(canvas, amt) {
    const v = Math.max(0, Math.min(1, (Number(amt) || 0) / 100));
    if (v <= 0) return;
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext("2d");
    const cx = w * 0.5, cy = h * 0.5;
    const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.30, cx, cy, Math.hypot(cx, cy) * 1.05);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.62, "rgba(0,0,0," + (v * 0.22).toFixed(3) + ")");
    g.addColorStop(1, "rgba(8,10,14," + (v * 0.78).toFixed(3) + ")");
    ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
  }

  /* Page Curl (4귀퉁이 입체 말림 + 종이광택 + 그림자) */
  function applyPageCurl(canvas, corner, amt, isPng) {
    const a = Math.max(0, Math.min(1, (Number(amt) || 0) / 100));
    if (a <= 0) return;
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext("2d");
    const s = Math.min(w, h) * (0.08 + a * 0.34);
    ctx.save();
    if (corner === "bl") { ctx.translate(w, 0); ctx.scale(-1, 1); }
    else if (corner === "tr") { ctx.translate(0, h); ctx.scale(1, -1); }
    else if (corner === "tl") { ctx.translate(w, h); ctx.scale(-1, -1); }

    /* 1) 사진 위 말림 그림자 */
    const sh = ctx.createLinearGradient(w - s * 1.18, h - s * 1.18, w - s * 0.42, h - s * 0.42);
    sh.addColorStop(0, "rgba(0,0,0,0)");
    sh.addColorStop(0.65, "rgba(15,23,42,0.28)");
    sh.addColorStop(1, "rgba(15,23,42,0.46)");
    ctx.beginPath();
    ctx.moveTo(w - s * 1.16, h);
    ctx.quadraticCurveTo(w - s * 0.85, h - s * 0.85, w, h - s * 1.16);
    ctx.lineTo(w, h); ctx.closePath();
    ctx.fillStyle = sh; ctx.fill();

    /* 2) 말려 올라간 뒤쪽 귀퉁이 절개 (PNG 투명 / JPG 연회색 백지) */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w - s, h);
    ctx.quadraticCurveTo(w - s * 0.32, h - s * 0.32, w, h - s);
    ctx.lineTo(w, h); ctx.closePath();
    if (isPng) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000"; ctx.fill();
    } else {
      const bg = ctx.createLinearGradient(w - s * 0.5, h - s * 0.5, w, h);
      bg.addColorStop(0, "#cbd5e1"); bg.addColorStop(0.45, "#f1f5f9"); bg.addColorStop(1, "#ffffff");
      ctx.fillStyle = bg; ctx.fill();
    }
    ctx.restore();

    /* 3) 말린 종이 뒷면 곡면 플랩 */
    ctx.beginPath();
    ctx.moveTo(w - s, h);
    ctx.quadraticCurveTo(w - s * 0.86, h - s * 0.55, w - s * 0.72, h - s * 0.72);
    ctx.quadraticCurveTo(w - s * 0.55, h - s * 0.86, w, h - s);
    ctx.quadraticCurveTo(w - s * 0.32, h - s * 0.32, w - s, h);
    ctx.closePath();
    const flap = ctx.createLinearGradient(w - s * 0.85, h - s * 0.85, w - s * 0.25, h - s * 0.25);
    flap.addColorStop(0, "#94a3b8");
    flap.addColorStop(0.28, "#f8fafc");
    flap.addColorStop(0.58, "#ffffff");
    flap.addColorStop(0.86, "#e2e8f0");
    flap.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = flap; ctx.fill();
    ctx.strokeStyle = "rgba(100,116,139,0.45)";
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0025);
    ctx.stroke();
    ctx.restore();
  }

  /* 폴라로이드 / 필름컷 / 찢어진 종이 장식 */
  function applyDecor(canvas, cfg, isPng) {
    const dec = cfg.decor || "none";
    const a = Math.max(0, Math.min(1, (Number(cfg.decorAmt) || 0) / 100));
    if (dec === "none" || a <= 0) return;
    if (dec === "pageCurl") { applyPageCurl(canvas, cfg.curlCorner || "br", cfg.decorAmt, isPng); return; }

    const w = canvas.width, h = canvas.height, minS = Math.min(w, h), ctx = canvas.getContext("2d");
    if (dec === "polaroid") {
      const side = Math.max(4, minS * (0.032 + a * 0.045));
      const bot = side * 2.9;
      ctx.save(); ctx.fillStyle = "#fcfbf7";
      ctx.beginPath(); ctx.rect(0, 0, w, h);
      ctx.rect(side, side, Math.max(8, w - side * 2), Math.max(8, h - side - bot));
      ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(15,23,42,0.16)"; ctx.lineWidth = Math.max(1, minS * 0.0025);
      ctx.strokeRect(side, side, Math.max(8, w - side * 2), Math.max(8, h - side - bot));
      ctx.restore();
    } else if (dec === "filmFrame") {
      const bar = Math.max(8, minS * (0.055 + a * 0.05));
      ctx.save(); ctx.fillStyle = "#141518";
      ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar);
      ctx.fillRect(0, 0, bar * 0.25, h); ctx.fillRect(w - bar * 0.25, 0, bar * 0.25, h);
      const holeW = bar * 0.42, holeH = bar * 0.52, step = holeW * 1.95;
      ctx.fillStyle = "#f1f5f9";
      for (let x = bar * 0.45; x < w - holeW; x += step) {
        drawRoundRectPath(ctx, x, (bar - holeH) * 0.5, holeW, holeH, holeW * 0.22); ctx.fill();
        drawRoundRectPath(ctx, x, h - bar + (bar - holeH) * 0.5, holeW, holeH, holeW * 0.22); ctx.fill();
      }
      ctx.restore();
    } else if (dec === "tornEdge") {
      const depth = Math.max(4, minS * (0.018 + a * 0.042));
      const seg = Math.max(6, Math.round(minS * 0.028));
      const jag = (idx) => { const v = Math.sin(idx * 12.9898) * 43758.5453; return (v - Math.floor(v)); };
      const buildPath = (inset) => {
        ctx.beginPath();
        let idx = 1;
        ctx.moveTo(inset + depth * jag(idx++), inset + depth * jag(idx++));
        for (let x = seg; x < w; x += seg) ctx.lineTo(x, inset + depth * (0.25 + 0.75 * jag(idx++)));
        for (let y = seg; y < h; y += seg) ctx.lineTo(w - inset - depth * (0.25 + 0.75 * jag(idx++)), y);
        for (let x = w - seg; x > 0; x -= seg) ctx.lineTo(x, h - inset - depth * (0.25 + 0.75 * jag(idx++)));
        for (let y = h - seg; y > 0; y -= seg) ctx.lineTo(inset + depth * (0.25 + 0.75 * jag(idx++)), y);
        ctx.closePath();
      };
      ctx.save();
      buildPath(0);
      ctx.strokeStyle = "rgba(15,23,42,0.22)"; ctx.lineWidth = Math.max(1.5, depth * 0.35); ctx.stroke();
      ctx.beginPath(); ctx.rect(0, 0, w, h);
      let idx = 1;
      ctx.moveTo(depth * jag(idx++), depth * jag(idx++));
      for (let x = seg; x < w; x += seg) ctx.lineTo(x, depth * (0.25 + 0.75 * jag(idx++)));
      for (let y = seg; y < h; y += seg) ctx.lineTo(w - depth * (0.25 + 0.75 * jag(idx++)), y);
      for (let x = w - seg; x > 0; x -= seg) ctx.lineTo(x, h - depth * (0.25 + 0.75 * jag(idx++)));
      for (let y = h - seg; y > 0; y -= seg) ctx.lineTo(depth * (0.25 + 0.75 * jag(idx++)), y);
      ctx.closePath();
      if (isPng) { ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = "#000"; ctx.fill("evenodd"); }
      else { ctx.fillStyle = "#faf8f5"; ctx.fill("evenodd"); }
      ctx.restore();
    }
  }

  /* 실제 사진 이미지 4각 라운드 클리핑 (사진 덮지 않음 · PNG 투명 / JPG 흰배경) */
  function applyRoundCorners(canvas, radiusVal, isPng) {
    if (!canvas) return canvas;
    const w = canvas.width, h = canvas.height;
    const v = Math.max(2, Math.min(50, Number(radiusVal) || 12));
    const rad = Math.min(w, h) * 0.5 * (v / 50);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    drawRoundRectPath(ctx, 0, 0, w, h, rad);
    ctx.fillStyle = "#000"; ctx.fill();
    if (!isPng) {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    return canvas;
  }

  function applyAll(canvas, cfg, isPng) {
    if (!canvas || !hasActive(cfg)) return canvas;
    const c = cloneConfig(cfg);
    if (c.blur > 0) applySoftBlur(canvas, c.blur);
    applyToneAndGrain(canvas, c);
    if (c.vignette > 0) applyVignette(canvas, c.vignette);
    if (c.decor && c.decor !== "none" && c.decorAmt > 0) applyDecor(canvas, c, !!isPng);
    return canvas;
  }

  return {
    defaultConfig, cloneConfig, hasActive, summarize,
    applyAll, applyRoundCorners, drawRoundRectPath
  };
})();