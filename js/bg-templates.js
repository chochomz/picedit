/* =========================================================================
 * PicBox v2.5.5 · 50 Pastel Templates Engine (js/bg-templates.js)
 * 5 Categories x 10 = 50 Complete Editable Templates (0KB External Images)
 * ========================================================================= */
window.BgTemplates = (function () {
  const CATEGORIES = Object.freeze([
    { id: 'card',     icon: '💌', name: '카드',   w: 1500, h: 1050 },
    { id: 'postcard', icon: '📮', name: '엽서',   w: 1480, h: 1000 },
    { id: 'letter',   icon: '📝', name: '편지지', w: 1240, h: 1754 },
    { id: 'picture',  icon: '🎨', name: '그림',   w: 1200, h: 1200 },
    { id: 'memo',     icon: '🗒️', name: '쪽지',   w: 1000, h: 833 }
  ]);

  const CARDS = [
    ['c01','생일 축하','#FFF4F0','#F1B3B8','dotted','🎂',[['🎈',.12,.18,.13,80,-12],['🎈',.88,.18,.13,80,12]],'생일 축하해요','To. 민지\n오늘 하루 행복하길 바라요','#D9577A'],
    ['c02','감사 카드','#F4FAF2','#BBD9B4','solid','💐',[['🌿',.12,.80,.13,55,-18],['🌿',.88,.80,.13,55,18]],'감사합니다','항상 곁에서 도와주셔서\n정말 고마워요','#4A7C44'],
    ['c03','응원 카드','#FFFCEB','#E9CF78','dashed','💪',[['⭐',.12,.22,.12,70,-8],['✨',.88,.76,.12,70,8]],'힘내세요!','당신은 충분히 잘하고 있어요','#B38214'],
    ['c04','축하 카드','#F1F5FE','#B7C9F2','solid','🏆',[['🎊',.12,.20,.13,85,-10],['🎉',.88,.20,.13,85,10]],'축하합니다','열심히 노력한 결과예요','#3E62B0'],
    ['c05','사과 카드','#F6F2FC','#CFC0EB','solid','🙏',[['🌷',.13,.78,.12,65,-8],['🌷',.87,.78,.12,65,8]],'미안해요','내 마음이 전해지면 좋겠어요','#7456A8'],
    ['c06','안부 카드','#F0F9FC','#B3DCEB','solid','☀️',[['☁️',.14,.26,.13,60,0],['☁️',.86,.30,.12,55,0]],'잘 지내시죠?','문득 생각나서 인사드려요','#2F7E9E'],
    ['c07','크리스마스','#F2FAF5','#D99B9B','solid','🎄',[['❄️',.86,.22,.12,65,0],['⛄',.14,.74,.14,75,0]],'메리 크리스마스','따뜻한 연말 보내세요','#B84A4A'],
    ['c08','새해 인사','#FFF7EE','#E8C088','solid','🌅',[['🎍',.13,.76,.13,70,0],['🎍',.87,.76,.13,70,0]],'새해 복 많이 받으세요','늘 건강하고 행복하세요','#C26E28'],
    ['c09','한가위','#FDF8E7','#DEC687','solid','🌕',[['🍂',.14,.78,.12,65,-14],['🍁',.86,.78,.12,65,14]],'풍성한 한가위','보름달처럼 넉넉한 명절 되세요','#A67822'],
    ['c10','사랑 고백','#FFF2F6','#F2B6C6','solid','💌',[['💗',.14,.24,.12,68,-10],['💗',.86,.24,.12,68,10],['💗',.22,.78,.10,50,8]],'사랑해요','늘 고마워, 오늘도 많이','#D64B74']
  ].map((r) => ({
    id: r[0], cat: 'card', name: r[1], w: 1500, h: 1050,
    bg: { color: r[2], border: r[3], bStyle: r[4] },
    emojis: [[r[5], .50, .24, .21, 100, 0]].concat(r[6]),
    texts: [
      { text: r[7], x: .50, y: .56, size: 22, color: r[9], bold: true, align: 'center', fam: "'Gowun Dodum', sans-serif" },
      { text: r[8], x: .50, y: .76, size: 13, color: '#6E6666', bold: false, align: 'center', fam: "'Noto Sans KR', sans-serif" }
    ]
  }));

  const POSTCARDS = [
    ['p01','바다 여행','#EFF8FC','#AED8EB','solid','🏝️',[['🌊',.16,.78,.13,55,0],['⛵',.42,.74,.11,65,0]],'바다에서 🌴','시원한 바람이 불어요\n같이 오고 싶었어요','#267399'],
    ['p02','벚꽃 엽서','#FFF2F5','#F2B8C6','solid','🌸',[['🌸',.14,.74,.13,52,-12],['🌸',.43,.78,.10,48,14]],'봄이 왔어요','꽃길 걸으며 생각했어요\n잘 지내고 있죠?','#C95B7A'],
    ['p03','단풍 엽서','#FDF4EB','#E8BA8E','solid','🍁',[['🍂',.16,.76,.13,58,-10],['🍁',.42,.78,.11,55,15]],'가을 편지','단풍이 곱게 물들었어요\n따뜻한 차 한잔 해요','#B86426'],
    ['p04','겨울 엽서','#F1F6FC','#B8CFE8','solid','⛄',[['❄️',.15,.76,.12,55,0],['❄️',.42,.76,.11,48,0]],'눈이 와요','포근한 겨울이에요\n감기 조심하세요','#3A6B9E'],
    ['p05','빈티지 우체통','#F6EFE2','#D4BA94','solid','📮',[['✉️',.16,.76,.12,55,-8],['🕰️',.42,.76,.11,55,0]],'안녕하세요','손편지 대신 엽서를 보냅니다\n잘 도착하길!','#7D5A34'],
    ['p06','캠핑 엽서','#F2F9F0','#B8D9B0','solid','⛺',[['🌲',.16,.76,.14,62,0],['🔥',.42,.76,.11,65,0]],'산에서','별이 쏟아지는 밤이에요\n모닥불 앞에서 생각나요','#3E7840'],
    ['p07','카페 엽서','#F8F2EC','#D4BCA6','solid','☕',[['🥐',.16,.76,.12,60,-8],['🍰',.42,.76,.11,60,0]],'커피 한잔?','시간 되면 카페에서\n이야기 나눠요','#7A5238'],
    ['p08','도시 야경','#EEF0F8','#B3BCE0','dashed','🌃',[['🌙',.16,.74,.12,62,0],['✨',.42,.76,.11,60,0]],'도시의 밤','불빛이 참 예뻐요\n오늘도 수고했어요','#43528F'],
    ['p09','꽃밭 엽서','#FDF2F8','#E8B8D4','solid','🌷',[['🌼',.16,.76,.12,60,0],['💐',.42,.76,.12,58,0]],'꽃을 보내요','이 꽃처럼 예쁜 하루\n보내세요','#B84E8A'],
    ['p10','항공 우편','#F6F9FC','#D88B8B','airmail','✈️',[['🌍',.16,.76,.12,60,0],['🗺️',.42,.76,.11,55,0]],'Hello!','멀리서 안부 전해요\n곧 만나요','#2F669E']
  ].map((r) => ({
    id: r[0], cat: 'postcard', name: r[1], w: 1480, h: 1000,
    bg: { color: r[2], border: r[3], bStyle: r[4], postcard: true },
    emojis: [[r[5], .62, .20, .14, 95, 0]].concat(r[6]),
    texts: [
      { text: r[7], x: .26, y: .22, size: 18, color: r[9], bold: true, align: 'left', fam: "'Gowun Dodum', sans-serif" },
      { text: r[8], x: .26, y: .47, size: 12, color: '#646A73', bold: false, align: 'left', fam: "'Noto Sans KR', sans-serif" }
    ]
  }));

  const LETTERS = [
    ['l01','하늘 줄 편지지','#F7FBFF','#CBE2F5','lines',[['✏️',.84,.08,.09,80,10]],'편지','#3B76A8'],
    ['l02','꽃 테두리','#FFF9FA','#F4D4DC','lines',[['🌼',.14,.08,.08,75,0],['🌸',.86,.08,.08,65,0],['🌷',.14,.92,.08,70,0],['🌻',.86,.92,.08,70,0]],'To.','#C95A78'],
    ['l03','하트 모서리','#FFF5F8','#F5CBD6','lines',[['💗',.14,.08,.08,72,-10],['💗',.86,.08,.08,72,10],['💗',.14,.92,.08,68,10],['💗',.86,.92,.08,68,-10]],'사랑하는 ○○에게','#C84E72'],
    ['l04','별밤 편지지','#F3F4FC','#CCD2EE','lines',[['🌙',.84,.09,.10,80,0],['✨',.72,.08,.07,65,0],['⭐',.16,.09,.07,60,0]],'좋은 밤','#4E589E'],
    ['l05','크라프트 노트','#EFE3C8','#CBB58D','lines',[['📎',.15,.08,.09,80,-15]],'Note','#785B32'],
    ['l06','체크 편지지','#FFF8F8','#FCE4E4','check',[['🍓',.84,.08,.09,85,8]],'Hello','#C9535E'],
    ['l07','구름 편지지','#F4FAFF','#C8E0F4','lines',[['☁️',.18,.08,.09,62,0],['☁️',.82,.09,.09,58,0],['🌈',.82,.91,.10,72,0]],'안녕','#3A7CB0'],
    ['l08','잎사귀 편지지','#F5FAF4','#C8E2C4','lines',[['🌿',.16,.09,.09,70,-12],['🍃',.84,.08,.09,70,12],['🍀',.84,.92,.08,70,0]],'편지','#467D42'],
    ['l09','모눈 + 우표','#F6F8FC','#D2DCEC','grid',[['💙',.82,.10,.09,78,0]],'편지','#486A9C'],
    ['l10','리본 편지지','#FFF6F8','#F2CED8','lines',[['🎀',.50,.09,.11,88,0]],'To. 소중한 당신','#C75476']
  ].map((r) => ({
    id: r[0], cat: 'letter', name: r[1], w: 1240, h: 1754,
    bg: { color: r[2], border: r[3], bStyle: 'solid', pattern: r[4], patColor: r[3] },
    emojis: r[5],
    texts: [
      { text: r[6], x: .26, y: .15, size: 18, color: r[7], bold: true, align: 'left', fam: "'Nanum Pen Script', cursive" },
      { text: '여기에 따뜻한 마음을\n천천히 적어 보세요.', x: .50, y: .42, size: 15, color: '#5A5E66', bold: false, align: 'left', fam: "'Gowun Batang', serif", lh: 1.8 }
    ]
  }));

  const PICTURES = [
    ['g01','오늘의 한마디','#FFFDF0','#EFE096','☀️',[['🌻',.16,.76,.11,65,0],['🌻',.84,.76,.11,65,0]],'좋은 아침이에요','#B88414'],
    ['g02','하트 풍선','#FFF3F6','#F2BCC9','🎈',[['💗',.18,.30,.10,60,-10],['💗',.82,.36,.10,60,10]],'사랑을 담아서','#D14F74'],
    ['g03','고양이','#FCF5EC','#E2C8A8','🐱',[['🐟',.18,.76,.10,60,0],['🐾',.82,.76,.10,55,15]],'냥 오늘도 파이팅','#9E6A38'],
    ['g04','강아지','#FAF6F0','#DCCBB4','🐶',[['🦴',.18,.76,.10,60,-15],['🐾',.82,.76,.10,55,12]],'멍 힘내자!','#8A633E'],
    ['g05','꽃다발','#FDF3F8','#E6BED5','💐',[['🌸',.18,.74,.10,55,0],['🌿',.82,.74,.10,58,12]],'고마운 마음이에요','#B34B84'],
    ['g06','케이크','#FFF6EE','#F0C6A6','🎂',[['✨',.18,.32,.10,65,0],['🎉',.82,.32,.10,68,12]],'생일 축하해요','#C96830'],
    ['g07','커피 한 잔','#F6F1EB','#D5C3B0','☕',[['🍪',.18,.76,.10,62,0],['🥛',.82,.76,.10,52,0]],'차 한잔 해요','#7A563C'],
    ['g08','별똥별','#F0F3FC','#B8C3EB','🌠',[['✨',.18,.30,.10,65,0],['🌙',.82,.74,.10,68,0]],'소원이 이루어지길','#455699'],
    ['g09','무지개','#F2F9FF','#B8DAF5','🌈',[['☁️',.18,.74,.11,60,0],['☁️',.82,.74,.11,60,0]],'곧 맑아질 거예요','#2E75A8'],
    ['g10','선물 상자','#F8F2FC','#D5BCE8','🎁',[['✨',.18,.32,.10,62,0],['🎀',.82,.76,.10,65,10]],'작은 선물이에요','#7E4EA8']
  ].map((r) => ({
    id: r[0], cat: 'picture', name: r[1], w: 1200, h: 1200,
    bg: { color: r[2], border: r[3], bStyle: 'solid' },
    emojis: [[r[4], .50, .42, .34, 100, 0]].concat(r[5]),
    texts: [
      { text: r[6], x: .50, y: .84, size: 17, color: r[7], bold: true, align: 'center', fam: "'Jua', sans-serif" }
    ]
  }));

  const MEMOS = [
    ['m01','노란 포스트잇','#FFF6B8','#EEDB7A','sticky',[],'우유 사오기\n빨래 널기','#6B5A18'],
    ['m02','분홍 포스트잇','#FFDCE6','#F2B2C6','sticky',[['💗',.84,.13,.11,85,0]],'저녁 약속\n7시 잊지 말기','#8C3E58'],
    ['m03','접힌 모서리','#E8F3FF','#B5D4F2','fold',[],'메모\n오늘 할 일을\n적어 두세요','#355C85'],
    ['m04','찢어진 노트','#FFFDF8','#D8CFC2','torn',[['✂️',.14,.10,.09,70,-12]],'아이디어\n간단히 적어 두기','#5E564C'],
    ['m05','압정 메모','#FFF0DC','#E8C89E','pin',[['📌',.50,.10,.12,92,8]],'공지\n금요일 회의','#7A5226'],
    ['m06','클립 메모','#EEF8EA','#BBD9B2','clip',[['📎',.82,.10,.12,85,12]],'확인 필요\n서류 3장','#3B6938'],
    ['m07','말풍선 쪽지','#F0F7FF','#B6D2F0','bubble',[['💬',.14,.16,.11,78,0]],'오늘 밥 먹었어?\n잘 챙겨 먹어요','#3A628A'],
    ['m08','체크리스트','#F1F8EE','#BDD9B4','checkList',[],'✅ 장보기\n✅ 전화하기\n⬜ 산책','#3F6638'],
    ['m09','냉장고 자석','#FFF6EC','#E6C7A4','magnet',[['🧲',.84,.14,.11,88,-18],['🍑',.16,.80,.11,75,0]],'장보기\n계란 · 우유','#7A5230'],
    ['m10','하트 접은 쪽지','#FFF0F5','#F0B8CC','round',[['💌',.20,.16,.11,85,-8]],'너에게\n고마워','#A84266']
  ].map((r) => ({
    id: r[0], cat: 'memo', name: r[1], w: 1000, h: 833,
    bg: { color: r[2], border: r[3], memoKind: r[4] },
    emojis: r[5],
    texts: [
      { text: r[6], x: .36, y: .50, size: 17, color: r[7], bold: false, align: 'left', fam: "'Gowun Dodum', sans-serif" }
    ]
  }));

  const ALL = CARDS.concat(POSTCARDS, LETTERS, PICTURES, MEMOS);
  const thumbCache = new Map();

  function rrPath(c, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath(); c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }

  function drawBackground(ctx, tpl, W, H) {
    const b = tpl.bg || {}, minS = Math.min(W, H);
    ctx.save();
    ctx.fillStyle = b.color || '#FFFDF8';
    if (b.memoKind === 'round' || b.memoKind === 'bubble') {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
      rrPath(ctx, W * 0.02, H * 0.02, W * 0.96, H * 0.96, minS * 0.07);
      ctx.fillStyle = b.color; ctx.fill();
      ctx.strokeStyle = b.border || '#D0D7DE'; ctx.lineWidth = Math.max(2, minS * 0.008); ctx.stroke();
    } else if (b.memoKind === 'fold') {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
      const f = minS * 0.14;
      ctx.beginPath(); ctx.moveTo(W * 0.02, H * 0.02); ctx.lineTo(W * 0.98 - f, H * 0.02); ctx.lineTo(W * 0.98, H * 0.02 + f); ctx.lineTo(W * 0.98, H * 0.98); ctx.lineTo(W * 0.02, H * 0.98); ctx.closePath();
      ctx.fillStyle = b.color; ctx.fill(); ctx.strokeStyle = b.border; ctx.lineWidth = Math.max(2, minS * 0.006); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W * 0.98 - f, H * 0.02); ctx.lineTo(W * 0.98 - f, H * 0.02 + f); ctx.lineTo(W * 0.98, H * 0.02 + f); ctx.closePath();
      ctx.fillStyle = b.border; ctx.fill();
    } else if (b.memoKind === 'torn') {
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(148,163,184,.36)'; ctx.lineWidth = Math.max(1.2, minS * 0.003);
      const step = H / 11;
      for (let y = step * 1.6; y < H - step * 0.8; y += step) { ctx.beginPath(); ctx.moveTo(W * 0.04, y); ctx.lineTo(W * 0.96, y); ctx.stroke(); }
      ctx.setLineDash([minS * 0.02, minS * 0.015]); ctx.strokeStyle = b.border; ctx.lineWidth = Math.max(2, minS * 0.006);
      ctx.beginPath(); ctx.moveTo(0, H * 0.03); ctx.lineTo(W, H * 0.03); ctx.moveTo(0, H * 0.97); ctx.lineTo(W, H * 0.97); ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.fillRect(0, 0, W, H);
      if (b.memoKind === 'sticky') {
        ctx.fillStyle = 'rgba(0,0,0,.04)'; ctx.fillRect(0, 0, W, H * 0.09);
      }
    }

    if (b.pattern === 'lines') {
      ctx.strokeStyle = b.patColor || '#D5E2F0'; ctx.lineWidth = Math.max(1.2, minS * 0.0022);
      const step = H * 0.058;
      for (let y = H * 0.22; y < H * 0.90; y += step) { ctx.beginPath(); ctx.moveTo(W * 0.10, y); ctx.lineTo(W * 0.90, y); ctx.stroke(); }
    } else if (b.pattern === 'grid') {
      const cell = Math.max(18, Math.round(W / 14));
      ctx.strokeStyle = b.patColor || '#D2DCEC'; ctx.lineWidth = Math.max(1, minS * 0.002);
      for (let x = cell; x < W; x += cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = cell; y < H; y += cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.68)'; ctx.fillRect(W * 0.09, H * 0.16, W * 0.82, H * 0.74);
    } else if (b.pattern === 'check') {
      const cell = Math.max(22, Math.round(W / 12));
      ctx.fillStyle = b.patColor || '#FCE4E4';
      for (let y = 0; y < H; y += cell) for (let x = 0; x < W; x += cell) { if (((Math.round(x / cell) + Math.round(y / cell)) % 2) === 0) ctx.fillRect(x, y, cell, cell); }
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillRect(W * 0.09, H * 0.14, W * 0.82, H * 0.78);
    }

    if (b.postcard) {
      ctx.strokeStyle = b.border || '#CBD5E1'; ctx.lineWidth = Math.max(1.5, minS * 0.003);
      ctx.beginPath(); ctx.moveTo(W * 0.50, H * 0.10); ctx.lineTo(W * 0.50, H * 0.90); ctx.stroke();
      ctx.strokeRect(W * 0.56, H * 0.10, W * 0.13, H * 0.22);
      for (let i = 0; i < 3; i++) { const ly = H * (0.50 + i * 0.13); ctx.beginPath(); ctx.moveTo(W * 0.56, ly); ctx.lineTo(W * 0.90, ly); ctx.stroke(); }
    }

    if (b.border && !b.memoKind) {
      const lw = Math.max(2, minS * 0.011), pad = lw * 0.7;
      ctx.lineWidth = lw;
      if (b.bStyle === 'airmail') {
        const seg = Math.max(12, minS * 0.045);
        ctx.setLineDash([seg, seg * 0.7]);
        ctx.strokeStyle = '#DF8A8A'; ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
        ctx.lineDashOffset = -seg * 0.85; ctx.strokeStyle = '#89AEE0'; ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = b.border;
        if (b.bStyle === 'dotted') ctx.setLineDash([lw, lw * 1.4]);
        else if (b.bStyle === 'dashed') ctx.setLineDash([lw * 3, lw * 2]);
        ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2); ctx.setLineDash([]);
      }
    } else if (b.border && b.memoKind && !['round','bubble','fold','torn'].includes(b.memoKind)) {
      ctx.strokeStyle = b.border; ctx.lineWidth = Math.max(2, minS * 0.007); ctx.strokeRect(W * 0.01, H * 0.01, W * 0.98, H * 0.98);
    }
    ctx.restore();
  }

  function getThumbUrl(tplId) {
    if (thumbCache.has(tplId)) return thumbCache.get(tplId);
    const tpl = ALL.find((t) => t.id === tplId); if (!tpl) return '';
    const tw = 140, th = Math.max(84, Math.round(tw * (tpl.h / tpl.w)));
    const c = document.createElement('canvas'); c.width = tw; c.height = th;
    try {
      const ctx = c.getContext('2d');
      drawBackground(ctx, tpl, tw, th);
      const minS = Math.min(tw, th);
      (tpl.emojis || []).forEach(([em, x, y, sz, op, rot]) => {
        ctx.save(); ctx.globalAlpha = (op || 100) / 100;
        ctx.translate(x * tw, y * th); if (rot) ctx.rotate((rot * Math.PI) / 180);
        const px = Math.max(10, Math.round(sz * minS * 0.86));
        ctx.font = px + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(em, 0, 0); ctx.restore();
      });
      const t0 = (tpl.texts || [])[0];
      if (t0) {
        ctx.save(); ctx.fillStyle = t0.color || '#334155';
        ctx.font = '700 ' + Math.max(9, Math.round(minS * 0.115)) + 'px -apple-system,sans-serif';
        ctx.textAlign = t0.align || 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(t0.text || '').split('\n')[0].slice(0, 10), t0.x * tw, t0.y * th); ctx.restore();
      }
      const url = c.toDataURL('image/jpeg', 0.78);
      thumbCache.set(tplId, url); return url;
    } finally { c.width = 0; c.height = 0; }
  }

  function buildTemplatePayload(tplId) {
    const tpl = ALL.find((t) => t.id === tplId); if (!tpl) return Promise.resolve(null);
    const c = document.createElement('canvas'); c.width = tpl.w; c.height = tpl.h;
    drawBackground(c.getContext('2d'), tpl, tpl.w, tpl.h);
    const baseTs = Date.now(), overlays = [];
    (tpl.emojis || []).forEach(([em, x, y, sz, op, rot], idx) => {
      overlays.push({ id: 'tpl_em_' + baseTs + '_' + idx, kind: 'emoji', emoji: em, x, y, sizeRatio: sz, rot: rot || 0, opacity: op || 100 });
    });
    if (tpl.cat === 'postcard') {
      overlays.push({ id: 'tpl_st_' + baseTs, kind: 'shape', shape: 'rect', x: 0.80, y: 0.21, w: 0.16, h: 0.22, rot: 0, color: (tpl.bg && tpl.bg.border) || '#94a3b8', strokeWidth: 2, fill: false, opacity: 90, fillImgUrl: '', fillImgZoom: 1, fillImgOffX: 0, fillImgOffY: 0, fillImgNoStroke: false, innerText: '우표사진', innerRuns: [{ text: '우표사진', fontFamily: "'Noto Sans KR', sans-serif", color: '#94a3b8', bold: false, sizeRatio: 0.042, underline: 'none' }], textSizeRatio: 0.042, lineHeight: 1.2 });
    }
    (tpl.texts || []).forEach((t, idx) => {
      const sr = Math.max(0.035, Math.min(0.22, (t.size || 18) / 200));
      overlays.push({
        id: 'tpl_tx_' + baseTs + '_' + idx, kind: 'text', text: t.text,
        runs: [{ text: t.text, fontFamily: t.fam || "'Noto Sans KR', sans-serif", color: t.color || '#334155', bold: !!t.bold, underline: 'none', align: t.align || 'center', sizeRatio: sr }],
        x: t.x, y: t.y, fontRatio: sr, fontFamily: t.fam || "'Noto Sans KR', sans-serif", bold: !!t.bold,
        bgStyle: 'none', bgPad: 100, bgColor: '', bgOpacity: 85, lineHeight: t.lh || 1.35,
        align: t.align || 'center', shadow: false, color: t.color || '#334155', rot: 0, opacity: 100
      });
    });
    return new Promise((res) => c.toBlob((blob) => { c.width = 0; c.height = 0; res({ blob, w: tpl.w, h: tpl.h, name: tpl.name, isTemplate: true, overlays }); }, 'image/jpeg', 0.94));
  }

  return {
    CATEGORIES, ALL,
    listByCat: (catId) => ALL.filter((t) => t.cat === catId),
    getById: (id) => ALL.find((t) => t.id === id) || null,
    getThumbUrl, buildTemplatePayload
  };
})();
