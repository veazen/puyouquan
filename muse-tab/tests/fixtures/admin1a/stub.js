/* 平台方案期 1a 新后台测试夹具与接口桩（docs/spec-2026-12-admin-1a.md §3、附录 B）。
   tv_admin.js / tv_admin_xss.js 的桩模式用：按契约 §3 在内存里实现 /api/admin/*（筛选、keyset 翻页、状态机前置、批量一个事务、私有要原因、本人的谱 403），
   另给编辑器审核预览的 /api/review/scores/:id?rt=（期 0 形状）与旧版后台 admin.html 用到的几条旧接口。
   夹具（fixtures()）同时供真服务端模式（ADMIN1A_REAL=1）写库用：id、状态、时间都在这里一处定义。 */
'use strict';
const path = require('path');
const KIND = require(path.resolve(__dirname, '../../../../api/kindname.js'));

const NOW0 = 1800000000, NOW = NOW0;   // 固定「现在」（秒）：桩里的等待时长、清除日都按它算
const H = 3600, D = 86400;
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const CSP_META = CSP.replace(/; frame-ancestors 'none'$/, '');
const XSS = ['<img src=x onerror=window.__xss=1>', '"><svg onload=window.__xss=1>', "'onmouseover='window.__xss=1'", '</textarea><script>window.__xss=1</script>'];
const XSS_LINK = 'javascript:window.__xss=1';
const SRC = { mxl: 'MusicXML 导入', midi: 'MIDI 导入', gp: 'Guitar Pro 导入', arr: '智能配谱', lib: '官方曲库', native: '站内制作' };
const TPL = {
  reject: ['谱面音符/节拍错误较多', '歌词与旋律对位有误', '曲谱信息不完整（标题/演唱者/调号）', '与谱库已有曲谱重复', '涉嫌侵权风险，请确认授权'],
  return: ['标题或演唱者填写有误', '词曲作者署名不完整', '谱种不对（请在编辑器里改谱型后再提交）', '缺少调号 / 拍号 / 速度等基本信息'],
};
/* 1×1 PNG（缩图桩，浅灰＝空白谱页） */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN49+4LAAWeAtEFG3n6AAAAAElFTkSuQmCC', 'base64');

/* 审核预览用的谱面（同 api/db.js seedDemoScores《小星星》的结构）。o.src＝{via, sw}（song.src，导入来源）；o.less＝末小节少一个音（造「更新审核」的数量差） */
function SONG(title, o) {
  o = o || {};
  const mkVox = arr => arr.map(([deg, ly, dur]) => ({ dur: dur || 4, dotted: false, deg, acc: '', oct: 0, lyrics: ly ? [ly] : [], tie: false }));
  return { v: 3, title: title || '小星星', singer: '儿歌', lyricist: '', composer: '', maker: '谱友圈官方', key: 'C', beats: 4, unit: 4, tempo: 90, capo: 0, inst: 'guitar',
    tabVoices: [], voxVoices: ['主旋律'], lyricLines: 1, voxNotations: [null], voxDual: [false], customChords: {},
    layout: { page: 'a4', preset: 'std', density: 1, scale: 1, noteGap: 1, rowGap: 1 },
    measures: [[[1, '一'], [1, '闪'], [5, '一'], [5, '闪']], [[6, '亮'], [6, '晶'], [5, '晶', 2]], [[4, '满'], [4, '天'], [3, '都'], [3, '是']], [[2, '小'], [2, '星'], [1, '星', 2]]]
      .map((r, i, a) => ({ tabs: [], voxes: [mkVox(o.less && i === a.length - 1 ? r.slice(0, -1) : r)] })),
    ...(o.src ? { src: o.src } : {}) };
}
const SW = { mxl: 'MuseScore 4.4.2', midi: '', gp: 'Guitar Pro 8', arr: '' };

