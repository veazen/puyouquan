/* 平台方案期 1a 新后台测试的共用夹具（tv_admin.js / tv_admin_xss.js）：上下文（静态文件 ＋ /admin/ 强制 CSP 响应头、接口桩 / 真服务端转发、请求记录）、
   真服务端模式（ADMIN1A_REAL=1：起 api/server.js、按 stub.js 的夹具写库）与页面操作小工具。断言不在这里。 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { spawn, execFileSync } = require('child_process');
const FX = require('./stub.js');
const ROOT = path.resolve(__dirname, '../../../..');
/* ADMIN1A_API＝另一份 api 目录（集成前拿服务端组的分支复跑真服务端模式：git archive <分支> api 解到临时目录再指过去）；缺省本仓库 api/ */
const SITE = path.join(ROOT, 'muse-tab/site'), INDEX = path.join(ROOT, 'muse-tab/index.html'), API = path.resolve(process.env.ADMIN1A_API || path.join(ROOT, 'api'));
const REAL = process.env.ADMIN1A_REAL === '1';
const SLOW_HASH = Math.max(0, +process.env.ADMIN1A_SLOW_HASH || 0);
const J = o => JSON.stringify(o);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { try { if (await f()) return true; } catch (_) { /* 页面在导航 */ } await sleep(60); } return false; };
const ADM = 'https://www.puyouquan.com/admin/';

