'use strict';
/* tv_v708fn · 互通段（互通并行线，v70.8b：S2-17 (a) MIDI 导入台账＋(b) 三连音识别；规格 §2.17 / §4.1）。
   夹具：tests/fixtures/v708/gen_midi.js 生成的 midi_ledger.mid / midi_trip_human.mid（固定种子，`--check` 可复现；本段先跑一遍 --check）。
   I3  MIDI 导入台账三类计数（quantizeToCols opt.led → buildSongFromMIDI 的 led）：
       ① midi_ledger.mid：并成和音 2（琶音式和弦里起点差 ≥1/16 拍的两个音；差 5 tick 的人性化和弦不算）、截短的重叠音 1、量化位移超过半格 2，
          首处分别第 1 / 2 / 3 小节（led.at）；MIDI 转 TAB 同一份量化，台账相同；
       ② 自家导出再导入（§1.1 口径）：直拍谱、三连谱台账三类都是 0；
       ③ 导入报告：新外壳（flowNx）独立导入弹窗「导入」后提示条短文带「近似 5 音 · 第 1 小节」、三类明细「并成和音 2、截短重叠音 1、位移超半格 2（首处第 1 小节）」放悬停
          （v70.8.1 审核修 验收 F3 收短；验收 F2 小节称呼按谱面编号：弱起谱首小节叫「弱起小节」、不做跳转钮），
          「第 1 小节」做成跳转钮（toastJump）；旧外壳（?shell=classic）显示的仍是原文（toastSay 第 1 参，不含台账）；?next=0 短文仍是「已导入 3 小节」。
       修前：buildSongFromMIDI 没有 led（新功能，修前不存在），提示条没有台账
   I4  三连识别（opt.tup，只 MIDI 导入路径开）再导入写 tup=3：
       ① 自家导出：八分三连 / 四分三连（两拍 3 列 dur 4）/ 十六分三连（半拍 3 列 dur 16）与直拍混排的谱 exportMIDI → 再导入，逐列（音级:时值:连音）与原谱相同、逐事件 score＝1；
       ② 脚本生成的人性化 MIDI（midi_trip_human.mid：±10 tick 抖动、时值 80–95%）：32 个音的起拍（小节:拍位:MIDI）与理想谱逐个相同，三连拍写 tup=3、直拍不写，小节无节拍错误；
       ③ 内置示例《小步舞曲》（第 9 小节倚音＋三连音）自家导出再导入：那一拍是 6 7 1 三个八分三连。
       ④ v70.8.1 审核修 compat M1：最后一个音结束在三连区中间（其后没有音）时补休止到该区末尾——两个三连八分收尾（量化 / 人性化）、半拍十六分三连收尾、钢琴分手左手稀疏：
          连音块恰好 3 列、每小节时值和＝拍号（修前该区只出 1–2 列、和 3.979 / 3.958 拍）；
       ⑤ v70.8.1 审核修 compat M2：固定种子直拍随机谱 48 份（±30 / ±40 tick）导入的 measures 与 v70.8 逐字节同（sha1 冻结）；附点八分＋十六分（十六分早 30 tick）＝1/8. 2/16；
          量化过的孤立「♩♪」三连照旧认三连（修前 14 份判成三连）。
       修前：按十六分网格量化，三连错位（1/3 拍落到 1/4 拍）、十六分三连丢音，① ② ③ 都红
   I5  哼唱路径不变：quantizeToCols 只传 legato（哼唱）与不传选项时逐列同 v70.8（冻结值）、结果键只有 measures / skipped；
       MIDI 转 TAB 不开三连（人性化三连夹具导入吉他谱 TAB 列逐列同 v70.8 冻结值、没有 tup）。修前同样绿（守护断言） */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
