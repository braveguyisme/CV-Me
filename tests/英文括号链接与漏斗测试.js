/* 括号显示网址（全局＋单条）、Markdown 场景模板、导出按钮、确认没有统计代码。
 * 运行：在装了 jsdom 和 docx@9.16.0 的目录里，NODE_PATH=那个目录/node_modules DIR=项目文件夹/ node 本文件 */
const { JSDOM } = require('jsdom'); const fs = require('fs');
const dir = process.env.DIR || (__dirname + '/../');
const C = require(dir + 'core.js');
const ok = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 一、纯函数 ---------- */
ok(C.shortUrl('https://www.zhang.com/work/') === 'zhang.com/work' && C.shortUrl('mailto:a@b.com') === 'a@b.com', '网址简称');
ok(C.linkShowParen('', 'show', '作品集', 'https://a.com') === true && C.linkShowParen('off', 'show', '作品集', 'https://a.com') === false && C.linkShowParen('show', 'arrow', '作品集', 'https://a.com') === true && C.linkShowParen('', 'arrow', 'x', 'https://a.com') === false, '括号逻辑：全局＋单条覆盖');
ok(C.linkShowParen('show', 'show', 'a.com', 'https://a.com') === false, '链接文字本身就是网址时不重复附');
const runs = C.inlineRuns('看<a href="https://a.com/x" data-u="show">作品</a>和<a href="https://b.com">博客</a>');
ok(runs.find(r => r.text === '作品').u === 'show' && runs.find(r => r.text === '博客').u === '', 'inlineRuns 带出单条设置');

const zh = C.mdImportPrompt('zh');
ok(/只输出 Markdown/.test(zh) && zh.includes('role:') && zh.includes('## 实习经历') && zh.includes('## 项目经历') && zh.includes('## 校园经历'), '给别的 AI 的提示词：含完整模板（实习、工作、项目、校园、科研等）');
ok(!/（把你的简历粘贴在这里）/.test(C.mdImportPrompt('zh','我的简历原文')) && C.mdImportPrompt('zh','我的简历原文').endsWith('我的简历原文'), '提示词可以直接带上简历原文');
{ const m = C.parseMd(C.MD_TEMPLATE); ok(m.sections.length >= 10 && m.sections[0].items.length === 2 && m.sections.some(s => /竞赛/.test(C.htmlToText(s.title))), '模板自己能被导入读回来：' + m.sections.length + ' 个板块'); }

{ ok(C.MD_SCENES.length >= 6 && C.MD_SCENES.every(x => C.parseMd(x.tpl).sections.length >= 5), '预制场景模板：' + C.MD_SCENES.map(x => x.name.replace(/（.*/, '')).join('、') + '，每个都能被导入读回'); 
  ok(C.mdImportPrompt('zh', '', 'tech').includes('技术栈') && !C.mdImportPrompt('zh', '', 'tech').includes('## 校园经历') && C.mdImportPrompt('zh', '', 'campus').includes('## 校园经历'), '整理提示词随场景换模板');
  const iv = C.mdInterviewPrompt('research'); ok(/一次只问我一个问题/.test(iv) && /不得编造/.test(iv) && iv.includes('## 论文与专利'), '「让 AI 采访我」提示词：一问一答、不编造、带该场景模板'); }

