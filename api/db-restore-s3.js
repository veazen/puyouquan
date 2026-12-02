'use strict';
/* v62.7 A6 恢复演练（只读、不碰线上库）：从对象存储取一份异地快照到临时路径，做 SQLite 完整性校验并报关键表行数。
   用法（服务器上，读同一份 api.env）：
     sudo -u pyq bash -c 'set -a; . /etc/puyouquan/api.env; /opt/node/bin/node /opt/puyouquan/api/db-restore-s3.js [对象名] --out /tmp/drill.db'
   不给对象名则取最新一份。真要恢复时：停 pyq-api → 用校验通过的文件替换 DB_PATH → 启 pyq-api（人工操作，脚本不代劳）。
   平台方案期 0（§5.8）：异地副本加密后（对象名 .db.enc）须带 --key <离线私钥.pem>（私钥有口令时设 PYQ_BACKUP_KEY_PASS）；
   私钥不放服务器——演练时临时拷到 /tmp、用完即删，或把加密对象下载到持有私钥的机器上用 backup-crypt.js decrypt 解。
   步骤见 docs/runbook-restore-drill.md 与 docs/runbook-admin-p0.md §3。 */
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const S3 = require('./s3');
const BC = require('./backup-crypt');
(async () => {
  const c = S3.cfgFromEnv();
  if (!c) { console.error('未配置 BACKUP_S3_*，无异地备份可演练'); process.exit(2); }
  const args = process.argv.slice(2);
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : ''; };
  const out = opt('--out') || '/tmp/pyq-restore-drill.db', keyFile = opt('--key');
  let key = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out' && args[i - 1] !== '--key');
  if (!key) {
    const day = k => (/pyq-(\d{4}-\d{2}-\d{2})\.db(\.enc)?$/.exec(k) || [])[1] || '';
    const keys = (await S3.listKeys(c, c.prefix)).filter(k => day(k)).sort((a, b) => day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : (a.endsWith('.enc') ? 1 : -1));
    if (!keys.length) { console.error('对象存储里还没有快照'); process.exit(3); }
    key = keys[keys.length - 1];
  }
  const t0 = Date.now();
  let buf = await S3.getObject(c, key);
  if (BC.isEncrypted(buf)) {
    if (!keyFile) { console.error('这份快照已加密（' + key + '），须带 --key <私钥.pem>（离线保管的那把）'); process.exit(4); }
    buf = BC.decrypt(buf, fs.readFileSync(keyFile, 'utf8'), process.env.PYQ_BACKUP_KEY_PASS || undefined);
    console.log('已用私钥解密（' + buf.length + ' B）');
  }
  fs.writeFileSync(out, buf, { mode: 0o600 });
  const db = new DatabaseSync(out, { readOnly: true });
  const ok = db.prepare('PRAGMA integrity_check').get();
  const n = t => { try { return db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n; } catch { return '—'; } };
  console.log(`取回 ${key} → ${out}（${fs.statSync(out).size} B，用时 ${Math.round((Date.now() - t0) / 1000)} 秒）`);
  console.log(`完整性：${Object.values(ok)[0]}　用户 ${n('users')} · 曲谱 ${n('scores')} · 订单 ${n('orders')} · 课程 ${n('courses')}`);
  db.close();
  process.exit(Object.values(ok)[0] === 'ok' ? 0 : 1);
})().catch(e => { console.error('恢复演练失败：' + e.message); process.exit(1); });
