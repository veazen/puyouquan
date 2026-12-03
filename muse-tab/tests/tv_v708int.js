'use strict';
/* v70.8 集成（规格 docs/spec-2026-12-v708.md §4.1 tv_v708int：字段与清洗、快照、L3 / L4 / L5、notation-coverage；a 包起建、b 包增段）。
   主套件只加载段文件并汇总（tests/v708/harness.js）；断言写在段文件里：
     v708/int.js    集成人      I0 N1 N2（第 0 步已写）· N3 N4 C1（随各组合入补）
     v708/int_a.js  记谱字段组  N2b（D-31 三张删除清单）· X1 X2 X3（包 b：L3 / L4 / L5）
   字段管道的 node 一半在 api/kindname.test.js（「v70.8 …」4 条）。env：MUSETAB_URL 被测页（缺省 ../index.html）· ONLY＝段名或断言编号 · CHROMIUM_PATH。 */
require('./v708/harness.js').runSuite('tv_v708int', ['int.js', 'int_a.js']);
