'use strict';
/* v70.7 CI 修（run 46824595020）：仓库内谱面快照跨浏览器版本不成立。
   v70.7 起谱面对拍改比仓库内快照（v707_snap.js、v706_snap.js 的 eng / int 段、fixtures/v705data_base.json 的 Z2、fixtures/v706_v705_base.json），
   快照是本机 Chromium（Chrome for Testing 158）生成的；CI 按 package-lock 装 Playwright 1.61.1（Chrome 149）。避让排版用 canvas measureText 的
   字墨外框（actualBoundingBox*，见 index.html avTxt），这组数值随浏览器 / Skia 版本有亚像素差，带力度 / 歌词避让的少数谱面摘要因此不同——
   不是谱面退化，而是「快照 = 某版页面在某个浏览器里的输出」，换了浏览器就不再是同一个量。
   规则（只放行、不放宽）：先照常比快照；不同时，若 ①快照的来源页面与被测页面逐字节相同（sha1 记在 fixtures/snap_src.json）且 ②当前浏览器 ≠ 快照生成时的浏览器，
   这一处才按「同一页面」认过，并在日志里逐项列出放行了哪些。被测页面一变（下一个改谱面的版本）或浏览器相同，就照旧判红。
   重写来源记录：node snap_src.js --write（在生成快照的同一台机器、同一页面上跑；逐项审过快照后再写）。

   v70.8 第 0 步（规格 docs/spec-2026-12-v708.md §5.3-3a）：CI 现场重生基线。快照记来源 {commit 来源提交, blob 来源页面的 git blob, browser 生成时的浏览器}，比较前先判一次（decide）：
     direct  浏览器相同（或快照没有来源记录）→ 直接比快照，不同就红；
     same    浏览器不同、被测页面 blob＝来源 blob → 同一页面：照旧比，不同处按同页放行并逐项列出（上面 v70.7 的规则）；
     regen   浏览器不同、页面也不同 → 在当前浏览器里现场渲染来源页面重生基线再比：srcPage 取来源页面（本地没有该提交就 git fetch --no-tags --depth=1 origin <commit>，
             取出的页面须与记录的 blob 相同），各快照的使用方各自决定怎么重生——v708_snap.js（v70.9 起 v709_snap.js）与 tv_v705data Z2 用「同一套件以 MUSETAB_URL=<来源页面> 跑写快照模式、
             写到临时文件」的子进程（regenChild）；tv_v706eng / tv_v706int 本来就支持现场基线（V706_REF），直接把回落副本（VOX_LAYER_DRAW 置 0）指给它。
             取不到来源页面（没记来源提交、取不到提交、页面 blob 对不上）或重生失败一律判红（打 ❌ 行），绝不静默放行。
   日志：放行与现场重生都打「ℹ️ … 快照放行 / 现场重生 …」行（run_all.js 对通过的套件也回显这两类行）。
   本机同浏览器 → direct，与 v70.7 相同；CI 浏览器不同 → same 或 regen。
   模拟钩子（只供自测机制，平时不设）：PYQ_SNAP_BROWSER＝假装当前浏览器版本串；PYQ_SNAP_SRC_COMMIT＝改用这个来源提交（假提交＝取不到来源）。
   来源提交：写快照时被测页＝HEAD 的 index.html 就自动记 HEAD，否则留空；提交后 node snap_src.js --stamp [提交] 补记（集成人发版后补，规格 §5.3-3a）。 */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');
