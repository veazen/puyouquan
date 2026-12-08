# 平台管理中心升级方案（定稿，2026-12-02）

> 状态：**定稿，待负责人拍板**（§0.4 与 §10）。只出方案，未改代码。
> 依据：现有管理中心截图（页头、四张统计卡、五行文字统计、九个页签）；四路只读调研（管理页现状、数据与指标、内容与运营、权限安全与数据）；三路审核（安全、运营、工程，逐条核实与处理见 §11）；`CLAUDE.md`「战略优先级」；`docs/plan-2026-11-foundation.md`（下称「基石方案」）。
> 证据一律写成 `文件:行号`，行号以 2026-12-02 的开发分支（APP_VER = v70.6，`muse-tab/index.html:52255`）为准。
> 修订要点（相对初稿）：① 修掉「后台 cookie 只发 www → 审核预览断掉」的阻断问题，改为「后台接口只在 www 暴露 + 审核预览一次性令牌」；② 审计改为可重入事务 + 系统账号 + 锁等待，哈希链暂缓；③ 期 3 瘦身为「超管 + 审核员」与高危操作再验证；④ 取消「后台直接改元数据」，改为「退回作者修改」；⑤ 新增反馈 / 申诉收件箱、预览内审核操作条、谱库消费漏斗；⑥ 指标小修、越权与链接校验等安全修补提前到期 0；⑦ 新后台先挂 `/admin/`，旧页原样运行到切换日；⑧ 工作量由 33 人日改为约 42 人日（另留 10% 缓冲）。

---

## §0 一页摘要

### 0.1 目标

把现在的「审核 + 少量运营」控制台，升级成能撑住规模的**专业曲谱平台后台**，按下面的顺序：

1. **先止血**：已知的越权、跨子域、链接校验、审计丢失、备份明文、统计错数，在期 0 一次修掉。
2. **再服务基石**：内容审核与治理闭环（含作者申诉、用户反馈、版权投诉）；导入导出健康度与 CI 质量门在后台看得见；数据安全（备份、恢复演练、审计）可核查。
3. **然后才是治理与合规**：按接口声明权限点，先只设「超管 + 审核员」两个角色；高危操作短信再验证；用户处置与注销流程。
4. **运营与交易只补「可查、可追溯」**：支付、退款、分成、兑换码批次等一律待拍板或暂缓。

按现在的规模（用户 129、已上架 55、待审 0、已支付 0）**不做重型设施**：不做多角色矩阵、认领锁、SLA 考核、审计哈希链外发、大型 BI、AI 审核；不改编辑器数据形态。

### 0.2 范围

- 改动面：新后台 `muse-tab/site/admin/`（`index.html` 外壳 + 模块脚本，仍然无构建）；旧页 `muse-tab/site/admin.html` 只修缺陷、原样运行到切换日（§2.4）；`api/server.js`（新增 `/api/admin/*` 与少量公开接口）；`api/db.js`（只增表、只增列，加可重入事务封装）；`api/admin.js`（CLI 补审计）；`deploy/`（nginx 收口、备份加密与状态、部署记录、质量产物）。
- 编辑器 `muse-tab/index.html` 三处小改，跟随主线版本：审核预览改用一次性令牌并加操作条（期 0 / 期 1）；导入事件补 skip 分项短码与失败事件（期 2，随互通组）。不动 song 字段，不动 `musetab-*` 键。
- 课程工作台 `kcadmin.html` 原样保留，只从新导航链过去（课程 D 段继续挂起，基石方案 §5）。

### 0.3 分期（共 5 段，前 4 段约 42 人日，另留 10% 缓冲；期 4 待拍板）

| 期 | 名称 | 交付 | 约 | 推荐排期（D1） |
|---|---|---|---|---|
| **期 0** | 止血与数据安全 | 后台接口只在 www 暴露 + Host / Origin / Content-Type 校验；审核预览改一次性令牌；禁止网页任命或降级管理员；站内链接校验修补；手机号整号搜索；可重入事务 + 锁等待 + 系统账号，审计与业务同事务，CLI 全部写审计；异地备份公钥加密；系统状态接口；发版前 DB 快照与 site/api 留上一版；「已上架只显示 50 首」等显性缺陷；三处统计口径小修 | 7 人日 | 随 **v70.7** 发版窗口（服务端与部署，不碰 render） |
| **期 1a** | 新后台外壳 + 内容 | `/admin/` 外壳与通用组件；「全部曲谱」（含谱种筛选，靠新缓存列）；审核队列（缩图、等待时长、来源与危险字段徽标、更新对比、驳回模板、预览内「通过 / 驳回 / 下一条」）；平台下架与作者下架分开、平台下架后重提标记；批量驳回 / 下架；私有草稿查看留痕；公告预览与二次确认 | 7.5 人日 | 期 0 之后，与主线错开 |
| **期 1b** | 工单与曲库 | 统一工单收件箱（用户反馈 / 作者申诉 / 版权投诉，回复走站内信）；举报结论与回执；官方曲库面板（来源许可、上下架、按仓库重刷）；编辑精选后台（随 D10）；审计日志筛选与导出；订单分页 | 7.5 人日 | 接期 1a |
| **期 2** | 量尺：看板与质量 | 口径版本化；`daily_metrics` 夜间汇总（新旧口径都落表）；概览看板（制谱漏斗 + 谱库漏斗 + 专项观察三行）；质量模块（导入健康、导出量、零结果词榜、CI 质量门墙）；前端错误；events 保留期 | 10.5 人日 | 编辑器埋点随互通组版本 |
| **期 3** | 权限与合规 | 权限点常量与 `requirePerm`；「超管 + 审核员」两个角色；高危操作短信再验证（独立配额）；用户处置（封禁、限制发布、强制下线）；注销工单（全表清单、本人核验）与个人信息导出；新后台转正（`admin.html` 切到新版） | 9.5 人日 | 接期 2 |
| 期 4 | 运营与交易（待拍板） | 订单对账与退款、创作者分成、价目后台化；公告定向与定时；兑换码批次与作废；更多后台角色 | 视拍板 | 基石达标后再议 |

### 0.4 需要负责人拍板的事（推荐项已标出，详情见 §10）

| # | 问题 | 推荐 |
|---|---|---|
| D1 | 后台升级排在基石主线的什么位置 | **推荐 B**：期 0 随 v70.7 做；期 1–3 顺延到 v71.1 之后。若愿意新增 1 名人手或代理专做后台，可选 A（期 1–3 与主线并行） |
| D2 | 后台登录要不要强制短信 | **推荐 B**：现在只对高危操作做短信再验证（独立配额）；后台成员超过 3 人或开放外部审核员时再升级为「进后台即验证」 |
| D3 | 反馈 / 申诉 / 版权投诉收件箱 | **推荐**：期 1b 开一张通用工单表；版权投诉开公开表单，登录用户可在个人中心提交反馈与申诉；回复走站内信 |
| D4 | 平台下架后作者能否自己重发 | **推荐**：可以，重发进待审并标「平台下架后重提」、附原下架原因；只有版权投诉成立的谱锁定 |
| D5 | 北极星口径改不改 | **推荐**：改为「编辑器内产出成品」，剔除看谱页打印；期 0 起新旧并列显示，4 周后以新口径为主 |
| D6 | 原始事件保留多久 | **推荐**：180 天，之后只留日汇总；搜索零结果原词 30 天 |
| D7 | 用户注销后已上架的谱怎么办 | **推荐**：默认一并下架删除；作者勾选「保留为匿名公开谱」时才保留 |
| D8 | 要不要在个人中心做自助注销入口 | **推荐**：做（随期 3），带 15 天冷静期与绑定手机验证码核验 |
| D9 | 条款与隐私政策的措辞改动 | **推荐**：期 1b 前由负责人定稿一版，集中写版权投诉与反通知规则、事件保留期、错误上报、备份留存 30 天、后台访问留痕 |
| D10 | 是否开放「编辑精选」 | **推荐**：先做后台标记 + 谱库「精选」排序与徽标；首页位置另议 |
| D11 | 告警推送渠道 | **推荐**：后台首页红条 + 一个可选的 webhook，地址放 `/etc/puyouquan/api.env` |
| D12 | 交易：对账、退款、分成、价目后台 | **推荐**：暂不开工；期 0 只修「已支付订单」计数口径 |

### 0.5 需要负责人或管理员动手（不是拍板）

1. 配置 `BACKUP_S3_*` 并补做一次恢复演练（基石「数据安全」验收口径，`docs/plan-2026-11-foundation.md:48`）。
2. 期 0 上线前在本机生成一对备份加密密钥：公钥放服务器 `api.env`，**私钥离线保管**（不进服务器、不进仓库、不发对话），恢复演练时现场使用。
3. 期 3 上线前确认所有管理员账号都绑定了手机号。

---

## §1 现状盘点

总体判断：`admin.html` 413 行，从 v60.88 起从 `me.html` 独立出来。后端有 23 条 `/api/admin/*` 路由（`api/server.js:1278-1514`），每条都调用 `requireAdmin`（`api/server.js:340`），HTTP 写操作都写审计，测试覆盖也不错（`muse-tab/tests/tv_site.js:354-465`、`api/test.sh:68-202`）。缺的是**规模化能力**与几处**安全底子**：所有列表都写死 LIMIT，没有分页、筛选和批量；只有一个全权 admin，且网页能任命新 admin；`/api` 在四个域名上都能访问；数据只有一段 7 日纯文本；运维和质量检查只能 SSH 用 CLI 做（`api/admin.js:7-27`）。

### 1.1 截图里的各块

| 区块 | 现状 | 证据 | 说明 |
|---|---|---|---|
| 页头「平台管理中心 · 管理员」与门卫 | 已有 | `muse-tab/site/admin.html:83-89`；入口 `muse-tab/site/me.html:262`（相对路径） | 前端先调 `/api/me`，`role!=='admin'` 时提示；服务端逐路由二次鉴权 |
| 统计卡「用户 129」 | **有缺陷** | `api/db.js:426`；`users.deleted_at` 见 `api/db.js:146` | 把软删除的小程序占位号也算进去了 |
| 统计卡「曲谱 135」 | **有缺陷** | `api/db.js:428` | 含官方公版谱和私有草稿，不是 UGC 量 |
| 统计卡「待审核 0」 | 已有 | `api/server.js:1278-1290` | 含更新审核；接口还返回了 `scoreStatus`、`reserves`，前端没展示 |
| 统计卡「已支付订单 0」 | **有缺陷** | `api/db.js:440`；`api/admin.js:131` | CLI `grant` 写 0 元 paid 订单，计数被算多 |
| 「近 7 日事件」 | **有缺陷** | `muse-tab/site/admin.html:110`（`slice(0,8)`） | 只显示次数前 8 名，注册、登录、发布、导入、导出被挤掉 |
| 「北极星」 | **有缺陷** | `api/server.js:88`（`EVENT_DONE` 含 `print_dialog`）；`muse-tab/index.html:49027` | `print_dialog` 在 beforeprint 记，取消打印也算；看谱页（meta=`viewer`）打印别人的谱也算 |
| 「D1 / D7 留存」 | **有缺陷** | `api/server.js:749-767` | 首日取 21 天窗口最早一天；UTC 切日；当天未观察完整就进分母；21 天事件全量读进内存 |
| 「界面」行 | 部分 | `api/server.js:773-780` | 口径正确，是 v68.2 拍板 2 的校准依据；只有 7 日一个时点 |
| 「新建谱」行 | **有缺陷** | `api/server.js:783-794`（`:790` 逐段 `o[v].u += r.u`） | 人数是不同 meta 组去重人数直接相加，同一访客两次建吉他谱记 2 人；是分类升级拍板 10 的依据 |
| 「谱库筛选」行 | 已有 | `api/server.js:795` | 口径可靠，只列前 60 条原始 meta |
| 整块文字统计的呈现 | 部分 | `muse-tab/site/admin.html:107-132` | 没有趋势、图、时间范围、导出；每次打开现场全量计算 |

### 1.2 九个页签

| 页签 | 现状 | 证据 | 主要问题 |
|---|---|---|---|
| 待审核 | 已有 | `admin.html:158-206`；`api/server.js:1348-1381` | 预览在 zhipu 新标签页（`admin.html:171`），通过 / 驳回要切回后台；LIMIT 50；没有缩图、来源、质量信息；更新审核没有对比 |
| 已上架 | **有缺陷** | `api/server.js:1330`（`reviewList.all(st,50)`） | **写死 50 条**，线上 55 首，至少 5 首看不到也下架不了；按 `updated_at` 排序 |
| 举报 | 部分 | `admin.html:209-231`；`api/db.js:139-144` | 只显示最新一条理由；关闭不记结论、不通知举报人；`prompt()` 填原因 |
| 用户 | 部分 | `admin.html:234-290`；`api/server.js:1291-1325` | LIMIT 50；`prompt()` 发撤权益；**手机号片段 LIKE 搜索可逐位猜号**（`api/server.js:1294`）；**网页可把任何人设成 admin，也可降级其他 admin**（`api/server.js:1297-1305`，只拦了「取消自己」） |
| 课程 | 已有（非核心） | `admin.html:296-309` → `kcadmin.html` | 维持现状 |
| 兑换码 | 部分 | `admin.html:311-344`；`api/server.js:1410-1432` | 没有批次、作废；下拉里有 `pack_kaobian`（`admin.html:316`） |
| 公告 | 已有 | `api/server.js:1384-1392` | 一点即发全站，没有预览和确认；`SITE_LINK`（`api/server.js:355`）放行 `//evil.com/x` 与 `/\evil.com`（探针复现） |
| 订单 | 部分 | `admin.html:384-393`；`api/server.js:1433-1441` | 只读 50 条 |
| 审计日志 | 部分 | `admin.html:396-409`；`api/server.js:341-343`；表 `api/db.js:108-115` | 固定 50 条；写入失败被吞掉；与业务写不同事务；CLI 只有 `set-role` 写审计（`api/admin.js:88`） |

