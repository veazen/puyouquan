'use strict';
/* v70.7 CI 修（run 46824595020）：仓库内谱面快照跨浏览器版本不成立。
   v70.7 起谱面对拍改比仓库内快照（v707_snap.js、v706_snap.js 的 eng / int 段、fixtures/v705data_base.json 的 Z2、fixtures/v706_v705_base.json），
   快照是本机 Chromium（Chrome for Testing 158）生成的；CI 按 package-lock 装 Playwright 1.61.1（Chrome 149）。避让排版用 canvas measureText 的
   字墨外框（actualBoundingBox*，见 index.html avTxt），这组数值随浏览器 / Skia 版本有亚像素差，带力度 / 歌词避让的少数谱面摘要因此不同——
   不是谱面退化，而是「快照 = 某版页面在某个浏览器里的输出」，换了浏览器就不再是同一个量。
   规则（只放行、不放宽）：先照常比快照；不同时，若 ①快照的来源页面与被测页面逐字节相同（sha1 记在 fixtures/snap_src.json）且 ②当前浏览器 ≠ 快照生成时的浏览器，
   这一处才按「同一页面」认过，并在日志里逐项列出放行了哪些。被测页面一变（下一个改谱面的版本）或浏览器相同，就照旧判红。
   改谱面的版本要在 CI 里用同一浏览器现场渲染来源页面重生基线（列为 v70.8 第 0 步），届时本文件随之改写。
   重写来源记录：node snap_src.js --write（在生成快照的同一台机器、同一页面上跑；逐项审过快照后再写）。 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const FILE = path.join(__dirname, 'fixtures', 'snap_src.json');
const PAGE = path.resolve(__dirname, '..', 'index.html');
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
let _br;
const browser = () => {
  if (_br !== undefined) return _br;
  try {
    const exe = process.env.CHROMIUM_PATH || require('playwright').chromium.executablePath();
    _br = String(execFileSync(exe, ['--version'], { timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'] })).trim() || null;
  } catch (_) { _br = null; }
  return _br;
};
const pageSha = () => { try { return sha1(fs.readFileSync(PAGE)); } catch (_) { return null; } };
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { return null; } };
/* 被测页面是不是仓库里的 index.html（MUSETAB_URL 未设，或指向同一个文件） */
const testsRepoPage = () => {
  const u = process.env.MUSETAB_URL;
  if (!u) return true;
  try { return path.resolve(u.replace(/^file:\/\//, '').split('?')[0]) === PAGE; } catch (_) { return false; }
};
let _same;
/* 返回放行理由（字符串）；不满足条件返回 ''。结果按进程缓存 */
const same = () => {
  if (_same !== undefined) return _same;
  _same = '';
  const S = load(), b = browser(), p = pageSha();
  if (S && S.page && S.browser && b && p && testsRepoPage() && b !== S.browser && p === S.page)
    _same = '被测页面＝快照来源页面（index.html sha1 ' + p.slice(0, 12) + '），浏览器「' + b + '」≠ 快照生成时「' + S.browser + '」';
  return _same;
};
const log = {};
/* 套件在快照比较不相等时调用：放行则记一笔并返回 true */
const excuse = (where, key) => {
  if (!same()) return false;
  (log[where] = log[where] || []).push(key);
  return true;
};
/* 放行清单：进程退出时逐段打印（套件不用另调） */
const report = where => {
  const ks = log[where];
  if (ks && ks.length) console.log('ℹ️ ' + where + ' 快照放行 ' + ks.length + ' 处（' + same() + '；按同一页面认，逐项：' + JSON.stringify(ks) + '）');
};
process.on('exit', () => { Object.keys(log).forEach(report); });
if (require.main === module && process.argv.includes('--write')) {
  const b = browser(), p = pageSha();
  if (!b || !p) { console.log('❌ 取不到浏览器版本或页面'); process.exit(1); }
  fs.writeFileSync(FILE, JSON.stringify({ note: 'v70.7 CI 修：仓库内谱面快照（v707_off_snap.json、v706_ref_snap.json 的 eng / int 段、v705data_base.json 的 Z2、v706_v705_base.json）的来源——生成时的被测页面 sha1 与浏览器版本（见 tests/snap_src.js）', page: p, browser: b }, null, 1) + '\n');
  console.log('→ ' + FILE + '：' + p + ' · ' + b);
}
module.exports = { FILE, browser, pageSha, same, excuse, report };
