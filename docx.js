/* docx.js —— 把简历模型转成真正的 Word 文档（.docx）。
 * 依赖开源库 docx（导出时才从 CDN 加载）。build(lib, model, Core) 不碰 DOM，node 里也能跑。
 * Word 版尽量贴近预览：字体、字号、行距、页边距、主题色、标题线、板块序号、经历分隔线、职位和名称同行、
 * 抬头样式（左名右联系方式、色块、浅底、上下线）、日期右对齐／时间列、项目符号、缩进、标题字距。
 * 侧栏版式和证件照在 Word 里不还原（侧栏退化成普通单栏），要和预览完全一致请导出 PDF。
 * 行距用「固定值」：Word 的「倍数行距」是按字体自带行高算的，中文字体自带行高偏大，1.5 倍会变成近 2 倍、一页变两页。 */
(function (root) {
  'use strict';
  const CDN = 'https://cdn.jsdelivr.net/npm/docx@9.16.0/dist/index.iife.js';

  function build(L, m, C) {
    const s = m.style;
    const tw = mm => Math.round(mm * 56.693);          // 毫米 → twip
    const hp = pt => Math.round(pt * 2);               // 磅 → 半磅
    const accent = String(s.accent || '#000000').replace('#', '').toUpperCase();
    const mix = (hex, k) => [0, 2, 4].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k + 255 * (1 - k)).toString(16).padStart(2, '0')).join('').toUpperCase();
    const tint = mix(accent.length === 6 ? accent : '000000', 0.11);
    const FACE = {
      hei: ['Microsoft YaHei', '微软雅黑'], song: ['SimSun', '宋体'], siyuan: ['Source Han Serif SC', '思源宋体'],
      kai: ['KaiTi', '楷体'], fang: ['FangSong', '仿宋'], mix: ['SimSun', '宋体'], mix2: ['Microsoft YaHei', '微软雅黑'],
      en: ['Times New Roman', '宋体'], yuan: ['Microsoft YaHei', '微软雅黑'],
      arial: ['Arial', '微软雅黑'], calibri: ['Calibri', '微软雅黑'],
    };
    const HEAD = { mix: ['Microsoft YaHei', '微软雅黑'], mix2: ['SimSun', '宋体'] };
    const fb = FACE[s.font] || FACE.hei, fh = HEAD[s.font] || fb;
    const font = a => ({ ascii: a[0], hAnsi: a[0], cs: a[0], eastAsia: a[1] });
    /* 固定行距：行高 = 字号 × 预览的行距倍数（最低 1.2 倍，免得字被裁） */
    const ex = (sizePt, lhv) => ({ line: Math.round(Math.max(lhv || s.lh, 1.2) * sizePt * 20), lineRule: L.LineRuleType.EXACT });
    const letter = s.paper === 'letter';                // 美国信纸 215.9×279.4mm；默认 A4 210×297mm
    const width = tw((letter ? 215.9 : 210) - 2 * s.mg);
    const center = s.head === 'center' || s.head === 'rule';

    // 受限 HTML（b / i / a / span 字号）→ Word 的文字片段
    const runs = (html, o = {}) => C.inlineRuns(html).filter(r => r.text).map(r => {
      const p = { text: r.text, font: font(o.head ? fh : fb), size: hp(r.size || o.size || s.fs) };
      if (r.b || o.bold) p.bold = true;
      if (r.i || o.italics) p.italics = true;
      if (o.spacing) p.characterSpacing = Math.round(o.spacing * (r.size || o.size || s.fs) * 20);
      if (o.color) p.color = o.color;
      else if (r.b && s.em === 'accent') p.color = accent;
      if (r.href) {
        const paren = C.linkShowParen(r.u, s.url, r.text, r.href);
        const tail = paren ? ' (' + C.shortUrl(r.href) + ')' : (s.url === 'arrow' && !r.u ? ' ↗' : '');
        return new L.ExternalHyperlink({ link: r.href, children: [new L.TextRun({ ...p, text: r.text + tail, color: o.color || accent, underline: {} })] });
      }
      return new L.TextRun(p);
    });
    const maxSize = (html, base) => Math.max(base || s.fs, ...C.inlineRuns(html).map(r => r.size || 0));     // 行里有放大的字时，行高跟着放大
    const tab = () => new L.TextRun({ children: [new L.Tab()] });
    const plainRun = (text, o = {}) => new L.TextRun({ text, font: font(fb), size: hp(o.size || s.fs), color: o.color });
    const has = h => !!C.htmlToText(h || '');
    const kids = [];

    /* ---------- 抬头 ---------- */
    const align = center ? L.AlignmentType.CENTER : L.AlignmentType.LEFT;
    const contactSize = s.fs * (s.ct === 'small' || s.ct === 'gray' ? 0.85 : 0.95);
    const headColor = s.head === 'block' ? 'FFFFFF' : undefined;
    const contacts = m.contact.filter(has);
    const headParas = [], tagsHtml = m.tags;
    const nameOpts = { size: s.ns, bold: s.nw !== 'reg' && s.nw !== 'light', head: true, color: headColor || (s.head === 'left' ? accent : undefined), spacing: 0.06 };
    const cOpts = { size: contactSize, color: headColor || (s.ct === 'gray' ? '666666' : undefined) };
    if (s.head === 'split') {                          // 左边姓名，右边联系方式（第一行和姓名同一行）
      const first = contacts[0];
      if (has(m.name) || first) headParas.push({ alignment: L.AlignmentType.LEFT, spacing: { ...ex(s.ns, 1.25), after: 20 }, tabStops: [{ type: L.TabStopType.RIGHT, position: width }], children: [...runs(m.name, nameOpts), ...(first ? [tab(), ...runs(first, cOpts)] : [])] });
      contacts.slice(1).forEach(c => headParas.push({ alignment: L.AlignmentType.RIGHT, spacing: ex(contactSize), children: runs(c, cOpts) }));
    } else {
      if (has(m.name)) headParas.push({ alignment: align, spacing: { ...ex(s.ns, 1.25), after: 40 }, children: runs(m.name, nameOpts) });
      contacts.forEach(c => headParas.push({ alignment: align, spacing: ex(contactSize), children: runs(c, cOpts) }));
    }
    // 抬头装饰：所有抬头段落用同一套边框／底色，Word 会把它们连成一个整体
    const ink = (size, style) => ({ style: style || L.BorderStyle.SINGLE, size, color: '1B1B1B', space: 1 });
    const bd = (size, style) => ({ style: style || L.BorderStyle.SINGLE, size, color: accent, space: 1 });
    let headDeco = {};
    if (s.head === 'split') headDeco = { border: { bottom: { ...bd(12), space: 4 } } };
    else if (s.head === 'rule') headDeco = { border: { top: { ...ink(18), space: 4 }, bottom: { ...ink(6), space: 4 } } };
    else if (s.head === 'block') { const e = { style: L.BorderStyle.SINGLE, size: 4, color: accent, space: 6 }; headDeco = { shading: { type: L.ShadingType.CLEAR, color: 'auto', fill: accent }, border: { top: e, bottom: e, left: e, right: e }, indent: { left: tw(1.5), right: tw(1.5) } }; }
    else if (s.head === 'soft') { const e = { style: L.BorderStyle.SINGLE, size: 4, color: tint, space: 6 }; headDeco = { shading: { type: L.ShadingType.CLEAR, color: 'auto', fill: tint }, border: { top: e, bottom: e, right: e, left: { style: L.BorderStyle.SINGLE, size: 24, color: accent, space: 6 } }, indent: { left: tw(1.5), right: tw(1.5) } }; }
    headParas.forEach((p, i) => {
      const o = { ...p, ...headDeco };
      if (headDeco.indent && p.tabStops) o.tabStops = [{ type: L.TabStopType.RIGHT, position: width - 2 * tw(1.5) }];
      if (headDeco.shading && i === headParas.length - 1) o.spacing = { ...o.spacing, after: tw(1.5) };
      kids.push(new L.Paragraph(o));
    });
    if (headParas.length && (s.head === 'block' || s.head === 'soft')) kids.push(new L.Paragraph({ spacing: { line: 40, lineRule: L.LineRuleType.EXACT }, children: [] }));
    if (has(tagsHtml)) kids.push(new L.Paragraph({ alignment: align, spacing: { ...ex(s.fs * 0.98), before: tw(1.2) }, children: runs(tagsHtml, { size: s.fs * 0.98, bold: true, color: accent }) }));       // 能力标签：抬头下一行

    /* ---------- 板块标题 ---------- */
    const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'];
    const numPrefix = k => ({ zero: String(k + 1).padStart(2, '0') + '　', cn: (CN[k] || String(k + 1)) + '、', dot: (k + 1) + '.　' }[s.num] || '');
    const titleSize = s.fs * ({ large: 1.3, small: 1 }[s.tsz] || 1.12);
    const titleSp = { wide: 0.12, xwide: 0.3 }[s.tsp] || (s.title === 'plain' ? 0.12 : s.title === 'center' ? 0.3 : 0);
    const titlePara = (sec, idx) => {
      const p = { spacing: { before: tw(s.sg), after: tw(s.ig) + 40, ...ex(titleSize) }, keepNext: true };
      let color;
      switch (s.title) {
        case 'line': case 'center': p.border = { bottom: ink(6) }; break;
        case 'thick': p.border = { bottom: ink(18) }; break;
        case 'double': p.border = { bottom: ink(6, L.BorderStyle.DOUBLE) }; break;
        case 'top': p.border = { top: ink(18) }; break;
        case 'bar': p.border = { left: { ...bd(24), space: 6 } }; break;
        case 'fill': p.shading = { type: L.ShadingType.CLEAR, color: 'auto', fill: accent }; color = 'FFFFFF'; p.indent = { left: tw(1.5) }; break;
        case 'band': p.shading = { type: L.ShadingType.CLEAR, color: 'auto', fill: tint }; p.border = { left: { ...bd(18), space: 6 } }; color = accent; break;
        case 'plain': color = accent; break;
        case 'trail': case 'bracket': case 'tag': p.border = { bottom: bd(8) }; color = accent; break;
        case 'dot': p.border = { bottom: { style: L.BorderStyle.SINGLE, size: 6, color: 'C9C9C9', space: 1 } }; break;
        default: p.border = { bottom: bd(8) };
      }
      if (s.layout === 'side') color = accent;
      if (s.title === 'center') p.alignment = L.AlignmentType.CENTER;
      let html = sec.title;
      const pre = numPrefix(idx);
      if (s.title === 'bracket') html = '【' + pre + sec.title + '】';
      else if (pre) html = pre + sec.title;
      p.children = runs((s.title === 'dot' ? '■ ' : '') + html, { bold: true, size: titleSize, head: true, color, spacing: titleSp });
      return new L.Paragraph(p);
    };

    /* ---------- 缩进与项目符号 ---------- */
    const dateCol = s.date === 'left' ? tw(34) : 0;
    const itemIndent = (s.indent === 'step' || s.indent === 'step2') ? tw(5.5) : 0;
    const bulletExtra = (s.indent === 'in1' || s.indent === 'step2') ? tw(4.5) : 0;
    const extra1 = tw(s.ind1 || 0), extra2 = tw(s.ind2 || 0);            // 样式页里「缩进」滑块的额外缩进
    const hang = tw(4.2);
    const noMark = s.bullet === 'none' || s.indent === 'para';
    const bulletPara = (html, base) => {
      const p = { spacing: ex(maxSize(html)), children: runs(html) };
      base += extra1;
      if (s.indent === 'para') p.indent = { left: base, firstLine: Math.round(s.fs * 2 * 20) };
      else if (noMark) p.indent = { left: base + bulletExtra + extra2 };
      else { p.numbering = { reference: 'rs-bullet', level: 0 }; p.indent = { left: base + bulletExtra + extra2 + hang, hanging: hang }; }
      return new L.Paragraph(p);
    };

    m.sections.forEach((sec, si) => {
      kids.push(titlePara(sec, si));
      sec.bullets.filter(has).forEach(b => kids.push(bulletPara(b, itemIndent)));
      sec.items.filter(it => !it.hidden).forEach((it, k) => {          // 在这个版本里隐藏的经历不导出
        const before = k || sec.bullets.length ? tw(s.ig) : 0;
        const ind1 = itemIndent + extra1;
        const rightStop = [{ type: L.TabStopType.RIGHT, position: width }];       // Word 的制表位从版心左边算起，不受段落缩进影响
        const centerRole = s.roleal === 'center' && s.date === 'right';
        const midStops = [{ type: L.TabStopType.CENTER, position: Math.round(width / 2) }, { type: L.TabStopType.RIGHT, position: width }];
        // 经历之间的分隔线：画在这段经历第一行的上方
        let sepBorder = (k && s.sep === 'hair') ? { top: { style: L.BorderStyle.SINGLE, size: 4, color: 'E0E0E0', space: 4 } }
          : (k && s.sep === 'dot') ? { top: { style: L.BorderStyle.DASHED, size: 4, color: 'BDBDBD', space: 4 } } : null;
        const take = () => { const b = sepBorder; sepBorder = null; return b ? { border: b } : {}; };
        const lineOf = (...htmls) => ex(Math.max(...htmls.map(h => maxSize(h))));
        const two = (left, right, lo, ro, first) => {
          if (!has(left) && !has(right)) return;
          const p = { spacing: { ...lineOf(left, right), before: first ? before : 0 }, keepNext: true, indent: { left: ind1 }, ...(first ? take() : {}) };
          if (centerRole && lo === roleO && has(left)) {          // 职位／简介居中：中间制表位放职位，地点靠右
            p.tabStops = midStops;
            p.children = [tab(), ...runs(left, lo), ...(has(right) ? [tab(), ...runs(right, ro)] : [])];
          } else if (s.date === 'left') {          // 时间列：日期在前，内容从固定位置开始
            p.tabStops = [{ type: L.TabStopType.LEFT, position: dateCol }];
            p.indent = { left: ind1 + dateCol, hanging: dateCol };
            p.children = [...runs(right, ro), tab(), ...runs(left, lo)];
          } else if (s.date === 'inline') {
            p.children = [...runs(left, lo), new L.TextRun({ text: has(left) && has(right) ? '    ' : '' }), ...runs(right, { ...ro, color: '666666' })];
          } else {
            p.tabStops = rightStop;
            p.children = has(right) ? [...runs(left, lo), tab(), ...runs(right, ro)] : runs(left, lo);
          }
          kids.push(new L.Paragraph(p));
        };
        const titleO = { bold: true, head: true }, roleO = { color: '333333', italics: s.font === 'en' || s.font === 'song' }, dateO = { color: '444444' };
        if (s.rolepos === 'inline' && s.date === 'right' && has(it.title)) {
          // 名称 ｜ 职位  地点 ………… 日期，全在一行
          const ch = [...runs(it.title, titleO)];
          if (centerRole && has(it.role)) ch.push(tab(), ...runs(it.role, roleO));                 // 居中：职位落在版心正中，前面不加竖线
          else if (has(it.role)) ch.push(plainRun('　｜　', { color: '999999' }), ...runs(it.role, roleO));
          if (has(it.location)) ch.push(plainRun('　'), ...runs(it.location, dateO));
          if (has(it.date)) ch.push(tab(), ...runs(it.date, dateO));
          kids.push(new L.Paragraph({ spacing: { ...lineOf(it.title, it.role, it.location, it.date), before }, keepNext: true, indent: { left: ind1 }, tabStops: centerRole && has(it.role) ? midStops : rightStop, children: ch, ...take() }));
        } else {
          two(it.title, it.date, titleO, dateO, true);
          two(it.role, it.location, roleO, dateO, !has(it.title) && !has(it.date));
        }
        it.bullets.filter(has).forEach(b => kids.push(bulletPara(b, itemIndent + dateCol)));
      });
    });

    const glyph = { disc: '●', circle: '○', square: '▪', arrow: '➤', dash: '–' }[s.bullet] || '●';
    return new L.Document({
      creator: 'CV Me', title: C.htmlToText(m.name) || '简历',
      styles: { default: { document: { run: { font: font(fb), size: hp(s.fs) } } } },
      numbering: { config: [{ reference: 'rs-bullet', levels: [{ level: 0, format: L.LevelFormat.BULLET, text: glyph, alignment: L.AlignmentType.LEFT,
        style: { paragraph: { indent: { left: hang, hanging: hang } }, run: { color: accent, size: hp(s.bullet === 'disc' || s.bullet === 'circle' ? s.fs * 0.6 : s.fs) } } }] }] },
      sections: [{ properties: { page: { size: letter ? { width: 12240, height: 15840 } : { width: 11906, height: 16838 }, margin: { top: tw(s.mg), bottom: tw(s.mg), left: tw(s.mg), right: tw(s.mg) } } }, children: kids }],
    });
  }

  /* 依次尝试的下载地址：第一个连不上（部分网络会挡 jsdelivr）就换下一个 */
  const CDNS = [CDN, 'https://fastly.jsdelivr.net/npm/docx@9.16.0/dist/index.iife.js', 'https://unpkg.com/docx@9.16.0/dist/index.iife.js'];
  const API = { CDN, CDNS, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.RDocx = API;
})(typeof window !== 'undefined' ? window : globalThis);