### 1.3 页面之外的缺口

| 方面 | 现状 | 证据 |
|---|---|---|
| 域名拓扑 | `/api/` 被每个 vhost include，apex、www、zhipu、puku 四个域都能调管理接口；`site/` 同时由 www（含 apex）和 puku 提供，`admin.html`、`kcadmin.html` 在 puku 也能打开 | `deploy/pyq-api.conf:4-12`；`deploy/nginx-puyouquan.conf:16`、`:33`、`:58` |
| 会话 | 30 天 JWT cookie，`SameSite=Lax`，`Domain=.puyouquan.com`；无二次验证、空闲超时 | `api/server.js:122-141` |
| CSRF | `readBody` 不查 Content-Type、Origin；外域 Origin + `text/plain` 打 `/api/admin/broadcast` 返回 200（探针） | `api/server.js:164` |
| 安全头 | 有 XFO、nosniff、Referrer-Policy；全仓没有 CSP、HSTS；后台 `esc` 不转义单引号 | `deploy/pyq-headers.conf:4-6`；`admin.html:61` |
| 事务与并发 | `db.js` 有 5 个函数各自 `BEGIN`，外层再包会报「cannot start a transaction within a transaction」；没有锁等待，CLI 与 API 两进程同时写，另一方立即「database is locked」（探针） | `api/db.js:455`、`477`、`503`、`519`、`534`；`api/db.js:9` |
| 审计外键 | `admin_logs.admin_id` 是 NOT NULL 外键，CLI 无目标用户的命令写不进去 | `api/db.js:11`、`110` |
| 短信配额 | 每号每日 5 条，`otp` 表按手机号一行 | `api/server.js:858-864`；`api/db.js:18-21` |
| 备份 | 本地每日 VACUUM INTO 快照；异地上传**明文**；`BACKUP_S3_*` 未配置；演练未补 | `api/db-backup.js:16-17`、`44-50`；`docs/runbook-restore-drill.md:158-174` |
| 回滚 | 只有编辑器 `index.html` 有 `.prev`；site/、api/ 用 `rsync --delete`；发版前不做 DB 快照 | `deploy/publish.sh:18-24`；`.github/workflows/deploy.yml:279` |
| 用户反馈通道 | 只有 support@ 邮件；站内信单向（用户端只有读与标已读两条路由） | `muse-tab/site/privacy.html:54`；`api/server.js:1018-1024` |
| 健康与告警 | `/api/health` 不探库；500 只进 journal | `api/server.js:850`、`1784` |
| 质量与互通 | 导入只上报 `kind + beatErrors`；基石 §1.1 七项后台零可见 | `muse-tab/index.html:49300`、`42127` |
| 隐私 | 事件无保留期；注销只能写邮件；`ip_quota` 明文 IP 不清理 | `muse-tab/site/privacy.html:42`；`api/db.js:22` |

---

## §2 设计原则

### 2.1 与基石路线的关系

- **平台层排在基石欠账之后**（CLAUDE.md「战略优先级」；基石方案 §5）。后台只做两类：**直接服务基石的**（审核效率、质量门看板、导入导出健康度、数据安全），和**不做就有安全或合规事故的**（越权、跨子域、CSRF、手机号泄露、版权投诉、注销）。
- **量尺先于修补**：错数先修（期 0），再画趋势（期 2）；口径变更新旧并列，写进 `PROJECT.md`。
- **出版级口径**：谱库里展示的标题与印出来的谱面同源（都来自审核通过的快照），后台不提供绕开作者与审核去改元数据的路径（§4.3）。
- **按规模设计**：现在 129 个用户、0 单支付。权限点逐接口写好以便将来扩角色，但角色先只开两个；能用列表排序解决的不做锁与考核。
- **教育用途只是标签**：`intent` 只作筛选与可选分群，不进后台首屏，不做专题运营模块。

### 2.2 安全与数据

| 原则 | 落地 |
|---|---|
| 后台只在一个域 | `/api/admin/` 只在 www 的 vhost 暴露，服务端再校验 `Host`；`admin.html`、`/admin/`、`kcadmin.html` 在 apex、zhipu、puku 一律 301 到 www（§5.1） |
| 最小权限 | 每条管理接口声明一个权限点，`requirePerm(u, 'content.review')`；`users.role='admin'` 继续代表全权；新角色放新表 |
| HTTP 不能任命或降级管理员 | 期 0 起网页只能在 user / creator 间改角色；admin 的任免只走 CLI（与 `api/server.js:336-338` 注释里的底线一致） |
| 所有写操作留审计 | 审计与业务写同一事务（可重入封装，§5.5）；CLI 与定时任务以系统账号写，另记执行人 |
| 个人信息默认脱敏 | 手机号一律 `138****1234`（`PHONE_RE`，`api/server.js:94`）；搜索只接受完整 11 位；私有草稿只对审核权限开放且需填原因 |
| 凭据不进仓库与页面 | 密钥只在 `/etc/puyouquan/api.env`；系统页只显示「已配置 / 未配置」 |
| 数据红线 | 表和列只增不改名；新列一律可空或带 DEFAULT（旧代码回滚后照样能插入）；不改 `scores.status` 枚举；后台不改写 `data` / `pub_data`；`lib-` 前缀留给官方；`seed_log` 判定保持（`api/db.js:630-656`） |

### 2.3 单机 SQLite、无构建下怎么组织

- **数据库**：node:sqlite 单库（WAL）。两点基础改造先于一切后台功能（期 0）：
  1. **锁等待**：API 与 CLI 都用 `new DatabaseSync(path, { timeout: 5000 })`（服务器 Node v24 支持；`api/db.js:9` 现在没有）。
  2. **可重入事务** `tx(fn)`：最外层 `BEGIN IMMEDIATE`，嵌套时用 `SAVEPOINT` / `RELEASE`，失败回滚到对应层。`db.js` 现有 5 个自开事务的函数（`redeemApply`、`fulfillOrder`、`mergeUserInto`、`deleteScoreCascade`、`retractBroadcast`）与 `seedLibrary` 的局部 `tx`（`api/db.js:645`）全部改走它，行为不变。
- **统计**：不在请求里现场全量算。`daily_metrics` 由 API 进程内定时器在北京时间 00:10 计算前一天，启动时补算漏掉的日子；新旧口径都落表；概览接口不再调用现场计算（§6.3）。
- **列表**：只选轻字段（绝不选 `data`、`pub_data`、`pub_thumb`），keyset 分页（`?cursor=<时间>:<id>&limit=50`，上限 200）。谱种筛选读新增的缓存列 `kind_pz` / `kind_sub`（保存与发布时用 `PQ_KIND` 算一次，存量分批回填，不放启动迁移），不解析 `data`（`api/db.js:269` 注释说明 SQL 里现在没有谱种列）。
- **前端拆分**：新后台放 `muse-tab/site/admin/`，`index.html` 是薄外壳（门卫、左侧导航、hash 路由），模块用普通 `<script src>` 引入，**不引入打包器**；页面无内联脚本，强制 CSP。

  | 文件 | 内容 |
  |---|---|
  | `admin/core.js` | `api()`、hash 路由、权限可见性、通用表格、keyset 分页器、弹窗与表单（替代 `prompt()` / `confirm()`）、`esc()`（含单引号）、脱敏显示、CSV 生成（防公式注入）、SVG 小图表 |
  | `admin/m-overview.js` `m-content.js` `m-tickets.js` `m-library.js` `m-users.js` `m-ops.js` `m-quality.js` `m-system.js` | 各模块，每个约 200–400 行 |

  样式沿用 `pyq.css` 的 token 与 `.ad-*` 类。**缓存**：`deploy/publish.sh:12-13` 现在只给 `pyq.css`、`pyq.js` 加 `?v=`，期 1a 把同一条 sed 规则扩到 `admin/*.js`，另给 `/admin/` 加 `Cache-Control: no-cache`。
- **图表纯 SVG 自绘**：折线、柱状、迷你趋势线、漏斗条四种，约 150 行；不引 CDN（与强制 CSP 一致）。

### 2.4 与旧管理页和现有测试的兼容

- **新后台先挂 `/admin/`，旧页 `admin.html` 原样运行到切换日**。旧页在期 0 只修缺陷（已上架「加载更多」、统计卡新口径字段、系统状态一行文字），不做别的改动。旧页页头加一条「新后台（试用）」链接。
- 现在打开 `admin.html` 的测试共 5 个套件：`tv_site.js`（T9c–T9f2 `:356`、`:458`；T22 `:1401`；T13 `:1437`）、`tv_uicmd.js:302`、`tv_a4.js:204`、`tv_pubsnap.js:73`、`tv_libpz.js:625`。期 0–2 它们不用改（期 0 的缺陷修补不动它们断言的 DOM），新后台另起 `tv_admin*.js`。
- **切换日**（期 3 末，新后台稳定两周后）：`admin.html` 换成新外壳，旧页存为 `admin-v1.html`（冻结切换前最后一版），上面 5 个套件的 URL 一次改完、断言不改；`me.html:262` 的入口不变。
- 旧页依赖的接口**响应形状只增字段不删**。`/api/admin/reviews` 不带新参数时行为不变；排序改动走新参数 `sort=pub_at`，分页走新参数 `cursor`。
- 编辑器两套外壳不受影响；后台不受 `check-wording` 字数预算约束，沿用中文、短句、不写模型标识的约定。

---

## §3 信息架构

左侧导航 8 个模块（手机上收成顶部下拉），按权限显示。

```
概览 ─ 看板 · 专项观察
内容 ─ 审核队列 · 全部曲谱 · 举报
工单 ─ 收件箱（反馈 · 申诉 · 版权投诉）
曲库 ─ 官方曲库 · 编辑精选
用户 ─ 用户列表 · 处置记录 · 注销工单 · 后台成员
运营 ─ 公告 · 兑换码 · 课程（→ kcadmin.html）· 预约
质量 ─ 导入健康 · 导出量 · 质量门墙 · 前端错误 · 搜索零结果
系统 ─ 审计日志 · 备份与演练 · 版本与部署 · 健康 · 开关
```

订单（只读）放在「用户」详情与「系统」下的一个只读列表里，不单设「交易」模块，直到 D12 拍板。

