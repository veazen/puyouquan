'use strict';
/* tv_v708mark · 版面段（版面组 B：JP1 显示半、DYN_PRE 预组合 / 括号力度、JP2 简谱跳音；规格 §2.8 / §2.9 / §2.12 / §4.1）。
   J1  按 GB 进位读简谱（临时记号管到本小节末、同级数同八度）读出的音高＝voxMidi（soundMidi，含和音）：fixtures/notation/jp_acc_carry.json（还原存成空、含 G 调小节）
       与 .musicxml（导入后切简谱）、曲库 10 首 OpenScore 谱切简谱，读错 0 处；V708.jpAcc 置 0 回到 v70.7（读错数 >0，修前红的同一口径）。
       读法只看谱面：data-g="jnum" 里印出来的变化音（主音 14.5 / 12.3 号、和音 12 / 10.5 号，和音按基线配对），级数与八度取数据（JP1 只管变化音）。
   J2  没补 ♮ 的小节 measureLayout 逐字节不变（jpAcc 开 / 关对拍；曲库 10 首切简谱＋jp_acc_carry.json），补了 ♮ 的小节只会更宽
   P1  DYN_PRE：组合力度整词画一个预组合字形（命中表逐个核 SMuFL 轮廓）、没命中的逐字母、括号力度 (pp) / (f) 用 dynamicHairpinParenthesisLeft / Right（U+E542 / E543）
       包住、谱面无「(pp)」<text>、data-dyn 存原值；记号面板力度格同一字形；V708.dynPre 置 0 回落逐字母 / 文字
   S1  JP2：fixtures/notation/jp_staccato.json 简谱行的跳音 / 顿音不是圆点——跳音 articStaccatissimoWedgeAbove、顿音 articStaccatissimoStrokeAbove（U+E4AA），
       各 4.4px 高；与同列最上一颗八度点圆心纵距 ≥4；V708.jpStacc 置 0 回落圆点 / 几何楔
   修前红：MUSETAB_URL 指 bbd10c8 的页面复跑（页面没有 V708 时按「回滚」一侧口径算）。 */
const fs = require('fs'), path = require('path');
const SEED = j => JSON.parse(fs.readFileSync(path.join(j, 'api', 'seed-library.json'), 'utf8'));

