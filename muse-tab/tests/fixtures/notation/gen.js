'use strict';
/* v70.8 第 0 步夹具生成器（docs/spec-2026-12-v708.md §5.3 第 5 项，版面组）。
   复核会话的临时目录 audit704/ 已不存在（审核 eng M5），本脚本按 docs/review-2026-11-jp-tab-audit.md 与 docs/notation-coverage.md :27–:32 的探针描述
   重造 jp_acc_carry / tb_alltech / fn_audit_func / fn_audit_chord / tb_preset_fix / tb_ms_gtr，并写 v70.8 新套件（规格 §4.1）要用的
   st_acc_courtesy / jp_acc_courtesy / st_dyn_multi / st_artic_combo / st_volta_multi / jp_volta_multi / jp_staccato / tb_staff_tuplet / tb_fermata，
   以及 ../v708/ 下的套件小样（不对应 notation-coverage 某一行的 A2 / G1 / L1 / N1 / N2 / V3b / V4b / V6 用例）。
   用法（任意目录）：node muse-tab/tests/fixtures/notation/gen.js           写入 / 覆盖
                    node muse-tab/tests/fixtures/notation/gen.js --check   只比对：与磁盘上的文件逐字节相同退出 0，否则列出不同的文件并退出 1
   纯 Node、无依赖、不开浏览器、不写时间戳：跑几遍输出逐字节相同。各夹具用于哪条断言、源谱印了什么、期望引擎印什么见 README.md 与 ../v708/README.md，
   MusicXML 文件头另有注释。谱数据口径与 index.html 相同：deg / acc / oct 相对调主音（keyRefOf：60＋主音音级，大于 66 减 12），见 spell()；
   MusicXML 的 divisions＝24，software 不含「谱友圈」（不走自家导出的 ownSw 分支）。 */
const fs = require('fs'), path = require('path');
const NOTA = __dirname, V708 = path.join(__dirname, '..', 'v708');
const OUT = [];   // [目录, 文件名, 内容]
const put = (dir, name, txt) => OUT.push([dir, name, txt]);

/* ---------- 音高：与 index.html importMusicXML 的 spellOf 同一公式 ---------- */
const L_IDX = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 }, NAT = [0, 2, 4, 5, 7, 9, 11], DEG_SEMI = [null, 0, 2, 4, 5, 7, 9, 11];
const KEY_PC = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const ACC_OF = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: 'x' };
const keyRef = k => { let r = 60 + KEY_PC[k]; if (r > 66) r -= 12; return r; };
function pp(p) {
  const m = /^([A-G])(##|#|bb|b)?(-?\d)$/.exec(p); if (!m) throw new Error('音名写错：' + p);
  return { step: m[1], alter: { '##': 2, '#': 1, bb: -2, b: -1 }[m[2]] || 0, octave: +m[3] };
}
const midiOf = p => { const P = pp(p); return 12 * (P.octave + 1) + NAT[L_IDX[P.step]] + P.alter; };
function spell(p, key) {
  const P = pp(p), deg = (((L_IDX[P.step] - L_IDX[key[0]]) % 7) + 7) % 7 + 1, d = midiOf(p) - keyRef(key) - DEG_SEMI[deg], oct = Math.round(d / 12), r = d - 12 * oct;
  if (r < -2 || r > 2) throw new Error('拼不出：' + p + ' @' + key);
  return { deg, acc: ACC_OF[r], oct };
}

/* ---------- 谱数据（v:3） ---------- */
/* 旋律列：dur 1/2/4/8/16，p＝音名（null＝休止），key＝该小节生效调，x＝其余字段（acc 可覆盖成 'n'） */
const V = (dur, p, key, x) => Object.assign({ dur, dotted: false }, p ? spell(p, key) : { deg: 0, acc: '', oct: 0 }, { lyrics: [], tie: false }, x || {});
const A = (p, key, x) => Object.assign(spell(p, key), x || {});   // 和音 adds[i]
/* 六线谱：音 {s 弦, f 品, …}；列 */
const N6 = (s, f, x) => Object.assign({ s, f }, x || {});
const TC = (dur, notes, x) => Object.assign({ dur, dotted: false, chord: '', notes, strum: '', tech: '' }, x || {});
const TT = (dur, notes, x) => TC(dur, notes, Object.assign({ tup: 1 }, x || {}));   // 三连音（tup:1＝3:2）
const cl = o => JSON.parse(JSON.stringify(o));
function song(o) {
  const s = { v: 3, title: o.title, singer: '', lyricist: '', composer: '', maker: '', key: o.key || 'C', beats: o.beats || 4, unit: o.unit || 4,
    tempo: o.tempo || 90, capo: 0, customChords: {}, inst: 'guitar' };
  if (o.func) s.func = true;
  s.tabVoices = o.tabVoices || [];
  s.voxVoices = o.voxVoices || [];
  if (o.voxNotations) s.voxNotations = o.voxNotations;
  s.lyricLines = o.lyricLines || 0;
  Object.assign(s, o.top || {});
  s.measures = o.measures.map(m => Object.assign({ tabs: m.tabs || [], voxes: m.voxes || [], repeatStart: false, repeatEnd: false }, m.x || {}));
  return s;
}
const staffSong = (title, key, measures, top) => song({ title, key, voxVoices: ['旋律1'], voxNotations: ['staff'], measures, top });
const jpSong = (title, key, measures, top, beats) => song({ title, key, beats, voxVoices: ['旋律1'], measures, top });
const soloSong = (title, measures, top) => song({ title, tabVoices: ['吉他1'], measures, top: Object.assign({ tabStaff: true }, top || {}) });
/* 同谱表第二声部（v70.5 层）：宿主＋层两行、层行带见证 lay:1 */
const layerSong = (title, key, measures, top) => song({ title, key, voxVoices: ['旋律', '旋律·2'], voxNotations: ['staff', 'staff'], measures,
  top: Object.assign({ voxLayer: [null, 1], mixer: { 'vox:0': { on: true, solo: false, inst: 'piano', vol: 1, pan: null }, 'vox:1': { on: true, solo: false, inst: 'piano', vol: 1, pan: null, lay: 1 } } }, top || {}) });
const HID = dur => V(dur, null, 'C', { hid: 1 });

/* 紧凑 JSON：一行放得下（≤110 字）就一行，否则逐项展开；键序按对象原样 */
function fmt(v, ind) {
  ind = ind || '';
  const one = JSON.stringify(v);
  if (v === null || typeof v !== 'object' || one.length <= 110) return one;
  const ni = ind + '  ';
  if (Array.isArray(v)) return '[\n' + v.map(x => ni + fmt(x, ni)).join(',\n') + '\n' + ind + ']';
  return '{\n' + Object.keys(v).filter(k => v[k] !== undefined).map(k => ni + JSON.stringify(k) + ': ' + fmt(v[k], ni)).join(',\n') + '\n' + ind + '}';
}
const putJson = (dir, name, obj) => put(dir, name, fmt(obj) + '\n');

/* ---------- MusicXML 4.0（过 tests/fixtures/xsd：元素顺序按 XSD 写） ---------- */
const DIV = 24, TY = { w: ['whole', 96], h: ['half', 48], q: ['quarter', 24], e: ['eighth', 12], s: ['16th', 6] };
const SW = 'Hand-written fixture (v70.8 step 0, tests/fixtures/notation/gen.js)';
const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SH = 'sharp', FL = 'flat', NA = 'natural', CAUT = 'cautionary="yes" parentheses="yes"';
/* 音：{p 音名（缺省＝休止）, t w/h/q/e/s, dot, v 声部, st 谱表号, ch 和弦后续音, acc 印出的变音, accA 其属性, tie start/stop/both, tm [实, 名] 连音, stem, nt notations 内层} */
function nx(o) {
  const [tn, d0] = TY[o.t]; let d = d0 * (o.dot ? 1.5 : 1); if (o.tm) d = d * o.tm[1] / o.tm[0];
  if (d !== Math.round(d)) throw new Error('duration 不是整数：' + JSON.stringify(o));
  let x = '<note>' + (o.ch ? '<chord/>' : '');
  if (o.p) { const P = pp(o.p); x += '<pitch><step>' + P.step + '</step>' + (P.alter ? '<alter>' + P.alter + '</alter>' : '') + '<octave>' + P.octave + '</octave></pitch>'; }
  else x += '<rest/>';
  x += '<duration>' + d + '</duration>';
  const tie = o.tie || '', tStop = tie === 'stop' || tie === 'both', tStart = tie === 'start' || tie === 'both';
  if (tStop) x += '<tie type="stop"/>'; if (tStart) x += '<tie type="start"/>';
  x += '<voice>' + (o.v || 1) + '</voice><type>' + tn + '</type>' + (o.dot ? '<dot/>' : '');
  if (o.acc) x += '<accidental' + (o.accA ? ' ' + o.accA : '') + '>' + o.acc + '</accidental>';
  if (o.tm) x += '<time-modification><actual-notes>' + o.tm[0] + '</actual-notes><normal-notes>' + o.tm[1] + '</normal-notes></time-modification>';
  if (o.stem) x += '<stem>' + o.stem + '</stem>';
  if (o.st) x += '<staff>' + o.st + '</staff>';
  const nt = (tStop ? '<tied type="stop"/>' : '') + (tStart ? '<tied type="start"/>' : '') + (o.nt || '');
  if (nt) x += '<notations>' + nt + '</notations>';
  return x + '</note>';
}
const n = (p, t, x) => nx(Object.assign({ p, t }, x || {}));
const r = (t, x) => nx(Object.assign({ p: null, t }, x || {}));
const backup = d => '<backup><duration>' + d + '</duration></backup>';
/* 方向记号：kinds＝每个 <direction-type> 的内层；o {pl 位置, st 谱表, sound 属性串} */
const dir = (kinds, o) => { o = o || {}; return '<direction' + (o.pl ? ' placement="' + o.pl + '"' : '') + '>' + kinds.map(k => '<direction-type>' + k + '</direction-type>').join('')
  + (o.st ? '<staff>' + o.st + '</staff>' : '') + (o.sound ? '<sound ' + o.sound + '/>' : '') + '</direction>'; };
const DYN = v => '<dynamics><' + v + '/></dynamics>', WED = t => '<wedge type="' + t + '"/>';
const WI = s => '<words font-style="italic">' + xe(s) + '</words>', WN = s => '<words>' + xe(s) + '</words>';
const ATTR = (fifths, b, t, more) => '<divisions>' + DIV + '</divisions><key><fifths>' + fifths + '</fifths></key><time><beats>' + b + '</beats><beat-type>' + t + '</beat-type></time>'
  + (more || '<clef><sign>G</sign><line>2</line></clef>');
const KEYCH = f => '<key><fifths>' + f + '</fifths></key>';
const FINAL = '<bar-style>light-heavy</bar-style>';
/* 小节：{a <attributes> 内层, L 左小节线内层, items, R 右小节线内层} */
const meas = (no, m) => '<measure number="' + no + '">' + (m.L ? '<barline location="left">' + m.L + '</barline>' : '') + (m.a ? '<attributes>' + m.a + '</attributes>' : '')
  + m.items.join('') + (m.R ? '<barline location="right">' + m.R + '</barline>' : '') + '</measure>';
function comment(lines) {
  lines.forEach(l => { if (/--/.test(l) || /-$/.test(l)) throw new Error('XML 注释里不能有「--」或以「-」结尾：' + l); });
  return '<!--\n' + lines.map(l => '  ' + l).join('\n') + '\n-->\n';
}
function score(o) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + comment(o.comment) + '<score-partwise version="4.0">\n'
    + '<work><work-title>' + xe(o.title) + '</work-title></work>\n'
    + '<identification><encoding><software>' + xe(SW) + '</software></encoding></identification>\n'
    + '<part-list>' + o.parts.map(p => '<score-part id="' + p.id + '"><part-name>' + xe(p.name) + '</part-name></score-part>').join('') + '</part-list>\n'
    + o.parts.map(p => '<part id="' + p.id + '">\n' + p.measures.map((m, i) => meas(i + 1, m)).join('\n') + '\n</part>\n').join('') + '</score-partwise>\n';
}
const onePart = (title, comment0, measures, name) => score({ title, comment: comment0, parts: [{ id: 'P1', name: name || 'Melody', measures }] });

