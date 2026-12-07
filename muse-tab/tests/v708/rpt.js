'use strict';
/* tv_v708rpt（记谱字段组 A：F3 房号 / 反复次数 / 导航文字 / 第一房收钩 / 圣母颂播 3 遍；规格 §1.7 / §2.6 / §4.1）。
   V1  voltaNo ↔ volta 同步（volta＝voltaNo[0]≥2?2:1；单元素且 ≤2 不写；空＝取消）、rptN 2–16（2＝删键）、navTxt ≤24（空＝删键）、旧按钮改 volta 删 voltaNo、migrate 不一致删
   V2  「1, 2.」括线文字；一组房子末小节带反复线时末端下钩（不限第一房，V708.voltaHook 置 0 回开口）
   V2b 第 2 房与第 3 房相邻：两条括线、各有起点竖钩与编号（按 voltaKey 分组）
   V3  圣母颂（deploy/library/openscore/lc6389103.musicxml，<repeat times="3"> 人声 / 钢琴两个 part 各一处、同一小节）导入写 rptN:3、反复段播 3 遍（事件序）
   V3b 几房各带反复线、D.C. 跳回只奏末房（fixtures/v708/rpt_paths.json Va；旧 volta 同段有 voltaNo 时按字面——规格冲突①的定法，见 notation/README）
   V4  无新字段时 playOrderOf 逐事件同 v70.7（下面 REF＝bbd10c8 的 playOrderOf 原文，56 份样本 × 两个起点）
   V4b 强制新路径（playOrderOf(s, mi, {nw:1})）跑 56 份样本＋D.C. / D.S. 带房子小样（Vc / Vd），逐事件等于老路径；Vb（rptN＋旧 volta）按 D-13 映射
   V5  ×N：没有房子的反复段在反复结束线上方印「×N」（PQ Serif 斜体，与房号同一档），简谱同样印；有房子的段不印
   V6  navTxt：SVG esc、MusicXML xesc、显示截到 24 字、数据不截；播放不受影响（fixtures/v708/rpt_paths.json Ve）
   V8  审核修 accept F1：真实入口——1280×800 新外壳右键第 1 行小节线（反复结束＋D.C. 小节，菜单最长），房子编号 / 反复次数 / 导航文字三项都在视口内、
       点得到（elementFromPoint 命中）；先断言可见再点「房子编号」→ 输入框弹出、填「1, 2」确定 → 数据 voltaNo [1,2]；?next=0 菜单没有这三项、位置照旧
   V9  审核修 accept F4：单小节反复（同一小节 repeatStart＋repeatEnd＋rptN 3）前面是没有反复线的末房：×3 照印（此前扫到上一段的房子不印、照奏 3 遍）；
       有房子的段 rptNSecOk 为假（新外壳菜单不给「反复次数」）
   V7  导出 <ending number="1, 2">、<repeat times="3">、导航 <words> 往返逐项相等（fixtures/notation/st_volta_multi.musicxml）；房子编号不再计数
   接口：voltaNoOf / voltaKey / rptNOf / navTxtOf / voltaNoParse / rptNShow、voltaNoSet / rptNSet / navTxtSet（新外壳小节线菜单）、playOrderOf(s, mi, opt) / playOrderNew。 */
