/* v70.7 版面①（确定性）版面组 A：SMuFL 文字类字形 + 谱面文字字体子集内嵌（docs/plan-2026-11-foundation.md §3.5 范围 1、2）
   F1 字形表：SMUFL 补齐 dynamicPiano / Mezzo / Forte / Sforzando / Z / Rinforzando / Niente、tuplet0–9、tupletColon、fingering0–5（带 bb、adv）；
      v68.0 记号面板的 44 个字形轮廓与 docs/design-2026-10f/icons/smufl-add.json 逐字相同（只许补 adv）
   F2 力度：pp / mf / sfz / fp / ff / rfz / n 画 Bravura dynamic* 字形（<g data-dyn> 里的路径 d 逐个等于 SMUFL 表；v70.8 起组合力度整词用预组合字形，见 dynNames）、谱面无同名 <text>；
      cresc. / dolce / rit. 仍是文字、字体 'PQ Serif'；谱面不出现 Georgia；五线谱与简谱行都成立
   F3 字体无关（验收「没有 Georgia 的环境下力度字形与其他环境 path 相同」）：把谱面文字字体整个换成等宽体后重排，力度 / 连音数字 / 指法的路径串逐字节不变
   F4 连音数字：五线谱符杠组（N）、连音弧（简谱 / 五线谱）、N:M 都画 tuplet 字形（路径带 data-tupn），谱面无连音数字 <text>
   F5 指法：0–5 画 fingering 字形（<g data-fing>），「p」等其余写法仍是文字
   F6 内嵌字体：PQ_FONTS 6 面（PQ Sans 400/700 · PQ Num 400/700 · PQ Serif 斜 400/700）base64 合计 ≤60 000 B、FontFace 全部 loaded、document.fonts.check 为真；
      谱面文字的计算字体栈以 PQ Sans / PQ Num / PQ Serif 打头，界面（按钮）字体不受影响
   F7 导出：svgResolveVars 的成品内联 6 个 @font-face 与 :root 字体栈、无 var(--font-…) 残留
   F8 导出 PNG 与屏显文字度量一致（抽样）：把导出串光栅化，标题墨迹宽与屏显同字体 canvas 实测墨迹宽差 ≤2px（光栅取整）；
      对照：去掉内联 @font-face 的同一串（v70.6 的导出口径）差 >6px（证明断言有灵敏度）
   新断言在 87e842b（v70.6 收尾）上跑红：F1–F8 全红（无新字形 / 无 PQ_FONTS / 力度是 Georgia 文字）。 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const FILE = process.env.MUSETAB_URL || 'file://' + path.resolve(__dirname, '../index.html');
const ADD = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../docs/design-2026-10f/icons/smufl-add.json'), 'utf8'));

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const pg = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERR:' + e.message));
  await pg.goto(FILE); await pg.waitForTimeout(1000);
  await pg.evaluate(() => (typeof PQ_FONTS_READY !== 'undefined' ? PQ_FONTS_READY : document.fonts.ready));
  let pass = 0, total = 0;
  const T = (ok, name, d) => { total++; if (ok) pass++; console.log((ok ? '✅' : '❌') + ' ' + name + (d ? ': ' + d : '')); };
  const J = o => JSON.stringify(o).slice(0, 600);
  const EV = (f, a) => pg.evaluate(f, a).catch(e => ({ err: String(e.message || e).split('\n')[0] }));
  await EV(() => { window.guardReplace = p => p(); try { hideStartPad(); } catch (_) {}
    window.__V = (d, u, o) => Object.assign({ dur: u, dotted: false, deg: d, acc: '', oct: 0, lyrics: [], tie: false }, o || {});
    /* 一首覆盖力度 / 连音 / 指法的谱：nota＝'staff' 五线谱，'jp' 简谱 */
    window.__mk = nota => { const V = __V;
      const s = createSong(nota === 'staff' ? 'instr' : 'vocal', { title: 'Font Probe', key: 'C', beats: 4, unit: 4, nMea: 4, nVox: 1, lyr: 0 });
      if (nota === 'staff') s.voxNotations = ['staff']; else s.voxNotations = ['jianpu'];
      s.measures[0].voxes[0] = [V(1, 4, { dyn: 'pp' }), V(2, 4, { dyn: 'mf' }), V(3, 4, { dyn: 'sfz' }), V(5, 4, { dyn: 'fp' })];
      s.measures[1].voxes[0] = [V(1, 8, { tup: 3 }), V(2, 8, { tup: 3 }), V(3, 8, { tup: 3 }), V(5, 4, { dyn: 'cresc.' }), V(6, 4, { dyn: 'ff' }), V(5, 8, { tup: 3 }), V(4, 8, { tup: 3 }), V(3, 8, { tup: 3 })];
      s.measures[2].voxes[0] = [V(1, 4, { fing: '1', dyn: 'rfz' }), V(2, 4, { fing: '2', dyn: 'dolce' }), V(3, 4, { fing: '5', dyn: 'n' }), V(5, 4, { fing: 'p', dyn: 'rit.' })];
      s.measures[3].voxes[0] = [V(1, 4, { tup: 5, tupM: 3 }), V(2, 4, { tup: 5, tupM: 3 }), V(3, 4, { tup: 5, tupM: 3 }), V(4, 4, { tup: 5, tupM: 3 }), V(5, 4, { tup: 5, tupM: 3 })];
      return s; };
    return true; });

  /* ===== F1 字形表 ===== */
  {
    const r = await EV(add => {
      const need = ['dynamicPiano', 'dynamicMezzo', 'dynamicForte', 'dynamicSforzando', 'dynamicZ', 'dynamicRinforzando', 'dynamicNiente', 'tupletColon']
        .concat([...Array(10)].map((_, i) => 'tuplet' + i), [...Array(6)].map((_, i) => 'fingering' + i));
      const miss = need.filter(n => !SMUFL[n] || !SMUFL[n].d || !Array.isArray(SMUFL[n].bb) || !(SMUFL[n].adv > 0));
      const chg = Object.keys(add).filter(k => !SMUFL[k] || SMUFL[k].d !== add[k].d || JSON.stringify(SMUFL[k].bb) !== JSON.stringify(add[k].bb));
      return { n: need.length, miss, chg, nAdd: Object.keys(add).length };
    }, ADD);
    T(!r.err && r.n === 24 && !r.miss.length && !r.chg.length && r.nAdd === 44, 'F1 SMUFL 补齐 24 个力度 / 连音数字 / 指法字形（bb、adv 齐全）；v68.0 记号面板 44 个字形轮廓与 smufl-add.json 逐字相同', J(r));
  }

  /* ===== F2 力度 / F4 连音数字 / F5 指法（五线谱、简谱两种） ===== */
  const scan = nota => EV(nt => {
    loadSong(__mk(nt)); blurSel = true; render(); const svg = document.getElementById('score');
    const DN = { p: 'dynamicPiano', m: 'dynamicMezzo', f: 'dynamicForte', s: 'dynamicSforzando', z: 'dynamicZ', r: 'dynamicRinforzando', n: 'dynamicNiente' };
    /* v70.8 有意迁移（规格 §2.12 / D-19 DYN_PRE）：常用组合力度整词画一个 SMuFL 预组合字形（pp→dynamicPP、mf→dynamicMF、sfz→dynamicSforzato、fp→dynamicFortePiano、ff→dynamicFF、
       rfz→dynamicRinforzando2），没命中的仍逐字母（n）——期望字形表取页面的 dynNames（谱面与记号面板同一张表）；V708.dynPre＝0 时它就是逐字母，即 v70.7 原断言 */
    const dyn = [...svg.querySelectorAll('g[data-dyn]')].map(g => { const t = g.dataset.dyn, ds = [...g.querySelectorAll('path')].map(p => p.getAttribute('d')), nm = typeof dynNames === 'function' ? dynNames(t) : [...t].map(ch => DN[ch]);
      return { t, ok: ds.length === nm.length && ds.every((d, i) => d === SMUFL[nm[i]].d) && (typeof DYN_PRE !== 'object' || !V708.dynPre || !DYN_PRE[t] || nm.length === 1) }; });
    const txt = [...svg.querySelectorAll('text')];
    const dynTxt = txt.filter(t => /^(pp|mf|sfz|fp|ff|rfz|n)$/.test(t.textContent.trim())).map(t => t.textContent);
    const words = txt.filter(t => /^(cresc\.|dolce|rit\.)$/.test(t.textContent)).map(t => t.textContent + '|' + t.getAttribute('font-family') + '|' + getComputedStyle(t).fontFamily.split(',')[0]);
    const tupP = [...svg.querySelectorAll('path[data-tupn]')];
    const tupV = [...new Set(tupP.map(p => p.dataset.tupn))].sort();
    const tupOk = tupP.every(p => { const t = p.dataset.tupn; return [...t].some(ch => p.getAttribute('d') === SMUFL[ch === ':' ? 'tupletColon' : 'tuplet' + ch].d); });
    const tupTxt = txt.filter(t => /^\d+(:\d+)?$/.test(t.textContent) && t.getAttribute('font-style') === 'italic' && t.getAttribute('font-size') === '8.5').length;
    const fing = [...svg.querySelectorAll('g[data-fing]')].map(g => g.dataset.fing + ':' + ([...g.querySelectorAll('path')].every(p => p.getAttribute('d') === SMUFL['fingering' + g.dataset.fing].d)));
    const fingTxt = txt.filter(t => t.textContent === 'p' && t.getAttribute('font-size') === '8.5').length;
    const georgia = (svg.innerHTML.match(/Georgia/g) || []).length;
    return { dyn, dynTxt, words, tupV, tupOk, tupN: tupP.length, tupTxt, fing, fingTxt, georgia };
  }, nota);
  const st = await scan('staff'), jp = await scan('jp');
  const dynOk = r => !r.err && r.dyn.map(d => d.t).join(',') === 'pp,mf,sfz,fp,ff,rfz,n' && r.dyn.every(d => d.ok) && !r.dynTxt.length;
  const wordOk = r => !r.err && r.words.length === 3 && r.words.every(w => /\|'PQ Serif',serif\|"PQ Serif"$/.test(w));
  T(dynOk(st) && wordOk(st) && st.georgia === 0, 'F2a 五线谱力度 pp / mf / sfz / fp / ff / rfz / n 是 Bravura dynamic* 字形（路径逐个＝SMUFL 表）、无同名 <text>；cresc. / dolce / rit. 仍是文字（\'PQ Serif\'）；谱面无 Georgia', J(st));
  T(dynOk(jp) && wordOk(jp) && jp.georgia === 0, 'F2b 简谱行同上', J(jp));
  T(!st.err && st.tupOk && st.tupTxt === 0 && st.tupV.join(',') === '3,5:3' && st.tupN >= 5, 'F4a 五线谱连音数字（符杠组「3」、N:M「5:3」）画 tuplet 字形（路径带 data-tupn）、无连音数字 <text>', J({ tupV: st.tupV, tupN: st.tupN, tupOk: st.tupOk, tupTxt: st.tupTxt }));
  T(!jp.err && jp.tupOk && jp.tupTxt === 0 && jp.tupV.join(',') === '3,5:3', 'F4b 简谱连音弧数字同上', J({ tupV: jp.tupV, tupN: jp.tupN, tupOk: jp.tupOk, tupTxt: jp.tupTxt }));
  T(!st.err && st.fing.join(',') === '1:true,2:true,5:true' && st.fingTxt === 1, 'F5 五线谱指法 1 / 2 / 5 画 fingering 字形，「p」仍是 8.5 号文字', J({ fing: st.fing, fingTxt: st.fingTxt }));

  /* ===== F3 字体无关：谱面文字换成等宽体，字形路径串逐字节不变 ===== */
  {
    const r = await EV(() => {
      const grab = () => { const svg = document.getElementById('score');
        return [...svg.querySelectorAll('g[data-dyn], g[data-fing]')].map(g => g.outerHTML).join('') + [...svg.querySelectorAll('path[data-tupn]')].map(p => p.outerHTML).join(''); };
      loadSong(__mk('staff')); blurSel = true; render(); const A = grab(), txtA = document.querySelector('#score text').getBoundingClientRect().width;
      const st = document.createElement('style'); st.id = 'v707-sab'; st.textContent = 'svg#score, svg#score *{font-family:monospace!important}'; document.head.appendChild(st);
      AV_TM = {}; render(); const B = grab(), txtB = document.querySelector('#score text').getBoundingClientRect().width;
      st.remove(); AV_TM = {}; render();
      return { same: A === B, len: A.length, txtChanged: Math.abs(txtA - txtB) > 0.5 };
    });
    T(!r.err && r.same && r.len > 2000 && r.txtChanged, 'F3 字体无关：谱面文字整体换成等宽体（文字确实变宽 / 变窄）后重排，力度 / 连音数字 / 指法的字形路径串逐字节不变（没有 Georgia 的环境与其他环境同一 path）', J(r));
  }

  /* ===== F6 内嵌字体 ===== */
  {
    const r = await EV(() => {
      loadSong(__mk('staff')); render(); const svg = document.getElementById('score');
      const fams = [...new Set([...svg.querySelectorAll('text, tspan')].map(t => getComputedStyle(t).fontFamily.split(',')[0].replace(/"/g, '').trim()))].sort();
      const btn = document.querySelector('button'); const ui = btn ? getComputedStyle(btn).fontFamily : '';
      return { faces: PQ_FONTS.map(f => f.f + ' ' + f.s + ' ' + f.w), b64: PQ_FONTS.reduce((a, f) => a + f.b.length, 0), st: PQ_FONT_FACES.map(f => f.status), ok: PQ_FONT_OK,
        chk: ['16px "PQ Sans"', 'bold 16px "PQ Sans"', '16px "PQ Num"', 'bold 16px "PQ Num"', 'italic 16px "PQ Serif"', 'italic bold 16px "PQ Serif"'].map(f => document.fonts.check(f, 'Ab1')),
        fams, uiPQ: /PQ /.test(ui), hd: HD_FAM.split(',')[0] };
    });
    const want = ['PQ Sans normal 400', 'PQ Sans normal 700', 'PQ Num normal 400', 'PQ Num normal 700', 'PQ Serif italic 400', 'PQ Serif italic 700'];
    T(!r.err && J(r.faces) === J(want) && r.b64 <= 60000 && r.ok && r.st.every(s => s === 'loaded') && r.chk.every(Boolean), 'F6a PQ_FONTS 6 面、base64 合计 ≤60 000 B、FontFace 全部 loaded（第一帧排版前即可用）、document.fonts.check 为真', J(r));
    T(!r.err && r.fams.length >= 2 && r.fams.every(f => /^PQ (Sans|Num|Serif)$/.test(f)) && !r.uiPQ && /PQ Sans/.test(r.hd), 'F6b 谱面文字的计算字体栈一律以 PQ Sans / PQ Num / PQ Serif 打头（HD_FAM 同）；界面按钮字体不受影响', J({ fams: r.fams, uiPQ: r.uiPQ, hd: r.hd }));
  }

  /* ===== F7 导出串内联字体 ===== */
  {
    const r = await EV(() => {
      loadSong(__mk('jp')); render();
      const xml = svgResolveVars(new XMLSerializer().serializeToString(scoreExportClone()));
      const ff = (xml.match(/@font-face\{font-family:'PQ (Sans|Num|Serif)'/g) || []).length;
      return { ff, root: /:root\{font-family:'PQ Sans'/.test(xml), left: (xml.match(/var\(--font-/g) || []).length, styleAt: xml.indexOf('<style>'), firstClose: xml.indexOf('>') };
    });
    T(!r.err && r.ff === 6 && r.root && r.left === 0 && r.styleAt === r.firstClose + 1, 'F7 导出成品（svgResolveVars）根 <svg> 后内联 6 个 @font-face 与 :root 字体栈，无 var(--font-…) 残留', J(r));
  }

  /* ===== F8 导出 PNG 与屏显文字度量一致（抽样：标题墨迹宽） ===== */
  {
    const r = await EV(async () => {
      const s = __mk('staff'); s.title = 'Wohin? Ave Maria 1234'; loadSong(s); render();
      const svg = document.getElementById('score');
      const tt = [...svg.querySelectorAll('text')].find(t => t.textContent.indexOf('Wohin?') >= 0);
      if (!tt) return { err: 'no title' };
      const cs = getComputedStyle(tt), c = document.createElement('canvas').getContext('2d');
      const ls = parseFloat(tt.getAttribute('letter-spacing')) || 0, fs2 = parseFloat(tt.getAttribute('font-size')) || parseFloat(cs.fontSize);
      c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + fs2 + 'px ' + cs.fontFamily; if (ls) c.letterSpacing = ls + 'px';
      const m = c.measureText(tt.textContent); const want = m.actualBoundingBoxLeft + m.actualBoundingBoxRight - (ls || 0);
      const bb = tt.getBBox(); const vb = svg.viewBox.baseVal;
      const xmlNew = svgResolveVars(new XMLSerializer().serializeToString(scoreExportClone()));
      const xmlOld = xmlNew.replace(/<style>@font-face[\s\S]*?<\/style>/, '');
      const ink = xml => new Promise(res => { const img = new Image(); img.onload = () => { const cv = document.createElement('canvas'); cv.width = Math.ceil(vb.width); cv.height = Math.ceil(vb.height);
          const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
          const y0 = Math.max(0, Math.floor(bb.y - vb.y)), y1 = Math.min(cv.height, Math.ceil(bb.y - vb.y + bb.height)), D = g.getImageData(0, y0, cv.width, y1 - y0).data;
          let L = 1e9, R = -1; for (let y = 0; y < y1 - y0; y++) for (let x = 0; x < cv.width; x++) { const i = (y * cv.width + x) * 4; if (D[i] < 128) { if (x < L) L = x; if (x > R) R = x; } }
          res(R - L + 1); }; img.onerror = () => res(-1); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(strWF(xml)); });
      const wNew = await ink(xmlNew), wOld = await ink(xmlOld);
      return { want: +want.toFixed(2), wNew, wOld, dNew: +Math.abs(wNew - want).toFixed(2), dOld: +Math.abs(wOld - want).toFixed(2) };
    });
    T(!r.err && r.wNew > 50 && r.dNew <= 2 && r.dOld > 6, 'F8 导出 PNG 的标题墨迹宽与屏显同字体实测差 ≤2px（光栅取整 ±1）；不内联字体的旧口径差 >6px（断言有灵敏度）', J(r));
  }

  if (errs.length) T(false, 'Z 页面无脚本错误', errs.slice(0, 3).join(' | '));
  console.log(`PASS ${pass}/${total}`);
  await b.close();
  process.exit(pass === total ? 0 : 1);
})();