/* =====================================================================================================
   1 jp_acc_carry（重造：原 audit704/acc.musicxml＝F♯4 F♮4 G♯4 G♯4 B♭4 B♮4，v70.3 简谱印成「♯4 4 ♯5 ♯5 ♭7 7」）
   JP1（规格 §2.8）/ J1（§4.1 tv_v708mark）：按 GB「临时记号在本小节同音级同八度有效」读简谱，读出的音高须＝voxMidi（含和音、含 G 调样例）
   ===================================================================================================== */
{
  const C = 'C', G = 'G';
  const xml = [
    { a: ATTR(0, 3, 4), items: [n('F#4', 'e', { acc: SH }), n('F4', 'e', { acc: NA }), n('G#4', 'e', { acc: SH }), n('G#4', 'e'), n('Bb4', 'e', { acc: FL }), n('B4', 'e', { acc: NA })] },
    { items: [n('F4', 'e'), n('F#4', 'e', { acc: SH }), n('F5', 'e'), n('F4', 'e', { acc: NA }), n('E4', 'e'), n('D4', 'e')] },
    { items: [n('A4', 'e'), n('C#5', 'e', { ch: 1, acc: SH }), n('C5', 'e', { acc: NA }), n('F#4', 'e', { acc: SH }), n('A4', 'e', { ch: 1 }), n('F4', 'e', { acc: NA }), n('G4', 'q')] },
    { items: [n('F#4', 'e', { acc: SH }), n('D4', 'e'), n('F4', 'e', { ch: 1, acc: NA }), n('A4', 'e'), n('B4', 'e'), n('C5', 'q')] },
    { a: KEYCH(1), items: [n('F4', 'e', { acc: NA }), n('F#4', 'e', { acc: SH }), n('C#5', 'e', { acc: SH }), n('C5', 'e', { acc: NA }), n('B4', 'e'), n('A4', 'e')] },
    { items: [n('D5', 'e'), n('F5', 'e', { ch: 1, acc: NA }), n('F#5', 'e', { acc: SH }), n('G5', 'q'), r('q')], R: FINAL },
  ];
  put(NOTA, 'jp_acc_carry.musicxml', onePart('jp_acc_carry', [
    'jp_acc_carry.musicxml（v70.8 第 0 步重造；JP1 / J1，docs/spec-2026-12-v708.md §2.8、§4.1）',
    '源谱（五线谱，3/4）按出版惯例只在需要处印变音：m1 F♯4 F♮4 G♯4 G♯4 B♭4 B♮4（原 audit704/acc.musicxml 的 6 个音）；',
    'm2 小节线后 F4 不印、F♯4 F5 F♮4；m3 和音 A4+C♯5 后主音 C♮5、F♯4+A4 后 F♮4；m4 F♯4 后和音里的 F♮4；m5 起 G 大调 F♮4 F♯4 C♯5 C♮5；m6 和音 D5+F♮5 后 F♯5。',
    '导入后切简谱（setVoxNotation 或删 voxNotations）：v70.7 照数据印、还原音存成空，按 GB 读错 9 处（见 README.md）；',
    'v70.8 期望：导入把显式还原存 acc n 并照印，读错 0。jpAccPlan 补还原的逻辑须用 jp_acc_carry.json 验（这里的还原导入后已是 n）。'
  ], xml));
  putJson(NOTA, 'jp_acc_carry.json', jpSong('jp_acc_carry（简谱小节内进位）', C, [
    { voxes: [[V(8, 'F#4', C), V(8, 'F4', C), V(8, 'G#4', C), V(8, 'G#4', C), V(8, 'Bb4', C), V(8, 'B4', C)]] },
    { voxes: [[V(8, 'F4', C), V(8, 'F#4', C), V(8, 'F5', C), V(8, 'F4', C), V(8, 'E4', C), V(8, 'D4', C)]] },
    { voxes: [[V(8, 'A4', C, { adds: [A('C#5', C)] }), V(8, 'C5', C), V(8, 'F#4', C, { adds: [A('A4', C)] }), V(8, 'F4', C), V(4, 'G4', C)]] },
    { voxes: [[V(8, 'F#4', C), V(8, 'D4', C, { adds: [A('F4', C)] }), V(8, 'A4', C), V(8, 'B4', C), V(4, 'C5', C)]] },
    { voxes: [[V(8, 'F4', C, { acc: 'n' }), V(8, 'G#4', C), V(8, 'G#4', C), V(8, 'G4', C), V(8, 'A4', C), V(8, 'B4', C)]] },
    { voxes: [[V(8, 'F4', G), V(8, 'F#4', G), V(8, 'C#5', G), V(8, 'C5', G), V(8, 'B4', G), V(8, 'A4', G)]], x: { keyTo: 'G' } },
    { voxes: [[V(8, 'D5', G, { adds: [A('F5', G)] }), V(8, 'F#5', G), V(4, 'G5', G), V(4, null, G)]], x: { finalBar: true } },
  ], null, 3));
}

/* =====================================================================================================
   2 jp_acc_courtesy.musicxml（T14＋JP1 导入半；A3）
   ===================================================================================================== */
{
  const xml = [
    { a: ATTR(0, 4, 4), items: [n('C4', 'q'), n('D4', 'q'), n('F#4', 'q', { acc: SH }), n('G4', 'q')] },
    { items: [n('F4', 'q', { acc: NA }), n('E4', 'q'), n('D4', 'h')] },
    { items: [n('E4', 'q'), n('G4', 'q'), n('B4', 'q', { acc: NA }), n('C5', 'q')] },
    { items: [n('A4', 'q'), n('G#4', 'q', { acc: SH }), n('A4', 'q'), n('G4', 'q', { acc: NA })] },
    { items: [n('G4', 'q', { acc: NA, accA: CAUT }), n('F4', 'q'), n('E4', 'h')] },
    { a: KEYCH(1), items: [n('F5', 'q', { acc: NA }), n('E5', 'q'), n('D5', 'h')] },
    { items: [n('F#5', 'q', { acc: SH }), n('E5', 'q'), n('D5', 'h')] },
    { items: [n('C#5', 'q', { acc: SH }), n('D5', 'q'), n('C5', 'q', { acc: NA }), n('B4', 'q')] },
    { items: [n('C5', 'q', { acc: NA }), n('B4', 'q'), n('A4', 'h')] },
    { items: [n('G4', 'w')], R: FINAL },
  ];
  put(NOTA, 'jp_acc_courtesy.musicxml', onePart('jp_acc_courtesy', [
    'jp_acc_courtesy.musicxml（v70.8 T14＋JP1 导入半；A3，docs/spec-2026-12-v708.md §2.1.2、§4.1）',
    '源谱（4/4）印的变音：m1 F♯4；m2 F♮4（提示，上一小节同位置）；m3 B♮4（多余还原）；m4 G♯4、G♮4（必需还原）；m5 (♮)G4（cautionary＋括号）；',
    'm6 起 G 大调：F♮5（必需）；m7 F♯5 前的 ♯（提示，调内音）；m8 C♯5、C♮5（必需）；m9 C♮5（提示）。',
    '导入后切简谱：每个源谱印了的变音，简谱都要印出（按调内级数换算：G 调 F♯ 是 7 级，提示号印 ♮7）。',
    'v70.7：还原全存成空、提示 ♯ 丢，简谱 m4 G4 与 m8 C5 按 GB 读错；v70.8 期望见 README.md（acc n 与 accShow 逐音）。'
  ], xml));
}

/* =====================================================================================================
   3 st_acc_courtesy.musicxml（T14 导入；A3，含同谱表两声部 G6 只差括号的情形）
   ===================================================================================================== */
{
  const U = { stem: 'up' }, D2 = { v: 2, stem: 'down' };
  const xml = [
    { a: ATTR(0, 4, 4), items: [n('F#4', 'q', { acc: SH }), n('G4', 'q'), n('A4', 'q'), n('B4', 'q')] },
    { items: [n('F4', 'q', { acc: NA }), n('E4', 'q'), n('D4', 'q'), n('C4', 'q')] },
    { items: [n('F#5', 'q', { acc: SH }), n('E5', 'q'), n('F4', 'q', { acc: NA }), n('G4', 'q')] },
    { items: [n('B4', 'q', { acc: NA }), n('A4', 'q'), n('G4', 'h')] },
    { items: [n('B4', 'h'), n('C#5', 'h', { acc: SH, tie: 'start' })] },
    { items: [n('C#5', 'q', { tie: 'stop' }), n('C5', 'q', { acc: NA }), n('B4', 'h')] },
    { items: [n('G#4', 'q', { acc: SH }), n('A4', 'q'), n('G#4', 'q'), n('A4', 'q')] },
    { items: [n('G4', 'q', { acc: NA, accA: CAUT }), n('F4', 'q'), n('E4', 'h')] },
    { items: [n('E4', 'h'), n('G#4', 'h', { ch: 1, acc: SH }), n('A4', 'h')] },
    { items: [n('E4', 'h'), n('G4', 'h', { ch: 1, acc: NA }), n('A4', 'h')] },
    { a: KEYCH(1), items: [n('F5', 'q', { acc: NA }), n('E5', 'q'), n('D5', 'h')] },
    { items: [n('F#5', 'q', { acc: SH }), n('E5', 'q'), n('D5', 'h')] },
    { items: [n('C#5', 'h', Object.assign({ acc: SH }, U)), n('B4', 'h', U), backup(96), n('G4', 'q', D2), n('C#5', 'q', Object.assign({ acc: SH }, D2)), n('A4', 'h', D2)] },
    { items: [n('C#5', 'q', Object.assign({ acc: SH }, U)), n('D5', 'q', U), n('B4', 'h', U), backup(96), n('C#5', 'q', D2), n('B4', 'q', D2), n('G4', 'h', D2)] },
    { items: [n('G4', 'w')], R: FINAL },
  ];
  put(NOTA, 'st_acc_courtesy.musicxml', onePart('st_acc_courtesy', [
    'st_acc_courtesy.musicxml（v70.8 T14 导入；A3，docs/spec-2026-12-v708.md §2.1.2、§2.2、§4.1）',
    '源谱（4/4，高音谱表）印的变音：m1 F♯4；m2 F♮4（提示：上一小节同位置）；m3 F♯5、F♮4（提示：同小节另一八度）；m4 B♮4（多余还原）；',
    'm5 C♯5 连到 m6；m6 C♮5（提示：连音线之后）；m7 G♯4（第二个 G♯4 不印，对照：不应写 accShow）；m8 (♮)G4（cautionary＋括号）；',
    'm9 和音 E4+G♯4；m10 和音 E4+G4，G4 上提示 ♮（附加音）；m11 起 G 大调 F♮5（必需）；m12 F♯5 前提示 ♯（调内音）；',
    'm13 两声部：声部 1 C♯5（第 1 拍），声部 2 第 2 拍 C♯5 再印 ♯（引擎 v70.8 会印 (♯)，只差括号）；m14 两声部第 1 拍同度 C♯5，只声部 1 印 ♯。',
    '断言：导入后「源谱印的 ⊆ 引擎印的 ∪ accShow」（记号与括号一起比），显式还原落在调内音存 acc n。逐音期望见 README.md。'
  ], xml));
}

/* =====================================================================================================
   4 st_dyn_multi（T7 / N5 第二力度；D2 / D3 用 .musicxml，D4 / D5 用 .json；D6 的不合格终点在 ../v708/dyn_bad_to.json）
   ===================================================================================================== */
{
  const xml = [
    { a: ATTR(0, 4, 4), items: [dir([DYN('f')], { pl: 'below' }), dir([WED('crescendo')], { pl: 'below' }), n('C5', 'q'), n('D5', 'q'), n('E5', 'q'), dir([WED('stop')], { pl: 'below' }), n('F5', 'q')] },
    { items: [dir([WED('diminuendo')], { pl: 'below' }), dir([DYN('p')], { pl: 'below' }), n('F5', 'q'), n('E5', 'q'), n('D5', 'q'), dir([WED('stop')], { pl: 'below' }), n('C5', 'q')] },
    { items: [dir([DYN('mp')], { pl: 'below' }), dir([WI('dolce')], { pl: 'below' }), n('E4', 'h'), n('G4', 'h')] },
    { items: [dir([WI('espress.')], { pl: 'below' }), dir([DYN('pp')], { pl: 'below' }), n('A4', 'h'), n('B4', 'h')] },
    { items: [dir([DYN('mf')], { pl: 'below' }), dir([WI('cresc.'), '<dashes type="start" number="1"/>'], { pl: 'below' }), n('C5', 'q'), n('D5', 'q'), n('E5', 'q'), n('F5', 'q')] },
    { items: [n('G5', 'h'), dir(['<dashes type="stop" number="1"/>'], { pl: 'below' }), n('G5', 'h')] },
    { items: [dir([DYN('f')], { pl: 'below' }), dir([WI('rit.')], { pl: 'below' }), n('E5', 'h'), n('D5', 'h')] },
    { items: [dir([DYN('p')], { pl: 'below' }), n('C5', 'q'), n('D5', 'q'), dir([WED('crescendo')], { pl: 'below' }), n('E5', 'q'), n('F5', 'q'), dir([WED('stop')], { pl: 'below' })] },
    { items: [dir([DYN('sfz')], { pl: 'below' }), dir([WED('diminuendo')], { pl: 'below' }), n('C5', 'h'), n('B4', 'h'), dir([WED('stop')], { pl: 'below' })], R: FINAL },
  ];
  put(NOTA, 'st_dyn_multi.musicxml', onePart('st_dyn_multi', [
    'st_dyn_multi.musicxml（v70.8 T7 / N5；D2 / D3，docs/spec-2026-12-v708.md §2.3、§4.1、D-8、D-9）',
    '源谱每小节第 1 个音挂两个记号（都是两两组合，没有第三个）：m1 f＋渐强（先力度后发夹，渐强到 m1 第 3 拍）；m2 渐弱＋p（源谱先发夹后力度）；',
    'm3 mp＋dolce；m4 espress.＋pp（先文字后力度）；m5 mf＋cresc. 虚线（虚线止于 m6 第 1 个音）；m7 f＋rit.；m8 对照：p 单独、第 3 拍起渐强；',
    'm9 sfz＋渐弱（到第 2 个音）。v70.7 实测：发夹后移一个音（lossy.wedge 3：m1 m2 m9）、文字进 anno（lossy.tdyn 4：m3 m4 m5 m7），',
    'm5 的 cresc. 虚线没挂上另计 skip.other dashes 1；v70.8 期望：两个记号同列（力度在 dyn、另一类在 dyn2，发夹 / 虚线终点在 dyn2To），',
    'lossy.tdyn＝lossy.wedge＝0、dashes 不再计数。逐音见 README.md。'
  ], xml));
  const C = 'C';
  /* 已规整的合法数据（力度在 dyn；dyn2To 都合格）：画 / 播 / 导出往返（D4 / D5）与 C1 覆盖行；不合格的终点放 ../v708/dyn_bad_to.json（D6） */
  putJson(NOTA, 'st_dyn_multi.json', staffSong('st_dyn_multi（第二力度 / 表情）', C, [
    { voxes: [[V(4, 'C5', C, { dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 2 } }), V(4, 'D5', C), V(4, 'E5', C), V(4, 'F5', C)]] },
    { voxes: [[V(4, 'F5', C, { dyn: 'p', dyn2: '>', dyn2To: { mi: 1, ci: 2 } }), V(4, 'E5', C), V(4, 'D5', C), V(4, 'C5', C)]] },
    { voxes: [[V(2, 'E4', C, { dyn: 'mp', dyn2: 'dolce' }), V(2, 'G4', C)]] },
    { voxes: [[V(4, 'C5', C, { dyn: 'mf', dyn2: 'cresc.', dyn2To: { mi: 4, ci: 0 } }), V(4, 'D5', C), V(4, 'E5', C), V(4, 'F5', C)]] },
    { voxes: [[V(2, 'G5', C), V(2, 'G5', C)]] },
    { voxes: [[V(2, 'E5', C, { dyn: 'f', dyn2: 'rit.' }), V(2, 'D5', C)]] },
    { voxes: [[V(2, 'C5', C, { dyn: 'sfz', dyn2: '>', dyn2To: { mi: 6, ci: 1 } }), V(2, 'B4', C)]] },
    { voxes: [[V(1, 'C5', C, { dyn: 'pp' })]], x: { finalBar: true } },
  ]));
}