/* 页面内：渲染一首（转成全简谱）、按 GB 读谱面变化音，返回读错清单。on＝V708.jpAcc 取值（页面没有 V708 时忽略） */
function jpReadFn(arg) {
  const { song: s0, on, toJp } = arg;
  const s = migrate(JSON.parse(JSON.stringify(s0)));
  if (toJp) { delete s.voxNotations; delete s.voxDual; delete s.voxLayer; if (s.mixer) for (const k in s.mixer) if (s.mixer[k] && s.mixer[k].lay != null) delete s.mixer[k].lay; }
  const hasV = typeof V708 === 'object', old = hasV ? V708.jpAcc : null;
  if (hasV && on != null) V708.jpAcc = on;
  const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
  let out;
  try {
    loadSong(s); window.__pyqGeom = true;
    try { renderOffscreen({ song, target: sv, paperW: 870 }); } finally { window.__pyqGeom = false; }
    const G = {}; sv.querySelectorAll('text[data-g="jnum"]').forEach(t => { const k = t.getAttribute('data-gq'); (G[k] = G[k] || []).push(t); });
    const A2 = { '♯': '#', '♭': 'b', '×': 'x', '♭♭': 'bb', '♮': 'n' }, fsz = t => +t.getAttribute('font-size');
    const bad = []; let n = 0, nAcc = 0;
    song.measures.forEach((m, mi) => (m.voxes || []).forEach((cols, vi) => {
      const tab = {};
      (cols || []).forEach((c, ci) => {
        if (!c || !c.deg) return;
        const T = G[vi + ':' + mi + ':' + ci] || [], accs = T.filter(t => A2[t.textContent] != null);
        const mainA = accs.find(t => fsz(t) === 14.5 || fsz(t) === 12.3), addD = T.filter(t => fsz(t) === 15);
        const notes = [{ who: 'main', n: c, sym: mainA ? mainA.textContent : '' }];
        (c.adds || []).filter(a => a && a.deg).forEach((a, k) => { const d = addD[k], y = d ? +d.getAttribute('y') : NaN;
          const aa = accs.find(t => (fsz(t) === 12 || fsz(t) === 10.5) && Math.abs(+t.getAttribute('y') - (y - 1.5)) < 0.06); notes.push({ who: k, n: a, sym: aa ? aa.textContent : '' }); });
        notes.forEach(({ who, n: x, sym }) => {
          const key = x.deg + ':' + (x.oct || 0);
          if (sym) { tab[key] = A2[sym]; nAcc++; }
          const rd = sym ? A2[sym] : (tab[key] || ''); n++;
          if (soundMidi({ deg: x.deg, acc: rd, oct: x.oct || 0 }, mi) !== soundMidi(x, mi)) bad.push((mi + 1) + '.' + (ci + 1) + (who === 'main' ? '' : '[' + who + ']') + '@' + vi + ' 印' + (sym || '无') + ' 数据' + (x.acc || '空'));
        });
      });
    }));
    out = { n, nAcc, bad };
  } catch (e) { out = { err: String(e && e.stack || e).slice(0, 500) }; }
  finally { sv.remove(); if (hasV && on != null) V708.jpAcc = old; }
  return out;
}
/* 页面内：逐小节 measureLayout（jpAcc 开 / 关），转全简谱；返回 {same:[…], wider:[…], bad:[…]} */
function jpLayFn(arg) {
  const { song: s0 } = arg;
  if (typeof V708 !== 'object' || typeof jpAccPlanAt !== 'function') return { na: true };
  const s = migrate(JSON.parse(JSON.stringify(s0))); delete s.voxNotations; delete s.voxDual; delete s.voxLayer;
  loadSong(s);
  const old = V708.jpAcc, res = { same: 0, wider: 0, bad: [] };
  try {
    song.measures.forEach((m, mi) => {
      V708.jpAcc = 1; const a = JSON.stringify(measureLayout(m)), plan = (m.voxes || []).map((_, vi) => jpAccPlanAt(mi, vi));
      V708.jpAcc = 0; const b = JSON.stringify(measureLayout(m));
      const added = plan.some((P, vi) => (P || []).some((e, ci) => e.some(x => x.who === 'main' && !(((m.voxes[vi] || [])[ci]) || {}).acc)));
      if (!added) { if (a === b) res.same++; else res.bad.push('第' + (mi + 1) + '小节没补 ♮ 却变了'); }
      else { const wa = JSON.parse(a).w, wb = JSON.parse(b).w; if (wa >= wb - 1e-9) res.wider++; else res.bad.push('第' + (mi + 1) + '小节补了 ♮ 反而变窄 ' + wa + '<' + wb); }
    });
  } finally { V708.jpAcc = old; }
  return res;
}

