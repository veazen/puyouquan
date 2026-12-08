# 平台管理中心期 1a 实现契约（新后台外壳 ＋ 内容）

> 状态：**契约定稿**（契约人，2026-12-08）。服务端组 **S** 与前端组 **F** 按本文并行开发、互不等待；实现与本文不一致的，在各自返回里写明「差异 ＋ 原因」，由集成人裁定后回写本文。
> **集成裁定已回写**（集成人，2026-12-08，`wip/adm1a-int`）：S 的 7 处差异与 F 的 6 处扩展全部接受，正文相应各节已改（改处标「集成裁定」），汇总见 §9。
> 依据：`docs/plan-2026-12-admin.md`（下称「方案」）§0、§2.2–2.4、§3、§4.2、§4.3.1、§4.5、§5（期 1a 仍用期 0 的 `adminGate` ＋ `requireAdmin`，权限点只标注）、§6.1–6.2、§6.5 标「1a」各行、§7.2、§7.8、§8、§10 D4；负责人 2026-12-02「D1–D12 按建议」、2026-12-08「另派一组代理和主线同时做后台期 1a」；`PROJECT.md` 第 7 行与 v70.7「平台组（后台期 0）」集成记录、`docs/runbook-admin-p0.md`。
> 基点：tag `adm1a-base`＝`eef0801`（线上 v70.8 ＋ 文档）。文中「`文件` 函数名」以基点代码为准（行号会漂，按函数名 grep）。
> 与主线并行：主线 v70.8b（和弦引擎）同时在改 `muse-tab/index.html` 的和弦相关函数；冲突面见 §7.3。
> **硬规则**（任务书原文，违反即返工）：只增表、只增列（`ALTER TABLE … ADD COLUMN` ＋ try/catch，可空或带 DEFAULT），迁移幂等；`scores.status` 枚举、`pub_*` 快照规则、`users.role` 三值语义不改；旧接口响应形状只增字段不删、不带新参数时行为不变；旧后台 `admin.html` 与其 5 个测试套件零回归；`musetab-*` 键与 song 字段永不改名删除；手机号一律脱敏（响应不含完整手机号）；写接口全部审计、批量一个事务；新后台无内联脚本、强制 CSP、不引 CDN、不引打包器；编辑器只改审核预览（`?review=`）的操作条，旧外壳 `?shell=classic` 与 `?next=0` 零差异，`node deploy/check-syntax.js muse-tab/index.html` 必过，模板字符串里不写裸反引号；**不改 `.github/workflows/deploy.yml`**；服务器凭据 / 密钥不进代码与对话；不把模型标识写进提交 / 代码；**不改更新日志、`APP_VER`、`PROJECT.md`**。

---

## §0 速读

| 组 | 交付 | 约 |
|---|---|---|
| **S** 服务端 | `api/db.js` 迁移（scores 10 列、admin_logs 2 列、1 张表、9 个索引）；谱种 / 来源缓存与进程内回填；下架 / 回收状态机与到期清除；11 条新后台路由、4 条后台路由改动（只增字段 / 前置校验）、作者侧发布 / 下架 / 保存 3 处内部改动；公开端谱种覆盖；审计自动带 `perm` / `req_id`；CLI 两处；`api/admin1a.test.js`（新）、`api/admin1a.perf.js`（新）、`api/db.test.js` 扩 | 4 人日 |
| **F** 前端 | `muse-tab/site/admin/`（`index.html` ＋ `admin.css` ＋ `core.js` ＋ `m-content.js` ＋ `m-ops.js`）；编辑器审核预览操作条；旧页页头链接与 `AD_ACT` 只增；`deploy/publish.sh` 缓存规则、`deploy/pyq-api.conf` 的 `/admin/`（强制 CSP、no-cache）；`tv_admin.js` / `tv_admin_xss.js`（桩模式 ＋ 真服务端模式） | 3.5 人日 |

相对方案的**细化与差异**（各有理由，详见对应小节）：

1. **索引按「排序键进索引」重排**（§2.1）：方案 §6.2 的 `scores(kind_pz, status)`、`scores(takedown_by)` 改为 `(kind_pz, updated_at DESC)`、`(kind_pz, pub_at DESC)`、`(takedown_by, updated_at DESC)`，另加 `(updated_at DESC)` 等。2 万首探针：全部状态首页 45ms → 2ms，按谱种 30–377ms → 1.5–2.8ms，原方案两列索引对稀有谱种 / 下架筛选仍要扫表（附录 A）。
2. **新增列 `scores.sub_at`**（提交审核时间，§2.4）：队列「最老在前、已等 N 小时」（方案 §4.2.2）要它；`updated_at` 是草稿保存时间，作者提交后编辑器还会自动保存。
3. **契约补 4 条方案 §6.5 未列的接口**：`GET /api/admin/meta`、`GET /api/admin/scores/:id/history`、`GET /api/admin/scores/:id/thumb`、`PUT /api/admin/settings/:k`——分别给筛选项与模板、详情页「审核与处置历史」、待审谱草稿缩图（公开缩图接口只出已上架快照）、驳回模板入库后的编辑。
4. **谱种规则版本 `kind_ver`**（§2.2）：`api/kindname.js` 一改（主线也可能改），缓存列在进程内全表重算，不用人工迁移。
5. **错误响应只增一个机器码**：`{error, code}`（§3.0），前端按码分支（如 `need_reason` 弹原因框）；旧错误不带 code，形状不变。
6. 期 0 已完成的不重做：审核预览一次性令牌、`/api/admin/reviews` 的 `cursor` / `sort`、Host / Origin / Content-Type 闸、审计同事务。

---

## §1 范围与不做

### 1.1 方案 §7.2 逐条落地

| §7.2 条目 | 1a 落地 | 归属 | 验收（§6.1） |
|---|---|---|---|
| `/admin/` 外壳、导航、hash 路由、`core.js`（表格、分页、弹窗、`esc` 含单引号、CSV 防公式注入） | §4.1–4.5 | F | V8、V9、V10 |
| 强制 CSP | nginx 响应头 ＋ 页内 meta（§4.6） | F | V11 |
| `publish.sh` 缓存规则扩到 `admin/*.js` | §4.7 | F | V12 |
| 全部曲谱（筛选、分页） | `GET /api/admin/scores`（§3.3）＋ 页面（§4.4.2） | S ＋ F | V3 |
| `kind_pz` / `kind_sub` / `src_kind` 缓存列与分批回填 | §2.2、§2.3 | S | V3、K 段 |
| 下架方区分、重新上架、回收删除 | 状态机 §2.5；接口 §3.9–§3.12 | S ＋ F | V6、V7 |
| 谱种覆盖 | `kind_ovr`（§2.9、§3.11），公开端同步生效 | S ＋ F | U 段 |
| 审核队列：缩图、等待时长、质量徽标、更新对比 | `status=queue`（§3.3）、`/thumb`（§3.7）、`/diff`（§3.5） | S ＋ F | Q 段 |
| 驳回模板入库 | `admin_settings`（§2.6、§3.2、§3.15） | S ＋ F | G 段 |
| 退回作者修改 | `/review` 的 `action=return`（§3.8） | S ＋ F | T 段 |
| 预览内操作条（`postMessage`） | §5 | F | V5 |
| 平台下架后重提标记 | 队列项 `type=resubmit` ＋ 原下架原因（§3.3） | S ＋ F | V7 |
| 批量驳回 / 下架 | `POST /api/admin/scores/bulk`（§3.13） | S ＋ F | V4 |
| 私有草稿查看填原因留痕 | §2.7 | S ＋ F | V 段 |
| 自操作禁止 | §2.8 | S | 自操作段 |
| 公告预览与二次确认 | 页面（§4.4.4），接口不变 | F | O 段 |
| 兑换码表单与筛选 | `GET /api/admin/codes` 加筛选与翻页（§3.16）＋ 页面（§4.4.5） | S ＋ F | C 段 |

### 1.2 导航：1b 以后的模块怎么处理

新后台只放**已经有地方可去**的项，不留死链接、不放「即将上线」：

| 方案 §3 模块 | 1a 导航项 | 去向 |
|---|---|---|
| 概览 | 概览 | `../admin.html`，标「旧版后台」 |
| 内容 | 审核队列、全部曲谱 | 新页（`#/content/queue`、`#/content/scores`） |
| 内容 · 举报 | 举报 | `../admin.html`，标「旧版后台」（举报结论与回执是 1b） |
| 用户 | 用户 | `../admin.html`，标「旧版后台」 |
| 运营 | 公告、兑换码 | 新页（`#/ops/bcast`、`#/ops/codes`） |
| 运营 · 课程 | 课程 | `../kcadmin.html`（原样） |
| 系统（审计日志、订单、系统状态） | 审计与系统 | `../admin.html`，标「旧版后台」 |
| 工单、曲库、编辑精选、质量、预约、后台成员、注销 | 不出现 | 1b / 2 / 3 再加 |

旧页链接一律同标签页打开（同一会话、同一 www 域）。

### 1.3 不做 / 顺延

| 项 | 处理 |
|---|---|
| 举报结论与回执、工单收件箱、官方曲库面板、编辑精选、审计日志新页与导出、订单分页、预约、系统页图形化 | 期 1b（方案 §7.3） |
| 概览看板、质量模块、导入报告 skip 徽标 | 期 2 |
| `PERMS` / `requirePerm` / 审核员角色 / 高危再验证 / 用户处置 / 注销 / 切换日 | 期 3（本期只在路由上标权限点） |
| 公告定向与定时、兑换码批次 / 作废 / 导出 | 期 4 |
| 批量通过、后台改标题 / 演唱 / 署名、认领锁、SLA | 不做（方案 §9） |
| 危险字段徽标进**列表** | 不做：保存时 `scoreDataDanger` 已拒收，列表扫 data 违背「列表不碰大字段」；改在 `/diff` 现场算、详情里显示 |

### 1.4 带进 1a 的旧遗留（`PROJECT.md` §9.0「P3 v70.7 审核遗留」⑥⑦，标了「后台期 1a」）

- ⑥「管理员在非 www 主机按普通创作者处理 / 直接上架改走后台接口」：会改变负责人本人的发布流程，列 **§8 拍板**；拍板前 S 不动 `publish` 的管理员直发分支。
- ⑦「备份曾加密就不再接受明文」：负责人 2026-12-07 决定异地备份暂不启用，本条随启用异地备份一起做，1a 不做。

---

## §2 数据

### 2.1 DDL 与迁移位置

位置：`api/db.js`，紧接期 0 迁移块（`sys_probe` 建表、系统账号 `sys0000` 补建）之后、`function tx(` 定义之前，另起一块「平台方案期 1a」。理由：`q` 对象里的新语句引用新列，`db.prepare` 遇到不存在的列直接抛错，迁移必须先于 `const q = {`。

```js
/* 平台方案期 1a（docs/spec-2026-12-admin-1a.md §2）：列只增、表只增、索引只增；迁移幂等（ALTER 失败＝列已存在） */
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
```

| 列 | 类型 / 缺省 | 含义 |
|---|---|---|
| `scores.takedown_by` | TEXT NOT NULL DEFAULT `''` | `''` 未下架 · `'owner'` 作者下架 · `'platform'` 平台下架（§2.5） |
| `scores.takedown_note` | TEXT NOT NULL DEFAULT `''` | 平台下架原因（≤200 字；作者重提时给审核员看，D4） |
| `scores.takedown_at` | INTEGER | 下架时间（秒） |
| `scores.takedown_lock` | INTEGER NOT NULL DEFAULT 0 | 1＝版权投诉成立锁定，作者不能再发布 |
| `scores.purge_at` | INTEGER | 非空＝在回收站；到点由 API 进程级联删除 |
| `scores.kind_pz` / `kind_sub` | TEXT | **生效谱种**：有覆盖＝覆盖值，否则按草稿推断；NULL＝未算（显示「推断中」） |
| `scores.src_kind` | TEXT | 来源 `mxl` / `midi` / `gp` / `arr` / `lib` / `native`；NULL＝未算 |
| `scores.kind_ovr` | TEXT | 谱种覆盖 JSON `{"pz":"jita","sub":"tanchang"}`；NULL＝无覆盖 |
| `scores.sub_at` | INTEGER | 最近一次进入待审（新发布 / 重提 / 更新审核）的时间 |
| `admin_logs.perm` | TEXT | 期 3 权限点（如 `content.review`）；被拒行也写 |
| `admin_logs.req_id` | TEXT | 请求 id（12 位 base64url），批量各行共享 |
| `admin_settings(k, v, by, at)` | 表 | 运行时配置（只放无密钥的项）：v＝JSON 文本，by＝操作人 id，at＝秒 |

回滚到旧 api：新列全部可空或带缺省，旧代码插入照常；旧代码不认识的列不影响查询。新索引让每次保存多更新 3 个 B 树节点（`idx_scores_upd`、`idx_scores_kind`、`idx_scores_takedown` 含 `updated_at`），微秒级（S 在性能脚本里报 PUT 前后对比）。

### 2.2 谱种 / 来源缓存的口径

- **生效谱种**：`kind_ovr` 有合法值 → 用覆盖；否则 `KIND.pubKindOf(d)` 的 `pz` / `sub`，`d`＝`JSON.parse(scores.data)`（解析失败按 `{}`，与 `pubShapeData` 的兜底同口径 → 简谱 › 歌曲）。**读草稿 `data` 不读 `pub_data`**：后台审的是作者当前稿；已上架且没有未发布修改的谱 `data`＝`pub_data`，与谱库卡片同值（测试钉住）；有未发布修改的按草稿算（就是待提交的那一版）。
- **来源**：id 以 `lib-` 开头 → `lib`；否则 `d.src.via` 是 `mxl` / `midi` / `gp` / `arr` 之一（与编辑器 `srcNorm` 的 `SRC_VIA` 同一张表）→ 取它；其余 → `native`（谱友圈里新建，或来源不明的老谱）。软件名 `sw` 不进列，`/diff` 现场给。
- **写入时机**：
  1. `PUT /api/scores/:id`：`scoreDataDanger` 通过后现场算，与写谱放进同一个 `tx()`；行上有 `kind_ovr` 时谱种仍取覆盖值、只更新 `src_kind`。（集成裁定：实现为新增的 `scoreUpsertK` 一条 upsert 连同三列一起写，整行只重写一次；旧 `scoreUpsert` 不动。）
  2. 其他改 `data` 的路径不现场算，把三列置 NULL（作废）交给回填：`seedLibrary` 的刷新分支、`admin.js seed-fix --apply`。新插入的行（`seedLibrary` / `seedPublished` 补种）三列本来就是 NULL。
  3. 回填任务（§2.3）。
- **规则版本**：`KIND_VER`＝`api/kindname.js` 文件内容 sha256 前 12 位，启动时算；`admin_settings` 里 `k='kind_ver'` 与它不同（含没有这一行）＝规则变了 → 回填任务第二阶段全表重算，跑完写回。主线改了 `kindname.js` 合入后第一次启动自动重算；重算期间列表显示旧值（不是 NULL），新保存的谱立即按新规则。（集成裁定：首次上线时整表都还没算过（没有任何 `kind_pz` 非空的行），第一阶段算完即是新规则，直接记版本，不再跑第二阶段全表重算——结果相同。）
- `api/kindname.js` 本期**不改**（`@pq-kindname` 段与编辑器逐字节同一份），只消费 `pubKindOf`、`pzHas`、`PZ`。

### 2.3 回填任务（API 进程内；不进启动迁移、不用 CLI 抢写锁）

