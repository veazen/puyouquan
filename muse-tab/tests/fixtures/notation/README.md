# 记号覆盖夹具（`tests/fixtures/notation/`）

v70.8 第 0 步建立（`docs/spec-2026-12-v708.md` §5.3 第 5 项，版面组）。命名与口径见 `docs/notation-coverage.md`：前缀 `jp` 简谱 · `st` 五线谱 · `tb` 六线谱 · `fn` 功能谱；谱数据是 `.json`（单首、v:3），导入类是 `.musicxml`；同名的 `.json` 与 `.musicxml` 服务同一行。

- **全部由 `gen.js` 生成**：`node muse-tab/tests/fixtures/notation/gen.js` 写入（同时写 `../v708/`），`--check` 只比对（逐字节相同退出 0）。纯 Node、无依赖、无时间戳。改夹具只改 `gen.js` 再重跑，不手改生成物。
- 谱数据口径与 `index.html` 相同：`deg / acc / oct` 相对调主音（`keyRefOf`：60＋主音音级，大于 66 减 12；G 调主音是 G3），由 `spell()` 按 `importMusicXML` 的 `spellOf` 同一公式算出；`keyTo` 之后按新调。
- MusicXML：4.0、`divisions`＝24，全部过 `tests/fixtures/xsd`（`xmllint --noout --schema`），music21 10.5.2 读入每小节时值＝拍号。`<software>` 不含「谱友圈」（不走自家导出的 ownSw 分支）。文件头有注释，写了源谱印了什么、v70.7 实测与 v70.8 期望。
- 「v70.7 实测」都是在 `323b1c8`（线上 v70.7）页面里跑出来的（新外壳，导入 `importMusicXML`、五线谱变音取 `staffColPlan(mi, vi).accs`、播放顺序取 `playOrderOf`）。所有 `.json` 在 v70.7 上 `loadSong(migrate(…))`＋`render()` 无页面错误、`beatErrors()` 为空；新字段（`accShow` `dyn2` `artic2` `voltaNo` `rptN` `navTxt` `accCour`）v70.7 忽略。
- 简谱「按 GB 读」＝临时记号在本小节、同级数同八度（键 `deg:oct`，与规格 §2.8 `jpAccPlan` 同键）内有效；下文的「读错」都按这条数。

## 一览

| 文件 | 来源 | 用于 | notation-coverage 行 |
|---|---|---|---|
| `jp_acc_carry.musicxml` / `.json` | 重造（原 `audit704/acc.musicxml`） | JP1 / J1（tv_v708mark） | :51 小节内临时记号进位 |
| `jp_acc_courtesy.musicxml` | 新 | T14＋JP1 导入半 / A3 | :52 提示性临时记号（简谱） |
| `st_acc_courtesy.musicxml` | 新 | T14 导入 / A3、G6 只差括号 | :113 提示性临时记号 |
| `st_dyn_multi.musicxml` / `.json` | 新 | T7 / D2 D3（导入）、D4 D5（数据） | :168 一个音挂多个力度 / 表情 |
| `st_artic_combo.musicxml` / `.json` | 新 | T8 / R3（导入）、R2 R4 R5（数据） | :151 组合演奏法 |
| `st_volta_multi.musicxml` | 新 | F3 / V2 V2b V3 V5 V7、导入 | :178 第三房 /「1, 2」房 / ×3 |
| `jp_volta_multi.json` | 新 | F3 简谱显示 / V2 V2b V5、播放 | :76 第三房 /「1, 2」房 / ×3 |
| `jp_staccato.json` | 新 | JP2 / S1 | :69 跳音 |
| `tb_staff_tuplet.json` | 新 | TB1 / E1 | :251 连音数字 |
| `tb_fermata.json` | 新 | TB1 / E1 | :236 延长号 |
| `tb_alltech.json` | 重造（原 `audit704/tab/` 全技法） | TB1（M7 M8）/ E1、TB4（M9）/ E2，TB2 / TB3 / TB6 现象 | :251、技法各行 |
| `tb_preset_fix.json` / `tb_preset_fix_duet.json` | 重造（原 `audit704/tab/preset_fix.js`） | TB11 / E4 | 技法合法性（`tb_tech_legal`） |
| `tb_ms_gtr.musicxml` | 重造（原 `audit704/tab/ms/ms_gtr.musicxml`） | TB7 导入侧（v70.9） | 第三方吉他谱导入 |
| `fn_audit_func.json` | 重造（原 `audit704/func/presets_func.js` makeFuncAudit） | FN1 / FN2 / F2（tv_v708fn，v70.8b） | :281–:283、:290 |
| `fn_audit_chord.json` | 重造（同上 makeChordAudit） | FN9 / FN12（版面，v70.9 / v71.x） | 纯和弦谱小节格、反复 / 房子 / 𝄋 / 排练号 |
| `jp_phrase_breaks.json` | v70.9 新（9 首简谱示例的数据拷贝） | a 分页断行组 B3（v70.9 规格 §2.10.4） | :92 按乐句断行 |
| `jp_arc_clear.json` | v70.9 新 | b JA1（M14）/ 普查 J6 | :60 连音线 / 连音弧避让 |
| `jp_hairpin.json` | v70.9 新 | b JP6 / 普查 J4 | :73 力度发夹 |
| `jp_dots.json` | v70.9 新 | b JG1（M17） | :55 附点 |
| `jp_double_dot.json` | v70.9 新 | b JG2（M18） | :56 双附点二分 / 全音符 |
| `jp_rest_compound.json` | v70.9 新 | b JG3（M19） | :58 复拍子休止 0· |
| `jp_choir_bracket.json` | v70.9 新 | b JB1–JB3（JP4） | :89 合唱方括号 |
| `jp_anno_up.json` | v70.9 新 | b JC1（登记 C14） | — |
| `jp_plain_rows.json` | v70.9 新 | b JS2 | — |
| `fn_upper_band.json` | v70.9 新（两个 case） | b FN1 / FN2 / FN3（M15 / M16）、G-21 | 功能谱上方记号带 |
| `fn_staff_high.json` | v70.9 新 | FN10（M15） | :298 和弦框避让高音加线 |
| `tab_chord_marks.json` | v70.9 新 | b TB2（普查 T4） | — |
| `jp_dense_diag.json` | v70.9 新 | b TB1（登记 C18） | — |
| `tb_strum.json` / `tb_strum_mute.json` | v70.9 新 | 互通线 IO1–IO3 / IO8 | :226–:228 扫弦 / 琶音 / 切音 |

