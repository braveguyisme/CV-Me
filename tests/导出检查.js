/* 所有导出格式的检查：Word（全部样式预设＋英文／Letter／带链接）、.doc、Markdown、纯文本、JSON、备份往返、面试准备稿。
 * 运行：NODE_PATH=装了 jsdom 和 docx@9.16.0 的 node_modules DIR=项目文件夹/ OUT=输出目录/ node 本文件
 * 跑完 OUT 里有每个预设的 .docx，可再用 python-docx 逐个打开校验，或用 LibreOffice 转 PDF 看版面。 */
const { JSDOM } = require('jsdom'); const fs = require('fs');
const dir = process.env.DIR || (__dirname + '/../'), OUT = process.env.OUT || '/tmp/exp/';
fs.mkdirSync(OUT, { recursive: true });
const C = require(dir + 'core.js'), S = require(dir + 'styles.js'), R = require(dir + 'docx.js'), L = require('docx');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MD = fs.readFileSync(__dirname + '/导出样例.md', 'utf8');
const T = C.htmlToText;
const flat = m => [T(m.name), ...m.contact.map(T), ...m.sections.flatMap(s => [T(s.title), ...s.bullets.map(T), ...s.items.flatMap(i => [T(i.title), T(i.role), T(i.date), T(i.location), ...i.bullets.map(T)])])].join('|');