- 函数 `kindBackfill()`（`api/server.js`）：`server.listen` 回调后 `KIND_BACKFILL_DELAY_MS`（缺省 3000，测试可设 0）起跑；之后每 10 分钟检查一次（`setInterval(…).unref()`）；同一时刻只跑一份。
- 第一阶段：`SELECT id, data, kind_ovr FROM scores WHERE kind_pz IS NULL LIMIT 200`（走 `idx_scores_kind`）。
- 第二阶段（只在 `kind_ver` 不同时）：`WHERE rowid > ? ORDER BY rowid LIMIT 200` 全表一遍，跑完写 `admin_settings('kind_ver', KIND_VER, 'sys0000', now)`。
- **每批至多 200 首且至多 50ms**（先到为准）；SELECT 与 UPDATE 都在同一个 `tx()` 里；批间 `setImmediate` 让出。探针：200 首（平均 28.8KB）解析＋推断中位 137ms、最大 274ms，所以 50ms 时间片是必要的；2 万首约 14 秒 CPU、约 300 片。（集成裁定：50ms 时间片**含提交**——按滑动估计的每行处理与每行提交耗时预判收批；回填期间关掉自动检查点、每批之后单独一步做被动检查点，不叠在某一批的提交上。不这样 2 万首回填期间 `/api/health` 会冲到 128–173ms。）
- 坏谱也写兜底值（简谱 › 歌曲 / `native`），不会留在 NULL 里反复重试。
- 进度 `kind_pending`＝`COUNT(*) … WHERE kind_pz IS NULL`（走索引），列表与 meta 接口带出；前端显示「谱种推断中：还有 N 首」。

### 2.4 `sub_at`（提交审核时间）

- `POST /api/scores/:id/publish`：状态从非 `pending` 变 `pending`（新发布 / 驳回后重提 / 平台下架后重提）时 `sub_at=now`；已上架谱提交更新审核、`rev_status` 从非 `pending` 变 `pending` 时 `sub_at=now`；本来就在审（重复点发布）不动；管理员直发上架不写。
- 迁移时给老库在审行补 `sub_at=updated_at`（§2.1 末句）。**不变式：队列里的行 `sub_at` 非空**（测试钉住）。
- 队列排序与「已等 N 小时」都用它。

### 2.5 下架 / 回收状态机（不改 `scores.status` 枚举）

| # | 触发 | 前置 / 分支（后台接口不满足 → 409 `bad_state`） | 写入 | 站内信 | 审计 |
|---|---|---|---|---|---|
| T1 作者下架 | `POST /api/scores/:id/unpublish`（作者） | 原 `status='published'` | 同旧（`status='private'`，清更新审核）＋ `takedown_by='owner'`、`takedown_at=now`；**原值是 `platform` 时这两列不动** | — | — |
| T1′ 作者撤回 | 同上 | 原状态是 `pending` / `rejected` / `private` | 同旧；`takedown_*` 不动 | — | — |
| T2 平台下架 | `POST …/:id/takedown`；`/review` 的 `unpublish`；`/bulk` 的 `takedown`；`DELETE`（先下架） | `status ∈ {published, pending}` 且 `purge_at IS NULL`（旧 `unpublish` 另放行 `rejected`，与期 0 行为一致） | `status='private'`、`review_note=note`、`rev_status=''`、`rev_note=''`、`takedown_by='platform'`、`takedown_note=note`、`takedown_at=now`、`takedown_lock=lock?1:0`（旧 `unpublish` 不动锁） | 「已被平台下架」（锁定另一版文案，§3.9） | `content:takedown`（旧路由仍记 `unpublish`） |
| T3 重新上架 | `POST …/:id/restore` | `status='private'` 且 `takedown_by='platform'` 且 `purge_at IS NULL` 且 `pub_at IS NOT NULL`（有上架过的快照） | `status='published'`、`review_note=''`、`takedown_by=''`、`takedown_note=''`、`takedown_at=NULL`、`takedown_lock=0`；**`pub_*` 不动、`pub_at` 不变**（原样恢复到原位置，不用草稿刷快照） | 「已恢复上架」 | `content:restore` |
| T4 平台删除（进回收） | `DELETE /api/admin/scores/:id?reason=` | `purge_at IS NULL` | 若 `status ∈ {published, pending, rejected}` 先按 T2（`note=reason`）；再 `purge_at=now+30×86400` | 「已被平台删除」 | `content:delete` |
| T5 移出回收站 | `POST …/:id/restore` | `purge_at IS NOT NULL` | `purge_at=NULL`（停在「平台下架」，要上架再点一次 T3） | — | `content:restore`（detail 写「移出回收站」） |
| T6 到期清除 | `housekeep()` 里的 `purgeDue()`（启动一次、之后每 6 小时） | `purge_at <= now` | 每首一个 `tx()`：`deleteScoreCascade(id, user_id)` ＋ 审计 | — | `content:purge`（`via='sys'`、`admin_id='sys0000'`、`actor='purge'`，detail 带原删除原因） |
| T7 作者重发 | `POST /api/scores/:id/publish` | `takedown_lock=0` 且 `purge_at IS NULL` | 同旧（创作者进待审 / 管理员直发）＋ `sub_at`（§2.4）；`takedown_*` **保留**（队列据此标「重提」） | — | — |
| T7x 锁定 | 同上 | `takedown_lock=1` | 403 `locked` | | |
| T7y 在回收站 | 同上 | `purge_at IS NOT NULL` | 403 `deleted` | | |
| T8 审核通过 | `/review approve`（含预览内、详情页） | 待审新发布 或 更新审核中 | 同旧；新发布另清 `takedown_by=''`、`takedown_note=''`、`takedown_at=NULL`、`takedown_lock=0`；管理员直发上架同样清 | 同旧 | `approve` / `rev-approve` |
| T9 审核驳回 | `/review reject`、`/bulk reject` | 同上 | 同旧；`takedown_*` 不动（再提交仍算重提） | 同旧 | `reject` / `rev-reject` |
| T10 退回修改 | `/review return` | 待审 / 更新审核中 / 已上架 | §3.8 | 新文案 | `content:return` |

T1 / T1′ 是作者下架接口按原状态走的两个分支，T7 / T7x / T7y 是作者发布接口的分支——作者侧接口不出 409（锁定与回收站是 403）。

不变量（测试逐条钉住）：

- 后台任何操作**不改** `updated_at`、`data`、`title`、`singer` 与全部 `pub_*`（快照只有审核通过的 `scoreSnap` 会刷）。`updated_at` 是作者云同步的冲突判据（`PUT` 比较它），后台改了会让作者下次保存吃 409。
- 公开端只认 `status='published'`：下架即不可见；快照留着供 T3 原样恢复。
- `seedLibrary` 对种过的 `lib-*`（`seed_log` 有记录）只在「仍在架、没被人改过」时刷新内容：平台下架（`status='private'`）或已清除（行不存在）都跳过 → **重启不复活**（验收用真进程重启，§6.1 V6）。后台不改 `updated_at`，所以 T3 恢复后官方谱照常随仓库刷新。
- `seedPublished` 只在库里一首已上架都没有时插两首示例谱：测试库若把全部谱下架后重启，会多出两首新 id 的官方示例（不是复活，非回归；测试别踩）。
- 清除后作者编辑器里的本机副本若再次同步上来，是一条新的私有行；它再发布进队列时按「重提」显示（`admin_logs` 里该 id 有 `content:purge`，§3.3 `resubmit.purged=1`）。

### 2.6 `admin_settings`

- 1a 的键（白名单）：`reject_tpl`（驳回模板，JSON 字符串数组）、`return_tpl`（退回修改模板）、`kind_ver`（系统内部，不经接口改）。
- 没有这一行时用缺省：`reject_tpl`＝旧页 `admin.html` 的 `REJECTS` 五条原文；`return_tpl`＝§3.2 示例里的四条。
- 旧页的 `REJECTS` 不动（旧页原样运行到切换日）。

### 2.7 私有草稿查看

- 对象：`status='private'` 的谱（含作者下架、平台下架、回收站）。
- 规则：读谱面内容、或由内容算出的东西之前必须给 `reason`（去首尾空白后 2–100 字），否则 400 `need_reason`。适用：`GET /api/admin/scores/:id`、`GET …/:id/diff`、`POST /api/admin/review-ticket`。`…/:id/thumb` 对私有谱一律 404（不走原因）。列表与 `…/:id/history` 不含谱面内容，不要原因（方案 §4.3.1 管的是「打开」）。
- 留痕：每次放行写一行 `action='view:score'`、`target`＝谱 id、`detail`＝原因、`perm='content.review'`。GET 不在写事务里：**先写审计再取数据**，审计写失败 → 500 且不返回内容。`review-ticket` 在写事务里，`view:score` 与 `review-ticket` 两行同提交。
- 待审、已驳回、已上架的谱照常可看，不要原因。
- 影响旧页：旧页「举报」页对**已下架（私有）**的谱点「预览谱面」会提示「查看私有草稿需要填写原因」——旧页代码不改，去新后台查看。期 0 的 5 个套件与 `tv_admin0` 都只预览待审谱，不受影响。

### 2.8 自操作禁止

- 判定：目标谱 `user_id === 当前管理员 id`。
- 禁止：`/review`（全部 action）、`/takedown`、`/restore`、`/kind`、`DELETE`、`/bulk`（含任一本人的谱即整批拒绝）。
- 响应：403 `{error:'不能处理自己的曲谱（请由另一位管理员处理）', code:'self_op'}`，按期 0 规则记被拒审计（`ok=0`）。
- 不禁止：查看（私有草稿同样要原因）、签发预览、改模板、公告、兑换码（「给自己发权益」属期 3 `ent.grant`）。
- 旧路由 `/review` 同样套用。不会卡死：管理员本人发布本来就直接上架（`publish` 路由管理员分支）；队列里出现本人的谱只有「成为管理员前提交的」一种，本人在编辑器里再点一次发布即直接上架。
- 列表项给 `mine:1`、`acts:[]`，前端不出操作按钮。

### 2.9 谱种覆盖与公开端

- `POST /api/admin/scores/:id/kind` 写 `kind_ovr`＝`{"pz","sub"}`（两项都要，`KIND.pzHas(pz, sub)` 为真），同时把 `kind_pz` / `kind_sub` 写成覆盖值；清除时 `kind_ovr=NULL` 并按草稿现场重算。
- `lib-*` 不许覆盖（409 `bad_state`「官方曲库谱的谱种只在仓库改」，方案 §4.3.2）。
- **公开端**（谱库列表、搜索、`/api/pub/cats` 计数、收藏 / 点赞卡片）：在 `pubShape` 里统一套——行里 `kind_ovr` 是合法 JSON 且 `pzHas` 为真时，卡片 `pz` / `sub` 换成覆盖值，`also` 去掉与覆盖同一级的项和原主谱种；`inst`、`fx`、`type`、`typeLabel` 不动（谱名印在谱面上，后台不改）。没有覆盖的谱输出逐字节不变。为此喂给 `pubShape` 的 `pubList`、`pubAll`、`favCards`、`likeCards` 的 SELECT 只增选 `s.kind_ovr`（`pubShape` 不把它放进响应）；`pubSearchAll` 基点虽已无调用，**也要同样加**——`api/db.test.js` 断言 `pubList` / `pubAll` / `pubSearchAll` 三条 SELECT 列逐字相同。`pubGet`（公开详情、SSR 落地页、封面）不出谱种，不受影响。
- `/api/pub/cats` 的 60 秒缓存（`catsCache`）不因覆盖作废：覆盖后计数最多晚 60 秒，接受。

---

## §3 接口

### 3.0 通用约定

- **鉴权**：全部 `/api/admin/*` 仍走期 0 `adminGate`（Host / Origin / Sec-Fetch-Site / 非 GET 须 `application/json`）＋ 每条 `requireAdmin`；权限点只标注，期 3 换 `requirePerm`。
- **权限点标注**：`routes` 每项加第 5 个元素（`['GET', /^\/api\/admin\/scores$/, true, handler, 'content.view']`）；分发器 `serve()` 把它与本次请求的 `req_id` 放进 `reqCtx`，`adminLog()` / `audit()` / `auditDeny()` 自动写进 `admin_logs.perm` / `req_id`（在路由匹配之前就被 `adminGate` 拒掉的请求没有权限点，`perm` 记 NULL）。处理函数可按分支改写（私有谱查看改记 `content.review`）。期 0 的 29 条路由同样补标注（§3.20），行为不变。
- **req_id**：每个 `/api/admin/*` 请求一个，`crypto.randomBytes(9).toString('base64url')`（12 位；字母为主，不会被误判成手机号）。
- **写事务**：分发器已把非 GET 的同步后台处理函数整体包进 `tx()`（期 0）；新写路由保持**同步函数**，业务写 ＋ 审计 ＋ 站内信同提交，任一抛错整体回滚。
- **错误**：`ApiError` 加可选第三参 `code` 与可选附加字段 → `{error, code, …}`；不带 code 的旧错误照旧 `{error}`。

| code | HTTP | `error` 文案 | 场景 |
|---|---|---|---|
| `need_reason` | 400 | 查看私有草稿需要填写原因（会记入审计） | §2.7 |
| `self_op` | 403 | 不能处理自己的曲谱（请由另一位管理员处理） | §2.8 |
| `bad_state` | 409 | 当前状态不能执行这个操作：{原因} | 状态机前置不满足（§2.5） |
| `bad_kind` | 400 | 谱种不合法 | `/kind`、列表 `kind` |
| `bad_cursor` | 400 | cursor 不合法 | 列表 |
| `too_many` | 400 | 一次最多处理 50 首 | `/bulk` |
| `bulk_item` | 409 | 第 {n} 首《{标题}》{原因}；本次批量未执行任何操作 | `/bulk` 某条不满足，附 `index`（从 0 起）、`id` |
| `locked` | 403 | 这首谱因版权投诉成立已被锁定，不能重新发布；如有异议请联系 support@puyouquan.com | 作者发布 |
| `deleted` | 403 | 这首谱已被平台删除，不能重新发布 | 作者发布 |

  其余沿用：401「请先登录」、403「需要平台管理员权限」、403 Host / 跨站、415、429「后台写操作太频繁，请一分钟后再试」、404「谱面不存在」、400 参数文案。
- **列表**：参数 `cursor`、`limit`（缺省 50，上限 200，非法按缺省），返回 `{items, next}`（扩展旧接口时沿用旧键名并加 `next`，如 `codes`）。`cursor` 对前端是不透明字符串，格式 `<排序键整数>:<rowid>`（`^\d{1,12}:\d{1,15}$`）；换筛选条件必须丢掉 cursor。
- **列表绝不选** `data`、`pub_data`、`thumb`、`pub_thumb`，也不算 `pub_dirty`（要比较两个大字段）；缩图给 URL（§3.7）。
- **手机号**：本期新接口一律不返回手机号（作者只给昵称）；旧接口照旧打码。
- **时间**一律 Unix 秒（10 位整数）。
- **限流**：期 0 每人每分钟 60 次写；`/bulk` 按 `ids.length` 计（额度不够 → 429，什么都不写）。

### 3.1 路由总表（1a）