---

## jp_acc_carry（JP1 显示半 / J1）

断言 J1：按 GB 读简谱读出的音高＝`voxMidi`（含和音、含 G 调样例）；J2：没补 ♮ 的列宽不变。

**`.musicxml`**（3/4，五线谱源谱只在需要处印变音）：m1 F♯4 F♮4 G♯4 G♯4 B♭4 B♮4（原探针的 6 个音）· m2 F4 F♯4 F5 F♮4 E4 D4 · m3 和音 A4+C♯5、C♮5、和音 F♯4+A4、F♮4、G4 · m4 F♯4、和音 D4+F♮4（还原在附加音上）、A4 B4 C5 · m5 起 G 大调 F♮4 F♯4 C♯5 C♮5 B4 A4 · m6 和音 D5+F♮5、F♯5、G5、休止。

- v70.7 导入后五线谱：源谱印的引擎都印（不需要 accShow）。切简谱（照数据印）：`♯4 4 ♯5 ♯5 ♭7 7 | 4 ♯4 4̇ 4 3 2 | 6[♯1̇] 1̇ ♯4[6] 4 5 | ♯4 2[4] 6 7 1̇ | ♭7 7 ♯4̇ 4̇ 3̇ 2̇ | 5̇[♭7̇] 7̇ 1̈ 0`，按 GB 读错 **9** 处：1.2、1.6、2.4、3.2、3.4、4.2（附加音）、5.2、5.4、6.2。
- v70.8 期望：导入把显式还原存 `acc:'n'`（D-5）并照印 → 读错 0。**注意**：这里的还原经导入已是 `'n'`，`jpAccPlan`「acc 为空而表里是升降时补 ♮」的逻辑测不到——J1 的变异实证（去掉补 ♮ 应红）用 `.json`。

**`.json`**（简谱，v70.7 导入口径的数据：还原存成空）：m1–m4 同上；m5 `F4 acc:'n'`、G♯4、G♯4、G4、A4、B4（`'n'` 照印、同号不省略、G4 补 ♮）；m6（`keyTo:'G'`）、m7 同上 m5、m6。

- v70.7 渲染：`… | ♮4 ♯5 ♯5 5 6 7 | ♭7 7 ♯4̇ 4̇ 3̇ 2̇ | 5̇[♭7̇] 7̇ 1̈ 0`，按 GB 读错 **10** 处：1.2、1.6、2.4、3.2、3.4、4.2（附加音）、5.4、6.2、6.4、7.2。
- v70.8 期望（`jpAccPlan`，`dedup` 缺省关）：上面 10 处前面补 ♮（`♮4 ♮7 ♮4 ♮1̇ ♮4 [♮4] ♮5 ♮7 ♮4̇ ♮7̇`），其余照数据印（第二个 ♯5 照印、`'n'` 照印、不同八度的 4̇ 不补）；读错 0。没补 ♮ 的列宽与 v70.7 相同。
- 续音（跨小节连音线进来的音）的口径有开放点，单列在 `../v708/jp_acc_tie.json`，本夹具不含续音。

## jp_acc_courtesy.musicxml（T14＋JP1 导入半 / A3）

