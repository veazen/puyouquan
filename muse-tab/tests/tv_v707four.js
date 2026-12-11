'use strict';
/* v70.7 版面组 B（基石方案 §3.5 ⑥）四处一致矩阵：新外壳、旧外壳、离屏、打印的断行与页数相同。
   样本：曲库 20 首（api/seed-library.json：公版谱 10 首＋示例 10 首，含六线谱 / 尤克里里 / 简谱 / 钢琴 / 合唱 / 对照谱）。
   每份谱在一个窗口里：编辑器载入 → render 后按 meaBands 取各行首末小节＋PV_GEO.n 页（编辑器）→ beforeprint（打印：PRINTING_NOW、render、#print-pages 每页一张）→ afterprint →
   renderOffscreen（pageW＝编辑器这次的 PAGE_W，固定版宽谱 fixed:true；离屏）。断行串（"0-1 2-3 …"）与页数逐项比较。
   F1 固定版宽（layout.fixed，新建 / v70.7 起新导入的谱）：两种外壳 × 1280×800 / 1440×900 / 1920×1080，四处断行、页数都相同，版宽恒 870，且各外壳各视口之间也相同（一份谱只有一种版面）。
   F2 随屏宽重排的老谱（没有 layout.fixed）：同一外壳同一视口内，编辑器＝打印＝离屏（pageW 取编辑器版宽）。
   F3 随屏宽重排的老谱在 1920×1080（两种外壳 #paper 都到 900 上限）：两种外壳的断行、页数相同，版宽都是 870。
   F4 打印切出的页数（#print-pages 里每页一张）＝编辑器页数（两种外壳、固定与否都算）。
   F5 每页系统 y0 序列四处相同（v70.9a 竖向撑满，规格 docs/spec-2026-12-v709.md §7.2 F5 豁免）：编辑器（书写态）、打印、离屏、观看页（同一窗口里置 viewerMode＋body.viewer
      再 render 一次）的「页号:页内 y0」逐系统相同（取 0.01px）。观看页只在版宽与断行都和打印相同时参比（随屏宽重排的老谱在观看页可能换版宽，那时只比其余三处，计数打印）。
      豁免：vjEd＝0 时编辑器书写态不撑——编辑器 render 后的 VJ_ED（分页断行组留的钩子 {ed 书写态, on 撑满条件}，只在非离屏渲染时写）为 ed＝1、on＝0，
      而打印或观看页那次 on＝1，就只比打印、离屏、观看页三处；键为 1 时四处全比（豁免计数应为 0）。页面没有 VJ_ED（第 0 步页及更早）＝不豁免、四处全比。
      翻门读 tests/v709/keys.js 的 gate('F5')（第 0 步 0a 已预置进 GATED）。
   ℹ️ 只报告：1440×900 旧外壳左栏停靠时 #paper 变窄，随屏宽重排的老谱版宽 729（新外壳 870）——两种外壳页数不同是「老谱随屏宽重排」的既有设计（D-09 存量自愿），
      新建 / 新导入的谱（固定版宽）不受影响（F1）。
   env：MUSETAB_URL 被测页（缺省 ../index.html）· ONLY=F1,F2,F3,F4,F5（缺省全跑）· N＝只取前 N 首（调试用）· V709_GATE=all。单跑约 3–4 分钟。 */
const { chromium } = require('playwright');
const path = require('path');
const GC = require('./geom_census');
const K9 = require('./v709/keys.js');   /* v70.9a F5 翻门（gate('F5')，§7.2） */
const URL0 = process.env.MUSETAB_URL ? (/^file:/.test(process.env.MUSETAB_URL) ? process.env.MUSETAB_URL : 'file://' + path.resolve(process.env.MUSETAB_URL)) : 'file://' + path.resolve(__dirname, '../index.html');
const withQ = (u, q) => u + (u.includes('?') ? '&' : '?') + q;
let pass = 0, total = 0; const fails = [];
const T = (ok, name, d) => { total++; if (ok) pass++; else fails.push(name.split(' ')[0]); console.log((ok ? '✅' : '❌') + ' ' + name + (d ? '：' + d : '')); };
const J = x => JSON.stringify(x);