(async () => {
  /* 一、Word：每个预设都能生成、能被 Word 类软件打开（用 docx 库自带的 Packer；之后另用 python-docx 校验） */
  let n = 0;
  for (const p of S.PRESETS) {
    const m = C.parseMd(MD); const { name, ...dims } = p; m.style = { ...C.DEFAULT_STYLE, ...dims, preset: name };
    try { const b = await L.Packer.toBuffer(R.build(L, m, C)); fs.writeFileSync(OUT + name + '.docx', b); n++; } catch (e) { ok(false, 'Word 预设「' + name + '」生成失败：' + e.message); }
  }
  ok(n === S.PRESETS.length, `Word：全部 ${S.PRESETS.length} 套预设都生成成功（实际 ${n}）`);
  // 维度组合：所有可选项各试一遍
  let bad = 0, total = 0;
  for (const [k, [, opts]] of Object.entries(S.DIMS)) for (const [v] of opts) {
    const m = C.parseMd(MD); m.style = { ...C.DEFAULT_STYLE, [k]: v }; total++;
    try { await L.Packer.toBuffer(R.build(L, m, C)); } catch (e) { bad++; console.log('  维度出错', k, v, e.message); }
  }
  ok(!bad, `Word：${total} 个样式选项逐个切换都不报错`);
  // 内容完整：Word 里能找回每一段文字
  { const m = C.parseMd(MD); m.style = { ...C.DEFAULT_STYLE, num: 'cn', sep: 'hair', rolepos: 'inline', head: 'split', title: 'bracket', url: 'hide', ind1: 2, ind2: 3 };
    const b = await L.Packer.toBuffer(R.build(L, m, C)); fs.writeFileSync(OUT + '组合.docx', b);
    const { execSync } = require('child_process'); execSync(`cd ${OUT} && rm -rf zz && mkdir zz && cd zz && unzip -q ../组合.docx`);
    const x = fs.readFileSync(OUT + 'zz/word/document.xml', 'utf8').replace(/<[^>]+>/g, '');
    const miss = flat(m).split('|').filter(t => t && !x.includes(t.replace(/\s+/g, ' ')));
    ok(!miss.length, 'Word：每段文字都在文档里（缺 ' + miss.length + ' 段 ' + miss.slice(0, 2).join(' / ') + '）'); }

  /* 二、其余格式的往返 */
  const m0 = C.parseMd(MD);
  const md = C.toMd(m0), m1 = C.parseMd(md);
  ok(flat(m1) === flat(m0), 'Markdown：导出再导入，内容一致');
  ok(/\[[^\]]+\]\(https?:\/\//.test(md), 'Markdown：链接写成 [文字](网址)');
  const js = JSON.stringify(m0), m2 = C.parseAny(js);
  ok(flat(m2) === flat(m0) && m2.style && m2.style.accent === m0.style.accent, 'JSON：导出再导入，内容和样式一致');
  const txt = C.plainText(m0); ok(flat(m0).split('|').filter(Boolean).every(t => txt.includes(t) || t.length < 2), '纯文本：所有文字都在');
  ok(!/<[a-z]+[ >]/.test(txt) && !/\*\*/.test(txt), '纯文本：没有残留的标签和星号');
  ok(!/<[a-z]+[ >]/.test(md.replace(/<a[^>]*>/g, '')), 'Markdown：没有残留的 HTML 标签');
  const prep = C.prepDoc(m0); ok(typeof prep === 'string' && prep.length > 20, '面试准备稿：能生成');

  /* 三、浏览器里点导出按钮：.doc 兜底、Word、md、txt、json、备份与恢复 */
  let html = fs.readFileSync(dir + 'index.html', 'utf8').replace(/<link rel="stylesheet" href="style.css">/, '');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (mm, f) => '<script>' + fs.readFileSync(dir + f, 'utf8').replace(/<\/script/g, '<\\/script') + '</script>');
  const saved = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://braveguyisme.github.io/CV-Me/', beforeParse(w) {
    w.matchMedia = q => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.URL.createObjectURL = b => { saved.push(b); return 'blob:' + saved.length; }; w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () { saved[saved.length - 1].__name = this.download; };
    w.print = () => { w.__printed = (w.__printed || 0) + 1; };
  } });
  const w = dom.window, doc = w.document, A = w.App; await sleep(1500);
  const text = async b => Buffer.from(await b.arrayBuffer()).toString('utf8');
  A.replaceModel(C.parseMd(MD), '测试');
  A.model.style.url = 'show';
  A.render(); A.applyStyle();
  A.exportDoc(); await sleep(50);
  { const b = saved[saved.length - 1], t = await text(b);
    ok(b.__name === '林小满.doc' || /\.doc$/.test(b.__name || ''), '.doc 兜底：文件名 ' + b.__name);
    ok(!/data-ph|class="bar"|contenteditable/.test(t), '.doc：没有编辑器残留');
    ok(/林小满/.test(t) && /北京大学/.test(t) && /braveguyisme\.github\.io\/CV-Me/.test(t), '.doc：姓名、内容、括号网址都在');
    ok(/<table/.test(t) && /text-align:\s*right/.test(t), '.doc：日期右对齐（用表格实现）'); }
  doc.getElementById('ex-md').click(); { const b = saved[saved.length - 1]; ok(/\.md$/.test(b.__name) && (await text(b)).startsWith('---'), 'md 按钮：文件名 ' + b.__name); }
  doc.getElementById('ex-txt').click(); { const b = saved[saved.length - 1]; ok(/\.txt$/.test(b.__name) && (await text(b)).includes('林小满'), 'txt 按钮：文件名 ' + b.__name); }
  doc.getElementById('ex-json').click(); { const b = saved[saved.length - 1]; const o = JSON.parse(await text(b)); ok(/\.json$/.test(b.__name) && o.name && o.sections.length, 'json 按钮：文件名 ' + b.__name); }
  doc.getElementById('ex-pdf').click(); await sleep(50); ok(!doc.getElementById('modal').hidden && /导出前核对/.test(doc.getElementById('modal-body').textContent) && !w.__printed, 'PDF 按钮：先弹「导出前核对」，还没打印');
  [...doc.querySelectorAll('#modal-actions button')].find(b => /继续导出/.test(b.textContent)).click(); await sleep(700); ok(w.__printed === 1, 'PDF 按钮：核对后继续，调用了打印');
  A.LS.set('rs.ui', { ...A.LS.get('rs.ui', {}), exportCheckOff: true }); doc.getElementById('ex-pdf').click(); await sleep(700); ok(w.__printed === 2 && doc.getElementById('modal').hidden, '关掉核对后：PDF 按钮直接打印');
  doc.getElementById('btn-backup').click(); { const b = saved[saved.length - 1]; const o = JSON.parse(await text(b)); ok(/^CVMe备份-\d{8}\.json$/.test(b.__name) && o.app === 'resume-studio' && o.data['rs.current'], '备份：文件名 ' + b.__name + '，含当前简历'); }
  process.exit(fail ? 1 : 0);
})();
