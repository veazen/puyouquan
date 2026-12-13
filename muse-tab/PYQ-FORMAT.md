# 谱友圈格式规范 v1（Pu8 Score Format）

谱友圈 PYQ（puyouquan.com）的开放曲谱格式。单个曲谱为一个 JSON 对象（文件扩展名 `.mtab.json`，MIME `application/json`），亦是谱友圈发布包的 `data` 字段内容。

## 顶层字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `v` | number | 格式版本，当前为 `3`（规范 v1 对应数据版本 3） |
| `title` / `singer` / `lyricist` / `composer` / `maker` | string | 标题 / 演唱 / 作词 / 作曲 / 制谱 |
| `key` | string | 调号（`C`、`F#` 等，1=key） |
| `beats` / `unit` | number | 拍号：每小节拍数 / 以几分音符为一拍 |
| `tempo` | number | 速度 BPM |
| `capo` | number | 变调夹品位（0=不用） |
| `inst` | string | `guitar`（默认，6弦）或 `uku`（尤克里里，4弦 GCEA） |
| `func` | boolean? | `true`=功能谱（级数和弦） |
| `tabVoices` | string[] | TAB 声部名列表（空数组=无 TAB 行） |
| `voxVoices` | string[] | 简谱声部名列表 |
| `lyricLines` | number | 歌词行数 |
| `customChords` | object | 随谱和弦指法表 `{名称: shape}` |
| `mixer` | object? | 音轨配置 `{ "tab:0": {on,solo,inst,vol}, ... }`。v70.5 可选 `mixer['vox:i'].lay`（`1?`）：本行是生效层的见证——`voxLayer[i]===1` 且带见证才按第二声部处理；手写 / AI 写分层谱时两样都要写；旧版本忽略、原样保留（增删声部时按位置改键，所以旧版本把行数改回原数也不会挂错） |
| `instKey` | string? | 乐器身份（v60.46 起，新建器乐谱写入；见下「乐器表」）：决定谱名「X谱（简谱 / 五线谱）」「X＋钢琴伴奏谱」、谱库「器乐（X）」归属、左栏图标与导出 MIDI / MusicXML 的 GM program。无键＝按音轨名推断（只读不回写） |
| `intent` | string? | v70.0 可选：建谱用途，取值只认 11 个 `gtr` 吉他弹唱 · `pacc` 钢琴伴奏 · `kids` 儿歌 · `vocal` 歌谱 / 合唱 · `teach` 教学对照 · `sight` 视唱 · `solo` 独奏 · `inst` 器乐 · `chord` 和弦 / 功能谱 · `blank` 空白 · `custom` 自选记谱法。新建时写一次（换谱类按规则改写），只在谱面推断有歧义时裁定归属（如「艺考视唱」专题只收 `sight`、`kids` 归儿歌），不进谱名；其他值读取端当没写（不剥除）。无键＝按谱面推断（老谱） |
| `voxClefOct` | (number\|null)[]? | v69.8 可选，按旋律声部下标：八度谱号 `-1`＝谱号下加 8（男高音「高音谱号下加 8」）/ `1`＝上加 8 / `null`＝无。只改五线谱显示（音高仍存实音）；无键＝无八度谱号 |
| `voxTransp` | (number\|null)[]? | v69.8 可选，按旋律声部下标：移调乐器的整数半音（实音 − 记谱，与 `transp` 同号向），−24…24 / `null`。**存实音**，只决定五线谱显示成记谱调与记谱音（♭B 单簧管 `-2`）；无键＝不移调显示。与整曲 `transp`（存记谱音）并存时 `transp` 照旧作用于发声、`voxTransp` 只叠加显示 |
| `rowNames` | number? | v69.8 可选：`1`＝印首行声部 / 乐器名（首系统全称、续行简称；花括号组只在中部写一次；本谱 ≥2 条旋律行且至少一条五线谱行时生效）；无键＝不印（老谱） |
| `voxShort` | (string\|null)[]? | v69.8 可选，按旋律声部下标：续行用的声部简称；`''` / `null`＝按全称自动取（Soprano→S.、Piano→Pno.、中文取前 2 字…）；无键＝全部自动 |
| `src` | object? | v70.4 可选：谱面来源 `{via, sw}`，只写非缺省值。`via`＝`mxl` MusicXML 导入（含 .mxl）· `midi` MIDI 导入 · `gp` Guitar Pro 导入 · `arr` 智能配谱产物（新窗口打开的伴奏谱）；`sw`＝MusicXML `<encoding><software>` 前 40 字（空白归一；智能配谱产物沿用旋律谱的 `sw`）。只在导入 / 生成的那一刻写，编辑不改；别的 `via` 值、非字符串、空串读取端当没写。无键＝在谱友圈里新建（或来源不明的老谱）。曲库种子不带（来源记在条目 `source`）。v70.8b：`src` 只查类型与大小——不是对象的（字符串 / 数组 / 数字 / 布尔 / null），载入时删键、服务端拒收（`null` 照收）；序列化超过 4096 字的服务端拒收、编辑器不删；对象原样保留、不看大小（未知 `via`、多出来的子键、超过 40 字的 `sw` 都不删不截，读时按上面的口径当没写） |
| `voxLayer` | `(1\|null)[]?` | v70.5 可选，按旋律声部下标：`1`＝本行是层，画在上一行（宿主）的谱表上作为第二声部；层行紧跟宿主、宿主本身不是层、层行在 mixer 里带见证 `lay:1`、宿主与层之间没有分组边界、两行同为五线谱且记谱法 / 八度谱号 / 移调相同、长度等于 voxVoices；任一条件不满足按独立谱表，不报错；长度不等时载入即丢弃，其余情形不改数据；全 null 删键。谱表级属性以宿主为准，层行存副本 |
| `accCour` | number? | v70.8 可选：`1`＝提示性临时记号（courtesy accidental）——上一小节同谱表、同一绝对音高（字母＋八度）写过变音，且其值与本小节按调号算出的目标变音不同时，本小节该音高的第一个音印提示记号（五线谱印实际变音，简谱印 ♮）。只由新外壳新建谱写入；其他值当没写（不删）。无键＝不印（老谱、旧外壳 / 导入的谱）；旧版本忽略 |
| `measures` | Measure[] | 小节数组 |