/* ================= 真服务端模式：起服务、按夹具写库 ================= */
const RS = { port: 0, dir: '', dbp: '', srv: null, log: '', cookies: {}, ids: {} };
function call(method, p, body, cookie) {
  return new Promise(res => {
    const data = body === undefined ? null : JSON.stringify(body);
    const h = { 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; if (data) h['Content-Length'] = Buffer.byteLength(data);
    const r = http.request({ host: '127.0.0.1', port: RS.port, method, path: p, headers: h }, rs => { let s = ''; rs.on('data', c => { s += c; }); rs.on('end', () => { let j = {}; try { j = JSON.parse(s); } catch { /* */ } res({ status: rs.statusCode, json: j, headers: rs.headers }); }); });
    r.on('error', () => res({ status: 0, json: {} })); if (data) r.write(data); r.end();
  });
}
async function realStart() {
  RS.port = 5900 + Math.floor(Math.random() * 600);
  RS.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq-tvadmin1a-'));
  RS.dbp = path.join(RS.dir, 'srv.db');
  RS.srv = spawn(process.execPath, [path.join(API, 'server.js')], { cwd: API, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(RS.port), DB_PATH: RS.dbp, JWT_SECRET: 'tv-admin1a', COOKIE_DOMAIN: '', DEV_OTP: '1', BACKUP_DIR: path.join(RS.dir, 'bk'),
      KIND_BACKFILL_DELAY_MS: '600000', ADMIN_WRITE_RPM: '600' } });
  RS.srv.stdout.on('data', d => { RS.log += d; }); RS.srv.stderr.on('data', d => { RS.log += d; });
  for (let i = 0; i < 80; i++) { if ((await call('GET', '/api/health')).status === 200) break; await sleep(150); }
  const login = async phone => {
    const s = await call('POST', '/api/auth/sms/send', { phone });
    const v = await call('POST', '/api/auth/sms/verify', { phone, code: s.json.dev_code });
    const m = /pyq_token=([^;]+)/.exec([].concat(v.headers['set-cookie'] || []).join(';'));
    return { cookie: m ? 'pyq_token=' + m[1] : '', id: (v.json.user || {}).id };
  };
  const F = FX.fixtures({ now: Math.floor(Date.now() / 1000) });
  for (const u of F.users) {
    if (u.id === 'official0000') { RS.ids[u.id] = 'official0000'; continue; }
    const r = await login(u.phone); RS.ids[u.id] = r.id; RS.cookies[u.id] = r.cookie;
  }
  execFileSync(process.execPath, [path.join(API, 'admin.js'), 'set-role', F.users[0].phone, 'admin'], { env: { ...process.env, DB_PATH: RS.dbp, USER: 'tv' }, cwd: API, stdio: 'ignore' });
  RS.cookies.adm00001 = (await login(F.users[0].phone)).cookie;   /* 改角色后 tok 不变也重登一次，拿最新 cookie */
}
/* 每段开头把库恢复成夹具（不重启服务）：清掉种子谱与上一段的改动，按夹具写入；需要期 1a 的新列（S 组迁移） */
function realReset(o) {
  const { DatabaseSync } = require('node:sqlite');
  const F = FX.fixtures(Object.assign({ now: Math.floor(Date.now() / 1000) }, o || {}));
  const d = new DatabaseSync(RS.dbp, { timeout: 5000 });
  const id = k => RS.ids[k] || k;
  d.exec('BEGIN IMMEDIATE');
  try {
    for (const t of ['favorites', 'likes', 'shelf', 'reports', 'msg_reads']) d.exec('DELETE FROM ' + t);
    d.exec("DELETE FROM collection_items"); d.exec('DELETE FROM scores'); d.exec('DELETE FROM redeem_codes'); d.exec('DELETE FROM messages WHERE user_id IS NULL');
    d.exec("DELETE FROM admin_logs WHERE action <> 'cli:set-role'");
    try { d.exec("DELETE FROM admin_settings WHERE k IN ('reject_tpl','return_tpl')"); } catch (_) { /* 无表＝没有期 1a 服务端 */ }
    if (o && o.xss) {   /* XSS 夹具：模板也带载荷（服务端只在 PUT 时校验，读 meta 原样给出） */
      const at = Math.floor(Date.now() / 1000);
      d.prepare('INSERT INTO admin_settings(k,v,by,at) VALUES(?,?,?,?)').run('reject_tpl', JSON.stringify(F.tpl.reject), id('adm00001'), at);
      d.prepare('INSERT INTO admin_settings(k,v,by,at) VALUES(?,?,?,?)').run('return_tpl', JSON.stringify(F.tpl.return), id('adm00001'), at);
    }
    for (const u of F.users) d.prepare('UPDATE users SET nickname = ? WHERE id = ?').run(u.nick, id(u.id));
    const png = FX.PNG;
    const ins = d.prepare(`INSERT INTO scores(id,user_id,title,singer,status,data,updated_at,created_at,review_note,rev_status,rev_note,views,
      pub_data,pub_title,pub_singer,pub_author,pub_at,thumb,thumb_mime,thumb_at,pub_thumb,pub_thumb_mime,pub_thumb_at,
      takedown_by,takedown_note,takedown_at,takedown_lock,purge_at,kind_pz,kind_sub,src_kind,sub_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?, ?,?,?,?,?,?,?,?,?,?,?, ?,?,?,?,?,?,?,?,?)`);
    for (const s of F.scores) {
      /* 草稿带 song.src（导入来源，/diff 的来源软件读它）；更新审核的谱，上架快照比草稿少一个音（/diff 数量对比才有差） */
      const src = FX.SW[s.src] != null ? Object.assign({ via: s.src }, FX.SW[s.src] ? { sw: FX.SW[s.src] } : {}) : null;
      const data = JSON.stringify(FX.SONG(String(s.title).slice(0, 40), { src })), pub = s.pub_at || s.status === 'published';
      const pdata = s.rev_status === 'pending' ? JSON.stringify(FX.SONG(String(s.pub_title || s.title).slice(0, 40), { src, less: true })) : data;
      ins.run(s.id, id(s.user), s.title, s.singer || '', s.status, data, s.updated_at, s.updated_at - 10, s.review_note || '', s.rev_status || '', s.rev_note || '', s.views || 0,
        pub ? pdata : null, pub ? (s.pub_title || s.title) : null, pub ? (s.singer || '') : null, pub ? 'x' : null, s.pub_at || null,
        s.thumb_at ? png : null, s.thumb_at ? 'image/png' : null, s.thumb_at || null, s.pub_thumb_at ? png : null, s.pub_thumb_at ? 'image/png' : null, s.pub_thumb_at || null,
        s.takedown ? s.takedown[0] : '', s.takedown ? s.takedown[1] : '', s.takedown ? s.takedown[2] : null, s.takedown ? s.takedown[3] : 0, s.purge_at || null,
        s.kind ? s.kind[0] : null, s.kind ? s.kind[1] : null, s.src || null, s.sub_at || null);
      for (let k = 0; k < (s.favs || 0); k++) d.prepare('INSERT OR IGNORE INTO favorites(user_id,score_id,created_at) VALUES(?,?,?)').run(id(['adm00001', 'u_c00001', 'u_c00002'][k % 3]), s.id, s.updated_at);
    }
    for (const sid of Object.keys(F.reports)) F.reports[sid].forEach((r, k) => d.prepare('INSERT INTO reports(score_id,user_id,who,reason,note,status,created_at) VALUES(?,?,?,?,?,?,?)').run(sid, null, 'w' + k, r.reason, r.note, r.status, r.at));
    for (const sid of Object.keys(F.logs)) F.logs[sid].forEach(l => d.prepare('INSERT INTO admin_logs(admin_id,action,target,detail,created_at,via,ok) VALUES(?,?,?,?,?,?,1)').run(id('adm00001'), l.action, sid, l.detail, l.at, l.via));
    F.codes.forEach(c => d.prepare('INSERT INTO redeem_codes(code,kind,days,used_by,used_at,created_at) VALUES(?,?,?,?,?,?)').run(c.code, c.kind, c.days, c.used_by ? id(c.used_by) : null, c.used_at, c.created_at));
    F.bcasts.slice().reverse().forEach(x => {
      const mid = d.prepare("INSERT INTO messages(user_id,kind,title,body,link,created_at) VALUES(NULL,'announce',?,?,?,?)").run(x.title, x.body, x.link, x.created_at).lastInsertRowid;
      ['adm00001', 'u_c00001', 'u_c00002'].slice(0, Math.min(3, x.reads || 0)).forEach(u => d.prepare('INSERT INTO msg_reads(user_id,msg_id,read_at) VALUES(?,?,?)').run(id(u), mid, x.created_at + 60));
    });
    d.exec('COMMIT');
  } catch (e) { d.exec('ROLLBACK'); d.close(); throw new Error('真服务端模式写夹具失败（需要期 1a 服务端迁移）：' + e.message); }
  d.close();
}
function realQ(sql, ...a) { const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(RS.dbp, { timeout: 5000 }); try { return d.prepare(sql).all(...a); } finally { d.close(); } }

