/* =========================================================================
 * PicBox HWPX Exporter (js/export-hwpx.js)
 * - KS X 6101 (HWPML 2011) 표준 XML 패키지 생성
 * - 단위: HWPUNIT (1mm ≈ 283.4646, 1pt = 100), treatAsChar="0", PAGE 절대 배치
 * - 모든 개체(배경·텍스트·벡터도형·개별 타이트 PNG) zOrder 100% 보존
 * ========================================================================= */
window.PicBoxExportHwpx = (function () {
  const XML_HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const HWP_MIME = 'application/vnd.hancom.hwpx';
  const HWP_LANGS = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];

  function buildRotMatrix(deg) {
    const rad = ((Number(deg) || 0) * Math.PI) / 180;
    const c = Math.cos(rad).toFixed(6), s = Math.sin(rad).toFixed(6), ns = (-Math.sin(rad)).toFixed(6);
    return '<hc:rotMatrix e1="' + c + '" e2="' + ns + '" e3="0" e4="' + s + '" e5="' + c + '" e6="0"/>';
  }

  function buildPolygonPointsXml(shape, bw, bh) {
    const pts = [], cx = bw * 0.5, cy = bh * 0.5;
    if (shape === 'triangle') pts.push([cx, 0], [bw, bh], [0, bh]);
    else if (shape === 'diamond') pts.push([cx, 0], [bw, cy], [cx, bh], [0, cy]);
    else if (shape === 'pentagon' || shape === 'hexagon') {
      const n = shape === 'pentagon' ? 5 : 6;
      for (let i = 0; i < n; i++) { const a = -Math.PI * 0.5 + (i * Math.PI * 2) / n; pts.push([cx + Math.cos(a) * cx, cy + Math.sin(a) * cy]); }
    } else if (shape === 'star') {
      for (let k = 0; k < 10; k++) { const a = -Math.PI * 0.5 + (k * Math.PI) / 5, r = k % 2 === 0 ? 1 : 0.42; pts.push([cx + Math.cos(a) * cx * r, cy + Math.sin(a) * cy * r]); }
    }
    return pts.map((p) => '<hc:pt x="' + Math.round(p[0]) + '" y="' + Math.round(p[1]) + '"/>').join('');
  }

  async function exportToHwpx(docModel) {
    const M = window.PicBoxExportModel;
    if (!M || !docModel || !docModel.pages || !docModel.pages.length) throw new Error('EMPTY_DOCUMENT');

    const mmToHwp = (mm) => Math.round((Number(mm) || 0) * M.UNIT.HWPUNIT_PER_MM);
    const ptToHwp = (pt) => Math.max(400, Math.min(9600, Math.round((Number(pt) || 12) * M.UNIT.HWPUNIT_PER_PT)));

    const entries = {};
    entries['mimetype'] = { bytes: M.utf8Bytes('application/hwp+zip'), store: true };
    entries['version.xml'] = XML_HDR + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="11, 0, 0, 2129 WIN32LEWindows_8"/>';

    const manifestItems = [
      '<opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>',
      '<opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>'
    ];

    const fontList = ['함초롬돋움'];
    const fontMap = new Map([['함초롬돋움', 0]]);
    const getFontId = (fam) => {
      const nm = M.safeFontName(fam, '함초롬돋움');
      if (fontMap.has(nm)) return fontMap.get(nm);
      const id = fontList.length; fontList.push(nm); fontMap.set(nm, id); return id;
    };

    const mkCharPr = (id, ht, colHex, fid, bold, ul) =>
      '<hh:charPr id="' + id + '" height="' + ht + '" textColor="#' + colHex + '" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">' +
      '<hh:fontRef hangul="' + fid + '" latin="' + fid + '" hanja="' + fid + '" japanese="' + fid + '" other="' + fid + '" symbol="' + fid + '" user="' + fid + '"/>' +
      '<hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>' +
      '<hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>' +
      '<hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>' +
      '<hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>' +
      (bold ? '<hh:bold/>' : '') +
      (ul ? '<hh:underline type="BOTTOM" shape="SOLID" color="#' + colHex + '"/>' : '') +
      '</hh:charPr>';

    const charProps = [mkCharPr(0, 100, '000000', 0, false, false)];
    const charMap = new Map();
    const getCharPrId = (run) => {
      const ht = ptToHwp(run.sizePt), col = M.normHex6(run.color, '111827'), fid = getFontId(run.fontFamily);
      const bld = run.bold ? 1 : 0, ul = (run.underline && run.underline !== 'none') ? 1 : 0;
      const key = ht + '|' + col + '|' + fid + '|' + bld + '|' + ul;
      if (charMap.has(key)) return charMap.get(key);
      const id = charProps.length;
      charProps.push(mkCharPr(id, ht, col, fid, !!bld, !!ul));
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
    getParaPrId('center', 100);

    const mkSecPr = (pgW, pgH, isLand) =>
      '<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0"><hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/><hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/><hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/><hp:pagePr landscape="' + (isLand ? 'NARROWLY' : 'WIDELY') + '" width="' + pgW + '" height="' + pgH + '" gutterType="LEFT_ONLY"><hp:margin header="0" footer="0" gutter="0" left="0" right="0" top="0" bottom="0"/></hp:pagePr><hp:footNotePr/><hp:endNotePr/><hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="0" right="0" top="0" bottom="0"/></hp:pageBorderFill></hp:secPr>';

    const mkTextSubListXml = (runs, align, lineHeight, baseId) => {
      const lines = M.splitRunsToLines(runs);
      const lhPct = Math.round((Number(lineHeight) || 1.6) * 100);
      const defAl = align || 'center';
      const groups = [];
      lines.forEach((ln) => {
        const al = (ln[0] && ln[0].align) || defAl;
        if (!groups.length || groups[groups.length - 1].al !== al) groups.push({ al, lns: [ln] });
        else groups[groups.length - 1].lns.push(ln);
      });
      return groups.map((g, gi) => {
        const ppId = getParaPrId(g.al, lhPct);
        let pRuns = '';
        g.lns.forEach((ln, li) => {
          if (li > 0) {
            const brCid = ln[0] ? getCharPrId(ln[0]) : 0;
            pRuns += '<hp:run charPrIDRef="' + brCid + '"><hp:t><hp:lineBreak/></hp:t></hp:run>';
          }
          ln.forEach((r) => {
            pRuns += '<hp:run charPrIDRef="' + getCharPrId(r) + '"><hp:t>' + M.xmlEsc(r.text) + '</hp:t></hp:run>';
          });
        });
        return '<hp:p id="' + (baseId * 10 + gi) + '" paraPrIDRef="' + ppId + '" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">' + (pRuns || '<hp:run charPrIDRef="0"/>') + '</hp:p>';
      }).join('');
    };

    const secParas = [];
    let binSeq = 1, objSeq = 2000;

    docModel.pages.forEach((pg, pageIdx) => {
      const pgW = mmToHwp(pg.pageWmm), pgH = mmToHwp(pg.pageHmm);
      let pageControlsXml = '';

      pg.objects.forEach((obj) => {
        const oid = objSeq++;
        const bx = Math.max(0, mmToHwp(obj.xMm));
        const by = Math.max(0, mmToHwp(obj.yMm));
        const bw = Math.max(100, mmToHwp(obj.wMm));
        const bh = Math.max(100, mmToHwp(obj.hMm));
        const zOrder = Math.max(0, Math.round(obj.zOrder));
        const rotDeg = Math.round(obj.rotDeg || 0);
        const wrapMode = obj.kind === 'bg' ? 'BEHIND_TEXT' : 'IN_FRONT_OF_TEXT';

        if (obj.kind === 'bg' || obj.kind === 'image') {
          const ext = obj.ext === 'jpg' ? 'jpg' : 'png';
          const mime = ext === 'jpg' ? 'image/jpeg' : 'image/png';
          const imgId = 'img' + (binSeq++), href = 'BinData/' + imgId + '.' + ext;
          entries[href] = { bytes: obj.bytes, store: true };
          manifestItems.push('<opf:item id="' + imgId + '" href="' + href + '" media-type="' + mime + '" isEmbeded="1"/>');

          const orgW = Math.max(75, Math.round((obj.pixelW || 100) * 75));
          const orgH = Math.max(75, Math.round((obj.pixelH || 100) * 75));
          const sx = (bw / orgW).toFixed(6), sy = (bh / orgH).toFixed(6);
          pageControlsXml +=
            '<hp:pic id="' + oid + '" zOrder="' + zOrder + '" numberingType="PICTURE" textWrap="' + wrapMode + '" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (oid + 10000) + '" reverse="0">' +
            '<hp:offset x="0" y="0"/><hp:orgSz width="' + orgW + '" height="' + orgH + '"/><hp:curSz width="' + bw + '" height="' + bh + '"/><hp:flip horizontal="0" vertical="0"/>' +
            '<hp:rotationInfo angle="' + rotDeg + '" centerX="' + Math.round(bw * 0.5) + '" centerY="' + Math.round(bh * 0.5) + '" rotateimage="1"/>' +
            '<hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="' + sx + '" e2="0" e3="0" e4="0" e5="' + sy + '" e6="0"/>' + buildRotMatrix(rotDeg) + '</hp:renderingInfo>' +
            '<hc:img binaryItemIDRef="' + imgId + '" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/>' +
            '<hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="' + orgW + '" y="0"/><hc:pt2 x="' + orgW + '" y="' + orgH + '"/><hc:pt3 x="0" y="' + orgH + '"/></hp:imgRect>' +
            '<hp:imgClip left="0" right="' + orgW + '" top="0" bottom="' + orgH + '"/><hp:inMargin left="0" right="0" top="0" bottom="0"/><hp:imgDim dimwidth="' + orgW + '" dimheight="' + orgH + '"/><hp:effects/>' +
            '<hp:sz width="' + bw + '" widthRelTo="ABSOLUTE" height="' + bh + '" heightRelTo="ABSOLUTE" protect="0"/>' +
            '<hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="0" allowOverlap="1" holdAnchorAndSO="0" vertRelTo="PAGE" horzRelTo="PAGE" vertAlign="TOP" horzAlign="LEFT" vertOffset="' + by + '" horzOffset="' + bx + '"/>' +
            '<hp:outMargin left="0" right="0" top="0" bottom="0"/></hp:pic>';
          return;
        }

        if (obj.kind === 'text') {
          const subPs = mkTextSubListXml(obj.runs, obj.align, obj.lineHeight, oid);
          const hasFill = Boolean(obj.bgColor && obj.bgStyle && obj.bgStyle !== 'none' && obj.bgStyle !== 'stroke');
          const fillXml = hasFill ? '<hp:fillBrush><hc:winBrush faceColor="#' + M.normHex6(obj.bgColor, 'FFFFFF') + '" hatchColor="#FFFFFF" alpha="0"/></hp:fillBrush>' : '';
          const borderW = obj.borderWidthPt > 0 ? Math.round(obj.borderWidthPt * 100) : 0;
          const cornerRatio = (obj.bgStyle === 'roundBg' || obj.bgStyle === 'pill') ? 20 : 0;
          pageControlsXml +=
            '<hp:rect id="' + oid + '" zOrder="' + zOrder + '" numberingType="NONE" textWrap="IN_FRONT_OF_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (oid + 10000) + '" ratio="' + cornerRatio + '">' +
            '<hp:offset x="0" y="0"/><hp:orgSz width="' + bw + '" height="' + bh + '"/><hp:curSz width="' + bw + '" height="' + bh + '"/><hp:flip horizontal="0" vertical="0"/>' +
            '<hp:rotationInfo angle="' + rotDeg + '" centerX="' + Math.round(bw * 0.5) + '" centerY="' + Math.round(bh * 0.5) + '" rotateimage="1"/>' +
            '<hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>' + buildRotMatrix(rotDeg) + '</hp:renderingInfo>' +
            '<hp:lineShape color="#' + M.normHex6(obj.borderColor, '000000') + '" width="' + borderW + '" style="' + (borderW > 0 ? 'SOLID' : 'NONE') + '" endCap="ROUND" headStyle="NORMAL" tailStyle="NORMAL" headfill="1" tailfill="1" headSz="MEDIUM_MEDIUM" tailSz="MEDIUM_MEDIUM" outlineStyle="NORMAL" alpha="0"/>' +
            fillXml +
            '<hp:drawText lastWidth="' + bw + '" name="" editable="1"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">' + subPs + '</hp:subList><hp:textMargin left="0" right="0" top="0" bottom="0"/></hp:drawText>' +
            '<hc:pt0 x="0" y="0"/><hc:pt1 x="' + bw + '" y="0"/><hc:pt2 x="' + bw + '" y="' + bh + '"/><hc:pt3 x="0" y="' + bh + '"/>' +
            '<hp:sz width="' + bw + '" widthRelTo="ABSOLUTE" height="' + bh + '" heightRelTo="ABSOLUTE" protect="0"/>' +
            '<hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="0" allowOverlap="1" holdAnchorAndSO="0" vertRelTo="PAGE" horzRelTo="PAGE" vertAlign="TOP" horzAlign="LEFT" vertOffset="' + by + '" horzOffset="' + bx + '"/>' +
            '<hp:outMargin left="0" right="0" top="0" bottom="0"/></hp:rect>';
          return;
        }

        if (obj.kind === 'shape') {
          const sh = obj.shape || 'rect';
          const isLine = sh === 'line' || sh === 'arrow' || sh === 'dblArrow';
          const strokeCol = M.normHex6(obj.strokeColor || obj.color, 'EF4444');
          const strokeW = Math.max(50, Math.round((Number(obj.strokeWidthPt) || 1.5) * 100));
          const fillXml = (obj.fill && !isLine) ? '<hp:fillBrush><hc:winBrush faceColor="#' + M.normHex6(obj.fillColor || obj.color, 'EF4444') + '" hatchColor="#FFFFFF" alpha="0"/></hp:fillBrush>' : '';
          const headStyle = sh === 'dblArrow' ? 'ARROW' : 'NORMAL';
          const tailStyle = (sh === 'arrow' || sh === 'dblArrow') ? 'ARROW' : 'NORMAL';
          const lineStyle = (obj.fill && !isLine && !obj.strokeColor) ? 'NONE' : 'SOLID';
          const innerDt = (Array.isArray(obj.innerRuns) && obj.innerRuns.length)
            ? '<hp:drawText lastWidth="' + bw + '" name="" editable="1"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">' + mkTextSubListXml(obj.innerRuns, 'center', 1.4, oid) + '</hp:subList><hp:textMargin left="0" right="0" top="0" bottom="0"/></hp:drawText>'
            : '';
          const commonHead =
            '<hp:offset x="0" y="0"/><hp:orgSz width="' + bw + '" height="' + bh + '"/><hp:curSz width="' + bw + '" height="' + bh + '"/><hp:flip horizontal="0" vertical="0"/>' +
            '<hp:rotationInfo angle="' + rotDeg + '" centerX="' + Math.round(bw * 0.5) + '" centerY="' + Math.round(bh * 0.5) + '" rotateimage="1"/>' +
            '<hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>' + buildRotMatrix(rotDeg) + '</hp:renderingInfo>' +
            '<hp:lineShape color="#' + strokeCol + '" width="' + strokeW + '" style="' + lineStyle + '" endCap="ROUND" headStyle="' + headStyle + '" tailStyle="' + tailStyle + '" headfill="1" tailfill="1" headSz="MEDIUM_MEDIUM" tailSz="MEDIUM_MEDIUM" outlineStyle="NORMAL" alpha="0"/>' +
            fillXml + innerDt;
          const commonTail =
            '<hp:sz width="' + bw + '" widthRelTo="ABSOLUTE" height="' + bh + '" heightRelTo="ABSOLUTE" protect="0"/>' +
            '<hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="0" allowOverlap="1" holdAnchorAndSO="0" vertRelTo="PAGE" horzRelTo="PAGE" vertAlign="TOP" horzAlign="LEFT" vertOffset="' + by + '" horzOffset="' + bx + '"/>' +
            '<hp:outMargin left="0" right="0" top="0" bottom="0"/>';

          if (isLine) {
            const midY = Math.round(bh * 0.5);
            pageControlsXml += '<hp:line id="' + oid + '" zOrder="' + zOrder + '" numberingType="NONE" textWrap="IN_FRONT_OF_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (oid + 10000) + '" isReverseHV="0">' + commonHead + '<hc:startPt x="0" y="' + midY + '"/><hc:endPt x="' + bw + '" y="' + midY + '"/>' + commonTail + '</hp:line>';
          } else if (sh === 'circle') {
            pageControlsXml += '<hp:ellipse id="' + oid + '" zOrder="' + zOrder + '" numberingType="NONE" textWrap="IN_FRONT_OF_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (oid + 10000) + '" intervalDirty="0" hasArcPr="0" arcType="NORMAL">' + commonHead + '<hc:center x="' + Math.round(bw * 0.5) + '" y="' + Math.round(bh * 0.5) + '"/><hc:ax1 x="' + bw + '" y="' + Math.round(bh * 0.5) + '"/><hc:ax2 x="' + Math.round(bw * 0.5) + '" y="' + bh + '"/>' + commonTail + '</hp:ellipse>';
          } else if (sh === 'triangle' || sh === 'diamond' || sh === 'pentagon' || sh === 'hexagon' || sh === 'star') {
            pageControlsXml += '<hp:polygon id="' + oid + '" zOrder="' + zOrder + '" numberingType="NONE" textWrap="IN_FRONT_OF_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (oid + 10000) + '">' + commonHead + buildPolygonPointsXml(sh, bw, bh) + commonTail + '</hp:polygon>';
          } else {
            pageControlsXml += '<hp:rect id="' + oid + '" zOrder="' + zOrder + '" numberingType="NONE" textWrap="IN_FRONT_OF_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="' + (oid + 10000) + '" ratio="' + (sh === 'roundRect' ? 20 : 0) + '">' + commonHead + '<hc:pt0 x="0" y="0"/><hc:pt1 x="' + bw + '" y="0"/><hc:pt2 x="' + bw + '" y="' + bh + '"/><hc:pt3 x="0" y="' + bh + '"/>' + commonTail + '</hp:rect>';
          }
        }
      });

      const secPrXml = pageIdx === 0 ? mkSecPr(pgW, pgH, pg.isLandscape) : '';
      secParas.push('<hp:p id="' + (pageIdx + 1) + '" paraPrIDRef="0" styleIDRef="0" pageBreak="' + (pageIdx > 0 ? '1' : '0') + '" columnBreak="0" merged="0"><hp:run charPrIDRef="0">' + secPrXml + pageControlsXml + '</hp:run></hp:p>');
    });

    const fontItemsXml = fontList.map((fn, fi) => '<hh:font id="' + fi + '" face="' + M.xmlEsc(fn) + '" type="TTF" isEmbedded="0"/>').join('');
    const fontFacesXml = '<hh:fontfaces itemCnt="' + HWP_LANGS.length + '">' + HWP_LANGS.map((lg) => '<hh:fontface lang="' + lg + '" fontCnt="' + fontList.length + '">' + fontItemsXml + '</hh:fontface>').join('') + '</hh:fontfaces>';

    entries['META-INF/container.xml'] = XML_HDR + '<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/></ocf:rootfiles></ocf:container>';
    entries['META-INF/manifest.xml'] = XML_HDR + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>';
    entries['Contents/content.hpf'] = XML_HDR + '<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:title>' + M.xmlEsc(docModel.title) + '</opf:title><opf:language>ko</opf:language><opf:meta name="creator" content="text">' + M.xmlEsc(docModel.creator) + '</opf:meta></opf:metadata><opf:manifest>' + manifestItems.join('') + '</opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>';
    entries['Contents/header.xml'] = XML_HDR + '<hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" version="1.4" secCnt="1"><hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList>' + fontFacesXml + '<hh:borderFills itemCnt="1"><hh:borderFill id="1" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/><hh:leftBorder type="NONE" width="0.1 mm" color="#000000"/><hh:rightBorder type="NONE" width="0.1 mm" color="#000000"/><hh:topBorder type="NONE" width="0.1 mm" color="#000000"/><hh:bottomBorder type="NONE" width="0.1 mm" color="#000000"/></hh:borderFill></hh:borderFills><hh:charProperties itemCnt="' + charProps.length + '">' + charProps.join('') + '</hh:charProperties><hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties><hh:paraProperties itemCnt="' + paraProps.length + '">' + paraProps.join('') + '</hh:paraProperties><hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles></hh:refList></hh:head>';
    entries['Contents/section0.xml'] = XML_HDR + '<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core">' + secParas.join('') + '</hs:sec>';

    return await M.packZipEntries(entries, HWP_MIME);
  }

  return { exportToHwpx };
})();