> 按旋律声部下标的数组（`voxClefOct` / `voxTransp` / `voxShort`）长度须等于 `voxVoices`，不等长由 `migrate()` 丢弃（旧版本增删声部后的兜底）；`voxLayer` 不等长时同样在载入时丢弃（连同全部见证 `mixer['vox:i'].lay`），其余不成立的情形只当没写、不改数据。

### 乐器表（`instKey` 取值，28 键；v70.0 新增 6 键标 ★）

| 族 | 键 = 名称 |
|---|---|
| 弹拨（六线 / 四线谱，不写 `instKey`） | `guitar` 吉他 · `uku` 尤克里里 |
| 键盘（钢琴大谱表） | `piano` 钢琴 · `epiano` 电钢琴 · `synth` 电子琴 · `accordion` 手风琴 |
| 西洋管弦（默认五线谱） | `bass` 贝斯 · `violin` 小提琴 · `flute` 长笛 · `sax` 萨克斯 · `trumpet` 小号 · `horn` 圆号 · `trombone` 长号 · ★`cello` 大提琴（低音谱号）· ★`clarinet` 单簧管（按实音记，同萨克斯 / 小号） |
| 民乐 / 课堂乐器（默认简谱） | `erhu` 二胡 · `dizi` 笛子 · `hulusi` 葫芦丝 · `suona` 唢呐 · `guzheng` 古筝 · `pipa` 琵琶 · `yangqin` 扬琴 · `harmonica` 口琴 · ★`recorder` 竖笛 · ★`melodica` 口风琴 · ★`ocarina` 陶笛 · ★`xiao` 箫 |
| 其他 | `other` 其他器乐 |

> GM program（MIDI / MusicXML，0 起）：6 种新乐器写乐器本身的音色——竖笛 74、口风琴 22、陶笛 79、箫 77、大提琴 42、单簧管 71（混音台改过音色时按混音台）。读取端遇到不认识的键按无乐器身份处理（谱名「器乐谱」），键原样保留。
> MusicXML 往返（v70.0）：自家导出在 `<identification><miscellaneous>` 写 `pyq-intent`（有 `intent` 时）与 `pyq-instkey`（有 `intent` 且有 `instKey` 时；老谱输出不变），导入只认上表 / 11 个用途的合法值。
> v70.4：有 `src` 时另写 `<miscellaneous-field name="pyq-src">`（规整后的 JSON），导入原样读回（往返保留）；没有这一项的第三方文件写 `{via:"mxl", sw}`，没有这一项的自家文件不写 `src`（自家往返逐项相等）。

