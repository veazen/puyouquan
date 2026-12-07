'use strict';
/* tv_v708mark · art 段（记谱字段组 A：T8 组合演奏法，含 Below 字形 D-32；规格 §1.6 / §2.5 / §4.1）。
   R1  合法组合表与 articNorm（未知值保留）；刻版次序 artOrder（按组、不按槽位）
   R2  叠放几何（fixtures/notation/st_artic_combo.json）：预组合字形 5 种 × Above / Below；断音楔＋重音 / 顿强手工叠（楔贴符头、外侧隔 0.25 线距）；
       槽位反写照组叠；记号在符头下方用 *Below 字形（V708.artBelow 置 0 回 Above）；简谱外侧记号在内侧之上
   R3  导入 fixtures/notation/st_artic_combo.musicxml：第一个照 ARTIC_PRI、另一组进 artic2、半断奏拆 tenuto＋stacc、同组第二个照旧计数（skip.other 16→2）；
       导出 tenuto＋stacc 写 <detached-legato/>、其余两个元素；再导入逐项相等
   R4  播放 / MIDI 系数相乘（时值 × 时值、力度 × 力度：跳音＋重音＝跳音的时值、重音的力度）
   R5  旧外壳与 ?next=0（审核修 accept F3）点另一组仍替换、点到 artic2 的按钮删 artic2；新外壳（flowNx）点另一组叠加、点同组替换、点已亮删那一槽（删 artic 时 artic2 提上来）
   接口：articNorm(col)、artOrder(col)、artStackSVG、articFac(col)、articToggle（toggleMark 的 artic 分支）。 */
