'use strict';
/* 平台方案期 0「止血与数据安全」验收（docs/plan-2026-12-admin.md §7.1 / §8.1）：起一份真实 server.js（DEV_OTP、临时库），逐条断言。
   A  Host / Origin / Sec-Fetch-Site / Content-Type 矩阵（/api/admin/* 只在 www；被拒记 ok=0 审计，v70.7 审核修：每人 60 秒最多 5 行、列表缺省不含 ok=0〔A8 / A9〕）
   B  网页不能任命或改动管理员、不能改系统账号 sys0000（v70.7 审核修 B5）；CLI set-role 照常
   C  公告链接校验（//evil.com/x、/\evil.com、puyouquan.com.evil.com 拒；站内放行）
   D  手机号整号精确搜（片段不命中）
   E  审核预览一次性令牌（5 分钟、3 次、绑谱与签发人、不带令牌拒；/api/review/ 在 zhipu 上可用）
   F  /api/admin/reviews cursor 翻页：61 首新上架谱 + 种子谱，无重无漏；不带参数行为不变；sort=pub_at
   G  可重入事务：嵌套 tx 里调 deleteScoreCascade / retractBroadcast 与审计同提交；审计写失败整体回滚；HTTP 层审计失败 → 500 且业务回滚
   H  CLI 全部写审计（grant / revoke / gen-codes / seed-fix --apply / scan-xss --quarantine / drill）：via=cli、admin_id=sys0000、actor 非空
   I  CLI 持写锁 2 秒期间 API 写请求等锁成功（不是 500）
   J  统计口径：print_dialog:viewer 不进 north7_v2；同一访客两次建吉他谱人数 = 1；注册 / 发布在 events7；*_v2 剔除系统 / 官方账号与 0 元单
   K  系统接口：/api/admin/sys/*（health / backups / deploys / drills），响应里没有任何密钥值；/api/health 带 db
   L  异地备份加密往返：上传对象不是 SQLite 明文；测试私钥解密后 integrity_check=ok；db-restore-s3 --key 能取回
   M  迁移幂等（新库连跑两次）；ip_quota 7 天前的行启动即清
   N  管理写接口每人每分钟限流
   O  期 1a 审核修第 2 轮：版权锁定申诉成立后 CLI unlock 解锁（带审计、必填原因；含作者删掉后以同一 id 重建的行）
   用法：node api/admin.test.js（ADMIN_TEST_API=<另一份 api 目录> 可对旧代码复跑——期 0 之前应大面积红） */
const http = require('node:http');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const API = path.resolve(process.env.ADMIN_TEST_API || __dirname);
const PORT = 4100 + Math.floor(Math.random() * 800);   /* 避开 test.sh 的 3199 与常用端口 */
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq-admin0-'));
const DBP = path.join(DIR, 'srv.db');
const SECRET_VALS = ['S3SECRET-' + crypto.randomBytes(6).toString('hex'), 'S3KEY-' + crypto.randomBytes(6).toString('hex'), 'JWT-' + crypto.randomBytes(8).toString('hex')];
let pass = 0, total = 0;
const T = (ok, name, d) => { total++; if (ok) pass++; console.log((ok ? '✅' : '❌') + ' ' + name + (d !== undefined && !ok ? ': ' + String(d).slice(0, 400) : '')); };
const J = o => JSON.stringify(o);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const runNode = (args, env) => new Promise(r => execFile(process.execPath, args, { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60000, cwd: API },
  (e, so, se) => r({ code: e ? e.code || 1 : 0, out: (so || '') + (se || '') })));
const cli = (...a) => runNode([path.join(API, 'admin.js'), ...a], { DB_PATH: DBP, USER: 'tester', SUDO_USER: '' });

/* 预置：老库里 7 天前的 ip_quota 行（启动即清）、部署记录与备份状态文件 */
{
  const pre = new DatabaseSync(DBP);
  pre.exec('CREATE TABLE IF NOT EXISTS ip_quota(ip TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(ip, day))');
  pre.prepare('INSERT INTO ip_quota VALUES(?,?,?)').run('9.9.9.9', '2000-01-01', 3);
  pre.prepare('INSERT INTO ip_quota VALUES(?,?,?)').run('8.8.8.8', new Date().toISOString().slice(0, 10), 1);
  pre.close();
  fs.writeFileSync(path.join(DIR, 'deploy-info.json'), J({ deploys: [{ at: 1, kind: 'publish', rev: 'abc12345', app: 'v70.7', note: '' }] }));
  fs.writeFileSync(path.join(DIR, 'backup-status.json'), J({ v: 1, at: Math.floor(Date.now() / 1000) - 3600, ok: true, size: 123, offsite: { configured: true, encrypted: false, ok: true } }));
}
const SRV_ENV = { PORT: String(PORT), DB_PATH: DBP, JWT_SECRET: SECRET_VALS[2], COOKIE_DOMAIN: '', DEV_OTP: '1',
  BACKUP_S3_ENDPOINT: 'cos.example.invalid', BACKUP_S3_BUCKET: 'bkt-1', BACKUP_S3_REGION: 'ap-x', BACKUP_S3_KEY: SECRET_VALS[1], BACKUP_S3_SECRET: SECRET_VALS[0],
  BACKUP_DIR: path.join(DIR, 'bk') };
const srv = spawn(process.execPath, [path.join(API, 'server.js')], { env: { ...process.env, ...SRV_ENV }, cwd: API, stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = ''; srv.stdout.on('data', d => { srvLog += d; }); srv.stderr.on('data', d => { srvLog += d; });

function req(method, p, o = {}) {
  return new Promise(res => {
    const data = o.body === undefined ? null : (typeof o.body === 'string' ? o.body : J(o.body));
    const h = { Host: o.host || ('127.0.0.1:' + PORT) };
    if (o.origin) h.Origin = o.origin;
    if (o.ct !== null && (data !== null || o.ct)) h['Content-Type'] = o.ct || 'application/json';
    if (o.cookie) h.Cookie = o.cookie;
    if (o.sfs) h['Sec-Fetch-Site'] = o.sfs;
    if (data !== null) h['Content-Length'] = Buffer.byteLength(data);
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: h }, rs => {
      let s = ''; rs.on('data', c => { s += c; });
      rs.on('end', () => { let j = null; try { j = JSON.parse(s); } catch { /* 非 JSON */ } res({ status: rs.statusCode, body: s, json: j || {}, headers: rs.headers }); });
    });
    r.on('error', e => res({ status: 0, body: String(e), json: {} }));
    if (data !== null) r.write(data);
    r.end();
  });
}
async function login(phone) {
  const s = await req('POST', '/api/auth/sms/send', { body: { phone } });
  const v = await req('POST', '/api/auth/sms/verify', { body: { phone, code: s.json.dev_code } });
  const m = /pyq_token=([^;]+)/.exec([].concat(v.headers['set-cookie'] || []).join(';'));
  return { cookie: m ? 'pyq_token=' + m[1] : '', user: v.json.user || {} };
}
const sdb = () => new DatabaseSync(DBP, { timeout: 5000 });
const logRows = (where, ...a) => { const d = sdb(); try { return d.prepare('SELECT * FROM admin_logs WHERE ' + where + ' ORDER BY id').all(...a); } catch (e) { return []; } finally { d.close(); } };
const safe = async (name, fn) => { try { await fn(); } catch (e) { T(false, name + '（用例异常）', e.stack || e.message); } };