const fs = require('fs'), path = require('path');
/* v70.7（bbd10c8）playOrderOf 原文（V4 / V4b 的对拍参照，冻结不改） */
const REF = `function(s, startMi){
  const M=(s && s.measures) || [], N=M.length;
  const o=[];
  const segnoIdx = M.findIndex(x=>x.segno);
  const codas = M.map((x,i)=>x.coda?i:-1).filter(i=>i>=0);
  const hasJump = M.some(x=>x.dc||x.ds);
  let m=startMi, lastStart=startMi;
  const repeatDone=new Set();
  let jumped=false;
  let navUsed=false, codaUsed=false;
  let guard=0;
  while(m<N && guard++<4000){
    const mea=M[m];
    if(mea.volta===1){
      let me=m; while(me<N && !M[me].repeatEnd) me++;
      if(me<N && repeatDone.has(me)){ m=me+1; continue; }
    }
    if(mea.volta===2 && !jumped){
      let me=m-1; while(me>=0 && !M[me].repeatEnd) me--;
      if(me>=0 && !repeatDone.has(me)){ m++; continue; }
    }
    if(!codaUsed && codas.length>=2 && m===codas[0] && (jumped || !hasJump)){
      codaUsed=true; m=codas[1]; continue;
    }
    o.push(m);
    if(mea.repeatStart) lastStart=m;
    if(jumped && mea.fine) break;
    if(mea.repeatEnd && !repeatDone.has(m)){ repeatDone.add(m); m=lastStart; continue; }
    if(!navUsed && mea.dc){ navUsed=true; jumped=true; m=0; lastStart=0; continue; }
    if(!navUsed && mea.ds){ navUsed=true; jumped=true; m=Math.max(0,segnoIdx); lastStart=m; continue; }
    m++;
  }
  return o.length?o:[0];
}`;
module.exports = {
  seg: 'rpt', owner: '记谱字段组', ids: ['V1', 'V2', 'V2b', 'V3', 'V3b', 'V4', 'V4b', 'V5', 'V6', 'V7', 'V8', 'V9'],
  run: async ctx => {
    const { T, want, open, EV, J, FXN, FX708, ROOT, TESTS } = ctx;
    if (!['V1', 'V2', 'V2b', 'V3', 'V3b', 'V4', 'V4b', 'V5', 'V6', 'V7', 'V8', 'V9'].some(want)) return;
    const rd = f => fs.readFileSync(f, 'utf8');
    const RP = JSON.parse(rd(path.join(FX708, 'rpt_paths.json')));
    const P = await open('x=1');
    await EV(P.pg, () => {
      window.__off8 = (s, w) => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); window.__pyqGeom = true;
        try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, paperW: w || 870, crop: true }); return svg.innerHTML; } finally { window.__pyqGeom = false; svg.remove(); } };
      window.__F8 = s => s.measures.map((m, i) => { const o = {}; ['volta', 'voltaNo', 'rptN', 'navTxt', 'repeatStart', 'repeatEnd', 'ds', 'dc', 'fine', 'coda', 'segno'].forEach(k => { if (m[k]) o[k] = m[k]; }); return Object.keys(o).length ? i + ':' + JSON.stringify(o) : null; }).filter(Boolean);
    });
    const navOf = async (svg) => EV(P.pg, svg => { const d = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">' + svg + '</svg>', 'image/svg+xml'), o = {};
      d.querySelectorAll('[data-g="nav"]').forEach(e => { const mi = +e.getAttribute('data-gq').split(':')[1], L = o[mi] = o[mi] || { v: 0, txt: [], hook: 0, rptn: [] };
        if (e.tagName === 'line' && e.getAttribute('x1') === e.getAttribute('x2')) { if (e.getAttribute('data-vhook')) L.hook++; else L.v++; }
        if (e.tagName === 'text') { if (e.getAttribute('data-rptn')) L.rptn.push({ t: e.textContent, y: +e.getAttribute('y'), it: e.getAttribute('font-style'), fam: e.getAttribute('font-family') }); else L.txt.push({ t: e.textContent, y: +e.getAttribute('y') }); } });
      return o; }, svg);
    if (want('V1')) {
      const r = await EV(P.pg, () => {
        const V = d => ({ dur: 1, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false });
        loadSong({ v: 3, title: 'v1', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0,
          measures: [0, 1, 2, 3].map(i => ({ tabs: [], voxes: [[V(i + 1)]], repeatEnd: i === 1 })) }); render();
        const M = () => song.measures, K = m => JSON.stringify({ v: m.volta || 0, n: m.voltaNo || null, r: m.rptN || null, t: m.navTxt || null });
        const out = [];
        voltaNoSet(1, '1, 2'); out.push(K(M()[1])); voltaNoSet(2, '3'); out.push(K(M()[2])); voltaNoSet(3, '2'); out.push(K(M()[3])); voltaNoSet(3, ' '); out.push(K(M()[3]));
        voltaNoSet(2, '0, 17'); out.push(K(M()[2]));
        rptNSet(1, '3'); out.push(K(M()[1])); rptNSet(1, '2'); out.push(K(M()[1])); rptNSet(2, '5'); out.push(K(M()[2]));
        navTxtSet(1, 'D.C. al Fine 第二遍不反复再到尾声处结束为止'); out.push(K(M()[1])); navTxtSet(1, ''); out.push(K(M()[1]));
        /* 旧按钮（小节线菜单 v1 / v2 与小节面板）改 volta 删 voltaNo；migrate 不一致删 */
        const mg = JSON.stringify(migrate({ v: 3, title: 't', tabVoices: [], voxVoices: ['旋律'], lyricLines: 0, measures: [{ tabs: [], voxes: [[V(1)]], volta: 1, voltaNo: [3] }, { tabs: [], voxes: [[V(1)]], volta: 2, voltaNo: [2, 3] }] }).measures.map(m => [m.volta, m.voltaNo || null]));
        return { out, mg }; });
      const E = ['{"v":1,"n":[1,2],"r":null,"t":null}', '{"v":2,"n":[3],"r":null,"t":null}', '{"v":2,"n":null,"r":null,"t":null}', '{"v":0,"n":null,"r":null,"t":null}', '{"v":2,"n":[3],"r":null,"t":null}',
        '{"v":1,"n":[1,2],"r":3,"t":null}', '{"v":1,"n":[1,2],"r":null,"t":null}', '{"v":2,"n":[3],"r":null,"t":null}', '{"v":1,"n":[1,2],"r":null,"t":"D.C. al Fine 第二遍不反复再到尾声处"}', '{"v":1,"n":[1,2],"r":null,"t":null}'];
      T(r && J(r.out) === J(E) && r.mg === '[[1,null],[2,[2,3]]]', 'V1 写入口：房号列表同步回落值、单元素 ≤2 只写 volta、空＝取消、读不通不改；rptN 只在反复结束小节、2＝删键；navTxt 限 24 字、空删键；migrate 删与 volta 不一致的 voltaNo', J(r));
    }
    let VSVG = null;
    if (want('V2') || want('V2b') || want('V5')) {
      const x = rd(path.join(FXN, 'st_volta_multi.musicxml'));
      VSVG = await EV(P.pg, x => { const s = importMusicXML(x).song; const a = __off8(s), k = V708.voltaHook; V708.voltaHook = 0; let b; try { b = __off8(s); } finally { V708.voltaHook = k; } return { a, b }; }, x);
    }
    if (want('V2') && VSVG) {
      const A = await navOf(VSVG.a), B = await navOf(VSVG.b);
      const ok = A[2] && A[2].txt.some(t => t.t === '1, 2.') && A[2].hook === 1 && A[3] && A[3].hook === 0 && A[5].hook === 1 && A[6].hook === 1 && A[7].hook === 0
        && Object.values(B).every(L => L.hook === 0);
      T(ok, 'V2 「1, 2.」括线文字；房子末小节带反复线收钩（第 1、2 房都收，第 3 房开口）；V708.voltaHook 置 0 全部开口', J({ A2: A[2], A3: A[3], A5: A[5], A6: A[6], A7: A[7] }));
    }
    if (want('V2b') && VSVG) {
      const A = await navOf(VSVG.a);
      T(A[6] && A[7] && A[6].v === 1 && A[7].v === 1 && A[6].txt.some(t => t.t === '2.') && A[7].txt.some(t => t.t === '3.'), 'V2b 第 2 房与第 3 房相邻（回落值同为 2）：两条括线、各有起点竖钩与编号（按 voltaKey 分组）', J({ A6: A[6], A7: A[7] }));
    }
    if (want('V3')) {
      const x = rd(path.join(ROOT, 'deploy', 'library', 'openscore', 'lc6389103.musicxml'));
      const r = await EV(P.pg, x => { const s = importMusicXML(x).song, R = s.measures.map((m, i) => m.rptN ? i : -1).filter(i => i >= 0), o = playOrderOf(s, 0);
        const cnt = mi => o.filter(v => v === mi).length;
        const xo = exportMusicXML(s);
        return { R, rn: R.map(i => s.measures[i].rptN), c: R.map(cnt), len: o.length, n: s.measures.length, times: (xo.match(/times="3"/g) || []).length }; }, x);
      T(r && r.R.length === 1 && r.rn[0] === 3 && r.c[0] === 3 && r.times === 2, 'V3 圣母颂：<repeat times="3">（人声与钢琴两个 part 同一小节）导入为 rptN:3，反复段奏 3 遍（反复结束小节在播放序里出现 3 次），导出两个 part 都写回 times="3"', J(r));
    }
    if (want('V3b')) {
      const va = RP.cases.find(c => c.id === 'Va');
      const r = await EV(P.pg, s => playOrderOf(migrate(JSON.parse(JSON.stringify(s))), 0).join(','), va.song);
      T(r === va.order.join(','), 'V3b 第 1、2 房各带反复线、第 3 房开口、末小节 D.C.：共 3 遍，D.C. 跳回只奏第 3 房（同段有 voltaNo 时旧 volta 按字面）', J({ got: r, exp: va.order }));
    }
    if (want('V4') || want('V4b')) {
      const GC = require(path.join(TESTS, 'geom_census.js'));
      const lib = GC.libSamples(), st = GC.stressSamples();
      const ex = ['Vc', 'Vd'].map(id => RP.cases.find(c => c.id === id));
      const r = await EV(P.pg, ([REF, lib, st, ex]) => { const ref = eval('(' + REF + ')');
        const S = PRESETS.map((p, i) => ({ n: '预设' + i, s: p.make() })).concat(lib.map(x => ({ n: x.name, s: x.song })), st.map(x => ({ n: x.name, s: x.song })));
        const bad4 = [], bad4b = [], newF = [];
        /* v70.8 集成有意迁移（规格 §3.2 ⑩，曲库按 v70.8 重导，P-8）：重导后《圣母颂》带 rptN 3（V3）——点名记进 newF，去掉 voltaNo / rptN / navTxt（＝v70.7 数据）后照比原路径 */
        S.forEach(({ n, s }) => { const m = migrate(JSON.parse(JSON.stringify(s))), N = m.measures.length;
          if (m.measures.some(x => voltaNoOf(x) || rptNOf(x))) { newF.push(n); m.measures.forEach(x => { delete x.voltaNo; delete x.rptN; delete x.navTxt; }); }
          [0, Math.floor(N / 2)].forEach(st0 => { const a = ref(m, st0).join(','), b = playOrderOf(m, st0).join(','), c = playOrderOf(m, st0, { nw: 1 }).join(',');
            if (a !== b) bad4.push(n + '@' + st0); if (a !== c) bad4b.push(n + '@' + st0); }); });
        const exr = ex.map(c => { const m = migrate(JSON.parse(JSON.stringify(c.song))); return { id: c.id, ref: ref(m, 0).join(','), nw: playOrderOf(m, 0, { nw: 1 }).join(','), exp: c.order.join(',') }; });
        return { n: S.length, bad4, bad4b, newF, exr }; }, [REF, lib, st, ex]);
      if (want('V4')) T(r && r.n === 56 && !r.bad4.length && r.newF.join() === '圣母颂（Ave Maria）', 'V4 56 份样本（预设 16＋曲库 29＋压力 11，各从曲首与中间起播）里只有曲库重导后的《圣母颂》带 rptN（去掉后照比）；没有 voltaNo / rptN 时 playOrderOf 走原路径、逐事件等于 v70.7', J(r && { n: r.n, bad4: r.bad4, newF: r.newF }));
      if (want('V4b')) T(r && !r.bad4b.length && r.exr.every(e => e.ref === e.nw && e.nw === e.exp), 'V4b 强制新路径：56 份样本 × 两个起点、D.C. / D.S. 带旧房子小样（Vc / Vd）逐事件等于原路径', J(r && { bad4b: r.bad4b, exr: r.exr }));
    }
    if (want('V5')) {
      const A = VSVG ? await navOf(VSVG.a) : {};
      const jv = JSON.parse(rd(path.join(FXN, 'jp_volta_multi.json')));
      const r = await EV(P.pg, s => { const V = d => ({ dur: 1, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false });
        /* 同一行：第 1 小节无房子的反复 ×3、第 2–4 小节一组房子（第 2 房前的反复结束线带 rptN 不印） */
        const t = { v: 3, title: 'v5', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0,
          measures: [{ tabs: [], voxes: [[V(1)]], repeatStart: true, repeatEnd: true, rptN: 3 }, { tabs: [], voxes: [[V(2)]], repeatStart: true }, { tabs: [], voxes: [[V(3)]], volta: 1, repeatEnd: true, rptN: 4 }, { tabs: [], voxes: [[V(4)]], volta: 2 }] };
        return { st: __off8(t), jp: __off8(s) }; }, jv);
      const S5 = await navOf(r.st), J5 = await navOf(r.jp);
      const x0 = S5[0] && S5[0].rptn[0], v1 = S5[2] && S5[2].txt.find(t => t.t === '1.');
      const ok = A[9] && A[9].rptn.length === 1 && A[9].rptn[0].t === '×3' && A[9].rptn[0].it === 'italic' && /PQ Serif/.test(A[9].rptn[0].fam)
        && x0 && x0.t === '×3' && v1 && Math.abs(x0.y - v1.y) < 0.01 && !(S5[2].rptn.length)
        && J5[9] && J5[9].rptn.length === 1 && J5[9].rptn[0].t === '×3';
      T(ok, 'V5 ×N：没有房子的反复段印「×3」（PQ Serif 斜体）、与房号同一基线（同一档）；有房子的段（rptN 计入遍数）不印；简谱同样印', J({ A9: A[9], x0, v1, S52: S5[2], J59: J5[9] }));
    }
    if (want('V6')) {
      const ve = RP.cases.find(c => c.id === 'Ve');
      const r = await EV(P.pg, s0 => { const s = migrate(JSON.parse(JSON.stringify(s0))), before = JSON.stringify(s), svg = __off8(s), x = exportMusicXML(s), s2 = importMusicXML(x).song;
        return { fine: svg.indexOf('Fine &lt;&amp; coda&gt;') >= 0, raw: /Fine <&/.test(svg), dc24: svg.indexOf('>' + [...s.measures[2].navTxt].slice(0, 24).join('') + '<') >= 0, dcFull: svg.indexOf(s.measures[2].navTxt) >= 0,
          same: JSON.stringify(s) === before, xw: (x.match(/<words>[^<]*<\/words>/g) || []), order: playOrderOf(s, 0).join(','), back: s2.measures.map(m => m.navTxt || '') }; }, ve.song);
      T(r && r.fine && !r.raw && r.dc24 && !r.dcFull && r.same && r.xw.indexOf('<words>Fine &lt;&amp; coda&gt;</words>') >= 0 && r.xw.some(w => w.indexOf(ve.song.measures[2].navTxt) >= 0) && r.order === ve.order.join(',') && r.back[0] === 'Fine <& coda>',
        'V6 navTxt：SVG 文字 esc、超长显示截到 24 字、数据不截；MusicXML words xesc 且写全文；播放不受影响；再导入取回导航文字', J(r));
    }
    if (want('V9')) {
      const r = await EV(P.pg, () => {
        const mk = d => ({ dur: 2, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false });
        const S = f => { const s = { v: 3, title: 'v9', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0, measures: [] };
          for (let i = 0; i < 6; i++) s.measures.push({ tabs: [], voxes: [[mk(1 + i % 7), mk(2)]], repeatStart: false, repeatEnd: false }); f(s.measures); return migrate(s); };
        const A = S(M => { M[0].repeatStart = true; M[1].volta = 1; M[1].repeatEnd = true; M[2].volta = 2; M[3].repeatStart = true; M[3].repeatEnd = true; M[3].rptN = 3; });
        const B = S(M => { M[0].repeatStart = true; M[1].volta = 1; M[1].repeatEnd = true; M[1].rptN = 3; M[2].volta = 2; });
        const xn = s => { const h = __off8(s); return (h.match(/data-rptn="\d+"/g) || []).join(','); };
        return { a: A.measures.map((_, i) => rptNShow(i, A)).join(','), ax: xn(A), ao: playOrderOf(A, 0).map(x => x + 1).join(' '), b: rptNSecOk(1, B), bs: rptNShow(1, B) };
      });
      T(r && r.a === '0,0,0,3,0,0' && r.ax === 'data-rptn="3"' && r.ao === '1 2 1 3 4 4 4 5 6' && r.b === false && r.bs === 0,
        'V9 单小节反复（前面是没有反复线的末房）照印 ×3、奏 3 遍；房子里的反复结束小节 rptNSecOk 为假、×N 不印（菜单不给「反复次数」）', J(r));
    }
    if (want('V8')) {
      const one = async q => {
        const O = await open(q, { w: 1280, h: 800 });
        await EV(O.pg, () => {
          try { hideStartPad(); } catch (_) {}
          const mk = deg => ({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false });
          loadSong({ v: 3, title: 'v8', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0,
            measures: Array.from({ length: 12 }, (_, i) => ({ tabs: [], voxes: [[mk(1 + i % 7), mk(2), mk(3), mk(4)]], repeatStart: false, repeatEnd: i === 1, dc: i === 1 })) });
          render(); const sc = document.querySelector('#paper') || document.scrollingElement; try { sc.scrollTop = 0; } catch (_) {}
        });
        await new Promise(r => setTimeout(r, 300));
        const bb = await EV(O.pg, () => { const e = document.querySelector('#score [data-bar="1:2:vox:0"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        if (!bb || bb.err) return { q, none: 1, bb };
        await O.pg.mouse.click(bb.x, bb.y, { button: 'right' }); await new Promise(r => setTimeout(r, 300));
        const m = await EV(O.pg, () => { const pm = document.getElementById('popmenu'); if (!pm) return null; const vh = innerHeight;
          const it = k => { const e = pm.querySelector('[data-k="' + k + '"]'); if (!e) return null; const q = e.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);   /* 不滚动：body 不滚，用户也滚不到 */
            return { inView: q.top >= 0 && q.bottom <= vh, hit: !!h && (h === e || e.contains(h)) }; };
          const R = pm.getBoundingClientRect();
          return { top: Math.round(R.top), bot: Math.round(R.bottom), vh, vno: it('vno'), rptn: it('rptn'), navt: it('navt'), clr: it('clr') }; });
        let set = null;
        if (m && m.vno && m.vno.inView && m.vno.hit) {
          const q2 = await EV(O.pg, () => { const e = document.querySelector('#popmenu [data-k="vno"]'), r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
          await O.pg.mouse.click(q2.x, q2.y); await new Promise(r => setTimeout(r, 200));
          set = await EV(O.pg, () => { const i = document.getElementById('ask-in'); if (!i) return { noAsk: 1 }; i.value = '1, 2'; document.getElementById('ask-ok').click(); return { v: JSON.stringify(song.measures[2].voltaNo || null), volta: song.measures[2].volta }; });
        }
        return { q, bb, m, set };
      };
      const N = await one('x=1'), Z = await one('next=0');
      const okN = N && N.m && ['vno', 'rptn', 'navt', 'clr'].every(k => N.m[k] && N.m[k].inView && N.m[k].hit) && N.m.bot <= N.m.vh && N.set && N.set.v === '[1,2]' && N.set.volta === 1;
      const okZ = Z && Z.m && !Z.m.vno && !Z.m.rptn && !Z.m.navt && Z.m.top === Math.round(Z.bb.y + 8);
      T(okN && okZ, 'V8 真实入口：1280×800 新外壳右键第 1 行小节线，菜单整个在视口内，房子编号 / 反复次数 / 导航文字可见可点；点「房子编号」填 1, 2 → voltaNo [1,2]、volta 1；?next=0 没有这三项、菜单位置照旧（点击处 +8）', J({ N, Z }));
    }
    if (want('V7')) {
      const x = rd(path.join(FXN, 'st_volta_multi.musicxml'));
      const r = await EV(P.pg, x => { const im = importMusicXML(x), s = im.song, x2 = exportMusicXML(s), im2 = importMusicXML(x2);
        return { a: __F8(s), b: __F8(im2.song), other: im.skip.other, by: im.skip.otherBy, en: (x2.match(/<ending number="[^"]*"/g) || []), times: (x2.match(/times="\d+"/g) || []), w: (x2.match(/<words>[^<]*<\/words>/g) || []), o: playOrderOf(s, 0).join(',') }; }, x);
      T(r && J(r.a) === J(r.b) && r.other === 0 && r.en.indexOf('<ending number="1, 2"') >= 0 && r.en.filter(e => e === '<ending number="3"').length === 4 && J(r.times) === '["times=\\"3\\""]' && r.w.indexOf('<words>D.S. al Coda</words>') >= 0
        && r.o === '0,1,2,0,1,2,0,1,3,4,5,4,6,4,7,8,9,8,9,8,9,10,11,12,10,13,14',
        'V7 导入 voltaNo [1,2] / [3]、rptN 3、navTxt「D.S. al Coda」，房子编号不再计数；导出 <ending number="1, 2">、times="3"、导航 words，再导入逐项相等；播放序同 notation/README 的 v70.8 期望', J(r));
    }
  }
};
