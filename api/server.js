'use strict';
// 谱友圈 API · M1：手机验证码登录 + 个人中心（谱面云同步/收藏/谱架/谱集）
// 零依赖：Node 24 内建模块（node:http / node:sqlite / node:crypto）。
// 部署：systemd 服务 pyq-api，nginx 各 vhost include snippets/pyq-api.conf 反代 /api/。
const http = require('node:http');
const crypto = require('node:crypto');
const { db, q, now, tx, audit, SYS_ID, mergeUserInto, deleteScoreCascade, redeemApply, fulfillOrder, retractBroadcast, adminScoreList, genRedeemCodes, redeemPage } = require('./db');
const { AsyncLocalStorage } = require('node:async_hooks');
const pathMod = require('node:path');
const { sendSms } = require('./sms');
const wx = require('./wx');
const wxpay = require('./wxpay');
const fs = require('node:fs');

const PORT = +(process.env.PORT || 3127);
const JWT_SECRET = process.env.JWT_SECRET;
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN ?? '.puyouquan.com';
if (!JWT_SECRET) { console.error('缺少 JWT_SECRET'); process.exit(1); }
// v43.6 微信开放平台·网站应用扫码登录（凭据只走服务器环境，不入代码）
const WX_WEB_APPID = process.env.WX_WEB_APPID || '';
const WX_WEB_SECRET = process.env.WX_WEB_SECRET || '';
const WX_WEB_REDIRECT = process.env.WX_WEB_REDIRECT || 'https://www.puyouquan.com/api/wx/web/callback';
/* v55.3 公众号 JS-SDK 分享签名（微信内转发出自定义卡片）：已认证公众号的 AppID/Secret，
   与扫码登录（开放平台网站应用）是两套凭据；未配置时接口 503、前端静默回退微信默认卡片 */
const WX_MP_APPID = process.env.WX_MP_APPID || '';
const WX_MP_SECRET = process.env.WX_MP_SECRET || '';
/* v58.4 公众号网页授权登录（微信内置浏览器免扫码）：复用 WX_MP 凭据；
   公众号后台「网页授权域名」须含本 redirect 的域名（www.puyouquan.com）。
   v58.6 默认关闭：网页授权仅认证服务号可用——订阅号后台根本没有「网页授权域名」设置项
   （用户截图证实本站公众号为订阅号），oauth 必报 10003。将来换/增服务号并配好
   网页授权域名后，置环境变量 WX_MP_OAUTH=1 即可开启，前端自动出「微信一键登录」。 */
const WX_MP_REDIRECT = process.env.WX_MP_REDIRECT || 'https://www.puyouquan.com/api/wx/mp/callback';
const WX_MP_OAUTH = process.env.WX_MP_OAUTH === '1';
/* v60.1 小程序静默登录：与公众号/开放平台是**第三套**独立凭据（小程序后台 → 开发管理 → 开发设置）。
   要与网页微信登录并成同一账号，需把小程序绑定到与网站应用/公众号同一个开放平台账号（才有 unionid）。*/
const WX_MINI_APPID = process.env.WX_MINI_APPID || '';
const WX_MINI_SECRET = process.env.WX_MINI_SECRET || '';
/* v45.4 微信支付（APIv3 Native 扫码）：凭据只走服务器环境；私钥为文件路径（apiclient_key.pem）。
   五项全配齐才启用（health.wxpay=true，前端据此显示支付入口）。 */
const WXPAY = (() => {
  const c = {
    mchid: process.env.WXPAY_MCHID || '',
    appid: process.env.WXPAY_APPID || WX_WEB_APPID,
    serial: process.env.WXPAY_SERIAL || '',
    apiV3Key: process.env.WXPAY_APIV3_KEY || '',
    keyPath: process.env.WXPAY_KEY_PATH || '/etc/puyouquan/wxpay_key.pem',
    notifyUrl: process.env.WXPAY_NOTIFY_URL || 'https://www.puyouquan.com/api/pay/notify',
    privateKey: null,
  };
  if (c.mchid && c.appid && c.serial && c.apiV3Key) {
    try { c.privateKey = fs.readFileSync(c.keyPath, 'utf8'); }
    catch { console.error('微信支付私钥读取失败：' + c.keyPath + '（支付停用，其余功能不受影响）'); }
  }
  return c;
})();
const wxpayOn = () => !!WXPAY.privateKey;
/* 价目表（服务端唯一权威，前端只展示；金额整数分）。月/年卡给足 31/366 天。 */
const PRICES = {
  vip_month:    { fen: 1500, ent: 'vip',          days: 31,  desc: '谱友圈会员 · 月卡' },
  vip_year:     { fen: 9800, ent: 'vip',          days: 366, desc: '谱友圈会员 · 年卡' },
  /* v62.9 A4（D-01 拍板「停售改预约」）：内容尚未交付，不再接新单——条目保留供已付款订单的回调/查单照常履约 */
  pack_kaobian: { fen: 3900, ent: 'pack_kaobian', days: 0,   desc: '谱友圈 · 考编内容包（买断）', sale: false },
};

const VER = 'wx-1';
const MAX_BODY = 3 * 1024 * 1024;      // 谱面 JSON 上限 3MB（nginx 侧另有 4m）
const MAX_SCORES = 500, MAX_COLLS = 50, MAX_COLL_ITEMS = 500;
const MAX_SCORES_VIP = 2000;                    // v45.3 会员云配额（第一个真实权益开关）
/* v45.3 埋点白名单（客户端 8 + 服务端 4：signup/login/redeem_ok/order_paid 由 handler 直写）
   v63.4 A7 按评审团 §9.1 关键事件清单补齐（新增事件名必须同时加在这里，否则静默丢弃）。
   客户端可报：访问与落地 / 制谱 / 导出与发布 / 传播 / 课程；signup/login/pay_create/order_paid/redeem_ok 只由服务端写。
   v67.6 加 create_stack（新建流程方案「首访默认用途」校准）：编辑器新建面板「创建」与「新建 ▾」快捷建谱时与 create_song 同时发，
   meta＝用途:谱行代码:入口:面板打开时的用途:是否首次（如 gtr:JT:panel:gtr:1），不带曲名等内容；原 create_song 口径不变。
   入口：panel 新建面板 / menu「新建 ▾」/ last 按上次（Alt+Shift+N）/ link 深链 ?new= 打开的面板 / link-bad 深链用途认不出（第二轮验收补：此前深链与启动台用途卡同为 panel）。
   v68.2 加 ui_cmd（编辑器新外壳匿名界面命令统计，计划 §5.3；拍板 2「两周后看模式使用率」）：meta＝命令 id 本身（如 mode:engrave、pal:fermata、cmd:go:lay:a4），
   格式 ^[a-z][a-z0-9]*(:[a-z0-9:-]+)*$（首段字母开头可带数字，容下 r1: / r2:）、≤64 字，不带曲名 / 歌词 / 谱内容——格式不符的整条静默丢弃（UI_CMD_RE）。编辑器 FLOW.track 已按「同一 id 每会话 10 分钟 1 次、每会话 60 条」限量；
   服务端另按「访客+IP」每小时 120 条单独计数（UI_CMD_CAP），不占其他事件的 300 条（量大的界面命令不能把成品事件挤掉）。
   v68.2 收尾 ENG-5：IP 硬上限也分开——ui_cmd 走自己的每 IP 每小时 UI_CMD_IP_CAP 条（evUiIpCount），不再计入 3000 条的 evIpCount：
   同一出口 IP（学校机房、公司）约 25 个满额会话就能把 3000 条吃光，之后这个 IP 的访问与成品事件（print_dialog 等）全被丢——与上面的本意相反。
   后台：漏斗前 8 名（eventStatsU）不含 ui_cmd，另起一行「界面」读 eventUiCmd7（/api/admin/overview 的 uiModes）。 */
const EVENT_CLIENT = ['visit', 'landing_view', 'cta_click', 'zero_result',
  'create_song', 'create_stack', 'arrange_done', 'tex_gen', 'transpose', 'import_done',
  'print_dialog', 'export_png', 'export_icard', 'export_mxl', 'export_mid', 'share_card', 'publish', 'export',
  'share_open', 'mp_share', 'open_pub', 'paywall_view', 'fav', 'signup_prompt',
  'course_view', 'lesson_done', 'lesson_deeplink', 'ui_cmd'];
const UI_CMD_RE = /^[a-z][a-z0-9]*(:[a-z0-9:-]+)*$/, UI_CMD_CAP = 120, UI_CMD_IP_CAP = 3000;
const EVENT_SERVER_ONLY = new Set(['signup', 'login', 'redeem_ok', 'order_paid', 'pay_create', 'like']);
const EVENT_NAMES = new Set([...EVENT_CLIENT, ...EVENT_SERVER_ONLY]);
/* 北极星「做出成品谱」口径（§9.1）：7 天内去重访客/用户产生过任一成品事件 */
const EVENT_DONE = ['arrange_done', 'print_dialog', 'export_png', 'publish'];
let evHour = 0; const evCount = new Map();       // 每 访客+IP 每小时事件计数（内存态，重启清零可接受）
const evUiCount = new Map();                     // v68.2 ui_cmd 单独计数（每 访客+IP 每小时 UI_CMD_CAP 条，不占 evCount 的 300）
const evIpCount = new Map();                     // v63.4 每 IP 每小时总量硬上限（防轮换 cookie 刷量）
const evUiIpCount = new Map();                   // v68.2 收尾 ENG-5：ui_cmd 的每 IP 每小时硬上限单独计（UI_CMD_IP_CAP），不占 evIpCount 的 3000
let thumbHour = 0; const thumbCount = new Map(); // v60.7 每用户每小时缩图上传计数（同上，内存态）
const PHONE_RE = /^1[3-9]\d{9}$/;
const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;  // 客户端生成的谱面 id

/* ---------- JWT（HS256）与 Cookie ---------- */
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const hmac = s => crypto.createHmac('sha256', JWT_SECRET).update(s).digest('base64url');
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');

function jwtSign(payload, days = 30) {
  const h = b64u({ alg: 'HS256', typ: 'JWT' });
  const p = b64u({ ...payload, exp: now() + days * 86400 });
  return `${h}.${p}.${hmac(h + '.' + p)}`;
}
function jwtVerify(tok) {
  try {
    const [h, p, s] = String(tok).split('.');
    const expect = hmac(h + '.' + p);
    if (s.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expect))) return null;
    const pl = JSON.parse(Buffer.from(p, 'base64url'));
    return pl.exp > now() ? pl : null;
  } catch { return null; }
}
/* v63.4 同一响应可能要下发多枚 Cookie（登录 + 匿名标识）：追加而不是覆盖 */
function addCookie(res, c) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}
function setAuthCookie(res, token) {
  const dom = COOKIE_DOMAIN ? `; Domain=${COOKIE_DOMAIN}; Secure` : '';
  addCookie(res, `pyq_token=${token}; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax${dom}`);
}
function clearAuthCookie(res) {
  const dom = COOKIE_DOMAIN ? `; Domain=${COOKIE_DOMAIN}; Secure` : '';
  addCookie(res, `pyq_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${dom}`);
}
/* v63.4 A7 ① 一方匿名标识 pyq_anon：随机 16 位、不含任何个人信息（隐私政策「访问统计与设备标识」已披露），
   Domain=.puyouquan.com 让 www / zhipu / puku 三站同一访客同一标识；两年有效，清 Cookie 即重置。
   只在打事件时下发（首个 visit 即带上）；登录后事件同时记 user_id 与 anon_id＝匿名身份与账号的缝合。 */
const ANON_RE = /^[A-Za-z0-9_-]{12,40}$/;
function anonOf(req) {
  const m = /(?:^|;\s*)pyq_anon=([^;]+)/.exec((req && req.headers && req.headers.cookie) || '');
  return m && ANON_RE.test(m[1]) ? m[1] : '';
}
function ensureAnon(req, res) {
  const a = anonOf(req);
  if (a) return a;
  const n = crypto.randomBytes(12).toString('base64url');
  const dom = COOKIE_DOMAIN ? `; Domain=${COOKIE_DOMAIN}; Secure` : '';
  addCookie(res, `pyq_anon=${n}; Max-Age=63072000; Path=/; HttpOnly; SameSite=Lax${dom}`);
  return n;
}
/* 服务端直写事件（signup/login/pay_create…）也带上匿名标识，供漏斗按人去重与注册缝合 */
function evt(req, uid, name, meta) { q.eventAddX.run(uid || null, name, String(meta || '').slice(0, 120), now(), anonOf(req) || null, '', ''); }
function authUser(req) {
  const m = /(?:^|;\s*)pyq_token=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const pl = jwtVerify(m[1]);
  if (!pl) return null;
  const u = q.userById.get(pl.uid);
  return u && u.tok_ver === pl.tv ? u : null;
}

/* ---------- 请求辅助 ---------- */
/* 期 1a §3.0：可选第三参＝机器码（{error, code}，前端按码分支，如 need_reason 弹原因框）、第四参＝附加字段（如 bulk_item 的 index / id）；
   不带 code 的旧错误照旧只有 {error} */
class ApiError extends Error { constructor(status, msg, code, extra) { super(msg); this.status = status; if (code) this.apiCode = code; if (extra) this.apiExtra = extra; } }
const { scoreDataDanger } = require('./scoredata');   // v62.5 A1a 谱面数据按字段校验（admin.js scan-xss 共用）
const KIND = require('./kindname');   // v67.6 统一谱名表 api/kindname.js（与编辑器内联的 PQ_KIND 同一份规则）
const PZQ = require('./pzq');   // 分类升级 P1 谱库搜索词解析（同义词 / 停用词 / 0 结果退路，方案 §七；不进 PQ_KIND 同步段）
const ipOf = req => req.headers['x-real-ip'] || req.socket.remoteAddress || '';
const today = () => new Date().toISOString().slice(0, 10);

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new ApiError(413, '请求体过大')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks))); } catch { reject(new ApiError(400, 'JSON 解析失败')); }
    });
    req.on('error', () => reject(new ApiError(400, '读取请求失败')));
  });
}
const pubUser = u => ({ id: u.id, phone: PHONE_RE.test(u.phone) ? u.phone.replace(/^(\d{3})\d{4}/, '$1****') : '', nickname: u.nickname, avatar: u.avatar || '', role: u.role, created_at: u.created_at, wx: !!u.wx_openid });
/* v43.6 微信登录：按 unionid（优先，统一网站/公众号/小程序）或 openid 匹配；无则建号（合成占位 phone 满足 NOT NULL/UNIQUE，可后续绑定真实号） */
function upsertWxUser({ openid, unionid, nickname, avatar }) {
  let u = null;
  if (unionid) u = q.userByUnionid.get(unionid);
  if (!u && openid) u = q.userByWxOpenid.get(openid);
  if (u) {
    q.userBindWx.run(openid || null, unionid || null, u.id);
    if (avatar) q.userFillAvatar.run(avatar, u.id);
    return q.userById.get(u.id);
  }
  const id = crypto.randomUUID();
  const phone = 'wx' + sha256((unionid || openid) + '|wx').slice(0, 18);
  const nick = (nickname || '').trim() || ('微信用户' + String(openid || '').slice(-4));
  q.userCreateWx.run(id, phone, openid || null, unionid || null, nick, avatar || '', now());
  return q.userById.get(id);
}
/* v58.4 微信登录两路（扫码 web / 公众号网页授权 mp）共享逻辑：
   state 构造（回跳白名单 + v58.3 绑定模式 uid 签入）与回调落库（绑定分支 + 登录建号分支） */
function wxStateFromReq(req) {
  const sp = new URL(req.url, 'http://x').searchParams;
  const ret = sp.get('return') || '';
  const safeRet = /^https?:\/\/([a-z0-9-]+\.)*puyouquan\.com(\/|$|\?)/i.test(ret) ? ret : 'https://zhipu.puyouquan.com/';
  let extra;
  if (sp.get('bind') === '1') {
    const cur = authUser(req);
    if (!cur) throw new ApiError(401, '请先登录再绑定微信');
    extra = { b: cur.id };
  }
  return wx.signState(safeRet, JWT_SECRET, 600, extra);
}
async function wxCallbackFlow(req, res, appid, secret) {
  const u2 = new URL(req.url, 'http://x');
  const code = u2.searchParams.get('code'), state = u2.searchParams.get('state');
  const st = state && wx.verifyState(state, JWT_SECRET);
  const back = (st && st.r) || 'https://zhipu.puyouquan.com/';
  const withFlag = (v) => back + (back.includes('?') ? '&' : '?') + 'wxlogin=' + v;
  if (!code || !st) return { ___redirect: withFlag('fail') };
  /* v58.3 绑定分支（state 携带 b=uid）：把该微信身份落到已登录的手机号账号上，不动登录态。
     该微信已被其他账号占用 → conflict（unionid/openid 唯一，不抢占不合并，避免误并号） */
  if (st.b) {
    const withB = (v) => back + (back.includes('?') ? '&' : '?') + 'wxbind=' + v;
    try {
      const prof = await wx.webExchange(code, { appid, secret });
      const target = q.userById.get(st.b);
      if (!target) return { ___redirect: withB('fail') };
      let ex = null;
      if (prof.unionid) ex = q.userByUnionid.get(prof.unionid);
      if (!ex && prof.openid) ex = q.userByWxOpenid.get(prof.openid);
      if (ex && ex.id !== st.b) return { ___redirect: withB('conflict') };
      q.userBindWx.run(prof.openid || null, prof.unionid || null, st.b);
      if (prof.avatar) q.userFillAvatar.run(prof.avatar, st.b);
      return { ___redirect: withB('ok') };
    } catch (e) { console.error('微信绑定失败:', e.message); return { ___redirect: withB('fail') }; }
  }
  try {
    const prof = await wx.webExchange(code, { appid, secret });
    const u = upsertWxUser(prof);
    evt(req, u.id, u.created_at >= now() - 5 ? 'signup' : 'login', 'wx');   // v63.4 微信网页登录此前不记事件
    setAuthCookie(res, jwtSign({ uid: u.id, tv: u.tok_ver }));
    return { ___redirect: withFlag('ok') };
  } catch (e) { console.error('微信登录失败:', e.message); return { ___redirect: withFlag('fail') }; }
}
// 谱库列表卡片元信息（类型/封面/小节数）——与编辑器 docType/ccCover 同源，供官网复刻同款卡片。
// 注：pubList 目前含 data 逐条解析；库规模大后可改存发布时快照的 type/cover 列避免每次解析。
/* 分类升级 P0（方案 docs/design-2026-11-taxonomy §十四）：服务端原有的谱类判定 isChoirOf / docTypeOf 删除，改读统一谱名表 PQ_KIND.docTypeOf
   （api/kindname.js，与编辑器 docType() 逐字节同一份规则）——卡片的 type / typeLabel / 谱种 / 分面一起由 KIND.pubKindOf 从同一份清洗＋migrate 副本算。
   此前两端各一份：v69.6 I6 只改了编辑器（没写分组、右手有词的老钢琴谱编辑器叫钢琴独奏谱、服务端 type 却是 vocal），显式分组全部失效的谱两端也不同 */
const arr = v => Array.isArray(v) ? v : [];   /* v67.6 收尾：坏谱（小节 / 声部 / 列 / 歌词不是数组）按空处理，不让一份谱拖垮列表 / 落地页 / 封面 */
/* v67.6 第二轮验收：类型安全取值——谱面 JSON 里的对象值（如 key:{"toString":1}、tempo:{"valueOf":1}）经 String() / + / > 转原始值会抛
   「Cannot convert object to primitive value」，此前一份这样的谱就让谱库列表 / 搜索 / 收藏 / 落地页 / 封面整页 500。只认字符串和有限数字，其余当空 */
const sStr = v => typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const sNum = v => typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : 0);
const sClamp = (v, a, b) => Math.max(a, Math.min(b, Math.trunc(sNum(v))));
function coverOf(d) {
  for (const m of arr(d.measures)) {
    const cs = arr(arr((m || {}).voxes)[0]).filter(c => c && typeof c === 'object' && (sNum(c.deg) > 0 || sStr(arr(c.lyrics)[0]).trim()));
    /* 第二轮验收（旧问题 S-4）：度数 0–7、高低八度点 ±3 夹紧——oct=1e6 曾让 cover.svg 生成 53MB、阻塞事件循环 1 秒 */
    if (cs.length) return cs.slice(0, 7).map(c => ({ deg: sClamp(c.deg, 0, 7), oct: sClamp(c.oct, -3, 3), ly: sStr(arr(c.lyrics)[0]).slice(0, 2) }));
  }
  return [];
}
/* 卡片里由谱面数据算出的那部分（谱类 / 谱名 / 小节数 / 封面 / 调号拍号速度 / 歌词段数）。
   v67.6 第二轮验收（性能）：统一谱名要先只读扫一遍整棵树看要不要清洗（kindname needsClean），200 份谱的列表比 v67.5 慢约 55%；
   已发布快照只在审核通过 / 重新发布时变，按「id＋发布时间＋快照内容摘要」缓存这一部分，JSON 解析也一起省掉——
   摘要（md5）而不是只看发布时间：admin.js scan-xss（另一个进程）刷新快照时保留原发布时间，内容变了缓存也得跟着换。
   缓存只放这几项小字段（不放整份谱），超过 5000 条整表清空（同 relCache） */
/* v69.3 曲库公版谱（seedLibrary）：scores.singer 列放作曲者（谱库按「舒伯特」搜得到），谱面里 singer 空、composer 有值——
   展示层认作「作曲」：列表 singer 置空并另给 composer，落地页 / 封面 / JSON-LD 写「X 作曲」，不再把作曲家写成「X 演唱」。
   谱面自己写了 singer（真有演唱者）或两者不同时照旧。 */
function creditOf(singer, composer, dsinger) {
  const s = String(singer || '').trim(), c = String(composer || '').trim();
  return { singer: c && s === c && !dsinger ? '' : s, composer: c };
}
const shapeCache = new Map();
function pubShapeData(row) {
  const ck = row.id + '|' + (row.updated_at || 0) + '|' + (typeof row.data === 'string' ? crypto.createHash('md5').update(row.data).digest('base64') : String(row.data));
  const hit = shapeCache.get(ck); if (hit) return hit;
  let d = {}; try { d = JSON.parse(row.data); } catch (_) {}
  if (!d || typeof d !== 'object') d = {};   // v67.6 收尾：data 为 null / 数字等非对象时按空谱（此前 d.measures 直接抛错）
  /* v60.6 卡片信息补全：谱种/小节数之外再给 调号·拍号·速度·歌词版数——
     卡片一眼能判断「这份谱能不能用」，不用点进去。thumb 为 1 时前端换真实缩图。 */
  const mea = arr(d.measures);
  /* v67.6 收尾：逐项兜底——坏谱只让自己这一张卡片退回默认（谱类 vocal / 谱名「曲谱」/ 无封面），不拖垮整页列表 */
  const safe = (fn, dflt) => { try { return fn(); } catch (_) { return dflt; } };
  /* 分类升级 P0：type / typeLabel / 谱种 pz·sub·inst·also / 分面 fx 由 KIND.pubKindOf 从同一份清洗＋migrate 副本一次算齐（各自兜底，见 api/kindname.js） */
  const pk = safe(() => KIND.pubKindOf(d), null) || { type: 'vocal', typeLabel: '曲谱', pz: 'jianpu', sub: 'gequ', inst: '', also: [], fx: null };
  const o = { type: pk.type, typeLabel: pk.typeLabel, pz: pk.pz, sub: pk.sub, inst: pk.inst, also: pk.also, fx: pk.fx, measures: safe(() => meaCountOf(d), mea.length), cover: safe(() => coverOf(d), []),
    key: sStr(d.key).slice(0, 6), tempo: sNum(d.tempo), beats: sNum(d.beats), unit: sNum(d.unit),
    /* v60.7 修字段名：歌词段数在 song 模型里叫 lyricLines（verses 不存在，此前恒为 0——
       「N 段词」信息条上线即死代码，复核实测抓出）；MAX_LYR=5，钳 9 仅防御脏数据 */
    verses: Math.max(0, Math.min(9, sNum(d.lyricLines))),
    composer: sStr(d.composer).trim().slice(0, 60), dsinger: !!sStr(d.singer).trim(),
    /* 分类升级 P1：变调夹（卡片与筛选抽屉「C调指法 · 夹2」）、建谱用途 intent（只认 PQ_KIND.INTENTS 里的值；艺考 / 师范专题与「儿歌」读它，P2a 起新建谱才写） */
    capo: Math.max(0, Math.min(12, Math.trunc(sNum(d.capo)))), intent: typeof d.intent === 'string' && KIND.INTENTS.indexOf(d.intent) >= 0 ? d.intent : '',
    /* v70.0 验收⑦：小调（song.mode＝'minor'，按关系大调记谱）——卡片调名写关系小调（《致爱丽丝》a 小调，此前写成「C 调」）；只认 'minor'，其余＝'' */
    mode: d.mode === 'minor' ? 'minor' : '' };
  if (shapeCache.size > 5000) shapeCache.clear();
  shapeCache.set(ck, o);
  return o;
}
function pubShape(row) {
  /* v67.6 第二轮验收：整行兜底——任何一份谱算卡片出错只让它自己退回默认卡，列表 / 搜索 / 收藏 / 点赞照常 200（此前 String(d.key) 等抛错整页 500） */
  let o;
  try { o = pubShapeData(row); }
  catch (_) { o = { type: 'vocal', typeLabel: '曲谱', pz: 'jianpu', sub: 'gequ', inst: '', also: [], fx: null, measures: 0, cover: [], key: '', tempo: 0, beats: 0, unit: 0, verses: 0, composer: '', dsinger: false, capo: 0, intent: '', mode: '' }; }
  const cr = creditOf(row.singer, o.composer, o.dsinger);
  const card = { id: row.id, title: row.title, singer: cr.singer, composer: cr.composer, author: row.author, updated_at: row.updated_at,
    /* 分类升级 P0：新谱种字段（旧 type 照旧返回、取值不变；P1 起谱库筛选读这几项）——pz / sub 主谱种 › 二级、inst 乐器身份、also 也出现在（'jianpu.gequ'…）、fx 分面（在末尾） */
    type: o.type, typeLabel: o.typeLabel, pz: o.pz, sub: o.sub, inst: o.inst, also: o.also, price: 0, measures: o.measures, cover: o.cover,
    /* v60.7 thumb 从 0/1 改传 thumb_at 时间戳：既当有无标志（truthy 判断不变），又给前端当
       缓存戳拼 ?v=——此前 URL 恒定 + max-age=86400，重新发布后卡片最长一整天吃陈图 */
    thumb: row.thumb_at || 0,
    key: o.key, tempo: o.tempo, beats: o.beats, unit: o.unit, verses: o.verses,
    capo: o.capo || 0, intent: o.intent || '',   /* 分类升级 P1：变调夹（「C调指法 · 夹2」）、建谱用途（专题 / 儿歌读它） */
    mode: o.mode || '',   /* v70.0 验收⑦：'minor'＝小调（卡片调名写关系小调），大调 / 未写＝''（只增字段） */
    /* v60.98 卡片带浏览/收藏数（产品指示：计数在谱库曲谱卡上显示；likes 一并透传备用） */
    views: +row.views || 0, likes: +row.likes || 0, favs: +row.favs || 0,
    fx: o.fx };   /* 分类升级 P0：分面放最后（嵌套对象，排在既有字段之后） */
  /* 期 1a §2.9 后台谱种覆盖（scores.kind_ovr）：合法时卡片 pz / sub 换成覆盖值，also 去掉与覆盖同一级的项和原主谱种；
     inst / fx / type / typeLabel 不动（谱名印在谱面上，后台不改）。套在 pubShapeData 之后——shapeCache 不受覆盖影响；没有覆盖的谱输出逐字节不变 */
  if (row.kind_ovr != null) { const ov = kindOvrOf(row.kind_ovr); if (ov) {
    const orig = card.pz + '.' + card.sub;
    card.also = arr(card.also).filter(x => String(x).split('.')[0] !== ov.pz && x !== orig);
    card.pz = ov.pz; card.sub = ov.sub;
  } }
  return card;
}
/* 期 1a §2.2 谱种 / 来源缓存的口径（与 pubShapeData 同一份推断、同样的兜底：解析失败按 {} → 简谱 › 歌曲） */
const SRC_VIA = ['mxl', 'midi', 'gp', 'arr'];   /* 与编辑器 srcNorm 的 SRC_VIA 同一张表 */
const SRC_NAMES = { mxl: 'MusicXML 导入', midi: 'MIDI 导入', gp: 'Guitar Pro 导入', arr: '智能配谱', lib: '官方曲库', native: '站内制作' };
function kindOvrOf(v) {
  if (v == null || v === '') return null;
  let o = v; if (typeof v === 'string') { try { o = JSON.parse(v); } catch (_) { return null; } }
  if (!o || typeof o !== 'object' || typeof o.pz !== 'string' || typeof o.sub !== 'string' || !o.pz || !o.sub) return null;
  return KIND.pzHas(o.pz, o.sub) ? { pz: o.pz, sub: o.sub } : null;
}
const dataObjOf = s => { let d = {}; try { d = JSON.parse(s); } catch (_) {} return d && typeof d === 'object' ? d : {}; };
function kindInfer(d) {
  let pk = null; try { pk = KIND.pubKindOf(d && typeof d === 'object' ? d : {}); } catch (_) {}
  return pk ? { pz: pk.pz, sub: pk.sub, typeLabel: pk.typeLabel } : { pz: 'jianpu', sub: 'gequ', typeLabel: '曲谱' };
}
function srcKindOf(id, d) {
  if (/^lib-/.test(String(id || ''))) return 'lib';
  const s = d && typeof d === 'object' && !Array.isArray(d) ? d.src : null;
  const v = s && typeof s === 'object' && !Array.isArray(s) ? s.via : '';
  return typeof v === 'string' && SRC_VIA.indexOf(v) >= 0 ? v : 'native';
}
/* 一行的生效谱种＋来源：覆盖合法 → 覆盖值，否则按草稿推断（d＝已解析的对象，或 data 字符串） */
function kindCalc(id, d, ovRaw) {
  const obj = typeof d === 'string' ? dataObjOf(d) : (d && typeof d === 'object' ? d : {});
  const ov = kindOvrOf(ovRaw), k = ov || kindInfer(obj);
  return { pz: k.pz || 'jianpu', sub: k.sub || 'gequ', src: srcKindOf(id, obj) };   /* 兜底保证非空：回填按 kind_pz IS NULL 找活，不能留在 NULL 里反复重试 */
}
/* v60.6 曲谱实例缩图：只收栅格图（webp/jpeg/png），按魔数硬校验后落库。
   收栅格不收 SVG 是安全取舍——SVG 同源直开会执行内嵌脚本，栅格没有脚本面。 */
