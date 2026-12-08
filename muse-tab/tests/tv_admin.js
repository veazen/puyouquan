/* 平台方案期 1a 新后台浏览器端验收（docs/spec-2026-12-admin-1a.md §6.3 F 组；方案 docs/plan-2026-12-admin.md §7.2 / §8）
   两种模式同一套断言：
   · 桩模式（缺省）：Playwright 把 https://www.puyouquan.com/* 接到 muse-tab/site/（/admin/* 带与 nginx 相同的强制 CSP 响应头），
     https://zhipu.puyouquan.com/ 接真编辑器 muse-tab/index.html，/api/* 由 tests/fixtures/admin1a/stub.js 按契约 §3 的内存桩应答；
   · 真服务端模式（ADMIN1A_REAL=1，集成人跑）：照 tv_admin0 起 api/server.js（临时库、DEV_OTP、CLI 任命管理员），按同一份夹具直接写库，
     /api/* 原样转发给本地服务并带登录 cookie（服务端照常做 Host / Origin / Content-Type 校验）。需要期 1a 服务端（S 组）的迁移与接口；
     只在真服务端模式下才有的断言标「（真）」，只在桩模式下的标「（桩）」。
   段：G 门卫 · N 导航 · Q 审核队列 · S 全部曲谱与详情 · O 公告 · K 兑换码 · R 预览操作条 · M 390px · C esc / csv / maskCode · P CSP · B 发布规则 · L 旧页链接 · D 原生弹窗桩
   env：CHROMIUM_PATH · ADMIN1A_REAL=1 · ADMIN1A_API=<另一份 api 目录>（真服务端模式用，缺省本仓库 api/）· ADMIN1A_ONLY=G,N,…（只跑这些段）· ADMIN1A_LOG=1（失败时打印服务端日志） */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const H = require('./fixtures/admin1a/harness.js');
const { FX, ROOT, SITE, API, REAL, ADM, RS, J, sleep, until, call, realStart, realReset, realQ, mkCtx, closeCtx,
  adminReady, listReady, navTo, gotoHash, afterList, ids, writes, openAdmin, dlgFill, dlgOk, dlgGone, toastText, rowAct, stubRow, rvState } = H;
const ADMIN_DIR = path.join(SITE, 'admin');
const ONLY = process.env.ADMIN1A_ONLY ? new Set(process.env.ADMIN1A_ONLY.split(',').map(s => s.trim().toUpperCase())) : null;
const seg = k => !ONLY || ONLY.has(k);
let pass = 0, total = 0;
const T = (ok, name, d) => { total++; if (ok) pass++; console.log((ok ? '✅' : '❌') + ' ' + name + (d !== undefined && !ok ? ': ' + String(d).slice(0, 600) : '')); };
/* 预览页几何（R9）：操作条底、观看工具条上下沿、按钮左右；谱面标题＝谱面 SVG 里字号最大的文字，看它中心点上压着的是不是两条工具条 */
const rvGeo = pg => pg.evaluate(() => {
  const bar = document.getElementById('rv-bar').getBoundingClientRect(), vb = document.getElementById('viewerbar').getBoundingClientRect();
  const btn = [...document.querySelectorAll('#rv-bar [data-rv]')].map(b => b.getBoundingClientRect()).map(r => [Math.round(r.left), Math.round(r.right)]);
  const texts = [...document.querySelectorAll('#stage svg text')].map(t => ({ t: t.textContent || '', fs: parseFloat(getComputedStyle(t).fontSize) || 0, r: t.getBoundingClientRect() }))
    .filter(x => x.r.height > 0 && x.t.trim()).sort((a, b2) => b2.fs - a.fs);
  let title = null;
  if (texts[0]) {
    const r = texts[0].r, cx = Math.min(innerWidth - 1, Math.max(0, Math.round(r.left + r.width / 2))), cy = Math.round(r.top + r.height / 2);
    const hit = cy >= 0 && cy < innerHeight ? document.elementFromPoint(cx, cy) : null;
    title = { t: texts[0].t.slice(0, 20), top: Math.round(r.top), bottom: Math.round(r.bottom), hit: hit ? hit.tagName + '#' + hit.id : null, hitVb: !!(hit && hit.closest('#viewerbar, #rv-bar')) };
  }
  return { sw: document.documentElement.scrollWidth, iw: innerWidth, barB: Math.round(bar.bottom), vbT: Math.round(vb.top), vbB: Math.round(vb.bottom), vbH: Math.round(vb.height), btn, title };
});