/* =====================================================================================================
   5 st_artic_combo（T8 组合演奏法；R3 用 .musicxml，R2 / R4 / R5 用 .json）
   ===================================================================================================== */
{
  const ART = (...xs) => '<articulations>' + xs.join('') + '</articulations>';
  const ar = (t, pl) => '<' + t + ' placement="' + pl + '"' + (t === 'strong-accent' ? ' type="' + (pl === 'below' ? 'down' : 'up') + '"' : '') + '/>';
  const up = (p, ...ts) => n(p, 'q', { stem: 'up', nt: ART(...ts.map(t => ar(t, 'below'))) });
  const dn = (p, ...ts) => n(p, 'q', { stem: 'down', nt: ART(...ts.map(t => ar(t, 'above'))) });
  const xml = [
    { a: ATTR(0, 4, 4), items: [up('E4', 'staccato', 'accent'), up('F4', 'tenuto', 'accent'), up('G4', 'staccato', 'strong-accent'), up('A4', 'tenuto', 'strong-accent')] },
    { items: [dn('D5', 'staccato', 'accent'), dn('E5', 'tenuto', 'accent'), dn('F5', 'staccato', 'strong-accent'), dn('G5', 'tenuto', 'strong-accent')] },
    { items: [up('E4', 'detached-legato'), dn('D5', 'detached-legato'), up('F4', 'tenuto', 'staccato'), dn('G5', 'staccatissimo', 'accent')] },
    { items: [up('E4', 'staccatissimo', 'strong-accent'), dn('A5', 'staccatissimo', 'strong-accent'), up('F4', 'accent', 'strong-accent'), dn('C5', 'staccato', 'staccatissimo')] },
    { items: [up('F4', 'strong-accent'), up('E4', 'accent'), up('G4', 'tenuto'), dn('D5', 'strong-accent')], R: FINAL },
  ];
  put(NOTA, 'st_artic_combo.musicxml', onePart('st_artic_combo', [
    'st_artic_combo.musicxml（v70.8 T8 组合演奏法；R3 与导入，docs/spec-2026-12-v708.md §2.5、§4.1、D-10、D-32）',
    '源谱：m1 符干朝上（记号在下）跳音＋重音 / 保持音＋重音 / 跳音＋顿强 / 保持音＋顿强；m2 同四种、符干朝下（记号在上）；',
    'm3 detached-legato（下 / 上）、保持音＋跳音两个元素、短跳音＋重音；m4 短跳音＋顿强（下 / 上）、同组两个：重音＋顿强、跳音＋短跳音；',
    'm5 单个：顿强（下方）、重音（下方）、保持音（下方）、顿强（上方）。',
    'v70.7 实测：每列只收一个（按 ARTIC_PRI），其余计数，skip.other 16＝accent 5、strong-accent 7、tenuto 1、staccato 1、detached-legato 2；',
    'v70.8 期望：另一组的进 artic2，detached-legato 拆成 tenuto＋stacc 不计数，只剩 m4 两个同组的第二个计数（strong-accent 1、staccato 1）。'
  ], xml));
  const C = 'C';
  const AR = (p, a1, a2) => V(4, p, C, a2 ? { artic: a1, artic2: a2 } : { artic: a1 });
  putJson(NOTA, 'st_artic_combo.json', staffSong('st_artic_combo（组合演奏法）', C, [
    { voxes: [[AR('E4', 'tenuto', 'stacc'), AR('F4', 'stacc', 'accent'), AR('G4', 'stacc', 'marcato'), AR('A4', 'tenuto', 'accent')]] },
    { voxes: [[AR('D5', 'tenuto', 'stacc'), AR('E5', 'stacc', 'accent'), AR('F5', 'stacc', 'marcato'), AR('G5', 'tenuto', 'accent')]] },
    { voxes: [[AR('E4', 'tenuto', 'marcato'), AR('F4', 'staccatissimo', 'accent'), AR('G4', 'staccatissimo', 'marcato'), AR('A4', 'accent')]] },
    { voxes: [[AR('D5', 'tenuto', 'marcato'), AR('E5', 'staccatissimo', 'accent'), AR('F5', 'staccatissimo', 'marcato'), AR('G5', 'marcato')]] },
    { voxes: [[AR('F4', 'marcato'), AR('G4', 'tenuto'), AR('D5', 'accent', 'stacc'), AR('E4', 'marcato', 'tenuto')]], x: { finalBar: true } },
  ]));
}

/* =====================================================================================================
   6 st_volta_multi.musicxml / jp_volta_multi.json（F3 房号 / 反复次数 / 导航文字；V2 / V2b / V3 / V5 / V7）
   ===================================================================================================== */
{
  const FWD = '<bar-style>heavy-light</bar-style><repeat direction="forward"/>';
  const BWD = (num, times) => '<bar-style>light-heavy</bar-style>' + (num ? '<ending number="' + num + '" type="stop"/>' : '') + '<repeat direction="backward"' + (times ? ' times="' + times + '"' : '') + '/>';
  const EN = (num, txt) => '<ending number="' + num + '" type="start">' + txt + '</ending>';
  const xml = [
    { L: FWD, a: ATTR(0, 4, 4), items: [n('C5', 'h'), n('E5', 'h')] },
    { items: [n('D5', 'h'), n('F5', 'h')] },
    { L: EN('1, 2', '1, 2.'), items: [n('E5', 'h'), n('G5', 'h')], R: BWD('1, 2') },
    { L: EN('3', '3.'), items: [n('C5', 'w')], R: '<ending number="3" type="discontinue"/>' },
    { L: FWD, items: [n('G4', 'h'), n('A4', 'h')] },
    { L: EN('1', '1.'), items: [n('B4', 'h'), n('G4', 'h')], R: BWD('1') },
    { L: EN('2', '2.'), items: [n('C5', 'h'), n('A4', 'h')], R: BWD('2') },
    { L: EN('3', '3.'), items: [n('D5', 'w')], R: '<ending number="3" type="discontinue"/>' },
    { L: FWD, items: [n('E5', 'h'), n('D5', 'h')] },
    { items: [n('C5', 'w')], R: BWD(null, 3) },
    { items: [dir(['<segno/>'], { pl: 'above', sound: 'segno="segno"' }), n('F5', 'h'), n('E5', 'h')] },
    { items: [n('D5', 'h'), n('C5', 'h'), dir([WN('To Coda')], { pl: 'above', sound: 'tocoda="coda"' })] },
    { items: [n('B4', 'w'), dir([WN('D.S. al Coda')], { pl: 'below', sound: 'dalsegno="segno"' })], R: '<bar-style>light-light</bar-style>' },
    { items: [dir(['<coda/>'], { pl: 'above', sound: 'coda="coda"' }), n('C5', 'h'), n('D5', 'h')] },
    { items: [n('C5', 'w')], R: FINAL },
  ];
  put(NOTA, 'st_volta_multi.musicxml', onePart('st_volta_multi', [
    'st_volta_multi.musicxml（v70.8 F3；V2 / V2b / V3 / V5 / V7 与导入，docs/spec-2026-12-v708.md §2.6、§4.1、D-12、D-13、D-14）',
    '段 A m1–m4：反复，m3 房子「1, 2.」（收钩＋反复线），m4 房子「3.」（开口）；段 B m5–m8：m6「1.」、m7「2.」各带反复线（相邻收钩），m8「3.」开口；',
    '段 C m9–m10：无房子反复，times="3"（印 ×3、奏 3 遍）；段 D m11 𝄋，m12 To Coda，m13 D.S. al Coda（非默认文字），m14 ⊕，m15 终止线。',
    'v70.7：「1, 2」与「3」计「房子编号」、按首个数字落 1 / 2 房，times 不读（奏 2 遍）；导航文字回到默认 D.S.。',
    'v70.8 期望：m3 voltaNo [1,2] volta 1，m4 voltaNo [3] volta 2，m6 volta 1，m7 volta 2，m8 voltaNo [3] volta 2，m10 rptN 3，m13 navTxt「D.S. al Coda」；',
    '播放顺序（0 起小节号）与 v70.7 实测见 README.md。注意段 B：第 1、2 房只写回落值 volta，D-13「旧 volta 1→[1..T−1]、2→[T]」在同段有 voltaNo 时不能照搬。'
  ], xml));
  const C = 'C';
  putJson(NOTA, 'jp_volta_multi.json', jpSong('jp_volta_multi（简谱房号 / 反复次数）', C, [
    { voxes: [[V(4, 'C4', C), V(4, 'D4', C), V(4, 'E4', C), V(4, 'C4', C)]], x: { repeatStart: true } },
    { voxes: [[V(4, 'E4', C), V(4, 'F4', C), V(2, 'G4', C)]] },
    { voxes: [[V(4, 'G4', C), V(4, 'A4', C), V(2, 'G4', C)]], x: { repeatEnd: true, volta: 1, voltaNo: [1, 2] } },
    { voxes: [[V(2, 'E4', C), V(2, 'C4', C)]], x: { volta: 2, voltaNo: [3], fine: true } },
    { voxes: [[V(4, 'G4', C), V(4, 'E4', C), V(2, 'C4', C)]], x: { repeatStart: true } },
    { voxes: [[V(2, 'D4', C), V(2, 'G4', C)]], x: { repeatEnd: true, volta: 1 } },
    { voxes: [[V(2, 'E4', C), V(2, 'A4', C)]], x: { repeatEnd: true, volta: 2 } },
    { voxes: [[V(1, 'C5', C)]], x: { volta: 2, voltaNo: [3] } },
    { voxes: [[V(4, 'C5', C), V(4, 'B4', C), V(4, 'A4', C), V(4, 'G4', C)]], x: { repeatStart: true } },
    { voxes: [[V(2, 'F4', C), V(2, 'E4', C)]], x: { repeatEnd: true, rptN: 3 } },
    { voxes: [[V(1, 'D4', C)]], x: { dc: true, navTxt: 'D.C. al Fine' } },
  ]));
}

/* =====================================================================================================
   7 jp_staccato.json（JP2；S1：简谱跳音不再是圆点，与八度点纵距 ≥4px）
   ===================================================================================================== */
{
  const C = 'C';
  putJson(NOTA, 'jp_staccato.json', jpSong('jp_staccato（简谱跳音）', C, [
    { voxes: [[V(4, 'D5', C), V(4, 'D4', C, { artic: 'stacc' }), V(4, 'D5', C, { artic: 'stacc' }), V(4, 'D6', C, { artic: 'stacc' })]] },
    { voxes: [[V(4, 'G4', C, { artic: 'staccatissimo' }), V(4, 'G5', C, { artic: 'staccatissimo' }), V(4, 'E3', C, { artic: 'stacc' }), V(4, null, C)]] },
    { voxes: [['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'].map(p => V(8, p, C, { artic: 'stacc' }))] },
    { voxes: [[V(4, 'G7', C, { artic: 'stacc' }), V(4, 'F#4', C, { artic: 'stacc' }), V(4, 'C4', C, { artic: 'stacc', adds: [A('E4', C), A('G4', C)] }), V(4, 'A2', C, { artic: 'stacc' })]], x: { finalBar: true } },
  ]));
}

/* =====================================================================================================
   8 tb_staff_tuplet.json / tb_fermata.json（TB1 联排五线谱连音与延长号；E1）
   ===================================================================================================== */
{
  const six = (n0, x) => n0.map(([s, f]) => TC(16, [N6(s, f)], x));
  putJson(NOTA, 'tb_staff_tuplet.json', soloSong('tb_staff_tuplet（联排五线谱连音）', [
    { tabs: [[TT(8, [N6(1, 0)]), TT(8, [N6(1, 1)]), TT(8, [N6(1, 3)]), TC(4, [N6(2, 1)]),
      TT(8, [N6(1, 0), N6(2, 1)]), TT(8, [N6(1, 1), N6(2, 3)]), TT(8, [N6(1, 3), N6(2, 5)]), TC(4, [N6(3, 2)])]] },
    { tabs: [[TT(4, [N6(1, 5)]), TT(4, [N6(1, 7)]), TT(4, [N6(1, 8)]),
      ...six([[1, 0], [2, 1], [1, 0], [2, 3], [1, 0], [2, 1]], { tup: 6 }), TC(4, [N6(3, 0)])]] },
    { tabs: [[TT(16, [N6(2, 1)]), TT(16, [N6(2, 3)]), TT(16, [N6(2, 1)]), TT(16, [N6(2, 0)]), TT(16, [N6(2, 1)]), TT(16, [N6(2, 3)]),
      ...six([[1, 0], [1, 1], [1, 3], [1, 1], [1, 0]], { tup: 5 }), TT(8, [N6(1, 12)]), TT(8, [N6(1, 15)]), TT(8, [N6(1, 17)]), TC(4, [N6(1, 12)])]] },
    { tabs: [[TT(8, [N6(3, 2)]), TT(8, []), TT(8, [N6(3, 4)]), TC(2, [N6(4, 2)]), TC(4, [N6(5, 3)])]], x: { finalBar: true } },
  ]));
  const AM = () => [N6(5, 0), N6(4, 2), N6(3, 2), N6(2, 1), N6(1, 0)];
  putJson(NOTA, 'tb_fermata.json', soloSong('tb_fermata（联排五线谱延长号）', [
    { tabs: [[TC(4, [N6(1, 0)], { ferm: true }), TC(4, [N6(2, 1)]), TC(4, AM(), { chord: 'Am', ferm: true }), TC(4, [N6(1, 0)])]] },
    { tabs: [[TC(2, [N6(1, 12)], { ferm: true }), TC(4, [], { ferm: true }), TC(4, [N6(1, 3)], { ferm: true })]] },
    { tabs: [[TT(8, [N6(2, 1)]), TT(8, [N6(2, 3)]), TT(8, [N6(2, 5)], { ferm: true }), TC(4, [N6(1, 0)]), TC(2, [N6(6, 0), N6(1, 0)], { ferm: true })]], x: { finalBar: true } },
  ]));
}

