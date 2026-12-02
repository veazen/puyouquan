# 平台管理中心升级方案（初稿，2026-12-02）

> 状态：**初稿，待负责人拍板**（§0.4 与 §10）。只出方案，未改代码。
> 依据：现有管理中心截图（页头、四张统计卡、五行文字统计、九个页签）；四路只读调研（管理页现状、数据与指标、内容与运营、权限安全与数据）；`CLAUDE.md`「战略优先级」；`docs/plan-2026-11-foundation.md`（下称「基石方案」）。
> 证据一律写成 `文件:行号`，行号以 2026-12-02 的开发分支（APP_VER = v70.6，`muse-tab/index.html:52255`）为准。

---

## §0 一页摘要

### 0.1 目标

把现在的「审核 + 少量运营」控制台，升级成能撑住规模的**专业曲谱平台后台**，按下面的顺序：

1. **先服务基石**：谱面质量门与导入导出健康度看得见；数据安全（备份、恢复演练、审计）看得见、可核查；内容审核与治理形成闭环、效率够用。
2. **再做治理**：最小权限（分级角色）、敏感操作二次验证、审计防篡改、个人信息默认脱敏与注销流程。
3. **最后才是运营与交易**：兑换码、公告、订单只补「可查、可追溯」；支付、退款、分成等一律待拍板。

不做大型 BI，不做 AI 审核，不改编辑器数据形态。

### 0.2 范围

- 改动面：`muse-tab/site/admin.html`（拆成「外壳 + 模块脚本」，仍然无构建）、`api/server.js`（新增 `/api/admin/*` 路由）、`api/db.js`（只增表、只增列）、`api/admin.js`（CLI 补审计）、`deploy/`（备份状态、部署记录、质量产物）。
- 编辑器 `muse-tab/index.html` 只有两处小改，而且都跟随主线版本：导入事件补 skip 分项短码；审核预览显示质量门小结（§4.7）。不动 song 字段，不动 `musetab-*` 键。
- 课程工作台 `kcadmin.html` 原样保留，只从新导航链过去（课程 D 段继续挂起，基石方案 §5）。

### 0.3 分期（共 4 期，前 3 期约 33 人日，第 4 期待拍板）

| 期 | 名称 | 交付 | 约 | 推荐排期 |
|---|---|---|---|---|
| **期 0** | 止血与数据安全 | 修「已上架只显示 50 首」等 6 处显性缺陷；管理接口校验 Origin 和 Content-Type；手机号搜索改为整号精确匹配；CLI 写操作补审计；审计写入和业务写入同事务；只读的「系统」页（备份新鲜度、版本、DB 体积、健康）；发版前自动做 DB 快照，site/ 与 api/ 保留上一版 | 4.5 人日 | 随 **v70.7** 同发（服务端组，不碰 render） |
| **期 1** | 新后台框架 + 内容治理 | 左侧导航外壳与通用表格、分页、弹窗组件（替换 `prompt()` / `confirm()`）；「内容」模块：全部曲谱（按状态、谱种、来源、作者、关键词筛选，keyset 分页）、审核队列批量操作与认领、已驳回 / 平台下架视图与重新上架、平台下架与作者下架分开、举报结论与回执、版权投诉工单；「曲库」模块：官方曲库来源与许可、上下架、按仓库重刷（替代 SSH `seed-fix`） | 10 人日 | 随 **v70.8**，平台组 1 人并行 |
| **期 2** | 量尺：看板与质量 | 指标口径修正（北极星、留存、建谱人数、统计卡）；`daily_metrics` 日汇总表与 30 / 90 日趋势、漏斗（纯 SVG 自绘）；「质量」模块：导入健康（skip 分项、失败率、来源软件）、导出量、CI 质量门墙（§1.1 各行现值对阈值，按版本）、前端错误；零结果词榜；events 保留期 | 9 人日 | 随 **v70.9**；编辑器埋点两处随互通组 |
| **期 3** | 权限与合规 | 分级角色（超管 / 审核员 / 运营 / 客服 / 只读）与逐接口权限点；后台独立短会话 + 短信二次验证 + 高危操作再验证；审计哈希链与外发；用户处置（封禁、限制发布、强制下线）；注销工单与个人信息导出；单用户站内信 | 10 人日 | 随 **v71.0 – v71.1** |
| 期 4 | 运营与交易（待拍板） | 订单对账与退款、创作者分成、价目后台化；公告定向与定时；兑换码批次与作废等 | 视拍板 | 基石达标后再议 |

### 0.4 需要负责人拍板的事（推荐项已标出，详情见 §10）

| # | 问题 | 推荐 |
|---|---|---|
| D1 | 后台升级排在基石主线的什么位置 | **推荐 A**：期 0 随 v70.7，期 1–3 由 1 名「平台组」成员与主线并行，不占版面组和主线的人力 |
| D2 | 网页里还能不能把人提升为「超级管理员」 | **推荐**：网页只能任命审核员 / 运营 / 客服 / 只读；超管只能用服务器 CLI 任命（与现有「首个管理员只能 CLI」底线一致） |
| D3 | 后台登录是否强制短信二次验证 | **推荐**：强制。8 小时绝对时长，30 分钟无操作失效；没绑手机的管理员不能进后台 |
| D4 | 版权投诉通道：是否开公开表单与工单 | **推荐**：期 1 开（表单 + 工单号 + 24 小时初步处置 + 下架台账）；反通知与恢复规则写进条款，措辞请负责人定 |
| D5 | 北极星口径改不改 | **推荐**：改为「编辑器内产出成品」，剔除看谱页打印和取消打印，加入 MusicXML / MIDI 导出；新旧口径并列 4 周 |
| D6 | 原始事件保留多久 | **推荐**：180 天，之后只留日汇总；搜索零结果原词 30 天 |
| D7 | 用户注销后已上架的谱怎么办 | **推荐**：默认一并下架并删除；作者勾选「保留为匿名公开谱」时才保留 |
| D8 | 是否开放「编辑精选」 | **推荐**：先做后台标记 + 谱库「精选」排序与徽标；首页位置另议 |
| D9 | 告警推送渠道 | **推荐**：后台首页红条 + 一个可选的 webhook（企业微信群机器人或邮件），地址放 `/etc/puyouquan/api.env` |
| D10 | 交易：对账、退款、分成、价目后台 | **推荐**：暂不开工；期 0 只修「已支付订单」计数口径 |

另有两件**需要负责人或管理员动手**（不是拍板）：配置 `BACKUP_S3_*` 并补做一次恢复演练（基石「数据安全」验收口径，`docs/plan-2026-11-foundation.md:48`）；期 3 上线前确认所有管理员账号都绑定了手机号。

---

## §1 现状盘点

总体判断：`admin.html` 413 行，从 v60.88 起从 `me.html` 独立出来。后端有 23 条 `/api/admin/*` 路由（`api/server.js:1278-1514`），每条都调用 `requireAdmin`（`api/server.js:340`），HTTP 写操作都写审计，测试覆盖也不错（`muse-tab/tests/tv_site.js:354-465`、`api/test.sh:68-202`）。缺的是**规模化能力**：所有列表都写死 LIMIT，没有分页、筛选和批量；只有一个全权 admin；数据只有一段 7 日纯文本；运维和质量检查只能 SSH 用 CLI 做（`api/admin.js:7-27`）。

### 1.1 截图里的各块

| 区块 | 现状 | 证据 | 说明 |
|---|---|---|---|
| 页头「平台管理中心 · 管理员」与门卫 | 已有 | `muse-tab/site/admin.html:83-89`；`admin.html:8`（noindex）；入口 `me.html:259-262` | 前端先调 `/api/me`，`role!=='admin'` 时提示「此页面仅平台管理员可用」；服务端逐路由二次鉴权 |
| 统计卡「用户 129」 | **有缺陷** | `api/db.js:426`（`SELECT COUNT(*) FROM users`）；`users.deleted_at` 见 `api/db.js:146` | 把软删除的小程序占位号也算进去了 |
| 统计卡「曲谱 135」 | **有缺陷** | `api/db.js:428` | 含启动时补种的官方公版谱和私有草稿，不是 UGC 量 |
| 统计卡「待审核 0」 | 已有 | `api/server.js:1278-1290` | 含更新审核；接口还返回了 `scoreStatus`、`reserves`，前端没展示 |
| 统计卡「已支付订单 0」 | **有缺陷** | `api/db.js:440`（`orderPaidAgg` 只看 `status='paid'`）；`api/admin.js:131` | CLI `grant` 会写一笔 0 元、状态为 paid 的订单，计数会被算多 |
| 「近 7 日事件」 | **有缺陷** | `admin.html:110`（`slice(0,8)`）；`api/db.js:369` | 只显示次数前 8 名，注册、登录、发布、导入、导出这些关键转化事件被挤掉（截图里一个都没有） |
| 「北极星」 | **有缺陷** | `api/server.js:88`（`EVENT_DONE` 含 `print_dialog`）；`api/server.js:749-767` | `print_dialog` 在 beforeprint 时触发（`muse-tab/index.html:49026-49027`），取消打印也算，看谱页打印别人的谱也算；探针：一条 `print_dialog:viewer` 就让 north7=1 |
| 「D1 / D7 留存」 | **有缺陷** | `api/server.js:749-766` | 「首日」取的是 21 天窗口里最早一天，不是真实首访，老用户被当新人；按 UTC 切日（北京时间 08:00 换日）；当天没观察完整就进分母；21 天事件全量读进内存 |
| 「界面」行 | 部分 | `api/db.js:373-376`；`api/server.js:773-780` | 口径正确（按人去重），但只有 7 日这一个时点 |
| 「新建谱」行 | **有缺陷** | `api/db.js:379`；`api/server.js:783-792` | 人数是不同 meta 组去重人数直接相加；探针：同一访客两次建吉他谱，`scene.gtr.u=2` |
| 「谱库筛选」行 | 已有 | `api/db.js:380`；白名单 `api/server.js:800-817` | 口径可靠，只列前 60 条原始 meta，没有按维度汇总 |
| 整块文字统计的呈现 | 部分 | `admin.html:107-132`；`muse-tab/site/pyq.css:884`（`white-space:pre-line`） | 没有趋势、没有图、不能选时间范围、不能导出；每次打开现场全量计算，没有缓存 |

