'use strict';
/* tv_v708fn · 和弦引擎段（和弦引擎与互通组 C，v70.8b：FN1 / FN2 / FN3 / FN11 / FN4、JP3、FN5＋FN6；规格 §2.13–§2.16 / §4.1）。第 0 步空壳（包 b 本轮不做），断言由 C 组写在本文件。
   F1  转调 fixture（含 keyToSig='text'）逐小节级数串、框宽＝vcDispW(name, mi)、构建器芯片按新调（V708.fnKey）
   F2  12 调 × 进行（♭2 ♭3 ♭6 ♭7、副属、♯4°7、斜线转位、♭5⁷ 三全音替代）换调 11 次级数不变、往返名逐字节不变（撤 tv_chordfix.js 豁免；V708.fnDn）
   F3  A- / A-7 / Am7-5 的 chordTones、kindXML、chordShapeStd('A-')＝chordShapeStd('Am')、music21 读小三（V708.sufNorm）
   F11 别名输入表：dim(maj7) 不发 dim7 的音、「2」的 chordIvOf 与 v70.7 相同、+9→#9
   F4  harmony kind / N.C. 往返
   I1  持续变拍逐小节拍号、irr 正确（JP3）
   I2  长音中途换和弦落 col.chords、导出 offset、music21 harmony 数相等（FN5＋FN6） */
module.exports = {
  seg: 'fn', owner: '和弦引擎组', ids: ['F1', 'F2', 'F3', 'F11', 'F4', 'I1', 'I2'],
  run: async ctx => {}
};