4/4；m6 起 G 大调。断言 A3：导入后切简谱，源谱印了变音的音，简谱都要印出（按调内级数换算）；`'n'` 计数；导入后无 `_accSrc` 键。

| 音 | 源谱印 | v70.7 实测（数据 → 简谱） | v70.8 期望（数据 → 简谱 / 五线谱） |
|---|---|---|---|
| 1.3 F♯4 | ♯ | `#` → ♯4 | 不变 |
| 2.1 F4 | ♮（提示：上一小节同位置） | `''` → 4（丢） | `'n'`＋`accShow:1` → ♮4 / ♮ |
| 3.3 B4 | ♮（多余还原） | `''` → 7（丢） | `'n'`＋`accShow:1` → ♮7 / ♮ |
| 4.2 G♯4 | ♯ | ♯5 | 不变 |
| 4.4 G4 | ♮（必需） | `''` → 5（**按 GB 读错**） | `'n'`（五线谱引擎本来就印，不写 accShow）→ ♮5 / ♮ |
| 5.1 G4 | (♮)（cautionary＋parentheses） | `''` → 5，skip.other `accidental` 1 | `'n'`＋`accShow:2` → (♮)5 / (♮)，不再计数 |
| 6.1 F5（G 调） | ♮（必需） | `b` → ♭7̇ | 不变 |
| 7.1 F♯5（G 调，调内） | ♯（提示） | `''` → 7̇（丢） | `''`＋`accShow:1` → **♮7̇**（简谱按调内记号）/ ♯ |
| 8.1 C♯5 | ♯ | ♯4̇ | 不变 |
| 8.3 C5 | ♮（必需） | `''` → 4̇（**按 GB 读错**） | `'n'` → ♮4̇ / ♮ |
| 9.1 C5 | ♮（提示） | `''` → 4̇（丢） | `'n'`＋`accShow:1` → ♮4̇ / ♮ |

v70.8 合计：`'n'` 6 处、`accShow` 5 处（其中 2 一处）；v70.7 五线谱丢 5 处、简谱按 GB 读错 2 处。

## st_acc_courtesy.musicxml（T14 导入 / A3，含 G6）

4/4 高音谱表；m11 起 G 大调；m13–m14 有第二声部（导入成层 `voxLayer:[null,1]`）。断言 A3：「源谱印的 ⊆ 引擎印的 ∪ accShow」（记号与括号一起比），显式还原在调内存 `'n'`。

| 音 | 源谱印 | v70.7 实测 | v70.8 期望 |
|---|---|---|---|
| 1.1 F♯4 | ♯ | 印 ♯ | 不变 |
| 2.1 F4 | ♮（提示：上一小节同位置，R1 类） | 不印（丢） | `'n'`＋`accShow:1` → ♮ |
| 3.1 F♯5 / 3.3 F4 | ♯ / ♮（提示：同小节另一八度，R2 类） | ♯ / 不印（丢） | 3.3：`'n'`＋`accShow:1` |
| 4.1 B4 | ♮（多余还原） | 不印（丢） | `'n'`＋`accShow:1` |
| 5.2 C♯5（连到 m6） | ♯ | 印 ♯ | 不变 |
| 6.1 C♯5（续音） | 不印 | 不印 | 不变 |
| 6.2 C5 | ♮（提示：连音线之后） | 不印（丢） | `'n'`＋`accShow:1` |
| 7.1 / 7.3 G♯4 | ♯ / 不印 | ♯ / 不印 | 不变（对照：不应写 accShow） |
| 8.1 G4 | (♮)（cautionary＋parentheses） | 不印，skip.other `accidental` 1 | `'n'`＋`accShow:2` → (♮)，不再计数 |
| 9.1 和音 E4+G♯4 | ♯（附加音） | 印 ♯ | 不变 |
| 10.1 和音 E4+G4 | ♮（附加音，提示） | 不印（丢） | `adds[0]`：`'n'`＋`accShow:1` |
| 11.1 F5（G 调） | ♮（必需） | `acc:'b'`，印 ♮ | 不变 |
| 12.1 F♯5（G 调，调内） | ♯（提示） | 不印（丢） | `''`＋`accShow:1` → ♯ |
| 13 宿主 1 C♯5 / 层 2 C♯5 | ♯ / ♯（声部 2 第 2 拍再印） | ♯ / 不印（两声部共用进位表，丢） | 宿主不变；层：引擎（G6）印 (♯)、源谱无括号 → `accShow:1` → ♯ |
| 14 宿主 1 / 层 1 C♯5（同起拍同度） | ♯ / 不印 | ♯ / 不印 | 不变（一个记号管两个符头，不写 accShow） |

