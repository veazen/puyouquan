'use strict';
/* tv_v708int · 记谱字段组段（v70.8a 的 D-31 删除清单；v70.8b 增 L3 / L4 / L5；规格 §1.9 / §2.7 / §4.1）。
   N2b 连音拆分后半截（超拍顺延 overflowCarry）/ 拆段副本（pstCont）/ 变休止（restNote）三处不留新记号字段：
       前两处删 artic2 / dyn2 / dyn2To / accShow（含 adds[i].accShow）；变休止删 artic2 / accShow（含 adds）——它本来就把力度 dyn 留在休止上，dyn2 / dyn2To 随 dyn 一起留（不成孤儿；
       规格 §1.9「补删 dyn2 / dyn2To」按「随原清单删同族字段」落实，见 A2 报告）；重载（migrate）后不出现孤儿 artic2 被提成 artic
   X1  （b）层谱号副本 layClefPut：恰在该拍起拍的列 / hid 休止切开 / 下一小节第 0 列
   X2  （b）层随宿主改名 voxRename
   X3  （b）trem2Ok 加 !trem2N(b)；migrate 对 src 只查类型与长度；服务端 trem2 / src 不按值域拒收 */
module.exports = {
  seg: 'int_a', owner: '记谱字段组', ids: ['N2b', 'X1', 'X2', 'X3'],
  run: async ctx => {
    const { T, want, open, EV, J } = ctx;
    if (!want('N2b')) return;
    const P = await open('x=1');
    const r = await EV(P.pg, () => {
      const V = (deg, o) => Object.assign({ dur: 4, dotted: false, deg, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
      const NEW = { artic: 'stacc', artic2: 'accent', dyn: 'f', dyn2: '<', dyn2To: { mi: 1, ci: 1 }, accShow: 1, adds: [{ deg: 3, acc: '', oct: 0, accShow: 2 }] };
      const S = m0 => ({ v: 3, title: 'n2b', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, customChords: {}, tabVoices: [], voxVoices: ['旋律'], voxNotations: ['staff'], lyricLines: 0, measures: m0 });
      const keys = c => ['artic', 'artic2', 'dyn', 'dyn2', 'dyn2To', 'accShow'].filter(k => c[k] != null).concat((c.adds || []).some(a => a && a.accShow != null) ? ['adds.accShow'] : []);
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
    const ok = r && r.split.ok && J(r.split.tail) === '[]' && J(r.split.head) === J(['artic', 'artic2', 'dyn', 'dyn2', 'dyn2To', 'accShow', 'adds.accShow']) && r.split.tailTie
      && J(r.cont) === '[]' && r.rest.deg === 0 && J(r.rest.keys) === J(['dyn', 'dyn2', 'dyn2To']) && J(r.reload) === J(['dyn', 'dyn2', 'dyn2To']);
    T(ok, 'N2b 超拍顺延的后半截、拆段副本不留 artic2 / dyn2 / dyn2To / accShow（含和音 accShow，前半截照旧）；变休止删 artic2 / accShow（含和音），力度 dyn 与 dyn2 / dyn2To 一起留在休止上；重载不提升孤儿', J(r));
  }
};