## Measure（小节）

```
{ tabs: TabCol[][],  voxes: VoxCol[][],       // 按声部索引
  repeatStart, repeatEnd, sectionBar, finalBar, // 𝄆 𝄇 段落线 终止线
  dc, ds, fine, segno, coda,                    // D.C. D.S. Fine 𝄋 ⊕
  volta,                                        // 0/1/2 = 无/第一段/第二段
  voltaNo,                                      // v70.8 可选：房号数组（正整数升序去重，长度 1–8、元素 1–16，如 [1,2]、[3]）；有它时 volta＝voltaNo[0]≥2?2:1 同步写（旧版本按 1 / 2 画）；单元素且＝回落值（[1] / [2]）不写；与 volta 不一致时载入丢弃。播放：一段（反复开始到下一个反复开始）共奏 T＝max(rptN, 最大房号, 2) 遍，第 p 遍奏房号含 p 的房子；同段有 voltaNo 时旧 volta 按字面 1 / 2，整段只有旧 volta 时 1→[1..T−1]、2→[T]；D.C. / D.S. 跳回后只奏含 T 的房子
  rptN,                                         // v70.8 可选：无房子的反复共奏几遍（整数 3–16，只挂在 repeatEnd 小节；缺省 2 遍＝无键）；所在小节没有 repeatEnd 时载入丢弃。谱面在反复结束线上方印「×N」（段内有房子时只计入遍数、不印）；导出 <repeat times>
  navTxt,                                       // v70.8 可选：本小节导航文字（≤24 字，整串替换默认的 D.C. / D.S. / Fine / To Coda 显示文字；只管显示，播放仍按 dc / ds / fine / segno / coda）
  irr,                                          // v69.3 可选：1=不完整小节（MusicXML 导入时整小节各行都不满拍；时值检查豁免，同首小节 pickup）
  tempos }                                      // v69.8 可选：曲中速度变化 [{q, bpm, tempoUnit?, text?, hide?}]，按 q 升序（见下）
```

`tempos`（v69.8 可选）：本小节内的速度变化点。`q`＝自小节起点的偏移（以四分音符为单位，≥0）；`bpm`＝按 `tempoUnit` 计的速度；`tempoUnit`＝`'q'` / `'e'` / `'dq'`（缺省 `'q'`，同顶层 `tempoUnit`）；`text`＝印在 ♩= 前的速度文字（≤40 字，如 Più mosso）；`hide:true`＝只进播放不印。生效规则：按谱面线性位置取最后一个 ≤（小节, q）的点，没有就是顶层 `tempo`（D.C. 跳回开头自然回到初速）；第 0 小节 `q=0` 的点不存（并进顶层 `tempo`）。无键＝本小节没有速度变化。

## TabCol（TAB 列）

| 字段 | 说明 |
|---|---|
| `dur` | 时值：1/2/4/8/16/32 分 |
| `dotted` | 附点 |
| `tup` | 连音：3(记作1)/5/6/7 |
| `chord` | 和弦名（见指法表/内置库） |
| `notes` | `[{s:弦号1~6, f:品位0~24, x:切音?, tech:技法, tk:{mi,ci,si}连线目标}]` |
| `strum` | `'d'/'u'/'arp'/'arpd'` 扫弦/琶音，`strumN/strumTop/strumBot/strumAnchor` 覆盖弦范围 |
| `mute` / `slap` | 扫弦切音 / 拍弦 |

技法 `tech`：`sl`滑弦 `h`击弦 `p`勾弦 `b/bd`上下推弦 `v`揉弦 `hm`泛音 `tp`点弦 `pm`闷音 `su/sd/ou/od`无头无尾滑音。