const HELP = () => {
  window.SF_PLAYWAIT = false;
  try { localStorage.setItem('musetab-humanize', 'off'); } catch (_) {}
  /* 一份谱的四处：编辑器（当前外壳）· 打印（beforeprint 里那一次 render）· 离屏（pageW＝编辑器版宽） */
  window.__four = (s0, fixed) => {
    window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
    const s = JSON.parse(JSON.stringify(s0)); s.layout = Object.assign({}, s.layout || {}); if (fixed) s.layout.fixed = true; else delete s.layout.fixed;
    undoStack.length = 0; redoStack.length = 0; loadSong(s);
    sel = { mi: 0, row: (song.voxVoices || []).length ? 'vox' : 'tab', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; measureSel = null; blurSel = true; render();
    const brk = () => { const ys = {}; Object.keys(meaBands).forEach(mi => { const y = Math.round(meaBands[mi].y); (ys[y] = ys[y] || []).push(+mi); });
      return Object.keys(ys).map(Number).sort((a, b) => a - b).map(y => { const L = ys[y].sort((a, b) => a - b); return L[0] + '-' + L[L.length - 1]; }).join(' '); };
    /* v70.9a F5：每个系统「页号:页内 y0」（SYS_GEO 谱面坐标，页距＝pgH＋gap）；vj＝本次 render 后的 VJ_ED「ed on」（页面没有这个钩子＝''） */
    const ys = (G, geo) => { const st = geo.pgH + geo.gap; return (G || []).map(g => { const p = Math.floor((g.y0 + 0.5) / st); return p + ':' + (g.y0 - p * st).toFixed(2); }).join(' '); };
    const vj = () => (typeof VJ_ED === 'object' && VJ_ED) ? '' + VJ_ED.ed + VJ_ED.on : '';
    const ed = { pw: PAGE_W, n: PV_GEO.n, b: brk(), y: ys(SYS_GEO, PV_GEO), vj: vj() };
    let vw = null;   /* 观看页：同一窗口置 viewerMode＋body.viewer 再 render（不撑满豁免的那一处），之后复原重画 */
    try { viewerMode = true; document.body.classList.add('viewer'); render(); vw = { pw: PAGE_W, n: PV_GEO.n, b: brk(), y: ys(SYS_GEO, PV_GEO), vj: vj() }; }
    finally { viewerMode = false; document.body.classList.remove('viewer'); render(); }
    let pr = null;
    try { window.dispatchEvent(new Event('beforeprint')); pr = { pw: PAGE_W, n: PV_GEO.n, b: brk(), pp: document.querySelectorAll('#print-pages .pp').length, y: ys(SYS_GEO, PV_GEO), vj: vj() }; }
    finally { window.dispatchEvent(new Event('afterprint')); }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
    let of = null;
    try { const r = renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, pageW: ed.pw, fixed: !!fixed, crop: false });
      of = { pw: r.pageW, n: r.pages, b: (r.sysMea || []).map(m => m[0] + '-' + m[1]).join(' '), y: ys(r.sysGeo, r.geo || PV_GEO) }; } finally { svg.remove(); }
    return { ed, pr, of, vw };
  };
};
const ONLY = (process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const want = k => !ONLY.length || ONLY.includes(k);

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const allErrs = [];
  const LIB = GC.allSamples().filter(s => s.kind === 'lib').slice(0, +(process.env.N || 99));
  const nm = s => s.name.replace(/（.*/, '') + (/（/.test(s.name) && !/^lib-os-/.test(s.id) ? s.name.replace(/^[^（]*/, '') : '');
  /* R[shell][vp][fixed?'F':'R'][i] = {ed, pr, of} */
  const R = {};
  const VPS = { F: ['1280x800', '1440x900', '1920x1080'], R: ['1440x900', '1920x1080'] };
  try {
    for (const shell of ['flow', 'classic']) {
      R[shell] = {};
      for (const vp of ['1280x800', '1440x900', '1920x1080']) {
        const modes = ['R', 'F'].filter(m => VPS[m].includes(vp));   /* 先排老谱：旧外壳 1366 / 1440 载入固定版宽谱会自动收起左栏一次（D7），之后的老谱就不再是默认停靠状态 */
        const [w, h] = vp.split('x').map(Number);
        const ctx = await b.newContext({ viewport: { width: w, height: h } });
        const pg = await ctx.newPage(); await pg.addInitScript(HELP);
        pg.on('pageerror', e => allErrs.push(shell + ' ' + vp + '：' + e.message)); pg.on('dialog', d => d.dismiss().catch(() => {}));
        await pg.goto(shell === 'classic' ? withQ(URL0, 'shell=classic') : URL0); await pg.waitForTimeout(1500);
        R[shell][vp] = {};
        for (const m of modes) {
          R[shell][vp][m] = [];
          for (const s of LIB) R[shell][vp][m].push(await pg.evaluate(([s, fx]) => { try { return __four(s, fx); } catch (e) { return { err: String(e && e.message || e) }; } }, [s.song, m === 'F']).catch(e => ({ err: String(e.message || e).slice(0, 200) })));
        }
        await ctx.close();
      }
    }
    const same3 = r => !!(r && r.ed && r.pr && r.of && r.ed.b === r.pr.b && r.ed.b === r.of.b && r.ed.n === r.pr.n && r.ed.n === r.of.n && r.ed.pw === r.pr.pw && r.ed.pw === r.of.pw);
    const why = (s, r) => nm(s) + (r && r.err ? ' 出错 ' + r.err : r && r.ed ? ' 编辑器 ' + r.ed.pw + '/' + r.ed.n + '页 · 打印 ' + (r.pr && r.pr.pw + '/' + r.pr.n) + '页 · 离屏 ' + (r.of && r.of.pw + '/' + r.of.n) + '页'
      + (r.pr && r.ed.b !== r.pr.b ? '（打印断行不同）' : '') + (r.of && r.ed.b !== r.of.b ? '（离屏断行不同）' : '') : ' 无结果');

    if (want('F1')) {
      const bad = [], ref = {};
      for (const shell of ['flow', 'classic']) for (const vp of VPS.F) R[shell][vp].F.forEach((r, i) => {
        const s = LIB[i];
        if (!same3(r) || r.ed.pw !== 870) { bad.push(shell + ' ' + vp + ' ' + why(s, r)); return; }
        const k = r.ed.n + '|' + r.ed.b; if (ref[i] == null) ref[i] = k; else if (ref[i] !== k) bad.push(nm(s) + ' 在 ' + shell + ' ' + vp + ' 与其他外壳 / 视口不同（' + r.ed.n + ' 页）');
      });
      T(!bad.length, 'F1 固定版宽：两种外壳 × 1280 / 1440 / 1920，曲库 ' + LIB.length + ' 首的编辑器、打印、离屏断行与页数相同、版宽 870，且外壳 / 视口之间也相同', bad.slice(0, 6).join('；') || LIB.map((s, i) => nm(s) + ' ' + R.flow['1440x900'].F[i].ed.n).join('、'));
    }
    if (want('F2')) {
      const bad = [];
      for (const shell of ['flow', 'classic']) for (const vp of VPS.R) R[shell][vp].R.forEach((r, i) => { if (!same3(r)) bad.push(shell + ' ' + vp + ' ' + why(LIB[i], r)); });
      T(!bad.length, 'F2 随屏宽重排的老谱：同一外壳同一视口内，编辑器＝打印＝离屏（pageW 取编辑器版宽）的断行、页数', bad.slice(0, 6).join('；') || '2 外壳 × 2 视口 × ' + LIB.length + ' 首');
    }
    if (want('F3')) {
      const bad = [];
      R.flow['1920x1080'].R.forEach((a, i) => { const c = R.classic['1920x1080'].R[i];
        if (!(a && c && a.ed && c.ed && a.ed.pw === 870 && c.ed.pw === 870 && a.ed.b === c.ed.b && a.ed.n === c.ed.n)) bad.push(nm(LIB[i]) + ' 新外壳 ' + (a.ed && a.ed.pw + '/' + a.ed.n) + ' · 旧外壳 ' + (c.ed && c.ed.pw + '/' + c.ed.n)); });
      T(!bad.length, 'F3 随屏宽重排的老谱 @1920×1080：两种外壳版宽都是 870、断行与页数相同', bad.slice(0, 6).join('；'));
      const d14 = R.flow['1440x900'].R.map((a, i) => { const c = R.classic['1440x900'].R[i]; return a.ed && c.ed && (a.ed.pw !== c.ed.pw || a.ed.n !== c.ed.n) ? nm(LIB[i]) + ' ' + a.ed.n + '→' + c.ed.n : null; }).filter(Boolean);
      const p14 = [R.flow['1440x900'].R[0], R.classic['1440x900'].R[0]].map(r => r && r.ed && r.ed.pw);
      console.log('ℹ️ 只报告：1440×900 随屏宽重排的老谱 新外壳版宽 ' + p14[0] + ' · 旧外壳（默认左栏停靠）' + p14[1] + '；页数不同 ' + d14.length + ' 首' + (d14.length ? '（新→旧：' + d14.join('、') + '）' : '') + '——D-09 存量自愿，固定版宽谱见 F1');
    }
    if (want('F4')) {
      const bad = [];
      for (const shell of ['flow', 'classic']) for (const vp of Object.keys(R[shell])) for (const m of Object.keys(R[shell][vp])) R[shell][vp][m].forEach((r, i) => {
        if (!(r && r.pr && r.ed && r.pr.pp === r.ed.n)) bad.push(shell + ' ' + vp + ' ' + m + ' ' + nm(LIB[i]) + ' 打印 ' + (r && r.pr && r.pr.pp) + ' 张 · 编辑器 ' + (r && r.ed && r.ed.n) + ' 页'); });
      T(!bad.length, 'F4 打印切出的页数（#print-pages 每页一张）＝编辑器页数（两种外壳、各视口、固定与否）', bad.slice(0, 6).join('；'));
    }
    if (want('F5')) {
      /* v70.9a（§7.2）：每页系统 y0 序列四处相同；vjEd＝0 时编辑器书写态豁免（VJ_ED：编辑器 ed1·on0，打印或观看页 on1） */
      const bad = [], n = { all: 0, ex: 0, vw: 0, vwSkip: 0, nest: 0 };
      for (const shell of ['flow', 'classic']) for (const vp of Object.keys(R[shell])) for (const m of Object.keys(R[shell][vp])) R[shell][vp][m].forEach((r, i) => {
        const at = shell + ' ' + vp + ' ' + m + ' ' + nm(LIB[i]);
        if (!(r && r.ed && r.pr && r.of && r.ed.y != null && r.pr.y != null && r.of.y != null)) { bad.push(at + ' 无结果' + (r && r.err ? '（' + r.err + '）' : '')); return; }
        n.all++;
        const pl = [['打印', r.pr], ['离屏', r.of]];
        if (r.vw && r.vw.pw === r.pr.pw && r.vw.b === r.pr.b && r.vw.n === r.pr.n) { pl.push(['观看页', r.vw]); n.vw++; } else n.vwSkip++;
        const onElse = [r.pr, r.vw].some(x => x && x.vj && x.vj[1] === '1');
        if (r.ed.vj === '10' && onElse) n.ex++; else pl.unshift(['编辑器', r.ed]);
        if (r.ed.vj && r.ed.vj[1] === '1') n.nest++;
        const ref = pl[0][1].y, diff = pl.filter(x => x[1].y !== ref).map(x => x[0]);
        if (diff.length) { const a = ref.split(' '), d0 = pl.find(x => x[1].y !== ref)[1].y.split(' '), j = a.findIndex((v, k) => v !== d0[k]);
          bad.push(at + ' ' + pl[0][0] + '≠' + diff.join('/') + '（第 ' + (j + 1) + ' 个系统 ' + a[j] + ' 对 ' + d0[j] + '）'); }
      });
      const info = '比 ' + n.all + ' 份（外壳 × 视口 × 固定与否 × 曲库）；观看页参比 ' + n.vw + '、版宽或断行不同未参比 ' + n.vwSkip + '；编辑器书写态豁免 ' + n.ex + '（vjEd＝0 才应非 0）；编辑器撑满条件成立 ' + n.nest;
      const ok = !bad.length;
      if (K9.gate('F5')) T(ok, 'F5 每页系统 y0 序列四处相同（编辑器书写态 / 打印 / 离屏 / 观看页；vjEd＝0 时编辑器书写态豁免，§7.2）', ok ? info : bad.slice(0, 6).join('；') + ' ‖ ' + info);
      else { console.log('ℹ️ F5 未翻门（只报告，不判；V709_GATE=all 时判红绿）：' + (ok ? '达标' : '未达标') + ' · ' + (ok ? info : bad.slice(0, 6).join('；') + ' ‖ ' + info)); T(true, 'F5 〔未翻门〕'); }
    }
  } catch (e) { T(false, 'ZZ 运行异常', String(e && e.stack || e).slice(0, 600)); }
  T(!allErrs.length, 'ZZ 无页面错误', J(allErrs.slice(0, 5)));
  console.log(`\nPASS ${pass}/${total}` + (fails.length ? '  红：' + fails.join(' ') : ''));
  await b.close();
  process.exit(pass === total ? 0 : 1);
})();
