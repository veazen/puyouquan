'use strict';
// 谱友圈 API · 数据层（node:sqlite，零依赖）
// 所有 SQL 集中在本文件（可移植子集：无 SQLite 方言特性），未来迁 PostgreSQL 只需重写此层。
// 主键一律应用层生成（randomUUID），布尔用 0/1，时间用 Unix 秒 —— 均为迁移友好约定。
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');

const DB_PATH = process.env.DB_PATH || '/var/lib/puyouquan/pyq.db';
/* 平台方案期 0（docs/plan-2026-12-admin.md §2.3）：API 与 CLI 两个进程同库写——带 5 秒锁等待，
   对方持写锁时等锁而不是立刻「database is locked」（busy_timeout） */
const db = new DatabaseSync(DB_PATH, { timeout: 5000 });
db.exec('PRAGMA journal_mode=WAL');
db.exec('PRAGMA foreign_keys=ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY, phone TEXT UNIQUE NOT NULL, wx_openid TEXT UNIQUE, wx_unionid TEXT,
  nickname TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user',
  tok_ver INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS otp(
  phone TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0, day TEXT NOT NULL,
  day_count INTEGER NOT NULL DEFAULT 1, last_sent_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ip_quota(
  ip TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(ip, day));
CREATE TABLE IF NOT EXISTS scores(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL DEFAULT '', singer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'private',
  data TEXT NOT NULL, updated_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_scores_user ON scores(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS favorites(
  user_id TEXT NOT NULL REFERENCES users(id), score_id TEXT NOT NULL REFERENCES scores(id),
  created_at INTEGER NOT NULL, PRIMARY KEY(user_id, score_id));
CREATE TABLE IF NOT EXISTS likes(
  user_id TEXT NOT NULL REFERENCES users(id), score_id TEXT NOT NULL REFERENCES scores(id),
  created_at INTEGER NOT NULL, PRIMARY KEY(user_id, score_id));
CREATE TABLE IF NOT EXISTS shelf(
  user_id TEXT NOT NULL REFERENCES users(id), score_id TEXT NOT NULL REFERENCES scores(id),
  progress TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, PRIMARY KEY(user_id, score_id));
CREATE TABLE IF NOT EXISTS collections(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS collection_items(
  collection_id TEXT NOT NULL REFERENCES collections(id),
  score_id TEXT NOT NULL REFERENCES scores(id),
  sort INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
  PRIMARY KEY(collection_id, score_id));
-- v45.3 商业闭环五表（六维审计 day1 清单）。金额一律整数分；时间 Unix 秒。
CREATE TABLE IF NOT EXISTS entitlements(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,                          -- 'vip' / 'pack_kaobian' / 'quota_2000' …
  expires_at INTEGER NOT NULL DEFAULT 0,       -- 0=永久（买断）；否则到期秒
  source TEXT NOT NULL DEFAULT '',             -- 'redeem:CODE' / 'order:ID' / 'admin'
  created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_ent_user ON entitlements(user_id, kind);
CREATE TABLE IF NOT EXISTS orders(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL, amount_fen INTEGER NOT NULL,
  channel TEXT NOT NULL DEFAULT '',            -- 'wxpay' / 'redeem' / 'admin'
  out_trade_no TEXT UNIQUE,                    -- 支付渠道幂等键（兑换/后台授予为 NULL）
  status TEXT NOT NULL DEFAULT 'pending',      -- pending/paid/refunded/closed
  created_at INTEGER NOT NULL, paid_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS redeem_codes(
  code TEXT PRIMARY KEY, kind TEXT NOT NULL,
  days INTEGER NOT NULL DEFAULT 0,             -- 0=永久；否则有效天数
  used_by TEXT, used_at INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS creator_earnings(
  id TEXT PRIMARY KEY, creator_id TEXT NOT NULL REFERENCES users(id),
  order_id TEXT NOT NULL, amount_fen INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',      -- pending/settled
  created_at INTEGER NOT NULL, settled_at INTEGER);
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT,
  name TEXT NOT NULL, meta TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_events_name ON events(name, created_at);
-- v60.87 站内信：messages（user_id 为 NULL＝官方广播，全体可见）+ msg_reads（按用户记已读）。
-- 广播不给每个用户插行（用户量大时是笛卡尔积），已读表只在用户真读过时才有行。
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,                                -- NULL=官方广播；否则定向某用户
  kind TEXT NOT NULL DEFAULT 'system',         -- 'review' 审核结果 / 'announce' 官方公告 / 'system' 其他
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',               -- 站内跳转地址（可空）
  created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_msgs_user ON messages(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS msg_reads(
  user_id TEXT NOT NULL, msg_id INTEGER NOT NULL REFERENCES messages(id),
  read_at INTEGER NOT NULL, PRIMARY KEY(user_id, msg_id));
-- v60.90 课程数据模型：章节=谱面+图文+练习任务，章节数组存 data JSON（与 scores.data 同构思路：
-- 结构化内容整体读写、无跨行一致性问题；迁移 PostgreSQL 时可平移为 jsonb）。
-- data = { emoji, fam(g/p/v/f 配色族), chapters:[{emoji,title,goal,points[],task,links:[{t,href}],score_q?}] }
CREATE TABLE IF NOT EXISTS courses(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '',
  instrument TEXT NOT NULL DEFAULT '',         -- guitar/piano/uku/vocal/kids…
  level TEXT NOT NULL DEFAULT '',              -- 零基础/入门/进阶/亲子…
  weeks INTEGER NOT NULL DEFAULT 0,
  intro TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',        -- draft/published（v1 工作台仅管理员，暂无 pending 审核档）
  sort INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
-- v60.0 平台管理：管理操作审计日志（谁 在何时 对谁 做了什么，永不删）
CREATE TABLE IF NOT EXISTS admin_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,                        -- 'role' / 'grant' / 'revoke' / 'approve' / 'reject'
  target TEXT NOT NULL DEFAULT '',             -- 目标 user_id 或 score_id
  detail TEXT NOT NULL DEFAULT '',             -- 补充说明（新角色/权益类型/驳回原因…）
  created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_adminlogs_at ON admin_logs(created_at DESC);
`);

/* v43.6 微信登录：老库幂等补列（ALTER 失败=列已存在，忽略）+ unionid 唯一索引（多 NULL 允许） */
for (const col of ['wx_unionid TEXT', "avatar TEXT NOT NULL DEFAULT ''"]) {
  try { db.exec('ALTER TABLE users ADD COLUMN ' + col); } catch { /* 列已存在 */ }
}
/* v60.0 审核流：驳回原因挂在谱面上（scores.status 增枚举值 'pending'/'rejected'，列名不改——数据红线）。
   老库已 published 的谱不受影响：只有新提交的发布才会进入 pending。 */
try { db.exec("ALTER TABLE scores ADD COLUMN review_note TEXT NOT NULL DEFAULT ''"); } catch { /* 列已存在 */ }
/* v60.6 曲谱实例缩图：制谱器把真实渲染谱面裁首行、光栅化成 webp/jpeg 后回传，卡片直接当截图用。
   存栅格而非 SVG 是安全取舍——栅格无脚本面，服务端只校验魔数即可安全外发；SVG 同源直开会执行脚本。
   老库无这三列时补齐；缺图的谱前端回退刻版封面（cover 数组仍在，向后兼容）。 */
for (const col of ['thumb BLOB', 'thumb_mime TEXT', 'thumb_at INTEGER']) {
  try { db.exec('ALTER TABLE scores ADD COLUMN ' + col); } catch { /* 列已存在 */ }
}
/* v60.97 浏览数（产品指示：曲谱有浏览数和收藏点赞记录）：详情每次公开拉取 +1，列只增不改名 */
try { db.exec('ALTER TABLE scores ADD COLUMN views INTEGER NOT NULL DEFAULT 0'); } catch { /* 列已存在 */ }
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unionid ON users(wx_unionid) WHERE wx_unionid IS NOT NULL');
/* v62.9 A4 合规：①预约登记（考编包等「筹备中、不收钱」的内容先登记，上线后站内通知；D-01）；
   ②举报（看谱页 ⚙「举报这首谱」，P2-64 小程序 UGC 审核硬要求）。表只增 */
db.exec(`CREATE TABLE IF NOT EXISTS reservations(
  user_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, kind));
CREATE TABLE IF NOT EXISTS reports(
  id INTEGER PRIMARY KEY AUTOINCREMENT, score_id TEXT NOT NULL, user_id TEXT, who TEXT NOT NULL,
  reason TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL, handled_at INTEGER, handled_by TEXT);
CREATE INDEX IF NOT EXISTS idx_reports_open ON reports(status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_dedupe ON reports(score_id, who, reason);`);
/* v62.6 A1c 小程序占位号合并：被合并掉的占位号软删除（openid/unionid 已迁走、谁也登不进去），列只增 */
try { db.exec('ALTER TABLE users ADD COLUMN deleted_at INTEGER'); } catch { /* 列已存在 */ }
/* v62.5 A1b 发布快照（评审团 P0-2 审核 TOCTOU；D-02 拍板「发布快照，修订另审」）：
   过审那一刻把 data/标题/演唱/署名/缩图冻结进 pub_* 列，公开端（谱库列表/详情/SSR/sitemap/缩图）只读快照；
   作者此后的保存（含编辑器每 6 秒的自动保存）只改草稿列，**主动「提交更新审核」**才进 rev_status='pending'，
   管理员通过后才用草稿刷新快照。署名在审核时固化，改昵称不会影响已发布谱。列只增不改名（数据红线）。 */
/* v63.4 A7 ② 事件表加列：anon_id（一方匿名标识）、src（首触来源：utm/referrer）、landing（落地页）——meta 只有 120 字放不下 */
for (const col of ['anon_id TEXT', 'src TEXT', 'landing TEXT']) {
  try { db.exec('ALTER TABLE events ADD COLUMN ' + col); } catch { /* 列已存在 */ }
}
db.exec('CREATE INDEX IF NOT EXISTS idx_events_time ON events(created_at)');
db.exec('CREATE INDEX IF NOT EXISTS idx_events_anon ON events(anon_id)');
for (const col of ['pub_data TEXT', 'pub_title TEXT', 'pub_singer TEXT', 'pub_author TEXT', 'pub_thumb BLOB', 'pub_thumb_mime TEXT',
  'pub_thumb_at INTEGER', 'pub_at INTEGER', "rev_status TEXT NOT NULL DEFAULT ''", "rev_note TEXT NOT NULL DEFAULT ''"]) {
  try { db.exec('ALTER TABLE scores ADD COLUMN ' + col); } catch { /* 列已存在 */ }
}
db.exec('CREATE INDEX IF NOT EXISTS idx_scores_pub ON scores(status, pub_at DESC)');   /* v62.7 A6 公开索引/排序 */
/* 老库回填：快照上线前已发布的谱以当前内容为快照（无从得知过审时的原版），幂等——只补 pub_data 为空的行 */
db.exec(`UPDATE scores SET pub_data = data, pub_title = title, pub_singer = singer,
  pub_author = (SELECT nickname FROM users WHERE users.id = scores.user_id),
  pub_thumb = thumb, pub_thumb_mime = thumb_mime, pub_thumb_at = thumb_at, pub_at = updated_at
  WHERE status = 'published' AND pub_data IS NULL`);

const now = () => Math.floor(Date.now() / 1000);
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- 平台方案期 0（§5.7 / §6.1 / §6.2）：审计补列、系统账号、预览令牌、演练记录、探针 ----------
   表只增、列只增（全部可空或带 DEFAULT：旧代码回滚后照样能插入）；迁移幂等（ALTER 失败＝列已存在）。
   admin_logs 新列：via＝http / cli / sys；actor＝CLI 执行人（SUDO_USER / USER）或定时任务名，HTTP 为空；
   ok＝1 成功 / 0 被拒（越权、跨站、Content-Type 不对也记）；ip / ua＝后台成员请求来源（UA 截 120 字）。
   系统账号 sys0000：phone='sys:cli' 不匹配手机号格式→永远登不进来；CLI 与定时任务的审计 admin_id 一律填它，
   真实执行人记 actor、目标用户记 target（admin_id 是 NOT NULL 外键，CLI 没有「操作人账号」可填）。
   不用 official0000：那是官方曲库的内容账号，混作操作人会让统计与筛选都错。统计一律剔除这两个账号。 */
for (const col of ['via TEXT', 'actor TEXT', 'ok INTEGER NOT NULL DEFAULT 1', 'ip TEXT', 'ua TEXT']) {
  try { db.exec('ALTER TABLE admin_logs ADD COLUMN ' + col); } catch { /* 列已存在 */ }
}
const SYS_ID = 'sys0000', SYS_PHONE = 'sys:cli';
db.exec(`CREATE INDEX IF NOT EXISTS idx_adminlogs_admin ON admin_logs(admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_adminlogs_action ON admin_logs(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_stupd ON scores(status, updated_at DESC);
-- 审核预览一次性令牌（§5.2）：库里只存哈希；绑谱 id 与签发人；5 分钟、最多读 3 次；过期行定时清理
CREATE TABLE IF NOT EXISTS review_tickets(
  h TEXT PRIMARY KEY, score_id TEXT NOT NULL, user_id TEXT NOT NULL,
  exp INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
-- 恢复演练记录（§4.8）：kind＝restore / decrypt / other；result＝ok / fail；rto_sec＝从开始到可用的秒数
CREATE TABLE IF NOT EXISTS ops_drills(
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, by TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'restore', rto_sec INTEGER, result TEXT NOT NULL DEFAULT 'ok', note TEXT NOT NULL DEFAULT '');
-- 健康检查写探针（§4.8 /api/admin/sys/health「库读写探测」）：一个键一行，反复覆盖
CREATE TABLE IF NOT EXISTS sys_probe(k TEXT PRIMARY KEY, at INTEGER NOT NULL);`);
try { db.prepare('INSERT OR IGNORE INTO users(id,phone,nickname,role,created_at) VALUES(?,?,?,?,?)').run(SYS_ID, SYS_PHONE, '系统', 'user', now()); }
catch (e) { console.error('系统账号补建失败（不影响启动）:', e.message); }

/* ---------- 平台方案期 1a（docs/spec-2026-12-admin-1a.md §2）：列只增、表只增、索引只增；迁移幂等（ALTER 失败＝列已存在） ----------
   scores：takedown_by（'' 未下架 / 'owner' 作者下架 / 'platform' 平台下架）、takedown_note（平台下架原因）、takedown_at、takedown_lock（1＝版权投诉成立锁定）、
   purge_at（非空＝在回收站，到点由 API 进程级联删除）、kind_pz / kind_sub（生效谱种缓存：有覆盖＝覆盖值，否则按草稿推断；NULL＝还没算）、
   src_kind（来源 mxl / midi / gp / arr / lib / native）、kind_ovr（谱种覆盖 JSON {"pz","sub"}）、sub_at（最近一次进入待审的时间，队列排序与「已等多久」用）。
   admin_logs：perm（期 3 的权限点，被拒行也写）、req_id（请求 id，批量各行共享）。新表 admin_settings：运行时配置（只放无密钥的项）。
   位置必须在 const q 之前：q 里的语句引用新列，prepare 遇到不存在的列直接抛错。新列全部可空或带缺省——回滚到旧 api 照常插入 */
for (const col of ["takedown_by TEXT NOT NULL DEFAULT ''", "takedown_note TEXT NOT NULL DEFAULT ''", 'takedown_at INTEGER',
  'takedown_lock INTEGER NOT NULL DEFAULT 0', 'purge_at INTEGER', 'kind_pz TEXT', 'kind_sub TEXT', 'src_kind TEXT',
  'kind_ovr TEXT', 'sub_at INTEGER']) {
  try { db.exec('ALTER TABLE scores ADD COLUMN ' + col); } catch { /* 列已存在 */ }
}
for (const col of ['perm TEXT', 'req_id TEXT']) {
  try { db.exec('ALTER TABLE admin_logs ADD COLUMN ' + col); } catch { /* 列已存在 */ }
}
db.exec(`CREATE TABLE IF NOT EXISTS admin_settings(k TEXT PRIMARY KEY, v TEXT NOT NULL, by TEXT, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_scores_upd ON scores(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_kind ON scores(kind_pz, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_kindpub ON scores(kind_pz, pub_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_takedown ON scores(takedown_by, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_purge ON scores(purge_at);
CREATE INDEX IF NOT EXISTS idx_scores_sub ON scores(status, sub_at);
CREATE INDEX IF NOT EXISTS idx_scores_rev ON scores(rev_status, status, sub_at);
CREATE INDEX IF NOT EXISTS idx_fav_score ON favorites(score_id);
CREATE INDEX IF NOT EXISTS idx_adminlogs_target ON admin_logs(target, created_at DESC);`);
/* 队列不变式：在审的行 sub_at 非空。老库在审行用 updated_at 补（先建索引再补：走索引只碰在审行；幂等，重跑是空操作） */
db.exec(`UPDATE scores SET sub_at = updated_at WHERE sub_at IS NULL
  AND (status = 'pending' OR (status = 'published' AND rev_status = 'pending'))`);
/* 期 1a 审核修（兼容 D1）：期 0 旧后台「下架」（/review unpublish）时还没有 takedown_* 列——迁移后补成平台下架，原因与时间取那条审计，
   这样「平台下架」筛选 / 计数、重新上架、创作者中心的原因、作者重发时队列的「重提 · 原下架原因」都对得上（D4）。
   条件：该 id 最近一次「下架 / 通过 / 恢复上架」审计是 unpublish、现在不在架、下架方还空着；原因去掉开头的「标题 · 」（期 0 detail＝标题 · 原因，没填原因时只有标题）。
   幂等（补过的不再是空串）；每次启动都跑——回滚到旧 api 期间旧后台新做的下架，再升级时同样补上。只碰有 unpublish 审计的 id（走 idx_adminlogs_action / idx_adminlogs_target）。
   审核修第 2 轮（R1-D1-EDGE）：与 server.js admHist() 同口径——「最近一次平台处置」也算新后台的下架 / 删除 / 清除（content:takedown / delete / purge），
   且这一行建立不晚于那次 unpublish 才补：「旧页下架 → 平台删除 → 到期清除 → 作者同 id 重传」或删掉重建的新草稿不是被下架的那一行（重发时队列照样按审计标「重提」） */
{
  const LAST = c => `(SELECT l.${c} FROM admin_logs l WHERE l.target = scores.id AND l.ok <> 0
    AND l.action IN ('unpublish', 'approve', 'rev-approve', 'content:restore', 'content:takedown', 'content:delete', 'content:purge')
    ORDER BY l.created_at DESC, l.id DESC LIMIT 1)`;
  db.exec(`UPDATE scores SET takedown_by = 'platform',
    takedown_note = substr(COALESCE((SELECT CASE WHEN d = t THEN '' WHEN substr(d, 1, length(t) + 3) = t || ' · ' THEN substr(d, length(t) + 4) ELSE d END
      FROM (SELECT ${LAST('detail')} AS d, COALESCE(scores.title, '') AS t)), ''), 1, 200),
    takedown_at = ${LAST('created_at')}
    WHERE id IN (SELECT target FROM admin_logs WHERE action = 'unpublish' AND ok <> 0)
      AND +takedown_by = '' AND +status <> 'published' AND ${LAST('action')} = 'unpublish' AND +created_at <= ${LAST('created_at')}`);   /* 一元 + ：按 unpublish 名单逐个主键查，不去扫 takedown_by='' 的大半张表 */
}
/* 期 1a 审核修（兼容 D2）：回滚到旧 api 期间旧代码写过的行，再升级时纠正——
   ① 已上架的行不该带下架 / 锁定 / 回收站记录（新代码里上架一律清掉它们；只有旧后台在回滚期间把下架、锁定或回收站里的谱重新通过才会留下），
      不清的话作者提交更新会吃 403 locked、作者自己下架后仍算平台下架、到期清除会删掉一首已上架的谱；
   ② 回滚期间提交的更新审核，sub_at 还停在上一次提交（早于上架时间 pub_at——新代码里更新审核一定晚于上一次上架），改用草稿保存时间。
   都走索引（idx_scores_takedown / idx_scores_purge——写成 purge_at > 0 才走得上，IS NOT NULL 会扫全表 / idx_scores_rev）只碰残留行，幂等。 */
db.exec(`UPDATE scores SET takedown_by = '', takedown_note = '', takedown_at = NULL, takedown_lock = 0 WHERE takedown_by IN ('owner', 'platform') AND +status = 'published';
UPDATE scores SET purge_at = NULL WHERE purge_at > 0 AND +status = 'published';
UPDATE scores SET sub_at = updated_at WHERE rev_status = 'pending' AND status = 'published' AND sub_at < pub_at;`);

/* ---------- 可重入事务 tx(fn)（§2.3）：最外层 BEGIN IMMEDIATE（一开始就拿写锁，配合 timeout 等锁），
   嵌套时用 SAVEPOINT / RELEASE，失败只回滚到对应层再把错抛给外层。
   fn 必须是同步函数——异步函数会在 await 之前就提交，这里直接拒绝（并回滚已执行的部分）。
   业务写与审计写放进同一个 tx：审计写失败＝整体回滚（不再吞错）。 */
let spSeq = 0;
function tx(fn) {
  const outer = !db.isTransaction, sp = 'pyq_sp' + (++spSeq);
  db.exec(outer ? 'BEGIN IMMEDIATE' : 'SAVEPOINT ' + sp);
  let r;
  try {
    r = fn();
    if (r && typeof r.then === 'function') throw new Error('tx() 只接受同步函数');
  } catch (e) {
    try { db.exec(outer ? 'ROLLBACK' : 'ROLLBACK TO ' + sp + '; RELEASE ' + sp); } catch { /* ignore */ }
    throw e;
  }
  try { db.exec(outer ? 'COMMIT' : 'RELEASE ' + sp); }
  catch (e) { if (outer) { try { db.exec('ROLLBACK'); } catch { /* ignore */ } } throw e; }   /* 提交时的外键延迟检查失败等 */
  return r;
}

const q = {
  // 用户
  userByPhone:  db.prepare('SELECT * FROM users WHERE phone = ?'),
  userById:     db.prepare('SELECT * FROM users WHERE id = ?'),
  userCreate:   db.prepare('INSERT INTO users(id,phone,nickname,created_at) VALUES(?,?,?,?)'),
  userSetNick:  db.prepare('UPDATE users SET nickname = ? WHERE id = ?'),
  userSetAvatar: db.prepare('UPDATE users SET avatar = ? WHERE id = ?'),   /* v58.9 换头像（data URI / 微信 URL / 空串清除） */
  /* v60.5 微信账号补绑真实手机号：小程序/扫码建号时 phone 是合成占位（wx+hash），
     绑定后该账号即与网页短信登录同号。UNIQUE 约束由调用方先查重后再写，冲突不静默覆盖。 */
  userSetPhone: db.prepare('UPDATE users SET phone = ? WHERE id = ?'),
  userSetRole:  db.prepare('UPDATE users SET role = ? WHERE id = ?'),
  userBumpTokVer: db.prepare('UPDATE users SET tok_ver = tok_ver + 1 WHERE id = ?'),
  /* v62.6 A1c：占位号（小程序静默登录建的、没有真实手机号的号）有没有数据——零数据才自动并入手机号账号 */
  userDataCount: db.prepare(`SELECT (SELECT COUNT(*) FROM scores WHERE user_id = ?1) AS scores,
                               (SELECT COUNT(*) FROM favorites WHERE user_id = ?1) + (SELECT COUNT(*) FROM likes WHERE user_id = ?1)
                               + (SELECT COUNT(*) FROM shelf WHERE user_id = ?1) + (SELECT COUNT(*) FROM collections WHERE user_id = ?1) AS marks,
                               (SELECT COUNT(*) FROM entitlements WHERE user_id = ?1) + (SELECT COUNT(*) FROM orders WHERE user_id = ?1) AS paid`),
  userRetire:   db.prepare('UPDATE users SET wx_openid = NULL, wx_unionid = NULL, deleted_at = ?, tok_ver = tok_ver + 1 WHERE id = ?'),
  userTakeWx:   db.prepare('UPDATE users SET wx_openid = COALESCE(?, wx_openid), wx_unionid = COALESCE(?, wx_unionid) WHERE id = ?'),   // 退出所有设备/风控：作废该用户全部已签发 JWT
  // v43.6 微信登录（unionid 优先匹配，openid 兜底；合成占位 phone 满足 NOT NULL/UNIQUE）
  userByUnionid:  db.prepare('SELECT * FROM users WHERE wx_unionid = ?'),
  userByWxOpenid: db.prepare('SELECT * FROM users WHERE wx_openid = ?'),
  userCreateWx:   db.prepare('INSERT INTO users(id,phone,wx_openid,wx_unionid,nickname,avatar,created_at) VALUES(?,?,?,?,?,?,?)'),
  userBindWx:     db.prepare('UPDATE users SET wx_openid=COALESCE(?,wx_openid), wx_unionid=COALESCE(?,wx_unionid) WHERE id=?'),
  userFillAvatar: db.prepare("UPDATE users SET avatar=CASE WHEN avatar='' THEN ? ELSE avatar END WHERE id=?"),
  // 验证码与频控
  otpGet:       db.prepare('SELECT * FROM otp WHERE phone = ?'),
  otpUpsert:    db.prepare(`INSERT INTO otp(phone,code_hash,expires_at,attempts,day,day_count,last_sent_at)
                            VALUES(?,?,?,0,?,?,?)
                            ON CONFLICT(phone) DO UPDATE SET code_hash=excluded.code_hash,
                              expires_at=excluded.expires_at, attempts=0, day=excluded.day,
                              day_count=excluded.day_count, last_sent_at=excluded.last_sent_at`),
  otpAttempt:   db.prepare('UPDATE otp SET attempts = attempts + 1 WHERE phone = ?'),
  otpDelete:    db.prepare('DELETE FROM otp WHERE phone = ?'),
  ipQuotaGet:   db.prepare('SELECT count FROM ip_quota WHERE ip = ? AND day = ?'),
  ipQuotaBump:  db.prepare(`INSERT INTO ip_quota(ip,day,count) VALUES(?,?,1)
                            ON CONFLICT(ip,day) DO UPDATE SET count = count + 1`),
  /* v60.8 所有「秒级时间戳 DESC + LIMIT」的列表一律补 rowid DESC 破并列：
     created_at/updated_at 只到秒，同秒多行的相对顺序在 SQL 里是未定义的，
     叠加 LIMIT 就会从窗口里随机丢行（管理端少看到一条订单/一次审计）。
     rowid 是插入序，既确定又正好等于「谁先发生」。 */
  // 谱面
  /* v62.5 A1b：pub_dirty＝已发布且草稿与快照不同（「有未发布修改」）；rev_status/rev_note＝更新审核状态与驳回原因 */
  /* 期 1a §3.18：只增 takedown_by / takedown_note / takedown_lock / purge_at（创作者中心显示「平台下架 · 原因」「已锁定」；旧字段与顺序不变） */
  scoreList:    db.prepare(`SELECT id,title,singer,status,review_note,updated_at,created_at,thumb_at,rev_status,rev_note,
                              CASE WHEN status = 'published' AND (pub_data IS NOT data OR pub_title IS NOT title OR pub_singer IS NOT singer OR pub_thumb_at IS NOT thumb_at) THEN 1 ELSE 0 END AS pub_dirty,
                              takedown_by,takedown_note,takedown_lock,purge_at
                            FROM scores WHERE user_id = ? ORDER BY updated_at DESC`),
  /* v60.6 起显式列而非 SELECT *：thumb 是 BLOB，随 `{...s}` 进 JSON 会被序列化成
     {"0":82,"1":73,…} 的巨型对象（体积翻十几倍且客户端无用）。只取 thumb_at 供前端判断有无缩图。 */
  scoreGet:     db.prepare(`SELECT id,user_id,title,singer,status,review_note,data,updated_at,created_at,thumb_at,rev_status,rev_note,
                              CASE WHEN status = 'published' AND (pub_data IS NOT data OR pub_title IS NOT title OR pub_singer IS NOT singer OR pub_thumb_at IS NOT thumb_at) THEN 1 ELSE 0 END AS pub_dirty,
                              takedown_by,takedown_note,takedown_lock,purge_at
                            FROM scores WHERE id = ?`),
  /* 用草稿刷新快照（过审 / 管理员直发 / 管理员改自己已发布的谱），同时清掉更新审核状态 */
  scoreSnap:    db.prepare(`UPDATE scores SET pub_data = data, pub_title = title, pub_singer = singer,
                              pub_author = (SELECT nickname FROM users WHERE users.id = scores.user_id),
                              pub_thumb = thumb, pub_thumb_mime = thumb_mime, pub_thumb_at = thumb_at, pub_at = ?,
                              rev_status = '', rev_note = '' WHERE id = ?`),
  scoreRevSet:  db.prepare('UPDATE scores SET rev_status = ?, rev_note = ? WHERE id = ?'),
  scorePubThumb:db.prepare('UPDATE scores SET pub_thumb = thumb, pub_thumb_mime = thumb_mime, pub_thumb_at = thumb_at WHERE id = ?'),
  scoreCount:   db.prepare('SELECT COUNT(*) AS n FROM scores WHERE user_id = ?'),
  scoreUpsert:  db.prepare(`INSERT INTO scores(id,user_id,title,singer,data,updated_at,created_at)
                            VALUES(?,?,?,?,?,?,?)
                            ON CONFLICT(id) DO UPDATE SET title=excluded.title, singer=excluded.singer,
                              data=excluded.data, updated_at=excluded.updated_at`),
  scoreDelete:  db.prepare('DELETE FROM scores WHERE id = ? AND user_id = ?'),
  scoreSetStatus: db.prepare('UPDATE scores SET status = ? WHERE id = ? AND user_id = ?'),
  /* v60.6 缩图：写入只认本人（server.js 先查 ownership），读取按发布态放行 */
  scoreThumbSet: db.prepare('UPDATE scores SET thumb = ?, thumb_mime = ?, thumb_at = ? WHERE id = ? AND user_id = ?'),
  scoreThumbGet: db.prepare("SELECT pub_thumb AS thumb, pub_thumb_mime AS thumb_mime, pub_thumb_at AS thumb_at FROM scores WHERE id = ? AND status = 'published'"),   /* v62.5 只外发快照缩图 */
  // 公开谱库（谱库 puku，无需登录）
  // 含 data 以便服务端算封面/类型；库规模变大时可另建轻量查询（见 server.js pubShape 注释）
  // thumb_at 只取时间戳不取 BLOB——列表接口若带上二进制会撑爆 JSON
  /* v62.5 A1b：公开端一律读快照列（标题/演唱/署名/谱面/缩图/上架时间），不受作者此后的草稿与改昵称影响
     期 1a §2.9：喂给 pubShape 的五条（pubList / pubAll / pubSearchAll / favCards / likeCards）只增选 s.kind_ovr——pubShape 套后台谱种覆盖、不放进响应 */
  pubList:     db.prepare(`SELECT s.id,s.pub_title AS title,s.pub_singer AS singer,s.pub_author AS author,s.pub_at AS updated_at,s.pub_thumb_at AS thumb_at,s.pub_data AS data,s.views,s.kind_ovr,
                            (SELECT COUNT(*) FROM likes l WHERE l.score_id=s.id) AS likes,
                            (SELECT COUNT(*) FROM favorites f WHERE f.score_id=s.id) AS favs
                            FROM scores s JOIN users u ON u.id = s.user_id
                            WHERE s.status = 'published' AND s.pub_data IS NOT NULL ORDER BY s.pub_at DESC, s.rowid DESC LIMIT 200`),
  pubGet:       db.prepare(`SELECT s.id,s.pub_title AS title,s.pub_singer AS singer,s.pub_author AS author,s.pub_data AS data,s.pub_at AS updated_at,s.pub_thumb_at AS thumb_at,s.views,
                            (SELECT COUNT(*) FROM likes l WHERE l.score_id=s.id) AS likes,
                            (SELECT COUNT(*) FROM favorites f WHERE f.score_id=s.id) AS favs
                            FROM scores s JOIN users u ON u.id = s.user_id
                            WHERE s.id = ? AND s.status = 'published' AND s.pub_data IS NOT NULL`),
  /* v62.7 A6（P1-34）谱库 200 首上限止血：目录/sitemap 走不带 LIMIT、不取 data 的轻量索引；相关推荐/搜索/收藏卡片各走带条件的小查询，
     不再每次把最新 200 份谱面整份解析一遍（第 201 首起搜不到、不进 sitemap、老收藏从个人中心消失） */
  pubIndex:     db.prepare(`SELECT id, pub_title AS title, pub_singer AS singer, pub_at AS updated_at FROM scores
                            WHERE status = 'published' AND pub_data IS NOT NULL ORDER BY pub_at DESC, rowid DESC`),
  pubRelated:   db.prepare(`SELECT id, pub_title AS title, pub_singer AS singer FROM scores
                            WHERE status = 'published' AND pub_data IS NOT NULL AND id <> ?1
                            ORDER BY (?2 <> '' AND pub_singer = ?2) DESC, pub_at DESC, rowid DESC LIMIT 8`),
  pubSearch:    db.prepare(`SELECT s.id,s.pub_title AS title,s.pub_singer AS singer,s.pub_author AS author,s.pub_at AS updated_at,s.pub_thumb_at AS thumb_at,s.pub_data AS data,s.views,
                            (SELECT COUNT(*) FROM likes l WHERE l.score_id=s.id) AS likes,
                            (SELECT COUNT(*) FROM favorites f WHERE f.score_id=s.id) AS favs
                            FROM scores s WHERE s.status = 'published' AND s.pub_data IS NOT NULL
                              AND (s.pub_title LIKE ?1 ESCAPE '\\' OR s.pub_singer LIKE ?1 ESCAPE '\\' OR s.pub_author LIKE ?1 ESCAPE '\\')
                            ORDER BY s.pub_at DESC, s.rowid DESC LIMIT ?2 OFFSET ?3`),
  pubSearchCount: db.prepare(`SELECT COUNT(*) AS n FROM scores WHERE status = 'published' AND pub_data IS NOT NULL
                              AND (pub_title LIKE ?1 ESCAPE '\\' OR pub_singer LIKE ?1 ESCAPE '\\' OR pub_author LIKE ?1 ESCAPE '\\')`),
  pubTotal:     db.prepare("SELECT COUNT(*) AS n FROM scores WHERE status = 'published' AND pub_data IS NOT NULL"),
  /* 分类升级 P0（方案 docs/design-2026-11-taxonomy §十四）：按谱种 / 二级 / 乐器筛**全库**（谱种由谱面推断，SQL 里没有列——P4 再加快照列 pub_pz…），
     所以取全部已发布谱（同 pubList 的列、不带 LIMIT）交给 server.js 用 PQ_KIND.pzMatch 筛、分页；pubShapeData 的 shapeCache 免掉重复解析。
     pubSearchAll＝带关键词时同一口径；pubStamp＝/api/pub/cats 计数缓存的作废戳（上架 / 下架 / 重新发布都会改变篇数或最新发布时间） */
  pubAll:       db.prepare(`SELECT s.id,s.pub_title AS title,s.pub_singer AS singer,s.pub_author AS author,s.pub_at AS updated_at,s.pub_thumb_at AS thumb_at,s.pub_data AS data,s.views,s.kind_ovr,
                            (SELECT COUNT(*) FROM likes l WHERE l.score_id=s.id) AS likes,
                            (SELECT COUNT(*) FROM favorites f WHERE f.score_id=s.id) AS favs
                            FROM scores s WHERE s.status = 'published' AND s.pub_data IS NOT NULL ORDER BY s.pub_at DESC, s.rowid DESC`),
  pubSearchAll: db.prepare(`SELECT s.id,s.pub_title AS title,s.pub_singer AS singer,s.pub_author AS author,s.pub_at AS updated_at,s.pub_thumb_at AS thumb_at,s.pub_data AS data,s.views,s.kind_ovr,
                            (SELECT COUNT(*) FROM likes l WHERE l.score_id=s.id) AS likes,
                            (SELECT COUNT(*) FROM favorites f WHERE f.score_id=s.id) AS favs
                            FROM scores s WHERE s.status = 'published' AND s.pub_data IS NOT NULL
                              AND (s.pub_title LIKE ?1 ESCAPE '\\' OR s.pub_singer LIKE ?1 ESCAPE '\\' OR s.pub_author LIKE ?1 ESCAPE '\\')
                            ORDER BY s.pub_at DESC, s.rowid DESC`),
  pubStamp:     db.prepare("SELECT COUNT(*) AS n, MAX(pub_at) AS t FROM scores WHERE status = 'published' AND pub_data IS NOT NULL"),
  /* v62.9 A4 */
  reserveAdd:   db.prepare('INSERT OR IGNORE INTO reservations(user_id,kind,created_at) VALUES(?,?,?)'),
  reserveMine:  db.prepare('SELECT kind, created_at FROM reservations WHERE user_id = ?'),
  reserveCount: db.prepare('SELECT kind, COUNT(*) AS n FROM reservations GROUP BY kind'),
  reportAdd:    db.prepare('INSERT OR IGNORE INTO reports(score_id,user_id,who,reason,note,created_at) VALUES(?,?,?,?,?,?)'),
  reportOpen:   db.prepare(`SELECT r.id, r.score_id, r.reason, r.note, r.created_at, s.pub_title AS title, s.status,
                              (SELECT COUNT(*) FROM reports r2 WHERE r2.score_id = r.score_id AND r2.status = 'open') AS n
                            FROM reports r LEFT JOIN scores s ON s.id = r.score_id
                            WHERE r.status = 'open' ORDER BY r.created_at DESC, r.id DESC LIMIT ?`),
  reportOpenCount: db.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
  reportClose:  db.prepare("UPDATE reports SET status = 'closed', handled_at = ?, handled_by = ? WHERE score_id = ? AND status = 'open'"),
  /* 某权益已售出/已兑换的明细（负责人核查考编包零交付订单用） */
  entSoldOrders: db.prepare("SELECT id, user_id, amount_fen, channel, status, created_at, paid_at FROM orders WHERE kind = ? AND status = 'paid' ORDER BY created_at"),
  entUsedCodes: db.prepare('SELECT code, used_by, used_at FROM redeem_codes WHERE kind = ? AND used_by IS NOT NULL ORDER BY used_at'),
  favCards:     db.prepare(`SELECT s.id,s.pub_title AS title,s.pub_singer AS singer,s.pub_author AS author,s.pub_at AS updated_at,s.pub_thumb_at AS thumb_at,s.pub_data AS data,s.views,s.kind_ovr,
                            (SELECT COUNT(*) FROM likes l WHERE l.score_id=s.id) AS likes,
                            (SELECT COUNT(*) FROM favorites f2 WHERE f2.score_id=s.id) AS favs
                            FROM favorites f JOIN scores s ON s.id = f.score_id
                            WHERE f.user_id = ? AND s.status = 'published' AND s.pub_data IS NOT NULL ORDER BY f.created_at DESC LIMIT 500`),
  likeCards:    db.prepare(`SELECT s.id,s.pub_title AS title,s.pub_singer AS singer,s.pub_author AS author,s.pub_at AS updated_at,s.pub_thumb_at AS thumb_at,s.pub_data AS data,s.views,s.kind_ovr,
                            (SELECT COUNT(*) FROM likes l2 WHERE l2.score_id=s.id) AS likes,
                            (SELECT COUNT(*) FROM favorites f WHERE f.score_id=s.id) AS favs
                            FROM likes l JOIN scores s ON s.id = l.score_id
                            WHERE l.user_id = ? AND s.status = 'published' AND s.pub_data IS NOT NULL ORDER BY l.created_at DESC LIMIT 500`),
  viewInc:      db.prepare("UPDATE scores SET views = views + 1 WHERE id = ? AND status = 'published'"),
  pubCount:     db.prepare("SELECT COUNT(*) AS n FROM scores WHERE status = 'published'"),
  scoreUnref:   db.prepare(`DELETE FROM favorites WHERE score_id = ?;`),
  // 收藏
  favList:      db.prepare(`SELECT s.id,s.title,s.singer,s.status,s.updated_at,f.created_at AS faved_at
                            FROM favorites f JOIN scores s ON s.id = f.score_id
                            WHERE f.user_id = ? ORDER BY f.created_at DESC`),
  favPut:       db.prepare('INSERT OR IGNORE INTO favorites(user_id,score_id,created_at) VALUES(?,?,?)'),
  favDel:       db.prepare('DELETE FROM favorites WHERE user_id = ? AND score_id = ?'),
  favDelByScore:   db.prepare('DELETE FROM favorites WHERE score_id = ?'),
  // v60.97 点赞（结构同收藏：user_id+score_id 主键幂等）
  likeList:     db.prepare(`SELECT s.id,s.title,s.singer,s.status,s.updated_at,l.created_at AS liked_at
                            FROM likes l JOIN scores s ON s.id = l.score_id
                            WHERE l.user_id = ? ORDER BY l.created_at DESC`),
  likePut:      db.prepare('INSERT OR IGNORE INTO likes(user_id,score_id,created_at) VALUES(?,?,?)'),
  likeDel:      db.prepare('DELETE FROM likes WHERE user_id = ? AND score_id = ?'),
  likeDelByScore:  db.prepare('DELETE FROM likes WHERE score_id = ?'),
  // 谱架
  shelfList:    db.prepare(`SELECT s.id,s.title,s.singer,s.status,s.updated_at,h.progress,h.sort,h.created_at AS added_at
                            FROM shelf h JOIN scores s ON s.id = h.score_id
                            WHERE h.user_id = ? ORDER BY h.sort, h.created_at DESC`),
  shelfPut:     db.prepare('INSERT OR IGNORE INTO shelf(user_id,score_id,created_at) VALUES(?,?,?)'),
  shelfProg:    db.prepare('UPDATE shelf SET progress = ? WHERE user_id = ? AND score_id = ?'),
  shelfDel:     db.prepare('DELETE FROM shelf WHERE user_id = ? AND score_id = ?'),
  shelfDelByScore: db.prepare('DELETE FROM shelf WHERE score_id = ?'),
  // 谱集
  collList:     db.prepare(`SELECT c.id,c.name,c.created_at,COUNT(i.score_id) AS items
                            FROM collections c LEFT JOIN collection_items i ON i.collection_id = c.id
                            WHERE c.user_id = ? GROUP BY c.id ORDER BY c.created_at DESC`),
  collGet:      db.prepare('SELECT * FROM collections WHERE id = ? AND user_id = ?'),
  collCount:    db.prepare('SELECT COUNT(*) AS n FROM collections WHERE user_id = ?'),
  collCreate:   db.prepare('INSERT INTO collections(id,user_id,name,created_at) VALUES(?,?,?,?)'),
  collRename:   db.prepare('UPDATE collections SET name = ? WHERE id = ? AND user_id = ?'),
  collDelete:   db.prepare('DELETE FROM collections WHERE id = ? AND user_id = ?'),
  collItems:    db.prepare(`SELECT s.id,s.title,s.singer,s.status,s.updated_at
                            FROM collection_items i JOIN scores s ON s.id = i.score_id
                            WHERE i.collection_id = ? ORDER BY i.sort, i.created_at`),
  collItemCount:db.prepare('SELECT COUNT(*) AS n FROM collection_items WHERE collection_id = ?'),
  collItemPut:  db.prepare('INSERT OR IGNORE INTO collection_items(collection_id,score_id,created_at) VALUES(?,?,?)'),
  collItemDel:  db.prepare('DELETE FROM collection_items WHERE collection_id = ? AND score_id = ?'),
  collItemsDelByColl:  db.prepare('DELETE FROM collection_items WHERE collection_id = ?'),
  collItemsDelByScore: db.prepare('DELETE FROM collection_items WHERE score_id = ?'),
  // v45.3 权益 / 订单 / 兑换码 / 埋点
  entList:      db.prepare('SELECT kind,expires_at,source,created_at FROM entitlements WHERE user_id = ? ORDER BY created_at DESC'),
  entActive:    db.prepare('SELECT * FROM entitlements WHERE user_id = ? AND kind = ? AND (expires_at = 0 OR expires_at > ?) ORDER BY expires_at DESC LIMIT 1'),
  entAdd:       db.prepare('INSERT INTO entitlements(id,user_id,kind,expires_at,source,created_at) VALUES(?,?,?,?,?,?)'),
  entDel:       db.prepare('DELETE FROM entitlements WHERE user_id = ? AND kind = ?'),
  orderCreate:  db.prepare('INSERT INTO orders(id,user_id,kind,amount_fen,channel,out_trade_no,status,created_at,paid_at) VALUES(?,?,?,?,?,?,?,?,?)'),
  orderGet:     db.prepare('SELECT * FROM orders WHERE id = ?'),
  orderByOtn:   db.prepare('SELECT * FROM orders WHERE out_trade_no = ?'),
  orderMarkPaid:db.prepare("UPDATE orders SET status='paid', paid_at=? WHERE id=? AND status='pending'"),   // 幂等：仅 pending→paid
  orderList:    db.prepare('SELECT * FROM orders ORDER BY created_at DESC, rowid DESC LIMIT ?'),
  orderByUser:  db.prepare('SELECT id,kind,amount_fen,channel,status,created_at,paid_at FROM orders WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50'),
  redeemGet:    db.prepare('SELECT * FROM redeem_codes WHERE code = ?'),
  redeemUse:    db.prepare('UPDATE redeem_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL'),
  redeemAdd:    db.prepare('INSERT INTO redeem_codes(code,kind,days,created_at) VALUES(?,?,?,?)'),
  redeemList:   db.prepare('SELECT * FROM redeem_codes ORDER BY created_at DESC, rowid DESC LIMIT ?'),
  eventAdd:     db.prepare('INSERT INTO events(user_id,name,meta,created_at) VALUES(?,?,?,?)'),
  eventStats:   db.prepare('SELECT name, COUNT(*) AS n FROM events WHERE created_at > ? GROUP BY name ORDER BY n DESC'),
  /* v63.4 A7：带去重人数 u（user_id 优先，否则 anon_id；都没有的历史行不计人数）
     v68.2：两条都不含 ui_cmd（编辑器界面命令，量大）——后台漏斗只取前 8 名，ui_cmd 会把北极星事件挤出去；
     eventScan（北极星 / 访客 / 留存）的口径与 v68.2 之前保持一致（每次打开编辑器都有 visit，界面命令不增加活跃日），也省掉逐行扫描 */
  eventStatsU:  db.prepare("SELECT name, COUNT(*) AS n, COUNT(DISTINCT COALESCE(user_id, 'a:' || anon_id)) AS u FROM events WHERE created_at > ? AND name <> 'ui_cmd' GROUP BY name ORDER BY n DESC"),
  eventScan:    db.prepare("SELECT user_id, anon_id, name, created_at FROM events WHERE created_at > ? AND name <> 'ui_cmd' ORDER BY created_at"),
  /* v68.2 后台「界面」一行（计划 §5.3）：两个参数都传同一个起点时间。返回 [{k, u}]：
     k＝'mode:engrave' / 'mode:output'（ui_cmd 的 meta 以 mode: 开头，按 meta 分组、按人去重）＋ k＝'editors'（编辑器 zhipu 的 visit，按人去重＝编辑访客） */
  eventUiCmd7:  db.prepare("SELECT meta AS k, COUNT(DISTINCT COALESCE(user_id, 'a:' || anon_id)) AS u FROM events WHERE name = 'ui_cmd' AND created_at > ? AND meta LIKE 'mode:%' GROUP BY meta"
    + " UNION ALL SELECT 'editors' AS k, COUNT(DISTINCT COALESCE(user_id, 'a:' || anon_id)) AS u FROM events WHERE name = 'visit' AND created_at > ? AND landing LIKE 'zhipu/%'"
    /* v68.2 收尾 ENG-6：flow＝7 日内发过任何 ui_cmd 的人（新外壳用户；手机 / 旧版布局 / 只开启动台的不在内）——「模式使用率」的窄口径分母 */
    + " UNION ALL SELECT 'flow' AS k, COUNT(DISTINCT COALESCE(user_id, 'a:' || anon_id)) AS u FROM events WHERE name = 'ui_cmd' AND created_at > ?"),
  /* 分类升级 P0（方案 §十二第 4 条 / 拍板 10「首访默认吉他弹唱，上线后用 create_stack 校准」）：create_stack 按 meta 原样分组（次数 / 按人去重），
     server.js createStack7 再按「用途:谱行:入口:打开用途:首次」逐段拆分合计；libCmd7＝谱库筛选点击（ui_cmd 的 lib: 前缀，P1 起有数），按 meta 分组 */
  eventCreateStack: db.prepare("SELECT meta AS k, COUNT(*) AS n, COUNT(DISTINCT COALESCE(user_id, 'a:' || anon_id)) AS u FROM events WHERE name = 'create_stack' AND created_at > ? GROUP BY meta"),
  eventUiLib:   db.prepare("SELECT meta AS k, COUNT(*) AS n, COUNT(DISTINCT COALESCE(user_id, 'a:' || anon_id)) AS u FROM events WHERE name = 'ui_cmd' AND created_at > ? AND meta LIKE 'lib:%' GROUP BY meta ORDER BY n DESC LIMIT 60"),
  eventAddX:    db.prepare('INSERT INTO events(user_id,name,meta,created_at,anon_id,src,landing) VALUES(?,?,?,?,?,?,?)'),
  /* v60.87 站内信。广播可见窗口＝近 90 天（server.js 传 cutoff）：老公告对所有人自然过期、
     新注册用户也能看到近期公告（若按注册时间过滤，注册前一天发的公告会被冤枉地藏掉）。
     read 用 LEFT JOIN 已读表判定；列表/未读数/一键已读三条 SQL 的可见范围口径必须一致。 */
  msgAdd:    db.prepare('INSERT INTO messages(user_id,kind,title,body,link,created_at) VALUES(?,?,?,?,?,?)'),
  msgGet:    db.prepare('SELECT * FROM messages WHERE id = ?'),
  msgList:   db.prepare(`SELECT m.id,m.kind,m.title,m.body,m.link,m.created_at,
                           CASE WHEN r.msg_id IS NULL THEN 0 ELSE 1 END AS read
                         FROM messages m LEFT JOIN msg_reads r ON r.msg_id = m.id AND r.user_id = ?
                         WHERE (m.user_id = ? OR (m.user_id IS NULL AND m.created_at >= ?))
                         ORDER BY m.created_at DESC, m.id DESC LIMIT ?`),
  msgUnread: db.prepare(`SELECT COUNT(*) AS n
                         FROM messages m LEFT JOIN msg_reads r ON r.msg_id = m.id AND r.user_id = ?
                         WHERE r.msg_id IS NULL AND (m.user_id = ? OR (m.user_id IS NULL AND m.created_at >= ?))`),
  msgRead:   db.prepare('INSERT OR IGNORE INTO msg_reads(user_id,msg_id,read_at) VALUES(?,?,?)'),
  msgReadAll:db.prepare(`INSERT OR IGNORE INTO msg_reads(user_id,msg_id,read_at)
                         SELECT ?, m.id, ? FROM messages m
                         WHERE (m.user_id = ? OR (m.user_id IS NULL AND m.created_at >= ?))`),
  /* v60.88 管理控制台：公告历史（含已读人数）与撤回 */
  msgBroadcasts: db.prepare(`SELECT m.id,m.title,m.body,m.link,m.created_at,COUNT(r.user_id) AS reads
                             FROM messages m LEFT JOIN msg_reads r ON r.msg_id = m.id
                             WHERE m.user_id IS NULL GROUP BY m.id
                             ORDER BY m.created_at DESC, m.id DESC LIMIT 50`),
  msgReadsDelByMsg: db.prepare('DELETE FROM msg_reads WHERE msg_id = ?'),
  msgDelBroadcast:  db.prepare('DELETE FROM messages WHERE id = ? AND user_id IS NULL'),
  // v60.90 课程
  courseListPub: db.prepare(`SELECT id,title,subtitle,instrument,level,weeks,intro,data,updated_at
                             FROM courses WHERE status='published' ORDER BY sort, created_at, rowid`),
  courseGetPub:  db.prepare(`SELECT id,title,subtitle,instrument,level,weeks,intro,data,updated_at
                             FROM courses WHERE id = ? AND status='published'`),
  courseGet:     db.prepare('SELECT * FROM courses WHERE id = ?'),
  /* v61.8 工作台列表带 data：渲染「N 章 · N 题」体量列（列表页量级小，整列带回可接受） */
  courseAll:     db.prepare('SELECT id,title,subtitle,instrument,level,weeks,status,sort,data,updated_at FROM courses ORDER BY sort, created_at, rowid'),
  courseCount:   db.prepare('SELECT COUNT(*) AS n FROM courses'),
  courseUpsert:  db.prepare(`INSERT INTO courses(id,user_id,title,subtitle,instrument,level,weeks,intro,sort,data,created_at,updated_at)
                             VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
                             ON CONFLICT(id) DO UPDATE SET title=excluded.title, subtitle=excluded.subtitle,
                               instrument=excluded.instrument, level=excluded.level, weeks=excluded.weeks,
                               intro=excluded.intro, sort=excluded.sort, data=excluded.data, updated_at=excluded.updated_at`),
  courseSetStatus: db.prepare('UPDATE courses SET status = ?, updated_at = ? WHERE id = ?'),
  courseDelete:  db.prepare('DELETE FROM courses WHERE id = ?'),
  // v60.0 平台管理（全部只读或后台写，均需 role='admin'，见 server.js requireAdmin）
  userSearch:   db.prepare(`SELECT id,phone,nickname,avatar,role,created_at FROM users
                            WHERE phone LIKE ? OR nickname LIKE ? ORDER BY created_at DESC, rowid DESC LIMIT ?`),
  userRecent:   db.prepare("SELECT id,phone,nickname,avatar,role,created_at FROM users WHERE id <> 'sys0000' ORDER BY created_at DESC, rowid DESC LIMIT ?"),
  /* 平台方案期 0：系统账号 sys0000 是期 0 新建的审计用账号，旧口径计数把它排除（旧字段数值与之前一致） */
  userCount:    db.prepare("SELECT COUNT(*) AS n FROM users WHERE id <> 'sys0000'"),
  userCountRole:db.prepare("SELECT role, COUNT(*) AS n FROM users WHERE id <> 'sys0000' GROUP BY role"),
  /* 期 0 §1.2：手机号只接受完整 11 位精确匹配（此前 LIKE 片段可逐位猜号）；昵称仍按片段 */
  userByPhoneX: db.prepare('SELECT id,phone,nickname,avatar,role,created_at FROM users WHERE phone = ?'),
  userSearchNick: db.prepare(`SELECT id,phone,nickname,avatar,role,created_at FROM users
                            WHERE nickname LIKE ? AND id <> 'sys0000' ORDER BY created_at DESC, rowid DESC LIMIT ?`),
  /* 期 0 §4.1.4 统计卡新口径（*_v2，旧字段保留）：剔除软删除 / 官方 / 系统账号；UGC 谱剔除官方账号名下与 lib-* 公版谱；
     已支付只算 amount_fen>0（CLI grant / 兑换码写的 0 元 paid 单另计 free） */
  userCountV2:  db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(created_at > ?),0) AS new7, COALESCE(SUM(role = 'creator'),0) AS creators, COALESCE(SUM(role = 'admin'),0) AS admins
                            FROM users WHERE deleted_at IS NULL AND phone NOT IN ('00000000000', 'sys:cli')`),
  scoreCountV2: db.prepare(`SELECT status, COUNT(*) AS n, COALESCE(SUM(status = 'published' AND rev_status = 'pending'),0) AS rev FROM scores
                            WHERE id NOT LIKE 'lib-%' AND user_id NOT IN (SELECT id FROM users WHERE phone IN ('00000000000', 'sys:cli')) GROUP BY status`),
  libCountV2:   db.prepare("SELECT COUNT(*) AS n FROM scores WHERE id LIKE 'lib-%' AND status = 'published'"),
  orderPaidV2:  db.prepare(`SELECT COALESCE(SUM(amount_fen > 0),0) AS n, COALESCE(SUM(CASE WHEN amount_fen > 0 THEN amount_fen ELSE 0 END),0) AS fen,
                            COALESCE(SUM(amount_fen = 0),0) AS free FROM orders WHERE status = 'paid'`),
  scoreCountAll:db.prepare('SELECT COUNT(*) AS n FROM scores'),
  scoreCountBySt:db.prepare('SELECT status, COUNT(*) AS n FROM scores GROUP BY status'),
  revPendingCount: db.prepare("SELECT COUNT(*) AS n FROM scores WHERE status = 'published' AND rev_status = 'pending'"),
  // 审核队列：待审 + 最近处理（含作者昵称/手机号，便于甄别）
  /* v62.5 A1b：待审队列同时列出「已发布谱的更新审核」（revision=1，审的是草稿，公开端仍是旧快照） */
  reviewList:   db.prepare(`SELECT s.id,s.title,s.singer,s.status,s.review_note,s.updated_at,s.rev_status,s.rev_note,
                              CASE WHEN s.status = 'published' AND s.rev_status = 'pending' THEN 1 ELSE 0 END AS revision,
                              u.id AS user_id,u.nickname AS author,u.phone,s.rowid AS rid,s.pub_at
                            FROM scores s JOIN users u ON u.id = s.user_id
                            WHERE s.status = ?1 OR (?1 = 'pending' AND s.status = 'published' AND s.rev_status = 'pending')
                            ORDER BY s.updated_at DESC, s.rowid DESC LIMIT ?2`),
  /* 期 0 §6.5 keyset 分页：cursor＝<排序时间>:<rowid>（上一页最后一行），只取轻字段（不选 data / pub_data / 缩图）。
     sort=updated（默认，与不带参数时同序）/ pub_at（按上架时间，作者改草稿不会让行在页间跳动） */
  reviewPageUpd: db.prepare(`SELECT s.id,s.title,s.singer,s.status,s.review_note,s.updated_at,s.rev_status,s.rev_note,
                              CASE WHEN s.status = 'published' AND s.rev_status = 'pending' THEN 1 ELSE 0 END AS revision,
                              u.id AS user_id,u.nickname AS author,u.phone,s.rowid AS rid,s.pub_at
                            FROM scores s JOIN users u ON u.id = s.user_id
                            WHERE (s.status = ?1 OR (?1 = 'pending' AND s.status = 'published' AND s.rev_status = 'pending'))
                              AND (s.updated_at < ?2 OR (s.updated_at = ?2 AND s.rowid < ?3))
                            ORDER BY s.updated_at DESC, s.rowid DESC LIMIT ?4`),
  reviewListPub: db.prepare(`SELECT s.id,s.title,s.singer,s.status,s.review_note,s.updated_at,s.rev_status,s.rev_note,
                              CASE WHEN s.status = 'published' AND s.rev_status = 'pending' THEN 1 ELSE 0 END AS revision,
                              u.id AS user_id,u.nickname AS author,u.phone,s.rowid AS rid,s.pub_at
                            FROM scores s JOIN users u ON u.id = s.user_id
                            WHERE (s.status = ?1 OR (?1 = 'pending' AND s.status = 'published' AND s.rev_status = 'pending'))
                              AND (COALESCE(s.pub_at,0) < ?2 OR (COALESCE(s.pub_at,0) = ?2 AND s.rowid < ?3))
                            ORDER BY COALESCE(s.pub_at,0) DESC, s.rowid DESC LIMIT ?4`),
  scoreReview:  db.prepare('UPDATE scores SET status = ?, review_note = ? WHERE id = ?'),   // 管理员改状态：不带 user_id 约束
  orderPaidAgg: db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount_fen),0) AS fen FROM orders WHERE status='paid'"),
  adminLogAdd:  db.prepare('INSERT INTO admin_logs(admin_id,action,target,detail,created_at) VALUES(?,?,?,?,?)'),
  adminLogAddX: db.prepare('INSERT INTO admin_logs(admin_id,action,target,detail,created_at,via,actor,ok,ip,ua) VALUES(?,?,?,?,?,?,?,?,?,?)'),
  /* 期 0：审核预览令牌 / 演练记录 / 探针 / 清理 */
  rtAdd:        db.prepare('INSERT INTO review_tickets(h,score_id,user_id,exp,uses,created_at) VALUES(?,?,?,?,0,?)'),
  rtGet:        db.prepare('SELECT * FROM review_tickets WHERE h = ?'),
  rtUse:        db.prepare('UPDATE review_tickets SET uses = uses + 1 WHERE h = ? AND uses < ? AND exp > ?'),
  rtPurge:      db.prepare('DELETE FROM review_tickets WHERE exp < ?'),
  ipQuotaPurge: db.prepare('DELETE FROM ip_quota WHERE day < ?'),
  drillAdd:     db.prepare('INSERT INTO ops_drills(at,by,kind,rto_sec,result,note) VALUES(?,?,?,?,?,?)'),
  drillList:    db.prepare('SELECT * FROM ops_drills ORDER BY at DESC, id DESC LIMIT ?'),
  probeWrite:   db.prepare('INSERT INTO sys_probe(k,at) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET at = excluded.at'),
  /* 期 0 北极星新口径（§4.1.4，D5）与建谱人数去重：现场只算 7 天 */
  eventScanX:   db.prepare("SELECT user_id, anon_id, name, meta FROM events WHERE created_at > ? AND name IN ('export_png','export_mxl','export_mid','export_icard','print_dialog','publish')"),
  eventCreateStackP: db.prepare("SELECT DISTINCT meta AS k, COALESCE(user_id, 'a:' || anon_id) AS p FROM events WHERE name = 'create_stack' AND created_at > ?"),
  /* 匿名与账号的缝合（同 eventMetrics）：7 天窗口内同时带 user_id 与 anon_id 的事件 */
  eventLink7:   db.prepare('SELECT DISTINCT anon_id, user_id FROM events WHERE created_at > ? AND user_id IS NOT NULL AND anon_id IS NOT NULL'),
  adminLogList: db.prepare(`SELECT l.id,l.admin_id,l.action,l.target,l.detail,l.created_at,l.via,l.actor,l.ok,u.nickname AS admin_name,u.phone AS admin_phone
                            FROM admin_logs l JOIN users u ON u.id = l.admin_id
                            /* v60.8 加 id DESC 破同秒并列：created_at 是秒级，同一秒内的多条
                               操作靠它排序结果是未定义的——审计日志要求严格时序，且 CI 快机器上
                               一批管理动作常落在同一秒，会让「最近 N 条」随机丢条（实测踩到）。
                               id 是 AUTOINCREMENT 严格单调，正好当插入序的 tie-breaker。 */
                            ORDER BY l.created_at DESC, l.id DESC LIMIT ?`),
  /* v70.7 审核修：后台审计列表缺省不含被拒请求（ok=0）——同上口径只多一个条件 */
  adminLogListOk: db.prepare(`SELECT l.id,l.admin_id,l.action,l.target,l.detail,l.created_at,l.via,l.actor,l.ok,u.nickname AS admin_name,u.phone AS admin_phone
                            FROM admin_logs l JOIN users u ON u.id = l.admin_id WHERE l.ok <> 0
                            ORDER BY l.created_at DESC, l.id DESC LIMIT ?`),
  /* ---------- 平台方案期 1a（docs/spec-2026-12-admin-1a.md）---------- */
  /* 审计写带权限点 perm 与请求 id req_id（§3.0 / 方案 §5.7）；audit() 用它 */
  adminLogAdd1a: db.prepare('INSERT INTO admin_logs(admin_id,action,target,detail,created_at,via,actor,ok,ip,ua,perm,req_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)'),
  /* 后台对一首谱的状态判定（不读 data / pub_data / 缩图二进制）：状态机前置、自操作、列表项口径都用它 */
  scoreState:   db.prepare(`SELECT id,user_id,title,singer,status,review_note,updated_at,created_at,rev_status,rev_note,pub_title,pub_singer,pub_at,
                              thumb_at,pub_thumb_at,sub_at,takedown_by,takedown_note,takedown_at,takedown_lock,purge_at,kind_pz,kind_sub,src_kind,kind_ovr,views
                            FROM scores WHERE id = ?`),
  scoreDataPair: db.prepare('SELECT data, pub_data FROM scores WHERE id = ?'),
  scoreDraftThumb: db.prepare('SELECT status, thumb, thumb_mime, thumb_at FROM scores WHERE id = ?'),
  /* 谱种 / 来源缓存（§2.2）：保存时现场算；覆盖在时只更新来源；其他改 data 的路径置 NULL 交给回填 */
  scoreKindOvrGet: db.prepare('SELECT kind_ovr FROM scores WHERE id = ?'),
  /* PUT 保存专用：谱种 / 来源缓存与草稿一起写（一行只重写一次——行里有 data / pub_data / 缩图等大字段，分两条 UPDATE 会把整行连溢出页写两遍） */
  scoreUpsertK: db.prepare(`INSERT INTO scores(id,user_id,title,singer,data,updated_at,created_at,kind_pz,kind_sub,src_kind)
                            VALUES(?,?,?,?,?,?,?,?,?,?)
                            ON CONFLICT(id) DO UPDATE SET title=excluded.title, singer=excluded.singer,
                              data=excluded.data, updated_at=excluded.updated_at,
                              kind_pz=excluded.kind_pz, kind_sub=excluded.kind_sub, src_kind=excluded.src_kind`),
  scoreKindSet: db.prepare('UPDATE scores SET kind_pz = ?, kind_sub = ?, src_kind = ? WHERE id = ?'),
  scoreSrcSet:  db.prepare('UPDATE scores SET src_kind = ? WHERE id = ?'),
  scoreKindOvrSet: db.prepare('UPDATE scores SET kind_ovr = ?, kind_pz = ?, kind_sub = ? WHERE id = ?'),
  scoreKindClear: db.prepare('UPDATE scores SET kind_pz = NULL, kind_sub = NULL, src_kind = NULL WHERE id = ?'),
  kindTodo:     db.prepare('SELECT rowid AS rid FROM scores WHERE kind_pz IS NULL LIMIT ?'),
  kindFrom:     db.prepare('SELECT rowid AS rid FROM scores WHERE rowid > ? ORDER BY rowid LIMIT ?'),
  kindRow:      db.prepare('SELECT id, data, kind_ovr FROM scores WHERE rowid = ?'),
  kindRowSet:   db.prepare('UPDATE scores SET kind_pz = ?, kind_sub = ?, src_kind = ? WHERE rowid = ?'),
  kindPending:  db.prepare('SELECT COUNT(*) AS n FROM scores WHERE kind_pz IS NULL'),
  kindAny:      db.prepare('SELECT 1 AS x FROM scores WHERE kind_pz IS NOT NULL LIMIT 1'),
  /* 提交审核时间（§2.4）与下架 / 回收状态机（§2.5）。后台操作一律不改 updated_at / data / title / singer / pub_* */
  scoreSubAt:   db.prepare('UPDATE scores SET sub_at = ? WHERE id = ?'),
  scoreTakedown: db.prepare(`UPDATE scores SET status = 'private', review_note = ?, rev_status = '', rev_note = '',
                              takedown_by = 'platform', takedown_note = ?, takedown_at = ?, takedown_lock = ? WHERE id = ?`),
  scoreTakedownKeep: db.prepare(`UPDATE scores SET status = 'private', review_note = ?, rev_status = '', rev_note = '',
                              takedown_by = 'platform', takedown_note = ?, takedown_at = ? WHERE id = ?`),   /* 旧 /review unpublish：锁不动 */
  scoreTakedownClear: db.prepare("UPDATE scores SET takedown_by = '', takedown_note = '', takedown_at = NULL, takedown_lock = 0 WHERE id = ?"),
  scoreRestore: db.prepare(`UPDATE scores SET status = 'published', review_note = '', takedown_by = '', takedown_note = '', takedown_at = NULL, takedown_lock = 0
                            WHERE id = ?`),
  scorePurgeSet: db.prepare('UPDATE scores SET purge_at = ? WHERE id = ?'),
  scoreOwnerTakedown: db.prepare("UPDATE scores SET takedown_by = 'owner', takedown_at = ? WHERE id = ? AND takedown_by <> 'platform'"),
  purgeDue:     db.prepare('SELECT id, user_id, title FROM scores WHERE purge_at IS NOT NULL AND purge_at <= ? ORDER BY purge_at LIMIT 500'),
  /* 运行时配置（§2.6） */
  setGet:       db.prepare('SELECT v, by, at FROM admin_settings WHERE k = ?'),
  setPut:       db.prepare('INSERT INTO admin_settings(k,v,by,at) VALUES(?,?,?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, by = excluded.by, at = excluded.at'),
  /* meta 计数（全走索引） */
  cntQueue:     db.prepare("SELECT (SELECT COUNT(*) FROM scores WHERE status = 'pending') + (SELECT COUNT(*) FROM scores WHERE rev_status = 'pending' AND status = 'published') AS n"),
  cntPlatform:  db.prepare("SELECT COUNT(*) AS n FROM scores WHERE takedown_by = 'platform' AND status = 'private' AND purge_at IS NULL"),
  cntRecycle:   db.prepare('SELECT COUNT(*) AS n FROM scores WHERE purge_at IS NOT NULL'),
  officialId:   db.prepare("SELECT id FROM users WHERE phone = '00000000000'"),
  /* 单首历史（§3.6）：审计（不含被拒）与举报（不出举报人身份），各新到旧 ≤50 */
  logsByTarget: db.prepare(`SELECT l.id, l.created_at AS at, l.action, l.via, l.detail, l.admin_id, u.nickname
                            FROM admin_logs l LEFT JOIN users u ON u.id = l.admin_id
                            WHERE l.target = ? AND l.ok <> 0 ORDER BY l.created_at DESC, l.id DESC LIMIT 50`),
  reportsByScore: db.prepare('SELECT reason, note, status, created_at AS at FROM reports WHERE score_id = ? ORDER BY created_at DESC, id DESC LIMIT 50'),
  /* 期 1a 审核修（F2 / SEC-1 / D3；取代原先只认「到期清除 / 审核通过」的 lastPurgeApprove）：该 id 的平台处置类审计（新到旧）——作者删掉云端行再以同一 id 重传时，行上的下架 / 锁定 / 回收站记录已随旧行删除，
     server.js admHist() 据此判当初的处置（锁定 / 回收站里不能重新发布、平台下架过的重提标「重提」）。退回修改只认「同时下架」的；走 idx_adminlogs_target */
  /* 审核修第 2 轮（R1-LOCK-STUCK）：另取 cli:unlock（申诉成立后服务器命令行解锁，admin.js unlock）——admHist 认它为解锁 */
  admDecisive:  db.prepare(`SELECT action, detail, created_at FROM admin_logs WHERE target = ? AND ok <> 0
                              AND action IN ('unpublish', 'content:takedown', 'content:delete', 'content:purge', 'content:return', 'content:restore', 'approve', 'cli:unlock')
                              AND (action <> 'content:return' OR detail LIKE '% · 同时下架' OR detail LIKE '% · 同时下架 · 预览内')
                            ORDER BY created_at DESC, id DESC LIMIT 20`),
  /* 期 1a 审核修（SEC-2）：这位管理员在某时刻之后有没有为这首谱填过原因（view:score）——预览令牌签发后谱变成私有，读取时要它 */
  viewSince:    db.prepare("SELECT 1 AS x FROM admin_logs WHERE target = ? AND created_at >= ? AND action = 'view:score' AND admin_id = ? AND ok <> 0 LIMIT 1"),
  lastDeleteLog: db.prepare("SELECT detail, created_at FROM admin_logs WHERE target = ? AND ok <> 0 AND action = 'content:delete' ORDER BY created_at DESC, id DESC LIMIT 1"),
};

/* v45.3 兑换：单事务内 核销码 + 发权益 + 记 0 元订单（防并发重复兑换：redeemUse 带 used_by IS NULL 条件）。
   已有同类未过期权益时顺延（在现有到期时间上累加天数），买断类(days=0)直接给永久。 */
function redeemApply(code, userId) {
  const t = now();
  return tx(() => {   /* 期 0：改走可重入 tx（外层可再包一层与审计同提交） */
    const r = q.redeemUse.run(userId, t, code);
    if (!r.changes) return null;   // 码不存在或已被用（含并发竞争失败）——这一步什么也没写，提交即等于回滚
    const rc = q.redeemGet.get(code);
    let expires = 0;
    if (rc.days > 0) {
      const cur = q.entActive.get(userId, rc.kind, t);
      const base = (cur && cur.expires_at > t) ? cur.expires_at : t;
      expires = base + rc.days * 86400;
    }
    q.entAdd.run(crypto.randomUUID(), userId, rc.kind, expires, 'redeem:' + code, t);
    q.orderCreate.run(crypto.randomUUID(), userId, rc.kind, 0, 'redeem', null, 'paid', t, t);
    return { kind: rc.kind, expires_at: expires };
  });
}

/* v45.4 支付发货（单事务·幂等）：orderMarkPaid 仅 pending→paid 生效，重复回调/轮询不会二次发权益。
   entKind/days 由调用方按价目表传入（days=0 买断永久；否则同类未过期顺延）。 */
function fulfillOrder(orderId, entKind, days) {
  const t = now();
  return tx(() => {
    const r = q.orderMarkPaid.run(t, orderId);
    if (!r.changes) return false;   // 已发过货（或订单不存在/非 pending）——这一步什么也没写
    const o = q.orderGet.get(orderId);
    let expires = 0;
    if (days > 0) {
      const cur = q.entActive.get(o.user_id, entKind, t);
      expires = ((cur && cur.expires_at > t) ? cur.expires_at : t) + days * 86400;
    }
    q.entAdd.run(crypto.randomUUID(), o.user_id, entKind, expires, 'order:' + orderId, t);
    q.eventAdd.run(o.user_id, 'order_paid', o.kind, t);
    return true;
  });
}

/* Sprint0 安全：删除自有谱（事务）。调用方必须已校验 userId 拥有该谱。
   先清他人对该谱的收藏/谱架/谱集引用（外键完整性要求），再删本体；scoreDelete 带 user_id 二次保险。
   修复：原 DELETE 路由的级联删除按 score_id 全局执行且先于所有权校验，任意登录用户可清空所有人对任意公开谱的收藏/谱架。 */
/* v62.6 A1c 小程序占位号并入手机号账号（D-06：空号自动迁移；有数据的由用户在小程序确认页点「合并」才执行）。
   一个事务里搬完：谱面/谱集/权益/订单整行改归属；收藏/点赞/谱架/已读按主键去重并入；
   然后先废占位号（清 openid/unionid——unionid 有唯一索引，必须先腾位）、再把微信身份挂到手机号账号。 */
function mergeUserInto(oldId, newId, wxIds) {
  if (!oldId || !newId || oldId === newId) return false;
  const t = now();
  return tx(() => {
    for (const tb of ['scores', 'collections', 'entitlements', 'orders', 'events', 'messages'])
      db.prepare(`UPDATE ${tb} SET user_id = ? WHERE user_id = ?`).run(newId, oldId);
    db.prepare('INSERT OR IGNORE INTO favorites(user_id,score_id,created_at) SELECT ?,score_id,created_at FROM favorites WHERE user_id = ?').run(newId, oldId);
    db.prepare('INSERT OR IGNORE INTO likes(user_id,score_id,created_at) SELECT ?,score_id,created_at FROM likes WHERE user_id = ?').run(newId, oldId);
    db.prepare('INSERT OR IGNORE INTO shelf(user_id,score_id,progress,sort,created_at) SELECT ?,score_id,progress,sort,created_at FROM shelf WHERE user_id = ?').run(newId, oldId);
    db.prepare('INSERT OR IGNORE INTO msg_reads(user_id,msg_id,read_at) SELECT ?,msg_id,read_at FROM msg_reads WHERE user_id = ?').run(newId, oldId);
    for (const tb of ['favorites', 'likes', 'shelf', 'msg_reads']) db.prepare(`DELETE FROM ${tb} WHERE user_id = ?`).run(oldId);
    q.userRetire.run(t, oldId);
    if (wxIds && (wxIds.openid || wxIds.unionid)) q.userTakeWx.run(wxIds.openid || null, wxIds.unionid || null, newId);
    return true;
  });
}
function deleteScoreCascade(id, userId) {
  return tx(() => {
    q.collItemsDelByScore.run(id);
    q.favDelByScore.run(id);
    q.likeDelByScore.run(id);
    q.shelfDelByScore.run(id);
    return q.scoreDelete.run(id, userId);
  });
}

/* v60.88 撤回公告（事务）：先清已读记录（外键）再删本体；只删广播行（user_id IS NULL 条件在 SQL 里），
   定向消息不可经此删除。返回是否真的删了。 */
function retractBroadcast(id) {
  return tx(() => {
    q.msgReadsDelByMsg.run(id);
    return q.msgDelBroadcast.run(id).changes > 0;
  });
}

/* 期 0 §5.7 审计写：admin_id 缺省＝系统账号；via 缺省 http；ok 缺省 1。**不吞错**——调用方放在 tx 里，审计失败＝业务回滚。
   被拒请求的 ok=0 记录由调用方 try/catch（记录拒绝本身不能变成 500）。 */
/* 期 1a：另带 perm（期 3 权限点，被拒行也写）与 req_id（请求 id，批量各行共享）——HTTP 侧由 server.js 从请求上下文自动填，CLI / 定时任务为空。
   o.at（审核修第 2 轮）：调用方已取好的时间点（秒）——要与同一请求里别的行对齐时用（审核预览令牌与它的 view:score），缺省现取 */
function audit(o) {
  return q.adminLogAdd1a.run(o.admin_id || SYS_ID, String(o.action || ''), String(o.target == null ? '' : o.target), String(o.detail == null ? '' : o.detail).slice(0, 2000),
    Number.isInteger(o.at) ? o.at : now(), o.via || 'http', o.actor ? String(o.actor).slice(0, 64) : null, o.ok === 0 ? 0 : 1, o.ip ? String(o.ip).slice(0, 64) : null, o.ua ? String(o.ua).slice(0, 120) : null,
    o.perm ? String(o.perm).slice(0, 40) : null, o.req_id ? String(o.req_id).slice(0, 40) : null);
}

/* ---------- 期 1a §3.3 后台曲谱列表：白名单片段拼 SQL（所有值走占位符），按 SQL 文本缓存 prepared statement ----------
   o＝{status, type, kind:{pz, sub}|null, src, official:0|1|null, officialId, owner, id, q, sort, cursor:{k, r}|null, limit}（server.js 已校验取值）。
   列表绝不选 data / pub_data / thumb / pub_thumb、不算 pub_dirty（要比较两个大字段）；收藏数走 idx_fav_score、未处理举报数走 idx_reports_dedupe。
   排序键进索引（附录 A 探针）：全部 / 驳回 / 私有 / 平台下架 / 作者下架按 updated_at 倒序；已上架按 pub_at 倒序（sort=updated 时 updated_at）；
   队列按 sub_at 升序（两路 UNION ALL 各走 idx_scores_sub / idx_scores_rev 按索引序合并）；回收站按 purge_at 升序。并列一律 rowid 破（与排序同向）。
   带谱种：按更新时间的走 idx_scores_kind、已上架按上架时间的走 idx_scores_kindpub；队列 / 回收站的谱种在行上判（一元 + 让它不去抢状态索引）。
   已上架的 keyset 不套 COALESCE(pub_at, 0)（套了用不上索引：2 万首 245ms 对 1.8ms）——已上架行的 pub_at 由 scoreSnap 与老库回填保证非空 */
const ADM_LIST_COLS = `s.rowid AS rid, s.id, s.title, s.pub_title, s.singer, s.status, s.rev_status, s.rev_note, s.review_note, s.user_id, u.nickname AS author,
  s.kind_pz, s.kind_sub, s.kind_ovr, s.src_kind, s.takedown_by, s.takedown_note, s.takedown_at, s.takedown_lock, s.purge_at,
  s.updated_at, s.pub_at, s.sub_at, s.views, s.thumb_at, s.pub_thumb_at, s.created_at,
  (SELECT COUNT(*) FROM favorites f WHERE f.score_id = s.id) AS favs,
  (SELECT COUNT(*) FROM reports r WHERE r.score_id = s.id AND r.status = 'open') AS reports`;
/* 「平台下架后重提」的第二种来源：这一行是作者删掉云端行（或到期清除）之后以同一 id 重传的——行上的下架记录已随旧行删除，按该 id 的审计判：
   最近一次「下架 / 删除 / 清除 / 同时下架的退回」比「审核通过 / 恢复上架」新，且发生在这一行建立之时或之前（之后的事件本来就写在行上）。
   「移出回收站」不算（谱仍停在平台下架）。与 server.js admHist() 同一口径（审核修 F2 / SEC-1 / D3；原先只认「到期清除」） */
const ADM_RESUB = `COALESCE((SELECT CASE WHEN l.action IN ('approve', 'content:restore') THEN 0 WHEN l.created_at <= s.created_at THEN 1 ELSE 0 END
  FROM admin_logs l WHERE l.target = s.id AND l.ok <> 0
    AND l.action IN ('unpublish', 'content:takedown', 'content:delete', 'content:purge', 'content:return', 'content:restore', 'approve')
    AND (l.action <> 'content:return' OR l.detail LIKE '% · 同时下架' OR l.detail LIKE '% · 同时下架 · 预览内')
    AND (l.action <> 'content:restore' OR l.detail NOT LIKE '% · 移出回收站')
  ORDER BY l.created_at DESC, l.id DESC LIMIT 1), 0) = 1`;
function adminScoreSql(o) {
  const st = o.status || 'all', P = [];
  const common = [];   /* 各状态共用的筛选（队列两路各套一遍） */
  const pushCommon = (kindPlain) => {
    const W = [], A = [];
    if (o.kind) {
      W.push((kindPlain ? 's.kind_pz' : '+s.kind_pz') + ' = ?'); A.push(o.kind.pz);
      if (o.kind.sub) { W.push('s.kind_sub = ?'); A.push(o.kind.sub); }
    }
    if (o.src) { W.push('s.src_kind = ?'); A.push(o.src); }
    if (o.official === 1) { W.push('s.user_id = ?'); A.push(o.officialId || ''); }
    else if (o.official === 0) { W.push('s.user_id <> ?'); A.push(o.officialId || ''); }
    if (o.owner) { W.push('s.user_id = ?'); A.push(o.owner); }
    if (o.id) { W.push('s.id = ?'); A.push(o.id); }   /* 审核修 F5：详情页直接打开时按 id 取这一项（列表项不含谱面，不要原因） */
    if (o.q) {
      /* 关键词：草稿标题 / 演唱 / 作者昵称（全表扫轻字段，2 万首约 77ms）。不搜上架标题 pub_title：它排在 pub_data 等大字段之后，
         逐行要穿过溢出页，2 万首 483ms（探针）；两者只在作者上架后改了标题、更新审核还没通过时不同（列表两个都显示） */
      const like = '%' + String(o.q).replace(/[\\%_]/g, c => '\\' + c) + '%';
      W.push("(s.title LIKE ? ESCAPE '\\' OR s.singer LIKE ? ESCAPE '\\' OR u.nickname LIKE ? ESCAPE '\\')");
      A.push(like, like, like);
    }
    return { W, A };
  };
  const lim = Math.max(1, Math.min(201, o.limit | 0 || 51));
  const FROM = 'FROM scores s LEFT JOIN users u ON u.id = s.user_id';
  if (st === 'queue') {
    /* 两路：待审（新发布 / 重提）走 idx_scores_sub；更新审核走 idx_scores_rev。keyset 升序（最老在前） */
    const arm = (base, extra) => {
      const c = pushCommon(false), W = [base].concat(extra || [], c.W), A = c.A.slice();
      if (o.cursor) { W.push('s.sub_at >= ? AND (s.sub_at > ? OR s.rowid > ?)'); A.push(o.cursor.k, o.cursor.k, o.cursor.r); }
      return { sql: `SELECT ${ADM_LIST_COLS} ${FROM} WHERE ${W.join(' AND ')}`, A };
    };
    const arms = [];
    if (o.type !== 'revision') {
      const ex = o.type === 'resubmit' ? [`(s.takedown_by = 'platform' OR ${ADM_RESUB})`]
        : o.type === 'new' ? [`s.takedown_by <> 'platform'`, `NOT ${ADM_RESUB}`] : [];
      arms.push(arm("s.status = 'pending'", ex));
    }
    if (!o.type || o.type === 'revision') arms.push(arm("s.rev_status = 'pending' AND s.status = 'published'"));
    arms.forEach(a => P.push(...a.A));
    P.push(lim);
    return { sql: arms.map(a => a.sql).join(' UNION ALL ') + ' ORDER BY sub_at ASC, rid ASC LIMIT ?', params: P };
  }
  let W = [], key, dir = 'DESC', kindPlain = true;
  if (st === 'all') key = 's.updated_at';
  else if (st === 'published') { W.push("s.status = 'published'"); key = o.sort === 'updated' ? 's.updated_at' : 's.pub_at'; }
  else if (st === 'rejected' || st === 'private') { W.push('s.status = ?'); P.push(st); key = 's.updated_at'; }
  else if (st === 'platform') { W.push("s.takedown_by = 'platform'", "s.status = 'private'", 's.purge_at IS NULL'); key = 's.updated_at'; }
  else if (st === 'owner') { W.push("s.takedown_by = 'owner'", "s.status = 'private'"); key = 's.updated_at'; }
  else if (st === 'recycle') { W.push('s.purge_at IS NOT NULL'); key = 's.purge_at'; dir = 'ASC'; kindPlain = false; }
  else throw new Error('adminScoreSql: status ' + st);
  const c = pushCommon(kindPlain);
  W = W.concat(c.W); P.push(...c.A);
  if (o.cursor) {
    if (dir === 'DESC') { W.push(`${key} <= ? AND (${key} < ? OR s.rowid < ?)`); }
    else { W.push(`${key} >= ? AND (${key} > ? OR s.rowid > ?)`); }
    P.push(o.cursor.k, o.cursor.k, o.cursor.r);
  }
  P.push(lim);
  return { sql: `SELECT ${ADM_LIST_COLS}, ${key} AS sortk ${FROM}${W.length ? ' WHERE ' + W.join(' AND ') : ''} ORDER BY ${key} ${dir}, s.rowid ${dir} LIMIT ?`, params: P };
}
const admStmts = new Map();
function adminScoreList(o) {
  const { sql, params } = adminScoreSql(o);
  let st = admStmts.get(sql);
  if (!st) { if (admStmts.size > 300) admStmts.clear(); st = db.prepare(sql); admStmts.set(sql, st); }
  return st.all(...params);
}

/* ---------- 期 1a §3.16 兑换码：生成逻辑抽成一个函数（server.js POST /api/admin/codes 与 admin.js gen-codes 共用，方案 §4.5） ----------
   写库并返回码表；码面 PYQ-XXXX-XXXX-XXXX（字母表剔除易混淆字符 0O1I）。调用方各自限 count / days 并写审计（同一 tx） */
const CODE_AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genCodeOne = () => 'PYQ-' + Array.from({ length: 3 }, () =>
  Array.from(crypto.randomBytes(4)).map(x => CODE_AB[x % CODE_AB.length]).join('')).join('-');
function genRedeemCodes(kind, days, count) {
  return tx(() => {
    const t = now(), codes = [];
    for (let i = 0; i < count; i++) {
      let code; do { code = genCodeOne(); } while (q.redeemGet.get(code));
      q.redeemAdd.run(code, kind, days, t);
      codes.push(code);
    }
    return codes;
  });
}
/* 兑换码列表：state＝all / unused / used，kind 精确，keyset（created_at, rowid）倒序；不带参数＝与期 0 同样的 100 条（只多 next 与 used_nick） */
const codeStmts = new Map();
function redeemPage(o) {
  const W = [], P = [];
  if (o.state === 'unused') W.push('c.used_by IS NULL');
  else if (o.state === 'used') W.push('c.used_by IS NOT NULL');
  if (o.kind) { W.push('c.kind = ?'); P.push(o.kind); }
  if (o.cursor) { W.push('c.created_at <= ? AND (c.created_at < ? OR c.rowid < ?)'); P.push(o.cursor.k, o.cursor.k, o.cursor.r); }
  P.push(o.limit + 1);
  const sql = `SELECT c.rowid AS rid, c.code, c.kind, c.days, c.used_by, c.used_at, c.created_at, u.nickname AS used_nick
    FROM redeem_codes c LEFT JOIN users u ON u.id = c.used_by${W.length ? ' WHERE ' + W.join(' AND ') : ''}
    ORDER BY c.created_at DESC, c.rowid DESC LIMIT ?`;
  let st = codeStmts.get(sql);
  if (!st) { st = db.prepare(sql); codeStmts.set(sql, st); }
  return st.all(...P);
}

/* v63.3 A5（评审团 P2-69 种子谱 / D-05）：官方示例谱内容单一来源——seedPublished 首次建库用，
   admin.js seed-fix 修订存量线上库用（只动官方账号、从未被人改过的同名谱）。
   《小星星》第 2、4 小节末是「5 -」「1 -」（二分音符），此前写成「5 0」与课程教的不一致；
   《欢乐颂》改用谱友圈示范词（通行译词未署译配者），第 4 小节按原曲「3· 2̲ 2 -」。 */
function seedDemoScores(){
  const mkVox = (arr) => arr.map(([deg,ly,dur,dot]) => ({dur:dur||4,dotted:!!dot,deg,acc:'',oct:0,lyrics:ly?[ly]:[],tie:false}));
  const song = (title, singer, rows) => ({
    v:3, title, singer, lyricist:'', composer:'', maker:'谱友圈官方',
    key:'C', beats:4, unit:4, tempo:90, capo:0, inst:'guitar',
    tabVoices:[], voxVoices:['主旋律'], lyricLines:1,
    voxNotations:[undefined], voxDual:[false], customChords:{},
    layout:{page:'a4',preset:'std',density:1,scale:1,noteGap:1,rowGap:1},
    measures: rows.map(r => ({ tabs:[], voxes:[ mkVox(r) ] })),
  });
  return [
    { title:'小星星', singer:'儿歌', data: song('小星星','儿歌',
      [[[1,'一'],[1,'闪'],[5,'一'],[5,'闪']],[[6,'亮'],[6,'晶'],[5,'晶',2]],
       [[4,'满'],[4,'天'],[3,'都'],[3,'是']],[[2,'小'],[2,'星'],[1,'星',2]]]) },
    { title:'欢乐颂', singer:'贝多芬', data: Object.assign(song('欢乐颂','贝多芬',
      [[[3,'让'],[3,'我'],[4,'们'],[5,'来']],[[5,'齐'],[4,'声'],[3,'歌'],[2,'唱']],
       [[1,'心'],[1,'中'],[2,'充'],[3,'满']],[[3,'光',4,true],[2,'和',8],[2,'亮',2]]]), { lyricist:'谱友圈示范词' }) },
  ];
}
/* ---------- 种子：官方示例已发布谱（谱库开箱即有内容，先于短信登录上线） ----------
   官方账号 phone='00000000000'（占位、非真实手机号，不走登录）；仅在无任何已发布谱时插入。 */
function seedPublished(){
  if(q.pubCount.get().n > 0) return;
  let sys = db.prepare('SELECT id FROM users WHERE phone = ?').get('00000000000');
  if(!sys){ const id = 'official0000';
    q.userCreate.run(id, '00000000000', '谱友圈官方', now());
    q.userSetRole.run('creator', id); sys = { id };
  }
  const demos = seedDemoScores();
  const t = now();
  for(const d of demos){
    const id = 'seed' + Math.random().toString(36).slice(2,10);
    q.scoreUpsert.run(id, sys.id, d.title, d.singer, JSON.stringify(d.data), t, t);
    q.scoreSetStatus.run('published', id, sys.id);
    q.scoreSnap.run(t, id);   /* v63.3 补：v62.5 起谱库只读发布快照，新库种子不拍快照要等下次重启回填才看得见 */
  }
  console.log('已插入官方示例已发布谱：' + demos.length + ' 首');
}
try{ seedPublished(); }catch(e){ console.error('种子插入失败（不影响启动）:', e.message); }

/* ---------- v60.90 种子：官方课程（seed-courses.json 单一内容源；kecheng.html 内嵌同一份做
   SEO/离线兜底，两处同步由 tv_site 测试钉住）。
   v61.8 改「按 id 补种」：只插入库里还没有的课程 id——存量服务器也能拿到随发版新增的官方课
   （此前「表非空即跳过」导致新课永远到不了生产库）；已存在的 id 一律不动，重启不覆盖管理员的修改。 ---------- */
function seedCourses(){
  const list = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'seed-courses.json'), 'utf8'));
  /* v61.9 补种 + **内容随发版刷新**：官方课程的内容源在仓库里（随版本演进，如 v61.9 把《认识简谱》
     细化到小节）。判定「这行有没有被人改过」＝ updated_at > created_at：
       · 从没被改过（种子写入时两者相等）→ 内容与种子不一致就刷新，新版内容才能真正到线上；
       · 被管理员在工作台改过 → **一律不动**，绝不覆盖人的编辑（改坏了可在工作台重编）。 */
  const seedNew = list.filter(c => !q.courseGet.get(c.id));
  const stale = [];
  list.forEach(c => {
    const row = q.courseGet.get(c.id);
    if(!row) return;
    if(row.updated_at > row.created_at) return;                       // 人改过，尊重人的版本
    if(row.data === JSON.stringify(c.data || {})) return;             // 已是最新，不做无谓写入
    stale.push({ c, row });
  });
  if(!seedNew.length && !stale.length) return;
  let sys = db.prepare('SELECT id FROM users WHERE phone = ?').get('00000000000');
  if(!sys){ const id = 'official0000';
    q.userCreate.run(id, '00000000000', '谱友圈官方', now());
    q.userSetRole.run('creator', id); sys = { id };
  }
  const t = now();
  seedNew.forEach(c => {
    q.courseUpsert.run(c.id, sys.id, c.title, c.subtitle || '', c.instrument || '', c.level || '',
      c.weeks | 0, c.intro || '', list.indexOf(c), JSON.stringify(c.data || {}), t, t);
    q.courseSetStatus.run('published', t, c.id);
  });
  /* 刷新时 created_at/updated_at 都写成原 created_at——保持「未被人改过」这个不变量，
     否则刷新一次之后就再也认不出这行是官方原样了 */
  stale.forEach(({ c, row }) => {
    q.courseUpsert.run(c.id, row.user_id, c.title, c.subtitle || '', c.instrument || '', c.level || '',
      c.weeks | 0, c.intro || '', list.indexOf(c), JSON.stringify(c.data || {}), row.created_at, row.created_at);
  });
  if(seedNew.length) console.log('已补种官方课程：' + seedNew.length + ' 门');
  if(stale.length) console.log('已按仓库内容刷新官方课程：' + stale.map(x => x.c.id).join(', '));
}
try{ seedCourses(); }catch(e){ console.error('课程种子插入失败（不影响启动）:', e.message); }

/* ---------- v69.3 种子：曲库官方公版谱（api/seed-library.json，由 deploy/build-library.js 从 deploy/library/ 的 CC0 MusicXML 构建并过质量门）----------
   按固定 id（lib-os-<OpenScore 编号>）补种：seed_log 记下种过的 id——后台删掉的不会在下次重启时复活。挂在官方账号 official0000 下、
   直接发布并拍发布快照（谱库只读快照）。
   · 每首一个事务（seed_log 与谱一起提交）：中途出错整首回滚，下次重启再补，不会留下「记了种过、谱却没有」的半截
   · 同 id 已被别的账号占用（v69.3 前 PUT 不拦 lib- 前缀，id 又在公开仓库里）：把那份谱连同收藏 / 点赞 / 谱架 / 谱集 / 举报的引用
     一起改到新 id（人家的数据不丢），官方谱照常补种，日志报出
   · 内容随发版刷新（同 seedCourses）：本函数自己种下（seed_log.at == created_at）、仍在架、从没被人改过（updated_at==created_at）
     而内容与仓库不一致 → 换成仓库版本，发布时间不变；被下架 / 删掉的、官方账号下手工建的同 id 谱一律不动
   · 期 1a（spec §2.5）：平台下架（status='private'）的跳过刷新、到期清除（行已不在、seed_log 仍在）的不补种——重启不复活；
     后台操作不改 updated_at，所以「重新上架」后的官方谱照常随仓库刷新 */
db.exec('CREATE TABLE IF NOT EXISTS seed_log(id TEXT PRIMARY KEY, at INTEGER NOT NULL)');
function seedLibrary(list){
  if(!list){ const f=require('node:path').join(__dirname, 'seed-library.json'); if(!require('node:fs').existsSync(f)) return 0;
    list = JSON.parse(require('node:fs').readFileSync(f, 'utf8')); }
  let sys = db.prepare('SELECT id FROM users WHERE phone = ?').get('00000000000');
  if(!sys){ const id='official0000'; q.userCreate.run(id, '00000000000', '谱友圈官方', now()); q.userSetRole.run('creator', id); sys={id}; }
  const rowOf = db.prepare('SELECT user_id,status,title,singer,data,created_at,updated_at,pub_at FROM scores WHERE id = ?');
  const logged = db.prepare('SELECT at FROM seed_log WHERE id = ?'), logIt = db.prepare('INSERT INTO seed_log(id, at) VALUES(?, ?)');
  const t = now(); let n = 0; const fresh = [], moved = [];
  for(const it of list){
    if(!it || !/^lib-[a-z0-9-]+$/.test(it.id)) continue;
    try {
      const title = String(it.title||'').slice(0,80), singer = String(it.singer||'').slice(0,80), data = JSON.stringify(it.data);
      const row = rowOf.get(it.id), lg = logged.get(it.id);
      if(lg){
        if(row && row.user_id === sys.id && row.status === 'published' && row.updated_at === row.created_at && lg.at === row.created_at
           && (row.data !== data || row.title !== title || row.singer !== singer)){
          /* created_at / updated_at 都写回原 created_at——保持「没被人改过」，下次还认得出（同 seedCourses） */
          /* 期 1a §2.2：内容换了，谱种 / 来源缓存置 NULL 交给 API 进程的回填任务（不在启动路径里现场算） */
          tx(() => { q.scoreUpsert.run(it.id, sys.id, title, singer, data, row.created_at, row.created_at); q.scoreSnap.run(row.pub_at || t, it.id); q.scoreKindClear.run(it.id); });
          fresh.push(it.id);
        }
        continue;
      }
      if(row && row.user_id === sys.id){ logIt.run(it.id, t); continue; }   /* 官方账号下已有同 id（手工建的）：记为种过，不覆盖（at≠created_at，也不会被刷新） */
      const nid = row ? 'sq' + require('node:crypto').randomBytes(6).toString('hex') : '';
      tx(() => {
        if(nid){                              /* 占用的谱改到新 id：子表先改、外键延到提交时检查 */
          db.exec('PRAGMA defer_foreign_keys = ON');
          for(const tb of ['favorites', 'likes', 'shelf', 'collection_items', 'reports']) db.prepare(`UPDATE ${tb} SET score_id = ? WHERE score_id = ?`).run(nid, it.id);
          db.prepare('UPDATE scores SET id = ? WHERE id = ?').run(nid, it.id);
        }
        logIt.run(it.id, t);
        q.scoreUpsert.run(it.id, sys.id, title, singer, data, t, t);
        q.scoreSetStatus.run('published', it.id, sys.id);
        q.scoreSnap.run(t, it.id);
      });
      n++; if(nid) moved.push(it.id + ' → ' + nid);
    } catch (e) { console.error('曲库公版谱补种失败（下次重启再试）：' + it.id + '：' + e.message); }
  }
  if(n) console.log('已补种曲库官方公版谱：' + n + ' 首');
  if(fresh.length) console.log('已按仓库内容刷新曲库公版谱：' + fresh.join(', '));
  if(moved.length) console.error('曲库公版谱 id 曾被非官方账号占用，占用的谱已改到新 id、官方谱照常补种：' + moved.join(', '));
  return n;
}
try{ seedLibrary(); }catch(e){ console.error('曲库种子插入失败（不影响启动）:', e.message); }

/* seedCourses 导出供 db.test.js 直接驱动（测真实函数而不是复刻一遍判定逻辑） */
module.exports = { db, q, now, today, tx, audit, SYS_ID, mergeUserInto, deleteScoreCascade, redeemApply, fulfillOrder, retractBroadcast, seedCourses, seedDemoScores, seedLibrary,
  adminScoreSql, adminScoreList, genRedeemCodes, redeemPage };   /* 期 1a：列表 SQL 拼装（adminScoreSql 也给 db.test.js 做 EXPLAIN QUERY PLAN）、兑换码生成与翻页 */