(async () => {
  if (REAL) { await realStart(); }
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const ALL = [];   /* 全部上下文：最后汇总 D / P */
  const ctxOf = async o => { if (REAL) realReset(o && o.realOpt); const S = await mkCtx(b, o); ALL.push(S); return S; };

  /* ---------------- G 门卫 ---------------- */
  if (seg('G')) {
    for (const who of ['anon', 'user']) {
      const S = await ctxOf({ who });
      const pg = await S.ctx.newPage(); await pg.goto(ADM);
      await until(() => pg.evaluate(() => ['login', 'role'].includes(document.body.dataset.gate)), 8000);
      const r = await pg.evaluate(() => ({ gate: !document.getElementById('adx-gate').hidden, app: document.getElementById('adx-app').hidden,
        msg: document.getElementById('adx-gate-msg').textContent, go: !document.getElementById('adx-gate-go').hidden, href: document.getElementById('adx-gate-go').getAttribute('href') }));
      const adminCalls = S.reqs.filter(x => /^\/api\/admin\//.test(x.path)).length;
      if (who === 'anon') T(r.gate && r.app && /请先登录/.test(r.msg) && r.go && r.href === '../me.html' && adminCalls === 0, 'G1 未登录 → 门卫「请先登录」＋ 去登录链接 ../me.html，主体不显示、不请求后台接口', J({ r, adminCalls }));
      else T(r.gate && r.app && /仅平台管理员/.test(r.msg) && !r.go && adminCalls === 0, 'G2 普通用户 / 创作者 → 门卫「此页面仅平台管理员可用」，不请求后台接口', J({ r, adminCalls }));
      await closeCtx(S);
    }
    const S = await ctxOf();
    const pg = await openAdmin(S);
    const r = await pg.evaluate(() => ({ hash: location.hash, gate: document.getElementById('adx-gate').hidden, app: !document.getElementById('adx-app').hidden,
      me: document.getElementById('adx-me').textContent, h1: (document.querySelector('#adx-main h1') || {}).textContent }));
    T(r.gate && r.app && r.hash === '#/content/queue' && r.h1 === '审核队列' && /小管/.test(r.me) && S.reqs.some(x => x.path === '/api/admin/meta'),
      'G3 管理员 → 取 /api/admin/meta 后进主体，空 hash 落到 #/content/queue（审核队列）', J(r));
    await closeCtx(S);
  }

  /* ---------------- N 导航 ---------------- */
  if (seg('N')) {
    const S = await ctxOf();
    const pg = await openAdmin(S);
    const nav = await pg.evaluate(() => ({
      nw: [...document.querySelectorAll('#adx-nav a[data-nav]')].map(a => a.textContent.replace(/\d+$/, '') + '=' + a.getAttribute('href')),
      old: [...document.querySelectorAll('#adx-nav a[data-legacy]')].map(a => a.textContent + '=' + a.getAttribute('href') + (a.getAttribute('target') ? '!' : '')),
      text: document.getElementById('adx-nav').textContent,
      cnt: (document.querySelector('#adx-nav [data-count="queue"]') || {}).textContent || '', cntHidden: (document.querySelector('#adx-nav [data-count="queue"]') || {}).hidden,
      oldlink: (document.querySelector('.adx-oldlink') || {}).getAttribute ? document.querySelector('.adx-oldlink').getAttribute('href') : '' }));
    T(J(nav.nw) === J(['审核队列=#/content/queue', '全部曲谱=#/content/scores', '公告=#/ops/bcast', '兑换码=#/ops/codes']),
      'N1 新页四项：审核队列 / 全部曲谱 / 公告 / 兑换码', J(nav.nw));
    T(nav.old.length === 5 && nav.old.filter(x => /=\.\.\/admin\.html$/.test(x)).length === 4 && nav.old.some(x => x === '课程=../kcadmin.html')
      && nav.old.filter(x => /旧版后台/.test(x)).length === 4 && !/工单|官方曲库|编辑精选|质量|预约|后台成员|注销/.test(nav.text) && nav.oldlink === '../admin.html',
      'N2 其余模块指回旧页（概览 / 举报 / 用户 / 审计与系统 → ../admin.html 标「旧版后台」，课程 → ../kcadmin.html），同标签页打开；1b 以后的模块不出现', J(nav));
    T(!nav.cntHidden && nav.cnt === String(REAL ? realQ("SELECT COUNT(*) n FROM scores WHERE status='pending' OR (status='published' AND rev_status='pending')")[0].n : S.stub.meta().counts.queue),
      'N3 审核队列徽标＝meta.counts.queue', J(nav));
    /* 审核修第 2 轮（R1-N4-FLAKY）：hashchange 是异步派发的——点完 / 后退 / 前进先等 hash 与 h1 都变成目标页、主区已重绘，再等列表（原先立即 listReady，旧页已就绪就读到旧 h1） */
    await navTo(pg, () => pg.click('#adx-nav a[data-nav="content/scores"]'), '#/content/scores', '全部曲谱', true);
    const h1 = await pg.evaluate(() => ({ hash: location.hash, on: (document.querySelector('#adx-nav a.on') || {}).textContent, h1: document.querySelector('#adx-main h1').textContent }));
    await navTo(pg, () => pg.goBack(), '#/content/queue', '审核队列', true);
    const h2 = await pg.evaluate(() => ({ hash: location.hash, h1: document.querySelector('#adx-main h1').textContent }));
    await navTo(pg, () => pg.goForward(), '#/content/scores', '全部曲谱', true);
    const h3 = await pg.evaluate(() => ({ hash: location.hash, h1: document.querySelector('#adx-main h1').textContent }));
    T(h1.hash === '#/content/scores' && /全部曲谱/.test(h1.on) && h1.h1 === '全部曲谱' && h2.hash === '#/content/queue' && h2.h1 === '审核队列' && h3.h1 === '全部曲谱',
      'N4 hash 路由：点导航换页并高亮，浏览器后退 / 前进复原', J([h1, h2, h3]));
    await pg.evaluate(() => { location.hash = '#/nope/x'; });
    await until(() => pg.evaluate(() => /页面不存在/.test(document.getElementById('adx-main').textContent)), 3000);
    const nf = await pg.evaluate(() => ({ t: document.getElementById('adx-main').textContent, a: (document.querySelector('#adx-main a[href="#/content/queue"]') || {}).textContent }));
    T(/页面不存在/.test(nf.t) && /返回审核队列/.test(nf.a || ''), 'N5 未知路由 →「页面不存在」＋ 返回审核队列', J(nf));
    await closeCtx(S);
  }

  /* ---------------- Q 审核队列 ---------------- */
  if (seg('Q')) {
    const S = await ctxOf();
    const pg = await openAdmin(S);
    const q1 = await pg.evaluate(() => [...document.querySelectorAll('#adx-main .adx-list > .adx-row')].map(r => ({
      id: r.dataset.id, img: !!r.querySelector('.adx-thumb img'), ph: !!r.querySelector('.adx-thumb.ph'), type: (r.querySelector('[data-type]') || {}).dataset ? r.querySelector('[data-type]').dataset.type : '',
      kind: (r.querySelector('.b-kind') || {}).textContent || '', src: (r.querySelector('.b-src') || {}).textContent || '', wait: (r.querySelector('.adx-wait') || {}).textContent || '',
      resub: (r.querySelector('.adx-resub') || {}).textContent || '', rep: (r.querySelector('.b-rep') || {}).textContent || '', mine: r.classList.contains('mine'),
      acts: [...r.querySelectorAll('[data-act]')].map(b => b.dataset.act), sel: !!r.querySelector('input.adx-sel') })));
    const byId = Object.fromEntries(q1.map(x => [x.id, x]));
    const want = ['song_q1new001', 'song_q2rsb001', 'song_q3rev001', 'song_q4inf001', 'song_q5mine01', 'song_q6new002', 'song_q7new003'];
    T(J(q1.map(x => x.id)) === J(want), 'Q1 队列首屏：待审新发布 / 重提 / 更新审核 / 本人 / 推断中，按提交时间最老在前', J(q1.map(x => x.id)));
    const a = byId.song_q1new001 || {}, rsb = byId.song_q2rsb001 || {}, rev = byId.song_q3rev001 || {}, inf = byId.song_q4inf001 || {}, mine = byId.song_q5mine01 || {};
    T(a.img && a.type === 'new' && /简谱 › 儿歌/.test(a.kind) && /MusicXML/.test(a.src) && /^已等 30 小时$|^已等 1 天$/.test(a.wait.replace(/\s+/g, ' ')) || (REAL && a.img && a.type === 'new' && /已等/.test(a.wait)),
      'Q2 行内：缩图、类型徽标、谱种、来源、「已等 N 小时」', J(a));
    T(inf.kind === '推断中' && /来源推断中/.test(inf.src) && inf.ph, 'Q2b 谱种未算（kind:null）显示「推断中」，没有缩图显示占位', J(inf));
    T(rsb.type === 'resubmit' && /原下架原因：谱面与原曲不符/.test(rsb.resub) && /举报 1/.test(rsb.rep), 'Q3 平台下架后重提：「重提」徽标 ＋ 原下架原因（D4）', J(rsb));
    T(rev.type === 'revision' && rev.acts.includes('diff') && mine.mine && J(mine.acts) === J(['view', 'diff']) && !mine.sel && a.sel,
      'Q4 更新审核标「更新审核」；本人的谱（mine:1）只有预览 / 检查、没有操作按钮、不能勾选', J({ rev, mine }));
    /* 通过 */
    await rowAct(pg, 'song_q1new001', 'approve');
    await until(() => pg.evaluate(() => !document.querySelector('.adx-row[data-id="song_q1new001"]')), 4000);
    const w1 = writes(S, /\/scores\/song_q1new001\/review$/);
    T(w1.length === 1 && J(w1[0].body) === J({ action: 'approve' }) && /application\/json/.test(w1[0].ct) && /已通过并上架/.test(await toastText(pg)),
      'Q5 通过 → POST review {action:"approve"}（JSON），行从队列移走，提示条报结果', J({ w1, t: await toastText(pg) }));
    /* 驳回：模板芯片 ＋ 必填 */
    await rowAct(pg, 'song_q6new002', 'reject');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    const chips = await pg.evaluate(() => [...document.querySelectorAll('.adx-dlg .adx-chip')].map(c => c.textContent));
    await dlgOk(pg); await sleep(150);
    const empty = await pg.evaluate(() => ({ err: (document.querySelector('.adx-dlg .adx-dlg-err') || {}).textContent || '', open: !!document.querySelector('.adx-dlg') }));
    const nBefore = writes(S, /\/review$/).length;
    await pg.click('.adx-dlg .adx-chip >> nth=1');
    const filled = await pg.inputValue('.adx-dlg [name="note"]');
    await dlgOk(pg); await dlgGone(pg);
    await until(() => writes(S, /song_q6new002\/review$/).length > 0, 3000);
    const w2 = writes(S, /song_q6new002\/review$/)[0] || {};
    T(chips.length === 5 && chips[0] === '谱面音符/节拍错误较多' && empty.open && /请填写驳回原因/.test(empty.err) && nBefore === 1 && filled === chips[1]
      && w2.body && w2.body.action === 'reject' && w2.body.note === chips[1],
      'Q6 驳回：弹窗模板芯片（meta.tpl.reject）、原因必填（空着点确定不发请求）、芯片一键填入 → POST {action:"reject", note}', J({ chips, empty, filled, w2 }));
    /* 退回修改 */
    await rowAct(pg, 'song_q3rev001', 'return');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    const rtChips = await pg.evaluate(() => ({ c: [...document.querySelectorAll('.adx-dlg .adx-chip')].map(c => c.textContent), td: !(document.querySelector('.adx-dlg [data-f="takedown"]') || { hidden: true }).hidden }));
    await pg.click('.adx-dlg .adx-chip >> nth=0'); await dlgOk(pg); await dlgGone(pg);
    await until(() => writes(S, /song_q3rev001\/review$/).length > 0, 3000);
    const w3 = writes(S, /song_q3rev001\/review$/)[0] || {};
    T(rtChips.c.length === 4 && rtChips.c[0] === '标题或演唱者填写有误' && !rtChips.td && w3.body && w3.body.action === 'return' && w3.body.note === rtChips.c[0] && w3.body.takedown === undefined,
      'Q7 退回修改：退回模板芯片、必填意见 → POST {action:"return", note}（更新审核不给「同时下架」）', J({ rtChips, w3 }));
    /* 对比（更新审核 → /diff 两列；新发布 → 只给当前稿 ＋ 安全检查 ＋ 来源软件） */
    await gotoHash(pg, '#/content/queue?type=revision', '审核队列', true);
    const S2 = S;   // 已退回的 q3 不在队列里了：换一份干净数据看对比
    if (!REAL) { const rr = stubRow(S2, 'song_q3rev001'); rr.rev_status = 'pending'; } else realQ("UPDATE scores SET rev_status='pending' WHERE id='song_q3rev001'");
    await pg.reload(); await adminReady(pg); await listReady(pg);
    const qf = S.reqs.filter(x => x.path === '/api/admin/scores').pop() || {};
    const typeIds = await ids(pg);
    await rowAct(pg, 'song_q3rev001', 'diff');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg .adx-dtable')), 4000);
    const df = await pg.evaluate(() => ({ cols: document.querySelectorAll('.adx-dlg .adx-dtable thead th').length, chg: [...document.querySelectorAll('.adx-dlg .adx-dtable tr.chg')].map(r => r.dataset.k),
      danger: (document.querySelector('.adx-dlg .adx-ddanger') || {}).textContent || '' }));
    await dlgOk(pg); await dlgGone(pg);
    T(qf.query && qf.query.status === 'queue' && qf.query.type === 'revision' && J(typeIds) === J(['song_q3rev001']) && df.cols === 3 && df.chg.includes('title') && df.chg.includes('notes') && /未发现危险内容/.test(df.danger),
      'Q8 筛选写进 hash（type=revision → 请求带 status=queue&type=revision）；更新对比三列、改动项高亮、安全检查', J({ q: qf.query, typeIds, df }));
    await gotoHash(pg, '#/content/queue', '审核队列', true);
    await rowAct(pg, 'song_q7new003', 'diff');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg .adx-dtable')), 4000);
    const dn = await pg.evaluate(() => ({ cols: document.querySelectorAll('.adx-dlg .adx-dtable thead th').length, src: (document.querySelector('.adx-dlg .adx-dsrc') || {}).textContent || '' }));
    await dlgOk(pg); await dlgGone(pg);
    T(dn.cols === 2 && /MusicXML 导入 · MuseScore 4\.4\.2/.test(dn.src), 'Q9 新发布的「检查」：只给当前稿一列 ＋ 来源软件', J(dn));
    /* 批量驳回 */
    await pg.check('.adx-row[data-id="song_q2rsb001"] input.adx-sel');
    await pg.check('.adx-row[data-id="song_q7new003"] input.adx-sel');
    const bb = await pg.evaluate(() => ({ t: document.querySelector('.adx-bcount').textContent, dis: document.querySelector('[data-bulk="reject"]').disabled }));
    await pg.click('[data-bulk="reject"]');
    await dlgFill(pg, { note: '批量驳回测试原因' });
    await afterList(pg, S, async () => { await dlgOk(pg); await dlgGone(pg); });
    const wb = writes(S, /\/scores\/bulk$/)[0] || {};
    const after = await ids(pg);
    T(/已选 2 首/.test(bb.t) && !bb.dis && wb.body && J(wb.body) === J({ ids: ['song_q2rsb001', 'song_q7new003'], act: 'reject', note: '批量驳回测试原因' }) && !after.includes('song_q2rsb001') && !after.includes('song_q7new003'),
      'Q10 批量驳回：勾 2 首 → 同一原因 POST /scores/bulk {ids, act:"reject", note}（按列表顺序）→ 整页刷新', J({ bb, wb: wb.body, after }));
    await closeCtx(S);

    /* bulk_item：其中一首状态已变 → 409，整批不执行，提示是哪一首 */
    const S3 = await ctxOf();
    const p3 = await openAdmin(S3);
    await p3.check('.adx-row[data-id="song_q6new002"] input.adx-sel');
    await p3.check('.adx-row[data-id="song_q7new003"] input.adx-sel');
    if (!REAL) stubRow(S3, 'song_q7new003').status = 'rejected'; else realQ("UPDATE scores SET status='rejected' WHERE id='song_q7new003'");
    await p3.click('[data-bulk="reject"]');
    await dlgFill(p3, { note: '原因' }); await dlgOk(p3); await dlgGone(p3);
    await until(() => p3.evaluate(() => /本次批量未执行任何操作/.test(document.getElementById('adx-toast').textContent)), 4000);
    const bi = await p3.evaluate(() => ({ t: document.getElementById('adx-toast').textContent, bad: [...document.querySelectorAll('.adx-row.bad')].map(r => r.dataset.id) }));
    const q6 = stubRow(S3, 'song_q6new002');
    T(/第 2 首/.test(bi.t) && /本次批量未执行任何操作/.test(bi.t) && J(bi.bad) === J(['song_q7new003']) && q6 && q6.status === 'pending',
      'Q11 批量里有一首不满足 → 409 bulk_item：提示「第 2 首…本次批量未执行任何操作」并标出该行，其余一首状态不变', J({ bi, q6: q6 && q6.status }));
    /* 编辑模板 → 驳回弹窗用新模板 */
    await p3.click('[data-tpl-edit="reject"]');
    await until(() => p3.evaluate(() => !!document.querySelector('.adx-dlg textarea[name="v"]')), 3000);
    const tv0 = await p3.inputValue('.adx-dlg textarea[name="v"]');
    await p3.fill('.adx-dlg textarea[name="v"]', '新模板甲\n新模板乙\n新模板甲\nx');
    await dlgOk(p3); await sleep(150);
    const tErr = await p3.evaluate(() => (document.querySelector('.adx-dlg .adx-dlg-err') || {}).textContent || '');
    await p3.fill('.adx-dlg textarea[name="v"]', '新模板甲\n新模板乙\n新模板甲');
    await dlgOk(p3); await dlgGone(p3);
    await until(() => writes(S3, /\/settings\/reject_tpl$/).length > 0, 3000);
    const wt = writes(S3, /\/settings\/reject_tpl$/)[0] || {};
    await rowAct(p3, 'song_q6new002', 'reject');
    await until(() => p3.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    const chips2 = await p3.evaluate(() => [...document.querySelectorAll('.adx-dlg .adx-chip')].map(c => c.textContent));
    await p3.click('.adx-dlg [data-dlg="cancel"]'); await dlgGone(p3);
    T(tv0.split('\n').length === 5 && /2–60 字/.test(tErr) && wt.method === 'PUT' && J(wt.body) === J({ v: ['新模板甲', '新模板乙'] }) && J(chips2) === J(['新模板甲', '新模板乙']),
      'Q12 编辑驳回模板：每行一条、去重、2–60 字前端先拦 → PUT /settings/reject_tpl {v} → 驳回弹窗芯片随之更新', J({ tErr, wt: wt.body, chips2 }));
    /* 批量上限：limits.bulk（桩里调成 2 验证按钮置灰 ＋ 提示） */
    await closeCtx(S3);
    /* Q15（审核修 F6）：别的管理员已经通过了这一首，本页再点「通过」→ 409 → 提示条报原因，并刷新列表与计数（旧行不留在列表里） */
    {
      const S5 = await ctxOf();
      const p5 = await openAdmin(S5);
      if (REAL) await call('POST', '/api/admin/scores/song_q7new003/review', { action: 'approve' }, RS.cookies.adm00001);
      else Object.assign(S5.stub.st.rows.find(x => x.id === 'song_q7new003'), { status: 'published', pub_at: S5.stub.NOW, pub_title: '虫儿飞' });
      const nList = S5.reqs.filter(x => x.method === 'GET' && x.path === '/api/admin/scores').length, nMeta = S5.reqs.filter(x => x.path === '/api/admin/meta').length;
      await rowAct(p5, 'song_q7new003', 'approve');
      await until(() => p5.evaluate(() => !document.querySelector('.adx-row[data-id="song_q7new003"]')), 6000);
      await until(() => S5.reqs.filter(x => x.path === '/api/admin/meta').length > nMeta, 3000);   /* refreshMeta 去抖 300ms */
      const q15 = { gone: await p5.evaluate(() => !document.querySelector('.adx-row[data-id="song_q7new003"]')), t: await toastText(p5),
        list: S5.reqs.filter(x => x.method === 'GET' && x.path === '/api/admin/scores').length - nList, meta: S5.reqs.filter(x => x.path === '/api/admin/meta').length - nMeta };
      T(q15.gone && /当前状态不能执行这个操作/.test(q15.t) && q15.list >= 1 && q15.meta >= 1,
        'Q15 别的管理员已处理过的谱再点「通过」→ 409：提示条报原因，列表与计数随即刷新、旧行不留', J(q15));
      await closeCtx(S5);
    }
    if (!REAL) {
      const S4 = await ctxOf({ stubOpt: { limits: { bulk: 2 } } });
      const p4 = await openAdmin(S4);
      for (const id of ['song_q1new001', 'song_q2rsb001', 'song_q6new002']) await p4.check('.adx-row[data-id="' + id + '"] input.adx-sel');
      const lim = await p4.evaluate(() => ({ dis: document.querySelector('[data-bulk="reject"]').disabled, over: !document.querySelector('.adx-bover').hidden, t: document.querySelector('.adx-bover').textContent }));
      T(lim.dis && lim.over && /一次最多 2 首/.test(lim.t), 'Q13 勾选超过 limits.bulk → 批量按钮置灰并提示「一次最多 N 首」（桩把上限调成 2）', J(lim));
      /* 空态 */
      await gotoHash(p4, '#/content/queue?q=' + encodeURIComponent('不存在的关键词zz'), '审核队列', true);
      const em = await p4.evaluate(() => (document.querySelector('#adx-main .adx-empty') || {}).textContent || '');
      const qq = S4.reqs.filter(x => x.path === '/api/admin/scores').pop() || {};
      T(em === '队列已清空' && qq.query && qq.query.q === '不存在的关键词zz', 'Q14 关键词筛选进请求；没有结果 →「队列已清空」', J({ em, q: qq.query }));
      await closeCtx(S4);
    }
  }

  /* ---------------- S 全部曲谱与详情 ---------------- */
  if (seg('S')) {
    const S = await ctxOf();
    const pg = await openAdmin(S, '#/content/scores');
    const first = await pg.evaluate(() => ({ n: document.querySelectorAll('#adx-main .adx-list > .adx-row').length, more: !!document.querySelector('.adx-more'),
      cnt: (document.querySelector('.adx-count') || {}).textContent }));
    const r0 = S.reqs.filter(x => x.path === '/api/admin/scores').pop() || {};
    let rounds = 0;
    while (rounds < 6 && await pg.evaluate(() => !!document.querySelector('.adx-more'))) {
      const n = await pg.evaluate(() => document.querySelectorAll('#adx-main .adx-list > .adx-row').length);
      await pg.click('.adx-more'); rounds++;
      await until(() => pg.evaluate(k => document.querySelectorAll('#adx-main .adx-list > .adx-row').length > k && !document.querySelector('.adx-more[disabled]'), n), 4000);
    }
    const got = await ids(pg);
    const wantPub = REAL ? realQ("SELECT id FROM scores WHERE status='published'").map(x => x.id) : S.stub.st.rows.filter(r => r.status === 'published').map(r => r.id);
    T(r0.query && r0.query.status === 'published' && !r0.query.cursor && first.n === 50 && first.more && got.length === wantPub.length && new Set(got).size === got.length && J([...got].sort()) === J([...wantPub].sort()),
      'S1 全部曲谱：界面缺省 status=published，首屏 50 首 ＋「加载更多」走 next 拿全 ' + wantPub.length + ' 首（含 61 首同秒上架），无重无漏', J({ q: r0.query, first, got: got.length, want: wantPub.length, rounds }));
    /* 筛选 → 查询串 */
    await afterList(pg, S, () => pg.selectOption('#adx-main select[name="status"]', 'platform'));
    await afterList(pg, S, () => pg.selectOption('#adx-main select[name="kind"]', 'jianpu.gequ'));
    await afterList(pg, S, () => pg.selectOption('#adx-main select[name="src"]', 'mxl'));
    await afterList(pg, S, () => pg.selectOption('#adx-main select[name="official"]', '0'));
    await pg.fill('#adx-main input[name="q"]', '平台'); await afterList(pg, S, () => pg.press('#adx-main input[name="q"]', 'Enter'));
    const fq = S.reqs.filter(x => x.path === '/api/admin/scores').pop() || {};
    const fh = await pg.evaluate(() => location.hash);
    const fl = await ids(pg);
    T(J(fq.query) === J({ status: 'platform', kind: 'jianpu.gequ', src: 'mxl', official: '0', q: '平台' }) && /status=platform/.test(fh) && /kind=jianpu.gequ/.test(fh) && J(fl) === J(['song_plt00001']),
      'S2 筛选（状态 / 谱种 / 来源 / 官方 / 关键词）写进 hash 并生成正确查询串，换条件不带 cursor', J({ q: fq.query, fh, fl }));
    /* 全部状态：推断中、按 acts 出按钮 */
    await gotoHash(pg, '#/content/scores?status=all', '全部曲谱', true);
    for (let i = 0; i < 4 && await pg.evaluate(() => !!document.querySelector('.adx-more')); i++) await afterList(pg, S, () => pg.click('.adx-more'));
    const acts = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#adx-main .adx-list > .adx-row')].map(r => [r.dataset.id,
      { a: [...r.querySelectorAll('[data-act]')].map(b => b.dataset.act), v: (x => x && x.tagName === 'A' ? x.getAttribute('href') + '|' + x.getAttribute('rel') + '|' + x.getAttribute('target') : '')(r.querySelector('[data-act="view"]')),
        k: (r.querySelector('.b-kind') || {}).textContent || '', st: [...r.querySelectorAll('[data-st],[data-td],[data-lock]')].map(x => x.textContent).join('/') }])));
    const A = k => (acts[k] || { a: [] }).a;
    T((acts.song_pub0001 || {}).v === 'https://puku.puyouquan.com/kanpu.html?pub=song_pub0001|noopener|_blank' && J(A('song_pub0001')) === J(['view', 'return', 'takedown', 'kind', 'delete'])
      && J(A('song_plt00001')) === J(['view', 'restore', 'kind', 'delete']) && J(A('song_rcy00001')) === J(['view', 'restore']) && !A('lib-os-molihua').includes('kind')
      && J(A('song_minepub1')) === J(['view']) && J(A('song_own00001')) === J(['view', 'kind', 'delete']) && J(A('song_rej00001')) === J(['view', 'kind', 'delete'])
      && (acts.song_q4inf001 || {}).k === '推断中' && /平台下架\/锁定/.test((acts.song_lck00001 || {}).st),
      'S3 按服务端 acts 出按钮：已上架「查看」开 puku 看谱页（新标签、noopener）；平台下架有「重新上架」；回收站只有「移出回收站」；官方曲库无「改谱种」；本人的谱无操作；推断中；平台下架 ＋ 锁定徽标',
      J({ pub: A('song_pub0001'), plt: A('song_plt00001'), rcy: A('song_rcy00001'), lib: A('lib-os-molihua'), mine: A('song_minepub1'), own: A('song_own00001'), lck: acts.song_lck00001 }));
    const libB = await pg.evaluate(() => [...document.querySelectorAll('.adx-row[data-id="lib-os-molihua"] .adx-badge')].map(b => b.textContent));
    T(libB.filter(t => t === '官方曲库').length === 1 && !A('lib-os-molihua').includes('return'),
      'S3b 官方曲库谱：只出一个「官方曲库」徽标（来源已是官方曲库，审核修 F8）；没有「退回修改」（审核修 F7）', J({ libB, acts: A('lib-os-molihua') }));
    /* 下架（锁定勾选） */
    await rowAct(pg, 'song_pub0003', 'takedown');
    await dlgFill(pg, { note: '版权方投诉', lock: true });
    await afterList(pg, S, async () => { await dlgOk(pg); await dlgGone(pg); });
    const wtd = writes(S, /song_pub0003\/takedown$/)[0] || {};
    T(J(wtd.body) === J({ note: '版权方投诉', lock: true }), 'S4 下架：原因必填 ＋「版权投诉成立，锁定」勾选 → POST /takedown {note, lock:true}', J(wtd));
    await listReady(pg);
    /* 重新上架 */
    await rowAct(pg, 'song_plt00001', 'restore');
    await until(() => pg.evaluate(() => /重新上架/.test((document.querySelector('.adx-dlg h3') || {}).textContent || '')), 3000);
    await afterList(pg, S, async () => { await dlgOk(pg); await dlgGone(pg); });
    const wrs = writes(S, /song_plt00001\/restore$/)[0] || {};
    T(J(wrs.body) === J({}) && /已重新上架/.test(await toastText(pg)), 'S5 重新上架：确认弹窗 → POST /restore {}（无体也发 {}）', J({ wrs, t: await toastText(pg) }));
    /* 改谱种 */
    await rowAct(pg, 'song_own00001', 'kind');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg select[name="pz"]')), 3000);
    await pg.selectOption('.adx-dlg select[name="pz"]', 'jita');
    const subs = await pg.evaluate(() => [...document.querySelectorAll('.adx-dlg select[name="sub"] option')].map(o => o.value));
    await pg.selectOption('.adx-dlg select[name="sub"]', 'zhitan');
    await dlgOk(pg); await dlgGone(pg);
    await until(() => writes(S, /song_own00001\/kind$/).length > 0, 3000);
    const wk = writes(S, /song_own00001\/kind$/)[0] || {};
    await until(() => pg.evaluate(() => /人工/.test((document.querySelector('.adx-row[data-id="song_own00001"] .b-kind') || {}).textContent || '')), 3000);
    const kb = await pg.evaluate(() => (document.querySelector('.adx-row[data-id="song_own00001"] .b-kind') || {}).textContent);
    const KN = require(path.join(API, 'kindname.js')).PZ.find(x => x.id === 'jita'), kbWant = KN.name + ' › ' + KN.subs.find(x => x.id === 'zhitan').name + '（人工）';
    T(J(subs) === J(['tanchang', 'zhitan']) && J(wk.body) === J({ pz: 'jita', sub: 'zhitan' }) && kb === kbWant,
      'S6 改谱种：一级 / 二级联动下拉（读 meta.pz）→ POST /kind {pz, sub}，行内谱种换成「…（人工）」', J({ subs, wk: wk.body, kb }));
    /* 删除（进回收 30 天） */
    await rowAct(pg, 'song_rej00001', 'delete');
    await until(() => pg.evaluate(() => /30 天后/.test((document.querySelector('.adx-dlg .adx-dlg-body') || {}).textContent || '')), 3000);
    await dlgFill(pg, { reason: '一' }); await dlgOk(pg); await sleep(120);
    const de = await pg.evaluate(() => (document.querySelector('.adx-dlg .adx-dlg-err') || {}).textContent || '');
    await dlgFill(pg, { reason: '重复上传的谱' });
    await afterList(pg, S, async () => { await dlgOk(pg); await dlgGone(pg); });
    const wd = writes(S, /song_rej00001$/)[0] || {};
    T(/至少 2 个字/.test(de) && wd.method === 'DELETE' && wd.query.reason === '重复上传的谱' && /application\/json/.test(wd.ct),
      'S7 删除：提示「30 天后彻底清除，期间可移出回收站」、原因 2–200 字 → DELETE /scores/:id?reason=（带 JSON 头过 Content-Type 闸）', J({ de, wd }));
    /* 私有草稿：先填原因再签令牌 */
    const popP = S.ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null);
    await rowAct(pg, 'song_prv00001', 'view');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg [name="reason"]')), 3000);
    const noTicket = writes(S, /review-ticket$/).length;
    await dlgFill(pg, { reason: '核实用户举报' }); await dlgOk(pg);
    const pop = await popP;
    await until(() => writes(S, /review-ticket$/).length > noTicket, 4000);
    const wtk = writes(S, /review-ticket$/).pop() || {};
    if (pop) await until(() => /review=song_prv00001&rt=/.test(pop.url()), 6000);
    T(noTicket === 0 && J(wtk.body) === J({ id: 'song_prv00001', reason: '核实用户举报' }) && pop && /^https:\/\/zhipu\.puyouquan\.com\/\?review=song_prv00001&rt=/.test(pop.url()),
      'S8 私有草稿「查看（需原因）」：先弹原因框（不先签令牌）→ POST /review-ticket {id, reason} → 预览窗口打开', J({ noTicket, wtk: wtk.body, url: pop && pop.url() }));
    if (pop) await until(() => pop.evaluate(() => { const b = document.getElementById('rv-bar'); return !!b && b.dataset.mode === 'live'; }), 20000);
    const s8b = pop ? await rvState(pop) : null;
    T(s8b && s8b.mode === 'live' && /只读/.test(s8b.text) && !/\d+ \/ \d+/.test(s8b.text) && s8b.btns.length === 0,
      'S8b 从全部曲谱打开的只读预览：操作条标「只读」、没有按钮，也不出「第几 / 共几」（审核修 F9）', J(s8b));
    if (pop) await pop.close();
    /* 点作者 → owner 筛选 */
    await afterList(pg, S, () => pg.click('.adx-row[data-id="song_own00001"] .adx-author'));
    const ow = S.reqs.filter(x => x.path === '/api/admin/scores').pop() || {};
    const oc = await pg.evaluate(() => (document.querySelector('.adx-ownerchip .adx-oname') || {}).textContent || '');
    const owIds = await ids(pg);
    const uid1 = REAL ? RS.ids.u_c00001 : 'u_c00001';
    T(ow.query && ow.query.owner === uid1 && ow.query.status === 'all' && /只看作者：小谱/.test(oc) && owIds.length > 0 && owIds.every(id => (stubRow(S, id) || {}).user_id === uid1),
      'S9 点作者名＝按 owner 筛选（hash 与请求都带 owner），页头显示「只看作者：昵称」', J({ q: ow.query, oc, n: owIds.length }));
    /* 回收站空态 */
    await gotoHash(pg, '#/content/scores?status=recycle&q=' + encodeURIComponent('没有这个'), '全部曲谱', true);
    const re = await pg.evaluate(() => (document.querySelector('#adx-main .adx-empty') || {}).textContent || '');
    T(re === '回收站是空的', 'S10 空态：回收站「回收站是空的」', re);
    /* 详情：history ＋ diff */
    await gotoHash(pg, '#/content/queue', '审核队列', true);
    await pg.click('.adx-row[data-id="song_q2rsb001"] a.adx-title');
    await until(() => pg.evaluate(() => /#\/content\/score\/song_q2rsb001$/.test(location.hash) && document.querySelectorAll('.adx-hist li').length >= 2 && !!document.querySelector('.adx-sec .adx-dtable')), 6000);
    const dt = await pg.evaluate(() => ({ h1: (document.querySelector('.adx-dtitle') || {}).textContent, logs: [...document.querySelectorAll('.adx-sec')][1] ? [...document.querySelectorAll('.adx-sec')][1].textContent : '',
      acts: [...document.querySelectorAll('.adx-detail [data-act]')].map(b => b.dataset.act), diff: !!document.querySelector('.adx-sec .adx-dtable') }));
    T(dt.h1 === '小燕子' && /平台下架/.test(dt.logs) && /审核通过/.test(dt.logs) && /谱面错误多/.test(dt.logs) && /第3小节错音/.test(dt.logs) && dt.diff
      && J(dt.acts) === J(['view', 'diff', 'approve', 'reject', 'return', 'takedown', 'kind', 'delete']),
      'S11 曲谱详情：审核与处置历史（动作中文名）、举报列表、谱面对比、同一组操作按钮', J(dt));
    /* 直接打开私有谱详情（审核修 F5）：按 id 取列表项定位——不读谱面、不弹原因框、标题是谱名；谱面对比点「填写原因后查看」才弹一次原因框 → /diff 带 reason */
    const p2 = await S.ctx.newPage(); await p2.goto(ADM + '#/content/score/song_prv00001');
    await until(() => p2.evaluate(() => !!document.querySelector('.adx-detail .adx-dtitle') && !!document.querySelector('.adx-sec [data-act="diff"]')), 6000);
    await sleep(200);
    const s12 = await p2.evaluate(() => ({ dlg: !!document.querySelector('.adx-dlg'), h1: (document.querySelector('.adx-dtitle') || {}).textContent || '' }));
    const lq = S.reqs.filter(x => x.path === '/api/admin/scores' && x.query.id === 'song_prv00001').length;
    await p2.click('.adx-sec [data-act="diff"]');
    await until(() => p2.evaluate(() => !!document.querySelector('.adx-dlg [name="reason"]')), 4000);
    const dlgT = await p2.evaluate(() => (document.querySelector('.adx-dlg h3') || {}).textContent || '');
    await dlgFill(p2, { reason: '处理版权投诉' }); await dlgOk(p2);
    await until(() => p2.evaluate(() => !!document.querySelector('.adx-sec .adx-dtable')), 6000);
    const gr = S.reqs.filter(x => x.path === '/api/admin/scores/song_prv00001' && x.method === 'GET').length;
    const dr = S.reqs.filter(x => x.path === '/api/admin/scores/song_prv00001/diff').map(x => x.query.reason || '');
    const tbl = await p2.evaluate(() => !!document.querySelector('.adx-sec .adx-dtable'));
    T(!s12.dlg && /私有草稿/.test(s12.h1) && lq >= 1 && gr === 0 && J(dr) === J(['处理版权投诉']) && /私有草稿《私有草稿/.test(dlgT) && tbl,
      'S12 直接打开私有草稿详情：按 id 取列表项定位（不读谱面、不弹原因框、标题是谱名）；谱面对比点「填写原因后查看」只弹一次原因框 → /diff 带 reason', J({ s12, lq, gr, dr, dlgT }));
    /* 批量下架（只对已上架行可勾） */
    await gotoHash(pg, '#/content/scores', '全部曲谱', true);
    const selable = await pg.evaluate(() => [...document.querySelectorAll('#adx-main .adx-row')].filter(r => r.querySelector('input.adx-sel')).length);
    await pg.check('.adx-row[data-id="song_pub0050"] input.adx-sel'); await pg.check('.adx-row[data-id="song_pub0051"] input.adx-sel');
    await pg.click('[data-bulk="takedown"]');
    await dlgFill(pg, { note: '批量下架原因' });
    await afterList(pg, S, async () => { await dlgOk(pg); await dlgGone(pg); });
    const wbt = writes(S, /\/scores\/bulk$/)[0] || {};
    T(selable >= 45 && J(wbt.body) === J({ ids: ['song_pub0051', 'song_pub0050'], act: 'takedown', note: '批量下架原因' }), 'S13 批量下架：已上架行可勾 → POST /scores/bulk {act:"takedown"}', J({ selable, wbt: wbt.body }));
    await closeCtx(S);
  }

  /* ---------------- O 公告 ---------------- */
  if (seg('O')) {
    const S = await ctxOf();
    const pg = await S.ctx.newPage(); await pg.goto(ADM + '#/ops/bcast'); await adminReady(pg);
    await until(() => pg.evaluate(() => document.querySelectorAll('[data-bc-del]').length >= 2), 5000);
    const hist = await pg.evaluate(() => ({ t: document.getElementById('adx-main').textContent, n: document.querySelectorAll('[data-bc-del]').length }));
    T(/课程模块筹备公告/.test(hist.t) && /3 人已读/.test(hist.t) && hist.n === 2, 'O1 公告历史：标题、时间、已读数、正文摘要、撤回按钮', J(hist));
    await pg.fill('#bc-title', '春季活动'); await pg.fill('#bc-body', '第一行\n第二行 <b>不加粗</b>'); await pg.fill('#bc-link', '/kecheng.html');
    await pg.click('[data-bc="preview"]');
    const pv = await pg.evaluate(() => { const c = document.querySelector('.adx-bc-preview .adx-bc-card'); return c ? { t: c.querySelector('.adx-bc-t').textContent, b: c.querySelector('.adx-bc-b').textContent, l: c.querySelector('.adx-bc-url').textContent, bold: !!c.querySelector('b b, p b') } : null; });
    T(pv && pv.t === '春季活动' && pv.b === '第一行\n第二行 <b>不加粗</b>' && pv.l === '/kecheng.html' && !pv.bold, 'O2 预览：按消息卡片渲染，标题 / 正文 / 链接都是纯文本（正文里的标签原样显示）', J(pv));
    const bad = [];
    for (const l of ['//evil.com/x', '/\\evil.com', 'https://evil.com/a', 'javascript:alert(1)', 'https://puyouquan.com.evil.com/x', '/a b']) {
      await pg.fill('#bc-link', l); await pg.click('[data-bc="send"]'); await sleep(80);
      const r = await pg.evaluate(() => ({ err: !document.querySelector('.adx-ferr').hidden, dlg: !!document.querySelector('.adx-dlg') }));
      if (!r.err || r.dlg) bad.push(l);
      if (r.dlg) { await pg.click('.adx-dlg [data-dlg="cancel"]'); await dlgGone(pg); }
    }
    T(!bad.length && !writes(S, /\/broadcast$/).length, 'O3 非站内链接（协议相对 / 反斜杠 / 外站 / javascript: / 仿冒域 / 含空白）前端先拦下，不弹确认、不发请求', J(bad));
    await pg.fill('#bc-link', 'https://www.puyouquan.com/kecheng.html');
    await pg.click('[data-bc="send"]');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    const cf = await pg.evaluate(() => document.querySelector('.adx-dlg').textContent);
    await dlgOk(pg); await dlgGone(pg);
    await until(() => writes(S, /\/broadcast$/).length > 0, 3000);
    const wb = writes(S, /\/broadcast$/)[0] || {};
    T(/将发给全站所有用户，发布后立即可见（可随时撤回）/.test(cf) && /春季活动/.test(cf) && J(wb.body) === J({ title: '春季活动', body: '第一行\n第二行 <b>不加粗</b>', link: 'https://www.puyouquan.com/kecheng.html' }),
      'O4 发布：二次确认弹窗（全站可见提示 ＋ 再显示标题）→ POST /broadcast {title, body, link}', J({ cf: cf.slice(0, 120), wb: wb.body }));
    await until(() => pg.evaluate(() => /春季活动/.test(document.querySelector('.adx-list').textContent)), 4000);
    const bid = await pg.evaluate(() => { const r = [...document.querySelectorAll('.adx-list .adx-row')].find(x => /课程模块筹备公告/.test(x.textContent)); return r ? r.dataset.id : ''; });
    await pg.click('[data-bc-del="' + bid + '"]');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    await dlgOk(pg); await dlgGone(pg);
    await until(() => writes(S, /\/broadcasts\/\d+$/).length > 0, 3000);
    const wdl = writes(S, /\/broadcasts\/\d+$/)[0] || {};
    await until(() => pg.evaluate(() => !/课程模块筹备公告/.test(document.querySelector('.adx-list').textContent)), 4000);
    const left = await pg.evaluate(() => document.querySelector('.adx-list').textContent);
    T(bid && wdl.method === 'DELETE' && wdl.path === '/api/admin/broadcasts/' + bid && !/课程模块筹备公告/.test(left), 'O5 撤回：确认弹窗 → DELETE /broadcasts/:id，历史里随即消失', J({ bid, wdl }));
    await closeCtx(S);
    if (!REAL) {
      const S2 = await ctxOf({ stubOpt: { noBcast: true } });
      const p2 = await S2.ctx.newPage(); await p2.goto(ADM + '#/ops/bcast'); await adminReady(p2);
      await until(() => p2.evaluate(() => !!document.querySelector('#adx-main .adx-empty')), 4000);
      T(await p2.evaluate(() => document.querySelector('#adx-main .adx-empty').textContent) === '还没有公告', 'O6 空态「还没有公告」（桩）');
      await closeCtx(S2);
    }
  }

  /* ---------------- K 兑换码 ---------------- */
  if (seg('K')) {
    const S = await ctxOf();
    const pg = await openAdmin(S, '#/ops/codes');
    const k1 = await pg.evaluate(() => ({ opts: [...document.querySelectorAll('#cd-kind option')].map(o => o.value + '=' + o.textContent), other: document.getElementById('cd-kind-other').parentNode.hidden,
      rows: document.querySelectorAll('#adx-main .adx-cdrow').length, code0: (document.querySelector('#adx-main .adx-cdrow .adx-code') || {}).textContent || '', more: !!document.querySelector('.adx-more') }));
    T(J(k1.opts) === J(['vip=vip（会员）', '=其他（手填）']) && k1.other, 'K1 权益下拉只有 vip 与「其他（手填）」，不默认列 pack_kaobian', J(k1.opts));
    T(k1.rows === 100 && k1.more && /^PYQ-TS\d\d-••••-WX\d\d$/.test(k1.code0), 'K2 列表首屏 100 个（与旧页同数）＋ 加载更多；码面中段打码 PYQ-XXXX-••••-XXXX', J(k1));
    await pg.click('.adx-more');
    await until(() => pg.evaluate(() => document.querySelectorAll('#adx-main .adx-cdrow').length === 105 && !document.querySelector('.adx-more')), 4000);
    const allIds = await pg.evaluate(() => [...document.querySelectorAll('#adx-main .adx-cdrow')].map(r => r.dataset.id));
    T(allIds.length === 105 && new Set(allIds).size === 105, 'K3 加载更多拿全 105 个，无重', allIds.length);
    /* 复制单个（完整码） */
    await pg.click('#adx-main .adx-cdrow >> nth=0 >> [data-copy]');
    await until(() => pg.evaluate(() => !!window.__clip), 2000);
    const clip1 = await pg.evaluate(() => window.__clip);
    T(/^PYQ-TS\d\d-MD\d\d-WX\d\d$/.test(clip1 || ''), 'K4 「复制」取完整码（打码只在显示层）', clip1);
    /* 其他权益手填 → 确认 → 生成 */
    await pg.selectOption('#cd-kind', '');
    await pg.fill('#cd-kind-other', 'pack_kaobian'); await pg.fill('#cd-days', '0'); await pg.fill('#cd-count', '3');
    await pg.click('#cd-gen');
    await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    const cf = await pg.evaluate(() => document.querySelector('.adx-dlg').textContent);
    await afterList(pg, S, async () => { await dlgOk(pg); await dlgGone(pg); });
    await until(() => pg.evaluate(() => !document.querySelector('.adx-cd-out').hidden), 4000);
    const wg = writes(S, /\/admin\/codes$/)[0] || {};
    const out = await pg.evaluate(() => ({ codes: document.querySelector('.adx-cd-codes').value.split('\n') }));
    T(/生成 3 个「pack_kaobian」兑换码（永久）/.test(cf) && J(wg.body) === J({ kind: 'pack_kaobian', days: 0, count: 3 }) && out.codes.length === 3 && out.codes.every(c => /^PYQ-/.test(c)),
      'K5 「其他」手填 pack_kaobian → 确认弹窗 → POST /codes {kind, days, count} → 结果框列出完整码', J({ cf, wg: wg.body, out }));
    await pg.click('[data-cd="copyall"]');
    await until(() => pg.evaluate(n => (window.__clip || '').split('\n').length === n, 3), 2000);
    const clipAll = await pg.evaluate(() => window.__clip);
    const dlP = pg.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await pg.click('[data-cd="csv"]');
    const dl = await dlP;
    let csv = '';
    if (dl) { const fp = await dl.path(); csv = fs.readFileSync(fp, 'utf8'); }
    T(clipAll === out.codes.join('\n') && dl && /^pyq-codes-pack_kaobian-\d{8}-\d{4}\.csv$/.test(dl.suggestedFilename()) && csv.charCodeAt(0) === 0xFEFF && /\r\n/.test(csv) && csv.split('\r\n')[1].startsWith(out.codes[0] + ',pack_kaobian,0,'),
      'K6 「复制全部」＝结果框全部码；「下载 CSV」文件名带权益与时间、BOM ＋ CRLF、每行码 / 权益 / 天数', J({ clipAll: (clipAll || '').slice(0, 60), name: dl && dl.suggestedFilename(), csv: csv.slice(0, 120) }));
    /* 筛选 */
    await afterList(pg, S, () => pg.selectOption('#adx-main select[name="state"]', 'used'));
    const kq = S.reqs.filter(x => x.path === '/api/admin/codes' && x.method === 'GET').pop() || {};
    const used = await pg.evaluate(() => [...document.querySelectorAll('#adx-main .adx-cdrow')].map(r => (r.querySelector('[data-used]') || {}).dataset.used + '|' + (r.querySelector('.adx-l2 b') || {}).textContent));
    await pg.fill('#adx-main input[name="kind"]', 'zz_none'); await afterList(pg, S, () => pg.press('#adx-main input[name="kind"]', 'Enter'));
    const kq2 = S.reqs.filter(x => x.path === '/api/admin/codes' && x.method === 'GET').pop() || {};
    const em = await pg.evaluate(() => (document.querySelector('#adx-main .adx-empty') || {}).textContent || '');
    T(kq.query && kq.query.state === 'used' && used.length === 3 && used.every(u => /^1\|小谱$/.test(u)) && kq2.query.kind === 'zz_none' && kq2.query.state === 'used' && em === '没有符合条件的兑换码',
      'K7 筛选已用 / 权益写进 hash 与查询串；已用的显示使用人昵称；带筛选没有结果「没有符合条件的兑换码」（审核修 F10：不说「还没有兑换码」）', J({ kq: kq.query, used, kq2: kq2.query, em }));
    await closeCtx(S);
  }

  /* ---------------- R 预览操作条（契约 §5） ---------------- */
  if (seg('R')) {
    const S = await ctxOf();
    const pg = await openAdmin(S);
    const zhipuAdmin = () => S.reqs.filter(x => x.host === 'zhipu.puyouquan.com' && /^\/api\/admin\//.test(x.path));
    const reviewPosts = () => writes(S, /\/scores\/[^/]+\/review$/);
    /* R1 队列点预览 → 握手 → 三个按钮 */
    const popP = S.ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
    await rowAct(pg, 'song_q1new001', 'view');
    const pop = await popP;
    let r1 = null;
    if (pop) {
      await until(() => /review=song_q1new001&rt=/.test(pop.url()), 8000);
      await until(() => pop.evaluate(() => document.body.classList.contains('viewer') && document.querySelectorAll('#rv-bar [data-rv]').length === 3), 20000);
      r1 = await rvState(pop);
    }
    const tk = writes(S, /review-ticket$/)[0] || {};
    T(pop && r1 && r1.mode === 'live' && J(r1.btns) === J(['approve', 'reject', 'next']) && /通过驳回下一条/.test(r1.text) && /新发布/.test(r1.text) && !r1.back && J(tk.body) === J({ id: 'song_q1new001' }),
      'R1 队列点「预览」→ 同步开命名窗口 pyq-review、签令牌后导航 → 预览页 #rv-bar 握手成功出「通过 / 驳回 / 下一条」', J({ url: pop && pop.url(), r1, tk: tk.body }));
    const hello = pop ? (await pop.evaluate(() => (window.__rvlog || []).filter(m => m.data && m.data.type === 'pyq-review:hello')))[0] : null;
    T(hello && hello.origin === 'https://www.puyouquan.com' && /^[A-Za-z0-9_-]{22}$/.test(hello.data.nonce) && hello.data.id === 'song_q1new001' && hello.data.kind === 'new',
      'R1b hello 来自 https://www.puyouquan.com，nonce 22 位 base64url', J(hello));
    /* R5 预览页发错 nonce / 错 id / 不在 acts 里的 act → 后台不发请求 */
    if (pop && hello) {
      const n0 = reviewPosts().length;
      await pop.evaluate(h => {
        const o = window.opener, W = 'https://www.puyouquan.com';
        o.postMessage({ type: 'pyq-review:act', v: 1, id: h.id, nonce: 'AAAAAAAAAAAAAAAAAAAAAA', act: 'approve' }, W);
        o.postMessage({ type: 'pyq-review:act', v: 1, id: 'song_q2rsb001', nonce: h.nonce, act: 'approve' }, W);
        o.postMessage({ type: 'pyq-review:act', v: 1, id: h.id, nonce: h.nonce, act: 'delete' }, W);
        o.postMessage({ type: 'pyq-review:act', v: 2, id: h.id, nonce: h.nonce, act: 'approve' }, W);
        o.postMessage(JSON.stringify({ type: 'pyq-review:act', v: 1, id: h.id, nonce: h.nonce, act: 'approve' }), W);
      }, hello.data);
      await sleep(900);
      T(reviewPosts().length === n0, 'R5 预览页发错 nonce / 错 id / 不在 acts 里的动作 / 错版本 / 非对象消息 → 后台页一律不发请求', reviewPosts().length - n0);
    }
    /* R2 点「通过」→ 后台页发 review approve（src:'preview'）→ 条上显示结果 */
    if (pop) {
      await pop.click('#rv-bar [data-rv="approve"]');
      await until(() => pop.evaluate(() => /已通过并上架/.test((document.querySelector('#rv-bar [data-rv-msg]') || {}).textContent || '')), 6000);
      const r2 = await rvState(pop);
      const wp = reviewPosts().filter(x => /song_q1new001/.test(x.path));
      const gone = await pg.evaluate(() => !document.querySelector('.adx-row[data-id="song_q1new001"]'));
      T(wp.length === 1 && J(wp[0].body) === J({ action: 'approve', src: 'preview' }) && r2 && J(r2.btns) === J(['approve!', 'reject!', 'next']) && gone && zhipuAdmin().length === 0,
        'R2 点「通过」→ 后台页用自己的会话 POST review {action:"approve", src:"preview"}；条上显示「已通过并上架」、通过 / 驳回置灰留「下一条」；队列行移走；预览页没发任何 /api/admin/* 请求', J({ wp: wp.map(x => x.body), r2, gone, z: zhipuAdmin().length }));
      /* 已决定后再发同一 act（合法 nonce）也不再执行 */
      const n1 = reviewPosts().length;
      await pop.evaluate(h => window.opener.postMessage({ type: 'pyq-review:act', v: 1, id: h.id, nonce: h.nonce, act: 'approve' }, 'https://www.puyouquan.com'), hello.data);
      await sleep(600);
      T(reviewPosts().length === n1, 'R2b 同一首已处理（decided）后再来的 approve 不再执行', reviewPosts().length - n1);
      /* R3「下一条」→ 预览窗口换到下一首并重新握手 */
      await pop.click('#rv-bar [data-rv="next"]');
      await until(() => /review=song_q2rsb001&rt=/.test(pop.url()), 8000);
      await until(() => pop.evaluate(() => document.querySelectorAll('#rv-bar [data-rv]:not([disabled])').length === 3), 20000);
      const r3 = await rvState(pop);
      const h2 = (await pop.evaluate(() => (window.__rvlog || []).filter(m => m.data && m.data.type === 'pyq-review:hello')))[0];
      T(/review=song_q2rsb001&rt=/.test(pop.url()) && r3 && J(r3.btns) === J(['approve', 'reject', 'next']) && /小燕子/.test(r3.text) && /重提/.test(r3.text) && h2 && h2.data.nonce !== hello.data.nonce && /\d+ \/ \d+/.test(r3.text),
        'R3 「下一条」→ 后台页给下一首重新签令牌、换 nonce、导航同一预览窗口 → 重新握手（类型「重提」、位置 i / N）', J({ url: pop.url(), r3, nonce2: h2 && h2.data.nonce !== hello.data.nonce }));
      /* 驳回：后台页弹原因表单，取消 → 条上「已取消驳回」；再驳回填原因 → review reject（src:preview） */
      await pop.click('#rv-bar [data-rv="reject"]');
      await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg [name="note"]')), 5000);
      await pg.click('.adx-dlg [data-dlg="cancel"]'); await dlgGone(pg);
      await until(() => pop.evaluate(() => /已取消驳回/.test((document.querySelector('#rv-bar [data-rv-msg]') || {}).textContent || '')), 5000);
      const rc = await rvState(pop);
      await pop.click('#rv-bar [data-rv="reject"]');
      await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg [name="note"]')), 5000);
      await pg.click('.adx-dlg .adx-chip >> nth=0'); await dlgOk(pg); await dlgGone(pg);
      await until(() => pop.evaluate(() => /已驳回/.test((document.querySelector('#rv-bar [data-rv-msg]') || {}).textContent || '')), 5000);
      const rj = reviewPosts().filter(x => /song_q2rsb001/.test(x.path));
      T(rc && J(rc.btns) === J(['approve', 'reject', 'next']) && rj.length === 1 && rj[0].body.action === 'reject' && rj[0].body.src === 'preview' && rj[0].body.note === '谱面音符/节拍错误较多',
        'R3b 预览里点「驳回」→ 在后台页弹驳回表单（模板 ＋ 必填）；取消回「已取消驳回」，提交后 POST review {action:"reject", note, src:"preview"}', J({ rc, rj: rj.map(x => x.body) }));
      /* 后台页在列表里直接处理正在预览的那一首 → 预览条同步 */
      await pop.click('#rv-bar [data-rv="next"]');
      await until(() => /review=song_q3rev001&rt=/.test(pop.url()), 8000);
      await until(() => pop.evaluate(() => document.querySelectorAll('#rv-bar [data-rv]:not([disabled])').length === 3), 20000);
      await rowAct(pg, 'song_q3rev001', 'approve');
      await until(() => pop.evaluate(() => /后台页/.test((document.querySelector('#rv-bar [data-rv-msg]') || {}).textContent || '')), 5000);
      const rs = await rvState(pop);
      T(rs && /已通过更新/.test(rs.msg) && J(rs.btns) === J(['approve!', 'reject!', 'next']), 'R3c 后台页在列表里直接处理了正在预览的那一首 → 也给预览发 done，操作条同步置灰', J(rs));
      /* R6 后台页内合成的 MessageEvent（isTrusted 为假）→ 不发请求 */
      const h3 = (await pop.evaluate(() => (window.__rvlog || []).filter(m => m.data && m.data.type === 'pyq-review:hello')))[0];
      await pop.click('#rv-bar [data-rv="next"]');
      await until(() => /review=song_q4inf001&rt=/.test(pop.url()), 8000);
      await until(() => pop.evaluate(() => document.querySelectorAll('#rv-bar [data-rv]:not([disabled])').length === 3), 20000);
      const h4 = (await pop.evaluate(() => (window.__rvlog || []).filter(m => m.data && m.data.type === 'pyq-review:hello')))[0];
      const n2 = reviewPosts().length;
      const syn = await pg.evaluate(h => {
        let src = null; try { src = window.open('', 'pyq-review'); } catch (_) { src = null; }
        let ok = 0;
        try { window.dispatchEvent(new MessageEvent('message', { data: { type: 'pyq-review:act', v: 1, id: h.id, nonce: h.nonce, act: 'approve' }, origin: 'https://zhipu.puyouquan.com', source: src })); ok = 1; }
        catch (_) { window.dispatchEvent(new MessageEvent('message', { data: { type: 'pyq-review:act', v: 1, id: h.id, nonce: h.nonce, act: 'approve' }, origin: 'https://zhipu.puyouquan.com' })); ok = 2; }
        return ok;
      }, h4.data);
      await sleep(700);
      T(syn > 0 && reviewPosts().length === n2 && h3 && h4 && h4.data.id === 'song_q4inf001', 'R6a 后台页内合成的 MessageEvent（来源窗口、来源、nonce 都对，但 isTrusted 为假）→ 不发请求', J({ syn, d: reviewPosts().length - n2 }));
      await pop.close();
    }
    /* R6b 外站页面打开后台页后发伪造 act → 不发请求 */
    {
      const evil = await S.ctx.newPage(); await evil.goto('https://evil.example/');
      const admP = S.ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null);
      await evil.evaluate(u => { window.__adm = window.open(u, 'admwin'); }, ADM + '#/content/queue');
      const adm = await admP;
      if (adm) { await adminReady(adm); await listReady(adm); }
      const pop2P = S.ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
      if (adm) await rowAct(adm, 'song_q6new002', 'view');
      const pop2 = await pop2P;
      if (pop2) await until(() => pop2.evaluate(() => document.querySelectorAll('#rv-bar [data-rv]').length === 3), 20000);
      const h5 = pop2 ? (await pop2.evaluate(() => (window.__rvlog || []).filter(m => m.data && m.data.type === 'pyq-review:hello')))[0] : null;
      const n3 = reviewPosts().length;
      if (h5) await evil.evaluate(h => { window.__adm.postMessage({ type: 'pyq-review:act', v: 1, id: h.id, nonce: h.nonce, act: 'approve' }, '*'); }, h5.data);
      await sleep(800);
      T(adm && pop2 && h5 && reviewPosts().length === n3, 'R6b 外站页面（evil.example）打开后台页后发伪造 act（id、nonce 都对）→ 来源窗口与来源不符，静默丢弃', J({ adm: !!adm, pop2: !!pop2, h5: !!h5, d: reviewPosts().length - n3 }));
      /* R6c（审核修 SEC-3）：后台页带 COOP same-origin-allow-popups——外站拿到的窗口引用随即失效，不能把后台标签导航到仿冒页；后台自己开的预览仍有 opener（上面 R6b 握手即证） */
      const evRef = await evil.evaluate(() => { const w = window.__adm; let nav = 'none'; try { w.location.href = 'https://evil.example/phish-admin'; nav = 'tried'; } catch (_) { nav = 'threw'; } return { closed: !!(w && w.closed), nav }; });
      await sleep(500);
      const admUrl = adm ? adm.url() : '';
      T(evRef.closed && /^https:\/\/www\.puyouquan\.com\/admin\//.test(admUrl) && pop2 && await pop2.evaluate(() => !!window.opener).catch(() => false),
        'R6c 外站 window.open 打开后台页：拿到的引用已失效（closed），导航不动后台标签（反向标签劫持）；后台自己打开的预览窗口仍有 opener', J({ evRef, admUrl }));
      if (pop2) await pop2.close();
      if (adm) await adm.close();
      /* R7 外站页面打开预览并发伪造 hello → 预览仍是被动条 */
      const tkt = REAL ? null : S.stub.ticket('song_q7new003');
      let url7 = tkt ? tkt.url : '';
      if (REAL) { const r = await call('POST', '/api/admin/review-ticket', { id: 'song_q7new003' }, RS.cookies.adm00001); url7 = r.json.url ? r.json.url.replace(/^https?:\/\/[^/]+/, 'https://zhipu.puyouquan.com') : ''; }
      const pvP = S.ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null);
      await evil.evaluate(u => { window.__pv = window.open(u, 'evilpv'); }, url7);
      const pv7 = await pvP;
      if (pv7) await until(() => pv7.evaluate(() => !!document.getElementById('rv-bar')), 20000);
      await evil.evaluate(() => { const f = { type: 'pyq-review:hello', v: 1, id: 'song_q7new003', nonce: 'FAKEFAKEFAKEFAKEFAKEFA', kind: 'new', title: '伪造', acts: ['approve', 'reject', 'next'], pos: { i: 1, n: 1 } };
        window.__pv.postMessage(f, '*'); setTimeout(() => window.__pv.postMessage(f, '*'), 1500); });
      await sleep(4800);
      const r7 = pv7 ? await rvState(pv7) : null;
      T(r7 && r7.mode === 'passive' && r7.btns.length === 0 && r7.back && !/伪造/.test(r7.text), 'R7 外站页面打开预览并发伪造 hello → 预览不认（来源不是后台），4 秒后仍是被动条、没有操作按钮', J(r7));
      if (pv7) await pv7.close();
      await evil.close();
    }
    /* R4 直接打开预览链接（无 opener）→ 被动条；预览页不发 /api/admin/* */
    {
      const tkt = REAL ? null : S.stub.ticket('song_q7new003');
      let url4 = tkt ? tkt.url : '';
      if (REAL) { const r = await call('POST', '/api/admin/review-ticket', { id: 'song_q7new003' }, RS.cookies.adm00001); url4 = r.json.url ? r.json.url.replace(/^https?:\/\/[^/]+/, 'https://zhipu.puyouquan.com') : ''; }
      const p4 = await S.ctx.newPage(); await p4.goto(url4);
      await until(() => p4.evaluate(() => !!document.getElementById('rv-bar')), 20000);
      await sleep(300);
      const r4 = await rvState(p4);
      T(r4 && r4.mode === 'passive' && r4.btns.length === 0 && r4.back && r4.href === 'https://www.puyouquan.com/admin/#/content/queue' && zhipuAdmin().length === 0,
        'R4 直接打开预览链接（无 opener）→ 只有标题、状态与「回后台」（新标签），没有操作按钮；zhipu 页面全程没发 /api/admin/* 请求', J({ r4, z: zhipuAdmin().map(x => x.path) }));
      await p4.close();
    }
    /* R8 旧页 admin.html 打开的预览（opener 为空）→ 被动条；?pub= / ?shell=classic / ?next=0 普通页面没有 #rv-bar */
    {
      const old = await S.ctx.newPage(); await old.goto('https://www.puyouquan.com/admin.html');
      await until(() => old.evaluate(() => !!document.querySelector('#ad-pane [data-pv]')), 8000);
      const popO = S.ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null);
      await old.click('#ad-pane [data-pv]');
      const po = await popO;
      if (po) { await until(() => /rt=/.test(po.url()), 8000); await until(() => po.evaluate(() => !!document.getElementById('rv-bar')), 20000); await sleep(200); }
      const r8 = po ? await rvState(po) : null;
      const op = po ? await po.evaluate(() => window.opener === null) : null;
      T(r8 && op && r8.mode === 'passive' && r8.btns.length === 0 && r8.back, 'R8a 旧版后台「预览谱面」打开的预览（w.opener=null）→ 被动条', J({ r8, op }));
      if (po) await po.close();
      await old.close();
      const plain = [];
      for (const q of ['?pub=song_pub0001', '?shell=classic', '?next=0']) {
        const p = await S.ctx.newPage(); await p.goto('https://zhipu.puyouquan.com/' + q);
        await until(() => p.evaluate(() => !document.getElementById('boot-veil') || document.getElementById('boot-veil').style.opacity === '0' || document.body.classList.contains('viewer')), 15000);
        await sleep(q === '?pub=song_pub0001' ? 1500 : 600);
        plain.push(await p.evaluate(q2 => ({ q: q2, bar: !!document.getElementById('rv-bar'), css: !!document.getElementById('rv-bar-css'), on: document.body.classList.contains('rv-on'),
          viewer: document.body.classList.contains('viewer') }), q));
        await p.close();
      }
      T(plain.every(x => !x.bar && !x.css && !x.on) && plain[0].viewer, 'R8b ?pub= 观看页、?shell=classic、?next=0 普通页面：没有 #rv-bar、不注入 #rv-bar-css、body 无 rv-on（零差异）', J(plain));
    }
    await closeCtx(S);
    /* R9 390px：操作条可换行、不横向溢出；观看页顶栏 #viewerbar 吸顶位置下移到操作条下面，两条都看得见 */
    {
      const S9 = await ctxOf({ vp: { width: 390, height: 844 } });
      const p9 = await openAdmin(S9);
      const pP = S9.ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
      await rowAct(p9, 'song_q3rev001', 'view');
      const pop9 = await pP;
      let g = null;
      if (pop9) {
        await pop9.setViewportSize({ width: 390, height: 844 });
        await until(() => pop9.evaluate(() => document.querySelectorAll('#rv-bar [data-rv]').length === 3), 20000);
        await sleep(300);
        g = { top: await rvGeo(pop9) };
        await pop9.evaluate(() => window.scrollTo(0, 600)); await sleep(200);
        g.scrolled = await rvGeo(pop9);
      }
      /* 审核修 F1：≤820px 时 body 是滚动容器，吸顶位移与 body 上内边距叠成两倍——两条之间空出一条、工具条压住谱面标题。收紧为紧贴（0–2px），且标题不被工具条盖住 */
      const ok9 = s => s && s.sw <= s.iw && s.vbT - s.barB >= -1 && s.vbH > 0 && s.btn.every(([l, r]) => l >= 0 && r <= s.iw);
      const tight = s => s && s.vbT - s.barB >= 0 && s.vbT - s.barB <= 2 && s.title && !s.title.hitVb && s.title.top >= s.vbB - 1;
      T(pop9 && ok9(g.top) && tight(g.top) && ok9(g.scrolled), 'R9 390px：预览操作条换行不溢出、按钮都在屏内；#viewerbar 紧贴操作条下面（0–2px，不空出一条）、谱面标题不被它盖住；滚动后两条仍不重叠', J(g));
      await closeCtx(S9);
      /* R9b 390px 被动条（直接打开预览链接，没有后台页）：同样紧贴、标题不被盖住 */
      const S9b = await ctxOf({ vp: { width: 390, height: 844 } });
      let url9 = '';
      if (REAL) { const r = await call('POST', '/api/admin/review-ticket', { id: 'song_q7new003' }, RS.cookies.adm00001); url9 = r.json.url ? r.json.url.replace(/^https?:\/\/[^/]+/, 'https://zhipu.puyouquan.com') : ''; }
      else url9 = S9b.stub.ticket('song_q7new003').url;
      const p9b = await S9b.ctx.newPage(); await p9b.goto(url9);
      await until(() => p9b.evaluate(() => { const b = document.getElementById('rv-bar'); return b && b.dataset.mode === 'passive' && document.body.classList.contains('viewer'); }), 20000);
      await sleep(300);
      const g9b = await rvGeo(p9b);
      T(tight(g9b) && ok9(g9b), 'R9b 390px 被动条（无后台页）：#viewerbar 紧贴操作条（0–2px）、谱面标题不被盖住', J(g9b));
      await closeCtx(S9b);
    }
  }

  /* ---------------- M 390px 无横向滚动 ---------------- */
  if (seg('M')) {
    const S = await ctxOf({ vp: { width: 390, height: 844 } });
    const pg = await S.ctx.newPage();
    const bad = [], seen = [];
    const chk = async tag => { const r = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })); seen.push(tag + ':' + r.sw); if (r.sw > r.iw) bad.push(tag + ' ' + J(r)); };
    for (const h of ['#/content/queue', '#/content/scores', '#/content/scores?status=all', '#/content/scores?status=recycle', '#/content/scores?status=platform',
      '#/content/score/song_q2rsb001', '#/content/score/song_q3rev001', '#/ops/bcast', '#/ops/codes', '#/nope']) {
      await gotoHash(pg, h, null, /queue|scores|codes/.test(h));   /* 同一页换 hash：等主区重绘再取样（审核修第 2 轮） */
      if (/score\//.test(h)) await until(() => pg.evaluate(() => document.querySelectorAll('.adx-hist').length > 0), 5000);
      await sleep(150);
      await chk(h);
    }
    await gotoHash(pg, '#/content/queue', '审核队列', true);
    const menu = await pg.evaluate(() => ({ btn: getComputedStyle(document.getElementById('adx-menu')).display !== 'none', nav: getComputedStyle(document.getElementById('adx-nav')).display }));
    await pg.click('#adx-menu');
    const menu2 = await pg.evaluate(() => ({ nav: getComputedStyle(document.getElementById('adx-nav')).display, exp: document.getElementById('adx-menu').getAttribute('aria-expanded') }));
    await chk('菜单展开');
    /* 先等 hashchange 派发到新页（hash 与 h1 换成「兑换码」、主区已重绘）再等列表：只等列表会读到旧页（队列）的行，负载高时 hashchange 还没派发就取样（集成复跑抓到的竞态） */
    await navTo(pg, () => pg.click('#adx-nav a[data-nav="ops/codes"]'), '#/ops/codes', '兑换码', true);
    const menu3 = await pg.evaluate(() => ({ nav: getComputedStyle(document.getElementById('adx-nav')).display, hash: location.hash }));
    await gotoHash(pg, '#/content/queue', '审核队列', true);
    await rowAct(pg, 'song_q6new002', 'reject'); await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 3000);
    await chk('驳回弹窗');
    await pg.keyboard.press('Escape'); await dlgGone(pg);
    await rowAct(pg, 'song_q3rev001', 'diff'); await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg .adx-dtable')), 4000);
    await chk('对比弹窗');
    await pg.keyboard.press('Escape'); await dlgGone(pg);
    T(!bad.length, 'M1 390px：每个路由、展开的菜单、弹窗都没有横向滚动（scrollWidth ≤ innerWidth）', J({ bad, seen }));
    T(menu.btn && menu.nav === 'none' && menu2.nav === 'block' && menu2.exp === 'true' && menu3.nav === 'none' && menu3.hash === '#/ops/codes',
      'M2 ≤760px 导航收进顶部「菜单」：点开显示、选中一项后收起（aria-expanded 同步）', J({ menu, menu2, menu3 }));
    await closeCtx(S);
  }

  /* ---------------- C esc / csv / maskCode ---------------- */
  if (seg('C')) {
    const S = await ctxOf();
    const pg = await openAdmin(S);
    const c = await pg.evaluate(() => {
      const P = window.PYQA;
      return { esc: P.esc('&<>"\'x'), esc2: P.esc(null), csv: P.csv([['=1+1', '+2', '-3', '@SUM(A1)', '\tt', '\rr', 'a,b', 'he said "hi"', 'l1\nl2', 'ok', 5]]),
        csv2: P.csv([[' =1+1', '\n=1+1', '＝1+1', '\u3000＋1', ' ok', '－3']]),
        mask: P.maskCode('PYQ-ABCD-EFGH-WXYZ'), mask2: P.maskCode('ABCDEFGHI') };
    });
    T(c.esc === '&amp;&lt;&gt;&quot;&#39;x' && c.esc2 === '', 'C1 esc 转义 & < > " \'（单引号 &#39;）', J(c));
    const want = '﻿' + ["'=1+1", "'+2", "'-3", "'@SUM(A1)", "'\tt", '"\'\rr"', '"a,b"', '"he said ""hi"""', '"l1\nl2"', 'ok', '5'].join(',') + '\r\n';
    T(c.csv === want, 'C2 csv：BOM ＋ CRLF；= + - @ 制表 回车开头前置单引号；逗号 / 引号 / 换行加双引号并转义（V10）', J({ got: c.csv, want }));
    const want2 = '\uFEFF' + ["' =1+1", '"\'\n=1+1"', "'＝1+1", "'\u3000＋1", ' ok', "'－3"].join(',') + '\r\n';
    T(c.csv2 === want2, 'C2b csv（审核修 SEC-5）：前导空格 / 换行 / 全角空格之后才是公式符号、或全角＝＋－＠开头，同样前置单引号；空白后不是公式的照原样', J({ got: c.csv2, want: want2 }));
    T(c.mask === 'PYQ-ABCD-••••-WXYZ' && c.mask2 === 'ABC•••GHI', 'C3 maskCode 中段打码 PYQ-ABCD-••••-WXYZ', J(c));
    await closeCtx(S);
  }

  /* ---------------- B 发布规则（publish.sh 1b） ---------------- */
  if (seg('B')) {
    const sh = fs.readFileSync(path.join(ROOT, 'deploy/publish.sh'), 'utf8');
    const a = sh.indexOf('# 1) 官网静态资源'), z = sh.indexOf('# 2) index.html 原子落位');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq-tvadmin-pub-'));
    fs.mkdirSync(path.join(dir, 'pyq_pub_site/admin'), { recursive: true });
    for (const f of fs.readdirSync(ADMIN_DIR)) fs.copyFileSync(path.join(ADMIN_DIR, f), path.join(dir, 'pyq_pub_site/admin', f));
    fs.copyFileSync(path.join(SITE, 'admin.html'), path.join(dir, 'pyq_pub_site/admin.html'));
    let ok = a > 0 && z > a, h = '', oldh = '';
    if (ok) {
      fs.writeFileSync(path.join(dir, 'run.sh'), 'set -euo pipefail\nTMP="$1"\nV="$2"\n' + sh.slice(a, z));
      try { execFileSync('bash', [path.join(dir, 'run.sh'), dir, 'tok123abc']); } catch (e) { ok = false; h = String(e.stderr || e.message); }
      if (ok) { h = fs.readFileSync(path.join(dir, 'pyq_pub_site/admin/index.html'), 'utf8'); oldh = fs.readFileSync(path.join(dir, 'pyq_pub_site/admin.html'), 'utf8'); }
    }
    const refs = [...h.matchAll(/\b(?:src|href)="([^"#][^"]*)"/g)].map(m => m[1]).filter(u => !/^(https?:)?\/\//.test(u) && /\.(js|css)(\?|$)/.test(u));
    const jsFiles = fs.readdirSync(ADMIN_DIR).filter(f => /\.(js|css)$/.test(f));
    T(ok && refs.length === 5 && refs.every(u => /\?v=tok123abc$/.test(u)) && jsFiles.every(f => refs.some(u => u === f + '?v=tok123abc')) && refs.includes('../pyq.css?v=tok123abc')
      && /pyq\.css\?v=tok123abc"/.test(oldh) && /href="admin\/"/.test(oldh),
      'B1 publish.sh 1b：admin/index.html 引的本目录 js / css 与 ../pyq.css 发版后全部带 ?v=<token>；旧页不受影响（V12）', J({ refs, jsFiles }));
    fs.rmSync(dir, { recursive: true, force: true });
  }

  /* ---------------- P 静态：CSP、无内联脚本 ---------------- */
  if (seg('P')) {
    const htmls = fs.readdirSync(ADMIN_DIR).filter(f => /\.html$/.test(f));
    const badH = [];
    for (const f of htmls) {
      const h = fs.readFileSync(path.join(ADMIN_DIR, f), 'utf8'), body = h.replace(/<!--[\s\S]*?-->/g, '');
      if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(body)) badH.push(f + ' 内联脚本');
      if (/\son[a-z]+\s*=/i.test(body)) badH.push(f + ' on*= 处理器');
      if (/\sstyle\s*=/i.test(body)) badH.push(f + ' style= 属性');
      if (/<link[^>]+href="https?:|<script[^>]+src="https?:|\/\/cdn|fonts\.googleapis/i.test(body)) badH.push(f + ' 外部资源');
      const m = /<meta charset="UTF-8">\s*<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i.exec(h);
      if (!m || m[1] !== FX.CSP_META) badH.push(f + ' CSP meta 不在 charset 之后第一个或与契约不一致');
    }
    T(htmls.length === 1 && !badH.length, 'P2 静态：admin/*.html 无内联脚本 / on*= / style= / 外部资源，CSP meta 紧跟 charset 且与契约逐字一致', J(badH));
    const badJ = [];
    for (const f of fs.readdirSync(ADMIN_DIR).filter(f => /\.js$/.test(f))) {
      const s = fs.readFileSync(path.join(ADMIN_DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');
      if (/\beval\s*\(/.test(s)) badJ.push(f + ' eval(');
      if (/new\s+Function\b|\bFunction\s*\(/.test(s)) badJ.push(f + ' Function 构造');
      if (/\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write/.test(s)) badJ.push(f + ' 拼 HTML');
      if (/setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`]/.test(s)) badJ.push(f + ' 字符串定时器');
      if (/['"`][^'"`\n]*\sstyle\s*=|['"`][^'"`\n]*\son[a-z]+\s*=/.test(s)) badJ.push(f + ' 字符串里拼 style= / on…=');
      if (/setAttribute\(\s*['"](style|on[a-z]+)['"]|\.style\.cssText|\.setAttribute\(\s*['"]srcdoc/.test(s)) badJ.push(f + ' 设内联样式 / 处理器属性');
      if (/\b(prompt|confirm|alert)\s*\(/.test(s.replace(/A\.confirm\s*\(|PYQA\.confirm\s*\(/g, ''))) badJ.push(f + ' 原生 prompt / confirm / alert');
      if (/https?:\/\/(?!www\.puyouquan\.com|puku\.puyouquan\.com|zhipu\.puyouquan\.com)[a-z]/i.test(s)) badJ.push(f + ' 外部地址');
    }
    T(!badJ.length, 'P3 静态：admin/*.js 不含 eval( / Function 构造 / innerHTML 等拼 HTML / 字符串定时器 / 拼进 HTML 的 style= 与 on…= / 原生弹窗 / 外部地址', J(badJ));
    const conf = fs.readFileSync(path.join(ROOT, 'deploy/pyq-api.conf'), 'utf8');
    const blk = /location \^~ \/admin\/ \{([\s\S]*?)\n\}/.exec(conf);
    const b2 = blk ? blk[1] : '';
    T(blk && b2.includes('add_header Content-Security-Policy "' + FX.CSP + '" always;') && /add_header Cache-Control "no-cache";/.test(b2) && /include snippets\/pyq-headers\.conf;/.test(b2)
      && /return 301 https:\/\/www\.puyouquan\.com\$request_uri/.test(b2) && b2.includes('add_header Cross-Origin-Opener-Policy "same-origin-allow-popups" always;')
      && !/Cross-Origin-Opener-Policy "same-origin"/.test(b2) && !/Report-Only/.test(b2),
      'P4 nginx：location ^~ /admin/ 下发强制 CSP（与页内 meta 同一策略 ＋ frame-ancestors）、no-cache、再引安全头 snippet；非 www 301；COOP 只用 same-origin-allow-popups（防外站反向标签劫持，预览窗口仍留 opener）', b2.slice(0, 600));
  }

  /* ---------------- L 旧页页头链接 ---------------- */
  if (seg('L')) {
    const h = fs.readFileSync(path.join(SITE, 'admin.html'), 'utf8');
    const hb = /<div class="me-hbtns">([\s\S]*?)<\/div>/.exec(h);
    const S = await ctxOf();
    const pg = await S.ctx.newPage(); await pg.goto('https://www.puyouquan.com/admin.html');
    await until(() => pg.evaluate(() => !document.getElementById('ad-body').hidden), 6000);
    const r = await pg.evaluate(() => { const a = [...document.querySelectorAll('.me-hbtns a')].find(x => /新后台（试用）/.test(x.textContent)); return a ? { href: a.getAttribute('href'), abs: a.href, target: a.getAttribute('target') } : null; });
    const AD = /var AD_ACT=\{[\s\S]*?\};/.exec(h);
    const need = { 'content:return': '退回修改', 'content:takedown': '平台下架', 'content:restore': '恢复', 'content:delete': '平台删除', 'content:purge': '到期清除', 'content:kind': '改谱种', 'view:score': '查看私有草稿', 'sys:setting': '改后台设置' };
    T(hb && r && r.href === 'admin/' && r.abs === 'https://www.puyouquan.com/admin/' && !r.target && AD && Object.keys(need).every(k => AD[0].includes("'" + k + "':'" + need[k] + "'")),
      'L1 旧页页头「新后台（试用）」href="admin/"（同标签页）；审计动作中文名只增 8 个新动作', J({ r, AD: !!AD }));
    await closeCtx(S);
  }

  /* ---------------- D 原生弹窗桩 ＋ P1 全程无 CSP 违规 ＋ 无页面错误 ---------------- */
  {
    const native = [], cspv = [];
    for (const S of ALL) {
      for (const pg of S.ctx.pages ? [] : []) void pg;   // 上下文多数已关：违规与错误在事件里已收集
      native.push(...S.dialogs);
      cspv.push(...S.csp);
    }
    const errs = [].concat(...ALL.map(S => S.errs));
    T(!native.length && !errs.some(e => /原生 (prompt|confirm|alert) 被调用/.test(e)), 'D1 prompt / confirm / alert 换成抛错的桩，全部流程照样走完：从没弹出原生对话框（V9）', J(native));
    T(!cspv.length, 'P1 全程无 CSP 违规（securitypolicyviolation / 控制台 CSP 报错）', J(cspv));
    T(!errs.length, 'E1 全程无页面脚本错误', errs.join(' | ').slice(0, 1500));
    T(!H.NAVMISS.length, 'N0 每次换路由（navTo / gotoHash）都等到了目标页，要等列表的也渲染完了（等不到不静默继续，复核 R2-NAVTO-RET）', J(H.NAVMISS));
  }

  await b.close();
  if (RS.srv) { RS.srv.kill(); try { fs.rmSync(RS.dir, { recursive: true, force: true }); } catch (_) { /* */ } }
  console.log(pass === total ? 'PASS ' + pass + '/' + total : 'FAIL ' + pass + '/' + total);
  if (pass !== total && REAL && process.env.ADMIN1A_LOG) console.log(RS.log.slice(-3000));
  process.exit(pass === total ? 0 : 1);
})().catch(e => { console.error(e); if (RS.srv) RS.srv.kill(); process.exit(1); });
