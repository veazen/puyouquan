'use strict';
/* v70.9 第 0 步 0b 第 0 项：探针页生成（只测不发、不进 run_all；规格 docs/spec-2026-12-v709.md §8.3 0b 第 0 项、§1.0、§2.4.5、§2.5）。
   输入：线上 v70.8.1 部署提交 e828b57 的 muse-tab/index.html（git show；或 --src 指定文件）。
   输出：打了「开关补丁」的临时页（--out，缺省 os.tmpdir()/pyq_v709probe_<sha8>.html），只写临时目录、不动仓库。
   补丁全部由 window 上的开关控制，开关全关＝输入页（--selftest 照规格探针 dbg4.js 自证，另加全样本离屏 innerHTML 逐字节比）。
   来历（规格探针在会话 scratchpad，不进仓库，这里合成一份）：
     第 1 步  probe/A/mkpage.js          __PM* 一族（下表），原样照搬
     第 2 步  probe/revgeo/mk_pages.py   pm_txbx4 段：§2.4.5 系统框按首 / 末行墨迹外扩 tx / bx（__TXBX），a[0] 由 tx 取代（__TXA0）
     第 3 步  P16 折算（probe/final/pm_p16.html 对 pm_txbx4.html 的一行差异）：系统内最大谱表间距先扣 stFloor−6.5（__P16L，§2.1 P16、geo-m5）
     第 4 步  删 sl（verify/geo2/pm_nosl.html 对 pm_p16.html 的一行差异）：系统间不再取跨系统天际线 sl（__NOSL，§2.5、D-11）
   输入是 e828b57 时输出与规格探针页 pm_nosl.html 逐字节相同（OUT_SHA256 记它的 sha256，--selftest 核）。
   开关（window.*，全关＝HEAD）：
     __PM      五线谱行不加简谱口径 botExtra、topExtra 按本声部自有记号定档；加线区 relU / relD、力度带 dynBand 只看本系统小节（≈stEx＋sysRes）
     __PMZ     五线谱行首行之上的 topExtra / ledUp、末行之下的 dynBand / ledDn 归零（同 §2.4.5「由 tx / bx 取代」）
     __PMPAD   页框按毫米：上 round(10.6mm)、下 ceil(10mm)（870 下 44 / 42；≈pgMm）
     __PMF     下限 stFloor（花括号组内 6.5 / 有词 8＋2.8(n−1) / 其余 6.5 sp）＋系统间 P16（≈sysOff）
     __PMA     天际线近似：画完按墨迹求谱线到谱线所需净距 ll（墨迹 3.75 / 歌词 11.25 / 横向 1.875），跨系统 sl；记进 AV_HINT
     __PMONLY  ll 只记超出下限的部分（§2.4.4 O2）；sl 只记 >63.75
     __PMO2    末行孤小节两遍断行（§2.10.1）　__PMP  乐句断行 V5c（§2.10.2）　__PMO / __PMOL / __PMOP  一遍罚分的旧写法（不用）
     __SKYP    性能原型：每遍把五线谱行墨迹解析成 2px 列天际线、逐对求距，计时累加到 __skyMs（不改谱面）
     __PMLY / __PMV  调试用（只看歌词 / 改有词下限），定稿不用
     __TXBX / __TXA0 / __P16L / __NOSL  见上第 2–4 步
     AV_LCLR   页面已有的全局 var（HEAD 2）：FAB 置 7.5＝P12 歌词对本行墨迹 1 sp
   读数（window.*）：__pmNC 不收敛系统数 · __pmPassMax 最大遍号（0 起）· __pmDrop 量 ll 时丢弃的框数 · __skyMs / __skyN / __skyPairs / __skyRows（__SKYP）
   口径：FAB＝{__PM, __PMF, __PMA, __PMZ, AV_LCLR:7.5, __PMONLY, __PMPAD, __PMO2, __PMP}（≈L0：竖向＋页框＋断行，探针 A / revgeo）；
         FINAL＝FAB＋{__TXBX, __TXA0, __P16L, __NOSL}（定稿口径；§1.0 inkNeed 自测、§2.12 性能检查①、§3.12 / A15 C17 先量、撑满原型都在它上面做）。
   用法：node tests/lib/v709_probe.js [--src 文件] [--out 文件] [--selftest | --inkneed | --perf [--rounds N] | --c17 | --vjust [--shots 目录] [--strokes N]]
         （--inkneed＝geom_census.inkNeed 自测，§1.0；--perf＝性能检查①，§2.12；--c17＝普查 C17 先量，§8.3 0b 第 7 项；
          --vjust＝撑满原型，§8.3 0b 第 6 项：探针页加第 5 步 __VJ，量 A5 达成率与例外页、P17 / P20 灵敏度、每笔换段数，--shots 出撑满前后样张）
         const VP = require('./lib/v709_probe'); const f = VP.build().file; await page.goto('file://' + f); await VP.setSwitches(page, VP.FINAL);
   env：CHROMIUM_PATH（--selftest）。 */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const BASE_COMMIT = 'e828b574c9bbd4cc70ae252b4e100d2c6f22bf79';   /* v70.8.1 部署提交（muse-tab/index.html 与 HEAD 421ef56 相同） */
const BASE_SHA256 = 'dfbbeabfde2056c2d59aacdcf1d677b55a12c794ef135e8c13e50f9192c14d28';   /* e828b57:muse-tab/index.html */
const OUT_SHA256 = 'cc96241da469a8df89d69c1b57ff22357b771c4c822b6f2e467973e1f389a44b';    /* 规格探针页 verify/geo2/pm_nosl.html（输入 e828b57 时本脚本输出应与它逐字节相同） */
const ROOT = path.resolve(__dirname, '..', '..', '..');
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const FAB = { __PM: 1, __PMF: 1, __PMA: 1, __PMZ: 1, AV_LCLR: 7.5, __PMONLY: 1, __PMPAD: 1, __PMO2: 1, __PMP: 1 };
const FINAL = Object.assign({}, FAB, { __TXBX: 1, __TXA0: 1, __P16L: 1, __NOSL: 1 });
/* 全部开关名（setSwitches 先逐个删掉再赋值；AV_LCLR 另外复位到 HEAD 值 2） */
const SW_KEYS = ['__PM', '__PMZ', '__PMPAD', '__PMF', '__PMA', '__PMONLY', '__PMO', '__PMOL', '__PMOP', '__PMO2', '__PMP', '__SKYP', '__PMLY', '__PMV',
  '__TXBX', '__TXA0', '__P16L', '__NOSL', '__VJ', '__VJP', '__VJED'];
const AV_LCLR_HEAD = 2;

