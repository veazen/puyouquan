'use strict';
/* tv_v709eng · 竖向段（a 竖向组：stEx / sysRes / sky / P16 / lyrVl / 登记 C1；规格 docs/spec-2026-12-v709.md §2、§1.1、§7.2）。
   样本 SEED29＋STR11＋PRE16＋LAY6＋P6c 钢琴 JSON，离屏 pageW 870（§1.0）；V1–V3 / V13 的上界读 §2.1 撑满上限表（与 vjustPlan 同式，测试侧照抄），need 读 geom_census 的 inkNeed（0b 交）。
   V1＝A1 大谱表 · V2＝A2 有词谱表→下一谱表 · V13＝A3 其余相邻五线谱 · V3＝A4 系统间（P16 折算）· V4＝A5 / A6 撑满（逐页二选一，(b) 类页数只打印）· V5＝A7 页边 ·
   V6＝A11 报告 · V7 热排＝冷排（同对象连排；编辑器原地改一个音 A→B、再改回）· V8a 遍数 ≤3（≤2 遍占比打印）· V8b SKY_NC＝0 与人为不收敛（__v709NC）·
   V9 普查（A / B 组与进门的 J3 新增 0、C17 ≤C17_MAX、新组不超 J_CAP、729 档只报告）· V10＝A17 宿主休止 · V11 歌词段距 · V12 键单关（独立键与 pgMm 的可观测量）· V14＝A21 系统框不重叠。
   不变量 V7 / V8a / V12 / V14 已预置在 keys.js 的 GATED（写入断言的提交在第 0 步页上实跑确认，红了按 G-15 转修前红并移出）；V8b 随竖向组合入的同一提交进 GATED；
   其余编号由竖向组合入的同一提交加进 GATED。断言一律用 keys.js 的 gateT(ctx)（没翻门打 ℹ️ 实测值、记绿）。
   量法（§1.0）：间距一律参照线中心到中心——五线谱行底线＝rect[data-row=vox][data-staffb]、顶线＝底线−30；系统框＝离屏返回值 sysGeo；页内容顶 / 底＝vstat.pgBox；
     墨迹所需 need 只读 inkNeed（两框各外扩 0.25 sp，歌词框净空 P14＝1.5 sp、其余 P5＝0.5 sp），自然排满率只读 layoutStats（nat）；不读引擎内部值。
     单位 px÷7.5＝sp，比较容差 0.05 sp；V1 / V2 / V13 另判下限「实距 ≥ need − 0.75px」（§1.0「0b 实测与定值」，写在同一断言里）。
     「撑满前」＝V709.vjust 置 0 的自然排版（v709Set 清提示后重排），「撑满后」＝页面现状；页面没有 V709（旧页）时两者同一份。
     组 / 层 / 歌词行数是公式的输入（不是量尺）：组按 vlGroups(voxGroupsOf)（同 renderCore 画括线），层按 vlCtx，n＝lyrRowsOf（离屏口径 LYR_ALL＝false；层词另起行时加层段数），
     s＝lyrStep÷7.5（测试侧同式 ceil(2·max(19, 21·vl))/2，vl＝疏密×歌词行距，layoutCfg 同式钳 0.6–1.6）。
   env：ONLY＝vert 或断言编号（V1…V14）· V709_GATE=all（修前红）· V709_NO729=1（本机省掉 729 档报告） */
const fs = require('fs'), path = require('path');
const K = require('./keys.js');
const GC = require('../geom_census');

const SP = 7.5, TOL = 0.05, LOWPX = 0.75;   /* sp / sp / px */
/* §2.1 参数（测试侧照抄；页面 SKYP 与这份不同时打 ℹ️——调参只改那一行，验收口径同改这里） */
const P = { clr: 0.5, hx: 0.25, brace: 6.5, braceMax: 8, other: 6.5, lyrOwn: 1, lyrNext: 1.5, lyr: 8, lyrMax: 11, sys: 8.5, sysPlus: 1, sysCap: 20, fill: 0.65, wSys: 2.5, wSt: 1, stCap: 3, jLyr: 1, jTop: 0.5 };
/* 与 tv_v697col 同值（只降不升；本段只读，改时两处同改，规格 §6.7 第 13 行） */
const C17_MAX = 215, J_CAP = { J6: 656, J7: 193, T4: 7 };
const cl = (v, d) => Math.max(0.6, Math.min(1.6, +v || d || 1));
const vsOf = s => cl(((s && s.layout) || {}).density, 1);
const vlOf = s => { const L = (s && s.layout) || {}; return cl(L.density, 1) * cl((L.rowGap || {}).lyric, 1); };
const lyrStepT = vl => Math.ceil(2 * Math.max(19, 21 * vl)) / 2;
const sp = px => px / SP;
const f2 = v => v == null || !isFinite(v) ? String(v) : (Math.round(v * 100) / 100).toFixed(2);
const nm = s => String(s.name || '').replace(/（.*/, '').slice(0, 10);
const stat = a => { const z = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); if (!z.length) return '—'; const at = t => z[Math.min(z.length - 1, Math.floor(t * (z.length - 1)))]; return f2(at(0)) + ' / ' + f2(at(0.5)) + ' / ' + f2(at(1)) + '（' + z.length + '）'; };

