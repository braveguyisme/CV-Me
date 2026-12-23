/* app.js —— 编辑器本体：状态、渲染、样式、导入、导出、版本、校招/社招。
 * 写作辅助在 coach.js、批注／记录在 extras.js、界面层在 ui.js，都通过 window.App 取用这里的能力。 */
(function () {
  'use strict';
  const C = window.Core, S = window.RStyles;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast('本地存储已满或被禁用'); return false; } },
  };
  const clone = o => JSON.parse(JSON.stringify(o));

  const SAMPLE = {
    campus: `---
name: 雷小GO
headline: 用户增长产品经理｜示例数据（虚构）
contact: 上海 ｜ 138-0000-0000 ｜ example@example.com
---

## 教育经历

### 示例大学
role: 信息管理与信息系统｜本科
date: 2020.09–2024.06
location: 上海

- GPA 3.8/4.0，专业前 5%，国家奖学金
- 主修课程：数据挖掘、用户行为分析、产品策略

## 实习经历

### 示例科技｜增长部
role: 产品经理实习生
date: 2023.07–2024.01
location: 上海

- 负责**新用户激活漏斗**优化，拆解注册到首单全链路，30 日首单转化率提升 **12%**
- 设计用户分层召回体系，召回成本下降 **18%**
- 搭建增长看板，减少人工取数需求约 **60%**

## 项目经历

### 轻量级 A/B 实验平台设计
role: 个人项目
date: 2023.10–2024.01

- 设计实验创建、流量分配、指标配置、结果可视化四个模块，完成 40+ 页 PRD 与高保真原型

## 技能

- **产品**：需求分析、用户分层、漏斗拆解、PRD 撰写
- **数据**：SQL、Excel、Python 基础
- **语言**：英语 CET-6
`,
    social: `---
name: 雷小GO
headline: 高级产品经理｜5 年 C 端增长经验｜示例数据（虚构）
contact: 杭州 ｜ 138-0000-0000 ｜ example@example.com
---

## 个人优势

- 5 年 C 端产品经验，完整负责过会员体系从 0 到 1 及千万级用户的增长项目
- 擅长用数据定位问题、用实验验证方案，带过 4 人产品小组

## 工作经历

### 示例科技
role: 高级产品经理｜会员业务
date: 2022.03–至今
location: 杭州

- 负责会员体系整体规划，付费会员数一年内从 **80 万**增长到 **210 万**
- 主导续费链路改版，续费率由 **30%** 提升到 **38%**
- 带领 4 人小组，建立需求评审与实验复盘机制

### 样例网络
role: 产品经理｜用户增长
date: 2019.07–2022.02
location: 上海

- 负责新用户激活，拆解注册到首单链路，30 日首单转化率提升 **12%**
- 搭建用户分层召回体系，召回成本下降 **18%**

## 项目经历

### 会员续费链路改版
role: 项目负责人
date: 2023.04–2023.09

- 背景：续费率连续两个季度停在 30% 左右，流失集中在到期前 7 天
- 拆解续费流失节点，设计到期提醒、权益对比、续费优惠三套方案，并用实验验证
- 续费率提升到 **38%**，方案成为会员业务的标准流程

## 教育经历

### 示例大学
role: 信息管理与信息系统｜本科
date: 2015.09–2019.06

## 技能

- 需求分析、增长策略、A/B 实验、SQL、数据看板
`,
  };

  /* ================= 状态与历史 ================= */
  let model = C.blankModel();
  const slot = 'current';                        // 以前还有「素材库」，现在只有当前简历这一份
  const KEY = { current: 'rs.current' };
  let undoStack = [], redoStack = [], lastSnap = '', typingTimer = null, saveTimer = null;
  let focus = { sec: null, item: null };
  const snap = () => JSON.stringify(model);

  function setModel(m, { keepHistory = false } = {}) {
    model = migrate(m);
    if (!keepHistory) { undoStack = []; redoStack = []; }
    lastSnap = snap();
    refreshAll(); scheduleSave();
  }
  function replaceModel(next, label) {           // 整体替换，但可撤回（AI 补丁、导入、恢复版本用）
    clearTimeout(typingTimer); commit(false);
    undoStack.push(lastSnap); redoStack = [];
    model = migrate(next); lastSnap = snap();
    touched(); refreshAll(); scheduleSave();
  }

  /* ---------- 修改记录（留痕）：自动给当前简历拍快照，存在 rs.history ---------- */
  const HIST_MAX = 5, AUTO_MS = 5 * 60 * 1000;       // 只留最近 5 条，更早的自动覆盖（你手动点「保存」存的优先保留）
  const contentKey = m => JSON.stringify([m.name, m.contact, m.sections, m.style]);       // 样式调整也算改动
  let histTime = 0, frozen = false;
  function hist(m, label, node) {
    if (frozen) return false;
    const list = LS.get('rs.history', []), last = list[list.length - 1], key = contentKey(m);
    histTime = Date.now();
    if (last && contentKey(last.data) === key) return false;      // 内容没变就不记
    const data = clone(m); data.photo = null;                     // 照片太大，不进记录
    let sum = null;
    if (last) { try { sum = C.summarizeOps(C.diffModels(migrate(clone(last.data)), m)); if (JSON.stringify(last.data.style) !== JSON.stringify(m.style)) sum.style = 1; if (JSON.stringify(last.data.sections.map(x => x.items.map(i => i.note))) !== JSON.stringify(m.sections.map(x => x.items.map(i => i.note)))) sum.note = 1; } catch (e) { sum = null; } }
    list.push({ id: C.uid(), time: histTime, label, sum, data, ...(node ? { node: true } : {}) });
    while (list.length > HIST_MAX) { const k = list.slice(0, -1).findIndex(x => !x.node); list.splice(k < 0 ? 0 : k, 1); }       // 超过 5 条：先删最老的自动记录；你手动保存的优先保留；全是手动保存时才删最老的那条（刚记的这条不会被删）
    try { localStorage.setItem('rs.history', JSON.stringify(list)); }
    catch (e) { try { localStorage.setItem('rs.history', JSON.stringify(list.slice(-10))); } catch (e2) { return false; } }
    fire(); return true;
  }
  function refreshAll() { applyStyle(); render(); updateUndoButtons(); refreshMode(); fire(); }
  function commit(rerender = true) {             // 结构性修改：立即入栈
    model.mode = C.modeOf(model);                // 校招／社招不再让用户选，由简历内容推断（有「工作经历」就按有经验处理）
    const cur = snap();
    if (cur === lastSnap) return;
    undoStack.push(lastSnap); if (undoStack.length > 80) undoStack.shift();
    redoStack = []; lastSnap = cur; touched();
    if (rerender) render();
    updateUndoButtons(); scheduleSave(); fire();
  }
  function typed() {                             // 输入类修改：防抖入栈
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => commit(false), 700);
    scheduleSave(); scheduleMeasure();
  }
  function undo() {
    clearTimeout(typingTimer); commit(false);
    if (!undoStack.length) return;
    redoStack.push(snap()); model = JSON.parse(undoStack.pop()); lastSnap = snap();
    refreshAll(); scheduleSave();
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snap()); model = JSON.parse(redoStack.pop()); lastSnap = snap();
    refreshAll(); scheduleSave();
  }
  function updateUndoButtons() { $('#btn-undo').disabled = !undoStack.length; $('#btn-redo').disabled = !redoStack.length; }
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); }       // 只是把「正在编辑的这份」暂存在浏览器里，刷新不丢；不产生修改记录、也不动各个版本
  function saveNow() { clearTimeout(saveTimer); if (frozen) return; LS.set(KEY.current, model); }
  function syncNow() { saveNow(); }
  /* 保存点：你点「保存」（Ctrl／⌘+S），或每 5 分钟自动一次。记一条修改记录（内容没变就不重复记） */
  let lastSaveAt = 0;
  function checkpoint(manual) {
    if (frozen) return false;
    clearTimeout(typingTimer); commit(false);
    syncNow(); lastSaveAt = Date.now();
    const rec = hist(model, manual ? '手动保存' : '自动保存', !!manual);
    LS.set('rs.lastsave', { time: lastSaveAt, manual: !!manual, recorded: !!rec }); fire();
    const b = $('#btn-save'); if (b) b.title = '保存（Ctrl／⌘+S）。上次保存：' + new Date(lastSaveAt).toLocaleTimeString().slice(0, 5) + '；另外每 5 分钟自动保存一次';
    return rec;
  }
  setInterval(() => { if (!frozen) checkpoint(false); }, AUTO_MS);
  function freeze() { frozen = true; clearTimeout(saveTimer); clearTimeout(typingTimer); }
  function touched() { if (slot === 'current') LS.set('rs.mtime', Date.now()); }
  const layoutListeners = [];
  const listeners = []; function fire() { listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }

  // 旧版数据（theme/align）迁移到新的样式维度
  function migrate(m) {
    m = m || C.blankModel();
    const s = m.style || {};
    if (s.theme && !s.font) {
      const map = { hei: ['hei', 'accent'], song: ['song', 'line'], siyuan: ['siyuan', 'thick'], academic: ['en', 'accent'], minimal: ['hei', 'plain'], modern: ['hei', 'bar'] }[s.theme] || ['hei', 'accent'];
      s.font = map[0]; s.title = map[1]; s.head = s.align === 'left' ? 'left' : 'center'; s.preset = '';
      delete s.theme; delete s.align;
    }
    m.style = S.normalizeStyle({ ...C.DEFAULT_STYLE, ...s });
    if (m.style.ps === 100 && !m.style.psv2) m.style.ps = 80;       // 旧版默认照片偏大
    m.style.psv2 = true;
    if (!m.style.rolev3) { m.style.rolev3 = true; if (m.style.rolepos === 'below') m.style.rolepos = 'inline'; }       // 职位和名称默认放同一行（旧简历存的是「单独一行」，只迁移这一次）
    if (!m.style.rolev2) { m.style.rolev2 = true; if (m.style.roleal === 'left') m.style.roleal = 'center'; }       // 「职位／简介」默认改成居中：旧简历里存的旧默认值只迁移这一次，之后你自己改回靠左不会再被覆盖
    if (!Array.isArray(m.contact)) m.contact = ['', ''];
    while (m.contact.length < 2) m.contact.push('');
    if (!Array.isArray(m.sections)) m.sections = [];
    m.sections.forEach(sec => { sec.id = sec.id || C.uid(); sec.bullets = sec.bullets || []; sec.items = sec.items || []; sec.items.forEach(it => { it.id = it.id || C.uid(); it.bullets = it.bullets || []; }); });
    m.mode = C.modeOf(m);
    return m;
  }

  const getResume = () => model;

  /* ================= 样式应用 ================= */
  const DIM_KEYS = ['font', 'title', 'head', 'layout', 'date', 'rolepos', 'roleal', 'num', 'indent', 'photo', 'sep', 'url', 'paper'];
  function pageAttrs(p, s) {
    DIM_KEYS.forEach(k => { p.dataset[k] = s[k] != null ? s[k] : (C.DEFAULT_STYLE[k] || ''); });
    p.dataset.b = s.bullet;
    const set = (k, v) => p.style.setProperty(k, v);
    set('--accent', s.accent); set('--fs', s.fs + 'pt'); set('--lh', s.lh);
    set('--mg', s.mg + 'mm'); set('--sg', s.sg); set('--ig', s.ig); set('--ns', s.ns);
    set('--ind1', s.ind1 || 0); set('--ind2', s.ind2 || 0);
    set('--ps', s.ps); set('--pr', s.pr || 0.7); set('--pz', s.pz); set('--px', s.px + '%'); set('--py', s.py + '%');
  }
  /* 打印样式。简历正好一页时，把页边距交给简历自己的内边距、@page 边距设为 0：浏览器的页眉页脚（日期、网页标题、网址、页码）是印在页边距里的，边距为 0 就印不出来。
   * 超过一页时第二页顶部没有边距，所以保持原来的 @page 边距，请用户在打印窗口取消勾选「页眉和页脚」 */
  function printCss() {
    const s = model.style, pp = paperOf();
    if (pagesNow() > 1) return `@page{size:${pp.css};margin:${s.mg}mm}`;
    return `@page{size:${pp.css};margin:0}@media print{html,body{margin:0 !important}#page{box-sizing:border-box;width:${pp.w}mm !important;height:${(pp.h - 0.6).toFixed(1)}mm;max-height:${(pp.h - 0.6).toFixed(1)}mm;overflow:hidden;padding:${s.mg}mm !important}}`;
  }
  function applyStyle() {
    const s = model.style;
    pageAttrs($('#page'), s);
    let st = $('#print-style');
    if (!st) { st = document.createElement('style'); st.id = 'print-style'; document.head.appendChild(st); }
    const pp = paperOf();
    st.textContent = printCss();
    const pwrap = $('#page-wrap'); pwrap.style.setProperty('--paperw', pp.w + 'mm'); pwrap.style.setProperty('--paperh', pp.h + 'mm');
    const bind = (id, o, v, f) => { $(id).value = v; if (o) $(o).textContent = f(v); };
    bind('#r-fs', '#o-fs', s.fs, v => (+v).toFixed(1) + 'pt');
    bind('#r-lh', '#o-lh', s.lh, v => (+v).toFixed(2));
    bind('#r-mg', '#o-mg', s.mg, v => v + 'mm');
    bind('#r-sg', '#o-sg', s.sg, v => v + 'mm');
    bind('#r-ig', '#o-ig', s.ig, v => v + 'mm');
    bind('#r-ns', '#o-ns', s.ns, v => v + 'pt');
    bind('#r-i1', '#o-i1', s.ind1 || 0, v => v + 'mm');
    bind('#r-i2', '#o-i2', s.ind2 || 0, v => v + 'mm');
    bind('#r-ps', '#o-ps', s.ps, v => v + '%');
    $$('select[data-k]').forEach(sel => { sel.value = s[sel.dataset.k]; });
    $$('.pcard').forEach(c => c.classList.toggle('active', c.dataset.name === s.preset));
    $$('.swatch').forEach(c => c.classList.toggle('active', c.dataset.c === s.accent));
    const ph = $('#r-photo');
    ph.classList.toggle('has', !!model.photo && s.photo !== 'none');
    ph.classList.toggle('empty', !model.photo && s.photo !== 'none');          // 还没有照片：显示一个虚线占位框（只在编辑时看得到，导出和打印都没有）
    ph.title = model.photo ? '' : '点击上传证件照';
    ph.innerHTML = model.photo ? `<img src="${model.photo}" alt="">` : (s.photo !== 'none' ? '<span>照片</span>' : '');
  }
  function setStyle(patch, isPreset) {
    Object.assign(model.style, patch);
    if (!isPreset) model.style.preset = '';
    commit(false); applyStyle(); scheduleMeasure();
    if (isPreset) buildGallery();                 // 刷新「当前用的是…」提示
  }

  const THUMB = `<header class="r-head"><div class="r-headinfo"><h1 class="r-name">雷小GO</h1><div class="r-contact"><div class="c-line">产品经理</div><div class="c-line">上海 ｜ 138-0000-0000 ｜ a@b.com</div></div></div></header>
<section class="sec"><div class="sec-hd"><div class="sec-title">教育经历</div></div><div class="item"><div class="line"><div class="l i-title">示例大学</div><div class="r i-date">2020.09–2024.06</div></div><div class="line"><div class="l i-role">信息管理｜本科</div><div class="r i-loc">上海</div></div><ul class="bul"><li>GPA 3.8/4.0，专业前 5%</li></ul></div></section>
<section class="sec"><div class="sec-hd"><div class="sec-title">实习经历</div></div><div class="item"><div class="line"><div class="l i-title">示例科技</div><div class="r i-date">2023.07–2024.01</div></div><div class="line"><div class="l i-role">产品实习生</div><div class="r i-loc">上海</div></div><ul class="bul"><li>负责新用户激活漏斗优化，转化率提升 12%</li><li>设计用户分层召回体系，成本下降 18%</li><li>搭建增长看板，减少人工取数</li></ul></div></section>
<section class="sec"><div class="sec-hd"><div class="sec-title">技能</div></div><ul class="bul"><li>需求分析、SQL、Figma</li></ul></section>`;
  const famOpen = new Set();
  function buildGallery() {
    const g = $('#gallery'); g.innerHTML = '';
    const fontName = k => ((S.DIMS.font[1].find(o => o[0] === k) || [])[1] || k);
    const mkCard = p => {
      const c = el('button', 'pcard'); c.type = 'button'; c.dataset.name = p.name;
      const th = el('div', 'thumb'), pg = el('div', 'rpage', THUMB);
      pageAttrs(pg, { ...p, photo: 'rect', fs: 15, lh: 1.5, mg: 13, sg: 4.5, ig: 2, ns: 32, ps: 100, pz: 1, px: 50, py: 50 });
      th.appendChild(pg); c.appendChild(th);
      c.appendChild(el('div', 'nm', `<span>${p.name}</span><i>${fontName(p.font)}</i>`));
      c.onclick = () => { const { name, ...dims } = p; setStyle({ ...dims, preset: name }, true); };
      return c;
    };
    S.FAMILIES.forEach(f => {
      const list = S.PRESETS.filter(p => S.familyOf(p) === f.key); if (!list.length) return;
      const rec = list.find(p => p.name === f.rec) || list[0], rest = list.filter(p => p !== rec);
      const box = el('div', 'fam'), top = el('div', 'fam-top'), info = el('div', 'fam-info');
      info.appendChild(el('b', null, f.name)); info.appendChild(el('span', null, f.desc));
      const cur = rest.find(p => p.name === model.style.preset);
      if (cur) info.appendChild(el('em', null, '当前用的是：' + cur.name));
      top.append(mkCard(rec), info); box.appendChild(top);
      if (rest.length) {
        const more = el('button', 'fam-more'), grid = el('div', 'gallery fam-list');
        more.type = 'button'; grid.hidden = !famOpen.has(f.key);
        more.textContent = (famOpen.has(f.key) ? '收起' : `更多 ${rest.length} 套`) + (famOpen.has(f.key) ? ' ▴' : ' ▾');
        more.onclick = () => { famOpen.has(f.key) ? famOpen.delete(f.key) : famOpen.add(f.key); buildGallery(); };
        rest.forEach(p => grid.appendChild(mkCard(p)));
        info.appendChild(more); box.appendChild(grid);
      }
      g.appendChild(box);
    });
    $$('.pcard').forEach(c => c.classList.toggle('active', c.dataset.name === model.style.preset));
  }

  /* ================= 受限 HTML 清洗 ================= */
  function clean(html) {
    const box = document.createElement('div'); box.innerHTML = html;
    const walk = node => {
      let out = '';
      node.childNodes.forEach(n => {
        if (n.nodeType === 3) out += C.escHtml(n.nodeValue);
        else if (n.nodeType === 1) {
          const tag = n.tagName.toLowerCase();
          if (tag === 'script' || tag === 'style') return;
          const inner = walk(n);
          if (tag === 'b' || tag === 'strong') out += `<b>${inner}</b>`;
          else if (tag === 'i' || tag === 'em') out += `<i>${inner}</i>`;
          else if (tag === 'a') { const h = n.getAttribute('href') || '', u = n.getAttribute('data-u'); out += /^https?:|^mailto:/i.test(h) ? `<a href="${C.escHtml(h)}"${u === 'show' || u === 'off' ? ` data-u="${u}"` : ''}>${inner}</a>` : inner; }
          else if (tag === 'span') { const fs = (n.style && n.style.fontSize) || ''; out += /^[\d.]+pt$/.test(fs) ? `<span style="font-size:${fs}">${inner}</span>` : inner; }
          else if (tag === 'br') out += ' ';
          else out += inner;
        }
      });
      return out;
    };
    return walk(box);
  }

  /* ================= 渲染 ================= */
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  const normUrl = u => (/^(https?:|mailto:)/i.test(u) ? u : 'https://' + u);
  const isUrlText = t => /^(https?:\/\/|www\.)\S+$/i.test(t) || (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t) && /\.(com|cn|net|org|io|app|dev|me|ai|top|cc|co|edu|gov|xyz|site|link|tech)(\/|$)/i.test(t));
  /* 给每个链接标上「括号里要显示的网址」，预览和打印的 CSS 用它；不进数据，每次渲染重新算 */
  function decorateLinks(root) {
    $$('a', root || $('#page')).forEach(a => {
      const h = a.getAttribute('href') || '';
      a.dataset.d = C.shortUrl(h);
      if (C.linkSame(a.textContent, h)) a.dataset.same = '1'; else delete a.dataset.same;
    });
  }
  const urlLabel = u => { try { const x = new URL(u); const l = (x.hostname.replace(/^www\./, '') + x.pathname).replace(/\/$/, ''); return l.length > 32 ? l.slice(0, 31) + '…' : l; } catch { return '链接'; } };
  function bindField(node, get, set, ph, opts = {}) {
    node.contentEditable = 'true'; node.spellcheck = false;
    if (ph) node.dataset.ph = ph;
    node.innerHTML = get() || '';
    node.addEventListener('input', () => { set(clean(node.innerHTML)); typed(); decorateLinks(node); });
    node.addEventListener('paste', e => {
      e.preventDefault();
      const cd = e.clipboardData || window.clipboardData, raw = cd.getData('text/plain'), t = raw.replace(/\s*\n\s*/g, ' ').trim();
      if (opts.bullet && !isUrlText(t) && smartPasteBullets(node, cd, raw, opts.bullet)) return;
      if (isUrlText(t)) {          // 粘贴的是网址：选中了文字就把文字变成链接，没选就插入一个以网站名显示的链接
        const url = normUrl(t), sel = getSelection();
        if (sel.rangeCount && !sel.isCollapsed && node.contains(sel.anchorNode)) document.execCommand('createLink', false, url);
        else document.execCommand('insertHTML', false, `<a href="${C.escHtml(url)}">${C.escHtml(urlLabel(url))}</a>&nbsp;`);
        return;
      }
      document.execCommand('insertText', false, raw.replace(/\s*\n\s*/g, ' '));
    });
    node.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (opts.onEnter) opts.onEnter(); }
      if (e.key === 'Backspace' && opts.onBackEmpty && !node.textContent) { e.preventDefault(); opts.onBackEmpty(); }
    });
  }
  /* 粘贴到要点里：带 * - 1. 的、多行的、带粗体的，整理成整齐的要点，并和同一段里其他要点的格式（有没有「概括：」）对齐。普通的一小段文字照原样粘贴 */
  function smartPasteBullets(node, cd, raw, ctx) {
    const rich = cd.getData('text/html') ? C.clipHtmlToText(cd.getData('text/html')) : null;
    const src = rich && /\*\*/.test(rich) && !/\*\*/.test(raw) ? rich : raw;
    const needs = /\n/.test(src.trim()) || /\*\*/.test(src) || /^\s*([*+•·●○▪■◆◇▶➤]|-\s|\d{1,2}[.、)）]\s|[（(]\d{1,2}[）)]|[①-⑩])/.test(src);
    if (!needs) return false;
    const { arr, i } = ctx, sib = arr.filter((_, k) => k !== i);
    const list = C.alignBullets(C.pasteToBullets(src), sib);
    if (!list.length) return false;
    const cur = node.textContent.trim();
    if (!cur) arr.splice(i, 1, ...list);
    else if (list.length === 1) { document.execCommand('insertHTML', false, list[0]); return true; }
    else arr.splice(i + 1, 0, ...list);
    commit(); focusBullet(arr, Math.min(arr.length - 1, (cur ? i + list.length : i + list.length - 1)));
    toast(list.length > 1 ? `已整理成 ${list.length} 条要点，并和这一段其他要点的格式对齐` : '已整理格式');
    return true;
  }
  /* 工具条上的「⋯」菜单：点开后列出这一块的所有操作 */
  const moreMenu = document.createElement('div'); moreMenu.id = 'more-menu'; moreMenu.hidden = true; document.body.appendChild(moreMenu);
  document.addEventListener('mousedown', e => { if (!moreMenu.hidden && !moreMenu.contains(e.target) && !(e.target.dataset && e.target.dataset.more)) moreMenu.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') moreMenu.hidden = true; });
  $('#stage').addEventListener('scroll', () => { moreMenu.hidden = true; });
  function openMore(anchor, entries) {
    moreMenu.innerHTML = ''; entries.forEach(([txt, fn]) => { const b = el('button', null, txt); b.type = 'button'; b.onclick = () => { moreMenu.hidden = true; fn(); }; moreMenu.appendChild(b); });
    const r = anchor.getBoundingClientRect(); moreMenu.hidden = false;
    moreMenu.style.left = Math.min(r.right + 6, window.innerWidth - moreMenu.offsetWidth - 8) + 'px';
    moreMenu.style.top = Math.max(8, Math.min(r.top, window.innerHeight - moreMenu.offsetHeight - 8)) + 'px';
  }
  /* 一块一块复制：复制成 Markdown，发给别的 AI 改写，再「粘贴改写后的内容」替换回来 */
  function copyBlock(md, what) { copyText(md).then(ok => toast(ok ? `已复制${what}（Markdown）。发给别的 AI 改写后，点工具条「⋯ → 粘贴改写后的内容」换回来` : '复制失败，请手动复制')); }
  function replaceBlock(kind, sec, it) {
    modal(`<h2>粘贴改写后的内容</h2>
<p class="expl">把别的 AI 改写后的内容粘贴到下面，格式和「复制」出来的一样（### 标题、role: / date: 行、- 要点）。${kind === 'item' ? '没写标题、只有要点时，只替换要点，名称、职位、时间不变。' : '没写「## 标题」、只有要点时，只替换板块下直接写的要点。'}</p>
<div class="todo"><textarea id="rp-text" rows="10" placeholder="粘贴改写后的内容"></textarea></div>`,
      [['取消'], ['替换', () => {
        const text = $('#rp-text').value.trim(); if (!text) { toast('先把改写后的内容粘贴进来'); return false; }
        const mm = C.parseBlockMd(text), s0 = mm.sections[0]; if (!s0) { toast('没读出内容，请确认格式'); return false; }
        const hasHead = /^#{1,6}\s+\S/m.test(text);
        if (kind === 'item') {
          const src = hasHead && s0.items[0];
          if (src) { ['title', 'role', 'date', 'location'].forEach(k => { if (C.htmlToText(src[k])) it[k] = src[k]; }); if (src.bullets.length) it.bullets = src.bullets; }
          else it.bullets = s0.bullets.length ? s0.bullets : it.bullets;
        } else {
          if (hasHead && /^#{1,2}\s+\S/m.test(text)) {
            const old = new Map(sec.items.map(x => [C.htmlToText(x.title), x]));
            sec.title = s0.title; sec.bullets = s0.bullets;
            sec.items = s0.items.map(x => { const o = old.get(C.htmlToText(x.title)); if (o) { x.id = o.id; x.note = o.note; if (o.hidden) x.hidden = true; } return x; });
          } else sec.bullets = s0.bullets;
        }
        closeModal(); commit(); toast('已替换（可按 Ctrl+Z 撤回）'); return false;
      }, 'primary']]);
    setTimeout(() => $('#rp-text') && $('#rp-text').focus(), 30);
  }
  /* 要点多选：点「选择要点」后，点要点即可勾选，一次删除多条 */
  let selMode = null;
  function startSelect(arr) { if (!arr.length) return toast('这里还没有要点'); selMode = { arr, sel: new Set() }; render(); }
  function selBar(arr) {
    if (!selMode || selMode.arr !== arr) return null;
    const bar = el('div', 'selbar'), cnt = el('span', 'sel-n', ''), mk = (t, fn, cls) => { const b = el('button', 'btn sm' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.onclick = fn; return b; };
    const del = mk('删除所选', () => { const n = selMode.sel.size; if (!n) return; [...selMode.sel].sort((a, b) => b - a).forEach(k => arr.splice(k, 1)); selMode = null; commit(); toast(`已删除 ${n} 条要点（可按 Ctrl+Z 撤回）`); }, 'danger');
    selMode.upd = () => { cnt.textContent = `已选 ${selMode.sel.size} / ${arr.length} 条`; del.disabled = !selMode.sel.size; $$('#r-sections ul.bul.selecting').forEach(ul => { if (ul.__arr === arr) [...ul.children].forEach((li, k) => li.classList.toggle('picked', selMode.sel.has(k))); }); };
    bar.append(el('b', null, '选择要点：点要点勾选'), cnt, mk('全选', () => { arr.forEach((_, k) => selMode.sel.add(k)); selMode.upd(); }), del, mk('完成', () => { selMode = null; render(); }));
    setTimeout(() => selMode && selMode.upd && selMode.upd(), 0);
    return bar;
  }
  function mkBar(arr, i, extra = []) {
    const bar = el('div', 'bar');
    const add = (txt, title, fn, cls = '') => { const b = el('button', cls, txt); b.title = title; b.type = 'button'; if (cls.includes('more')) b.dataset.more = '1'; b.addEventListener('click', ev => { ev.stopPropagation(); fn.call(b); }); bar.appendChild(b); };
    const own = () => { if (arr === model.sections) model.orderLocked = true; };      // 手动挪过板块 = 这是用户自己要的顺序
    add('↑', '上移', () => { if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; own(); commit(); } });
    add('↓', '下移', () => { if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; own(); commit(); } });
    extra.forEach(x => add(...x));
    add('×', '删除', () => { arr.splice(i, 1); commit(); }, 'del');
    return bar;
  }
  function placeEnd(node) { const r = document.createRange(); r.selectNodeContents(node); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  function focusBullet(arr, idx) {
    requestAnimationFrame(() => {
      for (const ul of $$('#r-sections .bul')) if (ul.__arr === arr) { const li = ul.children[idx < 0 ? ul.children.length - 1 : Math.min(idx, ul.children.length - 1)]; if (li) { li.focus(); placeEnd(li); } return; }
    });
  }
  function renderBullets(arr) {
    const ul = el('ul', 'bul'); ul.__arr = arr;
    const selecting = selMode && selMode.arr === arr; if (selecting) ul.classList.add('selecting');
    arr.forEach((b, i) => {
      const li = el('li');
      if (selecting) { li.innerHTML = arr[i] || ''; li.onclick = () => { selMode.sel.has(i) ? selMode.sel.delete(i) : selMode.sel.add(i); selMode.upd(); }; ul.appendChild(li); return; }
      bindField(li, () => arr[i], v => { arr[i] = v; }, '要点', {
        bullet: { arr, i },
        onEnter: () => { arr.splice(i + 1, 0, ''); commit(); focusBullet(arr, i + 1); },
        onBackEmpty: () => { arr.splice(i, 1); commit(); if (arr.length) focusBullet(arr, Math.max(0, i - 1)); },
      });
      ul.appendChild(li);
    });
    return ul;
  }
  const showL2 = new Set();                       // 手动展开了「职位·地点」行的经历（只影响编辑时的显示）
  function render() {
    const name = $('#r-name');
    name.innerHTML = model.name || '';
    name.oninput = () => { model.name = clean(name.innerHTML); typed(); };
    name.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
    name.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' ')); };
    const cbox = $('#r-contact'); cbox.innerHTML = '';
    for (let i = 0; i < Math.max(2, model.contact.length); i++) {
      const d = el('div', 'c-line');
      bindField(d, () => model.contact[i] || '', v => { model.contact[i] = v; }, i === 0 ? '求职意向 / 一句话定位（如：产品经理 ｜ 3 年经验）' : '城市 ｜ 电话 ｜ 邮箱');
      cbox.appendChild(d);
    }
    const tg = $('#r-tags'); tg.innerHTML = model.tags || '';
    tg.oninput = () => { model.tags = clean(tg.innerHTML); typed(); };
    tg.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
    tg.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' ')); };
    if (selMode && !model.sections.some(x => x.bullets === selMode.arr || x.items.some(y => y.bullets === selMode.arr))) selMode = null;
    const root = $('#r-sections'); root.innerHTML = '';
    model.sections.forEach((sec, si) => {
      const s = el('section', 'sec'); s.dataset.id = sec.id;
      s.appendChild(mkBar(model.sections, si, [['复制', '复制整个板块（Markdown），发给别的 AI 改写', () => copyBlock(C.sectionToMd(sec), '这个板块')], ['⋯', '更多操作', function () { openMore(this, [['粘贴改写后的内容（替换整个板块）', () => replaceBlock('section', sec)], ['选择要点（批量删除）', () => startSelect(sec.bullets)], ['添加要点', () => { sec.bullets.push(''); commit(); focusBullet(sec.bullets, -1); }]]); }, 'more']]));
      const hd = el('div', 'sec-hd'), t = el('div', 'sec-title');
      bindField(t, () => sec.title, v => { sec.title = v; }, '板块标题', { onEnter: () => t.blur() });
      hd.appendChild(t); s.appendChild(hd);
      if (sec.bullets.length) { const sb = selBar(sec.bullets); if (sb) s.appendChild(sb); s.appendChild(renderBullets(sec.bullets)); }
      sec.items.forEach((it, ii) => {
        if (it.hidden) {          // 隐藏的经历：只留一条小条，导出和打印都不含，点「显」恢复
          const stub = el('div', 'item item-hidden'); stub.dataset.id = it.id;
          stub.appendChild(mkBar(sec.items, ii, [['显', '重新显示这段经历', () => { it.hidden = false; commit(); }]]));
          const tx = el('div', 'hid-t'); tx.textContent = '已隐藏（导出时不含）：' + (C.htmlToText(it.title) || '未命名经历'); stub.appendChild(tx);
          s.appendChild(stub); return;
        }
        const d = el('div', 'item'); d.dataset.id = it.id;
        d.appendChild(mkBar(sec.items, ii, [['复制', '复制这一段（Markdown），发给别的 AI 改写', () => copyBlock(C.itemToMd(it), '这一段')], ['⋯', '更多操作', function () { openMore(this, [
          ['粘贴改写后的内容（替换这一段）', () => replaceBlock('item', sec, it)],
          ['选择要点（批量删除）', () => startSelect(it.bullets)],
          ['添加一条要点', () => { it.bullets.push(''); commit(); focusBullet(it.bullets, -1); }],
          ['在名称后加链接', () => ask('链接地址', 'https://', url => { if (!url || url === 'https://') return; ask('链接上显示的文字', '查看链接', txt => { it.title = (it.title || '') + ' <a href="' + C.escHtml(/^(https?:|mailto:)/i.test(url) ? url : 'https://' + url) + '">' + C.escHtml(txt || '链接') + '</a>'; commit(); }); })],
          ['显示／填写「职位·地点」这一行', () => { showL2.add(it.id); l2.classList.remove('blank'); const f = l2.querySelector('.i-role'); if (f) { f.focus(); placeEnd(f); } }],
          ['隐藏这段经历（导出和打印都不含）', () => { it.hidden = true; commit(); }],
        ]); }, 'more']]));
        const l1 = el('div', 'line'), l2 = el('div', 'line');
        l1.classList.add('l1'); l2.classList.add('l2');
        const mk = (cls, key, ph) => { const e = el('div', cls); bindField(e, () => it[key], v => { it[key] = v; if (it[key]) l2.classList.remove('blank'); }, ph); return e; };
        l1.append(mk('l i-title', 'title', '学校 / 公司 / 项目名称'), mk('r i-date', 'date', '起止时间'));
        l2.append(mk('l i-role', 'role', '专业 / 职位'), mk('r i-loc', 'location', '地点'));
        l2.classList.toggle('blank', !it.role && !it.location && !showL2.has(it.id));        // 没写职位和地点就不占一行；想写点工具条的「职」
        l2.addEventListener('focusout', () => setTimeout(() => { if (!l2.contains(document.activeElement) && !it.role && !it.location && !showL2.has(it.id)) l2.classList.add('blank'); }, 0));
        const ib = selBar(it.bullets); d.append(l1, l2); if (ib) d.appendChild(ib); d.appendChild(renderBullets(it.bullets));
        s.appendChild(d);
      });
      const add = el('div', 'sec-add');
      const b1 = el('button', null, '＋ 经历'); b1.type = 'button'; b1.onclick = () => { const ni = C.newItem(); showL2.add(ni.id); sec.items.push(ni); commit(); };
      const b2 = el('button', null, '＋ 要点'); b2.type = 'button'; b2.onclick = () => { sec.bullets.push(''); commit(); focusBullet(sec.bullets, -1); };
      const b3 = el('button', null, '＋ 引导式经历'); b3.type = 'button'; b3.title = '按经历类型回答几个问题，自动合成要点'; b3.onclick = () => { if (window.Coach) window.Coach.openGuided(sec); };
      add.append(b1, b3, b2); s.appendChild(add);
      root.appendChild(s);
    });
    markFocus(); decorateLinks(); scheduleMeasure();
  }
  function markFocus() {
    $$('#r-sections .focus').forEach(n => n.classList.remove('focus'));
    const n = focus.item ? $(`#r-sections .item[data-id="${focus.item}"]`) : focus.sec ? $(`#r-sections .sec[data-id="${focus.sec}"]`) : null;
    if (n) n.classList.add('focus');
  }
  function getFocus() {
    const sec = model.sections.find(s => s.id === focus.sec) || null;
    const item = sec && focus.item ? sec.items.find(i => i.id === focus.item) || null : null;
    return { sec, item };
  }

  /* ================= 页数与一页适配 ================= */
  const paperOf = () => (model && model.style && model.style.paper === 'letter') ? { name: 'Letter', w: 215.9, h: 279.4, css: 'letter' } : { name: 'A4', w: 210, h: 297, css: 'A4' };
  const pagePx = () => paperOf().h * 3.7795;
  let measureT = null;
  /* 没填能力标签时，屏幕上那行灰色占位在打印和导出里是不占地方的：页数和占比估算要把它扣掉 */
  const tagsGhost = () => { const t = $('#r-tags'); if (!t || t.textContent.trim()) return 0; const cs = getComputedStyle(t); return t.offsetHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0); };
  const pagesNow = () => Math.max(1, Math.ceil(($('#page').offsetHeight - 2 - tagsGhost()) / pagePx()));
  function scheduleMeasure() { clearTimeout(measureT); measureT = setTimeout(measure, 120); }
  function measure() {
    const pages = pagesNow(), g = $('#page-guides'), st = $('#status'); g.innerHTML = '';
    for (let k = 1; k < pages; k++) { const d = el('div', 'guide', `<span>第 ${k + 1} 页起</span>`); d.style.top = (k * pagePx()) + 'px'; g.appendChild(d); }
    const limit = 1, pn = paperOf().name;
    if (pages > limit) { st.textContent = `${pn} · 共 ${pages} 页（建议 1 页，可用「一页适配」）`; st.classList.add('warn'); }
    else { const fr = fillRatio(); st.textContent = `${pn} · ${pages} 页` + (fr < 0.85 ? `（只用了约 ${Math.round(fr * 100)}%，可点「一页适配」放开）` : ''); st.classList.remove('warn'); }
    decorateLinks();
    layoutListeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
    return pages;
  }
  function fitOnePage() {
    const s = model.style, p = $('#page');
    const apply = () => { p.style.setProperty('--fs', s.fs + 'pt'); p.style.setProperty('--lh', s.lh); p.style.setProperty('--mg', s.mg + 'mm'); p.style.setProperty('--sg', s.sg); p.style.setProperty('--ig', s.ig); return pagesNow(); };
    let guard = 0;
    while (apply() > 1 && guard++ < 90) {
      if (s.fs > 8.4) s.fs = +(s.fs - 0.2).toFixed(1);
      else if (s.lh > 1.25) s.lh = +(s.lh - 0.02).toFixed(2);
      else if (s.mg > 10) s.mg = +(s.mg - 0.5).toFixed(1);
      else if (s.sg > 1.5) s.sg = +(s.sg - 0.5).toFixed(1);
      else if (s.ig > 0.5) s.ig = +(s.ig - 0.5).toFixed(1);
      else break;
    }
    let ok = apply() <= 1, grew = false;
    if (ok) {
      // 内容本来就不满一页：反过来把字号、行距、间距一点点放开，直到快铺满（再放就变两页时，退回上一步）
      const want = 0.95, KNOBS = [['lh', 0.02, 1.62, 2], ['ig', 0.3, 4.2, 1], ['sg', 0.4, 6.5, 1], ['fs', 0.1, 10.8, 1], ['mg', 0.5, 17, 1]];
      const done = new Set();
      let g2 = 0;
      while (fillRatio() < want && done.size < KNOBS.length && g2++ < 400) {
        for (const [k, step, max, nd] of KNOBS) {
          if (done.has(k)) continue;
          if (fillRatio() >= want) break;
          const old = s[k], nv = +Math.min(max, old + step).toFixed(nd + 1);
          if (nv <= old) { done.add(k); continue; }
          s[k] = nv;
          if (apply() > 1) { s[k] = old; apply(); done.add(k); } else grew = true;
        }
      }
      if (grew) ok = apply() <= 1;
    }
    applyStyle(); commit(false); measure();
    const pct = Math.round(fillRatio() * 100);
    toast(!ok ? '已尽量压缩，内容仍超出一页，建议精简要点'
      : grew ? `内容不满一页，已把字号、行距、间距适当放开，现在约占 ${Math.min(100, pct)}%（可按 Ctrl+Z 撤回）`
      : '已适配为一页（可按 Ctrl+Z 撤回）');
  }
  /* 当前内容占一页的比例（只在内容不超过一页时有意义） */
  function fillRatio() {
    const r = $('#r-sections'); if (!r) return 1;
    return (r.offsetTop + r.offsetHeight - tagsGhost() + (model.style.mg || 0) * 3.7795) / pagePx();
  }

  /* ================= 选区格式 ================= */
  const selNode = () => { const s = getSelection(); return s.rangeCount && s.anchorNode ? (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode) : null; };
  const inPage = () => { const n = selNode(); return !!(n && $('#page').contains(n)); };
  function fireInputOnSelection() { const n = selNode(); const f = n && n.closest('[contenteditable=true]'); if (f) f.dispatchEvent(new Event('input', { bubbles: true })); }
  function fmt(cmd) { if (!inPage()) return toast('先在简历里选中文字'); document.execCommand(cmd); fireInputOnSelection(); }
  function sizeDelta(d) {
    if (!inPage() || getSelection().isCollapsed) return toast('先在简历里选中要调整的文字');
    const base = parseFloat(getComputedStyle(selNode()).fontSize) * 0.75;
    document.execCommand('fontSize', false, '7');
    $$('#page font[size="7"]').forEach(f => {
      const sp = document.createElement('span'); sp.style.fontSize = Math.max(6, Math.min(24, base + d)).toFixed(1) + 'pt';
      while (f.firstChild) sp.appendChild(f.firstChild);
      $$('span', sp).forEach(x => { if (x.style.fontSize) x.style.fontSize = ''; });
      f.replaceWith(sp);
    });
    fireInputOnSelection();
  }
  function clearFmt() {
    if (!inPage()) return toast('先在简历里选中文字');
    document.execCommand('removeFormat');
    const n = selNode(), f = n && n.closest('[contenteditable=true]');
    if (f) { f.innerHTML = C.escHtml(f.textContent); f.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  function linkSel() {
    if (!inPage() || getSelection().isCollapsed) return toast('先在简历里选中要加链接的文字');
    const sel = getSelection(), range = sel.getRangeAt(0).cloneRange();
    ask('链接地址（留空则移除链接）', 'https://', url => {
      sel.removeAllRanges(); sel.addRange(range);
      if (!url || url === 'https://') document.execCommand('unlink'); else document.execCommand('createLink', false, /^(https?:|mailto:)/i.test(url) ? url : 'https://' + url);
      fireInputOnSelection();
    });
  }

  /* ================= 弹窗 / 提示 ================= */
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3000); }
  function busy(msg) { const b = $('#busy'); b.hidden = !msg; b.textContent = msg || ''; }
  function modal(bodyHtml, actions, opts = {}) {
    $('#modal-box').classList.toggle('wide', !!opts.wide);
    $('#modal-body').innerHTML = bodyHtml;
    const box = $('#modal-actions'); box.innerHTML = '';
    (actions || []).forEach(([label, fn, cls]) => { const b = el('button', 'btn ' + (cls || ''), label); b.type = 'button'; b.onclick = () => { if (!fn || fn() !== false) closeModal(); }; box.appendChild(b); });
    $('#modal').hidden = false;
  }
  function closeModal() { $('#modal').hidden = true; $('#modal-body').innerHTML = ''; }
  function ask(label, def, cb) {
    modal(`<div>${label}</div><input id="ask-in" value="${C.escHtml(def || '')}">`, [['取消'], ['确定', () => { const v = $('#ask-in').value.trim(); closeModal(); cb(v); return false; }, 'primary']]);
    setTimeout(() => { const i = $('#ask-in'); if (!i) return; i.focus(); i.select(); i.onkeydown = e => { if (e.key === 'Enter') $('#modal-actions .primary').click(); }; }, 30);
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch {
      const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); return ok;
    }
  }

  /* ================= 导入 ================= */
  const loaded = {};
  function loadScript(url) {
    return loaded[url] || (loaded[url] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = url; s.onload = res; s.onerror = () => { delete loaded[url]; rej(new Error('加载解析库失败，请检查网络')); };
      document.head.appendChild(s);
    }));
  }
  let lastImportInfo = {};
  async function pdfToText(buf) {
    await loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    const pdf = await lib.getDocument({ data: buf }).promise, out = [];
    const info = { pages: pdf.numPages, chars: 0, twoCol: false };
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p), content = await page.getTextContent();
      const r = C.pdfItemsToLines(content.items, page.view[2] - page.view[0]);
      out.push(...r.lines); info.chars += r.info.chars; info.twoCol = info.twoCol || r.info.twoCol;
    }
    lastImportInfo = info;
    return out.join('\n');
  }
  async function docxToText(buf) {
    await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js');
    return C.fixRadicals((await window.mammoth.extractRawText({ arrayBuffer: buf })).value);
  }
  async function importFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try {
      if (['md', 'markdown', 'txt', 'json'].includes(ext)) { const t = await file.text(); if (ext === 'txt' && !/^\s*[{]|^---\s*\n|^##\s/m.test(t)) return importPlainText(t, file.name); return applyImported(C.parseAny(t), file.name); }
      if (ext === 'doc') return toast('不支持旧版 .doc，请在 Word 里另存为 .docx 再导入');
      if (ext !== 'pdf' && ext !== 'docx') return toast('不支持的文件类型：' + ext);
      busy('正在解析 ' + file.name + ' …');
      const buf = await file.arrayBuffer();
      const text = ext === 'pdf' ? await pdfToText(buf) : await docxToText(buf);
      busy('');
      if (!text.trim()) return toast('没提取到文字（可能是扫描件或图片 PDF，需要先 OCR）');
      await importPlainText(text, file.name);
    } catch (e) { busy(''); console.error(e); toast('导入失败：' + e.message); }
  }
  const cleanText = t => String(t).replace(/[\u0001\u0002]/g, '');
  async function importPlainText(text, name) {
    const info = lastImportInfo; lastImportInfo = {};
    if (info.pages && info.chars < 40 * info.pages) return modal('<h2>这份 PDF 里几乎没有文字</h2><p>很可能是扫描件或图片导出的 PDF，浏览器没法直接读出文字。可以：</p><ol><li>用手机或电脑自带的「文字识别 / 复制文字」功能，把文字复制出来，粘贴到左侧「或者粘贴文本」里；</li><li>或者用原始的 Word 文件导入。</li></ol>', [['知道了', null, 'primary']]);
    openImportReview(text, C.parseText(text), name, info, '规则识别');
  }

  function applyImported(m, name, heuristic) {
    m.style = { ...model.style }; m.mode = model.mode; if (!m.photo) m.photo = model.photo;
    replaceModel(m, '导入：' + (name || '粘贴内容'));
    toast(heuristic ? '已用规则识别导入，请检查板块和经历是否分对了（可按 Ctrl+Z 撤回）' : '导入完成：' + (name || '') + '（不满意可以点撤回恢复）');
  }

  /* ---------- 导入确认页：左边原文，右边识别结果，可以先改再导入 ---------- */
  function openImportReview(text, model0, name, info, how) {
    const m = clone(model0), T = C.htmlToText, E = C.escHtml;
    const rep = C.assessParse(text, m, info);
    const verdict = { good: ['ok', '识别结果看起来正常，快速核对一下就可以导入。'], mid: ['warn', '识别结果可能有错，请对照左边原文核对，下面的问题可以重点看。'], bad: ['bad', '这份简历识别得不太可靠，建议点「交给 AI 整理」，效果会好很多。'] }[rep.level];
    const issues = rep.issues.map(i => `<li class="${i.level}">${E(i.msg)}</li>`).join('');
    modal(`<h2>导入确认（${E(how)}）</h2>
      <div class="imp-verdict ${verdict[0]}">${verdict[1]}<br><span>识别到 ${rep.stats.sections} 个板块、${rep.stats.items} 段经历、${rep.stats.bullets} 条要点</span></div>
      ${issues ? `<ul class="imp-issues">${issues}</ul>` : ''}
      <div class="imp-grid">
        <details class="imp-src" ${window.innerWidth > 768 ? 'open' : ''}><summary>原文（识别前）</summary><pre>${E(cleanText(text))}</pre></details>
        <div><div class="imp-hd">识别结果（可以直接改）</div><div id="imp-out" class="imp-out"></div></div>
      </div>`, [
      ['取消'],
      ['交给别的 AI 整理…', () => { openAiPasteImport(text, name); return false; }],
      ['导入', () => { applyImported(m, name, false); }, 'primary'],
    ], { wide: true });
    const box = $('#imp-out');
    const mkInput = (val, cb, ph, cls) => { const i = el('input', cls); i.value = val; i.placeholder = ph || ''; i.oninput = () => cb(E(i.value)); return i; };
    const mkBtn = (txt, tip, fn) => { const b = el('button', 'imp-btn', txt); b.type = 'button'; b.title = tip; b.onclick = fn; return b; };
    const draw = () => {
      const keep = box.scrollTop; box.innerHTML = '';
      const top = el('div', 'imp-top');
      top.append(mkInput(T(m.name), v => { m.name = v; }, '姓名', 'imp-name'));
      [0, 1].forEach(i => top.appendChild(mkInput(T(m.contact[i] || ''), v => { m.contact[i] = v; }, i ? '城市 ｜ 电话 ｜ 邮箱' : '求职意向 / 一句话定位')));
      box.appendChild(top);
      const bulletRow = (arr, i, sec, insertAt) => {
        const r = el('div', 'imp-b');
        r.append(el('span', 'dot', '•'), mkInput(T(arr[i]), v => { arr[i] = v; }, '要点'));
        r.append(mkBtn('升为经历', '这其实是一段经历的标题：后面的要点归到它下面', () => {
          const ni = C.newItem(); ni.title = arr[i]; ni.bullets = arr.splice(i + 1); arr.splice(i, 1);
          sec.items.splice(insertAt, 0, ni); draw();
        }), mkBtn('×', '删除', () => { arr.splice(i, 1); draw(); }));
        return r;
      };
      m.sections.forEach((sec, si) => {
        const card = el('div', 'imp-sec');
        const hd = el('div', 'imp-sh'); hd.append(mkInput(T(sec.title), v => { sec.title = v; }, '板块标题', 'imp-st'),
          si ? mkBtn('并入上一板块', '把这个板块的内容合并到上一个板块', () => { const p = m.sections[si - 1]; p.bullets.push(...sec.bullets); p.items.push(...sec.items); m.sections.splice(si, 1); draw(); }) : '',
          mkBtn('×', '删除整个板块', () => { m.sections.splice(si, 1); draw(); }));
        card.appendChild(hd);
        sec.bullets.forEach((_, i) => card.appendChild(bulletRow(sec.bullets, i, sec, 0)));
        sec.items.forEach((it, ii) => {
          const ic = el('div', 'imp-it'), h = el('div', 'imp-ih');
          h.append(mkInput(T(it.title), v => { it.title = v; }, '单位 / 项目', 'imp-t'), mkInput(T(it.date), v => { it.date = v; }, '时间', 'imp-d'),
            mkBtn('降为要点', '这其实不是一段独立经历：并入上一段（或板块要点）', () => {
              const txt = [it.title, it.role, it.date].filter(Boolean).map(T).join(' ');
              const tgt = ii ? sec.items[ii - 1].bullets : sec.bullets; tgt.push(E(txt), ...it.bullets); sec.items.splice(ii, 1); draw();
            }), mkBtn('×', '删除这段经历', () => { sec.items.splice(ii, 1); draw(); }));
          ic.appendChild(h);
          const sub = mkInput(T(it.role), v => { it.role = v; }, '职位 / 专业', 'imp-r'); ic.appendChild(sub);
          it.bullets.forEach((_, i) => ic.appendChild(bulletRow(it.bullets, i, sec, ii + 1)));
          card.appendChild(ic);
        });
        box.appendChild(card);
      });
      if (!m.sections.length) box.appendChild(el('div', 'hint', '没有识别出板块。可以点下面的「交给 AI 整理」，或者直接导入后在编辑器里手动整理。'));
      box.scrollTop = keep;
    };
    draw();
  }

  /* 把原文和整理要求复制给任意 AI，再把它的回复（Markdown）贴回来 */
  function openAiPasteImport(text, name) {
    const prompt = C.mdImportPrompt('zh', cleanText(text).slice(0, 14000));
    modal(`<h2>交给别的 AI 整理</h2>
      <ol class="expl"><li>点「复制提示词」，发给任意 AI（ChatGPT、Claude、豆包、DeepSeek、Kimi 等），里面已经带上了这份简历的原文。</li><li>把 AI 回复的内容整段粘贴到下面，点「导入回复」。</li></ol>
      <div class="todo"><textarea id="imp-reply" rows="8" placeholder="把 AI 的回复粘贴到这里"></textarea></div>`, [
      ['返回', () => { importPlainTextAgain(text, name); return false; }],
      ['复制提示词', () => { copyText(prompt).then(ok => toast(ok ? '已复制，去发给 AI 吧' : '复制失败，请手动选中复制')); return false; }],
      ['导入回复', () => {
        const v = $('#imp-reply').value.trim(); if (!v) { toast('先把 AI 的回复粘贴进来'); return false; }
        const mm = C.parseAny(v);
        if (!mm.sections.length) { toast('回复里没有识别到板块，请确认粘贴的是完整回复'); return false; }
        closeModal(); openImportReview(text, mm, name, {}, '别的 AI 整理'); return false;
      }, 'primary'],
    ], { wide: true });
  }
  function importPlainTextAgain(text, name) { openImportReview(text, C.parseText(text), name, {}, '规则识别'); }

  /* ================= 校招 / 社招 ================= */
  function refreshMode() {
    buildGallery();
  }
  function blankFor(mode) {
    const m = C.blankModel(); m.mode = mode;
    const sec = (t, withItem, bullets) => { const s = C.newSection(t); if (withItem) s.items.push(C.newItem()); if (bullets) s.bullets.push(''); m.sections.push(s); };
    if (mode === 'social') { sec('个人优势', false, true); sec('工作经历', true); sec('项目经历', true); sec('教育经历', true); sec('技能', false, true); }
    else { sec('教育经历', true); sec('实习经历', true); sec('项目经历', true); sec('校园经历', true); sec('技能', false, true); }
    return m;
  }
  function showCheck() {
    const rows = C.checkResume(model, pagesNow());
    modal(`<h2>简历体检</h2><ul class="check-list">${rows.map(r => `<li class="${r.lv}">${r.lv === 'warn' ? '需要处理：' : r.lv === 'ok' ? '' : '建议：'}${C.escHtml(r.msg)}</li>`).join('')}</ul><p class="hint">这是本地规则检查，不用 AI。想让 AI 结合岗位诊断，到「AI 助手」页「检查评估」里点「诊断匹配度」。</p>`,
      [['夸大与证据自查明细', () => { closeModal(); openAudit(); return false; }], ['调整板块顺序', () => { closeModal(); openOrder(); return false; }], ['知道了', null, 'primary']]);
  }

  /* ---------- 岗位类型：给技能板块的分类建议；概括式要点一键转换 ---------- */
  function openRoleSkills() {
    const roles = Object.keys(C.ROLE_SKILLS);
    modal(`<h2>按岗位类型整理技能板块</h2><p class='hint'>选你要投的岗位类型，会在简历里新增一个「技能」板块，按这个岗位常见的分类列好空白条目，你只需要填内容。已有「技能」板块时，只补上缺的分类。</p>${roles.map(r => `<div class='ord'><span><b>${r}</b>　<span class='hint'>${C.ROLE_SKILLS[r].join(' / ')}</span></span><button type='button' class='btn sm' data-r='${r}'>用这个</button></div>`).join('')}`, [['取消']]);
    $$('#modal-body button[data-r]').forEach(b => {
      b.onclick = () => {
        const cats = C.ROLE_SKILLS[b.dataset.r];
        let sec = model.sections.find(x => /技能/.test(C.htmlToText(x.title)));
        if (!sec) { sec = C.newSection('技能'); model.sections.push(sec); }
        const have = sec.bullets.map(C.htmlToText).join('\n');
        let n = 0;
        cats.forEach(c => { if (!have.includes(c)) { sec.bullets.push(C.mdToHtml('**' + c + '**：')); n++; } });
        commit(); closeModal();
        toast(n ? `已加入 ${n} 个技能分类，把冒号后面补上内容；不需要的分类直接删掉` : '这些分类已经都有了');
      };
    });
  }
  function boldLeadAll() {
    const n = C.applyBoldLead(model);
    if (!n) return unboldLeadAll();
    commit(); toast(`已把 ${n} 条要点的概括部分加粗（可撤回）`);
  }
  function unboldLeadAll() {
    const n = C.applyUnboldLead(model);
    if (!n) return toast('没有可转换的要点：需要写成「概括：详细描述」，冒号前不超过 14 个字');
    commit(); toast(`已取消 ${n} 条要点的概括加粗（可撤回）`);
  }

  /* ---------- 夸大与证据自查明细：只提示，不判定 ---------- */
  function openAudit() {
    const rows = C.auditClaims(model), si = C.styleIssues(model);
    const cls = { '缺乏支持': 'warn', '暂不可核验': 'warn', '部分证实': '' };
    modal(`<h2>夸大与证据自查</h2><p class="hint">借鉴「证据优先」的思路：每条表述只给一个状态，只提示哪里面试官可能追问，不判断真假，也不评价人。状态含义：部分证实＝能说清一部分，需要补范围；暂不可核验＝缺分母、时间窗口或口径；缺乏支持＝缺比较范围。</p>${rows.length ? `<ul class="check-list">${rows.map(r => `<li class="${cls[r.st] || ''}"><b>${C.escHtml(r.st)}</b>　「${C.escHtml(r.text)}」<br><span class="hint">${C.escHtml(r.why)}</span></li>`).join('')}</ul>` : '<ul class="check-list"><li class="ok">没有发现需要补证据的表述</li></ul>'}<h4>排版小问题</h4><ul class="check-list"><li>${si.tech.length ? '技术名词大小写：' + C.escHtml(si.tech.join('、')) : '技术名词大小写没有发现问题'}</li><li>${si.mix ? si.mix + ' 处中文和英文字母之间没有空格' : '中英混排的空格没有发现问题'}</li><li>${si.weak ? si.weak + ' 条要点用了弱动词开头' : '没有弱动词开头的要点'}</li></ul>`, [['关闭', null, 'primary']], { wide: true });
  }

  /* ---------- 板块顺序：惯例只是参考，谁的强项谁放前面 ---------- */
  function openOrder() {
    const n = model.sections.length;
    const rows = model.sections.map((x, i) => `<div class="ord"><span>${i + 1}. ${C.escHtml(C.htmlToText(x.title) || '（未命名板块）')}</span><button type="button" class="btn sm" data-i="${i}" data-d="-1"${i ? '' : ' disabled'}>↑</button><button type="button" class="btn sm" data-i="${i}" data-d="1"${i < n - 1 ? '' : ' disabled'}>↓</button></div>`).join('');
    modal(`<h2>板块顺序</h2>
<p class="hint">越想让对方先看到的，放得越靠前。惯例只是参考：有工作经验的人一般工作经历在前，但学历是强项的人完全可以把教育经历放最前；在校生里实习特别强的人，也可以把实习放到教育前面。</p>
<div class="row wrap"><button type="button" class="btn sm" id="ord-campus">教育在前（应届生常用）</button><button type="button" class="btn sm" id="ord-social">经历在前（有工作经验常用）</button><button type="button" class="btn sm" id="ord-edu">教育经历置顶</button></div>
<div id="ord-list">${rows || '<p class="hint">还没有板块</p>'}</div>
<label class="check"><input type="checkbox" id="ord-lock"${model.orderLocked ? ' checked' : ''}> 固定这个顺序：体检不再提醒调整，AI 改写时也不会动它</label>`, [['完成', null, 'primary']]);
    const done = lock => { if (lock != null) model.orderLocked = lock; commit(); openOrder(); };
    $$('#ord-list button').forEach(b => { b.onclick = () => { const i = +b.dataset.i, j = i + (+b.dataset.d), a = model.sections; [a[i], a[j]] = [a[j], a[i]]; done(true); }; });
    $('#ord-campus').onclick = () => { C.reorderByMode(model, 'campus'); done(); };
    $('#ord-social').onclick = () => { C.reorderByMode(model, 'social'); done(); };
    $('#ord-edu').onclick = () => {
      if (!model.sections.some(x => /教育|学历/.test(C.htmlToText(x.title)))) return toast('没有找到「教育经历」板块');
      C.reorderByMode(model, model.mode, true); done(true);
    };
    $('#ord-lock').onchange = e => { model.orderLocked = e.target.checked; commit(false); };
  }

  /* ---------- 开头选强项：强项板块排最前并固定 ---------- */
  function openStrength() {
    const opts = [['edu', '学历背景', '名校、高学历、成绩亮眼'], ['company', '工作或实习经历', '大厂、知名公司、年限长'], ['project', '项目或科研成果', '作品、论文、竞赛'], ['skill', '技能和证书', '技术栈、资格证']];
    modal(`<h2>你最想让对方先看到什么？</h2><p class='hint'>选一项，对应板块会排到最前，其余按常规顺序排。选完会固定顺序，体检和 AI 都不会再动它；之后随时可以在「板块顺序」里再调。</p>${opts.map(o => `<div class='ord'><span><b>${o[1]}</b>　<span class='hint'>${o[2]}</span></span><button type='button' class='btn sm' data-s='${o[0]}'>选这个</button></div>`).join('')}`, [['取消']]);
    $$('#modal-body button[data-s]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.s, re = { edu: /教育|学历/, company: /工作|实习/, project: /项目|科研|研究/, skill: /技能|证书|语言|核心能力/ }[k];
        if (!model.sections.some(x => re.test(C.htmlToText(x.title)))) { closeModal(); return toast('简历里还没有对应的板块，先添加或改名后再选'); }
        C.reorderByStrength(model, model.mode, k); model.orderLocked = true; commit(); closeModal();
        toast('已把「' + b.closest('.ord').querySelector('b').textContent + '」排到最前并固定顺序（可撤回）');
      };
    });
  }

  /* ================= 保存 ================= */
  function doSave() {
    const rec = checkpoint(true);
    toast(rec ? '已保存，并记入修改记录（只保留最近 5 条）' : '已保存。和上一条记录相比没有新的改动，所以没有新增记录');
  }

  /* ================= 导出 ================= */
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const fname = () => C.htmlToText(model.name) || '简历';
  /* 简历文件（PDF／Word／纯文本）的文件名：姓名-学校-岗位；数据文件（md／json／备份）仍然只用姓名 */
  let nameOverride = '';
  const resumeFname = () => nameOverride || C.suggestFileName(model);
  /* 导出前核对：把手机、邮箱原样列出来请用户看一遍，文件名可改，并提示还没处理的问题。设置里可以关掉 */
  function guardExport(kind, run) {
    if ((LS.get('rs.ui', {}) || {}).exportCheckOff) return run();
    const found = C.contactFound(model), issues = C.contactIssues(model), warn = issues.map(x => x.msg);
    const todo = [...$$('#r-sections [contenteditable]')].filter(n => /待补充/.test(n.textContent)).length;
    if (todo) warn.push(`还有 ${todo} 处「待补充」占位没有填`);
    if (pagesNow() > 1) warn.push(`当前 ${pagesNow()} 页，建议控制在 1 页（可用「一页适配」）。超过一页时，打印窗口里请取消勾选「页眉和页脚」，否则会印上日期、网址和页码`);
    const row = (k, arr, bad) => `<div class="exc-row${arr.length ? '' : ' bad'}"><b>${k}</b><span>${arr.length ? arr.map(C.escHtml).join('　') : '没有找到，请到抬头里补上'}</span></div>`;
    modal(`<h2>导出前核对</h2>
<p class="expl">联系方式写错是最容易漏看、又最不能错的地方，请对着下面看一遍。</p>
<div class="todo">
  ${row('手机', found.phones)}${row('邮箱', found.emails)}
  <label class="ctl"><span>文件名（可改）</span><input id="exc-fn" type="text" value="${C.escHtml(resumeFname())}"></label>
</div>
${warn.length ? '<ul class="check-list">' + warn.map(w => `<li class="warn">${C.escHtml(w)}</li>`).join('') + '</ul>' : '<p class="hint">没有发现明显问题。</p>'}
<label class="check"><input type="checkbox" id="exc-never"> 以后不再提示（可在「设置」里重新打开）</label>`,
      [['取消'], ['核对无误，继续导出', () => {
        if ($('#exc-never').checked) LS.set('rs.ui', { ...(LS.get('rs.ui', {}) || {}), exportCheckOff: true });
        const v = $('#exc-fn').value.replace(/[\\/:*?"<>|]/g, '').trim(); nameOverride = v && v !== resumeFname() ? v : '';
        setTimeout(() => { nameOverride = ''; }, 8000);
        run();
      }, 'primary']]);
  }
  function exportDoc() {
    const s = model.style, cl = $('#page').cloneNode(true);
    $$('.bar,.sec-add,#page-guides', cl).forEach(n => n.remove());
    $$('[contenteditable]', cl).forEach(n => n.removeAttribute('contenteditable'));
    $$('[data-ph],[data-id]', cl).forEach(n => { n.removeAttribute('data-ph'); n.removeAttribute('data-id'); });
    $$('.r-photo:not(.has)', cl).forEach(n => n.remove());
    $$('.item-hidden', cl).forEach(n => n.remove());
    $$('.r-tags', cl).forEach(n => { if (!n.textContent.trim()) n.remove(); });       // 没有照片时的占位框不进 .doc
    $$('.line,.c-line', cl).forEach(n => { if (!n.textContent.trim()) n.remove(); });
    const serif = ['song', 'siyuan', 'kai', 'fang', 'mix', 'en'].includes(s.font);
    const face = { kai: 'KaiTi', fang: 'FangSong', en: '"Times New Roman",SimSun', arial: 'Arial,"Microsoft YaHei"', calibri: 'Calibri,"Microsoft YaHei"' }[s.font] || (serif ? 'SimSun' : '"Microsoft YaHei"');
    $$('a', cl).forEach(a => {                          // .doc 里没有 CSS 伪元素，括号网址直接写进文字
      const h = a.getAttribute('href') || '', paren = C.linkShowParen(a.getAttribute('data-u') || '', s.url, a.textContent, h);
      if (paren) a.textContent += ' (' + C.shortUrl(h) + ')';
    });
    const center = s.head === 'center' || s.head === 'rule';
    $$('.bul', cl).forEach(ul => { ul.style.cssText = 'margin:0;padding-left:16px'; });
    $$('.line', cl).forEach(l => {
      const t = document.createElement('table'); t.style.cssText = 'width:100%;border-collapse:collapse'; const tr = t.insertRow();
      [...l.children].forEach((k, i) => { const td = tr.insertCell(); td.innerHTML = k.innerHTML; td.style.cssText = 'padding:0;' + (i ? 'text-align:right;white-space:nowrap;' : '') + (k.classList.contains('i-title') ? 'font-weight:bold;' : ''); });
      l.replaceWith(t);
    });
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${C.escHtml(fname())}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
<style>@page{size:${paperOf().css};margin:${s.mg}mm}body{font-family:${face};font-size:${s.fs}pt;line-height:${s.lh}}h1{font-size:${s.ns}pt;margin:0;text-align:${center ? 'center' : 'left'}}
.c-line{text-align:${center ? 'center' : 'left'}}.sec-title{font-weight:bold;font-size:${(s.fs * 1.12).toFixed(1)}pt;color:${s.accent};border-bottom:1px solid ${s.accent};margin:${s.sg}mm 0 ${s.ig}mm}</style></head><body>${cl.innerHTML}</body></html>`;
    download(resumeFname() + '.doc', '﻿' + html, 'application/msword');
    toast('已导出 .doc（Word 版是简化排版；要和预览一模一样请导出 PDF）');
  }
  function exportPdf() {
    const old = document.title; document.title = resumeFname();
    toast(pagesNow() > 1 ? '在打印窗口里选「另存为 PDF」，并取消勾选「页眉和页脚」（超过一页时浏览器会印上日期、网址和页码）' : '在打印窗口里选「另存为 PDF」即可，简历之外的东西（日期、网址、页码）不会印出来');
    setTimeout(() => { window.print(); document.title = old; }, 400);
  }

  /* ================= 证件照 ================= */
  function loadPhoto(file) {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 700 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        model.photo = cv.toDataURL('image/jpeg', 0.88); if (model.style.photo === 'none') model.style.photo = 'rect'; commit(false); applyStyle(); scheduleMeasure(); setTimeout(openCrop, 60);       // 上传后顺手让你裁一下，不想裁点取消
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  /* 裁剪：照片完整显示，上面有一个可以拖动、拖角缩放的裁剪框；比例可以锁定（常用证件照比例）、自定义，或选「自由」。
   * 弹窗高度不超过屏幕，不需要上下滚动。选定的比例同时决定简历里照片框的形状 */
  const CROP_PRESETS = [['自由', 0], ['5:7　1 寸／2 寸', 5 / 7], ['33:48　小 2 寸', 33 / 48], ['3:4', 3 / 4], ['1:1', 1]];
  function openCrop() {
    if (!model.photo) return toast('先上传一张照片');
    const circle = model.style.photo === 'circle';
    const img = new Image();
    img.onload = () => {
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const maxW = Math.max(160, Math.min(320, window.innerWidth - 90)), maxH = Math.max(150, Math.min(300, window.innerHeight - 340));
      const k = Math.min(maxW / iw, maxH / ih, 1), B = { w: Math.round(iw * k), h: Math.round(ih * k) };
      let ratio = circle ? 1 : (model.style.pr || 0.7), rect = C.cropInitial(B, ratio), custom = !circle && !CROP_PRESETS.some(p => p[1] && Math.abs(p[1] - ratio) < 0.004);
      modal(`<h2>裁剪证件照</h2>
<p class="expl">拖动框内可以移动位置，拖四个角可以调整大小。${circle ? '照片形状是「圆形」，比例固定为 1:1。' : '裁剪比例也会决定简历里照片框的形状。'}</p>
<div id="crop-stage" class="crop-stage" style="width:${B.w}px;height:${B.h}px"><img id="crop-img" alt="" draggable="false"><div id="crop-frame" class="crop-frame${circle ? ' circle' : ''}"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div>
${circle ? '' : `<div class="chips" id="crop-chips">${CROP_PRESETS.map((p, n) => `<button type="button" class="btn sm" data-n="${n}">${p[0]}</button>`).join('')}<button type="button" class="btn sm" data-n="c">自定义</button></div>
<div class="row" id="crop-custom" hidden>宽 <input id="crop-cw" type="number" min="1" step="0.1" value="3" style="width:64px"> ： 高 <input id="crop-ch" type="number" min="1" step="0.1" value="4" style="width:64px"> <button type="button" class="btn sm" id="crop-cok">应用</button></div>`}
<p class="hint" id="crop-info"></p>`,
        [['取消'], ['确定裁剪', () => {
          const sx = rect.x / k, sy = rect.y / k, sw = rect.w / k, sh = rect.h / k, scale = Math.min(1, 640 / Math.max(sw, sh));
          const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(sw * scale)); cv.height = Math.max(1, Math.round(sh * scale));
          const cx = cv.getContext('2d'); if (!cx) { toast('这个浏览器不支持裁剪，请换 Chrome、Edge 或 Safari'); return false; }
          cx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
          model.photo = cv.toDataURL('image/jpeg', 0.9); Object.assign(model.style, { pz: 1, px: 50, py: 50 });
          if (!circle) model.style.pr = +(rect.w / rect.h).toFixed(4);
          commit(false); applyStyle(); scheduleMeasure(); toast('已裁剪（可按 Ctrl+Z 撤回）');
        }, 'primary']]);
      const stage = $('#crop-stage'), fr = $('#crop-frame'); $('#crop-img').src = model.photo;
      const info = () => { const r = rect.w / rect.h; $('#crop-info').textContent = `裁剪框 ${Math.round(rect.w / k)} × ${Math.round(rect.h / k)} 像素，宽高比约 ${r >= 1 ? r.toFixed(2) + ' : 1' : '1 : ' + (1 / r).toFixed(2)}`; };
      const draw = () => { fr.style.left = rect.x + 'px'; fr.style.top = rect.y + 'px'; fr.style.width = rect.w + 'px'; fr.style.height = rect.h + 'px'; info(); };
      const mark = () => { $$('#crop-chips button').forEach(b => { const n = b.dataset.n; b.classList.toggle('active', n === 'c' ? custom : (!custom && (ratio ? Math.abs(CROP_PRESETS[+n][1] - ratio) < 0.004 : +n === 0))); }); };
      const setRatio = r => {                         // 换比例：以当前框的中心为准，尽量保持大小
        ratio = r; if (!r) return;
        let w = rect.w, h = w / r; if (h > rect.h) { h = rect.h; w = h * r; }
        const cx0 = rect.x + rect.w / 2, cy0 = rect.y + rect.h / 2; rect = C.cropMove({ x: cx0 - w / 2, y: cy0 - h / 2, w, h }, 0, 0, B);
      };
      draw(); mark();
      let drag = null;
      stage.onpointerdown = e => { const h = e.target.dataset && e.target.dataset.h; if (!h && !fr.contains(e.target)) return; drag = { x: e.clientX, y: e.clientY, r: { ...rect }, h }; stage.setPointerCapture && stage.setPointerCapture(e.pointerId); e.preventDefault(); };
      stage.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; rect = drag.h ? C.cropResize(drag.r, drag.h, dx, dy, B, ratio || 0, 24) : C.cropMove(drag.r, dx, dy, B); draw(); };
      stage.onpointerup = stage.onpointercancel = () => { drag = null; };
      $$('#crop-chips button').forEach(b => { b.onclick = () => {
        if (b.dataset.n === 'c') { custom = true; $('#crop-custom').hidden = false; mark(); return; }
        custom = false; $('#crop-custom').hidden = true; setRatio(CROP_PRESETS[+b.dataset.n][1]); draw(); mark();
      }; });
      const cok = $('#crop-cok'); if (cok) cok.onclick = () => { const w = parseFloat($('#crop-cw').value), h = parseFloat($('#crop-ch').value); if (!(w > 0 && h > 0) || w / h < 0.2 || w / h > 5) return toast('宽高比需要在 1:5 到 5:1 之间'); custom = true; setRatio(w / h); draw(); mark(); };
    };
    img.src = model.photo;
  }

  /* ================= 初始化 ================= */
  function initPanels() {
    $$('#nav button[data-tab]').forEach(b => b.onclick = () => {
      $$('#nav button[data-tab]').forEach(x => x.classList.toggle('active', x === b));
      $$('.tabpane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab));
      document.body.dataset.tab = b.dataset.tab;
    });
    document.body.dataset.tab = 'home';
    // 样式库筛选
    // 自由组合
    const dims = $('#dims');
    Object.entries(S.DIMS).forEach(([k, [label, opts]]) => {
      const key = k;
      const lab = el('label', 'ctl', `<span>${label}</span>`), sel = el('select');
      sel.dataset.k = key; opts.forEach(([v, n]) => { const o = el('option', null, n); o.value = v; sel.appendChild(o); });
      sel.onchange = () => setStyle({ [key]: sel.value });
      lab.appendChild(sel); (document.querySelector(`[data-dim="${key}"]`) || dims).appendChild(lab);
    });
    const ar = $('#accent-row');
    S.ACCENTS.forEach(c => { const s = el('div', 'swatch'); s.style.background = c; s.dataset.c = c; s.title = c; s.onclick = () => setStyle({ accent: c }); ar.appendChild(s); });
    const ci = document.createElement('input'); ci.type = 'color'; ci.title = '自定义颜色'; ci.value = '#2f8f6b';
    ci.oninput = () => { model.style.accent = ci.value; model.style.preset = ''; applyStyle(); scheduleSave(); }; ci.onchange = () => commit(false); ar.appendChild(ci);
    $$('[data-density]').forEach(b => b.onclick = () => { Object.assign(model.style, S.DENSITY[b.dataset.density]); commit(false); applyStyle(); scheduleMeasure(); });
    const sliders = { 'r-fs': 'fs', 'r-lh': 'lh', 'r-mg': 'mg', 'r-sg': 'sg', 'r-ig': 'ig', 'r-ns': 'ns', 'r-i1': 'ind1', 'r-i2': 'ind2', 'r-ps': 'ps' };
    Object.entries(sliders).forEach(([id, key]) => {
      const e = $('#' + id);
      e.oninput = () => { model.style[key] = parseFloat(e.value); applyStyle(); scheduleSave(); scheduleMeasure(); };
      e.onchange = () => commit(false);
    });
    // 导入
    const dz = $('#dropzone'), fi = $('#file-input');
    dz.onclick = () => fi.click();
    fi.onchange = () => { if (fi.files[0]) importFile(fi.files[0]); fi.value = ''; };
    ['dragover', 'dragenter'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
    document.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) importFile(f); });
    $('#btn-paste-import').onclick = () => { const t = $('#paste-text').value.trim(); if (!t) return toast('先粘贴内容'); if (/^\s*[{]|^---\s*\n|^##\s/m.test(t)) applyImported(C.parseAny(t), '粘贴内容'); else importPlainText(t, '粘贴内容'); };
    $('#btn-sample').onclick = () => { const m = C.parseMd(SAMPLE.campus); m.style = { ...model.style }; replaceModel(m, '载入示例'); };
    $('#btn-blank').onclick = () => modal('<h2>空白简历：选一个起点</h2><p class="hint">只是预设几个板块，之后都能改名、增删和调整顺序。</p>', [['取消'],
      ['在校生／应届生', () => { const m = blankFor('campus'); m.style = { ...model.style }; replaceModel(m, '新建空白简历（教育、实习、项目）'); }],
      ['有工作经验', () => { const m = blankFor('social'); m.style = { ...model.style }; replaceModel(m, '新建空白简历（工作、项目、教育）'); }, 'primary']]);
    $('#btn-photo').onclick = () => $('#photo-input').click();
    $('#photo-input').onchange = e => { if (e.target.files[0]) loadPhoto(e.target.files[0]); e.target.value = ''; };
    $('#btn-photo-crop').onclick = () => openCrop();
    $('#r-photo').onclick = () => {
      const ph = $('#r-photo');
      if (ph.classList.contains('empty')) return $('#photo-input').click();
      if (!ph.classList.contains('has')) return;
      modal(`<h2>证件照</h2><div class="todo"><div class="acts"><button id="pm-new" class="act"><b>更换照片</b><span>重新选一张</span></button><button id="pm-crop" class="act"><b>重新裁剪</b><span>调整裁剪范围和比例</span></button><button id="pm-del" class="act"><b>删除照片</b><span>可以按 Ctrl+Z 撤回</span></button></div></div>`, [['关闭']]);
      $('#pm-new').onclick = () => { closeModal(); $('#photo-input').click(); };
      $('#pm-crop').onclick = () => { closeModal(); openCrop(); };
      $('#pm-del').onclick = () => { closeModal(); model.photo = null; commit(false); applyStyle(); scheduleMeasure(); toast('已删除照片（可按 Ctrl+Z 撤回）'); };
    };
    $('#btn-photo-del').onclick = () => { model.photo = null; commit(false); applyStyle(); scheduleMeasure(); };
  }
  function initTopbar() {
    $$('#btn-undo, #btn-redo, .fmt .btn, #btn-add-section, #btn-fit').forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));
    $('#btn-undo').onclick = undo; $('#btn-redo').onclick = redo;
    $('#btn-save').onclick = doSave;
    $('#btn-bold').onclick = () => fmt('bold'); $('#btn-italic').onclick = () => fmt('italic');
    $('#btn-link').onclick = linkSel; $('#btn-clear').onclick = clearFmt;
    $('#btn-size-up').onclick = () => sizeDelta(0.5); $('#btn-size-down').onclick = () => sizeDelta(-0.5);
    $('#btn-add-section').onclick = () => {
      model.sections.push(C.newSection('新板块')); commit();
      const t = $$('#r-sections .sec-title').pop();
      if (t) { if (t.scrollIntoView) t.scrollIntoView({ block: 'center' }); t.focus(); const r = document.createRange(); r.selectNodeContents(t); getSelection().removeAllRanges(); getSelection().addRange(r); }
    };
    $('#btn-add-links').onclick = () => {
      const s = C.newSection('作品与链接');
      s.bullets.push(C.mdToHtml('GitHub：[github.com/你的用户名](https://github.com/你的用户名)'), C.mdToHtml('作品集：[你的作品集名称](https://example.com)'));
      model.sections.push(s); commit();
      toast('已添加「作品与链接」：改文字后，选中文字点顶栏「↗」换成你的网址；想让纸质版也看到地址，到「样式」里把「链接显示」改成「后面附网址」');
    };
    $('#btn-fit').onclick = fitOnePage; $('#btn-check').onclick = showCheck; $('#btn-order').onclick = openOrder; $('#btn-strength').onclick = openStrength; $('#btn-role-skills').onclick = openRoleSkills; $('#btn-bold-lead').onclick = boldLeadAll; 
    $('[data-menu=export]').onclick = e => { e.stopPropagation(); $('#menu-export').classList.toggle('open'); };
    document.addEventListener('click', () => $('#menu-export').classList.remove('open'));
    $('#ex-pdf').onclick = () => guardExport('pdf', exportPdf); $('#ex-doc').onclick = () => guardExport('doc', exportDoc);
    $('#ex-md').onclick = () => { download(fname() + '.md', C.toMd(model), 'text/markdown'); };
    $('#ex-json').onclick = () => { download(fname() + '.json', JSON.stringify(model, null, 2), 'application/json'); };
    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase();
      const inForm = /^(textarea|input|select)$/i.test((e.target && e.target.tagName) || '');
      if (mod && k === 'z' && !inForm) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && k === 'y' && !inForm) { e.preventDefault(); redo(); }
      else if (mod && k === 's') { e.preventDefault(); doSave(); }
      else if (e.key === 'Escape') { closeModal(); const l = $('#link-pop'); if (l) l.hidden = true; }
    });
    $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
    // 记住最后点选的经历 / 板块，给 AI「指哪打哪」用
    $('#page').addEventListener('focusin', e => {
      const it = e.target.closest('.item'), sec = e.target.closest('.sec');
      if (!sec) return;
      focus = { sec: sec.dataset.id, item: it ? it.dataset.id : null }; markFocus(); fire();
    });
    // 点链接：弹出小气泡（打开 / 修改网址 / 移除），按住 Ctrl 或 ⌘ 点击则直接打开
    const lp = document.createElement('div'); lp.id = 'link-pop'; lp.hidden = true; document.body.appendChild(lp);
    let lpA = null;
    const hideLp = () => { lp.hidden = true; lpA = null; };
    $('#page').addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a'); if (!a) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) return void window.open(a.href, '_blank', 'noopener');
      lpA = a; const r = a.getBoundingClientRect();
      const eff = C.linkShowParen(a.dataset.u, model.style.url, a.textContent, a.getAttribute('href')), same = C.linkSame(a.textContent, a.getAttribute('href'));
      lp.innerHTML = '<div class="lp-u"></div><div class="lp-b"><button type="button" data-a="open">打开</button><button type="button" data-a="edit">修改网址</button>' + (same ? '' : `<button type="button" data-a="paren" title="只改这一条链接；全部链接的统一设置在「样式」页">${eff ? '不显示网址' : '括号显示网址'}</button>`) + '<button type="button" data-a="rm">移除链接</button></div>';
      lp.querySelector('.lp-u').textContent = a.getAttribute('href') || '';
      lp.hidden = false; lp.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 280)) + 'px'; lp.style.top = (r.bottom + 6) + 'px';
    });
    lp.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !lpA) return;
      const a = lpA, fld = a.closest('[contenteditable=true]'), act = b.dataset.a, fire2 = () => fld && fld.dispatchEvent(new Event('input', { bubbles: true }));
      hideLp();
      if (act === 'open') window.open(a.href, '_blank', 'noopener');
      else if (act === 'edit') ask('链接地址', a.getAttribute('href') || 'https://', url => { if (url) { a.setAttribute('href', normUrl(url)); fire2(); } });
      else if (act === 'paren') { const eff = C.linkShowParen(a.dataset.u, model.style.url, a.textContent, a.getAttribute('href')); a.setAttribute('data-u', eff ? 'off' : 'show'); decorateLinks(fld || undefined); fire2(); toast(eff ? '这条链接不再显示网址' : '这条链接后面会用括号显示网址（导出 PDF、Word 都有）'); }
      else if (act === 'rm') { a.replaceWith(document.createTextNode(a.textContent)); fire2(); }
    });
    document.addEventListener('mousedown', e => { if (!lp.hidden && !lp.contains(e.target) && !(e.target.closest && e.target.closest('#page a'))) hideLp(); });
    $('#stage').addEventListener('scroll', hideLp);
    if (window.ResizeObserver) new ResizeObserver(scheduleMeasure).observe($('#page'));
    window.addEventListener('beforeprint', () => { const st = $('#print-style'); if (st) st.textContent = printCss(); });
    window.addEventListener('beforeunload', saveNow);
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });      // 手机上切走页面也要存
  }

  function init() {
    initPanels(); initTopbar();
    const saved = LS.get(KEY.current, null);
    setModel(saved && Array.isArray(saved.sections) ? saved : C.parseMd(SAMPLE.campus));
    hist(model, '打开时的版本');
  }

  window.App = {
    guardExport, resumeFname, C, $, $$, el, LS, clone, toast, busy, modal, closeModal, ask, copyText, download,
    get model() { return model; }, get slot() { return slot; }, doSave, paperOf, decorateLinks,
    setModel, replaceModel, commit, typed, measure, pagesNow, getFocus, getResume, syncNow, checkpoint,
    migrate, hist, freeze, saveNow, render, openImportReview, applyStyle, refreshMode, loadScript, pdfToText, exportDoc, fname, scheduleMeasure,
    onChange: f => listeners.push(f), onLayout: f => layoutListeners.push(f),
  };
  init();
})();
