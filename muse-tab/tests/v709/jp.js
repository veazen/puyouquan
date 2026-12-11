'use strict';
/* tv_v709jp · 简谱段（b 简谱组：jpStack / jpSky / jpArc / jpAv / jpHair / jpGb / JP4 jpBracket；规格 §3、§1.2、§7.2）。第 0 步空壳，断言由 b 写在本文件。
   不变量在 V709＝1 下跑，写死几何的在对应键置 0 下跑原期望；离屏一律显式 pageW 870。JL1（歌词锚点 M20＝0，HEAD 已 0）已预置在 keys.js 的 GATED；
   JS1 / JS3 / JA1 / JG1–JG3 / JC1 / JB1 为必红（§7.3），在第 0 步页（0a＋0b 合入后的集成分支页）上 V709_GATE=all 跑出。断言一律用 gateT(ctx)。 */
module.exports = {
  seg: 'jp', owner: 'b 简谱组', ids: ['JS1', 'JS2', 'JS3', 'JS4', 'JS5', 'JA1', 'JH1', 'JG1', 'JG2', 'JG3', 'JC1', 'JL1', 'JB1', 'JB2', 'JB3'],
  run: async ctx => {}
};