| 模块 / 页面 | 列表字段 | 筛选 | 详情 | 单条操作 | 批量操作 | 空态 |
|---|---|---|---|---|---|---|
| 概览 · 看板 | 指标卡 6 张、趋势 4 张、制谱漏斗、谱库漏斗、待办 | 7 / 30 / 90 天；口径版本切换 | 指标卡点开看口径定义 | 导出 CSV（日汇总） | — | 「还没有汇总数据，首次汇总在今晚 00:10」 |
| 概览 · 专项观察 | 「界面」「新建谱」「谱库筛选」三行（保留现有内容，人数口径修正） | 7 / 30 天 | — | — | — | — |
| 内容 · 审核队列 | 缩图、标题、作者、谱种、来源、类型（新发布 / 更新 / 平台下架后重提）、提交时间、等待时长、质量徽标 | 类型、谱种、来源、关键词 | 预览（带操作条）；更新审核的元数据与数量对比；重提时显示原下架原因 | 通过、驳回（模板 + 必填）、退回作者修改 | 批量驳回（同一原因，≤50） | 「队列已清空」 |
| 内容 · 全部曲谱 | 标题、演唱、作者、状态、下架方、谱种、来源、上架时间、浏览、收藏、举报数 | 状态（含已驳回、平台下架）、谱种、来源、作者、关键词、官方 / 用户 | 审核与处置历史、举报列表 | 下架、重新上架、改谱种标签、加精选、退回作者修改、删除（进回收 30 天） | 批量下架（≤50） | 「没有符合条件的曲谱」 |
| 内容 · 举报 | 谱、5 类理由计数、最新说明、举报数、首次 / 最近、状态 | 状态、理由、时间 | 全部举报（举报人脱敏） | 驳回（不成立）、下架、转版权工单；结论必填 | 批量驳回 | 「暂无待处理举报」 |
| 工单 · 收件箱 | 工单号、类型、关联谱 / 用户、摘要、状态、最后回复时间 | 类型、状态 | 往来记录、关联对象 | 回复（站内信）、改状态、版权类的「初步下架 / 补材料 / 成立 / 不成立 / 反通知 / 恢复」 | — | 「暂无工单」 |
| 曲库 · 官方曲库 | `lib-*`、标题、来源、许可、在架、仓库与库内是否一致、被改过 | 在架、许可、待刷新 | 来源 / 许可 / 制谱者、刷新计划 | 下架、重新上架、按仓库重刷（先看计划） | 批量刷新（只限未被改过） | 「曲库为空，请检查 seed-library.json」 |
| 曲库 · 编辑精选 | 谱、排序、起止时间、操作人 | 生效 / 过期 | — | 加入、移出、调序 | — | 「还没有精选」 |
| 用户 · 用户列表 | 昵称、手机号（脱敏）、角色、后台角色、渠道、注册时间、曲谱数、权益、处置状态 | 角色、处置状态、渠道、含已注销；**手机号只能整号搜** | 资料、曲谱、权益、订单、处置记录、工单 | 改角色（user↔creator）、发 / 撤权益（表单）、封禁 / 解封、限制发布、强制下线、发站内信 | — | 「没有符合条件的用户」 |
| 用户 · 注销工单 | 工单号、用户、来源（自助 / 客服登记）、核验状态、冷静期到期、状态 | 状态 | 将删除与将保留的数据清单 | 执行、撤销、生成个人信息副本 | — | — |
| 用户 · 后台成员 | 成员、角色、任命人、最近操作 | — | 再验证记录 | 任命 / 撤销审核员 | — | — |
| 运营 · 公告 | 标题、时间、已读数、状态 | 状态 | 正文 | 预览 → 二次确认发布、撤回 | — | 「还没有公告」 |
| 运营 · 兑换码 | 码（脱敏中段）、权益、天数、状态、使用人、时间 | 已用 / 未用、权益 | — | — | 生成（≤200 / 次） | 「还没有兑换码」 |
| 质量 · 导入健康 | 格式、来源软件、导入次数、失败率、skip>0 比例、skip 分类 Top | 7 / 30 天、格式、版本 | 分类明细 | — | 导出 CSV | 「还没有导入数据」 |
| 质量 · 导出量 | 格式 × 日 | 时间 | — | — | — | — |
| 质量 · 质量门墙 | 基石 §1.1 各行：指标、阈值、本版本值、上版本值、趋势 | 版本 | CI 产物明细 | — | — | 「CI 还没有产出质量数据」 |
| 质量 · 前端错误 | 错误签名、版本、次数、人数、首次 / 最近 | 版本、时间 | — | 标记已知 / 已修 | — | — |
| 质量 · 搜索零结果 | 归一化词、人数、次数（≥3 人才显示） | 时间 | — | — | 导出 CSV | — |
| 系统 · 审计日志 | 时间、操作人、执行人（CLI / 任务）、渠道、权限点、动作、对象、结果、IP | 操作人、动作、对象、时间、结果 | 改前 / 改后、请求 id | — | 导出 CSV | — |
| 系统 · 备份与演练 | 最近快照时间与大小、异地状态、是否加密、近 14 天成功率；演练记录 | — | 演练详情 | 登记演练 | — | 「还没有演练记录」（标红） |
| 系统 · 版本与部署 | 版本、提交、时间、方式、是否回滚 | — | — | — | — | — |
| 系统 · 健康 | 库读写、DB 与 WAL 体积、磁盘、运行时长、近 1 小时 5xx、备份距今 | — | — | — | — | — |
| 系统 · 订单（只读） | 订单号、用户（脱敏）、权益、金额、渠道（含「后台赠送」）、状态、时间 | 状态、渠道 | — | — | — | 「还没有订单」 |

---

## §4 各模块详细设计

### 4.1 概览看板

#### 4.1.1 指标卡（6 张）

| 卡 | 主数 | 副行 | 口径 |
|---|---|---|---|
| 注册用户 | 未软删除、未注销 | 近 7 日新增 · 创作者 · 后台成员 | `deleted_at IS NULL`，剔除官方账号与系统账号 |
| UGC 曲谱 | 非官方账号的谱 | 已上架 · 待审 · 已驳回 · 平台下架 | 排除 `official0000` 名下与 `lib-*` |
| 官方曲库 | `lib-*` 在架数 | 待刷新数 | 同 `seed_log` |
| 待处理 | 待审 + 更新审核 + 待处理举报 + 未结工单 | 最老一条等了多久 | 按等待时长排序，不设考核红线 |
| 7 日北极星 | 新口径（§4.1.4） | 旧口径值（并列 4 周） | — |
| 数据安全 | 最近一次备份距今 | 异地：未配置 / 已配置未加密 / 已加密；最近演练日期 | 超 26 小时、未配置异地或未加密时标红 |

「已支付订单」不放首屏；口径改为 `status='paid' AND amount_fen>0`，后台赠送单另计。

#### 4.1.2 按日趋势（读 `daily_metrics`，30 / 90 天折线）

访客（新 / 回访）、建谱、导入（成功 / 失败）、成品人数、发布、上架、注册。图下标口径版本，切换日画竖线。

#### 4.1.3 漏斗（近 7 / 30 天，按人去重）

- **制谱漏斗**：编辑器访客 → 建谱或导入 → 产出成品 → 提交发布 → 审核通过（读 `scores.pub_at`）。
- **谱库漏斗**：看谱（`open_pub`）→ 收藏（`fav`）→ 分享打开（`share_open`）；`paywall_view` 单列。事件名都已在白名单（`api/server.js:79-83`），无需新埋点。
- 分群：来源 `src` / `landing`、首访 / 回访、谱种；用途（intent）只作可选分群。

#### 4.1.4 口径定义（写进后台「口径」弹窗与 PROJECT.md）

| 指标 | 现口径 | 新口径（推荐，D5） | 何时 |
|---|---|---|---|
| 北极星 | 7 天内有 `arrange_done` / `print_dialog` / `export_png` / `publish` 任一的去重人（`api/server.js:88`） | 7 天内**在编辑器里**有 `export_png` / `export_mxl` / `export_mid` / `export_icard` / `print_dialog`（只算 meta=`editor`）/ `publish` 任一的去重人。`arrange_done` 移到「AI 制谱使用」单看。浏览器的 afterprint 在取消时也会触发（`muse-tab/index.html:49027` 注释），所以分不出「真打印」，打印另列「只打印的人数」作参考 | 期 0 起新旧并列（现场算，只算 7 日）；期 2 落表 |
| 近 7 日事件 | 次数前 8 名 | 固定列出关键转化事件（注册、登录、建谱、导入、导出、发布、看谱、收藏），其余按次数补足 | 期 0 |
| 建谱人数 | 各 meta 组去重人数相加 | 按段值 `COUNT(DISTINCT 身份)` 一条 SQL | 期 0 |
| D1 / D7 留存 | 21 天窗口最早一天为首日；UTC | 首日取全历史首次出现（`first_seen`）；Asia/Shanghai 切日；只统计观察期完整的队列 | 期 2 |
| 统计卡 | 见 §1.1 | 剔除软删除 / 注销 / 官方 / 系统账号、官方谱、后台赠送单 | 期 0（新增 `*_v2` 字段，旧字段保留） |
| 流量剔除 | 无 | 剔除后台成员、官方与系统账号的事件 | 期 2 |

#### 4.1.5 待办栏

按等待时长排序：最老的待审、未结工单、举报、备份告警、近 1 小时 5xx 激增。

### 4.2 内容审核工作流

#### 4.2.1 状态机（不改 `scores.status` 枚举）

```
             作者发布                      审核通过（刷新 pub_* 快照）
 private ─────────────▶ pending ───────────────────────────▶ published
    ▲                     │ 驳回（review_note 必填）              │
    │                     ▼                                     │ 作者再改 → rev_status=pending（更新审核）
    │                  rejected ──作者改后重新提交──▶ pending      │
    │                                                           │
    └──────── 作者下架 / 平台下架（takedown_by 区分）◀────────────┘
    平台下架后：作者可再发布 → pending，队列标「平台下架后重提」并显示原因（D4）
    版权投诉成立：takedown_lock=1，作者不能再发布，只能走工单申诉
    删除：作者删 = deleteScoreCascade；平台删 = 平台下架 + 回收 30 天后级联删除
```

新增列：`scores.takedown_by`（`''` / `'owner'` / `'platform'`）、`takedown_note`、`takedown_at`、`takedown_lock`（默认 0）、`purge_at`。`status` 仍回到 `private`（与 `api/server.js:1367` 一致）。现在的下架通知写着「可修改后重新发布」（`api/server.js:1379`），重发即进待审，这本身就是申诉通道，保留它；只在版权成立时锁定。

官方谱（`lib-*`）被平台下架或删除时，`seed_log` 里已有记录，重启不会补回来。

#### 4.2.2 审核队列

- **缩图**：待审谱已有缩图（`api/server.js:1233` 允许 pending 上传），列表直接显示。
- **等待时长**：按提交时间升序，显示「已等 N 小时」；不设认领锁与 SLA 考核（规模不需要，§9）。
- **质量徽标**：来源 `src_kind`（发布时从 `song.src` 解析后存一列）；危险字段扫描结果（与 `scoreDataDanger` 同口径，`api/scoredata.js:19-40`）；预览页顶部显示导入报告 skip 计数与 beatErrors（期 2，§4.7.1）。
- **更新审核对比**：元数据逐项对比；谱面给数量对比（小节数、谱行数、音符数，服务端解析 `data` 与 `pub_data` 计数，不渲染）。
- **预览内操作（期 1a）**：预览仍在 zhipu 打开编辑器观看模式（谱面渲染只有编辑器能做）。后台用 `window.open(url, 'pyq-review')` 打开（不再 `noopener`），预览页顶部出现「通过 / 驳回 / 下一条」操作条。操作条**自己不调用后台接口**：它把 `{act, id, nonce}` 用 `postMessage` 发回打开它的后台页（目标源固定 `https://www.puyouquan.com`），后台页核对来源是 `https://zhipu.puyouquan.com`、`nonce` 是自己为这条签发的，再用自己的会话执行（驳回仍弹原因表单）。打开预览时没有后台页（直接访问链接）则操作条只显示「回后台操作」。这样 zhipu 上即使有 XSS，也拿不到任何后台写权限。
- **驳回原因模板**：现有 5 条（`admin.html:182-200`）移到服务端配置表 `admin_settings`，驳回必填，站内信照旧。
- **退回作者修改**：用于标题错、署名错、谱种不对等元数据问题（§4.3.1），发模板站内信；已上架的谱可选「同时下架」。
- **批量**：只有批量驳回和批量下架（单次 ≤50，同一原因，一个事务内逐条写审计）。**不做批量通过**——出版级口径下每首都要看过谱面。

#### 4.2.3 举报处理

- 按谱聚合，显示 5 类理由计数（`api/server.js:375` 的 `REPORT_REASONS`）和全部说明。
- 关闭必须选结论：`invalid` / `takedown` / `to_ticket`（转版权工单）/ `fixed`。新增列 `reports.resolution`、`resolution_note`。
- 举报人是登录用户时（`reports.user_id`），处理后站内信回执。
- 新记录的 IP 哈希加盐（盐在 `api.env`，`api/server.js:1273`）。
- 不做「累计举报自动下架」。

#### 4.2.4 工单收件箱（D3）

一张通用表 `tickets` 承接三类来源，替代初稿里单独的 `copyright_claims`：

| 类型 | 入口 | 处理 |
|---|---|---|
| `feedback` 用户反馈 | 个人中心「意见反馈」表单（登录用户） | 回复走站内信（`notify()`，`api/server.js:350`），关联用户 |
| `appeal` 作者申诉 | 下架 / 驳回通知里的「申诉」链接 → 同一表单，自动带上谱 id | 回复、恢复上架或维持；版权锁定的谱只能走这里 |
| `copyright` 版权投诉 | 公开页 `site/claim.html`（不需登录，带频率限制）：权利人身份、联系方式、谱链接、权属说明、材料链接或「已邮件发送」、真实性声明；得到工单号 | 24 小时内初步处置：材料齐全先平台下架并通知谱主；不全则人工邮件要补材料。谱主可反通知；结案成立则 `takedown_lock=1`，不成立恢复。全程审计，可导出台账 |

- 表结构：`tickets(id, kind, status, user_id NULL, score_id NULL, subject, body, contact_masked, created_at, updated_at, closed_at)`，往来记录 `ticket_notes(ticket_id, by, body, at, to_user)`。
- 权利人完整联系方式不落库（只在工单邮件里），库里存脱敏值。
- 用户端只新增两条写接口（反馈 / 申诉提交、版权投诉提交），都限频、限长、只收纯文本；不做用户与客服的实时对话。
- `terms.html:38` 的投诉说明与 `privacy.html` 同步改，措辞随 D9 定。

### 4.3 曲库管理

#### 4.3.1 用户上架谱

