'use strict';
/* v70.8a 记谱字段与版面记号（规格 docs/spec-2026-12-v708.md §4.1 tv_v708mark：T14、G6、JP1、T7、L1、DYN_PRE、T8、JP2）。
   主套件只加载段文件并汇总（tests/v708/harness.js）；断言写在段文件里，各组只改自己的段文件：
     v708/mark_acc.js  记谱字段组  A1 A2 A3 A4 G1（T14 提示性临时记号、G6 括号提示）
     v708/mark_dyn.js  记谱字段组  D1 D2 D3 D4 D5 D6 D7 L1（T7 第二力度 / 表情、L1 力度同一时段）
     v708/mark_art.js  记谱字段组  R1 R2 R3 R4 R5（T8 组合演奏法、Below 字形）
     v708/mark_lay.js  版面组      J1 J2 P1 S1（JP1 显示半、DYN_PRE、JP2 简谱跳音）
   env：MUSETAB_URL 被测页（缺省 ../index.html）· ONLY＝段名或断言编号（逗号分隔）· CHROMIUM_PATH。修前红：MUSETAB_URL 指 bbd10c8 的页面复跑（§4.2）。 */
require('./v708/harness.js').runSuite('tv_v708mark', ['mark_acc.js', 'mark_dyn.js', 'mark_art.js', 'mark_lay.js']);
