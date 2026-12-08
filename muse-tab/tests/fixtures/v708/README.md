# v70.8 套件小样（`tests/fixtures/v708/`）

v70.8 第 0 步建立（`docs/spec-2026-12-v708.md` §5.3 第 5 项）。放**不对应 `docs/notation-coverage.md` 某一行**、只给 v70.8 新套件（§4.1 `tv_v708mark` / `tv_v708rpt` / `tv_v708int`，v70.8b 起加 `tv_v708fn`）用的小样；对应覆盖行的夹具在 `../notation/`。

- 全部由 `../notation/gen.js` 生成（`--check` 只比对），不手改；**例外**：审核修补的两份第三方写法样本 `dyn_expr_next.musicxml`（第 1 轮）、`dyn_expr_next_h.musicxml`（第 2 轮）是手写的 MuseScore 写法，不经 gen.js（`--check` 不管它们）。 v70.8b 和弦引擎组 C2 的四份 `fn_*.musicxml`（`tests/v708/fn.js` F4 / I1 / I2）同为手写，不经 gen.js（过 MusicXML 4.0 XSD、music21 10.5.2 可读）。
- **v70.8b 互通并行线**：`midi_trip_human.mid`（人性化三连：八分 / 四分 / 十六分三连与直拍混排，±10 tick 抖动、时值 80–95%）与 `midi_ledger.mid`（MIDI 导入台账三类：并成和音 2、截短的重叠音 1、量化位移超过半格 2）由同目录 `gen_midi.js` 生成（固定种子，`node gen_midi.js --check` 只比对；gen.js 不管它们），给 `tv_v708fn` 的 I3 / I4 / I5（`tests/v708/io.js`，规格 §2.17 S2-17）用；期望值写在 gen_midi.js 文件头与 io.js。
- `.json` 是「用例包」：`{fixture, spec, cases:[{id, desc, song, expect…}]}`，`song` 是一首完整的 v:3 谱（与 `../notation/` 同口径：`deg / acc / oct` 相对调主音）。`expect` 里的 `mi / ci / vi` 都从 0 起，`add` 是 `adds` 下标。
- 每个 `song` 在 v70.7（`323b1c8`）上 `loadSong(migrate(…))`＋`render()` 无页面错误、`beatErrors()` 为空；v70.7 忽略 v70.8 新字段，所以下面写的「v70.7」就是修前红的样子。

