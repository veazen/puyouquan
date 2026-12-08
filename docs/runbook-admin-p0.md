# 运维手册：平台管理中心期 0「止血与数据安全」上线后管理员要做的事

> 依据：`docs/plan-2026-12-admin.md` §0.5、§5、§7.1（负责人 2026-12-02 拍板 D1–D12 按推荐）。
> 代码侧已随发版生效的：服务端 `/api/admin/*` 的 Host / Origin / Content-Type 校验、审核预览一次性令牌、网页不能任免管理员、审计同事务与 CLI 审计、统计新口径、系统状态接口、发版前 DB 快照与 `.prev` 回滚、`ip_quota` 7 天清理。
> **本文只列需要人在服务器或本机上动手的部分**。所有命令在服务器上以 root（或 sudo）执行，除非写明「本机」。**任何密钥都不进仓库、不发对话、不贴进工单。**

---

## 1. nginx 收口（大部分随发版自动生效，apex 一步手工）

### 1.1 自动生效的部分（核对即可）

发版流水线「刷新 nginx 安全响应头 snippet」一步会把 `deploy/pyq-api.conf`、`deploy/pyq-headers.conf` 复制到 `/etc/nginx/snippets/` 并 `nginx -t` 通过才 reload（失败自动还原）。期 0 在里面加了：

- `/api/admin/`：Host 不是 `www.puyouquan.com` 一律 404（zhipu、puku、apex、IP 直访都算）；
- `/admin.html`、`/kcadmin.html`、`/admin/`：非 www 一律 301 到 `https://www.puyouquan.com` 同路径；后台页加 `Cache-Control: no-cache` 与 CSP（只上报不拦截，Report-Only）；
- 全站 HSTS：`max-age=15552000`（180 天，不含子域、不进 preload 列表）。