/* 补丁：第 1–4 步（锚点必须恰 1 处，否则抛错；替换按字面插入） */
function patch(src) {
  let s = src;
  const rep = (a, b) => { const n = s.split(a).length - 1; if (n !== 1) throw new Error('锚点出现 ' + n + ' 次：' + a.slice(0, 80)); s = s.replace(a, () => b); };
  /* ===== 第 1 步：probe/A/mkpage.js（原样） ===== */
  /* 1 加线区按本系统 */
  rep('relU=S.relU; relD=S.relD;', 'relU=S.relU; relD=S.relD; if(window.__PM && sysMis && !(LX && LX.hasL(i))){ const T9=__pmLed(i, nt2, sysMis); relU=T9.u; relD=T9.d; } if(window.__PMZ && !(LX && LX.hasL(i))){ relD=0; }');
  /* 2 力度带按本系统 + 五线谱行不加 botExtra */
  rep('const lyrDrop = botExtra + LYR_CLEAR + LYR_ASC + dynBand + ((vp && vp.b[i]) || 0);',
    'const dynBand2 = (window.__PM && sysMis)? ((!AV_VOC[i] && [...sysMis].some(mi=>{ const m=song.measures[mi]; return (((m.voxes||[])[i])||[]).some(c=>c && c.dyn) || (lyP && (((m.voxes||[])[i+1])||[]).some(c=>c && c.dyn)); }))? 12 : 0) : dynBand;\n' +
    '    const lyrDrop = ((window.__PM && st)? 0 : botExtra) + LYR_CLEAR + LYR_ASC + ((window.__PMZ && st)? 0 : dynBand2) + ((vp && vp.b[i]) || 0);');
  /* 3 五线谱行 topExtra 改按本声部五线谱自有记号 */
  rep('y += (st? 48*vv + topExtra*1.8 + ledUp', 'y += (st? 48*vv + (window.__PMZ? 0 : ((window.__PM && sysMis)? __pmTop(i, sysMis) : topExtra)*1.8) + (window.__PMZ? 0 : ledUp)');
  /* 4 页框毫米 */
  rep('const PG_GAP = 26, PG_PAD_TOP = 44, PG_PAD_BOT = 22;', 'const PG_GAP = 26, PG_PAD_TOP = window.__PMPAD? Math.round(10.6*MM) : 44, PG_PAD_BOT = window.__PMPAD? Math.ceil(10*MM) : 22;');
  /* 5 性能原型 */
  rep('  if(AV.jobs.length || AV_VOC.some(Boolean)){\n    avPlace(AV, p);',
    '  if(window.__SKYP){ const t0=performance.now(); const W2=Math.ceil(CONTENT_W/2)+2; let pairs=0; const prof={};\n' +
    '    for(const k in AV.rows){ const R=avRowGet(AV.rows[k], p); const T=new Float32Array(W2).fill(1e9), B=new Float32Array(W2).fill(-1e9);\n' +
    '      const put=b=>{ const a=Math.max(0,Math.floor((b[0]-1.875)/2)), e=Math.min(W2-1,Math.floor((b[2]+1.875)/2)); for(let c=a;c<=e;c++){ if(b[1]<T[c]) T[c]=b[1]; if(b[3]>B[c]) B[c]=b[3]; } };\n' +
    '      R.ink.forEach(put); R.lyr.forEach(put); prof[k]={T,B}; }\n' +
    '    systems.forEach((sys,si)=>{ for(let vi=0; vi+1<song.voxVoices.length; vi++){ const U=prof[si+\':\'+vi], D=prof[si+\':\'+(vi+1)]; if(!U||!D) continue; let m=1e9; for(let c=0;c<W2;c++){ const d=D.T[c]-U.B[c]; if(d<m) m=d; } pairs++; } });\n' +
    '    window.__skyMs=(window.__skyMs||0)+performance.now()-t0; window.__skyN=(window.__skyN||0)+1; window.__skyPairs=pairs; window.__skyRows=Object.keys(AV.rows).length; }\n' +
    '  if(AV.jobs.length || AV_VOC.some(Boolean)){\n    avPlace(AV, p);');
  /* 辅助函数：插在 sysMetrics 之前 */
  rep('function sysMetrics(topExtra, botExtra,',
    'function __pmLed(i, nt2, sysMis){ let clefC=nt2, u=0, d=0;\n' +
    '  song.measures.forEach((m,mi3)=>{ const K3m=staffKeyInfoV(mi3, i); (m.voxes[i]||[]).forEach(c=>{\n' +
    '    if(c.clef && CLEF_BOT[c.clef]) clefC=c.clef;\n' +
    '    if(!c.deg || !sysMis.has(mi3)) return;\n' +
    '    const SBOT=(CLEF_BOT[clefC]||37)+(clefC!==nt2? (K3m.c8||0) : 0);\n' +
    '    const chk=s2=>{ if(s2>SBOT+11) u=Math.max(u, s2-(SBOT+11)); if(s2<SBOT-5) d=Math.max(d, (SBOT-5)-s2); };\n' +
    '    chk(K3m.step0+(c.deg-1)+(c.oct||0)*7);\n' +
    '    (c.adds||[]).forEach(a=>{ if(a&&a.deg) chk(K3m.step0+(a.deg-1)+(a.oct||0)*7); }); }); });\n' +
    '  return {u, d}; }\n' +
    'function __pmTop(i, sysMis){ let up=0; const NT=song.voxNotations||[]; let f0=-1; for(let k=0;k<NT.length;k++) if(isStaffNota(NT[k])){ f0=k; break; }\n' +
    '  const first = f0===i && !(song.tabVoices||[]).length;\n' +
    '  sysMis.forEach(mi=>{ const m=song.measures[mi]; (((m.voxes||[])[i])||[]).forEach(c=>{ if(!c) return;\n' +
    '    if(c.tup) up=Math.max(up,2); if(c.ferm) up=Math.max(up, c.chord?3:2); if(c.breath) up=Math.max(up,1);\n' +
    '    if(c.chord || (c.chords||[]).some(x=>x&&x.chord)) up=Math.max(up,3);\n' +
    '    if(!c.deg) return; if(c.artic) up=Math.max(up, artOrder(c).length>1?2:1); if(c.fing||(c.adds||[]).some(a=>a&&a.fing)) up=Math.max(up,1);\n' +
    '    if(c.orn||c.graceA||c.grace) up=Math.max(up,1); });\n' +
    '    if(first && (m.label||m.keyTo||(m.tempos||[]).some(pt=>pt&&!pt.hide&&+pt.bpm>0))) up=Math.max(up,2); });\n' +
    '  return up>=3?16: up>=2?11: up>=1?7:0; }\n' +
    'function sysMetrics(topExtra, botExtra,');

  /* ===== 第二批开关 =====
     __PMF  下限：同系统相邻两条五线谱（非对照行）谱线净距 ≥ 花括号组内 6.5 / 上一行有词 8+2.8×(段数−1) / 其余 6.5 线距；系统间（同页口径）≥ max(8.5, 两系统各自最大谱表间距+1) 线距
     __PMA  天际线近似：画完按全部墨迹（含歌词、两边谱表框）求「谱线到谱线」所需净距 ll（相对口径，与本遍行距无关；上一行歌词按本遍 b 补空的变化量预先平移），
            净空 墨迹 3.75 / 歌词 11.25、横向容差 1.875；系统间同法求 sl。记进 AV_HINT（同 avPads 的 a/b/z），下一遍 sysMetrics / 分页按它取 max。不再加 a 补空 */
  rep('    if(vp && vp.a[i]) y += vp.a[i];   /* v69.7 避让补空：谱表上方 */',
    '    const __pmHasPv = st && !dual && __pmPv!=null;\n' +
    '    if((window.__PMF || window.__PMA) && __pmHasPv){ const gLL=(y-36)-(__pmPvY-6); let fl=window.__PMF? __pmFloor(__pmPv, i)*7.5 : 0; if(window.__PMA && vp && vp.ll && vp.ll[i]!=null) fl=Math.max(fl, vp.ll[i]); if(gLL<fl) y+=fl-gLL; }\n' +
    '    if(vp && vp.a[i] && !(window.__PMA && __pmHasPv)) y += vp.a[i];   /* v69.7 避让补空：谱表上方 */');
  rep('    voxYs.push(y); lyricY0.push(y + lyrDrop + ledL);',
    '    voxYs.push(y); lyricY0.push(y + lyrDrop + ledL); if(st && !dual){ __pmPv=i; __pmPvY=y; } else { __pmPv=null; }');
  rep('  const DG = [], VT = [];', '  let __pmPv=null, __pmPvY=0;\n  const DG = [], VT = [];');
  rep('      nat += h + M.gap;', '      nat += (window.__PMF || window.__PMA)? __pmOff(si) : h + M.gap;');
  rep('  const PF = pgFlow(SQH);',
    '  const __pmStRows = M2=>{ const r=[]; (M2.voxYs||[]).forEach((y,vi)=>{ const nt=(song.voxNotations||[])[vi]; if(isStaffNota(nt) && !(song.voxDual||[])[vi] && !(vlCtx() && vlCtx().lay(vi))) r.push({vi, t:y-36-((M2.dg||[])[vi]||0), b:y-6-((M2.dg||[])[vi]||0)}); }); return r; };\n' +
    '  const __pmMaxInt = M2=>{ const r=__pmStRows(M2); let m=0; for(let k=1;k<r.length;k++) m=Math.max(m, (r[k].t-r[k-1].b)/7.5); return m; };\n' +
    '  const __pmOff = si=>{ const h=sysM[si].h; let o=h+M.gap;\n' +
    '    if(si+1<systems.length){ const A=__pmStRows(sysM[si]), B=__pmStRows(sysM[si+1]); if(A.length && B.length){ let LL=window.__PMF? Math.max(8.5, __pmMaxInt(sysM[si])+1, __pmMaxInt(sysM[si+1])+1)*7.5 : 0;\n' +
    '      const vS = window.__PMA && AVH? AVH.get(avKey(systems[si])) : null; if(vS && vS.sl!=null) LL=Math.max(LL, vS.sl);\n' +
    '      o=Math.max(o, A[A.length-1].b+LL-B[0].t); } }\n' +
    '    return o; };\n' +
    '  const PF = pgFlow(SQH);');
  rep('    const need = window.__pyqAvOff? new Map() : avPads(AV, p, systems, sysY, sysM, AVH);',
    '    const need = window.__pyqAvOff? new Map() : avPads(AV, p, systems, sysY, sysM, AVH);\n' +
    '    window.__pmPassMax=Math.max(window.__pmPassMax||0, AV_PASS); if(AV_PASS>=2 && !avPadSame(AVH, need)) window.__pmNC=(window.__pmNC||0)+1;');
  rep('  if(AV.jobs.length || AV_VOC.some(Boolean)){\n    avPlace(AV, p);', '  if(AV.jobs.length || AV_VOC.some(Boolean) || window.__PMA){\n    avPlace(AV, p);')
  rep("    if(z(a, 'z')!==z(b, 'z')) return false;", "    if(z(a, 'z')!==z(b, 'z')) return false;\n    if(JSON.stringify((a&&a.ll)||[])!==JSON.stringify((b&&b.ll)||[]) || ((a&&a.sl)||null)!==((b&&b.sl)||null)) return false;")
  rep('      P.b[vi] = dB>-Infinity? Math.max(0, up5(ub+dB)) : 0;',
    '      P.b[vi] = dB>-Infinity? Math.max(0, up5(ub+dB)) : 0;\n' +
    '      if(window.__PMA && Pv && AV.rows[si+\':\'+(vi-1)]===Pv && isStaffNota((song.voxNotations||[])[vi]) && !(song.voxDual||[])[vi] && !(song.voxDual||[])[vi-1] && isStaffNota((song.voxNotations||[])[vi-1])){\n' +
    '        const dbp=(P.b[vi-1]||0)-(U? (U.b[vi-1]||0) : 0); const ll=__pmLL(Pv, Rw, p, sysY[si], sysM[si], vi-1, sysY[si], sysM[si], vi, dbp); if(ll>-Infinity){ if(!P.ll) P.ll=[]; const fl9=(window.__PMONLY? __pmFloor(vi-1, vi)*7.5 : -1); P.ll[vi]=(ll>fl9)? up5(ll) : null; P.a[vi]=0; any=true; } }');
  rep('    if(P.z) any = true;\n    if(any) need.set(key, P);',
    '    if(P.z) any = true;\n' +
    '    if(window.__PMA && si+1<systems.length){ const st2=__pmStIdx(); if(st2.length && !(song.tabVoices||[]).length){ const l=st2[st2.length-1], f=st2[0]; const Ru=AV.rows[si+\':\'+l], Rl=AV.rows[(si+1)+\':\'+f];\n' +
    '      if(Ru && Rl){ const dbp=(P.b[l]||0)-(U? (U.b[l]||0) : 0); const sl=__pmLL(Ru, Rl, p, sysY[si], sysM[si], l, sysY[si+1], sysM[si+1], f, dbp); if(sl>-Infinity){ P.sl=(!window.__PMONLY || sl>63.75)? up5(sl) : null; any=true; } } } }\n' +
    '    if(any) need.set(key, P);');
  rep('function avPads(AV, p, systems, sysY, sysM, used){',
    'function __pmFloor(a,b){ const G=voxGroupsOf(song)||[]; if(G.some(g=>g.type===\'brace\'&&g.from<=a&&g.to>=b)) return 6.5; const n=lyrRowsOf(a); return n>0? (window.__PMV||8)+2.8*(n-1) : 6.5; }\n' +
    'function __pmStIdx(){ const nV=song.voxVoices.length, NT=song.voxNotations||[], DU=song.voxDual||[], LX=vlCtx(); const st=[]; for(let vi=0;vi<nV;vi++) if(isStaffNota(NT[vi]) && !DU[vi] && !(LX && LX.lay(vi))) st.push(vi); return st; }\n' +
    '/* 谱线到谱线所需净距：上一行（墨迹 3.75、歌词 11.25〔按 dbp 预平移〕、谱表框）对下一行（墨迹、谱表框），各自相对本行谱线（上一行底线 / 下一行顶线） */\n' +
    'function __pmLL(Ru, Rl, p, yU, MU, vu, yL, ML, vl, dbp){ avRowGet(Ru, p); avRowGet(Rl, p);\n' +
    '  const bU = yU + MU.voxYs[vu] - 6 - ((MU.dg||[])[vu]||0), tL = yL + ML.voxYs[vl] - 36 - ((ML.dg||[])[vl]||0);\n' +
    '  const xU=(Ru.x0||0)+1, xL=(Rl.x0||0)+1, ok=(b,x)=> b[2]>x && (b[3]-b[1])<=100; window.__pmDrop=(window.__pmDrop||0)+Ru.ink.filter(e=>!ok(e,xU)).length;\n' +
    '  const U = (window.__PMLY? [] : Ru.ink.filter(e=>ok(e,xU)).map(e=>[e[0], e[3]-bU, e[2], 3.75])).concat(Ru.lyr.map(e=>[e[0], e[3]-bU+dbp, e[2], 11.25])); if(!window.__PMLY) U.push([xU, 0, PAGE_W-MARGIN, 3.75]);\n' +
    '  const Lb = Rl.ink.filter(b=>ok(b,xL)).map(b=>[b[0], b[1]-tL, b[2]]); Lb.push([xL, 0, PAGE_W-MARGIN]);\n' +
    '  const B=new Map(); Lb.forEach(b=>{ for(let k=Math.floor(b[0]/16), e=Math.floor(b[2]/16); k<=e; k++){ let L=B.get(k); if(!L) B.set(k,L=[]); L.push(b); } });\n' +
    '  let d=-Infinity; const T=1.875; for(const e of U){ for(let k=Math.floor((e[0]-T)/16), z=Math.floor((e[2]+T)/16); k<=z; k++){ const L=B.get(k); if(!L) continue; for(const b of L){ if(b[0]<e[2]+T && b[2]>e[0]-T){ const v=e[1]+e[3]-b[1]; if(v>d) d=v; } } } }\n' +
    '  return d; }\n' +
    'function avPads(AV, p, systems, sysY, sysM, used){');

  rep("(AV.rows[sIdx+':'+vi] = {ink:[], lyr:[], mk:[], pend:[], sB:staffB, sT:staffT})", "(AV.rows[sIdx+':'+vi] = {ink:[], lyr:[], mk:[], pend:[], sB:staffB, sT:staffT, x0:oxH})");

  /* ===== 第三批开关：断行 =====
     __PMO  末行孤小节罚分 150（末行 1 小节或自然宽 <1/3 行宽；行首是强制断点的不罚）
     __PMP  V5c 乐句：「4 小节能自然排进一行」的谱（每个完整 4 小节窗口自然宽和 ≤1.15 行宽且刚杆和 ≤ 行宽，占 ≥75%）开乐句罚分，并给这类谱加压缩上限 1.25 */
  rep('      if(!song.chordOnly || j>=n || secSt[j]) return 0;', '      if(!(song.chordOnly || __pmPhrOn) || j>=n || secSt[j]) return 0;');
  rep('    const clsOf = (w, aw)=> w>aw? 0 : (w>=aw*0.87? 1 : (w>=aw*0.70? 2 : 3));',
    '    let __pmPhrOn=false; if(window.__PMP){ let ok=0, tot=0; for(let a=0; a+3<n; a+=4){ let W4=0, R4=0; for(let k=a;k<a+4;k++){ W4+=W[k]; R4+=R[k]; } tot++; if(W4<=1.15*availW && R4<=availW) ok++; } __pmPhrOn = tot>0 && ok/tot>=0.75; }\n' +
    '    const clsOf = (w, aw)=> w>aw? 0 : (w>=aw*0.87? 1 : (w>=aw*0.70? 2 : 3));');
  rep('        if(i < j-1 && rg > aw && (rg > aw*SQZ || rg2 > aw)) break;', '        if(i < j-1 && rg > aw && (rg > aw*SQZ || rg2 > aw)) break;\n        if(window.__PMP && __pmPhrOn && i < j-1 && w > aw*1.25) break;');
  rep('        if(i > 0 && song.measures[i].pull === 1 && song.measures[i].pgbrk !== 1) pen += PULL_PEN;', '        if(window.__PMO && j===n && n>1 && ((j-i===1 || w < aw/3) || (window.__PMOL && w > aw)) && !(i>0 && fb[i])) pen += (window.__PMOP||150);\n        if(i > 0 && song.measures[i].pull === 1 && song.measures[i].pgbrk !== 1) pen += PULL_PEN;');
  rep('        pen += pPen + (song.chordOnly && innerSec? 120 : 0);', '        pen += pPen + ((song.chordOnly || __pmPhrOn) && innerSec? 120 : 0);');


  /* __PMO2：两遍断行——先按原代价排；末行是孤小节（1 小节或 <1/3 行宽、行首不是强制断点）时再排一遍：孤小节罚 100，且任何多小节行压缩比 f>0.5（吃掉一半以上弹簧）不可行；第二遍系统数不多于第一遍才采用 */
  rep('    cuts.push(n);', '    cuts.push(n);\n    if(window.__PMO2 && !window.__pmSecond && cuts.length>2){ const a0=cuts[cuts.length-2]; let w0=0; for(let k=a0;k<n;k++) w0+=W[k]; if((n-a0===1 || w0 < (availW-indOf(a0))/3) && !(a0>0 && fb[a0])){ let S2=null; window.__pmSecond=true; try{ S2=layoutSystems(); } finally{ window.__pmSecond=false; } if(S2 && S2.length <= cuts.length-1) return S2; } }');
  rep('        if(window.__PMP && __pmPhrOn && i < j-1 && w > aw*1.25) break;', '        if(window.__PMP && __pmPhrOn && i < j-1 && w > aw*1.25) break;\n        if(window.__pmSecond && i < j-1 && w > aw && (w-aw)/Math.max(1, w-rg) > 0.5) continue;');
  rep("if(window.__PMO && j===n && n>1 && ((j-i===1 || w < aw/3) || (window.__PMOL && w > aw)) && !(i>0 && fb[i])) pen += (window.__PMOP||150);", "if((window.__PMO || window.__pmSecond) && j===n && n>1 && ((j-i===1 || w < aw/3) || (window.__PMOL && w > aw)) && !(i>0 && fb[i])) pen += (window.__pmSecond? 100 : (window.__PMOP||150));");

  /* ===== 第 2 步：probe/revgeo/mk_pages.py 的 pm_txbx4 段（§2.4.5；审核② geo-M2） ===== */
  rep('  let y = diagH + 6*vs;\n', '  let y = diagH + 6*vs; if(window.__TXBX && vp && vp.tx) y += vp.tx;\n');
  rep('  if(vp && vp.z) y += vp.z;   /* v69.7 避让补空：系统底 */', '  if(window.__TXBX){ if(vp && vp.bx) y += vp.bx; } else if(vp && vp.z) y += vp.z;   /* v69.7 避让补空：系统底 */');
  rep('    if(vp && vp.a[i] && !(window.__PMA && __pmHasPv)) y += vp.a[i];', '    if(vp && vp.a[i] && !(window.__PMA && __pmHasPv) && !(window.__TXBX && window.__TXA0 && i===0)) y += vp.a[i];');
  rep('      P.a[vi] = dA>-Infinity? Math.max(0, up5(ua+dA)) : 0;', '      P.a[vi] = dA>-Infinity? Math.max(0, up5(ua+dA)) : 0;\n      if(window.__TXBX && window.__TXA0 && vi===0) P.a[vi] = 0;');
  rep('    P.z = dZ>-Infinity? Math.max(0, up5((U? U.z||0 : 0)+dZ)) : 0;', '    P.z = dZ>-Infinity? Math.max(0, up5((U? U.z||0 : 0)+dZ)) : 0; if(window.__TXBX) P.z = 0;');
  rep('    if(any) need.set(key, P);\n  });\n  return need;\n}\n/* v70.7 B 组（§3.5 ④）各行上下留白', [
    '    if(window.__TXBX){ const st3=__pmStIdx(); if(st3.length && !(song.tabVoices||[]).length){',
    "      const f=st3[0], l=st3[st3.length-1], Rf=AV.rows[si+':'+f], Rl=AV.rows[si+':'+l];",
    '      const okb=(R,b)=> b[2]>(R.x0||0)+1 && (b[3]-b[1])<=100;',
    '      if(Rf){ avRowGet(Rf,p); let t=Infinity; Rf.ink.concat(Rf.lyr).forEach(b=>{ if(okb(Rf,b) && b[1]<t) t=b[1]; });',
    '        if(t<Infinity){ const txU=U? (U.tx||0) : 0; const v=up5(Math.max(0, top-(t-txU)+3.75)); P.tx=v; if(v) any=true; } }',
    '      if(Rl){ avRowGet(Rl,p); let bb=-Infinity; Rl.ink.concat(Rl.lyr).forEach(b=>{ if(okb(Rl,b) && b[3]>bb) bb=b[3]; });',
    '        if(bb>-Infinity){ const bxU=U? (U.bx||0) : 0; const v=up5(Math.max(0, bb-(top+h-bxU)+3.75)); P.bx=v; if(v) any=true; } }',
    '    } }',
    '    if(any) need.set(key, P);',
    '  });',
    '  return need;',
    '}',
    '/* v70.7 B 组（§3.5 ④）各行上下留白'].join('\n'));
  rep('if(JSON.stringify((a&&a.ll)||[])!==JSON.stringify((b&&b.ll)||[]) || ((a&&a.sl)||null)!==((b&&b.sl)||null)) return false;',
    'if(JSON.stringify((a&&a.ll)||[])!==JSON.stringify((b&&b.ll)||[]) || ((a&&a.sl)||null)!==((b&&b.sl)||null) || ((a&&a.tx)||0)!==((b&&b.tx)||0) || ((a&&a.bx)||0)!==((b&&b.bx)||0)) return false;');

  /* ===== 第 3 步：P16 折算（pm_p16.html 对 pm_txbx4.html）：有词行→下一行先扣 stFloor−6.5（1.5＋2.8(n−1)），其余不扣 ===== */
  rep('m=Math.max(m, (r[k].t-r[k-1].b)/7.5); return m; };', 'm=Math.max(m, (r[k].t-r[k-1].b)/7.5 - (window.__P16L? (__pmFloor(r[k-1].vi, r[k].vi)-6.5) : 0)); return m; };');

  /* ===== 第 4 步：删 sl（pm_nosl.html 对 pm_p16.html）：系统框已含墨迹外扩，跨系统天际线不再进系统间 ===== */
  rep('if(vS && vS.sl!=null) LL=Math.max(LL, vS.sl);', 'if(vS && vS.sl!=null && !window.__NOSL) LL=Math.max(LL, vS.sl);');
  return s;
}

