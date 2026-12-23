/* mobile.js —— 手机端：底部导航（编辑 / 预览 / 样式 / 工具）、表单式逐栏编辑、预览自动缩放到屏幕宽度。
 * 只在窄屏（≤768px）生效，桌面端不受影响。依赖 window.App（app.js 暴露）。 */
(function () {
  'use strict';
  const A = window.App;
  if (!A) return;
  const { C, $, $$ } = A;
  const mq = window.matchMedia('screen and (max-width:768px)');
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let view = 'edit', zoomed = false, dirty = false, printing = false;
  const openSecs = new Set();
  let inited = false;

  /* ---------- 骨架：底部导航、编辑区、预览浮层、操作区 ---------- */
  const nav = h('nav'); nav.id = 'm-nav';
  [['edit', '✎', '编辑'], ['preview', '◫', '预览'], ['style', '◐', '样式'], ['tools', '☰', '工具']].forEach(([k, ic, t]) => {
    const b = h('button'); b.type = 'button'; b.dataset.v = k; b.innerHTML = `<i>${ic}</i><span>${t}</span>`;
    b.onclick = () => setView(k); nav.appendChild(b);
  });
  const edit = h('main'); edit.id = 'm-edit';
  const float = h('div'); float.id = 'm-float';
  const pill = h('span', 'pill'), zbtn = h('button', 'zbtn', '放大'); zbtn.type = 'button';
  zbtn.onclick = () => { zoomed = !zoomed; fit(); };
  float.append(pill, zbtn);
  const app = $('#app');
  app.insertBefore(edit, $('#left'));
  document.body.append(nav);
  $('#stage').appendChild(float);

  /* ---------- 视图切换 ---------- */
  function flush() {
    if (dirty) { A.render(); dirty = false; }
    A.saveNow();
  }
  function setView(v) {
    if (v === view && inited) return;
    if (view === 'edit') flush();
    view = v; inited = true;
    document.body.classList.remove('mv-edit', 'mv-preview', 'mv-style', 'mv-tools');
    document.body.classList.add('mv-' + v);
    $$('#m-nav button').forEach(b => b.classList.toggle('active', b.dataset.v === v));
    if (v === 'edit') { build(); }
    if (v === 'style') { const b = $('#nav button[data-tab=style]'); b && b.click(); }
    if (v === 'tools') { const cur = $('#nav button.active'); if (!cur || cur.dataset.tab === 'style') { const b = $('#nav button[data-tab=import]'); b && b.click(); } }
    $('#left').scrollTop = 0;
    zoomed = false; fit(); A.scheduleMeasure();
    window.scrollTo(0, 0);
  }

  /* ---------- 预览缩放：把 A4 整页缩到屏幕宽度 ---------- */
  function fit() {
    const wrap = $('#page-wrap'), page = $('#page'), stage = $('#stage');
    if (printing || !mq.matches) { wrap.style.transform = wrap.style.margin = ''; return; }
    const pw = page.offsetWidth, sw = stage.clientWidth || window.innerWidth;
    const k = zoomed ? 1 : Math.min(1, (sw - 16) / pw);
    wrap.style.transformOrigin = '0 0';
    wrap.style.transform = `scale(${k})`;
    wrap.style.margin = `0 0 ${-(page.offsetHeight * (1 - k))}px ${Math.max(8, (sw - pw * k) / 2)}px`;
    zbtn.textContent = zoomed ? '适应宽度' : '放大';
    const st = $('#status'); pill.textContent = st ? st.textContent : ''; pill.classList.toggle('warn', !!(st && st.classList.contains('warn')));
  }
  window.addEventListener('resize', fit);
  A.onLayout(fit);

  /* ---------- 表单式编辑 ---------- */
  const secOf = id => A.model.sections.find(s => s.id === id);
  const itemOf = (sid, iid) => { const s = secOf(sid); return s && s.items.find(i => i.id === iid); };
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; };

  // 文本框里显示 Markdown（**加粗**、[文字](网址)），改过才写回，没改的字段保留原有格式
  function field(label, get, set, ph) {
    const wrap = h(label ? 'label' : 'div', 'm-field');
    if (label) wrap.appendChild(h('span', null, label));
    const ta = h('textarea'); ta.rows = 1; ta.placeholder = ph || ''; ta.enterKeyHint = 'done'; ta.spellcheck = false;
    const init = C.htmlToMd(get() || '');
    ta.value = init;
    let changed = false;
    ta.addEventListener('input', () => {
      if (/\n/.test(ta.value)) ta.value = ta.value.replace(/\s*\n\s*/g, ' ');
      if (ta.value !== init) changed = true;
      if (changed) set(C.mdToHtml(ta.value));
      dirty = true; A.typed(); grow(ta);
      if (ta.__onInput) ta.__onInput(ta.value);
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ta.blur(); } });
    wrap.appendChild(ta); wrap.ta = ta;
    return wrap;
  }
  function btn(text, fn, cls) { const b = h('button', 'mb' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.onclick = e => { e.stopPropagation(); fn(); }; return b; }
  function structural(fn, focusSel) { fn(); A.commit(); dirty = false; build(focusSel); }
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };

  function bulletRows(arr, owner) {
    const box = h('div', 'm-bullets');
    arr.forEach((_, i) => {
      const row = h('div', 'm-brow');
      const f = field(null, () => arr[i], v => { arr[i] = v; }, '要点');
      f.classList.add('grow');
      const ctl = h('div', 'm-bctl');
      ctl.append(
        btn('↑', () => structural(() => { move(arr, i, -1); })),
        btn('↓', () => structural(() => { move(arr, i, 1); })),
        btn('×', () => structural(() => { arr.splice(i, 1); }), 'del')
      );
      row.append(f, ctl); box.appendChild(row);
    });
    return box;
  }

  function build(focusSel) {
    const m = A.model;
    const keepScroll = edit.scrollTop;
    edit.innerHTML = '';
    // 基本信息
    const basic = h('section', 'm-card');
    basic.appendChild(h('div', 'm-card-t', '基本信息'));
    basic.appendChild(field('姓名', () => m.name, v => { A.model.name = v; }, '姓名'));
    for (let i = 0; i < Math.max(2, m.contact.length); i++) {
      const ph = i === 0 ? '求职意向 / 一句话定位（如：产品经理 ｜ 3 年经验）' : '城市 ｜ 电话 ｜ 邮箱';
      basic.appendChild(field(i === 0 ? '求职意向' : (i === 1 ? '联系方式' : '联系方式 ' + i), () => A.model.contact[i] || '', v => { A.model.contact[i] = v; }, ph));
    }
    basic.appendChild(h('p', 'hint', '小技巧：文字两边加两个星号表示加粗，如 **提升 12%**；链接写成 [文字](网址)。'));
    edit.appendChild(basic);
    if (!openSecs.size && m.sections[0]) openSecs.add(m.sections[0].id);

    m.sections.forEach((sec, si) => {
      const card = h('section', 'm-card'); card.dataset.id = sec.id;
      const hd = h('div', 'm-sec-hd');
      const ttl = h('div', 'm-sec-t'), sub = h('div', 'm-sec-s');
      const setHd = () => { ttl.textContent = C.htmlToText(secOf(sec.id) ? secOf(sec.id).title : sec.title) || '（未命名板块）'; };
      setHd();
      const cnt = [sec.items.length ? sec.items.length + ' 段经历' : '', sec.bullets.length ? sec.bullets.length + ' 条要点' : ''].filter(Boolean).join(' · ');
      sub.textContent = cnt || '空板块';
      const left = h('div', 'm-sec-l'); left.append(ttl, sub);
      const chev = h('i', 'chev', openSecs.has(sec.id) ? '▾' : '▸');
      hd.append(left, chev);
      const body = h('div', 'm-sec-body'); body.hidden = !openSecs.has(sec.id);
      hd.onclick = () => { const o = body.hidden; body.hidden = !o; chev.textContent = o ? '▾' : '▸'; o ? openSecs.add(sec.id) : openSecs.delete(sec.id); if (o) $$('textarea', body).forEach(grow); };
      card.append(hd, body);

      const tf = field('板块标题', () => secOf(sec.id).title, v => { secOf(sec.id).title = v; }, '板块标题');
      tf.ta.__onInput = () => setHd();
      body.appendChild(tf);
      const secBar = h('div', 'm-bar');
      secBar.append(
        btn('↑ 上移', () => structural(() => { if (move(A.model.sections, si, -1)) A.model.orderLocked = true; })),
        btn('↓ 下移', () => structural(() => { if (move(A.model.sections, si, 1)) A.model.orderLocked = true; })),
        btn('删除板块', () => { if (confirm('删除整个板块「' + (ttl.textContent) + '」？可以用顶栏的撤回找回。')) structural(() => { A.model.sections.splice(si, 1); }); }, 'del')
      );
      body.appendChild(secBar);
      if (sec.bullets.length) body.appendChild(bulletRows(sec.bullets));

      sec.items.forEach((it, ii) => {
        const ic = h('div', 'm-item'); ic.dataset.id = it.id;
        const g = (k) => [() => itemOf(sec.id, it.id)[k], v => { itemOf(sec.id, it.id)[k] = v; }];
        ic.appendChild(field('学校 / 公司 / 项目名称', ...g('title'), '学校 / 公司 / 项目名称'));
        const r1 = h('div', 'm-two'); r1.append(field('起止时间', ...g('date'), '2023.07–2024.01'), field('地点', ...g('location'), '城市'));
        ic.appendChild(r1);
        ic.appendChild(field('专业 / 职位', ...g('role'), '专业 / 职位'));
        ic.appendChild(h('div', 'm-lab', '要点'));
        ic.appendChild(bulletRows(it.bullets));
        const bar = h('div', 'm-bar');
        bar.append(
          btn('＋ 要点', () => structural(() => { itemOf(sec.id, it.id).bullets.push(''); }, `.m-item[data-id="${it.id}"] .m-brow:last-child textarea`)),
          btn('↑', () => structural(() => { move(secOf(sec.id).items, ii, -1); })),
          btn('↓', () => structural(() => { move(secOf(sec.id).items, ii, 1); })),
          btn('删除', () => { if (confirm('删除这段经历？可以用顶栏的撤回找回。')) structural(() => { secOf(sec.id).items.splice(ii, 1); }); }, 'del')
        );
        ic.appendChild(bar);
        body.appendChild(ic);
      });
      const addBar = h('div', 'm-bar add');
      addBar.append(
        btn('＋ 经历', () => { const n = C.newItem(); structural(() => { secOf(sec.id).items.push(n); openSecs.add(sec.id); }, `.m-item[data-id="${n.id}"] textarea`); }),
        btn('＋ 板块要点', () => structural(() => { secOf(sec.id).bullets.push(''); openSecs.add(sec.id); }, `.m-card[data-id="${sec.id}"] .m-bullets .m-brow:last-child textarea`))
      );
      body.appendChild(addBar);
      edit.appendChild(card);
    });

    const addSec = h('button', 'm-addsec', '＋ 新增板块'); addSec.type = 'button';
    addSec.onclick = () => { const s = C.newSection('新板块'); structural(() => { A.model.sections.push(s); openSecs.add(s.id); }, `.m-card[data-id="${s.id}"] textarea`); };
    edit.appendChild(addSec);
    edit.appendChild(h('div', 'm-gap'));

    $$('textarea', edit).forEach(grow);
    edit.scrollTop = keepScroll;
    if (focusSel) {
      const t = $(focusSel, edit);
      if (t) { t.focus(); if (t.scrollIntoView) t.scrollIntoView({ block: 'center' }); }
    }
  }

  // 撤回 / 重做 / 切模式 / 打开素材库等外部变化：表单跟着刷新（正在输入时不打断）
  A.onChange(() => {
    if (!mq.matches || view !== 'edit') return;
    const ae = document.activeElement;
    if (ae && edit.contains(ae) && /textarea|input/i.test(ae.tagName)) return;
    dirty = false; build();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  // 进入页面时设置初始视图；窄屏与宽屏切换时恢复
  /* 打印（导出 PDF）时必须按电脑版排：手机预览的缩放要先清掉，打印窗口里别切换视图；打印完再恢复 */
  window.addEventListener('beforeprint', () => { printing = true; const w = $('#page-wrap'); w.style.transform = w.style.margin = ''; });
  window.addEventListener('afterprint', () => { printing = false; onMq(); });
  function onMq() { if (printing) return; document.body.classList.toggle('m-on', mq.matches); if (mq.matches) { inited = false; setView(view); } else fit(); }
  (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(onMq);
  document.body.classList.add('mv-edit');
  onMq();
})();
