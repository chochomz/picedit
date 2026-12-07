window.CropSnapEngine = (function () {
  let cropper = null, snapEnabled = true, guideMode = 'face', isSnapping = false, baseZoom = 1, onChangeCb = null, svgEl = null;
  const SNAP_PX = 6;
  function buildSvg(mode) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'snap-svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
    const line = (x1, y1, x2, y2, id) => {
      const el = document.createElementNS(ns, 'line');
      el.setAttribute('x1', x1); el.setAttribute('y1', y1); el.setAttribute('x2', x2); el.setAttribute('y2', y2);
      el.setAttribute('class', 'guide-line'); if (id) el.dataset.snap = id; svg.appendChild(el);
    };
    line(50, 0, 50, 100, 'cx'); line(0, 50, 100, 50, 'cy');
    if (mode === 'face') {
      line(0, 10, 100, 10, 'top'); line(0, 44, 100, 44, 'eye'); line(0, 85.5, 100, 85.5, 'chin');
      const oval = document.createElementNS(ns, 'ellipse');
      oval.setAttribute('cx', '50'); oval.setAttribute('cy', '48'); oval.setAttribute('rx', '27'); oval.setAttribute('ry', '37.5');
      oval.setAttribute('class', 'guide-face'); svg.appendChild(oval);
    } else {
      line(33.33, 0, 33.33, 100); line(66.66, 0, 66.66, 100); line(0, 33.33, 100, 33.33); line(0, 66.66, 100, 66.66);
    }
    return svg;
  }
  function mountSvg() {
    const box = document.querySelector('#cropStage .cropper-crop-box'); if (!box) return;
    if (svgEl) svgEl.remove(); svgEl = buildSvg(guideMode); box.appendChild(svgEl);
  }
  function markSnap(ids) {
    if (!svgEl) return;
    svgEl.querySelectorAll('.guide-line').forEach((el) => el.classList.toggle('snapped', ids.includes(el.dataset.snap)));
  }
  function applyMagneticSnap() {
    if (!cropper || !snapEnabled || isSnapping) { markSnap([]); return; }
    const cv = cropper.getCanvasData(), cb = cropper.getCropBoxData(); if (!cv || !cb || !cb.width) return;
    let newLeft = cv.left, newTop = cv.top; const snapped = [];
    const cvCx = cv.left + cv.width / 2, cbCx = cb.left + cb.width / 2, cvCy = cv.top + cv.height / 2, cbCy = cb.top + cb.height / 2;
    if (Math.abs(cvCx - cbCx) <= SNAP_PX) { newLeft = cbCx - cv.width / 2; snapped.push('cx'); }
    else if (Math.abs(cv.left - cb.left) <= SNAP_PX) newLeft = cb.left;
    else if (Math.abs((cv.left + cv.width) - (cb.left + cb.width)) <= SNAP_PX) newLeft = cb.left + cb.width - cv.width;
    if (Math.abs(cvCy - cbCy) <= SNAP_PX) { newTop = cbCy - cv.height / 2; snapped.push('cy'); }
    else if (Math.abs(cv.top - cb.top) <= SNAP_PX) newTop = cb.top;
    else if (Math.abs((cv.top + cv.height) - (cb.top + cb.height)) <= SNAP_PX) newTop = cb.top + cb.height - cv.height;
    markSnap(snapped);
    if (Math.abs(newLeft - cv.left) > 0.3 || Math.abs(newTop - cv.top) > 0.3) {
      isSnapping = true; cropper.setCanvasData({ left: newLeft, top: newTop });
      if (snapped.length && navigator.vibrate) navigator.vibrate(6);
      setTimeout(() => { isSnapping = false; }, 16);
    }
  }
  function init(imgEl, aspectRatio, savedData, onChange) {
    destroy(); onChangeCb = onChange;
    cropper = new Cropper(imgEl, {
      aspectRatio: aspectRatio || NaN, viewMode: 0, dragMode: 'move', autoCropArea: 0.88,
      restore: false, guides: false, center: false, highlight: false, background: true,
      cropBoxMovable: false, cropBoxResizable: !aspectRatio, toggleDragModeOnDblclick: false,
      ready() {
        const imgData = cropper.getImageData(); baseZoom = imgData.width / imgData.naturalWidth;
        if (savedData) cropper.setData(savedData);
        mountSvg(); if (onChangeCb) onChangeCb(true);
      },
      cropmove() { applyMagneticSnap(); },
      cropend() { applyMagneticSnap(); if (onChangeCb) onChangeCb(false); },
      zoom(e) {
        const ratio = e.detail.ratio / (baseZoom || 1);
        if (ratio < 0.2 || ratio > 4) { e.preventDefault(); return; }
        setTimeout(() => { if (onChangeCb) onChangeCb(false); }, 30);
      }
    });
  }
  function destroy() { if (cropper) { cropper.destroy(); cropper = null; } svgEl = null; }
  return {
    init, destroy, getInstance: () => cropper, getBaseZoom: () => baseZoom,
    setAspectRatio(ratio) { if (!cropper) return; cropper.setAspectRatio(ratio || NaN); setTimeout(() => { mountSvg(); if (onChangeCb) onChangeCb(false); }, 30); },
    setGuideMode(mode) { guideMode = mode; mountSvg(); }, getGuideMode: () => guideMode,
    setSnap(on) { snapEnabled = on; if (!on) markSnap([]); }, getSnap: () => snapEnabled,
    setZoomRel(mult) { if (!cropper) return; cropper.zoomTo(baseZoom * mult); if (onChangeCb) onChangeCb(false); },
    setRotate(deg) { if (!cropper) return deg; let t = (snapEnabled && Math.abs(deg) <= 1.0) ? 0 : deg; cropper.rotateTo(t); if (onChangeCb) onChangeCb(false); return t; },
    reset() { if (!cropper) return; cropper.reset(); markSnap([]); if (onChangeCb) onChangeCb(true); },
    getData() { return cropper ? cropper.getData(true) : null; },
    renderCanvas(width, height, fillWhite) {
      if (!cropper) return null;
      return cropper.getCroppedCanvas({ width, height, fillColor: fillWhite ? '#ffffff' : 'transparent', imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
    }
  };
})();