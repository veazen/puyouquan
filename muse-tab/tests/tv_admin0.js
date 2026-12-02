/* 平台方案期 0「止血与数据安全」浏览器端验收（docs/plan-2026-12-admin.md §7.1 / §8.1）：
   起一份真实 api/server.js（临时库、DEV_OTP），Playwright 把 https://www.puyouquan.com/* 与 https://zhipu.puyouquan.com/* 接到本地文件 + 真接口
   （/api/* 原样转发给本地服务，带上登录 cookie；服务端照常做 Host / Origin / Sec-Fetch-Site / Content-Type 校验）。
   W1  旧后台「已上架」：61 首新上架谱 + 种子谱，「加载更多」拿全、无重无漏
   W2  旧后台写请求过得了服务端 Content-Type 闸：发公告（POST）与撤回（DELETE，无请求体）都成功
   W3  角色下拉：管理员行整个锁住；其他人不能选「管理员」（选项仍是 user,creator,admin 三个）
   W4  统计卡新口径（*_v2）上卡、旧口径放悬停；北极星新旧并列；系统状态一行（异地未配置标红、版本取部署记录）；W4d 页头摘要同新口径（v70.7 审核修）
   W5  点「预览谱面」→ 后台先签发一次性令牌 → 新标签页 zhipu ?review=&rt= 打开谱面（观看页）
   W6  同一预览链接刷新到第 4 次 → 提示「预览链接已失效，请从后台重新打开预览」；不带令牌的旧链接 → 提示从后台重开、不进观看页
   W7  审计：签发预览、发公告、撤回都有 via=http 的审计行（带来源 ip）
   env：ADMIN0_ROOT＝另一份仓库根（对旧版本复跑：site / index.html / api 都取那里）· CHROMIUM_PATH */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { spawn, execFileSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(process.env.ADMIN0_ROOT || path.join(__dirname, '../..'));
const SITE = path.join(ROOT, 'muse-tab/site'), INDEX = path.join(ROOT, 'muse-tab/index.html'), API = path.join(ROOT, 'api');
const PORT = 5100 + Math.floor(Math.random() * 800);
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq-tvadmin0-'));
const DBP = path.join(DIR, 'srv.db');
let pass = 0, total = 0;
const T = (ok, name, d) => { total++; if (ok) pass++; console.log((ok ? '✅' : '❌') + ' ' + name + (d !== undefined && !ok ? ': ' + String(d).slice(0, 500) : '')); };
const J = o => JSON.stringify(o);
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.writeFileSync(path.join(DIR, 'deploy-info.json'), J({ deploys: [{ at: 1, kind: 'publish', rev: 'deadbeef', app: 'v70.7', note: '' }] }));
const srv = spawn(process.execPath, [path.join(API, 'server.js')], { cwd: API, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: String(PORT), DB_PATH: DBP, JWT_SECRET: 'tv-admin0', COOKIE_DOMAIN: '', DEV_OTP: '1', BACKUP_DIR: path.join(DIR, 'bk') } });
let srvLog = ''; srv.stdout.on('data', d => { srvLog += d; }); srv.stderr.on('data', d => { srvLog += d; });

function call(method, p, body, cookie) {
  return new Promise(res => {
    const data = body === undefined ? null : JSON.stringify(body);
    const h = { 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; if (data) h['Content-Length'] = Buffer.byteLength(data);
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: h }, rs => { let s = ''; rs.on('data', c => { s += c; }); rs.on('end', () => { let j = {}; try { j = JSON.parse(s); } catch { /* */ } res({ status: rs.statusCode, json: j, headers: rs.headers }); }); });
    r.on('error', () => res({ status: 0, json: {} })); if (data) r.write(data); r.end();
  });
}
async function login(phone) {
  const s = await call('POST', '/api/auth/sms/send', { phone });
  const v = await call('POST', '/api/auth/sms/verify', { phone, code: s.json.dev_code });
  const m = /pyq_token=([^;]+)/.exec([].concat(v.headers['set-cookie'] || []).join(';'));
  return { cookie: m ? 'pyq_token=' + m[1] : '', user: v.json.user || {} };
}

