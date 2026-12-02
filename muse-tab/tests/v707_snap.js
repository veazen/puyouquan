'use strict';
/* v70.7 基线前移②（方案 §3.0-6 / §3.5-8）：v70.7 有意改了全部谱面的力度 / 连音数字 / 指法字形与谱面文字字体（内嵌子集），
   tv_v698nota Z1 / tv_v698play Z2（对 cd08ca0）与 tv_v697col B4（对 e8dc1c8）的「离屏谱面逐字节」不再能对旧提交现场比——
   改比本文件管理的仓库内快照 fixtures/v707_off_snap.json（v70.7 集成页的离屏谱面 sha1:长度，样本与原来相同）。
   MusicXML / MIDI / 播放事件与字形、字体无关，仍对原提交现场比（deploy.yml 照旧补取 cd08ca0 / e8dc1c8，不改）。
   字体内嵌后本机＝CI：集成时在「去掉 Inter / JetBrains Mono 且中文回落改成 Unifont」的字体环境下复跑同样逐字节相同。
   重写：各套件 --write-snap707（用被测页，缺省本版 index.html），逐项审 diff 后在 PROJECT.md「v70.7 基线前移清单」签字。 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SS = require('./snap_src.js');   /* v70.7 CI 修：快照不同但被测页面＝快照来源页面、只是浏览器版本不同时按同页认（见 snap_src.js） */
const FILE = path.join(__dirname, 'fixtures', 'v707_off_snap.json');
const BASE = 'v70.7 集成';
const H1 = s => crypto.createHash('sha1').update(String(s)).digest('hex') + ':' + String(s).length;
const loadAll = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { return {}; } };
const section = k => loadAll()[k] || null;
const WRITE = process.argv.includes('--write-snap707');
const save = (k, h) => {
  const all = loadAll();
  all.note = 'v70.7 基线前移②：v70.7 集成页的离屏谱面摘要（sha1:长度）；各段由对应套件 --write-snap707 生成，取代对 cd08ca0 / e8dc1c8 的谱面现场比（见 tests/v707_snap.js）';
  all[k] = { base: BASE, h };
  const keys = ['note'].concat(Object.keys(all).filter(x => x !== 'note').sort());
  fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(keys.map(x => [x, all[x]])), null, 1) + '\n');
  console.log('→ ' + FILE + '（' + k + ' 段 ' + Object.keys(h).length + ' 份）');
};
/* 通用：与旧提交基线现场比，不同时再认 v70.7 快照（--write-snap707 时记下当前值）。cur / base 为字符串（已是摘要也可）；flush() 在套件末尾写盘 */
const PEND = {};
const eqOrSnap = (sec, key, cur, base) => { if (cur === base) return true;
  if (WRITE) { (PEND[sec] = PEND[sec] || {})[key] = H1(cur); return true; }
  const S = section(sec); return !!(S && S.h && (S.h[key] === H1(cur) || (S.h[key] != null && SS.excuse('v707_off_snap.json ' + sec, key)))); };
const flush = () => { for (const k of Object.keys(PEND)) { save(k, Object.assign({}, (section(k) || {}).h || {}, PEND[k])); delete PEND[k]; } };
/* 直接比 section(k).h 的套件用：snapEq(段, 键, 当前摘要, 快照摘要) */
const snapEq = (sec, key, h, snapH) => h === snapH || (snapH != null && SS.excuse('v707_off_snap.json ' + sec, key));
module.exports = { FILE, BASE, H1, section, save, WRITE, eqOrSnap, flush, snapEq, SS };
