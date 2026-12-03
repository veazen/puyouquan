'use strict';
/* tv_v708fn · 互通段（互通并行线，v70.8b：S2-17 (a) MIDI 导入台账＋(b) 三连音识别；规格 §2.17 / §4.1）。第 0 步空壳（包 b 本轮不做），断言由互通并行线写在本文件。
   I3  MIDI 导入台账三类计数（并成和音、截短的重叠音、量化位移超过半格）
   I4  三连八分 / 三连四分 / 十六分三连再导入 tup=3（只开 MIDI 路径 opt.tup）
   I5  哼唱路径不变 */
module.exports = {
  seg: 'io', owner: '互通并行线', ids: ['I3', 'I4', 'I5'],
  run: async ctx => {}
};
