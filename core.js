/* core.js —— 数据模型、Markdown 解析/序列化、纯文本（PDF/Word 提取）规则解析。
 * 不依赖 DOM，浏览器和 node 都能跑（方便测试）。 */
(function (root) {
  'use strict';

  const uid = () => Math.random().toString(36).slice(2, 10);

  const DEFAULT_STYLE = {
    preset: '时间列·绿', font: 'hei', title: 'accent', head: 'left', layout: 'single', date: 'left', indent: 'std', photo: 'rect', sep: 'none', url: 'arrow', rolepos: 'inline', roleal: 'center', num: 'none', paper: 'a4', pr: 0.7, ind1: 0, ind2: 0,
    accent: '#2f8f6b', fs: 10, lh: 1.5, mg: 16, sg: 3.5, ig: 2,
    ns: 24, bullet: 'disc', ps: 80, pz: 1, px: 50, py: 50,
  };

  function blankModel() {
    return { v: 2, mode: 'campus', name: '', contact: ['', ''], tags: '', photo: null, sections: [], style: { ...DEFAULT_STYLE } };
  }
  const newItem = () => ({ id: uid(), title: '', role: '', date: '', location: '', bullets: [], note: '' });   // note = 面试批注，不进简历正文
  const newSection = (title = '新板块') => ({ id: uid(), title, items: [], bullets: [] });

  /* ---------- 行内格式：Markdown <-> 受限 HTML ---------- */
  const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const unescHtml = s => String(s).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

  function mdToHtml(s) {
    let h = escHtml(s || '');
    h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
    h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    h = h.replace(/(^|[^*])\*(?!\s)([^*]+?)\*(?!\*)/g, '$1<i>$2</i>');
    return h;
  }
  function htmlToMd(html) {
    let s = String(html || '');
    s = s.replace(/<br\s*\/?>/gi, ' ');
    s = s.replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');
    s = s.replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
    s = s.replace(/<(i|em)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
    s = s.replace(/<[^>]+>/g, '');
    return unescHtml(s).replace(/\s+/g, ' ').trim();
  }
  const htmlToText = html => unescHtml(String(html || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

  /* ---------- Markdown ---------- */
  const MD_BUL = /^(?:[-*+•·●○▪■◆◇▶➤]|\d{1,2}[.、)）]|[（(]\d{1,2}[）)]|[①-⑩])\s+(.*)$/;
  const KEY_ALIAS = { role: /^(role|职位|岗位|角色|职务|专业)$/i, date: /^(date|time|时间|日期|起止时间|期间)$/i, location: /^(location|地点|城市|地址)$/i };
  /* 兼容多种常见写法（不止本工具自己导出的）：
   *   ### 名称 ｜ 职位 ｜ 2024.03–2024.09        ← 标题行里直接带职位和时间
   *   **名称** ｜ 职位 ｜ 时间                    ← 粗体行当作经历标题
   *   名称  职位  2024.03–2024.09（没有 # 也没有 **，但一行里有起止时间）
   *   - * + • 1. （1） ① 都当作要点符号；缩进的续行并回上一条
   *   # 姓名 下面紧跟的电话、邮箱等行当作联系方式，不再变成「简介」板块 */
  function parseMd(text) {
    const m = blankModel();
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    let i = 0;
    const fm = {}, contactLines = [], detail = [];
    if (lines[0] && lines[0].trim() === '---') {
      i = 1;
      while (i < lines.length && lines[i].trim() !== '---') {
        const mm = lines[i].match(/^\s*([\w一-龥]+)\s*[:：]\s*(.*)$/);
        if (mm) {
          const k = mm[1].toLowerCase(), v = mm[2].trim();
          if (k === 'name' || k === '姓名') fm.name = v;
          else if (k === 'headline' || k === '求职意向' || k === '定位') fm.headline = v;
          else if (k === 'tags' || k === '标签' || k === '能力标签') fm.tags = v;
          else if (k === 'contact' || k === '联系方式') contactLines.push(v);
          else if (['location', 'phone', 'email', 'website', 'wechat', 'github', 'linkedin', '电话', '手机', '邮箱', '地点', '城市', '网站'].includes(k) && v) detail.push(v);
        }
        i++;
      }
      i++;
    }
    m.name = fm.name || '';
    if (fm.tags) m.tags = fm.tags;
    const cl = [];
    if (fm.headline) cl.push(fm.headline);
    if (contactLines.length) cl.push(...contactLines);
    else if (detail.length) cl.push(detail.join(' ｜ '));
    while (cl.length < 2) cl.push('');
    m.contact = cl;
    let headSet = cl.some(Boolean);                          // 抬头的「定位」一行是否已经有了

    let sec = null, item = null, lastBullet = null;
    const startSection = title => { sec = newSection(title); m.sections.push(sec); item = null; lastBullet = null; };
    const addBullet = html => { const arr = item ? item.bullets : sec.bullets; arr.push(html); lastBullet = arr; };
    // 经历标题行：拆出名称、职位、时间
    const startItem = raw => {
      if (!sec) startSection('经历');
      let str = String(raw).trim();
      const bm = str.match(/^\*\*([^*]+)\*\*\s*(.*)$/);                 // 「**名称** 职位 时间」：粗体的是名称，后面的是职位和时间
      if (bm && bm[2] && !/[|｜]/.test(bm[2])) str = bm[1] + ' ｜ ' + bm[2];
      str = str.replace(/\*\*/g, '').replace(/\\([*_#])/g, '$1').trim();
      const it = newItem();
      const parts = str.split(/\s*[|｜]\s*/).map(x => x.trim()).filter(Boolean);
      const rest = [];
      parts.forEach(pt => {
        const dm = !/\]\(|https?:/.test(pt) && pt.match(DATE_RE);
        if (dm && !it.date) { it.date = mdToHtml(dm[0].replace(/\s*([-–—~～至到])\s*/g, '$1').trim()); const left = (pt.slice(0, dm.index) + pt.slice(dm.index + dm[0].length)).replace(/[（(]\s*[）)]/g, '').trim(); if (left) rest.push(left); }
        else rest.push(pt);
      });
      it.title = mdToHtml(rest[0] || '');
      if (rest.length > 1) it.role = mdToHtml(rest.slice(1).join(' ｜ '));
      else if (rest[0]) { const r = splitNameRole(escHtml(rest[0])); if (r) { it.title = mdToHtml(unescHtml(r[0])); it.role = mdToHtml(unescHtml(r[1])); } }
      sec.items.push(it); item = it; lastBullet = null;
    };

    for (; i < lines.length; i++) {
      const raw = lines[i];
      let t = raw.trim().replace(/^>\s?/, '').trim();
      if (!t) { continue; }
      if (/^([-*_]\s*){3,}$/.test(t)) continue;                          // 分隔线
      let mt;
      if ((mt = t.match(/^(#{1,6})\s+(.+?)\s*#*$/))) {
        const lv = mt[1].length, txt = mt[2].trim();
        if (lv === 1 && !m.name) { m.name = txt.replace(/\*\*/g, ''); continue; }
        if (lv <= 2) { startSection(txt.replace(/\*\*/g, '')); continue; }
        startItem(txt); continue;
      }
      if (item && (mt = t.match(/^hidden\s*[:：]\s*true\s*$/i))) { item.hidden = true; continue; }
      if (item && (mt = t.match(/^([A-Za-z一-龥]{2,10})\s*[:：]\s*(.+)$/)) && !MD_BUL.test(t)) {
        const k = Object.keys(KEY_ALIAS).find(x => KEY_ALIAS[x].test(mt[1]));
        if (k && !htmlToText(item[k])) { item[k] = mdToHtml(mt[2].trim()); continue; }
        if (k === 'role' && htmlToText(item.role) && !item.bullets.length) { item.role = item.role + '｜' + mdToHtml(mt[2].trim()); continue; }      // 名称里已经拆出一段职位／简介，又有 role: 行：合并，不当成要点
      }
      // 还没有任何板块：姓名下面的定位、联系方式
      if (!sec && !MD_BUL.test(t) && t.length <= 80 && !(m.sections.length)) {
        const isContact = /@|\d{7,}|\d{3}[\s-]\d{4}/.test(t);
        if (isContact || !headSet) {
          const k2 = isContact ? 1 : 0, v2 = mdToHtml(isContact ? t : t.replace(/^(求职意向|应聘岗位|目标岗位|意向岗位)\s*[:：]\s*/, ''));
          m.contact[k2] = m.contact[k2] ? m.contact[k2] + ' ｜ ' + v2 : v2; if (!isContact) headSet = true; continue;
        }
      }
      if ((mt = t.match(MD_BUL))) { if (!sec) startSection('简介'); addBullet(mdToHtml(mt[1])); continue; }
      // 粗体行：「**名称** ｜ 职位 ｜ 时间」当作经历标题；「**概括**：内容」是要点
      if (sec && /^\*\*[^*]+\*\*/.test(t)) {
        const after = t.replace(/^\*\*[^*]+\*\*/, '').trim();
        if (!/^[：:]/.test(after) && (!after || DATE_RE.test(after) || /^[|｜]/.test(after) || (after.length <= 30 && !/[。；;]/.test(after)))) { startItem(t); continue; }
      }
      // 没有任何标记、一行里带起止时间：当作经历标题
      if (sec && t.length < 90 && DATE_RE.test(t) && !/[。；;]$/.test(t)) { startItem(t); continue; }
      if (!sec) startSection('简介');
      if (lastBullet && lastBullet.length && /^\s{2,}\S/.test(raw) && !t.startsWith('**')) { lastBullet[lastBullet.length - 1] += mdToHtml(t); continue; }       // 缩进的续行
      addBullet(mdToHtml(t));
    }
    return m;
  }

  function toMd(m) {
    const o = [];
    o.push('---', 'schema_version: 1');
    o.push('name: ' + htmlToText(m.name));
    const cl = (m.contact || []).map(htmlToMd).filter(Boolean);
    if (cl[0]) o.push('headline: ' + cl[0]);
    cl.slice(1).forEach(c => o.push('contact: ' + c));
    if (htmlToText(m.tags)) o.push('tags: ' + htmlToText(m.tags));
    o.push('---', '');
    for (const s of m.sections) {
      o.push('## ' + htmlToText(s.title), '');
      for (const b of s.bullets) o.push('- ' + htmlToMd(b));
      if (s.bullets.length) o.push('');
      for (const it of s.items) {
        o.push('### ' + htmlToMd(it.title));
        if (it.role) o.push('role: ' + htmlToMd(it.role));
        if (it.date) o.push('date: ' + htmlToMd(it.date));
        if (it.location) o.push('location: ' + htmlToMd(it.location));
        if (it.hidden) o.push('hidden: true');
        o.push('');
        for (const b of it.bullets) o.push('- ' + htmlToMd(b));
        if (it.bullets.length) o.push('');
      }
    }
    return o.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* ---------- JSON ---------- */
  function normalizeModel(obj) {
    const m = blankModel();
    if (!obj || typeof obj !== 'object') return m;
    const esc = v => (v == null ? '' : escHtml(String(v)));
    const isHtml = v => /<(b|i|a|span|strong|em)\b/.test(String(v));
    const f = v => (v == null ? '' : isHtml(v) ? String(v) : mdToHtml(String(v)));
    m.name = esc(obj.name || '');
    if (Array.isArray(obj.contact)) m.contact = obj.contact.map(f);
    else {
      const cl = [];
      if (obj.headline) cl.push(f(obj.headline));
      const det = [obj.location, obj.phone, obj.email, obj.website].filter(Boolean).map(esc);
      if (det.length) cl.push(det.join(' ｜ '));
      m.contact = cl;
    }
    while (m.contact.length < 2) m.contact.push('');
    m.photo = obj.photo || null;
    m.tags = obj.tags ? String(obj.tags) : '';
    if (obj.mode === 'social' || obj.mode === 'campus') m.mode = obj.mode;
    if (obj.style && typeof obj.style === 'object') m.style = { ...DEFAULT_STYLE, ...obj.style };
    const secs = Array.isArray(obj.sections) ? obj.sections : [];
    for (const s of secs) {
      const sec = newSection(esc(s.title || s.name || '板块'));
      sec.bullets = (s.bullets || s.points || []).map(f);
      for (const it of (s.items || s.entries || [])) {
        const n = newItem();
        n.title = f(it.title || it.name || it.org || '');
        n.role = f(it.role || it.position || it.subtitle || '');
        n.date = f(it.date || it.period || '');
        n.location = f(it.location || '');
        n.note = it.note ? String(it.note) : '';
        if (it.hidden) n.hidden = true;
        n.bullets = (it.bullets || it.points || it.highlights || []).map(f);
        sec.items.push(n);
      }
      m.sections.push(sec);
    }
    return m;
  }

  /* 从模型导出给 AI 的精简 JSON（纯文本，无 HTML） */
  function toPlainJson(m) {
    const t = htmlToMd;
    return {
      name: htmlToText(m.name), contact: m.contact.map(t).filter(Boolean),
      sections: m.sections.map(s => ({
        title: htmlToText(s.title), bullets: s.bullets.map(t),
        items: s.items.map(i => ({ title: t(i.title), role: t(i.role), date: t(i.date), location: t(i.location), bullets: i.bullets.map(t) })),
      })),
    };
  }

  /* ---------- 链接：提取、改网址、检查 ---------- */
  function linkFields(m) {
    const out = [], T = htmlToText;
    m.contact.forEach((_, i) => out.push({ where: '抬头', get: () => m.contact[i] || '', set: v => { m.contact[i] = v; } }));
    m.sections.forEach(s => {
      const sn = T(s.title) || '板块';
      s.bullets.forEach((_, i) => out.push({ where: sn, get: () => s.bullets[i], set: v => { s.bullets[i] = v; } }));
      s.items.forEach(it => {
        const w = sn + ' · ' + (T(it.title) || '未命名经历');
        ['title', 'role'].forEach(k => out.push({ where: w, get: () => it[k] || '', set: v => { it[k] = v; } }));
        it.bullets.forEach((_, i) => out.push({ where: w, get: () => it.bullets[i], set: v => { it.bullets[i] = v; } }));
      });
    });
    return out;
  }
  function extractLinks(m) {
    const res = [];
    linkFields(m).forEach(f => {
      const re = /<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi; let mm, n = 0; const h = f.get() || '';
      while ((mm = re.exec(h))) res.push({ where: f.where, href: unescHtml(mm[1]), text: htmlToText(mm[2]), n: n++, field: f });
    });
    return res;
  }
  function setLinkHref(link, href) {
    const f = link.field, h = f.get() || ''; let k = 0;
    f.set(h.replace(/(<a\b[^>]*href=")([^"]*)("[^>]*>)/gi, (all, a, b, c) => (k++ === link.n ? a + escHtml(href) + c : all)));
  }
  const looksUrl = t => /^(https?:\/\/|www\.)/i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$/i.test(t);
  function linkIssues(l) {
    const out = [];
    if (!l.text.trim()) out.push('链接没有显示文字');
    else if (looksUrl(l.text.trim())) out.push('直接把网址当文字显示，换成「项目地址」「作品集」这类有意义的文字更好看');
    if (/^http:\/\//i.test(l.href)) out.push('用的是 http，建议换成 https（部分浏览器会提示不安全）');
    if (!/^(https?:\/\/|mailto:)/i.test(l.href)) out.push('网址格式不对，点了可能打不开');
    return out;
  }

  /* ---------- 纯文本规则解析（PDF/Word 提取后） ---------- */
  const SECTION_WORDS = [
    '教育经历', '教育背景', '教育', '学历', '实习经历', '实习经验', '工作经历', '工作经验', '工作背景', '项目经历', '项目经验', '项目',
    '科研经历', '研究经历', '校园经历', '在校经历', '学生工作', '社团经历', '实践经历', '社会实践', '志愿经历',
    '技能', '专业技能', '技能特长', '技能与证书', '技能证书', '证书', '语言能力', '获奖情况', '获奖经历', '荣誉奖项', '荣誉', '奖项',
    '自我评价', '个人评价', '个人总结', '个人简介', '个人优势', '核心能力', '核心优势', '求职意向', '工作业绩', '兴趣爱好', '论文发表', '发表论文', '科研成果',
    'education', 'experience', 'work experience', 'internship', 'projects', 'project experience', 'skills', 'awards', 'summary', 'certificates', 'publications',
  ];
  const MON = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
  const YM = '(?:' + MON + '\\s*)?(?:(?:0?[1-9]|1[0-2])\\s*[./]\\s*)?(?:19|20)\\d{2}(?:\\s*[./年-]\\s*\\d{0,2}\\s*月?)?';
  const NOWW = '(?:至今|今|现在|目前|present|now|current|ongoing)';
  const DATE_RE = new RegExp('(' + YM + ')\\s*[-–—~～至到]+\\s*(' + YM + '|' + NOWW + ')', 'i');
  const SINGLE_DATE_RE = /((?:19|20)\d{2}\s*[./年-]\s*\d{1,2}\s*月?)/;
  const VERB_START = /^(负责|参与|主导|完成|带领|协助|开发|设计|搭建|推动|组织|策划|撰写|管理|提升|优化|独立|担任|实现|制定|利用|通过|对|与|为)|^(led|built|designed|developed|managed|created|implemented|worked|responsible|improved|launched|drove|owned)\b/i;
  const BULLET_RE = /^\s*(?:[•·●○▪■◆◇▶➤\-–—*]|[①-⑩]|\(\d{1,2}\)|（\d{1,2}）|\d{1,2}\s*[.、)）](?!\d))\s*/;

  /* PDF 里常把「人、行、金」这类字存成康熙部首（⼈⾏⾦），看着一样但不是同一个字，识别板块会失败。逐字转回常用字，不动全角标点 */
  const RAD_MAP = { '⺠': '民', '⻓': '长', '⻄': '西', '⻅': '见', '⻛': '风', '⻔': '门', '⻢': '马', '⻚': '页', '⻜': '飞', '⻩': '黄', '⻬': '齐', '⻮': '齿', '⻰': '龙', '⻉': '贝', '⻋': '车', '⻥': '鱼', '⻦': '鸟', '⻨': '麦', '⻳': '龟' };
  const fixRadicals = s => String(s).replace(/[\u2E80-\u2FDF\uF900-\uFAFF]/g, c => RAD_MAP[c] || c.normalize('NFKC'));
  const WRAP_MARK = '\u0002';           // pdfToText 标在「写满到右边界、下一行是接续」的行尾，用来判断折行
  const HEAD_MARK = '\u0001';           // pdfToText 给「字号明显大于正文的短行」打的标记，当作板块标题
  /* ---------- PDF 文字块 → 行（含双栏识别、标题/折行标记） ---------- */
  function pdfItemsToLines(items, pageW) {
    const info = { twoCol: false, chars: 0 };
    let cells = [];
    (items || []).forEach(it => { if (it.str) cells.push({ x: it.transform[4], y: it.transform[5], w: it.width || 0, s: it.str, h: it.height || Math.abs(it.transform[3]) || 0 }); });
    cells.forEach(c => { info.chars += c.s.trim().length; });
    if (!cells.length) return { lines: [], info };
    const est = c => Math.max(c.w, c.s.length * c.h * 0.5);
    const groupRows = cs => {
      const rows = [];
      cs.slice().sort((a, b) => b.y - a.y).forEach(c => { let r = rows.find(r => Math.abs(r.y - c.y) < 3); if (!r) { r = { y: c.y, cells: [] }; rows.push(r); } r.cells.push(c); });
      rows.sort((a, b) => b.y - a.y); rows.forEach(r => r.cells.sort((a, b) => a.x - b.x)); return rows;
    };
    const rh = r => Math.max(0, ...r.cells.map(c => c.h));
    let rows0 = groupRows(cells);

    // 浏览器打印 PDF 时「页眉和页脚」没关：顶上一行「日期 时间 网页标题」、底下一行「网址 页码」，不是简历内容
    {
      const rt = r => r.cells.map(c => c.s).join(' ').replace(/\s+/g, ' ').trim();
      const HDR = /^\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}[ ,]+\d{1,2}:\d{2}/, FTR = /^(?:https?|file):\/\/\S+\s+\d+\s*\/\s*\d+$/;
      const drop = [];
      if (rows0.length > 3) { if (HDR.test(rt(rows0[0]))) drop.push(rows0[0]); if (FTR.test(rt(rows0[rows0.length - 1]))) drop.push(rows0[rows0.length - 1]); }
      if (drop.length) { const gone = new Set(drop.flatMap(r => r.cells)); cells = cells.filter(c => !gone.has(c)); rows0 = groupRows(cells); info.headerFooter = true; }
    }

    // 侧栏版式（板块标题和序号在最左一窄栏，和右边正文同一行）：把「01」「教育背景」从正文行里拆出来，标题单独成行放到该板块第一行之前，序号丢掉
    if (pageW && rows0.length > 3) {
      const xs = cells.filter(c => c.s.trim()).map(c => c.x), x0 = Math.min(...xs), NUM = /^(\d{1,2}\.?|[一二三四五六七八九十]{1,3}[、.]?)$/;
      const segsOf = r => {
        const cs = r.cells.filter(c => c.s.trim()), segs = []; if (!cs.length) return segs;
        let cur = { x0: cs[0].x, x1: cs[0].x + est(cs[0]), cells: [cs[0]] };
        for (let i = 1; i < cs.length; i++) {
          if (cs[i].x - cur.x1 > 16) { segs.push(cur); cur = { x0: cs[i].x, x1: cs[i].x + est(cs[i]), cells: [] }; }
          cur.x1 = Math.max(cur.x1, cs[i].x + est(cs[i])); cur.cells.push(cs[i]);
        }
        segs.push(cur); segs.forEach(g => { g.text = g.cells.map(c => c.s).join('').trim(); }); return segs;
      };
      const labels = [];
      rows0.forEach((r, i) => {
        const sg = segsOf(r); if (sg.length < 2) return;
        const a = sg[0], b = sg[1], t = fixRadicals(a.text);
        if (a.x0 > x0 + 3 || t.length > 10 || t.length < 2 && !/^\d$/.test(t)) return;
        if (b.x0 < x0 + pageW * 0.08 || b.x0 - a.x1 < 8) return;                 // 后面的内容要明显缩进在右边，才是「窄栏标题」
        const isNum = NUM.test(t), isHead = !isNum && !!isSectionHeading(t);
        if (isNum || isHead) labels.push({ i, a, isNum, isHead });
      });
      if (labels.some(l => l.isHead)) {
        const gone = new Set();
        labels.forEach(l => {
          if (l.isNum) { l.a.cells.forEach(c => gone.add(c)); return; }
          const above = labels.find(n => n.isNum && n.i === l.i - 1);              // 序号在标题正上方一行：整个板块从序号那行开始
          const baseY = rows0[above ? l.i - 1 : l.i].y;
          l.a.cells.forEach(c => { c.y = baseY + 5; });
        });
        cells = cells.filter(c => !gone.has(c)); rows0 = groupRows(cells); info.sideTitles = true;
      }
    }

    // 双栏识别：把每行按大空隙切成「片段」，看片段的起点是不是集中在两个横坐标，且几乎没有片段横跨两栏
    let splitX = null, topY = null;
    if (pageW) {
      const segs = [];
      rows0.forEach(r => {
        const cs = r.cells.filter(c => c.s.trim()); if (!cs.length) return;
        let cur = { x0: cs[0].x, x1: cs[0].x + est(cs[0]), n: cs[0].s.trim().length, y: r.y };
        for (let i = 1; i < cs.length; i++) {
          if (cs[i].x - cur.x1 > 16) { segs.push(cur); cur = { x0: cs[i].x, x1: cs[i].x + est(cs[i]), n: 0, y: r.y }; }
          cur.x1 = Math.max(cur.x1, cs[i].x + est(cs[i])); cur.n += cs[i].s.trim().length;
        }
        segs.push(cur);
      });
      const total = segs.reduce((n, g) => n + g.n, 0);
      const longSegs = segs.filter(g => g.n >= 8).sort((a, b) => a.x0 - b.x0);
      // 起点聚类
      const clusters = [];
      longSegs.forEach(g => { const c = clusters[clusters.length - 1]; if (c && g.x0 - c.max <= 8) { c.max = g.x0; c.list.push(g); } else clusters.push({ min: g.x0, max: g.x0, list: [g] }); });
      const right = clusters.filter(c => c.min > pageW * 0.2 && c.min < pageW * 0.8 && c.list.length >= 3 && c.list.reduce((n, g) => n + g.n, 0) >= total * 0.15).pop();
      if (right) {
        const sx = right.min - 4, left = segs.filter(g => g.x1 <= sx + 6), cross = segs.filter(g => g.x0 < sx - 3 && g.x1 > sx + 8);
        const leftN = left.reduce((n, g) => n + g.n, 0), crossN = cross.reduce((n, g) => n + g.n, 0);
        if (crossN <= total * 0.12 && leftN >= total * 0.1) { splitX = sx; topY = Math.max(...segs.filter(g => g.x0 >= sx - 2).map(g => g.y)); info.twoCol = true; }
      }
    }
    // 正文字号 = 字数最多的字号；最大字号只有一行时是姓名
    const cnt = {}; cells.forEach(c => { const k = Math.round(c.h * 2) / 2; cnt[k] = (cnt[k] || 0) + c.s.trim().length; });
    const body = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || 0;
    const maxH = Math.max(0, ...rows0.map(rh)), nTop = rows0.filter(r => rh(r) >= maxH - 0.5).length;
    const rightOf = r => Math.max(...r.cells.map(c => c.x + Math.max(c.w, c.s.length * c.h * 0.5)));
    const rowsToLines = rows => {
      // 版心右边界：不能直接取全页最靠右的那个字（一个异常靠右的块就会让所有折行都认不出），
      // 而是看「长行」的右端：折行的行都写到版心右边，所以取长行右端的 75 分位数，再和最大值取小
      const rowLen = r => r.cells.map(c => c.s).join('').trim().length;
      const longRights = rows.filter(r => rowLen(r) >= 28).map(rightOf).sort((a, b) => b - a);
      const rawMax = Math.max(0, ...rows.map(rightOf));
      const maxRight = longRights.length >= 4 ? Math.min(rawMax, longRights[Math.floor(longRights.length * 0.25)]) : rawMax, out = [];
      rows.forEach(r => {
        let line = '', prevEnd = null;
        r.cells.forEach(c => {
          if (prevEnd != null) { const gap = c.x - prevEnd; line += gap > 14 ? '  ' : (gap > 1.5 && !/\s$/.test(line) && !/^\s/.test(c.s) ? ' ' : ''); }
          line += c.s;
          prevEnd = (!c.s.trim() && c.w > 14) ? c.x : c.x + c.w;        // 栏尾空白块的宽度不可信：当作栏分隔
        });
        line = fixRadicals(line);
        const t = line.trim(); if (!t) return;
        const isName = nTop === 1 && rh(r) >= maxH - 0.5;
        const big = body && rh(r) >= body * 1.15 && !isName && t.length <= 20;
        const wrapped = !big && t.length > 20 && rightOf(r) >= maxRight - body * 2.2;       // 写满一整行 = 下一行是接续
        out.push((big ? HEAD_MARK : '') + line.trimEnd() + (wrapped ? WRAP_MARK : ''));
      });
      return out;
    };
    if (splitX == null) return { lines: rowsToLines(rows0), info };
    const head = cells.filter(c => c.y > topY + 3), rest = cells.filter(c => c.y <= topY + 3);
    return { lines: [...rowsToLines(groupRows(head)), ...rowsToLines(groupRows(rest.filter(c => c.x < splitX))), ...rowsToLines(groupRows(rest.filter(c => c.x >= splitX)))], info };
  }

  const HEAD_SUFFIX_RE = /^[一-龥A-Za-z\s&／/与及和]{2,12}$/;
  const HEAD_SUFFIX = /(经历|经验|背景|技能|能力|荣誉|奖项|奖励|证书|简介|评价|总结|成果|特长|爱好|意向|优势|业绩|资格|培训|兴趣|自述|介绍)$/;
  const EN_HEAD = /^(work|professional|relevant|research|teaching|leadership|volunteer|campus|internship|technical|selected)?\s*(experience|education|projects?|skills|awards?|honou?rs|certifications?|certificates|publications?|summary|objective|interests|activities|languages|profile|achievements)(\s*(&|and|\/)\s*[a-z]+)?$/i;
  function isSectionHeading(line) {
    const marked = line.charAt(0) === HEAD_MARK;
    const t = line.replace(/^[\u0001#■●▌◆\s]+/, '').replace(/[：:\s|｜-]+$/, '').trim();
    if (!t) return null;
    if (marked) return t.length <= 20 && !/[。；;，,]$/.test(t) ? t : null;
    if (t.length > 40) return null;
    const key = t.toLowerCase();
    if (t.length <= 14 && SECTION_WORDS.includes(key)) return t;
    if (t.length <= 12 && HEAD_SUFFIX_RE.test(t) && HEAD_SUFFIX.test(t) && !BULLET_RE.test(line)) return t;     // 词表里没有的说法：按结尾字推断
    if (EN_HEAD.test(t)) return t;
    if (/^[A-Z][A-Z\s&\/]{3,28}$/.test(t)) return t;                                                       // 全大写的英文短行
    return null;
  }

  function parseText(text) {
    const m = blankModel();
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n').map(s => s.replace(/ /g, ' ').replace(/[ \t]+$/g, '')).filter(s => s.trim());
    const head = [];
    let idx = 0;
    for (; idx < lines.length; idx++) { if (isSectionHeading(lines[idx])) break; head.push(lines[idx].trim()); }
    // 头部：姓名 + 联系方式
    const detailBits = [];
    for (const h of head) {
      if (!m.name && h.length <= 12 && !/[\d@]/.test(h)) { m.name = escHtml(h); continue; }
      detailBits.push(escHtml(h.replace(/\s{2,}/g, ' ｜ ')));
    }
    const contact = [];
    const contactish = detailBits.filter(s => /[\d@]/.test(s));
    const other = detailBits.filter(s => !/[\d@]/.test(s));
    if (other.length) contact.push(other.join(' ｜ '));
    if (contactish.length) contact.push(contactish.join(' ｜ '));
    while (contact.length < 2) contact.push('');
    m.contact = contact;

    const hasWrap = lines.some(l => l.indexOf(WRAP_MARK) >= 0);
    let prevWrapped = false;
    let lastShort = null;
    let sec = null, item = null, prevEndedSentence = true;
    const pushBullet = (txt) => { (item ? item.bullets : sec.bullets).push(escHtml(txt)); };
    const lastBulletArr = () => (item ? item.bullets : sec.bullets);

    for (; idx < lines.length; idx++) {
      const raw0 = lines[idx], wrapped = raw0.indexOf(WRAP_MARK) >= 0, raw = raw0.split(WRAP_MARK).join(''), t = raw.trim();
      const wasWrapped = prevWrapped; prevWrapped = wrapped;
      const h = isSectionHeading(t);
      if (h) { sec = newSection(escHtml(h)); m.sections.push(sec); item = null; prevEndedSentence = true; continue; }
      if (!sec) { sec = newSection('简介'); m.sections.push(sec); }

      const ls = lastShort; lastShort = null;
      const dm = t.match(DATE_RE);
      const isBullet = BULLET_RE.test(t);
      if (dm && !isBullet && t.length < 90) {
        item = newItem();
        item.date = escHtml(dm[0].replace(/\s*([-–—~～至到])\s*/g, '$1').replace(/\s+/g, ' ').trim());
        const rest = (t.slice(0, dm.index) + '  ' + t.slice(dm.index + dm[0].length)).trim();
        const parts = rest.split(/\s{2,}|[|｜\t]+/).map(s => s.trim()).filter(Boolean);
        if (!parts.length && ls && ls.length) {                                         // 时间单独占一行：它上面一到两行短句其实是标题（和职位）
          const take = [];
          for (let k = ls.length - 1; k >= 0 && take.length < 2; k--) { const e = ls[k]; if (e.arr[e.arr.length - 1] === e.val && e.arr === ls[ls.length - 1].arr) { e.arr.pop(); take.unshift(e.val); } else break; }
          take.forEach(v => parts.push(...unescHtml(v).split(/\s{2,}|[|｜\t]+/).map(x => x.trim()).filter(Boolean)));
        }
        item.title = escHtml(parts[0] || '');
        if (parts[1]) item.role = escHtml(parts.slice(1).join(' ｜ '));
        else if (parts[0]) { const r = splitNameRole(escHtml(parts[0])); if (r) { item.title = r[0]; item.role = r[1]; } }
        sec.items.push(item); prevEndedSentence = true; continue;
      }
      if (isBullet) { pushBullet(t.replace(BULLET_RE, '')); prevEndedSentence = /[。；;.!！]$/.test(t); continue; }

      const arr = lastBulletArr();
      // 无日期的短行，下一行是要点 → 一段新经历（如「某某案」「某某项目」的小标题）
      const nextT = (lines[idx + 1] || '').split(WRAP_MARK).join('').replace(/^\u0001/, '').trim();
      if (BULLET_RE.test(nextT) && t.length <= 70 && !/[。；;，,]$/.test(t) && !BULLET_RE.test(t) && !(wasWrapped && arr.length)) {      // 上一行写满了版心 = 这一行是折行的尾巴，不是新标题（如「…问题归」下一行的「因」）
        // 「项目名 ｜ 产品项目」这类：竖线或大空隙后面的是职位／做了什么的简介，拆进「职位」栏（网址里不会有竖线，不受影响）
        const ps = t.split(/\s*[|｜]\s*|\s{2,}|\t+/).map(x => x.trim()).filter(Boolean);
        item = newItem(); item.title = escHtml(ps[0] || t);
        if (ps.length > 1) item.role = escHtml(ps.slice(1).join(' ｜ '));
        else { const r = splitNameRole(escHtml(t)); if (r) { item.title = r[0]; item.role = r[1]; } }      // 没有竖线也没有大空隙：「名称（网址） 产品项目」这种
        sec.items.push(item); prevEndedSentence = true; continue;
      }
      // 时间单独一行、在标题前面：紧跟的短行是标题
      if (item && !item.title && arr.length === 0 && t.length <= 60 && !/[。；;]$/.test(t)) { const ps = t.split(/\s{2,}|[|｜\t]+/).map(x => x.trim()).filter(Boolean); item.title = escHtml(ps[0] || t); if (ps[1]) item.role = escHtml(ps.slice(1).join(' ｜ ')); continue; }
      // 无日期的短行：紧跟条目标题的一行 → 职位/专业
      if (item && !item.role && arr.length === 0 && t.length <= 40 && !/[。；;]$/.test(t) && !VERB_START.test(t)) { item.role = escHtml(t.replace(/\s{2,}/g, ' ｜ ')); continue; }
      // PDF 折行：接到上一条要点
      if (arr.length && (hasWrap ? wasWrapped : !prevEndedSentence)) { arr[arr.length - 1] += escHtml(t); prevEndedSentence = /[。；;.!！]$/.test(t); continue; }
      // 其它：当成一条要点
      pushBullet(t); prevEndedSentence = /[。；;.!！]$/.test(t);
      if (t.length <= 40 && !/[。；;]$/.test(t)) { const a2 = lastBulletArr(); lastShort = [...(ls || []), { arr: a2, val: a2[a2.length - 1] }].slice(-2); }
    }
    applyBoldLead(m);          // 原文里「概括：描述」的概括部分多是粗体，但从 PDF／Word 里读文字会丢掉粗体，导入时按冒号补回
    return m;
  }

  /* ---------- 导入结果自检：给规则解析打分，指出可能出错的地方 ---------- */
  function assessParse(text, m, info) {
    info = info || {};
    const issues = []; let score = 100; const T = htmlToText;
    const plain = String(text).replace(/[\u0001\u0002\s]/g, '');
    const bl = []; const parts = [T(m.name), ...m.contact.map(T), ...m.sections.map(x => T(x.title))];
    let nItem = 0, dated = 0;
    m.sections.forEach(x => {
      x.bullets.forEach(b => { bl.push(T(b)); });
      x.items.forEach(i => { nItem++; if (i.date) dated++; parts.push(T(i.title), T(i.role), T(i.date), T(i.location)); i.bullets.forEach(b => bl.push(T(b))); });
    });
    parts.push(...bl);
    const got = parts.join('').replace(/\s/g, '');
    const add = (pen, msg, level) => { score -= pen; issues.push({ level: level || 'warn', msg }); };
    const bad = (plain.match(/[\uFFFD\uE000-\uF8FF]|\(cid:\d+\)/g) || []).length;
    if (plain.length && bad / plain.length > 0.01) add(40, '文字里有不少乱码符号，通常是 PDF 的字体编码问题；建议换用 AI 整理，或用 Word 版导入。');
    if (!m.sections.length) add(45, '没认出任何板块（教育、经历等），内容可能都堆在一处。');
    else if (m.sections.length === 1 && plain.length > 500) add(30, '只认出一个板块，很可能是板块标题没识别出来。');
    if (plain.length > 100 && got.length / plain.length < 0.85) add(20, `有大约 ${Math.round((1 - got.length / plain.length) * 100)}% 的文字没有被收进结果里，可能被误当成符号或页眉页脚丢掉了。`);
    if (!nItem && bl.length > 12) add(25, '没认出「一段段经历」，要点都堆在板块下面。');
    const expSecs = m.sections.filter(x => /经历|经验|experience|work|intern/i.test(T(x.title)) && x.items.length > 2);
    if (expSecs.some(x => x.items.filter(i => !i.date).length / x.items.length > 0.6)) add(8, '工作 / 实习经历里大部分没识别出时间，可能是时间格式比较特殊。');
    const badTitle = m.sections.reduce((n, x) => n + x.items.filter(i => !T(i.title) || /@|\d{3}[-\s]?\d{4}/.test(T(i.title))).length, 0);
    if (badTitle) add(18, `有 ${badTitle} 段经历没有名称，或名称里混进了电话、邮箱，常见于排版被读乱（双栏、表格）。`);
    if (m.sections.some(x => /\s/.test(T(x.title)) && T(x.title).length > 6 && !/[A-Za-z]/.test(T(x.title)))) add(15, '有的板块标题里夹着空格，可能是左右两栏的内容被读到了同一行。');
    const longB = bl.filter(b => b.length > 260).length;
    if (longB) add(10, `有 ${longB} 条要点特别长，可能把几条合并成一条了。`);
    const shortB = bl.filter(b => b.length < 6).length;
    if (bl.length >= 6 && shortB / bl.length > 0.3) add(10, '有不少特别短的要点，可能是一句话被拆碎了。');
    if (!T(m.name) || T(m.name).length > 12) add(8, '姓名没有识别出来或看起来不像姓名，请在编辑器里核对。');
    if (info.twoCol) issues.push({ level: 'info', msg: '检测到这份简历是左右双栏，已按「先左栏、后右栏」的顺序读取；如果顺序不对，请告诉我这份简历的样子。' });
    score = Math.max(0, score);
    const level = score >= 80 ? 'good' : score >= 50 ? 'mid' : 'bad';
    return { score, level, issues, stats: { sections: m.sections.length, items: nItem, bullets: bl.length } };
  }

  /* 识别输入类型并解析 */
  function parseAny(text) {
    const t = String(text).trim().replace(/^```[\w-]*[ \t]*\n/, '').replace(/\n```\s*$/, '');          // AI 回复常带 ``` 代码块标记，去掉
    const done = m => { splitTitleRoles(m); return m; };                     // 导入后顺手把名称里带的「｜ 职位」拆进职位栏
    if (t.startsWith('{')) { try { return done(normalizeModel(JSON.parse(t))); } catch (e) { /* fallthrough */ } }
    if (/^---\s*\n/.test(t) || /^##\s+/m.test(t) || (t.match(/^#{1,3}\s+\S/gm) || []).length >= 2) return done(parseMd(t));
    return done(parseText(t));
  }

  /* 从 AI 返回的文本里抽 JSON */
  function extractJson(s) {
    let t = String(s).trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    const a = t.search(/[\[{]/);
    if (a > 0) t = t.slice(a);
    const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (end >= 0) t = t.slice(0, end + 1);
    return JSON.parse(t);
  }

  /* ================= AI 补丁：带编号编码 / 应用操作 / 两版对比 ================= */
  // 按固定顺序遍历，给板块 S、条目 I、要点 B 编号。编码和应用用同一个遍历，编号才对得上。
  function walk(m, f) {
    let s = 0, i = 0, b = 0;
    m.sections.forEach(sec => {
      f('S', 'S' + (++s), { sec });
      sec.bullets.forEach((t, k) => f('B', 'B' + (++b), { sec, arr: sec.bullets, idx: k }));
      sec.items.forEach(it => {
        f('I', 'I' + (++i), { sec, item: it });
        it.bullets.forEach((t, k) => f('B', 'B' + (++b), { sec, item: it, arr: it.bullets, idx: k }));
      });
    });
  }
  function indexModel(m) { const map = {}; walk(m, (type, id, e) => { map[id] = { type, ...e }; }); return map; }

  function encodeForAI(m, scope) {
    const T = htmlToMd, L = [];
    L.push(`[H] 姓名：${htmlToText(m.name) || '（空）'} ｜ 定位：${T(m.contact[0] || '') || '（空）'} ｜ 联系方式：${T(m.contact[1] || '') || '（空）'}`);
    walk(m, (type, id, e) => {
      if (type === 'S') { if (!scope || !scope.sec || e.sec.id === scope.sec) L.push(`[${id}] ${htmlToText(e.sec.title)}`); return; }
      if (scope && scope.item && !(e.item && e.item.id === scope.item)) return;
      if (scope && scope.sec && e.sec.id !== scope.sec) return;
      if (type === 'I') {
        const it = e.item, bits = [T(it.title) || '（未命名）'];
        if (it.role) bits.push('职位/专业：' + T(it.role));
        if (it.date) bits.push('时间：' + T(it.date));
        if (it.location) bits.push('地点：' + T(it.location));
        L.push(`  [${id}] ${bits.join(' ｜ ')}`);
      } else L.push(`    [${id}] ${T(e.arr[e.idx])}`);
    });
    return L.join('\n');
  }

  function applyOps(m, ops) {
    const c = JSON.parse(JSON.stringify(m));
    const wrap = a => a.map(t => ({ t }));
    c.sections.forEach(s => { s.bullets = wrap(s.bullets); s.items.forEach(it => { it.bullets = wrap(it.bullets); }); });
    const map = {};
    walk(c, (type, id, e) => { map[id] = { type, sec: e.sec, item: e.item, ref: type === 'B' ? e.arr[e.idx] : null }; });
    const F = v => mdToHtml(String(v == null ? '' : v).trim());
    const mkItem = o => { o = o || {}; const it = newItem(); it.title = F(o.title); it.role = F(o.role); it.date = F(o.date); it.location = F(o.location); it.bullets = (o.bullets || []).map(t => ({ t: F(t) })); return it; };
    const bulletsOf = e => (!e ? null : e.type === 'I' ? e.item.bullets : e.type === 'S' ? e.sec.bullets : null);
    const insert = (arr, x, afterRef, pos) => { const k = afterRef ? arr.indexOf(afterRef) : -1; if (k >= 0) arr.splice(k + 1, 0, x); else if (pos === 'start') arr.unshift(x); else arr.push(x); };
    const key = s => htmlToText(s).replace(/\s+/g, '').toLowerCase();
    let applied = 0;
    for (const op of (Array.isArray(ops) ? ops : [])) {
      if (!op || typeof op !== 'object') continue;
      const e = map[op.id];
      switch (op.op) {
        case 'edit': if (e && e.type === 'B') { e.ref.t = F(op.text); applied++; } break;
        case 'delete': {
          if (!e) break;
          if (e.type === 'B') { const arr = e.item ? e.item.bullets : e.sec.bullets, k = arr.indexOf(e.ref); if (k >= 0) { arr.splice(k, 1); applied++; } }
          else if (e.type === 'I') { const k = e.sec.items.indexOf(e.item); if (k >= 0) { e.sec.items.splice(k, 1); applied++; } }
          else { const k = c.sections.indexOf(e.sec); if (k >= 0) { c.sections.splice(k, 1); applied++; } }
          break;
        }
        case 'add_bullet': {
          const p = map[op.to], arr = bulletsOf(p); if (!arr || !String(op.text || '').trim()) break;
          const w = { t: F(op.text) }, a = map[op.after];
          insert(arr, w, a && a.ref, op.position);
          if (op.as) map[op.as] = { type: 'B', sec: p.sec, item: p.item, ref: w };
          applied++; break;
        }
        case 'edit_item': {
          if (!e || e.type !== 'I') break;
          const f = op.fields || op;
          ['title', 'role', 'date', 'location'].forEach(k => { if (typeof f[k] === 'string') e.item[k] = F(f[k]); });
          applied++; break;
        }
        case 'add_item': {
          let p = map[op.to];
          if (!p && op.section_title) {
            let sec = c.sections.find(s => key(s.title) === key(escHtml(op.section_title)));
            if (!sec) { sec = newSection(escHtml(op.section_title)); const r = rankOf(sec.title, c.mode), k = c.sections.findIndex(s => rankOf(s.title, c.mode) > r); if (k >= 0) c.sections.splice(k, 0, sec); else c.sections.push(sec); }
            p = { type: 'S', sec };
          }
          if (!p || !p.sec) break;
          const it = mkItem(op.item || op), a = map[op.after];
          if (!it.title && !it.bullets.length) break;
          insert(p.sec.items, it, a && a.item, op.position || 'start');
          if (op.as) map[op.as] = { type: 'I', sec: p.sec, item: it };
          applied++; break;
        }
        case 'add_section': {
          const s = newSection(escHtml(String(op.title || '新板块')));
          s.bullets = (op.bullets || []).map(t => ({ t: F(t) })); s.items = (op.items || []).map(mkItem);
          const a = map[op.after];
          insert(c.sections, s, a && a.sec, op.position);
          if (op.as) map[op.as] = { type: 'S', sec: s };
          applied++; break;
        }
        case 'edit_section': if (e && e.type === 'S' && op.title) { e.sec.title = escHtml(String(op.title)); applied++; } break;
        case 'set_note': if (e && e.type === 'I') { e.item.note = String(op.text || '').trim(); applied++; } break;
        case 'edit_header': {
          if (typeof op.name === 'string' && op.name.trim()) c.name = escHtml(op.name.trim());
          if (typeof op.headline === 'string') c.contact[0] = F(op.headline);
          if (op.contact != null) c.contact[1] = F(Array.isArray(op.contact) ? op.contact.join(' ｜ ') : op.contact);
          applied++; break;
        }
        case 'reorder_sections': {
          const want = []; (op.order || []).forEach(id => { const s = map[id] && map[id].sec; if (s && c.sections.includes(s) && !want.includes(s)) want.push(s); });
          if (want.length) { c.sections = want.concat(c.sections.filter(s => !want.includes(s))); applied++; }
          break;
        }
        case 'reorder_bullets': {
          const arr = bulletsOf(map[op.in || op.id]); if (!arr) break;
          const want = []; (op.order || []).forEach(id => { const r = map[id] && map[id].ref; if (r && arr.includes(r) && !want.includes(r)) want.push(r); });
          if (want.length) { const rest = arr.filter(r => !want.includes(r)); arr.splice(0, arr.length, ...want, ...rest); applied++; }
          break;
        }
      }
    }
    c.sections.forEach(s => { s.bullets = s.bullets.map(w => w.t); s.items.forEach(it => { it.bullets = it.bullets.map(w => w.t); }); });
    return { model: c, applied };
  }

  /* 把操作翻译成人能看懂的对照行；source 是用户自己输入的文字，用来判断数字是否有出处 */
  function describeOps(m, ops, source) {
    const map = indexModel(m), T = htmlToMd;
    const whole = toMd(m) + ' ' + (source || '');
    const nums = s => (String(s || '').match(/\d+(?:\.\d+)?/g) || []);
    const newNums = (after, allowed) => [...new Set(nums(after).filter(n => !String(allowed).includes(n)))];
    const where = e => (!e ? '' : [htmlToText(e.sec.title), e.item ? htmlToText(e.item.title) : ''].filter(Boolean).join(' › '));
    const itemText = o => { o = o || {}; return [[o.title, o.role, o.date, o.location].filter(Boolean).join(' ｜ ')].concat((o.bullets || []).map(b => '· ' + b)).join('\n'); };
    const rows = [];
    (Array.isArray(ops) ? ops : []).forEach((op, i) => {
      if (!op || typeof op !== 'object') return;
      const e = map[op.id], r = { i, op, kind: '', where: '', before: '', after: '', editable: false, risky: false, invalid: false, warn: [] };
      switch (op.op) {
        case 'edit':
          if (!e || e.type !== 'B') { r.invalid = true; break; }
          r.kind = '修改要点'; r.where = where(e); r.before = T(e.arr[e.idx]); r.after = String(op.text || ''); r.editable = true;
          r.warn = newNums(r.after, r.before + ' ' + (source || '')); break;
        case 'delete':
          if (!e) { r.invalid = true; break; }
          r.kind = e.type === 'B' ? '删除要点' : e.type === 'I' ? '删除整段经历' : '删除整个板块'; r.where = where(e);
          r.before = e.type === 'B' ? T(e.arr[e.idx]) : e.type === 'I' ? T(e.item.title) + `（含 ${e.item.bullets.length} 条要点）` : htmlToText(e.sec.title);
          r.risky = e.type !== 'B'; break;
        case 'add_bullet': {
          const p = map[op.to]; if (!p && !/^N/.test(String(op.to))) { r.invalid = true; break; }
          r.kind = '新增要点'; r.where = where(p); r.after = String(op.text || ''); r.editable = true; r.warn = newNums(r.after, whole); break;
        }
        case 'edit_item': {
          if (!e || e.type !== 'I') { r.invalid = true; break; }
          const f = op.fields || op, names = { title: '名称', role: '职位/专业', date: '时间', location: '地点' }, bf = [], af = [];
          Object.keys(names).forEach(k => { if (typeof f[k] === 'string' && f[k] !== T(e.item[k])) { bf.push(names[k] + '：' + (T(e.item[k]) || '（空）')); af.push(names[k] + '：' + f[k]); } });
          if (!af.length) { r.invalid = true; break; }
          r.kind = '修改经历信息'; r.where = where(e); r.before = bf.join('\n'); r.after = af.join('\n'); break;
        }
        case 'add_item': {
          const p = map[op.to];
          r.kind = '新增经历'; r.where = p ? htmlToText(p.sec.title) : (op.section_title || ''); r.after = itemText(op.item || op);
          if (!p && !op.section_title && !/^N/.test(String(op.to))) r.invalid = true;
          r.warn = newNums(((op.item || op).bullets || []).join(' '), whole); break;
        }
        case 'add_section':
          r.kind = '新增板块'; r.where = String(op.title || '');
          r.after = (op.bullets || []).map(b => '· ' + b).concat((op.items || []).map(itemText)).join('\n') || '（空板块）';
          r.warn = newNums(r.after, whole); break;
        case 'edit_section': if (!e || e.type !== 'S') { r.invalid = true; break; } r.kind = '修改板块名'; r.before = htmlToText(e.sec.title); r.after = String(op.title || ''); break;
        case 'set_note': if (!e || e.type !== 'I') { r.invalid = true; break; } r.kind = '面试批注'; r.where = where(e); r.before = e.item.note || ''; r.after = String(op.text || ''); r.editable = true; break;
        case 'edit_header': {
          const bf = [], af = [];
          if (typeof op.name === 'string' && op.name.trim()) { bf.push('姓名：' + (htmlToText(m.name) || '（空）')); af.push('姓名：' + op.name); }
          if (typeof op.headline === 'string') { bf.push('定位：' + (T(m.contact[0] || '') || '（空）')); af.push('定位：' + op.headline); }
          if (op.contact != null) { bf.push('联系方式：' + (T(m.contact[1] || '') || '（空）')); af.push('联系方式：' + [].concat(op.contact).join(' ｜ ')); }
          if (!af.length) { r.invalid = true; break; }
          r.kind = '修改抬头'; r.before = bf.join('\n'); r.after = af.join('\n'); break;
        }
        case 'reorder_sections': {
          const names = (op.order || []).map(id => map[id] && map[id].type === 'S' ? htmlToText(map[id].sec.title) : null).filter(Boolean);
          if (!names.length) { r.invalid = true; break; }
          r.kind = '调整板块顺序'; r.before = m.sections.map(s => htmlToText(s.title)).join(' → '); r.after = names.join(' → '); break;
        }
        case 'reorder_bullets': {
          const p = map[op.in || op.id]; if (!p) { r.invalid = true; break; }
          r.kind = '调整要点顺序'; r.where = where(p);
          r.after = (op.order || []).map(id => map[id] && map[id].type === 'B' ? '· ' + T(map[id].arr[map[id].idx]) : null).filter(Boolean).join('\n'); break;
        }
        default: r.invalid = true;
      }
      rows.push(r);
    });
    return rows;
  }

  /* 整份回贴时：把新旧两版对比成操作列表 */
  function diffModels(a, b) {
    const ops = [], T = htmlToMd;
    const key = s => htmlToText(s).replace(/\s+/g, '').toLowerCase();
    const sid = new Map(), iid = new Map(), bids = new Map();
    walk(a, (type, id, e) => { if (type === 'S') sid.set(e.sec, id); else if (type === 'I') iid.set(e.item, id); else { if (!bids.has(e.arr)) bids.set(e.arr, []); bids.get(e.arr)[e.idx] = id; } });
    let nn = 0; const newId = () => 'N' + (++nn);
    const plainItem = it => ({ title: T(it.title), role: T(it.role), date: T(it.date), location: T(it.location), bullets: it.bullets.map(T) });

    const h = {};
    if (key(b.name) && key(b.name) !== key(a.name)) h.name = htmlToText(b.name);
    if (T(b.contact[0] || '') && T(b.contact[0] || '') !== T(a.contact[0] || '')) h.headline = T(b.contact[0]);
    if (T(b.contact[1] || '') && T(b.contact[1] || '') !== T(a.contact[1] || '')) h.contact = T(b.contact[1]);
    if (Object.keys(h).length) ops.push({ op: 'edit_header', ...h });

    function diffBullets(aArr, bArr, parentId) {
      const A = aArr.map(T), B = bArr.map(T), n = A.length, k = B.length, ids = bids.get(aArr) || [];
      const dp = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
      for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      let i = 0, j = 0, prev = null; const ga = [], gb = [];
      const flush = () => {
        const c = Math.min(ga.length, gb.length);
        for (let x = 0; x < c; x++) { ops.push({ op: 'edit', id: ids[ga[x]], text: B[gb[x]] }); prev = ids[ga[x]]; }
        for (let x = c; x < ga.length; x++) ops.push({ op: 'delete', id: ids[ga[x]] });
        for (let x = c; x < gb.length; x++) { const as = newId(), o = { op: 'add_bullet', to: parentId, text: B[gb[x]], as }; if (prev) o.after = prev; else o.position = 'start'; ops.push(o); prev = as; }
        ga.length = 0; gb.length = 0;
      };
      while (i < n && j < k) { if (A[i] === B[j]) { flush(); prev = ids[i]; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) ga.push(i++); else gb.push(j++); }
      while (i < n) ga.push(i++); while (j < k) gb.push(j++); flush();
    }

    const usedS = new Set(); let prevS = null; const orderB = [];
    b.sections.forEach(bs => {
      const as = a.sections.find(s => !usedS.has(s) && key(s.title) === key(bs.title));
      if (!as) { const id = newId(), o = { op: 'add_section', title: htmlToText(bs.title), bullets: bs.bullets.map(T), items: bs.items.map(plainItem), as: id }; if (prevS) o.after = prevS; else o.position = 'start'; ops.push(o); prevS = id; orderB.push(id); return; }
      usedS.add(as); const s = sid.get(as); prevS = s; orderB.push(s);
      diffBullets(as.bullets, bs.bullets, s);
      const usedI = new Set(); let prevI = null;
      bs.items.forEach(bi => {
        const ai = as.items.find(x => !usedI.has(x) && key(x.title) === key(bi.title));
        if (!ai) { const id = newId(), o = { op: 'add_item', to: s, item: plainItem(bi), as: id }; if (prevI) o.after = prevI; else o.position = 'start'; ops.push(o); prevI = id; return; }
        usedI.add(ai); const idd = iid.get(ai); prevI = idd;
        const f = {}; ['role', 'date', 'location'].forEach(k2 => { if (T(bi[k2]) !== T(ai[k2])) f[k2] = T(bi[k2]); });
        if (T(bi.title) !== T(ai.title)) f.title = T(bi.title);
        if (Object.keys(f).length) ops.push({ op: 'edit_item', id: idd, ...f });
        diffBullets(ai.bullets, bi.bullets, idd);
      });
      as.items.filter(x => !usedI.has(x)).forEach(x => ops.push({ op: 'delete', id: iid.get(x) }));
    });
    a.sections.filter(s => !usedS.has(s)).forEach(s => ops.push({ op: 'delete', id: sid.get(s) }));
    const orderA = a.sections.filter(s => usedS.has(s)).map(s => sid.get(s));
    if (orderA.join() !== orderB.filter(x => !/^N/.test(x)).join() || (orderB.some(x => /^N/.test(x)) && orderB.length > 1)) ops.push({ op: 'reorder_sections', order: orderB });
    return ops;
  }

  /* ================= 素材库合并 ================= */
  function mergeInto(master, m) {
    let added = 0;
    const key = s => htmlToText(s).replace(/\s+/g, '').toLowerCase();
    const addB = (dst, src) => { const have = new Set(dst.map(key)); src.forEach(b => { const k = key(b); if (k && !have.has(k)) { dst.push(b); have.add(k); added++; } }); };
    if (!htmlToText(master.name)) master.name = m.name;
    [0, 1].forEach(i => { if (!htmlToText(master.contact[i] || '')) master.contact[i] = m.contact[i] || ''; });
    m.sections.forEach(s => {
      let d = master.sections.find(x => key(x.title) === key(s.title));
      if (!d) { d = newSection(s.title); master.sections.push(d); }
      addB(d.bullets, s.bullets);
      let pos = 0;
      s.items.forEach(it => {
        let di = d.items.find(x => key(x.title) === key(it.title));
        if (!di) { di = newItem(); di.title = it.title; d.items.splice(pos, 0, di); added++; }
        pos = d.items.indexOf(di) + 1;
        ['role', 'date', 'location'].forEach(k => { if (it[k]) di[k] = it[k]; });
        if (it.note && !di.note) di.note = it.note;
        addB(di.bullets, it.bullets);
      });
    });
    return added;
  }
  function countModel(m) { let items = 0, bullets = 0; m.sections.forEach(s => { bullets += s.bullets.length; items += s.items.length; s.items.forEach(i => { bullets += i.bullets.length; }); }); return { sections: m.sections.length, items, bullets }; }

  /* ================= 行内格式拆片（给 Word 导出用） ================= */
  function inlineRuns(html) {
    const out = [], st = { b: 0, i: 0, href: [], u: [], size: [] };
    const re = /<(\/?)(b|i|a|span)\b([^>]*)>|<[^>]*>|([^<]+)/gi; let m;
    while ((m = re.exec(String(html || '')))) {
      if (m[4] != null) { out.push({ text: unescHtml(m[4]), b: st.b > 0, i: st.i > 0, href: st.href[st.href.length - 1] || '', u: st.u[st.u.length - 1] || '', size: st.size[st.size.length - 1] || 0 }); continue; }
      if (!m[2]) continue;
      const close = m[1] === '/', tag = m[2].toLowerCase();
      if (tag === 'b') st.b += close ? -1 : 1;
      else if (tag === 'i') st.i += close ? -1 : 1;
      else if (tag === 'a') { if (close) { st.href.pop(); st.u.pop(); } else { st.href.push(unescHtml((m[3].match(/href="([^"]*)"/) || [])[1] || '')); st.u.push((m[3].match(/data-u="(show|off)"/) || [])[1] || ''); } }
      else if (close) st.size.pop(); else st.size.push(parseFloat((m[3].match(/font-size:\s*([\d.]+)pt/) || [])[1]) || 0);
    }
    return out;
  }

  /* ================= 机筛视角 ================= */
  function plainText(m) {
    const T = htmlToText, L = [];
    if (T(m.name)) L.push(T(m.name));
    m.contact.map(T).filter(Boolean).forEach(c => L.push(c));
    if (T(m.tags)) L.push(T(m.tags));
    m.sections.forEach(s => {
      L.push('', T(s.title));
      s.bullets.map(T).filter(Boolean).forEach(b => L.push('- ' + b));
      s.items.forEach(it => {
        if (it.hidden) return;                    // 在这个版本里隐藏的经历，不进纯文本
        const head = [T(it.title), T(it.role), T(it.date), T(it.location)].filter(Boolean).join('  ');
        if (head) L.push(head);
        it.bullets.map(T).filter(Boolean).forEach(b => L.push('- ' + b));
      });
    });
    return L.join('\n').trim();
  }
  function atsWarnings(m) {
    const out = [], s = m.style || {}, add = (lv, msg) => out.push({ lv, msg });
    if (s.layout === 'side') add('warn', '当前是「标题侧栏」版式，属于两栏结构，部分招聘系统会把板块标题和正文读乱。网申上传时建议换成单栏样式');
    if (s.date === 'left') add('warn', '当前是「左侧时间列」，也是两栏结构，个别系统会把时间和内容拆开读');
    if (s.head === 'block') add('tip', '抬头是深色色块配白字，绝大多数系统能读，保险起见网申可以换成普通抬头');
    const odd = m.sections.map(x => htmlToText(x.title)).filter(t => t && !isSectionHeading(t));
    if (odd.length) add('tip', `板块名「${odd.join('」「')}」不是常见叫法，机器可能没法归类。常见叫法如：教育经历、工作经历、实习经历、项目经历、技能`);
    const contact = m.contact.map(htmlToText).join(' ');
    if (!/\d{3}[\s-]?\d{4}[\s-]?\d{4}|\d{7,}/.test(contact) || !/@/.test(contact)) add('warn', '抬头里缺手机号或邮箱，机筛通常要靠它们建档');
    if (/待补充/.test(toMd(m))) add('warn', '还有「待补充」占位没填，投出去之前要处理');
    if (!out.length) add('ok', '当前样式是单栏、纯文字结构，对机筛友好');
    return out;
  }
  // 拿用户导出的 PDF 里提取的文字，核对简历内容有没有丢、顺序有没有乱
  function atsVerify(m, text) {
    const norm = x => String(x || '').replace(/[\s​●○▪➤–·•-]+/g, '').toLowerCase();
    const hay = norm(text), T = htmlToText, missing = [];
    let total = 0;
    const need = (label, v) => { const k = norm(T(v)); if (!k) return -1; total++; const p = hay.indexOf(k); if (p < 0) missing.push({ label, text: T(v) }); return p; };
    need('姓名', m.name);
    m.contact.forEach(c => need('抬头', c));
    const pos = [];
    m.sections.forEach(s => {
      const p = need('板块标题', s.title); if (p >= 0) pos.push(p);
      s.bullets.forEach(b => need('要点', b));
      s.items.forEach(it => { need('经历名称', it.title); need('职位/专业', it.role); need('时间', it.date); it.bullets.forEach(b => need('要点', b)); });
    });
    const orderOk = pos.every((p, i) => i === 0 || p >= pos[i - 1]);
    return { total, missing, orderOk, chars: hay.length };
  }

  /* ================= JD 关键词（不用 AI） ================= */
  const KW_DICT = ('数据分析 用户研究 用户增长 用户运营 内容运营 活动运营 社群运营 产品运营 新媒体运营 电商运营 增长策略 产品规划 产品设计 需求分析 竞品分析 市场调研 行业研究 用户画像 用户分层 用户体验 交互设计 视觉设计 原型设计 项目管理 团队管理 跨部门协作 跨团队协作 商业分析 商业化 供应链 风险控制 风控 财务分析 财务建模 估值 尽职调查 审计 税务 预算管理 成本控制 ' +
    '机器学习 深度学习 大模型 自然语言处理 计算机视觉 推荐系统 推荐算法 搜索算法 数据挖掘 数据仓库 数据建模 数据可视化 数据治理 数据埋点 埋点 指标体系 归因分析 漏斗分析 留存 转化率 复购 拉新 促活 裂变 私域 投放 广告投放 品牌营销 整合营销 公关 文案 短视频 直播 种草 ' +
    '前端 后端 全栈 微服务 分布式 高并发 高可用 性能优化 架构设计 系统设计 数据库 中间件 容器 云原生 自动化测试 测试用例 持续集成 嵌入式 算法 数据结构 操作系统 计算机网络 ' +
    '合同审查 合规 法律研究 知识产权 招聘 培训 绩效 薪酬 员工关系 组织发展 客户成功 销售 大客户 渠道 商务拓展 客户关系 谈判 采购 仓储 物流 质量管理 精益 ' +
    'B端 C端 G端 SaaS A/B测试 A/B实验 AB实验 PRD MRD 从0到1 0到1 英语 日语 CET-6 CET-4 雅思 托福 CPA CFA 法律职业资格 PMP 本科 硕士 博士').split(/\s+/);
  const EN_STOP = new Set('and or the of to in for with a an is are be you we our will as at on by from etc job jd if it this that have has can not no more than plus who your their them all any about into over per via e.g i.e eg ie www com http https'.split(' '));
  const ZH_STOP = new Set('负责 具备 具有 相关 以上 优先 能力 经验 工作 岗位 职位 要求 熟悉 了解 掌握 良好 较强 团队 公司 我们 进行 以及 或者 能够 并且 通过 根据 包括 完成 参与 支持 协助 推动 提升 优化 持续 有效 一定 其他 任职 职责 描述 资格 条件 专业 学历 毕业 年以上 以上学历 优秀 善于 乐于 积极 主动 认真 细心 责任心 沟通 协调 合作 学习 思维 逻辑 意识 精神 态度 需要 可以 对于 关于 以下 如下 方面 内容 情况 问题 方式 方法 过程 结果 目标 需求 业务 部门 同事 领导 汇报 日常 定期 及时 独立 深入 全面 快速 不断 加分 加分项 福利 薪资 地点 时间 实习 全职 每周 至少 岗位职责 任职要求 任职资格 职位描述 工作内容 工作职责 我们希望 你将 你需要 欢迎 加入 提供 机会 发展 平台 氛围 以上者'.split(' '));
  function extractKeywords(jd) {
    const text = String(jd || ''), low = text.toLowerCase(), found = new Map();
    const add = (k, pos, w) => { const key = k.toLowerCase(); if (!found.has(key)) found.set(key, { k, pos, w }); };
    KW_DICT.forEach(k => { const p = low.indexOf(k.toLowerCase()); if (p >= 0) add(k, p, 2); });
    const re = /[A-Za-z][A-Za-z0-9+#]*(?:[.\/-][A-Za-z0-9+#]+)*/g; let m;
    while ((m = re.exec(text))) { const t = m[0]; if (t.length < 2 || EN_STOP.has(t.toLowerCase())) continue; add(t, m.index, 2); }
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {          // 浏览器自带的中文分词：取 JD 里出现两次以上的词
      const cnt = new Map();
      for (const sg of new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)) {
        const w = sg.segment; if (!sg.isWordLike || !/^[一-龥]{2,6}$/.test(w) || ZH_STOP.has(w)) continue;
        const c = cnt.get(w) || { n: 0, pos: sg.index }; c.n++; cnt.set(w, c);
      }
      const picked = [...found.keys()];
      cnt.forEach((c, w) => { if (c.n >= 2 && !picked.some(p => p.includes(w))) add(w, c.pos, 1); });
    }
    return [...found.values()].sort((a, b) => b.w - a.w || a.pos - b.pos).slice(0, 40).sort((a, b) => a.pos - b.pos).map(x => x.k);
  }
  function hasKeyword(low, k) {
    const key = String(k).toLowerCase().trim(); if (!key) return false;
    if (/^[\x21-\x7e]+$/.test(key)) return new RegExp('(^|[^a-z0-9])' + key.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + '($|[^a-z0-9])').test(low);
    return low.includes(key);
  }
  function coverage(m, kws) {
    const low = plainText(m).toLowerCase(), hit = [], miss = [];
    (kws || []).forEach(k => (hasKeyword(low, k) ? hit : miss).push(k));
    return { hit, miss };
  }

  /* ================= 留痕：改动统计 / 面试准备稿 ================= */
  /* ---------- 修改记录用的差异：按 id 对应（改了名字也能认出是同一段），输出人话 ---------- */
  function historyDiff(a, b) {
    const T = x => htmlToText(x || '').replace(/\s+/g, ' ').trim(), groups = [];
    const clip = (x, n = 30) => (x.length > n ? x.slice(0, n) + '…' : x);
    const add = (where, part, entry) => { let g = groups.find(x => x.where === where); if (!g) { g = { where, parts: [], entries: [] }; groups.push(g); } if (part) g.parts.push(part); if (entry) g.entries.push(entry); };
    const nm = (x, d) => T(x) || d;
    // 抬头
    if (T(a.name) !== T(b.name)) add('姓名', `改成「${clip(T(b.name))}」`, { kind: '修改', label: '姓名', before: T(a.name), after: T(b.name) });
    if (T((a.contact || [])[0]) !== T((b.contact || [])[0])) add('求职意向', `改成「${clip(T((b.contact || [])[0]))}」`, { kind: '修改', label: '求职意向', before: T((a.contact || [])[0]), after: T((b.contact || [])[0]) });
    if (T((a.contact || [])[1]) !== T((b.contact || [])[1])) add('联系方式', '有改动', { kind: '修改', label: '联系方式', before: T((a.contact || [])[1]), after: T((b.contact || [])[1]) });
    if (T(a.tags) !== T(b.tags)) add('能力标签', `改成「${clip(T(b.tags))}」`, { kind: '修改', label: '能力标签', before: T(a.tags), after: T(b.tags) });
    // 按 id 对应，id 对不上的再按名字对
    function pair(la, lb, key) {
      const pa = new Map(), usedB = new Set(), rest = [];
      la.forEach(x => { const y = lb.find(z => z.id && z.id === x.id && !usedB.has(z)); if (y) { pa.set(x, y); usedB.add(y); } else rest.push(x); });
      rest.forEach(x => { const k = key(x); const y = k && lb.find(z => !usedB.has(z) && key(z) === k); if (y) { pa.set(x, y); usedB.add(y); } });
      return { pa, onlyA: la.filter(x => !pa.has(x)), onlyB: lb.filter(x => !usedB.has(x)) };
    }
    function bullets(aArr, bArr, where, what) {
      const A = aArr.map(T), B = bArr.map(T), n = A.length, k = B.length;
      const dp = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
      for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      let i = 0, j = 0; const ga = [], gb = [], ed = [], ad = [], de = [];
      const flush = () => {
        const c = Math.min(ga.length, gb.length);
        for (let x = 0; x < c; x++) ed.push({ no: gb[x] + 1, before: A[ga[x]], after: B[gb[x]] });
        for (let x = c; x < ga.length; x++) de.push({ before: A[ga[x]] });
        for (let x = c; x < gb.length; x++) ad.push({ no: gb[x] + 1, after: B[gb[x]] });
        ga.length = 0; gb.length = 0;
      };
      while (i < n && j < k) { if (A[i] === B[j]) { flush(); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) ga.push(i++); else gb.push(j++); }
      while (i < n) ga.push(i++); while (j < k) gb.push(j++); flush();
      if (ed.length) add(where, `改了 ${ed.length} 条${what}`, null);
      if (ad.length) add(where, `新增 ${ad.length} 条${what}`, null);
      if (de.length) add(where, `删除 ${de.length} 条${what}`, null);
      ed.forEach(x => add(where, null, { kind: '修改', label: `第 ${x.no} 条${what}`, before: x.before, after: x.after }));
      ad.forEach(x => add(where, null, { kind: '新增', label: `第 ${x.no} 条${what}`, after: x.after }));
      de.forEach(x => add(where, null, { kind: '删除', label: what, before: x.before }));
    }
    const sk = s => T(s.title).replace(/\s+/g, '').toLowerCase();
    const sp = pair(a.sections || [], b.sections || [], sk);
    sp.onlyA.forEach(s => add(`板块「${nm(s.title, '未命名')}」`, `删除了整个板块（${s.items.length} 段经历、${s.bullets.length} 条内容）`, { kind: '删除', label: '整个板块', before: [...s.items.map(i => nm(i.title, '未命名经历')), ...s.bullets.map(T)].join('\n') }));
    sp.onlyB.forEach(s => add(`板块「${nm(s.title, '未命名')}」`, `新增了整个板块（${s.items.length} 段经历、${s.bullets.length} 条内容）`, { kind: '新增', label: '整个板块', after: [...s.items.map(i => nm(i.title, '未命名经历')), ...s.bullets.map(T)].join('\n') }));
    sp.pa.forEach((bs, as) => {
      const st = nm(bs.title, '未命名板块'), sw = `板块「${st}」`;
      if (T(as.title) !== T(bs.title)) add(sw, `板块名改成「${st}」`, { kind: '修改', label: '板块名', before: T(as.title), after: T(bs.title) });
      bullets(as.bullets || [], bs.bullets || [], sw, '内容');
      const ip = pair(as.items || [], bs.items || [], i => T(i.title).replace(/\s+/g, '').toLowerCase());
      ip.onlyA.forEach(i => add(`${st} › ${nm(i.title, '未命名经历')}`, '删除了这段经历', { kind: '删除', label: '整段经历', before: (i.bullets || []).map(T).join('\n') || nm(i.title, '') }));
      ip.onlyB.forEach(i => add(`${st} › ${nm(i.title, '未命名经历')}`, `新增了这段经历（${(i.bullets || []).length} 条要点）`, { kind: '新增', label: '整段经历', after: [[T(i.role), T(i.date)].filter(Boolean).join('　'), ...(i.bullets || []).map(T)].filter(Boolean).join('\n') }));
      ip.pa.forEach((bi, ai) => {
        const w = `${st} › ${nm(bi.title, '未命名经历')}`;
        [['title', '名称'], ['role', '职位／专业'], ['date', '时间'], ['location', '地点']].forEach(([k, lab]) => {
          if (T(ai[k]) !== T(bi[k])) add(w, `${lab}改成「${clip(T(bi[k])) || '（空）'}」`, { kind: '修改', label: lab, before: T(ai[k]), after: T(bi[k]) });
        });
        if (!!ai.hidden !== !!bi.hidden) add(w, bi.hidden ? '设为隐藏（导出不含）' : '取消隐藏', { kind: '修改', label: '显示', before: ai.hidden ? '隐藏' : '显示', after: bi.hidden ? '隐藏' : '显示' });
        if ((ai.note || '') !== (bi.note || '')) add(w, '面试批注有改动', null);
        bullets(ai.bullets || [], bi.bullets || [], w, '要点');
      });
      const oa = ip.pa.size && [...as.items].filter(x => ip.pa.has(x)).map(x => ip.pa.get(x)), ob = [...bs.items].filter(x => oa && oa.includes(x));
      if (oa && oa.length > 1 && oa.some((x, i) => x !== ob[i])) add(sw, '调整了经历的先后顺序', { kind: '修改', label: '经历顺序', before: oa.map(x => nm(x.title, '未命名')).join(' → '), after: ob.map(x => nm(x.title, '未命名')).join(' → ') });
    });
    const ca = [...sp.pa.keys()], cb = (b.sections || []).filter(x => [...sp.pa.values()].includes(x)), ma = ca.map(x => sp.pa.get(x));
    if (ca.length > 1 && ma.some((x, i) => x !== cb[i])) add('板块顺序', '调整了板块的先后顺序', { kind: '修改', label: '板块顺序', before: ca.map(x => nm(x.title, '未命名')).join(' → '), after: cb.map(x => nm(x.title, '未命名')).join(' → ') });
    return groups;
  }

  function summarizeOps(ops) {
    const s = { add: 0, mod: 0, del: 0 };
    (ops || []).forEach(o => { if (/^add_/.test(o.op)) s.add++; else if (o.op === 'delete') s.del++; else s.mod++; });
    return s;
  }
  function prepDoc(m) {
    const T = htmlToMd, o = ['# ' + (htmlToText(m.name) || '我') + ' · 面试准备稿', ''];
    m.sections.forEach(s => {
      if (!s.items.length) return;
      o.push('## ' + htmlToText(s.title), '');
      s.items.forEach(it => {
        o.push('### ' + [T(it.title), T(it.role), T(it.date)].filter(Boolean).join(' ｜ '), '');
        if (it.bullets.length) { o.push('**简历上写的：**', ''); it.bullets.forEach(b => o.push('- ' + T(b))); o.push(''); }
        o.push('**面试怎么讲：**', '', ((it.note || '').trim().replace(/^##\s*(.*)$/gm, '**$1**')) || '（还没写）', '');
      });
    });
    return o.join('\n');
  }
  const VAGUE = ['熟练掌握', '精通', '良好的沟通', '沟通能力强', '吃苦耐劳', '团队合作精神', '团队协作精神', '学习能力强', '认真负责', '积极主动', '责任心强', '抗压能力强', '执行力强', '工作踏实'];

  /* ================= 校招 / 社招 ================= */
  const ORDER = {
    campus: ['教育|学历', '实习', '工作', '项目', '科研|研究|论文|发表', '校园|在校|学生|社团|实践|志愿', '获奖|荣誉|奖', '技能|证书|语言', '评价|总结|简介|优势', '兴趣'],
    social: ['意向|优势|总结|简介|评价|概述', '工作', '项目', '实习', '技能|证书|语言|核心能力', '教育|学历', '获奖|荣誉|奖', '科研|研究|论文|发表', '校园|在校|学生|社团|实践|志愿', '兴趣'],
  };
  const rankOf = (title, mode) => { const t = htmlToText(title); const k = ORDER[mode === 'social' ? 'social' : 'campus'].findIndex(p => new RegExp(p).test(t)); return k < 0 ? 50 : k; };
  function reorderByMode(m, mode, eduFirst) {      // eduFirst：学历是强项的人，把教育经历顶到最前
    const arr = m.sections.map((s, i) => ({ s, i, r: eduFirst && /教育|学历/.test(htmlToText(s.title)) ? -1 : rankOf(s.title, mode) }));
    arr.sort((x, y) => x.r - y.r || x.i - y.i);
    m.sections = arr.map(x => x.s);
    return m;
  }
  const STRENGTH = { edu: /教育|学历/, company: /工作|实习/, project: /项目|科研|研究/, skill: /技能|证书|语言|核心能力/ };
  function reorderByStrength(m, mode, key) {      // 强项板块排最前，其余按校招/社招惯例
    const re = STRENGTH[key]; if (!re) return m;
    const arr = m.sections.map((s, i) => ({ s, i, r: re.test(htmlToText(s.title)) ? -1 : rankOf(s.title, mode) }));
    arr.sort((x, y) => x.r - y.r || x.i - y.i);
    m.sections = arr.map(x => x.s);
    return m;
  }
  /* ================= 夸大与证据自查（借鉴 ASu 的审计思路：只提示、不判定，状态分五档） ================= */
  function auditClaims(m) {
    const out = [], T = htmlToText;
    const push = (st, text, why) => out.push({ st, text: text.length > 40 ? text.slice(0, 40) + '…' : text, why });
    m.sections.forEach(s => s.items.forEach(it => {
      const role = T(it.role) + T(it.title);
      it.bullets.map(T).filter(Boolean).forEach(t => {
        if (/(主导|独立负责|全权负责|牵头|Owner|owner|核心作者|核心成员)/.test(t) && /(实习|助理|助教|见习)/.test(role)) push('部分证实', t, '角色强度：实习或助理岗位写「主导／独立负责」，需要能说清哪一块是你独立做的');
        if (/(0\s*(到|→|-|至)\s*1|从零)/.test(t)) push('暂不可核验', t, '「0 到 1」要说明 0 指什么：新服务、新流程还是新策略');
        if (/(最年轻|首个|第一|唯一|最大|最高|最早|行业领先|首创|业内)/.test(t)) push('缺乏支持', t, '最高级措辞缺比较范围：和谁比、统计口径是什么');
        if (/\d+(\.\d+)?\s*%/.test(t) && !/(从|由).{0,12}(到|至)|同比|环比|较|相比|对比|基线|个月|季度|周|天|年内|月内/.test(t)) push('暂不可核验', t, '百分比缺基线或时间窗口：相对什么、多长时间内');
        if (/(团队|公司|部门|平台|全站)/.test(t) && /\d/.test(t) && /(收入|营收|GMV|DAU|用户数|增长|提升)/.test(t) && !/(我|个人|本人|负责的|其中)/.test(t)) push('部分证实', t, '像是团队或公司整体的结果：个人贡献占多少，要能说清');
        if (/(规划|计划|探索|预研|拟|准备)/.test(t) && /(上线|提升|增长|降低|节省|达到)/.test(t)) push('部分证实', t, '规划中的方向和已交付的结果混写：分开写，规划不要写成已上线收益');
      });
    }));
    return out;
  }
  /* ================= 中文排版规范、技术名词大小写、弱动词（纯本地规则） ================= */
  const TECH = ['MySQL', 'GitHub', 'JavaScript', 'TypeScript', 'Python', 'Redis', 'Linux', 'Excel', 'Figma', 'Tableau', 'PowerPoint', 'Photoshop', 'Docker', 'Kubernetes', 'PostgreSQL', 'MongoDB', 'SQL', 'PRD', 'API', 'ChatGPT'];
  const WEAK_RE = /^(负责|参与|协助|配合|做了|进行|开展)/;
  const STRONG_VERBS = ['主导', '搭建', '设计', '推动', '落地', '优化', '重构', '拆解', '沉淀'];
  function styleIssues(m) {
    const T = htmlToText, all = [T(m.name), ...m.contact.map(T)];
    m.sections.forEach(s => { s.bullets.forEach(b => all.push(T(b))); s.items.forEach(i => { all.push(T(i.title), T(i.role)); i.bullets.forEach(b => all.push(T(b))); }); });
    const joined = all.join('\n'), wrong = new Set();
    TECH.forEach(p => { (joined.match(new RegExp('(?<![A-Za-z])' + p + '(?![A-Za-z])', 'gi')) || []).forEach(x => { if (x !== p) wrong.add(x + '→' + p); }); });
    const mix = all.filter(t => /[一-龥][A-Za-z]|[A-Za-z][一-龥]/.test(t)).length;
    let weak = 0; m.sections.forEach(s => s.items.forEach(i => i.bullets.forEach(b => { if (WEAK_RE.test(T(b))) weak++; })));
    return { tech: [...wrong], mix, weak };
  }
  /* ================= 按岗位类型的技能分类建议（只给分类，不替用户填内容） ================= */
  const ROLE_SKILLS = {
    '后端／开发': ['编程语言', '框架', '数据库', '分布式与中间件', '运维与工具'],
    '产品经理': ['产品方法', '数据能力', '工具', '行业认知', '语言'],
    '运营／增长': ['增长方法', '内容策划', '数据分析', '工具', '语言'],
    '设计': ['设计能力', '设计工具', '方法论', '作品集'],
    '市场／品牌': ['品牌策略', '内容营销', '投放渠道', '数据归因'],
    '财务／金融': ['专业能力', '建模估值', '数据工具', '行业理解', '证书'],
    '人力资源': ['HR 专业能力', '业务理解', '数据敏感度', '软技能'],
    '数据分析': ['分析方法', '编程与 SQL', '可视化工具', '业务理解'],
  };
  // 「概括：详细描述」→ 概括加粗。只处理有冒号、冒号前不超过 14 字、且还没加粗的要点
  function boldLead(html) {
    const t = String(html || '');
    if (/^<b>/.test(t)) return t;
    const k = t.search(/[:：]/);
    if (k < 2 || k > 14 || /<[^>]*$/.test(t.slice(0, k))) return t;
    return '<b>' + t.slice(0, k) + '</b>' + t.slice(k);
  }
  function applyBoldLead(m) {
    let n = 0;
    const f = arr => arr.forEach((b, i) => { const r = boldLead(b); if (r !== b) { arr[i] = r; n++; } });
    m.sections.forEach(s => { f(s.bullets); s.items.forEach(it => f(it.bullets)); });
    return n;
  }
  // 取消概括加粗：只去掉要点开头「<b>概括</b>：」那一段的加粗，句子中间自己加的粗体不动
  function unboldLead(html) {
    return String(html || '').replace(/^<b>([^<]{1,30})<\/b>(?=\s*[:：])/, '$1');
  }
  function applyUnboldLead(m) {
    let n = 0;
    const f = arr => arr.forEach((b, i) => { const r = unboldLead(b); if (r !== b) { arr[i] = r; n++; } });
    m.sections.forEach(s => { f(s.bullets); s.items.forEach(it => f(it.bullets)); });
    return n;
  }
  function modeOf(m) { return m.sections.some(x => /工作/.test(htmlToText(x.title)) && x.items.length) ? 'social' : 'campus'; }      // 不再让用户选校招/社招：看简历里有没有「工作经历」来推断
  function checkResume(m, pages) {
    const mode = modeOf(m);
    const out = [], add = (lv, msg) => out.push({ lv, msg });
    const titles = m.sections.map(s => htmlToText(s.title));
    const find = re => titles.findIndex(t => re.test(t));
    const contact = m.contact.map(htmlToText).join(' ');
    if (!htmlToText(m.name)) add('warn', '还没有填写姓名');
    if (!/\d{3}[\s-]?\d{4}[\s-]?\d{4}|\d{7,}/.test(contact)) add('warn', '抬头里没有找到手机号');
    if (!/@/.test(contact)) add('warn', '抬头里没有找到邮箱');
    const bl = []; m.sections.forEach(s => { bl.push(...s.bullets); s.items.forEach(i => bl.push(...i.bullets)); });
    const texts = bl.map(htmlToText).filter(Boolean);
    const todo = texts.filter(t => /待补充/.test(t)).length;
    if (todo) add('warn', `还有 ${todo} 处「待补充」占位没有填`);
    const long = texts.filter(t => t.length > 75).length;
    if (long) add('tip', `${long} 条要点超过 75 字，建议拆分或精简`);
    const vague = VAGUE.filter(w => texts.some(t => t.includes(w)));
    if (vague.length) add('tip', `出现了人人都会写、又没法验证的词：${vague.join('、')}。换成具体做过的事或结果更有说服力`);
    const duty = []; m.sections.forEach(s => s.items.forEach(i => i.bullets.map(htmlToText).forEach(t => { if (/^(负责|参与|协助|配合|跟进|参加)/.test(t) && !/\d/.test(t)) duty.push(t); })));
    if (duty.length) add('tip', `${duty.length} 条要点只写了职责、没写结果（以「负责／参与／协助」开头且没有数字），例如：「${duty[0].slice(0, 24)}${duty[0].length > 24 ? '…' : ''}」`);
    const exp = []; m.sections.forEach(s => s.items.forEach(i => exp.push(...i.bullets.map(htmlToText).filter(Boolean))));
    if (exp.length >= 4) { const withNum = exp.filter(t => /\d/.test(t)).length; if (withNum / exp.length < 0.4) add('tip', `经历要点里只有 ${withNum}/${exp.length} 条带数字，尽量补上规模、比例或结果`); }
    let noDate = 0, empty = 0; m.sections.forEach(s => s.items.forEach(i => { if (!htmlToText(i.date)) noDate++; if (!htmlToText(i.title)) empty++; }));
    if (noDate) add('tip', `${noDate} 段经历没有写起止时间`);
    if (empty) add('warn', `${empty} 段经历没有写名称`);
    const edu = find(/教育|学历/), work = find(/工作/), intern = find(/实习/), proj = find(/项目/), sum = find(/优势|总结|简介|评价|概述/);
    let expItems = 0, expBullets = 0;
    m.sections.forEach(x => { if (/工作|实习|项目|科研|研究|校园|在校|学生|社团|实践|志愿/.test(htmlToText(x.title))) x.items.forEach(i => { expItems++; expBullets += i.bullets.map(htmlToText).filter(Boolean).length; }); });
    const thin = (expItems > 0 || m.sections.some(x => /工作|实习|项目/.test(htmlToText(x.title)))) && (expItems < 2 || expBullets < 4);
    if (mode === 'social') {
      if (pages > 1) add('warn', `当前 ${pages} 页，建议控制在 1 页（可用「一页适配」，或精简经历）`);
      if (intern >= 0 && work < 0) add('warn', '有「实习经历」但没有「工作经历」。简历以正式工作为主时：如果这个板块里其实是正式工作，把板块名改成「工作经历」');
      else if (work < 0) add('warn', '有工作经验的简历通常需要「工作经历」板块');
      else if (intern >= 0) add('tip', '有几年工作经验后，简历以工作经历和项目经历为主。，「实习经历」可以删掉，或只留和目标岗位最相关的一两条');
      if (work >= 0 && m.sections[work].items.length > 1) {          // 工作经历应当倒序：最近的在最前
        const ym = it => { const t = htmlToText(it.date), k = t.match(/((?:19|20)\d{2})\D{0,2}(\d{1,2})?/); return k ? (+k[1]) * 12 + (+(k[2] || 1)) : null; };
        const v = m.sections[work].items.map(ym).filter(x => x != null);
        if (v.some((x, i) => i > 0 && x > v[i - 1])) add('tip', '工作经历建议按时间倒序排列，最近的一段放在最前面');
      }
      if (proj < 0 && work >= 0) add('tip', '可以加一个「项目经历」板块，挑 2–3 个和目标岗位最相关的项目，写清背景、你的职责和结果');
      if (!m.orderLocked && edu >= 0 && work >= 0 && edu < work) add('tip', '有工作经验时，一般把工作经历放在教育经历前面。如果学历是你的强项，放前面也完全可以：在「板块顺序」里勾选固定，就不再提醒');
      if (thin) add('tip', `工作和项目经历偏少（${expItems} 段经历、${expBullets} 条要点）。简历的篇幅主要靠它撑起来：每段工作至少写 3–4 条，说明负责的范围和结果；做过但没写进来的项目、跨部门协作、带新人等也可以补上。可以到「AI」标签让 AI 追问你`);
      if (sum < 0) add('tip', '可以在最上方加 2–3 句「个人优势」，概括年限、领域和代表性成果');
      if (/主修课程|GPA|绩点/i.test(toMd(m))) add('tip', '工作几年后一般不需要写 GPA 和主修课程，除非非常亮眼');
    } else {
      if (pages > 1) add('warn', `当前 ${pages} 页，建议控制在 1 页（可用「一页适配」）`);
      if (edu < 0) add('warn', '需要有「教育经历」板块');
      else if (!m.orderLocked && edu !== 0 && !(sum === 0 && edu === 1)) add('tip', '应届或在校时，一般把教育经历放在最前面。如果实习或项目才是你的强项，可以在「板块顺序」里调整并固定');
      if (intern < 0 && proj < 0 && work < 0) add('tip', '没有实习或项目经历板块；课程项目、竞赛、社团工作都可以写成经历。不知道怎么写的话，到「AI」标签点「不知道写什么？让 AI 追问我」，一问一答把细节问出来');
      else if (thin) add('tip', `经历部分偏少（${expItems} 段经历、${expBullets} 条要点）。课程大作业、竞赛、社团和学生工作、科研助理、个人作品都可以写成一段经历，每段写清「做了什么、你负责哪块、结果如何」；可以到「AI」标签点「不知道写什么？让 AI 追问我」`);
      if (edu >= 0 && !/GPA|绩点|排名|前\s*\d+\s*%/i.test(toMd(m))) add('tip', '成绩不错的话，可以在教育经历里写 GPA 或排名');
    }
    {   // 时间线：空窗期与频繁跳槽
      const ymOf = (y, mo) => (+y) * 12 + (+(mo || 1)), now = new Date(), nowYm = ymOf(now.getFullYear(), now.getMonth() + 1), per = [];
      m.sections.forEach(s => { if (!/工作|实习/.test(htmlToText(s.title))) return; s.items.forEach(it => {
        const k = htmlToText(it.date).match(/((?:19|20)\d{2})\D{0,2}(\d{1,2})?\s*[-–—~至到]+\s*(?:((?:19|20)\d{2})\D{0,2}(\d{1,2})?|至今|今|现在|present|now)/i);
        if (k) per.push([ymOf(k[1], k[2]), k[3] ? ymOf(k[3], k[4]) : nowYm]);
      }); });
      per.sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < per.length; i++) {
        const gap = per[i][0] - per[i - 1][1];
        if (gap >= 4) { add('tip', `两段经历之间有约 ${gap} 个月的空档。面试官会问，简历上可以用一句话说明（备考、进修、家庭原因、自由职业等），比留白更好`); break; }
      }
      const short = per.filter(p => p[1] - p[0] < 12 && p[1] < nowYm).length;
      if (per.length >= 3 && short >= 2) add('tip', `有 ${short} 段经历不满一年。可以在对应经历里用一句话交代原因（项目制、公司调整、转方向等），并让经历之间看得出一条职业主线`);
    }
    if (!m.orderLocked || true) {
      const tooMany = pages > 1 && expItems >= 5;
      if (tooMany) add('tip', `经历有 ${expItems} 段、${expBullets} 条要点，已经超出建议篇幅。可以在「AI 助手」页「按岗位定制」里粘贴 JD，点「按岗位精简」，让 AI 判断哪些保留、哪些压成一两条、哪些删掉（改动会先给你对照）`);
    }
    {
      const sI = styleIssues(m), ac = auditClaims(m);
      if (sI.tech.length) add('tip', `技术名词大小写不统一：${sI.tech.slice(0, 5).join('、')}`);
      if (sI.mix) add('tip', `${sI.mix} 处中文和英文或数字之间没有空格（排版规范建议加空格，如「使用 Python 开发」）`);
      if (sI.weak) add('tip', `${sI.weak} 条要点用了「负责／参与／进行」这类弱动词，可以换成：${STRONG_VERBS.join('、')}`);
      if (ac.length) add('tip', `夸大与证据自查：${ac.length} 处表述建议准备证据或写得更准确，例如「${ac[0].text}」：${ac[0].why}`);
    }
    {
      const ls = extractLinks(m), bad = ls.filter(l => linkIssues(l).length);
      if (bad.length) add('tip', `${bad.length} 个链接有问题（如：把网址当文字、用了 http、没有文字）。到「AI 助手」页的「链接清单」里可以逐个查看和修改`);
    }
    contactIssues(m).forEach(x => add('warn', x.msg));
    {
      const ml = missingLead(m);
      if (ml.length) { const n = ml.reduce((a, r) => a + r.idx.length, 0); add('tip', `${ml.length} 段经历里有 ${n} 条要点没有「概括」，而同一段的其他要点有：${ml.slice(0, 3).map(r => '「' + r.where + '」').join('')}${ml.length > 3 ? ' 等' : ''}。建议统一加上「概括：…」，或统一不加（在编辑区这些要点右上角有「缺概括」标记）`); }
    }
    {
      if (!htmlToText(m.tags) && m.sections.some(s => s.items.length)) add('tip', '抬头下面可以加 3–5 个「能力标签」（如：用户研究、数据分析、需求拆解），让对方十秒内看到你为什么适合这个岗位');
    }
    if (!out.length) add('ok', '没有发现明显问题');
    return out;
  }

  /* ================= 链接：括号显示网址 ================= */
  /* 全局设置 style.url = show 时，所有链接后面附括号网址；单条链接可用 data-u="show"（强制显示）/ data-u="off"（强制不显示、也不带 ↗）覆盖 */
  const shortUrl = href => String(href || '').replace(/^mailto:/i, '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  const norm = s => String(s || '').toLowerCase().replace(/^mailto:/, '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').replace(/\s+/g, '');
  const linkSame = (text, href) => !!text && norm(text) === norm(href);          // 链接文字本身就是网址时，不再重复附一遍
  function linkShowParen(u, globalMode, text, href) {
    if (linkSame(text, href)) return false;
    return u === 'show' ? true : u === 'off' ? false : globalMode === 'show';
  }

  /* ================= 给别的 AI 用的 Markdown 模板和提示词 ================= */
  const MD_TEMPLATE = `---
name: 姓名
headline: 求职意向或一句话定位（可不写），如：数据分析师 ｜ 2 年经验
contact: 城市 ｜ 手机号 ｜ 邮箱 ｜ 个人主页（可不写）
tags: 能力标签一 ｜ 能力标签二 ｜ 能力标签三（可不写，3–5 个）
---

## 教育背景

### 学校名称（最高学历放在第一条）
role: 学位与专业，如：管理学硕士（数据科学方向）
date: 2022.09–2025.06
location: 城市（可不写）

- GPA、专业排名、主修课程、奖学金、交换经历等，每条一行

### 学校名称（较低学历放在后面）
role: 管理学学士（会计学）
date: 2018.09–2022.06

- 要点

## 实习经历

### 公司或机构名称
role: 实习岗位
date: 2024.07–2024.12
location: 城市

- **概括一句话**：具体做了什么、怎么做的、结果如何（尽量带数字）
- **概括一句话**：具体做了什么、怎么做的、结果如何

## 工作经历

### 公司名称
role: 职位
date: 2022.07–至今
location: 城市

- **概括**：做了什么、怎么做、结果
- **概括**：做了什么、怎么做、结果

## 项目经历

### 项目名称（可附链接，如 [项目地址](https://example.com)）
role: 你的角色，如：负责人
date: 2024.03–2024.06

- **概括**：做了什么、怎么做、结果
- **概括**：做了什么、怎么做、结果

## 校园经历

### 组织或社团名称
role: 职务
date: 2021.09–2022.06

- **概括**：做了什么、结果

## 科研经历

### 实验室或课题名称
role: 研究助理
date: 2023.03–2023.12

- **概括**：负责的部分、方法、产出

## 竞赛与获奖

- 奖项名称，颁发单位，获奖时间
- 奖项名称，颁发单位，获奖时间

## 技能特长

- 专业技能：xxx、xxx
- 工具与软件：xxx、xxx
- 语言：英语 CET-6，普通话二甲

## 证书

- 证书名称，取得时间

## 自我评价

- 一两句话，写你的优势

## 兴趣爱好

- 兴趣：具体写一两句
`;
  /* 提示词：让别的 AI 把简历整理成上面的格式。text 不传时留一个占位，由用户自己把简历贴在后面 */
  function mdImportPrompt(lang, text, scene) {
    const sc = mdScene(scene);
    return `你是简历整理助手。请把我提供的简历，整理成下面「模板」的 Markdown 格式。

要求：
1. 只输出 Markdown 正文，不要加代码块标记，不要解释，不要加开场白或结尾。
2. 不得增加、删除或改写任何事实、数字、日期，只做归类、排序和断行修复；原文是什么语言就保持什么语言。
3. 板块只保留简历里实际有的，板块名用这些常见叫法：教育背景、实习经历、工作经历、项目经历、校园经历、科研经历、竞赛与获奖、技能特长、证书、自我评价、兴趣爱好。
4. 教育背景里，最高学历写在第一条；其余板块，每一类经历按时间从近到远排。
5. 每段经历用一个「### 单位或项目名称」；职位或专业写在 role: 行，时间写在 date: 行（写成 2024.03–2024.09，至今写「至今」），地点写在 location: 行；没有的字段整行省略。
6. 要点用「- 」开头，一条一行。能写成「概括：具体内容」的，概括控制在 14 个字以内，并用 ** 包成粗体，如：- **搭建数据看板**：……。同一段经历里，要么每条都写概括，要么都不写。
7. 技能、证书、奖项、自我评价、兴趣这类板块，直接在板块标题下用「- 」逐条写，不用「###」。
8. 手机号、邮箱放在 contact 行，用「｜」隔开；原文有网址的，写成 [文字](网址)。
9. 中文内容用中文标点（，。：；），数字和英文内部保持原样。

【模板】
${sc.tpl}
【简历原文】
${text ? text : '（把你的简历粘贴在这里）'}`;
  }

  /* ---------- 按场景分的 Markdown 模板：让用户喂给自己的 AI，让它按这个格式输出 ---------- */
  const HEAD_T = `---
name: 姓名
headline: 求职意向或一句话定位（可不写），如：数据分析师
contact: 城市 ｜ 手机号 ｜ 邮箱 ｜ 个人主页（可不写）
---
`;
  const BLK = {
    edu: `## 教育背景

### 学校名称（最高学历放在第一条）
role: 学位与专业，如：管理学硕士（数据科学方向）
date: 2022.09–2025.06
location: 城市（可不写）

- GPA、专业排名、主修课程、奖学金、交换经历等，每条一行

### 学校名称（较低学历放在后面）
role: 管理学学士（会计学）
date: 2018.09–2022.06
`,
    intern: `## 实习经历

### 公司或机构名称
role: 实习岗位
date: 2024.07–2024.12
location: 城市

- **概括一句话**：具体做了什么、怎么做的、结果如何（尽量带数字）
- **概括一句话**：具体做了什么、怎么做的、结果如何
`,
    work: `## 工作经历

### 公司名称
role: 职位
date: 2022.07–至今
location: 城市

- **概括**：做了什么、怎么做、结果
- **概括**：做了什么、怎么做、结果
`,
    proj: `## 项目经历

### 项目名称（可附链接，如 [项目地址](https://example.com)）
role: 你的角色，如：负责人
date: 2024.03–2024.06

- **概括**：做了什么、怎么做、结果
- **概括**：做了什么、怎么做、结果
`,
    techproj: `## 项目经历

### 项目名称（可附链接，如 [GitHub](https://github.com/xxx)）
role: 你的角色，如：后端开发
date: 2024.03–2024.06

- **技术栈**：语言、框架、数据库、中间件
- **概括**：解决了什么问题、你的方案、可量化的结果（性能、规模、用户数）
- **概括**：难点与取舍
`,
    campus: `## 校园经历

### 组织或社团名称
role: 职务
date: 2021.09–2022.06

- **概括**：做了什么、结果
`,
    research: `## 科研经历

### 实验室或课题名称
role: 研究助理
date: 2023.03–2023.12

- **研究问题**：一句话
- **方法与工作**：你负责的部分、方法、数据
- **产出**：论文、专利、报告或结论
`,
    pub: `## 论文与专利

- 作者（本人加粗）. 题目[J]. 期刊名, 年份, 卷(期): 页码. （状态：已发表／在投／在审）
- 专利名称，专利号，状态
`,
    works: `## 作品集

### 作品或项目名称（链接写成 [在线查看](https://example.com)）
role: 你的角色，如：视觉设计／内容策划
date: 2024.03–2024.06

- **概括**：目标、你做了什么、效果（阅读量、转化、获奖等）
`,
    award: `## 竞赛与获奖

- 奖项名称，颁发单位，获奖时间
- 奖项名称，颁发单位，获奖时间
`,
    skill: `## 技能特长

- 专业技能：xxx、xxx
- 工具与软件：xxx、xxx
- 语言：英语 CET-6，普通话二甲
`,
    techskill: `## 技能特长

- 语言：xxx、xxx
- 框架与工具：xxx、xxx
- 数据库与中间件：xxx、xxx
- 其他：xxx
`,
    cert: `## 证书

- 证书名称，取得时间
`,
    self: `## 自我评价

- 一两句话，写你的优势
`,
  };
  const mk = (...ks) => HEAD_T + '\n' + ks.map(k => BLK[k]).join('\n');
  const MD_SCENES = [
    { key: 'all', name: '通用（板块最全）', desc: '拿不准就选它：教育、实习、工作、项目、校园、科研、竞赛、技能、证书都有，让 AI 只保留你实际有的。', tpl: MD_TEMPLATE },
    { key: 'campus', name: '在校生／应届', desc: '教育在最前，再写实习、项目、校园经历。', tpl: mk('edu', 'intern', 'proj', 'campus', 'award', 'skill', 'self') },
    { key: 'work', name: '有工作经验', desc: '工作经历在最前，教育放后面。', tpl: mk('work', 'proj', 'edu', 'skill', 'cert', 'self') },
    { key: 'tech', name: '技术岗（开发、算法、数据）', desc: '项目带技术栈，技能按语言、框架、数据库分行。', tpl: mk('edu', 'intern', 'techproj', 'techskill', 'award') },
    { key: 'research', name: '科研、保研、读研读博', desc: '科研经历和论文专利靠前，写清方法和产出。', tpl: mk('edu', 'research', 'pub', 'award', 'techskill') },
    { key: 'design', name: '设计、运营、内容', desc: '用作品集代替项目，成果写阅读量、转化等数据。', tpl: mk('work', 'works', 'edu', 'skill', 'award') },
  ];
  const mdScene = k => MD_SCENES.find(x => x.key === k) || MD_SCENES[0];
  /* 「让 AI 采访我」：一问一答把信息问全，最后按模板输出。适合还没有成型简历的人 */
  function mdInterviewPrompt(scene) {
    const sc = mdScene(scene);
    return `你是资深简历教练。我还没有写好简历，请你通过提问帮我写出来，最后按固定的 Markdown 模板输出。

提问规则：
1. 一次只问我一个问题，等我回答后再问下一个；我答得简单时，追问「做了什么、怎么做、结果是什么、有没有数字」。
2. 顺序：基本信息（姓名、城市、手机、邮箱、求职意向）→ 教育背景 → 每一段经历（时间、单位、职位、做了什么、成果）→ 技能、证书、获奖 → 其他想写的。
3. 我说「没有」或「跳过」就跳到下一项，不要劝我编。

输出规则（我说「写完了」或你问完所有项目之后再输出）：
1. 只输出 Markdown 正文，不要加代码块标记和解释。
2. 不得编造任何我没说过的事实、数字、日期；不确定的地方留空或标注「待补充」。
3. 板块只保留我实际有的；教育里最高学历放第一条；经历按时间从近到远。
4. 每段经历用「### 单位或项目名称」，职位写在 role: 行，时间写在 date: 行（如 2024.03–2024.09，至今写「至今」），地点写在 location: 行。
5. 要点用「- 」开头，一条一行；能写成「概括：具体内容」的，概括控制在 14 个字以内并用 ** 包成粗体。
6. 中文内容用中文标点。

【模板】
${sc.tpl}
现在开始：请先问我第一个问题。`;
  }

  /* 把经历「名称」里用竖线连着的职位／简介拆到「职位」栏（只处理职位栏还是空的；不改链接）。返回拆了几条 */
  /* 把「名称 ｜ 职位／做了什么」拆成两段。认三种写法：①竖线「｜」或「|」②两个以上空格或制表符 ③名称末尾是括号或链接、后面跟一小段简介（如「简历网站（网址） 产品项目」）。
   * 参数是行内 HTML；认不出或拆不开就返回 null。竖线或链接标签被拆成两半时也返回 null。 */
  function splitNameRole(html) {
    const t = String(html || '').trim(); if (!t) return null;
    const balanced = s => (s.match(/<a\b/g) || []).length === (s.match(/<\/a>/g) || []).length && !/<[^>]*$/.test(s);
    let ps = t.split(/\s*[|｜]\s*/).map(x => x.trim()).filter(Boolean);
    if (ps.length < 2) ps = t.split(/\s{2,}|\t+/).map(x => x.trim()).filter(Boolean);
    if (ps.length < 2) { const m = t.match(/^(.+?(?:）|\)|<\/a>))\s+([^\s<>|｜]{2,10})$/); if (m) ps = [m[1], m[2]]; }
    if (ps.length < 2 || !balanced(ps[0]) || !htmlToText(ps[0]) || !htmlToText(ps.slice(1).join(''))) return null;
    return [ps[0], ps.slice(1).join(' ｜ ')];
  }
  /* 整份简历里，职位栏还是空的经历：把名称里带的职位／简介拆出来。返回拆了几条 */
  function splitTitleRoles(m) {
    let n = 0;
    (m.sections || []).forEach(s => (s.items || []).forEach(it => {
      if (htmlToText(it.role)) return;
      const r = splitNameRole(it.title); if (!r) return;
      it.title = r[0]; it.role = r[1]; n++;
    }));
    return n;
  }

  /* ================= 导出前核对：文件名与联系方式 ================= */
  const FN_BAD = /[\\\/:*?"<>|\u0000-\u001f]/g;
  /* 学历层次：博士 4 > 硕士 3 > 本科 2 > 专科 1；「双学位／辅修」按 1.5 算（它是本科的附加，不当作最高学历） */
  function degreeLevel(txt) {
    const t = String(txt || '');
    if (/博士|博士后|Ph\.?D|Doctor/i.test(t)) return 4;
    if (/硕士|研究生|Master|MBA|MPA|MPAcc|LL\.?M|M\.?S\b|M\.?A\b|法律硕士|法学硕士|在读硕/i.test(t)) return 3;
    if (/双学位|辅修|第二学位/.test(t)) return 1.5;
    if (/本科|学士|Bachelor|B\.?A\b|B\.?S\b|大学本科/i.test(t)) return 2;
    if (/大专|专科|高职|Associate/i.test(t)) return 1;
    return 0;
  }
  /* 教育板块里「最高学历」那一段（同一层次取排在前面的）。认不出学历层次就取第一段 */
  function highestEduItem(m) {
    const items = [];
    (m.sections || []).forEach(s => { if (/教育|学历|学习经历/.test(htmlToText(s.title))) s.items.forEach(it => items.push(it)); });
    if (!items.length) return null;
    let best = items[0], lv = degreeLevel(htmlToText(best.role) + ' ' + htmlToText(best.title));
    items.forEach(it => { const l = degreeLevel(htmlToText(it.role) + ' ' + htmlToText(it.title)); if (l > lv) { best = it; lv = l; } });
    return best;
  }
  function schoolOf(m) {            // 最高学历那一段的学校名，去掉括号里的「（211）」之类
    const it = highestEduItem(m); if (!it) return '';
    const t = htmlToText(it.title).replace(/[（(][^）)]*[）)]/g, '').trim();
    return t && t.length <= 14 ? t : '';
  }
  /* 文件名：姓名-学校-简历；没有学校时「姓名-简历」；什么都没有就叫「简历」 */
  function suggestFileName(m) {
    const clean = x => String(x || '').replace(FN_BAD, '').replace(/\s+/g, '').trim();
    const name = clean(htmlToText(m.name)), school = clean(schoolOf(m));
    const parts = [name, school].filter(Boolean);
    return (parts.length ? parts.join('-') + '-简历' : '简历').slice(0, 60);
  }
  function contactFound(m) {        // 抬头里找到的邮箱和手机号，导出前核对时原样展示给用户看
    const text = (m.contact || []).map(htmlToText).join(' ｜ ');
    const emails = text.match(/[A-Za-z0-9._%+-]+[@＠][A-Za-z0-9.-]+/g) || [];
    const rest = text.replace(/[A-Za-z0-9._%+-]+[@＠][A-Za-z0-9.-]+/g, ' ');
    const phones = (rest.match(/(?:\+|00)?\d[\d\s-]{6,18}\d/g) || []).map(x => x.trim()).filter(x => !/^(19|20)\d{2}\D?(19|20)\d{2}$/.test(x) && x.replace(/\D/g, '').length >= 9);
    return { emails, phones };
  }
  const MAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  const MAIL_TYPO = /(\.(con|cmo|comm|ocm|vom|cnn|nte|ney)$|@(gmial|gamil|gmai|gmal|outlok|hotmial|hotnail|yaho)\.)/i;
  function contactIssues(m) {       // 联系方式核对：邮箱格式、手机号位数
    const text = (m.contact || []).map(htmlToText).join(' ｜ '), out = [];
    const mails = text.match(/[^\s｜|,，;；()（）]*[@＠][^\s｜|,，;；()（）]*/g) || [];
    mails.forEach(raw => {
      const e = raw.replace(/＠/g, '@');
      if (/＠/.test(raw)) out.push({ kind: 'email', value: e, msg: `邮箱「${e}」里的 @ 是全角字符，请改成半角 @` });
      else if (!MAIL_RE.test(e)) out.push({ kind: 'email', value: e, msg: `邮箱「${e}」格式不对，请核对` });
      else if (MAIL_TYPO.test(e)) out.push({ kind: 'email', value: e, msg: `邮箱「${e}」的后缀或域名像是写错了，请核对` });
    });
    const rest = text.replace(/[^\s｜|,，;；()（）]*[@＠][^\s｜|,，;；()（）]*/g, ' ');
    (rest.match(/(?:\+|00)?\d[\d\s-]{6,18}\d/g) || []).forEach(raw => {
      const all = raw.replace(/\D/g, '');
      if (/^(19|20)\d{2}\D?(19|20)\d{2}$/.test(raw.trim()) || all.length < 9 || all.length > 13) return;     // 年份区间、过短过长的数字串不当手机号
      let d = all, intl = false;
      if (/^(\+|00)/.test(raw.trim())) { intl = true; d = /^(\+|00)86/.test(raw.trim()) ? all.replace(/^(0086|86)/, '') : all; if (!/^(\+|00)86/.test(raw.trim())) return; }
      if (/^1[3-9]\d{9}$/.test(d) || /^0\d{9,11}$/.test(d)) return;               // 大陆手机号或带区号的座机
      out.push({ kind: 'phone', value: raw.trim(), msg: `手机号「${raw.trim()}」不是 11 位的大陆手机号，请核对` });
    });
    return out;
  }

  /* ================= 数字加粗 ================= */
  const NUM_UNITS = '个月|小时|分钟|\\+|%|％|倍|万|千|亿|元|人|位|个|条|项|份|场|次|家|版|套|天|周|篇|款|名|所|门|页|站|轮|期';
  const NUM_RE = new RegExp('(?<![\\d.])\\d+(?:[.,]\\d+)?(?:' + NUM_UNITS + ')?(?![\\d月日年号])', 'g');
  const isDateTok = tok => /^(19|20)\d{2}(?:[./-]\d{1,2})?$/.test(tok);               // 2026、2026.10 这类年份和年月不算数字成果
  function boldNumbersIn(html) {
    let depth = 0, n = 0;
    const out = String(html || '').split(/(<[^>]+>)/).map(seg => {
      if (/^<\/?(b|strong|a)\b/i.test(seg)) { depth += /^<\//.test(seg) ? -1 : 1; return seg; }
      if (seg[0] === '<' || depth > 0) return seg;
      return seg.replace(NUM_RE, tok => { if (isDateTok(tok)) return tok; n++; return '<b>' + tok + '</b>'; });
    }).join('');
    return { html: out, n };
  }
  function applyBoldNumbers(m) {
    let n = 0;
    const f = arr => arr.forEach((b, i) => { const r = boldNumbersIn(b); if (r.n) { arr[i] = r.html; n += r.n; } });
    m.sections.forEach(s => s.items.forEach(it => f(it.bullets)));          // 只处理经历里的要点
    return n;
  }
  function applyUnboldNumbers(m) {
    let n = 0;
    const re = new RegExp('<b>(\\d+(?:[.,]\\d+)?(?:' + NUM_UNITS + ')?)<\\/b>', 'g');
    const f = arr => arr.forEach((b, i) => { const r = String(b).replace(re, (all, t) => { n++; return t; }); if (r !== b) arr[i] = r; });
    m.sections.forEach(s => s.items.forEach(it => f(it.bullets)));
    return n;
  }

  /* ================= 经历类型：提问提纲 ================= */
  const EXP_TYPES = [
    { key: 'project', name: '课程项目', sec: /项目/, secTitle: '项目经历', titlePh: '如：用户增长分析课程项目', rolePh: '如：小组负责人', q: {
      bg: '课程名称、项目要解决什么问题？', duty: '你在小组里具体负责哪一块？', tool: '用了哪些方法或工具？', action: '做了哪几件关键的事？', result: '最后交付了什么、得了什么评价？' },
      ex: { bg: '《用户研究》课程中的校园外卖复购分析项目', duty: '独立负责问卷设计和数据清洗', tool: '用问卷星收集 180 份样本，SPSS 做交叉分析', action: '输出 2 个用户分层和 3 条改进建议', result: '课程展示获得该组最高分（写你的真实结果）' } },
    { key: 'contest', name: '竞赛／案例大赛', sec: /项目|竞赛|比赛/, secTitle: '项目经历', titlePh: '如：XX 大学生商业案例大赛', rolePh: '如：队长', q: {
      bg: '比赛名称、题目是什么？', duty: '你在队里承担什么角色、负责哪部分？', tool: '用了哪些分析方法或工具？', action: '做了哪几件关键的事？', result: '最后名次、获奖或被采纳的内容？' },
      ex: { bg: '某校园商业案例大赛的新品上市策略赛题', duty: '作为队长统筹分工，并负责市场分析部分', tool: '用波特五力和用户画像拆解竞品', action: '完成 20 页方案和 8 分钟路演', result: '获校级二等奖（写你的真实结果）' } },
    { key: 'research', name: '科研／实验室', sec: /科研|研究/, secTitle: '科研经历', titlePh: '如：XX 实验室研究助理', rolePh: '如：研究助理', q: {
      bg: '课题是什么、导师或实验室研究什么？', duty: '你具体负责哪一部分？', tool: '用了哪些研究方法或工具？', action: '做了哪几件关键的事？', result: '产出了什么（论文、数据、报告）？' },
      ex: { bg: '平台经济竞争规制课题', duty: '独立负责案例检索和裁判文书整理', tool: '用北大法宝检索，Excel 建立案例库', action: '整理 60 份裁判文书并提炼 4 类争议焦点', result: '成果用于课题阶段报告（写你的真实情况）' } },
    { key: 'work', name: '实习／工作', sec: /实习|工作/, secTitle: '实习经历', titlePh: '如：公司名称', rolePh: '如：产品实习生', q: {
      bg: '这段工作属于什么业务或产品？', duty: '你具体负责什么？', tool: '用了哪些方法或工具？', action: '做了哪几件关键的事？', result: '产生了什么结果？' },
      ex: { bg: '参与某电商平台会员复购提升项目', duty: '负责用户分层方案和活动数据看板的搭建', tool: '用 SQL 取数、Excel 透视做分层，飞书表格同步进度', action: '拆出 3 类核心人群并设计差异化召回方案', result: '活动期间复购率提升 8%（写你的真实数字）' } },
    { key: 'club', name: '社团／学生工作', sec: /校园|社团|学生|在校|实践/, secTitle: '校园经历', titlePh: '如：XX 学生会／社团', rolePh: '如：部长', q: {
      bg: '组织是什么、活动或项目是什么？', duty: '你负责什么、带了多少人？', tool: '用了什么方法或工具？', action: '做了哪几件关键的事？', result: '到场人数、报名人数或其他成果？' },
      ex: { bg: '学院职业发展部的行业分享系列活动', duty: '负责嘉宾邀约和流程统筹，带 6 人小组', tool: '用飞书表格管理报名和排期', action: '组织 4 场线上线下分享', result: '累计参与约 300 人（写你的真实数字）' } },
    { key: 'personal', name: '个人作品／开源', sec: /项目|作品/, secTitle: '项目经历', titlePh: '如：作品或项目名称', rolePh: '如：独立开发', q: {
      bg: '作品是什么、给谁用、解决什么问题？', duty: '你自己做了哪些部分？', tool: '用了什么技术或工具？', action: '做了哪几件关键的事？', result: '有多少人用、什么反馈、上线了没有？' },
      ex: { bg: '面向求职者的在线简历工具', duty: '独立完成产品设计和验收', tool: '纯前端实现，借助 AI 编程工具开发', action: '完成导入、排版、版本管理和多格式导出', result: '已上线并收集 16 条试用意见（写你的真实情况）' } },
  ];
  /* 把五个回答合成一条要点草稿：各项用逗号连起来，工具前补「用」，用户读着不顺可以再改 */
  function composeBullet(a) {
    const cut = x => String(x || '').trim().replace(/[，。；,.;、\s]+$/, '');
    const tool = cut(a.tool).replace(/^(使用|通过|基于|借助|采用|运用|利用|用)\s*/, '');
    const parts = [cut(a.bg), cut(a.duty), tool && '用 ' + tool.replace(/^\s+/, ''), cut(a.action), cut(a.result)].filter(Boolean);
    return parts.length ? parts.join('，') + '。' : '';
  }

  /* ================= 一键整理格式：中文标点、开头多余符号、多余空格 ================= */
  const CJK_RE = /[㐀-鿿豈-﫿]/, FULL_P = /[，。！？；：、）」』》〉】”’…—（「『《〈【“‘]/;
  /* 只改文字，不碰标签和网址。ASCII 标点换成全角时一一对应，所以位置不会错。
   * 判断依据是前后有没有汉字：数字里的逗号（12,000）、时间（10:30）、网址（https://）、英文句子里的标点都不动 */
  function tidyPunctHtml(html) {
    const tags = [];
    const flat = String(html || '').replace(/<[^>]+>|&(?:amp|lt|gt|quot|nbsp|#39);/g, m => { tags.push(m); return ''; });
    const chars = [...flat], out = chars.slice(); let n = 0;
    const isC = ch => !!ch && CJK_RE.test(ch), isD = ch => /\d/.test(ch || ''), isL = ch => /[A-Za-z]/.test(ch || '');
    const look = (i, d, skipSpace) => { let j = i + d; while (j >= 0 && j < chars.length && (chars[j] === '' || (skipSpace && /[  ]/.test(chars[j])))) j += d; return j >= 0 && j < chars.length ? chars[j] : ''; };
    const set = (i, ch) => { if (out[i] !== ch) { out[i] = ch; n++; } };
    const closeAt = new Set();
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i], p = look(i, -1, true), nx = look(i, 1, true), pt = look(i, -1, false), nt = look(i, 1, false);
      if (ch === ',' || ch === ';') { if (isD(p) && isD(nx)) continue; if (isC(p) || isC(nx) || FULL_P.test(p)) set(i, ch === ',' ? '，' : '；'); }
      else if (ch === ':') { if (nt === '/' || (isD(pt) && isD(nt))) continue; if (isC(pt) || FULL_P.test(pt) || (isC(nt) && !isD(pt))) set(i, '：'); }
      else if (ch === '?' || ch === '!') { if (isC(p) || FULL_P.test(p) || (isC(nx) && !isL(p))) set(i, ch === '?' ? '？' : '！'); }
      else if (ch === '.') { if (isC(pt) && !/[A-Za-z0-9]/.test(nt || '') && nt !== '.') set(i, '。'); }
      else if (ch === '(') {
        let depth = 0, k = -1, hasC = false;
        for (let j = i; j < Math.min(chars.length, i + 80); j++) { if (chars[j] === '(') depth++; else if (chars[j] === ')') { depth--; if (!depth) { k = j; break; } } else if (isC(chars[j])) hasC = true; }
        if (k > 0 && (hasC || isC(pt) || isC(look(k, 1, true)))) { set(i, '（'); set(k, '）'); closeAt.add(k); }
      }
    }
    const q = []; chars.forEach((ch, i) => { if (ch === '"') q.push(i); });
    for (let k = 0; k + 1 < q.length; k += 2) {
      const a = q[k], b = q[k + 1]; let hasC = isC(look(a, -1, false)) || isC(look(b, 1, false));
      for (let j = a + 1; j < b && !hasC; j++) if (isC(chars[j])) hasC = true;
      if (hasC) { set(a, '“'); set(b, '”'); }
    }
    let t = 0;
    return { html: out.map(ch => (ch === '' ? tags[t++] : ch)).join(''), n };
  }
  /* 要点开头的「* - • 1.」之类符号（从别处复制来时常带上）和多余空格 */
  const BUL_MARK = /^\s*(?:[*+•·●○▪■◆◇▶➤\-–—]|\d{1,2}[.、)）]|[（(]\d{1,2}[）)]|[①-⑩])\s+/;
  function tidySpacesHtml(html) {
    let n = 0;
    const out = String(html || '').split(/(<[^>]+>)/).map(seg => (seg[0] === '<' ? seg : seg.replace(/[ \t 　]{2,}/g, () => { n++; return ' '; }))).join('');
    const trimmed = out.replace(/^(\s|&nbsp;)+|(\s|&nbsp;)+$/g, '');
    if (trimmed !== out) n++;
    return { html: trimmed, n };
  }
  function tidyModel(m, o) {
    o = Object.assign({ punct: true, bullets: true, spaces: true }, o || {});
    const res = { punct: 0, bullets: 0, spaces: 0 };
    const text = v => { let h = v; if (o.spaces) { const r = tidySpacesHtml(h); h = r.html; res.spaces += r.n; } if (o.punct) { const r = tidyPunctHtml(h); h = r.html; res.punct += r.n; } return h; };
    const bullet = v => { let h = String(v || ''); if (o.bullets) { const r = h.replace(BUL_MARK, ''); if (r !== h) { res.bullets++; h = r; } } return text(h); };
    m.contact = (m.contact || []).map(text); if (m.tags) m.tags = text(m.tags);
    (m.sections || []).forEach(s => {
      s.title = text(s.title); s.bullets = s.bullets.map(bullet);
      s.items.forEach(it => { it.title = text(it.title); it.role = text(it.role); it.location = text(it.location); it.bullets = it.bullets.map(bullet); });
    });
    res.total = res.punct + res.bullets + res.spaces;
    return res;
  }

  /* ================= 概括：同一段里有的要点有概括、有的没有 ================= */
  const hasLead = h => /^\s*<b>[^<]{1,30}<\/b>\s*[：:]/.test(String(h || ''));
  /* 返回每个「有人有概括、有人没有」的列表：{ where, arr, idx:[缺概括的序号] }。只看写得比较完整（8 字以上）的要点 */
  function missingLead(m) {
    const out = [];
    const check = (arr, where) => {
      const full = arr.map((b, i) => ({ b, i })).filter(x => htmlToText(x.b).length >= 8);
      if (full.length < 2) return;
      const led = full.filter(x => hasLead(x.b)), no = full.filter(x => !hasLead(x.b));
      if (led.length && no.length) out.push({ where, arr, idx: no.map(x => x.i), led: led.length });
    };
    (m.sections || []).forEach(s => { check(s.bullets, htmlToText(s.title)); s.items.forEach(it => { if (!it.hidden) check(it.bullets, htmlToText(it.title) || '未命名经历'); }); });
    return out;
  }

  /* ================= 一块一块复制／粘贴替换 ================= */
  function itemToMd(it) {
    const o = ['### ' + htmlToMd(it.title)];
    if (htmlToText(it.role)) o.push('role: ' + htmlToMd(it.role));
    if (htmlToText(it.date)) o.push('date: ' + htmlToMd(it.date));
    if (htmlToText(it.location)) o.push('location: ' + htmlToMd(it.location));
    o.push(''); it.bullets.map(htmlToMd).filter(Boolean).forEach(b => o.push('- ' + b));
    return o.join('\n').trim() + '\n';
  }
  function sectionToMd(sec) {
    const o = ['## ' + htmlToText(sec.title), ''];
    sec.bullets.map(htmlToMd).filter(Boolean).forEach(b => o.push('- ' + b));
    if (sec.bullets.length) o.push('');
    sec.items.forEach(it => { o.push(itemToMd(it)); });
    return o.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  /* 把别的 AI 回复的一小块读回来。没有任何标题、全是要点时，整段当作要点 */
  function parseBlockMd(text) {
    const t = String(text || '').trim();
    const withHead = /^#{1,6}\s+\S/m.test(t) || /^---\s*\n/.test(t);
    return parseMd(withHead ? t : '## x\n' + t);
  }

  /* ================= 粘贴：把复制来的一段（可能带 * - 1. 或 ** 粗体）变成整齐的要点 ================= */
  function pasteToBullets(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(x => x.replace(/\s+$/, '')).filter(x => x.trim());
    if (!lines.length) return [];
    const marked = lines.some(l => BUL_MARK.test(l));
    const out = [];
    if (marked) lines.forEach(l => { if (BUL_MARK.test(l)) out.push(l.replace(BUL_MARK, '').trim()); else if (out.length && /^\s{2,}/.test(l)) out[out.length - 1] += l.trim(); else out.push(l.trim()); });
    else if (lines.length > 1 && !lines.some(l => /\*\*/.test(l)) && lines.every(l => !/[：:]/.test(l.slice(0, 16)))) {                 // 没有符号也没有概括：多半是被硬换行切碎的一段话，合成一条
      out.push(lines.map(l => l.trim()).reduce((a, b) => a + (/[A-Za-z0-9,.]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? ' ' : '') + b, ''));
    } else lines.forEach(l => out.push(l.trim()));
    return out.map(b => mdToHtml(b)).filter(b => htmlToText(b));
  }
  /* 让新粘贴的要点和同一段里已有的要点保持一致：已有的大多带概括 → 给没有的补上（冒号前 14 字以内）；已有的都不带 → 去掉新来的概括 */
  function alignBullets(newOnes, siblings) {
    const sib = (siblings || []).filter(b => htmlToText(b).length >= 8);
    if (!sib.length) return newOnes;
    const ratio = sib.filter(hasLead).length / sib.length;
    return newOnes.map(b => ratio >= 0.5 ? (hasLead(b) ? b : boldLead(b)) : (ratio === 0 && sib.length >= 2 ? unboldLead(b) : b));
  }
  /* 从剪贴板的 HTML（网页、Word、飞书）里拿出带粗体的文字行，用 ** 标出粗体；拿不到就返回 null */
  function clipHtmlToText(html) {
    let h = String(html || ''); if (!/<(b|strong|li|p|br|div)\b|font-weight/i.test(h)) return null;
    h = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '');
    h = h.replace(/<span[^>]*font-weight:\s*(?:bold|[6-9]00)[^>]*>([\s\S]*?)<\/span>/gi, '<b>$1</b>');
    h = h.replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(p|div|li|h\d|tr)>|<br\s*\/?>/gi, '\n');
    h = h.replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, (a, t, inner) => '**' + inner.replace(/<[^>]+>/g, '') + '**');
    h = h.replace(/<[^>]+>/g, '');
    return unescHtml(h).replace(/ /g, ' ').replace(/\*\*\s*\*\*/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ================= 裁剪框的几何：移动、拖角缩放（可锁定宽高比）、不出界 ================= */
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  function cropInitial(bounds, ratio) {            // 居中、尽量大（占图的 85%），有比例就按比例
    let w = bounds.w * 0.85, h = bounds.h * 0.85;
    if (ratio) { if (w / h > ratio) w = h * ratio; else h = w / ratio; }
    return { x: (bounds.w - w) / 2, y: (bounds.h - h) / 2, w, h };
  }
  function cropMove(r, dx, dy, bounds) { return { x: clampN(r.x + dx, 0, bounds.w - r.w), y: clampN(r.y + dy, 0, bounds.h - r.h), w: r.w, h: r.h }; }
  function cropResize(r, handle, dx, dy, bounds, ratio, min) {
    min = min || 24;
    const left = /w/.test(handle), top = /n/.test(handle);
    const ax = left ? r.x + r.w : r.x, ay = top ? r.y + r.h : r.y;                      // 对角固定不动
    let mx = clampN((left ? r.x : r.x + r.w) + dx, 0, bounds.w), my = clampN((top ? r.y : r.y + r.h) + dy, 0, bounds.h);
    let w = Math.abs(mx - ax), h = Math.abs(my - ay);
    if (ratio) {
      if (w / Math.max(h, 1e-6) > ratio) w = h * ratio; else h = w / ratio;
      const availW = left ? ax : bounds.w - ax, availH = top ? ay : bounds.h - ay;
      if (w > availW) { w = availW; h = w / ratio; } if (h > availH) { h = availH; w = h * ratio; }
      if (w < min) { w = min; h = w / ratio; } if (h < min) { h = min; w = h * ratio; }
    } else { w = Math.max(w, min); h = Math.max(h, min); }
    return { x: left ? ax - w : ax, y: top ? ay - h : ay, w, h };
  }

  const API = { historyDiff, mdInterviewPrompt, MD_SCENES, mdScene, contactFound, suggestFileName, schoolOf, degreeLevel, highestEduItem, contactIssues, applyBoldNumbers, applyUnboldNumbers, EXP_TYPES, composeBullet, splitNameRole, splitTitleRoles, shortUrl, linkSame, linkShowParen, mdImportPrompt, mdInterviewPrompt, MD_SCENES, mdScene, MD_TEMPLATE,
    tidyPunctHtml, tidyModel, hasLead, missingLead, itemToMd, sectionToMd, parseBlockMd, pasteToBullets, alignBullets, clipHtmlToText, cropInitial, cropMove, cropResize,
    uid, DEFAULT_STYLE, blankModel, newItem, newSection, escHtml, unescHtml, mdToHtml, htmlToMd, htmlToText,
    parseMd, toMd, normalizeModel, toPlainJson, parseText, extractLinks, setLinkHref, linkIssues, fixRadicals, HEAD_MARK, WRAP_MARK, pdfItemsToLines, assessParse, parseAny, extractJson, isSectionHeading,
    indexModel, encodeForAI, applyOps, describeOps, diffModels, mergeInto, countModel, reorderByMode, modeOf, reorderByStrength, checkResume, auditClaims, styleIssues, ROLE_SKILLS, boldLead, applyBoldLead, unboldLead, applyUnboldLead,
    inlineRuns, plainText, atsWarnings, atsVerify, extractKeywords, coverage, summarizeOps, prepDoc };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Core = API;
})(typeof window !== 'undefined' ? window : globalThis);