/* 冻结值：v70.8（v708b-base 76ef21e）页面上同一输入的结果（I5 守哼唱 / TAB 路径不变） */
const HUM_N = [[0, 1 / 3, 60], [1 / 3, 1 / 3, 62], [2 / 3, 1 / 3, 64], [1, 2 / 3, 65], [5 / 3, 1 / 3, 67], [2, 1 / 6, 69], [2 + 1 / 6, 1 / 6, 71], [2 + 2 / 6, 1 / 6, 72], [2.5, 0.5, 74], [3, 1, 72]];
const HUM_COLS = '1:16 2:8 3:16 4:8. 5:16 6:16 1:16 2:8 1:4';
/* v70.8.1 审核修 compat M2（I4⑤）：固定种子的直拍随机谱 48 份（6 小节，4/4、3/4、2/4 轮换，1/4 份带人性化和弦），起点 ±30 / ±40 tick 交替（TPQ 480）、时值 82–98%；
   STRAIGHT_V708＝v70.8 页（2bb7c98）buildSongFromMIDI 旋律模式的 song.measures JSON（逐份换行连接）sha1——修前（v708b-int）14 份被判成三连、与它不同 */
const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function straightHum(seed, beats, nMea, jit, chordP) {
  const r = mulberry(seed), notes = [];
  let t = 0; const end = beats * nMea, LENS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];
  while (t < end - 1e-9) {
    let l = LENS[Math.floor(r() * LENS.length)]; if (t + l > end) l = end - t;
    if (r() < 0.15) { t += l; continue; }
    const m = 55 + Math.floor(r() * 24), j = Math.round((r() * 2 - 1) * jit), f = 0.82 + r() * 0.16;
    notes.push({ midi: m, start: Math.max(0, Math.round(t * 480) + j), dur: Math.max(20, Math.round(l * 480 * f)) });
    if (r() < chordP) { const m2 = m - 3 - Math.floor(r() * 6); notes.push({ midi: m2, start: Math.max(0, Math.round(t * 480) + j + Math.round(r() * 6)), dur: Math.max(20, Math.round(l * 480 * f)) }); }
    t += l;
  }
  return notes.sort((a, b) => a.start - b.start);
}
const HUMS = []; for (let i = 0; i < 48; i++) HUMS.push({ beats: [4, 3, 2][i % 3], notes: straightHum(70810 + i, [4, 3, 2][i % 3], 6, [30, 40][i % 2], i % 4 === 0 ? 0.5 : 0) });
const STRAIGHT_V708 = '4c461f107be84b9670ce5a3ee3337746ecd42581';
/* v70.8.1 审核修 compat M1（I4④）：最后一个音结束在三连区中间（tick，TPQ 480，4/4） */
const NT = (m, t, d) => ({ midi: m, start: t, dur: d });
const TAILS = {
  a: { mode: 'vocal', notes: [NT(60, 0, 150), NT(62, 160, 150), NT(64, 320, 150), NT(65, 480, 150), NT(67, 640, 150)], want: '1:8t3 2:8t3 3:8t3 4:8t3 5:8t3 0:8t3 0:2' },
  b: { mode: 'vocal', notes: [NT(60, 4, 140), NT(62, 166, 138), NT(64, 314, 150), NT(65, 487, 140), NT(67, 633, 144)], want: '1:8t3 2:8t3 3:8t3 4:8t3 5:8t3 0:8t3 0:2' },
  c: { mode: 'vocal', notes: [0, 80, 160, 240, 320, 400].map((t, k) => NT(60 + k, t, 75)).concat([480, 560, 640, 720, 800].map((t, k) => NT(67 + k, t, 75))),
    want: '1:16t3 1#:16t3 2:16t3 2#:16t3 3:16t3 4:16t3 5:16t3 5#:16t3 6:16t3 6#:16t3 7:16t3 0:16t3 0:2' },
  d: { mode: 'split', notes: [0, 160, 320, 480, 640, 800, 960, 1120, 1280, 1440, 1600, 1760].map((t, k) => NT(72 + (k % 5), t, 150)).concat([NT(48, 0, 900), NT(43, 640, 150)]),
    want: '1:8t3 1#:8t3 2:8t3 2#:8t3 3:8t3 1:8t3 1#:8t3 2:8t3 2#:8t3 3:8t3 1:8t3 1#:8t3|1:4~ 1:8t3 5:8t3 0:8t3 0:2' } };
