'use strict';
// 一键回归 runner（本地 + CI 门禁共用）。逐个子进程跑套件，判失败标准：
//   子进程退出码 !=0  ||  输出含 ❌  ||  输出缺成功标记（PASS N / NO ERRORS）。
// 后两条兼容尚未补 process.exit 的老套件（v43.8 前 15 个套件断言失败仍 exit 0）。
// 用法：node run_all.js [套件名...]（缺省跑 CORE 集）。需 env CHROMIUM_PATH 指向可用 chromium。
// v69.1 起 env JOBS=N（CI 设 2）＝N 个套件同时跑，省 Actions 分钟数；缺省 1＝逐个串行，与之前完全相同。
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CORE = [
  'tv_matrix', 'tv_presets', 'tv_safety', 'tv_head', 'tv_sign',
  'tv_mxl', 'tv_midi', 'tv_meter', 'tv_types', 'tv_trans',
  'tv_pub', 'tv_viewer', 'tv_publish', 'tv_site', 'tv_admin0', 'tv_admin', 'tv_admin_xss', 'tv_acct', 'tv_sync',
  'tv_acc', 'tv_arrange', 'tv_brace', 'tv_card', 'tv_combo', 'tv_qr', 'tv_mobile', 'tv_fav', 'tv_tabmxl', 'tv_member', 'tv_thumb',
  'tv_detail1', 'tv_audio',
  /* v60.26 门禁补全：以下 21 个套件长期存在于目录却不在 CORE（tv_dock 的 T1–T6 自 v55.2 起静默失效都没人知道）。
     全部修复后纳入——**新套件默认进 CORE**，除非注明原因。 */
  'tv_audit', 'tv_chord2', 'tv_chordlib', 'tv_circle', 'tv_dblacc', 'tv_dock', 'tv_engrave', 'tv_frame',
  'tv_gliss', 'tv_glyphsz', 'tv_gtech', 'tv_humming', 'tv_minelink', 'tv_mviews', 'tv_mxlfid', 'tv_ottava',
  'tv_piano', 'tv_staff', 'tv_tech', 'tv_tempo', 'tv_trem', 'tv_cursor', 'tv_rclick', 'tv_tuplet', 'tv_meaw', 'tv_d64', 'tv_fing', 'tv_grace', 'tv_bend', 'tv_adds', 'tv_capo', 'tv_clip', 'tv_dot', 'tv_lyr', 'tv_mixui', 'tv_gp', 'tv_mix', 'tv_emode', 'tv_xtone', 'tv_anno', 'tv_lpanel', 'tv_strumtie', 'tv_balance', 'tv_keytab', 'tv_prog', 'tv_eval', 'tv_holdout', 'tv_chordlab', 'tv_chordanchor', 'tv_playkey', 'tv_chordsys', 'tv_playperf', 'tv_metro', 'tv_newwiz', 'tv_tracks', 'tv_paneltools', 'tv_voxtab','tv_custompat','tv_edkey','tv_patfilter','tv_jpspace','tv_lyrvox','tv_tab2','tv_tabrest','tv_trkcapo','tv_board','tv_guide','tv_rhythm','tv_strum','tv_orn','tv_layout','tv_wxshare','tv_mplogin','tv_octbatch','tv_arpfix','tv_playline','tv_headart','tv_vwmob','tv_multidoc','tv_uipanel','tv_nowrap','tv_chordgp','tv_loading','tv_a0','tv_xss','tv_pubsnap','tv_print','tv_a4','tv_a8','tv_a3','tv_a5','tv_a5b','tv_a7','tv_b2a','tv_b1a','tv_b1b','tv_b5','tv_b5b','tv_b7a','tv_b7b','tv_b4a','tv_b4a2','tv_b4b','tv_b4e','tv_b8a','tv_b8b','tv_b8c','tv_b4c','tv_b4c2','tv_b2b','tv_b2c','tv_b3a','tv_b3a2','tv_b3a3','tv_b3a4','tv_b3b','tv_b6a','tv_mxlcov','tv_v66a', 'tv_v66d', 'tv_v66e', 'tv_lrspan', 'tv_header', 'tv_keydet', 'tv_tiemap', 'tv_jpsame', 'tv_textenc', 'tv_tabjpvi', 'tv_paste', 'tv_deskscale', 'tv_deskscale2', 'tv_wiztempo', 'tv_newpanel', 'tv_icons', 'tv_offscreen', 'tv_fillacc', 'tv_nfimport', 'tv_landbar', 'tv_deeplink', 'tv_kindsync',
  /* v67.7 新建谱与导入谱同一密度（FIXED_A4 1060→870、D7 门槛 FIT_DOCK 90%）＋收尾验收 D6–D8：单跑约 150 秒（D2 两个视口并行），在 300 秒上限内 */
  'tv_fixdensity',
  /* v67.8 默认外壳小改（偏好设置入口 / 页签 × 与未入库圈 / 智能死按钮 / 示例曲谱 / 关闭提示）：单跑约 35 秒 */
  'tv_v678',
  /* v67.9 新外壳 ?shell=flow（行 1 + 页签 · 行 2 单行 · 播放与状态栏 · 右栏 264 / 40）＋不带开关与 v67.8 零差异对拍：单跑约 115 秒（两路并行；v67.9 收尾补到 65 项） */
  'tv_shellflow',
  /* v68.0 新外壳左栏：音轨层级树（含混音）· Bravura 记号面板 · 谱型条拆入；不带开关的共享路径与 shellflow_ref.json 基线对拍：单跑约 80 秒（三路并行） */
  'tv_trktree',
  /* v68.1 新外壳三步「书写 › 排版 › 输出」· 右栏属性 / 文字 / 智能 · 行 2 换键 · 命令面板 · 切轨跟滚 · <1280 · 手机（M1–M18）＋ v68.0 遗留 TRK-16 / SH-3 / SH-4、三步口径、
     不带开关的共享路径与 shellflow_ref.json 基线对拍（M19–M23）＋数据红线汇总（RL）：单跑约 55 秒（三路并行） */
  'tv_modes',
  /* v68.2 新外壳切默认：默认 flow / ?shell=classic 与偏好设置「使用旧版布局」兜底 · 老用户迁移 · 首次 3 步导览 · 旧快捷键两外壳同效 · 旧入口去向 ·
     TRK-5 / TRK-6 / PN-5 旧外壳同口径修正 · 数据红线：单跑约 60 秒（三路并行） */
  'tv_flowdef',
  /* v68.2 匿名界面命令 ui_cmd（FLOW.track → pyqEvent；线上域名 route + apiCall 桩）：10 分钟去重 · 每会话 60 条 · API_ON 为假不发 · meta 只含命令 id · 后台「界面」行 · 隐私页：单跑约 20 秒 */
  'tv_uicmd',
  /* v68.2 文案轨（计划 §5.6）：编辑器帮助弹窗按新布局（新外壳 / 手机新外壳）· 旧外壳帮助与 shellflow_ref.json 基线逐字节对拍 · 官网 help.html 新布局 · 措辞闸防四步口径（H1–H10）：单跑约 25 秒 */
  'tv_helpflow',
  /* v68.3 谱面上方的悬浮条 #flw-sbar（负责人 2026-10-18：保留吸顶悬浮条、默认展开、可收起、放常用功能、少字）：几何 · 收纳 · 每谱类内容对拍规格 · 起步推进 · 委托同效 ·
     记谱法 · 收起 / 本机键 musetab-sbar · Alt+B 与键盘 · 读屏 · 去重 · 模式与场景 · 层级 · 跟滚让位 · 谱面零变化 · 旧外壳零差异 · 数据红线 · 性能 · 命令面板 · 落地提示（SB1–SB21）：单跑约 90 秒（两路并行） */
  'tv_sbar',
  /* v69.0 简约化 S2 主按钮（规格 docs spec §8.2）：?next=0 / 旧外壳对拍 · 14 谱型主按钮表 · run 语义（与弹窗同参数逐字节）· ③ 完成判据（戳 + 撤销 / 重做）· 600ms 防误点 · 不绑 Ctrl+Enter · Alt+B 首按聚焦 · 读屏 · 跳转 · 偏好（N0–N12） */
  'tv_next',
  /* v69.0 停留预览 + 织体条 / 节奏型条：零副作用（song / 撤销栈 / 存储 / 快照）· 预览＝写入后谱面 · 层不进 #score · 角标不挡墨迹 · 预算与退化 · 缓存 · 打印收起（PV1–PV13） */
  'tv_preview',
  /* v68.3 缺陷修复（PROJECT.md §9.0 P0 / P1，两外壳）：存储被禁用不白屏 · 打开文件认 MIDI / MusicXML / GP · 填词框整句按字分配 · MusicXML 往返轨名 · ?pub+?shell 不写键：单跑约 60 秒（两路并行） */
  'tv_fix683',
  /* v68.4 性能（§9.0 P2）：开机段 PA1–PA6（开机首画延后 · 离台一帧内就位 · 直达谱面 · 与旧外壳的相对计时 · 音色预解码 / 小节格宽度缓存 · 数据红线）；
     计时断言只比同一次运行里的旧外壳（首访 + 回访合计 ×1.15+80ms，各 7 次交替取中位），绝对数打印备查：单跑约 100 秒（串行，计时段不与别的页面并发） */
  'tv_perf',
  /* v68.4 性能（§9.0 P2-b，B 轨）：长谱每笔 / 排版模式每笔——#score 按谱行增量替换 · 单次渲染记忆 · 排版快照离文档 + 逐段序列化 + 预览页按段换 · 我的曲谱只读快照；
     P1–P5 / P7 与关缓存（window.__noRenderCache）逐字节对拍，P6 相对计时（开 ≤ 关×0.6 / ×0.8）。PERF=0 跳过 P6 */
  /* v68.4 收尾 PERF-5：tv_perf2 单跑约 9 分钟（P1 30 份谱 × 19 步缓存开 / 关两遍、P8 逐页几何、P6 计时段）——拆成三条（「名字:段」＝ env ONLY），每条约 2–4 分钟，
     慢机上不会整条被 900 秒上限打穿；断言不变 */
  'tv_perf2:P0,P1', 'tv_perf2:P2,P3,P4,P5,P7,P8,P9', 'tv_perf2:P6',
  /* v68.5「此处换页」（measures[].pgbrk）＋「页码设置」（song.layout.pgno）引擎段：缺省与 v68.4 逐字节零差异（基线 git show 71c9cce，或 env PGBRK_REF）· 分页几何 · 页码坐标与避让 ·
     成品（预览 / 打印 / PDF / PNG / 分享卡 / 缩图 / 观看页）· 缓存开关对拍 · MusicXML new-page 往返 · 行级规则（两外壳）：单跑约 3 分钟 */
  'tv_pgbrk',
  /* v68.5 同两项的界面段（新外壳工具组 / 右栏「本行」与「页头 · 页码」/ 版面检查 / 命令面板 / 书写谱面灰缝菜单 / 小节线菜单 · 旧外壳「排版」浮层页码一行 · ui_cmd · 数据红线）：
     U1–U14 + RL，引擎缺省要求在场（依赖分页结果的断言不跳过）；单跑约 2–3 分钟 */
  'tv_pgbrk_ui',
  /* v68.6「按演奏者出分谱」引擎段（规格 docs/spec-2026-10-parts.md §6.3）：PA1 分法（16 预设＋构造夹具）· PA2–PA12 派生 / 调与夹位 / 和弦重现 / 恒等对拍 / 页头 / 切片 / 记号 / 打印任务 / PNG / 隔离 / 性能 ·
     PAZ 缺省零差异（基线 tests/parts_ref.json＝v68.5 c923d00，或 env PARTS_REF） */
  'tv_parts',
  /* v68.6 同一项的界面段（规格 §6.3 PU1–PU15）：新外壳输出模式分谱列表 / 勾选 / 全选三态 / 切预览 / 生命周期 / 键盘 / 沿用总谱换行 / 打印对象 / PNG ·
     旧外壳弹窗「分谱」组与手机抽屉「分谱」行（单演奏者与 v68.5 基线逐字节相同）· 文案预算 · 埋点 · 数据红线；引擎缺省要求在场；单跑约 3 分钟 */
  'tv_parts_ui',
  /* v68.7 S0 文字预算（界面简约化 S0 / S1，规格 v68.7 §6.C2 / §9）：方案阶段 37 屏文字量审计复跑（工具入库 tests/lib/textaudit/）对照基线 tests/textbudget_ref.json（v68.6 · 5cddfb8）——
     TB1 跑通 · TB2 每屏 8 项只降不升 · TB3 ≥3 处入口（K 口径）不增 · 验收线 TBA1–TBA5 与护栏 TBG1–TBG2（env TB_PHASE=track 时只打印）；单跑约 240 秒（一个浏览器、37 个上下文顺序跑） */
  'tv_textbudget',
  /* v69.0 S2 B 轨（规格 f90 §8.3）：悬浮条「智能 ▾」画廊（14 谱型卡片 / 顺序 / 锁 / 缩略图 / 委托同效 / 键盘）· 撤右栏「智能」页与功能保全 9 行 · 收起态主按钮位 ·
     「更多」去重（记号格「表情」）· 命令面板 · ?next=0 对拍基线 v68.9 · 数据红线 · 旧外壳 / 手机不变（SM1–SM14）；单跑约 3 分钟 */
  'tv_smart',
  /* v68.7 收尾（三镜头验收 budget / function / teacher 的发现）：命令面板联排谱号与旧名 · 状态栏读数单位与读屏 · ⋯ 时值检查 · 菜单名称 · 记号格混合档弹窗格 ·
     整体缩放细调 · 撤销不转存 · Esc 焦点 · 帮助 · 配伴奏提示范围 · 悬停 / 原因收短 · 快速新建首项 · allow 上限（V1–V15，修前 13cf7cb 红）；单跑约 30 秒 */
  'tv_v687fix',
  /* v68.8 P0 MusicXML「此处换行」↔ <print new-system>（ENG-6：只认自家导出、同小节换页优先、pull / 锁行不映射）· P2 空列改短补同值空列 + 附点后超拍吸收（不沿用时值）·
     按键数对拍（MX1–MX13 · IN1–IN10 两套外壳 · KC1–KC3；v68.7 对照数写死，修前 27a74c1 红 25 项）；③ 审计口径的断言在 tv_textbudget TB4；单跑约 105 秒 */
  'tv_v688',
  /* v68.9 和弦引擎恢复 + 强化（A 轨，规格 f89 §7.1）：新外壳统一入口按行分流到级数构建器 / GP 指法编辑器 · CK 面板头（调内功能 T/S/D、调外、建议、常用）·
     写入正确（拍位 / 八分对齐 / remap / 别名校验 / 点框外 / 同拍去重）· 连续标注 · 键盘老打法对拍 a93d0be · 建议＝引擎打分 · 试听不进撤销 · 旧外壳零差异 ·
     小橙色块护栏 · 手机 · 钢琴弹唱第 1 步 · 工作台百分比（E1–E15，修前 a93d0be 8/52）；单跑约 2.5 分钟 */
  'tv_chordeng',
  /* v68.9 B 轨 六线谱 / 尤克里里指法编辑器（GP 式）：多把位卡与当前指法 .on · 斜杠和弦把位按低音校正（R5）· chordShape 库外斜杠取原位库图＋低音（R6）·
     点卡 / 悬停 / 长按试听不进撤销 · 回车 / 应用写入与 remapCols 衔接 · 连续标注原位重开 · CK 面板头 · 小屏底栏吸底（R4，两外壳）· 旧外壳零差异（基线 a93d0be）·
     提交边界 · 避开锚点列（T1–T14；A 轨合入后 T1 计数）；单跑约 45 秒 */
  'tv_chordtab',
  'tv_chordfix',   // v68.9 收尾：三路验收（和声 / 指法 / 界面）发现的回归与存量缺陷逐条断言
  /* v69.1 S3 A 轨「书写就地」（规格 f91 §3 / §6.4）：页头就地改（#flw-hdp · 调网格 · 拍号 / 速度小面板）· 红点就地修（ERR_MARKS · #flw-errdots · #flw-fixp · 撤两档）·
     配伴奏后下一次播放从第 1 小节起（PLAY_ONCE）· 右栏默认 52 带字竖条（D5）· ?shell=classic / ?next=0 与 v69.0 658d425 逐字节 · #score 逐字节（Z / H / R / P / D / KS）；单跑约 4 分钟 */
  'tv_inplace',
  /* v69.1 S3 B 轨（规格 f91 §6.4）：排版模式悬浮条（纸张 · 疏密 · 每行 · 修 N 处 / 输出）· 修 N 处不越过锁定行与手动换行 · 行工具条 · 纸面角标「⚠ 末行短」· 同名去重 · ?next=0 原样；单跑约 2 分钟 */
  'tv_layout2',
  /* v69.1 S3 B 轨：输出模式悬浮条（总谱 / 分谱 · 纸张 · 存 PDF 记住上次格式）· 左栏常显格式卡 · 撤右栏发布卡 · 行 1 发布三点进度弹层 · 快照 / 打印不混入；单跑约 2 分钟 */
  'tv_output2',
  /* v69.1 C 轨：新建面板合稿 + 启动台三动作 + 快速新建（tv_newpanel2）· 命令面板值语法（tv_cmdval） */
  'tv_newpanel2', 'tv_cmdval',
  /* v69.2 互操作 P0：导出 MusicXML 全部过 MusicXML 4.0 官方 XSD（fixtures/xsd/ 离线 + xmllint --schema；预设 / 谱类 / 往返 / 分谱 72 份，修前 31 份不过）；单跑约 5 秒 */
  'tv_xsd',
  /* v69.3 曲库官方公版谱（deploy/library → api/seed-library.json）：构建质量门 + 与提交逐字节 · 每首能打开画出 · 导出过 XSD · 和音逐音连音弧落地；单跑约 45 秒 */
  'tv_library',
  /* v69.4「纠错一」MusicXML 导入组（五线谱全面复核导入侧）：拼写按 step/alter（曲库 450 音不再改拼）· 起始速度按小节位置 · 装饰音 / 顿强 · 力度全表与同位置冲突 ·
     倚音时值 · 歌词多 <text> / elision / 5 段 · 速度残片 / 自家文字往返 / cresc.＋dashes · 声部名 / part-group · backup 落列 / 9:8 标数 / Cb · 钢琴音色 · 移调换实音（S/T/O/D/G/L/W/P/X/M/R 45 项，修前 v69.3 abb0353 红 40 项）；单跑约 35 秒 */
  'tv_v694imp',
  /* v69.4 纠错一 · 导出（复核 F4 / F5 / T3① / T8 / T9 / T13 / T15）：MIDI 按演奏顺序展开 / 力度 / 踏板 CC64 / 倚音 / 弱起拍号 / 取整不漂移 ·
     MusicXML divisions 公倍数 / 踏板线 / 乐器 / 速度术语 / 署名 / 圆滑线编号 / 大谱表名 / part-group / 整小节休止 / 装饰音 · 长谱 PNG 按页切多张（M1–M8 · X1–X11 · P1–P3）；
     mscore3 在场时另做外部读入核对（NO_MSCORE=1 跳过）；单跑约 60 秒 */
  'tv_v694exp',
  /* v69.4 纠错一 · 播放 / 编辑 / 渲染小改：插删小节后跨小节引用平移 · 花括号组共用力度线 + 突强只作用于本音 · 六线谱播放音高 = MIDI · 和音 / 倚音补 transp ·
     改短拍号不删音 · 弱起 / irr 各行不齐报错 · 删弱起清 pickup · 换织体覆盖确认 · 简谱长休止按拍补 0 · 弱起 / irr 不画全休止 · 拆半小节不编号；单跑约 1 分钟 */
  'tv_v694play',
  /* v69.6 纠错二 · 录入与新建（复核 N1 / N2 / N3 / N4 / N6 / N8）：五线谱录入八度（最近八度 + 按谱号首音 + 新建高音谱号 1=G～B 设 refOct）· 外文歌词分词与智能填词预载 ·
     Ctrl+点击加和音 / 再点同音不动 / 第一次点击只选中 / ~ 连和弦附加音 / 预选时值后的附点 · 合唱默认声部名与谱号 · 弱起 Delete 与命令面板别名 · 钢琴独奏花括号（I1–I6 + E，两外壳；修前 v69.4 a077b50 红 50/65）；单跑约 2 分钟 */
  'tv_v696in',
  /* v69.6「纠错二」观看页与移调组（复核 F7 / F9 / F11）：观看页记谱法三选一（只改副本、退出还原）· 观看页 / 谱架跟滚按可视区落点（编辑器两套外壳不变）·
     首屏提示按谱面实际、手机抬到底栏上方 · 分享卡首系统不截断 / 1=♭A / 小节数按 meaNo（含服务端落地页对拍）· 移调同音异名取升降号少（♭D 不写 ♯C、♯F / ♭G 随原调）·
     中途转调 / 调网格「保持音高」（respellMeasures）· 简谱行首声部名不越出左页边距（VN/FL/TS/SC/KT/KP/JL 41 项，修前 v69.4 a077b50 红 36 项）；单跑约 2 分钟 */
  'tv_v696vw',
  /* v69.6「纠错二」伴奏织体与和声组（复核 N7 / F6）：织体左手音区（三 / 五音槽 ≤ E3、密集型整组降八度、左手不越过中央 C、换和弦弹根音对所有织体默认开）·
     右手按旋律让位（[C4, 本拍旋律音 − 1] 选最近转位、两手间隔 ≥ 小三度）· 建议和弦先按原作伴奏音级识别 + 小调导音护栏 + 副属要伴奏佐证（曲库主 / 属判对 62.6% → 97.5%）·
     和弦列重打数字清变化音 / 删同音和音（两外壳）· 数据红线（HL / HR / HS / HD / RL 30 项，修前 a077b50 红 19 项）；单跑约 1.5 分钟 */
  'tv_v696hm',
  /* v69.7「刻版质量」五线谱碰撞普查（复核 E3 / E4 / E7 / E8；工具 tests/geom_census.js，调试标记 window.__pyqGeom → data-g，缺省谱面逐字节不变）：
     Z 标记零副作用（开 / 关抹属性后逐字节 · 关时无 data-g · 只标五线谱声部叶子元素）· G 曲库 10 + 预设 16 + 压力小样 10 逐类「0 处」（C01–C18 / M1–M10；later 组与参考度量只打印）·
     S 天鹅之歌第 3–4 小节 Ped. 几何 · E 编辑器 #score 两套外壳抽查（修前 v69.6 e8dc1c8 红 28/36）；单跑约 20 秒 */
  'tv_v697col',
  /* 分类升级 P0 引擎与数据（方案 docs/design-2026-11-taxonomy §十四，界面零变化）：统一谱名表新增谱种引擎 PZ / pzOf / facetsOf / ikOf / docTypeOf / pzMatch 的金表——
     判法表 24 行每行至少一例 · 曲库 10 首 · 示例 16 份 · 真实导入 · 不变式（互切镜像 / 名实一致 / 含有一致 / 一级内唯一）· 旧 type / typeLabel 逐值不变（只点名边角）·
     坏谱不抛错 · 真服务端全库按谱种 / 二级 / 乐器筛、/api/pub/cats 计数（X1–X7 18 项，修前 23b6b01 红 9/10）；单跑约 40 秒 */
  'tv_taxonomy',
  /* v69.8 D 组 · 录入（复核 N8 前两项，规格 §3.9）：时值沿用（简谱 / 五线谱 / 六线谱行，空格才沿用、附点不沿用、补足格按原样落、弱起 / 不完整 / 散拍不记不用、
     插入 / 组合时值清空、一步撤销、鼠标点音同样沿用、换谱清空、时值钮按沿用值亮）· 熟手序列与 v69.7 逐字节（指纹写死）· Delete 统一（按钮 / 键盘 / 命令面板同 song）（V1–V7 + E，两外壳；
     修前 cd08ca0 红 V1 / V4 / V6 / V7 等）；单跑约 1.5 分钟 */
  'tv_v698in',
  /* v69.8 A 组 · 歌词音节 col.syl（连字符 / 延长线：MusicXML 导入导出、填词框 / 智能填词 / 歌词浮条、五线谱与简谱刻版、落地页节选）+ 倚音斜线 grace.slash
     （长 / 短倚音导入导出与弹窗、五线谱倚音按时值画符尾 / 符杠）· 老谱零变化（L1–L8 / G1–G4，修前 cd08ca0 红 39/48；V698_BASE 给基线页时另对拍 L8b）；单跑约 1 分钟 */
  'tv_v698lyr',
  /* v69.8 B 组 · 播放与速度（复核 T6 / T3② / F3 后半 / E8 前半）：曲中速度 mea.tempos（导入 / 往返 / 分段变速播放 / MIDI FF 51 / 刻版位置 / 此处变速两外壳）·
     纯五线谱页头速度挪到首行谱表上方 · 同音重奏 col.tieSlur · 真踏板 / 渐强逐音插值 / 跳音重音 / 延长号 / 长倚音；Z 段与 cd08ca0 对拍（老谱谱面 / MusicXML 零差异、播放只按设计变化）；
     （Z / T / S / P / E 共 22 项，修前 cd08ca0 红 18 项）；单跑约 3 分钟 */
  'tv_v698play',
  /* v69.8 C 组「记谱与首行名」（规格 docs/spec-2026-11-v698.md §3.6–§3.8；复核 T4 / N4 / E5）：O 八度谱号 song.voxClefOct（男高音高音谱号下加 8：音位 / clef8 几何、导入导出 clef-octave-change、
     新建四部合唱、两入口同结果、插删声部与 migrate、MIDI 不变）· X 按声部移调 song.voxTransp（单簧管＋钢琴 / 古典吉他＋人声导入导出、调号与符头几何、换调、分谱）·
     R 首行声部名 song.rowNames / voxShort（首行全称续行简称、括号左缘几何、花括号组居中、缩进 ind0 / ind1、排版浮层两外壳、往返与第三方默认）·
     Z 老谱零变化（16 预设 + 曲库 + 压力小样的离屏谱面 / MusicXML / MIDI 与 cd08ca0 逐字节同）；单跑约 2 分钟 */
  'tv_v698nota',
  /* v69.8 集成（四组接缝）：I1 导入的长倚音 → 播放 / MIDI 拍上奏出 · I2 首行名 + 曲中 / E8 速度 + 连字符 / 延长线同谱碰撞普查（含新类别 lyrhy / lyrext / rowname）·
     I3 移调 / 八度谱号声部上的倚音与同音重奏弧几何 · I4 时值沿用落在男高八度谱号行（键盘 / 鼠标，两外壳）· I5 全部新字段同时导出过 XSD、再导入逐项同 ·
     I6 首行名续行不变窄（曲库续行缩进 0、首行名不贡献页数）；单跑约 40 秒 */
  'tv_v698int',
  /* 分类升级 P1 谱库换成 7 个谱种（方案 docs/design-2026-11-taxonomy §四 / §七 / §九 / §十四 P1）：真服务端二百七十余首（首批 200）＋官网＋编辑器——
     官网 PYQ_PZ＝PQ_KIND＝接口三处同口径 · 一级 / 二级 / 乐器行 · 第 201 首以后 · 旧 id 别名 · 搜索样例与条件块 · 计数与可转 · 375×667 宫格几何 · 旧缓存 ·
     观看页 ?nota= · 编辑器新外壳谱友圈与旧外壳 / ?next=0 零差异 · 筛选抽屉 · 埋点 / 小程序 / 后台（Z0–Z11 29 项，修前 115bca4 全红）；单跑约 2.5 分钟 */
  'tv_libpz',
  /* v70.0 分类 P2a「新建：数据与组合」（规格 docs/spec-2026-11-v700.md §8.2–§8.4、§9）：
     A 组 tv_v700data——乐器表 28 键 / 6 种新乐器的谱名 · pzOf · 图标 · GM program、按音轨名认乐器、谱名拍板 11 / 22 后半、song.intent 存取往返（MusicXML / 本机 / .mtab / 云同步 / 真服务端）、
       换谱类 intent 改写、从已有音乐 6 种做法、搜索新词（D1–D7 20 项；零差异读 fixtures/v700data_base.json＝6d8d6f8）；单跑约 70 秒
     B 组 tv_v700new——新建面板 4 个新组合金表、?next=0 / 旧外壳零差异（fixtures/v700_base.json）、旋律用默认值、深链、刻版几何 G1–G8（两宽 × 两字体）、全部建谱路径写 intent、
       快捷键、点击数（N1–N10 85 项）；B 组建议 300 秒上限（并行时 ×1.5）
     C 组 tv_v700ex——示例 21 份按谱种分组 / 旧外壳 16 份零差异 / 5 份新示例数据 / build-library 门 ⑨–⑭ / 冷启动计数（E1–E5）
     集成 tv_v700int——跨组接缝（§9 ①–④ ⑥ ＋⑦）：6 种新乐器真实点击建谱 × GM program / 图标、合唱＋钢琴 / 器乐＋钢琴 MusicXML 往返（pyq-intent / pyq-instkey）、新组合换谱类 intent、
       示例做同款 → 云同步 → 真服务端发布 → 专题、官方谱口径、种子 × 最终导入导出器（I1–I6，修前 4a99faa 红 I1–I4 / I6）；单跑约 55 秒 */
  'tv_v700data', 'tv_v700new', 'tv_v700ex', 'tv_v700int',
  /* v70.1 分类 P2b「新建：第一步按谱种」（规格 docs/spec-2026-11-v701.md §14；共享 helper tests/lib/nfpick.js，零差异基线 fixtures/v701_base.json＝1122ea3）：
     A 组 tv_v701new——新建面板：形态表 PZ_FORMS / fmMatch / fmHome / fmApply 数据（P0）、点击数与几何（F1）、与 P2a 矩阵对拍（F2）、零差异与回滚（F3）、挪动的入口（F4）、
       字数（F5）、DOM（F6）、键盘（F7）、深链反推（F8）、上次（F9）、隐藏控件（F10）、旋律用（F11）、intent 与埋点（F12）、离屏不变量（F13）；单跑上限 450 秒
     B 组 tv_v701ent——入口：快速新建 ▾ 两组标题（Q1–Q3）、命令面板「新建：<谱种> <形态>」19 条（C1–C3）、新外壳谱友圈卡片指法调（K1）。
       B 组合并前文件不存在：run_all 打「跳过（不存在）」、不算失败 */
  'tv_v701new', 'tv_v701ent',
  /* v70.3 定位纠偏 ＋ 导入如实（方案 docs/plan-2026-11-foundation.md §3.1）：
     纠偏组 tv_v703fix——启动台 chip 行 data-sp 集合 / 新建面板常用 4 卡中性名 / 1280×800 与 375×667（窄窗 ＋ 手机）首屏不含考编 · 艺考 · 师范、「课堂」只在「课堂乐器」/
       官网首页与制谱页首屏 / 专题新名与搜索词往返 / flowNxAll 分流（旧外壳与 ?next=0 为假）
     互通组 tv_mxlsrc——MusicXML 导入台账：曲库 10 份 ＋ fixture ＋ 6 个探针按元素与取值域逐类「保留 / 重算 / 进报告」，静默丢 0、多报 0；震音 188 / 51 对点名；
       倚音第 4 个起 / 六线谱第二声部 / 房子编号 / 琶音探针；质量门 ③ 反例；C1 插入平移跨列引用、C2 null 小节导出（修前 3b9dd7c 红 S1–S4 / C1 / C2）；单跑约 9 秒 */
  'tv_v703fix', 'tv_mxlsrc',
  /* v70.4 双音震音 ＋ 批量改时值 ＋ 倚音加线 ＋ song.src（方案 docs/plan-2026-11-foundation.md §3.2）：刻版组 A / C / F 的断言加在已在 CORE 的 tv_trem / tv_grace / tv_v697col 里；
     互通与编辑组 tv_v704io——B 选区批量改时值保住小节总时值（改短补休止 / 改长吸收空白列 / 一步撤销 / 自由编辑不补）· D song.src 导入写入与 pyq-src 往返 · K 导入报告显示名 ·
       F 六线谱 forward 空拍补休止（34 项，修前 16de944 红 28 项）；单跑约 25 秒
     互通组 tv_extread——独立读取器门禁：music21 读导出的 MusicXML，逐谱表逐小节核时值＝拍号 / 声部数 / 音数（预设 16 ＋ 曲库种子 29 ＋ 两首震音曲现导入再导出）＋ XN 反例自检；
       依赖 python3 ＋ music21（CI 在 deploy.yml 里 pip 装、设 EXTREAD_REQUIRE=1：装不上就判红，不静默跳过；本机没有 music21 时跳过并退出 0）；单跑约 60–90 秒 */
  'tv_v704io', 'tv_extread',
  /* v70.5 同谱表双声部 a（规格 docs/spec-2026-11-v705.md §10.1）：
     A 组 tv_v705data——G0 计数闸（fixtures/v705_grep.json）· D 字段与清洗、hid 不变式 · S 改声部路径 · Y 谱表级同步 · C 伴奏取行与拒绝 · P 分谱 · K 分类（编辑器侧）·
       O v70.4 页面编辑后再开（fixtures/v705data_base.json，--write-base 由 git show 579ada0 生成）· R 旧版回落剥字段 · Z 无层谱零差异；单跑约 2–3 分钟
     B 组 tv_v705layer——N N9 前置 · I 导入夹具 F01–F27 · Q 导入报告 · K 分类接缝 · X 导出 · M MIDI · A 播放 · V v70.5 谱面＝v70.4；单跑约 1–2 分钟
     B 组 tv_perf2 P6c——分层钢琴 120 小节每笔帧时间 ≤ v70.2 ×1.15＋20ms、《侏儒》导入 ≤ v70.4 ×1.2：写在 P6 段里，随上面 SOLO 的「tv_perf2:P6」一起跑（集成删掉了只跑空段的「tv_perf2:P6c」一项）
     集成 tv_v705int——跨组接缝：30 份导入夹具的产物经 A 组分类 / 谱名（编辑器＝服务端）、分谱、改声部 / 配伴奏 / 换谱类路径后 voxLayerOk 与见证、导出再导入相等；两种外壳，单跑约 25 秒 */
  'tv_v705data', 'tv_v705layer', 'tv_v705int',
  /* v70.6 同谱表双声部 b（规格 docs/spec-2026-11-v705.md §12）：
     刻版组 tv_v706eng——开关 VOX_LAYER_DRAW / layerDrawOn 真值表 · 叠放判据 helper · G1–G16 几何断言（随刻版组各步加段）· G10 零差异守卫（classic / ?next=0 / 回滚副本＝7af5743）
     录入组 tv_v706input——G9 新外壳全程键盘写一小节两声部 · 撤销重做 · 弱起 / irr / 复拍子新建第二声部等长 · 声部开关与 Ctrl+Alt+1 / 2（快捷键只增）· 音轨树层挂宿主下 ·
       「新建第二声部」「拆成独立一行」· 旧外壳 / ?next=0 / 回滚副本零入口 · §12.4 编辑一致性 · v70.5 遗留四条（孤立 hid · 交叉手 voice ≥5 · 配伴奏单元判 · restBlank 吃 hid）· 措辞闸；
       基线页 git show 7af5743（本机现场比；CI 浅克隆取不到时读 fixtures/v706_ref_snap.json，deploy.yml 不补取）；单跑约 1–2 分钟
     集成 tv_v706int——接缝：「新建第二声部」的层在叠放下画对（符干 / 休止 / hid 不画 / 花括号）· 键盘写层 · 撤销重做 · 拆成独立一行回独立谱表 · 列热区上下分开 ·
       谱号副本接缝（吸收不超拍、按宿主让位）· v70.5 导入的分层夹具新外壳叠放、classic / ?next=0 回落（8 份＝7af5743 或快照）；单跑约 40 秒 */
  'tv_v706eng', 'tv_v706input', 'tv_v706int',
  /* v70.7 版面①（docs/plan-2026-11-foundation.md §3.5）版面组 A tv_v707font——SMuFL 力度 / 连音数字 / 指法字形 · 字体无关 · 内嵌字体子集 6 面 ≤60 KB ·
     导出内联 @font-face · 导出 PNG 与屏显文字度量一致；单跑约 15 秒 */
  'tv_v707font',
  /* v70.7 版面①确定性（方案 §3.5）：版面组 B tv_v707four——四处一致矩阵（新外壳 / 旧外壳 / 离屏 / 打印的断行与页数；固定版宽谱跨外壳跨视口同一版面）；单跑约 1 分钟 */
  'tv_v707four',
  /* v70.8（规格 docs/spec-2026-12-v708.md §4.1）五个新套件：主套件只加载 tests/v708/ 下的段文件并汇总，断言按组写在各自的段文件里（避免合并冲突）——
     tv_v708mark（mark_acc / mark_dyn / mark_art 记谱字段组 · mark_lay 版面组）· tv_v708rpt（rpt 记谱字段组）· tv_v708eng（eng 版面组）·
     tv_v708int（int 集成人 · int_a 记谱字段组）· tv_v708fn（fn 和弦引擎组 · io 互通并行线，包 b）。第 0 步空壳：tv_v708int 已有 I0 / N1 / N2（开一个页面，约 10 秒），
     其余 0 条断言、不开浏览器（约 1 秒）；tv_v708fn 属包 b，本轮不做也照样进 CORE（空壳零成本，包 b 加断言后自动进门禁） */
  'tv_v708mark', 'tv_v708rpt', 'tv_v708eng', 'tv_v708int', 'tv_v708fn',
  /* v70.9（规格 docs/spec-2026-12-v709.md §7.1）四个新套件：主套件只加载 tests/v709/ 下的段文件并汇总（复用 tests/v708/harness.js 的 runSuite），断言按组写在各自的段文件里——
     tv_v709eng（vert a 竖向组 · brk a 分页断行组 · tier c）· tv_v709jp（jp / fn / tab b 简谱组）· tv_v709int（int 集成人）· tv_v709io（io 互通线）。
     翻门：tests/v709/keys.js 的 GATED（0a 预置不变量 B2 Z′ Z′b F5 V7 V8a V12 V14 B7 JL1；其余由各组合入的同一提交加），没翻门的断言打 ℹ️ 实测值、记绿。
     第 0 步空壳：0 条断言、不开浏览器（约 1 秒）；各组第一个提交带断言，在第 0 步页上 V709_GATE=all 跑出修前红（§7.3）。CI 预算见规格 §7.6 */
  'tv_v709eng', 'tv_v709jp', 'tv_v709int', 'tv_v709io',
];
const suites = process.argv.slice(2).length ? process.argv.slice(2) : CORE;
/* v68.2 收尾 ENG-7：个别套件单独放宽超时（只防挂死，不放宽断言）。tv_newpanel 44 项（v68.2 迁移后新外壳 + 旧外壳两段：T4 / T16 / T19 / T22 / T28 / T37 各跑两遍）
   本机 4 核单跑 389–428 秒、CI 约 224 秒（a8c2089 实测 CI/本机 ≈ 0.58）——本机跑全量 run_all 时 300 秒必超时误红；给 600 秒，其余照旧 300 秒 */
