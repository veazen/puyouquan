'use strict';
/* tv_v708int · 集成段（集成人：字段与清洗、快照、notation-coverage；规格 §1 / §3 / §4.1）。
   第 0 步已写：I0 接口桩与回滚常量（页内）、N1 字段管道往返、N2 migrate 结构性孤儿（node 一半在 api/kindname.test.js「v70.8 …」4 条）。
   I0  页内 const V708 16 键全为 1；dynsOf / accPrevAlt / dynGlyphSVG / dynCat / dynNorm / articNorm / v708Orphans 在；accPrevAlt 返回空表、dynsOf 现状 [dyn] 语义；
       dynGlyphSVG 与 v70.7 写法逐字节同（力度词＝dynSmRun，其余＝原 10.5 号 PQ Serif 斜体文字）
   N1  8 个新键＋acc 'n' 经页内 normalizeSongFields / sanitizeUntrusted / migrate 与服务端 scoreDataDanger 往返逐字节（dyn2 '<' '>' 不被剥）；数字串规整
   N2  migrate 结构性孤儿 4 条（无 dyn 的 dyn2、非 h 类的 dyn2To、无 artic 的 artic2 提升、与 volta 不一致的 voltaNo、无 repeatEnd 的 rptN）；
       值域外的值（accShow=3、rptN=20、未知 artic2、30 字 navTxt）原样保留；老谱 migrate 逐字节
   以后（集成人随各组合入补）：
   N3  老谱 JSON 逐字节；播放 / MIDI / MusicXML 除 §1.9 三类点名例外外逐字节
   N4  V708 各常量置 0 对拍冻结的 v707 快照（tests/v707_snap.js；字体豁免；CI 浏览器不同须按 snap_src.js 现场重生）
   C1  notation-coverage 勾选报告（只收 v70.8 行；fixtures 在 tests/fixtures/notation/） */
const path = require('path');
module.exports = {
  seg: 'int', owner: '集成人', ids: ['I0', 'N1', 'N2', 'N3', 'N4', 'C1'],
  run: async ctx => {
    const { T, want, open, EV, J } = ctx;
    if (!['I0', 'N1', 'N2'].some(want)) return;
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
      { tabs: [], voltaNo: [1, 2], volta: 1, voxes: [[{ dur: 4, deg: 4, acc: 'n', oct: 0, accShow: 2, adds: [{ deg: 6, oct: 0, acc: '#', accShow: 1 }], dyn: 'f', dyn2: '<', dyn2To: { mi: 1, ci: 0 }, artic: 'stacc', artic2: 'accent' }, { dur: 4, deg: 5, dyn: 'p', dyn2: '>' }]] },
      { tabs: [], repeatEnd: true, rptN: 3, navTxt: 'D.S. al Coda（第 2 遍）', voxes: [[{ dur: 2, deg: 1, dyn: 'cresc.', dyn2: 'dolce', artic: 'tenuto', artic2: 'stacc' }]] }] };
    if (want('N1')) {
      const r = await EV(P.pg, s => { const j = JSON.stringify(s), c = () => JSON.parse(j);
        const str = c(); str.accCour = '1'; str.measures[0].voxes[0][0].accShow = '2'; str.measures[0].voxes[0][0].adds[0].accShow = '1'; str.measures[0].voltaNo = ['1', '2']; str.measures[1].rptN = '3';
        return { n: JSON.stringify(normalizeSongFields(c())) === j, u: JSON.stringify(sanitizeUntrusted(c())) === j, m: JSON.stringify(migrate(c())) === j, m2: JSON.stringify(migrate(migrate(c()))) === j,
          s: JSON.stringify(normalizeSongFields(str)) === j, k: SAN_ENUM_KEEP.dyn2 && SAN_ENUM_KEEP.dyn2.has('<') && SAN_ENUM_KEEP.dyn2.has('>') }; }, FULL);
      const SD = require(path.join(ctx.ROOT, 'api', 'scoredata.js'));
      const dz = SD.scoreDataDanger(JSON.parse(J(FULL)), '', 'data', 0);
      T(r && r.n && r.u && r.m && r.m2 && r.s && r.k && dz === null, 'N1 8 个新键＋acc \'n\' 经页内 normalizeSongFields / sanitizeUntrusted / migrate（幂等）逐字节、服务端 scoreDataDanger 照收；dyn2 的 < > 不被剥；数字串规整成数', J({ r, dz }));
    }
    if (want('N2')) {
      const r = await EV(P.pg, () => {
        const M = ms => JSON.stringify(migrate({ v: 3, title: 't', tabVoices: [], voxVoices: ['旋律'], lyricLines: 0, measures: ms }).measures);
        const orphan = M([{ tabs: [], volta: 2, voltaNo: [1, 2], voxes: [[{ dur: 4, deg: 1, dyn2: 'p', dyn2To: { mi: 0, ci: 0 }, artic2: 'accent' }, { dur: 4, deg: 2, dyn: 'f', dyn2: 'mf' }, { dur: 4, deg: 3, dyn: 'dolce', dyn2: 'ff', dyn2To: { mi: 0, ci: 3 } }]] },
          { tabs: [], rptN: 3, voxes: [[{ dur: 1, deg: 1, artic: 'stacc', artic2: 'staccatissimo' }]] }]);
        const keepIn = [{ tabs: [], repeatEnd: true, rptN: 20, navTxt: '甲'.repeat(30), voxes: [[{ dur: 4, deg: 0, accShow: 3 }, { dur: 4, deg: 1, artic: 'snap', artic2: 'tenuto', adds: [{ deg: 3, oct: 0, accShow: 9 }] }, { dur: 2, deg: 2, artic: 'stacc', artic2: 'zzz' }]] }];
        const keep = M(JSON.parse(JSON.stringify(keepIn))) === JSON.stringify(keepIn);
        const olds = EXAMPLES.map(p => p.make()).every(s => JSON.stringify(migrate(JSON.parse(JSON.stringify(migrate(JSON.parse(JSON.stringify(s))))))) === JSON.stringify(migrate(JSON.parse(JSON.stringify(s)))));
        return { orphan, keep, olds };
      });
      T(r && r.orphan === '[{"tabs":[],"volta":2,"voxes":[[{"dur":4,"deg":1,"artic":"accent"},{"dur":4,"deg":2,"dyn":"f"},{"dur":4,"deg":3,"dyn":"ff","dyn2":"dolce"}]]},{"tabs":[],"voxes":[[{"dur":1,"deg":1,"artic":"stacc"}]]}]' && r.keep && r.olds,
        'N2 migrate 结构性孤儿 4 条（无 dyn 的 dyn2 删、同类删、d 归首槽且非 h 类不留 To、无 artic 的 artic2 提升、同组删、与 volta 不一致的 voltaNo 删、无 repeatEnd 的 rptN 删）；值域外原样；示例 21 份 migrate 幂等', J(r));
    }
  }
};