const THUMB_MAX = 220 * 1024;
function decodeThumb(dataUrl) {
  const s = String(dataUrl || '');
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=\s]{64,})$/.exec(s);
  if (!m) throw new ApiError(400, '缩图格式不合法');
  let buf; try { buf = Buffer.from(m[2], 'base64'); } catch (_) { throw new ApiError(400, '缩图解码失败'); }
  if (!buf.length) throw new ApiError(400, '缩图为空');
  if (buf.length > THUMB_MAX) throw new ApiError(413, '缩图过大');
  /* v60.7 按整数逐字节精确比对：Node 的 'ascii' 解码会抹高位（0xD2→'R'），
     伪造高位字节可冒充 RIFF/WEBP 绕过魔数闸（复核实测复现过）；jpeg/png 分支本就精确 */
  const isWebp = buf.length > 12 && buf.readUInt32BE(0) === 0x52494646 && buf.readUInt32BE(8) === 0x57454250;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.toString('hex', 0, 8) === '89504e470d0a1a0a';
  const mime = isWebp ? 'image/webp' : isJpeg ? 'image/jpeg' : isPng ? 'image/png' : '';
  if (!mime || mime !== 'image/' + (m[1] === 'jpeg' ? 'jpeg' : m[1])) throw new ApiError(400, '缩图内容与声明格式不符');
  return { buf, mime };
}
const needScore = id => { const s = ID_RE.test(id) && q.scoreGet.get(id); if (!s) throw new ApiError(404, '谱面不存在'); return s; };
/* ---------- v60.0 平台管理：角色与审计 ----------
   role 三值：'user' / 'creator' / 'admin'（admin 天然包含创作者权限）。
   首个管理员只能在服务器上用 CLI 任命（node admin.js set-role <手机号> admin）——
   任何 HTTP 路径都无法自助提权，这是本模块的安全底线。 */
const isCreator = u => !!u && (u.role === 'creator' || u.role === 'admin');
const requireAdmin = u => { if (!u || u.role !== 'admin') throw new ApiError(403, '需要平台管理员权限'); return u; };
const needUser = id => { const u = q.userById.get(String(id || '')); if (!u) throw new ApiError(404, '用户不存在'); return u; };
/* 平台方案期 0（docs/plan-2026-12-admin.md §5.7）：审计与业务写同一事务——/api/admin/* 的写请求整体包在 tx() 里（见 HTTP 服务），
   这里**不再吞错**：审计写失败＝业务回滚、接口 500。请求来源（ip / ua）从请求上下文取，调用处不用改。 */
const reqCtx = new AsyncLocalStorage();
/* 期 1a §3.0：审计行自动带权限点 perm（路由表第 5 个元素，处理函数可按分支改写，如私有谱查看记 content.review）与请求 id req_id（批量各行共享） */
const ctxPerm = () => { const st = reqCtx.getStore(); return st && st.perm || null; };
const ctxReqId = () => { const st = reqCtx.getStore(); return st && st.reqId || null; };
function admPerm(p) { const st = reqCtx.getStore(); if (st) st.perm = p; }
function adminLog(adminId, action, target, detail, at) {   /* at：调用方取好的时间点（秒，缺省现取；审核修第 2 轮） */
  const st = reqCtx.getStore(), req = st && st.req;
  audit({ admin_id: adminId, action, target, detail, at, via: 'http',
    ip: req ? ipOf(req) : null, ua: req ? String(req.headers['user-agent'] || '') : null, perm: ctxPerm(), req_id: ctxReqId() });
}
/* 被拒的后台请求记 ok=0（跨站 / Content-Type 不对 / 越权）：只记已登录用户（匿名的 401 不落库，免得被刷表），
   单独写、失败只记日志——「记录拒绝」本身不能变成 500 */
/* v70.7 审核修：被拒审计限额——同一用户 60 秒滑动窗口内最多记 DENY_MAX 行（任何已登录用户的被拒请求都会走到这里，含 GET；
   不限额时一个普通用户就能刷爆 admin_logs、挤占后台审计首屏）。超出的只计数不落库；窗口在进程内存里（单进程服务） */
const DENY_MAX = 5, DENY_WIN = 60000, denyWin = new Map();
function denyAllow(uid) {
  const t = Date.now(), L = (denyWin.get(uid) || []).filter(x => t - x < DENY_WIN);
  if (L.length >= DENY_MAX) { denyWin.set(uid, L); return false; }
  L.push(t); denyWin.set(uid, L);
  if (denyWin.size > 5000) for (const [k, v] of denyWin) if (!v.length || t - v[v.length - 1] >= DENY_WIN) denyWin.delete(k);
  return true;
}
function auditDeny(user, req, status, why) {
  if (!user || !denyAllow(user.id)) return;
  try {
    audit({ admin_id: user.id, action: 'deny', target: req.method + ' ' + req.url.split('?')[0].slice(0, 120), detail: status + ' ' + String(why || '').slice(0, 120),
      via: 'http', ok: 0, ip: ipOf(req), ua: String(req.headers['user-agent'] || ''), perm: ctxPerm(), req_id: ctxReqId() });   /* 期 1a：路由匹配前就被闸拒掉的没有权限点（perm 为空） */
  } catch (e) { console.error('auditDeny', e.message); }
}
/* 平台方案期 0 §5.1 / §5.6 后台请求级防护（只对 /api/admin/*；全站其他接口与支付回调不受影响）：
   ① Host 必须是 www（nginx 另在 zhipu / puku / apex 上直接 404，见 deploy/pyq-api.conf）——子域出 XSS 也碰不到后台接口；
   ② Origin 存在时必须是 https://www.puyouquan.com；Sec-Fetch-Site 存在时必须 same-origin（GET 地址栏直开的 none 也放行）；
   ③ 非 GET 必须 Content-Type: application/json，否则 415（外域表单 / text/plain 的「简单请求」打不进来）。
   本地开发与测试（COOKIE_DOMAIN 置空）另放行 localhost / 127.0.0.1。 */
const ADMIN_HOST = String(process.env.ADMIN_HOST || 'www.puyouquan.com').toLowerCase();
const ADMIN_DEV = !COOKIE_DOMAIN;
const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i;
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i;
function adminGate(req) {
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== ADMIN_HOST && !(ADMIN_DEV && LOCAL_HOST_RE.test(host))) return [403, '平台管理只能在 ' + ADMIN_HOST + ' 使用'];
  const origin = req.headers.origin;
  if (origin !== undefined && origin !== 'https://' + ADMIN_HOST && !(ADMIN_DEV && LOCAL_ORIGIN_RE.test(origin))) return [403, '跨站请求已拒绝'];
  const sfs = req.headers['sec-fetch-site'];
  if (sfs !== undefined && sfs !== 'same-origin' && !(sfs === 'none' && req.method === 'GET')) return [403, '跨站请求已拒绝'];
  if (req.method !== 'GET' && req.method !== 'HEAD' && !/^application\/json\s*(;|$)/i.test(String(req.headers['content-type'] || ''))) return [415, '请求格式不对（需要 application/json）'];
  return null;
}
/* §5.6 管理写接口单独限流：每位登录用户每分钟 ADMIN_WRITE_RPM 次写（缺省 60；内存态，重启清零）——账号被盗时批量操作的上限 */
const ADMIN_WRITE_RPM = Math.max(1, +(process.env.ADMIN_WRITE_RPM || 60));
let admWinMin = 0; const admWrites = new Map();
function adminWriteQuota(user) {
  const m = Math.floor(Date.now() / 60000);
  if (m !== admWinMin) { admWinMin = m; admWrites.clear(); }
  const n = (admWrites.get(user.id) || 0) + 1; admWrites.set(user.id, n);
  if (n > ADMIN_WRITE_RPM) throw new ApiError(429, '后台写操作太频繁，请一分钟后再试');
}
/* 期 1a §3.13：批量按条数扣写额度——分发器已为本请求扣过 1 次，这里再扣 extra 次；额度不够 → 429、不扣、什么都不写 */
function adminWriteQuotaN(user, extra) {
  const m = Math.floor(Date.now() / 60000);
  if (m !== admWinMin) { admWinMin = m; admWrites.clear(); }
  const cur = admWrites.get(user.id) || 0;
  if (cur + extra > ADMIN_WRITE_RPM) throw new ApiError(429, '后台写操作太频繁，请一分钟后再试');
  admWrites.set(user.id, cur + extra);
}

/* ---------- v60.87 站内信 ----------
   notify 永不抛错——通知是主流程的旁路（审核照常生效，通知失败只记日志）；
   MSG_WIN=广播可见窗口 90 天（三条 SQL 口径一致，见 db.js msgList 注释）。 */
const MSG_WIN = 90 * 86400;
const notify = (userId, kind, title, body, link) => {
  try { q.msgAdd.run(userId, kind, String(title || '').slice(0, 80), String(body || '').slice(0, 2000), String(link || '').slice(0, 300), now()); }
  catch (e) { console.error('notify', e.message); }
};
/* 站内信 link 只认站内（相对路径或 *.puyouquan.com）——防管理号被盗后广播钓鱼外链。
   期 0 修补（§5.6）：原正则 ^\/ 放行了协议相对的 //evil.com/x 与浏览器当成 //evil.com 的 /\evil.com；
   相对路径改为「/ 后面不能再是 / 或 \」，绝对地址再用 URL 解析核对主机名以 puyouquan.com 结尾 */
const SITE_LINK = /^(\/(?![\/\\])|https:\/\/([a-z0-9-]+\.)*puyouquan\.com\/)/i;
function siteLinkOk(link) {
  const s = String(link || '');
  if (!SITE_LINK.test(s) || /[\x00-\x20\\]/.test(s)) return false;   /* 站内链接不含空白、控制字符与反斜杠 */
  if (s.charAt(0) === '/') return true;
  try { const h = new URL(s).hostname.toLowerCase(); return h === 'puyouquan.com' || h.endsWith('.puyouquan.com'); } catch { return false; }
}

/* ---------- v60.1 小程序换票（内存态，进程重启即清空——120s 有效期内的登录重来一次即可）----------
   一次性：consume 后立刻删除，重放拿不到第二次 Cookie。签发时顺带清过期票，上限兜住异常刷量。 */
/* v62.7 A6 相关推荐缓存：每首谱一份，10 分钟过期；上限兜内存 */
const relCache = new Map();
function pubRelatedCached(id, singer) {
  const k = id + '|' + singer, hit = relCache.get(k), t = Date.now();
  if (hit && hit.exp > t) return hit.rows;
  if (relCache.size > 5000) relCache.clear();
  const rows = q.pubRelated.all(id, singer);
  relCache.set(k, { rows, exp: t + 600000 });
  return rows;
}
/* v62.9 A4 ⑧：默认昵称不再用手机号后四位（公开署名会泄露号码片段），改随机 4 位字母数字 */
function randNick() { return '谱友' + crypto.randomBytes(3).toString('hex').slice(0, 4).toUpperCase(); }
const RESERVE_KINDS = new Set(['pack_kaobian']);
/* v70.3（基石方案 docs/plan-2026-11-foundation.md §6.1-2，负责人 2026-11-06「按建议推进」）：考编内容包撤下展示卡、不再接新预约。
   已有预约记录原样保留（再点一次照旧回 reserved，admin.js reserves 照常计数）；pack_kaobian 权益与后台命令不动 */
const RESERVE_CLOSED = new Set(['pack_kaobian']);
const REPORT_REASONS = new Set(['copyright', 'wrong', 'spam', 'illegal', 'other']);
const MINI_TICKET_TTL = 30;   // v62.6 A1c 120→30s：票据只用于「换到即进 web-view」这一跳，窗口越短越难被截获重放
/* v62.6 A1c 占位号合并确认票：手机号登录时发现微信身份挂在一个**有数据**的占位号上，不静默合并（v60.5 原则），
   发一张 10 分钟的确认票给小程序，用户在确认页点「合并」才执行 */
const mergeOffers = new Map();
function mergeOfferIssue(fromId, toId, wxIds) {
  const nowMs = Date.now();
  for (const [k, v] of mergeOffers) if (v.exp <= nowMs) mergeOffers.delete(k);
  if (mergeOffers.size > 2000) mergeOffers.clear();
  const t = crypto.randomBytes(24).toString('base64url');
  mergeOffers.set(t, { fromId, toId, wxIds, exp: nowMs + 600000 });
  return t;
}
const miniTickets = new Map();
function miniTicketIssue(uid) {
  const nowMs = Date.now();
  for (const [k, v] of miniTickets) if (v.exp <= nowMs) miniTickets.delete(k);
  if (miniTickets.size > 5000) miniTickets.clear();            // 异常刷量兜底：宁可让在途票失效也不涨内存
  const t = crypto.randomBytes(24).toString('base64url');
  miniTickets.set(t, { uid, exp: nowMs + MINI_TICKET_TTL * 1000 });
  return t;
}
function miniTicketConsume(t) {
  const v = miniTickets.get(String(t || ''));
  if (!v) return null;
  miniTickets.delete(String(t));                               // 用一次即焚（先删再判过期，过期票也不留）
  return v.exp > Date.now() ? v.uid : null;
}

/* ---------- 已发布谱的最小 SSR（title/description/og:image + JSON-LD，可被搜索引擎收录）----------
   动机：交互观看页 zhipu/?pub=ID 是纯前端渲染，爬虫抓到的是空壳；发布谱因此无法被搜索/微信收录。
   方案：/pub/:id 由本服务端出一张「可爬 + 可分享」的落地页（含元数据与静态谱面信息），真人再跳观看页；
   /pub/:id/cover.svg 出一张品牌封面供 og:image。三站 vhost 均 include 本 snippet，canonical 统一指向 puku 去重。*/
/* v67.6 谱名同步（新建流程方案 docs/design-2026-10e，拍板 4 / 5）：谱库卡片 typeLabel、SSR 落地页标题 / 描述 / 面包屑、og 封面的谱名
   改读统一谱名表 api/kindname.js（与编辑器 muse-tab/index.html 内联的 PQ_KIND 逐字节同一份：吉他弹唱谱 / 钢琴伴奏歌谱 / 五线谱旋律 /
   教学对照谱（含伴奏）…）——同一份谱在编辑器、观看页、分享卡、谱库卡片、落地页叫法一致。只改显示名：谱类 type（docTypeOf）、筛选维度、已存数据不动。
   原 TYPE_CN_SSR / TYPE_FULL_SSR 两张旧表随之退役。脏数据推断失败回落「曲谱」（不让一份坏谱拖垮整页列表）。 */
function typeLabelOf(d) {
  /* v67.6 收尾：按观看页看到的谱推断（先按 sanitizeUntrusted 口径清洗、非 v3 按 migrate）——恶意 / 老格式数据两端同名；打不开或推断出错回落「曲谱」 */
  return KIND.pubNameOf(d);
}
const escHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PUB_CANON = process.env.PUB_CANON || 'https://puku.puyouquan.com';   // canonical/og 主机（去重用）
const VIEW_HOST = process.env.VIEW_HOST || 'https://zhipu.puyouquan.com';  // 真人交互观看页主机
const SITE_HOST = process.env.SITE_HOST || 'https://www.puyouquan.com';    // v62.0 官网主机（课程页所在）
/* v61.7 百度主动推送（收录提速）：谱面上架（直发/过审）时把落地页 URL 推给百度站长平台。
   token 走服务器环境变量 BAIDU_PUSH_TOKEN（凭据不入代码/仓库），未配置即静默跳过；
   旁路 fire-and-forget：推送失败只记日志，绝不影响发布主流程。 */
