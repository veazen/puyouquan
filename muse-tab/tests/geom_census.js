'use strict';
/* v69.7 刻版质量 · 五线谱碰撞普查（可复用工具；套件 tv_v697col 用它出断言，两组实现人在各自工作副本里反复跑看修后计数）。
   原理：index.html 在 window.__pyqGeom 为真时给五线谱声部的绘制元素打 data-g="类别" data-gq="vi:mi:ci"（见 geomTag；缺省不打，谱面逐字节不变）。
   这里在页面里用 renderOffscreen（v70.7 起缺省版宽 870＝编辑器固定版宽〔pageW〕；此前 paperW 870＝版宽 840；与正式谱面同一份引擎）把样本谱排出来，取每个带标记的叶子元素：
     · 几何元素（path / line / rect / circle）：getBBox 经 getScreenCTM 映射到谱面坐标得外接框；是否「真墨迹相交」用 isPointInFill / isPointInStroke 在两框交集里按网格逐点判
       （符头、符杠斜块、连音弧、发夹折线都按真实形状算，不是外接框）；
     · 文字（text）：canvas measureText 的 actualBoundingBox（真实字墨范围，非字体行框）按 text-anchor 落位。
   两个元素算「相交」＝交集网格里同时落在两者墨迹内的点 ≥2 且估计面积 ≥0.2 px²（防切点误报）；「贴近」＝不相交、但记号框外扩 1.5px 后碰到墨迹（只统计、不断言）。
   类别对：记号 × 墨迹全算；记号 × 记号（不同类别；同类别不同列）全算；墨迹 × 墨迹只算 INK_PAIRS 列出的（临时记号撞前列、二度符头、符尾撞符头……），
   同一列的「设计上就相接」的（符头 × 符干 / 加线、符干 × 符尾 / 符杠……）不算。谱线、小节线、热区、选区不带标记，不参与。
   另有几项语义 / 几何度量（M*）：符干长度、整小节休止上的延长号、跨小节延音和弦重复临时记号、行首换谱号、人声力度在谱表下、有符杠连音仍画弧、歌词段号 / 相邻音节 / 标点。

   用法（Node）：
     const GC = require('./geom_census');
     const r = await GC.census(page, GC.allSamples(), {pageW:870});   // page 已打开 index.html；{paperW:870}＝旧口径（版宽 840）
     GC.printReport(r);
   命令行：node tests/geom_census.js [--url=被测页] [--only=lib,preset,stress] [--json=输出路径] [--pairs]（列出全部类别对）
          截图：--shot=曲库 id 或样本名:小节下标,…:声部,…:类别,…:输出.png（如 --shot=lib-os-lc5100543:2,3:1,2:ped:/tmp/swan.png；类别写 stemShort 等度量键也可）
   env：CHROMIUM_PATH（缺省 /opt/pw-browsers/chromium）。 */
const fs = require('fs');
const path = require('path');

/* ---------------- 类别 ---------------- */
/* v69.8 集成：加 A 组歌词连字符 / 延长线（lyrhy / lyrext）与 C 组首行声部名（rowname）——此前这三类有 data-g 却不在表里、普查看不见它们；
   B 组曲中速度沿用 tempo（avDefer 新族同类别）。加入后全部样本各类组仍 0 处（tv_v697col G / A / B 段） */
const MARK = ['ped', 'dyn', 'hairpin', 'dtext', 'tempo', 'expr', 'anno', 'ott', 'tup', 'mnum', 'fing', 'chord', 'lyr', 'lyrp', 'verse', 'ferm', 'artic', 'orn', 'breath', 'nav', 'gliss', 'lyrhy', 'lyrext', 'rowname'];
const INK = ['acc', 'head', 'stem', 'flag', 'beam', 'ledger', 'rest', 'dot', 'tie', 'grace', 'clef', 'clefm', 'keysig', 'tsig', 'brace', 'bracket', 'simile', 'trem', 'trem2',   /* v70.4 trem2＝双音震音杠（index.html t2Geo） */
  'jnum', 'jmark', 'jdash', 'jbeam', 'jtrem',   /* v70.7 B 组（§3.5 ⑦）简谱行（纯简谱 / 对照谱的简谱行）：数字与和音 · 八度点 / 单音减时线 / 附点 · 增时线 / 补写的 0 · 成组减时线 · 震音杠 */
  'tfret', 'tharm', 'tstem', 'tbeam'];   /* v70.7 六线谱行：品位数字 / × · 泛音菱形 · 节奏符干 · 节奏符杠 / 符尾（data-gq 以 T 开头） */
const JINK = ['jnum', 'jmark', 'jdash', 'jbeam', 'jtrem'], TINK = ['tfret', 'tharm', 'tstem', 'tbeam'];
/* 墨迹 × 墨迹：只算这些（any＝不论是否同一列；diff＝必须是不同列 / 不同声部，同列是设计上相接） */
const INK_PAIRS = {
  'acc|head': 'any', 'acc|rest': 'any', 'acc|stem': 'diff', 'acc|flag': 'any', 'acc|dot': 'any', 'acc|beam': 'any', 'acc|acc': 'any',
  'acc|ledger': 'diff', 'acc|tie': 'any', 'acc|clefm': 'any', 'acc|grace': 'any', 'acc|keysig': 'any', 'acc|tsig': 'any',
  'head|head': 'any', 'flag|head': 'any', 'beam|head': 'any', 'head|stem': 'diff', 'head|ledger': 'diff', 'head|rest': 'any', 'head|tie': 'any',
  'dot|head': 'diff', 'dot|stem': 'diff', 'dot|flag': 'any', 'dot|beam': 'any', 'dot|rest': 'diff', 'dot|tie': 'any',
  'rest|stem': 'any', 'rest|beam': 'any', 'rest|flag': 'any', 'rest|ledger': 'any', 'rest|rest': 'diff', 'flag|tie': 'any', 'rest|tie': 'any', 'stem|tie': 'diff',
  'grace|head': 'any', 'grace|stem': 'diff', 'grace|ledger': 'any', 'grace|rest': 'any', 'grace|dot': 'any',
  'clefm|head': 'any', 'clefm|stem': 'any', 'clefm|rest': 'any', 'clefm|beam': 'any', 'clefm|dot': 'any', 'clefm|ledger': 'any', 'clefm|flag': 'any',
  'flag|flag': 'diff', 'head|keysig': 'any', 'head|tsig': 'any', 'keysig|stem': 'any', 'stem|tsig': 'any',
  /* v70.4 双音震音杠：与任何墨迹（含本对两根符干——四分 / 二分的杠不接符干，两端各离 0.65 线距）都不该相交 */
  'head|trem2': 'any', 'stem|trem2': 'any', 'flag|trem2': 'any', 'beam|trem2': 'any', 'ledger|trem2': 'any', 'rest|trem2': 'any', 'dot|trem2': 'any',
  'acc|trem2': 'any', 'tie|trem2': 'any', 'grace|trem2': 'any', 'clefm|trem2': 'any', 'trem|trem2': 'any',
  /* v70.7 简谱行：不同列的数字 / 八度点 / 减时线 / 增时线互不相交；同列的减时线、震音杠不压数字与八度点；对照谱的五线谱墨迹（低音加线、符干、符杠…）不压简谱行 */
  'jnum|jnum': 'diff', 'jmark|jnum': 'diff', 'jmark|jmark': 'diff', 'jdash|jnum': 'diff', 'jdash|jmark': 'diff', 'jdash|jdash': 'diff', 'jbeam|jbeam': 'diff',
  'jbeam|jnum': 'any', 'jnum|jtrem': 'any', 'jmark|jtrem': 'any', 'jdash|jtrem': 'any',
  'head|jnum': 'any', 'jnum|ledger': 'any', 'jnum|stem': 'any', 'beam|jnum': 'any', 'flag|jnum': 'any', 'jnum|rest': 'any', 'acc|jnum': 'any', 'dot|jnum': 'any', 'jnum|tie': 'any',
  'head|jmark': 'any', 'jmark|ledger': 'any', 'jmark|stem': 'any', 'beam|jmark': 'any', 'flag|jmark': 'any', 'jmark|rest': 'any', 'jbeam|ledger': 'any', 'head|jbeam': 'any', 'jbeam|stem': 'any',
  /* v70.7 六线谱行：相邻弦的品位数字 / 泛音菱形互不相交（同一列也算）；品位数字不被节奏符干 / 符杠伸入；相邻列的品位数字互不相交 */
  'tfret|tfret': 'any', 'tharm|tharm': 'any', 'tfret|tharm': 'diff', 'tfret|tstem': 'any', 'tbeam|tfret': 'any', 'tharm|tstem': 'any',
};