| 方法 · 路径 | 新 / 改 | 权限点（期 3） | 审计动作 | 节 |
|---|---|---|---|---|
| GET `/api/admin/meta` | 新（契约补） | content.view | — | §3.2 |
| GET `/api/admin/scores` | 新 | content.view | — | §3.3 |
| GET `/api/admin/scores/:id` | 改（只增字段；私有要原因） | content.view（私有：content.review） | `view:score`（私有） | §3.4 |
| GET `/api/admin/scores/:id/diff` | 新 | content.view（私有：content.review） | `view:score`（私有） | §3.5 |
| GET `/api/admin/scores/:id/history` | 新（契约补） | content.view | — | §3.6 |
| GET `/api/admin/scores/:id/thumb` | 新（契约补） | content.view | — | §3.7 |
| POST `/api/admin/scores/:id/review` | 改（加 `return`、状态前置、下架列、自操作） | content.review（`unpublish`：content.takedown） | 旧名照旧 ＋ `content:return` | §3.8 |
| POST `/api/admin/scores/:id/takedown` | 新 | content.takedown | `content:takedown` | §3.9 |
| POST `/api/admin/scores/:id/restore` | 新 | content.takedown | `content:restore` | §3.10 |
| POST `/api/admin/scores/:id/kind` | 新 | content.takedown | `content:kind` | §3.11 |
| DELETE `/api/admin/scores/:id` | 新 | content.delete（△） | `content:delete` | §3.12 |
| POST `/api/admin/scores/bulk` | 新 | content.takedown | 逐条 `reject` / `rev-reject` / `content:takedown` | §3.13 |
| POST `/api/admin/review-ticket` | 改（私有要原因） | content.review | `review-ticket` ＋ `view:score`（私有） | §3.14 |
| PUT `/api/admin/settings/:k` | 新（契约补） | sys.config（△） | `sys:setting` | §3.15 |
| GET `/api/admin/codes` | 改（筛选、翻页） | ops.codes | — | §3.16 |
| POST `/api/admin/codes` | 不变（生成逻辑抽函数） | ops.codes | `codes` | §3.16 |
| POST `/api/admin/broadcast` · GET `/broadcasts` · DELETE `/broadcasts/:id` | 不变 | ops.bcast（△） | `broadcast` / `bcast-del` | §3.17 |
| GET `/api/admin/reviews` | 不变（期 0 已加 `cursor` / `sort`） | content.view | — | §3.17 |
| PUT `/api/scores/:id` | 改（内部） | — | — | 写谱种缓存，响应不变（§2.2） |
| POST `/api/scores/:id/publish` | 改 | — | — | §3.18 |
| POST `/api/scores/:id/unpublish` | 改（内部） | — | — | §3.18 |
| GET `/api/scores`、GET `/api/scores/:id` | 改（只增字段，可选） | — | — | §3.18 |
| 公开 GET `/api/pub/scores`、`/api/pub/cats`、`/api/favorites`、`/api/likes`（卡片） | 改（内部） | — | — | 谱种覆盖 §2.9 |

### 3.2 GET `/api/admin/meta`

给前端的筛选项、模板与计数（一次取齐，免得前端硬编码谱种表）。

```json
{
  "pz": [{"id":"jianpu","name":"简谱","subs":[{"id":"gequ","name":"歌曲"},{"id":"erge","name":"儿歌"}]}],
  "src": {"mxl":"MusicXML 导入","midi":"MIDI 导入","gp":"Guitar Pro 导入","arr":"智能配谱","lib":"官方曲库","native":"站内制作"},
  "tpl": {
    "reject": ["谱面音符/节拍错误较多","歌词与旋律对位有误","曲谱信息不完整（标题/演唱者/调号）","与谱库已有曲谱重复","涉嫌侵权风险，请确认授权"],
    "return": ["标题或演唱者填写有误","词曲作者署名不完整","谱种不对（请在编辑器里改谱型后再提交）","缺少调号 / 拍号 / 速度等基本信息"]
  },
  "limits": {"bulk":50,"page":200,"purge_days":30,"reason_min":2,"reason_max":100,"note_max":200},
  "counts": {"queue":3,"platform":1,"recycle":0},
  "kind_pending": 0,
  "me": "8c1d3e2a-…"
}
```

- `pz`＝`KIND.PZ` 映射（只取 `id` / `name` / `subs[].id` / `subs[].name`）。`counts` 都走索引计数。`me`＝当前管理员 user id（前端判「本人」用；服务端仍以 §2.8 为准）。

### 3.3 GET `/api/admin/scores`（全部曲谱 ＋ 审核队列）

参数：

| 参数 | 取值 | 缺省 | 说明 |
|---|---|---|---|
| `status` | `all` · `queue` · `published` · `rejected` · `private` · `platform` · `owner` · `recycle` | `all` | 见下表 |
| `type` | `new` · `revision` · `resubmit` | — | 只在 `status=queue` 时有效 |
| `kind` | `<pz>` 或 `<pz>.<sub>`（`KIND.pzHas` 校验，否则 400 `bad_kind`） | — | 按生效谱种；未算（NULL）的行不出现 |
| `src` | `mxl` · `midi` · `gp` · `arr` · `lib` · `native` | — | 非法 → 400 |
| `official` | `1` · `0` | — | 1＝官方账号（`phone='00000000000'`）名下（含全部 `lib-*`），0＝用户谱；按 `user_id` 判（`official=1` 走 `idx_scores_user`，`0` 在行上判） |
| `owner` | 用户 id（`^[A-Za-z0-9_-]{1,64}$`） | — | 作者精确匹配 |
| `q` | ≤40 字 | — | 草稿标题 / 演唱 / 作者昵称包含（LIKE，转义 `%` `_` `\`）。全表扫轻字段，2 万首约 60–90ms，**不在 <50ms 验收内**。（集成裁定：**不搜上架标题** `pub_title`——它排在 `pub_data` 等大字段之后，逐行要穿溢出页，2 万首 483ms 对 77ms；两者只在作者上架后改了标题、更新审核还没通过时不同，列表两个标题都显示。前端占位「标题 / 演唱 / 作者」与此一致，桩已同步。） |
| `sort` | `pub_at` · `updated` | `status=published` 时 `pub_at`，其余 `updated` | 只对 `published` 生效 |
| `cursor` / `limit` | §3.0 | | |

| status | 条件 | 排序（keyset 方向） | 主要索引 |
|---|---|---|---|
| `all` | 全部行（含私有草稿，见 §2.7） | `updated_at DESC, rowid DESC` | `idx_scores_upd` |
| `queue` | `status='pending'` ∪ (`status='published' AND rev_status='pending'`) | `sub_at ASC, rowid ASC`（最老在前） | `idx_scores_sub` ∪ `idx_scores_rev`（UNION ALL 两路按索引序合并） |
| `published` | `status='published'` | `pub_at DESC`（`sort=updated` 时 `updated_at DESC`） | `idx_scores_pub` / `idx_scores_stupd` |
| `rejected` | `status='rejected'` | `updated_at DESC` | `idx_scores_stupd` |
| `private` | `status='private'`（含下架、回收站） | `updated_at DESC` | `idx_scores_stupd` |
| `platform` | `takedown_by='platform' AND status='private' AND purge_at IS NULL` | `updated_at DESC` | `idx_scores_takedown` |
| `owner` | `takedown_by='owner' AND status='private'` | `updated_at DESC` | `idx_scores_takedown` |
| `recycle` | `purge_at IS NOT NULL` | `purge_at ASC, rowid ASC`（最先清除在前） | `idx_scores_purge` |

- 带 `kind` 时：按更新时间的走 `idx_scores_kind`，`published` 按上架时间的走 `idx_scores_kindpub`（状态在行上判，`status` 是本地列、不碰溢出页）。
- `published` 的 keyset **不要套 `COALESCE(pub_at, 0)`**（套了用不上索引：2 万首 245ms 对 1.8ms，附录 A）；已上架行的 `pub_at` 由 `scoreSnap` 与 db.js 老库回填保证非空。
- 实现建议：db.js 导出一个按白名单片段拼 SQL 的函数（所有值仍走占位符），按「片段签名」缓存 prepared statement；并导出「只拼 SQL 不执行」的入口给 `db.test.js` 做 `EXPLAIN QUERY PLAN` 断言（§6.2）。

响应 `{items, next, kind_pending}`；列表项字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` `title` `pub_title` `singer` | string / string\|null | `title` / `singer`＝草稿列，`pub_title`＝上架快照标题 |
| `status` | string | `private` / `pending` / `published` / `rejected` |
| `revision` | 0/1 | 已上架且更新审核中 |
| `rev_status` `rev_note` `review_note` | string | 同期 0 口径 |
| `user_id` `author` | string | 作者 id 与当前昵称（**不给手机号**） |
| `official` `lib` `mine` | 0/1 | 官方账号名下 / `lib-*` / 当前管理员本人的谱 |
| `kind` | `{pz, sub}` \| null | 生效谱种；null＝推断中 |
| `kind_ovr` | 0/1 | 是否为人工覆盖 |
| `src` | string \| null | null＝推断中 |
| `takedown` | `{by, note, at, lock}` \| null | `takedown_by` 非空时给 |
| `purge_at` `updated_at` `pub_at` `sub_at` | int \| null | 秒 |
| `views` `favs` `reports` | int | `reports`＝未处理举报条数 |
| `thumb` | string \| null | 已上架且非更新审核且有快照缩图 → `/api/pub/<id>/thumb?v=<pub_thumb_at>`；待审 / 驳回 / 更新审核且有草稿缩图 → `/api/admin/scores/<id>/thumb?v=<thumb_at>`；私有 → null |
| `view` | `pub` \| `ticket` \| `reason` | 怎么打开：已上架（非更新审核）→ 公开看谱页；私有 → 先填原因再签令牌；其余 → 签令牌预览 |
| `acts` | string[] | 当前可做的操作（服务端按 §2.5 与 §2.8 算，前端照此出按钮），取值见下 |

`acts` 规则（`mine=1` 时一律 `[]`）：

| 状态 | acts |
|---|---|
| 待审（新发布 / 重提） | `approve` `reject` `return` `takedown` `delete` ＋ `kind`（非 `lib-*`） |
| 已上架 · 更新审核中 | `approve` `reject` `return` `takedown` `delete` ＋ `kind` |
| 已上架 | `takedown` `return` `delete` ＋ `kind` |
| 已驳回 | `delete` ＋ `kind` |
| 私有 · 平台下架（不在回收站） | `restore`（有上架快照时）`delete` ＋ `kind` |
| 私有 · 作者下架 / 从未提交 | `delete` ＋ `kind` |
| 回收站 | `restore`（＝移出回收站） |

队列项（`status=queue`）另加：

| 字段 | 说明 |
|---|---|
| `type` | `revision`（更新审核）· `resubmit`（平台下架后重提：`takedown_by='platform'`，或该 id 最近一次「`content:purge` / `approve`」审计是 `content:purge`——集成裁定：清除后重新上传、审核通过后再发布的不再算重提）· `new` |
| `wait` | `now - sub_at`（秒） |
| `resubmit` | `{note, at, purged}` \| null：原下架原因与时间（`takedown_note` / `takedown_at`；回收清除后重新上传的取清除审计的 detail，`purged=1`） |

示例（队列一项，平台下架后重提）：

```json
{
  "items": [{
    "id": "song_abc12345", "title": "小星星", "pub_title": "小星星", "singer": "儿歌",
    "status": "pending", "revision": 0, "rev_status": "", "rev_note": "", "review_note": "",
    "user_id": "8c1d3e2a-…", "author": "小谱", "official": 0, "lib": 0, "mine": 0,
    "kind": {"pz": "jianpu", "sub": "erge"}, "kind_ovr": 0, "src": "mxl",
    "takedown": {"by": "platform", "note": "谱面与原曲不符", "at": 1733500000, "lock": 0},
    "purge_at": null, "updated_at": 1733608790, "pub_at": 1733400000, "sub_at": 1733608800,
    "views": 12, "favs": 3, "reports": 1,
    "thumb": "/api/admin/scores/song_abc12345/thumb?v=1733608790",
    "view": "ticket", "acts": ["approve", "reject", "return", "takedown", "delete", "kind"],
    "type": "resubmit", "wait": 7260, "resubmit": {"note": "谱面与原曲不符", "at": 1733500000, "purged": 0}
  }],
  "next": "1733608800:1234",
  "kind_pending": 0
}
```

### 3.4 GET `/api/admin/scores/:id`（改）

- 不变：期 0 `adminScoreView` 的字段（`id` `title` `singer` `author` `status` `review_note` `updated_at` `data` `revision` `rev_status`）。
- 只增：`user_id` `pub_at` `sub_at` `takedown` `purge_at` `kind` `kind_ovr` `src` `official` `mine`（同 §3.3 口径）。
- 私有谱要 `?reason=`（§2.7）。
- 期 0 的 `GET /api/review/scores/:id?rt=` 返回同一形状，编辑器忽略多出的字段。

### 3.5 GET `/api/admin/scores/:id/diff`

更新审核的「元数据逐项 ＋ 谱面数量」对比（服务端解析 `data` 与 `pub_data` 计数，不渲染）；新发布只给 `cur`。私有谱要 `?reason=`。

```json
{
  "id": "song_abc12345", "type": "revision",
  "src": {"via": "mxl", "sw": "MuseScore 4.4.2"},
  "danger": "",
  "resubmit": null,
  "cur": {"title": "小星星", "singer": "儿歌", "composer": "", "lyricist": "", "key": "C", "meter": "4/4", "tempo": 90,
          "kind": {"pz": "jianpu", "sub": "erge"}, "typeLabel": "简谱歌谱", "measures": 4, "rows": 1, "notes": 14, "thumb_at": 1733608790},
  "pub": {"title": "小星星", "singer": "儿歌", "composer": "", "lyricist": "", "key": "C", "meter": "4/4", "tempo": 90,
          "kind": {"pz": "jianpu", "sub": "erge"}, "typeLabel": "简谱歌谱", "measures": 4, "rows": 1, "notes": 13, "thumb_at": 1733500000},
  "changed": ["notes", "thumb_at"]
}
```

- `title` / `singer`：`cur` 取草稿列、`pub` 取 `pub_title` / `pub_singer`；其余取各自谱面 JSON。`kind` 是推断值（不含覆盖）、`typeLabel` 来自 `KIND.pubKindOf`；`measures`＝`meaCountOf`（与谱库卡片同口径）；`rows`＝`voxVoices.length + tabVoices.length`；`notes`＝旋律列 `deg>0` 记 1 ＋ `adds` 个数，六线谱列 `notes` 非空项数。
- `danger`＝`scoreDataDanger(data,'','data',0)` 的结果（`''`＝干净）；`src`＝`d.src` 经 `srcNorm` 同规则规整，没有为 null。
- `pub` 只在已上架（含更新审核中）时给，否则 null；`changed` 列出 `cur` 与 `pub` 不同的键。
- （集成裁定）`type`＝与队列项同一口径的 `new` / `revision` / `resubmit`；**不在队列里的谱为 null**。`resubmit` 只在 `type='resubmit'` 时给（`{note, at, purged}`），否则 null——前端据此显示「重提 · 原下架原因」，平台下架但还没重提的谱不该带这个标。桩已同步。

### 3.6 GET `/api/admin/scores/:id/history`

```json
{
  "logs": [{"at": 1733616000, "action": "approve", "admin": "小管", "via": "http", "detail": "小星星"}],
  "reports": [{"reason": "wrong", "note": "第3小节错音", "status": "open", "at": 1733600000}]
}
```

- `logs`：`admin_logs` 里 `target`＝该 id、`ok<>0`，新到旧 ≤50（走 `idx_adminlogs_target`）；`admin`＝操作人昵称（`sys0000` 显示「系统」），不给手机号。
- `reports`：该谱全部举报（含已关闭）新到旧 ≤50；不给举报人身份（`who` / `user_id` 都不出）。
- `detail` / `note` 是用户可控文本，前端一律转义。

### 3.7 GET `/api/admin/scores/:id/thumb`

- 出**草稿缩图**（`thumb` 列）：只对 `status ∈ {pending, rejected, published}`；私有或没有缩图 → 404（空体）。
- 头：`Content-Type`＝存的 mime，`X-Content-Type-Options: nosniff`，`Cache-Control: private, max-age=86400`（URL 带 `?v=thumb_at`，换图即换 URL）。
- `<img>` 请求同源、无 Origin、`Sec-Fetch-Site: same-origin`，过得了 `adminGate`。已上架快照缩图仍走公开的 `/api/pub/:id/thumb`。

