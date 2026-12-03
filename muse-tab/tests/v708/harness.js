'use strict';
/* v70.8 新套件公用骨架（规格 docs/spec-2026-12-v708.md §4.1；第 0 步集成人建）：tv_v708mark / tv_v708rpt / tv_v708eng / tv_v708int / tv_v708fn 五个主套件
   只负责加载本目录的「段文件」并汇总，断言一律写在段文件里——各组只改自己的段文件，主套件与本文件由集成人维护（按组拆文件，避免合并冲突，§5.2）。
   段文件导出 { seg: 段名, owner: 负责组, ids: [断言编号…], run: async ctx => {…} }；run 里用 ctx 的工具写断言：
     ctx.T(ok, 名称, 细节)      记一条断言（名称以断言编号开头，如 'A2 …'；失败打 ❌，run_all 以 ❌ 判红）
     ctx.want(编号)             env ONLY 过滤（ONLY 可写段名或断言编号；缺省全跑）
     ctx.note(文字)             打 ℹ️ 参考行（不判）
     ctx.browser()              按需启动 Chromium（CHROMIUM_PATH；整个套件共用一个，第一次调用才启动；不调用就不开浏览器）
     ctx.open(查询串, 选项)      新开一个窗口打开被测页（MUSETAB_URL，缺省本版 index.html），等脚本就绪、收页面错误；返回 {ctx, pg, errs}，套件结束统一关
     ctx.EV(pg, fn, arg)        page.evaluate，出错返回 {err}
     ctx.J                      JSON.stringify
     ctx.URL0 / ctx.TESTS / ctx.ROOT / ctx.FX708（tests/fixtures/v708）/ ctx.FXN（tests/fixtures/notation）
   汇总：打开过页面的，末尾加一条「E 页面脚本错误 0」；输出 PASS n/total（空壳 0/0 也照打，run_all 按退出码与 ❌ 判）。 */
const fs = require('fs'), path = require('path');
const TESTS = path.resolve(__dirname, '..');
const ROOT = path.resolve(TESTS, '..', '..');
const toUrl = u => /^file:/.test(u) ? u : 'file://' + path.resolve(u);
const URL0 = process.env.MUSETAB_URL ? toUrl(process.env.MUSETAB_URL) : 'file://' + path.resolve(TESTS, '../index.html');
const withQ = (u, q) => u + (u.includes('?') ? '&' : '?') + q;
const ONLY = (process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean);

async function runSuite(name, segFiles) {
  let pass = 0, total = 0; const fails = [];
  const T = (ok, nm, d) => { total++; if (ok) pass++; else fails.push(String(nm).split(' ')[0]); console.log((ok ? '✅' : '❌') + ' ' + nm + (d != null && !ok ? '：' + String(d).slice(0, 1600) : '')); };
  let B = null; const opened = [], pageErrs = [];
  const browser = async () => { if (!B) { const { chromium } = require('playwright'); B = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' }); } return B; };
  const open = async (q, o) => {
    o = o || {};
    const b = await browser(), ctx = await b.newContext({ viewport: { width: o.w || 1280, height: o.h || 900 } }), pg = await ctx.newPage();
    const errs = []; pg.on('pageerror', e => { errs.push(e.message); pageErrs.push(e.message); }); pg.on('dialog', d => d.dismiss().catch(() => {}));
    await pg.goto(withQ(o.url || URL0, q || 'x=1'));
    await pg.waitForFunction(() => typeof renderOffscreen === 'function' && typeof loadSong === 'function' && document.readyState === 'complete', null, { timeout: 60000 });
    await pg.evaluate(() => { window.SF_PLAYWAIT = false; window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {} try { const t = document.querySelector('#flw-tour'); if (t) t.remove(); } catch (_) {} });
    const r = { ctx, pg, errs }; opened.push(r); return r;
  };
  const EV = (pg, fn, arg) => pg.evaluate(fn, arg).catch(e => ({ err: String(e && e.message || e).slice(0, 300) }));
  const segs = segFiles.map(f => require(path.join(__dirname, f)));
  const wantSeg = s => !ONLY.length || ONLY.includes(s.seg) || (s.ids || []).some(i => ONLY.includes(i));
  for (const s of segs) {
    if (!wantSeg(s)) continue;
    const ctx = { T, note: m => console.log('ℹ️ ' + m), want: id => !ONLY.length || ONLY.includes(s.seg) || ONLY.includes(id), browser, open, EV, J: JSON.stringify,
      URL0, TESTS, ROOT, FX708: path.join(TESTS, 'fixtures', 'v708'), FXN: path.join(TESTS, 'fixtures', 'notation'), seg: s.seg, owner: s.owner };
    try { await s.run(ctx); } catch (e) { T(false, s.seg + ' 段运行异常（' + s.owner + '）', String(e && e.stack || e).slice(0, 800)); }
  }
  if (opened.length) T(pageErrs.length === 0, 'E 页面脚本错误 0', pageErrs.slice(0, 5).join(' | '));
  for (const o of opened) { try { await o.ctx.close(); } catch (_) {} }
  if (B) { try { await B.close(); } catch (_) {} }
  const nSeg = segs.length, nIds = segs.reduce((a, s) => a + (s.ids || []).length, 0);
  console.log((fails.length ? '❌ ' : '') + 'PASS ' + pass + '/' + total + ' · ' + name + '（段文件 ' + nSeg + ' 个：' + segs.map(s => s.seg + '〔' + s.owner + '〕').join(' · ') + '；登记断言编号 ' + nIds + ' 个' + (total ? '' : '，第 0 步空壳尚无断言') + '）' + (fails.length ? ' 失败：' + fails.join(' ') : ''));
  process.exit(fails.length ? 1 : 0);
}
module.exports = { runSuite, URL0, TESTS, ROOT, withQ };
