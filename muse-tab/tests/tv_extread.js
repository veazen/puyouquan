'use strict';
/* v70.4 E 独立读取器门禁（基石方案 docs/plan-2026-11-foundation.md §3.2 E / §1.1「互通」）：谱友圈导出的 MusicXML 交给 music21 读，
   不靠自家导入器自证——逐谱表、逐小节核三件事：
     X1 时值＝拍号：music21 读出的每小节拍号长（barDuration）＝谱面数据的拍号；每个声部的时值和＝拍号（弱起首小节 / 不完整小节 irr＝谱面这一行实际的时值；散拍草稿 freeMeter 不核）。
        已知读法差异单列不记红：不完整小节里只有一个整小节休止（<rest measure="yes"/> 不写 type、duration 是实际时值，同 MuseScore 写法）时 music21 按拍号撑满——
        打印处数；要让 music21 也读对，得给这类休止写 <type>（改曲库导出字节，v700data_base 要前移，另议）
     X2 声部数：music21 读出的谱表数＝谱面的旋律行＋六线谱行数；每小节每谱表的声部数＝1（同谱表第二声部 v70.5 起再改期望）
     X3 音数：每小节每谱表有音高的非倚音音头数（和弦逐音计）＝谱面数据（简谱 / 五线谱列 deg≠0 计 1＋附加音，六线谱列计 notes 数）
   v70.5 B 组 有意迁移（规格 §7.7、§10.4；music21 10.5.2 实测口径）：谱表＝物理谱表（宿主行与同谱表第二声部＝层合成一张，PQ_KIND.layerRows），X2 谱表数＝物理谱表＋六线谱；
     tv_extread.py 先滤掉没有可读内容的 Voice（只有 forward 的层 music21 也建空 Voice）；每小节声部数＝本谱表这一小节有可读内容（非 hid 列，或导出成 print-object 休止的 hid）的行数；
     X1 改为逐个比 (offset, 时值)：期望＝本行非 hid 列，加上写成 print-object="no" 休止的 hid（连音里的、层对以外的；music21 读成 Rest、计时值），按小节内起点排列；
     不再核「声部终点＝拍号」（层末尾是 forward 时 music21 的声部终点小于拍号），没有 hid 的行照旧核「时值和＝拍号」；X3 按谱表把宿主与层的音数相加。
     样本加「分层」：夹具 F01 / F06 / F07 / F10 / F21 / F25 / F26 现导入再导出。XN 加两个反例（分层样本）：层的一个音 duration ×2、删掉层前面的 backup（靠 offset 比对抓到）；
     「同谱表塞进第二声部」反例保留（对无层样本仍报 X2）
   v70.9.2 互通线 TB2（规格 docs/spec-2026-12-v709.md §5.5 IO8）加 X4：预设 0 / 1 / 3 / 4（扫弦 3 / 56 / 24 / 28 列、预设 1 切音 8 列）与夹具 tb_strum / tb_strum_mute
     （tests/fixtures/notation/，样本组 strum，同样过 X1–X3）——music21 逐谱表逐小节读出的带 ArpeggioMark 的音 / 和弦数＝扫弦列数（旋律行 0），六线谱行 staccato 数＝切音列数。
     口径（music21 10.5.2 实测）：xmlToChord 把和弦各音的 expressions / articulations 按类型去重挪到和弦上，和弦每音都带 arpeggiate 计 1（tv_extread.py 的 arp / stacc）
   样本：内置预设 PRESETS（16 首）· 曲库种子 api/seed-library.json 全部（OpenScore 10 首＋示例 / 公版小品）· 两首震音曲《阿特拉斯》《侏儒》从源谱
         deploy/library/openscore/ 现导入再导出（震音 trem2 落地后走的就是它）。每份样本一条断言（X1–X3 合在一起，失败时列出前 6 处）。
   XN 门禁自检（反例）：同一份样本的导出改坏三处——一个音 duration ×2 / 删掉一个有音高的音 / 同谱表塞进第二声部，比对必须各自报出 X1 / X3 / X2。
   修前：本套件量的是导出质量，导出在 16de944 上与本版相同（v70.4 只多了 pyq-src），所以修前同样全绿；门禁有效性靠 XN 反例证明
   依赖：python3 + music21（CI：pip install music21；本机：PYTHONPATH 指到装好的目录）。读取脚本 tests/tv_extread.py（只读、输出 JSON）。
   本机没有 music21：打印「跳过」与安装提示后退出 0；EXTREAD_REQUIRE=1（CI 装了 music21 时设）则记红。
   env：MUSETAB_URL 被测页 · EXTREAD_PY python 可执行文件（缺省 python3）· EXTREAD_REQUIRE=1 · ONLY=preset,lib,trem 只跑部分样本。单跑约 60–90 秒（music21 解析为主） */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const toUrl = u => /^file:/.test(u) ? u : 'file://' + path.resolve(u);
