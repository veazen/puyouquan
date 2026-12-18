'use strict';
/* tv_v709io · 互通段（互通线：TB2 扫弦 / 琶音 / 切音导出导入、TB7 导入侧；回滚常量 V709IO；规格 docs/spec-2026-12-v709.md §5、§5.5）。断言一律用 keys.js 的 gateT(ctx)。
   I0X  被测页源码 ^const V709IO = \{[^}]*\};$ 恰 1 处，键名逐字（keys.js IO_KEYS：tb2 tb7）、全为 1；页内 Object.keys(V709IO) 同序同值
   IO1  夹具 tb_strum（d / u / arp / arpd、strumTop / strumBot、strumN / strumAnchor）、tb_strum_mute：导出过 MusicXML 4.0 XSD（xmllint，元素顺序）；
        且带 <arpeggiate> 的六线谱列数＝扫弦列数、每个扫弦列每个音都带、方向按规格（d→up，u / arpd→down，arp→不写 direction）、<staccato/> 数＝切音列数（每列挂首音一个）——
        只查 XSD 在修前也绿（不写 arpeggiate 同样合法，工程审核 eng-m9），加计数修前才红
   IO2  自家往返（导出 → 导入）：tb_strum / tb_strum_mute / 预设 0 / 1 / 3 / 4 的六线谱逐列 strum、strumN / strumTop / strumBot / strumAnchor、mute 逐项相等；导出恰 1 条 pyq-strum
   IO3  剥掉 pyq-strum 再导入（第三方读法）：没有切音的 d→arp、u→arpd，arp / arpd 原样，扫弦切音（琶音记号＋跳音点）原样 d / u＋mute（审核修第 1 轮改；原为 arp / arpd＋mute），
        弦范围回到缺省；d / u 回落列数逐首计出（＝夹具里没有切音的 d / u 列数），台账没有「扫弦」「切音」「跳音」
   IO4  tb_ms_gtr（第三方式「五线谱＋六线谱」同一 part）：只建 1 条六线谱轨、tabStaff 真、没有旋律行、轨名不带「·右手 / ·左手」；
        揉弦 v（m2 1 弦 5 品）、pm（m1 前 4 列）、lr（m3 后 4 列）、扫弦 arp（m3 和弦）落库，h / p / sl / b / hm / 延长号照旧；「P.M.」不读成速度术语；跳过 0（v70.7 skip.other 11、notes 3）；
        （v7092-impl 的合并变体——五线谱侧加重音、歌词、六线谱没有的和弦音 D5、压在滑弦起点上的 P.M.，期望并不进的计数点名——审核修第 1 轮起拆开：前三样各自回落，见 ⑥；P.M. 压滑弦照走 TB7，见 ④。
        msVariant 仍留给 IO6 的 {tb2:0,tb7:0} 对拍）
   IO5  台账只计读不进的：第三方六线谱和弦每音 arpeggiate（读成 arp）、down＋首音 staccato（审核修第 1 轮起读成上扫切音 u＋mute，原为 arpd＋mute）不计；没有扫弦的列上的 staccato
        计「跳音」1（审核修第 1 轮起，原为「切音」）、倚音上的 arpeggiate 计「扫弦」1；不含读不进记号的文件台账里不出现这几类；两外壳导入报告（skipText）同文
   IO6  V709IO 各键置 0 与 v70.9.1 页（1c0efc6，snap_src.js srcPage 取）逐字节：{tb2:0, tb7:0} 与 {tb2:0, tb7:1} 下 16 预设＋两份夹具的导出；
        {tb2:0, tb7:0} 下 17 份 MusicXML 的导入结果（JSON）；{tb2:0, tb7:1} 下其中不含「五线谱＋六线谱」part 的 14 份；{tb2:1, tb7:0} 下不含扫弦 / 切音记号的 7 份（含去掉 arpeggiate 的 tb_ms_gtr）
   IO7  钢琴拆分等非互通输入不变：曲库源谱 10 首、tests/fixtures/v705 多谱表 / 六线谱夹具 9 份、v706 xhand、v70.9.1 页导出的 16 预设——被测页导入结果（JSON）与 v70.9.1 页逐字节
        （tv_b3a2 / tv_fix683 / tv_v694exp / tv_nfimport 的拆分样本由各自套件照跑）
   IO8  music21（独立读取器，tests/tv_extread.py）读被测页导出的预设 0 / 1 / 3 / 4 与 tb_strum / tb_strum_mute：逐谱表逐小节带 ArpeggioMark 的音 / 和弦数＝扫弦列数、
        staccato 数＝切音列数（六线谱行；旋律行 0）、逐小节各声部时值＝拍号。口径：music21 10.5.2 xmlToChord 把和弦各音的 expressions / articulations 按类型去重挪到和弦上——
        和弦每音都带 arpeggiate 计 1（tv_extread X4 同口径）。没有 music21：EXTREAD_REQUIRE=1 时记红，否则打「跳过」
   审核修第 1 轮（v7092-fix1，③ 互通审核 IO-M1 / IO-M2 / IO-m1–m3 / IO-n1 / IO-n2 与验收 F1–F3 / F5）补的断言：
     IO1 / IO2 / IO3 / IO8 加夹具变体 tb_strum_mute·F3（琶音＋切音、下琶音＋切音、× 切音列、没有 × 的非扫弦列＋切音）：staccato 只写在看得见的切音列（下扫 / 上扫列、
        没有扫弦的 × 列）上，看不见的只记在 pyq-strum 里、自家往返照还原；第三方读法：琶音记号＋跳音点＝扫弦切音（无向 / up→d、down→u），× 列上的跳音点＝切音，其余跳音点计「跳音」
     IO3 ② pyq-strum 条目改坏 13 种：对不上的按第三方读，扫弦与切音各至多计一次（不再重复计切音），条目的方向与本列 arpeggiate 方向不符、part 不存在都计数
     IO4 ② 带收尾钩的 bracket 写法（MuseScore textLine）与 dashes 写法结果逐字节同 · ③ 五线谱整张高八度照样配对 · ④ 只有六线谱一音一技法的冲突（P.M. 压在滑弦上、揉弦压在击弦上）
        照走 TB7 并点名（「P.M.」「揉弦」） · ⑤ 扫弦列上五线谱侧的跳音并成扫弦切音；五线谱那张也写定弦（GP 写法，v70.9.1 把它也建成六线谱轨）时照走 TB7、跳音计「跳音」 ·
        ⑥ 五线谱侧有六线谱放不下、旋律行收得下的内容（重音、歌词、六线谱没有的音、力度、渐强、第二声部、低音谱号、差两个八度的音、无扫弦列的跳音、圆滑线、速度文字、连音线）、
        或六线谱在上而声部按 MuseScore 编号（预扫判成跨谱表）时不走 TB7：导入结果与 V709IO.tb7＝0 逐字节同（v70.9.1 拆法，内容都留下）
     IO5 第三方六线谱另加 IO5C：<tied type="let-ring"/>→lr（本音已有技法的计「let ring」）、× 列上的跳音点→切音；IO5A 的下琶音＋跳音读成上扫切音、无扫弦列的跳音计「跳音」
     IO7 ② 回落样本（力度、两声部；去掉 arpeggiate）与 v70.9.1 页逐字节 · ③ 单独一张五线谱的吉他谱第 1 小节「P.M.」不再读成速度术语（v70.9.1 读成，全局行为变化）
   审核修第 2 轮（v7092-fix2，复核 RV-m1）补的断言（编号与条数不变）：
     IO4 ⑥ 加提醒变音 3 份（括号、cautionary、不带属性而引擎不印的还原号——v70.9.1 旋律行都收成 accShow）、同一类 2 份（只写 <tie> 的连音线、五线谱时值与六线谱不同）：回落，与 tb7＝0 逐字节 ·
        ④⑤ 加 7 份照走 TB7 的：括号符头、菱形符头（v70.9.1 旋律行同样不收、计数——按列点名「括号符头」「菱形符头」）、两张谱表同样的叉形符头（六线谱死音照收，不计）、
        要印的临时记号（两张谱表 G♯2，引擎照样印，不回落）、五线谱倚音上的提醒变音（计「提醒变音」）、GP 写法＋提醒变音（计「提醒变音」）、GP 写法＋不带属性的还原号（不计）
   对拍页：线上 v70.9.1＝1c0efc6（index.html 与部署提交 3f1487e 同一份，blob 668ad8ab）；本机有该提交直接取，CI 浅克隆由 snap_src.js 补取（git fetch --depth=1），不改 deploy.yml。
   env：MUSETAB_URL 被测页 · ONLY · V709_GATE=all（修前红）· EXTREAD_PY / EXTREAD_REQUIRE（IO8）。 */
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync, spawnSync } = require('child_process');
const K = require('./keys.js');
const SS = require('../snap_src.js');
const V7091 = { commit: '1c0efc6a7a5cecac00d4263b69500fb528072b90', blob: '668ad8abdb81588cdfb5c22db2b98a473a1687f9' };   /* 线上 v70.9.1（1c0efc6:muse-tab/index.html＝3f1487e 同一份） */
const J = JSON.stringify;
const SF = ['strum', 'strumN', 'strumTop', 'strumBot', 'strumAnchor', 'mute'];
/* 一列扫弦字段的规整值（缺省＝''／0／false；导入只写非缺省值） */
const nz = c => ({ strum: (c && c.strum) || '', strumN: (c && c.strumN) || 0, strumTop: (c && c.strumTop) || 0, strumBot: (c && c.strumBot) || 0, strumAnchor: (c && c.strumAnchor) || '', mute: !!(c && c.mute) });
const tabCols = s => { const out = []; ((s && s.measures) || []).forEach((m, mi) => ((m && m.tabs) || []).forEach((cols, ti) => (cols || []).forEach((c, ci) => out.push({ ti, mi, ci, c })))); return out; };
/* MusicXML 里的六线谱列（part id 以 T 起、或调用方给的 part 集）：按 part / 小节，非倚音的音一组（<chord/> 并入前一组），休止单独一组 */
const xmlCols = (x, isTab) => { const out = []; const re = /<part id="([^"]+)">([\s\S]*?)<\/part>/g; let m;
  while ((m = re.exec(x))) { const pid = m[1]; if (isTab && !isTab(pid)) continue;
    m[2].split(/<measure\b/).slice(1).forEach((mx, mi) => { let cur = null, ci = -1;
      (mx.match(/<note\b[\s\S]*?<\/note>/g) || []).forEach(n => { if (/<grace\b/.test(n)) return;
        if (/<chord\/>/.test(n) && cur) { cur.notes.push(n); return; }
        cur = { pid, mi, ci: ++ci, notes: [n], rest: /<rest\b/.test(n) }; out.push(cur); }); }); }
  return out; };
