'use strict';
/* tv_v708mark · art 段（记谱字段组 A：T8 组合演奏法，含 Below 字形 D-32；规格 §1.6 / §2.5 / §4.1）。第 0 步空壳，断言由记谱字段组写在本文件。
   R1  合法组合表与 articNorm（未知值保留）
   R2  叠放次序几何：A 组贴符头；保持跳音点在内、横线在外；预组合字形 5 种 × Above / Below；记号在符头下方用 *Below 字形（V708.artBelow）
   R3  detached-legato 拆 / 合往返
   R4  播放系数相乘（时值系数 × 力度系数）
   R5  旧外壳点另一组仍替换、点到 artic2 的按钮删 artic2
   接口（第 0 步已合入，index.html）：articNorm(col)（数据规整，migrate 已调；toggleMark 两外壳写后都调它）。 */
module.exports = {
  seg: 'mark_art', owner: '记谱字段组', ids: ['R1', 'R2', 'R3', 'R4', 'R5'],
  run: async ctx => {}
};