const TIMEOUT = { tv_newpanel: 600000, tv_fixdensity: 450000, tv_deskscale2: 450000, tv_shellflow: 450000, tv_perf2: 900000, tv_pgbrk: 600000, tv_pgbrk_ui: 450000, tv_parts: 600000, tv_parts_ui: 450000, tv_textbudget: 600000, tv_v688: 300000, tv_smart: 600000, tv_inplace: 600000, tv_v698play: 600000, tv_v700new: 300000, tv_v701new: 600000, tv_v701ent: 450000, tv_extread: 450000, tv_v705data: 450000, tv_v705layer: 300000 };   /* v68.6 tv_parts 本机单跑约 175 秒（PAZ：两套外壳 × 28 份谱 × 基线 / 被测两页 ＋ 手机；收尾加 PA4f 模糊测试与 PA13 两套外壳），留余量；tv_parts_ui 单跑约 80 秒（两页并行） */   /* v68.2：后三个两段（classic + flow）本机负载高时 220–270 秒，留余量防误红 */   /* v70.1：tv_v701new 单跑约 148 秒、负载高时测到 477 秒（超原 450 秒）→ 600 秒；tv_v701ent 两段（新形态 ＋ 回滚副本）→ 450 秒 */   /* v70.4：tv_extread 单跑 60–90 秒、以 music21 解析（CPU）为主，并行负载高时会翻几倍 → 450 秒 */
/* v68.4：tv_perf2 本机单跑 512 秒（含 P6 计时段；PERF=0 时 391 秒）——收尾 PERF-5 拆成三段（见 CORE），每段 900 秒上限（本机前两段合计 601 秒、单段不超过约 6 分钟，留 2.5 倍以上；只防挂死） */