/* ---------------- 页面侧（page.evaluate(GC_PAGE) 注入 window.__gcRun） ---------------- */
function GC_PAGE(CFG) {
  const NS = 'http://www.w3.org/2000/svg';
  const MARK = new Set(CFG.MARK), INK = new Set(CFG.INK), INK_PAIRS = CFG.INK_PAIRS, AVM = new Set(CFG.AVM), XV = new Set(CFG.XV || []), JK = new Set(CFG.JINK || []);
  const isJr = it => !it.tab && (it.jp || JK.has(it.cls));   /* v70.9 第 0 步 0b：简谱行的元素（纯简谱行、对照谱简谱行的数字类与带「:j」的弧） */
  const ORDER = CFG.MARK.concat(CFG.INK);
  const oi = c => { const i = ORDER.indexOf(c); return i < 0 ? 999 : i; };
  let cv = null;
  const ctx2 = () => { if (!cv) cv = document.createElement('canvas').getContext('2d'); return cv; };
  const vis = c => !!c && c !== 'none' && c !== 'transparent' && !/^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$/.test(c);
  const mapBox = (M, x0, y0, x1, y1) => {
    const ps = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(M));
    return [Math.min(...ps.map(p => p.x)), Math.min(...ps.map(p => p.y)), Math.max(...ps.map(p => p.x)), Math.max(...ps.map(p => p.y))];
  };
  const trY = el => { const m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\)/.exec(el.getAttribute('transform') || ''); return m ? [+m[1], +m[2]] : null; };

  function collect(svg) {
    const rootInv = svg.getScreenCTM().inverse();
    const items = [];
    svg.querySelectorAll('[data-g]').forEach(el => {
      const tag = el.tagName.toLowerCase();
      if (tag === 'g' || tag === 'title') return;
      const cls = el.getAttribute('data-g'), key0 = el.getAttribute('data-gq') || '', tab = key0[0] === 'T', key = tab ? key0 : key0;
      const [vi, mi, ci] = (tab ? key0.slice(1) : key0).split(':').map(Number);   /* v70.7：T 开头＝六线谱行 */
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
      const M = rootInv.multiply(el.getScreenCTM());
      /* v70.6 同谱表叠放：data-gst="宿主:小节:起拍"（谱表级标记；不叠放的谱没有这个属性） */
      const gst = el.getAttribute('data-gst') || '';
      const it = { el, cls, key, vi, mi, ci, tag, gst, st: gst ? gst.split(':')[0] : null, tab, gnv: el.getAttribute('data-gnv') || '' };   /* v70.9 第 0 步 0b：data-gnv＝nav 子类（volta / rptN / label / keyTo / segno / coda / navTxt） */
      if (tag === 'text') {
        const anchor = cs.textAnchor, txt = el.textContent || '';
        if (!txt.trim()) return;
        const simple = !el.children.length && !el.hasAttribute('dominant-baseline') && !/\s/.test((el.getAttribute('x') || '').trim());
        if (simple) {
          /* 字墨框按 ×SC 字号量再除回：canvas 的 actualBoundingBox 取整到整像素（且随设备像素比不同），放大量才有亚像素精度、各机器同一结果 */
          const c = ctx2(), SC = 16, fs = parseFloat(cs.fontSize) || 10;
          c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + (fs * SC) + 'px ' + cs.fontFamily;
          c.textAlign = anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left'; c.textBaseline = 'alphabetic';
          const m = c.measureText(txt), x = +el.getAttribute('x') || 0, y = +el.getAttribute('y') || 0;
          it.box = mapBox(M, x - m.actualBoundingBoxLeft / SC, y - m.actualBoundingBoxAscent / SC, x + m.actualBoundingBoxRight / SC, y + m.actualBoundingBoxDescent / SC);
        } else { const b = el.getBBox(); it.box = mapBox(M, b.x, b.y, b.x + b.width, b.y + b.height); }
        it.kind = 'text'; it.txt = txt;
      } else {
        const fillOn = vis(cs.fill) && +cs.fillOpacity !== 0, strokeOn = vis(cs.stroke) && +cs.strokeOpacity !== 0;
        if (!fillOn && !strokeOn) return;
        const b = el.getBBox(), sw = strokeOn ? (parseFloat(cs.strokeWidth) || 1) / 2 + 0.5 : 0;
        it.box = mapBox(M, b.x - sw, b.y - sw, b.x + b.width + sw, b.y + b.height + sw);
        it.kind = 'geom'; it.fillOn = fillOn; it.strokeOn = strokeOn; it.Minv = M.inverse();
        it.tr = trY(el);
        if (tag === 'line') it.ln = ['x1', 'y1', 'x2', 'y2'].map(k => +el.getAttribute(k));
      }
      items.push(it);
    });
    return items;
  }
  const inside = (it, x, y) => {
    if (it.kind === 'text') return x >= it.box[0] && x <= it.box[2] && y >= it.box[1] && y <= it.box[3];
    const p = new DOMPoint(x, y).matrixTransform(it.Minv);
    return (it.fillOn && it.el.isPointInFill(p)) || (it.strokeOn && it.el.isPointInStroke(p));
  };
  /* 交集网格逐点：返回 {n, area}（同时在两者墨迹里的点数 / 估计面积） */
  const hit = (a, b, padA) => {
    const pa = padA || 0;
    const x0 = Math.max(a.box[0] - pa, b.box[0]), y0 = Math.max(a.box[1] - pa, b.box[1]);
    const x1 = Math.min(a.box[2] + pa, b.box[2]), y1 = Math.min(a.box[3] + pa, b.box[3]);
    if (x1 - x0 <= 0.05 || y1 - y0 <= 0.05) return { n: 0, area: 0 };
    if (a.kind === 'text' && b.kind === 'text' && !pa) { const ar = (x1 - x0) * (y1 - y0); return { n: ar >= 0.5 ? 9 : 0, area: ar }; }
    const sx = Math.max(0.3, (x1 - x0) / 14), sy = Math.max(0.3, (y1 - y0) / 14);
    let n = 0;
    for (let y = y0 + sy / 2; y < y1; y += sy) for (let x = x0 + sx / 2; x < x1; x += sx) {
      const inA = pa ? (x >= a.box[0] - pa && x <= a.box[2] + pa && y >= a.box[1] - pa && y <= a.box[3] + pa) : inside(a, x, y);
      if (inA && inside(b, x, y)) n++;
    }
    return { n, area: n * sx * sy };
  };
  function rule(a, b) {
    const r = rule0(a, b);
    /* v70.7 纯简谱行（不是五线谱的声部）的元素：类别对另记 J/（先报告，不进五线谱各类的门） */
    if (r && (a.tab || b.tab)) return 'T/' + r;   /* v70.7 六线谱行：T/（先报告） */
    /* v70.9 第 0 步 0b（规格 §3.12 ②）：两件都是简谱行的元素、且分属不同声部（不同的简谱行）→ 类别加 /x（跨行，J7） */
    const xr = r && isJr(a) && isJr(b) && a.vi !== b.vi ? '/x' : '';
    if (r && (a.jp || b.jp)) return 'J/' + r + xr;
    if (xr) return r + xr;
    /* v70.6 同谱表不同声部（data-gst 谱表相同、声部不同）：跨声部类别对另记 /v（C21 起）；
       同一谱表同小节同起拍（data-gst 相同）的「设计上就相接」对按同列豁免——共用符头的另一声部符干（head × stem）、穿过另一声部符头的加线（head × ledger）；
       二度相贴的两个符头是 any 类（同列也计，与和弦二度同口径：错开量＝和弦 DX，墨迹相嵌面积 <0.2 不计） */
    if (r && a.st != null && a.st === b.st && a.vi !== b.vi && XV.has(r)) return r + '/v';
    return r;
  }
  function rule0(a, b) {
    const A = a.cls, B = b.cls, mA = MARK.has(A), mB = MARK.has(B), same = a.key === b.key || (!!a.gst && a.gst === b.gst && a.vi !== b.vi && (A === 'head' || B === 'head') && (A === 'stem' || B === 'stem' || A === 'ledger' || B === 'ledger'));   /* 同起拍另一声部的符干（共用符头）/ 加线（同列音穿过另一声部加线）按同列 */
    if (A === B) {
      if (same && A !== 'head' && A !== 'acc' && A !== 'tfret' && A !== 'tharm') return null;   /* 同一列同一记号的几个部件（Ped. 文字 / 线 / *、和弦框 / 字……）；v70.7 同列不同弦的品位数字 / 菱形照算 */
      if (!mA && !['head', 'acc', 'rest', 'flag', 'dot', 'tie', 'grace', 'jnum', 'jmark', 'jdash', 'jbeam', 'tfret', 'tharm'].includes(A)) return null;
      return A + '×' + A;
    }
    if ((A === 'lyr' && B === 'lyrp') || (A === 'lyrp' && B === 'lyr')) { if (same) return null; }
    if (mA || mB) { const [x, y] = oi(A) <= oi(B) ? [A, B] : [B, A]; return x + '×' + y; }
    const k = [A, B].sort().join('|'), md = INK_PAIRS[k];
    if (!md) return null;
    if (md === 'diff' && same) return null;
    const [x, y] = oi(A) <= oi(B) ? [A, B] : [B, A];
    return x + '×' + y;
  }
  function pairs(items, nearPad) {   /* nearPad：贴近的外扩量（缺省 1.5；tv_v697col A6 用更宽的 2.5 判「谱面干净」） */
    const NP = nearPad || 1.5;
    const CELL = 16, grid = new Map(), out = [], near = [];
    items.forEach((it, i) => {
      const [x0, y0, x1, y1] = it.box;
      for (let gx = Math.floor((x0 - 2) / CELL); gx <= Math.floor((x1 + 2) / CELL); gx++)
        for (let gy = Math.floor((y0 - 2) / CELL); gy <= Math.floor((y1 + 2) / CELL); gy++) {
          const k = gx + ',' + gy; let L = grid.get(k); if (!L) grid.set(k, L = []); L.push(i);
        }
    });
    const seen = new Set();
    grid.forEach(L => {
      for (let p = 0; p < L.length; p++) for (let q = p + 1; q < L.length; q++) {
        const i = Math.min(L[p], L[q]), j = Math.max(L[p], L[q]); const sk = i * 1e6 + j;
        if (seen.has(sk)) continue; seen.add(sk);
        const a = items[i], b = items[j];
        const cat = rule(a, b); if (!cat) continue;
        const ov = a.box[0] < b.box[2] + 2 && b.box[0] < a.box[2] + 2 && a.box[1] < b.box[3] + 2 && b.box[1] < a.box[3] + 2;
        if (!ov) continue;
        const h = hit(a, b);
        if (h.n >= 2 && h.area >= 0.2) { out.push({ cat, a: i, b: j, area: +h.area.toFixed(2) }); continue; }
        /* 贴近：记号 × 墨迹不相交，但记号框外扩 1.5px 碰到墨迹；
           v69.7 验收 B1：谱表上下的避让记号（AVM：踏板 / 力度类 / 发夹 / 标注 / 八度线）× 和弦名（框 + 字，避让把它当墨迹）同样量贴近 */
        const mA = MARK.has(a.cls), mB = MARK.has(b.cls);
        if (mA !== mB) { const [m, k2] = mA ? [a, b] : [b, a]; const h2 = hit(m, k2, NP); if (h2.n >= 1) near.push({ cat, a: i, b: j }); }
        else if (mA && mB && (a.cls === 'chord') !== (b.cls === 'chord') && (AVM.has(a.cls) || AVM.has(b.cls))) {
          const [m, k2] = a.cls === 'chord' ? [b, a] : [a, b]; const h2 = hit(m, k2, NP); if (h2.n >= 1) near.push({ cat, a: i, b: j }); }
      }
    });
    return { out, near };
  }
  /* 语义 / 几何度量 */
  function metrics(svg, items, song0, r) {
    const SG = 7.5, res = {};
    const byKey = new Map(); items.forEach(it => { let L = byKey.get(it.key); if (!L) byKey.set(it.key, L = []); L.push(it); });
    const hitRect = (vi, mi, ci) => svg.querySelector(`rect[data-row="vox"][data-vi="${vi}"][data-mi="${mi}"][data-ci="${ci}"][data-staffb]`);
    /* M1 符干长度（线距）：自离符尾最近的符头量到符干端；单符干（不在符杠组）< 3.25 记一处；符杠组另计（只打印） */
    const st = { single: [], beamed: [] };
    items.filter(it => it.cls === 'stem' && it.ln).forEach(it => {
      const heads = (byKey.get(it.key) || []).filter(h => h.cls === 'head' && h.tr);
      if (!heads.length) return;
      const [, y1, , y2] = it.ln, up = y2 < y1, hy = heads.map(h => h.tr[1]);
      const len = up ? (Math.min(...hy) - y2) / SG : (y2 - Math.max(...hy)) / SG;
      const beamed = !(byKey.get(it.key) || []).some(h => h.cls === 'flag') && (() => {
        const col = (((song0.measures[it.mi] || {}).voxes || [])[it.vi] || [])[it.ci]; return col && col.dur >= 8; })();
      (beamed ? st.beamed : st.single).push({ it, len: +len.toFixed(2), up });
    });
    res.stemShort = st.single.filter(s => s.len < 3.25).map(s => ({ a: s.it, v: s.len }));
    res.stemShortBeamed = st.beamed.filter(s => s.len < 2.75).map(s => ({ a: s.it, v: s.len }));
    /* M2 整小节休止上的延长号：延长号中心与全休止中心横向差 > 1.5 */
    res.fermRest = [];
    items.filter(it => it.cls === 'ferm').forEach(f => {
      const rw = (byKey.get(f.vi + ':' + f.mi + ':-1') || []).find(x => x.cls === 'rest');
      if (!rw) return;
      const d = Math.abs((f.box[0] + f.box[2]) / 2 - (rw.box[0] + rw.box[2]) / 2);
      if (d > 1.5) res.fermRest.push({ a: f, v: +d.toFixed(1) });
    });
    /* M3 跨小节延音（行内或跨行）的和弦：延音进来的音又写了临时记号 */
    res.tieAcc = [];
    (song0.voxNotations || []).forEach((nt, vi) => {
      if (!(nt === 'staff' || nt === 'bass' || nt === 'alto')) return;
      song0.measures.forEach((m, mi) => {
        if (!mi) return;
        const c0 = ((m.voxes || [])[vi] || [])[0], pc = ((song0.measures[mi - 1].voxes || [])[vi] || []), l = pc[pc.length - 1];
        if (!c0 || !c0.deg || !l || !l.deg) return;
        const sameP = (x, y) => x && y && x.deg === y.deg && (x.oct || 0) === (y.oct || 0) && (x.acc || '') === (y.acc || '');
        const tin = [];
        const allL = [l].concat((l.adds || []).filter(a => a && a.deg));
        [c0].concat((c0.adds || []).filter(a => a && a.deg)).forEach(n => {
          const src = allL.find(x => sameP(x, n));
          if (src && src.tie) tin.push(n);   /* 主音看 l.tie、附加音看 a.tie（与刻版 tiedIn0 / 和音逐音连音弧同口径） */
        });
        if (!tin.length) return;
        const hr = hitRect(vi, mi, 0); if (!hr) return;
        const sB = +hr.getAttribute('data-staffb'), sBot = +hr.getAttribute('data-sbot');
        const keep = song; let K; try { song = song0; K = staffKeyInfoAt(mi); } finally { song = keep; }
        const accs = (byKey.get(vi + ':' + mi + ':0') || []).filter(x => x.cls === 'acc' && x.tr);
        tin.forEach(n => {
          const keep2 = song; let s2; try { song = song0; s2 = n === c0 ? staffStep(c0, K) : K.step0 + (n.deg - 1) + (n.oct || 0) * 7 + ottStep(c0); } finally { song = keep2; }
          const y = sB - (s2 - sBot) * (SG / 2);
          const a = accs.find(x => Math.abs(x.tr[1] - y) < 0.3);
          if (a) res.tieAcc.push({ a, v: c0.adds && c0.adds.length ? 'chord' : 'single' });
        });
      });
    });
    /* M4 行首换谱号：系统首小节第 0 列的换谱号画成小号中途谱号（行首谱号仍是旧谱号） */
    const rowFirst = new Set((r.sysMea || []).map(x => x[0]));
    res.rowClef = items.filter(it => it.cls === 'clefm' && it.ci === 0 && rowFirst.has(it.mi)).map(a => ({ a }));
    /* M5 人声（有歌词的五线谱声部）力度类记号画在谱表下方（把歌词推远） */
    const lyrV = new Set(); song0.measures.forEach(m => (m.voxes || []).forEach((cs, vi) => (cs || []).forEach(c => { if (c && (c.lyrics || []).some(x => x && String(x).trim())) lyrV.add(vi); })));
    res.vocalDynBelow = [];
    const dynSeen = new Set();
    /* 跨行的发夹 / cresc. 虚线续段画在终点那一行：按元素所在那一行（离它最近的谱表）比，不拿起点列那一行的谱表底线比 */
    const sBs = {}; const sBof = vi => sBs[vi] || (sBs[vi] = [...new Set([...svg.querySelectorAll(`rect[data-row="vox"][data-vi="${vi}"][data-staffb]`)].map(r => +r.getAttribute('data-staffb')))]);
    items.filter(it => ['dyn', 'hairpin', 'dtext', 'tempo', 'expr'].includes(it.cls) && lyrV.has(it.vi)).forEach(it => {
      if (dynSeen.has(it.key + it.cls)) return;
      const hr = hitRect(it.vi, it.mi, it.ci); if (!hr) return;
      const cy = (it.box[1] + it.box[3]) / 2, L = sBof(it.vi);
      const sB = L.length ? L.reduce((b, v) => Math.abs(v - 15 - cy) < Math.abs(b - 15 - cy) ? v : b, L[0]) : +hr.getAttribute('data-staffb');
      if (it.box[1] > sB) { dynSeen.add(it.key + it.cls); res.vocalDynBelow.push({ a: it }); }
    });
    /* M6 整组在一条符杠下的连音仍画弧线（有符杠的连音应只写数字） */
    res.tupArcBeamed = [];
    items.filter(it => it.cls === 'tup' && it.tag === 'path' && !it.el.hasAttribute('data-tupn')).forEach(t => {   /* v70.7 连音数字字形（path[data-tupn]）不是弧 */
      const bm = items.find(b => b.cls === 'beam' && b.vi === t.vi && b.mi === t.mi && b.box[0] <= t.box[0] + 3 && b.box[2] >= t.box[2] - 3);
      if (bm) res.tupArcBeamed.push({ a: t });
    });
    /* M7 歌词：段号不写「1.」/ 段号贴首字（净距 <3）；同一行相邻音节相贴（净距 <2，含相交）；标点与词之间有空隙（>1.5） */
    res.verseFmt = []; res.verseGap = []; res.lyrTight = []; res.puncGap = [];
    const lyrs = items.filter(it => it.cls === 'lyr' || it.cls === 'lyrp');
    items.filter(it => it.cls === 'verse').forEach(v => {
      if (!/\.$/.test(v.txt.trim())) res.verseFmt.push({ a: v });
      const cy = (v.box[1] + v.box[3]) / 2;
      const nx = lyrs.filter(l => l.box[1] < cy && l.box[3] > cy && l.box[0] >= v.box[0]).sort((p, q) => p.box[0] - q.box[0])[0];
      if (nx && nx.box[0] - v.box[2] < 3) res.verseGap.push({ a: v, b: nx, v: +(nx.box[0] - v.box[2]).toFixed(1) });
    });
    const rows = new Map();
    lyrs.forEach(l => { const k = Math.round(+l.el.getAttribute('y')) + ':' + l.vi; let L = rows.get(k); if (!L) rows.set(k, L = []); L.push(l); });
    rows.forEach(L => {
      L.sort((p, q) => p.box[0] - q.box[0]);
      for (let i = 1; i < L.length; i++) {
        const p = L[i - 1], q = L[i];
        if (p.key === q.key) {
          /* 标点空隙＝标点实际起笔 x − 「词（去掉尾空格）照常排字时标点该在的 x」：词以 text-anchor middle 排在 nx，标点紧接其后才是自然间距（字体自带的字间距不算空隙） */
          if (p.cls === 'lyr' && q.cls === 'lyrp') {
            const c = ctx2(), cs = getComputedStyle(p.el), SC = 16; c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + ((parseFloat(cs.fontSize) || 16) * SC) + 'px ' + cs.fontFamily;
            const full = c.measureText(p.txt).width / SC, trim = c.measureText(p.txt.replace(/\s+$/, '')).width / SC;
            const extra = +q.el.getAttribute('x') - (+p.el.getAttribute('x') - full / 2 + trim);
            if (extra > 1.5) res.puncGap.push({ a: p, b: q, v: +extra.toFixed(1) });
          }
          continue;
        }
        if (q.box[0] - p.box[2] < 2) res.lyrTight.push({ a: p, b: q, v: +(q.box[0] - p.box[2]).toFixed(1) });
      }
    });
    return res;
  }
  const desc = it => it && { cls: it.cls, vi: it.vi, mi: it.mi, ci: it.ci, txt: it.txt, box: it.box.map(v => +v.toFixed(1)), tr: it.tr || undefined };

  /* v70.9 第 0 步 0b（规格 §3.12 ⑤，只报告；b 合入时进门）度量 M14–M20。items＝本份谱全部带标记的叶子元素（含简谱 / 六线谱行），r＝离屏返回值（sysMea）。
     M14 jpArcClr  简谱弧（连音线 / 连音弧：jp 的 tie / tup 路径，不含连音数字字形与纸色衬底）的墨迹框下沿 → 跨度内（横向重叠）同一行、中心在弧中心之下的其余简谱墨迹
                   （歌词除外）框上沿，净空 <1.5px 记 1（每条弧取最小，v＝净空，负＝相交）；
     M15 chordClr  和弦框（同列 chord 元素的并框）与 音符 / 加线 / 房子 / 排练号 / 段落记号 / 转调 / 速度 的框净空 <1.5px（框间距，相交为 0），
                   每个和弦对每个子类记 1，v＝「子类 净空」；子类：音符＝其余墨迹类（数字、符头、符干…）、加线＝ledger、速度＝tempo，
                   nav 按 data-gnv：volta / rptN→房子，label→排练号，segno / coda / navTxt→段落记号，keyTo→转调；
     M16 chordBase 同一系统（sysMea）同一行（声部）里和弦文字基线（text 的 y，经 CTM）最高与最低差 >0.05px，每系统每行记 1，v＝高差；
     M17 jpDotY    简谱附点（同列 jmark / jdash 圆点、左缘在主数字字墨右缘之右）圆心与主数字字墨中部纵向差 |Δy| >1px，v＝Δy（正＝偏下）；主数字＝同列 y 最大的 jnum；
     M18 jpDashDot 同一列既有增时线（jdash 线段）又有附点（同 M17 判法；混写时点标 jdash），每列记 1，v＝增时线条数；
     M19 jpRestBig x/8 拍（beats ∈ {6, 9, 12}）简谱行里时值 ≥2 大拍（≥6 个八分、整大拍）的休止列，印出的「0」个数或其右侧附点个数 ≠ 大拍数，每列记 1，v＝「0 个数 / 附点数 / 应为」；
     M20 lyrAnchor 简谱歌词（text-anchor middle 的 lyr）锚点 x 与同列主数字锚点 x 差 >0.5px，v＝Δx；另记 lyrInk（只报告，不列入 METRICS）：字墨中心差 >0.5px */
  function jpMetrics(items, song0, r) {
    const out = { jpArcClr: [], chordClr: [], chordBase: [], jpDotY: [], jpDashDot: [], jpRestBig: [], lyrAnchor: [], lyrInk: [] };
    if (!song0) return out;
    const jp = items.filter(it => it.jp && !it.tab), byKey = new Map();
    jp.forEach(it => { const k = it.vi + ':' + it.mi + ':' + it.ci; let L = byKey.get(k); if (!L) byKey.set(k, L = []); L.push(it); });
    const cyOf = it => (it.box[1] + it.box[3]) / 2, cxOf = it => (it.box[0] + it.box[2]) / 2;
    const xOv = (a, b) => a.box[0] < b.box[2] && b.box[0] < a.box[2];
    const gap = (a, b) => { const dx = Math.max(0, b[0] - a[2], a[0] - b[2]), dy = Math.max(0, b[1] - a[3], a[1] - b[3]); return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy); };
    const ptOf = (it, x, y) => { const M = it.Minv ? it.Minv.inverse() : rootInvOf(it.el).multiply(it.el.getScreenCTM()); const q = new DOMPoint(x, y).matrixTransform(M); return [q.x, q.y]; };
    const anchor = it => ptOf(it, +it.el.getAttribute('x') || 0, +it.el.getAttribute('y') || 0);
    const mainNum = L => { const N = (L || []).filter(x => x.cls === 'jnum' && x.kind === 'text'); return N.length ? N.reduce((a, b) => (b.box[3] > a.box[3] ? b : a)) : null; };
    const augDots = (L, n) => (L || []).filter(x => (x.cls === 'jmark' || x.cls === 'jdash') && x.tag === 'circle' && n && x.box[0] >= n.box[2] - 0.5);   /* 增时线后面的点（JP9 混写）标的是 jdash */
    /* M14 */
    const arcs = jp.filter(it => (it.cls === 'tie' || it.cls === 'tup') && it.kind === 'geom' && it.tag === 'path' && !it.el.hasAttribute('data-tupn'));
    const below = jp.filter(it => it.cls !== 'tie' && it.cls !== 'tup' && !/^(lyr|lyrp|verse|lyrhy|lyrext)$/.test(it.cls) && !(it.kind === 'geom' && !it.strokeOn && /--paper/.test(it.el.getAttribute('fill') || '')));
    arcs.forEach(a => { const cy = cyOf(a); let mn = Infinity, w = null;
      below.forEach(b => { if (b.vi !== a.vi || !xOv(a, b) || cyOf(b) <= cy) return; const d = b.box[1] - a.box[3]; if (d < mn) { mn = d; w = b; } });
      if (w && mn < 1.5) out.jpArcClr.push({ a, b: w, v: +mn.toFixed(2) }); });
    /* M15 / M16：和弦（五线谱行与简谱行都算） */
    const chG = new Map(); items.filter(it => it.cls === 'chord' && !it.tab).forEach(it => { let L = chG.get(it.key); if (!L) chG.set(it.key, L = []); L.push(it); });
    const sub = it => { if (it.cls === 'ledger') return '加线'; if (it.cls === 'tempo') return '速度';
      if (it.cls === 'nav') return /^(volta|rptN)$/.test(it.gnv) ? '房子' : it.gnv === 'label' ? '排练号' : it.gnv === 'keyTo' ? '转调' : '段落记号';
      if (INK.has(it.cls)) return '音符'; return null; };
    const others = items.filter(it => !it.tab && it.cls !== 'chord' && sub(it) && !(it.kind === 'geom' && !it.strokeOn && /--paper/.test(it.el.getAttribute('fill') || '')));
    chG.forEach(L => { const bx = [Math.min(...L.map(x => x.box[0])), Math.min(...L.map(x => x.box[1])), Math.max(...L.map(x => x.box[2])), Math.max(...L.map(x => x.box[3]))];
      const best = {};
      others.forEach(o => { if (o.box[0] > bx[2] + 2 || o.box[2] < bx[0] - 2 || o.box[1] > bx[3] + 2 || o.box[3] < bx[1] - 2) return; const g = gap(bx, o.box); if (g >= 1.5) return;
        const k = sub(o); if (!best[k] || g < best[k].g) best[k] = { g, o }; });
      Object.entries(best).forEach(([k, z]) => out.chordClr.push({ a: L[0], b: z.o, v: k + ' ' + z.g.toFixed(2) })); });
    { const SM = (r && r.sysMea) || window.__gcSysMea || [], sOf = mi => SM.findIndex(q => mi >= q[0] && mi <= q[1]), byS = new Map();
      chG.forEach(L => { const t = L.find(x => x.kind === 'text'); if (!t) return; const y = anchor(t)[1], k = sOf(t.mi) + ':' + t.vi; let A = byS.get(k); if (!A) byS.set(k, A = []); A.push({ t, y }); });
      byS.forEach(A => { if (A.length < 2) return; const ys = A.map(z => z.y), d = Math.max(...ys) - Math.min(...ys); if (d > 0.05) out.chordBase.push({ a: A[0].t, v: +d.toFixed(2) }); }); }
    /* M17 / M18 */
    byKey.forEach(L => { const n = mainNum(L); if (!n) return; const dots = augDots(L, n), my = cyOf(n);
      dots.forEach(d => { const dy = cyOf(d) - my; if (Math.abs(dy) > 1) out.jpDotY.push({ a: d, b: n, v: +dy.toFixed(2) }); });
      const dash = L.filter(x => x.cls === 'jdash' && x.tag === 'line');
      if (dash.length && dots.length) out.jpDashDot.push({ a: n, v: dash.length }); });
    /* M19 */
    { const NT = song0.voxNotations || [];
      (song0.measures || []).forEach((m, mi) => { let mt = null; try { const keep = song; song = song0; try { mt = meaMeter(mi); } finally { song = keep; } } catch (_) {}
        if (!mt || mt.unit !== 8 || ![6, 9, 12].includes(mt.beats)) return;
        (m.voxes || []).forEach((cs, vi) => { if (isStaffNota(NT[vi])) return;
          (cs || []).forEach((c, ci) => { if (!c || c.deg || c.hid) return; let e8 = NaN; try { e8 = beatsOf(c, 8); } catch (_) {}
            if (!(e8 >= 6) || Math.abs(e8 / 3 - Math.round(e8 / 3)) > 1e-6) return;
            const L = byKey.get(vi + ':' + mi + ':' + ci) || [], zs = L.filter(x => x.kind === 'text' && (x.txt || '').trim() === '0');
            const dots = L.filter(x => x.cls === 'jmark' && x.tag === 'circle' && zs.some(z => x.box[0] >= z.box[2] - 0.5 && Math.abs(cyOf(x) - cyOf(z)) < 8)), k = Math.round(e8 / 3);
            if (zs.length !== k || dots.length < k) out.jpRestBig.push({ a: zs[0] || L[0] || { vi, mi, ci, box: [0, 0, 0, 0], el: null }, v: zs.length + '/' + dots.length + '/' + k }); }); }); }); }
    /* M20 */
    jp.filter(it => it.cls === 'lyr' && it.kind === 'text' && getComputedStyle(it.el).textAnchor === 'middle').forEach(l => {
      const n = mainNum(byKey.get(l.vi + ':' + l.mi + ':' + l.ci)); if (!n) return;
      const dA = anchor(l)[0] - anchor(n)[0], dI = cxOf(l) - cxOf(n);
      if (Math.abs(dA) > 0.5) out.lyrAnchor.push({ a: l, b: n, v: +dA.toFixed(2) });
      if (Math.abs(dI) > 0.5) out.lyrInk.push({ a: l, b: n, v: +dI.toFixed(2) }); });
    return out;
  }
  /* 排一份谱并普查：sample={name, song}（song 先经 migrate 规范化）；opt.svg＝直接普查已有的谱面 svg（如编辑器 #score，调用方先开 __pyqGeom 再 render） */
  window.__gcRun = (sample, opt) => {
    opt = opt || {};
    let svg = opt.svg ? document.querySelector(opt.svg) : null, host = null, r = {}, song0 = null;
    if (!svg) {
      host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-30000px;top:0;width:4000px;pointer-events:none';
      svg = document.createElementNS(NS, 'svg'); host.appendChild(svg); document.body.appendChild(host);
      song0 = migrate(JSON.parse(JSON.stringify(sample.song)));
      window.__pyqGeom = true;
      /* v70.7 B 组（基石方案 §3.5 ③）opt.pageW＝直接给版宽（编辑器固定版宽 870）；只给 paperW＝容器宽（版宽＝paperW−30，v70.6 及以前的口径）；都不给＝版宽 870 */
      try { r = renderOffscreen({ song: song0, target: svg, pageW: opt.pageW || (opt.paperW ? 0 : 870), paperW: opt.paperW || 0, crop: true }) || {}; } finally { window.__pyqGeom = false; }
      const vb = svg.viewBox.baseVal; svg.setAttribute('width', vb.width); svg.setAttribute('height', vb.height);
    } else { song0 = song; r = { sysMea: (window.__gcSysMea || []) }; }
    let items = collect(svg);
    /* v70.7 审核修 M13 简谱跳音 × 八度点：简谱行（纯简谱 / 对照谱简谱行）的跳音画成圆点（circle），与高音点同形。
       v70.8 改判据进门（规格 §2.9 JP2 / §4.3 有意迁移）：简谱行的演奏法记号（跳音 / 顿音 / 保持 / 重音 / 顿强）一个不许是圆点，且与同列最近的八度点（jmark 圆点）
       圆心纵距 ≥4px——违反的逐个列出（v＝纵距，同列没有八度点记 -1；是圆点的一律算）。按 jp 元素算（在拿掉简谱行之前） */
    const jpStacc = [];
    { const NT1 = (song0 && song0.voxNotations) || [];
      items.filter(it => it.cls === 'artic' && !it.tab && song0 && !isStaffNota(NT1[it.vi])).forEach(a => {
        const cy = (a.box[1] + a.box[3]) / 2;
        const dd = items.filter(o => o.cls === 'jmark' && o.tag === 'circle' && o.key === a.key).map(o => Math.abs((o.box[1] + o.box[3]) / 2 - cy));
        const v = dd.length ? +Math.min(...dd).toFixed(1) : -1;
        if (a.tag === 'circle' || (v >= 0 && v < 4)) jpStacc.push({ a, v });
      }); }
    /* v70.7 审核修 M12 连字符缺失（Gould：同一词的音节之间必须有连字符）：本段有后续音节（lyrSylNext）且带位 1 的音节，在画出的那一段（同列 lyr 文字的基线 −5.2）
       必须有 lyrhy；按数据数、不分五线谱 / 简谱行（在拿掉简谱行之前算） */
    const hyMiss = [];
    if (song0 && typeof lyrSylAt === 'function') {
      const byK = new Map(); items.forEach(it => { if (it.cls !== 'lyr' && it.cls !== 'lyrhy') return; const k = it.vi + ':' + it.mi + ':' + it.ci; let L = byK.get(k); if (!L) byK.set(k, L = []); L.push(it); });
      (song0.measures || []).forEach((m, mi) => ((m.voxes || [])).forEach((cs, vi) => (cs || []).forEach((c, ci) => {
        const LL = byK.get(vi + ':' + mi + ':' + ci); if (!LL) return;
        const ys = [...new Set(LL.filter(x => x.cls === 'lyr').map(x => +x.el.getAttribute('y')))].sort((a, b) => a - b);
        const lis = []; for (let li = 0; li < (song0.lyricLines || 0); li++) { const t = (c.lyrics || [])[li]; if (t && String(t).trim()) lis.push(li); }
        if (ys.length !== lis.length) return;   /* 层词与宿主相同只印一行等：对不上行就不判 */
        lis.forEach((li, k) => {
          if (!(lyrSylAt(c, li) & 1) || !lyrSylNext(song0, vi, li, mi, ci)) return;
          const y = ys[k] - 5.2, lyr = LL.find(x => x.cls === 'lyr' && +x.el.getAttribute('y') === ys[k]);
          if (!LL.some(x => x.cls === 'lyrhy' && Math.abs(+x.el.getAttribute('y1') - y) < 0.3)) hyMiss.push({ a: lyr, v: li });
        });
      })));
    }
    /* v70.7：纯简谱行（声部不是五线谱）的元素标 jp——类别对记 J/、不进五线谱的度量（M7 段号「1.」等是五线谱口径）。
       opt.jp 不给（缺省）时把简谱行的元素（纯简谱行全部、对照谱简谱行的 jnum 等）整个拿掉——普查结果与 v70.6 相同（既有套件的「全部类别 0」不受影响）；J 段传 jp:true */
    const NT0 = (song0 && song0.voxNotations) || [], JS = new Set(CFG.JINK || []);
    items.forEach(it => { it.jp = !it.tab && !!song0 && (!isStaffNota(NT0[it.vi]) || /:j$/.test(it.key)); });   /* v70.9 第 0 步 0b：data-gq 末尾「:j」＝对照谱简谱行的连音线 / 连音弧 */
    const jpM = jpMetrics(items, song0, r);   /* v70.9 第 0 步 0b（规格 §3.12 ⑤）度量 M14–M20：按 jp 元素算（在拿掉简谱行之前） */
    if (!opt.jp) items = items.filter(it => !it.jp && !it.tab && !JS.has(it.cls));
    const P = pairs(items, opt.nearPad), Mx = metrics(svg, items.filter(it => !it.jp && !it.tab), song0, r);
    Mx.lyrHyMiss = hyMiss;
    Mx.jpStaccDot = jpStacc;
    Object.assign(Mx, jpM);
    let lbl = null; try { lbl = meaNoBuild(song0).lbl; } catch (_) {}
    const mno = mi => lbl && lbl[mi] ? String(lbl[mi]) : (mi + 1) + '（不编号）';
    const cnt = {}; items.forEach(it => { cnt[it.cls] = (cnt[it.cls] || 0) + 1; });
    const ex = (a, b) => ({ m: mno(a.mi), mi: a.mi, vi: a.vi, ci: a.ci, a: desc(a), b: desc(b) });
    const out = {
      name: sample ? sample.name : opt.svg, nItems: items.length, cnt, svgH: svg.viewBox.baseVal.height,
      pairs: P.out.map(x => Object.assign({ cat: x.cat, area: x.area }, ex(items[x.a], items[x.b]))),
      near: P.near.map(x => Object.assign({ cat: x.cat }, ex(items[x.a], items[x.b]))),
      metrics: Object.fromEntries(Object.entries(Mx).map(([k, L]) => [k, L.map(x => Object.assign({ v: x.v }, ex(x.a, x.b || x.a)))])),
    };
    if (opt.keep) { window.__gcLast = { svg, host, items }; } else if (host) host.remove();
    return out;
  };
  window.__gcPresets = () => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: p.make() }));

  /* v70.9 第 0 步 0b（规格 docs/spec-2026-12-v709.md §1.0「墨迹所需」量尺 inkNeed；a 的 V1–V3 / V13、b 的 B-8 / JS3 共用，不各写一份，不读引擎内部值）：
     相邻两条五线谱行（vu 在上、vl 在下，同一系统）的「谱线到谱线所需净距」need（px），只从普查墨迹框（data-g / data-gq，collect() 同一口径）算：
       上一行的每个墨迹框取「下缘 − 本行底线」，下一行的取「本行顶线 − 上缘」；横向重叠（两框各外扩 hx＝0.25 sp）的每一对，
       need＝两数之和＋净空（上一行的框是歌词类 lyr / lyrp / verse / lyrhy / lyrext 时取 P14＝1.5 sp，其余 P5＝0.5 sp），取最大。
       两行的谱表框也算墨迹（上一行谱表框底＝底线、下一行谱表框顶＝顶线，横向＝本行谱线 x 范围）；花括号、方括号、首行声部名不算（D-10）；
       层（data-gst）的墨迹记进宿主行；六线谱行（data-gq 以 T 开头）不算；元素按纵向位置归到本声部最近的那条谱表（跨系统续段按画在哪一行算）。
       参照线：底线＝data-staffb，顶线＝底线 − 30（4 个线距）。
     spec：页内 svg 选择器（已开 __pyqGeom 排好的谱面，如 '#score'；系统划分用 opt.sysMea，没有就按各行首小节聚类）
           或 {song}（在这里离屏排：GEOM_ON、pageW＝opt.pageW||870、crop:false）。
     opt.pairs：缺省＝同系统 vi 相邻（vu＝vl−1）且两行都是五线谱行（非对照谱 dual、非层）的每一对；或 [[vu, vl], …] 只算这些行对（vu<vl，中间不许隔五线谱以外的行）。
     返回 {pairs:[{si, m0, vu, vl, need, cur, by, top?}], rows, sysMea}：cur＝实际谱线距（下一行顶线 − 上一行底线），by＝定出 need 的那一对（类别 / 小节 / 文字），
     opt.top＝N 时另给前 N 个最大的墨迹对（排查用）。不取整（引擎取到 0.5px，§2.4.3） */
  const INK_LYR = new Set(['lyr', 'lyrp', 'verse', 'lyrhy', 'lyrext']), INK_OUT = new Set(['brace', 'bracket', 'rowname']);
  /* 墨迹块（need 用真墨迹，比普查相交判定用的外接框更贴）：
     · 无 transform 的路径 / 折线 / 多边形宽 >4px（符杠、连音线 / 圆滑线、连音弧、发夹、虚线…）沿轮廓每 0.75px 取点、按 x 切 4px 竖条，每条取纵向极值（描边加半线宽）——
       斜符杠的外接框顶是全长最高点，落在别的音上方会虚报（同引擎 avSeg「宽路径切成 ≤4px 竖条」）；
     · 线段按端点与线宽解析（横 / 竖线不外扩那 0.5px；斜线同样切竖条）；
     · 带子节点（tspan）的文字逐个文字节点按 canvas 实际字墨量（普查 collect 对它们用 getBBox，是字体行框，下缘含整个下伸部）；
     · 其余（SMuFL 字形〔带 transform〕、rect、circle、简单文字）用 collect 的框（简单文字本来就是 canvas 实际字墨；描边元素去掉普查的 +0.5） */
  const inkPieces = it => {
    const el = it.el, tag = it.tag, M = () => it.Minv.inverse();
    if (it.kind === 'text') {
      if (!el.children.length || el.hasAttribute('dominant-baseline')) return [it.box];
      try {
        const c = ctx2(), SC = 16, Mx = rootInvOf(el).multiply(el.getScreenCTM()); let idx = 0, bx = null;
        const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          const t = n.nodeValue || '', len = t.length; if (!len) continue;
          if (t.trim()) { const cs = getComputedStyle(n.parentNode), fs = parseFloat(cs.fontSize) || 10;
            c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + (fs * SC) + 'px ' + cs.fontFamily; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            const m = c.measureText(t), P = el.getStartPositionOfChar(idx);
            const b = mapBox(Mx, P.x - m.actualBoundingBoxLeft / SC, P.y - m.actualBoundingBoxAscent / SC, P.x + m.actualBoundingBoxRight / SC, P.y + m.actualBoundingBoxDescent / SC);
            bx = bx ? [Math.min(bx[0], b[0]), Math.min(bx[1], b[1]), Math.max(bx[2], b[2]), Math.max(bx[3], b[3])] : b; }
          idx += len; }
        return [bx || it.box];
      } catch (_) { return [it.box]; }
    }
    const cs = getComputedStyle(el), sw = it.strokeOn ? (parseFloat(cs.strokeWidth) || 1) : 0, hw = sw / 2;
    if (tag === 'line') {
      const [x1, y1, x2, y2] = it.ln, cap = it.strokeOn && cs.strokeLinecap !== 'butt' ? hw : 0, Mm = M();
      const P = (x, y) => new DOMPoint(x, y).matrixTransform(Mm);
      const a = P(x1, y1), b = P(x2, y2);
      if (Math.abs(a.y - b.y) < 0.01 || Math.abs(a.x - b.x) < 0.01) return [[Math.min(a.x, b.x) - (Math.abs(a.x - b.x) < 0.01 ? hw : cap), Math.min(a.y, b.y) - (Math.abs(a.y - b.y) < 0.01 ? hw : cap),
        Math.max(a.x, b.x) + (Math.abs(a.x - b.x) < 0.01 ? hw : cap), Math.max(a.y, b.y) + (Math.abs(a.y - b.y) < 0.01 ? hw : cap)]];
      const out = [], x0 = Math.min(a.x, b.x), xe = Math.max(a.x, b.x), yAt = x => a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
      for (let sx = x0; sx < xe; sx += 4) { const ex = Math.min(xe, sx + 4), ya = yAt(sx), yb = yAt(ex); out.push([sx, Math.min(ya, yb) - hw, ex, Math.max(ya, yb) + hw]); }
      return out;
    }
    if (it.box[2] - it.box[0] <= 4 || el.hasAttribute('transform') || !(tag === 'path' || tag === 'polygon' || tag === 'polyline') || typeof el.getTotalLength !== 'function') {
      return [it.strokeOn ? [it.box[0] + 0.5, it.box[1] + 0.5, it.box[2] - 0.5, it.box[3] - 0.5] : it.box];
    }
    const Mm = M(), L = el.getTotalLength(), n = Math.max(8, Math.min(6000, Math.ceil(L / 0.75))), S = new Map();
    for (let i = 0; i <= n; i++) { const q = el.getPointAtLength(L * i / n).matrixTransform(Mm), k = Math.floor(q.x / 4);
      let z = S.get(k); if (!z) S.set(k, z = [Infinity, Infinity, -Infinity, -Infinity]); z[0] = Math.min(z[0], q.x); z[1] = Math.min(z[1], q.y); z[2] = Math.max(z[2], q.x); z[3] = Math.max(z[3], q.y); }
    return [...S.values()].map(z => [z[0] - hw, z[1] - hw, z[2] + hw, z[3] + hw]);
  };
  const finiteBox = b => b && b.length === 4 && b.every(Number.isFinite);
  const rootInvOf = el => el.ownerSVGElement ? (() => { let r = el.ownerSVGElement; while (r.ownerSVGElement) r = r.ownerSVGElement; return r.getScreenCTM().inverse(); })() : new DOMMatrix();
  window.__gcInkNeed = (spec, opt) => {
    opt = opt || {};
    const SP = 7.5, HX = (opt.hx != null ? opt.hx : 0.25) * SP, CLR = (opt.clr != null ? opt.clr : 0.5) * SP, CLRL = (opt.clrLyr != null ? opt.clrLyr : 1.5) * SP;
    let svg = null, host = null, song0 = null, sysMea = opt.sysMea || null;
    if (typeof spec === 'string') { svg = document.querySelector(spec); song0 = song; }
    else if (spec && spec.song) {
      host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-30000px;top:0;width:4000px;pointer-events:none';
      svg = document.createElementNS(NS, 'svg'); host.appendChild(svg); document.body.appendChild(host);
      song0 = migrate(JSON.parse(JSON.stringify(spec.song)));
      const pw = opt.pageW || 870; let r = null;
      window.__pyqGeom = true;
      try { r = renderOffscreen({ song: song0, target: svg, pageW: pw, paperW: pw + 30, crop: false }) || {}; } finally { window.__pyqGeom = false; }
      const vb = svg.viewBox.baseVal; svg.setAttribute('width', vb.width); svg.setAttribute('height', vb.height);
      sysMea = r.sysMea || sysMea;
    }
    if (!svg || !song0) return null;
    try {
      const NT = song0.voxNotations || [], DU = song0.voxDual || [];
      let LAY = () => false;
      { const keep = song; try { song = song0; const LX = typeof vlCtx === 'function' ? vlCtx() : null; if (LX) { const f = new Set(); (song0.voxVoices || []).forEach((_, vi) => { if (LX.lay(vi)) f.add(vi); }); LAY = vi => f.has(vi); } } catch (_) {} finally { song = keep; } }
      const staffRow = vi => isStaffNota(NT[vi]) && !DU[vi] && !LAY(vi);
      /* 行实例＝(声部, 底线 y)：从点选热区 rect[data-row=vox][data-staffb] 收集；谱表框横向＝该底线上 stroke-width 0.8 谱线的 x 范围（没有就用热区范围） */
      const rows = new Map();
      svg.querySelectorAll('rect[data-row="vox"][data-staffb]').forEach(el => {
        const vi = +el.getAttribute('data-vi'), mi = +el.getAttribute('data-mi'), b = +el.getAttribute('data-staffb'), x = +el.getAttribute('x'), w = +el.getAttribute('width');
        const k = vi + '@' + b; let R = rows.get(k);
        if (!R) rows.set(k, R = { k, vi, b, t: b - 30, x0: x, x1: x + w, ms: new Set(), ink: [] });
        R.x0 = Math.min(R.x0, x); R.x1 = Math.max(R.x1, x + w); R.ms.add(mi);
      });
      const SL = [...svg.querySelectorAll('line[stroke-width="0.8"]')].map(l => ['x1', 'y1', 'x2', 'y2'].map(a => +l.getAttribute(a))).filter(q => Math.abs(q[1] - q[3]) < 0.01 && q[2] - q[0] > 20);
      rows.forEach(R => { const L = SL.filter(q => Math.abs(q[1] - R.b) < 0.06); R.fx0 = L.length ? Math.min(...L.map(q => q[0])) : R.x0; R.fx1 = L.length ? Math.max(...L.map(q => q[2])) : R.x1; R.m0 = Math.min(...R.ms); });
      const sysOf = mi => { if (sysMea) { const i = sysMea.findIndex(s => mi >= s[0] && mi <= s[1]); return i; } return -1; };
      /* 系统：有 sysMea 按它；没有就按行实例的首小节聚类（同一系统各行首小节相同） */
      const m0s = [...new Set([...rows.values()].map(R => R.m0))].sort((a, b) => a - b);
      rows.forEach(R => { R.si = sysMea ? sysOf(R.m0) : m0s.indexOf(R.m0); });
      const items = collect(svg);
      /* 元素归行：同一声部（层归宿主）里纵向离它最近的那条谱表（框中心到谱表带 [顶线, 底线] 的距离）——跨系统的续段（发夹 / cresc. 虚线 / 踏板线 / 延长线）
         data-gq 记的是起点小节，画在后面的系统里，不能按小节号归行 */
      const byVi = new Map(); rows.forEach(R => { let L = byVi.get(R.vi); if (!L) byVi.set(R.vi, L = []); L.push(R); });
      items.forEach(it => {
        if (it.tab || INK_OUT.has(it.cls)) return;
        if (!it.strokeOn && it.kind === 'geom' && /--paper/.test(it.el.getAttribute('fill') || '')) return;   /* 纸色衬底（连音数字背后挖空括线 / 弧的 rect）不是墨迹 */
        const L = byVi.get(it.gst ? +it.st : it.vi); if (!L) return;
        const cy = (it.box[1] + it.box[3]) / 2; let bd = Infinity, best = null;
        L.forEach(R => { const d = cy < R.t ? R.t - cy : cy > R.b ? cy - R.b : 0; if (d < bd) { bd = d; best = R; } });
        if (best) best.ink.push(it);
      });
      const bySys = new Map(); rows.forEach(R => { let L = bySys.get(R.si); if (!L) bySys.set(R.si, L = []); L.push(R); });
      const want = Array.isArray(opt.pairs) ? opt.pairs.map(p => p[0] + ':' + p[1]) : null;
      const dsc = it => it ? { cls: it.cls, mi: it.mi, ci: it.ci, vi: it.vi, txt: it.txt, box: it.box.map(v => +v.toFixed(1)) } : { cls: 'staff' };
      const out = [];
      [...bySys.keys()].sort((a, b) => a - b).forEach(si => {
        const L = bySys.get(si).slice().sort((a, b) => a.vi - b.vi), byVi = new Map(L.map(R => [R.vi, R]));
        const cand = want ? want.map(s => s.split(':').map(Number)) : L.filter(R => byVi.has(R.vi - 1)).map(R => [R.vi - 1, R.vi]);
        cand.forEach(([vu, vl]) => {
          const U = byVi.get(vu), D = byVi.get(vl);
          if (!U || !D || !staffRow(vu) || !staffRow(vl)) return;
          if (want) { for (let v = vu + 1; v < vl; v++) if (!LAY(v) && !staffRow(v)) return; }
          /* 下一行墨迹框按 16px 桶索引（只作索引，判定按真实横向范围外扩 hx） */
          const lo = [].concat(...D.ink.map(it => inkPieces(it).filter(finiteBox).map(b => [b[0], D.t - b[1], b[2], it]))).concat([[D.fx0, 0, D.fx1, null]]);
          const B = new Map(); lo.forEach(f => { for (let q = Math.floor((f[0] - HX) / 16), e = Math.floor((f[2] + HX) / 16); q <= e; q++) { let A = B.get(q); if (!A) B.set(q, A = []); A.push(f); } });
          const up = [].concat(...U.ink.map(it => inkPieces(it).filter(finiteBox).map(b => [b[0], b[3] - U.b, b[2], INK_LYR.has(it.cls) ? CLRL : CLR, it]))).concat([[U.fx0, 0, U.fx1, CLR, null]]);
          let d = -Infinity, arg = null; const TOP = opt.top > 0 ? [] : null;
          for (const e of up) { const seen = new Set();
            for (let q = Math.floor((e[0] - HX) / 16), z = Math.floor((e[2] + HX) / 16); q <= z; q++) { const A = B.get(q); if (!A) continue;
              for (const f of A) { if (seen.has(f)) continue; seen.add(f);
                if (f[0] - HX < e[2] + HX && e[0] - HX < f[2] + HX) { const v = e[1] + f[1] + e[3]; if (v > d) { d = v; arg = [e[4], f[3], e[3]]; }
                  if (TOP) TOP.push([+v.toFixed(2), (e[4] ? e[4].cls : 'staff') + ' [' + [e[0], e[1] + U.b, e[2]].map(z => z.toFixed(1)) + ']', (f[3] ? f[3].cls : 'staff') + ' [' + [f[0], D.t - f[1], f[2]].map(z => z.toFixed(1)) + ']']); } } } }
          out.push({ si, m0: sysMea && sysMea[si] ? sysMea[si][0] : U.m0, vu, vl, need: +d.toFixed(3), cur: +(D.t - U.b).toFixed(3),
            by: arg ? { a: dsc(arg[0]), b: dsc(arg[1]), clr: arg[2] } : null, top: TOP ? TOP.sort((a, b) => b[0] - a[0]).slice(0, opt.top) : undefined });
        });
      });
      return { pairs: out, rows: [...rows.values()].map(R => ({ si: R.si, vi: R.vi, b: R.b, n: R.ink.length, staff: staffRow(R.vi), cls: opt.top > 0 ? R.ink.reduce((o, it) => { o[it.cls] = (o[it.cls] || 0) + 1; return o; }, {}) : undefined })), sysMea };
    } finally { if (host) host.remove(); }
  };
  return true;
}

