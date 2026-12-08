/* 谱友圈 · 平台管理中心 · m-ops.js（运营：公告 / 兑换码）
   平台方案期 1a：方案 docs/plan-2026-12-admin.md §4.5；实现契约 docs/spec-2026-12-admin-1a.md §3.16、§3.17、§4.4.4、§4.4.5。
   · 公告：表单 ＋ 预览（按用户「消息」卡片的样子，全部 textContent）＋ 二次确认；链接先按服务端 siteLinkOk 同规则拦一次（以服务端为准）。
   · 兑换码：表单生成（≤200 / 次）→ 结果框（复制全部、下载 CSV）；列表中段打码（显示层，接口仍是完整码），按已用 / 未用、权益筛选，keyset 加载更多。
     权益下拉默认不列 pack_kaobian（接口仍接受，选「其他」手填）。 */
(function () {
  'use strict';
  const A = window.PYQA, el = A.el;
  /* 与 api/server.js siteLinkOk 同规则：/ 开头且第二个字符不是 / 或 \，或 https://（子域.）puyouquan.com/…；不含空白、控制字符与反斜杠 */
  const SITE_LINK = /^(\/(?![/\\])|https:\/\/([a-z0-9-]+\.)*puyouquan\.com\/)/i;
  function siteLinkOk(link) {
    const s = String(link || '');
    if (!SITE_LINK.test(s) || /[\u0000- \\]/.test(s)) return false;
    if (s.charAt(0) === '/') return true;
    try { const h = new URL(s).hostname.toLowerCase(); return h === 'puyouquan.com' || h.endsWith('.puyouquan.com'); } catch (_) { return false; }
  }
  A.siteLinkOk = siteLinkOk;
  const len = s => [...String(s || '')].length;
  function field(label, input, hint) {
    return el('div', { class: 'adx-f' }, [el('label', { class: 'adx-flabel', for: input.id, text: label }), input, hint ? el('small', { class: 'adx-hint', text: hint }) : null]);
  }

  /* ---------- 公告 ---------- */
  function pageBcast(main) {
    const tok = A.tok;
    const tIn = el('input', { id: 'bc-title', type: 'text', maxlength: 80, autocomplete: 'off', placeholder: '公告标题（必填，1–80 字）' });
    const bIn = el('textarea', { id: 'bc-body', rows: 5, maxlength: 2000, placeholder: '公告正文（可空，最多 2000 字）' });
    const lIn = el('input', { id: 'bc-link', type: 'text', autocomplete: 'off', placeholder: '附带链接（可空，只限站内地址，如 /kecheng.html）' });
    const err = el('p', { class: 'adx-ferr', role: 'alert', hidden: true });
    const pv = el('div', { class: 'adx-bc-preview', hidden: true, 'aria-label': '公告预览' });
    const hist = el('div', { class: 'adx-list', 'aria-label': '已发布公告' });
    const read = () => ({ title: tIn.value.trim(), body: bIn.value.trim(), link: lIn.value.trim() });
    function check(v) {
      if (!v.title) return ['bc-title', '请填写公告标题'];
      if (len(v.title) > 80) return ['bc-title', '公告标题最多 80 个字'];
      if (len(v.body) > 2000) return ['bc-body', '公告正文最多 2000 个字'];
      if (v.link && !siteLinkOk(v.link)) return ['bc-link', '链接只能是站内地址：以 / 开头的站内路径，或 https://…puyouquan.com/ 下的地址'];
      return null;
    }
    function bad(b) { err.textContent = b ? b[1] : ''; err.hidden = !b; if (b) document.getElementById(b[0]).focus(); return !!b; }
    [tIn, bIn, lIn].forEach(x => x.addEventListener('input', () => bad(null)));
    function card(v) {
      return el('div', { class: 'adx-bc-card' }, [
        el('div', { class: 'adx-bc-meta' }, [el('span', { class: 'adx-badge b-off', text: '官方公告' }), el('span', { text: '刚刚' })]),
        el('b', { class: 'adx-bc-t', text: v.title }),
        v.body ? el('p', { class: 'adx-bc-b', text: v.body }) : null,
        v.link ? el('p', { class: 'adx-bc-l' }, [el('span', { text: '链接：' }), el('span', { class: 'adx-bc-url', text: v.link })]) : null,
      ]);
    }
    function preview() {
      const v = read(); if (bad(check(v))) return;
      A.clear(pv); A.add(pv, [el('h2', { text: '预览（用户在「消息」里看到的样子）' }), card(v)]); pv.hidden = false;
    }
    function send() {
      const v = read(); if (bad(check(v))) return;
      A.dlg({
        title: '发布公告',
        body: el('div', {}, [el('p', { text: '将发给全站所有用户，发布后立即可见（可随时撤回）。' }), card(v)]),
        ok: '确认发布',
      }).then(ok => {
        if (!ok) return;
        A.api('/admin/broadcast', { method: 'POST', body: v }).then(() => {
          A.toast('公告已发布', 'ok');
          tIn.value = ''; bIn.value = ''; lIn.value = ''; pv.hidden = true; A.clear(pv);
          loadHist();
        }, e => A.toast('发布失败：' + (e.message || '请稍后再试'), 'err'));
      });
    }
    function loadHist() {
      A.clear(hist); A.add(hist, el('p', { class: 'adx-loading', text: '加载中…' }));
      A.api('/admin/broadcasts').then(j => {
        if (!A.live(tok)) return;
        A.clear(hist);
        const rows = Array.isArray(j.broadcasts) ? j.broadcasts : [];
        if (!rows.length) { A.add(hist, el('p', { class: 'adx-empty', text: '还没有公告' })); return; }
        rows.forEach(x => {
          const ex = [...String(x.body || '')]; const exs = ex.length > 60 ? ex.slice(0, 60).join('') + '…' : ex.join('');
          A.add(hist, el('div', { class: 'adx-row', data: { id: String(x.id) } }, [
            el('div', { class: 'adx-rmain' }, [
              el('div', { class: 'adx-l1' }, el('b', { class: 'adx-title', text: x.title || '' })),
              el('div', { class: 'adx-l2' }, [el('span', { text: A.fmt(x.created_at) }), el('span', { text: (+x.reads || 0) + ' 人已读' })]),
              exs ? el('p', { class: 'adx-note', text: exs }) : null,
              x.link ? el('p', { class: 'adx-note' }, [el('span', { text: '链接：' }), el('span', { class: 'adx-bc-url', text: x.link })]) : null,
            ]),
            el('div', { class: 'adx-racts' }, el('button', { type: 'button', class: 'ad-b no', text: '撤回', data: { bcDel: String(x.id) }, on: { click: () => del(x) } })),
          ]));
        });
      }, e => { if (!A.live(tok)) return; A.clear(hist); A.add(hist, el('p', { class: 'adx-empty', text: '公告加载失败：' + (e.message || '') })); });
    }
    function del(x) {
      A.confirm('撤回公告', el('div', {}, [el('p', { text: '撤回后所有用户的消息列表都不再显示它。' }), el('p', {}, [el('b', { text: x.title || '' })])]), { ok: '撤回', danger: true }).then(ok => {
        if (!ok) return;
        A.api('/admin/broadcasts/' + encodeURIComponent(String(+x.id || 0)), { method: 'DELETE' }).then(() => { A.toast('已撤回', 'ok'); loadHist(); },
          e => A.toast('撤回失败：' + (e.message || ''), 'err'));
      });
    }
    A.add(main, [
      el('div', { class: 'adx-head' }, el('div', {}, [el('h1', { text: '公告' }),
        el('p', { class: 'adx-sub', text: '发给全站所有用户：出现在「个人中心 → 消息」，导航头像亮红点；公告展示 90 天，可随时撤回。' })])),
      el('form', { class: 'adx-card adx-form', 'aria-label': '发布公告', on: { submit: e => { e.preventDefault(); send(); } } }, [
        field('标题', tIn), field('正文', bIn), field('链接', lIn, '只限站内地址；不需要链接就留空。'), err,
        el('div', { class: 'adx-formbtns' }, [
          el('button', { type: 'button', class: 'ad-b', text: '预览', data: { bc: 'preview' }, on: { click: preview } }),
          el('button', { type: 'submit', class: 'ad-b ok', text: '发布…', data: { bc: 'send' } }),
        ]),
      ]),
      pv,
      el('h2', { class: 'adx-h2', text: '已发布公告' }), hist,
    ]);
    loadHist();
  }

  /* ---------- 兑换码 ---------- */
  const KIND_RE = /^[a-z0-9_]{2,32}$/;
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); };
  function pageCodes(main, p, q) {
    const kSel = el('select', { id: 'cd-kind', class: 'ad-sel' }, [el('option', { value: 'vip', text: 'vip（会员）' }), el('option', { value: '', text: '其他（手填）' })]);
    const kIn = el('input', { id: 'cd-kind-other', type: 'text', maxlength: 32, autocomplete: 'off', placeholder: '权益类型（小写字母、数字、下划线）', hidden: true });
    const dIn = el('input', { id: 'cd-days', type: 'text', inputmode: 'numeric', maxlength: 4, value: '30' });
    const nIn = el('input', { id: 'cd-count', type: 'text', inputmode: 'numeric', maxlength: 3, value: '5' });
    const err = el('p', { class: 'adx-ferr', role: 'alert', hidden: true });
    const out = el('div', { class: 'adx-cd-out adx-card', hidden: true, 'aria-label': '生成结果' });
    kSel.addEventListener('change', () => { kIn.hidden = kSel.value !== ''; if (!kIn.hidden) kIn.focus(); });
    [kIn, dIn, nIn].forEach(x => x.addEventListener('input', () => { err.hidden = true; }));
    function read() {
      const kind = (kSel.value || kIn.value).trim(), days = dIn.value.trim(), count = nIn.value.trim();
      if (!KIND_RE.test(kind)) return { e: ['cd-kind-other', '权益类型需为 2–32 位小写字母 / 数字 / 下划线'] };
      if (!/^\d{1,4}$/.test(days) || +days > 3650) return { e: ['cd-days', '天数填 0–3650 的整数（0＝永久）'] };
      if (!/^\d{1,3}$/.test(count) || +count < 1 || +count > 200) return { e: ['cd-count', '数量填 1–200 的整数'] };
      return { kind, days: +days, count: +count };
    }
    function gen() {
      const v = read();
      if (v.e) { err.textContent = v.e[1]; err.hidden = false; const f = document.getElementById(v.e[0]); if (f) { if (f.hidden) kSel.focus(); else f.focus(); } return; }
      A.dlg({ title: '生成兑换码', body: '生成 ' + v.count + ' 个「' + v.kind + '」兑换码（' + (v.days > 0 ? v.days + ' 天' : '永久') + '）？生成后即可兑换，请妥善保管。', ok: '生成' }).then(ok => {
        if (!ok) return;
        A.api('/admin/codes', { method: 'POST', body: { kind: v.kind, days: v.days, count: v.count } }).then(j => {
          const codes = Array.isArray(j.codes) ? j.codes : [];
          A.toast('已生成 ' + codes.length + ' 个兑换码', 'ok');
          showOut(codes, j.kind || v.kind, j.days != null ? j.days : v.days);
          pager.reload();
        }, e => A.toast('生成失败：' + (e.message || ''), 'err'));
      });
    }
    function showOut(codes, kind, days) {
      const ta = el('textarea', { class: 'adx-cd-codes', rows: Math.min(8, Math.max(2, codes.length)), readonly: 'readonly', 'aria-label': '本次生成的兑换码' });
      ta.value = codes.join('\n');
      ta.addEventListener('focus', () => ta.select());
      A.clear(out);
      A.add(out, [
        el('h2', { text: '本次生成 ' + codes.length + ' 个「' + kind + '」（' + (days > 0 ? days + ' 天' : '永久') + '）' }), ta,
        el('div', { class: 'adx-formbtns' }, [
          el('button', { type: 'button', class: 'ad-b', text: '复制全部', data: { cd: 'copyall' }, on: { click: () => A.copy(codes.join('\n')).then(() => A.toast('已复制 ' + codes.length + ' 个兑换码', 'ok'), () => A.toast('复制失败，请在生成结果里全选复制', 'err')) } }),
          el('button', { type: 'button', class: 'ad-b', text: '下载 CSV', data: { cd: 'csv' }, on: { click: () => {
            const rows = [['兑换码', '权益', '天数（0＝永久）', '生成时间']].concat(codes.map(c => [c, kind, days, A.fmt(Math.floor(Date.now() / 1000))]));
            A.download('pyq-codes-' + kind + '-' + stamp() + '.csv', A.csv(rows), 'text/csv;charset=utf-8');   /* 文件名只用 ASCII：部分浏览器对非 ASCII 的 download 名回落成「download」 */
          } } }),
        ]),
        el('p', { class: 'adx-hint', text: '列表里的码只显示中段打码；完整码只在生成结果和「复制」里出现。' }),
      ]);
      out.hidden = false;
    }
    /* 列表 */
    const state = ['unused', 'used'].indexOf(q.state) >= 0 ? q.state : '';
    const fkind = KIND_RE.test(q.kind || '') ? q.kind : '';
    const fSt = el('select', { name: 'state', class: 'ad-sel adx-fsel', 'aria-label': '状态' }, [el('option', { value: '', text: '全部状态' }), el('option', { value: 'unused', text: '未使用' }), el('option', { value: 'used', text: '已使用' })]);
    fSt.value = state;
    const fK = el('input', { type: 'search', name: 'kind', class: 'adx-fq', value: fkind, maxlength: 32, placeholder: '权益（如 vip）', 'aria-label': '权益' });
    const apply = () => {
      const k = fK.value.trim();
      if (k && !KIND_RE.test(k)) { A.toast('权益类型需为 2–32 位小写字母 / 数字 / 下划线', 'err'); fK.focus(); return; }
      A.go(A.hashOf('/ops/codes', { state: fSt.value, kind: k }));
    };
    fSt.addEventListener('change', apply);
    const filt = el('form', { class: 'adx-filters', role: 'search', 'aria-label': '筛选兑换码', on: { submit: e => { e.preventDefault(); apply(); } } },
      [fSt, fK, el('button', { type: 'submit', class: 'ad-b', text: '筛选' })]);
    const list = el('div', { class: 'adx-list', 'aria-label': '兑换码' });
    const foot = el('div', { class: 'adx-foot' });
    const row = c => el('div', { class: 'adx-row adx-cdrow', data: { id: c.id } }, [
      el('div', { class: 'adx-rmain' }, [
        el('div', { class: 'adx-l1' }, [el('b', { class: 'adx-code', text: A.maskCode(c.code), title: '中段已打码；点「复制」取完整码' })]),
        el('div', { class: 'adx-badges' }, [
          el('span', { class: 'adx-badge b-kind', text: c.kind || '' }),
          el('span', { class: 'adx-badge', text: (+c.days > 0 ? (+c.days) + ' 天' : '永久') }),
          c.used_by ? el('span', { class: 'adx-badge b-no', text: '已使用', data: { used: '1' } }) : el('span', { class: 'adx-badge b-ok', text: '未使用', data: { used: '0' } }),
        ]),
        el('div', { class: 'adx-l2' }, [el('span', { text: '生成 ' + A.fmt(c.created_at) }),
          c.used_by ? el('span', { text: '使用 ' + A.fmt(c.used_at) + (c.used_nick ? ' · ' : '') }, c.used_nick ? el('b', { text: c.used_nick }) : null) : null]),
      ]),
      el('div', { class: 'adx-racts' }, el('button', { type: 'button', class: 'ad-b', text: '复制', data: { copy: '1' },
        on: { click: () => A.copy(c.code).then(() => A.toast('已复制兑换码', 'ok'), () => A.toast('复制失败', 'err')) } })),
    ]);
    /* 审核修 F10：带了筛选还没有结果时不说「还没有兑换码」（方案 §3 的空态只用于不带筛选） */
    const pager = A.pager({ list, foot, unit: '个', empty: state || fkind ? '没有符合条件的兑换码' : '还没有兑换码',
      load: cur => A.api('/admin/codes' + A.qstr({ state, kind: fkind, cursor: cur })).then(j => ({
        items: (Array.isArray(j.codes) ? j.codes : []).map(c => Object.assign({}, c, { id: String(c.code) })), next: j.next || null })),
      row });
    A.add(main, [
      el('div', { class: 'adx-head' }, el('div', {}, [el('h1', { text: '兑换码' }),
        el('p', { class: 'adx-sub', text: '一次最多生成 200 个；用户在「个人中心 → 兑换码」兑换。' })])),
      el('form', { class: 'adx-card adx-form adx-cdform', 'aria-label': '生成兑换码', on: { submit: e => { e.preventDefault(); gen(); } } }, [
        el('div', { class: 'adx-frow' }, [field('权益', kSel), field('其他权益', kIn), field('天数（0＝永久）', dIn), field('数量（1–200）', nIn)]),
        err,
        el('div', { class: 'adx-formbtns' }, el('button', { type: 'submit', id: 'cd-gen', class: 'ad-b ok', text: '生成…' })),
      ]),
      out,
      el('h2', { class: 'adx-h2', text: '兑换码列表' }), filt, list, foot,
    ]);
    /* 「其他权益」的标签跟着输入框显隐 */
    const kWrap = kIn.parentNode; kWrap.hidden = true;
    kSel.addEventListener('change', () => { kWrap.hidden = kSel.value !== ''; });
    pager.reload();
  }

  A.mod({
    nav: [
      { group: 'ops', hash: '#/ops/bcast', text: '公告' },
      { group: 'ops', hash: '#/ops/codes', text: '兑换码' },
    ],
    routes: [['/ops/bcast', pageBcast], ['/ops/codes', pageCodes]],
  });
})();
