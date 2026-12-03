'use strict';
/* tv_v708eng（版面组 B：TB1 / TB4 / TB8 / TB11 / JP8 / L2 / JP15 / 字体；规格 §2.10–§2.12 / §4.1）。
   E1  TB1：fixtures/notation/tb_staff_tuplet、tb_fermata、tb_alltech（M7 M8）——联排五线谱每小节的连音组数、延长号数＝TAB（按数据逐小节算，TAB 同一份代码画）；
       TAB 侧总数不变；measureLayout 开 / 关逐字节相同（Δx＝0）；V708.tabTup 置 0 回落 0 组
   E2  TB4：tb_alltech 的 tabTieMapK 纯 tk 对恰是 M9（1 弦空弦、起点 tech 空），M3 的 P.M. 同弦同品 tk（带 tech）与跨弦 let ring 不算；
       联排五线谱连音弧、MusicXML <tied type="start">、MIDI note-on 与 V708.tieK 置 0 对拍：恰差这几对（终点不重发）
   E3  TB8：两条 TAB 轨（两只老虎（双声部））第 2 轨也印行首拍号（V708.tabTs 置 0 回落只第 1 轨）
   E4  TB11：PRESETS 指弹技法示例 / 两只老虎（双声部）＝fixtures/notation/tb_preset_fix*.json；技法合法（同弦、h 上行 p 下行、推弦起点 ≥1 品且终点更高）；第二行法文原词按音节对位
   E5  JP8 / L2：简谱段号写「1.」「2.」、右对齐、与首字左缘净距 ≥2；同谱表第二声部（层）的歌词行不印段号文字、透明点击框照留（V708.jpVerse / l2 置 0 回落）
   E6  JP15：页头速度项是 <g data-hdtempo>（SMuFL 音符拼字＋「=N」），tempo 热区横向罩住整组、组内三点都点得中；V708.hdrQ 置 0 回落 ♩ 字符
   E7  字体：PQ Sans 400 / 700 含 ǎěǐǒǔǖǘǚǜ，700 含 ·°©«»¡¿（换两种回落字体量宽相等＝子集里有这个字；对照字 ŵ 量宽不等，证明量法有效）；PQ_FONTS base64 合计 ≤60 000 B
   修前红：MUSETAB_URL 指 bbd10c8 的页面复跑（页面没有 V708 时回滚对拍那几条不跑）。 */
const fs = require('fs'), path = require('path');
const FX = (ctx, f) => JSON.parse(fs.readFileSync(path.join(ctx.FXN, f), 'utf8'));

/* 页面内：离屏排一首，返回 svg 串（opt.v＝{键: 值} 临时改 V708；opt.geom＝开普查标记） */
function offFn(a) {
  const hasV = typeof V708 === 'object', bak = {};
  if (hasV && a.v) for (const k in a.v) { bak[k] = V708[k]; V708[k] = a.v[k]; }
  const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
  try { if (a.geom) window.__pyqGeom = true; renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(a.s))), target: sv, paperW: 870 }); return sv.innerHTML; }
  catch (e) { return 'ERR ' + String(e && e.stack || e).slice(0, 400); }
  finally { window.__pyqGeom = false; sv.remove(); if (hasV && a.v) for (const k in bak) V708[k] = bak[k]; }
}

