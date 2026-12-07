'use strict';
/* v70.8 基线前移（规格 docs/spec-2026-12-v708.md §3.1 / D-27 / §5.3-3、3a）：仓库内离屏谱面快照 fixtures/v708_off_snap.json（取代 v707_off_snap.json 给各套件用）。
   结构同 v707_snap.js：各段＝某套件的「被测页离屏谱面摘要」，eqOrSnap 仍先对旧提交现场比（cd08ca0 / e8dc1c8 / 7af5743…，deploy.yml 照旧补取），不一致再认快照。
   v707_snap.js / v707_off_snap.json 冻结不再写：留作 V708 回滚常量全置 0 时的对拍参照（tv_v708int N4）。
   每段带 {base, suite 写它的套件, src 来源 {commit, blob, browser}, h}；比较前按 snap_src.js 的 decide 判：
     direct（同浏览器）直接比；same（同页异浏览器）不同处按同页放行并逐项列出；
     regen（异页异浏览器，即 CI 上的改谱面版本）→ 载入本模块时（套件还没开浏览器）用子进程把「同一套件」以 MUSETAB_URL=<来源页面>、写快照模式跑一遍，
       写到临时文件（env SNAP708_OUT），本进程改比这份现场重生的基线；取不到来源页面或子进程没写出该段 → 打 ❌ 判红，绝不静默放行。
   子进程只跑含快照比较的段（REGEN_ONLY 表，传 env ONLY；套件没有分段开关的整套跑）；父进程设了 ONLY 且不含该段时不重生（用不到）。
   重写快照：各套件 --write-snap708（用被测页，缺省本版 index.html；逐项审 diff 后在 PROJECT.md「v70.8 基线前移清单」签字），
   被测页＝HEAD 的 index.html 时自动记来源提交，否则提交后 node snap_src.js --stamp 补记；改写须在 v70.7 用过的字体环境（去掉 Inter / JetBrains Mono、中文回落 Unifont）复跑逐字节一致（§3.1）。
   用到本模块的套件（--write-snap708 各写自己的段）：tv_inplace · tv_parts · tv_pgbrk · tv_preview · tv_trem · tv_trktree · tv_v697col · tv_v698nota · tv_v698play · tv_v705layer。 */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const SS = require('./snap_src.js');
