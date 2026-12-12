'use strict';
/* tv_v709eng · 断行段（a 分页断行组：pgMm / vjust / vjEd / 删 PG_SQZ / orphan / jpPhrase / 登记 C10–C12；规格 docs/spec-2026-12-v709.md §2.8–§2.11、§1.1、§7.2）。
   B0 vstat 自检（第 0 步交接第 3 条，工具不变量）：离屏 sys.vstat 的 aw / nat / rig（layoutSystems 两端对齐之前记、与断行 DP 的 aw / w / rg 同式）与按小节重算（measureLayout）相等——
      改 DP / 两遍断行时那一行不许挪到两端对齐之后
   B1＝A9 末行孤小节 0（SEED29＋EX21，870；经 geom_census layoutStats 读 vstat：末系统只有 1 小节或自然宽和 < 本行可用宽÷3，单系统谱、行首强制断点 / 钉行除外）
   B2＝A8 单小节系统逐首 ≤max(1, ⌊0.1×系统数⌋)（豁免＝刚杆和 >0.5×本行可用宽，钉行不计；SEED29，870；整库合计打印）——不变量
   B3＝A19 9 首乐句断行（夹具 jp_phrase_breaks＝PH9，870）：行首全在 4 小节边界（弱起扣 1、段落起点重新计数）、每行小节数是 4 的倍数、末行孤小节 0
   B4 开门谱（V5c 门开，读 PHR_GATE：离屏 prep 拿到的本次 song 对象 × 引擎版宽；裁定 ⑦ 起 PHR_GATE 记「本版宽实际按乐句断」＝门开且整谱采用）的多小节行自然宽 ≤1.25 行宽（vstat.nat / aw）
   B5 用户钉死的断行不被改：SEED29＋没有 seedId 的示例（有 seedId 的与种子同一份数据）按 orphan＝jpPhrase＝0 的行，① 每行末写「此处换行」② 每行首写「此处换页」③ 每行锁定（两端换行、行内「并入上一行」），
      orphan＝jpPhrase＝1 时三种钉法的断行与置 0 时逐首相同
   B5b 锁行安全（主会话裁定 ⑥，2026-12-11）合成样本：开门谱锁一行 ≈1.40 行宽（>1.25 上限）、门关的谱第二遍前一行锁 f≈0.70（>0.5）——两键置 1 时行与置 0 时相同，开门谱仍按乐句断（锁行不算进裁定 ⑦ 的整谱采用判据）
   B6＝A10 末页孤小节（末页只有 1 个系统且它只有 1 小节，行首非此处换页）：870 为 0；844 / 896 只报告（SEED29）
   B7 改断行的键（keys.js BRK：orphan、jpPhrase、dynColW、jpGb、chW、diagW、jpAccL；页里还没有的键 v709Set 临时加上、比完删掉）全部置 0、tier＝0 时，
      layoutSystems() 的行（离屏 sysMea，首末小节串）与 v70.8.1 页（e828b57，snap_src.js srcPage 取）逐首相同——全样本（SEED29＋PRE16＋STR11＋LAY6）× 844 / 870 / 896——不变量
   B8 相邻两房：收钩（data-vhook）与下一房起钩的笔画净距（中心距 − 线宽 1）≥3.75px（0.5 sp；voltaGap）——预设 6、致爱丽丝、parts 记号夹具（tv_parts __marksFx 同构）；从 line 几何直接算，不用普查框
   B9 同谱表各段段号右缘差 ≤0.5px、点选热区随之移（verseR；两只老虎（双声部）、铁匠、夏威夷骊歌）：段号 text（右对齐，x＝右缘）按「y 相邻 ≤63 且 x 差 <30」成组，
      组内 x 极差 ≤0.5；每个段号的点选框（同 data-lyrsel、y＝基线−13）中心在段号左侧 2–12px，组内框 x 极差 ≤0.5
   B10（v70.9.1，A9 扩到用户能选的版宽）末行孤小节 0：SEED29＋EX21 × 新外壳「内容大小」按钮档版宽 round(870÷s)（s＝0.7…1.5 步 0.1，固定版宽谱口径：1243 / 1088 / 967 / 870 / 791 / 725 / 669 / 621 / 580）
      ＋ v70.9c 分档版宽 900 / 969 / 1008 / 1050 / 1145；A9 同口径（末系统只有 1 小节或自然宽和 < 本行可用宽÷3，单系统谱、行首强制断点 / 钉行除外）。豁免按规则判、不按名单：
      (a) 全曲 ≤2 个系统的短谱（GEO-F2，PROJECT.md §9.0 已登记、留 v71.x：硬 T 只在 ≥3 个系统时试）；
      (b) 现有硬约束内躲不开：末行只有 1 小节，且末两小节排进同一行违反第二遍硬约束——刚杆放不下（同 DP：rg > aw 且 (rg > aw×LB_SQZ 或 rigid2 和 > aw)）、
          压缩比 f＝(w−aw)/(w−rg) >0.5，或乐句断行开门（PHR_GATE 真、非纯和弦谱）时自然宽 >1.25×行宽；谱里有 pull 时只认刚杆一条（含 pull 连接的行不受后两条约束，裁定 ⑥）。
          w / rg / rigid2 用引擎自己的量：同一次离屏排版里 measureLayout 的末两小节 w / rigid / rigid2（＝DP 的 W / R / R2），aw＝末行 vstat.aw；
          末两小节进不了同一行时，末行再往前并只会更挤（刚杆和、自然宽只增；f 是新旧两段的中项，新并入小节的 W÷(W−R) ≥1，只升不降），末小节只能独占一行。
          自检：倒数第二行也只有 1 小节、末行行首不换调时，这两小节的量须等于两行 vstat 之和（±0.01px），取错小节先红在这里；
      (c)（审核修第 1 轮 GEO-2 从 (b) 拆出）同 (b)，但末页只剩这一行（整谱排的每行页）——放宽末行 f 上限能省一页，登记 §9.0 留 v71.x；
      (d)（审核修第 1 轮 F1 / GEO-1）硬 T 页数护栏退回：同一页强制硬 T（HT_FORCE＝1）整谱再排，断行不同且多一页；页里没有 HT_FORCE 时查不成、不豁免。
      审核修第 1 轮起整谱排（ms＝0；此前只画首行，断行相同、页数 / 每行页是估的）；另计倒数第二行单小节（B2 不豁免）拉伸比 aw/nat >2 的项（ACC-F1，上限 B10_CAP.s 只降不升）。
      豁免逐条打 ℹ️（曲目、版宽、原因）；计数上限门 B10_CAP 只降不升（低于上限时打 ℹ️ 提示调低），(d) 不设上限（逐项实排验证）。
   B11（v70.9.1 编辑器真入口）：新外壳（1440×900）打开圣母颂（曲库种子 lib-os-lc6389103，layout.fixed），点「排版」、右栏「版式」页（竖条浮出或停靠）的「内容缩小」一次
      （每个入口先断言可见、点得中再点，v68.9 教训）→ 内容大小 90%、引擎版宽 967；layoutSystems() 与打印分页（PRINT_PAGING）的行相同，末行不是孤小节（A9 口径）
   B12（v70.9.1 审核修第 1 轮 F1 / GEO-1）硬 T 不多占页：SEED29＋EX21 × 版宽 547–573 每 1px（送别（歌谱）旧外壳 1280×800 的 569 在内），本页与线上 v70.9 页（3d70b49，srcPage）
      先只画首行排、断行不同或本页末行孤小节的再整谱排——① 页数不多于线上 v70.9；② 本页末行孤小节按 B10 规则豁免 (a)–(d)，其余不豁免
   不变量 B2 / B7 已预置在 keys.js 的 GATED（B0 是新加的工具自检，建议集成人随本组合入一并加进 GATED）；断言一律用 gateT(ctx)（没翻门打 ℹ️ 实测值、记绿；V709_GATE=all 判红绿）。编号只在本套件内唯一（与 §1.2 的 B-1–B-11 不同）。
   修前红（§7.3）：MUSETAB_URL＝第 0 步页（git show v709-0r:muse-tab/index.html 的副本）、V709_GATE=all——a 必红 B1 B3 B6 B8 B9，守门 B2 B7 须绿。
   v70.9.1 修前红：MUSETAB_URL＝bc319da 页（线上 v70.9，git show bc319da:muse-tab/index.html 的副本）——B10、B11 红；A2 两处改动各回退其一的变异页上两条也红（PROJECT.md 记数）。
   审核修第 1 轮修前红：bc319da 页 B12 ② 红（送别 547–573 末行孤小节，查不成护栏）；v7091-impl 页 B12 ① 红（送别 567–573 由 1 页变 2 页）（PROJECT.md 记数）。 */