const BAIDU_PUSH_TOKEN = process.env.BAIDU_PUSH_TOKEN || '';
function baiduPush(ids) {
  if (!BAIDU_PUSH_TOKEN || !ids.length) return;
  try {
    fetch(`http://data.zz.baidu.com/urls?site=${encodeURIComponent(PUB_CANON)}&token=${encodeURIComponent(BAIDU_PUSH_TOKEN)}`, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: ids.map(id => `${PUB_CANON}/pub/${id}`).join('\n'),
      signal: AbortSignal.timeout(8000),
    }).then(r => r.text()).then(t => console.log('[baidu-push]', ids.length, '条：', t.slice(0, 160)))
      .catch(e => console.error('[baidu-push]', e.message));
  } catch (e) { console.error('[baidu-push]', e.message); }
}
/* v61.7 收录加厚：落地页可爬正文的歌词节选与和弦进行（薄内容+秒跳转会被当「桥页」拒收） */
function lyricExcerpt(d, cap) {
  let out = '', hy = -1;
  arr(d.measures).forEach(m => arr((m || {}).voxes).forEach((cols, vi) => { for (const c of arr(cols)) {
    if (out.length >= cap) return;
    const w = sStr(arr((c || {}).lyrics)[0]).trim();   /* 第二轮验收：对象歌词不再露出「[object Object]」，也不抛错 */
    if (w) {
      /* v69.3 西文歌词按音节一格一个（曲库公版谱）：前后都是拉丁字母时补空格，不再连成「AveMaria!Jungfraumild!」；中文照旧直接相连
         v69.8 A（复核 T10）上一个音节（同一声部）带连字符位（col.syl[0] & 1）：同一个词，不补空格（A-ve Ma-ri-a → Ave Maria）；没有 syl 的谱输出不变 */
      if (out && hy !== vi && /[\p{Script=Latin}\d’'.,;:!?)]$/u.test(out) && /^[\p{Script=Latin}\d(¿¡"‘“]/u.test(w)) out += ' ';
      out += w;
      const sy = arr((c || {}).syl)[0];
      hy = (typeof sy === 'number' && (sy & 1)) ? vi : -1;
    }
  } }));
  return out.length > cap ? out.slice(0, cap) : out;
}
function chordSeq(d, cap) {
  const seq = [];
  for (const m of arr(d.measures)) for (const cols of arr((m || {}).voxes)) for (const c of arr(cols)) {
    if (!c) continue;
    const names = [];
    if (typeof c.chord === 'string' && c.chord.trim()) names.push(c.chord.trim());
    if (Array.isArray(c.chords)) for (const x of c.chords) {
      const n = sStr(x && (typeof x === 'string' ? x : x.name));
      if (n.trim()) names.push(n.trim());
    }
    for (const n of names) { if (seq[seq.length - 1] !== n) seq.push(n); if (seq.length >= cap) return seq; }
  }
  return seq;
}
/* v69.6（复核 F7）落地页小节数＝编辑器 meaNoBuild 印出来的号数（谱面小节号、观看页「N 小节」同口径）：弱起首小节不计；
   源谱被拆成两半的一个小节（相邻两个 irr 小节拍号相同、各行最长实际时值相加正好一整小节）后一半不计——骊歌 23 个小节对象印 20 个号。
   时值口径同编辑器 beatsOf：(4/dur)×附点（1.5 / 双附点 1.75）×连音（tupM/tup；tup=1 旧数据＝3，缺省 M：3→2、其余→4）×(unit/4) */
function meaCountOf(d) {
  const ms = arr(d && d.measures), N = ms.length;
  try {
    const met = i => ({ b: sNum(ms[i] && ms[i].beats) || sNum(d.beats) || 4, u: sNum(ms[i] && ms[i].unit) || sNum(d.unit) || 4 });
    const bOf = (c, u) => { if (!c || typeof c !== 'object') return 0; const t = c.tup === 1 ? 3 : sNum(c.tup), m = sNum(c.tupM) || (t === 3 ? 2 : 4);
      return (4 / sNum(c.dur)) * (c.dotted === 2 ? 1.75 : c.dotted ? 1.5 : 1) * (t ? m / t : 1) * (u / 4); };
    const act = i => { const u = met(i).u; let mx = 0;
      [...arr(ms[i].tabs), ...arr(ms[i].voxes)].forEach(cols => { const b = arr(cols).reduce((a, c) => a + bOf(c, u), 0); if (b > mx) mx = b; });
      return mx; };
    const skip = new Array(N).fill(false);
    for (let i = 1; i < N; i++) {
      if (skip[i - 1] || (i - 1 === 0 && d.pickup)) continue;
      if (!ms[i - 1] || !ms[i] || ms[i - 1].irr !== 1 || ms[i].irr !== 1) continue;
      const A = met(i - 1), B = met(i); if (A.b !== B.b || A.u !== B.u) continue;
      const a = act(i - 1), b = act(i);
      if (a > 1e-4 && b > 1e-4 && Math.abs(a + b - A.b) < 1e-3) skip[i] = true;
    }
    let n = 0; for (let i = 0; i < N; i++) { if (i === 0 && d.pickup) continue; if (!skip[i]) n++; }
    return n;
  } catch (_) { return N; }
}
/* v69.6 落地页调号写法同编辑器页头 keyLabel：1=♭B / 1=♯F（GB 简谱惯例，此前写 1=Bb） */
const keyLbl = k => { k = String(k || ''); return (k.length === 2 && (k[1] === 'b' || k[1] === '#')) ? (k[1] === 'b' ? '♭' : '♯') + k[0] : k; };
function pubMeta(row) {
  let d = {}; try { d = JSON.parse(row.data); } catch (_) {}
  if (!d || typeof d !== 'object') d = {};   // v67.6 收尾：data 为 null / 数字等非对象时按空谱（此前 d.measures 直接抛错）
  const title = (row.title || '').trim() || '未命名曲谱';
  let typeCn = '曲谱'; try { typeCn = typeLabelOf(d); } catch (_) {}   /* v60.81 细分标签：吉他弹唱谱/简谱歌谱… */
  const nMea = meaCountOf(d);
  const { singer, composer } = creditOf(row.singer, sStr(d.composer).slice(0, 60), !!sStr(d.singer).trim());
  const author = (row.author || '').trim() || '谱友圈';
  const desc = `《${title}》${composer ? composer + '作曲 · ' : ''}${singer ? singer + '演唱 · ' : ''}${author}制谱 · ${typeCn}${nMea ? ' · 共' + nMea + '小节' : ''}。在谱友圈在线观看、即时移调、播放跟谱，也可免费制谱下载。`;
  const safe = (fn, dflt) => { try { return fn(); } catch (_) { return dflt; } };   /* 第二轮验收：落地页 / 封面同卡片口径逐项兜底 */
  return { id: row.id, title, typeCn, nMea, singer, composer, author, desc, who: (row.singer || '').trim(), cover: safe(() => coverOf(d), []), thumb: row.thumb_at || 0,
    key: sStr(d.key).slice(0, 6), beats: sNum(d.beats), unit: sNum(d.unit), tempo: sNum(d.tempo),
    lyric: safe(() => lyricExcerpt(d, 140), ''), chords: safe(() => chordSeq(d, 16), []) };
}
function pubSsrHtml(row, related, from) {
  const p = pubMeta(row), canon = `${PUB_CANON}/pub/${p.id}`;
  /* v60.6 og:image 优先用真实谱面缩图（栅格）：微信/微博等抓取端对 SVG 支持参差，
     且真谱面比品牌封面更能说明这首谱长什么样；没生成过缩图的老谱仍回落 cover.svg。
     v60.7 拼 ?v=thumb_at 当缓存戳：URL 恒定 + max-age=86400 会让重新发布后的分享图吃一整天陈图 */
  const img = p.thumb ? `${PUB_CANON}/api/pub/${p.id}/thumb?v=${p.thumb}` : `${canon}/cover.svg`;
  /* v58.5 观看页驻 puku 域（用户要求分享链路地址栏全程 puku）：跳 site/kanpu.html（发布落位时
     由编辑器单文件复制而来），不再跳 zhipu；免费制谱 CTA 仍指 zhipu 编辑器 */
  /* v63.4 A7 分享渠道 ?f= 原样带进观看页（观看页据此记 share_open）；canonical 不带，避免同谱多 URL 分散收录 */
  const viewUrl = `${PUB_CANON}/kanpu.html?pub=${encodeURIComponent(p.id)}${from ? '&f=' + from : ''}`;
  const who = p.who;   /* 标题照旧带 singer 列原值（曲库公版谱这一列就是作曲者），其余谱的标题与 v69.2 逐字节相同 */
  const pageTitle = `${p.title}${who ? ' · ' + who : ''} ${p.typeCn} - 谱友圈谱库`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'MusicComposition',
    name: p.title, url: canon, image: img, description: p.desc,
    composer: { '@type': 'Person', name: p.composer || p.author }, inLanguage: 'zh-CN',
  };
  if (p.singer) ld.recordedAs = { '@type': 'MusicRecording', name: p.title, byArtist: { '@type': 'MusicGroup', name: p.singer } };
  const jsonLd = JSON.stringify(ld).replace(/</g, '\\u003c');
  const coverRow = p.cover.map(c => `<b>${escHtml(c.deg || 0)}</b>${c.ly ? '<i>' + escHtml(c.ly) + '</i>' : ''}`).join('');
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(pageTitle)}</title>
<meta name="description" content="${escHtml(p.desc)}">
<link rel="canonical" href="${escHtml(canon)}">
<meta property="og:type" content="music.song">
<meta property="og:title" content="${escHtml(p.title + (who ? ' · ' + who : ''))}">
<meta property="og:description" content="${escHtml(p.desc)}">
<meta property="og:url" content="${escHtml(canon)}">
<meta property="og:image" content="${escHtml(img)}">
<meta property="og:site_name" content="谱友圈谱库">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${jsonLd}</script>
<style>
:root{--ink:#141414;--muted:#5c5b73;--accent:#5b4cf0;--paper:#fdfdff;--border:#e1e0ec}
*{box-sizing:border-box}body{margin:0;font:16px/1.7 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--ink);background:var(--paper)}
.wrap{max-width:680px;margin:0 auto;padding:40px 20px;text-align:center}
.brand{color:var(--muted);font-size:13px;letter-spacing:.1em}
h1{font-size:28px;margin:.4em 0 .2em}.meta{color:var(--muted);margin-bottom:1.4em}
.cover{font-size:26px;color:var(--accent);margin:1em 0;line-height:2.2}.cover b{font-family:Georgia,serif;margin:0 .12em;font-weight:600}.cover i{font-style:normal;font-size:14px;color:var(--muted);margin-right:.4em}
.cta{display:inline-block;margin:1em .4em;padding:12px 28px;border-radius:24px;background:var(--accent);color:#fff;text-decoration:none;font-weight:600}
.cta.ghost{background:transparent;color:var(--accent);border:1px solid var(--accent)}
.tip{color:var(--muted);font-size:13px;margin-top:1.6em}a{color:var(--accent)}
.crumbs{font-size:13px;color:var(--muted);margin-bottom:1.2em}.crumbs a{color:var(--muted)}
.lyr,.chords{font-size:14px;color:var(--muted);max-width:520px;margin:1.1em auto 0;line-height:1.9}
.lyr b,.chords b{color:var(--ink);font-weight:600;margin-right:.4em}
.rel{margin-top:2.4em;padding-top:1.4em;border-top:1px solid var(--border);text-align:left}
.rel b{display:block;text-align:center;margin-bottom:.7em;color:var(--ink)}
.rel ul{list-style:none;margin:0;padding:0;columns:2;column-gap:24px;font-size:14px;line-height:2}
.rel a{color:var(--muted)}.rel a:hover{color:var(--accent)}
</style></head><body>
<div class="wrap">
<div class="brand">谱友圈 · 谱库</div>
<div class="crumbs"><a href="${escHtml(PUB_CANON)}/pub/">谱库目录</a> › ${escHtml(p.typeCn)}</div>
<h1>${escHtml(p.title)}</h1>
<div class="meta">${p.composer ? escHtml(p.composer) + ' 作曲 · ' : ''}${p.singer ? escHtml(p.singer) + ' 演唱 · ' : ''}${escHtml(p.author)} 制谱 · ${escHtml(p.typeCn)}${p.nMea ? ' · 共 ' + p.nMea + ' 小节' : ''}${p.key ? ' · 1=' + escHtml(keyLbl(p.key)) : ''}${p.beats && p.unit ? ' · ' + p.beats + '/' + p.unit : ''}${p.tempo ? ' · ♩=' + p.tempo : ''}</div>
${coverRow ? '<div class="cover">' + coverRow + '</div>' : ''}
<a class="cta" href="${escHtml(viewUrl)}">▶ 在线观看 / 移调 / 跟谱</a>
<a class="cta ghost" href="${escHtml(VIEW_HOST)}/">免费制谱</a>
${p.lyric ? '<p class="lyr"><b>歌词节选</b>' + escHtml(p.lyric) + '…</p>' : ''}
${p.chords.length ? '<p class="chords"><b>和弦进行</b>' + p.chords.map(escHtml).join(' · ') + '</p>' : ''}
${(related || []).length ? '<div class="rel"><b>相关曲谱</b><ul>' + related.map(r =>
    `<li><a href="${escHtml(PUB_CANON)}/pub/${escHtml(r.id)}">${escHtml((r.title || '未命名曲谱') + (r.singer ? ' - ' + r.singer : ''))}</a></li>`).join('') + '</ul></div>' : ''}
<p class="tip">点上方按钮进入在线观看：即时移调 · 变速循环 · 跟谱播放。<br>谱友圈 —— 专业曲谱平台 · 出版级在线制谱</p>
</div>
</body></html>`;
}
/* ---------- v62.0 课程独立页（产品指示：每门课程打开进入独立页面）----------
   /course/<id>：服务端渲染的课程落地页——真实 URL、可分享、可被搜索引擎收录（课程正文本来只存在于
   前端 JSON 里，爬虫读不到）。真人点 CTA 进 kecheng.html?c=<id> 学习（不做自动跳转，v61.7 桥页教训）。
   /course/：全部已发布课程的目录页。 */
const CRS_INST_CN = { guitar: '吉他', piano: '钢琴', uku: '尤克里里', vocal: '唱歌/视唱', theory: '乐理/识谱', kids: '幼儿启蒙', other: '综合' };
function courseShape(row) {
  let d = {}; try { d = JSON.parse(row.data || '{}'); } catch (_) {}
  const chs = d.chapters || [];
  const secs = chs.reduce((a, ch) => a.concat((ch.sections || []).map(s => ({ ch, s }))), []);
  const nQ = secs.reduce((a, x) => a + (((x.s.test || {}).items) || []).length, 0);
  return { id: row.id, title: (row.title || '').trim() || '未命名课程', subtitle: (row.subtitle || '').trim(),
    intro: (row.intro || '').trim(), level: (row.level || '').trim(), weeks: row.weeks | 0,
    inst: CRS_INST_CN[row.instrument] || '', emoji: d.emoji || '🎼', chapters: chs, nSec: secs.length, nQuiz: nQ };
}
/* 小节学习块里的纯文本节选——给爬虫与摘要用（谱例/图片/视频块跳过） */
function courseTextOf(sec, cap) {
  let out = '';
  for (const b of (((sec.learn || {}).blocks) || [])) {
    if (b && b.t === 'text' && b.md) out += String(b.md).replace(/[#>*`\-]/g, '').replace(/\[\[(.*?)\]\]/g, '$1').replace(/\s+/g, ' ').trim() + ' ';
    if (out.length >= cap) break;
  }
  return out.slice(0, cap).trim();
}
function courseSsrHtml(row) {
  const c = courseShape(row), canon = `${SITE_HOST}/course/${c.id}`;
  const learnUrl = `${SITE_HOST}/kecheng.html?c=${encodeURIComponent(c.id)}`;
  const desc = c.intro || `${c.title}：${c.subtitle}`;
  const pageTitle = `${c.title}${c.subtitle ? ' · ' + c.subtitle : ''} - 谱友圈学习`;
  const ld = { '@context': 'https://schema.org', '@type': 'Course', name: c.title, url: canon,
    description: desc, inLanguage: 'zh-CN', isAccessibleForFree: true,
    provider: { '@type': 'Organization', name: '谱友圈', url: SITE_HOST },
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: 'P' + Math.max(1, c.weeks) + 'W' } };
  const chapHtml = c.chapters.map((ch, i) => {
    const secs = (ch.sections || []);
    return `<section class="ch"><h2><span class="no">第 ${i + 1} 章</span>${escHtml(ch.title || '')}</h2>`
      + (ch.goal ? `<p class="goal">${escHtml(ch.goal)}</p>` : '')
      + (secs.length ? '<ol class="secs">' + secs.map((s, j) => `<li><b>${i + 1}.${j + 1}　${escHtml(s.title || '')}</b>`
          + `<span class="meta">${(((s.test || {}).items) || []).length} 题测试${(s.practice || {}).checkin ? ' · 练习打卡' : ''}</span>`
          + (courseTextOf(s, 90) ? `<p>${escHtml(courseTextOf(s, 90))}…</p>` : '') + '</li>').join('') + '</ol>'
        : ((ch.points || []).length ? '<ul class="pts">' + ch.points.map(p => `<li>${escHtml(p)}</li>`).join('') + '</ul>' : ''))
      + '</section>';
  }).join('');
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(pageTitle)}</title>
<meta name="description" content="${escHtml(desc.slice(0, 150))}">
<link rel="canonical" href="${escHtml(canon)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escHtml(c.title)}">
<meta property="og:description" content="${escHtml(desc.slice(0, 150))}">
<meta property="og:url" content="${escHtml(canon)}">
<meta property="og:image" content="${SITE_HOST}/og.png">
<meta property="og:site_name" content="谱友圈">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
:root{--ink:#1b1a2e;--muted:#5c5b73;--accent:#5b4cf0;--bg:#f4f4f9;--panel:#ffffff;--border:#e1e0ec}
*{box-sizing:border-box}body{margin:0;font:16px/1.8 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--ink);background:var(--bg)}
.wrap{max-width:760px;margin:0 auto;padding:38px 20px 60px}
.crumbs{font-size:13px;color:var(--muted);margin-bottom:18px}.crumbs a{color:var(--muted)}
h1{font-size:30px;margin:.2em 0 .3em;letter-spacing:1px}
.sub{color:var(--muted);margin:0 0 14px}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
.chips i{font-style:normal;font-size:12.5px;color:var(--muted);border:1px solid var(--border);border-radius:20px;padding:4px 12px;background:var(--panel)}
.intro{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:16px 18px;font-size:14.5px;margin-bottom:22px}
.cta{display:inline-block;margin:0 0 30px;padding:13px 32px;border-radius:26px;background:var(--accent);color:#fff;text-decoration:none;font-weight:700}
.ch{margin-bottom:26px}
.ch h2{font-size:18px;margin:0 0 6px;display:flex;align-items:center;gap:10px}
.no{font-size:12px;font-weight:700;color:#4a3ad6;background:rgba(91,76,240,.10);border-radius:6px;padding:3px 9px}
.goal{font-size:14px;color:var(--muted);margin:0 0 10px}
.secs{margin:0;padding-left:1.3em}.secs li{margin:.5em 0;font-size:14.5px}
.secs b{font-weight:600}.secs .meta{font-size:12.5px;color:var(--muted);margin-left:10px}
.secs p{margin:.2em 0 0;font-size:13.5px;color:var(--muted)}
.pts{margin:0;padding-left:1.3em;font-size:14px;color:var(--muted)}
.foot{margin-top:34px;padding-top:18px;border-top:1px solid var(--border);font-size:13px;color:var(--muted)}
.foot a{color:var(--muted);margin-right:16px}
a{color:var(--accent)}
</style></head><body><div class="wrap">
<div class="crumbs"><a href="${SITE_HOST}/">谱友圈</a> › <a href="${SITE_HOST}/course/">学习课程</a> › ${escHtml(c.title)}</div>
<h1>${escHtml(c.emoji)} ${escHtml(c.title)}</h1>
<p class="sub">${escHtml(c.subtitle)}</p>
<div class="chips"><i>免费</i>${c.level ? `<i>${escHtml(c.level)}</i>` : ''}${c.inst ? `<i>${escHtml(c.inst)}</i>` : ''}<i>${c.weeks} 周 · ${c.chapters.length} 章${c.nSec ? ' · ' + c.nSec + ' 小节' : ''}</i>${c.nQuiz ? `<i>${c.nQuiz} 道闯关题</i>` : ''}</div>
${c.intro ? `<div class="intro">${escHtml(c.intro)}</div>` : ''}
<a class="cta" href="${escHtml(learnUrl)}">开始学习 →</a>
${chapHtml}
<div class="foot"><a href="${SITE_HOST}/course/">全部课程</a><a href="${SITE_HOST}/">谱库找谱</a><a href="${VIEW_HOST}/">免费在线制谱</a></div>
</div></body></html>`;
}
function courseIndexHtml(rows) {
  const items = rows.map(r => {
    const c = courseShape(r);
    return `<li><a href="${SITE_HOST}/course/${escHtml(c.id)}"><b>${escHtml(c.emoji)} ${escHtml(c.title)}</b></a>`
      + `<span class="m">${escHtml(c.subtitle)}</span>`
      + `<span class="m2">${c.weeks} 周 · ${c.chapters.length} 章${c.nSec ? ' · ' + c.nSec + ' 小节' : ''}${c.nQuiz ? ' · ' + c.nQuiz + ' 题' : ''}</span></li>`;
  }).join('');
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>学习课程（共 ${rows.length} 门）- 谱友圈</title>
<meta name="description" content="谱友圈官方自制课程，全部免费：认识简谱、民谣吉他启蒙、幼儿音乐启蒙——每个小节都是「学习 + 练习打卡 + 闯关测试」的完整闭环。">
<link rel="canonical" href="${SITE_HOST}/course/">
<style>
body{margin:0;font:16px/1.8 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#1b1a2e;background:#f4f4f9}
.wrap{max-width:720px;margin:0 auto;padding:38px 20px 60px}
h1{font-size:26px;margin:.3em 0 1em}
ul{list-style:none;margin:0;padding:0}
li{background:#ffffff;border:1px solid #e1e0ec;border-radius:12px;padding:15px 18px;margin-bottom:12px}
a{color:#5b4cf0;text-decoration:none}a:hover{text-decoration:underline}
b{font-size:17px}.m,.m2{display:block;font-size:13.5px;color:#5c5b73}.m2{font-size:12.5px;margin-top:4px}
.foot{margin-top:26px;font-size:13px;color:#5c5b73}.foot a{color:#5c5b73;margin-right:16px}
</style></head><body><div class="wrap">
<h1>学习课程（共 ${rows.length} 门）</h1>
<ul>${items}</ul>
<div class="foot"><a href="${SITE_HOST}/kecheng.html">进入学习页</a><a href="${SITE_HOST}/">谱友圈首页</a></div>
</div></body></html>`;
}
function pubCoverSvg(row) {
  const p = pubMeta(row);
  const W = 1200, H = 630;
  const notes = p.cover.slice(0, 7);
  const cw = 120, x0 = W / 2 - (notes.length - 1) * cw / 2, cy = 400;
  const dot = (cx, y, n) => Array.from({ length: Math.max(0, Math.min(3, n | 0)) }, (_, i) => `<circle cx="${cx}" cy="${y + (y < cy ? -i * 14 : i * 14)}" r="4" fill="#5b4cf0"/>`).join('');   /* 第二轮验收：最多 3 个点 */
  const noteSvg = notes.map((c, i) => {
    const cx = x0 + i * cw;
    const up = (c.oct || 0) > 0 ? dot(cx, cy - 78, c.oct) : '';
    const dn = (c.oct || 0) < 0 ? dot(cx, cy + 20, -c.oct) : '';
    const ly = c.ly ? `<text x="${cx}" y="${cy + 70}" font-size="30" fill="#5c5b73" text-anchor="middle">${escHtml(c.ly)}</text>` : '';
    return `${up}<text x="${cx}" y="${cy}" font-family="Georgia,serif" font-size="88" fill="#141414" text-anchor="middle">${escHtml(c.deg || 0)}</text>${dn}${ly}`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#fdfdff"/>
<rect x="0" y="0" width="${W}" height="10" fill="#5b4cf0"/>
<text x="${W / 2}" y="120" font-size="30" fill="#5c5b73" text-anchor="middle" letter-spacing="6">谱友圈 · 谱库</text>
<text x="${W / 2}" y="210" font-size="72" font-weight="700" fill="#141414" text-anchor="middle">${escHtml(p.title.slice(0, 16))}</text>
<text x="${W / 2}" y="270" font-size="34" fill="#5c5b73" text-anchor="middle">${escHtml((p.singer ? p.singer + ' 演唱 · ' : p.composer ? p.composer + ' 作曲 · ' : '') + p.typeCn + (p.nMea ? ' · ' + p.nMea + ' 小节' : ''))}</text>
${noteSvg}
<text x="${W / 2}" y="580" font-size="28" fill="#5b4cf0" text-anchor="middle">扫码或点击 · 在线观看 / 移调 / 跟谱 · puyouquan.com</text>
</svg>`;
}

/* ---------- 路由表 ---------- */
// [method, 正则, 需登录, handler(m, body, user, req, res) -> 返回对象或 {___status, ...}]
/* v61.8/v62.0 课程发布校验（章节非空、闯关题/小节测试题结构合法）。v63.3 A5 ④（评审团 P1-33）抽成函数：
   此前只在 publish 时执行——已发布课程走 PUT 保存就能把坏题直接上线，学员卡死在本节、后续章节全锁。
   现在「发布」与「保存已发布课程」同一道闸；草稿照旧随便存。 */
function courseCheck(data) {
  const chs = (data && data.chapters) || [];
  if (!chs.length) throw new ApiError(400, '没有章节的课程不能发布');
  const badQ = (t) => !t || typeof t !== 'object' || !String(t.q || '').trim()
    || !Array.isArray(t.opts) || t.opts.length < 2 || t.opts.length > 4
    || !Number.isInteger(t.a) || t.a < 0 || t.a >= t.opts.length;
  chs.forEach((ch, i) => {
    const qz = ch && ch.quiz;
    if (qz != null) {
      if (!Array.isArray(qz)) throw new ApiError(400, '第 ' + (i + 1) + ' 章闯关题格式不对（需为数组）');
      qz.forEach((t, j) => {
        if (badQ(t)) throw new ApiError(400, '第 ' + (i + 1) + ' 章第 ' + (j + 1) + ' 题不完整：需题干、2-4 个选项、有效答案序号');
      });
    }
    /* v62.0 2.0 小节结构同款校验：此前只校章级 quiz，小节里的 test.items 一条不校验就能发布，
       坏题会让学员在闯关处卡死（前端清单挡不住直接打 API）。 */
    const secs = (ch && ch.sections) || [];
    if (secs.length && !Array.isArray(secs)) throw new ApiError(400, '第 ' + (i + 1) + ' 章小节格式不对（需为数组）');
    secs.forEach((s, k) => {
      const where = '第 ' + (i + 1) + '.' + (k + 1) + ' 节';
      if (!s || typeof s !== 'object' || !String(s.title || '').trim()) throw new ApiError(400, where + '缺标题');
      const items = ((s.test || {}).items) || [];
      if (!Array.isArray(items)) throw new ApiError(400, where + '测试题格式不对（需为数组）');
      items.forEach((t, j) => {
        if (badQ(t)) throw new ApiError(400, where + '第 ' + (j + 1) + ' 题不完整：需题干、2-4 个选项、有效答案序号');
      });
    });
  });
}

/* v63.4 A7 ⑤ 去重漏斗与留存：访客键＝user_id（登录后）否则 anon_id；同一 anon 一旦与账号缝合（任一事件同时带两者），
   其登录前的匿名事件也归到该账号——「访问→注册→使用」才算同一个人。
   北极星：近 7 天产生过任一成品事件（EVENT_DONE）的去重人数；D1/D7：按首次出现日分组，次日/第 7 天仍有事件的比例
   （只统计已过观察期的分组，近 21 天窗口）。纯内存聚合，事件表规模大后改物化表。 */
function eventMetrics() {
  const t = now(), day = x => Math.floor(x / 86400);
  const rows = q.eventScan.all(t - 21 * 86400);
  const link = {};
  rows.forEach(r => { if (r.user_id && r.anon_id) link[r.anon_id] = r.user_id; });
  const key = r => r.user_id || (r.anon_id && link[r.anon_id]) || (r.anon_id ? 'a:' + r.anon_id : null);
  const days = new Map(), done = new Set();
  rows.forEach(r => {
    const k = key(r); if (!k) return;
    if (!days.has(k)) days.set(k, new Set());
    days.get(k).add(day(r.created_at));
    if (EVENT_DONE.includes(r.name) && r.created_at > t - 7 * 86400) done.add(k);
  });
  const today = day(t), ret = n => { let base = 0, back = 0;
    days.forEach(ds => { const first = Math.min(...ds); if (first > today - n) return; base++; if (ds.has(first + n)) back++; });
    return { base, back, rate: base ? Math.round(back * 1000 / base) / 10 : null }; };
  return { north7: done.size, visitors7: [...days.values()].filter(ds => Math.max(...ds) > today - 7).length, d1: ret(1), d7: ret(7) };
}

/* v68.2 后台「界面」一行（计划 §5.3）：7 日内用过「排版」/「输出」的人数（ui_cmd 的 meta＝mode:engrave / mode:output，按人去重）÷ 7 日编辑访客（编辑器 zhipu 的 visit，按人去重）。
   人＝账号，未登录按匿名标识（与漏斗 eventStatsU 同口径） */
/* v68.2 收尾 ENG-6：「编辑访客」（zhipu 的 visit）把手机（没有排版 / 输出两步）、旧版布局（不发 ui_cmd）、只开了启动台的人都算进来，模式使用率会系统性偏低——
   另给一个分母 flow＝7 日内有过任何界面命令（ui_cmd，只有新外壳会发；桌面新用户首日几乎都有 tour:skip / tour:done）的人数，后台两个都列、注明口径 */
function uiModes7() {
  const out = { engrave: 0, output: 0, flow: 0, editors: 0, days: 7 }, t7 = now() - 7 * 86400;
  q.eventUiCmd7.all(t7, t7, t7).forEach(r => {
    if (r.k === 'mode:engrave') out.engrave = r.u; else if (r.k === 'mode:output') out.output = r.u; else if (r.k === 'editors') out.editors = r.u; else if (r.k === 'flow') out.flow = r.u;
  });
  return out;
}
/* 分类升级 P0（方案 §十二第 4 条、§十三「后台加 create_stack 按用途 / 入口拆分的查询」）：近 N 天新建谱的分布——
   meta＝用途:谱行:入口:打开用途:首次（v67.6 口径，如 gtr:JT:panel:gtr:1），逐段合计次数 n 与人数 u（人数按段内各值分别去重，段与段之间不可相加）。
   scene 用途 / stack 谱行 / entry 入口（panel / menu / last / link / link-bad）/ first 是否首次；每段最多列 40 个值，坏 meta 归「?」 */
function createStack7(days) {
  const t0 = now() - (days || 7) * 86400, seg = { scene: {}, stack: {}, entry: {}, first: {} }, keys = ['scene', 'stack', 'entry', null, 'first'];
  const segVal = (k, i) => { const a = String(k || '').split(':'); return /^[A-Za-z0-9_-]{1,16}$/.test(a[i] || '') ? a[i] : '?'; };
  let n = 0;
  q.eventCreateStack.all(t0).forEach(r => {
    n += r.n;
    keys.forEach((kk, i) => { if (!kk) return; const v = segVal(r.k, i), o = seg[kk];
      if (!o[v] && Object.keys(o).length >= 40) return; o[v] = o[v] || { n: 0, u: 0 }; o[v].n += r.n; });
  });
  /* 平台方案期 0（§1.1「新建谱」行）：人数按段值去重——此前把不同 meta 组的去重人数直接相加，
     同一访客两次建吉他谱（入口不同 → meta 不同）记成 2 人 */
  const ppl = {};
  q.eventCreateStackP.all(t0).forEach(r => {
    if (!r.p) return;
    keys.forEach((kk, i) => { if (!kk) return; const v = segVal(r.k, i); if (!seg[kk][v]) return;
      const id = kk + '\u0001' + v; (ppl[id] = ppl[id] || new Set()).add(r.p); });
  });
  keys.forEach(kk => { if (!kk) return; Object.keys(seg[kk]).forEach(v => { const st = ppl[kk + '\u0001' + v]; seg[kk][v].u = st ? st.size : 0; }); });
  return Object.assign({ days: days || 7, n }, seg);
}
/* 谱库筛选点击（ui_cmd 的 lib: 前缀，§十三「筛选埋点走 ui_cmd」）近 7 天前 60 条 */
const libCmd7 = () => q.eventUiLib.all(now() - 7 * 86400);
/* 谱库筛选埋点白名单：ui_cmd 的 meta 以 lib: 开头时只收「lib:<维度>:<表内 id>」——维度 pz 谱种 / sub 二级 / inst 乐器 / conv 可看开关 /
   q2f 搜索词解析成的筛选 / zt 专题 / acc 伴奏三选；id 只认 PQ_KIND.PZ / INST 与下面的小表（格式正则 UI_CMD_RE 之外再收紧一层：
   lib: 下不许出现搜索原词等任意内容，免得经界面命令通道记下用户输入）。其余 ui_cmd 照旧 */
const LIB_ZT = new Set(['kaobian', 'yikao', 'shifan', 'ketang']);
function libCmdOk(meta) {
  const a = String(meta || '').split(':');
  if (a[0] !== 'lib') return true;
  if (a.length !== 3) return false;
  const [, dim, v] = a, isPz = KIND.pzHas(v), isSub = KIND.pzHas('', v), isInst = KIND.own(KIND.INST, v);
  switch (dim) {
    case 'pz': return isPz;
    case 'sub': return isSub;
    case 'inst': return isInst;
    case 'conv': return v === '0' || v === '1';
    case 'acc': return v === 'all' || v === 'yes' || v === 'no';
    case 'zt': return LIB_ZT.has(v);
    case 'q2f': return isPz || isSub || isInst || LIB_ZT.has(v);
    default: return false;
  }
}
/* 分类升级 P0（方案 §十四 / §九）：谱库按谱种筛全库——接口参数 ?pz=&sub=&inst=（只认 PQ_KIND.PZ / INST 里的 id，其余忽略），
   有任一条件时在**全部已发布谱**里筛（此前不带关键词只取最新 200 首，第 201 首起按分类筛不到），筛选函数＝PQ_KIND.pzMatch（与 /api/pub/cats 计数共用）；
   排序：主谱种在本一级的在前、只在「也出现在」的在后，同段内按发布时间新→旧（P1 再加可转段与其他排序）；offset 分页（size ≤60、page ≤200） */
function pubFilterOf(sp) {
  /* 分类升级 P1：旧谱库按钮 id 别名 ?cat=guitar / piano / vocal …（§七「旧参数别名」）——只在没给 pz / sub 时生效 */
  const cat = String(sp.get('cat') || ''), al = Object.prototype.hasOwnProperty.call(PZQ.CAT_ALIAS, cat) ? PZQ.CAT_ALIAS[cat] : null, noPS = !sp.get('pz') && !sp.get('sub');
  const f = {}, pz = String(sp.get('pz') || (al && noPS ? al.pz || '' : '')), sub = String(sp.get('sub') || (al && noPS ? al.sub || '' : '')), inst = String(sp.get('inst') || '');
  if (pz && KIND.pzHas(pz)) f.pz = pz;
  if (sub && KIND.pzHas(f.pz || '', sub)) f.sub = sub;
  if (inst && KIND.own(KIND.INST, inst)) f.inst = inst;
  return f;
}
/* ===== 分类升级 P1 谱库列表 / 计数（方案 §四 4.1–4.4 / §七 / §九）：引擎在统一谱名表里（PQ_KIND.pzQuery / pzCats，与编辑器新外壳谱友圈同一份，
   官网 pyq.js PYQ_PZ 抄一份、tv_libpz 对拍）——这里只把接口参数翻成筛选、在**全部已发布谱**的卡片上调它 ===== */
const libQuery = (cards, o) => KIND.pzQuery(cards, o);
const pubCats = cards => KIND.pzCats(cards);
/* 接口参数 → 抽屉分面 / 专题 / 排序（只认白名单值，其余忽略） */
const LIB_SPEED = ['slow', 'mid', 'fast'];
function libOptsOf(sp) {
  const csv = (k, ok) => String(sp.get(k) || '').split(',').map(v => v.trim()).filter(v => v && ok(v)).slice(0, 12);
  const x = { parts: csv('parts', v => /^[1-4]$/.test(v)).map(Number), chord: sp.get('chord') === '1', acc: sp.get('acc') === '1', verses: sp.get('verses') === '1', erge: sp.get('erge') === '1',
    keys: csv('key', v => /^[A-G][#b]?m?$/.test(v)), meters: csv('meter', v => /^\d{1,2}\/\d{1,2}$/.test(v)), speeds: csv('speed', v => LIB_SPEED.indexOf(v) >= 0),
    hacc: ['yes', 'no'].indexOf(sp.get('hacc')) >= 0 ? sp.get('hacc') : '' };
  const any = x.parts.length || x.chord || x.acc || x.verses || x.erge || x.keys.length || x.meters.length || x.speeds.length || x.hacc;
  const z = String(sp.get('zt') || ''), zt = z === 'jixing' ? 'kaobian' : Object.prototype.hasOwnProperty.call(PZQ.ZT_NAME, z) ? z : '';
  const sort = ['fav', 'view'].indexOf(sp.get('sort')) >= 0 ? sp.get('sort') : 'new';
  return { x: any ? x : null, zt, sort, conv: sp.get('conv'), more: sp.get('more') === '1' };
}
/* 关键词在全库里命中（标题 / 演唱 / 署名 / 作曲，大小写不敏感，空格隔开的词都要有）——分类升级 P1 服务端搜索补作曲（v1 R20） */
const pubKwCards = kw => q.pubAll.all().map(pubShape).filter(c => KIND.pzWordsOk(c, kw));
/* 不带关键词的计数缓存：作废戳＝已发布篇数＋最新发布时间（上架 / 下架 / 重新发布都会变），另设 60 秒上限（审核改快照内容、篇数与时间都不变时兜底，T22） */
const catsCache = { k: '', t: 0, v: null };

/* ---------- 平台方案期 0：审核预览视图 / 统计新口径 / 系统状态 ---------- */
const RT_TTL = 300, RT_USES = 3;
const ZHIPU_ORIGIN = process.env.ZHIPU_ORIGIN || 'https://zhipu.puyouquan.com';
/* 期 1a §3.4：期 0 字段一个不动，只增 user_id / pub_at / sub_at / takedown / purge_at / kind / kind_ovr / src / official / mine（与列表项同口径）。
   编辑器审核预览（/api/review/scores/:id?rt=）返回同一形状，忽略多出的字段 */
function adminScoreView(s, me) {
  const au = q.userById.get(s.user_id), st = q.scoreState.get(s.id) || {};
  return { id: s.id, title: s.title, singer: s.singer, author: au ? au.nickname : '',
    status: s.status, review_note: s.review_note || '', updated_at: s.updated_at, data: JSON.parse(s.data),
    revision: s.status === 'published' && s.rev_status === 'pending' ? 1 : 0, rev_status: s.rev_status || '',
    user_id: s.user_id, pub_at: st.pub_at == null ? null : st.pub_at, sub_at: st.sub_at == null ? null : st.sub_at,
    takedown: admTakedownOf(st), purge_at: st.purge_at == null ? null : st.purge_at,
    kind: st.kind_pz ? { pz: st.kind_pz, sub: st.kind_sub || '' } : null, kind_ovr: kindOvrOf(st.kind_ovr) ? 1 : 0, src: st.src_kind || null,
    official: s.user_id === offId() ? 1 : 0, mine: me && s.user_id === me ? 1 : 0 };
}

/* ====================== 平台方案期 1a（docs/spec-2026-12-admin-1a.md）：新后台的服务端 ======================
   期 1a 仍用期 0 的 adminGate ＋ requireAdmin；权限点只标在路由表第 5 个元素上（期 3 换 requirePerm）。
   不变量：后台任何操作不改 updated_at（作者云同步的冲突判据）、data / title / singer 与全部 pub_*（快照只有审核通过的 scoreSnap 会刷） */
/* 权限点取值集合＝方案 §5.4 表（期 3 的 PERMS 由它展开）；启动时核对每条 /api/admin 路由都标了、取值在集合内 */
const PERM_POINTS = new Set(['overview.view', 'content.view', 'content.review', 'content.takedown', 'content.delete', 'report.handle', 'ticket.handle',
  'library.manage', 'library.refresh', 'feature.manage', 'user.view', 'user.sanction', 'user.role', 'ent.grant', 'user.erase', 'ops.bcast', 'ops.codes',
  'ops.message', 'ops.course', 'trade.view', 'quality.view', 'sys.view', 'sys.audit', 'sys.config', 'staff.manage']);
const SELF_MSG = '不能处理自己的曲谱（请由另一位管理员处理）';
const PURGE_DAYS = 30, REASON_MIN = 2, REASON_MAX = 100, NOTE_MAX = 200, BULK_MAX = 50;
const ADM_STATUS = new Set(['all', 'queue', 'published', 'rejected', 'private', 'platform', 'owner', 'recycle']);
let OFF_ID = null;   /* 官方账号（phone='00000000000'，曲库 lib-* 与示例谱的主人）：建库种子时就有，查到即缓存 */
const offId = () => OFF_ID || (OFF_ID = (q.officialId.get() || {}).id || null);
const ulen = s => Array.from(String(s)).length;
const ymdBJ = t => new Date((t + 8 * 3600) * 1000).toISOString().slice(0, 10);   /* 清除日按北京时间写 */
function admState(id) {
  const s = ID_RE.test(String(id || '')) && q.scoreState.get(String(id));
  if (!s) throw new ApiError(404, '谱面不存在');
  return s;
}
function admNotSelf(s, u) { if (s.user_id === u.id) throw new ApiError(403, SELF_MSG, 'self_op'); }
/* 必填文字（去首尾空白后 min–max 字；不含控制字符以外的限制——输出点一律转义） */
function admText(v, min, max, msg, code) {
  const s = typeof v === 'string' ? v.trim() : '';
  const n = ulen(s);
  if (n < min || n > max) throw new ApiError(400, msg, code);
  return s;
}
const admNote = v => admText(v, 1, NOTE_MAX, '原因需为 1–' + NOTE_MAX + ' 字（会通过站内信发给作者）');
const admReason = v => admText(v, REASON_MIN, REASON_MAX, '查看私有草稿需要填写原因（会记入审计）', 'need_reason');
/* §2.7 私有草稿查看：读内容（或由内容算出的东西）之前必须给原因，放行一次记一行 view:score（权限点 content.review）。
   GET 不在写事务里：先写审计再取数据，审计写失败＝500、不返回内容 */
/* 审核修：
   · D4 旧版后台（admin.html）不带原因、也不带新后台的请求标记 X-PYQ-Admin——完全没给原因时提示去新后台（新后台按 code 弹原因框，看不到这句）；
   · SEC-4 带原因的 GET 会写一行审计（有副作用）：不发 Fetch Metadata 的旧浏览器跨站顶层导航带得上 Lax cookie、又没有 Origin，闸放行——
     所以 GET 还要 Sec-Fetch-Site: same-origin 或 X-PYQ-Admin: 1（自定义头，跨站导航带不上，跨源 fetch 要预检、服务端不应答）之一，否则 403 */
function admViewPrivate(u, s, reason, at) {
  const st = reqCtx.getStore(), req = st && st.req;
  const mark = !!req && req.headers['x-pyq-admin'] === '1';
  if (!mark && (reason == null || String(reason).trim() === '')) throw new ApiError(400, '查看私有草稿需要填写原因（会记入审计）。旧版后台不能填写原因，请到新后台 www.puyouquan.com/admin/ 查看', 'need_reason');
  const r = admReason(reason);
  if (req && req.method === 'GET' && !mark && req.headers['sec-fetch-site'] !== 'same-origin') throw new ApiError(403, '跨站请求已拒绝（请在后台页面里查看私有草稿）');
  admPerm('content.review');
  adminLog(u.id, 'view:score', s.id, r, at);
}
const ST_CN = { published: '已上架', pending: '待审核', rejected: '已驳回', private: '私有' };
function admStLabel(s) {
  if (s.purge_at != null) return '回收站';
  if (s.status === 'published' && s.rev_status === 'pending') return '更新审核中';
  if (s.status === 'private' && s.takedown_by === 'platform') return '平台下架';
  if (s.status === 'private' && s.takedown_by === 'owner') return '作者下架';
  return ST_CN[s.status] || String(s.status || '');
}
const badState = (s, why) => new ApiError(409, '当前状态不能执行这个操作：' + (why || admStLabel(s)), 'bad_state');
/* 列表参数（§3.0）：cursor＝<排序键整数>:<rowid>（对前端不透明）；limit 缺省 50（兑换码 100）、上限 200、非法按缺省 */
function admCursorOf(sp) {
  const c = sp.get('cursor');
  if (c == null || c === '') return null;
  const mm = /^(\d{1,12}):(\d{1,15})$/.exec(c);
  if (!mm) throw new ApiError(400, 'cursor 不合法', 'bad_cursor');
  return { k: +mm[1], r: +mm[2] };
}
function admLimitOf(v, dflt) { const n = parseInt(v, 10); return n >= 1 ? Math.min(200, n) : dflt; }
const admTakedownOf = r => r && r.takedown_by ? { by: r.takedown_by, note: r.takedown_note || '', at: r.takedown_at == null ? null : r.takedown_at, lock: r.takedown_lock ? 1 : 0 } : null;
/* 能做的操作（§3.3 acts 表；本人的谱一律 []，前端照此出按钮，服务端仍按 §2.5 / §2.8 校验） */
function admActs(r, mine) {
  if (mine) return [];
  if (r.purge_at != null) return ['restore'];
  /* 审核修 F7：官方曲库谱（lib-*）的元数据只在仓库改（方案 §4.3.2）——不给「改谱种」，也不给「退回修改」（站内信会发给没人看的官方系统账号） */
  const lib = /^lib-/.test(r.id), kind = lib ? [] : ['kind'], ret = lib ? [] : ['return'];
  if (r.status === 'pending' || (r.status === 'published' && r.rev_status === 'pending')) return ['approve', 'reject', ...ret, 'takedown', 'delete', ...kind];
  if (r.status === 'published') return ['takedown', ...ret, 'delete', ...kind];
  if (r.status === 'rejected') return ['delete', ...kind];
  if (r.status === 'private' && r.takedown_by === 'platform') return [...(r.pub_at != null ? ['restore'] : []), 'delete', ...kind];
  return ['delete', ...kind];
}
/* 审核修（F2 / SEC-1 / D3）：同一 id 的平台处置史。作者用自己的删除接口删掉云端行、再让编辑器把本机副本以同一 id 同步上来（或到期清除后重传）时，
   行上的下架 / 锁定 / 回收站记录已随旧行删除——按该 id 的审计（q.admDecisive，新到旧）判当初的处置，与 db.js ADM_RESUB 同一口径：
   · 只认「这一行建立之时或之前」的事件（created_at ≤ 行的 created_at）：之后的事件本来就写在行上；行上被未审计的路径清掉的（如管理员本人直发），以行为准；
   · resub：最近一次「下架 / 删除 / 清除 / 同时下架的退回」比「审核通过 / 恢复上架」新 → 重提，带原因（去掉「标题 · 」前缀与固定后缀）；「移出回收站」不算；
   · lock：最近一次「平台下架 / 审核通过 / 恢复上架 / 同时下架的退回 / 命令行解锁」是带「 · 锁定」的平台下架 → 仍锁定（删除、清除都不解锁：版权投诉成立只能走申诉，
     申诉成立后在服务器上 admin.js unlock 写一行 cli:unlock——删掉重建的行、还没重建的 id 都管用；审核修第 2 轮 R1-LOCK-STUCK）；
   · del：最近一次「删除 / 恢复 / 清除 / 通过」是平台删除、且还没到清除日 → 仍在回收站（过了清除日按「已清除」处理：可重提，purged=1） */
const RX_LOCK = / · 锁定$/, RX_RET_TD = / · 同时下架( · 预览内)?$/, RX_RECYC = / · 移出回收站$/;
function admEvNote(l, title) {
  let d = String(l.detail || '');
  const t = String(title || '');
  if (d === t) return '';
  if (t && d.startsWith(t + ' · ')) d = d.slice(t.length + 3);
  return d.replace(/ · 批量 \d+ 首$/, '').replace(/ · 预览内$/, '').replace(/ · 同时下架$/, '').replace(/ · 锁定$/, '').replace(/ · 清除日 \d{4}-\d{2}-\d{2}$/, '');
}
function admHist(r) {
  const out = { resub: null, lock: null, del: null };
  if (!r || r.created_at == null) return out;
  const born = r.created_at, t = now();
  let fR = false, fL = false, fD = false;
  for (const l of q.admDecisive.all(r.id)) {
    const a = l.action, d = String(l.detail || ''), mine = l.created_at <= born;
    const clear = a === 'approve' || (a === 'content:restore' && !RX_RECYC.test(d));
    if (!fR && (clear || a === 'unpublish' || a === 'content:takedown' || a === 'content:delete' || a === 'content:purge' || a === 'content:return')) {
      fR = true;
      if (!clear && mine) {
        const gone = a === 'content:purge' || a === 'content:delete';
        out.resub = { note: admEvNote(l, r.title), at: l.created_at, purged: gone ? 1 : 0 };
      }
    }
    if (!fL && (clear || a === 'content:takedown' || a === 'cli:unlock' || (a === 'content:return' && RX_RET_TD.test(d)))) {
      fL = true;
      if (a === 'content:takedown' && RX_LOCK.test(d) && mine) out.lock = { note: admEvNote(l, r.title), at: l.created_at };
    }
    if (!fD && (a === 'approve' || a === 'content:restore' || a === 'content:delete' || a === 'content:purge')) {
      fD = true;
      if (a === 'content:delete' && mine && t < l.created_at + PURGE_DAYS * 86400) out.del = { note: admEvNote(l, r.title), at: l.created_at, purge_at: l.created_at + PURGE_DAYS * 86400 };
    }
    if (fR && fL && fD) break;
  }
  return out;
}
/* 队列类型（§3.3）：更新审核 / 平台下架后重提（takedown_by='platform'，或这一行是删掉后以同一 id 重传的、当初被平台处置过：admHist）/ 新发布 */
function admQueueType(r) {
  if (r.status === 'published' && r.rev_status === 'pending') return { type: 'revision', resubmit: null };
  if (r.status !== 'pending') return { type: null, resubmit: null };
  if (r.takedown_by === 'platform') return { type: 'resubmit', resubmit: { note: r.takedown_note || '', at: r.takedown_at == null ? null : r.takedown_at, purged: 0 } };
  const h = admHist(r).resub;
  if (h) return { type: 'resubmit', resubmit: h };
  return { type: 'new', resubmit: null };
}
function admItem(r, me, queue, t) {
  const mine = r.user_id === me ? 1 : 0, revision = r.status === 'published' && r.rev_status === 'pending' ? 1 : 0;
  const enc = encodeURIComponent(r.id);
  const thumb = r.status === 'published' && !revision ? (r.pub_thumb_at ? '/api/pub/' + enc + '/thumb?v=' + r.pub_thumb_at : null)
    : r.status !== 'private' && r.thumb_at ? '/api/admin/scores/' + enc + '/thumb?v=' + r.thumb_at : null;
  const o = { id: r.id, title: r.title || '', pub_title: r.pub_title == null ? null : r.pub_title, singer: r.singer || '',
    status: r.status, revision, rev_status: r.rev_status || '', rev_note: r.rev_note || '', review_note: r.review_note || '',
    user_id: r.user_id, author: r.author || '', official: r.user_id === offId() ? 1 : 0, lib: /^lib-/.test(r.id) ? 1 : 0, mine,
    kind: r.kind_pz ? { pz: r.kind_pz, sub: r.kind_sub || '' } : null, kind_ovr: kindOvrOf(r.kind_ovr) ? 1 : 0, src: r.src_kind || null,
    takedown: admTakedownOf(r), purge_at: r.purge_at == null ? null : r.purge_at, updated_at: r.updated_at,
    pub_at: r.pub_at == null ? null : r.pub_at, sub_at: r.sub_at == null ? null : r.sub_at,
    views: +r.views || 0, favs: +r.favs || 0, reports: +r.reports || 0, thumb,
    view: r.status === 'published' && !revision ? 'pub' : r.status === 'private' ? 'reason' : 'ticket',
    acts: admActs(r, mine) };
  if (queue) {
    const qt = admQueueType(r);
    o.type = qt.type; o.wait = r.sub_at == null ? 0 : Math.max(0, t - r.sub_at); o.resubmit = qt.resubmit;
  }
  return o;
}
/* 站内信（审核类）：作者是本人时不发（期 0 口径；自操作已在前面拒掉，这里只是兜底） */
const admNotify = (s, u, title, body, link) => { if (s.user_id !== u.id) notify(s.user_id, 'review', title, body, link); };
const nmOf = s => '《' + (s.title || '未命名曲谱') + '》';
const mineLink = id => 'https://zhipu.puyouquan.com/?mine=' + encodeURIComponent(id);
/* T2 平台下架（单条 / 批量 / 退回修改时同时下架共用）：前置 status ∈ {published, pending} 且不在回收站 */
function admTakedownApply(s, note, lock, u, sfx) {
  if (!(s.status === 'published' || s.status === 'pending') || s.purge_at != null) throw badState(s);
  const t = now();
  q.scoreTakedown.run(note, note, t, lock ? 1 : 0, s.id);
  admNotify(s, u, '你的曲谱' + nmOf(s) + '已被平台下架', lock
    ? '下架原因：' + note + '。这首谱因版权投诉成立已被锁定，不能重新发布；如有异议请联系 support@puyouquan.com。'
    : '下架原因：' + note + '。曲谱已回到你的私有状态，可修改后重新发布（会重新进入审核）。', mineLink(s.id));
  adminLog(u.id, 'content:takedown', s.id, (s.title || '') + ' · ' + note + (lock ? ' · 锁定' : '') + (sfx || ''));
  return { ok: true, status: 'private', takedown: { by: 'platform', note, at: t, lock: lock ? 1 : 0 } };
}
/* /review 的四种动作（单条 / 批量驳回 / 预览内操作条共用同一段代码）。前置不满足 → 409 bad_state（行为变化只发生在原本非法的转移上） */
function admReviewApply(s, act, note, u, opt) {
  opt = opt || {};
  const sfx = opt.suffix || '', t = now(), nm = nmOf(s);
  const isRev = s.status === 'published' && s.rev_status === 'pending', isNew = s.status === 'pending';
  if (act === 'approve' || act === 'reject') {
    if (!isNew && !isRev) throw badState(s);
    if (isRev) {   /* v62.5 A1b 更新审核：通过＝用草稿刷新快照；驳回＝只记修订驳回原因，谱库继续展示上一版、谱不下架 */
      if (act === 'approve') { q.scoreSnap.run(t, s.id); baiduPush([s.id]); }
      else q.scoreRevSet.run('rejected', note, s.id);
      adminLog(u.id, act === 'approve' ? 'rev-approve' : 'rev-reject', s.id, (s.title || '') + (note ? ' · ' + note : '') + sfx);
      if (act === 'approve') admNotify(s, u, '你的曲谱' + nm + '的更新已通过审核', '谱库已换成你的最新版本。', 'https://puku.puyouquan.com/kanpu.html?pub=' + encodeURIComponent(s.id));
      else admNotify(s, u, '你的曲谱' + nm + '的更新未通过审核', '驳回原因：' + note + '。谱库仍展示上一版；修改后可再次提交更新审核。', mineLink(s.id));
      return { ok: true, status: 'published', revision: act === 'approve' ? 'applied' : 'rejected' };
    }
    if (act === 'approve') { q.scoreReview.run('published', '', s.id); q.scoreSnap.run(t, s.id); q.scoreTakedownClear.run(s.id); }   /* T8：新发布通过另清下架记录 */
    else { q.scoreReview.run('rejected', note, s.id); q.scoreRevSet.run('', '', s.id); }   /* T9：下架记录不动（再提交仍算重提） */
    adminLog(u.id, act, s.id, (s.title || '') + (note ? ' · ' + note : '') + sfx);
    if (act === 'approve') {
      baiduPush([s.id]);   /* v61.7 过审上架即推百度（未配 token 静默跳过） */
      admNotify(s, u, '你的曲谱' + nm + '已通过审核并上架', '现在所有人都能在谱库看到它了。', 'https://puku.puyouquan.com/kanpu.html?pub=' + encodeURIComponent(s.id));
    } else admNotify(s, u, '你的曲谱' + nm + '未通过审核', '驳回原因：' + note + '。修改后可重新提交发布。', mineLink(s.id));
    return { ok: true, status: act === 'approve' ? 'published' : 'rejected' };
  }
  if (act === 'unpublish') {   /* 旧页「下架」：T2，锁不动；期 0 行为另放行 rejected；审计照旧记 unpublish */
    if (!(s.status === 'published' || s.status === 'pending' || s.status === 'rejected') || s.purge_at != null) throw badState(s);
    q.scoreTakedownKeep.run(note, note, t, s.id);
    adminLog(u.id, 'unpublish', s.id, (s.title || '') + (note ? ' · ' + note : '') + sfx);
    admNotify(s, u, '你的曲谱' + nm + '已被平台下架', (note ? '下架原因：' + note + '。' : '') + '曲谱已回到你的私有状态，可修改后重新发布。', mineLink(s.id));
    return { ok: true, status: 'private' };
  }
  /* return 退回修改（T10）：待审新发布 → 已驳回；更新审核 → 修订驳回；已上架 → 不改状态（takedown:true 时同时平台下架） */
  if (!isNew && s.status !== 'published') throw badState(s);
  const off = !!opt.takedown && s.status === 'published';
  let res, tail;
  if (off) {
    q.scoreTakedown.run(note, note, t, 0, s.id);
    res = { ok: true, status: 'private' }; tail = '曲谱已暂时下架；修改后重新发布会再次进入审核。';
  } else if (isNew) {
    q.scoreReview.run('rejected', note, s.id); q.scoreRevSet.run('', '', s.id);
    res = { ok: true, status: 'rejected' }; tail = '修改后可重新提交发布。';
  } else if (isRev) {
    q.scoreRevSet.run('rejected', note, s.id);
    res = { ok: true, status: 'published', revision: 'rejected' }; tail = '谱库仍展示上一版；修改后可再次提交更新审核。';
  } else {
    res = { ok: true, status: 'published' }; tail = '谱库仍在展示；请修改后提交更新审核。';
  }
  admNotify(s, u, '你的曲谱' + nm + '需要修改', '修改意见：' + note + '。' + tail, mineLink(s.id));
  adminLog(u.id, 'content:return', s.id, (s.title || '') + ' · ' + note + (off ? ' · 同时下架' : '') + sfx);
  return res;
}
/* §2.6 运行时配置：模板（缺省＝旧页 admin.html 的 REJECTS 五条原文 / §3.2 的四条退回模板） */
const TPL_DEFAULT = {
  reject_tpl: ['谱面音符/节拍错误较多', '歌词与旋律对位有误', '曲谱信息不完整（标题/演唱者/调号）', '与谱库已有曲谱重复', '涉嫌侵权风险，请确认授权'],
  return_tpl: ['标题或演唱者填写有误', '词曲作者署名不完整', '谱种不对（请在编辑器里改谱型后再提交）', '缺少调号 / 拍号 / 速度等基本信息'],
};
function settingGet(k) { const r = q.setGet.get(k); if (!r) return undefined; try { return JSON.parse(r.v); } catch (_) { return undefined; } }
function tplGet(k) {
  const v = settingGet(k);
  return Array.isArray(v) && v.length && v.every(x => typeof x === 'string') ? v : TPL_DEFAULT[k].slice();
}
/* §3.5 更新对比：元数据逐项 ＋ 谱面数量（服务端解析计数，不渲染）。notes＝旋律列 deg>0 记 1 ＋ adds 个数，六线谱列 notes 非空项数 */
function notesOf(d) {
  let n = 0;
  for (const m of arr(d.measures)) {
    if (!m || typeof m !== 'object') continue;
    for (const cols of arr(m.voxes)) for (const c of arr(cols)) if (c && typeof c === 'object') { if (sNum(c.deg) > 0) n++; n += arr(c.adds).length; }
    for (const cols of arr(m.tabs)) for (const c of arr(cols)) if (c && typeof c === 'object') n += arr(c.notes).filter(x => x && typeof x === 'object').length;
  }
  return n;
}
function diffSide(d, title, singer, thumbAt) {
  const k = kindInfer(d), b = sNum(d.beats), un = sNum(d.unit);
  let measures = 0; try { measures = meaCountOf(d); } catch (_) { measures = arr(d.measures).length; }
  return { title: title || '', singer: singer || '', composer: sStr(d.composer).slice(0, 60), lyricist: sStr(d.lyricist).slice(0, 60),
    key: sStr(d.key).slice(0, 6), meter: b && un ? b + '/' + un : '', tempo: sNum(d.tempo),
    kind: { pz: k.pz, sub: k.sub }, typeLabel: k.typeLabel, measures, rows: arr(d.voxVoices).length + arr(d.tabVoices).length,
    notes: notesOf(d), thumb_at: thumbAt == null ? null : thumbAt };
}
/* song.src 规整（＝编辑器 srcNorm：via 只认 SRC_VIA，sw 去控制字符、空白归一、前 40 字） */
function srcNorm(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = {};
  if (typeof v.via === 'string' && SRC_VIA.indexOf(v.via) >= 0) o.via = v.via;
  if (typeof v.sw === 'string') { const w = Array.from(v.sw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 40).join('').trim(); if (w) o.sw = w; }
  return (o.via || o.sw) ? o : null;
}

/* §2.3 谱种 / 来源缓存回填（API 进程内；不进启动迁移、不用 CLI 抢写锁）。
   第一阶段：kind_pz IS NULL 的行（走 idx_scores_kind）；第二阶段（只在规则版本 kind_ver 变了时）：按 rowid 全表一遍，跑完写回 admin_settings('kind_ver')。
   每批至多 200 首且至多 50ms（先到为准；探针：200 首解析＋推断中位 137ms），SELECT 与 UPDATE 同一个 tx()，批间 setImmediate 让出；坏谱也写兜底值（不反复重试）。
   规则版本＝api/kindname.js 文件内容 sha256 前 12 位：主线改了谱种规则，合入后第一次启动自动全表重算（重算期间列表显示旧值，新保存的谱立即按新规则） */
const KIND_VER = (() => { try { return crypto.createHash('sha256').update(fs.readFileSync(pathMod.join(__dirname, 'kindname.js'))).digest('hex').slice(0, 12); } catch (_) { return 'unknown'; } })();
const KIND_BATCH = 200, KIND_SLICE_MS = 50, KIND_LOG = process.env.KIND_BACKFILL_LOG === '1';
const KIND_BACKFILL_DELAY_MS = process.env.KIND_BACKFILL_DELAY_MS != null && process.env.KIND_BACKFILL_DELAY_MS !== '' ? Math.max(0, +process.env.KIND_BACKFILL_DELAY_MS || 0) : 3000;
/* 启动时定：规则版本对不上，且库里已有别的进程算过的行（可能是旧规则）→ 要全表重算；首次上线时整表都还没算（全 NULL），第一阶段算完即是新规则，直接记版本 */
let kindFull = (() => { try { return settingGet('kind_ver') !== KIND_VER && !!q.kindAny.get(); } catch (_) { return false; } })();
/* 时间片按「整批含提交」算：第一阶段每更新一行，SQLite 要把整行（含 data / pub_data / 缩图的溢出页，约 70KB）重写进 WAL，
   提交（fsync）的耗时随行数涨——这里滑动估计每行处理耗时与每行提交耗时，预计超过 50ms 就收批（每批至少 1 首）。
   回填期间关掉自动检查点，每批之后单独一步做被动检查点（把 WAL 抄回库文件）：检查点不叠在某一批的提交上，单次让出前的阻塞都在 50ms 上下 */
let kindRunning = false, kindRowMs = 1, kindCommitRowMs = 1;
const KIND_COMMIT_BASE = 8;   /* 每批固定开销（提交本身、取下一批 rowid）的预留 */
function kindBackfill() {
  if (kindRunning) return;
  kindRunning = true;
  const t0 = Date.now(); let phase = 1, lastRid = 0, n1 = 0, n2 = 0;
  try { db.exec('PRAGMA wal_autocheckpoint = 0'); } catch (_) { /* 忽略 */ }
  const finish = () => {
    try { db.exec('PRAGMA wal_autocheckpoint = 1000'); db.exec('PRAGMA wal_checkpoint(PASSIVE)'); } catch (_) { /* 忽略 */ }
    kindRunning = false;
    if (n1 || n2) console.log('谱种缓存回填：第一阶段 ' + n1 + ' 首' + (n2 ? '、规则变更重算 ' + n2 + ' 首' : '') + '，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
  };
  const ckpt = () => { try { db.exec('PRAGMA wal_checkpoint(PASSIVE)'); } catch (_) { /* 别的进程占着读锁时做不全，下一批再做 */ } setImmediate(step); };
  const step = () => {
    let more = false, n = 0;
    try {
      const b0 = Date.now(); let tEnd = 0;
      tx(() => {
        const ids = phase === 1 ? q.kindTodo.all(KIND_BATCH) : q.kindFrom.all(lastRid, KIND_BATCH);
        for (const r of ids) {
          if (n > 0 && Date.now() - b0 + kindRowMs + (n + 1) * kindCommitRowMs + KIND_COMMIT_BASE >= KIND_SLICE_MS) { more = true; break; }
          const row = q.kindRow.get(r.rid);
          if (row) { const k = kindCalc(row.id, row.data, row.kind_ovr); q.kindRowSet.run(k.pz, k.sub, k.src, r.rid); }
          n++; lastRid = r.rid;
        }
        if (ids.length && n === ids.length) more = true;   /* 这一批做满了：可能还有下一批 */
        if (!ids.length) {
          if (phase === 1 && kindFull) { phase = 2; lastRid = 0; more = true; }
          else { if (settingGet('kind_ver') !== KIND_VER) q.setPut.run('kind_ver', JSON.stringify(KIND_VER), SYS_ID, now()); kindFull = false; }
        }
        tEnd = Date.now();
      });
      const ms = Date.now() - b0;
      if (n) {
        kindRowMs = Math.min(20, kindRowMs * 0.7 + ((tEnd - b0) / n) * 0.3);
        kindCommitRowMs = Math.min(20, kindCommitRowMs * 0.7 + (Math.max(0, Date.now() - tEnd - KIND_COMMIT_BASE) / n) * 0.3);
      }
      if (phase === 1) n1 += n; else n2 += n;
      if (KIND_LOG && n) console.log('[kind-backfill] phase=' + phase + ' n=' + n + ' ms=' + ms + ' proc=' + (tEnd - b0));
    } catch (e) { console.error('谱种缓存回填出错（10 分钟后重试）：', e.message); more = false; }
    if (more) setImmediate(n ? ckpt : step); else finish();
  };
  setImmediate(step);
}

/* §2.5 T6 到期清除：回收站里 purge_at 到点的谱，每首一个 tx——级联删除 ＋ 审计 content:purge（系统账号、via=sys、actor=purge，detail 带原删除原因） */
function purgeDue() {
  let n = 0;
  for (const r of q.purgeDue.all(now())) {
    try {
      tx(() => {
        const lg = q.lastDeleteLog.get(r.id);
        const why = lg ? String(lg.detail || '').replace(/ · 清除日 \d{4}-\d{2}-\d{2}$/, '') : (r.title || '') + ' · （原删除原因未记录）';
        deleteScoreCascade(r.id, r.user_id);
        audit({ admin_id: SYS_ID, via: 'sys', actor: 'purge', action: 'content:purge', target: r.id, detail: why });
      });
      n++;
    } catch (e) { console.error('回收站清除失败（下次再试）：' + r.id + '：' + e.message); }
  }
  if (n) console.log('回收站到期清除：' + n + ' 首');
  return n;
}
/* 北极星新口径（D5，§4.1.4）：7 天内**在编辑器里**有 export_png / export_mxl / export_mid / export_icard / print_dialog（只算 meta=editor）/ publish 任一的去重人；
   arrange_done 不再算（AI 制谱另看）。浏览器取消打印也会记 print_dialog，分不出真打印——另列「只打印」的人数作参考。
   人＝账号，未登录按匿名标识；同一匿名标识 7 天内登录过的并入账号（同 eventMetrics） */
function north7v2() {
  const t7 = now() - 7 * 86400, link = {};
  q.eventLink7.all(t7).forEach(r => { link[r.anon_id] = r.user_id; });
  const key = r => r.user_id || (r.anon_id && link[r.anon_id]) || (r.anon_id ? 'a:' + r.anon_id : null);
  const made = new Set(), printed = new Set();
  q.eventScanX.all(t7).forEach(r => {
    const k = key(r); if (!k) return;
    if (r.name === 'print_dialog') { if (r.meta === 'editor') printed.add(k); return; }
    made.add(k);
  });
  let printOnly = 0; printed.forEach(k => { if (!made.has(k)) printOnly++; });
  return { north: made.size + printOnly, print_only: printOnly };
}
/* 近 7 日关键事件固定列出（注册、登录、建谱、导入、导出、发布、看谱、收藏），其余按次数补足——此前只取次数前 8，注册 / 发布等被挤掉 */
const KEY_EVENTS = ['signup', 'login', 'create_song', 'import_done', 'export_png', 'export_mxl', 'export_mid', 'print_dialog', 'publish', 'open_pub', 'fav'];
function events7(rows) {
  const by = {}; rows.forEach(r => { by[r.name] = r; });
  const out = KEY_EVENTS.map(n => by[n] || { name: n, n: 0, u: 0 });
  rows.filter(r => KEY_EVENTS.indexOf(r.name) < 0).slice(0, 6).forEach(r => out.push(r));
  return out;
}
function overviewV2() {
  const t = now(), uc = q.userCountV2.get(t - 7 * 86400), sts = {}; let rev = 0;
  q.scoreCountV2.all().forEach(r => { sts[r.status] = r.n; rev += r.rev; });
  const op = q.orderPaidV2.get(), nv = north7v2();
  return {
    users_v2: uc.n, users_new7_v2: uc.new7, creators_v2: uc.creators, admins_v2: uc.admins,
    scores_v2: Object.values(sts).reduce((a, n) => a + n, 0), published_v2: sts.published || 0, pending_v2: sts.pending || 0,
    rejected_v2: sts.rejected || 0, revisions_v2: rev, lib_v2: q.libCountV2.get().n,
    orders_v2: { paid: op.n, amount_fen: op.fen, free: op.free },
    north7_v2: nv.north, print_only7: nv.print_only, events7: events7(q.eventStatsU.all(t - 7 * 86400)),
  };
}
const DB_FILE = process.env.DB_PATH || '/var/lib/puyouquan/pyq.db';
const STATE_DIR = process.env.PYQ_STATE_DIR || pathMod.dirname(DB_FILE);
const BACKUP_STATUS_PATH = process.env.BACKUP_STATUS_PATH || pathMod.join(STATE_DIR, 'backup-status.json');
const DEPLOY_INFO_PATH = process.env.DEPLOY_INFO_PATH || pathMod.join(STATE_DIR, 'deploy-info.json');
const BACKUP_DIR = process.env.BACKUP_DIR || '/var/backups/puyouquan';
const T_START = Date.now();
const err5xx = [];   /* 近 1 小时 5xx 时间戳（内存态，重启清零） */
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
function dbPing() { try { return q.pubCount.get().n >= 0; } catch { return false; } }
/* 异地备份配置情况：只报「配没配」，不读也不回传任何值（BACKUP_S3_SECRET 等绝不出现在响应里） */
function offsiteCfg() {
  const e = process.env;
  return { configured: !!(e.BACKUP_S3_ENDPOINT && e.BACKUP_S3_BUCKET && e.BACKUP_S3_REGION && e.BACKUP_S3_KEY && e.BACKUP_S3_SECRET),
    encrypt: !!(e.BACKUP_PUBKEY || e.BACKUP_PUBKEY_FILE) };
}
function localSnaps() {
  try {
    return fs.readdirSync(BACKUP_DIR).filter(f => /^pyq-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().reverse().slice(0, 14)
      .map(f => { const st = fs.statSync(pathMod.join(BACKUP_DIR, f)); return { name: f, size: st.size, at: Math.floor(st.mtimeMs / 1000) }; });
  } catch { return null; }
}
function sysHealth() {
  const t = now(), cut = Date.now() - 3600e3;
  while (err5xx.length && err5xx[0] < cut) err5xx.shift();
  let dbRead = dbPing(), dbWrite = false;
  try { q.probeWrite.run('health', t); dbWrite = true; } catch { /* 写探测失败 */ }
  const size = f => { try { return fs.statSync(f).size; } catch { return null; } };
  let disk = null;
  try { const sf = fs.statfsSync(pathMod.dirname(DB_FILE)); disk = { free: sf.bavail * sf.bsize, total: sf.blocks * sf.bsize }; } catch { /* 取不到 */ }
  const bk = readJson(BACKUP_STATUS_PATH), dep = readJson(DEPLOY_INFO_PATH), off = offsiteCfg();
  const lastDep = dep && Array.isArray(dep.deploys) && dep.deploys.length ? dep.deploys[dep.deploys.length - 1] : null;
  const drill = q.drillList.all(1)[0] || null;
  const alerts = [];
  if (!dbRead || !dbWrite) alerts.push({ k: 'db', msg: '数据库读写探测失败' });
  if (!bk || !bk.at) alerts.push({ k: 'backup', msg: '还没有备份记录' });
  else if (t - bk.at > 26 * 3600) alerts.push({ k: 'backup', msg: '最近一次备份已超过 26 小时' });
  else if (bk.ok === false) alerts.push({ k: 'backup', msg: '最近一次备份失败' });
  if (!off.configured) alerts.push({ k: 'offsite', msg: '异地备份未配置' });
  else if (!off.encrypt) alerts.push({ k: 'offsite', msg: '异地备份未加密' });
  else if (bk && bk.offsite && bk.offsite.ok === false) alerts.push({ k: 'offsite', msg: '最近一次异地上传失败' });
  if (disk && disk.total && disk.free / disk.total < 0.1) alerts.push({ k: 'disk', msg: '磁盘剩余不足 10%' });
  if (err5xx.length >= 20) alerts.push({ k: '5xx', msg: '近 1 小时服务器错误 ' + err5xx.length + ' 次' });
  if (!drill) alerts.push({ k: 'drill', msg: '还没有恢复演练记录' });
  return {
    ok: !alerts.length, ts: t, api: VER, node: process.version, uptime: Math.floor((Date.now() - T_START) / 1000),
    db: { read: dbRead, write: dbWrite, size: size(DB_FILE), wal: size(DB_FILE + '-wal') }, disk,
    errors_1h: err5xx.length,
    backup: bk ? { at: bk.at || null, ok: bk.ok !== false, size: bk.size || null, age: bk.at ? t - bk.at : null,
      offsite: bk.offsite ? { ok: bk.offsite.ok !== false, encrypted: !!bk.offsite.encrypted, at: bk.offsite.at || null } : null } : null,
    offsite: off,
    deploy: lastDep ? { at: lastDep.at || null, app: lastDep.app || '', rev: lastDep.rev || '', kind: lastDep.kind || 'publish' } : null,
    drill: drill ? { at: drill.at, result: drill.result, kind: drill.kind } : null,
    alerts,
  };
}
/* 定时清理（§6.4）：过期的预览令牌即删；ip_quota 明文 IP 只留 7 天。启动时跑一次，之后每 6 小时 */
function housekeep() {
  try {
    q.rtPurge.run(now());
    q.ipQuotaPurge.run(new Date(Date.now() - 7 * 86400e3).toISOString().slice(0, 10));
  } catch (e) { console.error('housekeep', e.message); }
  try { purgeDue(); } catch (e) { console.error('housekeep purge', e.message); }   /* 期 1a T6：回收站到期清除（启动一次、之后每 6 小时） */
}
housekeep();
setInterval(housekeep, 6 * 3600e3).unref();

const routes = [
  ['GET', /^\/api\/health$/, false, () => ({ ok: true, ver: VER, ts: now(), db: dbPing() ? 'ok' : 'fail', wx_web: !!(WX_WEB_APPID && WX_WEB_SECRET), wx_mp: !!(WX_MP_OAUTH && WX_MP_APPID && WX_MP_SECRET), wx_mini: !!(WX_MINI_APPID && WX_MINI_SECRET), wxpay: wxpayOn() })],

  /* -- 认证 -- */
  ['POST', /^\/api\/auth\/sms\/send$/, false, async (m, b, _u, req) => {
    const phone = String(b.phone || '');
    if (!PHONE_RE.test(phone)) throw new ApiError(400, '手机号格式不正确');
    const ip = ipOf(req), day = today(), t = now();
    if ((q.ipQuotaGet.get(ip, day)?.count || 0) >= 20) throw new ApiError(429, '今日发送过于频繁');
    const prev = q.otpGet.get(phone);
    if (prev && t - prev.last_sent_at < 60) throw new ApiError(429, '发送太频繁，请一分钟后再试');
    const dayCount = prev && prev.day === day ? prev.day_count + 1 : 1;
    if (dayCount > 5) throw new ApiError(429, '该手机号今日发送次数已达上限');
    const code = String(crypto.randomInt(100000, 1000000));
    await sendSms(phone, code);
    q.otpUpsert.run(phone, sha256(code + phone), t + 300, day, dayCount, t);
    q.ipQuotaBump.run(ip, day);
    return process.env.DEV_OTP === '1' ? { sent: true, dev_code: code } : { sent: true };
  }],
  ['POST', /^\/api\/auth\/sms\/verify$/, false, (m, b, _u, req, res) => {
    const phone = String(b.phone || ''), code = String(b.code || '');
    if (!PHONE_RE.test(phone) || !/^\d{6}$/.test(code)) throw new ApiError(400, '参数不正确');
    const row = q.otpGet.get(phone);
    if (!row || row.expires_at < now()) throw new ApiError(400, '验证码已过期，请重新获取');
    if (row.attempts >= 5) throw new ApiError(429, '尝试次数过多，请重新获取验证码');
    if (row.code_hash !== sha256(code + phone)) { q.otpAttempt.run(phone); throw new ApiError(400, '验证码不正确'); }
    q.otpDelete.run(phone);
    let u = q.userByPhone.get(phone);
    if (!u) {
      const id = crypto.randomUUID();
      q.userCreate.run(id, phone, randNick(), now());
      u = q.userById.get(id);
      evt(req, u.id, 'signup', 'sms');     // v45.3 埋点；v63.4 带 anon＝注册缝合
    } else evt(req, u.id, 'login', 'sms');
    setAuthCookie(res, jwtSign({ uid: u.id, tv: u.tok_ver }));
    return { user: pubUser(u), is_new: u.created_at >= now() - 5 };
  }],
  ['POST', /^\/api\/auth\/logout$/, false, (m, b, _u, req, res) => { clearAuthCookie(res); return { ok: true }; }],
  // 退出所有设备：自增 tok_ver 使该用户全部已签发 JWT 立即失效（应对 token 泄露/被盗；普通登出仅清本端 Cookie）
  ['POST', /^\/api\/me\/logout-all$/, true, (m, b, u, req, res) => { q.userBumpTokVer.run(u.id); clearAuthCookie(res); return { ok: true }; }],

  /* -- 微信登录（A 开放平台·网站应用扫码 /wx/web/*；v58.4 B 公众号网页授权 /wx/mp/*，微信内免扫码）
        两路共享 state 签名与回调落库逻辑，仅凭据（AppID/Secret）不同 -- */
  ['GET', /^\/api\/wx\/web\/login-url$/, false, (m, b, _u, req) => {
    if (!WX_WEB_APPID || !WX_WEB_SECRET) throw new ApiError(503, '微信登录未配置');
    const state = wxStateFromReq(req);
    return { url: wx.buildLoginUrl({ appid: WX_WEB_APPID, redirect: WX_WEB_REDIRECT, state }) };
  }],
  ['GET', /^\/api\/wx\/web\/callback$/, false, (m, b, _u, req, res) => wxCallbackFlow(req, res, WX_WEB_APPID, WX_WEB_SECRET)],
  ['GET', /^\/api\/wx\/mp\/login-url$/, false, (m, b, _u, req) => {
    if (!WX_MP_OAUTH || !WX_MP_APPID || !WX_MP_SECRET) throw new ApiError(503, '微信登录未配置');
    const state = wxStateFromReq(req);
    return { url: wx.buildMpAuthUrl({ appid: WX_MP_APPID, redirect: WX_MP_REDIRECT, state }) };
  }],
  ['GET', /^\/api\/wx\/mp\/callback$/, false, (m, b, _u, req, res) => wxCallbackFlow(req, res, WX_MP_APPID, WX_MP_SECRET)],

  /* -- v60.1 C 小程序静默登录（web-view 免登录）--
     小程序端拿不到、也设不了 web-view 的 Cookie，只能靠一次性换票：
       ① 小程序 wx.login() → code，POST /wx/mini/login → 服务端 jscode2session 建/认号 → 回一次性 ticket
       ② 小程序把 enter_url 交给 <web-view>：GET /wx/mini/enter?t=…&to=… → 校验并作废 ticket
          → Set-Cookie pyq_token → 302 到目标页。网页端零改动，落地即登录态。
     ticket 只在内存、120s、用一次即焚（进程重启丢弃无害）；to 走站内白名单防开放重定向。 */
  ['POST', /^\/api\/wx\/mini\/login$/, false, async (m, b) => {
    if (!WX_MINI_APPID || !WX_MINI_SECRET) throw new ApiError(503, '小程序登录未配置');
    const code = String(b.code || '').trim();
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(code)) throw new ApiError(400, '缺少或非法的 code');
    const prof = await wx.miniSession(code, { appid: WX_MINI_APPID, secret: WX_MINI_SECRET });
    // 小程序不再提供昵称/头像（getUserInfo 已废），允许端上用 chooseAvatar/nickname 组件采集后带上，仅用于新建号
    const u = upsertWxUser({ ...prof, nickname: String(b.nickname || '').slice(0, 24), avatar: '' });
    q.eventAdd.run(u.id, 'login', 'mini', now());
    const t = miniTicketIssue(u.id);
    return { ticket: t, expires_in: MINI_TICKET_TTL, user: pubUser(u),
      enter_url: 'https://www.puyouquan.com/api/wx/mini/enter?t=' + t };
  }],
  /* v60.3 小程序「微信一键登录」：<button open-type="getPhoneNumber"> 回调的 code → 真实手机号 → 账号。
     选手机号而非 unionid 作为主键，是因为本站账号本就以手机号唯一——这样小程序用户与网页短信登录
     天然是同一个账号，比靠开放平台 unionid 更直接，也不受「用户先在哪端注册」影响。
     loginCode（wx.login 的 code）可选：一并带上就把 openid/unionid 绑到该手机号账号，微信扫码登录随后也能命中。
     手机号验证是微信付费能力（需后台开通「手机号快速验证」；有免费额度），未开通时官方返回错误，此处如实上抛不静默。 */
  ['POST', /^\/api\/wx\/mini\/phone$/, false, async (m, b) => {
    if (!WX_MINI_APPID || !WX_MINI_SECRET) throw new ApiError(503, '小程序登录未配置');
    const code = String(b.code || '').trim();
    if (!/^[A-Za-z0-9_-]{8,256}$/.test(code)) throw new ApiError(400, '缺少或非法的 code');
    const { phone } = await wx.miniPhone(code, { appid: WX_MINI_APPID, secret: WX_MINI_SECRET });
    if (!PHONE_RE.test(phone)) throw new ApiError(502, '微信返回的手机号格式异常');
    let u = q.userByPhone.get(phone), fresh = false;
    if (!u) {
      const id = crypto.randomUUID();
      q.userCreate.run(id, phone, randNick(), now());
      u = q.userById.get(id); fresh = true;
    }
    /* 顺带绑微信身份：同一个人之后用微信扫码登录网页时能命中同一账号（COALESCE 不清空已有值） */
    const lc = String(b.loginCode || '').trim();
    let merge = null, merged = false;
    if (/^[A-Za-z0-9_-]{8,128}$/.test(lc)) {
      try {
        const prof = await wx.miniSession(lc, { appid: WX_MINI_APPID, secret: WX_MINI_SECRET });
        const owner = (prof.unionid && q.userByUnionid.get(prof.unionid)) || (prof.openid && q.userByWxOpenid.get(prof.openid));
        if (!owner) q.userBindWx.run(prof.openid || null, prof.unionid || null, u.id);
        /* v62.6 A1c（P1-35）：微信身份挂在一个小程序静默登录建的**占位号**上（没有真实手机号）——
           此前「已属他号则不抢占」，于是每次冷启动静默登录都回到那个空号，手机号会话被覆盖、老用户永远找不回自己的谱。
           占位号零数据 → 直接并入手机号账号并作废；有数据 → 不静默合并（v60.5 原则），发确认票让用户自己选 */
        else if (owner.id !== u.id && !PHONE_RE.test(owner.phone)) {
          const c = q.userDataCount.get(owner.id);
          const wxIds = { openid: prof.openid || null, unionid: prof.unionid || null };
          if (!c.scores && !c.marks && !c.paid) { mergeUserInto(owner.id, u.id, wxIds); merged = true; }
          else merge = { token: mergeOfferIssue(owner.id, u.id, wxIds), scores: c.scores, marks: c.marks, paid: c.paid };
        }
        /* owner 是另一个真实手机号账号：两个真人账号，不动 */
      } catch (e) { console.error('mini bind wx:', e.message); }                          // 绑定失败不影响登录
    }
    q.eventAdd.run(u.id, fresh ? 'signup' : 'login', 'mini_phone', now());
    const t = miniTicketIssue(u.id);
    return { ticket: t, expires_in: MINI_TICKET_TTL, user: pubUser(u), fresh, merged, merge,
      enter_url: 'https://www.puyouquan.com/api/wx/mini/enter?t=' + t };
  }],
  /* v62.6 A1c：用户在小程序确认页选「合并」——把占位号里的谱/收藏/谱架/谱集/权益并入手机号账号 */
  ['POST', /^\/api\/wx\/mini\/merge$/, false, (m, b) => {
    const k = String(b.token || '');
    const o = mergeOffers.get(k);
    mergeOffers.delete(k);
    if (!o || o.exp <= Date.now()) throw new ApiError(400, '合并确认已过期，请重新登录后再试');
    const from = q.userById.get(o.fromId), to = q.userById.get(o.toId);
    if (!from || !to || from.deleted_at || to.deleted_at) throw new ApiError(400, '账号状态已变化，未合并');
    mergeUserInto(o.fromId, o.toId, o.wxIds);
    q.eventAdd.run(o.toId, 'login', 'mini_merge', now());
    return { merged: true };
  }],
  ['GET', /^\/api\/wx\/mini\/enter$/, false, (m, b, _u, req, res) => {
    const sp = new URL(req.url, 'http://x').searchParams;
    const to = sp.get('to') || '';
    const dest = /^https:\/\/([a-z0-9-]+\.)*puyouquan\.com(\/|$|\?)/i.test(to) ? to : 'https://www.puyouquan.com/';
    const uid = miniTicketConsume(sp.get('t') || '');
    if (!uid) return { ___redirect: dest };                    // 票据过期/已用：不报错，按未登录进站
    /* v62.6 A1c ②：只在小程序 web-view 里下发 Cookie——普通浏览器打开带票链接（被诱导点击）不会被登进别人的号（登录 CSRF） */
    if (!/miniProgram/i.test(String(req.headers['user-agent'] || ''))) return { ___redirect: dest };
    const u = q.userById.get(uid);
    if (!u || u.deleted_at) return { ___redirect: dest };
    /* v62.6 A1c ①（P1-35）：web-view 已登录真实手机号账号时，静默登录换来的**占位号**票据不覆盖会话——
       此前每次冷启动都被换回空号。占位号零数据就顺手并入当前手机号账号，此后静默登录直接命中手机号账号 */
    const cur = authUser(req);
    if (cur && cur.id !== u.id && PHONE_RE.test(cur.phone) && !PHONE_RE.test(u.phone)) {
      const c = q.userDataCount.get(u.id);
      if (!c.scores && !c.marks && !c.paid) mergeUserInto(u.id, cur.id, { openid: u.wx_openid, unionid: u.wx_unionid });
      return { ___redirect: dest };
    }
    setAuthCookie(res, jwtSign({ uid: u.id, tv: u.tok_ver }));
    return { ___redirect: dest };
  }],

  /* -- v55.3 微信 JS-SDK 分享签名：viewer 页转发出自定义卡片（标题/摘要/缩略图）。
        仅为本站域名下的页面签名（防外站白嫖 ticket）；未配置公众号凭据时 503 -- */
  ['GET', /^\/api\/wx\/jssign$/, false, async (m, b, _u, req) => {
    if (!WX_MP_APPID || !WX_MP_SECRET) throw new ApiError(503, '微信 JS-SDK 未配置');
    const url = new URL(req.url, 'http://x').searchParams.get('url') || '';
    if (!/^https?:\/\/([a-z0-9-]+\.)*puyouquan\.com(\/|$|\?)/i.test(url)) throw new ApiError(400, '仅限本站页面签名');
    const ticket = await wx.jsapiTicket({ appid: WX_MP_APPID, secret: WX_MP_SECRET });
    return { appId: WX_MP_APPID, ...wx.jsapiSign(ticket, url) };
  }],

  /* -- 我的资料 -- */
  ['GET', /^\/api\/me$/, true, (m, b, u) => ({
    user: pubUser(u),
    stats: { scores: q.scoreCount.get(u.id).n, collections: q.collCount.get(u.id).n },
    /* v60.87 未读站内信数随 /me 带出——各页本就拉 /me，导航红点零新增请求 */
    unread_msgs: q.msgUnread.get(u.id, u.id, now() - MSG_WIN).n,
  })],

  /* -- v60.87 站内信（用户操作提醒 + 官方公告）-- */
  ['GET', /^\/api\/messages$/, true, (m, b, u) => ({
    messages: q.msgList.all(u.id, u.id, now() - MSG_WIN, 50),
  })],
  ['POST', /^\/api\/messages\/read$/, true, (m, b, u) => {
    const t = now();
    if (b && b.all) { q.msgReadAll.run(u.id, t, u.id, t - MSG_WIN); return { ok: true }; }
    const ids = Array.isArray(b && b.ids) ? b.ids.slice(0, 100) : [];
    for (const id of ids) {
      const msg = q.msgGet.get(+id || 0);
      if (msg && (msg.user_id === u.id || msg.user_id == null)) q.msgRead.run(u.id, msg.id, t);   // 只能读自己可见的
    }
    return { ok: true };
  }],
  ['PATCH', /^\/api\/me$/, true, (m, b, u) => {
    /* v58.9 支持改头像：avatar 为 data:image/*（前端压到 96×96 JPEG，服务端封顶 40KB 字符）
       或空串清除；nickname/avatar 至少给一个，各自独立校验独立落库 */
    const hasNick = b.nickname !== undefined, hasAva = b.avatar !== undefined;
    if (!hasNick && !hasAva) throw new ApiError(400, '没有要修改的字段');
    if (hasNick) {
      const nick = String(b.nickname || '').trim();
      if (!nick || nick.length > 24) throw new ApiError(400, '昵称需为 1-24 个字符');
      q.userSetNick.run(nick, u.id);
    }
    if (hasAva) {
      const ava = String(b.avatar || '');
      if (ava !== '' && !/^data:image\/(png|jpe?g|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(ava)) throw new ApiError(400, '头像格式不支持');
      if (ava.length > 40000) throw new ApiError(400, '头像图片过大，请重新选择');
      q.userSetAvatar.run(ava, u.id);
    }
    return { user: pubUser(q.userById.get(u.id)) };
  }],
  /* v60.5 微信账号补绑真实手机号（方案A 的落点）：小程序静默登录 / 微信扫码建的号，
     phone 是合成占位（wx+hash），换设备就接不上。这里用同一套短信验证码把真号绑上，
     绑定后与网页短信登录是同一个账号。
     不做账号合并：目标号已被占用时明确拒绝并指路，绝不静默改写任何一方的数据。 */
  ['POST', /^\/api\/me\/bind-phone$/, true, (m, b, u, req) => {
    if (PHONE_RE.test(u.phone)) throw new ApiError(400, '该账号已绑定手机号');
    const phone = String(b.phone || ''), code = String(b.code || '');
    if (!PHONE_RE.test(phone) || !/^\d{6}$/.test(code)) throw new ApiError(400, '参数不正确');
    const row = q.otpGet.get(phone);
    if (!row || row.expires_at < now()) throw new ApiError(400, '验证码已过期，请重新获取');
    if (row.attempts >= 5) throw new ApiError(429, '尝试次数过多，请重新获取验证码');
    if (row.code_hash !== sha256(code + phone)) { q.otpAttempt.run(phone); throw new ApiError(400, '验证码不正确'); }
    const other = q.userByPhone.get(phone);
    if (other && other.id !== u.id) {
      throw new ApiError(409, '该手机号已注册过账号。请改用「手机号 + 验证码」直接登录那个账号；'
        + '本微信账号里的曲谱可先导出再导入，我们不会自动合并以免覆盖任何一边的数据。');
    }
    q.otpDelete.run(phone);
    q.userSetPhone.run(phone, u.id);
    evt(req, u.id, 'login', 'bind_phone');
    return { user: pubUser(q.userById.get(u.id)) };
  }],
  ['POST', /^\/api\/me\/creator$/, true, (m, b, u) => {   // 创作者开放注册
    q.userSetRole.run('creator', u.id);
    return { user: pubUser(q.userById.get(u.id)) };
  }],

  /* -- v45.3 会员权益 / 兑换码 / 埋点 -- */
  ['GET', /^\/api\/me\/entitlements$/, true, (m, b, u) => {
    const t = now();
    const list = q.entList.all(u.id).filter(e => e.expires_at === 0 || e.expires_at > t);
    const vip = !!q.entActive.get(u.id, 'vip', t);
    return { entitlements: list, vip, quota: vip ? MAX_SCORES_VIP : MAX_SCORES };
  }],
  ['POST', /^\/api\/redeem$/, true, (m, b, u, req) => {
    const code = String(b.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{8,29}$/.test(code)) throw new ApiError(400, '兑换码格式不正确');
    const ip = ipOf(req), day = today();                              // 复用 IP 日频控防爆破（与短信共表不同额度语义：此处 30 次/日）
    if ((q.ipQuotaGet.get('rd:' + ip, day)?.count || 0) >= 30) throw new ApiError(429, '尝试过于频繁，请明日再试');
    q.ipQuotaBump.run('rd:' + ip, day);
    const r = redeemApply(code, u.id);
    if (!r) throw new ApiError(400, '兑换码无效或已被使用');
    evt(req, u.id, 'redeem_ok', r.kind);
    return { ok: true, kind: r.kind, expires_at: r.expires_at };
  }],
  /* -- v45.4 微信支付（Native 扫码）：下单→前端出码→轮询 status；发货一律以主动查单 SUCCESS 为准 -- */
  ['GET', /^\/api\/pay\/prices$/, false, () => ({
    wxpay: wxpayOn(),
    prices: Object.fromEntries(Object.entries(PRICES).map(([k, v]) => [k, { fen: v.fen, desc: v.desc }])),
  })],
  ['POST', /^\/api\/pay\/create$/, true, async (m, b, u, req) => {
    const p = PRICES[String(b.kind || '')];
    if (!p) throw new ApiError(400, '未知商品');
    if (p.sale === false) throw new ApiError(400, '该内容还在筹备中，暂不开放购买——可在权益页免费预约，上线后第一时间通知你');
    if (!wxpayOn()) throw new ApiError(503, '微信支付未配置');
    const t = now();
    const otn = ('P' + t + crypto.randomBytes(6).toString('hex')).slice(0, 32);   // 商户单号：≤32 位字母数字
    const orderId = crypto.randomUUID();
    q.orderCreate.run(orderId, u.id, b.kind, p.fen, 'wxpay', otn, 'pending', t, null);
    evt(req, u.id, 'pay_create', b.kind);   // v63.4 A7 付费漏斗：下单
    const codeUrl = await wxpay.nativePrepay({ description: p.desc, outTradeNo: otn, totalFen: p.fen, notifyUrl: WXPAY.notifyUrl }, WXPAY);
    return { order_id: orderId, code_url: codeUrl, amount_fen: p.fen };
  }],
  ['GET', /^\/api\/pay\/status\/([A-Za-z0-9-]+)$/, true, async (m, b, u) => {
    const o = q.orderGet.get(m[1]);
    if (!o || o.user_id !== u.id) throw new ApiError(404, '订单不存在');
    if (o.status === 'paid') return { status: 'paid' };
    if (o.status !== 'pending' || o.channel !== 'wxpay') return { status: o.status };
    const r = await wxpay.queryByOutTradeNo(o.out_trade_no, WXPAY);   // 查单确认（伪造回调无法触发发货）
    if (r.state === 'SUCCESS') {
      const p = PRICES[o.kind];
      if (p) fulfillOrder(o.id, p.ent, p.days);
      return { status: 'paid' };
    }
    if (r.state === 'CLOSED' || r.state === 'REVOKED' || r.state === 'PAYERROR') return { status: 'closed' };
    return { status: 'pending' };
  }],
  ['POST', /^\/api\/pay\/notify$/, false, async (m, b) => {
    /* 回调仅当加速器：解密拿单号 → 主动查单确认 → 发货（幂等）。解不开/查不到一律回 FAIL 让微信重试。 */
    if (!wxpayOn()) return { ___status: 503, code: 'FAIL', message: 'not configured' };
    try {
      const res = b && b.resource;
      const inner = wxpay.decryptNotify({ ciphertext: res.ciphertext, nonce: res.nonce, associatedData: res.associated_data }, WXPAY.apiV3Key);
      const o = q.orderByOtn.get(inner.out_trade_no || '');
      if (o && o.status === 'pending') {
        const r = await wxpay.queryByOutTradeNo(o.out_trade_no, WXPAY);
        if (r.state === 'SUCCESS') { const p = PRICES[o.kind]; if (p) fulfillOrder(o.id, p.ent, p.days); }
      }
      return { code: 'SUCCESS', message: '' };
    } catch (e) { console.error('支付回调处理失败:', e.message); return { ___status: 500, code: 'FAIL', message: 'retry' }; }
  }],

  ['POST', /^\/api\/events$/, false, (m, b, u, req, res) => {
    const name = String(b.name || '');
    if (!EVENT_NAMES.has(name) || EVENT_SERVER_ONLY.has(name)) return { ok: true };   // 未知/服务端专属事件静默丢弃（不给探测面、不许伪造注册）
    const ui = name === 'ui_cmd';
    if (ui && !(typeof b.meta === 'string' && b.meta.length <= 64 && UI_CMD_RE.test(b.meta))) return { ok: true };   // v68.2 界面命令只收命令 id（不合格式＝可能带了内容，整条丢弃）
    if (ui && !libCmdOk(b.meta)) return { ok: true };   // 分类升级 P0：谱库筛选 lib: 前缀只收白名单维度＋表内 id（libCmdOk）
    const anon = ensureAnon(req, res);
    const ip = ipOf(req);
    const h = Math.floor(Date.now() / 3600000);
    if (evHour !== h) { evHour = h; evCount.clear(); evIpCount.clear(); evUiCount.clear(); evUiIpCount.clear(); }
    /* v63.4 A7 ⑥ 限流按「访客+IP」计 300 条/时：学校机房、公司共用出口 IP 时不再整体被压到 300 条（系统性低估）；
       每 IP 另设 3000 条/时硬上限，防清 Cookie 轮换刷量。v68.2 ui_cmd 走自己的计数（访客+IP UI_CMD_CAP、每 IP UI_CMD_IP_CAP），两个上限都不占成品 / 访问事件的 */
    const k = ip + '|' + anon, cnt = ui ? evUiCount : evCount, ipc = ui ? evUiIpCount : evIpCount,
      c = (cnt.get(k) || 0) + 1, ci = (ipc.get(ip) || 0) + 1;
    cnt.set(k, c); ipc.set(ip, ci);
    if (c > (ui ? UI_CMD_CAP : 300) || ci > (ui ? UI_CMD_IP_CAP : 3000)) return { ok: true };
    /* 首次触达的来源与落地页只认访问类事件（meta 只有 120 字，放不下 referrer + utm，故单列） */
    const touch = name === 'visit' || name === 'landing_view';
    const src = touch ? String(b.src || '').replace(/[\u0000-\u001f]/g, '').slice(0, 160) : '';
    const landing = touch ? String(b.landing || '').replace(/[\u0000-\u001f]/g, '').slice(0, 200) : '';
    q.eventAddX.run(u ? u.id : null, name, String(b.meta || '').slice(0, 120), now(), anon, src, landing);
    return { ok: true };
  }],

  /* -- 谱面云同步（客户端 id，最后写入胜出 + 冲突提示）-- */
  ['GET', /^\/api\/scores$/, true, (m, b, u) => ({ scores: q.scoreList.all(u.id) })],
  ['GET', /^\/api\/scores\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    const s = needScore(m[1]);
    /* v62.4 A0-5：「我的曲谱」接口只给谱主本人。此前已发布谱对任意登录用户放行，
       编辑器 ?mine= 深链走这条路且不经 XSS 清洗→恶意谱可在受害者会话里执行脚本并写进其本机库。
       他人发布谱一律走 /api/pub/scores/:id（观看端会经 sanitizeUntrusted 清洗）。 */
    if (s.user_id !== u.id) throw new ApiError(403, '无权访问：这不是你的曲谱');
    return { score: { ...s, data: JSON.parse(s.data) } };
  }],
  ['PUT', /^\/api\/scores\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    const id = m[1];
    if (!ID_RE.test(id)) throw new ApiError(400, '谱面 id 不合法');
    if (typeof b.data !== 'object' || b.data === null) throw new ApiError(400, '缺少谱面数据');
    { const bad = scoreDataDanger(b.data, '', 'data', 0); if (bad) throw new ApiError(400, '谱面数据不合法：' + bad); }
    const data = JSON.stringify(b.data);
    if (data.length > 2 * 1024 * 1024) throw new ApiError(413, '谱面过大');
    const t = Math.floor(+b.updated_at || now());
    const exist = q.scoreGet.get(id);
    if (exist) {
      if (exist.user_id !== u.id) throw new ApiError(403, '该 id 已被占用');
      if (t < exist.updated_at) return { ___status: 409, conflict: true, server_updated_at: exist.updated_at };
    } else {                                     // v45.3 配额按会员态：vip 2000 / 免费 500
      /* v69.3 lib- 前缀留给曲库官方公版谱（seedLibrary）：id 在公开仓库里，不许别人先建同 id 把官方谱挤掉 */
      if (/^lib-/i.test(id)) throw new ApiError(400, '谱面 id 不合法');
      const cap = q.entActive.get(u.id, 'vip', now()) ? MAX_SCORES_VIP : MAX_SCORES;
      if (q.scoreCount.get(u.id).n >= cap) throw new ApiError(403, `云端谱面数量已达上限（${cap}${cap === MAX_SCORES ? '，开通会员可扩容至 ' + MAX_SCORES_VIP : ''}）`);
    }
    /* 期 1a §2.2：谱种 / 来源缓存在保存时现场算（scoreDataDanger 已通过），与写谱放进同一个 tx；行上有谱种覆盖时谱种仍取覆盖、只更新来源 */
    const kc = kindCalc(id, b.data, null);
    tx(() => {
      const ov = exist ? kindOvrOf((q.scoreKindOvrGet.get(id) || {}).kind_ovr) : null;
      q.scoreUpsertK.run(id, u.id, String(b.title || '').slice(0, 120), String(b.singer || '').slice(0, 60), data, t, now(), ov ? ov.pz : kc.pz, ov ? ov.sub : kc.sub, kc.src);
      /* v62.5 A1b：已发布谱的保存只改草稿（公开端读快照）；管理员改自己的谱免审，直接刷新快照 */
      if (exist && exist.status === 'published' && u.role === 'admin') q.scoreSnap.run(now(), id);
    });
    return { saved: true, updated_at: t };
  }],
  ['DELETE', /^\/api\/scores\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    const s = q.scoreGet.get(m[1]);
    if (!s) return { deleted: true };                                    // 幂等：不存在视为已删
    if (s.user_id !== u.id) throw new ApiError(403, '只能删除自己的曲谱');   // 所有权校验先于任何级联
    deleteScoreCascade(m[1], u.id);                                      // 事务：清引用 + 删本体
    return { deleted: true };
  }],

  /* -- 发布 / 下架到谱库（需创作者角色）-- */
  /* v60.0 审核流：创作者提交 → status='pending'（谱库不展示）→ 管理员通过才 'published'。
     管理员自己发布的谱直接上架（免自审）。返回 status 供前端显示「审核中」。 */
  ['POST', /^\/api\/scores\/([A-Za-z0-9_-]+)\/publish$/, true, (m, b, u) => {
    const s = needScore(m[1]);
    if (s.user_id !== u.id) throw new ApiError(403, '只能发布自己的曲谱');
    if (!isCreator(u)) throw new ApiError(403, '请先在个人中心「成为创作者」');
    /* 期 1a T7x / T7y：版权投诉成立锁定的、在回收站里的不能重新发布（编辑器原样弹出 error 文案）。
       平台下架的照常重发进待审，下架记录保留——队列据此标「重提」并显示原下架原因（D4） */
    /* 审核修（F2 / SEC-1 / D3）：作者先用自己的删除接口删掉云端行、再以同一 id 重传，行上的锁定 / 回收站记录就没了——再按该 id 的审计判一次（admHist） */
    const hist = s.takedown_lock || s.purge_at != null ? null : admHist(s);
    if (s.takedown_lock || (hist && hist.lock)) throw new ApiError(403, '这首谱因版权投诉成立已被锁定，不能重新发布；如有异议请联系 support@puyouquan.com', 'locked');
    if (s.purge_at != null || (hist && hist.del)) throw new ApiError(403, '这首谱已被平台删除，不能重新发布', 'deleted');
    const t = now();
    return tx(() => {
      /* v62.5 A1b 已发布谱再点发布＝「提交更新审核」：公开端在通过前一直是旧快照；
         草稿与快照相同则无事可审（返回 unchanged）；管理员免审直接刷新快照 */
      if (s.status === 'published') {
        if (!s.pub_dirty) return { published: true, status: 'published', unchanged: true };
        if (u.role === 'admin') { q.scoreSnap.run(t, s.id); q.scoreTakedownClear.run(s.id); baiduPush([s.id]); return { published: true, status: 'published', revision: 'applied' }; }
        q.scoreRevSet.run('pending', '', s.id);
        if (s.rev_status !== 'pending') q.scoreSubAt.run(t, s.id);   /* 期 1a §2.4：进入更新审核才记提交时间（重复点发布不动） */
        return { published: true, status: 'published', revision: 'pending' };
      }
      const st = u.role === 'admin' ? 'published' : 'pending';
      q.scoreReview.run(st, '', s.id);
      if (st === 'published') { q.scoreSnap.run(t, s.id); q.scoreTakedownClear.run(s.id); baiduPush([s.id]); }   /* v61.7 直发上架即推百度（未配 token 静默跳过）；期 1a：管理员直发同 T8 清下架记录 */
      else if (s.status !== 'pending') q.scoreSubAt.run(t, s.id);   /* 期 1a §2.4：新发布 / 驳回后重提 / 平台下架后重提进待审时记提交时间 */
      return { published: st === 'published', status: st, pending: st === 'pending' };
    });
  }],
  /* v60.6 曲谱实例缩图上传：制谱器把真实渲染的谱面首行光栅化后回传，谱库卡片直接当截图展示。
     只认本人的谱——别人不能给你的谱换封面（栅格已无脚本面，剩下的风险只有「贴错图」）。 */
  ['PUT', /^\/api\/scores\/([A-Za-z0-9_-]+)\/thumb$/, true, (m, b, u) => {
    const s = needScore(m[1]);
    if (s.user_id !== u.id) throw new ApiError(403, '只能为自己的曲谱生成缩图');
    /* v60.7 私有谱拒收：缩图只被公开接口消费（scoreThumbGet 要求 published），私有谱的缩图是
       纯死重——免费号 500 谱 ×220KB 可合法塞 110MB 进主库再被每日备份放大，堵住这个面 */
    if (s.status === 'private') throw new ApiError(403, '缩图仅用于已发布或审核中的曲谱');
    /* v60.7 频控：正常路径每次发布 1 张 + 补图每次 3 张，40/小时远够用，刷子直接 429 */
    const h = Math.floor(Date.now() / 3600000);
    if (thumbHour !== h) { thumbHour = h; thumbCount.clear(); }
    const c = (thumbCount.get(u.id) || 0) + 1; thumbCount.set(u.id, c);
    if (c > 40) throw new ApiError(429, '缩图上传过于频繁，请稍后再试');
    const { buf, mime } = decodeThumb(b && b.data);
    q.scoreThumbSet.run(buf, mime, now(), s.id, u.id);
    /* v62.5 A1b：缩图同属发布快照——已发布谱换图只进草稿，随下次更新审核通过才外发；
       管理员直发的谱（快照在发布那一刻已建好、缩图随后才传上来）与管理员自己的谱免审同步 */
    if (s.status === 'published' && u.role === 'admin') q.scorePubThumb.run(s.id);
    return { saved: true, bytes: buf.length, mime };
  }],
  ['POST', /^\/api\/scores\/([A-Za-z0-9_-]+)\/unpublish$/, true, (m, b, u) => {
    const s = needScore(m[1]);
    if (s.user_id !== u.id) throw new ApiError(403, '无权操作');
    tx(() => {
      q.scoreSetStatus.run('private', s.id, u.id);
      q.scoreRevSet.run('', '', s.id);   // v62.5 下架连带清掉进行中的更新审核
      /* 期 1a T1：作者下架已上架的谱记下架方（原值是 platform 时不动，SQL 里判）；T1′ 撤回待审 / 驳回 / 私有的不动下架记录 */
      if (s.status === 'published') q.scoreOwnerTakedown.run(now(), s.id);
    });
    return { unpublished: true };
  }],

  /* -- v62.9 A4 预约登记（筹备中的内容：不收钱，上线后站内通知）-- */
  ['POST', /^\/api\/reserve$/, true, (m, b, u) => {
    const kind = String(b.kind || '');
    if (!RESERVE_KINDS.has(kind)) throw new ApiError(400, '该内容不支持预约');
    if (RESERVE_CLOSED.has(kind)) {
      if (q.reserveMine.all(u.id).some(r => r.kind === kind)) return { reserved: true, kind };
      throw new ApiError(400, '该内容已停止预约');
    }
    q.reserveAdd.run(u.id, kind, now());
    return { reserved: true, kind };
  }],
  ['GET', /^\/api\/me\/reserves$/, true, (m, b, u) => ({ reserves: q.reserveMine.all(u.id) })],
  /* -- v62.9 A4 ⑥ 举报（看谱页 ⚙「举报这首谱」；未登录也能举报，按 登录号/IP 摘要 + 理由 去重）-- */
  ['POST', /^\/api\/report$/, false, (m, b, _u, req) => {
    const sid = String(b.score_id || ''), reason = String(b.reason || '');
    if (!ID_RE.test(sid) && !/^seed[a-z0-9]{6,}$/.test(sid)) throw new ApiError(400, '曲谱 id 不合法');
    if (!REPORT_REASONS.has(reason)) throw new ApiError(400, '请选择举报理由');
    if (!q.scoreGet.get(sid)) throw new ApiError(404, '曲谱不存在');
    const u = authUser(req);
    const who = u ? 'u:' + u.id : 'ip:' + sha256(ipOf(req) + '|rep').slice(0, 16);
    q.reportAdd.run(sid, u ? u.id : null, who, reason, String(b.note || '').slice(0, 300), now());
    return { reported: true };
  }],
  /* -- v60.0 平台管理（全部需 role='admin'；写操作一律记 admin_logs 审计）-- */
  ['GET', /^\/api\/admin\/overview$/, true, (m, b, u) => {
    requireAdmin(u);
    const roles = {}; q.userCountRole.all().forEach(r => { roles[r.role] = r.n; });
    const sts = {}; q.scoreCountBySt.all().forEach(r => { sts[r.status] = r.n; });
    const paid = q.orderPaidAgg.get();
    return { users: q.userCount.get().n, roles, scores: q.scoreCountAll.get().n, scoreStatus: sts,
      pending: sts.pending || 0, published: sts.published || 0, revisions: q.revPendingCount.get().n,
      reports: q.reportOpenCount.get().n, reserves: Object.fromEntries(q.reserveCount.all().map(r => [r.kind, r.n])),
      orders: { paid: paid.n, amount_fen: paid.fen },
      funnel: q.eventStatsU.all(now() - 7 * 86400), metrics: eventMetrics(), uiModes: uiModes7(),
      /* 分类升级 P0：新建谱按用途 / 谱行 / 入口 / 首次拆分（近 7 天）＋谱库筛选点击（lib:） */
      createStack: createStack7(7), libCmd: libCmd7(),
      /* 平台方案期 0 §4.1.4：新口径并列（旧字段一个不删）——统计卡 *_v2、北极星新口径 north7_v2（旧 metrics.north7 照旧）、近 7 日关键事件固定列出 */
      ...overviewV2() };
  }, 'overview.view'],
  ['GET', /^\/api\/admin\/users$/, true, (m, b, u, req) => {
    requireAdmin(u);
    const kw = (new URL(req.url, 'http://x').searchParams.get('q') || '').trim().slice(0, 40);
    /* 期 0 §1.2：手机号只认完整 11 位精确命中（片段 LIKE 可逐位猜号）；其余关键词只搜昵称 */
    const rows = !kw ? q.userRecent.all(50)
      : PHONE_RE.test(kw) ? [q.userByPhoneX.get(kw)].filter(Boolean)
      : q.userSearchNick.all('%' + kw.replace(/[%_\\]/g, '') + '%', 50);
    return { users: rows.map(r => ({ ...r, phone: PHONE_RE.test(r.phone) ? r.phone.replace(/^(\d{3})\d{4}/, '$1****') : '' })) };
  }, 'user.view'],
  ['POST', /^\/api\/admin\/users\/([A-Za-z0-9_-]+)\/role$/, true, (m, b, u) => {
    requireAdmin(u);
    const target = needUser(m[1]), role = String(b.role || '');
    if (target.id === SYS_ID) throw new ApiError(403, '系统账号不能改角色');   /* v70.7 审核修：sys0000 只做审计署名 */
    if (!['user', 'creator', 'admin'].includes(role)) throw new ApiError(400, '角色只能是 user / creator / admin');
    if (target.id === u.id && role !== 'admin') throw new ApiError(400, '不能取消自己的管理员身份（请由另一位管理员操作，或用服务器 CLI）');
    /* 期 0（§2.2「HTTP 不能任命或降级管理员」）：网页只能在 user / creator 之间改；管理员的任免只走服务器 CLI（admin.js set-role） */
    if (role === 'admin') throw new ApiError(403, '管理员只能在服务器上用命令行任命');
    if (target.role === 'admin') throw new ApiError(403, '不能在网页上改动管理员的角色（请用服务器命令行）');
    q.userSetRole.run(role, target.id);
    adminLog(u.id, 'role', target.id, target.role + '→' + role);
    return { ok: true, role };
  }, 'user.role'],
  ['POST', /^\/api\/admin\/users\/([A-Za-z0-9_-]+)\/grant$/, true, (m, b, u) => {
    requireAdmin(u);
    const target = needUser(m[1]);
    const kind = String(b.kind || '').trim(), days = Math.max(0, Math.min(3650, parseInt(b.days, 10) || 0));
    if (!/^[a-z0-9_]{2,32}$/.test(kind)) throw new ApiError(400, '权益类型不合法（小写字母/数字/下划线）');
    const t = now();
    const cur = q.entActive.get(target.id, kind, t);
    const expires = days > 0 ? ((cur && cur.expires_at > t) ? cur.expires_at : t) + days * 86400 : 0;
    q.entAdd.run(crypto.randomUUID(), target.id, kind, expires, 'admin:' + u.id, t);
    adminLog(u.id, 'grant', target.id, kind + (days ? '+' + days + '天' : '（永久）'));
    return { ok: true, kind, expires_at: expires };
  }, 'ent.grant'],
  ['POST', /^\/api\/admin\/users\/([A-Za-z0-9_-]+)\/revoke$/, true, (m, b, u) => {
    requireAdmin(u);
    const target = needUser(m[1]), kind = String(b.kind || '').trim();
    if (!kind) throw new ApiError(400, '缺少权益类型');
    q.entDel.run(target.id, kind);
    adminLog(u.id, 'revoke', target.id, kind);
    return { ok: true };
  }, 'ent.grant'],
  ['GET', /^\/api\/admin\/reviews$/, true, (m, b, u, req) => {
    requireAdmin(u);
    const sp = new URL(req.url, 'http://x').searchParams;
    const st = (sp.get('status') || 'pending');
    if (!['pending', 'published', 'rejected'].includes(st)) throw new ApiError(400, '状态不合法');
    /* 期 0 §6.5：keyset 分页（cursor＝<排序时间>:<rowid>，limit 默认 50、上限 200；sort=pub_at 按上架时间）。
       不带新参数时与之前完全一样（同序、50 条），响应只多一个 next（还有下一页时给出，旧页「加载更多」用它） */
    const sort = sp.get('sort') === 'pub_at' ? 'pub_at' : 'updated';
    const limit = Math.max(1, Math.min(200, parseInt(sp.get('limit'), 10) || 50));
    const cur = /^(\d{1,12}):(\d{1,15})$/.exec(sp.get('cursor') || '');
    if (sp.get('cursor') && !cur) throw new ApiError(400, 'cursor 不合法');
    const BIG = 9e15;
    const rows = sort === 'pub_at' ? q.reviewListPub.all(st, cur ? +cur[1] : BIG, cur ? +cur[2] : BIG, limit + 1)
      : cur || limit !== 50 ? q.reviewPageUpd.all(st, cur ? +cur[1] : BIG, cur ? +cur[2] : BIG, limit + 1)
      : q.reviewList.all(st, limit + 1);
    const more = rows.length > limit, page = rows.slice(0, limit), last = page[page.length - 1];
    return { status: st, next: more && last ? (sort === 'pub_at' ? (last.pub_at || 0) : last.updated_at) + ':' + last.rid : null,
      scores: page.map(r => { const o = { ...r, phone: PHONE_RE.test(r.phone) ? r.phone.replace(/^(\d{3})\d{4}/, '$1****') : '' }; delete o.rid; return o; }) };
  }, 'content.view'],
  /* v62.9 A4 举报处理：列未处理举报（按谱聚合计数）；处理＝关闭该谱全部未处理举报（下架另走审核下架接口） */
  ['GET', /^\/api\/admin\/reports$/, true, (m, b, u) => { requireAdmin(u); return { reports: q.reportOpen.all(100) }; }, 'report.handle'],
  ['POST', /^\/api\/admin\/reports\/([A-Za-z0-9_-]+)\/close$/, true, (m, b, u) => {
    requireAdmin(u);
    const r = q.reportClose.run(now(), u.id, m[1]);
    adminLog(u.id, 'report-close', m[1], '处理举报 ' + r.changes + ' 条');
    return { closed: r.changes };
  }, 'report.handle'],
  /* 平台方案期 0 §5.2 审核预览一次性令牌：后台接口收口到 www 之后，zhipu 上的编辑器 ?review= 预览改走 /api/review/scores/:id?rt=。
     后台点「预览」先在 www 签发令牌（128 位随机，库里只存哈希）：绑谱 id 与签发人、5 分钟有效、最多读 3 次（容许刷新） */
  ['POST', /^\/api\/admin\/review-ticket$/, true, (m, b, u) => {
    requireAdmin(u);
    const s = admState(String(b.id || ''));
    /* 期 1a §2.7 / §3.14：私有谱签预览令牌前必须给原因——view:score 与 review-ticket 两行同一事务提交。
       审核修第 2 轮（R1-SEC2-RACE）：先取时间点 t，view:score、令牌、review-ticket 三行同一个 t——读取侧按「签发之后（含同一秒）填过原因」判，
       原先先写 view:score 再取 t，两次取值跨秒时令牌签出后第一次读取就被误拒 403 */
    const t = now();
    if (s.status === 'private') admViewPrivate(u, s, b.reason, t);
    const rt = crypto.randomBytes(16).toString('base64url');
    q.rtAdd.run(sha256(rt), s.id, u.id, t + RT_TTL, t);
    adminLog(u.id, 'review-ticket', s.id, s.title || '', t);
    return { rt, exp: t + RT_TTL, url: ZHIPU_ORIGIN + '/?review=' + encodeURIComponent(s.id) + '&rt=' + rt };
  }, 'content.review'],
  ['GET', /^\/api\/review\/scores\/([A-Za-z0-9_-]+)$/, true, (m, b, u, req) => {
    const rt = new URL(req.url, 'http://x').searchParams.get('rt') || '';
    const bad = () => new ApiError(403, '预览链接已失效，请从后台重新打开预览');
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(rt) || !u || u.role !== 'admin') throw bad();
    const h = sha256(rt), row = q.rtGet.get(h), t = now();
    if (!row || row.score_id !== m[1] || row.user_id !== u.id || row.exp <= t) throw bad();
    const s = needScore(m[1]);
    /* 审核修 SEC-2：签令牌时谱还不是私有（没填原因），之后作者撤回成私有——剩下的读取次数不能绕过「看私有草稿要填原因」：
       要这位管理员在签发之后为这首谱填过原因（view:score；私有谱签令牌时同一事务写的那一行就算），否则 403、不消耗次数 */
    if (s.status === 'private' && !q.viewSince.get(s.id, row.created_at, u.id)) throw new ApiError(403, '这首谱已变成私有草稿，请从后台重新打开预览（需填写原因）');
    if (!q.rtUse.run(h, RT_USES, t).changes) throw bad();
    return { score: adminScoreView(s, u.id) };
  }],
  /* 审核预览：管理员按 id 读任意谱（含未上架的 pending），供编辑器 ?review=ID 进观看模式核对谱面。
     期 1a：只增字段（§3.4）；私有谱要 ?reason=（§2.7，先写 view:score 审计再取数据） */
  ['GET', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)$/, true, (m, b, u, req) => {
    requireAdmin(u);
    const s = needScore(m[1]);
    if (s.status === 'private') admViewPrivate(u, s, new URL(req.url, 'http://x').searchParams.get('reason'));
    return { score: adminScoreView(s, u.id) };
  }, 'content.view'],
  /* 期 1a §3.8：加 return（退回修改）、状态前置（非法转移 409 bad_state）、下架方列、自操作禁止；src:'preview'＝预览内操作条发起（审计 detail 末尾加「 · 预览内」）。
     期 0 的四种响应形状不变：{ok, status} 或 {ok, status:'published', revision:'applied'|'rejected'} */
  ['POST', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)\/review$/, true, (m, b, u) => {
    requireAdmin(u);
    const s = admState(m[1]);
    const act = String(b.action || '');
    if (!['approve', 'reject', 'unpublish', 'return'].includes(act)) throw new ApiError(400, '操作只能是 approve / reject / unpublish / return');
    if (act === 'unpublish') admPerm('content.takedown');
    admNotSelf(s, u);
    let note = String(b.note || '').slice(0, 200);
    if (act === 'reject' && !note) throw new ApiError(400, '驳回需填写原因（会展示给创作者）');
    if (act === 'return') {
      if (/^lib-/.test(s.id)) throw new ApiError(409, '当前状态不能执行这个操作：官方曲库谱的信息只在仓库改，不能退回修改', 'bad_state');   /* 审核修 F7 */
      note = admText(b.note, 1, NOTE_MAX, '退回修改需填写意见（1–' + NOTE_MAX + ' 字，会通过站内信发给作者）');
    }
    return admReviewApply(s, act, note, u, { takedown: b.takedown === true, suffix: b.src === 'preview' ? ' · 预览内' : '' });
  }, 'content.review'],
  /* ===== 平台方案期 1a 新后台路由（docs/spec-2026-12-admin-1a.md §3）：全部仍走期 0 的 adminGate ＋ requireAdmin；第 5 个元素＝期 3 权限点（只标注） ===== */
  /* §3.2 筛选项、模板与计数（一次取齐，前端不硬编码谱种表）；me＝当前管理员 id（前端判「本人」用，服务端仍以 §2.8 为准） */
  ['GET', /^\/api\/admin\/meta$/, true, (m, b, u) => {
    requireAdmin(u);
    return { pz: KIND.PZ.map(p => ({ id: p.id, name: p.name, subs: p.subs.map(x => ({ id: x.id, name: x.name })) })),
      src: SRC_NAMES, tpl: { reject: tplGet('reject_tpl'), return: tplGet('return_tpl') },
      limits: { bulk: BULK_MAX, page: 200, purge_days: PURGE_DAYS, reason_min: REASON_MIN, reason_max: REASON_MAX, note_max: NOTE_MAX },
      counts: { queue: q.cntQueue.get().n, platform: q.cntPlatform.get().n, recycle: q.cntRecycle.get().n },
      kind_pending: q.kindPending.get().n, me: u.id };
  }, 'content.view'],
  /* §3.3 全部曲谱 ＋ 审核队列（status=queue）：keyset 分页，只取轻字段（不选 data / pub_data / 缩图二进制、不给手机号） */
  ['GET', /^\/api\/admin\/scores$/, true, (m, b, u, req) => {
    requireAdmin(u);
    const sp = new URL(req.url, 'http://x').searchParams;
    const status = sp.get('status') || 'all';
    if (!ADM_STATUS.has(status)) throw new ApiError(400, '状态不合法');
    const o = { status, officialId: offId(), limit: 0 };
    if (status === 'queue' && sp.get('type')) {
      if (!['new', 'revision', 'resubmit'].includes(sp.get('type'))) throw new ApiError(400, '类型只能是 new / revision / resubmit');
      o.type = sp.get('type');
    }
    const kind = sp.get('kind');
    if (kind) {
      const mm = /^([a-z]{2,16})(?:\.([a-z]{2,16}))?$/.exec(kind);
      if (!mm || !KIND.pzHas(mm[1], mm[2] || '')) throw new ApiError(400, '谱种不合法', 'bad_kind');
      o.kind = { pz: mm[1], sub: mm[2] || '' };
    }
    const src = sp.get('src');
    if (src) { if (!Object.prototype.hasOwnProperty.call(SRC_NAMES, src)) throw new ApiError(400, '来源只能是 ' + Object.keys(SRC_NAMES).join(' / ')); o.src = src; }
    const off = sp.get('official');
    if (off != null && off !== '') { if (off !== '1' && off !== '0') throw new ApiError(400, 'official 只能是 1 / 0'); o.official = +off; }
    const owner = sp.get('owner');
    if (owner) { if (!/^[A-Za-z0-9_-]{1,64}$/.test(owner)) throw new ApiError(400, '作者 id 不合法'); o.owner = owner; }
    /* 审核修 F5：按 id 取一项（详情页直接打开时定位用；列表项不含谱面，私有草稿也不要原因） */
    const oneId = sp.get('id');
    if (oneId) { if (!ID_RE.test(oneId)) throw new ApiError(400, '曲谱 id 不合法'); o.id = oneId; }
    const kw = String(sp.get('q') || '').trim().slice(0, 40);
    if (kw) o.q = kw;
    if (status === 'published') o.sort = sp.get('sort') === 'updated' ? 'updated' : 'pub_at';
    o.cursor = admCursorOf(sp);
    const limit = admLimitOf(sp.get('limit'), 50);
    o.limit = limit + 1;
    const rows = adminScoreList(o), t = now();
    const more = rows.length > limit, page = rows.slice(0, limit), last = page[page.length - 1];
    const key = r => status === 'queue' ? r.sub_at : r.sortk;
    return { items: page.map(r => admItem(r, u.id, status === 'queue', t)),
      next: more && last ? (key(last) || 0) + ':' + last.rid : null, kind_pending: q.kindPending.get().n };
  }, 'content.view'],
  /* §3.5 元数据逐项 ＋ 谱面数量对比（服务端解析 data 与 pub_data 计数，不渲染）；新发布只给 cur；私有谱要 ?reason= */
  ['GET', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)\/diff$/, true, (m, b, u, req) => {
    requireAdmin(u);
    const s = admState(m[1]);
    if (s.status === 'private') admViewPrivate(u, s, new URL(req.url, 'http://x').searchParams.get('reason'));
    const dp = q.scoreDataPair.get(s.id) || {};
    let d = null; try { d = JSON.parse(dp.data); } catch (_) { d = null; }
    const bad = !d || typeof d !== 'object' || Array.isArray(d);
    const dd = bad ? {} : d;
    let danger = bad ? 'data（无法解析）' : '';
    if (!bad) { try { danger = scoreDataDanger(d, '', 'data', 0) || ''; } catch (_) { danger = 'data（检查出错）'; } }
    const cur = diffSide(dd, s.title, s.singer, s.thumb_at);
    const pub = s.status === 'published' && dp.pub_data != null ? diffSide(dataObjOf(dp.pub_data), s.pub_title, s.pub_singer, s.pub_thumb_at) : null;
    const qt = admQueueType(s);
    return { id: s.id, type: qt.type, src: srcNorm(dd.src), danger, resubmit: qt.resubmit, cur, pub,
      changed: pub ? Object.keys(cur).filter(k => JSON.stringify(cur[k]) !== JSON.stringify(pub[k])) : [] };
  }, 'content.view'],
  /* §3.6 审核与处置历史（不含被拒行）＋ 该谱全部举报；不给手机号、不给举报人身份 */
  ['GET', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)\/history$/, true, (m, b, u) => {
    requireAdmin(u);
    const s = admState(m[1]);
    return { logs: q.logsByTarget.all(s.id).map(l => ({ at: l.at, action: l.action, admin: l.admin_id === SYS_ID ? '系统' : (l.nickname || ''), via: l.via || 'http', detail: l.detail || '' })),
      reports: q.reportsByScore.all(s.id).map(r => ({ reason: r.reason, note: r.note || '', status: r.status, at: r.at })) };
  }, 'content.view'],
  /* §3.7 草稿缩图（公开缩图接口只出已上架快照）：只对待审 / 已驳回 / 已上架；私有或没有缩图 → 404（空体） */
  ['GET', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)\/thumb$/, true, (m, b, u) => {
    requireAdmin(u);
    const r = ID_RE.test(m[1]) && q.scoreDraftThumb.get(m[1]);
    if (!r || !r.thumb || !['pending', 'rejected', 'published'].includes(r.status)) return { ___status: 404, ___raw: '', ___ctype: 'text/plain; charset=utf-8', ___cache: 'no-store' };
    return { ___raw: Buffer.from(r.thumb), ___ctype: r.thumb_mime || 'image/webp', ___cache: 'private, max-age=86400',
      ___headers: { 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' } };
  }, 'content.view'],
  /* §3.9 平台下架（T2）：note 必填 1–200 字；lock＝版权投诉成立锁定（作者不能再发布） */
  ['POST', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)\/takedown$/, true, (m, b, u) => {
    requireAdmin(u);
    const s = admState(m[1]);
    admNotSelf(s, u);
    return admTakedownApply(s, admNote(b.note), b.lock === true, u, '');
  }, 'content.takedown'],
  /* §3.10 重新上架（T3，原样恢复快照与上架时间）/ 移出回收站（T5，停在「平台下架」） */
  ['POST', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)\/restore$/, true, (m, b, u) => {
    requireAdmin(u);
    const s = admState(m[1]);
    admNotSelf(s, u);
    if (s.purge_at != null) {
      q.scorePurgeSet.run(null, s.id);
      adminLog(u.id, 'content:restore', s.id, (s.title || '') + ' · 移出回收站');
      return { ok: true, status: 'private', recycled: 0 };
    }
    if (s.status === 'private' && s.takedown_by === 'owner') throw new ApiError(409, '作者自己下架的谱只能由作者重新发布', 'bad_state');
    if (s.status !== 'private' || s.takedown_by !== 'platform') throw badState(s);
    if (s.pub_at == null) throw new ApiError(409, '这首谱没有上架过的版本，请作者重新发布后走审核', 'bad_state');
    q.scoreRestore.run(s.id);
    admNotify(s, u, '你的曲谱' + nmOf(s) + '已恢复上架', '平台已恢复这首谱在谱库的展示。', 'https://puku.puyouquan.com/kanpu.html?pub=' + encodeURIComponent(s.id));
    adminLog(u.id, 'content:restore', s.id, (s.title || '') + ' · 重新上架');
    return { ok: true, status: 'published' };
  }, 'content.takedown'],
  /* §3.11 谱种覆盖（只改平台分类口径，谱名印在谱面上不动）：{pz, sub} 或 {clear:true}；官方曲库谱只在仓库改 */
  ['POST', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)\/kind$/, true, (m, b, u) => {
    requireAdmin(u);
    const s = admState(m[1]);
    admNotSelf(s, u);
    if (/^lib-/.test(s.id)) throw new ApiError(409, '官方曲库谱的谱种只在仓库改', 'bad_state');
    const old = s.kind_pz ? s.kind_pz + '.' + (s.kind_sub || '') : '推断中';
    if (b.clear === true) {
      const k = kindCalc(s.id, (q.scoreDataPair.get(s.id) || {}).data, null);
      q.scoreKindOvrSet.run(null, k.pz, k.sub, s.id);
      adminLog(u.id, 'content:kind', s.id, '清除覆盖 → ' + k.pz + '.' + k.sub);
      return { ok: true, kind: { pz: k.pz, sub: k.sub }, kind_ovr: 0 };
    }
    const pz = typeof b.pz === 'string' ? b.pz : '', sub = typeof b.sub === 'string' ? b.sub : '';
    if (!pz || !sub || !KIND.pzHas(pz, sub)) throw new ApiError(400, '谱种不合法', 'bad_kind');
    q.scoreKindOvrSet.run(JSON.stringify({ pz, sub }), pz, sub, s.id);
    adminLog(u.id, 'content:kind', s.id, old + ' → ' + pz + '.' + sub + '（覆盖）');
    return { ok: true, kind: { pz, sub }, kind_ovr: 1 };
  }, 'content.takedown'],
  /* §3.12 平台删除（T4）：先按 T2 下架，再进回收站 30 天（到期由 housekeep 级联删除）；原因走查询串 ?reason=（分发器对 DELETE 不读请求体） */
  ['DELETE', /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)$/, true, (m, b, u, req) => {
    requireAdmin(u);
    const s = admState(m[1]);
    admNotSelf(s, u);
    const reason = admText(new URL(req.url, 'http://x').searchParams.get('reason'), 2, NOTE_MAX, '删除原因需为 2–' + NOTE_MAX + ' 字（会通过站内信发给作者）');
    if (s.purge_at != null) throw badState(s);
    const t = now(), pa = t + PURGE_DAYS * 86400;
    if (s.status === 'published' || s.status === 'pending' || s.status === 'rejected') q.scoreTakedown.run(reason, reason, t, s.takedown_lock ? 1 : 0, s.id);
    q.scorePurgeSet.run(pa, s.id);
    admNotify(s, u, '你的曲谱' + nmOf(s) + '已被平台删除', '原因：' + reason + '。这首谱已从谱库移除，' + PURGE_DAYS + ' 天后从服务器彻底清除。如有异议请联系 support@puyouquan.com。', '');
    adminLog(u.id, 'content:delete', s.id, (s.title || '') + ' · ' + reason + ' · 清除日 ' + ymdBJ(pa));
    return { ok: true, status: 'private', purge_at: pa };
  }, 'content.delete'],
  /* §3.13 批量驳回 / 下架（≤50，同一原因）：按 ids 顺序逐条，与单条同一段代码；任一条不满足即抛错，分发器的 tx() 整体回滚（被拒审计除外，单独写）。
     写额度按条数扣（不够 → 429、什么都不写）；各审计行共享本次 req_id，detail 末尾加「 · 批量 n 首」 */
  ['POST', /^\/api\/admin\/scores\/bulk$/, true, (m, b, u) => {
    requireAdmin(u);
    const ids = b.ids;
    if (!Array.isArray(ids) || !ids.length) throw new ApiError(400, '请至少选一首');
    if (ids.length > BULK_MAX) throw new ApiError(400, '一次最多处理 ' + BULK_MAX + ' 首', 'too_many');
    if (ids.some(x => typeof x !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(x)) || new Set(ids).size !== ids.length) throw new ApiError(400, '曲谱 id 不合法或有重复');
    const act = String(b.act || '');
    if (act !== 'reject' && act !== 'takedown') throw new ApiError(400, '批量操作只能是 reject / takedown');
    const note = admNote(b.note);
    adminWriteQuotaN(u, ids.length - 1);
    const n = ids.length, sfx = ' · 批量 ' + n + ' 首', items = [];
    const itemErr = (i, id, title, why) => new ApiError(409, '第 ' + (i + 1) + ' 首' + (title ? '《' + title + '》' : '（' + id + '）') + why + '；本次批量未执行任何操作', 'bulk_item', { index: i, id });
    ids.forEach((id, i) => {
      const s = ID_RE.test(id) && q.scoreState.get(id);
      if (!s) throw itemErr(i, id, '', '不存在');
      if (s.user_id === u.id) throw new ApiError(403, SELF_MSG, 'self_op', { index: i, id });
      if (act === 'reject') {
        if (!(s.status === 'pending' || (s.status === 'published' && s.rev_status === 'pending'))) throw itemErr(i, id, s.title, '当前是「' + admStLabel(s) + '」，不能驳回');
        const r = admReviewApply(s, 'reject', note, u, { suffix: sfx });
        items.push(Object.assign({ id }, r.revision ? { status: r.status, revision: r.revision } : { status: r.status }));
      } else {
        if (!(s.status === 'published' || s.status === 'pending') || s.purge_at != null) throw itemErr(i, id, s.title, '当前是「' + admStLabel(s) + '」，不能下架');
        const r = admTakedownApply(s, note, false, u, sfx);
        items.push({ id, status: r.status });
      }
    });
    return { ok: true, act, n, req_id: ctxReqId(), items };
  }, 'content.takedown'],
  /* §3.15 改模板（驳回 / 退回修改）：1–10 条，每条 2–60 字、不含控制字符，去重后存 JSON；读走 meta 的 tpl */
  ['PUT', /^\/api\/admin\/settings\/([A-Za-z0-9_]{1,40})$/, true, (m, b, u) => {
    requireAdmin(u);
    const k = m[1];
    if (k !== 'reject_tpl' && k !== 'return_tpl') throw new ApiError(404, '设置项不存在');
    const v = b.v;
    if (!Array.isArray(v) || v.length < 1 || v.length > 10) throw new ApiError(400, '模板需为 1–10 条');
    const out = [];
    for (const x of v) {
      const t = typeof x === 'string' ? x.trim() : '';
      if (ulen(t) < 2 || ulen(t) > 60 || /[\u0000-\u001f\u007f]/.test(t)) throw new ApiError(400, '每条模板需为 2–60 字，不含控制字符');
      if (out.indexOf(t) < 0) out.push(t);
    }
    q.setPut.run(k, JSON.stringify(out), u.id, now());
    adminLog(u.id, 'sys:setting', k, out.length + ' 条');
    return { ok: true, k, v: out };
  }, 'sys.config'],
  /* v60.87 官方公告（广播站内信）：全体用户可见（近 90 天窗口），落审计日志 */
  ['POST', /^\/api\/admin\/broadcast$/, true, (m, b, u) => {
    requireAdmin(u);
    const title = String(b.title || '').trim();
    if (!title || title.length > 80) throw new ApiError(400, '公告标题需为 1-80 个字符');
    const body = String(b.body || '').trim().slice(0, 2000);
    const link = String(b.link || '').trim();
    if (link && !siteLinkOk(link)) throw new ApiError(400, '链接只能是站内地址（puyouquan.com）');
    notify(null, 'announce', title, body, link);
    adminLog(u.id, 'broadcast', '', title);
    return { ok: true };
  }, 'ops.bcast'],
  /* -- v60.88 管理控制台强化（admin.html 独立页）-- */
  /* 公告历史（含已读人数）与撤回：撤回=连读记录一并删（事务），全站消息卡即刻消失 */
  ['GET', /^\/api\/admin\/broadcasts$/, true, (m, b, u) => {
    requireAdmin(u);
    return { broadcasts: q.msgBroadcasts.all() };
  }, 'ops.bcast'],
  ['DELETE', /^\/api\/admin\/broadcasts\/(\d+)$/, true, (m, b, u) => {
    requireAdmin(u);
    const msg = q.msgGet.get(+m[1]);
    if (!msg || msg.user_id != null) throw new ApiError(404, '公告不存在');
    if (!retractBroadcast(+m[1])) throw new ApiError(404, '公告不存在');
    adminLog(u.id, 'bcast-del', String(m[1]), msg.title || '');
    return { ok: true };
  }, 'ops.bcast'],
  /* 兑换码 HTTP 化（此前只有服务器 CLI）：生成 + 最近列表。码面与 CLI 同一格式（PYQ-XXXX-XXXX-XXXX） */
  ['POST', /^\/api\/admin\/codes$/, true, (m, b, u) => {
    requireAdmin(u);
    const kind = String(b.kind || '').trim();
    if (!/^[a-z0-9_]{2,32}$/.test(kind)) throw new ApiError(400, '权益类型需为 2-32 位小写字母/数字/下划线（如 vip / pack_kaobian）');
    const days = Math.max(0, Math.min(3650, +b.days || 0));
    const count = Math.max(1, Math.min(200, +b.count || 1));
    const codes = genRedeemCodes(kind, days, count);   /* 期 1a §3.16：生成逻辑抽到 db.js，与 admin.js gen-codes 共用 */
    adminLog(u.id, 'codes', '', kind + ' ×' + count + '（' + (days > 0 ? days + ' 天' : '永久') + '）');
    return { codes, kind, days };
  }, 'ops.codes'],
  /* 期 1a §3.16：加筛选（state＝all / unused / used、kind）与 keyset 翻页（cursor＝<created_at>:<rowid>，limit 缺省 100——与旧页同数——上限 200）。
     不带参数＝与期 0 同样的 100 条，只多一个 next；每行只增 used_nick（使用人昵称，不给手机号） */
  ['GET', /^\/api\/admin\/codes$/, true, (m, b, u, req) => {
    requireAdmin(u);
    const sp = new URL(req.url, 'http://x').searchParams;
    const state = sp.get('state') || 'all';
    if (!['all', 'unused', 'used'].includes(state)) throw new ApiError(400, 'state 只能是 all / unused / used');
    const kind = sp.get('kind') || '';
    if (kind && !/^[a-z0-9_]{2,32}$/.test(kind)) throw new ApiError(400, '权益类型不合法');
    const cursor = admCursorOf(sp), limit = admLimitOf(sp.get('limit'), 100);
    const rows = redeemPage({ state, kind, cursor, limit });
    const more = rows.length > limit, page = rows.slice(0, limit), last = page[page.length - 1];
    return { codes: page.map(r => ({ code: r.code, kind: r.kind, days: r.days, used_by: r.used_by, used_at: r.used_at, created_at: r.created_at, used_nick: r.used_by ? (r.used_nick || '') : null })),
      next: more && last ? last.created_at + ':' + last.rid : null };
  }, 'ops.codes'],
  /* 订单列表：带用户昵称与打码手机号（运营对账用） */
  ['GET', /^\/api\/admin\/orders$/, true, (m, b, u) => {
    requireAdmin(u);
    return { orders: q.orderList.all(50).map(o => {
      const ou = q.userById.get(o.user_id);
      return { id: o.id, kind: o.kind, amount_fen: o.amount_fen, channel: o.channel, status: o.status,
        created_at: o.created_at, paid_at: o.paid_at,
        nickname: ou ? ou.nickname : '', phone: (ou && PHONE_RE.test(ou.phone)) ? ou.phone.replace(/^(\d{3})\d{4}/, '$1****') : '' };
    }) };
  }, 'trade.view'],
  /* -- v60.90 课程发布工作台（v1 仅管理员；官方自制先行，签约/UGC 开课复用同一模型再放开）-- */
  ['GET', /^\/api\/admin\/courses$/, true, (m, b, u) => {
    requireAdmin(u);
    return { courses: q.courseAll.all() };
  }, 'ops.course'],
  ['GET', /^\/api\/admin\/courses\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    requireAdmin(u);
    const c = q.courseGet.get(m[1]);
    if (!c) throw new ApiError(404, '课程不存在');
    return { course: { ...c, data: JSON.parse(c.data || '{}') } };
  }, 'ops.course'],
  ['PUT', /^\/api\/admin\/courses\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    requireAdmin(u);
    const id = m[1];
    if (!/^[a-z0-9-]{3,48}$/.test(id)) throw new ApiError(400, '课程 id 需为 3-48 位小写字母/数字/连字符');
    const title = String(b.title || '').trim();
    if (!title || title.length > 60) throw new ApiError(400, '课程标题需为 1-60 字');
    const data = (b.data && typeof b.data === 'object') ? b.data : {};
    const chapters = Array.isArray(data.chapters) ? data.chapters : [];
    if (chapters.length > 30) throw new ApiError(400, '章节最多 30 个');
    for (const ch of chapters) if (!ch || typeof ch !== 'object' || !String(ch.title || '').trim()) throw new ApiError(400, '每个章节都需要标题');
    const raw = JSON.stringify(data);
    if (raw.length > 200 * 1024) throw new ApiError(413, '课程内容过大（上限 200KB）');
    const t = now();
    const exist = q.courseGet.get(id);
    if (exist && exist.status === 'published') {
      try { courseCheck(data); }
      catch (e) { if (e instanceof ApiError) throw new ApiError(e.status, '这门课已发布，保存即对学员生效，须先通过发布校验：' + e.message); throw e; }
    }
    q.courseUpsert.run(id, exist ? exist.user_id : u.id, title, String(b.subtitle || '').slice(0, 120),
      String(b.instrument || '').slice(0, 20), String(b.level || '').slice(0, 20),
      Math.max(0, Math.min(52, +b.weeks || 0)), String(b.intro || '').slice(0, 500),
      Math.max(0, Math.min(999, +b.sort || 0)), raw, exist ? exist.created_at : t, t);
    adminLog(u.id, 'course', id, (exist ? '更新' : '新建') + '课程 · ' + title);
    return { saved: true, id, status: exist ? exist.status : 'draft', live: !!(exist && exist.status === 'published') };
  }, 'ops.course'],
  ['POST', /^\/api\/admin\/courses\/([A-Za-z0-9_-]+)\/(publish|unpublish)$/, true, (m, b, u) => {
    requireAdmin(u);
    const c = q.courseGet.get(m[1]);
    if (!c) throw new ApiError(404, '课程不存在');
    const st = m[2] === 'publish' ? 'published' : 'draft';
    /* v61.8 发布校验强化：除「须有章节」外，闯关题结构非法（题干空/选项不在 2-4 个/答案序号越界）
       一律拒发并定位到章与题——防把坏题发到学习页让闯关卡死。草稿随便存，发布才把关（v63.3 起已发布课程的保存同样把关，见 courseCheck）。 */
    if (st === 'published') courseCheck(JSON.parse(c.data || '{}'));
    q.courseSetStatus.run(st, now(), c.id);
    adminLog(u.id, m[2] === 'publish' ? 'course-pub' : 'course-off', c.id, c.title);
    return { ok: true, status: st };
  }, 'ops.course'],
  ['DELETE', /^\/api\/admin\/courses\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    requireAdmin(u);
    const c = q.courseGet.get(m[1]);
    if (!c) throw new ApiError(404, '课程不存在');
    if (c.status === 'published') throw new ApiError(400, '已发布课程需先下架再删除');
    q.courseDelete.run(c.id);
    adminLog(u.id, 'course-del', c.id, c.title);
    return { ok: true };
  }, 'ops.course'],

  /* 用户详情：权益 / 订单 / 曲谱分状态计数——点开用户行即看全貌，不用再去 CLI 查 */
  ['GET', /^\/api\/admin\/users\/([A-Za-z0-9_-]+)\/detail$/, true, (m, b, u) => {
    requireAdmin(u);
    const target = needUser(m[1]);
    const byStatus = {};
    q.scoreList.all(target.id).forEach(s => { byStatus[s.status] = (byStatus[s.status] || 0) + 1; });
    return { user: pubUser(target),
      entitlements: q.entList.all(target.id),
      orders: q.orderByUser.all(target.id).slice(0, 10),
      scores: { total: q.scoreCount.get(target.id).n, byStatus } };
  }, 'user.view'],
  /* -- 平台方案期 0 §4.8 系统状态（只读；响应里只有「已配置 / 未配置」，绝不出现任何密钥值）-- */
  ['GET', /^\/api\/admin\/sys\/health$/, true, (m, b, u) => { requireAdmin(u); return sysHealth(); }, 'sys.view'],
  ['GET', /^\/api\/admin\/sys\/backups$/, true, (m, b, u) => {
    requireAdmin(u);
    return { status: readJson(BACKUP_STATUS_PATH), offsite: offsiteCfg(), local: localSnaps(), drills: q.drillList.all(20) };
  }, 'sys.view'],
  ['GET', /^\/api\/admin\/sys\/deploys$/, true, (m, b, u) => {
    requireAdmin(u);
    const d = readJson(DEPLOY_INFO_PATH);
    return { deploys: (d && Array.isArray(d.deploys) ? d.deploys : []).slice(-30).reverse(), api: VER };
  }, 'sys.view'],
  ['GET', /^\/api\/admin\/sys\/drills$/, true, (m, b, u) => { requireAdmin(u); return { drills: q.drillList.all(50) }; }, 'sys.view'],
  ['POST', /^\/api\/admin\/sys\/drills$/, true, (m, b, u) => {
    requireAdmin(u);
    const kind = ['restore', 'decrypt', 'other'].includes(b.kind) ? b.kind : 'restore';
    const result = b.result === 'fail' ? 'fail' : 'ok';
    const rto = b.rto_sec == null || b.rto_sec === '' ? null : Math.max(0, Math.min(86400 * 7, parseInt(b.rto_sec, 10) || 0));
    const note = String(b.note || '').slice(0, 500), at = parseInt(b.at, 10) > 0 ? Math.min(parseInt(b.at, 10), now()) : now();
    const r = q.drillAdd.run(at, u.id, kind, rto, result, note);
    adminLog(u.id, 'sys:drill', String(r.lastInsertRowid), kind + ' ' + result + (rto != null ? ' ' + rto + 's' : '') + (note ? ' · ' + note : ''));
    return { ok: true, id: Number(r.lastInsertRowid) };
  }, 'sys.config'],
  ['GET', /^\/api\/admin\/logs$/, true, (m, b, u, req) => {
    requireAdmin(u);
    /* v70.7 审核修：缺省不含被拒请求（ok=0），?deny=1 才含（后台「含被拒」筛选） */
    const withDeny = new URL(req.url, 'http://x').searchParams.get('deny') === '1';
    return { logs: (withDeny ? q.adminLogList : q.adminLogListOk).all(50).map(l => ({ ...l, admin_phone: PHONE_RE.test(l.admin_phone) ? l.admin_phone.replace(/^(\d{3})\d{4}/, '$1****') : '' })) };
  }, 'sys.audit'],

  /* -- v60.90 课程（公开读，无需登录）：章节=谱面+图文+练习任务，整包 JSON 出 -- */
  ['GET', /^\/api\/courses$/, false, () => ({
    courses: q.courseListPub.all().map(c => ({ ...c, data: JSON.parse(c.data || '{}') })),
  })],
  ['GET', /^\/api\/courses\/([A-Za-z0-9_-]+)$/, false, (m) => {
    const c = q.courseGetPub.get(m[1]);
    if (!c) throw new ApiError(404, '课程不存在或未发布');
    return { course: { ...c, data: JSON.parse(c.data || '{}') } };
  }],

  /* -- 公开谱库（谱库 puku，无需登录）-- */
  /* v62.7 A6（P1-34）：不带参数＝首页最新 200 首（附 total 供前端判断是否被截断）；
     ?q= 关键词（标题/演唱/署名）在**全库**里分页搜索——第 201 首起也搜得到；
     分类升级 P0：?pz= 谱种 / ?sub= 二级 / ?inst= 乐器（可与 ?q= 同用）同样在全库里筛、分页，卡片带 pz / sub / inst / also / fx（见 pubFilterOf） */
  ['GET', /^\/api\/pub\/scores$/, false, (m, b, u, req) => {
    const sp = new URL(req.url, 'http://x').searchParams;
    const kw = String(sp.get('q') || '').trim().slice(0, 40);
    const f = pubFilterOf(sp), ox = libOptsOf(sp);   /* 分类升级 P0：?pz=&sub=&inst= 在全库筛（不带条件＝原样）；P1：抽屉分面 / 专题 / 排序 / 可转 / 尾节 */
    const fil = !!(f.pz || f.sub || f.inst || ox.x || ox.zt || ox.sort !== 'new' || ox.conv === '1' || ox.more);
    if (!kw && !fil) return { scores: q.pubList.all().map(pubShape), total: q.pubTotal.get().n };
    const size = Math.min(60, Math.max(1, +sp.get('size') || 40)), page = Math.max(0, Math.min(200, +sp.get('page') || 0));
    /* 分类升级 P1 搜索（§七）：关键词先解析——乐器 / 谱种 / 二级 / 专题 / 调 / 编制等条件（接口参数显式给了的优先），剩下的词按曲名 / 演唱 / 署名 / 作曲搜 */
    const p = kw ? PZQ.parse(kw) : null;
    const f2 = Object.assign({}, f), o = { f: f2, words: kw, x: ox.x, zt: ox.zt, sort: ox.sort, more: ox.more };
    if (p) {
      o.words = p.words;
      if (!f2.pz && !f2.sub && (p.pz || p.sub)) { if (p.pz) f2.pz = p.pz; if (p.sub) f2.sub = p.sub; }
      if (!f2.inst && p.inst) f2.inst = p.inst;
      if (!o.zt && p.zt) o.zt = p.zt;
      if (p.style) o.style = p.style;
      if (p.acc || p.hacc || p.parts || p.key || p.fkey) { const x = o.x = Object.assign({ parts: [], keys: [], meters: [], speeds: [] }, o.x || {});
        if (p.acc) x.acc = true; if (p.hacc && !x.hacc) x.hacc = p.hacc;   /* 合唱谱「伴奏」三选（搜「合唱 带伴奏」「无伴奏」）；接口显式 ?hacc= 优先 */
        if (p.parts && !x.parts.length) x.parts = [p.parts]; if ((p.key || p.fkey) && !x.keys.length) x.keys = [p.key || p.fkey]; }
      if (p.keySort) o.keySort = p.keySort;
      if (p.tail) o.tail = p.tail;
      o.shichang = f2.sub === 'shichang' && !f2.pz;
    }
    /* 可转：显式 conv=1 / 0；没给时搜索（有曲名）默认含、浏览默认不含（§4.3 推荐默认） */
    o.conv = ox.conv === '1' || (ox.conv !== '0' && !!(p && o.words));
    const cards = q.pubAll.all().map(pubShape);
    let r = libQuery(cards, o), fb = '';
    /* 0 结果退路（T3）：去掉解析出的条件、只按剩下的词搜（显式接口参数照留），并说明「没有 X 的功能谱，下面是其他谱」。
       退路之后仍是 0 首：不给 fb（否则界面写「下面是其他谱」而下面一首都没有），列表照原条件的 0 结果返回；zero_result 由页面在 0 结果时照常记 */
    const parsed = !!(p && (p.pz || p.sub || p.inst || p.zt || p.style || p.acc || p.hacc || p.parts || p.key || p.fkey));
    if (!r.list.length && parsed && p.words) {
      const r2 = libQuery(cards, { f, words: p.words, x: ox.x, zt: ox.zt, sort: ox.sort, conv: false });
      if (r2.list.length) { fb = PZQ.fbNote(p); r = r2; }
    }
    const scores = r.list.slice(page * size, page * size + size).map(e => Object.assign(e.c, { sec: e.sec }, e.nota ? { nota: e.nota } : {}));
    const res = Object.assign(kw ? { q: kw } : {}, f2, { page, size, total: r.list.length, n0: r.n0, nConv: r.nConv, conv: o.conv ? 1 : 0, scores });
    if (r.tail) res.tail = r.tail;
    if (p) res.parse = { words: p.words, conds: p.conds, pz: p.pz, sub: p.sub, inst: p.inst, zt: p.zt, hacc: p.hacc, nota: p.nota, only: p.only, hint: p.hint, tail: p.tail, keySort: p.keySort };
    if (fb) res.fb = fb;
    return res;
  }],
  /* 分类升级 P0：谱种计数（一级 / 二级 / 简谱与五线谱「器乐」下的乐器），与列表共用 PQ_KIND.pzMatch；?q= 时按关键词命中的谱算（不缓存），否则走 catsCache。
     P1：另给可转数 conv；关键词改在内存里比（含作曲） */
  ['GET', /^\/api\/pub\/cats$/, false, (m, b, u, req) => {
    const kw = String(new URL(req.url, 'http://x').searchParams.get('q') || '').trim().slice(0, 40);
    if (kw) return Object.assign({ q: kw }, pubCats(pubKwCards(kw)));
    const st = q.pubStamp.get(), k = st.n + '|' + (st.t || 0), t = Date.now();
    if (catsCache.v && catsCache.k === k && t - catsCache.t < 60000) return catsCache.v;
    const v = pubCats(q.pubAll.all().map(pubShape)); catsCache.k = k; catsCache.t = t; catsCache.v = v;
    return v;
  }],
  ['GET', /^\/api\/pub\/scores\/([A-Za-z0-9_-]+)$/, false, (m) => {
    /* v60.97 浏览数：公开详情每次拉取 +1（先加后读，返回值即含本次）；
       stats 随谱带回（views/likes/favs），观看页头部直接显示 */
    q.viewInc.run(m[1]);
    const s = q.pubGet.get(m[1]);
    if (!s) throw new ApiError(404, '曲谱不存在或未发布');
    return { score: { ...s, data: JSON.parse(s.data) },
      stats: { views: s.views || 0, likes: s.likes || 0, favs: s.favs || 0 } };
  }],

  /* -- v62.0 课程独立页（SSR，无需登录）：/course/ 目录 · /course/<id> 课程页 · /course/sitemap.xml -- */
  ['GET', /^\/course\/sitemap\.xml$/, false, () => {
    const rows = q.courseListPub.all();
    const urls = [`  <url><loc>${SITE_HOST}/course/</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`]
      .concat(rows.map(r => {
        const lm = r.updated_at ? `<lastmod>${new Date(r.updated_at * 1000).toISOString().slice(0, 10)}</lastmod>` : '';
        return `  <url><loc>${SITE_HOST}/course/${escHtml(r.id)}</loc>${lm}<changefreq>monthly</changefreq><priority>0.7</priority></url>`;
      })).join('\n');
    return { ___raw: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`,
      ___ctype: 'application/xml; charset=utf-8', ___cache: 'public, max-age=600' };
  }],
  ['GET', /^\/course\/?$/, false, () => ({
    ___raw: courseIndexHtml(q.courseListPub.all()), ___ctype: 'text/html; charset=utf-8', ___cache: 'public, max-age=600',
  })],
  ['GET', /^\/course\/([A-Za-z0-9_-]+)$/, false, (m) => {
    const c = q.courseGetPub.get(m[1]);
    if (!c) return { ___status: 404, ___cache: 'no-store', ___ctype: 'text/html; charset=utf-8',
      ___raw: '<!doctype html><meta charset="utf-8"><title>课程不存在 - 谱友圈</title><body style="font:16px sans-serif;text-align:center;padding:60px">该课程不存在或尚未发布。<a href="' + SITE_HOST + '/course/">全部课程</a>' };
    return { ___raw: courseSsrHtml(c), ___ctype: 'text/html; charset=utf-8', ___cache: 'public, max-age=600' };
  }],

  /* -- 已发布谱 SSR 落地页 + og 封面（无需登录，供搜索引擎/社交爬虫收录）-- */
  /* v61.7 谱库目录页（收录工程）：全部已发布谱的纯 HTML 链接清单。动机：谱库首页卡片是 JS 渲染，
     爬虫抓 raw HTML 只见骨架、拿不到任何 /pub/ 链接，收录只能靠跨主机 sitemap 声明（百度基本不认）——
     本页由 www 首页静态内链引入，形成「首页 → 目录 → 每首谱」的可爬路径。 */
  ['GET', /^\/pub\/?$/, false, () => {
    const rows = q.pubIndex.all();   // v62.7 A6：全量、不取 data
    const lis = rows.map(r =>
      `  <li><a href="/pub/${escHtml(r.id)}">${escHtml((r.title || '未命名曲谱') + (r.singer ? ' - ' + r.singer : ''))}</a></li>`).join('\n');
    const html = `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>曲谱目录（共 ${rows.length} 首）- 谱友圈谱库</title>
<meta name="description" content="谱友圈谱库全部曲谱目录：吉他谱、钢琴谱、简谱、五线谱、尤克里里谱免费在线看，一键移调、跟谱播放。">
<link rel="canonical" href="${PUB_CANON}/pub/">
<style>
body{margin:0;font:16px/1.8 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#141414;background:#fdfdff}
.wrap{max-width:760px;margin:0 auto;padding:36px 20px}
.brand{color:#5c5b73;font-size:13px;letter-spacing:.1em}
h1{font-size:24px;margin:.4em 0 1em}
ul{list-style:none;margin:0;padding:0;columns:2;column-gap:28px}
li{break-inside:avoid}a{color:#5b4cf0;text-decoration:none}a:hover{text-decoration:underline}
.foot{margin-top:2.4em;padding-top:1.2em;border-top:1px solid #e1e0ec;font-size:13px;color:#5c5b73}
.foot a{color:#5c5b73;margin-right:16px}
@media (max-width:560px){ul{columns:1}}
</style></head><body><div class="wrap">
<div class="brand">谱友圈 · 谱库</div>
<h1>曲谱目录（共 ${rows.length} 首）</h1>
<ul>
${lis}
</ul>
<div class="foot"><a href="https://www.puyouquan.com/">谱友圈首页</a><a href="${VIEW_HOST}/">免费在线制谱</a></div>
</div></body></html>`;
    return { ___raw: html, ___ctype: 'text/html; charset=utf-8', ___cache: 'public, max-age=600' };
  }],
  ['GET', /^\/pub\/([A-Za-z0-9_-]+)$/, false, (m, b, u, req, res) => {
    const s = q.pubGet.get(m[1]);
    if (!s) return { ___raw: '<!doctype html><meta charset="utf-8"><title>曲谱不存在 - 谱友圈</title><body style="font:16px sans-serif;text-align:center;padding:60px">该曲谱不存在或已下架。<a href="//puku.puyouquan.com/">返回谱库</a>', ___ctype: 'text/html; charset=utf-8', ___cache: 'no-store', ___status: 404 };
    /* v61.7 相关曲谱内链（同歌手优先，再补最新）：谱页彼此互链成网，收录不再只靠目录单点 */
    /* v62.7 A6：相关推荐改带条件的小查询（同歌手优先，再补最新），按谱 10 分钟缓存——此前每次打开都整份解析最新 200 份谱面 */
    const related = pubRelatedCached(s.id, s.singer || '');
    const f = new URL(req.url, 'http://x').searchParams.get('f') || '';
    return { ___raw: pubSsrHtml(s, related, /^[a-z]{2,8}$/.test(f) ? f : ''), ___ctype: 'text/html; charset=utf-8', ___cache: 'public, max-age=300' };
  }],
  ['GET', /^\/pub\/([A-Za-z0-9_-]+)\/cover\.svg$/, false, (m) => {
    const s = q.pubGet.get(m[1]);
    if (!s) return { ___status: 404, ___raw: '', ___ctype: 'image/svg+xml', ___cache: 'no-store' };
    return { ___raw: pubCoverSvg(s), ___ctype: 'image/svg+xml; charset=utf-8', ___cache: 'public, max-age=600' };
  }],
  /* v60.6 曲谱实例缩图（已发布谱公开可读，谱库卡片与 og:image 共用）。
     栅格原样外发，另加 nosniff 防浏览器把它当别的类型解释；ETag 走 thumb_at，换图即换 URL 语义。 */
  ['GET', /^\/api\/pub\/([A-Za-z0-9_-]+)\/thumb$/, false, (m, b, u, req) => {
    const r = ID_RE.test(m[1]) && q.scoreThumbGet.get(m[1]);
    if (!r || !r.thumb) return { ___status: 404, ___raw: '', ___ctype: 'text/plain; charset=utf-8', ___cache: 'no-store' };
    const etag = '"t' + (r.thumb_at || 0) + '-' + (r.thumb.length || 0) + '"';
    const hdr = { ETag: etag, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' };
    if ((req.headers['if-none-match'] || '') === etag)
      return { ___status: 304, ___raw: '', ___ctype: r.thumb_mime || 'image/webp', ___cache: 'public, max-age=86400', ___headers: hdr };
    return { ___raw: Buffer.from(r.thumb), ___ctype: r.thumb_mime || 'image/webp',
      ___cache: 'public, max-age=86400', ___headers: hdr };
  }],
  // 已发布谱动态 sitemap：每首谱一条 /pub/:id，供搜索引擎抓取（robots.txt 引用本地址）
  ['GET', /^\/pub\/sitemap\.xml$/, false, () => {
    const rows = q.pubIndex.all();   // v62.7 A6：全量收录（此前只收最新 200 首）
    /* v60.82 SEO：带 <lastmod>（updated_at 是 epoch 秒）——搜索引擎按它安排重抓，
       重新发布过的谱能更快刷新快照，没动过的不浪费抓取配额 */
    /* v61.7 目录页也进 sitemap（daily：每次上新它都变） */
    const urls = [`  <url><loc>${PUB_CANON}/pub/</loc><changefreq>daily</changefreq><priority>0.7</priority></url>`]
      .concat(rows.map(r => {
        const lm = r.updated_at ? `<lastmod>${new Date(r.updated_at * 1000).toISOString().slice(0, 10)}</lastmod>` : '';
        return `  <url><loc>${PUB_CANON}/pub/${escHtml(r.id)}</loc>${lm}<changefreq>weekly</changefreq><priority>0.6</priority></url>`;
      })).join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
    return { ___raw: xml, ___ctype: 'application/xml; charset=utf-8', ___cache: 'public, max-age=600' };
  }],

  /* -- 收藏 -- */
  /* v62.7 A6：顺带返回已发布收藏的完整卡片（cards，与谱库卡片同构）——个人中心不必再拿最新 200 首联查，老收藏不再消失 */
  ['GET', /^\/api\/favorites$/, true, (m, b, u) => ({ favorites: q.favList.all(u.id), cards: q.favCards.all(u.id).map(pubShape) })],
  ['PUT', /^\/api\/favorites\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    const s = needScore(m[1]);
    if (s.user_id !== u.id && s.status !== 'published') throw new ApiError(403, '仅可收藏已发布的谱面');
    q.favPut.run(u.id, s.id, now()); return { ok: true };
  }],
  ['DELETE', /^\/api\/favorites\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => { q.favDel.run(u.id, m[1]); return { ok: true }; }],

  /* -- v60.97 点赞（结构同收藏；计数在公开详情 stats 里带回）-- */
  ['GET', /^\/api\/likes$/, true, (m, b, u) => ({ likes: q.likeList.all(u.id), cards: q.likeCards.all(u.id).map(pubShape) })],
  ['PUT', /^\/api\/likes\/([A-Za-z0-9_-]+)$/, true, (m, b, u, req) => {
    const s = needScore(m[1]);
    if (s.status !== 'published') throw new ApiError(403, '仅可点赞已发布的谱面');
    q.likePut.run(u.id, s.id, now()); evt(req, u.id, 'like', s.id); return { ok: true };   // v63.4 A7 点赞由服务端记（此前白名单有名、无人上报）
  }],
  ['DELETE', /^\/api\/likes\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => { q.likeDel.run(u.id, m[1]); return { ok: true }; }],

  /* -- 谱架（练习清单，带进度）-- */
  ['GET', /^\/api\/shelf$/, true, (m, b, u) => ({ shelf: q.shelfList.all(u.id) })],
  ['PUT', /^\/api\/shelf\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    const s = needScore(m[1]);
    if (s.user_id !== u.id && s.status !== 'published') throw new ApiError(403, '仅可加入自己的或已发布的谱面');
    q.shelfPut.run(u.id, s.id, now());
    if (b.progress !== undefined) q.shelfProg.run(String(b.progress).slice(0, 200), u.id, s.id);
    return { ok: true };
  }],
  ['DELETE', /^\/api\/shelf\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => { q.shelfDel.run(u.id, m[1]); return { ok: true }; }],

  /* -- 谱集 -- */
  ['GET', /^\/api\/collections$/, true, (m, b, u) => ({ collections: q.collList.all(u.id) })],
  ['POST', /^\/api\/collections$/, true, (m, b, u) => {
    const name = String(b.name || '').trim();
    if (!name || name.length > 40) throw new ApiError(400, '谱集名需为 1-40 个字符');
    if (q.collCount.get(u.id).n >= MAX_COLLS) throw new ApiError(403, `谱集数量已达上限（${MAX_COLLS}）`);
    const id = crypto.randomUUID();
    q.collCreate.run(id, u.id, name, now());
    return { id, name };
  }],
  ['GET', /^\/api\/collections\/([A-Za-z0-9-]+)$/, true, (m, b, u) => {
    const c = q.collGet.get(m[1], u.id); if (!c) throw new ApiError(404, '谱集不存在');
    return { collection: c, items: q.collItems.all(c.id) };
  }],
  ['PATCH', /^\/api\/collections\/([A-Za-z0-9-]+)$/, true, (m, b, u) => {
    const name = String(b.name || '').trim();
    if (!name || name.length > 40) throw new ApiError(400, '谱集名需为 1-40 个字符');
    q.collRename.run(name, m[1], u.id); return { ok: true };
  }],
  ['DELETE', /^\/api\/collections\/([A-Za-z0-9-]+)$/, true, (m, b, u) => {
    const c = q.collGet.get(m[1], u.id); if (!c) throw new ApiError(404, '谱集不存在');
    q.collItemsDelByColl.run(c.id); q.collDelete.run(c.id, u.id); return { ok: true };
  }],
  ['PUT', /^\/api\/collections\/([A-Za-z0-9-]+)\/items\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    const c = q.collGet.get(m[1], u.id); if (!c) throw new ApiError(404, '谱集不存在');
    const s = needScore(m[2]);
    if (s.user_id !== u.id && s.status !== 'published') throw new ApiError(403, '仅可加入自己的或已发布的谱面');
    if (q.collItemCount.get(c.id).n >= MAX_COLL_ITEMS) throw new ApiError(403, '谱集容量已达上限');
    q.collItemPut.run(c.id, s.id, now()); return { ok: true };
  }],
  ['DELETE', /^\/api\/collections\/([A-Za-z0-9-]+)\/items\/([A-Za-z0-9_-]+)$/, true, (m, b, u) => {
    const c = q.collGet.get(m[1], u.id); if (!c) throw new ApiError(404, '谱集不存在');
    q.collItemDel.run(c.id, m[2]); return { ok: true };
  }],
];