- 「全部曲谱」替代旧页的「已上架」，修复 50 条上限；已上架按 `pub_at` 排序，其他状态按 `updated_at`。
- **不做后台直接改元数据**（初稿方案撤回）。原因：草稿 `title` 每次保存都被作者的编辑器覆盖（`api/server.js:1192`）；下次更新审核通过时 `scoreSnap` 用草稿标题和作者当前昵称重算 `pub_title` / `pub_author`（`api/db.js:223-226`）；而看谱页印出的标题来自 `pub_data` 里的 song，后台改快照列只会让谱库卡片与印出的谱面对不上。所以元数据问题一律「退回作者修改」，由作者改谱、走更新审核。署名（`pub_author`＝作者昵称）不开放修改。
- **只保留谱种覆盖** `scores.kind_ovr`（JSON `{pz, sub}`）：谱种是平台的分类口径，不印在谱面上。公开端有覆盖用覆盖，否则照旧 `PQ_KIND` 推断（`api/kindname.js`）。与基石方案的 `pub_pz` 快照列合并实施（`api/db.js:269` 注释）。
- **私有草稿**（`status='private'`）只对 `content.review` 开放，打开前必须填原因，记 `view:score` 审计；待审、已驳回、已上架的谱照常可看。

#### 4.3.2 官方曲库

- 新表 `lib_meta(score_id, source_url, license, maker, manifest_ver, seeded_at)`：`seedLibrary` 补种时一并写入（来源在 `seed-library.json`，`api/db.js:651` 现在没落库）。
- 列出全部 `lib-*`：来源、许可、在架、库内与仓库是否一致、是否被改过。
- 操作：下架 / 重新上架；**按仓库重刷**＝HTTP 版 `seed-fix`（`api/admin.js:48`），先显示计划再执行，写审计，在 API 进程内执行（不和 CLI 抢写锁）。
- **官方谱元数据只在仓库改**：`lib-*` 的标题若在库里被改而 `updated_at` 不变，下次重启 `seedLibrary` 会按仓库刷回（`api/db.js:653-656`），所以后台对 `lib-*` 不提供任何元数据编辑，改仓库后走「按仓库重刷」。
- 不开后台直传入库：新谱入库仍只走 `deploy/build-library.js` 的质量门与签字。

#### 4.3.3 编辑精选（D10）

- 新表 `featured(id, score_id, rank, note, by, from_at, to_at)`；口径是出版质量（刻版无碰撞、记谱完整、有来源署名）。
- 公开端：谱库排序加「精选」、卡片加徽标；首页位置另议。

### 4.4 用户管理

- **列表**：keyset 分页；默认排除已注销 / 软删除；手机号只接受完整 11 位精确匹配，片段只匹配昵称（期 0）。
- **详情**：资料（脱敏）、曲谱（轻字段）、权益、订单、处置记录、工单；查看写 `view:user` 审计。
- **角色**：网页只能在 user / creator 间切换，原因必填；admin 的任免只走 CLI（期 0）。后台成员在「后台成员」页管理（§5）。
- **权益**：表单发放（种类从配置下拉，`pack_kaobian` 不在默认列表，选「其他」可手填）；永久或 >365 天为高危操作。撤销仍物理删除，但被删行完整写进审计 `before`。
- **禁止对自己操作**：不能审自己的谱、给自己发权益、解自己的处置、撤自己的后台角色（服务端判 `target.user_id !== u.id`，越权测试覆盖）。
- **封禁 / 限制**：新表 `user_sanctions(id, user_id, kind, reason, by, from_at, to_at, lifted_at, lifted_by)`，`kind` 为 `ban` / `no_publish`；`users` 加 `banned_until`、`limit_until` 快速判断。封禁时 `tok_ver+1` 立即踢下线（`api/server.js:887-888` 的 logout-all 机制），可勾选「同时平台下架全部公开谱」。
- **强制下线**：只做 `tok_ver+1`。
- **注销**（D7、D8）：
  - 来源：个人中心自助（D8）或客服根据邮件登记；**一律向绑定手机发验证码核验本人**（没有绑定手机的小程序号走微信内确认），核验通过才进冷静期。
  - 冷静期 15 天，期间登录即撤销。
  - 执行清单（一个事务，`tx()` 内嵌 `deleteScoreCascade`）：

    | 数据 | 处理 |
    |---|---|
    | `users` | `phone` 改写为 `del:<id>`（满足 `UNIQUE NOT NULL`，`api/db.js:15`）、昵称「已注销用户」、清头像、`wx_openid` / `wx_unionid` 置空、`deleted_at`、`tok_ver+1` |
    | `otp` | 删该手机号行（明文手机号是主键，`api/db.js:18`） |
    | `scores` | 私有谱级联删除；已上架谱按 D7 |
    | `favorites`、`likes`、`shelf`、`collections`、`collection_items`、`reservations` | 删除 |
    | `messages`（定向）、`msg_reads` | 删除 |
    | `reports` | `user_id` 置空、`note` 清空（举报事实保留） |
    | `entitlements` | 删除（审计留行快照） |
    | `orders` | 保留（财务留存），用户已匿名 |
    | `events` | `user_id` 置空；该用户出现过的 `anon_id` 置空 |
    | `tickets`、`ticket_notes`、`first_seen`、`actor_link` | 删除该用户相关行 |
    | `admin_staff` 与再验证记录 | 删除 |
    | 备份 | 不能单独抹除；隐私政策写明「备份中最多再留存 30 天后滚动删除」（`api/db-backup.js:17` 的 `S3KEEP` 默认 30） |

  - **个人信息副本**：生成 JSON（资料、全部谱的原始 `data`、权益、订单、站内信）。交付方式：用户在个人中心登录后下载，链接 24 小时有效、只能下一次，服务器上文件到期即删；不通过邮件附件发送。

### 4.5 运营

| 子页 | 期 | 设计 |
|---|---|---|
| 公告 | 期 1a | 表单 + **预览** + 二次确认（「将发给全站所有用户」）；链接校验用修好的规则（期 0，§5.4）。定向、定时、草稿放期 4 |
| 兑换码 | 期 1a | 换成表单；按已用 / 未用筛选；生成逻辑抽成 `db.js` 一个函数供 `server.js:1416` 与 `admin.js:140` 共用。批次、作废、导出暂缓（§9） |
| 站内信 | 期 3 | 用户详情里「发站内信」，复用 `notify()`，链接只限站内 |
| 课程 | 不动 | 导航链到 `kcadmin.html`（只在 www） |
| 预约 | 期 1b | 显示接口已返回的 `reserves`（只读） |

### 4.6 交易（只读）

- 订单列表：keyset 分页，按状态、渠道筛选；手机号脱敏。导出 CSV 暂缓（0 单，§9）。
- 渠道 `admin`（后台赠送，`api/admin.js:131`）单独标识，不计入「已支付」。
- 对账、退款、关单、创作者分成（`creator_earnings`，`api/db.js:69-73`）、价目后台化（`api/server.js:56` 起的 `PRICES`）：**全部待拍板（D12），不开工**。

### 4.7 质量

#### 4.7.1 导入健康（互通）

- 编辑器改两处（随互通组版本，不改 song 字段、不加本机键）：
  1. `pyqImportDone`（`muse-tab/index.html:49300`）的 meta 从 `kind:beN` 扩成短码，例如 `mxl:be0:sk=pa2,no5,vo1:sw=MS`（skip 分项取自导入报告 `skipText`，`muse-tab/index.html:45160`；`sw` 是来源软件缩写）。不带曲名、文件名或内容，≤120 字。
  2. 导入失败（`muse-tab/index.html:42127` 的 `impFail`）新增 `import_fail` 事件，meta 只有格式与错误类别。新事件名同版加入白名单（`api/server.js:79-86`）。
- 后台按格式、来源软件、版本聚合：导入量、失败率、skip>0 比例、各 skip 类 Top——基石「读不了的都计数点名」在线上的量尺。
- 审核预览顶部显示导入报告与 beatErrors 小结：复用编辑器已有函数，只读。

#### 4.7.2 导出量

按格式统计 PNG、分享卡、互动卡、MusicXML、MIDI、打印对话框（编辑器内）；补 `.musetab` 文件导出事件 `export_mtab`。白名单同版更新。

#### 4.7.3 质量门墙

- CI 的 test job 跑完套件后把关键数值写成 `quality/<APP_VER>.json`（碰撞普查各类别计数、页数 / 系统数 / 排满率、版宽稳定性、tv_extread（music21）结果、tv_mxlsrc 静默丢计数、tv_perf 耗时、覆盖清单通过数），用 `upload-artifact` 交给 deploy job（两者是不同 job，`.github/workflows/deploy.yml:27`、`:120-121`），deploy job `download-artifact` 后 rsync 到服务器 `/var/lib/puyouquan/quality/`（累积保存，不放进会被 `rsync --delete` 清空的 `api/`，`deploy.yml:279`）。
- 不新增上报密钥。页面按基石 §1.1 的行展示指标、阈值、本版本值、上版本值、趋势。

#### 4.7.4 前端错误与慢操作

- `js_error`：`window.onerror` / `unhandledrejection` 上报「错误类型 + 函数名 + 行号哈希 + APP_VER」，每会话同签名 1 次、总数 ≤5，不带谱内容和用户输入。
- `slow_op`：重排耗时分桶，每会话 ≤10 条。
- 上线前隐私政策披露（D9）。

#### 4.7.5 搜索零结果

按归一化原词聚合，≥3 个不同的人才显示；原词保留 30 天（D6）。词表（`api/pzq.js:21-67`）仍在代码里改，后台只给候选导出。

### 4.8 系统

| 子页 | 设计 |
|---|---|
| 审计日志 | keyset 分页；按操作人、执行人、动作、对象、时间、结果筛选；导出 CSV（防公式注入，导出本身写审计） |
| 备份与演练 | `db-backup.js` 每次运行后写 `/var/lib/puyouquan/backup-status.json`（时间、大小、本地 / 异地是否成功、是否加密、错误摘要，不含密钥）；演练记录表 `ops_drills(id, at, by, kind, rto_sec, result, note)`；`docs/runbook-restore-drill.md` 的记录表改为指向这里，演练步骤加「用离线私钥解密」 |
| 版本与部署 | 部署流水线写 `/var/lib/puyouquan/deploy-info.json`；`publish.sh` 回滚时追加一条 |
| 健康 | `/api/admin/sys/health`：库读写探测、DB 与 WAL 大小、磁盘剩余、运行时长、Node 版本、近 1 小时 5xx、备份距今；公开 `/api/health` 只加 `db: ok` |
| 告警 | 进程内每 5 分钟检查：备份超 26 小时、5xx 超阈值、磁盘 <10%；后台红条 + 可选 webhook（D11） |
| 开关 | 功能开关只读显示；运行时配置表 `admin_settings(k, v, by, at)` 只放无密钥的项（驳回模板、兑换码日上限） |

期 0 只做 `/api/admin/sys/*` 接口，旧页概览下加一行文字状态（「备份：x 小时前 · 异地：未配置 · 版本：v70.7」）；图形化页面在期 1b 进新后台。

---

## §5 权限与安全

### 5.1 域名收口（期 0）

| 域 | 处理 |
|---|---|
| www.puyouquan.com | 唯一提供后台页与 `/api/admin/` 的域 |
| puyouquan.com（apex） | 从 www 的 server 块拆出单独 server，整站 301 到 www（`_` 默认站保持原样，备案前 IP 直访不受影响） |
| zhipu、puku | `location ^~ /api/admin/ { return 404; }`；`location = /admin.html`、`location ^~ /admin/`、`location = /kcadmin.html` 一律 301 到 www（`me.html:262` 用相对路径，在 puku 上点也能落到 www） |
| 服务端 | `/api/admin/*` 再校验 `Host === 'www.puyouquan.com'`（nginx 已 `proxy_set_header Host $host`，`deploy/pyq-api.conf:8`；本地开发与测试放行 `localhost`、`127.0.0.1`） |

效果：zhipu 或 puku 出现 XSS 时，跨源读不到 www 的管理接口响应（无 CORS），写操作被 Origin 校验拦下。

### 5.2 审核预览令牌（期 0）

后台接口收口到 www 之后，zhipu 上编辑器的 `?review=` 预览不能再直接请求 `/api/admin/scores/:id`（`muse-tab/index.html:51093`、`52669-52671`）。改为：

1. 后台页点「预览」时先调 `POST /api/admin/review-ticket {id}`（www、需 `content.review`），得到随机令牌 `rt`（128 位，库里只存哈希）。
2. 打开 `https://zhipu.puyouquan.com/?review=<id>&rt=<rt>`；编辑器改走新接口 `GET /api/review/scores/:id?rt=`（不在 `/api/admin/` 下）。
3. 服务端校验：令牌绑定谱 id 与签发人；**5 分钟内有效、最多读 3 次**（容许刷新）；主登录 cookie 必须是签发人本人且仍有审核权限。返回体与现在 `/api/admin/scores/:id`（`api/server.js:1341-1347`）相同。
4. 表 `review_tickets(h PK, score_id, user_id, exp, uses)`，过期行每晚清理。
5. 不带 `rt` 的旧链接显示「请从后台重新打开预览」。验收：`?review=` 预览在 www 收口后仍能打开（tv 套件加一条）。