### 3.8 POST `/api/admin/scores/:id/review`（改）

请求体：`{action, note?, takedown?, src?}`（`action` 字段名沿用期 0；方案写的 `act=return` 即 `action:'return'`）。

| action | 前置（否则 409 `bad_state`） | 写入 | 站内信 | 审计 |
|---|---|---|---|---|
| `approve` | 待审新发布 或 更新审核中 | 同期 0；新发布另清 `takedown_*`（T8） | 同期 0 | `approve` / `rev-approve` |
| `reject`（note 必填） | 同上 | 同期 0；`takedown_*` 不动 | 同期 0 | `reject` / `rev-reject` |
| `unpublish`（note 可空；旧页「下架」） | `status ∈ {published, pending, rejected}` 且不在回收站 | 同期 0 ＋ `takedown_by='platform'`、`takedown_note=note`、`takedown_at=now`（锁不动） | 同期 0 | `unpublish`（旧名） |
| `return`（note 必填 1–200；`takedown` 可选） | 待审新发布 / 更新审核中 / 已上架 | 新发布 → `status='rejected'`、`review_note=note`；更新审核 → `rev_status='rejected'`、`rev_note=note`；已上架 → 不改状态，`takedown:true` 时按 §3.9 平台下架（集成裁定：服务端对**更新审核中**的谱带 `takedown:true` 同样平台下架；新后台界面只对无更新审核的已上架谱给「同时下架」勾选） | 下 | `content:return` |

- 期 0 的四种响应形状不变：`{ok, status}` 或 `{ok, status:'published', revision:'applied'|'rejected'}`；`return` 同形状。
- `src:'preview'`（预览内操作条发起时前端带上）→ 审计 detail 末尾加「 · 预览内」，不影响其他行为。
- **行为变化只发生在原本非法的转移上**（如对已上架且无更新审核的谱 `approve`，期 0 会用未审草稿刷快照）→ 现在 409；期 0 测试都在合法状态上，不受影响。
- `return` 站内信：标题「你的曲谱《X》需要修改」；正文「修改意见：{note}。」＋（新发布）「修改后可重新提交发布。」/（更新审核）「谱库仍展示上一版；修改后可再次提交更新审核。」/（已上架）「谱库仍在展示；请修改后提交更新审核。」/（已上架且同时下架）「曲谱已暂时下架；修改后重新发布会再次进入审核。」；链接 `https://zhipu.puyouquan.com/?mine=<id>`。

### 3.9 POST `/api/admin/scores/:id/takedown`

- 体：`{note, lock?}`；`note` 去空白后 1–200 字必填；`lock` 布尔（版权投诉成立）。
- 前置：`status ∈ {published, pending}` 且 `purge_at IS NULL`；本人的谱 403 `self_op`。
- 写入：T2。
- 站内信：标题「你的曲谱《X》已被平台下架」；正文「下架原因：{note}。曲谱已回到你的私有状态，可修改后重新发布（会重新进入审核）。」；`lock` 时正文「下架原因：{note}。这首谱因版权投诉成立已被锁定，不能重新发布；如有异议请联系 support@puyouquan.com。」；链接 `https://zhipu.puyouquan.com/?mine=<id>`。
- 审计：`content:takedown`，detail「{标题} · {note}」（锁定加「 · 锁定」）。
- 响应：`{ok:true, status:'private', takedown:{by:'platform', note, at, lock}}`。

### 3.10 POST `/api/admin/scores/:id/restore`

- 体 `{}`。
- 在回收站（`purge_at` 非空）→ T5，响应 `{ok:true, status:'private', recycled:0}`，审计 detail「{标题} · 移出回收站」，不发站内信。
- 否则要求 T3 前置 → `status='published'`，响应 `{ok:true, status:'published'}`；站内信「你的曲谱《X》已恢复上架」/「平台已恢复这首谱在谱库的展示。」，链接 `https://puku.puyouquan.com/kanpu.html?pub=<id>`；审计 detail「{标题} · 重新上架」。
- 409 文案：作者下架的 →「作者自己下架的谱只能由作者重新发布」；没有上架过的 →「这首谱没有上架过的版本，请作者重新发布后走审核」；其余 →「当前状态不能执行这个操作：{状态}」。

### 3.11 POST `/api/admin/scores/:id/kind`

- 体：`{pz, sub}` 或 `{clear:true}`。
- 校验：`KIND.pzHas(pz, sub)` 且两项非空，否则 400 `bad_kind`；`lib-*` → 409 `bad_state`；本人 → 403 `self_op`。
- 写入：§2.9。审计 `content:kind`，detail「jita.tanchang → gangqin.duzou（覆盖）」或「清除覆盖 → jita.tanchang」。
- 响应：`{ok:true, kind:{pz, sub}, kind_ovr:1|0}`。

### 3.12 DELETE `/api/admin/scores/:id`（进回收 30 天）

- 分发器对 DELETE 不读请求体，原因走查询串：`?reason=`（去空白后 2–200 字），否则 400。
- 前置：`purge_at IS NULL`（否则 409）；本人 → 403。`lib-*` 可以删（`seed_log` 保证重启不补回）。
- 写入：T4。站内信：标题「你的曲谱《X》已被平台删除」；正文「原因：{reason}。这首谱已从谱库移除，30 天后从服务器彻底清除。如有异议请联系 support@puyouquan.com。」；链接空。
- 审计：`content:delete`，detail「{标题} · {reason} · 清除日 YYYY-MM-DD」。
- 响应：`{ok:true, status:'private', purge_at}`。

### 3.13 POST `/api/admin/scores/bulk`

- 体：`{ids:[…], act:'reject'|'takedown', note}`。
- 校验顺序：`ids` 是 1–50 个、不重复、每个匹配 `^[A-Za-z0-9_-]{1,40}$` 的字符串（超过 50 → 400 `too_many`，其他 → 400）；`act` 合法；`note` 去空白后 1–200 字；写额度按 `ids.length` 扣（不够 → 429）；然后**按 ids 顺序逐条**：存在（否则 409 `bulk_item`「不存在」）→ 不是本人（否则 403 `self_op`，附 `index` / `id`）→ 状态前置（`reject`：待审或更新审核中；`takedown`：§3.9 前置；否则 409 `bulk_item`「当前是「已上架」，不能驳回」之类）→ 执行（与单条完全同一段代码）＋ 站内信 ＋ 审计（detail 末尾加「 · 批量 {n} 首」，各行共享本次 `req_id`）。
- 任一条失败即抛错，分发器的 `tx()` 整体回滚：状态、站内信、审计行一行都不留（被拒审计除外，它单独写）。
- 响应：`{ok:true, act, n, req_id, items:[{id, status, revision?}]}`。（集成裁定：每项与单条接口同形状——更新审核中的谱被驳回时另带 `revision:'rejected'`（§3.8 的字符串口径），其余只有 `{id, status}`；前端只用 `n`。桩已同步。）

### 3.14 POST `/api/admin/review-ticket`（改）

- 体：`{id, reason?}`；谱是私有的必须给 `reason`（§2.7），同一事务写 `view:score` 与 `review-ticket` 两行。
- 响应不变：`{rt, exp, url}`（`url`＝`ZHIPU_ORIGIN + '/?review=…&rt=…'`）。令牌规则同期 0（128 位、5 分钟、3 次、绑谱与签发人）。

### 3.15 PUT `/api/admin/settings/:k`

- `:k` 只认 `reject_tpl`、`return_tpl`，其他 → 404「设置项不存在」。
- 体：`{v:[…]}`：1–10 条，每条去首尾空白后 2–60 字、不含控制字符，去重后存 JSON。
- 审计 `sys:setting`，`target`＝k，detail「{n} 条」。响应 `{ok:true, k, v}`。读取走 `GET /api/admin/meta` 的 `tpl`。

### 3.16 兑换码

- GET `/api/admin/codes`：新增参数 `state`（`all` 缺省 / `unused` / `used`）、`kind`（`^[a-z0-9_]{2,32}$`）、`cursor`（`<created_at>:<rowid>`）、`limit`（**缺省 100**——与旧页同数——上限 200）。不带参数＝与期 0 同样的 100 条，只多一个 `next`。响应 `{codes:[{code, kind, days, created_at, used_by, used_at, used_nick}], next}`（`used_nick` 只增；不给手机号）。
- POST 不变（`{kind, days, count≤200}` → `{codes, kind, days}`，审计 `codes`）。生成逻辑抽成 `api/db.js` 的 `genRedeemCodes(kind, days, count)`（写库并返回码表），`server.js` 与 `admin.js gen-codes` 共用（方案 §4.5）；CLI 审计 `cli:gen-codes` 照旧。
- 前端：下拉默认不列 `pack_kaobian`（接口仍接受，选「其他」手填）；列表码面中段打码显示（`PYQ-ABCD-••••-WXYZ`），点「复制」取完整码——打码是显示层，响应里仍是完整码（旧页依赖它）。

### 3.17 公告与 reviews

- 公告三条接口不变；前端加预览与二次确认（§4.4.4）。链接校验以服务端 `siteLinkOk` 为准，前端同规则先拦一次。
- `GET /api/admin/reviews` 不变。可选性能修补（S 视时间）：`status=published&sort=pub_at` 改用不带 `COALESCE` 的语句（2 万首 245ms → 2ms），结果逐行相同；改了必须让期 0 `admin.test.js` F 段与 `tv_admin0` W1 保持全绿。

### 3.18 作者侧与公开端

- `POST /api/scores/:id/publish`：① `takedown_lock=1` → 403 `locked`；② `purge_at` 非空 → 403 `deleted`；③ `sub_at`（§2.4）；④ 管理员直发上架时清 `takedown_*`；其余不变。编辑器原样把 `error` 文案弹出，不用改编辑器。
- `POST /api/scores/:id/unpublish`：T1 / T1′；响应不变。
- `PUT /api/scores/:id`：§2.2 写缓存；响应不变。
- `GET /api/scores`（`scoreList`）与 `GET /api/scores/:id`（`scoreGet`）：可选只增 `takedown_by` `takedown_note` `takedown_lock` `purge_at`，供 `me.html` 创作者中心显示「平台下架 · 原因 · 可修改后重新发布」/「已锁定」（S 可选做；做了要跑 `tv_site`）。
- 公开端：§2.9。

### 3.19 审计动作名（新名一律「模块:动作」，旧名照旧）

| 动作 | 场景 | target | detail |
|---|---|---|---|
| `approve` · `reject` · `unpublish` · `rev-approve` · `rev-reject` | `/review`（含预览内、批量） | 谱 id | 期 0 格式 ＋「 · 预览内」/「 · 批量 n 首」 |
| `content:return` | 退回修改 | 谱 id | 标题 · 意见（· 同时下架） |
| `content:takedown` | 单条 / 批量下架 | 谱 id | 标题 · 原因（· 锁定）（· 批量 n 首） |
| `content:restore` | 重新上架 / 移出回收站 | 谱 id | 标题 · 重新上架 \| 移出回收站 |
| `content:delete` | 平台删除 | 谱 id | 标题 · 原因 · 清除日 |
| `content:purge` | 到期清除（系统） | 谱 id | 标题 · 原删除原因 |
| `content:kind` | 谱种覆盖 / 清除 | 谱 id | 旧 → 新 |
| `view:score` | 查看私有草稿 | 谱 id | 原因 |
| `review-ticket`（期 0） | 签发预览 | 谱 id | 标题 |
| `sys:setting` | 改模板 | 键名 | n 条 |
| `codes` · `broadcast` · `bcast-del`（旧） | 不变 | | |

旧页 `admin.html` 的 `AD_ACT` 中文映射只增（F，§4.8）。

### 3.20 期 0 的 29 条 `/api/admin` 路由的权限点标注（只标注，行为不变）

| 路由 | 权限点 |
|---|---|
| GET overview | overview.view |
| GET users · GET users/:id/detail | user.view |
| POST users/:id/role | user.role |
| POST users/:id/grant · revoke | ent.grant |
| GET reviews · GET scores/:id | content.view |
| POST scores/:id/review · POST review-ticket | content.review |
| GET reports · POST reports/:id/close | report.handle |
| POST broadcast · GET broadcasts · DELETE broadcasts/:id | ops.bcast |
| POST codes · GET codes | ops.codes |
| GET orders | trade.view |
| courses 五条（GET 列表、GET / PUT / DELETE 单门、publish\|unpublish） | ops.course |
| GET sys/health · backups · deploys · drills | sys.view |
| POST sys/drills | sys.config |
| GET logs | sys.audit |

权限点取值集合＝方案 §5.4 表；`admin1a.test.js` 静态核对「每条 `/api/admin` 路由都有标注、取值在集合内」（§6.2 P2）。

---

## §4 前端（F）

### 4.1 文件清单（`muse-tab/site/admin/`，无构建）

| 文件 | 内容 | 约 |
|---|---|---|
| `index.html` | 薄外壳：CSP meta（§4.6，放在 `<meta charset>` 之后第一个）、viewport、`theme-color` 浅 `#161433` / 深 `#1c1a3d`（同 `tv_site` C6 口径）、`robots noindex`、`../pyq.css` ＋ `admin.css`、门卫 / 页头 / 导航 / 主区 / 提示条骨架；末尾依次 `<script src="core.js">`、`m-content.js`、`m-ops.js`；**无内联脚本、无 `on*=`、无 `style=`** | 60 行 |
| `admin.css` | 布局、导航（宽屏左侧 / ≤760px 顶部菜单）、表格转卡片、弹窗、徽标、操作条；只用 `pyq.css` 的令牌（`--bg` `--panel` `--text` `--muted` `--border` `--accent` `--danger` `--ok` `--warn`…），能复用的沿用 `.ad-*`，新类统一前缀 `.adx-` | 250 |
| `core.js` | `window.PYQA`：接口、转义、路由、弹窗、分页器、CSV、格式化、门卫、启动（§4.2） | 400 |
| `m-content.js` | 审核队列、全部曲谱、曲谱详情、预览窗口与 postMessage（后台侧，§5） | 600 |
| `m-ops.js` | 公告、兑换码 | 250 |

不引 `pyq.js`（站点导航会生成 `onerror=` 内联处理器，在强制 CSP 下失效并报违规）；不引任何 CDN、字体或外部资源。

### 4.2 `core.js` 对外接口（`window.PYQA`）