/* ===== 第 5 步（可选，build({vj:true})；撑满原型，规格 §8.3 0b 第 6 项、§2.9.1、§2.1「撑满上限」；分页断行组第 1 天，工程审核 eng-M4） =====
   开关 __VJ：贪心分页（pgFlow）之后、sysY 定下之前，把非末页按 §2.9.1 撑满——只往 Y 上加、给被撑开的谱表间以下各行的 voxYs / lyricY0 / vtop 与系统 h 加增量（同 §2.9.2）。
     哪些页撑：分页（非 noPaging、非手机重排）、后面还有页、本页 ≥2 个系统、自然排满率 f＝(末系统框底−内容顶)÷(内容底−内容顶) ≥P18（0.65）。
     间隙与权重（P19）：同页相邻系统间 2.5；五线谱↔五线谱、非花括号组的谱表间（含有词行→下一行）1；花括号组内 0；挨着简谱 / 六线谱 / 对照行的 0（a 不撑）。
     上限（§2.1 撑满上限，唯一定义）：有词行→下一行 ≤max(P15′＝11＋s(n−1), 撑满前)；其余非花括号谱表间 ≤撑满前＋P20（3 sp）；系统间 ≤max(min(2×撑满前, P17＝20 sp), 撑满前)；
       夹紧：谱表间的折算值（减 stFloor−6.5）撑后 ≤相邻（同页）系统间 −1 sp。注水＝按权重求 λ（二分）；全部到上限仍不满则余量留页底（capped）。
     取整：每个增量取到 0.5px，未冻结的间隙从后往前吸收余数，末系统框底与内容底差 <0.5px。末页不撑：沿用上一页的 λ（不超上限），放不下按比例缩到恰好放下。
   参数可由 window.__VJP 覆盖（灵敏度：sysCap / sysK / stCap / lyrMax / fill / wSys / wSt）；__VJED＝0 时编辑器书写态不撑（≈vjEd＝0）。
   读数：window.__vjRec＝最后一遍的逐页记录 [{p, n, f, S, C, lam, capped, last, did, gaps}]（S 余量、C 可撑总量，px）。
   系统边界不是五线谱行（简谱 / 六线谱 / 对照）时系统间按系统框量（参照线＝框底 / 框顶），这是原型的保守近似——五线谱边界以外由 b 的 jpSky 再定（§8.2）。 */
function vjPlan(C) {
  const SG = 7.5, sysM = C.sysM, systems = C.systems, Y = C.PF.Y, Pg = C.PF.Pg, nP = C.PF.n, step = C.PG_H + C.PG_GAP;
  const P = Object.assign({ sysCap: 20, sysK: 2, stCap: 3, lyrMax: 11, fill: 0.65, wSys: 2.5, wSt: 1 }, window.__VJP || {});
  const NT = song.voxNotations || [], DU = song.voxDual || [], LX = vlCtx(), nV = (song.voxVoices || []).length, hasTab = !!(song.tabVoices || []).length;
  const G = voxGroupsOf(song) || [], br = (a, b) => G.some(g => g.type === 'brace' && g.from <= a && g.to >= b);
  const vl = LAY_VS * LAY_RG.lyric, s = Math.ceil(2 * Math.max(19, 21 * vl)) / 2 / SG;
  const isSt = vi => isStaffNota(NT[vi]) && !DU[vi] && !(LX && LX.lay(vi));
  const rows = []; for (let vi = 0; vi < nV; vi++) if (!(LX && LX.lay(vi))) rows.push(vi);
  const fl0 = (a, b) => br(a, b) ? 6.5 : (lyrRowsOf(a) > 0 ? 8 + s * (lyrRowsOf(a) - 1) : 6.5);
  const stGaps = si => { const M2 = sysM[si], out = [];
    for (let k = 1; k < rows.length; k++) { const a = rows[k - 1], b = rows[k]; if (!isSt(a) || !isSt(b)) continue;
      const n0 = (M2.voxYs[b] - 36) - (M2.voxYs[a] - 6), nl = lyrRowsOf(a), B = br(a, b);
      const capV = B ? n0 : (nl > 0 ? Math.max((P.lyrMax + s * (nl - 1)) * SG, n0) : n0 + P.stCap * SG);
      out.push({ kind: B ? 'brace' : (nl > 0 ? 'lyr' : 'st'), si, a, b, n0, w: B ? 0 : P.wSt, capV, fl: fl0(a, b) }); }
    return out; };
  const botRef = si => { const vi = rows[rows.length - 1]; return (vi != null && isSt(vi)) ? sysM[si].voxYs[vi] - 6 : sysM[si].h; };
  const topRef = si => { const vi = rows[0]; return (vi != null && isSt(vi) && !hasTab) ? sysM[si].voxYs[vi] - 36 : 0; };
  const pageSys = p => systems.map((_, i) => i).filter(i => Pg[i] === p);
  const build = idx => {
    const sg = [], st = [];
    for (let j = 0; j + 1 < idx.length; j++) { const k = idx[j], k2 = idx[j + 1], n0 = (Y[k2] + topRef(k2)) - (Y[k] + botRef(k));
      sg.push({ kind: 'sys', j, n0, w: P.wSys, capV: Math.max(Math.min(P.sysK * n0, P.sysCap * SG), n0) }); }
    idx.forEach((si, j) => stGaps(si).forEach(g => { g.j = j; st.push(g); }));
    const incOf = lam => {
      const is = sg.map(g => Math.max(0, Math.min(g.w * lam, g.capV - g.n0)));
      const it = st.map(g => { if (!g.w) return 0; let v = Math.min(g.w * lam, g.capV - g.n0);
        const adj = []; if (g.j > 0) adj.push(sg[g.j - 1].n0 + is[g.j - 1]); if (g.j < sg.length) adj.push(sg[g.j].n0 + is[g.j]);
        if (adj.length) v = Math.min(v, Math.min(...adj) - SG + (g.fl - 6.5) * SG - g.n0);
        return Math.max(0, v); });
      let tot = 0; is.forEach(v => { tot += v; }); it.forEach(v => { tot += v; });
      return { is, it, tot }; };
    let lmax = 0; sg.concat(st).forEach(g => { if (g.w > 0) lmax = Math.max(lmax, (g.capV - g.n0) / g.w); });
    return { sg, st, incOf, lmax };
  };
  /* λ 使总增量＝S（不超上限）；S ≥ 可撑总量时取上限（capped） */
  const solve = (B, S, lamMax) => {
    const hi0 = lamMax != null ? Math.min(lamMax, B.lmax) : B.lmax, top = B.incOf(hi0);
    if (top.tot <= S + 1e-9) return { lam: hi0, r: top, capped: lamMax == null || hi0 >= B.lmax - 1e-9 };
    let lo = 0, hi = hi0; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (B.incOf(m).tot > S) hi = m; else lo = m; }
    return { lam: lo, r: B.incOf(lo), capped: false };
  };
  /* 取整到 0.5px：先四舍五入，余数从后往前给还没到上限的间隙（只按 0.5 步），总和不超 S */
  const round = (B, r, S, fill) => {
    const G2 = B.sg.map((g, q) => ({ g, v: r.is[q], kind: 'is', q })).concat(B.st.map((g, q) => ({ g, v: r.it[q], kind: 'it', q })));
    G2.forEach(x => { x.v = Math.round(2 * x.v) / 2; x.room = Math.floor(2 * Math.max(0, x.g.capV - x.g.n0 - x.v)) / 2; });
    let sum = 0; G2.forEach(x => { sum += x.v; });
    let res = S - sum;
    const order = G2.filter(x => x.g.w > 0).sort((a, b) => b.g.j - a.g.j || (a.kind === 'is' ? -1 : 1));
    if (res < 0) { for (const x of order) { if (res >= 0) break; const d = Math.min(x.v, Math.ceil(-2 * res) / 2); x.v -= d; res += d; } }
    else if (fill) { for (const x of order) { if (res < 0.5) break; const d = Math.min(x.room, Math.floor(2 * res) / 2); x.v += d; res -= d; x.room -= d; } }
    r.is = r.is.map((_, q) => G2.find(x => x.kind === 'is' && x.q === q).v); r.it = r.it.map((_, q) => G2.find(x => x.kind === 'it' && x.q === q).v);
    r.tot = 0; r.is.forEach(v => { r.tot += v; }); r.it.forEach(v => { r.tot += v; });
    return r;
  };
  const apply = (idx, B, r) => {
    let acc = 0;
    idx.forEach((si, j) => {
      if (j > 0) acc += r.is[j - 1];
      let inner = 0;
      B.st.forEach((g, q) => { const d = r.it[q]; if (g.j !== j || !d) return;
        const M2 = sysM[si]; for (let vi = g.b; vi < nV; vi++) { M2.voxYs[vi] += d; M2.lyricY0[vi] += d; if (M2.vtop && M2.vtop[vi] != null) M2.vtop[vi] += d; }
        inner += d; });
      sysM[si].h += inner;
      Y[si] += acc;
      acc += inner;
    });
  };
  const rec = []; let lamPrev = null;
  for (let p = 0; p < nP; p++) {
    const idx = pageSys(p), last = p === nP - 1; if (!idx.length) continue;
    const cTop = Y[idx[0]], cBot = p * step + C.PG_H - C.padBot, lastBot = Y[idx[idx.length - 1]] + sysM[idx[idx.length - 1]].h;
    const f = (lastBot - cTop) / (cBot - cTop), S = cBot - lastBot, R0 = { p, n: idx.length, f: +f.toFixed(4), S: +S.toFixed(2), last, did: false };
    if (idx.length < 2 || S <= 0) { rec.push(Object.assign(R0, { why: idx.length < 2 ? '单系统' : '无余量' })); if (!last) lamPrev = null; continue; }
    if (!last) {
      if (f < P.fill) { rec.push(Object.assign(R0, { why: 'f<' + P.fill })); lamPrev = null; continue; }
      const B = build(idx), sol = solve(B, S), r = round(B, sol.r, S, !sol.capped);
      apply(idx, B, r);
      rec.push(Object.assign(R0, { did: true, C: +B.incOf(B.lmax).tot.toFixed(2), lam: +sol.lam.toFixed(4), capped: sol.capped, tot: +r.tot.toFixed(2),
        gaps: B.sg.map((g, q) => ({ k: 'sys', j: g.j, n0: +(g.n0 / SG).toFixed(3), d: +(r.is[q] / SG).toFixed(3), cap: +(g.capV / SG).toFixed(3) }))
          .concat(B.st.map((g, q) => ({ k: g.kind, j: g.j, a: g.a, b: g.b, n0: +(g.n0 / SG).toFixed(3), d: +(r.it[q] / SG).toFixed(3), cap: +(g.capV / SG).toFixed(3), fl: g.fl }))) }));
      lamPrev = sol.lam;
    } else {
      if (lamPrev == null || !(lamPrev > 0)) { rec.push(Object.assign(R0, { why: '上一页没撑' })); continue; }
      const B = build(idx), sol = solve(B, S, lamPrev), r = round(B, sol.r, S, false);
      apply(idx, B, r);
      rec.push(Object.assign(R0, { did: true, lam: +sol.lam.toFixed(4), lamPrev: +lamPrev.toFixed(4), tot: +r.tot.toFixed(2) }));
    }
  }
  const L = systems.length - 1; if (L >= 0) C.PF.cur = Y[L] + sysM[L].h + C.gap;
  window.__vjRec = rec;
  return rec;
}
function patchVj(src) {
  let s = src;
  const rep = (a, b) => { const n = s.split(a).length - 1; if (n !== 1) throw new Error('锚点出现 ' + n + ' 次：' + a.slice(0, 80)); s = s.replace(a, () => b); };
  rep('function sysMetrics(topExtra, botExtra,', vjPlan.toString().replace(/^function vjPlan\(/, 'function __vjPlan(') + '\nfunction sysMetrics(topExtra, botExtra,');
  rep('  const sysY = PF.Y; let pageIdx = PF.n-1; let cursorY = PF.cur;',
    "  if(window.__VJ && !noPaging && !narrowRe && !(window.__VJED===0 && !OFF && !viewerMode && !PRINT_PAGING && !PRINTING_NOW && !(document.body && document.body.classList.contains('stand')))) __vjPlan({systems, sysM, PF, PG_H, PG_GAP, padBot, gap:M.gap});\n" +
    '  const sysY = PF.Y; let pageIdx = PF.n-1; let cursorY = PF.cur;');
  return s;
}

/* e828b57 的 index.html（git show；取不到就抛错——本脚本只在本机跑，不进 CI） */
function baseSource() {
  return execFileSync('git', ['-C', ROOT, 'show', BASE_COMMIT + ':muse-tab/index.html'], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
}
/* 基线页写到临时目录（自证与对拍用），返回文件路径 */
function baseFile(o) {
  o = o || {};
  const src = baseSource(), f = o.out || path.join(os.tmpdir(), 'pyq_v709base_' + BASE_COMMIT.slice(0, 8) + '.html');
  if (!fs.existsSync(f) || sha(fs.readFileSync(f, 'utf8')) !== sha(src)) fs.writeFileSync(f, src);
  return f;
}
/* 生成探针页：{src 文件, out 文件, vj 加第 5 步撑满开关} → {file, sha256, srcSha256, fromBase}（vj 时输出不再等于规格探针页 pm_nosl.html，S1 只核不带 vj 的输出） */
function build(o) {
  o = o || {};
  const src = o.src ? fs.readFileSync(o.src, 'utf8') : baseSource();
  const out = o.vj ? patchVj(patch(src)) : patch(src), h = sha(out);
  const f = o.out || path.join(os.tmpdir(), 'pyq_v709probe_' + (o.vj ? 'vj_' : '') + h.slice(0, 8) + '.html');
  if (!fs.existsSync(f) || sha(fs.readFileSync(f, 'utf8')) !== h) fs.writeFileSync(f, out);
  return { file: f, sha256: h, srcSha256: sha(src), fromBase: !o.src };
}
/* 页内设开关：先删全部开关、AV_LCLR 复位 HEAD 值、清提示与计数，再按 fl 赋值（fl 为空＝全关＝HEAD） */
async function setSwitches(page, fl) {
  return page.evaluate(([fl, keys, lclr]) => {
    for (const k of keys) delete window[k];
    AV_LCLR = lclr; AV_HINT = null; window.__pmNC = 0; window.__pmPassMax = 0; window.__pmDrop = 0;
    window.__skyMs = 0; window.__skyN = 0;
    for (const k in (fl || {})) { if (k === 'AV_LCLR') AV_LCLR = fl[k]; else window[k] = fl[k]; }
    return true;
  }, [fl || {}, SW_KEYS, AV_LCLR_HEAD]);
}
/* LIB10：曲库种子 lib-os 10 首（tests/v709/keys.js 有 LIB10 时按它的 id，否则按前缀 ^lib-os-；§1.0） */
function lib10() {
  const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'seed-library.json'), 'utf8'));
  let ids = null;
  try { const K = require('../v709/keys.js'); if (Array.isArray(K.LIB10) && K.LIB10.length) ids = K.LIB10; } catch (_) {}
  const L = ids ? ids.map(id => S.find(x => x.id === id)).filter(Boolean) : S.filter(x => /^lib-os-/.test(x.id));
  if (L.length !== 10) throw new Error('LIB10 应为 10 首，实为 ' + L.length);
  return L;
}
module.exports = { BASE_COMMIT, BASE_SHA256, OUT_SHA256, FAB, FINAL, SW_KEYS, patch, build, baseFile, setSwitches, lib10 };

