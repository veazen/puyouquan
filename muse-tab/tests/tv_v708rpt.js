'use strict';
/* v70.8a 房号 / 反复次数 / 导航文字（规格 docs/spec-2026-12-v708.md §4.1 tv_v708rpt：F3）。
   主套件只加载段文件并汇总（tests/v708/harness.js）；断言写在段文件里：
     v708/rpt.js  记谱字段组  V1 V2 V2b V3 V3b V4 V4b V5 V6 V7
   env：MUSETAB_URL 被测页（缺省 ../index.html）· ONLY＝段名或断言编号 · CHROMIUM_PATH。 */
require('./v708/harness.js').runSuite('tv_v708rpt', ['rpt.js']);
