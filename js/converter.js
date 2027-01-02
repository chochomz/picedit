window.ImageConverter = (function () {
  const MOBILE_LIMITS = Object.freeze({
    MAX_FILE_BYTES: 30 * 1024 * 1024,
    MAX_IN_DIM: 8500,
    MAX_IN_PIXELS: 50000000,
    SAFE_DECODE_PIXELS: 6000000,
    SAFE_DECODE_SIDE: 2400,
    THUMB_SIDE: 160,
    MAX_OUT_DIM: 4096,
    MAX_OUT_PIXELS: 9000000,
    ORIG_MAX_OUT_DIM: 4096,
    ORIG_MAX_OUT_PIXELS: 16777216,
    MAX_GIF_ANIM_PIXELS: 1050000,
    MAX_GIF_ANIM_BYTES: 32 * 1024 * 1024,
    MAX_TOTAL_ORIG_MB: 120,
    MAX_PHOTOS_ABS: 30,
    MAX_PDF_PHOTOS: 15,
    MAX_GIF_PHOTOS: 10
  });

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); crcTable[n] = c >>> 0; }
  function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  async function inspectImageHeader(file) {
    const headBuf = await file.slice(0, 65536).arrayBuffer();
    const b = new Uint8Array(headBuf);
    const dv = new DataView(headBuf);
    if (b.length < 12) throw new Error('INVALID_MAGIC');

    let ext = '', w = 0, h = 0;
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a) {
      ext = 'png';
      if (b.length >= 24) { w = dv.getUint32(16, false); h = dv.getUint32(20, false); }
    } else if (b[0] === 0xff && b[1] === 0xd8) {
      ext = 'jpg';
      let off = 2;
      while (off + 4 < b.length) {
        if (b[off] !== 0xff) { off++; continue; }
        while (off < b.length && b[off] === 0xff) off++;
        if (off >= b.length) break;
        const marker = b[off++];
        if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        if (off + 2 > b.length) break;
        const segLen = dv.getUint16(off, false);
        if (segLen < 2) break;
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
          if (off + 7 <= b.length) { h = dv.getUint16(off + 3, false); w = dv.getUint16(off + 5, false); }
          break;
        }
        off += segLen;
      }
    } else if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) {
      ext = 'gif';
      if (b.length >= 10) { w = dv.getUint16(6, true); h = dv.getUint16(8, true); }
    } else if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
      ext = 'webp';
      if (b.length >= 30) {
        const tag = String.fromCharCode(b[12], b[13], b[14], b[15]);
        if (tag === 'VP8X') {
          w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
          h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
        } else if (tag === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
          w = dv.getUint16(26, true) & 0x3fff;
          h = dv.getUint16(28, true) & 0x3fff;
        } else if (tag === 'VP8L' && b[20] === 0x2f) {
          const bits = dv.getUint32(21, true);
          w = (bits & 0x3fff) + 1;
          h = ((bits >> 14) & 0x3fff) + 1;
        }
      }
    } else if (b[0] === 0x42 && b[1] === 0x4d) {
      ext = 'bmp';
      if (b.length >= 26) { w = Math.abs(dv.getInt32(18, true)); h = Math.abs(dv.getInt32(22, true)); }
    } else if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
      const brand = String.fromCharCode(b[8], b[9], b[10], b[11]).toLowerCase();
      if (/^(heic|heix|hevc|hevx|mif1|msf1|avif|avis)$/.test(brand)) ext = brand.startsWith('av') ? 'avif' : 'heic';
    }

    if (!ext) throw new Error('INVALID_MAGIC');
    if (w > 0 && h > 0) {
      if (w > MOBILE_LIMITS.MAX_IN_DIM || h > MOBILE_LIMITS.MAX_IN_DIM || (w * h) > MOBILE_LIMITS.MAX_IN_PIXELS) {
        throw new Error('ULTRA_RES_BLOCKED');
      }
    }
    return { ext, w, h };
  }

  function detectDeviceProfile() {
    const ua = navigator.userAgent || '';
    const isIPad = /ipad/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    const isIOS = /iphone|ipod/i.test(ua) || isIPad;
    const isAndroid = /android/i.test(ua);
    const isSamsung = /SamsungBrowser/i.test(ua) || /SM-|Galaxy/i.test(ua);
    const minSide = Math.min((window.screen && window.screen.width) || window.innerWidth || 0, (window.screen && window.screen.height) || window.innerHeight || 0);
    const isTablet = isIPad || (isAndroid && !/mobile/i.test(ua)) || (minSide >= 600 && (navigator.maxTouchPoints || 0) > 1);
    const isPhone = (isIOS && !isIPad) || (isAndroid && !isTablet);
    const isDesktop = !isPhone && !isTablet;
    const memGb = Math.max(2, Number(navigator.deviceMemory) || (isDesktop ? 8 : (isTablet ? 4 : 3)));
    const kind = isDesktop ? 'pc' : (isTablet ? 'tablet' : 'phone');
    const maxPhotosAbs = isDesktop ? Math.min(1000, Math.max(300, Math.round(memGb * 100)))
      : (isTablet ? Math.min(350, Math.max(80, Math.round(memGb * 40))) : MOBILE_LIMITS.MAX_PHOTOS_ABS);
    return {
      kind, isDesktop, isTablet, isPhone, isIOS, isIPad, isAndroid, isSamsung,
      isMobile: isPhone || isTablet,
      memGb, maxPhotosAbs,
      useStreaming: isDesktop || isTablet
    };
  }

  function calcMobileLimits(dims, opts, photos) {
    const dev = detectDeviceProfile();
    const w = Math.max(1, Number(dims && dims.w) || 800);
    const h = Math.max(1, Number(dims && dims.h) || 800);
    const isOrigPreset = !!(dims && dims.isOrigPreset);
    const fmt = (opts && opts.fmt) || 'jpg';
    const maxKb = (opts && opts.maxKb) || 0;
    const gifMode = (opts && opts.gifMode) || 'single';
    const px = w * h;
    const mp = px / 1000000;

    const maxOutDim = dev.isDesktop ? 8192 : (isOrigPreset ? MOBILE_LIMITS.ORIG_MAX_OUT_DIM : MOBILE_LIMITS.MAX_OUT_DIM);
    const maxOutPx = dev.isDesktop ? 36000000 : (isOrigPreset ? MOBILE_LIMITS.ORIG_MAX_OUT_PIXELS : MOBILE_LIMITS.MAX_OUT_PIXELS);
    const dimExceeded = w > maxOutDim || h > maxOutDim || px > maxOutPx;

    const frameBytes = px * 4;
    const gifAnimAllowed = !dimExceeded && px <= (dev.isDesktop ? 2100000 : MOBILE_LIMITS.MAX_GIF_ANIM_PIXELS) && frameBytes <= MOBILE_LIMITS.MAX_GIF_ANIM_BYTES;
    const gifAnimMaxCap = dev.isDesktop ? 30 : (dev.isTablet ? 15 : MOBILE_LIMITS.MAX_GIF_PHOTOS);
    const gifAnimMax = gifAnimAllowed ? Math.max(1, Math.min(gifAnimMaxCap, Math.floor((dev.isDesktop ? 96 : 32) * 1048576 / Math.max(1, frameBytes)))) : 0;

    let specMax = dev.maxPhotosAbs;
    if (dimExceeded) {
      specMax = 0;
    } else if (dev.useStreaming) {
      if (fmt === 'pdf') specMax = Math.min(dev.isDesktop ? 100 : 50, dev.maxPhotosAbs);
      else if (fmt === 'gif') specMax = gifMode !== 'single' ? gifAnimMax : Math.min(dev.isDesktop ? 100 : 40, dev.maxPhotosAbs);
      else specMax = dev.maxPhotosAbs;
    } else {
      const effMp = Math.min(mp, 4.0);
      if (fmt === 'jpg') {
        const kbFactor = maxKb > 0 ? Math.min(effMp * 0.45, (maxKb / 1024) * 1.4) : effMp * 0.45;
        const workMb = 2.0 + kbFactor;
        specMax = Math.max(1, Math.min(MOBILE_LIMITS.MAX_PHOTOS_ABS, Math.floor(96 / workMb)));
      } else if (fmt === 'png') {
        const workMb = 2.5 + effMp * 1.05;
        specMax = Math.max(1, Math.min(25, Math.floor(96 / workMb)));
      } else if (fmt === 'pdf') {
        const workMb = 3.2 + Math.min(mp, 6.0) * 1.5;
        specMax = Math.max(1, Math.min(MOBILE_LIMITS.MAX_PDF_PHOTOS, Math.floor(96 / workMb)));
      } else if (fmt === 'gif') {
        if (gifMode !== 'single') specMax = gifAnimMax;
        else { const workMb = 3.0 + effMp * 1.3; specMax = Math.max(1, Math.min(15, Math.floor(96 / workMb))); }
      }
    }

    const list = Array.isArray(photos) ? photos : [];
    let effectiveMax = specMax;
    if (!dev.useStreaming && list.length > 0 && specMax > 0) {
      const usedOrigMb = list.reduce((acc, p) => acc + ((p && p.origBytes) || 0), 0) / 1048576;
      const avgOrigMb = Math.max(1.5, usedOrigMb / list.length);
      if (usedOrigMb >= MOBILE_LIMITS.MAX_TOTAL_ORIG_MB) effectiveMax = Math.min(specMax, list.length);
      else {
        const extraSlots = Math.floor((MOBILE_LIMITS.MAX_TOTAL_ORIG_MB - usedOrigMb) / avgOrigMb);
        effectiveMax = Math.min(specMax, Math.max(1, list.length + extraSlots));
      }
    }
    return { dimExceeded, gifAnimAllowed, gifAnimMax, specMax, maxPhotos: effectiveMax, device: dev };
  }

  async function injectJpegDpi(blob, dpi) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    if (buf[0] !== 0xff || buf[1] !== 0xd8) return blob;
    const safeDpi = Math.max(72, Math.min(65535, Math.round(dpi || 300)));
    const hi = (safeDpi >> 8) & 0xff, lo = safeDpi & 0xff;
    if (buf[2] === 0xff && buf[3] === 0xe0 && buf[6] === 0x4a && buf[7] === 0x46) {
      buf[13] = 1; buf[14] = hi; buf[15] = lo; buf[16] = hi; buf[17] = lo;
      return new Blob([buf], { type: 'image/jpeg' });
    }
    const app0 = new Uint8Array([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, hi, lo, hi, lo, 0x00, 0x00]);
    const m = new Uint8Array(buf.length + app0.length); m.set(buf.subarray(0, 2), 0); m.set(app0, 2); m.set(buf.subarray(2), 2 + app0.length);
    return new Blob([m], { type: 'image/jpeg' });
  }

  async function injectPngDpi(blob, dpi) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    if (buf.length < 33 || buf[0] !== 0x89 || buf[1] !== 0x50) return blob;
    const safeDpi = Math.max(72, Math.min(65535, Math.round(dpi || 300)));
    const ppm = Math.round(safeDpi / 0.0254), ch = new Uint8Array(21), dv = new DataView(ch.buffer);
    dv.setUint32(0, 9); ch.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1; dv.setUint32(17, crc32(ch.subarray(4, 17)));
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let pos = 8;
    while (pos + 12 <= buf.length) {
      const len = view.getUint32(pos, false);
      const t0 = buf[pos + 4], t1 = buf[pos + 5], t2 = buf[pos + 6], t3 = buf[pos + 7];
      if (t0 === 0x70 && t1 === 0x48 && t2 === 0x59 && t3 === 0x73 && len === 9 && pos + 21 <= buf.length) {
        buf.set(ch, pos);
        return new Blob([buf], { type: 'image/png' });
      }
      if (t0 === 0x49 && t1 === 0x44 && t2 === 0x41 && t3 === 0x54) break;
      pos += 12 + len;
    }
    const m = new Uint8Array(buf.length + 21); m.set(buf.subarray(0, 33), 0); m.set(ch, 33); m.set(buf.subarray(33), 54);
    return new Blob([m], { type: 'image/png' });
  }

  const canvasToBlob = (c, t, q) => new Promise((res) => c.toBlob(res, t, q));

  async function makeThumbUrl(img) {
    try {
      const sc = Math.min(1, MOBILE_LIMITS.THUMB_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const tw = Math.max(24, Math.round(img.naturalWidth * sc));
      const th = Math.max(24, Math.round(img.naturalHeight * sc));
      const tc = document.createElement('canvas'); tc.width = tw; tc.height = th;
      const tctx = tc.getContext('2d');
      tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'medium';
      tctx.drawImage(img, 0, 0, tw, th);
      const tb = await canvasToBlob(tc, 'image/jpeg', 0.78);
      tc.width = 0; tc.height = 0;
      return tb ? URL.createObjectURL(tb) : '';
    } catch (_) { return ''; }
  }

  async function loadSafeImage(file) {
    if (!file || file.size > MOBILE_LIMITS.MAX_FILE_BYTES) throw new Error('FILE_TOO_LARGE');
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) throw new Error('INVALID_MAGIC');
    const hdr = await inspectImageHeader(file);
    const nameMatch = (file.name || '').match(/\.([a-zA-Z0-9]{2,4})$/);
    const origExt = (nameMatch ? nameMatch[1].toLowerCase() : hdr.ext).replace('jpeg', 'jpg');

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = url; });
      if (!(img.naturalWidth > 0 && img.naturalHeight > 0)) throw new Error('INVALID_IMAGE');
      if (img.naturalWidth > MOBILE_LIMITS.MAX_IN_DIM || img.naturalHeight > MOBILE_LIMITS.MAX_IN_DIM || (img.naturalWidth * img.naturalHeight) > MOBILE_LIMITS.MAX_IN_PIXELS) {
        throw new Error('ULTRA_RES_BLOCKED');
      }
      const thumbUrl = await makeThumbUrl(img);
      if (img.naturalWidth * img.naturalHeight <= MOBILE_LIMITS.SAFE_DECODE_PIXELS) {
        return { url, thumbUrl: thumbUrl || url, width: img.naturalWidth, height: img.naturalHeight, origWidth: img.naturalWidth, origHeight: img.naturalHeight, origBytes: file.size, origExt };
      }
      const sc = MOBILE_LIMITS.SAFE_DECODE_SIDE / Math.max(img.naturalWidth, img.naturalHeight);
      const nw = Math.round(img.naturalWidth * sc), nh = Math.round(img.naturalHeight * sc);
      const c = document.createElement('canvas'); c.width = nw; c.height = nh;
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, nw, nh);
      const blob = await canvasToBlob(c, 'image/jpeg', 0.92); c.width = 0; c.height = 0; URL.revokeObjectURL(url);
      const safeUrl = URL.createObjectURL(blob);
      return { url: safeUrl, thumbUrl: thumbUrl || safeUrl, width: nw, height: nh, origWidth: img.naturalWidth, origHeight: img.naturalHeight, origBytes: file.size, origExt };
    } catch (e) { URL.revokeObjectURL(url); throw e; }
  }

  async function loadLazyMeta(file, makeThumb) {
    if (!file || file.size > MOBILE_LIMITS.MAX_FILE_BYTES) throw new Error('FILE_TOO_LARGE');
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) throw new Error('INVALID_MAGIC');
    const hdr = await inspectImageHeader(file);
    const nameMatch = (file.name || '').match(/\.([a-zA-Z0-9]{2,4})$/);
    const origExt = (nameMatch ? nameMatch[1].toLowerCase() : hdr.ext).replace('jpeg', 'jpg');
    let width = hdr.w || 0, height = hdr.h || 0, thumbUrl = '';
    if (makeThumb !== false || !(width > 0 && height > 0)) {
      const tmpUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = tmpUrl; });
        width = img.naturalWidth; height = img.naturalHeight;
        if (width > MOBILE_LIMITS.MAX_IN_DIM || height > MOBILE_LIMITS.MAX_IN_DIM || (width * height) > MOBILE_LIMITS.MAX_IN_PIXELS) throw new Error('ULTRA_RES_BLOCKED');
        if (makeThumb !== false) thumbUrl = await makeThumbUrl(img);
      } finally { URL.revokeObjectURL(tmpUrl); }
    }
    return { url: '', thumbUrl, width: width || 800, height: height || 800, origWidth: width || 800, origHeight: height || 800, origBytes: file.size, origExt, lazy: true };
  }

  async function ensurePhotoDecoded(photo) {
    if (!photo) return '';
    if (photo.safeUrl) return photo.safeUrl;
    if (!photo.rawFile) return '';
    const safe = await loadSafeImage(photo.rawFile);
    photo.safeUrl = safe.url;
    if (!photo.thumbUrl && safe.thumbUrl) photo.thumbUrl = safe.thumbUrl;
    photo.width = safe.width; photo.height = safe.height; photo.origWidth = safe.origWidth || safe.width; photo.origHeight = safe.origHeight || safe.height; photo.lazy = false;
    return photo.safeUrl;
  }

  async function renderPhotoCanvas(photo, targetW, targetH, fillWhite, autoMode, preferOriginal) {
    let srcUrl = photo.safeUrl, tempUrl = '';
    if ((preferOriginal && photo.rawFile) || (!srcUrl && photo.rawFile)) { tempUrl = URL.createObjectURL(photo.rawFile); srcUrl = tempUrl; }
    try {
      const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = srcUrl; });
      const out = document.createElement('canvas'); out.width = targetW; out.height = targetH;
      const ctx = out.getContext('2d');
      if (fillWhite) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, targetW, targetH); }
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      const d = photo.cropData;
      const natW = img.naturalWidth, natH = img.naturalHeight;
      if (d && d.width > 0 && d.height > 0 && photo.edited03) {
        const refW = (photo.width > 0) ? photo.width : natW;
        const refH = (photo.height > 0) ? photo.height : natH;
        const sxMap = natW / refW, syMap = natH / refH;
        const dx = d.x * sxMap, dy = d.y * syMap, dw = d.width * sxMap, dh = d.height * syMap;
        const localCx = dx + dw * 0.5 - natW * 0.5;
        const localCy = dy + dh * 0.5 - natH * 0.5;
        ctx.save();
        ctx.translate(targetW * 0.5, targetH * 0.5);
        ctx.scale(targetW / dw, targetH / dh);
        if (d.rotate) ctx.rotate((d.rotate * Math.PI) / 180);
        ctx.translate(-localCx, -localCy);
        ctx.drawImage(img, -natW * 0.5, -natH * 0.5, natW, natH);
        ctx.restore();
      } else {
        const sr = natW / natH, dr = targetW / targetH;
        let sx = 0, sy = 0, sw = natW, sh = natH;
        if (sr > dr) {
          sw = natH * dr;
          const cxRatio = (autoMode === 'portrait' && photo.snapMap && photo.snapMap.portrait && photo.snapMap.portrait.found) ? photo.snapMap.portrait.cx : 0.5;
          sx = Math.max(0, Math.min(natW - sw, natW * cxRatio - sw * 0.5));
        } else {
          sh = natW / dr;
          const cyRatio = (autoMode === 'portrait' && photo.snapMap && photo.snapMap.portrait && photo.snapMap.portrait.found) ? Math.max(0.28, photo.snapMap.portrait.eyeY) : 0.5;
          sy = Math.max(0, Math.min(natH - sh, natH * cyRatio - sh * 0.5));
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      }
      return out;
    } finally { if (tempUrl) URL.revokeObjectURL(tempUrl); }
  }

  async function toRasterBlob(canvas, fmt, dpi, maxKb, qualityOpt) {
    if (fmt === 'png') { const pngBlob = await canvasToBlob(canvas, 'image/png'); if (!pngBlob) throw new Error('BLOB_ENCODE_FAILED'); return await injectPngDpi(pngBlob, dpi); }
    const initQ = (typeof qualityOpt === 'number' && qualityOpt > 0.1 && qualityOpt <= 1) ? qualityOpt : 0.92;
    const maxBytes = maxKb > 0 ? maxKb * 1024 : 0;
    let blob = await canvasToBlob(canvas, 'image/jpeg', initQ); if (!blob) throw new Error('BLOB_ENCODE_FAILED');
    if (maxBytes && blob.size > maxBytes) {
      let lo = 0.08, hi = initQ, best = null;
      for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2, b = await canvasToBlob(canvas, 'image/jpeg', mid); if (b && b.size <= maxBytes) { best = b; lo = mid; } else hi = mid; }
      blob = best || (await canvasToBlob(canvas, 'image/jpeg', 0.08)) || blob;
    }
    return await injectJpegDpi(blob, dpi);
  }

  function applyPdfAsciiMeta(doc) {
    if (doc && typeof doc.setProperties === 'function') {
      try { doc.setProperties({ title: 'PicBox Document', subject: 'PicBox Export', creator: 'PicBox', author: 'PicBox' }); } catch (_) {}
    }
  }
  async function toPdfBlob(canvases, opt) {
    const { jsPDF } = window.jspdf, { dpi, pdfMode, mmW, mmH } = opt;
    if (pdfMode === 'a4' || pdfMode === '4x6') {
      const pageW = pdfMode === 'a4' ? 210 : 102, pageH = pdfMode === 'a4' ? 297 : 152;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [pageW, pageH] });
      applyPdfAsciiMeta(doc);
      const itemW = mmW || Math.min(80, (canvases[0].width / dpi) * 25.4), itemH = mmH || Math.min(100, (canvases[0].height / dpi) * 25.4);
      const margin = pdfMode === 'a4' ? 12 : 6, gap = 3;
      const cols = Math.max(1, Math.floor((pageW - margin * 2 + gap) / (itemW + gap))), rows = Math.max(1, Math.floor((pageH - margin * 2 + gap) / (itemH + gap)));
      const startX = (pageW - (cols * itemW + (cols - 1) * gap)) / 2, startY = (pageH - (rows * itemH + (rows - 1) * gap)) / 2;
      const dataUrls = canvases.map((c) => c.toDataURL('image/jpeg', 0.96));
      let idx = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = startX + c * (itemW + gap), y = startY + r * (itemH + gap);
        doc.addImage(dataUrls[idx % dataUrls.length], 'JPEG', x, y, itemW, itemH);
        doc.setDrawColor(190); doc.setLineWidth(0.15); doc.rect(x, y, itemW, itemH); idx++;
      }
      return doc.output('blob');
    }
    let doc = null;
    for (let i = 0; i < canvases.length; i++) {
      const c = canvases[i], pw = Math.max(10, (c.width / dpi) * 25.4), ph = Math.max(10, (c.height / dpi) * 25.4), o = pw > ph ? 'landscape' : 'portrait';
      if (!doc) { doc = new jsPDF({ orientation: o, unit: 'mm', format: [pw, ph] }); applyPdfAsciiMeta(doc); } else doc.addPage([pw, ph], o);
      doc.addImage(c.toDataURL('image/jpeg', 0.96), 'JPEG', 0, 0, pw, ph);
    }
    return doc.output('blob');
  }

  async function toPdfBlobSequential(count, getCanvasAt, opt) {
    const { jsPDF } = window.jspdf, { dpi, pdfMode, mmW, mmH } = opt;
    if (pdfMode === 'a4' || pdfMode === '4x6') {
      const pageW = pdfMode === 'a4' ? 210 : 102, pageH = pdfMode === 'a4' ? 297 : 152;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [pageW, pageH] });
      applyPdfAsciiMeta(doc);
      const dataUrls = [];
      let baseW = 0, baseH = 0;
      for (let i = 0; i < count; i++) {
        const c = await getCanvasAt(i); if (!c) continue;
        if (!baseW) { baseW = c.width; baseH = c.height; }
        dataUrls.push(c.toDataURL('image/jpeg', 0.96)); c.width = 0; c.height = 0;
      }
      if (!dataUrls.length) return null;
      const itemW = mmW || Math.min(80, (baseW / dpi) * 25.4), itemH = mmH || Math.min(100, (baseH / dpi) * 25.4);
      const margin = pdfMode === 'a4' ? 12 : 6, gap = 3;
      const cols = Math.max(1, Math.floor((pageW - margin * 2 + gap) / (itemW + gap))), rows = Math.max(1, Math.floor((pageH - margin * 2 + gap) / (itemH + gap)));
      const startX = (pageW - (cols * itemW + (cols - 1) * gap)) / 2, startY = (pageH - (rows * itemH + (rows - 1) * gap)) / 2;
      let idx = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = startX + c * (itemW + gap), y = startY + r * (itemH + gap);
        doc.addImage(dataUrls[idx % dataUrls.length], 'JPEG', x, y, itemW, itemH);
        doc.setDrawColor(190); doc.setLineWidth(0.15); doc.rect(x, y, itemW, itemH); idx++;
      }
      return doc.output('blob');
    }
    let doc = null;
    for (let i = 0; i < count; i++) {
      const c = await getCanvasAt(i); if (!c) continue;
      const pw = Math.max(10, (c.width / dpi) * 25.4), ph = Math.max(10, (c.height / dpi) * 25.4), o = pw > ph ? 'landscape' : 'portrait';
      const url = c.toDataURL('image/jpeg', 0.96); c.width = 0; c.height = 0;
      if (!doc) { doc = new jsPDF({ orientation: o, unit: 'mm', format: [pw, ph] }); applyPdfAsciiMeta(doc); } else doc.addPage([pw, ph], o);
      doc.addImage(url, 'JPEG', 0, 0, pw, ph);
    }
    return doc ? doc.output('blob') : null;
  }

  async function toSmartPhotoPdfSequential(count, getCanvasAt, opt) {
    const { jsPDF } = window.jspdf;
    const dpi = Math.max(72, Number(opt && opt.dpi) || 300);
    let doc = null, pendingLand = null;
    const addPageWith = (pw, ph, drawFn) => {
      const o = pw > ph ? 'landscape' : 'portrait';
      if (!doc) { doc = new jsPDF({ orientation: o, unit: 'mm', format: [pw, ph] }); applyPdfAsciiMeta(doc); }
      else doc.addPage([pw, ph], o);
      drawFn(doc);
    };
    const flushPendingLand = () => {
      if (!pendingLand) return;
      const p = pendingLand; pendingLand = null;
      addPageWith(p.mmW, p.mmH, (d) => { d.addImage(p.url, 'JPEG', 0, 0, p.mmW, p.mmH); });
    };
    for (let i = 0; i < count; i++) {
      const c = await getCanvasAt(i); if (!c) continue;
      const cw = Math.max(1, c.width), ch = Math.max(1, c.height), ratio = cw / ch;
      const isA4Port = ratio >= 0.64 && ratio <= 0.77;
      const mmW = isA4Port ? 210 : Math.max(10, (cw / dpi) * 25.4);
      const mmH = isA4Port ? 297 : Math.max(10, (ch / dpi) * 25.4);
      const url = c.toDataURL('image/jpeg', 0.96); c.width = 0; c.height = 0;
      if (cw > ch) {
        if (!pendingLand) { pendingLand = { url, mmW, mmH }; }
        else {
          const p1 = pendingLand; pendingLand = null;
          const pageW = Math.max(p1.mmW, mmW);
          const h1 = p1.mmH * (pageW / p1.mmW), h2 = mmH * (pageW / mmW);
          const gap = Math.max(1.5, Math.min(4, pageW * 0.018));
          addPageWith(pageW, h1 + gap + h2, (d) => {
            d.addImage(p1.url, 'JPEG', 0, 0, pageW, h1);
            d.addImage(url, 'JPEG', 0, h1 + gap, pageW, h2);
          });
        }
      } else {
        flushPendingLand();
        if (isA4Port) {
          const fitS = Math.min(210 / cw, 297 / ch), dw = cw * fitS, dh = ch * fitS;
          addPageWith(210, 297, (d) => { d.addImage(url, 'JPEG', (210 - dw) * 0.5, (297 - dh) * 0.5, dw, dh); });
        } else {
          addPageWith(mmW, mmH, (d) => { d.addImage(url, 'JPEG', 0, 0, mmW, mmH); });
        }
      }
    }
    flushPendingLand();
    return doc ? doc.output('blob') : null;
  }

  function toGifBlob(canvases, delayMs) {
    const w = canvases[0].width, h = canvases[0].height;
    return window.SimpleGifEncoder.encode(canvases.map((c) => c.getContext('2d').getImageData(0, 0, w, h)), w, h, delayMs);
  }
  function toGifBlobFromFrames(frames, w, h, delayMs) { return window.SimpleGifEncoder.encode(frames, w, h, delayMs); }
  async function toZipBlob(fileList) {
    const entries = {};
    for (let i = 0; i < fileList.length; i++) entries[fileList[i].name] = new Uint8Array(await fileList[i].blob.arrayBuffer());
    return new Blob([window.fflate.zipSync(entries, { level: 1 })], { type: 'application/zip' });
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B\uFFFE\uFFFF]/g, '')
      .replace(/[&<>"']/g, (ch) => (ch === '&' ? '&amp;' : (ch === '<' ? '&lt;' : (ch === '>' ? '&gt;' : (ch === '"' ? '&quot;' : '&apos;')))));
  }
  function safeFontName(f, fb) {
    const clean = String(f || '').split(',')[0].replace(/['"\x00-\x1F<>]/g, '').trim().slice(0, 64);
    return clean || fb || 'Noto Sans KR';
  }
  function u8Str(s) { return new TextEncoder().encode(String(s || '')); }
  const hex6 = (s, fb) => { const m = String(s || '').replace('#', '').trim(); return /^[0-9a-f]{6}$/i.test(m) ? m.toUpperCase() : (fb || '111827'); };
  const cleanDocRuns = (runs) => {
    const out = [];
    (Array.isArray(runs) ? runs : []).forEach((r) => {
      if (!r) return;
      const t = String(r.text == null ? '' : r.text).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B\uFFFE\uFFFF]/g, '').replace(/\r\n?/g, '\n');
      if (t.length > 0) out.push(Object.assign({}, r, { text: t }));
    });
    while (out.length) {
      const last = out[out.length - 1], trimmed = last.text.replace(/\n+$/, '');
      if (trimmed.length === 0) out.pop();
      else { last.text = trimmed; break; }
    }
    return out;
  };
  const splitRunLines = (runs) => {
    const lines = [[]];
    cleanDocRuns(runs).forEach((r) => {
      const parts = r.text.split('\n');
      parts.forEach((pt, pi) => { if (pi > 0) lines.push([]); if (pt.length > 0) lines[lines.length - 1].push(Object.assign({}, r, { text: pt })); });
    });
    while (lines.length > 1 && lines[lines.length - 1].length === 0) lines.pop();
    return lines;
  };
  const calcRunPt = (r, imgMinPt, maxPt) => {
    if (r && Number(r.sizeRatio) > 0 && imgMinPt > 10) return Math.max(6, Math.min(maxPt || 96, Number(r.sizeRatio) * imgMinPt));
    return Math.max(6, Math.min(maxPt || 96, Number(r && r.sizePt) || 12));
  };
  const OOXML_GEOM = { rect: 'rect', roundRect: 'roundRect', circle: 'ellipse', triangle: 'triangle', diamond: 'diamond', pentagon: 'pentagon', hexagon: 'hexagon', star: 'star5', heart: 'heart', line: 'line', arrow: 'rightArrow', dblArrow: 'leftRightArrow' };
  async function collectHybridPages(count, getPageAt, q) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const res = await getPageAt(i); if (!res) continue;
      const c = res.canvas || res, nativeItems = Array.isArray(res.nativeItems) ? res.nativeItems : [];
      if (!c || !(c.width > 0 && c.height > 0)) continue;
      const cw = Math.max(1, c.width), ch = Math.max(1, c.height);
      const blob = await canvasToBlob(c, 'image/jpeg', q || 0.96);
      c.width = 0; c.height = 0;
      if (!blob) continue;
      list.push({ w: cw, h: ch, bytes: new Uint8Array(await blob.arrayBuffer()), nativeItems });
    }
    return list;
  }
  const XML_HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

  async function toDocxBlobSequential(count, getPageAt, opt) {
    const items = await collectHybridPages(count, getPageAt, 0.96);
    if (!items.length) return null;
    const allLand = items.every((it) => it.w > it.h);
    const pgWmm = allLand ? 297 : 210, pgHmm = allLand ? 210 : 297;
    const pgWtw = Math.round(pgWmm * 56.6929), pgHtw = Math.round(pgHmm * 56.6929);
    const pgCx = pgWmm * 36000, pgCy = pgHmm * 36000;
    const entries = {};
    entries['[Content_Types].xml'] = u8Str(XML_HDR + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    entries['_rels/.rels'] = u8Str(XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    entries['docProps/core.xml'] = u8Str(XML_HDR + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + xmlEsc((opt && opt.title) || 'PicBox Document') + '</dc:title><dc:creator>PicBox</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString() + '</dcterms:created></cp:coreProperties>');
    const rels = [], body = []; let docPrSeq = 1;
    const mkWRuns = (runs, align, imgMinPt) => {
      const lines = splitRunLines(runs);
      const defJc = align === 'left' ? 'left' : (align === 'right' ? 'right' : 'center');
      const renderRun = (r) => {
        const sz = Math.max(12, Math.min(192, Math.round(calcRunPt(r, imgMinPt, 96) * 2)));
        const f = xmlEsc(safeFontName(r.fontFamily, 'Noto Sans KR')), col = hex6(r.color, '111827');
        return '<w:r><w:rPr><w:rFonts w:ascii="' + f + '" w:hAnsi="' + f + '" w:eastAsia="' + f + '"/><w:color w:val="' + col + '"/><w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>' + (r.bold ? '<w:b/>' : '') + ((r.underline && r.underline !== 'none') ? '<w:u w:val="single"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xmlEsc(r.text) + '</w:t></w:r>';
      };
      const groups = [];
      lines.forEach((ln) => {
        const al = (ln[0] && ln[0].align) || defJc;
        const jc = al === 'left' ? 'left' : (al === 'right' ? 'right' : 'center');
        if (!groups.length || groups[groups.length - 1].jc !== jc) groups.push({ jc, lns: [ln] });
        else groups[groups.length - 1].lns.push(ln);
      });
      return groups.map((g) => {
        const inner = g.lns.map((ln, li) => (li > 0 ? '<w:r><w:br/></w:r>' : '') + ln.map(renderRun).join('')).join('');
        return '<w:p><w:pPr><w:jc w:val="' + g.jc + '"/><w:spacing w:before="0" w:after="0"/></w:pPr>' + inner + '</w:p>';
      }).join('');
    };
    items.forEach((it, idx) => {
      const n = idx + 1, rid = 'rId' + n, fname = 'image' + n + '.jpg';
      entries['word/media/' + fname] = [it.bytes, { level: 0 }];
      rels.push('<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + fname + '"/>');
      const sc = Math.min(pgCx / it.w, pgCy / it.h);
      const imgCx = Math.max(36000, Math.round(it.w * sc)), imgCy = Math.max(36000, Math.round(it.h * sc));
      const imgOx = Math.round((pgCx - imgCx) * 0.5), imgOy = Math.round((pgCy - imgCy) * 0.5);
      const imgMinPt = Math.min(imgCx, imgCy) / 12700;
      const bgId = docPrSeq++;
      let pXml = '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' + imgOx + '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' + imgOy + '</wp:posOffset></wp:positionV><wp:extent cx="' + imgCx + '" cy="' + imgCy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="' + bgId + '" name="BG ' + n + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + bgId + '" name="' + fname + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + imgCx + '" cy="' + imgCy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>';
      (it.nativeItems || []).forEach((ni, niIdx) => {
        const sid = docPrSeq++, cx = Math.max(72000, Math.round((ni.wN || 0.2) * imgCx)), cy = Math.max(36000, Math.round((ni.hN || 0.08) * imgCy));
        const ox = imgOx + Math.round((ni.x || 0.5) * imgCx - cx * 0.5), oy = imgOy + Math.round((ni.y || 0.5) * imgCy - cy * 0.5);
        const rotAttr = ni.rot ? (' rot="' + Math.round(ni.rot * 60000) + '"') : '';
        if (ni.kind === 'text') {
          const hasBox = ni.bgStyle === 'rectBg' || ni.bgStyle === 'roundBg' || ni.bgStyle === 'pill';
          const fillXml = hasBox ? ('<a:solidFill><a:srgbClr val="' + hex6(ni.bgColor, 'FFFFFF') + '"><a:alpha val="' + Math.round(Math.max(0, Math.min(100, ni.bgOpacity != null ? ni.bgOpacity : 85)) * 1000) + '"/></a:srgbClr></a:solidFill>') : '<a:noFill/>';
          const geom = (ni.bgStyle === 'roundBg' || ni.bgStyle === 'pill') ? 'roundRect' : 'rect';
          pXml += '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' + (10 + niIdx) + '" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' + ox + '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' + oy + '</wp:posOffset></wp:positionV><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="' + sid + '" name="Text ' + sid + '"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm' + rotAttr + '><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + '<a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent>' + mkWRuns(ni.runs, ni.align, imgMinPt) + '</w:txbxContent></wps:txbx><wps:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" wrap="square"/></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>';
        } else if (ni.kind === 'shape') {
          const geom = OOXML_GEOM[ni.shape] || 'rect', col = hex6(ni.color, 'EF4444'), lwE = Math.round((ni.strokeWidthPt || 2) * 12700);
          const fillXml = (ni.fill && ni.shape !== 'line') ? ('<a:solidFill><a:srgbClr val="' + col + '"/></a:solidFill>') : '<a:noFill/>';
          const lnXml = (ni.fill && ni.shape !== 'line') ? '<a:ln><a:noFill/></a:ln>' : ('<a:ln w="' + lwE + '"><a:solidFill><a:srgbClr val="' + col + '"/></a:solidFill></a:ln>');
          const tbXml = (ni.innerRuns && ni.innerRuns.length) ? ('<wps:txbx><w:txbxContent>' + mkWRuns(ni.innerRuns, 'center', imgMinPt) + '</w:txbxContent></wps:txbx>') : '';
          pXml += '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' + (10 + niIdx) + '" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' + ox + '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' + oy + '</wp:posOffset></wp:positionV><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="' + sid + '" name="Shape ' + sid + '"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm' + rotAttr + '><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + lnXml + '</wps:spPr>' + tbXml + '<wps:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" wrap="square"/></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>';
        }
      });
      body.push('<w:p><w:pPr>' + (idx > 0 ? '<w:pageBreakBefore/>' : '') + '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>' + pXml + '</w:p>');
    });
    entries['word/_rels/document.xml.rels'] = u8Str(XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels.join('') + '</Relationships>');
    const sect = '<w:sectPr><w:pgSz w:w="' + pgWtw + '" w:h="' + pgHtw + '"' + (allLand ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
    entries['word/document.xml'] = u8Str(XML_HDR + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><w:body>' + body.join('') + sect + '</w:body></w:document>');
    return new Blob([window.fflate.zipSync(entries, { level: 1 })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  async function toHwpxBlobSequential(count, getPageAt, opt) {
    const items = await collectHybridPages(count, getPageAt, 0.96);
    if (!items.length) return null;
    const allLand = items.every((it) => it.w > it.h);
    const pgWmm = allLand ? 297 : 210, pgHmm = allLand ? 210 : 297, HWP = 283.465;
    const pgW = Math.round(pgWmm * HWP), pgH = Math.round(pgHmm * HWP);
    const entries = {};
    entries['mimetype'] = [u8Str('application/hwp+zip'), { level: 0 }];
    entries['version.xml'] = u8Str(XML_HDR + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="11, 0, 0, 2129 WIN32LEWindows_8"/>');
    const manifestItems = ['<opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>', '<opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>'];
    const HWP_LANGS = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];
    const fontList = ['함초롬돋움'];
    const fontMap = new Map([['함초롬돋움', 0]]);
    const getFontId = (fam) => {
      const nm = safeFontName(fam, '함초롬돋움');
      if (fontMap.has(nm)) return fontMap.get(nm);
      const id = fontList.length; fontList.push(nm); fontMap.set(nm, id); return id;
    };
    const mkCharPrXml = (id, ht, col, fid, bld, ul) =>
      '<hh:charPr id="' + id + '" height="' + ht + '" textColor="' + col + '" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">' +
      '<hh:fontRef hangul="' + fid + '" latin="' + fid + '" hanja="' + fid + '" japanese="' + fid + '" other="' + fid + '" symbol="' + fid + '" user="' + fid + '"/>' +
      '<hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>' +
      '<hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>' +
      '<hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>' +
      '<hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>' +
      (bld ? '<hh:bold/>' : '') +
      (ul ? '<hh:underline type="BOTTOM" shape="SOLID" color="' + col + '"/>' : '') +
      '</hh:charPr>';
    const charProps = [mkCharPrXml(0, 100, '#000000', 0, 0, 0)];
    const charMap = new Map();
    const getCharPrId = (r, imgMinPt) => {
      const ht = Math.max(400, Math.min(9600, Math.round(calcRunPt(r, imgMinPt, 96) * 100)));
      const col = '#' + hex6(r.color, '111827'), fid = getFontId(r.fontFamily), bld = r.bold ? 1 : 0, ul = (r.underline && r.underline !== 'none') ? 1 : 0;
      const key = ht + '|' + col + '|' + fid + '|' + bld + '|' + ul;
      if (charMap.has(key)) return charMap.get(key);
      const id = charProps.length;
      charProps.push(mkCharPrXml(id, ht, col, fid, bld, ul));
      charMap.set(key, id); return id;
    };
    const paraProps = [];
    const paraMap = new Map();
    const getParaPrId = (align, lhPct) => {
      const hz = align === 'left' ? 'LEFT' : (align === 'right' ? 'RIGHT' : 'CENTER');
      const pct = Math.max(80, Math.min(300, Math.round(Number(lhPct) || 160)));
      const key = hz + '|' + pct;
      if (paraMap.has(key)) return paraMap.get(key);
      const id = paraProps.length;
      paraProps.push('<hh:paraPr id="' + id + '" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="0" suppressLineNumbers="0" checked="0"><hh:align horizontal="' + hz + '" vertical="BASELINE"/><hh:margin><hc:intent value="0" unit="HWPUNIT"/><hc:left value="0" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="0" unit="HWPUNIT"/><hc:next value="0" unit="HWPUNIT"/></hh:margin><hh:lineSpacing type="PERCENT" value="' + pct + '" unit="HWPUNIT"/></hh:paraPr>');
      paraMap.set(key, id); return id;
    };
    getParaPrId('center', 160); getParaPrId('left', 160); getParaPrId('right', 160);
    const secParas = []; let objSeq = 3000;
    const secPr = '<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0"><hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/><hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/><hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/><hp:pagePr landscape="' + (allLand ? 'NARROWLY' : 'WIDELY') + '" width="' + pgW + '" height="' + pgH + '" gutterType="LEFT_ONLY"><hp:margin header="0" footer="0" gutter="0" left="0" right="0" top="0" bottom="0"/></hp:pagePr><hp:footNotePr/><hp:endNotePr/><hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="0" right="0" top="0" bottom="0"/></hp:pageBorderFill></hp:secPr>';
    items.forEach((it, idx) => {
      const n = idx + 1, id = 'img' + n, fname = 'BinData/image' + n + '.jpg';
      entries[fname] = [it.bytes, { level: 0 }];
      manifestItems.push('<opf:item id="' + id + '" href="' + fname + '" media-type="image/jpeg" isEmbeded="1"/>');
      const sc = Math.min(pgW / it.w, pgH / it.h);
      const cw = Math.max(283, Math.round(it.w * sc)), ch = Math.max(283, Math.round(it.h * sc));
      const imgOx = Math.round((pgW - cw) * 0.5), imgOy = Math.round((pgH - ch) * 0.5);
      const imgMinPt = Math.min(cw, ch) / 100;
      const orgW = Math.round(it.w * 75), orgH = Math.round(it.h * 75);
      let runXml = '<hp:pic id="' + (1000 + n) + '" zOrder="0" numberingType="PICTURE" textWrap="BEHIND_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (2000 + n) + '" reverse="0"><hp:offset x="0" y="0"/><hp:orgSz width="' + orgW + '" height="' + orgH + '"/><hp:curSz width="' + cw + '" height="' + ch + '"/><hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="' + Math.round(cw * 0.5) + '" centerY="' + Math.round(ch * 0.5) + '" rotateimage="1"/><hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="' + (cw / Math.max(1, orgW)).toFixed(6) + '" e2="0" e3="0" e4="0" e5="' + (ch / Math.max(1, orgH)).toFixed(6) + '" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo><hc:img binaryItemIDRef="' + id + '" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="' + orgW + '" y="0"/><hc:pt2 x="' + orgW + '" y="' + orgH + '"/><hc:pt3 x="0" y="' + orgH + '"/></hp:imgRect><hp:imgClip left="0" right="' + orgW + '" top="0" bottom="' + orgH + '"/><hp:inMargin left="0" right="0" top="0" bottom="0"/><hp:imgDim dimwidth="' + orgW + '" dimheight="' + orgH + '"/><hp:effects/><hp:sz width="' + cw + '" widthRelTo="ABSOLUTE" height="' + ch + '" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="0" allowOverlap="1" holdAnchorAndSO="0" vertRelTo="PAGE" horzRelTo="PAGE" vertAlign="TOP" horzAlign="LEFT" vertOffset="' + imgOy + '" horzOffset="' + imgOx + '"/><hp:outMargin left="0" right="0" top="0" bottom="0"/></hp:pic>';
      (it.nativeItems || []).forEach((ni, niIdx) => {
        const bw = Math.max(600, Math.round((ni.wN || 0.2) * cw)), bh = Math.max(400, Math.round((ni.hN || 0.08) * ch));
        const bx = imgOx + Math.round((ni.x || 0.5) * cw - bw * 0.5), by = imgOy + Math.round((ni.y || 0.5) * ch - bh * 0.5);
        const oid = objSeq++;
        if (ni.kind === 'text' || (ni.kind === 'shape' && (ni.shape === 'rect' || ni.shape === 'roundRect' || ni.shape === 'circle'))) {
          const rList = cleanDocRuns(ni.kind === 'text' ? ni.runs : (ni.innerRuns || []));
          const lines = splitRunLines(rList);
          const lhPct = ni.lineHeight ? Math.round(Number(ni.lineHeight) * 100) : 160;
          const defAl = ni.align || 'center';
          const groups = [];
          lines.forEach((ln) => {
            const al = (ln[0] && ln[0].align) || defAl;
            if (!groups.length || groups[groups.length - 1].al !== al) groups.push({ al, lns: [ln] });
            else groups[groups.length - 1].lns.push(ln);
          });
          const subPs = groups.map((g, gi) => {
            const ppId = getParaPrId(g.al, lhPct);
            let pRuns = '';
            g.lns.forEach((ln, li) => {
              if (li > 0) {
                const brCid = ln[0] ? getCharPrId(ln[0], imgMinPt) : 0;
                pRuns += '<hp:run charPrIDRef="' + brCid + '"><hp:t><hp:lineBreak/></hp:t></hp:run>';
              }
              ln.forEach((r) => {
                pRuns += '<hp:run charPrIDRef="' + getCharPrId(r, imgMinPt) + '"><hp:t>' + xmlEsc(r.text) + '</hp:t></hp:run>';
              });
            });
            if (!pRuns) pRuns = '<hp:run charPrIDRef="0"/>';
            return '<hp:p id="' + (oid * 10 + gi) + '" paraPrIDRef="' + ppId + '" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">' + pRuns + '</hp:p>';
          }).join('');
          const hasFill = (ni.kind === 'text' && (ni.bgStyle === 'rectBg' || ni.bgStyle === 'roundBg' || ni.bgStyle === 'pill')) || (ni.kind === 'shape' && ni.fill);
          const fillCol = ni.kind === 'text' ? ('#' + hex6(ni.bgColor, 'FFFFFF')) : ('#' + hex6(ni.color, 'EF4444'));
          const lineStyle = ni.kind === 'shape' && !ni.fill ? 'SOLID' : 'NONE';
          const fillXml = hasFill ? ('<hp:fillBrush><hc:winBrush faceColor="' + fillCol + '" hatchColor="#FFFFFF" alpha="0"/></hp:fillBrush>') : '';
          const tag = (ni.kind === 'shape' && ni.shape === 'circle') ? 'ellipse' : 'rect';
          const geomInner = tag === 'ellipse' ? ('<hc:center x="' + Math.round(bw * 0.5) + '" y="' + Math.round(bh * 0.5) + '"/><hc:ax1 x="' + bw + '" y="' + Math.round(bh * 0.5) + '"/><hc:ax2 x="' + Math.round(bw * 0.5) + '" y="' + bh + '"/>') : ('<hc:pt0 x="0" y="0"/><hc:pt1 x="' + bw + '" y="0"/><hc:pt2 x="' + bw + '" y="' + bh + '"/><hc:pt3 x="0" y="' + bh + '"/>');
          const dtXml = rList.length ? ('<hp:drawText lastWidth="' + bw + '" name="" editable="1"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">' + subPs + '</hp:subList><hp:textMargin left="0" right="0" top="0" bottom="0"/></hp:drawText>') : '';
          const rotDeg = Math.round(Number(ni.rot) || 0);
          runXml += '<hp:' + tag + ' id="' + oid + '" zOrder="' + (10 + niIdx) + '" numberingType="NONE" textWrap="IN_FRONT_OF_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (oid + 5000) + '" ratio="' + (ni.shape === 'roundRect' ? 20 : 0) + '"><hp:offset x="0" y="0"/><hp:orgSz width="' + bw + '" height="' + bh + '"/><hp:curSz width="' + bw + '" height="' + bh + '"/><hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="' + rotDeg + '" centerX="' + Math.round(bw * 0.5) + '" centerY="' + Math.round(bh * 0.5) + '" rotateimage="1"/><hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo><hp:lineShape color="#' + hex6(ni.color, '000000') + '" width="' + Math.round((ni.strokeWidthPt || 1.5) * 100) + '" style="' + lineStyle + '" endCap="ROUND" headStyle="NORMAL" tailStyle="NORMAL" headfill="1" tailfill="1" headSz="MEDIUM_MEDIUM" tailSz="MEDIUM_MEDIUM" outlineStyle="NORMAL" alpha="0"/>' + fillXml + dtXml + geomInner + '<hp:sz width="' + bw + '" widthRelTo="ABSOLUTE" height="' + bh + '" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="0" allowOverlap="1" holdAnchorAndSO="0" vertRelTo="PAGE" horzRelTo="PAGE" vertAlign="TOP" horzAlign="LEFT" vertOffset="' + by + '" horzOffset="' + bx + '"/><hp:outMargin left="0" right="0" top="0" bottom="0"/></hp:' + tag + '>';
        }
      });
      secParas.push('<hp:p id="' + n + '" paraPrIDRef="0" styleIDRef="0" pageBreak="' + (idx > 0 ? '1' : '0') + '" columnBreak="0" merged="0"><hp:run charPrIDRef="0">' + (idx === 0 ? secPr : '') + runXml + '</hp:run></hp:p>');
    });
    const fontXmlItems = fontList.map((fn, fi) => '<hh:font id="' + fi + '" face="' + xmlEsc(fn) + '" type="TTF" isEmbedded="0"/>').join('');
    const fontFacesXml = '<hh:fontfaces itemCnt="' + HWP_LANGS.length + '">' + HWP_LANGS.map((lg) => '<hh:fontface lang="' + lg + '" fontCnt="' + fontList.length + '">' + fontXmlItems + '</hh:fontface>').join('') + '</hh:fontfaces>';
    entries['META-INF/container.xml'] = u8Str(XML_HDR + '<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/></ocf:rootfiles></ocf:container>');
    entries['META-INF/manifest.xml'] = u8Str(XML_HDR + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>');
    entries['Contents/content.hpf'] = u8Str(XML_HDR + '<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:title>' + xmlEsc((opt && opt.title) || 'PicBox Document') + '</opf:title><opf:language>ko</opf:language><opf:meta name="creator" content="text">PicBox</opf:meta></opf:metadata><opf:manifest>' + manifestItems.join('') + '</opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>');
    entries['Contents/header.xml'] = u8Str(XML_HDR + '<hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" version="1.4" secCnt="1"><hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList>' + fontFacesXml + '<hh:borderFills itemCnt="1"><hh:borderFill id="1" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/><hh:leftBorder type="NONE" width="0.1 mm" color="#000000"/><hh:rightBorder type="NONE" width="0.1 mm" color="#000000"/><hh:topBorder type="NONE" width="0.1 mm" color="#000000"/><hh:bottomBorder type="NONE" width="0.1 mm" color="#000000"/></hh:borderFill></hh:borderFills><hh:charProperties itemCnt="' + charProps.length + '">' + charProps.join('') + '</hh:charProperties><hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties><hh:paraProperties itemCnt="' + paraProps.length + '">' + paraProps.join('') + '</hh:paraProperties><hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles></hh:refList></hh:head>');
    entries['Contents/section0.xml'] = u8Str(XML_HDR + '<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core">' + secParas.join('') + '</hs:sec>');
    return new Blob([window.fflate.zipSync(entries, { level: 1 })], { type: 'application/vnd.hancom.hwpx' });
  }

  async function toPptxBlobSequential(count, getPageAt, opt) {
    const items = await collectHybridPages(count, getPageAt, 0.96);
    if (!items.length) return null;
    const isPort = items[0].h > items[0].w;
    const sldCx = isPort ? 7560000 : 12192000, sldCy = isPort ? 10692000 : 6858000;
    const sldType = isPort ? 'custom' : 'screen16x9';
    const entries = {};
    const ctOverrides = [
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
      '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
      '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    ];
    const presRels = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>', '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>'];
    const sldIds = [];
    const mkPptTxBody = (runs, align, imgMinPt) => {
      const lines = splitRunLines(runs);
      const defAl = align === 'left' ? 'l' : (align === 'right' ? 'r' : 'ctr');
      const renderRun = (r) => {
        const sz = Math.max(600, Math.min(9600, Math.round(calcRunPt(r, imgMinPt, 96) * 100)));
        const f = xmlEsc(safeFontName(r.fontFamily, 'Noto Sans KR')), col = hex6(r.color, '111827');
        return '<a:r><a:rPr lang="ko-KR" sz="' + sz + '"' + (r.bold ? ' b="1"' : '') + ((r.underline && r.underline !== 'none') ? ' u="sng"' : '') + '><a:solidFill><a:srgbClr val="' + col + '"/></a:solidFill><a:latin typeface="' + f + '"/><a:ea typeface="' + f + '"/></a:rPr><a:t>' + xmlEsc(r.text) + '</a:t></a:r>';
      };
      const groups = [];
      lines.forEach((ln) => {
        const raw = (ln[0] && ln[0].align) || align || 'center';
        const algn = raw === 'left' ? 'l' : (raw === 'right' ? 'r' : defAl);
        if (!groups.length || groups[groups.length - 1].algn !== algn) groups.push({ algn, lns: [ln] });
        else groups[groups.length - 1].lns.push(ln);
      });
      return '<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/>' + groups.map((g) => '<a:p><a:pPr algn="' + g.algn + '"/>' + g.lns.map((ln, li) => (li > 0 ? '<a:br/>' : '') + ln.map(renderRun).join('')).join('') + '</a:p>').join('') + '</p:txBody>';
    };
    items.forEach((it, idx) => {
      const n = idx + 1, rid = 'rId' + (n + 2), mediaName = 'image' + n + '.jpg';
      entries['ppt/media/' + mediaName] = [it.bytes, { level: 0 }];
      ctOverrides.push('<Override PartName="/ppt/slides/slide' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>');
      presRels.push('<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + n + '.xml"/>');
      sldIds.push('<p:sldId id="' + (255 + n) + '" r:id="' + rid + '"/>');
      const sc = Math.min(sldCx / it.w, sldCy / it.h);
      const imgCx = Math.max(36000, Math.round(it.w * sc)), imgCy = Math.max(36000, Math.round(it.h * sc));
      const imgOx = Math.round((sldCx - imgCx) * 0.5), imgOy = Math.round((sldCy - imgCy) * 0.5);
      const imgMinPt = Math.min(imgCx, imgCy) / 12700;
      let spSeq = 10, extraXml = '';
      (it.nativeItems || []).forEach((ni) => {
        const sid = spSeq++, cx = Math.max(72000, Math.round((ni.wN || 0.2) * imgCx)), cy = Math.max(36000, Math.round((ni.hN || 0.08) * imgCy));
        const ox = imgOx + Math.round((ni.x || 0.5) * imgCx - cx * 0.5), oy = imgOy + Math.round((ni.y || 0.5) * imgCy - cy * 0.5);
        const rotAttr = ni.rot ? (' rot="' + Math.round(ni.rot * 60000) + '"') : '';
        if (ni.kind === 'text') {
          const hasBox = ni.bgStyle === 'rectBg' || ni.bgStyle === 'roundBg' || ni.bgStyle === 'pill';
          const fillXml = hasBox ? ('<a:solidFill><a:srgbClr val="' + hex6(ni.bgColor, 'FFFFFF') + '"><a:alpha val="' + Math.round(Math.max(0, Math.min(100, ni.bgOpacity != null ? ni.bgOpacity : 85)) * 1000) + '"/></a:srgbClr></a:solidFill>') : '<a:noFill/>';
          const geom = (ni.bgStyle === 'roundBg' || ni.bgStyle === 'pill') ? 'roundRect' : 'rect';
          extraXml += '<p:sp><p:nvSpPr><p:cNvPr id="' + sid + '" name="Text ' + sid + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm' + rotAttr + '><a:off x="' + ox + '" y="' + oy + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + '<a:ln><a:noFill/></a:ln></p:spPr>' + mkPptTxBody(ni.runs, ni.align, imgMinPt) + '</p:sp>';
        } else if (ni.kind === 'shape') {
          const geom = OOXML_GEOM[ni.shape] || 'rect', col = hex6(ni.color, 'EF4444'), lwE = Math.round((ni.strokeWidthPt || 2) * 12700);
          const fillXml = (ni.fill && ni.shape !== 'line') ? ('<a:solidFill><a:srgbClr val="' + col + '"/></a:solidFill>') : '<a:noFill/>';
          const lnXml = (ni.fill && ni.shape !== 'line') ? '<a:ln><a:noFill/></a:ln>' : ('<a:ln w="' + lwE + '"><a:solidFill><a:srgbClr val="' + col + '"/></a:solidFill></a:ln>');
          extraXml += '<p:sp><p:nvSpPr><p:cNvPr id="' + sid + '" name="Shape ' + sid + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm' + rotAttr + '><a:off x="' + ox + '" y="' + oy + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + lnXml + '</p:spPr>' + ((ni.innerRuns && ni.innerRuns.length) ? mkPptTxBody(ni.innerRuns, 'center', imgMinPt) : '') + '</p:sp>';
        }
      });
      entries['ppt/slides/_rels/slide' + n + '.xml.rels'] = u8Str(XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + mediaName + '"/></Relationships>');
      entries['ppt/slides/slide' + n + '.xml'] = u8Str(XML_HDR + '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:pic><p:nvPicPr><p:cNvPr id="2" name="BG ' + n + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="' + imgOx + '" y="' + imgOy + '"/><a:ext cx="' + imgCx + '" cy="' + imgCy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>' + extraXml + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>');
    });
    entries['[Content_Types].xml'] = u8Str(XML_HDR + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>' + ctOverrides.join('') + '</Types>');
    entries['_rels/.rels'] = u8Str(XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    entries['docProps/core.xml'] = u8Str(XML_HDR + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + xmlEsc((opt && opt.title) || 'PicBox Presentation') + '</dc:title><dc:creator>PicBox</dc:creator></cp:coreProperties>');
    entries['ppt/_rels/presentation.xml.rels'] = u8Str(XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + presRels.join('') + '</Relationships>');
    entries['ppt/presentation.xml'] = u8Str(XML_HDR + '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + sldIds.join('') + '</p:sldIdLst><p:sldSz cx="' + sldCx + '" cy="' + sldCy + '" type="' + sldType + '"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    entries['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = u8Str(XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>');
    entries['ppt/slideMasters/slideMaster1.xml'] = u8Str(XML_HDR + '<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>');
    entries['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = u8Str(XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>');
    entries['ppt/slideLayouts/slideLayout1.xml'] = u8Str(XML_HDR + '<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>');
    entries['ppt/theme/theme1.xml'] = u8Str(XML_HDR + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PicBox"><a:themeElements><a:clrScheme name="PicBox"><a:dk1><a:srgbClr val="111827"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="334155"/></a:dk2><a:lt2><a:srgbClr val="F8FAFC"/></a:lt2><a:accent1><a:srgbClr val="1D4ED8"/></a:accent1><a:accent2><a:srgbClr val="0EA5E9"/></a:accent2><a:accent3><a:srgbClr val="10B981"/></a:accent3><a:accent4><a:srgbClr val="F59E0B"/></a:accent4><a:accent5><a:srgbClr val="EF4444"/></a:accent5><a:accent6><a:srgbClr val="7C3AED"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme><a:fontScheme name="PicBox"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="PicBox"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>');
    return new Blob([window.fflate.zipSync(entries, { level: 1 })], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  }

  return {
    MOBILE_LIMITS, detectDeviceProfile, calcMobileLimits, loadSafeImage, loadLazyMeta, ensurePhotoDecoded,
    renderPhotoCanvas, toRasterBlob, toPdfBlob, toPdfBlobSequential, toSmartPhotoPdfSequential, toDocxBlobSequential, toHwpxBlobSequential, toPptxBlobSequential, toGifBlob, toGifBlobFromFrames, toZipBlob
  };
})();