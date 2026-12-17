window.SimpleGifEncoder = (function () {
  function quantize(rgba) {
    const step = Math.max(1, Math.floor((rgba.length / 4) / 16000)), samples = [];
    for (let i = 0; i < rgba.length; i += 4 * step) samples.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
    const boxes = [samples];
    while (boxes.length < 256) {
      let maxRange = -1, splitIdx = -1, splitCh = 0;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i]; if (b.length < 2) continue;
        let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
        for (let j = 0; j < b.length; j++) {
          const p = b[j];
          if (p[0] < rMin) rMin = p[0]; if (p[0] > rMax) rMax = p[0];
          if (p[1] < gMin) gMin = p[1]; if (p[1] > gMax) gMax = p[1];
          if (p[2] < bMin) bMin = p[2]; if (p[2] > bMax) bMax = p[2];
        }
        const rr = rMax - rMin, gr = gMax - gMin, br = bMax - bMin, m = Math.max(rr, gr, br);
        if (m > maxRange) { maxRange = m; splitIdx = i; splitCh = m === rr ? 0 : (m === gr ? 1 : 2); }
      }
      if (splitIdx === -1 || maxRange === 0) break;
      const box = boxes.splice(splitIdx, 1)[0];
      box.sort((a, b) => a[splitCh] - b[splitCh]);
      const mid = box.length >> 1;
      boxes.push(box.slice(0, mid), box.slice(mid));
    }
    const palette = new Uint8Array(256 * 3), palLen = boxes.length;
    for (let i = 0; i < palLen; i++) {
      const b = boxes[i]; let rs = 0, gs = 0, bs = 0;
      for (let j = 0; j < b.length; j++) { rs += b[j][0]; gs += b[j][1]; bs += b[j][2]; }
      const n = b.length || 1;
      palette[i * 3] = Math.round(rs / n); palette[i * 3 + 1] = Math.round(gs / n); palette[i * 3 + 2] = Math.round(bs / n);
    }
    const cache = new Int16Array(32768).fill(-1), pxCount = rgba.length / 4, indices = new Uint8Array(pxCount);
    for (let i = 0; i < pxCount; i++) {
      const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let idx = cache[key];
      if (idx === -1) {
        let best = 1e9, bestI = 0;
        for (let p = 0; p < palLen; p++) {
          const dr = r - palette[p * 3], dg = g - palette[p * 3 + 1], db = b - palette[p * 3 + 2], d = dr * dr + dg * dg + db * db;
          if (d < best) { best = d; bestI = p; if (d === 0) break; }
        }
        cache[key] = idx = bestI;
      }
      indices[i] = idx;
    }
    return { palette, indices };
  }
  function lzwEncode(indices, out) {
    const HSIZE = 5003, htab = new Int32Array(HSIZE), codetab = new Uint16Array(HSIZE), block = new Uint8Array(256);
    let bLen = 0, curAcc = 0, curBits = 0;
    const flush = () => { if (bLen > 0) { out.push(bLen); for (let i = 0; i < bLen; i++) out.push(block[i]); bLen = 0; } };
    const emit = (code, bits) => {
      curAcc |= (code << curBits); curBits += bits;
      while (curBits >= 8) { block[bLen++] = curAcc & 0xff; curAcc >>= 8; curBits -= 8; if (bLen === 255) flush(); }
    };
    out.push(8);
    const CLEAR = 256, EOI = 257; let codeSize = 9, nextCode = 258;
    htab.fill(-1); emit(CLEAR, codeSize);
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i], fcode = (prefix << 8) | k;
      let idx = ((k << 4) ^ prefix) % HSIZE, disp = idx === 0 ? 1 : HSIZE - idx, found = false;
      while (htab[idx] !== -1) {
        if (htab[idx] === fcode) { prefix = codetab[idx]; found = true; break; }
        idx -= disp; if (idx < 0) idx += HSIZE;
      }
      if (!found) {
        emit(prefix, codeSize);
        if (nextCode < 4096) { if (nextCode === (1 << codeSize)) codeSize++; htab[idx] = fcode; codetab[idx] = nextCode++; }
        else { emit(CLEAR, codeSize); htab.fill(-1); codeSize = 9; nextCode = 258; }
        prefix = k;
      }
    }
    emit(prefix, codeSize); emit(EOI, codeSize);
    if (curBits > 0) block[bLen++] = curAcc & 0xff;
    flush(); out.push(0);
  }
  function encode(frames, width, height, delayMs) {
    const out = [], push16 = (v) => { out.push(v & 0xff, (v >> 8) & 0xff); };
    [0x47, 0x49, 0x46, 0x38, 0x39, 0x61].forEach((b) => out.push(b));
    push16(width); push16(height); out.push(0x70, 0x00, 0x00);
    if (frames.length > 1) out.push(0x21, 0xff, 0x0b, 0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, 0x03, 0x01, 0x00, 0x00, 0x00);
    const delayCs = Math.max(2, Math.round((delayMs || 500) / 10));
    for (let f = 0; f < frames.length; f++) {
      const { palette, indices } = quantize(frames[f].data);
      out.push(0x21, 0xf9, 0x04, 0x04); push16(frames.length > 1 ? delayCs : 0); out.push(0x00, 0x00);
      out.push(0x2c); push16(0); push16(0); push16(width); push16(height); out.push(0x87);
      for (let i = 0; i < palette.length; i++) out.push(palette[i]);
      lzwEncode(indices, out);
    }
    out.push(0x3b);
    return new Blob([new Uint8Array(out)], { type: 'image/gif' });
  }
  return { encode };
})();