不采用「后台 cookie 设 `Domain=.puyouquan.com`」：那样任一子域 XSS 都能借后台会话。

### 5.3 角色（期 3）

| 角色 | 说明 | 怎么任命 |
|---|---|---|
| 超级管理员 | 全部权限 | **只能 CLI**（`admin.js set-role … admin`）；现有 `users.role='admin'` 自动映射为超管 |
| 审核员 | 内容审核、举报、工单、曲库上下架、用户查询（脱敏）与处置 | 超管在后台任命（高危操作，需再验证） |

新表 `admin_staff(user_id PK, staff_role, granted_by, granted_at, revoked_at)`；`/api/me` 增加 `staff` 字段（只增）。运营、客服、只读等角色**暂不开**；权限点已逐接口声明，需要时只改 `PERMS` 常量与测试快照即可扩展。

### 5.4 权限矩阵（✔ 可用；△ 高危，需短信再验证；— 不可用）

| 权限点 | 说明 | 超管 | 审核员 |
|---|---|---|---|
| `overview.view` | 概览、专项观察 | ✔ | ✔ |
| `content.view` | 曲谱列表、非私有谱预览 | ✔ | ✔ |
| `content.review` | 通过 / 驳回 / 退回修改；**私有草稿查看（需填原因）**；签发预览令牌 | ✔ | ✔ |
| `content.takedown` | 下架、重新上架、批量驳回 / 下架、谱种覆盖 | ✔ | ✔ |
| `content.delete` | 平台删除（进回收） | △ | — |
| `report.handle` / `ticket.handle` | 举报、工单（含版权） | ✔ | ✔ |
| `library.manage` | 官方曲库上下架 | ✔ | ✔ |
| `library.refresh` | 按仓库重刷 | △ | — |
| `feature.manage` | 编辑精选 | ✔ | ✔ |
| `user.view` | 用户列表与详情（脱敏） | ✔ | ✔ |
| `user.sanction` | 封禁、限制、强制下线 | ✔ | ✔ |
| `user.role` | user↔creator | △ | — |
| `ent.grant` | 发 / 撤权益 | △ | — |
| `user.erase` | 注销执行、信息导出 | △ | — |
| `ops.bcast` | 全站公告 | △ | — |
| `ops.codes` | 兑换码 | ✔（>50 个为 △） | — |
| `ops.message` | 单用户站内信 | ✔ | ✔ |
| `ops.course` | 课程 | ✔ | — |
| `trade.view` | 订单只读 | ✔ | — |
| `quality.view` | 质量模块 | ✔ | ✔ |
| `sys.view` / `sys.audit` | 系统状态、审计日志 | ✔ | — |
| `sys.config` | 登记演练、改运行时配置 | △ | — |
| `staff.manage` | 任命 / 撤销审核员 | △ | — |

- `PERMS = { 'content.review': ['super','reviewer'], … }` 写在 `api/server.js`；期 3 之前 `requirePerm` 内部等价于 `requireAdmin`，接口先按权限点写好。
- 所有写接口另判「不能对自己操作」（§4.4）。
- 测试从 `PERMS` 生成越权用例，并与手写快照 `api/perms_ref.json` 对拍（§8.2）。

### 5.5 高危操作再验证（期 3，D2 推荐 B）

- 表中 △ 的操作执行前要短信验证码。**独立配额与独立存储**：新表 `admin_otp(user_id, code_hash, exp, day, day_count, attempts)`，每人每日 10 条，不占登录短信的「每号每日 5 条」（`api/server.js:861`），也不会覆盖 `otp` 表里的登录码。
- 通过后签发 `pyq_su` cookie：`HttpOnly`、`Secure`、`SameSite=Strict`、**不设 Domain**（只在 www）、`Path=/api/admin`、5 分钟有效；高危操作只在 www 的后台页发起，所以不受子域影响。服务端记录 `admin_stepups(id, user_id, tok_ver, exp)`，每次校验 `tok_ver` 未变、成员未被撤销；撤销成员或 `tok_ver+1` 时级联失效。
- 启动检查：`DEV_OTP=1` 与 `ADMIN_STEPUP=1` 同时打开时进程拒绝启动。
- 上线开关 `ADMIN_STEPUP=1`，负责人确认所有管理员已绑手机后打开；CLI 永远可用作兜底。
- D2 选 A（进后台即验证）时，在此基础上加「后台会话 8 小时、30 分钟空闲失效」，同样只在 www、同样绑 `tok_ver`；约多 1.5 人日。

### 5.6 请求级防护（期 0，只对 `/api/admin/*`）

- 非 GET 必须 `Content-Type: application/json`，否则 415。
- `Origin` 存在时必须是 `https://www.puyouquan.com`（及本地开发源）；`Sec-Fetch-Site` 存在时必须是 `same-origin`。全站其他接口不受影响（`/api/pay/notify` 等回调，`api/server.js:1126`）。
- `SITE_LINK` 改为 `^\/(?![\/\\])` 或 `^https://([a-z0-9-]+\.)*puyouquan\.com/`，再用 `new URL()` 解析校验 host 以 `puyouquan.com` 结尾（探针：`//evil.com/x`、`/\evil.com` 修后均被拒）。
- nginx 加 HSTS；新后台 `/admin/` 强制 CSP：`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'`；旧页 `admin.html` 有内联脚本，只上 `Report-Only`。
- 管理写接口单独限流（每管理员每分钟 60 次写）。

### 5.7 审计（期 0 打底，期 3 补改前改后）

`admin_logs` 现有列（`admin_id, action, target, detail, created_at`，`api/db.js:108-115`）不动，只增（全部可空或带 DEFAULT）：

| 新列 | 说明 | 期 |
|---|---|---|
| `via` | `http` / `cli` / `sys` | 0 |
| `actor` | CLI 执行人（`SUDO_USER` 或 `USER`）或定时任务名；HTTP 为空 | 0 |
| `ok` | 1 成功 / 0 失败（被拒的越权尝试也记） | 0 |
| `ip`、`ua` | 后台成员的请求，UA 截 120 字 | 0 |
| `perm`、`req_id` | 权限点；批量操作共享的请求 id | 1a |
| `before`、`after` | JSON，各 ≤2KB，手机号脱敏 | 3 |

- **系统账号**：新增 `sys0000`（`phone='sys:cli'`，不匹配 `PHONE_RE` 因而无法登录；与 `official0000` 同样在启动时幂等补建，`api/db.js:607-609` 的写法）。CLI 与定时任务的审计 `admin_id` 一律填它，`actor` 记真实执行人，`target` 记目标用户。不用 `official0000`：那是官方曲库的内容账号，混作操作人会让统计和筛选都错。统计时剔除系统账号。
- **同事务**：写接口统一 `tx(() => { 业务写; audit(...) })`，审计写失败整体回滚并返回 500（替换 `api/server.js:341-343` 吞错的做法）。被拒请求的 `ok=0` 审计单独写、失败只记日志（不能让「记录拒绝」本身变成 500）。
- **CLI**：`grant`、`revoke`、`gen-codes`、`seed-fix --apply`、`scan-xss --quarantine`、`set-role` 全部写审计（`api/admin.js:88` 改为系统账号 + `actor`）。CLI 打开库时同样带 `timeout: 5000`；大批量写（如回填）不放 CLI，改在 API 进程内分批执行。
- **哈希链暂缓**（§9）：不带密钥的链有写库权限即可整条重算，而外发锚点若与备份共用可删除对象的凭据就形同虚设。现阶段的防篡改靠「审计随加密异地备份每日外发」；将来要做时按 §9 的规格。
- 旧动作名（`role`、`grant`、`approve`……）照旧；新动作名 `模块:动作`；旧页 `AD_ACT` 中文映射只增。

### 5.8 备份加密（期 0）

- `db-backup.js` 上传异地前先加密：每份快照生成随机 AES-256-GCM 密钥加密，再用 RSA-OAEP 公钥（`BACKUP_PUBKEY`，放 `api.env`）包住这把密钥，与密文一同上传；全用 Node 自带 `crypto`，不新增依赖。私钥离线保管（§0.5）。
- 本地快照与库在同一台机器，不另加密，但目录权限收紧为 600。
- 恢复演练步骤加入解密，并以此作为基石「数据安全」项的验收。
- 建议负责人在对象存储侧开启版本保留或对象锁（桶配置，不进仓库）。

---

## §6 数据与接口

### 6.1 新增表（`CREATE TABLE IF NOT EXISTS`，幂等）

| 表 | 用途 | 期 |
|---|---|---|
| `review_tickets` | 审核预览令牌 | 0 |
| `ops_drills` | 恢复演练记录 | 0 |
| `admin_settings` | 运行时配置（驳回模板等，无密钥） | 1a |
| `tickets`、`ticket_notes` | 工单收件箱（反馈 / 申诉 / 版权） | 1b |
| `lib_meta` | 官方曲库来源与许可 | 1b |
| `featured` | 编辑精选 | 1b（随 D10） |
| `daily_metrics` | 日汇总（day, key, val, ver；PK(day,key,ver)） | 2 |
| `first_seen` | 身份首次出现日（actor PK, day） | 2 |
| `actor_link` | 匿名标识与账号的缝合关系（anon_id PK, user_id, at），events 清理后仍可复现口径 | 2 |
| `admin_staff` | 后台成员与角色 | 3 |
| `admin_otp`、`admin_stepups` | 再验证码与再验证记录 | 3 |
| `user_sanctions` | 处置记录 | 3 |
| `erase_requests` | 注销工单 | 3 |

### 6.2 只增列（`ALTER TABLE ADD COLUMN` + try/catch，全部可空或带 DEFAULT）

| 表 | 新列 | 用途 | 期 |
|---|---|---|---|
| `admin_logs` | `via`, `actor`, `ok`, `ip`, `ua` / `perm`, `req_id` / `before`, `after` | §5.7 | 0 / 1a / 3 |
| `scores` | `takedown_by`, `takedown_note`, `takedown_at`, `takedown_lock`, `purge_at` | 下架方、锁定、回收 | 1a |
| `scores` | `kind_pz`, `kind_sub`, `src_kind` | 谱种缓存（保存 / 发布时算）、来源；与 `pub_pz` 合并实施 | 1a |
| `scores` | `kind_ovr` | 谱种覆盖 | 1a |
| `reports` | `resolution`, `resolution_note` | 举报结论 | 1b |
| `users` | `banned_until`, `limit_until` | 封禁快速判断 | 3 |

新索引：`scores(status, updated_at DESC)`、`scores(kind_pz, status)`、`scores(takedown_by)`、`reports(status, score_id)`、`admin_logs(admin_id, created_at DESC)`、`admin_logs(action, created_at DESC)`。已有 `idx_scores_pub`（`api/db.js:161`）。

存量回填（`kind_pz`、`kind_sub`、`src_kind`）：API 进程内后台任务每批 200 首、`setImmediate` 让出，跑完前列表里未回填的显示「推断中」；不进启动迁移，不用 CLI 抢写锁。

不改的：`scores.status` 枚举、`pub_*` 快照规则、`users.role` 三值语义、`entitlements` 查询路径、`events` 现有列、`otp` 表结构。

### 6.3 统计怎么算

| 数据 | 方式 |
|---|---|
| 指标卡计数 | 实时 `COUNT`（走索引，≤5 条语句），缓存 60 秒 |
| 日趋势、漏斗、留存 | `daily_metrics`：北京时间 00:10 计算前一天；**启动时检查并补算缺失日**（00:10 恰逢重启也不丢）；新口径 `ver=2` 与旧口径 `ver=1` 都落表，概览接口只读表、不再调用现场计算（探针：50 万行事件下现场读 21 天要 487ms）；当天值按需算、缓存 60 秒 |
| 首次上线回填 | API 进程内按日分批（每批一天、`setImmediate` 让出），先回填旧口径再回填新口径 |
| 身份缝合 | 登录时写 `actor_link(anon_id → user_id)`；汇总按它归并，events 清理后口径不变 |
| 导入 / 导出 / 错误聚合 | 同进 `daily_metrics`，key 形如 `imp:mxl:fail` |
| 质量门墙、备份、部署 | 读 `/var/lib/puyouquan/` 下的文件，不入库 |
| 期 0 的过渡 | 北极星新旧并列、建谱人数、近 7 日关键事件仍是现场算（只算 7 天，探针 7 天 114ms），期 2 切到读表 |

### 6.4 保留期与隐私

| 数据 | 保留（推荐，D6） |
|---|---|
| `events` 原始行 | 180 天；每晚删除前确认对应日 `daily_metrics` 已生成；**每批 1 万行**分批删 |
| 零结果原词 | 30 天 |
| `daily_metrics` | 长期 |
| `first_seen`、`actor_link` | 长期；随注销删除 |
| `admin_logs` | 长期 |
| `review_tickets`、`admin_otp`、`admin_stepups` | 过期即删 |
| `ip_quota` 明文 IP | 7 天（期 0） |
| 备份 | 本地 7–14 份、异地 30 份（现有设置），隐私政策写明 |

