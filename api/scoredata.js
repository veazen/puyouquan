'use strict';
/* v62.5 A1a 谱面数据服务端校验——口径「拒绝危险，不拒绝陌生」（与编辑器 normalizeSongFields 同一张字段表）：
   ① 已知数值字段：数字须有限；字符串须能转成有限数字（旧版本偶有 "90" 这类数字串，放行，编辑器载入时再规范化）；
   ② 已知短码字段（SD_CODE：技法/升降/和弦名…）不得含尖括号（dyn 的楔形 '<'/'>' 例外）；③ 自由文本（曲名/歌词…）不限字符——输出点转义；
   ④ 未知字段与新可选字段一律透传，服务端不因编辑器新增字段而拒收或剥离数据。返回首个违规位置供提示。 */
const SD_NUM = new Set(['v', 'beats', 'unit', 'tempo', 'capo', 'lyricLines', 'dur', 'deg', 'oct', 's', 'f', 'volta', 'simile', 'tup', 'mi', 'ci', 'vi', 'li', 'si', 'q', 'bpm', 'syl', 'voxTransp', 'voxClefOct', 'rowNames', 'trem2', 'voxLayer', 'hid', 'lay', 'accCour', 'accShow', 'voltaNo', 'rptN']);   /* v70.4 双音震音杠数 col.trem2；v70.5 song.voxLayer、col.hid、mixer['vox:i'].lay（与编辑器 SAN_NUM 同一张表；上传时值是不能转数的字符串或非有限数＝拒收，null / true / 对象 / 数组照收）；v70.8 song.accCour、col / adds[i].accShow、mea.voltaNo（数组元素逐个查）、mea.rptN——只查类型，不按值域拒收（规格 §1.10：拒绝危险，不拒绝陌生） */
/* v70.4 D：song.src.sw（导入文件的软件名）是自由文本；song.src.via（mxl / midi / gp / arr）进短码表 */
const SD_FREE = new Set(['title', 'singer', 'lyricist', 'composer', 'maker', 'lyrics', 'label', 'anno', 'text', 'name', 'tabVoices', 'voxVoices', 'intro', 'desc', 'note', 'tempoTerm', 'author', 'voxShort', 'sw', 'navTxt']);   /* v70.8 mea.navTxt（导航文字，自由文本） */
const SD_KEEP = { dyn: new Set(['<', '>']), dyn2: new Set(['<', '>']) };   /* v70.8 col.dyn2 与 dyn 同值域（发夹 '<' '>' 照收、viewOf 不剥） */
/* 已知短码字段（数据模型 §3.1 + 渲染裸拼点审计）：合法取值不含尖括号。只在这些字段里拒收 <>，
   未知字段透传——编辑器以后新增的可选字段不会因为服务端没登记而被拒（编辑器载入时另有 normalizeSongFields 兜底）。
   v70.0 P2a：song.intent（建谱用途，11 个 ASCII 短码 gtr / pacc / … / custom）进短码表——拒收尖括号；不做枚举剥除（不认识的值留在数据里，PQ_KIND.intentOf 当没写）。
   编辑器 SAN_* 表不加：normalizeSongFields 对不在任何表里的字符串字段默认走短码分支（剥 <>），sanitizeUntrusted 另剥引号，11 个合法值往返逐字节不变 */
const SD_CODE = new Set(['acc', 'bAmt', 'chord', 'dyn', 'inst', 'key', 'keyTo', 'orn', 'strum', 'tech', 'voxNotations', 'artic', 'ped', 'fing', 'clef', 'ott', 'trem', 'perc', 'texId', 'tabNota', 'rhFing', 'lhF', 'mode', 'tempoUnit', 'intent', 'via', 'dyn2', 'artic2']);   /* v70.8 col.dyn2（第二力度 / 表情）、col.artic2（组合演奏法第二个）：短码，拒收尖括号（dyn2 的 '<' '>' 由 SD_KEEP 放行） */
/* v67.6 第二轮验收：顶层标量字段（调号 / 拍号 / 速度 / 歌词段数…）只能是数字或文字——值是对象 / 数组（如 key:{"toString":1}）时
   服务端 String()/+ 取值会抛「Cannot convert object to primitive value」，此前存得进库、过审后整页谱库 500。只查顶层（嵌套里同名键如织体型 s:[…] 是合法数组）
   v70.0 P2a：intent 同理（顶层值是对象 / 数组拒收，防 String() 抛错） */
const SD_TOP_SCALAR = new Set(['v', 'beats', 'unit', 'tempo', 'capo', 'lyricLines', 'key', 'keyTo', 'mode', 'rowNames', 'intent', 'accCour']);   /* v70.8 song.accCour（新建谱提示记号开关，1＝开）：顶层值是对象 / 数组拒收 */
/* v70.8b L5（规格 §2.7；v70.4 兼容审核 minor）谱面来源 song.src 只查类型与大小：有值（非 null）就得是对象（不是字符串 / 数组 / 数字 / 布尔），序列化不超过 SRC_MAX 字。
   编辑器 migrate 只删「不是对象」的 src（结构性孤儿，之后的保存不会因此被拒）；对象不看大小、原样保留（不按大小裁值：以后版本在 src 里写大一些的子键，
   旧缓存的编辑器载入时不删）——这里的大小上限只作危险兜底，自家写的 src 只有几十字，合法数据碰不到。
   **不按值域拒收**——未知 via、多出来的子键、超过 40 字的 sw 一律照收（拒绝危险，不拒绝陌生；via 照旧走 SD_CODE 只拒尖括号）。
   trem2 照旧只在 SD_NUM 里查「数字有限」，不限 1–4 */
const SRC_MAX = 4096;
function scoreDataDanger(v, key, path, depth) {
  if (depth > 40) return path + '（嵌套过深）';
  if (depth === 0 && v && typeof v === 'object' && !Array.isArray(v)) {
    for (const k of Object.keys(v)) if (SD_TOP_SCALAR.has(k) && v[k] !== null && typeof v[k] === 'object') return path + '.' + k + '（应为' + (SD_NUM.has(k) ? '数字' : '文字') + '）';
    if (Object.prototype.hasOwnProperty.call(v, 'src') && v.src !== null && v.src !== undefined) {
      if (typeof v.src !== 'object' || Array.isArray(v.src)) return path + '.src（应为对象）';
      let n = Infinity; try { n = JSON.stringify(v.src).length; } catch (_) {}
      if (!(n <= SRC_MAX)) return path + '.src（过大）';
    }
  }
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const r = scoreDataDanger(v[i], key, path + '[' + i + ']', depth + 1); if (r) return r; } return null; }
  if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) {
      if (/[<>]/.test(k)) return path + '.' + k.replace(/[<>]/g, '').slice(0, 20) + '（键名含尖括号）';
      const r = scoreDataDanger(v[k], k, path + '.' + k, depth + 1); if (r) return r;
    }
    return null;
  }
  if (typeof v === 'number') return (key && SD_NUM.has(key) && !Number.isFinite(v)) ? path + '（不是有效数字）' : null;
  if (typeof v === 'string') {
    if (key && SD_NUM.has(key)) return Number.isFinite(Number(v)) ? null : path + '（应为数字）';
    if (key && SD_KEEP[key] && SD_KEEP[key].has(v)) return null;
    if (key && SD_CODE.has(key)) return /[<>]/.test(v) ? path + '（含非法字符）' : null;
    return null;                                   // 自由文本与未知字段：不限字符
  }
  return null;
}

module.exports = { scoreDataDanger, SD_NUM, SD_FREE, SD_KEEP, SD_CODE, SD_TOP_SCALAR, SRC_MAX };