const TAB_COLS = '2.1:16 2.3:8 1.0:16 1.1:8 1.3:8 1.5:16 1.3:8 1.1:16 1.0:4|2.3:8. 1.0:8 1.1:8. 1.3:16 1.5/2.8:16 1.1:16 1.1/2.5:16 1.0:4|2.1:16 2.3:16 1.0:16 1.1:16 :16 2.3:16 :16 1.0:16 1.1:2|1.3:8 1.5:16 1.8/2.12:16 2.3:4 2.1:4. :8';
/* 页内助手 */
const PAGE = () => {
  window.SF_PLAYWAIT = false; window.guardReplace = p => p();
  window.__u8 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  window.__fmt = ms => ms.map(m => m.map(c => (c.deg != null ? c.deg + (c.acc || '') : (c.notes ? c.notes.map(n => n.s + '.' + n.f).join('/') : '?')) + ':' + c.dur + (c.dotted ? '.' : '') + (c.tup ? 't' + c.tup : '') + (c.tie ? '~' : '')).join(' ')).join('|');
  window.__V = (deg, dur, o) => Object.assign({ dur, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
  window.__S = ms => ({ v: 3, title: 'io', key: 'C', beats: 4, unit: 4, tempo: 100, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律1'], lyricLines: 1,
    measures: ms.map(m => ({ tabs: [], voxes: [m], repeatStart: false, repeatEnd: false })) });
  /* 三连源谱（I3 ② / I4 ①）：m1 八分三连＋四分＋四分三连（两拍）；m2 半拍十六分三连＋直拍；m3 二分＋八分三连＋四分 */
  window.__trip = () => { const V = window.__V, T = (d, du) => V(d, du, { tup: 3 });
    return window.__S([[T(1, 8), T(2, 8), T(3, 8), V(4, 4), T(5, 4), T(6, 4), T(5, 4)],
      [T(1, 16), T(2, 16), T(3, 16), V(4, 8), V(5, 4), V(6, 8), V(5, 8), V(4, 4)],
      [V(1, 2), T(3, 8), T(2, 8), T(1, 8), V(2, 4)]]); };
  /* 起拍事件「小节:拍位:MIDI」（连音线延续不单算） */
  window.__on = s => { const o0 = song, out = []; song = s;
    try { s.measures.forEach((m, mi) => { let p = 0, pt = false, pm = null; (m.voxes[0] || []).forEach(c => { if (c.deg) { const md = voxMidi(c, mi); if (!(pt && pm === md)) out.push(mi + ':' + (+p.toFixed(3)) + ':' + md); pt = !!c.tie; pm = md; } else { pt = false; pm = null; } p += beatsOf(c, s.unit); }); }); }
    finally { song = o0; } return out; };
  window.__rt = s => { const smf = parseSMF(exportMIDI(migrate(JSON.parse(JSON.stringify(s)))).bytes); return buildSongFromMIDI(smf, { mode: 'single', a: 0 }); };
};
module.exports = {
  seg: 'io', owner: '互通并行线', ids: ['I3', 'I4', 'I5'],
  run: async ctx => {
    const { T, want, open, EV, J, FX708 } = ctx;
    if (!want('I3') && !want('I4') && !want('I5')) return;
    let gen = null, genOk = '';
    try { genOk = execFileSync(process.execPath, [path.join(FX708, 'gen_midi.js'), '--check'], { encoding: 'utf8' }).trim(); gen = require(path.join(FX708, 'gen_midi.js')); } catch (e) { genOk = String(e.stdout || e.message || e).slice(0, 300); }
    const b64 = f => { try { return fs.readFileSync(path.join(FX708, f)).toString('base64'); } catch (_) { return ''; } };
    const D = { led: b64('midi_ledger.mid'), trip: b64('midi_trip_human.mid'), ideal: gen ? gen.TRIP_IDEAL : [] };
    T(!!gen && /逐字节相同/.test(genOk) && D.led && D.trip, 'I3-I4 夹具：fixtures/v708/gen_midi.js --check 与磁盘 midi_*.mid 逐字节相同（固定种子可复现）', genOk);
    const P = await open('x=1');
    await EV(P.pg, PAGE);

    if (want('I3')) {
      const r = await EV(P.pg, d => {
        const o = {};
        const r1 = buildSongFromMIDI(parseSMF(__u8(d.led)), { mode: 'single', a: 0 });
        const r2 = buildSongFromMIDI(parseSMF(__u8(d.led)), { mode: 'guitar', a: 0 });
        o.led = r1.led === undefined ? '无' : r1.led; o.tab = r2.led === undefined ? '无' : r2.led;
        const V = __V;
        const straight = __S([[V(1, 4), V(2, 8), V(3, 8), V(4, 2)], [V(5, 4, { dotted: true }), V(6, 8), V(5, 2)], [V(1, 1)]]);
        const a = __rt(straight), b = __rt(__trip());
        o.self = { straight: a.led === undefined ? '无' : a.led, trip: b.led === undefined ? '无' : b.led };
        /* 导入报告（新外壳）：独立导入弹窗 → 导入 → 提示条 */
        const rec = [], s0 = window.toastSay;
        window.toastSay = function (m, op) { rec.push({ m: String(m), t: (op && op.t) || '', jump: (op && op.jump) || null, tip: (op && op.tip) || '' }); return s0.apply(this, arguments); };
        try { showMidiImport(parseSMF(__u8(d.led))); document.getElementById('mi-go').click(); } catch (e) { rec.push({ err: e.message }); } finally { window.toastSay = s0; }
        const ts = document.getElementById('toast');
        o.ui = { rec: rec[0] || null, dom: ts ? ts.textContent : '', title: ts ? ts.getAttribute('title') : null, tj: ts && ts.querySelector('.flw-tj') ? ts.querySelector('.flw-tj').dataset.tj : '', nx: flowNx() };
        toast('x'); o.ui.title2 = ts ? ts.getAttribute('title') : null;   /* 下一条提示不带悬停明细 */
        /* v70.8.1 审核修（验收 F2）：弱起谱的小节称呼按谱面编号——首处在第 3 个小节＝「第 2 小节」、跳转到下标 2；首处在弱起小节＝「弱起小节」、不做跳转钮 */
        const o0 = song; let pk = null;
        try { song = __S([[__V(5, 4)], [__V(1, 1)], [__V(2, 1)]]); song.pickup = true; MEA_NO = null;
          const a = midiLedSay({ chord: 1, trunc: 0, shift: 1, at: { chord: { n: 1, m: 3 }, shift: { n: 1, m: 3 } } }), b = midiLedSay({ chord: 0, trunc: 1, shift: 0, at: { trunc: { n: 1, m: 1 } } });
          pk = { a, b, oa: midiLedOpt(a), ob: midiLedOpt(b) }; } finally { song = o0; MEA_NO = null; }
        o.pk = pk;
        return o; }, D);
      const want3 = gen && gen.LEDGER_EXPECT, z = { chord: 0, trunc: 0, shift: 0, at: {} };
      T(r && !r.err && J(r.led) === J(want3) && J(r.tab) === J(want3),
        'I3① MIDI 导入台账三类计数（midi_ledger.mid）：并成和音 2 · 截短的重叠音 1 · 量化位移超过半格 2，首处第 1 / 2 / 3 小节；MIDI 转 TAB 同一份量化、台账相同（修前没有 led）', J(r));
      T(r && J(r.self && r.self.straight) === J(z) && J(r.self && r.self.trip) === J(z),
        'I3② 自家导出再导入（直拍谱、三连谱）：台账三类都是 0', J(r && r.self));
      const u = (r && r.ui) || {}, rc = u.rec || {};
      T(u.nx === true && rc.t === '已导入 3 小节 · 近似 5 音 · 第 1 小节' && rc.jump && rc.jump.m1 === 0 && rc.tip === '并成和音 2、截短重叠音 1、位移超半格 2（首处第 1 小节）'
        && /近似 5 音/.test(u.dom) && u.title === rc.tip && !u.title2 && u.tj === '0-0' && !/近似|并成和音/.test(rc.m || ''),
        'I3③ 导入报告：新外壳提示条短文「近似 5 音 · 第 1 小节」（v70.8.1 审核修 验收 F3：收短，三类明细并成和音 / 截短重叠音 / 位移超半格放悬停、下一条提示不带）、「第 1 小节」可点跳转；toastSay 第 1 参（旧外壳原文）不带台账', J(u));
      const pk = (r && r.pk) || {};
      T(pk.a && pk.a.t === ' · 近似 2 音 · 第 2 小节' && pk.a.m === 2 && pk.oa && pk.oa.jump && pk.oa.jump.m1 === 2 && pk.b && pk.b.t === ' · 近似 1 音 · 弱起小节' && pk.b.m === null && pk.ob && !pk.ob.jump,
        'I3③ 弱起谱的小节称呼按谱面编号（v70.8.1 审核修 验收 F2）：首处在下标 2 的小节＝「第 2 小节」、跳到下标 2；首处在弱起小节＝「弱起小节」、不做跳转钮（修前写「第 3 小节」「第 1 小节」）', J(pk));
      /* 旧外壳 / ?next=0：原文不动 */
      const ui2 = [];
      for (const q of ['shell=classic', 'next=0']) {
        const Q = await open(q); await EV(Q.pg, PAGE);
        ui2.push(await EV(Q.pg, d => { const rec = [], s0 = window.toastSay;
          window.toastSay = function (m, op) { rec.push({ m: String(m), t: (op && op.t) || '' }); return s0.apply(this, arguments); };
          try { showMidiImport(parseSMF(__u8(d.led))); document.getElementById('mi-go').click(); } catch (e) { rec.push({ err: e.message }); } finally { window.toastSay = s0; }
          const ts = document.getElementById('toast'); return { on: flowOn(), nx: flowNx(), rec: rec[0] || null, dom: ts ? ts.textContent : '' }; }, D));
      }
      const [cl, n0] = ui2;
      T(cl && cl.on === false && cl.rec && cl.rec.m === rc.m && cl.dom === rc.m && !/近似/.test(cl.dom)
        && n0 && n0.on === true && n0.nx === false && n0.rec && n0.rec.t === '已导入 3 小节' && !/近似/.test(n0.dom),
        'I3③ 旧外壳（?shell=classic）显示原文（与新外壳同一个第 1 参、不带台账）；?next=0 短文仍是「已导入 3 小节」（零差异）', J(ui2));
    }

    if (want('I4')) {
      const r = await EV(P.pg, d => {
        const o = {};
        const src = __trip(), rt = __rt(src);
        o.self = { src: __fmt(src.measures.map(m => m.voxes[0])), got: __fmt(rt.song.measures.map(m => m.voxes[0])), cmp: songCompare(src, rt.song, 0).score };
        const h = buildSongFromMIDI(parseSMF(__u8(d.trip)), { mode: 'single', a: 0 });
        const ideal = []; d.ideal.forEach(([s, l, m]) => ideal.push(Math.floor(s / 4) + ':' + (+((s % 4).toFixed(3))) + ':' + m));
        const o0 = song; let be = -1; try { song = h.song; be = beatErrors().length; } finally { song = o0; }
        o.human = { cols: __fmt(h.song.measures.map(m => m.voxes[0])), on: __on(h.song), ideal, be };
        /* 内置示例《小步舞曲》（PRESETS 里带三连音的那份） */
        const pi = PRESETS.findIndex(p => /小步舞曲/.test(p.name)), ps = pi >= 0 ? PRESETS[pi].make() : null;
        if (ps) { const r2 = __rt(ps); o.minuet = { pi, cols: __fmt(r2.song.measures.map(m => m.voxes[0])) }; }
        return o; }, D);
      const s = (r && r.self) || {};
      T(s.src && s.got === s.src && s.cmp === 1 && /1:8t3 2:8t3 3:8t3/.test(s.got) && /5:4t3 6:4t3 5:4t3/.test(s.got) && /1:16t3 2:16t3 3:16t3/.test(s.got),
        'I4① 自家导出再导入：八分三连 / 四分三连（两拍 3 列）/ 十六分三连（半拍 3 列）逐列同原谱、tup=3，逐事件 score＝1（修前三连按十六分网格错位、丢音）', J(s));
      const h = (r && r.human) || {}, hc = (h.cols || '').split('|');
      const EXP = ['1:8t3 2:8t3 3:8t3 4:8 5:8 6:8t3 5:8t3 4:8t3 3:4', '2:4t3 3:4t3 4:4t3 5:16t3 6:16t3 5:16t3 4:16t3 3:16t3 4:16t3 3:4',
        '1:16 2:16 3:16 4:16 0:8t3 2:8t3 3:8t3 4:2', '5:8 6:16t3 7:16t3 1:16t3 2:4 1:4. 0:8'];
      T(J(h.on) === J(h.ideal) && h.ideal && h.ideal.length === 32 && J(hc) === J(EXP) && h.be === 0,
        'I4② 脚本生成的人性化 MIDI（±10 tick、时值 80–95%）：32 个音起拍与理想谱逐个相同；八分三连 / 四分三连 / 十六分三连（整拍六连、半拍三连）/ 带休止的三连拍写 tup=3，直拍不写；无节拍错误', J(h));
      const m = (r && r.minuet) || {};
      T(/6:8t3 7:8t3 1:8t3/.test(m.cols || ''), 'I4③ 内置示例《小步舞曲》（倚音＋三连音）自家导出再导入：第 9 小节那一拍是 6 7 1 八分三连', J(m).slice(0, 600));
      /* I4④⑤ v70.8.1 审核修（compat M1 / M2） */
      const r2 = await EV(P.pg, d => {
        const smfOf = (notes, beats) => ({ format: 1, division: 480, tracks: [{ nameB: null, notes }], tempo: 100, ts: { beats, unit: 4 }, keySf: 0, title: 'x', pickup: 0 });
        const tails = {};
        for (const [k, cs] of Object.entries(d.tails)) {
          const s = buildSongFromMIDI(smfOf(cs.notes, 4), cs.mode === 'split' ? { mode: 'split', a: 0, split: 60 } : { mode: 'vocal', a: 0 }).song, bad = [];
          s.measures.forEach((mm, mi) => mm.voxes.forEach((cols, vi) => {
            const sum = cols.reduce((a, c) => a + beatsOf(c, s.unit), 0); if (Math.abs(sum - s.beats) > 1e-6) bad.push('m' + (mi + 1) + 'v' + vi + ' 和 ' + sum.toFixed(4));
            let i = 0; while (i < cols.length) { if (cols[i].tup !== 3) { i++; continue; } let j = i; while (j < cols.length && cols[j].tup === 3) j++;
              if ((j - i) % 3) bad.push('m' + (mi + 1) + 'v' + vi + ' 连音段 ' + (j - i) + ' 列');
              for (let a = i; a + 2 < j; a += 3) if (!(cols[a].dur === cols[a + 1].dur && cols[a].dur === cols[a + 2].dur)) bad.push('m' + (mi + 1) + 'v' + vi + ' 混时值'); i = j; } }));
          tails[k] = { got: __fmt(s.measures.flatMap(mm => mm.voxes)), bad };
        }
        const hums = d.hums.map(h => JSON.stringify(buildSongFromMIDI(smfOf(h.notes, h.beats), { mode: 'vocal', a: 0 }).song.measures));
        /* 附点八分＋十六分、十六分早 30 tick（审核 p12）：单起点落在 0.69 的拍孤立 → 直拍；量化过的孤立「♩♪」三连（自家导出）免佐证、仍认三连 */
        const fp = __fmt(buildSongFromMIDI(smfOf([{ midi: 60, start: 0, dur: 320 }, { midi: 62, start: 330, dur: 140 }, { midi: 64, start: 480, dur: 460 }, { midi: 65, start: 960, dur: 940 }], 4), { mode: 'vocal', a: 0 }).song.measures.map(mm => mm.voxes[0]));
        const V = __V, iso = __rt(__S([[V(1, 4), V(2, 4, { tup: 3 }), V(3, 8, { tup: 3 }), V(4, 4), V(5, 4)]]));
        return { tails, hums, fp, iso: __fmt(iso.song.measures.map(mm => mm.voxes[0])) };
      }, { tails: TAILS, hums: HUMS });
      const tl = (r2 && r2.tails) || {};
      T(r2 && !r2.err && Object.keys(TAILS).every(k => tl[k] && !tl[k].bad.length && tl[k].got === TAILS[k].want),
        'I4④ 最后一个音结束在三连区中间（其后没有音）：补休止到该区末尾、连音块恰好 3 列、每小节时值和＝拍号——两个三连八分收尾（量化 / 人性化）、半拍十六分三连收尾、钢琴分手左手稀疏（修前该区只出 1–2 列，和 3.979 / 3.958 拍）',
        J(r2 && r2.err ? r2 : tl));
      const hh = r2 && r2.hums ? crypto.createHash('sha1').update(r2.hums.join('\n')).digest('hex') : '';
      T(hh === STRAIGHT_V708 && r2.fp === '1:8. 2:16 3:4 4:2' && r2.iso === '1:4 2:8t3~ 2:8t3 3:8t3 4:4 5:4',
        'I4⑤ 直拍人性化不判三连：固定种子直拍随机谱 48 份（±30 / ±40 tick）导入的 measures 与 v70.8 逐字节同（sha1）；附点八分＋十六分（十六分早 30 tick）＝1/8. 2/16（同 v70.8）；量化过的孤立「♩♪」三连照旧认（修前 14 份判成三连、附点八分＋十六分记成三连）',
        J({ sha1: hh, want: STRAIGHT_V708, fp: r2 && r2.fp, iso: r2 && r2.iso }));
    }

    if (want('I5')) {
      const r = await EV(P.pg, d => {
        const N = d.hum.map(([s, l, m]) => ({ midi: m, start: Math.round(s * 480), dur: Math.round(l * 480) }));
        const q1 = quantizeToCols(N, 480, 4, 4, 60, { legato: 0.45 }), q2 = quantizeToCols(N, 480, 4, 4, 60);
        const t = buildSongFromMIDI(parseSMF(__u8(d.trip)), { mode: 'guitar', a: 0 });
        return { hum: __fmt(q1.measures), hk: Object.keys(q1).join(','), plain: __fmt(q2.measures), pk: Object.keys(q2).join(','),
          tab: __fmt(t.song.measures.map(m => m.tabs[0])), tup: t.song.measures.some(m => (m.tabs[0] || []).some(c => c.tup)) }; }, Object.assign({ hum: HUM_N }, D));
      T(r && r.hum === HUM_COLS && r.plain === HUM_COLS && r.hk === 'measures,skipped' && r.pk === 'measures,skipped',
        'I5 哼唱路径不变：quantizeToCols 只传 legato（哼唱）/ 不传选项时三连样音逐列同 v70.8 冻结值，结果键只有 measures / skipped（不开三连、不记台账）', J(r));
      T(r && r.tab === TAB_COLS && r.tup === false,
        'I5 MIDI 转 TAB 不开三连识别：人性化三连夹具导入吉他谱，TAB 列逐列同 v70.8 冻结值、没有 tup', J(r && { tab: r.tab, tup: r.tup }));
    }
  }
};
