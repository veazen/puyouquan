'use strict';
/* tv_v708mark · acc 段（记谱字段组 A：T14 提示性临时记号＋JP1 导入半、G6 括号提示；规格 §2.1 / §2.2 / §4.1）。
   A1  新外壳新建（realCreate，nwP2A 门控）写 song.accCour:1；旧外壳 / ?next=0 / 预设 / NWB.build 直调不写；
       新外壳「更多 ▾」「提示记号」（选中音三态）/「自动提示」（整曲开关）可见可用，?next=0 与旧外壳没有
   A2  R1 几何：上一小节 ♯F、本小节 F 印 ♮、第二个 F 不印；G 调样例（五线谱印 ♯、简谱印 ♮）；转调样例（C 调 F♯ → 下一小节 G 调 F♯ 不印）；
       换谱号样例（同一谱位不同音高不印）；连音线样例（F♯ 连进来、后面未连的 F 印 ♮，续音本身不印且不占首音）
   A2j 审核修 engrave F2 / accept F5：简谱括号形式「(♮)5」——acc_r1 的 A2g / A2h 切简谱：右括号墨迹到后面数字墨迹 ≥1px、左括号到前一列数字墨迹 ≥0.5px（canvas 量字墨）
       审核修第 2 轮 F5NIT：另补数字 4（字墨向左多伸约 1px）——「(♮)4」「(♯)4」四分与十六分、和音附加音「(♮)4」，870 / 600 两种版宽
   A3  导入 fixtures/notation/st_acc_courtesy.musicxml / jp_acc_courtesy.musicxml：源谱印的 ⊆ 引擎印的 ∪ accShow（记号与括号一起比）、'n' 计数、导入后无 _accSrc 键
   A3b 审核修 accept F8（规格 §2.1.2 ④）：新外壳导入面板依据行有「提示临时记号：保留 N 处」（N＝导入返回的 accKept.show）；?next=0 依据行不变（没有这一行）
   A4  导出 <accidental cautionary="yes">（2 再加 parentheses）、acc 'n' 写 natural；位置过 XSD（<dot> 之后、<time-modification> 之前）、往返相等
   A4c 审核修 accept F2：引擎印的提示（R1：accCour 谱上一小节 ♯F → 本小节 F 印 ♮；G6：层对的括号提示）数据没有 accShow 也写 <accidental cautionary="yes">
       （G6 加 parentheses）；再导入后五线谱计划（印什么、带不带括号）逐音相等；有 music21 时（PYTHONPATH）读出的这个音 accidental.displayStatus 为真；
       老谱（无 accCour、无层对）导出不变（g6 置 0 的 G1 夹具无 cautionary）
   A4d 审核修第 2 轮 F2JP：简谱行（accCour 谱）简谱引擎印的 R1 ♮ 同样写 <accidental cautionary="yes">，符号按实际音高（C 调 F 写 natural、G 调 F♯ 写 sharp、和音附加音同）；
       再导入存成 accShow，切回简谱后进位计划（jpAccPlanAt）逐音相等；无 accCour、V708.jpAcc 置 0（简谱照数据印）都不写；有 music21 时 R1 那个音 displayStatus 为真
   G1  (♯) 括号字形 U+E26A / U+E26B 包住、每声部一次、同时起拍的同度音不印括号
   接口（第 0 步已合入）：accPrevAlt(mi, vi)（index.html）——本组实现；版面组 jpAccPlan 只读它（o.prev）与 accShow（force / paren）。
   v70.8 A1（记谱字段组 · 临时记号）断言：
   · A2 / G1 断言两层：引擎计划（staffColPlan / 层对 vlPairPlan 的 accs，按该音的谱位取）＋离屏谱面（window.__pyqGeom 的 data-g="acc" 叶子，按 d 认 SMuFL 字形，
     记号右缘在符头左缘之左；括号形式左括号 · 字形 · 右括号从左到右不相交）；acc_r1 的 jp 列（简谱）由版面组 jpAccPlan 出，本段只记 ℹ️、不判；
   · G1 另核回滚：V708.g6=0 时层不印括号（＝v70.7）；
   · A4 另造一首（附点音 accShow:1、三连音 accShow:2、和音附加音 'n'、连音线续音 'n'），逐个 <note> 查子元素次序＋xmllint --schema（fixtures/xsd）。
   修前红：MUSETAB_URL 指 bbd10c8 的页面复跑（A1–A4、G1 全红）。 */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');