v70.8 合计：`'n'` 6 处（2.1 3.3 4.1 6.2 8.1 10.1 附加音）、`accShow` 8 处（再加 12.1 与 13 层；8.1 为 2）。v70.7：源谱印了、引擎没印 8 处，只有 8.1 被计数。另：v70.7 切简谱时 6.2 按 GB 读错（续音照印 ♯1̇，后面的 1̇ 被读成 ♯1̇，见 `../v708/jp_acc_tie.json`）。

## st_dyn_multi（T7 / N5）

**`.musicxml`**（D2：发夹同列、`lossy.tdyn`＝`lossy.wedge`＝0；D3：剥掉 `dyn2` / `dyn2To` 后与 v70.7 导入的差异恰是 v70.7 点名处）：都是两两组合，没有第三个记号。

| 小节 | 源谱（第 1 个音挂的记号） | v70.7 实测 | v70.8 期望 |
|---|---|---|---|
| m1 | f＋渐强（先力度，止于第 3 音） | 1.1 `dyn:f`；1.2 `dyn:'<'` → 1.3（后移，lossy.wedge） | 1.1 `dyn:f, dyn2:'<', dyn2To:{mi:0,ci:2}` |
| m2 | 渐弱＋p（**先发夹后力度**） | 2.1 `p`；2.2 `'>'` → 2.3（后移） | 2.1 `dyn:p, dyn2:'>', dyn2To:{mi:1,ci:2}`（规整：力度在首槽） |
| m3 | mp＋dolce | `mp`，`anno:dolce`（lossy.tdyn） | `dyn:mp, dyn2:dolce` |
| m4 | espress.＋pp（先文字） | `pp`，`anno:espress.` | `dyn:pp, dyn2:espress.` |
| m5 | mf＋cresc. 虚线（止于 m6 第 1 音） | `mf`，`anno:cresc.`；虚线没挂上（skip.other `dashes` 1） | `dyn:mf, dyn2:cresc., dyn2To:{mi:5,ci:0}`，dashes 不计数 |
| m7 | f＋rit. | `f`，`anno:rit.` | `dyn:f, dyn2:rit.`（t 类，位置照现状） |
| m8 | 对照：p；第 3 音起渐强到第 4 音 | 8.1 `p`；8.3 `'<'` → 8.4 | 不变 |
| m9 | sfz＋渐弱（到第 2 音） | 9.1 `sfz`；9.2 `'>'`（单音，后移） | 9.1 `dyn:sfz, dyn2:'>', dyn2To:{mi:8,ci:1}` |

v70.7 报告：`lossy.tdyn` 4（m3 m4 m5 m7）、`lossy.wedge` 3（m1 m2 m9），warn「与力度同位置的文字力度 4 处改为文字标注、与力度同音的渐强渐弱 3 处后移一个音」。

**`.json`**（已规整的合法数据，D4 播放 / MIDI 按类别序、D5 导出两条 `<direction>` 往返、C1 显示）：1.1 f＋`<`（到 1.3）· 2.1 p＋`>`（到 2.3）· 3.1 mp＋dolce · 4.1 mf＋cresc.（跨小节到 5.1）· 6.1 f＋rit. · 7.1 sfz＋`>`（到 7.2）· 8.1 pp 单独。不合格的终点（D6）在 `../v708/dyn_bad_to.json`，第三个记号与单音发夹在 `../v708/dyn_third.musicxml`。

## st_artic_combo（T8）

**`.musicxml`**（导入、R3）：符干朝上的音记号在下（`placement="below"`，顿强 `type="down"`），朝下的在上。

| 小节 | 源谱 | v70.7 实测（artic；计数） | v70.8 期望（artic＋artic2；计数） |
|---|---|---|---|
| m1（下） | 跳＋重 / 保持＋重 / 跳＋顿强 / 保持＋顿强 | stacc / tenuto / stacc / tenuto；accent 2、strong-accent 2 | {stacc, accent} {tenuto, accent} {stacc, marcato} {tenuto, marcato}；0 |
| m2（上） | 同 m1 | 同 m1；accent 2、strong-accent 2 | 同 m1；0 |
| m3 | detached-legato（下 / 上）、保持＋跳（两个元素）、短跳＋重（上） | 无 / 无 / stacc / staccatissimo；detached-legato 2、tenuto 1、accent 1 | {tenuto, stacc}×2（拆开）、{stacc, tenuto}、{staccatissimo, accent}；0 |
| m4 | 短跳＋顿强（下 / 上）、**重＋顿强**、**跳＋短跳**（同组） | staccatissimo×2、accent、staccatissimo；strong-accent 3、staccato 1 | {staccatissimo, marcato}×2、accent、staccatissimo；strong-accent 1、staccato 1（同组第二个照旧计数） |
| m5 | 单个：顿强（下）、重（下）、保持（下）、顿强（上） | marcato / accent / tenuto / marcato | 不变（下方用 `*Below` 字形，D-32） |

v70.7 skip.other 16（accent 5、strong-accent 7、tenuto 1、staccato 1、detached-legato 2）→ v70.8 期望 2。往返（R3）：{tenuto, stacc} 导出写 `<detached-legato/>`，其余写两个元素。