const TABP = pid => /^T\d+$/.test(pid);
const STRIP = x => x.replace(/<miscellaneous-field name="pyq-strum">[^<]*<\/miscellaneous-field>/g, '');
const ARP_DIR = { d: 'up', u: 'down', arpd: 'down', arp: '' };
const FALL = { d: 'arp', u: 'arpd', arp: 'arp', arpd: 'arpd' };   /* 第三方读法：arpeggiate 无向 / up→arp、down→arpd */
/* 审核修第 1 轮（accept F3）：看得见的切音列＝下扫 / 上扫列，或没有扫弦的 × 列（编辑器只在这两种列上画切音点）；只有这些列导出 staccato */
const muVis = c => !!(c && c.mute) && (c.strum === 'd' || c.strum === 'u' || (!c.strum && (c.notes || []).some(n => n && n.x)));
/* 第三方读法（剥掉 pyq-strum）的期望：看得见的扫弦切音原样（琶音记号＋跳音点＝扫弦切音），其余 d / u 回落成琶音；× 切音列原样；看不见的切音不写进 MusicXML、读回没有 */
const third = c => { const v = muVis(c); return { strum: (c && c.strum) ? (v ? c.strum : FALL[c.strum]) : '', mute: v }; };
/* F3 变体：tb_strum_mute 上造四种切音——m1 第 4 列琶音＋切音、m2 第 2 列下琶音＋切音（看不见）、m2 第 3 列 × 切音列（看得见）、m1 第 5 列没有 × 的非扫弦列＋切音（看不见） */
const mute3 = s0 => { const s = JSON.parse(JSON.stringify(s0)), t = (mi, ci) => s.measures[mi].tabs[0][ci];
  t(0, 3).strum = 'arp'; t(1, 1).strum = 'arpd';
  Object.assign(t(1, 2), { strum: '', mute: true, notes: [4, 3, 2].map(k => ({ s: k, f: 0, x: true })) });
  Object.assign(t(0, 4), { strum: '', mute: true });
  s.title = (s.title || 'tb_strum_mute') + '·F3'; return s; };
/* pyq-strum 改坏工具（IO3 ②；同 ③ 互通审核 check_ps.js） */
const getPS = x => { const m = x.match(/<miscellaneous-field name="pyq-strum">([^<]*)<\/miscellaneous-field>/); return m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')) : null; };
const setPS = (x, o) => x.replace(/<miscellaneous-field name="pyq-strum">[^<]*<\/miscellaneous-field>/, '<miscellaneous-field name="pyq-strum">'
  + (typeof o === 'string' ? o : JSON.stringify(o).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')) + '</miscellaneous-field>');
const dropArp = (x, mi, ci) => { const parts = x.split(/(<part id="T1">)/); const ms = parts[2].split(/(?=<measure\b)/), off = /^<measure/.test(ms[0]) ? 0 : 1;
  let col = -1; ms[mi + off] = ms[mi + off].replace(/<note\b[\s\S]*?<\/note>/g, n => { if (/<grace\b/.test(n)) return n; if (!/<chord\/>/.test(n)) col++; return col === ci ? n.replace(/<arpeggiate[^>]*\/>/g, '') : n; });
  parts[2] = ms.join(''); return parts.join(''); };
const descS = s => ((s && s.measures) || []).map((m, mi) => 'm' + (mi + 1) + ':' + ((((m && m.tabs) || [])[0]) || []).map(c => (c.strum || '-') + (c.mute ? '切' : '') + (c.strumTop ? '[' + c.strumTop + '-' + c.strumBot + ']' : '') + (c.strumN ? 'N' + c.strumN : '') + (c.strumAnchor ? 'A' : '')).join(',')).join(' ');
const obOf = r => { const o = (r && r.skip && r.skip.otherBy) || {}, z = {}; Object.keys(o).filter(k => o[k] > 0).sort().forEach(k => { z[k] = o[k]; }); return J(z); };

/* 页内工具 */
const HELP = () => {
  const cp = x => JSON.parse(JSON.stringify(x));
  window.__ioHas = () => typeof V709IO === 'object' && !!V709IO;
  /* o＝临时置的 V709IO 键（页内没有 V709IO 就照原样跑），跑完原样恢复 */
  const withIO = (o, f) => { const has = typeof V709IO === 'object' && !!V709IO; let bak = null;
    if (o && has) { bak = Object.assign({}, V709IO); Object.assign(V709IO, o); }
    try { return f(); } finally { if (bak) { Object.keys(V709IO).forEach(k => { if (!(k in bak)) delete V709IO[k]; }); Object.assign(V709IO, bak); } } };
  window.__ioExp = (s0, o) => withIO(o, () => { const o0 = song; try { return exportMusicXML(migrate(cp(s0))); } catch (e) { return 'ERR ' + e.message; } finally { song = o0; } });
  window.__ioImp = (x, o) => withIO(o, () => { let r; try { r = importMusicXML(x); } catch (e) { return { err: 'EXC ' + String(e && e.message || e).slice(0, 200) }; }
    if (!r || r.error) return { err: (r && r.error) || '空' };
    return { json: JSON.stringify(r), song: r.song, skip: r.skip, text: skipText(r.skip), warn: r.warn || '' }; });
  window.__ioPre = () => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: p.make() }));
};

/* IO5：手写的第三方六线谱（标准定弦，divisions 2，4/4 一小节） */
const TUNX = [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]].map(([s, o], i) => '<staff-tuning line="' + (i + 1) + '"><tuning-step>' + s + '</tuning-step><tuning-octave>' + o + '</tuning-octave></staff-tuning>').join('');
const TN = (s, f, st, oc, o) => '<note>' + (o.gr ? '<grace/>' : '') + (o.ch ? '<chord/>' : '') + '<pitch><step>' + st + '</step><octave>' + oc + '</octave></pitch>' + (o.gr ? '' : '<duration>' + o.d + '</duration>')
  + '<voice>1</voice><type>' + o.t + '</type>' + (o.nh ? '<notehead>' + o.nh + '</notehead>' : '') + '<notations>' + (o.nt || '') + '<technical>' + (o.tk || '') + '<string>' + s + '</string><fret>' + f + '</fret></technical></notations></note>';
const TAB3 = (nt, nt0, d) => TN(5, 3, 'C', 3, { d, t: 'quarter', nt: (nt0 || '') + nt }) + TN(4, 2, 'E', 3, { d, t: 'quarter', ch: 1, nt }) + TN(3, 0, 'G', 3, { d, t: 'quarter', ch: 1, nt });
const IO5X = body => '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>io5</work-title></work><identification><encoding><software>Hand-written fixture (v70.9.2 IO5)</software></encoding></identification>'
  + '<part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>0</fifths></key>'
  + '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>6</staff-lines>' + TUNX + '</staff-details></attributes>'
  + body + '<barline location="right"><bar-style>light-heavy</bar-style></barline></measure></part></score-partwise>';
const IO5A = IO5X(TAB3('<arpeggiate/>', '', 2) + TAB3('<arpeggiate direction="down"/>', '<articulations><staccato/></articulations>', 2)
  + TN(1, 0, 'E', 4, { d: 2, t: 'quarter', nt: '<articulations><staccato/></articulations>' })
  + TN(2, 1, 'C', 4, { gr: 1, t: 'eighth', nt: '<arpeggiate/>' }) + TN(1, 0, 'E', 4, { d: 2, t: 'quarter' }));
const IO5B = IO5X(TAB3('<arpeggiate/>', '', 2) + TAB3('<arpeggiate direction="down"/>', '<articulations><staccato/></articulations>', 2) + '<note><rest/><duration>4</duration><voice>1</voice><type>half</type></note>');
/* 审核修第 1 轮（③ 互通审核 IO-m2、accept F3）：MusicXML 3.1 起的 let ring 写法 <tied type="let-ring"/>；× 列（dead note）上的跳音点＝切音列 */
const STC = '<articulations><staccato/></articulations>';
const IO5C = IO5X(TN(1, 0, 'E', 4, { d: 2, t: 'quarter', nt: '<tied type="let-ring"/>' })
  + TN(2, 12, 'B', 4, { d: 2, t: 'quarter', nt: '<tied type="let-ring"/>', tk: '<harmonic><natural/></harmonic>' })
  + TN(4, 0, 'D', 3, { d: 2, t: 'quarter', nh: 'x', nt: STC }) + TN(3, 0, 'G', 3, { d: 2, t: 'quarter', ch: 1, nh: 'x' }) + TN(2, 0, 'B', 3, { d: 2, t: 'quarter', ch: 1, nh: 'x' })
  + '<note><rest/><duration>2</duration><voice>1</voice><type>quarter</type></note>');
/* 单独一张五线谱的吉他谱，第 1 小节 words「P.M.」＋虚线（③ 互通审核 IO-n2 std_only_pm 的同类写法） */
const STD_PM = '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>std_pm</work-title></work><identification><encoding><software>Hand-written fixture (v70.9.2 IO7)</software></encoding></identification>'
  + '<part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>0</fifths></key>'
  + '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef></attributes>'
  + '<direction placement="below"><direction-type><words>P.M.</words></direction-type><direction-type><dashes type="start" number="1"/></direction-type></direction>'
  + '<note><pitch><step>E</step><octave>2</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note><note><pitch><step>E</step><octave>2</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note>'
  + '<direction placement="below"><direction-type><dashes type="stop" number="1"/></direction-type></direction>'
  + '<note><pitch><step>G</step><octave>2</octave></pitch><duration>4</duration><voice>1</voice><type>half</type></note><barline location="right"><bar-style>light-heavy</bar-style></barline></measure></part></score-partwise>';