/* ================= 上下文：静态文件、接口桩 / 转发、记录 ================= */
function serveSite(route, u) {
  let p = decodeURIComponent(u.pathname);
  if (p === '/admin') return route.fulfill({ status: 301, headers: { location: '/admin/' }, body: '' });
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(SITE, p.slice(1));
  if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
  const type = /\.css$/.test(f) ? 'text/css; charset=utf-8' : /\.js$/.test(f) ? 'application/javascript; charset=utf-8' : /\.png$/.test(f) ? 'image/png' : 'text/html; charset=utf-8';
  const headers = { 'X-Content-Type-Options': 'nosniff' };
  /* 与 deploy/pyq-api.conf 的 location ^~ /admin/ 同口径：强制 CSP、no-cache、COOP same-origin-allow-popups（审核修 SEC-3） */
  if (/^\/admin\//.test(u.pathname)) Object.assign(headers, { 'Content-Security-Policy': FX.CSP, 'Cache-Control': 'no-cache', 'X-Frame-Options': 'SAMEORIGIN', 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' });
  return route.fulfill({ status: 200, contentType: type, headers, body: fs.readFileSync(f) });
}
async function mkCtx(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.vp || { width: 1280, height: 900 }, deviceScaleFactor: o.dsf || 1, bypassCSP: !!o.bypassCSP, acceptDownloads: true });
  const S = { ctx, who: o.who || 'admin', stub: REAL ? null : FX.mkStub(Object.assign({ who: o.who || 'admin' }, o.stubOpt || {})), reqs: [], errs: [], dialogs: [], csp: [] };
  await ctx.addInitScript(() => {
    if (location.hostname === 'www.puyouquan.com') {
      const boom = n => function () { (window.__native = window.__native || []).push(n); throw new Error('原生 ' + n + ' 被调用（新后台一律用 PYQA.dlg）'); };
      window.prompt = boom('prompt'); window.confirm = boom('confirm'); window.alert = boom('alert');
      try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__clip = String(t); return Promise.resolve(); } } }); } catch (_) { /* */ }
    }
    document.addEventListener('securitypolicyviolation', e => { (window.__cspv = window.__cspv || []).push(e.violatedDirective + ' ' + e.blockedURI); });
    window.addEventListener('message', e => { try { (window.__rvlog = window.__rvlog || []).push({ origin: e.origin, data: JSON.parse(JSON.stringify(e.data)) }); } catch (_) { /* */ } });
  });
  /* ADMIN1A_SLOW_HASH=<毫秒>：后台页的 hashchange 晚这么久才派发（模拟负载高时换路由慢半拍）——确定地复现「点导航后立刻取样读到旧页」的竞态（审核修第 2 轮 R1-N4-FLAKY） */
  if (SLOW_HASH > 0) await ctx.addInitScript(ms => {
    if (location.hostname !== 'www.puyouquan.com') return;
    const add = window.addEventListener;
    window.addEventListener = function (type, fn, opt) {
      if (type === 'hashchange' && typeof fn === 'function') { const f = fn; fn = function (e) { setTimeout(() => f.call(window, e), ms); }; }
      return add.call(this, type, fn, opt);
    };
  }, SLOW_HASH);
  ctx.on('page', pg => {
    pg.on('pageerror', e => S.errs.push(pg.url().slice(0, 70) + ' ' + e.message));
    pg.on('dialog', d => { S.dialogs.push(d.type() + ':' + d.message()); d.dismiss().catch(() => {}); });
    pg.on('console', m => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) S.csp.push(pg.url().slice(0, 60) + ' ' + m.text().slice(0, 200)); });
  });
  await ctx.route(/^https:\/\/(www|zhipu|puku)\.puyouquan\.com\//, async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname;
    if (p.startsWith('/api/')) {
      let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null; } catch (_) { body = req.postData(); }
      const hd = await req.allHeaders().catch(() => null);
      if (!hd) return;   /* 页面已关：同上，不留未处理的拒绝 */
      const rec ={ host: u.hostname, method: req.method(), path: p, query: Object.fromEntries(u.searchParams), body, ct: hd['content-type'] || '' };
      S.reqs.push(rec);
      if (REAL) {
        delete hd.cookie;
        const ck = S.who === 'anon' ? '' : RS.cookies[S.who === 'admin' ? 'adm00001' : 'u_c00002'] || '';
        /* 转发途中页面关掉 / 导航走（关上下文时还在飞的后台刷新、缩图请求）→ fetch 的响应被回收，fulfill 抛错；
           吞掉它（页面已不在了，没人等这个响应），免得未处理的 Promise 拒绝把整个测试进程打崩（集成复跑抓到） */
        try {
          const r = await route.fetch({ url: 'http://127.0.0.1:' + RS.port + p + u.search, headers: Object.assign({}, hd, ck ? { cookie: ck } : {}) });
          return await route.fulfill({ response: r });
        } catch (e) { await route.abort().catch(() => {}); return; }
      }
      const r = S.stub.handle(rec);
      return route.fulfill({ status: r.status, contentType: r.type, headers: r.headers || {}, body: r.body }).catch(() => {});
    }
    if (u.hostname === 'zhipu.puyouquan.com' || (u.hostname === 'puku.puyouquan.com' && p === '/kanpu.html')) {
      return p === '/' || p === '/index.html' || p === '/kanpu.html' ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(INDEX, 'utf8') }) : route.fulfill({ status: 404, body: '' });
    }
    if (u.hostname === 'puku.puyouquan.com') return route.fulfill({ status: 404, body: '' });
    return serveSite(route, u);
  });
  await ctx.route(/^https:\/\/evil\.example\//, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>evil</title><p>外站页面</p>' }));
  return S;
}
/* 关上下文前把页内记录（CSP 违规、原生弹窗桩被调用）收上来 */
async function closeCtx(S) {
  for (const pg of S.ctx.pages()) {
    const r = await pg.evaluate(() => ({ c: window.__cspv || [], n: window.__native || [] })).catch(() => ({ c: [], n: [] }));
    r.c.forEach(x => S.csp.push(pg.url().slice(0, 60) + ' ' + x)); r.n.forEach(x => S.dialogs.push('native:' + x));
  }
  await S.ctx.close();
}
const adminReady = pg => until(() => pg.evaluate(() => document.body.dataset.gate === 'ok' && !!document.querySelector('#adx-main > *')), 10000);
const listReady = pg => until(() => pg.evaluate(() => !!document.querySelector('#adx-main .adx-row, #adx-main .adx-empty') && !document.querySelector('#adx-main .adx-loading')), 10000);
/* 换路由后等新页（审核修第 2 轮 R1-N4-FLAKY）：hashchange 是异步派发的——点导航、后退 / 前进、同一页 goto 换 hash 之后，旧页的列表此刻还「就绪」，
   直接 listReady 会读到旧页。先给旧主区打记号再触发 go()，等 location.hash 是目标（字符串全等或正则）、h1 是目标页标题（给了才比）、
   且主区已重绘（dispatch 先清空主区，记号随旧节点消失），list 为真再等列表渲染完。返回是否等到（等不到记进 NAVMISS，套件收尾断言为空） */
