'use strict';
/* v70.9 键表与开关工具（规格 docs/spec-2026-12-v709.md §6.1、§7.1–§7.3、§8.3 0a 第 3 / 5 项；集成人维护，各组只读、不各写一份）。
   KEYS    V709 键表（§6.1）：{k 键名, pkg 包（a / a容量 / c / b）, cls 用语（独立 / 耦合，§6.1）, glob 全局键（§6.3 离屏数值表归因）, dep 读点依赖, brk 改断行（B7 置 0）,
           live 已在 index.html 的 const V709 行里}。live 的几项按行内顺序排在最前（I0 钉它们）；其余是规格 §6.1 已定、还没合入的键——B7 的「改断行」置 0 键表从第 0 步起写全
           （v709Set 对还没加的键只多一个没人读的属性，§7.2 B7）。**加键**＝同一提交在 index.html 的 V709 行尾追加、把这里该项改 live 并挪到已加的键之后（保持行内顺序），同改 tv_v709int I0；
           以后再加改列宽的键同一提交补 brk。
   VAL     现行值表（tv_v709int I0 ①：页内 V709 与 LIVE 逐字同序、值＝这里）：live 键在 V709 行里的现行值，K 缺省 val 1；改 V709 行某键现行值的提交
           （如裁定 ⑦ 的阶梯外降级 orphan＝0 / jpPhrase＝0）同一提交在该项写 {val: 0}——I0 读它，不硬写「全为 1」。
   IO_KEYS V709IO 键表（§5.3，互通线；不并进 V709）。
   LIB10   曲库 lib-os 10 首的 id（§1.0「按 id 冻结」：A6 自然排满率、A11 / W3 版宽 ±3% 与 W3_CAP、K11 曲库页数、plan:41「10 首」口径；第二批另起名单）。
   GATED   已翻门的断言编号：gate(id) 为真才判红绿。0a 预置不变量（eng-m8）B2 Z′ Z′b F5 V7 V8a V12 V14 B7 JL1；V8b 不预置（新功能，随竖向组合入的同一提交加）；
           其余编号由各组合入的同一提交加进来；写入某个不变量断言的提交若在第 0 步页上实跑是红的（如 V7），按 G-15 转修前红并从这里移出（§8.3 0a 第 5 项）。
           竖向组合入（集成第 1 次，v709a-int1）加 V3 V6 V8b V9 V10 V11（V709＝1 下绿；V6 只报告、断言＝报告已出）；V1 / V2 / V13 也绿，但下限容差
           「实距 ≥ need − 0.75px」待审核② 复签（§6.7 第 22 行）后由集成人翻；V4 / V5 归分页断行组（vjust / pgMm），随其合入翻。
           分页断行组合入（集成第 2 次，v709a-int2）加 V4 V5 与 B0 B1 B3 B4 B5 B6 B8 B9（合入后页 V709＝1 下实跑绿；B2 / B7 守门项实跑仍绿）。
           分页断行组补修（v709a-brkfix，主会话裁定 ⑤⑥⑦）加 B5b（锁行安全合成样本；补修后页绿、5b6882a 页与去掉锁行豁免的副本红）。
           集成第 3 次（tv_v709int，v709a-int3a）加 I0 N3′ N4′ C1（Z′ / Z′b 第 0 步已预置）。
           审核修第 1 轮（v709a-fix1）加 V1 V2 V13：审核② 已复签 §6.7 第 22 行（inkNeed 下限容差「实距 ≥ need − 0.75px」），翻门前当前页 V709_GATE=all
           本机 / 模拟 CI 字体都绿（217 / 178 / 19 对）。
           v70.9.1（末行孤小节硬 T 末招）加 B10 B11：修后页实跑绿；bc319da 页（线上 v70.9）与 A2 两处改动各回退其一的变异页上红（PROJECT.md 记数）。
           v70.9.1 审核修第 1 轮加 B12（硬 T 不多占页）：修后页实跑绿；bc319da 页 ② 红、v7091-impl 页 ① 红（PROJECT.md 记数）。
           v70.9.1 审核修第 2 轮加 B12b（400–1150 每 5px 本页自比较）B13（歌词页编辑态守页数）B14（护栏判定次数）B15（护栏判据，合成探针页）：修后页实跑绿；
           v7091-fix1 页 B13 / B14 / B15 红、v7091-impl 页 B12 / B12b 红（PROJECT.md 记数）。
           v70.9.1 审核修第 3 轮加 B13b（歌词页签逐位填词、改字不逐笔重判）B13c（'N|' 键口径）：修后页实跑绿；v7091-fix2 页 B13b / B13c 红、
           mutL / mutZ 变异 B13b 红、mutN 变异（'N|' 键整键去掉歌词）B13c 红（PROJECT.md 记数）。
           v70.9.2 互通线（TB2 / TB7）加 I0X IO1–IO8（tv_v709io，共 52 个）：实现后页实跑绿；1c0efc6 页（线上 v70.9.1，V709_GATE=all）I0X IO1–IO6 IO8 红、IO7 绿（不变量）。
           IO8 的 music21 口径（和弦各音都带 arpeggiate 按和弦计 1）由 music21 10.5.2 xmlToChord 按类型去重定下，进门（PROJECT.md 记数）。
   gate(id)       id 在 GATED 里，或 env V709_GATE=all（修前红：第 0 步页上 V709_GATE=all 跑出红单，§7.3）。
   gateT(ctx)     断言包装（段文件用）：返回 (ok, 名称, 细节) => …——名称以编号开头；翻了门照常判；没翻门打一行 ℹ️（达标与否＋实测值），断言记绿。
   v709Set(k, v)  页内函数（install(pg) 注入为 window.v709Set；set(pg, k, v) 一步到位）：页面没有 V709（旧页、现场重生子进程用的 e828b57 页）直接返回 undefined；
                  否则赋值（返回旧值）、AV_HINT=null、PGS_HINT / HT_PG 若在也置 null、partDrop()（分谱缓存签名不含键，审核① compat-m9）、编辑器有谱时 render()。
                  批量（清提示、partDrop、重画都只做一次）：k＝'*' 把页内现有各键都设成 v，k＝{键: 值} 逐键设；都返回原值表，原样传回 v709Set(原值表) 即恢复。
                  值为 undefined＝删掉该键（恢复临时加上的、还没合入的键后 Object.keys(V709) 与原来逐字同，I0 不受影响）。
                  tv_v698nota R4、tv_pgbrk MX1b 用 set(pg, '*', 0) 在被测页里把 V709 整行置 0（§7.4 表 1；为什么不用 offPage 见两处注释）。
                  FLOW 输出模式的页面快照不在这里清：跨键比较输出 / 分谱的断言（K4、K9）每次切键后新开页，或先退出输出模式再进（触发 dropPages）。
   offPage(file, {v708, v709, v709io})  被测页的全 0 副本：选中的每一行按 ^const 名 = \{[^}]*\};$ 必须恰 1 处，整行替换成各键 0，写进 os.tmpdir() 返回文件路径
                  （缺省 {v709:true}）；不合规就抛错（调用方判红）。tests/v708/int.js 的 allOffPage 改调它（V708、V709 两行同置 0，§7.4）。
   keyPage(file, {键: 值})  被测页的「只改这几个键」副本（tv_v709int I0 ③：只把 sky 置 0 / sky 与读点依赖键同置 0）：V709 行同样须恰 1 处、给的键须都在行里，
                  只换这几个键的值、其余逐字不动，写进 os.tmpdir() 返回文件路径；不合规就抛错（调用方判红）。 */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');