/* =====================================================================================================
   9 tb_alltech.json（重造：全技法 fixture，「每小节一项」；独奏谱＝TAB＋联排五线谱）
   小节号与复核报告一致：M2 两音推弦 8→9 品、M5 点弦 tk {4,1,1}、M6 扫弦 / 琶音 / 切音、M7 三连音、M8 延长号、M9 倚音 tks＋纯连音线 tk（1 弦空弦＝MIDI 64）
   ===================================================================================================== */
{
  const CC = () => [N6(5, 3), N6(4, 2), N6(3, 0), N6(2, 1), N6(1, 0)];
  putJson(NOTA, 'tb_alltech.json', soloSong('tb_alltech（全技法）', [
    { tabs: [[TC(8, [N6(3, 2, { tech: 'h', tk: { mi: 0, ci: 1, si: 3 } })], { chord: 'Am' }), TC(8, [N6(3, 4)]), TC(8, [N6(3, 4, { tech: 'p', tk: { mi: 0, ci: 3, si: 3 } })]), TC(8, [N6(3, 2)]),
      TC(8, [N6(1, 5, { tech: 'sl', tk: { mi: 0, ci: 5, si: 1 } })]), TC(8, [N6(1, 7)]), TC(8, [N6(1, 7)]), TC(8, [N6(1, 5)])]] },
    { tabs: [[TC(8, [N6(2, 8, { tech: 'b', tk: { mi: 1, ci: 1, si: 2 } })]), TC(8, [N6(2, 9)]), TC(4, [N6(3, 7, { tech: 'b', bAmt: 'full' })]),
      TC(4, [N6(3, 7, { tech: 'b', bAmt: '1/2' })]), TC(4, [N6(2, 10, { tech: 'bd', bAmt: 'full' })])]] },
    { tabs: [[TC(8, [N6(6, 0, { tech: 'pm', tk: { mi: 2, ci: 1, si: 6 } })]), TC(8, [N6(6, 0)]), TC(8, [N6(5, 2, { tech: 'lr', tk: { mi: 2, ci: 3, si: 4 } })]), TC(8, [N6(4, 2)]),
      TC(2, [N6(1, 5, { tech: 'v' })])]] },
    { tabs: [[TC(4, [N6(6, 7, { tech: 'hm' })]), TC(4, [N6(5, 5, { tech: 'hm' })]), TC(4, [N6(3, 5, { tech: 'hm', hmT: 'A' })]), TC(4, [N6(1, 12, { tech: 'hm' })])]] },
    { tabs: [[TC(8, [N6(1, 12, { tech: 'tp', tk: { mi: 4, ci: 1, si: 1 } })]), TC(8, [N6(1, 5, { tech: 'h', tk: { mi: 4, ci: 2, si: 1 } })]), TC(8, [N6(1, 8)]),
      TC(8, [N6(1, 12, { tech: 'tp', tk: { mi: 4, ci: 4, si: 1 } })]), TC(8, [N6(1, 5, { tech: 'h', tk: { mi: 4, ci: 5, si: 1 } })]), TC(8, [N6(1, 8)]), TC(4, [N6(1, 5)])]] },
    { tabs: [[TC(8, CC(), { chord: 'C', strum: 'd' }), TC(8, CC(), { strum: 'u' }), TC(8, CC(), { strum: 'd', mute: true }), TC(8, CC(), { strum: 'u' }),
      TC(4, CC(), { strum: 'arp' }), TC(4, CC(), { strum: 'arpd' })]] },
    { tabs: [[TT(8, [N6(3, 0)]), TT(8, [N6(3, 2)]), TT(8, [N6(3, 4)]), TT(8, [N6(2, 1)]), TT(8, [N6(2, 3)]), TT(8, [N6(2, 5)]),
      TT(4, [N6(1, 5)]), TT(4, [N6(1, 7)]), TT(4, [N6(1, 8)])]] },
    { tabs: [[TC(4, [N6(1, 0)]), TC(4, [N6(2, 1)]), TC(2, [N6(1, 3)], { ferm: true })]] },
    { tabs: [[TC(4, [N6(3, 4)], { grace: { notes: [{ s: 3, f: 2 }], dur: 16, tks: ['h'] } }), TC(2, [N6(1, 0, { tk: { mi: 8, ci: 2, si: 1 } })]), TC(4, [N6(1, 0)])]] },
    { tabs: [[TC(8, [N6(1, 5, { tech: 'su' })]), TC(8, [N6(1, 7, { tech: 'ou' })]), TC(8, [N6(2, 5, { tech: 'sd' })]), TC(8, [N6(2, 3, { tech: 'od' })]),
      TC(4, [N6(5, 0, { x: true }), N6(4, 0, { x: true })]), TC(4, [N6(6, 0), N6(4, 2)], { slap: true })]], x: { finalBar: true } },
  ]));
}

/* =====================================================================================================
   10 tb_preset_fix.json / tb_preset_fix_duet.json（重造：TB11 示例谱修正数据；规格 §2.11、§6.1 P-3）
   presetTech / presetDuet 两个函数逐字抄自 index.html @323b1c8（v70.7），再按修法改数据；改前的结果须与 PRESETS[2] / PRESETS[3].make() 逐项相同
   ===================================================================================================== */
function presetTech(){
  /* 指弹技法示例：滑弦/击弦/勾弦 + 高把位和弦（Cmaj7/Am7 等） */
  const T=(notes,chord,dur,dot)=>({dur:dur||8,dotted:!!dot,chord:chord||'',
    notes:notes.map(([s,f,tech,tk])=>({s,f,tech:tech||'',tk:tk||undefined})),strum:''});
  const V=(deg,ly,dur,oct)=>({dur:dur||4,dotted:false,deg,acc:'',oct:oct||0,lyrics:ly?[ly]:[],tie:false});
  const M=(tab,vox,ext)=>Object.assign({tabs:[tab],voxes:[vox],repeatStart:false,repeatEnd:false},ext||{});
  const r4=()=>[V(0),V(0),V(0),V(0)];
  return {v:3, title:'指弹技法示例', singer:'', lyricist:'', composer:'',
    maker:'谱友圈', key:'C', beats:4, unit:4, tempo:84, capo:0, customChords:{},
    tabVoices:['吉他1'], voxVoices:['旋律1'], lyricLines:1,
    measures:[
      /* 击弦 h：3弦0→2 ；勾弦 p：2弦3→1 ；滑弦 sl：1弦5→7 */
      M([ T([[5,3,'',null]],'Cmaj7',8), T([[3,0,'h',{mi:0,ci:2,si:3}]],'',8),
          T([[3,2,'',null]],'',8), T([[2,3,'p',{mi:0,ci:4,si:2}]],'',8),
          T([[2,1,'',null]],'',8), T([[1,5,'sl',{mi:0,ci:6,si:1}]],'',8),
          T([[1,7,'',null]],'',8), T([[1,7,'',null]],'',8) ], r4()),
      M([ T([[5,0,'']],'Am7',4), T([[3,2,'']],'',8), T([[2,1,'']],'',8),
          T([[1,0,'b',{mi:1,ci:4,si:1}]],'',8), T([[1,0,'']],'',8),
          T([[2,1,'v']],'',4) ], r4()),
      M([ T([[6,3,'']],'G',8), T([[3,0,'h',{mi:2,ci:2,si:3}]],'',8),
          T([[3,0,'']],'',8), T([[2,0,'']],'',8),
          T([[1,3,'sl',{mi:2,ci:5,si:1}]],'',4), T([[1,5,'']],'',4) ], r4()),
      M([ T([[4,3,'']],'F',4), T([[3,2,'']],'',4), T([[2,1,'']],'',4), T([[1,1,'']],'',4) ], r4(), {repeatEnd:true})
    ]};
}
function presetDuet(){
  /* 双吉他声部 + 两段歌词：展示多声部与多段词 */
  const V=(deg,ly1,ly2,dur)=>({dur:dur||4,dotted:false,deg,acc:'',oct:0,lyrics:[ly1||'',ly2||''],tie:false});
  const sh={C:'x32010',G:'320003',Am:'x02210',F:'133211'};
  const sounded=s=>{const r=[];[...s].forEach((c,i)=>{if(c!=='x')r.push({s:6-i,f:parseInt(c,36)})});return r;};
  const arp=(chord)=>{const N=sounded(sh[chord]);const bass=N.reduce((a,b)=>b.s>a.s?b:a,N[0]);
    const pick=s=>{const n=N.find(x=>x.s===s)||bass;return {s:n.s,f:n.f};};
    const c=[{dur:8,dotted:false,chord:'',notes:[{s:bass.s,f:bass.f}],strum:''},
      {dur:8,dotted:false,chord:'',notes:[pick(3)],strum:''},
      {dur:8,dotted:false,chord:'',notes:[pick(2)],strum:''},
      {dur:8,dotted:false,chord:'',notes:[pick(1)],strum:''},
      {dur:8,dotted:false,chord:'',notes:[pick(2)],strum:''},
      {dur:8,dotted:false,chord:'',notes:[pick(3)],strum:''},
      {dur:8,dotted:false,chord:'',notes:[{s:bass.s,f:bass.f}],strum:''},
      {dur:8,dotted:false,chord:'',notes:[pick(3)],strum:''}];
    c[0].chord=chord; return c;};
  const strum2=(chord)=>{const N=sounded(sh[chord]);
    const col=(s,d)=>({dur:d,dotted:false,chord:'',notes:N.map(n=>({...n})),strum:s});
    const c=[col('d',4),col('d',8),col('u',8),col('d',4),col('d',8),col('u',8)];c[0].chord=chord;return c;};
  const M=(chord,vox)=>({tabs:[arp(chord),strum2(chord)],voxes:[vox],repeatStart:false,repeatEnd:false});
  return {v:3, title:'两只老虎（双声部）', singer:'', lyricist:'', composer:'法国儿歌',
    maker:'谱友圈', key:'C', beats:4, unit:4, tempo:108, capo:0, customChords:{},
    tabVoices:['指弹','扫弦'], voxVoices:['旋律1'], lyricLines:2,
    measures:[
      M('C',[V(1,'两','跑'),V(2,'只','得'),V(3,'老','快'),V(1,'虎','跑')]),
      M('C',[V(1,'两','得'),V(2,'只','快'),V(3,'老','一'),V(1,'虎','只')]),
      M('F',[V(3,'跑','没'),V(4,'得','有'),V(5,'快','眼',2)]),
      M('G',[V(3,'跑','睛'),V(4,'得','一'),V(5,'快','只',2)])
    ]};
}
{
  /* TB11 ①：M2 推弦 1 弦 0→0 → 2 弦 3→5 品全音推（tk 指 si:2，终点列 [2,5]）；M3 击弦 3 弦 0→0 → 终点列改 [3,2]（3 弦 0→2） */
  const t = cl(presetTech());
  const m2 = t.measures[1].tabs[0], m3 = t.measures[2].tabs[0];
  m2[3].notes[0] = { s: 2, f: 3, tech: 'b', tk: { mi: 1, ci: 4, si: 2 } };
  m2[4].notes[0] = { s: 2, f: 5, tech: '' };
  m3[2].notes[0] = { s: 3, f: 2, tech: '' };
  putJson(NOTA, 'tb_preset_fix.json', t);
  /* TB11 ② / P-3：第二行词改法文原词（公有领域），按音节对位 1 2 3 1 | 1 2 3 1 | 3 4 5- | 3 4 5-；
     西文连字符走 col.syl（v69.8，位 1＝与本段下一音节同属一个词），按法文正字法 Dor-mez-vous 三段相连 */
  const d = cl(presetDuet());
  const L2 = [['Frè', 're', 'Jac', 'ques'], ['Frè', 're', 'Jac', 'ques'], ['Dor', 'mez', 'vous?'], ['Dor', 'mez', 'vous?']];
  const HY = { 'Frè': 1, 'Jac': 1, 'Dor': 1, 'mez': 1 };
  d.measures.forEach((m, mi) => m.voxes[0].forEach((c, ci) => { const w = L2[mi][ci]; c.lyrics[1] = w; if (HY[w]) c.syl = [0, 1]; }));
  putJson(NOTA, 'tb_preset_fix_duet.json', d);
}

/* =====================================================================================================
   11 tb_ms_gtr.musicxml（重造：第三方式「五线谱（G 谱号下加 8）＋TAB」同一 part 两谱表的吉他谱；TB7 导入侧，v70.9）
   ===================================================================================================== */
{
  const TUN = [64, 59, 55, 50, 45, 40], NM = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const pOf = (s, f) => { const m = TUN[s - 1] + f; return NM[m % 12] + (Math.floor(m / 12) - 1); };
  /* 一个音在两个谱表各写一遍：五线谱（staff 1 voice 1）与 TAB（staff 2 voice 5，technical string / fret） */
  const S1 = (s, f, t, x) => nx(Object.assign({ p: pOf(s, f), t, v: 1, st: 1 }, x || {}));
  const S2 = (s, f, t, x) => { x = Object.assign({}, x || {}); const tech = x.tech || ''; delete x.tech;
    return nx(Object.assign({ p: pOf(s, f), t, v: 5, st: 2 }, x, { nt: (x.nt || '') + '<technical>' + tech + '<string>' + s + '</string><fret>' + f + '</fret></technical>' })); };
  const both = (list) => { const a = [], b = []; let tot = 0;
    list.forEach(e => { if (e.dir) { a.push(e.dir); return; } a.push(S1(e.s, e.f, e.t, e.x1)); b.push(S2(e.s, e.f, e.t, e.x2));
      if (!(e.x1 && e.x1.ch)) tot += TY[e.t][1]; });
    return a.concat([backup(tot)], b); };
  const TAB_ATTR = ATTR(0, 4, 4, '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>'
    + '<clef number="2"><sign>TAB</sign><line>5</line></clef><staff-details number="2"><staff-lines>6</staff-lines>'
    + [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]].map(([s, o], i) => '<staff-tuning line="' + (i + 1) + '"><tuning-step>' + s + '</tuning-step><tuning-octave>' + o + '</tuning-octave></staff-tuning>').join('')
    + '</staff-details>');
  const E = (s, f, t, x1, x2) => ({ s, f, t, x1, x2 });
  const chordOf = (sf, t, x1, x2) => sf.map(([s, f], i) => E(s, f, t, Object.assign({}, x1 || {}, i ? { ch: 1 } : {}), Object.assign({}, x2 || {}, i ? { ch: 1 } : {})));
  const ARP = { nt: '<arpeggiate direction="up"/>' };
  const xml = [
    { a: TAB_ATTR, items: both([{ dir: dir([WN('P.M.'), '<dashes type="start" number="1"/>'], { pl: 'below', st: 1 }) },
      E(6, 0, 'e'), E(6, 0, 'e'), E(6, 0, 'e'), E(6, 0, 'e'), { dir: dir(['<dashes type="stop" number="1"/>'], { pl: 'below', st: 1 }) }, E(6, 3, 'q'), E(5, 0, 'q')]) },
    { items: both([E(3, 0, 'e', { nt: '<slur type="start" number="1"/>' }, { tech: '<hammer-on number="1" type="start">H</hammer-on>' }),
      E(3, 2, 'e', {}, { tech: '<hammer-on number="1" type="stop"/><pull-off number="1" type="start">P</pull-off>' }),
      E(3, 0, 'q', { nt: '<slur type="stop" number="1"/>' }, { tech: '<pull-off number="1" type="stop"/>' }),
      E(1, 5, 'h', { nt: '<ornaments><wavy-line type="start" number="1"/><wavy-line type="stop" number="1"/></ornaments>' }, { nt: '<ornaments><wavy-line type="start" number="1"/><wavy-line type="stop" number="1"/></ornaments>' })]) },
    { items: both([...chordOf([[5, 3], [4, 2], [3, 0], [2, 1], [1, 0]], 'h', ARP, ARP),
      { dir: dir([WN('let ring'), '<dashes type="start" number="2"/>'], { pl: 'below', st: 1 }) }, E(5, 3, 'e'), E(3, 0, 'e'), E(2, 1, 'e'), E(1, 0, 'e'),
      { dir: dir(['<dashes type="stop" number="2"/>'], { pl: 'below', st: 1 }) }]) },
    { items: both([E(1, 5, 'e', { nt: '<slide line-type="solid" number="1" type="start"/>' }, { nt: '<slide line-type="solid" number="1" type="start"/>' }),
      E(1, 7, 'e', { nt: '<slide line-type="solid" number="1" type="stop"/>' }, { nt: '<slide line-type="solid" number="1" type="stop"/>' }),
      E(2, 7, 'q', {}, { tech: '<bend><bend-alter>2</bend-alter></bend>' }),
      E(1, 12, 'h', { nt: '<technical><harmonic><natural/></harmonic></technical>' }, { tech: '<harmonic><natural/></harmonic>' })]) },
    { items: both(chordOf([[6, 0], [5, 2], [4, 2], [3, 0], [2, 0], [1, 0]], 'w', { nt: '<fermata type="upright"/>' }, { nt: '<fermata type="upright"/>' })), R: FINAL },
  ];
  put(NOTA, 'tb_ms_gtr.musicxml', onePart('tb_ms_gtr', [
    'tb_ms_gtr.musicxml（v70.8 第 0 步重造；原 audit704/tab/ms/ms_gtr.musicxml：自制的第三方式吉他谱，TB7，docs/review-2026-11-jp-tab-audit.md §3）',
    '同一个 part 两个谱表：谱表 1＝G 谱号下加 8（声部 1），谱表 2＝TAB（声部 5，标准定弦，每个音带 string / fret），两谱表逐音同一段音乐，music21 读两谱表都满小节。',
    'm1 words「P.M.」＋虚线（4 个 E2 八分）；m2 击弦 / 勾弦（G3 A3 G3，圆滑线＋hammer-on / pull-off）＋揉弦 wavy-line（A4 二分）；',
    'm3 琶音 arpeggiate 的 C 和弦＋words「let ring」虚线；m4 滑音 slide、推弦 bend-alter 2、自然泛音 12 品；m5 Em 全音符和弦带延长号、终止线。',
    'v70.7 实测：按钢琴拆成「Guitar·右手」五线谱声部与「Guitar·左手」六线谱轨，不设 tabStaff；skip.other 11（arpeggiate 5、琶音 1、wavy-line 2、dashes 2、harmonic 1），',
    '和弦超出 3 个附加音的 3 个音计 skip.notes；首小节 words「P.M.」被读成速度术语 tempoTerm，「let ring」进 anno（TB7）。',
    'v70.9 期望（TB7 导入侧）：只建一条 TAB 轨并设 tabStaff，五线谱侧独有记号并入 TAB 列（wavy-line→v，P.M.→pm，let ring→lr，arpeggiate→扫弦），并不进的计数点名。'
  ], xml, 'Guitar'));
}

