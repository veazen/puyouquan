'use strict';
/* 平台方案期 1a 性能基线（docs/spec-2026-12-admin-1a.md §6.2 / 方案 §8.3）：按需跑，不进 test.sh。
   在临时目录建 2 万首谱 / 5 千用户的库（谱面取 api/seed-library.json 轮换，平均约 29KB；非私有谱带 9KB 缩图；
   60% 已上架、10% 待审、5% 驳回、25% 私有；1% 稀有谱种（谱种覆盖 gongneng.hexian，轮换时去掉本来就是功能谱的那首）、1% 平台下架、0.1% 回收站、2% 更新审核），
   谱种缓存列建库时全空——起真服务端，等进程内回填跑完，再用 HTTP 端到端每项 7 次取中位数（先预热 1 次）：
     P1 全部状态首页 / 第 50 页    P2 已上架按上架时间首页 / 第 50 页    P3 谱种（常见 / 稀有）× 全部状态 / 已上架
     P4 审核队列首页 / 翻页          P5 平台下架 / 回收站                    P6 回填全程 /api/health 最大响应与总用时
   阈值：P1–P5 <50ms（且响应体不含 data / pub_data 键）；P6 <100ms。另报（不设阈值）：关键词、来源筛选、PUT 保存（HTTP），
   以及进程内「保存一首谱」的库层成本：期 1a（现场算谱种 ＋ 写缓存列 ＋ 新索引）对 期 0（只 upsert、去掉期 1a 的 9 个索引）。
   用法：node api/admin1a.perf.js        ADMIN_PERF_SMALL=1 用 8KB 谱面快跑   ADMIN_PERF_DIR=<目录> 临时库放哪（缺省系统临时目录）
         ADMIN_PERF_KEEP=1 跑完不删库（约 1.1GB；库文件不入库） */
const http = require('node:http');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const API = __dirname;
const SMALL = process.env.ADMIN_PERF_SMALL === '1';
const N_SCORES = +(process.env.ADMIN_PERF_SCORES || 20000), N_USERS = +(process.env.ADMIN_PERF_USERS || 5000);
const DIR = fs.mkdtempSync(path.join(process.env.ADMIN_PERF_DIR || os.tmpdir(), 'pyq-admin1a-perf-'));
const DBP = path.join(DIR, 'perf.db');
const PORT = 6900 + Math.floor(Math.random() * 600);
const J = o => JSON.stringify(o);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const r1 = x => Math.round(x * 10) / 10;