/* IO4 变体：五线谱侧加读不进 TAB 的东西（重音、歌词、六线谱没有的和弦音）、P.M. 压在滑弦起点（六线谱一音只记一个技法）上 */
const msVariant = x0 => {
  let x = x0; const rep = (a, b) => { const i = x.indexOf(a); if (i < 0) throw new Error('tb_ms_gtr 变体：找不到 ' + a.slice(0, 80)); x = x.slice(0, i) + b + x.slice(i + a.length); };
  const m1 = '<note><pitch><step>E</step><octave>2</octave></pitch><duration>12</duration><voice>1</voice><type>eighth</type><staff>1</staff></note>';
  rep(m1, m1.replace('</note>', '<notations><articulations><accent/></articulations></notations></note>'));
  const m2 = '<staff>1</staff><notations><slur type="start" number="1"/></notations></note>';
  rep(m2, m2.replace('</note>', '<lyric number="1"><syllabic>single</syllabic><text>啊</text></lyric></note>'));
  const m4a = '<note><pitch><step>A</step><octave>4</octave></pitch><duration>12</duration><voice>1</voice><type>eighth</type><staff>1</staff><notations><slide line-type="solid" number="1" type="start"/></notations></note>';
  const m4b = '<note><pitch><step>B</step><octave>4</octave></pitch><duration>12</duration><voice>1</voice><type>eighth</type><staff>1</staff><notations><slide line-type="solid" number="1" type="stop"/></notations></note>';
  rep(m4a + m4b, '<direction placement="below"><direction-type><words>P.M.</words></direction-type><direction-type><dashes type="start" number="3"/></direction-type><staff>1</staff></direction>'
    + m4a + m4b + '<direction placement="below"><direction-type><dashes type="stop" number="3"/></direction-type><staff>1</staff></direction>');
  const m5 = '<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>96</duration><voice>1</voice><type>whole</type><staff>1</staff><notations><fermata type="upright"/></notations></note><backup>';
  rep(m5, m5.replace('<backup>', '<note><chord/><pitch><step>D</step><octave>5</octave></pitch><duration>96</duration><voice>1</voice><type>whole</type><staff>1</staff></note><backup>'));
  return x; };
const noArp = x => x.replace(/<arpeggiate[^>]*\/>/g, '').replace(/<notations><\/notations>/g, '');
/* ===== 审核修第 1 轮：tb_ms_gtr 变体（IO4 ②–⑥、IO7 ②）。片段都是 tb_ms_gtr.musicxml 里逐字出现的 ===== */
const repX = (x, a, b, what) => { const i = x.indexOf(a); if (i < 0) throw new Error('tb_ms_gtr 变体（' + what + '）：找不到 ' + a.slice(0, 80)); return x.slice(0, i) + b + x.slice(i + a.length); };
const MSF = {
  pm0: '<direction placement="below"><direction-type><words>P.M.</words></direction-type><direction-type><dashes type="start" number="1"/></direction-type><staff>1</staff></direction>',
  pm1: '<direction placement="below"><direction-type><dashes type="stop" number="1"/></direction-type><staff>1</staff></direction>',
  e2: '<note><pitch><step>E</step><octave>2</octave></pitch><duration>12</duration><voice>1</voice><type>eighth</type><staff>1</staff></note>',
  g2: '<note><pitch><step>G</step><octave>2</octave></pitch><duration>24</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>',
  a2: '<note><pitch><step>A</step><octave>2</octave></pitch><duration>24</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>',
  bk1: '<backup><duration>96</duration></backup>',
  ta2: '<note><pitch><step>A</step><octave>2</octave></pitch><duration>24</duration><voice>5</voice><type>quarter</type><staff>2</staff><notations><technical><string>5</string><fret>0</fret></technical></notations></note>',
  g3: '<note><pitch><step>G</step><octave>3</octave></pitch><duration>12</duration><voice>1</voice><type>eighth</type><staff>1</staff><notations><slur type="start" number="1"/></notations></note>',
  a4: '<note><pitch><step>A</step><octave>4</octave></pitch><duration>48</duration><voice>1</voice><type>half</type><staff>1</staff><notations><ornaments><wavy-line',
  c3: '<note><pitch><step>C</step><octave>3</octave></pitch><duration>48</duration><voice>1</voice><type>half</type><staff>1</staff><notations><arpeggiate direction="up"/></notations></note>',
  clef1: '<clef number="1"><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>',
  tg2: '<note><pitch><step>G</step><octave>2</octave></pitch><duration>24</duration><voice>5</voice><type>quarter</type><staff>2</staff><notations><technical><string>6</string><fret>3</fret></technical></notations></note>' };
/* 审核修第 2 轮（RV-m1）：在 <type> 后插 <accidental> / <notehead>（MusicXML 元素顺序 type, dot, accidental, time-modification, stem, notehead, staff） */
const afterType = (n, frag) => n.replace('</type>', '</type>' + frag);
/* 五线谱那张也写定弦（Guitar Pro 等的写法） */
const GPX = x => repX(x, '<staff-details number="2">', '<staff-details number="1"><staff-lines>5</staff-lines>'
  + [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]].map(([st, o], i) => '<staff-tuning line="' + (i + 1) + '"><tuning-step>' + st + '</tuning-step><tuning-octave>' + o + '</tuning-octave></staff-tuning>').join('')
  + '</staff-details><staff-details number="2">', 'GP 定弦');
/* 倚音 F♯2（五线谱 voice 1 / 六线谱 voice 5、6 弦 2 品） */
const GR = (v, st, mid, nt) => '<note><grace slash="yes"/><pitch><step>F</step><alter>1</alter><octave>2</octave></pitch><voice>' + v + '</voice><type>eighth</type>' + (mid || '') + '<staff>' + st + '</staff>' + (nt || '') + '</note>';
const sharpG2 = (n, tab) => tab ? n.replace('<step>G</step>', '<step>G</step><alter>1</alter>').replace('<fret>3</fret>', '<fret>4</fret>')
  : afterType(n.replace('<step>G</step>', '<step>G</step><alter>1</alter>'), '<accidental>sharp</accidental>');
/* 去掉第 1 小节的「P.M.」（回落样本用：tb7＝0 时它是速度术语、tb7＝1 时是标注，去掉后两者逐字节可比） */
const noPM1 = x => repX(repX(x, MSF.pm0, '', 'noPM1'), MSF.pm1, '', 'noPM1');
/* 带收尾钩的虚线：MuseScore textLine() 有钩写 <bracket line-end="down">、无钩才写 <dashes>（③ 互通审核 IO-M1） */
const toBracket = x => x.replace(/<dashes type="start" number="(\d+)"\/>/g, '<bracket type="start" number="$1" line-end="none" line-type="dashed"/>')
  .replace(/<dashes type="stop" number="(\d+)"\/>/g, '<bracket type="stop" number="$1" line-end="down" end-length="15"/>');
/* 五线谱侧整张高八度（记谱音写法；accept F2：整张谱表一致的偏移照样配对） */
const std8va = x => x.replace(/<note>(?:(?!<\/note>)[\s\S])*?<staff>1<\/staff>(?:(?!<\/note>)[\s\S])*?<\/note>/g, n => n.replace(/<octave>(\d)<\/octave>/, (_, o) => '<octave>' + (+o + 1) + '</octave>'));
const nt1 = (n, nt) => n.replace('</note>', '<notations>' + nt + '</notations></note>');
const V2N = (v, st, sf) => '<note><pitch><step>E</step><octave>2</octave></pitch><duration>48</duration><voice>' + v + '</voice><type>half</type><staff>' + st + '</staff>'
  + (sf ? '<notations><technical><string>6</string><fret>0</fret></technical></notations>' : '') + '</note>';
/* 回落样本（以 noPM1 为底）：五线谱侧各加一样六线谱放不下、旋律行收得下的内容 */
const FALLBACK = [
  ['重音', x => repX(x, MSF.e2, nt1(MSF.e2, '<articulations><accent/></articulations>'), '重音')],
  ['歌词', x => repX(x, MSF.g3, MSF.g3.replace('</note>', '<lyric number="1"><syllabic>single</syllabic><text>啊</text></lyric></note>'), '歌词')],
  ['六线谱没有的音', x => repX(x, '<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>96</duration><voice>1</voice><type>whole</type><staff>1</staff><notations><fermata type="upright"/></notations></note><backup>',
    '<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>96</duration><voice>1</voice><type>whole</type><staff>1</staff><notations><fermata type="upright"/></notations></note><note><chord/><pitch><step>D</step><octave>5</octave></pitch><duration>96</duration><voice>1</voice><type>whole</type><staff>1</staff></note><backup>', '和弦音')],
  ['力度', x => repX(x, MSF.e2, '<direction placement="below"><direction-type><dynamics><mf/></dynamics></direction-type><staff>1</staff></direction>' + MSF.e2, '力度')],
  ['渐强', x => repX(repX(x, MSF.g3, '<direction placement="below"><direction-type><wedge type="crescendo" number="1"/></direction-type><staff>1</staff></direction>' + MSF.g3, '渐强'),
    MSF.a4, '<direction placement="below"><direction-type><wedge type="stop" number="1"/></direction-type><staff>1</staff></direction>' + MSF.a4, '渐强')],
  ['两声部', x => repX(repX(x, MSF.bk1, MSF.bk1 + V2N(2, 1) + V2N(2, 1) + MSF.bk1, '两声部'), MSF.ta2, MSF.ta2 + MSF.bk1 + V2N(6, 2, 1) + V2N(6, 2, 1), '两声部')],
  ['低音谱号', x => repX(x, MSF.clef1, '<clef number="1"><sign>F</sign><line>4</line></clef>', '低音谱号')],
  ['差两个八度的音（带揉弦）', x => repX(x, MSF.a4, MSF.a4.replace('<octave>4</octave>', '<octave>2</octave>'), '八度')],
  ['无扫弦列的跳音', x => repX(x, MSF.g2, nt1(MSF.g2, '<articulations><staccato/></articulations>'), '跳音')],
  ['圆滑线', x => repX(repX(x, MSF.g2, nt1(MSF.g2, '<slur type="start" number="2"/>'), '圆滑线'), MSF.a2, nt1(MSF.a2, '<slur type="stop" number="2"/>'), '圆滑线')],
  ['速度文字', x => repX(x, MSF.e2, '<direction placement="above"><direction-type><words>Moderato</words></direction-type><staff>1</staff></direction>' + MSF.e2, '速度文字')],
  ['连音线', x => { const a = MSF.e2.replace('<voice>', '<tie type="start"/><voice>'), b = MSF.e2.replace('<voice>', '<tie type="stop"/><voice>');
    return repX(x, MSF.e2 + MSF.e2, nt1(a, '<tied type="start"/>') + nt1(b, '<tied type="stop"/>'), '连音线'); }],
  /* 审核修第 2 轮（RV-m1）：提醒变音——旋律行收成 accShow（v70.8 T14：括号 / cautionary 一律收，不带属性的按引擎印不印判），联排五线谱没有这一项 */
  ['提醒变音（括号）', x => repX(x, MSF.e2, afterType(MSF.e2, '<accidental parentheses="yes">natural</accidental>'), '提醒变音')],
  ['提醒变音（cautionary）', x => repX(x, MSF.e2, afterType(MSF.e2, '<accidental cautionary="yes">natural</accidental>'), '提醒变音')],
  ['不带属性、引擎不印的还原号', x => repX(x, MSF.e2, afterType(MSF.e2, '<accidental>natural</accidental>'), '提醒变音')],
  /* 同一类（五线谱音的直接子元素，本轮自查）：只写 <tie>（不写 <tied>）的连音线、五线谱时值与六线谱不同 */
  ['只写 <tie> 的连音线', x => repX(x, MSF.e2 + MSF.e2, MSF.e2.replace('<voice>', '<tie type="start"/><voice>') + MSF.e2.replace('<voice>', '<tie type="stop"/><voice>'), '只写 tie')],
  ['五线谱时值与六线谱不同', x => repX(x, MSF.g2 + MSF.a2, MSF.g2.replace('<duration>24</duration>', '<duration>48</duration>').replace('<type>quarter</type>', '<type>half</type>'), '时值')],
  /* 六线谱在上、声部仍按 MuseScore 编号（六线谱 voice 5 写在第 1 张）：预扫按编号把两边都判成跨谱表的音——不硬合（v7092-impl 此时建出一条全是休止的六线谱轨） */
  ['六线谱在上（voice 5 写在第 1 张）', x => x.replace(/<staff>1<\/staff>/g, '<staff>@</staff>').replace(/<staff>2<\/staff>/g, '<staff>1</staff>').replace(/<staff>@<\/staff>/g, '<staff>2</staff>')
    .replace('<clef number="1">', '<clef number="@">').replace('<clef number="2">', '<clef number="1">').replace('<clef number="@">', '<clef number="2">').replace('<staff-details number="2">', '<staff-details number="1">')]];