### 6.5 新增 / 改动接口

统一约定：`needAuth=true`；`requirePerm` 替代 `requireAdmin`；列表参数 `cursor`、`limit`（默认 50，上限 200），返回 `{items, next}`；写接口全部审计；手机号一律脱敏。

| 方法 | 路径 | 权限点 | 期 |
|---|---|---|---|
| GET | `/api/admin/overview`（加 `*_v2`、`north7_v2`、关键事件固定列表；旧字段保留） | overview.view | 0 / 2 |
| GET | `/api/admin/metrics/daily`、`/metrics/funnel?kind=make|lib` | overview.view | 2 |
| GET | `/api/admin/reviews`（加 `cursor`、`sort` 参数，不带时行为不变） | content.view | 0 |
| POST | `/api/admin/review-ticket` | content.review | 0 |
| GET | `/api/review/scores/:id?rt=`（新，编辑器预览用） | 令牌 + 本人 | 0 |
| GET | `/api/admin/scores?status&kind&src&owner&q&official&cursor` | content.view | 1a |
| GET | `/api/admin/scores/:id`（保留；私有谱需 `reason` 参数，记 `view:score`） | content.view / content.review | 0 / 1a |
| GET | `/api/admin/scores/:id/diff` | content.view | 1a |
| POST | `/api/admin/scores/:id/review`（保留；加 `act=return` 退回修改） | content.review | 1a |
| POST | `/api/admin/scores/bulk` `{ids≤50, act: reject|takedown, note}` | content.takedown | 1a |
| POST | `/api/admin/scores/:id/takedown`、`/restore`、`/kind` | content.takedown | 1a |
| DELETE | `/api/admin/scores/:id`（进回收 30 天） | content.delete △ | 1a |
| GET / POST | `/api/admin/reports?status`、`/reports/:scoreId/resolve`（旧 `/close` 保留） | report.handle | 1b |
| GET / POST | `/api/admin/tickets`、`/tickets/:id/note`、`/tickets/:id/act` | ticket.handle | 1b |
| POST | `/api/tickets`（登录用户反馈 / 申诉）、`/api/claims`（公开版权投诉），均限频 | — | 1b |
| GET / POST | `/api/admin/library`、`/library/refresh?dry=1` | library.manage / library.refresh △ | 1b |
| GET / POST / DELETE | `/api/admin/featured` | feature.manage | 1b |
| GET | `/api/admin/users?q&role&state&cursor`（手机号整号精确） | user.view | 0 / 3 |
| POST | `/api/admin/users/:id/role`（期 0 起禁止设 admin、禁止改动 admin） | user.role △ | 0 / 3 |
| POST | `/api/admin/users/:id/grant`、`/revoke` | ent.grant △ | 3 |
| POST | `/api/admin/users/:id/sanction`、`/lift`、`/kick` | user.sanction | 3 |
| GET / POST | `/api/admin/erase`、`/erase/:id/exec`、`/export`；用户侧 `/api/me/erase`（D8） | user.erase △ | 3 |
| GET / POST / DELETE | `/api/admin/staff` | staff.manage △ | 3 |
| POST | `/api/admin/stepup/otp`、`/api/admin/stepup` | 已登录后台成员 | 3 |
| POST | `/api/admin/broadcast`（保留；前端加预览确认） | ops.bcast △ | 1a |
| GET / POST | `/api/admin/codes?state` | ops.codes | 1a |
| POST | `/api/admin/messages` | ops.message | 3 |
| GET | `/api/admin/orders?status&channel&cursor` | trade.view | 1b |
| GET | `/api/admin/quality/import`、`/export`、`/errors`、`/zero`、`/gates` | quality.view | 2 |
| GET | `/api/admin/logs?admin&actor&action&target&from&to&cursor&format=csv` | sys.audit | 1b |
| GET | `/api/admin/sys/health`、`/sys/backups`、`/sys/deploys` | sys.view | 0 |
| GET / POST | `/api/admin/sys/drills` | sys.view / sys.config △ | 0 |

所有 SQL 新增在 `api/db.js` 的 `q` 对象里。

---

## §7 分期路线

### 7.1 期 0 止血与数据安全（7 人日，随 v70.7 发版窗口）

| 项 | 约 |
|---|---|
| nginx 域名收口（apex 301、zhipu / puku 封 `/api/admin/` 并 301 后台页）；服务端 Host、Origin、Content-Type 校验；HSTS；旧页 CSP Report-Only | 0.8 |
| 审核预览令牌（`review_tickets`、两条接口、编辑器 `?review=` 改走新接口、后台链接带令牌） | 0.6 |
| 禁止网页设 admin 或改动 admin | 0.1 |
| `SITE_LINK` 修补 | 0.1 |
| 手机号搜索整号精确 | 0.2 |
| `tx()` 可重入封装 + 5 个函数改造；两进程 `timeout:5000`；系统账号 `sys0000`；`admin_logs` 加 `via` / `actor` / `ok` / `ip` / `ua`；审计同事务；CLI 全部写审计 | 1.5 |
| `/api/admin/reviews` 加 `cursor` 与 `sort`；旧页「已上架」加「加载更多」 | 0.5 |
| 统计口径小修：统计卡 `*_v2`、北极星新旧并列、建谱人数去重、近 7 日关键事件固定列出（旧页同一处显示，「界面 / 新建谱 / 谱库筛选」三行保留） | 0.6 |
| 异地备份加密；`backup-status.json`、`deploy-info.json`、`ops_drills`、`/api/admin/sys/*`；旧页一行状态 | 1.0 |
| 发版前自动 DB 快照；site/、api/ 保留 `.prev` 可回滚 | 0.6 |
| `ip_quota` 7 天清理 | 0.1 |
| 测试（Host / Origin 矩阵、嵌套事务、CLI 审计、令牌、链接校验） | 0.6 |

**验收（可测断言）**：

- 造 61 首上架谱，旧页「加载更多」与 `cursor` 翻页都拿全 61 首、无重无漏；现有 5 个打开 `admin.html` 的套件全绿。
- 以 `Host: zhipu.puyouquan.com` / `puku…` / `puyouquan.com` 请求 `/api/admin/overview` → 404（nginx）或 403（服务端）；`text/plain` 或外域 Origin 打任一管理写接口 → 415 / 403，审计记 `ok=0`。
- 后台点「预览」打开 zhipu 预览能正常显示谱面；令牌过期、换人、换谱 id、读第 4 次 → 403；不带令牌 → 提示回后台。
- 网页把任何人设为 admin、把其他 admin 降级 → 403；CLI `set-role` 照常。
- `//evil.com/x`、`/\evil.com`、`https://puyouquan.com.evil.com/` 作公告链接 → 400；`/pub/x`、`https://www.puyouquan.com/x` 通过。
- `q=1380000` 不命中手机号；`q=13800001234` 精确命中。
- 在 `tx()` 内调用 `deleteScoreCascade`、`retractBroadcast` 成功且审计同提交；人为让审计写失败 → 业务回滚、接口 500。
- CLI `grant`、`revoke`、`gen-codes`、`seed-fix --apply`、`scan-xss --quarantine` 各一次 → 各多一行 `via='cli'`、`admin_id='sys0000'`、`actor` 非空；CLI 持写锁 2 秒期间 API 写请求成功（等锁）而非 500。
- 异地上传的对象不是 SQLite 明文（文件头不是 `SQLite format 3`）；用测试私钥解密后 `PRAGMA integrity_check` 为 ok。
- 系统接口响应体 grep 不到任何密钥值。
- 北极星：一条 `print_dialog:viewer` 不计入 `north7_v2`；同一访客两次建吉他谱人数 =1；注册、发布事件在「近 7 日事件」里可见。

**依赖**：§0.5 第 1、2 条（不阻塞代码上线，概览会一直标红）。

### 7.2 期 1a 新后台外壳 + 内容（7.5 人日）

| 项 | 约 |
|---|---|
| `/admin/` 外壳、导航、hash 路由、`core.js`（表格、分页、弹窗、`esc` 含单引号、CSV 防公式注入）；强制 CSP；`publish.sh` 缓存规则扩到 `admin/*.js` | 2 |
| 全部曲谱（筛选、分页）、`kind_pz` / `kind_sub` / `src_kind` 缓存列与分批回填、下架方区分、重新上架、回收删除、谱种覆盖 | 2.5 |
| 审核队列：缩图、等待时长、质量徽标、更新对比、驳回模板入库、退回作者修改、预览内操作条（`postMessage`）、平台下架后重提标记 | 2 |
| 批量驳回 / 下架；私有草稿查看填原因留痕；自操作禁止 | 0.5 |
| 公告预览与二次确认；兑换码表单与筛选 | 0.5 |

**验收**：非管理员与创作者对每条新接口 403（表驱动）；XSS（标题、演唱、举报说明里放 `<img src=x onerror=…>`、`"><svg onload=…>`、`'onmouseover='…`，各页渲染后 `window.__xss` 未被设置）；分页性能（scratch 库 2 万首谱：列表首页、翻页、按谱种筛选 <50ms，响应体不含 `data`）；批量 50 条一个事务，失败一条整体回滚；预览操作条在没有后台页时不能执行任何操作，伪造来源或 nonce 的消息被忽略；官方谱平台下架后重启不复活；平台下架的谱作者重发进待审并带「重提」标记，`takedown_lock=1` 的谱重发 403。

### 7.3 期 1b 工单与曲库（7.5 人日）

| 项 | 约 |
|---|---|
| `tickets` 收件箱（后台页、回复走站内信、概览待办）；个人中心反馈 / 申诉表单；下架 / 驳回通知带申诉链接 | 1.5 |
| 版权投诉公开表单 `claim.html`、工单流转、`takedown_lock`、台账导出 | 1 |
| 举报结论与回执 | 0.8 |
| 官方曲库面板（`lib_meta`、上下架、按仓库重刷） | 1.5 |
| 编辑精选后台与谱库徽标（随 D10） | 0.5 |
| 审计日志筛选与导出；订单分页；预约；系统页图形化 | 1 |
| Playwright 套件 `tv_admin.js`、`tv_admin_xss.js` | 1.2 |

**验收**：用户提交反馈 → 后台可见 → 回复后用户站内信收到；版权投诉提交得到工单号，初步下架后谱主收到通知；投诉与反馈接口限频生效；CSV 中 `=1+1` 开头的单元格被前置单引号；`/admin/` 在 390px 宽无横向滚动；页面里 `window.prompt` / `confirm` 被替换成抛错的桩仍能走完全部流程。

### 7.4 期 2 量尺：看板与质量（10.5 人日）

| 项 | 约 |
|---|---|
| 口径版本化；`daily_metrics`（ver=1 与 ver=2 都写）、`first_seen`、`actor_link`；夜间任务与启动补算；进程内分批回填；events 180 天分批清理 | 3 |
| 概览看板（指标卡、趋势、制谱漏斗、谱库漏斗、专项观察、口径弹窗、待办） | 2.5 |
| 编辑器埋点（`import_done` 分项、`import_fail`、`export_mtab`）+ 白名单——随互通组版本，跑 `tv_matrix` 与导入专项套件 | 1 |
| 质量模块：导入健康、导出量、零结果词榜、质量门墙（CI `upload-artifact` → deploy `download-artifact` → `/var/lib/puyouquan/quality/`） | 2.5 |
| `js_error`、`slow_op`、隐私政策更新 | 0.5 |
| `tv_admin_dash.js`（几何断言）、性能基线 | 1 |

**验收**：期 0 的北极星 / 建谱人数探针场景在落表后结果不变；30 天前首访的老访客不进 20 天前队列；23:59 与 00:01（北京时间）的事件分属两天；模拟 00:10 时进程不在 → 重启后补算出前一天；50 万行事件下概览接口 <200ms；清理 events 后重算同一日的口径值不变（`actor_link` 生效）；SVG 折线点数等于天数、横坐标单调；质量门墙能显示本版本与上一版本两列；`js_error` meta 只匹配白名单格式正则。

### 7.5 期 3 权限与合规（9.5 人日）

| 项 | 约 |
|---|---|
| `PERMS`、`requirePerm`、`admin_staff`（超管 + 审核员）、`/api/me` 加 `staff`、前端按权限显隐、后台成员页 | 2 |
| 高危操作再验证（`admin_otp` 独立配额、`pyq_su`、`tok_ver` 绑定、撤销级联、启动互斥检查） | 1.5 |
| 审计 `before` / `after`；`view:*` 留痕补全 | 0.5 |
| 用户处置（封禁、限制、强制下线）；单用户站内信 | 1.5 |
| 注销工单（全表清单、手机核验、冷静期、自助入口随 D8）与个人信息副本下载 | 2.5 |
| 切换日：`admin.html` → 新外壳，旧页存 `admin-v1.html`，5 个套件改 URL | 0.5 |
| 越权矩阵测试与快照对拍 | 1 |