**`.json`**（R2 叠放几何、R4 播放系数相乘、R5 旧外壳）：

| 列 | 位置 | artic / artic2 | 期望字形（SMuFL） |
|---|---|---|---|
| 1.1–1.4 | 下 | tenuto+stacc · stacc+accent · stacc+marcato · tenuto+accent | articTenutoStaccatoBelow E4B3 · articAccentStaccatoBelow E4B1 · articMarcatoStaccatoBelow E4AF · articTenutoAccentBelow E4B5 |
| 2.1–2.4 | 上 | 同上 | …Above：E4B2 · E4B0 · E4AE · E4B4 |
| 3.1–3.4 | 下 | tenuto+marcato · staccatissimo+accent · staccatissimo+marcato · accent | articMarcatoTenutoBelow E4BD · 手工叠放 · 手工叠放 · articAccentBelow E4A1 |
| 4.1–4.4 | 上 | 同 m3（末一个是 marcato） | articMarcatoTenutoAbove E4BC · 手工 · 手工 · articMarcatoAbove |
| 5.1 / 5.2 | 下 | marcato · tenuto | articMarcatoBelow E4AD · articTenutoBelow E4A5（D-32） |
| 5.3 / 5.4 | 上 / 下 | **槽位反写** accent+stacc · marcato+tenuto | E4B0 · E4BD（叠放按组、不按槽位） |

手工叠放：A 组（点 / 横线 / 楔）贴符头，B 组（重音 / 顿强）在外，间距 0.25 线距。v70.7 只画 `artic`（下方仍用 Above 字形）。

## st_volta_multi.musicxml（F3 导入 / V2 V2b V3 V5 V7）

段 A m1–m4：反复，m3 房子「1, 2.」（stop＋反复线），m4「3.」（discontinue）· 段 B m5–m8：m6「1.」、m7「2.」各带反复线，m8「3.」开口 · 段 C m9–m10：反复 `times="3"` · 段 D m11 𝄋、m12 words「To Coda」、m13 words「D.S. al Coda」（双细线）、m14 ⊕、m15 终止线。

- v70.7 实测：skip.other「房子编号」3（`voltaBy`：「1, 2」1 处按第 1 房、「3」2 处按第 2 房）；m3 `volta:1` m4 `volta:2` m6 `1` m7 `2` m8 `2`；m10 只有 `repeatEnd`（times 不读、不计数）；m13 `ds`＋`sectionBar`，导航文字回到默认。播放：`0,1,2,0,1,3,4,5,4,6,4,6,7,8,9,8,9,10,11,12,10,13,14`。
- v70.8 期望数据：m3 `voltaNo:[1,2], volta:1`；m4 `voltaNo:[3], volta:2`；m6 `volta:1`、m7 `volta:2`（单元素 ≤2 不写 voltaNo）；m8 `voltaNo:[3], volta:2`；m10 `rptN:3`；m13 `navTxt:'D.S. al Coda'`；房子编号不再计数。
- v70.8 期望谱面：m3 印「1, 2.」并在反复线处收钩；m7 与 m8 是**两条**括线（V2b，`voltaKey` 不同）；m10 反复线上方「×3」。
- v70.8 期望播放（0 起）：`0,1,2,0,1,2,0,1,3,4,5,4,6,4,7,8,9,8,9,8,9,10,11,12,10,13,14`。
- **规格冲突（请实现时定）**：段 B 的第 1、2 房按 §2.6 只写回落值 `volta`，同段第 3 房有 `voltaNo:[3]`（T＝3）。若照 D-13「旧 volta 1→[1..T−1]、2→[T]」解释，第 2 遍会进第 1 房、第 3 遍第 2 房与第 3 房都进——错。建议：同一段只要有房子带 `voltaNo`，旧 `volta` 按字面 1→[1]、2→[2]；D-13 的映射只用于整段都是旧 volta、T 来自 `rptN` 的情形（`../v708/rpt_paths.json` Va / Vb 各管一种）。

## jp_volta_multi.json（F3 简谱）

简谱、4/4、11 小节：m1–m4 段 A（m3 `voltaNo:[1,2]` `volta:1` 反复线；m4 `voltaNo:[3]` `volta:2` `fine`）· m5–m8 段 B（m6 `volta:1` 反复线、m7 `volta:2` 反复线、m8 `voltaNo:[3]` `volta:2`）· m9–m10 段 C（m10 反复线＋`rptN:3`）· m11 `dc`＋`navTxt:'D.C. al Fine'`。