const fs = require('fs'), path = require('path');
module.exports = {
  seg: 'mark_art', owner: '记谱字段组', ids: ['R1', 'R2', 'R3', 'R4', 'R5'],
  run: async ctx => {
    const { T, want, open, EV, J, FXN } = ctx;
    if (!['R1', 'R2', 'R3', 'R4', 'R5'].some(want)) return;
    const rd = f => fs.readFileSync(f, 'utf8');
    const P = await open('x=1');
    if (want('R1')) {
      const r = await EV(P.pg, () => {
        const N = c => JSON.stringify(articNorm(JSON.parse(JSON.stringify(c))));
        return { n: [N({ artic: 'stacc', artic2: 'accent' }), N({ artic: 'marcato', artic2: 'staccatissimo' }), N({ artic: 'tenuto', artic2: 'stacc' }), N({ artic: 'stacc', artic2: 'tenuto' }),
            N({ artic: 'accent', artic2: 'marcato' }), N({ artic: 'stacc', artic2: 'staccatissimo' }), N({ artic2: 'accent' }), N({ artic: 'stacc', artic2: 'zzz' }), N({ artic: 'tenuto' })],
          o: [artOrder({ artic: 'accent', artic2: 'stacc' }), artOrder({ artic: 'tenuto', artic2: 'stacc' }), artOrder({ artic: 'stacc', artic2: 'tenuto' }), artOrder({ artic: 'marcato', artic2: 'tenuto' }),
            artOrder({ artic: 'stacc', artic2: 'zzz' }), artOrder({ artic: 'stacc' })].map(a => a.join('+')) }; });
      const En = ['{"artic":"stacc","artic2":"accent"}', '{"artic":"marcato","artic2":"staccatissimo"}', '{"artic":"tenuto","artic2":"stacc"}', '{"artic":"stacc","artic2":"tenuto"}',
        '{"artic":"accent"}', '{"artic":"stacc"}', '{"artic":"accent"}', '{"artic":"stacc","artic2":"zzz"}', '{"artic":"tenuto"}'];
      const Eo = ['stacc+accent', 'stacc+tenuto', 'stacc+tenuto', 'tenuto+marcato', 'stacc', 'stacc'];
      T(r && J(r.n) === J(En) && J(r.o) === J(Eo), 'R1 合法组合（A＋B 各一、保持跳音）保留，已知同组删 artic2、无 artic 提升、未知值保留；刻版次序按组（A 贴符头、保持跳音点在内）不按槽位', J(r));
    }
    if (want('R2')) {
      const js = rd(path.join(FXN, 'st_artic_combo.json'));
      const r = await EV(P.pg, j => {
        const s0 = migrate(JSON.parse(j));
        const shot = (s, nota) => { const t = JSON.parse(JSON.stringify(s)); if (nota) t.voxNotations = [nota];
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); window.__pyqGeom = true;
          try { renderOffscreen({ song: t, target: svg, paperW: 870, crop: true }); } finally { window.__pyqGeom = false; }
          const nm = {}; Object.keys(SMUFL).forEach(k => { if (/^artic/.test(k)) nm[SMUFL[k].d] = k; });
          const out = {};
          svg.querySelectorAll('[data-g="artic"]').forEach(e => { const k = e.getAttribute('data-gq'), tf = e.getAttribute('transform'), d = e.getAttribute('d');
            let it;
            if (tf) { const m = /translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+)\)/.exec(tf), g = nm[d] || '?', bb = SMUFL[g] ? SMUFL[g].bb : [0, 0, 0, 0], sc = m ? +m[3] : 1, y = m ? +m[2] : 0; it = { g, y0: y + bb[1] * sc, y1: y + bb[3] * sc, a2: e.getAttribute('data-art2') }; }
            else if (e.tagName === 'path') { const ys = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number).filter((_, i) => i % 2); it = { g: 'wedge', y0: Math.min(...ys), y1: Math.max(...ys), a2: e.getAttribute('data-art2') }; }
            else it = { g: e.tagName, y0: +(e.getAttribute('cy') || e.getAttribute('y1') || 0), y1: +(e.getAttribute('cy') || e.getAttribute('y1') || 0) };
            (out[k] = out[k] || []).push(it); });
          const heads = {}; svg.querySelectorAll('[data-g="head"]').forEach(e => { const m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(e.getAttribute('transform') || ''); if (m) heads[e.getAttribute('data-gq')] = +m[2]; });
          svg.remove(); return { out, heads }; };
        const a = shot(s0), k = V708.artBelow; V708.artBelow = 0; let b; try { b = shot(s0); } finally { V708.artBelow = k; }
        const jp = (() => { const t = JSON.parse(JSON.stringify(s0)); t.voxNotations = [undefined]; const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); window.__pyqGeom = true;
          try { renderOffscreen({ song: t, target: svg, paperW: 870, crop: true }); } finally { window.__pyqGeom = false; }
          const o = {}; svg.querySelectorAll('[data-g="artic"]').forEach(e => { const k2 = e.getAttribute('data-gq'); const bx = e.getBoundingClientRect(); (o[k2] = o[k2] || []).push([+bx.top.toFixed(1), +bx.bottom.toFixed(1)]); });   /* 含 transform（字形） */ svg.remove(); return o; })();
        return { a, b, jp };
      }, js);
      const G = (R, mi, ci) => ((R.out['0:' + mi + ':' + ci] || []).map(x => x.g)).join(',');
      const A = r && r.a, B = r && r.b;
      const exp = {
        '0:0': 'articTenutoStaccatoBelow', '0:1': 'articAccentStaccatoBelow', '0:2': 'articMarcatoStaccatoBelow', '0:3': 'articTenutoAccentBelow',
        '1:0': 'articTenutoStaccatoAbove', '1:1': 'articAccentStaccatoAbove', '1:2': 'articMarcatoStaccatoAbove', '1:3': 'articTenutoAccentAbove',
        '2:0': 'articMarcatoTenutoBelow', '2:1': 'wedge,articAccentBelow', '2:2': 'wedge,articMarcatoBelow', '2:3': 'articAccentBelow',
        '3:0': 'articMarcatoTenutoAbove', '3:1': 'wedge,articAccentAbove', '3:2': 'wedge,articMarcatoAbove', '3:3': 'articMarcatoAbove',
        '4:0': 'articMarcatoBelow', '4:1': 'articTenutoBelow', '4:2': 'articAccentStaccatoAbove', '4:3': 'articMarcatoTenutoBelow' };
      const bad = [];
      if (A) Object.keys(exp).forEach(k => { const [mi, ci] = k.split(':').map(Number); if (G(A, mi, ci) !== exp[k]) bad.push(k + '=' + G(A, mi, ci)); });
      /* 手工叠：楔在内（离符头近）、外侧与楔隔 0.25 线距（≈1.9px，取 1.2–3） */
      const stackOk = A && [['2:1', 1], ['2:2', 1], ['3:1', -1], ['3:2', -1]].every(([k, dir]) => { const L = A.out['0:' + k]; if (!L || L.length !== 2) return false;
        const w = L[0], o = L[1], gap = dir > 0 ? o.y0 - w.y1 : w.y0 - o.y1, h = A.heads['0:' + k];
        return gap > 1.2 && gap < 3 && (h == null || (dir > 0 ? w.y0 > h : w.y1 < h)); });
      const one = ['2:3', '3:3', '4:0', '4:1'];   /* 只有一个记号的列不带 data-art2（与 v70.7 写法同形） */
      const a2Ok = A && Object.keys(exp).every(k => { const L = A.out['0:' + k] || []; return L.length && L.every(x => one.indexOf(k) >= 0 ? !x.a2 : !!x.a2); });
      const rb = B && G(B, 4, 0) === 'articMarcatoAbove' && G(B, 4, 1) === 'articTenutoAbove' && G(B, 2, 3) === 'articAccentAbove';
      /* 简谱：两个记号的列，外侧（后画的那个）整体在内侧之上 */
      const jpOk = r && r.jp && ['0:0:0', '0:0:1', '0:2:1', '0:4:2'].every(k => { const L = r.jp[k]; return L && L.length >= 2 && L[L.length - 1][1] <= L[0][0] + 0.5; });
      T(!bad.length && stackOk && a2Ok && rb && jpOk, 'R2 叠放：预组合 5 种 × Above / Below 一个字形、断音楔＋重音 / 顿强手工叠（楔贴符头、外侧隔 0.25 线距）、槽位反写照组叠、单个记号在下方用 *Below（V708.artBelow 置 0 回 Above）、组合元素带 data-art2、简谱外侧在上',
        J({ bad, stackOk, a2Ok, rb, jpOk, b: B && [G(B, 4, 0), G(B, 4, 1), G(B, 2, 3)] }));
    }
    if (want('R3')) {
      const x = rd(path.join(FXN, 'st_artic_combo.musicxml'));
      const r = await EV(P.pg, x => { const im = importMusicXML(x), s = im.song;
        const A = s2 => s2.measures.map(m => m.voxes[0].map(c => (c.artic || '-') + (c.artic2 ? '+' + c.artic2 : '')).join(' ')).join(' | ');
        const x2 = exportMusicXML(s), im2 = importMusicXML(x2);
        return { other: im.skip.other, by: im.skip.otherBy, a: A(s), rt: A(im2.song), dl: (x2.match(/<detached-legato\/>/g) || []).length, other2: im2.skip.other }; }, x);
      const E = 'stacc+accent tenuto+accent stacc+marcato tenuto+marcato | stacc+accent tenuto+accent stacc+marcato tenuto+marcato | tenuto+stacc tenuto+stacc stacc+tenuto staccatissimo+accent | staccatissimo+marcato staccatissimo+marcato accent staccatissimo | marcato accent tenuto marcato';
      T(r && r.a === E && r.other === 2 && J(r.by) === '{"strong-accent":1,"staccato":1}' && r.rt === r.a && r.dl === 2 && r.other2 === 0,
        'R3 导入：A＋B 进 artic＋artic2、半断奏拆成 tenuto＋stacc、保持＋跳两个元素进两槽、同组第二个照旧计数（skip.other 2：strong-accent 1、staccato 1）；导出 tenuto＋stacc 写 <detached-legato/>（2 处）、再导入逐项相等', J(r));
    }
    if (want('R4')) {
      const r = await EV(P.pg, () => {
        const F = c => { const f = articFac(c); return f.st + '/' + f.ac; };
        const V = (deg, o) => Object.assign({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
        const s = { v: 3, title: 'r4', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0,
          measures: [{ tabs: [], voxes: [[V(1, { artic: 'stacc' }), V(2, { artic: 'accent' }), V(3, { artic: 'stacc', artic2: 'accent' }), V(4, { artic: 'accent', artic2: 'stacc' })]] },
            { tabs: [], voxes: [[V(1, { artic: 'staccatissimo' }), V(2, { artic: 'marcato' }), V(3, { artic: 'staccatissimo', artic2: 'marcato' }), V(4, { artic: 'tenuto', artic2: 'stacc' })]] }] };
        return { f: [F({ artic: 'stacc' }), F({ artic: 'accent' }), F({ artic: 'stacc', artic2: 'accent' }), F({ artic: 'staccatissimo', artic2: 'marcato' }), F({ artic: 'tenuto', artic2: 'stacc' }), F({ artic: 'stacc', artic2: 'zzz' }), F({ artic: 'tenuto' })],
          b: Array.from(exportMIDI(s).bytes) }; });
      const tr = r && r.b ? require('./mark_dyn.js').midiNotes(r.b).filter(t => t.length)[0] : [];
      const d = tr.map(n => n.d), v = tr.map(n => n.v);
      const okF = r && J(r.f) === J(['0.5/1', '0/1.2', '0.5/1.2', '0.3/1.3', '0.5/1', '0.5/1', '0/1']);
      const okM = tr.length === 8 && d[2] === d[0] && v[2] === v[1] && d[3] === d[0] && v[3] === v[1] && d[6] === d[4] && v[6] === v[5] && d[7] === d[0];
      T(okF && okM, 'R4 播放 / MIDI 系数相乘：跳音＋重音＝跳音的时值（0.5）＋重音的力度（×1.2），槽位反写同；断音＋顿强＝0.3 / ×1.3；保持跳音按跳音截短；未知 artic2 当没写', J({ f: r && r.f, d, v }));
    }
    if (want('R5')) {
      const prog = async pg => EV(pg, () => {
        const V = (deg, o) => Object.assign({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
        const s = { v: 3, title: 'r5', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0, measures: [{ tabs: [], voxes: [[V(1), V(2), V(3), V(4)]] }] };
        undoStack.length = 0; redoStack.length = 0; loadSong(s); render();
        const c = () => song.measures[0].voxes[0][0], st = () => JSON.stringify({ a: c().artic, b: c().artic2 });
        const out = []; const tg = v => { toggleMark([c()], 'artic', v); out.push(st()); };
        tg('stacc'); tg('accent'); tg('marcato'); tg('tenuto'); tg('accent'); tg('tenuto');
        /* 带 artic2 的数据（旧外壳也要删得掉 / 不留非法对） */
        song.measures[0].voxes[0][0] = V(1, { artic: 'stacc', artic2: 'accent' }); tg('accent');
        song.measures[0].voxes[0][0] = V(1, { artic: 'stacc', artic2: 'accent' }); tg('staccatissimo');
        song.measures[0].voxes[0][0] = V(1, { artic: 'stacc', artic2: 'accent' }); tg('stacc');
        return { fl: flowOn(), nx: flowNx(), out }; });
      const N = await prog(P.pg), Q = await open('shell=classic'), O = await prog(Q.pg), Q0 = await open('next=0'), O0 = await prog(Q0.pg);
      const EN = ['{"a":"stacc"}', '{"a":"stacc","b":"accent"}', '{"a":"stacc","b":"marcato"}', '{"a":"tenuto","b":"marcato"}', '{"a":"tenuto","b":"accent"}', '{"a":"accent"}',
        '{"a":"stacc"}', '{"a":"staccatissimo","b":"accent"}', '{"a":"accent"}'];
      const EO = ['{"a":"stacc"}', '{"a":"accent"}', '{"a":"marcato"}', '{"a":"tenuto"}', '{"a":"accent"}', '{"a":"tenuto"}',
        '{"a":"stacc"}', '{"a":"staccatissimo","b":"accent"}', '{"a":"accent"}'];
      T(N && N.nx === true && J(N.out) === J(EN) && O && O.fl === false && J(O.out) === J(EO) && O0 && O0.fl === true && O0.nx === false && J(O0.out) === J(EO),
        'R5 新外壳：点另一组叠加、点同组替换所在槽、点已亮删那一槽（删 artic 时 artic2 提上来）；旧外壳与 ?next=0：照旧替换 artic、点到 artic2 的按钮删 artic2、替换后不留非法对', J({ N, O, O0 }));
    }
  }
};