| 名称 | 说明 |
|---|---|
| `api(path, {method, body})` | `fetch('/api'+path, {credentials:'include'})`；非 GET 一律带 `Content-Type: application/json` 与请求体（无体发 `'{}'`，期 0 Content-Type 闸要求）；非 2xx 抛 `Error`（带 `.status` `.code` `.data`）；401 → 门卫 |
| `esc(s)` | 转义 `& < > " '`（单引号 `&#39;`） |
| `el(tag, attrs, children)` | DOM 构造器；文本一律 `textContent`。能不拼 HTML 就不拼，拼的地方每个值过 `esc` |
| `fmt(t)` · `ago(sec)` · `pzName(pz, sub)` | 时间、「已等 3 小时」、谱种显示名（读 meta） |
| `maskCode(code)` | `PYQ-ABCD-••••-WXYZ` |
| `csv(rows)` | BOM ＋ CRLF；单元格以 `=` `+` `-` `@` 或制表 / 回车开头时前置 `'`；含逗号、引号、换行的加双引号转义 |
| `download(name, text, mime)` | Blob ＋ `<a download>` |
| （集成裁定，F 扩展）`copy(text)` · `confirm(title, body, opt)` · `qstr(obj)` · `refreshMeta()` · `pvState()` | 剪贴板、二次确认弹窗（`dlg` 的简写，确定＝true）、查询串拼装、写操作后刷新 meta 计数、只读的预览状态（`m-content.js` 挂上，不暴露 nonce）；`dlg` 另有 `onOk(值)`（在点「确定」的同一个手势里同步调用，开预览窗口用，免被弹窗拦截；返回 false＝不关） |
| `dlg({title, body, fields, ok, danger})` | 返回 Promise（值对象或 null）。字段类型 text / textarea / select / checkbox / 模板芯片；必填与字数校验在框内提示；Esc 与遮罩关闭；`role="dialog"` `aria-modal`、焦点圈在框内。**全站不调 `prompt` / `confirm` / `alert`** |
| `toast(msg, kind)` | 顶部提示条（`role="status"`） |
| `route(pattern, render)` · `go(hash)` · `qs()` | hash 路由（§4.3） |
| `pager(opts)` | keyset「加载更多」：保存 `next`、追加行、去重（按 id）、显示「已显示 N 首」 |
| `mod(def)` | 模块注册导航项与路由 |
| 启动 | `DOMContentLoaded` 后：`/api/me` 门卫（未登录 → 「请先登录」＋ 链接 `../me.html`；非管理员 → 「此页面仅平台管理员可用」）→ `/api/admin/meta` → 导航 → 路由 |

### 4.3 hash 路由表

| hash | 页面 | 模块 |
|---|---|---|
| `#/content/queue[?type=&kind=&src=&q=]` | 审核队列（缺省页） | m-content |
| `#/content/scores[?status=&kind=&src=&official=&owner=&q=&sort=]` | 全部曲谱（界面缺省 `status=published`） | m-content |
| `#/content/score/<id>` | 曲谱详情 | m-content |
| `#/ops/bcast` | 公告 | m-ops |
| `#/ops/codes[?state=&kind=]` | 兑换码 | m-ops |
| 空 | 跳 `#/content/queue` | core |
| 其他 | 「页面不存在」＋ 返回队列 | core |

筛选条件写进 hash 查询串（刷新、前进后退可复原）；改筛选即丢 `cursor` 重取。

### 4.4 各页字段与操作（照方案 §3 表）

#### 4.4.1 审核队列（`status=queue`）

- 每行：缩图（`thumb`，没有则占位）、标题、类型徽标（新发布 / 更新审核 / 重提）、作者、谱种（null 显示「推断中」）、来源徽标、提交时间与「已等 N 小时」、重提时「原下架原因：…」、举报数（>0 才显示）、勾选框。
- 筛选：类型、谱种、来源、关键词。
- 单条：预览（§5）、对比（更新审核 → `/diff`；新发布 → 只显示 `cur` 与 `danger` / `src.sw`）、通过、驳回（模板芯片 ＋ 必填原因）、退回修改（模板 ＋ 必填）。按 `acts` 出按钮。
- 批量：勾选（≤50；超过时按钮置灰并提示）→「批量驳回」（同一原因，模板 ＋ 必填）→ 成功后整页刷新；失败显示 `bulk_item` 文案（哪一首、为什么，「本次未执行任何操作」）。
- 「编辑模板」：两组模板各一个弹窗（`PUT /api/admin/settings/:k`）。
- 空态：「队列已清空」。

#### 4.4.2 全部曲谱

- 列：标题（上架标题不同时并列）、演唱、作者、状态、下架方（作者 / 平台、锁定）、谱种（覆盖时加「人工」）、来源、上架时间、浏览、收藏、举报数。
- 筛选：状态（全部 / 已上架 / 待审 / 已驳回 / 私有 / 平台下架 / 作者下架 / 回收站）、谱种（一级 / 二级）、来源、官方 / 用户、关键词；点作者名＝按 `owner` 筛。
- 单条（按 `acts` 出）：查看（`view`：`pub` → 新标签页 `https://puku.puyouquan.com/kanpu.html?pub=<id>`，`rel="noopener"`；`ticket` → §5 预览窗口；`reason` → 原因弹窗后带 `reason` 签令牌）、下架（原因必填 ＋「版权投诉成立，锁定（作者不能重新发布）」勾选）、重新上架 / 移出回收站、改谱种（一级 / 二级下拉 ＋「清除覆盖」）、退回修改（已上架可勾「同时下架」）、删除（原因必填，提示「30 天后彻底清除，期间可移出回收站」）。
- 批量：只对已上架行可勾 →「批量下架」（≤50）。
- 页头横幅：`kind_pending>0` 时「谱种推断中：还有 N 首」。
- 「加载更多」走 `next`；空态：「没有符合条件的曲谱」（回收站：「回收站是空的」）。

#### 4.4.3 曲谱详情（`#/content/score/<id>`）

列表项信息 ＋ `/history`（审核与处置历史、举报列表）＋ `/diff`（私有谱需先填原因）＋ 同一组操作按钮。

#### 4.4.4 公告

- 表单：标题（1–80）、正文（≤2000）、链接（可空；前端按 `siteLinkOk` 同规则先拦：只认 `/` 开头且第二个字符不是 `/` 或 `\`，或 `https://…puyouquan.com/…`，无空白与反斜杠）。
- 「预览」：按用户「消息」卡片的样子渲染（全部 `textContent`，链接显示为文本）。
- 「发布」：二次确认弹窗「将发给全站所有用户，发布后立即可见（可随时撤回）」＋ 再次显示标题 → `POST /api/admin/broadcast`。
- 历史：标题、时间、已读数、正文摘要、「撤回」（确认弹窗 → `DELETE /api/admin/broadcasts/:id`）。空态「还没有公告」。

#### 4.4.5 兑换码

- 生成表单：权益（下拉：`vip`、「其他（手填）」；不默认列 `pack_kaobian`）、天数（0＝永久）、数量（1–200）→ 确认弹窗 → 结果框（码表、「复制全部」、「下载 CSV」；集成裁定：CSV 文件名用 ASCII `pyq-codes-<权益>-<YYYYMMDD-HHMM>.csv`，非 ASCII 文件名在无头 Chromium 里会退化成 `download`）。
- 列表：码（中段打码 ＋「复制」）、权益、天数、状态（已用 / 未用）、使用人昵称、时间；筛选已用 / 未用 / 权益；「加载更多」。空态「还没有兑换码」。

### 4.5 通用规则

- **转义**：所有来自接口的文本（标题、演唱、昵称、原因、举报说明、审计 detail、公告、模板、权益名）进 DOM 走 `textContent` 或 `esc()`；属性值同样；不渲染任何接口给的 HTML；链接只用于自己拼的站内地址。
- **CSV**：只用 `PYQA.csv`。
- **原生弹窗**：一律 `PYQA.dlg`（测试把 `prompt` / `confirm` / `alert` 换成抛错的桩，全流程仍要走完）。
- **390px**：每个路由 `document.documentElement.scrollWidth <= innerWidth`；表格在窄屏转卡片，导航收进顶部「菜单」按钮。
- **空态文案**：见 §4.4 各页（方案 §3 原文）。
- **措辞**：中文、短句；新后台不受编辑器字数预算约束；不写模型标识。

### 4.6 CSP 怎么下发（确切做法）