- v70.7：房号只到「1.」「2.」，m7–m8 合成一条括线（回落值同为 2），没有「×3」，m11 印「D.C.」；播放 `0,1,2,0,1,3,4,5,4,6,4,6,7,8,9,8,9,10,0,1,3`。
- v70.8 期望：m3「1, 2.」收钩、m4「3.」开口、m6「1.」m7「2.」各收钩、m8「3.」独立一条（有起点竖钩与编号）、m10「×3」、m11「D.C. al Fine」；播放 `0,1,2,0,1,2,0,1,3,4,5,4,6,4,7,8,9,8,9,8,9,10,0,1,3`（D.C. 跳回后只奏含 T＝3 的房子，到 Fine 止）。段 B 同上面的规格冲突。

## jp_staccato.json（JP2 / S1）

简谱 4/4：m1 2̇（不带跳音，对照）· 2 跳 · 2̇ 跳 · 2̈ 跳 · m2 5 顿音 · 5̇ 顿音 · 3̣ 跳 · 休止 · m3 八个八分音符全带跳音（含 1̇）· m4 5（`oct:3`，三层高音点）跳 · ♯4 跳 · 和音 1[3 5] 跳 · 6（`oct:-2`）跳。

- v70.7：跳音是圆点 r1.6，与高音点 r1.5 同形；m1 第 1 列的高音点 cy 169.5、第 2 列的跳音 cy 170.0，纵向只差 0.5px（「2̇」与带跳音的「2」分不出来，复核 JP2）。
- v70.8 期望：跳音改 `articStaccatissimoWedgeAbove`、顿音改 `articStaccatissimoStrokeAbove`（U+E4AA），不再是 circle，叠在八度点组上方、纵距 ≥4px（含 3 层高音点）。

## tb_staff_tuplet.json（TB1 / E1）

独奏谱（`tabStaff:true`），4/4：m1 八分三连×2（第二组是双音）· m2 四分三连（2 拍、无符杠）＋十六分六连（`tup:6`）· m3 十六分三连×2＋十六分五连（`tup:5`）＋高把位八分三连（1 弦 12/15/17 品，联排五线谱在谱表上方多条加线）· m4 中间是休止的八分三连。

- v70.7：TAB 印 9 组（`data-tupn`：3 3 | 3 6 | 3 3 5 3 | 3），联排五线谱 0 组。
- v70.8 期望：联排五线谱同样 9 组、同一小节两边组数相等、Δx＝0；整组在同一符杠组下只写数字（符杠一侧），否则画弧，弧基线让过本组最高墨迹。

## tb_fermata.json（TB1 / E1）

独奏谱，4/4：m1 单音、Am 和弦（带和弦名）各一个延长号 · m2 1 弦 12 品二分音符（联排五线谱上方加线）、休止列、小节末的四分音符各一个 · m3 三连音最后一个音、末尾双音二分音符各一个。

- v70.7：TAB 7 个 `fermataAbove`，联排五线谱 0 个。
- v70.8 期望：联排五线谱 7 个，画在 min(谱表顶线, 本列最高墨迹) 上方。

## tb_alltech.json（重造：全技法，每小节一项）

独奏谱 4/4，小节号与复核报告一致：M1 击弦 3 弦 2→4、勾弦 4→2、滑弦 1 弦 5→7 · M2 两音推弦 2 弦 8→9 品（半音）、单音推弦 full、1/2、回落 bd · M3 P.M.（6 弦空弦两个八分，`tk` 指相邻同弦同品）、let ring、揉弦 · M4 自然泛音 6 弦 7 品 / 5 弦 5 品 / 1 弦 12 品、人工泛音 A.H. · M5 点弦 `tp`（`tk:{mi:4,ci:1,si:1}`）接击弦 · M6 C 和弦扫弦 d / u / 切音 / u / 琶音 arp / arpd · M7 三连音 3 组 · M8 延长号 · M9 前倚音带 `tks:['h']`＋纯连音线（1 弦空弦、`tk` 无 `tech`）· M10 su / ou / sd / od、死音 ×、拍弦。

v70.7 实测（复现复核报告）：TAB 三连 3 组、延长号 1 个，联排五线谱 0（TB1）；MusicXML `bend-alter` 依次 2 2 1 2——M2 第 1 音半音推写成 2（TB6①）；`<arpeggiate>` 0（TB2）；`<tie>` 0（TB4）；MIDI M4 为 47 50 60 76（按品音，TB3），M9 1 弦空弦 64 起音两次（TB4）。v70.8 期望：E1 M7 / M8 两边相等；E2 M9 纯 `tk` 进联排弧 / MusicXML tie / MIDI 不重发，**M3 的 P.M. `tk`（同弦同品但带 `tech`）不算连音线**。TB2 / TB3 / TB6 不在 v70.8。

## tb_preset_fix.json / tb_preset_fix_duet.json（重造：TB11 / E4）

`gen.js` 里逐字抄了 `index.html @323b1c8` 的 `presetTech` / `presetDuet`，再按修法改；与 v70.7 `PRESETS[2]` / `PRESETS[3].make()` 的差异只有下面这些（实测）：