const FILE = path.join(__dirname, 'fixtures', 'snap_src.json');
const ROOT = path.resolve(__dirname, '..', '..');
const PAGE = path.resolve(__dirname, '..', 'index.html');
const PAGE_REL = 'muse-tab/index.html';
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
/* git 的 blob 号（与 git hash-object 相同）：sha1("blob <字节数>\0" + 内容) */
const blobOf = b => { const buf = Buffer.isBuffer(b) ? b : Buffer.from(String(b), 'utf8'); return crypto.createHash('sha1').update('blob ' + buf.length + '\0').update(buf).digest('hex'); };
const blobOfFile = f => { try { return blobOf(fs.readFileSync(f)); } catch (_) { return null; } };
let _br;
const browser = () => {
  if (process.env.PYQ_SNAP_BROWSER) return process.env.PYQ_SNAP_BROWSER;   /* 模拟钩子：假装是另一个浏览器 */
  if (_br !== undefined) return _br;
  try {
    const exe = process.env.CHROMIUM_PATH || require('playwright').chromium.executablePath();
    _br = String(execFileSync(exe, ['--version'], { timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'] })).trim() || null;
  } catch (_) { _br = null; }
  return _br;
};
const pageSha = () => { try { return sha1(fs.readFileSync(PAGE)); } catch (_) { return null; } };
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { return null; } };
/* 被测页面文件：MUSETAB_URL（文件路径或 file:// 地址，去掉 ?…#…）；未设＝仓库 index.html */
const pageFile = () => {
  const u = process.env.MUSETAB_URL;
  if (!u) return PAGE;
  try { return path.resolve(decodeURIComponent(u.replace(/^file:\/\//, '').split(/[?#]/)[0])); } catch (_) { return null; }
};
/* 被测页面是不是仓库里的 index.html（MUSETAB_URL 未设，或指向同一个文件） */
const testsRepoPage = () => pageFile() === PAGE;
let _same;
/* 旧快照（来源记在 snap_src.json）用：返回放行理由（字符串）；不满足条件返回 ''。结果按进程缓存 */
const same = () => {
  if (_same !== undefined) return _same;
  _same = '';
  const S = load(), b = browser(), p = pageSha();
  if (S && S.page && S.browser && b && p && testsRepoPage() && b !== S.browser && p === S.page)
    _same = '被测页面＝快照来源页面（index.html sha1 ' + p.slice(0, 12) + '），浏览器「' + b + '」≠ 快照生成时「' + S.browser + '」';
  return _same;
};
const log = {};
/* 旧快照：套件在快照比较不相等时调用：放行则记一笔并返回 true */
const excuse = (where, key) => {
  if (!same()) return false;
  (log[where] = log[where] || []).push(key);
  return true;
};
/* 新快照（记录自带来源，v708_snap.js / v709_snap.js 用）：why＝decide(...).why，mode 必须是 same 才调 */
const excuseBy = (where, key, why) => { (log[where] = log[where] || []).push(key); log[where].why = why; return true; };
/* 放行清单：进程退出时逐段打印（套件不用另调） */
const report = where => {
  const ks = log[where];
  if (ks && ks.length) console.log('ℹ️ ' + where + ' 快照放行 ' + ks.length + ' 处（' + (ks.why || same()) + '；按同一页面认，逐项：' + JSON.stringify(ks.slice()) + '）');
};
const FAILS = [];
/* 现场重生失败：立即打 ❌（run_all 见 ❌ 判红），退出时再汇总一次 */
const fail = (where, msg) => { const s = '❌ ' + where + ' 现场重生基线失败：' + msg + '（取不到来源页面或重生失败一律判红，不静默放行）'; FAILS.push(s); console.log(s); };
const note = (where, msg) => console.log('ℹ️ ' + where + ' 现场重生基线：' + msg);
process.on('exit', code => { Object.keys(log).forEach(report); if (FAILS.length) { console.log('❌ 快照现场重生失败 ' + FAILS.length + ' 处（见上）'); if (!code) process.exitCode = 1; } });   /* 套件自己 process.exit(0) 也改成 1：单跑也判红 */

/* 旧快照的来源记录（snap_src.json）：{commit, blob, browser, page} */
const legacy = () => { const S = load(); return S ? { commit: S.commit || '', blob: S.blob || '', browser: S.browser || '', page: S.page || '' } : null; };
/* 比较前判一次：direct / same / regen（见文件头）。pageF＝被测页面文件（缺省 pageFile()） */
const decide = (src, pageF) => {
  const b = browser(), f = pageF || pageFile(), p = f ? blobOfFile(f) : null;
  if (!src || !src.browser) return { mode: 'direct', why: '快照没有来源记录，直接比' };
  if (b && b === src.browser) return { mode: 'direct', why: '同一浏览器「' + b + '」，直接比' };
  if (p && src.blob && p === src.blob) return { mode: 'same', why: '被测页面＝快照来源页面（blob ' + p.slice(0, 12) + '），浏览器「' + b + '」≠ 快照生成时「' + src.browser + '」' };
  return { mode: 'regen', why: '被测页面（blob ' + String(p || '?').slice(0, 12) + '）≠ 快照来源页面（blob ' + String(src.blob || '?').slice(0, 12) + '），浏览器「' + b + '」≠ 快照生成时「' + src.browser + '」' };
};
const git = (args, o) => execFileSync('git', ['-C', ROOT].concat(args), Object.assign({ maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 }, o || {}));
const hasCommit = c => { try { git(['cat-file', '-e', c + '^{commit}']); return true; } catch (_) { return false; } };
const sleepSync = ms => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (_) {} };
/* 来源页面：取 <commit>:muse-tab/index.html（本地没有就补取这一个提交），核 blob，按 derive 派生，写进 os.tmpdir() 返回文件路径；取不到抛错（调用方判红） */
const NEEDLE_VL = 'const VOX_LAYER_DRAW = 1;';
const srcPage = (src, derive) => {
  const commit = process.env.PYQ_SNAP_SRC_COMMIT || (src && src.commit) || '';
  if (!src || !src.blob) throw new Error('快照没有记来源页面 blob');
  if (!commit) throw new Error('快照没有记来源提交（写快照后须 node snap_src.js --stamp 补记）');
  if (!/^[0-9a-f]{7,40}$/.test(commit)) throw new Error('来源提交不是提交号：' + commit);
  if (!hasCommit(commit)) {
    /* CI 两路并行时可能两个套件同时补取同一提交（.git/shallow.lock 冲突）：取不到就等一会儿再看（对方可能已取到）、再试，最多 6 次；
       远端明确说没有这个提交（not our ref 等）立即放弃 */
    let err = null;
    for (let i = 0; i < 6 && !hasCommit(commit); i++) {
      try { git(['fetch', '--no-tags', '--depth=1', 'origin', commit], { timeout: 180000 }); err = null; }
      catch (e) { err = e; if (/not our ref|couldn't find remote ref|unadvertised object|did not send all necessary objects/i.test(String(e.stderr || e.message || e))) break; sleepSync(4000 * (i + 1)); }
    }
    if (!hasCommit(commit)) throw new Error('本地没有来源提交 ' + commit.slice(0, 12) + '，git fetch 也取不到：' + (err ? String(err.stderr || err.message || err).trim().split('\n').slice(-1)[0] : '取后仍没有'));
  }
  let buf;
  try { buf = git(['show', commit + ':' + PAGE_REL]); } catch (e) { throw new Error('来源提交 ' + commit.slice(0, 12) + ' 里没有 ' + PAGE_REL); }
  if (blobOf(buf) !== src.blob) throw new Error('来源提交 ' + commit.slice(0, 12) + ' 的页面 blob ' + blobOf(buf).slice(0, 12) + ' ≠ 快照记录 ' + src.blob.slice(0, 12));
  let out = buf.toString('utf8');
  if (derive === 'VOX_LAYER_DRAW=0') {   /* v70.7 回落形态（tv_v706eng / tv_v706int 的基线）：那串字恰一处才换 */
    const n = out.split(NEEDLE_VL).length - 1;
    if (n !== 1) throw new Error('来源页面里「' + NEEDLE_VL + '」应恰一处，实为 ' + n + ' 处');
    out = out.replace(NEEDLE_VL, 'const VOX_LAYER_DRAW = 0;');
  } else if (derive) throw new Error('不认识的派生方式：' + derive);
  const t = path.join(os.tmpdir(), 'pyq_snapsrc_' + sha1(out).slice(0, 16) + '.html');
  if (!fs.existsSync(t)) { const x = t + '.' + process.pid; fs.writeFileSync(x, out); fs.renameSync(x, t); }
  return t;
};
/* 子进程重生：node <script> args，env 追加 o.env 与 PYQ_SNAP_CHILD=1（子进程里不再判 regen）、独立 TMPDIR；子进程的断言红绿不管（它跑的是来源页面），
   只读它写出的 o.out（JSON）。子进程输出不回显（里面有来源页面上的 ❌），存进日志文件，失败时只摘尾巴、去掉 ❌ 再打 */
const regenChild = o => {
  /* 子进程的 TMPDIR 要短：Chromium 把单例套接字建在 TMPDIR 下，路径超过 108 字节就起不来（Socket path too long） */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir().length <= 60 ? os.tmpdir() : '/tmp', 'rg-'));
  const env = Object.assign({}, process.env, o.env || {}, { PYQ_SNAP_CHILD: '1', TMPDIR: tmp });
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [o.script].concat(o.args || []), { cwd: __dirname, env, encoding: 'utf8', maxBuffer: 64 << 20, timeout: o.timeout || +process.env.PYQ_SNAP_REGEN_TIMEOUT || 900000 });
  const logF = path.join(os.tmpdir(), 'pyq_regen_' + path.basename(o.script, '.js') + '_' + process.pid + '.log');
  try { fs.writeFileSync(logF, (r.stdout || '') + (r.stderr || '')); } catch (_) {}
  let res = null; try { res = JSON.parse(fs.readFileSync(o.out, 'utf8')); } catch (_) {}
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
  const sec = ((Date.now() - t0) / 1000).toFixed(0);
  if (!res) {
    const tail = String((r.stdout || '') + (r.stderr || '')).split('\n').filter(Boolean).slice(-4).map(l => '      ' + l.replace(/❌/g, '✗').slice(0, 300)).join('\n');
    throw new Error('子进程（' + path.basename(o.script) + '，' + sec + ' 秒，退出 ' + (r.status != null ? r.status : r.signal || r.error) + '）没写出 ' + o.out + '；日志 ' + logF + (tail ? '\n' + tail : ''));
  }
  return { res, sec, log: logF };
};
/* 写快照时记来源：被测页＝HEAD 的 index.html 就记 HEAD，否则留空（提交后 --stamp 补） */
const commitFor = blob => {
  try { const hb = String(git(['rev-parse', 'HEAD:' + PAGE_REL])).trim(); if (hb === blob) return String(git(['rev-parse', 'HEAD'])).trim(); } catch (_) {}
  return '';
};
const srcNow = pageF => { const f = pageF || pageFile(), blob = f ? blobOfFile(f) : null; return { commit: blob ? commitFor(blob) : '', blob: blob || '', browser: browser() || '' }; };

if (require.main === module && process.argv.includes('--write')) {
  const b = browser(), p = pageSha(), bl = blobOfFile(PAGE);
  if (!b || !p) { console.log('❌ 取不到浏览器版本或页面'); process.exit(1); }
  fs.writeFileSync(FILE, JSON.stringify({ note: 'v70.7 CI 修：仓库内谱面快照（v706_ref_snap.json 的 eng / int 段、v705data_base.json 的 Z2、v706_v705_base.json）的来源——生成时的被测页面 sha1 与浏览器版本（见 tests/snap_src.js）；v70.8 第 0 步补 commit（来源提交，CI 现场重生基线用）与 blob（页面 git blob）；v70.8 集成起 v707_off_snap.json 冻结、不再由本记录描述（来源＝线上 v70.7 19d2dd7，见 tests/v708/int.js N4）', page: p, browser: b, commit: commitFor(bl), blob: bl }, null, 1) + '\n');
  console.log('→ ' + FILE + '：' + p + ' · ' + b);
}
/* 补记来源提交：node snap_src.js --stamp [提交，缺省 HEAD]——v709_off_snap.json（v70.9 第 0 步起；v708_off_snap.json 冻结）里 blob＝该提交 index.html、commit 为空的段补上 */
if (require.main === module && process.argv.includes('--stamp')) {
  const i = process.argv.indexOf('--stamp'), c = String(git(['rev-parse', (process.argv[i + 1] && !/^--/.test(process.argv[i + 1])) ? process.argv[i + 1] : 'HEAD'])).trim();
  const bl = String(git(['rev-parse', c + ':' + PAGE_REL])).trim();
  const F8 = process.env.V709_SNAP_FILE || path.join(__dirname, 'fixtures', 'v709_off_snap.json');   /* V709_SNAP_FILE：自测钩子（同 v709_snap.js） */
  let all = null; try { all = JSON.parse(fs.readFileSync(F8, 'utf8')); } catch (_) {}
  if (!all) { console.log('❌ 读不到 ' + F8); process.exit(1); }
  const hit = Object.keys(all).filter(k => all[k] && all[k].src && all[k].src.blob === bl && !all[k].src.commit);
  hit.forEach(k => { all[k].src.commit = c; });
  if (hit.length) fs.writeFileSync(F8, JSON.stringify(all, null, 1) + '\n');
  console.log('→ ' + F8 + '：' + hit.length + ' 段补记来源提交 ' + c.slice(0, 12) + '（页面 blob ' + bl.slice(0, 12) + '）' + (hit.length ? '：' + hit.join(' ') : ''));
}
module.exports = { FILE, ROOT, PAGE, browser, pageSha, pageFile, blobOf, blobOfFile, same, excuse, excuseBy, report, fail, note, legacy, decide, srcPage, regenChild, commitFor, srcNow };