/* v69.1 并行（负责人 2026-10-24：Actions 额度用完，压缩 CI 时长）：
   · 每个并行槽一个独立 TMPDIR——各套件写 os.tmpdir() 的基线 / 临时文件（同名如 parts_ref_*.html）互不覆盖；
   · SOLO＝带绝对计时断言的套件（开机 / 首播 / 打开构建器 / 排版耗时 / 导览定时），等并行段跑完后再逐个单独跑，计时口径与串行相同；
   · 超时只防挂死：并行时两路分 CPU，上限 ×1.5，断言一条不放宽。 */
const JOBS = Math.max(1, parseInt(process.env.JOBS, 10) || 1);
const SOLO = new Set(['tv_perf', 'tv_perf2:P6', 'tv_playperf', 'tv_chordeng', 'tv_flowdef', 'tv_header', 'tv_parts']);   /* v70.5 P6c 写在 P6 段里（计时），随 tv_perf2:P6 单独跑 */
const SLOW = JOBS > 1 ? 1.5 : 1;

const runOne = (s, tmp) => new Promise(resolve => {
  /* v68.4 收尾 PERF-5：「套件名:段」＝只跑这几段（传 env ONLY 给套件，如 tv_perf2:P6） */
  const ci = s.indexOf(':'), nm = ci > 0 ? s.slice(0, ci) : s, only = ci > 0 ? s.slice(ci + 1) : '';
  const f = nm.endsWith('.js') ? nm : nm + '.js';
  if (!fs.existsSync(f)) { console.log('⚠️  跳过（不存在）: ' + s); return resolve(null); }
  const env = Object.assign({}, process.env, only ? { ONLY: only } : {}, tmp ? { TMPDIR: tmp } : {});
  /* v67.3 单套件超时 180→300 秒：tv_deskscale2 多视口真实点击单跑 107–143 秒，CI 负载下离 180 秒上限太近（超时只防挂死，不放宽断言） */
  const timeout = Math.round((TIMEOUT[s] || TIMEOUT[f.replace(/\.js$/, '')] || 300000) * SLOW);
  execFile('node', [f], { encoding: 'utf8', env, timeout, maxBuffer: 64 << 20 }, (e, stdout, stderr) => {
    let out = stdout || '', code = 0;
    if (e) { code = typeof e.code === 'number' ? e.code : 1; out = (stdout || '') + (stderr || ''); }
    resolve({ s, out, code });
  });
});

