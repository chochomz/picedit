/* =========================================================================
 * PicBox DOCX Exporter (js/export-docx.js)
 * - Microsoft Word OpenXML (WordprocessingML + DrawingML wps:wsp)
 * - 단위: EMU (1mm = 36000, 1pt = 12700), wp:anchor 페이지 절대 배치
 * - 배경·텍스트·벡터도형·개별 타이트 PNG를 zOrder(relativeHeight) 그대로 배치
 * ========================================================================= */
window.PicBoxExportDocx = (function () {
  const XML_HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const DOCX_GEOM = Object.freeze({
    rect: 'rect', roundRect: 'roundRect', circle: 'ellipse',
    triangle: 'triangle', diamond: 'diamond', pentagon: 'pentagon',
    hexagon: 'hexagon', star: 'star5', heart: 'heart',
    line: 'line', arrow: 'line', dblArrow: 'line'
  });

  function degToOoxmlRot(deg) {
    return Math.round(((((Number(deg) || 0) % 360) + 360) % 360) * 60000);
  }

  function buildWordTextContent(M, runs, align) {
    const lines = M.splitRunsToLines(runs);
    const defJc = align === 'left' ? 'left' : (align === 'right' ? 'right' : 'center');
    const renderRun = (r) => {
      const halfPt = Math.max(12, Math.min(192, Math.round((Number(r.sizePt) || 12) * 2)));
      const f = M.xmlEsc(M.safeFontName(r.fontFamily, 'Noto Sans KR'));
      const col = M.normHex6(r.color, '111827');
      return '<w:r><w:rPr><w:rFonts w:ascii="' + f + '" w:hAnsi="' + f + '" w:eastAsia="' + f + '"/><w:color w:val="' + col + '"/><w:sz w:val="' + halfPt + '"/><w:szCs w:val="' + halfPt + '"/>' + (r.bold ? '<w:b/>' : '') + (r.underline && r.underline !== 'none' ? '<w:u w:val="single"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + M.xmlEsc(r.text) + '</w:t></w:r>';
    };
    const groups = [];
    lines.forEach((ln) => {
      const rawAl = (ln[0] && ln[0].align) || defJc;
      const jc = rawAl === 'left' ? 'left' : (rawAl === 'right' ? 'right' : 'center');
      if (!groups.length || groups[groups.length - 1].jc !== jc) groups.push({ jc, lns: [ln] });
      else groups[groups.length - 1].lns.push(ln);
    });
    return groups.map((g) => {
      const inner = g.lns.map((ln, li) => (li > 0 ? '<w:r><w:br/></w:r>' : '') + ln.map(renderRun).join('')).join('');
      return '<w:p><w:pPr><w:jc w:val="' + g.jc + '"/><w:spacing w:before="0" w:after="0"/></w:pPr>' + inner + '</w:p>';
    }).join('');
  }

  function wrapAnchor(M, opt) {
    const relH = opt.behindDoc ? 1 : (251658240 + Math.max(0, opt.zOrder) * 10);
    return '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' + relH + '" behindDoc="' + (opt.behindDoc ? 1 : 0) + '" locked="0" layoutInCell="1" allowOverlap="1">' +
      '<wp:simplePos x="0" y="0"/>' +
      '<wp:positionH relativeFrom="page"><wp:posOffset>' + opt.ox + '</wp:posOffset></wp:positionH>' +
      '<wp:positionV relativeFrom="page"><wp:posOffset>' + opt.oy + '</wp:posOffset></wp:positionV>' +
      '<wp:extent cx="' + opt.cx + '" cy="' + opt.cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>' +
      '<wp:docPr id="' + opt.docPrId + '" name="' + M.xmlEsc(opt.name) + '"/>' +
      '<a:graphic><a:graphicData uri="' + opt.graphicUri + '">' + opt.graphicBody + '</a:graphicData></a:graphic>' +
      '</wp:anchor></w:drawing></w:r>';
  }

  async function exportToDocx(docModel) {
    const M = window.PicBoxExportModel;
    if (!M || !docModel || !docModel.pages || !docModel.pages.length) throw new Error('EMPTY_DOCUMENT');

    const mmToEmu = (mm) => Math.round((Number(mm) || 0) * M.UNIT.EMU_PER_MM);
    const mmToTwips = (mm) => Math.round((Number(mm) || 0) * (1440 / 25.4));

    const entries = {}, rels = [], bodyParas = [];
    let mediaSeq = 1, docPrSeq = 1;
    const firstPg = docModel.pages[0];
    const pgWtw = mmToTwips(firstPg.pageWmm), pgHtw = mmToTwips(firstPg.pageHmm);

    docModel.pages.forEach((pg, pageIdx) => {
      let pRunsXml = '';
      pg.objects.forEach((obj) => {
        const sid = docPrSeq++;
        const ox = Math.max(0, mmToEmu(obj.xMm));
        const oy = Math.max(0, mmToEmu(obj.yMm));
        const cx = Math.max(12700, mmToEmu(obj.wMm));
        const cy = Math.max(12700, mmToEmu(obj.hMm));
        const rotAttr = Math.abs(obj.rotDeg) > 0.05 ? (' rot="' + degToOoxmlRot(obj.rotDeg) + '"') : '';

        if (obj.kind === 'bg' || obj.kind === 'image') {
          const ext = obj.ext === 'jpg' ? 'jpg' : 'png';
          const rid = 'rId' + mediaSeq, fname = 'media' + (mediaSeq++) + '.' + ext;
          entries['word/media/' + fname] = { bytes: obj.bytes, store: true };
          rels.push('<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + fname + '"/>');
          const picBody = '<pic:pic><pic:nvPicPr><pic:cNvPr id="' + sid + '" name="' + fname + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm' + rotAttr + '><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>';
          pRunsXml += wrapAnchor(M, { docPrId: sid, name: obj.kind === 'bg' ? ('BG_' + (pageIdx + 1)) : ('IMG_' + sid), ox, oy, cx, cy, zOrder: obj.zOrder, behindDoc: obj.kind === 'bg', graphicUri: 'http://schemas.openxmlformats.org/drawingml/2006/picture', graphicBody: picBody });
          return;
        }

        if (obj.kind === 'text') {
          const hasFill = Boolean(obj.bgColor && obj.bgStyle && obj.bgStyle !== 'none' && obj.bgStyle !== 'stroke');
          const bgAlpha = Math.round(Math.max(0, Math.min(100, obj.bgOpacity != null ? obj.bgOpacity : 85)) * 1000);
          const fillXml = hasFill ? '<a:solidFill><a:srgbClr val="' + M.normHex6(obj.bgColor, 'FFFFFF') + '"><a:alpha val="' + bgAlpha + '"/></a:srgbClr></a:solidFill>' : '<a:noFill/>';
          const lnXml = obj.borderWidthPt > 0 ? '<a:ln w="' + Math.round(obj.borderWidthPt * M.UNIT.EMU_PER_PT) + '"><a:solidFill><a:srgbClr val="' + M.normHex6(obj.borderColor, '111827') + '"/></a:solidFill></a:ln>' : '<a:ln><a:noFill/></a:ln>';
          const geom = (obj.bgStyle === 'roundBg' || obj.bgStyle === 'pill') ? 'roundRect' : 'rect';
          const wspBody = '<wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm' + rotAttr + '><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + lnXml + '</wps:spPr><wps:txbx><w:txbxContent>' + buildWordTextContent(M, obj.runs, obj.align) + '</w:txbxContent></wps:txbx><wps:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" wrap="square"/></wps:wsp>';
          pRunsXml += wrapAnchor(M, { docPrId: sid, name: 'Text_' + sid, ox, oy, cx, cy, zOrder: obj.zOrder, behindDoc: false, graphicUri: 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape', graphicBody: wspBody });
          return;
        }

        if (obj.kind === 'shape') {
          const sh = obj.shape || 'rect', geom = DOCX_GEOM[sh] || 'rect';
          const isLine = sh === 'line' || sh === 'arrow' || sh === 'dblArrow';
          const col = M.normHex6(obj.color, 'EF4444');
          const lwEmu = Math.max(6350, Math.round((Number(obj.strokeWidthPt) || 2) * M.UNIT.EMU_PER_PT));
          const fillXml = (obj.fill && !isLine) ? '<a:solidFill><a:srgbClr val="' + M.normHex6(obj.fillColor || col, col) + '"/></a:solidFill>' : '<a:noFill/>';
          const headEnd = sh === 'dblArrow' ? '<a:headEnd type="triangle" w="med" len="med"/>' : '';
          const tailEnd = (sh === 'arrow' || sh === 'dblArrow') ? '<a:tailEnd type="triangle" w="med" len="med"/>' : '';
          const lnXml = (obj.fill && !isLine && !obj.strokeColor) ? '<a:ln><a:noFill/></a:ln>' : ('<a:ln w="' + lwEmu + '"><a:solidFill><a:srgbClr val="' + M.normHex6(obj.strokeColor || col, col) + '"/></a:solidFill>' + headEnd + tailEnd + '</a:ln>');
          const txbx = (Array.isArray(obj.innerRuns) && obj.innerRuns.length) ? ('<wps:txbx><w:txbxContent>' + buildWordTextContent(M, obj.innerRuns, 'center') + '</w:txbxContent></wps:txbx>') : '';
          const wspBody = '<wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm' + rotAttr + '><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="' + geom + '"><a:avLst/></a:prstGeom>' + fillXml + lnXml + '</wps:spPr>' + txbx + '<wps:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" wrap="square"/></wps:wsp>';
          pRunsXml += wrapAnchor(M, { docPrId: sid, name: 'Shape_' + sid, ox, oy, cx, cy, zOrder: obj.zOrder, behindDoc: false, graphicUri: 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape', graphicBody: wspBody });
        }
      });
      bodyParas.push('<w:p><w:pPr>' + (pageIdx > 0 ? '<w:pageBreakBefore/>' : '') + '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>' + pRunsXml + '</w:p>');
    });

    entries['[Content_Types].xml'] = XML_HDR + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    entries['_rels/.rels'] = XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    entries['docProps/core.xml'] = XML_HDR + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + M.xmlEsc(docModel.title) + '</dc:title><dc:creator>' + M.xmlEsc(docModel.creator) + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + docModel.createdAt + '</dcterms:created></cp:coreProperties>';
    entries['word/_rels/document.xml.rels'] = XML_HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels.join('') + '</Relationships>';
    const sectPr = '<w:sectPr><w:pgSz w:w="' + pgWtw + '" w:h="' + pgHtw + '"' + (firstPg.isLandscape ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
    entries['word/document.xml'] = XML_HDR + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><w:body>' + bodyParas.join('') + sectPr + '</w:body></w:document>';

    return await M.packZipEntries(entries, DOCX_MIME);
  }

  return { exportToDocx };
})();