**验收**：2 角色 + 普通用户 + 创作者 + 未登录 × 全部 `/api/admin/*` 表驱动越权，期望值从 `PERMS` 生成并与 `perms_ref.json` 对拍；自操作（审自己的谱、给自己发权益、解自己的封禁）→ 403；高危操作未再验证 → 403，`tok_ver` 变化或成员被撤销后 `pyq_su` 立即失效；`DEV_OTP=1` 与 `ADMIN_STEPUP=1` 同开时进程启动失败；连续发 5 条登录码后仍能收再验证码；注销后该用户在所有接口与公开页不出现手机号与昵称，§4.4 清单里每张表逐一断言，订单保留；未核验本人的注销申请不能执行；封禁后旧 cookie 立即 401。

### 7.6 期 4（待拍板）

订单对账与退款、创作者分成、价目后台化、公告定向与定时、兑换码批次与作废、运营 / 客服 / 只读角色、站外通知渠道。拍板后另出规格。

### 7.7 与基石路线的排期关系（D1）

| 基石版本 | 主线 / 版面组 / 互通组 | 后台（推荐 B） | 后台（可选 A，需新增人手） |
|---|---|---|---|
| v70.7 版面①确定性 | 版面组主导 | **期 0**（服务端、部署脚本；不碰 render） | 期 0 |
| v70.8 第二批记谱字段 a | 主线；互通组做 MIDI 连音 | — | 期 1a |
| v70.9 版面②竖向排版 | 版面组 | — | 期 1b |
| v71.0 / v71.1 | 主线 | — | 期 2（埋点随互通组）、期 3 |
| v71.1 之后 | — | 期 1a → 1b → 2 → 3 依次 | 期 4 视拍板 |

- 项目现有分工只有主线、版面组、互通组，没有「平台组」；A 等于新增一条并行线，与「省资源模式」相悖，所以默认 B。
- **2026-12-08 负责人改排期**：「另派一组代理和主线同时做后台期 1a」——期 1a 按 A 并行（另派一组代理，与 v70.8b 同时开工），仍在主线发版窗口合入、不单独递增 `APP_VER`；期 1b–3 仍按 B（v71.1 之后），是否也改并行另定。
- 期 0 不能顺延：越权、跨子域、明文备份等缺口不应等。
- 后台各期只在所在版本发版窗口合入；不单独递增 `APP_VER`；用户可见的变化（反馈 / 申诉 / 投诉入口、隐私政策、精选徽标、自助注销）在应用内更新日志写一条。

### 7.8 风险

| 风险 | 缓解 |
|---|---|
| 收口后审核预览打不开 | 期 0 同版上预览令牌，验收专列一条 |
| 事务改造影响兑换、支付、合并账号 | `tx()` 先以测试覆盖 5 个函数的原有行为，再接审计；`api/test.sh` 跑兑换与合并路径 |
| CLI 与 API 抢锁 | 两端 `timeout:5000`；批量写只在 API 进程内分批 |
| 短信再验证把管理员锁在门外 | 独立配额；`ADMIN_STEPUP` 开关；CLI 永远可用 |
| 汇总任务阻塞单进程 API | 按日分批 + `setImmediate`；概览只读表 |
| 口径变更误导决策 | 新旧并列 4 周；切换日画线；PROJECT.md 记录 |
| 发版后浏览器用旧模块脚本 | `admin/*.js` 带 `?v=`，`/admin/` no-cache |
| 回滚到旧 api 后写入新表 / 新列 | 新列全部可空或带 DEFAULT；旧代码不知道的列不影响插入 |

---

## §8 测试与验收

### 8.1 套件

| 套件 | 内容 | 期 |
|---|---|---|
| 现有 5 个（`tv_site.js` T9c–T9f2 / T13 / T22、`tv_uicmd.js`、`tv_a4.js`、`tv_pubsnap.js`、`tv_libpz.js`） | 期 0–2 原样跑（旧页零回归）；切换日只改 URL 为 `admin-v1.html` | 0 起 |
| `muse-tab/tests/tv_review_ticket.js`（新） | www 收口后 zhipu `?review=` 预览能打开；令牌各失效路径 | 0 |
| `muse-tab/tests/tv_admin.js`（新，Playwright，`CHROMIUM_PATH`） | 门卫、导航、各模块首屏、分页、弹窗表单（`prompt` / `confirm` 桩抛错）、空态、390px 宽无横向滚动、预览操作条消息校验 | 1a 起 |
| `muse-tab/tests/tv_admin_xss.js`（新） | 恶意标题、说明、昵称、工单正文渲染不执行 | 1a |
| `muse-tab/tests/tv_admin_dash.js`（新） | 看板几何断言、口径弹窗、版本切换 | 2 |
| `api/test.sh`（扩） | 每条新接口正常路径、越权 403、Host / Origin、脱敏（响应不含连续 11 位数字）、分页无重无漏、批量事务、审计行数 | 0 起 |
| `api/admin.test.js`（新，node:test） | `tx()` 嵌套与回滚；两进程锁等待；CLI 审计与系统账号；`PERMS` 越权矩阵与自操作；`daily_metrics` 口径探针；补算与分批清理；注销清单逐表；备份加解密往返 | 0 起 |
| `api/db.test.js`（扩） | 迁移幂等（新库与老库各跑两次）；新索引存在；列表查询 `EXPLAIN QUERY PLAN` 不出现 `SCAN scores` | 0 起 |
| 编辑器 | `node deploy/check-syntax.js muse-tab/index.html`；`tv_matrix.js`；导入专项套件（tv_mxlsrc 等）；预览令牌改动跑观看模式相关套件 | 0 / 2 |

### 8.2 越权用例生成

`api/admin.test.js` 读 `PERMS`，对 2 个后台角色 + 普通用户 + 创作者 + 未登录共 5 种身份 × 全部 `/api/admin/*` 路由生成请求：期望 403 的必须 403 且审计记 `ok=0`；期望放行的必须不是 403。另加「对自己操作」一组。手写快照 `api/perms_ref.json` 与 `PERMS` 对拍。

### 8.3 性能基线

scratch 库：2 万首谱（含 `data` 大字段与缩图）、5 千用户、50 万行事件。断言：列表首页与翻页 <50ms；概览 <200ms（只读表）；夜间汇总单日 <2s；清理每批 1 万行 <300ms；汇总期间并发公开接口 p95 不超过平时 2 倍。基线是测试夹具，不增加功能成本。

### 8.4 发版流程

沿用 CLAUDE.md 流水线：语法闸、相关套件、PROJECT.md、中文提交、推送后 CI 全量。后台改动截图 2–3 张（新后台首页、审核队列、手机宽度）。工作量已含 CI 每轮约 60 分钟的等待与返工余量（10% 缓冲）。

---

## §9 不做 / 暂缓

| 项 | 处理 | 理由 |
|---|---|---|
| 支付接入、退款、对账、价目后台、创作者分成 | 待拍板（D12） | CLAUDE.md：支付需负责人拍板；已支付 0 单 |
| 后台直接改标题 / 演唱 / 署名 | 不做 | 会被作者保存与更新审核冲掉，且与印出的谱面不一致（§4.3.1）；改为退回作者修改 |
| 批量通过 | 不做 | 出版级口径要求逐首看谱面 |
| 审核认领锁、SLA 考核 | 暂缓 | 待审 0、审核员 1–2 人；按等待时长排序足够；审核员 ≥3 人时再做 |
| 运营 / 客服 / 只读角色 | 暂缓（期 4） | 现在没有这些岗位；权限点已逐接口声明，扩展只改常量 |
| 审计哈希链与外发锚点 | 暂缓 | 现阶段靠加密异地备份；将来要做必须：带密钥（HMAC，密钥不在服务器库里）或锚点发到另一主体（webhook / 对象锁桶，与备份凭据分开）；规范化固定为字段数组的 JSON、NULL 显式、先截断再哈希；个人信息放旁表，链里只存摘要，保证保留期清理与注销不断链；`audit-verify` 容许并报告无哈希区段 |
| 兑换码批次、作废、导出；订单 CSV | 暂缓（期 4） | 当前兑换码与订单量极小 |
| AI 审核 | 不做 | AI 方向基石达标后逐项拍板 |
| 复杂 BI | 不做 | 单库单进程；固定看板 + CSV |
| 举报累计自动下架 | 不做 | 易被恶意利用 |
| 后台直传官方曲库、后台改官方谱元数据 | 不做 | 入库只走 `build-library.js` 质量门；改仓库后重刷 |
| 用途专题运营、首页专题位 | 不做 | 基石方案 §5 |
| 在线编辑搜索词表 | 暂缓 | 改词表要过 `kindname.test` 金表 |
| 敏感词库 / 内容安全接口 | 暂缓 | 若小程序审核要求，随小程序拍板 |
| 公告定向、定时、站外推送 | 期 4 | 运营类 |
| 课程工作台改造 | 不做 | 课程 D 段挂起 |
| 多实例、换 PostgreSQL | 不做 | 等规模需要再议 |
| 引入前端框架或打包器 | 不做 | CLAUDE.md 硬约束 |

---

## §10 待拍板清单

> ✅ **2026-12-02 负责人拍板：「按建议推进」——D1–D12 全部按推荐执行**（D1 期 0 随 v70.7、期 1–3 排在 v71.1 之后；D2 高危操作短信再验证；D3 期 1b 通用工单；D4 平台下架后可重发进待审、版权成立者锁定；D5 北极星改「编辑器内做出成品」并新旧并列 4 周；D6 原始事件 180 天、零结果词 30 天；D7 注销后谱默认下架、可选匿名保留；D8 期 3 做自助注销 + 15 天冷静期；D9 期 1b 前负责人定稿条款与隐私政策；D10 编辑精选先做后台标记；D11 后台红条 + 可选 webhook；D12 交易暂不开工）。负责人 / 管理员动手项：配置异地备份、生成备份加密密钥对（私钥离线保管）。

| # | 问题 | 选项 | 推荐 | 影响 |
|---|---|---|---|---|
| D1 | 后台升级的排期 | A. 期 0 随 v70.7，期 1–3 新增 1 名人手或代理与主线并行；B. 期 0 随 v70.7，期 1–3 顺延到 v71.1 之后；C. 全部顺延 | **B**；有新增人手时可选 A | A 约 35 人日并行投入；B 不占主线人力，新后台晚 1–2 个版本；C 让越权、跨子域、明文备份缺口继续开着 |
| D2 | 后台登录验证强度 | A. 进后台即短信验证，8 小时会话 + 30 分钟空闲；B. 只对高危操作短信再验证（独立配额）；C. 不做 | **B**；后台成员超过 3 人或开放外部审核员时升级 A | B 日常操作不多发短信；A 多约 1.5 人日 |
| D3 | 反馈 / 申诉 / 版权投诉收件箱 | A. 期 1b 开通用工单（公开版权表单 + 个人中心反馈申诉 + 站内信回复）；B. 只做版权投诉；C. 仍只用邮件 | **A** | 个人中心多一个入口；运营回复用户第一次有了通道 |
| D4 | 平台下架后作者能否重发 | A. 能，重发进待审并标记重提，版权成立的锁定；B. 一律不能，只能申诉；C. 维持现状（能重发，不标记） | **A** | 与现在下架通知「可修改后重新发布」一致；审核员能看到上次为什么下架 |
| D5 | 北极星口径 | A. 编辑器内成品（剔除看谱页打印，加 MusicXML / MIDI / 互动卡导出，`arrange_done` 单列）；B. 维持；C. 只剔除看谱页打印 | **A**，期 0 起新旧并列 4 周 | 数字会变小；历史对比看切换线 |
| D6 | 数据保留期 | 原始事件 90 / **180** / 365 天；零结果原词 **30** / 90 天 | **180 天 / 30 天** | 需改隐私政策；超期只剩日汇总 |
| D7 | 注销后已上架的谱 | A. 一并下架删除；B. 默认删除，作者可选保留为匿名公开谱；C. 一律匿名保留 | **B** | 涉及作者意愿与谱库完整性 |
| D8 | 自助注销入口 | A. 个人中心做，手机验证码核验 + 15 天冷静期；B. 只走客服登记 | **A**（随期 3） | 合规要求的「便捷注销」；多一个高风险入口，靠核验与冷静期兜底 |
| D9 | 条款与隐私政策措辞 | 负责人定稿一版：版权投诉与反通知规则、处理时限、事件保留期、错误上报、备份留存 30 天、后台访问留痕 | 期 1b 前定稿 | 期 1b 的投诉表单、期 2 的错误上报都依赖它 |
| D10 | 编辑精选 | A. 后台标记 + 谱库「精选」排序与徽标；B. 再加首页精选位；C. 不做 | **A** | 以出版质量为口径；首页另议 |
| D11 | 告警渠道 | A. 后台红条 + 可选 webhook（地址放 api.env）；B. 只有后台红条；C. 短信告警 | **A** | 需负责人提供一个群机器人地址或邮箱，地址不进仓库 |
| D12 | 交易功能 | A. 暂不开工，只修计数口径与只读列表；B. 开工对账与退款；C. 连同价目后台与分成一起做 | **A** | 已支付 0 单 |