/* ---------- 量曲库（规格探针 verify/geo2/cap_p16.js 的 run 同口径）：每首 {id, t, pages, geo, sysPg, S:[{y0,y1,st:[{vi,mi,b,t}]}], G 组, lyr 段数} ---------- */
async function measureLib(page, L, fl, o) {
  o = o || {};
  await setSwitches(page, fl);
  const out = await page.evaluate(([L, pw]) => {
    const R = [];
    for (const x of L) {
      AV_HINT = null;
      const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
      const m = migrate(JSON.parse(JSON.stringify(x.data)));
      const o = renderOffscreen({ song: m, target: svg, pageW: pw, paperW: pw + 30, crop: false });
      const ks = song; song = m; lyrScan(); const lyr = m.voxVoices.map((_, vi) => lyrRowsOf(vi)); const G = voxGroupsOf(m) || []; song = ks; lyrScan();
      const st = [], seen = new Set();
      svg.querySelectorAll('rect[data-row="vox"][data-staffb]').forEach(r => { const vi = +r.getAttribute('data-vi'), mi = +r.getAttribute('data-mi'), sb = +r.getAttribute('data-staffb'); const k = vi + ':' + sb; if (seen.has(k)) return; seen.add(k); st.push({ vi, mi, b: sb, t: sb - 30 }); });
      const S = o.sysGeo.map(g => ({ y0: g.y0, y1: g.y1, st: [] }));
      st.forEach(q => { const si = o.sysMea.findIndex(r => q.mi >= r[0] && q.mi <= r[1]); if (si >= 0 && !S[si].st.some(z => z.vi === q.vi)) S[si].st.push(q); });
      S.forEach(s => s.st.sort((a, c) => a.vi - c.vi));
      svg.remove();
      R.push({ id: x.id, t: x.title, pages: o.pages, geo: o.geo, sysPg: o.sysPg, sysMea: o.sysMea, S, G: G.map(g => ({ type: g.type, from: g.from, to: g.to })), lyr });
    }
    return { out: R, nc: window.__pmNC || 0, passMax: window.__pmPassMax || 0 };
  }, [L, o.pageW || 870]);
  return out;
}
/* 同页系统间（上系统末谱线底→下系统首谱线顶，sp）、页数（cap_p16.js stats 同口径） */
function gapStats(R) {
  const sy = [];
  for (const r of R.out) for (let i = 0; i + 1 < r.S.length; i++) { if (r.sysPg[i] !== r.sysPg[i + 1]) continue; const A = r.S[i], C = r.S[i + 1]; if (!A.st.length || !C.st.length) continue; sy.push((C.st[0].t - A.st[A.st.length - 1].b) / 7.5); }
  const s = sy.slice().sort((a, b) => a - b), f = v => v.toFixed(2);
  return { pages: R.out.reduce((a, r) => a + r.pages, 0), per: R.out.map(r => r.t.slice(0, 3) + r.pages).join(' '), nc: R.nc,
    sy: s.length ? f(s[0]) + ' / ' + f(s[Math.floor(s.length / 2)]) + ' / ' + f(s[s.length - 1]) : '—', gt10: s.filter(v => v > 10).length + '/' + s.length };
}
/* V3 新口径（§1.1 A4：系统间 ≥max(8.5, 两系统折算后最大谱表间距＋1)）不达标的对（p16.js 同口径） */
function v3Bad(R) {
  const bad = [];
  for (const r of R.out) {
    const br = (a, c) => r.G.some(g => g.type === 'brace' && g.from <= a && g.to >= c);
    const fl0 = (a, c) => br(a, c) ? 6.5 : (r.lyr[a] > 0 ? 8 + 2.8 * (r.lyr[a] - 1) : 6.5);
    const mx = Q => { let m = 0; for (let k = 1; k < Q.length; k++) m = Math.max(m, (Q[k].t - Q[k - 1].b) / 7.5 - (fl0(Q[k - 1].vi, Q[k].vi) - 6.5)); return m; };
    for (let i = 0; i + 1 < r.S.length; i++) {
      if (r.sysPg[i] !== r.sysPg[i + 1] || !r.S[i].st.length || !r.S[i + 1].st.length) continue;
      const A = r.S[i].st, C = r.S[i + 1].st, g = (C[0].t - A[A.length - 1].b) / 7.5, need = Math.max(8.5, mx(A) + 1, mx(C) + 1);
      if (g < need - 0.05) bad.push(r.t.slice(0, 4) + ' s' + i + ' ' + g.toFixed(2) + '<' + need.toFixed(2));
    }
  }
  return bad;
}
/* 自然排满率（非末页；fill_p16.js 同口径：内容顶＝本页首系统 y0，内容底＝页顶＋pgH−padB）与撑满容量（cap_p16.js cap，歌词段数按样本谱） */
function fillStats(R, padB) {
  const fs1 = [], fs2 = [];
  for (const r of R.out) { const step = r.geo.pgH + r.geo.gap;
    for (let p = 0; p < r.pages - 1; p++) { const idx = r.S.map((s, i) => r.sysPg[i] === p ? i : -1).filter(i => i >= 0); if (!idx.length) continue;
      const cTop = r.S[idx[0]].y0, cBot = p * step + r.geo.pgH - padB, last = r.S[idx[idx.length - 1]].y1, f = (last - cTop) / (cBot - cTop); fs1.push(f); if (idx.length >= 2) fs2.push(f); } }
  const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : '—';
  return { n: fs1.length, avg: avg(fs1), ge85: fs1.filter(f => f >= 0.85).length, ge65: fs1.filter(f => f >= 0.65).length, n2: fs2.length, avg2: avg(fs2) };
}
function capStats(R, padB, clamp) {
  const SG = 7.5; let n = 0, bad = 0; const L = [];
  for (const r of R.out) {
    const step = r.geo.pgH + r.geo.gap, br = (a, c) => r.G.some(g => g.type === 'brace' && g.from <= a && g.to >= c);
    const fl0 = (a, c) => br(a, c) ? 6.5 : (r.lyr[a] > 0 ? 8 + 2.8 * (r.lyr[a] - 1) : 6.5);
    for (let p = 0; p < r.pages - 1; p++) {
      const idx = r.S.map((s, i) => r.sysPg[i] === p ? i : -1).filter(i => i >= 0); if (idx.length < 2) continue;
      const cTop = r.S[idx[0]].y0, cBot = p * step + r.geo.pgH - padB, last = r.S[idx[idx.length - 1]].y1, f = (last - cTop) / (cBot - cTop);
      if (f < 0.65) continue;
      const slack = (cBot - last) / SG; let c = 0; const sysCap = [];
      for (let k = 0; k + 1 < idx.length; k++) { const A = r.S[idx[k]], C = r.S[idx[k + 1]]; const nat = (C.st[0].t - A.st[A.st.length - 1].b) / SG; const cp = Math.max(Math.min(2 * nat, 20), nat); sysCap.push(cp); c += cp - nat; }
      idx.forEach((i, k) => { const Q = r.S[i].st; for (let j = 1; j < Q.length; j++) { const a = Q[j - 1].vi, d = Q[j].vi; if (br(a, d)) continue; const nat = (Q[j].t - Q[j - 1].b) / SG, nl = r.lyr[a] || 0;
        let cp = nl > 0 ? Math.max(11 + 2.8 * (nl - 1), nat) : nat + 3;
        const adj = []; if (k > 0) adj.push(sysCap[k - 1]); if (k + 1 < idx.length) adj.push(sysCap[k]);
        if (clamp && adj.length) cp = Math.min(cp, Math.min(...adj) - 1 + (fl0(a, d) - 6.5));
        cp = Math.max(cp, nat); c += cp - nat; } });
      n++;
      if (c + 1 / SG < slack) { bad++; L.push(r.t.slice(0, 4) + ' p' + (p + 1) + ' f=' + f.toFixed(2) + ' 余量 ' + slack.toFixed(1) + ' 可撑 ' + c.toFixed(1)); }
    }
  }
  return { n, bad, L };
}