const K = (k, pkg, o) => Object.assign({ k, pkg, cls: '', glob: false, dep: '', brk: false, live: false, val: 1 }, o || {});
const KEYS = [
  /* a 第 0 步 12 键（live；顺序＝V709 行内顺序） */
  K('stEx', 'a', { cls: '耦合', glob: true, dep: 'sky', live: true }),
  K('sysRes', 'a', { cls: '耦合', glob: true, dep: 'sky', live: true }),
  K('sky', 'a', { cls: '耦合', glob: true, live: true }),
  K('vjust', 'a', { cls: '耦合', glob: true, dep: 'sky', live: true }),
  K('vjEd', 'a', { cls: '耦合', dep: 'vjust sky', live: true }),   /* 只在书写态起作用、离屏看不到：不进 §6.3 数值表，由 F5 豁免断言兜 */
  K('pgMm', 'a', { glob: true, dep: 'sky', live: true }),         /* 归因属全局键；置 0 时的可观测量（padT0 / padB0＝44 / 22）与其余键无关，V12 也测 */
  K('orphan', 'a', { dep: 'sky', brk: true, live: true }),
  K('jpPhrase', 'a', { dep: 'sky', brk: true, live: true }),
  K('lyrVl', 'a', { cls: '独立', live: true }),
  K('verseR', 'a', { cls: '独立', live: true }),
  K('parenH', 'a', { cls: '独立', live: true }),
  K('voltaGap', 'a', { cls: '独立', live: true }),
  /* a 容量项（§2.11.2；进哪项追加哪项，读 k && (sky || Raw)） */
  K('ottOrd', 'a容量', { dep: 'sky' }), K('dynUStem', 'a容量', { dep: 'sky' }), K('hairGap', 'a容量', { dep: 'sky' }), K('artIn', 'a容量', { dep: 'sky' }),
  K('chAvoid', 'a容量', { dep: 'sky' }),   /* FN10；a 不收则由 b 追加（读点依赖不变） */
  K('fingOut', 'a容量', { dep: 'sky' }), K('tAbove', 'a容量', { dep: 'sky' }),
  K('dynColW', 'a容量', { dep: 'sky', brk: true }),   /* C13 改曲库 4 首的断行 */
  /* c（§4；P-2 已拍板单列，紧接 a） */
  K('tier', 'c', { glob: true }), K('tierHd', 'c', { glob: true }),
  /* b（§3） */
  K('jpStack', 'b'), K('jpSky', 'b', { glob: true }), K('jpArc', 'b', { dep: 'jpSky' }), K('jpAv', 'b'), K('jpHair', 'b'),
  K('jpGb', 'b', { brk: true }), K('chLayer', 'b', { glob: true }), K('tabMk', 'b'), K('jpBracket', 'b'),
  K('chW', 'b', { brk: true }), K('diagW', 'b', { brk: true }), K('jpAccL', 'b', { brk: true }),
];
const IO_KEYS = [K('tb2', 'io'), K('tb7', 'io')];
const names = f => KEYS.filter(f).map(x => x.k);
const LIVE = names(x => x.live);                      /* I0：页内 Object.keys(V709) 逐字、同序 */
const BRK = names(x => x.brk);                        /* B7：改断行的键全部置 0（含还没加的） */
const IND = names(x => x.cls === '独立');             /* V12 逐键单关（另测 pgMm 的可观测量） */
const COUP = names(x => x.cls === '耦合');            /* 不测单关：由 B7、I0、§6.3 数值表兜 */
const GLOB = names(x => x.glob);                      /* §6.3 离屏数值表归因的键 */
const SKYDEP = names(x => /\bsky\b/.test(x.dep));     /* 读点依赖 sky（I0：只把 sky 置 0 的副本＝这些与 sky 同置 0 的副本；只计已加的键） */
const VAL = Object.fromEntries(KEYS.filter(x => x.live).map(x => [x.k, x.val]));   /* 现行值表（I0 ①；顺序＝LIVE） */

