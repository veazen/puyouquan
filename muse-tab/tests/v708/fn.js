'use strict';
/* tv_v708fn · 和弦引擎段 C2（和弦引擎组：后缀规范化与和弦互通，v70.8b；规格 docs/spec-2026-12-v708.md §2.15 / §2.16、§4.1、§4.2、D-24 / D-25）。
   F1 / F2（转调段级数、降号调借用和弦）在 C1 组的 v708/fn_key.js。
   F3  A- / A-7 / Am7-5：chordTones（含 kdChord）按小三 / 小七 / 半减七出音；导出 kind＝minor / minor-seventh / half-diminished、text 照原后缀；
       chordShapeStd('A-')＝chordShapeStd('Am')（吉他、尤克里里；本谱 customChords 原名键仍优先）；music21 读成小三；V708.sufNorm=0 回到 v70.8a（大三）
   F11 别名输入表（C 调）：级数直写 6- / 6-7 / 4Δ / 7°7 / ♯4°7 / 5+ / 6m7-5 存规范名（Am / Am7 / Fmaj7 / Bdim7 / F#dim7 / Gaug / Am7b5），x4 软拒；
       字母写法 C7+9→C7#9、C7-9→C7b9、C-maj7→Cmmaj7；三个入口（新外壳 Ctrl+K #ck-in、旧外壳构建器 #vc-custom、旧外壳 #i-chord）实点；
       dim(maj7) 名字照写、发 {0,3,6,11}（不发 dim7 的 A）、导出 kind other；「2」按 CK_X2（P-11，0＝C 只显示＝与 v70.7 相同 · 1＝sus2 · 2＝add9）分支——2026-12-08 拍板 A，发版取 1（断言 sus2）
   F4  第三方 harmony（fixtures/v708/fn_harmony_kind.musicxml）：kind＋degree 推后缀、kind@text 规范后音程集一致才采用、kind none → N.C.；
       认不出的计数点名（台账扩到 <harmony>：numeral / inversion 按名、和弦类型 7——v70.8.1 审核修 验收 F4：text 认得出却与 kind 不一致、按 kind 读的也计；第 2 轮复核 N1：
       text 只写 kind 部分＋印出的 <degree>、use-symbols="yes"（text 接在符号后）这两种规范写法不计，只有 text 与 kind＋全部 degree、与 kind＋不印的 degree 推出的都不同才计）；
       再导出 N.C. 写 <kind text="N.C.">none</kind>、过 XSD、music21 读成 NoChord；自家往返名字不变、skip 0。F4② 逐个和弦 23 例核名字与计数（14 例规范写法计 0、9 例真不一致计 1）
   I1  持续变拍（fixtures/v708/fn_meter_run.musicxml，JP3）：逐小节写生效拍号（与谱首不同才写）、irr 只标真正的不完整小节；再导出 music21 每小节拍长＝源谱
   I2  长音中途换和弦（fixtures/v708/fn_harmony_offset.musicxml，FN5＋FN6）落 col.chords{q}（含休止列、负 offset）、skip 0；导出带 <offset> 的 harmony、过 XSD、
       music21 读出的（小节, 拍位, 音级）与源谱逐个相等；落不准的（fn_harmony_place.musicxml：挪拍 2、同位覆盖 1、小节末丢 1）计「和弦拍位」4；
       v70.8.1 审核修：I2② 拍位和弦有刚杆（engrave F1：fn_harmony_beats.musicxml 二分音符每拍换和弦，五线谱 / 简谱 870 / 600 框不相叠，弹唱谱指法图不相叠）；
       I2③ 挪拍后又被同位覆盖的和弦只计一次（验收 F4）；F11② 「X2」按 sus2 的指法 14 个根音名 × 吉他 / 尤克里里音级＝{根, 大二, 纯五}（engrave F4：尤克里里 Asus2 2400→2402）
   修前红：MUSETAB_URL 指 v708b-base 页（git show v708b-base:muse-tab/index.html）跑本段，五条全红。变异实证：chordSufNorm 改成原样返回的副本跑，F3 / F11 / F4 红。
   music21：EXTREAD_PY（缺省 python3）没有 music21 时这几项打 ℹ️ 跳过，EXTREAD_REQUIRE=1 记红（同 tv_extread）；XSD：没有 xmllint 时同样只打 ℹ️ */
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync, execFileSync } = require('child_process');