默认按推荐执行（有异议请指出，不单列拍板）：

- **网页不能任命或降级管理员**（期 0）：与 `api/server.js:336-338` 写明的「任何 HTTP 路径都无法自助提权」底线一致；负责人新增管理员时需在服务器执行一条 CLI 命令。
- 后台角色先只开「超管 + 审核员」。
- 新后台先挂 `/admin/`，旧页运行到期 3 切换日后改为 `admin-v1.html`。
- 图表纯 SVG 自绘；兑换码下拉不再默认列出 `pack_kaobian`（接口仍接受）；后台改动不单独递增 `APP_VER`。

---

## §11 审核记录

三路审核（安全 sec、运营 ops、工程 eng）共 40 条，全部按代码核实。结论：采纳 34 条、部分采纳 6 条、不采纳 0 条（部分采纳的均为问题成立、改法另选，理由见各行）。

| # | 审核人 | sev | 摘要 | 处理 | 理由 / 核实 | 改了哪节 |
|---|---|---|---|---|---|---|
| 1 | sec | blocker | 后台 cookie 只发 www，zhipu 上的审核预览（`index.html:51093`）收不到；puku 也能打开 admin.html | 采纳 | 核实：`admin.html:171` 链到 zhipu，编辑器相对路径调 `/admin/scores/`；puku 的 root 是 site（`nginx-puyouquan.conf:58-60`）。改为后台只在 www + 预览一次性令牌（5 分钟、绑谱与签发人）+ 子域 301 | §5.1、§5.2、§7.1 |
| 2 | sec | major | 期 0–2 子域 XSS 可同源读后台接口 | 采纳 | 核实：`pyq-api.conf:4-12` 被各 vhost include。期 0 只在 www 暴露 `/api/admin/`，服务端再校验 Host | §5.1、§7.1 |
| 3 | sec | major | 网页设 admin 的洞到期 3 才堵 | 采纳 | 核实 `server.js:1297-1305` 只拦「取消自己」；挪到期 0，同时禁止降级其他 admin；初稿 D2 改为默认执行 | §4.4、§7.1、§10 |
| 4 | sec | major | 嵌套 BEGIN 报错；跨进程链分叉；无 busy_timeout | 采纳 | 探针复现「cannot start a transaction within a transaction」；改 `tx()`（外层 BEGIN IMMEDIATE、内层 SAVEPOINT）+ `timeout:5000` | §2.3、§5.7 |
| 5 | sec | major | `admin_id` 外键，无目标用户的 CLI 写不进审计；拿目标当操作人也错 | 采纳 | 探针复现 FOREIGN KEY failed；新增系统账号 `sys0000`（`phone='sys:cli'`）+ `actor` 列 | §5.7 |
| 6 | sec | major | 无密钥哈希链可重算；锚点与备份共用可删凭据；PII 进链会断 | 部分 | 问题成立（`db-backup.js:47-50` 会删旧对象）。按 ops #7 把哈希链整体暂缓，§9 写明将来必须满足的规格（HMAC 或另一主体锚点、规范化、PII 旁表） | §5.7、§9 |
| 7 | sec | major | 短信每号每日 5 条三方共用；otp 按手机号一行会互相覆盖 | 采纳 | 核实 `server.js:861`、`db.js:18`；再验证改用独立表 `admin_otp` 与独立配额；DEV_OTP 与 ADMIN_STEPUP 同开拒绝启动。D2 推荐改为只对高危操作再验证，进一步减少短信 | §5.5、§10 |
| 8 | sec | major | `SITE_LINK` 放行 `//evil.com/x`、`/\evil.com` | 采纳 | 探针复现；正则改 `^\/(?![\/\\])` + URL 解析校验 host，期 0 | §5.6、§7.1 |
| 9 | sec | major | 注销清单漏表；未核验本人；导出交付未定 | 采纳 | 按 `db.js` 全部表逐一列清单（含 otp、收藏、点赞、谱架、谱集、预约、站内信、举报、权益、anon_id、工单）；手机验证码核验；副本登录下载 24 小时一次；隐私政策写明备份留存 30 天 | §4.4、§10 D8 / D9 |
| 10 | sec | major | 快照明文、异地上传不加密 | 采纳 | 核实 `db-backup.js:44-50`；期 0 上传前公钥加密，私钥离线，演练覆盖解密 | §5.8、§0.5、§7.1 |
| 11 | sec | major | `content.view` 给多角色可读私有草稿；没有禁止对自己操作 | 采纳 | 私有谱只对 `content.review` 开放并填原因留痕；角色缩为两个后也保留此限制；自操作 403 进越权用例 | §4.3.1、§4.4、§5.4、§8.2 |
| 12 | sec | minor | CSV 公式注入 | 采纳 | `core.js` 的 CSV 生成对 `= + - @` 开头加单引号 | §2.3、§7.3 |
| 13 | sec | minor | `esc` 不转义单引号；CSP 仍只 Report-Only | 采纳 | 核实 `admin.html:61`；新 `esc` 含单引号；`/admin/` 强制 CSP，旧页因内联脚本保留 Report-Only | §2.3、§5.6 |
| 14 | sec | minor | 行号错：PHONE_RE、pyq-headers.conf | 采纳 | 核实 `server.js:94`、`pyq-headers.conf` 共 6 行（安全头在 4-6）；一并修正 eng 指出的 `idx_scores_pub`（`db.js:161`）与 pub_pz 注释（`db.js:269`） | §1.3、§2.2、§6.2 |
| 15 | sec | minor | 后台会话不随 tok_ver 或撤销成员失效 | 采纳 | 再验证记录存 `tok_ver`，每次比对；撤销成员级联失效 | §5.5 |
| 16 | ops | major | 平台下架后禁止重发，而站内信单向，申诉走不通 | 采纳 | 核实 `server.js:1018-1024` 用户端无发信路由、`:1379` 通知写「可修改后重新发布」；改为可重发进待审并标「重提」，版权成立才锁；列为 D4 | §4.2.1、§10 |
| 17 | ops | major | 缺反馈 / 申诉收件箱 | 采纳 | 核实只有 support@（`privacy.html:54`）；期 1b 通用工单表替代 `copyright_claims`，回复走站内信；列为 D3 | §3、§4.2.4、§7.3 |
| 18 | ops | major | 预览与操作分两个标签页，高频动作没变快 | 采纳 | 预览加「通过 / 驳回 / 下一条」操作条；为不让 zhipu 持有后台权限，操作条只 `postMessage` 给后台页执行（结合 sec #1）；队列显示缩图（`server.js:1233`） | §4.2.2、§7.2 |
| 19 | ops | major | 元数据纠错会被作者保存与更新审核冲掉，印出的标题对不上 | 采纳 | 核实 `server.js:1192`、`db.js:223-226`；撤回后台改元数据，改为退回作者修改，只保留谱种覆盖 | §4.3.1、§9 |
| 20 | ops | major | 口径修正排在期 2 太晚 | 采纳 | 北极星并列、建谱人数去重、关键事件固定列出提到期 0（0.6 人日）；落表与趋势仍在期 2 | §4.1.4、§7.1 |
| 21 | ops | major | 新看板丢了「界面 / 新建谱 / 谱库筛选」，没有谱库消费侧 | 采纳 | 加「专项观察」保留三行；加谱库漏斗（`open_pub` → `fav` → `share_open`，事件已在白名单 `server.js:82`） | §3、§4.1.3 |
| 22 | ops | major | 按现有规模过度设计 | 部分 | 采纳：期 3 缩为超管 + 审核员；只对高危再验证；认领锁、SLA、哈希链外发、兑换码批次、订单 CSV 移到暂缓。不采纳：50 万事件性能基线保留——它是测试夹具，eng 探针证明汇总设计依赖它 | §0、§5.3、§7、§8.3、§9 |
| 23 | ops | minor | 批量通过与出版级口径冲突 | 采纳 | 取消批量通过，只留批量驳回 / 下架 | §4.2.2、§9 |
| 24 | ops | minor | 项目没有「平台组」，D1 推荐 A 与省资源模式相悖 | 采纳 | D1 默认 B，A 写明需新增人手或代理 | §7.7、§10 |
| 25 | ops | minor | 拍板清单缺重发、反馈收件箱、自助注销、条款措辞 | 采纳 | 新增 D3、D4、D8、D9，重新编号为 D1–D12 | §0.4、§10 |
| 26 | ops | minor | 公告没有预览和确认 | 采纳 | 期 1a 加预览 + 二次确认 | §4.5、§7.2 |
| 27 | ops | minor | 期 0 系统页挂旧页是一次性工作 | 采纳 | 期 0 只做接口 + 旧页一行文字状态，图形页在期 1b | §4.8、§7.1 |
| 28 | eng | blocker | 同 sec #1；另 apex 与 puku 的 Origin 会被拒 | 采纳 | 选 eng 方案之外的第三条：令牌预览（不放宽 cookie Domain），apex 301 到 www，子域后台页 301；验收加「收口后预览能打开」 | §5.1、§5.2、§7.1、§8.1 |
| 29 | eng | major | db.js 5 个函数自开事务，外层再包必然 500；0.8 人日估少 | 采纳 | 核实 `db.js:455/477/503/519/534`；`tx()` 封装，该项改为 1.5 人日 | §2.3、§7.1 |
| 30 | eng | major | 无锁等待；CLI 与 API 冲突；admin.js require 时也写库 | 采纳 | 两端 `timeout:5000`；回填与批量写只在 API 进程内分批 | §2.3、§5.7、§6.2、§6.3 |
| 31 | eng | major | `admin_id='cli'` 外键失败 | 部分 | 问题成立；不用 eng 建议的 `official0000`（那是官方曲库内容账号，混作操作人会污染统计与筛选），改用专设 `sys0000` + `actor` 列 | §5.7 |
| 32 | eng | major | 元数据纠错被覆盖；lib-* 会被 seedLibrary 刷回；看谱页与卡片不一致 | 部分 | 问题全部成立（`db.js:653-656`）；不采纳 `meta_ovr` 覆盖列——覆盖值仍与 `pub_data` 里印出的标题不一致，与出版级口径冲突；改为退回作者修改，lib-* 只在仓库改 | §4.3.1、§4.3.2 |
| 33 | eng | major | 谱种筛选需解析 data，做不到 50ms | 采纳 | 新增 `kind_pz` / `kind_sub` 缓存列，保存 / 发布时算，存量进程内分批回填，不进启动迁移 | §2.3、§6.2、§7.2 |
| 34 | eng | major | 另有 5 处测试打开 admin.html | 采纳 | 核实 `tv_site.js:1401`、`:1437`、`tv_uicmd.js:302`、`tv_a4.js:204`、`tv_pubsnap.js:73`、`tv_libpz.js:625`（`tv_a5b.js` 只读 kcadmin，不受影响）；采纳 eng 的第二方案：新后台先挂 `/admin/`，切换日再统一改 URL | §2.4、§8.1 |
| 35 | eng | major | `admin/*.js` 不带版本号，发版后用旧缓存 | 采纳 | 核实 `publish.sh:12-13`；sed 规则扩展 + `/admin/` no-cache | §2.3、§7.2 |
| 36 | eng | major | quality json 到不了 deploy job，放 api/ 会被 `--delete` | 采纳 | 核实 `deploy.yml:27`、`:120-121`、`:279`；artifact 传递，落 `/var/lib/puyouquan/quality/` | §4.7.3、§7.4 |
| 37 | eng | major | 现场计算达不到 200ms；缝合关系随 events 清理丢失 | 采纳 | 旧口径也每晚落表（ver=1），概览只读表；新增 `actor_link`；启动补算；清理每批 1 万行 | §6.1、§6.3、§6.4、§7.4 |
| 38 | eng | minor | 「admin-v1 逐字节相同」与期 0 改旧页矛盾；reviews 默认行为与排序改动矛盾 | 采纳 | 旧页运行到切换日，`admin-v1.html` 冻结切换前最后一版；排序走新参数 `sort` | §2.4、§6.5 |
| 39 | eng | minor | 回滚后旧代码不写新列；NOT NULL 新列会让旧代码插入失败 | 部分 | 新列一律可空或带 DEFAULT（采纳）；哈希链暂缓，`audit-verify` 容许空哈希区段的要求写入 §9 规格 | §2.2、§6.2、§9 |
| 40 | eng | minor | 33 人日偏乐观，期 1 应拆两段 | 部分 | 期 1 拆为 1a / 1b（采纳）；瘦身省下约 8 人日后，新增项（令牌、事务、加密、工单、缓存列等）合计约 42 人日 + 10% 缓冲，略低于 eng 建议的 45–50 | §0.3、§7 |

另有一处自查修正：初稿北极星新口径依赖新事件 `print_done`（afterprint），但编辑器注释已写明取消打印也会触发 afterprint（`muse-tab/index.html:49027`），分不出真打印。改为只计编辑器内的 `print_dialog`，并单列「只打印的人数」作参考（§4.1.4）。
