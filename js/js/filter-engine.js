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
      curlStyle: 'curl', curlMode: 'medium', curlAngle: 0, curlLift: 38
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

  function applyCornerMirror(ctx, w, h, corner) {
    if (corner === 'bl') { ctx.translate(w, 0); ctx.scale(-1, 1); }
    else if (corner === 'tr') { ctx.translate(0, h); ctx.scale(1, -1); }
    else if (corner === 'tl') { ctx.translate(w, h); ctx.scale(-1, -1); }
  }

  /* v2.4.0: 세밀한 종이접기 (Flat Crease Fold) */
  function renderPaperFold(ctx, snap, w, h, minS, isPng, g) {
    const { ax, ay, bx, by, nx, ny, dLine, rx, ry, sx, sy, lift } = g;
    const midX = (ax + bx) * 0.5, midY = (ay + by) * 0.5;
    const tipX = rx + nx * dLine * (0.015 + lift * 0.045);
    const tipY = ry + ny * dLine * (0.015 + lift * 0.045);

    /* 1) 접힌 삼각면이 앞면 사진에 드리우는 예리한 접촉 그림자 + 은은한 부양 그림자 */
    ctx.save();
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tipX, tipY); ctx.lineTo(bx, by); ctx.closePath();
    ctx.shadowColor = 'rgba(8, 13, 24, ' + (0.34 + lift * 0.24).toFixed(3) + ')';
    ctx.shadowBlur = Math.max(3, dLine * (0.07 + lift * 0.18));
    ctx.shadowOffsetX = -nx * dLine * (0.025 + lift * 0.09);
    ctx.shadowOffsetY = -ny * dLine * (0.025 + lift * 0.09);
    ctx.fillStyle = '#e5ebf2'; ctx.fill();
    ctx.restore();

    /* 2) 접혀 사라진 귀퉁이 삼각 절개 영역 */
    ctx.save();
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(w, h); ctx.closePath();
    if (isPng) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000'; ctx.fill();
    } else {
      const bg = ctx.createLinearGradient(midX, midY, w, h);
      bg.addColorStop(0, '#94a3b8');
      bg.addColorStop(0.22, '#e2e8f0');
      bg.addColorStop(0.68, '#f8fafc');
      bg.addColorStop(1, '#ffffff');
      ctx.fillStyle = bg; ctx.fill();
    }
    ctx.restore();

    /* 3) 반듯하게 접힌 삼각 플랩 + Householder 거울 반사 뒷면 비침 + 종이 섬유 평면 음영 */
    ctx.save();
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tipX, tipY); ctx.lineTo(bx, by); ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#f3f5f8'; ctx.fillRect(0, 0, w, h);

    const mA = 1 - 2 * nx * nx, mB = -2 * nx * ny, mC = -2 * nx * ny, mD = 1 - 2 * ny * ny;
    const dotA = nx * ax + ny * ay;
    ctx.save();
    ctx.globalAlpha = 0.16 + (1 - lift) * 0.07;
    ctx.transform(mA, mB, mC, mD, 2 * dotA * nx, 2 * dotA * ny);
    ctx.drawImage(snap, 0, 0, w, h);
    ctx.restore();

    /* 평면 종이 접힘 음영 (접힘선 근처 음영 -> 꼭짓점 밝은 종이결) */
    const fg = ctx.createLinearGradient(midX, midY, tipX, tipY);
    fg.addColorStop(0.00, 'rgba(30, 41, 59, 0.34)');
    fg.addColorStop(0.10, 'rgba(100, 116, 139, 0.18)');
    fg.addColorStop(0.45, 'rgba(248, 250, 252, 0.72)');
    fg.addColorStop(0.85, 'rgba(255, 255, 255, 0.88)');
    fg.addColorStop(1.00, 'rgba(226, 232, 240, 0.64)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
    ctx.restore();

    /* 4) 종이 접힘 능선(Crease) 미세 광택선 + 외곽 림라이트 */
    ctx.save();
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tipX, tipY); ctx.lineTo(bx, by); ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = Math.max(1.1, minS * 0.003); ctx.stroke();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.32)';
    ctx.lineWidth = Math.max(0.75, minS * 0.0018); ctx.stroke();

    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(1.2, minS * 0.0032); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax - nx * 1.2, ay - ny * 1.2); ctx.lineTo(bx - nx * 1.2, by - ny * 1.2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = Math.max(0.8, minS * 0.002); ctx.stroke();
    ctx.restore();
  }

  /* v2.4.0: 세밀한 귀퉁이 들뜸 부양 효과 (Corner Peel Lift · 20단 곡률 워프) */
  function renderCornerLift(ctx, snap, w, h, minS, isPng, g) {
    const { ax, ay, bx, by, nx, ny, dLine, sx, sy, lift } = g;
    const L = Math.max(0.18, Math.min(1, 0.20 + lift * 0.80));
    const shiftMax = Math.min(dLine * 0.38, dLine * (0.09 + 0.22 * L));
    const liftTipX = w - nx * shiftMax;
    const liftTipY = h - ny * shiftMax;
    const cAx = (ax + liftTipX) * 0.5 + nx * shiftMax * 0.26;
    const cAy = (ay + liftTipY) * 0.5 + ny * shiftMax * 0.26;
    const cBx = (bx + liftTipX) * 0.5 + nx * shiftMax * 0.26;
    const cBy = (by + liftTipY) * 0.5 + ny * shiftMax * 0.26;

    /* 1) 들린 귀퉁이 아래 드러난 바닥 공간 정리 + 비대칭 부양 그림자 */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cAx, cAy, liftTipX, liftTipY);
    ctx.quadraticCurveTo(cBx, cBy, bx, by);
    ctx.lineTo(w, h);
    ctx.closePath();
    if (isPng) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000'; ctx.fill();
    } else {
      ctx.fillStyle = '#f3f5f8'; ctx.fill();
    }
    ctx.restore();

    /* 바닥 부양 그림자 (들린 틈새 아래 깊은 접촉음영 -> 귀퉁이 바깥 부드러운 확산) */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cAx, cAy, liftTipX, liftTipY);
    ctx.quadraticCurveTo(cBx, cBy, bx, by);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.clip();
    const shGrad = ctx.createLinearGradient(liftTipX - nx * shiftMax * 0.35, liftTipY - ny * shiftMax * 0.35, w, h);
    shGrad.addColorStop(0.00, 'rgba(6, 10, 20, ' + (0.62 + L * 0.22).toFixed(3) + ')');
    shGrad.addColorStop(0.35, 'rgba(15, 23, 42, ' + (0.42 + L * 0.18).toFixed(3) + ')');
    shGrad.addColorStop(0.75, 'rgba(30, 41, 59, ' + (0.14 + L * 0.10).toFixed(3) + ')');
    shGrad.addColorStop(1.00, 'rgba(30, 41, 59, 0.02)');
    ctx.fillStyle = shGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    /* 2) 앞면 귀퉁이를 20단계 곡률 슬라이스로 부드럽게 들려 올림 (앞면 이미지 유지!) */
    const steps = 20;
    const vx = bx - ax, vy = by - ay;
    const ext = Math.max(w, h) * 1.4;
    const tx = vx / Math.max(1, Math.hypot(vx, vy)), ty = vy / Math.max(1, Math.hypot(vx, vy));
    const midX = (ax + bx) * 0.5, midY = (ay + by) * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cAx, cAy, liftTipX, liftTipY);
    ctx.quadraticCurveTo(cBx, cBy, bx, by);
    ctx.closePath();
    ctx.clip();

    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1.15) / steps, tm = (t0 + Math.min(1, t1)) * 0.5;
      const d0 = t0 * dLine, d1 = Math.min(1.05, t1) * dLine;
      const shift = tm * tm * shiftMax;
      const ox = -nx * shift, oy = -ny * shift;

      const p0x = midX + nx * d0 + ox, p0y = midY + ny * d0 + oy;
      const p1x = midX + nx * d1 + ox, p1y = midY + ny * d1 + oy;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p0x - tx * ext, p0y - ty * ext);
      ctx.lineTo(p0x + tx * ext, p0y + ty * ext);
      ctx.lineTo(p1x + tx * ext, p1y + ty * ext);
      ctx.lineTo(p1x - tx * ext, p1y - ty * ext);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(snap, ox, oy, w, h);
      ctx.restore();
    }

    /* 들린 곡면의 미묘한 빛반사(볼록 하이라이트) + 끝단 미세 음영 */
    const hiG = ctx.createLinearGradient(midX, midY, liftTipX, liftTipY);
    hiG.addColorStop(0.00, 'rgba(255,255,255,0)');
    hiG.addColorStop(0.42, 'rgba(255,255,255,' + (0.09 + L * 0.14).toFixed(3) + ')');
    hiG.addColorStop(0.78, 'rgba(255,255,255,' + (0.14 + L * 0.16).toFixed(3) + ')');
    hiG.addColorStop(1.00, 'rgba(15,23,42,' + (0.10 + L * 0.08).toFixed(3) + ')');
    ctx.fillStyle = hiG;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    /* 3) 들린 귀퉁이 테두리에 인화지 단면 림라이트 (부각 효과 완성) */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cAx, cAy, liftTipX, liftTipY);
    ctx.quadraticCurveTo(cBx, cBy, bx, by);
    ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.72 + L * 0.24).toFixed(2) + ')';
    ctx.lineWidth = Math.max(1.4, minS * 0.0038);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.lineWidth = Math.max(0.7, minS * 0.0016);
    ctx.stroke();
    ctx.restore();
  }

  /* v2.4.0 통합 3D 구부림: curl(말림) · fold(접기) · lift(들뜸) */
  function applyPageCurl(canvas, corner, amt, isPng, opt) {
    const a = Math.max(0, Math.min(1, (Number(amt) || 0) / 100));
    if (a <= 0) return;
    const o = opt || {};
    const style = (o.curlStyle === 'fold' || o.curlStyle === 'lift') ? o.curlStyle : 'curl';
    const mode = o.curlMode || 'medium';
    const angDeg = Math.max(-30, Math.min(30, Number(o.curlAngle) || 0));
    const lift = Math.max(0, Math.min(1, (o.curlLift != null ? Number(o.curlLift) : 38) / 100));

    const w = canvas.width, h = canvas.height, minS = Math.min(w, h), ctx = canvas.getContext('2d');
    const rangeMap = { small: [0.06, 0.20], medium: [0.10, 0.34], large: [0.16, 0.46], page: [0.24, 0.56] };
    const [baseR, spanR] = rangeMap[mode] || rangeMap.medium;
    const sBase = minS * (baseR + a * spanR);

    const tanK = Math.tan(((45 + angDeg) * Math.PI) / 180);
    const sx = Math.min(w * 0.88, Math.max(minS * 0.06, sBase / Math.sqrt(tanK)));
    const sy = Math.min(h * 0.88, Math.max(minS * 0.06, sBase * Math.sqrt(tanK)));

    const ax = w - sx, ay = h, bx = w, by = h - sy;
    const vx = bx - ax, vy = by - ay, vLen = Math.max(1, Math.hypot(vx, vy));
    const nx = -vy / vLen, ny = vx / vLen;
    const dLine = (w - ax) * nx + (h - ay) * ny;
    const rx = w - 2 * dLine * nx, ry = h - 2 * dLine * ny;

    const snap = document.createElement('canvas');
    snap.width = w; snap.height = h;
    const sctx = snap.getContext('2d');
    sctx.save();
    applyCornerMirror(sctx, w, h, corner);
    sctx.drawImage(canvas, 0, 0, w, h);
    sctx.restore();

    try {
      ctx.save();
      applyCornerMirror(ctx, w, h, corner);

      if (style === 'fold') {
        renderPaperFold(ctx, snap, w, h, minS, !!isPng, { ax, ay, bx, by, nx, ny, dLine, rx, ry, sx, sy, lift });
        ctx.restore();
        return;
      }
      if (style === 'lift') {
        renderCornerLift(ctx, snap, w, h, minS, !!isPng, { ax, ay, bx, by, nx, ny, dLine, rx, ry, sx, sy, lift });
        ctx.restore();
        return;
      }

      /* 기본 'curl' (3D 원통 말림) */
      const curlPull = 0.08 + lift * 0.22;
      const tipX = rx + dLine * nx * curlPull;
      const tipY = ry + dLine * ny * curlPull;
      const midX = (ax + bx) * 0.5, midY = (ay + by) * 0.5;
      const bulge = dLine * (0.14 + lift * 0.26);
      const foldCtrlX = midX + nx * bulge, foldCtrlY = midY + ny * bulge;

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

      ctx.save();
      buildFlap();
      ctx.shadowColor = 'rgba(8, 13, 26, ' + (0.32 + lift * 0.30).toFixed(3) + ')';
      ctx.shadowBlur = Math.max(4, dLine * (0.14 + lift * 0.32));
      ctx.shadowOffsetX = -nx * dLine * (0.03 + lift * 0.16);
      ctx.shadowOffsetY = -ny * dLine * (0.03 + lift * 0.16);
      ctx.fillStyle = '#e8edf3'; ctx.fill();
      ctx.restore();

      ctx.save();
      buildFlap(); ctx.clip();
      ctx.fillStyle = '#eff3f7'; ctx.fillRect(0, 0, w, h);

      const mA = 1 - 2 * nx * nx, mB = -2 * nx * ny, mC = -2 * nx * ny, mD = 1 - 2 * ny * ny;
      const dotA = nx * ax + ny * ay;
      ctx.save();
      ctx.globalAlpha = 0.24 + (1 - lift) * 0.10;
      ctx.transform(mA, mB, mC, mD, 2 * dotA * nx, 2 * dotA * ny);
      ctx.drawImage(snap, 0, 0, w, h);
      ctx.restore();

      const cyl = ctx.createLinearGradient(tipX, tipY, foldCtrlX + nx * dLine * 0.15, foldCtrlY + ny * dLine * 0.15);
      cyl.addColorStop(0.00, 'rgba(30, 41, 59, ' + (0.28 + lift * 0.14).toFixed(3) + ')');
      cyl.addColorStop(0.16, 'rgba(148, 163, 184, 0.22)');
      cyl.addColorStop(0.40, 'rgba(255, 255, 255, ' + (0.82 + lift * 0.14).toFixed(3) + ')');
      cyl.addColorStop(0.56, 'rgba(255, 255, 255, 0.94)');
      cyl.addColorStop(0.74, 'rgba(186, 200, 218, 0.36)');
      cyl.addColorStop(0.90, 'rgba(51, 65, 85, 0.42)');
      cyl.addColorStop(1.00, 'rgba(15, 23, 42, 0.64)');
      ctx.fillStyle = cyl; ctx.fillRect(0, 0, w, h);

      ctx.beginPath();
      ctx.moveTo(ax + (bx - ax) * 0.10 - nx * dLine * 0.18, ay + (by - ay) * 0.10 - ny * dLine * 0.18);
      ctx.quadraticCurveTo(midX - nx * dLine * (0.28 + lift * 0.12), midY - ny * dLine * (0.28 + lift * 0.12), bx - (bx - ax) * 0.10 - nx * dLine * 0.18, by - (by - ay) * 0.10 - ny * dLine * 0.18);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.42 + lift * 0.26).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, dLine * 0.075);
      ctx.lineCap = 'round'; ctx.stroke();
      ctx.restore();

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
        curlStyle: cfg.curlStyle || 'curl',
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
    if (c.decor && c.decor !== 'none' && c.decorAmt > 0) applyDecor(canvas, c, !!isPng);
    return canvas;
  }

  return { defaultConfig, cloneConfig, hasActive, summarize, applyAll, applyDecor, applyPageCurl, applyRoundCorners, drawRoundRectPath };
})();