(async () => {
  for (let i = 0; i < 60; i++) { const h = await req('GET', '/api/health'); if (h.status === 200) break; await sleep(150); }

  /* ---- 账号：管理员 A、管理员 B（另一位）、创作者 C ---- */
  const C = await login('13800001234');
  await req('POST', '/api/me/creator', { cookie: C.cookie, body: {} });
  const A0 = await login('13900002345');
  const B0 = await login('13700003456');
  const sr = await cli('set-role', '13900002345', 'admin');
  await cli('set-role', '13700003456', 'admin');
  const A = await login('13900002345');   /* 角色变了重新登录拿新 cookie（tok_ver 不变，旧 cookie 也行；这里求稳） */
  const ADM = { cookie: A.cookie, host: 'www.puyouquan.com', origin: 'https://www.puyouquan.com', sfs: 'same-origin' };
  T(A.user.role === 'admin' && /改为 admin/.test(sr.out), '准备：CLI 任命两位管理员', J([A.user.role, sr.out]));

  await safe('M', async () => {
    const d = sdb();
    const q1 = d.prepare("SELECT COUNT(*) AS n FROM ip_quota WHERE day = '2000-01-01'").get().n, q2 = d.prepare('SELECT COUNT(*) AS n FROM ip_quota').get().n;
    const cols = d.prepare('PRAGMA table_info(admin_logs)').all().map(c => c.name);
    const tabs = d.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name);
    const sys = d.prepare("SELECT id, phone, role FROM users WHERE id = 'sys0000'").get();
    d.close();
    T(q1 === 0 && q2 >= 1, 'M1 ip_quota：7 天前的行启动即清，当天的保留', J({ q1, q2 }));
    T(['via', 'actor', 'ok', 'ip', 'ua'].every(c => cols.includes(c)) && ['review_tickets', 'ops_drills'].every(t => tabs.includes(t)) && sys && sys.phone === 'sys:cli' && sys.role === 'user',
      'M2 admin_logs 只增 via/actor/ok/ip/ua；新表 review_tickets / ops_drills；系统账号 sys0000（phone=sys:cli，不能登录）', J({ cols, sys }));
    /* 迁移幂等：新库连跑两次 db.js（子进程），第二次不报错、列不重复 */
    const fresh = path.join(DIR, 'mig.db');
    const r1 = await runNode(['-e', "require('./db')"], { DB_PATH: fresh }), r2 = await runNode(['-e', "require('./db'); const {db}=require('./db'); console.log('COLS', db.prepare('PRAGMA table_info(admin_logs)').all().length, db.prepare(\"SELECT COUNT(*) n FROM users WHERE id='sys0000'\").get().n)"], { DB_PATH: fresh });
    T(r1.code === 0 && r2.code === 0 && /COLS 13 1/.test(r2.out), 'M3 迁移幂等：新库连跑两次，admin_logs 13 列（期 1a 只增 perm / req_id）、系统账号 1 个', r1.out + r2.out);
  });

  /* ---- A Host / Origin / Content-Type 矩阵 ---- */
  await safe('A', async () => {
    const hostCodes = {};
    for (const h of ['zhipu.puyouquan.com', 'puku.puyouquan.com', 'puyouquan.com', 'evil.example']) hostCodes[h] = (await req('GET', '/api/admin/overview', { cookie: A.cookie, host: h })).status;
    const www = (await req('GET', '/api/admin/overview', { cookie: A.cookie, host: 'www.puyouquan.com' })).status;
    const loc = (await req('GET', '/api/admin/overview', { cookie: A.cookie })).status;
    T(Object.values(hostCodes).every(c => c === 403) && www === 200 && loc === 200, 'A1 /api/admin/overview：Host 为 zhipu / puku / apex / 外域 → 403；www 与本地开发 → 200', J({ hostCodes, www, loc }));
    const before = logRows("ok = 0 AND action = 'deny'").length;
    const bc = n => ({ title: '矩阵公告' + n, body: '', link: '' });
    const r = {};
    r.textPlain = (await req('POST', '/api/admin/broadcast', { ...ADM, ct: 'text/plain', body: J(bc(1)) })).status;
    r.noCt = (await req('POST', '/api/admin/broadcast', { ...ADM, ct: null, body: J(bc(2)) })).status;
    r.form = (await req('POST', '/api/admin/broadcast', { ...ADM, ct: 'application/x-www-form-urlencoded', body: 'title=x' })).status;
    r.evilOrigin = (await req('POST', '/api/admin/broadcast', { ...ADM, origin: 'https://evil.example', body: bc(3) })).status;
    r.zhipuOrigin = (await req('POST', '/api/admin/broadcast', { ...ADM, origin: 'https://zhipu.puyouquan.com', body: bc(4) })).status;
    r.nullOrigin = (await req('POST', '/api/admin/broadcast', { ...ADM, origin: 'null', body: bc(5) })).status;
    r.sameSite = (await req('POST', '/api/admin/broadcast', { ...ADM, sfs: 'same-site', body: bc(6) })).status;
    r.crossSite = (await req('POST', '/api/admin/broadcast', { ...ADM, sfs: 'cross-site', body: bc(7) })).status;
    r.zhipuHost = (await req('POST', '/api/admin/broadcast', { ...ADM, host: 'zhipu.puyouquan.com', origin: 'https://zhipu.puyouquan.com', body: bc(8) })).status;
    r.deleteNoCt = (await req('DELETE', '/api/admin/broadcasts/999999', { ...ADM, ct: null })).status;
    r.okWww = (await req('POST', '/api/admin/broadcast', { ...ADM, body: bc(9) })).status;
    const deny = logRows("ok = 0 AND action = 'deny'").slice(before);
    const d = sdb(); const made = d.prepare("SELECT title FROM messages WHERE title LIKE '矩阵公告%'").all().map(x => x.title); d.close();
    T(r.textPlain === 415 && r.noCt === 415 && r.form === 415 && r.deleteNoCt === 415, 'A2 管理写接口 text/plain、表单、缺 Content-Type（含 DELETE）→ 415', J(r));
    T(r.evilOrigin === 403 && r.zhipuOrigin === 403 && r.nullOrigin === 403 && r.sameSite === 403 && r.crossSite === 403 && r.zhipuHost === 403 && r.okWww === 200,
      'A3 外域 / 子域 Origin、Sec-Fetch-Site 非 same-origin、子域 Host → 403；www 同源 JSON → 200', J(r));
    T(made.length === 1 && made[0] === '矩阵公告9', 'A4 被拒的请求一条公告也没发出去（只有放行的那条）', J(made));
    /* v70.7 审核修：被拒审计每人 60 秒内最多 5 行——这里 10 个被拒请求只落前 5 行 */
    const allA = logRows("ok = 0 AND admin_id = ?", A.user.id);   /* A1 的 4 个错 Host 请求也是 A 的被拒请求 */
    T(deny.length >= 1 && allA.length === 5 && deny.every(x => x.admin_id === A.user.id && x.via === 'http' && x.ok === 0 && x.ip && /^(403|415) /.test(x.detail)),
      'A5 被拒请求记审计 ok=0（操作人、ip、原因）；同一人 1 分钟内 14 个只记前 5 行', J({ n: allA.length, rows: deny.map(x => [x.action, x.target, x.detail, x.ok]) }));
    const anon = (await req('POST', '/api/admin/broadcast', { host: 'www.puyouquan.com', ct: 'text/plain', body: 'x' })).status;
    T(anon === 415 && logRows("ok = 0 AND action = 'deny'").length === before + deny.length, 'A6 未登录的被拒请求不落审计（防刷表）', anon);
    /* v70.7 审核修 A8 / A9：普通创作者 1 分钟内 100 次被拒（含 GET）→ 至多 5 行；后台审计列表缺省不含 ok=0，?deny=1 才含 */
    const c0 = logRows("ok = 0 AND admin_id = ?", C.user.id).length;
    const cs = []; for (let i = 0; i < 100; i++) cs.push((await req('GET', '/api/admin/overview', { cookie: C.cookie })).status);
    const c1 = logRows("ok = 0 AND admin_id = ?", C.user.id).length - c0;
    T(cs.every(c => c === 403) && c1 >= 1 && c1 <= 5, 'A8 同一普通用户 1 分钟内 100 次被拒（GET）→ 审计至多 5 行（防刷表）', J({ rows: c1, codes: [...new Set(cs)] }));
    const l0 = (await req('GET', '/api/admin/logs', ADM)).json.logs || [], l1 = (await req('GET', '/api/admin/logs?deny=1', ADM)).json.logs || [];
    T(l0.length > 0 && l0.every(x => x.ok !== 0) && l1.some(x => x.ok === 0 && x.action === 'deny'), 'A9 后台审计日志列表缺省不含被拒（ok=0），?deny=1 才含', J({ dflt: l0.filter(x => x.ok === 0).length, n0: l0.length, deny1: l1.filter(x => x.ok === 0).length }));
    const pay = (await req('POST', '/api/pay/notify', { host: 'zhipu.puyouquan.com', ct: 'text/plain', body: 'x' })).status;
    T(pay !== 415 && pay !== 403, 'A7 全站其他接口（支付回调）不受后台防护影响', pay);
  });

  /* ---- B 角色任免 ---- */
  await safe('B', async () => {
    /* v70.7 审核修：A 段已把管理员 A 的被拒审计限额（60 秒 5 行）用完，本段由新任命的第三位管理员 D 操作（B 的写限流计数留给 N 段）、降级对象换成 A */
    await login('13600004567'); await cli('set-role', '13600004567', 'admin');
    const Bm = await login('13600004567');
    const ADB = { ...ADM, cookie: Bm.cookie };
    const users = (await req('GET', '/api/admin/users', ADB)).json.users || [];
    const uC = users.find(x => x.nickname && x.id === C.user.id) || { id: C.user.id };
    const uB = (await req('GET', '/api/admin/users?q=13900002345', ADB)).json.users[0];
    const r = {
      setAdmin: (await req('POST', '/api/admin/users/' + uC.id + '/role', { ...ADB, body: { role: 'admin' } })).status,
      demoteOther: (await req('POST', '/api/admin/users/' + uB.id + '/role', { ...ADB, body: { role: 'user' } })).status,
      otherToCreator: (await req('POST', '/api/admin/users/' + uB.id + '/role', { ...ADB, body: { role: 'creator' } })).status,
      toUser: (await req('POST', '/api/admin/users/' + uC.id + '/role', { ...ADB, body: { role: 'user' } })).status,
      back: (await req('POST', '/api/admin/users/' + uC.id + '/role', { ...ADB, body: { role: 'creator' } })).status,
      sysCreator: (await req('POST', '/api/admin/users/sys0000/role', { ...ADB, body: { role: 'creator' } })).status,
    };
    const d = sdb(); const roles = { C: d.prepare('SELECT role FROM users WHERE id = ?').get(uC.id).role, B: d.prepare('SELECT role FROM users WHERE id = ?').get(uB.id).role, sys: d.prepare("SELECT role FROM users WHERE id = 'sys0000'").get().role }; d.close();
    T(Bm.user.role === 'admin' && r.setAdmin === 403 && r.demoteOther === 403 && r.otherToCreator === 403 && roles.B === 'admin', 'B1 网页把人设成管理员、降级其他管理员 → 403（库里不变）', J({ r, roles }));
    T(r.toUser === 200 && r.back === 200 && roles.C === 'creator', 'B2 网页在普通用户 / 创作者之间照常改', J(r));
    const deny = logRows("ok = 0 AND action = 'deny' AND target LIKE '%/role'");
    T(deny.length >= 3, 'B3 越权改角色记 ok=0 审计', deny.length);
    T(r.sysCreator === 403 && roles.sys === 'user', 'B5 网页角色接口不能改系统账号 sys0000（403，库里仍是 user）', J({ s: r.sysCreator, role: roles.sys }));
    const c2 = await cli('set-role', '13700003456', 'creator'), c3 = await cli('set-role', '13700003456', 'admin');
    T(/改为 creator/.test(c2.out) && /改为 admin/.test(c3.out), 'B4 CLI set-role 照常任免', c2.out + c3.out);
  });

  /* ---- C 公告链接校验 ---- */
  await safe('C', async () => {
    const bad = ['//evil.com/x', '/\\evil.com', 'https://puyouquan.com.evil.com/', 'javascript:alert(1)', 'https://www.puyouquan.com@evil.com/', 'http://www.puyouquan.com/x', '/ x', 'https://evil.com/?u=https://www.puyouquan.com/'];
    const good = ['/pub/x', 'https://www.puyouquan.com/x', 'https://puyouquan.com/kecheng.html', 'https://puku.puyouquan.com/kanpu.html?pub=a'];
    const rb = [], rg = [];
    for (const l of bad) rb.push((await req('POST', '/api/admin/broadcast', { ...ADM, body: { title: '链接测', link: l } })).status);
    for (const l of good) rg.push((await req('POST', '/api/admin/broadcast', { ...ADM, body: { title: '链接测', link: l } })).status);
    T(rb.every(c => c === 400), 'C1 公告链接 //evil.com/x、/\\evil.com、puyouquan.com.evil.com、javascript:、@ 主机、http、空白 → 400', J(rb));
    T(rg.every(c => c === 200), 'C2 站内相对路径与 *.puyouquan.com 的 https 地址放行', J(rg));
  });

  /* ---- D 手机号搜索 ---- */
  await safe('D', async () => {
    const frag = (await req('GET', '/api/admin/users?q=1380000', ADM)).json.users || [];
    const full = (await req('GET', '/api/admin/users?q=13800001234', ADM)).json.users || [];
    const frag2 = (await req('GET', '/api/admin/users?q=0001234', ADM)).json.users || [];
    T(frag.length === 0 && frag2.length === 0, 'D1 手机号片段（前 7 位 / 后 7 位）不命中', J([frag.length, frag2.length]));
    T(full.length === 1 && full[0].id === C.user.id && /^138\*\*\*\*1234$/.test(full[0].phone), 'D2 完整 11 位精确命中（仍打码）', J(full));
    const all = (await req('GET', '/api/admin/users', ADM)).json.users || [];
    T(!all.some(x => x.id === 'sys0000'), 'D3 用户列表里没有系统账号', all.length);
  });

  /* ---- E 审核预览令牌 ---- */
  let pendId = 'song_pend0001';
  await safe('E', async () => {
    const song = { v: 3, title: '待审预览', key: 'C', beats: 4, unit: 4, tabVoices: [], voxVoices: ['主旋律'], measures: [{ tabs: [], voxes: [[{ dur: 4, deg: 1, oct: 0, acc: '', lyrics: [] }]] }] };
    await req('PUT', '/api/scores/' + pendId, { cookie: C.cookie, body: { title: '待审预览', singer: '', updated_at: 1000, data: song } });
    const pb = await req('POST', '/api/scores/' + pendId + '/publish', { cookie: C.cookie, body: {} });
    const tk = await req('POST', '/api/admin/review-ticket', { ...ADM, body: { id: pendId } });
    const rt = tk.json.rt || '';
    T(pb.json.status === 'pending' && tk.status === 200 && /^[A-Za-z0-9_-]{22}$/.test(rt) && tk.json.url === 'https://zhipu.puyouquan.com/?review=' + pendId + '&rt=' + rt,
      'E1 后台签发预览令牌（128 位随机，返回 zhipu 预览地址）', J({ pb: pb.json, tk: tk.json }));
    const d = sdb(); const row = d.prepare('SELECT * FROM review_tickets').all(); d.close();
    T(row.length === 1 && row[0].h === crypto.createHash('sha256').update(rt).digest('hex') && !J(row).includes(rt) && row[0].exp - row[0].created_at === 300,
      'E2 库里只存令牌哈希；5 分钟有效', J(row));
    const zp = { cookie: A.cookie, host: 'zhipu.puyouquan.com', origin: 'https://zhipu.puyouquan.com', sfs: 'same-site' };
    const reads = [];
    for (let i = 0; i < 4; i++) { const g = await req('GET', '/api/review/scores/' + pendId + '?rt=' + rt, zp); reads.push(g.status); if (i === 0) T(g.json.score && g.json.score.data && g.json.score.data.title === '待审预览' && g.json.score.status === 'pending', 'E3 zhipu 上凭令牌读到待审谱（与 /api/admin/scores/:id 同形）', g.body.slice(0, 200)); }
    T(J(reads) === J([200, 200, 200, 403]), 'E4 同一令牌最多读 3 次，第 4 次 403', J(reads));
    const t2 = (await req('POST', '/api/admin/review-ticket', { ...ADM, body: { id: pendId } })).json.rt;
    const other = { ...zp, cookie: (await login('13700003456')).cookie };
    const r = {
      otherAdmin: (await req('GET', '/api/review/scores/' + pendId + '?rt=' + t2, other)).status,
      creator: (await req('GET', '/api/review/scores/' + pendId + '?rt=' + t2, { ...zp, cookie: C.cookie })).status,
      wrongId: (await req('GET', '/api/review/scores/song_abc12345?rt=' + t2, zp)).status,
      noRt: (await req('GET', '/api/review/scores/' + pendId, zp)).status,
      junkRt: (await req('GET', '/api/review/scores/' + pendId + '?rt=AAAAAAAAAAAAAAAAAAAAAA', zp)).status,
      anon: (await req('GET', '/api/review/scores/' + pendId + '?rt=' + t2, { host: 'zhipu.puyouquan.com' })).status,
    };
    const d2 = sdb(); d2.prepare('UPDATE review_tickets SET exp = ? WHERE h = ?').run(Math.floor(Date.now() / 1000) - 1, crypto.createHash('sha256').update(t2).digest('hex')); d2.close();
    r.expired = (await req('GET', '/api/review/scores/' + pendId + '?rt=' + t2, zp)).status;
    T(r.otherAdmin === 403 && r.creator === 403 && r.wrongId === 403 && r.noRt === 403 && r.junkRt === 403 && r.anon === 401 && r.expired === 403,
      'E5 换人（另一位管理员 / 作者）、换谱 id、不带令牌、乱码令牌、过期 → 403；未登录 401', J(r));
    const fromZhipu = (await req('POST', '/api/admin/review-ticket', { ...zp, body: { id: pendId } })).status;
    const oldPath = (await req('GET', '/api/admin/scores/' + pendId, zp)).status;
    T(fromZhipu === 403 && oldPath === 403, 'E6 在 zhipu 上签不了令牌、也读不了旧的 /api/admin/scores/:id（只认 www）', J([fromZhipu, oldPath]));
  });

  /* ---- F reviews 翻页 ---- */
  await safe('F', async () => {
    const d = sdb();
    const ins = d.prepare(`INSERT INTO scores(id,user_id,title,singer,status,data,updated_at,created_at,pub_data,pub_title,pub_singer,pub_author,pub_at)
      VALUES(?,?,?,?, 'published', ?, ?, ?, ?, ?, '', '翻页', ?)`);
    const data = J({ v: 3, measures: [] });
    for (let i = 0; i < 61; i++) { const id = 'pg' + String(i).padStart(4, '0') + 'xxxx', t = 1700000000 + Math.floor(i / 4); ins.run(id, C.user.id, '翻页' + i, '', data, t, t, data, '翻页' + i, 1690000000 + Math.floor(i / 5)); }
    const want = d.prepare("SELECT id FROM scores WHERE status = 'published'").all().map(r => r.id).sort();
    d.close();
    const walk = async extra => {
      const got = []; let cur = '', pages = 0, firstLen = 0;
      do {
        const r = await req('GET', '/api/admin/reviews?status=published' + extra + (cur ? '&cursor=' + encodeURIComponent(cur) : ''), ADM);
        const ids = (r.json.scores || []).map(x => x.id); if (!pages) firstLen = ids.length;
        got.push(...ids); cur = r.json.next; pages++;
      } while (cur && pages < 20);
      return { got, pages, firstLen };
    };
    const a = await walk(''), b = await walk('&sort=pub_at'), c = await walk('&limit=7');
    const ok = w => w.got.length === want.length && new Set(w.got).size === w.got.length && J([...w.got].sort()) === J(want);
    T(want.length >= 61 && ok(a) && a.firstLen === 50 && a.pages === Math.ceil(want.length / 50), 'F1 61 首新上架谱（含同秒并列）+ 种子谱：默认每页 50、cursor 翻页拿全、无重无漏', J({ want: want.length, got: a.got.length, pages: a.pages }));
    T(ok(b) && ok(c) && c.firstLen === 7, 'F2 sort=pub_at 与 limit=7 翻页同样无重无漏', J({ b: b.got.length, c: c.got.length, cp: c.pages }));
    const plain = await req('GET', '/api/admin/reviews?status=published', ADM);
    const plainIds = (plain.json.scores || []).map(x => x.id);
    T(plain.json.status === 'published' && plainIds.length === 50 && J(plainIds) === J(a.got.slice(0, 50)) && !('rid' in (plain.json.scores[0] || {})) && typeof plain.json.next === 'string',
      'F3 不带新参数：仍是 50 条、同序、字段不变（只多一个 next）', J({ n: plainIds.length, next: plain.json.next }));
    const bad = (await req('GET', '/api/admin/reviews?status=published&cursor=abc', ADM)).status;
    T(bad === 400, 'F4 cursor 格式不对 → 400', bad);
  });

  /* ---- G 可重入事务 ---- */
  await safe('G', async () => {
    /* 进程内：另起一个库直接驱动 db.js 的 tx / deleteScoreCascade / retractBroadcast / audit */
    const gdb = path.join(DIR, 'tx.db');
    const code = `
      const m=require('./db'); const {db,q,tx,audit,deleteScoreCascade,retractBroadcast,now}=m; const out={};
      const uid='u-tx-1'; q.userCreate.run(uid,'13600000001','tx',now());
      q.scoreUpsert.run('song_tx000001',uid,'t','',JSON.stringify({v:3}),1,1); q.scoreUpsert.run('song_tx000002',uid,'t','',JSON.stringify({v:3}),1,1);
      q.msgAdd.run(null,'announce','广播1','','',now()); const mid=db.prepare('SELECT max(id) AS i FROM messages').get().i;
      const nLog=()=>db.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n, l0=nLog();
      tx(()=>{ deleteScoreCascade('song_tx000001',uid); retractBroadcast(mid); audit({action:'tx-ok',target:'x'}); });
      out.nested={ gone:!db.prepare("SELECT 1 FROM scores WHERE id='song_tx000001'").get(), msgGone:!db.prepare('SELECT 1 FROM messages WHERE id=?').get(mid), logs:nLog()-l0, inTx:db.isTransaction };
      q.msgAdd.run(null,'announce','广播2','','',now()); const mid2=db.prepare('SELECT max(id) AS i FROM messages').get().i;
      let err=''; try{ tx(()=>{ deleteScoreCascade('song_tx000002',uid); retractBroadcast(mid2); audit({admin_id:'no-such-user',action:'tx-bad'}); }); }catch(e){ err=e.message; }
      out.rollback={ err, kept:!!db.prepare("SELECT 1 FROM scores WHERE id='song_tx000002'").get(), msgKept:!!db.prepare('SELECT 1 FROM messages WHERE id=?').get(mid2), inTx:db.isTransaction };
      /* 内层失败被外层接住：只回滚内层，外层照常提交 */
      tx(()=>{ audit({action:'outer-1'}); try{ tx(()=>{ audit({action:'inner'}); throw new Error('boom'); }); }catch(_){} audit({action:'outer-2'}); });
      out.savepoint=db.prepare("SELECT action FROM admin_logs WHERE action IN ('outer-1','inner','outer-2') ORDER BY id").all().map(r=>r.action);
      let ae=''; try{ tx(async()=>{ audit({action:'async'}); }); }catch(e){ ae=e.message; }
      out.async={ ae, none:!db.prepare("SELECT 1 FROM admin_logs WHERE action='async'").get() };
      /* 兑换（原自开事务）放进外层 tx 也不再报「cannot start a transaction within a transaction」 */
      q.redeemAdd.run('PYQ-TXTX-TXTX-TXTX','vip',30,now()); let re=null, rerr='';
      try{ re=tx(()=>{ const r=m.redeemApply('PYQ-TXTX-TXTX-TXTX',uid); audit({action:'redeem-audit',target:uid}); return r; }); }catch(e){ rerr=e.message; }
      out.redeem={ kind:re&&re.kind, rerr };
      console.log('OUT'+JSON.stringify(out));`;
    const r = await runNode(['-e', code], { DB_PATH: gdb });
    const o = (() => { try { return JSON.parse(/OUT(\{.*\})/.exec(r.out)[1]); } catch { return null; } })();
    T(o && o.nested.gone && o.nested.msgGone && o.nested.logs === 1 && o.nested.inTx === false, 'G1 tx 里调 deleteScoreCascade + retractBroadcast + 审计：同一次提交', r.out.slice(-600));
    T(o && /FOREIGN KEY/.test(o.rollback.err) && o.rollback.kept && o.rollback.msgKept && o.rollback.inTx === false, 'G2 审计写失败 → 删谱与撤公告整体回滚', o && J(o.rollback));
    T(o && J(o.savepoint) === J(['outer-1', 'outer-2']), 'G3 嵌套：内层失败只回滚到 SAVEPOINT，外层照常提交', o && J(o.savepoint));
    T(o && /同步/.test(o.async.ae) && o.async.none, 'G4 tx 拒收异步函数并回滚', o && J(o.async));
    T(o && o.redeem.kind === 'vip' && !o.redeem.rerr, 'G5 兑换（原自开事务）嵌进外层 tx 正常', o && J(o.redeem));
    /* HTTP：审计写失败 → 接口 500、业务回滚 */
    await req('POST', '/api/admin/broadcast', { ...ADM, body: { title: '要撤回的公告' } });
    const d = sdb(); const mid = d.prepare("SELECT id FROM messages WHERE title = '要撤回的公告'").get().id;
    d.exec("CREATE TRIGGER trg_audit_fail BEFORE INSERT ON admin_logs WHEN NEW.action = 'bcast-del' BEGIN SELECT RAISE(ABORT, 'audit-fail'); END;"); d.close();
    const del = await req('DELETE', '/api/admin/broadcasts/' + mid, { ...ADM, ct: 'application/json' });
    const d2 = sdb(); const still = !!d2.prepare('SELECT 1 FROM messages WHERE id = ?').get(mid); d2.exec('DROP TRIGGER trg_audit_fail'); d2.close();
    const del2 = await req('DELETE', '/api/admin/broadcasts/' + mid, { ...ADM, ct: 'application/json' });
    const d3 = sdb(); const gone = !d3.prepare('SELECT 1 FROM messages WHERE id = ?').get(mid); const lg = d3.prepare("SELECT via, ip, ua FROM admin_logs WHERE action = 'bcast-del' AND target = ?").get(String(mid)); d3.close();
    T(del.status === 500 && still, 'G6 HTTP：审计写失败 → 500，公告没被撤（业务回滚）', J([del.status, still]));
    T(del2.status === 200 && gone && lg && lg.via === 'http' && lg.ip, 'G7 审计恢复后同一请求成功，审计带 via=http 与来源 ip', J([del2.status, gone, lg]));
  });

  /* ---- H CLI 审计 ---- */
  await safe('H', async () => {
    const d = sdb(); const max0 = d.prepare('SELECT COALESCE(MAX(id),0) AS m FROM admin_logs').get().m; d.close();
    const outs = {};
    outs.grant = await cli('grant', '13800001234', 'vip', '30');
    outs.revoke = await cli('revoke', '13800001234', 'vip');
    outs.codes = await cli('gen-codes', '2', 'vip', '7');
    outs.seed = await cli('seed-fix', '--apply');
    outs.scan = await cli('scan-xss', '--quarantine');
    outs.drill = await cli('drill', 'restore', 'ok', '900', '本机演练');
    const rows = logRows('id > ?', max0);
    const acts = ['cli:grant', 'cli:revoke', 'cli:gen-codes', 'cli:seed-fix', 'cli:scan-xss', 'cli:drill'];
    const per = acts.map(a => rows.filter(x => x.action === a).length);
    T(per.every(n => n >= 1), 'H1 CLI grant / revoke / gen-codes / seed-fix --apply / scan-xss --quarantine / drill 各至少一行审计', J({ per, outs: Object.fromEntries(Object.entries(outs).map(([k, v]) => [k, v.out.slice(-120)])) }));
    T(rows.length && rows.every(x => x.via === 'cli' && x.admin_id === 'sys0000' && x.actor === 'tester' && x.ok === 1), 'H2 CLI 审计一律 via=cli、admin_id=sys0000、actor=执行人', J(rows.map(x => [x.action, x.admin_id, x.via, x.actor])));
    T(rows.some(x => x.action === 'cli:grant' && x.target === C.user.id), 'H3 target 记目标用户', J(rows.filter(x => x.action === 'cli:grant')));
    const sr = logRows("action = 'cli:set-role'");
    T(sr.length >= 2 && sr.every(x => x.admin_id === 'sys0000' && x.via === 'cli'), 'H4 set-role 也改为系统账号 + 执行人', J(sr.map(x => [x.admin_id, x.target, x.actor])));
    const lg = await req('GET', '/api/admin/logs', ADM);
    T((lg.json.logs || []).some(l => l.action === 'cli:grant' && l.via === 'cli' && l.actor === 'tester' && l.admin_name === '系统'), 'H5 后台审计日志接口带 via / actor（操作人显示「系统」）', lg.body.slice(0, 300));
  });

  /* ---- I 锁等待 ---- */
  await safe('I', async () => {
    const ch = spawn(process.execPath, ['-e', "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1],{timeout:5000});d.exec('BEGIN IMMEDIATE');d.exec(\"INSERT INTO sys_probe(k,at) VALUES('cli-lock',1) ON CONFLICT(k) DO UPDATE SET at=at+1\");console.log('locked');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,2000);d.exec('COMMIT');console.log('released')", DBP]);
    const exited = new Promise(r => ch.on('exit', r));
    await new Promise(r => { ch.stdout.on('data', s => { if (/locked/.test(String(s))) r(); }); setTimeout(r, 5000); });
    const t0 = Date.now();
    const w = await req('POST', '/api/admin/broadcast', { ...ADM, body: { title: '等锁公告' } });
    const dt = Date.now() - t0;
    await exited;
    T(w.status === 200 && dt >= 1200, 'I1 另一进程持写锁 2 秒：API 写请求等锁后成功（不是 500 database is locked）', J({ status: w.status, ms: dt, body: w.body.slice(0, 120) }));
  });

  /* ---- J 统计口径 ---- */
  await safe('J', async () => {
    const d = sdb(), t = Math.floor(Date.now() / 1000) - 60;
    const ev = d.prepare('INSERT INTO events(user_id,name,meta,created_at,anon_id,src,landing) VALUES(?,?,?,?,?,?,?)');
    ev.run(null, 'print_dialog', 'viewer', t, 'anonViewer0001', '', '');        // 看谱页打印别人的谱：新口径不算
    ev.run(null, 'print_dialog', 'editor', t, 'anonPrintOnly01', '', '');       // 编辑器里只打印：算，另列「只打印」
    ev.run(null, 'export_mxl', '', t, 'anonExport00001', '', '');               // 导出 MusicXML：新口径算
    ev.run(null, 'arrange_done', '', t, 'anonArrange0001', '', '');             // 配伴奏：旧口径算、新口径不算
    ev.run(null, 'create_stack', 'gtr:JT:panel:gtr:1', t, 'anonStack000001', '', '');
    ev.run(null, 'create_stack', 'gtr:JT:menu:gtr:0', t, 'anonStack000001', '', '');   // 同一访客第二次建吉他谱（入口不同 → meta 不同）
    ev.run(null, 'create_stack', 'gtr:JT:panel:gtr:1', t, 'anonStack000002', '', '');
    ev.run(C.user.id, 'publish', '', t, null, '', '');
    d.close();
    const ov = (await req('GET', '/api/admin/overview', ADM)).json;
    const gtr = ov.createStack && ov.createStack.scene && ov.createStack.scene.gtr;
    T(ov.north7_v2 === 3 && ov.print_only7 === 1 && ov.metrics && ov.metrics.north7 === 4, 'J1 北极星新口径：看谱页打印不算、配伴奏不算；编辑器里打印 / 导出 / 发布算（3 人，其中只打印 1 人）；旧口径 4 人并列', J({ v2: ov.north7_v2, po: ov.print_only7, old: ov.metrics && ov.metrics.north7 }));
    T(gtr && gtr.u === 2 && gtr.n === 3, 'J2 建谱人数按段值去重：同一访客两次建吉他谱记 1 人（共 2 人 3 次）', J(gtr));
    const names = (ov.events7 || []).map(e => e.name);
    T(['signup', 'login', 'create_song', 'import_done', 'publish', 'open_pub', 'fav'].every(n => names.includes(n)) && (ov.events7.find(e => e.name === 'publish') || {}).n >= 1,
      'J3 近 7 日事件：注册 / 登录 / 建谱 / 导入 / 导出 / 发布 / 看谱 / 收藏固定列出（没有也列 0）', J(ov.events7));
    const dd = sdb();
    const rawUsers = dd.prepare('SELECT COUNT(*) AS n FROM users').get().n;
    const realUsers = dd.prepare("SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL AND phone NOT IN ('00000000000','sys:cli')").get().n;
    const free = dd.prepare("SELECT COUNT(*) AS n FROM orders WHERE status='paid' AND amount_fen = 0").get().n;
    dd.close();
    T(ov.users === rawUsers - 1 && ov.users_v2 === realUsers && ov.users_v2 < ov.users, 'J4 用户：旧口径数值不变（不含新建的系统账号），新口径剔除官方 / 系统 / 注销', J({ users: ov.users, v2: ov.users_v2, rawUsers, realUsers }));
    T(ov.orders && ov.orders.paid === free && ov.orders_v2 && ov.orders_v2.paid === 0 && ov.orders_v2.free === free && free >= 1, 'J5 已支付订单：新口径只算实付，CLI 赠送 / 兑换的 0 元单另计', J({ o: ov.orders, v2: ov.orders_v2 }));
    T(ov.lib_v2 >= 1 && ov.scores_v2 < ov.scores && ov.published_v2 >= 61, 'J6 UGC 曲谱新口径剔除官方公版谱（lib-*）与官方账号', J({ s: ov.scores, v2: ov.scores_v2, lib: ov.lib_v2, pub: ov.published_v2 }));
  });

  /* ---- K 系统接口 ---- */
  await safe('K', async () => {
    const h = await req('GET', '/api/admin/sys/health', ADM);
    const bk = await req('GET', '/api/admin/sys/backups', ADM);
    const dp = await req('GET', '/api/admin/sys/deploys', ADM);
    const dr = await req('POST', '/api/admin/sys/drills', { ...ADM, body: { kind: 'decrypt', result: 'ok', rto_sec: 600, note: '解密演练' } });
    const dl = await req('GET', '/api/admin/sys/drills', ADM);
    const pub = await req('GET', '/api/health');
    const hj = h.json;
    T(h.status === 200 && hj.db && hj.db.read && hj.db.write && hj.backup && hj.backup.age >= 3500 && hj.offsite.configured === true && hj.offsite.encrypt === false
      && hj.alerts.some(a => a.k === 'offsite' && /未加密/.test(a.msg)) && hj.deploy && hj.deploy.app === 'v70.7' && typeof hj.uptime === 'number' && hj.node,
      'K1 /api/admin/sys/health：库读写探测、备份距今、异地已配置未加密 → 告警标红、版本取部署记录', h.body.slice(0, 500));
    T(bk.status === 200 && bk.json.status && bk.json.offsite && dp.status === 200 && dp.json.deploys[0].rev === 'abc12345', 'K2 /sys/backups、/sys/deploys 读状态文件', J([bk.status, dp.json]));
    T(dr.status === 200 && (dl.json.drills || []).some(x => x.kind === 'decrypt' && x.rto_sec === 600) && logRows("action = 'sys:drill'").length === 1, 'K3 登记演练（POST /sys/drills）落表并审计', J([dr.json, dl.json]));
    const all = h.body + bk.body + dp.body + dl.body + pub.body;
    T(SECRET_VALS.every(s => !all.includes(s)) && !/BACKUP_S3_SECRET|JWT_SECRET/.test(all), 'K4 系统接口响应体里没有任何密钥值', SECRET_VALS.filter(s => all.includes(s)).join(','));
    T(pub.json.db === 'ok', 'K5 公开 /api/health 只加 db: ok', pub.body);
    const nonAdmin = (await req('GET', '/api/admin/sys/health', { ...ADM, cookie: C.cookie })).status;
    T(nonAdmin === 403, 'K6 非管理员读系统接口 403', nonAdmin);
  });

  /* ---- L 备份加密往返 ---- */
  await safe('L', async () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pubF = path.join(DIR, 'pub.pem'), privF = path.join(DIR, 'priv.pem');
    fs.writeFileSync(pubF, publicKey.export({ type: 'spki', format: 'pem' }));
    fs.writeFileSync(privF, privateKey.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: 'pw-test' }));
    const store = new Map();
    const s3 = http.createServer((rq, rs) => {
      const ch = []; rq.on('data', c => ch.push(c)); rq.on('end', () => {
        const u = new URL(rq.url, 'http://x'), key = u.pathname.split('/').slice(2).map(decodeURIComponent).join('/');
        if (rq.method === 'PUT') { store.set(key, Buffer.concat(ch)); return rs.end(''); }
        if (rq.method === 'DELETE') { store.delete(key); rs.statusCode = 204; return rs.end(''); }
        if (rq.method === 'GET' && !key) { const ks = [...store.keys()].filter(k => k.startsWith(u.searchParams.get('prefix') || '')).sort(); return rs.end('<ListBucketResult><IsTruncated>false</IsTruncated>' + ks.map(k => '<Contents><Key>' + k + '</Key></Contents>').join('') + '</ListBucketResult>'); }
        if (rq.method === 'GET') { if (!store.has(key)) { rs.statusCode = 404; return rs.end(''); } return rs.end(store.get(key)); }
        rs.statusCode = 400; rs.end('');
      });
    });
    await new Promise(r => s3.listen(0, '127.0.0.1', r));
    const today = new Date().toISOString().slice(0, 10);
    store.set('pyq-db/pyq-' + today + '.db', Buffer.from('SQLite format 3\0 old plaintext'));   /* 同日的明文旧对象：换成加密后应被删 */
    const env = { DB_PATH: DBP, BACKUP_DIR: path.join(DIR, 'bkL'), BACKUP_STATUS_PATH: path.join(DIR, 'bsL.json'), BACKUP_S3_ENDPOINT: '127.0.0.1:' + s3.address().port, BACKUP_S3_BUCKET: 'b',
      BACKUP_S3_REGION: 'r', BACKUP_S3_KEY: SECRET_VALS[1], BACKUP_S3_SECRET: SECRET_VALS[0], BACKUP_S3_SCHEME: 'http', BACKUP_S3_PATHSTYLE: '1', BACKUP_PUBKEY_FILE: pubF };
    const o = await runNode([path.join(API, 'db-backup.js')], env);
    const k = 'pyq-db/pyq-' + today + '.db.enc', blob = store.get(k);
    T(o.code === 0 && blob && blob.subarray(0, 15).toString('latin1') !== 'SQLite format 3' && blob.subarray(0, 8).toString() === 'PYQBAK01' && !store.has('pyq-db/pyq-' + today + '.db'),
      'L1 配了公钥：异地对象是 .db.enc、文件头不是 SQLite 明文；同日明文旧对象已删', J({ out: o.out.slice(-300), keys: [...store.keys()] }));
    const BC = require(path.join(API, 'backup-crypt.js'));
    const plain = BC.decrypt(blob, fs.readFileSync(privF, 'utf8'), 'pw-test');
    const dec = path.join(DIR, 'dec.db'); fs.writeFileSync(dec, plain);
    const dd = new DatabaseSync(dec, { readOnly: true }); const ic = dd.prepare('PRAGMA integrity_check').get(); const ns = dd.prepare('SELECT COUNT(*) AS n FROM scores').get().n; dd.close();
    T(Object.values(ic)[0] === 'ok' && ns >= 61, 'L2 用测试私钥解密后 PRAGMA integrity_check = ok、行数对得上', J({ ic, ns }));
    const tampered = Buffer.from(blob); tampered[tampered.length - 5] ^= 0xff;
    let terr = ''; try { BC.decrypt(tampered, fs.readFileSync(privF, 'utf8'), 'pw-test'); } catch (e) { terr = e.message; }
    T(!!terr, 'L3 密文被改一个字节 → 解密失败（GCM 标签校验）', terr);
    const st = JSON.parse(fs.readFileSync(path.join(DIR, 'bsL.json'), 'utf8')), stRaw = fs.readFileSync(path.join(DIR, 'bsL.json'), 'utf8');
    T(st.ok && st.offsite.ok && st.offsite.encrypted && /^[0-9a-f]{16}$/.test(st.offsite.keyfp) && st.offsite.key === 'pyq-' + today + '.db.enc' && SECRET_VALS.every(s => !stRaw.includes(s)) && !stRaw.includes('BEGIN'),
      'L4 backup-status.json：本地 / 异地成功、已加密、公钥指纹；不含任何密钥', stRaw.slice(0, 300));
    const lmode = fs.statSync(path.join(DIR, 'bkL', 'pyq-' + today + '.db')).mode & 0o777;
    T(lmode === 0o600, 'L5 本地快照权限 600', lmode.toString(8));
    const rs = await runNode([path.join(API, 'db-restore-s3.js'), '--out', path.join(DIR, 'drill.db'), '--key', privF], { ...env, PYQ_BACKUP_KEY_PASS: 'pw-test' });
    const rs2 = await runNode([path.join(API, 'db-restore-s3.js'), '--out', path.join(DIR, 'drill2.db')], env);
    T(rs.code === 0 && /已用私钥解密/.test(rs.out) && /完整性：ok/.test(rs.out) && rs2.code === 4 && /--key/.test(rs2.out), 'L6 db-restore-s3：加密副本带 --key 取回并校验；不带私钥明确报错', rs.out + ' | ' + rs2.out);
    const fp = await runNode([path.join(API, 'backup-crypt.js'), 'fingerprint', pubF], {});
    T(fp.out.trim() === st.offsite.keyfp, 'L7 backup-crypt.js fingerprint 与状态文件里的指纹一致（核对服务器上配的是哪一把）', fp.out + ' vs ' + st.offsite.keyfp);
    /* 没配公钥：保持现状（明文上传），状态记 encrypted=false */
    const o2 = await runNode([path.join(API, 'db-backup.js')], { ...env, BACKUP_PUBKEY_FILE: '', BACKUP_STATUS_PATH: path.join(DIR, 'bsL2.json') });
    const st2 = JSON.parse(fs.readFileSync(path.join(DIR, 'bsL2.json'), 'utf8'));
    T(o2.code === 0 && store.get('pyq-db/pyq-' + today + '.db') && !store.has(k) && st2.offsite.encrypted === false && st2.offsite.ok, 'L8 未配公钥：保持现状（明文上传，状态 encrypted=false，后台标红）', J({ keys: [...store.keys()], st2: st2.offsite }));
    s3.close();
  });

  /* ---- O 期 1a 审核修第 2 轮（R1-LOCK-STUCK）：版权锁定申诉成立后的解锁走 CLI unlock（带审计、必填原因）——
     含作者删掉云端行再以同一 id 重建的行（锁定只按审计史推出，后台「重新上架」对它 409）。另任命一位管理员来写（A、B 的每分钟写额度留给前后几段） ---- */
  await safe('O', async () => {
    await login('13500002468'); await cli('set-role', '13500002468', 'admin');
    const AB = { ...ADM, cookie: (await login('13500002468')).cookie };
    const id = 'song_unlk0001', mk = () => req('PUT', '/api/scores/' + id, { cookie: C.cookie, body: { title: '锁定后申诉', singer: '', updated_at: Math.floor(Date.now() / 1000), data: { v: 3, title: '锁定后申诉', measures: [] } } });
    const pub = () => req('POST', '/api/scores/' + id + '/publish', { cookie: C.cookie, body: {} });
    await mk(); await pub();
    const td = await req('POST', '/api/admin/scores/' + id + '/takedown', { ...AB, body: { note: '版权投诉成立', lock: true } });
    const p0 = await pub(), dl = await req('DELETE', '/api/scores/' + id, { cookie: C.cookie }), u0 = await mk(), p1 = await pub();
    const rs = await req('POST', '/api/admin/scores/' + id + '/restore', { ...AB, body: {} });
    T(td.status === 200 && p0.json.code === 'locked' && dl.status === 200 && u0.json.saved && p1.status === 403 && p1.json.code === 'locked' && rs.status === 409,
      'O1 锁定的谱作者删掉再以同一 id 重建：发布仍 403 locked，后台「重新上架」409（行上没有下架记录）——没有网页解锁途径', J([td.status, p0.json.code, p1.json.code, rs.status]));
    const d0 = sdb(), max0 = d0.prepare('SELECT COALESCE(MAX(id),0) AS m FROM admin_logs').get().m; d0.close();
    const c0 = await cli('unlock', id), c1 = await cli('unlock', id, '申诉成立：已取得授权'), c2 = await cli('unlock', id, '再解一次');
    const rows = logRows('id > ?', max0), p2 = await pub();
    T(c0.code !== 0 && c1.code === 0 && /已解除锁定/.test(c1.out) && c2.code !== 0 && rows.length === 1 && rows[0].action === 'cli:unlock' && rows[0].target === id && rows[0].via === 'cli'
      && rows[0].admin_id === 'sys0000' && rows[0].actor === 'tester' && / · 申诉成立：已取得授权$/.test(rows[0].detail) && p2.status === 200 && p2.json.status === 'pending',
      'O2 CLI unlock <曲谱id> <原因>：不给原因 / 已不再锁定 → 拒绝、不写审计；解锁写一行 cli:unlock（via=cli、系统账号、执行人、原因）→ 作者重新发布进待审', J({ c: [c0.code, c1.code, c2.code, c1.out.slice(-120)], rows, p2: p2.body }));
    /* 行一直在的锁定谱（takedown_lock=1）：清行上的锁，平台下架记录保留 → 作者重新发布照常进待审 */
    const id2 = 'song_unlk0002';
    await req('PUT', '/api/scores/' + id2, { cookie: C.cookie, body: { title: '行上锁定', singer: '', updated_at: Math.floor(Date.now() / 1000), data: { v: 3, title: '行上锁定', measures: [] } } });
    await req('POST', '/api/scores/' + id2 + '/publish', { cookie: C.cookie, body: {} });
    await req('POST', '/api/admin/scores/' + id2 + '/takedown', { ...AB, body: { note: '版权投诉成立二', lock: true } });
    const c3 = await cli('unlock', id2, '申诉成立二');
    const d = sdb(), r2 = d.prepare('SELECT status, takedown_by, takedown_note, takedown_lock FROM scores WHERE id = ?').get(id2); d.close();
    const p3 = await req('POST', '/api/scores/' + id2 + '/publish', { cookie: C.cookie, body: {} });
    T(c3.code === 0 && r2.takedown_lock === 0 && r2.takedown_by === 'platform' && r2.takedown_note === '版权投诉成立二' && p3.status === 200 && p3.json.status === 'pending',
      'O3 行上锁定（没删过）的谱：CLI 解锁只清锁、保留平台下架记录（原因仍给审核员看）→ 作者重新发布进待审', J([c3.code, r2, p3.body]));
  });

  /* ---- N 管理写接口单独限流（§5.6：每人每分钟 60 次写）：用另一位管理员的新计数连打 125 次（跨分钟最多吃掉 120 次），必有 429 ---- */
  await safe('N', async () => {
    const Bk = (await login('13700003456')).cookie, codes = [];
    for (let i = 0; i < 125; i++) codes.push((await req('POST', '/api/admin/reports/song_none0001/close', { ...ADM, cookie: Bk, body: {} })).status);
    const ok = codes.filter(c => c === 200).length, lim = codes.filter(c => c === 429).length;
    const other = (await req('GET', '/api/admin/overview', { ...ADM, cookie: Bk })).status;
    T(ok >= 60 && lim >= 5 && ok + lim === 125 && other === 200, 'N1 管理写接口每人每分钟 60 次，超出 429（读接口不受影响）', J({ ok, lim, other }));
  });

  srv.kill();
  fs.rmSync(DIR, { recursive: true, force: true });
  console.log(pass === total ? 'PASS ' + pass + '/' + total : 'FAIL ' + pass + '/' + total);
  if (pass !== total && process.env.ADMIN_TEST_LOG) console.log(srvLog.slice(-3000));
  process.exit(pass === total ? 0 : 1);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