const URL0 = process.env.MUSETAB_URL ? toUrl(process.env.MUSETAB_URL) : 'file://' + path.resolve(__dirname, '../index.html');
const ROOT = path.resolve(__dirname, '..', '..');
const PY = process.env.EXTREAD_PY || 'python3';
const ONLY = (process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const want = k => !ONLY.length || ONLY.includes(k);
let pass = 0, total = 0; const fails = [];
const T = (ok, name, d) => { total++; if (ok) pass++; else fails.push(name.split(' ')[0]); console.log((ok ? '✅' : '❌') + ' ' + name + (!ok && d != null ? '：' + String(d).slice(0, 1600) : '')); };

/* ---------- 0 有没有 music21 ---------- */
const probe = spawnSync(PY, ['-c', 'import music21; print(music21.__version__)'], { encoding: 'utf8', env: process.env });
if (probe.status !== 0) {
  const msg = '本机没有 music21（' + PY + '：' + String(probe.stderr || probe.error || '').trim().split('\n').pop().slice(0, 120) + '）——安装：pip install music21（或 PYTHONPATH 指到装好的目录）';
  if (process.env.EXTREAD_REQUIRE === '1') { T(false, 'X0 独立读取器 music21 可用', msg); console.log('\n' + pass + '/' + total + ' 通过'); process.exit(1); }
  console.log('⏭ 跳过 tv_extread：' + msg); console.log('SKIP 0/0'); process.exit(0);
}
console.log('music21 ' + probe.stdout.trim() + '（' + PY + '）');

/* ---------- 样本 ---------- */
const SEEDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'seed-library.json'), 'utf8'));
const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'deploy', 'library', 'manifest.json'), 'utf8'));
const TREM = MAN.items.filter(it => /阿特拉斯|侏儒/.test(it.title)).map(it => ({ title: it.title, x: fs.readFileSync(path.join(ROOT, 'deploy', 'library', it.file), 'utf8') }));
const LAY = ['F01', 'F06', 'F07', 'F10', 'F21', 'F25', 'F26'].map(n => ({ title: n, x: fs.readFileSync(path.join(__dirname, 'fixtures', 'v705', n + '.musicxml'), 'utf8') }));   /* v70.5 B 组 分层样本 */
const STRUM = ['tb_strum', 'tb_strum_mute'].map(n => ({ title: n, data: JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'notation', n + '.json'), 'utf8')) }));   /* v70.9.2 X4 */