| 文件 | 用例 | 断言 | 内容与期望 |
|---|---|---|---|
| `acc_r1.json` | A2a–A2h | A2（R1 几何）、accShow | 五线谱单声部。`expect[i].staff`＝五线谱该音前印的记号，`jp`＝同一首删掉 `voxNotations`（简谱）后印的，`null`＝不印 |
| `g6_paren.json` | G1a–G1e | G1（G6 括号提示） | 同谱表两声部（`voxLayer:[null,1]`＋见证 `lay:1`）；`expect` 的 `vi` 0＝宿主、1＝层 |
| `dyn_l1.json` | L1a–L1c | L1（力度同一时段） | 两声部；`pos`：above＝宿主一侧（谱表上方）、below、omit＝省略 |
| `dyn_bad_to.json` | D6a–D6d | D6（dyn2To 用时校验） | 越界、指自己、指到前面、层上指到不存在的列：画 / 播 / 导出都按单音记号，导出不写孤立的 `<wedge type="crescendo|diminuendo">`，数据不改 |
| `dyn_third.musicxml` | — | T7 边角（D-8、D-9） | 见下 |
| `orphans.json` | N1、N2 | N1（新键往返）、N2（migrate 孤儿） | N1：8 个新键都写合法值，经 normalizeSongFields / sanitizeUntrusted / scoreDataDanger 往返不变（`dyn2:'<'` 不被剥）；N2：`expect` 每项 `{at:[mi,vi,ci] 或 [mi], add?, after:{键:值，null＝键不在}, why}` |
| `rpt_paths.json` | Va–Ve | V3b、V4b、V6 | `order`＝期望播放小节序（0 起） |
| `jp_acc_tie.json` | JT1、JT2 | J1 的开放点 | 见下 |
| `dyn_expr_next.musicxml`（手写） | — | tv_v708mark D8（审核修 engrave F1） | 同一音「力度＋表情 / 速度文字」（f＋espressivo、mp＋dolce、mf＋rit.…），下一拍紧跟另一个力度：越过的第二个文字改画到谱表上方，后面没有力度的照接排 |
| `dyn_expr_next_h.musicxml`（手写） | — | tv_v708mark D8b（审核修第 2 轮 F1R） | 同上，下一拍不是力度字：m1 cresc.…、m3 dim.…（文字渐变）、m2 / m5 范围渐强、m6 单音渐强（简谱行楔形起点算左缘）、m4 p＋dolce＋legato（legato 进标注：简谱行并成「dolce legato」一条）、m7 后面没有记号照接排；v70.7 页导入后这些词都进标注、0 处叠印 |
| `fn_key.json`（手写，v70.8b 和弦引擎组 C1；不经 gen.js） | F1a | tv_v708fn F1（`v708/fn_key.js`，FN1 转调段级数，规格 §2.13） | 功能谱 C 调：m3 转 1=G（真调号）→ m5 转 1=E♭（`keyToSig:'text'`，调号仍是 G）→ m7 转 1=♭D；每小节两个二分音符各挂一个和弦，m9 四个四分音符都挂 A（♭6 的 B𝄫 退回写法，和弦框比音符宽，量 measureLayout 查表）。`expect.deg`＝逐小节谱面级数串（按本小节调），`deg708a`＝v70.8a 按谱首调的读数（修前红的样子）；`grid` / `kin` / `out` / `typed`＝新外壳构建器在 m3 / m5 / m7 的级数格音名、功能色标对应的和弦、调外行（副属 / 借用）、`#ck-in` 级数直写的结果 |
| `fn_harmony_kind.musicxml`（手写） | — | tv_v708fn F4（FN4，v70.8b） | 第三方 `<kind text>` 写法：-7 / ø7 / °7 / + / Δ7 / mi 与 kind 一致（留原名）、maj7 配 dominant（按 kind 读 G7）、6/9＋degree add 9（读 C69）、text="" 的小三（读 Am）、kind none 带 / 不带 text（读 N.C.）、b9 / #11 / subtract 删五音、只有 numeral 的和弦、带 inversion 的和弦、other 认不出、Tristan；v70.8.1 审核修第 2 轮（复核 N1）补 m7–m9：kind@text 只写 kind 部分＋印出的 `<degree>`（C7♭9 / Fmaj7♯11 / text 空的 Gadd9 / D7sus4）、`use-symbols="yes"`（D-7 / FΔ7 / C+ / Bø7 / B°7）、degree 标 `print-object="no"`（text 含它的 G7♭9、漏了它的 G7）、text="m7" 配 minor；期望台账 numeral 1、inversion 1、和弦类型 7（验收 F4：maj7 配 dominant、text="" 的小三这两个「text 认得出却与 kind 不一致」也计，原 3→5；第 2 轮：两种规范写法不计，漏了不印 degree 的 G7 与 m7 配 minor 计，5→7；第 1 轮口径计 16），v70.8a 读成 C6/9、CN.C.、C、A、Gmaj7、C#11 且只计 1 |
| `fn_harmony_offset.musicxml`（手写） | — | tv_v708fn I2（FN5＋FN6，v70.8b） | 长音中途换和弦，每个和弦都恰好落在列起拍或列内整四分拍位：全音符第 3 拍 G7、二分音符第 2 拍 G、同一全音符前三个和弦、负 offset 指回第 3 拍、全休止上换和弦；期望 col.chords{q}、skip 0、再导出 music21（小节, 拍位, 音级）12 个逐个相等；v70.8a 前一个和弦被覆盖（每个长音只剩最后一个） |
| `fn_harmony_beats.musicxml`（脚本生成，审核② 探针） | — | tv_v708fn I2②（v70.8.1 审核修 engrave F1） | 二分音符上每拍换和弦（第 2 拍带 offset 4）8 小节、32 个和弦（C G/B · Am Em/G · F C/E · Dm7 G7 · C Am7 · Dm7 G7sus4 · Em7 A7 · Dm7 G7），过 XSD；期望导入后五线谱 / 简谱（870 / 600 宽）拍位和弦框与列头框、相邻拍位框不相叠；修前 measureLayout 不给拍位和弦留宽，相叠 4–7 处 |
| `fn_harmony_place.musicxml`（手写） | — | tv_v708fn I2 台账（FN5，v70.8b） | 落不准拍位的和弦：八分拍位挪到下一个整四分拍位（2 处）、同一时刻两个和弦（后到的覆盖，1 处）、小节最后一个音之后的和弦（丢，1 处）；期望「和弦拍位」4，v70.8a 全部静默 |
| `fn_meter_run.musicxml`（手写） | — | tv_v708fn I1（JP3，v70.8b） | 持续变拍：3/4 持续 3 小节、6/8 持续 2 小节（`<time>` 只写在变化处）、回到 4/4、末小节只有二分音符（真不完整）；期望逐小节拍号、只有末小节 irr；v70.8a 第 2 小节起退回 4/4 并误标 irr |

