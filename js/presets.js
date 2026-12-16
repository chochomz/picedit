window.AppPresets = [
  { id: 'passport', name: '여권/운전/민증', cm: '3.5×4.5', w: 413, h: 531, mmW: 35, mmH: 45, isId: true,  recKb: 500, mode: 'id',        snapMode: 'portrait',  guide: 'face' },
  { id: 'half',     name: '반명함/이력서',  cm: '3×4cm',   w: 354, h: 472, mmW: 30, mmH: 40, isId: true,  recKb: 500, mode: 'id',        snapMode: 'portrait',  guide: 'face' },
  { id: 'id45',     name: '일반 증명사진',  cm: '4×5cm',   w: 472, h: 591, mmW: 40, mmH: 50, isId: true,  recKb: 0,   mode: 'id',        snapMode: 'portrait',  guide: 'face' },
  { id: 'id57',     name: '대형 증명사진',  cm: '5×7cm',   w: 591, h: 827, mmW: 50, mmH: 70, isId: true,  recKb: 0,   mode: 'id',        snapMode: 'portrait',  guide: 'face' },
  { id: 'small',    name: '소형 자격/사원', cm: '2.5×3cm', w: 295, h: 354, mmW: 25, mmH: 30, isId: true,  recKb: 0,   mode: 'id',        snapMode: 'portrait',  guide: 'face' },

  { id: 'portrait_orig', name: '원본 지정',      cm: '원본화질',  w: 0,    h: 0,    mmW: 0, mmH: 0, isId: false, isOrig: true, recKb: 0, mode: 'portrait',  snapMode: 'portrait',  guide: 'grid' },
  { id: 'portrait_bust', name: '인물 상반신',    cm: '3:4 비율',  w: 900,  h: 1200, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'portrait',  snapMode: 'portrait',  guide: 'face' },
  { id: 'portrait_sns',  name: '인물 포트레이트', cm: '4:5 비율',  w: 1080, h: 1350, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'portrait',  snapMode: 'portrait',  guide: 'grid' },
  { id: 'portrait_full', name: '인물 전신',      cm: '9:16 비율', w: 1080, h: 1920, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'portrait',  snapMode: 'portrait',  guide: 'grid' },

  { id: 'obj_square', name: '사물 정사각',   cm: '1:1 비율', w: 1080, h: 1080, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'object',    snapMode: 'object',    guide: 'grid' },
  { id: 'obj_std',    name: '사물·기계 표준', cm: '4:3 비율', w: 1440, h: 1080, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'object',    snapMode: 'object',    guide: 'grid' },
  { id: 'obj_detail', name: '제품 상세컷',   cm: '4:5 비율', w: 1080, h: 1350, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'object',    snapMode: 'object',    guide: 'grid' },

  { id: 'land_wide',   name: '풍경 와이드',   cm: '16:9 비율', w: 1920, h: 1080, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'landscape', snapMode: 'landscape', guide: 'grid' },
  { id: 'land_cinema', name: '풍경 시네마',   cm: '21:9 비율', w: 2520, h: 1080, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'landscape', snapMode: 'landscape', guide: 'grid' },
  { id: 'land_pano',   name: '파노라마 전경', cm: '3:1 비율',  w: 2400, h: 800,  mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'landscape', snapMode: 'landscape', guide: 'grid' },

  { id: 'daily',  name: '일상 고화질', cm: '1080px',  w: 1080, h: 0,   mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'all', snapMode: null, guide: 'grid' },
  { id: 'custom', name: '사용자 지정', cm: '직접입력', w: 800,  h: 800, mmW: 0, mmH: 0, isId: false, recKb: 0, mode: 'all', snapMode: null, guide: 'grid' }
];