- `tb_preset_fix.json`（指弹技法示例）：M2 第 4 列 1 弦 0 品 `b` → **2 弦 3 品 `b`，`tk:{mi:1,ci:4,si:2}`**；M2 第 5 列 → **2 弦 5 品**（全音推）；M3 第 3 列 3 弦 0 品 → **2 品**（击弦 0→2）。拍值无误、技法合法（同弦、h 向上、p 向下、推弦品位 ≥1）。
- `tb_preset_fix_duet.json`（两只老虎（双声部））：第二行词改法文原词，按音节对位 `Frè re Jac ques | Frè re Jac ques | Dor mez vous? | Dor mez vous?`（§6.1 P-3）；西文连字符写 `col.syl:[0,1]`（Frè、Jac、Dor、mez）。按法文正字法 Dormez-vous 带连字符，所以 mez 也标；若按规格字面「Dor-mez / vous?」不标，改 `gen.js` 里 `HY` 一处。

## tb_ms_gtr.musicxml（重造：第三方式吉他谱，TB7）

一个 part 两个谱表：谱表 1＝G 谱号下加 8（声部 1），谱表 2＝TAB（声部 5，标准定弦，string / fret），两谱表同一段音乐，music21 读两谱表都满小节。m1 words「P.M.」＋虚线 · m2 击弦 / 勾弦（圆滑线＋hammer-on / pull-off）＋揉弦 wavy-line · m3 琶音 C 和弦＋words「let ring」虚线 · m4 滑音、推弦（bend-alter 2）、自然泛音 · m5 Em 全音符和弦＋延长号。

- v70.7 实测：拆成「Guitar·右手」五线谱声部与「Guitar·左手」六线谱轨（TAB 侧收到 h / p / sl / b / hm / 延长号），不设 `tabStaff`；skip.other 11（arpeggiate 5、琶音 1、wavy-line 2、dashes 2、harmonic 1），和弦超出 3 个附加音的 3 个音计 skip.notes；首小节 words「P.M.」被读成速度术语 `tempoTerm`，「let ring」进 anno。
- v70.9 期望（TB7 导入侧，规格 §2.18）：只建一条 TAB 轨并设 `tabStaff`、不加「·右手 / ·左手」；wavy-line→v、P.M. / let ring→pm / lr、arpeggiate→扫弦；并不进 TAB 列的计数点名。
- v70.9.2 实测（tv_v709io IO4）：1 条六线谱轨「Guitar」、`tabStaff` 真、没有旋律行；m1 四个音 pm · m2 h / p / v · m3 扫弦 `arp`＋四个音 lr · m4 sl / b / hm · m5 延长号；跳过 0，「P.M.」不读成速度术语。变体（m1 加重音、m2 加歌词、m4 前两个音上加带虚线的 P.M.、m5 加一个五线谱独有的音）并不进的点名：音符 1、重音 1、歌词 1、P.M. 1。

## fn_audit_func.json（重造：makeFuncAudit，v70.8b 和弦引擎组）

功能谱（`func:true`），C 调 4/4，17 小节、每小节两个二分音符各挂一个和弦（旋律取和弦音）：调内 1 6m 2m7 5⁷ 3m 2m · 副属 6⁷ 2⁷ 3⁷ 7⁷ · 借用 4m ♭3 ♭6 ♭7 · 变化 ♭2 ♭5⁷ ♭2⁷ · 减 / 半减 ♯4°7 ♯5°7 ♯4ø7 7dim · 转位 1/3 5/7 6m/5 2/♯4 4m/♭6 · 字母定级 3⁷/♯5（E7/G♯）与 3⁷/♭6（E7/A♭）· ♭6maj7 ♭7⁷。

v70.7 `chordDegree`（C 调；七和弦的「7」在谱面上标上标）：`1 6m | 2m7 57 | 3m 67 | 2m 27 | 4 4m | 1/3 b3 | b6 b7 | b2 b57 | b27 1 | 37 77 | #4dim7 #5dim7 | #4m7b5 7dim | 5/7 6m/5 | 2/#4 5 | 37/#5 37/b6 | b6maj7 b77 | 4m/b6 1`。F2 期望：整首换到 12 个调（含 ♭D ♭G ♭A F♯ B C♯）各自显示的级数串与 C 调相同，连换 11 次、往返后和弦名逐字节不变（FN2 方案二）。中途转调（FN1）不在本夹具。

v70.8b 实测（和弦引擎组 C1，tv_v708fn F2f）：C 调级数串不变（＝上行）；连换 11 次、第 12 次回 C、C↔♭D / F♯ / ♭A 往返全部不变，**只有 E7/A♭ 例外**——♭6 要写 B𝄫 的调里它与 E7/G♯ 落成同一个名字（♭D 调都是 F7/A），方案二不扩值域保不住（属方案一 bb / ##，v71.x），F2f 只核它的音高；中途转调（FN1）另用 `../v708/fn_key.json`。

