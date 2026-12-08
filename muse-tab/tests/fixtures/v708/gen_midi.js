'use strict';
/* v70.8b 互通并行线（规格 docs/spec-2026-12-v708.md §2.17 S2-17 (a)(b)、§4.1 tv_v708fn I3 / I4）脚本生成的 MIDI 小样——可复现：
     node muse-tab/tests/fixtures/v708/gen_midi.js           重写本目录的 midi_*.mid
     node muse-tab/tests/fixtures/v708/gen_midi.js --check   只比对：与磁盘上的文件逐字节相同退出 0，否则列出不同的文件并退出 1
   纯 Node、无依赖、不写时间戳；「人性化」用固定种子的伪随机（mulberry32），跑几遍输出逐字节相同。SMF format 1、TPQ 480、♩=100、4/4、C 调：
   第 0 轨＝指挥轨（曲名 / 速度 / 拍号 / 调号），第 1 轨＝音符（轨名「旋律」）。断言与期望值写在 tests/v708/io.js。
   ① midi_trip_human.mid（I4 人性化三连）：4 小节，八分三连 / 四分三连 / 十六分三连（整拍六连与半拍三连）/ 前面带休止的八分三连，与直拍八分 / 十六分 / 四分 / 二分混排；
      每个起点 ±10 tick 抖动（±12.5 毫秒）、时值 80–95%（略断开）、力度 70–100。期望：三连拍写 tup=3（四分三连 3 列 dur 4、八分三连 dur 8、十六分三连 dur 16），
      直拍不出 tup；与「理想谱」（TRIP_IDEAL，不抖动）逐事件比对 score＝1（小节:拍位:音高）。v70.8 页按十六分网格量化：三连错位、十六分三连丢音。
   ② midi_ledger.mid（I3 导入台账三类）：m1 琶音式和弦 C4@0 / E4@30 / G4@50 tick（E4、G4 起点离 C4 ≥1/16 拍却量化到同一格 → 并成和音 2）
      ＋人性化和弦 D4@480 / F4@485（5 tick，不算）＋二分 A4；m2 C5 从第 1 拍按住 3 拍，第 2、3 拍 D5 / E5 进来（C5 被截短 → 截短的重叠音 1）；
      m3 F4 只响 20 tick 后接休止（最短补到一格，终点位移 0.21 拍）、G4 响 1.35 拍后接休止（吸附成四分，终点位移 0.35 拍）→ 量化位移超过半格 2；A4 四分照原样。
      期望 led＝{chord:2, trunc:1, shift:2}，首处分别在第 1 / 2 / 3 小节。 */