/* ---------- 自证（--selftest）：S0/S1 生成逐字节、S2/S3 全关＝HEAD、S4–S6 定稿口径关键数（规格 §2.1 / §2.5 / §1.1 A4 / A5 / A6 引用的探针数） ---------- */
const EXPECT = {
  FINAL: { pages: 52, per: '圣母颂5 摇篮曲2 夏威夷4 阿特拉7 城市（5 侏儒（15 铁匠（2 去会情4 土拨鼠2 天鹅之6', nc: 0, sy: '8.49 / 9.21 / 12.81', gt10: '33/116',
    fill: { n: 42, avg: '0.892', ge85: 31 }, cap: ['阿特拉斯 p3', '阿特拉斯 p4', '阿特拉斯 p5', '阿特拉斯 p6', '土拨鼠（ p1'], v3: 0 },
  FAB: { pages: 51, sy: '9.00 / 9.15 / 18.07', gt10: '36/117' },
  HEAD: { pages: 81, per: '圣母颂7 摇篮曲3 夏威夷8 阿特拉10 城市（8 侏儒（27 铁匠（3 去会情5 土拨鼠3 天鹅之7', sy: '11.07 / 16.63 / 18.33', gt10: '88/88', v3: 7 }
};
async function selftest(o) {
  const { chromium } = require('playwright');
  let pass = 0, total = 0;
  const T = (ok, name, d) => { total++; if (ok) pass++; console.log((ok ? '✅' : '❌') + ' ' + name + (d ? '：' + d : '')); };
  const B = build(o);
  console.log('探针页 ' + B.file + '（sha256 ' + B.sha256.slice(0, 16) + '…）');
  if (B.fromBase) {
    T(B.srcSha256 === BASE_SHA256, 'S0 输入＝e828b57:muse-tab/index.html', B.srcSha256.slice(0, 16));
    T(B.sha256 === OUT_SHA256, 'S1 输出与规格探针页 verify/geo2/pm_nosl.html 逐字节相同', B.sha256.slice(0, 16) + ' vs ' + OUT_SHA256.slice(0, 16));
  }
  const headF = o.src || baseFile();
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const open = async f => { const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }); const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.dismiss().catch(() => {}));
    await pg.goto('file://' + f); await pg.waitForTimeout(2500); await pg.evaluate(() => document.fonts.ready); return { ctx, pg, errs }; };
  const H = await open(headF), P = await open(B.file);
  /* S2：dbg4.js 原样口径（EX10 / EX12，870） */
  const dbg4 = pg => pg.evaluate(() => { const out = []; for (const i of [10, 12]) { const s = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    const o = renderOffscreen({ song: migrate(EXAMPLES[i].make()), target: s, pageW: 870, paperW: 900 }); out.push('EX' + i + '@870 ' + o.sysMea.map(r => r[1] - r[0] + 1).join('+') + ' w=' + o.w); s.remove(); } return out.join(' | '); });
  await setSwitches(P.pg, {});
  const d0 = await dbg4(H.pg), d1 = await dbg4(P.pg);
  T(d0 === d1, 'S2 开关全关＝HEAD（dbg4.js 口径：EX10 / EX12 @870 断行与版宽）', d1);
  /* S3：全关时 EXAMPLES 全部＋LIB10 离屏 innerHTML 与编辑器 #score 逐字节（sha256） */
  const L = lib10();
  const dump = pg => pg.evaluate(async L => {
    const h = async t => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join('');
    const r = [];
    const one = async (tag, m) => { AV_HINT = null; const s = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
      const o = renderOffscreen({ song: m, target: s, pageW: 870, paperW: 900, crop: false }); r.push(tag + ' ' + o.pages + 'p ' + (await h(s.innerHTML)).slice(0, 16)); s.remove(); };
    for (let i = 0; i < EXAMPLES.length; i++) await one('EX' + i, migrate(EXAMPLES[i].make()));
    for (const x of L) await one(x.id, migrate(JSON.parse(JSON.stringify(x.data))));
    r.push('#score ' + (await h(document.getElementById('score').innerHTML)).slice(0, 16));
    return r; }, L);
  const h0 = await dump(H.pg), h1 = await dump(P.pg), dif = h0.filter((x, i) => x !== h1[i]);
  T(h0.length === h1.length && !dif.length, 'S3 开关全关时离屏 innerHTML 与 #score 逐字节＝HEAD（EXAMPLES ' + (h0.length - L.length - 1) + ' 份＋LIB10＋编辑器缺省谱）', dif.length ? '不同 ' + dif.length + '：' + dif.slice(0, 4).join('；') : h0.length + ' 项同');
  /* S4–S6：定稿口径 / FAB / HEAD 关键数 */
  const padB = 42;   /* __PMPAD 时 870 下 PG_PAD_BOT＝ceil(10mm)＝42 */
  const RF = await measureLib(P.pg, L, FINAL), gF = gapStats(RF), fF = fillStats(RF, padB), cF = capStats(RF, padB, false), vF = v3Bad(RF), E = EXPECT.FINAL;
  console.log('   定稿口径 FINAL：总页 ' + gF.pages + '（' + gF.per + '）不收敛 ' + gF.nc + ' 最大遍 ' + RF.passMax + ' | 同页系统间 ' + gF.sy + ' sp，>10 ' + gF.gt10 +
    ' | 自然排满率（非末页 ' + fF.n + '）均值 ' + fF.avg + '，≥0.85 ' + fF.ge85 + '，≥0.65 ' + fF.ge65 + ' | 撑到上限仍不满 ' + cF.bad + '/' + cF.n + ' 页 | V3 不达标 ' + vF.length);
  cF.L.forEach(s => console.log('     ' + s));
  T(gF.pages === E.pages && gF.per === E.per && gF.nc === E.nc, 'S4 定稿口径 LIB10@870 页数＝52（规格 §2.5 / §2.13 L0）、不收敛 0', gF.pages + '（' + gF.per + '）NC ' + gF.nc);
  T(gF.sy === E.sy && gF.gt10 === E.gt10 && vF.length === E.v3, 'S4b 同页系统间 8.49 / 9.21 / 12.81 sp、>10 sp 33/116、V3 折算口径 0 不达标（§2.1 P16、§2.5）', gF.sy + '，' + gF.gt10 + '，V3 ' + vF.length);
  T(fF.n === E.fill.n && fF.avg === E.fill.avg && fF.ge85 === E.fill.ge85 && cF.bad === E.cap.length && E.cap.every((c, i) => (cF.L[i] || '').startsWith(c)),
    'S5 自然排满率均值 0.892、≥0.85 31/42；撑到上限仍不满 5 页（阿特拉斯 p3–p6、土拨鼠 p1；§1.1 A5 / §2.13 L2）', fF.avg + '，' + fF.ge85 + '/' + fF.n + '，' + cF.bad + ' 页');
  const RA = await measureLib(P.pg, L, FAB), gA = gapStats(RA);
  T(gA.pages === EXPECT.FAB.pages && gA.sy === EXPECT.FAB.sy && gA.gt10 === EXPECT.FAB.gt10, 'S6a FAB（无 tx/bx）51 页、系统间 9.00 / 9.15 / 18.07（probe/final/txbx4.log）', gA.pages + '，' + gA.sy + '，' + gA.gt10);
  const RH = await measureLib(H.pg, L, {}), gH = gapStats(RH), vH = v3Bad(RH);
  T(gH.pages === EXPECT.HEAD.pages && gH.per === EXPECT.HEAD.per && gH.sy === EXPECT.HEAD.sy && gH.gt10 === EXPECT.HEAD.gt10 && vH.length === EXPECT.HEAD.v3,
    'S6b HEAD 81 页、系统间 11.07 / 16.63 / 18.33、V3 折算口径不达标 7 对（铁匠、土拨鼠；§1.1 A4 修前红）', gH.pages + '，' + gH.sy + '，V3 ' + vH.length + '：' + vH.join('；'));
  const errs = H.errs.concat(P.errs);
  T(!errs.length, 'S7 页面无 pageerror', errs.slice(0, 3).join(' | '));
  await br.close();
  console.log((pass === total ? '✅' : '❌') + ' v709_probe 自证 ' + pass + '/' + total);
  return pass === total;
}

/* ---------- inkNeed 自测（--inkneed；规格 §1.0 自测与容差、审核② geo-m10）：定稿口径探针页上逐对比「引擎 ll − 测试 need」 ----------
   引擎 ll＝探针 __pmLL 的原始返回值（取整前；包住 avPads 与 __pmLL，只取最后一遍——即画出最终谱面那一遍——同系统的行对），
   测试 need＝geom_census.inkNeed（普查墨迹框，规格口径：两框各外扩 0.25 sp）。另按探针的横向口径（只单边 1.875px）再算一次，分开「横向口径」与「框口径」两种差。
   样本：LIB10＋压力 11＋预设 16（opt.samples 可改）。打印 |差| ≤0.5px 的占比、最大差、分位数与差最大的若干对；
   另打「容差核对」（规格 §1.0 的定值）：实距 < need − 0.75px 的行对、引擎 ll 取整到 0.5px 后比 need 多出的最大值（上限门的余量是 0.25 sp＝1.875px） */
async function inkSelftest(o) {
  o = o || {};
  const GC = require('../geom_census');
  const { chromium } = require('playwright');
  const B = build(o);
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.dismiss().catch(() => {}));
  await pg.goto('file://' + B.file); await pg.waitForTimeout(2500); await pg.evaluate(() => document.fonts.ready);
  await setSwitches(pg, FINAL);
  await GC.inject(pg);
  await pg.evaluate(() => {
    const oPads = avPads, oLL = __pmLL;
    window.avPads = function (AV, p, systems, sysY) { const cur = { sysY: sysY.slice(), m0: systems.map(s => s.measures.length ? s.measures[0].mi : -1), ll: [] }; window.__inkCur = cur;
      try { return oPads.apply(this, arguments); } finally { window.__inkRec = cur; window.__inkCur = null; } };
    window.__pmLL = function (Ru, Rl, p, yU, MU, vu, yL, ML, vl) { const d = oLL.apply(this, arguments); if (window.__inkCur && yU === yL) window.__inkCur.ll.push([yU, vu, vl, d]); return d; };
  });
  const P = await pg.evaluate(() => PRESETS.map((p, i) => ({ name: '预设' + i + '·' + p.name, song: p.make() })));
  const S = o.samples || lib10().map(x => ({ name: x.title, song: x.data, grp: 'LIB10' })).concat(GC.stressSamples().map(x => ({ name: x.name, song: x.song, grp: 'STR11' })), P.map(x => ({ name: x.name, song: x.song, grp: 'PRE16' })));
  const rows = [];
  for (const s of S) {
    for (const hx of [0.25, 0.125]) {
      const r = await GC.inkNeed(pg, { song: s.song }, { pageW: 870, hx });
      const rec = await pg.evaluate(() => window.__inkRec);
      const eng = new Map();
      if (rec) rec.ll.forEach(([y, vu, vl, d]) => { const si = rec.sysY.indexOf(y); if (si >= 0) eng.set(rec.m0[si] + ':' + vu + ':' + vl, d); });
      (r ? r.pairs : []).forEach(q => { const e = eng.get(q.m0 + ':' + q.vu + ':' + q.vl);
        rows.push({ grp: s.grp, name: s.name, hx, si: q.si, m0: q.m0, vu: q.vu, vl: q.vl, need: q.need, cur: q.cur, eng: e == null ? null : e, by: q.by }); });
    }
  }
  await br.close();
  const f1 = v => (v >= 0 ? '+' : '') + v.toFixed(2);
  const rep = (hx, grp) => {
    const L = rows.filter(r => r.hx === hx && (!grp || r.grp === grp)), M = L.filter(r => r.eng != null), D = M.map(r => r.eng - r.need), Du = M.map(r => Math.ceil(2 * r.eng) / 2 - r.need);
    const q = a => { const z = a.slice().sort((x, y) => x - y); const at = t => z[Math.min(z.length - 1, Math.floor(t * (z.length - 1)))]; return z.length ? [at(0), at(0.05), at(0.5), at(0.95), at(1)].map(f1).join(' / ') : '—'; };
    const ok = D.filter(d => Math.abs(d) <= 0.5).length, mx = D.reduce((a, d) => Math.abs(d) > Math.abs(a) ? d : a, 0);
    return { n: L.length, m: M.length, miss: L.length - M.length, ok, share: M.length ? ok / M.length : NaN, mx, q: q(D), qu: q(Du), okU: Du.filter(d => Math.abs(d) <= 0.5).length, L: M.map((r, i) => Object.assign({ d: D[i] }, r)) };
  };
  console.log('inkNeed 自测：定稿口径探针页（' + B.file + '），样本 ' + S.length + ' 份（LIB10＋压力 11＋预设 16），版宽 870；差＝引擎 ll（探针 __pmLL 原值）− 测试 need，单位 px');
  for (const hx of [0.25, 0.125]) {
    const A = rep(hx);
    console.log((hx === 0.25 ? '【规格口径：两框各外扩 0.25 sp】' : '【探针横向口径：单边 1.875px（两框各外扩 0.125 sp）】') + '行对 ' + A.n + '（引擎有 ll 的 ' + A.m + '，缺 ' + A.miss + '）；|差| ≤0.5px ' + A.ok + '/' + A.m + '＝' + (100 * A.share).toFixed(1) + '%；最大差 ' + f1(A.mx) + '；分位（最小 / 5% / 中位 / 95% / 最大）' + A.q + '；引擎取整到 0.5px 后 ' + A.qu + '，|差| ≤0.5 ' + A.okU + '/' + A.m);
    ['LIB10', 'STR11', 'PRE16'].forEach(g => { const G = rep(hx, g); console.log('   ' + g + '：' + G.ok + '/' + G.m + '＝' + (100 * G.share).toFixed(1) + '%，最大差 ' + f1(G.mx) + '，分位 ' + G.q); });
    /* 容差核对（规格 §1.0「0b 实测与定值」，第 0 步验收第 1 轮 F3）：下限＝实距 ≥ need − 0.75px（V1 / V2 / V13 增判）；上限门照用 need＋0.25 sp，看引擎 ll 取整后比 need 多出多少 */
    { const lo = A.L.filter(r => r.cur < r.need - 0.75), up = A.L.map(r => Math.ceil(2 * r.eng) / 2 - r.need), cm = A.L.map(r => r.cur - r.need);
      console.log('   容差核对：实距 < need − 0.75px 的 ' + lo.length + ' 对' + (lo.length ? '（' + lo.map(r => r.name.slice(0, 8) + ' 系统' + r.si + ' ' + r.vu + '→' + r.vl + ' 实距 ' + r.cur.toFixed(2) + ' need ' + r.need.toFixed(2)).join('；') + '）' : '')
        + '，实距 − need 最小 ' + f1(Math.min(...cm)) + '；引擎 ll 取整到 0.5px 后 − need 最大 ' + f1(Math.max(...up)) + '，超过 0.25 sp（1.875px）的 ' + up.filter(d => d > 1.875).length + ' 对'); }
    if (hx === 0.25) A.L.slice().sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, o.top || 12).forEach(r => console.log('     ' + f1(r.d) + 'px  ' + r.name.slice(0, 12) + ' 系统' + r.si + '（第 ' + (r.m0 + 1) + ' 小节起）' + r.vu + '→' + r.vl + '  引擎 ' + r.eng.toFixed(2) + ' 测试 ' + r.need.toFixed(2) + ' 实距 ' + r.cur.toFixed(2)
      + (r.by ? '  定出 need：' + r.by.a.cls + (r.by.a.txt ? '「' + r.by.a.txt + '」' : '') + (r.by.a.mi != null ? '@' + (r.by.a.mi + 1) : '') + ' × ' + r.by.b.cls + (r.by.b.txt ? '「' + r.by.b.txt + '」' : '') + (r.by.b.mi != null ? '@' + (r.by.b.mi + 1) : '') : '')));
  }
  if (errs.length) console.log('❌ pageerror：' + errs.slice(0, 3).join(' | '));
  return { rows, ok: !errs.length };
}

/* ---------- 性能检查①（--perf；规格 §2.12 检查①、§8.3 0b 第 5 项）：天际线的门口径耗时，复核「超 ½ 余量 → O1 必做」并记基数 ----------
   P6c 口径（tv_perf2 同一测法）：120 小节分层钢琴，真实按键，帧时间＝事件时间戳→rAF→setTimeout0，每块 4 笔去首笔、交替成块 o.rounds 轮（缺省 4；四档各一页、每轮轮换先后、块前静置 1.5s）；
   另记每笔同步 render() 合计耗时（不含等 rAF 的帧对齐，噪声小，用来读「天际线加了多少」）；
   四个页面 / 档位交替：v70.2（7ec1273，门的基准）、e828b57（HEAD）、探针页开关全关（≈HEAD）、探针页定稿口径 FINAL（近似天际线，无 O1 缓存、无撑满）。
   门＝v70.2 中位 ×1.15＋20；内部预算（§2.12）＝HEAD＋½×(门−HEAD)；另记多排一遍的笔数（__pmPassMax>0）与 avPads（探针的天际线测量在其中）每笔耗时。
   T4 口径（tv_offscreen 同一量法）：EXAMPLES 21 份只排首行（maxSystems 1）引擎耗时 out.ms，各 5 次取中位，探针页全关 vs FINAL */