## acc_r1.json（A2，`song.accCour:1`）

| 用例 | 谱 | 期望 | v70.7 |
|---|---|---|---|
| A2a | C：m1 F♯4 G4 A4 / m2 F4 F4 E4 | m2 第 1 个 F4 五线谱 ♮、简谱 ♮；第 2 个不印 | m2 不印 |
| A2b | G：m1 F♮4（♭7）G4 A4 / m2 F♯4 G4 A4 | m1 F 五线谱 ♮（必需）、简谱 ♭；m2 F♯4 五线谱提示 ♯、简谱 ♮ | m2 不印 |
| A2c | C：m1 F♯4 / m2 转 G（`keyTo`）F♯4 | m2 不印（目标变音与上一小节相同） | 不印 |
| A2d | 高音谱表 m1 F♯4 / m2 换低音谱表 A2、F3 | 都不印（同谱位、不同绝对音高；不同八度） | 不印 |
| A2e | C：m1 F♯4 连到 m2 / m2 续音、G4、F4、A4 | 续音不印、不占「首音」；m2 第 3 列 F4 五线谱 ♮、简谱 ♮（规则 2） | 不印 |
| A2f | 同 A2a，没有 `accCour` | 都不印（老谱零变化） | 不印 |
| A2g | 无 `accCour`：B4 `accShow:1`、D5 `accShow:2`、和音 E4 `accShow:1`、G♯4 `accShow:1` | ♮、(♮)、附加音 ♮、♯（引擎本来就印的不重复）；简谱同 | 只印 G♯4 |
| A2h | G 调：F♯4 `accShow:1`、B4 `accShow:2` | 五线谱 ♯、(♮)；简谱 ♮、(♮)（简谱按调内记号） | 不印 |

## g6_paren.json（G1，D-7）

| 用例 | 宿主 / 层 | 期望 | v70.7 |
|---|---|---|---|
| G1a | 宿主第 1 拍 F♯4（二分）/ 层第 2 拍 F♯4 | 宿主 ♯；层 (♯) | 层不印 |
| G1b | 两行第 1 拍同度 F♯4 | 一个 ♯ 管两个符头，层不印、不加括号 | 同 |
| G1c | 宿主全音符 F♯4 / 层第 2、3 拍两个 F♯4 | 层只第一个 (♯)（每声部一次） | 层不印 |
| G1d | 层第 1 拍 F♯4 / 宿主第 3 拍 F♯4 | 宿主 (♯) | 宿主不印 |
| G1e | 宿主第 1、3 拍 F♯4 / 层第 2 拍 F♮4 | 层 ♮、宿主第 3 拍 ♯，都不带括号（值不同，是真变音） | 同 |

## dyn_l1.json（L1）

L1a 宿主第 1 拍 f、层第 2 拍 p（层第 1 拍是隐形休止）→ f 在上、p 在下 · L1b 同起拍同值 f → 层的省略（照旧）· L1c m1 宿主 f / 层 p 同起拍，m2 宿主改 mf、层没写（仍是 p）→ m1 f 上 p 下、m2 mf 上。

## dyn_third.musicxml（T7 边角）

故意不放进 `../notation/st_dyn_multi`（那份要求 `lossy` 归 0）。过 XSD、music21 可读。

| 小节 | 源谱 | v70.7 实测 | v70.8 期望 |
|---|---|---|---|
| m1 | 第 1 音 f＋渐强（到第 2 音）＋dolce | 1.1 `f`＋`anno:dolce`；1.2 `'<'`（后移）；lossy.tdyn 1、wedge 1 | 1.1 `dyn:f, dyn2:'<', dyn2To:{mi:0,ci:1}`；dolce 第三个照旧进 anno、计 lossy.tdyn 1 |
| m2 | dolce＋espress.（同类 x） | 只剩 `dyn:'espress.'`——dolce **被静默覆盖、不计数** | `dyn:dolce`，espress. 同类第二个进 anno、计 lossy.tdyn |
| m3 | p＋渐强，渐强在同一个音上起止（单音发夹） | 1 `dyn:'<'`、p 挪到下一个音，**不计 lossy**（wedgeHold 收口分支） | `dyn:p, dyn2:'<'`（无终点）同列 |
| m4 | 对照：mf | `mf` | 不变 |

