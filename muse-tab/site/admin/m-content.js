/* 谱友圈 · 平台管理中心 · m-content.js（内容：审核队列 / 全部曲谱 / 曲谱详情 / 预览窗口与操作条握手）
   平台方案期 1a：方案 docs/plan-2026-12-admin.md §4.2、§4.3.1；实现契约 docs/spec-2026-12-admin-1a.md §3.3–§3.14、§4.4.1–§4.4.3、§5。
   · 按钮按服务端给的 acts 出（状态机与「不能处理自己的谱」以服务端为准）；接口文本一律 textContent。
   · 不做批量通过（出版级口径下每首都要看过谱面）；批量只有驳回（队列）与下架（全部曲谱），单次 ≤50，服务端一个事务。
   · 预览：点击回调里同步 window.open('', 'pyq-review')（命名窗口、保留 opener），签一次性令牌后导航过去；
     预览页顶部操作条只把 {act, id, nonce} 用 postMessage 发回本页，本页核对 isTrusted、来源窗口、来源、id、nonce 后用本页会话执行。 */
(function () {
  'use strict';
  const A = window.PYQA, el = A.el, enc = encodeURIComponent;
  const ST_CN = { pending: '待审', published: '已上架', rejected: '已驳回', private: '私有' };
  const TYPE_CN = { new: '新发布', revision: '更新审核', resubmit: '重提' };
  const STATUS_OPTS = [
    { v: 'all', t: '全部状态' }, { v: 'published', t: '已上架' }, { v: 'queue', t: '待审' }, { v: 'rejected', t: '已驳回' },
    { v: 'private', t: '私有' }, { v: 'platform', t: '平台下架' }, { v: 'owner', t: '作者下架' }, { v: 'recycle', t: '回收站' },
  ];
  /* 审计动作中文名（详情页「审核与处置历史」；旧页 admin.html 的 AD_ACT 同步只增） */
  const AD_ACT = { approve: '审核通过', reject: '驳回', unpublish: '下架', 'rev-approve': '通过更新', 'rev-reject': '驳回更新', 'report-close': '处理举报',
    'review-ticket': '签发预览', 'content:return': '退回修改', 'content:takedown': '平台下架', 'content:restore': '恢复', 'content:delete': '平台删除',
    'content:purge': '到期清除', 'content:kind': '改谱种', 'view:score': '查看私有草稿', 'sys:setting': '改后台设置', deny: '被拒请求' };
  const RP_CN = { copyright: '侵犯版权', wrong: '谱面错误多', spam: '广告/无关', illegal: '违法违规', other: '其他' };
  const DEF_TPL = {
    reject: ['谱面音符/节拍错误较多', '歌词与旋律对位有误', '曲谱信息不完整（标题/演唱者/调号）', '与谱库已有曲谱重复', '涉嫌侵权风险，请确认授权'],
    return: ['标题或演唱者填写有误', '词曲作者署名不完整', '谱种不对（请在编辑器里改谱型后再提交）', '缺少调号 / 拍号 / 速度等基本信息'],
  };
  const CACHE = new Map();   // id → 最近一次列表项（详情页免二次查找）
  const lim = (k, d) => { const v = A.meta && A.meta.limits && +A.meta.limits[k]; return v > 0 ? v : d; };
  const tpl = k => { const t = A.meta && A.meta.tpl && A.meta.tpl[k]; return Array.isArray(t) && t.length ? t : DEF_TPL[k]; };
  const titleOf = it => (it && (it.title || it.pub_title)) || '未命名曲谱';
  const short = (s, n) => { const a = [...String(s || '')]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };

  /* ---------- 小部件 ---------- */
  function badge(text, cls, extra) { return el('span', Object.assign({ class: 'adx-badge' + (cls ? ' ' + cls : ''), text }, extra || {})); }
  function btn(act, text, fn, cls) { return el('button', { type: 'button', class: 'ad-b' + (cls ? ' ' + cls : ''), text, data: { act }, on: { click: fn } }); }
  function selectEl(name, opts, value, label) {
    const s = el('select', { name, class: 'ad-sel adx-fsel', 'aria-label': label || name });
    let grp = null, gname = null;
    opts.forEach(o => {
      const op = el('option', { value: o.v, text: o.t });
      if (o.g) { if (o.g !== gname) { gname = o.g; grp = el('optgroup', { label: o.g }); s.appendChild(grp); } grp.appendChild(op); }
      else { gname = null; s.appendChild(op); }
    });
    s.value = opts.some(o => o.v === value) ? value : (opts[0] ? opts[0].v : '');
    return s;
  }
  function kindOpts(allText) {
    const out = [{ v: '', t: allText || '全部谱种' }];
    ((A.meta && A.meta.pz) || []).forEach(p => {
      out.push({ v: p.id, t: p.name + '（全部）', g: p.name });
      (p.subs || []).forEach(s => out.push({ v: p.id + '.' + s.id, t: p.name + ' › ' + s.name, g: p.name }));
    });
    return out;
  }
  function srcOpts() {
    const m = (A.meta && A.meta.src) || {};
    return [{ v: '', t: '全部来源' }].concat(Object.keys(m).map(k => ({ v: k, t: m[k] })));
  }
  /* 筛选条：改任何一项即把条件写进 hash（丢 cursor 重取；刷新、前进后退可复原） */
  function filterBar(path, q, defs, keep) {
    const form = el('form', { class: 'adx-filters', role: 'search', 'aria-label': '筛选' });
    const apply = () => {
      const v = Object.assign({}, keep || {});
      defs.forEach(d => { const f = form.elements[d.name]; if (f) v[d.name] = String(f.value || '').trim(); });
      A.go(A.hashOf(path, v));
    };
    defs.forEach(d => {
      if (d.type === 'search') {
        A.add(form, el('input', { type: 'search', name: d.name, class: 'adx-fq', value: q[d.name] || '', placeholder: d.placeholder || '关键词', maxlength: 40, 'aria-label': d.label || '关键词' }));
      } else {
        const s = selectEl(d.name, d.opts, q[d.name] != null ? q[d.name] : (d.def || ''), d.label);
        s.addEventListener('change', apply);
        A.add(form, s);
      }
    });
    A.add(form, el('button', { type: 'submit', class: 'ad-b', text: '搜索' }));
    form.addEventListener('submit', e => { e.preventDefault(); apply(); });
    return form;
  }
  function pendingBanner() { return el('p', { class: 'adx-banner', hidden: true, role: 'note' }); }
  function setPending(b, n) { n = +n || 0; b.hidden = !n; b.textContent = n ? '谱种推断中：还有 ' + n + ' 首（列表里显示「推断中」，稍后刷新即可）' : ''; }

  /* ---------- 列表行 ---------- */
  function thumbNode(it) {
    const box = el('span', { class: 'adx-thumb', 'aria-hidden': 'true' });
    if (it.thumb && /^\/api\//.test(it.thumb)) {
      const img = el('img', { src: it.thumb, alt: '', loading: 'lazy', decoding: 'async', width: 56, height: 72 });
      img.addEventListener('error', () => { img.remove(); box.classList.add('ph'); });
      box.appendChild(img);
    } else box.classList.add('ph');
    return box;
  }
  function kindBadge(it) {
    if (!it.kind) return badge('推断中', 'b-kind b-pending', { title: '谱种推断中' });
    return badge(A.pzName(it.kind.pz, it.kind.sub) + (it.kind_ovr ? '（人工）' : ''), 'b-kind' + (it.kind_ovr ? ' b-ovr' : ''));
  }
  function statusBadges(it, page) {
    const out = [];
    if (page === 'queue') out.push(badge(TYPE_CN[it.type] || '新发布', 'b-type b-' + (it.type || 'new'), { data: { type: it.type || 'new' } }));
    else {
      if (it.purge_at) out.push(badge('回收站', 'b-recycle', { data: { st: 'recycle' } }));
      else if (it.revision) out.push(badge('已上架 · 更新审核中', 'b-rev', { data: { st: 'revision' } }));
      else out.push(badge(ST_CN[it.status] || it.status || '—', 'b-st b-' + (it.status || 'x'), { data: { st: it.status || '' } }));
    }
    if (it.takedown && it.takedown.by) {
      out.push(badge(it.takedown.by === 'platform' ? '平台下架' : '作者下架', it.takedown.by === 'platform' ? 'b-plat' : 'b-owner', { data: { td: it.takedown.by } }));
      if (it.takedown.lock) out.push(badge('锁定', 'b-lock', { data: { lock: '1' } }));
    }
    out.push(kindBadge(it));
    out.push(badge(it.src ? A.srcName(it.src) : '来源推断中', 'b-src' + (it.src ? '' : ' b-pending'), { data: { src: it.src || '' } }));
    if (it.lib) out.push(badge('官方曲库', 'b-off'));
    else if (it.official) out.push(badge('官方', 'b-off'));
    if (it.mine) out.push(badge('本人', 'b-mine', { title: '自己的谱不能自己审（请由另一位管理员处理）' }));
    if ((+it.reports || 0) > 0) out.push(badge('举报 ' + (+it.reports), 'b-rep', { data: { rep: String(+it.reports) } }));
    return out;
  }
  function authorLink(it) {
    return el('button', { type: 'button', class: 'adx-link adx-author', text: it.author || '佚名', title: '只看这位作者的曲谱',
      on: { click: () => A.go(A.hashOf('/content/scores', { status: 'all', owner: it.user_id })) } });
  }
  function metaLine(it, page) {
    const bits = [];
    if (it.singer) bits.push('演唱 ' + it.singer);
    const parts = [];
    bits.forEach(b => parts.push(el('span', { text: b })));
    parts.push(el('span', {}, ['作者 ', authorLink(it)]));
    if (page === 'queue') {
      parts.push(el('span', { class: 'adx-sub', text: '提交 ' + A.fmt(it.sub_at || it.updated_at) }));
      parts.push(el('span', { class: 'adx-wait', text: A.ago(it.wait != null ? it.wait : (Date.now() / 1000 - (it.sub_at || it.updated_at || 0))), data: { wait: String(it.wait || 0) } }));
    } else {
      if (it.pub_at) parts.push(el('span', { text: '上架 ' + A.fmt(it.pub_at, true) }));
      parts.push(el('span', { text: '更新 ' + A.fmt(it.updated_at) }));
      if (it.purge_at) parts.push(el('span', { class: 'adx-warn', text: A.fmt(it.purge_at, true) + ' 彻底清除' }));
      parts.push(el('span', { text: '浏览 ' + (+it.views || 0) + ' · 收藏 ' + (+it.favs || 0) }));
    }
    return el('div', { class: 'adx-l2' }, parts);
  }
  function noteLines(it, page) {
    const out = [];
    if (it.resubmit && (it.type === 'resubmit' || page !== 'queue')) {
      out.push(el('p', { class: 'adx-note adx-resub' }, [el('b', { text: '原下架原因：' }), el('span', { text: it.resubmit.note || '（未填写）' }),
        el('small', { text: (it.resubmit.at ? ' · ' + A.fmt(it.resubmit.at) : '') + (it.resubmit.purged ? ' · 曾被平台删除并清除，作者重新上传' : '') })]));
    } else if (page !== 'queue' && it.takedown && it.takedown.by === 'platform' && it.takedown.note) {
      out.push(el('p', { class: 'adx-note' }, [el('b', { text: '下架原因：' }), el('span', { text: it.takedown.note })]));
    }
    if (it.status === 'rejected' && it.review_note) out.push(el('p', { class: 'adx-note' }, [el('b', { text: '驳回原因：' }), el('span', { text: it.review_note })]));
    if (it.rev_status === 'rejected' && it.rev_note) out.push(el('p', { class: 'adx-note' }, [el('b', { text: '更新驳回：' }), el('span', { text: it.rev_note })]));
    if (page === 'queue' && it.status === 'pending' && it.review_note) out.push(el('p', { class: 'adx-note' }, [el('b', { text: '上次驳回：' }), el('span', { text: it.review_note })]));
    return out;
  }
  function rowNode(it, ctx) {
    CACHE.set(it.id, it);
    const t = titleOf(it);
    const row = el('div', { class: 'adx-row' + (it.mine ? ' mine' : ''), data: { id: it.id } });
    if (ctx.sel) {
      const can = ctx.selectable(it);
      A.add(row, can ? el('input', { type: 'checkbox', class: 'adx-sel', checked: ctx.sel.has(it.id), 'aria-label': '选中《' + t + '》',
        on: { change: e => ctx.onSel(it, e.target.checked) } }) : el('span', { class: 'adx-sel adx-sel-ph', 'aria-hidden': 'true' }));
    }
    if (ctx.page === 'queue') A.add(row, thumbNode(it));
    const l1 = el('div', { class: 'adx-l1' }, [
      el('a', { class: 'adx-title', href: '#/content/score/' + enc(it.id), text: t }),
      it.pub_title && it.title && it.pub_title !== it.title ? el('span', { class: 'adx-pubt', text: '（上架标题：' + it.pub_title + '）' }) : null,
    ]);
    const main = el('div', { class: 'adx-rmain' }, [l1, el('div', { class: 'adx-badges' }, statusBadges(it, ctx.page)), metaLine(it, ctx.page)].concat(noteLines(it, ctx.page)));
    A.add(row, main);
    A.add(row, actsNode(it, ctx));
    return row;
  }
  /* 操作按钮：查看 / 预览（按 view）＋ 对比 ＋ 服务端给的 acts（mine=1 时 acts 为空） */
  function actsNode(it, ctx) {
    const box = el('div', { class: 'adx-racts' });
    A.add(box, viewBtn(it, ctx));
    if (ctx.page === 'queue' || ctx.page === 'detail') A.add(box, btn('diff', it.revision || it.type === 'revision' ? '对比' : '检查', () => showDiff(it)));
    const acts = Array.isArray(it.acts) ? it.acts : [];
    const has = a => acts.indexOf(a) >= 0;
    const go = name => () => { run(name, it, ctx).catch(() => { /* 提示条已报错（run 里）；这里只吞掉，免得成未处理的 Promise 拒绝 */ }); };
    const prim = [], sec = [];
    if (has('approve')) prim.push(btn('approve', '通过', go('approve'), 'ok'));
    if (has('reject')) prim.push(btn('reject', '驳回', go('reject'), 'no'));
    if (has('return')) prim.push(btn('return', '退回修改', go('return')));
    if (has('restore')) prim.push(btn('restore', it.purge_at ? '移出回收站' : '重新上架', go('restore'), it.purge_at ? '' : 'ok'));
    if (has('takedown')) sec.push(btn('takedown', '下架', go('takedown'), 'no'));
    if (has('kind')) sec.push(btn('kind', '改谱种', go('kind')));
    if (has('delete')) sec.push(btn('delete', '删除', go('delete'), 'no adx-del'));
    A.add(box, prim);
    if (ctx.page === 'queue' && sec.length) {
      A.add(box, el('details', { class: 'adx-moreacts' }, [el('summary', { class: 'ad-b', text: '更多' }), el('div', { class: 'adx-moremenu' }, sec)]));
    } else A.add(box, sec);
    return box;
  }
  function viewBtn(it, ctx) {
    if (it.view === 'pub') {
      return el('a', { class: 'ad-b', href: 'https://puku.puyouquan.com/kanpu.html?pub=' + enc(it.id), target: '_blank', rel: 'noopener', text: '查看', data: { act: 'view' } });
    }
    const opt = ctx.page === 'queue'
      ? { kind: it.type || 'new', acts: it.mine ? ['next'] : ['approve', 'reject', 'next'], ctx }
      : { kind: 'view', acts: [], ctx };
    if (it.view === 'reason') {
      return btn('view', '查看（需原因）', () => {
        reasonDlg(it, r => openPreview(it, Object.assign({ reason: r }, opt)));
      });
    }
    return btn('view', '预览', () => openPreview(it, opt));
  }

  /* ---------- 弹窗 ---------- */
  /* 私有草稿：先填原因（2–100 字，记入审计）。onOkSync 在点「确定」的同一个手势里同步执行（开预览窗口用） */
  function reasonDlg(it, onOkSync) {
    return A.dlg({
      title: '查看私有草稿《' + titleOf(it) + '》',
      body: '这是作者的私有草稿。查看前需要填写原因，原因会记入审计日志。',
      fields: [{ name: 'reason', type: 'text', label: '查看原因', required: true, min: lim('reason_min', 2), max: lim('reason_max', 100), placeholder: '例如：核实用户举报 / 处理版权投诉' }],
      ok: '查看',
      onOk: onOkSync ? v => { onOkSync(v.reason); } : null,
    }).then(v => v && v.reason);
  }
  function rejectDlg(it, n) {
    return A.dlg({
      title: n ? '批量驳回 ' + n + ' 首' : '驳回《' + titleOf(it) + '》',
      body: n ? '同一原因通过站内信发给每位作者；其中任何一首不满足条件时，整批都不执行。' : '原因会通过站内信发给作者（必填）。',
      fields: [
        { type: 'chips', label: '常用原因', items: tpl('reject'), target: 'note' },
        { name: 'note', type: 'textarea', label: '驳回原因', required: true, max: lim('note_max', 200), rows: 3, placeholder: '可点上方常用原因快速填入后修改' },
      ],
      ok: '确认驳回', danger: true,
    }).then(v => v && v.note);
  }
  function returnDlg(it) {
    const canDown = it.status === 'published' && !it.revision;
    return A.dlg({
      title: '退回作者修改《' + titleOf(it) + '》',
      body: '用于标题、署名、谱种等信息问题：作者改好后重新提交。修改意见会通过站内信发给作者。',
      fields: [
        { type: 'chips', label: '常用意见', items: tpl('return'), target: 'note' },
        { name: 'note', type: 'textarea', label: '修改意见', required: true, max: lim('note_max', 200), rows: 3 },
        { name: 'takedown', type: 'checkbox', label: '同时下架（作者修改后重新发布会再次进入审核）', hidden: !canDown },
      ],
      ok: '退回修改',
    });
  }
  function takedownDlg(it, n) {
    return A.dlg({
      title: n ? '批量下架 ' + n + ' 首' : '下架《' + titleOf(it) + '》',
      body: '下架后曲谱回到作者的私有状态，作者修改后可以重新发布（会重新进入审核）。原因会通过站内信发给作者。' + (n ? '其中任何一首不满足条件时，整批都不执行。' : ''),
      fields: [
        { name: 'note', type: 'textarea', label: '下架原因', required: true, max: lim('note_max', 200), rows: 3 },
        n ? null : { name: 'lock', type: 'checkbox', label: '版权投诉成立，锁定（作者不能重新发布）' },
      ].filter(Boolean),
      ok: '确认下架', danger: true,
    });
  }
  function deleteDlg(it) {
    const days = lim('purge_days', 30);
    return A.dlg({
      title: '删除《' + titleOf(it) + '》',
      body: '曲谱会先从谱库下架并进入回收站，' + days + ' 天后从服务器彻底清除，期间可以移出回收站。作者会收到站内信。',
      fields: [{ name: 'reason', type: 'textarea', label: '删除原因', required: true, min: 2, max: lim('note_max', 200), rows: 2 }],
      ok: '删除', danger: true,
    }).then(v => v && v.reason);
  }
  function kindDlg(it) {
    const pz = (A.meta && A.meta.pz) || [];
    const subsOf = id => { const p = pz.find(x => x.id === id); return p ? (p.subs || []).map(s => ({ v: s.id, t: s.name })) : []; };
    const cur = it.kind || {};
    const p0 = pz.some(x => x.id === cur.pz) ? cur.pz : (pz[0] && pz[0].id) || '';
    const subs0 = subsOf(p0);
    return A.dlg({
      title: '改谱种《' + titleOf(it) + '》',
      body: '谱种是谱库的分类口径（不印在谱面上），改后谱库列表与筛选立即生效。当前：' + (it.kind ? A.pzName(cur.pz, cur.sub) + (it.kind_ovr ? '（人工覆盖）' : '（按草稿推断）') : '推断中'),
      fields: [
        { name: 'pz', type: 'select', label: '一级', options: pz.map(p => ({ v: p.id, t: p.name })), value: p0, onchange: (v, d) => d.options('sub', subsOf(v)) },
        { name: 'sub', type: 'select', label: '二级', options: subs0, value: subs0.some(s => s.v === cur.sub) ? cur.sub : (subs0[0] && subs0[0].v) || '' },
        it.kind_ovr ? { name: 'clear', type: 'checkbox', label: '清除人工覆盖（按草稿重新推断）' } : null,
      ].filter(Boolean),
      ok: '保存',
    });
  }
  function restoreDlg(it) {
    return A.confirm(it.purge_at ? '移出回收站《' + titleOf(it) + '》' : '重新上架《' + titleOf(it) + '》',
      it.purge_at ? '移出后曲谱停在「平台下架」，要上架需要再点一次「重新上架」。'
        : '按原来上架的版本恢复展示（不会用作者的新草稿刷新快照）。作者会收到站内信。', { ok: it.purge_at ? '移出回收站' : '重新上架' });
  }

  /* ---------- 操作 ---------- */
  const post = (it, sub, body) => A.api('/admin/scores/' + enc(it.id) + '/' + sub, { method: 'POST', body });
  /* 每个操作：弹窗（取消＝null）→ 接口 → {msg（提示条）, bar（预览操作条，≤60 字）, decisive（是否离开队列）} */
  const DO = {
    approve: (it, x) => post(it, 'review', Object.assign({ action: 'approve' }, x || {})).then(j => {
      const rev = it.revision || it.type === 'revision' || (j && j.revision === 'applied');
      return { msg: rev ? '已通过更新：谱库换成新版本，已站内信通知作者' : '已通过并上架，已站内信通知作者', bar: rev ? '已通过更新' : '已通过并上架', decisive: true, bact: 'approve' };
    }),
    reject: (it, x) => rejectDlg(it).then(note => note == null ? null : post(it, 'review', Object.assign({ action: 'reject', note }, x || {}))
      .then(() => ({ msg: '已驳回，原因已站内信通知作者', bar: '已驳回', decisive: true, bact: 'reject' }))),
    return: it => returnDlg(it).then(v => {
      if (!v) return null;
      const body = { action: 'return', note: v.note };
      if (v.takedown) body.takedown = true;
      return post(it, 'review', body).then(() => ({ msg: v.takedown ? '已退回修改并下架，已站内信通知作者' : '已退回作者修改，已站内信通知作者', bar: '已退回作者修改', decisive: true, bact: 'reject' }));
    }),
    takedown: it => takedownDlg(it).then(v => v == null ? null : post(it, 'takedown', { note: v.note, lock: !!v.lock })
      .then(() => ({ msg: v.lock ? '已下架并锁定，已站内信通知作者' : '已下架，已站内信通知作者', bar: '已下架', decisive: true, bact: 'reject' }))),
    restore: it => restoreDlg(it).then(ok => !ok ? null : post(it, 'restore', {})
      .then(j => ({ msg: j && j.status === 'published' ? '已重新上架，已站内信通知作者' : '已移出回收站（停在「平台下架」）', bar: '已恢复', decisive: false }))),
    kind: it => kindDlg(it).then(v => {
      if (!v) return null;
      return post(it, 'kind', v.clear ? { clear: true } : { pz: v.pz, sub: v.sub }).then(j => {
        it.kind = (j && j.kind) || (v.clear ? null : { pz: v.pz, sub: v.sub });
        it.kind_ovr = j && j.kind_ovr != null ? +j.kind_ovr : (v.clear ? 0 : 1);
        return { msg: '谱种已改为 ' + (it.kind ? A.pzName(it.kind.pz, it.kind.sub) : '推断中') + (it.kind_ovr ? '（人工）' : '（按草稿推断）'), decisive: false, keep: true };
      });
    }),
    delete: it => deleteDlg(it).then(reason => reason == null ? null : A.api('/admin/scores/' + enc(it.id) + A.qstr({ reason }), { method: 'DELETE' })
      .then(j => ({ msg: '已删除并移入回收站，' + A.fmt(j && j.purge_at, true) + ' 彻底清除', bar: '已删除（进回收站）', decisive: true, bact: 'reject' }))),
  };
  function run(name, it, ctx, extra) {
    const fn = DO[name]; if (!fn) return Promise.resolve(null);
    return fn(it, extra).then(r => {
      if (!r) return null;
      A.toast(r.msg, 'ok');
      if (!(extra && extra.src === 'preview')) pvSync(it, r);
      if (ctx && ctx.after) ctx.after(name, it, r);
      A.refreshMeta();
      return r;
    }, e => { A.toast(errText(e), 'err'); markBad(e); throw e; });
  }
  function errText(e) {
    if (!e) return '操作失败';
    if (e.status === 429) return e.message || '后台写操作太频繁，请一分钟后再试';
    return e.message || '操作失败，请稍后再试';
  }
  /* 批量失败（bulk_item）：标出是哪一首 */
  function markBad(e) {
    const id = e && e.data && e.data.id; if (!id) return;
    document.querySelectorAll('.adx-row').forEach(r => r.classList.toggle('bad', r.dataset.id === id));
  }

  /* ---------- 对比（/diff）与私有原因 ---------- */
  const DIFF_KEYS = [['title', '标题'], ['singer', '演唱'], ['composer', '作曲'], ['lyricist', '作词'], ['key', '调号'], ['meter', '拍号'], ['tempo', '速度'],
    ['kind', '谱种（推断）'], ['typeLabel', '谱名'], ['measures', '小节数'], ['rows', '谱行数'], ['notes', '音符数'], ['thumb_at', '缩图']];
  function dval(k, v) {
    if (v == null || v === '') return '—';
    if (k === 'kind') return typeof v === 'object' ? A.pzName(v.pz, v.sub) : String(v);
    if (k === 'thumb_at') return A.fmt(v);
    return String(v);
  }
  function diffNode(d) {
    const box = el('div', { class: 'adx-diff' });
    const src = d.src ? (A.srcName(d.src.via) || d.src.via || '') + (d.src.sw ? ' · ' + d.src.sw : '') : '站内制作或来源不明';
    A.add(box, el('p', { class: 'adx-dsrc' }, [el('b', { text: '来源：' }), el('span', { text: src })]));
    A.add(box, el('p', { class: 'adx-ddanger' + (d.danger ? ' bad' : '') }, [el('b', { text: '安全检查：' }), el('span', { text: d.danger ? '发现危险内容（' + d.danger + '）' : '未发现危险字段' })]));
    if (d.resubmit) A.add(box, el('p', { class: 'adx-note adx-resub' }, [el('b', { text: '重提 · 原下架原因：' }), el('span', { text: d.resubmit.note || '（未填写）' })]));
    const ch = new Set(Array.isArray(d.changed) ? d.changed : []);
    const two = !!d.pub;
    const thead = el('tr', {}, [el('th', { text: '项目' }), el('th', { text: two ? '待审版本' : '当前草稿' }), two ? el('th', { text: '谱库现版本' }) : null]);
    const tb = el('tbody');
    DIFF_KEYS.forEach(([k, lb]) => {
      const c = d.cur || {}, p = d.pub || {};
      const tr = el('tr', { class: ch.has(k) ? 'chg' : '', data: { k } }, [
        el('th', { scope: 'row', text: lb + (ch.has(k) ? ' · 有改动' : '') }),
        el('td', { text: dval(k, c[k]) }),
        two ? el('td', { text: dval(k, p[k]) }) : null,
      ]);
      A.add(tb, tr);
    });
    A.add(box, el('div', { class: 'adx-tablewrap' }, el('table', { class: 'adx-dtable' }, [el('thead', {}, thead), tb])));
    if (two) A.add(box, el('p', { class: 'adx-hint', text: ch.size ? '共 ' + ch.size + ' 项有改动（高亮）。谱面只给数量对比，细节请点「预览」看谱。' : '元数据与数量都没有变化；谱面细节请点「预览」看谱。' }));
    return box;
  }
  function loadDiff(it, reason) {
    return A.api('/admin/scores/' + enc(it.id) + '/diff' + A.qstr({ reason }));
  }
  function showDiff(it) {
    const show = d => A.dlg({ title: (d.type === 'revision' ? '更新对比《' : '谱面信息《') + titleOf(it) + '》', body: diffNode(d), ok: '关闭', cancel: false });
    const go = r => loadDiff(it, r).then(show, e => {
      if (e.code === 'need_reason' && !r) return reasonDlg(it).then(r2 => r2 && go(r2));
      A.toast('对比加载失败：' + errText(e), 'err');
    });
    if (it.view === 'reason') return reasonDlg(it).then(r => r && go(r));
    return go('');
  }

  /* ---------- 预览窗口与操作条握手（契约 §5，后台侧） ---------- */
  let PV = null;
  const PV_TTL = 30 * 60 * 1000;
  function nonce() {
    const a = new Uint8Array(16); crypto.getRandomValues(a);
    let s = ''; a.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');   // 22 位 base64url
  }
  const urlOk = u => /^https?:\/\/[^/?#\s]+\/\?review=/i.test(String(u || ''));
  /* 必须在点击回调里同步调用（先开窗再签令牌，不被弹窗拦截）；opt：{kind, acts, ctx, reason} */
  function openPreview(it, opt) {
    let w = null;
    try { w = window.open('', 'pyq-review'); } catch (_) { w = null; }
    const shut = () => { try { if (w) w.close(); } catch (_) { /* 已关 */ } };
    const body = { id: it.id }; if (opt.reason) body.reason = opt.reason;
    return A.api('/admin/review-ticket', { method: 'POST', body }).then(j => {
      const url = String(j && j.url || '');
      if (!urlOk(url)) { shut(); A.toast('预览打开失败：预览地址不对，请稍后再试', 'err'); return null; }
      const list = opt.ctx && opt.ctx.pager ? opt.ctx.pager : null;
      PV = { win: w, origin: new URL(url).origin, id: it.id, nonce: nonce(), issued: Date.now(), kind: opt.kind || 'view', acts: (opt.acts || []).slice(),
        title: titleOf(it), item: it, list, q: opt.ctx && opt.ctx.q || null, ctx: opt.ctx || null, idx: list ? list.items().findIndex(x => x.id === it.id) : -1, decided: false, busy: false };
      if (w) {
        w.location.href = url;
        A.toast('已打开预览（链接 5 分钟内有效）' + (PV.acts.length ? '；预览页顶部可直接通过 / 驳回 / 下一条' : ''));
      } else {
        const a = el('a', { href: url, target: 'pyq-review', rel: 'opener', text: '点此打开预览' });
        a.addEventListener('click', e => { const w2 = window.open(url, 'pyq-review'); if (w2) { e.preventDefault(); if (PV && PV.id === it.id) PV.win = w2; } });
        A.toast(el('span', {}, ['浏览器拦截了新窗口，', a, '（5 分钟内有效）']), 'warn', 20000);
      }
      return null;
    }, e => {
      shut();
      if (e.code === 'need_reason' && !opt.reason) {
        A.toast('这首谱现在是私有草稿，查看需要先填写原因', 'warn');
        return reasonDlg(it, r => openPreview(it, Object.assign({}, opt, { reason: r }))).then(() => null);
      }
      A.toast('预览打开失败：' + errText(e), 'err');
      return null;
    });
  }
  function pvLive() { return PV && PV.win && !PV.win.closed; }
  function pvPost(msg) { try { PV.win.postMessage(msg, PV.origin); } catch (_) { /* 窗口已关 */ } }
  function pvPos() {
    if (!PV.list) return { i: 1, n: 1 };
    const items = PV.list.items(), i = items.findIndex(x => x.id === PV.id);
    return { i: i >= 0 ? i + 1 : Math.max(1, PV.idx + 1), n: Math.max(items.length, 1) };
  }
  function pvHello() {
    pvPost({ type: 'pyq-review:hello', v: 1, id: PV.id, nonce: PV.nonce, kind: PV.kind, title: PV.title, acts: PV.acts.slice(), pos: pvPos() });
  }
  function pvDone(act, ok, msg) {
    if (!pvLive()) return;
    pvPost({ type: 'pyq-review:done', v: 1, id: PV.id, nonce: PV.nonce, act, ok: !!ok, msg: short(msg, 60) });
  }
  /* 本页在列表 / 详情里直接处理了正在预览的那一首 → 也通知预览页，操作条同步 */
  function pvSync(it, r) {
    if (!PV || PV.id !== it.id || !r || !r.decisive) return;
    PV.decided = true;
    pvDone(r.bact || 'reject', true, (r.bar || r.msg) + '（后台页）');
  }
  window.addEventListener('message', e => {
    if (!e.isTrusted || !PV || !PV.win || e.source !== PV.win || e.origin !== PV.origin) return;
    const d = e.data;
    if (!d || typeof d !== 'object' || d.v !== 1 || d.id !== PV.id || typeof d.type !== 'string') return;
    if (Date.now() - PV.issued > PV_TTL) return;
    if (d.type === 'pyq-review:ready') { pvHello(); return; }
    if (d.type !== 'pyq-review:act') return;
    if (d.nonce !== PV.nonce || typeof d.act !== 'string' || PV.acts.indexOf(d.act) < 0 || PV.busy) return;
    if ((d.act === 'approve' || d.act === 'reject') && PV.decided) return;
    pvAct(d.act);
  });
  function pvAct(act) {
    const cur = PV, it = cur.item;
    cur.busy = true;
    if (cur.list) { const i = cur.list.items().findIndex(x => x.id === cur.id); if (i >= 0) cur.idx = i; }
    if (act === 'next') return pvNext(cur);
    const ctx = cur.ctx || null;
    run(act, it, ctx, { src: 'preview' }).then(r => {
      cur.busy = false;
      if (PV !== cur) return;
      if (!r) { pvDone(act, false, act === 'reject' ? '已取消驳回' : '已取消'); return; }
      cur.decided = true;
      pvDone(act, true, r.bar || r.msg);
    }, e => {
      cur.busy = false;
      if (PV === cur) pvDone(act, false, errText(e));
    });
  }
  function pvFindNext(cur) {
    const L = cur.list;
    if (!L) return Promise.resolve(null);
    const pick = () => {
      const items = L.items(), i = items.findIndex(x => x.id === cur.id);
      const start = i >= 0 ? i + 1 : Math.max(0, cur.idx);
      return items.slice(start).find(x => x.id !== cur.id) || null;
    };
    const nx = pick();
    if (nx || !L.st.next) return Promise.resolve(nx);
    if (L.st.tok === A.tok) return L.more().then(pick);
    /* 已离开队列页：按同一筛选直接取下一页（不画行） */
    return A.api('/admin/scores' + A.qstr(Object.assign({}, cur.q || {}, { status: 'queue', cursor: L.st.next }))).then(j => {
      (j.items || []).forEach(x => { if (!L.st.ids.has(x.id)) { L.st.ids.add(x.id); L.st.items.push(x); } });
      L.st.next = j.next || null;
      return pick();
    });
  }
  function pvNext(cur) {
    return pvFindNext(cur).then(nx => {
      if (!nx) { cur.busy = false; pvDone('next', false, '队列已清空'); return; }
      return A.api('/admin/review-ticket', { method: 'POST', body: { id: nx.id } }).then(j => {
        const url = String(j && j.url || '');
        if (!urlOk(url)) throw new Error('预览地址不对');
        if (PV !== cur) return;
        const items = cur.list ? cur.list.items() : [];
        PV = Object.assign({}, cur, { id: nx.id, item: nx, nonce: nonce(), issued: Date.now(), origin: new URL(url).origin, kind: nx.type || 'new',
          acts: nx.mine ? ['next'] : ['approve', 'reject', 'next'], title: titleOf(nx), idx: items.findIndex(x => x.id === nx.id), decided: false, busy: false });
        try { cur.win.location.href = url; } catch (_) { /* 窗口已关 */ }
      });
    }).catch(e => { cur.busy = false; if (PV === cur) pvDone('next', false, '下一条打开失败：' + errText(e)); });
  }
  /* 测试与排障钩子（只读）：当前预览窗口的握手状态，不暴露 nonce */
  A.pvState = () => PV ? { id: PV.id, kind: PV.kind, acts: PV.acts.slice(), decided: PV.decided, busy: PV.busy, origin: PV.origin } : null;

  /* ---------- 批量条 ---------- */
  function bulkBar(kind, sel, getItems, onDone) {
    const max = lim('bulk', 50);
    const cnt = el('span', { class: 'adx-bcount' });
    const over = el('span', { class: 'adx-bover', text: '一次最多 ' + max + ' 首', hidden: true });
    const label = kind === 'reject' ? '批量驳回' : '批量下架';
    const b = el('button', { type: 'button', class: 'ad-b no', text: label, data: { bulk: kind }, disabled: true });
    const clr = el('button', { type: 'button', class: 'adx-link', text: '清空选择', hidden: true });
    const bar = el('div', { class: 'adx-bulk', role: 'group', 'aria-label': label }, [cnt, over, b, clr]);
    function upd() {
      const n = sel.size;
      cnt.textContent = n ? '已选 ' + n + ' 首' : (kind === 'reject' ? '勾选后可批量驳回（不做批量通过）' : '勾选已上架的谱可批量下架');
      b.disabled = !n || n > max; over.hidden = n <= max; clr.hidden = !n;
      bar.classList.toggle('on', n > 0);
    }
    clr.addEventListener('click', () => { sel.clear(); document.querySelectorAll('.adx-sel[type=checkbox]').forEach(c => { c.checked = false; }); upd(); });
    b.addEventListener('click', () => {
      const ids = getItems().map(x => x.id).filter(id => sel.has(id));
      if (!ids.length || ids.length > max) return;
      const ask = kind === 'reject' ? rejectDlg(null, ids.length).then(note => note == null ? null : { note }) : takedownDlg(null, ids.length);
      ask.then(v => {
        if (!v) return;
        b.disabled = true;
        A.api('/admin/scores/bulk', { method: 'POST', body: { ids, act: kind, note: v.note } }).then(j => {
          A.toast((kind === 'reject' ? '已驳回 ' : '已下架 ') + ((j && j.n) || ids.length) + ' 首，已逐一站内信通知作者', 'ok');
          if (PV && ids.indexOf(PV.id) >= 0) pvSync({ id: PV.id }, { decisive: true, bact: 'reject', bar: kind === 'reject' ? '已驳回（批量）' : '已下架（批量）' });
          sel.clear(); upd(); A.refreshMeta(); onDone();
        }, e => {
          upd();
          A.toast((e.code === 'bulk_item' ? '' : '批量操作失败：') + errText(e), 'err', 12000);
          markBad(e);
        });
      });
    });
    upd();
    return { bar, upd };
  }

  /* ---------- 页面：审核队列 ---------- */
  function pageQueue(main, p, q) {
    const sel = new Set();
    const head = el('div', { class: 'adx-head' }, [
      el('div', {}, [el('h1', { text: '审核队列' }), el('p', { class: 'adx-sub', text: '按提交时间从早到晚。点「预览」看谱，预览页顶部可直接通过、驳回或看下一条。' })]),
      el('div', { class: 'adx-head-acts' }, [
        el('button', { type: 'button', class: 'ad-b', text: '驳回模板', data: { tplEdit: 'reject' }, on: { click: () => tplEdit('reject') } }),
        el('button', { type: 'button', class: 'ad-b', text: '退回模板', data: { tplEdit: 'return' }, on: { click: () => tplEdit('return') } }),
      ]),
    ]);
    const filt = filterBar('/content/queue', q, [
      { name: 'type', opts: [{ v: '', t: '全部类型' }, { v: 'new', t: '新发布' }, { v: 'revision', t: '更新审核' }, { v: 'resubmit', t: '重提' }], label: '类型' },
      { name: 'kind', opts: kindOpts(), label: '谱种' },
      { name: 'src', opts: srcOpts(), label: '来源' },
      { name: 'q', type: 'search', placeholder: '标题 / 演唱 / 作者', label: '关键词' },
    ]);
    const banner = pendingBanner();
    const list = el('div', { class: 'adx-list', 'aria-label': '待审曲谱' });
    const foot = el('div', { class: 'adx-foot' });
    const fq = { type: q.type, kind: q.kind, src: q.src, q: q.q };
    const ctx = { page: 'queue', sel, q: fq,
      selectable: it => !it.mine && (it.acts || []).indexOf('reject') >= 0,
      onSel: (it, on) => { if (on) sel.add(it.id); else sel.delete(it.id); bulk.upd(); },
      after: (name, it, r) => { if (r && r.keep) { pager.replace(it.id, it); return; } if (r && r.decisive) { sel.delete(it.id); pager.remove(it.id); bulk.upd(); } else pager.reload(); } };
    const pager = A.pager({ list, foot, unit: '首', empty: '队列已清空',
      load: cur => A.api('/admin/scores' + A.qstr(Object.assign({ status: 'queue' }, fq, { cursor: cur }))),
      row: it => rowNode(it, ctx),
      onLoad: j => setPending(banner, j.kind_pending) });
    ctx.pager = pager;
    const bulk = bulkBar('reject', sel, pager.items, () => pager.reload());
    A.add(main, [head, filt, banner, bulk.bar, list, foot]);
    pager.reload();
  }
  /* 驳回 / 退回模板（admin_settings；所有管理员共用一套） */
  function tplEdit(k) {
    const cur = tpl(k);
    const parse = x => { const seen = new Set(); return String(x || '').split(/\r?\n/).map(s => s.trim()).filter(s => s && !seen.has(s) && seen.add(s)); };
    A.dlg({
      title: k === 'reject' ? '编辑驳回模板' : '编辑退回修改模板',
      body: '每行一条，1–10 条，每条 2–60 字。保存后所有管理员的弹窗都用这一套。',
      fields: [{ name: 'v', type: 'textarea', label: '模板', rows: 8, value: cur.join('\n'), required: true,
        check: x => { const L = parse(x); if (!L.length || L.length > 10) return '模板需要 1–10 条'; const bad = L.find(s => [...s].length < 2 || [...s].length > 60 || /[\u0000-\u001f\u007f]/.test(s)); return bad ? '每条 2–60 字：「' + short(bad, 20) + '」' : ''; } }],
      ok: '保存',
    }).then(v => {
      if (!v) return;
      const L = parse(v.v);
      A.api('/admin/settings/' + (k === 'reject' ? 'reject_tpl' : 'return_tpl'), { method: 'PUT', body: { v: L } }).then(j => {
        A.meta.tpl = Object.assign({}, A.meta.tpl || {}, { [k]: Array.isArray(j && j.v) ? j.v : L });
        A.toast('模板已保存（' + (A.meta.tpl[k].length) + ' 条）', 'ok');
      }, e => A.toast('模板保存失败：' + errText(e), 'err'));
    });
  }

  /* ---------- 页面：全部曲谱 ---------- */
  function pageScores(main, p, q) {
    const status = STATUS_OPTS.some(o => o.v === q.status) ? q.status : 'published';
    const sel = new Set();
    const head = el('div', { class: 'adx-head' }, [el('div', {}, [el('h1', { text: '全部曲谱' }),
      el('p', { class: 'adx-sub', text: '已上架按上架时间排，其余按更新时间排。后台不改标题、演唱与署名——信息问题请「退回修改」由作者改。' })])]);
    const defs = [
      { name: 'status', opts: STATUS_OPTS, def: 'published', label: '状态' },
      { name: 'kind', opts: kindOpts(), label: '谱种' },
      { name: 'src', opts: srcOpts(), label: '来源' },
      { name: 'official', opts: [{ v: '', t: '官方与用户' }, { v: '1', t: '只看官方' }, { v: '0', t: '只看用户' }], label: '官方 / 用户' },
    ];
    if (status === 'published') defs.push({ name: 'sort', opts: [{ v: '', t: '按上架时间' }, { v: 'updated', t: '按更新时间' }], label: '排序' });
    defs.push({ name: 'q', type: 'search', placeholder: '标题 / 演唱 / 作者', label: '关键词' });
    const keep = q.owner ? { owner: q.owner } : null;
    const filt = filterBar('/content/scores', Object.assign({}, q, { status }), defs, keep);
    const ownerChip = q.owner ? el('p', { class: 'adx-ownerchip' }, [el('span', { class: 'adx-oname', text: '只看这位作者' }),
      el('a', { class: 'ad-b', href: A.hashOf('/content/scores', Object.assign({}, q, { owner: '' })), text: '✕ 看全部作者' })]) : null;
    const banner = pendingBanner();
    const list = el('div', { class: 'adx-list', 'aria-label': '曲谱' });
    const foot = el('div', { class: 'adx-foot' });
    const fq = { status, kind: q.kind, src: q.src, official: q.official, owner: q.owner, q: q.q, sort: status === 'published' && q.sort === 'updated' ? 'updated' : '' };
    const ctx = { page: 'scores', sel,
      selectable: it => it.status === 'published' && !it.mine && (it.acts || []).indexOf('takedown') >= 0,
      onSel: (it, on) => { if (on) sel.add(it.id); else sel.delete(it.id); bulk.upd(); },
      after: (name, it, r) => { if (r && r.keep) pager.replace(it.id, it); else { sel.delete(it.id); bulk.upd(); pager.reload(); } } };
    const pager = A.pager({ list, foot, unit: '首', empty: () => status === 'recycle' ? '回收站是空的' : '没有符合条件的曲谱',
      load: cur => A.api('/admin/scores' + A.qstr(Object.assign({}, fq, { cursor: cur }))),
      row: it => rowNode(it, ctx),
      onLoad: (j, first) => {
        setPending(banner, j.kind_pending);
        if (first && ownerChip) { const it0 = (j.items || [])[0]; if (it0 && it0.author) ownerChip.querySelector('.adx-oname').textContent = '只看作者：' + it0.author; }
      } });
    ctx.pager = pager;
    const bulk = bulkBar('takedown', sel, pager.items, () => pager.reload());
    A.add(main, [head, filt, ownerChip, banner, bulk.bar, list, foot]);
    pager.reload();
  }

  /* ---------- 页面：曲谱详情 ---------- */
  /* 列表点进来直接用缓存的列表项；直接打开（刷新 / 粘贴地址）先取 /scores/:id（私有要原因）拿到作者，再在该作者的列表里找到这一项（acts 以服务端为准） */
  function locate(id, uid) {
    const scan = (u, cursor, n) => A.api('/admin/scores' + A.qstr({ status: 'all', owner: u, limit: 200, cursor })).then(j => {
      const hit = (j.items || []).find(x => x.id === id);
      if (hit) return hit;
      return j.next && n < 5 ? scan(u, j.next, n + 1) : null;
    });
    if (uid) return scan(uid, '', 0);
    const get = reason => A.api('/admin/scores/' + enc(id) + A.qstr({ reason })).then(j => (j && j.score) || {}, e => {
      if (e.code === 'need_reason' && !reason) return reasonDlg({ id, title: id }).then(r => r ? get(r) : Promise.reject(Object.assign(new Error('需要填写原因才能查看这份私有草稿'), { code: 'need_reason' })));
      throw e;
    });
    return get('').then(s => s.user_id ? scan(s.user_id, '', 0) : null);
  }
  function pageDetail(main, p) {
    const id = p.id, tok = A.tok;
    const back = el('p', { class: 'adx-back' }, [el('a', { href: '#/content/queue', text: '← 审核队列' }), el('a', { href: '#/content/scores', text: '全部曲谱' })]);
    const top = el('div', { class: 'adx-detail', data: { id } }, el('p', { class: 'adx-loading', text: '加载中…' }));
    const diffBox = el('section', { class: 'adx-sec', 'aria-label': '谱面对比' });
    const histBox = el('section', { class: 'adx-sec', 'aria-label': '审核与处置历史' });
    A.add(main, [el('div', { class: 'adx-head' }, el('div', {}, [back])), top, diffBox, histBox]);
    const ctx = { page: 'detail', after: () => refresh(true) };
    function render(it) {
      if (!A.live(tok)) return;
      A.clear(top);
      if (!it) {
        A.add(top, el('p', { class: 'adx-empty', text: '列表里找不到这首谱（可能已被清除，或作者已删除）。' }));
        return;
      }
      CACHE.set(it.id, it);
      const info = [
        ['曲谱 id', it.id], ['作者', null], ['演唱', it.singer || '—'],
        ['谱种', it.kind ? A.pzName(it.kind.pz, it.kind.sub) + (it.kind_ovr ? '（人工覆盖）' : '（按草稿推断）') : '推断中'],
        ['来源', it.src ? A.srcName(it.src) : '推断中'],
        ['上架时间', A.fmt(it.pub_at)], ['更新时间', A.fmt(it.updated_at)], ['提交审核', A.fmt(it.sub_at)],
        ['浏览 / 收藏 / 未处理举报', (+it.views || 0) + ' / ' + (+it.favs || 0) + ' / ' + (+it.reports || 0)],
      ];
      if (it.takedown && it.takedown.by) info.push(['下架', (it.takedown.by === 'platform' ? '平台下架' : '作者下架') + (it.takedown.lock ? ' · 锁定' : '') + (it.takedown.at ? ' · ' + A.fmt(it.takedown.at) : '') + (it.takedown.note ? ' · ' + it.takedown.note : '')]);
      if (it.purge_at) info.push(['回收站', A.fmt(it.purge_at, true) + ' 彻底清除']);
      const dl = el('dl', { class: 'adx-dl' });
      info.forEach(([k, v]) => { A.add(dl, [el('dt', { text: k }), el('dd', {}, k === '作者' ? authorLink(it) : el('span', { text: v }))]); });
      A.add(top, [
        el('div', { class: 'adx-dhead' }, [thumbNode(it), el('div', { class: 'adx-rmain' }, [
          el('h1', { class: 'adx-dtitle', text: titleOf(it) }),
          it.pub_title && it.title && it.pub_title !== it.title ? el('p', { class: 'adx-pubt', text: '上架标题：' + it.pub_title }) : null,
          el('div', { class: 'adx-badges' }, statusBadges(it, 'scores')),
        ].concat(noteLines(it, 'scores')))]),
        actsNode(it, ctx), dl,
      ]);
      renderDiff(it);
    }
    function renderDiff(it) {
      A.clear(diffBox);
      A.add(diffBox, el('h2', { text: '谱面对比' }));
      if (it.view === 'reason') {
        A.add(diffBox, [el('p', { class: 'adx-hint', text: '这是作者的私有草稿，查看谱面信息需要填写原因（会记入审计）。' }),
          btn('diff', '填写原因后查看', () => reasonDlg(it).then(r => r && loadDiff(it, r).then(d => { A.clear(diffBox); A.add(diffBox, [el('h2', { text: '谱面对比' }), diffNode(d)]); }, e => A.toast('对比加载失败：' + errText(e), 'err'))))]);
        return;
      }
      A.add(diffBox, el('p', { class: 'adx-loading', text: '加载中…' }));
      loadDiff(it, '').then(d => { if (!A.live(tok)) return; A.clear(diffBox); A.add(diffBox, [el('h2', { text: '谱面对比' }), diffNode(d)]); },
        e => { if (!A.live(tok)) return; A.clear(diffBox); A.add(diffBox, [el('h2', { text: '谱面对比' }), el('p', { class: 'adx-empty', text: '对比加载失败：' + errText(e) })]); });
    }
    function renderHist() {
      A.clear(histBox);
      A.add(histBox, [el('h2', { text: '审核与处置历史' }), el('p', { class: 'adx-loading', text: '加载中…' })]);
      A.api('/admin/scores/' + enc(id) + '/history').then(h => {
        if (!A.live(tok)) return;
        A.clear(histBox);
        const logs = Array.isArray(h.logs) ? h.logs : [], reps = Array.isArray(h.reports) ? h.reports : [];
        A.add(histBox, el('h2', { text: '审核与处置历史' }));
        A.add(histBox, logs.length ? el('ul', { class: 'adx-hist' }, logs.map(l => el('li', {}, [
          el('span', { class: 'adx-t', text: A.fmt(l.at) }), el('b', { text: l.admin || '管理员' }), el('i', { text: (AD_ACT[l.action] || l.action || '') + (l.via === 'cli' ? '（命令行）' : l.via === 'sys' ? '（系统）' : '') }),
          el('span', { class: 'adx-d', text: l.detail || '' })]))) : el('p', { class: 'adx-empty', text: '还没有审核与处置记录' }));
        A.add(histBox, el('h2', { text: '举报' }));
        A.add(histBox, reps.length ? el('ul', { class: 'adx-hist' }, reps.map(r => el('li', {}, [
          el('span', { class: 'adx-t', text: A.fmt(r.at) }), el('b', { text: RP_CN[r.reason] || r.reason || '' }), el('i', { text: r.status === 'open' ? '待处理' : '已处理' }),
          el('span', { class: 'adx-d', text: r.note || '' })]))) : el('p', { class: 'adx-empty', text: '没有举报' }));
      }, e => { if (!A.live(tok)) return; A.clear(histBox); A.add(histBox, [el('h2', { text: '审核与处置历史' }), el('p', { class: 'adx-empty', text: '历史加载失败：' + errText(e) })]); });
    }
    function refresh(after) {
      const c = CACHE.get(id);
      const uid = c && c.user_id;
      if (c && !after) render(c);
      locate(id, uid).then(it => { if (it || after || !c) render(it); }, e => {
        if (!A.live(tok)) return;
        if (c && !after) return;
        A.clear(top); A.add(top, el('p', { class: 'adx-empty', text: (e.code === 'need_reason' ? '' : '加载失败：') + errText(e) }));
      });
      renderHist();
    }
    refresh(false);
  }

  A.mod({
    nav: [
      { group: 'content', hash: '#/content/queue', text: '审核队列', count: 'queue' },
      { group: 'content', hash: '#/content/scores', text: '全部曲谱' },
    ],
    routes: [['/content/queue', pageQueue], ['/content/scores', pageScores], ['/content/score/:id', pageDetail]],
  });
})();