let fail = 0, ran = 0;
const failed = [];
const report = r => {
  if (!r) return;
  ran++;
  const { s, out, code } = r;
  // 失败判定：子进程非零退出 || 输出含 ❌（各套件失败断言的统一标记）|| 无任何输出（崩溃）。
  // 不强制要求 PASS/NO ERRORS 标记——部分老套件仅逐行打 ✅（如 tv_brace）。
  const bad = code !== 0 || /❌/.test(out) || !out.trim();
  console.log((bad ? '❌ FAIL' : '✅ pass') + '  ' + s + (code ? '  exit=' + code : ''));
  /* v70.8 第 0 步（规格 §5.3-3a）：通过的套件也回显「ℹ️ … 快照放行 / 现场重生」行（snap_src.js / v708_snap.js 打的），CI 日志里能看到哪些段按同页放行、哪些现场重生了基线；
     v70.9 第 0 步验收第 1 轮 F4：同样回显 tv_v697col 的「ℹ️ J_CAP 实测」行（J6 / J7 / T4 的上限取本机实测、无余量，推送后要从 CI 日志读 CI 浏览器下的实测值） */
  out.split('\n').filter(l => /^ℹ️ .*(快照放行|现场重生)|^ℹ️ J_CAP 实测/.test(l)).slice(0, 12).forEach(l => console.log('    ' + l.slice(0, 600)));
  if (bad) {
    fail++; failed.push(s);
    out.split('\n').filter(l => /❌|Error|error:|throw/.test(l)).slice(0, 6).forEach(l => console.log('    ' + l));
  }
};

(async () => {
  const t0 = Date.now();
  if (JOBS === 1) { for (const s of suites) report(await runOne(s, '')); }
  else {
    const par = suites.filter(s => !SOLO.has(s)), solo = suites.filter(s => SOLO.has(s));
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq-runall-'));
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(JOBS, par.length) }, async (_, w) => {
      const tmp = path.join(base, 'w' + w); fs.mkdirSync(tmp, { recursive: true });
      while (next < par.length) report(await runOne(par[next++], tmp));
    }));
    if (solo.length) console.log('—— 计时套件单独跑（' + solo.join(' ') + '）');
    for (const s of solo) report(await runOne(s, ''));
    try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {}
  }
  const min = ((Date.now() - t0) / 60000).toFixed(1);
  if (fail) console.log('\n失败套件：' + failed.join(' '));
  console.log('\n' + (fail ? ('❌ ' + fail + '/' + ran + ' 套件失败') : ('✅ 全部 ' + ran + ' 套件通过')) + '（JOBS=' + JOBS + '，' + min + ' 分钟）');
  process.exit(fail ? 1 : 0);
})();
