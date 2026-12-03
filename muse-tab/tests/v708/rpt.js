'use strict';
/* tv_v708rpt（记谱字段组 A：F3 房号 / 反复次数 / 导航文字 / 第一房收钩 / 圣母颂播 3 遍；规格 §1.7 / §2.6 / §4.1）。第 0 步空壳，断言由记谱字段组写在本文件。
   V1  voltaNo ↔ volta 同步（volta＝voltaNo[0]≥2?2:1）与 migrate（不一致删 voltaNo）
   V2  「1, 2.」括线文字、一组房子末小节带 repeatEnd 时收钩（V708.voltaHook）
   V2b 第 2 房与第 3 房相邻：两条括线、各有竖钩与编号（按 voltaKey 分组）
   V3  圣母颂播 3 遍（事件序）
   V3b 几房各带 repeatEnd、D.C. 跳回只奏末房
   V4  无新字段时 playOrderOf 逐事件同 v70.7
   V4b 强制新路径跑 56 份样本＋D.C. / D.S. 带房子小样，逐事件等于老路径
   V5  ×N 留位与印字（rptN）
   V6  navTxt esc / xesc、超长显示截断、数据不截
   V7  导出 <ending number="1, 2">、<repeat times>、导航 <words> 往返
   接口（第 0 步已合入，index.html）：v708Orphans（migrate 的 voltaNo / rptN 孤儿规则）；SAN_NUM / SAN_FREE 已登记 voltaNo / rptN / navTxt。 */
module.exports = {
  seg: 'rpt', owner: '记谱字段组', ids: ['V1', 'V2', 'V2b', 'V3', 'V3b', 'V4', 'V4b', 'V5', 'V6', 'V7'],
  run: async ctx => {}
};