const fs = require('fs'), path = require('path');
const K9 = require('./keys.js');
const GC = require('../geom_census.js');
const SS = require('../snap_src.js');
const V7081 = { commit: 'e828b574c9bbd4cc70ae252b4e100d2c6f22bf79', blob: '3190a818eab1a253cf2afba3beb13c7ea7aa2101' };   /* 线上 v70.8.1（e828b57:muse-tab/index.html） */
const IDS = ['B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B5b', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12'];
/* B10 豁免计数上限门（v70.9.1 修后页实测；只降不升——哪一条修好了就把对应的数调低，不许为了转绿调高）：
   (a) 两行以内短谱 3 处（两只老虎（双声部）种子与 EX3 @791、EX6 反复与段落示例 @580）；(b) 硬约束内躲不开、末页不止这一行 1 处（圣母颂 @580 全曲每行 1 小节）；
   (c) 同 (b) 但末页只剩这一行 4 处（审核修第 1 轮 GEO-2 从 (b) 拆出：圣母颂 @669 / 621、城市 @621 / 580——末两小节刚杆放得下、只是 f 超 0.5，放宽末行 f 上限能各省一页，
   登记 PROJECT.md §9.0 留 v71.x）。(d) 硬 T 页数护栏退回的不设上限：每项都在本页强制硬 T 实排验证多一页。
   s（审核修第 1 轮 ACC-F1）倒数第二行单小节（B2 不豁免）且拉伸比 aw/nat >2 的 1 处（天鹅之歌 @791＝新外壳 110% 按钮档，2.151 倍；硬 T 把末行孤小节换成很松的倒数第二行，§9.0 登记 v71.x 改选别的分法） */
const B10_CAP = { a: 3, b: 1, c: 4, s: 1 };
const V709ON = { commit: '3d70b49a59e7a2613189d33f6ae705d3f015b1f5', blob: '59e139193062b441f66d3a63cab9e0dcf6006ddb' };   /* 线上 v70.9（3d70b49＝tag v709a-rc，与 bc319da 同一份 muse-tab/index.html）：B12 比页数的基线 */

/* 页内：离屏排一首（拷贝），返回断行与 vstat；ms＞0 只画前 ms 行（断行、vstat 仍按全曲）；prep 拿本次 song 对象查 PHR_GATE（门开与否，引擎版宽） */
function offPage() {
  window.__brkOff = (s, pw, ms) => {
    const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    let cap = null, r = null;
    try { r = renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, pageW: pw, paperW: pw + 30, crop: true, maxSystems: ms || undefined, prep: x => { cap = x; } }); }
    finally { svg.remove(); }
    let gate = null;
    try { if (typeof PHR_GATE !== 'undefined' && PHR_GATE && cap && PHR_GATE.get(cap)) { const m = PHR_GATE.get(cap); gate = m.has(r.pageW) ? !!m.get(r.pageW) : null; } } catch (_) { gate = null; }
    const V = r.vstat || null;
    return { pages: r.pages, sysMea: r.sysMea, sysPg: r.sysPg, pageW: r.pageW, gate, gateFn: typeof phrGate === 'function',
      v: V ? { aw: V.aw, nat: V.nat, rig: V.rig, fix: V.fix } : null };
  };
  window.__brkSvg = (s, pw) => { const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, pageW: pw, paperW: pw + 30, crop: false }); return svg; } catch (e) { svg.remove(); throw e; } };
  /* v70.9.1 B10：同 __brkOff（只画首行；断行、vstat 按全曲），另取引擎自己的末两小节量——包住全局 layoutSystems，在离屏这次排版里（song / PAGE_W 是离屏的）
     照 B0 设 FN_KT / JP_MEMO 后 measureLayout 末两小节：w、rigid（缺省 w）、rigid2（缺省 rigid）＝断行 DP 的 W / R / R2；另记 LB_SQZ、末小节 pull、全谱有无 pull、纯和弦谱、末小节行首换调 */
  /* 审核修第 1 轮：ms（缺省 1＝只画首行；0＝整谱排，页数 / 每行页同编辑器、打印）、force（硬 T 页数护栏的强制开关 HT_FORCE：1＝强制硬 T、0＝强制 v70.9 断行；
     页里没有 HT_FORCE（v70.9 / v70.9.1 首版页）时不起作用，r.forced 记假） */
  window.__b10Off = (s, pw, ms, force) => {
    const o = layoutSystems; let tail = null;
    const hasF = typeof HT_FORCE !== 'undefined', f0 = hasF ? HT_FORCE : null;
    window.layoutSystems = function () {
      const S = o.apply(this, arguments);
      if (RENDER_OFF && Array.isArray(S) && song && Array.isArray(song.measures) && song.measures.length >= 2) {
        const f0 = FN_KT, j0 = JP_MEMO; FN_KT = fnKeyTab(); if (!JP_MEMO && tabJpAny()) JP_MEMO = new Map();
        try {
          const M = song.measures, n = M.length;
          const q = [M[n - 2], M[n - 1]].map(m => { const L = measureLayout(m), R = L.rigid || L.w; return { w: L.w, r: R, r2: L.rigid2 != null ? L.rigid2 : R }; });
          tail = { q, sqz: (typeof LB_SQZ !== 'undefined' && LB_SQZ) || 1.02, pull: M[n - 1].pull === 1, anyPull: M.some(m => m && m.pull === 1), chordOnly: !!song.chordOnly,
            ks: typeof keySigChangeAt === 'function' ? !!keySigChangeAt(n - 1) : false };
        } finally { FN_KT = f0; JP_MEMO = j0; }
      }
      return S;
    };
    if (hasF && force != null) HT_FORCE = force;
    try { const r = __brkOff(s, pw, ms == null ? 1 : ms); r.tail = tail; r.forced = hasF && force != null; return r; }
    finally { window.layoutSystems = o; if (hasF) HT_FORCE = f0; }
  };
  return true;
}
/* 段落起点（测试侧照规格 §2.10.2 / layoutSystems secSt 同义：第 0 小节、反复开始、排练号、房子、此处换页、上一小节反复结束 / 段落线 / 终止线） */
const secStarts = s => (s.measures || []).map((m, k) => { if (k === 0) return true; const pm = s.measures[k - 1];
  return !!(m.repeatStart || m.label || m.volta || m.pgbrk === 1 || (pm && (pm.repeatEnd || pm.sectionBar || pm.finalBar))); });
const rowsStr = M => (M || []).map(r => (r[1] - r[0] + 1)).join('+');

