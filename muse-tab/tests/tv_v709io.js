'use strict';
/* v70.9 互通线 TB2 / TB7 导入侧（规格 docs/spec-2026-12-v709.md §5.5、§7.1 tv_v709io：I0X、IO1–IO8）。
   主套件只加载段文件并汇总（复用 tests/v708/harness.js 的 runSuite）；断言写在段文件里：
     v709/io.js  互通线  I0X IO1–IO8
   翻门：tests/v709/keys.js 的 GATED / gate(id) / gateT(ctx)。env：MUSETAB_URL · ONLY · CHROMIUM_PATH · V709_GATE=all。 */
require('./v708/harness.js').runSuite('tv_v709io', ['../v709/io.js']);
