'use strict';
/* tv_v708mark · 版面段（版面组 B：JP1 显示半、DYN_PRE 预组合 / 括号力度、JP2 简谱跳音；规格 §2.8 / §2.9 / §2.12 / §4.1）。第 0 步空壳，断言由版面组写在本文件。
   J1  fixtures/notation/jp_acc_carry：按 GB 进位读出的音高＝voxMidi（含和音，含调号非 C 样例），渲染读数 53 处归 0（V708.jpAcc 置 0 回落）
   J2  没补 ♮ 的列宽不变
   P1  预组合字形命中表、括号力度 (pp) 用 U+E542 / E543、data-dyn 存原值（V708.dynPre 置 0 回落）
   S1  简谱跳音非 circle（articStaccatissimoWedgeAbove）、顿音竖楔 U+E4AA，与同列八度点纵距 ≥4（V708.jpStacc）
   接口（第 0 步已合入，index.html）：dynGlyphSVG(v, x, y)——DYN_PRE 只改它；accPrevAlt(mi, vi) 与 col / adds[i].accShow——jpAccPlan 只读（o.prev / force / paren）。 */
module.exports = {
  seg: 'mark_lay', owner: '版面组', ids: ['J1', 'J2', 'P1', 'S1'],
  run: async ctx => {}
};
