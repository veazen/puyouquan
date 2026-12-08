'use strict';
/* tv_v708fn · 和弦引擎段 C1（和弦引擎组 C1，v70.8b：FN1 转调段级数 / FN2 降号调借用和弦方案二；规格 docs/spec-2026-12-v708.md §2.13 / §2.14 / §4.1 F1 F2）。
   F1  转调夹具 fixtures/v708/fn_key.json（真调号 1=G、keyToSig='text' 的 1=E♭、1=♭D）：
       F1a 逐小节谱面级数串（读渲染的和弦框文字）＝夹具期望；F1b 框宽＝vcDispW(name, mi)＝按期望级数串独立算的宽（不信被测函数）；
       F1c 排版：layoutSystems 里 measureLayout 查 FN_KT 表的宽＝表外按 keyAt 现算的宽，♭D 段四个 A 的小节比 V708.fnKey＝0 时宽（框按 ♭6 量）；
       F1d 构建器按新调（新外壳：1=X、级数格音名、格上功能色标的和弦、调外行、级数直写；旧外壳：标题 1=X、级数格音名、自定义框级数直写）；ckKeyOf 六线谱行＝本小节调＋本轨夹位差；
       F1e 回滚：V708.fnKey＝0 谱面级数＝按谱首调（＝v70.8a）；F1f 全谱无 keyTo 走快路径：开 / 关 fnKey 谱面 SVG 逐字节相同
   F2  12 调（KEY_LIST）× 进行（♭2 ♭3 ♭6 ♭7、副属、♯4°7 ♯4ø7 ♯5°7 ♯1°7 ♯2°7、斜线转位、♭5⁷ / ♭2⁷ 三全音替代）：
       F2a 14 个调（含 ♭D ♭G）各自显示的级数串＝功能惯例；F2b 从 12 个调起连换 11 次级数不变；F2c 12 次回原调和弦名逐字节不变、C↔♭D / ♭A / F♯ 等往返名不变；
       F2d 锚点（tv_chordsys T2 的 E7/A♭＝3⁷/♭6、E7/G♯＝3⁷/♯5 不变；♭D 的 A＝♭6、G7＝♭5⁷、Gdim7＝♯4dim7、G♭m/A＝4m/♭6；C 调 G♭m/A 不出 𝄫7）；
       F2e 构建器调外行（借用 / 副属）的标签＝谱面级数（14 个调）；F2f 夹具 fixtures/notation/fn_audit_func.json：C 调级数串＝v70.7、连换 11 次与往返不变
       （E7/A♭ 除外：♭6 要写 B𝄫 的调里它与 E7/G♯ 落成同一个名字，方案二不扩值域、保不住，只断言音高）；F2g 回滚 V708.fnDn＝0＝字母定级（连换必有不一致）；
       F2h 取舍钉住（v70.8.1 审核修 compat M3 / 验收 F1）：按升号拼的 ♯1 / ♯4 / ♯5 非减和弦经 ♭D / ♭A 往返改写成降号写法（C 调 F♯7 → G♭7，音高不变），减 / 半减不变。
   修前红：MUSETAB_URL＝v708b-base 页跑 21 条红 19——F1e（回滚口径：修前页本来就按谱首调）与页面错误项本就成立；F1f 在修前页只因缺 fnKeyTab 而红（谱面 SVG 本就开关相同）；
   F2d 的 C 调锚点、F2f 的 C 调级数串修前也对，红在 ♭D 等调的锚点与连换上。
   变异实证：去掉 keyAt 传参（渲染 / vcDispW / measureLayout / ckKeyOf / 构建器各一处）→ F1 红；去掉 chordFnDn（chordDegree / shiftChordName 回字母级）→ F2 红。 */