### 1.2 九个页签

| 页签 | 现状 | 证据 | 主要问题 |
|---|---|---|---|
| 待审核（新发布 + 更新审核） | 已有 | `admin.html:158-206`；`api/server.js:1326-1332`、`1348-1381`；`api/db.js:433-439` | 能预览（编辑器 `?review=`）、通过、驳回（5 条常用原因 + 必填，`admin.html:182-200`）、站内信通知。LIMIT 50，没有搜索、谱种筛选、批量、认领；看不到 `song.src` 来源和质量门结果；更新审核没有与上一版的对比 |
| 已上架 | **有缺陷** | `api/server.js:1330`（`reviewList.all(st,50)`）；`admin.html:43`、`177` | **写死 50 条**，线上已上架 55 首，至少 5 首在后台看不到也下架不了（探针造 61 首只返回 50）；按 `updated_at`（草稿时间）排序；只能下架；接口支持 `status=rejected` 但前端没这个页签 |
| 举报 | 部分 | `admin.html:209-231`；`api/server.js:1333-1339`；表 `api/db.js:139-144` | 按谱聚合只显示最新一条理由；关闭时不记结论、不通知举报人；下架原因用 `prompt()`（`admin.html:223`）；已处理的举报查不到 |
| 用户 | 部分 | `admin.html:234-290`；`api/server.js:1291-1325`、`1501-1510` | 有搜索、改角色、发 / 撤权益、详情；LIMIT 50；发撤权益用 `prompt()` 手填（`admin.html:274-283`）；撤权益是物理删除（`api/db.js:353`）；没有封禁、强制下线；**手机号片段 LIKE 搜索可逐位猜出完整号码**（探针已复现） |
| 课程 | 已有（非核心） | `admin.html:296-309` → `kcadmin.html`（1069 行）；`api/server.js:1443-1499` | 维持现状 |
| 兑换码 | 部分 | `admin.html:311-344`；`api/server.js:1410-1432` | 能生成（≤200）和看最近 100 条；没有批次、渠道备注、作废、导出、按已用 / 未用筛选；下拉里还有 `pack_kaobian`（`admin.html:316`） |
| 公告 | 已有 | `admin.html:347-381`；`api/server.js:1384-1408` | 发布（站内链接校验）、已读数、撤回；没有草稿、预览、定时、定向 |
| 订单 | 部分 | `admin.html:384-393`；`api/server.js:1433-1441` | 只读 50 条；没有筛选、导出、对账；`creator_earnings` 表（`api/db.js:69-73`）全仓没有读写 |
| 审计日志 | 部分 | `admin.html:396-409`；`api/server.js:1511-1514`；表 `api/db.js:108-115`；写入 `api/server.js:341-343` | 固定最近 50 条，不能筛选、导出；写入失败被吞掉（只 `console.error`），且与业务写不在同一事务；读敏感数据不记；CLI 只有 `set-role` 写审计（`api/admin.js:88`），`grant`、`gen-codes`、`seed-fix`、`scan-xss --quarantine` 都不写（探针已复现） |

### 1.3 页面之外的缺口

| 方面 | 现状 | 证据 |
|---|---|---|
| 角色 | 只有 user / creator / admin 三值，admin 全权；已有管理员可在网页把任何人直接提升为 admin | `api/server.js:336-340`、`1297-1305` |
| 会话 | 管理员与普通用户共用 30 天 JWT cookie，`SameSite=Lax`，`Domain=.puyouquan.com`；没有二次验证、空闲超时 | `api/server.js:102-127`、`147-153` |
| CSRF | `readBody` 不检查 Content-Type、不检查 Origin；探针：外域 Origin + `text/plain` 打 `/api/admin/broadcast` 返回 200；三个子域同站，任一子域 XSS 即可打管理接口 | `api/server.js:164-174` |
| 安全头 | 有 XFO、nosniff、Referrer-Policy；没有 CSP，仓库里没有 HSTS | `deploy/pyq-headers.conf:40-42` |
| 备份 | 本地每日 VACUUM INTO 快照（不加密）；`BACKUP_S3_*` 未配置；恢复演练豁免后一直没补 | `deploy/db-backup.sh:2-40`；`api/db-backup.js:16-41`；`docs/runbook-restore-drill.md:158-174` |
| 回滚 | 只有编辑器 `index.html` 有 `.prev`；site/ 与 api/ 用 `rsync --delete`，不留上一版；发版前不做 DB 快照 | `deploy/publish.sh:18-24`；`.github/workflows/deploy.yml:273-285` |
| 健康与告警 | `/api/health` 只返回版本和功能开关，不探库；500 只进 journal；没有任何告警 | `api/server.js:850`、`1784` |
| CLI 独有能力 | `stats`、`sold`、`reserves`、`seed-fix`、`scan-xss --quarantine`、`users`（微信绑定诊断）只能 SSH 执行 | `api/admin.js:7-27`、`172-190` |
| 质量与互通 | 导入只上报 `kind + beatErrors`，skip 分项、失败、来源软件都不上报；基石 §1.1 七项全是 CI 口径，后台零可见 | `muse-tab/index.html:49300`、`42127`；`docs/plan-2026-11-foundation.md:35-48` |
| 前端错误 | 全仓没有 `window.onerror` / `unhandledrejection` 上报 | grep 0 处 |
| 隐私 | 事件无保留期（全仓无 `DELETE FROM events`）；注销只能写邮件；`ip_quota` 存明文 IP 不清理；举报 `who` 是未加盐的 `sha256(IP+'|rep')` | `muse-tab/site/privacy.html:24`、`42`；`api/db.js:22`；`api/server.js:1273` |
| 前端工程 | 九个页签都写在一个 IIFE 里，字符串拼接；多处 `prompt()` / `confirm()`，手机上难用、也没法测 | `admin.html:60-413` |

---

## §2 设计原则

### 2.1 与基石路线的关系

- **平台层排在基石欠账之后**（CLAUDE.md「战略优先级」；基石方案 §5）。所以后台只做两类东西：**直接服务基石的**（质量门看板、导入 / 导出健康度、数据安全、内容审核效率），和**不做就有合规或安全事故的**（越权、CSRF、手机号泄露、版权投诉、注销）。运营和交易只补「可查、可追溯」。
- **量尺先于修补**：看板先修口径（§4.1.4），再画趋势；口径变更新旧并列，并写进 `PROJECT.md`，因为现有北极星和留存数字已被拿来做过决策。
- **不挤占主线**：后台改的是 `site/`、`api/`、`deploy/`，不碰 render 和数据形态。编辑器只有两处埋点和审核预览小改，跟随互通组的版本上线。
- **教育用途只是标签**：`intent` 只作筛选维度出现在曲谱列表和看板分群里，不做用途专题运营模块，不进后台首屏（基石方案 §5「用途专题深化——不做」）。

### 2.2 安全与数据

| 原则 | 落地 |
|---|---|
| 最小权限 | 每条管理接口声明一个权限点，`requirePerm(u, 'content.review')` 逐接口授权（§5）；`users.role='admin'` 继续代表全权（向后兼容），新角色放在新表，不改 `role` 的语义 |
| 所有写操作留审计 | 审计与业务写**同一事务**，审计写不进去就让操作失败；CLI 写命令也写；读敏感数据（完整手机号、用户详情、未上架谱面）记 `view:*` |
| 个人信息默认脱敏 | 手机号一律 `138****1234`（沿用 `PHONE_RE`，`api/server.js:175`）；看原文要单独权限、二次验证并留痕；导出文件也脱敏；搜索只接受**完整 11 位**号码精确匹配 |
| 凭据不进仓库与页面 | 所有密钥留在 `/etc/puyouquan/api.env`；系统页只显示「已配置 / 未配置」和最近一次结果，不显示任何密钥值 |
| HTTP 不能自助提权 | 超管只能 CLI 任命（§5.1；D2） |
| 数据红线 | 表和列只增不改名、不删；不改 `scores.status` 的枚举语义（pending / published / rejected / private）；后台读写谱面只透传 `data`，不改写 song 字段；`lib-` 前缀留给官方（`api/server.js:1189`）；`seed_log`「种过不复活、被改过不刷新」两条判定保持（`api/db.js:630-655`） |

### 2.3 单机 SQLite、无构建下怎么组织

- **数据库**：仍是 node:sqlite 单库（WAL）。迁移沿用 `CREATE TABLE IF NOT EXISTS` 与 `ALTER TABLE ADD COLUMN` + try/catch（`api/db.js:118-160`）。SQL 全部集中在 `db.js`，只用可移植子集。
- **统计**：不再每次打开现场全量算。日汇总表 `daily_metrics` 由 API 进程内定时器在北京时间 00:10 计算前一天，当天数据按需算并缓存 60 秒（§6.3）。原因：node:sqlite 是同步调用，大查询会阻塞所有请求。
- **列表**：只选轻字段（绝不选 `data`、`pub_data`、`pub_thumb`），走已有索引（`idx_scores_pub`，`api/db.js:162`），keyset 分页（`?cursor=<时间>:<id>&limit=50`，上限 200）。
- **前端拆分（推荐）**：`admin.html` 改成薄外壳（门卫、左侧导航、hash 路由 `#/content/review?page=…`），模块放在 `muse-tab/site/admin/*.js`，用普通 `<script src>` 引入，**不引入打包器**：

  | 文件 | 内容 |
  |---|---|
  | `admin/core.js` | `api()`、hash 路由、权限可见性、通用表格、keyset 分页器、弹窗与表单（替代 `prompt()` / `confirm()`）、`esc()`、脱敏显示、CSV 生成、SVG 小图表 |
  | `admin/m-overview.js` `m-content.js` `m-library.js` `m-users.js` `m-ops.js` `m-trade.js` `m-quality.js` `m-system.js` | 各模块，每个约 200–400 行 |

  样式继续用 `pyq.css` 的 token 与 `.ad-*` 类，深色模式走现有 `:root` 变量。