module.exports = {
  seg: 'eng', owner: '版面组', ids: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'],
  run: async ctx => {
    const { T, J, EV } = ctx;
    if (!['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'].some(ctx.want)) return;
    const { pg } = await ctx.open('x=1');
    const hasV = await EV(pg, () => typeof V708 === 'object');

    if (ctx.want('E1')) {
      const rows = [];
      for (const f of ['tb_staff_tuplet.json', 'tb_fermata.json', 'tb_alltech.json']) {
        const s = FX(ctx, f);
        const r = await EV(pg, a => {
          const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
          try {
            const s = migrate(JSON.parse(JSON.stringify(a.s)));
            /* 按数据逐小节算 TAB 画的组数 / 延长号数（与 TAB 渲染同一分组：tN / tKey 连续同键、每 n 个一组） */
            const tN = c => c.tup === 1 ? 3 : c.tup, tKey = c => tN(c) + ':' + (c.tupM || 0), exp = [];
            s.measures.forEach((m, mi) => { const cols = (m.tabs || [])[0] || []; let g = 0;
              for (let i = 0; i < cols.length;) { if (!cols[i].tup) { i++; continue; } let j = i; while (j < cols.length - 1 && cols[j + 1].tup && tKey(cols[j + 1]) === tKey(cols[i])) j++; g += Math.ceil((j - i + 1) / tN(cols[i])); i = j + 1; }
              exp.push({ tup: g, ferm: cols.filter(c => c.ferm).length }); });
            renderOffscreen({ song: s, target: sv, paperW: 870 });
            const st = s.measures.map((_, mi) => ({ tup: sv.querySelectorAll('g.sttup[data-mi="' + mi + '"]').length, ferm: sv.querySelectorAll('g.stferm[data-mi="' + mi + '"]').length }));
            const fd = SMUFL.fermataAbove.d, tabT = [...sv.querySelectorAll('path[data-tupn]')].filter(p => !p.closest('g.sttup'));
            const tabTup = tabT.reduce((a2, p) => a2 + 1 / [...p.getAttribute('data-tupn')].length, 0);
            const tabFerm = [...sv.querySelectorAll('path')].filter(p => p.getAttribute('d') === fd && !p.closest('g.stferm')).length;
            const L1 = s.measures.map(m => JSON.stringify(measureLayout(m)));
            let L0 = null, n0 = null;
            if (typeof V708 === 'object') { V708.tabTup = 0; try { L0 = s.measures.map(m => JSON.stringify(measureLayout(m))); sv.innerHTML = ''; renderOffscreen({ song: s, target: sv, paperW: 870 }); n0 = sv.querySelectorAll('g.sttup, g.stferm').length; } finally { V708.tabTup = 1; } }
            return { exp, st, tabTup: Math.round(tabTup * 1000) / 1000, tabFerm, sameL: L0 ? L0.every((x, i) => x === L1[i]) : null, n0 };
          } catch (e) { return { err: String(e && e.stack || e).slice(0, 400) }; } finally { sv.remove(); }
        }, { s });
        rows.push({ f, r });
      }
      const bad = [];
      rows.forEach(({ f, r }) => {
        if (r.err) { bad.push(f + ' ' + r.err); return; }
        r.exp.forEach((e, mi) => { if (e.tup !== r.st[mi].tup || e.ferm !== r.st[mi].ferm) bad.push(f + ' 第' + (mi + 1) + '小节 TAB ' + e.tup + '组/' + e.ferm + '延长号 ≠ 联排五线谱 ' + r.st[mi].tup + '/' + r.st[mi].ferm); });
        const sumT = r.exp.reduce((a, e) => a + e.tup, 0), sumF = r.exp.reduce((a, e) => a + e.ferm, 0);
        if (r.tabTup !== sumT || r.tabFerm !== sumF) bad.push(f + ' TAB 侧 ' + r.tabTup + '组/' + r.tabFerm + ' ≠ 数据 ' + sumT + '/' + sumF);
      });
      const tot = rows.map(({ f, r }) => f + ' ' + (r.exp ? r.exp.reduce((a, e) => a + e.tup, 0) + '组 ' + r.exp.reduce((a, e) => a + e.ferm, 0) + '延长号' : r.err));
      T(!bad.length && rows[0].r.exp && rows[0].r.exp.reduce((a, e) => a + e.tup, 0) === 9 && rows[1].r.exp.reduce((a, e) => a + e.ferm, 0) === 7,
        'E1a TB1 联排五线谱逐小节连音组数 / 延长号数＝TAB（' + tot.join('；') + '）', J(bad.slice(0, 8)));
      if (hasV) T(rows.every(({ r }) => r.sameL === true && r.n0 === 0), 'E1b Δx＝0：V708.tabTup 开 / 关逐小节 measureLayout 逐字节相同；置 0 回落（联排五线谱 0 组 0 延长号）', J(rows.map(({ f, r }) => ({ f, sameL: r.sameL, n0: r.n0 }))));
    }

    if (ctx.want('E2')) {
      const s = FX(ctx, 'tb_alltech.json');
      const r = await EV(pg, a => {
        const s = migrate(JSON.parse(JSON.stringify(a.s)));
        if (typeof tabTieMapK !== 'function') return { na: true };
        loadSong(s);
        const K = tabTieMapK(song, 0), kp = Object.keys(K.to).filter(k => K.to[k].k);
        const noteOn = u8 => { let n = 0, p = 14; const rd = () => u8[p++], vlq = () => { let v = 0, b; do { b = rd(); v = (v << 7) | (b & 127); } while (b & 128); return v; };
          while (p < u8.length) { p += 4; const len = (u8[p] << 24) | (u8[p + 1] << 16) | (u8[p + 2] << 8) | u8[p + 3]; p += 4; const end = p + len; let rs = 0;
            while (p < end) { vlq(); let st = u8[p]; if (st & 128) p++; else st = rs; const hi = st & 0xf0;
              if (st === 0xff) { p++; const l = vlq(); p += l; } else if (st === 0xf0 || st === 0xf7) { const l = vlq(); p += l; }
              else { rs = st; const d1 = rd(); const d2 = (hi === 0xc0 || hi === 0xd0) ? 0 : rd(); if (hi === 0x90 && d2 > 0) n++; } } p = end; } return n; };
        const one = () => { const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
          renderOffscreen({ song, target: sv, paperW: 870 }); const arcs = sv.querySelectorAll('path.sttie').length; sv.remove();
          const x = exportMusicXML(song), mo = exportMIDI(song), u8 = mo && mo.bytes ? mo.bytes : mo;
          return { arcs, tied: (x.match(/<tied type="start"/g) || []).length, on: noteOn(u8) }; };
        const a1 = one(); V708.tieK = 0; let a0; try { a0 = one(); } finally { V708.tieK = 1; }
        return { kp, a1, a0 };
      }, { s });
      if (r.na) T(false, 'E2 TB4 tabTieMapK（修前不存在）', 'na');
      else {
        const n = r.kp.length;
        T(!r.err && n === 1 && r.kp[0] === '8:1:1', 'E2a tabTieMapK 纯 tk 对恰是 M9 第 2 列 1 弦空弦（起点 tech 空）；M3 P.M.（同弦同品带 tech）与跨弦 let ring 不算', J(r.err || r.kp));
        T(!r.err && r.a1.arcs - r.a0.arcs === n && r.a1.tied - r.a0.tied === n && r.a0.on - r.a1.on === n,
          'E2b 与 V708.tieK＝0 对拍：联排五线谱连音弧 +' + n + '、MusicXML <tied type="start"> +' + n + '、MIDI note-on −' + n + '（终点不重发）', J(r.err || { on: r.a1, off: r.a0 }));
      }
    }

    if (ctx.want('E3')) {
      const r = await EV(pg, () => {
        const P = PRESETS.find(p => p.make().title === '两只老虎（双声部）'); if (!P) return { err: '缺预设' };
        const cnt = () => { const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
          renderOffscreen({ song: migrate(P.make()), target: sv, paperW: 870 });
          const n = [...sv.querySelectorAll('text')].filter(t => t.getAttribute('font-size') === '14' && t.getAttribute('font-weight') === 'bold' && t.getAttribute('font-family') === 'var(--font-num)').map(t => t.textContent);
          sv.remove(); return n; };
        const a1 = cnt(); let a0 = null;
        if (typeof V708 === 'object') { V708.tabTs = 0; try { a0 = cnt(); } finally { V708.tabTs = 1; } }
        return { a1, a0 };
      });
      T(!r.err && J(r.a1) === J(['4', '4', '4', '4']), 'E3a TB8 两条 TAB 轨行首都印拍号 4/4（第 2 轨此前不印）', J(r));
      if (hasV) T(!r.err && J(r.a0) === J(['4', '4']), 'E3b 回滚：V708.tabTs＝0 只第 1 轨印', J(r.a0));
    }

    if (ctx.want('E4')) {
      const fx = FX(ctx, 'tb_preset_fix.json'), fd = FX(ctx, 'tb_preset_fix_duet.json');
      const r = await EV(pg, a => {
        const get = t => { const P = PRESETS.find(p => p.make().title === t); return P ? JSON.parse(JSON.stringify(P.make())) : null; };
        const tech = get('指弹技法示例'), duet = get('两只老虎（双声部）');
        const legal = s => { const bad = []; (s.measures || []).forEach((m, mi) => ((m.tabs || [])[0] || []).forEach((c, ci) => (c.notes || []).forEach(n => {
          if (!n.tk || !['h', 'p', 'b', 'sl'].includes(n.tech)) return;
          const t = ((((s.measures[n.tk.mi] || {}).tabs || [])[0] || [])[n.tk.ci] || { notes: [] }).notes.find(x => x.s === n.tk.si);
          if (!t || n.tk.si !== n.s) bad.push((mi + 1) + '.' + (ci + 1) + ' ' + n.tech + ' 终点不在同弦');
          else if (n.tech === 'h' && !(+t.f > +n.f)) bad.push((mi + 1) + '.' + (ci + 1) + ' 击弦 ' + n.f + '→' + t.f);
          else if (n.tech === 'p' && !(+t.f < +n.f)) bad.push((mi + 1) + '.' + (ci + 1) + ' 勾弦 ' + n.f + '→' + t.f);
          else if (n.tech === 'b' && !(+n.f >= 1 && +t.f > +n.f)) bad.push((mi + 1) + '.' + (ci + 1) + ' 推弦 ' + n.f + '→' + t.f); }))); return bad; };
        const ly2 = duet ? duet.measures.map(m => m.voxes[0].map(c => c.lyrics[1] + ((c.syl && c.syl[1] & 1) ? '-' : '')).join(' ')) : null;
        return { eqT: !!tech && JSON.stringify(tech) === JSON.stringify(a.fx), eqD: !!duet && JSON.stringify(duet) === JSON.stringify(a.fd), legal: tech ? legal(tech) : ['缺预设'], ly2,
          beat: (() => { if (!tech || !duet) return null; const k = song; try { loadSong(migrate(tech)); const e1 = beatErrors().length; loadSong(migrate(duet)); return e1 + beatErrors().length; } finally { loadSong(k); } })() };
      }, { fx, fd });
      T(!r.err && r.eqT && !r.legal.length, 'E4a 指弹技法示例＝tb_preset_fix.json：M2 推弦 2 弦 3→5 品全音、M3 击弦 3 弦 0→2；全部两音技法合法', J(r.err || { eqT: r.eqT, legal: r.legal }));
      T(!r.err && r.eqD && J(r.ly2) === J(['Frè- re Jac- ques', 'Frè- re Jac- ques', 'Dor- mez- vous?', 'Dor- mez- vous?']) && r.beat === 0,
        'E4b 两只老虎（双声部）＝tb_preset_fix_duet.json：第二行法文原词按音节对位 1231 | 1231 | 345– | 345–（Frè-re Jac-ques Dor-mez-vous），拍值无误', J(r.err || { eqD: r.eqD, ly2: r.ly2, beat: r.beat }));
    }

    if (ctx.want('E5')) {
      const r = await EV(pg, () => {
        const hasV = typeof V708 === 'object';
        const P = PRESETS.find(p => p.make().title === '两只老虎（双声部）');
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(sv);
        const out = {};
        try {
          window.__pyqGeom = true; try { renderOffscreen({ song: migrate(P.make()), target: sv, paperW: 870 }); } finally { window.__pyqGeom = false; }
          out.jp = [...sv.querySelectorAll('text[data-g="verse"]')].map(e => { const b = e.getBBox(), l = [...sv.querySelectorAll('text[data-g="lyr"][data-gq="0:0:0"]')].find(x => Math.abs(+x.getAttribute('y') - +e.getAttribute('y')) < 0.5);
            return { t: e.textContent, a: e.getAttribute('text-anchor'), gap: l ? +(l.getBBox().x - (b.x + b.width)).toFixed(2) : null }; });
          /* 同谱表两声部（层）各有两段词、词不同（层词照印）：层行不印段号文字、点击框照留 */
          const V = (deg, a, b) => ({ dur: 2, dotted: false, deg, acc: '', oct: 0, lyrics: [a, b], tie: false });
          const L = { v: 3, title: 'L2', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律', '旋律·2'], voxNotations: ['staff', 'staff'], lyricLines: 2, voxLayer: [null, 1],
            mixer: { 'vox:0': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:1': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 } },
            measures: [{ tabs: [], voxes: [[V(5, '上', 'hi'), V(6, '方', 'ho')], [V(1, '下', 'lo'), V(2, '面', 'la')]] }] };
          const cntL = () => { sv.innerHTML = ''; renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(L))), target: sv, paperW: 870 });
            return { txt: [...sv.querySelectorAll('text[data-lyrsel]')].map(e => e.textContent), rect: sv.querySelectorAll('rect[data-lyrsel]').length, lyr: [...sv.querySelectorAll('text')].filter(e => ['上', '下', 'hi', 'lo'].includes(e.textContent)).length }; };
          out.l2 = cntL();
          if (hasV) { V708.l2 = 0; try { out.l20 = cntL(); } finally { V708.l2 = 1; }
            V708.jpVerse = 0; try { sv.innerHTML = ''; window.__pyqGeom = true; try { renderOffscreen({ song: migrate(P.make()), target: sv, paperW: 870 }); } finally { window.__pyqGeom = false; }
              out.jp0 = [...sv.querySelectorAll('text[data-g="verse"]')].map(e => e.textContent); } finally { V708.jpVerse = 1; } }
        } catch (e) { out.err = String(e && e.stack || e).slice(0, 400); } finally { sv.remove(); }
        return out;
      });
      T(!r.err && J((r.jp || []).map(v => v.t)) === J(['1.', '2.']) && r.jp.every(v => v.a === 'end' && v.gap != null && v.gap >= 2), 'E5a JP8 简谱段号「1.」「2.」右对齐、与首字左缘净距 ≥2px', J(r.err || r.jp));
      T(!r.err && r.l2 && J(r.l2.txt) === J(['1.', '2.']) && r.l2.rect === 4 && r.l2.lyr === 4, 'E5b L2 同谱表第二声部（层）的歌词行不印段号文字（宿主 1. 2.），四个透明点击框照留、层词照印', J(r.err || r.l2));
      if (hasV) T(!r.err && r.l20 && r.l20.txt.length === 4 && J(r.jp0) === J(['1', '2']), 'E5c 回滚：V708.l2＝0 层行照印段号、V708.jpVerse＝0 简谱段号回到「1」「2」', J(r.err || { l20: r.l20, jp0: r.jp0 }));
    }

    if (ctx.want('E6')) {
      const r = await EV(pg, () => {
        const P = PRESETS.find(p => p.make().title === '两只老虎（双声部）');
        loadSong(migrate(P.make())); blurSel = true; render(); window.scrollTo(0, 0);
        const sv = document.getElementById('score'), g = [...sv.querySelectorAll('[data-hdtempo]')].filter(x => !x.closest('[data-hdsys]'));
        const z = [...sv.querySelectorAll('rect[data-hd="tempo"]')].filter(x => !x.hasAttribute('data-hdsys'));
        if (g.length !== 1 || !z.length) return { n: g.length, z: z.length };
        g[0].scrollIntoView({ block: 'center' });
        const gb = g[0].getBoundingClientRect(), zb = z[0].getBoundingClientRect(), y = gb.top + gb.height * 0.6;
        const hits = [gb.left + 1.5, gb.left + gb.width / 2, gb.right - 1.5].map(x => { const h = document.elementFromPoint(x, y), q = h && h.closest && h.closest('[data-hd]'); return q ? q.getAttribute('data-hd') : null; });
        const txt = [...sv.children].filter(e => e.tagName.toLowerCase() === 'text' && /[♩♪]\.?=\d/.test(e.textContent)).length;
        let off = null;
        if (typeof V708 === 'object') { V708.hdrQ = 0; try { render(); off = { g: sv.querySelectorAll('[data-hdtempo]').length, txt: [...sv.children].filter(e => e.tagName.toLowerCase() === 'text' && /♩=108/.test(e.textContent)).length }; } finally { V708.hdrQ = 1; render(); } }
        return { n: g.length, val: g[0].getAttribute('data-hdtempo'), cover: zb.left <= gb.left + 0.5 && zb.right >= gb.right - 0.5, hits, txt, off };
      });
      T(!r.err && r.n === 1 && r.val === '♩=108' && r.cover && r.hits.every(h => h === 'tempo') && r.txt === 0, 'E6a JP15 页头速度项是唯一的 <g data-hdtempo="♩=108">（SMuFL 拼字），tempo 热区横向罩住整组、三点都点得中，<text> 里不再有 ♩=', J(r));
      if (hasV) T(!r.err && r.off && r.off.g === 0 && r.off.txt === 1, 'E6b 回滚：V708.hdrQ＝0 回到 ♩ 字符（无 data-hdtempo）', J(r.off));
    }

    if (ctx.want('E7')) {
      const r = await EV(pg, async () => {
        try { await document.fonts.ready; await Promise.all((typeof PQ_FONT_FACES !== 'undefined' ? PQ_FONT_FACES : []).map(f => f.loaded ? f.loaded.catch(() => null) : null)); } catch (_) {}
        const c = document.createElement('canvas').getContext('2d');
        const has = (ch, w) => { c.font = w + ' 40px "PQ Sans", monospace'; const a = c.measureText(ch).width; c.font = w + ' 40px "PQ Sans", serif'; const b = c.measureText(ch).width; return Math.abs(a - b) < 0.01; };
        const PIN = [...'ǎěǐǒǔǖǘǚǜ'], SYM = [...'·°©«»¡¿'];
        return { miss400: PIN.filter(ch => !has(ch, 400)), miss700: PIN.concat(SYM).filter(ch => !has(ch, 700)), ctrl: has('ŵ', 400) || has('ŵ', 700),
          b64: (typeof PQ_FONTS !== 'undefined' ? PQ_FONTS : []).reduce((a, f) => a + f.b.length, 0) };
      });
      T(!r.err && !r.ctrl && !r.miss400.length && !r.miss700.length && r.b64 > 0 && r.b64 <= 60000,
        'E7 PQ Sans 400 含拼音 ǎěǐǒǔǖǘǚǜ、700 另含 ·°©«»¡¿（对照字 ŵ 判为缺字，量法有效）；base64 合计 ' + r.b64 + ' B ≤ 60 000', J(r));
    }
  }
};