async function perfCheck(o) {
  o = o || {};
  const { chromium } = require('playwright');
  const B = build(o), H = baseFile();
  const R702 = (() => { const t = path.join(os.tmpdir(), 'perf2_ref_7ec127359276.html');
    if (!fs.existsSync(t) || fs.statSync(t).size < 1e5) fs.writeFileSync(t, execFileSync('git', ['-C', ROOT, 'show', '7ec1273592762925a8d13478a3fb406a4bfe0370:muse-tab/index.html'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }));
    return t; })();
  const Vn = (d, du, x) => Object.assign({ dur: du, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, x || {});
  const PS = { v: 3, title: '双声部长谱', key: 'C', beats: 4, unit: 4, tempo: 90, lyricLines: 0, instKey: 'piano', capo: 0, customChords: {}, tabVoices: [],
    voxVoices: ['右手', '右手·2', '左手', '左手·2'], voxNotations: ['staff', 'staff', 'bass', 'bass'], voxLayer: [null, 1, null, 1], voxGroups: [{ type: 'brace', from: 0, to: 3 }],
    mixer: { 'vox:0': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:1': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 },
      'vox:2': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:3': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 } },
    measures: Array.from({ length: 120 }, (_, mi) => ({ tabs: [], repeatStart: false, repeatEnd: false, voxes: [
      [Vn(5, 8), Vn(6, 8), Vn(5, 8), Vn(3, 8), Vn(1, 4, { oct: 1 }), Vn(7, 4)], [Vn(3, 2), Vn(1, 2)],
      [Vn(1, 4, { oct: -1 }), Vn(5, 4, { oct: -1 }), Vn(3, 4, { oct: -1 }), Vn(5, 4, { oct: -1 })],
      mi % 2 ? [Vn(0, 2, { hid: 1 }), Vn(1, 2, { oct: -2 })] : [Vn(1, 1, { oct: -2 })]] })) };
  const q = a => { const s = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y); if (!s.length) return { med: NaN, q1: NaN, q3: NaN, n: 0 };
    const at = p => { const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
    return { med: +at(0.5).toFixed(1), q1: +at(0.25).toFixed(1), q3: +at(0.75).toFixed(1), n: s.length }; };
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const errs = [];
  const open = async f => { const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }); const pg = await ctx.newPage();
    await pg.addInitScript(() => { window.SF_PLAYWAIT = false; try { localStorage.setItem('musetab-humanize', 'off'); } catch (_) {} });
    pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.dismiss().catch(() => {}));
    await pg.goto('file://' + f); await pg.waitForTimeout(1500); await pg.evaluate(() => document.fonts.ready);
    await pg.evaluate(s0 => { window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {} loadSong(JSON.parse(JSON.stringify(s0)));
      sel = { mi: 60, row: 'vox', vi: 0, ci: 0, si: 1 }; clampSel(); render(); try { document.activeElement.blur(); } catch (_) {} }, PS);
    return { ctx, pg }; };
  /* 每笔另记同步 render() 合计耗时（__rMs，不含等 rAF 的帧对齐，噪声小得多；全局函数可经 window 换包装，同 avPads） */
  const strokes = async (pg, n) => { const fr = [], ex = [], pm = [], rm = [];
    await pg.waitForTimeout(1500);   /* 块前静置：上一块（可能是另一页）的延后工作做完再量 */
    for (let i = 0; i < n; i++) {
      await pg.evaluate(() => { window.__pf = null; window.__pmPassMax = 0; window.__padsMs = 0; window.__rMs = 0; const st = e => { window.removeEventListener('keydown', st, true); const t0 = e.timeStamp;
        requestAnimationFrame(() => setTimeout(() => { window.__pf = performance.now() - t0; }, 0)); }; window.addEventListener('keydown', st, true); });
      await pg.keyboard.press(String(i % 5 + 1)); await pg.waitForTimeout(950);
      const r = await pg.evaluate(() => [window.__pf, window.__pmPassMax || 0, window.__padsMs || 0, window.__rMs || 0]); fr.push(r[0]); ex.push(r[1]); pm.push(r[2]); rm.push(r[3]);
    }
    return { fr: fr.slice(1), ex: ex.slice(1), pm: pm.slice(1), rm: rm.slice(1) }; };
  /* 四档各开一页（探针全关 / FINAL 也分两页、开关只在打开时设一次）：四页收到同一串按键、谱面同步演进，与 P6c「两页各敲各的」对称
     （同一页来回切开关会让这一页多敲一倍、光标走到别处，两档不可比） */
  const Z = await open(R702), HH = await open(H), P0 = await open(B.file), PF = await open(B.file);
  for (const [X, fl] of [[P0, {}], [PF, FINAL]]) { await setSwitches(X.pg, fl); await X.pg.evaluate(() => { render(); render(); render(); }); }
  const wrapR = pg => pg.evaluate(() => { const o = render; window.render = function () { const t0 = performance.now(); try { return o.apply(this, arguments); } finally { window.__rMs = (window.__rMs || 0) + performance.now() - t0; } }; });
  for (const X of [Z, HH, P0, PF]) await wrapR(X.pg);
  for (const X of [P0, PF]) await X.pg.evaluate(() => { const o = avPads; window.avPads = function () { const t0 = performance.now(); try { return o.apply(this, arguments); } finally { window.__padsMs = (window.__padsMs || 0) + performance.now() - t0; } }; });
  const P = PF;
  const z = [], h = [], ph = [], pf = []; let exH = 0, exF = 0, nH = 0, nF = 0; const pmH = [], pmF = [], rz = [], rh = [], rph = [], rpf = [];
  const rounds = o.rounds || 4;
  /* 四档每轮轮换先后（第 r 轮从第 r 档起），先后次序的偏差摊平（tv_perf2 P6c 固定「v70.2 先、本版后」） */
  const ARMS = [
    async () => { const s = await strokes(Z.pg, 4); z.push(...s.fr); rz.push(...s.rm); },
    async () => { const s = await strokes(HH.pg, 4); h.push(...s.fr); rh.push(...s.rm); },
    async () => { const s = await strokes(P0.pg, 4); ph.push(...s.fr); rph.push(...s.rm); pmH.push(...s.pm); exH += s.ex.filter(x => x > 0).length; nH += s.ex.length; },
    async () => { const s = await strokes(PF.pg, 4); pf.push(...s.fr); rpf.push(...s.rm); pmF.push(...s.pm); exF += s.ex.filter(x => x > 0).length; nF += s.ex.length; }];
  for (let r = 0; r < rounds; r++) for (let k = 0; k < ARMS.length; k++) await ARMS[(r + k) % ARMS.length]();
  const pages = await P.pg.evaluate(() => PV_GEO && PV_GEO.n);
  const qz = q(z), qh = q(h), qph = q(ph), qpf = q(pf), gate = +(qz.med * 1.15 + 20).toFixed(1), bud = +(qh.med + (gate - qh.med) / 2).toFixed(1), budP = +(qph.med + (gate - qph.med) / 2).toFixed(1);
  /* T4：只排首行引擎耗时 */
  const t4 = async fl => { await setSwitches(P.pg, fl); return P.pg.evaluate(() => { const ms = [];
    for (let i = 0; i < EXAMPLES.length; i++) { const L = []; for (let k = 0; k < 5; k++) { const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
      const r = renderOffscreen({ song: migrate(EXAMPLES[i].make()), target: svg, maxSystems: 1, paperW: 660 }); L.push(r ? r.ms : NaN); svg.remove(); } L.sort((a, b) => a - b); ms.push(L[2]); }
    const s = ms.slice().sort((a, b) => a - b); return { med: +s[Math.floor(s.length / 2)].toFixed(2), p95: +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(2), max: +s[s.length - 1].toFixed(2) }; }); };
  const T4h = await t4({}), T4f = await t4(FINAL);
  await br.close();
  const qrz = q(rz), qrh = q(rh), qrph = q(rph), qrpf = q(rpf);
  /* 配对差：四页收到同一串按键，第 j 笔在四页上是同一处改动——逐笔相减再取中位，去掉「哪一笔改哪里」的笔间差（噪声主来源） */
  const pd = (A, Bv) => q(A.map((x, j) => x - Bv[j]));
  const PD = { frame: { finalMinusOff: pd(pf, ph), headMinusOff: pd(h, ph), headMinusV702: pd(h, z) }, render: { finalMinusOff: pd(rpf, rph), headMinusOff: pd(rh, rph), headMinusV702: pd(rh, rz) } };
  const R = { v702: qz, head: qh, probeOff: qph, probeFinal: qpf, gate, headMargin: +(gate - qh.med).toFixed(1), budget: bud, budgetProbeOff: budP,
    renderMs: { v702: qrz, head: qrh, probeOff: qrph, probeFinal: qrpf, finalMinusOff: +(qrpf.med - qrph.med).toFixed(1) }, paired: PD, skyAvPads: pd(pmF, pmH),
    finalMinusOff: +(qpf.med - qph.med).toFixed(1), halfMargin: +((gate - qph.med) / 2).toFixed(1), overBudget: +(qpf.med - budP).toFixed(1),
    extraPassOff: exH + '/' + nH, extraPassFinal: exF + '/' + nF, avPadsMsOff: q(pmH), avPadsMsFinal: q(pmF), pagesFinal: pages, T4off: T4h, T4final: T4f, errs: errs.slice(0, 3) };
  console.log('性能检查①（定稿口径探针页，' + rounds + ' 轮交替成块，每块 4 笔去首笔）');
  console.log('  P6c 帧时间中位 [IQR]：v70.2 ' + qz.med + ' [' + qz.q1 + '–' + qz.q3 + '] · HEAD ' + qh.med + ' [' + qh.q1 + '–' + qh.q3 + '] · 探针全关 ' + qph.med + ' [' + qph.q1 + '–' + qph.q3 + '] · 探针 FINAL ' + qpf.med + ' [' + qpf.q1 + '–' + qpf.q3 + '] ms');
  console.log('  门＝v70.2×1.15＋20＝' + gate + 'ms；HEAD 余量 ' + R.headMargin + 'ms；内部预算（HEAD＋½ 余量）' + bud + 'ms；以探针全关为 HEAD 时 ½ 余量 ' + R.halfMargin + 'ms、预算 ' + budP + 'ms');
  console.log('  同步 render() 每笔中位 [IQR]（不含帧对齐）：v70.2 ' + qrz.med + ' [' + qrz.q1 + '–' + qrz.q3 + '] · HEAD ' + qrh.med + ' [' + qrh.q1 + '–' + qrh.q3 + '] · 探针全关 ' + qrph.med + ' [' + qrph.q1 + '–' + qrph.q3 + '] · 探针 FINAL ' + qrpf.med + ' [' + qrpf.q1 + '–' + qrpf.q3 + '] ms；FINAL−全关 ＋' + R.renderMs.finalMinusOff + 'ms');
  const fP = x => x.med + ' [' + x.q1 + '–' + x.q3 + ']';
  console.log('  逐笔配对差中位 [IQR]：帧时间 FINAL−全关 ' + fP(PD.frame.finalMinusOff) + '、HEAD−全关（应≈0，噪声）' + fP(PD.frame.headMinusOff) + '、HEAD−v70.2 ' + fP(PD.frame.headMinusV702)
    + '｜render() FINAL−全关 ' + fP(PD.render.finalMinusOff) + '、HEAD−全关 ' + fP(PD.render.headMinusOff) + '、HEAD−v70.2 ' + fP(PD.render.headMinusV702) + ' ms');
  /* 判读：帧时间逐笔噪声 ±15ms（配对差的 IQR，HEAD−全关同一谱面也一样宽），所以天际线增量的主读数用 avPads 逐笔配对差（天际线测量就在 avPads 里，噪声 ±1.5ms）；
     ½ 余量两种：本机这一次（gate−HEAD）/2，与规格 §2.12 的 CI 口径（HEAD 余量约 7ms → ½≈3.6ms，集成人从 CI 日志取实数） */
  const sky = R.skyAvPads.med, CI_HALF = 3.6;
  console.log('  天际线增量：avPads 逐笔配对差 ＋' + sky + 'ms [' + R.skyAvPads.q1 + '–' + R.skyAvPads.q3 + ']（主读数）· 帧时间配对差中位 ＋' + PD.frame.finalMinusOff.med + ' · 两档中位差 ＋' + R.finalMinusOff + 'ms');
  console.log('  ½ 余量：本机本次 ' + R.halfMargin + 'ms → ' + (sky > R.halfMargin ? '超' : '未超') + '；规格 CI 口径约 ' + CI_HALF + 'ms → ' + (sky > CI_HALF ? '超（O1 必做，复核成立）' : '未超（O1 仍按规格必做）'));
  console.log('  多排一遍：全关 ' + R.extraPassOff + '、FINAL ' + R.extraPassFinal + '；avPads 每笔中位 全关 ' + R.avPadsMsOff.med + 'ms、FINAL ' + R.avPadsMsFinal.med + 'ms（FINAL 占帧时间 ' + (100 * R.avPadsMsFinal.med / qpf.med).toFixed(1) + '%）；FINAL 页数 ' + pages);
  console.log('  T4 只排首行引擎耗时（EXAMPLES 21 份，中位 / P95 / 最大 ms）：全关 ' + T4h.med + ' / ' + T4h.p95 + ' / ' + T4h.max + ' · FINAL ' + T4f.med + ' / ' + T4f.p95 + ' / ' + T4f.max + '（门中位 ≤10，内部预算 ≤8）');
  if (errs.length) console.log('  pageerror：' + errs.slice(0, 3).join(' | '));
  console.log(JSON.stringify(R));
  return R;
}

/* ---------- C17 先量（--c17；规格 §8.3 0b 第 7 项、审核② geo-m12、§1.1 A15）：定稿口径探针页上普查 C17（tv_v697col G 段同口径：allSamples＋预设 16，pageW 870），
   与 e828b57（HEAD）、FAB（无 tx/bx）并列；>215（C17_MAX）就按曲列出差额，供按键归因（不升门） ---------- */