- **图表（推荐纯 SVG 自绘）**：只需要折线、柱状、迷你趋势线和漏斗条四种，自绘约 150 行，放在 `core.js`。不从 CDN 引图表库，理由：期 0 要加 CSP，外链脚本还得放行一个域；后台用不上复杂交互；无依赖也就没有版本漂移。如果将来确实需要复杂图，再按 CLAUDE.md 只从 cdnjs 加载固定版本。
- **课程工作台** `kcadmin.html` 保持独立页，导航里给链接。

### 2.4 与旧管理页和现有测试的兼容

- 旧页冻结为 `muse-tab/site/admin-v1.html`（内容与现在的 `admin.html` 逐字节相同，只在页头加一条「新后台」链接）。`tv_site.js` 的 T9c–T9f2 只改 URL，断言一条不改（`tabs===9`、`ad-stats` 四格、`ad-funnel` 含「近 7 日事件」、`ad-q` / `cd-go` / `bc-title` / `rj-mask` 等 id，`muse-tab/tests/tv_site.js:354-465`），证明旧页行为零差异。
- 旧页依赖的接口**响应形状只增字段不删**，`/api/admin/reviews?status=published` 的默认行为（不带 cursor 时返回前 50 条）也不变，新分页走新参数。
- 新后台的测试另起 `tv_admin*.js`（§8）。期 3 结束、新后台稳定两周后，`admin-v1.html` 改为跳转页（默认执行，有异议请提）。
- `me.html:259-262` 的入口继续指向 `admin.html`。
- 编辑器两套外壳不受影响；`check-wording` 的字数预算只管编辑器，后台不受约束，但沿用中文、短句、不写模型标识的约定。

---

## §3 信息架构

左侧导航 8 个模块（手机上收成顶部下拉）。每个模块按权限显示，没有任何权限的模块不出现。

```
概览 ─ 看板
内容 ─ 审核队列 · 全部曲谱 · 举报 · 版权投诉
曲库 ─ 官方曲库 · 编辑精选
用户 ─ 用户列表 · 处置记录 · 注销工单 · 后台成员
运营 ─ 公告 · 兑换码 · 站内信 · 课程（→ kcadmin.html）
交易 ─ 订单（只读）
质量 ─ 导入健康 · 导出量 · 质量门墙 · 前端错误 · 搜索零结果
系统 ─ 审计日志 · 备份与演练 · 版本与部署 · 健康 · 开关与配置
```

| 模块 / 页面 | 列表字段 | 筛选 | 详情 | 单条操作 | 批量操作 | 空态 |
|---|---|---|---|---|---|---|
| 概览 · 看板 | 指标卡 6 张、趋势 4 张、漏斗 1 条、待办 1 栏 | 7 / 30 / 90 天；新旧口径切换 | 指标卡点开看口径定义 | 导出 CSV（日汇总） | — | 「还没有汇总数据，首次汇总在今晚 00:10」 |
| 内容 · 审核队列 | 标题、作者、谱种、来源（AI / 导入 / 手录）、类型（新发布 / 更新）、提交时间、等待时长（超 SLA 标红）、质量徽标、认领人 | 类型、谱种、来源、等待时长、认领人、关键词 | 预览谱面（`?review=`）；更新审核显示与上一版的元数据对比与小节数差 | 认领 / 释放、通过、驳回（模板 + 必填） | 批量通过（≤50）、批量驳回（同一原因） | 「队列已清空」 |
| 内容 · 全部曲谱 | 标题、演唱、作者、状态、下架方（作者 / 平台）、谱种（推断 / 覆盖）、来源、上架时间、浏览、收藏、举报数 | 状态（含已驳回、平台下架）、谱种、来源、作者、上架时间、关键词、官方 / 用户 | 元数据、审核与处置历史、举报列表 | 下架、重新上架、改元数据、改谱种标签、加精选、删除（进回收 30 天） | 批量下架、批量改谱种（≤50） | 「没有符合条件的曲谱」 |
| 内容 · 举报 | 谱、理由分布（5 类计数）、最新说明、举报数、首次 / 最近时间、状态 | 状态、理由、时间 | 该谱全部举报（理由与说明，举报人脱敏） | 驳回举报（不成立）、下架、转版权投诉；结论必填 | 批量驳回 | 「暂无待处理举报」 |
| 内容 · 版权投诉 | 工单号、谱、权利人（脱敏）、权属材料（链接 / 已邮件）、状态、时限倒计时 | 状态、时间 | 材料、处理记录、通知记录 | 初步下架、补材料、成立、不成立、反通知、恢复 | — | 「暂无投诉」 |
| 曲库 · 官方曲库 | id（`lib-*`）、标题、来源、许可、在架、仓库版本与库内版本是否一致、被改过 | 在架、许可、待刷新 | 来源 / 许可 / 制谱者、刷新计划（差异） | 下架、重新上架、按仓库重刷（先看计划再执行） | 批量刷新（只限「未被改过」） | 「曲库为空，请检查 seed-library.json」 |
| 曲库 · 编辑精选 | 位置、谱、排序、起止时间、操作人 | 生效 / 过期 | — | 加入、移出、调整排序 | — | 「还没有精选」 |
| 用户 · 用户列表 | 昵称、手机号（脱敏）、角色、后台角色、注册渠道、注册时间、曲谱数、权益、处置状态 | 角色、后台角色、处置状态、渠道、注册时间、含已注销；**手机号只能整号搜** | 资料、曲谱列表、权益、订单、处置记录、登录渠道记录、近 30 天事件摘要 | 改角色、发 / 撤权益（表单）、封禁 / 解封、限制发布、强制下线、发站内信、看完整手机号（二次验证） | — | 「没有符合条件的用户」 |
| 用户 · 处置记录 | 用户、类型、原因、期限、操作人、解除 | 类型、生效中 | — | 解除 | — | — |
| 用户 · 注销工单 | 工单号、用户、来源（邮件 / 自助）、冷静期到期、状态 | 状态 | 将删除与将保留的数据清单 | 执行注销、撤销、生成个人信息副本 | — | — |
| 用户 · 后台成员 | 成员、后台角色、任命人、最近登录、二次验证状态 | 角色 | 登录记录（IP、UA） | 任命 / 撤销（超管不可在网页任命）、踢下线 | — | — |
| 运营 · 公告 | 标题、发布时间、已读数、状态 | 状态 | 正文预览 | 发布、撤回 | — | 「还没有公告」 |
| 运营 · 兑换码 | 码（脱敏中段）、权益、天数、批次、渠道备注、状态、使用人、时间 | 批次、状态、权益 | — | 作废 | 生成一批（≤200/次，每日总量上限）、按批次作废、导出 CSV | 「还没有兑换码」 |
| 运营 · 站内信 | 收件人、标题、时间、已读 | — | — | 发给单个用户（只限站内链接） | — | — |
| 交易 · 订单 | 订单号、用户（脱敏）、权益、金额、渠道（含「后台赠送」）、状态、支付时间 | 状态、渠道、权益、时间 | 订单与履约记录 | —（退款待拍板） | 导出 CSV（脱敏） | 「还没有订单」 |
| 质量 · 导入健康 | 格式（MusicXML / MIDI / GP / …）、来源软件、导入次数、失败率、skip>0 比例、skip 分类 Top | 7 / 30 天、格式、版本 | 分类明细 | — | 导出 CSV | 「还没有导入数据」 |
| 质量 · 导出量 | 格式（PNG / PDF 打印 / MusicXML / MIDI / 分享卡 / .musetab）× 日 | 时间 | — | — | — | — |
| 质量 · 质量门墙 | 基石 §1.1 各行：指标、阈值、当前版本值、上一版本值、趋势 | 版本 | 该指标的 CI 产物明细 | — | — | 「CI 还没有产出质量数据」 |
| 质量 · 前端错误 | 错误签名、版本、次数、人数、首次 / 最近 | 版本、时间 | — | 标记已知 / 已修 | — | — |
| 质量 · 搜索零结果 | 归一化词、人数、次数（≥3 人才显示） | 时间 | — | — | 导出 CSV | — |
| 系统 · 审计日志 | 时间、操作人、渠道（网页 / CLI / 系统）、权限点、动作、对象、结果、IP | 操作人、动作、对象、时间、结果 | 改前 / 改后、请求 id、哈希 | — | 导出 CSV | — |
| 系统 · 备份与演练 | 最近一次本地快照时间与大小、异地同步状态、近 14 天成功率；演练记录 | — | 演练详情（RTO、校验结果） | 登记一次演练 | — | 「还没有演练记录」（标红：基石验收项） |
| 系统 · 版本与部署 | 版本、提交、部署时间、部署方式、是否回滚 | — | — | — | — | — |
| 系统 · 健康 | 库可读写、DB 与 WAL 体积、磁盘剩余、进程运行时长、近 1 小时 5xx 数、最近一次备份距今 | — | — | — | — | — |
| 系统 · 开关与配置 | 功能开关（只读，来自环境变量）、运行时配置（如告警 webhook 是否配置） | — | — | — | — | — |

---

## §4 各模块详细设计

### 4.1 概览看板

#### 4.1.1 指标卡（6 张）

| 卡 | 主数 | 副行 | 口径 |
|---|---|---|---|
| 注册用户 | 未软删除、未注销的用户数 | 近 7 日新增 · 创作者数 · 后台成员数 | `users WHERE deleted_at IS NULL` |
| UGC 曲谱 | 非官方账号的谱 | 已上架 · 待审 · 已驳回 · 平台下架 | 排除 `official0000` 名下与 `lib-*` |
| 官方曲库 | `lib-*` 在架数 | 待刷新数 | 同 `seed_log` |
| 待处理 | 待审 + 更新审核 + 待处理举报 + 版权投诉 | 最老一条已等多久 | 超 SLA 时卡片标红 |
| 7 日北极星 | 新口径（§4.1.4） | 旧口径值（并列 4 周） | — |
| 数据安全 | 最近一次备份距今 | 异地同步：已配置 / 未配置；最近演练日期 | 超过 26 小时或未配置异地时标红 |

「已支付订单」不再放首屏，移到「交易」；它的口径改为 `status='paid' AND amount_fen>0`，后台赠送单另计。

#### 4.1.2 按日趋势（读 `daily_metrics`，30 / 90 天折线）