/* 照走 TB7 的样本（六线谱一音一技法的冲突只点名、五线谱侧跳音并成扫弦切音） */
const KEEP = [
  ['P.M. 压在滑弦起点', x => { const m4a = '<note><pitch><step>A</step><octave>4</octave></pitch><duration>12</duration><voice>1</voice><type>eighth</type><staff>1</staff><notations><slide line-type="solid" number="1" type="start"/></notations></note>';
    const m4b = '<note><pitch><step>B</step><octave>4</octave></pitch><duration>12</duration><voice>1</voice><type>eighth</type><staff>1</staff><notations><slide line-type="solid" number="1" type="stop"/></notations></note>';
    return repX(x, m4a + m4b, '<direction placement="below"><direction-type><words>P.M.</words></direction-type><direction-type><dashes type="start" number="3"/></direction-type><staff>1</staff></direction>'
      + m4a + m4b + '<direction placement="below"><direction-type><dashes type="stop" number="3"/></direction-type><staff>1</staff></direction>', 'P.M. 压滑弦'); }, { 'P.M.': 1 }],
  ['揉弦压在击弦起点', x => repX(x, MSF.g3, MSF.g3.replace('<slur type="start" number="1"/>', '<slur type="start" number="1"/><ornaments><wavy-line type="start" number="2"/></ornaments>'), '揉弦压击弦'), { '揉弦': 1 }],
  ['扫弦列上的跳音', x => repX(x, MSF.c3, MSF.c3.replace('<arpeggiate direction="up"/>', '<articulations><staccato/></articulations><arpeggiate direction="up"/>'), '扫弦列跳音'), {}],
  /* 五线谱那张也写定弦（Guitar Pro 等的写法）：v70.9.1 把它也建成六线谱轨、旋律行收得下的记号那边同样读不进——照走 TB7，读不进的跳音点计「跳音」 */
  ['五线谱也写定弦（GP 写法）＋无扫弦列的跳音', x => repX(GPX(x), MSF.g2, nt1(MSF.g2, '<articulations><staccato/></articulations>'), 'GP 跳音'), { staccato: 1 }],
  /* 审核修第 2 轮（RV-m1）：符头样式 v70.9.1 旋律行同样不收、计数——照走 TB7、按列点名（名同 ledHead）；六线谱同一音同样符头的不重复计（叉形在六线谱上＝死音，照收）；
     要印的临时记号（引擎照样印）不回落；倚音上的提醒变音 v70.9.1 同样不收、计数——照走 TB7 计「提醒变音」；GP 写法的提醒变音计「提醒变音」（v70.9.1 六线谱台账同名），不带属性的不计 */
  ['括号符头', x => repX(x, MSF.e2, afterType(MSF.e2, '<notehead parentheses="yes">normal</notehead>'), '括号符头'), { 'notehead-paren': 1 }],
  ['菱形符头', x => repX(x, MSF.e2, afterType(MSF.e2, '<notehead>diamond</notehead>'), '菱形符头'), { 'notehead-diamond': 1 }],
  ['两张谱表同样的叉形符头', x => repX(repX(x, MSF.g2, afterType(MSF.g2, '<notehead>x</notehead>'), '叉形'), MSF.tg2, afterType(MSF.tg2, '<notehead>x</notehead>'), '叉形'), {}],
  ['要印的临时记号（两张谱表都是 G♯2）', x => repX(repX(x, MSF.g2, sharpG2(MSF.g2), 'G♯'), MSF.tg2, sharpG2(MSF.tg2, 1), 'G♯'), {}],
  ['五线谱倚音上的提醒变音', x => repX(repX(x, MSF.g2, GR(1, 1, '<accidental parentheses="yes">sharp</accidental>') + MSF.g2, '倚音'),
    MSF.tg2, GR(5, 2, '', '<notations><technical><string>6</string><fret>2</fret></technical></notations>') + MSF.tg2, '倚音'), { accidental: 1 }],
  ['五线谱也写定弦（GP 写法）＋提醒变音', x => repX(GPX(x), MSF.e2, afterType(MSF.e2, '<accidental parentheses="yes">natural</accidental>'), 'GP 提醒变音'), { accidental: 1 }],
  ['五线谱也写定弦（GP 写法）＋不带属性的还原号', x => repX(GPX(x), MSF.e2, afterType(MSF.e2, '<accidental>natural</accidental>'), 'GP 还原号'), {}]];