async function c17Check(o) {
  o = o || {};
  const GC = require('../geom_census');
  const { chromium } = require('playwright');
  const B = build(o), H = baseFile();
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const run = async (f, fl) => {
    const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file://' + f); await pg.waitForTimeout(2000); await pg.evaluate(() => document.fonts.ready);
    if (fl) await setSwitches(pg, fl);
    const R = await GC.census(pg, GC.allSamples(), { pageW: 870 }), G = GC.groupCounts(R), per = {};
    R.per.forEach(p => { const n = p.pairs.filter(x => { const [a, b] = x.cat.split('×'), g = GC.GROUPS.find(q => q.test(a, b)); return g && g.id === 'C17'; }).length; if (n) per[p.name] = n; });
    const others = Object.values(G).filter(g => g.grp !== 'J' && g.id !== 'C17' && !g.info && g.n).map(g => g.id + ' ' + g.n);
    await pg.close(); return { n: G.C17.n, cats: G.C17.cats, per, others, errs };
  };
  const h = await run(H, null), f = await run(B.file, FINAL), a = await run(B.file, FAB);
  await br.close();
  const d = {}; Object.keys(Object.assign({}, h.per, f.per)).forEach(k => { const v = (f.per[k] || 0) - (h.per[k] || 0); if (v) d[k] = v; });
  const fmtC = r => r.n + '（' + Object.entries(r.cats).map(([k, v]) => k + ' ' + v).join(' · ') + '）';
  console.log('C17 先量（门 C17_MAX＝215；全部样本 ' + (GC.allSamples().length + 16) + ' 份，870）');
  console.log('  HEAD e828b57：' + fmtC(h) + '｜定稿口径 FINAL：' + fmtC(f) + '｜FAB（无 tx/bx）：' + fmtC(a));
  console.log('  FINAL − HEAD 按曲：' + (JSON.stringify(d) === '{}' ? '无差' : JSON.stringify(d)) + '｜FINAL 其余进门类非 0：' + (f.others.join('、') || '无'));
  console.log('  ' + (f.n <= 215 ? '✅ FINAL C17 ≤215，不用归因' : '❌ FINAL C17 >215：按上面按曲差额逐键归因（§2.10.1：断行两键离开天际线会到 217），不升门'));
  const errs = h.errs.concat(f.errs, a.errs); if (errs.length) console.log('  pageerror：' + errs.slice(0, 3).join(' | '));
  return { head: h.n, final: f.n, fab: a.n, diff: d, others: f.others, errs };
}

/* ---------- 撑满原型（--vjust；规格 §8.3 0b 第 6 项、§2.9.1、§1.1 A5 / V4、§2.12「每笔换段数」、G-2 样张；分页断行组第 1 天） ----------
   探针页带第 5 步（build({vj:true})），定稿口径 FINAL 对 FINAL＋__VJ，离屏 870 / paperW 900：
   ① SEED29（lib- 前缀 29 首；LIB10 单列）逐页判 A5 / V4：应撑页（非末页、≥2 系统、自然排满率 ≥0.65，排满率按 FINAL 量）二选一——(a) |末系统框底−内容底| ≤1px，
      (b) 本页全部可撑间隙都到 §2.1 上限（从 DOM 谱线独立量：撑后值与按 FINAL 自然值算的上限差 ≤0.5px，夹紧同式）；其余非末页各系统 y0 与 FINAL 逐值同；末页不越内容底；
      分页（页数、断行、每页系统）与 FINAL 相同；不收敛 0。(b) 类＝例外页，逐页列名与原因（余量、可撑总量、各间隙到上限的情况）。
   ② 灵敏度（LIB10）：P20（stCap）、P17（sysCap / 系统间倍数 sysK）几组取值下例外页数与最大间距，供 §2.1 定值。
   ③ 每笔换段数（编辑器书写态，1440 新外壳，探针页 FINAL 对 FINAL＋撑满各开一页、收同一串按键）：《侏儒》与 P6c 钢琴，svgIncSet 每笔换掉的段数（含多次 render 合计）与同步 render() 耗时的逐笔配对差。
   ④ 样张（o.shots＝目录）：撑满前后并排、deviceScaleFactor 2，文件名写曲名与页码；虚线＝内容底（版心底）。 */