/* ---------- 建库（子进程：加载 db.js 建结构与种子，再批量插） ---------- */
function build() {
  const code = `
    const path = require('node:path'), fs = require('node:fs');
    const { db } = require('./db');
    const KIND = require('./kindname');
    const SMALL = ${SMALL}, NS = ${N_SCORES}, NU = ${N_USERS};
    let lib = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-library.json'), 'utf8')).map(x => x.data);
    lib = lib.filter(d => KIND.pubKindOf(d).pz !== 'gongneng');   /* 让 1% 的覆盖成为真正的稀有一级谱种 */
    let samples = lib.map(d => JSON.stringify(d));
    if (SMALL) samples = samples.map(s => s.length > 8192 ? JSON.stringify({ v: 3, title: 'small', tabVoices: [], voxVoices: ['主旋律'], measures: JSON.parse(s).measures.slice(0, 8) }) : s);
    const insU = db.prepare('INSERT INTO users(id,phone,nickname,role,created_at) VALUES(?,?,?,?,?)');
    db.exec('BEGIN');
    for (let i = 0; i < NU; i++) insU.run('pu' + String(i).padStart(6, '0'), '139' + String(i).padStart(8, '0'), '谱友' + i, i % 10 === 0 ? 'creator' : 'user', 1700000000 + i);
    db.exec('COMMIT');
    const thumb = Buffer.alloc(9000, 7);
    const ins = db.prepare(\`INSERT INTO scores(id,user_id,title,singer,status,data,updated_at,created_at,thumb,thumb_mime,thumb_at,
      pub_data,pub_title,pub_singer,pub_author,pub_thumb,pub_thumb_mime,pub_thumb_at,pub_at,rev_status,sub_at,takedown_by,takedown_note,takedown_at,purge_at,kind_ovr)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)\`);
    let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const now = Math.floor(Date.now() / 1000);
    db.exec('BEGIN');
    for (let i = 0; i < NS; i++) {
      const r = rnd(), t = 1700000000 + Math.floor(rnd() * 3e7), d = samples[i % samples.length];
      let st = r < 0.6 ? 'published' : r < 0.7 ? 'pending' : r < 0.75 ? 'rejected' : 'private';
      let rev = '', sub = null, tdBy = '', tdNote = '', tdAt = null, purge = null, pubbed = st === 'published';
      if (st === 'published' && i % 50 === 7) { rev = 'pending'; sub = t + 10; }                        /* 2% 更新审核 */
      if (st === 'pending') sub = t + 5;
      if (st === 'private' && i % 25 === 3) { tdBy = 'platform'; tdNote = '平台下架原因' + i; tdAt = t + 20; pubbed = true; }   /* 1% 平台下架（上架过、快照留着） */
      if (st === 'private' && i % 250 === 11) { tdBy = 'platform'; tdNote = '删除原因' + i; tdAt = t + 20; purge = now + 86400 * (1 + i % 29); }   /* 0.1% 回收站（到期日在未来） */
      const ovr = i % 100 === 42 ? '{"pz":"gongneng","sub":"hexian"}' : null;                          /* 1% 稀有谱种（覆盖） */
      const hasThumb = st !== 'private';
      ins.run('sc' + String(i).padStart(8, '0'), 'pu' + String(i % NU).padStart(6, '0'), '曲' + i, '歌手' + (i % 300), st, d, t, t - 1000,
        hasThumb ? thumb : null, hasThumb ? 'image/webp' : null, hasThumb ? t : null,
        pubbed ? d : null, pubbed ? '曲' + i : null, pubbed ? '歌手' + (i % 300) : null, pubbed ? '谱友' : null, pubbed ? thumb : null, pubbed ? 'image/webp' : null, pubbed ? t : null, pubbed ? t + 5 : null,
        rev, sub, tdBy, tdNote, tdAt, purge, ovr);
    }
    db.exec('COMMIT');
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    console.log('OUT' + JSON.stringify({ n: db.prepare('SELECT COUNT(*) n FROM scores').get().n, avg: Math.round(samples.reduce((a, s) => a + s.length, 0) / samples.length) }));`;
  const out = execFileSync(process.execPath, ['-e', code], { cwd: API, env: { ...process.env, DB_PATH: DBP }, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(/OUT(\{.*\})/.exec(out)[1]);
}

function req(method, p, o = {}) {
  return new Promise(res => {
    const data = o.body === undefined ? null : J(o.body);
    const h = { Host: o.host || ('127.0.0.1:' + PORT) };
    if (o.admin) Object.assign(h, { Host: 'www.puyouquan.com', Origin: 'https://www.puyouquan.com', 'Sec-Fetch-Site': 'same-origin' });
    if (o.cookie) h.Cookie = o.cookie;
    if (data !== null) { h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(data); }
    const t0 = process.hrtime.bigint();
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: h }, rs => {
      const ch = []; rs.on('data', c => ch.push(c));
      rs.on('end', () => { const s = Buffer.concat(ch).toString('utf8'); let j = null; try { j = JSON.parse(s); } catch { /* */ }
        res({ status: rs.statusCode, body: s, json: j || {}, headers: rs.headers, ms: Number(process.hrtime.bigint() - t0) / 1e6 }); });
    });
    r.on('error', e => res({ status: 0, body: String(e), json: {}, headers: {}, ms: 0 }));
    if (data !== null) r.write(data);
    r.end();
  });
}