const fs = require('fs'), path = require('path');
const KEYS12 = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const KEYS14 = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/* 进行：[级, 升降, 后缀, 斜线低音 [级, 升降] | null, 期望级数串]——名字由被测页 degSpell 按各调拼（与构建器同源，含 keySpell 退回写法） */
const PROG = [
  [1, 0, '', null, '1'], [2, -1, '', null, 'b2'], [3, -1, '', null, 'b3'], [6, -1, '', null, 'b6'], [7, -1, '', null, 'b7'],
  [2, 0, '7', null, '27'], [6, 0, '7', null, '67'], [3, 0, '7', null, '37'], [7, 0, '7', null, '77'], [1, 0, '7', null, '17'],
  [4, 1, 'dim7', null, '#4dim7'], [4, 1, 'm7b5', null, '#4m7b5'], [5, 1, 'dim7', null, '#5dim7'], [1, 1, 'dim7', null, '#1dim7'], [2, 1, 'dim7', null, '#2dim7'],
  [5, -1, '7', null, 'b57'], [2, -1, '7', null, 'b27'], [6, -1, 'maj7', null, 'b6maj7'], [7, -1, '7', null, 'b77'], [4, 0, 'm', null, '4m'], [7, 0, 'dim', null, '7dim'],
  [1, 0, '', [3, 0], '1/3'], [5, 0, '', [7, 0], '5/7'], [6, 0, 'm', [5, 0], '6m/5'], [2, 0, '', [4, 1], '2/#4'], [3, 0, '7', [5, 1], '37/#5'],
  [4, 0, 'm', [6, -1], '4m/b6'], [6, -1, '', [1, 0], 'b6/1'], [3, -1, '', [5, 0], 'b3/5'], [7, -1, '', [2, 0], 'b7/2'], [5, -1, '7', [7, -1], 'b57/b7'], [1, 0, '', [7, -1], '1/b7']
];
module.exports = {
  seg: 'fn_key', owner: '和弦引擎组 C1', ids: ['F1', 'F2'],
  run: async ctx => {
    const { T, want, open, EV, J } = ctx;
    const FX = JSON.parse(fs.readFileSync(path.join(ctx.FX708, 'fn_key.json'), 'utf8')).cases[0];
    const AUD = JSON.parse(fs.readFileSync(path.join(ctx.FXN, 'fn_audit_func.json'), 'utf8'));
    const E = FX.expect;
    /* 和弦框宽的独立算式（同 vcDispW 的字宽表：/ # b 1 i l j . 记 5.5，其余 8，外加 13）——按夹具期望的级数串算，不调被测函数 */
    const expW = s => 13 + [...s].reduce((a, ch) => a + (/[\/#b1ilj.]/.test(ch) ? 5.5 : 8), 0);
    const HELP = () => {
      window.__load = s => { loadSong(migrate(JSON.parse(s))); undoStack.length = 0; redoStack.length = 0; try { closeModal(); } catch (_) {} render(); return true; };
      window.__shut = () => { try { if (typeof ckEnd === 'function') ckEnd(true); } catch (_) {} try { closePop(); } catch (_) {} try { closeModal(); } catch (_) {} };
      window.__sel = (mi, ci) => { sel = { mi, row: 'vox', vi: 0, ci, si: 1, q: 0 }; selRange = null; render(); const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); return true; };
      window.__norm = t => String(t || '').replace(/♭/g, 'b').replace(/♯/g, '#').replace(/\s+/g, '');
      /* 谱面上每个和弦框：{mi, ci, nm 和弦名, t 框内文字（♭♯ 归一）, w 框宽} */
      window.__boxes = () => [...document.querySelectorAll('#score g[data-vchord]')].map(g => { const p = g.dataset.vchord.split(':').map(Number), t = g.querySelector('text'), r = g.querySelector('rect');
        const c = ((song.measures[p[0]].voxes || [])[p[2]] || [])[p[1]] || {}; return { mi: p[0], ci: p[1], nm: c.chord || '', t: t ? __norm(t.textContent) : null, w: r ? +r.getAttribute('width') : null }; });
      return true;
    };
    const S1 = JSON.stringify(FX.song);

    if (want('F1')) {
      const { pg } = await open('x=1');
      await EV(pg, HELP);
      const r = await EV(pg, S1 => {
        __load(S1); const o = {};
        const has = typeof fnKeyAt === 'function' && typeof fnKeyTab === 'function';   /* 修前页（v708b-base）没有这两个函数：照跑，断言红在具体项上 */
        o.keys = song.measures.map((m, mi) => has ? fnKeyAt(mi) : null); o.keyAt = song.measures.map((m, mi) => keyAt(mi)); o.sig = song.measures.map((m, mi) => keySigAt(mi));
        o.box = __boxes();
        o.vw = o.box.map(b => +vcDispW(b.nm, b.mi).toFixed(1));
        /* F1c：layoutSystems 期间的查表路径（FN_KT＝fnKeyTab()，同 layoutSystems 开头）vs 表外按 keyAt 现算；V708.fnKey＝0 的宽 */
        if (has) { const f0 = FN_KT; FN_KT = fnKeyTab(); o.tab = !!(FN_KT.k && FN_KT.mi.get(song.measures[8]) === 8); o.wIn = song.measures.map(m => measureLayout(m).w); FN_KT = f0; }
        else { o.tab = false; o.wIn = song.measures.map(m => measureLayout(m).w); }
        o.wOut = song.measures.map(m => measureLayout(m).w); o.nSys = layoutSystems().length;
        V708.fnKey = 0; o.wOff = song.measures.map(m => measureLayout(m).w); render();
        o.boxOff = __boxes().map(b => ({ mi: b.mi, t: b.t, want: __norm(chordDegree(b.nm, song.key)) }));
        V708.fnKey = 1; render();
        return o;
      }, S1);
      if (r.err) T(false, 'F1 页面执行', r.err);
      else {
        T(J(r.keys) === J(E.keys) && J(r.keyAt) === J(E.keys) && J(r.sig) === J(E.sig), 'F1 夹具：fnKeyAt＝keyAt 逐小节调（含 keyToSig=text 的 1=E♭，调号 keySigAt 仍是 G）', J({ keys: r.keys, sig: r.sig }));
        const got = E.deg.map(() => []); (r.box || []).forEach(b => { got[b.mi][b.ci] = b.t; });
        T(J(got) === J(E.deg), 'F1a 谱面级数逐小节按本小节调：' + E.deg.map(x => x.join(' ')).join(' | ') + '（v70.8a：' + E.deg708a.map(x => x.join(' ')).join(' | ') + '）', J(got));
        const wBad = (r.box || []).map((b, i) => ({ b, want: expW(E.deg[b.mi][b.ci]), vw: r.vw[i] })).filter(x => Math.abs(x.b.w - x.want) > 0.05 || Math.abs(x.vw - x.want) > 0.05);
        T((r.box || []).length === 20 && !wBad.length, 'F1b 和弦框宽＝vcDispW(name, mi)＝按本小节级数串量的宽（20 个框）', J({ n: (r.box || []).length, bad: wBad.slice(0, 4) }));
        const layBad = r.wIn.map((w, mi) => Math.abs(w - r.wOut[mi]) > 1e-6 ? mi : null).filter(x => x != null);
        T(r.tab && r.nSys > 0 && !layBad.length && r.wIn[8] - r.wOff[8] > 5 && Math.abs(r.wIn[0] - r.wOff[0]) < 1e-6 && Math.abs(r.wIn[1] - r.wOff[1]) < 1e-6,
          'F1c 排版查表：layoutSystems 期间 measureLayout 查 FN_KT 表的宽＝表外按 keyAt 现算；♭D 段 4 个 A 的小节按 ♭6 量宽（比 fnKey＝0 宽 >5）、C 段小节不变', J({ tab: r.tab, layBad, in: r.wIn, out: r.wOut, off: r.wOff }));
        const offBad = (r.boxOff || []).filter(b => b.t !== b.want);
        T((r.boxOff || []).length === 20 && !offBad.length, 'F1e 回滚：V708.fnKey＝0 谱面级数一律按谱首调（＝v70.8a）', J(offBad.slice(0, 4)));
      }
      /* F1d 构建器（新外壳）：m3（1=G）/ m5（1=E♭ 标注式）/ m7（1=♭D）打开级数构建器 */
      const bl = await EV(pg, S1 => { __load(S1); const o = {};
        for (const mi of [2, 4, 6]) { __shut(); __sel(mi, 0); chordOpen({ src: 't' });
          const pm = document.getElementById('popmenu'); if (!pm) { o[mi] = null; continue; }
          const btn = [...pm.querySelectorAll('[data-vd]')].filter(x => +x.dataset.vd >= 0);
          o[mi] = { key: ((pm.querySelector('#ck-key') || {}).textContent || '').trim(), grid: btn.map(x => (x.querySelector('small') || {}).textContent).join(' '),
            kin: btn.map(x => (x.getAttribute('title') || '').split(' · ')[0]).join(' '), fn: btn.filter(x => x.dataset.fn).length,
            out: [...pm.querySelectorAll('#ck-out [data-ckx]')].map(x => x.dataset.ckx).join(' ') }; }
        __shut();
        const tab = createSong('guitar', { title: 't', key: 'C', beats: 4, unit: 4, nMea: 3, nTab: 2, nVox: 1, lyr: 0 }); tab.measures[1].keyTo = 'G'; tab.capo = 0; tab.tabCapos = [0, 2];
        loadSong(tab); render();
        o.ck = [ckKeyOf({ row: 'vox', mi: 1, vi: 0, ci: 0 }), ckKeyOf({ row: 'tab', mi: 1, vi: 0, ci: 0 }), ckKeyOf({ row: 'tab', mi: 1, vi: 1, ci: 0 }), ckKeyOf({ row: 'tab', mi: 0, vi: 1, ci: 0 }), ckKeyOf({ row: 'vox', mi: 0, vi: 0, ci: 0 })];
        o.chk = [chordNameCheck('57', typeof fnKeyAt === 'function' ? fnKeyAt(1) : 'G').name, chordNameCheck('57').name];
        return o; }, S1);
      const okB = mi => bl[mi] && bl[mi].key === '1=' + E.keys[mi] && bl[mi].grid === E.grid[mi];
      T(!bl.err && okB(2) && okB(4) && okB(6), 'F1d 新外壳构建器：头部 1=G / 1=E♭ / 1=♭D、级数格音名按本小节调（' + E.grid['2'] + '）', J(bl));
      T(!bl.err && bl[2] && bl[2].kin === E.kin['2'] && bl[2].fn === 7 && bl[6] && bl[6].kin === E.kin['6'] && bl[6].fn === 7, 'F1d 调内功能条：级数格 7 格都带功能色标、色标对应的和弦按本小节调（' + E.kin['2'] + '）', J(bl && [bl[2], bl[6]]));
      T(!bl.err && bl[2] && bl[2].out === E.out['2'] && bl[6] && bl[6].out === E.out['6'], 'F1d 调外行（副属 / 借用）按本小节调：1=G「' + E.out['2'] + '」、1=♭D「' + E.out['6'] + '」', J(bl && [bl[2] && bl[2].out, bl[6] && bl[6].out]));
      T(!bl.err && J(bl.ck) === J(['G', 'G', 'F', 'Bb', 'C']) && J(bl.chk) === J(['D7', 'G7']), 'F1d ckKeyOf：简谱行＝本小节调，六线谱行＝本小节调＋本轨夹位差（转 1=G 后夹 2 品的轨 1=F）；chordNameCheck 级数直写按传入的调', J({ ck: bl.ck, chk: bl.chk }));
      /* 新外壳 #ck-in 级数直写：m3 写 57＝D7、m5 写 4＝A♭、m7 写 b6＝A（B𝄫 的退回写法） */
      const typed = {};
      for (const mi of ['2', '4', '6']) {
        await EV(pg, ([S1, mi]) => { __load(S1); __shut(); __sel(+mi, 0); chordOpen({ src: 't' }); return true; }, [S1, mi]);
        try { await pg.fill('#popmenu #ck-in', E.typed[mi][0]); await pg.press('#popmenu #ck-in', 'Enter'); await pg.waitForTimeout(80); } catch (e) { typed[mi] = 'ERR ' + e.message.slice(0, 80); continue; }
        typed[mi] = await EV(pg, mi => (song.measures[+mi].voxes[0][0].chord || ''), mi);
      }
      T(typed['2'] === E.typed['2'][1] && typed['4'] === E.typed['4'][1] && typed['6'] === E.typed['6'][1], 'F1d 新外壳级数直写按本小节调：m3 写 57＝D7、m5 写 4＝A♭（标注式转调）、m7 写 b6＝A', J(typed));
      await EV(pg, () => { __shut(); return true; });

      /* 旧外壳（?shell=classic）构建器：同一引擎，转调小节随之改（规格 §2.13） */
      const { pg: pc } = await open('shell=classic');
      await EV(pc, HELP);
      const ob = await EV(pc, S1 => { __load(S1); const o = {};
        for (const mi of [0, 2, 6]) { __shut(); __sel(mi, 0); showVoxChordMenu(300, 120);
          const pm = document.getElementById('popmenu'); if (!pm) { o[mi] = null; continue; }
          o[mi] = { head: ((pm.querySelector('.pm-drag') || {}).textContent || '').replace(/\s+/g, ' ').trim(), grid: [...pm.querySelectorAll('[data-vd]')].filter(x => +x.dataset.vd >= 0).map(x => (x.querySelector('small') || {}).textContent).join(' '),
            bass: ((pm.querySelector('[data-vb="10"] small') || {}).textContent || ''), custom: !!pm.querySelector('#vc-custom') }; }
        return o; }, S1);
      const okO = (mi, k, g) => ob[mi] && ob[mi].head.includes('1=' + k) && ob[mi].grid === g;
      T(!ob.err && okO(0, 'C', 'C D E F G A B') && okO(2, 'G', E.grid['2']) && okO(6, 'Db', E.grid['6']) && ob[2].bass === 'F' && ob[6].bass === 'Cb',
        'F1d 旧外壳构建器：标题 1=X、级数格音名、转位低音 /b7 按本小节调（m1 1=C 不变；m3 1=G 的 /b7＝F；m7 1=♭D 的 /b7＝C♭）', J(ob));
      let otyped = null;
      if (ob[2] && ob[2].custom) {
        await EV(pc, S1 => { __load(S1); __shut(); __sel(2, 1); showVoxChordMenu(300, 120); return true; }, S1);
        try { await pc.fill('#popmenu #vc-custom', '27'); await pc.click('#popmenu #vc-ok'); await pc.waitForTimeout(80); otyped = await EV(pc, () => song.measures[2].voxes[0][1].chord || ''); } catch (e) { otyped = 'ERR ' + e.message.slice(0, 80); }
      }
      T(otyped === 'A7', 'F1d 旧外壳自定义框级数直写按本小节调：1=G 写 27＝A7', J({ otyped, custom: ob[2] && ob[2].custom }));
      await EV(pc, () => { __shut(); return true; });

      /* F1f 快路径：全谱无 keyTo（fn_audit_func）开 / 关 fnKey 谱面 SVG 逐字节相同；表为空 */
      const fp = await EV(pg, A => { __load(A); const k0 = typeof fnKeyTab === 'function' ? fnKeyTab() : {}; const a = document.getElementById('score').innerHTML;
        V708.fnKey = 0; render(); const b = document.getElementById('score').innerHTML; V708.fnKey = 1; render();
        return { k: k0.k, eq: a === b, n: a.length, boxes: __boxes().length }; }, JSON.stringify(AUD));
      T(!fp.err && fp.k === null && fp.eq && fp.boxes === 34, 'F1f 全谱无 keyTo 走快路径（FN_KT 表为空）：开 / 关 V708.fnKey 谱面 SVG 逐字节相同（34 个和弦框）', J(fp));
    }

    if (want('F2')) {
      const { pg } = await open('x=1');
      await EV(pg, HELP);
      const r = await EV(pg, ({ PROG, KEYS12, KEYS14 }) => {
        const nm = (K, it) => degSpell(K, it[0], it[1]) + it[2] + (it[3] ? '/' + degSpell(K, it[3][0], it[3][1]) : '');
        const o = { disp: [], chain: [], drift: [], rt: [], pitch: [] };
        /* F2a 14 个调各自显示 */
        KEYS14.forEach(K => PROG.forEach(it => { const n = nm(K, it), d = chordDegree(n, K); if (d !== it[4]) o.disp.push(K + ':' + n + '=' + d + '≠' + it[4]); }));
        const PCS = n => { const m = /^([A-G](?:#|b)?)[^/]*(?:\/([A-G](?:#|b)?))?$/.exec(n); return [KEY_PC[m[1]], m[2] ? KEY_PC[m[2]] : null]; };
        const mk = K => { loadSong(createSong('guitar', { title: 'f2', beats: 4, unit: 4, key: K, nMea: PROG.length, nTab: 0, nVox: 1, lyr: 0 })); PROG.forEach((it, i) => { song.measures[i].voxes[0][0].chord = nm(K, it); }); };
        const names = () => song.measures.map(m => m.voxes[0][0].chord);
        /* F2b 从 12 个调起连换 11 次级数不变（音高同步核）；F2c 第 12 次回原调名不漂 */
        KEYS12.forEach(K => { mk(K); const n0 = names();
          for (let i = 1; i <= 12; i++) { transposeSong(song, 1); const n = names();
            n.forEach((x, j) => { const a = PCS(n0[j]), b = PCS(x); if ((a[0] + i) % 12 !== b[0] || (a[1] != null && (a[1] + i) % 12 !== b[1])) o.pitch.push(K + '+' + i + ':' + x); });
            if (i <= 11) n.forEach((x, j) => { const d = chordDegree(x); if (d !== PROG[j][4]) o.chain.push(K + '→' + song.key + ':' + n0[j] + '→' + x + '=' + d + '≠' + PROG[j][4]); }); }
          if (song.key === K) names().forEach((x, j) => { if (x !== n0[j]) o.drift.push(K + ':' + n0[j] + '→' + x); });
          else o.drift12skip = (o.drift12skip || []).concat(K + '→' + song.key); });
        /* 往返：每个调 × 1–11 个半音，回到同名调时和弦名逐字节不变 */
        KEYS12.forEach(K => { for (let d = 1; d <= 11; d++) { mk(K); const n0 = names(); transposeSong(song, d); const k1 = song.key, mid = names(); transposeSong(song, -d);
          if (song.key !== K) continue; names().forEach((x, j) => { if (x !== n0[j]) o.rt.push(K + '→' + k1 + '→' + K + ' ' + n0[j] + '→' + mid[j] + '→' + x); }); } });
        const spec = []; for (const d of [1, 8, 6]) { mk('C'); const n0 = names(); transposeSong(song, d); const k1 = song.key; transposeSong(song, -d); spec.push(k1 + ':' + names().filter((x, j) => x !== n0[j]).length); }
        o.spec = spec.join(' ');
        /* F2d 锚点 */
        const A = [['E7/G#', 'C', '37/#5'], ['E7/Ab', 'C', '37/b6'], ['F#m7', 'C', '#4m7'], ['Gb7', 'C', 'b57'], ['Gbm/A', 'C', 'b5m/6'],
          ['A', 'Db', 'b6'], ['D', 'Db', 'b2'], ['G7', 'Db', 'b57'], ['Gdim7', 'Db', '#4dim7'], ['Adim7', 'Db', '#5dim7'], ['Gbm/A', 'Db', '4m/b6'], ['A/Db', 'Db', 'b6/1'],
          ['A', 'Gb', 'b3'], ['G', 'Gb', 'b2'], ['Gdim7', 'C#', '#4dim7'], ['Ddim7', 'C#', '#1dim7'], ['A7', 'Ab', 'b27'], ['D#7/G', 'B', '37/#5'], ['Gdim7', 'B', '#5dim7']];
        o.anchor = A.map(([n, k, w]) => { const d = chordDegree(n, k); return d === w ? null : n + '@' + k + '=' + d + '≠' + w; }).filter(Boolean);
        /* F2e 构建器调外行标签＝谱面级数 */
        o.lab = [];
        KEYS14.forEach(K => { loadSong(createSong('guitar', { title: 'lab', beats: 4, unit: 4, key: K, nMea: 2, nTab: 0, nVox: 1, lyr: 0 }));
          chordKeyChords(0, K).forEach(it => { if (it.kind === 'in') return; const d = chordDegree(it.name, K);
            const w = it.kind === 'bor' && /^[♭#♯]?\d/.test(it.lab) ? it.lab.replace('♭', 'b').replace('♯', '#') : it.kind === 'sec' ? it.lab.split('⁷')[0] + '7' : it.kind === 'bor' ? it.lab + (/m$/.test(it.lab) ? '' : '') : null;
            if (w != null && d !== w) o.lab.push(K + ':' + it.name + '(' + it.lab + ')=' + d); }); });
        return o;
      }, { PROG, KEYS12, KEYS14 });
      if (r.err) T(false, 'F2 页面执行', r.err);
      else {
        T(!r.disp.length, 'F2a 14 个调（含 ♭D ♭G ♯C ♯F B）× 32 个和弦：级数串＝功能惯例（♭2 ♭3 ♭6 ♭7、♭5⁷ / ♭2⁷、♯4°7 ♯4ø7 ♯5°7 ♯1°7 ♯2°7、副属、转位）', J(r.disp.slice(0, 8)) + ' 共 ' + r.disp.length);
        T(!r.chain.length && !r.pitch.length, 'F2b 从 12 个调起连换 11 次（每次 +1 半音）：级数一个不变、音高都对', J({ chain: r.chain.slice(0, 6), nChain: r.chain.length, pitch: r.pitch.slice(0, 4) }));
        T(!r.drift.length && !r.rt.length && r.spec === 'Db:0 Ab:0 F#:0', 'F2c 第 12 次回原调和弦名逐字节不变；12 个调 × 1–11 半音往返（回到同名调的）名字不变；C↔♭D / ♭A / F♯ 漂移 0', J({ drift: r.drift.slice(0, 6), rt: r.rt.slice(0, 6), nRt: r.rt.length, spec: r.spec, skip: r.drift12skip }));
        T(!r.anchor.length, 'F2d 锚点：C 调 E7/A♭＝3⁷/♭6、E7/G♯＝3⁷/♯5、F♯m7＝♯4m7（字母定级不变）；♭D 调 A＝♭6、G7＝♭5⁷、Gdim7＝♯4dim7、G♭m/A＝4m/♭6；C 调 G♭m/A 不出 𝄫7', J(r.anchor));
        T(!r.lab.length, 'F2e 构建器调外行（借用 ♭7 ♭6 ♭3 / 副属 2⁷ 3⁷ 6⁷ 1⁷）标签＝谱面级数（14 个调）', J(r.lab.slice(0, 8)));
      }
      /* F2f 夹具 fn_audit_func.json */
      const fa = await EV(pg, A => { const load = () => loadSong(migrate(JSON.parse(A)));
        const names = () => { const o = []; song.measures.forEach(m => m.voxes[0].forEach(c => { if (c.chord) o.push(c.chord); })); return o; };
        const degs = () => { const o = []; song.measures.forEach(m => m.voxes[0].forEach(c => { if (c.chord) o.push(chordDegree(c.chord)); })); return o; };
        load(); const n0 = names(), d0 = degs(), o = { c: d0.join(' '), bad: [], drift: [], rt: [] }, skip = n => n === 'E7/Ab';
        for (let i = 1; i <= 11; i++) { transposeSong(song, 1); degs().forEach((x, j) => { if (!skip(n0[j]) && x !== d0[j]) o.bad.push(song.key + ':' + n0[j] + '=' + x + '≠' + d0[j]); }); }
        transposeSong(song, 1); names().forEach((x, j) => { if (!skip(n0[j]) && x !== n0[j]) o.drift.push(n0[j] + '→' + x); });
        for (const d of [1, 6, 8]) { load(); transposeSong(song, d); const k1 = song.key; transposeSong(song, -d); names().forEach((x, j) => { if (!skip(n0[j]) && x !== n0[j]) o.rt.push('C→' + k1 + ' ' + n0[j] + '→' + x); }); }
        return o; }, JSON.stringify(AUD));
      const C707 = '1 6m 2m7 57 3m 67 2m 27 4 4m 1/3 b3 b6 b7 b2 b57 b27 1 37 77 #4dim7 #5dim7 #4m7b5 7dim 5/7 6m/5 2/#4 5 37/#5 37/b6 b6maj7 b77 4m/b6 1';
      T(!fa.err && fa.c === C707 && !fa.bad.length && !fa.drift.length && !fa.rt.length,
        'F2f 夹具 fn_audit_func：C 调级数串＝v70.7；连换 11 次级数不变、第 12 次回 C 与 C↔♭D / F♯ / ♭A 往返名不变（E7/A♭ 除外：♭6 要写 B𝄫 的调里与 E7/G♯ 同名，方案二保不住）', J(fa));
      /* F2g 回滚：V708.fnDn＝0 回字母定级（♭D 调 A＝♯5，连换必有不一致） */
      const rb = await EV(pg, () => { V708.fnDn = 0; const a = [chordDegree('A', 'Db'), chordDegree('Gbm/A', 'Db'), shiftChordName('Ab', 1, 'C', 'Db'), shiftChordName('A', -1, 'Db', 'C')]; V708.fnDn = 1;
        const b = [chordDegree('A', 'Db'), chordDegree('Gbm/A', 'Db'), shiftChordName('Ab', 1, 'C', 'Db'), shiftChordName('A', -1, 'Db', 'C')]; return { a, b }; });
      T(!rb.err && J(rb.a) === J(['#5', '4m/#5', 'A', 'G#']) && J(rb.b) === J(['b6', '4m/b6', 'A', 'Ab']), 'F2g 回滚：V708.fnDn＝0 字母定级（♭D 调 A＝♯5，换回 C 写 G♯＝v70.8a）；开＝♭6、换回 C 写 A♭', J(rb));
      /* F2h 取舍钉住（v70.8.1 审核修 compat M3 / 验收 F1）：♭D、♭A 这类调里 ♯n 与 ♭(n+1) 落成同一个字母（♭D 的 G 既是 ♯4、也是 A𝄫＝♭5 的退回写法），
         无状态的换调两边保不住——方案二取 ♭(n+1)：按升号拼的 ♯1 / ♯4 / ♯5 非减和弦（含非和弦音的斜线低音）经 ♭D / ♭A 往返后改写成降号写法（音高不变），
         减 / 半减和弦照旧 ♯n；♭A 调写 E / B 仍按字母显示 ♯5 / ♯2。V708.fnDn＝0 时这些都回原名（＝v70.8a）。留给 FN2 方案一（bb / ## 值域，v71.x） */
      const th = await EV(pg, () => { const rt = (n, k0, k1) => { const d = ((KEY_PC[k1] - KEY_PC[k0]) % 12 + 12) % 12; const a = shiftChordName(n, d, k0, k1); return [a, shiftChordName(a, -d, k1, k0)]; };
        const LL = [['F#7', 'C', 'Db'], ['F#', 'C', 'Db'], ['C#m', 'C', 'Db'], ['G#m', 'C', 'Db'], ['Am/F#', 'C', 'Db'], ['C/F#', 'C', 'Ab'], ['F#dim7', 'C', 'Db'], ['F#m7b5', 'C', 'Db']];
        const pcs = n => { const m = /^([A-G][#b]?)[^/]*(?:\/([A-G][#b]?))?$/.exec(n) || []; return [KEY_PC[m[1]], m[2] ? KEY_PC[m[2]] : null].join(','); };
        const on = LL.map(([n, k0, k1]) => rt(n, k0, k1).join('>')), same = LL.every(([n, k0, k1]) => pcs(rt(n, k0, k1)[1]) === pcs(n));
        V708.fnDn = 0; const off = LL.map(([n, k0, k1]) => rt(n, k0, k1)[1]); V708.fnDn = 1;
        return { on, same, off, ab: ['E', 'B'].map(n => chordDegree(n, 'Ab')) }; });
      T(!th.err && J(th.on) === J(['G7>Gb7', 'G>Gb', 'Dm>Dbm', 'Am>Abm', 'Bbm/G>Am/Gb', 'Ab/D>C/Gb', 'Gdim7>F#dim7', 'Gm7b5>F#m7b5']) && th.same
        && J(th.off) === J(['F#7', 'F#', 'C#m', 'G#m', 'Am/F#', 'C/F#', 'F#dim7', 'F#m7b5']) && J(th.ab) === J(['#5', '#2']),
        'F2h 取舍钉住（审核 compat M3 / 验收 F1）：C 调按升号拼的 F♯7 / F♯ / C♯m / G♯m / Am/F♯ 经 ♭D、C/F♯ 经 ♭A 往返后改写成 G♭7 / G♭ / D♭m / A♭m / Am/G♭ / C/G♭（音高不变）；F♯dim7、F♯m7♭5 不变；♭A 调 E / B＝♯5 / ♯2；V708.fnDn＝0 时都回原名',
        J(th));
      /* F2i v70.8.1 审核修（engrave F3）：级数的重变音前缀（转调段按本小节调算后更常见：1=E 的 D♭7＝bb7⁷、1=E♭ 的 A♯m＝x4m）印成 ♭♭ / ×，不再照 ASCII 印「bb77」「x4m」 */
      const lb = await EV(pg, () => { const t = h => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'text'); g.innerHTML = h; return g.textContent; };
        return { d: chordDegree('Db7', 'E'), e: chordDegree('A#m', 'Eb'), a: t(chordSvgLabel(chordDegree('Db7', 'E'), 14)), b: t(chordSvgLabel(chordDegree('A#m', 'Eb'), 14)),
          c: chordHtmlLabel('bb7/x4').replace(/<[^>]+>/g, ''), s: t(chordSvgLabel('#5', 14)) + ' ' + t(chordSvgLabel('b37', 14)) }; });
      T(!lb.err && lb.d === 'bb77' && lb.e === 'x4m' && lb.a === '♭♭77' && lb.b === '×4m' && lb.c === '♭♭7/×4' && lb.s === '♯5 ♭37',
        'F2i 级数重变音前缀的印法：1=E 的 D♭7（bb7⁷）印 ♭♭7⁷、1=E♭ 的 A♯m（x4m）印 ×4m，HTML 预览同；单升降 ♯5 / ♭3⁷ 不变（修前照 ASCII 印「bb77」「x4m」）', J(lb));
    }
  }
};