const NAVMISS = [];
async function navTo(pg, go, hash, h1, list) {
  await pg.evaluate(() => { const m = document.querySelector('#adx-main > *'); if (m) m.setAttribute('data-stale', '1'); }).catch(() => {});
  await go();
  const w = hash instanceof RegExp ? { re: hash.source, fl: hash.flags } : { eq: hash };
  const ok = await until(() => pg.evaluate(([w, t]) => (w.re != null ? new RegExp(w.re, w.fl).test(location.hash) : location.hash === w.eq)
    && document.body.dataset.gate === 'ok' && !!document.querySelector('#adx-main > *') && !document.querySelector('#adx-main [data-stale]')
    && (!t || ((document.querySelector('#adx-main h1') || {}).textContent || '') === t), [w, h1 || '']), 10000);
  const lok = list ? await listReady(pg) : true;
  /* 复核 R2-NAVTO-RET：等不到不再静默继续——记进 NAVMISS 并当场打印，各套件收尾断言它为空（N0 / X0） */
  if (!ok || !lok) {
    const at = await pg.evaluate(() => location.hash + ' · ' + ((document.querySelector('#adx-main h1') || {}).textContent || '')).catch(() => '?');
    NAVMISS.push(String(hash) + (h1 ? '（' + h1 + '）' : '') + (ok ? ' 列表没渲染完' : ' 没到') + '：停在 ' + at);
    console.log('❌ 换路由没等到目标页：' + NAVMISS[NAVMISS.length - 1]);
  }
  return ok && lok;
}
/* 同一页 goto 换 hash（同文档导航，不重载；页面还没打开时就是普通打开）：同 navTo */
const gotoHash = (pg, h, h1, list) => navTo(pg, () => pg.goto(ADM + h), h, h1, list);
const ids = pg => pg.evaluate(() => [...document.querySelectorAll('#adx-main .adx-list > .adx-row')].map(r => r.dataset.id));
const writes = (S, re) => S.reqs.filter(r => r.method !== 'GET' && re.test(r.path));
async function openAdmin(S, hash) {
  const pg = await S.ctx.newPage();
  await pg.goto(ADM + (hash || ''));
  await adminReady(pg);
  if (hash === undefined || /content\/(queue|scores)|ops\/codes/.test(hash || '#/content/queue')) await listReady(pg);
  return pg;
}
async function dlgFill(pg, vals) {
  await until(() => pg.evaluate(() => !!document.querySelector('.adx-dlg')), 4000);
  for (const k of Object.keys(vals)) {
    const v = vals[k];
    const sel = '.adx-dlg [name="' + k + '"]';
    const tag = await pg.evaluate(s => { const n = document.querySelector(s); return n ? n.tagName + ':' + (n.type || '') : ''; }, sel);
    if (/checkbox/.test(tag)) { if (v) await pg.check(sel); else await pg.uncheck(sel); }
    else if (/^SELECT/.test(tag)) await pg.selectOption(sel, String(v));
    else await pg.fill(sel, String(v));
  }
}
/* 触发一次会重取列表的操作（改筛选、批量、处理后整页刷新）：等到新的列表请求发出、渲染完（真服务端比桩慢，只看「有没有行」会读到旧列表） */
async function afterList(pg, S, fn, re) {
  re = re || /^\/api\/admin\/(scores|codes)$/;
  const cnt = () => S.reqs.filter(x => x.method === 'GET' && re.test(x.path)).length;
  const n = cnt();
  await fn();
  await until(() => cnt() > n, 6000);
  await until(() => pg.evaluate(() => !document.querySelector('#adx-main .adx-loading') && !document.querySelector('.adx-more[disabled]')), 8000);
  await sleep(80);
}
const dlgOk = pg => pg.click('.adx-dlg [data-dlg="ok"]');
const dlgGone = pg => until(() => pg.evaluate(() => !document.querySelector('.adx-dlg')), 4000);
const toastText = pg => pg.evaluate(() => (document.getElementById('adx-toast') || {}).textContent || '');
async function rowAct(pg, id, act) {
  const sel = '#adx-main .adx-row[data-id="' + id + '"] [data-act="' + act + '"]';
  await pg.evaluate(s => { const b = document.querySelector(s); const d = b && b.closest('details'); if (d) d.open = true; }, sel);
  await pg.click(sel);
}
const stubRow = (S, id) => S.stub ? S.stub.st.rows.find(r => r.id === id) : (realQ('SELECT * FROM scores WHERE id = ?', id)[0] || null);
const rvState = pop => pop.evaluate(() => {
  const bar = document.getElementById('rv-bar');
  return bar ? { mode: bar.dataset.mode, btns: [...bar.querySelectorAll('[data-rv]')].map(b => b.dataset.rv + (b.disabled ? '!' : '')), back: !!bar.querySelector('a[data-rv-back]'),
    msg: (bar.querySelector('[data-rv-msg]') || {}).textContent || '', text: bar.textContent, href: (bar.querySelector('a[data-rv-back]') || {}).href || '' } : null;
});

module.exports = { FX, ROOT, SITE, INDEX, API, REAL, ADM, RS, J, sleep, until, call, realStart, realReset, realQ, serveSite, mkCtx, closeCtx,
  adminReady, listReady, navTo, gotoHash, NAVMISS, afterList, ids, writes, openAdmin, dlgFill, dlgOk, dlgGone, toastText, rowAct, stubRow, rvState };
