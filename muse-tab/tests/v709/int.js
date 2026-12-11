'use strict';
/* tv_v709int · 集成段（集成人；规格 docs/spec-2026-12-v709.md §6.1 I0、§6.5、§7.2 int.js）。断言一律用 keys.js 的 gateT(ctx)；I0 N3′ N4′ C1 第 3 次集成加进 GATED，Z′ / Z′b 第 0 步预置。
   I0  ① 页内 Object.keys(V709) 与 keys.js LIVE 逐字同序、值＝keys.js 现行值表 VAL（不硬写全为 1）；^const V709 = \{[^}]*\};$ 恰 1 处（全 0 副本靠它）；V708 仍 16 键全 1
       ② 直调 sysMetrics(0,0,0,0)（不传 vp）：两行钢琴谱的 voxYs / h 与 v70.8.1 页同值（D-45；审核② geo-m3、审核① compat-m6）；另以 topExtra 12 / botExtra 8 直调一次同比
       ③ 只把 sky 置 0 的副本＝sky 与 keys.js SKYDEP 里页内已有的键同置 0、其余照常的副本（keys.keyPage；证读点依赖生效，不写成「只留独立键为 1」，定稿复核 compat-m4）：
          全样本（EX21＋SEED29＋STR11＋LAY6＋P6c）离屏 pageW 870 谱面、页数、SYS_GEO、每行所在页、断行逐字节；b 合入后页内有 jpSky 时同法比 jpSky 与 jpArc（已接好）
   N3′ 老谱（v70.8.1 页自己的 16 预设＋v70.8.1 曲库种子 29 首原样＋压力 11＋v70.8.1 页导入的层谱 6，口径同 tests/v708/int.js N3）在被测页与 v70.8.1 页各跑：
       载入 JSON（migrate 与 loadSong 后的 song）、MusicXML、MIDI、播放调度逐字节。MusicXML：页内有 V709IO（互通线）时在 tb2＝0 下导出，没有就直接比；
       播放调度用离线上下文、起播原点固定（同 v708 N3FLAKY 修法）
   N4′ ① 被测页 V709 全 0 副本（keys.offPage，V708、V709IO 照常为 1）与 v70.8.1 页同一浏览器现场渲染：N3′ 同一组老谱原样 62 份＋按冻结快照口径去字段（STRIP708）的预设 / 曲库
          （与原样不同的才另排），离屏 paperW 870（crop；同 tv_v698nota Z1 与 v708 N4 的 __n4off）谱面、页数、SYS_GEO、每行所在页、断行逐字节
       ② 同一次渲染的去字段 45 份＋压力 11 与冻结的 fixtures/v708_off_snap.json v698nota 段（f63fc9a 页本机生成）逐字节——只在浏览器＝快照生成时的浏览器时比（snap_src decide），
          不同打 ℹ️ 跳过；trktree 段不比（记的是 a8c2089 的哈希）。字体豁免同 v708 N4：只比谱面 SVG
       ③ 同两页的编辑器（新外壳 1280×900、书写态）：预设 16＋曲库 29 × 随窗宽 / layout.fixed 的 #score、PV_GEO、SYS_GEO 逐字节（§6.1 全 0 口径里的编辑器一项；离屏看不到的书写态读点由它兜）
   Z′  固定版宽谱（预设 16＋曲库 LIB10，layout.fixed）新 / 旧外壳编辑器（1440×900）#score 逐字节（§6.5；HEAD 实测 26/26）；1440 下非固定版宽老谱两外壳版宽不同（729 / 870，G-14）只报告
   Z′b 旧外壳（?shell=classic，1440×900）行尾按钮 g.sysbtn[data-sysact] 的 m1:m2 对＝layoutSystems() 各行首末小节：每行恰一个 reset 且依次对上、其余可点按钮的对都落在本行。
       打开方式同 tv_modes M23：addDoc 开新窗口、关掉前一个窗口（关前改一笔署名，同 M23 的 one）、开宽度手柄；曲库 LIB10（含断行会变的夏威夷骊歌、阿特拉斯、铁匠、去会情人）＋送别（预设），
       随窗宽（去掉 layout.fixed，1440 旧外壳版宽 729；曲库种子写了 fixed 以后照样量得到）与 layout.fixed（870）各一遍；另报告「断行与 orphan＝jpPhrase＝0 时不同」的份数（证样本覆盖到新断行）
   C1  notation-coverage v70.9 行勾选报告（§6.7 第 21 行）：a 只判 jp_phrase_breaks（:92）——夹具在 tests/fixtures/notation/、tv_v709eng B3 在子进程里过（V709_GATE=all：按实况判，
       不受 GATED 影响）、清单勾选三者一致（都过 ⇒ 须 ☑ 支持；☑ ⇒ 都过）；b 的夹具行与 :226–:228（互通）只列不判。V709_COV_DOC＝自测钩子（换一份清单，只供变异实证，平时不设）
   对拍页：线上 v70.8.1＝e828b57（snap_src.js srcPage 取，CI 浅克隆补取这一个提交，同 brk.js B7）；曲库种子取同一提交的 api/seed-library.json。
   计时（§7.1 CI 预算 ≤120 秒）：本机单跑约 40–50 秒（4 核、另有负载时）；两页能并排的（N3′、N4′、I0 ③、Z′）各自一页一串、两页同时跑；N4′ ① ② 共用一次渲染；末行打印分段耗时。 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');
const K = require('./keys.js');
const SS = require('../snap_src.js');
const GC = require('../geom_census.js');

const V7081 = { commit: 'e828b574c9bbd4cc70ae252b4e100d2c6f22bf79', blob: '3190a818eab1a253cf2afba3beb13c7ea7aa2101' };   /* 线上 v70.8.1（同 brk.js） */
const H1 = s => crypto.createHash('sha1').update(String(s)).digest('hex') + ':' + String(s).length;   /* 同 v708_snap.js / v709_snap.js */
const loadJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return {}; } };
const V708K = 'g6 voltaHook l1 l2 tieK artBelow jpAcc jpStacc tabTup jpVerse tabTs dynPre hdrQ fnKey fnDn sufNorm';   /* tests/v708/int.js I0 钉的 16 键 */
const LAYF = ['F07', 'F06', 'F21', 'F14', 'F17', 'F23'];   /* LAY6：tv_v705layer V1 的 6 份分层导入谱（同 vert.js） */
const SONGBIE = '送别';
/* 冻结：fixtures/v708_off_snap.json 的 v698nota 段写快照时（a4b3b3a）与 v70.8.1（e828b57）的 tests/tv_v698nota.js STRIP698，逐字照抄（之后那边再改不影响 N4′ ②） */
const STRIP708 = s0 => { const s = JSON.parse(JSON.stringify(s0)); ['voxClefOct', 'voxTransp', 'rowNames', 'voxShort', 'intent'].forEach(k => delete s[k]);
  const H8 = v => v === '<' || v === '>' || v === 'cresc.' || v === 'dim.' || v === 'decresc.';
  (s.measures || []).forEach(m => { delete m.voltaNo; delete m.rptN; delete m.navTxt; (m.voxes || []).forEach(cs => (cs || []).forEach(c => { if (c) { if (c.dyn2 && H8(c.dyn) && !H8(c.dyn2)) { c.dyn = c.dyn2; delete c.dynTo; } delete c.dyn2; delete c.dyn2To; delete c.artic2; } })); });
  (s.measures || []).forEach(m => { delete m.tempos; [m.voxes, m.tabs].forEach(R => (R || []).forEach(cs => (cs || []).forEach(c => { if (!c) return; delete c.syl; delete c.tieSlur; delete c.trem2;
    ['grace', 'graceA'].forEach(k => { if (c[k] && typeof c[k] === 'object') delete c[k].slash; }); }))); });
  delete s.accCour;
  (s.measures || []).forEach(m => (m.voxes || []).forEach(cs => (cs || []).forEach(c => { if (!c) return; delete c.accShow; if (c.acc === 'n') c.acc = '';
    (c.adds || []).forEach(a => { if (!a) return; delete a.accShow; if (a.acc === 'n') a.acc = ''; }); })));
  return s; };