/* 页内：一首谱在本页引擎下，期望里每个音的五线谱临时记号（计划层 'sym' / '(sym)' / null）与离屏谱面（同格式，另带几何是否合格） */
function PAGE_ACC(arg) {
  const sg = migrate(JSON.parse(JSON.stringify(arg.song))), exps = arg.exps || [];
  const keep = song; song = sg; const plan = [];
  try {
    exps.forEach(e => {
      const vi = e.vi || 0, P = staffColPlan(e.mi, vi), col = sg.measures[e.mi].voxes[vi][e.ci], K = staffKeyInfoV(e.mi, vi);
      const n = e.add != null ? col.adds[e.add] : col;
      const st = e.add != null ? K.step0 + (n.deg - 1) + (n.oct || 0) * 7 + ottStep(col) : staffStep(col, K);
      const a = P && P[e.ci] && (P[e.ci].accs || []).find(x => x.st === st);
      plan.push(a ? (a.paren ? '(' + a.sym + ')' : a.sym) : null);
    });
  } finally { song = keep; }
  /* 离屏谱面 */
  const G = { accidentalSharp: '♯', accidentalFlat: '♭', accidentalNatural: '♮', accidentalDoubleSharp: '×', accidentalDoubleFlat: '♭♭', accidentalParensLeft: '(', accidentalParensRight: ')' };
  const byD = {}; Object.keys(G).forEach(k => { if (SMUFL[k]) byD[SMUFL[k].d] = k; });
  const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sv.setAttribute('style', 'position:fixed;left:-5000px;top:0'); document.body.appendChild(sv);
  const g0 = window.__pyqGeom; window.__pyqGeom = true;
  try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(arg.song))), target: sv, paperW: 870 }); } finally { window.__pyqGeom = g0; }
  const tf = el => { const m = /translate\(([-\d.]+),([-\d.]+)\)\s*scale\(([-\d.]+)/.exec(el.getAttribute('transform') || ''); return m ? { x: +m[1], y: +m[2], s: +m[3] } : null; };
  const drawn = exps.map(e => {
    const q = (e.vi || 0) + ':' + e.mi + ':' + e.ci;
    const accs = [...sv.querySelectorAll('[data-g="acc"][data-gq="' + q + '"]')].map(el => ({ nm: byD[el.getAttribute('d')] || '?', t: tf(el) })).filter(x => x.t).sort((a, b) => a.t.x - b.t.x);
    const heads = [...sv.querySelectorAll('[data-g="head"][data-gq="' + q + '"]')].map(el => tf(el)).filter(Boolean);
    const str = accs.length ? accs.map(x => G[x.nm] || '?').join('') : null;
    let geo = true;
    if (accs.length && heads.length) {
      const R = x => x.t.x + SMUFL[x.nm].bb[2] * x.t.s, L = x => x.t.x + SMUFL[x.nm].bb[0] * x.t.s;
      const hL = Math.min(...heads.map(h => h.x));
      if (!(Math.max(...accs.map(R)) <= hL + 0.5)) geo = false;
      for (let i = 1; i < accs.length; i++) if (Math.abs(accs[i].t.y - accs[i - 1].t.y) < 0.01 && L(accs[i]) < R(accs[i - 1]) - 0.05) geo = false;
    }
    return { str, geo };
  });
  sv.remove();
  return { plan, drawn, lay: !!(typeof vlCtx === 'function' && (() => { const k = song; song = sg; try { return !!vlCtx(); } finally { song = k; } })()) };
}

