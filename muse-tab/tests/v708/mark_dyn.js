'use strict';
/* tv_v708mark · dyn 段（记谱字段组 A：T7 / N5 第二力度 / 表情、L1 力度「同一时段」；规格 §1.5 / §2.3 / §2.4 / §4.1）。
   D1  dynPut 四类表＋顺序规整（审核修 C1-M1 A 案：首槽 h ＞ d ＞ 其余——f 后拉 '<' 范围 → dyn='<'＋dynTo、dyn2=f；两槽都占时异类替换非力度那一槽）；清除删四个键；新外壳（flowNx）
   D2  导入 fixtures/notation/st_dyn_multi.musicxml（含源谱先发夹后力度）：发夹同列、lossy.tdyn / lossy.wedge 归 0、虚线不再计数；v708/dyn_third：第三个 / 同类进标注计数、单音发夹同列
   D3  剥 dyn2 / dyn2To 后与 v70.7 导入的差异＝v70.7 报告点名处（D-9；v70.7 参照冻结在下面 D3REF，由 bbd10c8 页面实跑得出；单音发夹 dyn_third m3 单列）
   D4  播放 / MIDI 同一时刻按类别序（d 先）处理，h 类按 To 走渐变（槽位反写的数据与规整后的逐字节相同）
   D5  导出两条 <direction>（同 offset、d 先）往返相等
   D6  dyn2To 越界 / 指自己 / 指到前面 / 层上指到不存在的列：画 / 播 / 导出都按单音记号，导出无孤立 wedge start，数据不改（fixtures/v708/dyn_bad_to.json）
   D7  旧外壳（?shell=classic）与 ?next=0（审核修 accept F3）：异类覆盖 dyn 后 dynNorm、与 dyn2 同类时替换 dyn2（审核修 C1-M1）；没有 dyn2 的列与 v70.7 写法逐字节相同
   D8  审核修 engrave F1：第三方写法「f＋espressivo」「mp＋dolce」「mf＋rit.」紧跟下一拍力度（fixtures/v708/dyn_expr_next.musicxml，四分与八分）——五线谱与简谱行都
       没有力度行同行横向相叠（geom_census C26 / 简谱 J 段同口径 0 处）；越过的第二个文字改画到谱表上方（data-dyn2up，在谱表顶线以上），后面没有力度的照接排
   D8b 审核修第 2 轮 F1R：下一拍不是力度字（fixtures/v708/dyn_expr_next_h.musicxml，八分，870 / 600 两种版宽）——文字渐变 cresc. / dim.（五线谱与简谱都改画上方）、
       简谱行的范围 / 单音发夹（楔形起点算左缘）、同音还有第三个词进标注（简谱行与标注并成「dolce legato」一条，五线谱同族 anno 逐个让）：力度行文字 × 文字 / 发夹 / 标注 0 处
   L1  宿主第 1 拍 f、层第 2 拍 p：f 在上、p 在下；同起拍同值省略层的；宿主改力度、层沿用仍分置（fixtures/v708/dyn_l1.json）；V708.l1 置 0 回到规则 9
   接口：dynsOf(col, at)（力度先；dyn2To 用时校验）、dynPut(col, v, {to})、dynNorm / dynCat、dynGlyphSVG（字形归版面组 DYN_PRE）、vlDynSplit(宿主行)。 */