访客（新 / 回访）、建谱、导入（成功 / 失败）、成品人数、发布、上架、注册。每张图下方标注口径版本（例如「口径 v2，自 2026-12-xx」），口径切换日画竖线。

#### 4.1.3 漏斗（近 7 / 30 天，按人去重）

编辑器访客 → 建谱或导入 → 产出成品 → 提交发布 → 审核通过（读服务端 `scores.pub_at`）。可按来源 `src` / `landing`、首访 / 回访分群；也可按谱种分群；用途（intent）只作可选分群，不作默认。

#### 4.1.4 口径定义（写进后台「口径」弹窗与 PROJECT.md）

| 指标 | 现口径 | 新口径（推荐，D5） |
|---|---|---|
| 北极星「7 日做出成品」 | 7 天内有 `arrange_done` / `print_dialog` / `export_png` / `publish` 任一事件的去重人（`api/server.js:88`） | 7 天内**在编辑器里**有 `export_png` / `export_mxl` / `export_mid` / `export_icard` / `print_done`（新事件，afterprint 且来自编辑器）/ `publish` 任一事件的去重人。`arrange_done` 移到「AI 制谱使用」分项单独看；看谱页打印不计 |
| D1 / D7 留存 | 21 天窗口内最早一天为首日；UTC 切日 | 首日取全历史首次出现（`first_seen` 表）；按 Asia/Shanghai 切日；只统计观察期已完整的队列 |
| 建谱人数 | 各 meta 组去重人数相加 | SQL 按段值 `COUNT(DISTINCT 身份)` |
| 统计卡 | 见 §1.1 | 剔除软删除 / 注销用户、官方谱、后台赠送订单 |
| 流量剔除 | 无 | 剔除后台成员和官方账号的事件；写入时丢弃明显的爬虫 UA（UA 不落库） |

#### 4.1.5 待办栏

按 SLA 排序：最老的待审、超 48 小时的举报、临近时限的版权投诉、备份告警、近 1 小时 5xx 激增。

### 4.2 内容审核工作流

#### 4.2.1 状态机（不改 `scores.status` 枚举）

```
             作者发布                       审核通过（刷新 pub_* 快照）
 private ─────────────▶ pending ─────────────────────────▶ published
    ▲                     │ 驳回（review_note 必填）           │  │
    │                     ▼                                  │  │ 作者再改 → rev_status=pending（更新审核；
    │                  rejected ──作者改后重新提交──▶ pending   │  │ 通过才刷新快照，驳回不下架）
    │                                                        │  │
    └──────── 作者下架 / 平台下架（新增 takedown_by 区分）◀───────┘  │
                                                                   ▼
                                           删除：作者删 = 现有 deleteScoreCascade；
                                           平台删 = 先平台下架 + 进回收 30 天，到期再级联删除
```

新增列只用来区分「谁、为什么下架」：`scores.takedown_by`（`''` / `'owner'` / `'platform'`）、`takedown_note`、`takedown_at`、`purge_at`（回收到期时间）。`status` 仍然回到 `private`，与现有逻辑一致（`api/server.js:1367`）。平台下架的谱作者不能自己重新发布，要先申诉（期 1 只做「作者看到原因 + 走站内信申诉」）。

官方谱（`lib-*`）被平台下架或删除时，`seed_log` 里已有记录，重启不会补回来；「按仓库重刷」只刷新在架且未被改过的谱（判定不变，`api/db.js:635`）。

#### 4.2.2 审核队列

- **认领**：`score_claims`（或 `scores.claim_by`、`claim_at` 两列）记录认领人，15 分钟无操作自动释放；别人认领中的条目只读。解决多人同时审同一首的问题。
- **质量徽标**：来源 `src_kind`（发布时从 `song.src` 解析后存一列，列表不解析 `data`）；危险字段扫描结果（与 `scoreDataDanger` 同口径，`api/scoredata.js:19-40`）；审核预览页由编辑器算出导入报告 skip 计数、beatErrors，在预览页顶部显示（§4.7.1）。
- **更新审核对比**：元数据逐项对比（标题、演唱、署名、谱种）；谱面只给数量对比（小节数、谱行数、音符数，服务端解析 `data` 与 `pub_data` 计数，不渲染），细看仍进预览。
- **驳回原因模板**：现有 5 条（`admin.html:182-200`）移到服务端配置表 `admin_templates`，可增改；驳回仍然必填，站内信照旧。
- **批量**：批量通过与批量驳回单次 ≤50，服务端逐条在一个事务里执行并逐条写审计；批量驳回只能用同一原因。
- **SLA（默认，可调）**：新发布 24 小时内处理；更新审核 48 小时；超时在列表标红、在概览待办置顶。

#### 4.2.3 举报处理

- 列表按谱聚合，显示 5 类理由计数（`copyright` 等，`api/server.js:375`）和全部说明，不再只显示最新一条。
- 关闭必须选结论：`invalid`（不成立）/ `takedown`（已下架）/ `to_claim`（转版权投诉）/ `fixed`（作者已改）。新增列 `reports.resolution`、`resolution_note`。
- 举报人是登录用户时（`reports.user_id`），处理后发站内信回执；匿名举报不回执。
- 举报人 IP 哈希改为加盐（盐放 `api.env`），已有记录不迁移，只影响新记录（`api/server.js:1273`）。
- 阈值自动隐藏（同谱 N 人举报自动下架）**不做**，避免被恶意利用；只在列表置顶。

#### 4.2.4 版权投诉流程（D4）

1. 权利人在 `site/claim.html` 填表：权利人身份、联系方式、涉嫌侵权的谱链接、权属说明、材料链接（或注明「已邮件发送」，不做附件上传，因为现在没有对象存储）、声明真实性。提交后得到工单号。
2. 后台生成工单（`copyright_claims` 表），**24 小时内初步处置**：材料齐全的先平台下架（`takedown_by='platform'`，原因「收到权利通知」），并站内信通知谱主；材料不全的发「补材料」邮件（期 1 由人工发，不接邮件服务）。
3. 谱主可提交反通知（站内信回复 + 后台登记）；平台转告权利人，规定期限内对方没有采取进一步措施的，可恢复上架。
4. 结案：成立（保持下架，可选删除）/ 不成立（恢复）。全程写审计，形成「侵权下架台账」可导出。
5. `terms.html:38` 的投诉说明改为指向表单，并写明处理时限与反通知规则（措辞请负责人定）。

### 4.3 曲库管理

#### 4.3.1 用户上架谱

- 「全部曲谱」页替代现在的「已上架」页签，修复 50 条上限；按 `pub_at` 排序（已上架）或 `updated_at`（其他状态）。
- **元数据纠错**：管理员改标题、演唱、署名时，同时写快照列（`pub_title`、`pub_singer`、`pub_author`，`api/db.js:157`）与草稿列（仅当草稿列仍等于旧快照时才同步，避免覆盖作者未审的修改）；**不改 `data`、不改 `pub_data`**，所以不碰 song 字段，也不绕过更新审核。每次修改通知作者并写改前改后审计。
- **谱种与标签覆盖**：新增 `scores.kind_ovr`（JSON：`{pz, sub}`，只存管理员覆盖值）。公开端判定谱种时，有覆盖用覆盖，没有就照旧用 `PQ_KIND` 推断（`api/kindname.js`，与编辑器逐字节同一份，后台不另造规则）。`intent` 标签同理可覆盖，但只作筛选，不做专题。后续基石方案里的 `pub_pz` 快照列（`api/db.js:268` 注释）落地时，覆盖值优先写入它。

#### 4.3.2 官方曲库

- 新表 `lib_meta(score_id, source_url, license, maker, manifest_ver, seeded_at)`：`seedLibrary` 补种时一并写入（来源来自 `seed-library.json`，`api/db.js:651` 现在没落库）。
- 页面列出全部 `lib-*`：来源、许可、在架、库内版本与仓库版本是否一致、是否被改过。
- 操作：下架 / 重新上架；**按仓库重刷**＝HTTP 版 `seed-fix`（`api/admin.js` 的 `seed-fix`），先显示计划（哪些会改、哪些因被改过而跳过），确认后执行，写审计。
- **不开后台直传入库**：新谱入库仍只走 `deploy/build-library.js` 的质量门与签字。

#### 4.3.3 编辑精选（D8）

- 新表 `featured(id, score_id, slot, rank, note, by, from_at, to_at)`；`slot` 先只有 `lib`（谱库精选）。
- 口径是「出版质量」：刻版无碰撞、记谱完整、有来源署名；不做用途专题（基石方案 §5）。
- 公开端：谱库排序新增「精选」、列表卡片加徽标；首页位置另议。

### 4.4 用户管理

- **列表**：keyset 分页；默认排除已注销 / 软删除；手机号搜索只接受完整 11 位精确匹配，片段只匹配昵称（修复逐位猜号）。
- **详情**：资料（脱敏）、该用户的曲谱列表（轻字段）、权益（含历史）、订单、处置记录、登录渠道记录（`signup` / `login` 事件，只有渠道没有 IP）、近 30 天事件摘要（只显示事件名计数）。查看详情写 `view:user` 审计。
- **看完整手机号**：权限 `user.view_phone` + 二次验证 + 填写原因，写 `view:phone` 审计。
- **角色**：改为表单 + 原因必填；把人改成 `admin` 只能 CLI（D2）。后台成员单独在「后台成员」页管理（§5）。
- **权益**：发放改表单（权益种类从配置下拉，`pack_kaobian` 不在默认列表，选「其他」可手填，接口照常接受）；永久或 >365 天需二次验证。撤销继续物理删除（不改权益查询路径），但把被删行的完整内容写进审计的 `before`，可追溯。
- **封禁 / 限制**：新表 `user_sanctions(id, user_id, kind, reason, by, from_at, to_at, lifted_at, lifted_by)`，`kind` 为 `ban`（不能登录）/ `no_publish`（不能发布、不能评论举报以外的写入）。为免每次请求查表，`users` 加 `banned_until`、`limit_until` 两列快速判断。封禁时 `tok_ver+1` 立即踢下线（复用 `api/server.js:888` 的机制）。封禁默认不动作者的公开谱，可勾选「同时平台下架全部公开谱」。
- **强制下线**：单独按钮，只做 `tok_ver+1`。
- **注销工单与个人信息导出**：
  - 来源：现在是邮件（`privacy.html:42`），客服在后台登记工单；自助注销入口属于用户侧产品功能，见 D7 / §10。
  - 冷静期 15 天，期间用户登录即撤销。
  - 执行：`phone` 改写为 `del:<id>`（满足 `UNIQUE NOT NULL`，`api/db.js:15`；不匹配 `PHONE_RE`，对外自然显示为空）、昵称「已注销用户」、清头像与微信 id、`deleted_at`、`tok_ver+1`；私有谱走 `deleteScoreCascade`；已上架谱按 D7；`events.user_id` 置空；订单保留（财务留存），用户 id 不变但资料已匿名。全程一个事务，写审计。
  - 个人信息副本：生成 JSON（资料、全部谱的原始 `data`、权益、订单、站内信），交给用户；文件不在服务器长期留存。

