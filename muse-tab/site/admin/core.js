/* 谱友圈 · 平台管理中心（新后台 /admin/）· core.js
   平台方案期 1a（docs/plan-2026-12-admin.md §2.3；实现契约 docs/spec-2026-12-admin-1a.md §4.2）。
   window.PYQA：接口、转义、DOM 构造、hash 路由、弹窗、分页器、CSV、格式化、门卫、启动。各模块（m-content.js、m-ops.js）用 PYQA.mod() 注册导航项与路由。
   强制 CSP（script-src 'self'; style-src 'self'）下的写法约定：
     · 接口给的文本一律经 textContent 进 DOM（PYQA.el 的 text），不拼 HTML；不得不拼的地方每个值过 PYQA.esc（含单引号）；
     · 不设 style 属性字符串、不写内联事件处理器、不用 eval / Function 构造 / 字符串定时器；动态尺寸只用 CSSOM；
     · 全站不调浏览器原生 prompt / confirm / alert：一律 PYQA.dlg（测试把三者换成抛错的桩）。 */
(function () {
  'use strict';
  const A = window.PYQA = {};
  const $ = (s, r) => (r || document).querySelector(s);

  /* 明暗：与官网、编辑器同一个本机键（只读，不写） */
  try { const t = localStorage.getItem('musetab-theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch (_) { /* 无本机存储 */ }

  /* ---------- 转义与 DOM ---------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  A.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);

  const BOOL = { hidden: 1, disabled: 1, checked: 1, selected: 1, multiple: 1, required: 1, readOnly: 1 };
  /* el(tag, attrs, children)：attrs.text＝textContent；attrs.on＝{事件:处理函数}；attrs.data＝dataset；
     on 开头的属性名、style、srcdoc 一律拒绝（CSP 下内联处理器与样式属性会失效，也是注入面）；href / src 拒绝 javascript: */
  A.el = function (tag, attrs, kids) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'text') n.textContent = String(v);
        else if (k === 'class') n.className = String(v);
        else if (k === 'on') { for (const ev of Object.keys(v)) n.addEventListener(ev, v[ev]); }
        else if (k === 'data') { for (const dk of Object.keys(v)) if (v[dk] != null) n.dataset[dk] = String(v[dk]); }
        else if (BOOL[k]) n[k] = !!v;
        else if (k === 'value') n.value = String(v);
        else if (/^on/i.test(k) || /^(style|srcdoc)$/i.test(k)) throw new Error('PYQA.el 不允许属性 ' + k);
        else {
          if (/^(href|src|action|formaction)$/i.test(k) && /^\s*(javascript|vbscript|data):/i.test(String(v)) && !(k === 'src' && /^data:image\//i.test(String(v)))) throw new Error('PYQA.el 不允许的地址');
          n.setAttribute(k, v === true ? '' : String(v));
        }
      }
    }
    A.add(n, kids);
    return n;
  };
  A.add = function (n, kids) {
    if (kids == null || kids === false) return n;
    if (Array.isArray(kids)) { kids.forEach(k => A.add(n, k)); return n; }
    n.appendChild(kids instanceof Node ? kids : document.createTextNode(String(kids)));
    return n;
  };
  A.clear = function (n) { while (n && n.firstChild) n.removeChild(n.firstChild); return n; };
  A.$ = $;

  /* ---------- 接口 ---------- */
  /* fetch('/api'+path)：非 GET 一律带 Content-Type: application/json 与请求体（无体发 {}：期 0 的 Content-Type 闸要求）；
     每个请求都带 X-PYQ-Admin: 1（审核修 SEC-4：服务端对会写审计的 GET——带原因查看私有草稿——认它或 Sec-Fetch-Site: same-origin；
     自定义头跨站导航带不上、跨源 fetch 要预检，旧浏览器也伪造不了）；非 2xx 抛 Error（带 .status .code .data）；401 → 门卫「请先登录」 */
  A.api = function (path, o) {
    o = o || {};
    const m = String(o.method || 'GET').toUpperCase(), w = m !== 'GET';
    const init = { method: m, credentials: 'include', headers: { 'X-PYQ-Admin': '1' } };
    if (w) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.body || {}); }
    return fetch('/api' + path, init).catch(() => {
      const e = new Error('网络连接失败，请检查网络后重试'); e.status = 0; e.code = 'network'; e.data = {}; throw e;
    }).then(r => r.json().catch(() => ({})).then(j => {
      if (!r.ok) {
        const e = new Error((j && typeof j.error === 'string' && j.error) || ('请求失败（' + r.status + '）'));
        e.status = r.status; e.code = (j && typeof j.code === 'string') ? j.code : ''; e.data = j || {};
        if (r.status === 401 && !o.noGate) A.gate('login');
        throw e;
      }
      return j || {};
    }));
  };
  /* 查询串：空值不带 */
  A.qstr = function (o) {
    const sp = new URLSearchParams();
    Object.keys(o || {}).forEach(k => { const v = o[k]; if (v != null && v !== '') sp.set(k, String(v)); });
    const s = sp.toString();
    return s ? '?' + s : '';
  };

  /* ---------- 格式化 ---------- */
  const p2 = n => String(n).padStart(2, '0');
  A.fmt = function (t, dateOnly) {
    if (!t) return '—';
    const d = new Date(t * 1000);
    const s = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
    return dateOnly ? s : s + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  };
  A.ago = function (sec) {
    sec = Math.max(0, Math.floor(+sec || 0));
    if (sec < 60) return '刚提交';
    if (sec < 3600) return '已等 ' + Math.floor(sec / 60) + ' 分钟';
    if (sec < 172800) return '已等 ' + Math.floor(sec / 3600) + ' 小时';
    return '已等 ' + Math.floor(sec / 86400) + ' 天';
  };
  /* 谱种显示名：读 /api/admin/meta 的 pz 表（不在前端硬编码谱种表） */
  A.pzName = function (pz, sub) {
    if (!pz) return '';
    const p = ((A.meta && A.meta.pz) || []).find(x => x.id === pz);
    if (!p) return String(pz) + (sub ? ' › ' + sub : '');
    if (!sub) return p.name;
    const s = (p.subs || []).find(x => x.id === sub);
    return p.name + ' › ' + (s ? s.name : sub);
  };
  A.srcName = k => (k && A.meta && A.meta.src && A.meta.src[k]) || (k || '');
  /* 兑换码中段打码（显示层；接口仍给完整码，旧页依赖它）：PYQ-ABCD-••••-WXYZ */
  A.maskCode = function (code) {
    const s = String(code == null ? '' : code), parts = s.split('-');
    if (parts.length >= 4) { parts[parts.length - 2] = '••••'; return parts.join('-'); }
    if (s.length <= 4) return s;
    const k = Math.max(1, Math.floor(s.length / 3));
    return s.slice(0, k) + '•'.repeat(s.length - 2 * k) + s.slice(s.length - k);
  };

  /* ---------- CSV 与下载 ---------- */
  /* BOM ＋ CRLF；以 = + - @（含全角＝＋－＠）开头、或前面先有空白（空格 / 全角空格 / 制表 / 回车 / 换行）再接这些的单元格前置单引号
     （防表格软件当公式执行；审核修 SEC-5：表格软件会忽略前导空白再判公式）；以制表 / 回车开头的照旧也前置；含逗号、引号、换行的加双引号并转义 */
  A.csv = function (rows) {
    const cell = v => {
      let s = v == null ? '' : String(v);
      if (/^[\t\r]|^[\s\u3000]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(s)) s = "'" + s;
      if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    return '\uFEFF' + (rows || []).map(r => (r || []).map(cell).join(',')).join('\r\n') + '\r\n';
  };
  A.download = function (name, text, mime) {
    const b = new Blob([text], { type: mime || 'text/csv;charset=utf-8' });
    const u = URL.createObjectURL(b), a = A.el('a', { href: u, download: name, hidden: true });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  };
  /* 复制到剪贴板：优先 Clipboard API，不行退到隐藏文本框 + execCommand */
  A.copy = function (text) {
    const fallback = () => new Promise((res, rej) => {
      const ta = A.el('textarea', { class: 'adx-offscreen', readonly: 'readonly', 'aria-hidden': 'true' });
      ta.value = String(text); document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      ta.remove(); ok ? res() : rej(new Error('复制失败'));
    });
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(String(text)).catch(fallback); } catch (_) { /* 落到兜底 */ }
    return fallback();
  };

  /* ---------- 提示条（顶部，role=status） ---------- */
  let toastT = 0;
  A.toast = function (msg, kind, ms) {
    const t = $('#adx-toast'); if (!t) return;
    A.clear(t); A.add(t, msg);
    t.className = 'adx-toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.className = 'adx-toast'; }, ms || (kind === 'err' ? 8000 : 4500));
  };

  /* ---------- 弹窗（替代 prompt / confirm / alert） ----------
     dlg({title, body, fields, ok, cancel, danger, onOk}) → Promise（确定＝各字段值的对象，取消 / Esc / 点遮罩＝null）。
     fields：{name, type:'text'|'textarea'|'select'|'checkbox'|'number'|'chips', label, value, placeholder, required, min, max（字数，去首尾空白后计）,
              minv, maxv（number）, options:[{v,t,g?}], items（chips 的模板）, target（chips 填入的字段）, hint, rows, maxlength, onchange(值, 弹窗句柄)}
     onOk(值)：在点「确定」的同一个用户手势里同步调用（要开新窗口的用它，免得被弹窗拦截）；返回 false＝不关。 */
  const DLGS = [];
  A.dlg = function (o) {
    o = o || {};
    return new Promise(resolve => {
      const prev = document.activeElement;
      const uid = 'adx-d' + Math.random().toString(36).slice(2, 8);
      const F = {};
      const err = A.el('p', { class: 'adx-dlg-err', role: 'alert', hidden: true });
      const box = A.el('div', { class: 'adx-dlg' + (o.danger ? ' danger' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': uid + '-t' });
      const mask = A.el('div', { class: 'adx-mask' }, box);
      A.add(box, A.el('h3', { id: uid + '-t', text: o.title || '' }));
      if (o.body != null) A.add(box, (o.body instanceof Node) ? A.el('div', { class: 'adx-dlg-body' }, o.body) : A.el('p', { class: 'adx-dlg-body', text: String(o.body) }));
      const api = {
        get: n => F[n] ? val(F[n]) : undefined,
        set: (n, v) => { const f = F[n]; if (!f) return; if (f.def.type === 'checkbox') f.input.checked = !!v; else f.input.value = v == null ? '' : String(v); },
        options: (n, opts) => { const f = F[n]; if (f && f.def.type === 'select') fillSelect(f.input, opts); },
        show: (n, on) => { const f = F[n]; if (f) f.wrap.hidden = !on; },
        error: m => showErr(m),
      };
      (o.fields || []).forEach((def, i) => {
        const id = uid + '-' + i;
        const wrap = A.el('div', { class: 'adx-f adx-f-' + (def.type || 'text'), data: { f: def.name || '' } });
        let input = null;
        if (def.type === 'chips') {
          const row = A.el('div', { class: 'adx-chips', role: 'group', 'aria-label': def.label || '常用' });
          (def.items || []).forEach(t => {
            A.add(row, A.el('button', { type: 'button', class: 'fchip adx-chip', text: t, data: { tpl: '' }, on: { click: () => {
              const tg = F[def.target]; if (tg) { tg.input.value = t; tg.input.focus(); hideErr(); }
            } } }));
          });
          if (def.label) A.add(wrap, A.el('span', { class: 'adx-flabel', text: def.label }));
          A.add(wrap, row);
        } else if (def.type === 'checkbox') {
          input = A.el('input', { type: 'checkbox', id, name: def.name, checked: !!def.value });
          A.add(wrap, A.el('label', { class: 'adx-check', for: id }, [input, A.el('span', { text: def.label || '' })]));
        } else {
          if (def.label) A.add(wrap, A.el('label', { class: 'adx-flabel', for: id, text: def.label + (def.required ? '（必填）' : '') }));
          if (def.type === 'textarea') input = A.el('textarea', { id, name: def.name, rows: def.rows || 3, placeholder: def.placeholder || null, maxlength: def.maxlength || def.max || null });
          else if (def.type === 'select') { input = A.el('select', { id, name: def.name }); fillSelect(input, def.options || []); }
          else input = A.el('input', { id, name: def.name, type: 'text', inputmode: def.type === 'number' ? 'numeric' : null, placeholder: def.placeholder || null, maxlength: def.maxlength || def.max || null, autocomplete: 'off' });
          if (def.value != null) input.value = String(def.value);
          A.add(wrap, input);
        }
        if (def.hint) A.add(wrap, A.el('small', { class: 'adx-hint', text: def.hint }));
        if (def.hidden) wrap.hidden = true;
        A.add(box, wrap);
        if (def.name) F[def.name] = { def, input, wrap };
        if (input && def.onchange) input.addEventListener('change', () => def.onchange(val(F[def.name]), api));
        if (input) input.addEventListener('input', hideErr);
      });
      A.add(box, err);
      const okB = A.el('button', { type: 'button', class: 'ad-b ok' + (o.danger ? ' danger' : ''), text: o.ok || '确定', data: { dlg: 'ok' } });
      const cancelB = o.cancel === false ? null : A.el('button', { type: 'button', class: 'ad-b', text: o.cancel || '取消', data: { dlg: 'cancel' } });
      A.add(box, A.el('div', { class: 'adx-dlg-btns' }, [cancelB, okB]));
      function val(f) {
        if (!f || !f.input) return undefined;
        if (f.def.type === 'checkbox') return !!f.input.checked;
        return f.def.type === 'select' ? f.input.value : String(f.input.value || '').trim();
      }
      function fillSelect(sel, opts) {
        const cur = sel.value; A.clear(sel);
        let grp = null, gname = null;
        opts.forEach(op => {
          const opt = A.el('option', { value: op.v, text: op.t, disabled: !!op.disabled });
          if (op.g) { if (op.g !== gname) { gname = op.g; grp = A.el('optgroup', { label: op.g }); sel.appendChild(grp); } grp.appendChild(opt); }
          else { gname = null; sel.appendChild(opt); }
        });
        if (opts.some(op => op.v === cur)) sel.value = cur;
      }
      function showErr(m) { err.textContent = m; err.hidden = false; }
      function hideErr() { err.hidden = true; err.textContent = ''; }
      function validate(v) {
        for (const def of (o.fields || [])) {
          if (!def.name || def.type === 'chips' || def.type === 'checkbox') continue;
          const f = F[def.name]; if (!f || f.wrap.hidden) continue;
          const x = v[def.name], lb = def.label || '内容', n = [...String(x || '')].length;
          if (def.required && !x) return [def.name, '请填写' + lb];
          if (x && def.min && n < def.min) return [def.name, lb + '至少 ' + def.min + ' 个字'];
          if (x && def.max && n > def.max) return [def.name, lb + '最多 ' + def.max + ' 个字'];
          if (def.type === 'number' && (x || def.required)) {
            if (!/^\d+$/.test(x)) return [def.name, lb + '请填整数'];
            if (def.minv != null && +x < def.minv) return [def.name, lb + '不能小于 ' + def.minv];
            if (def.maxv != null && +x > def.maxv) return [def.name, lb + '不能大于 ' + def.maxv];
          }
          if (def.check) { const m = def.check(x, v); if (m) return [def.name, m]; }
        }
        return null;
      }
      function close(v) {
        const i = DLGS.indexOf(me); if (i >= 0) DLGS.splice(i, 1);
        document.removeEventListener('keydown', onKey, true);
        mask.remove();
        try { if (prev && prev.focus && document.contains(prev)) prev.focus(); } catch (_) { /* 焦点还原失败不要紧 */ }
        resolve(v);
      }
      function onKey(e) {
        if (DLGS[DLGS.length - 1] !== me) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); return; }
        if (e.key !== 'Tab') return;
        const fs = [...box.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
        if (!fs.length) return;
        const first = fs[0], last = fs[fs.length - 1];
        if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
      }
      const me = { close };
      okB.addEventListener('click', () => {
        const v = {};
        Object.keys(F).forEach(n => { if (F[n].input) v[n] = val(F[n]); });
        const bad = validate(v);
        if (bad) { showErr(bad[1]); const f = F[bad[0]]; if (f && f.input) f.input.focus(); return; }
        if (o.onOk && o.onOk(v) === false) return;
        close(v);
      });
      if (cancelB) cancelB.addEventListener('click', () => close(null));
      mask.addEventListener('mousedown', e => { if (e.target === mask) close(null); });
      document.addEventListener('keydown', onKey, true);
      DLGS.push(me);
      document.body.appendChild(mask);
      const firstIn = box.querySelector('input:not([type=checkbox]),textarea,select');
      (firstIn || okB).focus();
    });
  };
  A.confirm = (title, body, o) => A.dlg(Object.assign({ title, body }, o || {})).then(v => !!v);

  /* ---------- hash 路由 ---------- */
  const ROUTES = [], NAVITEMS = [];
  A.tok = 0;
  A.route = function (pattern, render) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/[.]/g, '\\.').replace(/:(\w+)/g, (m, k) => { keys.push(k); return '([^/?#]+)'; }) + '$');
    ROUTES.push({ re, keys, render });
  };
  A.parseHash = function () {
    const h = location.hash.replace(/^#/, ''), i = h.indexOf('?');
    const path = i < 0 ? h : h.slice(0, i), qs = {};
    if (i >= 0) new URLSearchParams(h.slice(i + 1)).forEach((v, k) => { qs[k] = v; });
    return { path, qs };
  };
  A.qs = () => A.parseHash().qs;
  A.hashOf = (path, q) => '#' + path + A.qstr(q);
  A.go = function (hash, replace) {
    if (replace) location.replace(hash);
    else if (location.hash === hash) dispatch();
    else location.hash = hash;
  };
  A.live = tok => tok === A.tok;
  function dispatch() {
    const { path, qs } = A.parseHash();
    if (!path || path === '/') { A.go('#/content/queue', true); return; }
    A.tok++;
    navOpen(false);
    markNav(path);
    const main = $('#adx-main'); A.clear(main);
    for (const r of ROUTES) {
      const m = r.re.exec(path); if (!m) continue;
      const params = {};
      try { r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); } catch (_) { break; }
      try { r.render(main, params, qs, A.tok); }
      catch (e) { console.error(e); A.clear(main); A.add(main, A.el('p', { class: 'adx-empty', text: '页面出错：' + (e && e.message || e) })); }
      return;
    }
    A.add(main, A.el('div', { class: 'adx-empty adx-404' }, [
      A.el('h1', { text: '页面不存在' }),
      A.el('p', {}, A.el('a', { class: 'ad-b', href: '#/content/queue', text: '返回审核队列' })),
    ]));
  }
  A.refresh = () => dispatch();

  /* ---------- 分页器（keyset「加载更多」） ----------
     pager({list, foot, load(cursor) → Promise<{items, next}>, row(item) → Node, empty, unit, onLoad(j, first)})：
     保存 next、追加行、按 id 去重、显示「已显示 N 首」；路由换了就丢弃迟到的响应 */
  A.pager = function (o) {
    const st = { items: [], ids: new Set(), next: null, busy: false, tok: A.tok, err: null };
    const live = () => st.tok === A.tok;
    function foot() {
      A.clear(o.foot);
      if (st.err) {
        A.add(o.foot, [A.el('span', { class: 'adx-ferr', text: st.err }), A.el('button', { type: 'button', class: 'ad-b', text: '重试', on: { click: () => (st.items.length ? more() : reload()) } })]);
        return;
      }
      if (!st.items.length) return;
      if (st.next) A.add(o.foot, A.el('button', { type: 'button', class: 'ad-b adx-more', text: st.busy ? '加载中…' : '加载更多', disabled: st.busy, on: { click: () => more() } }));
      A.add(o.foot, A.el('small', { class: 'adx-count', text: '已显示 ' + st.items.length + ' ' + (o.unit || '条') }));
    }
    function emptyNode() { const e = typeof o.empty === 'function' ? o.empty() : o.empty; return A.el('p', { class: 'adx-empty', text: e || '没有数据' }); }
    function load(cursor, first) {
      st.busy = true; st.err = null; foot();
      if (first) { A.clear(o.list); A.add(o.list, A.el('p', { class: 'adx-loading', text: '加载中…' })); }
      return o.load(cursor).then(j => {
        if (!live()) return;
        st.busy = false;
        if (first) A.clear(o.list);
        const items = (j && Array.isArray(j.items)) ? j.items : [];
        items.forEach(it => {
          if (!it || st.ids.has(it.id)) return;
          st.ids.add(it.id); st.items.push(it);
          o.list.appendChild(o.row(it));
        });
        st.next = (j && j.next) || null;
        if (!st.items.length) A.add(o.list, emptyNode());
        foot();
        if (o.onLoad) o.onLoad(j || {}, first);
      }, e => {
        if (!live()) return;
        st.busy = false;
        if (first) A.clear(o.list);
        st.err = '列表加载失败：' + (e && e.message || '请稍后重试');
        foot();
        if (o.onError) o.onError(e, first);
      });
    }
    function more() { if (st.busy || !st.next) return Promise.resolve(); return load(st.next, false); }
    function reload() { st.items = []; st.ids = new Set(); st.next = null; st.tok = A.tok; return load(null, true); }
    function remove(id) {
      const i = st.items.findIndex(x => x.id === id);
      if (i >= 0) st.items.splice(i, 1);
      [...o.list.children].forEach(n => { if (n.dataset && n.dataset.id === id) n.remove(); });
      if (!st.items.length && !st.next) { A.clear(o.list); A.add(o.list, emptyNode()); }
      foot();
      return i;
    }
    function replace(id, item) {
      const i = st.items.findIndex(x => x.id === id); if (i < 0) return;
      st.items[i] = item;
      [...o.list.children].forEach(n => { if (n.dataset && n.dataset.id === id) n.replaceWith(o.row(item)); });
    }
    return { st, reload, more, remove, replace, items: () => st.items };
  };

  /* ---------- 模块与导航 ---------- */
  /* 导航只放有地方可去的项（契约 §1.2）：新页 4 个；概览 / 举报 / 用户 / 审计与系统 指回旧版后台，课程指 kcadmin.html（原样）；1b 以后的模块不出现。
     旧页链接同标签页打开（同一会话、同一 www 域） */
  const GROUPS = [
    { key: 'overview', name: '概览', legacy: [{ href: '../admin.html', text: '概览', old: true }] },
    { key: 'content', name: '内容', legacy: [{ href: '../admin.html', text: '举报', old: true }] },
    { key: 'users', name: '用户', legacy: [{ href: '../admin.html', text: '用户', old: true }] },
    { key: 'ops', name: '运营', legacy: [{ href: '../kcadmin.html', text: '课程', old: false }] },
    { key: 'sys', name: '系统', legacy: [{ href: '../admin.html', text: '审计与系统', old: true }] },
  ];
  A.mod = function (def) {
    (def.nav || []).forEach(n => NAVITEMS.push(n));
    (def.routes || []).forEach(r => A.route(r[0], r[1]));
  };
  function buildNav() {
    const nav = $('#adx-nav'); A.clear(nav);
    GROUPS.forEach(g => {
      const items = NAVITEMS.filter(n => n.group === g.key);
      const ul = A.el('ul', { class: 'adx-navlist' });
      items.forEach(n => {
        const badge = n.count ? A.el('span', { class: 'adx-navcnt', data: { count: n.count }, hidden: true }) : null;
        A.add(ul, A.el('li', {}, A.el('a', { href: n.hash, class: 'adx-navitem', data: { nav: n.hash.replace(/^#\//, '') } }, [A.el('span', { text: n.text }), badge])));
      });
      g.legacy.forEach(l => {
        A.add(ul, A.el('li', {}, A.el('a', { href: l.href, class: 'adx-navitem adx-navold', data: { legacy: l.old ? 'old' : 'page' } },
          [A.el('span', { text: l.text }), l.old ? A.el('i', { class: 'adx-oldtag', text: '旧版后台' }) : null])));
      });
      A.add(nav, A.el('div', { class: 'adx-navgrp' }, [A.el('h2', { class: 'adx-navh', text: g.name }), ul]));
    });
    counts();
  }
  function counts() {
    const c = (A.meta && A.meta.counts) || {};
    document.querySelectorAll('.adx-navcnt').forEach(b => {
      const n = +c[b.dataset.count] || 0;
      b.textContent = n > 99 ? '99+' : String(n); b.hidden = !n;
    });
  }
  function markNav(path) {
    document.querySelectorAll('#adx-nav a[data-nav]').forEach(a => {
      const p = '/' + a.dataset.nav, on = path === p || (p === '/content/scores' && /^\/content\/score\//.test(path));
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  /* 重新取 meta（计数徽标、模板）：处理完一批后调用；失败静默 */
  let metaT = 0;
  A.refreshMeta = function () {
    clearTimeout(metaT);
    metaT = setTimeout(() => { A.api('/admin/meta').then(m => { A.meta = m; counts(); }, () => {}); }, 300);
  };
  A.setCounts = function (c) { if (A.meta) { A.meta.counts = Object.assign({}, A.meta.counts || {}, c); counts(); } };
  function navOpen(on) {
    document.body.classList.toggle('adx-navopen', !!on);
    const b = $('#adx-menu'); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  /* ---------- 门卫与启动 ---------- */
  A.gate = function (kind, msg) {
    const app = $('#adx-app'), g = $('#adx-gate');
    if (app) app.hidden = true;
    if (g) g.hidden = false;
    const m = $('#adx-gate-msg');
    if (m) m.textContent = msg || (kind === 'login' ? '请先登录后再访问平台管理。' : kind === 'role' ? '此页面仅平台管理员可用。' : '后台暂时无法加载，请稍后刷新重试。');
    const go = $('#adx-gate-go'); if (go) go.hidden = kind !== 'login';
    document.body.dataset.gate = kind;
  };
  function start() {
    $('#adx-gate').hidden = true;
    $('#adx-app').hidden = false;
    document.body.dataset.gate = 'ok';
    const me = $('#adx-me'); if (me) me.textContent = (A.user && A.user.nickname) || '管理员';
    buildNav();
    $('#adx-menu').addEventListener('click', () => navOpen(!document.body.classList.contains('adx-navopen')));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('adx-navopen') && !DLGS.length) navOpen(false); });
    window.addEventListener('hashchange', dispatch);
    dispatch();
  }
  function boot() {
    A.api('/me', { noGate: true }).then(j => {
      const u = (j && j.user) || {};
      if (u.role !== 'admin') { A.gate('role'); return; }
      A.user = u;
      return A.api('/admin/meta').then(m => { A.meta = m || {}; start(); },
        e => A.gate(e.status === 401 ? 'login' : 'err', e.status === 401 ? '' : '后台暂时无法加载：' + e.message));
    }, e => {
      if (e.status === 401) A.gate('login');
      else A.gate('err', '无法确认登录状态：' + e.message);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