(async () => {
  for (let i = 0; i < 60; i++) { if ((await call('GET', '/api/health')).status === 200) break; await sleep(150); }
  const C = await login('13800001234'); await call('POST', '/api/me/creator', {}, C.cookie);
  await login('13900002345');
  execFileSync(process.execPath, [path.join(API, 'admin.js'), 'set-role', '13900002345', 'admin'], { env: { ...process.env, DB_PATH: DBP, USER: 'tv' }, cwd: API, stdio: 'ignore' });
  const A = await login('13900002345');
  /* 61 首新上架谱（同秒并列）+ 1 首待审谱（谱面取官方示例《小星星》的发布快照，观看页能正常渲染） */
  const d = new DatabaseSync(DBP, { timeout: 5000 });
  const star = d.prepare("SELECT pub_data FROM scores WHERE pub_title = '小星星' AND user_id = (SELECT id FROM users WHERE phone = '00000000000')").get();
  const ins = d.prepare(`INSERT INTO scores(id,user_id,title,singer,status,data,updated_at,created_at,pub_data,pub_title,pub_singer,pub_author,pub_at)
    VALUES(?,?,?,'', 'published', ?, ?, ?, ?, ?, '', '翻页', ?)`);
  const empty = J({ v: 3, measures: [] });
  for (let i = 0; i < 61; i++) { const t = 1700000000 + Math.floor(i / 3); ins.run('pg' + String(i).padStart(4, '0') + 'xxxx', C.user.id, '翻页' + i, empty, t, t, empty, '翻页' + i, t); }
  d.prepare("INSERT INTO scores(id,user_id,title,singer,status,data,updated_at,created_at) VALUES('song_rv000001',?,'待审预览谱','','pending',?,?,?)").run(C.user.id, star ? star.pub_data : empty, 1800000000, 1800000000);
  const wantPub = d.prepare("SELECT id FROM scores WHERE status = 'published'").all().map(r => r.id).sort();
  d.close();

  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  const fwd = async (route, req) => {
    const u = new URL(req.url());
    const hd = await req.allHeaders(); delete hd.cookie;
    const r = await route.fetch({ url: 'http://127.0.0.1:' + PORT + u.pathname + u.search, headers: { ...hd, cookie: A.cookie } });
    return route.fulfill({ response: r });
  };
  await ctx.route(/^https:\/\/(www|zhipu)\.puyouquan\.com\//, async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname;
    if (p.startsWith('/api/')) return fwd(route, req);
    if (u.hostname === 'zhipu.puyouquan.com') return p === '/' || p === '/index.html' ? route.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(INDEX, 'utf8') }) : route.fulfill({ status: 404, body: '' });
    const f = path.join(SITE, p === '/' ? 'index.html' : p.slice(1));
    if (!f.startsWith(SITE) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: /\.css$/.test(f) ? 'text/css' : /\.js$/.test(f) ? 'application/javascript' : 'text/html', body: fs.readFileSync(f) });
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('dialog', dl => dl.accept());
  await pg.goto('https://www.puyouquan.com/admin.html');
  const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { if (await f()) return true; await sleep(80); } return false; };
  await until(() => pg.evaluate(() => !document.getElementById('ad-body').hidden && !!document.querySelector('#ad-stats .ad-stat')));

  /* W4 概览：新口径卡片 + 北极星并列 + 系统状态一行 */
  await until(() => pg.evaluate(() => { const s = document.getElementById('ad-sys'); return s && !s.hidden; }), 4000);
  const ov = await pg.evaluate(() => ({
    tiles: [...document.querySelectorAll('#ad-stats .ad-stat')].map(x => [x.querySelector('span').textContent, x.getAttribute('title') || '']),
    funnel: document.getElementById('ad-funnel').textContent,
    sys: (document.getElementById('ad-sys') || {}).textContent || '', sysHidden: (document.getElementById('ad-sys') || { hidden: true }).hidden,
    red: document.querySelectorAll('#ad-sys .k-no').length,
    sum: (document.getElementById('ad-sum') || {}).textContent || '',
    vals: [...document.querySelectorAll('#ad-stats .ad-stat')].map(x => [x.querySelector('b').textContent, x.querySelector('i').textContent]) }));
  T(ov.tiles.length === 4 && ov.tiles[0][0] === '用户' && /旧口径/.test(ov.tiles[0][1]) && ov.tiles[1][0] === 'UGC 曲谱' && /旧口径/.test(ov.tiles[3][1]),
    'W4a 统计卡显示新口径（UGC 曲谱、实付订单），旧口径放悬停并列', J(ov.tiles));
  /* v70.7 审核修 W4d：页头摘要与统计卡同口径——用户数＝「用户」卡、UGC 已上架＝「UGC 曲谱」卡副行的已上架数 */
  { const m = /UGC 已上架 (\d+) · 用户 (\d+)/.exec(ov.sum), pub = /^(\d+) 已上架/.exec((ov.vals[1] || [])[1] || '');
    T(!!m && !!pub && m[2] === ov.vals[0][0] && m[1] === pub[1], 'W4d 页头摘要用新口径（与统计卡一致：用户 / UGC 已上架）', J({ sum: ov.sum, vals: ov.vals })); }
  T(/北极星（7 日做出成品谱）新口径 \d+ 人（编辑器内成品，其中只打印 \d+ 人）· 旧口径 \d+ 人/.test(ov.funnel) && /近 7 日事件（人数\/次数）：signup /.test(ov.funnel),
    'W4b 北极星新旧并列；近 7 日事件从注册起固定列出', ov.funnel.slice(0, 300));
  T(!ov.sysHidden && /备份：无记录/.test(ov.sys) && /异地：未配置/.test(ov.sys) && /版本：v70\.7/.test(ov.sys) && ov.red >= 2,
    'W4c 系统状态一行：备份 / 异地 / 版本 / 演练，未配置与无记录标红', J(ov));

  /* W1 已上架「加载更多」 */
  await pg.click('#ad-tabs [data-ad="done"]');
  await until(() => pg.evaluate(() => document.querySelectorAll('#ad-pane [data-pv]').length > 0));
  const first = await pg.evaluate(() => ({ n: document.querySelectorAll('#ad-pane [data-pv]').length, more: !!document.getElementById('ad-more') }));
  let rounds = 0;
  while (rounds < 5 && await pg.evaluate(() => !!document.getElementById('ad-more'))) {
    const before = await pg.evaluate(() => document.querySelectorAll('#ad-pane [data-pv]').length);
    await pg.click('#ad-more'); rounds++;
    await until(() => pg.evaluate(n => document.querySelectorAll('#ad-pane [data-pv]').length > n, before));
  }
  const ids = await pg.evaluate(() => [...document.querySelectorAll('#ad-pane [data-pv]')].map(a => a.getAttribute('data-pv')));
  T(first.n === 50 && first.more && ids.length === wantPub.length && new Set(ids).size === ids.length && J([...ids].sort()) === J(wantPub),
    'W1 旧后台「已上架」：首屏 50 首 +「加载更多」拿全 ' + wantPub.length + ' 首（含 61 首新上架），无重无漏', J({ first, got: ids.length, want: wantPub.length, rounds }));

  /* W2 写请求过 Content-Type 闸：发公告 + 撤回（DELETE 无请求体） */
  await pg.click('#ad-tabs [data-ad="bcast"]');
  await until(() => pg.evaluate(() => !!document.getElementById('bc-title')));
  await pg.fill('#bc-title', '期零测试公告');
  await pg.click('#bc-go');
  await until(() => pg.evaluate(() => /公告已发布/.test(document.getElementById('ad-msg').textContent) || /已发布公告[\s\S]*期零测试公告/.test(document.getElementById('ad-pane').textContent)));
  const m1 = await pg.evaluate(() => document.getElementById('ad-msg').textContent);
  await until(() => pg.evaluate(() => !!document.querySelector('#ad-pane [data-del]')));
  await pg.click('#ad-pane [data-del]');
  await until(() => pg.evaluate(() => /已撤回|撤回失败|请求格式/.test(document.getElementById('ad-msg').textContent)));
  const m2 = await pg.evaluate(() => document.getElementById('ad-msg').textContent);
  T(/公告已发布/.test(m1) && /已撤回/.test(m2), 'W2 旧后台发公告（POST）与撤回（DELETE 无请求体）都过得了服务端 Content-Type 闸', J([m1, m2]));

  /* W3 角色下拉 */
  await pg.click('#ad-tabs [data-ad="users"]');
  await until(() => pg.evaluate(() => document.querySelectorAll('#ad-pane [data-role]').length >= 2));
  const roles = await pg.evaluate(() => [...document.querySelectorAll('#ad-pane [data-role]')].map(s => ({ v: s.value, dis: s.disabled, opts: [...s.options].map(o => o.value + (o.disabled ? '!' : '')).join(',') })));
  const adm = roles.filter(r => r.v === 'admin'), oth = roles.filter(r => r.v !== 'admin');
  T(adm.length >= 1 && adm.every(r => r.dis) && oth.length >= 1 && oth.every(r => !r.dis && r.opts === 'user,creator,admin!'),
    'W3 角色下拉：管理员行锁住；其他人「管理员」选项不可选（三个选项仍在）', J(roles));

  /* W5 预览：签发令牌 → 新标签页 zhipu 观看页 */
  await pg.click('#ad-tabs [data-ad="review"]');
  await until(() => pg.evaluate(() => !!document.querySelector('#ad-pane [data-pv="song_rv000001"]')));
  /* 旧版后台没有 data-pv（复跑旧版本时这里直接判红，不让 click 卡 30 秒） */
  const href = await pg.evaluate(() => { const a = document.querySelector('#ad-pane [data-pv="song_rv000001"]'); return a ? a.getAttribute('href') : ''; });
  let pop = null;
  if (href) {
    const popP = ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
    await pg.click('#ad-pane [data-pv="song_rv000001"]');
    pop = await popP;
  }
  let pv = { url: '' };
  if (pop) {
    pop.on('pageerror', e => errs.push('POP:' + e.message));
    await until(async () => /rt=/.test(pop.url()), 6000);
    await until(() => pop.evaluate(() => document.body && document.body.classList.contains('viewer')).catch(() => false), 15000);
    pv = await pop.evaluate(() => ({ url: location.href, viewer: document.body.classList.contains('viewer'), title: document.title,
      pubId: (typeof viewerCtx !== 'undefined' && viewerCtx) ? viewerCtx.pubId : null })).catch(e => ({ err: e.message, url: pop.url() }));
  }
  T(/^\/\/zhipu\.puyouquan\.com\/\?review=song_rv000001$/.test(href) && pop && /^https:\/\/zhipu\.puyouquan\.com\/\?review=song_rv000001&rt=[A-Za-z0-9_-]{22}$/.test(pv.url) && pv.viewer && pv.pubId === 'song_rv000001',
    'W5 点「预览谱面」：先签发一次性令牌，新标签页 zhipu ?review=&rt= 打开待审谱（观看页）', J({ href, pv }));

  /* W6 刷新到第 4 次失效；不带令牌提示回后台 */
  let tx4 = '';
  if (pop) {
    for (let i = 0; i < 3; i++) { await pop.reload(); await sleep(400); }
    await until(() => pop.evaluate(() => /预览/.test((document.getElementById('toast') || {}).textContent || '')).catch(() => false), 10000);
    tx4 = await pop.evaluate(() => ({ t: (document.getElementById('toast') || {}).textContent || '', viewer: document.body.classList.contains('viewer') })).catch(e => ({ err: e.message }));
  }
  T(tx4 && /预览链接已失效，请从后台重新打开预览/.test(tx4.t) && !tx4.viewer, 'W6a 同一预览链接刷新到第 4 次 → 提示失效、不进观看页', J(tx4));
  const old = await ctx.newPage();
  await old.goto('https://zhipu.puyouquan.com/?review=song_rv000001');
  await until(() => old.evaluate(() => /预览/.test((document.getElementById('toast') || {}).textContent || '')).catch(() => false), 10000);
  const o6 = await old.evaluate(() => ({ t: (document.getElementById('toast') || {}).textContent || '', viewer: document.body.classList.contains('viewer') }));
  T(/从后台重新打开预览/.test(o6.t) && !o6.viewer, 'W6b 不带令牌的旧预览链接 → 提示从后台重开、不进观看页', J(o6));

  /* W7 审计 */
  const dd = new DatabaseSync(DBP, { timeout: 5000 });
  const lg = dd.prepare("SELECT action, via, ip, ok FROM admin_logs WHERE action IN ('review-ticket','broadcast','bcast-del') ORDER BY id").all();
  dd.close();
  T(['review-ticket', 'broadcast', 'bcast-del'].every(a => lg.some(x => x.action === a && x.via === 'http' && x.ip && x.ok === 1)), 'W7 签发预览 / 发公告 / 撤回都有 via=http 的审计（带来源 ip）', J(lg));
  T(errs.length === 0, 'W8 全程无页面脚本错误', errs.join(' | '));

  await b.close(); srv.kill();
  fs.rmSync(DIR, { recursive: true, force: true });
  console.log(pass === total ? 'PASS ' + pass + '/' + total : 'FAIL ' + pass + '/' + total);
  if (pass !== total && process.env.ADMIN0_LOG) console.log(srvLog.slice(-3000));
  process.exit(pass === total ? 0 : 1);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
