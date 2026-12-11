'use strict';
/* v70.9 基线前移③（规格 docs/spec-2026-12-v709.md §6.2 / D-43，第 0 步 0a 第 4 项）：仓库内离屏谱面快照 fixtures/v709_off_snap.json（取代 v708_off_snap.json 给各套件用）。
   复制 v708_snap.js，只改名字：NAME＝v709_off_snap.json、BASE＝'v70.9 集成'、写快照开关 --write-snap709、现场重生输出 env SNAP709_OUT、自测钩子 env V709_SNAP_FILE、
   临时文件前缀 pyq_v709regen_；REGEN_ONLY、比较 / 放行 / 现场重生规则与 v708 逐字相同（见 v708_snap.js 文件头与 snap_src.js）。
   v708_snap.js / v708_off_snap.json 冻结不再写（trktree 段记的是 a8c2089 的哈希——T23c 修前参数顺序反了，见 tv_trktree.js；tv_v709int N4′② 只比 v698nota 段、跳过 trktree 段）。
   写快照次序（§6.2）：W0 第 0 步（e828b57 页；trktree 段改记被测页）→ Wa1 → Wa2 →（Wa2′）→（Wa3）→ Wc1 → Wb1；每写一次一个提交，写明页面、归因、模拟 CI 字体复跑；
   推送后 node snap_src.js --stamp <提交> 补记来源提交，不 squash / rebase。CI 浏览器不同时按来源提交现场重生（W0 的来源＝e828b57，deploy.yml 不改）。
   用到本模块的套件（--write-snap709 各写自己的段）：tv_inplace · tv_parts · tv_pgbrk · tv_preview · tv_trem · tv_trktree · tv_v697col · tv_v698nota · tv_v698play · tv_v705layer。 */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const SS = require('./snap_src.js');
const OUT = process.env.SNAP709_OUT || '';   /* 现场重生的子进程：快照写到这里（不碰仓库文件） */
const FILE = OUT || process.env.V709_SNAP_FILE || path.join(__dirname, 'fixtures', 'v709_off_snap.json');   /* V709_SNAP_FILE：自测钩子（指向改过的副本） */
const NAME = 'v709_off_snap.json';
const BASE = 'v70.9 集成';
const H1 = s => crypto.createHash('sha1').update(String(s)).digest('hex') + ':' + String(s).length;
const SUITE = path.basename((require.main && require.main.filename) || process.argv[1] || '', '.js');
const WRITE = process.argv.includes('--write-snap709') || !!OUT;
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
      const out = path.join(os.tmpdir(), 'pyq_v709regen_' + SUITE + '_' + process.pid + '.json');
      try { fs.unlinkSync(out); } catch (_) {}
      const env = { MUSETAB_URL: 'file://' + page, SNAP709_OUT: out };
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
  all.note = 'v70.9 基线前移③（规格 docs/spec-2026-12-v709.md §6.2）：离屏谱面摘要（sha1:长度 或套件自定的摘要）；各段由对应套件 --write-snap709 生成，src＝来源（提交 / 页面 blob / 浏览器，CI 浏览器不同时据此现场重生基线，见 tests/v709_snap.js、snap_src.js）；v708_off_snap.json 冻结';
  all[k] = { base: BASE, suite: SUITE, src: SS.srcNow(), h };
  const keys = ['note'].concat(Object.keys(all).filter(x => x !== 'note').sort());
  const x = FILE + '.' + process.pid; fs.writeFileSync(x, JSON.stringify(Object.fromEntries(keys.map(y => [y, all[y]])), null, 1) + '\n'); fs.renameSync(x, FILE);
  console.log('→ ' + FILE + '（' + k + ' 段 ' + Object.keys(h).length + ' 份）');
};
/* 放行：只在 same（同页异浏览器）时 */
const exc = (sec, key) => DEC[sec] && DEC[sec].mode === 'same' && SS.excuseBy(NAME + ' ' + sec, key, DEC[sec].why);
/* 通用：与旧提交基线现场比，不同时再认快照（--write-snap709 时记下当前值）。cur / base 为字符串（已是摘要也可）；flush() 在套件末尾写盘 */
const PEND = {}, TOUCH = new Set();
const eqOrSnap = (sec, key, cur, base) => { TOUCH.add(sec); if (cur === base) return true;
  if (WRITE) { (PEND[sec] = PEND[sec] || {})[key] = H1(cur); return true; }
  const S = section(sec); return !!(S && S.h && (S.h[key] === H1(cur) || (S.h[key] != null && exc(sec, key)))); };
/* 现场重生子进程（OUT）：本段比过、每项都与旧提交基线相同时也写一份空表——父进程据此认「全同」，比较照常从严（与旧基线不同即红）。
   此前什么都不写，父进程判「子进程没写出」：CI 字体下 tv_v705layer 的 12 项全与 c9882a4 相同（run 47775634931；本机 CI 字体＋PYQ_SNAP_BROWSER 复现）。本机 --write-snap709 不受影响 */
const flush = () => { if (OUT) for (const k of TOUCH) if (!PEND[k]) PEND[k] = {};
  for (const k of Object.keys(PEND)) { save(k, Object.assign({}, OUT ? {} : ((loadAll()[k] || {}).h || {}), PEND[k])); delete PEND[k]; } };
/* 直接比 section(k).h 的套件用：snapEq(段, 键, 当前摘要, 快照摘要) */
const snapEq = (sec, key, h, snapH) => h === snapH || (snapH != null && exc(sec, key));
/* 「直接比原值、不经 snapEq」的套件（tv_v697col B4 / tv_pgbrk）放行用：same 时不同处也按同页认（逐项列出） */
const excuse = (sec, key) => !!exc(sec, key);
module.exports = { FILE, NAME, BASE, H1, section, save, WRITE, eqOrSnap, flush, snapEq, excuse, SS, decision: k => DEC[k] || null, regenBad: () => REGEN_BAD };
