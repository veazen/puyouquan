'use strict';
/* tv_v708int · 集成段（集成人：字段与清洗、快照、notation-coverage；规格 §1 / §3 / §4.1）。
   第 0 步已写：I0 接口桩与回滚常量（页内）、N1 字段管道往返、N2 migrate 结构性孤儿（node 一半在 api/kindname.test.js「v70.8 …」4 条）。
   I0  页内 const V708 16 键全为 1；dynsOf / accPrevAlt / dynGlyphSVG / dynCat / dynNorm / articNorm / v708Orphans 在；accPrevAlt 返回空表、dynsOf 现状 [dyn] 语义；
       dynGlyphSVG 与 v70.7 写法逐字节同（力度词＝dynSmRun，其余＝原 10.5 号 PQ Serif 斜体文字）
   N1  8 个新键＋acc 'n' 经页内 normalizeSongFields / sanitizeUntrusted / migrate 与服务端 scoreDataDanger 往返逐字节（dyn2 '<' '>' 不被剥）；数字串规整
   N2  migrate 结构性孤儿 4 条（无 dyn 的 dyn2、非 h 类的 dyn2To、无 artic 的 artic2 提升、与 volta 不一致的 voltaNo、无 repeatEnd 的 rptN）；
       值域外的值（accShow=3、rptN=20、未知 artic2、30 字 navTxt）原样保留；老谱 migrate 逐字节
   集成时补（v70.8 集成人）：
   N3  老谱（v70.7 页面自己的 16 预设＋v70.7 曲库种子 29 首原样＋压力小样 11 份）在被测页与线上 v70.7 页（19d2dd7）各跑一遍：载入 JSON、播放调度逐字节；
       MusicXML / MIDI 除 §1.9 点名例外外逐字节——包 a 两类：① acc 'n' 导出还原号（P-7，去掉 <accidental>natural</accidental> 后逐字节）② TB4 纯 tk（页内 V708.tieK 置 0 后逐字节）；
       第三类 FN3 别名和弦随 v70.8b。例外各列名单（ℹ️）
   N4  被测页 V708 16 个常量全置 0 的副本（源码替换）：① 与 v70.7 页对同一组老谱（同 N3；曲库按 v70.7 的 STRIP698 去字段，同冻结快照的取样）离屏谱面现场逐字节；
       ② 与冻结的 tests/fixtures/v707_off_snap.json（v698nota 段，v70.7 页本机生成）逐字节——浏览器不同时按 snap_src.js 口径改认现场重生（即 ①）。
       字体豁免：只比谱面 SVG（PQ 字体子集不进 SVG 标记；导出 PNG 内嵌字体不在此比）
   I1  集成修 clefMidOff：小节内换谱号列的临时记号栈宽于 14px 时小谱号让到栈外；栈 ≤14 的列与原写法逐字节（老谱零差异）
   C1  notation-coverage 勾选报告（只收 v70.8 包 a 的 10 行，按夹具名找行）：夹具在 tests/fixtures/notation/、该行断言在各自套件里通过（子进程按编号跑）、
       清单勾选三者一致——夹具与断言都过 ⇒ 清单须 ☑ 支持；清单 ☑ ⇒ 都过。包 b（FN 行）随 v70.8b
   对拍页：线上 v70.7＝19d2dd7（本机有就直接取；CI 浅克隆按 snap_src.js 的 srcPage 补取这一个提交，不改 deploy.yml） */
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');
const SS = require('../snap_src.js');
const GC = require('../geom_census.js');
/* 线上 v70.7：冻结快照 v707_off_snap.json 的来源（页面 blob、生成时的浏览器＝v70.7 集成机本机 Chromium，见 v70.7 的 fixtures/snap_src.json） */
const V707 = { commit: '19d2dd7022495bb7c554f99be8d35cd386ce3f86', blob: '90cadb4ed648ea67a581a36c06c80e1b8ff8ddf5', browser: 'Google Chrome for Testing 158.0.8127.36' };
const H1 = s => crypto.createHash('sha1').update(String(s)).digest('hex') + ':' + String(s).length;   /* 同 v707_snap.js / v708_snap.js */
const loadJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return {}; } };
const fileOf = u => { const m = /^file:\/\/([^?#]*)/.exec(u); return m ? decodeURIComponent(m[1]) : null; };
/* v70.7 写 v707_off_snap.json 时 tv_v698nota 用的 STRIP698（只去 v69.8–v70.4 的字段；v70.8 扩的 8 个键与 acc 'n'→'' 不在内）——N4 取样与冻结快照同口径 */
const STRIP707 = s0 => { const s = JSON.parse(JSON.stringify(s0)); ['voxClefOct', 'voxTransp', 'rowNames', 'voxShort', 'intent'].forEach(k => delete s[k]);
  (s.measures || []).forEach(m => { delete m.tempos; [m.voxes, m.tabs].forEach(R => (R || []).forEach(cs => (cs || []).forEach(c => { if (!c) return; delete c.syl; delete c.tieSlur; delete c.trem2;
    ['grace', 'graceA'].forEach(k => { if (c[k] && typeof c[k] === 'object') delete c[k].slash; }); }))); });
  return s; };
/* 被测页的全置 0 副本：v70.9 第 0 步起改调 tests/v709/keys.js 的 offPage（规格 docs/spec-2026-12-v709.md §7.4 表 1、§8.3 0a 第 3 项）——
   `const V708 = {…};` 与 `const V709 = {…};` 两行同置 0（各须恰一处、独占一行）：V709 全 0＝v70.8.1 谱面、V708 再全 0＝v70.7，与 19d2dd7 对拍的口径不变 */
const allOffPage = f => {
  if (!f) throw new Error('被测页不是 file:// 地址');
  return require('../v709/keys.js').offPage(f, { v708: true, v709: true });
};
/* 页内（N3）：一首老谱的载入 JSON / MusicXML / MIDI / 播放调度；tieOff＝只把 V708.tieK 临时置 0 取 MusicXML / MIDI（TB4 例外核对）。
   播放调度的记法同 tv_v698play 的 __play（四个发声函数全记录、时间相对起播原点、6 位）。
   审核修第 2 轮 N3FLAKY：起播原点固定——原点 t＝ctx.currentTime＋0.15 每次不同，(t＋off)−t 的浮点误差（≈ulp(t)）会把恰在 6 位小数舍入边界上的值
   （曲库阿特拉斯 30 个 0.0890625 一类的时值）舍到相邻两边：两页的 AudioContext 时刻不同就偶发不等（CPU 忙、页面跑得慢时更容易）。
   调度期间临时把 ensureLiveCtx 换成同一个未开始渲染的 OfflineAudioContext（currentTime 恒 0；同 tv_chordfix 的替身写法），两页原点都是 0.15，
   浮点误差逐位相同；离线上下文一次排完（不分窗，schedQ 为空）。读完还原 */
const N3_HELP = () => {
  window.SF_PLAYWAIT = false;
  try { localStorage.setItem('musetab-humanize', 'off'); } catch (_) {}
  window.__n3play = from => { const rec = []; const o = { p: window.playInst, c: window.chick, h: window.percHit, m: window.metroClick, e: window.ensureLiveCtx };
    try { const OFF = window.__n3ctx || (window.__n3ctx = new OfflineAudioContext(2, 128, 44100)); window.ensureLiveCtx = () => OFF; } catch (_) {}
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
  window.__n3 = (s0, tieOff) => {
    const C = x => JSON.parse(JSON.stringify(x)), hasV = typeof V708 === 'object', bak = hasV ? V708.tieK : null;
    /* v70.9.2 有意迁移（规格 docs/spec-2026-12-v709.md §5.3）：MusicXML 与 v70.7 页逐字节比——页内有 V709IO 时 tb2 临时置 0 再导出（同 tv_v709int N3′），导完还原；旧页照原样 */
    const io = typeof V709IO === 'object' && !!V709IO && Object.prototype.hasOwnProperty.call(V709IO, 'tb2'), ib = io ? V709IO.tb2 : null;
    if (hasV && tieOff) V708.tieK = 0;
    try {
      let xml, mid; const o0 = song;
      if (io) V709IO.tb2 = 0;
      try { xml = exportMusicXML(migrate(C(s0))); } catch (e) { xml = 'ERR ' + e.message; } finally { song = o0; if (io) V709IO.tb2 = ib; }
      try { mid = Array.from(exportMIDI0(migrate(C(s0))).bytes).join(','); } catch (e) { mid = 'ERR ' + e.message; } finally { song = o0; }
      if (tieOff) return { xml, mid };
      const json = JSON.stringify(migrate(C(s0)));
      window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
      undoStack.length = 0; redoStack.length = 0; loadSong(C(s0));
      sel = { mi: 0, row: (song.voxVoices || []).length ? 'vox' : 'tab', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; measureSel = null; render();
      const ld = JSON.stringify(song), pl = JSON.stringify(__n3play(0));
      let hasN = false, hasTk = false;
      (s0.measures || []).forEach(m => { (m.voxes || []).forEach(cs => (cs || []).forEach(c => { if (!c) return; if (c.acc === 'n' || (c.adds || []).some(a => a && a.acc === 'n')) hasN = true; }));
        (m.tabs || []).forEach(cs => (cs || []).forEach(c => { if (c && (c.notes || []).some(n => n && n.tk)) hasTk = true; })); });
      return { json, ld, xml, mid, play: pl, hasN, hasTk };
    } finally { if (hasV && tieOff) V708.tieK = bak; }
  };
};
/* 页内（N4）：离屏谱面（paperW 870，crop）——同 tv_v698nota Z1 的 __off（v70.7 写冻结快照时同一写法） */
const N4_HELP = () => {
  window.__n4off = s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); let h = null;
    try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, paperW: 870, crop: true }); h = svg.innerHTML; } finally { svg.remove(); }
    return h; };
};
module.exports = {
  seg: 'int', owner: '集成人', ids: ['I0', 'I1', 'N1', 'N2', 'N3', 'N4', 'C1'],
  run: async ctx => {
    const { T, want, open, EV, J } = ctx;
    if (['I0', 'N1', 'N2'].some(want)) {
    const P = await open('x=1');
    if (want('I0')) {
      const r = await EV(P.pg, () => {
        const has = n => { try { return typeof eval(n) === 'function'; } catch (_) { return false; } };
        const old = (v, x, y) => `<text x="${x}" y="${y}" font-size="10.5" font-style="italic" font-weight="${/^(rit|accel)/.test(v) ? '400' : '700'}" font-family="'PQ Serif',serif" text-anchor="middle" fill="var(--ink)">${esc(v)}</text>`;
        const sm = ['p', 'mf', 'sfz', 'fp', 'ppp', 'rfz'].every(v => dynGlyphSVG(v, 33.5, 71).s === dynSmRun(v, 33.5, 71).s && JSON.stringify(dynGlyphSVG(v, 33.5, 71).box) === JSON.stringify(dynSmRun(v, 33.5, 71).box));
        const tx = ['cresc.', 'dim.', 'rit.', 'accel.', 'a tempo', 'dolce', '<b>&"'].every(v => dynGlyphSVG(v, 12, 40).s === old(v, 12, 40) && dynGlyphSVG(v, 12, 40).box === null);
        return { keys: Object.keys(V708).join(' '), ones: Object.values(V708).every(v => v === 1), fns: ['dynsOf', 'accPrevAlt', 'dynGlyphSVG', 'dynCat', 'dynNorm', 'articNorm', 'v708Orphans'].filter(n => !has(n)),
          prev: JSON.stringify(accPrevAlt(1, 0)) + JSON.stringify(accPrevAlt(0, 2)), ds: JSON.stringify([dynsOf({ dyn: 'mf' }), dynsOf({ dyn: '<', dynTo: { mi: 0, ci: 3 } }), dynsOf({}), dynsOf(null)]), sm, tx };
      });
      T(r && r.keys === 'g6 voltaHook l1 l2 tieK artBelow jpAcc jpStacc tabTup jpVerse tabTs dynPre hdrQ fnKey fnDn sufNorm' && r.ones && !r.fns.length && r.prev === '{}{}'
        && r.ds === '[[{"v":"mf","to":null,"k":"dyn"}],[{"v":"<","to":{"mi":0,"ci":3},"k":"dyn"}],[],[]]' && r.sm && r.tx,
        'I0 页内接口：V708 16 键全为 1；dynsOf / accPrevAlt / dynGlyphSVG / dynCat / dynNorm / articNorm / v708Orphans 在；accPrevAlt 空表、dynsOf 现状 [dyn]；dynGlyphSVG 与 v70.7 写法逐字节同', J(r));
    }
    const FULL = { v: 3, title: 't', accCour: 1, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0, customChords: {}, measures: [
      { tabs: [], voltaNo: [1, 2], volta: 1, voxes: [[{ dur: 4, deg: 4, acc: 'n', oct: 0, accShow: 2, adds: [{ deg: 6, oct: 0, acc: '#', accShow: 1 }], dyn: '<', dynTo: { mi: 1, ci: 0 }, dyn2: 'f', artic: 'stacc', artic2: 'accent' }, { dur: 4, deg: 5, dyn: '>', dyn2: 'p' }]] },
      { tabs: [], repeatEnd: true, rptN: 3, navTxt: 'D.S. al Coda（第 2 遍）', voxes: [[{ dur: 2, deg: 1, dyn: 'cresc.', dyn2: 'dolce', artic: 'tenuto', artic2: 'stacc' }]] }] };
    if (want('N1')) {
      const r = await EV(P.pg, s => { const j = JSON.stringify(s), c = () => JSON.parse(j);
        const str = c(); str.accCour = '1'; str.measures[0].voxes[0][0].accShow = '2'; str.measures[0].voxes[0][0].adds[0].accShow = '1'; str.measures[0].voltaNo = ['1', '2']; str.measures[1].rptN = '3';
        return { n: JSON.stringify(normalizeSongFields(c())) === j, u: JSON.stringify(sanitizeUntrusted(c())) === j, m: JSON.stringify(migrate(c())) === j, m2: JSON.stringify(migrate(migrate(c()))) === j,
          s: JSON.stringify(normalizeSongFields(str)) === j, k: SAN_ENUM_KEEP.dyn2 && SAN_ENUM_KEEP.dyn2.has('<') && SAN_ENUM_KEEP.dyn2.has('>'),
          /* 审核修 C1-M1：A 案规整后 dyn2 不再放发夹，但早期 / 别处写的 dyn2 发夹仍须过两种清洗不被剥（白名单）、载入时 dynNorm 换进首槽（终点随移） */
          w: (() => { const W = () => ({ v: 3, measures: [{ voxes: [[{ dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 1 } }, { dyn: 'p', dyn2: '>' }]] }] }), K = x => x.measures[0].voxes[0].map(c => c.dyn2).join('');
            return K(normalizeSongFields(W())) === '<>' && K(sanitizeUntrusted(W())) === '<>' && JSON.stringify(migrate(W()).measures[0].voxes[0]) === '[{"dyn":"<","dynTo":{"mi":0,"ci":1},"dyn2":"f"},{"dyn":">","dyn2":"p"}]'; })() }; }, FULL);
      const SD = require(path.join(ctx.ROOT, 'api', 'scoredata.js'));
      const dz = SD.scoreDataDanger(JSON.parse(J(FULL)), '', 'data', 0);
      T(r && r.n && r.u && r.m && r.m2 && r.s && r.k && r.w && dz === null, 'N1 8 个新键＋acc \'n\' 经页内 normalizeSongFields / sanitizeUntrusted / migrate（幂等）逐字节、服务端 scoreDataDanger 照收；dyn2 的 < > 不被剥、载入换进首槽（A 案）；数字串规整成数', J({ r, dz }));
    }
    if (want('N2')) {
      const r = await EV(P.pg, () => {
        const M = ms => JSON.stringify(migrate({ v: 3, title: 't', tabVoices: [], voxVoices: ['旋律'], lyricLines: 0, measures: ms }).measures);
        const orphan = M([{ tabs: [], volta: 2, voltaNo: [1, 2], voxes: [[{ dur: 4, deg: 1, dyn2: 'p', dyn2To: { mi: 0, ci: 0 }, artic2: 'accent' }, { dur: 4, deg: 2, dyn: 'f', dyn2: 'mf' }, { dur: 4, deg: 3, dyn: 'dolce', dyn2: 'ff', dyn2To: { mi: 0, ci: 3 } },
          { dur: 4, deg: 4, dyn: 'rit.', dyn2: 'a tempo' }, { dur: 4, deg: 5, dyn: 'mf', dyn2: '>', dyn2To: { mi: 1, ci: 0 } }]] },
          { tabs: [], rptN: 3, voxes: [[{ dur: 1, deg: 1, artic: 'stacc', artic2: 'staccatissimo' }]] }]);
        const keepIn = [{ tabs: [], repeatEnd: true, rptN: 20, navTxt: '甲'.repeat(30), voxes: [[{ dur: 4, deg: 0, accShow: 3 }, { dur: 4, deg: 1, artic: 'snap', artic2: 'tenuto', adds: [{ deg: 3, oct: 0, accShow: 9 }] }, { dur: 2, deg: 2, artic: 'stacc', artic2: 'zzz' },
          { dur: 4, deg: 3, dyn: 'dolce', dyn2: 'espress.' }]] }];   /* 审核修 C1-m3：两个都是不认识的文字（x＋x）不删、读时当没写 */
        const keep = M(JSON.parse(JSON.stringify(keepIn))) === JSON.stringify(keepIn);
        const olds = EXAMPLES.map(p => p.make()).every(s => JSON.stringify(migrate(JSON.parse(JSON.stringify(migrate(JSON.parse(JSON.stringify(s))))))) === JSON.stringify(migrate(JSON.parse(JSON.stringify(s)))));
        return { orphan, keep, olds };
      });
      T(r && r.orphan === '[{"tabs":[],"volta":2,"voxes":[[{"dur":4,"deg":1,"artic":"accent"},{"dur":4,"deg":2,"dyn":"f"},{"dur":4,"deg":3,"dyn":"ff","dyn2":"dolce"},{"dur":4,"deg":4,"dyn":"rit."},{"dur":4,"deg":5,"dyn":">","dynTo":{"mi":1,"ci":0},"dyn2":"mf"}]]},{"tabs":[],"voxes":[[{"dur":1,"deg":1,"artic":"stacc"}]]}]' && r.keep && r.olds,
        'N2 migrate 结构性孤儿 4 条（无 dyn 的 dyn2 删、已知同类删〔x＋x 不删〕、首槽 h ＞ d ＞ 其余且终点随值移动、非 h 类不留 To、无 artic 的 artic2 提升、同组删、与 volta 不一致的 voltaNo 删、无 repeatEnd 的 rptN 删）；值域外原样；示例 21 份 migrate 幂等', J(r));
    }
    }

    /* ================= I1：集成修 clefMidOff（小节内换谱号让临时记号栈） ================= */
    if (want('I1')) {
      /* 曲库重导后《城市》换低音谱号那一列的和弦带强制印的提示记号，临时记号栈左缘超过小谱号固定的 14px，升降号压小谱号（普查 C10 acc×clefm）。
         断言：① 栈宽于 14 的列（低音谱号＋♯ 三和弦，升号分列）小谱号墨迹右缘在升号墨迹左缘之外 ≥2px；把 clefMidOff 临时换成恒 14（＝原写法）时两者相叠（修前红）；
         ② 只有一个 ♯ 的换谱号列（栈 ≤14）离屏谱面与恒 14 逐字节相同（老谱零差异） */
      const P1 = await open('x=1');
      const r = await EV(P1.pg, () => {
        const V = (deg, o) => Object.assign({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
        const mk = chord => ({ v: 3, title: 'i1', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0,
          measures: [{ tabs: [], voxes: [[V(1), chord, V(1, { oct: -1 }), V(3, { oct: -1 })]] }] });
        const stack = mk(V(1, { oct: -1, acc: '#', clef: 'bass', adds: [{ deg: 3, acc: '#', oct: -1 }, { deg: 5, acc: '#', oct: -1 }] }));
        const single = mk(V(1, { oct: -1, acc: '#', clef: 'bass' }));
        const off = s => { const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sv.setAttribute('style', 'position:fixed;left:0;top:0'); document.body.appendChild(sv);
          renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: sv, paperW: 870, crop: true });
          const bx = d => [...sv.querySelectorAll('path')].filter(x => x.getAttribute('d') === d).map(x => x.getBoundingClientRect()).map(b => ({ l: b.left, r: b.right }));
          const o = { h: sv.innerHTML, clef: bx(SMUFL.fClef.d), sh: bx(SMUFL.accidentalSharp.d) }; sv.remove(); return o; };
        const orig = window.clefMidOff, A = off(stack), A1 = off(single);
        let B, B1; try { window.clefMidOff = () => 14; B = off(stack); B1 = off(single); } finally { window.clefMidOff = orig; }
        const gap = o => (o.clef.length && o.sh.length) ? +(Math.min(...o.sh.map(b => b.l)) - Math.max(...o.clef.map(b => b.r))).toFixed(2) : null;
        return { gNew: gap(A), gOld: gap(B), nSh: A.sh.length, nClef: A.clef.length, same1: A1.h === B1.h, diff: A.h !== B.h };
      });
      T(r && !r.err && r.nClef === 1 && r.nSh === 3 && r.gNew >= 2 && r.gOld < 0 && r.same1 && r.diff,
        'I1 集成修 clefMidOff：换谱号列的临时记号栈宽于 14 时小谱号让到栈外（墨迹净距 ≥2px；恒 14 的原写法相叠）；只有一个 ♯ 的换谱号列与原写法逐字节相同', J(r && { gNew: r.gNew, gOld: r.gOld, nSh: r.nSh, nClef: r.nClef, same1: r.same1, diff: r.diff, err: r.err }));
    }

    /* ================= N3 / N4：对线上 v70.7（19d2dd7）页面现场比 ================= */
    if (want('N3') || want('N4')) {
      let R = null, OLDIN = null, why = '';
      try {
        const page = SS.srcPage(V707);   /* 本机有该提交直接取；CI 浅克隆按 snap_src.js 补取（git fetch --depth=1 origin 19d2dd7），不改 deploy.yml */
        const seed = JSON.parse(execFileSync('git', ['-C', ctx.ROOT, 'show', V707.commit + ':api/seed-library.json'], { maxBuffer: 1 << 28 }).toString());
        R = await open('x=1', { url: 'file://' + page });
        const pres = await EV(R.pg, () => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: p.make() })));
        if (pres.err) throw new Error('v70.7 页取预设失败：' + pres.err);
        OLDIN = pres.concat(seed.map(x => ({ name: x.title || x.data.title, lib: 1, song: x.data })), GC.stressSamples().map(x => ({ name: x.name, song: x.song })));
        /* 审核修 C1-m2：再加两份老数据——G 调简谱手输 'n'（调号变化音上的 'n' 按实际音高导出 sharp，调内自然音导出 natural）、v70.7 页导入的同谱表双声部层谱（F01） */
        const N = (d, o) => Object.assign({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
        OLDIN.push({ name: 'G 调简谱 acc n', extra: 1, song: { v: 3, title: 'G 调 n', key: 'G', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], lyricLines: 0,
          measures: [{ tabs: [], repeatStart: false, repeatEnd: false, voxes: [[N(7, { acc: 'b' }), N(7, { acc: 'n' }), N(4, { acc: '#' }), N(4, { acc: 'n' })]] }, { tabs: [], repeatStart: false, repeatEnd: false, voxes: [[N(7, { acc: 'n', dur: 2 }), N(1, { dur: 2, oct: 1 })]] }] } });
        const lay = await EV(R.pg, x => { const r = importMusicXML(x); return r.error ? { err: r.error } : r.song; }, fs.readFileSync(path.join(ctx.TESTS, 'fixtures', 'v705', 'F01.musicxml'), 'utf8'));
        if (!lay || lay.err) throw new Error('v70.7 页导入 F01 失败：' + (lay && lay.err));
        OLDIN.push({ name: 'v70.7 导入层谱 F01', extra: 1, song: lay });
      } catch (e) { why = String(e && e.message || e).slice(0, 400); }
      if (!OLDIN) { if (want('N3')) T(false, 'N3 取不到 v70.7 页面 / 曲库（' + V707.commit.slice(0, 7) + '）', why); if (want('N4')) T(false, 'N4 取不到 v70.7 页面 / 曲库（' + V707.commit.slice(0, 7) + '）', why); }
      else {
        if (want('N3')) {
          /* 老谱＝v70.7 页面自己的 16 个预设＋v70.7 曲库种子 29 首（原样，不剥字段）＋压力小样 11 份；被测页（常量全开）与 v70.7 页各跑一遍：
             载入 JSON（migrate 与 loadSong 后的 song）、MusicXML、MIDI、播放调度逐字节；§1.9 点名例外只认两类（包 a）——
             ① acc 'n' 导出 <accidental>natural</accidental>（P-7）：去掉这一行后逐字节相同；② TB4 纯 tk（V708.tieK）：页内 tieK 置 0 后 MusicXML / MIDI 逐字节相同。各列名单 */
          const N = await open('x=1');
          for (const p of [N, R]) await EV(p.pg, N3_HELP);
          const run = async (pg, x, tieOff) => EV(pg, a => __n3(a.s, a.t), { s: x.song, t: !!tieOff });
          const bad = [], exN = [], exT = [], nN = { json: 0, xml: 0, mid: 0, play: 0 };
          for (const x of OLDIN) {
            const a = await run(N.pg, x), b = await run(R.pg, x);
            if (a.err || b.err) { bad.push(x.name + ' 出错 ' + (a.err || b.err)); continue; }
            ['json', 'xml', 'mid', 'play'].forEach(k => { if (a[k] === b[k]) nN[k]++; });
            if (a.json !== b.json || a.ld !== b.ld) bad.push(x.name + '·JSON');
            if (a.play !== b.play) {   /* 审核修第 2 轮 N3FLAKY：红了列出前两条不同的事件（下标、被测页、v70.7 页），便于判断是不是舍入边界一类的偶发 */
              let A = [], Bq = []; try { A = JSON.parse(a.play); Bq = JSON.parse(b.play); } catch (_) {}
              const df = []; for (let i = 0; i < Math.max(A.length, Bq.length) && df.length < 2; i++) if (J(A[i]) !== J(Bq[i])) df.push([i, A[i] || null, Bq[i] || null]);
              bad.push(x.name + '·播放（事件 ' + A.length + ' / ' + Bq.length + '）' + J(df)); }
            let xmlOk = a.xml === b.xml, midOk = a.mid === b.mid;
            const NAT = s => String(s).replace(/<accidental>[a-z-]+<\/accidental>/g, '');   /* 审核修 C1-m2：导出是单行、'n' 按实际音高写 sharp / flat / natural——去掉不带属性的 <accidental> */
            if (!xmlOk && a.hasN && NAT(a.xml) === NAT(b.xml)) { xmlOk = true; exN.push(x.name); }
            if ((!xmlOk || !midOk) && a.hasTk) { const c = await run(N.pg, x, true);
              if (!xmlOk && (c.xml === b.xml || (a.hasN && NAT(c.xml) === NAT(b.xml)))) { xmlOk = true; if (!exT.includes(x.name)) exT.push(x.name); }
              if (!midOk && c.mid === b.mid) { midOk = true; if (!exT.includes(x.name)) exT.push(x.name); } }
            if (!xmlOk) bad.push(x.name + '·MusicXML');
            if (!midOk) bad.push(x.name + '·MIDI');
          }
          ctx.note('N3 例外名单：① acc \'n\' 导出还原号 ' + exN.length + ' 份 ' + J(exN) + '；② TB4 纯 tk ' + exT.length + ' 份 ' + J(exT) + '；逐字节相同计数 ' + J(nN) + '（共 ' + OLDIN.length + ' 份）');
          T(!bad.length && OLDIN.length === 58 && exN.includes('G 调简谱 acc n'), 'N3 老谱 58 份（v70.7 预设 16＋v70.7 曲库 29＋压力 11＋G 调简谱 n＋v70.7 导入层谱）在被测页与 v70.7 页：载入 JSON、播放调度逐字节；MusicXML / MIDI 除 §1.9 点名两类（acc \'n\' 还原号 ' + exN.length + ' 份、TB4 纯 tk ' + exT.length + ' 份，各自去掉该项后逐字节）外逐字节', J(bad.slice(0, 8)));
        }
        if (want('N4')) {
          /* 被测页 V708 全置 0 的副本（源码替换）：① 与 v70.7 页对同一组老谱（同 N3）离屏谱面（paperW 870，crop）逐字节——两边同一浏览器现场渲染，本机与 CI 都成立；
             ② 与冻结的 tests/fixtures/v707_off_snap.json v698nota 段（v70.7 页在本机 Chromium 生成，曲库按 v70.7 的 STRIP698 去字段）逐字节——只在浏览器＝快照生成时的浏览器时比
             （CI 浏览器不同 → 按 snap_src.js 口径「现场重生」，即 ①）。字体豁免：比的是 SVG 标记，PQ 字体子集（v70.8 补字）不进谱面 SVG，导出 PNG 的内嵌字体不在此比 */
          let F = null, fe = '';
          try { F = allOffPage(fileOf(ctx.URL0)); } catch (e) { fe = e.message; }
          if (!F) T(false, 'N4 建不出 V708 / V709 全置 0 的副本', fe);
          else {
            const Z = await open('x=1', { url: 'file://' + F });
            for (const p of [Z, R]) await EV(p.pg, N4_HELP);
            const ins = OLDIN.map(x => ({ name: x.name, song: x.lib ? STRIP707(x.song) : x.song }));
            const offZ = await EV(Z.pg, L => L.map(s => __n4off(s)), ins.map(x => x.song)), offR = await EV(R.pg, L => L.map(s => __n4off(s)), ins.map(x => x.song));
            const zeros = await EV(Z.pg, () => Object.values(V708).every(v => v === 0) && Object.keys(V708).length);
            const z709 = await EV(Z.pg, () => typeof V709 === 'object' && Object.values(V709).every(v => v === 0) && Object.keys(V709).length);   /* v70.9 第 0 步：V709 行同置 0（keys.offPage） */
            const live = [], snap = [];
            if (offZ.err || offR.err) live.push('出错 ' + (offZ.err || offR.err));
            else ins.forEach((x, i) => { if (offZ[i] !== offR[i]) live.push(x.name); });
            T(!live.length && zeros === 16 && z709 > 0, 'N4① V708 16 个常量与 V709 ' + z709 + ' 个常量全置 0：' + ins.length + ' 份老谱离屏谱面与 v70.7 页（' + V707.commit.slice(0, 7) + '）现场渲染逐字节（字体豁免：只比谱面 SVG）', J({ zeros, z709, diff: live.slice(0, 8) }));
            const S7 = loadJ(path.join(ctx.TESTS, 'fixtures', 'v707_off_snap.json')).v698nota, d = SS.decide({ browser: V707.browser, blob: V707.blob, commit: V707.commit }, F);
            if (d.mode === 'direct') {
              if (!S7 || !S7.h) snap.push('冻结快照缺 v698nota 段');
              else if (!offZ.err) ins.forEach((x, i) => { if (!OLDIN[i].extra && S7.h[x.name] !== H1(offZ[i])) snap.push(x.name); });   /* 审核修 C1-m2 加的两份不在冻结快照里，只比 ① */
              T(!snap.length && S7 && Object.keys(S7.h).length === ins.filter((_, i) => !OLDIN[i].extra).length, 'N4② V708 全置 0 的 56 份离屏谱面与冻结的 v707_off_snap.json（v698nota 段，' + (S7 && S7.base || '?') + '）逐字节', J(snap.slice(0, 8)));
            } else ctx.note('N4② ' + d.why + '——冻结快照是另一个浏览器生成的，按 snap_src.js 口径改认现场重生（即 N4①，已比）');
          }
        }
      }
    }

    /* ================= C1：notation-coverage 勾选报告（只收 v70.8 行） ================= */
    if (want('C1')) {
      /* 每行：夹具在 tests/fixtures/notation/、该行断言在各自套件里通过（子进程按断言编号跑）、清单状态——三者一致才绿：
         断言过且夹具在 ⇒ 清单须为 ☑ 支持；清单为 ☑ ⇒ 夹具在且断言过。包 b（FN 行）只报告不判 */
      const DOC = path.join(ctx.ROOT, 'docs', 'notation-coverage.md'), lines = fs.readFileSync(DOC, 'utf8').split('\n');
      const rowOf = fx => { const i = lines.findIndex(l => /^\| [☐☑] \|/.test(l) && l.includes('`' + fx)); return i < 0 ? null : { no: i + 1, mark: lines[i].slice(2, 3), stat: (lines[i].split('|')[3] || '').trim(), ver: (lines[i].split('|')[6] || '').trim(), name: (lines[i].split('|')[2] || '').trim() }; };
      const ROWS = [
        { fx: 'jp_acc_carry', files: ['jp_acc_carry.json', 'jp_acc_carry.musicxml'], suite: 'tv_v708mark', ids: ['J1'] },
        { fx: 'jp_acc_courtesy.musicxml', files: ['jp_acc_courtesy.musicxml'], suite: 'tv_v708mark', ids: ['A3'] },
        { fx: 'jp_staccato', files: ['jp_staccato.json'], suite: 'tv_v708mark', ids: ['S1'] },
        { fx: 'jp_volta_multi', files: ['jp_volta_multi.json'], suite: 'tv_v708rpt', ids: ['V2', 'V2b', 'V5'] },
        { fx: 'st_acc_courtesy.musicxml', files: ['st_acc_courtesy.musicxml'], suite: 'tv_v708mark', ids: ['A3', 'A4'] },
        { fx: 'st_artic_combo.musicxml', files: ['st_artic_combo.musicxml', 'st_artic_combo.json'], suite: 'tv_v708mark', ids: ['R2', 'R3'] },
        { fx: 'st_dyn_multi', files: ['st_dyn_multi.musicxml', 'st_dyn_multi.json'], suite: 'tv_v708mark', ids: ['D2', 'D3'] },
        { fx: 'st_volta_multi.musicxml', files: ['st_volta_multi.musicxml'], suite: 'tv_v708rpt', ids: ['V2', 'V2b', 'V3', 'V5', 'V7'] },
        { fx: 'tb_fermata', files: ['tb_fermata.json'], suite: 'tv_v708eng', ids: ['E1'] },
        { fx: 'tb_staff_tuplet', files: ['tb_staff_tuplet.json'], suite: 'tv_v708eng', ids: ['E1'] },
      ];
      /* 各套件按断言编号跑一次（ONLY＝编号并集），读 ✅ / ❌ 行：某编号至少一行且全是 ✅ 才算过 */
      const res = {};
      for (const su of [...new Set(ROWS.map(r => r.suite))]) {
        const ids = [...new Set(ROWS.filter(r => r.suite === su).flatMap(r => r.ids))];
        const r = spawnSync(process.execPath, [path.join(ctx.TESTS, su + '.js')], { cwd: ctx.TESTS, env: Object.assign({}, process.env, { ONLY: ids.join(',') }), encoding: 'utf8', maxBuffer: 64 << 20, timeout: 900000 });
        const out = String(r.stdout || '') + String(r.stderr || '');
        /* 断言编号可带小写分项后缀（版面组写 J1a–J1d、S1a / S1b、E1a / E1b）：「J1」认 J1 与 J1a…，不认 J10 */
        ids.forEach(id => { const L = out.split('\n').filter(l => new RegExp('^(✅|❌) ' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*\\b').test(l)); res[su + ':' + id] = L.length > 0 && L.every(l => l.startsWith('✅')); });
      }
      const rep = [], bad = [];
      for (const r of ROWS) {
        const row = rowOf(r.fx), fxOk = r.files.every(f => fs.existsSync(path.join(ctx.FXN, f))), asOk = r.ids.every(id => res[r.suite + ':' + id]);
        const done = fxOk && asOk;
        rep.push((row ? row.mark : '?') + ' :' + (row ? row.no : '?') + ' ' + (row ? row.name : r.fx) + ' — 夹具 ' + (fxOk ? '✓' : '✗') + ' · ' + r.suite + ' ' + r.ids.join('/') + ' ' + (asOk ? '✓' : '✗') + ' · 清单「' + (row ? row.stat : '?') + '」' + (row ? row.ver : ''));
        if (!row) { bad.push(r.fx + ' 清单里找不到'); continue; }
        if (done && !(row.mark === '☑' && row.stat === '支持')) bad.push(':' + row.no + ' 夹具与断言都过了，清单应改 ☑ 支持');
        if (row.mark === '☑' && !done) bad.push(':' + row.no + ' 清单是 ☑ 但' + (fxOk ? '' : '夹具缺') + (asOk ? '' : '断言没过'));
      }
      console.log('ℹ️ C1 notation-coverage v70.8 行勾选报告：\n   ' + rep.join('\n   '));
      T(!bad.length, 'C1 notation-coverage v70.8（包 a）10 行：夹具 · 断言 · 清单勾选三者一致（包 b 的 FN 行随 v70.8b）', J(bad));
    }
  }
};
