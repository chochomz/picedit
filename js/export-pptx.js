/* =========================================================================
 * PicBox PPTX Exporter (js/export-pptx.js)
 * - PresentationML OpenXML (.pptx) · A4 세로/가로 커스텀 슬라이드 자동 설정
 * - 단위: 인치 -> EMU (1in = 25.4mm = 914400 EMU)
 * - p:spTree 내 선언 순서로 zOrder 100% 보존
 * ========================================================================= */
window.PicBoxExportPptx = (function () {
  const XML_HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const PPTX_GEOM = Object.freeze({
    rect: 'rect', roundRect: 'roundRect', circle: 'ellipse',
    triangle: 'triangle', diamond: 'diamond', pentagon: 'pentagon',
    hexagon: 'hexagon', star: 'star5', heart: 'heart',
    line: 'line', arrow: 'line', dblArrow: 'line'
  });

  function degToOoxmlRot(deg) {
    return Math.round(((((Number(deg) || 0) % 360) + 360) % 360) * 60000);
  }

  function buildPptTxBody(M, runs, align) {
    const lines = M.splitRunsToLines(runs);
    const defAl = align === 'left' ? 'l' : (align === 'right' ? 'r' : 'ctr');
    const renderRun = (r) => {
      const sz = Math.max(600, Math.min(9600, Math.round((Number(r.sizePt) || 14) * 100)));
      const f = M.xmlEsc(M.safeFontName(r.fontFamily, 'Noto Sans KR'));
      const col = M.normHex6(r.color, '111827');
      return '<a:r><a:rPr lang="ko-KR" sz="' + sz + '"' + (r.bold ? ' b="1"' : '') + (r.underline && r.underline !== 'none' ? ' u="sng"' : '') + '><a:solidFill><a:srgbClr val="' + col + '"/></a:solidFill><a:latin typeface="' + f + '"/><a:ea typeface="' + f + '"/></a:rPr><a:t>' + M.xmlEsc(r.text) + '</a:t></a:r>';
    };
    const groups = [];
    lines.forEach((ln) => {
      const raw = (ln[0] && ln[0].align) || align || 'center';
      const algn = raw === 'left' ? 'l' : (raw === 'right' ? 'r' : defAl);
      if (!groups.length || groups[groups.length - 1].algn !== algn) groups.push({ algn, lns: [ln] });
      else groups[groups.length - 1].lns.push(ln);
    });
    const paras = groups.map((g) => '<a:p><a:pPr algn="' + g.algn + '"/>' + g.lns.map((ln, li) => (li > 0 ? '<a:br/>' : '') + ln.map(renderRun).join('')).join('') + '</a:p>').join('');
    return '<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/>' + paras + '</p:txBody>';
  }

  async function exportToPptx(docModel) {
    const M = window.PicBoxExportModel;
    if (!M || !docModel || !docModel.pages || !docModel.pages.length) throw new Error('EMPTY_DOCUMENT');

    const mmToEmu = (mm) => Math.round(((Number(mm) || 0) / M.UNIT.MM_PER_INCH) * M.UNIT.EMU_PER_INCH);
    const entries = {};
    const firstPg = docModel.pages[0];
    const sldCx = mmToEmu(firstPg.pageWmm), sldCy = mmToEmu(firstPg.pageHmm);

    const ctOverrides = [
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
      '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
      '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    ];
    const presRels = [
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>'
    ];
    const sldIds = [];
    let mediaSeq = 1;

    docModel.pages.forEach((pg, idx) => {
      const n = idx + 1, presRid = 'rId' + (n + 2);
      ctOverrides.push('<Override PartName="/ppt/slides/slide' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>');
      presRels.push('<Relationship Id="' + presRid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + n + '.xml"/>');
      sldIds.push('<p:sldId id="' + (255 + n) + '" r:id="' + presRid + '"/>');

      const slideRels = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'];
      let slideRelSeq = 2, spIdSeq = 2, shapesXml = '';

      pg.objects.forEach((obj) => {
        const sid = spIdSeq++;
        const ox = Math.max(0, mmToEmu(obj.xMm));
        const oy = Math.max(0, mmToEmu(obj.yMm));
        const cx = Math.max(12700, mmToEmu(obj.wMm));
        const cy = Math.max(12700, mmToEmu(obj.hMm));
        const rotAttr = Math.abs(obj.rotDeg) > 0.05 ? (' rot="' + degToOoxmlRot(obj.rotDeg) + '"') : '';

        if (obj.kind === 'bg' || obj.kind === 'image') {
          const ext = obj.ext === 'jpg' ? 'jpg' : 'png';
          const fname = 'media' + (mediaSeq++) + '.' + ext;
          const rid = 'rId' + (slideRelSeq++);
          entries['ppt/media/' + fname] = { bytes: obj.bytes, store: true };
          slideRels.push('<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + fname + '"/>');
          shapesXml += '<p:pic><p:nvPicPr><p:cNvPr id="' + sid + '" name="' + (obj.kind === 'bg' ? ('BG_' + n) : ('IMG_' + sid)) + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm' + rotAttr + '><a:off x="' + ox + '" y="' + oy + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
          return;
        }

        if (obj.kind === 'text') {
          const hasFill = Boolean(obj.bgColor && obj.bgStyle && obj.bgStyle !== 'none' && obj.bgStyle !== 'stroke');
          const bgAlpha = Math.round(Math.max(0, Math.min(100, obj.bgOpacity != null ? obj.bgOpacity : 85)) * 1000);
          const fillXml = hasFill ? '<a:solidFill><a:srgbClr val="' + M.normHex6(obj.bgColor, 'FFFFFF') + '"><a:alpha val="' + bgAlpha + '"/></a:srgbClr></a:solidFill>' : '<a:noFill/>';
          const lnXml = obj.borderWidthPt > 0 ? '<a:ln w="' + Math.round(obj.borderWidthPt * M.UNIT.EMU_PER_PT) + '"><a:solidFill><a:srgbClr val="' + M.normHex6(obj.borderColor, '111827') + '"/></a:solidFill></a:ln>' : '<a:ln><a:noFill/></a:ln>';
          const geom = (obj.bgStyle === 'roundBg' || obj.bgStyle === 'pill') ? 'roundRect' : 'rect';
          shapesXml += '<p:sp><p:nvSpPr><p:cNvPr id="' + sid + '" name="Text_' + sid + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm' + rotAttr + '><a:off x="' + ox + '" y="' + oy + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + lnXml + '</p:spPr>' + buildPptTxBody(M, obj.runs, obj.align) + '</p:sp>';
          return;
        }

        if (obj.kind === 'shape') {
          const sh = obj.shape || 'rect', geom = PPTX_GEOM[sh] || 'rect';
          const isLine = sh === 'line' || sh === 'arrow' || sh === 'dblArrow';
          const col = M.normHex6(obj.color, 'EF4444');
          const lwEmu = Math.max(6350, Math.round((Number(obj.strokeWidthPt) || 2) * M.UNIT.EMU_PER_PT));
          const fillXml = (obj.fill && !isLine) ? '<a:solidFill><a:srgbClr val="' + M.normHex6(obj.fillColor || col, col) + '"/></a:solidFill>' : '<a:noFill/>';
          const headEnd = sh === 'dblArrow' ? '<a:headEnd type="triangle" w="med" len="med"/>' : '';
          const tailEnd = (sh === 'arrow' || sh === 'dblArrow') ? '<a:tailEnd type="triangle" w="med" len="med"/>' : '';
          const lnXml = (obj.fill && !isLine && !obj.strokeColor) ? '<a:ln><a:noFill/></a:ln>' : ('<a:ln w="' + lwEmu + '"><a:solidFill><a:srgbClr val="' + M.normHex6(obj.strokeColor || col, col) + '"/></a:solidFill>' + headEnd + tailEnd + '</a:ln>');
          const txBody = (Array.isArray(obj.innerRuns) && obj.innerRuns.length) ? buildPptTxBody(M, obj.innerRuns, 'center') : '';
          shapesXml += '<p:sp><p:nvSpPr><p:cNvPr id="' + sid + '" name="Shape_' + sid + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm' + rotAttr + '><a:off x="' + ox + '" y="' + oy + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + lnXml + '</p:spPr>' + txBody + '</p:sp>';
        }
      });

      entries['ppt/slides/_rels/slide' + n + '.xml.rels'] = XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + slideRels.join('') + '</Relationships>';
      entries['ppt/slides/slide' + n + '.xml'] = XML_HDR + '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>' + shapesXml + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
    });

    entries['[Content_Types].xml'] = XML_HDR + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>' + ctOverrides.join('') + '</Types>';
    entries['_rels/.rels'] = XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    entries['docProps/core.xml'] = XML_HDR + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + M.xmlEsc(docModel.title) + '</dc:title><dc:creator>' + M.xmlEsc(docModel.creator) + '</dc:creator></cp:coreProperties>';
    entries['ppt/_rels/presentation.xml.rels'] = XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + presRels.join('') + '</Relationships>';
    entries['ppt/presentation.xml'] = XML_HDR + '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + sldIds.join('') + '</p:sldIdLst><p:sldSz cx="' + sldCx + '" cy="' + sldCy + '" type="custom"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
    entries['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>';
    entries['ppt/slideMasters/slideMaster1.xml'] = XML_HDR + '<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>';
    entries['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>';
    entries['ppt/slideLayouts/slideLayout1.xml'] = XML_HDR + '<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    entries['ppt/theme/theme1.xml'] = XML_HDR + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PicBox"><a:themeElements><a:clrScheme name="PicBox"><a:dk1><a:srgbClr val="111827"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="334155"/></a:dk2><a:lt2><a:srgbClr val="F8FAFC"/></a:lt2><a:accent1><a:srgbClr val="1D4ED8"/></a:accent1><a:accent2><a:srgbClr val="0EA5E9"/></a:accent2><a:accent3><a:srgbClr val="10B981"/></a:accent3><a:accent4><a:srgbClr val="F59E0B"/></a:accent4><a:accent5><a:srgbClr val="EF4444"/></a:accent5><a:accent6><a:srgbClr val="7C3AED"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme><a:fontScheme name="PicBox"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="PicBox"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';

    return await M.packZipEntries(entries, PPTX_MIME);
  }

  return { exportToPptx };
})();