### 4.5 运营

| 子页 | 期 | 设计 |
|---|---|---|
| 公告 | 期 1 只换成表单组件；定向、定时、草稿放期 4 | 沿用 `SITE_LINK` 站内链接校验（`api/server.js:355`）；全站公告需二次确认（期 3 起为二次验证） |
| 兑换码 | 期 1：批次、渠道备注、作废、按状态筛选、导出 CSV | `redeem_codes` 加 `batch`、`note`、`void_at`、`void_by` 列；作废的码兑换时报「已作废」；单次 ≤200，每日总量上限（默认 1000）；生成 >50 个需二次验证（期 3） |
| 站内信 | 期 3 | 客服给单个用户发信，复用 `notify()`（`api/server.js:350`），链接只限站内 |
| 课程 | 不动 | 导航链到 `kcadmin.html`；kcadmin 自己的接口在期 3 同样接入后台会话（§5.3） |
| 预约统计 | 期 1 | 把接口已经返回的 `reserves` 显示在「运营」页底部（只读） |

### 4.6 交易（只读与对账框架；接入需拍板）

- 订单列表：keyset 分页，按状态、渠道、权益、时间筛选；手机号脱敏；导出 CSV（脱敏）。
- 渠道 `admin`（后台赠送，`api/admin.js:131`）单独标识，不计入「已支付」金额与笔数。
- 对账框架：每日按渠道汇总笔数和金额，显示「本地汇总」；「微信账单」一列在支付正式运营前留空。下载微信账单要用支付私钥调接口，**需拍板**（D10）。
- 退款、关单、创作者分成（`creator_earnings`，`api/db.js:69-73`）、价目后台化（现写死在 `api/server.js:56` 起的 `PRICES`）：**全部待拍板，不开工**。

### 4.7 质量

#### 4.7.1 导入健康（互通）

- 编辑器改两处（随互通组版本，不改 song 字段、不加本机键）：
  1. `pyqImportDone`（`muse-tab/index.html:49300`）的 meta 从 `kind:beN` 扩成短码，例如 `mxl:be0:sk=pa2,no5,vo1:sw=MS`（skip 各分项计数取自导入报告 `skipText`，`muse-tab/index.html:45160`；`sw` 是来源软件缩写，取自 `song.src`）。不带曲名、文件名或内容，≤120 字。
  2. 导入失败（`muse-tab/index.html:42127` 的 `impFail`）新增 `import_fail` 事件，meta 只有格式与错误类别。新事件名同版加入白名单（`api/server.js:79-86`），否则会被静默丢弃。
- 后台按格式、来源软件、版本聚合：导入量、失败率、skip>0 比例、各 skip 类 Top。这就是基石「读不了的都计数点名」在线上的量尺。
- 审核预览（`?review=`）顶部显示导入报告与 beatErrors 小结：复用编辑器已有的计算函数，只读显示，不进新外壳的普通编辑流程。

#### 4.7.2 导出量

按格式统计 PNG、分享卡、互动卡、MusicXML、MIDI；PDF 改用新的 `print_done`（afterprint，编辑器内）；补 `.musetab` 文件导出事件 `export_mtab`。白名单同版更新。

#### 4.7.3 质量门墙（刻版、记谱完整度、输出、性能、互通）

- CI 在跑完套件后把关键数值写成 `quality/<APP_VER>.json`：碰撞普查各类别计数、页数 / 系统数 / 非末页排满率、版宽稳定性、tv_extread（music21）结果、tv_mxlsrc 静默丢计数、tv_perf 耗时、覆盖清单通过数。
- 部署时随 api 一起 rsync 到服务器的只读目录，API 读文件展示。**不新增上报密钥**（不用 CI 回调接口）。
- 页面按基石 §1.1 的行展示：指标、阈值、本版本值、上版本值、趋势；未达标标红。数据安全一行显示最近一次恢复演练日期。

#### 4.7.4 前端错误与慢操作

- 新事件 `js_error`：`window.onerror` / `unhandledrejection` 时上报「错误类型 + 函数名 + 行号哈希 + APP_VER」，每会话同签名 1 次、总数 ≤5，不带任何谱内容和用户输入。
- 新事件 `slow_op`：编辑重排耗时分桶（如 `relayout:>500ms`），每会话 ≤10 条。
- 上线前同步更新 `privacy.html` 的披露（错误上报与保留期）。

#### 4.7.5 搜索零结果

按归一化原词聚合，**≥3 个不同的人才显示**（k-匿名）；原词保留 30 天（D6），之后只留计数。词表（`api/pzq.js:21-67`）仍在代码里改，改动要过 `kindname.test` 金表；后台只提供「候选同义词」导出，不做在线改词表（暂缓，§9）。

### 4.8 系统

| 子页 | 设计 |
|---|---|
| 审计日志 | keyset 分页；按操作人、动作、对象、时间、结果、渠道筛选；导出 CSV（导出本身写审计）；详情显示改前 / 改后、请求 id、哈希链校验结果 |
| 备份与演练 | `db-backup.js` 每次运行后写 `/var/lib/puyouquan/backup-status.json`（时间、大小、本地是否成功、异地是否成功、错误摘要，不含密钥）；API 读文件展示近 14 天；演练记录表 `ops_drills(id, at, by, kind, rto_sec, result, note)`，后台登记；`docs/runbook-restore-drill.md` 的记录表改为指向这里 |
| 版本与部署 | 部署流水线写 `deploy-info.json`（版本、提交、时间、方式）；`publish.sh` 回滚时追加一条；后台列出最近 30 次 |
| 健康 | 新接口 `/api/admin/sys/health`：库可读写探测、DB 与 WAL 文件大小、磁盘剩余（`fs.statfsSync`）、运行时长、Node 版本、自启动以来各状态码计数与近 1 小时 5xx 数、备份距今。公开的 `/api/health` 只加一个 `db: ok` 字段 |
| 告警 | 进程内每 5 分钟检查：备份超 26 小时、5xx 一小时超阈值、磁盘剩余 <10%；后台首页红条 + 可选 webhook（D9） |
| 开关与配置 | 功能开关只读显示（来自环境变量，与 `/api/health` 同源）；运行时配置表 `admin_settings(k, v, by, at)` 只放无密钥的项（驳回模板、每日兑换码上限、SLA 小时数） |
| 敏感词 | 现在全仓没有敏感词机制；**暂缓**（§9），如小程序审核要求，再走拍板 |

---

## §5 权限分级

### 5.1 角色

| 角色 | 说明 | 怎么任命 |
|---|---|---|
| 超级管理员 | 全部权限，含任命后台成员 | **只能 CLI**（`admin.js set-role … admin`）；现有 `users.role='admin'` 自动映射为超管，向后兼容 |
| 审核员 | 内容审核、举报、版权投诉、曲库上下架 | 超管在后台任命（需二次验证） |
| 运营 | 公告、兑换码、精选、课程、站内信 | 同上 |
| 客服 | 用户查询（脱敏）、详情、站内信、注销工单 | 同上 |
| 只读分析 | 概览、质量、交易只读 | 同上 |

新表 `admin_staff(user_id PK, staff_role, granted_by, granted_at, revoked_at)`。非超管的后台成员 `users.role` 保持 user / creator 不变；`/api/me` 增加 `staff` 字段（只增），前端门卫改为 `role==='admin' || staff`。一个人只有一个后台角色。

### 5.2 权限矩阵（✔ 可用；△ 需二次验证；— 不可用）

| 模块 · 操作（权限点） | 超管 | 审核员 | 运营 | 客服 | 只读 |
|---|---|---|---|---|---|
| 概览 · 查看（`overview.view`） | ✔ | ✔ | ✔ | ✔ | ✔ |
| 内容 · 查看列表与预览（`content.view`） | ✔ | ✔ | ✔ | ✔ | ✔ |
| 内容 · 通过 / 驳回 / 认领（`content.review`） | ✔ | ✔ | — | — | — |
| 内容 · 批量通过 / 驳回（`content.review_bulk`） | ✔ | ✔ | — | — | — |
| 内容 · 下架 / 重新上架（`content.takedown`） | ✔ | ✔ | — | — | — |
| 内容 · 改元数据与谱种（`content.edit_meta`） | ✔ | ✔ | — | — | — |
| 内容 · 删除（`content.delete`） | △ | — | — | — | — |
| 举报 · 处理（`report.handle`） | ✔ | ✔ | — | — | — |
| 版权投诉 · 处理（`claim.handle`） | ✔ | ✔ | — | — | — |
| 曲库 · 上下架（`library.manage`） | ✔ | ✔ | — | — | — |
| 曲库 · 按仓库重刷（`library.refresh`） | △ | — | — | — | — |
| 曲库 · 编辑精选（`feature.manage`） | ✔ | — | ✔ | — | — |
| 用户 · 查看列表与详情（`user.view`） | ✔ | ✔ | ✔ | ✔ | — |
| 用户 · 看完整手机号（`user.view_phone`） | △ | — | — | △ | — |
| 用户 · 封禁 / 限制 / 强制下线（`user.sanction`） | ✔ | ✔ | — | — | — |
| 用户 · 改角色 user↔creator（`user.role`） | △ | — | — | — | — |
| 用户 · 发 / 撤权益（`ent.grant`） | △ | — | △ | — | — |
| 用户 · 注销执行与信息导出（`user.erase`） | △ | — | — | △（只能登记，执行需超管） | — |
| 运营 · 公告（`ops.bcast`） | △ | — | △ | — | — |
| 运营 · 兑换码（`ops.codes`，>50 个为 △） | ✔ | — | ✔ | — | — |
| 运营 · 站内信（`ops.message`） | ✔ | — | ✔ | ✔ | — |
| 运营 · 课程（`ops.course`） | ✔ | — | ✔ | — | — |
| 交易 · 查看与导出（`trade.view`） | ✔ | — | — | — | ✔ |
| 交易 · 退款（`trade.refund`） | 待拍板 | — | — | — | — |
| 质量 · 查看（`quality.view`） | ✔ | ✔ | ✔ | — | ✔ |
| 系统 · 审计日志查看与导出（`sys.audit`） | ✔ | — | — | — | — |
| 系统 · 健康 / 备份 / 部署查看（`sys.view`） | ✔ | — | — | — | ✔ |
| 系统 · 登记演练、改运行时配置（`sys.config`） | △ | — | — | — | — |
| 后台成员 · 任命 / 撤销 / 踢下线（`staff.manage`） | △ | — | — | — | — |

