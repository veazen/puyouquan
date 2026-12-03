'use strict';
/* tv_v708mark · dyn 段（记谱字段组 A：T7 / N5 第二力度 / 表情、L1 力度「同一时段」；规格 §1.5 / §2.3 / §2.4 / §4.1）。第 0 步空壳，断言由记谱字段组写在本文件。
   D1  dynPut 四类表＋顺序规整（'<' 后点 f → dyn=f / dyn2='<'，To 随移）
   D2  导入 fixtures/v708/st_dyn_multi.musicxml（含源谱先发夹后力度）：发夹同列、lossy.tdyn / lossy.wedge 归 0
   D3  剥 dyn2 / dyn2To 后与 v70.7 导入的差异＝v70.7 报告点名处（D-9）
   D4  播放 / MIDI 同一时刻按类别序（d 先）处理，h 类按 To 走渐变
   D5  导出两条 <direction>（同 offset、d 先）往返相等
   D6  dyn2To 越界 / 指错时按单音记号、导出无孤立 wedge start
   D7  旧外壳覆盖 dyn 后 dynNorm（老谱零差异）
   L1  宿主第 1 拍 f、层第 2 拍 p：f 在上、p 在下（V708.l1 置 0 回落）
   接口（第 0 步已合入，index.html）：dynsOf(col)（现返回 [{v:dyn, to:dynTo||null, k:'dyn'}]，本组补 dyn2 与用时校验）、dynCat / dynNorm（数据规整，migrate 已调）、
   dynGlyphSVG(v, x, y)（drawDyn 画「字」的唯一出口；本组改布局只动调用处位置，字形归版面组 DYN_PRE）。 */
module.exports = {
  seg: 'mark_dyn', owner: '记谱字段组', ids: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'L1'],
  run: async ctx => {}
};