/* ---------- 二、docx 输出 ---------- */
(async () => {
  const L = require('docx'), R = require(dir + 'docx.js');
  const m = C.parseMd('---\nname: Jane\n---\n## Projects\n- A [site](https://jane.dev/a) and [blog](https://blog.jane.dev)');
  m.style = { ...C.DEFAULT_STYLE, url: 'show', paper: 'letter', font: 'arial' };
  m.sections[0].bullets[0] = m.sections[0].bullets[0].replace('<a href="https://blog.jane.dev">', '<a href="https://blog.jane.dev" data-u="off">');
  const buf = await L.Packer.toBuffer(R.build(L, m, C));
  fs.writeFileSync('/tmp/t-en.docx', buf);
  const { execSync } = require('child_process');
  execSync('cd /tmp && rm -rf t-en && mkdir t-en && cd t-en && unzip -q ../t-en.docx');
  const x = fs.readFileSync('/tmp/t-en/word/document.xml', 'utf8');
  ok(x.includes('site (jane.dev/a)'), 'docx：全局 show 时链接后附括号网址');
  ok(x.includes('>blog<') && !x.includes('blog (blog.jane.dev)'), 'docx：单条设为 off 不附');
  ok(/w:pgSz[^>]*w:w="12240"[^>]*w:h="15840"/.test(x), 'docx：Letter 纸张尺寸');
  ok(x.includes('Arial'), 'docx：Arial 字体');

  /* ---------- 三、界面 ---------- */
  function build() {
    let html = fs.readFileSync(dir + 'index.html', 'utf8').replace(/<link rel="stylesheet" href="style.css">/, '');
    return html.replace(/<script src="([^"]+)"><\/script>/g, (mm, f) => { let c = fs.readFileSync(dir + f, 'utf8'); if (f === 'config.js') c = c.replace("goatcounter: ''", "goatcounter: 'cvme'").replace("umamiId: ''", "umamiId: 'abc-123'"); return '<script>' + c.replace(/<\/script/g, '<\\/script') + '</script>'; });
  }
  const calls = [];
  const dom = new JSDOM(build(), { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://braveguyisme.github.io/CV-Me/', beforeParse(w) {
    w.matchMedia = q => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.umami = { track: n => calls.push(n) }; w.goatcounter = { count: () => calls.push('gc') };
    w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () {};
    Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { w.__clip = t; } } });
  } });
  const w = dom.window, doc = w.document, A = w.App;
  await sleep(1800);
  ok(!calls.length && !doc.querySelector('script[src*="goatcounter"],script[src*="umami"],script[src*="zgo.at"]'), '没有任何统计代码在运行');

  // 括号显示网址：全局
  A.model.sections[0].bullets.push('看 <a href="https://www.jane.dev/work">作品集</a>');
  A.render(); A.model.style.url = 'show'; A.applyStyle(); A.decorateLinks();
  const a1 = [...doc.querySelectorAll('#page a')].find(x => x.textContent === '作品集');
  doc.querySelectorAll('#page li').forEach(li => li.setAttribute('contenteditable', 'true'));      // jsdom 不会把 contentEditable 属性反映成标签属性，真浏览器会
  ok(doc.getElementById('page').dataset.url === 'show' && a1.dataset.d === 'jane.dev/work', '预览：全局 show，链接带 data-d');
  // 单条：点链接 → 气泡 → 不显示网址
  a1.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  const pop = doc.getElementById('link-pop'), btn = pop.querySelector('[data-a=paren]');
  ok(!pop.hidden && btn && btn.textContent === '不显示网址', '气泡：全局 show 时按钮是「不显示网址」');
  btn.click(); await sleep(100);
  ok(a1.getAttribute('data-u') === 'off' && A.model.sections[0].bullets.some(b => b.includes('data-u="off"')), '单条设为 off 并存进数据');
  // 再点回来
  a1.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  pop.querySelector('[data-a=paren]').click(); await sleep(100);
  ok(a1.getAttribute('data-u') === 'show', '再点一次变回括号显示');
  // 清洗不丢属性
  ok(/data-u="show"/.test(A.model.sections[0].bullets.slice(-1)[0] + A.model.sections[0].bullets.join('')), '清洗后 data-u 保留');
  // 全局 arrow + 单条 show
  A.model.style.url = 'arrow'; A.applyStyle();
  ok(doc.getElementById('page').dataset.url === 'arrow', '切回 arrow 样式');

  // 复制提示词、下载模板
  doc.getElementById('md-scene').value = 'tech'; doc.getElementById('md-scene').dispatchEvent(new w.Event('change'));
  doc.getElementById('btn-md-prompt-zh').click(); await sleep(50);
  ok(/只输出 Markdown/.test(w.__clip || '') && /技术栈/.test(w.__clip), '提示词按钮复制成功（按所选场景）');
  doc.getElementById('btn-md-interview').click(); await sleep(50); ok(/一次只问我一个问题/.test(w.__clip || ''), '采访提示词按钮复制成功');
  { let blob = null; w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; doc.getElementById('btn-md-template').click(); await sleep(30); ok(!!blob, '下载模板按钮可用'); }

  // 漏斗：导入有内容的简历
  const big = '---\nname: 李四\nheadline: 律师\ncontact: 北京 | 139 | b@c.com\n---\n## 工作经历\n### 某律所\nrole: 律师\ndate: 2019.01-至今\n' + Array.from({ length: 8 }, (_, i) => `- 负责第${i + 1}项合同审查与谈判工作并完成风险提示报告`).join('\n');
  doc.getElementById('paste-text').value = big; doc.querySelector('#nav [data-tab=import]').click(); doc.getElementById('btn-paste-import').click(); await sleep(300);
  const modalBtn = [...doc.querySelectorAll('#modal-actions button')].find(b => /导入|确认|采用/.test(b.textContent));
  if (modalBtn) modalBtn.click();
  await sleep(300);
  doc.getElementById('ex-md').click(); doc.getElementById('ex-md').click(); doc.getElementById('ex-txt').click();
  ok(!calls.length, '导入、导出之后仍然没有任何统计调用');
  process.exit(0);
})();
