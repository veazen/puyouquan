'use strict';
/* 平台方案期 1a「新后台外壳＋内容」服务端验收（docs/spec-2026-12-admin-1a.md §6.2）：起一份真实 server.js（DEV_OTP、临时库），逐段断言；中途两次同库重启。
   M  迁移：新列 / 表 / 索引都在；期 0 形状的老库连起两次幂等；在审行 sub_at 补齐
   K  谱种缓存：PUT 写三列；已上架无未发布修改的谱 kind_pz/sub＝谱库卡片 pz/sub；450 首置 NULL → 回填跑完全非 NULL、每批 ≤200、回填期间 /api/health 最大 <100ms；
      改 kind_ver 后全表重算；seed-fix --apply 置 NULL 后补算；坏谱兜底
   L  列表：8 种 status 的条件与排序（cursor 走全）；kind / src / official / owner / q；61 首同秒 keyset 无重无漏；limit 缺省 50 / 上限 200；坏 cursor 400；无大字段；thumb / view / acts / mine
   Q  队列：三种 type；最老在前；wait；重提带原下架原因；清除后重新上传 purged=1
   T  状态机 T1–T10（站内信、审计行）；后台操作后 updated_at / data / title / singer 与全部 pub_* 不变（通过只刷 pub_*）
   B  批量：50 首一个事务、51 首 400、第 37 首状态不对 → 409 且全部不变、审计共享 req_id、写额度按条数扣（429 什么都不写）
   V  私有草稿查看：无原因 400 need_reason；有原因 200 ＋ view:score；review-ticket 同（两行同事务）；/thumb 私有 404
   S  自操作：本人的谱 × 6 类写接口 → 403 self_op ＋ ok=0 审计
   D  /diff 计数与 changed；/history 不含举报人身份
   C  兑换码：state / kind 筛选、cursor、不带参数＝期 0 的 100 条（只多 next / used_nick）；CLI 与接口同一函数
   G  meta 字段；PUT settings 校验与审计；缺省模板＝旧页 REJECTS 原文
   U  公开端谱种覆盖：卡片 pz/sub、?pz= 筛选、also 去重、收藏卡片、计数；清除后复原；无覆盖的卡片逐字节不变
   R  重启与种子：平台下架的 lib-* 重启不复活；删除并到期清除的 lib-* 重启不补种
   H  手机号：新 / 改接口响应里没有夹具手机号、匹配不到 1[3-9] 开头的 11 位数字
   P  P1 越权矩阵（普通用户 / 创作者 / 未登录 / 非 www / text/plain）；P2 每条 /api/admin 路由带权限点且取值在方案 §5.4 集合内
   A  写接口审计行带 perm 与 req_id；审计写失败 → 业务回滚、500
   M5/M6（审核修 D1 / D2）期 0 旧后台下架的谱迁移后补成平台下架；回滚期间旧代码留下的残留再升级时纠正
   X  审核修（第 1 轮）：同 id 删掉重传仍锁定 / 仍在回收站 / 重提带原因（F2 / SEC-1 / D3）；令牌签发后变私有要原因（SEC-2）；带原因的 GET 要同源标记（SEC-4）；
      旧页 need_reason 文案（D4）；官方谱不能退回修改（F7）；列表按 id 取一项（F5）
   审核修（第 2 轮）：X11 私有谱签令牌时 view:score 与令牌同一时间点（另起一份预加载可控时钟的服务，两次取值之间跨秒）＋ SEC-2 主流程不回归；
      M5b / M7 D1 迁移与 admHist 同口径（最近一次平台处置含新后台的下架 / 删除 / 清除、行建立不晚于那次 unpublish 才补）
   用法：node api/admin1a.test.js（ADMIN1A_TEST_LOG=1：失败时打印服务端日志尾部） */
const http = require('node:http');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const KIND = require('./kindname');

const API = __dirname;
const PORT = 6100 + Math.floor(Math.random() * 700);   /* 避开 test.sh 的 3199、admin.test 的 4100–4899、tv_admin0 的 5100–5899 */
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq-admin1a-'));
const DBP = path.join(DIR, 'srv.db');
const PHONES = ['13800001234', '13600004567', '13500005678', '13900002345', '13700003456', '13300007890'];
let pass = 0, total = 0;
const T = (ok, name, d) => { total++; if (ok) pass++; console.log((ok ? '✅' : '❌') + ' ' + name + (d !== undefined && !ok ? ': ' + String(d).slice(0, 500) : '')); };
const J = o => JSON.stringify(o);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nowS = () => Math.floor(Date.now() / 1000);
const runNode = (args, env) => new Promise(r => execFile(process.execPath, args, { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 120000, cwd: API },
  (e, so, se) => r({ code: e ? e.code || 1 : 0, out: (so || '') + (se || '') })));
const cli = (...a) => runNode([path.join(API, 'admin.js'), ...a], { DB_PATH: DBP, USER: 'tester', SUDO_USER: '' });

const SRV_ENV = { PORT: String(PORT), DB_PATH: DBP, JWT_SECRET: 'admin1a-' + crypto.randomBytes(6).toString('hex'), COOKIE_DOMAIN: '', DEV_OTP: '1',
  KIND_BACKFILL_DELAY_MS: '0', KIND_BACKFILL_LOG: '1', ADMIN_WRITE_RPM: '5000', BACKUP_DIR: path.join(DIR, 'bk') };
let srv = null, srvLog = '';
function req(method, p, o = {}) {
  return new Promise(res => {
    const data = o.body === undefined ? null : (typeof o.body === 'string' ? o.body : J(o.body));
    const port = o.port || PORT;   /* o.port：X11 另起的可控时钟服务 */
    const h = { Host: o.host || ('127.0.0.1:' + port) };
    if (o.origin) h.Origin = o.origin;
    if (o.ct !== null && (data !== null || o.ct)) h['Content-Type'] = o.ct || 'application/json';
    if (o.cookie) h.Cookie = o.cookie;
    if (o.sfs) h['Sec-Fetch-Site'] = o.sfs;
    if (o.headers) Object.assign(h, o.headers);
    if (data !== null) h['Content-Length'] = Buffer.byteLength(data);
    const t0 = process.hrtime.bigint();
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: h }, rs => {
      const ch = []; rs.on('data', c => ch.push(c));
      rs.on('end', () => { const buf = Buffer.concat(ch), s = buf.toString('utf8'); let j = null; try { j = JSON.parse(s); } catch { /* 非 JSON */ }
        res({ status: rs.statusCode, body: s, buf, json: j || {}, headers: rs.headers, ms: Number(process.hrtime.bigint() - t0) / 1e6 }); });
    });
    r.on('error', e => res({ status: 0, body: String(e), json: {}, headers: {}, ms: 0 }));
    if (data !== null) r.write(data);
    r.end();
  });
}
const healthMs = [];   /* K 段：回填期间 /api/health 的响应时间 */
async function waitUp() {
  for (let i = 0; i < 200; i++) { const h = await req('GET', '/api/health'); if (h.status === 200) { healthMs.push(h.ms); return true; } await sleep(50); }
  return false;
}
function startSrv(extra) {
  srv = spawn(process.execPath, [path.join(API, 'server.js')], { env: { ...process.env, ...SRV_ENV, ...(extra || {}) }, cwd: API, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', d => { srvLog += d; }); srv.stderr.on('data', d => { srvLog += d; });
  return waitUp();
}
function stopSrv() { return new Promise(r => { if (!srv || srv.exitCode !== null) return r(); srv.once('exit', () => r()); srv.kill(); }); }
async function login(phone, port) {
  const s = await req('POST', '/api/auth/sms/send', { body: { phone }, port });
  const v = await req('POST', '/api/auth/sms/verify', { body: { phone, code: s.json.dev_code }, port });
  const m = /pyq_token=([^;]+)/.exec([].concat(v.headers['set-cookie'] || []).join(';'));
  return { cookie: m ? 'pyq_token=' + m[1] : '', user: v.json.user || {} };
}
const ADMH = { host: 'www.puyouquan.com', origin: 'https://www.puyouquan.com', sfs: 'same-origin' };
const bodies = [];   /* H 段：后台接口的响应体 */
async function adm(who, method, p, body) {
  const o = { ...ADMH, cookie: who.cookie, body };
  if (method !== 'GET' && body === undefined) o.ct = 'application/json';
  const r = await req(method, p, o);
  if (p.startsWith('/api/admin/')) bodies.push(method + ' ' + p + ' ' + r.body);
  return r;
}
const sdb = () => new DatabaseSync(DBP, { timeout: 5000 });
const dq = (sql, ...a) => { const d = sdb(); try { return d.prepare(sql).all(...a); } finally { d.close(); } };
const d1 = (sql, ...a) => dq(sql, ...a)[0];
const dx = (sql, ...a) => { const d = sdb(); try { return d.prepare(sql).run(...a); } finally { d.close(); } };
const logRows = (where, ...a) => dq('SELECT * FROM admin_logs WHERE ' + where + ' ORDER BY id', ...a);
const maxLogId = () => d1('SELECT COALESCE(MAX(id),0) AS m FROM admin_logs').m;
const msgCount = uid => d1('SELECT COUNT(*) AS n FROM messages WHERE user_id = ?', uid).n;
const lastMsg = uid => d1('SELECT title, body, link FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT 1', uid) || {};
const row = id => d1('SELECT * FROM scores WHERE id = ?', id);
/* 不变量（§2.5）：后台操作不改的列（通过只刷 pub_*） */
const FROZEN = ['updated_at', 'data', 'title', 'singer'], PUBCOLS = ['pub_data', 'pub_title', 'pub_singer', 'pub_author', 'pub_thumb_at', 'pub_at', 'pub_thumb_mime'];
const snapOf = id => { const r = row(id) || {}; const o = {}; FROZEN.concat(PUBCOLS).forEach(k => { o[k] = r[k]; }); o.pub_thumb = r.pub_thumb ? Buffer.from(r.pub_thumb).toString('base64') : null; return o; };
const sameCols = (a, b, keys) => keys.every(k => J(a[k]) === J(b[k]));
const safe = async (name, fn) => { try { await fn(); } catch (e) { T(false, name + '（用例异常）', e.stack || e.message); } };

/* 夹具谱面：4 小节简谱（带词），tab:true 时加一行六线谱；src 给导入来源 */
const mea = degs => ({ tabs: [], voxes: [degs.map((d, i) => ({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [['一', '闪', '亮', '晶'][i]], tie: false }))] });
function song(title, o = {}) {
  const rows = o.degs || [[1, 1, 5, 5], [6, 6, 5, 0], [4, 4, 3, 3], [2, 2, 1, 0]];
  const ms = rows.map(mea);
  if (o.tab) ms.forEach(m => { m.tabs = [[0, 1, 2, 3].map(() => ({ dur: 4, notes: [{ s: 2, f: 1 }] }))]; });
  const d = { v: 3, title, singer: '', lyricist: '', composer: o.composer || '', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, inst: 'guitar',
    tabVoices: o.tab ? ['吉他'] : [], voxVoices: ['主旋律'], lyricLines: 1, voxNotations: [null], voxDual: [false], customChords: {}, measures: ms };
  if (o.src) d.src = o.src;
  return d;
}
let UT = 1760000000;
const put = (who, id, d, title) => req('PUT', '/api/scores/' + id, { cookie: who.cookie, body: { title: title || d.title, singer: '', updated_at: ++UT, data: d } });
const pubOf = (who, id) => req('POST', '/api/scores/' + id + '/publish', { cookie: who.cookie, body: {} });
const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64, 7)]).toString('base64');
const thumbUp = (who, id) => req('PUT', '/api/scores/' + id + '/thumb', { cookie: who.cookie, body: { data: PNG } });
const expKind = d => { const k = KIND.pubKindOf(d); return k.pz + '.' + k.sub; };
const listAll = async (who, qs, limit) => {   /* cursor 走全 */
  const got = []; let cur = '', pages = 0, first = null, kp = null;
  do {
    const r = await adm(who, 'GET', '/api/admin/scores?' + qs + (limit ? '&limit=' + limit : '') + (cur ? '&cursor=' + encodeURIComponent(cur) : ''));
    if (r.status !== 200) return { err: r.status + ' ' + r.body, got };
    if (!first) first = r.json; kp = r.json.kind_pending;
    got.push(...r.json.items); cur = r.json.next; pages++;
  } while (cur && pages < 400);
  return { got, pages, first, kp };
};

