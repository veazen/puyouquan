'use strict';
/* v70.9 集成（规格 docs/spec-2026-12-v709.md §7.1 tv_v709int：I0、N3′、N4′①②、Z′、Z′b、C1）。
   主套件只加载段文件并汇总（复用 tests/v708/harness.js 的 runSuite）；断言写在段文件里：
     v709/int.js  集成人  I0 N3′ N4′ Z′ Z′b C1（随各包合入补）
   翻门：tests/v709/keys.js 的 GATED / gate(id) / gateT(ctx)。env：MUSETAB_URL · ONLY · CHROMIUM_PATH · V709_GATE=all。 */
require('./v708/harness.js').runSuite('tv_v709int', ['../v709/int.js']);