module.exports = {
  seg: 'io', owner: '互通线', ids: ['I0X', 'IO1', 'IO2', 'IO3', 'IO4', 'IO5', 'IO6', 'IO7', 'IO8'],
  run: async ctx => {
    const T = K.gateT(ctx), { EV, want } = ctx;
    const t00 = Date.now(), tick = (id, t0) => console.log('ℹ️ ' + id + ' 用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
    const PAGE = K.fileOf(ctx.URL0);
    const FX = f => path.join(ctx.FXN, f), rd = f => fs.readFileSync(f, 'utf8');
    const STRUM = JSON.parse(rd(FX('tb_strum.json'))), MUTE = JSON.parse(rd(FX('tb_strum_mute.json'))), MS = rd(FX('tb_ms_gtr.musicxml')), MUTE3 = mute3(MUTE);
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq_v709io_')); let nf = 0;
    const XSD = path.join(ctx.TESTS, 'fixtures', 'xsd', 'musicxml.xsd');
    const xsdErr = xml => { const f = path.join(TMP, (nf++) + '.musicxml'); fs.writeFileSync(f, xml);
      try { execFileSync('xmllint', ['--noout', '--schema', XSD, f], { stdio: ['ignore', 'pipe', 'pipe'] }); return null; }
      catch (e) { return String(e.stderr || e.message || '').split('\n').filter(l => /error/i.test(l)).slice(0, 2).join(' | ') || 'xmllint 失败'; } };
    const shut = async x => { if (x) try { await x.ctx.close(); } catch (_) {} };
    const P = await ctx.open('x=1'); await P.pg.evaluate(HELP);
    const exp = (pg, s, o) => EV(pg, a => window.__ioExp(a.s, a.o), { s, o: o || null });
    const imp = (pg, x, o) => EV(pg, a => window.__ioImp(a.x, a.o), { x, o: o || null });
    const PRE = await EV(P.pg, () => window.__ioPre());
    const pick = [0, 1, 3, 4].map(i => PRE[i]).filter(Boolean);
    const RT = [{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }, { name: 'tb_strum_mute·F3', song: MUTE3 }].concat(pick);   /* 往返样本：两份夹具＋F3 变体＋带扫弦的 4 个预设 */

    /* ================= I0X ================= */
    if (want('I0X')) {
      let src = ''; try { src = fs.readFileSync(PAGE, 'utf8'); } catch (_) {}
      const hit = src.match(/^const V709IO = \{[^}]*\};$/mg) || [];
      const body = hit.length === 1 ? hit[0].slice('const V709IO = {'.length, -2).split(',').map(p => p.trim().split(':').map(y => y.trim())) : [];
      const pv = await EV(P.pg, () => typeof V709IO === 'object' && V709IO ? { k: Object.keys(V709IO), v: Object.values(V709IO) } : null);
      const want0 = K.IO_KEYS.map(x => x.k);
      const ok = hit.length === 1 && J(body.map(p => p[0])) === J(want0) && body.every(p => p[1] === '1') && !!pv && !pv.err && J(pv.k) === J(want0) && pv.v.every(v => v === 1);
      T(ok, 'I0X 「const V709IO = {…};」独占一行恰 1 处，键名逐字 ' + want0.join(' ') + '、全为 1；页内 V709IO 同序同值', J({ nLine: hit.length, body, page: pv }));
    }

    /* ================= IO1 ================= */
    if (want('IO1')) {
      const t0 = Date.now(), bad = [], rep = [];
      for (const it of [{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }, { name: 'tb_strum_mute·F3', song: MUTE3, f3: 1 }]) {
        const x = await exp(P.pg, it.song);
        if (typeof x !== 'string' || /^ERR/.test(x)) { bad.push(it.name + ' 导出失败 ' + J(x).slice(0, 120)); continue; }
        const e = xsdErr(x); if (e) bad.push(it.name + ' XSD：' + e);
        const XC = xmlCols(x, TABP), SC = tabCols(it.song);
        const byKey = new Map(XC.map(c => ['T' + (+c.pid.slice(1) - 1) + ':' + c.mi + ':' + c.ci, c]));   /* 导出 part id T1… ↔ tabVoices 下标 0… */
        let nStrum = 0, nMute = 0, nVis = 0, nArpCol = 0, nStac = 0, dirBad = [];
        XC.forEach(c => { if (c.notes.some(n => /<arpeggiate\b/.test(n))) nArpCol++; c.notes.forEach(n => { nStac += (n.match(/<staccato\/>/g) || []).length; }); });
        SC.forEach(({ ti, mi, ci, c }) => { const xc = byKey.get('T' + ti + ':' + mi + ':' + ci);
          if (c.strum) { nStrum++; const dir = ARP_DIR[c.strum];
            const okDir = !!xc && !xc.rest && xc.notes.every(n => { const a = n.match(/<arpeggiate(?: direction="(up|down)")?\/>/); return !!a && (a[1] || '') === dir; });
            if (!okDir) dirBad.push((mi + 1) + '.' + (ci + 1) + ' ' + c.strum); }
          if (c.mute) { nMute++; const st = xc ? xc.notes.map(n => (n.match(/<staccato\/>/g) || []).length) : [];
            /* 审核修第 1 轮（accept F3）：只有看得见的切音列写 staccato（挂首音）；琶音列、没有 × 的非扫弦列上的 mute 不写（别的软件会印成跳音点） */
            if (muVis(c)) { nVis++; if (!(st[0] === 1 && st.slice(1).every(v => !v))) dirBad.push((mi + 1) + '.' + (ci + 1) + ' 切音 staccato ' + J(st)); }
            else if (st.some(v => v)) dirBad.push((mi + 1) + '.' + (ci + 1) + ' 看不见的切音（' + (c.strum || '非扫弦') + '）写了 staccato ' + J(st)); } });
        rep.push(it.name + '：扫弦列 ' + nStrum + ' / 带 arpeggiate 的列 ' + nArpCol + '；切音列 ' + nMute + '（看得见 ' + nVis + '）/ staccato ' + nStac);
        if (!(nStrum > 0 && nArpCol === nStrum)) bad.push(it.name + ' 带 arpeggiate 的列 ' + nArpCol + ' ≠ 扫弦列 ' + nStrum);
        if (nStac !== nVis) bad.push(it.name + ' staccato ' + nStac + ' ≠ 看得见的切音列 ' + nVis);
        if (it.f3 && !(nMute === 6 && nVis === 3)) bad.push(it.name + ' 变体切音列 ' + nMute + ' / 看得见 ' + nVis + '（应 6 / 3）');
        if (dirBad.length) bad.push(it.name + ' 方向 / 逐音不符 ' + dirBad.length + '：' + dirBad.slice(0, 6).join('、'));
      }
      ctx.note('IO1 ' + rep.join('；'));
      T(!bad.length, 'IO1 tb_strum / tb_strum_mute（含 F3 变体）导出过 MusicXML 4.0 XSD（元素顺序）；带 <arpeggiate> 的列数＝扫弦列数（每音都带，d→up、u / arpd→down、arp 不写 direction），'
        + '<staccato/> 数＝看得见的切音列数（下扫 / 上扫列与没有扫弦的 × 列，每列挂首音；琶音列、非 × 列上的切音不写）', J(bad));
      tick('IO1', t0);
    }

    /* ================= IO2 / IO3 ================= */
    if (want('IO2') || want('IO3')) {
      const t0 = Date.now(), b2 = [], b3 = [], r2 = [], r3 = [];
      for (const it of RT) {
        const x = await exp(P.pg, it.song);
        if (typeof x !== 'string' || /^ERR/.test(x)) { b2.push(it.name + ' 导出失败'); b3.push(it.name + ' 导出失败'); continue; }
        const nF = (x.match(/<miscellaneous-field name="pyq-strum">/g) || []).length;
        const SC = tabCols(it.song), nS = SC.filter(z => z.c.strum).length;
        if (want('IO2')) {
          const im = await imp(P.pg, x);
          if (im.err) b2.push(it.name + ' 导入失败 ' + im.err);
          else { const IC = new Map(tabCols(im.song).map(z => [z.ti + ':' + z.mi + ':' + z.ci, z.c])), df = [];
            SC.forEach(({ ti, mi, ci, c }) => { const a = nz(c), b = nz(IC.get(ti + ':' + mi + ':' + ci)); if (J(a) !== J(b)) df.push((ti + 1) + '·' + (mi + 1) + '.' + (ci + 1) + ' ' + J(a) + '→' + J(b)); });
            if (nF !== 1) b2.push(it.name + ' pyq-strum ' + nF + ' 条（应 1）');
            if (df.length) b2.push(it.name + ' 逐列不等 ' + df.length + '：' + df.slice(0, 4).join('；'));
            r2.push(it.name + ' ' + SC.length + ' 列（扫弦 ' + nS + '）'); }
        }
        if (want('IO3')) {
          const im = await imp(P.pg, STRIP(x));
          if (im.err) b3.push(it.name + ' 导入失败 ' + im.err);
          else { const IC = new Map(tabCols(im.song).map(z => [z.ti + ':' + z.mi + ':' + z.ci, z.c])), df = []; let nFall = 0, nDU = 0, nKeep = 0;
            /* 审核修第 1 轮（accept F3）：琶音记号＋跳音点读成扫弦切音（无向 / up→d、down→u）——看得见的扫弦切音原样往返；没有切音的 d / u 回落成琶音；× 切音列原样 */
            SC.forEach(({ ti, mi, ci, c }) => { const w = nz(third(c)), b = nz(IC.get(ti + ':' + mi + ':' + ci));
              if ((c.strum === 'd' || c.strum === 'u') && !muVis(c)) { nDU++; if (b.strum === FALL[c.strum]) nFall++; }
              if (muVis(c) && b.mute && b.strum === (c.strum || '')) nKeep++;
              if (J(w) !== J(b)) df.push((ti + 1) + '·' + (mi + 1) + '.' + (ci + 1) + ' ' + (c.strum || '-') + (c.mute ? '+切音' : '') + '→' + J(b)); });
            const ob = (im.skip && im.skip.otherBy) || {};
            if (df.length) b3.push(it.name + ' 逐列不符 ' + df.length + '：' + df.slice(0, 4).join('；'));
            if (nFall !== nDU) b3.push(it.name + ' d / u 回落 ' + nFall + ' ≠ ' + nDU);
            if (ob['扫弦'] || ob['切音'] || ob.staccato) b3.push(it.name + ' 台账有扫弦 / 切音 / 跳音 ' + J({ 扫弦: ob['扫弦'], 切音: ob['切音'], 跳音: ob.staccato }));
            r3.push(it.name + ' d / u 回落 ' + nFall + '/' + nDU + '、切音原样 ' + nKeep); }
        }
      }
      /* IO3 ② pyq-strum 条目改坏（③ 互通审核 IO-m3）：tb_strum_mute 新导出为底逐项改坏——对不上的列按第三方读，扫弦（含弦范围）与切音各至多计一次；
         条目的扫弦方向与本列 arpeggiate 方向不符（d↔u）、条目多出来（小节 / 列 / part 不存在）都计数 */
      if (want('IO3')) {
        const x0 = await exp(P.pg, MUTE), ps = getPS(x0), B0 = 'm1:d,d,u,d切,u,d,u m2:d切,u切,d,d切[1-4]', FB = 'm1:arp,arp,arpd,d切,arpd,arp,arpd m2:d切,u切,arp,d切';
        const add = o => { const z = Object.assign({}, ps); Object.keys(o).forEach(k => { if (o[k] === null) delete z[k]; else z[k] = o[k]; }); return setPS(x0, z); };
        const C3 = !ps ? [] : [
          ['JSON 坏掉', setPS(x0, '{bad json'), FB, { 扫弦: 1 }],
          ['JSON 是数组', setPS(x0, '[1,2]'), FB, { 扫弦: 1 }],
          ['多一条：不存在的小节', add({ 'T1:9:0': { strum: 'd' } }), B0, { 扫弦: 1 }],
          ['多一条：不存在的列（切音）', add({ 'T1:0:99': { mute: true } }), B0, { 切音: 1 }],
          ['多一条：不存在的 part T9', add({ 'T9:0:0': { strum: 'u' } }), B0, { 扫弦: 1 }],
          ['取值非法 strum=zz', add({ 'T1:0:0': { strum: 'zz' } }), 'm1:arp,d,u,d切,u,d,u m2:d切,u切,d,d切[1-4]', { 扫弦: 1 }],
          ['取值越界 strumN=99', add({ 'T1:0:1': { strum: 'd', strumN: 99 } }), 'm1:d,arp,u,d切,u,d,u m2:d切,u切,d,d切[1-4]', { 扫弦: 1 }],
          ['m1 第 1 列删掉 arpeggiate', dropArp(x0, 0, 0), 'm1:-,d,u,d切,u,d,u m2:d切,u切,d,d切[1-4]', { 扫弦: 1 }],
          ['m2 第 1 列删掉 arpeggiate（条目 d＋切音，staccato 还在）', dropArp(x0, 1, 0), 'm1:d,d,u,d切,u,d,u m2:-,u切,d,d切[1-4]', { 切音: 1, 扫弦: 1 }],
          ['前两列条目互换（同值）', (() => { const k = Object.keys(ps); return add({ [k[0]]: ps[k[1]], [k[1]]: ps[k[0]] }); })(), B0, {}],
          ['m1 第 3 / 4 列条目改值（u→d、d切→u切）', add({ 'T1:0:2': { strum: 'd' }, 'T1:0:3': { strum: 'u', mute: true } }), 'm1:d,d,arpd,d切,u,d,u m2:d切,u切,d,d切[1-4]', { 扫弦: 2 }],
          ['删掉一条（m1 第 4 列 d＋切音）', add({ 'T1:0:3': null }), B0, {}],
          ['m2 第 1 列条目去掉切音（staccato 还在）', add({ 'T1:1:0': { strum: 'd' } }), B0, {}]];
        const b32 = [];
        if (!ps) b32.push('tb_strum_mute 导出没有 pyq-strum');
        for (const [nm, xx, wd, wo] of C3) { const r = await imp(P.pg, xx);
          if (r.err) { b32.push(nm + ' 导入失败 ' + r.err); continue; }
          const d = descS(r.song), o = obOf(r), wo2 = obOf({ skip: { otherBy: wo } });
          if (d !== wd || o !== wo2) b32.push(nm + '：' + d + ' ' + o + '（应 ' + wd + ' ' + wo2 + '）'); }
        ctx.note('IO3 ② pyq-strum 改坏 ' + C3.length + ' 种');
        T(!b32.length && C3.length === 13, 'IO3 ② pyq-strum 条目改坏 13 种：对不上的列按第三方读，扫弦与切音各至多计一次（不重复计切音），方向不符、条目多出来（小节 / 列 / part 不存在）都计数', J(b32));
      }
      if (want('IO2')) { ctx.note('IO2 ' + r2.join('；'));
        T(!b2.length && r2.length === RT.length, 'IO2 自家往返 ' + RT.length + ' 份（tb_strum、tb_strum_mute 与其 F3 变体、预设 0 / 1 / 3 / 4）：六线谱逐列 strum、strumN / strumTop / strumBot / strumAnchor、mute 逐项相等，导出恰 1 条 pyq-strum', J(b2)); }
      if (want('IO3')) { ctx.note('IO3 ' + r3.join('；'));
        T(!b3.length && r3.length === RT.length, 'IO3 剥掉 pyq-strum 再导入（' + RT.length + ' 份）：没有切音的 d→arp、u→arpd，arp / arpd 原样；扫弦切音（琶音记号＋跳音点）与 × 切音列原样；'
          + '看不见的切音（琶音列、非 × 列）不写进 MusicXML、读回没有；弦范围回缺省；d / u 回落列数＝夹具里没有切音的 d / u 列数；台账不出现扫弦 / 切音 / 跳音', J(b3)); }
      tick('IO2/IO3', t0);
    }

    /* ================= IO4 ================= */
    if (want('IO4')) {
      const t0 = Date.now(), bad = [];
      const col = (s, mi, ci) => (((s.measures[mi] || {}).tabs || [])[0] || [])[ci] || {};
      const techs = c => (c.notes || []).map(n => n.tech || '');
      const im = await imp(P.pg, MS);
      if (im.err) bad.push('导入失败 ' + im.err);
      else {
        const s = im.song, sk = im.skip || {};
        if (!((s.tabVoices || []).length === 1 && !(s.voxVoices || []).length && s.tabStaff === true && s.tabVoices[0] === 'Guitar')) bad.push('轨 ' + J({ tab: s.tabVoices, vox: s.voxVoices, tabStaff: s.tabStaff }));
        if (/·(右手|左手)/.test(J(s.tabVoices || []) + J(s.voxVoices || []))) bad.push('轨名带 ·右手 / ·左手');
        if (/P\.?\s*M/i.test(s.tempoTerm || '')) bad.push('「P.M.」读成速度术语 ' + s.tempoTerm);
        [0, 1, 2, 3].forEach(ci => { if (techs(col(s, 0, ci)).join() !== 'pm') bad.push('m1 第 ' + (ci + 1) + ' 列 ' + J(techs(col(s, 0, ci))) + '（应 pm）'); });
        if (J(techs(col(s, 1, 0))) !== J(['h']) || J(techs(col(s, 1, 1))) !== J(['p']) || J(techs(col(s, 1, 3))) !== J(['v'])) bad.push('m2 技法 ' + J([0, 1, 2, 3].map(ci => techs(col(s, 1, ci)))) + '（应 h / p / - / v）');
        if (col(s, 2, 0).strum !== 'arp' || (col(s, 2, 0).notes || []).length !== 5) bad.push('m3 和弦 ' + J({ strum: col(s, 2, 0).strum, n: (col(s, 2, 0).notes || []).length }) + '（应 arp、5 音）');
        [1, 2, 3, 4].forEach(ci => { if (techs(col(s, 2, ci)).join() !== 'lr') bad.push('m3 第 ' + (ci + 1) + ' 列 ' + J(techs(col(s, 2, ci))) + '（应 lr）'); });
        if (J([0, 2, 3].map(ci => techs(col(s, 3, ci)).join())) !== J(['sl', 'b', 'hm'])) bad.push('m4 技法 ' + J([0, 1, 2, 3].map(ci => techs(col(s, 3, ci)))));
        if (!col(s, 4, 0).ferm || (col(s, 4, 0).notes || []).length !== 6) bad.push('m5 ' + J({ ferm: col(s, 4, 0).ferm, n: (col(s, 4, 0).notes || []).length }));
        if (sk.other || sk.notes || sk.voices) bad.push('跳过 ' + J({ other: sk.other, notes: sk.notes, voices: sk.voices, otherBy: sk.otherBy }) + ' · ' + im.text);
      }
      if (!im.err) ctx.note('IO4 tb_ms_gtr 导入报告：' + (im.text || '（无跳过）') + ' · 轨 ' + J(im.song.tabVoices) + ' / ' + J(im.song.voxVoices) + ' · tabStaff ' + im.song.tabStaff);
      /* 审核修第 1 轮 ②③：带收尾钩的 bracket 写法（③ 互通审核 IO-M1）、五线谱整张高八度（accept F2）——导入结果与 tb_ms_gtr 逐字节同 */
      const techM = s => ((s && s.measures) || []).map((m, mi) => 'm' + (mi + 1) + ':' + ((((m && m.tabs) || [])[0]) || []).map(c => (c.notes || []).map(n => n.tech || '-').join('') + (c.strum ? '/' + c.strum : '') + (c.mute ? '切' : '')).join(',')).join(' ');
      const tb7of = s => (s.tabVoices || []).length === 1 && !(s.voxVoices || []).length && s.tabStaff === true;
      for (const [nm, f] of [['② bracket 写法', toBracket], ['③ 五线谱整张高八度', std8va]]) {
        let xx = null; try { xx = f(MS); } catch (e) { bad.push(nm + ' 造样本失败 ' + e.message); continue; }
        const r = await imp(P.pg, xx); if (r.err) { bad.push(nm + ' 导入失败 ' + r.err); continue; }
        if (im.err || r.json !== im.json) bad.push(nm + ' 与 tb_ms_gtr 不同：' + techM(r.song) + ' · ' + (r.text || '（无跳过）') + ' · 轨 ' + J(r.song.tabVoices) + ' / ' + J(r.song.voxVoices)); }
      /* ④⑤ 照走 TB7：六线谱一音一技法的冲突只点名（P.M. 压在滑弦起点、揉弦压在击弦起点——「揉弦」不再显示成「颤音线」，accept F5）；扫弦列上五线谱侧的跳音并成扫弦切音 */
      const k4 = [];
      for (const [nm, f, wob] of KEEP) {
        let xx = null; try { xx = f(MS); } catch (e) { bad.push(nm + ' 造样本失败 ' + e.message); continue; }
        const r = await imp(P.pg, xx); if (r.err) { bad.push(nm + ' 导入失败 ' + r.err); continue; }
        const s = r.song, ob = obOf(r), wo = obOf({ skip: { otherBy: wob } });
        if (!tb7of(s)) bad.push(nm + ' 没走 TB7：' + J({ tab: s.tabVoices, vox: s.voxVoices, tabStaff: s.tabStaff }) + ' · ' + r.text);
        if (ob !== wo || r.skip.notes || r.skip.voices) bad.push(nm + ' 跳过 ' + ob + ' 音符 ' + r.skip.notes + '（应 ' + wo + '、音符 0）· ' + r.text);
        if (nm === 'P.M. 压在滑弦起点' && (techs(col(s, 3, 0)).join() !== 'sl' || techs(col(s, 3, 1)).join() !== 'pm')) bad.push(nm + ' m4 ' + J([techs(col(s, 3, 0)), techs(col(s, 3, 1))]) + '（应 sl / pm）');
        if (nm === '揉弦压在击弦起点' && techs(col(s, 1, 0)).join() !== 'h') bad.push(nm + ' m2 第 1 列 ' + J(techs(col(s, 1, 0))) + '（应 h）');
        if (nm === '扫弦列上的跳音' && !(col(s, 2, 0).strum === 'd' && col(s, 2, 0).mute === true)) bad.push(nm + ' m3 和弦 ' + J({ strum: col(s, 2, 0).strum, mute: col(s, 2, 0).mute }) + '（应下扫切音 d＋mute）');
        /* 审核修第 2 轮：m1 第 5 列（G2 / G♯2）——叉形在六线谱上读成死音、G♯2 读成 6 弦 4 品；倚音 F♯2 照收（6 弦 2 品） */
        const n15 = (col(s, 0, 4).notes || [])[0] || {};
        if (nm === '两张谱表同样的叉形符头' && !(n15.x && n15.s === 6 && n15.f === 3)) bad.push(nm + ' m1 第 5 列 ' + J(col(s, 0, 4).notes) + '（应 6 弦 3 品死音）');
        if (nm === '要印的临时记号（两张谱表都是 G♯2）' && !(n15.s === 6 && n15.f === 4 && !n15.x)) bad.push(nm + ' m1 第 5 列 ' + J(col(s, 0, 4).notes) + '（应 6 弦 4 品）');
        if (nm === '五线谱倚音上的提醒变音' && J((col(s, 0, 4).grace || {}).notes || null) !== J([{ s: 6, f: 2 }])) bad.push(nm + ' m1 第 5 列倚音 ' + J(col(s, 0, 4).grace) + '（应 6 弦 2 品）');
        k4.push(nm + '：' + (r.text || '（无跳过）')); }
      /* ⑥ 回落（③ 互通审核 IO-M2 / IO-m1、accept F1 / F2）：五线谱侧有六线谱放不下、旋律行收得下的内容时不走 TB7——导入结果与 V709IO.tb7＝0（v70.9.1 拆法）逐字节同 */
      let base = null; try { base = noPM1(MS); } catch (e) { bad.push('⑥ 回落底样造不出 ' + e.message); }
      const f4 = [];
      if (base) for (const [nm, f] of FALLBACK) {
        let xx = null; try { xx = f(base); } catch (e) { bad.push('⑥ ' + nm + ' 造样本失败 ' + e.message); continue; }
        const r1 = await imp(P.pg, xx), r0 = await imp(P.pg, xx, { tb7: 0 });
        if (r1.err || r0.err) { bad.push('⑥ ' + nm + ' 导入失败 ' + J([r1.err, r0.err])); continue; }
        const s = r1.song;
        if (s.tabStaff === true || !(s.voxVoices || []).length) bad.push('⑥ ' + nm + ' 仍只建六线谱轨（应回落成五线谱＋六线谱两条轨）：' + J({ tab: s.tabVoices, vox: s.voxVoices }) + ' · ' + (r1.text || '（无跳过）'));
        else if (r1.json !== r0.json) bad.push('⑥ ' + nm + ' 回落结果与 V709IO.tb7＝0 不同');
        else f4.push(nm); }
      ctx.note('IO4 ④⑤ ' + k4.join('；') + ' · ⑥ 回落 ' + f4.length + '/' + FALLBACK.length + '：' + f4.join('、'));
      T(!bad.length, 'IO4 tb_ms_gtr：1 条六线谱轨「Guitar」、tabStaff 真、没有旋律行（不带 ·右手 / ·左手）；pm / v / lr / 扫弦 arp 落库，h / p / sl / b / hm / 延长号照旧；P.M. 不读成速度；跳过 0；'
        + '② bracket 写法、③ 五线谱整张高八度与之逐字节同；④⑤ 一音一技法的冲突只点名（P.M. 1、揉弦 1）、扫弦列上的跳音并成扫弦切音、五线谱也写定弦（GP 写法）时照走 TB7（跳音 1、提醒变音 1，不带属性的还原号不计）；'
        + '括号符头 / 菱形符头照走 TB7 并点名、两张谱表同样的叉形符头读成死音不计、要印的临时记号不回落、五线谱倚音上的提醒变音计 1；'
        + '⑥ 五线谱侧有重音 / 歌词 / 六线谱没有的音 / 力度 / 渐强 / 第二声部 / 低音谱号 / 差两个八度的音 / 无扫弦列的跳音 / 圆滑线 / 速度文字 / 连音线（含只写 <tie> 的） / 提醒变音（括号、cautionary、引擎不印的还原号） / 与六线谱不同的时值、'
        + '六线谱在上而声部按 MuseScore 编号时回落成 v70.9.1 拆法（与 tb7＝0 逐字节）', J(bad));
      tick('IO4', t0);
    }

    /* ================= IO5 ================= */
    if (want('IO5')) {
      const t0 = Date.now(), bad = [];
      const C = await ctx.open('x=1&shell=classic'); await C.pg.evaluate(HELP);
      const a = await imp(P.pg, IO5A), b = await imp(P.pg, IO5B), a2 = await imp(C.pg, IO5A), c5 = await imp(P.pg, IO5C), c52 = await imp(C.pg, IO5C);
      if (a.err || b.err || a2.err || c5.err || c52.err) bad.push('导入失败 ' + J([a.err, b.err, a2.err, c5.err, c52.err]));
      else {
        const ob = a.skip.otherBy || {}, oB = b.skip.otherBy || {}, cs = ((a.song.measures[0].tabs || [])[0] || []);
        /* 审核修第 1 轮：琶音记号＋跳音点＝扫弦切音（down→上扫 u，accept F3：不再读成看不见的下琶音＋切音）；没有扫弦的列上的跳音点计「跳音」（v70.9.1 的叫法，③ 互通审核 IO-n1） */
        if (obOf(a) !== obOf({ skip: { otherBy: { 扫弦: 1, staccato: 1 } } })) bad.push('A 台账 ' + J(ob) + '（应 扫弦 1、跳音 1）');
        if (J(cs.map(c => nz(c).strum + (c.mute ? '+切音' : ''))) !== J(['arp', 'u+切音', '', ''])) bad.push('A 逐列 ' + J(cs.map(c => nz(c))) + '（应 arp、u＋切音、—、—）');
        if (!/扫弦 1/.test(a.text) || !/跳音 1/.test(a.text) || /切音/.test(a.text)) bad.push('A 报告：' + a.text + '（应点名扫弦 1、跳音 1，不出现切音）');
        if (oB['扫弦'] || oB['切音'] || oB.arpeggiate || oB.staccato || /扫弦|切音|跳音/.test(b.text)) bad.push('B 不该出现扫弦 / 切音 / 跳音：' + J(oB) + ' · ' + b.text);
        if (a.text !== a2.text) bad.push('两外壳报告不同：' + a.text + ' ≠ ' + a2.text);
        /* IO5C（③ 互通审核 IO-m2）：<tied type="let-ring"/>→lr，本音已有技法（泛音）的计「let ring」1；× 列上的跳音点→切音（不计数） */
        const cc = ((c5.song.measures[0].tabs || [])[0] || []), t5 = i => ((cc[i] || {}).notes || []).map(n => n.tech || '-').join();
        if (t5(0) !== 'lr' || t5(1) !== 'hm') bad.push('C 技法 ' + J([t5(0), t5(1)]) + '（应 lr、hm）');
        if (!(cc[2] && cc[2].mute === true && !cc[2].strum && (cc[2].notes || []).length === 3 && cc[2].notes.every(n => n.x))) bad.push('C × 切音列 ' + J(cc[2]));
        if (obOf(c5) !== obOf({ skip: { otherBy: { 'let ring': 1 } } })) bad.push('C 台账 ' + obOf(c5) + '（应 let ring 1）');
        if (c5.text !== c52.text) bad.push('C 两外壳报告不同：' + c5.text + ' ≠ ' + c52.text);
        ctx.note('IO5 A：' + a.text + ' · B：' + (b.text || '（无跳过）') + ' · C：' + (c5.text || '（无跳过）'));
      }
      await shut(C);
      T(!bad.length, 'IO5 第三方六线谱：和弦每音 arpeggiate 读成 arp、down＋首音 staccato 读成上扫切音（u＋mute）不计；无扫弦列的 staccato 计「跳音」1、倚音的 arpeggiate 计「扫弦」1；'
        + 'tied let-ring 读成 lr（已有技法的计 let ring 1）、× 列的 staccato 读成切音；没有这类记号的文件不出现；两外壳同文', J(bad));
      tick('IO5', t0);
    }

    /* ================= IO6 / IO7（对 v70.9.1 页） ================= */
    let R = null, whyR = '';
    if (want('IO6') || want('IO7')) {
      try { const page = SS.srcPage(V7091); R = await ctx.open('x=1', { url: 'file://' + page }); await R.pg.evaluate(HELP); }
      catch (e) { whyR = String(e && e.message || e).slice(0, 300); }
    }
    if (want('IO6')) {
      const t0 = Date.now(), bad = [], rep = [];
      const has = await EV(P.pg, () => window.__ioHas());
      if (!R) T(false, 'IO6 取不到 v70.9.1 页（' + V7091.commit.slice(0, 7) + '）', whyR);
      else if (has !== true) T(false, 'IO6 被测页没有 V709IO（各键置 0 无从谈起）', J(has));
      else {
        const PR = await EV(R.pg, () => window.__ioPre());
        const EXS = PR.concat([{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }]);
        const A = { tb2: 0, tb7: 0 }, B = { tb2: 0, tb7: 1 }, C3 = { tb2: 1, tb7: 0 };
        let nE = 0, nDiffDefault = 0;
        for (const it of EXS) {
          const r0 = await exp(R.pg, it.song), xa = await exp(P.pg, it.song, A), xb = await exp(P.pg, it.song, B), x1 = await exp(P.pg, it.song);
          if (xa !== r0) bad.push('导出 {tb2:0,tb7:0} ' + it.name); if (xb !== r0) bad.push('导出 {tb2:0,tb7:1} ' + it.name);
          if (x1 !== r0) nDiffDefault++; nE++; }
        /* 导入样本：v70.9.1 页导出（旧格式）6 份＋被测页导出（新格式：pyq-strum、arpeggiate、staccato）6 份＋IO5 两份＋tb_ms_gtr 三种 */
        const RTo = [{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }].concat([0, 1, 3, 4].map(i => PR[i]));
        const IM = [];
        for (const it of RTo) IM.push({ name: '旧导出·' + it.name, x: await exp(R.pg, it.song), g: 'old' });
        for (const it of RTo) IM.push({ name: '新导出·' + it.name, x: await exp(P.pg, it.song), g: 'new' });
        IM.push({ name: 'IO5A', x: IO5A, g: 'io5' }, { name: 'IO5B', x: IO5B, g: 'io5' }, { name: 'tb_ms_gtr', x: MS, g: 'tb7' }, { name: 'tb_ms_gtr 变体', x: msVariant(MS), g: 'tb7' }, { name: 'tb_ms_gtr 去 arpeggiate', x: noArp(MS), g: 'tb7n' });
        const cnt = { A: 0, B: 0, C: 0 };
        for (const it of IM) {
          const r0 = await imp(R.pg, it.x), J0 = r0.err ? 'ERR ' + r0.err : r0.json;
          const run = async (o, tag) => { const r = await imp(P.pg, it.x, o), J1 = r.err ? 'ERR ' + r.err : r.json; cnt[tag]++; if (J1 !== J0) bad.push('导入 ' + tag + ' ' + it.name); };
          await run(A, 'A');
          if (it.g !== 'tb7' && it.g !== 'tb7n') await run(B, 'B');
          if (it.g === 'old' || it.g === 'tb7n') await run(C3, 'C');
        }
        rep.push('导出 ' + nE + ' 份 × 两种（缺省全 1 时与 v70.9.1 不同 ' + nDiffDefault + ' 份）；导入 {tb2:0,tb7:0} ' + cnt.A + ' 份、{tb2:0,tb7:1} ' + cnt.B + ' 份、{tb2:1,tb7:0} ' + cnt.C + ' 份');
        ctx.note('IO6 ' + rep.join('；'));
        T(!bad.length && nE === 18 && cnt.A === 17 && cnt.B === 14 && cnt.C === 7, 'IO6 V709IO 各键置 0 与 v70.9.1 页（' + V7091.commit.slice(0, 7) + '）逐字节：tb2＝0 时 16 预设＋两份夹具导出；全 0 导入 17 份、tb2＝0 导入 14 份（不含五线谱＋六线谱 part）、tb7＝0 导入 7 份（不含扫弦 / 切音记号）',
          J({ bad: bad.slice(0, 10), nBad: bad.length }));
      }
      tick('IO6', t0);
    }
    if (want('IO7')) {
      const t0 = Date.now(), bad = [];
      if (!R) T(false, 'IO7 取不到 v70.9.1 页（' + V7091.commit.slice(0, 7) + '）', whyR);
      else {
        const MAN = JSON.parse(rd(path.join(ctx.ROOT, 'deploy', 'library', 'manifest.json')));
        const L = MAN.items.filter(it => /openscore\//.test(it.file || '')).map(it => ({ name: it.title, x: rd(path.join(ctx.ROOT, 'deploy', 'library', it.file)) }));
        const F = ['F03', 'F07', 'F11', 'F15', 'F17', 'F18', 'F19', 'F21', 'F22'].map(n => ({ name: 'v705/' + n, x: rd(path.join(ctx.TESTS, 'fixtures', 'v705', n + '.musicxml')) }))
          .concat([{ name: 'v706/xhand', x: rd(path.join(ctx.TESTS, 'fixtures', 'v706', 'xhand.musicxml')) }]);
        const PR = await EV(R.pg, () => window.__ioPre()), E = [];
        for (const it of PR) E.push({ name: '旧导出·' + it.name, x: await exp(R.pg, it.song) });
        const ALL = L.concat(F, E);
        for (const it of ALL) { const a = await imp(P.pg, it.x), b = await imp(R.pg, it.x);
          if ((a.err ? 'ERR ' + a.err : a.json) !== (b.err ? 'ERR ' + b.err : b.json)) bad.push(it.name); }
        ctx.note('IO7 样本 ' + ALL.length + ' 份（曲库源谱 ' + L.length + '、夹具 ' + F.length + '、v70.9.1 页导出预设 ' + E.length + '）');
        T(!bad.length && L.length === 10 && ALL.length === 36, 'IO7 非互通输入导入不变：曲库源谱 10 首、v705 多谱表 / 六线谱夹具 9 份、v706 xhand、v70.9.1 页导出的 16 预设（共 ' + ALL.length + ' 份）导入结果与 v70.9.1 页逐字节', J(bad));
        /* ② 审核修第 1 轮（③ 互通审核 IO-M2、accept F1）：回落样本——五线谱侧有力度 / 第二声部的「五线谱＋六线谱」吉他谱（tb_ms_gtr 去掉 arpeggiate 与第 1 小节 P.M.，
           不含扫弦 / 切音 / P.M. 速度这几样本版改动）回落成 v70.9.1 拆法，与 v70.9.1 页逐字节 */
        const b72 = []; let n72 = 0;
        try { const base7 = noArp(noPM1(MS));
          for (const [nm, f] of FALLBACK.filter(z => z[0] === '力度' || z[0] === '两声部')) { const xx = f(base7); n72++;
            const a = await imp(P.pg, xx), b = await imp(R.pg, xx);
            if ((a.err ? 'ERR ' + a.err : a.json) !== (b.err ? 'ERR ' + b.err : b.json)) b72.push(nm + '：' + J({ tab: a.song && a.song.tabVoices, vox: a.song && a.song.voxVoices, text: a.text }) + ' ≠ v70.9.1 ' + J({ tab: b.song && b.song.tabVoices, vox: b.song && b.song.voxVoices, text: b.text })); } }
        catch (e) { b72.push('造样本失败 ' + e.message); }
        T(!b72.length && n72 === 2, 'IO7 ② 回落样本 2 份（五线谱侧有力度 / 第二声部的「五线谱＋六线谱」吉他谱，去掉 arpeggiate 与第 1 小节 P.M.）导入结果与 v70.9.1 页逐字节', J(b72));
        /* ③ 全局行为变化（③ 互通审核 IO-n2）：单独一张五线谱的吉他谱第 1 小节「P.M.」不再读成速度术语、改作标注（v70.9.1 读成速度术语）——不只 TB7 的 part */
        const a3 = await imp(P.pg, STD_PM), b3 = await imp(R.pg, STD_PM);
        const an = s => J(s && s.measures ? s.measures.map(m => [(m.anno || ''), ((m.voxes || [])[0] || []).map(c => c.anno || '').join('|')]) : null);
        const ok3 = !a3.err && !b3.err && !a3.song.tempoTerm && /P\.M\./.test(an(a3.song)) && b3.song.tempoTerm === 'P.M.';
        T(ok3, 'IO7 ③ 单独一张五线谱的吉他谱：第 1 小节「P.M.」不读成速度术语、改作标注（v70.9.1 读成速度术语 P.M.；全局行为变化，不只「五线谱＋六线谱」part）',
          J({ new: a3.err || { tempoTerm: a3.song.tempoTerm, anno: an(a3.song) }, old: b3.err || { tempoTerm: b3.song.tempoTerm, anno: an(b3.song) } }));
      }
      tick('IO7', t0);
    }
    await shut(R);

    /* ================= IO8（music21） ================= */
    if (want('IO8')) {
      const t0 = Date.now(), PY = process.env.EXTREAD_PY || 'python3';
      const probe = spawnSync(PY, ['-c', 'import music21; print(music21.__version__)'], { encoding: 'utf8', env: process.env });
      if (probe.status !== 0) {
        const msg = '没有 music21（' + PY + '）';
        if (process.env.EXTREAD_REQUIRE === '1') T(false, 'IO8 独立读取器 music21 可用', msg); else ctx.note('IO8 跳过：' + msg + '（EXTREAD_REQUIRE=1 时记红）');
      } else {
        const bad = [], files = [], S8 = [{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }, { name: 'tb_strum_mute·F3', song: MUTE3 }].concat(pick);
        const exps = [];
        for (const it of S8) { const x = await exp(P.pg, it.song); const f = path.join(TMP, 'io8_' + exps.length + '.musicxml'); fs.writeFileSync(f, String(x)); files.push(f);
          const ex = await EV(P.pg, s0 => { const s = migrate(JSON.parse(JSON.stringify(s0))), nv = (s.voxVoices || []).length - ((typeof PQ_KIND === 'object' && PQ_KIND.layerRows(s)) ? PQ_KIND.layerRows(s).rows.reduce((a, r) => a + r.length - 1, 0) : 0);
            const bar = m => (m.beats || s.beats) * 4 / (m.unit || s.unit);
            return { nv, tab: (s.tabVoices || []).map((_, ti) => s.measures.map((m, mi) => { const cs = ((m.tabs || [])[ti]) || [];
              /* 审核修第 1 轮（accept F3）：staccato 只写在看得见的切音列（下扫 / 上扫列、没有扫弦的 × 列） */
              const vis = c => !!c.mute && (c.strum === 'd' || c.strum === 'u' || (!c.strum && (c.notes || []).some(n => n && n.x)));
              return { arp: cs.filter(c => c.strum && (c.notes || []).length).length, mu: cs.filter(c => vis(c) && (c.notes || []).length).length, bar: bar(m), short: !!((mi === 0 && s.pickup) || m.irr === 1) }; })) }; }, it.song);
          exps.push({ name: it.name, ex }); }
        const pr = spawnSync(PY, [path.join(ctx.TESTS, 'tv_extread.py'), ...files], { encoding: 'utf8', env: process.env, maxBuffer: 64 << 20, timeout: 600000 });
        let RD = {}; try { RD = JSON.parse(pr.stdout || '{}'); } catch (e) { bad.push('music21 输出不是 JSON：' + String(pr.stderr || '').slice(-300)); }
        const rep = []; let nCh = 0;
        exps.forEach((e, i) => { const rd8 = RD[files[i]]; if (!rd8 || rd8.err) { bad.push(e.name + ' music21 读取失败 ' + (rd8 && rd8.err)); return; }
          if (e.ex.err) { bad.push(e.name + ' 期望算不出 ' + e.ex.err); return; }
          const parts = rd8.parts || [], nv = e.ex.nv; let sA = 0, sM = 0;
          if (parts.length !== nv + e.ex.tab.length) bad.push(e.name + ' 谱表数 ' + parts.length + ' ≠ ' + (nv + e.ex.tab.length));
          parts.forEach((p, pi) => (p.measures || []).forEach((m, mi) => {
            const at = e.name + ' 第 ' + (pi + 1) + ' 谱表第 ' + (mi + 1) + ' 小节';
            if (m.arp == null || m.stacc == null) { bad.push(at + ' tv_extread.py 没报 arp / stacc'); return; }
            if (pi < nv) { if (m.arp) bad.push(at + ' 旋律行 ArpeggioMark ' + m.arp); return; }
            const w = (e.ex.tab[pi - nv] || [])[mi]; if (!w) { bad.push(at + ' 多出来'); return; }
            nCh++; sA += m.arp; sM += m.stacc;
            if (m.arp !== w.arp) bad.push(at + ' ArpeggioMark ' + m.arp + ' ≠ 扫弦列 ' + w.arp);
            if (m.stacc !== w.mu) bad.push(at + ' staccato ' + m.stacc + ' ≠ 切音列 ' + w.mu);
            if (!w.short && (m.voices || []).some(v => Math.abs(v - w.bar) > 1e-3)) bad.push(at + ' 时值 ' + J(m.voices) + ' ≠ 拍号 ' + w.bar); }));
          rep.push(e.name + ' ArpeggioMark ' + sA + ' / staccato ' + sM); });
        ctx.note('IO8 music21 ' + probe.stdout.trim() + '：' + rep.join('；') + '（六线谱小节 ' + nCh + '）');
        T(!bad.length && nCh > 0, 'IO8 music21 读预设 0 / 1 / 3 / 4 与 tb_strum / tb_strum_mute（含 F3 变体）：逐小节带 ArpeggioMark 的音 / 和弦数＝扫弦列数、staccato 数＝看得见的切音列数（旋律行 0）、各声部时值＝拍号（和弦各音都带 arpeggiate 按和弦计 1）', J(bad.slice(0, 10)));
      }
      tick('IO8', t0);
    }
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
    ctx.note('tv_v709io 合计用时 ' + ((Date.now() - t00) / 1000).toFixed(1) + ' 秒');
  }
};