async function vjCheck(o) {
  o = o || {};
  const { chromium } = require('playwright');
  const B = build(Object.assign({}, o, { vj: true }));
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const errs = [];
  const open = async (dsf) => { const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dsf || 1 }); const pg = await ctx.newPage();
    await pg.addInitScript(() => { window.SF_PLAYWAIT = false; try { localStorage.setItem('musetab-humanize', 'off'); } catch (_) {} });
    pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.dismiss().catch(() => {}));
    await pg.goto('file://' + B.file); await pg.waitForTimeout(2000); await pg.evaluate(() => document.fonts.ready); return { ctx, pg }; };
  const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'seed-library.json'), 'utf8')).filter(x => /^lib-/.test(x.id));
  const L10 = lib10().map(x => x.id);
  const VJ = Object.assign({}, FINAL, { __VJ: 1 });
  const X = await open(1);
  const meas = async (fl, L, vjp) => { await setSwitches(X.pg, fl); await X.pg.evaluate(v => { if (v) window.__VJP = v; else delete window.__VJP; }, vjp || null);
    return X.pg.evaluate(L => L.map(x => {
      AV_HINT = null; window.__vjRec = null; window.__pmNC = 0; window.__pmPassMax = 0;
      const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
      const m = migrate(JSON.parse(JSON.stringify(x.data)));
      const r = renderOffscreen({ song: m, target: svg, pageW: 870, paperW: 900, crop: false });
      const st = [], seen = new Set();
      svg.querySelectorAll('rect[data-row="vox"][data-staffb]').forEach(q => { const vi = +q.getAttribute('data-vi'), mi = +q.getAttribute('data-mi'), sb = +q.getAttribute('data-staffb');
        const si = r.sysMea.findIndex(z => mi >= z[0] && mi <= z[1]), k = si + ':' + vi; if (si < 0 || seen.has(k)) return; seen.add(k); st.push([si, vi, sb]); });
      svg.remove();
      const ks = song; song = m; lyrScan(); const lyr = (m.voxVoices || []).map((_, vi) => lyrRowsOf(vi)); const G = (voxGroupsOf(m) || []).map(g => ({ type: g.type, from: g.from, to: g.to }));
      const NT = m.voxNotations || [], DU = m.voxDual || [], LXo = vlCtx(); const lay = (m.voxVoices || []).map((_, vi) => !!(LXo && LXo.lay(vi)));
      const staff = (m.voxVoices || []).map((_, vi) => isStaffNota(NT[vi]) && !DU[vi] && !lay[vi]); const vl = LAY_VS * LAY_RG.lyric;
      song = ks; lyrScan();
      return { id: x.id, t: x.title, pages: r.pages, geo: r.geo, sysPg: r.sysPg, sysMea: r.sysMea, sg: r.sysGeo.map(g => [g.y0, g.y1]), rec: window.__vjRec, nc: window.__pmNC || 0, pm: window.__pmPassMax || 0,
        st, lyr, G, lay, staff, tab: (m.tabVoices || []).length, s: Math.ceil(2 * Math.max(19, 21 * vl)) / 2 / 7.5 };
    }), L); };
  const PADB = 42, SG = 7.5, f2 = v => (+v).toFixed(2);
  /* 逐页判 V4（独立于 __vjRec：谱线从 DOM 量，上限照 §2.1 表算） */
  const judge = (F, V, P) => {
    P = Object.assign({ sysCap: 20, sysK: 2, stCap: 3, lyrMax: 11, fill: 0.65 }, P || {});
    const out = { should: 0, a: 0, b: 0, bad: [], exc: [], same: 0, sameBad: [], lastBad: [], pgBad: [], maxSys: 0, maxSt: 0 };
    for (let i = 0; i < F.length; i++) {
      const f = F[i], v = V[i], step = f.geo.pgH + f.geo.gap, rowsOf = (R, si) => R.st.filter(q => q[0] === si).sort((a, b) => a[1] - b[1]);
      if (f.pages !== v.pages || JSON.stringify(f.sysMea) !== JSON.stringify(v.sysMea) || JSON.stringify(f.sysPg) !== JSON.stringify(v.sysPg)) { out.pgBad.push(f.t); continue; }
      const br = (a, c) => f.G.some(g => g.type === 'brace' && g.from <= a && g.to >= c), fl0 = (a, c) => br(a, c) ? 6.5 : (f.lyr[a] > 0 ? 8 + f.s * (f.lyr[a] - 1) : 6.5);
      const rows = f.lay.map((l, vi) => l ? -1 : vi).filter(vi => vi >= 0);
      for (let p = 0; p < f.pages; p++) {
        const idx = f.sysPg.map((q, si) => q === p ? si : -1).filter(si => si >= 0); if (!idx.length) continue;
        const cTop = f.sg[idx[0]][0], cBot = p * step + f.geo.pgH - PADB, lastF = f.sg[idx[idx.length - 1]][1], lastV = v.sg[idx[idx.length - 1]][1];
        const fill = (lastF - cTop) / (cBot - cTop), nm = f.t.replace(/（.*$/, '') + ' p' + (p + 1);
        if (p === f.pages - 1) { if (lastV > cBot + 0.5) out.lastBad.push(nm + ' 末系统框底越内容底 ' + f2(lastV - cBot) + 'px'); continue; }
        if (idx.length < 2 || fill < P.fill) { out.same++; if (idx.some(si => Math.abs(v.sg[si][0] - f.sg[si][0]) > 1e-6)) out.sameBad.push(nm); continue; }
        out.should++;
        /* 间隙：同页相邻系统间（两侧五线谱行才按谱线；否则按框）、系统内五线谱↔五线谱谱表间 */
        const ref = (R, si, top) => { const Q = rowsOf(R, si); if (!Q.length) return null; const q = top ? Q[0] : Q[Q.length - 1]; const ok = f.staff[q[1]] && (top ? (q[1] === rows[0] && !f.tab) : q[1] === rows[rows.length - 1]); return ok ? (top ? q[2] - 30 : q[2]) : null; };
        const gaps = [];
        for (let j = 0; j + 1 < idx.length; j++) { const k = idx[j], k2 = idx[j + 1];
          const bF = ref(f, k, false), tF = ref(f, k2, true), bV = ref(v, k, false), tV = ref(v, k2, true);
          const nF = (bF != null && tF != null) ? tF - bF : f.sg[k2][0] - f.sg[k][1], nV = (bV != null && tV != null) ? tV - bV : v.sg[k2][0] - v.sg[k][1];
          gaps.push({ k: 'sys', j, nF, nV, cap: Math.max(Math.min(P.sysK * nF, P.sysCap * SG), nF) }); }
        idx.forEach((si, j) => { const QF = rowsOf(f, si), QV = rowsOf(v, si);
          for (let q = 1; q < QF.length; q++) { const a = QF[q - 1][1], c = QF[q][1]; if (!f.staff[a] || !f.staff[c]) continue;
            const qv1 = QV.find(z => z[1] === a), qv2 = QV.find(z => z[1] === c); if (!qv1 || !qv2) continue;
            const nF = (QF[q][2] - 30) - QF[q - 1][2], nV = (qv2[2] - 30) - qv1[2], B = br(a, c), nl = f.lyr[a] || 0;
            const cap = B ? nF : (nl > 0 ? Math.max((P.lyrMax + f.s * (nl - 1)) * SG, nF) : nF + P.stCap * SG);
            gaps.push({ k: B ? 'brace' : (nl > 0 ? 'lyr' : 'st'), j, a, c, nF, nV, cap, fl: fl0(a, c) }); } });
        /* 夹紧（撑后值）：谱表间折算值 ≤ 相邻系统间（撑后）−1 sp */
        gaps.forEach(g => { if (g.k === 'sys' || g.k === 'brace') return; const adj = gaps.filter(h => h.k === 'sys' && (h.j === g.j - 1 || h.j === g.j)).map(h => h.nV);
          if (adj.length) g.cap = Math.max(g.nF, Math.min(g.cap, Math.min(...adj) - SG + (g.fl - 6.5) * SG)); });
        gaps.forEach(g => { if (g.k === 'sys') out.maxSys = Math.max(out.maxSys, g.nV / SG); else out.maxSt = Math.max(out.maxSt, (g.nV - (g.fl - 6.5) * SG) / SG); });
        const over = gaps.filter(g => g.nV > g.cap + 0.5 || (g.k === 'brace' && Math.abs(g.nV - g.nF) > 0.5));
        if (over.length) out.bad.push(nm + ' 有间隙超上限：' + over.map(g => g.k + '@' + g.j + ' ' + f2(g.nV / SG) + '>' + f2(g.cap / SG)).join('、'));
        const okA = Math.abs(lastV - cBot) <= 1, stretch = gaps.filter(g => g.k !== 'brace'), okB = stretch.every(g => Math.abs(g.nV - g.cap) <= 0.5);
        if (okA) out.a++;
        else if (okB) { out.b++; const cap = stretch.reduce((x, g) => x + g.cap - g.nF, 0);
          const cnt = {}; gaps.forEach(g => { cnt[g.k] = (cnt[g.k] || 0) + 1; });
          out.exc.push({ nm, f: fill, S: (cBot - lastF) / SG, C: cap / SG, left: (cBot - lastV) / SG, n: idx.length, cnt,
            why: '系统间 ' + (cnt.sys || 0) + ' 处到 ' + gaps.filter(g => g.k === 'sys').map(g => f2(g.nV / SG)).join(' / ') + ' sp（上限 2×自然值或 20）；可撑谱表间 ' + ((cnt.st || 0) + (cnt.lyr || 0)) + ' 处（有词 ' + (cnt.lyr || 0) + '，+3 或到 11＋s(n−1)），花括号组内 ' + (cnt.brace || 0) + ' 处不撑' }); }
        else out.bad.push(nm + ' 既没撑到底（差 ' + f2(lastV - cBot) + 'px）也没全到上限');
      }
    }
    return out;
  };
  const NC = R => R.reduce((a, r) => a + r.nc, 0), PM = R => Math.max(...R.map(r => r.pm));
  /* ① SEED29 */
  const F29 = await meas(FINAL, SEED), V29 = await meas(VJ, SEED), J29 = judge(F29, V29);
  const isL = r => L10.includes(r.id), F10 = F29.filter(isL), V10 = V29.filter(isL), J10 = judge(F10, V10);
  const pages29 = F29.reduce((a, r) => a + r.pages, 0);
  console.log('撑满原型（探针页 ' + B.file + '；定稿口径 FINAL 对 FINAL＋撑满 __VJ；离屏 870）');
  console.log('① A5 / V4  SEED29（' + SEED.length + ' 首 ' + pages29 + ' 页）：应撑 ' + J29.should + ' 页，(a) 撑到底 ' + J29.a + '，(b) 到上限留白 ' + J29.b + '，都不是 ' + J29.bad.length + '；达成率 (a)/应撑＝' + (100 * J29.a / J29.should).toFixed(1) + '%，(a)+(b)＝' + (100 * (J29.a + J29.b) / J29.should).toFixed(1) + '%');
  console.log('   LIB10：应撑 ' + J10.should + ' 页，(a) ' + J10.a + '，(b) ' + J10.b + '（' + J10.exc.map(e => e.nm).join('、') + '）');
  J29.exc.forEach(e => console.log('   例外 ' + e.nm + '：自然排满率 ' + f2(e.f) + '，余量 ' + e.S.toFixed(1) + ' sp，可撑总量 ' + e.C.toFixed(1) + ' sp，撑后页底留白 ' + e.left.toFixed(1) + ' sp；' + e.n + ' 个系统；' + e.why));
  if (J29.bad.length) console.log('   ❌ ' + J29.bad.join('；'));
  console.log('   不撑的非末页 ' + J29.same + ' 页 y0 与 FINAL 逐值同：' + (J29.sameBad.length ? '❌ ' + J29.sameBad.join('、') : '✅') + '；末页越内容底：' + (J29.lastBad.length ? '❌ ' + J29.lastBad.join('、') : '0 ✅') +
    '；分页与 FINAL 相同：' + (J29.pgBad.length ? '❌ ' + J29.pgBad.join('、') : '✅') + '；不收敛 FINAL ' + NC(F29) + ' / 撑满 ' + NC(V29) + '，最大遍号 ' + PM(F29) + ' / ' + PM(V29));
  console.log('   撑后最大：系统间 ' + J29.maxSys.toFixed(2) + ' sp、谱表间（折算）' + J29.maxSt.toFixed(2) + ' sp');
  /* ② 灵敏度（LIB10） */
  const GRID = o.grid || [{}, { stCap: 4 }, { stCap: 5 }, { sysCap: 24 }, { sysK: 2.5 }, { sysK: 2.5, sysCap: 24 }, { stCap: 4, sysK: 2.5, sysCap: 24 }];
  const sens = [];
  for (const P of GRID) { const Vg = await meas(VJ, SEED.filter(isL), P), Jg = judge(F10, Vg, P);
    sens.push({ P, b: Jg.b, exc: Jg.exc.map(e => e.nm + ' 留 ' + e.left.toFixed(1)), maxSys: Jg.maxSys, maxSt: Jg.maxSt, bad: Jg.bad.length });
    console.log('② ' + (JSON.stringify(P) === '{}' ? '规格值 P20 +3 / P17 2× 且 ≤20' : JSON.stringify(P)) + '：例外 ' + Jg.b + ' 页' + (Jg.exc.length ? '（' + Jg.exc.map(e => e.nm + ' 留 ' + e.left.toFixed(1) + ' sp').join('、') + '）' : '') + '；撑后最大系统间 ' + Jg.maxSys.toFixed(2) + ' sp、谱表间 ' + Jg.maxSt.toFixed(2) + ' sp' + (Jg.bad.length ? '；❌ ' + Jg.bad.length : '')); }
  /* ③ 每笔换段数（编辑器书写态） */
  const Vn = (d, du, x) => Object.assign({ dur: du, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, x || {});
  const PS = { v: 3, title: '双声部长谱', key: 'C', beats: 4, unit: 4, tempo: 90, lyricLines: 0, instKey: 'piano', capo: 0, customChords: {}, tabVoices: [],
    voxVoices: ['右手', '右手·2', '左手', '左手·2'], voxNotations: ['staff', 'staff', 'bass', 'bass'], voxLayer: [null, 1, null, 1], voxGroups: [{ type: 'brace', from: 0, to: 3 }],
    mixer: { 'vox:0': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:1': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 },
      'vox:2': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:3': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 } },
    measures: Array.from({ length: 120 }, (_, mi) => ({ tabs: [], repeatStart: false, repeatEnd: false, voxes: [
      [Vn(5, 8), Vn(6, 8), Vn(5, 8), Vn(3, 8), Vn(1, 4, { oct: 1 }), Vn(7, 4)], [Vn(3, 2), Vn(1, 2)],
      [Vn(1, 4, { oct: -1 }), Vn(5, 4, { oct: -1 }), Vn(3, 4, { oct: -1 }), Vn(5, 4, { oct: -1 })],
      mi % 2 ? [Vn(0, 2, { hid: 1 }), Vn(1, 2, { oct: -2 })] : [Vn(1, 1, { oct: -2 })]] })) };
  const ZW = SEED.find(x => x.id === 'lib-os-lc6838113');
  const strokeRun = async (s0, mi, n) => {
    const A = await open(1), Bp = await open(1);
    for (const [Q, fl] of [[A, FINAL], [Bp, VJ]]) { await setSwitches(Q.pg, fl);
      await Q.pg.evaluate(([s0, mi]) => { window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {} try { const t = document.querySelector('#flw-tour'); if (t) t.remove(); } catch (_) {}
        loadSong(JSON.parse(JSON.stringify(s0))); sel = { mi, row: 'vox', vi: 0, ci: 0, si: 1 }; clampSel(); render(); render(); try { document.activeElement.blur(); } catch (_) {}
        const o0 = svgIncSet; window.__seg = [];
        window.svgIncSet = function (svg, strs, make) { if (svg && svg.id === 'score' && !make) { const st = svg.__pqInc; let c = null;
          if (st && !st.bad) { const old = st.cks, N0 = old.length, N1 = strs.length, same = (x, y) => x.s === y && !x.dirty;
            if (N0 === N1) { c = 0; for (let i = 0; i < N1; i++) if (!same(old[i], strs[i])) c++; }
            else { let a = 0; while (a < N0 && a < N1 && same(old[a], strs[a])) a++; let z = 0; while (z < N0 - a && z < N1 - a && same(old[N0 - 1 - z], strs[N1 - 1 - z])) z++; c = Math.max(N1 - z - a, N0 - z - a); } }
          window.__seg.push({ c, n: strs.length }); } return o0.apply(this, arguments); };
        const oR = render; window.render = function () { const t0 = performance.now(); try { return oR.apply(this, arguments); } finally { window.__rMs = (window.__rMs || 0) + performance.now() - t0; } };
        const oV = __vjPlan; window.__vjPlan = function () { const t0 = performance.now(); try { return oV.apply(this, arguments); } finally { window.__vjMs = (window.__vjMs || 0) + performance.now() - t0; } };
      }, [s0, mi]); }
    const res = { F: [], V: [] };
    for (let i = 0; i < n; i++) for (const [Q, k] of [[A, 'F'], [Bp, 'V']]) {
      await Q.pg.evaluate(() => { window.__seg = []; window.__rMs = 0; window.__vjMs = 0; });
      await Q.pg.keyboard.press(String(i % 5 + 1)); await Q.pg.waitForTimeout(500);
      res[k].push(await Q.pg.evaluate(() => ({ c: window.__seg.reduce((a, x) => a + (x.c || 0), 0), calls: window.__seg.length, n: window.__seg.length ? window.__seg[window.__seg.length - 1].n : 0, ms: window.__rMs || 0, vjMs: window.__vjMs || 0,
        pages: PV_GEO && PV_GEO.n, rec: (window.__vjRec || []).filter(r => r.did).length }))); }
    for (const Q of [A, Bp]) await Q.ctx.close();
    const q = a => { const s = a.slice().sort((x, y) => x - y); const at = t => s[Math.min(s.length - 1, Math.floor(t * (s.length - 1)))]; return s.length ? { med: at(0.5), p90: at(0.9), max: s[s.length - 1] } : {}; };
    const F = res.F.slice(1), V = res.V.slice(1);
    return { F: q(F.map(x => x.c)), V: q(V.map(x => x.c)), segs: (V[0] || {}).n, pages: (V[0] || {}).pages, did: (V[0] || {}).rec, calls: q(V.map(x => x.calls)),
      msF: q(F.map(x => +x.ms.toFixed(1))), msV: q(V.map(x => +x.ms.toFixed(1))), dms: q(V.map((x, j) => +(x.ms - F[j].ms).toFixed(1))), vjMs: q(V.map(x => +x.vjMs.toFixed(2))), seqF: F.map(x => x.c).join(','), seqV: V.map(x => x.c).join(',') };
  };
  const nS = o.strokes || 13, segR = {};
  for (const [nm, s0, mi] of [['侏儒', ZW.data, 60], ['P6c 钢琴', PS, 60]]) { const r = await strokeRun(s0, mi, nS); segR[nm] = r;
    console.log('③ 每笔换段数 ' + nm + '（编辑器 1440，' + (nS - 1) + ' 笔，#score ' + r.segs + ' 段，' + r.pages + ' 页，撑了 ' + r.did + ' 页）：中位 / P90 / 最大 FINAL ' + [r.F.med, r.F.p90, r.F.max].join(' / ') + '，撑满 ' + [r.V.med, r.V.p90, r.V.max].join(' / ') +
      '（逐笔 FINAL ' + r.seqF + ' ｜ 撑满 ' + r.seqV + '）；同步 render() 每笔中位 FINAL ' + r.msF.med + ' / 撑满 ' + r.msV.med + 'ms，配对差中位 ' + r.dms.med + 'ms（两页各敲各的，噪声大）；撑满计算本身（__vjPlan，每笔合计含各遍）中位 / P90 / 最大 ' + [r.vjMs.med, r.vjMs.p90, r.vjMs.max].join(' / ') + 'ms'); }
  /* ④ 样张 */
  const shots = [];
  if (o.shots) {
    fs.mkdirSync(o.shots, { recursive: true });
    const W = await open(2);
    const want = o.shotList || [['lib-os-lc6389103', 1], ['lib-os-lc6650166', 1], ['lib-os-lc4985985', 2]];
    for (const [id, p] of want) {
      const x = SEED.find(z => z.id === id); if (!x) continue;
      const two = [];
      for (const fl of [FINAL, VJ]) { await setSwitches(W.pg, fl);
        two.push(await W.pg.evaluate(([d, p]) => { AV_HINT = null; const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
          const r = renderOffscreen({ song: migrate(JSON.parse(JSON.stringify(d))), target: svg, pageW: 870, paperW: 900, crop: false });
          const h = svg.outerHTML; svg.remove(); return { h, pgH: r.geo.pgH, gap: r.geo.gap, w: r.w, p }; }, [x.data, p])); }
      const nm = x.title.replace(/（.*$/, '') + '_p' + (p + 1) + '_撑满前后.png', file = path.join(o.shots, nm);
      await W.pg.evaluate(([two, labels]) => {
        const old = document.getElementById('vjshot'); if (old) old.remove();
        const box = document.createElement('div'); box.id = 'vjshot'; box.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#fff;display:flex;gap:16px;padding:12px;font:14px sans-serif;color:#222';
        two.forEach((t, k) => { const col = document.createElement('div'); col.innerHTML = '<div style="margin:0 0 6px">' + labels[k] + '</div>' + t.h;
          const s = col.querySelector('svg'); const y0 = t.p * (t.pgH + t.gap); s.setAttribute('viewBox', '0 ' + y0 + ' ' + t.w + ' ' + t.pgH); s.setAttribute('width', Math.round(t.w * 0.62)); s.setAttribute('height', Math.round(t.pgH * 0.62)); s.style.border = '1px solid #ccc'; s.style.background = '#fff';
          const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line'); const yb = y0 + t.pgH - 42; ln.setAttribute('x1', 0); ln.setAttribute('x2', t.w); ln.setAttribute('y1', yb); ln.setAttribute('y2', yb); ln.setAttribute('stroke', '#d33'); ln.setAttribute('stroke-dasharray', '6 4'); ln.setAttribute('stroke-width', '1'); s.appendChild(ln);
          box.appendChild(col); });
        document.body.appendChild(box); }, [two, ['撑满前（定稿口径探针 FINAL）', '撑满后（FINAL＋撑满原型；红虚线＝内容底）']]);
      await W.pg.waitForTimeout(300);
      await (await W.pg.$('#vjshot')).screenshot({ path: file });
      shots.push(file); console.log('④ 样张 ' + file);
    }
    await W.ctx.close();
  }
  await br.close();
  if (errs.length) console.log('pageerror：' + errs.slice(0, 3).join(' | '));
  return { J29, J10, sens, segR, shots, errs, pages29 };
}

module.exports.vjCheck = vjCheck;
module.exports.c17Check = c17Check;
module.exports.perfCheck = perfCheck;
module.exports.inkSelftest = inkSelftest;
module.exports.measureLib = measureLib; module.exports.gapStats = gapStats; module.exports.v3Bad = v3Bad; module.exports.fillStats = fillStats; module.exports.capStats = capStats;
module.exports.selftest = selftest; module.exports.EXPECT = EXPECT;

if (require.main === module) {
  const A = process.argv.slice(2), arg = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : undefined; };
  const o = { src: arg('--src'), out: arg('--out') };
  if (A.includes('--selftest')) selftest(o).then(ok => process.exit(ok ? 0 : 1)).catch(e => { console.error(e); process.exit(2); });
  else if (A.includes('--inkneed')) inkSelftest(o).then(r => process.exit(r.ok ? 0 : 1)).catch(e => { console.error(e); process.exit(2); });
  else if (A.includes('--c17')) c17Check(o).then(r => process.exit(r.final <= 215 && !r.errs.length ? 0 : 1)).catch(e => { console.error(e); process.exit(2); });
  else if (A.includes('--vjust')) vjCheck(Object.assign(o, { shots: arg('--shots'), strokes: +arg('--strokes') || 13 })).then(r => process.exit(r.errs.length || r.J29.bad.length || r.J29.sameBad.length || r.J29.lastBad.length || r.J29.pgBad.length ? 1 : 0)).catch(e => { console.error(e); process.exit(2); });
  else if (A.includes('--perf')) perfCheck(Object.assign(o, { rounds: +arg('--rounds') || 4 })).then(r => process.exit(r.errs.length ? 1 : 0)).catch(e => { console.error(e); process.exit(2); });
  else { const B = build(o); console.log(B.file + '\nsha256 ' + B.sha256 + (B.fromBase ? (B.sha256 === OUT_SHA256 ? '（＝规格探针页 pm_nosl.html）' : '（≠规格探针页 pm_nosl.html！）') : '')); }
}