/* ---------------- 样本 ---------------- */
const LIB_PATH = path.join(__dirname, '..', '..', 'api', 'seed-library.json');
function libSamples() {
  const L = JSON.parse(fs.readFileSync(LIB_PATH, 'utf8'));
  return L.map(x => ({ name: x.title || x.data.title, id: x.id, song: x.data, kind: 'lib' }));
}
/* 压力小样：每份一个主题，专门把容易相撞的记号放到最容易撞的位置（低音加线、加线上方、密集临时记号、连音带词…） */
const V = (deg, dur, o) => Object.assign({ dur, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
const R = (dur, o) => V(0, dur, o);
const SONG = (title, voices, nots, meas, extra) => Object.assign({
  v: 3, title, singer: '', lyricist: '', composer: '', maker: '', key: 'C', beats: 4, unit: 4, tempo: 80, capo: 0, customChords: {},
  tabVoices: [], voxVoices: voices, voxNotations: nots, lyricLines: 1, measures: meas.map(vx => ({ tabs: [], voxes: vx })),
}, extra || {});
/* v70.7 B 组（§3.5 ⑦）对照谱压力小样（不进 allSamples，免得改动既有套件的样本集）：五线谱＋谱表下简谱行（voxDual），右手下加线低音、每小节踏板、8vb 线 */
function jpStressSamples() {
  const M = [];
  for (let k = 0; k < 6; k++) M.push([[V(5, 8, { oct: -1, ped: 'on', ott: k === 1 ? '8vb' : undefined, ottTo: k === 1 ? { mi: 2, ci: 3 } : undefined }), V(6, 8, { oct: -1 }), V(7, 8, { oct: -2 }), V(1, 8, { oct: -1 }),
    V(4, 8, { oct: -1, ped: 'off' }), V(3, 8, { oct: -1, ped: 'on' }), V(2, 8, { oct: -1 }), V(1, 8, { oct: -1, ped: k === 5 ? 'off' : undefined, lyrics: [''] })]]);
  /* 中音区（谱表下没有加线 → 简谱行紧贴谱表，踏板缺省高度正落在简谱数字上——v69.7 遗留的那一型） */
  const Mm = [];
  for (let k = 0; k < 6; k++) Mm.push([[V(3, 8, { ped: 'on', ott: k === 1 ? '8vb' : undefined, ottTo: k === 1 ? { mi: 2, ci: 3 } : undefined }), V(5, 8), V(4, 8), V(6, 8),
    V(5, 8, { ped: 'off' }), V(3, 8, { ped: 'on' }), V(7, 8), V(1, 8, { oct: 1, ped: k === 5 ? 'off' : undefined })]]);
  const one = SONG('对照谱踏板八度线', ['旋律'], ['staff'], Mm, { voxDual: [true], lyricLines: 0 });
  const two = SONG('对照谱钢琴', ['右手', '左手'], ['staff', 'bass'], M.map(vx => [vx[0], [V(1, 2, { oct: -2, ped: 'on' }), V(5, 2, { oct: -2, ped: 'off' })]]), { voxDual: [true, false], lyricLines: 0, voxGroups: [{ type: 'brace', from: 0, to: 1 }] });
  return [{ name: '压力·对照谱踏板八度线', kind: 'stress', song: one }, { name: '压力·对照谱钢琴踏板', kind: 'stress', song: two }];
}
function stressSamples() {
  const S = [];
  /* S1 钢琴大谱表：右手下加线低音 + 左手下加线低音 + 每小节踏板（天鹅之歌同型） */
  { const M = [];
    for (let k = 0; k < 6; k++) {
      const rh = [R(8, { ped: k ? 'off' : undefined }), V(6, 16, { oct: -1, ped: 'on' }), V(1, 16), V(5, 16, { oct: -1 }), V(3, 16, { oct: -1 }), R(8, { ped: 'off' }), V(4, 16, { oct: -1, ped: 'on' }), V(6, 16, { oct: -1 }), V(1, 16), V(4, 16, { oct: -1 })];
      const lh = [V(5, 4, { dotted: true, oct: -2, adds: [{ deg: 1, acc: '', oct: -1 }] }), V(1, 4, { dotted: true, oct: -2, ped: k === 5 ? 'off' : undefined })];
      M.push([rh, lh]);
    }
    S.push({ name: '压力·低音加线＋踏板', kind: 'stress', song: SONG('低音加线踏板', ['右手', '左手'], ['staff', 'bass'], M, { beats: 6, unit: 8, voxGroups: [{ type: 'brace', from: 0, to: 1 }] }) }); }
  /* S2 力度 / 发夹 / cresc. 文字虚线：落在下加线低音与上方高音下 */
  { const M = [];
    for (let k = 0; k < 6; k++) M.push([[V(5, 8, { oct: -1, dyn: ['p', 'f', 'mf', 'sfz', 'pp', 'ff'][k] }), V(6, 8, { oct: -1 }), V(3, 8, { oct: -1, dyn: k % 2 ? '<' : '>', dynTo: { mi: k, ci: 5 } }), V(1, 8), V(4, 8, { oct: -1, dyn: k === 2 ? 'cresc.' : k === 4 ? 'dim.' : undefined, dynTo: (k === 2 || k === 4) ? { mi: k + 1, ci: 2 } : undefined }), V(2, 8, { oct: -1 }), V(5, 8, { oct: -1, dyn: k === 1 ? 'rit.' : k === 3 ? 'dolce' : undefined }), V(1, 8, { oct: -1 })]]);
    S.push({ name: '压力·力度发夹低音', kind: 'stress', song: SONG('力度发夹', ['旋律'], ['staff'], M) }); }
  /* S3 文字标注 [sim.] / 表情词 / 速度术语：放在上方有符杠的高音上 */
  { const M = [];
    for (let k = 0; k < 4; k++) M.push([[V(6, 16, { anno: ['[sim.]', 'leggiero', 'animato', '(Tempo I)'][k] }), V(1, 16, { oct: 1 }), V(3, 16, { oct: 1 }), V(5, 16, { oct: 1 }), V(6, 16, { oct: 1, anno: k === 1 ? 'cresc. poco a poco' : undefined }), V(4, 16, { oct: 1 }), V(2, 16, { oct: 1 }), V(7, 16), V(5, 16), V(1, 16, { oct: 1 }), V(3, 16, { oct: 1 }), V(5, 16, { oct: 1 }), V(4, 4, { oct: 1 })]]);
    S.push({ name: '压力·文字标注符杠', kind: 'stress', song: SONG('文字标注', ['旋律'], ['staff'], M) }); }
  /* S4 8va / 8vb 线：高音加线上方 / 低音加线下方 */
  { const M = [];
    M.push([[V(3, 8, { oct: 1, ott: '8va', ottTo: { mi: 1, ci: 3 } }), V(5, 8, { oct: 1 }), V(1, 8, { oct: 2 }), V(3, 8, { oct: 2 }), V(5, 4, { oct: 1 }), V(1, 4, { oct: 2 })]]);
    M.push([[V(2, 8, { oct: 2 }), V(7, 8, { oct: 1 }), V(5, 8, { oct: 1 }), V(3, 8, { oct: 1 }), V(1, 2, { oct: 1 })]]);
    M.push([[V(5, 8, { oct: -1, ott: '8vb', ottTo: { mi: 3, ci: 3 } }), V(3, 8, { oct: -1 }), V(1, 8, { oct: -1 }), V(6, 8, { oct: -2 }), V(5, 4, { oct: -2 }), V(1, 4, { oct: -1 })]]);
    M.push([[V(4, 8, { oct: -1 }), V(2, 8, { oct: -1 }), V(7, 8, { oct: -2 }), V(5, 8, { oct: -2 }), V(1, 2, { oct: -1 })]]);
    S.push({ name: '压力·八度线', kind: 'stress', song: SONG('八度线', ['旋律'], ['staff'], M) }); }
  /* S5 连音：有符杠（八分三连音）/ 无符杠（四分三连音）/ 带歌词 / 高低音 */
  { const M = [];
    const lz = ['ta', 'ka', 'di', 'mi', 'la', 'so'];
    for (let k = 0; k < 4; k++) M.push([[V(1 + k, 8, { tup: 3, oct: k > 1 ? 1 : 0, lyrics: [lz[0]] }), V(2 + k, 8, { tup: 3, lyrics: [lz[1]] }), V(3 + k, 8, { tup: 3, lyrics: [lz[2]] }), V(5, 4, { tup: 3, oct: k % 2 ? 1 : -1, lyrics: [lz[3]] }), V(4, 4, { tup: 3, lyrics: [lz[4]] }), V(3, 4, { tup: 3, lyrics: [lz[5]] }), V(2, 16, { tup: 3 }), V(4, 16, { tup: 3 }), V(6, 16, { tup: 3 }), R(8)]]);
    S.push({ name: '压力·连音带词', kind: 'stress', song: SONG('连音', ['人声'], ['staff'], M) }); }
  /* S6 密集临时记号与和弦重升号：十六分音符逐音变化音、和弦内三度 / 二度带升号、重升号 */
  { const M = [];
    M.push([[V(1, 16, { acc: '#' }), V(2, 16, { acc: '#' }), V(4, 16, { acc: '#' }), V(5, 16, { acc: '#' }), V(6, 16, { acc: 'b' }), V(7, 16, { acc: 'b' }), V(2, 16, { acc: 'b', oct: 1 }), V(3, 16, { acc: 'b', oct: 1 }), V(1, 4, { acc: '#', adds: [{ deg: 3, acc: '#', oct: 0 }, { deg: 5, acc: '#', oct: 0 }] }), V(4, 4, { acc: 'x', adds: [{ deg: 5, acc: 'x', oct: 0 }, { deg: 6, acc: '#', oct: 0 }] })]]);
    M.push([[V(3, 8, { acc: '#', adds: [{ deg: 4, acc: '#', oct: 0 }] }), V(4, 8, { acc: 'b', adds: [{ deg: 5, acc: 'b', oct: 0 }] }), V(6, 8, { acc: '#', adds: [{ deg: 7, acc: '#', oct: 0 }, { deg: 2, acc: '#', oct: 1 }] }), V(1, 8, { oct: 1, acc: 'b' }), V(2, 16, { acc: '#', oct: 1 }), V(2, 16, { oct: 1 }), V(2, 16, { acc: 'b', oct: 1 }), V(5, 16, { acc: '#' }), V(5, 4, { acc: 'x' })]]);
    M.push([[V(7, 8, { acc: '#', oct: -1, adds: [{ deg: 2, acc: '#', oct: 0 }, { deg: 4, acc: '#', oct: 0 }] }), V(1, 8, { acc: 'x' }), V(2, 8, { acc: 'x' }), V(3, 8, { acc: '#' }), V(4, 2, { acc: '#', adds: [{ deg: 5, acc: '#', oct: 0 }, { deg: 6, acc: '#', oct: 0 }, { deg: 7, acc: '#', oct: 0 }] })]]);
    S.push({ name: '压力·密集临时记号', kind: 'stress', song: SONG('密集临时记号', ['旋律'], ['staff'], M) }); }
  /* S7 跨小节延音和弦（带升降号，含跨行）＋ 二度和音（干上 / 干下）＋ 朝下符尾 */
  { const CH = o => V(4, 8, Object.assign({ acc: '#', adds: [{ deg: 6, acc: 'b', oct: 0 }, { deg: 1, acc: '#', oct: 1 }] }, o));
    const M = [];
    for (let k = 0; k < 6; k++) M.push([[CH(), V(6, 8, { oct: 1, adds: [{ deg: 7, acc: 'b', oct: 1 }] }), V(4, 16, { oct: 1 }), V(5, 16, { oct: 1 }), V(3, 8, { oct: 1 }), V(1, 4, { acc: '#', adds: [{ deg: 2, acc: '', oct: 0 }] }),
      V(4, 4, { acc: '#', tie: true, adds: [{ deg: 6, acc: 'b', oct: 0, tie: true }, { deg: 1, acc: '#', oct: 1, tie: true }] })]]);
    const s = SONG('跨小节延音和弦', ['旋律'], ['staff'], M);
    s.measures[2].brk = 1;   /* 第 3 → 4 小节的延音跨行 */
    S.push({ name: '压力·延音和弦与二度', kind: 'stress', song: s }); }
  /* S8 整小节休止 + 延长号；方括号组（合唱）＋ 多行（小节号在方括号组首行） */
  { const M = [];
    for (let k = 0; k < 9; k++) {
      const sop = k % 3 === 2 ? [R(4, { ferm: true }), R(4), R(4), R(4)] : [V(3, 4, { lyrics: ['la'] }), V(5, 4, { lyrics: ['la'] }), V(1, 2, { oct: 1, lyrics: ['la'], dyn: k === 0 ? 'mf' : undefined })];
      const alt = [V(1, 2), V(3, 2)];
      const ten = k % 3 === 1 ? [R(4, { ferm: true }), R(4), R(4), R(4)] : [V(5, 2, { oct: -1 }), V(1, 2)];
      const bas = [V(1, 2, { oct: -1 }), V(5, 2, { oct: -2 })];
      M.push([sop, alt, ten, bas]);
    }
    S.push({ name: '压力·整小节休止延长号与方括号', kind: 'stress', song: SONG('合唱方括号', ['女高', '女低', '男高', '男低'], ['staff', 'staff', 'staff', 'bass'], M, { voxGroups: [{ type: 'bracket', from: 0, to: 3 }] }) }); }
  /* S9 人声力度 + 歌词（人声谱表下的力度把歌词推远）＋ 多段歌词段号 / 标点 */
  { const M = [];
    const w1 = ['Ich', 'hab', 'im', 'Traum', 'ge-', 'wei-', 'net,', 'mir', 'träum-', 'te,', 'du', 'lä-', 'gest', 'im', 'Grab.', 'Ich'];
    const w2 = ['Und', 'wenn', 'die', 'Son-', 'ne', 'scheint', 'weckt', '.', 'mich', 'ich', 'wach-', 'te', 'auf', 'und', 'die', 'Thrä-'];
    for (let k = 0; k < 4; k++) M.push([[V(3, 8, { lyrics: [w1[k * 4], w2[k * 4]], dyn: ['p', 'mf', '<', 'f'][k], dynTo: k === 2 ? { mi: 2, ci: 3 } : undefined }), V(4, 8, { lyrics: [w1[k * 4 + 1], w2[k * 4 + 1]] }), V(5, 4, { lyrics: [w1[k * 4 + 2], w2[k * 4 + 2]] }), V(6, 8, { lyrics: [w1[k * 4 + 3], w2[k * 4 + 3]] }), V(5, 8, { oct: 0, lyrics: ['', ''] }), V(1, 4, { oct: 1, lyrics: ['', ''] })]]);
    S.push({ name: '压力·人声力度与歌词', kind: 'stress', song: SONG('人声力度歌词', ['人声'], ['staff'], M, { lyricLines: 2 }) }); }
  /* S10 行首换谱号（换谱号落在换行后第一小节的第 0 列）＋ 小节中途换谱号 */
  { const M = [];
    for (let k = 0; k < 6; k++) M.push([[V(1, 4, { oct: k > 2 ? -2 : 0, clef: k === 3 ? 'bass' : undefined }), V(3, 4, { oct: k > 2 ? -2 : 0 }), V(5, 4, { oct: k > 2 ? -2 : 0, clef: k === 1 ? 'bass' : k === 4 ? 'staff' : undefined }), V(1, 4, { oct: k === 1 ? -1 : k > 2 && k !== 4 ? -1 : 1 })]]);
    const s = SONG('行首换谱号', ['旋律'], ['staff'], M);
    s.measures[2].brk = 1;   /* 第 4 小节（index 3）起新行，换谱号落在新行行首 */
    S.push({ name: '压力·行首换谱号', kind: 'stress', song: s }); }
  /* S11（v69.7 验收 B1）人声五线谱行：高音区旋律 + 每小节和弦名（智能配和弦写入的 c.chord）+ 力度 / 发夹 / cresc. + 8va + [sim.]——
     人声力度画在谱表上方后要让开和弦名框（框是纸色底 + 描边，此前不算墨迹，力度落进框里） */
  { const M = [], ly = ['春', '风', '吹', '过', '大', '地', '花', '开'];
    for (let k = 0; k < 8; k++) M.push([[
      V(5, 4, { oct: 1, chord: ['C', 'Am', 'F', 'G7'][k % 4], dyn: ['mf', 'p', 'f', '<', 'sfz', 'pp', '>', 'ff'][k], dynTo: (k === 3 || k === 6) ? { mi: k, ci: 3 } : undefined, lyrics: [ly[k]],
        ott: k === 2 ? '8va' : undefined, ottTo: k === 2 ? { mi: 2, ci: 1 } : undefined, anno: k === 4 ? '[sim.]' : undefined }),
      V(3, 4, { oct: 2, lyrics: ['啊'] }), V(1, 4, { oct: 2, lyrics: ['呀'], acc: k % 2 ? '#' : '' }),
      V(6, 4, { oct: 1, lyrics: ['哦'], dyn: k === 5 ? 'cresc.' : undefined, dynTo: k === 5 ? { mi: 6, ci: 2 } : undefined })]]);
    S.push({ name: '压力·人声力度与和弦名', kind: 'stress', song: SONG('人声力度和弦名', ['旋律'], ['staff'], M) }); }
  return S;
}
const allSamples = (only) => {
  const want = k => !only || !only.length || only.includes(k);
  return [].concat(want('lib') ? libSamples() : [], want('stress') ? stressSamples() : []);
};

/* ---------------- Node 侧：跑与汇总 ---------------- */
/* 谱表上下方向避让的记号（index.html avPlace 放的那几类）：与和弦名框也量贴近（B1） */
const AVM = ['ped', 'dyn', 'hairpin', 'dtext', 'tempo', 'expr', 'anno', 'ott'];
/* v70.6 同谱表叠放的跨声部类别对（规格 §12.2-12；编号 C21 起）：类别名带 /v 后缀 */
const XV = ['head×head', 'head×rest', 'rest×rest', 'head×dot', 'acc×head'];
const CFG = { MARK, INK, INK_PAIRS, AVM, XV, JINK, TINK };
async function inject(page) { return page.evaluate(GC_PAGE, CFG); }
/* samples：[{name, song}]；presets=true 时追加页面里的 16 个预设 */
async function census(page, samples, opt) {
  opt = opt || {};
  await inject(page);
  const list = samples.slice();
  if (opt.presets !== false) { const P = await page.evaluate(() => __gcPresets()); P.forEach(p => list.push(Object.assign(p, { kind: 'preset' }))); }
  const per = [];
  for (const s of list) {
    const r = await page.evaluate(([smp, o]) => __gcRun(smp, o), [{ name: s.name, song: s.song }, { paperW: opt.paperW || 0, pageW: opt.pageW || 0, jp: !!opt.jp }]);
    r.kind = s.kind; per.push(r);
  }
  return summarize(per);
}
/* 汇总：类别对计数 + 例子（曲名 · 第 N 小节 · 类别对），度量计数 + 例子 */
function summarize(per) {
  const cats = {}, near = {}, met = {};
  const add = (T, k, smp, x) => { const o = T[k] || (T[k] = { n: 0, ex: [], songs: {} }); o.n++; o.songs[smp] = (o.songs[smp] || 0) + 1; if (o.ex.length < 6) o.ex.push(smp + ' 第' + x.m + '小节' + (x.vi != null ? '（声部' + x.vi + '）' : '') + (x.a && x.a.txt ? ' 「' + x.a.txt + '」' : '') + (x.b && x.b.txt && x.b !== x.a ? '×「' + x.b.txt + '」' : '')); };
  per.forEach(r => {
    r.pairs.forEach(x => add(cats, x.cat, r.name, x));
    r.near.forEach(x => add(near, x.cat, r.name, x));
    Object.entries(r.metrics).forEach(([k, L]) => { met[k] = met[k] || { n: 0, ex: [], songs: {} }; L.forEach(x => add(met, k, r.name, x)); });
  });
  return { per, cats, near, met };
}
/* ---------------- v70.9 共用量尺（规格 §1.0、§8.3 0b 第 1、2 项；a、b 各组断言只调这里，不各写一份） ---------------- */
/* inkNeed(page, svg, opt)：§1.0「墨迹所需」（页内实现见 GC_PAGE 的 __gcInkNeed）。svg＝页内选择器（已开 __pyqGeom 排好的谱面）或 {song}（离屏排，GEOM_ON）；
   opt：{pairs（缺省＝同系统相邻五线谱行；或 [[vu, vl], …]）, pageW（离屏版宽，缺省 870）, sysMea（选择器时给系统划分）, hx / clr / clrLyr（sp，缺省 0.25 / 0.5 / 1.5）}。
   返回 {pairs:[{si, m0, vu, vl, need, cur, by}], rows, sysMea}，need / cur 单位 px（÷7.5＝sp），不取整。
   自测（规格 geo-m10）：node tests/lib/v709_probe.js --inkneed（定稿口径探针页上逐对比「引擎 ll − 测试 need」） */
async function inkNeed(page, svg, opt) {
  if (!(await page.evaluate(() => typeof window.__gcInkNeed === 'function'))) await inject(page);
  return page.evaluate(([s, o]) => window.__gcInkNeed(s, o), [svg, opt || {}]);
}
/* layoutStats(page, samples, opt)：版面统计（tv_v697col W2 / W3 的 stat() 抽出；规格 §1.1 A6、A8–A10 的量法）。
   samples：[{name, id, song}]；opt：{pageW（数或数组，缺省 870）, nat（true＝临时把 V709.vjust 置 0 量自然排版，页面没有 V709 时就是现状）, pgSqz（只在页面还有 PG_SQZ 时临时设它）, padBot（没有 vstat 时的回落页底边，缺省 22＝HEAD）}。
   读离屏返回值的 vstat（第 0 步 0a 加；pgBox 每页 [内容顶, 内容底]、aw 每行可用宽、nat / rig 每行自然宽和 / 刚杆和、fix 行首是否强制断点或钉行）。
   返回 [{name, id, o:{[pw]:{w, pageW, pages, sys, one, sysMea, sysPg, vstat, fills, fill, low65, a8, a9, a10}}}]：
     fills＝旧口径排满率（内容区＝页高减上 44 下 22，量到每页最低系统底；W2 并列打印一个版本后删）；
     fill＝A6 新口径（(本页末系统框底 − 内容顶) ÷ (内容底 − 内容顶)，非末页；内容顶 / 底读 vstat.pgBox）；low65＝<0.65 的页（1 起）；
     a8＝{one 单小节系统 [{si, mi, rig, aw, exempt, fix}], bad 非豁免非钉行个数, cap max(1, ⌊0.1×系统数⌋)}（豁免＝刚杆和 >0.5×本行可用宽）；
     a9＝{orphan, why}（末系统只有 1 小节或自然宽和 <本行可用宽 ÷3；单系统谱、行首强制断点 / 钉行除外）；a10＝末页只有 1 个系统且它只有 1 小节（行首非 pgbrk）。
   页面没有 vstat（0a 合入前的页、旧页）时回落：内容顶＝本页首系统 y0、内容底＝页顶＋pgH − padBot；aw / nat / rig / fix 拿不到——a8 不扣豁免、a9 只按「末行 1 小节」、
   结果带 vstat:false（调用方打印时注明）。opt.strict＝true 时没有 vstat 直接抛错 */
async function layoutStats(page, samples, opt) {
  opt = opt || {};
  const pws = Array.isArray(opt.pageW) ? opt.pageW : [opt.pageW || 870];
  /* nat：有 tests/v709/keys.js（第 0 步 0a）就先注入它的页内 v709Set（install），页内找不到时退回直接改 V709.vjust＋清提示（与 v709Set 同口径） */
  if (opt.nat) { try { const K = require('./v709/keys.js'); if (K && typeof K.install === 'function') await K.install(page); } catch (_) {} }
  const R = await page.evaluate(([L, pws, o]) => {
    const keepVj = (typeof V709 !== 'undefined' && V709 && 'vjust' in V709) ? V709.vjust : undefined;
    const setVj = v => { if (keepVj === undefined) return; if (typeof window.v709Set === 'function') window.v709Set('vjust', v); else { V709.vjust = v; AV_HINT = null; try { if (typeof PGS_HINT !== 'undefined') PGS_HINT = null; } catch (_) {} try { partDrop(); } catch (_) {} } };
    const pg0 = typeof PG_SQZ === 'undefined' ? null : PG_SQZ;
    if (o.nat) setVj(0);
    if (pg0 != null && o.pgSqz != null) PG_SQZ = o.pgSqz;
    try {
      return L.map(s => { const res = {};
        pws.forEach(pw => {
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
          const sg = migrate(JSON.parse(JSON.stringify(s.song)));
          let r = null; try { r = renderOffscreen({ song: sg, target: svg, pageW: pw, paperW: pw + 30, crop: true }); } finally { svg.remove(); }
          const g = r.geo || {}, step = (g.pgH || 0) + (g.gap || 0), V = r.vstat || null, M = sg.measures || [];
          if (!V && o.strict) throw new Error('layoutStats：离屏返回值没有 vstat（页面早于 v70.9 第 0 步 0a）');
          const SG = (r.sysGeo || []), SP = r.sysPg || [], SM = r.sysMea || [], n = SM.length;
          /* 旧口径（W2 原式）：内容区＝页高减上 44 下 22，量到本页最低系统底 */
          const fills = [];
          for (let p = 0; p < r.pages - 1; p++) { const ys = SG.filter((_, i) => SP[i] === p).map(x => x.y1); if (!ys.length) continue; fills.push((Math.max(...ys) - p * step - 44) / (g.pgH - 44 - 22)); }
          /* A6 新口径：(本页末系统框底 − 内容顶) ÷ (内容底 − 内容顶)；内容顶 / 底读 vstat.pgBox，没有就回落 */
          const box = p => { if (V && V.pgBox && V.pgBox[p]) return V.pgBox[p]; const i0 = SP.indexOf(p); return [i0 >= 0 ? SG[i0].y0 : p * step, p * step + g.pgH - (o.padBot != null ? o.padBot : 22)]; };
          const fill = [], low65 = [];
          for (let p = 0; p < r.pages - 1; p++) { const idx = SP.map((q, i) => q === p ? i : -1).filter(i => i >= 0); if (!idx.length) continue;
            const [t, bt] = box(p), f = (SG[idx[idx.length - 1]].y1 - t) / (bt - t); fill.push(+f.toFixed(4)); if (f < 0.65) low65.push(p + 1); }
          /* A8 单小节系统：豁免＝刚杆和 >0.5×本行可用宽；钉行（fix）不计 */
          const one = [];
          SM.forEach((m, i) => { if (m[0] !== m[1]) return; const aw = V && V.aw ? V.aw[i] : null, rig = V && V.rig ? V.rig[i] : null;
            one.push({ si: i, mi: m[0], aw, rig, exempt: aw != null && rig != null && rig > 0.5 * aw, fix: !!(V && V.fix && V.fix[i]) }); });
          const a8 = { one, bad: one.filter(x => !x.exempt && !x.fix).length, cap: Math.max(1, Math.floor(0.1 * n)) };
          /* A9 末行孤小节：末系统只有 1 小节，或末系统自然宽和 < 本行可用宽 ÷3（不取整）；单系统谱、行首是强制断点 / 钉行的除外 */
          let a9 = { orphan: false, why: '' };
          if (n >= 2) { const l = n - 1, k0 = SM[l][0], fx = V && V.fix ? !!V.fix[l] : (typeof sysBrkBefore === 'function' ? sysBrkBefore(M, k0) : false);   /* 没有 vstat 时只认强制断点（钉行看不到） */
            const one1 = SM[l][0] === SM[l][1], thin = V && V.nat && V.aw ? V.nat[l] < V.aw[l] / 3 : false;
            if (!fx && (one1 || thin)) a9 = { orphan: true, why: one1 ? '末行 1 小节' : '末行自然宽 ' + V.nat[l].toFixed(1) + ' < ' + (V.aw[l] / 3).toFixed(1) }; }
          /* A10 末页孤小节：末页只有 1 个系统且它只有 1 小节（行首非 pgbrk） */
          const lastP = r.pages - 1, onLast = SP.map((q, i) => q === lastP ? i : -1).filter(i => i >= 0);
          const a10 = onLast.length === 1 && SM[onLast[0]][0] === SM[onLast[0]][1] && !(M[SM[onLast[0]][0]] && M[SM[onLast[0]][0]].pgbrk === 1);
          res[pw] = { w: r.w, pageW: r.pageW, pages: r.pages, sys: r.systems, one: one.length, sysMea: SM, sysPg: SP, vstat: !!V, fills, fill, low65, a8, a9, a10 };
        });
        return { name: s.name, id: s.id, o: res }; });
    } finally { if (pg0 != null) PG_SQZ = pg0; if (o.nat) setVj(keepVj); }
  }, [samples.map(s => ({ name: s.name, id: s.id, song: s.song })), pws, { nat: !!opt.nat, pgSqz: opt.pgSqz, padBot: opt.padBot, strict: !!opt.strict }]);
  return R;
}
/* 类组（报告 / 断言口径）：把类别对归到负责人可读的若干类 */
const isDynLike = c => ['dyn', 'expr', 'tempo', 'dtext'].includes(c);
const INKSET = new Set(INK);
const JSET = new Set(JINK), TSET = new Set(TINK), unJ = c => String(c).replace(/^[JT]\//, '');
const GROUPS = [
  /* v70.7 六线谱行（先报告；opt.jp 才统计）：T1 品位数字 / 泛音菱形互撞（相邻弦或相邻列）· T2 品位数字被节奏符干 / 符杠伸入 · T3 六线谱行其余 */
  { id: 'T1', what: '六线谱：品位数字 / 泛音菱形互相相撞（相邻弦、相邻列）', grp: 'J', test: (a, b) => /^T\//.test(a) && ['tfret', 'tharm'].includes(unJ(a)) && ['tfret', 'tharm'].includes(b) },
  { id: 'T2', what: '六线谱：品位数字 / 菱形被节奏符干 / 符杠伸入', grp: 'J', test: (a, b) => /^T\//.test(a) && (TSET.has(unJ(a)) && TSET.has(b)) },
  /* v70.9 第 0 步 0b（规格 §3.12 ④）：六线谱首轨文字和弦 × 记号带（房子 / 段落 / 速度）；只报告，tv_v697col J_CAP 只降不升，b 合入时进门 */
  { id: 'T4', what: '六线谱：文字和弦名 × 记号带（房子 / 排练号 / 转调 / 𝄋𝄌 / 速度）', grp: 'J', test: (a, b) => /^T\//.test(a) && ((unJ(a) === 'chord' && ['nav', 'tempo'].includes(b)) || (b === 'chord' && ['nav', 'tempo'].includes(unJ(a)))) },
  { id: 'T3', what: '六线谱行其余相撞', grp: 'J', test: (a, b) => /^T\//.test(a) },
  /* v70.7 B 组（§3.5 ⑦）普查扩面：简谱行（先报告；J3 对照谱 Ped. / 8vb 已修，进门）。放在最前面：带 J/ 前缀（纯简谱行）或有简谱墨迹的类别对先归到这里 */
  { id: 'J3', what: '对照谱：谱表下 Ped. / 8vb 压简谱行（数字 / 八度点 / 减时线…；v69.7 遗留，v70.7 简谱行墨迹记进避让）', grp: 'J', gate: true, test: (a, b) => ['ped', 'ott'].includes(unJ(a)) && JSET.has(b) },
  /* v70.9 第 0 步 0b（规格 §3.12 ③）新组，插在 J3 后、J1 前（分组与标记同一提交改，否则简谱连音线的 J/tie×jnum 落进 J2）：
     J7 跨行（两件分属不同的简谱行，类别带 /x）；J6 弧线（J/ 前缀且一端是连音线 / 连音弧）。只报告，tv_v697col J_CAP 只降不升，b 合入时进门 */
  { id: 'J7', what: '简谱行跨行相撞（两件分属不同的简谱行：上一行的歌词 / 减时线 / 低音点 × 下一行的数字 / 和弦 / 弧…；类别带 /x）', grp: 'J', test: (a, b) => /\/x$/.test(b) },
  { id: 'J6', what: '简谱弧线（连音线 / 连音弧）与简谱墨迹相撞（J/ 前缀且一端是 tie / tup）', grp: 'J', test: (a, b) => /^J\//.test(a) && (['tie', 'tup'].includes(unJ(a)) || ['tie', 'tup'].includes(b)) },
  { id: 'J1', what: '简谱墨迹互相相撞（不同列的数字 / 八度点 / 减时线 / 增时线 / 附点 / 震音杠）', grp: 'J', test: (a, b) => JSET.has(unJ(a)) && JSET.has(b) },
  { id: 'J2', what: '对照谱：五线谱墨迹压简谱行（低音加线 / 符头 / 符干 / 符杠 × 简谱数字…）', grp: 'J', test: (a, b) => (JSET.has(unJ(a)) && INKSET.has(b)) || (INKSET.has(unJ(a)) && JSET.has(b)) },
  { id: 'J4', what: '简谱行的其余相撞（力度 / 歌词 / 连音 / 和弦名 / 演奏法 / 𝄋… × 简谱墨迹或彼此）', grp: 'J', test: (a, b) => /^J\//.test(a) || JSET.has(b) || JSET.has(unJ(a)) },
  { id: 'C01', what: 'Ped. 踏板（文字 / 线 / *）与音符墨迹相撞（低音加线、符头、符干、符杠…）', grp: 'A', test: (a, b) => a === 'ped' && INKSET.has(b) },
  { id: 'C02', what: '力度 / 表情词 / 速度术语 / cresc. 文字与音符墨迹相撞', grp: 'A', test: (a, b) => isDynLike(a) && INKSET.has(b) },
  { id: 'C03', what: '发夹（渐强渐弱楔形）与音符墨迹相撞', grp: 'A', test: (a, b) => a === 'hairpin' && INKSET.has(b) },
  { id: 'C04', what: '文字标注（[sim.]、段落 / 表情文字）与音符墨迹相撞', grp: 'A', test: (a, b) => a === 'anno' && INKSET.has(b) },
  { id: 'C05', what: '八度线 8va / 8vb 与音符墨迹相撞', grp: 'A', test: (a, b) => a === 'ott' && INKSET.has(b) },
  { id: 'C06', what: '歌词 / 段号与音符墨迹相撞（歌词基线没让开低音）', grp: 'A', test: (a, b) => (a === 'lyr' || a === 'lyrp' || a === 'verse') && INKSET.has(b) },
  { id: 'C19', what: '谱表上方记号（人声力度 / 发夹 / cresc. / 8va / [sim.] 标注…）压到和弦名框（v69.7 验收 B1：框被当底色、没算墨迹）', grp: 'A', test: (a, b) => b === 'chord' && AVM.includes(a) },
  /* v70.8 审核修 engrave F1：力度行同行横向相叠单列一类（此前归 C07）——第二个记号（dyn2 的表情 / 速度文字）接排越过下一列力度；tv_v708mark D8 用 dynRowSamples 进门 */
  { id: 'C26', what: '力度行同行横向相叠（力度字 / 表情词 / 速度术语 / cresc. 文字两两相叠：接排的第二个记号越过下一列力度）', grp: 'A', test: (a, b) => isDynLike(a) && isDynLike(b) },
  { id: 'C07', what: '记号与记号相撞（力度 × 歌词、发夹 × 力度、踏板 × 力度…）', grp: 'A', test: (a, b) => !INKSET.has(a) && !INKSET.has(b) && !['lyr', 'verse'].includes(a) && !(a === 'tup' || b === 'tup') && !(a === 'mnum' || b === 'mnum') },
  { id: 'C08', what: '连音数字 / 弧线与符杠、符干、符头或歌词相撞', grp: 'B', test: (a, b) => a === 'tup' || b === 'tup' },
  { id: 'C09', what: '小节号与方括号钩 / 谱号等相撞', grp: 'B', test: (a, b) => a === 'mnum' || b === 'mnum' },
  { id: 'C10', what: '临时记号与前一列（或同列错位）符头 / 休止 / 加线 / 附点 / 符干 / 拍号相撞（列宽没算临时记号栈）', grp: 'B', test: (a, b) => a === 'acc' && b !== 'acc' && b !== 'tie' && INKSET.has(b) },
  { id: 'C18', what: '连音线 / 圆滑线终点压到下一音的临时记号', grp: 'B', test: (a, b) => a === 'acc' && b === 'tie' },
  { id: 'C20', what: '双音震音杠与音符墨迹相撞（符头 / 符干 / 加线 / 临时记号 / 附点 / 连音线…；v70.4 基石方案 §3.2「震音 × 墨迹」）', grp: 'B', test: (a, b) => (a === 'trem2' || b === 'trem2') && INKSET.has(a) && INKSET.has(b) },
  { id: 'C17', what: '圆滑线（按连音线导入的长弧）穿过中间音的符干 / 符头 / 符尾', grp: 'later', test: (a, b) => (a === 'tie' || b === 'tie') && INKSET.has(a) && INKSET.has(b) },
  /* v70.6 同谱表叠放的跨声部类别（同谱表不同声部；data-gst，规格 §12.2-12） */
  { id: 'C21', what: '同谱表两个声部的符头相嵌（二度 / 交叉没错开）', grp: 'B', test: (a, b) => a === 'head' && b === 'head/v' },
  { id: 'C22', what: '同谱表一个声部的休止压另一声部的符头（休止没偏开）', grp: 'B', test: (a, b) => a === 'head' && b === 'rest/v' },
  { id: 'C23', what: '同谱表两个声部的休止相撞（没合并 / 没分上下）', grp: 'B', test: (a, b) => a === 'rest' && b === 'rest/v' },
  { id: 'C24', what: '同谱表一个声部的附点压另一声部的符头', grp: 'B', test: (a, b) => a === 'head' && b === 'dot/v' },
  { id: 'C25', what: '同谱表一个声部的临时记号压另一声部的符头（临时记号栈没合成一列）', grp: 'B', test: (a, b) => a === 'acc' && b === 'head/v' },
  { id: 'C11', what: '和弦内临时记号互相重叠（重升号 / 密集升降号错列不够）', grp: 'B', test: (a, b) => a === 'acc' && b === 'acc' },
  { id: 'C12', what: '符头与符头相嵌（二度和音错位量不足 / 列太挤）', grp: 'B', test: (a, b) => a === 'head' && b === 'head' },
  { id: 'C13', what: '符尾 / 符杠压符头（符干偏短）', grp: 'B', test: (a, b) => (a === 'flag' && b === 'head') || (a === 'head' && b === 'flag') || (a === 'beam' && b === 'head') || (a === 'head' && b === 'beam') },
  { id: 'C14', what: '其余墨迹相撞（附点 / 休止 / 连音线 / 倚音 / 中途谱号 × 他列墨迹）', grp: 'B', test: (a, b) => INKSET.has(a) && INKSET.has(b) },
  { id: 'C15', what: '演奏法记号（跳音 / 重音…）落在符干一侧压符干（方向没跟符杠组）· 和弦名 / 指法 / 延长号 / 装饰音压墨迹', grp: 'B', test: (a, b) => ['chord', 'fing', 'ferm', 'artic', 'orn', 'breath', 'nav', 'gliss'].includes(a) && INKSET.has(b) },
  { id: 'C16', what: '相邻歌词音节 / 段号与首字相撞', grp: 'B', test: (a, b) => (a === 'lyr' && b === 'lyr') || (a === 'lyr' && b === 'verse') || (a === 'verse' && b === 'lyr') },
];
const METRICS = [
  { id: 'M1', key: 'stemShort', what: '单符干（不在符杠组）短于 3.25 线距（标准 3.5；E4 符干偏短）', grp: 'B' },
  { id: 'M2', key: 'fermRest', what: '整小节休止上的延长号没对准全休止（偏到第一列）', grp: 'B' },
  { id: 'M3', key: 'tieAcc', what: '跨小节延音进来的和弦音又写临时记号', grp: 'B' },
  { id: 'M4', key: 'rowClef', what: '行首换谱号画成行内小号谱号（行首仍是旧谱号）', grp: 'B' },
  { id: 'M5', key: 'vocalDynBelow', what: '人声（有歌词）谱表的力度类记号画在谱表下方、把歌词推远', grp: 'A' },
  { id: 'M6', key: 'tupArcBeamed', what: '整组在一条符杠下的连音仍画弧线（有符杠只写数字）', grp: 'B' },
  { id: 'M7', key: 'verseFmt', what: '歌词段号不写「1.」', grp: 'B' },
  { id: 'M8', key: 'verseGap', what: '歌词段号紧贴首字（净距 <3px）', grp: 'B' },
  { id: 'M9', key: 'lyrTight', what: '同一行相邻歌词音节相贴（净距 <2px，含重叠）', grp: 'B' },
  { id: 'M10', key: 'puncGap', what: '歌词标点与词之间多出空隙（比照常排字多 >1.5px，「weckt .」）', grp: 'B' },
  { id: 'M12', key: 'lyrHyMiss', what: '连字符缺失（同一词的音节之间没画连字符；五线谱与简谱行都算，v70.7 审核修）', grp: 'B' },
  { id: 'M13', key: 'jpStaccDot', what: '简谱跳音 × 八度点：简谱行演奏法记号是圆点（与高音点同形），或与同列八度点圆心纵距 <4px（v70.8 JP2 改楔形后进门；v＝纵距，-1＝同列无八度点）', grp: 'J' },
  { id: 'M11', key: 'stemShortBeamed', what: '（参考）符杠组内符干短于 2.75 线距', grp: 'B', info: true },
  /* v70.9 第 0 步 0b（规格 §3.12 ⑤、D-31）：只报告——带 info（同 M11），按「非 info 类全 0」断言的套件（tv_v700ex E3b、tv_grace、tv_v706eng、tv_v698int I2）不计；
     tv_v697col J 段逐项打印；b 合入时去掉 info 进门（JA1 / FN1 / FN2 / JG1–JG3 / JL1）。HEAD 上 M17 已非 0（送别三部合唱 2 处，tv_v700ex E3b 样本），所以不能不带 info。判法见 GC_PAGE 的 jpMetrics */
  { id: 'M14', key: 'jpArcClr', what: '简谱弧线（连音线 / 连音弧）与跨度内下方墨迹净空 <1.5px（v＝净空）', grp: 'J', info: true },
  { id: 'M15', key: 'chordClr', what: '和弦框与音符 / 加线 / 房子 / 排练号 / 段落记号 / 转调 / 速度净空 <1.5px（按子类；v＝子类 净空）', grp: 'J', info: true },
  { id: 'M16', key: 'chordBase', what: '同系统同行和弦基线高差 >0.05px（每系统每行记 1；v＝高差）', grp: 'J', info: true },
  { id: 'M17', key: 'jpDotY', what: '简谱附点与数字字墨中部纵向差 |Δy| >1px（v＝Δy）', grp: 'J', info: true },
  { id: 'M18', key: 'jpDashDot', what: '简谱增时线＋附点混写（同一列两者都有）', grp: 'J', info: true },
  { id: 'M19', key: 'jpRestBig', what: 'x/8 拍跨 ≥2 大拍的休止没按大拍写「0·」（v＝0 个数 / 附点数 / 应为）', grp: 'J', info: true },
  { id: 'M20', key: 'lyrAnchor', what: '简谱歌词锚点与数字锚点横向差 >0.5px（字墨中心另报 lyrInk）', grp: 'J', info: true },
];
function groupCounts(r) {
  const out = {};
  GROUPS.forEach(g => { out[g.id] = { id: g.id, what: g.what, grp: g.grp, n: 0, cats: {}, ex: [] }; });
  Object.entries(r.cats).forEach(([cat, o]) => {
    const [a, b] = cat.split('×');
    const g = GROUPS.find(G => G.test(a, b));
    if (!g) return;
    const O = out[g.id]; O.n += o.n; O.cats[cat] = o.n; o.ex.forEach(e => { if (O.ex.length < 8) O.ex.push(cat + '：' + e); });
  });
  METRICS.forEach(m => { const o = r.met[m.key] || { n: 0, ex: [] }; out[m.id] = { id: m.id, what: m.what, grp: m.grp, n: o.n, ex: o.ex.slice(0, 6), info: !!m.info }; });
  return out;
}
function printReport(r, o) {
  o = o || {};
  const G = groupCounts(r);
  console.log('—— 碰撞普查：' + r.per.length + ' 份谱，标记元素 ' + r.per.reduce((a, x) => a + x.nItems, 0) + ' 个');
  Object.values(G).forEach(g => console.log((g.n ? '✗ ' : '· ') + g.id + ' [' + g.grp + '] ' + g.what + '：' + g.n + (g.cats && Object.keys(g.cats).length ? '  ' + Object.entries(g.cats).sort((p, q) => q[1] - p[1]).map(([k, v]) => k + ' ' + v).join(' · ') : '') + (g.ex.length ? '\n     例：' + g.ex.slice(0, 3).join(' ／ ') : '')));
  if (o.pairs) Object.entries(r.cats).sort((p, q) => q[1].n - p[1].n).forEach(([k, v]) => console.log('  ' + k + '：' + v.n));
  const nn = Object.entries(r.near).sort((p, q) => q[1].n - p[1].n);
  if (nn.length) console.log('  贴近（净空 <1.5px，不计入）：' + nn.slice(0, 12).map(([k, v]) => k + ' ' + v.n).join(' · '));
  return G;
}
/* 截图（修前 / 修后对照用）：把一份样本离屏排出来，按小节（数据下标 mis）× 声部（vis）裁切；红框＝相交（cats 里的类别对）、橙框＝贴近、紫框＝度量（mets 里的键，如 stemShort）。
   page 需 deviceScaleFactor 2 更清楚；o={mis:[2,3], vis:[1,2], cats:['ped'], mets:[], pad:14, file:'out.png'} */
async function shot(page, sample, o) {
  await inject(page);
  const r = await page.evaluate(([s, o]) => {
    const res = __gcRun(s, { paperW: o.paperW || 0, pageW: o.pageW || 0, keep: true });
    const { svg, host, items } = window.__gcLast;
    host.style.cssText = 'position:fixed;left:0;top:0;background:#fff;z-index:2147483000;pointer-events:none';
    const sel = items.filter(it => o.mis.includes(it.mi) && o.vis.includes(it.vi));
    if (!sel.length) { host.remove(); return null; }
    const bx = [Math.min(...sel.map(i => i.box[0])), Math.min(...sel.map(i => i.box[1])), Math.max(...sel.map(i => i.box[2])), Math.max(...sel.map(i => i.box[3]))];
    const mark = (b, c) => { const R = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); R.setAttribute('x', b[0] - 1); R.setAttribute('y', b[1] - 1); R.setAttribute('width', b[2] - b[0] + 2); R.setAttribute('height', b[3] - b[1] + 2); R.setAttribute('fill', 'none'); R.setAttribute('stroke', c); R.setAttribute('stroke-width', '0.8'); svg.appendChild(R); };
    const hitC = cat => (o.cats || []).some(c => cat === c || cat.split('×').includes(c));
    res.near.filter(p => hitC(p.cat) && o.mis.includes(p.mi)).forEach(p => { mark(p.a.box, '#f59e0b'); mark(p.b.box, '#f59e0b'); });
    res.pairs.filter(p => hitC(p.cat) && o.mis.includes(p.mi)).forEach(p => { mark(p.a.box, '#dc2626'); mark(p.b.box, '#dc2626'); });
    (o.mets || []).forEach(k => (res.metrics[k] || []).filter(x => o.mis.includes(x.mi) && o.vis.includes(x.vi)).forEach(x => mark(x.a.box, '#c026d3')));
    const pad = o.pad == null ? 14 : o.pad;
    host.style.top = (-(bx[1] - pad) + 10) + 'px';
    const R0 = svg.getBoundingClientRect();
    return { x: R0.left + bx[0] - pad, y: R0.top + bx[1] - pad, width: bx[2] - bx[0] + 2 * pad, height: bx[3] - bx[1] + 2 * pad };
  }, [{ name: sample.name, song: sample.song }, o]);
  if (!r) return null;
  const vp = page.viewportSize();
  if (vp && (r.y + r.height > vp.height || r.x + r.width > vp.width)) await page.setViewportSize({ width: Math.max(vp.width, Math.ceil(r.x + r.width + 10)), height: Math.max(vp.height, Math.ceil(r.y + r.height + 10)) });
  await page.screenshot({ path: o.file, clip: r });
  await page.evaluate(() => { const L = window.__gcLast; if (L && L.host) L.host.remove(); window.__gcLast = null; });
  return r;
}
module.exports = { JINK, TINK, jpStressSamples, MARK, INK, INK_PAIRS, AVM, XV, GROUPS, METRICS, GC_PAGE, CFG, inject, census, summarize, groupCounts, printReport, libSamples, stressSamples, allSamples, shot, inkNeed, layoutStats };

/* ---------------- 命令行 ---------------- */
if (require.main === module) {
  (async () => {
    const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : null; };
    const { chromium } = require('playwright');
    const toUrl = u => /^file:/.test(u) ? u : 'file://' + path.resolve(u);
    const url = arg('url') ? toUrl(arg('url')) : 'file://' + path.resolve(__dirname, '../index.html');
    const only = arg('only') ? arg('only').split(',') : null;
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
    try {
      const sh = arg('shot');
      /* 普查口径＝设备像素比 1（与 tv_v697col 同）；截图用 2 倍更清楚 */
      const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: sh ? 2 : 1 })).newPage();
      pg.on('pageerror', e => console.log('pageerror: ' + e.message));
      await pg.goto(url); await pg.waitForTimeout(1200);
      if (sh) {
        const [who, mis, vis, cats, file] = sh.split(':'), S = allSamples();
        const smp = S.find(x => x.id === who || x.name === who || (x.name || '').indexOf(who) >= 0);
        if (!smp) throw new Error('没有这份样本：' + who);
        const cl = (cats || '').split(',').filter(Boolean), num = t => t.split(',').filter(Boolean).map(Number);
        const rr = await shot(pg, smp, { mis: num(mis), vis: num(vis), cats: cl.filter(c => !METRICS.some(m => m.key === c)), mets: cl.filter(c => METRICS.some(m => m.key === c)), file });
        console.log(rr ? '→ ' + file : '这几个小节 / 声部里没有带标记的元素');
        return;
      }
      const r = await census(pg, allSamples(only), { presets: !only || only.includes('preset') });
      printReport(r, { pairs: process.argv.includes('--pairs') });
      const js = arg('json'); if (js) { fs.writeFileSync(js, JSON.stringify({ cats: r.cats, near: r.near, met: r.met, groups: groupCounts(r) }, null, 1)); console.log('→ ' + js); }
    } finally { await b.close(); }
  })().catch(e => { console.error(e); process.exit(1); });
}
