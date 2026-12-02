'use strict';
/* v70.6 对拍快照（集成）：tv_v706eng / tv_v706input / tv_v706int 要和 v70.5（7af5743）比的那几处，CI 浅克隆取不到 7af5743 时改读仓库里的快照。
   tests/fixtures/v706_ref_snap.json＝{ ref, note, <套件段>: {...} }，各套件只写自己那一段（node tv_v706xxx.js --write-snap，用 git show 7af5743 的页面现场生成）。
   取得到基线页时照旧现场比（快照不参与）；取不到时比快照——快照里存的是基线页的输出摘要（sha1 / 几何子集 / 文本），样本谱也一并存进去，
   这样以后导入代码有意改了，快照对拍照样只比「同一份谱在两版上的谱面」。deploy.yml 不必补取 7af5743。 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = path.join(__dirname, 'fixtures', 'v706_ref_snap.json');
const REF = '7af5743';
/* v70.7 基线前移②（方案 §3.0-6 / §3.5-8）：v70.7 改了全部谱面的力度 / 连音数字 / 指法字形与谱面文字字体，eng / int 段的谱面对拍不再能对 7af5743——
   改对「v70.7 回落形态」：本版 index.html 把 VOX_LAYER_DRAW 置 0 的副本（＝v70.5 行为＋v70.7 有意改动），由集成人用 V706_REF 指向该副本 --write-snap 生成、
   逐项审 diff 后签字（PROJECT.md「v70.7 基线前移清单」）。这两段只比快照（不再 git show 7af5743，CI 不必补取）；字体内嵌后本机＝CI。input 段（导入结果 / 快捷键文本，与字形无关）仍对 7af5743。 */
const BASE707 = 'v70.7 回落形态快照';
const H1 = s => crypto.createHash('sha1').update(String(s)).digest('hex');
const loadAll = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { return {}; } };
const section = k => loadAll()[k] || null;
const save = (k, v) => {
  const all = loadAll();
  all.ref = REF;
  all.note = 'v70.6 对拍快照：git show ' + REF + ':muse-tab/index.html 页面的输出摘要；各段由对应套件 --write-snap 生成（CI 取不到基线提交时读这里）。v70.7 起 eng / int 段改为 v70.7 回落形态（VOX_LAYER_DRAW = 0 的本版副本）的输出摘要，段内 base 字段注明';
  all[k] = v;
  const keys = ['ref', 'note'].concat(Object.keys(all).filter(x => x !== 'ref' && x !== 'note').sort());
  fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(keys.map(x => [x, all[x]])), null, 1) + '\n');
};
module.exports = { FILE, REF, BASE707, H1, section, save };
