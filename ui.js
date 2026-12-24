/* ui.js —— 界面层：记住上次停留的页面和折叠状态、可隐藏功能、新手指引、样式库折叠。
 * 依赖 window.App。 */
(function () {
  'use strict';
  const A = window.App; if (!A) return;
  const { $, $$, LS } = A;
  const UI = () => LS.get('rs.ui', {}) || {};
  const saveUI = patch => LS.set('rs.ui', { ...UI(), ...patch });

  const CFG = window.CVME_CONFIG || {};

  /* ---------- 侧边栏：点一个按钮展开对应内容；再点同一个按钮，内容收起，回到起始页（起始页） ---------- */
  let programmatic = false, lastTab = null;
  function openTab(t) { const b = $(`#nav button[data-tab="${t}"]`); if (b && b.style.display !== 'none') { programmatic = true; b.click(); programmatic = false; } }
  function collapseToHome() {
    $$('#nav button[data-tab]').forEach(b => b.classList.remove('active'));
    $$('.tabpane').forEach(p => p.classList.toggle('active', p.id === 'tab-home'));
    document.body.dataset.tab = 'home'; lastTab = null;
  }
  { const ab = $('#app-brand'); if (ab) { ab.addEventListener('click', collapseToHome); ab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); collapseToHome(); } }); } }   // 点左上角：回到起始页
  { const bi = $('#btn-intro'); if (bi) bi.onclick = e => { e.preventDefault(); try { sessionStorage.removeItem('rs.entered'); } catch (er) { /* 忽略 */ } A.syncNow(); location.href = location.pathname + location.search.replace(/[?&]app\b/, ''); }; }   // 回看入口页：先把手头的内容存好再刷新
  const paneOf = tab => $('#tab-' + tab);
  const foldsOf = pane => $$('details.fold', pane).filter(d => d.style.display !== 'none');
  const allBlocks = pane => $$('details.fold, details.how', pane).filter(d => d.style.display !== 'none' && !d.hidden);       // 「本页怎么用」也算一块，跟着一起展开／收起
  function setAllFolds(pane, open) { allBlocks(pane).forEach(d => { d.open = open; }); }
  $$('#nav button[data-tab]').forEach(b => b.addEventListener('click', e => {
    const real = !programmatic && (e.isTrusted || window.__cvmeRealClicks);       // 程序自动切换页面（指引、手机端等）不算
    if (real && b.dataset.tab === lastTab) return collapseToHome();
    lastTab = b.dataset.tab;
  }));
  // 每页顶部「全部展开／全部收起」
  $$('.pane-tools button[data-fold]').forEach(btn => { btn.onclick = () => setAllFolds(btn.closest('.tabpane'), btn.dataset.fold === 'open'); });

  /* 折叠块每次打开页面都是全部收起，不跨次记忆；本次浏览期间保持你展开的样子 */

  /* ---------- 左栏页面标题栏固定在顶部：滚动后加一条分隔线，没滚动时不加 ---------- */
  { const left = $('#left'); left.addEventListener('scroll', () => { $$('.pane-hd', left).forEach(h => h.classList.toggle('stuck', left.scrollTop > 4)); }, { passive: true }); }

  /* ---------- 顶栏「板块」菜单 ---------- */
  const sm = $('#btn-sec-menu'), smp = $('#menu-sec');
  sm.onclick = e => { e.stopPropagation(); const r = sm.getBoundingClientRect(); smp.style.left = Math.max(8, r.left) + 'px'; smp.style.right = 'auto'; smp.classList.toggle('open'); };
  document.addEventListener('click', () => smp.classList.remove('open'));

  /* ---------- 可隐藏的功能 ---------- */
  const FEATS = [
    ['nav-check', '检查页'], ['nav-files', '记录页'],
    ['order', '板块顺序'], ['strength', '先选强项自动排板块'], ['links', '作品与链接'], ['check', '体检'], ['notes', '面试批注'],
    ['roleskills', '按岗位类型整理技能'], ['boldlead', '要点加粗'],
    ['share', '转发给朋友'], ['feedback', '提意见'], ['kw', '关键词覆盖'], ['form', '网申逐栏复制'],
  ];
  const hidden = () => new Set(UI().hidden || []);
  function applyHidden() {
    const h = hidden();
    $$('[data-feat]').forEach(e => { e.style.display = h.has(e.dataset.feat) ? 'none' : ''; });
    const act = $('#nav button.active');
    if (act && act.style.display === 'none') $('#nav button[data-tab=import]').click();
  }
  const list = $('#feat-list');
  FEATS.forEach(([k, label]) => {
    const row = document.createElement('label'); row.className = 'feat';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !hidden().has(k);
    cb.onchange = () => { const h = hidden(); cb.checked ? h.delete(k) : h.add(k); saveUI({ hidden: [...h] }); applyHidden(); };
    row.append(cb, document.createTextNode(' ' + label)); list.appendChild(row);
  });
  applyHidden();

  /* ---------- 每页顶部「本页怎么用」 ---------- */
  const HOW = {
    import: [['已有简历', '拖入 PDF 或 Word，或粘贴文字；核对识别结果后点「导入」。'], ['没有简历', '点「空白简历」从头填写，或点「载入示例」先看效果。'], ['识别不准', '用页面下方的提示词先让 AI 整理格式，再粘贴导入。']],
    style: [['选样式', '在「样式库」选一套，不合适再换。'], ['控制页数', '放不进一页或页面偏空，点「一页适配」。'], ['微调细节', '在下方各分组调整缩进、序号、链接显示等。']],
    check: [['自查', '体检、一键整理格式，投递前过一遍。'], ['对照岗位', '粘贴岗位描述，看关键词覆盖了多少，并推荐能力标签。'], ['面试批注', '在每段经历旁写面试怎么讲，不进简历。']],
    files: [['保存', '点顶栏「保存」，或每 5 分钟自动保存一次，内容没变就不新增记录。'], ['看改动', '每条记录都写明改了哪段经历、哪几条要点，点「查看详细改动」看改前改后。'], ['恢复', '只留最近 5 条，可恢复到任意一条，恢复本身也会留下记录。']],
    settings: [['隐藏功能', '把用不到的功能收起来，随时可以恢复。'], ['备份', '定期导出备份，更换电脑或清理浏览器数据后可以恢复。']],
  };
  const howState = () => UI().how || {};
  $$('.tabpane').forEach(pane => {
    const key = pane.id.replace('tab-', ''), h = HOW[key]; if (!h) return;
    const d = document.createElement('details'); d.className = 'how'; d.open = false;       // 默认收起
    d.innerHTML = `<summary>本页怎么用</summary><ul class="how-list">${h.map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('')}</ul><div class="how-btns"><button type="button" class="how-off" data-s="page">仅本页不再显示</button><button type="button" class="how-off" data-s="all">所有页面都不再显示</button></div>`;
    if ((UI().howOffPages || {})[key]) d.hidden = true;
    d.querySelectorAll('.how-off').forEach(b => { b.onclick = () => {
      if (b.dataset.s === 'all') { saveUI({ howOff: true }); chkHow.checked = false; applyHelpPrefs(); A.toast('所有页面的「本页怎么用」都已隐藏。需要时到「设置」勾选「每页顶部显示本页怎么用」'); }
      else { saveUI({ howOffPages: { ...(UI().howOffPages || {}), [key]: true } }); d.hidden = true; A.toast('这一页的「本页怎么用」已隐藏。需要时到「设置」重新勾选「每页顶部显示本页怎么用」'); }
    }; });
    const anchor = pane.querySelector('.legend') || pane.querySelector('.lead'); (anchor || pane.querySelector('.pt')).after(d);
  });
  const chkHow = $('#chk-how'), chkQm = $('#chk-qm');
  chkHow.checked = !UI().howOff; chkQm.checked = !UI().qmOff;
  const applyHelpPrefs = () => { document.body.classList.toggle('no-how', !chkHow.checked); document.body.classList.toggle('no-qm', !chkQm.checked); };
  chkHow.onchange = () => { saveUI({ howOff: !chkHow.checked }); if (chkHow.checked) { saveUI({ howOffPages: {} }); $$('details.how').forEach(d => { d.hidden = false; }); } applyHelpPrefs(); };       // 重新勾选＝所有页面都恢复
  chkQm.onchange = () => { saveUI({ qmOff: !chkQm.checked }); applyHelpPrefs(); };
  applyHelpPrefs();

  /* ---------- 按钮说明：悬停提示 + 「?」小气泡 + 功能说明书 ---------- */
  const HELP = [
    ['#btn-fit', '一页适配', '自动调整字号、行距和间距，使内容正好铺满一页：内容过多时压缩，内容偏少时适当放开。', '例：当前 1.2 页，压缩为 1 页；当前只占 70%，放开到约 95%。压缩到极限仍超出，需要精简内容。', true],
    ['#btn-add-section', '新增板块', '在简历末尾添加一个新板块，如「获奖情况」「作品」，标题可自行修改。', '', false],
    ['#btn-order', '调整板块顺序', '自行决定板块先后：希望对方先看到的放在前面。调整后顺序会被固定，体检和 AI 不会再改动。', '例：学历突出的把「教育经历」放最前；实习突出的把实习放前面。', false],
    ['#btn-strength', '先选强项，自动排板块', '选择最想突出的内容（学历、经历、项目或技能），对应板块会排到最前并固定顺序。', '', false],
    ['#btn-add-links', '作品与链接', '添加用于放置 GitHub、作品集、个人主页的板块。', '例：添加后改成自己的名称，再选中文字，点顶栏的 ↗ 填入网址。', false],
    ['#btn-check', '体检', '按本地规则检查常见问题：缺少联系方式、要点过长、空话、缺少结果、超出一页等。不使用 AI，不上传内容。', '例：提示“3 条要点只写了职责，没写结果”，回去补充数据。', true],
    ['#btn-md-prompt-zh', '复制整理提示词', '简历格式混乱、识别不准时使用：把提示词连同你的简历发给任意 AI，它会按本工具能读取的 Markdown 格式回复，再粘贴回「导入」。提示词里带有完整的格式模板。', '', true],
    ['#btn-md-template', '下载 Markdown 模板', '下载一份覆盖教育、实习、工作、项目、校园、科研、竞赛、技能、证书、荣誉的模板，自己照着填，再用「导入」读进来。', '', false],
    ['#btn-md-interview', '复制「让 AI 采访我」提示词', '还没有简历时用：发给 AI 后，它会一次问一个问题，问完按 CV Me 的格式输出，再粘贴回导入页。', '', false],
    ['#btn-photo-crop', '裁剪证件照', '拖动、缩放照片；可选常用证件照比例，或自定义宽高比。裁剪比例同时决定简历中照片框的形状。', '', false],
    ['#btn-bold-num', '数字加粗（开／关）', '把经历要点里的成果数字（如 200+、12%、3 条）加粗；年份和日期不加。再点一次取消。可撤回。', '', false],
    ['#btn-notes', '显示／隐藏面试批注', '在简历右侧显示每段经历的讲述稿，形式类似 Word 批注。仅自己可见，不会出现在导出的简历中。', '支持分点，每点可再分段。', true],
    ['#btn-role-skills', '按岗位类型整理技能', '选择岗位类型（如运营、后端、设计），按该岗位常见的分类列出技能条目，内容自行填写。', '', false],
    ['#btn-bold-lead', '要点概括加粗（开／关）', '再点一次取消。将「概括：详细描述」形式的要点，冒号前的概括部分加粗，便于快速扫读。', '', false],
    ['#btn-kw', '分析岗位关键词', '不使用 AI：从岗位描述中提取关键词，统计简历覆盖了几个，并标出未覆盖的。', '', true],
    ['#btn-clear-all', '清除本机数据', '清除这个浏览器里保存的全部内容（简历、修改记录、界面设置），下次打开是全新状态。需要连续确认两次，清除后无法恢复，建议先备份。', '在公用电脑上用完后使用。', true],
    ['#btn-share', '转发给朋友', '复制一段介绍和网址发给朋友；手机上会直接调起系统分享。', '', false],
    ['#btn-feedback2', '提意见 / 报问题', '向作者反馈遇到的问题或想要的功能，联系方式选填。默认附带浏览器和页面信息，不包含简历内容。', '', true],
  ];
  const pageName = { import: '导入', style: '样式', check: '检查', files: '记录', settings: '设置', about: '关于作者' };
  const hp = document.createElement('div'); hp.id = 'help-pop'; hp.hidden = true; document.body.appendChild(hp);
  document.addEventListener('mousedown', e => { if (!hp.hidden && !hp.contains(e.target) && !e.target.classList.contains('qm')) hp.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hp.hidden = true; });
  const showHelp = (el, name, text, eg) => {
    const r = el.getBoundingClientRect();
    hp.innerHTML = `<b></b><p></p>${eg ? '<p class="eg"></p>' : ''}`;
    hp.querySelector('b').textContent = name; hp.querySelector('p').textContent = text; if (eg) hp.querySelector('.eg').textContent = eg;
    hp.hidden = false; hp.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 300)) + 'px';
    hp.style.top = Math.min(r.bottom + 6, window.innerHeight - hp.offsetHeight - 8) + 'px';
  };
  /* 「?」和悬停提示只在能补充新信息时才出现：说明文字如果只是把卡片上的标题和副标题换个说法重复一遍，就不显示，免得点开后和卡片上看到的一样 */
  const norm = t => String(t || '').replace(/[\s，。；：、！？（）()「」“”"'·.,;:!?\-—…]/g, '');
  const chars = t => new Set(norm(t));
  const overlap = (a, b) => { const A = chars(a), B = chars(b); if (!B.size) return 1; let n = 0; B.forEach(c => { if (A.has(c)) n++; }); return n / B.size; };       // B 里的字有多少已经出现在 A 里
  const hasExtra = (el, text, eg) => {
    if (eg) return true;                                                  // 有「例：…」「注意：…」之类的补充，一定显示
    const shown = (el.querySelector('b') ? el.querySelector('b').textContent : '') + (el.querySelector('span') ? el.querySelector('span').textContent : '');
    const have = chars(shown); let added = 0; chars(text).forEach(c => { if (!have.has(c)) added++; });       // 说明里出现了多少卡片上没有的字
    return added > 14;                                                    // 新增的字很少，说明只是把卡片上的话换个说法重复一遍，不需要「?」
  };
  HELP.forEach(([sel, name, text, eg, extra]) => {
    const el = $(sel); if (!el) return;
    if (el.classList.contains('act')) {
      if (extra === false || (extra !== true && !hasExtra(el, text, eg))) { el.classList.add('no-qm-item'); return; }
      el.classList.add('has-qm');
      const q = document.createElement('i'); q.className = 'qm'; q.textContent = '?'; q.tabIndex = 0; q.title = '查看补充说明';
      q.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); showHelp(q, name, text, eg); });
      el.appendChild(q);
    } else el.title = text + (eg ? '　' + eg : '');                 // 卡片按钮不再加悬停提示（跟「?」重复）；顶栏等没有卡片的按钮才用悬停提示
  });
  /* ---------- 功能说明书 ---------- */
  function openManual() {
    const rows = HELP.map(([sel, name, text, eg]) => { const el = $(sel); const pane = el && el.closest('.tabpane'); return { sel, name, text, eg, page: pane ? pageName[pane.id.replace('tab-', '')] : '顶部菜单' }; });
    A.modal(`<h2>功能说明书</h2><input id="man-q" type="text" placeholder="搜索功能，如：一页、链接、面试"><div id="man-list"></div>`, [['关闭', null, 'primary']], { wide: true });
    const draw = q => {
      const list = $('#man-list'); list.innerHTML = ''; let last = '';
      rows.filter(r => !q || (r.name + r.text + r.eg + r.page).includes(q)).forEach(r => {
        if (r.page !== last) { const h = document.createElement('h4'); h.textContent = r.page; list.appendChild(h); last = r.page; }
        const d = document.createElement('div'); d.className = 'man-row';
        d.innerHTML = '<div class="man-t"><b></b><button type="button" class="btn sm">去试试</button></div><p></p><p class="eg"></p>';
        d.querySelector('b').textContent = r.name; d.querySelector('p').textContent = r.text; d.querySelector('.eg').textContent = r.eg || ''; if (!r.eg) d.querySelector('.eg').remove();
        d.querySelector('button').onclick = () => {
          const el = $(r.sel); A.closeModal(); if (!el) return;
          if (!el.closest('.tabpane')) return A.toast('这个功能在顶部「板块 ▾」菜单里');
          const pane = el.closest('.tabpane'); if (pane) openTab(pane.id.replace('tab-', ''));
          if (el.offsetParent === null && el.style.display === 'none') return A.toast('这个功能被你隐藏了，可以在「设置」里重新打开');
          setTimeout(() => { el.scrollIntoView && el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2200); }, 50);
        };
        list.appendChild(d);
      });
      if (!list.children.length) list.innerHTML = '<p class="hint">没有找到相关功能，换个词试试。</p>';
    };
    draw(''); $('#man-q').oninput = e => draw(e.target.value.trim()); setTimeout(() => $('#man-q') && $('#man-q').focus(), 30);
  }
  $('#btn-manual').onclick = openManual;

  /* ---------- 关于作者：简介和联系邮箱（内容在 config.js 的 author 里改） ---------- */
  { const au = CFG.author || {}, box = $('#about-author');
    if (!au.name && !au.intro && !au.email) box.style.display = 'none';
    else {
      $('#au-name').textContent = au.name ? '作者：' + au.name : ''; $('#au-name').style.display = au.name ? '' : 'none';
      $('#au-intro').textContent = au.intro || ''; $('#au-intro').style.display = au.intro ? '' : 'none';
      if (au.email) {
        const a = document.createElement('a'); a.href = 'mailto:' + au.email; a.textContent = au.email; $('#au-mail').appendChild(a);
        $('#btn-copy-mail').onclick = () => A.copyText(au.email).then(ok => A.toast(ok ? '邮箱已复制' : '复制失败，请手动选中复制'));
      } else $('#au-mail-box').style.display = 'none';
    } }

  /* ---------- 清除本机数据：先说明后果→可顺手备份→再确认一次（输入「清除」二字）→冻结自动保存→清空→刷新 ---------- */
  function openClearAll() {
    const keys = () => { const r = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^rs\./.test(k)) r.push(k); } return r; };
    A.modal(`<h2>清除本机数据？</h2>
<p class="expl">将清除这个浏览器里保存的全部内容：</p>
<ul class="expl"><li>当前简历（含证件照）</li><li>全部修改记录</li><li>界面设置，以及旧版本留下的其他数据</li></ul>
<p class="expl"><b>清除后无法恢复。</b>这些内容只保存在你的浏览器里，我们没有备份。</p>
<div class="todo"><div class="acts"><button id="cl-backup" class="act"><b>先导出一份备份</b><span>下载全部数据，之后可在「设置」里恢复</span></button></div></div>`,
      [['取消'], ['继续，下一步', () => { setTimeout(step2, 0); }, 'primary']]);
    $('#cl-backup').onclick = () => $('#btn-backup').click();
    function step2() {
      A.modal(`<h2>再确认一次</h2>
<p class="expl">请输入「<b>清除</b>」两个字，确认你真的要清除。</p>
<div class="todo"><input id="cl-in" type="text" placeholder="输入：清除" autocomplete="off"></div>
<p class="hint warn">点击后立即清除，页面会重新加载。</p>`,
        [['取消'], ['永久清除', () => {
          if ($('#cl-in').value.trim() !== '清除') { A.toast('请先输入「清除」两个字'); return false; }
          A.freeze();                                                // 停掉自动保存，免得页面里的内容又被存回去
          keys().forEach(k => localStorage.removeItem(k));
          try { sessionStorage.clear(); } catch (e) { /* 忽略 */ }
          location.reload();
        }, 'primary']]);
      setTimeout(() => $('#cl-in') && $('#cl-in').focus(), 30);
    }
  }
  $('#btn-clear-all').onclick = openClearAll;

  /* ---------- 转发给朋友 / 赞赏 ---------- */
  const SITE = 'https://braveguyisme.github.io/CV-Me/';
  const shareUrl = () => (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : SITE);
  const shareText = () => `推荐一个简历排版工具 CV Me：简历只保存在你自己的浏览器里，导出 PDF／Word 就能用。可以导入旧简历、选样式、一页适配，还能自查和对照岗位。\n${shareUrl()}`;
  let donateOk = false;
  const probe = new Image();       // 赞赏码图片放在网站同目录的 donate.png；没有这张图就不显示赞赏入口
  probe.onload = () => { donateOk = true; $('#btn-donate').hidden = false; };
  const DONATE_SRC = 'donate.png';
  probe.src = DONATE_SRC;
  async function doShare() {
    const text = shareText();
    if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) { try { await navigator.share({ title: 'CV Me 简历工具', text: text.split('\n')[0], url: shareUrl() }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    A.modal(`<h2>转发给朋友</h2><p class="hint">下面这段话可以直接发到微信群、朋友圈、小红书或 QQ。</p><textarea id="sh-text" rows="5" readonly></textarea>`,
      [['关闭'], ['复制这段话', () => { A.copyText(text).then(ok => A.toast(ok ? '已复制，去粘贴给朋友吧' : '复制失败，请手动选中复制')); return false; }, 'primary']]);
    $('#sh-text').value = text;
  }
  /* 赞赏弹窗：固定一句，有点幽默但不低声下气；不写「免费」「不影响功能」这类承诺（商业模式还没定） */
  function openDonate() {
    if (!donateOk) return A.toast('还没有放赞赏码');
    A.modal(`<h2>投喂区</h2><p class="hint">投喂前请确认：你的简历已经排成一页。</p><div style="text-align:center"><img src="${DONATE_SRC}" alt="赞赏码" style="max-width:260px;width:100%;border-radius:10px"></div><p class="hint" style="text-align:center;margin-top:10px">不扫也没关系，转发给朋友同样是很大的支持。</p>`, [['关闭', null, 'primary']]);
  }
  $('#btn-share').onclick = doShare; $('#ex-share').onclick = doShare; $('#btn-donate').onclick = openDonate;
  const chkNudge = $('#chk-nudge'); chkNudge.checked = !UI().nudgeOff;
  chkNudge.onchange = () => saveUI({ nudgeOff: !chkNudge.checked });
  // 导出之后给一条很轻的提示：每次打开页面最多一次，可以点「不再提示」
  let nudged = false; const nd = document.createElement('div'); nd.id = 'nudge'; nd.hidden = true; document.body.appendChild(nd);
  const nudge = () => {
    if (nudged || UI().nudgeOff) return; nudged = true;
    nd.innerHTML = `<div class="nd-t">导出好了。觉得好用的话，转发给需要的朋友吧</div><div class="nd-b"><button type="button" data-a="share">转发给朋友</button>${donateOk ? '<button type="button" data-a="donate">赞赏</button>' : ''}<button type="button" data-a="never">不再提示</button><button type="button" data-a="x" title="关闭">×</button></div>`;
    nd.hidden = false; clearTimeout(nd.__t); nd.__t = setTimeout(() => { nd.hidden = true; }, 12000);
  };
  nd.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; nd.hidden = true; const a = b.dataset.a; if (a === 'share') doShare(); else if (a === 'donate') openDonate(); else if (a === 'never') { saveUI({ nudgeOff: true }); chkNudge.checked = false; A.toast('好的，不再提示。设置里可以重新打开'); } });
  ['#ex-pdf', '#ex-doc', '#ex-txt', '#ex-md'].forEach(sel => { const b = $(sel); if (b) b.addEventListener('click', () => setTimeout(nudge, 2500)); });

  /* ---------- 提意见 / 报问题 ---------- */
  const VERSION = '2026-11-26';
  function openFeedback() {
    const types = ['遇到问题', '功能建议', '用着顺手', '其他'];
    A.modal(`<h2>提意见 / 报问题</h2><p class="hint">哪里不顺、哪里看不懂、想要什么功能，都可以写。作者会逐条看。</p>
<div class="chips" id="fb-types">${types.map((t, i) => `<button type="button" class="${i ? '' : 'active'}">${t}</button>`).join('')}</div>
<textarea id="fb-msg" rows="6" placeholder="例如：导入我的 PDF 后，板块被分错了；或者希望能……"></textarea>
<label class="field">联系方式（选填，方便作者回复你）<input id="fb-contact" type="text" placeholder="微信号、邮箱或小红书号"></label>
<label class="check"><input type="checkbox" id="fb-env" checked> 附带浏览器、屏幕大小和当前所在页面（<b>不包含你的简历内容</b>），方便排查问题</label>`,
      [['取消'], ['提交', () => { submitFeedback(); return false; }, 'primary']]);
    $$('#fb-types button').forEach(b => { b.onclick = () => $$('#fb-types button').forEach(x => x.classList.toggle('active', x === b)); });
    setTimeout(() => $('#fb-msg') && $('#fb-msg').focus(), 30);
  }
  async function submitFeedback() {
    const msg = $('#fb-msg').value.trim(); if (!msg) return A.toast('先写点内容吧');
    const type = ($('#fb-types .active') || {}).textContent || '其他', contact = $('#fb-contact').value.trim();
    const act = $('#nav button.active'), env = $('#fb-env').checked ? [`版本 ${VERSION}`, `页面 ${act ? act.textContent.trim() : ''}`, `屏幕 ${innerWidth}×${innerHeight}`, navigator.userAgent, `A4 ${A.pagesNow()} 页`].join('\n') : '';
    const body = new URLSearchParams({ 'form-name': 'feedback', 'bot-field': '', type, message: msg, contact, env }).toString();
    const plain = `【${type}】${msg}${contact ? '\n联系方式：' + contact : ''}${env ? '\n\n' + env : ''}`;
    A.busy('正在提交 …');
    try {
      if (!/^https?:$/.test(location.protocol)) throw new Error('local');
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (!r.ok) throw new Error('http ' + r.status);
      A.busy(''); A.closeModal(); A.toast('已提交，谢谢你的反馈');
    } catch (e) {
      A.busy(''); const ok = await A.copyText(plain);
      A.modal(`<h2>没能直接提交</h2><p>${ok ? '你写的内容已经复制好了，' : ''}可以把下面这段发给作者（微信、小红书私信都行）：</p><textarea id="fb-plain" rows="7" readonly></textarea>`, [['关闭', null, 'primary']]);
      $('#fb-plain').value = plain;
    }
  }
  $('#btn-feedback').onclick = openFeedback; $('#btn-feedback2').onclick = openFeedback;

  /* ---------- 新手指引 ---------- */
  const G = $('#guide');
  const STEPS = [
    { tab: 'home', t: '第 1 步：导入简历', d: '点击左侧「导入」，上传 PDF 或 Word；没有简历，可选「空白简历」或「载入示例」。简历只保存在你的浏览器中，网站只统计访问与功能使用，不收集简历内容。' },
    { tab: 'check', t: '第 2 步：自查与对照岗位（可选）', d: '在「检查」页做体检，或粘贴招聘描述，看关键词覆盖了多少。' },
    { tab: 'style', t: '第 3 步：选样式并导出', d: '在「样式」页选一套样式；直接点击右侧简历上的文字即可编辑；完成后点右上角「导出」，选择 PDF 或 Word。' },
  ];
  let gi = 0;
  function drawGuide() {
    const s = STEPS[gi];
    G.hidden = false; if (s.tab === 'home') collapseToHome(); else openTab(s.tab);
    G.innerHTML = `<div class="g-n">新手指引 ${gi + 1}/${STEPS.length}</div><b>${s.t}</b><p>${s.d}</p>
      <div class="g-row"><label><input type="checkbox" id="g-never"> 不再提示</label><span class="sp"></span>
      <button class="g-b" id="g-skip">跳过</button>${gi ? '<button class="g-b" id="g-prev">上一步</button>' : ''}<button class="g-b main" id="g-next">${gi === STEPS.length - 1 ? '完成' : '下一步'}</button></div>`;
    $('#g-next').onclick = () => { if (gi === STEPS.length - 1) return closeGuide(true); gi++; drawGuide(); };
    $('#g-skip').onclick = () => closeGuide(false);
    const pv = $('#g-prev'); if (pv) pv.onclick = () => { gi--; drawGuide(); };
  }
  function closeGuide(done) {
    const never = $('#g-never'); G.hidden = true;
    if (done || (never && never.checked)) saveUI({ guideDone: true });
    collapseToHome();
  }
  G.addEventListener('keydown', e => { if (e.key === 'Escape') closeGuide(false); });
  $('#btn-guide').onclick = () => { gi = 0; drawGuide(); };
  $('#ex-all').onclick = () => $('#btn-backup').click();

  /* ---------- 名称后面带着职位／简介的经历：一键拆到「职位」栏（导入时已自动做过，这个给已经导入的简历用） ---------- */
  $('#btn-split-role').onclick = () => {
    const next = A.clone(A.model), n = A.C.splitTitleRoles(next);
    if (!n) return A.toast('没有找到需要拆分的经历（名称后面带「｜」、大空格，或「名称（网址） 简介」，且职位栏为空的才会拆）');
    A.replaceModel(next, '拆分名称里的职位／简介');
    A.toast(`已拆分 ${n} 段经历，名称后面的职位／简介移到了职位栏（可 Ctrl+Z 撤回）`);
  };

  /* ---------- 整理成 Markdown：复制提示词给别的 AI／下载模板自己填 ---------- */
  const mdSel = $('#md-scene');
  A.C.MD_SCENES.forEach(x => { const o = document.createElement('option'); o.value = x.key; o.textContent = x.name; mdSel.appendChild(o); });
  const mdDesc = () => { $('#md-scene-desc').textContent = A.C.mdScene(mdSel.value).desc; };
  mdSel.onchange = mdDesc; mdDesc();
  $('#btn-md-prompt-zh').onclick = () => A.copyText(A.C.mdImportPrompt('zh', '', mdSel.value)).then(r => A.toast(r ? '已复制。发给 AI 时，把你的简历贴在提示词最后' : '复制失败，请手动复制'));
  $('#btn-md-interview').onclick = () => A.copyText(A.C.mdInterviewPrompt(mdSel.value)).then(r => A.toast(r ? '已复制。直接发给 AI，它会一个一个问你问题' : '复制失败，请手动复制'));
  $('#btn-md-template').onclick = () => { A.download('CV-Me-简历模板-' + A.C.mdScene(mdSel.value).name.replace(/[（(].*$/, '') + '.md', A.C.mdScene(mdSel.value).tpl, 'text/markdown'); A.toast('已下载模板，照着填好后用「导入」页导入'); };
  $('#btn-md-show').onclick = () => { const t = A.C.mdScene(mdSel.value).tpl; A.modal(`<h2>${A.C.mdScene(mdSel.value).name} 模板</h2><pre class="ats">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`, [['复制模板', () => { A.copyText(t).then(r => A.toast(r ? '已复制' : '复制失败')); return false; }], ['关闭', null, 'primary']], { wide: true }); };

  /* ---------- 启动：恢复页面，或首次打开显示指引 ---------- */
  /* 已经动手用过（导入、编辑、样式调整都会留下修改时间）就不再弹指引；正开着指引时一开始编辑也自动收起。想重看到「设置」里点「重看新手指引」 */
  const hasUsed = () => !!LS.get('rs.mtime', 0);
  if (hasUsed() && !UI().guideDone) saveUI({ guideDone: true });
  A.onChange(() => { if (!G.hidden && A.slot === 'current' && hasUsed()) { G.hidden = true; saveUI({ guideDone: true }); } });
  const ui = UI();
  if (!ui.guideDone) { gi = 0; drawGuide(); }
})();
