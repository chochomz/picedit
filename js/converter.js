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

  return {
    MOBILE_LIMITS, detectDeviceProfile, calcMobileLimits, loadSafeImage, loadLazyMeta, ensurePhotoDecoded,
    renderPhotoCanvas, toRasterBlob, toPdfBlob, toPdfBlobSequential, toSmartPhotoPdfSequential, toGifBlob, toGifBlobFromFrames, toZipBlob
  };
})();