/* 页内：导出 MusicXML＋按谱表、按小节的期望（谱面数据） */
function pageExport(arg) {
  const out = [];
  /* v70.5 B 组 物理谱表：旋律行按 PQ_KIND.layerRows(s) 合成谱表（宿主＋层），六线谱每行一张 */
  const rows = s => { const LR = PQ_KIND.layerRows(s); return [...(LR ? LR.rows : (s.voxVoices || []).map((_, vi) => [vi])).map(vs => ({ k: 'vox', vs })), ...(s.tabVoices || []).map((_, vi) => ({ k: 'tab', vs: [vi] }))]; };
  const one = (name, s0, x4) => {
    try {
      const s = migrate(JSON.parse(JSON.stringify(s0)));
      const o0 = song; song = s; let x;
      try { x = exportMusicXML(s); } finally { song = o0; }
      if (!x) { out.push({ name, err: '导出为空' }); return; }
      const R4 = x => Math.round(x * 1e4) / 1e4;
      const R = rows(s).map(r => ({ k: r.k, vi: r.vs[0], nm: (r.k === 'vox' ? s.voxVoices : s.tabVoices)[r.vs[0]], m: (s.measures || []).map((m, mi) => {
        const cap = R4((m.beats || s.beats) * 4 / (m.unit || s.unit));
        let n = 0;
        /* 每行：q 时值和（含 hid）、ev 可读事件 [起点, 时值, 是休止]（非 hid 列，或写成 print-object 休止的 hid：连音里的、层对以外的）、hid 有没有 */
        const L = r.vs.map(vi => { const cols = ((r.k === 'vox' ? m.voxes : m.tabs) || [])[vi] || []; let t = 0; const ev = [];
          cols.forEach(c => { const d = beatsOf(c, 4), hid = r.k === 'vox' && c.hid === 1 && !c.deg;
            if (!hid || c.tup || r.vs.length < 2) ev.push([R4(t), R4(d), r.k === 'vox' ? !c.deg : !(c.notes || []).length]);
            t += d; n += r.k === 'vox' ? (c.deg ? 1 + (c.adds || []).filter(z => z && z.deg).length : 0) : (c.notes || []).length; });
          return { q: R4(t), ev, hid: cols.some(c => r.k === 'vox' && c.hid === 1 && !c.deg) }; });
        /* v70.9.2 X4：本行（六线谱）这一小节的扫弦列 / 切音列数（有音的列；旋律行 arp 0、切音不核） */
        const C0 = ((r.k === 'vox' ? m.voxes : m.tabs) || [])[r.vs[0]] || [];
        /* v70.9.2 审核修第 1 轮（accept F3）：staccato 只写在看得见的切音列（下扫 / 上扫列、没有扫弦的 × 列） */
        const muV = c => !!(c && c.mute) && (c.strum === 'd' || c.strum === 'u' || (!c.strum && (c.notes || []).some(z => z && z.x)));
        const arp = r.k === 'tab' ? C0.filter(c => c && c.strum && (c.notes || []).length).length : 0, mu = r.k === 'tab' ? C0.filter(c => muV(c) && (c.notes || []).length).length : null;
        return { q: L[0].q, cap, n, L, short: !!((mi === 0 && s.pickup) || m.irr === 1), arp, mu }; }) }));
      out.push({ name, x, rows: R, free: !!s.freeMeter, x4: !!x4 });
    } catch (e) { out.push({ name, err: String(e && e.message || e).slice(0, 200) }); }
  };
  if (arg.preset) PRESETS.forEach((p, i) => one('预设 ' + (i + 1) + ' ' + p.name, p.make(), [0, 1, 3, 4].includes(i)));
  (arg.strum || []).forEach(it => one('扫弦夹具 ' + it.title, it.data, true));
  (arg.seeds || []).forEach(it => one('曲库 ' + it.title, it.data));
  (arg.trem || []).forEach(it => { const r = importMusicXML(it.x); if (!r || r.error) out.push({ name: '震音曲 ' + it.title, err: '导入失败：' + (r && r.error) }); else one('震音曲 ' + it.title + '（源谱现导入）', r.song); });
  (arg.lay || []).forEach(it => { const r = importMusicXML(it.x); if (!r || r.error) out.push({ name: '分层 ' + it.title, err: '导入失败：' + (r && r.error) }); else one('分层 ' + it.title + '（夹具现导入）', r.song); });
  return out;
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const errs = [];
  let S = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.dismiss().catch(() => {}));
    await pg.goto(URL0 + (URL0.includes('?') ? '&' : '?') + 'shell=classic');
    await pg.waitForFunction(() => typeof exportMusicXML === 'function' && typeof PRESETS === 'object');
    S = await pg.evaluate(pageExport, { preset: want('preset'), seeds: want('lib') ? SEEDS : [], trem: want('trem') ? TREM : [], lay: want('lay') ? LAY : [], strum: want('strum') ? STRUM : [] });
    await ctx.close();
  } catch (e) { T(false, 'X0 页内导出', e.stack || e); }
  await b.close();
  T(!errs.length, 'E 页面脚本错误 0', errs.slice(0, 3).join(' | '));

  /* ---------- 反例（门禁自检）：同一份样本的导出改坏三处，比对必须各自报出来——X1 改一个音的 duration ×2、X3 删掉一个有音高的音、X2 塞进第二声部 ---------- */
  const base = S.find(s => s.x && /欢乐颂（钢琴独奏）/.test(s.name)) || S.find(s => s.x);
  const NEG = [];
  if (base) {
    const nt = base.x.match(/<note>(?:(?!<\/note>)[\s\S])*?<pitch>(?:(?!<\/note>)[\s\S])*?<\/note>/);
    if (nt) {
      NEG.push({ k: 'X1', why: '一个音的 duration ×2', x: base.x.replace(nt[0], nt[0].replace(/<duration>(\d+)<\/duration>/, (m, d) => '<duration>' + (2 * d) + '</duration>')) });
      NEG.push({ k: 'X3', why: '删掉一个有音高的音', x: base.x.replace(nt[0], '') });
      NEG.push({ k: 'X2', why: '同谱表塞进第二声部', x: base.x.replace(nt[0], nt[0] + '<backup><duration>1</duration></backup><note><rest/><duration>1</duration><voice>9</voice></note>') });
    }
  }
  /* v70.5 B 组 分层样本的反例：层（voice 2）的一个音 duration ×2、删掉层前面的 backup——都靠 (offset, 时值) 比对报 X1 */
  const baseL = S.find(s => s.x && /分层 F07/.test(s.name));
  if (baseL) {
    const nt2 = baseL.x.match(/<note>(?:(?!<\/note>)[\s\S])*?<pitch>(?:(?!<\/note>)[\s\S])*?<voice>2<\/voice>(?:(?!<\/note>)[\s\S])*?<\/note>/);
    if (nt2) NEG.push({ k: 'X1', why: '层的一个音 duration ×2', b: baseL, x: baseL.x.replace(nt2[0], nt2[0].replace(/<duration>(\d+)<\/duration>/, (m, d) => '<duration>' + (2 * d) + '</duration>')) });
    NEG.push({ k: 'X1', why: '删掉层前面的 backup', b: baseL, x: baseL.x.replace(/<backup><duration>\d+<\/duration><\/backup>/, '') });
  }
  /* ---------- music21 读 ---------- */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyq-extread-'));
  const files = S.filter(s => s.x).map((s, i) => { const f = path.join(dir, 'x' + String(i).padStart(3, '0') + '.musicxml'); fs.writeFileSync(f, s.x); s.file = f; return f; });
  NEG.forEach((n, i) => { n.file = path.join(dir, 'neg' + i + '.musicxml'); fs.writeFileSync(n.file, n.x); files.push(n.file); });
  const t0 = Date.now();
  const pr = spawnSync(PY, [path.join(__dirname, 'tv_extread.py'), ...files], { encoding: 'utf8', env: process.env, maxBuffer: 256 * 1024 * 1024, timeout: 900000 });
  let RD = {};
  try { RD = JSON.parse(pr.stdout || '{}'); } catch (e) { T(false, 'X0 music21 读取脚本输出 JSON', (pr.stderr || '').slice(-800)); }
  console.log('music21 读 ' + files.length + ' 份，' + Math.round((Date.now() - t0) / 1000) + ' 秒');

  /* ---------- 逐份比对 ---------- */
  const close = (a, b2) => a != null && b2 != null && Math.abs(a - b2) < 1e-3;
  let nMea = 0, nNotes = 0; const known = [];
  function cmp(s, rd, tally) {
    const bad = [], kn = [];
    if (rd.parts.length !== s.rows.length) bad.push('X2 谱表数 music21 ' + rd.parts.length + ' ≠ 谱面 ' + s.rows.length + '（' + rd.parts.map(p => p.name).join(' / ') + '）');
    const evEq = (a, b2) => a.length === b2.length && a.every((x, i) => close(x[0], b2[i][0]) && close(x[1], b2[i][1]));
    s.rows.forEach((r, ri) => { const P = rd.parts[ri]; if (!P) return;
      if (P.measures.length !== r.m.length) bad.push('第 ' + (ri + 1) + ' 行「' + r.nm + '」小节数 music21 ' + P.measures.length + ' ≠ ' + r.m.length);
      r.m.forEach((e, mi) => { const M = P.measures[mi]; if (!M) return; if (tally) { nMea++; nNotes += e.n; }
        const at = '第 ' + (ri + 1) + ' 行「' + r.nm + '」第 ' + (mi + 1) + ' 小节';
        if (!close(M.bar, e.cap)) bad.push('X1 ' + at + ' 拍号长 ' + M.bar + ' ≠ ' + e.cap);
        const wantQ = e.short ? e.q : e.cap;
        const RL = e.L.filter(x => x.ev.length);   /* 这一小节有可读内容的行（宿主在前、层在后；music21 的声部按 voice 号排） */
        if (M.nv !== RL.length) bad.push('X2 ' + at + ' 声部数 ' + M.nv + ' ≠ ' + RL.length);
        RL.forEach((x, k) => { const V = (M.ev || [])[k]; if (!V) return;
          /* 没有 hid 的行照旧核「时值和＝拍号」（弱起 / 不完整小节＝本行实际时值；散拍草稿不核） */
          if (!s.free && !x.hid && !close(x.q, wantQ)) { bad.push('X1 ' + at + ' 时值 ' + x.q + ' ≠ ' + wantQ); return; }
          /* 整小节休止 <rest measure="yes"/>：一个休止对谱面这一行的全部休止列 */
          if (V.ev.length === 1 && V.ev[0][3] && x.ev.every(z => z[2])) { if (close(V.ev[0][1], x.q)) return;
            /* 已知读法差异（不算错）：不完整小节（irr / 弱起）里的整小节休止（不写 type，duration＝这一小节实际时值，与 MuseScore 导出同写法）——
               music21 一律按拍号撑满（xmlToM21 fullMeasureRest）。只放行「这一声部只有一个整小节休止、music21 读成整拍号长」这一种 */
            if (e.short && close(V.ev[0][1], e.cap)) { kn.push(s.name + ' ' + at); return; } }
          if (!evEq(V.ev, x.ev)) bad.push('X1 ' + at + ' 第 ' + (k + 1) + ' 声部 (起点, 时值) music21 ' + JSON.stringify(V.ev.map(z => [z[0], z[1]])) + ' ≠ ' + JSON.stringify(x.ev.map(z => [z[0], z[1]]))); });
        if (M.notes !== e.n) bad.push('X3 ' + at + ' 音数 ' + M.notes + ' ≠ ' + e.n);
      }); });
    return { bad, kn };
  }
  S.forEach(s => {
    if (s.err) { T(false, 'X ' + s.name, s.err); return; }
    const rd = RD[s.file]; if (!rd || rd.err) { T(false, 'X ' + s.name + ' music21 读取', rd ? rd.err : '没有输出'); return; }
    const { bad, kn } = cmp(s, rd, true); known.push(...kn);
    T(!bad.length, 'X ' + s.name + '：' + s.rows.length + ' 谱表 · ' + (s.rows[0] ? s.rows[0].m.length : 0) + ' 小节，时值＝拍号、声部数、音数与谱面一致', bad.length + ' 处：' + bad.slice(0, 6).join('；'));
  });
  /* ---------- X4（v70.9.2 互通线 TB2）：带 ArpeggioMark 的音 / 和弦数＝扫弦列数，六线谱行 staccato 数＝切音列数 ---------- */
  { const X4S = S.filter(s => s.x4), bad = []; let nM = 0, sA = 0, sM = 0;
    X4S.forEach(s => { const rd = RD[s.file]; if (s.err || !rd || rd.err) { bad.push(s.name + ' 读取失败'); return; }
      s.rows.forEach((r, ri) => { const P = rd.parts[ri]; if (!P) return;
        r.m.forEach((e, mi) => { const M = P.measures[mi]; if (!M) return; nM++;
          const at = s.name + ' 第 ' + (ri + 1) + ' 行第 ' + (mi + 1) + ' 小节';
          if (M.arp == null || M.stacc == null) { bad.push(at + ' tv_extread.py 没报 arp / stacc'); return; }
          sA += M.arp; if (r.k === 'tab') sM += M.stacc;
          if (M.arp !== e.arp) bad.push(at + ' ArpeggioMark ' + M.arp + ' ≠ 扫弦列 ' + e.arp);
          if (r.k === 'tab' && M.stacc !== e.mu) bad.push(at + ' staccato ' + M.stacc + ' ≠ 切音列 ' + e.mu); }); }); });
    const nWant = (want('preset') ? 4 : 0) + (want('strum') ? 2 : 0);
    if (nWant) T(X4S.length === nWant && nM > 0 && !bad.length, 'X4 预设 0 / 1 / 3 / 4 与 tb_strum / tb_strum_mute（' + X4S.length + ' 份，' + nM + ' 个谱表小节；ArpeggioMark 合计 ' + sA + '、六线谱 staccato 合计 ' + sM + '）：逐小节带 ArpeggioMark 的音 / 和弦数＝扫弦列数、六线谱行 staccato 数＝切音列数（和弦各音都带 arpeggiate 按和弦计 1）',
      bad.length + ' 处：' + bad.slice(0, 6).join('；')); }
  console.log('合计核对 ' + nMea + ' 个谱表小节、' + nNotes + ' 个音头' + (known.length ? '；已知读法差异（不完整小节的整小节休止被 music21 撑满拍号）' + known.length + ' 处：' + known.slice(0, 4).join('；') + (known.length > 4 ? ' 等' : '') : ''));
  { const got = NEG.map(n => { const rd = RD[n.file]; const r = rd && !rd.err ? cmp(n.b || base, rd, false).bad : ['读取失败']; return { k: n.k, why: n.why, hit: r.some(x => x.indexOf(n.k + ' ') === 0), first: r[0] || '' }; });
    T(NEG.length === (want('lay') ? 5 : 3) && got.every(g => g.hit), 'XN 门禁自检：' + (base ? base.name : '（无样本）') + ' 的导出改坏三处（一个音 duration ×2 / 删掉一个音 / 塞进第二声部）报 X1 / X3 / X2；分层样本 F07 改坏两处（层的一个音 duration ×2 / 删掉层前面的 backup）都报 X1', JSON.stringify(got)); }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  console.log('\n' + pass + '/' + total + ' 通过' + (fails.length ? '；失败：' + fails.join(' ') : ''));
  process.exit(fails.length ? 1 : 0);
})();
