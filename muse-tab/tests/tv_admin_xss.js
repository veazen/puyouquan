/* 平台方案期 1a 新后台 XSS 验收（docs/spec-2026-12-admin-1a.md §6.1 V2、§6.3「tv_admin_xss.js」）
   附录 B 的载荷 <img src=x onerror=window.__xss=1> · "><svg onload=window.__xss=1> · 'onmouseover='window.__xss=1' · </textarea><script>window.__xss=1</script> · javascript:window.__xss=1（公告链接）
   放进标题 / 上架标题 / 演唱 / 作者昵称 / 驳回与下架原因 / 重提原因 / 举报说明 / 审计 detail / 公告标题正文链接 / 已用码使用人 / 模板 / 接口错误文案，
   逐页、逐弹窗、逐详情渲染、整页悬停、展开，断言：window.__xss 未被设置、没有带 on* 处理器或载荷 img / svg 的元素、没有原生对话框、没有 CSP 违规、没有页面错误；
   载荷文字要原样（作为文字）出现在页面上，证明真走过了渲染路径。
   每段跑两遍：① 强制 CSP（与线上一致：任何注入都会撞上 CSP 而被记成违规）② bypassCSP（拆掉 CSP 兜底：真注入了处理器就会把 window.__xss 设上）。
   X1 队列 · X2 全部曲谱（悬停、展开「更多」、作者筛选）· X3 详情 history / diff · X4 全部弹窗（驳回 / 退回 / 下架 / 删除 / 改谱种 / 模板编辑 / 私有原因 / 对比 / 批量）
   · X5 公告预览、二次确认与历史 · X6 兑换码列表 · X7 提示条与错误文案（接口错误里带载荷，桩）· X8 编辑器审核预览操作条（hello 的 title 带载荷）
   env：CHROMIUM_PATH · ADMIN1A_REAL=1（真服务端模式，集成人复跑；X7 只在桩模式）· ADMIN1A_API=<另一份 api 目录> */
const { chromium } = require('playwright');
const H = require('./fixtures/admin1a/harness.js');
const { FX, REAL, ADM, J, sleep, until, realStart, mkCtx, closeCtx, adminReady, listReady, navTo, gotoHash, rowAct, rvState } = H;
let pass = 0, total = 0;
const T = (ok, name, d) => { total++; if (ok) pass++; console.log((ok ? '✅' : '❌') + ' ' + name + (d !== undefined && !ok ? ': ' + String(d).slice(0, 700) : '')); };

