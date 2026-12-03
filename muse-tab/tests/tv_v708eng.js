'use strict';
/* v70.8a 版面组 P1 顺延与 P2 顺带（规格 docs/spec-2026-12-v708.md §4.1 tv_v708eng：TB1 / TB4 / TB8 / TB11 / JP8 / L2 / JP15 / 字体）。
   主套件只加载段文件并汇总（tests/v708/harness.js）；断言写在段文件里：
     v708/eng.js  版面组  E1 E2 E3 E4 E5 E6 E7
   env：MUSETAB_URL 被测页（缺省 ../index.html）· ONLY＝段名或断言编号 · CHROMIUM_PATH。 */
require('./v708/harness.js').runSuite('tv_v708eng', ['eng.js']);