/* 曲库 lib-os 10 首（api/seed-library.json 的 id；按 id 冻结，§1.0） */
const LIB10 = ['lib-os-lc6389103', 'lib-os-lc5701612', 'lib-os-lc6650166', 'lib-os-lc4985985', 'lib-os-lc4985973',
  'lib-os-lc6838113', 'lib-os-lc5654485', 'lib-os-lc5705406', 'lib-os-lc6491461', 'lib-os-lc5100543'];

/* 翻门（§8.3 0a 第 5 项；Z′ 的撇号是 U+2032） */
const GATED = ['B2', 'Z′', 'Z′b', 'F5', 'V7', 'V8a', 'V12', 'V14', 'B7', 'JL1', 'V3', 'V6', 'V8b', 'V9', 'V10', 'V11', 'V4', 'V5', 'B0', 'B1', 'B3', 'B4', 'B5', 'B6', 'B8', 'B9', 'B5b',
  'I0', 'N3′', 'N4′', 'C1', 'V1', 'V2', 'V13', 'B10', 'B11', 'B12', 'B12b', 'B13', 'B13b', 'B13c', 'B14', 'B15',
  'I0X', 'IO1', 'IO2', 'IO3', 'IO4', 'IO5', 'IO6', 'IO7', 'IO8'];
const gate = id => process.env.V709_GATE === 'all' || GATED.includes(String(id));
const gateT = ctx => (ok, nm, d) => {
  const id = String(nm).split(' ')[0];
  if (gate(id)) return ctx.T(ok, nm, d);
  console.log('ℹ️ ' + id + ' 未翻门（只报告，不判；V709_GATE=all 时判红绿）：' + (ok ? '达标' : '未达标') + ' · ' + String(nm).slice(id.length).trim() + (d != null ? ' · 实测 ' + String(d).slice(0, 800) : ''));
  return ctx.T(true, nm + '〔未翻门〕', d);
};