权限表写成 `api/server.js` 里的一个常量 `PERMS = { 'content.review': ['super','reviewer'], … }`，路由调用 `requirePerm(u, 'content.review')`。测试从同一常量生成越权用例（§8.2），保证矩阵与代码一致。

### 5.3 后台会话与二次验证（D3）

- 进入后台时，除了现有登录 cookie，还要一个**后台会话**：用户的绑定手机收短信验证码（复用 `api/sms.js`，不新增第三方），通过后签发 `pyq_adm` cookie：`HttpOnly`、`Secure`、`SameSite=Strict`、**不设 Domain**（只发给 www 主域）、`Path=/api/admin`。服务端表 `admin_sessions(id, user_id, created_at, last_seen, ip, ua, revoked_at)`：绝对时长 8 小时，30 分钟无操作失效。
- 所有 `/api/admin/*` 同时校验主登录与后台会话，且两者是同一用户。`kcadmin.html` 收到「需要后台验证」时跳到 `admin.html#/login?back=kcadmin`。
- **高危操作再验证**（表中 △）：再发一次短信验证码，验证通过后 5 分钟内同类操作免验。
- 上线开关：环境变量 `ADMIN_STEPUP=1` 打开；先在测试环境（`DEV_OTP=1`）跑通，再由负责人确认所有管理员已绑手机后打开。
- 后台登录记录（成功、失败、IP、UA）存在 `admin_sessions` 与审计里，成员本人与超管可见；超管可一键踢出某成员的全部后台会话。

### 5.4 请求级防护（期 0 就做，只对 `/api/admin/*`）

- 非 GET 请求必须 `Content-Type: application/json`，否则 415。
- 带 `Origin` 时必须是 `https://www.puyouquan.com`（及本地开发源）；带 `Sec-Fetch-Site` 时必须是 `same-origin`。不对全站接口一刀切（`/api/pay/notify` 等回调与小程序请求不受影响，`api/server.js:1126`）。
- nginx 加 HSTS；CSP 先以 `Content-Security-Policy-Report-Only` 跑两周再强制（`deploy/pyq-headers.conf`）。
- 管理写接口单独限流（每管理员每分钟 60 次写）。

### 5.5 审计字段

`admin_logs` 现有列（`admin_id, action, target, detail, created_at`，`api/db.js:108-115`）不动，只增：

| 新列 | 说明 |
|---|---|
| `via` | `http` / `cli` / `sys`（定时任务） |
| `perm` | 本次用到的权限点 |
| `ip`、`ua` | 仅记后台成员的请求，UA 截 120 字 |
| `before`、`after` | JSON，各 ≤2KB；手机号以脱敏形式记录 |
| `ok` | 1 成功 / 0 失败（被拒的越权尝试也记） |
| `req_id` | 一次批量操作共享，便于追查 |
| `prev_hash`、`hash` | `hash = sha256(prev_hash + 本行规范化内容)`，形成链 |

- 业务写与审计写放进同一事务（`db.exec('BEGIN')` … `COMMIT`），审计写失败则整体回滚并返回 500（替换 `api/server.js:341-343` 吞错的做法）。
- CLI 所有写命令补审计：`admin_id` 沿用 `set-role` 的写法填目标用户 id（`api/admin.js:88`），`via='cli'` 区分；`admin.js audit-verify` 校验哈希链。
- 异地备份配置好之后，每天把前一天的审计行与末行哈希随备份一起外发，做到「改了库也能发现」。
- 旧动作名（`role`、`grant`、`approve`……）照旧；新动作名统一 `模块:动作`，旧页的 `AD_ACT` 中文映射只增不改。

---

## §6 数据与接口

### 6.1 新增表（`CREATE TABLE IF NOT EXISTS`，幂等）

| 表 | 用途 | 期 |
|---|---|---|
| `admin_staff` | 后台成员与角色 | 3 |
| `admin_sessions` | 后台会话、登录记录 | 3 |
| `admin_settings` | 运行时配置（无密钥） | 1 |
| `admin_templates` | 驳回 / 下架原因模板 | 1 |
| `score_claims` | 审核认领（score_id PK, by, at） | 1 |
| `copyright_claims` | 版权投诉工单（id, score_id, claimant, contact_masked, contact_enc?, material, status, deadline_at, created_at, handled_by, …） | 1 |
| `lib_meta` | 官方曲库来源与许可 | 1 |
| `featured` | 编辑精选 | 1（后台）/ 公开端随 D8 |
| `user_sanctions` | 处置记录 | 3 |
| `erase_requests` | 注销工单 | 3 |
| `daily_metrics` | 日汇总（day TEXT, key TEXT, val INTEGER, ver INTEGER, PK(day,key,ver)） | 2 |
| `first_seen` | 身份首次出现日（actor TEXT PK, day TEXT） | 2 |
| `ops_drills` | 恢复演练记录 | 0 |

`copyright_claims` 的权利人联系方式：列表只存脱敏值；完整联系方式是否落库待 D4 一并定（推荐：只存在工单邮件里，库里存脱敏值和工单号）。

### 6.2 只增列（`ALTER TABLE ADD COLUMN` + try/catch）

| 表 | 新列 | 用途 |
|---|---|---|
| `scores` | `takedown_by`, `takedown_note`, `takedown_at`, `purge_at`, `kind_ovr`, `src_kind` | 区分下架方、回收、谱种覆盖、来源（发布时从 `song.src` 解析，不改 `data`） |
| `users` | `banned_until`, `limit_until` | 封禁快速判断 |
| `reports` | `resolution`, `resolution_note` | 举报结论 |
| `redeem_codes` | `batch`, `note`, `void_at`, `void_by` | 批次与作废 |
| `admin_logs` | `via`, `perm`, `ip`, `ua`, `before`, `after`, `ok`, `req_id`, `prev_hash`, `hash` | §5.5 |

新索引：`scores(status, updated_at DESC)`、`scores(user_id, updated_at DESC)`（若无）、`scores(takedown_by)`、`reports(status, score_id)`、`admin_logs(admin_id, created_at DESC)`、`admin_logs(action, created_at DESC)`、`events(name, created_at)` 已有。

不改的：`scores.status` 枚举、`pub_*` 快照规则、`users.role` 三值语义、`entitlements` 查询路径、`events` 现有列。

### 6.3 统计怎么算

| 数据 | 方式 |
|---|---|
| 指标卡计数 | 实时 `COUNT`（走索引，≤5 条语句），缓存 60 秒 |
| 日趋势、漏斗、留存 | `daily_metrics`：进程内定时器北京时间 00:10 计算前一天；首次上线回填 events 现有全部历史；当天值按需算并缓存 60 秒；`ver` 列区分口径版本，新旧口径并列 |
| `first_seen` | 回填时取每个身份的全历史最小日；之后每晚增量更新 |
| 导入 / 导出 / 错误聚合 | 同样进 `daily_metrics`，key 形如 `imp:mxl:fail` |
| 质量门墙 | 读部署目录里的 `quality/*.json`，不入库 |
| 备份与部署 | 读状态文件，不入库 |

### 6.4 保留期与隐私

| 数据 | 保留（推荐，D6） |
|---|---|
| `events` 原始行 | 180 天；每晚删除前确认对应日的 `daily_metrics` 已生成 |
| `zero_result` 的原词 | 30 天 |
| `daily_metrics`、`first_seen` | 长期（不含个人信息以外的内容；`first_seen.actor` 随注销删除） |
| `admin_logs` | 长期（审计） |
| `admin_sessions` | 180 天 |
| `ip_quota` 明文 IP | 7 天（每晚清理，`api/db.js:22`） |
| 举报 `who` | 新记录加盐哈希 |

上线前同步改 `privacy.html`：写明保留期、错误上报、后台成员访问个人信息会留痕。

### 6.5 新增 / 改动接口

统一约定：`needAuth=true`；`requirePerm` 替代 `requireAdmin`（期 3 之前 `requirePerm` 内部等价于 `requireAdmin`，接口先按权限点写好）；列表参数 `cursor`、`limit`（默认 50，上限 200），返回 `{items, next}`；写接口全部审计；手机号一律脱敏。

