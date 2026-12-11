'use strict';
/* v70.9a 五线谱竖向＋分页＋断行、v70.9c 谱表分档（规格 docs/spec-2026-12-v709.md §7.1 tv_v709eng：V1–V14 / B1–B9 / K1–K11）。
   主套件只加载段文件并汇总（复用 tests/v708/harness.js 的 runSuite，段路径写 '../v709/x.js'）；断言写在段文件里，各组只改自己的段文件：
     v709/vert.js  a 竖向组      V1–V14（V8 拆 V8a / V8b）
     v709/brk.js   a 分页断行组  B1–B9
     v709/tier.js  c 版面组      K1–K11
   翻门：tests/v709/keys.js 的 GATED / gate(id) / gateT(ctx)（没翻门的打 ℹ️ 实测值、断言记绿；V709_GATE=all 全判）。
   env：MUSETAB_URL 被测页（缺省 ../index.html）· ONLY＝段名或断言编号 · CHROMIUM_PATH · V709_GATE=all。修前红在第 0 步页上跑（§7.3）。 */
require('./v708/harness.js').runSuite('tv_v709eng', ['../v709/vert.js', '../v709/brk.js', '../v709/tier.js']);