const Vn = (d, du, o) => Object.assign({ dur: du, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
/* P6c：tv_perf2 同一份 120 小节分层钢琴（同 vert.js） */
const P6C = () => ({ v: 3, title: '双声部长谱', key: 'C', beats: 4, unit: 4, tempo: 90, lyricLines: 0, instKey: 'piano', capo: 0, customChords: {}, tabVoices: [],
  voxVoices: ['右手', '右手·2', '左手', '左手·2'], voxNotations: ['staff', 'staff', 'bass', 'bass'], voxLayer: [null, 1, null, 1], voxGroups: [{ type: 'brace', from: 0, to: 3 }],
  mixer: { 'vox:0': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:1': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 },
    'vox:2': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:3': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 } },
  measures: Array.from({ length: 120 }, (_, mi) => ({ tabs: [], repeatStart: false, repeatEnd: false, voxes: [
    [Vn(5, 8), Vn(6, 8), Vn(5, 8), Vn(3, 8), Vn(1, 4, { oct: 1 }), Vn(7, 4)], [Vn(3, 2), Vn(1, 2)],
    [Vn(1, 4, { oct: -1 }), Vn(5, 4, { oct: -1 }), Vn(3, 4, { oct: -1 }), Vn(5, 4, { oct: -1 })],
    mi % 2 ? [Vn(0, 2, { hid: 1 }), Vn(1, 2, { oct: -2 })] : [Vn(1, 1, { oct: -2 })]] })) });
/* I0 ②：两行钢琴（右手高音加线＋力度、左手低音加线＋踏板，花括号）——整曲扫描的力度带 / 加线区都不为 0 */
const PNO2 = () => ({ v: 3, title: '两行钢琴', key: 'C', beats: 4, unit: 4, tempo: 90, lyricLines: 0, instKey: 'piano', capo: 0, customChords: {}, tabVoices: [],
  voxVoices: ['右手', '左手'], voxNotations: ['staff', 'bass'], voxGroups: [{ type: 'brace', from: 0, to: 1 }],
  measures: Array.from({ length: 8 }, (_, k) => ({ tabs: [], repeatStart: false, repeatEnd: false, voxes: [
    [Vn(5, 4, { oct: 2, dyn: k % 4 ? undefined : (k ? 'p' : 'mf') }), Vn(1, 4, { oct: 2 }), Vn(3, 4, { oct: 1 }), Vn(5, 4, { oct: 1 })],
    [Vn(1, 2, { oct: -3, ped: 'on' }), Vn(5, 2, { oct: -2, ped: 'off' })]] })) });

/* 页内工具（按源码注入，不引用外层变量；被测页、副本、v70.8.1 页同一份） */
function HELP() {
  window.SF_PLAYWAIT = false;
  try { localStorage.setItem('musetab-humanize', 'off'); } catch (_) {}
  const cp = x => JSON.parse(JSON.stringify(x));
  /* 离屏排一首：o 缺省 {paperW: 870, crop: true}（同 tv_v698nota Z1 __off、v708 N4 __n4off）；返回谱面 innerHTML 与页数、SYS_GEO、每行所在页、每行首末小节 */
  window.__i9off = (s, o) => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); let r = null, h = null;
    try { r = renderOffscreen(Object.assign({ song: migrate(cp(s)), target: svg }, o || { paperW: 870, crop: true })) || {}; h = svg.innerHTML; } finally { svg.remove(); }
    return { h, n: r.pages, geo: JSON.stringify((r.sysGeo || []).map(g => [g.y0, g.y1])), pg: JSON.stringify(r.sysPg || []), mea: JSON.stringify(r.sysMea || []) }; };
  /* I0 ②：编辑器载入后直调 sysMetrics（不传 vp / sysMis） */
  window.__i9sm = s0 => { window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
    undoStack.length = 0; redoStack.length = 0; loadSong(cp(s0));
    sel = { mi: 0, row: 'vox', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; measureSel = null; blurSel = true; render();
    const pick = m => ({ voxYs: m.voxYs, h: m.h, lyricY0: m.lyricY0, gap: m.gap });
    return { a: pick(sysMetrics(0, 0, 0, 0)), b: pick(sysMetrics(12, 8, 0, 0)), pw: PAGE_W }; };
  /* N3′ 播放调度：四个发声函数全记录、时间相对起播原点、6 位（同 tv_v698play __play）；起播原点固定——调度期间 ensureLiveCtx 换成同一个未开始渲染的
     OfflineAudioContext（currentTime 恒 0），两页原点都是 0.15、浮点误差逐位相同（tests/v708/int.js 审核修第 2 轮 N3FLAKY，逐字照搬） */
  window.__i9play = from => { const rec = []; const o = { p: window.playInst, c: window.chick, h: window.percHit, m: window.metroClick, e: window.ensureLiveCtx };
    try { const OFF = window.__i9ctx || (window.__i9ctx = new OfflineAudioContext(2, 128, 44100)); window.ensureLiveCtx = () => OFF; } catch (_) {}
    const R = x => Math.round(x * 1e6) / 1e6;
    window.playInst = (k, c, b2, f, w, ring, g, mute, opt) => rec.push(['p', b2, f, w, ring, g, !!mute, opt || null]);
    window.chick = (c, b2, w, g) => rec.push(['c', b2, 0, w, 0, g, false, null]);
    window.percHit = (c, b2, w, ty, g) => rec.push(['h', b2, 0, w, 0, g, false, null]);
    window.metroClick = (c, b2, w, a, s2) => rec.push(['m', b2, 0, w, 0, s2 || 0, !!a, null]);
    let tr = {}, t0 = 0;
    try { sel.mi = from || 0; sel.ci = 0; play(); tr = Object.assign({}, audio.tracks); t0 = audio.prog ? audio.prog.t : 0;
      const S = audio.schedQ; if (S) S.q.slice(S.i).forEach(ev => { const a = ev.a;
        if (ev.k === 'playInst') rec.push(['p', a[2], a[3], a[4], a[5], a[6], !!a[7], a[8] || null]);
        else if (ev.k === 'chick') rec.push(['c', a[1], 0, a[2], 0, a[3], false, null]);
        else if (ev.k === 'percHit') rec.push(['h', a[1], 0, a[2], 0, a[4], false, null]);
        else rec.push(['m', a[1], 0, a[2], 0, a[4] || 0, !!a[3], null]); }); }
    finally { stopPlay(); window.playInst = o.p; window.chick = o.c; window.percHit = o.h; window.metroClick = o.m; window.ensureLiveCtx = o.e; }
    const name = b => { for (const k in tr) if (tr[k] === b) return k; return '?'; };
    const ro = x => { if (x == null) return null; const y = JSON.parse(JSON.stringify(x)); if (y.fx) { if (y.fx.end != null) y.fx.end -= t0; if (y.fx.glide && y.fx.glide.at != null) y.fx.glide.at -= t0; }
      return JSON.parse(JSON.stringify(y, (k, v) => typeof v === 'number' ? R(v) : v)); };
    return rec.map(r => ({ k: r[0], trk: r[0] === 'p' ? name(r[1]) : r[0], m: r[2] ? R(69 + 12 * Math.log2(r[2] / 440)) : 0, w: R(r[3] - t0), d: R(r[4]), g: R(r[5]), mu: r[6], opt: ro(r[7]) }))
      .sort((a, b) => a.w - b.w || a.m - b.m || (a.trk < b.trk ? -1 : a.trk > b.trk ? 1 : 0) || a.d - b.d); };
  /* N3′ 一首老谱：MusicXML（页内有 V709IO.tb2 时临时置 0 再导出，导完还原）/ MIDI / migrate 后 JSON / loadSong 后 song / 播放调度 */
  window.__i9n3 = s0 => {
    const io = typeof V709IO === 'object' && !!V709IO && Object.prototype.hasOwnProperty.call(V709IO, 'tb2'), bak = io ? V709IO.tb2 : null;
    let xml, mid; const o0 = song;
    if (io) V709IO.tb2 = 0;
    try { xml = exportMusicXML(migrate(cp(s0))); } catch (e) { xml = 'ERR ' + e.message; } finally { song = o0; if (io) V709IO.tb2 = bak; }
    try { mid = Array.from(exportMIDI0(migrate(cp(s0))).bytes).join(','); } catch (e) { mid = 'ERR ' + e.message; } finally { song = o0; }
    const json = JSON.stringify(migrate(cp(s0)));
    window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
    undoStack.length = 0; redoStack.length = 0; loadSong(cp(s0));
    sel = { mi: 0, row: (song.voxVoices || []).length ? 'vox' : 'tab', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; measureSel = null; render();
    const ld = JSON.stringify(song), pl = JSON.stringify(window.__i9play(0));
    return { json, ld, xml, mid, play: pl, io };
  };
  /* 版宽：fixed＝true 写 layout.fixed、false 去掉 layout.fixed（随窗宽；曲库种子写了 fixed 以后照样量得到非固定版宽），其余原样 */
  window.__i9fx = (s0, fixed) => { const s = cp(s0);
    if (fixed === true) s.layout = Object.assign({}, s.layout || {}, { fixed: true });
    else if (fixed === false && s.layout && typeof s.layout === 'object') { s.layout = Object.assign({}, s.layout); delete s.layout.fixed; }
    return s; };
  /* Z′：编辑器载入后 #score 原样（同 S 探针 z_shells.js） */
  window.__i9ed = (s0, fixed) => { window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
    const s = window.__i9fx(s0, fixed);
    undoStack.length = 0; redoStack.length = 0; loadSong(s);
    sel = { mi: 0, row: (song.voxVoices || []).length ? 'vox' : 'tab', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; measureSel = null; blurSel = true; render();
    const sc = document.getElementById('score'); return { h: sc.innerHTML, pw: PAGE_W, nb: sc.querySelectorAll('g.sysbtn').length, pv: JSON.stringify(PV_GEO), sg: JSON.stringify(SYS_GEO) }; };
  /* Z′b：同 tv_modes M23 的 one()——addDoc 开新窗口、关掉前一个（关前改一笔署名，按「有内容」转存，不走原样示例谱的分支）；开宽度手柄后读行尾按钮与 layoutSystems() */
  window.__i9zb = (s0, fixed) => { window.guardReplace = p => p();
    const s = window.__i9fx(s0, fixed);
    addDoc(s, () => {}); const d0 = docs[0]; if (docs.length > 1) { if (d0 && d0.song) d0.song.composer = (d0.song.composer || '') + '·'; closeDocAt(0); }
    sel = { mi: 0, row: 'vox', vi: 0, ci: 0, si: 1 }; try { clampSel(); } catch (_) {} render();
    if (!meaHandleOn) { const hb = document.getElementById('b-meahandle'); if (hb) hb.click(); else { meaHandleOn = true; render(); } }
    const btn = [...document.querySelectorAll('#score g.sysbtn[data-sysact]')].map(g => g.getAttribute('data-sysact'));
    const rowsOf = () => layoutSystems().map(sy => [sy.measures[0].mi, sy.measures[sy.measures.length - 1].mi]);
    const rows = rowsOf();
    let rows0 = null;
    if (typeof V709 === 'object' && V709 && 'orphan' in V709) { const o = V709.orphan, j = V709.jpPhrase; V709.orphan = 0; V709.jpPhrase = 0;
      try { rows0 = rowsOf(); } finally { V709.orphan = o; V709.jpPhrase = j; rowsOf(); } }   /* 还原后再排一次：PHR_GATE 按本次键重记 */
    return { btn, rows, rows0, pw: PAGE_W, hand: !!meaHandleOn, title: song.title };
  };
  return true;
}

module.exports = {
  seg: 'int', owner: '集成人', ids: ['I0', 'N3′', 'N4′', 'Z′', 'Z′b', 'C1'],
  run: async ctx => {
    const { EV, J, want } = ctx, T = K.gateT(ctx);
    const PAGE = K.fileOf(ctx.URL0);
    const t00 = Date.now(), lap = {}, tick = (k, t) => { lap[k] = ((Date.now() - t) / 1000).toFixed(1); };
    const open = async (q, o) => { const x = await ctx.open(q, o); await EV(x.pg, HELP); await EV(x.pg, () => document.fonts && document.fonts.ready.then(() => 1)); return x; };
    const shut = async x => { if (x) try { await x.ctx.close(); } catch (_) {} };
    /* 一页一串（页内逐首、两页同时跑）：fn(pg, 样本) → 结果；单首出错记 {err} */
    const each = async (pg, list, fn) => { const out = []; for (const x of list) { let r; try { r = await fn(pg, x); } catch (e) { r = { err: String(e && e.message || e).slice(0, 200) }; } out.push(r || { err: '空' }); } return out; };
    const offOne = o => (pg, x) => EV(pg, a => window.__i9off(a.s, a.o), { s: x.song, o });
    const sameOff = (a, b) => !!a && !!b && !a.err && !b.err && a.h === b.h && a.n === b.n && a.geo === b.geo && a.pg === b.pg && a.mea === b.mea;
    const offWhy = (a, b) => !a || !b ? '缺' : (a.err || b.err) ? '出错 ' + (a.err || b.err) : ['h', 'n', 'geo', 'pg', 'mea'].filter(k => a[k] !== b[k]).map(k => ({ h: '谱面', n: '页数', geo: 'SYS_GEO', pg: '每行页', mea: '断行' }[k])).join('/');

    const needP = ['I0', 'N3′', 'Z′', 'Z′b'].some(want), needR = ['I0', 'N3′', 'N4′'].some(want);
    const P = needP ? await open('x=1') : null;

    /* ---------- v70.8.1 页与它的老谱（N3′ / N4′；I0 ② 也用这一页） ---------- */
    let R = null, OLD = null, whyR = '';
    if (needR) {
      try {
        const page = SS.srcPage(V7081);   /* 本机有该提交直接取；CI 浅克隆按 snap_src.js 补取（git fetch --depth=1 origin e828b57），不改 deploy.yml */
        const seed = JSON.parse(execFileSync('git', ['-C', ctx.ROOT, 'show', V7081.commit + ':api/seed-library.json'], { maxBuffer: 1 << 28 }).toString());
        R = await open('x=1', { url: 'file://' + page });
        if (['N3′', 'N4′'].some(want)) {
          const pres = await EV(R.pg, () => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: p.make() })));
          if (pres.err) throw new Error('v70.8.1 页取预设失败：' + pres.err);
          const lay = await EV(R.pg, xs => xs.map(x => { const r = importMusicXML(x); return r.error ? { err: r.error } : JSON.parse(JSON.stringify(r.song)); }),
            LAYF.map(f => fs.readFileSync(path.join(ctx.TESTS, 'fixtures', 'v705', f + '.musicxml'), 'utf8')));
          if (lay.err || lay.some(x => !x || x.err)) throw new Error('v70.8.1 页导入层谱失败：' + J(lay.err || lay.filter(x => !x || x.err)).slice(0, 200));
          OLD = pres.map(x => Object.assign(x, { pre: 1 })).concat(seed.map(x => ({ name: x.title || x.data.title, lib: 1, song: x.data })),
            GC.stressSamples().map(x => ({ name: x.name, song: x.song })), lay.map((s, i) => ({ name: 'LAY·' + LAYF[i], lay: 1, song: s })));
        }
      } catch (e) { whyR = String(e && e.message || e).slice(0, 400); }
    }

    /* ================= I0 ================= */
    if (want('I0')) {
      const t0 = Date.now();
      /* ① 键表、值、整行格式、V708 */
      const pv = await EV(P.pg, () => ({ keys: Object.keys(V709), vals: Object.values(V709), v8k: Object.keys(V708).join(' '), v8one: Object.values(V708).every(v => v === 1) }));
      let src = ''; try { src = fs.readFileSync(PAGE, 'utf8'); } catch (_) {}
      const nLine = (src.match(/^const V709 = \{[^}]*\};$/mg) || []).length;
      const wantK = K.LIVE, wantV = K.LIVE.map(k => K.VAL[k]);
      const ok1 = !pv.err && J(pv.keys) === J(wantK) && J(pv.vals) === J(wantV) && nLine === 1 && pv.v8k === V708K && pv.v8one;
      T(ok1, 'I0 ① 页内 V709 键名与 keys.js LIVE 逐字同序（' + wantK.length + ' 键）、值＝现行值表 VAL；「const V709 = {…};」独占一行恰 1 处；V708 仍 16 键全 1',
        J({ keys: pv.keys, vals: pv.vals, want: Object.fromEntries(wantK.map((k, i) => [k, wantV[i]])), nLine, v708: pv.v8k === V708K && pv.v8one, err: pv.err }));
      /* ② 直调 sysMetrics */
      if (!R) T(false, 'I0 ② 取不到 v70.8.1 页（' + V7081.commit.slice(0, 7) + '）', whyR);
      else {
        const [a, b] = await Promise.all([EV(P.pg, s => window.__i9sm(s), PNO2()), EV(R.pg, s => window.__i9sm(s), PNO2())]);
        const eq = k => J(a[k] && a[k].voxYs) === J(b[k] && b[k].voxYs) && (a[k] && a[k].h) === (b[k] && b[k].h);
        if (!a.err && a.a) ctx.note('I0 ② 实测（被测页）(0,0,0,0)：voxYs ' + J(a.a.voxYs) + ' h ' + a.a.h + '；(12,8,0,0)：voxYs ' + J(a.b.voxYs) + ' h ' + a.b.h + '；版宽 ' + a.pw);
        T(!a.err && !b.err && !!a.a && eq('a') && eq('b'), 'I0 ② 直调 sysMetrics(0,0,0,0)（不传 vp）：两行钢琴谱 voxYs / h 与 v70.8.1 页同值（另 topExtra 12 / botExtra 8 直调一次同比；D-45）',
          J({ new: a.err || { a: a.a, b: a.b }, old: b.err || { a: b.a, b: b.b } }));
      }
      /* ③ 只把总开关置 0 的副本＝总开关与读点依赖键同置 0 的副本（只计页内已有的键）：a 的 sky（keys.js SKYDEP）；
         b 合入后同法比 jpSky（读点依赖 jpSky 的键，如 jpArc；规格 §6.1 I0 第 3 条「b 合入后加」——页内有 jpSky 才比，这里先接好） */
      const keys = pv.keys || [];
      const MST = [['sky', K.SKYDEP], ['jpSky', K.KEYS.filter(x => /\bjpSky\b/.test(x.dep)).map(x => x.k)]].filter(([m]) => keys.includes(m));
      if (!MST.length) T(false, 'I0 ③ 页内 V709 没有 sky', J(keys));
      let ALL = null;
      for (const [m, deps] of MST) {
        const dep = deps.filter(k => keys.includes(k));
        if (!dep.length) { ctx.note('I0 ③ ' + m + '：页内还没有读点依赖它的键，跳过'); continue; }
        let A = null, B = null, e3 = '';
        try { A = await open('x=1', { url: 'file://' + K.keyPage(PAGE, { [m]: 0 }) });
          B = await open('x=1', { url: 'file://' + K.keyPage(PAGE, Object.fromEntries([m].concat(dep).map(k => [k, 0]))) });
        } catch (e) { e3 = String(e && e.message || e).slice(0, 300); }
        if (!A || !B) { T(false, 'I0 ③ 建不出「只把 ' + m + ' 置 0」/「' + m + ' 与读点依赖键同置 0」两份副本', e3); await shut(A); await shut(B); continue; }
        if (!ALL) {
          const EX = await EV(P.pg, () => EXAMPLES.map((e, i) => ({ name: 'EX' + i + '·' + e.name, song: e.make() })));
          const LAY = await EV(P.pg, xs => xs.map(x => JSON.parse(JSON.stringify(importMusicXML(x).song))), LAYF.map(f => fs.readFileSync(path.join(ctx.TESTS, 'fixtures', 'v705', f + '.musicxml'), 'utf8')));
          ALL = (EX.err ? [] : EX).concat(GC.libSamples().map(x => ({ name: x.name, song: x.song })), GC.stressSamples().map(x => ({ name: x.name, song: x.song })),
            (LAY.err ? [] : LAY).map((s, i) => ({ name: 'LAY·' + LAYF[i], song: s })), [{ name: 'P6c', song: P6C() }]);
          ALL.err = EX.err || LAY.err;
        }
        const o870 = { pageW: 870, paperW: 900, crop: false };
        const [ra, rb] = await Promise.all([each(A.pg, ALL, offOne(o870)), each(B.pg, ALL, offOne(o870))]);
        const z = await Promise.all([A, B].map(x => EV(x.pg, () => JSON.stringify(V709))));
        const bad = ALL.map((x, i) => sameOff(ra[i], rb[i]) ? null : x.name + '（' + offWhy(ra[i], rb[i]) + '）').filter(Boolean);
        const nPg = ra.reduce((s, r) => s + (r && r.n || 0), 0);
        T(!bad.length && ALL.length >= 60 && !ALL.err, 'I0 ③ 只把 ' + m + ' 置 0 的副本＝' + m + ' 与读点依赖键（' + dep.join(' ') + '）同置 0 的副本：' + ALL.length + ' 份（EX21＋SEED29＋STR11＋LAY6＋P6c）离屏 pageW 870 谱面 / 页数 / SYS_GEO / 每行页 / 断行逐字节（共 ' + nPg + ' 页）',
          J({ diff: bad.slice(0, 8), nDiff: bad.length, n: ALL.length, err: ALL.err, V709: z }));
        await shut(A); await shut(B);
      }
      tick('I0', t0);
    }

    /* ================= N3′ ================= */
    if (want('N3′')) {
      const t0 = Date.now();
      if (!OLD) T(false, 'N3′ 取不到 v70.8.1 页面 / 曲库 / 层谱（' + V7081.commit.slice(0, 7) + '）', whyR);
      else {
        const run = (pg, x) => EV(pg, s => window.__i9n3(s), x.song);
        const [ra, rb] = await Promise.all([each(P.pg, OLD, run), each(R.pg, OLD, run)]);
        const bad = [], nN = { json: 0, xml: 0, mid: 0, play: 0 }; let io = null, nEv = 0;
        OLD.forEach((x, i) => { const a = ra[i], b = rb[i];
          if (!a || !b || a.err || b.err) { bad.push(x.name + ' 出错 ' + ((a && a.err) || (b && b.err) || '缺')); return; }
          if (io === null) io = a.io;
          try { nEv += JSON.parse(a.play).length; } catch (_) {}
          const ok ={ json: a.json === b.json && a.ld === b.ld, xml: a.xml === b.xml, mid: a.mid === b.mid, play: a.play === b.play };
          Object.keys(ok).forEach(k => { if (ok[k]) nN[k]++; });
          if (!ok.json) bad.push(x.name + '·JSON');
          if (!ok.xml) bad.push(x.name + '·MusicXML');
          if (!ok.mid) bad.push(x.name + '·MIDI');
          if (!ok.play) { let A = [], Bq = []; try { A = JSON.parse(a.play); Bq = JSON.parse(b.play); } catch (_) {}
            const df = []; for (let k = 0; k < Math.max(A.length, Bq.length) && df.length < 2; k++) if (J(A[k]) !== J(Bq[k])) df.push([k, A[k] || null, Bq[k] || null]);
            bad.push(x.name + '·播放（事件 ' + A.length + ' / ' + Bq.length + '）' + J(df)); } });
        const n = { pre: OLD.filter(x => x.pre).length, lib: OLD.filter(x => x.lib).length, lay: OLD.filter(x => x.lay).length };
        ctx.note('N3′ 逐字节相同计数 ' + J(nN) + '（共 ' + OLD.length + ' 份：预设 ' + n.pre + '＋曲库 ' + n.lib + '＋压力 ' + (OLD.length - n.pre - n.lib - n.lay) + '＋层谱 ' + n.lay + '；播放事件合计 ' + nEv + '）；MusicXML ' + (io ?'在 V709IO.tb2＝0 下导出' : '直接比（页内没有 V709IO）'));
        T(!bad.length && OLD.length === 62 && n.pre === 16 && n.lib === 29 && n.lay === 6, 'N3′ 老谱 ' + OLD.length + ' 份（v70.8.1 预设 16＋v70.8.1 曲库 29 原样＋压力 11＋v70.8.1 页导入层谱 6）在被测页与 v70.8.1 页：载入 JSON、MusicXML' + (io ? '（tb2＝0）' : '') + '、MIDI、播放调度逐字节',
          J(bad.slice(0, 8)));
      }
      tick('N3′', t0);
    }

    /* ================= N4′ ================= */
    if (want('N4′')) {
      const t0 = Date.now();
      let F = null, fe = '';
      try { F = K.offPage(PAGE, { v709: true }); } catch (e) { fe = e.message; }
      if (!OLD) T(false, 'N4′ 取不到 v70.8.1 页面 / 曲库 / 层谱（' + V7081.commit.slice(0, 7) + '）', whyR);
      else if (!F) T(false, 'N4′ 建不出 V709 全 0 副本（keys.offPage）', fe);
      else {
        const Z = await open('x=1', { url: 'file://' + F });
        /* 原样：N3′ 的 62 份＋v70.8.1 页的另 5 份示例（EXAMPLES 第 16 份起）＋P6c；去字段（只排与原样不同的）；
           ② 用去字段的预设 / 曲库＋原样压力（＝冻结快照的取样：tv_v698nota Z1 当时的 STRIP698） */
        const EXX = await EV(R.pg, () => EXAMPLES.slice(PRESETS.length).map((e, i) => ({ name: 'EX' + (PRESETS.length + i) + '·' + e.name, song: e.make() })));
        const RAW = OLD.map(x => ({ name: x.name, song: x.song })).concat(EXX.err ? [] : EXX, [{ name: 'P6c', song: P6C() }]);
        const STR = [], snapIn = [];
        OLD.forEach((x, i) => { if (x.lay) return;
          if (!(x.pre || x.lib)) { snapIn.push({ name: x.name, at: i }); return; }
          const s = STRIP708(x.song);
          if (J(s) === J(x.song)) snapIn.push({ name: x.name, at: i });
          else { STR.push({ name: x.name + '〔去字段〕', song: s }); snapIn.push({ name: x.name, at: RAW.length + STR.length - 1 }); } });
        /* 两种离屏口径：paperW 870 crop（引擎版宽 840，同冻结快照）全部；pageW 870（引擎版宽 870、整页高，§1.0）原样那些 */
        const LIST = RAW.concat(STR).map(x => Object.assign({ o: null }, x)).concat(RAW.map(x => ({ name: x.name + '〔pageW 870〕', song: x.song, o: { pageW: 870, paperW: 900, crop: false } })));
        const offAny = (pg, x) => EV(pg, a => window.__i9off(a.s, a.o), { s: x.song, o: x.o });
        const [rz, rr] = await Promise.all([each(Z.pg, LIST, offAny), each(R.pg, LIST, offAny)]);
        const z = await EV(Z.pg, () => ({ v709: Object.values(V709).every(v => v === 0) && Object.keys(V709).length, v708: Object.values(V708).every(v => v === 1),
          io: typeof V709IO === 'object' && V709IO ? Object.values(V709IO).every(v => v === 1) : null }));
        const live = LIST.map((x, i) => sameOff(rz[i], rr[i]) ? null : x.name + '（' + offWhy(rz[i], rr[i]) + '）').filter(Boolean);
        const nPg = rz.reduce((s, r) => s + (r && r.n || 0), 0);
        T(!live.length && z.v709 > 0 && z.v708 && z.io !== false && OLD.length === 62 && !EXX.err, 'N4′ ① V709 ' + z.v709 + ' 键全 0 的副本（V708' + (z.io == null ? '' : '、V709IO') + ' 照常为 1）与 v70.8.1 页（' + V7081.commit.slice(0, 7) + '）同一浏览器现场渲染：老谱原样 ' + RAW.length + ' 份（N3′ 62＋示例 ' + (EXX.err ? 0 : EXX.length) + '＋P6c）＋去字段 ' + STR.length + ' 份离屏 paperW 870（crop）、原样再排 pageW 870，谱面 / 页数 / SYS_GEO / 每行页 / 断行逐字节 ' + (LIST.length - live.length) + '/' + LIST.length + '（共 ' + nPg + ' 页；字体豁免：只比谱面 SVG）',
          J({ z, diff: live.slice(0, 8), nDiff: live.length, err: EXX.err }));
        /* ② 冻结 v708 快照 v698nota 段：同浏览器才比 */
        const S8f = loadJ(path.join(ctx.TESTS, 'fixtures', 'v708_off_snap.json')), S8 = S8f.v698nota, d = SS.decide(S8 && S8.src, F);
        if (!S8 || !S8.h || !S8.src) T(false, 'N4′ ② 冻结快照 v708_off_snap.json 缺 v698nota 段或来源记录');
        else if (d.mode === 'direct') {
          const snap = []; snapIn.forEach(q => { const r = rz[q.at]; if (!r || r.err || S8.h[q.name] !== H1(r.h)) snap.push(q.name); });
          const miss = Object.keys(S8.h).filter(k => !snapIn.some(q => q.name === k));
          T(!snap.length && !miss.length && snapIn.length === Object.keys(S8.h).length, 'N4′ ② V709 全 0 副本的 ' + snapIn.length + ' 份离屏谱面（预设 / 曲库按 STRIP708 去字段＋压力 11）与冻结的 v708_off_snap.json v698nota 段（' + String(S8.src.commit).slice(0, 7) + ' 页，' + S8.src.browser + '）逐字节；trktree 段不比（a8c2089 哈希）',
            J({ diff: snap.slice(0, 8), nDiff: snap.length, miss }));
        } else ctx.note('N4′ ② 跳过：' + d.why + '——冻结快照是另一个浏览器生成的（v708 冻结、不现场重生）；全 0 对 v70.8.1 由 N4′ ① 现场比（已比）');
        /* ③ 编辑器（规格 §6.1「全 0＝v70.8.1：…编辑器 #score…PV_GEO」）：同两页（新外壳 1280×900、书写态），预设 16＋曲库 29 先随窗宽、再 layout.fixed
           （载入过固定版宽谱后 #paper 停在固定宽，两页同序）；#score、PV_GEO、SYS_GEO 逐字节——离屏看不到的书写态读点（vjEd 一类）由它兜 */
        const EDL = OLD.filter(x => x.pre || x.lib), edv = fixed => (pg, x) => EV(pg, a => window.__i9ed(a.s, a.f), { s: x.song, f: fixed });
        const LE = [false, true].flatMap(f => EDL.map(x => ({ x, f })));
        const [ez, er] = await Promise.all([each(Z.pg, LE, (pg, q) => edv(q.f)(pg, q.x)), each(R.pg, LE, (pg, q) => edv(q.f)(pg, q.x))]);
        const ebad = LE.map((q, i) => { const a = ez[i], b = er[i], nm = q.x.name + (q.f ? '·固定' : '·随窗宽');
          if (!a || !b || a.err || b.err) return nm + ' 出错 ' + ((a && a.err) || (b && b.err));
          return (a.h === b.h && a.pv === b.pv && a.sg === b.sg) ? null : nm + '（版宽 ' + a.pw + ' / ' + b.pw + '；' + ['h', 'pv', 'sg'].filter(k => a[k] !== b[k]).map(k => ({ h: '#score', pv: 'PV_GEO', sg: 'SYS_GEO' }[k])).join('/') + '）'; }).filter(Boolean);
        const epw = [...new Set(ez.map(r => r && r.pw))];
        T(!ebad.length && EDL.length === 45, 'N4′ ③ V709 全 0 副本与 v70.8.1 页的编辑器（新外壳 1280×900、书写态；版宽 ' + epw.join(' / ') + '）#score / PV_GEO / SYS_GEO 逐字节：预设 16＋曲库 29 × 随窗宽 / layout.fixed ' + (LE.length - ebad.length) + '/' + LE.length,
          J({ diff: ebad.slice(0, 6), nDiff: ebad.length }));
        await shut(Z);
      }
      tick('N4′', t0);
    }
    if (R) { await shut(R); R = null; }

    /* ================= Z′ / Z′b（新 / 旧外壳，1440×900） ================= */
    if (want('Z′') || want('Z′b')) {
      const t0 = Date.now();
      const PRE = await EV(P.pg, () => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: p.make() })));
      const LIBS = GC.libSamples(), LIB10 = K.LIB10.map(id => LIBS.find(x => x.id === id)).filter(Boolean).map(x => ({ name: x.name, id: x.id, song: x.song }));
      const nm0 = x => x.name.replace(/（.*/, '');
      if (want('Z′')) {
        /* 两个新窗口：先排非固定版宽的 4 首报 G-14（编辑器窗口载入过固定版宽谱后 #paper 停在固定宽，非固定的谱也排成 870——所以要在新窗口里先量），再排 Z′ */
        const [Fl, C] = await Promise.all([open('shell=flow', { w: 1440, h: 900 }), open('shell=classic', { w: 1440, h: 900 })]);
        const L = (PRE.err ? [] : PRE).concat(LIB10);
        const ed = fixed => (pg, x) => EV(pg, a => window.__i9ed(a.s, a.f), { s: x.song, f: fixed });
        /* G-14 只报告：非固定版宽老谱在 1440 下两外壳版宽不同（旧外壳左栏＋右栏停靠 #paper 759 → 729、新外壳 870；专家评审 D-09 既定） */
        const L2 = [L[0], L[10], LIB10[0], LIB10[6]].filter(Boolean);
        const [nf, nc] = await Promise.all([each(Fl.pg, L2, ed(false)), each(C.pg, L2, ed(false))]);
        ctx.note('Z′ G-14（只报告）非固定版宽老谱 1440×900：' + L2.map((x, i) => nm0(x) + ' 版宽 新 ' + (nf[i] && nf[i].pw) + ' / 旧 ' + (nc[i] && nc[i].pw) + (nf[i] && nc[i] && nf[i].h === nc[i].h ? ' 同' : ' 不同')).join('；'));
        const [rf, rc] = await Promise.all([each(Fl.pg, L, ed(true)), each(C.pg, L, ed(true))]);
        const bad = L.map((x, i) => { const a = rf[i], b = rc[i]; if (!a || !b || a.err || b.err) return x.name + ' 出错 ' + ((a && a.err) || (b && b.err));
          if (a.h === b.h) return null; let k = 0; while (k < a.h.length && a.h[k] === b.h[k]) k++;
          return x.name + '（版宽 ' + a.pw + ' / ' + b.pw + '，首差 @' + k + '：新…' + a.h.slice(Math.max(0, k - 60), k + 60) + ' ‖ 旧…' + b.h.slice(Math.max(0, k - 60), k + 60) + '）'; }).filter(Boolean);
        const pws = [...new Set(rf.concat(rc).map(r => r && r.pw))], nb = rf.concat(rc).reduce((s, r) => s + (r && r.nb || 0), 0);
        T(!bad.length && L.length === 26, 'Z′ 固定版宽谱（预设 ' + (PRE.err ? 0 : PRE.length) + '＋曲库 LIB10，layout.fixed）新 / 旧外壳编辑器 #score 逐字节（1440×900，版宽 ' + pws.join(' / ') + '）：' + (L.length - bad.length) + '/' + L.length,
          J({ diff: bad.slice(0, 4), err: PRE.err, sysbtn: nb }));
        await shut(Fl); await shut(C);
      }
      if (want('Z′b')) {
        /* 新的旧外壳窗口：先全部随窗宽（去掉 layout.fixed，版宽 729），再全部 layout.fixed（870）——载入过固定版宽谱后 #paper 停在固定宽，顺序反了随窗宽那遍就量不到 729 */
        const C = await open('shell=classic', { w: 1440, h: 900 });
        const sb = (PRE.err ? [] : PRE).find(x => x.name.indexOf(SONGBIE) >= 0);
        const L = LIB10.concat(sb ? [sb] : []);
        const out = [];
        for (const fixed of [false, true]) for (const x of L) {
          const r = await EV(C.pg, a => window.__i9zb(a.s, a.f), { s: x.song, f: fixed });
          out.push({ x, fixed, r });
        }
        const bad = [], cov = [], pw = { false: new Set(), true: new Set() }; let nRows = 0, nBtn = 0;
        out.forEach(({ x, fixed, r }) => { const nm = nm0(x) + (fixed ? '·固定' : '·随窗宽');
          if (!r || r.err) { bad.push(nm + ' 出错 ' + (r && r.err)); return; }
          pw[fixed].add(r.pw);
          const rows = r.rows.map(q => q[0] + ':' + q[1]), act = r.btn.filter(Boolean), resets = act.filter(a => /^reset:/.test(a)).map(a => a.slice(6));
          const stray = act.filter(a => !rows.includes(a.split(':').slice(1).join(':')));
          nRows += rows.length; nBtn += act.length;
          if (!r.hand) bad.push(nm + ' 宽度手柄没开');
          else if (J(resets) !== J(rows) || stray.length) bad.push(nm + '（版宽 ' + r.pw + '）行 ' + rows.join(',') + ' ≠ 按钮 reset ' + resets.join(',') + (stray.length ? '；落在行外 ' + stray.slice(0, 3).join(',') : ''));
          if (r.rows0 && J(r.rows0) !== J(r.rows)) cov.push(nm); });
        ctx.note('Z′b 版宽 随窗宽 ' + [...pw.false].join('/') + '、固定 ' + [...pw.true].join('/') + '；断行与 orphan＝jpPhrase＝0 时不同的（新断行，覆盖用）' + cov.length + ' 份：' + (cov.join('、') || '无'));
        T(!bad.length && out.length === 2 * L.length && !!sb, 'Z′b 旧外壳行尾按钮 g.sysbtn[data-sysact] 的 m1:m2 对＝layoutSystems() 各行首末小节（每行恰一个 reset 依次对上、可点按钮都落在本行）：曲库 LIB10＋送别 × 随窗宽（版宽 ' + [...pw.false].join('/') + '）/ 固定（' + [...pw.true].join('/') + '）' + out.length + ' 份、' + nRows + ' 行、' + nBtn + ' 个按钮',
          J({ diff: bad.slice(0, 6), songbie: !!sb }));
        await shut(C);
      }
      tick('Z′', t0);
    }
    if (P) await shut(P);

    /* ================= C1：notation-coverage v70.9 行勾选报告 ================= */
    if (want('C1')) {
      const t0 = Date.now();
      const DOC = process.env.V709_COV_DOC || path.join(ctx.ROOT, 'docs', 'notation-coverage.md'), lines = fs.readFileSync(DOC, 'utf8').split('\n');
      const rowOf = fx => { const i = lines.findIndex(l => /^\| [☐☑] \|/.test(l) && l.includes('`' + fx)); return i < 0 ? null : { no: i + 1, mark: lines[i].slice(2, 3), stat: (lines[i].split('|')[3] || '').trim(), ver: (lines[i].split('|')[6] || '').trim(), name: (lines[i].split('|')[2] || '').trim() }; };
      const ROWS = [{ fx: 'jp_phrase_breaks', files: ['jp_phrase_breaks.json'], suite: 'tv_v709eng', ids: ['B3'] }];
      /* b 的夹具行（规格 §10.1 第 14 条、§6.7 第 21 行 b 列）与 :226–:228（互通线）——只列不判 */
      const LATER = [['b', ['jp_dots', 'jp_double_dot', 'jp_rest_compound', 'jp_arc_clear', 'jp_hairpin', 'jp_choir_bracket', 'fn_staff_high', 'fn_modulation']], ['互通', ['tb_strum', 'tb_strum_mute']]];
      const res = {};
      for (const su of [...new Set(ROWS.map(r => r.suite))]) {
        const ids = [...new Set(ROWS.filter(r => r.suite === su).flatMap(r => r.ids))];
        const r = spawnSync(process.execPath, [path.join(ctx.TESTS, su + '.js')], { cwd: ctx.TESTS, env: Object.assign({}, process.env, { ONLY: ids.join(','), V709_GATE: 'all' }), encoding: 'utf8', maxBuffer: 64 << 20, timeout: 900000 });
        const out = String(r.stdout || '') + String(r.stderr || '');
        ids.forEach(id => { const L = out.split('\n').filter(l => new RegExp('^(✅|❌) ' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*\\b').test(l)); res[su + ':' + id] = L.length > 0 && L.every(l => l.startsWith('✅') && !/〔未翻门〕/.test(l)); });
      }
      const rep = [], bad = [];
      for (const r of ROWS) {
        const row = rowOf(r.fx), fxOk = r.files.every(f => fs.existsSync(path.join(ctx.FXN, f))), asOk = r.ids.every(id => res[r.suite + ':' + id]), done = fxOk && asOk;
        rep.push((row ? row.mark : '?') + ' :' + (row ? row.no : '?') + ' ' + (row ? row.name : r.fx) + ' — 夹具 ' + (fxOk ? '✓' : '✗') + ' · ' + r.suite + ' ' + r.ids.join('/') + ' ' + (asOk ? '✓' : '✗') + ' · 清单「' + (row ? row.stat : '?') + '」' + (row ? row.ver : ''));
        if (!row) { bad.push(r.fx + ' 清单里找不到'); continue; }
        if (done && !(row.mark === '☑' && row.stat === '支持')) bad.push(':' + row.no + ' 夹具与断言都过了，清单应改 ☑ 支持（§6.7 第 21 行，集成人打勾）');
        if (row.mark === '☑' && !done) bad.push(':' + row.no + ' 清单是 ☑ 但' + (fxOk ? '' : '夹具缺') + (asOk ? '' : '断言没过'));
      }
      LATER.forEach(([who, fxs]) => fxs.forEach(fx => { const has = fs.readdirSync(ctx.FXN).some(f => f.startsWith(fx + '.'));
        const hit = lines.map((l, i) => (/^\| [☐☑] \|/.test(l) && l.includes('`' + fx + '`')) ? i : -1).filter(i => i >= 0);
        if (!hit.length) rep.push('（' + who + '，不判）' + fx + ' 清单里找不到 — 夹具 ' + (has ? '在' : '未入库'));
        hit.forEach(i => { const c = lines[i].split('|'); rep.push('（' + who + '，不判）' + lines[i].slice(2, 3) + ' :' + (i + 1) + ' ' + (c[2] || '').trim() + ' 「' + (c[3] || '').trim() + '」' + (c[6] || '').trim() + ' — ' + fx + ' 夹具 ' + (has ? '在' : '未入库')); }); }));
      console.log('ℹ️ C1 notation-coverage v70.9 行勾选报告' + (process.env.V709_COV_DOC ? '（V709_COV_DOC＝' + DOC + '）' : '') + '：\n   ' + rep.join('\n   '));
      T(!bad.length, 'C1 notation-coverage v70.9（a：jp_phrase_breaks）：夹具 · tv_v709eng B3 · 清单勾选三者一致（b 的夹具行与 :226–:228 只列不判）', J(bad));
      tick('C1', t0);
    }
    ctx.note('tv_v709int 分段耗时（秒）' + J(lap) + '，合计 ' + ((Date.now() - t00) / 1000).toFixed(1));
  }
};
