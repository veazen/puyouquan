'use strict';
/* tv_v708int · 记谱字段组段（v70.8a 的 D-31 删除清单；v70.8b 增 L3 / L4 / L5；规格 §1.9 / §2.7 / §4.1）。第 0 步空壳，断言由记谱字段组写在本文件。
   N2b 连音拆分后半截 / 拆段副本 / 变休止三处不留 artic2 / dyn2 / dyn2To / accShow（含 adds[i].accShow）
   X1  （b）层谱号副本 layClefPut：恰在该拍起拍的列 / hid 休止切开 / 下一小节第 0 列
   X2  （b）层随宿主改名 voxRename
   X3  （b）trem2Ok 加 !trem2N(b)；migrate 对 src 只查类型与长度；服务端 trem2 / src 不按值域拒收 */
module.exports = {
  seg: 'int_a', owner: '记谱字段组', ids: ['N2b', 'X1', 'X2', 'X3'],
  run: async ctx => {}
};