/* =====================================================================================================
   12 fn_audit_func.json / fn_audit_chord.json（重造：原 audit704/func/presets_func.js 的 makeFuncAudit / makeChordAudit）
   ===================================================================================================== */
function makeFuncAudit() {
  const C = 'C';
  /* 每小节两个二分音符、各挂一个和弦；旋律取和弦音 */
  const P = [
    ['C', 'E4', 'Am', 'C5'], ['Dm7', 'F4', 'G7', 'B4'], ['Em', 'G4', 'A7', 'C#5'], ['Dm', 'A4', 'D7', 'F#4'],
    ['F', 'A4', 'Fm', 'Ab4'], ['C/E', 'G4', 'Eb', 'G4'], ['Ab', 'C5', 'Bb', 'D5'], ['Db', 'F4', 'Gb7', 'Bb4'],
    ['Db7', 'Ab4', 'C', 'G4'], ['E7', 'G#4', 'B7', 'D#5'], ['F#dim7', 'A4', 'G#dim7', 'B4'], ['F#m7b5', 'C5', 'Bdim', 'D5'],
    ['G/B', 'D5', 'Am/G', 'C5'], ['D/F#', 'A4', 'G', 'B4'], ['E7/G#', 'B4', 'E7/Ab', 'B4'], ['Abmaj7', 'G4', 'Bb7', 'F4'],
    ['Fm/Ab', 'C5', 'C', 'C5'],
  ];
  return song({ title: 'fn_audit_func（功能谱级数审计）', key: C, func: true, voxVoices: ['旋律1'],
    measures: P.map(([c1, p1, c2, p2], i) => ({ voxes: [[V(2, p1, C, { chord: c1 }), V(2, p2, C, { chord: c2 })]], x: i === P.length - 1 ? { finalBar: true } : null })) });
}
function makeChordAudit() {
  /* 纯和弦谱：每拍一列（休止列＋和弦名），4/4 · 3/4 · 6/8；房子、反复、𝄋 / ⊕、排练号、转调 */
  const CO = (beats, unit, chs) => Array.from({ length: beats }, (_, i) => ({ dur: unit, dotted: false, deg: 0, acc: '', oct: 0, lyrics: [], tie: false, chord: chs[i] || '' }));
  const M = (beats, unit, chs, x) => ({ voxes: [CO(beats, unit, chs)], x: Object.assign(beats === 4 && unit === 4 ? {} : { beats, unit }, x || {}) });
  const s = song({ title: 'fn_audit_chord（纯和弦谱审计）', key: 'C', func: true, voxVoices: ['旋律1'], top: { chordOnly: true, funcNames: true }, measures: [
    M(4, 4, ['C'], { repeatStart: true, label: 'A' }),
    M(4, 4, ['G/B']),
    M(4, 4, ['Am7', '', 'F', '']),
    M(4, 4, ['G7'], { volta: 1, repeatEnd: true }),
    M(4, 4, ['G7sus4', '', 'G7', ''], { volta: 2 }),
    M(3, 4, ['Dm7'], { label: 'B', segno: true }),
    M(3, 4, ['G7']),
    M(3, 4, ['Cmaj7', '', 'A7']),
    M(6, 8, ['G', '', '', 'D/F#', '', ''], { keyTo: 'G', label: 'C' }),
    M(6, 8, ['Em', '', '', 'C', '', '']),
    M(6, 8, ['D7'], { coda: true }),
    M(6, 8, ['G', '', '', 'D7', '', ''], { ds: true }),
    M(4, 4, ['C'], { coda: true, keyTo: 'C' }),
    M(4, 4, ['G7', '', 'C', ''], { finalBar: true }),
  ] });
  return s;
}
putJson(NOTA, 'fn_audit_func.json', makeFuncAudit());
putJson(NOTA, 'fn_audit_chord.json', makeChordAudit());

