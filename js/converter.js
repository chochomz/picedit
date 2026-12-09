window.ImageConverter = (function () {
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); crcTable[n] = c >>> 0; }
  function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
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
    const m = new Uint8Array(buf.length + 21); m.set(buf.subarray(0, 33), 0); m.set(ch, 33); m.set(buf.subarray(33), 54);
    return new Blob([m], { type: 'image/png' });
  }
  const canvasToBlob = (c, t, q) => new Promise((res) => c.toBlob(res, t, q));
  async function loadSafeImage(file) {
    if (!file || file.size > MAX_FILE_BYTES) throw new Error('FILE_TOO_LARGE');
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) throw new Error('INVALID_IMAGE');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = url; });
      if (!(img.naturalWidth > 0 && img.naturalHeight > 0)) throw new Error('INVALID_IMAGE');
      if (img.naturalWidth * img.naturalHeight <= 10500000) return { url, width: img.naturalWidth, height: img.naturalHeight };
      const sc = 3000 / Math.max(img.naturalWidth, img.naturalHeight), nw = Math.round(img.naturalWidth * sc), nh = Math.round(img.naturalHeight * sc);
      const c = document.createElement('canvas'); c.width = nw; c.height = nh;
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, nw, nh);
      const blob = await canvasToBlob(c, 'image/jpeg', 0.94); c.width = 0; c.height = 0; URL.revokeObjectURL(url);
      return { url: URL.createObjectURL(blob), width: nw, height: nh };
    } catch (e) { URL.revokeObjectURL(url); throw e; }
  }
  async function renderPhotoCanvas(photo, targetW, targetH, fillWhite) {
    const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = photo.safeUrl; });
    const out = document.createElement('canvas'); out.width = targetW; out.height = targetH;
    const ctx = out.getContext('2d');
    if (fillWhite) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, targetW, targetH); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const d = photo.cropData;
    const natW = img.naturalWidth, natH = img.naturalHeight;
    if (d && d.width > 0 && d.height > 0) {
      const localCx = d.x + d.width * 0.5 - natW * 0.5;
      const localCy = d.y + d.height * 0.5 - natH * 0.5;
      ctx.save();
      ctx.translate(targetW * 0.5, targetH * 0.5);
      ctx.scale(targetW / d.width, targetH / d.height);
      if (d.rotate) ctx.rotate((d.rotate * Math.PI) / 180);
      ctx.translate(-localCx, -localCy);
      ctx.drawImage(img, -natW * 0.5, -natH * 0.5, natW, natH);
      ctx.restore();
    } else {
      const sr = natW / natH, dr = targetW / targetH;
      let sx = 0, sy = 0, sw = natW, sh = natH;
      if (sr > dr) { sw = natH * dr; sx = (natW - sw) / 2; }
      else { sh = natW / dr; sy = (natH - sh) / 2; }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
    }
    return out;
  }
  async function toRasterBlob(canvas, fmt, dpi, maxKb) {
    if (fmt === 'png') return await injectPngDpi(await canvasToBlob(canvas, 'image/png'), dpi);
    const maxBytes = maxKb > 0 ? maxKb * 1024 : 0;
    let blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    if (maxBytes && blob.size > maxBytes) {
      let lo = 0.08, hi = 0.92, best = null;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) / 2, b = await canvasToBlob(canvas, 'image/jpeg', mid);
        if (b.size <= maxBytes) { best = b; lo = mid; } else hi = mid;
      }
      blob = best || (await canvasToBlob(canvas, 'image/jpeg', 0.08));
    }
    return await injectJpegDpi(blob, dpi);
  }
  async function toPdfBlob(canvases, opt) {
    const { jsPDF } = window.jspdf, { dpi, pdfMode, mmW, mmH } = opt;
    if (pdfMode === 'a4' || pdfMode === '4x6') {
      const pageW = pdfMode === 'a4' ? 210 : 102, pageH = pdfMode === 'a4' ? 297 : 152;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [pageW, pageH] });
      const itemW = mmW || Math.min(80, (canvases[0].width / dpi) * 25.4), itemH = mmH || Math.min(100, (canvases[0].height / dpi) * 25.4);
      const margin = pdfMode === 'a4' ? 12 : 6, gap = 3;
      const cols = Math.max(1, Math.floor((pageW - margin * 2 + gap) / (itemW + gap))), rows = Math.max(1, Math.floor((pageH - margin * 2 + gap) / (itemH + gap)));
      const startX = (pageW - (cols * itemW + (cols - 1) * gap)) / 2, startY = (pageH - (rows * itemH + (rows - 1) * gap)) / 2;
      const dataUrls = canvases.map((c) => c.toDataURL('image/jpeg', 0.94));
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
      if (!doc) doc = new jsPDF({ orientation: o, unit: 'mm', format: [pw, ph] }); else doc.addPage([pw, ph], o);
      doc.addImage(c.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, pw, ph);
    }
    return doc.output('blob');
  }
  function toGifBlob(canvases, delayMs) {
    const w = canvases[0].width, h = canvases[0].height;
    return window.SimpleGifEncoder.encode(canvases.map((c) => c.getContext('2d').getImageData(0, 0, w, h)), w, h, delayMs);
  }
  async function toZipBlob(fileList) {
    const entries = {};
    for (let i = 0; i < fileList.length; i++) entries[fileList[i].name] = new Uint8Array(await fileList[i].blob.arrayBuffer());
    return new Blob([window.fflate.zipSync(entries, { level: 1 })], { type: 'application/zip' });
  }
  return { loadSafeImage, renderPhotoCanvas, toRasterBlob, toPdfBlob, toGifBlob, toZipBlob };
})();