'use strict';
/* tv_v708int · 记谱字段组段（v70.8a 的 D-31 删除清单；v70.8b 增 L3 / L4 / L5；规格 §1.9 / §2.7 / §4.1）。
   N2b 连音拆分后半截（超拍顺延 overflowCarry）/ 拆段副本（pstCont）/ 变休止（restNote）三处不留新记号字段：
       前两处删 artic2 / dyn2 / dyn2To / accShow（含 adds[i].accShow）；变休止删 artic2 / accShow（含 adds）——它本来就把力度 dyn / dynTo 留在休止上，dyn2 随 dyn 一起留（不成孤儿；
       审核① C1-m1 签：保留实现，规格 D-31 / §1.9 已改；A 案后「f＋<」是 dyn='<'＋dynTo、dyn2='f'）；重载（migrate）后不出现孤儿 artic2 被提成 artic
   X1  （b）层谱号副本 layClefPut：恰在该拍起拍的列 / hid 休止切开 / 下一小节第 0 列
   X2  （b）层随宿主改名 voxRename
   X3  （b）trem2Ok 加 !trem2N(b)；migrate 只删不是对象的 src（对象不看大小原样留）；服务端 trem2 / src 只查类型与大小、不按值域拒收 */
module.exports = {
  seg: 'int_a', owner: '记谱字段组', ids: ['N2b', 'X1', 'X2', 'X3'],
  run: async ctx => {
    const { T, want, open, EV, J } = ctx;
    await runX(ctx);   /* v70.8b X1–X3（L3 / L4 / L5；见文件末 runX）。N2b 原样在下 */
    if (!want('N2b')) return;
    const P = await open('x=1');
    const r = await EV(P.pg, () => {
      const V = (deg, o) => Object.assign({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
      /* 审核修 C1-M1（A 案）：「f＋<」规整后发夹带终点在首槽 dyn / dynTo、力度在 dyn2（载入即规整，dyn2To 不再出现） */
      const NEW = { artic: 'stacc', artic2: 'accent', dyn: '<', dynTo: { mi: 1, ci: 1 }, dyn2: 'f', accShow: 1, adds: [{ deg: 3, acc: '', oct: 0, accShow: 2 }] };
      const S = m0 => ({ v: 3, title: 'n2b', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0, measures: m0 });
      const keys = c => ['artic', 'artic2', 'dyn', 'dynTo', 'dyn2', 'dyn2To', 'accShow'].filter(k => c[k] != null).concat((c.adds || []).some(a => a && a.accShow != null) ? ['adds.accShow'] : []);
      const out = {};
      /* ① 超拍顺延：第 1 小节第 2 个音（附点二分）跨小节线 → 拆成二分＋四分，后半截挪到第 2 小节开头 */
      undoStack.length = 0; redoStack.length = 0;
      loadSong(S([{ tabs: [], voxes: [[V(1, { dur: 2 }), V(5, Object.assign({ dur: 2, dotted: true }, JSON.parse(JSON.stringify(NEW))))]] },
        { tabs: [], voxes: [[V(3, { dur: 2 }), V(0), V(0)]] }]));
      const oc = overflowCarry(0, 'vox', 0, true);
      const tail = song.measures[1].voxes[0][0], head = song.measures[0].voxes[0][1];
      out.split = { ok: !!(oc && oc.ok !== false), tail: keys(tail), head: keys(head), tailTie: !!head.tie };
      /* ② 拆段副本 */
      out.cont = keys(pstCont(V(5, JSON.parse(JSON.stringify(NEW))), 'vox'));
      /* ③ 变休止 */
      loadSong(S([{ tabs: [], voxes: [[V(5, JSON.parse(JSON.stringify(NEW))), V(1), V(2), V(3)]] }, { tabs: [], voxes: [[V(1), V(2), V(3), V(4)]] }]));
      sel = { mi: 0, row: 'vox', vi: 0, ci: 0, si: 1 }; restNote();
      const rc = song.measures[0].voxes[0][0];
      out.rest = { deg: rc.deg, keys: keys(rc) };
      /* 重载后不出现孤儿提升 */
      const re = migrate(JSON.parse(JSON.stringify(song)));
      out.reload = keys(re.measures[0].voxes[0][0]);
      return out; });
    const ok = r && r.split.ok && J(r.split.tail) === '[]' && J(r.split.head) === J(['artic', 'artic2', 'dyn', 'dynTo', 'dyn2', 'accShow', 'adds.accShow']) && r.split.tailTie
      && J(r.cont) === '[]' && r.rest.deg === 0 && J(r.rest.keys) === J(['dyn', 'dynTo', 'dyn2']) && J(r.reload) === J(['dyn', 'dynTo', 'dyn2']);
    T(ok, 'N2b 超拍顺延的后半截、拆段副本不留 artic2 / dyn / dynTo / dyn2 / accShow（含和音 accShow，前半截照旧）；变休止删 artic2 / accShow（含和音），dyn / dynTo 与 dyn2 一起留在休止上（审核① C1-m1 签）；重载不提升孤儿', J(r));
  }
};
/* ===== v70.8b X1–X3（规格 §2.7 L3 / L4 / L5、§4.1 tv_v708int；互通并行线＋层与兼容遗留写）=====
   X1  L3 层谱号副本 layClefPut：① 新建第二声部（voxLayerNew）宿主在半拍上换谱号 → 层的隐形休止在该拍切开、副本恰在该拍（第 1.5 拍）；
       本小节其后没有层列的那一拍（第 3.5 拍）同样切开写上（修前：落到第 2 拍 / 第 2 小节没写）；
       ② 宿主改谱号同步到层（showClefMenu）：覆盖该拍的是隐形休止＝切开写上；覆盖的是层上看得见的音、本小节其后没有列＝写到下一小节第 0 列；「恢复」删掉它（修前：没写）；
       ③ 层上空格改长吃掉带副本的隐形休止（absorbRestsAfter），本小节其后没有列＝副本写到下一小节第 0 列（修前：丢了）；
       ④ 新外壳谱面不变：①的谱与「不切开、副本照修前位置」的同一首离屏渲染，去掉点选热区（透明 rect）后逐字节相同；
       ⑤ v70.8.1 审核修（compat m1）：层上看得见的长音盖住宿主两处换谱号，两次落到同一列——副本取宿主在那里生效的谱号，「恢复」其一后改回仍生效的那个
   X2  L4 层随宿主改名 voxRename：三个改名入口（新外壳音轨树双击轨名、旧外壳声部卡双击 chipRename、旧外壳连点两次 chipHandler）把宿主「长笛」改「短笛」，
       层「长笛·2」→「短笛·2」，撤销一步回到两个旧名（修前：层名不变）；层名「旋律1·2」同步改；层自定名「木管二」、已有错名（宿主「短笛」层「长笛·2」）、
       没有结构链接的两行不改
   X3  L5：① trem2Ok 加 !trem2N(b)——[3(2:1,trem2 2) 1(2:1,trem2 1) 3(2:1)] 的角色是 [0,1,2]（修前 [1,2,0]：3↔1 错配）；曲库两首（阿特拉斯、侏儒）239 对按新旧规则逐行角色相同；
       ② migrate 对 song.src 只删结构性孤儿：字符串 / 数组 / 数字 / 布尔 / null 删键（修前：都留）；对象原样留、不看大小（未知 via、多余子键、超过 40 字的 sw、
          序列化超过 4096 字的大对象都留，不跑 srcNorm——集成时按规格 §2.7 字面收窄：不按大小裁值，以后版本写大子键时旧缓存编辑器不删）；
       ③ 服务端 api/scoredata.js（node）：trem2＝9 / 0 / 2.5 照收、'abc' 拒；src 字符串 / 数组 / 布尔拒「应为对象」，未知 via＋超长 sw 照收，超过 4096 字拒「过大」（危险兜底），null 照收 */
async function runX(ctx) {
  const { T, want, open, EV, J, ROOT } = ctx;
  if (!want('X1') && !want('X2') && !want('X3')) return;
  const PG = () => {
    window.SF_PLAYWAIT = false; window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {} try { const t = document.querySelector('#flw-tour'); if (t) t.remove(); } catch (_) {}
    window.__C = (deg, dur, x) => Object.assign({ dur: dur || 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, x || {});
    window.__ld = s => { undoStack.length = 0; redoStack.length = 0; loadSong(migrate(JSON.parse(JSON.stringify(s)))); sel = { mi: 0, row: 'vox', vi: 0, ci: 0, si: 1 }; clampSel(); selRange = null; render(); };
    window.__row = (vi, mi) => (((song.measures[mi] || {}).voxes || [])[vi] || []).map(c => (c.deg ? c.deg : (c.hid === 1 ? 'h' : '0')) + '/' + c.dur + (c.dotted ? '.' : '') + (c.clef ? '@' + c.clef : '')).join(' ');
    window.__song = (vv, rows, o) => Object.assign({ v: 3, title: 'X', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, tabVoices: [], voxVoices: vv.slice(), voxNotations: vv.map(() => 'staff'), lyricLines: 0, customChords: {},
      mixer: Object.fromEntries(vv.map((_, i) => ['vox:' + i, { on: true, solo: false, inst: 'piano', vol: 1, pan: null }])),
      measures: rows.map(r => ({ tabs: [], voxes: r, repeatStart: false, repeatEnd: false })) }, o || {});
    window.__lay = s => { s.voxLayer = s.voxVoices.map((_, i) => (i === 1 ? 1 : null)); s.mixer['vox:1'].lay = 1; return s; };
  };
  if (want('X1')) {
    const P = await open('x=1');
    await EV(P.pg, PG);
    const r = await EV(P.pg, () => {
      const C = __C, o = {};
      /* ① voxLayerNew */
      __ld(__song(['长笛'], [[[C(1, 4), C(2, 8), C(3, 8, { clef: 'bass', oct: -1 }), C(4, 2, { oct: -1 })]], [[C(5, 4, { oct: -1 }), C(6, 4, { oct: -1 }), C(7, 4, { oct: -1 }), C(1, 8), C(2, 8, { clef: 'staff' })]]]));
      const at = voxLayerNew(0);
      o.a = { at, m0: __row(1, 0), m1: __row(1, 1), be: beatErrors().length, ok: J2(PQ_KIND.voxLayerOk(song)) };
      /* ④ 新外壳谱面：同一首「不切开、副本照修前位置」对拍（去掉点选热区） */
      const off = s => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); let h = null;
        try { renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(s))), target: svg, paperW: 870, crop: true }); h = svg.innerHTML; } finally { svg.remove(); } return h; };
      const ink = h => String(h).replace(/<rect [^>]*fill="transparent"[^>]*>(<title>[^<]*<\/title>)?<\/rect>/g, '').replace(/<rect [^>]*fill="transparent"[^>]*\/>/g, '');
      const S = JSON.parse(JSON.stringify(song)), U = JSON.parse(JSON.stringify(song));
      U.measures[0].voxes[1] = [C(0, 4, { hid: 1 }), C(0, 4, { hid: 1 }), C(0, 4, { hid: 1, clef: 'bass' }), C(0, 4, { hid: 1 })]; U.measures[1].voxes[1] = [0, 1, 2, 3].map(() => C(0, 4, { hid: 1 }));
      const hs = off(S), hu = off(U);
      o.d = { draw: layerDrawOn(), same: !!hs && ink(hs) === ink(hu), n: (ink(hs).match(/<path|<text|<line/g) || []).length };
      /* ② 宿主改谱号 → 层（R-clef 同步） */
      __ld(__lay(__song(['长笛', '长笛·2'], [[[C(1, 4), C(2, 8), C(3, 8), C(4, 4), C(5, 8), C(6, 8)], [C(5, 4), C(0, 4, { hid: 1 }), C(6, 4), C(7, 4)]],
        [[1, 2, 3, 4].map(d => C(d, 4)), [C(5, 4), C(0, 4, { hid: 1 }), C(6, 4), C(0, 4, { hid: 1 })]]])));
      const pick = (ci, d) => { sel = { mi: 0, row: 'vox', vi: 0, ci, si: 1 }; clampSel(); showClefMenu(100, 100); const b = document.querySelector('#popmenu [data-cl="' + d + '"]'); if (!b) return false; b.click(); return true; };
      o.b = { p1: pick(2, 'bass'), m0: __row(1, 0) }; o.b.p2 = pick(5, 'alto'); o.b.m1 = __row(1, 1); o.b.p3 = pick(5, ''); o.b.m1c = __row(1, 1); o.b.be = beatErrors().length;
      /* ③ 层上空格改长吃掉带副本的隐形休止 */
      __ld(__lay(__song(['长笛', '长笛·2'], [[[C(1, 4), C(2, 4), C(3, 4), C(4, 4, { clef: 'bass', oct: -1 })], [C(5, 4), C(0, 4, { hid: 1 }), C(0, 4, { hid: 1 }), C(0, 4, { hid: 1, clef: 'bass' })]],
        [[1, 2, 3, 4].map(d => C(d, 4, { oct: -1 })), [C(5, 4, { oct: -1 }), C(0, 4, { hid: 1 }), C(6, 4, { oct: -1 }), C(0, 4, { hid: 1 })]]])));
      sel = { mi: 0, row: 'vox', vi: 1, ci: 2, si: 1 }; clampSel(); setDur(2);
      o.c = { m0: __row(1, 0), m1: __row(1, 1) };
      /* ⑤ v70.8.1 审核修（compat m1）：层上看得见的二分音盖住宿主第 2.5 拍（低音）与第 3 拍（高音）两处换谱号——两次都落到下一小节第 0 列，
         副本取宿主在那里生效的谱号（修前第二次写不进、停在低音）；「恢复」第 3 拍那一处后宿主仍是低音＝副本改回低音（修前删掉＝高音） */
      __ld(__lay(__song(['长笛', '长笛·2'], [[[C(1, 2), C(2, 8), C(3, 8), C(4, 4)], [C(0, 2, { hid: 1 }), C(6, 2)]], [[C(5, 1)], [C(1, 1)]]])));
      o.e = { p1: pick(2, 'bass'), m1a: __row(1, 1) }; o.e.p2 = pick(3, 'staff'); o.e.m1b = __row(1, 1); o.e.p3 = pick(3, ''); o.e.m1c = __row(1, 1); o.e.be = beatErrors().length;
      return o;
      function J2(x) { return JSON.stringify(x); }
    });
    const a = (r && r.a) || {}, b = (r && r.b) || {}, c = (r && r.c) || {}, d = (r && r.d) || {};
    T(a.at === 1 && a.m0 === 'h/4 h/8 h/8@bass h/4 h/4' && a.m1 === 'h/4 h/4 h/4 h/8 h/8@staff' && a.be === 0 && a.ok === '[0,1]',
      'X1① 新建第二声部：宿主第 1.5 拍换低音谱号 → 层的隐形休止在该拍切开、副本恰在第 1.5 拍；第 2 小节第 3.5 拍（其后没有层列）同样切开写上；节拍无误（修前：第 2 拍 / 第 2 小节没写）', J(a));
    T(b.p1 && b.m0 === '5/4 h/8 h/8@bass 6/4 7/4' && b.p2 && b.m1 === '5/4@alto h/4 6/4 h/4' && b.p3 && b.m1c === '5/4 h/4 6/4 h/4' && b.be === 0,
      'X1② 宿主改谱号同步到层：覆盖该拍的是隐形休止＝切开写上；覆盖的是层上的音、本小节其后没有列＝写到下一小节第 0 列；「恢复」删掉它（修前：第 2 拍的音上 / 没写）', J(b));
    T(c.m0 === '5/4 h/4 0/2' && c.m1 === '5/4@bass h/4 6/4 h/4',
      'X1③ 层上空格改长吃掉带谱号副本的隐形休止、本小节其后没有列：副本写到下一小节第 0 列（修前：丢了）', J(c));
    T(d.draw === true && d.same === true && d.n > 20, 'X1④ 新外壳谱面不变：切开隐形休止 / 副本挪位与修前结构离屏渲染（去掉点选热区）逐字节相同（叠放、vlLayClef 不读副本）', J(d));
    const e = (r && r.e) || {};
    T(e.p1 && e.m1a === '1/1@bass' && e.p2 && e.m1b === '1/1@staff' && e.p3 && e.m1c === '1/1@bass' && e.be === 0,
      'X1⑤ 层上长音盖住宿主两处换谱号（第 2.5 拍低音、第 3 拍高音）：都落到下一小节第 0 列，副本取宿主在那里生效的谱号（高音）；「恢复」第 3 拍后改回低音（修前停在低音 / 删成高音）', J(e));
  }
  if (want('X2')) {
    const res = {};
    const mkS = `(function(vv){ const C=__C; return __lay(__song(vv, [[[1,2,3,4].map(d=>C(d,4)), [C(5,4), C(0,4,{hid:1}), C(6,4), C(0,4,{hid:1})]]])); })`;
    /* 新外壳：音轨树双击轨名 */
    { const P = await open('x=1'); await EV(P.pg, PG);
      await EV(P.pg, s => { window.askText = (t, d, cb) => cb('短笛'); __ld(eval(s)(['长笛', '长笛·2'])); return 1; }, mkS);
      let ok = true; try { await P.pg.dblclick('#flw-tr-vox-0 .flw-tn', { timeout: 5000 }); } catch (e) { ok = 'dblclick ' + String(e.message).slice(0, 80); }
      await P.pg.waitForTimeout(200);
      res.flow = await EV(P.pg, ok => { const a = song.voxVoices.slice(), n = undoStack.length; undo(); return { ok, a, n, back: song.voxVoices.slice() }; }, ok);
      /* 其余口径（直接调 voxRename） */
      res.more = await EV(P.pg, s => { const mk = eval(s), out = {};
        const one = (vv, i, nm) => { __ld(mk(vv)); voxRename(i, nm); return song.voxVoices.slice(); };
        out.def = one(['长笛', '旋律1·2'], 0, '短笛');
        out.own = one(['长笛', '木管二'], 0, '短笛');
        out.bad = one(['短笛', '长笛·2'], 0, '高音笛');
        out.lay = one(['长笛', '长笛·2'], 1, '长笛 II');
        const s2 = mk(['长笛', '长笛·2']); delete s2.voxLayer; delete s2.mixer['vox:1'].lay; __ld(s2); voxRename(0, '短笛'); out.nolink = song.voxVoices.slice();
        return out; }, mkS); }
    /* 旧外壳：声部卡双击（chipRename）与连点两次（chipHandler） */
    { const P = await open('shell=classic'); await EV(P.pg, PG);
      res.classic = await EV(P.pg, s => { const out = {};
        window.askText = (t, d, cb) => cb('短笛');
        __ld(eval(s)(['长笛', '长笛·2']));
        const vc = document.querySelector('.vchip[data-k="vv"][data-idx="0"]');
        if (vc) { vc.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); out.dbl = song.voxVoices.slice(); undo(); out.dblBack = song.voxVoices.slice(); } else out.dbl = '找不到 .vchip';
        const ch = () => document.querySelector('.chip[data-k="vv"][data-idx="0"]');
        if (ch()) { ch().click(); const c2 = ch(); if (c2) c2.click(); out.two = song.voxVoices.slice(); } else out.two = '找不到 .chip';
        return out; }, mkS); }
    const f = res.flow || {}, m = res.more || {}, c = res.classic || {};
    const NEW = J(['短笛', '短笛·2']), OLD = J(['长笛', '长笛·2']);
    T(f.ok === true && J(f.a) === NEW && J(f.back) === OLD && J(c.dbl) === NEW && J(c.dblBack) === OLD && J(c.two) === NEW,
      'X2 三个改名入口（新外壳音轨树双击轨名、旧外壳声部卡双击、连点两次）：宿主「长笛」→「短笛」时层「长笛·2」→「短笛·2」，撤销一步回到两个旧名（修前：层名不变）', J(res).slice(0, 900));
    T(J(m.def) === J(['短笛', '短笛·2']) && J(m.own) === J(['短笛', '木管二']) && J(m.bad) === J(['高音笛', '长笛·2']) && J(m.lay) === J(['长笛', '长笛 II']) && J(m.nolink) === J(['短笛', '长笛·2']),
      'X2 层名「旋律1·2」也同步；层自定名、已有错名（宿主「短笛」层「长笛·2」）、改层自己、没有结构链接的两行都不动', J(m));
  }
  if (want('X3')) {
    const fs = require('fs'), path = require('path');
    let seed = []; try { seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'seed-library.json'), 'utf8')).filter(x => /"trem2"/.test(JSON.stringify(x.data))).map(x => x.data); } catch (_) {}
    const P = await open('x=1'); await EV(P.pg, PG);
    const r = await EV(P.pg, seed => {
      const C = __C, o = {};
      const t21 = c => !!(c && c.deg > 0 && c.tup === 2 && c.tupM === 1), old = (a, b) => !!(trem2N(a) && t21(a) && t21(b));
      const rolesOld = cols => { if (!cols || !cols.some(c => c && c.trem2)) return null; const R = new Array(cols.length).fill(0); for (let i = 0; i + 1 < cols.length; i++) if (old(cols[i], cols[i + 1])) { R[i] = 1; R[i + 1] = 2; i++; } return R; };
      o.split = trem2Roles([C(3, 2, { tup: 2, tupM: 1, trem2: 2 }), C(1, 2, { tup: 2, tupM: 1, trem2: 1 }), C(3, 2, { tup: 2, tupM: 1 })]);
      let pairs = 0, diff = 0, rows = 0;
      seed.forEach(s => (s.measures || []).forEach(mm => (mm.voxes || []).forEach(cols => { const a = trem2Roles(cols), b = rolesOld(cols); if (!a && !b) return; rows++;
        if (JSON.stringify(a) !== JSON.stringify(b)) diff++; (a || []).forEach(x => { if (x === 1) pairs++; }); })));
      o.seed = { songs: seed.length, rows, pairs, diff };
      const mg = src => { const s = { v: 3, title: 't', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, tabVoices: [], voxVoices: ['旋律1'], lyricLines: 0, customChords: {}, measures: [{ tabs: [], voxes: [[C(1, 1)]] }] };
        if (src !== undefined) s.src = src; const m = migrate(JSON.parse(JSON.stringify(s))); return Object.prototype.hasOwnProperty.call(m, 'src') ? m.src : '无'; };
      const big = { via: 'mxl', sw: 'y'.repeat(5000) }, odd = { via: 'omr', sw: 'Some Future Transcriber 2027 — model build 0123456789abcdef', conf: 0.9 };
      o.src = { str: mg('midi'), arr: mg(['mxl']), num: mg(3), bool: mg(true), nul: mg(null), odd: mg(odd), oddEq: JSON.stringify(mg(odd)) === JSON.stringify(odd),
        bigLen: JSON.stringify(big).length, bigEq: JSON.stringify(mg(big)) === JSON.stringify(big), ok: mg({ via: 'midi' }), none: mg(undefined) };
      return o; }, seed);
    T(r && J(r.split) === '[0,1,2]' && r.seed && r.seed.songs === 2 && r.seed.pairs === 239 && r.seed.diff === 0,
      'X3① trem2Ok 加 !trem2N(b)：拆散的一对剩下的 trem2 音不再和下一对的开头错配（[0,1,2]，修前 [1,2,0]）；曲库阿特拉斯 / 侏儒 239 对按新旧规则逐行角色相同', J(r && { split: r.split, seed: r.seed }));
    const s = (r && r.src) || {};
    T(s.str === '无' && s.arr === '无' && s.num === '无' && s.bool === '无' && s.nul === '无' && s.oddEq === true && s.bigLen > 4096 && s.bigEq === true && J(s.ok) === J({ via: 'midi' }) && s.none === '无',
      'X3② migrate 对 song.src 只删结构性孤儿：字符串 / 数组 / 数字 / 布尔 / null 删键；对象原样留、不看大小（未知 via、多余子键、超过 40 字的 sw 不删不截，序列化超过 4096 字的大对象也原样留，不跑 srcNorm）；没有 src 的不长出键', J(s));
    let sv = null;
    try { const SD = require(path.join(ROOT, 'api', 'scoredata.js')), dz = d => SD.scoreDataDanger(d, '', 'data', 0);   /* 服务端照旧「只查类型与大小」：>4096 拒收是危险兜底（编辑器不删，见 ②） */
      const col = t => ({ v: 3, measures: [{ voxes: [[{ deg: 1, tup: 2, tupM: 1, trem2: t }, { deg: 3, tup: 2, tupM: 1 }]] }] });
      sv = { t9: dz(col(9)), t0: dz(col(0)), t25: dz(col(2.5)), tabc: dz(col('abc')), tinf: dz(col(Infinity)),
        sStr: dz({ v: 3, src: 'midi' }), sArr: dz({ v: 3, src: ['mxl'] }), sBool: dz({ v: 3, src: true }), sOdd: dz({ v: 3, src: { via: 'omr', sw: 'x'.repeat(300), conf: 0.9 } }), sBig: dz({ v: 3, src: { sw: 'y'.repeat(5000) } }),
        sNul: dz({ v: 3, src: null }), sLt: dz({ v: 3, src: { via: '<mxl>' } }), max: SD.SRC_MAX }; } catch (e) { sv = { err: String(e.message || e) }; }
    T(sv && sv.t9 === null && sv.t0 === null && sv.t25 === null && /trem2（应为数字）/.test(sv.tabc || '') && /trem2（不是有效数字）/.test(sv.tinf || '')
      && /data\.src（应为对象）/.test(sv.sStr || '') && /data\.src（应为对象）/.test(sv.sArr || '') && /data\.src（应为对象）/.test(sv.sBool || '') && sv.sOdd === null && /data\.src（过大）/.test(sv.sBig || '') && sv.sNul === null
      && /via（含非法字符）/.test(sv.sLt || '') && sv.max === 4096,
      'X3③ 服务端 scoreDataDanger：trem2 只查数字有限（9 / 0 / 2.5 照收，"abc"、Infinity 拒）；src 只查类型与大小（字符串 / 数组 / 布尔拒、超过 4096 字拒——危险兜底，编辑器不删；未知 via＋超长 sw＋多余子键照收、null 照收；via 照旧拒尖括号）——不按值域拒收', J(sv));
  }
}