/* =====================================================================================================
   v708/ 套件小样（不对应 notation-coverage 某一行）：A2 R1 几何、G1 括号提示、L1 力度上下、N1 / N2 清洗与孤儿、V3b / V4b / V6、第三个记号
   ===================================================================================================== */
{
  const C = 'C', G = 'G';
  /* ---- A2 / R1（accCour）：expect 每项 {mi, ci, add?, staff, jp}：staff＝五线谱该音前印的记号，jp＝删掉 voxNotations（简谱）后印的；null＝不印 ---- */
  const S = (id, key, meas, top) => staffSong(id, key, meas, top);
  const cases = [
    { id: 'A2a', desc: 'C 调：上一小节 F♯4，本小节第一个 F4 印提示 ♮，第二个 F4 不印', song: S('A2a', C, [
      { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(2, 'A4', C)]] }, { voxes: [[V(4, 'F4', C), V(4, 'F4', C), V(2, 'E4', C)]] }], { accCour: 1 }),
      expect: [{ mi: 1, ci: 0, staff: '♮', jp: '♮' }, { mi: 1, ci: 1, staff: null, jp: null }] },
    { id: 'A2b', desc: 'G 调：上一小节 F♮4，本小节 F♯4（调内）五线谱印提示 ♯、简谱印 ♮', song: S('A2b', G, [
      { voxes: [[V(4, 'F4', G), V(4, 'G4', G), V(2, 'A4', G)]] }, { voxes: [[V(4, 'F#4', G), V(4, 'G4', G), V(2, 'A4', G)]] }], { accCour: 1 }),
      expect: [{ mi: 0, ci: 0, staff: '♮', jp: '♭' }, { mi: 1, ci: 0, staff: '♯', jp: '♮' }] },
    { id: 'A2c', desc: '转调：C 调写 F♯4，下一小节转 G 调（F♯ 已在调内）不印提示', song: S('A2c', C, [
      { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(2, 'A4', C)]] }, { voxes: [[V(4, 'F#4', G), V(4, 'G4', G), V(2, 'A4', G)]], x: { keyTo: 'G' } }], { accCour: 1 }),
      expect: [{ mi: 1, ci: 0, staff: null, jp: null }] },
    { id: 'A2d', desc: '换谱号：高音谱表 F♯4 后换低音谱表，同一谱位的 A2 与 F3（不同绝对音高）不印', song: S('A2d', C, [
      { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(4, 'A4', C), V(4, 'B4', C)]] }, { voxes: [[V(4, 'A2', C, { clef: 'bass' }), V(4, 'F3', C), V(2, 'C3', C)]] }], { accCour: 1 }),
      expect: [{ mi: 1, ci: 0, staff: null, jp: null }, { mi: 1, ci: 1, staff: null, jp: null }] },
    { id: 'A2e', desc: '连音线：F♯4 连进本小节（续音不印、不占首音），后面未连的 F4 印提示 ♮', song: S('A2e', C, [
      { voxes: [[V(4, 'C4', C), V(4, 'D4', C), V(2, 'F#4', C, { tie: true })]] }, { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(4, 'F4', C), V(4, 'A4', C)]] }], { accCour: 1 }),
      expect: [{ mi: 1, ci: 0, staff: null, jp: null }, { mi: 1, ci: 2, staff: '♮', jp: '♮' }] },
    { id: 'A2f', desc: '对照：同 A2a 但没有 accCour（老谱）——一个提示都不印', song: S('A2f', C, [
      { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(2, 'A4', C)]] }, { voxes: [[V(4, 'F4', C), V(4, 'F4', C), V(2, 'E4', C)]] }]),
      expect: [{ mi: 1, ci: 0, staff: null, jp: null }, { mi: 1, ci: 1, staff: null, jp: null }] },
    { id: 'A2g', desc: 'accShow（无 accCour）：1＝强制印、2＝括号；和音上的 accShow；引擎本来就印的不重复', song: S('A2g', C, [
      { voxes: [[V(4, 'B4', C, { accShow: 1 }), V(4, 'C5', C), V(4, 'D5', C, { accShow: 2 }), V(4, 'E5', C)]] },
      { voxes: [[V(2, 'C4', C, { adds: [A('E4', C, { accShow: 1 })] }), V(4, 'G#4', C, { accShow: 1 }), V(4, 'A4', C)]] }]),
      expect: [{ mi: 0, ci: 0, staff: '♮', jp: '♮' }, { mi: 0, ci: 2, staff: '(♮)', jp: '(♮)' }, { mi: 1, ci: 0, add: 0, staff: '♮', jp: '♮' }, { mi: 1, ci: 1, staff: '♯', jp: '♯' }] },
    { id: 'A2h', desc: 'G 调 accShow：F♯4（调内）五线谱印 ♯、简谱印 ♮；B4 括号', song: S('A2h', G, [
      { voxes: [[V(4, 'F#4', G, { accShow: 1 }), V(4, 'B4', G, { accShow: 2 }), V(2, 'G4', G)]] }]),
      expect: [{ mi: 0, ci: 0, staff: '♯', jp: '♮' }, { mi: 0, ci: 1, staff: '(♮)', jp: '(♮)' }] },
  ];
  putJson(V708, 'acc_r1.json', { fixture: 'acc_r1', spec: 'docs/spec-2026-12-v708.md §2.1.1、§1.3、§4.1 A2', cases });

  /* ---- G1 / G6 括号提示：两声部同谱表；expect {mi, ci, vi 0 宿主 / 1 层, staff} ---- */
  const L = (id, meas) => layerSong(id, C, meas);
  const g6 = [
    { id: 'G1a', desc: '宿主第 1 拍 F♯4（二分），层第 2 拍 F♯4：层印 (♯)', song: L('G1a', [
      { voxes: [[V(2, 'F#4', C), V(2, 'G4', C)], [V(4, 'D4', C), V(4, 'F#4', C), V(2, 'E4', C)]] }]),
      expect: [{ mi: 0, ci: 0, vi: 0, staff: '♯' }, { mi: 0, ci: 1, vi: 1, staff: '(♯)' }] },
    { id: 'G1b', desc: '同时起拍的同度 F♯4：一个 ♯ 管两个符头，不印括号', song: L('G1b', [
      { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(2, 'A4', C)], [V(4, 'F#4', C), V(4, 'E4', C), V(2, 'D4', C)]] }]),
      expect: [{ mi: 0, ci: 0, vi: 0, staff: '♯' }, { mi: 0, ci: 0, vi: 1, staff: null }] },
    { id: 'G1c', desc: '每声部一次：层第 2、3 拍两个 F♯4，只第一个印 (♯)', song: L('G1c', [
      { voxes: [[V(1, 'F#4', C)], [V(4, 'D4', C), V(4, 'F#4', C), V(4, 'F#4', C), V(4, 'E4', C)]] }]),
      expect: [{ mi: 0, ci: 1, vi: 1, staff: '(♯)' }, { mi: 0, ci: 2, vi: 1, staff: null }] },
    { id: 'G1d', desc: '反方向：层第 1 拍 F♯4，宿主第 3 拍 F♯4：宿主印 (♯)', song: L('G1d', [
      { voxes: [[V(4, 'A4', C), V(4, 'B4', C), V(2, 'F#4', C)], [V(2, 'F#4', C), V(2, 'D4', C)]] }]),
      expect: [{ mi: 0, ci: 0, vi: 1, staff: '♯' }, { mi: 0, ci: 2, vi: 0, staff: '(♯)' }] },
    { id: 'G1e', desc: '值不同不是提示：层第 2 拍 F♮4 印 ♮，宿主第 3 拍 F♯4 重印 ♯（都不带括号）', song: L('G1e', [
      { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(2, 'F#4', C)], [V(4, 'D4', C), V(4, 'F4', C), V(2, 'E4', C)]] }]),
      expect: [{ mi: 0, ci: 1, vi: 1, staff: '♮' }, { mi: 0, ci: 2, vi: 0, staff: '♯' }] },
  ];
  putJson(V708, 'g6_paren.json', { fixture: 'g6_paren', spec: 'docs/spec-2026-12-v708.md §2.2、D-7、§4.1 G1', cases: g6 });

  /* ---- L1 力度「同一时段」：expect {mi, ci, vi, v 力度, pos above / below / omit} ---- */
  const l1 = [
    { id: 'L1a', desc: '宿主第 1 拍 f、层第 2 拍 p（不同拍）：f 在上、p 在下', song: L('L1a', [
      { voxes: [[V(4, 'C5', C, { dyn: 'f' }), V(4, 'C5', C), V(4, 'C5', C), V(4, 'C5', C)], [HID(4), V(4, 'E4', C, { dyn: 'p' }), V(4, 'E4', C), V(4, 'E4', C)]] }]),
      expect: [{ mi: 0, ci: 0, vi: 0, v: 'f', pos: 'above' }, { mi: 0, ci: 1, vi: 1, v: 'p', pos: 'below' }] },
    { id: 'L1b', desc: '同起拍同值：省略层的那个（照旧）', song: L('L1b', [
      { voxes: [[V(4, 'C5', C, { dyn: 'f' }), V(4, 'C5', C), V(2, 'C5', C)], [V(4, 'E4', C, { dyn: 'f' }), V(4, 'E4', C), V(2, 'E4', C)]] }]),
      expect: [{ mi: 0, ci: 0, vi: 0, v: 'f', pos: 'below' }, { mi: 0, ci: 0, vi: 1, v: 'f', pos: 'omit' }] },
    { id: 'L1c', desc: '生效力度跨小节：m1 宿主 f / 层 p 同起拍；m2 宿主改 mf（层仍是 p）：宿主在上、层在下', song: L('L1c', [
      { voxes: [[V(4, 'C5', C, { dyn: 'f' }), V(4, 'C5', C), V(2, 'C5', C)], [V(4, 'E4', C, { dyn: 'p' }), V(4, 'E4', C), V(2, 'E4', C)]] },
      { voxes: [[V(4, 'C5', C, { dyn: 'mf' }), V(4, 'C5', C), V(2, 'C5', C)], [V(4, 'E4', C), V(4, 'E4', C), V(2, 'E4', C)]] }]),
      expect: [{ mi: 0, ci: 0, vi: 0, v: 'f', pos: 'above' }, { mi: 0, ci: 0, vi: 1, v: 'p', pos: 'below' }, { mi: 1, ci: 0, vi: 0, v: 'mf', pos: 'above' }] },
  ];
  putJson(V708, 'dyn_l1.json', { fixture: 'dyn_l1', spec: 'docs/spec-2026-12-v708.md §2.4、§4.1 L1', cases: l1 });

  /* ---- N1 新键往返 / N2 migrate 孤儿：after＝migrate 后该位置上这些键的值（null＝键不在） ---- */
  const N1 = staffSong('N1（v70.8 新键全写）', C, [
    { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(4, 'A4', C, { dyn: 'f', dyn2: '<', dyn2To: { mi: 0, ci: 3 } }), V(4, 'B4', C)]], x: { repeatStart: true } },
    { voxes: [[V(4, 'F4', C, { acc: 'n', accShow: 1 }), V(4, 'E4', C, { artic: 'stacc', artic2: 'accent' }), V(2, 'C4', C, { adds: [A('E4', C, { accShow: 2 })] })]], x: { repeatEnd: true, volta: 1, voltaNo: [1, 2] } },
    { voxes: [[V(1, 'C4', C)]], x: { volta: 2, voltaNo: [3] } },
    { voxes: [[V(1, 'G4', C)]], x: { repeatStart: true } },
    { voxes: [[V(1, 'E4', C)]], x: { repeatEnd: true, rptN: 4, dc: true, navTxt: 'D.C. al Fine' } },
  ], { accCour: 1 });
  const N2 = staffSong('N2（结构性孤儿与值域外取值）', C, [
    { voxes: [[V(4, 'C5', C, { dyn2: 'cresc.', dyn2To: { mi: 0, ci: 1 } }), V(4, 'D5', C, { dyn: 'f', dyn2: 'p' }), V(4, 'E5', C, { dyn: 'f', dyn2: 'dolce', dyn2To: { mi: 1, ci: 0 } }),
      V(4, 'F5', C, { dyn: '<', dynTo: { mi: 1, ci: 1 }, dyn2: 'mf' })]] },
    { voxes: [[V(4, 'G5', C, { artic2: 'accent' }), V(4, 'F5', C, { artic: 'accent', artic2: 'marcato' }), V(4, 'E5', C, { artic: 'stacc', artic2: 'xyz' }), V(4, 'D5', C, { accShow: 3 })]] },
    { voxes: [[V(1, 'C5', C)]], x: { volta: 1, voltaNo: [3] } },
    { voxes: [[V(1, 'C5', C)]], x: { rptN: 3 } },
    { voxes: [[V(1, 'C5', C)]], x: { repeatEnd: true, rptN: 20 } },
    { voxes: [[V(1, 'C5', C)]], x: { dc: true, navTxt: 'D.C. al Fine, poi la Coda（第二遍不反复）' } },
    { voxes: [[V(1, 'C5', C)]], x: { volta: 2, voltaNo: [17] } },
    { voxes: [[V(4, 'C5', C, { artic: 'tenuto', artic2: 'stacc' }), V(4, 'C5', C, { adds: [A('E5', C, { accShow: 2 })] }), V(2, 'C5', C)]] },
    { voxes: [[V(1, 'C5', C)]], x: { volta: 1, voltaNo: 3 } },
  ]);
  const N2x = [
    { at: [0, 0, 0], after: { dyn: null, dyn2: null, dyn2To: null }, why: '无 dyn 的 dyn2 删（连同 dyn2To）' },
    { at: [0, 0, 1], after: { dyn: 'f', dyn2: null }, why: 'dyn2 与 dyn 同类（都是力度）删 dyn2' },
    { at: [0, 0, 2], after: { dyn: 'f', dyn2: 'dolce', dyn2To: null }, why: 'dyn2 不是 h 类，dyn2To 删' },
    { at: [0, 0, 3], after: { dyn: 'mf', dyn2: '<', dynTo: null, dyn2To: { mi: 1, ci: 1 } }, why: '槽位不规整：dynNorm 把力度换回首槽、终点随发夹移到 dyn2To' },
    { at: [1, 0, 0], after: { artic: 'accent', artic2: null }, why: '无 artic 的 artic2 提成 artic' },
    { at: [1, 0, 1], after: { artic: 'accent', artic2: null }, why: 'artic2 与 artic 同为已知同组值（B 组）删 artic2' },
    { at: [1, 0, 2], after: { artic: 'stacc', artic2: 'xyz' }, why: '未知 artic2 保留（读时当没写）' },
    { at: [1, 0, 3], after: { accShow: 3 }, why: '值域外 accShow 保留（读时当没写）' },
    { at: [2], after: { volta: 1, voltaNo: null }, why: 'voltaNo [3] 与回落值 volta 1 不一致，删 voltaNo' },
    { at: [3], after: { rptN: null }, why: 'rptN 所在小节无 repeatEnd，删' },
    { at: [4], after: { rptN: 20 }, why: '值域外 rptN 保留（读时当没写）' },
    { at: [5], after: { navTxt: 'D.C. al Fine, poi la Coda（第二遍不反复）' }, why: '超长 navTxt 数据不截（显示时截到 24 字）' },
    { at: [6], after: { volta: 2, voltaNo: [17] }, why: '元素越界的 voltaNo 与回落值一致，保留（读时当没写）' },
    { at: [7, 0, 0], after: { artic: 'tenuto', artic2: 'stacc' }, why: '保持跳音是合法同组对，保留' },
    { at: [7, 0, 1], add: 0, after: { accShow: 2 }, why: '和音上的 accShow 合法，保留' },
    { at: [8], after: { volta: 1, voltaNo: null }, why: 'voltaNo 不是数组，删' },
  ];
  putJson(V708, 'orphans.json', { fixture: 'orphans', spec: 'docs/spec-2026-12-v708.md §1.1、§1.10、D-29、§4.1 N1 / N2',
    cases: [{ id: 'N1', desc: '8 个新键都写一遍（合法值），经 normalizeSongFields / sanitizeUntrusted / scoreDataDanger 往返不变，dyn2 的 < 不被剥', song: N1, expect: 'unchanged' },
      { id: 'N2', desc: 'migrate 只删结构性孤儿；值域外的值原样保留', song: N2, expect: N2x }] });

  /* ---- V3b / V4b / V6 播放路径与导航文字：order＝期望的播放小节序（0 起） ---- */
  const J = (id, meas) => jpSong(id, C, meas);
  const q4 = p => [V(1, p, C)];
  const rp = [
    { id: 'Va', desc: 'V3b：第 1、2 房各带反复线，第 3 房开口，末小节 D.C.——共 3 遍，D.C. 跳回后只奏第 3 房', song: J('Va', [
      { voxes: [q4('C4')], x: { repeatStart: true } }, { voxes: [q4('D4')], x: { volta: 1, repeatEnd: true } }, { voxes: [q4('E4')], x: { volta: 2, repeatEnd: true } },
      { voxes: [q4('F4')], x: { volta: 2, voltaNo: [3] } }, { voxes: [q4('G4')], x: { dc: true } }]),
      order: [0, 1, 0, 2, 0, 3, 4, 0, 3, 4], note: '第 1、2 房只有回落值 volta（单元素且 ≤2 不写 voltaNo），同段第 3 房有 voltaNo——旧 volta 须按字面 1→[1]、2→[2] 解释，不能套 D-13 的 1→[1..T−1]、2→[T]' },
    { id: 'Vb', desc: 'rptN 3＋旧 volta 1 / 2（无 voltaNo）：前两遍奏第 1 房、第 3 遍奏第 2 房（D-13 映射 1→[1,2]、2→[3]）', song: J('Vb', [
      { voxes: [q4('C4')], x: { repeatStart: true } }, { voxes: [q4('D4')], x: { volta: 1, repeatEnd: true, rptN: 3 } }, { voxes: [q4('E4')], x: { volta: 2 } }]),
      order: [0, 1, 0, 1, 0, 2] },
    { id: 'Vc', desc: 'V4b：D.S. 带旧房子（T＝2），新路径须逐事件等于老路径', song: J('Vc', [
      { voxes: [q4('C4')] }, { voxes: [q4('D4')], x: { segno: true, repeatStart: true } }, { voxes: [q4('E4')], x: { volta: 1, repeatEnd: true } },
      { voxes: [q4('F4')], x: { volta: 2 } }, { voxes: [q4('G4')], x: { ds: true } }, { voxes: [q4('C5')], x: { finalBar: true } }]),
      order: [0, 1, 2, 1, 3, 4, 1, 3, 4, 5] },
    { id: 'Vd', desc: 'V4b：D.C. al Fine 带旧房子（T＝2）', song: J('Vd', [
      { voxes: [q4('C4')], x: { repeatStart: true } }, { voxes: [q4('D4')], x: { volta: 1, repeatEnd: true } }, { voxes: [q4('E4')], x: { volta: 2, fine: true } },
      { voxes: [q4('F4')] }, { voxes: [q4('G4')], x: { dc: true } }]),
      order: [0, 1, 0, 2, 3, 4, 0, 2] },
    { id: 'Ve', desc: 'V6：navTxt 含 < & > 与 30 字长文字——SVG 走 esc、MusicXML 走 xesc；显示截到 24 字、数据不截', song: J('Ve', [
      { voxes: [q4('C4')], x: { fine: true, navTxt: 'Fine <& coda>' } }, { voxes: [q4('D4')] },
      { voxes: [q4('E4')], x: { dc: true, navTxt: 'D.C. al Fine (poi la Coda) 第二遍不反复' } }]),
      order: [0, 1, 2, 0] },
  ];
  putJson(V708, 'rpt_paths.json', { fixture: 'rpt_paths', spec: 'docs/spec-2026-12-v708.md §2.6、D-13、§4.1 V3b / V4b / V6', cases: rp });

  /* ---- D6 dyn2To 不合格（越界 / 指自己 / 指到前面 / 层上指到不存在的列）：画、播、导出都按单音记号，导出不写孤立的 wedge start；migrate 不修 ---- */
  const d6 = [
    { id: 'D6a', desc: 'dyn2To 越界（mi 超出小节数）', song: staffSong('D6a', C, [
      { voxes: [[V(4, 'C5', C, { dyn: 'f', dyn2: '<', dyn2To: { mi: 5, ci: 0 } }), V(4, 'D5', C), V(2, 'E5', C)]] }, { voxes: [[V(1, 'F5', C)]], x: { finalBar: true } }]), at: [0, 0, 0] },
    { id: 'D6b', desc: 'dyn2To 指向起点列自己', song: staffSong('D6b', C, [
      { voxes: [[V(4, 'C5', C, { dyn: 'mf', dyn2: '>', dyn2To: { mi: 0, ci: 0 } }), V(4, 'D5', C), V(2, 'E5', C)]] }]), at: [0, 0, 0] },
    { id: 'D6c', desc: 'dyn2To 在起点之前', song: staffSong('D6c', C, [
      { voxes: [[V(4, 'C5', C), V(4, 'D5', C, { dyn: 'p', dyn2: '<', dyn2To: { mi: 0, ci: 0 } }), V(2, 'E5', C)]] }]), at: [0, 0, 1] },
    { id: 'D6d', desc: '层上的 dyn2To 指到层里不存在的列（宿主那一行有第 4 列，层只有 2 列）', song: layerSong('D6d', C, [
      { voxes: [[V(4, 'C5', C), V(4, 'D5', C), V(4, 'E5', C), V(4, 'F5', C)], [V(2, 'E4', C, { dyn: 'mf', dyn2: '<', dyn2To: { mi: 0, ci: 3 } }), V(2, 'E4', C)]] }]), at: [0, 1, 0] },
  ];
  putJson(V708, 'dyn_bad_to.json', { fixture: 'dyn_bad_to', spec: 'docs/spec-2026-12-v708.md §1.5「用时校验」、§4.1 D6', expect: 'dyn2 按单音记号；MusicXML 不写 wedge start；数据不改', cases: d6 });

  /* ---- 简谱续音口径（JP1 / J1 的开放点）：♯4 连进下一小节，续音照数据印 ♯，同小节后面未连的 4（acc 空） ---- */
  const tieM = top => jpSong('JT', C, [{ voxes: [[V(4, 'C4', C), V(4, 'D4', C), V(2, 'F#4', C, { tie: true })]] },
    { voxes: [[V(4, 'F#4', C), V(4, 'G4', C), V(4, 'F4', C), V(4, 'A4', C)]], x: { finalBar: true } }], top);
  putJson(V708, 'jp_acc_tie.json', { fixture: 'jp_acc_tie', spec: 'docs/spec-2026-12-v708.md §2.8「跨小节连音线续音不改表」、§2.1.1 R1 规则 2', cases: [
    { id: 'JT1', desc: '无 accCour：m2 第 1 列是续音（数据 acc ♯，现状照印 ♯4），第 3 列 F4 acc 空', song: tieM(),
      expect: { read: 'm2 第 3 列按 GB 须读成 4（F4）', open: '§2.8 写「续音不改表」又写「数据 acc 非空照印」：续音印 ♯4 而后面的 4 不补 ♮，按 GB 读成 ♯4（v70.7 即如此）。须二选一：续音不印变音（同五线谱 staffColPlan 的 Gould 口径），或续音记入本小节进位表（4 前补 ♮）' } },
    { id: 'JT2', desc: '同 JT1 但 accCour:1：续音记入本小节 prev 表，第 3 列 F4 印提示 ♮（R1 规则 2）', song: tieM({ accCour: 1 }),
      expect: [{ mi: 1, ci: 2, jp: '♮' }], note: '续音（m2 第 1 列）印不印 ♯ 按 JT1 的定论' },
  ] });

  /* ---- 第三个记号 / 同类第二个 / 单音发夹（T7 的边角，不进 st_dyn_multi 以免 lossy 不归 0） ---- */
  const xml = [
    { a: ATTR(0, 4, 4), items: [dir([DYN('f')], { pl: 'below' }), dir([WED('crescendo')], { pl: 'below' }), dir([WI('dolce')], { pl: 'below' }), n('C5', 'q'), n('D5', 'q'), dir([WED('stop')], { pl: 'below' }), n('E5', 'h')] },
    { items: [dir([WI('dolce')], { pl: 'below' }), dir([WI('espress.')], { pl: 'below' }), n('E4', 'h'), n('G4', 'h')] },
    { items: [dir([DYN('p')], { pl: 'below' }), dir([WED('crescendo')], { pl: 'below' }), n('C5', 'q'), dir([WED('stop')], { pl: 'below' }), n('D5', 'q'), n('E5', 'h')] },
    { items: [dir([DYN('mf')], { pl: 'below' }), n('C5', 'w')], R: FINAL },
  ];
  put(V708, 'dyn_third.musicxml', onePart('dyn_third', [
    'v708/dyn_third.musicxml（T7 边角，docs/spec-2026-12-v708.md §2.3、D-8、D-9）',
    'm1 第 1 个音挂 f＋渐强＋dolce 三个记号：前两个类别不同 → dyn f、dyn2 <（渐强到第 2 个音），第三个 dolce 照旧进 anno 并计 lossy.tdyn；',
    'm2 dolce＋espress.（同类 x）：第二个进 anno 并计 lossy.tdyn；',
    'm3 p＋渐强，渐强在同一个音上起止（单音发夹）：v70.7 不计 lossy，把 p 挪到下一个音（wedgeHold 收口分支）；v70.8 两个同列、dyn2 无终点。',
    '这一处 D-9「剥掉 dyn2 后与 v70.7 的差异恰是 v70.7 报告点名处」不成立（v70.7 没点名），所以放在套件小样里、不放 st_dyn_multi；m4 对照。'
  ], xml));
}

