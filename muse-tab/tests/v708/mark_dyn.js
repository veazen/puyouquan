'use strict';
/* tv_v708mark · dyn 段（记谱字段组 A：T7 / N5 第二力度 / 表情、L1 力度「同一时段」；规格 §1.5 / §2.3 / §2.4 / §4.1）。
   D1  dynPut 四类表＋顺序规整（'<' 后点 f → dyn=f / dyn2='<'，To 随移）；清除删四个键；新外壳（flowOn）
   D2  导入 fixtures/notation/st_dyn_multi.musicxml（含源谱先发夹后力度）：发夹同列、lossy.tdyn / lossy.wedge 归 0、虚线不再计数；v708/dyn_third：第三个 / 同类进标注计数、单音发夹同列
   D3  剥 dyn2 / dyn2To 后与 v70.7 导入的差异＝v70.7 报告点名处（D-9；v70.7 参照冻结在下面 D3REF，由 bbd10c8 页面实跑得出；单音发夹 dyn_third m3 单列）
   D4  播放 / MIDI 同一时刻按类别序（d 先）处理，h 类按 To 走渐变（槽位反写的数据与规整后的逐字节相同）
   D5  导出两条 <direction>（同 offset、d 先）往返相等
   D6  dyn2To 越界 / 指自己 / 指到前面 / 层上指到不存在的列：画 / 播 / 导出都按单音记号，导出无孤立 wedge start，数据不改（fixtures/v708/dyn_bad_to.json）
   D7  旧外壳（?shell=classic）：异类覆盖 dyn 后 dynNorm；没有 dyn2 的列与 v70.7 写法逐字节相同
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
  seg: 'mark_dyn', owner: '记谱字段组', ids: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'L1'], midiNotes,
  run: async ctx => {
    const { T, want, open, EV, J, FXN, FX708 } = ctx;
    if (!['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'L1'].some(want) && !want('D7')) return;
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
        return { fl: flowOn(), rows: [
          pt({}, 'f'), pt({ dyn: 'f' }, 'p'), pt({ dyn: 'f' }, '<', { to: { mi: 0, ci: 3 } }), pt({ dyn: '<', dynTo: { mi: 0, ci: 3 } }, 'f'),
          pt({ dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 3 } }, 'dolce'), pt({ dyn: 'dolce' }, 'rit.'), pt({ dyn: 'f', dyn2: 'dolce' }, 'mp'),
          pt({ dyn: 'cresc.', dynTo: { mi: 1, ci: 0 } }, 'p'), pt({ dyn: 'f', dyn2: '>', dyn2To: { mi: 0, ci: 2 } }, ''), pt({ dyn: 'f', dynTo: { mi: 2, ci: 0 } }, '<')] }; });
      const E = ['{"dyn":"f"}', '{"dyn":"p"}', '{"dyn":"f","dyn2":"<","dyn2To":{"mi":0,"ci":3}}', '{"dyn":"f","dyn2":"<","dyn2To":{"mi":0,"ci":3}}',
        '{"dyn":"f","dyn2":"dolce"}', '{"dyn":"dolce","dyn2":"rit."}', '{"dyn":"mp","dyn2":"dolce"}', '{"dyn":"p","dyn2":"cresc.","dyn2To":{"mi":1,"ci":0}}', '{}', '{"dyn":"f","dynTo":{"mi":2,"ci":0},"dyn2":"<"}'];   /* 末例：写 dyn2 不碰 dyn 那一槽（残留的 dynTo 原样） */
      T(r && r.fl && J(r.rows) === J(E), 'D1 dynPut 四类表＋顺序规整（新外壳）：空→dyn、同类替换、异类进 dyn2、已有 < 再点 f → dyn=f / dyn2=< 且终点随移、清除删四个键', J(r));
    }
    if (want('D2')) {
      const xs = [rd(path.join(FXN, 'st_dyn_multi.musicxml')), rd(path.join(FX708, 'dyn_third.musicxml'))];
      const r = await EV(P.pg, xs => xs.map(x => { const im = importMusicXML(x);
        return { lossy: im.lossy, other: im.skip.other, warn: im.warn || '', cols: im.song.measures.map(m => m.voxes[0].map(c => { const o = {}; ['dyn', 'dynTo', 'dyn2', 'dyn2To', 'anno'].forEach(k => { if (c[k] != null) o[k] = c[k]; }); return o; })) }; }), xs);
      const a = r[0], b = r[1], C = (x, mi, ci) => J(x.cols[mi][ci]);
      const okA = C(a, 0, 0) === '{"dyn":"f","dyn2":"<","dyn2To":{"mi":0,"ci":2}}' && C(a, 0, 1) === '{}' && C(a, 1, 0) === '{"dyn":"p","dyn2":">","dyn2To":{"mi":1,"ci":2}}'
        && C(a, 2, 0) === '{"dyn":"mp","dyn2":"dolce"}' && C(a, 3, 0) === '{"dyn":"pp","dyn2":"espress."}' && C(a, 4, 0) === '{"dyn":"mf","dyn2":"cresc.","dyn2To":{"mi":5,"ci":0}}'
        && C(a, 6, 0) === '{"dyn":"f","dyn2":"rit."}' && C(a, 7, 2) === '{"dyn":"<","dynTo":{"mi":7,"ci":3}}' && C(a, 8, 0) === '{"dyn":"sfz","dyn2":">","dyn2To":{"mi":8,"ci":1}}'
        && a.lossy.tdyn === 0 && a.lossy.wedge === 0 && a.other === 0 && !/文字标注|后移/.test(a.warn);
      const okB = C(b, 0, 0) === '{"dyn":"f","dyn2":"<","dyn2To":{"mi":0,"ci":1},"anno":"dolce"}' && C(b, 1, 0) === '{"dyn":"dolce","anno":"espress."}' && C(b, 2, 0) === '{"dyn":"p","dyn2":"<"}' && C(b, 2, 1) === '{}'
        && b.lossy.tdyn === 2 && b.lossy.wedge === 0 && /同一音上同类重复或第三个起的力度 \/ 表情 2 处改为文字标注/.test(b.warn);
      T(okA && okB, 'D2 导入：两两组合（先力度 / 先发夹 / 先文字）同列进 dyn / dyn2、发夹与虚线终点写到 h 槽、lossy.tdyn = wedge = 0、虚线不计数；第三个 / 同类第二个进标注计数、单音发夹同列', J(r));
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
      const Q = await open('shell=classic');
      const r = await EV(Q.pg, () => {
        const old = (c, d) => { const x = JSON.parse(JSON.stringify(c)); if (d) { x.dyn = d; delete x.dynTo; } else { delete x.dyn; delete x.dynTo; } return JSON.stringify(x); };
        const put = (c, d) => { const x = JSON.parse(JSON.stringify(c)); dynPut(x, d); return JSON.stringify(x); };
        const C = [{}, { dyn: 'f' }, { dyn: '<', dynTo: { mi: 0, ci: 2 } }, { dyn: 'dolce' }, { dyn: 'p', anno: 'x' }], D = ['f', 'p', '<', '>', 'cresc.', 'dolce', 'rit.', ''];
        const zero = C.every(c => D.every(d => put(c, d) === old(c, d)));
        return { fl: flowOn(), zero, a: put({ dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 3 } }, '>'), b: put({ dyn: 'f', dyn2: 'dolce' }, 'p'), c: put({ dyn: 'f', dyn2: 'dolce' }, 'espress.'), d: put({ dyn: 'f', dyn2: '<' }, 'dolce') }; });
      T(r && r.fl === false && r.zero && r.a === '{"dyn":">"}' && r.b === '{"dyn":"p","dyn2":"dolce"}' && r.c === '{"dyn":"espress."}' && r.d === '{"dyn":"dolce","dyn2":"<"}',
        'D7 旧外壳：没有 dyn2 的列 dynApplyTo 写法与 v70.7 逐字节相同；异类照旧覆盖 dyn，覆盖后 dynNorm（与 dyn2 同类删 dyn2、非 d 覆盖而 dyn2 是 d 时对调）', J(r));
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
