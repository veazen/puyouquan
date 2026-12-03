'use strict';
/* tv_v708mark · acc 段（记谱字段组 A：T14 提示性临时记号＋JP1 导入半、G6 括号提示；规格 §2.1 / §2.2 / §4.1）。第 0 步空壳，断言由记谱字段组写在本文件。
   A1  新外壳新建（realCreate，nwP2A 门控）写 song.accCour:1；旧外壳 / ?next=0 / 预设 / NWB.build 直调不写
   A2  R1 几何：上一小节 ♯F、本小节 F 印 ♮、第二个 F 不印；G 调样例（五线谱印 ♯、简谱印 ♮）；转调样例（C 调 F♯ → 下一小节 G 调 F♯ 不印）；
       换谱号样例（同一谱位不同音高不印）；连音线样例（F♯ 连进来、后面未连的 F 印 ♮，续音本身不印且不占首音）
   A3  导入 fixtures/v708/st_acc_courtesy.musicxml / jp_acc_courtesy.musicxml：源谱印的 ⊆ 引擎印的 ∪ accShow（记号与括号一起比）、'n' 计数、导入后无 _accSrc 键
   A4  导出 <accidental cautionary="yes">（2 再加 parentheses）、acc 'n' 写 natural；位置过 XSD（<dot> 之后、<time-modification> 之前）、往返相等
   G1  (♯) 括号字形 U+E26A / U+E26B 包住、每声部一次、同时起拍的同度音不印括号
   接口（第 0 步已合入）：accPrevAlt(mi, vi)（index.html，现返回空表）——本组实现；版面组 jpAccPlan 只读它（o.prev）与 accShow（force / paren）。 */
module.exports = {
  seg: 'mark_acc', owner: '记谱字段组', ids: ['A1', 'A2', 'A3', 'A4', 'G1'],
  run: async ctx => {}
};
