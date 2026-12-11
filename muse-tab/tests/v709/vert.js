'use strict';
/* tv_v709eng · 竖向段（a 竖向组：stEx / sysRes / sky / P16 / lyrVl / 登记 C1；规格 docs/spec-2026-12-v709.md §2、§1.1、§7.2）。第 0 步空壳，断言由 a 竖向组写在本文件。
   样本 SEED29＋STR11＋PRE16＋LAY6＋P6c 钢琴 JSON，离屏 pageW 870（§1.0）；V1–V3 / V13 的上界读 §2.1 撑满上限表（与 vjustPlan 同式），need 读 geom_census 的 inkNeed（0b 交）。
   V1＝A1 大谱表 · V2＝A2 有词谱表→下一谱表 · V13＝A3 其余相邻五线谱 · V3＝A4 系统间（P16 折算）· V4＝A5 / A6 撑满（逐页二选一，(b) 类页数只打印）· V5＝A7 页边 ·
   V6＝A11 报告 · V7 热排＝冷排（同对象连排；编辑器原地改一个音 A→B、再改回）· V8a 遍数 ≤3（≤2 遍占比打印）· V8b SKY_NC＝0 与人为不收敛（__v709NC）·
   V9 普查（A / B / J 新增 0、C17 ≤C17_MAX、新组不超 J_CAP）· V10＝A17 宿主休止 · V11 歌词段距 · V12 键单关（独立键与 pgMm 的可观测量）· V14＝A21 系统框不重叠。
   不变量 V7 / V8a / V12 / V14 已预置在 keys.js 的 GATED（写入断言的提交在第 0 步页上实跑确认，红了按 G-15 转修前红并移出）；V8b 随竖向组合入的同一提交进 GATED；
   其余编号由竖向组合入的同一提交加进 GATED。断言一律用 keys.js 的 gateT(ctx)（没翻门打 ℹ️ 实测值、记绿）。 */
module.exports = {
  seg: 'vert', owner: 'a 竖向组', ids: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8a', 'V8b', 'V9', 'V10', 'V11', 'V12', 'V13', 'V14'],
  run: async ctx => {}
};