> MusicXML 往返（v70.9.2）：`strum` 导出成本列每个音的 `<notations><arpeggiate>`，方向按音高——`d` 下扫（从低音弦到高音弦）＝`direction="up"`，`u` 上扫与 `arpd`＝`direction="down"`，`arp` 不写方向；`mute` 只在看得见的切音列（`d` / `u` 扫弦列，或没有扫弦、带 `x` 音的切音列——编辑器只在这两种列上画切音点）导出成首音的 `<articulations><staccato/>`，`arp` / `arpd` 列、没有 `x` 音的非扫弦列上的 `mute` 不写（别的软件会印成跳音点），只记在下面的 `pyq-strum` 里。另在 `<identification><miscellaneous>` 写一条 `<miscellaneous-field name="pyq-strum">`：整谱一份 JSON，键 `T{六线谱轨序号，从 1 起}:{小节下标}:{列下标}`（下标从 0 起，与导出的列序相同），值只含这一列非缺省的 `strum`（`d`/`u`/`arp`/`arpd`）、`strumN` / `strumTop` / `strumBot`（正整数）、`strumAnchor`（`'t'`）、`mute`（`true`）；没有扫弦、切音、弦范围的谱不写这一项，导出与 v70.9.1 逐字节相同。不用 `<other-notation>`（第三方软件会把它印到谱面）。
> 导入：`pyq-strum` 的条目取值合法、且与本列记号对得上就按原值还原——扫弦（连同弦范围）要「记了扫弦 ⇔ 本列有 `<arpeggiate>`」且方向一致（`d` / `arp` 自低而高＝up 或不写，`u` / `arpd`＝down）；切音要本列有 `<staccato/>`，或是导出本来就不写 staccato 的看不见的切音；没有音的列（导出成休止的扫弦列）不查。对不上的列按第三方的读法读，条目没被如实用上的部分计入导入报告：扫弦（含弦范围）与切音各至多计一次「扫弦」/「切音」；没用上的条目（小节、列不存在，part 不存在或不是六线谱轨）同样计数，只有超出音轨上限被跳过的 part（已计「声部」）不重复计；JSON 读不出或不是对象计「扫弦」1。**局限**：只按位置与上面几样校验，同方向的值互换（`d`↔`arp`、`u`↔`arpd`）、弦范围改动、列里的音改动都查不出。
> 没有这一项的列（第三方文件）：本列任一音带 `<arpeggiate>` 且本列有 `<staccato/>`（琶音记号＋跳音点）读成扫弦切音——不带方向或 up 读成 `d`＋`mute`、down 读成 `u`＋`mute`（切音只画在扫弦列上）；只有 `<arpeggiate>` 的不带方向或 up 读成 `arp`、down 读成 `arpd`（MusicXML 里下扫 / 上扫与琶音分不开，回落成琶音）；没有 `<arpeggiate>` 的列上的 `<staccato/>`：列里有 `x` 音（`<notehead>x</notehead>`）读成切音 `mute`，否则读不进、计「跳音」；倚音、休止上的 `<arpeggiate>` 计「扫弦」、`<staccato/>` 计「跳音」。六线谱音上的 `<tied type="let-ring"/>`（MusicXML 3.1 起的 let ring 写法）读成 `tech:'lr'`，本音已有别的技法的计「let ring」。

## VoxCol（简谱列）

