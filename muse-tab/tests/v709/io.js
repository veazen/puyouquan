'use strict';
/* tv_v709io · 互通段（互通线：TB2 扫弦 / 琶音 / 切音导出导入、TB7 导入侧；回滚常量 V709IO；规格 docs/spec-2026-12-v709.md §5、§5.5）。断言一律用 keys.js 的 gateT(ctx)。
   I0X  被测页源码 ^const V709IO = \{[^}]*\};$ 恰 1 处，键名逐字（keys.js IO_KEYS：tb2 tb7）、全为 1；页内 Object.keys(V709IO) 同序同值
   IO1  夹具 tb_strum（d / u / arp / arpd、strumTop / strumBot、strumN / strumAnchor）、tb_strum_mute：导出过 MusicXML 4.0 XSD（xmllint，元素顺序）；
        且带 <arpeggiate> 的六线谱列数＝扫弦列数、每个扫弦列每个音都带、方向按规格（d→up，u / arpd→down，arp→不写 direction）、<staccato/> 数＝切音列数（每列挂首音一个）——
        只查 XSD 在修前也绿（不写 arpeggiate 同样合法，工程审核 eng-m9），加计数修前才红
   IO2  自家往返（导出 → 导入）：tb_strum / tb_strum_mute / 预设 0 / 1 / 3 / 4 的六线谱逐列 strum、strumN / strumTop / strumBot / strumAnchor、mute 逐项相等；导出恰 1 条 pyq-strum
   IO3  剥掉 pyq-strum 再导入（第三方读法）：d→arp、u→arpd、arp / arpd 原样，扫弦列的切音→mute，弦范围回到缺省；d / u 回落列数逐首计出（＝夹具里 d / u 列数），台账没有「扫弦」「切音」
   IO4  tb_ms_gtr（第三方式「五线谱＋六线谱」同一 part）：只建 1 条六线谱轨、tabStaff 真、没有旋律行、轨名不带「·右手 / ·左手」；
        揉弦 v（m2 1 弦 5 品）、pm（m1 前 4 列）、lr（m3 后 4 列）、扫弦 arp（m3 和弦）落库，h / p / sl / b / hm / 延长号照旧；「P.M.」不读成速度术语；跳过 0（v70.7 skip.other 11、notes 3）；
        变体（五线谱侧加：重音、歌词、六线谱没有的和弦音 D5、压在滑弦起点上的 P.M.）：并不进的计数点名——音符 1、重音 1、歌词 1、P.M. 1，能并的照并（滑弦落点 pm）
   IO5  台账「扫弦」「切音」只计读不进的：第三方六线谱和弦每音 arpeggiate（读成 arp）、down＋首音 staccato（arpd＋mute）不计；没有扫弦的列上的 staccato 计「切音」1、
        倚音上的 arpeggiate 计「扫弦」1；不含这两类读不进记号的文件台账里不出现这两类；两外壳导入报告（skipText）同文
   IO6  V709IO 各键置 0 与 v70.9.1 页（1c0efc6，snap_src.js srcPage 取）逐字节：{tb2:0, tb7:0} 与 {tb2:0, tb7:1} 下 16 预设＋两份夹具的导出；
        {tb2:0, tb7:0} 下 17 份 MusicXML 的导入结果（JSON）；{tb2:0, tb7:1} 下其中不含「五线谱＋六线谱」part 的 14 份；{tb2:1, tb7:0} 下不含扫弦 / 切音记号的 7 份（含去掉 arpeggiate 的 tb_ms_gtr）
   IO7  钢琴拆分等非互通输入不变：曲库源谱 10 首、tests/fixtures/v705 多谱表 / 六线谱夹具 9 份、v706 xhand、v70.9.1 页导出的 16 预设——被测页导入结果（JSON）与 v70.9.1 页逐字节
        （tv_b3a2 / tv_fix683 / tv_v694exp / tv_nfimport 的拆分样本由各自套件照跑）
   IO8  music21（独立读取器，tests/tv_extread.py）读被测页导出的预设 0 / 1 / 3 / 4 与 tb_strum / tb_strum_mute：逐谱表逐小节带 ArpeggioMark 的音 / 和弦数＝扫弦列数、
        staccato 数＝切音列数（六线谱行；旋律行 0）、逐小节各声部时值＝拍号。口径：music21 10.5.2 xmlToChord 把和弦各音的 expressions / articulations 按类型去重挪到和弦上——
        和弦每音都带 arpeggiate 计 1（tv_extread X4 同口径）。没有 music21：EXTREAD_REQUIRE=1 时记红，否则打「跳过」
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
  + '<voice>1</voice><type>' + o.t + '</type><notations>' + (o.nt || '') + '<technical><string>' + s + '</string><fret>' + f + '</fret></technical></notations></note>';
const TAB3 = (nt, nt0, d) => TN(5, 3, 'C', 3, { d, t: 'quarter', nt: (nt0 || '') + nt }) + TN(4, 2, 'E', 3, { d, t: 'quarter', ch: 1, nt }) + TN(3, 0, 'G', 3, { d, t: 'quarter', ch: 1, nt });
const IO5X = body => '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>io5</work-title></work><identification><encoding><software>Hand-written fixture (v70.9.2 IO5)</software></encoding></identification>'
  + '<part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>0</fifths></key>'
  + '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>6</staff-lines>' + TUNX + '</staff-details></attributes>'
  + body + '<barline location="right"><bar-style>light-heavy</bar-style></barline></measure></part></score-partwise>';
const IO5A = IO5X(TAB3('<arpeggiate/>', '', 2) + TAB3('<arpeggiate direction="down"/>', '<articulations><staccato/></articulations>', 2)
  + TN(1, 0, 'E', 4, { d: 2, t: 'quarter', nt: '<articulations><staccato/></articulations>' })
  + TN(2, 1, 'C', 4, { gr: 1, t: 'eighth', nt: '<arpeggiate/>' }) + TN(1, 0, 'E', 4, { d: 2, t: 'quarter' }));
const IO5B = IO5X(TAB3('<arpeggiate/>', '', 2) + TAB3('<arpeggiate direction="down"/>', '<articulations><staccato/></articulations>', 2) + '<note><rest/><duration>4</duration><voice>1</voice><type>half</type></note>');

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

module.exports = {
  seg: 'io', owner: '互通线', ids: ['I0X', 'IO1', 'IO2', 'IO3', 'IO4', 'IO5', 'IO6', 'IO7', 'IO8'],
  run: async ctx => {
    const T = K.gateT(ctx), { EV, want } = ctx;
    const t00 = Date.now(), tick = (id, t0) => console.log('ℹ️ ' + id + ' 用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
    const PAGE = K.fileOf(ctx.URL0);
    const FX = f => path.join(ctx.FXN, f), rd = f => fs.readFileSync(f, 'utf8');
    const STRUM = JSON.parse(rd(FX('tb_strum.json'))), MUTE = JSON.parse(rd(FX('tb_strum_mute.json'))), MS = rd(FX('tb_ms_gtr.musicxml'));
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
    const RT = [{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }].concat(pick);   /* 往返样本：两份夹具＋带扫弦的 4 个预设 */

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
      for (const it of [{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }]) {
        const x = await exp(P.pg, it.song);
        if (typeof x !== 'string' || /^ERR/.test(x)) { bad.push(it.name + ' 导出失败 ' + J(x).slice(0, 120)); continue; }
        const e = xsdErr(x); if (e) bad.push(it.name + ' XSD：' + e);
        const XC = xmlCols(x, TABP), SC = tabCols(it.song);
        const byKey = new Map(XC.map(c => ['T' + (+c.pid.slice(1) - 1) + ':' + c.mi + ':' + c.ci, c]));   /* 导出 part id T1… ↔ tabVoices 下标 0… */
        let nStrum = 0, nMute = 0, nArpCol = 0, nStac = 0, dirBad = [];
        XC.forEach(c => { if (c.notes.some(n => /<arpeggiate\b/.test(n))) nArpCol++; c.notes.forEach(n => { nStac += (n.match(/<staccato\/>/g) || []).length; }); });
        SC.forEach(({ ti, mi, ci, c }) => { const xc = byKey.get('T' + ti + ':' + mi + ':' + ci);
          if (c.strum) { nStrum++; const dir = ARP_DIR[c.strum];
            const okDir = !!xc && !xc.rest && xc.notes.every(n => { const a = n.match(/<arpeggiate(?: direction="(up|down)")?\/>/); return !!a && (a[1] || '') === dir; });
            if (!okDir) dirBad.push((mi + 1) + '.' + (ci + 1) + ' ' + c.strum); }
          if (c.mute) { nMute++; const st = xc ? xc.notes.map(n => (n.match(/<staccato\/>/g) || []).length) : [];
            if (!(st[0] === 1 && st.slice(1).every(v => !v))) dirBad.push((mi + 1) + '.' + (ci + 1) + ' 切音 staccato ' + J(st)); } });
        rep.push(it.name + '：扫弦列 ' + nStrum + ' / 带 arpeggiate 的列 ' + nArpCol + '；切音列 ' + nMute + ' / staccato ' + nStac);
        if (!(nStrum > 0 && nArpCol === nStrum)) bad.push(it.name + ' 带 arpeggiate 的列 ' + nArpCol + ' ≠ 扫弦列 ' + nStrum);
        if (nStac !== nMute) bad.push(it.name + ' staccato ' + nStac + ' ≠ 切音列 ' + nMute);
        if (dirBad.length) bad.push(it.name + ' 方向 / 逐音不符 ' + dirBad.length + '：' + dirBad.slice(0, 6).join('、'));
      }
      ctx.note('IO1 ' + rep.join('；'));
      T(!bad.length, 'IO1 tb_strum / tb_strum_mute 导出过 MusicXML 4.0 XSD（元素顺序）；带 <arpeggiate> 的列数＝扫弦列数（每音都带，d→up、u / arpd→down、arp 不写 direction），<staccato/> 数＝切音列数（每列挂首音）', J(bad));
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
          else { const IC = new Map(tabCols(im.song).map(z => [z.ti + ':' + z.mi + ':' + z.ci, z.c])), df = []; let nFall = 0, nDU = 0;
            SC.forEach(({ ti, mi, ci, c }) => { const fs2 = FALL[c.strum] || '', w = nz({ strum: fs2, mute: !!c.mute && !!fs2 }), b = nz(IC.get(ti + ':' + mi + ':' + ci));
              if (c.strum === 'd' || c.strum === 'u') { nDU++; if (b.strum === fs2) nFall++; }
              if (J(w) !== J(b)) df.push((ti + 1) + '·' + (mi + 1) + '.' + (ci + 1) + ' ' + (c.strum || '-') + (c.mute ? '+切音' : '') + '→' + J(b)); });
            const ob = (im.skip && im.skip.otherBy) || {};
            if (df.length) b3.push(it.name + ' 逐列不符 ' + df.length + '：' + df.slice(0, 4).join('；'));
            if (nFall !== nDU) b3.push(it.name + ' d / u 回落 ' + nFall + ' ≠ ' + nDU);
            if (ob['扫弦'] || ob['切音']) b3.push(it.name + ' 台账有扫弦 / 切音 ' + J({ 扫弦: ob['扫弦'], 切音: ob['切音'] }));
            r3.push(it.name + ' d / u 回落 ' + nFall + '/' + nDU); }
        }
      }
      if (want('IO2')) { ctx.note('IO2 ' + r2.join('；'));
        T(!b2.length && r2.length === RT.length, 'IO2 自家往返 ' + RT.length + ' 份（tb_strum、tb_strum_mute、预设 0 / 1 / 3 / 4）：六线谱逐列 strum、strumN / strumTop / strumBot / strumAnchor、mute 逐项相等，导出恰 1 条 pyq-strum', J(b2)); }
      if (want('IO3')) { ctx.note('IO3 ' + r3.join('；'));
        T(!b3.length && r3.length === RT.length, 'IO3 剥掉 pyq-strum 再导入（' + RT.length + ' 份）：d→arp、u→arpd、arp / arpd 原样，扫弦列切音→mute，弦范围回缺省；d / u 回落列数＝夹具 d / u 列数；台账不出现扫弦 / 切音', J(b3)); }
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
      let vx = null, e4 = ''; try { vx = msVariant(MS); } catch (e) { e4 = e.message; }
      const iv = vx ? await imp(P.pg, vx) : { err: e4 };
      if (iv.err) bad.push('变体导入失败 ' + iv.err);
      else { const s = iv.song, sk = iv.skip || {}, ob = sk.otherBy || {};
        const want4 = { accent: 1, lyric: 1, 'P.M.': 1 };
        if (!(sk.notes === 1 && sk.other === 3 && J(Object.keys(ob).filter(k => ob[k] > 0).sort()) === J(Object.keys(want4).sort()) && Object.keys(want4).every(k => ob[k] === want4[k]))) bad.push('变体跳过 ' + J({ notes: sk.notes, other: sk.other, otherBy: ob }));
        if (!/音符 1 个/.test(iv.text) || !/重音 1/.test(iv.text) || !/歌词 1/.test(iv.text) || !/P\.M\. 1/.test(iv.text)) bad.push('变体报告没点名：' + iv.text);
        if (techs(col(s, 3, 0)).join() !== 'sl' || techs(col(s, 3, 1)).join() !== 'pm') bad.push('变体 m4 ' + J([techs(col(s, 3, 0)), techs(col(s, 3, 1))]) + '（应 sl / pm）');
        if ((s.tabVoices || []).length !== 1 || (s.voxVoices || []).length) bad.push('变体轨 ' + J({ tab: s.tabVoices, vox: s.voxVoices }));
        ctx.note('IO4 变体导入报告：' + iv.text); }
      if (!im.err) ctx.note('IO4 tb_ms_gtr 导入报告：' + (im.text || '（无跳过）') + ' · 轨 ' + J(im.song.tabVoices) + ' / ' + J(im.song.voxVoices) + ' · tabStaff ' + im.song.tabStaff);
      T(!bad.length, 'IO4 tb_ms_gtr：1 条六线谱轨「Guitar」、tabStaff 真、没有旋律行（不带 ·右手 / ·左手）；pm / v / lr / 扫弦 arp 落库，h / p / sl / b / hm / 延长号照旧；P.M. 不读成速度；跳过 0；'
        + '变体并不进的点名（音符 1、重音 1、歌词 1、P.M. 1）、滑弦落点并进 pm', J(bad));
      tick('IO4', t0);
    }

    /* ================= IO5 ================= */
    if (want('IO5')) {
      const t0 = Date.now(), bad = [];
      const C = await ctx.open('x=1&shell=classic'); await C.pg.evaluate(HELP);
      const a = await imp(P.pg, IO5A), b = await imp(P.pg, IO5B), a2 = await imp(C.pg, IO5A);
      if (a.err || b.err || a2.err) bad.push('导入失败 ' + J([a.err, b.err, a2.err]));
      else {
        const ob = a.skip.otherBy || {}, oB = b.skip.otherBy || {}, cs = ((a.song.measures[0].tabs || [])[0] || []);
        if (!(ob['扫弦'] === 1 && ob['切音'] === 1)) bad.push('A 台账 ' + J(ob) + '（应 扫弦 1、切音 1）');
        if (ob.arpeggiate || ob.staccato || ob['琶音']) bad.push('A 读进的仍计数 ' + J(ob));
        if (J(cs.map(c => nz(c).strum + (c.mute ? '+切音' : ''))) !== J(['arp', 'arpd+切音', '', ''])) bad.push('A 逐列 ' + J(cs.map(c => nz(c))));
        if (!/扫弦 1/.test(a.text) || !/切音 1/.test(a.text)) bad.push('A 报告没点名：' + a.text);
        if (oB['扫弦'] || oB['切音'] || oB.arpeggiate || oB.staccato || /扫弦|切音/.test(b.text)) bad.push('B 不该出现扫弦 / 切音：' + J(oB) + ' · ' + b.text);
        if (a.text !== a2.text) bad.push('两外壳报告不同：' + a.text + ' ≠ ' + a2.text);
        ctx.note('IO5 A：' + a.text + ' · B：' + (b.text || '（无跳过）'));
      }
      await shut(C);
      T(!bad.length, 'IO5 台账「扫弦」「切音」只计读不进的：和弦每音 arpeggiate（arp）、down＋首音 staccato（arpd＋切音）不计；无扫弦列的 staccato 计切音 1、倚音的 arpeggiate 计扫弦 1；没有这类记号的文件不出现；两外壳同文', J(bad));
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
        const bad = [], files = [], S8 = [{ name: 'tb_strum', song: STRUM }, { name: 'tb_strum_mute', song: MUTE }].concat(pick);
        const exps = [];
        for (const it of S8) { const x = await exp(P.pg, it.song); const f = path.join(TMP, 'io8_' + exps.length + '.musicxml'); fs.writeFileSync(f, String(x)); files.push(f);
          const ex = await EV(P.pg, s0 => { const s = migrate(JSON.parse(JSON.stringify(s0))), nv = (s.voxVoices || []).length - ((typeof PQ_KIND === 'object' && PQ_KIND.layerRows(s)) ? PQ_KIND.layerRows(s).rows.reduce((a, r) => a + r.length - 1, 0) : 0);
            const bar = m => (m.beats || s.beats) * 4 / (m.unit || s.unit);
            return { nv, tab: (s.tabVoices || []).map((_, ti) => s.measures.map((m, mi) => { const cs = ((m.tabs || [])[ti]) || [];
              return { arp: cs.filter(c => c.strum && (c.notes || []).length).length, mu: cs.filter(c => c.mute && (c.notes || []).length).length, bar: bar(m), short: !!((mi === 0 && s.pickup) || m.irr === 1) }; })) }; }, it.song);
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
        T(!bad.length && nCh > 0, 'IO8 music21 读预设 0 / 1 / 3 / 4 与 tb_strum / tb_strum_mute：逐小节带 ArpeggioMark 的音 / 和弦数＝扫弦列数、staccato 数＝切音列数（旋律行 0）、各声部时值＝拍号（和弦各音都带 arpeggiate 按和弦计 1）', J(bad.slice(0, 10)));
      }
      tick('IO8', t0);
    }
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
    ctx.note('tv_v709io 合计用时 ' + ((Date.now() - t00) / 1000).toFixed(1) + ' 秒');
  }
};