| 方法 | 路径 | 权限点 | 审计 | 期 |
|---|---|---|---|---|
| GET | `/api/admin/overview`（加 `ver`、剔除口径；旧字段保留） | overview.view | — | 0/2 |
| GET | `/api/admin/metrics/daily?from&to&keys` | overview.view | — | 2 |
| GET | `/api/admin/metrics/funnel?days&by` | overview.view | — | 2 |
| GET | `/api/admin/scores?status&kind&src&owner&q&official&cursor` | content.view | — | 1 |
| GET | `/api/admin/reviews`（保留；加 `cursor` 参数，不带时行为不变） | content.view | — | 0 |
| GET | `/api/admin/scores/:id`（保留；加审核历史、举报、`kind_ovr`） | content.view | 未上架谱记 `view:score` | 0/1 |
| GET | `/api/admin/scores/:id/diff` | content.view | — | 1 |
| POST | `/api/admin/scores/:id/claim`、`/release` | content.review | 是 | 1 |
| POST | `/api/admin/scores/:id/review`（保留） | content.review | 是 | — |
| POST | `/api/admin/scores/bulk-review` `{ids≤50, act, note}` | content.review_bulk | 逐条 | 1 |
| POST | `/api/admin/scores/:id/takedown`、`/restore` | content.takedown | 是 | 1 |
| POST | `/api/admin/scores/bulk-takedown` `{ids≤50, note}` | content.takedown | 逐条 | 1 |
| PATCH | `/api/admin/scores/:id/meta` `{title,singer,author,kind_ovr}` | content.edit_meta | 改前改后 | 1 |
| DELETE | `/api/admin/scores/:id`（进回收 30 天） | content.delete △ | 是 | 1 |
| GET | `/api/admin/reports?status&cursor`（加 `status=closed`） | content.view | — | 1 |
| POST | `/api/admin/reports/:scoreId/resolve` `{resolution, note}`（旧 `/close` 保留，等价于 `invalid`） | report.handle | 是 | 1 |
| GET/POST | `/api/admin/claims`、`/api/admin/claims/:id/act` | claim.handle | 是 | 1 |
| POST | `/api/claims`（公开，带频率限制） | — | — | 1 |
| GET | `/api/admin/library` | content.view | — | 1 |
| GET/POST | `/api/admin/library/refresh?dry=1` | library.refresh △ | 是 | 1 |
| GET/POST/DELETE | `/api/admin/featured` | feature.manage | 是 | 1 |
| GET | `/api/admin/users?q&role&staff&state&cursor`（手机号整号精确） | user.view | 带手机号查询记 `view:search` | 0/3 |
| GET | `/api/admin/users/:id/detail`（保留；加曲谱列表、处置） | user.view | `view:user` | 0/3 |
| POST | `/api/admin/users/:id/phone` | user.view_phone △ | `view:phone` | 3 |
| POST | `/api/admin/users/:id/sanction`、`/lift`、`/kick` | user.sanction | 是 | 3 |
| POST | `/api/admin/users/:id/role`（保留；禁止设 admin） | user.role △ | 是 | 3 |
| POST | `/api/admin/users/:id/grant`、`/revoke`（保留；revoke 写 before） | ent.grant △ | 是 | 0/3 |
| GET/POST | `/api/admin/erase`、`/api/admin/erase/:id/exec`、`/export` | user.erase △ | 是 | 3 |
| GET/POST/DELETE | `/api/admin/staff` | staff.manage △ | 是 | 3 |
| POST | `/api/admin/session/otp`、`/api/admin/session`、DELETE `/api/admin/session` | 已登录 | 是 | 3 |
| POST | `/api/admin/codes`（加 batch、note、日上限）；POST `/api/admin/codes/void` | ops.codes | 是 | 1 |
| GET | `/api/admin/codes?batch&state&cursor&format=csv` | ops.codes | 导出记审计 | 1 |
| POST | `/api/admin/messages` | ops.message | 是 | 3 |
| GET | `/api/admin/orders?status&channel&cursor&format=csv` | trade.view | 导出记审计 | 1 |
| GET | `/api/admin/quality/import`、`/export`、`/errors`、`/zero`、`/gates` | quality.view | — | 2 |
| GET | `/api/admin/logs?admin&action&target&from&to&cursor&format=csv` | sys.audit | 导出记审计 | 0/1 |
| GET | `/api/admin/sys/health`、`/sys/backups`、`/sys/deploys` | sys.view | — | 0 |
| GET/POST | `/api/admin/sys/drills` | sys.view / sys.config △ | 是 | 0 |
| GET/PUT | `/api/admin/settings` | sys.view / sys.config △ | 是 | 1 |

所有 SQL 新增在 `api/db.js` 的 `q` 对象里；兑换码生成逻辑抽成 `db.js` 的一个函数，让 `server.js`（`:1416`）与 `admin.js`（`:140`）共用，消除两份实现。

---

## §7 分期路线

### 7.1 期 0 止血与数据安全（4.5 人日，随 v70.7）

| 项 | 约 |
|---|---|
| `/api/admin/reviews` 加 cursor 分页、已上架按 `pub_at` 排序；旧页「已上架」显示「加载更多」（这是旧页唯一的改动，修缺陷，T9 断言不受影响） | 0.5 |
| 统计卡口径（剔除软删除、官方谱、0 元赠送单）；旧字段保留、新增 `*_v2` 字段 | 0.3 |
| `/api/admin/*` 的 Content-Type 与 Origin 校验；HSTS；CSP Report-Only | 0.6 |
| 手机号搜索改整号精确匹配 | 0.2 |
| 审计与业务写同事务；CLI 写命令补审计；`admin_logs` 加 `via`、`ok`、`ip`、`ua` 列 | 0.8 |
| `backup-status.json`、`deploy-info.json`、`ops_drills` 表、只读「系统」页（先挂在旧页底部一个链接 `admin.html#sys` → 期 1 并入新外壳） | 1.2 |
| 发版前自动 DB 快照；site/ 与 api/ 保留 `.prev` 目录可回滚 | 0.6 |
| `ip_quota` 7 天清理 | 0.1 |
| 测试补齐 | 0.2（含在各项） |

**验收（可测断言）**：

- 造 61 首上架谱，翻页拿全 61 首，无重复无遗漏；旧页 T9c–T9f2 全绿。
- `text/plain` 或外域 Origin 打任一管理写接口 → 415 / 403，审计记 `ok=0`。
- `q=1380000` 搜用户不命中手机号；`q=13800001234` 精确命中。
- CLI `grant`、`gen-codes`、`seed-fix --apply`、`scan-xss --quarantine` 各执行一次，`admin_logs` 各多一行 `via='cli'`。
- 人为让审计写失败（测试钩子）→ 业务写回滚、接口 500。
- 「系统」页显示备份时间；`BACKUP_S3_*` 未配置时显示「未配置」红色，不显示任何密钥字符串（响应体 grep 不到 `KEY`、`SECRET` 的值）。

**依赖**：负责人或管理员配置 `BACKUP_S3_*` 并完成一次恢复演练（不阻塞代码上线，但概览会一直标红）。

### 7.2 期 1 新后台框架 + 内容治理（10 人日，随 v70.8，平台组并行）

| 项 | 约 |
|---|---|
| 外壳、导航、hash 路由、`core.js`（表格、分页、弹窗、SVG 图表骨架）；旧页冻结为 `admin-v1.html`，T9 改 URL | 2 |
| 全部曲谱（筛选、分页、轻字段）、下架方区分、重新上架、回收删除 | 2 |
| 审核队列：认领、批量、质量徽标（`src_kind`、危险字段）、更新审核对比、驳回模板入库 | 2 |
| 举报结论与回执；版权投诉表单、工单、台账 | 1.5 |
| 官方曲库面板（`lib_meta`、上下架、按仓库重刷）；编辑精选后台 | 1.5 |
| 兑换码批次 / 作废 / 导出；订单分页与导出；审计日志筛选与导出；预约统计 | 1 |

**验收**：越权（非管理员、普通创作者对每条新接口 403，表驱动）；XSS（标题、演唱、举报说明、投诉材料里放 `<img src=x onerror=…>` 与 `"><svg onload=…>`，新后台各页渲染后 `window.__xss` 未被设置、文本原样显示）；分页性能（scratch 库 2 万首谱、50 万行事件：任一列表首页 <50ms、翻页 <50ms，响应体不含 `data` 字段）；批量 50 条在一个事务里，失败一条整体回滚；审计逐条可查；官方谱平台下架后重启服务不复活。

### 7.3 期 2 量尺：看板与质量（9 人日，随 v70.9）

| 项 | 约 |
|---|---|
| 口径修正（北极星、留存、建谱人数），`ver` 并列 | 1.5 |
| `daily_metrics`、`first_seen`、回填、夜间任务、events 180 天清理 | 2 |
| 概览看板（指标卡、趋势、漏斗、口径弹窗、待办） | 2 |
| 编辑器埋点两处（`import_done` 分项、`import_fail`、`print_done`、`export_mtab`）+ 白名单 —— 由互通组随版合入，跑 `tv_matrix` 与导入专项套件 | 1 |
| 质量模块：导入健康、导出量、零结果词榜、质量门墙（CI 产出 `quality/*.json` + deploy 同步） | 2 |
| `js_error`、`slow_op` + 隐私政策更新 | 0.5 |

**验收**：用期 2 调研里的 4 个探针场景做回归（同一访客两次建吉他谱人数 =1；30 天前首访的老访客不进 20 天前队列；`print_dialog:viewer` 不计北极星；关键转化事件在看板可见）；按北京时间切日（23:59 与 00:01 的事件分属两天）；50 万行事件下概览接口 <200ms；`js_error` meta 中不含谱标题等任何用户文本（断言 meta 只匹配白名单格式正则）。

### 7.4 期 3 权限与合规（10 人日，随 v71.0–v71.1）

| 项 | 约 |
|---|---|
| `PERMS` 常量、`requirePerm`、`admin_staff`、`/api/me` 加 `staff`、前端按权限显隐；后台成员页 | 2.5 |
| 后台会话（短信、8 小时、30 分钟空闲）、高危再验证、登录记录、踢下线；kcadmin 接入 | 2.5 |
| 审计哈希链、`before` / `after`、`audit-verify`、随备份外发 | 1.5 |
| 用户处置（封禁、限制、强制下线）、看完整手机号 | 1.5 |
| 注销工单、执行、个人信息导出；单用户站内信 | 2 |

**验收**：权限矩阵 5 角色 × 全部接口表驱动越权测试（期望值从 `PERMS` 生成，再由一份手写的矩阵快照对拍，防止常量被误改）；无后台会话 / 会话过期 / 空闲超时 / 被踢 → 401；高危操作未再验证 → 403；任何网页路径都无法得到超管（尝试 `role=admin` → 403）；改一行审计后 `audit-verify` 报错并指出行号；注销后该用户在所有接口与公开页不出现手机号与昵称，`events.user_id` 为空，订单保留；封禁后旧 cookie 立即 401。

### 7.5 期 4（待拍板）

订单对账与退款、创作者分成、价目后台化、公告定向与定时、站外通知渠道。拍板后另出规格。

