/* extras.js —— 面试批注栏、修改记录（留痕）、关键词覆盖、Word 导出、备份恢复。
 * 都建立在 window.App（app.js）之上。 */
(function () {
  'use strict';
  const A = window.App, C = A.C, $ = A.$, $$ = A.$$, LS = A.LS, el = A.el, esc = C.escHtml;
  const pad = n => String(n).padStart(2, '0');
  const fmtTime = t => {
    const d = new Date(t), now = new Date(), hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`, day0 = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day0(now) - day0(d)) / 864e5);
    return (diff === 0 ? '今天 ' : diff === 1 ? '昨天 ' : `${d.getMonth() + 1} 月 ${d.getDate()} 日 `) + hm;
  };

  /* ================= 面试批注栏 ================= */
  let notesOn = !!LS.get('rs.notesOn', false);
  const cards = new Map();                         // 经历 id → 批注卡片
  const itemsById = () => { const m = new Map(); A.model.sections.forEach(s => s.items.forEach(i => m.set(i.id, i))); return m; };
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = Math.max(40, ta.scrollHeight) + 'px'; };

  /* 批注 = 若干「点」，每个点下有若干「段」。存成一个字符串：「## 标题」开头的是点，空行隔开的是段，所以旧数据、AI、导出都照常能用 */
  function parseNote(s) {
    s = String(s || '').replace(/\r\n?/g, '\n').trim(); if (!s) return [];
    const pts = []; let cur = null;
    s.split('\n').forEach(l => { const m = l.match(/^##\s*(.*)$/); if (m) { cur = { t: m[1].trim(), x: [] }; pts.push(cur); } else { if (!cur) { cur = { t: '', x: [] }; pts.push(cur); } cur.x.push(l); } });
    return pts.map(p => ({ t: p.t, ps: p.x.join('\n').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean) }));
  }
  function serNote(pts) {
    return pts.map(p => { const body = p.ps.map(x => x.trim()).filter(Boolean).join('\n\n'); const t = (p.t || '').trim(); return !t && !body ? '' : (t ? `## ${t}` + (body ? '\n\n' : '') : '') + body; }).filter(Boolean).join('\n\n').trim();
  }
  function renderCard(card, id) {
    const body = $('.note-body', card); body.innerHTML = '';
    const pts = card.__pts;
    const save = () => { const cur = itemsById().get(id); if (!cur) return; cur.note = serNote(pts); A.typed(); card.classList.toggle('empty', !cur.note); layoutNotes(); };
    const redraw = () => { renderCard(card, id); save(); };
    const mini = (txt, tip, fn, cls) => { const b = el('button', 'np-b' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; b.title = tip; b.onclick = fn; return b; };
    pts.forEach((p, pi) => {
      const box = el('div', 'np'), hd = el('div', 'np-hd');
      const ti = el('input'); ti.placeholder = '这一点讲什么（如：背景、难点、结果）'; ti.value = p.t;
      ti.oninput = () => { p.t = ti.value; save(); };
      hd.append(ti, mini('↑', '上移这一点', () => { if (pi) { [pts[pi - 1], pts[pi]] = [pts[pi], pts[pi - 1]]; redraw(); } }), mini('↓', '下移这一点', () => { if (pi < pts.length - 1) { [pts[pi + 1], pts[pi]] = [pts[pi], pts[pi + 1]]; redraw(); } }), mini('×', '删除这一点', () => { pts.splice(pi, 1); redraw(); }, 'del'));
      box.appendChild(hd);
      if (!p.ps.length) p.ps.push('');
      p.ps.forEach((x, xi) => {
        const row = el('div', 'np-p'), ta = el('textarea'); ta.rows = 2; ta.value = x; ta.placeholder = xi ? '接着讲 …' : '一小段：可以是一个小故事、一个数据、一句要强调的话';
        ta.oninput = () => { p.ps[xi] = ta.value; grow(ta); save(); };
        ta.onfocus = () => mark(id, true); ta.onblur = () => mark(id, false);
        row.appendChild(ta);
        if (p.ps.length > 1) row.appendChild(mini('×', '删除这一段', () => { p.ps.splice(xi, 1); redraw(); }, 'del'));
        box.appendChild(row); setTimeout(() => grow(ta), 0);
      });
      box.appendChild(mini('＋ 加一段', '这一点下面再加一小段', () => { p.ps.push(''); redraw(); }, 'add'));
      body.appendChild(box);
    });
    body.appendChild(mini('＋ 加一点', '新加一个要讲的点', () => { pts.push({ t: '', ps: [''] }); redraw(); }, 'add pt'));
  }
  function buildNotes() {
    const col = $('#notes-col');
    $('#stage').classList.toggle('notes-on', notesOn);
    $('#btn-notes').classList.toggle('active', notesOn);
    col.hidden = !notesOn;
    if (!notesOn) return;
    const items = itemsById();
    for (const [id, card] of cards) if (!items.has(id)) { card.remove(); cards.delete(id); }
    items.forEach((it, id) => {
      let card = cards.get(id);
      if (!card) {
        card = el('div', 'note', '<div class="note-hd"><span></span></div><div class="note-body"></div>');
        card.__pts = parseNote(it.note);
        col.appendChild(card); cards.set(id, card); renderCard(card, id);
      } else if (serNote(card.__pts) !== (it.note || '').trim()) {        // 外部改动（撤回等）：重新读
        card.__pts = parseNote(it.note); renderCard(card, id);
      }
      $('.note-hd span', card).textContent = C.htmlToText(it.title) || '（未命名经历）';
      card.classList.toggle('empty', !(it.note || '').trim());
    });
    layoutNotes();
  }
  // 每张卡片对齐到它那段经历的顶部；上一张太长就顺次往下排，不重叠
  function layoutNotes() {
    if (!notesOn) return;
    const wrapTop = $('#page-wrap').getBoundingClientRect().top; let bottom = 0;
    $$('#r-sections .item').forEach(n => {
      const card = cards.get(n.dataset.id); if (!card) return;
      const top = Math.max(n.getBoundingClientRect().top - wrapTop, bottom);
      card.style.top = top + 'px'; bottom = top + card.offsetHeight + 8;
    });
    $('#notes-col').style.height = bottom + 'px';
  }
  function mark(id, on) { const n = $(`#r-sections .item[data-id="${id}"]`); if (n) n.classList.toggle('noted', on); }
  function showNotes(on) {
    notesOn = on === undefined ? true : !!on; LS.set('rs.notesOn', notesOn); buildNotes(); A.scheduleMeasure();
  }
  function exportPrep() {
    const has = [...itemsById().values()].some(i => (i.note || '').trim());
    if (!has) A.toast('还没有写批注，导出的准备稿里「面试怎么讲」会是空的');
    A.download(A.fname() + '-面试准备稿.md', C.prepDoc(A.model), 'text/markdown');
  }

  /* ================= 网申逐栏复制 ================= */
  function formFields() {
    const m = A.model, T = C.htmlToText, out = [];
    const num = arr => arr.map(T).filter(Boolean).map((b, i) => `${i + 1}. ${b}`).join('\n');
    out.push({ group: '基本信息', rows: [['姓名', T(m.name)], ['一句话定位', T(m.contact[0] || '')], ['联系方式', T(m.contact[1] || '')]] });
    m.sections.forEach(s => {
      const sub = [];
      if (s.bullets.length) sub.push(['内容', num(s.bullets)]);
      out.push({ group: T(s.title) || '（未命名板块）', rows: sub });
      s.items.forEach(it => {
        const rows = [['名称', T(it.title)], ['职位／专业', T(it.role)], ['时间', T(it.date)], ['地点', T(it.location)], ['描述', num(it.bullets)]];
        const all = [T(it.title), [T(it.role), T(it.date), T(it.location)].filter(Boolean).join('　'), num(it.bullets)].filter(Boolean).join('\n');
        out.push({ group: '　' + (T(it.title) || '（未命名经历）'), rows, all });
      });
    });
    return out;
  }
  function openFormCopy() {
    const groups = formFields(), body = [];
    groups.forEach((g, gi) => {
      const rows = g.rows.filter(r => r[1]);
      if (!rows.length && !g.all) { body.push(`<h4>${esc(g.group)}</h4>`); return; }
      body.push(`<h4>${esc(g.group)}${g.all ? ` <button type="button" class="btn sm" data-g="${gi}">复制整段</button>` : ''}</h4>`);
      rows.forEach((r, ri) => body.push(`<div class="ord"><span style="flex:none;width:5.5em;color:var(--ui-sub)">${esc(r[0])}</span><span style="flex:1;white-space:pre-wrap;min-width:0">${esc(r[1])}</span><button type="button" class="btn sm" data-g="${gi}" data-r="${ri}">复制</button></div>`));
    });
    A.modal(`<h2>网申逐栏复制</h2><p class="hint">网申表单一栏一栏填：每个字段右边点「复制」，到表单里粘贴。内容是纯文字，不带加粗和链接标记；空字段已隐藏。</p>${body.join('')}`, [['关闭', null, 'primary']], { wide: true });
    const flash = (b, ok) => { const old = b.textContent; b.textContent = ok ? '已复制' : '复制失败'; setTimeout(() => { b.textContent = old; }, 1200); };
    $$('#modal-body button[data-g]').forEach(b => {
      b.onclick = async () => {
        const g = groups[+b.dataset.g], rows = g.rows.filter(r => r[1]);
        const text = b.dataset.r != null ? rows[+b.dataset.r][1] : g.all;
        flash(b, await A.copyText(text));
      };
    });
  }

  /* ================= 对照查看（只读） ================= */
  const S = window.RStyles;
  const NUMS = { fs: ['正文字号', 'pt'], lh: ['行高', ''], mg: ['页边距', 'mm'], sg: ['板块间距', 'mm'], ig: ['条目间距', 'mm'], ns: ['姓名字号', 'pt'], ps: ['照片大小', ''], pz: ['照片缩放', ''] };
  function styleDiff(a, b) {
    const sa = a.style || {}, sb = b.style || {}, out = [];
    const optName = (k, v) => { const d = S && S.DIMS[k]; const o = d && d[1].find(x => x[0] === v); return o ? o[1] : v; };
    if ((sa.preset || '') !== (sb.preset || '')) out.push(['样式', sa.preset || '自定义', sb.preset || '自定义']);
    Object.keys(S ? S.DIMS : {}).forEach(k => { if (sa[k] !== sb[k] && sa[k] != null && sb[k] != null) out.push([S.DIMS[k][0], optName(k, sa[k]), optName(k, sb[k])]); });
    if (sa.accent !== sb.accent) out.push(['主题色', sa.accent, sb.accent]);
    Object.entries(NUMS).forEach(([k, [n, u]]) => { if (sa[k] != null && sb[k] != null && +sa[k] !== +sb[k]) out.push([n, sa[k] + u, sb[k] + u]); });
    return out;
  }
  /* 把「正文改动 + 样式改动」统一成「哪里：做了什么」 */
  function changeGroups(a, b) {
    a = A.migrate(A.clone(a)); b = A.migrate(A.clone(b));
    const g = C.historyDiff(a, b), sd = styleDiff(a, b);
    if (sd.length) g.push({ where: '样式', parts: sd.map(([n, x, y]) => `${n}：${x} → ${y}`), entries: sd.map(([n, x, y]) => ({ kind: '修改', label: n, before: String(x), after: String(y) })) });
    return g;
  }
  const lineOf = g => `${g.where}：${g.parts.join('；') || '有改动'}`;
  function compareHtml(a, b) {
    const gs = changeGroups(a, b);
    if (!gs.length) return '<p>没有发现差别。</p>';
    const cls = k => (k === '新增' ? 'add' : k === '删除' ? 'del' : '');
    return gs.map(g => `<div class="op"><div class="op-body"><div class="op-hd"><span class="where">${esc(g.where)}</span></div>${g.entries.length ? g.entries.map(e => `<div class="chg"><span class="tag ${cls(e.kind)}">${e.kind}</span> <b>${esc(e.label)}</b>${e.before ? `<div class="op-before">${esc(e.before)}</div>` : ''}${e.after ? `<div class="op-after">${esc(e.after)}</div>` : ''}</div>`).join('') : `<div class="op-after">${esc(g.parts.join('；'))}</div>`}</div></div>`).join('');
  }
  function showCompare(title, hint, a, b) {
    A.modal(`<h2>${esc(title)}</h2><p class="hint">${esc(hint)}</p>${compareHtml(a, b)}`, [['关闭', null, 'primary']], { wide: true });
  }

  /* ================= 修改记录（留痕）：只有「保存」和「每 5 分钟自动保存」两种来源，只留最近 5 条 ================= */
  const saveNode = () => A.doSave();                  // 点「保存」，和顶栏按钮是同一个动作
  const MAXLINES = 3;
  function linesHtml(gs, empty) {
    if (!gs.length) return `<div class="chg-line none">${empty}</div>`;
    const shown = gs.slice(0, MAXLINES).map(g => `<div class="chg-line">${esc(lineOf(g))}</div>`).join('');
    return shown + (gs.length > MAXLINES ? `<div class="chg-line more">另有 ${gs.length - MAXLINES} 处改动，点「查看详细改动」</div>` : '');
  }
  function renderHistory() {
    const list = LS.get('rs.history', []), ul = $('#hist-list'); ul.innerHTML = '';
    const info = LS.get('rs.lastsave', null), cur = A.getResume(), lastRec = list[list.length - 1];
    // 最上面一条：现在这份和最新记录比，还有哪些没保存的改动
    const gs = lastRec ? changeGroups(lastRec.data, cur) : [];
    const live = el('li', 'rec live');
    const saved = info ? `上次保存：${fmtTime(info.time)}（${info.manual ? '手动' : '自动'}）${info.recorded ? '' : '，那次没有新改动，所以没有新增记录'}` : '还没有保存过';
    live.innerHTML = `<div class="r1"><b>现在</b> <span class="badge">${gs.length ? `有 ${gs.length} 处没保存的改动` : '没有未保存的改动'}</span></div><div class="r2">${esc(saved)}。每 5 分钟自动保存一次，也可以点顶栏「保存」。</div>${gs.length ? linesHtml(gs, '') : ''}<div class="r3"></div>`;
    const lb = $('.r3', live), b1 = el('button', 'btn sm primary', '现在保存'); b1.type = 'button'; b1.onclick = saveNode; lb.appendChild(b1);
    if (gs.length) { const b2 = el('button', 'btn sm', '查看详细改动'); b2.type = 'button'; b2.onclick = () => showCompare('还没保存的改动', '最新一条记录 → 现在', lastRec.data, cur); lb.appendChild(b2); }
    ul.appendChild(live);
    if (!list.length) { ul.appendChild(el('li', 'rec none', '还没有记录。点「现在保存」就会生成第一条。')); return; }
    list.slice().reverse().forEach((h, ri) => {
      const idx = list.length - 1 - ri, prev = list[idx - 1], li = el('li', 'rec');
      const g2 = prev ? changeGroups(prev.data, h.data) : [];
      const extra = !/^(手动保存|自动保存)$/.test(h.label || '') && h.label ? ` <span class="hint">${esc(h.label)}</span>` : '';
      li.innerHTML = `<div class="r1"><b>${fmtTime(h.time)}</b> <span class="badge ${h.node ? 'man' : 'auto'}">${h.node ? '手动保存' : '自动保存'}</span>${ri === 0 ? ' <span class="badge">最新</span>' : ''}${extra}</div>${prev ? `<div class="r2">和上一条相比：</div>${linesHtml(g2, '内容没有变化')}` : '<div class="r2">最早的一条记录，之后的改动都和它比。</div>'}<div class="r3"></div>`;
      const box = $('.r3', li);
      const btn = (txt, fn) => { const b = el('button', 'btn sm', txt); b.type = 'button'; b.onclick = fn; box.appendChild(b); };
      if (prev && g2.length) btn('查看详细改动', () => showCompare(`${fmtTime(h.time)} 这一条改了什么`, '上一条记录 → 这一条', prev.data, h.data));
      btn('和现在对比', () => showCompare(`${fmtTime(h.time)} 的内容 → 现在`, '从这条记录到当前简历的全部变化', h.data, cur));
      if (ri > 0) btn('恢复到这里', () => A.modal(`<h2>恢复到 ${fmtTime(h.time)} 的内容？</h2><p>当前内容不会丢：恢复本身也会记进修改记录，随时可以再恢复回来，也可以按 Ctrl+Z 撤回。证件照不受影响。</p>`,
        [['取消'], ['恢复', () => { const d = A.clone(h.data); d.photo = A.model.photo; A.replaceModel(d, `恢复到 ${fmtTime(h.time)} 的内容`); A.checkpoint(true); A.toast('已恢复'); }, 'primary']]));
      ul.appendChild(li);
    });
  }

  /* ================= 关键词覆盖（不用 AI） ================= */
  let kws = null, hlOn = false;
  function analyzeKw() {
    const jd = $('#jd-text').value.trim();
    if (jd.length < 20) return A.toast('先在上面粘贴岗位 JD');
    kws = C.extractKeywords(jd);
    if (!kws.length) A.toast('没能从这段 JD 里提取到关键词，可以在下面手动添加');
    renderKw();
  }
  function renderKw() {
    const box = $('#kw-box'); if (!kws) { box.hidden = true; return; }
    box.hidden = false;
    const cv = C.coverage(A.getResume(), kws), n = kws.length, pct = n ? Math.round(cv.hit.length / n * 100) : 0;
    const chip = (k, c) => `<span class="${c}" data-k="${esc(k)}" title="点击移除这个词">${esc(k)}</span>`;
    box.innerHTML = `<div class="kw-sum">覆盖 <b>${cv.hit.length}</b> / ${n}（${pct}%）</div><div class="kw-bar"><i style="width:${pct}%"></i></div>
${cv.miss.length ? `<div class="hint">简历里没出现：</div><div class="kws">${cv.miss.map(k => chip(k, 'miss')).join('')}</div>` : ''}
${cv.hit.length ? `<div class="hint">已经出现：</div><div class="kws">${cv.hit.map(k => chip(k, 'hit')).join('')}</div>` : ''}
<div class="row"><input id="kw-add" type="text" placeholder="补充关键词，逗号分隔" style="flex:1;border:1px solid var(--ui-line);border-radius:6px;padding:5px 8px"><button id="kw-add-btn" class="btn sm" type="button">添加</button></div>
<div class="row wrap"><button id="kw-hl" class="btn sm${hlOn ? ' active' : ''}" type="button">在简历里高亮命中词</button></div>
<p class="hint">关键词是按词库和词频自动提取的，不一定都准：点一下词可以移除，也可以自己补充。没有的经历不要硬凑。</p>`;
    $$('.kws span', box).forEach(sp => { sp.onclick = () => { kws = kws.filter(k => k !== sp.dataset.k); renderKw(); }; });
    const addKw = () => { const v = $('#kw-add').value.split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean); if (!v.length) return; v.forEach(k => { if (!kws.some(x => x.toLowerCase() === k.toLowerCase())) kws.push(k); }); renderKw(); };
    $('#kw-add-btn').onclick = addKw; $('#kw-add').onkeydown = e => { if (e.key === 'Enter') addKw(); };
    $('#kw-hl').onclick = () => { hlOn = !hlOn; if (hlOn && !highlight(cv.hit)) { hlOn = false; A.toast('这个浏览器不支持高亮功能，请用新版 Chrome、Edge 或 Safari'); } if (!hlOn) highlight([]); renderKw(); };
    if (hlOn) highlight(cv.hit);
  }
  // 用浏览器的「自定义高亮」给命中词上色，不改动简历本身的内容
  function highlight(words) {
    if (!(window.CSS && CSS.highlights && window.Highlight)) return false;
    CSS.highlights.delete('kw');
    if (!words || !words.length) return true;
    const ranges = [], tw = document.createTreeWalker($('#page'), NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) {
      const low = n.nodeValue.toLowerCase();
      words.forEach(w => { const lw = w.toLowerCase(); let i = 0; while ((i = low.indexOf(lw, i)) >= 0) { const r = new Range(); r.setStart(n, i); r.setEnd(n, i + lw.length); ranges.push(r); i += lw.length; } });
    }
    CSS.highlights.set('kw', new Highlight(...ranges));
    return true;
  }

  /* ================= Word（.docx）导出 ================= */
  async function exportDocx() {
    const m = A.model, s = m.style;
    A.busy('正在生成 Word 文档 …');
    try {
      let lastErr = null;
      for (const url of window.RDocx.CDNS || [window.RDocx.CDN]) { try { await A.loadScript(url); lastErr = null; break; } catch (e) { lastErr = e; } }
      if (lastErr || !window.docx) throw new Error('下载 Word 生成组件失败，请检查网络');
      const blob = await window.docx.Packer.toBlob(window.RDocx.build(window.docx, m, C));
      A.busy('');
      A.download(A.resumeFname() + '.docx', blob, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      const lost = [];
      if (s.layout === 'side') lost.push('侧栏版式');
      if (m.photo && s.photo !== 'none') lost.push('证件照');
      A.toast(lost.length ? `已导出 .docx。Word 版没有还原：${lost.join('、')}；要和预览完全一致请导出 PDF` : '已导出 .docx，可以直接在 Word 里继续编辑');
    } catch (e) {
      A.busy(''); console.error(e);
      A.toast('生成 .docx 失败（' + e.message + '）。已退而导出排版很简化的 .doc；想要完整排版，换个网络再试，或导出 PDF');
      A.exportDoc();
    }
  }

  /* ================= 全量备份 / 恢复 ================= */
  const BACKUP_KEYS = ['rs.current', 'rs.history', 'rs.lastsave', 'rs.jd', 'rs.mtime', 'rs.notesOn', 'rs.ui'];
  function backup() {
    A.syncNow();
    const data = {}; BACKUP_KEYS.forEach(k => { const v = localStorage.getItem(k); if (v != null) data[k] = v; });
    const d = new Date();
    A.download(`CVMe备份-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`, JSON.stringify({ app: 'resume-studio', v: 1, time: Date.now(), data }), 'application/json');
    A.toast('已导出备份文件，请存到自己放心的地方');
  }
  async function restore(file) {
    let obj; try { obj = JSON.parse(await file.text()); } catch { return A.toast('这不是有效的备份文件'); }
    if (!obj || obj.app !== 'resume-studio' || !obj.data) return A.toast('这不是 CV Me 的备份文件。如果是单份简历的 JSON，请到「导入」标签导入');
    A.modal(`<h2>从备份恢复？</h2><p>备份时间：${new Date(obj.time).toLocaleString()}。</p><p>恢复会<b>覆盖</b>这个浏览器里现有的简历和修改记录。如果现在的内容还有用，请先点「导出全部数据」留一份。</p>`,
      [['取消'], ['覆盖并恢复', () => {
        A.freeze();                                  // 停掉自动保存，避免内存里的旧内容把恢复的数据盖掉
        BACKUP_KEYS.forEach(k => { if (k in obj.data) localStorage.setItem(k, obj.data[k]); else localStorage.removeItem(k); });
        location.reload();
      }, 'primary']]);
  }

  /* ================= 初始化 ================= */
  function init() {
    $('#btn-notes').onclick = () => { showNotes(!notesOn); if (notesOn && !A.model.sections.some(s => s.items.length)) A.toast('批注是跟着每段经历走的，先添加经历'); };
    $('#btn-kw').onclick = analyzeKw;
    $('#ex-doc').onclick = () => A.guardExport('docx', exportDocx);
    $('#ex-txt').onclick = () => { A.download(A.resumeFname() + '.txt', C.plainText(A.model), 'text/plain'); };
    $('#ex-prep').onclick = exportPrep;
    $('#ex-form').onclick = openFormCopy;
    $('#btn-backup').onclick = backup;
    $('#btn-restore').onclick = () => $('#restore-input').click();
    $('#restore-input').onchange = e => { if (e.target.files[0]) restore(e.target.files[0]); e.target.value = ''; };
    window.addEventListener('beforeprint', () => highlight([]));
    window.addEventListener('afterprint', () => { if (hlOn) renderKw(); });
    A.onChange(() => { buildNotes(); renderHistory(); if (kws) renderKw(); });
    A.onLayout(() => { layoutNotes(); });
    buildNotes(); renderHistory();
  }

  window.Extras = { showNotes, exportDocx };
  init();
})();