/* ---------- HTTP 服务 ---------- */
const server = http.createServer((req, res) => reqCtx.run({ req }, () => serve(req, res)));
async function serve(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  let isAdmin = false, gateUser = null;
  try {
    const path = req.url.split('?')[0];
    /* 平台方案期 0 §5.6：/api/admin/* 先过请求级防护（Host / Origin / Sec-Fetch-Site / Content-Type），被拒的记 ok=0 审计 */
    if (path.startsWith('/api/admin/')) {
      isAdmin = true; gateUser = authUser(req);
      /* 期 1a §3.0：每个后台请求一个 req_id（12 位 base64url，字母为主，不会被误判成手机号）——审计行带上它，批量各行共享 */
      const st = reqCtx.getStore(); if (st) st.reqId = crypto.randomBytes(9).toString('base64url');
      const g = adminGate(req);
      if (g) throw new ApiError(g[0], g[1]);
      if (gateUser && req.method !== 'GET' && req.method !== 'HEAD') adminWriteQuota(gateUser);
    }
    for (const [method, re, needAuth, handler, perm] of routes) {
      if (req.method !== method) continue;
      const m = re.exec(path);
      if (!m) continue;
      if (isAdmin) { const st = reqCtx.getStore(); if (st) st.perm = perm || null; }   /* 期 1a：路由的权限点进请求上下文，审计（含被拒行）自动带上 */
      const user = authUser(req);
      if (needAuth && !user) throw new ApiError(401, '请先登录');
      const body = (method === 'GET' || method === 'DELETE') ? {} : await readBody(req);
      /* 期 0 §5.7：后台写接口整体包进 tx()——业务写与审计同提交，任一失败整体回滚（同步处理函数才包；后台路由全是同步的） */
      const out = isAdmin && method !== 'GET' && handler.constructor.name !== 'AsyncFunction'
        ? tx(() => handler(m, body, user, req, res))
        : await handler(m, body, user, req, res);
      if (out && out.___redirect) { res.writeHead(302, { Location: out.___redirect }); res.end(); return; }   // v43.6 微信回调 302 回跳
      if (out && out.___raw !== undefined) {   // SSR 落地页 / og 封面 / 曲谱缩图：非 JSON 原样输出（覆盖默认 Content-Type/no-store）
        res.statusCode = out.___status || 200;
        res.setHeader('Content-Type', out.___ctype || 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', out.___cache || 'public, max-age=300');
        for (const k in (out.___headers || {})) res.setHeader(k, out.___headers[k]);   // v60.6 ETag / nosniff 等附加头
        res.end(out.___raw);
        return;
      }
      res.statusCode = out && out.___status || 200;
      if (out) delete out.___status;
      res.end(JSON.stringify(out ?? { ok: true }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: '接口不存在' }));
  } catch (e) {
    res.statusCode = e.status || 500;
    if (!e.status) { console.error(req.method, req.url, e); err5xx.push(Date.now()); if (err5xx.length > 5000) err5xx.splice(0, 1000); }
    if (isAdmin && (e.status === 403 || e.status === 415)) auditDeny(gateUser, req, e.status, e.message);
    /* 期 1a §3.0：带机器码的错误多给 code（及附加字段，如 bulk_item 的 index / id）；旧错误照旧只有 error */
    const out = Object.assign({}, e instanceof ApiError && e.apiCode ? e.apiExtra || {} : {}, { error: e.status ? e.message : '服务器内部错误' });
    if (e instanceof ApiError && e.apiCode) out.code = e.apiCode;
    res.end(JSON.stringify(out));
  }
}

/* 期 1a §3.0：每条 /api/admin 路由都要标权限点、取值在方案 §5.4 集合内（admin1a.test.js P2 另做源码静态核对） */
routes.forEach(r => { if (/\\\/api\\\/admin/.test(r[1].source) && !PERM_POINTS.has(r[4])) console.error('后台路由缺权限点标注：' + r[0] + ' ' + r[1].source); });

server.listen(PORT, '127.0.0.1', () => {
  console.log(`pyq-api ${VER} listening on 127.0.0.1:${PORT}`);
  /* 期 1a §2.3：谱种 / 来源缓存回填——起服后 KIND_BACKFILL_DELAY_MS（缺省 3 秒）开跑，之后每 10 分钟查一次（同一时刻只跑一份） */
  setTimeout(kindBackfill, KIND_BACKFILL_DELAY_MS).unref();
  setInterval(kindBackfill, 600000).unref();
});