/* =====================================================================================================
   v70.9 第 0 步 0b 第 4 项（docs/spec-2026-12-v709.md §8.3 0b ④）：a 分页断行组的 jp_phrase_breaks（§2.10.4、B3）、
   b 的 12 份（§3.12 普查样本：jp_arc_clear jp_hairpin jp_dots jp_double_dot jp_rest_compound jp_choir_bracket jp_anno_up jp_plain_rows
   fn_upper_band fn_staff_high tab_chord_marks jp_dense_diag）、互通线 tb_strum / tb_strum_mute（§5.5 IO1 / IO8）。
   只建夹具（v70.8.1 谱面上复现规格写的现象），断言由各组第一个提交写；docs/notation-coverage.md 暂不打勾（断言还没写）。
   ===================================================================================================== */
{
  const C = 'C', G = 'G';
  /* ---- jp_phrase_breaks：「9 首简谱示例」EX5、6、10、11、13、15、17、18、20 的数据拷贝（§2.10.4 / D-17；断言 B3 行首在 4 小节边界、末行孤小节 0）----
     有 seedId 的 7 份取 api/seed-library.json 的 data（deploy/build-library.js 由同名 EXAMPLES 条目经质量门生成，title / 署名按曲库）；
     没有 seedId 的 EX5（presetFunc）、EX6（presetRepeat）是纯数据函数：从 index.html 取函数原文，在空沙箱里求值（不依赖页面其余代码）。
     EXAMPLES 改了：按 seedId / 名字对上后重跑本脚本（--check 会报不同）。另核 index.html 的 PRESETS 行：名字与 seedId / make 同在一行，对不上就抛错 */
  {
    const ROOTD = path.join(__dirname, '..', '..', '..', '..'), IDX = fs.readFileSync(path.join(ROOTD, 'muse-tab', 'index.html'), 'utf8');
    const SEEDS = JSON.parse(fs.readFileSync(path.join(ROOTD, 'api', 'seed-library.json'), 'utf8'));
    const vm = require('vm');
    const fnSrc = nm => { const a = IDX.indexOf('\nfunction ' + nm + '(){'); if (a < 0) throw new Error('index.html 里找不到 ' + nm); return IDX.slice(a + 1, IDX.indexOf('\nfunction ', a + 10)); };
    const PH9 = [
      { ex: 5, name: '流行进行（功能谱）', make: 'presetFunc' }, { ex: 6, name: '反复与段落示例', make: 'presetRepeat' },
      { ex: 10, name: '送别（歌谱）', seedId: 'lib-ex-songbie' }, { ex: 11, name: '欢乐颂（四部合唱）', seedId: 'lib-ex-huanlesong-satb' },
      { ex: 13, name: '欢乐颂（教学对照谱）', seedId: 'lib-ex-huanlesong-dz' }, { ex: 15, name: '流行副歌（功能谱·进阶）', seedId: 'lib-ex-liuxing-fuge' },
      { ex: 17, name: '二胡练习曲（二胡简谱）', seedId: 'lib-ex-erhu-lianxi' }, { ex: 18, name: '送别（简谱三部合唱）', seedId: 'lib-ex-songbie-hechang' },
      { ex: 20, name: '视唱谱例 · G 大调（简谱）', seedId: 'lib-ex-shichang-g' }];
    const list = PH9.map(x => {
      const line = IDX.split('\n').find(l => l.indexOf("{name:'" + x.name + "'") >= 0);
      if (!line || (x.seedId ? line.indexOf("seedId:'" + x.seedId + "'") < 0 : line.indexOf('make:' + x.make) < 0)) throw new Error('EXAMPLES 条目对不上：' + x.name);
      const sd = x.seedId ? SEEDS.find(q => q.id === x.seedId) : null;
      if (x.seedId && !sd) throw new Error('曲库种子里没有 ' + x.seedId);
      return { ex: x.ex, name: x.name, seedId: x.seedId || null, src: x.seedId ? 'seed' : 'make:' + x.make, song: x.seedId ? sd.data : vm.runInNewContext(fnSrc(x.make) + '\n' + x.make + '()', {}) };
    });
    putJson(NOTA, 'jp_phrase_breaks.json', { fixture: 'jp_phrase_breaks', spec: 'docs/spec-2026-12-v709.md §2.10.4（D-17）、§1.1 A19 / §7.2 B3',
      note: '9 首简谱示例的数据拷贝；断言 B3：行首全在 4 小节边界（弱起扣 1、段落起点重新计数）、每行小节数是 4 的倍数、末行孤小节 0；v70.8.1 现状：送别 5+5+5+1，4 份 5+3（EX11 / 13 / 15 / 17），EX18 4+4（§1.1 A19）',
      list });
  }

  /* ---- jp_arc_clear：连音线 / 连音弧避让（JP5、JP13；notation-coverage :60；M14 / J6）：弧跨和音、演奏法、延长号、震音、倚音、高八度点、行首续弧 × 𝄋 ---- */
  putJson(NOTA, 'jp_arc_clear.json', jpSong('jp_arc_clear（简谱弧线避让）', C, [
    { voxes: [[V(8, 'E4', C, { tup: 3 }), V(8, 'G4', C, { tup: 3, adds: [A('C5', C), A('E5', C)] }), V(8, 'A4', C, { tup: 3 }),
      V(4, 'C5', C, { tie: true, adds: [A('E5', C, { tie: true })] }), V(4, 'C5', C, { adds: [A('E5', C)] }), V(4, 'G4', C)]] },
    { voxes: [[V(8, 'C5', C, { tup: 3 }), V(8, 'D5', C, { tup: 3, artic: 'accent' }), V(8, 'E5', C, { tup: 3 }),
      V(4, 'G4', C, { tie: true, artic: 'tenuto' }), V(4, 'G4', C, { artic: 'marcato' }), V(4, 'E4', C)]] },
    { voxes: [[V(4, 'E5', C, { tie: true }), V(4, 'E5', C, { ferm: true }), V(8, 'D5', C, { tup: 3 }), V(8, 'C5', C, { tup: 3, ferm: true }), V(8, 'B4', C, { tup: 3 }), V(4, 'C5', C)]] },
    { voxes: [[V(4, 'G4', C, { tie: true, trem: 2 }), V(4, 'G4', C, { trem: 2 }), V(8, 'F4', C, { tup: 3 }), V(8, 'E4', C, { tup: 3, trem: 1 }), V(8, 'D4', C, { tup: 3 }), V(4, 'C4', C)]] },
    { voxes: [[V(8, 'C5', C, { tup: 3 }), V(8, 'D5', C, { tup: 3, grace: { deg: 3, oct: 1 } }), V(8, 'C5', C, { tup: 3 }),
      V(4, 'C6', C, { tie: true }), V(4, 'C6', C), V(4, 'E6', C, { tie: true })]], x: { brk: 1 } },
    { voxes: [[V(4, 'E6', C), V(8, 'D6', C, { tup: 3 }), V(8, 'E6', C, { tup: 3, orn: 'tr' }), V(8, 'D6', C, { tup: 3 }), V(2, 'C6', C)]], x: { segno: true } },
    { voxes: [[V(2, 'E4', C, { tie: true, adds: [A('G4', C, { tie: true }), A('C5', C, { tie: true })] }), V(2, 'E4', C, { adds: [A('G4', C), A('C5', C)] })]], x: { finalBar: true } },
  ]));

  /* ---- jp_hairpin：发夹穿过中间列低音点、跨行续段压下一行力度字（JP6；notation-coverage :73） ---- */
  putJson(NOTA, 'jp_hairpin.json', jpSong('jp_hairpin（简谱发夹）', C, [
    { voxes: [[V(4, 'G3', C, { dyn: '<', dynTo: { mi: 0, ci: 3 } }), V(4, 'A3', C), V(4, 'B3', C), V(4, 'C4', C)]] },
    { voxes: [[V(4, 'C4', C, { dyn: '>', dynTo: { mi: 1, ci: 3 } }), V(4, 'G2', C), V(4, 'A2', C), V(4, 'C4', C)]] },
    { voxes: [[V(4, 'E4', C, { dyn: 'mp' }), V(4, 'F4', C), V(4, 'G3', C, { dyn: '<', dynTo: { mi: 3, ci: 2 } }), V(4, 'A3', C)]], x: { brk: 1 } },
    { voxes: [[V(4, 'C5', C, { dyn: 'mf' }), V(4, 'B3', C), V(4, 'C4', C), V(4, 'D4', C)]] },
    { voxes: [[V(4, 'E4', C, { dyn: 'cresc.', dynTo: { mi: 5, ci: 1 } }), V(4, 'G3', C), V(4, 'A3', C), V(4, 'B3', C)]] },
    { voxes: [[V(4, 'C4', C), V(4, 'E4', C, { dyn: 'f' }), V(2, 'C4', C)]], x: { finalBar: true } },
  ]));

  /* ---- jp_dots：附点（四分及更短、双附点四分；JP17：附点 cy −4 偏下，GB 在数字字墨中部 −6.2；M17） ---- */
  putJson(NOTA, 'jp_dots.json', jpSong('jp_dots（简谱附点）', C, [
    { voxes: [[V(4, 'C4', C, { dotted: true }), V(8, 'D4', C), V(4, 'E4', C, { dotted: true }), V(8, 'F4', C)]] },
    { voxes: [[V(8, 'G4', C, { dotted: true }), V(16, 'A4', C), V(8, 'B4', C, { dotted: true }), V(16, 'C5', C), V(4, 'D5', C, { dotted: true }), V(8, 'E5', C)]] },
    { voxes: [[V(4, 'G5', C, { dotted: 2 }), V(16, 'A5', C), V(4, 'C6', C, { dotted: true }), V(8, 'B3', C)]] },
    { voxes: [[V(4, 'G3', C, { dotted: true }), V(8, 'A3', C), V(4, null, C, { dotted: true }), V(8, 'C4', C)]], x: { finalBar: true } },
  ]));

  /* ---- jp_double_dot：双附点二分 / 全音符（JP9：「增时线＋附点」混写；GB 写「只显示的八分数字＋连音线」、休止 0 0 0 0̲；M18） ---- */
  putJson(NOTA, 'jp_double_dot.json', jpSong('jp_double_dot（简谱双附点二分）', C, [
    { voxes: [[V(2, 'C4', C, { dotted: 2 }), V(8, 'D4', C)]] },
    { voxes: [[V(2, 'E4', C, { dotted: true }), V(4, 'F4', C)]] },
    { voxes: [[V(1, 'G4', C)]] },
    { voxes: [[V(2, null, C, { dotted: 2 }), V(8, 'C5', C)]] },
    { voxes: [[V(2, 'A4', C, { dotted: 2 }), V(8, 'G4', C)]], x: { finalBar: true } },
  ]));

  /* ---- jp_rest_compound：x/8 复拍子休止按大拍写 0·（JP16：6/8 现印「0 0 0」；M19）；9/8、12/8 用小节拍号 ---- */
  putJson(NOTA, 'jp_rest_compound.json', song({ title: 'jp_rest_compound（复拍子休止）', key: C, beats: 6, unit: 8, voxVoices: ['旋律1'], measures: [
    { voxes: [[V(2, null, C, { dotted: true })]] },
    { voxes: [[V(4, 'C5', C, { dotted: true }), V(4, null, C, { dotted: true })]] },
    { voxes: [[V(2, null, C, { dotted: true }), V(4, 'E4', C, { dotted: true })]], x: { beats: 9, unit: 8 } },
    { voxes: [[V(4, 'G4', C, { dotted: true }), V(2, null, C, { dotted: true })]], x: { beats: 9, unit: 8 } },
    { voxes: [[V(1, null, C, { dotted: true })]], x: { beats: 12, unit: 8 } },
    { voxes: [[V(4, 'C5', C, { dotted: true }), V(2, null, C, { dotted: true }), V(4, 'C5', C, { dotted: true })]], x: { beats: 12, unit: 8, finalBar: true } },
  ] }));

  /* ---- jp_choir_bracket：简谱四部合唱、显式方括号组（JP4：谱面不画、导出写 part-group；§3.11） ---- */
  { const ly = ['让', '我', '们', '来', '齐', '声', '歌', '唱'];
    const S = [['E4', 'E4', 'F4', 'G4'], ['G4', 'F4', 'E4', 'D4']], Al = [['C4', 'C4', 'D4', 'E4'], ['E4', 'D4', 'C4', 'B3']], T = [['G3', 'G3', 'A3', 'C4'], ['C4', 'A3', 'G3', 'G3']], B = [['C3', 'C3', 'D3', 'C3'], ['C3', 'D3', 'E3', 'G2']];
    const mm = k => ({ voxes: [S[k].map((p, i) => V(4, p, C, { lyrics: [ly[k * 4 + i]] })), Al[k].map(p => V(4, p, C)), T[k].map(p => V(4, p, C)), B[k].map(p => V(4, p, C))] });
    putJson(NOTA, 'jp_choir_bracket.json', song({ title: 'jp_choir_bracket（简谱合唱方括号）', key: C, voxVoices: ['女高', '女低', '男高', '男低'], lyricLines: 1,
      top: { voxGroups: [{ type: 'bracket', from: 0, to: 3 }] }, measures: [mm(0), mm(1), mm(0), Object.assign(mm(1), { x: { finalBar: true } })] })); }

  /* ---- jp_anno_up：登记 C14（上移的第二表情与标注相叠：第 1 列 mp＋espress.、第 2 列 solo＋p；870 宽叠 7.5×5.2px、600 宽叠 9.3×6.0px；JC1） ---- */
  putJson(NOTA, 'jp_anno_up.json', jpSong('jp_anno_up（简谱上移表情与标注）', C, [
    { voxes: [[V(4, 'E4', C, { dyn: 'mp', dyn2: 'espress.' }), V(4, 'G4', C, { anno: 'solo', dyn: 'p' }), V(4, 'A4', C), V(4, 'G4', C)]] },
    { voxes: [[V(4, 'C5', C, { dyn: 'mf', dyn2: 'dolce' }), V(4, 'B4', C, { anno: 'tutti', dyn: 'f' }), V(2, 'G4', C)]], x: { finalBar: true } },
  ]));

  /* ---- jp_plain_rows：无记号的多行简谱（三声部、无词无记号；JS2：b 键全开后各行 voxY 与全 0 逐 px 同） ---- */
  { const r1 = ['C5', 'D5', 'E5', 'C5'], r2 = ['E4', 'F4', 'G4', 'E4'], r3 = ['C4', 'B3', 'C4', 'G3'];
    putJson(NOTA, 'jp_plain_rows.json', song({ title: 'jp_plain_rows（无记号多行简谱）', key: C, voxVoices: ['声部一', '声部二', '声部三'], measures:
      Array.from({ length: 8 }, (_, k) => ({ voxes: [r1, r2, r3].map(rw => rw.map((p, i) => V(4, k % 2 && i === 3 ? (rw === r3 ? 'C3' : rw === r1 ? 'C5' : 'C4') : p, C))), x: k === 7 ? { finalBar: true } : undefined })) })); }

  /* ---- fn_upper_band：功能谱上方记号带（和弦框 × 房子 × 排练号 × 转调 × 𝄋 × 速度同小节；FN3 层序、M15 子类；G-21 小节号全显示变体） ---- */
  { const fm = (k, x) => ({ voxes: [[V(4, k ? 'E5' : 'C5', C, { chord: k ? 'Am' : 'C' }), V(4, 'D5', C), V(4, 'E5', C, { chord: k ? 'F' : 'G7' }), V(4, 'C5', C)]], x });
    const base = { title: 'fn_upper_band（功能谱上方记号带）', key: C, func: true, voxVoices: ['旋律1'], measures: [
      fm(0, { repeatStart: true, label: 'A', segno: true, tempos: [{ q: 0, bpm: 96, text: 'Moderato' }] }), fm(1, { volta: 1, repeatEnd: true }), fm(0, { volta: 2, label: 'B', keyTo: 'D' }),
      fm(1, { coda: true, tempos: [{ q: 2, bpm: 72, text: 'rit.' }] }), fm(0, { label: 'C', keyTo: 'C', segno: true }), Object.assign(fm(1), { x: { finalBar: true, ds: true } })] };
    putJson(NOTA, 'fn_upper_band.json', { fixture: 'fn_upper_band', spec: 'docs/spec-2026-12-v709.md §3.9（FN3 / M15 / M16）、G-21', cases: [
      { id: 'default', desc: '缺省：和弦框、房子、排练号、转 1=X、𝄋 / ⊕、速度同小节', song: song(base) },
      { id: 'barNumsAll', desc: 'G-21：小节号全显示（barNums＝all，基线 −23）时与段落队列是否相叠', song: song(Object.assign({}, base, { top: { barNums: 'all' } })) }] }); }

  /* ---- fn_staff_high：五线谱行和弦框避让高音加线（FN10 / S3-1：和弦框固定 staffT−16） ---- */
  putJson(NOTA, 'fn_staff_high.json', song({ title: 'fn_staff_high（五线谱和弦框 × 高音加线）', key: C, voxVoices: ['旋律1'], voxNotations: ['staff'], measures: [
    { voxes: [[V(4, 'A5', C, { chord: 'F' }), V(4, 'C6', C), V(4, 'E6', C, { chord: 'Am' }), V(4, 'G6', C)]] },
    { voxes: [[V(8, 'B5', C, { chord: 'G7' }), V(8, 'D6', C), V(8, 'F6', C), V(8, 'A6', C), V(2, 'C7', C, { chord: 'C' })]] },
    { voxes: [[V(4, 'E5', C, { chord: 'Em' }), V(4, 'A5', C, { chord: 'Am', adds: [A('C6', C), A('E6', C)] }), V(4, 'D6', C, { chord: 'Dm' }), V(4, 'B5', C, { chord: 'G' })]], x: { volta: 1, label: 'A' } },
    { voxes: [[V(1, 'C6', C, { chord: 'C', adds: [A('E6', C), A('G6', C)] })]], x: { finalBar: true } },
  ] }));

  /* ---- tab_chord_marks：六线谱文字和弦名 × 记号带（TB2 / T4：「Am × 2.」叠 8.5px、「G × 排练号框」叠 12.5px、C / Am 贴房子线；diagPos top 才印文字和弦） ---- */
  { const sh = { C: [[5, 3], [4, 2], [3, 0], [2, 1], [1, 0]], Am: [[5, 0], [4, 2], [3, 2], [2, 1], [1, 0]], G: [[6, 3], [5, 2], [4, 0], [3, 0], [2, 0], [1, 3]], F: [[6, 1], [5, 3], [4, 3], [3, 2], [2, 1], [1, 1]] };
    const tm = (ch, ly, x) => ({ tabs: [[TC(4, sh[ch].map(([s, f]) => N6(s, f)), { chord: ch, strum: 'd' }), TC(4, sh[ch].map(([s, f]) => N6(s, f)), { strum: 'd' }),
      TC(4, sh[ch].map(([s, f]) => N6(s, f)), { strum: 'u' }), TC(4, sh[ch].map(([s, f]) => N6(s, f)), { strum: 'd' })]], voxes: [ly.map(p => V(4, p, C))], x });
    putJson(NOTA, 'tab_chord_marks.json', song({ title: 'tab_chord_marks（六线谱文字和弦 × 记号带）', key: C, tabVoices: ['吉他1'], voxVoices: ['旋律1'], top: { diagPos: 'top' }, measures: [
      tm('C', ['E4', 'E4', 'F4', 'G4'], { repeatStart: true, segno: true }), tm('Am', ['G4', 'F4', 'E4', 'D4'], { volta: 1, repeatEnd: true }),
      tm('Am', ['C4', 'C4', 'D4', 'E4'], { volta: 2 }), tm('G', ['E4', 'D4', 'D4', 'C4'], { label: 'A', tempos: [{ q: 0, bpm: 80, text: '' }] }),
      tm('F', ['F4', 'A4', 'C5', 'A4'], { keyTo: 'G', label: 'B' }), Object.assign(tm('C', ['G4', 'E4', 'C4', 'C4']), { x: { coda: true, finalBar: true } })] })); }

  /* ---- jp_dense_diag：每拍换和弦（登记 C18，inline 和弦图 × 和弦图；TB1：0 处，属预防） ---- */
  { const sh = { C: [[5, 3], [4, 2], [3, 0], [2, 1], [1, 0]], Am: [[5, 0], [4, 2], [3, 2], [2, 1], [1, 0]], F: [[6, 1], [5, 3], [4, 3], [3, 2], [2, 1], [1, 1]], G: [[6, 3], [5, 2], [4, 0], [3, 0], [2, 0], [1, 3]],
      Em: [[6, 0], [5, 2], [4, 2], [3, 0], [2, 0], [1, 0]], Dm: [[4, 0], [3, 2], [2, 3], [1, 1]], G7: [[6, 3], [5, 2], [4, 0], [3, 0], [2, 0], [1, 1]], E7: [[6, 0], [5, 2], [4, 0], [3, 1], [2, 0], [1, 0]] };
    const PR = [['C', 'Am', 'F', 'G'], ['Em', 'Am', 'Dm', 'G7'], ['C', 'E7', 'Am', 'G'], ['F', 'G', 'C', 'C']], MEL = [['E4', 'E4', 'F4', 'G4'], ['G4', 'F4', 'E4', 'D4'], ['C4', 'C4', 'D4', 'E4'], ['E4', 'D4', 'D4', 'C4']];
    putJson(NOTA, 'jp_dense_diag.json', song({ title: 'jp_dense_diag（每拍换和弦·和弦图）', key: C, tabVoices: ['吉他1'], voxVoices: ['旋律1'], measures: PR.map((cs, k) => ({
      tabs: [cs.map(ch => TC(4, sh[ch].map(([s, f]) => N6(s, f)), { chord: ch, strum: 'd' }))], voxes: [MEL[k].map((p, i) => V(4, p, C, { chord: cs[i] }))], x: k === 3 ? { finalBar: true } : undefined })) })); }

  /* ---- tb_strum / tb_strum_mute：扫弦 d / u、琶音 arp / arpd（带弦范围 strumTop / strumBot、strumN / strumAnchor）、切音（扫弦带点 mute）；§5.5 IO1 / IO2 / IO3 / IO8 ---- */
  { const AM = () => [N6(5, 0), N6(4, 2), N6(3, 2), N6(2, 1), N6(1, 0)], CC = () => [N6(5, 3), N6(4, 2), N6(3, 0), N6(2, 1), N6(1, 0)], GG = () => [N6(6, 3), N6(5, 2), N6(4, 0), N6(3, 0), N6(2, 0), N6(1, 3)];
    putJson(NOTA, 'tb_strum.json', song({ title: 'tb_strum（扫弦 / 琶音）', key: C, tabVoices: ['吉他1'], measures: [
      { tabs: [[TC(4, CC(), { chord: 'C', strum: 'd' }), TC(8, CC(), { strum: 'd' }), TC(8, CC(), { strum: 'u' }), TC(8, CC(), { strum: 'u' }), TC(8, CC(), { strum: 'd' }), TC(4, CC(), { strum: 'u' })]] },
      { tabs: [[TC(2, AM(), { chord: 'Am', strum: 'arp' }), TC(2, AM(), { strum: 'arpd' })]] },
      { tabs: [[TC(4, GG(), { chord: 'G', strum: 'd', strumTop: 1, strumBot: 3 }), TC(4, GG(), { strum: 'u', strumTop: 1, strumBot: 3 }), TC(4, GG(), { strum: 'd', strumTop: 4, strumBot: 6 }), TC(4, GG(), { strum: 'u', strumN: 4, strumAnchor: 't' })]] },
      { tabs: [[TC(2, AM(), { chord: 'Am', strum: 'arp', strumTop: 2, strumBot: 5 }), TC(4, CC(), { chord: 'C', strum: 'arpd', strumTop: 1, strumBot: 4 }), TC(4, CC(), { strum: 'd' })]], x: { finalBar: true } },
    ] }));
    putJson(NOTA, 'tb_strum_mute.json', song({ title: 'tb_strum_mute（切音）', key: C, tabVoices: ['吉他1'], measures: [
      { tabs: [[TC(4, CC(), { chord: 'C', strum: 'd' }), TC(8, CC(), { strum: 'd' }), TC(8, CC(), { strum: 'u' }), TC(8, CC(), { strum: 'd', mute: true }), TC(8, CC(), { strum: 'u' }), TC(8, CC(), { strum: 'd' }), TC(8, CC(), { strum: 'u' })]] },
      { tabs: [[TC(4, AM(), { chord: 'Am', strum: 'd', mute: true }), TC(4, AM(), { strum: 'u', mute: true }), TC(4, AM(), { strum: 'd' }), TC(4, AM(), { strum: 'd', mute: true, strumTop: 1, strumBot: 4 })]], x: { finalBar: true } },
    ] }));
  }
}

/* ---------- 写盘 / 比对 ---------- */
const check = process.argv.includes('--check');
let bad = 0;
OUT.forEach(([dir, name, txt]) => {
  const f = path.join(dir, name), rel = path.relative(path.join(__dirname, '..'), f);
  if (check) { const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; if (old !== txt) { bad++; console.log('✗ 与生成结果不同：' + rel); } }
  else { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, txt); console.log('写 ' + rel + '（' + Buffer.byteLength(txt) + ' B）'); }
});
if (check) { console.log(bad ? bad + ' 个文件与 gen.js 输出不同' : '全部 ' + OUT.length + ' 个文件与 gen.js 输出逐字节相同'); process.exit(bad ? 1 : 0); }
