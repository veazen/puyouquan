'use strict';
/* v70.9b 简谱 / 功能谱 / 六线谱行距与行内避让（规格 docs/spec-2026-12-v709.md §7.1 tv_v709jp：JS1–JS5、JA1、JH1、JG1–JG3、JC1、JL1、JB1–JB3、FN1–FN3、TB1–TB2）。
   主套件只加载段文件并汇总（复用 tests/v708/harness.js 的 runSuite）；断言写在段文件里：
     v709/jp.js   b 简谱组  JS1–JS5 JA1 JH1 JG1–JG3 JC1 JL1 JB1–JB3
     v709/fn.js   b 简谱组  FN1–FN3
     v709/tab.js  b 简谱组  TB1 TB2
   翻门：tests/v709/keys.js 的 GATED / gate(id) / gateT(ctx)。env：MUSETAB_URL · ONLY · CHROMIUM_PATH · V709_GATE=all。 */
require('./v708/harness.js').runSuite('tv_v709jp', ['../v709/jp.js', '../v709/fn.js', '../v709/tab.js']);