核对（任意机器）：

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://zhipu.puyouquan.com/api/admin/overview   # 期望 404
curl -s -o /dev/null -w '%{http_code}\n' https://puku.puyouquan.com/api/admin/overview    # 期望 404
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://puku.puyouquan.com/admin.html   # 期望 301 https://www.puyouquan.com/admin.html
curl -s -o /dev/null -w '%{http_code}\n' https://www.puyouquan.com/api/admin/overview      # 期望 401（未登录）
curl -sI https://www.puyouquan.com/ | grep -i strict-transport                              # 期望出现 max-age=15552000
# 服务端校验（nginx 之外的第二道）：外域 Origin 打写接口 → 403
curl -s -X POST -H 'Content-Type: application/json' -H 'Origin: https://evil.example' https://www.puyouquan.com/api/admin/broadcast -d '{}'
```

若流水线日志出现「nginx -t 失败，已还原全部 nginx 改动」，在服务器上跑 `nginx -t` 看报错，按报错修 `/etc/nginx/snippets/pyq-api.conf` 后 `systemctl reload nginx`，并把原因告诉集成人。

### 1.2 手工：apex（puyouquan.com）整站 301 到 www

> **线上已于 2026-12-07 完成**（下面的块就是线上那份；冒烟 `deploy/smoke.sh` 每次发版都会核对，仓库模板 `deploy/nginx-puyouquan.conf` 也已同步）。换服务器或证书重签后照此复做。

`/etc/nginx/conf.d/pu8.conf` 由 certbot 管理，流水线不覆盖，需手工改一次：

1. 备份：`cp -a /etc/nginx/conf.d/pu8.conf /root/pu8.conf.bak-$(date +%F)`
2. 在 443 段里，把 `server_name puyouquan.com www.puyouquan.com _;` 的 server 块中的 `puyouquan.com` 去掉（保留 `www.puyouquan.com` 与 `_`），再紧接着新增一个只管 apex 的 server 块（证书四行照抄原块里 certbot 写的）：

   ```nginx
   server {
       include snippets/pyq-api.conf;
       server_name puyouquan.com;
       location /.well-known/acme-challenge/ {
           root /var/www/puyouquan/site;   # 证书续期验证不跳转
       }
       location / {
           return 301 https://www.puyouquan.com$request_uri;
       }
       access_log /var/log/nginx/pu8.access.log;
       error_log  /var/log/nginx/pu8.error.log;
       listen [::]:443 ssl;
       listen 443 ssl;
       ssl_certificate /etc/letsencrypt/live/puyouquan.com/fullchain.pem;       # 照抄原块
       ssl_certificate_key /etc/letsencrypt/live/puyouquan.com/privkey.pem;     # 照抄原块
       include /etc/letsencrypt/options-ssl-nginx.conf;                          # 原块有就照抄
       ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;                            # 原块有就照抄
   }
   ```

   两处容易漏、`nginx -t` 又查不出来的：
   - **第一行 `include snippets/pyq-api.conf;` 不能少。**接口反代、后台收口和全站安全头（含 HSTS）都在这个片段里。漏了它，跳转照常，但 apex 上的 `/api/` 也会被 301 到 www：旧客户端和已经发出去的链接里的写请求会坏，跳转响应也不带 HSTS。
   - **新块的 `listen [::]:443 ssl;` 不要带 `ipv6only=on`。**同一地址端口上这个参数只能写一次，原 www 块已经写了；重复写 `nginx -t` 会报 duplicate listen options。

   80 端口那段若是 certbot 生成的 `if ($host = puyouquan.com) { return 301 https://$host$request_uri; }`，保持不动（它先跳到 https 的 apex，再由上面这块跳到 www）。
3. `nginx -t`，通过后 `systemctl reload nginx`。
4. 核对（任意机器）：

   ```bash
   curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' 'https://puyouquan.com/kecheng.html?a=1'  # 期望 301 https://www.puyouquan.com/kecheng.html?a=1
   curl -s https://puyouquan.com/api/health                                                       # 期望直接返回 {"ok":true…}，不跳转
   curl -s -o /dev/null -w '%{http_code}\n' https://puyouquan.com/api/admin/overview              # 期望 404
   curl -sI https://puyouquan.com/ | grep -i -E 'strict-transport|x-frame-options'                 # 跳转响应也带这两个头
   curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' http://puyouquan.com/x                # 期望 301 https://puyouquan.com/x（再由上面那块跳 www）
   sudo certbot renew --dry-run                                                                   # 期望 all simulated renewals succeeded
   ```
5. 出问题立即还原：`cp -a /root/pu8.conf.bak-<日期> /etc/nginx/conf.d/pu8.conf && nginx -t && systemctl reload nginx`。

默认站 `_`（备案前 IP 直访）保持原样。

---

## 2. api.env 新增的可选项

都在 `/etc/puyouquan/api.env`，改完 `systemctl restart pyq-api`。没有一项是必填的，留空即保持现状。

| 变量 | 作用 | 缺省 |
|---|---|---|
| `BACKUP_PUBKEY_FILE` | 备份加密公钥 PEM 文件路径（§3） | 空＝异地备份不加密，后台标红 |
| `BACKUP_PUBKEY` | 同上，单行写法（PEM 里换行写成 `\n`，或整个 PEM 的 base64）；与上一项二选一 | 空 |
| `ADMIN_HOST` | 后台唯一域名 | `www.puyouquan.com` |
| `PYQ_STATE_DIR` | `backup-status.json`、`deploy-info.json` 所在目录 | 与库同目录 `/var/lib/puyouquan` |

---

## 3. 备份加密密钥对（负责人或管理员在**本机**生成，私钥离线保管）

> **2026-12-07 负责人决定：异地备份暂不启用**，只用服务器本机每日快照（04:12，留 7 份）＋发版前快照（§4，留 5 份）。本节与 §5 的解密演练留作以后启用异地备份时照做；后台系统状态里「异地未配置」红字与「还没有恢复演练记录」提示照常显示，属预期。

### 3.1 生成（本机，不在服务器上）

需要 OpenSSL（macOS / Linux 自带；Windows 用 Git Bash）。私钥加口令：

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes-256-cbc -out pyq-backup-priv.pem   # 按提示设口令（记在密码管理器里）
openssl pkey -in pyq-backup-priv.pem -pubout -out pyq-backup-pub.pem                                 # 导出公钥（要输一次口令）
```

- `pyq-backup-priv.pem`（私钥）：**不上服务器、不进仓库、不发对话**。存两份离线副本（如加密 U 盘 + 密码管理器附件），口令另存。
- `pyq-backup-pub.pem`（公钥）：可以公开，只能加密、不能解密。

### 3.2 公钥放服务器

```bash
# 本机：scp pyq-backup-pub.pem <服务器>:/tmp/
install -m 644 -o root -g root /tmp/pyq-backup-pub.pem /etc/puyouquan/backup_pub.pem && rm -f /tmp/pyq-backup-pub.pem
echo 'BACKUP_PUBKEY_FILE=/etc/puyouquan/backup_pub.pem' >> /etc/puyouquan/api.env
systemctl restart pyq-api
systemctl start pyq-backup.service            # 立即跑一次备份
journalctl -u pyq-backup -n 20 --no-pager     # 期望「异地备份完成 → …pyq-日期.db.enc（已加密）」
cat /var/lib/puyouquan/backup-status.json     # offsite.encrypted 应为 true，keyfp 为公钥指纹
```

核对指纹一致（本机）：`node api/backup-crypt.js fingerprint pyq-backup-pub.pem` 应与 `backup-status.json` 的 `offsite.keyfp` 相同。

前提：异地备份 `BACKUP_S3_*` 已配置（`api/s3.js` 文件头有各项说明；建议子账号、只授权该桶 `pyq-db/` 前缀读写删，并在对象存储侧开版本保留或对象锁）。未配置时后台显示「异地备份未配置」。

### 3.2a 启用加密后：清理异地历史明文对象（v70.7 审核修补）

启用公钥后，脚本只删「当天」的明文旧对象（同一天只留一份）；**此前各天的明文 `pyq-日期.db` 仍留在桶里**，要等 30 份轮换才会挤掉，开了版本保留的桶里还会留着历史版本。按下面一次性清掉（不涉及任何密钥值，凭据照旧从 api.env 读）：

1. 先确认加密链路可用：`backup-status.json` 的 `offsite.encrypted` 为 `true`，且按 §5 用离线私钥对**最新一份 `.db.enc`** 做过一次恢复演练、`integrity_check=ok`（没演练通过前不要删明文——明文是此时唯一能直接恢复的异地副本）。
2. 列出要删的明文对象（只读，先看清单）：
   ```bash
   sudo -u pyq bash -c 'set -a; . /etc/puyouquan/api.env; cd /opt/puyouquan/api; /opt/node/bin/node -e "const S3=require(\"./s3\"),c=S3.cfgFromEnv();S3.listKeys(c,c.prefix).then(k=>console.log(k.filter(x=>/pyq-\d{4}-\d{2}-\d{2}\.db$/.test(x)).join(\"\n\")))"'
   ```
3. 核对清单只含 `pyq-日期.db`（不带 `.enc`）后删除：
   ```bash
   sudo -u pyq bash -c 'set -a; . /etc/puyouquan/api.env; cd /opt/puyouquan/api; /opt/node/bin/node -e "const S3=require(\"./s3\"),c=S3.cfgFromEnv();S3.listKeys(c,c.prefix).then(async k=>{for(const x of k.filter(x=>/pyq-\d{4}-\d{2}-\d{2}\.db$/.test(x))){await S3.deleteObject(c,x);console.log(\"已删\",x)}})"'
   ```
4. 桶开了**版本保留 / 对象锁**时，上面的删除只是加了删除标记，历史明文版本仍在：到对象存储控制台对 `pyq-db/` 前缀筛「历史版本」，删除 `.db`（非 `.enc`）的历史版本；或加一条生命周期规则「历史版本 N 天后删除」（N 不小于对象锁期限）。对象锁未到期的版本删不掉，到期后再删。
5. 再列一次（第 2 步命令）应为空；`.db.enc` 份数不变。登记备查：`node admin.js drill other ok 0 清理异地历史明文`（写 cli:drill 审计）。

### 3.3 换钥

重新按 3.1 生成，替换 `/etc/puyouquan/backup_pub.pem` 并重启。旧私钥要继续保管到用它加密的最后一份异地副本过了保留期（默认 30 天）。

---

## 4. 发版回滚与发版前快照

每次发版 `publish.sh` 会：

- 落位前做一份 DB 快照到 `/var/backups/puyouquan/predeploy/pyq-predeploy-<UTC时间>-<commit>.db`（保留最近 5 份，权限 600）；
- 留上一版：`/var/www/puyouquan/index.html.prev`、`/var/www/puyouquan/site.prev/`、`/opt/puyouquan/api.prev/`；
- 写部署记录 `/var/lib/puyouquan/deploy-info.json`（后台系统状态读它）；把自己留在 `/opt/puyouquan/publish.sh`。

回滚（秒级，部署记录会追加一条 rollback）：

```bash
bash /opt/puyouquan/publish.sh --rollback index   # 只回滚编辑器
bash /opt/puyouquan/publish.sh --rollback site    # 只回滚官网（含后台页）
bash /opt/puyouquan/publish.sh --rollback api     # 回滚 API 代码并重启 pyq-api（库不动：新加的表 / 列旧代码会忽略）
bash /opt/puyouquan/publish.sh --rollback all
```

**跨期 1a 回滚 API 再升级**（新后台 `/admin/` 上线后适用；见 `docs/spec-2026-12-admin-1a.md` §10）：回滚期间旧代码不维护期 1a 的列——再升级时迁移会自动纠正「已上架却带下架 / 锁定 / 回收站记录」的行、把回滚期间提交的更新审核的提交时间改成保存时间，并把旧后台在回滚期间做的「下架」补成平台下架（原因取审计）。不会自动纠正的两项：① 回滚期间作者改过的谱，谱种缓存不重算——再升级后在服务器上执行 `sudo -u pyq /opt/node/bin/node -e 'const {DatabaseSync}=require("node:sqlite");new DatabaseSync("/var/lib/puyouquan/pyq.db").prepare("DELETE FROM admin_settings WHERE k = ?").run("kind_ver")'` 再 `systemctl restart pyq-api`（删掉规则版本记录＝下次启动按「规则变了」处理），进程内会按批全表重算（2 万首约半分钟，期间列表显示旧值）；② 回滚期间被驳回后又重新提交的新发布，队列「已等多久」偏长（从上一次提交算），审核时以谱面为准即可。

**期 1a 起旧版后台 `admin.html` 的三处行为变化**（旧页代码没改，服务端规则变了；切换日前照常可用）：① 「举报」页对**已下架（私有）**的谱点「预览谱面」会提示「查看私有草稿需要填写原因……旧版后台不能填写原因，请到新后台 www.puyouquan.com/admin/ 查看」——私有草稿只在新后台填原因后查看（留痕）；② 对**自己的谱**点「下架 / 通过 / 驳回」返回「不能处理自己的曲谱（请由另一位管理员处理）」；③ 对状态已变的谱（如别的管理员刚处理过、已上架且没有待审更新的谱再点「通过」）返回「当前状态不能执行这个操作：…」，刷新列表即可。

数据库**不自动回滚**。确需用发版前快照恢复时：先按 `docs/runbook-restore-drill.md` §3 校验快照完整性 → `systemctl stop pyq-api` → 备份现库（连同 `-wal`、`-shm`）→ 用快照替换 `/var/lib/puyouquan/pyq.db`（属主 pyq、权限 600）→ `systemctl start pyq-api` → `/api/health` 的 `db` 为 `ok`。快照之后到恢复之间的新数据会丢，务必先与负责人确认。

---

## 5. 恢复演练（含解密）与登记

1. 本机演练步骤照 `docs/runbook-restore-drill.md`；异地副本按 §5b（解密）走。
2. 演练做完登记一条（后台系统状态与告警读它，没有记录时标红）：

   ```bash
   cd /opt/puyouquan/api && sudo -u pyq /opt/node/bin/node admin.js drill restore ok 900 "本机快照恢复演练，RPO 1 天"
   sudo -u pyq /opt/node/bin/node admin.js drill decrypt ok 600 "异地加密副本解密演练"
   ```

   参数：种类 `restore` / `decrypt` / `other`，结果 `ok` / `fail`，RTO 秒数（可省），备注。也可在后台调用 `POST /api/admin/sys/drills`。

---

## 6. 管理员任免只走服务器命令行

期 0 起网页只能在「普通用户 / 创作者」之间改角色，不能任命管理员、也不能改动其他管理员。新增或撤销管理员：

```bash
cd /opt/puyouquan/api
sudo -u pyq /opt/node/bin/node admin.js set-role <手机号> admin   # 任命
sudo -u pyq /opt/node/bin/node admin.js set-role <手机号> user    # 撤销
sudo -u pyq /opt/node/bin/node admin.js logs 20                   # 审计里能看到 via=cli、执行人（sudo 前的登录账号）
```

`grant`、`revoke`、`gen-codes`、`seed-fix --apply`、`scan-xss --quarantine`、`drill`、`unlock`（§8）同样写审计（操作人记「系统」，执行人记登录账号）。

---

## 7. 上线后一次性核对清单

| # | 项 | 怎么看 | 期望 |
|---|---|---|---|
| 1 | 子域打不到后台接口 | §1.1 前两条 curl | 404 |
| 2 | 后台页只在 www | §1.1 第三条 | 301 到 www |
| 3 | apex 跳 www | §1.2 第 4 步 | 301 |
| 4 | 审核预览能打开 | 后台「待审核」点「预览谱面」 | 新标签页在 zhipu 打开谱面；5 分钟后刷新提示「请从后台重新打开预览」 |
| 5 | 备份状态 | 后台概览下方系统状态一行 | 「备份 x 小时前」；异地未配置 / 未加密时为红字 |
| 6 | 发版前快照 | `ls -l /var/backups/puyouquan/predeploy/` | 有本次发版的快照 |
| 7 | 部署记录 | `cat /var/lib/puyouquan/deploy-info.json` | 最后一条是本次 commit |
| 8 | 演练登记 | §5 | 系统状态不再提示「还没有恢复演练记录」 |
| 9 | 异地无历史明文 | §3.2a 第 2 步 | 启用加密并演练通过后，清单为空（开版本保留的桶另查历史版本） |

---

## 8. 版权锁定：申诉成立后怎么解锁（期 1a）

新后台「下架」时勾了「版权投诉成立，锁定」的谱，作者不能再发布（编辑器弹「这首谱因版权投诉成立已被锁定……」）。锁定跟着曲谱 id 走：作者删掉云端谱、再用编辑器里的本机副本以同一 id 传上来，仍然锁定（按审计判）；这种重建的谱，后台的「重新上架」也点不了。网页上没有解锁按钮，申诉成立后在服务器上解锁：

```bash
cd /opt/puyouquan/api
sudo -u pyq /opt/node/bin/node admin.js unlock <曲谱id> "申诉成立：已核实授权（工单或邮件编号）"   # 原因 2–200 字，必填，记入审计
sudo -u pyq /opt/node/bin/node admin.js logs 5                                                   # 能看到 cli:unlock、执行人与原因
```

- 曲谱 id：新后台曲谱详情的「曲谱编号」，或站内信 / 举报里的链接参数（`?mine=` / `?pub=` 后面那一段）。
- 只对锁定的谱生效：行上锁定，或作者删掉重建、审计里仍锁定的都算。没有锁定的命令直接拒绝，不写审计。作者已经删掉、还没重传的 id 也可以先解锁，重传后生效。
- 怎么认出「删掉重建、仍锁定」的谱：这类谱在新后台列表与详情里**看不出锁定**（不显示平台下架、没有锁定标记、不在「平台下架」筛选里），作者发布却提示已被锁定。核对办法：曲谱详情「审核与处置历史」里，最近一条带「锁定」的下架之后没有「解除锁定」；或直接执行上面的 `unlock`——它自己按审计判定，没锁定就拒绝、不写审计。列表与详情直接标出这一状态排在期 1b。
- 解锁只清锁，平台下架记录与原因都保留。作者重新发布后进待审，审核队列标「重提」并显示原下架原因，照常审核。新后台曲谱详情的「审核与处置历史」里显示「解除锁定（命令行）」。
- 不用命令行的情形：没被作者删过、上架过的锁定谱，另一位管理员在新后台点「重新上架」就会恢复原上架版本并解除锁定。命令行是给「作者删掉重建的」和「从没上架过的」锁定谱用的。
- 解锁错了：解锁不改谱面与上架快照。作者重新提交后在审核队列驳回，或对它再做一次「下架」并勾选锁定（待审或已上架的谱才能下架）。