/* ---------- 样本 ---------- */
const Vn = (d, du, o) => Object.assign({ dur: du, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
/* P6c：tv_perf2 同一份 120 小节分层钢琴（右手 / 左手各带同谱表第二声部，花括号 0–3） */
const P6C = () => ({ v: 3, title: '双声部长谱', key: 'C', beats: 4, unit: 4, tempo: 90, lyricLines: 0, instKey: 'piano', capo: 0, customChords: {}, tabVoices: [],
  voxVoices: ['右手', '右手·2', '左手', '左手·2'], voxNotations: ['staff', 'staff', 'bass', 'bass'], voxLayer: [null, 1, null, 1], voxGroups: [{ type: 'brace', from: 0, to: 3 }],
  mixer: { 'vox:0': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:1': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 },
    'vox:2': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:3': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 } },
  measures: Array.from({ length: 120 }, (_, mi) => ({ tabs: [], repeatStart: false, repeatEnd: false, voxes: [
    [Vn(5, 8), Vn(6, 8), Vn(5, 8), Vn(3, 8), Vn(1, 4, { oct: 1 }), Vn(7, 4)], [Vn(3, 2), Vn(1, 2)],
    [Vn(1, 4, { oct: -1 }), Vn(5, 4, { oct: -1 }), Vn(3, 4, { oct: -1 }), Vn(5, 4, { oct: -1 })],
    mi % 2 ? [Vn(0, 2, { hid: 1 }), Vn(1, 2, { oct: -2 })] : [Vn(1, 1, { oct: -2 })]] })) });
/* LAY6：tv_v705layer V1 的 6 份分层导入谱（层＝紧跟宿主的行） */
const LAYF = ['F07', 'F06', 'F21', 'F14', 'F17', 'F23'];
const BASE = (title, voices, nots, meas, extra) => Object.assign({ v: 3, title, singer: '', lyricist: '', composer: '', maker: '', key: 'C', beats: 4, unit: 4, tempo: 80, capo: 0, customChords: {},
  tabVoices: [], voxVoices: voices, voxNotations: nots, lyricLines: 1, measures: meas.map(vx => ({ tabs: [], voxes: vx })) }, extra || {});
/* 合成 SATB 方括号例（V8b：方括号组样本，审核② geo-M3）：四行五线谱各带一段词、方括号 0–3 */
const SATB = () => { const L = ['春', '风', '又', '绿', '江', '南', '岸', '明']; const M = [];
  for (let k = 0; k < 8; k++) M.push([[Vn(5, 4, { oct: 1, lyrics: [L[k]] }), Vn(3, 4, { oct: 1, lyrics: [L[(k + 1) % 8]] }), Vn(2, 2, { oct: 1, lyrics: [L[(k + 2) % 8]] })],
    [Vn(3, 4, { lyrics: [L[k]] }), Vn(1, 4, { lyrics: [L[(k + 1) % 8]] }), Vn(7, 2, { oct: -1, lyrics: [L[(k + 2) % 8]] })],
    [Vn(5, 4, { lyrics: [L[k]] }), Vn(6, 4, { lyrics: [L[(k + 1) % 8]] }), Vn(5, 2, { lyrics: [L[(k + 2) % 8]] })],
    [Vn(1, 4, { oct: -1, lyrics: [L[k]] }), Vn(4, 4, { oct: -1, lyrics: [L[(k + 1) % 8]] }), Vn(5, 2, { oct: -2, lyrics: [L[(k + 2) % 8]] })]]);
  return BASE('合成 SATB（方括号）', ['女高', '女低', '男高', '男低'], ['staff', 'staff', 'staff', 'bass'], M, { voxGroups: [{ type: 'bracket', from: 0, to: 3 }] }); };
/* 三段词单行旋律（V11 / V12：首字宽窄不同，便于看段号；o.lyric / o.density＝歌词行距 / 疏密；o.paren＝括号力度；o.bass＝下面再加一行低音谱表） */
const LYR3 = o => { o = o || {}; const W = [['A', 'Lovely', 'Wo'], ['la', 'li', 'lu'], ['da', 'di', 'do'], ['ma', 'mi', 'mo']]; const M = [];
  for (let k = 0; k < 12; k++) { const row = [Vn(1 + (k % 5), 4, { lyrics: W[k ? 1 + (k % 3) : 0].slice(), dyn: o.paren ? ['(p)', '(mf)', '(ff)', undefined][k % 4] : undefined }), Vn(2 + (k % 4), 4, { lyrics: W[1 + ((k + 1) % 3)].slice() }),
      Vn(3, 4, { lyrics: W[1 + ((k + 2) % 3)].slice() }), Vn(5, 4, { oct: k % 3 ? 0 : 1, lyrics: W[1 + (k % 3)].slice() })];
    M.push(o.bass ? [row, [Vn(1, 2, { oct: -1 }), Vn(5, 2, { oct: -2 })]] : [row]); }
  return BASE('三段词', o.bass ? ['旋律', '低音'] : ['旋律'], o.bass ? ['staff', 'bass'] : ['staff'], M,
    { lyricLines: 3, layout: { density: o.density || 1, rowGap: { tab: 1, vox: 1, lyric: o.lyric || 1 } } }); };

/* V10 宿主休止夹具（主会话裁定 2026-12-11 ②）：同谱表两个声部（宿主＋层，层行带见证 lay:1）；宿主小节里有音也有休止，休止对着层的高音（A5 / B5 / C6，带上加线），
   按规则 3 被推到谱表上方，本身就是该处最高的墨迹（上方没有更高的层音；四分 / 八分 / 三十二分休止不带短加线，二分休止坐在短加线上、字形在线上方）——
   它的墨迹进不进天际线，决定系统框与行距。（整小节都是休止时画成整小节全休止，挂在短加线下、短加线就是它的顶，字形漏记也量不出，所以每小节都留一个音。）
   RESTX(true)：上面另有一条五线谱（低音 E3 / F3，带下加线），宿主休止对上一行墨迹（V10 的「与上下行墨迹 ≥0.5 sp」；第 0 步页 m0 的三十二分休止（对 C6）与上一行符头只隔 2.27px）；
   RESTX(false)：宿主是首行，12 小节排成多个系统，宿主休止对系统框顶与上一系统的墨迹。
   每 4 小节一组：m0 四分休止 ×2＋三十二分 ×8（对 C6）、m1 八分 ×2（对 B5）＋三十二分 ×8（对 C6）、m2 普通小节（层是低音 G3 / A3）、m3 二分休止（对 C6） */
const RESTX = above => {
  const R = d => Vn(0, d), H = (d, du) => Vn(d, du, { oct: 1 }), H2 = (d, du) => Vn(d, du, { oct: 2 });
  const M = []; for (let k = 0; k < (above ? 4 : 12); k++) { const t = k % 4;
    const host = t === 0 ? [R(4), R(4)].concat(Array(8).fill(32).map(R), [H(1, 4)]) : t === 1 ? [R(8), R(8)].concat(Array(8).fill(32).map(R), [H(2, 2)]) : t === 3 ? [R(2), H(1, 2)] : [H(1, 4), H(2, 4), H(3, 4), H(2, 4)];
    const lay = t === 0 ? [H(6, 4), H(7, 4), H2(1, 4), H(6, 4)] : t === 1 ? [H(7, 4), H2(1, 4), H(6, 2)] : t === 3 ? [H2(1, 2), H(6, 2)] : [Vn(5, 2, { oct: -1 }), Vn(6, 2, { oct: -1 })];
    M.push(above ? [[Vn(3, 4, { oct: -1 }), Vn(4, 4, { oct: -1 }), Vn(3, 4, { oct: -1 }), Vn(4, 4, { oct: -1 })], host, lay] : [host, lay]); }
  const n = above ? 3 : 2, h = above ? 1 : 0, mix = {}; for (let i = 0; i < n; i++) mix['vox:' + i] = Object.assign({ on: true, solo: false, inst: 'piano', vol: 1, pan: null }, i === h + 1 ? { lay: 1 } : {});
  return BASE(above ? '宿主休止·上方有谱表' : '宿主休止·首行', above ? ['上方', '旋律', '旋律·2'] : ['旋律', '旋律·2'], above ? ['staff', 'staff', 'staff'] : ['staff', 'staff'], M,
    { lyricLines: 0, voxLayer: above ? [null, null, 1] : [null, 1], mixer: mix }); };

/* ---------- 页内工具（按源码注入；只读引擎的「组 / 层 / 歌词行数」这几个公式输入，量都从 DOM 与离屏返回值取） ---------- */
function HELPER() {
  if (window.__v9) return true;
  const NS = 'http://www.w3.org/2000/svg';
  /* 遍数（A14）：renderCore 每进一层 AV_PASS（0..2）记最大层数＋1；函数声明可经全局绑定换包装（递归调用也走它） */
  if (typeof renderCore === 'function' && !window.__v9rc) { const o = renderCore; window.__v9rc = o; window.__v9pass = 0;
    renderCore = function () { if (AV_PASS + 1 > window.__v9pass) window.__v9pass = AV_PASS + 1; return o.apply(this, arguments); }; }
  const cp = s => JSON.parse(JSON.stringify(s));
  const sv = () => { const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-30000px;top:0;width:4000px;pointer-events:none';
    const svg = document.createElementNS(NS, 'svg'); host.appendChild(svg); document.body.appendChild(host); return { host, svg }; };
  /* 公式输入：层、组（同 renderCore：叠放时按物理谱表）、每系统每行的歌词行数 n（离屏口径 LYR_ALL＝false；宿主有层且层词另起行时加层段数，同 sysMetrics） */
  const info = (sg, mea) => {
    const keep = song, kL = [LYR_USED, LYR_ANY, LYR_ALL, LYR_PNO];
    try {
      song = sg; lyrScan(); LYR_ALL = false;
      const X = typeof vlCtx === 'function' ? vlCtx() : null, nV = (sg.voxVoices || []).length, NT = sg.voxNotations || [], DU = sg.voxDual || [];
      const G = (X ? vlGroups(voxGroupsOf(sg), X) : voxGroupsOf(sg)) || [];
      const n0 = []; for (let i = 0; i < nV; i++) n0.push(lyrRowsOf(i));
      return { nV, nT: (sg.tabVoices || []).length, staff: n0.map((_, i) => isStaffNota(NT[i])), dual: n0.map((_, i) => !!DU[i]), lay: n0.map((_, i) => !!(X && X.lay(i))),
        grp: G.map(g => ({ type: g.type, from: g.from, to: g.to })),
        lyr: mea.map(m => { const mis = []; for (let k = m[0]; k <= m[1]; k++) mis.push(k); return n0.map((n, i) => n + ((X && X.hasL(i) && vlLyrShow(i, mis)) ? lyrRowsOf(i + 1) : 0)); }) };
    } finally { song = keep; LYR_USED = kL[0]; LYR_ANY = kL[1]; LYR_ALL = kL[2]; LYR_PNO = kL[3]; }
  };
  /* 参照线：五线谱行底线（rect[data-row=vox][data-staffb]，§1.0），按系统归行（首次出现的小节号落在哪个系统） */
  const rowsOf = (svg, mea) => { const out = new Map();
    svg.querySelectorAll('rect[data-row="vox"][data-staffb]').forEach(el => { const vi = +el.getAttribute('data-vi'), mi = +el.getAttribute('data-mi'), b = +el.getAttribute('data-staffb');
      const si = mea.findIndex(m => mi >= m[0] && mi <= m[1]); if (si < 0) return; const k = si + ':' + vi; if (!out.has(k)) out.set(k, { si, vi, b }); });
    return [...out.values()]; };
  /* 离屏排一份（crop:false）：o.geom 开普查标记；o.keep 留在页里（#v9svg）给 inkNeed / 普查用；o.same 用同一个曲谱对象（热排）；o.html 带回 innerHTML */
  const R = (s0, o) => {
    o = o || {};
    const sg = o.same || migrate(cp(s0));
    const { host, svg } = sv();
    const nc0 = typeof SKY_NC === 'number' ? SKY_NC : null;
    window.__v9pass = 0;
    if (o.geom) window.__pyqGeom = true;
    let r = null;
    try { r = renderOffscreen({ song: sg, target: svg, pageW: o.pageW || 870, paperW: (o.pageW || 870) + 30, crop: false }) || {}; }
    finally { window.__pyqGeom = false; }
    const vb = svg.viewBox.baseVal; svg.setAttribute('width', vb.width); svg.setAttribute('height', vb.height);
    const mea = r.sysMea || [];
    const out = { pages: r.pages, systems: r.systems, sysGeo: (r.sysGeo || []).map(g => ({ y0: g.y0, y1: g.y1 })), sysPg: (r.sysPg || []).slice(), sysMea: mea, geo: r.geo || null,
      pgBox: r.vstat && r.vstat.pgBox ? r.vstat.pgBox : null, pageW: r.pageW, passes: window.__v9pass, nc: (nc0 == null || typeof SKY_NC !== 'number') ? null : SKY_NC - nc0,
      rows: rowsOf(svg, mea), pgno: svg.querySelectorAll('.pgfolio').length };
    if (o.info) out.info = info(sg, mea);
    if (o.html) out.html = svg.innerHTML;
    if (o.keep) { if (window.__v9k) window.__v9k.host.remove(); svg.id = 'v9svg'; window.__v9k = { host, svg, sg, mea }; } else host.remove();
    return out;
  };
  /* inkNeed / 普查按选择器量已排好的 #v9svg 时，全局 song 换成被排的那份（同 inkNeed 的 {song} 路径） */
  const swap = on => { if (on) { window.__v9ks = song; song = window.__v9k.sg; window.__gcSysMea = window.__v9k.mea; } else if ('__v9ks' in window) { song = window.__v9ks; delete window.__v9ks; } };
  const drop = () => { if (window.__v9k) { window.__v9k.host.remove(); window.__v9k = null; } window.__gcLast = null; };
  /* 普查墨迹（geom_census collect，经 __gcRun 的 svg 口径；jp:true 保留简谱 / 六线谱元素）：o.cats 带回类别对，o.compact 带回紧凑元素表 */
  const census = o => { o = o || {}; swap(1); let out, L;
    try { out = __gcRun(null, { svg: '#v9svg', keep: true, jp: o.jp !== false }); L = window.__gcLast; window.__gcLast = null; } finally { swap(0); }
    const items = L ? L.items : [];
    return { items, cats: out ? out.pairs.map(q => q.cat) : [] }; };
  const compact = items => items.map(x => [x.cls, x.vi, x.mi, x.ci, x.tab ? 1 : 0, x.jp ? 1 : 0, x.gst ? 1 : 0].concat(x.box.map(v => +(+v).toFixed(2)), [x.tag === 'text' ? +x.el.getAttribute('y') : null, x.tag === 'text' ? (x.el.getAttribute('text-anchor') || '') : '', x.txt || '']));
  /* V5：每页普查墨迹的最高 / 最低（按框中心归页） */
  const pgInk = (pgH, gap, pages) => { const { items } = census(), step = pgH + gap, Pg = [];
    for (let p = 0; p < pages; p++) Pg.push([Infinity, -Infinity]);
    items.forEach(x => { const b = x.box; if (!b || !b.every(Number.isFinite)) return; const p = Math.floor(((b[1] + b[3]) / 2) / step); if (p < 0 || p >= pages) return;
      Pg[p][0] = Math.min(Pg[p][0], b[1]); Pg[p][1] = Math.max(Pg[p][1], b[3]); });
    return Pg.map(q => q.map(v => isFinite(v) ? +v.toFixed(2) : null)); };
  /* V7 ①：同一对象连排两次 vs 新拷贝冷排（innerHTML）；顺带记冷排遍数与 SKY_NC 增量（V8a / V8b） */
  const hotCold = (s0) => { const a = migrate(cp(s0)), A1 = R(null, { same: a, html: true }), A2 = R(null, { same: a, html: true }), b = migrate(cp(s0)), B1 = R(null, { same: b, html: true });
    return { hot: A2.html === B1.html, cold: A1.html === B1.html, pA: A1.passes, pH: A2.passes, pB: B1.passes, ncA: A1.nc, ncH: A2.nc, ncB: B1.nc, len: B1.html.length }; };
  /* V7 ②：编辑器（固定版宽 870）载入后在同一 song 对象上原地改一个音（A→B，不撤销）/ 再改回（B→A），SYS_GEO 对新拷贝冷排离屏 */
  const edHot = (s0) => {
    window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
    const s = cp(s0); s.layout = Object.assign({}, s.layout || {}, { fixed: true });
    undoStack.length = 0; redoStack.length = 0; loadSong(s);
    sel = { mi: 0, row: (song.voxVoices || []).length ? 'vox' : 'tab', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; measureSel = null; blurSel = true; render();
    const geo = () => JSON.stringify((SYS_GEO || []).map(g => [g.y0, g.y1]));
    const cold = () => { const c = migrate(cp(song)), { host, svg } = sv(); let r = null; try { r = renderOffscreen({ song: c, target: svg, pageW: 870, paperW: 900, crop: false }); } finally { host.remove(); }
      return JSON.stringify(((r && r.sysGeo) || []).map(g => [g.y0, g.y1])); };
    const g0 = geo(), c0 = cold(), Ms = song.measures, mid = Math.floor(Ms.length / 2); let tg = null;
    for (let k = 0; k < Ms.length && !tg; k++) { const mi = (mid + k) % Ms.length, cs = ((Ms[mi].voxes || [])[0]) || []; for (let ci = 0; ci < cs.length; ci++) if (cs[ci] && cs[ci].deg > 0) { tg = { mi, ci }; break; } }
    if (!tg) return { err: '没有可改的音' };
    const c = Ms[tg.mi].voxes[0][tg.ci], o0 = c.oct || 0;
    c.oct = o0 + 2; render(); const g1 = geo(), c1 = cold();
    c.oct = o0; render(); const g2 = geo();
    const d = (x, y) => { if (x === y) return ''; const X = JSON.parse(x), Y = JSON.parse(y); const i = X.findIndex((v, k) => !Y[k] || v[0] !== Y[k][0] || v[1] !== Y[k][1]); return '系统 ' + X.length + '/' + Y.length + ' 首差 #' + i + ' ' + JSON.stringify(X[i]) + ' vs ' + JSON.stringify(Y[i]); };
    return { tg, n: (SYS_GEO || []).length, moved: g1 !== g0, e0: d(g0, c0), e1: d(g1, c1), e2: d(g2, c0) };
  };
  /* V12 段号（verseR＝0）：各段段号右缘＝该段首字（数据里的整段文字，lyrSplit 量宽）左缘 −4（HEAD 式，逐段算） */
  const verseHead = () => { const K0 = window.__v9k, out = [];
    K0.svg.querySelectorAll('text[data-g="verse"][data-lyrsel]').forEach(el => { const li = +el.getAttribute('data-lyrsel'), [vi, mi, ci] = (el.getAttribute('data-gq') || '').split(':').map(Number);
      const col = (((K0.sg.measures[mi] || {}).voxes || [])[vi] || [])[ci]; const ly = col && (col.lyrics || [])[li]; if (!ly) return;
      const yy = +el.getAttribute('y'), t = [...K0.svg.querySelectorAll('text[data-g="lyr"][data-gq="' + vi + ':' + mi + ':' + ci + '"]')].find(e => Math.abs(+e.getAttribute('y') - yy) < 0.01);
      if (!t) return; const bw = lyrSplit(ly).bw, an = t.getAttribute('text-anchor') || 'start', nx = an === 'middle' ? +t.getAttribute('x') : +t.getAttribute('x') + bw / 2;
      out.push({ li, x: +el.getAttribute('x'), want: +(nx - bw / 2 - 4).toFixed(2), anchor: el.getAttribute('text-anchor') }); });
    return out; };
  /* V12 括号力度（parenH＝0）：一个括号力度 <g data-dyn="(…)"> 里括号与字母同一个均匀缩放、括号纵向中心＝字母墨迹框中心（HEAD 的 dynParenRun） */
  const parenHead = () => { const out = [];
    window.__v9k.svg.querySelectorAll('g[data-dyn^="("]').forEach(g => { const ps = [...g.querySelectorAll('path')]; if (ps.length < 3) return;
      const T = ps.map(p => { const m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\)\s*scale\(\s*(-?[\d.]+)(?:[ ,]+(-?[\d.]+))?\)/.exec(p.getAttribute('transform') || ''); if (!m) return null;
        const b = p.getBBox(), kx = +m[3], ky = m[4] != null ? +m[4] : kx; return { kx, ky, y0: +m[2] + ky * b.y, y1: +m[2] + ky * (b.y + b.height) }; });
      if (T.some(t => !t)) { out.push({ dyn: g.getAttribute('data-dyn'), err: 'transform 不是 translate+scale' }); return; }
      const L = T[0], Rr = T[T.length - 1], mid = T.slice(1, -1), my0 = Math.min(...mid.map(t => t.y0)), my1 = Math.max(...mid.map(t => t.y1));
      out.push({ dyn: g.getAttribute('data-dyn'), ks: T.map(t => t.kx + (t.ky !== t.kx ? '/' + t.ky : '')), dc: +(((L.y0 + L.y1) / 2) - ((my0 + my1) / 2)).toFixed(2), dcR: +(((Rr.y0 + Rr.y1) / 2) - ((my0 + my1) / 2)).toFixed(2) }); });
    return out; };
  /* V12 房子收钩（voltaGap＝0）：收钩竖线 x＝本小节右小节线 x−2（右小节线＝barzone 热区 x＋5，热区按 data-bar 起止小节） */
  const voltaHead = () => { const svg = window.__v9k.svg, bz = [...svg.querySelectorAll('rect.barzone[data-bar]')].map(r => ({ x: +r.getAttribute('x') + 5, y0: +r.getAttribute('y'), y1: +r.getAttribute('y') + +r.getAttribute('height'), w: +r.getAttribute('width') })).filter(r => r.w === 10);
    return [...svg.querySelectorAll('line[data-vhook]')].map(l => { const x = +l.getAttribute('x1'), y = +l.getAttribute('y1'); const near = bz.filter(r => y <= r.y1 + 40 && y >= r.y0 - 60).sort((a, b) => Math.abs(a.x - 2 - x) - Math.abs(b.x - 2 - x))[0];
      return { x, bx: near ? near.x : null }; }); };
  window.__v9 = { R, info, swap, drop, census, compact, pgInk, hotCold, edHot, verseHead, parenHead, voltaHead };
  return true;
}

module.exports = {
  seg: 'vert', owner: 'a 竖向组', ids: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8a', 'V8b', 'V9', 'V10', 'V11', 'V12', 'V13', 'V14'],
  run: async ctx => {
    const { EV, J } = ctx, G = K.gateT(ctx), want = ctx.want, any = ids => ids.some(want);
    const A = await ctx.open('x=1', { w: 1280, h: 900 }), pg = A.pg;
    await EV(pg, () => document.fonts && document.fonts.ready.then(() => 1));
    await pg.evaluate('(' + HELPER.toString() + ')()');
    await GC.inject(pg);
    const PI = await EV(pg, () => ({ v709: typeof V709 === 'object' && V709 ? Object.assign({}, V709) : null, skyp: typeof SKYP === 'object' ? SKYP : null }));
    if (PI.skyp) { const dif = Object.keys(P).filter(k => PI.skyp[k] !== P[k]); if (dif.length) ctx.note('vert：页面 SKYP 与本段照抄的 §2.1 参数不同（验收口径按本段）：' + dif.map(k => k + ' ' + PI.skyp[k] + '≠' + P[k]).join(' · ')); }
    ctx.note('vert：被测页 V709＝' + (PI.v709 ? J(PI.v709) : '（无，旧页）'));

    /* 样本 */
    const SEED = GC.libSamples().map(s => ({ name: s.name, id: s.id, song: s.song, grp: 'SEED29' }));
    const STR = GC.stressSamples().map(s => ({ name: s.name, song: s.song, grp: 'STR11' }));
    const PRE = (await EV(pg, () => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: p.make() })))).map(s => Object.assign(s, { grp: 'PRE16' }));
    const LAYX = LAYF.map(f => fs.readFileSync(path.join(ctx.TESTS, 'fixtures', 'v705', f + '.musicxml'), 'utf8'));
    const LAY = (await EV(pg, xs => xs.map(x => JSON.parse(JSON.stringify(importMusicXML(x).song))), LAYX)).map((s, i) => ({ name: 'LAY·' + LAYF[i], song: s, grp: 'LAY6' }));
    const P6 = [{ name: 'P6c 分层钢琴', song: P6C(), grp: 'P6c' }];
    const ALL = SEED.concat(STR, PRE, LAY, P6);
    const LIB10 = K.LIB10.map(id => SEED.find(s => s.id === id)).filter(Boolean);
    const hasKey = k => !!(PI.v709 && k in PI.v709);

    /* ================= 共用数据：撑满后（页面现状，GEOM_ON、inkNeed）与撑满前（vjust＝0）两份排版 ================= */
    let D = null;
    if (any(['V1', 'V2', 'V3', 'V4', 'V5', 'V13', 'V14'])) {
      D = [];
      for (const s of ALL) {
        const m = await EV(pg, s0 => __v9.R(s0, { geom: true, keep: true, info: true }), s.song);
        if (!m || m.err) { D.push({ s, err: (m && m.err) || '排版失败' }); continue; }
        const I = m.info, nl = []; for (let i = 0; i < I.nV; i++) if (!I.lay[i]) nl.push(i);
        const pairs = nl.slice(1).map((v, k) => [nl[k], v]);
        let nd = null;
        await EV(pg, () => __v9.swap(1));
        try { nd = pairs.length ? await GC.inkNeed(pg, '#v9svg', { sysMea: m.sysMea, pairs }) : { pairs: [] }; } catch (e) { nd = { err: String(e.message || e).slice(0, 200), pairs: [] }; }
        finally { await EV(pg, () => __v9.swap(0)); }
        let ink = null;
        if (s.grp === 'SEED29' && want('V5') && m.geo) ink = await EV(pg, ([h, g, n]) => __v9.pgInk(h, g, n), [m.geo.pgH, m.geo.gap, m.pages]);
        await EV(pg, () => __v9.drop());
        D.push({ s, m, nd, ink });
      }
      const vj0 = hasKey('vjust') ? await K.set(pg, 'vjust', 0) : undefined;
      try { for (const d of D) if (!d.err) d.m0 = await EV(pg, s0 => __v9.R(s0, {}), d.s.song); }
      finally { if (vj0 !== undefined) await K.set(pg, 'vjust', vj0); }
    }
    const derr = D ? D.filter(d => d.err || (d.nd && d.nd.err) || (d.m0 && d.m0.err)).map(d => nm(d.s) + '：' + (d.err || (d.nd && d.nd.err) || d.m0.err)) : [];
    if (derr.length) ctx.T(false, 'V0 竖向段取样（排版 / inkNeed）', derr.slice(0, 6).join(' | '));

    /* 行对（V1 / V2 / V13）：need / cur 来自 inkNeed（撑满后那份排版），撑满前从 vjust＝0 那份的参照线算 */
    const PR = [];
    if (D) for (const d of D) {
      if (d.err || !d.nd || d.nd.err) continue;
      const I = d.m.info, b0 = new Map(((d.m0 || {}).rows || []).map(r => [r.si + ':' + r.vi, r.b])), s1 = lyrStepT(vlOf(d.s.song)) / SP;
      d.nd.pairs.forEach(q => {
        const brace = I.grp.some(g => g.type === 'brace' && g.from <= q.vu && q.vl <= g.to), n = ((I.lyr[q.si]) || [])[q.vu] || 0;
        const u0 = b0.get(q.si + ':' + q.vu), l0 = b0.get(q.si + ':' + q.vl), cur0 = (u0 != null && l0 != null) ? (l0 - 30) - u0 : null;
        const type = brace ? 'brace' : n > 0 ? 'lyr' : 'other';
        const floor = type === 'lyr' ? P.lyr + s1 * (n - 1) : type === 'brace' ? P.brace : P.other;
        PR.push({ d, name: nm(d.s), si: q.si, m0: q.m0, vu: q.vu, vl: q.vl, type, n, s: s1, floor, need: q.need, cur: q.cur, cur0: cur0 == null ? q.cur : cur0, by: q.by });
      });
    }
    const lowBad = r => Math.min(r.cur, r.cur0) < r.need - LOWPX;
    const prDesc = (r, extra) => r.name + ' 系统' + r.si + '（第' + (r.m0 + 1) + '小节起）' + r.vu + '→' + r.vl + ' 前 ' + f2(sp(r.cur0)) + ' 后 ' + f2(sp(r.cur)) + ' need ' + f2(sp(r.need)) + ' sp' + (extra ? ' ' + extra : '');
    const pairGate = (id, type, title, why) => {
      if (!want(id) || !D) return;
      const L = PR.filter(r => r.type === type), bad = [], cnt = {};
      L.forEach(r => { const w = why(r); w.forEach(x => { const k = x.replace(/[=（(].*$/, ''); cnt[k] = (cnt[k] || 0) + 1; }); if (w.length) bad.push(prDesc(r, w.join('、'))); });
      G(!derr.length && !bad.length, id + ' ' + title + '（全样本 ' + L.length + ' 对；前 / 后 / need 单位 sp）',
        '不达标 ' + bad.length + ' 对（按条：' + (Object.entries(cnt).map(([k, v]) => k + ' ' + v).join(' · ') || '—') + '）；撑满后 最小 / 中位 / 最大 ' + stat(L.map(r => sp(r.cur))) + (bad.length ? '｜' + bad.slice(0, 8).join('；') : ''));
    };
    /* V1＝A1 大谱表：≥6.5；≤max(8, need＋0.25)；撑满前后相等；≥need−0.75px */
    pairGate('V1', 'brace', '大谱表（同一花括号组相邻谱表，上谱表底线→下谱表顶线）：≥6.5；≤max(8, need＋0.25)；撑满前后相等；≥need−0.75px', r => {
      const w = [], a = sp(r.cur), b = sp(r.cur0), nd = sp(r.need);
      if (Math.min(a, b) < P.brace - TOL) w.push('<6.5');
      if (b > Math.max(P.braceMax, nd + P.hx) + TOL) w.push('>max(8,need+0.25)=' + f2(Math.max(P.braceMax, nd + P.hx)));
      if (Math.abs(a - b) > TOL) w.push('撑满前后不等');
      if (lowBad(r)) w.push('<need−0.75px');
      return w; });
    /* V2＝A2 有词谱表→下一谱表：≥8＋s(n−1)；撑满前 ≤max(11＋s(n−1), need＋0.25)；撑满后 ≤max(11＋s(n−1), 撑满前)；≥need−0.75px */
    pairGate('V2', 'lyr', '有词谱表→下一谱表（n＝lyrRowsOf，s＝lyrStep÷7.5）：≥8＋s(n−1)；撑满前 ≤max(11＋s(n−1), need＋0.25)；撑满后 ≤max(11＋s(n−1), 撑满前)；≥need−0.75px', r => {
      const w = [], a = sp(r.cur), b = sp(r.cur0), nd = sp(r.need), mx = P.lyrMax + r.s * (r.n - 1);
      if (Math.min(a, b) < r.floor - TOL) w.push('<' + f2(r.floor) + '（n=' + r.n + '）');
      if (b > Math.max(mx, nd + P.hx) + TOL) w.push('撑满前>max(' + f2(mx) + ',need+0.25)');
      if (a > Math.max(mx, b) + TOL) w.push('撑满后>max(' + f2(mx) + ',撑满前)');
      if (lowBad(r)) w.push('<need−0.75px');
      return w; });
    /* V13＝A3 其余相邻五线谱：≥6.5；撑满前 ≤max(6.5, need＋0.25)；撑满后 ≤撑满前＋3；≥need−0.75px */
    pairGate('V13', 'other', '其余相邻五线谱（不同花括号组、上谱表无词）：≥6.5；撑满前 ≤max(6.5, need＋0.25)；撑满后 ≤撑满前＋3；≥need−0.75px', r => {
      const w = [], a = sp(r.cur), b = sp(r.cur0), nd = sp(r.need);
      if (Math.min(a, b) < P.other - TOL) w.push('<6.5');
      if (b > Math.max(P.other, nd + P.hx) + TOL) w.push('撑满前>max(6.5,need+0.25)=' + f2(Math.max(P.other, nd + P.hx)));
      if (a > b + P.stCap + TOL) w.push('撑满后>撑满前+3');
      if (lowBad(r)) w.push('<need−0.75px');
      return w; });

    /* 系统间（V3 / V4 共用）：上系统末行底线→下系统首行顶线，两侧都是五线谱行（非对照谱、无六线谱行在上）才按谱线量 */
    const fold = r => sp(r.cur0) - (r.floor - P.other);
    const sysPairs = d => {
      const I = d.m.info, out = [];
      const nl = []; for (let i = 0; i < I.nV; i++) if (!I.lay[i]) nl.push(i);
      const last = nl[nl.length - 1], first = nl[0], staffEdge = I.nT === 0 && nl.length && I.staff[last] && !I.dual[last] && I.staff[first] && !I.dual[first];
      const bAt = (M, si, vi) => { const r = (M.rows || []).find(x => x.si === si && x.vi === vi); return r ? r.b : null; };
      for (let k = 0; k + 1 < d.m.systems; k++) {
        if (d.m.sysPg[k] !== d.m.sysPg[k + 1]) continue;
        const q = { k, staff: staffEdge };
        if (staffEdge) { const a1 = bAt(d.m, k, last), a2 = bAt(d.m, k + 1, first), z1 = bAt(d.m0, k, last), z2 = bAt(d.m0, k + 1, first);
          if (a1 == null || a2 == null || z1 == null || z2 == null) q.staff = false; else { q.after = a2 - 30 - a1; q.before = z2 - 30 - z1; } }
        if (!q.staff) { q.after = d.m.sysGeo[k + 1].y0 - d.m.sysGeo[k].y1; q.before = d.m0.sysGeo[k + 1].y0 - d.m0.sysGeo[k].y1; }
        out.push(q);
      }
      return out;
    };
    /* V3＝A4 系统间（P16）：≥max(8.5, 两系统内最大折算谱表间距＋1)（折算＝间距−(stFloor−6.5)，按撑满前）；撑满后 ≤max(min(2×撑满前, 20), 撑满前)；
       夹紧（A4 加条）：撑满后任一谱表间折算值 ≤ 相邻系统间 −1 */
    if (want('V3') && D) {
      const L = [], lo = [], hi = [], cm = [];
      for (const d of D) {
        if (d.err || !d.m0) continue;
        const prs = PR.filter(r => r.d === d), mxF = si => { const v = prs.filter(r => r.si === si).map(fold); return v.length ? Math.max(...v) : -Infinity; };
        const SPs = sysPairs(d).filter(q => q.staff);
        SPs.forEach(q => { const LL = Math.max(P.sys, Math.max(mxF(q.k), mxF(q.k + 1)) + P.sysPlus), a = sp(q.after), b = sp(q.before), tag = nm(d.s) + ' 系统' + q.k + '→' + (q.k + 1) + ' 前 ' + f2(b) + ' 后 ' + f2(a);
          if (Math.min(a, b) < LL - TOL) lo.push(tag + ' <' + f2(LL));
          const cap = Math.max(Math.min(2 * b, P.sysCap), b); if (a > cap + TOL) hi.push(tag + ' >' + f2(cap));
          L.push(a); });
        /* 夹紧：撑满后折算 = 后间距 − (stFloor−6.5) */
        prs.forEach(r => { const adj = SPs.filter(q => q.k === r.si || q.k + 1 === r.si).map(q => sp(q.after)); if (!adj.length) return;
          const fa = sp(r.cur) - (r.floor - P.other), lim = Math.min(...adj) - P.sysPlus; if (fa > lim + TOL) cm.push(prDesc(r, '折算 ' + f2(fa) + ' > 相邻系统间−1 ' + f2(lim))); });
      }
      const nb = lo.length + hi.length + cm.length;
      G(!derr.length && !nb, 'V3 系统间（同页相邻系统、两侧都是五线谱行；P16 折算口径）：≥max(8.5, 两系统内最大折算谱表间距＋1)；撑满后 ≤max(min(2×撑满前, 20), 撑满前)；折算谱表间撑后 ≤相邻系统间−1（' + L.length + ' 对）',
        '系统间 最小 / 中位 / 最大 ' + stat(L) + '｜下限不达标 ' + lo.length + (lo.length ? '：' + lo.slice(0, 10).join('；') : '') + '｜上限 ' + hi.length + (hi.length ? '：' + hi.slice(0, 4).join('；') : '') + '｜夹紧 ' + cm.length + (cm.length ? '：' + cm.slice(0, 3).join('；') : ''));
    }

    /* V14＝A21 系统框不重叠：同页相邻系统 y0(k+1) − y1(k) ≥ 9×vs − 0.5px（全样本） */
    if (want('V14') && D) {
      const bad = []; let n = 0, mn = Infinity;
      for (const d of D) { if (d.err) continue; const g = 9 * vsOf(d.s.song) - 0.5;
        for (let k = 0; k + 1 < d.m.systems; k++) { if (d.m.sysPg[k] !== d.m.sysPg[k + 1]) continue; n++; const v = d.m.sysGeo[k + 1].y0 - d.m.sysGeo[k].y1; mn = Math.min(mn, v - g + 0.5);
          if (v < g) bad.push(nm(d.s) + ' 系统' + k + '→' + (k + 1) + ' ' + f2(v) + 'px < ' + f2(g)); } }
      G(!derr.length && !bad.length, 'V14 系统框不重叠：全样本同页相邻系统 y0(k＋1) − y1(k) ≥ 9×vs − 0.5px（' + n + ' 对）', '违反 ' + bad.length + '，框缝减 9×vs 最小 ' + f2(mn) + 'px' + (bad.length ? '｜' + bad.slice(0, 8).join('；') : ''));
    }

    /* V4＝A5 / A6 撑满（LIB10＋SEED29＝SEED29）：自然排满率 f 读 layoutStats（vjust＝0）；非末页、≥2 系统、f ≥0.65 的页二选一：
       (a) |末系统框底 − 内容底| ≤1px；(b) 全部可撑间隙到 §2.1 上限（逐个 ±0.5px；余量留页底，逐页列名）；其余非末页系统 y 与 vjust＝0 逐值同；末页不越内容底 */
    if (want('V4') && D) {
      const LS = await GC.layoutStats(pg, SEED, { pageW: 870, nat: true });
      const bad = [], capPg = [], fills = []; let nStr = 0, nA = 0;
      for (const d of D.filter(x => x.s.grp === 'SEED29' && !x.err && x.m0)) {
        const ls = (LS.find(x => x.id === d.s.id) || {}).o; const o = ls && ls[870]; if (!o) { bad.push(nm(d.s) + ' layoutStats 无结果'); continue; }
        if (JSON.stringify(o.sysPg) !== JSON.stringify(d.m0.sysPg)) { bad.push(nm(d.s) + ' layoutStats 与撑满前排版分页不同'); continue; }
        fills.push({ n: nm(d.s), f: o.fill, low: o.low65 });
        const m = d.m, m0 = d.m0, SPs = sysPairs(d), prs = PR.filter(r => r.d === d);
        for (let p = 0; p < m.pages; p++) {
          const idx = m.sysPg.map((q, i) => q === p ? i : -1).filter(i => i >= 0); if (!idx.length) continue;
          const lastS = idx[idx.length - 1], box = (m.pgBox || [])[p];
          if (p === m.pages - 1) { if (box && m.sysGeo[lastS].y1 > box[1] + 0.5) bad.push(nm(d.s) + ' 末页 p' + (p + 1) + ' 越内容底 ' + f2(m.sysGeo[lastS].y1 - box[1]) + 'px'); continue; }
          const f = o.fill[p];
          if (idx.length < 2 || !(f >= P.fill)) { const mv = idx.filter(i => Math.abs(m.sysGeo[i].y0 - m0.sysGeo[i].y0) > 1e-6);
            if (mv.length) bad.push(nm(d.s) + ' p' + (p + 1) + '（不撑：f=' + f2(f) + '、' + idx.length + ' 系统）系统 y 与 vjust＝0 不同 ' + mv.length + ' 个'); continue; }
          nStr++;
          if (box && Math.abs(m.sysGeo[lastS].y1 - box[1]) <= 1) { nA++; continue; }
          /* (b) 逐个间隙核上限（vjCap 同式） */
          const sp2 = SPs.filter(q => idx.includes(q.k) && idx.includes(q.k + 1)), w = [];
          const sysCap = q => Math.max(Math.min(2 * q.before, P.sysCap * SP), q.before);
          sp2.forEach(q => { if (Math.abs(q.after - sysCap(q)) > 0.5) w.push('系统' + q.k + '→' + (q.k + 1) + ' ' + f2(sp(q.after)) + '/' + f2(sp(sysCap(q)))); });
          prs.filter(r => idx.includes(r.si)).forEach(r => {
            let cap = r.type === 'brace' ? r.cur0 : r.type === 'lyr' ? Math.max((P.lyrMax + r.s * (r.n - 1)) * SP, r.cur0) : r.cur0 + P.stCap * SP;
            const adj = sp2.filter(q => q.staff && (q.k === r.si || q.k + 1 === r.si)).map(sysCap);
            if (adj.length) cap = Math.min(cap, Math.min(...adj) - P.sysPlus * SP + (r.floor - P.other) * SP);
            cap = Math.max(cap, r.cur0);
            if (Math.abs(r.cur - cap) > 0.5) w.push('谱表' + r.vu + '→' + r.vl + '@系统' + r.si + ' ' + f2(sp(r.cur)) + '/' + f2(sp(cap)));
          });
          if (!w.length) capPg.push(nm(d.s) + ' p' + (p + 1) + ' 余量 ' + f2(sp(box ? box[1] - m.sysGeo[lastS].y1 : NaN)) + ' sp');
          else bad.push(nm(d.s) + ' p' + (p + 1) + '（f=' + f2(f) + '）末系统框底离内容底 ' + f2(box ? box[1] - m.sysGeo[lastS].y1 : NaN) + 'px、未到上限 ' + w.length + ' 处：' + w.slice(0, 3).join('，'));
        }
      }
      const allF = [].concat(...fills.map(x => x.f)), lows = fills.filter(x => x.low.length).map(x => x.n + ' p' + x.low.join('/'));
      ctx.note('V4 打印（A6 自然排满率，vjust＝0，SEED29 非末页）：均值 ' + f2(allF.reduce((a, v) => a + v, 0) / Math.max(1, allF.length)) + '，≥0.65 ' + allF.filter(v => v >= 0.65).length + '/' + allF.length + '，≥0.85 ' + allF.filter(v => v >= 0.85).length + '/' + allF.length + '；<0.65：' + (lows.join('、') || '无'));
      ctx.note('V4 (b) 类（全部可撑间隙到上限、余量留页底）' + capPg.length + ' 页' + (capPg.length ? '：' + capPg.join('；') : ''));
      G(!derr.length && !bad.length, 'V4 撑满（SEED29、870；非末页 ≥2 系统 f≥0.65 的页：|末系统框底−内容底| ≤1px 或全部可撑间隙到上限；其余非末页 y 与 vjust＝0 逐值同；末页不越内容底）',
        '应撑 ' + nStr + ' 页，(a) 撑到底 ' + nA + '、(b) 到上限 ' + capPg.length + '；不达标 ' + bad.length + (bad.length ? '｜' + bad.slice(0, 8).join('；') : ''));
    }

    /* V5＝A7 页边（不印页码时）：每页最低墨迹→纸底、非首页最高墨迹→纸顶 ≥10mm−0.5px（mm＝px×210÷PAGE_W；墨迹＝普查 data-g，不含屏幕页码 / 页框） */
    if (want('V5') && D) {
      const bad = [], B = [], Tp = []; let skip = 0;
      for (const d of D.filter(x => x.s.grp === 'SEED29' && !x.err)) {
        if (d.m.pgno) { skip++; continue; }
        const mm10 = 10 * d.m.pageW / 210, step = d.m.geo.pgH + d.m.geo.gap;
        (d.ink || []).forEach((q, p) => { if (q[1] == null) return;
          const bot = p * step + d.m.geo.pgH - q[1]; B.push(bot * 210 / d.m.pageW); if (bot < mm10 - 0.5) bad.push(nm(d.s) + ' p' + (p + 1) + ' 下 ' + f2(bot * 210 / d.m.pageW) + 'mm');
          if (p > 0) { const top = q[0] - p * step; Tp.push(top * 210 / d.m.pageW); if (top < mm10 - 0.5) bad.push(nm(d.s) + ' p' + (p + 1) + ' 上 ' + f2(top * 210 / d.m.pageW) + 'mm'); } });
      }
      G(!derr.length && !bad.length, 'V5 页边（SEED29、870，不印页码）：每页最低墨迹→纸底、非首页最高墨迹→纸顶 ≥10mm−0.5px',
        '不达标 ' + bad.length + ' 处；下边 mm 最小 / 中位 / 最大 ' + stat(B) + '；上边 ' + stat(Tp) + (skip ? '；印页码跳过 ' + skip + ' 首' : '') + (bad.length ? '｜' + bad.slice(0, 8).join('；') : ''));
    }

    /* V6＝A11 报告（LIB10 × 844 / 870 / 896）：页数、系统数；|Δ页| ≤max(1, 4%×页)、|Δ系统| ≤max(1, 10%×系统) 只报告（门在 tv_v697col W3） */
    if (want('V6')) {
      const R6 = await GC.layoutStats(pg, LIB10, { pageW: [844, 870, 896] });
      const rows = [], over = []; let ok = R6.length === LIB10.length;
      R6.forEach(x => { const o = x.o, a = o[844], b = o[870], c = o[896]; if (!a || !b || !c) { ok = false; return; }
        rows.push(nm(x) + ' ' + a.pages + '/' + b.pages + '/' + c.pages + '页 ' + a.sys + '/' + b.sys + '/' + c.sys + '系统');
        const dp = Math.max(Math.abs(a.pages - b.pages), Math.abs(c.pages - b.pages)), ds = Math.max(Math.abs(a.sys - b.sys), Math.abs(c.sys - b.sys));
        if (dp > Math.max(1, 0.04 * b.pages) || ds > Math.max(1, 0.1 * b.sys)) over.push(nm(x) + '（Δ页 ' + dp + '、Δ系统 ' + ds + '）'); });
      ctx.note('V6 报告（A11，844 / 870 / 896）：' + rows.join('；') + '｜超出相对口径 ' + over.length + ' 首' + (over.length ? '：' + over.join('、') : ''));
      G(ok, 'V6 版宽 ±3% 报告已出（LIB10 × 844 / 870 / 896 页数与系统数；门在 tv_v697col W3，本条只报告）', rows.length + ' 首');
    }

    /* ================= V7 / V8：热排＝冷排、遍数、SKY_NC ================= */
    const XS = ALL.concat([{ name: '合成 SATB（方括号）', song: SATB(), grp: 'X' }]);
    let HC = null;
    if (any(['V7', 'V8a', 'V8b'])) {
      HC = [];
      for (const s of XS) { const r = await EV(pg, s0 => __v9.hotCold(s0), s.song); HC.push({ s, r }); }
    }
    if (want('V7') && HC) {
      const bad = HC.filter(x => !x.r || x.r.err || !x.r.hot || !x.r.cold).map(x => nm(x.s) + (x.r && x.r.err ? ' ' + x.r.err : (x.r && !x.r.cold ? ' 冷排两次不同' : ' 热排≠冷排')));
      const E = await ctx.open('x=1', { w: 1440, h: 900 });
      await EV(E.pg, () => document.fonts && document.fonts.ready.then(() => 1));
      await E.pg.evaluate('(' + HELPER.toString() + ')()');
      const eds = [];
      for (const id of ['lib-os-lc5100543', 'lib-os-lc6650166']) {   /* 天鹅之歌（踏板 / 力度多）、夏威夷骊歌（方括号组） */ const s = SEED.find(x => x.id === id); if (!s) { bad.push('样本 ' + id + ' 不在曲库'); continue; }
        const r = await EV(E.pg, s0 => __v9.edHot(s0), s.song); eds.push(nm(s) + (r && r.tg ? '（改 m' + (r.tg.mi + 1) + ' 第' + (r.tg.ci + 1) + '列，' + (r.moved ? '版面变了' : '版面没变') + '）' : ''));
        if (!r || r.err) bad.push(nm(s) + ' 编辑器：' + ((r && r.err) || '取不到'));
        else { if (r.e0) bad.push(nm(s) + ' 编辑器载入（冷）SYS_GEO≠离屏：' + r.e0); if (r.e1) bad.push(nm(s) + ' A→B 原地改后（热）SYS_GEO≠新拷贝冷排：' + r.e1); if (r.e2) bad.push(nm(s) + ' 改回 B→A 后 SYS_GEO≠A 的冷排：' + r.e2); } }
      ctx.note('V7 编辑器原地改音：' + eds.join('、'));
      G(!bad.length, 'V7 热排＝冷排：① ' + HC.length + ' 份样本同一对象连排两次的离屏 innerHTML＝新拷贝冷排 ② 编辑器（固定 870）原地改一个音 A→B 不撤销、再改回，#score 的 SYS_GEO＝同一数据新拷贝冷排',
        (bad.length ? bad.slice(0, 8).join('；') : '全等') + '｜编辑器：' + eds.join('、'));
    }
    if (want('V8a') && HC) {
      const ps = [].concat(...HC.filter(x => x.r && !x.r.err).map(x => [x.r.pA, x.r.pB])), dist = {};
      ps.forEach(v => { dist[v] = (dist[v] || 0) + 1; });
      const le2 = ps.filter(v => v <= 2).length, over = HC.filter(x => x.r && (x.r.pA > 3 || x.r.pB > 3)).map(x => nm(x.s));
      ctx.note('V8a 冷排遍数分布 ' + J(dist) + '，≤2 遍 ' + le2 + '/' + ps.length + '＝' + (100 * le2 / Math.max(1, ps.length)).toFixed(1) + '%（目标 ≥90%）；3 遍的：' + (HC.filter(x => x.r && (x.r.pA === 3 || x.r.pB === 3)).map(x => nm(x.s)).join('、') || '无'));
      G(ps.length > 0 && !over.length, 'V8a 收敛遍数：冷排 renderCore 遍数 ≤3（' + HC.length + ' 份样本 × 2 次冷排）', '>3 遍 ' + over.length + (over.length ? '：' + over.join('、') : '') + '；分布 ' + J(dist));
    }
    if (want('V8b') && HC) {
      const has = await EV(pg, () => typeof SKY_NC === 'number');
      if (has !== true) G(false, 'V8b 不收敛计数 SKY_NC＝0、人为不收敛（__v709NC）：遍数＝3、SKY_NC>0 且热排＝冷排', '页面没有 SKY_NC（新功能，天际线合入前不存在；不算修前红，规格 §7.3）');
      else {
        const nc = HC.filter(x => x.r && ((x.r.ncA || 0) > 0 || (x.r.ncB || 0) > 0 || (x.r.ncH || 0) > 0)).map(x => nm(x.s));
        /* 方括号组样本（审核② geo-M3：起草稿写法一的方括号钩会在这些谱上不收敛）：必须在样本里（夏威夷骊歌、合成 SATB 方括号例；送别三部合唱是纯简谱，jpBracket / jpSky 之后才走天际线） */
        const brk = HC.filter(x => (x.s.song.voxGroups || []).some(g => g && g.type === 'bracket'));
        const brkMiss = ['夏威夷骊歌', '合成 SATB'].filter(k => !brk.some(x => String(x.s.name).includes(k)));
        const ave = SEED.find(x => x.id === 'lib-os-lc6389103');
        await EV(pg, () => { window.__v709NC = true; AV_HINT = null; });
        let r = null; try { r = await EV(pg, s0 => __v9.hotCold(s0), ave.song); } finally { await EV(pg, () => { delete window.__v709NC; AV_HINT = null; }); }
        /* 人为不收敛：冷排 3 遍、SKY_NC 增；同对象连排第二次（删了不收敛系统的提示，从底起）同样 3 遍、innerHTML＝新拷贝冷排；两次冷排相同 */
        const okNC = r && !r.err && r.pA === 3 && r.ncA > 0 && r.pH === 3 && r.hot && r.cold;
        ctx.note('V8b 方括号组样本 ' + brk.length + ' 份（冷排遍数 / SKY_NC 增量）：' + brk.map(x => nm(x.s) + ' ' + (x.r ? x.r.pA + '/' + x.r.ncA : '—')).join('、') +
          '｜__v709NC 圣母颂 ' + J(r && { 冷排遍: r.pA, 冷排NC: r.ncA, 热排遍: r.pH, 热排NC: r.ncH, 热等冷: r.hot, 冷等冷: r.cold }));
        G(!nc.length && okNC && !brkMiss.length, 'V8b 不收敛：' + HC.length + ' 份样本（含方括号组：夏威夷骊歌、送别三部合唱、合成 SATB 方括号例）冷 / 热排 SKY_NC 增量 0；__v709NC 排圣母颂冷排遍数＝3、SKY_NC>0，同对象连排第二次同为 3 遍且＝新拷贝冷排',
          'SKY_NC>0：' + (nc.join('、') || '无') + (brkMiss.length ? '｜缺方括号组样本：' + brkMiss.join('、') : '') + '｜人为不收敛 ' + J(r && { p: r.pA, nc: r.ncA, pH: r.pH, ncH: r.ncH, hot: r.hot, cold: r.cold }));
      }
    }

    /* ================= V9 普查（870）：A / B 组与进门的 J3 新增 0（第 0 步全样本皆 0）、C17 ≤C17_MAX（tv_v697col 同样本：SEED29＋STR11＋预设）、J6 / J7 / T4 ≤J_CAP；729 档只报告 ================= */
    if (want('V9')) {
      const gated = g => { const D0 = GC.GROUPS.find(x => x.id === g.id); return g.id !== 'C17' && !g.info && g.grp !== 'later' && (g.grp !== 'J' || !!(D0 && D0.gate)); };
      const R1 = await GC.census(pg, SEED.concat(STR), { pageW: 870 });
      const R2 = await GC.census(pg, LAY.concat(P6), { pageW: 870, presets: false });
      const RJ = await GC.census(pg, SEED.concat(STR, LAY, P6), { pageW: 870, jp: true });
      const G1 = GC.groupCounts(R1), G2 = GC.groupCounts(R2), GJ = GC.groupCounts(RJ);
      const bad = [];
      Object.values(G1).forEach(g => { if (gated(g) && g.n) bad.push(g.id + ' ' + g.n + '（' + (g.ex || []).slice(0, 2).join(' ／ ') + '）'); });
      Object.values(G2).forEach(g => { if (gated(g) && g.n) bad.push('LAY/P6c ' + g.id + ' ' + g.n); });
      if (GJ.J3 && GJ.J3.n) bad.push('J3 ' + GJ.J3.n);
      if (G1.C17.n > C17_MAX) bad.push('C17 ' + G1.C17.n + ' > ' + C17_MAX);
      ['J6', 'J7', 'T4'].forEach(k => { if (GJ[k].n > J_CAP[k]) bad.push(k + ' ' + GJ[k].n + ' > ' + J_CAP[k]); });
      if (process.env.V709_NO729 !== '1') { const R7 = await GC.census(pg, SEED.concat(STR), { pageW: 729 }), G7 = GC.groupCounts(R7);
        ctx.note('V9 729 档（只报告）：C17 ' + G7.C17.n + '；进门类非 0：' + (Object.values(G7).filter(g => gated(g) && g.n).map(g => g.id + ' ' + g.n).join('、') || '无')); }
      ctx.note('V9 实测：C17 ' + G1.C17.n + '／' + C17_MAX + '；J6 ' + GJ.J6.n + '／' + J_CAP.J6 + ' · J7 ' + GJ.J7.n + '／' + J_CAP.J7 + ' · T4 ' + GJ.T4.n + '／' + J_CAP.T4);
      G(!bad.length, 'V9 普查（870）：A / B 组与 J3 全样本 0 处、C17 ≤' + C17_MAX + '（SEED29＋STR11＋预设）、J6 / J7 / T4 ≤J_CAP（vert 样本）',
        'C17 ' + G1.C17.n + '；J6 ' + GJ.J6.n + ' · J7 ' + GJ.J7.n + ' · T4 ' + GJ.T4.n + (bad.length ? '｜' + bad.slice(0, 8).join('；') : ''));
    }

    /* ================= V10＝A17 宿主休止（登记 C1）：宿主休止在系统框内；与上下行墨迹 ≥0.5 sp =================
       三份：FX.rests 第 4 小节（m3，p＝12，规格 A17 原样本：同小节层的高音比休止高，休止墨迹漏记也量不出）；
       RESTX(true) / RESTX(false)（裁定 2026-12-11 ②）：宿主休止被层的高音推到谱表上方、本身就是该处最高的墨迹——上方另有谱表 / 宿主是首行，
       休止墨迹不进天际线时系统框或行距照不到它（第 0 步页 V709_GATE=all 红、变异 M5「休止字形不进墨迹」红） */
    if (want('V10')) {
      const RS = require(path.join(ctx.TESTS, 'fixtures', 'v706', 'eng_fx.js')).FX.rests;
      const CASES = [{ nm: 'FX.rests m3', song: RS, h: 0, l: 1, mis: [3] }, { nm: RESTX(true).title, song: RESTX(true), h: 1, l: 2, mis: [0, 1, 3] },
        { nm: RESTX(false).title, song: RESTX(false), h: 0, l: 1, mis: [0, 1, 3, 4, 5, 7, 8, 9, 11] }];
      const bad = [], seen = [];
      for (const C of CASES) {
        const m = await EV(pg, s0 => __v9.R(s0, { geom: true, keep: true }), C.song);
        const it = await EV(pg, () => __v9.compact(__v9.census().items)); await EV(pg, () => __v9.drop());
        const L = Array.isArray(it) ? it : [], rest = L.filter(x => x[0] === 'rest' && x[1] === C.h && C.mis.includes(x[2])), sOf = y => m.sysMea.findIndex(q => y[2] >= q[0] && y[2] <= q[1]);
        if (!rest.length) { bad.push(C.nm + '：没找到宿主休止'); continue; }
        let top = Infinity, nf = 0, ng = 0;
        rest.forEach(x => { const si = sOf(x), g = m.sysGeo[si], b = x.slice(7, 11), at = C.nm + ' m' + x[2] + '#' + x[3];
          if (!g) { bad.push(at + '：系统号取不到'); return; }
          top = Math.min(top, b[1] - g.y0);
          if (b[1] < g.y0 - TOL * SP || b[3] > g.y1 + TOL * SP) { nf++; bad.push(at + ' 休止框 [' + f2(b[1]) + ', ' + f2(b[3]) + '] 越出系统' + si + ' 框 [' + f2(g.y0) + ', ' + f2(g.y1) + ']（上 ' + f2(g.y0 - b[1]) + 'px）'); }
          /* 与上下行墨迹：本系统别的物理谱表行（不是宿主 / 层）、同页相邻系统的各行；横向重叠（两框各外扩 0.25 sp）时纵向净空 ≥0.5 sp */
          L.filter(y => { if (y[4]) return false; const s2 = sOf(y); if (s2 < 0 || m.sysPg[s2] !== m.sysPg[si]) return false; return s2 === si ? (y[1] !== C.h && y[1] !== C.l) : Math.abs(s2 - si) === 1; }).forEach(y => { const c = y.slice(7, 11); if (c[0] - P.hx * SP > b[2] + P.hx * SP || b[0] - P.hx * SP > c[2] + P.hx * SP) return;
            const gap = c[1] >= b[3] ? c[1] - b[3] : b[1] >= c[3] ? b[1] - c[3] : -1; if (gap < P.clr * SP - TOL * SP) { ng++; bad.push(at + ' 与 ' + y[0] + '@v' + y[1] + 'm' + y[2] + ' 净空 ' + f2(gap) + 'px'); } }); });
        seen.push(C.nm + '：休止 ' + rest.length + ' 个、系统 ' + m.systems + '，休止顶到系统框顶最近 ' + f2(top) + 'px；越框 ' + nf + '、净空不足 ' + ng);
      }
      ctx.note('V10 实测：' + seen.join('；'));
      G(!bad.length, 'V10 宿主休止（登记 C1）：FX.rests m3 与宿主休止夹具 RESTX（上方有谱表 / 首行）的宿主休止在系统框内、与上下行墨迹 ≥0.5 sp', bad.slice(0, 8).join('；') || '框内');
    }

    /* ================= V11 歌词段距：density {0.76, 1, 1.28} × 歌词行距 {0.6, 1, 1.6}：各段基线差＝lyrStep；末段墨迹在系统框内；普查 C16 / C06 0 处 ================= */
    if (want('V11')) {
      const C = GC.GROUPS.filter(g => g.id === 'C06' || g.id === 'C16'), bad = [], seen = [];
      const ave = SEED.find(x => x.id === 'lib-os-lc6389103');
      for (const base of [{ nm: '三段词', mk: o => LYR3(o) }, { nm: '三段词＋低音', mk: o => LYR3(Object.assign({ bass: true }, o)) }, ave ? { nm: '圣母颂', mk: o => { const s = JSON.parse(JSON.stringify(ave.song)); s.layout = Object.assign({}, s.layout || {}, { density: o.density, rowGap: Object.assign({ tab: 1, vox: 1 }, (s.layout || {}).rowGap || {}, { lyric: o.lyric }) }); return s; } } : null].filter(Boolean)) {
        for (const density of [0.76, 1, 1.28]) for (const lyric of [0.6, 1, 1.6]) {
          const s = base.mk({ density, lyric }), step = lyrStepT(vlOf(s)), nL = s.lyricLines || 0;
          const m = await EV(pg, s0 => __v9.R(s0, { geom: true, keep: true }), s);
          const cz = await EV(pg, () => { const c = __v9.census(); return { it: __v9.compact(c.items.filter(x => x.cls === 'lyr')), cats: c.cats }; }); await EV(pg, () => __v9.drop());
          if (!m || !cz || cz.err) { bad.push(base.nm + ' 排版失败'); continue; }
          const tag = base.nm + ' d' + density + '/l' + lyric;
          /* 段基线差：同一列各段文字按数据里有字的段号对齐（与普查 hyMiss 同法） */
          const byK = new Map(); cz.it.forEach(x => { const k = x[1] + ':' + x[2] + ':' + x[3]; if (!byK.has(k)) byK.set(k, []); byK.get(k).push(x); });
          let nd = 0, worst = 0;
          byK.forEach((L, k) => { const [vi, mi, ci] = k.split(':').map(Number), col = ((s.measures[mi].voxes || [])[vi] || [])[ci] || {}, lis = [];
            for (let li = 0; li < nL; li++) if (String(((col.lyrics || [])[li]) || '').trim()) lis.push(li);
            const ys = [...new Set(L.map(x => x[11]))].sort((a, b) => a - b); if (ys.length !== lis.length || ys.length < 2) return;
            for (let j = 1; j < ys.length; j++) { nd++; const per = (ys[j] - ys[j - 1]) / (lis[j] - lis[j - 1]); worst = Math.max(worst, Math.abs(per - step)); } });
          if (worst > TOL * SP) bad.push(tag + ' 段距与 lyrStep ' + f2(step) + ' 最大差 ' + f2(worst) + 'px');
          /* 末段墨迹在系统框内 */
          const lastY = new Map(); byK.forEach((L, k) => { const vi = +k.split(':')[0]; const y = Math.max(...L.map(x => x[11])); lastY.set(vi, Math.max(lastY.get(vi) || -Infinity, y)); });
          let over = 0; cz.it.forEach(x => { const si = m.sysMea.findIndex(q => x[2] >= q[0] && x[2] <= q[1]); if (si < 0) return; const o = x[10] - m.sysGeo[si].y1; if (o > TOL * SP) over = Math.max(over, o); });
          if (over > 0) bad.push(tag + ' 歌词墨迹越系统框 ' + f2(over) + 'px');
          const cc = cz.cats.filter(cat => { const [a, b] = cat.split('×'); const g = GC.GROUPS.find(G0 => G0.test(a, b)); return g && C.includes(g); });
          if (cc.length) bad.push(tag + ' 普查 C06 / C16 ' + cc.length + ' 处（' + [...new Set(cc)].slice(0, 3).join('、') + '）');
          seen.push(tag + ':' + nd);
        }
      }
      G(!bad.length, 'V11 歌词段距（三段词单行 / 三段词＋低音 / 圣母颂 × density {0.76, 1, 1.28} × 歌词行距 {0.6, 1, 1.6}）：各段基线差＝lyrStep、末段墨迹在系统框内、普查 C06 / C16 0 处',
        (bad.length ? bad.length + ' 处｜' + bad.slice(0, 8).join('；') : '全对') + '｜比对段距 ' + seen.length + ' 组');
    }

    /* ================= V12 键单关（独立键 lyrVl / verseR / parenH / voltaGap，另测 pgMm 置 0 时的 padT0 / padB0）：该键管的可观测量回到 HEAD 式 ================= */
    if (want('V12')) {
      const bad = [], okL = [];
      const off = async (k, fn) => { const prev = PI.v709 ? await K.set(pg, k, 0) : undefined; try { await fn(); } finally { if (PI.v709) await K.set(pg, k, prev); } };
      /* lyrVl＝0：各段基线差＝21px；留位＝21×vl（单行三段词：系统框底 − 首段基线 D，D(1.6) − D(1)＝2×21×0.6） */
      await off('lyrVl', async () => {
        const D1 = {};
        for (const lyric of [0.6, 1, 1.6]) { const s = LYR3({ lyric });
          const m = await EV(pg, s0 => __v9.R(s0, { geom: true, keep: true }), s), it = await EV(pg, () => __v9.compact(__v9.census().items.filter(x => x.cls === 'lyr'))); await EV(pg, () => __v9.drop());
          const byK = new Map(); it.forEach(x => { const k = x[2] + ':' + x[3]; if (!byK.has(k)) byK.set(k, []); byK.get(k).push(x[11]); });
          let worst = 0; byK.forEach(L => { const ys = [...new Set(L)].sort((a, b) => a - b); for (let j = 1; j < ys.length; j++) worst = Math.max(worst, Math.abs(ys[j] - ys[j - 1] - 21)); });
          if (worst > 0.01) bad.push('lyrVl＝0 行距 ' + lyric + ' 段距差 21 最大 ' + f2(worst) + 'px');
          D1[lyric] = m.sysGeo.map((g, si) => { const ys = it.filter(x => x[2] >= m.sysMea[si][0] && x[2] <= m.sysMea[si][1]).map(x => x[11]); return ys.length ? g.y1 - Math.min(...ys) : null; }); }
        const dd = (D1[1.6] || []).map((v, i) => v - D1[1][i]), want2 = 2 * 21 * 0.6;
        if (!dd.length || dd.some(v => !(Math.abs(v - want2) <= TOL * SP))) bad.push('lyrVl＝0 留位：D(1.6)−D(1) ' + J(dd.map(f2)) + ' ≠ ' + f2(want2)); else okL.push('lyrVl');
      });
      /* verseR＝0：段号 x 按 HEAD 式（各段首字左缘 −4，逐段算） */
      await off('verseR', async () => {
        await EV(pg, s0 => __v9.R(s0, { geom: true, keep: true }), LYR3({}));
        const v = await EV(pg, () => __v9.verseHead()); await EV(pg, () => __v9.drop());
        const w = (Array.isArray(v) ? v : []).filter(q => Math.abs(q.x - q.want) > 0.06 || q.anchor !== 'end');
        if (!Array.isArray(v) || v.length < 3 || w.length) bad.push('verseR＝0 段号 ' + J((v || []).slice(0, 3)) + (w.length ? ' 不符 ' + w.length : '')); else okL.push('verseR');
      });
      /* parenH＝0：括号与字母同一均匀缩放、括号纵向中心＝字母墨迹中心（HEAD dynParenRun） */
      await off('parenH', async () => {
        await EV(pg, s0 => __v9.R(s0, { geom: true, keep: true }), LYR3({ paren: true }));
        const v = await EV(pg, () => __v9.parenHead()); await EV(pg, () => __v9.drop());
        const w = (Array.isArray(v) ? v : []).filter(q => q.err || new Set(q.ks).size !== 1 || Math.abs(q.dc) > 0.15 || Math.abs(q.dcR) > 0.15);
        if (!Array.isArray(v) || !v.length || w.length) bad.push('parenH＝0 括号力度 ' + J((w.length ? w : v || []).slice(0, 2))); else okL.push('parenH');
      });
      /* voltaGap＝0：收钩 xE＝bx−2（预设 6 反复与段落示例） */
      await off('voltaGap', async () => {
        const p6 = PRE[6];
        await EV(pg, s0 => __v9.R(s0, { geom: true, keep: true }), p6.song);
        const v = await EV(pg, () => __v9.voltaHead()); await EV(pg, () => __v9.drop());
        const w = (Array.isArray(v) ? v : []).filter(q => q.bx == null || Math.abs(q.x - (q.bx - 2)) > 0.06);
        if (!Array.isArray(v) || !v.length || w.length) bad.push('voltaGap＝0 收钩 ' + J(v)); else okL.push('voltaGap');
      });
      /* pgMm＝0：无页码时 vstat.pgBox 内容底＝页顶＋PG_H−22，第 2 页起内容顶＝页顶＋44 */
      await off('pgMm', async () => {
        const s = SEED.find(x => x.id === 'lib-os-lc5654485') || SEED[0];   /* 铁匠（3 页、不印页码） */
        const m = await EV(pg, s0 => __v9.R(s0, {}), s.song);
        const step = m.geo.pgH + m.geo.gap, w = [];
        if (!m.pgBox || m.pages < 2 || m.pgno) w.push('样本不合用（页数 ' + m.pages + '、pgBox ' + !!m.pgBox + '）');
        else m.pgBox.forEach((b, p) => { if (Math.abs(b[1] - (p * step + m.geo.pgH - 22)) > 0.01) w.push('p' + (p + 1) + ' 内容底 ' + b[1]); if (p > 0 && b[0] != null && Math.abs(b[0] - (p * step + 44)) > 0.01) w.push('p' + (p + 1) + ' 内容顶 ' + b[0]); });
        if (w.length) bad.push('pgMm＝0 ' + nm(s) + '：' + w.slice(0, 4).join('、')); else okL.push('pgMm');
      });
      G(!bad.length, 'V12 键单关（lyrVl / verseR / parenH / voltaGap 各自置 0、pgMm 置 0）：该键管的可观测量回到 HEAD 式', bad.join('；') || ('全对：' + okL.join(' · ')));
    }
  }
};