(async () => {
  if (!await startSrv()) { console.log('服务没起来：' + srvLog.slice(-800)); process.exit(1); }

  /* ---- 账号：创作者 C、D；普通用户 E；管理员 A、B（都先当创作者各提交一首待审谱——「成为管理员前提交的」，自操作用）、Z（闸测试用） ---- */
  const C = await login(PHONES[0]); await req('POST', '/api/me/creator', { cookie: C.cookie, body: {} });
  await req('PATCH', '/api/me', { cookie: C.cookie, body: { nickname: '小谱' } });
  const D = await login(PHONES[1]); await req('POST', '/api/me/creator', { cookie: D.cookie, body: {} });
  const E = await login(PHONES[2]);
  await req('PATCH', '/api/me', { cookie: E.cookie, body: { nickname: '谱友E' } });
  const A = await login(PHONES[3]); await req('POST', '/api/me/creator', { cookie: A.cookie, body: {} });
  const B = await login(PHONES[4]); await req('POST', '/api/me/creator', { cookie: B.cookie, body: {} });
  const Z = await login(PHONES[5]);
  await put(A, 'song_aself001', song('A 自己的谱')); await pubOf(A, 'song_aself001');
  await put(B, 'song_bself001', song('B 自己的谱')); await pubOf(B, 'song_bself001');
  for (const ph of [PHONES[3], PHONES[4], PHONES[5]]) await cli('set-role', ph, 'admin');
  T(d1('SELECT role FROM users WHERE id = ?', A.user.id).role === 'admin' && row('song_aself001').status === 'pending', '准备：管理员 A / B / Z（A、B 各有一首成为管理员前提交的待审谱）');

  /* ================= M 迁移 ================= */
  await safe('M', async () => {
    const cols = dq('PRAGMA table_info(scores)').map(c => c.name), lcols = dq('PRAGMA table_info(admin_logs)').map(c => c.name);
    const idx = dq("SELECT name FROM sqlite_master WHERE type = 'index'").map(r => r.name), tabs = dq("SELECT name FROM sqlite_master WHERE type = 'table'").map(r => r.name);
    const NEWC = ['takedown_by', 'takedown_note', 'takedown_at', 'takedown_lock', 'purge_at', 'kind_pz', 'kind_sub', 'src_kind', 'kind_ovr', 'sub_at'];
    const NEWI = ['idx_scores_upd', 'idx_scores_kind', 'idx_scores_kindpub', 'idx_scores_takedown', 'idx_scores_purge', 'idx_scores_sub', 'idx_scores_rev', 'idx_fav_score', 'idx_adminlogs_target'];
    T(NEWC.every(c => cols.includes(c)) && ['perm', 'req_id'].every(c => lcols.includes(c)) && tabs.includes('admin_settings') && NEWI.every(i => idx.includes(i)),
      'M1 scores 只增 10 列、admin_logs 只增 perm / req_id、新表 admin_settings、9 个新索引', J({ miss: NEWC.filter(c => !cols.includes(c)).concat(NEWI.filter(i => !idx.includes(i))) }));
    /* 期 0 形状的老库：用当前 db.js 建库后删掉期 1a 的索引 / 列 / 表，放进三首谱（待审、更新审核、私有），再连起两次 db.js */
    const old = path.join(DIR, 'old.db');
    const r0 = await runNode(['-e', "require('./db')"], { DB_PATH: old });
    const o = new DatabaseSync(old);
    NEWI.forEach(i => o.exec('DROP INDEX IF EXISTS ' + i));
    NEWC.forEach(c => o.exec('ALTER TABLE scores DROP COLUMN ' + c));
    o.exec('ALTER TABLE admin_logs DROP COLUMN perm'); o.exec('ALTER TABLE admin_logs DROP COLUMN req_id'); o.exec('DROP TABLE admin_settings');
    o.prepare("INSERT INTO users(id,phone,nickname,created_at) VALUES('oldu0001','13100000001','老库',1)").run();
    const ins = o.prepare("INSERT INTO scores(id,user_id,title,status,data,updated_at,created_at,rev_status) VALUES(?,?,?,?,?,?,?,?)");
    ins.run('old_pend0001', 'oldu0001', '老待审', 'pending', '{"v":3}', 1700000101, 1700000000, '');
    ins.run('old_rev00001', 'oldu0001', '老更新', 'published', '{"v":3}', 1700000202, 1700000000, 'pending');
    ins.run('old_priv0001', 'oldu0001', '老私有', 'private', '{"v":3}', 1700000303, 1700000000, '');
    const oc0 = o.prepare('PRAGMA table_info(scores)').all().length; o.close();
    const probe = "require('./db'); const {db}=require('./db'); console.log('OUT'+JSON.stringify({s:db.prepare('PRAGMA table_info(scores)').all().length, l:db.prepare('PRAGMA table_info(admin_logs)').all().length, sub:db.prepare(\"SELECT id, sub_at FROM scores WHERE id LIKE 'old_%' ORDER BY id\").all().map(r=>[r.id,r.sub_at]), n:db.prepare('SELECT COUNT(*) n FROM scores').get().n, i:db.prepare(\"SELECT COUNT(*) n FROM sqlite_master WHERE type='index' AND name IN ('" + NEWI.join("','") + "')\").get().n}))";
    const r1 = await runNode(['-e', probe], { DB_PATH: old }), r2 = await runNode(['-e', probe], { DB_PATH: old });
    const p1 = JSON.parse((/OUT(\{.*\})/.exec(r1.out) || [])[1] || 'null'), p2 = JSON.parse((/OUT(\{.*\})/.exec(r2.out) || [])[1] || 'null');
    T(r0.code === 0 && p1 && p2 && oc0 === p1.s - 10 && J(p1) === J(p2) && p1.l === 13 && p1.i === 9
      && J(p1.sub) === J([['old_pend0001', 1700000101], ['old_priv0001', null], ['old_rev00001', 1700000202]]),
      'M2 期 0 形状的老库连起两次：补 10 列 / 2 列 / 9 索引、第二次是空操作；在审行（待审 / 更新审核）sub_at＝updated_at、私有不补', J({ oc0, p1, p2, out: r1.out.slice(-200) }));
    const fresh = path.join(DIR, 'fresh.db');
    const f1 = await runNode(['-e', probe], { DB_PATH: fresh }), f2 = await runNode(['-e', probe], { DB_PATH: fresh });
    const q1 = JSON.parse((/OUT(\{.*\})/.exec(f1.out) || [])[1] || 'null'), q2 = JSON.parse((/OUT(\{.*\})/.exec(f2.out) || [])[1] || 'null');
    T(q1 && q2 && q1.s === q2.s && q1.l === 13 && q2.i === 9 && q1.n === q2.n, 'M3 新库连起两次幂等（列数、索引、行数不变）', J([q1, q2]));
    const inv = d1("SELECT COUNT(*) AS n FROM scores WHERE sub_at IS NULL AND (status = 'pending' OR (status = 'published' AND rev_status = 'pending'))").n;
    T(inv === 0, 'M4 不变式：库里在审的行 sub_at 都非空（含成为管理员前提交的两首）', inv);
  });

  /* ================= M5 / M6 审核修（兼容 D1 / D2）：期 0 旧后台下架的谱补成平台下架；回滚期间的残留再升级时纠正 ================= */
  await safe('M5', async () => {
    const NEWC = ['takedown_by', 'takedown_note', 'takedown_at', 'takedown_lock', 'purge_at', 'kind_pz', 'kind_sub', 'src_kind', 'kind_ovr', 'sub_at'];
    const NEWI = ['idx_scores_upd', 'idx_scores_kind', 'idx_scores_kindpub', 'idx_scores_takedown', 'idx_scores_purge', 'idx_scores_sub', 'idx_scores_rev', 'idx_fav_score', 'idx_adminlogs_target'];
    const old = path.join(DIR, 'old2.db');
    await runNode(['-e', "require('./db')"], { DB_PATH: old });
    const o = new DatabaseSync(old);
    NEWI.forEach(i => o.exec('DROP INDEX IF EXISTS ' + i));
    NEWC.forEach(c => o.exec('ALTER TABLE scores DROP COLUMN ' + c));
    o.exec('ALTER TABLE admin_logs DROP COLUMN perm'); o.exec('ALTER TABLE admin_logs DROP COLUMN req_id'); o.exec('DROP TABLE admin_settings');
    o.prepare("INSERT INTO users(id,phone,nickname,created_at) VALUES('oldu0002','13100000003','老库二',1)").run();
    const ins = o.prepare('INSERT INTO scores(id,user_id,title,status,data,updated_at,created_at,rev_status) VALUES(?,?,?,?,?,?,?,?)');
    const lg = o.prepare("INSERT INTO admin_logs(admin_id,action,target,detail,created_at,via,ok) VALUES('sys0000',?,?,?,?,'http',?)");
    /* 期 0 旧后台 /review unpublish 的审计 detail＝「标题 · 原因」（没填原因只有标题） */
    ins.run('old_ptk00001', 'oldu0002', '老平台下架', 'private', '{"v":3}', 1700000100, 1700000000, '');
    lg.run('approve', 'old_ptk00001', '老平台下架', 1700000200, 1); lg.run('unpublish', 'old_ptk00001', '老平台下架 · 旧版下架原因', 1700000300, 1);
    ins.run('old_ptk00002', 'oldu0002', '没填原因', 'private', '{"v":3}', 1700000100, 1700000000, '');
    lg.run('unpublish', 'old_ptk00002', '没填原因', 1700000310, 1);
    ins.run('old_ptk00003', 'oldu0002', '下架后重提', 'pending', '{"v":3}', 1700000500, 1700000000, '');
    lg.run('unpublish', 'old_ptk00003', '下架后重提 · 谱面有误', 1700000320, 1);
    ins.run('old_ptk00004', 'oldu0002', '下架又通过', 'published', '{"v":3}', 1700000100, 1700000000, '');
    lg.run('unpublish', 'old_ptk00004', '下架又通过 · 先下架', 1700000330, 1); lg.run('approve', 'old_ptk00004', '下架又通过', 1700000340, 1);
    ins.run('old_ptk00005', 'oldu0002', '改过标题', 'private', '{"v":3}', 1700000100, 1700000000, '');
    lg.run('unpublish', 'old_ptk00005', '原标题 · 标题不符', 1700000350, 1);
    ins.run('old_ptk00006', 'oldu0002', '被拒的下架', 'private', '{"v":3}', 1700000100, 1700000000, '');
    lg.run('unpublish', 'old_ptk00006', '被拒的下架 · x', 1700000360, 0);
    /* 审核修第 2 轮（R1-D1-EDGE）：最近一次平台处置是新后台的下架 / 删除 / 清除，或这一行建立在那次 unpublish 之后（删掉重建 / 清除后重传）→ 不补 */
    ins.run('old_ptk00007', 'oldu0002', '清除后重传', 'private', '{"v":3}', 1700000700, 1700000650, '');
    lg.run('approve', 'old_ptk00007', '清除后重传', 1700000400, 1); lg.run('unpublish', 'old_ptk00007', '清除后重传 · 旧页下架原因', 1700000410, 1);
    lg.run('content:delete', 'old_ptk00007', '清除后重传 · 后来删除 · 清除日 2023-12-14', 1700000420, 1); lg.run('content:purge', 'old_ptk00007', '清除后重传 · 后来删除', 1700000600, 1);
    ins.run('old_ptk00008', 'oldu0002', '又被新后台下架', 'private', '{"v":3}', 1700000100, 1700000000, '');
    lg.run('unpublish', 'old_ptk00008', '又被新后台下架 · 旧原因', 1700000430, 1); lg.run('content:takedown', 'old_ptk00008', '又被新后台下架 · 新原因', 1700000440, 1);
    ins.run('old_ptk00009', 'oldu0002', '下架后删掉重建', 'private', '{"v":3}', 1700000600, 1700000500, '');
    lg.run('unpublish', 'old_ptk00009', '下架后删掉重建 · 旧原因', 1700000450, 1);
    o.close();
    const probe = "const {db}=require('./db'); console.log('OUT'+JSON.stringify(db.prepare(\"SELECT id, status, takedown_by, takedown_note, takedown_at FROM scores WHERE id LIKE 'old_ptk%' ORDER BY id\").all()))";
    const r1 = await runNode(['-e', probe], { DB_PATH: old }), r2 = await runNode(['-e', probe], { DB_PATH: old });
    const p1 = JSON.parse((/OUT(\[.*\])/.exec(r1.out) || [])[1] || 'null'), p2 = JSON.parse((/OUT(\[.*\])/.exec(r2.out) || [])[1] || 'null');
    const want = [
      { id: 'old_ptk00001', status: 'private', takedown_by: 'platform', takedown_note: '旧版下架原因', takedown_at: 1700000300 },
      { id: 'old_ptk00002', status: 'private', takedown_by: 'platform', takedown_note: '', takedown_at: 1700000310 },
      { id: 'old_ptk00003', status: 'pending', takedown_by: 'platform', takedown_note: '谱面有误', takedown_at: 1700000320 },
      { id: 'old_ptk00004', status: 'published', takedown_by: '', takedown_note: '', takedown_at: null },
      { id: 'old_ptk00005', status: 'private', takedown_by: 'platform', takedown_note: '原标题 · 标题不符', takedown_at: 1700000350 },
      { id: 'old_ptk00006', status: 'private', takedown_by: '', takedown_note: '', takedown_at: null }];
    T(p1 && J(p1.slice(0, 6)) === J(want) && J(p2) === J(p1),
      'M5 期 0 旧后台下架（/review unpublish，当时没有下架列）的谱：迁移后补成平台下架，原因取审计 detail 去掉「标题 · 」、时间取审计时间；已重新通过 / 被拒请求不算；第二次是空操作（审核修 D1）',
      J({ p1, out: r1.out.slice(-300) }));
    const want7 = ['old_ptk00007', 'old_ptk00008', 'old_ptk00009'].map(id => ({ id, status: 'private', takedown_by: '', takedown_note: '', takedown_at: null }));
    T(p1 && J(p1.slice(6)) === J(want7) && p2 && J(p2.slice(6)) === J(want7),
      'M5b D1 与 admHist 同口径：最近一次平台处置是新后台的删除 / 清除 / 下架（不是 unpublish），或这一行建立晚于那次 unpublish（清除后重传、删掉重建）→ 不补平台下架；第二次仍是空操作（审核修第 2 轮 R1-D1-EDGE）',
      J({ got: p1 && p1.slice(6), p2: p2 && p2.slice(6) }));
    const o2 = new DatabaseSync(old);
    o2.exec("UPDATE scores SET takedown_by = 'platform', takedown_note = '锁定', takedown_at = 1, takedown_lock = 1, purge_at = 1900000000 WHERE id = 'old_ptk00004'");
    o2.exec("INSERT INTO scores(id,user_id,title,status,data,updated_at,created_at,rev_status,pub_data,pub_at,sub_at) VALUES('old_rev00002','oldu0002','回滚期提交更新','published','{\"v\":3}',1700009000,1700000000,'pending','{\"v\":2}',1700005000,1700001000)");
    o2.exec("INSERT INTO scores(id,user_id,title,status,data,updated_at,created_at,rev_status,pub_data,pub_at,sub_at) VALUES('old_rev00003','oldu0002','正常更新审核','published','{\"v\":3}',1700009000,1700000000,'pending','{\"v\":2}',1700005000,1700006000)");
    o2.close();
    const probe2 = "const {db}=require('./db'); console.log('OUT'+JSON.stringify(db.prepare(\"SELECT id, takedown_by, takedown_lock, purge_at, sub_at FROM scores WHERE id IN ('old_ptk00001','old_ptk00004','old_rev00002','old_rev00003') ORDER BY id\").all()))";
    const r3 = await runNode(['-e', probe2], { DB_PATH: old });
    const p3 = JSON.parse((/OUT(\[.*\])/.exec(r3.out) || [])[1] || 'null');
    const want3 = [
      { id: 'old_ptk00001', takedown_by: 'platform', takedown_lock: 0, purge_at: null, sub_at: null },
      { id: 'old_ptk00004', takedown_by: '', takedown_lock: 0, purge_at: null, sub_at: null },
      { id: 'old_rev00002', takedown_by: '', takedown_lock: 0, purge_at: null, sub_at: 1700009000 },
      { id: 'old_rev00003', takedown_by: '', takedown_lock: 0, purge_at: null, sub_at: 1700006000 }];
    T(J(p3) === J(want3),
      'M6 回滚到旧 api 期间旧后台把锁定 / 回收站里的谱重新通过（已上架却带下架、锁定、回收站记录）→ 再升级时清掉；回滚期间提交的更新审核 sub_at 早于上架时间 → 改用保存时间（审核修 D2）',
      J({ p3, out: r3.out.slice(-300) }));
  });

  /* ================= 夹具（经接口走状态机，T 段边建边测） ================= */
  const ids = {};
  const mk = async (who, id, title, o) => { ids[id] = id; const r = await put(who, id, song(title, o), title); return r.json.saved === true; };
  const approve = id => adm(A, 'POST', '/api/admin/scores/' + id + '/review', { action: 'approve' });
  let okAll = true;
  okAll = await mk(C, 'song_qnew0001', '待审新谱', { src: { via: 'mxl', sw: 'MuseScore 4.4.2' } }) && okAll;
  okAll = await mk(C, 'song_qrev0001', '更新审核谱') && okAll;
  okAll = await mk(C, 'song_plat0001', '平台下架后重提') && okAll;
  okAll = await mk(C, 'song_plat0002', '平台下架再恢复') && okAll;
  okAll = await mk(C, 'song_lock0001', '版权锁定谱') && okAll;
  okAll = await mk(C, 'song_ptk00001', '待审即下架') && okAll;
  okAll = await mk(C, 'song_purge001', '将被清除') && okAll;
  okAll = await mk(C, 'song_upub0001', '谱种覆盖谱') && okAll;
  okAll = await mk(D, 'song_pub00001', '已上架谱', { tab: true }) && okAll;
  okAll = await mk(D, 'song_rej00001', '将被驳回') && okAll;
  okAll = await mk(D, 'song_ret00001', '退回新发布') && okAll;
  okAll = await mk(D, 'song_ret00002', '退回已上架') && okAll;
  okAll = await mk(D, 'song_ret00003', '退回并下架') && okAll;
  okAll = await mk(D, 'song_own00001', '作者下架谱') && okAll;
  okAll = await mk(D, 'song_priv0001', '私有草稿') && okAll;
  okAll = await mk(D, 'song_del00001', '将被删除') && okAll;
  T(okAll, '准备：夹具谱上传');
  for (const id of ['song_qnew0001', 'song_qrev0001', 'song_plat0001', 'song_plat0002', 'song_lock0001', 'song_ptk00001', 'song_purge001', 'song_upub0001'])
    await pubOf(C, id);
  for (const id of ['song_pub00001', 'song_rej00001', 'song_ret00001', 'song_ret00002', 'song_ret00003', 'song_own00001', 'song_del00001']) await pubOf(D, id);
  for (const id of ['song_qnew0001', 'song_qrev0001', 'song_pub00001', 'song_plat0001']) await thumbUp(id.startsWith('song_pub') ? D : C, id);

  /* ================= K 谱种缓存（保存时现场算） ================= */
  await safe('K1', async () => {
    const g = song('吉他弹唱', { tab: true, src: { via: 'midi' } });
    await put(D, 'song_kgtr0001', g, '吉他弹唱');
    const r1 = row('song_kgtr0001'), r2 = row('song_qnew0001');
    T(r1.kind_pz + '.' + r1.kind_sub === expKind(g) && r1.src_kind === 'midi' && r2.kind_pz + '.' + r2.kind_sub === expKind(song('待审新谱')) && r2.src_kind === 'mxl',
      'K1 PUT 保存时现场写 kind_pz / kind_sub / src_kind（按草稿推断，来源取 song.src.via）', J([r1.kind_pz, r1.kind_sub, r1.src_kind, r2.kind_pz, r2.src_kind, expKind(g)]));
  });

  /* ================= T 状态机 ================= */
  await safe('T8/T9', async () => {
    const pre = snapOf('song_pub00001'), m0 = msgCount(D.user.id);
    for (const id of ['song_qrev0001', 'song_plat0001', 'song_plat0002', 'song_lock0001', 'song_purge001', 'song_upub0001', 'song_pub00001', 'song_ret00002', 'song_ret00003', 'song_own00001', 'song_del00001']) await approve(id);
    const a = row('song_pub00001'), post = snapOf('song_pub00001');
    const lg = logRows("action = 'approve' AND target = 'song_pub00001'").pop() || {};
    T(a.status === 'published' && a.takedown_by === '' && a.pub_data === a.data && sameCols(pre, post, FROZEN) && post.pub_at && msgCount(D.user.id) === m0 + 5
      && /已通过审核并上架/.test(lastMsg(D.user.id).title) && lg.perm === 'content.review' && /^[A-Za-z0-9_-]{12}$/.test(lg.req_id || ''),
      'T8 审核通过：上架、刷快照（updated_at / data / title / singer 不动）、站内信、审计带 perm 与 req_id', J({ st: a.status, lg }));
    const pre2 = snapOf('song_rej00001');
    const rj = await adm(A, 'POST', '/api/admin/scores/song_rej00001/review', { action: 'reject', note: '节拍错误较多' });
    const b = row('song_rej00001');
    T(rj.status === 200 && J(rj.json) === J({ ok: true, status: 'rejected' }) && b.status === 'rejected' && b.review_note === '节拍错误较多' && sameCols(pre2, snapOf('song_rej00001'), FROZEN.concat(PUBCOLS))
      && /未通过审核/.test(lastMsg(D.user.id).title), 'T9 驳回：期 0 响应形状 {ok,status}、原因落 review_note、站内信；草稿与快照列不动', rj.body);
    const bad = await approve('song_pub00001');
    T(bad.status === 409 && bad.json.code === 'bad_state' && /已上架/.test(bad.json.error) && row('song_pub00001').pub_at === post.pub_at,
      'T8x 对已上架（无更新审核）的谱再「通过」→ 409 bad_state（期 0 会用未审草稿刷快照）', bad.body);
  });
  await safe('T10', async () => {
    const m0 = msgCount(D.user.id), pre = snapOf('song_ret00001');
    const r1 = await adm(A, 'POST', '/api/admin/scores/song_ret00001/review', { action: 'return', note: '标题或演唱者填写有误' });
    const a = row('song_ret00001');
    T(r1.status === 200 && J(r1.json) === J({ ok: true, status: 'rejected' }) && a.status === 'rejected' && a.review_note === '标题或演唱者填写有误' && sameCols(pre, snapOf('song_ret00001'), FROZEN.concat(PUBCOLS))
      && /需要修改/.test(lastMsg(D.user.id).title) && /修改意见：标题或演唱者填写有误。修改后可重新提交发布。/.test(lastMsg(D.user.id).body)
      && (logRows("action = 'content:return' AND target = 'song_ret00001'")[0] || {}).perm === 'content.review', 'T10a 退回修改（新发布）→ 已驳回、站内信「需要修改」、审计 content:return', r1.body);
    const pre2 = snapOf('song_ret00002');
    const r2 = await adm(A, 'POST', '/api/admin/scores/song_ret00002/review', { action: 'return', note: '词曲作者署名不完整' });
    T(r2.status === 200 && J(r2.json) === J({ ok: true, status: 'published' }) && row('song_ret00002').status === 'published' && sameCols(pre2, snapOf('song_ret00002'), FROZEN.concat(PUBCOLS))
      && /谱库仍在展示；请修改后提交更新审核/.test(lastMsg(D.user.id).body), 'T10b 退回修改（已上架）→ 不改状态、站内信「谱库仍在展示」', r2.body);
    const r3 = await adm(A, 'POST', '/api/admin/scores/song_ret00003/review', { action: 'return', note: '谱种不对', takedown: true });
    const c = row('song_ret00003'), lg3 = logRows("action = 'content:return' AND target = 'song_ret00003'")[0] || {};
    T(r3.status === 200 && J(r3.json) === J({ ok: true, status: 'private' }) && c.status === 'private' && c.takedown_by === 'platform' && c.takedown_note === '谱种不对' && c.takedown_lock === 0
      && /曲谱已暂时下架/.test(lastMsg(D.user.id).body) && /同时下架/.test(lg3.detail || ''), 'T10c 退回修改＋同时下架 → 平台下架（不锁）、站内信、审计 detail 带「同时下架」', r3.body);
    const r4 = await adm(A, 'POST', '/api/admin/scores/song_ret00001/review', { action: 'return', note: 'x' });
    const r5 = await adm(A, 'POST', '/api/admin/scores/song_pub00001/review', { action: 'return', note: '' });
    T(r4.status === 409 && r4.json.code === 'bad_state' && r5.status === 400 && msgCount(D.user.id) === m0 + 3, 'T10d 已驳回的谱不能退回（409）；退回意见必填（400）', J([r4.body, r5.body]));
  });
  await safe('T2', async () => {
    const pre = snapOf('song_plat0001'), m0 = msgCount(C.user.id);
    const r = await adm(A, 'POST', '/api/admin/scores/song_plat0001/takedown', { note: '谱面与原曲不符' });
    const a = row('song_plat0001'), lg = logRows("action = 'content:takedown' AND target = 'song_plat0001'")[0] || {};
    T(r.status === 200 && r.json.status === 'private' && r.json.takedown && r.json.takedown.by === 'platform' && r.json.takedown.note === '谱面与原曲不符' && r.json.takedown.lock === 0
      && a.status === 'private' && a.takedown_by === 'platform' && a.takedown_at >= nowS() - 60 && a.review_note === '谱面与原曲不符' && sameCols(pre, snapOf('song_plat0001'), FROZEN.concat(PUBCOLS))
      && msgCount(C.user.id) === m0 + 1 && /已被平台下架/.test(lastMsg(C.user.id).title) && /可修改后重新发布（会重新进入审核）/.test(lastMsg(C.user.id).body)
      && lg.perm === 'content.takedown' && lg.detail === '平台下架后重提 · 谱面与原曲不符', 'T2 平台下架：私有＋下架方 platform＋原因、快照留着、站内信、审计 content:takedown', J({ r: r.json, lg }));
    const pub = await req('GET', '/api/pub/scores/song_plat0001');
    T(pub.status === 404, 'T2b 下架后公开端不可见', pub.status);
    const rl = await adm(A, 'POST', '/api/admin/scores/song_lock0001/takedown', { note: '版权投诉成立', lock: true });
    T(rl.status === 200 && row('song_lock0001').takedown_lock === 1 && /锁定/.test(lastMsg(C.user.id).body) && /锁定/.test((logRows("action = 'content:takedown' AND target = 'song_lock0001'")[0] || {}).detail || ''),
      'T2c 下架并锁定（版权投诉成立）：takedown_lock=1、站内信与审计写明锁定', rl.body);
    const x1 = await adm(A, 'POST', '/api/admin/scores/song_rej00001/takedown', { note: '试试' });
    const x2 = await adm(A, 'POST', '/api/admin/scores/song_priv0001/takedown', { note: '试试' });
    const x3 = await adm(A, 'POST', '/api/admin/scores/song_pub00001/takedown', { note: '   ' });
    T(x1.status === 409 && x1.json.code === 'bad_state' && x2.status === 409 && x3.status === 400, 'T2d 已驳回 / 私有的谱不能下架（409 bad_state）；原因去空白后必填（400）', J([x1.body, x2.body, x3.body]));
    const rp = await adm(A, 'POST', '/api/admin/scores/song_ptk00001/takedown', { note: '待审期间下架' });
    T(rp.status === 200 && row('song_ptk00001').status === 'private' && row('song_ptk00001').pub_at === null, 'T2e 待审的谱也能平台下架（没有上架过的快照）', rp.body);
  });
  await safe('T7', async () => {
    const t0 = nowS();
    const lk = await pubOf(C, 'song_lock0001');
    T(lk.status === 403 && lk.json.code === 'locked' && /版权投诉成立已被锁定/.test(lk.json.error) && row('song_lock0001').status === 'private', 'T7x 锁定的谱作者重发 → 403 locked（编辑器原样弹 error）', lk.body);
    const rs = await pubOf(C, 'song_plat0001');
    const a = row('song_plat0001');
    T(rs.json.status === 'pending' && a.status === 'pending' && a.takedown_by === 'platform' && a.takedown_note === '谱面与原曲不符' && a.sub_at >= t0,
      'T7 平台下架后作者重发 → 进待审、下架记录保留（队列据此标重提）、sub_at＝提交时间', J({ r: rs.json, a: [a.status, a.takedown_by, a.sub_at] }));
    const again = a.sub_at; await sleep(1100); await pubOf(C, 'song_plat0001');
    T(row('song_plat0001').sub_at === again, 'T7b 已在待审时重复点发布不动 sub_at', [again, row('song_plat0001').sub_at]);
  });
  await safe('T1', async () => {
    const r = await req('POST', '/api/scores/song_own00001/unpublish', { cookie: D.cookie, body: {} });
    const a = row('song_own00001');
    T(r.json.unpublished === true && a.status === 'private' && a.takedown_by === 'owner' && a.takedown_at >= nowS() - 60 && a.pub_data, 'T1 作者下架已上架的谱 → 下架方 owner（快照留着）', J([a.status, a.takedown_by]));
    await req('POST', '/api/scores/song_ret00003/unpublish', { cookie: D.cookie, body: {} });
    await req('POST', '/api/scores/song_rej00001/unpublish', { cookie: D.cookie, body: {} });
    T(row('song_ret00003').takedown_by === 'platform' && row('song_rej00001').takedown_by === '' && row('song_rej00001').status === 'private',
      'T1′ 作者撤回非上架的谱：平台下架记录不被改成 owner；驳回谱撤回不记下架方', J([row('song_ret00003').takedown_by, row('song_rej00001').takedown_by]));
  });
  await safe('T3', async () => {
    await adm(A, 'POST', '/api/admin/scores/song_plat0002/takedown', { note: '暂时下架核查' });
    const pre = snapOf('song_plat0002'), m0 = msgCount(C.user.id);
    const r = await adm(A, 'POST', '/api/admin/scores/song_plat0002/restore', {});
    const a = row('song_plat0002'), post = snapOf('song_plat0002');
    T(r.status === 200 && J(r.json) === J({ ok: true, status: 'published' }) && a.status === 'published' && a.takedown_by === '' && a.takedown_note === '' && a.takedown_at === null && a.review_note === ''
      && sameCols(pre, post, FROZEN.concat(PUBCOLS)) && /已恢复上架/.test(lastMsg(C.user.id).title) && msgCount(C.user.id) === m0 + 1
      && /重新上架$/.test((logRows("action = 'content:restore' AND target = 'song_plat0002'")[0] || {}).detail || ''),
      'T3 重新上架：原样恢复（pub_* 与上架时间都不变、不用草稿刷快照）、清下架记录、站内信、审计', J({ r: r.json, pre: pre.pub_at, post: post.pub_at }));
    const x1 = await adm(A, 'POST', '/api/admin/scores/song_own00001/restore', {});
    const x2 = await adm(A, 'POST', '/api/admin/scores/song_ptk00001/restore', {});
    const x3 = await adm(A, 'POST', '/api/admin/scores/song_pub00001/restore', {});
    T(x1.status === 409 && /作者自己下架/.test(x1.json.error) && x2.status === 409 && /没有上架过的版本/.test(x2.json.error) && x3.status === 409 && x3.json.code === 'bad_state',
      'T3x 作者下架的 / 没上架过的 / 已上架的不能「重新上架」（409，文案分别说明）', J([x1.json, x2.json, x3.json]));
  });
  await safe('T4/T5', async () => {
    const pre = snapOf('song_del00001'), m0 = msgCount(D.user.id), t0 = nowS();
    const nr = await adm(A, 'DELETE', '/api/admin/scores/song_del00001');
    const r = await adm(A, 'DELETE', '/api/admin/scores/song_del00001?reason=' + encodeURIComponent('重复上传的谱'));
    const a = row('song_del00001'), lg = logRows("action = 'content:delete' AND target = 'song_del00001'")[0] || {};
    T(nr.status === 400 && r.status === 200 && r.json.status === 'private' && r.json.purge_at >= t0 + 30 * 86400 && a.status === 'private' && a.takedown_by === 'platform' && a.purge_at === r.json.purge_at
      && sameCols(pre, snapOf('song_del00001'), FROZEN.concat(PUBCOLS)) && /已被平台删除/.test(lastMsg(D.user.id).title) && /30 天后从服务器彻底清除/.test(lastMsg(D.user.id).body) && msgCount(D.user.id) === m0 + 1
      && /^将被删除 · 重复上传的谱 · 清除日 \d{4}-\d{2}-\d{2}$/.test(lg.detail || '') && lg.perm === 'content.delete',
      'T4 平台删除：先平台下架再进回收站（30 天）、原因必填、站内信、审计带清除日', J({ nr: nr.status, r: r.json, lg: lg.detail }));
    const again = await adm(A, 'DELETE', '/api/admin/scores/song_del00001?reason=' + encodeURIComponent('再删一次'));
    const rp = await pubOf(D, 'song_del00001');
    T(again.status === 409 && again.json.code === 'bad_state' && rp.status === 403 && rp.json.code === 'deleted', 'T4x 回收站里的不能再删（409）；作者重发 → 403 deleted', J([again.body, rp.body]));
    const rs = await adm(A, 'POST', '/api/admin/scores/song_del00001/restore', {});
    const b = row('song_del00001');
    T(rs.status === 200 && J(rs.json) === J({ ok: true, status: 'private', recycled: 0 }) && b.purge_at === null && b.status === 'private' && b.takedown_by === 'platform' && msgCount(D.user.id) === m0 + 1
      && /移出回收站$/.test((logRows("action = 'content:restore' AND target = 'song_del00001'")[0] || {}).detail || ''),
      'T5 移出回收站：停在「平台下架」、不发站内信、审计「移出回收站」', rs.body);
  });
  await safe('T-old', async () => {
    /* 旧页「下架」（/review unpublish）：期 0 放行 published / pending / rejected，现在也写下架方；私有的 409 */
    await mk(D, 'song_oldun001', '旧页下架'); await pubOf(D, 'song_oldun001'); await approve('song_oldun001');
    const r = await adm(A, 'POST', '/api/admin/scores/song_oldun001/review', { action: 'unpublish', note: '' });
    const a = row('song_oldun001'), lg = logRows("action = 'unpublish' AND target = 'song_oldun001'")[0] || {};
    const x = await adm(A, 'POST', '/api/admin/scores/song_oldun001/review', { action: 'unpublish', note: '' });
    T(r.status === 200 && J(r.json) === J({ ok: true, status: 'private' }) && a.takedown_by === 'platform' && a.takedown_lock === 0 && lg.perm === 'content.takedown' && x.status === 409,
      'T-old 旧页「下架」照旧成功（审计仍记 unpublish，权限点 content.takedown）、写下架方；对私有的再下架 → 409', J([r.body, x.body, lg.perm]));
  });

  /* ================= Q 队列 ================= */
  await safe('Q', async () => {
    /* 更新审核：作者改草稿（第 2 小节末补一个音）再提交 */
    await put(C, 'song_qrev0001', song('更新审核谱·改', { degs: [[1, 1, 5, 5], [6, 6, 5, 1], [4, 4, 3, 3], [2, 2, 1, 0]] }), '更新审核谱·改');
    const rv = await pubOf(C, 'song_qrev0001');
    dx('UPDATE scores SET sub_at = ? WHERE id = ?', nowS() - 7200, 'song_qnew0001');
    const L = await listAll(A, 'status=queue');
    const got = L.got.map(x => x.id);
    const want = dq("SELECT id FROM scores WHERE status = 'pending' OR (status = 'published' AND rev_status = 'pending') ORDER BY sub_at, rowid").map(r => r.id);
    const it = id => L.got.find(x => x.id === id) || {};
    T(rv.json.revision === 'pending' && J(got) === J(want) && got[0] === 'song_qnew0001', 'Q1 队列＝待审 ∪ 更新审核，最老在前（sub_at 升序、rowid 破并列）', J({ got, want }));
    T(it('song_qnew0001').type === 'new' && it('song_qrev0001').type === 'revision' && it('song_qrev0001').revision === 1 && it('song_plat0001').type === 'resubmit'
      && J(it('song_plat0001').resubmit) === J({ note: '谱面与原曲不符', at: row('song_plat0001').takedown_at, purged: 0 }) && it('song_qnew0001').resubmit === null,
      'Q2 三种 type：new / revision / resubmit（重提带原下架原因与时间）', J([it('song_qnew0001').type, it('song_qrev0001').type, it('song_plat0001').resubmit]));
    T(Math.abs(it('song_qnew0001').wait - 7200) <= 5 && L.got.every(x => typeof x.wait === 'number' && x.wait >= 0 && x.sub_at > 0), 'Q3 wait＝now − sub_at（秒）；队列项 sub_at 都非空', it('song_qnew0001').wait);
    const tn = await adm(A, 'GET', '/api/admin/scores?status=queue&type=new'), tr = await adm(A, 'GET', '/api/admin/scores?status=queue&type=revision'), ts = await adm(A, 'GET', '/api/admin/scores?status=queue&type=resubmit');
    T(tn.json.items.every(x => x.type === 'new') && tn.json.items.some(x => x.id === 'song_qnew0001') && J(tr.json.items.map(x => x.id)) === J(['song_qrev0001'])
      && J(ts.json.items.map(x => x.id)) === J(['song_plat0001']), 'Q4 type 筛选：只出对应类型', J([tn.json.items.length, tr.json.items.map(x => x.id), ts.json.items.map(x => x.id)]));
    const mine = it('song_aself001');
    T(mine.mine === 1 && J(mine.acts) === J([]) && it('song_qnew0001').mine === 0 && J(it('song_qnew0001').acts) === J(['approve', 'reject', 'return', 'takedown', 'delete', 'kind']),
      'Q5 本人的谱 mine=1、acts=[]；他人的待审谱按表出操作', J([mine.mine, mine.acts, it('song_qnew0001').acts]));
  });

  /* ================= L 列表 ================= */
  await safe('L', async () => {
    /* 61 首同秒（更新时间、上架时间全同）＋ 100 首不同时间的已上架谱垫底，凑够 200 首以上 */
    const d = sdb(), t = 1750000000, emp = J({ v: 3, measures: [] }), ek = KIND.pubKindOf(JSON.parse(emp));   /* 缓存列按同一口径写好（K2 会核对） */
    const ins = d.prepare(`INSERT INTO scores(id,user_id,title,singer,status,data,updated_at,created_at,pub_data,pub_title,pub_singer,pub_author,pub_at,kind_pz,kind_sub,src_kind)
      VALUES(?,?,?,'', 'published', ?, ?, ?, ?, ?, '', '翻页', ?, ?, ?, 'native')`);
    for (let i = 0; i < 61; i++) ins.run('pg' + String(i).padStart(4, '0') + 'same', D.user.id, '同秒' + i, emp, t, t, emp, '同秒' + i, t, ek.pz, ek.sub);
    for (let i = 0; i < 100; i++) ins.run('pg' + String(i).padStart(4, '0') + 'diff', D.user.id, '垫底' + i, emp, t - 1000 - i, t - 1000 - i, emp, '垫底' + i, t - 5000 - (i % 7), ek.pz, ek.sub);
    d.close();
    const W = {
      all: ['1', 'updated_at DESC, rowid DESC'], published: ["status = 'published'", 'pub_at DESC, rowid DESC'], rejected: ["status = 'rejected'", 'updated_at DESC, rowid DESC'],
      private: ["status = 'private'", 'updated_at DESC, rowid DESC'], platform: ["takedown_by = 'platform' AND status = 'private' AND purge_at IS NULL", 'updated_at DESC, rowid DESC'],
      owner: ["takedown_by = 'owner' AND status = 'private'", 'updated_at DESC, rowid DESC'], recycle: ['purge_at IS NOT NULL', 'purge_at ASC, rowid ASC'],
    };
    await adm(A, 'DELETE', '/api/admin/scores/song_purge001?reason=' + encodeURIComponent('测试清除'));   /* 回收站至少一首（R 段到期清除它） */
    const bad = [];
    for (const [st, [w, ob]] of Object.entries(W)) {
      const want = dq(`SELECT id FROM scores WHERE ${w} ORDER BY ${ob}`).map(r => r.id);
      const L = await listAll(A, 'status=' + st, 7);
      const got = L.got.map(x => x.id);
      if (L.err || J(got) !== J(want)) bad.push(st + ':' + (L.err || J({ got: got.slice(0, 8), want: want.slice(0, 8), n: [got.length, want.length] })));
    }
    T(!bad.length, 'L1 七种 status（全部 / 已上架 / 驳回 / 私有 / 平台下架 / 作者下架 / 回收站）条件与排序同库里一致，limit=7 走 cursor 拿全', bad.join(' | '));
    const pu = await listAll(A, 'status=published&sort=updated', 50);
    const wpu = dq("SELECT id FROM scores WHERE status = 'published' ORDER BY updated_at DESC, rowid DESC").map(r => r.id);
    T(J(pu.got.map(x => x.id)) === J(wpu), 'L1b 已上架 sort=updated 按更新时间', [pu.got.length, wpu.length]);
    const a50 = await listAll(A, 'status=all');
    const ids = a50.got.map(x => x.id), wall = dq('SELECT id FROM scores').length;
    T(a50.first.items.length === 50 && ids.length === wall && new Set(ids).size === ids.length, 'L3 不带 limit：每页 50；61 首同秒 ＋ 垫底谱 cursor 走全，无重无漏', J({ n: ids.length, wall, pages: a50.pages }));
    const big = await adm(A, 'GET', '/api/admin/scores?status=all&limit=500'), zero = await adm(A, 'GET', '/api/admin/scores?status=all&limit=0'), junk = await adm(A, 'GET', '/api/admin/scores?status=all&limit=abc');
    const bc = await adm(A, 'GET', '/api/admin/scores?status=all&cursor=abc'), bs = await adm(A, 'GET', '/api/admin/scores?status=nope');
    T(big.json.items.length === 200 && zero.json.items.length === 50 && junk.json.items.length === 50 && bc.status === 400 && bc.json.code === 'bad_cursor' && bs.status === 400,
      'L4 limit 上限 200、非法按缺省 50；坏 cursor → 400 bad_cursor；坏 status → 400', J([big.json.items.length, zero.json.items.length, junk.json.items.length, bc.body, bs.status]));
    const keys = new Set(); big.json.items.forEach(x => Object.keys(x).forEach(k => keys.add(k)));
    T(!keys.has('data') && !keys.has('pub_data') && !keys.has('pub_thumb') && big.json.items.every(x => x.thumb === null || /^\/api\/(pub|admin\/scores)\/[^?]+\/thumb\?v=\d+$/.test(x.thumb)) && big.body.length < 200 * 2000,
      'L5 列表响应没有 data / pub_data / 缩图二进制（缩图只给 URL）', J({ keys: [...keys], len: big.body.length }));
    const one = id => a50.got.find(x => x.id === id) || {};
    const pub = one('song_pub00001'), pend = one('song_qnew0001'), priv = one('song_priv0001'), plat = one('song_ret00003'), rec = one('song_purge001'), lib = a50.got.find(x => x.lib === 1) || {};
    T(pub.view === 'pub' && /^\/api\/pub\/song_pub00001\/thumb\?v=\d+$/.test(pub.thumb || '') && J(pub.acts) === J(['takedown', 'return', 'delete', 'kind'])
      && pend.view === 'ticket' && /^\/api\/admin\/scores\/song_qnew0001\/thumb\?v=\d+$/.test(pend.thumb || '')
      && priv.view === 'reason' && priv.thumb === null && J(priv.acts) === J(['delete', 'kind'])
      && J(plat.acts) === J(['restore', 'delete', 'kind']) && plat.takedown && plat.takedown.by === 'platform'
      && J(rec.acts) === J(['restore']) && rec.purge_at > 0 && lib.official === 1 && !lib.acts.includes('kind') && pub.official === 0 && pub.author && !('phone' in pub),
      'L6 thumb（已上架给公开缩图、待审给草稿缩图、私有 null）/ view（pub / ticket / reason）/ acts / official / lib 规则', J({ pub: [pub.view, pub.thumb, pub.acts], pend: [pend.view, pend.thumb], priv: [priv.view, priv.acts], plat: plat.acts, rec: rec.acts, lib: lib.acts }));
    /* 筛选 */
    const g = row('song_kgtr0001'), kq = g.kind_pz + '.' + g.kind_sub;
    const fk = await listAll(A, 'status=all&kind=' + kq), fk1 = await listAll(A, 'status=all&kind=' + g.kind_pz);
    const wk = dq('SELECT id FROM scores WHERE kind_pz = ? AND kind_sub = ? ORDER BY updated_at DESC, rowid DESC', g.kind_pz, g.kind_sub).map(r => r.id);
    const wk1 = dq('SELECT id FROM scores WHERE kind_pz = ? ORDER BY updated_at DESC, rowid DESC', g.kind_pz).map(r => r.id);
    const fs1 = await listAll(A, 'status=all&src=mxl'), fo1 = await listAll(A, 'status=all&official=1'), fo0 = await listAll(A, 'status=all&official=0');
    const fw = await listAll(A, 'status=all&owner=' + encodeURIComponent(D.user.id)), fq = await listAll(A, 'status=all&q=' + encodeURIComponent('小谱'));
    const offId = d1("SELECT id FROM users WHERE phone = '00000000000'").id;
    const bk = await adm(A, 'GET', '/api/admin/scores?kind=nope'), bk2 = await adm(A, 'GET', '/api/admin/scores?kind=jita.'), bsrc = await adm(A, 'GET', '/api/admin/scores?src=zip');
    T(J(fk.got.map(x => x.id)) === J(wk) && wk.includes('song_kgtr0001') && J(fk1.got.map(x => x.id)) === J(wk1)
      && J(fs1.got.map(x => x.id)) === J(['song_qnew0001']) && fo1.got.length >= 2 && fo1.got.every(x => x.official === 1 && x.user_id === offId) && fo0.got.every(x => x.official === 0)
      && fo1.got.length + fo0.got.length === wall && fw.got.length > 100 && fw.got.every(x => x.user_id === D.user.id) && fq.got.length >= 8 && fq.got.every(x => x.author === '小谱')
      && bk.status === 400 && bk.json.code === 'bad_kind' && bk2.status === 400 && bsrc.status === 400,
      'L2 筛选：kind（一级 / 一级.二级）、src、official（1 / 0 互补）、owner、q（作者昵称也搜）；非法谱种 400 bad_kind、非法来源 400',
      J({ k: [fk.got.length, wk.length], k1: [fk1.got.length, wk1.length], src: fs1.got.map(x => x.id), off: [fo1.got.length, fo0.got.length, wall], own: fw.got.length, q: fq.got.length }));
    T(a50.kp === 0 || typeof a50.kp === 'number', 'L7 响应带 kind_pending', a50.kp);
  });

  /* ================= K2 卡片口径 ================= */
  await safe('K2', async () => {
    for (let i = 0; i < 60; i++) { if (d1('SELECT COUNT(*) AS n FROM scores WHERE kind_pz IS NULL').n === 0) break; await sleep(100); }
    const pub = (await req('GET', '/api/pub/scores')).json.scores || [];
    const bad = [];
    let n = 0;
    for (const c of pub) {
      const r = d1('SELECT kind_pz, kind_sub, kind_ovr, data = pub_data AS same FROM scores WHERE id = ?', c.id);
      if (!r || !r.same || r.kind_ovr) continue;
      n++;
      if (r.kind_pz !== c.pz || r.kind_sub !== c.sub) bad.push(c.id + ':' + r.kind_pz + '.' + r.kind_sub + '≠' + c.pz + '.' + c.sub);
    }
    T(n >= 20 && !bad.length, 'K2 已上架且无未发布修改的谱：缓存 kind_pz / kind_sub ＝谱库卡片 pz / sub（含启动后回填的曲库谱）', J({ n, bad: bad.slice(0, 5) }));
  });

  /* ================= V 私有草稿查看 ================= */
  await safe('V', async () => {
    const l0 = maxLogId();
    const g0 = await adm(A, 'GET', '/api/admin/scores/song_priv0001'), g1 = await adm(A, 'GET', '/api/admin/scores/song_priv0001?reason=x');
    const g2 = await adm(A, 'GET', '/api/admin/scores/song_priv0001?reason=' + encodeURIComponent('  核对举报内容  '));
    const v = logRows("id > ? AND action = 'view:score'", l0);
    T(g0.status === 400 && g0.json.code === 'need_reason' && /需要填写原因/.test(g0.json.error) && g1.status === 400 && g2.status === 200 && g2.json.score && g2.json.score.data && g2.json.score.data.measures
      && v.length === 1 && v[0].target === 'song_priv0001' && v[0].detail === '核对举报内容' && v[0].perm === 'content.review' && v[0].ok === 1 && !g0.body.includes('measures'),
      'V1 私有草稿：没原因 / 太短 → 400 need_reason（不出内容）；有原因 → 200 ＋ 一行 view:score（原因、权限点 content.review）', J({ g0: g0.body, v }));
    const sc = g2.json.score;
    T(['id', 'title', 'singer', 'author', 'status', 'review_note', 'updated_at', 'data', 'revision', 'rev_status', 'user_id', 'pub_at', 'sub_at', 'takedown', 'purge_at', 'kind', 'kind_ovr', 'src', 'official', 'mine'].every(k => k in sc),
      'V2 /api/admin/scores/:id：期 0 字段都在，只增 user_id / pub_at / sub_at / takedown / purge_at / kind / kind_ovr / src / official / mine', Object.keys(sc).join(','));
    const nd = await adm(A, 'GET', '/api/admin/scores/song_priv0001/diff'), yd = await adm(A, 'GET', '/api/admin/scores/song_priv0001/diff?reason=' + encodeURIComponent('看对比'));
    const tk0 = await adm(A, 'POST', '/api/admin/review-ticket', { id: 'song_priv0001' }), tk = await adm(A, 'POST', '/api/admin/review-ticket', { id: 'song_priv0001', reason: '预览私有稿' });
    const lt = logRows("id > ? AND target = 'song_priv0001' AND action IN ('view:score','review-ticket')", l0);
    const last2 = lt.slice(-2);
    T(nd.status === 400 && nd.json.code === 'need_reason' && yd.status === 200 && tk0.status === 400 && tk0.json.code === 'need_reason' && tk.status === 200 && /^https:\/\/zhipu\.puyouquan\.com\/\?review=song_priv0001&rt=/.test(tk.json.url || '')
      && last2.length === 2 && last2[0].action === 'view:score' && last2[1].action === 'review-ticket' && last2[0].req_id && last2[0].req_id === last2[1].req_id && last2[0].detail === '预览私有稿',
      'V3 /diff 与签预览令牌同样要原因；签令牌时 view:score 与 review-ticket 两行同一请求同一事务（同 req_id）', J({ nd: nd.status, tk0: tk0.body, lt: lt.map(x => [x.action, x.req_id, x.detail]) }));
    const l1 = maxLogId();
    const pg = await adm(A, 'GET', '/api/admin/scores/song_qnew0001'), th = await adm(A, 'GET', '/api/admin/scores/song_priv0001/thumb?reason=x');
    const tp = await adm(A, 'GET', '/api/admin/scores/song_qnew0001/thumb?v=1');
    T(pg.status === 200 && logRows("id > ? AND action = 'view:score'", l1).length === 0 && th.status === 404 && th.body === ''
      && tp.status === 200 && tp.headers['content-type'] === 'image/png' && tp.headers['x-content-type-options'] === 'nosniff' && /private, max-age=86400/.test(tp.headers['cache-control'] || '') && tp.buf.slice(0, 4).toString('hex') === '89504e47',
      'V4 待审的谱照常看、不记 view:score；草稿缩图：待审 200（存的 mime、nosniff、private 缓存），私有一律 404', J([pg.status, th.status, tp.status, tp.headers]));
  });

  /* ================= S 自操作 ================= */
  await safe('S', async () => {
    const l0 = maxLogId();
    const a = [await adm(A, 'POST', '/api/admin/scores/song_aself001/review', { action: 'approve' }),
      await adm(A, 'POST', '/api/admin/scores/song_aself001/takedown', { note: '自己下自己' }),
      await adm(A, 'POST', '/api/admin/scores/song_aself001/kind', { pz: 'jita', sub: 'tanchang' })];
    const bq = [await adm(B, 'POST', '/api/admin/scores/song_bself001/restore', {}),
      await adm(B, 'DELETE', '/api/admin/scores/song_bself001?reason=' + encodeURIComponent('自己删自己')),
      await adm(B, 'POST', '/api/admin/scores/bulk', { ids: ['song_qnew0001', 'song_bself001'], act: 'reject', note: '批量含本人' })];
    const all = a.concat(bq);
    const deny = logRows("id > ? AND ok = 0 AND action = 'deny'", l0);
    const okRows = logRows("id > ? AND ok = 1 AND admin_id IN (?, ?)", l0, A.user.id, B.user.id);
    T(all.every(r => r.status === 403 && r.json.code === 'self_op' && r.json.error === '不能处理自己的曲谱（请由另一位管理员处理）') && bq[2].json.index === 1 && bq[2].json.id === 'song_bself001',
      'S1 本人的谱：审核 / 下架 / 改谱种 / 恢复 / 删除 / 批量（含任一本人的谱）→ 403 self_op（批量附 index / id）', J(all.map(r => r.body)));
    T(deny.length === 6 && deny.every(x => /^403 不能处理自己的曲谱/.test(x.detail) && x.perm) && J(deny.map(x => x.perm)) === J(['content.review', 'content.takedown', 'content.takedown', 'content.takedown', 'content.delete', 'content.takedown'])
      && okRows.length === 0 && row('song_aself001').status === 'pending' && row('song_bself001').status === 'pending' && row('song_qnew0001').status === 'pending',
      'S2 每次都记被拒审计（ok=0，带权限点）；业务一行没动（批量里的他人谱也没被驳回）', J({ deny: deny.map(x => [x.admin_id === A.user.id ? 'A' : 'B', x.perm, x.detail]), okRows: okRows.length }));
    const v = await adm(A, 'GET', '/api/admin/scores/song_aself001'), t = await adm(A, 'POST', '/api/admin/review-ticket', { id: 'song_aself001' });
    T(v.status === 200 && t.status === 200, 'S3 不禁止：看自己的谱、签预览令牌', J([v.status, t.status]));
  });

  /* ================= D 对比与历史 ================= */
  await safe('D', async () => {
    const r = await adm(A, 'GET', '/api/admin/scores/song_qrev0001/diff');
    const j = r.json;
    T(r.status === 200 && j.type === 'revision' && j.cur && j.pub && j.cur.title === '更新审核谱·改' && j.pub.title === '更新审核谱' && j.cur.notes === 15 && j.pub.notes === 14
      && j.cur.measures === 4 && j.cur.rows === 1 && j.cur.meter === '4/4' && j.cur.key === 'C' && j.cur.tempo === 90 && j.cur.kind && j.cur.typeLabel
      && j.changed.includes('title') && j.changed.includes('notes') && !j.changed.includes('measures') && !j.changed.includes('key') && j.danger === '' && j.resubmit === null,
      'D1 更新审核对比：元数据逐项（草稿列 vs 上架快照列）、谱面数量（小节 / 谱行 / 音符），changed 只列不同的键', r.body);
    const n = await adm(A, 'GET', '/api/admin/scores/song_qnew0001/diff');
    T(n.status === 200 && n.json.type === 'new' && n.json.pub === null && J(n.json.changed) === J([]) && J(n.json.src) === J({ via: 'mxl', sw: 'MuseScore 4.4.2' }) && n.json.cur.notes === 14,
      'D2 新发布只给 cur；src＝song.src 规整（via / sw）', n.body);
    const p = await adm(A, 'GET', '/api/admin/scores/song_pub00001/diff');
    T(p.status === 200 && p.json.pub && p.json.cur.rows === 2 && p.json.cur.notes === 14 + 16 && J(p.json.changed) === J([]), 'D3 已上架无修改：cur 与 pub 相同（六线谱列也计音符）', p.body.slice(0, 300));
    await req('POST', '/api/report', { cookie: E.cookie, body: { score_id: 'song_plat0001', reason: 'wrong', note: '第3小节错音' } });
    await req('POST', '/api/report', { body: { score_id: 'song_plat0001', reason: 'copyright', note: '' } });
    const h = await adm(A, 'GET', '/api/admin/scores/song_plat0001/history');
    const hj = h.json;
    T(h.status === 200 && hj.logs.length >= 2 && hj.logs.some(l => l.action === 'content:takedown' && l.admin === d1('SELECT nickname FROM users WHERE id = ?', A.user.id).nickname)
      && hj.logs.some(l => l.action === 'approve') && hj.logs.every(l => typeof l.at === 'number' && l.via) && hj.logs[0].at >= hj.logs[hj.logs.length - 1].at
      && hj.reports.length === 2 && hj.reports.some(x => x.reason === 'wrong' && x.note === '第3小节错音' && x.status === 'open')
      && hj.reports.every(x => !('who' in x) && !('user_id' in x)) && !h.body.includes(E.user.id),
      'D4 /history：审计新到旧（操作人昵称）、举报全列但不出举报人身份', h.body.slice(0, 400));
    const L = await adm(A, 'GET', '/api/admin/scores?status=queue&type=resubmit');
    T((L.json.items[0] || {}).reports === 2, 'D5 列表 reports＝未处理举报条数', J(L.json.items[0]));
  });

  /* ================= B 批量 ================= */
  await safe('B', async () => {
    const d = sdb(), t = nowS(), sd = J(song('批量'));
    const ins = d.prepare("INSERT INTO scores(id,user_id,title,status,data,updated_at,created_at,sub_at) VALUES(?,?,?,'pending',?,?,?,?)");
    const bids = []; for (let i = 0; i < 60; i++) { const id = 'bulk' + String(i).padStart(4, '0') + 'xx'; ins.run(id, C.user.id, '批量' + i, sd, t - 100 + i, t - 100, t - 50 + i); bids.push(id); }
    d.close();
    const st0 = () => dq("SELECT status FROM scores WHERE id LIKE 'bulk%' ORDER BY id").map(r => r.status).join(',');
    /* B3 第 37 首状态不对（已上架、没有更新审核）→ 409，全部回滚 */
    const s0 = st0(), m0 = msgCount(C.user.id), l0 = maxLogId();
    const set3 = bids.slice(0, 36).concat(['song_upub0001'], bids.slice(36, 49));
    const r3 = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: set3, act: 'reject', note: '同一原因' });
    T(set3.length === 50 && r3.status === 409 && r3.json.code === 'bulk_item' && r3.json.index === 36 && r3.json.id === 'song_upub0001' && /第 37 首《谱种覆盖谱》当前是「已上架」，不能驳回；本次批量未执行任何操作/.test(r3.json.error)
      && st0() === s0 && msgCount(C.user.id) === m0 && logRows('id > ? AND ok = 1', l0).length === 0,
      'B3 第 37 首状态不对 → 409 bulk_item（哪一首、为什么）且 50 首状态 / 站内信 / 审计全部不变', r3.body);
    const r1 = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: bids.slice(0, 50), act: 'reject', note: '批量驳回原因' });
    const rows = logRows("id > ? AND action = 'reject' AND ok = 1", l0);
    T(r1.status === 200 && r1.json.ok && r1.json.act === 'reject' && r1.json.n === 50 && r1.json.items.length === 50 && r1.json.items.every(x => x.status === 'rejected')
      && dq("SELECT COUNT(*) AS n FROM scores WHERE id IN (" + bids.slice(0, 50).map(() => '?').join(',') + ") AND status = 'rejected' AND review_note = '批量驳回原因'", ...bids.slice(0, 50))[0].n === 50
      && msgCount(C.user.id) === m0 + 50 && rows.length === 50 && rows.every(x => x.req_id === r1.json.req_id && /^[A-Za-z0-9_-]{12}$/.test(x.req_id) && / · 批量 50 首$/.test(x.detail) && x.perm === 'content.takedown'),
      'B1 / B4 批量驳回 50 首：一个事务、逐条站内信、50 行审计共享本次 req_id、detail 带「批量 50 首」', J({ s: r1.status, n: rows.length, rid: r1.json.req_id }));
    const r2 = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: bids.slice(0, 51), act: 'reject', note: 'x' });
    const dup = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: [bids[50], bids[50]], act: 'reject', note: 'x' });
    const badAct = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: [bids[50]], act: 'approve', note: 'x' });
    const noNote = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: [bids[50]], act: 'reject', note: ' ' });
    const badId = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: ['a b'], act: 'reject', note: 'x' });
    const miss = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: [bids[50], 'song_nope0001'], act: 'reject', note: 'x' });
    T(r2.status === 400 && r2.json.code === 'too_many' && dup.status === 400 && badAct.status === 400 && noNote.status === 400 && badId.status === 400
      && miss.status === 409 && miss.json.code === 'bulk_item' && miss.json.index === 1 && /不存在/.test(miss.json.error) && row(bids[50]).status === 'pending',
      'B2 51 首 → 400 too_many；重复 / 非法 id / 非法动作 / 空原因 → 400；不存在的 → 409 bulk_item（前面的也回滚）', J([r2.body, miss.body]));
    const tk = await adm(A, 'POST', '/api/admin/scores/bulk', { ids: [bids[50], bids[51], 'song_pub00001'], act: 'takedown', note: '批量下架原因' });
    T(tk.status === 200 && tk.json.items.every(x => x.status === 'private') && row('song_pub00001').takedown_by === 'platform' && row(bids[50]).takedown_note === '批量下架原因'
      && logRows("action = 'content:takedown' AND req_id = ?", tk.json.req_id).length === 3, 'B6 批量下架（待审 ＋ 已上架混合）：逐条平台下架、审计共享 req_id', tk.body);
  });

  /* ================= C 兑换码 ================= */
  await safe('C', async () => {
    const g1 = await adm(A, 'POST', '/api/admin/codes', { kind: 'vip', days: 30, count: 3 });
    const g2 = await adm(A, 'POST', '/api/admin/codes', { kind: 'pack_kaobian', days: 0, count: 2 });
    const c3 = await cli('gen-codes', '2', 'vip', '7');
    const used = g1.json.codes[0];
    const rd = await req('POST', '/api/redeem', { cookie: E.cookie, body: { code: used } });
    const all = await adm(A, 'GET', '/api/admin/codes');
    const want = dq('SELECT code FROM redeem_codes ORDER BY created_at DESC, rowid DESC LIMIT 100').map(r => r.code);
    const u1 = all.json.codes.find(x => x.code === used) || {}, un = all.json.codes.find(x => x.code === g1.json.codes[1]) || {};
    T(g1.status === 200 && g1.json.codes.length === 3 && g2.json.codes.length === 2 && /已生成 2 个兑换码/.test(c3.out) && rd.json.ok
      && J(all.json.codes.map(x => x.code)) === J(want) && all.json.next === null && u1.used_nick === '谱友E' && u1.used_by === E.user.id && un.used_nick === null
      && ['code', 'kind', 'days', 'created_at', 'used_by', 'used_at', 'used_nick'].every(k => k in u1),
      'C1 不带参数＝期 0 同序同量（≤100 条），只多 next 与 used_nick（使用人昵称）', J({ n: all.json.codes.length, next: all.json.next, u1 }));
    const su = await adm(A, 'GET', '/api/admin/codes?state=used'), sn = await adm(A, 'GET', '/api/admin/codes?state=unused'), sk = await adm(A, 'GET', '/api/admin/codes?kind=pack_kaobian');
    T(su.json.codes.length === 1 && su.json.codes[0].code === used && sn.json.codes.every(x => !x.used_by) && sn.json.codes.length === 6 && sk.json.codes.length === 2 && sk.json.codes.every(x => x.kind === 'pack_kaobian'),
      'C2 state（已用 / 未用）与 kind 筛选', J([su.json.codes.length, sn.json.codes.length, sk.json.codes.length]));
    const d = sdb(), t = 1700000000, ins = d.prepare("INSERT INTO redeem_codes(code,kind,days,created_at) VALUES(?, 'vip', 0, ?)");
    for (let i = 0; i < 120; i++) ins.run('PYQ-TEST-' + String(i).padStart(4, '0') + '-ZZZZ', t + Math.floor(i / 10)); d.close();
    const p100 = await adm(A, 'GET', '/api/admin/codes');
    const w100 = dq('SELECT code FROM redeem_codes ORDER BY created_at DESC, rowid DESC LIMIT 100').map(r => r.code);
    const walk = []; let cur = '', pages = 0;
    do { const r = await adm(A, 'GET', '/api/admin/codes?limit=13' + (cur ? '&cursor=' + encodeURIComponent(cur) : '')); walk.push(...r.json.codes.map(x => x.code)); cur = r.json.next; pages++; } while (cur && pages < 50);
    const wall = dq('SELECT code FROM redeem_codes ORDER BY created_at DESC, rowid DESC').map(r => r.code);
    T(p100.json.codes.length === 100 && J(p100.json.codes.map(x => x.code)) === J(w100) && typeof p100.json.next === 'string' && J(walk) === J(wall),
      'C3 超过 100 条：首页 100 条＋next；limit=13 走 cursor 拿全、无重无漏（同秒十条并列）', J({ n: p100.json.codes.length, walk: walk.length, wall: wall.length }));
    const b1 = await adm(A, 'GET', '/api/admin/codes?state=x'), b2 = await adm(A, 'GET', '/api/admin/codes?kind=VIP!'), b3 = await adm(A, 'GET', '/api/admin/codes?cursor=1');
    const srcS = fs.readFileSync(path.join(API, 'server.js'), 'utf8'), srcA = fs.readFileSync(path.join(API, 'admin.js'), 'utf8'), srcD = fs.readFileSync(path.join(API, 'db.js'), 'utf8');
    T(b1.status === 400 && b2.status === 400 && b3.status === 400 && /genRedeemCodes\(/.test(srcS) && /genRedeemCodes\(/.test(srcA) && /function genRedeemCodes\(/.test(srcD)
      && !/ABCDEFGHJKLMNPQRSTUVWXYZ23456789/.test(srcS + srcA) && logRows("action = 'cli:gen-codes'").length >= 1 && logRows("action = 'codes'").length >= 2,
      'C4 非法 state / kind / cursor → 400；CLI gen-codes 与接口共用 db.js genRedeemCodes（两处不再各写一份字母表），审计照旧', J([b1.status, b2.status, b3.status]));
  });

  /* ================= G meta 与模板 ================= */
  await safe('G', async () => {
    const m = await adm(A, 'GET', '/api/admin/meta'), j = m.json;
    const html = fs.readFileSync(path.join(API, '..', 'muse-tab', 'site', 'admin.html'), 'utf8');
    const rej = JSON.parse((/var REJECTS=(\[[^\]]*\]);/.exec(html) || [])[1].replace(/'/g, '"'));
    const wantPz = KIND.PZ.map(p => ({ id: p.id, name: p.name, subs: p.subs.map(x => ({ id: x.id, name: x.name })) }));
    T(m.status === 200 && J(j.pz) === J(wantPz) && J(Object.keys(j.src)) === J(['mxl', 'midi', 'gp', 'arr', 'lib', 'native']) && J(j.tpl.reject) === J(rej) && j.tpl.return.length === 4
      && J(j.limits) === J({ bulk: 50, page: 200, purge_days: 30, reason_min: 2, reason_max: 100, note_max: 200 }) && j.me === A.user.id
      && j.counts.queue === d1("SELECT COUNT(*) AS n FROM scores WHERE status = 'pending' OR (status = 'published' AND rev_status = 'pending')").n
      && j.counts.platform === d1("SELECT COUNT(*) AS n FROM scores WHERE takedown_by = 'platform' AND status = 'private' AND purge_at IS NULL").n
      && j.counts.recycle === d1('SELECT COUNT(*) AS n FROM scores WHERE purge_at IS NOT NULL').n && typeof j.kind_pending === 'number',
      'G1 meta：谱种表＝KIND.PZ、来源名、缺省驳回模板＝旧页 REJECTS 五条原文、退回模板四条、限额、计数、me', m.body.slice(0, 300));
    const l0 = maxLogId();
    const bad = [await adm(A, 'PUT', '/api/admin/settings/reject_tpl', { v: ['a'] }), await adm(A, 'PUT', '/api/admin/settings/reject_tpl', { v: Array.from({ length: 11 }, (_, i) => '模板' + i) }),
      await adm(A, 'PUT', '/api/admin/settings/reject_tpl', { v: ['含控制\u0007字符'] }), await adm(A, 'PUT', '/api/admin/settings/reject_tpl', { v: [] }), await adm(A, 'PUT', '/api/admin/settings/reject_tpl', { v: 'abc' })];
    const nf = [await adm(A, 'PUT', '/api/admin/settings/kind_ver', { v: ['ab'] }), await adm(A, 'PUT', '/api/admin/settings/nope', { v: ['ab'] })];
    const ok = await adm(A, 'PUT', '/api/admin/settings/reject_tpl', { v: [' 谱面错误较多 ', '谱面错误较多', '与谱库重复'] });
    const m2 = await adm(A, 'GET', '/api/admin/meta'), lg = logRows("id > ? AND action = 'sys:setting'", l0);
    T(bad.every(r => r.status === 400) && nf.every(r => r.status === 404) && ok.status === 200 && J(ok.json) === J({ ok: true, k: 'reject_tpl', v: ['谱面错误较多', '与谱库重复'] })
      && J(m2.json.tpl.reject) === J(['谱面错误较多', '与谱库重复']) && lg.length === 1 && lg[0].target === 'reject_tpl' && lg[0].detail === '2 条' && lg[0].perm === 'sys.config'
      && J(JSON.parse(d1("SELECT v FROM admin_settings WHERE k = 'reject_tpl'").v)) === J(['谱面错误较多', '与谱库重复']),
      'G2 PUT settings：1–10 条、每条 2–60 字无控制字符、去空白去重后存 JSON；只认 reject_tpl / return_tpl（kind_ver 等 404）；审计 sys:setting', J([bad.map(r => r.status), nf.map(r => r.status), ok.body, lg]));
  });

  /* ================= U 公开端谱种覆盖 ================= */
  await safe('U', async () => {
    const cards = async () => ((await req('GET', '/api/pub/scores')).json.scores || []);
    const before = await cards(), c0 = before.find(x => x.id === 'song_upub0001');
    const p2 = KIND.PZ.find(p => p.id !== c0.pz && !(c0.also || []).some(a => a.split('.')[0] === p.id)) || KIND.PZ[KIND.PZ.length - 1];
    const ov = { pz: p2.id, sub: p2.subs[0].id };
    const l0 = maxLogId();
    const r = await adm(A, 'POST', '/api/admin/scores/song_upub0001/kind', ov);
    const after = await cards(), c1 = after.find(x => x.id === 'song_upub0001');
    const others = (a, b) => a.filter(x => x.id !== 'song_upub0001').map(J).join('\n') === b.filter(x => x.id !== 'song_upub0001').map(J).join('\n');
    const lg = logRows("id > ? AND action = 'content:kind'", l0)[0] || {};
    T(r.status === 200 && J(r.json) === J({ ok: true, kind: ov, kind_ovr: 1 }) && c1.pz === ov.pz && c1.sub === ov.sub && J(c1.also) === J((c0.also || []).filter(a => a.split('.')[0] !== ov.pz))
      && c1.typeLabel === c0.typeLabel && c1.type === c0.type && c1.inst === c0.inst && J(c1.fx) === J(c0.fx) && others(before, after)
      && lg.detail === c0.pz + '.' + c0.sub + ' → ' + ov.pz + '.' + ov.sub + '（覆盖）' && lg.perm === 'content.takedown',
      'U1 谱种覆盖：卡片 pz / sub 换成覆盖值、also 去重；谱名 / type / inst / fx 不动；其余卡片逐字节不变；审计「旧 → 新（覆盖）」', J({ c0: [c0.pz, c0.sub, c0.also], c1: [c1.pz, c1.sub, c1.also], lg: lg.detail }));
    const fz = (await req('GET', '/api/pub/scores?pz=' + ov.pz)).json.scores || [], fo = (await req('GET', '/api/pub/scores?pz=' + c0.pz)).json.scores || [];
    const cats = (await req('GET', '/api/pub/cats?q=' + encodeURIComponent('谱种覆盖谱'))).json;
    await req('PUT', '/api/favorites/song_upub0001', { cookie: E.cookie });
    const fav = ((await req('GET', '/api/favorites', { cookie: E.cookie })).json.cards || []).find(x => x.id === 'song_upub0001') || {};
    T(fz.some(x => x.id === 'song_upub0001') && !fo.some(x => x.id === 'song_upub0001') && fav.pz === ov.pz
      && cats.pz && cats.pz[ov.pz].n === 1 && cats.pz[ov.pz].sub[ov.sub] === 1 && cats.pz[c0.pz].n === 0,
      'U2 ?pz= 筛选跟着覆盖走（新谱种里有、原谱种里没有）；收藏卡片与关键词计数同样生效', J({ fz: fz.length, fo: fo.length, fav: fav.pz }));
    await put(C, 'song_upub0001', song('谱种覆盖谱', { src: { via: 'gp' } }), '谱种覆盖谱');
    const k1 = row('song_upub0001');
    T(k1.kind_pz === ov.pz && k1.kind_sub === ov.sub && k1.src_kind === 'gp' && JSON.parse(k1.kind_ovr).pz === ov.pz, 'U3 作者再保存：谱种仍取覆盖、只更新来源', J([k1.kind_pz, k1.src_kind, k1.kind_ovr]));
    const cl = await adm(A, 'POST', '/api/admin/scores/song_upub0001/kind', { clear: true });
    const back = (await cards()).find(x => x.id === 'song_upub0001'), strip = c => { const o = { ...c }; delete o.favs; return J(o); };
    const k2 = row('song_upub0001');
    T(cl.status === 200 && cl.json.kind_ovr === 0 && k2.kind_ovr === null && k2.kind_pz + '.' + k2.kind_sub === expKind(song('谱种覆盖谱', { src: { via: 'gp' } })) && strip(back) === strip(c0),
      'U4 清除覆盖：按草稿现场重算、卡片复原（与覆盖前逐字节相同，收藏数除外）', J({ cl: cl.json, back: [back.pz, back.sub] }));
    const lb = d1("SELECT id FROM scores WHERE id LIKE 'lib-%' AND status = 'published' LIMIT 1").id;
    const x1 = await adm(A, 'POST', '/api/admin/scores/' + lb + '/kind', ov), x2 = await adm(A, 'POST', '/api/admin/scores/song_upub0001/kind', { pz: 'jita' }), x3 = await adm(A, 'POST', '/api/admin/scores/song_upub0001/kind', { pz: 'jita', sub: 'erge' });
    T(x1.status === 409 && x1.json.code === 'bad_state' && /官方曲库谱的谱种只在仓库改/.test(x1.json.error) && x2.status === 400 && x2.json.code === 'bad_kind' && x3.status === 400,
      'U5 官方曲库谱不许覆盖（409）；谱种缺二级 / 不在表里 → 400 bad_kind', J([x1.body, x2.body, x3.body]));
  });

  /* ================= P 越权矩阵与权限点标注 ================= */
  await safe('P', async () => {
    const R = [['GET', '/api/admin/meta', 'content.view'], ['GET', '/api/admin/scores', 'content.view'], ['GET', '/api/admin/scores/song_qnew0001', 'content.view'],
      ['GET', '/api/admin/scores/song_qnew0001/diff', 'content.view'], ['GET', '/api/admin/scores/song_qnew0001/history', 'content.view'], ['GET', '/api/admin/scores/song_qnew0001/thumb', 'content.view'],
      ['POST', '/api/admin/scores/song_qnew0001/review', 'content.review', { action: 'approve' }], ['POST', '/api/admin/scores/song_qnew0001/takedown', 'content.takedown', { note: 'x' }],
      ['POST', '/api/admin/scores/song_qnew0001/restore', 'content.takedown', {}], ['POST', '/api/admin/scores/song_qnew0001/kind', 'content.takedown', { pz: 'jita', sub: 'tanchang' }],
      ['DELETE', '/api/admin/scores/song_qnew0001?reason=xx', 'content.delete'], ['POST', '/api/admin/scores/bulk', 'content.takedown', { ids: ['song_qnew0001'], act: 'reject', note: 'x' }],
      ['POST', '/api/admin/review-ticket', 'content.review', { id: 'song_qnew0001' }], ['PUT', '/api/admin/settings/reject_tpl', 'sys.config', { v: ['abc'] }],
      ['GET', '/api/admin/codes', 'ops.codes'], ['POST', '/api/admin/codes', 'ops.codes', { kind: 'vip', count: 1 }]];
    const l0 = maxLogId(), out = {};
    for (const [who, U] of [['user', E], ['creator', C]]) out[who] = [];
    for (const [meth, p, , body] of R) {
      for (const [who, U] of [['user', E], ['creator', C]]) { const r = await req(meth, p, { ...ADMH, cookie: U.cookie, body, ct: meth === 'GET' ? undefined : 'application/json' }); out[who].push(r.status + (r.json.error === '需要平台管理员权限' ? '' : '!')); }
    }
    const anon = [], host = [], plain = [];
    for (const [meth, p, , body] of R) {
      anon.push((await req(meth, p, { ...ADMH, body, ct: meth === 'GET' ? undefined : 'application/json' })).status);
      host.push((await req(meth, p, { cookie: Z.cookie, host: 'zhipu.puyouquan.com', body, ct: meth === 'GET' ? undefined : 'application/json' })).status);
      if (meth !== 'GET') plain.push((await req(meth, p, { ...ADMH, cookie: Z.cookie, ct: 'text/plain', body: J(body || {}) })).status);
    }
    T(out.user.every(s => s === '403') && out.creator.every(s => s === '403') && anon.every(s => s === 401) && host.every(s => s === 403) && plain.every(s => s === 415)
      && row('song_qnew0001').status === 'pending' && row('song_qnew0001').purge_at === null,
      'P1 越权矩阵：普通用户 / 创作者 × 16 条新增与改动的后台路由 → 403；未登录 401；非 www Host 403；text/plain 写 415；一条也没生效', J({ out, anon, host, plain }));
    const dc = logRows("id > ? AND ok = 0 AND admin_id = ?", l0, C.user.id), dz = logRows("id > ? AND ok = 0 AND admin_id = ?", l0, Z.user.id);
    T(dc.length === 5 && J(dc.map(x => x.perm)) === J(R.slice(0, 5).map(x => x[2])) && dc.every(x => /^[A-Za-z0-9_-]{12}$/.test(x.req_id || '')) && dz.length === 5 && dz.every(x => x.perm === null),
      'P1b 被拒行 ok=0：路由内被拒的带该路由权限点与 req_id；被闸拒掉的（Host / Content-Type）perm 为空；每人 60 秒至多 5 行', J({ dc: dc.map(x => x.perm), dz: dz.map(x => x.perm) }));
    /* P2 静态：server.js 每条 /api/admin 路由的第 5 个元素是方案 §5.4 的权限点 */
    const PERMS = ['overview.view', 'content.view', 'content.review', 'content.takedown', 'content.delete', 'report.handle', 'ticket.handle', 'library.manage', 'library.refresh', 'feature.manage',
      'user.view', 'user.sanction', 'user.role', 'ent.grant', 'user.erase', 'ops.bcast', 'ops.codes', 'ops.message', 'ops.course', 'trade.view', 'quality.view', 'sys.view', 'sys.audit', 'sys.config', 'staff.manage'];
    const lines = fs.readFileSync(path.join(API, 'server.js'), 'utf8').split('\n'), found = [], miss = [];
    lines.forEach((ln, i) => {
      const m = /^ {2}\['(GET|POST|PUT|DELETE|PATCH)', (\/\^\\\/api\\\/admin\S*\/), /.exec(ln);
      if (!m) return;
      let j = i; while (!(lines[j].trimEnd().endsWith('],') && (j === i || lines[j].startsWith('  }')))) j++;
      const pm = /\}, '([a-z]+\.[a-z]+)'\],$/.exec(lines[j].trimEnd());
      if (pm && PERMS.includes(pm[1])) found.push(m[1] + ' ' + m[2] + ' ' + pm[1]); else miss.push(m[1] + ' ' + m[2]);
    });
    T(found.length >= 40 && !miss.length, 'P2 静态：每条 /api/admin 路由（期 0 的 29 条 ＋ 期 1a 新增 11 条，共 ' + found.length + ' 条）都标了权限点、取值在方案 §5.4 集合内', J({ n: found.length, miss }));
  });

  /* ================= A 审计 perm / req_id 与回滚 ================= */
  await safe('A', async () => {
    const W = ['approve', 'reject', 'unpublish', 'content:return', 'content:takedown', 'content:restore', 'content:delete', 'content:kind', 'view:score', 'review-ticket', 'sys:setting', 'codes'];
    const rows = logRows("via = 'http' AND ok = 1 AND action IN (" + W.map(() => '?').join(',') + ')', ...W);
    const acts = new Set(rows.map(r => r.action));
    T(W.every(a => acts.has(a)) && rows.every(r => r.perm && /^[A-Za-z0-9_-]{12}$/.test(r.req_id || '')), 'A1 每种写接口的审计行都带 perm 与 req_id（12 位 base64url）', J({ miss: W.filter(a => !acts.has(a)), bad: rows.filter(r => !r.perm || !r.req_id).slice(0, 3) }));
    const d = sdb(); d.exec("CREATE TRIGGER trg_1a_fail BEFORE INSERT ON admin_logs WHEN NEW.action IN ('content:takedown', 'view:score') BEGIN SELECT RAISE(ABORT, 'audit-fail'); END;"); d.close();
    const m0 = msgCount(D.user.id);
    const r = await adm(A, 'POST', '/api/admin/scores/song_ret00002/takedown', { note: '审计写失败' });
    const g = await adm(A, 'GET', '/api/admin/scores/song_priv0001?reason=' + encodeURIComponent('审计会失败'));
    const d2 = sdb(); d2.exec('DROP TRIGGER trg_1a_fail'); d2.close();
    T(r.status === 500 && row('song_ret00002').status === 'published' && row('song_ret00002').takedown_by === '' && msgCount(D.user.id) === m0 && g.status === 500 && !g.body.includes('measures'),
      'A2 审计写失败 → 500：下架整体回滚（状态、下架列、站内信都没写）；私有草稿查看不返回内容', J([r.status, g.status, g.body.slice(0, 80)]));
  });

  /* ================= X 审核修（第 1 轮） ================= */
  await safe('X', async () => {
    const dl = id => req('DELETE', '/api/scores/' + id, { cookie: C.cookie });
    for (const id of ['song_xlck0001', 'song_xdel0001', 'song_xtkd0001', 'song_xulk0001']) { await put(C, id, song('重传' + id), '重传' + id); await pubOf(C, id); await approve(id); }
    dx("UPDATE scores SET created_at = created_at - 1000 WHERE id IN ('song_xlck0001', 'song_xdel0001', 'song_xtkd0001', 'song_xulk0001')");   /* 真实流程里谱早于审核与处置 */
    /* F2 / SEC-1 / D3：锁定的谱作者删掉云端行、同一 id 重传 */
    const t1 = await adm(A, 'POST', '/api/admin/scores/song_xlck0001/takedown', { note: '版权投诉成立X', lock: true });
    const p0 = await pubOf(C, 'song_xlck0001'), d0 = await dl('song_xlck0001');
    const u0 = await put(C, 'song_xlck0001', song('重传song_xlck0001'), '重传song_xlck0001');
    const p1 = await pubOf(C, 'song_xlck0001');
    T(t1.status === 200 && p0.status === 403 && p0.json.code === 'locked' && d0.status === 200 && u0.json.saved && p1.status === 403 && p1.json.code === 'locked' && row('song_xlck0001').status === 'private',
      'X1 锁定的谱：作者删掉云端行、以同一 id 重传后再发布 → 仍 403 locked（按该 id 的审计判，审核修 F2）', J([p0.json.code, d0.status, p1.status, p1.json.code]));
    const t2 = await adm(A, 'DELETE', '/api/admin/scores/song_xdel0001?reason=' + encodeURIComponent('侵权平台删除'));
    const d1x = await dl('song_xdel0001'); await put(C, 'song_xdel0001', song('重传song_xdel0001'), '重传song_xdel0001');
    const p2 = await pubOf(C, 'song_xdel0001');
    dx("UPDATE admin_logs SET created_at = created_at - 31 * 86400 WHERE target = 'song_xdel0001'");   /* 整段处置史挪到 31 天前＝已过清除日（顺序不变） */
    const p3 = await pubOf(C, 'song_xdel0001');
    const qd = await adm(A, 'GET', '/api/admin/scores?status=queue&type=resubmit');
    const itd = (qd.json.items || []).find(x => x.id === 'song_xdel0001') || {};
    T(t2.status === 200 && d1x.status === 200 && p2.status === 403 && p2.json.code === 'deleted' && p3.status === 200 && p3.json.status === 'pending'
      && itd.type === 'resubmit' && itd.resubmit && itd.resubmit.purged === 1 && itd.resubmit.note === '侵权平台删除',
      'X2 平台删除（回收站）的谱删掉再重传：清除日之前发布 → 403 deleted；过了清除日 → 进待审，队列标「重提」、purged=1、原删除原因（去掉标题与清除日）', J([p2.json.code, p3.status, itd.resubmit]));
    await adm(A, 'POST', '/api/admin/scores/song_xtkd0001/takedown', { note: '谱面与原曲不符X' });
    await dl('song_xtkd0001'); await put(C, 'song_xtkd0001', song('重传song_xtkd0001'), '重传song_xtkd0001');
    const p4 = await pubOf(C, 'song_xtkd0001');
    const qa = await adm(A, 'GET', '/api/admin/scores?status=queue'), qn = await adm(A, 'GET', '/api/admin/scores?status=queue&type=new'), qr = await adm(A, 'GET', '/api/admin/scores?status=queue&type=resubmit');
    const itk = (qa.json.items || []).find(x => x.id === 'song_xtkd0001') || {};
    const df = await adm(A, 'GET', '/api/admin/scores/song_xtkd0001/diff');
    T(p4.status === 200 && p4.json.status === 'pending' && itk.type === 'resubmit' && itk.resubmit && J(itk.resubmit) === J({ note: '谱面与原曲不符X', at: itk.resubmit.at, purged: 0 }) && itk.takedown === null
      && !(qn.json.items || []).some(x => x.id === 'song_xtkd0001') && (qr.json.items || []).some(x => x.id === 'song_xtkd0001') && df.json.type === 'resubmit' && df.json.resubmit && df.json.resubmit.note === '谱面与原曲不符X',
      'X3 平台下架（不锁）的谱删掉再重传、发布 → 进待审；队列与 /diff 都标「重提」带原下架原因；type=new / resubmit 筛选同口径', J({ itk: itk.resubmit, diff: df.json.resubmit }));
    await approve('song_xtkd0001'); await req('POST', '/api/scores/song_xtkd0001/unpublish', { cookie: C.cookie, body: {} }); await pubOf(C, 'song_xtkd0001');
    const q2 = await adm(A, 'GET', '/api/admin/scores?status=queue&type=new');
    T((q2.json.items || []).some(x => x.id === 'song_xtkd0001'), 'X4 重提审核通过后，作者再下架再发布不再算「重提」', J((q2.json.items || []).map(x => x.id)));
    await adm(A, 'POST', '/api/admin/scores/song_xulk0001/takedown', { note: '版权投诉成立Y', lock: true });
    dx("UPDATE scores SET takedown_lock = 0, takedown_by = '', takedown_note = '' WHERE id = 'song_xulk0001'");
    const p5 = await pubOf(C, 'song_xulk0001');
    T(p5.status === 200 && p5.json.status === 'pending', 'X5 行一直在（没被作者删）时以行为准：人工在库里解锁后作者可再发布（审计只用来判删掉重建的行）', p5.body);
    /* SEC-2：令牌签发后谱变私有 */
    await put(C, 'song_xrt00001', song('令牌后撤回'), '令牌后撤回'); await pubOf(C, 'song_xrt00001');
    const tk = await adm(A, 'POST', '/api/admin/review-ticket', { id: 'song_xrt00001' });
    const rt = (/rt=([A-Za-z0-9_-]+)/.exec(tk.json.url || '') || [])[1] || '';
    const r0 = await req('GET', '/api/review/scores/song_xrt00001?rt=' + rt, { cookie: A.cookie });
    await req('POST', '/api/scores/song_xrt00001/unpublish', { cookie: C.cookie, body: {} });
    const lv = maxLogId();
    const r1 = await req('GET', '/api/review/scores/song_xrt00001?rt=' + rt, { cookie: A.cookie });
    const nv = logRows("id > ? AND action = 'view:score'", lv).length;
    await adm(A, 'GET', '/api/admin/scores/song_xrt00001?reason=' + encodeURIComponent('核实撤回的草稿'));
    const r2 = await req('GET', '/api/review/scores/song_xrt00001?rt=' + rt, { cookie: A.cookie });
    T(tk.status === 200 && r0.status === 200 && r1.status === 403 && /需填写原因/.test(r1.json.error || '') && !r1.body.includes('measures') && nv === 0 && r2.status === 200 && r2.json.score && r2.json.score.status === 'private',
      'X6 预览令牌签发后谱变私有：剩下的读取次数不能绕过原因 → 403（不出内容、不消耗次数）；签发后为它填过原因（view:score）再读 → 200（审核修 SEC-2）', J([r0.status, r1.status, r1.json.error, nv, r2.status]));
    /* SEC-4：带原因的 GET 要 Sec-Fetch-Site: same-origin 或 X-PYQ-Admin */
    const lp = maxLogId();
    const g0 = await req('GET', '/api/admin/scores/song_priv0001?reason=' + encodeURIComponent('跨站伪造的原因'), { host: 'www.puyouquan.com', cookie: A.cookie });
    const g1 = await req('GET', '/api/admin/scores/song_priv0001/diff?reason=' + encodeURIComponent('跨站伪造的原因'), { host: 'www.puyouquan.com', cookie: A.cookie });
    const g2 = await req('GET', '/api/admin/scores/song_priv0001?reason=' + encodeURIComponent('新后台的查看原因'), { host: 'www.puyouquan.com', cookie: A.cookie, headers: { 'X-PYQ-Admin': '1' } });
    const vs = logRows("id > ? AND action = 'view:score'", lp);
    T(g0.status === 403 && g1.status === 403 && !g0.body.includes('measures') && !g1.body.includes('notes') && g2.status === 200 && vs.length === 1 && vs[0].detail === '新后台的查看原因',
      'X7 带原因的 GET 会写审计：既无 Sec-Fetch-Site: same-origin 也无 X-PYQ-Admin（不发 Fetch Metadata 的旧浏览器跨站导航）→ 403、不记 view:score；带 X-PYQ-Admin → 200（审核修 SEC-4）', J([g0.status, g1.status, g2.status, vs.map(x => x.detail)]));
    /* D4：旧版后台（不带原因、不带新后台请求标记）的 need_reason 文案指去新后台；新后台照旧 */
    const o0 = await adm(A, 'POST', '/api/admin/review-ticket', { id: 'song_priv0001' });
    const o1 = await req('POST', '/api/admin/review-ticket', { ...ADMH, cookie: A.cookie, body: { id: 'song_priv0001' }, headers: { 'X-PYQ-Admin': '1' } });
    T(o0.status === 400 && o0.json.code === 'need_reason' && /旧版后台不能填写原因，请到新后台 www\.puyouquan\.com\/admin\/ 查看/.test(o0.json.error || '')
      && o1.status === 400 && o1.json.code === 'need_reason' && o1.json.error === '查看私有草稿需要填写原因（会记入审计）',
      'X8 旧版后台看私有草稿 → need_reason 文案提示去新后台；新后台（带 X-PYQ-Admin）照旧（审核修 D4）', J([o0.json.error, o1.json.error]));
    /* F7：官方曲库谱不给退回修改；F5：列表按 id 取一项 */
    const lb = d1("SELECT id FROM scores WHERE id LIKE 'lib-%' AND status = 'published' LIMIT 1").id;
    const li = await adm(A, 'GET', '/api/admin/scores?status=all&id=' + lb);
    const rr = await adm(A, 'POST', '/api/admin/scores/' + lb + '/review', { action: 'return', note: '官方谱退回测试' });
    const la = ((li.json.items || [])[0] || {}).acts || [];
    T(li.status === 200 && li.json.items.length === 1 && !la.includes('return') && la.includes('takedown') && rr.status === 409 && rr.json.code === 'bad_state' && row(lb).status === 'published',
      'X9 官方曲库谱（lib-*）：acts 不给「退回修改」，接口 return → 409 bad_state（审核修 F7）', J([la, rr.body]));
    const one = await adm(A, 'GET', '/api/admin/scores?status=all&id=song_priv0001'), bad = await adm(A, 'GET', '/api/admin/scores?id=' + encodeURIComponent('x y'));
    const it1 = (one.json.items || [])[0] || {};
    T(one.status === 200 && one.json.items.length === 1 && it1.id === 'song_priv0001' && it1.view === 'reason' && !('data' in it1) && !one.body.includes('measures') && bad.status === 400,
      'X10 列表按 id 取一项（详情页直接打开时定位）：私有草稿也不要原因、不出谱面；id 不合法 400（审核修 F5）', J([one.status, one.json.items && one.json.items.length, bad.status]));
  });

  /* ================= X11 审核修（第 2 轮 R1-SEC2-RACE）：私有谱签预览令牌，view:score 与令牌跨秒 ================= */
  await safe('X11', async () => {
    /* 另起一份服务（独立库、端口），预加载一段可控时钟：每写完一行 view:score 审计就把 Date.now 拨到下一秒开头——
       确定地复现「同一请求里先写 view:score、再取时间写令牌，两次取值跨秒」（线上约万分之一）：修前令牌签出后第一次读取被误拒 403 */
    const P2 = PORT + 1, DB2 = path.join(DIR, 'clock.db'), CK = path.join(DIR, 'clock.js');
    fs.writeFileSync(CK, "'use strict';const {StatementSync}=require('node:sqlite');const real=Date.now.bind(Date);let off=0;Date.now=()=>real()+off;"
      + 'const run=StatementSync.prototype.run;StatementSync.prototype.run=function(...a){const r=run.apply(this,a);'
      + "if(/^INSERT INTO admin_logs\\b/.test(this.sourceSQL||'')&&a[1]==='view:score'){const t=Date.now();off+=1000-t%1000;process.stderr.write('[clock] +1s\\n');}return r;};");
    let log2 = '';
    const s2 = spawn(process.execPath, ['--require', CK, path.join(API, 'server.js')], { env: { ...process.env, ...SRV_ENV, PORT: String(P2), DB_PATH: DB2, BACKUP_DIR: path.join(DIR, 'bk2') },
      cwd: API, stdio: ['ignore', 'pipe', 'pipe'] });
    s2.stdout.on('data', d => { log2 += d; }); s2.stderr.on('data', d => { log2 += d; });
    try {
      const r2 = (m, p, o = {}) => req(m, p, { ...o, port: P2 });
      for (let i = 0; i < 200 && (await r2('GET', '/api/health')).status !== 200; i++) await sleep(50);
      const C2 = await login(PHONES[0], P2); await r2('POST', '/api/me/creator', { cookie: C2.cookie, body: {} });
      await login(PHONES[3], P2); await runNode([path.join(API, 'admin.js'), 'set-role', PHONES[3], 'admin'], { DB_PATH: DB2, USER: 'tester', SUDO_USER: '' });
      const A2 = await login(PHONES[3], P2);
      const a2 = (m, p, body) => r2(m, p, { ...ADMH, cookie: A2.cookie, body, headers: { 'X-PYQ-Admin': '1' } });
      const q2 = (sql, ...a) => { const d = new DatabaseSync(DB2, { timeout: 5000 }); try { return d.prepare(sql).all(...a); } finally { d.close(); } };
      const putS = (id, t) => r2('PUT', '/api/scores/' + id, { cookie: C2.cookie, body: { title: t, singer: '', updated_at: ++UT, data: song(t) } });
      const rtOf = r => (/rt=([A-Za-z0-9_-]+)/.exec(r.json.url || '') || [])[1] || '';
      /* ① 私有草稿：填原因签令牌（两次取时间之间时钟跨秒）→ 第一次读取 */
      await putS('song_xclk0001', '跨秒私有草稿');
      const l0 = log2.length;
      const tk = await a2('POST', '/api/admin/review-ticket', { id: 'song_xclk0001', reason: '核实私有草稿' });
      const rd = await r2('GET', '/api/review/scores/song_xclk0001?rt=' + rtOf(tk), { cookie: A2.cookie });
      const lg = q2("SELECT action, created_at, req_id FROM admin_logs WHERE target = 'song_xclk0001' AND action IN ('view:score', 'review-ticket') ORDER BY id");
      const tr = q2("SELECT created_at, uses FROM review_tickets WHERE score_id = 'song_xclk0001'")[0] || {};
      const jumped = /\[clock\] \+1s/.test(log2.slice(l0));
      T(tk.status === 200 && jumped && rd.status === 200 && rd.json.score && rd.json.score.status === 'private' && lg.length === 2 && lg[0].action === 'view:score'
        && lg[0].created_at === tr.created_at && lg[1].created_at === tr.created_at && !!lg[0].req_id && lg[0].req_id === lg[1].req_id && tr.uses === 1,
        'X11 私有草稿签预览令牌：view:score、review-ticket 两行与令牌用同一个时间点（可控时钟在两次取值之间跨秒）→ 签出后第一次读取 200，不再误拒（审核修第 2 轮 R1-SEC2-RACE）',
        J({ tk: tk.status, jumped, rd: [rd.status, rd.json.error], lg, tr }));
      /* ② SEC-2 主流程不回归（同一份可控时钟服务）：签发时不是私有 → 读一次 → 作者撤回成私有 → 没填原因 403、不出内容、不记 view:score、不扣次数；签发后填过原因再读 → 200 */
      await putS('song_xclk0002', '签发后撤回'); await r2('POST', '/api/scores/song_xclk0002/publish', { cookie: C2.cookie, body: {} });
      const tk2 = await a2('POST', '/api/admin/review-ticket', { id: 'song_xclk0002' });
      const uses = () => (q2("SELECT uses FROM review_tickets WHERE score_id = 'song_xclk0002'")[0] || {}).uses;
      const nview = () => q2("SELECT COUNT(*) AS n FROM admin_logs WHERE target = 'song_xclk0002' AND action = 'view:score'")[0].n;
      const g0 = await r2('GET', '/api/review/scores/song_xclk0002?rt=' + rtOf(tk2), { cookie: A2.cookie });
      await r2('POST', '/api/scores/song_xclk0002/unpublish', { cookie: C2.cookie, body: {} });
      const g1 = await r2('GET', '/api/review/scores/song_xclk0002?rt=' + rtOf(tk2), { cookie: A2.cookie });
      const nv1 = nview(), u1 = uses();
      await a2('GET', '/api/admin/scores/song_xclk0002?reason=' + encodeURIComponent('核实撤回的草稿'));
      const g2 = await r2('GET', '/api/review/scores/song_xclk0002?rt=' + rtOf(tk2), { cookie: A2.cookie });
      T(tk2.status === 200 && g0.status === 200 && g1.status === 403 && /需填写原因/.test(g1.json.error || '') && !g1.body.includes('measures') && nv1 === 0 && u1 === 1
        && g2.status === 200 && g2.json.score && g2.json.score.status === 'private' && uses() === 2,
        'X11b SEC-2 主流程不回归：签发后谱变私有、没填原因 → 403（不出内容、不记 view:score、不扣次数）；签发后填过原因再读 → 200', J([g0.status, g1.status, g1.json.error, nv1, u1, g2.status, uses()]));
    } finally { await new Promise(r => { if (s2.exitCode !== null) return r(); s2.once('exit', () => r()); s2.kill(); }); }
  });

  /* ================= R 重启与种子（第一次重启）＋ K 回填 ================= */
  let L1 = '', L2 = '';
  await safe('R-prep', async () => {
    const libs = dq("SELECT id FROM scores WHERE id LIKE 'lib-%' AND status = 'published' ORDER BY id").map(r => r.id);
    L1 = libs[0]; L2 = libs[1];
    const t1 = await adm(A, 'POST', '/api/admin/scores/' + L1 + '/takedown', { note: '官方谱下架核查' });
    const t2 = await adm(A, 'DELETE', '/api/admin/scores/' + L2 + '?reason=' + encodeURIComponent('官方谱删除测试'));
    /* M7（审核修第 2 轮 R1-D1-EDGE，复核探针 p_d1edge 的序列）：旧页下架（/review unpublish）→ 平台删除 → 到期清除（这次重启）→ 作者同 id 重传 → 再重启 */
    await put(C, 'song_d1edge01', song('边角谱'), '边角谱'); await pubOf(C, 'song_d1edge01'); await approve('song_d1edge01');
    const e1 = await adm(A, 'POST', '/api/admin/scores/song_d1edge01/review', { action: 'unpublish', note: '旧页下架原因' });
    const e2 = await adm(A, 'DELETE', '/api/admin/scores/song_d1edge01?reason=' + encodeURIComponent('后来平台删除的原因'));
    T(e1.status === 200 && e2.status === 200, '准备 M7：边角谱旧页下架、再平台删除（进回收站）', J([e1.body, e2.body]));
    dx('UPDATE scores SET purge_at = ? WHERE id IN (?, ?, ?)', nowS() - 10, L2, 'song_purge001', 'song_d1edge01');
    /* K3：450 首真实大小的谱面（取曲库 seed-library.json 轮换）缓存为 NULL；K4：规则版本改旧、3 首写错值；K6：一首坏谱 */
    const lib = JSON.parse(fs.readFileSync(path.join(API, 'seed-library.json'), 'utf8')).map(x => J(x.data));
    const d = sdb(), ins = d.prepare("INSERT INTO scores(id,user_id,title,status,data,updated_at,created_at) VALUES(?,?,?,'private',?,?,?)");
    d.exec('BEGIN'); for (let i = 0; i < 450; i++) ins.run('kb' + String(i).padStart(5, '0') + 'xx', D.user.id, '回填' + i, lib[i % lib.length], 1600000000 + i, 1600000000); d.exec('COMMIT');
    ins.run('kbad00001xx', D.user.id, '坏谱', '{"v":3,"measures":[', 1600001000, 1600001000);
    d.prepare("UPDATE scores SET kind_pz = 'zzz', kind_sub = 'zzz' WHERE id IN ('song_pub00001', 'song_ret00002', 'song_kgtr0001')").run();
    d.prepare("INSERT INTO admin_settings(k, v, by, at) VALUES('kind_ver', ?, 'sys0000', 1) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(J('old000000000'));
    d.close();
    T(t1.status === 200 && t2.status === 200 && d1('SELECT COUNT(*) AS n FROM scores WHERE kind_pz IS NULL').n >= 451, '准备：官方谱一首平台下架、一首删除并到期；450 首大谱面缓存为 NULL、规则版本改旧', J([t1.status, t2.status]));
  });
  await stopSrv();
  const log0 = srvLog.length;
  healthMs.length = 0;
  const up = await startSrv();
  /* 回填期间连续打 /api/health，记最大响应时间 */
  for (let i = 0; i < 400; i++) {
    const h = await req('GET', '/api/health'); if (h.status === 200) healthMs.push(h.ms);
    if (/谱种缓存回填：/.test(srvLog.slice(log0)) && d1('SELECT COUNT(*) AS n FROM scores WHERE kind_pz IS NULL').n === 0) break;
    await sleep(5);
  }
  await safe('R1/K3/K4', async () => {
    const lg = srvLog.slice(log0), b1 = [...lg.matchAll(/\[kind-backfill\] phase=1 n=(\d+) ms=(\d+)/g)].map(m => +m[1]), b2 = [...lg.matchAll(/\[kind-backfill\] phase=2 n=(\d+)/g)].map(m => +m[1]);
    const nul = d1('SELECT COUNT(*) AS n FROM scores WHERE kind_pz IS NULL').n, mx = Math.max(...healthMs);
    T(up && nul === 0 && b1.length >= 3 && b1.every(n => n >= 1 && n <= 200) && b1.reduce((a, n) => a + n, 0) >= 451, 'K3 回填：451 首 NULL 全部补齐、每批 ≤200（且有时间片切分）', J({ b1, nul }));
    T(mx < 100 && healthMs.length >= 3, 'K3b 回填期间 /api/health 最大响应 <100ms（本次 ' + Math.round(mx) + 'ms / ' + healthMs.length + ' 次）', J({ mx: Math.round(mx * 10) / 10, n: healthMs.length }));
    const ver = crypto.createHash('sha256').update(fs.readFileSync(path.join(API, 'kindname.js'))).digest('hex').slice(0, 12);
    const fixed = dq("SELECT id, kind_pz FROM scores WHERE id IN ('song_pub00001', 'song_ret00002', 'song_kgtr0001')");
    T(b2.length >= 1 && fixed.every(r => r.kind_pz !== 'zzz') && JSON.parse(d1("SELECT v FROM admin_settings WHERE k = 'kind_ver'").v) === ver,
      'K4 规则版本（kindname.js 的 sha256 前 12 位）变了 → 第二阶段全表重算（写错的值改正），跑完写回 kind_ver', J({ b2, fixed, ver }));
    const bad = row('kbad00001xx');
    T(bad.kind_pz === 'jianpu' && bad.kind_sub === 'gequ' && bad.src_kind === 'native', 'K6 坏谱（data 解析不了）写兜底值简谱 › 歌曲 / native，不留在 NULL 里反复重试', J([bad.kind_pz, bad.kind_sub, bad.src_kind]));
    const r1 = row(L1);
    T(r1 && r1.status === 'private' && r1.takedown_by === 'platform', 'R1 平台下架的官方谱（lib-*）杀进程同库重启后仍是私有、平台下架（seedLibrary 不复活）', J(r1 && [r1.status, r1.takedown_by]));
    const pg = logRows("action = 'content:purge' AND target IN (?, ?)", L2, 'song_purge001');
    T(!row(L2) && !row('song_purge001') && pg.length === 2 && pg.every(x => x.via === 'sys' && x.admin_id === 'sys0000' && x.actor === 'purge' && x.ok === 1)
      && (pg.find(x => x.target === L2) || {}).detail.endsWith(' · 官方谱删除测试'), 'T6 到期清除：启动时级联删除，审计 content:purge（系统账号、via=sys、actor=purge、detail 带原删除原因）', J(pg));
  });
  await safe('Q-purged', async () => {
    const r = await put(C, 'song_purge001', song('将被清除'), '将被清除');
    const p = await pubOf(C, 'song_purge001');
    const it = ((await adm(A, 'GET', '/api/admin/scores?status=queue&type=resubmit')).json.items || []).find(x => x.id === 'song_purge001') || {};
    T(r.json.saved && p.json.status === 'pending' && it.type === 'resubmit' && it.resubmit && it.resubmit.purged === 1 && /测试清除/.test(it.resubmit.note),
      'Q6 清除后作者把本机副本重新同步上来再发布 → 队列标「重提」、purged=1、带原删除原因', J(it));
    const ap = await approve('song_purge001');
    await req('POST', '/api/scores/song_purge001/unpublish', { cookie: C.cookie, body: {} }); await pubOf(C, 'song_purge001');
    const it2 = ((await adm(A, 'GET', '/api/admin/scores?status=queue')).json.items || []).find(x => x.id === 'song_purge001') || {};
    T(ap.status === 200 && it2.type === 'new', 'Q7 重新审核通过后，作者再下架再发布不再算「重提」', J([ap.status, it2.type]));
  });
  await safe('M7-prep', async () => {
    const gone = !row('song_d1edge01'), pg = logRows("action = 'content:purge' AND target = 'song_d1edge01'").length;
    const r = await put(C, 'song_d1edge01', song('边角谱'), '边角谱');
    const b0 = row('song_d1edge01') || {};
    T(gone && pg === 1 && r.json.saved && b0.status === 'private' && b0.takedown_by === '', '准备 M7：边角谱到期清除（重启时）后，作者以同一 id 重传（新行没有下架记录）', J({ gone, pg, b0: [b0.status, b0.takedown_by] }));
  });
  /* K5：seed-fix --apply 把内容换了的官方示例谱缓存置 NULL，下次回填补算 */
  await safe('K5', async () => {
    const demo = d1("SELECT id FROM scores WHERE title = '小星星' AND user_id = (SELECT id FROM users WHERE phone = '00000000000') AND id NOT LIKE 'lib-%'");
    dx("UPDATE scores SET data = '{\"v\":3,\"old\":1}' WHERE id = ?", demo.id);
    const o = await cli('seed-fix', '--apply');
    const k0 = row(demo.id);
    await stopSrv(); const l1 = srvLog.length; await startSrv({ ADMIN_WRITE_RPM: '60' });
    for (let i = 0; i < 100 && d1('SELECT COUNT(*) AS n FROM scores WHERE kind_pz IS NULL').n; i++) await sleep(50);
    const k1 = row(demo.id);
    T(/已修订/.test(o.out) && k0.kind_pz === null && k1.kind_pz && k1.kind_pz + '.' + k1.kind_sub === expKind(JSON.parse(k1.data)) && !/phase=2/.test(srvLog.slice(l1)),
      'K5 seed-fix --apply 把谱种缓存置 NULL（CLI 不现场算）→ 回填补算；规则版本没变时不全表重算', J([k0.kind_pz, k1.kind_pz, o.out.slice(-100)]));
    T(!row(L2), 'R2 删除并到期清除的官方谱，再重启也不补种（seed_log 记着）', L2);
  });
  /* M7（第二次重启之后）：D1 迁移不该把清除后重传的新草稿补成平台下架（修前：带着旧下架原因进「平台下架」列表，重发时队列显示旧原因、purged=0） */
  await safe('M7', async () => {
    const r = row('song_d1edge01') || {};
    const plat = (await adm(A, 'GET', '/api/admin/scores?status=platform')).json.items || [];
    const p = await pubOf(C, 'song_d1edge01');
    const it = ((await adm(A, 'GET', '/api/admin/scores?status=queue')).json.items || []).find(x => x.id === 'song_d1edge01') || {};
    T(r.status === 'private' && r.takedown_by === '' && r.takedown_note === '' && r.takedown_at === null && !plat.some(x => x.id === 'song_d1edge01')
      && p.json.status === 'pending' && it.type === 'resubmit' && it.resubmit && it.resubmit.purged === 1 && it.resubmit.note === '后来平台删除的原因',
      'M7 旧页下架 → 平台删除 → 到期清除 → 作者同 id 重传 → 再重启：D1 迁移不把新草稿补成平台下架（最近一次平台处置是清除）；重发进待审标「重提」、取清除前的删除原因（审核修第 2 轮 R1-D1-EDGE）',
      J({ r: [r.status, r.takedown_by, r.takedown_note], plat: plat.map(x => x.id), it: [it.type, it.resubmit] }));
  });
  /* B5 写额度按条数扣（第二次重启后 ADMIN_WRITE_RPM=60） */
  await safe('B5', async () => {
    if (Date.now() % 60000 > 40000) await sleep(60000 - (Date.now() % 60000) + 300);
    const pg = dq("SELECT id FROM scores WHERE id LIKE 'pg%diff' AND status = 'published' ORDER BY id LIMIT 61").map(r => r.id);
    const r1 = await adm(B, 'POST', '/api/admin/scores/bulk', { ids: pg.slice(0, 50), act: 'takedown', note: '额度测试' });
    const l0 = maxLogId();
    const r2 = await adm(B, 'POST', '/api/admin/scores/bulk', { ids: pg.slice(50, 61), act: 'takedown', note: '额度测试' });
    const left = dq("SELECT COUNT(*) AS n FROM scores WHERE id IN (" + pg.slice(50).map(() => '?').join(',') + ") AND status = 'published'", ...pg.slice(50))[0].n, n2 = logRows('id > ? AND ok = 1', l0).length;
    const r3 = await adm(B, 'POST', '/api/admin/scores/bulk', { ids: pg.slice(50, 59), act: 'takedown', note: '额度测试' });
    T(pg.length === 61 && r1.status === 200 && r2.status === 429 && left === 11 && n2 === 0
      && logRows('id > ? AND ok = 1', l0).length === 9 && r3.status === 200,
      'B5 写额度按条数扣（每分钟 60）：50 首之后再批 11 首 → 429 且一首没动；9 首正好用满', J([r1.status, r2.status, r3.status, left, n2]));
  });

  /* ================= H 手机号 ================= */
  await safe('H', async () => {
    const all = bodies.join('\n');
    const hit = PHONES.filter(p => all.includes(p)), re = all.match(/(?<![0-9A-Za-z])1[3-9]\d{9}(?![0-9])/);
    T(bodies.length > 100 && !hit.length && !re, 'H 新 / 改后台接口的全部响应里没有夹具手机号、匹配不到 11 位手机号', J({ n: bodies.length, hit, re: re && re[0] }));
  });

  await stopSrv();
  fs.rmSync(DIR, { recursive: true, force: true });
  console.log(pass === total ? 'PASS ' + pass + '/' + total : 'FAIL ' + pass + '/' + total);
  if (pass !== total && process.env.ADMIN1A_TEST_LOG) console.log(srvLog.slice(-4000));
  process.exit(pass === total ? 0 : 1);
})().catch(async e => { console.error(e); await stopSrv(); process.exit(1); });