module.exports = {
  seg: 'mark_acc', owner: '记谱字段组', ids: ['A1', 'A2', 'A2j', 'A3', 'A3b', 'A4', 'A4c', 'A4d', 'G1'],
  run: async ctx => {
    const { T, want, open, EV, J, FX708, FXN } = ctx;
    const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
    const fmt = e => 'm' + (e.mi + 1) + '.' + (e.ci + 1) + (e.vi ? ' v' + e.vi : '') + (e.add != null ? ' 和音' + e.add : '');

    /* ===== A1 accCour 只由新外壳新形态的 realCreate 写 ===== */
    if (want('A1')) {
      const mk = async q => {
        const { pg } = await open(q);
        return EV(pg, async () => {
          const w = ms => new Promise(r => setTimeout(r, ms));
          const st = NWP.fresh({ clean: true, scene: 'vocal' }), P = NWP.planOf(st);
          const build = NWB.build(P.stack, Object.assign({}, P.o)).accCour;
          realCreate(P, '', null); await w(40);
          const pre = (typeof PRESETS !== 'undefined' ? PRESETS : []).filter(p => p.make().accCour !== undefined).length;
          return { p2a: nwP2A(), cour: song.accCour, build: build === undefined ? null : build, pre, nPre: (typeof PRESETS !== 'undefined' ? PRESETS : []).length };
        });
      };
      const F = await mk('x=1'), C = await mk('shell=classic'), N0 = await mk('next=0');
      T(F.p2a === true && F.cour === 1, 'A1 新外壳新形态 realCreate：song.accCour＝1', J(F));
      T(F.build === null && F.pre === 0 && F.nPre > 0, 'A1 NWB.build 直调与 ' + (F.nPre || 0) + ' 份预设不写 accCour（NWB.build 保持纯结构）', J(F));
      T(C.p2a === false && C.cour === undefined, 'A1 旧外壳 ?shell=classic 新建不写 accCour', J(C));
      T(N0.p2a === false && N0.cour === undefined, 'A1 ?next=0 新建不写 accCour', J(N0));
      /* 新外壳「更多 ▾」两项（规格 §2.1.3）：先断言可见再点——提示记号三态（选中音 col.accShow 无→1→2→无）、自动提示开关（song.accCour 开＝1、关＝删键）；?next=0 / 旧外壳没有这两项 */
      const menuRun = async q => {
        const { pg } = await open(q);
        return EV(pg, async () => {
          const w = ms => new Promise(r => setTimeout(r, ms));
          const N = (d, o) => Object.assign({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
          loadSong(migrate({ v: 3, title: 'A1m', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律1'], voxNotations: ['staff'], lyricLines: 1,
            measures: [{ repeatStart: false, repeatEnd: false, tabs: [], voxes: [[N(1), N(2), N(3), N(4)]] }] }));
          try { render(); } catch (_) {}
          sel.row = 'vox'; sel.vi = 0; sel.mi = 0; sel.ci = 1; try { render(); } catch (_) {}
          const mb = document.getElementById('flw-more');
          const vis = el => !!el && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
          const item = a => { const m = document.getElementById('popmenu'); return m ? m.querySelector('[data-fa="' + a + '"]') : null; };
          const openM = async (a) => { if (!mb) return false; if (a && vis(item(a))) return true; if (document.getElementById('popmenu')) { try { closePop(); } catch (_) {} await w(60); }
            if (a && vis(item(a))) return true; mb.click(); await w(80); return true; };
          const out = { more: vis(mb), seen: [], acc: [], cour: [] };
          if (!(await openM())) return out;
          out.seen = ['r2:accshow', 'r2:acccour'].map(a => vis(item(a)));
          if (!out.seen[0]) return out;
          for (let k = 0; k < 3; k++) { await openM('r2:accshow'); const it = item('r2:accshow'); if (!vis(it)) break; it.click(); await w(60); out.acc.push(((song.measures[0].voxes[0][1] || {}).accShow) || 0); }
          for (let k = 0; k < 2; k++) { await openM('r2:acccour'); const it = item('r2:acccour'); if (!vis(it)) break; it.click(); await w(60); out.cour.push(song.accCour === undefined ? '∅' : song.accCour); }
          try { closePop(); } catch (_) {}
          return out;
        });
      };
      const MF = await menuRun('x=1'), MN = await menuRun('next=0'), MC = await menuRun('shell=classic');
      T(MF.more && J(MF.seen) === J([true, true]) && J(MF.acc) === J([1, 2, 0]) && J(MF.cour) === J([1, '∅']),
        'A1 新外壳「更多 ▾」：「提示记号」「自动提示」可见；提示记号对选中音三态 1→2→无，自动提示开 accCour:1、关删键', J(MF));
      T(J(MN.seen) === J([false, false]) && !MC.more, 'A1 ?next=0 的「更多 ▾」没有这两项、旧外壳没有「更多 ▾」（入口只在新形态）', J({ MN, MC }));
    }

    let P0 = null;
    const pg0 = async () => { if (!P0) P0 = (await open('x=1')).pg; return P0; };

    /* ===== A2 R1 几何（acc_r1.json） ===== */
    if (want('A2')) {
      const pg = await pg0(), FX = rd(path.join(FX708, 'acc_r1.json'));
      const bad = [], geoBad = [], jpN = [];
      for (const c of FX.cases) {
        const r = await EV(pg, PAGE_ACC, { song: c.song, exps: c.expect });
        if (r.err) { bad.push(c.id + ' 出错 ' + r.err); continue; }
        c.expect.forEach((e, i) => {
          if (r.plan[i] !== e.staff) bad.push(c.id + ' ' + fmt(e) + ' 计划 ' + r.plan[i] + '≠' + e.staff);
          if (r.drawn[i].str !== e.staff) bad.push(c.id + ' ' + fmt(e) + ' 谱面 ' + r.drawn[i].str + '≠' + e.staff);
          if (!r.drawn[i].geo) geoBad.push(c.id + ' ' + fmt(e));
          if (e.jp !== e.staff) jpN.push(c.id + ' ' + fmt(e) + ' 简谱 ' + e.jp);
        });
      }
      T(!bad.length, 'A2 R1（accCour:1）：上一小节 ♯F → 本小节第一个 F 印 ♮、第二个不印；G 调 F♮→F♯ 印提示 ♯；转调后同值不印；换谱号不同音高不印；'
        + 'F♯ 连进来：续音不印不占首音、后面未连的 F 印 ♮；无 accCour 的老谱一个都不印；accShow 1 印 / 2 印括号 / 和音附加音、引擎本来就印的不重复（' + FX.cases.length + ' 例，计划＝谱面）', bad.slice(0, 8).join(' | '));
      T(!geoBad.length, 'A2 几何：临时记号右缘在符头左缘之左，括号形式左括号 · 字形 · 右括号从左到右不相交', geoBad.slice(0, 6).join(' | '));
      ctx.note('A2 acc_r1 的简谱列（jp）由版面组 jpAccPlan 出（读 accPrevAlt / accShow），本段不判：' + jpN.slice(0, 6).join('；'));
    }
    if (want('A2j') || want('A2')) {
      const pg = await pg0(), FX = rd(path.join(FX708, 'acc_r1.json'));
      const cs = FX.cases.filter(c => c.id === 'A2g' || c.id === 'A2h').map(c => { const s = JSON.parse(JSON.stringify(c.song)); delete s.voxNotations; return { id: c.id, song: s, w: 870 }; });
      /* 审核修第 2 轮 F5NIT：数字 4（canvas 量的字墨比别的数字向左多伸 1px；此前右括号到它只有约 0.3px）——主音四分 / 十六分的 (♮)4、(♯)4，和音附加音 (♮)4 */
      const N4 = (d, o) => Object.assign({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
      const S4 = { v: 3, title: 'A2j4', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], lyricLines: 0, measures: [
        [N4(1), N4(4, { accShow: 2 }), N4(5), N4(4, { acc: '#', accShow: 2 })],
        [N4(3, { dur: 16 }), N4(4, { dur: 16, accShow: 2 }), N4(5, { dur: 16 }), N4(4, { dur: 16, acc: '#', accShow: 2 }), N4(6), N4(5, { dur: 2 })],
        [N4(1, { adds: [{ deg: 4, oct: 0, acc: '', accShow: 2 }] }), N4(5), N4(6), N4(5)]].map(v => ({ tabs: [], repeatStart: false, repeatEnd: false, voxes: [v] })) };
      cs.push({ id: 'A2j4·870', song: S4, w: 870, n4: 5 }, { id: 'A2j4·600', song: S4, w: 600, n4: 5 });
      const r = await EV(pg, cs => cs.map(c => {
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sv.setAttribute('style', 'position:fixed;left:-5000px;top:0'); document.body.appendChild(sv);
        try {
          renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(c.song))), target: sv, paperW: c.w });
          const cx = document.createElement('canvas').getContext('2d'); cx.textAlign = 'center';
          const ink = t => { const st = getComputedStyle(t); cx.font = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily; const m = cx.measureText(t.textContent), x = +t.getAttribute('x'), y = +t.getAttribute('y');
            return [x - m.actualBoundingBoxLeft, y - m.actualBoundingBoxAscent, x + m.actualBoundingBoxRight, y + m.actualBoundingBoxDescent]; };
          const tf = el => { const m = /translate\(([-\d.]+),([-\d.]+)\)\s*scale\(([-\d.]+)/.exec(el.getAttribute('transform') || ''); return m ? { x: +m[1], y: +m[2], s: +m[3] } : null; };
          const box = (el, nm) => { const t = tf(el), b = SMUFL[nm].bb; return [t.x + b[0] * t.s, t.y - b[3] * t.s, t.x + b[2] * t.s, t.y - b[1] * t.s]; };
          const digs = [...sv.querySelectorAll('text')].filter(t => /^[0-7]$/.test(t.textContent) && +t.getAttribute('font-size') >= 12).map(t => ({ t: t.textContent, b: ink(t) }));
          const P = nm => [...sv.querySelectorAll('path')].filter(e => e.getAttribute('d') === SMUFL[nm].d).map(e => box(e, nm));
          const vo = (a, b) => a[1] < b[3] && a[3] > b[1];
          const rg = P('accidentalParensRight').map(b => { const ds = digs.filter(d => vo(d.b, b) && d.b[0] > b[0]).sort((u, v) => u.b[0] - v.b[0]); return ds.length ? +(ds[0].b[0] - b[2]).toFixed(2) : null; });
          const r4 = P('accidentalParensRight').filter(b => { const ds = digs.filter(d => vo(d.b, b) && d.b[0] > b[0]).sort((u, v) => u.b[0] - v.b[0]); return ds.length && ds[0].t === '4'; }).length;
          const lg = P('accidentalParensLeft').map(b => { const ds = digs.filter(d => vo(d.b, b) && d.b[2] < b[2]).sort((u, v) => v.b[2] - u.b[2]); return ds.length ? +(b[0] - ds[0].b[2]).toFixed(2) : null; });
          return { id: c.id, rg, lg, r4, n4: c.n4 || 0 };
        } finally { sv.remove(); } }), cs);
      const ok = Array.isArray(r) && r.length === 4 && r.every(x => x.rg.length && x.rg.every(g => g != null && g >= 1) && x.lg.every(g => g == null || g >= 0.5) && x.r4 >= x.n4);
      T(ok, 'A2j 简谱括号形式「(♮)5」：右括号墨迹到后面数字墨迹 ≥1px、左括号到前一列数字墨迹 ≥0.5px（acc_r1 A2g / A2h 切简谱；审核修 engrave F2：带括号时整组左移；第 2 轮 F5NIT：数字 4 四分 / 十六分 / 和音，870 / 600，右界取后面数字的字墨左缘）', J(r));
    }

    /* ===== A3 导入 ===== */
    if (want('A3')) {
      const pg = await pg0();
      const EXP = {
        'st_acc_courtesy.musicxml': { n: ['2.1', '3.3', '4.1', '6.2', '8.1', '10.1+0'], show: { '2.1': 1, '3.3': 1, '4.1': 1, '6.2': 1, '8.1': 2, '10.1+0': 1, '12.1': 1, '13.2v1': 1 } },
        'jp_acc_courtesy.musicxml': { n: ['2.1', '3.3', '4.4', '5.1', '8.3', '9.1'], show: { '2.1': 1, '3.3': 1, '5.1': 2, '7.1': 1, '9.1': 1 } },
      };
      for (const f of Object.keys(EXP)) {
        const x = fs.readFileSync(path.join(FXN, f), 'utf8');
        const r = await EV(pg, xml => {
          /* 源谱：逐 part 逐小节逐 voice 数列（chord 并入上一列），记下带 <accidental> 的音（列号按该 voice 的音 / 休止计；forward 不占列） */
          const doc = new DOMParser().parseFromString(xml, 'application/xml'), src = [];
          [...doc.querySelectorAll('part')].forEach(pt => [...pt.querySelectorAll(':scope > measure')].forEach((m, mi) => {
            const ci = {}, k = {}; let lastV = '1';
            [...m.children].forEach(el => {
              if (el.tagName !== 'note' || el.querySelector(':scope > grace')) return;
              const v = (el.querySelector(':scope > voice') || { textContent: '1' }).textContent.trim();
              const ch = !!el.querySelector(':scope > chord');
              if (!ch) { ci[v] = (ci[v] == null ? -1 : ci[v]) + 1; k[v] = 0; } else k[v] = (k[v] || 0) + 1;
              lastV = v;
              const a = el.querySelector(':scope > accidental');
              if (a && el.querySelector(':scope > pitch')) src.push({ mi, v, ci: ci[v], add: ch ? k[v] - 1 : null, p: (a.getAttribute('parentheses') === 'yes' || a.getAttribute('bracket') === 'yes') ? 1 : 0, t: a.textContent.trim() });
            });
          }));
          const r = importMusicXML(xml); if (r.error) return { err: r.error };
          const sg = r.song, out = { n: [], show: {} };
          sg.measures.forEach((m, mi) => (m.voxes || []).forEach((cs, vi) => (cs || []).forEach((c, ci) => {
            if (!c.deg) return;
            [c].concat(c.adds || []).forEach((n, k) => { if (!n || !n.deg) return; const key = (mi + 1) + '.' + (ci + 1) + (k ? '+' + (k - 1) : '') + (vi ? 'v' + vi : '');
              if (n.acc === 'n') out.n.push(key); if (n.accShow) out.show[key] = n.accShow; });
          })));
          /* 引擎（导入后的谱，accShow 生效）印出的：按该音谱位取计划项 */
          const keep = song; song = sg; const miss = [];
          try {
            const L = PQ_KIND.voxLayerOk(sg);
            src.forEach(s0 => {
              const vi = s0.v === '1' ? 0 : (L && L[1] === 1 ? 1 : -1); if (vi < 0) { miss.push('无层 ' + J(s0)); return; }
              const cols = sg.measures[s0.mi].voxes[vi], plan = (L && L[1] === 1) ? vlPairPlan0(s0.mi, 0) : null, P = plan ? (vi ? plan.b : plan.a) : staffColPlan(s0.mi, vi);
              /* 列号：层的隐形休止也是列——按有音高 / 可见列顺序数 */
              const vis = cols.map((c, i) => i).filter(i => !(cols[i].hid === 1 && !cols[i].deg)), ci = vis[s0.ci];
              const col = cols[ci]; if (!col) { miss.push('找不到列 ' + J(s0)); return; }
              const K = staffKeyInfoV(s0.mi, plan ? 0 : vi), n = s0.add != null ? col.adds[s0.add] : col;
              const st = s0.add != null ? K.step0 + (n.deg - 1) + (n.oct || 0) * 7 + ottStep(col) : staffStep(col, K);
              let a = P && P[ci] && (P[ci].accs || []).find(x => x.st === st);
              if (!a && plan && vi === 1 && P[ci] && P[ci].share != null && P[ci].pr != null) a = (plan.a[P[ci].pr].accs || []).find(x => x.st === st);
              if (!a || (a.paren ? 1 : 0) !== s0.p) miss.push((s0.mi + 1) + '.' + (s0.ci + 1) + (vi ? ' v1' : '') + (s0.add != null ? ' 和音' : '') + ' 源 ' + (s0.p ? '(' + s0.t + ')' : s0.t) + ' 引擎 ' + (a ? (a.paren ? '(' + a.sym + ')' : a.sym) : '无'));
            });
          } finally { song = keep; }
          function J(x) { return JSON.stringify(x); }
          return { out, miss, nSrc: src.length, kept: r.accKept || null, accSkip: (r.skip && r.skip.otherBy && r.skip.otherBy.accidental) || 0, raw: JSON.stringify(sg).indexOf('_accSrc') >= 0 };
        }, x);
        if (r.err) { T(false, 'A3 ' + f + ' 导入出错', r.err); continue; }
        const E = EXP[f];
        T(!r.miss.length && r.nSrc > 0, 'A3 ' + f + '：源谱印了临时记号的 ' + r.nSrc + ' 个音，导入后引擎都印（记号＋是否带括号一起比；accShow 生效）', r.miss.slice(0, 6).join(' | '));
        T(J(r.out.n) === J(E.n) && J(r.out.show) === J(E.show) && r.kept && r.kept.n === E.n.length && r.kept.show === Object.keys(E.show).length,
          'A3 ' + f + '：显式还原落在调内音存 \'n\' ' + E.n.length + ' 处、accShow ' + Object.keys(E.show).length + ' 处（与夹具 README 逐项相同；报告 accKept 同数）', J({ got: r.out, kept: r.kept }));
        T(!r.raw && r.accSkip === 0, 'A3 ' + f + '：导入后谱数据无 _accSrc 键；cautionary / 括号临时记号不再记「读不进来」', J({ raw: r.raw, accSkip: r.accSkip }));
      }
    }

    /* ===== A4 导出 ===== */
    if (want('A3b')) {
      const fp = path.join(FXN, 'st_acc_courtesy.musicxml');
      const pick = async q => { const A2 = await open(q), p2 = A2.pg;
        try { await p2.click('#dt-add'); await p2.waitForSelector('.nf-modal [data-scene]'); await p2.click('.nf-tabs [data-v="import"]'); await p2.waitForSelector('#nf-isrc');
          const [fc] = await Promise.all([p2.waitForEvent('filechooser', { timeout: 5000 }), p2.click('#nw-import')]); await fc.setFiles(fp);
          await p2.waitForFunction(() => !!(NWP.state && NWP.state.imp.a) && !!document.querySelector('#nf-ibasis'), null, { timeout: 8000 });
          return await p2.evaluate(() => ({ rows: [...document.querySelectorAll('#nf-ibasis p')].map(p => p.querySelector('i').textContent), kept: (NWP.state.imp.a.r.accKept || {}).show || 0 }));
        } catch (e) { return { err: e.message }; } };
      const n = await pick('x=1'), z = await pick('next=0');
      const row = x => (x.rows || []).filter(t => /^提示临时记号：保留 \d+ 处$/.test(t));
      T(n && !n.err && n.kept > 0 && J(row(n)) === J(['提示临时记号：保留 ' + n.kept + ' 处']) && z && !z.err && row(z).length === 0,
        'A3b 新外壳导入面板依据行「提示临时记号：保留 N 处」（N＝accKept.show）；?next=0 没有这一行', J({ n, z }));
    }
    if (want('A4c') || want('A4')) {
      const pg = await pg0(), G6F = rd(path.join(FX708, 'g6_paren.json'));
      const N = (d, o) => Object.assign({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
      const R1S = { v: 3, title: 'A4c', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, accCour: 1, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0,
        measures: [{ tabs: [], repeatStart: false, repeatEnd: false, voxes: [[N(4, { acc: '#' }), N(5), N(6), N(5)]] }, { tabs: [], repeatStart: false, repeatEnd: false, voxes: [[N(4), N(4), N(3, { dur: 2 })]] }] };
      const cases = [{ id: 'R1', song: R1S }].concat(G6F.cases.map(c => ({ id: c.id, song: c.song })));
      const rr = await EV(pg, cs => cs.map(c => { const s = migrate(JSON.parse(JSON.stringify(c.song))), x = exportMusicXML(s), r2 = importMusicXML(x);
        const k = V708.g6; V708.g6 = 0; let x0; try { x0 = exportMusicXML(migrate(JSON.parse(JSON.stringify(c.song)))); } finally { V708.g6 = k; }
        const acc = (x.match(/<accidental[^>]*>[^<]*<\/accidental>/g) || []);
        return { id: c.id, x, acc, cau0: (x0.match(/cautionary="yes"/g) || []).length, s2: r2.song, err: r2.error || null }; }), cases);
      const all = s => { const o = []; s.measures.forEach((m, mi) => (m.voxes || []).forEach((r, vi) => (r || []).forEach((c, ci) => { if (c && c.deg && !c.hid) o.push({ mi, ci, vi }); }))); return o; };
      const bad = [];
      for (const r of rr) {
        if (r.err) { bad.push(r.id + ' 再导入出错 ' + r.err); continue; }
        const src = cases.find(c => c.id === r.id).song, exps = all(src);
        const a = await EV(pg, PAGE_ACC, { song: src, exps }), b = await EV(pg, PAGE_ACC, { song: r.s2, exps });
        if (J(a.plan) !== J(b.plan)) bad.push(r.id + ' 往返计划不等 ' + J(a.plan) + ' ≠ ' + J(b.plan));
        const want = r.id === 'R1' ? ['<accidental cautionary="yes">natural</accidental>'] : null;
        if (want && J(r.acc) !== J(want)) bad.push(r.id + ' accidental ' + J(r.acc));
        const pz = a.plan.filter(x => /^\(/.test(x || '')).length;
        if (r.id !== 'R1' && r.acc.filter(t => /cautionary="yes" parentheses="yes"/.test(t)).length !== pz) bad.push(r.id + ' 括号提示 ' + pz + ' 处，导出 ' + J(r.acc));
        if (r.id !== 'R1' && r.cau0) bad.push(r.id + ' V708.g6=0 仍写 cautionary');
      }
      /* music21（可选）：R1 那个 ♮ 的 displayStatus */
      const { spawnSync } = require('child_process'), PY = process.env.EXTREAD_PY || 'python3';
      const probe = spawnSync(PY, ['-c', 'import music21'], { encoding: 'utf8', env: process.env });
      let m21 = 'skip';
      if (probe.status === 0) {
        const f = path.join(os.tmpdir(), 'tv_v708_a4c_' + process.pid + '.musicxml'); fs.writeFileSync(f, rr[0].x);
        const py = 'import sys, music21\ns = music21.converter.parse(sys.argv[1])\nns = list(s.recurse().notes)\nprint(",".join("%s%s:%s" % (n.pitch.name, n.pitch.octave, (n.pitch.accidental is not None and n.pitch.accidental.displayStatus)) for n in ns))';
        const o = spawnSync(PY, ['-c', py, f], { encoding: 'utf8', env: process.env }); try { fs.unlinkSync(f); } catch (_) {}
        m21 = String(o.stdout || o.stderr || '').trim();
        if (!/^F#4:\w+,G4:\w+,A4:\w+,G4:\w+,F4:True,F4:(False|None),E4:\w+$/.test(m21)) bad.push('music21 ' + m21.slice(0, 200));
      } else if (process.env.EXTREAD_REQUIRE === '1') bad.push('music21 不可用');
      T(!bad.length, 'A4c 引擎印的提示（R1 ♮、G6 括号）导出 cautionary（G6 加 parentheses）、再导入后计划逐音相等；V708.g6 置 0 不写；music21 读出 R1 那个 ♮ 要显示（' + (m21 === 'skip' ? '本机无 music21，跳过' : 'music21 已核') + '）', bad.slice(0, 6).join(' | '));
    }
    if (want('A4d') || want('A4')) {
      const pg = await pg0();
      const N = (d, o) => Object.assign({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
      const S = (o, m) => Object.assign({ v: 3, title: 'A4d', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, accCour: 1, tabVoices: [], voxVoices: ['旋律'], lyricLines: 0,
        measures: m.map(v => ({ tabs: [], repeatStart: false, repeatEnd: false, voxes: [v] })) }, o);
      const cases = [
        { id: 'C 调', song: S({}, [[N(4, { acc: '#' }), N(5), N(6), N(5)], [N(4), N(4), N(3, { dur: 2 })]]), want: ['<accidental cautionary="yes">natural</accidental>'], m21: /F4:True,F4:(False|None)/ },
        { id: 'G 调', song: S({ key: 'G' }, [[N(7, { acc: 'b', oct: -1 }), N(1), N(2), N(1)], [N(7, { oct: -1 }), N(7, { oct: -1 }), N(6, { dur: 2, oct: -1 })]]), want: ['<accidental cautionary="yes">sharp</accidental>'], m21: /F#(\d):True,F#\1:(False|None)/ },
        { id: '和音附加音', song: S({}, [[N(1, { adds: [{ deg: 4, oct: 0, acc: '#' }] }), N(5), N(6), N(5)], [N(1, { adds: [{ deg: 4, oct: 0, acc: '' }] }), N(2), N(3, { dur: 2 })]]), want: ['<accidental cautionary="yes">natural</accidental>'] },
        { id: '无 accCour', song: Object.assign(S({}, [[N(4, { acc: '#' }), N(5), N(6), N(5)], [N(4), N(4), N(3, { dur: 2 })]]), { accCour: undefined }), want: [] },
      ];
      const rr = await EV(pg, cs => cs.map(c => {
        const C = v => JSON.parse(JSON.stringify(v));
        /* 简谱进位计划（逐音：小节:列:主音 / 和音下标 → 记号）：jpAccPlanAt 按全局 song 算，算完还原 */
        const plan = s => { const t0 = song, r0 = RMEMO, o = []; try { song = s; RMEMO = null;
          s.measures.forEach((m, mi) => (jpAccPlanAt(mi, 0) || []).forEach((r, ci) => (r || []).forEach(e => o.push(mi + ':' + ci + ':' + e.who + ' ' + (e.paren ? '(' : '') + e.sym)))); } finally { song = t0; RMEMO = r0; } return o; };
        const s = migrate(C(c.song)), x = exportMusicXML(C(s)), r2 = importMusicXML(x);
        const k = V708.jpAcc; V708.jpAcc = 0; let x0; try { x0 = exportMusicXML(migrate(C(c.song))); } finally { V708.jpAcc = k; }
        if (r2.error) return { id: c.id, err: r2.error };
        const s2 = migrate(C(r2.song)); delete s2.voxNotations;
        const shows = []; s2.measures.forEach((m, mi) => ((m.voxes || [])[0] || []).forEach((col, ci) => { if (col.accShow) shows.push(mi + ':' + ci + '=' + col.accShow); (col.adds || []).forEach((a, j) => { if (a && a.accShow) shows.push(mi + ':' + ci + '+' + j + '=' + a.accShow); }); }));
        return { id: c.id, x, acc: (x.match(/<accidental[^>]*>[^<]*<\/accidental>/g) || []), cau0: (x0.match(/cautionary="yes"/g) || []).length, p1: plan(s), p2: plan(s2), shows };
      }), cases);
      const bad = [];
      rr.forEach((r, i) => { const c = cases[i];
        if (!r || r.err) { bad.push(c.id + ' 出错 ' + J(r)); return; }
        if (J(r.acc) !== J(c.want)) bad.push(c.id + ' accidental ' + J(r.acc));
        if (J(r.p1) !== J(r.p2)) bad.push(c.id + ' 往返后简谱计划不等 ' + J(r.p1) + ' ≠ ' + J(r.p2));
        if (c.want.length && !r.shows.length) bad.push(c.id + ' 再导入没有 accShow');
        if (r.cau0) bad.push(c.id + ' V708.jpAcc=0 仍写 cautionary'); });
      const { spawnSync } = require('child_process'), PY = process.env.EXTREAD_PY || 'python3';
      const probe = spawnSync(PY, ['-c', 'import music21'], { encoding: 'utf8', env: process.env });
      let m21 = 'skip';
      if (probe.status === 0) {
        m21 = 'ok';
        rr.forEach((r, i) => { const c = cases[i]; if (!c.m21 || !r || !r.x) return;
          const f = path.join(os.tmpdir(), 'tv_v708_a4d_' + process.pid + '_' + i + '.musicxml'); fs.writeFileSync(f, r.x);
          const py = 'import sys, music21\ns = music21.converter.parse(sys.argv[1])\nprint(",".join("%s%s:%s" % (n.pitch.name, n.pitch.octave, (n.pitch.accidental is not None and n.pitch.accidental.displayStatus)) for n in s.recurse().notes))';
          const o = spawnSync(PY, ['-c', py, f], { encoding: 'utf8', env: process.env }); try { fs.unlinkSync(f); } catch (_) {}
          const t = String(o.stdout || o.stderr || '').trim(); if (!c.m21.test(t)) bad.push(c.id + ' music21 ' + t.slice(0, 160)); });
      } else if (process.env.EXTREAD_REQUIRE === '1') bad.push('music21 不可用');
      T(!bad.length, 'A4d 简谱行（accCour）引擎印的 R1 ♮ 导出 cautionary（符号按实际音高）、再导入存 accShow、切回简谱计划逐音相等；无 accCour / V708.jpAcc 置 0 不写（' + (m21 === 'skip' ? '本机无 music21，跳过' : 'music21 已核') + '）', bad.slice(0, 6).join(' | '));
    }
    if (want('A4')) {
      const pg = await pg0();
      const XSD = path.join(ctx.TESTS, 'fixtures', 'xsd', 'musicxml.xsd');
      const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tv_v708acc_'));
      let nf = 0;
      const xsdErr = xml => { const f = path.join(TMP, (nf++) + '.musicxml'); fs.writeFileSync(f, xml);
        try { execFileSync('xmllint', ['--noout', '--schema', XSD, f], { stdio: ['ignore', 'pipe', 'pipe'] }); return null; }
        catch (e) { return String(e.stderr || e.message || '').split('\n').filter(l => /error/i.test(l)).slice(0, 2).join(' | ') || 'xmllint 失败'; } };
      let r = await EV(pg, xmls => {
        const N = (d, o) => Object.assign({ dur: 4, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
        /* C 调五线谱：m1 附点四分 F♯（accShow:1）· 八分 G · 二分 F（'n'，提示还原）；m2 三连音 B('n'＋accShow:2) C D · 二分和音 C+E('n')；m3 F 'n' 连到 m4 F（续音）。
           调内自然音上的 accShow 按导入的规范形写 'n'（显式还原＋提示，同第三方导入；acc 为 '' 时再导入归一成 'n'，见下一条断言） */
        const sg = migrate({ v: 3, title: 'A4', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律1'], voxNotations: ['staff'], lyricLines: 1,
          measures: [
            { repeatStart: false, repeatEnd: false, tabs: [], voxes: [[N(4, { acc: '#', dotted: true, accShow: 1 }), N(5, { dur: 8 }), N(4, { dur: 2, acc: 'n' })]] },
            { repeatStart: false, repeatEnd: false, tabs: [], voxes: [[N(7, { dur: 8, tup: 3, acc: 'n', accShow: 2 }), N(1, { dur: 8, tup: 3, oct: 1 }), N(2, { dur: 8, tup: 3, oct: 1 }), N(1, { dur: 2, oct: 1, adds: [{ deg: 3, acc: 'n', oct: 1 }] }), N(1, { oct: 1 })]] },
            { repeatStart: false, repeatEnd: false, tabs: [], voxes: [[N(1), N(2), N(4, { dur: 2, acc: 'n', tie: true })]] },
            { repeatStart: false, repeatEnd: false, tabs: [], voxes: [[N(4, { dur: 2, acc: 'n' }), N(3, { dur: 2 })]] },
          ] });
        const strip = s2 => JSON.stringify(s2.measures.map(m => (m.voxes || []).map(cs => (cs || []).map(c => [c.deg, c.acc || '', c.oct || 0, c.accShow || 0, (c.adds || []).map(a => [a.deg, a.acc || '', a.oct || 0, a.accShow || 0])]))));
        const out = [];
        /* 归一：调内自然音 acc '' ＋ accShow → 导出 cautionary natural → 再导入 'n'＋accShow（不丢提示，印法相同） */
        const s2 = JSON.parse(JSON.stringify(sg)); s2.measures[1].voxes[0][0].acc = '';
        const r3 = importMusicXML(exportMusicXML(s2)), c3 = r3.song && r3.song.measures[1].voxes[0][0];
        out.norm = c3 ? [c3.acc, c3.accShow] : r3.error;
        [['A4 造', sg]].concat(xmls.map(([f, x]) => { const r = importMusicXML(x); return [f, r.song]; })).forEach(([nm, s1]) => {
          const x = exportMusicXML(s1), r2 = importMusicXML(x);
          const notes = [...new DOMParser().parseFromString(x, 'application/xml').querySelectorAll('note')].filter(n => n.querySelector(':scope > accidental'));
          const ORD = ['grace', 'chord', 'pitch', 'unpitched', 'rest', 'duration', 'tie', 'instrument', 'voice', 'type', 'dot', 'accidental', 'time-modification', 'stem', 'notehead', 'notehead-text', 'staff', 'beam', 'notations', 'lyric', 'play', 'listen'];
          const ordBad = notes.filter(n => { const k = [...n.children].map(c => ORD.indexOf(c.tagName)); return k.some((v, i) => i && v < k[i - 1]); }).length;
          const acc = notes.map(n => { const a = n.querySelector(':scope > accidental'); return (a.getAttribute('cautionary') === 'yes' ? 'c' : '') + (a.getAttribute('parentheses') === 'yes' ? 'p' : '') + ':' + a.textContent.trim()
            + (n.querySelector(':scope > dot') ? '·dot' : '') + (n.querySelector(':scope > time-modification') ? '·tup' : '') + (n.querySelector(':scope > chord') ? '·chord' : ''); });
          const stopAcc = [...new DOMParser().parseFromString(x, 'application/xml').querySelectorAll('note')].filter(n => n.querySelector(':scope > tie[type="stop"]') && n.querySelector(':scope > accidental')).length;
          out.push({ nm, x, acc, ordBad, stopAcc, rt: !r2.error && strip(s1) === strip(r2.song), a: strip(s1).length, b: r2.error || strip(r2.song).length });
        });
        return { out, norm: out.norm };
      }, ['st_acc_courtesy.musicxml', 'jp_acc_courtesy.musicxml'].map(f => [f, fs.readFileSync(path.join(FXN, f), 'utf8')]));
      if (r.err) { T(false, 'A4 页内出错', r.err); }
      else {
        const norm = r.norm; r = r.out;
        const s0 = r[0];
        T(J(s0.acc) === J(['c:sharp·dot', ':natural', 'cp:natural·tup', ':natural·chord', ':natural']) && s0.stopAcc === 0,
          'A4 造谱导出：accShow:1 附点音 <accidental cautionary="yes">sharp、accShow:2 三连音再加 parentheses="yes"、\'n\'（主音 / 和音附加音）写不带属性的 natural、连音线续音不写', J({ acc: s0.acc, stopAcc: s0.stopAcc }));
        T(r.every(x => !x.ordBad), 'A4 每个带 <accidental> 的 <note> 子元素按 XSD 次序（<dot> 之后、<time-modification> 之前）', J(r.map(x => [x.nm, x.ordBad])));
        const xe = r.map(x => [x.nm, xsdErr(x.x)]).filter(x => x[1]);
        T(!xe.length, 'A4 xmllint --schema（MusicXML 4.0 XSD）：造谱与两份导入谱的导出全过', J(xe));
        T(r.every(x => x.rt), 'A4 往返：导出再导入，每个音（含和音附加音）的 acc（含 \'n\'）与 accShow 逐项相等（造谱＋st / jp_acc_courtesy）', J(r.map(x => [x.nm, x.rt, x.a, x.b])));
        T(r[1] && r[1].acc.filter(a => /^c/.test(a)).length === 8 && r[1].acc.filter(a => /^cp/.test(a)).length === 1, 'A4 st_acc_courtesy 导入谱导出：cautionary 8 个（其中括号 1）', J(r[1] && r[1].acc));
        T(J(norm) === J(['n', 2]), 'A4 归一：调内自然音 acc \'\'＋accShow:2 导出 cautionary＋parentheses natural，再导入存 \'n\'＋accShow:2（与第三方导入同一规则，五线谱 / 简谱印法不变）', J(norm));
      }
    }

    /* ===== G1 G6 括号提示（g6_paren.json） ===== */
    if (want('G1')) {
      const pg = await pg0(), FX = rd(path.join(FX708, 'g6_paren.json'));
      const bad = [], geoBad = []; let lay = 0;
      for (const c of FX.cases) {
        const r = await EV(pg, PAGE_ACC, { song: c.song, exps: c.expect });
        if (r.err) { bad.push(c.id + ' 出错 ' + r.err); continue; }
        if (r.lay) lay++;
        c.expect.forEach((e, i) => {
          if (r.plan[i] !== e.staff) bad.push(c.id + ' ' + fmt(e) + ' 计划 ' + r.plan[i] + '≠' + e.staff);
          if (r.drawn[i].str !== e.staff) bad.push(c.id + ' ' + fmt(e) + ' 谱面 ' + r.drawn[i].str + '≠' + e.staff);
          if (!r.drawn[i].geo) geoBad.push(c.id + ' ' + fmt(e));
        });
      }
      T(!bad.length && lay === FX.cases.length, 'G1 同谱表两声部：另一声部严格更早印过的同号变音印 (♯)（Bravura U+E26A / U+E26B 包住）、每声部一次、同时起拍的同度音一个记号管两个符头不加括号、值不同照常印（'
        + FX.cases.length + ' 例，计划＝谱面；叠放 ' + lay + ' 例）', bad.slice(0, 8).join(' | '));
      T(!geoBad.length, 'G1 几何：左括号 · 字形 · 右括号从左到右不相交，整串右缘在符头左缘之左', geoBad.slice(0, 6).join(' | '));
      /* 回滚常量 */
      const c0 = FX.cases.find(c => c.id === 'G1a');
      const r0 = await EV(pg, ([fn, c]) => { const k = V708.g6; V708.g6 = 0; try { return (new Function('return ' + fn))()(c); } finally { V708.g6 = k; } }, [PAGE_ACC.toString(), { song: c0.song, exps: c0.expect }]);
      const lay0 = r0 && r0.plan ? r0.plan[c0.expect.findIndex(e => e.vi === 1)] : 'err';
      T(lay0 === null && r0.drawn.every(d => !/[()]/.test(d.str || '')), 'G1 回滚：V708.g6=0 时层第 2 拍 F♯ 不印（＝v70.7），谱面无括号', J(r0));
    }
  }
};