### 7.6 与基石路线的排期关系（推荐，D1）

| 基石版本 | 主线 / 版面组 / 互通组 | 后台（平台组 1 人） |
|---|---|---|
| v70.7 版面①确定性 | 版面组主导 | **期 0**（服务端、部署脚本；不碰 render） |
| v70.8 第二批记谱字段 a | 主线；互通组做 MIDI 连音 | **期 1**（site/、api/） |
| v70.9 版面②竖向排版 | 版面组 | **期 2**；编辑器埋点随互通组合入 |
| v71.0 独立圆滑线 / v71.1 第二批字段 b | 主线 | **期 3** |
| 基石达标后 | AI 方向逐项拍板 | 期 4 视拍板 |

原则：后台各期只在所在版本「发版窗口」合入，与主线共用一次部署；后台改动不单独递增 `APP_VER`（版本角标属于编辑器），记录写在 `PROJECT.md` 与提交信息；对外更新日志只在涉及用户可见的变化时（版权投诉表单、隐私政策、精选徽标）写一条。人手只有一条线时，**期 0 照做，期 1–3 顺延到 v71.1 之后**——期 0 里的数据安全与越权修补不应等。

### 7.7 风险

| 风险 | 缓解 |
|---|---|
| 挤占主线人力 | 平台组独立；只改 site/、api/、deploy/；编辑器两处埋点随互通组 |
| 短信二次验证把管理员锁在门外 | `ADMIN_STEPUP` 开关；CLI 永远可用；上线前核对所有管理员已绑手机 |
| 管理员元数据编辑绕过审核 | 只改元数据快照列，不碰 `data` / `pub_data`；草稿列仅在未改动时同步；全程审计 |
| 汇总任务阻塞单进程 API | 分批（每批 5 万行）+ `setImmediate` 让出；夜间运行；回填一次性用 CLI 跑 |
| 口径变更误导决策 | 新旧并列 4 周；切换日在趋势图画线；PROJECT.md 记口径变更 |
| 官方谱被后台删后又被补种 | 依赖 `seed_log` 判定，加专项测试 |
| 旧页行为漂移 | 冻结为 `admin-v1.html`，T9 原样断言 |

---

## §8 测试与验收

### 8.1 套件

| 套件 | 内容 | 期 |
|---|---|---|
| `muse-tab/tests/tv_site.js` T9c–T9f2 | 只改 URL 指向 `admin-v1.html`，断言不变（旧页零差异） | 1 |
| `muse-tab/tests/tv_admin.js`（新，Playwright，`CHROMIUM_PATH`） | 新外壳门卫、导航、各模块首屏、分页翻页、弹窗表单（无 `prompt` / `confirm`：页面里 `window.prompt` 被替换成抛错的桩）、空态文案、手机宽度 390px 无横向滚动；沿用 `until()` 等待写法（`tv_site.js:396`） | 1 起 |
| `muse-tab/tests/tv_admin_xss.js`（新） | 各列表与详情用恶意标题、说明、昵称渲染，断言不执行、原样显示 | 1 |
| `muse-tab/tests/tv_admin_dash.js`（新） | 看板：SVG 折线点数等于天数、坐标单调（几何断言，不看截图）；口径弹窗；新旧口径切换 | 2 |
| `api/test.sh`（扩） | 端到端：每条新接口的正常路径、越权 403、脱敏（响应体不含连续 11 位数字，`user.view_phone` 二次验证后的那一次除外）、分页无重无漏、批量事务、审计行数 | 0 起 |
| `api/admin.test.js`（新，node:test） | `PERMS` 矩阵表驱动越权；审计同事务与哈希链；CLI 审计；`daily_metrics` 口径（4 个探针场景）；保留期清理不删未汇总的日子；注销匿名化 | 0 起 |
| `api/db.test.js`（扩） | 迁移幂等（新库与老库各跑两次）；新索引存在；列表查询走索引（`EXPLAIN QUERY PLAN` 断言不出现全表扫 `SCAN scores`） | 0 起 |
| 编辑器（期 2 埋点） | `node deploy/check-syntax.js muse-tab/index.html`；`tv_matrix.js`；导入相关专项套件（tv_mxlsrc 等）；断言新 meta 格式与 ≤120 字 | 2 |
| 措辞 | 后台不受 `check-wording` 字数预算约束；编辑器若有文案改动照常跑 `node deploy/check-wording.js` 与 `tv_textbudget` | — |

### 8.2 越权用例生成

`api/admin.test.js` 读取 `PERMS`，对 5 个角色 + 普通用户 + 创作者 + 未登录共 8 种身份 × 全部 `/api/admin/*` 路由生成请求：期望 403 的必须 403 且审计记 `ok=0`；期望放行的必须不是 403。另有一份手写矩阵快照 `api/perms_ref.json` 与 `PERMS` 对拍，矩阵变更必须同时改两处并在提交里说明。

### 8.3 性能基线

scratch 库：2 万首谱（含 `data` 大字段与缩图 BLOB）、5 千用户、50 万行事件。断言：列表首页与翻页 <50ms；概览 <200ms；夜间汇总单日 <2s；汇总期间并发的公开接口 p95 不超过平时 2 倍。

### 8.4 发版流程

沿用 CLAUDE.md 流水线：语法闸、相关套件、PROJECT.md、中文提交、推送后 CI 全量。后台改动的截图验证 2–3 张（新后台首页、审核队列、手机宽度）。

---

## §9 不做 / 暂缓

| 项 | 处理 | 理由 |
|---|---|---|
| 支付接入、退款、对账自动化、价目后台、创作者分成 | 待拍板（D10） | CLAUDE.md：支付需负责人拍板；已支付 0 单 |
| AI 审核（自动判定侵权、自动打分） | 不做 | AI 方向在基石达标后逐项拍板；审核只显示质量门的确定性结果 |
| 复杂 BI（自定义报表、拖拽维度、数仓） | 不做 | 单库单进程；只做固定看板与 CSV 导出 |
| 举报累计自动下架 | 不做 | 易被恶意利用 |
| 后台直传官方曲库 | 不做 | 入库只走 `build-library.js` 质量门 |
| 用途专题运营、首页专题位 | 不做 | 基石方案 §5 |
| 在线编辑搜索词表 | 暂缓 | 改词表要过 `kindname.test` 金表；先给零结果词榜 |
| 敏感词库 / 内容安全接口 | 暂缓 | 现无机制；若小程序审核要求，随小程序拍板 |
| 公告定向、定时、站外推送（短信、订阅消息） | 期 4 | 运营类，排最后 |
| 课程工作台改造 | 不做 | 课程 D 段挂起 |
| 多实例、读写分离、换 PostgreSQL | 不做 | SQL 已是可移植子集，等规模需要再议 |
| 引入前端框架或打包器 | 不做 | CLAUDE.md 硬约束 |

---

## §10 待拍板清单

| # | 问题 | 选项 | 推荐 | 影响 |
|---|---|---|---|---|
| D1 | 后台升级的排期位置 | A. 期 0 随 v70.7，期 1–3 平台组 1 人并行；B. 期 0 随 v70.7，其余顺延到 v71.1 之后；C. 全部顺延 | **A**；人手不够时选 B。期 0 不建议顺延 | A 约 33 人日的平台组投入，不占主线；C 会让越权与 CSRF 缺口继续开着 |
| D2 | 网页能否任命超管 | A. 网页只能任命非超管角色，超管只能 CLI；B. 维持现状（网页可任命 admin）；C. 网页可任命超管但需两名超管确认 | **A** | 与「HTTP 无自助提权」底线一致；现有 admin 不受影响；负责人要新增超管时需登录服务器执行一条命令 |
| D3 | 后台二次验证 | A. 强制短信，8 小时 + 30 分钟空闲；B. 只对高危操作二次验证；C. 不做 | **A** | 每次进后台多一条短信（成本极低）；没绑手机的管理员需先绑定 |
| D4 | 版权投诉通道 | A. 期 1 开公开表单 + 工单 + 24 小时初步处置 + 反通知；B. 仍只留邮箱，后台只做台账；C. 暂不做 | **A**；条款措辞请负责人定，完整联系方式只存邮件不落库 | 小程序 UGC 合规与平台责任；不涉及「版权方授权库」这类版权策略 |
| D5 | 北极星口径 | A. 新口径（编辑器内成品，剔除看谱页打印与取消打印，加 MusicXML / MIDI 导出，`arrange_done` 单列）；B. 维持现口径；C. 只剔除看谱页打印 | **A**，新旧并列 4 周 | 数字会变小；v68.2 以来的历史对比要看口径切换线 |
| D6 | 数据保留期 | 原始事件 90 / **180** / 365 天；零结果原词 **30** / 90 天 | **180 天 / 30 天** | 需改隐私政策；超期只剩日汇总，不能再回溯单人轨迹 |
| D7 | 注销后已上架的谱 | A. 一并下架删除；B. 默认删除，作者可选保留为匿名公开谱；C. 一律匿名保留 | **B** | 涉及作者意愿与谱库完整性；同时决定是否在个人中心做自助注销入口（推荐做，随期 3） |
| D8 | 编辑精选 | A. 后台标记 + 谱库「精选」排序与徽标；B. 再加首页精选位；C. 不做 | **A** | 以出版质量为口径；首页位置牵涉首页设计，另议 |
| D9 | 告警渠道 | A. 后台红条 + 可选 webhook（地址放 api.env）；B. 只有后台红条；C. 短信告警 | **A** | 需负责人提供一个群机器人地址或邮箱；地址不进仓库 |
| D10 | 交易功能 | A. 暂不开工，只修计数口径并做只读对账框架；B. 开工对账与退款；C. 连同价目后台与分成一起做 | **A** | 已支付 0 单，开工收益低；支付属于需拍板范围 |

默认按推荐执行（有异议请指出，不单列拍板）：旧页冻结为 `admin-v1.html`，期 3 后改为跳转；图表纯 SVG 自绘；兑换码下拉不再默认列出 `pack_kaobian`（接口仍接受）；SLA 默认值（新发布 24 小时、更新审核 48 小时、举报 48 小时）；后台改动不单独递增 `APP_VER`。
