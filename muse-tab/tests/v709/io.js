'use strict';
/* tv_v709io · 互通段（互通线：TB2 扫弦 / 琶音 / 切音导出导入、TB7 导入侧；回滚常量 V709IO；规格 §5、§5.5）。第 0 步空壳，断言由互通线写在本文件。
   I0X ^const V709IO = \{[^}]*\};$ 恰 1 处、键名逐字、全为 1 · IO1–IO5 必红（IO1 加计数后才红）· IO6 V709IO 各键置 0 对 v70.8.1 页逐字节 · IO7 钢琴拆分样本逐字节 ·
   IO8 music21 读扫弦（tv_extread 加 X4）。夹具 tb_strum / tb_strum_mute 由 tests/fixtures/notation/gen.js 生成。断言一律用 gateT(ctx)。 */
module.exports = {
  seg: 'io', owner: '互通线', ids: ['I0X', 'IO1', 'IO2', 'IO3', 'IO4', 'IO5', 'IO6', 'IO7', 'IO8'],
  run: async ctx => {}
};