(async () => {
  const tb = Date.now();
  const info = build();
  const dbMB = Math.round(fs.statSync(DBP).size / 1048576);
  console.log(`建库：${info.n} 首（含种子）、${N_USERS} 用户，谱面平均 ${info.avg} 字节，库 ${dbMB}MB，用时 ${((Date.now() - tb) / 1000).toFixed(1)} 秒${SMALL ? '（ADMIN_PERF_SMALL）' : ''}`);
  /* ---------- 起服：回填立即开跑，全程盯 /api/health ---------- */
  let log = '';
  const t0 = Date.now();
  const srv = spawn(process.execPath, [path.join(API, 'server.js')], { cwd: API, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(PORT), DB_PATH: DBP, JWT_SECRET: 'perf-' + crypto.randomBytes(6).toString('hex'), COOKIE_DOMAIN: '', DEV_OTP: '1', KIND_BACKFILL_DELAY_MS: '0', KIND_BACKFILL_LOG: '1', ADMIN_WRITE_RPM: '100000', BACKUP_DIR: path.join(DIR, 'bk') } });
  srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
  const hs = []; let up = false;
  for (let i = 0; i < 6000; i++) {
    const h = await req('GET', '/api/health');
    if (h.status === 200) { up = true; hs.push(h.ms); if (/谱种缓存回填：/.test(log)) break; }
    await sleep(10);
  }
  const bfMatch = /谱种缓存回填：第一阶段 (\d+) 首.*?用时 ([\d.]+) 秒/.exec(log);
  const bf = { rows: bfMatch ? +bfMatch[1] : 0, sec: bfMatch ? +bfMatch[2] : null, wall: (Date.now() - t0) / 1000 };
  if (!up || !bfMatch) { console.log('服务或回填没跑完：' + log.slice(-1500)); srv.kill(); process.exit(1); }
  /* ---------- 管理员与创作者 ---------- */
  const login = async phone => {
    const s = await req('POST', '/api/auth/sms/send', { body: { phone } });
    const v = await req('POST', '/api/auth/sms/verify', { body: { phone, code: s.json.dev_code } });
    const m = /pyq_token=([^;]+)/.exec([].concat(v.headers['set-cookie'] || []).join(';'));
    return { cookie: m ? 'pyq_token=' + m[1] : '', id: (v.json.user || {}).id };
  };
  const A = await login('13999990001'), C = await login('13999990002');
  { const d = new DatabaseSync(DBP, { timeout: 5000 }); d.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(A.id); d.prepare("UPDATE users SET role = 'creator' WHERE id = ?").run(C.id); d.close(); }
  const get = p => req('GET', p, { admin: true, cookie: A.cookie });
  const meta = (await get('/api/admin/meta')).json;
  const rows = [];   /* [项, 中位 ms, 阈值, 行数, 说明] */
  const timeIt = async (name, p, lim, note) => {
    await get(p);
    const ms = [], bad = [];
    let n = 0, body = '';
    for (let i = 0; i < 7; i++) { const r = await get(p); ms.push(r.ms); n = (r.json.items || []).length; body = r.body; if (r.status !== 200) bad.push(r.status + ' ' + r.body.slice(0, 120)); }
    const keys = new Set(); ((JSON.parse(body || '{}').items) || []).forEach(x => Object.keys(x).forEach(k => keys.add(k)));
    const big = keys.has('data') || keys.has('pub_data') || keys.has('pub_thumb');
    rows.push({ name, ms: med(ms), lim, n, note: note || '', ok: !bad.length && !big && (lim == null || med(ms) < lim), err: bad[0] || (big ? '响应带大字段' : '') });
  };
  const cursorAt = async (qs, page) => {   /* 走到第 page 页（每页 50）的 cursor；不够 page 页时停在最后一页 */
    let cur = '', at = 1;
    for (let i = 1; i < page; i++) { const r = await get('/api/admin/scores?' + qs + (cur ? '&cursor=' + encodeURIComponent(cur) : '')); if (!r.json.next) break; cur = r.json.next; at = i + 1; }
    return { qs: cur ? '&cursor=' + encodeURIComponent(cur) : '', at };
  };
  const kinds = new DatabaseSync(DBP, { timeout: 5000, readOnly: true });
  const common = kinds.prepare('SELECT kind_pz AS pz, COUNT(*) AS n FROM scores GROUP BY kind_pz ORDER BY n DESC LIMIT 1').get();
  const rare = kinds.prepare("SELECT COUNT(*) AS n FROM scores WHERE kind_pz = 'gongneng'").get().n;
  const cnt = kinds.prepare("SELECT (SELECT COUNT(*) FROM scores WHERE status = 'published') AS pub, (SELECT COUNT(*) FROM scores WHERE status = 'pending') + (SELECT COUNT(*) FROM scores WHERE rev_status = 'pending' AND status = 'published') AS q").get();
  kinds.close();
  await timeIt('P1 全部状态 · 首页', '/api/admin/scores?status=all', 50);
  const c50 = await cursorAt('status=all', 50);
  await timeIt('P1 全部状态 · 第 ' + c50.at + ' 页', '/api/admin/scores?status=all' + c50.qs, 50);
  await timeIt('P2 已上架 · 按上架时间 · 首页', '/api/admin/scores?status=published', 50, cnt.pub + ' 首已上架');
  const p50 = await cursorAt('status=published', 50);
  await timeIt('P2 已上架 · 按上架时间 · 第 ' + p50.at + ' 页', '/api/admin/scores?status=published' + p50.qs, 50);
  await timeIt('P3 常见谱种 · 全部状态', '/api/admin/scores?status=all&kind=' + common.pz, 50, common.pz + ' ' + common.n + ' 首');
  await timeIt('P3 常见谱种 · 已上架', '/api/admin/scores?status=published&kind=' + common.pz, 50);
  await timeIt('P3 稀有谱种（1%）· 全部状态', '/api/admin/scores?status=all&kind=gongneng', 50, 'gongneng ' + rare + ' 首');
  await timeIt('P3 稀有谱种（1%）· 已上架', '/api/admin/scores?status=published&kind=gongneng', 50);
  await timeIt('P3 谱种＋二级 · 已上架', '/api/admin/scores?status=published&kind=gongneng.hexian', 50);
  await timeIt('P4 审核队列 · 首页', '/api/admin/scores?status=queue', 50, cnt.q + ' 首在审');
  const q2 = await cursorAt('status=queue', 2);
  await timeIt('P4 审核队列 · 第 ' + q2.at + ' 页', '/api/admin/scores?status=queue' + q2.qs, 50);
  await timeIt('P5 平台下架', '/api/admin/scores?status=platform', 50);
  await timeIt('P5 回收站', '/api/admin/scores?status=recycle', 50);
  await timeIt('（参考）关键词', '/api/admin/scores?status=all&q=' + encodeURIComponent('曲1999'), null, '全表扫轻字段，不在验收内');
  await timeIt('（参考）来源 native · 全部状态', '/api/admin/scores?status=all&src=native', null, '不建索引，不在验收内');
  await timeIt('（参考）meta', '/api/admin/meta', null);
  /* PUT 保存（HTTP，含现场算谱种 ＋ 写缓存列 ＋ 新索引维护）：创作者保存一首约 29KB 的谱 */
  const lib = JSON.parse(fs.readFileSync(path.join(API, 'seed-library.json'), 'utf8'));
  const sample = lib.map(x => x.data).sort((a, b) => Math.abs(J(a).length - 28793) - Math.abs(J(b).length - 28793))[0];
  const putMs = [];
  for (let i = 0; i < 8; i++) { const r = await req('PUT', '/api/scores/perf_put0001', { cookie: C.cookie, body: { title: '保存测试', singer: '', updated_at: 1800000000 + i, data: sample } }); if (i) putMs.push(r.ms); }
  /* P6 回填 */
  const hmax = Math.max(...hs), bms = [...log.matchAll(/\[kind-backfill\] phase=\d n=(\d+) ms=(\d+)/g)].map(m => [+m[1], +m[2]]);
  const bn = bms.map(x => x[0]), bt = bms.map(x => x[1]);
  rows.push({ name: 'P6 回填期间 /api/health 最大响应', ms: hmax, lim: 100, n: hs.length,
    note: `回填 ${bf.rows} 首、进程内用时 ${bf.sec} 秒（含让出）；${bms.length} 批，每批首数中位 ${med(bn)}、最多 ${Math.max(...bn)}；每批耗时（含提交）中位 ${med(bt)}ms、最大 ${Math.max(...bt)}ms`, ok: hmax < 100, err: '' });
  srv.kill();
  await new Promise(r => srv.once('exit', r));
  /* ---------- 进程内：保存一首谱的库层成本，期 1a 对 期 0 ---------- */
  const KIND = require('./kindname');
  const d = new DatabaseSync(DBP, { timeout: 5000 });
  const up1 = d.prepare(`INSERT INTO scores(id,user_id,title,singer,data,updated_at,created_at) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title, singer=excluded.singer, data=excluded.data, updated_at=excluded.updated_at`);
  const up1k = d.prepare(`INSERT INTO scores(id,user_id,title,singer,data,updated_at,created_at,kind_pz,kind_sub,src_kind) VALUES(?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title, singer=excluded.singer, data=excluded.data, updated_at=excluded.updated_at,
      kind_pz=excluded.kind_pz, kind_sub=excluded.kind_sub, src_kind=excluded.src_kind`), kov = d.prepare('SELECT kind_ovr FROM scores WHERE id = ?');   /* ＝server.js PUT（db.js scoreUpsertK） */
  const target = d.prepare("SELECT id, user_id FROM scores WHERE status = 'published' LIMIT 1 OFFSET ?").get(Math.floor(N_SCORES / 4));
  const str = J(sample);
  const save = (with1a, i) => {
    const t = process.hrtime.bigint();
    d.exec('BEGIN IMMEDIATE');
    if (with1a) { kov.get(target.id); const k = KIND.pubKindOf(JSON.parse(str)); up1k.run(target.id, target.user_id, '保存' + i, '', str, 1900000000 + i, 1, k.pz, k.sub, 'native'); }
    else up1.run(target.id, target.user_id, '保存' + i, '', str, 1900000000 + i, 1);
    d.exec('COMMIT');
    return Number(process.hrtime.bigint() - t) / 1e6;
  };
  save(true, 0);
  const a1 = []; for (let i = 1; i <= 7; i++) a1.push(save(true, i));
  for (const ix of ['idx_scores_upd', 'idx_scores_kind', 'idx_scores_kindpub', 'idx_scores_takedown', 'idx_scores_purge', 'idx_scores_sub', 'idx_scores_rev']) d.exec('DROP INDEX IF EXISTS ' + ix);
  save(false, 100);
  const a0 = []; for (let i = 101; i <= 107; i++) a0.push(save(false, i));
  const kt = []; for (let i = 0; i < 7; i++) { const t = process.hrtime.bigint(); KIND.pubKindOf(JSON.parse(str)); kt.push(Number(process.hrtime.bigint() - t) / 1e6); }
  d.close();
  /* ---------- 报告 ---------- */
  console.log('\n| 项 | 中位 ms | 阈值 | 行数 | 说明 |\n|---|---|---|---|---|');
  rows.forEach(r => console.log(`| ${r.ok ? '' : '❌ '}${r.name} | ${r1(r.ms)} | ${r.lim == null ? '—' : '<' + r.lim} | ${r.n} | ${r.note}${r.err ? ' ' + r.err : ''} |`));
  console.log(`| （参考）PUT 保存 ${Math.round(str.length / 1024)}KB 谱（HTTP 端到端） | ${r1(med(putMs))} | — | 1 | 含现场算谱种与新索引 |`);
  console.log(`| （参考）库层保存：期 1a（谱种推断 ＋ 写缓存列 ＋ 9 个新索引） | ${r1(med(a1))} | — | 1 | 其中谱种推断 ${r1(med(kt))}ms |`);
  console.log(`| （参考）库层保存：期 0（只 upsert、去掉期 1a 的 scores 索引） | ${r1(med(a0))} | — | 1 | 差 ${r1(med(a1) - med(a0))}ms |`);
  const fail = rows.filter(r => !r.ok);
  if (process.env.ADMIN_PERF_KEEP !== '1') fs.rmSync(DIR, { recursive: true, force: true }); else console.log('库保留在 ' + DBP);
  console.log(fail.length ? '\nFAIL ' + fail.map(r => r.name).join('、') : '\nPASS 全部 ' + rows.length + ' 项在阈值内（回填 ' + bf.rows + ' 首用时 ' + bf.sec + ' 秒）');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
