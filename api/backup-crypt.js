'use strict';
/* 平台方案期 0（docs/plan-2026-12-admin.md §5.8）异地备份加密（零依赖，只用 Node 自带 crypto）：
   每份快照生成一把随机 AES-256-GCM 密钥加密，再用 RSA-OAEP（SHA-256）公钥把这把密钥包起来，与密文拼成一个文件上传。
   服务器上只有公钥（api.env 的 BACKUP_PUBKEY_FILE 或 BACKUP_PUBKEY），私钥离线保管——服务器被拿下也解不开异地副本。
   仓库里不放任何密钥：生成密钥对的步骤见 docs/runbook-admin-p0.md §3。

   文件格式（版本 1）：
     8 字节魔数 "PYQBAK01" | 2 字节包裹密钥长度 L（大端）| L 字节 RSA-OAEP 包裹的 AES 密钥 | 12 字节 IV | 16 字节 GCM 标签 | 密文

   命令行（恢复演练 / 离线解密用，在**持有私钥的机器**上跑）：
     node backup-crypt.js decrypt <加密文件> <输出 .db> --key <私钥.pem>   （私钥有口令时设环境变量 PYQ_BACKUP_KEY_PASS）
     node backup-crypt.js fingerprint <公钥.pem>                          （打印公钥指纹，核对服务器上配的是哪一把） */
const crypto = require('node:crypto');
const fs = require('node:fs');

const MAGIC = Buffer.from('PYQBAK01', 'ascii');

/* 服务器配置里的公钥：BACKUP_PUBKEY_FILE（推荐，PEM 文件路径）或 BACKUP_PUBKEY（单行：PEM 里换行写成 \n，或整个 PEM 的 base64）。都没有＝不加密 */
function loadPubKey(env = process.env) {
  if (env.BACKUP_PUBKEY_FILE) return fs.readFileSync(env.BACKUP_PUBKEY_FILE, 'utf8');
  const v = String(env.BACKUP_PUBKEY || '').trim();
  if (!v) return null;
  if (/-----BEGIN/.test(v)) return v.replace(/\\n/g, '\n');
  return Buffer.from(v, 'base64').toString('utf8');
}
/* 公钥指纹：SPKI DER 的 SHA-256 前 16 位十六进制（公开信息，可写进备份状态供核对） */
function fingerprint(pubPem) {
  const der = crypto.createPublicKey(pubPem).export({ type: 'spki', format: 'der' });
  return crypto.createHash('sha256').update(der).digest('hex').slice(0, 16);
}
function encrypt(buf, pubPem) {
  const pub = crypto.createPublicKey(pubPem);
  if (pub.asymmetricKeyType !== 'rsa') throw new Error('备份公钥须为 RSA 公钥（建议 4096 位）');
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(buf), c.final()]), tag = c.getAuthTag();
  const wk = crypto.publicEncrypt({ key: pub, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
  const len = Buffer.alloc(2); len.writeUInt16BE(wk.length);
  return Buffer.concat([MAGIC, len, wk, iv, tag, ct]);
}
const isEncrypted = buf => Buffer.isBuffer(buf) && buf.length > 10 && buf.subarray(0, 8).equals(MAGIC);
function decrypt(blob, privPem, passphrase) {
  if (!isEncrypted(blob)) throw new Error('不是谱友圈加密备份（文件头不对）');
  const L = blob.readUInt16BE(8);
  let o = 10;
  const wk = blob.subarray(o, o + L); o += L;
  const iv = blob.subarray(o, o + 12); o += 12;
  const tag = blob.subarray(o, o + 16); o += 16;
  const priv = crypto.createPrivateKey(passphrase ? { key: privPem, passphrase } : privPem);
  const key = crypto.privateDecrypt({ key: priv, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, wk);
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(blob.subarray(o)), d.final()]);   /* 标签不符（被改过 / 钥匙不对）在 final() 抛错 */
}

module.exports = { MAGIC, loadPubKey, fingerprint, encrypt, decrypt, isEncrypted };

if (require.main === module) {
  const [, , cmd, ...a] = process.argv;
  const ki = a.indexOf('--key'), keyFile = ki >= 0 ? a[ki + 1] : '';
  const pos = a.filter((x, i) => !x.startsWith('--') && a[i - 1] !== '--key');
  try {
    if (cmd === 'decrypt' && pos.length === 2 && keyFile) {
      const out = decrypt(fs.readFileSync(pos[0]), fs.readFileSync(keyFile, 'utf8'), process.env.PYQ_BACKUP_KEY_PASS || undefined);
      fs.writeFileSync(pos[1], out, { mode: 0o600 });
      console.log('已解密 → ' + pos[1] + '（' + out.length + ' B）');
    } else if (cmd === 'fingerprint' && pos.length === 1) {
      console.log(fingerprint(fs.readFileSync(pos[0], 'utf8')));
    } else {
      console.log('用法：node backup-crypt.js decrypt <加密文件> <输出.db> --key <私钥.pem>\n      node backup-crypt.js fingerprint <公钥.pem>');
      process.exit(cmd ? 1 : 0);
    }
  } catch (e) { console.error('失败：' + e.message); process.exit(1); }
}