| 字段 | 说明 |
|---|---|
| `dur/dotted/tup` | 同上 |
| `deg` | 唱名 0~7（0=休止） |
| `acc` | `'#'/'b'/'n'` 升降还原（`'n'`：v70.8 起 MusicXML 导入的源谱显式还原号落在调内音时写入；与 `''` 同音高、同进位，五线谱照进位显示、简谱照印 ♮，导出写不带属性的 `<accidental>`（符号按实际音高：调内自然音即 `natural`；连音线续音不写）。导入时显式 natural 也会写到带 `accShow` 的调内自然音上，所以 `''`＋`accShow` 往返后成 `'n'`＋`accShow`，印法相同） |
| `accShow` | v70.8 可选：提示记号——`1`＝无论进位如何都印变音、`2`＝印括号形式；只在 `deg>0` 的列与 `adds[i]` 上有效（休止上读时忽略），值域外读时当没写（不删）。五线谱印实际变音，简谱印相对调内的记号；改单音音高时删、整曲移调保留。导出写 `<accidental cautionary="yes">`（2 再加 `parentheses="yes"`）。旧版本忽略、按进位印 |
| `oct` | 八度 -3~+3 |
| `tie` | 连音线（连到下一列；连续 tie 渲染为跨越弧线） |
| `adds` | 同列和音（五线谱和弦 / 大谱表）：`[{deg,acc,oct,fing?,tie?,accShow?}]`，最多 3 个；`accShow`（v70.8 可选）同列上的同名字段；`tie`（v69.3 可选）=该和音单独连到下一列同音高（五线谱画附加音连音弧，播放 / MIDI 合并为长音，MusicXML 逐音 `<tie>`） |
| `grace/graceA` | 前/后倚音 `{notes:[{deg,oct}×1..3], dur, slash?}`；`slash`（v69.8 可选，只对前倚音）：`false`＝不画斜线的长倚音（拍上奏出、占倚音时值，主音推后），无键＝带斜线的短倚音（老谱全部如此） |
| `orn` | `up/down/tr/turn` 波音/颤音/回音 |
| `dyn` | 力度/速度：`ppp..ff/fp/sfp/cresc./dim./</>/rit./accel.` |
| `dyn2` | v70.8 可选：同一个音上的第二个力度 / 表情，与 `dyn` 同值域（含 `'<'` `'>'`），类别须与 `dyn` 不同（力度 d · 发夹与文字渐变 h · 速度 t · 其余文字 x）。首槽按类别规整（读写都规整）：发夹 / 文字渐变（带终点的那一个）与别的记号同列时在 `dyn` / `dynTo`，否则力度在 `dyn`；画 / 播 / 导出按类别序 d → t / x → h，不看槽位。`dyn` 为空、或与 `dyn` 同类（d / h / t）时载入丢弃；两个都是不认识的文字（x＋x）保留、读时只认 `dyn`。只开一格：第三个起照旧进 `anno`。旧版本只画 / 播 `dyn`，`dyn2` 原样保留（发夹放首槽就是为了旧版本：v70.7 及更早的清洗只给 `dyn` 的 `'<'` `'>'` 放白名单，增删列也只挪 `dynTo`） |
| `dyn2To` | v70.8 可选：`{mi,ci}`，`dyn2` 为发夹 / 文字渐变（h 类）时的终点列，同 `dynTo`；`dyn2` 不是 h 类时载入丢弃。按首槽规整后 h 类总在 `dyn`，v70.8 不再写出这个键；读到时（早期 / 别处写的数据）载入随值换到 `dynTo`。两个记号的列里，发夹 / 渐变的终点引用不合格（不同声部、终点不在起点之后、目标列不存在）读时按单音记号处理 |
| `artic2` | v70.8 可选：组合演奏法的第二个，`'stacc'/'staccatissimo'/'tenuto'/'accent'/'marcato'`；合法组合＝点 / 楔 / 保持音（A 组）＋重音 / 顿强音（B 组）各一，或保持跳音 tenuto＋stacc。没有 `artic` 时载入提成 `artic`；与 `artic` 同为已知同组值（保持跳音除外）时载入丢弃；不认识的值保留、读时当没写。旧版本只画 / 播 `artic` |
| `chord` | 功能谱和弦名（谱面按调号显示级数） |
| `lyrics` | 歌词数组（按行） |
| `syl` | v69.8 可选：歌词音节位掩码数组，与 `lyrics` 按段下标对齐——`1`＝连字符（与本段下一个音节同属一个词，如 A-ve）、`2`＝延长线（本音节后拖腔）、`3`＝两者；末尾的 0 截掉、全 0 删键，只在该段歌词非空时有效。无键＝单独音节、无延长线 |
| `tieSlur` | v69.8 可选：`true`＝`tie` 这一环来自圆滑线——与下一列同音高也要重奏（播放 / MIDI 不合并，MusicXML 写 `<slur>`）；无键＝同音高按连音线合并（老口径） |
| `hid` | v70.5 可选：`1`＝隐形休止，只对 `deg=0` 有效；时值照算；v70.6 起叠放的五线谱行上不画；导出：同谱表双声部里写 `<forward>`，单声部行上写隐形休止 `print-object="no"`；有音的列上不留（编辑时自动清掉）；旧版本显示成普通休止 |
| `trem2` | v70.4 可选：双音震音杠数 1–4（八分 / 十六分 / 三十二分 / 六十四分交替），只写在一对的**第一个**音上。一对＝本列与下一列都是有音高的音、都带 2:1 连音（`tup:2, tupM:1`，时值载体：两个音各写全长，合起来占一个音的时值）。五线谱按 Gould 两音震音刻版（不印连音数字、杠在两符干之间；二分 / 全音符杠不接符干），简谱按实际时值画两个音、中间画震音斜杠，播放 / MIDI 两音交替，MusicXML 读写 `<tremolo type="start|stop">`。不成对（缺第二个音、被删改过）＝当没写；无键＝普通 2:1 连音（印「2」） |

## 和弦指法 shape 编码

字符串按 **低音弦→高音弦**（吉他 6→1 共 6 字符，尤克里里 4→1 共 4 字符）：
`x`=不弹，`0`=空弦，`1-9`=品位，10 品以上用小写字母（`a`=10, `b`=11, …base36）。
例：`x32010`=C（吉他），`0003`=C（尤克里里），`8aa988`=C 高把位 E 型。