const OUT = process.env.SNAP708_OUT || '';   /* 现场重生的子进程：快照写到这里（不碰仓库文件） */
const FILE = OUT || process.env.V708_SNAP_FILE || path.join(__dirname, 'fixtures', 'v708_off_snap.json');   /* V708_SNAP_FILE：自测钩子（指向改过的副本） */
const NAME = 'v708_off_snap.json';
const BASE = 'v70.8 集成';
const H1 = s => crypto.createHash('sha1').update(String(s)).digest('hex') + ':' + String(s).length;
const SUITE = path.basename((require.main && require.main.filename) || process.argv[1] || '', '.js');
const WRITE = process.argv.includes('--write-snap708') || !!OUT;
/* 子进程只跑这些段（各套件的分段开关 env ONLY；tv_trem 没有分段开关，整套跑） */
const REGEN_ONLY = { tv_v698nota: 'Z', tv_v698play: 'Z', tv_v697col: 'B', tv_trktree: 'T23', tv_pgbrk: 'Z', tv_parts: 'PAZ', tv_preview: 'PV12', tv_inplace: 'Z', tv_v705layer: 'V' };
const loadF = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return {}; } };
const loadAll = () => loadF(FILE);
let REGEN = null, REGEN_BAD = '', DEC = {};
/* 载入即判（套件还没开浏览器，同步子进程安全）：本套件写的段里有要现场重生的就重生一次 */
if (!WRITE && !process.env.PYQ_SNAP_CHILD) {
  const all = loadAll(), mine = Object.keys(all).filter(k => all[k] && all[k].suite === SUITE && all[k].src);
  for (const k of mine) DEC[k] = SS.decide(all[k].src);
  const need = mine.filter(k => DEC[k].mode === 'regen');
  const only = (process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean), hint = REGEN_ONLY[SUITE];
  const skip = only.length && hint && !only.includes(hint);
  if (need.length && !skip) {
    const where = NAME + ' ' + need.join(' / ');
    const srcs = [...new Set(need.map(k => JSON.stringify(all[k].src)))];
    try {
      if (srcs.length > 1) throw new Error('本套件的几段来源不同（' + srcs.length + ' 个），请用同一页面重写这几段');
      const src = all[need[0]].src, page = SS.srcPage(src);
      const out = path.join(os.tmpdir(), 'pyq_v708regen_' + SUITE + '_' + process.pid + '.json');
      try { fs.unlinkSync(out); } catch (_) {}
      const env = { MUSETAB_URL: 'file://' + page, SNAP708_OUT: out };
      if (hint) env.ONLY = hint; else if (only.length) env.ONLY = only.join(',');
      const r = SS.regenChild({ script: require.main.filename, args: [], env, out });
      REGEN = r.res;
      const miss = need.filter(k => !(REGEN[k] && REGEN[k].h));
      if (miss.length) throw new Error('子进程没写出 ' + miss.join(' / ') + ' 段（日志 ' + r.log + '）');
      SS.note(where, DEC[need[0]].why + '；来源提交 ' + String(src.commit).slice(0, 12) + '，子进程 ' + r.sec + ' 秒重生 ' + need.map(k => k + ' ' + Object.keys(REGEN[k].h).length + ' 项').join('、') + '，本次改比现场基线');
      try { fs.unlinkSync(out); } catch (_) {}
    } catch (e) { REGEN_BAD = e.message; REGEN = {}; SS.fail(where, e.message); }
  }
}
/* 段：现场重生过的段给重生值（失败给空表，比较一律不等＝红）；其余给仓库快照 */
const section = k => {
  if (REGEN && DEC[k] && DEC[k].mode === 'regen') return REGEN[k] || { base: BASE + '（现场重生失败）', h: {} };
  return loadAll()[k] || null;
};
const save = (k, h) => {
  const all = loadAll();
  all.note = 'v70.8 基线前移（规格 §3.1）：v70.8 集成页的离屏谱面摘要（sha1:长度 或套件自定的摘要）；各段由对应套件 --write-snap708 生成，src＝来源（提交 / 页面 blob / 浏览器，CI 浏览器不同时据此现场重生基线，见 tests/v708_snap.js、snap_src.js）；v707_off_snap.json 冻结';
  all[k] = { base: BASE, suite: SUITE, src: SS.srcNow(), h };
  const keys = ['note'].concat(Object.keys(all).filter(x => x !== 'note').sort());
  const x = FILE + '.' + process.pid; fs.writeFileSync(x, JSON.stringify(Object.fromEntries(keys.map(y => [y, all[y]])), null, 1) + '\n'); fs.renameSync(x, FILE);
  console.log('→ ' + FILE + '（' + k + ' 段 ' + Object.keys(h).length + ' 份）');
};
/* 放行：只在 same（同页异浏览器）时 */
const exc = (sec, key) => DEC[sec] && DEC[sec].mode === 'same' && SS.excuseBy(NAME + ' ' + sec, key, DEC[sec].why);
/* 通用：与旧提交基线现场比，不同时再认快照（--write-snap708 时记下当前值）。cur / base 为字符串（已是摘要也可）；flush() 在套件末尾写盘 */
const PEND = {}, TOUCH = new Set();
const eqOrSnap = (sec, key, cur, base) => { TOUCH.add(sec); if (cur === base) return true;
  if (WRITE) { (PEND[sec] = PEND[sec] || {})[key] = H1(cur); return true; }
  const S = section(sec); return !!(S && S.h && (S.h[key] === H1(cur) || (S.h[key] != null && exc(sec, key)))); };
/* 现场重生子进程（OUT）：本段比过、每项都与旧提交基线相同时也写一份空表——父进程据此认「全同」，比较照常从严（与旧基线不同即红）。
   此前什么都不写，父进程判「子进程没写出」：CI 字体下 tv_v705layer 的 12 项全与 c9882a4 相同（run 47775634931；本机 CI 字体＋PYQ_SNAP_BROWSER 复现）。本机 --write-snap708 不受影响 */
const flush = () => { if (OUT) for (const k of TOUCH) if (!PEND[k]) PEND[k] = {};
  for (const k of Object.keys(PEND)) { save(k, Object.assign({}, OUT ? {} : ((loadAll()[k] || {}).h || {}), PEND[k])); delete PEND[k]; } };
/* 直接比 section(k).h 的套件用：snapEq(段, 键, 当前摘要, 快照摘要) */
const snapEq = (sec, key, h, snapH) => h === snapH || (snapH != null && exc(sec, key));
/* 「直接比原值、不经 snapEq」的套件（tv_v697col B4 / tv_pgbrk）放行用：same 时不同处也按同页认（逐项列出） */
const excuse = (sec, key) => !!exc(sec, key);
module.exports = { FILE, NAME, BASE, H1, section, save, WRITE, eqOrSnap, flush, snapEq, excuse, SS, decision: k => DEC[k] || null, regenBad: () => REGEN_BAD };