const fs = require('fs'), path = require('path');
/* v70.7（bbd10c8）导入 st_dyn_multi.musicxml 的力度摘要（每小节各列 dyn|dynTo|anno），lossy tdyn 4（m3 m4 m5 m7）、wedge 3（m1 m2 m9） */
const D3REF = ['f|| <|0.2| || ||', 'p|| >|1.2| || ||', 'mp||dolce ||', 'pp||espress. ||', 'mf||cresc. || || ||', '|| ||', 'f||rit. ||', 'p|| || <|7.3| ||', 'sfz|| >||'];
const D3NAMED = [0, 1, 2, 3, 4, 6, 8];
/* 最小 MIDI 解析：各轨 note-on（力度 >0）{t 绝对 tick, k 音高, v 力度, d 时长 tick} */
function midiNotes(bytes) {
  const b = Uint8Array.from(bytes), out = []; let p = 14;
  const vlq = () => { let v = 0, c; do { c = b[p++]; v = (v << 7) | (c & 0x7f); } while (c & 0x80); return v; };
  while (p < b.length) {
    const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]), len = (b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]; p += 8;
    const end = p + len, tr = [], open = {}; let t = 0, rs = 0;
    if (id === 'MTrk') while (p < end) {
      t += vlq(); let st = b[p];
      if (st & 0x80) p++; else st = rs;
      if (st === 0xff) { p++; const l = vlq(); p += l; continue; }
      if (st === 0xf0 || st === 0xf7) { const l = vlq(); p += l; continue; }
      rs = st; const hi = st & 0xf0, d1 = b[p++], d2 = (hi === 0xc0 || hi === 0xd0) ? 0 : b[p++];
      if (hi === 0x90 && d2 > 0) { const n = { t, k: d1, v: d2, d: null }; tr.push(n); (open[d1] = open[d1] || []).push(n); }
      else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) { const q = open[d1]; if (q && q.length) { const n = q.shift(); n.d = t - n.t; } }
    }
    p = end; out.push(tr);
  }
  return out;
}
module.exports = {
  seg: 'mark_dyn', owner: '记谱字段组', ids: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D8b', 'L1'], midiNotes,
  run: async ctx => {
    const { T, want, open, EV, J, FXN, FX708 } = ctx;
    if (!['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D8', 'D8b', 'L1'].some(want) && !want('D7')) return;
    const rd = f => fs.readFileSync(f, 'utf8');
    const P = await open('x=1');
    /* 页内小工具：载入一份谱（新外壳）、离屏渲染、导入摘要 */
    await EV(P.pg, () => {
      window.__ld8 = s => { undoStack.length = 0; redoStack.length = 0; loadSong(JSON.parse(JSON.stringify(s))); sel = { mi: 0, row: 'vox', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; noteSel = []; render(); };
      window.__off8 = (s, w) => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); window.__pyqGeom = true;
        try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, paperW: w || 870, crop: true }); return svg.innerHTML; } finally { window.__pyqGeom = false; svg.remove(); } };
      window.__dg8 = s => s.measures.map(m => m.voxes[0].map(c => [c.dyn || '', c.dynTo ? c.dynTo.mi + '.' + c.dynTo.ci : '', c.anno || ''].join('|')).join(' '));
    });
    if (want('D1')) {
      const r = await EV(P.pg, () => {
        const pt = (c, v, o) => { const x = JSON.parse(JSON.stringify(c)); dynPut(x, v, o); return JSON.stringify(x); };
        const A = { dyn: '<', dynTo: { mi: 0, ci: 3 }, dyn2: 'f' };   /* A 案规整后的「f＋<」 */
        return { fl: flowNx(), rows: [
          pt({}, 'f'), pt({ dyn: 'f' }, 'p'), pt({ dyn: 'f' }, '<', { to: { mi: 0, ci: 3 } }), pt({ dyn: '<', dynTo: { mi: 0, ci: 3 } }, 'f'),
          pt({ dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 3 } }, 'dolce'), pt({ dyn: 'dolce' }, 'rit.'), pt({ dyn: 'f', dyn2: 'dolce' }, 'mp'),
          pt({ dyn: 'cresc.', dynTo: { mi: 1, ci: 0 } }, 'p'), pt({ dyn: 'f', dyn2: '>', dyn2To: { mi: 0, ci: 2 } }, ''), pt({ dyn: 'f', dynTo: { mi: 2, ci: 0 } }, '<'),
          pt(A, 'p'), pt(A, 'dolce'), pt(A, '>', { to: { mi: 1, ci: 0 } }), pt({ dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 3 } }, 'mp')] }; });
      const E = ['{"dyn":"f"}', '{"dyn":"p"}', '{"dyn":"<","dynTo":{"mi":0,"ci":3},"dyn2":"f"}', '{"dyn":"<","dynTo":{"mi":0,"ci":3},"dyn2":"f"}',
        '{"dyn":"f","dyn2":"dolce"}', '{"dyn":"dolce","dyn2":"rit."}', '{"dyn":"mp","dyn2":"dolce"}', '{"dyn":"cresc.","dynTo":{"mi":1,"ci":0},"dyn2":"p"}', '{}', '{"dyn":"<","dyn2":"f"}',
        '{"dyn":"<","dynTo":{"mi":0,"ci":3},"dyn2":"p"}', '{"dyn":"f","dyn2":"dolce"}', '{"dyn":">","dynTo":{"mi":1,"ci":0},"dyn2":"f"}', '{"dyn":"<","dynTo":{"mi":0,"ci":3},"dyn2":"mp"}'];
      /* 第 10 例：f 上的残留 dynTo（非 h 类的终点）对调时当孤儿删；末四例：A 案规整后再写——同类替换所在槽（p 换 f、> 换 < 连终点）、第三类替换非力度那一槽（dolce 换 <）、早期 d 先的写法照样规整 */
      T(r && r.fl && J(r.rows) === J(E), 'D1 dynPut 四类表＋顺序规整（新外壳；A 案）：空→dyn、同类替换所在槽、异类进 dyn2、f 后拉 < → dyn=< 带终点 / dyn2=f、两槽都占时替换非力度槽、清除删四个键', J(r));
    }
    if (want('D2')) {
      const xs = [rd(path.join(FXN, 'st_dyn_multi.musicxml')), rd(path.join(FX708, 'dyn_third.musicxml'))];
      const r = await EV(P.pg, xs => xs.map(x => { const im = importMusicXML(x);
        return { lossy: im.lossy, other: im.skip.other, warn: im.warn || '', cols: im.song.measures.map(m => m.voxes[0].map(c => { const o = {}; ['dyn', 'dynTo', 'dyn2', 'dyn2To', 'anno'].forEach(k => { if (c[k] != null) o[k] = c[k]; }); return o; })) }; }), xs);
      const a = r[0], b = r[1], C = (x, mi, ci) => J(x.cols[mi][ci]);
      const okA = C(a, 0, 0) === '{"dyn":"<","dynTo":{"mi":0,"ci":2},"dyn2":"f"}' && C(a, 0, 1) === '{}' && C(a, 1, 0) === '{"dyn":">","dynTo":{"mi":1,"ci":2},"dyn2":"p"}'
        && C(a, 2, 0) === '{"dyn":"mp","dyn2":"dolce"}' && C(a, 3, 0) === '{"dyn":"pp","dyn2":"espress."}' && C(a, 4, 0) === '{"dyn":"cresc.","dynTo":{"mi":5,"ci":0},"dyn2":"mf"}'
        && C(a, 6, 0) === '{"dyn":"f","dyn2":"rit."}' && C(a, 7, 2) === '{"dyn":"<","dynTo":{"mi":7,"ci":3}}' && C(a, 8, 0) === '{"dyn":">","dynTo":{"mi":8,"ci":1},"dyn2":"sfz"}'
        && a.lossy.tdyn === 0 && a.lossy.wedge === 0 && a.other === 0 && !/文字标注|后移/.test(a.warn);
      const okB = C(b, 0, 0) === '{"dyn":"<","dynTo":{"mi":0,"ci":1},"dyn2":"f","anno":"dolce"}' && C(b, 1, 0) === '{"dyn":"dolce","anno":"espress."}' && C(b, 2, 0) === '{"dyn":"<","dyn2":"p"}' && C(b, 2, 1) === '{}'
        && b.lossy.tdyn === 2 && b.lossy.wedge === 0 && /同一音上同类重复或第三个起的力度 \/ 表情 2 处改为文字标注/.test(b.warn);
      T(okA && okB, 'D2 导入：两两组合（先力度 / 先发夹 / 先文字）同列进 dyn / dyn2、发夹 / 渐变带终点进首槽 dyn / dynTo（A 案）、lossy.tdyn = wedge = 0、虚线不计数；第三个 / 同类第二个进标注计数、单音发夹同列', J(r));
    }
    if (want('D3')) {
      const x = rd(path.join(FXN, 'st_dyn_multi.musicxml'));
      const r = await EV(P.pg, x => { const s = importMusicXML(x).song; s.measures.forEach(m => m.voxes[0].forEach(c => { delete c.dyn2; delete c.dyn2To; })); return __dg8(s); }, x);
      const diff = (r || []).map((d, i) => d !== D3REF[i] ? i : -1).filter(i => i >= 0);
      T(J(diff) === J(D3NAMED), 'D3 剥掉 dyn2 / dyn2To 后与 v70.7 导入的差异恰在 v70.7 报告点名的小节（lossy.tdyn m3 m4 m5 m7、wedge m1 m2 m9），其余小节逐字节相同；单音发夹（dyn_third m3）v70.7 未点名，见 D2', J({ diff, r }));
    }
    if (want('D4')) {
      const r = await EV(P.pg, () => {
        const V = (deg, o) => Object.assign({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
        const S = c0 => ({ v: 3, title: 'd4', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0,
          measures: [{ tabs: [], voxes: [[V(1, { dyn: 'p' }), V(2), V(3), V(4)]] }, { tabs: [], voxes: [[V(5, c0), V(6), V(7), V(1, { oct: 1 })]] }, { tabs: [], voxes: [[V(1, { dur: 1 })]] }] });
        const mid = s => Array.from(exportMIDI(JSON.parse(JSON.stringify(s))).bytes);
        const norm = mid(S({ dyn: 'f', dyn2: '<', dyn2To: { mi: 1, ci: 3 } })), rev = mid(S({ dyn: '<', dynTo: { mi: 1, ci: 3 }, dyn2: 'f' })), only = mid(S({ dyn: 'f' }));
        /* 播放：同一份谱记录 playInst 的增益 */
        const gains = s => { const rec = [], o = window.playInst; window.playInst = (k, c, b2, f, w, ring, g) => rec.push([b2, g]);
          try { __ld8(s); sel.mi = 0; sel.ci = 0; play(); const Q = audio.schedQ; if (Q) Q.q.slice(Q.i).forEach(ev => { if (ev.k === 'playInst') rec.push([ev.a[2], ev.a[6]]); }); }
          finally { stopPlay(); window.playInst = o; }
          return rec.sort((a, b) => a[0] - b[0]).map(x => +x[1].toFixed(5)); };
        const J = JSON.stringify; return { norm, revSame: J(norm) === J(rev), onlyDiff: J(norm) !== J(only), only, pg: gains(S({ dyn: 'f', dyn2: '<', dyn2To: { mi: 1, ci: 3 } })), pgRev: gains(S({ dyn: '<', dynTo: { mi: 1, ci: 3 }, dyn2: 'f' })), pgOnly: gains(S({ dyn: 'f' })) }; });
      const vel = b => { const tr = module.exports.midiNotes(b).filter(t => t.length); return tr[0].map(n => n.v); };
      const vN = r && !r.err ? vel(r.norm) : [], vO = r && !r.err ? vel(r.only) : [];
      const ramp = vN.length === 9 && vN[4] === vO[4] && vN[5] > vN[4] && vN[6] > vN[5] && vN[7] > vN[6] && vO[5] === vO[4] && vO[7] === vO[4];
      const rt = i => r.pg[i] / r.pgOnly[i];   /* 播放增益含拍点重音（逐拍不同），按「有渐强 / 只有 f」的比值看渐强 */
      const pr = r && r.pg && r.pg.length === 9 && J(r.pg) === J(r.pgRev) && r.pg[4] === r.pgOnly[4] && rt(5) > 1.001 && rt(6) > rt(5) && rt(7) > rt(6) && rt(8) > rt(7);
      T(r && r.revSame && r.onlyDiff && ramp && pr, 'D4 播放 / MIDI 按类别序：f＋<（到本小节末音）起奏 f、逐音渐强；槽位反写（dyn=< / dyn2=f）与规整后逐字节相同；只有 f 时不渐强', J({ vN, vO, pg: r && r.pg, pgOnly: r && r.pgOnly, err: r && r.err }));
    }
    if (want('D5')) {
      const js = rd(path.join(FXN, 'st_dyn_multi.json'));
      const r = await EV(P.pg, j => { const s = migrate(JSON.parse(j)), x = exportMusicXML(s), s2 = importMusicXML(x).song;
        const K = s3 => s3.measures.map(m => m.voxes[0].map(c => J5(c)).join(' ')).join(' | '), J5 = c => [c.dyn || '', c.dynTo ? c.dynTo.mi + '.' + c.dynTo.ci : '', c.dyn2 || '', c.dyn2To ? c.dyn2To.mi + '.' + c.dyn2To.ci : ''].join('/');
        const m1 = (x.match(/<measure number="1"[\s\S]*?<\/measure>/) || [''])[0];
        const pre = m1.slice(0, m1.indexOf('<note')), dirs = (pre.match(/<direction[\s\S]*?<\/direction>/g) || []).map(d => /<dynamics>/.test(d) ? 'd' : /wedge type="crescendo"/.test(d) ? 'w' : 'o');
        return { a: K(s), b: K(s2), dirs: dirs.join(''), wS: (x.match(/<wedge type="(crescendo|diminuendo)"/g) || []).length, wE: (x.match(/<wedge type="stop"/g) || []).length, dS: (x.match(/<dashes type="start"/g) || []).length, dE: (x.match(/<dashes type="stop"/g) || []).length }; }, js);
      T(r && r.a === r.b && r.dirs.indexOf('dw') >= 0 && r.wS === r.wE && r.dS === r.dE && r.wS >= 3, 'D5 导出：同一音两条 <direction>（力度在前、楔形 start 在后）、wedge / dashes start 与 stop 成对；再导入 dyn / dyn2 / 终点逐项相等', J(r));
    }
    if (want('D6')) {
      const pk = JSON.parse(rd(path.join(FX708, 'dyn_bad_to.json')));
      const r = await EV(P.pg, cases => cases.map(cs => { const s0 = JSON.stringify(cs.song), s = migrate(JSON.parse(s0)), x = exportMusicXML(s), svg = __off8(s);
        const ds = []; s.measures.forEach((m, mi) => m.voxes.forEach((r2, vi) => r2.forEach((c, ci) => { if (c.dyn2) ds.push(dynsOf(c, { s, mi, vi, ci }).map(e => e.v + (e.to ? '@' + e.to.mi + '.' + e.to.ci : '')).join('+')); })));
        const wS = (x.match(/<wedge type="(crescendo|diminuendo)"/g) || []).length, wE = (x.match(/<wedge type="stop"/g) || []).length;
        let mid = 'ok'; try { exportMIDI(JSON.parse(s0)); } catch (e) { mid = String(e); }
        return { id: cs.id, ds, wS, wE, same: JSON.stringify(migrate(JSON.parse(s0))) === JSON.stringify(s), svg: svg.length > 0, mid }; }), pk.cases);
      const ok = Array.isArray(r) && r.length >= 4 && r.every(x => x.ds.length && x.ds.every(d => !/@/.test(d.split('+')[1] || '')) && x.wS === x.wE && x.same && x.svg && x.mid === 'ok');
      T(ok, 'D6 dyn2To 越界 / 指自己 / 指到前面 / 层上指不存在的列：dynsOf 按单音（无终点）、导出 wedge start 与 stop 成对（无孤立 start）、画 / MIDI 不出错、数据不改', J(r));
    }
    if (want('D7')) {
      /* 旧外壳与 ?next=0 各跑一遍（审核修 accept F3：dynPut 的叠加只在 flowNx，?next=0 与 v70.7 同为覆盖） */
      const D7E = { a: '{"dyn":">","dyn2":"f"}', b: '{"dyn":"p","dyn2":"dolce"}', c: '{"dyn":"f","dyn2":"espress."}', d: '{"dyn":"<","dyn2":"dolce"}', e: '{"dyn":"<","dynTo":{"mi":0,"ci":3},"dyn2":"p"}', f: '{"dyn":"f","dyn2":"dolce"}' };
      const rs = [];
      for (const q of ['shell=classic', 'next=0']) {
        const Q = await open(q);
        rs.push(await EV(Q.pg, () => {
          const old = (c, d) => { const x = JSON.parse(JSON.stringify(c)); if (d) { x.dyn = d; delete x.dynTo; } else { delete x.dyn; delete x.dynTo; } return JSON.stringify(x); };
          const put = (c, d) => { const x = JSON.parse(JSON.stringify(c)); dynPut(x, d); return JSON.stringify(x); };
          const C = [{}, { dyn: 'f' }, { dyn: '<', dynTo: { mi: 0, ci: 2 } }, { dyn: 'dolce' }, { dyn: 'p', anno: 'x' }], D = ['f', 'p', '<', '>', 'cresc.', 'dolce', 'rit.', ''];
          const zero = C.every(c => D.every(d => put(c, d) === old(c, d)));
          const A = { dyn: '<', dynTo: { mi: 0, ci: 3 }, dyn2: 'f' };
          return { fl: flowOn(), nx: flowNx(), zero, a: put({ dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 3 } }, '>'), b: put({ dyn: 'f', dyn2: 'dolce' }, 'p'), c: put({ dyn: 'f', dyn2: 'dolce' }, 'espress.'), d: put({ dyn: 'f', dyn2: '<' }, 'dolce'), e: put(A, 'p'), f: put(A, 'dolce') }; }));
      }
      const ok = (r, fl) => r && r.fl === fl && r.nx === false && r.zero && Object.keys(D7E).every(k => r[k] === D7E[k]);
      T(ok(rs[0], false) && ok(rs[1], true),
        'D7 旧外壳与 ?next=0：没有 dyn2 的列 dynApplyTo 写法与 v70.7 逐字节相同；异类照旧覆盖 dyn，与 dyn2 同类时替换 dyn2（A 案：f＋< 上点 p 只换 f、发夹与终点留着），覆盖后 dynNorm', J(rs));
    }
    /* D8 / D8b 公用口径（审核修第 2 轮 F1R 放宽）：力度行文字（力度字 / 表情词 / 速度术语 / cresc. 文字）与力度行文字、发夹、标注两两相叠都算（五线谱 C26 / C07、简谱 J 段） */
    const u8 = c => String(c).replace(/^[JT]\//, '').replace(/\/v$/, '');
    const DT8 = c => ['dyn', 'expr', 'tempo', 'dtext'].includes(u8(c)), DX8 = c => DT8(c) || ['hairpin', 'anno'].includes(u8(c));
    const over = R => Object.entries(R.cats).filter(([k]) => { const [a, b] = k.split('×'); return (DT8(a) && DX8(b)) || (DX8(a) && DT8(b)); }).map(([k, o]) => k + ' ' + o.n + '：' + o.ex.slice(0, 2).join(' ／ '));
    const upOf = ss => EV(P.pg, ([L, w]) => L.map(x => { const sv = __off8(x, w), d = document.createElement('div'); d.innerHTML = '<svg>' + sv + '</svg>';
      const ts = [...d.querySelectorAll('text[data-dyn2up]')].map(t => t.textContent + '@' + (+t.getAttribute('y')).toFixed(0));
      const sb = [...d.querySelectorAll('rect[data-row="vox"][data-staffb]')].map(r => +r.getAttribute('data-staffb'));
      return { ts, sb }; }), ss);
    if (want('D8')) {
      const GC = require(path.join(ctx.TESTS, 'geom_census.js'));
      const x = rd(path.join(FX708, 'dyn_expr_next.musicxml'));
      const s = await EV(P.pg, x => importMusicXML(x).song, x);
      const jp = JSON.parse(J(s)); delete jp.voxNotations;
      const R = await GC.census(P.pg, [{ name: 'D8·五线谱', song: s }], { pageW: 870, presets: false });
      const RJ = await GC.census(P.pg, [{ name: 'D8·简谱', song: jp }], { pageW: 870, presets: false, jp: true });
      const G = GC.groupCounts(R);
      /* 改画到上方的是哪几个、是否在谱表顶线以上（staff：data-staffb 是底线，顶线＝底线 −4 线距）；简谱行在数字上方 */
      const up = await upOf([[s, jp], 870]);
      const st = up && up[0], jv = up && up[1];
      const stOk = st && J(st.ts.map(t => t.split('@')[0])) === J(['espressivo', 'dolce', 'espress.', 'dolce', 'rit.']) && st.sb.length && st.ts.every(t => +t.split('@')[1] < Math.min(...st.sb) - 4 * 7);
      const jpOk = jv && jv.ts.length >= 3 && jv.ts.every(t => /espress|dolce|rit/.test(t));
      T(!over(R).length && G.C26.n === 0 && !over(RJ).length && stOk && jpOk,
        'D8 力度行同行不横向相叠（五线谱 C26 与简谱行同口径 0 处）：「f＋espressivo / mp＋dolce / mf＋rit.」后一拍有力度时文字改画到谱表上方，后面没有力度的（m3 p＋dolce）照接排',
        J({ st: over(R), jp: over(RJ), C26: G.C26.n, up }));
    }
    if (want('D8b')) {
      const GC = require(path.join(ctx.TESTS, 'geom_census.js'));
      const x = rd(path.join(FX708, 'dyn_expr_next_h.musicxml'));
      const s = await EV(P.pg, x => importMusicXML(x).song, x);
      const jp = JSON.parse(J(s)); delete jp.voxNotations;
      const res = [];
      for (const W of [870, 600]) {
        const R = await GC.census(P.pg, [{ name: 'D8b·五线谱·' + W, song: s }], { pageW: W, presets: false });
        const RJ = await GC.census(P.pg, [{ name: 'D8b·简谱·' + W, song: jp }], { pageW: W, presets: false, jp: true });
        const up = await upOf([[s, jp], W]);
        res.push({ W, st: over(R), C26: GC.groupCounts(R).C26.n, jp: over(RJ), up });
      }
      /* 870：简谱 m1–m6 的第二个词都上移（m4 与标注并成一条），m7 后面没有记号照接排；五线谱 m1（cresc.）/ m3（dim.）/ m4（下一拍 f）上移且在谱表顶线以上、
         m2 / m5 / m6 下一拍是发夹的照接排（avPlace 把发夹收在字后面）。600：只断言不相叠（换行位置随版宽） */
      const a = res[0], stT = a.up && a.up[0], jpT = a.up && a.up[1];
      const stOk = stT && J(stT.ts.map(t => t.split('@')[0])) === J(['espressivo', 'dolce', 'dolce']) && stT.sb.length && stT.ts.every(t => +t.split('@')[1] < Math.min(...stT.sb) - 4 * 7);
      const jpOk = jpT && J(jpT.ts.map(t => t.split('@')[0])) === J(['espressivo', 'dolce', 'dolce', 'dolce legato', 'espress.', 'dolce']);
      T(res.every(r => !r.st.length && r.C26 === 0 && !r.jp.length) && stOk && jpOk,
        'D8b 下一拍是文字渐变 / 发夹 / 同音第三个词进标注：力度行文字 × 文字 / 发夹 / 标注 0 处（870、600，五线谱与简谱）；cresc. / dim. 前的第二个词改画上方，简谱行发夹起点算左缘、上移的词与同列标注并成一条，后面没有记号的照接排',
        J(res));
    }
    if (want('L1')) {
      const pk = JSON.parse(rd(path.join(FX708, 'dyn_l1.json')));
      const r = await EV(P.pg, cases => { const run = () => cases.map(cs => { const svg = __off8(cs.song);
          const d = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">' + svg + '</svg>', 'image/svg+xml');
          /* 五线谱第一行谱表线（rect / line 不好认）：取谱表顶 y＝该行最上面一条横谱线；力度字形 <g data-dyn> 里第一条 path 的 translate y 当基线 */
          const gs = [...d.querySelectorAll('g[data-dyn]')].map(g => { const p0 = g.querySelector('path'), m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(p0.getAttribute('transform')); return { v: g.getAttribute('data-dyn'), x: +m[1], y: +m[2] }; });
          return { id: cs.id, gs }; });
        const a = run(); const k = V708.l1; V708.l1 = 0; let b; try { b = run(); } finally { V708.l1 = k; } return { a, b }; }, pk.cases);
      /* 判上下：同一份谱里各力度的 y 相互比较（宿主分置到上方的那个明显高于层的）；staffT 以「谱表顶 −6」为基线，谱表下方力度基线 ≥ staffB+16 */
      const pos = (L, v, i) => { const g = L.gs.filter(x => x.v === v)[i || 0]; return g ? g.y : null; };
      const A = r && r.a, B = r && r.b;
      const ok = A && A.length === 3
        && pos(A[0], 'f') != null && pos(A[0], 'p') != null && pos(A[0], 'f') < pos(A[0], 'p') - 30
        && A[1].gs.filter(x => x.v === 'f').length === 1
        && pos(A[2], 'f') < pos(A[2], 'p') - 30 && pos(A[2], 'mf') != null && pos(A[2], 'mf') < pos(A[2], 'p') - 30
        && B && pos(B[0], 'f') != null && Math.abs(pos(B[0], 'f') - pos(B[0], 'p')) < 1;
      T(!!ok, 'L1 力度同一时段：宿主第 1 拍 f、层第 2 拍 p → f 在上、p 在下；同起拍同值只印宿主的；宿主改 mf 而层沿用 p 仍分置；V708.l1 置 0 回到规则 9（L1a 两个都在下方）', J(r));
    }
  }
};