module.exports = {
  seg: 'mark_lay', owner: '版面组', ids: ['J1', 'J2', 'P1', 'S1'],
  run: async ctx => {
    const { T, J, EV } = ctx;
    const need = ['J1', 'J2', 'P1', 'S1'].some(ctx.want);
    if (!need) return;
    const { pg } = await ctx.open('x=1');
    const hasV = await EV(pg, () => typeof V708 === 'object');
    const carryJ = JSON.parse(fs.readFileSync(path.join(ctx.FXN, 'jp_acc_carry.json'), 'utf8'));
    const carryX = fs.readFileSync(path.join(ctx.FXN, 'jp_acc_carry.musicxml'), 'utf8');
    const LIB = SEED(ctx.ROOT).filter(x => /^lib-os-/.test(x.id));

    if (ctx.want('J1')) {
      const rj = await EV(pg, jpReadFn, { song: carryJ, toJp: false });
      const imp = await EV(pg, x => { const im = importMusicXML(x); return im && im.song ? im.song : null; }, carryX);
      const rx = imp ? await EV(pg, jpReadFn, { song: imp, toJp: true }) : { err: '导入失败' };
      const lib = [];
      for (const e of LIB) { const r = await EV(pg, jpReadFn, { song: e.data, toJp: true }); lib.push({ t: e.title, r }); }
      const nLib = lib.reduce((a, x) => a + (x.r.bad ? x.r.bad.length : 999), 0), nNote = lib.reduce((a, x) => a + (x.r.n || 0), 0);
      /* 回滚对拍：V708.jpAcc＝0 时读错回到 v70.7（证明 diff 只来自这一项）；页面没有 V708（修前）时这一侧不跑 */
      let off = null;
      if (hasV) { const r0 = await EV(pg, jpReadFn, { song: carryJ, toJp: false, on: 0 }); let l0 = 0;
        for (const e of LIB) { const r = await EV(pg, jpReadFn, { song: e.data, toJp: true, on: 0 }); l0 += r.bad ? r.bad.length : 0; }
        off = { carry: r0.bad ? r0.bad.length : null, lib: l0 }; }
      T(!rj.err && rj.bad.length === 0 && rj.n >= 30, 'J1a jp_acc_carry.json（还原存成空、含 G 调）按 GB 进位读谱面＝soundMidi：读错 0（v70.7 为 10）', J(rj.err ? rj : { n: rj.n, bad: rj.bad }));
      T(!rx.err && rx.bad.length === 0 && rx.n >= 25, 'J1b jp_acc_carry.musicxml 导入后切简谱：读错 0（v70.7 为 9）', J(rx.err ? rx : { n: rx.n, bad: rx.bad }));
      T(lib.length === 10 && nLib === 0 && nNote > 1000, 'J1c 曲库 10 首 OpenScore 谱切简谱（' + nNote + ' 音含和音）按 GB 读：读错 0', J(lib.filter(x => !x.r.bad || x.r.bad.length).map(x => ({ t: x.t, n: x.r.bad ? x.r.bad.length : x.r.err, ex: (x.r.bad || []).slice(0, 4) }))));
      if (off) T(off.carry >= 10 && off.lib > 0, 'J1d 回滚：V708.jpAcc＝0 时读错回到 v70.7（jp_acc_carry ' + off.carry + '、曲库 ' + off.lib + ' 处）', J(off));
      ctx.note('J1 曲库切简谱读错（修后 / V708.jpAcc＝0）：' + nLib + ' / ' + (off ? off.lib : '—'));
    }
    if (ctx.want('J2')) {
      if (!hasV) T(false, 'J2 没补 ♮ 的小节列宽不变（页面无 V708 / jpAccPlanAt：修前不存在）', 'na');
      else {
        const rs = [await EV(pg, jpLayFn, { song: carryJ })];
        for (const e of LIB) rs.push(await EV(pg, jpLayFn, { song: e.data }));
        const bad = rs.flatMap(r => r.bad || [r.err || 'na']), same = rs.reduce((a, r) => a + (r.same || 0), 0), wider = rs.reduce((a, r) => a + (r.wider || 0), 0);
        T(!bad.length && same > 100 && wider >= 6, 'J2 没补 ♮ 的小节 measureLayout 与 jpAcc 关时逐字节相同（' + same + ' 小节），补了 ♮ 的 ' + wider + ' 小节只变宽', J(bad.slice(0, 6)));
      }
    }
    if (ctx.want('P1')) {
      const r = await EV(pg, () => {
        const WORDS = ['pp', 'ppp', 'mp', 'mf', 'ff', 'fff', 'fp', 'fz', 'sf', 'sfp', 'sfz', 'sffz', 'rf', 'rfz', 'pf', 'p', 'f', 'n', '(pp)', '(f)', '(mf)', '(sfz)'];
        const V = (deg, dyn) => ({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false, dyn });
        const meas = []; for (let i = 0; i < WORDS.length; i += 4) meas.push({ tabs: [], voxes: [WORDS.slice(i, i + 4).concat(['', '', '']).slice(0, 4).map((w, k) => w ? V(1 + k, w) : V(1 + k))] });
        const mk = nt => ({ v: 3, title: 'P1', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: [nt], lyricLines: 0, measures: JSON.parse(JSON.stringify(meas)) });
        const PRE = { pp: 'dynamicPP', ppp: 'dynamicPPP', mp: 'dynamicMP', mf: 'dynamicMF', ff: 'dynamicFF', fff: 'dynamicFFF', fp: 'dynamicFortePiano', fz: 'dynamicForzando', sf: 'dynamicSforzando1', sfp: 'dynamicSforzandoPiano', sfz: 'dynamicSforzato', sffz: 'dynamicSforzatoFF', rf: 'dynamicRinforzando1', rfz: 'dynamicRinforzando2', pf: 'dynamicPF' };
        const LET = { p: 'dynamicPiano', m: 'dynamicMezzo', f: 'dynamicForte', s: 'dynamicSforzando', z: 'dynamicZ', r: 'dynamicRinforzando', n: 'dynamicNiente' };
        const want = w => { const par = /^\(.*\)$/.test(w), core = par ? w.slice(1, -1) : w, nm = PRE[core] ? [PRE[core]] : [...core].map(ch => LET[ch]); return par ? ['dynamicHairpinParenthesisLeft'].concat(nm, ['dynamicHairpinParenthesisRight']) : nm; };
        const one = nt => { const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
          renderOffscreen({ song: migrate(mk(nt)), target: sv, paperW: 870 });
          const gs = [...sv.querySelectorAll('g[data-dyn]')], got = {}; gs.forEach(g => { got[g.getAttribute('data-dyn')] = [...g.querySelectorAll('path')].map(p => p.getAttribute('d')); });
          const bad = WORDS.filter(w => { const nm = want(w), d = got[w]; return !d || !nm.every(x => SMUFL[x]) || d.length !== nm.length || d.some((x, i) => x !== SMUFL[nm[i]].d); });
          const txt = [...sv.querySelectorAll('text')].filter(t => /^\(?[pmfszrn]+\)?$/.test(t.textContent.trim())).map(t => t.textContent);
          sv.remove(); return { bad, txt, n: gs.length }; };
        const st = one('staff'), jp = one('jianpu');
        const pqt = typeof PQT === 'object' && PQT['dyn-pp'] ? PQT['dyn-pp'][1].includes(SMUFL.dynamicPP ? SMUFL.dynamicPP.d : '@@') : false;
        let off = null;
        if (typeof V708 === 'object') { V708.dynPre = 0; try { const o = one('staff'); off = { bad: o.bad.length, parenTxt: o.txt.filter(t => /^\(/.test(t)).length }; } finally { V708.dynPre = 1; } }
        return { st, jp, pqt, off };
      });
      T(!r.err && r.st.bad.length === 0 && r.st.txt.length === 0 && r.st.n === 22, 'P1a 五线谱：15 个组合力度整词一个预组合字形、p / f / n 逐字母、(pp) (f) (mf) (sfz) 用 U+E542 / E543 包住，data-dyn 存原值、谱面无同名 <text>', J(r.err ? r : r.st));
      T(!r.err && r.jp.bad.length === 0 && r.jp.txt.length === 0 && r.jp.n === 22, 'P1b 简谱行同上（同一个 dynGlyphSVG）', J(r.err ? r : r.jp));
      T(!r.err && r.pqt, 'P1c 记号面板力度格（PQT dyn-pp）与谱面同一预组合字形', J(r.err ? r : { pqt: r.pqt }));
      if (r.off) T(r.off.bad > 0 && r.off.parenTxt === 4, 'P1d 回滚：V708.dynPre＝0 时组合力度回到逐字母、括号力度回到文字（4 处）', J(r.off));
    }
    if (ctx.want('S1')) {
      const sj = JSON.parse(fs.readFileSync(path.join(ctx.FXN, 'jp_staccato.json'), 'utf8'));
      const run = on => EV(pg, a => {
        const hasV = typeof V708 === 'object', old = hasV ? V708.jpStacc : null; if (hasV && a.on != null) V708.jpStacc = a.on;
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
        try {
          window.__pyqGeom = true; try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(a.s))), target: sv, paperW: 870 }); } finally { window.__pyqGeom = false; }
          const W = SMUFL.articStaccatissimoWedgeAbove, K = SMUFL.articStaccatissimoStrokeAbove;
          const arts = [...sv.querySelectorAll('[data-g="artic"]')], dots = [...sv.querySelectorAll('circle[data-g="jmark"]')];
          const cy = e => { const b = e.getBBox(), m = e.transform && e.transform.baseVal && e.transform.baseVal.consolidate(); const M = m ? m.matrix : { a: 1, d: 1, e: 0, f: 0 }; return { y0: b.y * M.d + M.f, y1: (b.y + b.height) * M.d + M.f }; };
          const res = arts.map(e => { const k = e.getAttribute('data-gq'), b = cy(e), c = (b.y0 + b.y1) / 2;
            const dd = dots.filter(o => o.getAttribute('data-gq') === k).map(o => Math.abs(+o.getAttribute('cy') - c));
            return { k, tag: e.tagName.toLowerCase(), kind: e.getAttribute('d') === (W && W.d) ? 'wedge' : e.getAttribute('d') === (K && K.d) ? 'stroke' : e.tagName.toLowerCase(), h: +(b.y1 - b.y0).toFixed(2), v: dd.length ? +Math.min(...dd).toFixed(2) : -1 }; });
          return res;
        } finally { sv.remove(); if (hasV && a.on != null) V708.jpStacc = old; }
      }, { s: sj, on });
      const r = await run(null);
      const exp = { stacc: 0, stcc: 0 }; sj.measures.forEach(m => m.voxes[0].forEach(c => { if (c.artic === 'stacc') exp.stacc++; if (c.artic === 'staccatissimo') exp.stcc++; }));
      const ok = Array.isArray(r) && r.length === exp.stacc + exp.stcc && !r.some(x => x.tag === 'circle') && r.filter(x => x.kind === 'wedge').length === exp.stacc && r.filter(x => x.kind === 'stroke').length === exp.stcc
        && r.every(x => Math.abs(x.h - 4.4) < 0.15 && (x.v < 0 || x.v >= 4));
      T(ok, 'S1a jp_staccato：简谱跳音 ' + exp.stacc + ' 个是 articStaccatissimoWedgeAbove、顿音 ' + exp.stcc + ' 个是 articStaccatissimoStrokeAbove（4.4px 高），没有圆点，与同列八度点圆心纵距 ≥4', J(Array.isArray(r) ? r.filter(x => x.tag === 'circle' || (x.v >= 0 && x.v < 4) || Math.abs(x.h - 4.4) >= 0.15).slice(0, 6).concat([{ n: r.length }]) : r));
      if (hasV) { const r0 = await run(0); T(Array.isArray(r0) && r0.filter(x => x.tag === 'circle').length === exp.stacc, 'S1b 回滚：V708.jpStacc＝0 时跳音回到 r1.6 圆点（' + exp.stacc + ' 个）', J(Array.isArray(r0) ? { circle: r0.filter(x => x.tag === 'circle').length } : r0)); }
    }
  }
};