module.exports = {
  seg: 'brk', owner: 'a 分页断行组', ids: IDS,
  run: async ctx => {
    if (!IDS.some(ctx.want)) return;
    const T = K9.gateT(ctx), J = ctx.J, EV = ctx.EV;
    const SEED = JSON.parse(fs.readFileSync(path.join(ctx.ROOT, 'api', 'seed-library.json'), 'utf8')).filter(x => /^lib-/.test(x.id))
      .map(x => ({ name: x.title, id: x.id, song: x.data }));
    const nm = s => String(s.name || s.id || '').replace(/（.*$/, '').slice(0, 12);
    const { pg } = await ctx.open('x=1', { w: 1440, h: 900 });
    await EV(pg, offPage);
    await K9.install(pg);
    const hasV = await EV(pg, () => typeof V709 === 'object' && !!V709);
    const EX = await EV(pg, () => EXAMPLES.map((e, i) => ({ name: 'EX' + i + '·' + e.name, id: 'EX' + i, seedId: e.seedId || null, song: JSON.parse(JSON.stringify(e.make())) })));
    if (EX.err) { T(false, 'B 取 EXAMPLES', EX.err); return; }
    const off = (s, pw, ms) => EV(pg, a => __brkOff(a.s, a.pw, a.ms), { s, pw, ms: ms || 0 });
    /* 批量：一次 evaluate 排一串（省往返；B7 两页并行）。每项 {s, pw, ms}；单项出错记 {err} 不影响其余 */
    const offN = (P, list) => EV(P, a => a.map(q => { try { return __brkOff(q.s, q.pw, q.ms); } catch (e) { return { err: String(e && e.message || e).slice(0, 200) }; } }), list);

    /* ===== B0：vstat 自检（第 0 步交接第 3 条）——layoutSystems 两端对齐之前记的 sys.vstat（aw / nat / rig）与按小节重算相等 =====
       包住全局 layoutSystems 跑离屏（只画首行），返回后在同一上下文（song / PAGE_W 是离屏的）按小节重算：nat＝Σ measureLayout(m).w＋行内换调号间隙＋行末提示调号，
       rig＝Σ (rigid‖w)＋同上；aw＝PAGE_W − 2·MARGIN − STAFF_HEAD_W − 行首缩进。重算时照 layoutSystems 设 FN_KT / JP_MEMO（和弦框按调量宽、简谱联排虚拟列） */
    if (ctx.want('B0')) {
      const L = SEED.concat(EX, GC.stressSamples().map(x => ({ name: x.name, song: x.song })));
      const r = await EV(pg, a => {
        const o = layoutSystems, bad = [], cnt = { sys: 0, songs: 0 };
        window.layoutSystems = function () {
          const S = o.apply(this, arguments);
          if (!RENDER_OFF || !Array.isArray(S) || S.__brk0) return S;
          S.__brk0 = true;
          const f0 = FN_KT, j0 = JP_MEMO; FN_KT = fnKeyTab(); if (!JP_MEMO && tabJpAny()) JP_MEMO = new Map();
          try {
            const W = {}, Rg = {}, aw0 = PAGE_W - 2 * MARGIN - STAFF_HEAD_W;
            song.measures.forEach((m, mi) => { const Lm = measureLayout(m); W[mi] = Lm.w; Rg[mi] = Lm.rigid || Lm.w; });
            S.forEach((sy, i) => { if (!sy.vstat) { bad.push(a.cur + ' 第 ' + (i + 1) + ' 行没有 vstat'); return; } cnt.sys++;
              const ks = sy.measures.reduce((x, lm) => x + (lm.ksBefore || 0), sy.ksEnd || 0);
              const nat = sy.measures.reduce((x, lm) => x + W[lm.mi], ks), rig = sy.measures.reduce((x, lm) => x + Rg[lm.mi], ks), aw = aw0 - (sy.ind || 0);
              if (Math.abs(nat - sy.vstat.nat) > 1e-6 || Math.abs(rig - sy.vstat.rig) > 1e-6 || Math.abs(aw - sy.vstat.aw) > 1e-6)
                bad.push(a.cur + ' 第 ' + (i + 1) + ' 行 vstat ' + [sy.vstat.aw, sy.vstat.nat, sy.vstat.rig].map(v => +(+v).toFixed(2)).join('/') + ' ≠ 重算 ' + [aw, nat, rig].map(v => +v.toFixed(2)).join('/')); });
          } finally { FN_KT = f0; JP_MEMO = j0; }
          return S;
        };
        try {
          for (const s of a.L) { a.cur = s.name; cnt.songs++; const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
            try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s.song))), target: svg, pageW: 870, paperW: 900, maxSystems: 1 }); } finally { svg.remove(); } }
        } finally { window.layoutSystems = o; }
        return { bad, cnt };
      }, { L: L.map(s => ({ name: nm(s), song: s.song })), cur: '' });
      T(!r.err && !r.bad.length && r.cnt.sys > 0, 'B0 vstat 自检：离屏 sys.vstat 的 aw / nat / rig 与按小节重算相等（两端对齐之前记、与断行 DP 同式；SEED29＋EX21＋STR11，870）',
        r.err || (r.bad.slice(0, 6).join('；') || r.cnt.songs + ' 首 ' + r.cnt.sys + ' 行同'));
    }

    /* ===== B1 / B2 / B6：layoutStats（geom_census 共用量尺，读 vstat） ===== */
    if (ctx.want('B1') || ctx.want('B2') || ctx.want('B6')) {
      const LS = await GC.layoutStats(pg, SEED, { pageW: [844, 870, 896] });
      const LX = (ctx.want('B1')) ? await GC.layoutStats(pg, EX, { pageW: 870 }) : [];
      const noV = LS.concat(LX).filter(r => Object.values(r.o).some(x => !x.vstat)).map(r => nm(r));
      if (ctx.want('B1')) {
        const orph = LS.concat(LX).filter(r => r.o[870].a9.orphan).map(r => nm(r) + '（' + rowsStr(r.o[870].sysMea) + '；' + r.o[870].a9.why + '）');
        T(!orph.length && !noV.length, 'B1 末行孤小节 0（SEED29＋EX21 共 ' + (LS.length + LX.length) + ' 份，870；A9：末系统 1 小节或自然宽和 < 本行可用宽÷3，单系统谱、行首强制断点 / 钉行除外）',
          (orph.length ? orph.length + ' 首：' + orph.join('；') : '0') + (noV.length ? '；没有 vstat：' + noV.join('、') : ''));
      }
      if (ctx.want('B2')) {
        const bad = [], tot = { one: 0, ex: 0, fix: 0, bad: 0 };
        LS.forEach(r => { const a = r.o[870].a8; tot.one += a.one.length; tot.ex += a.one.filter(x => x.exempt).length; tot.fix += a.one.filter(x => !x.exempt && x.fix).length; tot.bad += a.bad;
          if (a.bad > a.cap) bad.push(nm(r) + ' 非豁免 ' + a.bad + ' > ' + a.cap + '（' + a.one.filter(x => !x.exempt && !x.fix).map(x => '第 ' + (x.mi + 1) + ' 小节 刚杆比 ' + (x.rig / x.aw).toFixed(3)).join('、') + '）'); });
        ctx.note('B2 整库合计（SEED29，870）：单小节系统 ' + tot.one + ' 个，豁免（刚杆和 >0.5 行宽）' + tot.ex + '、钉行 ' + tot.fix + '、非豁免 ' + tot.bad);
        T(!bad.length && !noV.length, 'B2 单小节系统逐首 ≤max(1, ⌊0.1×系统数⌋)（A8；豁免＝刚杆和 >0.5×本行可用宽，钉行不计；SEED29，870）', (bad.join('；') || '逐首都在门内') + (noV.length ? '；没有 vstat：' + noV.join('、') : ''));
      }
      if (ctx.want('B6')) {
        const at = w => LS.filter(r => r.o[w].a10).map(r => nm(r) + '（' + rowsStr(r.o[w].sysMea) + '，' + r.o[w].pages + ' 页）');
        ctx.note('B6 末页孤小节 844：' + (at(844).join('；') || '0') + '｜896：' + (at(896).join('；') || '0') + '（只报告）');
        T(!at(870).length, 'B6 末页孤小节 870 为 0（A10：末页只有 1 个系统且它只有 1 小节、行首非此处换页；SEED29）', at(870).join('；') || '0');
      }
    }

    /* ===== B3：9 首乐句断行（jp_phrase_breaks） ===== */
    if (ctx.want('B3')) {
      const FX = JSON.parse(fs.readFileSync(path.join(ctx.FXN, 'jp_phrase_breaks.json'), 'utf8'));
      const rep = [], bad = [];
      for (const x of FX.list) {
        const r = await off(x.song, 870, 0);
        if (r.err) { bad.push('EX' + x.ex + ' ' + r.err); continue; }
        const s = x.song, sec = secStarts(s), pick = s.pickup ? 1 : 0, M = r.sysMea, why = [];
        M.forEach(([a, b], i) => {
          let k0 = a; while (k0 > 0 && !sec[k0]) k0--;
          const k = a - k0 - ((k0 === 0 && pick) ? 1 : 0);
          if (a > 0 && !sec[a] && ((k % 4) + 4) % 4 !== 0) why.push('第 ' + (i + 1) + ' 行首第 ' + (a + 1) + ' 小节不在 4 小节边界');
          const n = b - a + 1 - ((a === 0 && pick) ? 1 : 0);
          if (n % 4 !== 0) why.push('第 ' + (i + 1) + ' 行 ' + n + ' 小节');
        });
        const V = r.v, l = M.length - 1;
        if (M.length >= 2 && V && !(V.fix && V.fix[l]) && (M[l][0] === M[l][1] || V.nat[l] < V.aw[l] / 3)) why.push('末行孤小节');
        rep.push('EX' + x.ex + ' ' + rowsStr(M) + (why.length ? '✗' : '✓'));
        if (why.length) bad.push('EX' + x.ex + '《' + x.name + '》' + rowsStr(M) + '：' + why.join('、'));
      }
      ctx.note('B3 PH9 断行（870）：' + rep.join(' · ') + '；对齐 ' + (FX.list.length - bad.length) + '/' + FX.list.length);
      T(!bad.length, 'B3 9 首乐句断行（jp_phrase_breaks，870）：行首全在 4 小节边界（弱起扣 1、段落起点重新计数）、每行小节数是 4 的倍数、末行孤小节 0', bad.join('；') || rep.join(' · '));
    }

    /* ===== B4：开门谱多小节行自然宽 ≤1.25 行宽 ===== */
    if (ctx.want('B4')) {
      const L = SEED.concat(EX, GC.stressSamples().map(x => ({ name: x.name, song: x.song })));
      let open = 0, known = 0, fnOn = false; const bad = [], wide = [];
      const RR = await offN(pg, L.map(s => ({ s: s.song, pw: 870, ms: 1 })));
      if (RR.err) { T(false, 'B4 离屏批量', RR.err); RR.length = 0; }
      for (let q = 0; q < L.length && !RR.err; q++) {
        const s = L[q], r = RR[q];
        if (r.err || !r.v) { bad.push(nm(s) + ' ' + (r.err || '没有 vstat')); continue; }
        fnOn = fnOn || r.gateFn;
        if (r.gate != null) known++;
        const over = r.sysMea.map((m, i) => ({ i, m, k: r.v.nat[i] / r.v.aw[i] })).filter(o => o.m[1] > o.m[0] && o.k > 1.25 + 1e-6);
        over.forEach(o => wide.push(nm(s) + ' 第 ' + (o.i + 1) + ' 行 ' + o.k.toFixed(3) + (r.gate ? '（门开）' : '')));
        if (r.gate) { open++; over.forEach(o => bad.push(nm(s) + ' 第 ' + (o.i + 1) + ' 行（第 ' + (o.m[0] + 1) + '–' + (o.m[1] + 1) + ' 小节）自然宽 ' + o.k.toFixed(3) + '×行宽')); }
      }
      ctx.note('B4 门开 ' + open + ' / 门已知 ' + known + ' / 样本 ' + L.length + (fnOn ? '' : '（页面没有 phrGate / PHR_GATE：V5c 未实现，门一律按关）') + '；全样本多小节行自然宽 >1.25 行宽：' + (wide.join('；') || '0'));
      T(!bad.length && (!fnOn || known === L.length), 'B4 开门谱（V5c 门开）的多小节行自然宽 ≤1.25 行宽（SEED29＋EX21＋STR11，870；门读 PHR_GATE）',
        (bad.join('；') || '0 行超') + (fnOn && known !== L.length ? '；门未知 ' + (L.length - known) + ' 首（PHR_GATE 没记本次 song × 引擎版宽）' : ''));
    }

    /* ===== B5：钉死的断行不被 orphan / jpPhrase 改 ===== */
    if (ctx.want('B5')) {
      const L = SEED.concat(EX.filter(e => !e.seedId));   /* 有 seedId 的示例与曲库种子同一份数据，不重复排 */
      const k0 = hasV ? await K9.set(pg, { orphan: 0, jpPhrase: 0 }) : null;
      const B0 = await offN(pg, L.map(s => ({ s: s.song, pw: 870, ms: 1 }))), base = L.map((_, i) => (B0.err || !B0[i] || B0[i].err) ? null : B0[i].sysMea);
      const pins = [];
      L.forEach((s, i) => { const M = base[i]; if (!M || M.length < 2) return;
        const mk = f => { const c = JSON.parse(JSON.stringify(s.song)); f(c.measures); return c; };
        pins.push({ s, kind: 'brk', song: mk(ms => M.slice(0, -1).forEach(r => { ms[r[1]].brk = 1; if (ms[r[1] + 1]) delete ms[r[1] + 1].pull; })) });
        pins.push({ s, kind: 'pgbrk', song: mk(ms => M.slice(1).forEach(r => { ms[r[0]].pgbrk = 1; })) });
        pins.push({ s, kind: '锁行', song: mk(ms => M.forEach((r, k) => { if (k < M.length - 1) ms[r[1]].brk = 1; for (let q = r[0] + 1; q <= r[1]; q++) ms[q].pull = 1; if (ms[r[0]] && r[0] > 0) delete ms[r[0]].pull; })) });
      });
      const R0 = await offN(pg, pins.map(p => ({ s: p.song, pw: 870, ms: 1 }))), r0 = pins.map((_, i) => (R0.err || !R0[i] || R0[i].err) ? 'ERR' : J(R0[i].sysMea));
      if (hasV) await K9.set(pg, { orphan: 1, jpPhrase: 1 });
      const R1 = await offN(pg, pins.map(p => ({ s: p.song, pw: 870, ms: 1 }))), r1 = pins.map((_, i) => (R1.err || !R1[i] || R1[i].err) ? 'ERR' : J(R1[i].sysMea));
      if (hasV) await K9.set(pg, k0);
      const bad = pins.map((p, i) => ({ p, a: r0[i], b: r1[i] })).filter(x => x.a !== x.b || x.a === 'ERR').map(x => nm(x.p.s) + '〔' + x.p.kind + '〕' + x.a + ' → ' + x.b);
      const self = pins.map((p, i) => ({ p, i })).filter(x => r0[x.i] !== J(base[L.indexOf(x.p.s)])).map(x => nm(x.p.s) + '〔' + x.p.kind + '〕');
      T(!bad.length && pins.length >= 3, 'B5 钉死的断行不被改：SEED29＋没有 seedId 的示例（' + L.length + ' 份）按 orphan＝jpPhrase＝0 的行写满「此处换行」/「此处换页」/ 锁行（' + pins.length + ' 份），两键置 1 时断行与置 0 时逐首相同' + (hasV ? '' : '（页面没有 V709，两遍同口径）'),
        (bad.slice(0, 6).join('；') || '0 份不同') + (self.length ? '；ℹ️ 钉法本身改了断行（置 0 时就与未钉不同）' + self.length + ' 份：' + self.slice(0, 4).join('、') : ''));
    }

    /* ===== B5b：锁行安全（主会话裁定 ⑥，2026-12-11）——合成样本（B5 的曲库 / 示例钉法碰不到「锁行本身很宽 / 很挤」的情形） =====
       ① 开门谱：16 个八分音符小节（4 小节一窗自然宽约 1.12 行宽，门开），按 4+5+4+3 钉死（行尾此处换行、行内并入上一行），第 2 行 5 小节自然宽约 1.40 行宽（>1.25 上限）、f 约 0.65；
       ② 门关的谱：带升号的八分音符小节（4 小节约 1.43 行宽，门关）3+3 钉行尾、第 7–10 小节锁成一行（f 约 0.70 >0.5，行尾不钉）、末小节十六分音符（刚杆并不进前一行）——第一遍末行孤小节、行首不是强制断点，第二遍照跑。
       两份都要：两键置 1 时 layoutSystems() 的行与 orphan＝jpPhrase＝0 时逐首相同（V5c 上限、第二遍 f＞0.5 不作用于含 pull 连接的行）；①另要本版宽仍按乐句断（PHR_GATE 记 true：锁行不算进裁定 ⑦ 的 V5c 整谱采用判据）。
       夹具自检：置 0 时的行＝钉的行，①锁行 nat/aw ∈ (1.25, 1.5]、②锁行 f＞0.5 且置 0 时末行是孤小节——宽度漂了先红在这里，不让断言空转。
       变异实证：把锁行豁免去掉的页副本（只在草稿目录）上本断言红 */
    if (ctx.want('B5b')) {
      const Vn = (deg, dur, o) => Object.assign({ dur, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
      const e8 = () => [1, 2, 3, 4, 5, 4, 3, 2].map(d => Vn(d, 8)), e8a = () => [1, 2, 3, 4, 5, 4, 3, 2].map((d, i) => Vn(d, 8, { acc: i % 2 ? '#' : '' }));
      const s16 = () => [1, 2, 3, 4, 5, 6, 7, 1, 2, 3, 4, 5, 6, 7, 1, 2].map(d => Vn(d, 16));
      const SG = (title, cols) => ({ v: 3, title, singer: '', lyricist: '', composer: '', maker: '', key: 'C', beats: 4, unit: 4, tempo: 80, capo: 0, customChords: {},
        tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0, measures: cols.map(c => ({ tabs: [], voxes: [c] })) });
      const lock = (s, rows, endBrk) => { rows.forEach((r, k) => { if (k < rows.length - 1 && endBrk[k]) s.measures[r[1]].brk = 1; for (let q = r[0] + 1; q <= r[1]; q++) s.measures[q].pull = 1; }); return s; };
      const R1 = [[0, 3], [4, 8], [9, 12], [13, 15]], R2 = [[0, 2], [3, 5], [6, 9], [10, 10]];
      const S1 = lock(SG('B5b① 开门谱锁宽行', Array.from({ length: 16 }, e8)), R1, [1, 1, 1]);
      const S2 = lock(SG('B5b② 第二遍锁挤行', Array.from({ length: 10 }, e8a).concat([s16()])), R2.slice(0, 3), [1, 1, 0]);
      const k0 = hasV ? await K9.set(pg, { orphan: 0, jpPhrase: 0 }) : null;
      const A = await offN(pg, [S1, S2].map(s => ({ s, pw: 870, ms: 1 })));
      if (hasV) await K9.set(pg, { orphan: 1, jpPhrase: 1 });
      const Bv = await offN(pg, [S1, S2].map(s => ({ s, pw: 870, ms: 1 })));
      if (hasV) await K9.set(pg, k0);
      const bad = [], rep = [];
      if (A.err || Bv.err) bad.push('离屏批量出错：' + (A.err || Bv.err));
      else [[S1, R1], [S2, R2]].forEach(([s, want], q) => {
        const a = A[q], b = Bv[q], nm2 = s.title;
        if (a.err || b.err || !a.v || !b.v) { bad.push(nm2 + ' ' + (a.err || b.err || '没有 vstat')); return; }
        const li = q === 0 ? 1 : 2, nat = a.v.nat[li] / a.v.aw[li], f = (a.v.nat[li] - a.v.aw[li]) / Math.max(1, a.v.nat[li] - a.v.rig[li]);
        rep.push(nm2 + '：置 0 ' + rowsStr(a.sysMea) + ' · 置 1 ' + rowsStr(b.sysMea) + ' · 锁行 nat/aw ' + nat.toFixed(3) + ' f ' + f.toFixed(3) + (q === 0 ? ' · 置 1 按乐句断 ' + b.gate : ''));
        if (J(a.sysMea) !== J(want)) bad.push(nm2 + ' 夹具：置 0 的行 ' + rowsStr(a.sysMea) + ' ≠ 钉的 ' + rowsStr(want));
        if (q === 0 && !(nat > 1.25 && nat <= 1.5)) bad.push(nm2 + ' 夹具：锁行 nat/aw ' + nat.toFixed(3) + ' 不在 (1.25, 1.5]');
        if (q === 1 && !(f > 0.5)) bad.push(nm2 + ' 夹具：锁行 f ' + f.toFixed(3) + ' ≤0.5');
        if (J(a.sysMea) !== J(b.sysMea)) bad.push(nm2 + ' 两键置 1 改了锁行：' + rowsStr(a.sysMea) + ' → ' + rowsStr(b.sysMea));
        if (q === 0 && hasV && b.gate !== true) bad.push(nm2 + ' 两键置 1 时本版宽没按乐句断（PHR_GATE ' + b.gate + '）：锁行不该算进 V5c 整谱采用判据');
      });
      ctx.note('B5b ' + (rep.join(' ｜ ') || '—'));
      T(!bad.length, 'B5b 锁行安全（裁定 ⑥）：开门谱锁一行 ≈1.40 行宽、门关的谱第二遍前一行锁 f≈0.70——两键置 1 时行与置 0 时相同，开门谱仍按乐句断' + (hasV ? '' : '（页面没有 V709，两遍同口径）'),
        bad.join('；') || rep.join(' ｜ '));
    }

    /* ===== B7：改断行的键全部置 0、tier＝0 时 layoutSystems() 的行＝v70.8.1 页 ===== */
    if (ctx.want('B7')) {
      let ref = null, refErr = null;
      try { ref = SS.srcPage(V7081); } catch (e) { refErr = String(e && e.message || e); }
      if (!ref) T(false, 'B7 取 v70.8.1 页（e828b57，snap_src.js srcPage）', refErr);
      else {
        const R = await ctx.open('x=1', { w: 1440, h: 900, url: 'file://' + ref });
        await EV(R.pg, offPage);
        const PRE = await EV(pg, () => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: JSON.parse(JSON.stringify(p.make())) })));
        const lay = fs.readFileSync.bind(fs), F = f => lay(path.join(ctx.TESTS, 'fixtures', 'v705', f + '.musicxml'), 'utf8');
        const LAY = await EV(pg, xs => xs.map((x, i) => ({ name: 'LAY·' + x[0], song: JSON.parse(JSON.stringify(importMusicXML(x[1]).song)) })), ['F07', 'F06', 'F21', 'F14', 'F17', 'F23'].map(f => [f, F(f)]));
        if (PRE.err || LAY.err) T(false, 'B7 取样（预设 / LAY6）', PRE.err || LAY.err);
        else {
          const L = SEED.concat(PRE, GC.stressSamples().map(x => ({ name: x.name, song: x.song })), LAY);
          const zero = {}; K9.BRK.forEach(k => { zero[k] = 0; }); zero.tier = 0;
          const k0 = hasV ? await K9.set(pg, zero) : null;
          const bad = []; let n = 0;
          try {
            const Q = []; L.forEach(s => [844, 870, 896].forEach(w => Q.push({ s: s.song, pw: w, ms: 1, nm: nm(s) })));
            const [A, Bv] = await Promise.all([offN(pg, Q.map(q => ({ s: q.s, pw: q.pw, ms: 1 }))), offN(R.pg, Q.map(q => ({ s: q.s, pw: q.pw, ms: 1 })))]);
            if (A.err || Bv.err) bad.push('离屏批量出错：' + (A.err || Bv.err));
            else Q.forEach((q, i) => { const a = A[i], b = Bv[i]; n++;
              if (a.err || b.err || J(a.sysMea) !== J(b.sysMea)) bad.push(q.nm + '@' + q.pw + ' ' + (a.err || rowsStr(a.sysMea)) + ' ≠ v70.8.1 ' + (b.err || rowsStr(b.sysMea))); });
          } finally { if (hasV) await K9.set(pg, k0); }
          T(!bad.length, 'B7 改断行的键（' + K9.BRK.join(' / ') + '）全部置 0、tier＝0 时 layoutSystems() 的行与 v70.8.1 页逐首相同（全样本 ' + L.length + ' 份 × 844 / 870 / 896＝' + n + '）', bad.slice(0, 8).join('；') || n + ' 项同');
        }
      }
    }

    /* ===== B8：相邻两房收钩与起钩的笔画净距 ===== */
    if (ctx.want('B8')) {
      const S8 = await EV(pg, () => {
        const P6 = JSON.parse(JSON.stringify(PRESETS[6].make()));
        /* parts 记号夹具（tv_parts.js __marksFx 同构：两只老虎（双声部）整谱复制 3 份，第 3 小节第一房＋反复结束、第 4 小节第二房，其余段落记号照抄） */
        const s = PRESETS[3].make(), one = JSON.parse(JSON.stringify(s.measures)); s.measures = [].concat(one, JSON.parse(JSON.stringify(one)), JSON.parse(JSON.stringify(one)));
        const M = s.measures;
        M[0].label = 'A'; M[0].repeatStart = true; M[2].volta = 1; M[2].repeatEnd = true; M[3].volta = 2; M[4].label = 'B'; M[4].segno = true; M[5].sectionBar = true;
        M[6].keyTo = 'D'; M[7].fine = true; M[8].coda = true; M[11].dc = true; M[1].brk = 1; M[6].pull = 1;
        return [{ name: '预设 6·' + PRESETS[6].name, song: P6 }, { name: 'parts 记号夹具', song: JSON.parse(JSON.stringify(s)) }];
      });
      const FE = SEED.find(x => x.id === 'lib-pd-fur-elise');
      const L = S8.err ? [] : S8.concat(FE ? [{ name: FE.name, song: FE.song }] : []);
      const rep = [], bad = [];
      for (const s of L) {
        const r = await EV(pg, a => { const svg = __brkSvg(a.s, 870);
          try { const V = [...svg.querySelectorAll('line')].map(e => ({ x1: +e.getAttribute('x1'), x2: +e.getAttribute('x2'), y1: +e.getAttribute('y1'), y2: +e.getAttribute('y2'), w: +(e.getAttribute('stroke-width') || 0), hk: e.getAttribute('data-vhook') === '1' }))
              .filter(o => o.x1 === o.x2 && Math.abs(o.y2 - o.y1 - 7) < 1e-6 && o.w === 1);
            const C = V.filter(o => o.hk), O = V.filter(o => !o.hk);
            return C.map(c => { const nx = O.filter(o => Math.abs(o.y1 - c.y1) < 0.01 && o.x1 > c.x1 && o.x1 - c.x1 <= 12).sort((a2, b2) => a2.x1 - b2.x1)[0];
              return nx ? +(nx.x1 - c.x1 - 1).toFixed(2) : null; }).filter(v => v != null);
          } finally { svg.remove(); } }, { s: s.song });
        if (r.err) { bad.push(s.name + ' ' + r.err); continue; }
        rep.push(s.name.slice(0, 10) + ' ' + (r.length ? r.join(' / ') + 'px' : '无相邻两房'));
        if (!r.length) bad.push(s.name + ' 没找到「收钩＋下一房起钩」');
        r.filter(v => v < 3.75 - 0.01).forEach(v => bad.push(s.name + ' 笔画净距 ' + v + 'px'));
      }
      T(!bad.length && L.length === 3, 'B8 相邻两房收钩与下一房起钩的笔画净距（中心距 − 线宽 1）≥3.75px（0.5 sp；预设 6、parts 记号夹具、致爱丽丝，870）', bad.join('；') || rep.join(' · '));
    }

    /* ===== B9：同谱表各段段号右对齐、点选热区随之移 ===== */
    if (ctx.want('B9')) {
      const L = ['lib-ex-liangzhilaohu-jt', 'lib-os-lc5654485', 'lib-os-lc6650166'].map(id => SEED.find(x => x.id === id)).filter(Boolean);
      const rep = [], bad = [];
      for (const s of L) {
        const r = await EV(pg, a => { const svg = __brkSvg(a.s, 870);
          try { const tx = [...svg.querySelectorAll('text[data-lyrsel]')].filter(e => /^\d+\.$/.test(e.textContent) && e.getAttribute('text-anchor') === 'end')
              .map(e => ({ t: e.textContent, li: e.getAttribute('data-lyrsel'), x: +e.getAttribute('x'), y: +e.getAttribute('y') }));
            const rc = [...svg.querySelectorAll('rect[data-lyrsel]')].map(e => ({ li: e.getAttribute('data-lyrsel'), x: +e.getAttribute('x'), y: +e.getAttribute('y'), w: +e.getAttribute('width') }));
            return tx.map(t => { const q = rc.find(o => o.li === t.li && Math.abs(o.y - (t.y - 13)) < 0.5); return Object.assign(t, { rx: q ? q.x : null, rw: q ? q.w : null }); });
          } finally { svg.remove(); } }, { s: s.song });
        if (r.err) { bad.push(nm(s) + ' ' + r.err); continue; }
        const G = []; r.forEach(o => { const g = G.find(q => Math.abs(q.y0 - o.y) <= 63 && Math.abs(q.x0 - o.x) < 30); if (g) g.v.push(o); else G.push({ y0: o.y, x0: o.x, v: [o] }); });
        const multi = G.filter(g => g.v.length > 1);
        if (!multi.length) bad.push(nm(s) + ' 没有多段段号组');
        multi.forEach(g => { const xs = g.v.map(o => o.x), sp = Math.max(...xs) - Math.min(...xs);
          const rx = g.v.map(o => o.rx), miss = rx.some(v => v == null), rsp = miss ? NaN : Math.max(...rx) - Math.min(...rx);
          const far = g.v.filter(o => o.rx != null && !((o.x - (o.rx + o.rw / 2)) >= 2 && (o.x - (o.rx + o.rw / 2)) <= 12));
          rep.push(nm(s) + ' ' + g.v.map(o => o.t).join('') + ' 右缘差 ' + sp.toFixed(1) + ' 框差 ' + (miss ? '缺框' : rsp.toFixed(1)));
          if (sp > 0.5) bad.push(nm(s) + ' 段号 ' + g.v.map(o => o.t + '@' + o.x).join(' ') + ' 右缘差 ' + sp.toFixed(1) + 'px');
          if (miss || rsp > 0.5 || far.length) bad.push(nm(s) + ' 点选框 ' + (miss ? '缺' : g.v.map(o => o.t + '@' + o.rx).join(' ') + (far.length ? '（框中心不在段号左侧 2–12px）' : '')));
        });
      }
      T(!bad.length && L.length === 3, 'B9 同谱表各段段号右缘差 ≤0.5px、点选框随之移（两只老虎（双声部）、铁匠、夏威夷骊歌，870）', bad.join('；') || rep.join(' · '));
    }

    /* ===== B10 / B12 共用：末行孤小节（A9 口径）的豁免判定（审核修第 1 轮：(b) 拆出 (c)，另加 (d)）=====
       r＝__b10Off 的整谱结果（ms＝0：页数 / 每行页同编辑器、打印）。返回 null（末行不是孤小节）或 {k, msg, self}：
       k＝'a' 全曲 ≤2 个系统 · 'b' 末两小节排进同一行违反第二遍硬约束、末页不止这一行 · 'c' 同 (b) 但末页只剩这一行（GEO-2：只在能省一页时放宽末行 f 上限，留 v71.x）·
       'x' 以上都不是（调用方再查 (d) 护栏：强制硬 T 会多一页；查不成即不豁免） */
    const orphCls = (r, tag) => {
      const M = r.sysMea, V = r.v, n = M.length;
      if (n < 2) return null;
      const l = n - 1, one1 = M[l][0] === M[l][1], thin = V.nat[l] < V.aw[l] / 3;
      if ((V.fix && V.fix[l]) || !(one1 || thin)) return null;
      const rs = rowsStr(M), rsT = rs.length > 44 ? '…' + rs.slice(-36) : rs;
      if (n <= 2) return { k: 'a', msg: tag + '（' + rs + '）：全曲 ' + n + ' 个系统——两行以内的短谱（GEO-F2，硬 T 只在 ≥3 个系统时试，留 v71.x）' };
      const t = r.tail, q = t.q, aw = V.aw[l], w = q[0].w + q[1].w, rg = q[0].r + q[1].r, rg2 = q[0].r2 + q[1].r2, f = w > aw ? (w - aw) / Math.max(1, w - rg) : 0;
      /* 自检：倒数第二行也只有 1 小节、末小节行首不换调时，末两小节的量＝两行 vstat 之和（量错小节、算错口径先红在这里） */
      const self = (one1 && M[l - 1][0] === M[l - 1][1] && !t.ks && (Math.abs(w - V.nat[l - 1] - V.nat[l]) > 0.01 || Math.abs(rg - V.rig[l - 1] - V.rig[l]) > 0.01))
        ? tag + ' 末两小节 w ' + w.toFixed(2) + ' / rg ' + rg.toFixed(2) + ' ≠ 末两行 vstat ' + (V.nat[l - 1] + V.nat[l]).toFixed(2) + ' / ' + (V.rig[l - 1] + V.rig[l]).toFixed(2) : '';
      const why = !one1 ? ''
        : (rg > aw && (rg > aw * t.sqz || rg2 > aw)) ? '刚杆和 ' + (rg / aw).toFixed(3) + '×行宽放不下'
        : (!t.anyPull && f > 0.5) ? '压缩比 f ' + f.toFixed(3) + '（>0.5，第二遍不可行）'
        : (!t.anyPull && r.gate === true && !t.chordOnly && w > 1.25 * aw) ? '自然宽 ' + (w / aw).toFixed(3) + '×行宽（>1.25，乐句断行开门）' : '';
      if (why) { const lastAlone = Array.isArray(r.sysPg) && r.sysPg[l] > r.sysPg[l - 1];
        return { k: lastAlone ? 'c' : 'b', self, msg: tag + '（' + rsT + '，' + r.pages + ' 页）：末两小节排进同一行' + why + '，末小节只能独占一行' + (M.every(m => m[0] === m[1]) ? '（全曲每行 1 小节）' : '') +
          (lastAlone ? '；末页只剩这一行（第 ' + r.pages + ' 页）' : '') }; }
      return { k: 'x', self, msg: tag + '（' + rsT + '；' + (one1 ? '末行 1 小节' : '末行自然宽 ' + V.nat[l].toFixed(1) + ' < ' + (aw / 3).toFixed(1)) + '；末两小节同一行 f ' + f.toFixed(3) + '、' + (w / aw).toFixed(3) + '×行宽、刚杆 ' + (rg / aw).toFixed(3) + '×行宽）' };
    };
    /* (d) 硬 T 页数护栏（审核修第 1 轮 F1 / GEO-1）：同一页上强制硬 T（HT_FORCE＝1）整谱再排，断行不同且页数多于本次——说明本次留着孤小节是护栏省下了一页。
       页里没有 HT_FORCE（v70.9 / v70.9.1 首版页）时查不成，不豁免 */
    const htGuard = async (P, items) => {
      if (!items.length) return [];
      const F = await EV(P, a => a.Q.map(q => { try { return __b10Off(a.S[q[0]], q[1], 0, 1); } catch (e) { return { err: String(e && e.message || e).slice(0, 200) }; } }), { S: items.map(x => x.song), Q: items.map((x, i) => [i, x.pw]) });
      return items.map((x, i) => { const f = F.err ? { err: F.err } : F[i];
        if (!f || f.err || !f.forced) return { ok: false, why: f && f.err ? '强制硬 T 出错：' + f.err : '页里没有硬 T 页数护栏（HT_FORCE），查不成' };
        const same = J(f.sysMea) === J(x.r.sysMea);
        return { ok: !same && f.pages > x.r.pages, why: same ? '强制硬 T 断行相同（本次不是护栏退回）' : '强制硬 T ' + rowsStr(f.sysMea) + ' ' + f.pages + ' 页 vs 本次 ' + x.r.pages + ' 页' }; });
    };

    /* ===== B10：用户能选的版宽下末行孤小节（v70.9.1；按钮档 round(870÷s) ＋ 分档版宽；豁免按规则 (a) / (b) / (c) / (d)，见文件头） ===== */
    if (ctx.want('B10')) {
      const L = SEED.concat(EX);
      const BTN = [0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5].map(s => Math.round(870 / s)), TIER = [900, 969, 1008, 1050, 1145];
      const WS = [...new Set(BTN.concat(TIER))];
      const RR = await EV(pg, a => { const out = [];
        a.L.forEach(s => a.WS.forEach(pw => { try { out.push(__b10Off(s, pw, 0)); } catch (e) { out.push({ err: String(e && e.message || e).slice(0, 200) }); } }));
        return out; }, { L: L.map(s => s.song), WS });
      if (RR.err) T(false, 'B10 离屏批量', RR.err);
      else {
        const EXK = { a: [], b: [], c: [], d: [] }, bad = [], self = [], errs = [], cand = [], sp2 = [];
        let orph = 0;
        RR.forEach((r, k) => {
          const s = L[Math.floor(k / WS.length)], pw = WS[k % WS.length], tag = nm(s) + '@' + pw;
          if (!r || r.err || !r.v || !r.tail) { errs.push(tag + ' ' + ((r && r.err) || (!r || !r.v ? '没有 vstat' : '没取到末两小节量'))); return; }
          if (r.pageW !== pw) { errs.push(tag + ' 引擎版宽 ' + r.pageW + ' ≠ ' + pw); return; }
          /* 审核修第 1 轮 ACC-F1：倒数第二行是单小节（行首不是强制断点 / 钉行、刚杆和 ≤0.5×行宽＝B2 不豁免）且拉伸比 aw/nat >2——硬 T 把末行孤小节换成很松的倒数第二行，计数只降不升 */
          { const M = r.sysMea, V = r.v, q = M.length - 2;
            if (q >= 0 && M[q][0] === M[q][1] && !(V.fix && V.fix[q]) && !(V.rig[q] > 0.5 * V.aw[q]) && V.aw[q] / V.nat[q] > 2)
              sp2.push(tag + '（' + rowsStr(M).slice(-24) + '，倒数第二行第 ' + (M[q][0] + 1) + ' 小节拉伸 ' + (V.aw[q] / V.nat[q]).toFixed(3) + ' 倍）'); }
          const c = orphCls(r, tag); if (!c) return;
          orph++; if (c.self) self.push(c.self);
          if (c.k === 'x') cand.push({ song: s.song, pw, r, msg: c.msg }); else EXK[c.k].push(c.msg);
        });
        (await htGuard(pg, cand)).forEach((g, i) => { if (g.ok) EXK.d.push(cand[i].msg + '：' + g.why); else bad.push(cand[i].msg + '（' + g.why + '）'); });
        ['a', 'b', 'c', 'd'].forEach(k => EXK[k].forEach(x => ctx.note('B10 豁免 (' + k + ') ' + x)));
        sp2.forEach(x => ctx.note('B10 倒数第二行单小节拉伸 >2 倍 ' + x));
        const capOk = ['a', 'b', 'c'].every(k => EXK[k].length <= B10_CAP[k]) && sp2.length <= B10_CAP.s;
        if (capOk && (['a', 'b', 'c'].some(k => EXK[k].length < B10_CAP[k]) || sp2.length < B10_CAP.s)) ctx.note('B10 计数低于上限门（' + ['a', 'b', 'c'].map(k => '(' + k + ') ' + EXK[k].length + '／' + B10_CAP[k]).join('、') + '、倒数第二行单小节拉伸 >2 倍 ' + sp2.length + '／' + B10_CAP.s + '）：把 B10_CAP 调低（只降不升）');
        T(!bad.length && !self.length && !errs.length && capOk,
          'B10 末行孤小节 0（SEED29＋EX21 共 ' + L.length + ' 份 × 新外壳内容大小按钮档 round(870÷s) ' + BTN.join(' / ') + ' ＋ 分档版宽 ' + TIER.join(' / ') + '＝' + RR.length + ' 项，整谱排；A9 口径；' +
          '豁免按规则：(a) 全曲 ≤2 个系统 ≤' + B10_CAP.a + '、(b) 末两小节同一行违反第二遍硬约束 ≤' + B10_CAP.b + '、(c) 同 (b) 且末页只剩这一行 ≤' + B10_CAP.c + '、(d) 硬 T 会多一页（强制硬 T 实排验证）；' +
          '倒数第二行单小节拉伸 >2 倍 ≤' + B10_CAP.s + '）',
          '孤小节 ' + orph + ' 项：豁免 (a) ' + EXK.a.length + '／' + B10_CAP.a + '、(b) ' + EXK.b.length + '／' + B10_CAP.b + '、(c) ' + EXK.c.length + '／' + B10_CAP.c + '、(d) ' + EXK.d.length + '、不豁免 ' + bad.length +
          '｜倒数第二行单小节拉伸 >2 倍 ' + sp2.length + '／' + B10_CAP.s + (sp2.length > B10_CAP.s ? '：' + sp2.join('；') : '') +
          (bad.length ? '｜' + bad.join('；') : '') + (self.length ? '｜自检：' + self.join('；') : '') + (errs.length ? '｜出错：' + errs.slice(0, 6).join('；') : ''));
      }
    }

    /* ===== B12：硬 T 不多占页（v70.9.1 审核修第 1 轮 F1 / GEO-1；送别（歌谱）旧外壳 1280×800 版宽 569 一页变两页那一带） =====
       SEED29＋EX21 × 版宽 547–573 每 1px，本页与线上 v70.9 页（3d70b49，snap_src.js srcPage；与 bc319da 同一份 index.html）：
       先两页都只画首行排一遍（断行与引擎全曲 DP 相同），断行不同、或本页末行是孤小节的项再两页整谱排（页数 / 每行页同编辑器、打印）——
       ① 页数不多于线上 v70.9；② 本页末行孤小节按 B10 的规则豁免 (a) / (b) / (c) / (d)，(d) 在本页强制硬 T 实排验证（多一页才算护栏退回），其余不豁免 */
    if (ctx.want('B12')) {
      let ref = null, refErr = null;
      try { ref = SS.srcPage(V709ON); } catch (e) { refErr = String(e && e.message || e); }
      if (!ref) T(false, 'B12 取线上 v70.9 页（3d70b49，snap_src.js srcPage）', refErr);
      else {
        const R = await ctx.open('x=1', { w: 1440, h: 900, url: 'file://' + ref });
        await EV(R.pg, offPage);
        const L = SEED.concat(EX), WS = []; for (let w = 547; w <= 573; w++) WS.push(w);
        const run = (P, Q, ms) => EV(P, a => a.Q.map(q => { try { return __b10Off(a.S[q[0]], q[1], a.ms); } catch (e) { return { err: String(e && e.message || e).slice(0, 200) }; } }), { S: L.map(s => s.song), Q, ms });
        const Q = []; L.forEach((s, i) => WS.forEach(w => Q.push([i, w])));
        const [A, Bv] = await Promise.all([run(pg, Q, 1), run(R.pg, Q, 1)]);
        if (A.err || Bv.err) T(false, 'B12 离屏批量（只画首行）', A.err || Bv.err);
        else {
          const sel = [], errs = [];
          Q.forEach((q, i) => { const a = A[i], b = Bv[i], tag = nm(L[q[0]]) + '@' + q[1];
            if (!a || a.err || !b || b.err || !a.v) { errs.push(tag + ' ' + ((a && a.err) || (b && b.err) || '没有 vstat')); return; }
            if (J(a.sysMea) !== J(b.sysMea) || orphCls(a, tag)) sel.push(i); });
          const QS = sel.map(i => Q[i]);
          const [Af, Bf] = await Promise.all([run(pg, QS, 0), run(R.pg, QS, 0)]);
          const more = [], EXK = { a: [], b: [], c: [], d: [] }, bad = [], self = [], cand = [];
          let chg = 0, same = 0, orph = 0;
          if (Af.err || Bf.err) errs.push('整谱批量出错：' + (Af.err || Bf.err));
          else QS.forEach((q, j) => { const a = Af[j], b = Bf[j], s = L[q[0]], tag = nm(s) + '@' + q[1];
            if (!a || a.err || !b || b.err || !a.v || !a.tail) { errs.push(tag + ' 整谱 ' + ((a && a.err) || (b && b.err) || '没有 vstat / 末两小节量')); return; }
            if (J(a.sysMea) !== J(b.sysMea)) chg++; else same++;
            if (a.pages > b.pages) more.push(tag + ' ' + rowsStr(a.sysMea) + ' ' + a.pages + ' 页 > 线上 v70.9 ' + rowsStr(b.sysMea) + ' ' + b.pages + ' 页');
            const c = orphCls(a, tag); if (!c) return;
            orph++; if (c.self) self.push(c.self);
            if (c.k === 'x') cand.push({ song: s.song, pw: q[1], r: a, msg: c.msg }); else EXK[c.k].push(c.msg); });
          (await htGuard(pg, cand)).forEach((g, i) => { if (g.ok) EXK.d.push(cand[i].msg + '：' + g.why); else bad.push(cand[i].msg + '（' + g.why + '）'); });
          /* 豁免按（类、曲目）合并成版宽区间打 ℹ️（一带 27 个版宽，逐条打太长）；每类第一条给全文作例 */
          ['a', 'b', 'c', 'd'].forEach(k => { const G = new Map();
            EXK[k].forEach(x => { const m = /^(.*?)@(\d+)/.exec(x); const key = m ? m[1] : x; if (!G.has(key)) G.set(key, { w: [], ex: x }); if (m) G.get(key).w.push(+m[2]); });
            G.forEach((g, nm1) => { const w = g.w.sort((a, b) => a - b), rg = []; w.forEach(v => { const r = rg[rg.length - 1]; if (r && v === r[1] + 1) r[1] = v; else rg.push([v, v]); });
              ctx.note('B12 豁免 (' + k + ') ' + nm1 + ' @' + rg.map(r => r[0] === r[1] ? r[0] : r[0] + '–' + r[1]).join(', ') + '（' + w.length + ' 项；例：' + g.ex.replace(/^.*?@\d+/, '') + '）'); }); });
          T(!more.length && !bad.length && !self.length && !errs.length,
            'B12 硬 T 不多占页（SEED29＋EX21 共 ' + L.length + ' 份 × 版宽 547–573＝' + Q.length + ' 项；与线上 v70.9 页断行不同或末行孤小节的 ' + QS.length + ' 项整谱排）：① 页数不多于线上 v70.9；' +
            '② 末行孤小节按 B10 规则豁免 (a) / (b) / (c) / (d)，(d) 本页强制硬 T 实排多一页',
            '整谱排 ' + QS.length + ' 项（断行与线上不同 ' + chg + '、相同 ' + same + '）：页数多于线上 ' + more.length + (more.length ? '｜' + more.slice(0, 10).join('；') : '') +
            '｜孤小节 ' + orph + '：豁免 (a) ' + EXK.a.length + '、(b) ' + EXK.b.length + '、(c) ' + EXK.c.length + '、(d) ' + EXK.d.length + '、不豁免 ' + bad.length + (bad.length ? '｜' + bad.slice(0, 10).join('；') : '') +
            (self.length ? '｜自检：' + self.join('；') : '') + (errs.length ? '｜出错：' + errs.slice(0, 6).join('；') : ''));
        }
      }
    }

    /* ===== B11：编辑器真入口——新外壳圣母颂点一次右栏「内容缩小」（v70.9.1） ===== */
    if (ctx.want('B11')) {
      const ave = SEED.find(x => x.id === 'lib-os-lc6389103');
      if (!ave) T(false, 'B11 取圣母颂种子（lib-os-lc6389103）', 'api/seed-library.json 里没有');
      else {
        const E = await ctx.open('x=1', { w: 1440, h: 900 }), P = E.pg;
        await EV(P, () => {
          /* 可见且点得中：自身 visibility、祖先 display / opacity、中心点 elementFromPoint 落在自身（同 tv_layout2 __vis / __hit） */
          window.__b11Vis = q => { const e = typeof q === 'string' ? document.querySelector(q) : q; if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
            if (getComputedStyle(e).visibility !== 'visible') return false;
            for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const cs = getComputedStyle(x); if (cs.display === 'none' || cs.opacity === '0') return false; }
            const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === e || e.contains(h)); };
          /* 编辑器当前谱的行（layoutSystems）与打印分页（PRINT_PAGING）的行；末行 A9：只有 1 小节或自然宽和 < 本行可用宽÷3（行首强制断点 / 钉行除外，同离屏 vstat.fix） */
          window.__b11Read = () => { const rd = () => layoutSystems().map(s => ({ m: [s.measures[0].mi, s.measures[s.measures.length - 1].mi], v: s.vstat || null }));
            const ed = rd(), pp = PRINT_PAGING; PRINT_PAGING = true; let pr; try { pr = rd(); } finally { PRINT_PAGING = pp; }
            const last = ed[ed.length - 1], MS = song.measures;
            return { flow: typeof flowOn === 'function' && !!flowOn(), mode: FLOW && FLOW.mode && FLOW.mode.cur, fixed: !!layoutCfg().fixed, scale: layoutCfg().scale, pw: PAGE_W, sys: ed.length,
              rows: ed.map(x => x.m), print: pr.map(x => x.m), lastOne: last.m[0] === last.m[1], lastThin: !!(last.v && last.v.nat < last.v.aw / 3),
              lastFix: !!(sysBrkBefore(MS, last.m[0]) || sysRowLocked(last.m[0], last.m[1])) }; };
          return true; });
        const r0 = await EV(P, s => { const t = document.querySelector('#flw-tour'); if (t) t.remove();
          addDoc(migrate(JSON.parse(JSON.stringify(s))), () => {}); while (docs.length > 1) closeDocAt(0); try { closeModal(); } catch (_) {} render(); return __b11Read(); }, ave.song);
        const st = { load: r0 && !r0.err && r0.flow && r0.fixed && r0.scale === 1 && r0.pw === 870 };
        /* ① 排版模式：模式键可见、点得中再点 */
        st.modeVis = await EV(P, () => __b11Vis('#flw-mode-engrave'));
        if (st.modeVis === true) { await P.click('#flw-mode-engrave'); await P.waitForFunction(() => FLOW.mode.cur === 'engrave', null, { timeout: 8000 }).catch(() => {}); await P.waitForTimeout(600); }
        /* ② 右栏「版式」页：停靠时已在；竖条时先断言「版式」键可见再点开（浮出），同 tv_layout2 L10 */
        st.rd = await EV(P, () => (FLOW.rd && FLOW.rd.dockOn && FLOW.rd.dockOn()) ? 'dock' : (__b11Vis('#flw-rstrip [data-fa="rd:tab"][data-p="lay"]') ? 'strip' : 'none'));
        if (st.rd === 'strip') { await P.click('#flw-rstrip [data-fa="rd:tab"][data-p="lay"]'); await P.waitForTimeout(500); }
        /* ③ 「内容缩小」：先断言可见、点得中再点一次 */
        const BTN = '#flw-rp-lay .flw-lpb[data-fa="lay:scale"][data-d="-1"]';
        st.btnVis = await EV(P, q => __b11Vis(q), BTN);
        if (st.btnVis === true) { await P.click(BTN); await P.waitForFunction(() => Math.abs(layoutCfg().scale - 0.9) < 1e-9 && PAGE_W === 967, null, { timeout: 10000 }).catch(() => {}); await P.waitForTimeout(600); }
        const r1 = await EV(P, () => __b11Read());
        const ok1 = r1 && !r1.err && r1.scale === 0.9 && r1.pw === 967 && J(r1.rows) === J(r1.print) && !r1.lastFix && !r1.lastOne && !r1.lastThin;
        const rows = x => x && x.rows ? x.rows.map(m => m[1] - m[0] + 1).join('+') : '—';
        ctx.note('B11 圣母颂 载入 ' + (r0 && r0.scale) + ' / ' + (r0 && r0.pw) + '：' + rows(r0) + ' → 右栏（' + st.rd + '）「内容缩小」后 ' + (r1 && r1.scale) + ' / ' + (r1 && r1.pw) + '：' + rows(r1) +
          '（末行第 ' + (r1 && r1.rows ? ((m => m[0] === m[1] ? '' + (m[0] + 1) : (m[0] + 1) + '–' + (m[1] + 1))(r1.rows[r1.rows.length - 1])) : '—') + ' 小节）');
        T(st.load && st.modeVis === true && st.rd !== 'none' && st.btnVis === true && ok1,
          'B11 编辑器真入口：新外壳打开圣母颂（layout.fixed）→「排版」→ 右栏「版式」页「内容缩小」各先断言可见再点 → 90%、引擎版宽 967，编辑器与打印分页同行、末行不是孤小节',
          J({ 载入: r0 && { scale: r0.scale, pw: r0.pw, fixed: r0.fixed, flow: r0.flow, rows: rows(r0) }, 入口: st,
            点后: r1 && { scale: r1.scale, pw: r1.pw, mode: r1.mode, rows: rows(r1), print: r1.print && r1.print.map(m => m[1] - m[0] + 1).join('+'), 末行: r1.rows && r1.rows[r1.rows.length - 1], lastOne: r1.lastOne, lastThin: r1.lastThin, lastFix: r1.lastFix, err: r1.err } }));
      }
    }
  }
};