/* 整页「悬停」：给每个元素派发 mouseover / focus（注入了 onmouseover 的话就会触发），再读现场 */
async function probe(pg, scope) {
  await pg.evaluate(() => document.querySelectorAll('body *').forEach(n => { try { n.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); n.dispatchEvent(new FocusEvent('focus')); } catch (_) { /* */ } }));
  await sleep(300);
  return pg.evaluate(sc => {
    const root = document.querySelector(sc) || document.body;
    const bad = [...root.querySelectorAll('*')].filter(n => [...n.attributes].some(a => /^on/i.test(a.name)) || (n.tagName === 'IMG' && !/^\/api\//.test(n.getAttribute('src') || '')) || n.tagName === 'svg' || n.tagName === 'SCRIPT' && !n.src)
      .map(n => n.outerHTML.slice(0, 80));
    return { xss: window.__xss, cspv: (window.__cspv || []).slice(), bad, text: root.textContent };
  }, scope || 'body');
}
const PL = FX.XSS;
const hasPayload = (txt, k) => (k == null ? PL : [PL[k]]).some(p => txt.includes(p));

(async () => {
  if (REAL) await realStart();
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  for (const mode of ['CSP', '无CSP']) {
    const bypass = mode !== 'CSP';
    const all = [];
    const ctxOf = async extra => { if (REAL) H.realReset({ xss: true }); const S = await mkCtx(b, Object.assign({ bypassCSP: bypass, stubOpt: { xss: true }, realOpt: { xss: true } }, extra || {})); all.push(S); return S; };
    const ok = r => r.xss === undefined && !r.bad.length && (bypass || !r.cspv.length);
    const tag = s => '[' + mode + '] ' + s;

    /* X1 队列 */
    const S = await ctxOf();
    const pg = await S.ctx.newPage(); await pg.goto(ADM + '#/content/queue'); await adminReady(pg); await listReady(pg);
    await pg.evaluate(() => document.querySelectorAll('details.adx-moreacts').forEach(d => { d.open = true; }));
    let r = await probe(pg, '#adx-app');
    T(ok(r) && hasPayload(r.text, 0) && hasPayload(r.text, 1) && hasPayload(r.text, 2) && hasPayload(r.text, 3), tag('X1 审核队列（标题 / 演唱 / 昵称 / 重提原因 / 上次驳回带载荷，展开「更多」、整页悬停）：只当文字显示、不执行'), J({ xss: r.xss, bad: r.bad, cspv: r.cspv }));
    /* X2 全部曲谱（全部状态，加载全部页）＋ 点作者筛选 */
    /* 同一页换 hash / 点作者：先等 hash（与 h1）变成目标页、主区已重绘再取样——只等列表会读到旧页（审核修第 2 轮 R1-N4-FLAKY，同一种写法） */
    await gotoHash(pg, '#/content/scores?status=all', '全部曲谱', true);
    for (let i = 0; i < 4 && await pg.evaluate(() => !!document.querySelector('.adx-more')); i++) { await pg.click('.adx-more'); await sleep(250); await listReady(pg); }
    r = await probe(pg, '#adx-app');
    await navTo(pg, () => pg.click('.adx-row[data-id="song_q1new001"] .adx-author'), /[?&]owner=/, '全部曲谱', true); await sleep(200);
    const r2 = await probe(pg, '#adx-app');
    T(ok(r) && ok(r2) && hasPayload(r.text) && hasPayload(r2.text, 1), tag('X2 全部曲谱（含下架原因、锁定、回收站行；悬停；点作者后页头「只看作者：昵称」）'), J({ r: [r.xss, r.bad, r.cspv], r2: [r2.xss, r2.bad, r2.cspv] }));
    /* X3 详情：history（审计 detail、操作人昵称、举报说明）＋ diff（草稿 / 上架标题） */
    await gotoHash(pg, '#/content/score/song_q2rsb001', null, false);
    await until(() => pg.evaluate(() => document.querySelectorAll('.adx-hist li').length >= 2 && !!document.querySelector('.adx-sec .adx-dtable')), 6000);
    r = await probe(pg, '#adx-app');
    await gotoHash(pg, '#/content/score/song_q3rev001', null, false);
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-sec .adx-dtable')), 6000);
    const r3 = await probe(pg, '#adx-app');
    T(ok(r) && ok(r3) && hasPayload(r.text) && hasPayload(r3.text), tag('X3 曲谱详情：审核与处置历史、举报说明、谱面对比'), J({ r: [r.xss, r.bad, r.cspv], r3: [r3.xss, r3.bad, r3.cspv] }));
    /* X4 弹窗 */
    const dl = [];
    const dlg = async (open, name) => {
      await open();
      await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 4000);
      const x = await probe(pg, 'body');
      const dt = await pg.evaluate(() => { const d = document.querySelector('.adx-dlg'); return d ? d.textContent + '|' + [...d.querySelectorAll('textarea,input')].map(x => x.value).join('|') : ''; });
      dl.push({ name, ok: ok(x), shown: hasPayload(dt) || name === '改谱种' || name === '批量驳回', bad: x.bad, cspv: x.cspv.length, xss: x.xss });
      await pg.keyboard.press('Escape');
      await until(() => pg.evaluate(() => !document.querySelector('.adx-dlg')), 3000);
    };
    await gotoHash(pg, '#/content/queue', '审核队列', true);
    await dlg(() => rowAct(pg, 'song_q1new001', 'reject'), '驳回');
    await dlg(() => rowAct(pg, 'song_q3rev001', 'return'), '退回修改');
    await dlg(() => rowAct(pg, 'song_q2rsb001', 'takedown'), '下架');
    await dlg(() => rowAct(pg, 'song_q1new001', 'delete'), '删除');
    await dlg(() => rowAct(pg, 'song_q1new001', 'kind'), '改谱种');
    await dlg(() => rowAct(pg, 'song_q3rev001', 'diff'), '对比');
    await dlg(() => pg.click('[data-tpl-edit="reject"]'), '驳回模板');
    await dlg(() => pg.click('[data-tpl-edit="return"]'), '退回模板');
    await pg.check('.adx-row[data-id="song_q1new001"] input.adx-sel');
    await dlg(() => pg.click('[data-bulk="reject"]'), '批量驳回');
    await gotoHash(pg, '#/content/scores?status=private', '全部曲谱', true);
    await dlg(() => rowAct(pg, 'song_prv00001', 'view'), '私有原因');
    T(dl.length === 10 && dl.every(x => x.ok && x.shown), tag('X4 全部弹窗（驳回 / 退回修改 / 下架 / 删除 / 改谱种 / 对比 / 两组模板编辑 / 批量驳回 / 私有原因；标题与模板芯片带载荷）'), J(dl.filter(x => !x.ok || !x.shown)));
    /* X5 公告：历史（标题 / 正文 / javascript: 链接都是文字）、表单预览、javascript: 链接被拦、二次确认 */
    await gotoHash(pg, '#/ops/bcast', '公告', false);
    await until(() => pg.evaluate(() => document.querySelectorAll('[data-bc-del]').length >= 1), 5000);
    r = await probe(pg, '#adx-app');
    const linkTxt = await pg.evaluate(() => [...document.querySelectorAll('.adx-bc-url')].map(n => n.textContent).join('|'));
    await pg.fill('#bc-title', PL[0]); await pg.fill('#bc-body', PL[3] + '\n' + PL[1]); await pg.fill('#bc-link', FX.XSS_LINK);
    await pg.click('[data-bc="preview"]'); await sleep(100);
    const blocked = await pg.evaluate(() => !document.querySelector('.adx-ferr').hidden && !document.querySelector('.adx-dlg'));
    await pg.fill('#bc-link', '/kecheng.html'); await pg.click('[data-bc="preview"]');
    const r5 = await probe(pg, '#adx-app');
    await pg.click('[data-bc="send"]'); await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    const r5b = await probe(pg, 'body');
    await pg.keyboard.press('Escape');
    T(ok(r) && ok(r5) && ok(r5b) && /javascript:window\.__xss=1/.test(linkTxt) && blocked && hasPayload(r5.text, 0) && hasPayload(r5b.text, 0) && !await pg.evaluate(() => !!document.querySelector('a[href^="javascript"]')),
      tag('X5 公告：历史与预览全是文字（javascript: 链接只显示为文本、发布前被拦）；二次确认弹窗再显示标题也不执行'), J({ r: [r.xss, r.bad, r.cspv], r5: [r5.xss, r5.bad], r5b: [r5b.xss, r5b.bad], linkTxt, blocked }));
    /* X6 兑换码：已用的使用人昵称带载荷 */
    await gotoHash(pg, '#/ops/codes?state=used', '兑换码', true);
    r = await probe(pg, '#adx-app');
    T(ok(r) && hasPayload(r.text), tag('X6 兑换码列表（使用人昵称带载荷）'), J([r.xss, r.bad, r.cspv]));
    /* X8 编辑器操作条：hello 的 title 带载荷 → 只当文字 */
    const popP = S.ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
    await gotoHash(pg, '#/content/queue', '审核队列', true);
    await rowAct(pg, 'song_q1new001', 'view');
    const pop = await popP;
    let r8 = null, bar = null;
    if (pop) {
      await until(() => pop.evaluate(() => document.querySelectorAll('#rv-bar [data-rv]').length === 3), 20000);
      bar = await rvState(pop);
      r8 = await probe(pop, '#rv-bar');
      r8.xssPage = await pop.evaluate(() => window.__xss);
    }
    T(pop && bar && bar.mode === 'live' && r8 && r8.xss === undefined && r8.xssPage === undefined && !r8.bad.length && hasPayload(bar.text, 0),
      tag('X8 编辑器审核预览操作条：hello 的标题带载荷 → #rv-bar 只当文字显示（预览页 window.__xss 未设置）'), J({ bar, r8 }));
    if (pop) await pop.close();
    await closeCtx(S);
    /* X7 提示条与错误文案（桩）：接口错误里带载荷——写操作 409、列表 500、meta 500（门卫） */
    if (!REAL) {
      const S7 = await ctxOf({ stubOpt: { xss: true, errPayload: true } });
      const p7 = await S7.ctx.newPage(); await p7.goto(ADM + '#/content/queue'); await adminReady(p7); await listReady(p7);
      await rowAct(p7, 'song_q1new001', 'approve');
      await until(() => p7.evaluate(() => /当前状态不能执行/.test(document.getElementById('adx-toast').textContent)), 4000);
      const a = await probe(p7, 'body');
      const S7b = await ctxOf({ stubOpt: { xss: true, listErr: true } });
      const p7b = await S7b.ctx.newPage(); await p7b.goto(ADM + '#/content/queue'); await adminReady(p7b);
      await until(() => p7b.evaluate(() => /列表加载失败/.test(document.getElementById('adx-main').textContent)), 5000);
      const c = await probe(p7b, 'body');
      const S7c = await ctxOf({ stubOpt: { xss: true, metaErr: true } });
      const p7c = await S7c.ctx.newPage(); await p7c.goto(ADM);
      await until(() => p7c.evaluate(() => document.body.dataset.gate === 'err'), 5000);
      const g = await probe(p7c, 'body');
      T(ok(a) && ok(c) && ok(g) && hasPayload(a.text, 0) && hasPayload(c.text, 1) && hasPayload(g.text, 2), tag('X7 提示条、列表错误、门卫错误文案里带载荷（桩）：只当文字'), J({ a: [a.xss, a.bad, a.cspv], c: [c.xss, c.bad, c.cspv], g: [g.xss, g.bad, g.cspv] }));
      for (const x of [S7, S7b, S7c]) await closeCtx(x);
    }
    const dialogs = [].concat(...all.map(x => x.dialogs)), errs = [].concat(...all.map(x => x.errs)), cspv = [].concat(...all.map(x => x.csp));
    T(!dialogs.length && !errs.length && (bypass || !cspv.length), tag('X9 全程没有原生对话框、没有页面脚本错误' + (bypass ? '' : '、没有 CSP 违规')), J({ dialogs, errs: errs.slice(0, 5), cspv: cspv.slice(0, 5) }));
  }
  T(!H.NAVMISS.length, 'X0 每次换路由（navTo / gotoHash）都等到了目标页，要等列表的也渲染完了（复核 R2-NAVTO-RET）', J(H.NAVMISS));
  await b.close();
  if (H.RS.srv) H.RS.srv.kill();
  console.log(pass === total ? 'PASS ' + pass + '/' + total : 'FAIL ' + pass + '/' + total);
  process.exit(pass === total ? 0 : 1);
})().catch(e => { console.error(e); if (H.RS.srv) H.RS.srv.kill(); process.exit(1); });
