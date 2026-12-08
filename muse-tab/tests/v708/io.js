'use strict';
/* tv_v708fn · 互通段（互通并行线，v70.8b：S2-17 (a) MIDI 导入台账＋(b) 三连音识别；规格 §2.17 / §4.1）。
   夹具：tests/fixtures/v708/gen_midi.js 生成的 midi_ledger.mid / midi_trip_human.mid（固定种子，`--check` 可复现；本段先跑一遍 --check）。
   I3  MIDI 导入台账三类计数（quantizeToCols opt.led → buildSongFromMIDI 的 led）：
       ① midi_ledger.mid：并成和音 2（琶音式和弦里起点差 ≥1/16 拍的两个音；差 5 tick 的人性化和弦不算）、截短的重叠音 1、量化位移超过半格 2，
          首处分别第 1 / 2 / 3 小节（led.at）；MIDI 转 TAB 同一份量化，台账相同；
       ② 自家导出再导入（§1.1 口径）：直拍谱、三连谱台账三类都是 0；
       ③ 导入报告：新外壳（flowNx）独立导入弹窗「导入」后提示条短文带「近似 5 个音：并成和音 2、截短重叠音 1、位移超半格 2（首处第 1 小节）」，
          「第 1 小节」做成跳转钮（toastJump）；旧外壳（?shell=classic）显示的仍是原文（toastSay 第 1 参，不含台账）；?next=0 短文仍是「已导入 3 小节」。
       修前：buildSongFromMIDI 没有 led（新功能，修前不存在），提示条没有台账
   I4  三连识别（opt.tup，只 MIDI 导入路径开）再导入写 tup=3：
       ① 自家导出：八分三连 / 四分三连（两拍 3 列 dur 4）/ 十六分三连（半拍 3 列 dur 16）与直拍混排的谱 exportMIDI → 再导入，逐列（音级:时值:连音）与原谱相同、逐事件 score＝1；
       ② 脚本生成的人性化 MIDI（midi_trip_human.mid：±10 tick 抖动、时值 80–95%）：32 个音的起拍（小节:拍位:MIDI）与理想谱逐个相同，三连拍写 tup=3、直拍不写，小节无节拍错误；
       ③ 内置示例《小步舞曲》（第 9 小节倚音＋三连音）自家导出再导入：那一拍是 6 7 1 三个八分三连。
       修前：按十六分网格量化，三连错位（1/3 拍落到 1/4 拍）、十六分三连丢音，① ② ③ 都红
   I5  哼唱路径不变：quantizeToCols 只传 legato（哼唱）与不传选项时逐列同 v70.8（冻结值）、结果键只有 measures / skipped；
       MIDI 转 TAB 不开三连（人性化三连夹具导入吉他谱 TAB 列逐列同 v70.8 冻结值、没有 tup）。修前同样绿（守护断言） */
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
/* 冻结值：v70.8（v708b-base 76ef21e）页面上同一输入的结果（I5 守哼唱 / TAB 路径不变） */
const HUM_N = [[0, 1 / 3, 60], [1 / 3, 1 / 3, 62], [2 / 3, 1 / 3, 64], [1, 2 / 3, 65], [5 / 3, 1 / 3, 67], [2, 1 / 6, 69], [2 + 1 / 6, 1 / 6, 71], [2 + 2 / 6, 1 / 6, 72], [2.5, 0.5, 74], [3, 1, 72]];
const HUM_COLS = '1:16 2:8 3:16 4:8. 5:16 6:16 1:16 2:8 1:4';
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
        window.toastSay = function (m, op) { rec.push({ m: String(m), t: (op && op.t) || '', jump: (op && op.jump) || null }); return s0.apply(this, arguments); };
        try { showMidiImport(parseSMF(__u8(d.led))); document.getElementById('mi-go').click(); } catch (e) { rec.push({ err: e.message }); } finally { window.toastSay = s0; }
        const ts = document.getElementById('toast');
        o.ui = { rec: rec[0] || null, dom: ts ? ts.textContent : '', tj: ts && ts.querySelector('.flw-tj') ? ts.querySelector('.flw-tj').dataset.tj : '', nx: flowNx() };
        return o; }, D);
      const want3 = gen && gen.LEDGER_EXPECT, z = { chord: 0, trunc: 0, shift: 0, at: {} };
      T(r && !r.err && J(r.led) === J(want3) && J(r.tab) === J(want3),
        'I3① MIDI 导入台账三类计数（midi_ledger.mid）：并成和音 2 · 截短的重叠音 1 · 量化位移超过半格 2，首处第 1 / 2 / 3 小节；MIDI 转 TAB 同一份量化、台账相同（修前没有 led）', J(r));
      T(r && J(r.self && r.self.straight) === J(z) && J(r.self && r.self.trip) === J(z),
        'I3② 自家导出再导入（直拍谱、三连谱）：台账三类都是 0', J(r && r.self));
      const u = (r && r.ui) || {}, rc = u.rec || {};
      T(u.nx === true && rc.t === '已导入 3 小节；近似 5 个音：并成和音 2、截短重叠音 1、位移超半格 2（首处第 1 小节）' && rc.jump && rc.jump.m1 === 0
        && /近似 5 个音/.test(u.dom) && u.tj === '0-0' && !/近似|并成和音/.test(rc.m || ''),
        'I3③ 导入报告：新外壳提示条短文计数点名三类、「第 1 小节」可点跳转；toastSay 第 1 参（旧外壳原文）不带台账', J(u));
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