/* 页内函数：按源码注入页面，不引用外层变量 */
function v709Set(k, v) {
  if (typeof V709 !== 'object' || !V709) return undefined;   /* 旧页 / 现场重生子进程的 e828b57 页：没有 V709，直接返回 */
  const put = (x, y) => { if (y === undefined) delete V709[x]; else V709[x] = y; };   /* undefined＝删键（恢复时去掉临时加的键） */
  let prev;
  if (k === '*' || (k !== null && typeof k === 'object')) {    /* 批量：'*'＝页内现有各键都设成 v；{键: 值}＝逐键设；返回原值表 */
    const o = k === '*' ? Object.fromEntries(Object.keys(V709).map(x => [x, v])) : k;
    prev = {};
    for (const x of Object.keys(o)) { prev[x] = V709[x]; put(x, o[x]); }
  } else { prev = V709[k]; put(k, v); }
  AV_HINT = null;                                            /* 避让补空 / 天际线提示按曲谱对象存，键一变旧提示作废 */
  if (typeof PGS_HINT !== 'undefined') PGS_HINT = null;      /* PG_SQZ 全套删掉后就没有了 */
  if (typeof HT_PG !== 'undefined') HT_PG = null;            /* v70.9.1 审核修第 2 轮：硬 T 页数护栏的记忆按窗口存（键是内容摘要），换了键＝换了排法，旧结论作废（引擎用时懒建） */
  if (typeof partDrop === 'function') partDrop();
  if (typeof song === 'object' && song && Array.isArray(song.measures) && song.measures.length && typeof render === 'function') render();
  return prev;
}
const SRC = 'window.v709Set = ' + v709Set.toString();
const install = pg => pg.evaluate(SRC);
const set = (pg, k, v) => pg.evaluate(([src, k, v]) => { if (typeof window.v709Set !== 'function') (0, eval)(src); return window.v709Set(k, v); }, [SRC, k, v]);

/* 被测页的全 0 副本 */
const fileOf = u => { const s = String(u || ''); if (!/^file:/.test(s)) return s ? path.resolve(s.split(/[?#]/)[0]) : null;
  try { return decodeURIComponent(s.replace(/^file:\/\//, '').split(/[?#]/)[0]); } catch (_) { return null; } };
const LINES = { v708: 'V708', v709: 'V709', v709io: 'V709IO' };
const offPage = (file, o) => {
  const f = fileOf(file);
  if (!f) throw new Error('offPage：被测页不是文件路径 / file:// 地址：' + file);
  o = o || { v709: true };
  const pick = Object.keys(LINES).filter(x => o[x]);
  if (!pick.length) throw new Error('offPage：没选要置 0 的行（{v708, v709, v709io}）');
  let src = fs.readFileSync(f, 'utf8');
  for (const x of pick) {
    const nm = LINES[x], re = new RegExp('^const ' + nm + ' = \\{[^}]*\\};$', 'mg'), hit = src.match(re) || [];
    if (hit.length !== 1) throw new Error('offPage：「const ' + nm + ' = {…};」应恰一处、独占一行，实为 ' + hit.length + ' 处（' + f + '）');
    const body = hit[0].slice(('const ' + nm + ' = {').length, -2);
    src = src.replace(new RegExp(re.source, 'm'), () => 'const ' + nm + ' = {' + body.split(',').map(p => p.split(':')[0].trim() + ':0').join(', ') + '};');
  }
  const t = path.join(os.tmpdir(), 'pyq_v709off_' + crypto.createHash('sha1').update(src).digest('hex').slice(0, 12) + '.html');
  if (!fs.existsSync(t)) { const x = t + '.' + process.pid; fs.writeFileSync(x, src); fs.renameSync(x, t); }
  return t;
};
/* 被测页的「只改这几个键」副本（I0 ③） */
const keyPage = (file, vals) => {
  const f = fileOf(file);
  if (!f) throw new Error('keyPage：被测页不是文件路径 / file:// 地址：' + file);
  let src = fs.readFileSync(f, 'utf8');
  const re = /^const V709 = \{[^}]*\};$/mg, hit = src.match(re) || [];
  if (hit.length !== 1) throw new Error('keyPage：「const V709 = {…};」应恰一处、独占一行，实为 ' + hit.length + ' 处（' + f + '）');
  const parts = hit[0].slice('const V709 = {'.length, -2).split(',').map(p => p.trim()), ks = parts.map(p => p.split(':')[0].trim());
  const miss = Object.keys(vals || {}).filter(k => !ks.includes(k));
  if (miss.length) throw new Error('keyPage：V709 行里没有键 ' + miss.join(' '));
  const line = 'const V709 = {' + parts.map((p, i) => Object.prototype.hasOwnProperty.call(vals, ks[i]) ? ks[i] + ':' + vals[ks[i]] : p).join(', ') + '};';
  src = src.replace(/^const V709 = \{[^}]*\};$/m, () => line);
  const t = path.join(os.tmpdir(), 'pyq_v709key_' + crypto.createHash('sha1').update(src).digest('hex').slice(0, 12) + '.html');
  if (!fs.existsSync(t)) { const x = t + '.' + process.pid; fs.writeFileSync(x, src); fs.renameSync(x, t); }
  return t;
};

module.exports = { KEYS, IO_KEYS, LIVE, VAL, BRK, IND, COUP, GLOB, SKYDEP, LIB10, GATED, gate, gateT, v709Set, install, set, offPage, keyPage, fileOf };