策略（两处逐字一致，meta 版去掉 `frame-ancestors`——meta 不支持它）：

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
```

1. **nginx 响应头（权威）**：`deploy/pyq-api.conf` 的 `location ^~ /admin/` 块（期 0 已有、只做非 www 301）改为下面这样。该片段每次发版由部署流水线「刷新 nginx 安全响应头 snippet」一步复制到 `/etc/nginx/snippets/` 并 `nginx -t` 通过才 reload（失败自动还原）——**不用改 `deploy.yml`**。

   ```nginx
   location ^~ /admin/ {
       if ($host != "www.puyouquan.com") { return 301 https://www.puyouquan.com$request_uri; }
       include snippets/pyq-headers.conf;   # 本 location 有自己的 add_header，不再继承 server 级安全头，须再引一次（同 /admin.html 块）
       add_header Cache-Control "no-cache";
       add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" always;
       try_files $uri $uri/ =404;
   }
   ```

2. **页内 meta（第二道）**：`index.html` 的 `<meta http-equiv="Content-Security-Policy" content="…">`（上式去掉 `frame-ancestors`），本地、测试与任何漏配 nginx 的路径也强制。
3. **不用服务端（Node）下发**：`/admin/` 是 nginx 直出的静态文件，不经 `api/server.js`。
4. **禁止事项**（CSP 下会静默失效）：内联 `<script>`、`on*=` 属性、`style=` 属性（含 innerHTML 拼出来的与 SVG 的）、`javascript:` 链接、`eval` / `new Function` / 字符串定时器、外部字体与脚本。动态尺寸用 CSSOM（`el.style.width=…` 允许）。
5. **COOP 只用 `same-origin-allow-popups`**（修复第 1 轮改，§10）：`same-origin` 会切断预览窗口的 `opener`，操作条（§5）就收不到后台页；`same-origin-allow-popups` 让外站 `window.open` 拿到的后台窗口引用失效（防反向标签劫持），后台自己开的预览窗口仍留 opener。只在 nginx 下发（COOP 不能用 meta）。

### 4.7 缓存规则、`/admin/` 路由与冒烟

- `deploy/publish.sh` 在「1) 官网静态资源引用追加 ?v=」那条 `find … sed` 之后加一段（`scp -r muse-tab/site` 已经把 `admin/` 整目录带上服务器，`find -name '*.html'` 是递归的，`../pyq.css"` 已被第一条规则加上 `?v=`）：

  ```bash
  # 1b) 平台方案期 1a：新后台 /admin/ 的模块脚本与样式（同目录相对引用，如 src="core.js"、href="admin.css"）同样带 ?v=<token>
  if [ -d $TMP/pyq_pub_site/admin ]; then
    find $TMP/pyq_pub_site/admin -name '*.html' -exec \
      sed -i -E "s/(src|href)=\"([a-z0-9-]+\.(js|css))\"/\1=\"\2?v=$V\"/g" {} +
  fi
  ```

  约定：`admin/*.html` 引用本目录资源一律写成 `src="core.js"` / `href="admin.css"`（小写字母、数字、连字符），引 `pyq.css` 写 `../pyq.css`。
- `/admin/` 一律 `Cache-Control: no-cache`（§4.6 块里）。
- 路由收口沿用期 0：`/admin/` 只在 www 出内容；apex 整站 301（runbook §1.2）；zhipu / puku / IP 直访经 `pyq-api.conf` 的 `location ^~ /admin/` 301 到 www；zhipu 上 `/site/admin/` 已有 301。
- （可选，F 视时间）`deploy/smoke.sh` 加两条：`https://www.puyouquan.com/admin/` 200 且响应头含 `content-security-policy` 的 `script-src 'self'` 与 `frame-ancestors 'none'`、含 `cache-control: no-cache`；`https://puku.puyouquan.com/admin/` 返回 `301 https://www.puyouquan.com/admin/`。`smoke.sh` 由部署流水线调用，改它不用动 `deploy.yml`。

### 4.8 旧页 `admin.html` 的改动（只这两处）

1. 页头 `.me-hbtns` 加一条 `<a class="btn" href="admin/">新后台（试用）</a>`。
2. `AD_ACT` 映射只增：`content:return` 退回修改 · `content:takedown` 平台下架 · `content:restore` 恢复 · `content:delete` 平台删除 · `content:purge` 到期清除 · `content:kind` 改谱种 · `view:score` 查看私有草稿 · `sys:setting` 改后台设置。

其余一行不动（`REJECTS`、预览 `w.opener=null`、各页签逻辑原样）。

---

## §5 审核预览操作条协议

### 5.1 打开

1. 后台页（www）点「预览」时**同步**先开窗：`const w = window.open('', 'pyq-review')`（命名窗口、**不带** noopener；在点击回调里同步调用，不会被拦截；再点会复用同一窗口）。
2. 再请求 `POST /api/admin/review-ticket {id, reason?}` 拿 `{url}`；生成 `nonce`（`crypto.getRandomValues` 16 字节 → base64url，22 位）；记下 `PV = {win:w, origin:new URL(url).origin, id, nonce, issued:Date.now(), kind, acts, title, list, idx, decided:false, busy:false}`；`w.location.href = url`。
3. 被拦（`w` 为 null）时在提示条给链接 `<a href="{url}" target="pyq-review" rel="opener">点此打开预览</a>`（显式 `rel="opener"`，命名目标保留 opener）。
4. 签令牌失败 → 关掉空白窗口、提示原因（`need_reason` 先弹原因框）。
5. `acts`：从审核队列打开的 → `['approve','reject','next']`（本人的谱 `mine:1` → `['next']`）；从全部曲谱 / 详情打开的 → `[]`（只看不操作，`kind:'view'`）。

### 5.2 消息格式（`v:1`；`type` 一律以 `pyq-review:` 开头）

| 方向 | type | 字段 | 时机 |
|---|---|---|---|
| 预览 → 后台 | `pyq-review:ready` | `v` `id` | 谱面渲染完、`window.opener` 存在：立即发，1s、3s 各补发一次，收到 hello 即停 |
| 后台 → 预览 | `pyq-review:hello` | `v` `id` `nonce` `kind`（`new` / `revision` / `resubmit` / `view`）`title` `acts` `pos:{i,n}` | 收到合法 ready（同一窗口刷新后再来也回，nonce 不变） |
| 预览 → 后台 | `pyq-review:act` | `v` `id` `nonce` `act`（`approve` / `reject` / `next`） | 点按钮 |
| 后台 → 预览 | `pyq-review:done` | `v` `id` `nonce` `act` `ok`（布尔）`msg`（≤60 字） | act 处理完、取消或失败 |

`postMessage` 的目标源一律写死：预览 → 后台 `https://www.puyouquan.com`；后台 → 预览 `PV.origin`（＝服务端 `ZHIPU_ORIGIN`，线上 `https://zhipu.puyouquan.com`）。**从不用 `'*'`**。

### 5.3 双方校验

**后台页**（`m-content.js` 的 `message` 监听）——全部满足才处理，否则静默丢弃：

1. `e.isTrusted`（页内脚本伪造的合成事件不算）；
2. `PV` 存在且 `e.source === PV.win`、`e.origin === PV.origin`；
3. `e.data` 是对象、`v===1`、`id===PV.id`、`type` 是上表之一；
4. `ready` 不要 nonce；`act` 要求 `nonce===PV.nonce`、`act ∈ PV.acts`、`!PV.busy`；`approve` / `reject` 还要 `!PV.decided`；
5. 距签发不超过 30 分钟。

执行：

- `approve` → `POST /api/admin/scores/:id/review {action:'approve', src:'preview'}`（后台页自己的会话）→ 回 `done`（「已通过并上架」/「已通过更新」）；队列里去掉这一行；`PV.decided=true`。
- `reject` → 在**后台页**弹驳回表单（模板 ＋ 必填，方案「驳回仍弹原因表单」）；提交后同上带 `action:'reject'`、`src:'preview'`；取消 → `done ok:false msg:'已取消驳回'`。（集成裁定，F 扩展：预览页点「驳回」时顺手 `opener.focus()` 把后台窗口切到前台；「通过 / 下一条」15 秒没收到 `done` 时条上提示「后台页没有响应」。操作条仍不调任何接口。）
- `next` → 取当前队列里本条之后第一条仍待审的（本页不够就用 `next` 再取）→ 重新签令牌、新 nonce、`PV.win.location.href = 新 url`（导航自己打开的窗口，跨源允许）；没有了 → `done msg:'队列已清空'`。
- 后台页在列表里直接处理了正在预览的那一首 → 也给预览发 `done`，操作条同步。

**预览页**（编辑器 `rvBarOnMsg`）——全部满足才处理：

1. `e.isTrusted`、`e.source === window.opener`；
2. `e.origin === 'https://www.puyouquan.com'`（只有编辑器自己跑在 `localhost` / `127.0.0.1` 本地开发时，另放行同为本地主机的源；**不接受任何 URL 参数改源**）；
3. `v===1`、`id===` 当前预览的 id；
4. `hello`：`nonce` 匹配 `^[A-Za-z0-9_-]{16,64}$`、`acts` 是数组（与 `approve` / `reject` / `next` 取交集）→ 记下 nonce、出按钮；
5. `done`：`nonce` 等于记下的那个 → 显示 `msg`（`textContent`）；`approve` / `reject` 成功后两按钮置灰，留「下一条」。

### 5.4 没有后台页 / 伪造

- `window.opener` 为空（直接打开链接、旧页 `w.opener=null` 打开的）→ 只显示被动条：标题、状态、「回后台」链接（`https://www.puyouquan.com/admin/#/content/queue`，`target="_blank" rel="noopener"`），**没有任何操作按钮**。
- 有 opener 但不是后台源（别的站点打开的）：ready 按写死的目标源发不出去（浏览器丢弃），4 秒内收不到合法 hello → 被动条。
- 伪造来源或 nonce 的消息两侧都静默丢弃；操作条**自己从不调用任何接口**——预览页唯一的请求仍是期 0 的 `GET /api/review/scores/:id?rt=`。
- 残余风险（方案 §4.2.2 已接受，§7.8 记录）：若被审的谱本身能在预览里执行脚本（`sanitizeUntrusted` 失守），它可以冒充操作条对**这一首**发「通过」——只限后台页开着、只限这一首、审计 detail 留「预览内」可追查；预览页能把后台页导航走（opener 的反向劫持）。两者都以「zhipu 上不能执行他人谱里的脚本」为前提，`tv_xss` / `tv_admin_xss` 持续守住。

### 5.5 编辑器侧改动点与零差异

- **只改一处调用**：`openRemotePubShow` 末尾 `if(review){ … }` 块里加一行 `rvBarInit(id, sc);`（审核预览提示 `toast` 修复第 1 轮去掉了后半句「回个人中心「平台管理」通过或驳回」，只在审核分支，§10）。
- **新增函数**（放在 `openRemotePubShow` 之后，函数名已 grep 过基点无重名；单文件后声明覆盖前声明，开工前再 grep 一次）：`rvAdminOriginOk(o)`、`rvBarInit(id, sc)`、`rvBarOnMsg(e)`、`rvBarRender(st)`、`rvBarSend(act)`。
- 样式：`rvBarInit` 里注入 `<style id="rv-bar-css">`，只在审核预览时出现——非审核页面的 DOM 与样式表零差异，`?shell=classic`、`?next=0`、`?pub=` 都不调用它。
- 位置：`#rv-bar` 固定在顶部（高约 44px），同时给 `body` 加类把 `#viewerbar` 的吸顶位置下移，两条都可见；390px 宽可换行、不横向溢出。
- 测试钩子（集成与审核都用，F 不要改名）：`#rv-bar`；按钮 `#rv-bar [data-rv="approve"|"reject"|"next"]`；被动链接 `#rv-bar a[data-rv-back]`；结果文字 `#rv-bar [data-rv-msg]`。
- 文案：按钮「通过」「驳回」「下一条」、链接「回后台」（≤4 字）。
- 不加本机存储键、不碰 song 字段、不碰 `FLOW`；字符串用单 / 双引号，不用反引号。
- 闸与套件：`node deploy/check-syntax.js muse-tab/index.html`、`node deploy/check-wording.js`（字数预算新增 0）、`tv_matrix`、`tv_admin0`（W5 / W6 照旧绿：旧页 opener 为空 → 被动条）、`tv_viewer`、`tv_pub`、`tv_admin` 的 R 段。

---

## §6 测试计划

### 6.1 §7.2 验收逐条落点

| # | §7.2 验收 | 套件 · 断言 | 负责 |
|---|---|---|---|
| V1 | 非管理员与创作者对每条新接口 403（表驱动） | `api/admin1a.test.js` P1：普通用户 / 创作者 × §3.1 全部新增与改动的 `/api/admin` 路由 → 403；未登录 → 401；非 www Host → 403；`text/plain` 写 → 415；被拒行 `ok=0`（路由内被拒的带 `perm`） | S |
| V2 | XSS：标题、演唱、举报说明等放 `<img src=x onerror=…>`、`"><svg onload=…>`、`'onmouseover='…`，各页渲染后 `window.__xss` 未被设置 | `tv_admin_xss.js` X1–X8（桩模式：载荷放进标题 / 上架标题 / 演唱 / 昵称 / 驳回与下架原因 / 举报说明 / 审计 detail / 公告标题正文链接 / 权益名 / 模板，逐页逐弹窗逐详情渲染、悬停、点开）；真服务端模式由集成人复跑 | F（集成复跑） |
| V3 | 分页性能：2 万首，列表首页、翻页、按谱种筛选 <50ms，响应体不含 `data` | `api/admin1a.perf.js` P1–P6（每项 7 次中位数）＋ `admin1a.test.js` L5（响应里没有 `data` / `pub_data` 键与缩图二进制） | S（集成复跑） |
| V4 | 批量 50 条一个事务，失败一条整体回滚 | `admin1a.test.js` B1–B5：50 条成功、51 条 400、第 37 条状态不对 → 409 且 50 首状态 / 站内信 / 审计行数全部不变、审计行共享 `req_id`、写额度按条数扣 | S |
| V5 | 预览操作条在没有后台页时不能执行任何操作；伪造来源或 nonce 的消息被忽略 | `tv_admin.js` R1–R8（§6.3） | F |
| V6 | 官方谱平台下架后重启不复活 | `admin1a.test.js` R1：下架一首 `lib-*` → 杀进程、同库重启 → 仍是私有、`takedown_by='platform'`；R2：删除一首 `lib-*` 并到期清除 → 重启后不补种 | S |
| V7 | 平台下架的谱作者重发进待审并带「重提」标记；`takedown_lock=1` 的谱重发 403 | `admin1a.test.js` T5–T7 ＋ `tv_admin.js` Q3（队列「重提」徽标与原下架原因） | S ＋ F |
| V8 | `/admin/` 在 390px 宽无横向滚动（方案 §7.3 验收，1a 外壳先做到） | `tv_admin.js` M1 | F |
| V9 | `prompt` / `confirm` 换成抛错的桩仍能走完全部流程（同上） | `tv_admin.js` D1 | F |
| V10 | CSV 中 `=1+1` 开头的单元格被前置单引号（同上） | `tv_admin.js` C3 | F |
| V11 | 强制 CSP、无内联脚本 | `tv_admin.js` P1–P3 | F |
| V12 | `admin/*.js` 发版带 `?v=` | `tv_admin.js` B1 | F |

### 6.2 S 组

- **`api/admin1a.test.js`（新，node 脚本，同期 0 `admin.test.js` 写法：起真 `server.js`、临时库、`DEV_OTP`）**，`api/test.sh` 末尾仿期 0 加一行调用：

| 段 | 内容 |
|---|---|
| M | 迁移：新列 / 表 / 索引都在；期 0 形状的老库连起两次幂等；在审行 `sub_at` 补齐 |
| K | 谱种缓存：`PUT` 写三列；已上架且无未发布修改的谱 `kind_pz/sub` ＝ `/api/pub/scores` 卡片 `pz/sub`；450 首置 NULL → 回填跑完全为非 NULL、每批 ≤200；回填期间 `/api/health` 最大响应 <100ms；改 `kind_ver` 后全表重算；`seed-fix --apply` 置 NULL 后补算；坏谱兜底 |
| L | 列表：8 种 status 的条件与排序；`kind` / `src` / `official` / `owner` / `q`；61 首同秒 keyset 翻页无重无漏；`limit` 缺省 50 / 上限 200；坏 cursor 400；L5 无大字段；`thumb` / `view` / `acts` / `mine` 规则 |
| Q | 队列：三种 `type`；最老在前；`wait`；重提带原因；清除后重新上传 `purged=1` |
| T | 状态机 T1–T10 每条至少一断言（含站内信与审计行）；**所有后台操作后 `updated_at` 与全部 `pub_*` 不变** |
| B | 批量（V4） |
| V | 私有查看：无原因 400 `need_reason`；有原因 200 ＋ `view:score`；`review-ticket` 同；`/thumb` 私有 404 |
| S | 自操作：本人的谱 × 6 类写接口 → 403 `self_op` ＋ `ok=0` 审计 |
| D | `/diff` 计数与 `changed`；`/history` 不含举报人身份 |
| C | 兑换码：`state` / `kind` 筛选、cursor、不带参数＝期 0 的 100 条；`gen-codes` CLI 与接口同一函数 |
| G | `meta` 字段；`PUT settings` 校验与审计；缺省模板＝旧页 `REJECTS` 原文 |
| U | 公开端覆盖：覆盖后 `/api/pub/scores` 卡片 `pz/sub` 与 `?pz=` 筛选跟着变、`also` 去重；清除后复原；无覆盖的谱卡片 JSON 与改前逐字节相同 |
| R | 重启与种子（V6） |
| H | 手机号：全部新 / 改接口的响应里找不到夹具手机号，也匹配不到 `(?<![0-9A-Za-z])1[3-9]\d{9}(?![0-9])` |
| P | P1 越权矩阵（V1）；P2 静态核对 `server.js` 每条 `/api/admin` 路由带权限点、取值在方案 §5.4 集合内 |
| A | 每个写接口的审计行带 `perm` 与 `req_id`；人为让审计写失败 → 业务回滚、500（期 0 G 段方法） |

- **`api/admin1a.perf.js`（新，按需跑，不进 `test.sh`）**：在临时目录建 2 万首谱 / 5 千用户的库（谱面取 `seed-library.json` 轮换，平均约 29KB；非私有谱带 9KB 缩图；60% 已上架、10% 待审、5% 驳回、25% 私有；1% 稀有谱种、1% 平台下架、0.1% 回收站、2% 更新审核），起真服务端、等回填跑完，HTTP 端到端每项 7 次取中位数：P1 全部状态首页 / 第 50 页；P2 已上架按上架时间首页 / 深页；P3 谱种（常见 / 稀有）× 全部状态 / 已上架；P4 队列首页 / 翻页；P5 平台下架 / 回收站；P6 回填全程 `/api/health` 最大响应与总用时、PUT 保存前后对比。阈值：P1–P5 <50ms；P6 <100ms。`ADMIN_PERF_SMALL=1` 用 8KB 谱面快跑。约 1.1GB 磁盘、建库约 1 分钟。
- **`api/db.test.js`（扩）**：DB1 新库与老库各跑两次迁移幂等；DB2 9 个新索引都在；DB3 列表各 status（含带 `kind`）的 SQL 经 `EXPLAIN QUERY PLAN` 不出现 `SCAN scores`、不出现 `USE TEMP B-TREE FOR ORDER BY`（允许 `FOR LAST TERM OF ORDER BY`）。
- **回归**：`bash api/test.sh`（含期 0 `admin.test.js`）、`node api/db.test.js`、`node api/kindname.test.js`、`tv_admin0`（S 改了服务端）；改了 `me.html` 加跑 `tv_site`。
- **现有的源码 / 结构静态断言（S 动手前必读，契约人逐条核过）**：
  1. `api/admin.test.js` M3 断言「新库连跑两次，`admin_logs` **11 列**」（`/COLS 11 1/`）：1a 按方案 §5.7 只增 `perm`、`req_id` 两列后变 13 列——**预先授权 S 只改这一处数字（11 → 13）与该条说明文字**，`admin.test.js` 其余一行不动。
  2. `api/kindname.test.js` 钉住 `pubShapeData` 的两行源码（`const pk = safe(() => KIND.pubKindOf(d), null)` 与 `const o = { type: pk.type, typeLabel: pk.typeLabel, pz: pk.pz, sub: pk.sub, inst: pk.inst, also: pk.also, fx: pk.fx,`）：谱种覆盖必须套在 `pubShape` 里（`o = pubShapeData(row)` 之后），**不要改这两行**；`shapeCache` 也因此不受覆盖影响。
  3. `api/db.test.js` 断言 `pubList` / `pubAll` / `pubSearchAll` 三条 SELECT 列逐字相同（§2.9 已要求三条一起加 `s.kind_ovr`）。
  4. `muse-tab/tests/tv_site.js` C7 扫 `api/server.js` 里的旧品牌色字面量、`tv_a7` T1 扫 `EVENT_CLIENT`：本期不加颜色、不加埋点事件，照旧不碰。

### 6.3 F 组

- **`muse-tab/tests/tv_admin.js`（新，Playwright，`CHROMIUM_PATH`）**，两种模式同一套断言：
  - **桩模式（缺省）**：`ctx.route` 把 `https://www.puyouquan.com/admin/*` 接到 `muse-tab/site/admin/`、`/pyq.css` 接到站点文件，**响应头带与 nginx 相同的 CSP**；`/api/*` 由测试里的小桩按本契约 §3 实现（内存数组 ＋ 筛选 ＋ keyset 翻页 ＋ 写操作记录到 `_posts`）；`https://zhipu.puyouquan.com/*` 接真编辑器 `muse-tab/index.html`，`/api/review/scores/:id` 桩返回期 0 形状（谱面取官方示例谱）。
  - **真服务端模式（`ADMIN1A_REAL=1`）**：照 `tv_admin0` 起 `api/server.js`（临时库、`DEV_OTP`、CLI 任命管理员），夹具用接口 ＋ 直接写库，`/api/*` 转发到本地服务并带管理员 cookie（服务端照常做 Host / Origin / Content-Type 校验）。只在真服务端模式下才有的断言（审计行、状态落库）标注清楚。

| 段 | 内容 |
|---|---|
| G | 门卫：未登录 / 普通用户 / 管理员 |
| N | 导航：新页四项、旧版链接（`../admin.html`、`../kcadmin.html`）、hash 前进后退、未知路由 |
| Q | 队列：缩图 / 类型 / 谱种 / 来源 / 已等；Q3「重提」徽标与原下架原因；通过（请求体）、驳回（模板、必填）、退回；批量驳回（≤50）；`bulk_item` 失败提示；编辑模板；空态 |
| S | 全部曲谱：筛选生成正确查询串、加载更多无重、「推断中」、按 `acts` 出按钮、下架（锁定勾选）、重新上架、改谱种、删除、私有查看先填原因（签令牌带 `reason`）、详情页 history / diff |
| O | 公告：预览与正文同、非站内链接前端拦下、二次确认、撤回 |
| K | 兑换码：下拉不默认 `pack_kaobian`、「其他」手填、生成确认、复制 / CSV、筛选、加载更多、中段打码 |
| R | 预览操作条：R1 队列点预览 → 预览页出 `#rv-bar` 三个按钮（握手成功）；R2 点「通过」→ 后台页发出 `review approve`（`src:'preview'`）、条上显示结果；R3「下一条」→ 预览窗口换到下一首的 `?review=` 并重新握手；R4 直接打开预览链接（无 opener）→ 无 `[data-rv]` 按钮、有「回后台」，且 zhipu 页面没有发出任何 `/api/admin/*` 请求；R5 预览页发错 nonce / 错 id 的 act → 后台页不发请求；R6 外站页面（如 `https://evil.example/`）打开后台页后发伪造 act → 不发请求；后台页内合成的 `MessageEvent`（`isTrusted` 为假）→ 不发请求；R7 外站页面打开预览并发伪造 hello → 预览仍是被动条；R8 旧页 `admin.html` 打开的预览（opener 为空）→ 被动条，`?pub=` 与 `?shell=classic`、`?next=0` 的普通页面没有 `#rv-bar` |
| D | 原生弹窗桩抛错（`addInitScript` 把 `prompt` / `confirm` / `alert` 换成抛错）全流程（V9） |
| M | 390px：每个路由无横向滚动（V8） |
| C | `esc` 五个字符；`csv` 公式前缀、引号与换行（V10）；`maskCode` |
| P | P1 全程无 `securitypolicyviolation`；P2 静态：`admin/*.html` 无内联脚本 / `on*=` / `style=`、有 CSP meta；P3 静态：`admin/*.js` 不含 `eval(`、`new Function`、拼进 HTML 的 `style=` / `on…=` |
| B | 发布规则：把 `publish.sh` 里 1b 那段 sed 套到 `admin/index.html` 的副本上，所有本地 js / css 引用都带 `?v=`（V12） |
| L | 旧页页头有「新后台（试用）」、`href="admin/"` |

- **`muse-tab/tests/tv_admin_xss.js`（新）**：X1 队列、X2 全部曲谱（含悬停与展开）、X3 详情 history / diff、X4 全部弹窗（驳回 / 退回 / 下架 / 删除 / 改谱种 / 模板编辑，载荷进模板芯片）、X5 公告预览与历史、X6 兑换码列表、X7 提示条与错误文案（接口错误里带载荷）、X8 编辑器操作条（hello 的 `title` 带载荷）。断言：`window.__xss` 未定义、无对话框弹出、无 `securitypolicyviolation`。同样支持 `ADMIN1A_REAL=1`。
- 两个新套件加进 `muse-tab/tests/run_all.js` 的 CORE（紧跟 `'tv_admin0'`）。
- **回归**：`check-syntax` / `check-wording`、`tv_matrix`、`tv_admin0`、`tv_viewer`、`tv_pub`；改了旧页 → `tv_site`（T9c–T9f2 / T13 / T22）、`tv_uicmd`、`tv_a4`、`tv_pubsnap`、`tv_libpz` 全跑。**不跑计时套件**（`tv_perf` / `tv_perf2` / `tv_playperf` / `tv_header`），不开 `JOBS>1`。

### 6.4 集成人

1. 依次 `merge --no-ff`：S → F（§7.2），解冲突后语法闸。
2. `tv_admin.js`、`tv_admin_xss.js` 各跑一遍**真服务端模式**（契约漂移在这里暴露：桩与真接口字段不一致就记差异、定谁改）。
3. `api/test.sh`、`db.test.js`、`kindname.test.js`；`api/admin1a.perf.js` 跑 3 次报中位数。
4. 旧页 5 个套件 ＋ `tv_admin0` 零回归；`tv_matrix`。
5. 截图 3 张（新后台队列、全部曲谱、390px 手机宽）。
6. 不改 `PROJECT.md` / 更新日志 / `APP_VER`（由主会话在主线发版窗口合入时写）。

### 6.5 本机环境

`export CHROMIUM_PATH=/opt/pw-browsers/chromium`；`NODE_PATH` 按任务书；本机 4 核、主线两组也在跑 Playwright——只跑后台相关套件、`JOBS=1`；性能数多测几次报中位数；已知本机环境红（`tv_jpsame` T4、`tv_icons` T11、`tv_deskscale2` T9）不追。探针 / 临时库 / 截图写 `scratchpad/adm1a/<组名>/`。

---

## §7 分工与合并

### 7.1 文件归属

| 组 | 文件 |
|---|---|
| S | `api/server.js` · `api/db.js` · `api/admin.js` · `api/admin1a.test.js`（新）· `api/admin1a.perf.js`（新）· `api/db.test.js`（扩）· `api/test.sh`（加一行）· `api/admin.test.js`（只 M3 列数 11 → 13，§6.2）· `muse-tab/site/me.html`（可选，§3.18） |
| F | `muse-tab/site/admin/**`（新）· `muse-tab/site/admin.html`（只 §4.8 两处）· `muse-tab/index.html`（只 §5.5）· `deploy/publish.sh` · `deploy/pyq-api.conf` · `deploy/smoke.sh`（可选）· `muse-tab/tests/tv_admin.js`（新）· `muse-tab/tests/tv_admin_xss.js`（新）· `muse-tab/tests/fixtures/admin1a/`（新，桩数据）· `muse-tab/tests/run_all.js`（只加两个套件名） |
| 两组都不碰 | `PROJECT.md` · `CLAUDE.md` · `.github/workflows/deploy.yml` · `api/kindname.js` · `api/scoredata.js` · `api/pzq.js` · `api/kindname.test.js` · `muse-tab/site/pyq.css` · `muse-tab/site/pyq.js` · `muse-tab/site/kcadmin.html` · 旧页 5 个套件与 `tv_admin0.js` · `api/admin.test.js`（期 0；唯一例外是 §6.2 预先授权的 M3 列数 11 → 13；其他期 0 断言若被 1a 的有意改动打破，停下来报集成人，写明哪条、为什么）· `deploy/nginx-puyouquan.conf` · `docs/plan-2026-12-admin.md` · `docs/runbook-admin-p0.md` · 本契约（改动走集成人） |

S 与 F 之间没有共享文件；唯一的耦合是本契约 §3 的接口形状（F 的桩照它写，集成时真服务端模式核对）。

### 7.2 分支、标签、合并顺序（建议，编排另有指定以编排为准）

- S：`wip/adm1a-S`（自 `adm1a-0`）→ tag `adm1a-S`；F：`wip/adm1a-F`（自 `adm1a-0`）→ tag `adm1a-F`；集成：`wip/adm1a-int` 依次 `merge --no-ff` S、F → tag `adm1a-int`。
- 提交说明中文；`git add` 与 `git commit` 分两条命令，说明写进文件再 `git commit -F`；不推送。

### 7.3 与主线 v70.8b 的冲突面

| 文件 | 主线 | 期 1a | 预判 |
|---|---|---|---|
| `muse-tab/index.html` | 和弦相关函数（`showVoxChordMenu` `showChordEditor` `chordShapeStd` `keySpell` 一带）、更新日志、`APP_VER` | 只 `openRemotePubShow` 一行调用 ＋ 其后新增 `rvBar*` 一段 | 不同区域，文本冲突概率低；合并后必跑语法闸 ＋ `tv_admin` R 段 ＋ `tv_admin0` |
| `muse-tab/tests/run_all.js` | 可能加套件 | 加两个套件名 | 小冲突，两边都留 |
| `api/kindname.js` | 若改谱名 / 谱种规则 | 不改，只读 | 合入后首次启动 `kind_ver` 变 → 回填全表重算（§2.2），无需人工；S 的测试别硬编码会被主线改掉的推断结果 |
| `api/scoredata.js` | 若新增 song 字段 | 不改 | 无影响 |
| `PROJECT.md`、更新日志、`APP_VER` | 主会话 | 不碰 | — |

### 7.4 偏差上报

实现中发现本契约有错或做不到：先按最小偏差实现，在返回的 `contractDiff` 里写清「哪一节、改成什么、为什么、对另一组的影响」；影响另一组接口形状的，不要单方面改，报集成人。

---

## §8 需要负责人拍板的事

| # | 问题 | 选项 | 推荐 | 影响 |
|---|---|---|---|---|
| P-1 | `PROJECT.md` §9.0「P3 v70.7 审核遗留」⑥（标「后台期 1a」）：管理员在编辑器（zhipu）里发布 / 保存自己的谱是否还**直接上架** | **A**. 1a 做：非 www 主机上的管理员按普通创作者处理（发布进待审、已上架谱的保存进更新审核）；新后台审核队列对本人的谱给「直接上架（本人）」按钮（只在 www、审计 `content:self-publish`）。约 +0.5 人日。<br>**B**. 维持现状，到期 3 随 `requirePerm` 一起定 | **A** | A：堵住「zhipu 上若出脚本漏洞，可借管理员会话绕过审核直接上架」这条残余路径；代价是**负责人本人**在编辑器里点发布后要到新后台再点一次「直接上架」。B：零改动，残余路径保留到期 3。**拍板前 S 不动**（publish 路由的管理员分支保持现状），拍板为 A 后作为 1a 增补单独提交 |

其余设计点方案已定或属实现细节，不单列拍板。

---

## §9 集成裁定（集成人，2026-12-08，`wip/adm1a-int`＝`adm1a-S` ＋ `adm1a-F`）

两组无共享文件，合并无冲突。真服务端模式 `tv_admin` / `tv_admin_xss` 全绿后，另用「同一份夹具、桩与真服务端逐请求比对」的探针（122 个请求：只读 62、写 60（每个写请求前两边都重置夹具），比状态码 / 错误码 / 键集合 / 归一化取值）找出 3 处接口口径差异，按下表裁定；其余差异都是夹具本身的（真服务端模式收藏只用 3 个账号写、桩的 `/diff` 谱种取夹具标注而真服务端按谱面推断等），不是接口漂移。错误文案（`error`）只有本契约写明的几条要求逐字一致（`need_reason` `self_op` `too_many` `bulk_item` `locked` `deleted`），都一致。

| # | 来源 | 差异 | 裁定 | 改了哪里 |
|---|---|---|---|---|
| 1 | S① | 列表 `q` 不搜 `pub_title`（483ms → 77ms） | 接受 | §3.3；桩同步 |
| 2 | S② | 回填 50ms 时间片含提交、回填期间手动被动检查点 | 接受 | §2.3 |
| 3 | S③ | PUT 写缓存合成一条 upsert（新增 `scoreUpsertK`） | 接受 | §2.2 |
| 4 | S④ | 「清除后重提」看该 id 最近一次「清除 / 通过」 | 接受 | §3.3 `type` |
| 5 | S⑤ | `return` 带 `takedown:true` 对更新审核中的谱也下架 | 接受（界面不暴露） | §3.8 |
| 6 | S⑥ ＋ 比对 | `/diff` 的 `type` 不在队列为 null；`resubmit` 只在重提时给（桩原先恒为 `new`、平台下架未重提也给 `resubmit`） | 以服务端为准 | §3.5；桩同步 |
| 7 | S⑦ | 首次上线整表未算时不跑第二阶段 | 接受 | §2.2 |
| 8 | 比对 | `/bulk` 响应 `items[].revision`：服务端只在更新审核驳回时给 `'rejected'`，桩恒给 0/1 | 以服务端为准（与 §3.8 同口径；前端不读） | §3.13；桩同步 |
| 9 | F① | `PYQA` 多 `copy` `confirm` `qstr` `refreshMeta` `pvState`，`dlg` 加 `onOk` | 接受 | §4.2 |
| 10 | F② | 预览「驳回」时 `opener.focus()`；「通过 / 下一条」15 秒无回音提示 | 接受 | §5.3 |
| 11 | F③ | 兑换码 CSV 文件名用 ASCII | 接受 | §4.4.5 |
| 12 | F④⑤⑥ | `smoke.sh` 两条可选项已做；旧页按钮 360 宽略压右边距（不横滚）；补 R9（390 宽操作条换行、`#viewerbar` 在其下） | 记录 | — |

另：本地 nginx 1.24 套 `deploy/pyq-api.conf` ＋ `pyq-headers.conf` ＋ `pyq-ratelimit.conf` 实测——`nginx -t` 通过；www `/admin/` 与 `/admin/*.js` 200、带强制 CSP（与 meta 版只差 `frame-ancestors`）、`Cache-Control: no-cache` 与 server 级安全头（X-Frame-Options / nosniff / HSTS）；puku `/admin/`、zhipu `/site/admin/` 都 301 到 `https://www.puyouquan.com/admin/`；`publish.sh` 1b 段的 sed 把本目录 js / css 引用都加上 `?v=`。§8 P-1 仍待负责人拍板，`publish` 的管理员直发分支未动。

**集成复跑性能基线**（`node api/admin1a.perf.js` 跑 3 次，2 万首 / 5 千用户，每项 7 次中位数再取 3 次中位；本机 4 核，主线两组 Playwright 同时在跑）：P1 全部状态首页 / 第 50 页 3.5 / 4.1ms；P2 已上架按上架时间首页 / 第 50 页 3.2 / 2.7ms；P3 常见谱种 3.6 / 3.7ms、稀有谱种 2.4 / 2.4ms、谱种＋二级 2.7ms；P4 队列首页 / 第 2 页 3.8 / 4.2ms；P5 平台下架 / 回收站 3.3 / 1.3ms——全部 <50ms；P6 回填期间 `/api/health` 最大响应 73.6ms（三次 99.4 / 65.4 / 73.6，第 1 次贴近 100ms 阈值），2 万首回填 26–28 秒。参考：关键词 70ms、meta 15ms、PUT 保存 4.9ms（库层：期 1a 2.0ms 对期 0 0.4ms）。

**集成发现的残余风险（未改，交三路审核 / 负责人定）**：版权锁定（`takedown_lock=1`）只绑在这一行上。作者用自己的删除接口（`DELETE /api/scores/:id`，本期未改）删掉云端行，再让编辑器把本机副本以同一 id 同步上来并发布 → 进待审，队列显示「新发布」，不带锁定与原下架原因（探针实测：发布 403 locked → 删除 200 → 保存 200 → 发布 200 pending，队列 `type:'new'`、`takedown:null`）。仍要人工审核，不是自动绕过；但审核员在队列里看不到锁定背景（详情页的审核与处置历史按 id 仍能看到当初的 `content:takedown … · 锁定`）。可选补法：① 作者删除锁定的谱返回 403（改作者侧接口，需拍板）；② 队列「重提」判定与作者发布前置也查该 id 的审计（最近一次下架 / 通过 / 清除是带锁的下架 → 重提且 403）；③ 另建锁定 id 表（只增表）。另存为新 id 的复制本来就绑不住，属方案 §7.8 已接受范围。（修复第 1 轮已按补法② 做，回收站同样补上，见 §10 第 1 条。）

## §10 审核修复（第 1 轮，修复人，2026-12-08，`wip/adm1a-fix1` 自 `adm1a-int`）

三路审核（安全 SEC-1–5、数据兼容 D1–D5、验收 F1–F10）共 20 条：major 3 条（D1、F1、F2）全修；minor 17 条都处理了——其中 D2 只在迁移里自动纠正能判定的部分，谱种缓存重算与「回滚期间驳回后重提」的等待时长两项写进运行手册（`docs/runbook-admin-p0.md` §4）。

| # | 条目 | 改法（只增改动） | 落点 · 测试 |
|---|---|---|---|
| 1 | F2 / SEC-1 / D3 同 id 删掉重传绕过锁定 / 回收站 | 按 §9 补法②：作者发布前、队列「重提」判定（含 `type` 筛选与 `/diff`）都再查该 id 的审计——`q.admDecisive` → `server.js admHist()`，SQL 侧 `db.js ADM_RESUB` 同一口径。**只认「这一行建立之时或之前」的事件**（之后的事件本来就写在行上；行一直在、被人工在库里解锁的以行为准）。锁定：最近一次「平台下架 / 审核通过 / 重新上架 / 同时下架的退回」是带「 · 锁定」的平台下架 → 403 `locked`；回收站：最近一次「删除 / 恢复 / 清除 / 通过」是平台删除且未到清除日 → 403 `deleted`；重提：最近一次「下架 / 删除 / 清除 / 同时下架的退回」新于「通过 / 重新上架」→ `type=resubmit`，原因去掉「标题 · 」与固定后缀（删除 / 清除的 `purged=1`；「移出回收站」不算）。作者删除接口不改、不建新表（补法①③要拍板） | `admin1a.test.js` X1–X5 |
| 2 | D1 期 0 平台下架没迁移 | 迁移块末尾：`takedown_by=''`、不在架、该 id 最近一次「下架 / 通过 / 恢复上架」审计是期 0 的 `unpublish` → 补 `platform`，原因取 detail 去掉「标题 · 」（没填原因时 detail 只有标题 → 空），时间取审计时间；只碰有 `unpublish` 审计的 id；每次启动跑、幂等 | `admin1a.test.js` M5；真旧代码探针 4c |
| 3 | D2 回滚期间残留 | 迁移块：已上架的行清 `takedown_*` 与 `purge_at`（新代码里上架一律清掉；只有回滚期间旧后台重新通过才留下）；更新审核中的行 `sub_at < pub_at` → `sub_at=updated_at`。谱种缓存与「回滚期间驳回后重提的新发布」的 `sub_at` 不能自动判定 → 运行手册 §4 手工一步 / 说明 | `admin1a.test.js` M6；真旧代码探针 7 |
| 4 | F1 ≤820px 吸顶位移叠两倍 | `rvBarInit` 注入的样式加 `@media (max-width:820px){body.rv-on #viewerbar{top:0}}`（这一档 body 是滚动容器，与 `html,body{overflow-x:hidden}` 同一断点） | `tv_admin` R9（收紧为 0–2px、标题不被盖）、R9b（被动条） |
| 5 | SEC-2 令牌签发后变私有 | `GET /api/review/scores/:id?rt=`：谱是私有时，要这位管理员在签发之后为它写过 `view:score`（私有谱签令牌时同事务那一行就算），否则 403「这首谱已变成私有草稿，请从后台重新打开预览（需填写原因）」、不消耗次数 | X6 |
| 6 | SEC-3 COOP | `pyq-api.conf` 的 `/admin/` 加 `Cross-Origin-Opener-Policy "same-origin-allow-popups" always`，`smoke.sh` 一并检查；测试夹具同口径下发 | `tv_admin` P4、R6c |
| 7 | SEC-4 带原因的 GET 有副作用 | `admViewPrivate`：GET 还要 `Sec-Fetch-Site: same-origin` 或 `X-PYQ-Admin: 1`（新后台 `PYQA.api` 每个请求都带；自定义头跨站导航带不上、跨源 fetch 要预检），否则 403、不记 `view:score` | X7 |
| 8 | SEC-5 CSV 公式前缀 | `PYQA.csv`：前导空白（含全角空格、换行）之后的 `= + - @`、全角 `＝＋－＠` 开头同样前置单引号 | `tv_admin` C2b |
| 9 | D4 旧页预览私有谱 | 保留原因要求；请求完全没带原因、也没带 `X-PYQ-Admin`（＝旧版后台）时 `need_reason` 文案加「旧版后台不能填写原因，请到新后台 www.puyouquan.com/admin/ 查看」（新后台照旧逐字一致）；旧页三处行为变化写进运行手册 §4，发版说明由主会话合入时写 | X8 |
| 10 | D5 锁定谱的动作文字 | 创作者中心锁定行「去编辑器查看」 | — |
| 11 | F3 预览旧提示条 | 审核分支 toast 去掉后半句（`?pub=` / classic / `?next=0` 不走这一支） | 语法闸 |
| 12 | F4 位置词 / 技术词 | 「可点常用原因快速填入后修改」「预览页可直接通过、驳回或看下一条」「请在生成结果里全选复制」「完整码只在生成结果和「复制」里出现」「曲谱编号」「未发现危险内容」 | Q8 |
| 13 | F5 详情页两次原因 | 列表接口只增参数 `id`（`ID_RE`；列表项不含谱面，私有也不要原因）；详情页直接打开按 id 取这一项，谱面对比 / 预览才各要一次原因 | X10、`tv_admin` S12 |
| 14 | F6 别人处理过后旧行残留 | 操作失败且 `bad_state` / 404 → 列表重取（详情页重取）＋ 刷新计数 | `tv_admin` Q15 |
| 15 | F7 官方谱能退回修改 | `lib-*` 的 `acts` 不给 `return`；`/review` `return` 对 `lib-*` 409 `bad_state`（桩同步） | X9、`tv_admin` S3b |
| 16 | F8 官方谱两个「官方曲库」徽标 | 来源已是「官方曲库」时不再出 lib 徽标 | S3b |
| 17 | F9 只读预览显示序号 | 只有从审核队列打开的预览带列表（「下一条」与「第几 / 共几」） | S8b |
| 18 | F10 兑换码筛选空态 | 有筛选时「没有符合条件的兑换码」 | K7 |

**相对本契约的偏差（修复人定，交集成人 / 负责人知悉）**：① 版权锁定跨「到期清除」仍有效（§2.5 末条「清除后重传按重提」对锁定过的 id 改为 403 `locked`——锁定只能走申诉）；② `resubmit.purged=1` 另覆盖「平台删除后作者删掉重传、过了清除日」，前端小字改为「曾被平台删除，作者重新上传」；③ §4.6⑤ 由「不加 COOP」改为加 `same-origin-allow-popups`；④ `need_reason` 只对新后台（带 `X-PYQ-Admin`）保持逐字一致；⑤ 列表只增 `id` 参数；⑥ §5.5 的 toast 原文改短。

**残余（顺延）**：重传时改了标题的，重提原因去不掉旧标题前缀（显示「旧标题 · 原因」）；同一秒内「平台处置」与「删掉重建」按重建处理（偏保守）；从没上架过的锁定谱没有解锁入口（期 1b / 3）；回滚期间作者改过的谱种缓存要手工触发重算（运行手册 §4）。

### 第 2 轮（修复人，2026-12-08，`wip/adm1a-fix2` 自 `adm1a-fix1`）

独立复核（结论 ship）另报 4 条 minor，全修。每条先写断言、在 `adm1a-fix1` 上跑红，再修。

| # | 条目 | 改法（只增改动） | 落点 · 修前红 / 修后绿 |
|---|---|---|---|
| 1 | R1-SEC2-RACE：私有谱签令牌时先写 `view:score`、再取时间写令牌，跨秒时令牌签出后第一次读取被误拒 403 | `review-ticket` 先取 `t`，`view:score`、令牌、`review-ticket` 三行用同一个 `t`（`db.js audit()` 只增可选 `at`，`adminLog` / `admViewPrivate` 透传）；读取侧 `viewSince` 不动，不靠「−1 秒」放宽 | `admin1a.test.js` X11：另起一份服务，预加载可控时钟（每写完一行 `view:score` 就把时钟拨到下一秒开头）。修前 403「这首谱已变成私有草稿」，修后 200，三行同秒、同 `req_id`。X11b：SEC-2 主流程（签发后变私有、没填原因 → 403、不出内容、不记 view、`uses` 不变；填过原因再读 → 200）不回归 |
| 2 | R1-LOCK-STUCK：锁定谱被作者删掉、再以同一 id 重建后，锁定只按审计史推出，`restore` 409，人工改行也无效，申诉成立后没有解锁途径 | 新增 CLI `admin.js unlock <曲谱id> <原因>`（原因 2–200 字，必填）。只在行上锁定，或审计史判定锁定（与 `admHist` 同口径）时执行：清行上的 `takedown_lock`，同一事务写一行 `cli:unlock`（via=cli、sys0000、执行人）。`q.admDecisive` 与 `admHist` 的锁定判定认 `cli:unlock` 为解锁，作者删掉后还没重传的 id 也能预先解锁。平台下架记录保留，作者重发照常进待审、标「重提」。新后台动作名「解除锁定」。代码约 23 行（不含注释；连注释约 30 行） | `admin.test.js` O1–O3。修前：CLI 不认命令，发布仍 403。修后：解锁后审计正好一行；不给原因、已解锁的再解都拒绝且不写审计；重发进待审；行上锁定的只清锁、保留下架原因。运行手册 §8。上一节残余「从没上架过的锁定谱没有解锁入口」由此补上，网页入口仍随期 1b / 3 |
| 3 | R1-D1-EDGE：D1 迁移的 `LAST()` 只看 unpublish / approve / rev-approve / content:restore，「旧页下架 → 平台删除 → 到期清除 → 作者同 id 重传」后再启动，会把新草稿补成平台下架，带着旧原因进「平台下架」列表 | `LAST()` 动作集加 `content:takedown`、`content:delete`、`content:purge`（与 `admHist` 对齐），并且要求行的 `created_at` 不晚于那条 unpublish 才补 | `admin1a.test.js` M5b（清除后重传 / 被新后台再下架 / 删掉重建三种，各自单独能区分）与 M7（复核探针 p_d1edge 的序列，经真服务端、两次重启）。修前都红，修后绿；M5 原 4 首回填结果不变，第二次启动仍是空操作。`db.test.js` DB4 同步核对新语句仍走索引。真旧代码探针（`adm1a-base` 建库做期 0 下架，再换新代码）：fix1 有 2 项红，fix2 全绿 |
| 4 | R1-N4-FLAKY：`tv_admin` N4 点导航后立即 `listReady`，hashchange 还没派发就读到旧页 | `fixtures/admin1a/harness.js` 加 `navTo` / `gotoHash`：换路由前给旧主区打记号，等 `location.hash`（与给定的 h1）是目标、主区已重绘，再 `listReady`。另加 `ADMIN1A_SLOW_HASH=<毫秒>`，推迟 hashchange 派发，用来确定地复现这个竞态 | `tv_admin` 14 处（N4 点导航 / 后退 / 前进，Q8、Q9、Q14、S3、S10、S11、S13 同页换 hash，M1 逐路由循环、M2 点「兑换码」及其前后两次回队列）、`tv_admin_xss` 9 处（X2 换页与点作者、X3 两个详情、X4 队列与私有、X5、X6、X8）同类写法都改了。fix1 加 400ms：N4 红（与复核日志同一签名），Q14 / S3 / S3b 也红，S4 起直接崩；fix2 加 400ms：83/83、18/18。不加延迟时桩模式 5 次、真服务端 2 次全绿 |

**第 2 轮残余**：旧页 `admin.html` 的 `AD_ACT` 没加 `cli:unlock`（旧页零改动），旧页审计日志里显示原动作名；解锁只有命令行，网页入口随期 1b / 3 的申诉 / 工单一起做。

### 第 2 轮复核与收尾（2026-12-08，`wip/adm1a-fix3` 自 `adm1a-fix2`）

独立复核结论 ship：第 2 轮 4 条在 fix1 上都能复现失败、在 fix2 上都已修好，没有阻断或严重问题。另报 3 条 minor，处理如下：

| # | 条目 | 处理 |
|---|---|---|
| 1 | R2-HIDLOCK（fix1 起就有）：锁定谱被作者删掉、再以同一 id 重建后，新后台列表与详情看不出仍锁定（`takedown` 为空、无锁定徽标、不在「平台下架」筛选），作者发布却 403 `locked` | 本期不改接口。运行手册 §8 写明怎么认出这类谱：详情「审核与处置历史」里最近一条带锁定的下架之后没有解锁记录；或直接执行 `unlock`，它自己按审计判定，没锁定就拒绝、不写审计。列表 / 详情直接标出（只增一个由 `admHist` 算出的字段）排在期 1b |
| 2 | R2-NAVTO-RET：`navTo` / `gotoHash` 的返回值在 23 处调用都被忽略，等不到目标页时只会静默多等 10 秒再继续 | `harness.js` 等不到目标页、或要等的列表没渲染完，就记进 `NAVMISS` 并当场打印；`tv_admin` 收尾加 N0、`tv_admin_xss` 收尾加 X0，断言它为空 |
| 3 | R2-DOCNITS：几处文字对不上 | 上表第 2 行「代码约 30 行」改为「约 23 行（不含注释；连注释约 30 行）」；`api/admin.js` 头注释「所有写库的命令都写审计」的清单补上 `drill`、`unlock`；合入说明里 `api/test.sh` 的改动是 3 行（一行注释、两条命令），不是 1 行。重建行改过标题时重提原因与 `cli:unlock` 明细带新旧标题前缀，属上一节已登记的残余 |

## 附录 A 探针（契约人，2026-12-08，本机 4 核，热缓存，每项 7 次中位数）

建库：5 千用户、2 万首谱（谱面取 `api/seed-library.json` 29 首轮换，平均 28 793 字节；非私有谱 9KB 缩图；60% 已上架带快照、10% 待审、5% 驳回、25% 私有）；库 1.1GB。新列加在表尾（排在 `data` / `pub_data` / 缩图等大字段之后）：只靠「列在索引里」才能免掉逐行跨溢出页读取。

| 查询（取 51 行） | 只有期 0 索引 | 方案 §6.2 两列索引 | 本契约索引（§2.1） |
|---|---|---|---|
| 全部状态 · 按更新时间 · 首页 | 45.3ms | 54.3ms | **1.98ms** |
| 全部状态 · 深页 | 24.7ms | 25.5ms | **2.51ms** |
| 已上架 · 按上架时间（期 0 的 `COALESCE(pub_at,0)` 写法） | 314.6ms | 266.6ms | 244.7ms（写法问题，与索引无关） |
| 已上架 · 按上架时间（不套 COALESCE） | 1.51ms | 1.08ms | **1.81ms** |
| 谱种（常见）· 全部状态 | 377.6ms | 30.3ms | **1.49ms** |
| 谱种（1% 稀有）· 全部状态 | — | — | **2.37ms** |
| 谱种 · 已上架 · 按上架时间 | 8.2ms | 5.5ms | **2.81ms** |
| 谱种＋二级 · 已上架 | 8.5ms | 37.1ms | **1.88ms** |
| 平台下架筛选 | 45.0ms | 33.2ms | **1.54ms** |
| 回收站 | — | — | **0.19ms** |
| 作者 | — | — | **0.16ms** |
| 来源（1/7）· 全部状态 | — | — | 11.9ms（不建索引；稀有来源最坏约全表 40–60ms，不在验收内） |
| 关键词（标题 / 演唱 / 昵称） | 39.3ms | 27.1ms | 57–90ms（全表扫轻字段，不在验收内） |
| 审核队列（1 896 待审 ＋ 209 更新审核，按 `COALESCE(sub_at, updated_at)`） | 123.1ms | — | — |
| 审核队列（`sub_at` 非空 ＋ `idx_scores_sub` / `idx_scores_rev`，UNION ALL 合并） | — | — | **1.86ms / 翻页 2.00ms** |
| 待回填查找 `kind_pz IS NULL LIMIT 200` | 25.0ms（扫表） | 0.01ms | **0.02ms** |
| 每页收藏数（50 个 id） | 扫收藏表 | 扫收藏表 | 走 `idx_fav_score` |
| 回填一批 200 首（解析＋`pubKindOf`） | 中位 137ms、最大 274ms → 契约规定每批至多 50ms | | |
| 最大一首谱（222KB）`pubKindOf` | 4.0ms（保存时现场算的上限） | | |

## 附录 B 桩数据要点（F）

- 夹具 id 用 `song_` 前缀 ＋ ≥8 位（`ID_RE`）；官方曲库用 `lib-os-…`；时间一律 10 位秒。
- 至少覆盖：待审新发布 / 重提（带原下架原因）/ 更新审核各 1；已上架 61 首（同秒并列，测翻页）；已驳回、私有草稿、作者下架、平台下架（含锁定）、回收站各 1；本人的谱 1（`mine:1`、`acts:[]`）；`kind:null` 的「推断中」1；`lib-*` 1（无 `kind` 操作）。
- XSS 载荷（`tv_admin_xss` 全部用上）：`<img src=x onerror=window.__xss=1>`、`"><svg onload=window.__xss=1>`、`'onmouseover='window.__xss=1'`、`</textarea><script>window.__xss=1</script>`、`javascript:window.__xss=1`（作公告链接）。
- 桩的错误响应照 §3.0：`{error, code}`；`need_reason` 用来测原因弹窗，`bulk_item` 带 `index` / `id`。
