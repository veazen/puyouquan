'use strict';
/* v70.8b 和弦引擎与互通（规格 docs/spec-2026-12-v708.md §4.1 tv_v708fn：FN1 / FN2 / FN3 / FN11 / FN4、JP3、FN5 / FN6、S2-17 (a)(b)）。
   包 b 本轮不做：第 0 步只建空壳并进 run_all CORE（0 条断言、不开浏览器），包 b 加断言后自动进门禁。
   主套件只加载段文件并汇总（tests/v708/harness.js）；断言写在段文件里：
     v708/fn.js  和弦引擎组  F1 F2 F3 F11 F4 I1 I2
     v708/fn_key.js  和弦引擎组 C1（v70.8b 分人）  F1 F2（FN1 转调段级数 / FN2 降号调借用和弦）
     v708/io.js  互通并行线  I3 I4 I5
   env：MUSETAB_URL 被测页（缺省 ../index.html）· ONLY＝段名或断言编号 · CHROMIUM_PATH。 */
require('./v708/harness.js').runSuite('tv_v708fn', ['fn.js', 'fn_key.js', 'io.js']);
