'use strict';
/* v69.7「刻版质量」第一步：五线谱碰撞普查（复核 docs/review-2026-10-staff-audit.md E3 / E4 / E7 / E8；负责人：「修复截图 PED 和音符重叠的问题，并检查同类型问题」）。
   工具在 tests/geom_census.js（几何口径、类别、样本都在那里；本套件只出断言）。file:// 直载、真实浏览器、离屏排版 paperW 870（与正式谱面同一份引擎）。
   样本：曲库 10 首（api/seed-library.json）＋ 16 个预设（PRESETS）＋ 10 份压力小样（低音加线＋踏板 / 力度发夹 / [sim.] 等文字 / 8va·8vb / 连音带词 / 密集临时记号 /
         跨小节延音和弦与二度 / 整小节休止延长号与方括号 / 人声力度与歌词 / 行首换谱号）。
   Z   调试标记零副作用：Z2 同一页 window.__pyqGeom 开 / 关两次排版，抹掉 data-g / data-gq 两个属性后逐字节相同（全部样本）；Z3 关时谱面里没有任何 data-g，
       开时只标在五线谱声部（纯简谱 / 六线谱谱面零标记）、只标叶子元素；
       Z1（v70.8 起作废，规格 §4.3：原为 v69.7 本提交的零差异证明——关标记时全部样本的离屏谱面 + 编辑器 #score（两套外壳）与基线 v69.6 e8dc1c8 逐字节相同；
       修复组有意改谱面后早已不成立，标记零副作用由 Z2 / Z3、谱面由 B4 与 tv_v698nota 快照覆盖）。
   G   普查（修前红）：类别对 / 度量逐类「全部样本上 0 处」——C01 踏板 × 墨迹 … C18 连音线终点 × 临时记号、M1 符干长度 … M10 标点空隙
       （later 组 C17 圆滑线穿符干与参考度量 M11 只打印、不断言；A / B 两组修完后本套件应全绿）。
   S   截图那一处：天鹅之歌第 3–4 小节 Ped. 与右手下加线低音的符头 / 加线不相交、净空 ≥1.5px（几何）。
   A   A 组（谱表上下方向的避让）细项：A1 A 组 0 处且净空 ≥1.5 · A2 天鹅之歌一行一个踏板高度（Ped. / 线 / * 同高）· A3 圣母颂 / 夏威夷骊歌第 1 页踏板 ·
       A4 人声力度在谱表上方、歌词基线与去掉力度时相同 · A5 净空临时调大时补行距重排后仍 0 处 · A6 只在相撞时才挪（关避让 window.__pyqAvOff 对拍）·
       A7（验收 B1）和弦名框算墨迹：欢乐颂（教学对照谱，预设 #13）第 1、5 小节加和弦名 / 每小节加和弦名、压力·人声力度与和弦名——谱表上方记号 × 和弦名框 0 处、净空 ≥1.5，力度排在框上方。
   E   编辑器抽查（两套外壳）：载入天鹅之歌、开标记 render()，#score 普查踏板 × 墨迹 0 处；关标记重排后 #score 无 data-g；E3 预设 #13 加和弦名后 #score 记号 × 和弦名框 0 处。
   L   （验收 L1）断行轻压：B 组列宽加了临时记号栈与墨迹净距后刚杆普遍 +4–10%，圣母颂前奏两小节刚杆 715 > 行宽 705 被拆成两行（7→8 页）。
       现在刚杆之和超行宽 ≤2% 时，只压五线谱声部「简谱数字口径硬底 → 真墨迹 + 1.5」之间的弹性空白（MF2）：
       L1 编辑器（固定版宽 870，两套外壳）圣母颂回到 13 行 7 页、确有轻压行；全部行里相邻两列的墨迹净距仍 ≥1.5（staffColPlan 口径）；#score 普查各类 0 处、记号对墨迹净空 ≥1.5；
       L2 曲库 10 首编辑器页数都不多于 v69.6（e8dc1c8）。
   B   B 组（横向与符号细节）专段：B1 本组类别逐类 0 处 · B2 符杠组符干 ≥2.75（M11 打开）· B3 连音 / 小节号 / 段号与墨迹净空 ≥1.5px ·
       B4 纯简谱 / 六线谱样本离屏谱面与 v69.6 逐字节相同 · B5 几何口径（符干长度、二度错位量、段号「1.」右对齐；v70.8 JP8 起简谱段号同写「1.」、净距 ≥2）。
   W   v70.4 版面组量尺（基石方案 §3.2 F）：W1 普查加跑编辑器版宽 870 与 840 并列 · W2 曲库 10 首总页数 / 系统数 / 排满率（CI 日志追踪）· W3 版宽 ±3% 稳定性（v70.7 起是门：W0 / W3a/b / W3c）。
       同版 G 段：C17（圆滑线穿中间音）计入普查、只降不升（≤ C17_MAX＝218）；新类别 C20「震音 × 墨迹」（B 组）随 G / B1 断言 0 处。
   env：MUSETAB_URL 被测页（缺省 ../index.html）· V697_REF 基线页（文件或 file:// URL；缺省 git show e8dc1c8，Z1 / B4 用）· ONLY=Z,Z1,G,S,A,B,E,W 只跑部分。 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const GC = require('./geom_census');
const toUrl = u => /^file:/.test(u) ? u : 'file://' + path.resolve(u);
const URL0 = process.env.MUSETAB_URL ? toUrl(process.env.MUSETAB_URL) : 'file://' + path.resolve(__dirname, '../index.html');
const withQ = (u, q) => u + (u.includes('?') ? '&' : '?') + q;
const V7 = require('./v709_snap.js');   /* v70.7 基线前移②：B4 谱面快照（v70.8 第 0 步起读 fixtures/v708_off_snap.json、v70.9 第 0 步起读 v709_off_snap.json 的 v697col 段，--write-snap709；v708 冻结） */
const ONLY = (process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
/* v70.8 有意迁移（规格 §4.3 / D-26 ⑤）：Z1 作废——它证明的是 v69.7 普查标记那一版「关标记时与 v69.6 e8dc1c8 逐字节相同」，此后各版有意改谱面早已不成立；
   标记零副作用由 Z2 / Z3 管，谱面由 B4 与 tv_v698nota 快照管。ONLY 含 Z1 或给了 V697_REF 时只打一行说明、不再跑（V697_REF 仍供 B4 用） */
const Z1_ASKED = ONLY.includes('Z1') || !!process.env.V697_REF;
const want = k => k === 'Z1' ? false : (!ONLY.length || ONLY.includes(k));
const AVE = 'lib-os-lc6389103';   /* 圣母颂（验收 L1；按 id 找不到时按曲名） */
const REF_COMMIT = 'e8dc1c8';   /* v69.6 线上版 */
let pass = 0, total = 0; const fails = [];
const T = (ok, name, d) => { total++; if (ok) pass++; else fails.push(name.split(' ')[0]); console.log((ok ? '✅' : '❌') + ' ' + name + (d ? '：' + d : '')); };
const J = x => JSON.stringify(x);
const SWAN = 'lib-os-lc5100543';
const C17_MAX = 215;   /* v70.4 C17（圆滑线穿中间音）只降不升的阈值；v70.7 门改到 870 版宽，取 87e842b 在 870 版宽下的计数 210（840 版宽时是 218）；降了就把这里改小。
   v70.8 集成（基线前移，曲库按 v70.8 重导 P-8，PROJECT.md「v70.8 基线前移清单」签字）：210 → 215——只有《城市》103 → 108，钢琴右手第 19–22、24 小节各多 1 处 stem×tie：
   换低音谱号那一列的和弦带源谱印出的提示记号（accShow，重导前不印），列变宽、按连音线导入的长弧多穿一根符干；页面不变时旧种子仍是 210。later 组，独立圆滑线（v71.0）归零 */
const GATE_W = 870;   /* v70.7 B 组（基石方案 §3.5 ③）：普查以编辑器固定版宽 870 为门（renderOffscreen pageW） */
/* v70.9 第 0 步 0b（规格 §3.12、D-31）：简谱 / 六线谱普查新组只降不升的上限（写法同 C17_MAX；值取 0b 在 J 段样本上的实测；a 期间不许升，b 清零后改成门；降了就把这里改小） */
const J_CAP = { J6: 656, J7: 193, T4: 7 };   /* 0b 实测（本机与模拟 CI 字体同值）：J6 tup×jnum 488 · tie×jnum 106 · artic×tie 42…；J7 lyr×jnum/x 101 · jnum×jnum/x 28…；T4 全在 tab_chord_marks */

const HELP = () => {
  window.SF_PLAYWAIT = false;
  try { localStorage.setItem('musetab-humanize', 'off'); } catch (_) {}
  window.__ld = s => { window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
    undoStack.length = 0; redoStack.length = 0; loadSong(JSON.parse(JSON.stringify(s)));
    sel = { mi: 0, row: (song.voxVoices || []).length ? 'vox' : 'tab', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; measureSel = null; blurSel = true; render(); return song.measures.length; };
  /* 离屏排一份（不经 census，直接拿 innerHTML）：geom＝是否开调试标记 */
  window.__off = (s, geom) => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
    window.__pyqGeom = !!geom; let h = null;
    try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, paperW: 870, crop: true }); h = svg.innerHTML; } finally { window.__pyqGeom = false; svg.remove(); }
    return h; };
  window.__strip = h => String(h).replace(/ data-g="[^"]*" data-gq="[^"]*"/g, '').replace(/ data-gnv="[^"]*"/g, '');   /* v70.9 第 0 步 0b：nav 子类标记 data-gnv 同属调试标记 */
};
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.vp || { width: 1440, height: 900 } });
  const pg = await ctx.newPage();
  await pg.addInitScript(HELP);
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.dismiss().catch(() => {}));
  let u = o.url || URL0; if (o.shell === 'classic') u = withQ(u, 'shell=classic');
  await pg.goto(u); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {} });
  return { ctx, pg, errs, close: () => ctx.close() };
}
const EV = (pg, fn, arg) => pg.evaluate(fn, arg).catch(e => ({ err: String(e.message || e).slice(0, 300) }));
const refUrl = () => {
  if (process.env.V697_REF) return toUrl(process.env.V697_REF);
  try { const t = path.join(os.tmpdir(), 'v697_ref_' + REF_COMMIT + '.html');
    if (!fs.existsSync(t) || fs.statSync(t).size < 1e5) fs.writeFileSync(t, execFileSync('git', ['-C', path.resolve(__dirname, '..', '..'), 'show', REF_COMMIT + ':muse-tab/index.html'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }));
    return 'file://' + t; } catch (_) { return null; }
};

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const allErrs = [];
  const SAMPLES = GC.allSamples();
  const LIB = SAMPLES.filter(s => s.kind === 'lib');
  try {
    /* ================= Z 调试标记零副作用 ================= */
    if (want('Z') || want('Z1')) {
      const A = await open(b);
      const P = await EV(A.pg, () => PRESETS.map((p, i) => ({ name: '预设' + i, song: p.make() })));
      const ALL = SAMPLES.map(s => ({ name: s.name, song: s.song })).concat(P);
      const offs = await EV(A.pg, L => L.map(s => ({ name: s.name, off: __off(s.song, false), on: __off(s.song, true) })), ALL);
      if (want('Z')) {
        const stripN = h => String(h).replace(/ data-g="[^"]*" data-gq="[^"]*"/g, '').replace(/ data-gnv="[^"]*"/g, '');   /* v70.9 第 0 步 0b（规格 §3.9 / D-31）：nav 子类 data-gnv 只在 GEOM_ON 打，同属调试标记一并抹掉 */
        const bad = offs.filter(x => !x.off || stripN(x.on) !== x.off).map(x => x.name);
        T(offs.length === ALL.length && !bad.length, 'Z2 调试标记开 / 关两次排版，抹掉 data-g / data-gq 后逐字节相同（' + ALL.length + ' 份：曲库 ' + LIB.length + ' · 压力 ' + SAMPLES.filter(s => s.kind === 'stress').length + ' · 预设 ' + (ALL.length - SAMPLES.length) + '）', bad.join('、') || ALL.length + ' / ' + ALL.length);
        const offTag = offs.filter(x => /data-g(q)?="/.test(x.off)).map(x => x.name);
        const jpOnly = offs.filter((x, i) => { const s = ALL[i].song; return !(s.voxNotations || []).some(n => n === 'staff' || n === 'bass' || n === 'alto'); });
        /* v70.7 B 组（§3.5 ⑦，有意迁移）：简谱行、六线谱行也打普查标记——纯简谱 / 六线谱谱面只许出现 GC.MARK ∪ 简谱类别（jnum…）∪ 六线谱类别（tfret / tharm / tstem / tbeam，data-gq 以 T 开头） */
        const JOK = new Set(GC.MARK.concat(GC.JINK, GC.TINK, ['tie', 'grace', 'trem']));
        /* v70.9 第 0 步 0b（规格 §3.12 ④，有意迁移）：六线谱首轨的文字和弦、房子 / 段落、速度也打 T 开头的标记 */
        const TMK = ['chord', 'nav', 'tempo'];
        const jpTag = jpOnly.filter(x => { const cs = (x.on.match(/ data-g="([^"]*)"/g) || []).map(t => t.slice(9, -1)), tq = (x.on.match(/ data-g="([^"]*)" data-gq="T/g) || []).map(t => t.slice(9, t.indexOf('"', 9)));
          return cs.some(c => !JOK.has(c)) || tq.some(c => !GC.TINK.includes(c) && !TMK.includes(c)); }).map(x => x.name);
        const nonLeaf = offs.filter(x => /<(g|title|svg|tspan)[^>]* data-g="/.test(x.on)).map(x => x.name);
        const nTag = offs.reduce((a, x) => a + ((x.on.match(/ data-g="/g) || []).length), 0);
        T(!offTag.length && !jpTag.length && !nonLeaf.length && nTag > 1000 && jpOnly.length >= 8,
          'Z3 关标记时谱面无 data-g；开时五线谱、简谱、六线谱行都标（v70.7；' + jpOnly.length + ' 份纯简谱 / 六线谱谱面只出现简谱 / 六线谱类别与共用记号类别）、只标叶子元素（不标 g / title / tspan）',
          J({ offTag, jpTag, nonLeaf, nTag }));
      }
      if (Z1_ASKED) console.log('ℹ️ Z1 已作废（v70.8 规格 §4.3）：零副作用由 Z2 / Z3、谱面由 B4 与 tv_v698nota 快照覆盖——不再跑');
      if (want('Z1')) {
        const RU = refUrl();
        if (!RU) console.log('⚠️ Z1 跳过：拿不到基线页（git show ' + REF_COMMIT + ' 失败；可设 env V697_REF）');
        else {
          const R = await open(b, { url: RU });
          const refs = await EV(R.pg, L => L.map(s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
            renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s.song))), target: svg, paperW: 870, crop: true }); const h = svg.innerHTML; svg.remove(); return h; }), ALL);
          const diff = offs.filter((x, i) => x.off !== refs[i]).map(x => x.name);
          T(Array.isArray(refs) && !diff.length, 'Z1a 关标记时 ' + ALL.length + ' 份样本的离屏谱面与基线 v69.6（' + REF_COMMIT + '）逐字节相同', diff.join('、') || ALL.length + ' / ' + ALL.length);
          const sw = LIB.find(s => s.id === SWAN).song;
          for (const shell of ['flow', 'classic']) {
            const X = await open(b, { url: RU, shell: shell === 'classic' ? 'classic' : null }), Y = await open(b, { shell: shell === 'classic' ? 'classic' : null });
            const hx = await EV(X.pg, s => { __ld(s); return document.getElementById('score').innerHTML; }, sw);
            const hy = await EV(Y.pg, s => { __ld(s); return document.getElementById('score').innerHTML; }, sw);
            T(typeof hx === 'string' && hx.length > 1000 && hx === hy, 'Z1b 编辑器 #score（' + shell + ' 外壳，天鹅之歌）关标记时与基线逐字节相同', (hx || '').length + ' / ' + (hy || '').length);
            allErrs.push(...X.errs, ...Y.errs); await X.close(); await Y.close();
          }
          allErrs.push(...R.errs); await R.close();
        }
      }
      allErrs.push(...A.errs); await A.close();
    }

    /* ================= G 普查（修前红） ================= */
    let R = null;
    if (want('G') || want('S') || want('B')) {
      const A = await open(b);
      R = await GC.census(A.pg, SAMPLES, { pageW: GATE_W });   /* v70.7 B 组（§3.5 ③）普查的门改到编辑器版宽 870（此前 paperW 870＝版宽 840） */
      allErrs.push(...A.errs); await A.close();
    }
    if (want('G') && R) {
      const G = GC.printReport(R);
      Object.values(G).forEach(g => {
        const cats = g.cats && Object.keys(g.cats).length ? '｜' + Object.entries(g.cats).sort((p, q) => q[1] - p[1]).map(([k, v]) => k + ' ' + v).join(' · ') : '';
        const ex = g.ex && g.ex.length ? '｜例：' + g.ex.slice(0, 2).join(' ／ ') : '';
        /* later 组（本版不修：圆滑线避让要等 T3 独立圆滑线字段）与参考度量只打印，不断言——A / B 两组修完后本套件应全绿。
           v70.4（基石方案 §3.2 F / E-1）C17 计入普查、只降不升：阈值取 v70.3 的计数 218（840 版宽，全部样本），独立圆滑线（v71.0）之后归零；v70.7 门改到 870 版宽（C17_MAX） */
        if (g.grp === 'J') return;   /* v70.7 简谱行各类在 J 段（opt.jp）单独统计 */
        if (g.id === 'C17') { T(g.n <= C17_MAX, 'C17 [later] ' + g.what + '：只降不升（≤' + C17_MAX + '）', g.n + ' 处' + cats + ex); return; }
        if (g.info || g.grp === 'later') { console.log('ℹ️ ' + g.id + ' [' + g.grp + '] ' + g.what + '：' + g.n + ' 处（不断言）' + cats + ex); return; }
        T(g.n === 0, g.id + ' [' + g.grp + '] ' + g.what + '：全部样本 0 处', g.n + ' 处' + cats + ex);
      });
    }

    /* ================= S 截图那一处：天鹅之歌第 3–4 小节 ================= */
    if (want('S') && R) {
      const sw = R.per.find(p => p.name.indexOf('天鹅之歌') >= 0);
      const inM = p => [2, 3].includes(p.mi) && (p.a.cls === 'ped' || p.b.cls === 'ped');
      const hit = sw ? sw.pairs.filter(inM) : null, near = sw ? sw.near.filter(inM) : null;
      T(!!sw && hit.length === 0, 'S1 天鹅之歌第 3–4 小节：Ped.____* 与右手下加线低音的符头 / 加线 / 符干不相交（几何）',
        sw ? hit.length + ' 处 ' + J(hit.slice(0, 3).map(p => p.cat + '@m' + p.m + ' ' + J(p.a.box) + '×' + J(p.b.box))) : '没有排出天鹅之歌');
      T(!!sw && near.length === 0, 'S2 天鹅之歌第 3–4 小节：Ped. 与音符墨迹净空 ≥1.5px（不贴着）',
        sw ? near.length + ' 处 ' + J(near.slice(0, 3).map(p => p.cat + '@m' + p.m)) : '');
    }

    /* ================= A 谱表上下方向的避让（A 组：踏板 / 力度 / 发夹 / cresc.·dim. / 标注 / 八度线 / 人声力度在上方） =================
       A1 普查里 A 组各类 0 处，且这几类文字 / 线条记号与音符墨迹的净空都 ≥1.5（贴近也算；发夹按外接框量贴近没有意义，不计）；
       A2 天鹅之歌：同一行的 Ped. 文字、延续线、* 同高（线 = 文字基线 −3、* 基线 = 线 +3.5，一行只有一个踏板高度）；
       A3 圣母颂 / 夏威夷骊歌第 1 页：踏板与音符墨迹 0 处、净空 ≥1.5；
       A4 人声行的力度画在谱表上方，不再把歌词推远（同一份谱去掉全部力度，歌词基线逐个相同）；
       A5 行距补空：把净空临时调到 18（记号挪得很远）、人声行歌词对音符净空调到 26，重排一遍补空后 A 组各类（含压到下一行 / 歌词 / 下一系统）与歌词 × 音符仍 0 处、确有补空；
       A6 只在真的相撞时才挪：关掉避让（window.__pyqAvOff）排出的谱面若 A 组 0 处、净空足，开避让后逐字节相同（全部样本里逐份比）。 */
    if (want('A')) {
      const A = await open(b);
      const AR = R || await GC.census(A.pg, SAMPLES, { pageW: GATE_W });
      await GC.inject(A.pg);
      const G = GC.groupCounts(AR);
      const aIds = ['C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C19', 'C26', 'M5'];   /* v70.8 审核修 engrave F1：C26 力度行同行横向相叠（从 C07 拆出） */
      const aBad = aIds.filter(k => G[k].n).map(k => k + ' ' + G[k].n);
      const AM = ['ped', 'dyn', 'dtext', 'tempo', 'expr', 'anno', 'ott'];
      const nearA = []; AR.per.forEach(p => p.near.forEach(x => { if (AM.includes(x.a.cls) || AM.includes(x.b.cls)) nearA.push(p.name + ' 第' + x.m + '小节 ' + x.cat); }));
      T(!aBad.length && !nearA.length, 'A1 A 组（踏板 / 力度 / 发夹 / cresc.·dim. / 标注 / 八度线 / 人声力度）全部样本 0 处，文字与线条记号对音符墨迹净空 ≥1.5',
        J({ cats: aBad, near: nearA.slice(0, 4), nNear: nearA.length }));
      /* A2 天鹅之歌踏板同高 */
      const sw = LIB.find(s => s.id === SWAN).song;
      const a2 = await EV(A.pg, s => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
        window.__pyqGeom = true;
        try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, paperW: 870, crop: true }); } finally { window.__pyqGeom = false; }
        const sBs = {}; [...svg.querySelectorAll('rect[data-row="vox"][data-staffb]')].forEach(r => { const v = r.getAttribute('data-vi'); (sBs[v] = sBs[v] || new Set()).add(+r.getAttribute('data-staffb')); });
        const rowOf = (vi, y) => [...(sBs[vi] || [])].reduce((b, v) => Math.abs(v + 20 - y) < Math.abs(b + 20 - y) ? v : b, -1e9);
        const rows = new Map(); let bad = [];
        svg.querySelectorAll('[data-g="ped"]').forEach(el => {
          const vi = el.getAttribute('data-gq').split(':')[0], tag = el.tagName.toLowerCase();
          const y = tag === 'line' ? +el.getAttribute('y1') : +el.getAttribute('y');
          const k = vi + '@' + rowOf(vi, y); let o = rows.get(k); if (!o) rows.set(k, o = { line: new Set(), ped: [], star: [] });
          if (tag === 'line') { o.line.add(+y.toFixed(1)); if (Math.abs(+el.getAttribute('y2') - y) > 0.01) bad.push('斜线 ' + k); }
          else if ((el.textContent || '').trim() === 'Ped.') o.ped.push(y); else o.star.push(y);
        });
        const out = []; rows.forEach((o, k) => {
          const L = [...o.line];
          if (L.length > 1) bad.push(k + ' 一行 ' + L.length + ' 个高度 ' + J(L));
          const ly = L[0];
          if (ly != null) { o.ped.forEach(y => { if (Math.abs(y - 3 - ly) > 0.06) bad.push(k + ' Ped.基线 ' + y + ' 线 ' + ly); });
            o.star.forEach(y => { if (Math.abs(y - 3.5 - ly) > 0.06) bad.push(k + ' * 基线 ' + y + ' 线 ' + ly); }); }
          out.push(k + ':' + L.join('/'));
        });
        svg.remove(); return { rows: out.length, bad, sample: out.slice(0, 4) };
        function J(x) { return JSON.stringify(x); }
      }, sw);
      T(!a2.err && a2.rows >= 6 && !a2.bad.length, 'A2 天鹅之歌：同一行的 Ped. 文字 / 延续线 / * 同高（线＝文字基线 −3、* 基线＝线 ＋3.5，一行一个踏板高度）', J(a2));
      /* A3 圣母颂 / 夏威夷骊歌第 1 页踏板（页高取同一次离屏排版的分页几何 geo.pgH） */
      const pgH = await EV(A.pg, s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
        const o = renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, paperW: 870, crop: true }); svg.remove(); return o.geo.pgH; }, LIB.find(s => /圣母颂/.test(s.name)).song);
      const p1 = AR.per.filter(p => /圣母颂|夏威夷骊歌/.test(p.name)).map(p => {
        const inP1 = x => x.a.box[1] < pgH;
        return { name: p.name, pgH, hit: p.pairs.filter(x => (x.a.cls === 'ped' || x.b.cls === 'ped') && inP1(x)).length, near: p.near.filter(x => (x.a.cls === 'ped' || x.b.cls === 'ped') && inP1(x)).length,
          peds: p.cnt.ped || 0 };
      });
      T(p1.length === 2 && p1.every(x => !x.hit && !x.near && x.peds > 0), 'A3 圣母颂 / 夏威夷骊歌第 1 页：踏板与音符墨迹 0 处、净空 ≥1.5', J(p1));
      /* A4 人声力度画在谱表上方、不把歌词推远 */
      const vs = SAMPLES.find(s => s.name === '压力·人声力度与歌词').song;
      const a4 = await EV(A.pg, s => {
        const one = so => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
          window.__pyqGeom = true; try { renderOffscreen({ song: migrate(so), target: svg, paperW: 870, crop: true }); } finally { window.__pyqGeom = false; }
          const sb = [...svg.querySelectorAll('rect[data-row="vox"][data-staffb]')].map(r => +r.getAttribute('data-staffb'));
          const lyr = [...svg.querySelectorAll('[data-g="lyr"]')].map(t => +(+t.getAttribute('y') - Math.max(...sb.filter(v => v <= +t.getAttribute('y')))).toFixed(2));
          const dyn = [...svg.querySelectorAll('[data-g="dyn"],[data-g="hairpin"]')].map(el => { const b = el.getBBox(), t = el.transform && el.transform.baseVal.consolidate(), m = t && t.matrix;   /* v70.7 力度＝Bravura 字形（transform 路径）：getBBox 是字形自身坐标，按 transform 换回谱面 */
            return +(m ? m.d * (b.y + b.height) + m.f : b.y + b.height).toFixed(1); });
          const top = Math.min(...sb);
          svg.remove(); return { lyr, dyn, sb: [...new Set(sb)], top };
        };
        const a = one(JSON.parse(JSON.stringify(s)));
        const s2 = JSON.parse(JSON.stringify(s)); s2.measures.forEach(m => m.voxes.forEach(cs => cs.forEach(c => { delete c.dyn; delete c.dynTo; })));
        const b2 = one(s2);
        return { same: JSON.stringify(a.lyr) === JSON.stringify(b2.lyr), nL: a.lyr.length, dynAbove: a.dyn.length > 0 && a.dyn.every(y => a.sb.some(sb => y < sb - 30 && y > sb - 80)), dyn: a.dyn, sb: a.sb };
      }, vs);
      T(!a4.err && a4.same && a4.nL > 20 && a4.dynAbove, 'A4 人声行的力度 / 发夹画在谱表上方（底在谱表顶线之上），歌词基线与去掉全部力度时逐个相同（不再把歌词推远）', J(a4));
      /* A5 补空重排：净空临时调到 18 */
      const PADS = SAMPLES.filter(s => /天鹅|圣母|夏威夷|压力·文字|压力·低音/.test(s.name));
      const a5 = await EV(A.pg, L => {
        const keep = AV_CLR, keepL = AV_LCLR, rc = window.renderCore; let n = 0; window.renderCore = function () { n++; return rc.apply(this, arguments); };
        const AMK = /^(ped|dyn|hairpin|dtext|tempo|expr|anno|ott)×|×(ped|dyn|hairpin|dtext|tempo|expr|anno|ott)$|^(lyr|lyrp|verse)×(acc|head|stem|flag|beam|ledger|rest|dot|tie)$/;
        try {
          AV_CLR = 18; AV_LCLR = 26;
          return L.map(s => { n = 0;
            const so = migrate(JSON.parse(JSON.stringify(s.song)));
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
            renderOffscreen({ song: so, target: svg, paperW: 870, crop: true }); svg.remove();
            const H = AV_HINT && AV_HINT.get(so), passes = n;
            const c = __gcRun({ name: s.name, song: s.song }, { paperW: 870 });
            const bad = c.pairs.filter(p => AMK.test(p.cat)).map(p => p.cat + '@' + p.m);
            const bPad = H ? [...H.values()].some(v => v.b.some(x => x > 0)) : false;
            return { name: s.name, passes, pads: H ? H.size : 0, bPad, bad };
          });
        } finally { AV_CLR = keep; AV_LCLR = keepL; window.renderCore = rc; }
      }, PADS.map(s => ({ name: s.name, song: s.song })));
      /* v70.9（规格 §7.4 表 1、§6.7 第 16 行；审核① C1-M1）：天际线（sky）下一次 render 至多 3 遍 renderCore（§2.4.4 AV_PASS 0..2，
         与 tv_v709eng V8a 同一上限）——遍数门 ≤3；「至少一份补空后 2 遍收敛」与「歌词行确有补空」不变 */
      T(Array.isArray(a5) && a5.every(x => !x.bad.length && x.passes <= 3) && a5.some(x => x.pads > 0 && x.passes === 2) && a5.some(x => x.bPad), 'A5 行距补空：净空临时调到 18（人声歌词对音符 26）时记号 / 歌词挪出原有行距 → 补空后重排（每份至多 3 遍、至少一份第二遍收敛、歌词行确有补空），A 组各类（含压到下一行 / 歌词 / 下一系统）与歌词 × 音符仍 0 处',
        J(a5));
      /* A6 只在真的相撞时才挪 */
      const ALL = SAMPLES.map(s => ({ name: s.name, song: s.song })).concat(await EV(A.pg, () => __gcPresets()));
      const a6 = await EV(A.pg, L => L.map(s => {
        const one = off => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
          window.__pyqAvOff = off; try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s.song))), target: svg, paperW: 870, crop: true }); return svg.innerHTML; } finally { window.__pyqAvOff = false; svg.remove(); } };
        const off = one(true), on = one(false);
        window.__pyqAvOff = true; let c; try { c = __gcRun({ name: s.name, song: s.song }, { paperW: 870, nearPad: 2.5 }); } finally { window.__pyqAvOff = false; }   /* 「干净」按 2.5 的贴近判（比避让的 1.5 宽一档：两套几何口径在 1.5 上下的临界样本不拿来比） */
        const AMK = /^(ped|dyn|hairpin|dtext|tempo|expr|anno|ott)×|×(ped|dyn|hairpin|dtext|tempo|expr|anno|ott)$/;
        const clean = !c.pairs.some(p => AMK.test(p.cat)) && !c.near.some(p => AMK.test(p.cat));   /* 这里贴近连发夹也算（按外接框，偏宽——宽了只会少比几份，不会放过挪动） */
        return { name: s.name, clean, same: off === on };
      }), ALL);
      const a6bad = Array.isArray(a6) ? a6.filter(x => x.clean && !x.same).map(x => x.name) : ['异常'];
      const a6clean = Array.isArray(a6) ? a6.filter(x => x.clean).length : 0, a6moved = Array.isArray(a6) ? a6.filter(x => !x.same).length : 0;
      T(Array.isArray(a6) && !a6bad.length && a6clean >= 15 && a6moved >= 8, 'A6 只在真的相撞时才挪：关避让时 A 组 0 处、净空 ≥2.5 的样本（' + a6clean + ' 份），开避让后谱面逐字节相同；有挪动的 ' + a6moved + ' 份都是关避让时有碰撞 / 贴近的',
        J({ bad: a6bad, clean: a6clean, moved: a6moved }));
      /* A7（验收 B1）和弦名框（纸色底 + 描边）算墨迹：人声力度 / 发夹 / 8va / [sim.] 在谱表上方时排到框外 ≥1.5px。
         样本：欢乐颂（教学对照谱，预设 #13）旋律第 1、5 小节首音加和弦名（mf、渐强 < 原压在框上）、每小节都加；压力·人声力度与和弦名（高音区 + 每小节和弦 + 力度 / 发夹 / cresc. / 8va / [sim.]）。
         断言：谱表上方记号 × 和弦名 0 处、贴近 0 处；力度类与和弦框横向重叠时力度底在框顶之上 ≥1.5（排在框上方，不落进框里） */
      const a7 = await EV(A.pg, L => {
        const P13 = mis => { const s = PRESETS[13].make(); const CH = ['C', 'G', 'Am', 'F', 'C', 'G', 'C', 'G'];
          s.measures.forEach((m, mi) => { const c = (m.voxes[0] || [])[0]; if (c && (!mis || mis.includes(mi))) c.chord = CH[mi % 8]; }); return s; };
        const S = [{ name: '预设13·第1、5小节和弦', song: P13([0, 4]) }, { name: '预设13·每小节和弦', song: P13(null) }].concat(L);
        const AVM = ['ped', 'dyn', 'hairpin', 'dtext', 'tempo', 'expr', 'anno', 'ott'];
        const isCh = x => (x.a.cls === 'chord') !== (x.b.cls === 'chord') && (AVM.includes(x.a.cls) || AVM.includes(x.b.cls));
        return S.map(s => {
          const c = __gcRun({ name: s.name, song: s.song }, { paperW: 870, keep: true });
          const items = window.__gcLast.items; if (window.__gcLast.host) window.__gcLast.host.remove(); window.__gcLast = null;
          const boxes = items.filter(it => it.cls === 'chord' && it.tag === 'rect').map(it => it.box);
          const dy = items.filter(it => ['dyn', 'hairpin', 'dtext'].includes(it.cls));
          const inBox = []; let pairsAbove = 0;
          dy.forEach(d => boxes.forEach(bx => { if (d.box[0] < bx[2] && d.box[2] > bx[0] && Math.abs((d.box[1] + d.box[3]) / 2 - (bx[1] + bx[3]) / 2) < 40) {
            pairsAbove++; if (!(d.box[3] <= bx[1] - 1.5)) inBox.push(d.cls + '@' + d.mi + ' ' + JSON.stringify([d.box[1], d.box[3]].map(v => +v.toFixed(1))) + '×' + JSON.stringify([bx[1], bx[3]].map(v => +v.toFixed(1)))); } }));
          return { name: s.name, hit: c.pairs.filter(isCh).map(x => x.cat + '@m' + x.m), near: c.near.filter(isCh).map(x => x.cat + '@m' + x.m), boxes: boxes.length, pairsAbove, inBox };
        });
      }, SAMPLES.filter(s => s.name === '压力·人声力度与和弦名').map(s => ({ name: s.name, song: s.song })));
      T(Array.isArray(a7) && a7.length === 3 && a7.every(x => !x.hit.length && !x.near.length && !x.inBox.length && x.boxes >= 2) && a7.every(x => x.pairsAbove > 0),
        'A7（验收 B1）和弦名框算墨迹：预设 #13 加和弦名（第 1、5 小节 / 每小节）、压力·人声力度与和弦名——谱表上方记号 × 和弦名框 0 处、净空 ≥1.5，力度 / 发夹排在框上方',
        J(a7));
      allErrs.push(...A.errs); await A.close();
    }
    /* ================= B 组（横向与符号细节）：本组类别逐类 0 处 + 收紧 + 简谱 / 六线谱逐字节不变 + 几何口径 =================
       （A / B 两组各在自己的段里加断言，互不改对方的段；G 段仍是全类别总闸） */
    if (want('B') && R) {
      const G = GC.groupCounts(R);
      const mine = Object.values(G).filter(g => g.grp === 'B' && !g.info);
      const bad = mine.filter(g => g.n).map(g => g.id + ' ' + g.n);
      T(mine.length >= 19 && !bad.length, 'B1 本组类别（' + mine.map(g => g.id).join(' ') + '）全部样本 0 处', bad.join('、') || mine.length + ' 类全 0');
      /* 收紧①：参考度量 M11（符杠组最短符干 <2.75 线距）打开为断言 */
      T(G.M11 && G.M11.n === 0, 'B2 符杠组符干不短于 2.75 线距（M11 打开为断言；stemLenSG 符杠组下限 3.0）', G.M11 ? G.M11.n + ' 处' : '无 M11');
      /* 收紧②：本组的记号（连音数字 / 弧、小节号、歌词段号）与墨迹净空 ≥1.5px（普查「贴近」也 0 处） */
      const nearB = Object.entries(R.near).filter(([k]) => /(^|×)(tup|mnum|verse)(×|$)/.test(k)).map(([k, v]) => k + ' ' + v.n);
      T(!nearB.length, 'B3 连音数字 / 弧、行首小节号、歌词段号与墨迹净空 ≥1.5px（贴近 0 处）', nearB.join('、') || '0');
      /* B4 简谱 / 六线谱谱面逐字节不变：不含五线谱声部、也不是联排五线谱的样本（曲库 / 压力 / 预设），离屏谱面与 v69.6 基线相同 */
      /* v70.7 基线前移②：v70.7 改了简谱 / 六线谱上的力度字形与谱面字体，B4 改比仓库内快照 fixtures/v707_off_snap.json 的 v697col 段（v70.7 集成页输出，见 v707_snap.js）；
         没有快照时才对 e8dc1c8 现场比（--write-snap707 重写快照） */
      const S7 = V7.WRITE ? null : V7.section('v697col');
      if (S7 || V7.WRITE) {
        const A = await open(b);
        const P = await EV(A.pg, () => PRESETS.map((p, i) => ({ name: '预设' + i, song: p.make() })));
        const ALL = SAMPLES.map(s => ({ name: s.name, song: s.song })).concat(Array.isArray(P) ? P : []);
        const JP = ALL.filter(x => !(x.song.voxNotations || []).some(n => n === 'staff' || n === 'bass' || n === 'alto') && !x.song.tabStaff);
        const now = await EV(A.pg, L => L.map(s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
          renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s.song))), target: svg, paperW: 870, crop: true }); const h = svg.innerHTML; svg.remove(); return h; }), JP);
        if (V7.WRITE && Array.isArray(now)) V7.save('v697col', Object.fromEntries(JP.map((x, i) => [x.name, V7.H1(now[i])])));
        else { const diff = Array.isArray(now) ? JP.filter((x, i) => V7.H1(now[i]) !== S7.h[x.name] && !(S7.h[x.name] != null && V7.excuse('v697col', x.name))).map(x => x.name) : ['运行失败'];
          T(JP.length >= 8 && JP.length === Object.keys(S7.h).length && !diff.length, 'B4 纯简谱 / 六线谱谱面（' + JP.length + ' 份，含预设）离屏输出与 v70.9 快照（' + V7.BASE + '，v709_off_snap.json）逐字节相同', diff.join('、') || JP.length + ' / ' + JP.length); }
        allErrs.push(...A.errs); await A.close();
      }
      const RU = S7 || V7.WRITE ? null : refUrl();
      if (S7 || V7.WRITE) {}
      else if (!RU) console.log('⚠️ B4 跳过：拿不到基线页（git show ' + REF_COMMIT + ' 失败；可设 env V697_REF）');
      else {
        const A = await open(b), X = await open(b, { url: RU });
        const P = await EV(A.pg, () => PRESETS.map((p, i) => ({ name: '预设' + i, song: p.make() })));
        const ALL = SAMPLES.map(s => ({ name: s.name, song: s.song })).concat(Array.isArray(P) ? P : []);
        const JP = ALL.filter(x => !(x.song.voxNotations || []).some(n => n === 'staff' || n === 'bass' || n === 'alto') && !x.song.tabStaff);
        const ren = L => L.map(s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
          renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s.song))), target: svg, paperW: 870, crop: true }); const h = svg.innerHTML; svg.remove(); return h; });
        const now = await EV(A.pg, ren, JP), ref = await EV(X.pg, ren, JP);
        const diff = Array.isArray(now) && Array.isArray(ref) ? JP.filter((x, i) => now[i] !== ref[i]).map(x => x.name) : ['运行失败'];
        T(JP.length >= 8 && !diff.length, 'B4 纯简谱 / 六线谱谱面（' + JP.length + ' 份，含预设）离屏输出与基线 v69.6（' + REF_COMMIT + '）逐字节相同', diff.join('、') || JP.length + ' / ' + JP.length);
        allErrs.push(...A.errs, ...X.errs); await A.close(); await X.close();
      }
      /* B5 几何口径（小样：五线谱人声两段词 + 同词简谱声部）：符干 3.5 / 朝下带符尾 3.75 线距、二度错位＝符头宽 − 0.25、
         五线谱段号「1.」右对齐在首字左缘外 ≥3px、简谱声部段号仍是「1」（不带点，逐字节旧写法）。
         v70.8 有意迁移（规格 §2.11 JP8 / §4.3）：简谱声部段号改同五线谱写法——「1.」「2.」、右对齐、与首字左缘净距 ≥2px（JP8 的门） */
      { const A = await open(b);
        const r = await EV(A.pg, () => {
          const V = (deg, dur, o) => Object.assign({ dur, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
          const row = () => [V(6, 4, { lyrics: ['Schmer', 'Weckt'] }), V(2, 8, { oct: 1, lyrics: ['zen,', 'mich.'] }), V(0, 8), V(1, 2, { adds: [{ deg: 2, acc: '', oct: 0 }], lyrics: ['la', 'lo'] })];
          const s = { v: 3, title: 'B5', key: 'C', beats: 4, unit: 4, tempo: 80, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['人声', '简谱'], voxNotations: ['staff', 'jianpu'], lyricLines: 2,
            measures: [{ tabs: [], voxes: [row(), row()] }, { tabs: [], voxes: [row(), row()] }] };
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
          window.__pyqGeom = true; try { renderOffscreen({ song: migrate(s), target: svg, paperW: 870, crop: true }); } finally { window.__pyqGeom = false; }
          const q = (g, k) => [...svg.querySelectorAll('[data-g="' + g + '"][data-gq="' + k + '"]')];
          const tr = el => { const m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\)/.exec(el.getAttribute('transform') || ''); return m ? [+m[1], +m[2]] : null; };
          const stemLen = k => { const st = q('stem', k)[0], hd = q('head', k).map(tr); if (!st || !hd.length) return null;
            const y1 = +st.getAttribute('y1'), y2 = +st.getAttribute('y2'), up = y2 < y1, hy = hd.map(h => h[1]);
            return +((up ? Math.min(...hy) - y2 : y2 - Math.max(...hy)) / 7.5).toFixed(2); };
          const hx = q('head', '0:0:3').map(tr).map(h => h[0]).sort((a, b) => a - b);
          /* v70.7（有意迁移）：简谱行也打普查标记——五线谱段号取声部 0（data-gq 0:…），简谱段号取声部 1 的 verse（此前按「没有 data-g 的段号」取） */
          const vs = [...svg.querySelectorAll('[data-g="verse"]')].filter(el => /^0:/.test(el.getAttribute('data-gq') || '')).map(el => ({ t: el.textContent, x: +el.getAttribute('x'), a: el.getAttribute('text-anchor'), y: +el.getAttribute('y') }));
          const ly0 = [...svg.querySelectorAll('[data-g="lyr"][data-gq="0:0:0"]')].map(el => { const b = el.getBBox(); return { x0: b.x, y: +el.getAttribute('y') }; });
          const jpV = [...svg.querySelectorAll('[data-g="verse"]')].filter(el => /^1:/.test(el.getAttribute('data-gq') || '')).map(el => el.textContent);
          const jpVG = [...svg.querySelectorAll('[data-g="verse"]')].filter(el => /^1:/.test(el.getAttribute('data-gq') || '')).map(el => { const b = el.getBBox(), l = [...svg.querySelectorAll('[data-g="lyr"][data-gq="1:0:0"]')].find(x => Math.abs(+x.getAttribute('y') - +el.getAttribute('y')) < 0.5); return { a: el.getAttribute('text-anchor'), gap: l ? +(l.getBBox().x - (b.x + b.width)).toFixed(2) : null }; });
          svg.remove();
          return { up4: stemLen('0:0:0'), dn8: stemLen('0:0:1'), dx: hx.length === 2 ? +(hx[1] - hx[0]).toFixed(2) : null, hw: +(smw('noteheadHalf') * 7.5).toFixed(2), vs, ly0, jpV, jpVG };
        });
        const gapOk = !r.err && r.vs.length === 2 && r.vs.every(v => { const l = r.ly0.find(x => Math.abs(x.y - v.y) < 0.5); return v.a === 'end' && /^\d\.$/.test(v.t) && l && l.x0 - v.x >= 3; });
        T(!r.err && Math.abs(r.up4 - 3.5) < 0.06 && Math.abs(r.dn8 - 3.75) < 0.06 && r.dx != null && Math.abs(r.dx - (r.hw - 0.25)) < 0.11 && gapOk && J(r.jpV) === J(['1.', '2.']) && r.jpVG.length === 2 && r.jpVG.every(v => v.a === 'end' && v.gap != null && v.gap >= 2),
          'B5 几何：四分朝上符干 3.5、朝下带符尾八分 3.75 线距；二度错位＝符头宽 − 0.25；五线谱段号「1.」「2.」右对齐、首字左缘外 ≥3px；简谱声部段号「1.」「2.」右对齐、与首字左缘净距 ≥2px（v70.8 JP8）',
          J(r.err ? r : { up4: r.up4, dn8: r.dn8, dx: r.dx, hw: r.hw, vs: r.vs.map(v => v.t + '@' + v.x.toFixed(1) + v.a), ly0: r.ly0.map(l => l.x0.toFixed(1)), jpV: r.jpV, jpVG: r.jpVG }));
        allErrs.push(...A.errs); await A.close();
      }
    }

    /* ================= E 编辑器抽查（两套外壳） ================= */
    if (want('E')) {
      const sw = LIB.find(s => s.id === SWAN).song;
      for (const shell of ['flow', 'classic']) {
        const A = await open(b, { shell: shell === 'classic' ? 'classic' : null });
        const sx = shell === 'classic' ? '（旧外壳）' : '（新外壳）';
        await GC.inject(A.pg);
        const r = await EV(A.pg, s => { __ld(s); window.__pyqGeom = true; render(); const out = __gcRun(null, { svg: '#score' }); window.__pyqGeom = false; render();
          return { n: out.nItems, ped: out.pairs.filter(p => p.a.cls === 'ped' || p.b.cls === 'ped').map(p => p.cat + '@m' + p.m), all: out.pairs.length, clean: !document.querySelector('#score [data-g]') }; }, sw);
        T(!r.err && r.n > 1000 && r.clean, 'E1 编辑器 #score 可普查' + sx + '：开标记 render() 后标记元素 > 1000，关标记重排后 #score 无 data-g', J({ n: r.n, clean: r.clean, err: r.err }));
        T(!r.err && r.ped.length === 0, 'E2 编辑器 #score' + sx + '天鹅之歌：踏板 Ped.____* × 音符墨迹 0 处', (r.ped || []).length + ' 处 ' + J((r.ped || []).slice(0, 4)) + '（全部类别对 ' + r.all + ' 处）');
        /* E3（验收 B1 复现路径）：欢乐颂（教学对照谱，预设 #13）旋律第 1、5 小节首音加和弦名 → #score 谱表上方记号 × 和弦名框 0 处、净空 ≥1.5 */
        const r3 = await EV(A.pg, () => { const s = PRESETS[13].make(); [0, 4].forEach(mi => { const c = (s.measures[mi].voxes[0] || [])[0]; if (c) c.chord = mi ? 'G' : 'C'; });
          __ld(s); window.__pyqGeom = true; render(); const out = __gcRun(null, { svg: '#score' }); window.__pyqGeom = false; render();
          const AVM = ['ped', 'dyn', 'hairpin', 'dtext', 'tempo', 'expr', 'anno', 'ott'];
          const isCh = x => (x.a.cls === 'chord') !== (x.b.cls === 'chord') && (AVM.includes(x.a.cls) || AVM.includes(x.b.cls));
          return { ch: out.cnt.chord || 0, dyn: (out.cnt.dyn || 0) + (out.cnt.hairpin || 0), hit: out.pairs.filter(isCh).map(p => p.cat + '@m' + p.m), near: out.near.filter(isCh).map(p => p.cat + '@m' + p.m) }; });
        T(!r3.err && r3.ch >= 4 && r3.dyn >= 2 && !r3.hit.length && !r3.near.length, 'E3 编辑器 #score' + sx + '欢乐颂（教学对照谱）第 1、5 小节加和弦名：力度 / 渐强 × 和弦名框 0 处、净空 ≥1.5', J(r3));
        allErrs.push(...A.errs); await A.close();
      }
    }
    /* ================= L 断行轻压（验收 L1） ================= */
    if (want('L')) {
      const ave = (LIB.find(s => s.id === AVE) || LIB.find(s => /圣母颂/.test(s.name))).song;
      for (const shell of ['flow', 'classic']) {
        const A = await open(b, { shell: shell === 'classic' ? 'classic' : null });
        const sx = shell === 'classic' ? '（旧外壳）' : '（新外壳）';
        await GC.inject(A.pg);
        const r = await EV(A.pg, s => {
          __ld(s);
          const availW = PAGE_W - 2 * MARGIN - STAFF_HEAD_W, pages = document.querySelectorAll('#score .pagebg').length;
          const sys = layoutSystems();
          let sq = 0; const bad = []; let pairs = 0;
          sys.forEach(sy => {
            const rg = sy.measures.reduce((a, lm) => a + (lm.ksBefore || 0) + measureLayout(song.measures[lm.mi]).rigid, 0) + (sy.ksEnd || 0);
            if (rg > availW + 0.5) sq++;
            sy.measures.forEach(lm => (song.measures[lm.mi].voxes || []).forEach((cs, vi) => {
              const P = staffColPlan(lm.mi, vi), xs = lm.L.voxes[vi] && lm.L.voxes[vi].xs; if (!P || !xs) return;
              for (let ci = 0; ci + 1 < cs.length; ci++) {
                const kA = (cs[ci].clef && ci > 0) ? 18 : 0, kB = cs[ci + 1].clef ? 18 : 0;
                const need = P[ci].R + kA + Math.max(0, P[ci + 1].L - kB) + 1.5, got = (xs[ci + 1] - kB) - (xs[ci] - kA);
                pairs++; if (got < need - 0.05) bad.push('m' + (lm.mi + 1) + ' v' + vi + ' c' + ci + ' ' + got.toFixed(2) + '<' + need.toFixed(2));
              }
            }));
          });
          window.__pyqGeom = true; render(); const c = __gcRun(null, { svg: '#score' }); window.__pyqGeom = false; render();
          const later = /^(stem|flag|head|tie)×(stem|flag|head|tie)$/;   /* C17 圆滑线穿中间音（later 组，本版不修）只打印 */
          return { pages, rows: sys.length, sq, pairs, bad: bad.slice(0, 6), nBad: bad.length,
            pairsC: c.pairs.filter(p => !(later.test(p.cat) && /tie/.test(p.cat))).map(p => p.cat + '@m' + p.m).slice(0, 8),
            nearC: c.near.filter(p => p.a.cls !== 'hairpin' && p.b.cls !== 'hairpin').map(p => p.cat + '@m' + p.m).slice(0, 8) };
        }, ave);
        /* 旧外壳纸面窄（行宽 564，三个版本都是 17 行 9 页、没有要轻压的行）：只打印，几何两项照样断言 */
        /* v69.8 迁移（C 组 E5 首行声部名）：曲库重建后 rowNames:1，首系统左缘按需加宽写全称「Singstimme / Pianoforte」，首行可用宽变窄 → 13→14 行；
           页数仍 ≤7（L2 页数不多于基线照样断言） */
        if (shell === 'flow') T(!r.err && r.pages <= 7 && r.rows === 14 && r.sq >= 1, 'L1a 编辑器' + sx + '圣母颂：刚杆超行宽 ≤2% 的行轻压弹性空白 → 14 行 ≤7 页（v69.8 首行声部名 13→14 行；合并版 15 行 8 页；v69.6 13 行 7 页）', J({ pages: r.pages, rows: r.rows, sq: r.sq, err: r.err }));
        else console.log('ℹ️ L1a 编辑器' + sx + '圣母颂（不断言）：' + J({ pages: r.pages, rows: r.rows, sq: r.sq }));
        T(!r.err && r.pairs > 500 && !r.nBad, 'L1b 编辑器' + sx + '圣母颂全部行：五线谱声部相邻两列墨迹（临时记号栈 / 错位符头 / 加线 / 附点 / 符干）净距仍 ≥1.5（B 组净距没被压穿）', J({ pairs: r.pairs, nBad: r.nBad, bad: r.bad }));
        T(!r.err && !r.pairsC.length && !r.nearC.length, 'L1c 编辑器' + sx + '圣母颂 #score 普查：记号 / 墨迹相交 0 处（圆滑线 C17 不计）、记号对墨迹净空 ≥1.5', J({ pairs: r.pairsC, near: r.nearC }));
        allErrs.push(...A.errs); await A.close();
      }
      /* L2 曲库 10 首：编辑器（新外壳）页数不多于 v69.6 */
      /* v70.0 C 有意迁移：种子里另有官方示例 lib-ex-* / 手工录入 lib-pd-*（共 29 份）——本条只比曲库 10 首（lib-os-*）；新条目的碰撞普查照样在上面 G / A / B 段 */
      const LIBO = LIB.filter(s => /^lib-os-/.test(s.id));
      const RU = refUrl();
      if (!RU) console.log('⚠️ L2 跳过：拿不到基线页（可设 env V697_REF）');
      else {
        const cnt = async (u, shell) => { const X = await open(b, { url: u, shell }); const out = [];
          for (const s of LIBO) out.push(await EV(X.pg, so => { __ld(so); return document.querySelectorAll('#score .pagebg').length; }, s.song));
          allErrs.push(...X.errs); await X.close(); return out; };
        const now = await cnt(URL0), ref = await cnt(RU);
        /* v69.8 集成迁移：曲库重建后带歌词音节 col.syl——A 组按规格 §3.1 给带连字符的音节右侧多留 LYR_HY（6px）保证连字符空隙。
           夏威夷骊歌（23 小节、四个有词声部）在 DejaVu Sans 一类宽字体下（CI 的 ubuntu 字体）因此多出一个只有 1 小节的末行（7→8 页；断行 DP 末行不计代价的老规则），
           本机 Inter 字体下仍 7 页。规格 §3.8 / §8 允许曲库页数 ±1、要求有意迁移写明：这里只给夏威夷骊歌 +1 页，且必须证明多出的页只来自连字符占位——
           同一首去掉 col.syl 后页数不多于基线（首行声部名续行不再缩进，不贡献页数，见 tv_v698int I6）；其余 9 首照旧不多于基线 */
        const SYL_OK = ['lib-os-lc6650166'];
        const noSyl = await (async () => { const X = await open(b, { url: URL0 }); const out = [];
          for (const s of LIBO) out.push(SYL_OK.includes(s.id) ? await EV(X.pg, so => { so = JSON.parse(JSON.stringify(so)); so.measures.forEach(m => (m.voxes || []).forEach(r => (r || []).forEach(c => { if (c) delete c.syl; })));
            __ld(so); return document.querySelectorAll('#score .pagebg').length; }, s.song) : null);
          allErrs.push(...X.errs); await X.close(); return out; })();
        const rows = LIBO.map((s, i) => s.name.replace(/（.*/, '') + ' ' + ref[i] + '→' + now[i] + (noSyl[i] != null ? '（去掉 syl ' + noSyl[i] + '）' : ''));
        const worse = LIBO.filter((s, i) => !(now[i] <= ref[i] || (SYL_OK.includes(s.id) && now[i] <= ref[i] + 1 && noSyl[i] <= ref[i]))).map(s => s.name);
        T(LIBO.length === 10 && !worse.length, 'L2 曲库 10 首编辑器（默认新外壳）页数不多于 v69.6（' + REF_COMMIT + '）；夏威夷骊歌允许 +1 且去掉连字符音节后不多于基线（v69.8 有意迁移）', rows.join('；') + (worse.length ? '｜多了：' + worse.join('、') : ''));
        /* 旧外壳（兜底，纸面窄）只打印：合并版起城市 12→13 页（自然宽 +5% 后断行代价变了，不是刚杆放不下，轻压管不到） */
        const nowC = await cnt(URL0, 'classic'), refC = await cnt(RU, 'classic');
        console.log('ℹ️ L2 旧外壳页数（不断言）：' + LIBO.map((s, i) => s.name.replace(/（.*/, '') + ' ' + refC[i] + '→' + nowC[i]).join('；'));
      }
    }

    /* ================= W 版面组量尺（v70.4 基石方案 §3.2 F：只改测试和报告，不改谱面；v70.7 起以 870 为门） =================
       W1 碰撞普查加跑编辑器版宽 870（离屏 paperW 900 → 版宽 870），与 840（paperW 870，G 段的门）并列报告——不设门；
       W2 曲库 10 首（lib-os-*）在编辑器版宽 870 下的总页数、系统数、单小节系统数、非末页排满率（每页最后一个系统底到页内容区顶 ÷ 内容区高，内容区＝页高减上 44 下 22）——打进 CI 日志追踪；
          v70.9 第 0 步起统计由 geom_census.layoutStats 出（A6 / A8–A10 共用量尺），本版新旧两种排满率并列打印（新＝A6：(本页末系统框底 − 内容顶) ÷ (内容底 − 内容顶)，读 vstat.pgBox）；
       W3 版宽 ±3%（844 / 870 / 896）稳定性：逐首页数、系统数与变化量，标出超过 §1.1 口径（页数变化 >1 或系统数变化 >10%）的——v70.7 起设门（W3a/b/c，见下）；
       W0 pageW 870 排出的版宽恰是 870。 */
    /* ================= J 普查扩面（v70.7 B 组，基石方案 §3.5 ⑦：geomTag 扩到简谱行，对照谱 Ped. / 8vb 纳入避让；先报告，已修的进门） =================
       样本：标准样本（曲库 / 压力 / 预设）＋曲库 10 首切到简谱＋对照谱压力小样 2 份（GC.jpStressSamples，五线谱＋谱表下简谱行、低音加线、每小节踏板、8vb）。
       J0 简谱行打上了标记（jnum / jmark / jdash / jbeam 都出现）；J1 / J2 / J4 只报告（各类计数与例子，见 geom_census J 组）；
       v70.9 第 0 步 0b：样本加 EXAMPLES 16–20、fn_key（简 / 五）、fn_audit_chord / func、§3.12 的 b 夹具 12 份；新组 J6（简谱弧）/ J7（简谱跨行）/ T4（六线谱文字和弦 × 记号带）
       只降不升（J_CAP），度量 M14–M20 只报告（规格 §3.12）；
       J3 对照谱谱表下 Ped. / 8vb × 简谱墨迹：普查 0 处、净空 ≥1.5（贴近 0）；J3b 同一判据不靠标记（DOM 几何：Ped. / 8vb 元素框外扩 1.5 × 单个数字的 <text> 字墨框）——修前 87e842b 上红。 */
    if (want('J')) {
      const A = await open(b);
      const toJp = s => { const c = JSON.parse(JSON.stringify(s)); c.voxNotations = (c.voxNotations || []).map(() => null); delete c.voxDual; delete c.voxClefOct; return c; };
      const JS = GC.jpStressSamples();
      /* v70.9 第 0 步 0b（规格 §3.12「样本」）：再加 EXAMPLES 16–20（0–15＝预设，census 已含）、fn_key（简 / 五）、fn_audit_chord / fn_audit_func、
         §3.12 列的 b 夹具 12 份（tests/fixtures/notation/，gen.js 生成；fn_upper_band 两个 case） */
      const EX5 = await EV(A.pg, () => EXAMPLES.slice(16).map((p, i) => ({ name: 'EX' + (16 + i) + '·' + p.name, song: p.make() })));
      const NOTA = path.join(__dirname, 'fixtures', 'notation'), rdJ = f => JSON.parse(fs.readFileSync(path.join(NOTA, f + '.json'), 'utf8'));
      const FK = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'v708', 'fn_key.json'), 'utf8')).cases[0].song;
      const FX = [{ name: 'fn_key（简）', song: FK }, { name: 'fn_key（五）', song: Object.assign(JSON.parse(JSON.stringify(FK)), { voxNotations: ['staff'] }) },
        { name: 'fn_audit_chord', song: rdJ('fn_audit_chord') }, { name: 'fn_audit_func', song: rdJ('fn_audit_func') }]
        .concat(['jp_arc_clear', 'jp_hairpin', 'jp_dots', 'jp_double_dot', 'jp_rest_compound', 'jp_choir_bracket', 'jp_anno_up', 'jp_plain_rows', 'fn_staff_high', 'tab_chord_marks', 'jp_dense_diag'].map(f => ({ name: f, song: rdJ(f) })))
        .concat(rdJ('fn_upper_band').cases.map(c => ({ name: 'fn_upper_band#' + c.id, song: c.song })))
        .map(x => Object.assign(x, { kind: 'jpfx' }));
      const SJ = SAMPLES.concat(LIB.filter(s => /^lib-os-/.test(s.id)).map(s => ({ name: s.name.replace(/（.*/, '') + '（切简谱）', song: toJp(s.song), kind: 'libjp' })), JS,
        (Array.isArray(EX5) ? EX5 : []).map(x => Object.assign(x, { kind: 'ex' })), FX);
      let RJ = null; try { RJ = await GC.census(A.pg, SJ, { pageW: GATE_W, jp: true }); } catch (e) { T(false, 'J 普查运行失败', String(e.message || e).slice(0, 300)); }
      if (RJ) {
        const G = GC.groupCounts(RJ), JS3 = RJ.per.filter(p => /^压力·对照谱/.test(p.name));
        const nT = await EV(A.pg, L => L.map(s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); window.__pyqGeom = true;
          try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, pageW: 870, paperW: 900, crop: true }); } finally { window.__pyqGeom = false; }
          const n = k => svg.querySelectorAll('[data-g="' + k + '"]').length, o = { jnum: n('jnum'), jmark: n('jmark'), jdash: n('jdash'), jbeam: n('jbeam') }; svg.remove(); return o; }), SJ.filter(s => s.kind === 'libjp').map(s => s.song));
        const tot = Array.isArray(nT) ? nT.reduce((a, o) => { for (const k in o) a[k] = (a[k] || 0) + o[k]; return a; }, {}) : {};
        const tT = await EV(A.pg, L => L.reduce((o, s) => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); window.__pyqGeom = true;
          try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, pageW: 870, paperW: 900, crop: true }); } finally { window.__pyqGeom = false; }
          ['tfret', 'tharm', 'tstem', 'tbeam'].forEach(k => { o[k] = (o[k] || 0) + svg.querySelectorAll('[data-g="' + k + '"][data-gq^="T"]').length; }); svg.remove(); return o; }, {}), SJ.filter(s => (s.song.tabVoices || []).length).map(s => s.song));
        T(tot.jnum > 500 && tot.jmark > 50 && tot.jdash > 10 && tot.jbeam > 50 && tT && tT.tfret > 100 && tT.tstem > 50 && tT.tbeam > 20,
          'J0 简谱行 / 六线谱行打上普查标记（曲库 10 首切简谱：数字 / 八度点·附点 / 增时线 / 成组减时线；带六线谱的样本：品位 / 符干 / 符杠）', J({ jp: tot, tab: tT }));
        ['J1', 'J2', 'J4', 'T1', 'T2', 'T3'].forEach(k => { const g = G[k]; console.log('ℹ️ ' + k + ' [J，先报告] ' + g.what + '：' + g.n + ' 处' + (g.n ? '｜' + Object.entries(g.cats).sort((p, q) => q[1] - p[1]).slice(0, 8).map(([c, v]) => c + ' ' + v).join(' · ') + '｜例：' + g.ex.slice(0, 3).join(' ／ ') : '')); });
        /* v70.9 第 0 步 0b（规格 §3.12、D-31）：新组 J6 / J7 / T4 只降不升（J_CAP，值取第 0 步实测；a 期间不许升，b 清零后改成门）；度量 M14–M20 只报告 */
        ['J6', 'J7', 'T4'].forEach(k => { const g = G[k];
          T(g.n <= J_CAP[k], k + ' [J，只降不升 ≤' + J_CAP[k] + '] ' + g.what, g.n + ' 处' + (g.n ? '｜' + Object.entries(g.cats).sort((p, q) => q[1] - p[1]).slice(0, 8).map(([c, v]) => c + ' ' + v).join(' · ') + '｜例：' + g.ex.slice(0, 2).join(' ／ ') : '')); });
        /* 第 0 步验收第 1 轮 F4：J_CAP 取的是本机实测、没有余量，CI（Chrome 149）没验过——套件绿时 run_all 也回显这一行（同「快照放行 / 现场重生」），推送后从 CI 日志读 CI 实测值；
           只差在浏览器时按 CI 实测签字调整 J_CAP（PROJECT.md v70.9 清单记原因），不在本机值上悄悄放宽 */
        console.log('ℹ️ J_CAP 实测（只降不升）：' + ['J6', 'J7', 'T4'].map(k => k + ' ' + G[k].n + '／上限 ' + J_CAP[k]).join(' · ') + ' · 浏览器 ' + (V7.SS.browser() || '?'));
        ['M14', 'M15', 'M16', 'M17', 'M18', 'M19', 'M20'].forEach(k => { const g = G[k];
          let more = '';
          if (k === 'M15') { const bySub = {}; RJ.per.forEach(p => (p.metrics.chordClr || []).forEach(x => { const sb = String(x.v).split(' ')[0]; bySub[sb] = (bySub[sb] || 0) + 1; })); more = '｜按子类 ' + (Object.entries(bySub).map(([a, v]) => a + ' ' + v).join(' · ') || '—'); }
          if (k === 'M20') { const li = RJ.met.lyrInk || { n: 0 }; more = '｜字墨中心 >0.5px（只报告）' + li.n + ' 个'; }
          console.log('ℹ️ ' + k + ' [J，0b 只报告] ' + g.what + '：' + g.n + ' 处' + more + (g.n ? '｜例：' + g.ex.slice(0, 2).join(' ／ ') : '')); });
        /* v70.7 审核修：「跳音 × 八度点」先报告不设门（JP2 跳音换楔形顺延 v70.8，见 PROJECT.md §9.0）。
           v70.8 有意迁移（规格 §2.9 / §4.3）：JP2 跳音改 SMuFL 楔、判据改为「不是圆点且与同列八度点纵距 ≥4」后进门（J5，曲库 10 首切简谱＋压力样本 0 处） */
        { const g = G.M13; T(g.n === 0, 'J5 M13 ' + g.what + '：0 处', g.n + ' 处' + (g.n ? '｜例：' + g.ex.slice(0, 3).join(' ／ ') : '')); }
        const nearJ3 = []; RJ.per.forEach(p => p.near.forEach(x => { const c = x.cat.replace(/^J\//, '').split('×'); if (['ped', 'ott'].includes(c[0]) && GC.JINK.includes(c[1])) nearJ3.push(p.name + ' 第' + x.m + '小节 ' + x.cat); }));
        const pd = JS3.map(p => p.nItems);
        T(G.J3.n === 0 && !nearJ3.length && JS3.length === 2 && pd.every(n => n > 50), 'J3 对照谱谱表下 Ped. / 8vb × 简谱行（数字 / 八度点 / 减时线…）：' + RJ.per.length + ' 份 0 处、净空 ≥1.5',
          J({ n: G.J3.n, ex: G.J3.ex.slice(0, 3), near: nearJ3.slice(0, 4), items: pd }));
      }
      /* J3b 不靠普查标记的同一判据：Ped. / 8vb（五线谱行一直带 data-g）× 单个数字 <text> 的字墨框（canvas measureText） */
      const J3b = await EV(A.pg, L => L.map(s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); window.__pyqGeom = true;
        try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s.song))), target: svg, pageW: 870, paperW: 900, crop: true }); } finally { window.__pyqGeom = false; }
        const vb = svg.viewBox.baseVal; svg.setAttribute('width', vb.width); svg.setAttribute('height', vb.height);
        const box = el => { const b = el.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; };
        const cv = document.createElement('canvas').getContext('2d');
        const tb = el => { const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize) || 10; cv.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + (fs * 16) + 'px ' + cs.fontFamily; cv.textAlign = 'center'; cv.textBaseline = 'alphabetic';
          const m = cv.measureText(el.textContent), x = +el.getAttribute('x'), y = +el.getAttribute('y'), a = cs.textAnchor;
          const dx = a === 'middle' ? 0 : a === 'end' ? -m.width / 32 : m.width / 32;
          return [x + dx - m.actualBoundingBoxLeft / 16, y - m.actualBoundingBoxAscent / 16, x + dx + m.actualBoundingBoxRight / 16, y + m.actualBoundingBoxDescent / 16]; };
        const mk = [...svg.querySelectorAll('[data-g="ped"],[data-g="ott"]')].filter(e => { try { const b = e.getBBox(); return b.width > 0 || b.height > 0; } catch (_) { return false; } }).map(box);
        const dg = [...svg.querySelectorAll('text')].filter(e => /^[0-7]$/.test((e.textContent || '').trim()) && !e.closest('[data-g="mnum"]') && e.getAttribute('data-g') !== 'mnum' && e.getAttribute('data-g') !== 'fing' && e.getAttribute('data-g') !== 'tup').map(tb);
        let hit = 0; const P = 1.5;
        mk.forEach(m => dg.forEach(d => { if (m[0] - P < d[2] && m[2] + P > d[0] && m[1] - P < d[3] && m[3] + P > d[1]) hit++; }));
        svg.remove(); return { name: s.name, marks: mk.length, digits: dg.length, hit }; }), GC.jpStressSamples().map(s => ({ name: s.name, song: s.song })));
      T(Array.isArray(J3b) && J3b.every(x => x.marks > 5 && x.digits > 20 && x.hit === 0), 'J3b 对照谱压力小样：Ped. / 8vb 元素框（外扩 1.5）与简谱数字字墨框不相交（DOM 几何，不靠简谱标记；87e842b 上红）', J(J3b));
      allErrs.push(...A.errs); await A.close();
    }

    if (want('W')) {
      const A = await open(b);
      const R870 = R || await GC.census(A.pg, SAMPLES, { pageW: GATE_W }), R840 = await GC.census(A.pg, SAMPLES, { pageW: 840 });
      const G1 = GC.groupCounts(R840), G2 = GC.groupCounts(R870);
      console.log('—— W1 碰撞普查两种版宽并列（' + R870.per.length + ' 份样本；870＝编辑器版宽〔v70.7 起 G 段的门〕· 840＝v70.6 及以前的门〔只报告〕）');
      Object.keys(G1).forEach(k => { const a = G1[k], c = G2[k]; if (!a.n && !c.n) return;
        console.log('   ' + k + ' [' + a.grp + '] 840：' + a.n + ' · 870：' + c.n + (c.cats && Object.keys(c.cats).length ? '（870：' + Object.entries(c.cats).sort((p, q) => q[1] - p[1]).map(([x, v]) => x + ' ' + v).join(' · ') + '）' : '') + (c.ex && c.ex.length && c.n ? '  例：' + c.ex.slice(0, 2).join(' ／ ') : '')); });
      console.log('   其余各类两种版宽都是 0（' + Object.keys(G1).filter(k => !G1[k].n && !G2[k].n).join(' ') + '）');
      const LIBO = LIB.filter(s => /^lib-os-/.test(s.id));
      const PWS = [844, 870, 896];   /* v70.7 起直接给版宽（renderOffscreen pageW；此前 paperW 874 / 900 / 926） */
      /* v70.9 第 0 步 0b（规格 §8.3 0b 第 2 项）：版面统计抽进 geom_census.layoutStats（A6 / A8–A10 的共用量尺，读离屏返回值的 vstat；没有 vstat 的页按 PG_PAD_BOT 回落并注明）。
         W2 本版新旧排满率并列打印（旧＝内容区页高减上 44 下 22、量到本页最低系统底；新＝A6 口径 vstat.pgBox），下一版删旧口径。
         v70.9a 撑满（vjust）合入后，A6 自然排满率按规格量 vjust＝0 的排版（layoutStats nat）：撑满后的非末页排满率按构造≈1，不再是自然排满率；页数 / 系统数撑满前后相同，W0 / W3 不受影响 */
      const ST = await GC.layoutStats(A.pg, LIBO, { pageW: PWS, nat: true }).catch(e => ({ err: String(e && e.message || e).slice(0, 300) }));
      if (!Array.isArray(ST)) T(false, 'W2 版面统计运行失败', J(ST));
      else {
        const f2 = v => v.toFixed(2), mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
        const E = ST.map(x => x.o[870]), allF = [].concat(...E.map(e => e.fills)), allN = [].concat(...E.map(e => e.fill));
        const rng = a => a.length ? f2(Math.min(...a)) + '–' + f2(Math.max(...a)) + '（均值 ' + f2(mean(a)) + '）' : '—';
        console.log('—— W2 曲库 10 首 · 编辑器版宽 ' + (E[0] && E[0].w) + '：总页数 ' + E.reduce((a, e) => a + e.pages, 0) + '、系统数 ' + E.reduce((a, e) => a + e.sys, 0) + '、单小节系统 ' + E.reduce((a, e) => a + e.one, 0)
          + '、非末页排满率 旧口径（上 44 下 22）' + rng(allF) + ' ｜ 新口径（A6，' + (E.every(e => e.vstat) ? 'vstat.pgBox' : '页面没有 vstat，内容顶＝本页首系统 y0、内容底按 PG_PAD_BOT 22 回落') + '）' + rng(allN)
          + '，<0.65 的页 ' + allN.filter(v => v < 0.65).length + '/' + allN.length);
        ST.forEach((x, i) => { const e = E[i]; console.log('   ' + x.name.replace(/（.*/, '').padEnd(6, '　') + ' ' + e.pages + ' 页 · ' + e.sys + ' 系统（单小节 ' + e.one + (e.a8 && e.a8.one.some(o => o.exempt) ? '，豁免 ' + e.a8.one.filter(o => o.exempt).length : '') + '）· 非末页排满率 旧 ' + (e.fills.length ? e.fills.map(f2).join(' ') : '—')
          + ' ｜ 新 ' + (e.fill.length ? e.fill.map(f2).join(' ') : '—') + (e.low65.length ? '（<0.65：第 ' + e.low65.join('、') + ' 页）' : '') + (e.a9 && e.a9.orphan ? ' · 末行孤小节（' + e.a9.why + '）' : '') + (e.a10 ? ' · 末页孤小节' : '')); });
        T(E.every(e => e.pageW === 870 && e.w === 870), 'W0 pageW 870 离屏排出的版宽就是 870（§3.5 ③ paperW 语义统一）', E.map(e => e.pageW + '/' + e.w).join(' '));
        /* W3 版宽 ±3% 稳定性（v70.7 起是门）：§1.1 口径＝页数变化 ≤1、系统数变化 ≤10%。
           根因与修法见 index.html「v70.7 B 组（基石方案 §3.5 ④）版宽断崖」：圣母颂（轻压上限 2% → 6%）修到口径内；侏儒 / 天鹅之歌的页数断崖是「行高固定像素、页高随版宽同比」
           的离散结果，固定像素的容差只能平移断崖（实测 PG_SQZ），留给 v70.9 竖向排版；6–8 个系统的短曲差 1 行即超 10%。
           门：W3a 已在口径内的曲目不许退出口径；W3b 不在口径内的只降不升（页数 / 系统数最大变化不超过 W3_CAP，降了就把这里改小）；W3c 圣母颂在口径内（修前系统数 14%）。 */
        /* v70.7 集成（基线前移②）：天鹅之歌 [4, 2] → [5, 4]。B 组的 [4, 2] 是在本机 Inter 字体下量的；字体内嵌后本机＝CI（DejaVu 度量），
           v707-B 单独在去掉 Inter 的字体环境（模拟 CI）下同样是 844 / 870 / 896＝12 / 7 / 7 页、23 / 19 / 19 系统——不是集成引入的退化，按新的确定环境重定上限 */
        /* v70.8 集成（基线前移，曲库按 v70.8 重导 P-8，PROJECT.md「v70.8 基线前移清单」签字）：侏儒 [5, 5] → [7, 8]——重导后（提示记号 accShow 37 处、发夹回原列 dyn2 7 处）
           844 / 870 两档不变（28 / 27 页、56 / 57 系统），896 由 22 页 / 52 系统变 20 页 / 49 系统：断崖平移到另一侧（旧种子在 880 / 890 / 896 / 910 依次 26 / 23 / 22 / 21 页，
           新种子 27 / 23 / 20 / 21 页），不是变差；版宽断崖仍留 v70.9 竖向排版。天鹅之歌重导后 4 / 1（上限 5 / 4 不收紧：页数断崖离 844 太近，CI 浏览器亚像素差可能翻一页） */
        /* v70.9a 第 3 次集成（规格 docs/spec-2026-12-v709.md §1.1 A11、§6.7 第 13 行、§7.4「W3_CAP 重算只降」，PROJECT.md「v70.9 基线前移清单」签字）：竖向排版＋分页断行后重测
           844 / 870 / 896（本机与模拟 CI 字体同值）——夏威夷骊歌 5 / 4 / 4 页、8 / 8 / 7 系统 [1, 1] 不变；侏儒 15 / 15 / 13 页、56 / 57 / 49 系统 [7, 8] → [2, 8]；
           土拨鼠 2 / 2 / 2 页、7 / 7 / 6 系统 [1, 1] → [0, 1]；铁匠 2 / 2 / 2 页、6 / 6 / 6 系统回到口径内，删条目（±3px 扫描 21 个版宽都是 2 页 / 6 系统，由 W3a 守）；
           天鹅之歌 6 / 6 / 5 页、21 / 20 / 19 系统已在口径内，但 ±3px 扫描里 870 档的 6 页 / 20 系统只占 870–871 两个像素（867–869、872–873 是 5 页 / 19 系统）、
           844 档 841 / 842 / 847 是 22–23 系统——CI 浏览器亚像素差可能翻出口径，按扫描最坏组合 [5, 4] → [1, 4]（只降）。其余 5 首在口径内、±3px 内不出口径 */
        const W3_CAP = { '夏威夷骊歌': [1, 1], '侏儒': [2, 8], '土拨鼠': [0, 1], '天鹅之歌': [1, 4] };
        const flag = [], bad = [], rows3 = {};
        console.log('—— W3 版宽 ±3% 稳定性（844 / 870 / 896；§1.1 口径：页数变化 ≤1、系统数变化 ≤10%）');
        ST.forEach(x => { const [a, m, c] = PWS.map(pw => x.o[pw]), dp = Math.max(Math.abs(a.pages - m.pages), Math.abs(c.pages - m.pages)), dn = Math.max(Math.abs(a.sys - m.sys), Math.abs(c.sys - m.sys)), ds = dn / m.sys;
          const nm = x.name.replace(/（.*/, ''), out = dp > 1 || ds > 0.1; rows3[nm] = { dp, dn, ds: +ds.toFixed(3) }; if (out) flag.push(nm);
          const cap = W3_CAP[nm]; if (out && !(cap && dp <= cap[0] && dn <= cap[1])) bad.push(nm + ' 页 ' + dp + ' / 系统 ' + dn + (cap ? '（上限 ' + cap.join(' / ') + '）' : '（不在名单，应在口径内）'));
          console.log('   ' + (out ? '✗ ' : '· ') + nm.padEnd(6, '　') + ' 页 ' + a.pages + ' / ' + m.pages + ' / ' + c.pages + ' · 系统 ' + a.sys + ' / ' + m.sys + ' / ' + c.sys + '（最大变化 页 ' + dp + '、系统 ' + Math.round(ds * 100) + '%）'); });
        console.log('   超出口径：' + (flag.length ? flag.length + ' 首（' + flag.join('、') + '）' : '无'));
        T(!bad.length && ST.length === 10, 'W3a/b 版宽 ±3%：口径内的 ' + (10 - flag.length) + ' 首保持在口径内，超出口径的 ' + flag.length + ' 首只降不升（W3_CAP）', bad.join('；') || flag.map(n => n + ' 页' + rows3[n].dp + '/系统' + rows3[n].dn).join('、'));
        T(!!rows3['圣母颂'] && rows3['圣母颂'].ds <= 0.1 && rows3['圣母颂'].dp <= 1, 'W3c 圣母颂版宽 ±3% 系统数变化 ≤10%、页数变化 ≤1（v70.7 轻压上限 6%；修前 844 下 16 行 / 8 页）', J(rows3['圣母颂']));
      }
      allErrs.push(...A.errs); await A.close();
    }
  } catch (e) { T(false, 'ZZ 运行异常', String(e && e.stack || e).slice(0, 600)); }
  T(!allErrs.length, 'ZZ 无页面错误', J(allErrs.slice(0, 5)));
  console.log(`\nPASS ${pass}/${total}` + (fails.length ? '  红：' + fails.join(' ') : ''));
  await b.close();
  process.exit(pass === total ? 0 : 1);
})();