## 谱友圈发布包（Circle Publication）

```
{ pid: "pub…",            // 发布唯一 ID
  libId, title, author,    // 来源与展示信息
  type: "guitar|uku|vox|func",
  price: number,           // 定价（0=免费）
  preview: number,         // 付费谱免费试读小节数
  pubAt: "YYYY/M/D HH:mm:ss",
  sales, tips, views,      // 销量 / 打赏 / 浏览
  data: <谱友圈格式 v1 对象>  // 发布时的内容快照
}
```

## 兼容性约定

- 读取端必须忽略未知字段；缺省字段按文档默认值处理（向前兼容）。
- 可选字段只写非缺省值，回到缺省就删键（不写 `false` / `0` / 空数组）：没用到新字段的曲谱 JSON 与旧版逐字节相同。v69.8 新增 8 个：`col.syl`、`grace.slash`、`mea.tempos`、`col.tieSlur`、`voxClefOct`、`voxTransp`、`rowNames`、`voxShort`——旧版本打开新谱时忽略它们，退回不画连字符 / 斜线照画 / 整曲一个速度 / 同音按连音线 / 实音显示 / 不印声部名。v70.0 新增 1 个：`intent`（旧版本忽略、原样保留，按谱面推断归属）；`instKey` 只增 6 个取值（v69.9 打开时键原样保留，谱名退成「器乐谱（简谱 / 五线谱）」、图标退成其他器乐 / 人声，谱面与播放不受影响）。v70.4 新增 2 个：`col.trem2`（双音震音；旧版本忽略，退回 2:1 连音「2」的显示与播放，时值不变；清洗表 SAN_NUM / SD_NUM 登记为数值字段）；`src`（旧版本忽略、原样保留；谱面与播放不读它，只有 MusicXML 导出写 `pyq-src`）。v70.5 新增 3 个：`voxLayer`、`mixer['vox:i'].lay`（见证）、`col.hid`（同谱表第二声部与隐形休止；清洗表 SAN_NUM / SD_NUM 登记为数值字段，`"1"` 转 1，不能转数的值上传拒收）——旧版本忽略、原样保留，第二声部退成紧挨着宿主的独立一行、隐形休止显示成普通休止，音符与时值不丢；旧版本增删声部后层若不再紧跟原宿主或见证错位，新版本按独立谱表打开（不挂到别的行上）。没有层、没有隐形休止的谱 JSON 与 v70.4 逐字节相同。v70.8 新增 8 个：`accCour`、`col.accShow`（含 `adds[i].accShow`）、`col.dyn2`、`col.dyn2To`、`col.artic2`、`mea.voltaNo`、`mea.rptN`、`mea.navTxt`，另 `acc:'n'` 由导入写入（既有取值）——清洗表 SAN_NUM / SD_NUM 登记 `accCour` / `accShow` / `voltaNo` / `rptN`、SAN_FREE / SD_FREE 登记 `navTxt`、`dyn2` 与 `dyn` 同样白名单保留 `'<'` `'>'`；载入（`migrate()`）只丢结构性孤儿（无 `dyn` 的 `dyn2`、非发夹的 `dyn2To`、无 `artic` 的 `artic2` 提成 `artic`、与 `volta` 不一致的 `voltaNo`、无 `repeatEnd` 的 `rptN`），`accShow` / `rptN` / `voltaNo` 元素 / `artic2` 的值域外取值与超长 `navTxt` 读时当没写（显示时截断）、不删不截，服务端不按值域拒收；旧版本忽略、原样保留（房号只到 1. / 2.、反复只奏 2 遍、导航文字回到默认、只画第一个力度 / 演奏法、不印提示记号）。例外：v70.7 及更早的载入清洗会剥掉短码与 `navTxt` 里的 `<` `>`——所以发夹 / 文字渐变与别的记号同列时放在首槽 `dyn`（旧版本只给 `dyn` 的发夹放白名单），`navTxt` 里的尖括号在旧版本打开后会丢（显示用，影响可忽略）。没用到这些字段的谱 JSON 与 v70.7 逐字节相同。
- `v` 提升时保证提供迁移函数（编辑器内置 `migrate()`）。
- 时间戳存证：对整个曲谱 JSON 字符串计算 SHA-256（`sha256:` 前缀十六进制）。