const fs = require('fs'), path = require('path');
const TPQ = 480;
const vlq = n => { const s = [n & 0x7f]; n >>= 7; while (n) { s.push((n & 0x7f) | 0x80); n >>= 7; } return s.reverse(); };
const str = t => [...Buffer.from(t, 'utf8')];
const trk = evs => {   /* evs: [{t 绝对 tick, d: 字节数组, o 同 tick 次序}] */
  evs = evs.slice().sort((a, b) => a.t - b.t || a.o - b.o);
  const out = []; let last = 0;
  evs.forEach(e => { out.push(...vlq(e.t - last), ...e.d); last = e.t; });
  out.push(0, 0xFF, 0x2F, 0);
  return [0x4D, 0x54, 0x72, 0x6B, (out.length >>> 24) & 255, (out.length >> 16) & 255, (out.length >> 8) & 255, out.length & 255, ...out];
};
const smf = (title, notes) => {
  const us = Math.round(60000000 / 100);
  const t0 = trk([{ t: 0, o: 0, d: [0xFF, 0x03, ...vlq(str(title).length), ...str(title)] },
    { t: 0, o: 1, d: [0xFF, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] },
    { t: 0, o: 2, d: [0xFF, 0x58, 4, 4, 2, 24, 8] }, { t: 0, o: 3, d: [0xFF, 0x59, 2, 0, 0] }]);
  const ev = [{ t: 0, o: 0, d: [0xFF, 0x03, ...vlq(str('旋律').length), ...str('旋律')] }];
  notes.forEach(n => { ev.push({ t: n.t, o: 2, d: [0x90, n.m, n.v || 90] }, { t: n.t + n.d, o: 1, d: [0x80, n.m, 0] }); });
  const t1 = trk(ev);
  return Buffer.from([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, (TPQ >> 8) & 255, TPQ & 255, ...t0, ...t1]);
};
/* 固定种子伪随机 */
const rng = (seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20261208);
/* ① 理想谱（拍为单位）：[起拍, 长（拍）, MIDI]；C4=60 */
const C = 60, D = 62, E = 64, F = 65, G = 67, A = 69, B = 71, C5 = 72;
const TRIP_IDEAL = [
  /* m1：八分三连 C D E · 八分 F G · 八分三连 A G F · 四分 E */
  [0, 1 / 3, C], [1 / 3, 1 / 3, D], [2 / 3, 1 / 3, E], [1, 0.5, F], [1.5, 0.5, G], [2, 1 / 3, A], [2 + 1 / 3, 1 / 3, G], [2 + 2 / 3, 1 / 3, F], [3, 1, E],
  /* m2：四分三连 D E F（两拍）· 十六分六连 G A G F E F · 四分 E */
  [4, 2 / 3, D], [4 + 2 / 3, 2 / 3, E], [4 + 4 / 3, 2 / 3, F], [6, 1 / 6, G], [6 + 1 / 6, 1 / 6, A], [6 + 2 / 6, 1 / 6, G], [6 + 3 / 6, 1 / 6, F], [6 + 4 / 6, 1 / 6, E], [6 + 5 / 6, 1 / 6, F], [7, 1, E],
  /* m3：十六分 C D E F · 八分三连（休止）D E · 二分 F */
  [8, 0.25, C], [8.25, 0.25, D], [8.5, 0.25, E], [8.75, 0.25, F], [9 + 1 / 3, 1 / 3, D], [9 + 2 / 3, 1 / 3, E], [10, 2, F],
  /* m4：八分 G＋半拍十六分三连 A B C5 · 四分 D · 二分 C */
  [12, 0.5, G], [12.5, 1 / 6, A], [12.5 + 1 / 6, 1 / 6, B], [12.5 + 2 / 6, 1 / 6, C5], [13, 1, D], [14, 2, C],
];
const human = TRIP_IDEAL.map(([s, l, m]) => {
  const j = Math.round((rng() * 2 - 1) * 10), f = 0.80 + rng() * 0.15, v = 70 + Math.floor(rng() * 31);
  return { t: Math.max(0, Math.round(s * TPQ) + j), d: Math.max(10, Math.round(l * TPQ * f)), m, v };
});
/* ② 台账三类 */
const LEDGER = [
  { t: 0, d: 480, m: C }, { t: 30, d: 450, m: E }, { t: 50, d: 430, m: G },          // 琶音式和弦 → 并成和音 2
  { t: 480, d: 480, m: D }, { t: 485, d: 475, m: F },                                 // 人性化和弦（差 5 tick，不算）
  { t: 960, d: 960, m: A },
  { t: 1920, d: 1440, m: C5 }, { t: 2400, d: 480, m: D + 12 }, { t: 2880, d: 960, m: E + 12 },   // C5 按住 3 拍 → 截短 1
  { t: 3840, d: 20, m: F }, { t: 4320, d: 648, m: G }, { t: 5280, d: 480, m: A },     // 位移超过半格 2
];
const OUT = [['midi_trip_human.mid', smf('人性化三连', human)], ['midi_ledger.mid', smf('导入台账', LEDGER)]];
module.exports = { TRIP_IDEAL, LEDGER_EXPECT: { chord: 2, trunc: 1, shift: 2, at: { chord: { n: 1, m: 1 }, trunc: { n: 1, m: 2 }, shift: { n: 1, m: 3 } } } };
if (require.main === module) {
  const check = process.argv.includes('--check'); let bad = 0;
  OUT.forEach(([f, buf]) => { const p = path.join(__dirname, f);
    if (check) { const old = fs.existsSync(p) ? fs.readFileSync(p) : null; if (!old || !old.equals(buf)) { bad++; console.log('✗ 与生成结果不同：' + f); } }
    else { fs.writeFileSync(p, buf); console.log('写 ' + f + '（' + buf.length + ' B）'); } });
  if (check) { console.log(bad ? bad + ' 个文件与 gen_midi.js 输出不同' : '全部 ' + OUT.length + ' 个文件与 gen_midi.js 输出逐字节相同'); process.exit(bad ? 1 : 0); }
}