/* ---------- 夹具 ---------- */
function fixtures(o) {
  o = o || {};
  const NOW = o.now || NOW0;           // 真服务端模式按当前时间平移（等待时长、清除日才对得上）
  const X = o.xss ? XSS : null;
  const x = (s, i) => X ? s + X[i % X.length] : s;        // XSS 模式：文本字段尾部拼载荷
  const users = [
    { id: 'adm00001', phone: '13900002345', nick: x('小管', 0), role: 'admin' },
    { id: 'u_c00001', phone: '13800001234', nick: x('小谱', 1), role: 'creator' },
    { id: 'u_c00002', phone: '13700005678', nick: x('阿杜', 2), role: 'creator' },
    { id: 'official0000', phone: '00000000000', nick: '谱友圈官方', role: 'creator' },
  ];
  const S = [];
  const add = r => S.push(Object.assign({ singer: '', pub_title: null, rev_status: '', rev_note: '', review_note: '', kind: ['jianpu', 'gequ'], src: 'native',
    takedown: null, purge_at: null, pub_at: null, sub_at: null, views: 0, favs: 0, reports: 0, thumb_at: 0, pub_thumb_at: 0 }, r));
  /* 审核队列（sub_at 从早到晚） */
  add({ id: 'song_q1new001', title: x('春天在哪里', 0), singer: x('儿歌', 1), user: 'u_c00001', status: 'pending', kind: ['jianpu', 'erge'], src: 'mxl', sub_at: NOW - 30 * H, updated_at: NOW - 29 * H, thumb_at: NOW - 30 * H });
  add({ id: 'song_q2rsb001', title: x('小燕子', 1), pub_title: x('小燕子', 1), singer: '儿歌', user: 'u_c00002', status: 'pending', kind: ['jianpu', 'erge'], src: 'midi', sub_at: NOW - 20 * H, updated_at: NOW - 20 * H,
    pub_at: NOW - 300 * H, takedown: ['platform', x('谱面与原曲不符', 2), NOW - 100 * H, 0], reports: 1, thumb_at: NOW - 20 * H });
  add({ id: 'song_q3rev001', title: x('送别（修订）', 2), pub_title: x('送别', 3), singer: '李叔同', user: 'u_c00001', status: 'published', rev_status: 'pending', kind: ['jianpu', 'gequ'], src: 'native',
    pub_at: NOW - 500 * H, sub_at: NOW - 10 * H, updated_at: NOW - 10 * H, thumb_at: NOW - 10 * H, pub_thumb_at: NOW - 500 * H, views: 120, favs: 8 });
  add({ id: 'song_q4inf001', title: x('推断中的谱', 3), user: 'u_c00002', status: 'pending', kind: null, src: null, sub_at: NOW - 5 * H, updated_at: NOW - 5 * H });
  add({ id: 'song_q5mine01', title: x('管理员自己的谱', 0), user: 'adm00001', status: 'pending', kind: ['wuxian', 'gequ'], src: 'gp', sub_at: NOW - 3 * H, updated_at: NOW - 3 * H });
  add({ id: 'song_q6new002', title: x('茉莉花', 1), singer: '民歌', user: 'u_c00001', status: 'pending', kind: ['jita', 'tanchang'], src: 'arr', sub_at: NOW - 2 * H, updated_at: NOW - 2 * H, review_note: x('歌词与旋律对位有误', 2) });
  add({ id: 'song_q7new003', title: x('虫儿飞', 2), singer: '郭海燕', user: 'u_c00002', status: 'pending', kind: ['gangqin', 'tanchang'], src: 'mxl', sub_at: NOW - 1 * H, updated_at: NOW - 1 * H });
  /* 已上架 61 首（同一秒，测 keyset 翻页无重无漏） */
  for (let i = 0; i < 61; i++) add({ id: 'song_pub' + String(i).padStart(4, '0'), title: '翻页' + i, pub_title: '翻页' + i, user: i % 2 ? 'u_c00001' : 'u_c00002', status: 'published',
    pub_at: NOW - 1000 * H, updated_at: NOW - 1000 * H, views: i, favs: i % 5, pub_thumb_at: i === 0 ? NOW - 1000 * H : 0 });
  add({ id: 'lib-os-molihua', title: '茉莉花（官方曲库）', pub_title: '茉莉花（官方曲库）', singer: '江苏民歌', user: 'official0000', status: 'published', src: 'lib', pub_at: NOW - 2000 * H, updated_at: NOW - 2000 * H });
  add({ id: 'song_minepub1', title: x('管理员已上架的谱', 3), pub_title: x('管理员已上架的谱', 3), user: 'adm00001', status: 'published', pub_at: NOW - 700 * H, updated_at: NOW - 700 * H });
  add({ id: 'song_rej00001', title: x('被驳回的谱', 0), user: 'u_c00001', status: 'rejected', review_note: x('谱面音符/节拍错误较多', 1), src: 'mxl', updated_at: NOW - 50 * H });
  add({ id: 'song_prv00001', title: x('私有草稿', 1), user: 'u_c00002', status: 'private', updated_at: NOW - 60 * H });
  add({ id: 'song_own00001', title: x('作者下架的谱', 2), pub_title: '作者下架的谱', user: 'u_c00001', status: 'private', takedown: ['owner', '', NOW - 70 * H, 0], pub_at: NOW - 400 * H, updated_at: NOW - 70 * H });
  add({ id: 'song_plt00001', title: x('平台下架的谱', 3), pub_title: '平台下架的谱', user: 'u_c00002', status: 'private', takedown: ['platform', x('标题与谱面不符', 0), NOW - 80 * H, 0], pub_at: NOW - 450 * H, src: 'mxl', updated_at: NOW - 80 * H });
  add({ id: 'song_lck00001', title: x('锁定的谱', 0), pub_title: '锁定的谱', user: 'u_c00002', status: 'private', takedown: ['platform', x('版权投诉成立', 1), NOW - 90 * H, 1], pub_at: NOW - 460 * H, kind: ['wuxian', 'gequ'], src: 'mxl', updated_at: NOW - 90 * H });
  add({ id: 'song_rcy00001', title: x('回收站里的谱', 1), pub_title: '回收站里的谱', user: 'u_c00001', status: 'private', takedown: ['platform', x('重复上传', 2), NOW - 95 * H, 0], purge_at: NOW + 20 * D, pub_at: NOW - 470 * H, updated_at: NOW - 95 * H });
  /* 兑换码 105 个（首屏 100 ＋ 加载更多 5），前 3 个已用 */
  const codes = [];
  for (let i = 0; i < 105; i++) {
    const n = String(i).padStart(4, '0');
    codes.push({ code: 'PYQ-TS' + n.slice(0, 2) + '-MD' + n.slice(2) + '-WX' + n.slice(2), kind: i % 7 === 3 ? 'pack_kaobian' : 'vip', days: i % 3 ? 30 : 0, created_at: NOW - (200 - i) * H,
      used_by: i < 3 ? 'u_c00001' : null, used_at: i < 3 ? NOW - H : null, used_nick: i < 3 ? x('小谱', i) : null });
  }
  const bcasts = o.noBcast ? [] : [
    { id: 9, title: x('课程模块筹备公告', 0), body: x('敬请期待新的学习频道。', 1), link: X ? XSS_LINK : '/kecheng.html', created_at: NOW - 48 * H, reads: 3 },
    { id: 8, title: x('谱库春季更新', 2), body: '', link: '', created_at: NOW - 400 * H, reads: 41 },
  ];
  const logs = {
    song_q2rsb001: [{ at: NOW - 100 * H, action: 'content:takedown', admin: x('小管', 0), via: 'http', detail: x('小燕子 · 谱面与原曲不符', 3) },
      { at: NOW - 300 * H, action: 'approve', admin: x('阿杜', 1), via: 'http', detail: '小燕子' }],
    song_rcy00001: [{ at: NOW - 95 * H, action: 'content:delete', admin: '小管', via: 'http', detail: x('回收站里的谱 · 重复上传 · 清除日 2027-02-04', 1) }],
  };
  const reports = { song_q2rsb001: [{ reason: 'wrong', note: x('第3小节错音', 0), status: 'open', at: NOW - 30 * H }, { reason: 'copyright', note: '', status: 'closed', at: NOW - 200 * H }] };
  return { users, scores: S, codes, bcasts, logs, reports, tpl: { reject: X ? TPL.reject.map((t, i) => x(t, i)) : TPL.reject.slice(), return: X ? TPL.return.map((t, i) => x(t, i)) : TPL.return.slice() } };
}