## fn_audit_chord.json（重造：makeChordAudit）

纯和弦谱（`chordOnly` `func` `funcNames`），14 小节：m1–m5 4/4（排练号 A、反复、第 1 / 2 房、每拍换和弦）· m6–m8 3/4（排练号 B、𝄋）· m9–m12 6/8（`keyTo:'G'`、排练号 C、m11 ⊕、m12 D.S.）· m13–m14 4/4（⊕、`keyTo:'C'`、终止线）。每拍一列（6/8 为 6 个八分列），拍号逐小节写（`meaMeter` 不向后继承）。

v70.7：拍值无误；播放 `0,1,2,3,0,1,2,4,5,6,7,8,9,10,11,5,6,7,8,9,12,13`。用于 FN12（复拍子每拍斜线，v71.x）与 FN9（和弦框与房子 / 排练号 / 𝄋 / 转调标记相撞，v70.9），v70.8a 不改它们的谱面。

---

## v70.9 第 0 步 0b 夹具（docs/spec-2026-12-v709.md §8.3 0b ④）

只建夹具、复现 v70.8.1 谱面上的现象，断言由各组的第一个提交写，`docs/notation-coverage.md` 暂不打勾。全部在 v70.8.1（e828b57）页 `loadSong(migrate(…))`＋`render()` 无页面错误、`beatErrors()` 为空。普查数字（tv_v697col J 段，本机与模拟 CI 字体同值）见该套件的 `J_CAP` 注释。

- **jp_phrase_breaks**：`{fixture, spec, note, list:[{ex, name, seedId, src, song}]}`，EX5 / 6 / 10 / 11 / 13 / 15 / 17 / 18 / 20。有 seedId 的 7 份取 `api/seed-library.json` 的 data；EX5（presetFunc）、EX6（presetRepeat）从 `index.html` 取函数原文在空沙箱求值。gen.js 另核 PRESETS 行的名字与 seedId / make 对得上。v70.8.1 断行（870）：EX5 / EX6 4，EX10 5+5+5+1，EX11 / 13 / 15 / 17 5+3，EX18 4+4，EX20 8。
- **jp_arc_clear**：弧跨和音（三连音中列带两个和音、连音线挂和音逐音连）、演奏法、延长号、震音、倚音、高八度点；m5 末列连进 m6（m5 `brk`，m6 行首 𝄋）复现行首续弧 × 𝄋（JP13）。
- **jp_hairpin**：发夹穿过中间列低音点（m1 一个点、m2 两个点）；m3 起的渐强跨 `brk` 续到下一行，下一行首列有 mf（JP6）；cresc. 虚线跨小节。
- **jp_dots**：附点四分 / 八分 / 十六分、双附点四分、高八度与低八度带附点、附点休止（JP17：附点 cy −4，GB 在 −6.2）。
- **jp_double_dot**：双附点二分（音 / 休止）、附点二分、全音符（JP9：v70.8.1 印「增时线＋附点」混写，M18＝2）。
- **jp_rest_compound**：6/8 整小节休止、9/8 与 12/8（小节拍号）跨 ≥2 大拍的休止（JP16：v70.8.1 印「0 0 0」，M19）。
- **jp_choir_bracket**：简谱四部合唱、`voxGroups` 显式方括号 0–3、女高挂词（JP4：v70.8.1 谱面 0 条括线）。
- **jp_anno_up**：第 1 列 mp＋espress.、第 2 列 solo＋p（登记 C14），另一小节 mf＋dolce / tutti＋f。
- **jp_plain_rows**：三行无记号简谱 8 小节（JS2：b 键全开后各行 voxY 与全 0 逐 px 同）。
- **fn_upper_band**：`{cases:[default, barNumsAll]}`，功能谱同小节和弦框＋房子＋排练号＋转 1=X＋𝄋 / ⊕＋速度；第二个 case 设 `barNums:'all'`（G-21）。
- **fn_staff_high**：五线谱行和弦名挂在高音加线音上（FN10：和弦框固定 staffT−16）。
- **tab_chord_marks**：弹唱（六线谱＋简谱），`diagPos:'top'` 才印文字和弦；同小节文字和弦＋房子 / 排练号 / 转调 / 𝄋 / 速度（v70.8.1 普查 T4＝7，全是 T/chord×nav）。
- **jp_dense_diag**：弹唱、`diagPos` 缺省（随行和弦图），每拍换和弦（登记 C18，图 × 图预防）。
- **tb_strum / tb_strum_mute**：扫弦 d / u、琶音 arp / arpd、`strumTop` / `strumBot` 弦范围、`strumN` / `strumAnchor`，切音 `mute`（互通线 IO1：导出 `<arpeggiate>` 列数＝扫弦列数、`<staccato/>` 数＝切音列数）。