m3 说明 D-9「剥掉 dyn2 后与 v70.7 的差异恰是 v70.7 报告点名处」对单音发夹不成立（v70.7 没点名）——套 D3 时这一种要单列。

## orphans.json（N1 / N2，D-29）

N2 的 16 处：无 `dyn` 的 `dyn2` 删 · 与 `dyn` 同类的 `dyn2` 删 · `dyn2` 不是 h 类时 `dyn2To` 删 · 槽位不规整（`dyn:'<'`＋`dynTo`＋`dyn2:'mf'`）经 dynNorm 换成 `dyn:'mf'`、`dyn2:'<'`、终点移到 `dyn2To` · 无 `artic` 的 `artic2` 提成 `artic` · 同为已知 B 组（accent＋marcato）删 `artic2` · 未知 `artic2:'xyz'` 保留 · `accShow:3` 保留 · `voltaNo:[3]` 配 `volta:1`（不一致）删 `voltaNo` · 无 `repeatEnd` 的 `rptN` 删 · `rptN:20` 保留 · 30 字 `navTxt` 保留（显示截到 24 字）· `voltaNo:[17]` 配 `volta:2` 保留（读时当没写）· tenuto＋stacc 合法保留 · 和音 `accShow:2` 保留 · `voltaNo:3`（不是数组）删。

## rpt_paths.json（V3b / V4b / V6）

| 用例 | 谱 | 期望 `order` | v70.7 `playOrderOf` |
|---|---|---|---|
| Va | 第 1、2 房（旧 `volta`）各带反复线、第 3 房 `voltaNo:[3]`、末小节 D.C. | `0,1,0,2,0,3,4,0,3,4` | `0,1,0,2,0,2,3,4,0,2,3,4` |
| Vb | 第 1 房 `volta:1`＋反复线＋`rptN:3`、第 2 房 `volta:2` | `0,1,0,1,0,2`（D-13：1→[1,2]、2→[3]） | `0,1,0,2` |
| Vc | D.S. 带旧房子（T＝2） | `0,1,2,1,3,4,1,3,4,5`＝v70.7 | 同（V4b：新路径须逐事件相等） |
| Vd | D.C. al Fine 带旧房子（T＝2） | `0,1,0,2,3,4,0,2`＝v70.7 | 同 |
| Ve | `navTxt:'Fine <& coda>'`、30 字 D.C. 文字 | 播放不受 navTxt 影响；SVG 走 esc、MusicXML 走 xesc；显示截到 24 字、数据不截 | 印默认「Fine」「D.C.」 |

**Va 与 Vb 一起说明 D-13 的旧 volta 映射要看上下文**：同一段里有房子带 `voltaNo` 时，旧 `volta` 按字面 1→[1]、2→[2]（Va）；整段都是旧 volta、遍数来自 `rptN` 时才用 1→[1..T−1]、2→[T]（Vb）。`../notation/st_volta_multi.musicxml` 段 B、`jp_volta_multi.json` 段 B 是 Va 的同一情形。

## jp_acc_tie.json（J1 的开放点）

简谱：m1 1 2 ♯4（二分，连音线）/ m2 ♯4（续音，数据 `acc:'#'`）5 4（`acc` 空）6。

- JT1（无 `accCour`）：v70.7 照数据印「♯4 5 4 6」，按 GB 第 3 列被读成 ♯4（读错）。规格 §2.8 同时写了「数据 acc 非空照印」与「跨小节连音线续音不改表」，照这两条做，这一处仍读错。需二选一：续音不印变音（与五线谱 staffColPlan 的 Gould 口径同：续音不写记号、不记入本小节进位），或续音记入本小节进位表（第 3 列前补 ♮）。曲库切简谱的「53 处归 0」若遇到这种写法同样卡住。`../notation/st_acc_courtesy.musicxml` 的 m5–m6 在 v70.7 切简谱时就是这个读错（v70.8 导入把那个还原存 `'n'` 后消失）。
- JT2（`accCour:1`）：续音按 R1 规则 2 记入本小节 prev 表，第 3 列 F4 印提示 ♮；续音本身印不印按 JT1 的定论。