/* music21 读和弦符号与小节拍长（只读、输出 JSON；figure 在部分 other / numeral 和弦上会无限递归，单独兜住） */
const PY_CODE = [
  'import sys, json, warnings',
  'warnings.filterwarnings("ignore")',
  'from music21 import converter, harmony',
  's = converter.parse(sys.argv[1], format="musicxml")',
  'cs = []',
  'for c in s.recurse().getElementsByClass(harmony.ChordSymbol):',
  '    m = c.getContextByClass("Measure")',
  '    d = {"m": m.number if m is not None else None, "off": round(float(c.offset), 4), "kind": c.chordKind, "nc": isinstance(c, harmony.NoChord)}',
  '    try:',
  '        d["pcs"] = sorted(set(p.pitchClass for p in c.pitches))',
  '    except Exception:',
  '        d["pcs"] = None',
  '    cs.append(d)',
  'bars = [[mm.number, float(mm.barDuration.quarterLength)] for mm in s.parts[0].getElementsByClass("Measure")]',
  'print(json.dumps({"cs": cs, "bars": bars}))',
].join('\n');
const PY = process.env.EXTREAD_PY || 'python3';
let M21 = null;
const m21ok = () => { if (M21 == null) { const p = spawnSync(PY, ['-c', 'import music21; print(music21.__version__)'], { encoding: 'utf8', env: process.env }); M21 = p.status === 0 ? String(p.stdout).trim() : ''; } return M21; };
const TMP = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tv_v708fn_'));
const m21 = xml => {
  if (!m21ok()) return { skip: '本机没有 music21（' + PY + '）' };
  const d = TMP(), f = path.join(d, 'x.musicxml'); fs.writeFileSync(f, xml);
  const r = spawnSync(PY, ['-c', PY_CODE, f], { encoding: 'utf8', env: process.env, maxBuffer: 1 << 24 });
  try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) {}
  if (r.status !== 0) return { err: String(r.stderr || '').split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300) };
  try { return JSON.parse(r.stdout); } catch (e) { return { err: 'music21 输出不是 JSON：' + String(r.stdout).slice(0, 200) }; }
};
const XSD = path.join(__dirname, '..', 'fixtures', 'xsd', 'musicxml.xsd');
let LINT = null;
const xsd = xml => {
  if (LINT == null) { try { execFileSync('xmllint', ['--version'], { stdio: 'ignore' }); LINT = fs.existsSync(XSD); } catch (_) { LINT = false; } }
  if (!LINT) return { skip: '没有 xmllint 或 XSD' };
  const d = TMP(), f = path.join(d, 'x.musicxml'); fs.writeFileSync(f, xml);
  let err = null;
  try { execFileSync('xmllint', ['--noout', '--schema', XSD, f], { stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { err = String(e.stderr || e.message || '').split('\n').filter(l => /error/i.test(l)).slice(0, 2).join(' | ') || 'xmllint 失败'; }
  try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) {}
  return { err };
};

module.exports = {
  seg: 'fn', owner: '和弦引擎组 C2', ids: ['F3', 'F11', 'F4', 'I1', 'I2'],
  run: async ctx => {
    const { T, want, open, EV, J, FX708, note } = ctx;
    const FX = f => fs.readFileSync(path.join(FX708, f), 'utf8');
    /* music21 / XSD 的结果：skip 只在没装、且没要求时放过 */
    const extOk = (r, ok) => r.skip ? (process.env.EXTREAD_REQUIRE === '1' ? false : (note(r.skip + '，跳过这一项'), true)) : (!r.err && ok(r));
    const lintOk = r => r.skip ? (note(r.skip + '，跳过 XSD'), true) : !r.err;
    const { pg } = await open('x=1');
    /* 页面里的共用小工具（修前页没有 chordSufNorm / CK_X2 也要能跑出「值不对」而不是脚本错） */
    await EV(pg, () => {
      window.__V = (deg, dur, x) => Object.assign({ dur, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, x || {});
      window.__pcs = n => { const t = chordTones(n); return t ? [...new Set(Object.values(t.iv).map(v => ((t.pc + v) % 12 + 12) % 12))].sort((a, b) => a - b).join(',') : null; };
      window.__rows = s => s.measures.map(m => (m.voxes[0] || []).map(c => (c.chord || '-') + ((c.chords || []).length ? '[' + c.chords.map(x => x.q + ':' + x.chord).join(',') + ']' : '')).join(' ')).join('|');
      window.__kinds = x => [...new DOMParser().parseFromString(x, 'application/xml').querySelectorAll('harmony')].map(h => { const k = h.querySelector('kind'), o = h.querySelector('offset');
        return (k ? k.textContent + '[' + k.getAttribute('text') + ']' : '?') + [...h.querySelectorAll('degree')].map(d => '+' + d.querySelector('degree-value').textContent + '/' + d.querySelector('degree-alter').textContent + '/' + d.querySelector('degree-type').textContent).join('') + (o ? '@' + o.textContent : ''); });
      window.__x2 = typeof CK_X2 !== 'undefined' ? CK_X2 : 0;
      return true; });

    /* ================= F3 A- / A-7 / Am7-5 ================= */
    if (want('F3')) {
      const r = await EV(pg, () => {
        const N = ['A-', 'A-7', 'Am7-5'];
        const o = { t: N.map(__pcs), kd: N.map(n => (kdChord(n) || {}).q) };
        const s = createSong('guitar', { title: 'F3', key: 'C', beats: 4, unit: 4, nMea: 1, nTab: 0, nVox: 1, lyr: 0 });
        s.measures[0].voxes[0] = [__V(6, 4, { chord: 'A-' }), __V(1, 4, { chord: 'A-7' }), __V(3, 4, { chord: 'Am7-5' }), __V(5, 4, { chord: 'Am' })];
        loadSong(s);
        o.g = [['A-', 'Am'], ['A-7', 'Am7'], ['Am7-5', 'Am7b5']].map(([a, b]) => { const x = chordShapeStd(a), y = chordShapeStd(b); return x != null && x !== '' && x === y; });
        const x = exportMusicXML(song); o.x = x; o.k = __kinds(x);
        song.customChords = { 'A-': 'x0221x' }; o.cust = chordShape('A-'); song.customChords = {};   /* 原名键优先 */
        const u = createSong('uku', { title: 'F3u', key: 'C', beats: 4, unit: 4, nMea: 1, nTab: 1, nVox: 0, lyr: 0 }); loadSong(u);
        o.u = [['A-', 'Am'], ['A-7', 'Am7']].map(([a, b]) => { const p = chordShapeStd(a), q = chordShapeStd(b); return p != null && p !== '' && p === q; });
        o.off = (() => { if (typeof V708 === 'undefined') return null; V708.sufNorm = 0;
          try { try { if (typeof SHAPE_MEMO !== 'undefined' && SHAPE_MEMO) SHAPE_MEMO.clear(); } catch (_) {}
            const a = __pcs('A-'); loadSong(s); const k = __kinds(exportMusicXML(song))[0]; return a + ' ' + k; } finally { V708.sufNorm = 1; } })();
        return o; });
      const okT = !r.err && J(r.t) === J(['0,4,9', '0,4,7,9', '0,3,7,9']) && J(r.kd) === J(['m', 'm', 'm']);
      const okK = !r.err && J(r.k) === J(['minor[-]', 'minor-seventh[-7]', 'half-diminished[m7-5]', 'minor[m]']);
      const okS = !r.err && r.g.every(Boolean) && r.u.every(Boolean) && r.cust === 'x0221x';
      const m = r.err ? { err: r.err } : m21(r.x);
      const okM = !r.err && extOk(m, d => J(d.cs.map(c => c.kind + ':' + J(c.pcs))) === J(['minor:[0,4,9]', 'minor-seventh:[0,4,7,9]', 'half-diminished-seventh:[0,3,7,9]', 'minor:[0,4,9]']));
      const okOff = !r.err && r.off === '1,4,9 major[-]';
      T(okT && okK && okS && okM && okOff, 'F3 A- / A-7 / Am7-5：小三 / 小七 / 半减七出音（kdChord 也认小三）、导出 kind minor / minor-seventh / half-diminished（text 照原后缀）、吉他与尤克里里 chordShapeStd(A-)＝(Am)、customChords 原名键优先、music21 读小三；V708.sufNorm=0 回到大三 / kind major',
        J({ t: r.t, kd: r.kd, k: r.k, g: r.g, u: r.u, cust: r.cust, m21: m.skip || m.err || (m.cs || []).map(c => c.kind + ':' + J(c.pcs)), off: r.off, err: r.err }));
    }

    /* ================= F11 别名输入表 ================= */
    if (want('F11')) {
      const r = await EV(pg, () => {
        const s = createSong('guitar', { title: 'F11', key: 'C', beats: 4, unit: 4, nMea: 1, nTab: 0, nVox: 1, lyr: 0 }); loadSong(s);
        const ck = t => { const c = chordNameCheck(t); return c.ok ? c.name : (c.soft ? '~soft' : '~no'); };
        const IN = ['6-', '6-7', '4Δ', '7°7', '♯4°7', '5+', '6m7-5', 'x4', 'C7+9', 'C7-9', 'C-maj7', 'Cdim(maj7)'];
        const o = { ck: IN.map(ck), dg: ['6-', '6-7', '4Δ', '7°7', '#4°7', '5+', '6m7-5', 'x4'].map(t => degChordName(t)) };
        o.dm = __pcs('Cdim(maj7)'); o.c79 = __pcs('C7+9');
        const x2 = __x2; o.x2 = x2;
        o.iv2 = JSON.stringify(chordIvOf('2')); o.ck2 = ck('C2'); o.pc2 = __pcs('C2');
        o.sh2 = chordShapeStd('C2') || ''; o.shS = chordShapeStd(x2 === 1 ? 'Csus2' : x2 === 2 ? 'Cadd9' : 'C2') || '';
        s.measures[0].voxes[0] = [__V(1, 4, { chord: 'Cdim(maj7)' }), __V(2, 4, { chord: 'C2' }), __V(3, 4, { chord: 'C7+9' }), __V(5, 4)];
        loadSong(s); o.k = __kinds(exportMusicXML(song));
        o.offAl = (() => { if (typeof V708 === 'undefined') return null; V708.sufNorm = 0;   /* 回滚口径：别名表两处修正也退回 v70.8a（集成补） */
          try { return [ck('Cdim(maj7)'), ck('CmΔ7'), ck('CmΔ')]; } finally { V708.sufNorm = 1; } })();
        return o; });
      const x2 = r.x2 | 0;
      const IV2 = [J({ iv: { 1: 0, 3: 4, 5: 7, 8: 12 }, known: false, exact: false }), J({ iv: { 1: 0, 3: 2, 5: 7, 8: 12 }, known: true, exact: true }), J({ iv: { 1: 0, 3: 4, 5: 7, 9: 14, 8: 12 }, known: true, exact: true })][x2];
      const K2 = ['major[2]', 'suspended-second[2]', 'major[2]+9/0/add'][x2];
      const ok1 = !r.err && J(r.ck) === J(['Am', 'Am7', 'Fmaj7', 'Bdim7', 'F#dim7', 'Gaug', 'Am7b5', '~soft', 'C7#9', 'C7b9', 'Cmmaj7', 'Cdim(maj7)'])
        && J(r.dg) === J(['Am', 'Am7', 'Fmaj7', 'Bdim7', 'F#dim7', 'Gaug', 'Am7b5', null]);
      const ok2 = !r.err && r.dm === '0,3,6,11' && r.c79 === '0,3,4,7,10' && r.k[0] === 'other[dim(maj7)]' && r.k[2] === 'dominant[7+9]+9/1/add';
      const ok3 = !r.err && r.iv2 === IV2 && r.k[1] === K2 && r.ck2 === (x2 === 1 ? 'Csus2' : 'Cadd9') && r.pc2 === ['0,4,7', '0,2,7', '0,2,4,7'][x2] && r.sh2 === r.shS
        && J(r.offAl) === J(['Cdim7', '~soft', '~soft']);
      T(ok1 && ok2 && ok3, 'F11 别名输入表：6- / 6-7 / 4Δ / 7°7 / ♯4°7 / 5+ / 6m7-5 → Am / Am7 / Fmaj7 / Bdim7 / F#dim7 / Gaug / Am7b5（chordNameCheck 与 degChordName 同），x4 软拒，C7+9→C7#9、C7-9→C7b9、C-maj7→Cmmaj7；dim(maj7) 名字照写、发 {0,3,6,11}（无 dim7 的 A）、kind other；「2」按 CK_X2=' + x2 + '（' + ['C 只显示，与 v70.7 相同', 'A 按 sus2', 'B 按 add9'][x2] + '）；V708.sufNorm=0 时别名表退回 v70.8a（Cdim(maj7)→Cdim7、CmΔ7 / CmΔ 软拒）',
        J(r));
      /* 三个入口实点：新外壳 Ctrl+K（#ck-in）、旧外壳 Ctrl+K、旧外壳构建器自定义框 #vc-custom、旧外壳和弦框 #i-chord */
      const ui = {};
      const kWrite = async (p, s) => { await p.keyboard.press('Control+k'); await p.waitForTimeout(250); await p.keyboard.press('Control+a'); await p.keyboard.type(s); await p.waitForTimeout(60); await p.keyboard.press('Enter'); await p.waitForTimeout(150); };
      const prep = p => EV(p, () => { try { if (typeof ckEnd === 'function') ckEnd(true); } catch (_) {} try { closePop(); } catch (_) {} try { closeModal(); } catch (_) {}
        const s = createSong('guitar', { title: 'F11ui', key: 'C', beats: 4, unit: 4, nMea: 1, nTab: 0, nVox: 1, lyr: 0 });
        s.measures[0].voxes[0] = [1, 3, 5, 1].map(d => Object.assign({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }));
        loadSong(s); undoStack.length = 0; sel = { mi: 0, row: 'vox', vi: 0, ci: 0, si: 1, q: 0 }; selRange = null; render();
        const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); return true; });
      const chOf = p => EV(p, () => ((song.measures[0].voxes[0] || [])[0] || {}).chord || '');
      await prep(pg); await kWrite(pg, '6-'); ui.flowK = await chOf(pg);
      const C = await open('shell=classic');
      await prep(C.pg); await kWrite(C.pg, '6-7'); ui.classicK = await chOf(C.pg);
      await prep(C.pg);
      await EV(C.pg, () => { showVoxChordMenu(200, 200, 0); return !!document.querySelector('#vc-custom'); });
      const hasC = await C.pg.$('#vc-custom');
      if (hasC) { await C.pg.fill('#vc-custom', '4Δ'); await C.pg.press('#vc-custom', 'Enter'); await C.pg.waitForTimeout(150); }
      ui.custom = hasC ? await chOf(C.pg) : '(没有 #vc-custom)';
      await prep(C.pg);
      ui.iChord = await EV(C.pg, () => { const i = document.getElementById('i-chord'); if (!i) return '(没有 #i-chord)'; i.value = '7°7'; i.dispatchEvent(new Event('change', { bubbles: true }));
        return ((song.measures[0].voxes[0] || [])[0] || {}).chord || ''; });
      T(ui.flowK === 'Am' && ui.classicK === 'Am7' && ui.custom === 'Fmaj7' && ui.iChord === 'Bdim7',
        'F11 三个入口实点（级数直写存规范名）：新外壳 Ctrl+K「6-」→ Am、旧外壳 Ctrl+K「6-7」→ Am7、旧外壳构建器自定义框「4Δ」→ Fmaj7、旧外壳和弦框 #i-chord「7°7」→ Bdim7', J(ui));
      /* F11② v70.8.1 审核修（engrave F4）：「X2」按 sus2（CK_X2=1）出指法——12 个根音（含 ♯ / ♭ 两种拼法 14 个名字）× 吉他 / 尤克里里，X2 与 Xsus2 同图、
         图上音级恰是 {根, 大二, 纯五}（尤克里里 Asus2 库图原是 2400＝只有 A、E，缺 B） */
      const sh = await EV(pg, () => { const R = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], o = {}, s0 = song;
        try { for (const inst of ['guitar', 'uku']) { const s = createSong(inst, { title: 'F11②', key: 'C', beats: 4, unit: 4, nMea: 1 }); s.inst = inst; loadSong(migrate(s));
          o[inst] = R.filter(r => { const a = chordShapeStd(r + '2'), b = chordShapeStd(r + 'sus2'), p = a ? [...shapePcSet(a)].sort((x, y) => x - y).join(',') : '';
            const rp = KEY_PC[r], w = [rp, (rp + 2) % 12, (rp + 7) % 12].sort((x, y) => x - y).join(','); return !(a && JSON.stringify(a) === JSON.stringify(b) && p === w); }); } }
        finally { loadSong(s0); }
        return Object.assign(o, { x2: typeof CK_X2 !== 'undefined' ? CK_X2 : 0, ua: (() => { const s = createSong('uku', { title: 'u', key: 'C', beats: 4, unit: 4, nMea: 1 }); s.inst = 'uku'; const k = song; loadSong(migrate(s)); const a = chordShapeStd('Asus2'); loadSong(k); return a; })() }); });
      T(!sh.err && (sh.x2 !== 1 || (sh.guitar.length === 0 && sh.uku.length === 0)) && sh.ua === '2402',
        'F11② 「X2」按 sus2 的指法：14 个根音名 × 吉他 / 尤克里里，X2 与 Xsus2 同图、图上音级＝{根, 大二, 纯五}；尤克里里 Asus2 库图 2402（原 2400 缺 B，实为 A5）', J(sh));
    }

    /* ================= F4 harmony kind / N.C. ================= */
    if (want('F4')) {
      const r = await EV(pg, xml => {
        const im = importMusicXML(xml); if (!im.song) return { err: im.error };
        const o = { rows: __rows(im.song), other: im.skip.other, by: im.skip.otherBy, txt: skipText(im.skip) };
        const names = []; im.song.measures.forEach(m => (m.voxes[0] || []).forEach(c => { if (c.chord) names.push(c.chord); }));
        o.pcs = names.map(n => n + ':' + (n === 'N.C.' ? '-' : __pcs(n)));
        loadSong(im.song); render();
        const x = exportMusicXML(song); o.x = x; o.k = __kinds(x);
        const im2 = importMusicXML(x); o.rows2 = im2.song ? __rows(im2.song) : im2.error; o.other2 = im2.skip ? im2.skip.other : null;
        return o; }, FX('fn_harmony_kind.musicxml'));
      /* m7–m9：v70.8.1 审核修第 2 轮（复核 N1）补的两类规范写法与 print-object="no"（见夹具文件头） */
      const ROWS = 'D-7 Bø7 B°7 C+|C69 N.C. N.C. Am|G7 FΔ7 Emi Bb7b9|- F|Cxyz C|C(#11) G7|C7b9 Fmaj7#11 Gadd9 D7sus4|Dm7 Fmaj7 Caug Bm7b5|G7b9 G7b9 Bdim7 Am';
      const PCS = ['D-7:0,2,5,9', 'Bø7:2,5,9,11', 'B°7:2,5,8,11', 'C+:0,4,8', 'C69:0,2,4,7,9', 'N.C.:-', 'N.C.:-', 'Am:0,4,9', 'G7:2,5,7,11', 'FΔ7:0,4,5,9', 'Emi:4,7,11', 'Bb7b9:2,5,8,10,11', 'F:0,5,9', 'Cxyz:0,4,7', 'C:0,4,7', 'C(#11):0,4,6,7', 'G7:2,5,7,11',
        'C7b9:0,1,4,7,10', 'Fmaj7#11:0,4,5,9,11', 'Gadd9:2,7,9,11', 'D7sus4:0,2,7,9', 'Dm7:0,2,5,9', 'Fmaj7:0,4,5,9', 'Caug:0,4,8', 'Bm7b5:2,5,9,11', 'G7b9:2,5,7,8,11', 'G7b9:2,5,7,8,11', 'Bdim7:2,5,8,11', 'Am:0,4,9'];
      const ok1 = !r.err && r.rows === ROWS && J(r.pcs) === J(PCS);
      /* v70.8.1 审核修（验收 F4）：text 认得出却与 kind 不一致（maj7 配 dominant、text="" 的小三）按 kind 读、名字被换——各计「和弦类型」1，3→5。
         第 2 轮（复核 N1）：m7 / m8 的规范写法不计；m9 text 漏了不印的 ♭9（G7）、text="m7" 配 minor 各计 1，5→7（第 1 轮口径计 16） */
      const srt = o => J(Object.entries(o || {}).sort());   /* 计数表按键比（计到的先后随文件顺序） */
      const ok2 = !r.err && r.other === 9 && srt(r.by) === srt({ numeral: 1, inversion: 1, '和弦类型': 7 }) && /罗马数字和弦 1/.test(r.txt) && /和弦转位 1/.test(r.txt) && /和弦类型 7/.test(r.txt);
      const ok3 = !r.err && r.k[5] === 'none[N.C.]' && r.k[6] === 'none[N.C.]' && r.k[0] === 'minor-seventh[-7]' && r.k[4] === 'major-sixth[69]+9/0/add' && r.rows2 === ROWS && r.other2 === 0;
      const xs = r.err ? { err: r.err } : xsd(r.x), m = r.err ? { err: r.err } : m21(r.x);
      const okX = !r.err && lintOk(xs) && extOk(m, d => d.cs.length === 29 && d.cs.filter(c => c.nc).length === 2 && d.cs[0].kind === 'minor-seventh');
      T(ok1 && ok2 && ok3 && okX, 'F4 第三方 harmony：kind＋degree 推后缀、text 音程集一致才采用（-7 / ø7 / °7 / + / Δ7 / mi 留名，maj7 配 dominant 读 G7，6/9 读 C69，text="" 的小三读 Am，b9 / #11 变化音）、kind none → N.C.；numeral / inversion / 和弦类型 7（v70.8.1 审核修：text 认得出却与 kind 不一致的也计；第 2 轮：text 只写 kind 部分＋印出的 degree、use-symbols 不计）计数点名；再导出 N.C. 写 <kind text="N.C.">none</kind>、过 XSD、music21 读 29 个（NoChord 2）、自家往返名字不变 skip 0',
        J({ rows: r.rows, pcs: r.pcs, by: r.by, txt: r.txt, k: r.k, rows2: r.rows2, other2: r.other2, xsd: xs.skip || xs.err, m21: m.skip || m.err || (m.cs || []).length, err: r.err }));
      /* F4② v70.8.1 审核修第 2 轮（复核 N1）：逐个和弦单独导入，核名字与「和弦类型」计数。MusicXML 两种规范写法名字与发声都读对、与源谱所印一致，不计：
         ① kind@text 只写 kind 部分，变化音 / 延伸音由单独印出的 <degree> 表达（XSD：只有 print-object="no" 的 degree 才算已并进 text）；② use-symbols="yes"：text 接在
         kind 的符号（- Δ + ø °）后面。真正不一致的（text 与 kind＋全部 degree、与 kind＋不印的 degree 推出的都不同）照旧各计 1；「2」配 major 随 CK_X2（0 时 2＝大三、不计） */
      const r2 = await EV(pg, () => {
        const H1 = (kind, at, degs) => '<harmony><root><root-step>C</root-step></root><kind' + (at || '') + '>' + kind + '</kind>'
          + (degs || []).map(([v, a, t, po]) => '<degree' + (po ? ' print-object="no"' : '') + '><degree-value>' + v + '</degree-value><degree-alter>' + a + '</degree-alter><degree-type>' + t + '</degree-type></degree>').join('') + '</harmony>';
        const TX = t => ' text="' + t + '"', SY = t => ' use-symbols="yes" text="' + t + '"', x2 = typeof CK_X2 !== 'undefined' && CK_X2 !== 0;
        const CS = [['C7♭9＝7＋印出的 ♭9', H1('dominant', TX('7'), [[9, -1, 'add']]), 'C7b9', 0], ['C7♯9', H1('dominant', TX('7'), [[9, 1, 'add']]), 'C7#9', 0],
          ['C7♭5（alter）', H1('dominant', TX('7'), [[5, -1, 'alter']]), 'C7b5', 0], ['Cmaj7♯11', H1('major-seventh', TX('maj7'), [[11, 1, 'add']]), 'Cmaj7#11', 0],
          ['Cm7add11', H1('minor-seventh', TX('m7'), [[11, 0, 'add']]), 'Cm7add11', 0], ['Cadd9（text 空）', H1('major', TX(''), [[9, 0, 'add']]), 'Cadd9', 0],
          ['C7sus4＝sus4＋印出的 ♭7', H1('suspended-fourth', TX('sus4'), [[7, -1, 'add']]), 'C7sus4', 0], ['C9♯11', H1('dominant-ninth', TX('9'), [[11, 1, 'add']]), 'C9#11', 0],
          ['C-7（use-symbols）', H1('minor-seventh', SY('7')), 'Cm7', 0], ['CΔ7', H1('major-seventh', SY('7')), 'Cmaj7', 0], ['C+', H1('augmented', SY('')), 'Caug', 0],
          ['Cø7', H1('half-diminished', SY('7')), 'Cm7b5', 0], ['C°7', H1('diminished-seventh', SY('7')), 'Cdim7', 0],
          ['7b9＋不印的 ♭9（text 已含）', H1('dominant', TX('7b9'), [[9, -1, 'add', 1]]), 'C7b9', 0],
          ['maj7 配 dominant', H1('dominant', TX('maj7')), 'C7', 1], ['m7 配 minor', H1('minor', TX('m7')), 'Cm', 1], ['7 配 major-seventh', H1('major-seventh', TX('7')), 'Cmaj7', 1],
          ['6 配 major', H1('major', TX('6')), 'C', 1], ['add2 配 major', H1('major', TX('add2')), 'C', 1], ['2 配 major', H1('major', TX('2')), x2 ? 'C' : 'C2', x2 ? 1 : 0],
          ['7＋不印的 ♭9（text 漏了）', H1('dominant', TX('7'), [[9, -1, 'add', 1]]), 'C7b9', 1], ['use-symbols 的 -7 配 minor', H1('minor', SY('7')), 'Cm', 1],
          ['maj7 配 dominant＋印出的 ♭9', H1('dominant', TX('maj7'), [[9, -1, 'add']]), 'C7b9', 1]];
        const doc = h => '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>M</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
          + h + '<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note></measure></part></score-partwise>';
        const bad = []; let n0 = 0, n1 = 0;
        CS.forEach(([nm, h, wn, wc]) => { const im = importMusicXML(doc(h)); const c = im.song ? (im.song.measures[0].voxes[0] || [])[0] || {} : {}, by = (im.skip && im.skip.otherBy) || {};
          const got = (by['和弦类型'] || 0), other = (im.skip && im.skip.other) | 0; if (wc) n1++; else n0++;
          if (!im.song || c.chord !== wn || got !== wc || other !== wc) bad.push(nm + '：' + (im.song ? c.chord + ' 计 ' + got + '（期望 ' + wn + ' 计 ' + wc + '）' : im.error)); });
        return { n0, n1, bad, x2 }; });
      T(!r2.err && !r2.bad.length && r2.n0 + r2.n1 === 23 && r2.n1 === (r2.x2 ? 9 : 8),
        'F4② 逐个和弦（复核 N1）：kind@text 只写 kind 部分＋印出的 degree（C7♭9 / C7♯9 / C7♭5 / Cmaj7♯11 / Cm7add11 / text 空的 Cadd9 / C7sus4 / C9♯11）、use-symbols="yes"（C-7 / CΔ7 / C+ / Cø7 / C°7）、text 已含不印的 degree，14 例名字读对、计 0；真正不一致的 9 例（maj7 / m7 / 7 / 6 / add2 / 2 配错 kind、text 漏了不印的 ♭9、use-symbols 的 -7 配 minor、maj7 配 dominant＋♭9）名字按 kind、各计 1',
        J(r2));
    }

    /* ================= I1 持续变拍（JP3） ================= */
    if (want('I1')) {
      const src = FX('fn_meter_run.musicxml');
      const r = await EV(pg, xml => {
        const im = importMusicXML(xml); if (!im.song) return { err: im.error };
        const o = { m: im.song.measures.map(m => (m.beats || '-') + '/' + (m.unit || '-') + (m.irr ? ' irr' : '')).join(' | '), head: im.song.beats + '/' + im.song.unit, other: im.skip.other };
        loadSong(im.song); render();
        o.be = (typeof beatErrors === 'function') ? JSON.stringify(beatErrors()) : '[]';
        o.mm = song.measures.map((_, mi) => { const t = meaMeter(mi); return t.beats + '/' + t.unit; }).join(' ');
        o.x = exportMusicXML(song);
        return o; }, src);
      const ok1 = !r.err && r.m === '-/- | 3/4 | 3/4 | 3/4 | 6/8 | 6/8 | -/- | -/- irr' && r.head === '4/4' && r.other === 0 && r.be === '[]' && r.mm === '4/4 3/4 3/4 3/4 6/8 6/8 4/4 4/4';
      const BARS = [[1, 4], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 4], [8, 4]];
      const ms = m21(src), mx = r.err ? { err: r.err } : m21(r.x);
      const okM = !r.err && extOk(ms, d => J(d.bars) === J(BARS)) && extOk(mx, d => J(d.bars) === J(BARS));
      T(ok1 && okM, 'I1 持续变拍：3/4 持续 3 小节、6/8 持续 2 小节逐小节写拍号（回到谱首 4/4 不写）、只有真正不完整的第 8 小节标 irr、beatErrors 空；再导出 music21 每小节拍长＝源谱 [4,3,3,3,3,3,4,4]',
        J({ m: r.m, head: r.head, mm: r.mm, be: r.be, other: r.other, m21src: ms.skip || ms.err || J(ms.bars), m21x: mx.skip || mx.err || J(mx.bars), err: r.err }));
    }

    /* ================= I2 长音中途换和弦（FN5＋FN6） ================= */
    if (want('I2')) {
      const src = FX('fn_harmony_offset.musicxml');
      const r = await EV(pg, ([xml, xp]) => {
        const im = importMusicXML(xml); if (!im.song) return { err: im.error };
        const o = { rows: __rows(im.song), other: im.skip.other };
        loadSong(im.song); render();
        o.x = exportMusicXML(song); o.k = __kinds(o.x).filter(k => /@/.test(k));
        const ip = importMusicXML(xp); if (!ip.song) return { err: ip.error };
        o.prow = __rows(ip.song); o.pby = ip.skip.otherBy; o.ptxt = skipText(ip.skip);
        /* 自家数据（新建谱里的拍位和弦 + N.C.）导出：harmony 数＝数据里的和弦数 */
        const s = createSong('guitar', { title: 'I2', key: 'C', beats: 4, unit: 4, nMea: 2, nTab: 0, nVox: 1, lyr: 0 });
        s.measures[0].voxes[0] = [__V(1, 1, { chord: 'C', chords: [{ q: 1, chord: 'Am' }, { q: 2, chord: 'F' }, { q: 3, chord: 'G7' }] })];
        s.measures[1].voxes[0] = [__V(5, 2, { chord: 'N.C.', chords: [{ q: 1, chord: 'C' }] }), __V(0, 2, { chord: 'G', chords: [{ q: 1, chord: 'C' }] })];
        loadSong(s); o.nx = exportMusicXML(song);
        return o; }, [src, FX('fn_harmony_place.musicxml')]);
      const ok1 = !r.err && r.rows === 'C[2:G7]|F[1:G] Am|C[1:F/A,3:G7]|Dm[2:Em]|C[2:G]' && r.other === 0
        && J(r.k) === J(['dominant[7]@192', 'major[]@96', 'major[]@96', 'dominant[7]@288', 'minor[m]@192', 'major[]@192']);
      const ok2 = !r.err && r.prow === 'C[1:G] Dm|F|-|C -[1:Dm] -' && J(r.pby) === J({ '和弦拍位': 4 }) && /和弦拍位 4/.test(r.ptxt);
      const sig = d => d.cs.map(c => c.m + '@' + c.off + ':' + J(c.pcs));
      const ms = m21(src), mx = r.err ? { err: r.err } : m21(r.x), mn = r.err ? { err: r.err } : m21(r.nx);
      const okM = !r.err && extOk(ms, d => d.cs.length === 12) && extOk(mx, d => ms.skip || J(sig(d)) === J(sig(ms)))
        && extOk(mn, d => d.cs.length === 8 && d.cs.filter(c => c.nc).length === 1 && J(d.cs.map(c => c.m + '@' + c.off)) === J(['1@0', '1@1', '1@2', '1@3', '2@0', '2@1', '2@2', '2@3']));
      const xs = r.err ? { err: r.err } : xsd(r.x), xn = r.err ? { err: r.err } : xsd(r.nx);
      T(ok1 && ok2 && okM && lintOk(xs) && lintOk(xn), 'I2 长音中途换和弦：<offset> 换算拍位落 col.chords{q}（同一音前三个和弦、负 offset、全休止上）、skip 0；导出每个拍位和弦写带 <offset> 的 harmony（q×96）、过 XSD；music21 读出的（小节, 拍位, 音级）12 个与源谱逐个相等，自家拍位和弦＋N.C. 8 个全读到；落不准的挪拍 2 / 同位覆盖 1 / 小节末丢 1 计「和弦拍位」4',
        J({ rows: r.rows, other: r.other, k: r.k, prow: r.prow, pby: r.pby, ptxt: r.ptxt, m21src: ms.skip || ms.err || sig(ms), m21x: mx.skip || mx.err || sig(mx), m21n: mn.skip || mn.err || (mn.cs || []).map(c => c.m + '@' + c.off), xsd: [xs.skip || xs.err, xn.skip || xn.err], err: r.err }));
      /* I2③ v70.8.1 审核修（验收 F4）：落不准的和弦挪到下一个落点（计 1）后又被同一落点的和弦覆盖——同一个和弦只计一次（修前计 2） */
      const dc = await EV(pg, () => { const x = '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>M</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
        + '<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony><harmony><root><root-step>F</root-step></root><kind>dominant</kind><degree><degree-value>9</degree-value><degree-alter>1</degree-alter><degree-type>add</degree-type></degree><offset>3</offset></harmony>'
        + '<harmony><root><root-step>G</root-step></root><kind>major</kind><offset>4</offset></harmony><note><pitch><step>C</step><octave>5</octave></pitch><duration>8</duration><voice>1</voice><type>whole</type></note></measure></part></score-partwise>';
        const im = importMusicXML(x); return im.song ? { rows: __rows(im.song), by: im.skip.otherBy } : { err: im.error }; });
      T(!dc.err && dc.rows === 'C[2:G]' && J(dc.by) === J({ '和弦拍位': 1 }),
        'I2③ 全音符起拍后 1.5 拍的 F7♯9 挪到第 3 拍（计「和弦拍位」1）、又被第 3 拍的 G 覆盖：只计 1（修前计 2）', J(dc));
      /* I2② v70.8.1 审核修（engrave F1）：拍位和弦（col.chords {q}）在排版里有刚杆——二分音符每拍换和弦（fn_harmony_beats.musicxml，32 个框）导入后，
         五线谱 / 简谱（870 / 600 宽）框与框不相叠；弹唱谱（六线谱＋简谱旋律，和弦图随行）拍位和弦画成指法图也不相叠。修前 measureLayout 只给列头和弦留宽 */
      const rq = await EV(pg, xml => {
        const NS = 'http://www.w3.org/2000/svg';
        const boxes = (s, w, inl) => { const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-30000px;top:0;width:4000px'; const svg = document.createElementNS(NS, 'svg'); host.appendChild(svg); document.body.appendChild(host);
          try { renderOffscreen({ song: s, target: svg, pageW: w, crop: true });
            return [...svg.querySelectorAll('[data-vchord]')].map(g => { const el = inl ? g : (g.querySelector('rect') || g), b = el.getBBox(), m = svg.getScreenCTM().inverse().multiply(el.getScreenCTM());
              const P = (x, y) => { const q = svg.createSVGPoint(); q.x = x; q.y = y; return q.matrixTransform(m); }, a = P(b.x, b.y), c = P(b.x + b.width, b.y + b.height);
              return [Math.min(a.x, c.x), Math.min(a.y, c.y), Math.max(a.x, c.x), Math.max(a.y, c.y)]; }); }
          finally { host.remove(); } };
        const hits = B => { let n = 0; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.3 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.3) n++; } return n; };
        const im = importMusicXML(xml); if (!im.song) return { err: im.error };
        const o = { other: im.skip.other, q: im.song.measures.reduce((a, m) => a + (m.voxes[0] || []).reduce((b, c) => b + (c.chords || []).length, 0), 0) };
        for (const nt of ['staff', 'jianpu']) for (const w of [870, 600]) { const s = JSON.parse(JSON.stringify(im.song)); s.voxNotations = [nt]; const B = boxes(migrate(s), w); o[nt + w] = B.length + '/' + hits(B); }
        const g = createSong('guitar', { title: 'I2②', key: 'C', beats: 4, unit: 4, nMea: 4, nTab: 1, nVox: 1, lyr: 0 }), P2 = [['C', 'G/B'], ['Am', 'Em/G'], ['F', 'C/E'], ['Dm7', 'G7']];
        g.measures.forEach((m, mi) => { m.voxes[0] = [__V(3, 2, { chord: P2[mi][0], chords: [{ q: 1, chord: P2[mi][1] }] }), __V(1, 2, { chord: P2[mi][1], chords: [{ q: 1, chord: P2[mi][0] }] })]; });
        const B2 = boxes(migrate(g), 870, true); o.diag = B2.length + '/' + hits(B2);
        return o; }, FX('fn_harmony_beats.musicxml'));
      T(!rq.err && rq.other === 0 && rq.q === 16 && ['staff870', 'staff600', 'jianpu870', 'jianpu600'].every(k => rq[k] === '32/0') && rq.diag === '16/0',
        'I2② 拍位和弦有刚杆：二分音符每拍换和弦（fn_harmony_beats，16 个拍位和弦）导入后五线谱 / 简谱 870 / 600 宽 32 个框两两不相叠；弹唱谱和弦图随行时拍位指法图不相叠（修前框 4–7 处、图 4 处相叠）', J(rq));
    }
  }
};
