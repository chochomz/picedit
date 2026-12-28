/* =========================================================================
 * PicBox v2.6.1 · On-Device IndexedDB Work Preset DB (js/preset-db.js)
 * - Stores up to 5 complete editable 04 works (baseBlob, overlays, borders,
 *   filters, drawOps, embedded assetBlobs, 4:3 thumbnail Blob)
 * - Zero external server DB · Survives refresh / cache clear / logout
 * ========================================================================= */
window.PresetDB = (function () {
  const DB_NAME = 'picbox_work_presets_v1';
  const DB_VER = 1;
  const STORE_NAME = 'slots';
  const MAX_SLOTS = 5;
  const MAX_BASE_SIDE = 1600;
  const ASSET_PREFIX = '__idb_asset__:';
  const META_CACHE_KEY = 'picbox_work_meta_v1';
  const SAFE_DATA_IMG_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

  let dbPromise = null;
  const thumbUrlMap = new Map();

  function blobToDataUrl(blob) {
    if (!(blob instanceof Blob)) return Promise.resolve('');
    return new Promise((res) => {
      try {
        const fr = new FileReader();
        fr.onload = () => { const s = typeof fr.result === 'string' ? fr.result : ''; res(SAFE_DATA_IMG_RE.test(s) ? s : ''); };
        fr.onerror = () => res('');
        fr.readAsDataURL(blob);
      } catch (_) { res(''); }
    });
  }
  function readMetaCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(META_CACHE_KEY) || 'null');
      if (!Array.isArray(raw) || raw.length !== MAX_SLOTS) return null;
      return raw.map((r, i) => {
        if (!r || typeof r !== 'object') return null;
        const tu = (typeof r.thumbUrl === 'string' && SAFE_DATA_IMG_RE.test(r.thumbUrl)) ? r.thumbUrl : '';
        return { slot: i, name: String(r.name || ('내작품' + (i + 1))).slice(0, 24), w: Number(r.w) || 1080, h: Number(r.h) || 1080, updatedAt: Number(r.updatedAt) || 0, sizeBytes: Number(r.sizeBytes) || 0, thumbUrl: tu };
      });
    } catch (_) { return null; }
  }
  function writeMetaCache(arr) {
    if (!Array.isArray(arr) || arr.length !== MAX_SLOTS) return;
    try { localStorage.setItem(META_CACHE_KEY, JSON.stringify(arr)); } catch (_) {}
  }
  function listFast() { return readMetaCache(); }
  function warmUp() { openDB().catch(() => {}); }

  function validSlot(slot) {
    const n = Number(slot);
    return Number.isInteger(n) && n >= 0 && n < MAX_SLOTS ? n : -1;
  }

  function isSafeAssetUrl(u) {
    return typeof u === 'string' && /^(blob:|data:image\/)/i.test(u.trim());
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('NO_IDB'));
    }
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => { try { db.close(); } catch (_) {} dbPromise = null; };
          resolve(db);
        };
        req.onerror = () => { dbPromise = null; reject(req.error || new Error('IDB_OPEN_FAIL')); };
        req.onblocked = () => { dbPromise = null; reject(new Error('IDB_BLOCKED')); };
      } catch (e) {
        dbPromise = null;
        reject(e);
      }
    });
    return dbPromise;
  }

  function canvasToBlob(c, mime, q) {
    return new Promise((res) => {
      if (!c || !c.toBlob) { res(null); return; }
      c.toBlob((b) => res(b || null), mime || 'image/jpeg', q != null ? q : 0.9);
    });
  }

  async function encodeCanvasScaled(srcCanvas, maxSide, mime, q, fillWhite) {
    if (!srcCanvas || !(srcCanvas.width > 0 && srcCanvas.height > 0)) return null;
    const sc = Math.min(1, maxSide / Math.max(srcCanvas.width, srcCanvas.height));
    const tw = Math.max(16, Math.round(srcCanvas.width * sc));
    const th = Math.max(16, Math.round(srcCanvas.height * sc));
    const c = document.createElement('canvas'); c.width = tw; c.height = th;
    try {
      const ctx = c.getContext('2d');
      if (fillWhite) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, tw, th); }
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(srcCanvas, 0, 0, tw, th);
      return await canvasToBlob(c, mime, q);
    } finally {
      c.width = 0; c.height = 0;
    }
  }

  async function makeThumb4x3(srcCanvas) {
    const tw = 200, th = 150;
    const c = document.createElement('canvas'); c.width = tw; c.height = th;
    try {
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, tw, th);
      if (srcCanvas && srcCanvas.width > 0 && srcCanvas.height > 0) {
        const sr = srcCanvas.width / Math.max(1, srcCanvas.height), dr = tw / th;
        let sx = 0, sy = 0, sw = srcCanvas.width, sh = srcCanvas.height;
        if (sr > dr) { sw = sh * dr; sx = (srcCanvas.width - sw) * 0.5; }
        else { sh = sw / dr; sy = (srcCanvas.height - sh) * 0.5; }
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, tw, th);
      }
      return await canvasToBlob(c, 'image/jpeg', 0.80);
    } finally {
      c.width = 0; c.height = 0;
    }
  }

  async function urlToBlobSafe(url) {
    if (!isSafeAssetUrl(url)) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const b = await res.blob();
      return (b && b.size > 0 && /^image\//i.test(b.type || 'image/jpeg')) ? b : null;
    } catch (_) {
      return null;
    }
  }

  function safeCloneJson(obj, fallback) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (_) { return fallback; }
  }

  async function packAssets(overlays, filterCfg) {
    const assetBlobs = {};
    const urlToKey = new Map();
    let seq = 0;

    const packOne = async (u) => {
      if (!u || typeof u !== 'string') return '';
      if (u.startsWith(ASSET_PREFIX)) return u;
      if (!isSafeAssetUrl(u)) return '';
      if (urlToKey.has(u)) return urlToKey.get(u);
      const blob = await urlToBlobSafe(u);
      if (!blob) return '';
      const key = 'k' + (++seq);
      assetBlobs[key] = blob;
      const token = ASSET_PREFIX + key;
      urlToKey.set(u, token);
      return token;
    };

    const ovList = safeCloneJson(Array.isArray(overlays) ? overlays : [], []);
    for (let i = 0; i < ovList.length; i++) {
      const it = ovList[i];
      if (!it || typeof it !== 'object') continue;
      if (it.imgUrl) it.imgUrl = await packOne(it.imgUrl);
      if (it.fillImgUrl) it.fillImgUrl = await packOne(it.fillImgUrl);
    }

    const flt = safeCloneJson(filterCfg || {}, {});
    if (flt && flt.fx && flt.fx.doubleExpUrl) {
      flt.fx.doubleExpUrl = await packOne(flt.fx.doubleExpUrl);
    }
    return { overlays: ovList, filterCfg: flt, assetBlobs };
  }

  function hydrateAssets(overlays, filterCfg, assetBlobs) {
    const keyToUrl = new Map();
    const blobs = (assetBlobs && typeof assetBlobs === 'object') ? assetBlobs : {};
    const getUrl = (val) => {
      if (!val || typeof val !== 'string') return '';
      if (!val.startsWith(ASSET_PREFIX)) return isSafeAssetUrl(val) ? val : '';
      const key = val.slice(ASSET_PREFIX.length);
      if (keyToUrl.has(key)) return keyToUrl.get(key);
      const b = blobs[key];
      if (!(b instanceof Blob)) return '';
      const u = URL.createObjectURL(b);
      keyToUrl.set(key, u);
      return u;
    };

    const ovList = safeCloneJson(Array.isArray(overlays) ? overlays : [], []);
    for (let i = 0; i < ovList.length; i++) {
      const it = ovList[i];
      if (!it || typeof it !== 'object') continue;
      if (it.imgUrl) it.imgUrl = getUrl(it.imgUrl);
      if (it.fillImgUrl) it.fillImgUrl = getUrl(it.fillImgUrl);
    }

    const flt = safeCloneJson(filterCfg || {}, {});
    if (flt && flt.fx && flt.fx.doubleExpUrl) {
      flt.fx.doubleExpUrl = getUrl(flt.fx.doubleExpUrl);
    }
    return { overlays: ovList, filterCfg: flt, urls: Array.from(keyToUrl.values()) };
  }

  function setThumbCache(slot, thumbBlob) {
    const prev = thumbUrlMap.get(slot);
    if (prev) { try { URL.revokeObjectURL(prev); } catch (_) {} thumbUrlMap.delete(slot); }
    if (thumbBlob instanceof Blob) {
      const u = URL.createObjectURL(thumbBlob);
      thumbUrlMap.set(slot, u);
      return u;
    }
    return '';
  }

  function idbReq(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB_REQ_FAIL'));
    });
  }

  async function save(slot, payload) {
    const sIdx = validSlot(slot);
    if (sIdx < 0) throw new Error('INVALID_SLOT');
    if (!payload) throw new Error('EMPTY_PAYLOAD');

    const baseCanvas = payload.baseCanvas || null;
    let baseBlob = (payload.baseBlob instanceof Blob && payload.baseBlob.size > 0 && payload.baseBlob.size <= 1800000 && Math.max(payload.w || 0, payload.h || 0) <= MAX_BASE_SIDE)
      ? payload.baseBlob : await encodeCanvasScaled(baseCanvas, MAX_BASE_SIDE, 'image/jpeg', 0.90, true);
    if (!baseBlob) throw new Error('NO_BASE_IMAGE');

    const thumbBlob = await makeThumb4x3(payload.thumbCanvas || baseCanvas);
    const packed = await packAssets(payload.overlays, payload.filterCfg);
    const borderClean = safeCloneJson(payload.frameBorder || { style: 'none', color: '#ffffff', width: 12 }, { style: 'none', color: '#ffffff', width: 12 });
    const bgMeta = safeCloneJson(payload.bgMeta || null, null);

    let assetBytes = 0;
    Object.keys(packed.assetBlobs).forEach((k) => { assetBytes += (packed.assetBlobs[k] && packed.assetBlobs[k].size) || 0; });
    const sizeBytes = (baseBlob.size || 0) + ((thumbBlob && thumbBlob.size) || 0) + assetBytes;

    const record = {
      slot: sIdx,
      name: String(payload.name || ('내작품' + (sIdx + 1))).slice(0, 24),
      w: Math.max(50, Math.round(Number(payload.w) || (baseCanvas && baseCanvas.width) || 1080)),
      h: Math.max(50, Math.round(Number(payload.h) || (baseCanvas && baseCanvas.height) || 1080)),
      updatedAt: Date.now(),
      sizeBytes,
      baseBlob,
      thumbBlob,
      overlays: packed.overlays,
      frameBorder: borderClean,
      filterCfg: packed.filterCfg,
      assetBlobs: packed.assetBlobs,
      bgMeta
    };

    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    try {
      await idbReq(tx.objectStore(STORE_NAME).put(record));
    } catch (e) {
      if (e && e.name === 'QuotaExceededError') throw new Error('QUOTA_EXCEEDED');
      throw e;
    }

    const thumbUrl = setThumbCache(sIdx, thumbBlob);
    const dataThumb = await blobToDataUrl(thumbBlob);
    const meta = readMetaCache() || new Array(MAX_SLOTS).fill(null);
    meta[sIdx] = { slot: sIdx, name: record.name, w: record.w, h: record.h, updatedAt: record.updatedAt, sizeBytes, thumbUrl: dataThumb };
    writeMetaCache(meta);
    return { slot: sIdx, name: record.name, w: record.w, h: record.h, updatedAt: record.updatedAt, sizeBytes, thumbUrl: dataThumb || thumbUrl };
  }

  async function list() {
    const out = new Array(MAX_SLOTS).fill(null);
    let rows = [];
    try {
      const db = await openDB();
      const tx = db.transaction(STORE_NAME, 'readonly');
      rows = await idbReq(tx.objectStore(STORE_NAME).getAll());
    } catch (_) {
      return out;
    }
    if (!Array.isArray(rows)) return out;
    const metaOut = new Array(MAX_SLOTS).fill(null);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || validSlot(r.slot) < 0) continue;
      const dataThumb = await blobToDataUrl(r.thumbBlob);
      const u = dataThumb || setThumbCache(r.slot, r.thumbBlob);
      const item = { slot: r.slot, name: r.name || ('내작품' + (r.slot + 1)), w: r.w || 1080, h: r.h || 1080, updatedAt: r.updatedAt || 0, sizeBytes: r.sizeBytes || 0, thumbUrl: u };
      out[r.slot] = item;
      metaOut[r.slot] = Object.assign({}, item, { thumbUrl: dataThumb });
    }
    writeMetaCache(metaOut);
    return out;
  }

  async function get(slot) {
    const sIdx = validSlot(slot);
    if (sIdx < 0) return null;
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const r = await idbReq(tx.objectStore(STORE_NAME).get(sIdx));
    if (!r || !(r.baseBlob instanceof Blob)) return null;
    const hyd = hydrateAssets(r.overlays, r.filterCfg, r.assetBlobs);
    return {
      slot: sIdx,
      name: r.name || ('내작품' + (sIdx + 1)),
      w: r.w || 1080,
      h: r.h || 1080,
      updatedAt: r.updatedAt || 0,
      sizeBytes: r.sizeBytes || 0,
      baseBlob: r.baseBlob,
      overlays: hyd.overlays,
      frameBorder: safeCloneJson(r.frameBorder || { style: 'none', color: '#ffffff', width: 12 }, { style: 'none', color: '#ffffff', width: 12 }),
      filterCfg: hyd.filterCfg,
      bgMeta: safeCloneJson(r.bgMeta || null, null),
      assetUrls: hyd.urls
    };
  }

  async function remove(slot) {
    const sIdx = validSlot(slot);
    if (sIdx < 0) return false;
    setThumbCache(sIdx, null);
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await idbReq(tx.objectStore(STORE_NAME).delete(sIdx));
    const meta = readMetaCache(); if (meta) { meta[sIdx] = null; writeMetaCache(meta); }
    return true;
  }

  return { MAX_SLOTS, save, list, listFast, warmUp, get, remove };
})();