/* ---------- 接口桩 ---------- */
function mkStub(o) {
  o = o || {};
  const F = fixtures(o);
  const st = {
    who: o.who || 'admin', me: 'adm00001', limits: Object.assign({ bulk: 50, page: 200, purge_days: 30, reason_min: 2, reason_max: 100, note_max: 200 }, o.limits || {}),
    users: new Map(F.users.map(u => [u.id, u])), tpl: F.tpl, codes: F.codes.map((c, i) => Object.assign({ rowid: i + 1 }, c)),
    bcasts: F.bcasts.slice(), logsBy: F.logs, reportsBy: F.reports, tickets: new Map(), writes: [], nextB: 100, failBulk: o.failBulk || null, errPayload: !!o.errPayload,
    listErr: !!o.listErr, metaErr: !!o.metaErr,
    rows: F.scores.map((r, i) => ({ rowid: i + 1, id: r.id, title: r.title, pub_title: r.pub_title, singer: r.singer, user_id: r.user, status: r.status, rev_status: r.rev_status, rev_note: r.rev_note,
      review_note: r.review_note, kind_inf: r.kind, kind_pz: r.kind ? r.kind[0] : null, kind_sub: r.kind ? r.kind[1] : null, kind_ovr: null, src: r.src,
      takedown_by: r.takedown ? r.takedown[0] : '', takedown_note: r.takedown ? r.takedown[1] : '', takedown_at: r.takedown ? r.takedown[2] : null, takedown_lock: r.takedown ? r.takedown[3] : 0,
      purge_at: r.purge_at, updated_at: r.updated_at, pub_at: r.pub_at, sub_at: r.sub_at, views: r.views, favs: r.favs, reports: r.reports, thumb_at: r.thumb_at, pub_thumb_at: r.pub_thumb_at, purged: 0 })),
  };
  const J = (status, obj, extra) => Object.assign({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(obj) }, extra || {});
  const err = (status, error, code, more) => { const e = new Error(error); e.r = J(status, Object.assign({ error }, code ? { code } : {}, more || {})); throw e; };
  const nick = id => (st.users.get(id) || {}).nick || '';
  const row = id => st.rows.find(r => r.id === id);
  const need = id => row(id) || err(404, '谱面不存在');
  const isRev = r => r.status === 'published' && r.rev_status === 'pending';
  const inQueue = r => r.status === 'pending' || isRev(r);
  const hasLib = r => /^lib-/.test(r.id);
  const typeOf = r => isRev(r) ? 'revision' : (r.takedown_by === 'platform' || r.purged) ? 'resubmit' : 'new';
  function actsOf(r) {
    if (r.user_id === st.me) return [];
    const k = hasLib(r) ? [] : ['kind'], ret = hasLib(r) ? [] : ['return'];   /* 审核修 F7：官方曲库谱不给「退回修改」（同真服务端 admActs） */
    if (r.purge_at) return ['restore'];
    if (inQueue(r)) return ['approve', 'reject'].concat(ret, ['takedown', 'delete'], k);
    if (r.status === 'published') return ['takedown'].concat(ret, ['delete'], k);
    if (r.status === 'rejected') return ['delete'].concat(k);
    if (r.takedown_by === 'platform') return (r.pub_at ? ['restore'] : []).concat(['delete'], k);
    return ['delete'].concat(k);
  }
  function item(r, queue) {
    const rev = isRev(r);
    const o2 = { id: r.id, title: r.title, pub_title: r.pub_title, singer: r.singer, status: r.status, revision: rev ? 1 : 0, rev_status: r.rev_status, rev_note: r.rev_note, review_note: r.review_note,
      user_id: r.user_id, author: nick(r.user_id), official: r.user_id === 'official0000' ? 1 : 0, lib: hasLib(r) ? 1 : 0, mine: r.user_id === st.me ? 1 : 0,
      kind: r.kind_pz ? { pz: r.kind_pz, sub: r.kind_sub } : null, kind_ovr: r.kind_ovr ? 1 : 0, src: r.src || null,
      takedown: r.takedown_by ? { by: r.takedown_by, note: r.takedown_note, at: r.takedown_at, lock: r.takedown_lock } : null,
      purge_at: r.purge_at, updated_at: r.updated_at, pub_at: r.pub_at, sub_at: r.sub_at, views: r.views, favs: r.favs, reports: r.reports,
      thumb: r.status === 'published' && !rev ? (r.pub_thumb_at ? '/api/pub/' + r.id + '/thumb?v=' + r.pub_thumb_at : null)
        : r.status !== 'private' && r.thumb_at ? '/api/admin/scores/' + r.id + '/thumb?v=' + r.thumb_at : null,
      view: r.status === 'published' && !rev ? 'pub' : r.status === 'private' ? 'reason' : 'ticket', acts: actsOf(r) };
    if (queue) Object.assign(o2, { type: typeOf(r), wait: NOW - (r.sub_at || r.updated_at), resubmit: r.takedown_by === 'platform' || r.purged ? { note: r.takedown_note, at: r.takedown_at, purged: r.purged ? 1 : 0 } : null });
    return o2;
  }
  function meta() {
    return { pz: KIND.PZ.map(p => ({ id: p.id, name: p.name, subs: p.subs.map(s => ({ id: s.id, name: s.name })) })), src: SRC, tpl: { reject: st.tpl.reject.slice(), return: st.tpl.return.slice() },
      limits: st.limits, counts: { queue: st.rows.filter(inQueue).length, platform: st.rows.filter(r => r.takedown_by === 'platform' && r.status === 'private' && !r.purge_at).length, recycle: st.rows.filter(r => r.purge_at).length },
      kind_pending: st.rows.filter(r => !r.kind_pz).length, me: st.me };
  }
  /* GET /api/admin/scores（§3.3） */
  function list(q) {
    const status = q.status || 'all';
    if (!['all', 'queue', 'published', 'rejected', 'private', 'platform', 'owner', 'recycle'].includes(status)) err(400, '状态不合法');
    const limit = Math.max(1, Math.min(200, parseInt(q.limit, 10) || 50));
    if (q.cursor && !/^\d{1,12}:\d{1,15}$/.test(q.cursor)) err(400, 'cursor 不合法', 'bad_cursor');
    let kpz = '', ksub = '';
    if (q.kind) { [kpz, ksub] = String(q.kind).split('.'); if (!(ksub ? KIND.pzHas(kpz, ksub) : KIND.pzHas(kpz))) err(400, '谱种不合法', 'bad_kind'); }
    if (q.src && !SRC[q.src]) err(400, '来源不合法');
    if (q.owner && !/^[A-Za-z0-9_-]{1,64}$/.test(q.owner)) err(400, '作者 id 不合法');
    if (q.id && !/^[A-Za-z0-9_-]{8,40}$/.test(q.id)) err(400, '曲谱 id 不合法');   /* 审核修 F5：按 id 取一项（详情页定位） */
    const kw = String(q.q || '').slice(0, 40).toLowerCase();
    const sortPub = status === 'published' && q.sort !== 'updated';
    let rows = st.rows.filter(r => {
      switch (status) {
        case 'queue': if (!inQueue(r)) return false; if (q.type && typeOf(r) !== q.type) return false; break;
        case 'published': if (r.status !== 'published') return false; break;
        case 'rejected': if (r.status !== 'rejected') return false; break;
        case 'private': if (r.status !== 'private') return false; break;
        case 'platform': if (!(r.takedown_by === 'platform' && r.status === 'private' && !r.purge_at)) return false; break;
        case 'owner': if (!(r.takedown_by === 'owner' && r.status === 'private')) return false; break;
        case 'recycle': if (!r.purge_at) return false; break;
      }
      if (kpz && (r.kind_pz !== kpz || (ksub && r.kind_sub !== ksub))) return false;
      if (q.src && r.src !== q.src) return false;
      if (q.official === '1' && r.user_id !== 'official0000') return false;
      if (q.official === '0' && r.user_id === 'official0000') return false;
      if (q.owner && r.user_id !== q.owner) return false;
      if (q.id && r.id !== q.id) return false;
      /* 关键词只搜草稿标题 / 演唱 / 作者昵称（集成裁定：与真服务端同口径，不搜上架标题，契约 §3.3） */
      if (kw && ![r.title, r.singer, nick(r.user_id)].some(s => String(s || '').toLowerCase().includes(kw))) return false;
      return true;
    });
    const key = status === 'queue' ? r => r.sub_at || 0 : status === 'recycle' ? r => r.purge_at : sortPub ? r => r.pub_at || 0 : r => r.updated_at;
    const asc = status === 'queue' || status === 'recycle';
    rows.sort((a, b) => asc ? (key(a) - key(b) || a.rowid - b.rowid) : (key(b) - key(a) || b.rowid - a.rowid));
    if (q.cursor) {
      const [ck, cr] = q.cursor.split(':').map(Number);
      rows = rows.filter(r => asc ? (key(r) > ck || (key(r) === ck && r.rowid > cr)) : (key(r) < ck || (key(r) === ck && r.rowid < cr)));
    }
    const page = rows.slice(0, limit), more = rows.length > limit, last = page[page.length - 1];
    return J(200, { items: page.map(r => item(r, status === 'queue')), next: more && last ? key(last) + ':' + last.rowid : null, kind_pending: meta().kind_pending });
  }
  const noteOk = (n, lo, hi, what) => { const s = String(n == null ? '' : n).trim(); const L = [...s].length; if (L < lo || L > hi) err(400, what + '需为 ' + lo + '–' + hi + ' 个字'); return s; };
  const selfCheck = r => { if (r.user_id === st.me) err(403, '不能处理自己的曲谱（请由另一位管理员处理）', 'self_op'); };
  const STN = { published: '已上架', pending: '待审', rejected: '已驳回', private: '私有' };
  function takedown(r, note, lock) { Object.assign(r, { status: 'private', review_note: note, rev_status: '', rev_note: '', takedown_by: 'platform', takedown_note: note, takedown_at: NOW, takedown_lock: lock ? 1 : 0 }); }
  function review(r, b) {
    selfCheck(r);
    const act = String(b.action || '');
    if (!['approve', 'reject', 'unpublish', 'return'].includes(act)) err(400, '操作只能是 approve / reject / unpublish / return');
    if (st.errPayload) err(409, '当前状态不能执行这个操作：' + XSS[0], 'bad_state');
    const rev = isRev(r);
    if (act === 'approve' || act === 'reject') {
      if (!inQueue(r)) err(409, '当前状态不能执行这个操作：' + (STN[r.status] || r.status), 'bad_state');
      if (act === 'reject') { const note = noteOk(b.note, 1, 200, '驳回原因'); if (rev) Object.assign(r, { rev_status: 'rejected', rev_note: note }); else Object.assign(r, { status: 'rejected', review_note: note }); }
      else if (rev) Object.assign(r, { rev_status: '', pub_title: r.title });
      else Object.assign(r, { status: 'published', pub_at: r.pub_at || NOW, pub_title: r.title, review_note: '', takedown_by: '', takedown_note: '', takedown_at: null, takedown_lock: 0 });
      return rev ? { ok: true, status: 'published', revision: act === 'approve' ? 'applied' : 'rejected' } : { ok: true, status: r.status };
    }
    if (act === 'unpublish') {
      if (!['published', 'pending', 'rejected'].includes(r.status) || r.purge_at) err(409, '当前状态不能执行这个操作', 'bad_state');
      takedown(r, String(b.note || '').slice(0, 200), r.takedown_lock); return { ok: true, status: 'private' };
    }
    if (hasLib(r)) err(409, '当前状态不能执行这个操作：官方曲库谱的信息只在仓库改，不能退回修改', 'bad_state');   /* 审核修 F7 */
    const note = noteOk(b.note, 1, 200, '修改意见');
    if (!inQueue(r) && r.status !== 'published') err(409, '当前状态不能执行这个操作', 'bad_state');
    if (rev) Object.assign(r, { rev_status: 'rejected', rev_note: note });
    else if (r.status === 'pending') Object.assign(r, { status: 'rejected', review_note: note });
    else if (b.takedown) takedown(r, note, 0);
    return rev ? { ok: true, status: 'published', revision: 'rejected' } : { ok: true, status: r.status };
  }
  function diffOf(r) {
    /* type＝队列类型（不在队列里为 null），resubmit 只在重提时给（集成裁定：与真服务端同口径，契约 §3.5） */
    const d = { id: r.id, type: inQueue(r) ? typeOf(r) : null, src: SW[r.src] != null ? Object.assign({ via: r.src }, SW[r.src] ? { sw: SW[r.src] } : {}) : null, danger: '', resubmit: null };
    if (d.type === 'resubmit') d.resubmit = { note: r.takedown_note, at: r.takedown_at, purged: r.purged ? 1 : 0 };
    const base = { composer: '', lyricist: '', key: 'C', meter: '4/4', tempo: 90, kind: r.kind_inf ? { pz: r.kind_inf[0], sub: r.kind_inf[1] } : null, typeLabel: '简谱歌谱', measures: 4, rows: 1 };
    d.cur = Object.assign({ title: r.title, singer: r.singer }, base, { notes: 14, thumb_at: r.thumb_at || null });
    d.pub = r.status === 'published' ? Object.assign({ title: r.pub_title, singer: r.singer }, base, { notes: 13, thumb_at: r.pub_thumb_at || null }) : null;
    d.changed = d.pub ? Object.keys(d.cur).filter(k => JSON.stringify(d.cur[k]) !== JSON.stringify(d.pub[k])) : [];
    return d;
  }
  const reasonOk = q => { const s = String(q || '').trim(); return [...s].length >= st.limits.reason_min && [...s].length <= st.limits.reason_max; };
  function ticket(id) {
    const rt = 'rt' + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12) + 'xx';
    st.tickets.set(rt, { id, uses: 0 });
    return { rt, exp: NOW + 300, url: 'https://zhipu.puyouquan.com/?review=' + encodeURIComponent(id) + '&rt=' + rt };
  }
  function adminView(r) {
    return { id: r.id, title: r.title, singer: r.singer, author: nick(r.user_id), status: r.status, review_note: r.review_note, updated_at: r.updated_at, data: SONG(String(r.title || '').slice(0, 40)),
      revision: isRev(r) ? 1 : 0, rev_status: r.rev_status, user_id: r.user_id, pub_at: r.pub_at, sub_at: r.sub_at, purge_at: r.purge_at,
      takedown: r.takedown_by ? { by: r.takedown_by, note: r.takedown_note, at: r.takedown_at, lock: r.takedown_lock } : null,
      kind: r.kind_pz ? { pz: r.kind_pz, sub: r.kind_sub } : null, kind_ovr: r.kind_ovr ? 1 : 0, src: r.src, official: r.user_id === 'official0000' ? 1 : 0, mine: r.user_id === st.me ? 1 : 0 };
  }

  function route(rec) {
    const m = rec.method, p = rec.path, q = rec.query || {}, b = rec.body || {};
    const meU = st.users.get(st.me);
    if (p === '/api/me') {
      if (st.who === 'anon') err(401, '请先登录');
      return J(200, { user: { id: st.who === 'admin' ? st.me : 'u_c00002', phone: '139****2345', nickname: st.who === 'admin' ? meU.nick : '阿杜', avatar: '', role: st.who === 'admin' ? 'admin' : 'user', created_at: NOW - 900 * D, wx: false },
        stats: { scores: 2, collections: 0 }, unread_msgs: 0 });
    }
    /* 编辑器审核预览（期 0 形状）：一次性令牌，最多读 3 次 */
    let mm;
    if ((mm = /^\/api\/review\/scores\/([A-Za-z0-9_-]+)$/.exec(p))) {
      const t = st.tickets.get(q.rt || '');
      if (!t || t.id !== mm[1] || t.uses >= 3) err(403, '预览链接已失效，请从后台重新打开预览');
      t.uses++;
      return J(200, { score: adminView(need(mm[1])) });
    }
    if ((mm = /^\/api\/pub\/scores\/([A-Za-z0-9_-]+)$/.exec(p))) {
      const r = need(mm[1]);
      return J(200, { score: { id: r.id, title: r.pub_title || r.title, singer: r.singer, author: nick(r.user_id), data: SONG(r.pub_title || r.title), thumb_at: 0 }, stats: { views: r.views, favs: r.favs } });
    }
    if ((mm = /^\/api\/pub\/([A-Za-z0-9_-]+)\/thumb$/.exec(p))) return { status: 200, type: 'image/png', body: PNG };
    if (!p.startsWith('/api/admin/')) return m === 'GET' ? J(200, {}) : J(200, { ok: true });
    /* 以下都是后台接口：未登录 401、非管理员 403 */
    if (st.who === 'anon') err(401, '请先登录');
    if (st.who !== 'admin') err(403, '需要平台管理员权限');
    if (m !== 'GET') st.writes.push({ method: m, path: p, query: q, body: b });
    if (p === '/api/admin/meta' && m === 'GET') { if (st.metaErr) err(500, '后台出错：' + XSS[2]); return J(200, meta()); }
    if (p === '/api/admin/scores' && m === 'GET') { if (st.listErr) err(500, '列表出错：' + XSS[1]); return list(q); }
    if (p === '/api/admin/scores/bulk' && m === 'POST') {
      const ids = b.ids, act = b.act;
      if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length || ids.some(x => typeof x !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(x))) {
        if (Array.isArray(ids) && ids.length > st.limits.bulk) err(400, '一次最多处理 ' + st.limits.bulk + ' 首', 'too_many');
        err(400, 'ids 不合法');
      }
      if (ids.length > st.limits.bulk) err(400, '一次最多处理 ' + st.limits.bulk + ' 首', 'too_many');
      if (!['reject', 'takedown'].includes(act)) err(400, 'act 只能是 reject / takedown');
      const note = noteOk(b.note, 1, 200, '原因');
      /* 先逐条校验（一个事务：任一条不满足 → 整体不执行），再逐条执行 */
      ids.forEach((id, i) => {
        const r = row(id);
        if (!r) err(409, '第 ' + (i + 1) + ' 首（' + id + '）不存在；本次批量未执行任何操作', 'bulk_item', { index: i, id });
        if (r.user_id === st.me) err(403, '不能处理自己的曲谱（请由另一位管理员处理）', 'self_op', { index: i, id });
        const ok = act === 'reject' ? inQueue(r) : (['published', 'pending'].includes(r.status) && !r.purge_at);
        if (!ok || st.failBulk === id) err(409, '第 ' + (i + 1) + ' 首《' + r.title + '》当前是「' + (isRev(r) ? '更新审核中' : STN[r.status]) + '」，不能' + (act === 'reject' ? '驳回' : '下架') + '；本次批量未执行任何操作', 'bulk_item', { index: i, id });
      });
      /* 每项同单条接口的响应形状（契约 §3.8 / §3.13）：更新审核的驳回另带 revision:'rejected'，其余只有 {id, status} */
      const items = ids.map(id => { const r = row(id), wasRev = isRev(r); if (act === 'reject') review(r, { action: 'reject', note }); else takedown(r, note, 0); return Object.assign({ id, status: r.status }, act === 'reject' && wasRev ? { revision: 'rejected' } : {}); });
      return J(200, { ok: true, act, n: ids.length, req_id: 'rq' + (st.nextB++) + 'abcdefghij'.slice(0, 8), items });
    }
    if ((mm = /^\/api\/admin\/scores\/([A-Za-z0-9_-]+)(?:\/(review|takedown|restore|kind|diff|history|thumb))?$/.exec(p))) {
      const r = need(mm[1]), sub = mm[2] || '';
      if (!sub && m === 'GET') {
        if (r.status === 'private' && !reasonOk(q.reason)) err(400, '查看私有草稿需要填写原因（会记入审计）', 'need_reason');
        return J(200, { score: adminView(r) });
      }
      if (!sub && m === 'DELETE') {
        selfCheck(r);
        const reason = noteOk(q.reason, 2, 200, '删除原因');
        if (r.purge_at) err(409, '当前状态不能执行这个操作：已在回收站', 'bad_state');
        if (['published', 'pending', 'rejected'].includes(r.status)) takedown(r, reason, 0);
        r.purge_at = NOW + st.limits.purge_days * D;
        return J(200, { ok: true, status: 'private', purge_at: r.purge_at });
      }
      if (sub === 'diff' && m === 'GET') {
        if (r.status === 'private' && !reasonOk(q.reason)) err(400, '查看私有草稿需要填写原因（会记入审计）', 'need_reason');
        return J(200, diffOf(r));
      }
      if (sub === 'history' && m === 'GET') return J(200, { logs: st.logsBy[r.id] || [], reports: st.reportsBy[r.id] || [] });
      if (sub === 'thumb' && m === 'GET') return r.status === 'private' || !r.thumb_at ? { status: 404, type: 'text/plain', body: '' } : { status: 200, type: 'image/png', body: PNG, headers: { 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } };
      if (sub === 'review' && m === 'POST') return J(200, review(r, b));
      if (sub === 'takedown' && m === 'POST') {
        selfCheck(r);
        const note = noteOk(b.note, 1, 200, '下架原因');
        if (!['published', 'pending'].includes(r.status) || r.purge_at) err(409, '当前状态不能执行这个操作：' + (STN[r.status] || r.status), 'bad_state');
        takedown(r, note, !!b.lock);
        return J(200, { ok: true, status: 'private', takedown: { by: 'platform', note, at: NOW, lock: b.lock ? 1 : 0 } });
      }
      if (sub === 'restore' && m === 'POST') {
        selfCheck(r);
        if (r.purge_at) { r.purge_at = null; return J(200, { ok: true, status: 'private', recycled: 0 }); }
        if (r.status === 'private' && r.takedown_by === 'owner') err(409, '作者自己下架的谱只能由作者重新发布', 'bad_state');
        if (!(r.status === 'private' && r.takedown_by === 'platform')) err(409, '当前状态不能执行这个操作：' + (STN[r.status] || r.status), 'bad_state');
        if (!r.pub_at) err(409, '这首谱没有上架过的版本，请作者重新发布后走审核', 'bad_state');
        Object.assign(r, { status: 'published', review_note: '', takedown_by: '', takedown_note: '', takedown_at: null, takedown_lock: 0 });
        return J(200, { ok: true, status: 'published' });
      }
      if (sub === 'kind' && m === 'POST') {
        selfCheck(r);
        if (hasLib(r)) err(409, '当前状态不能执行这个操作：官方曲库谱的谱种只在仓库改', 'bad_state');
        if (b.clear) { r.kind_ovr = null; r.kind_pz = r.kind_inf ? r.kind_inf[0] : 'jianpu'; r.kind_sub = r.kind_inf ? r.kind_inf[1] : 'gequ'; return J(200, { ok: true, kind: { pz: r.kind_pz, sub: r.kind_sub }, kind_ovr: 0 }); }
        if (!b.pz || !b.sub || !KIND.pzHas(b.pz, b.sub)) err(400, '谱种不合法', 'bad_kind');
        Object.assign(r, { kind_ovr: JSON.stringify({ pz: b.pz, sub: b.sub }), kind_pz: b.pz, kind_sub: b.sub });
        return J(200, { ok: true, kind: { pz: b.pz, sub: b.sub }, kind_ovr: 1 });
      }
      err(404, '接口不存在');
    }
    if (p === '/api/admin/review-ticket' && m === 'POST') {
      const r = need(String(b.id || ''));
      if (r.status === 'private' && !reasonOk(b.reason)) err(400, '查看私有草稿需要填写原因（会记入审计）', 'need_reason');
      return J(200, ticket(r.id));
    }
    if ((mm = /^\/api\/admin\/settings\/([a-z_]+)$/.exec(p)) && m === 'PUT') {
      const k = mm[1];
      if (!['reject_tpl', 'return_tpl'].includes(k)) err(404, '设置项不存在');
      const v = Array.isArray(b.v) ? [...new Set(b.v.map(s => String(s).trim()))] : [];
      if (!v.length || v.length > 10 || v.some(s => [...s].length < 2 || [...s].length > 60)) err(400, '模板需为 1–10 条，每条 2–60 字');
      st.tpl[k === 'reject_tpl' ? 'reject' : 'return'] = v;
      return J(200, { ok: true, k, v });
    }
    if (p === '/api/admin/codes' && m === 'GET') {
      const state = q.state || 'all';
      if (!['all', 'unused', 'used'].includes(state)) err(400, 'state 不合法');
      if (q.kind && !/^[a-z0-9_]{2,32}$/.test(q.kind)) err(400, '权益类型不合法');
      if (q.cursor && !/^\d{1,12}:\d{1,15}$/.test(q.cursor)) err(400, 'cursor 不合法', 'bad_cursor');
      const limit = Math.max(1, Math.min(200, parseInt(q.limit, 10) || 100));
      let rows = st.codes.filter(c => (state === 'all' || (state === 'used') === !!c.used_by) && (!q.kind || c.kind === q.kind));
      rows.sort((a, b2) => b2.created_at - a.created_at || b2.rowid - a.rowid);
      if (q.cursor) { const [ck, cr] = q.cursor.split(':').map(Number); rows = rows.filter(c => c.created_at < ck || (c.created_at === ck && c.rowid < cr)); }
      const page = rows.slice(0, limit), last = page[page.length - 1];
      return J(200, { codes: page.map(c => ({ code: c.code, kind: c.kind, days: c.days, created_at: c.created_at, used_by: c.used_by, used_at: c.used_at, used_nick: c.used_nick })),
        next: rows.length > limit && last ? last.created_at + ':' + last.rowid : null });
    }
    if (p === '/api/admin/codes' && m === 'POST') {
      const kind = String(b.kind || '').trim();
      if (!/^[a-z0-9_]{2,32}$/.test(kind)) err(400, '权益类型需为 2-32 位小写字母/数字/下划线（如 vip / pack_kaobian）');
      const days = Math.max(0, Math.min(3650, +b.days || 0)), count = Math.max(1, Math.min(200, +b.count || 1));
      const codes = [];
      for (let i = 0; i < count; i++) {
        const n = String(st.codes.length + 1).padStart(4, '0');
        const c = { rowid: st.codes.length + 1, code: 'PYQ-NEW' + n.slice(0, 1) + '-GN' + n.slice(2) + '-ZZ' + n.slice(2), kind, days, created_at: NOW + 60, used_by: null, used_at: null, used_nick: null };
        st.codes.push(c); codes.push(c.code);
      }
      return J(200, { codes, kind, days });
    }
    if (p === '/api/admin/broadcasts' && m === 'GET') return J(200, { broadcasts: st.bcasts.map(x => Object.assign({}, x)) });
    if (p === '/api/admin/broadcast' && m === 'POST') {
      const title = String(b.title || '').trim(); if (!title || title.length > 80) err(400, '公告标题需为 1-80 个字符');
      const link = String(b.link || '').trim();
      if (link && !/^(\/(?![/\\])|https:\/\/([a-z0-9-]+\.)*puyouquan\.com\/)/i.test(link)) err(400, '链接只能是站内地址（puyouquan.com）');
      st.bcasts.unshift({ id: ++st.nextB, title, body: String(b.body || '').trim(), link, created_at: NOW + 120, reads: 0 });
      return J(200, { ok: true });
    }
    if ((mm = /^\/api\/admin\/broadcasts\/(\d+)$/.exec(p)) && m === 'DELETE') {
      const i = st.bcasts.findIndex(x => x.id === +mm[1]); if (i < 0) err(404, '公告不存在');
      st.bcasts.splice(i, 1); return J(200, { ok: true });
    }
    /* 旧版后台 admin.html（R8）用到的旧接口 */
    if (p === '/api/admin/overview') return J(200, { users: 4, roles: { user: 1, creator: 2, admin: 1 }, scores: st.rows.length, published: st.rows.filter(r => r.status === 'published').length,
      pending: st.rows.filter(r => r.status === 'pending').length, revisions: st.rows.filter(isRev).length, reports: 1, orders: { paid: 0, amount_fen: 0 }, funnel: [] });
    if (p === '/api/admin/reviews') {
      const s2 = q.status || 'pending';
      const rows = st.rows.filter(r => s2 === 'pending' ? inQueue(r) : r.status === s2).slice(0, 50);
      return J(200, { status: s2, next: null, scores: rows.map(r => ({ id: r.id, title: r.title, singer: r.singer, status: r.status, updated_at: r.updated_at, review_note: r.review_note, author: nick(r.user_id), phone: '138****1234', revision: isRev(r) ? 1 : 0 })) });
    }
    if (p === '/api/admin/sys/health') return J(200, {});
    if (p === '/api/admin/reports') return J(200, { reports: [] });
    err(404, '接口不存在');
  }
  function handle(rec) {
    try { return route(rec); } catch (e) { if (e && e.r) return e.r; throw e; }
  }
  return { st, handle, ticket: id => ticket(id), meta, NOW };
}

module.exports = { NOW, CSP, CSP_META, XSS, XSS_LINK, PNG, SONG, SW, fixtures, mkStub };
