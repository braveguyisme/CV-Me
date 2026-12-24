/* 写作辅助：导出前核对（文件名、联系方式）、数字加粗、经历类型提纲、能力标签、隐藏经历、10 秒视角
 * 先测 core.js 的纯函数，再用 jsdom 点界面。需要 jsdom 和 docx@9.16.0。 */
const { JSDOM } = require('jsdom'); const fs = require('fs');
const dir = process.env.DIR || (__dirname + '/../');
const C = require(dir + 'core.js'), R = require(dir + 'docx.js'), L = require('docx');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), T = C.htmlToText;
const MD = fs.readFileSync(dir + 'tests/导出样例.md', 'utf8');

/* ---------- 一、纯函数 ---------- */
{ const m = C.parseMd(MD);
  ok(C.suggestFileName(m) === '林小满-北京大学-简历', '文件名：姓名-学校-简历 → ' + C.suggestFileName(m));
  const m2 = C.blankModel(); m2.name = '张三'; ok(C.suggestFileName(m2) === '张三-简历', '只有姓名时：姓名-简历');
  m2.name = '张/三:*?'; ok(!/[\\/:*?"<>|]/.test(C.suggestFileName(m2)), '文件名里的非法字符被去掉');
  ok(C.suggestFileName(C.blankModel()) === '简历', '什么都没有：叫「简历」');
  { const mk = items => { const x = C.blankModel(); x.name = '王五'; const sc = C.newSection('教育背景'); items.forEach(([t0, r]) => { const it = C.newItem(); it.title = t0; it.role = r; sc.items.push(it); }); x.sections.push(sc); return x; };
    ok(C.suggestFileName(mk([['华东财经大学（211）', '法学本科'], ['北京大学', '法学硕士'], ['华东财经大学', '会计学本科（双学位）']])) === '王五-北京大学-简历', '最高学历：本科在前、硕士在后，取硕士所在学校');
    ok(C.suggestFileName(mk([['清华大学', '计算机博士'], ['北京大学', '计算机硕士'], ['复旦大学', '本科']])) === '王五-清华大学-简历', '最高学历：博士 > 硕士 > 本科');
    ok(C.suggestFileName(mk([['复旦大学', '本科'], ['复旦大学', '会计学（双学位）']])) === '王五-复旦大学-简历', '双学位不当作最高学历');
    ok(C.suggestFileName(mk([['A 大学', '管理学'], ['B 大学', '经济学']])) === '王五-A大学-简历', '认不出学历层次：取第一条'); } }
{ const mk = c => { const m = C.blankModel(); m.contact = c; return m; };
  ok(C.contactIssues(mk(['', '138-0000-0000 ｜ a@b.com'])).length === 0 && C.contactIssues(mk(['', '+86 138 0000 0000 | zs@pku.edu.cn'])).length === 0, '联系方式：正确的手机和邮箱不报');
  ok(C.contactIssues(mk(['', '138 0000 000 ｜ a@b.com']))[0].kind === 'phone', '联系方式：手机号位数不对要报');
  ok(C.contactIssues(mk(['', 'zs@@qq.com']))[0].kind === 'email' && C.contactIssues(mk(['', 'zs@qq.con']))[0].kind === 'email', '联系方式：邮箱格式错、后缀写错都要报');
  ok(C.contactIssues(mk(['', 'zs＠qq.com']))[0].msg.includes('全角'), '联系方式：全角 @ 要报');
  ok(C.contactIssues(mk(['', '+1 415-555-0100 | a@b.com | 2020-2024'])).length === 0, '联系方式：国际号码和年份区间不误报');
  const f = C.contactFound(mk(['', '138-0000-0000 ｜ a@b.com'])); ok(f.phones.length === 1 && f.emails[0] === 'a@b.com', '联系方式：能把手机、邮箱原样找出来'); }
{ const m = C.parseMd(MD); ok(C.checkResume(m, 1).some(x => /能力标签/.test(x.msg)), '体检里有「加能力标签」的提示');
  const h = C.blankModel(), sc = C.newSection('经历'), it = C.newItem(); it.title = 'X 公司'; it.bullets = ['<b>搭建数据看板</b>：做了什么，结果如何', '<b>梳理用户分层</b>：做了什么，结果如何', '负责活动复盘并输出总结报告'];
  sc.items.push(it); h.sections.push(sc);
  const ml = C.missingLead(h); ok(ml.length === 1 && ml[0].idx.join() === '2', '缺概括：同一段里 2 条有概括、1 条没有 → 指出第 3 条');
  ok(C.checkResume(h, 1).some(x => /没有「概括」/.test(x.msg)), '体检里有缺概括的提示');
  it.bullets[2] = '<b>活动复盘</b>：输出总结报告'; ok(C.missingLead(h).length === 0, '补上概括后不再提示');
  it.bullets = ['做了一件事情很重要', '又做了一件事情很重要']; ok(C.missingLead(h).length === 0, '整段都没有概括：不提示（统一不写也是一种风格）'); }
{ const m = C.blankModel(), sec = C.newSection('x'), it = C.newItem(); it.bullets = ['整理 200+ 门店数据，2026.10–2026.11 完成 3 条建议，提升 12%，历时 6 个月，2026年10月上线', '已有 <b>5</b> 个，<a href="x">链接 3 次</a>，覆盖 1,200 人']; sec.items.push(it); m.sections.push(sec);
  const n = C.applyBoldNumbers(m); const h = it.bullets.join('|');
  ok(n === 5 && /<b>200\+<\/b>/.test(h) && /<b>12%<\/b>/.test(h) && /<b>1,200<\/b>/.test(h), '数字加粗：成果数字加粗（' + n + ' 处）');
  ok(!/<b>2026/.test(h) && !/<b>10<\/b>月/.test(h), '数字加粗：年份、年月、「10月」不加粗');
  ok(/<a href="x">链接 3 次<\/a>/.test(h) && (h.match(/<b>5<\/b>/g) || []).length === 1, '数字加粗：链接里的数字、已有的粗体不动');
  C.applyUnboldNumbers(m); ok(!/<b>\d/.test(it.bullets.join('')), '取消数字加粗：纯数字的粗体都去掉'); }
{ ok(C.EXP_TYPES.length === 6 && C.EXP_TYPES.every(t => t.q && t.ex && t.sec && t.secTitle && Object.keys(t.q).length === 5), '经历类型：6 种，每种 5 个提问和例子');
  ok(C.composeBullet({ bg: '某小程序的复购分析项目，', duty: '独立负责数据拆解', tool: '使用 SQL 取数', action: '输出 2 版对比', result: '其中 2 条被采纳。' }) === '某小程序的复购分析项目，独立负责数据拆解，用 SQL 取数，输出 2 版对比，其中 2 条被采纳。', '合成要点：逗号连接，工具前补「用」，去掉重复标点');
  ok(C.composeBullet({}) === '', '合成要点：全空返回空'); }
{ const m = C.parseMd(MD); m.tags = '用户研究 ｜ 数据分析'; m.sections[0].items[1].hidden = true;
  const md = C.toMd(m), m2 = C.parseMd(md);
  ok(T(m2.tags) === '用户研究 ｜ 数据分析' && m2.sections[0].items[1].hidden === true && !m2.sections[0].items[0].hidden, '能力标签和隐藏标记：Markdown 导出再导入保持一致');
  const m3 = C.parseAny(JSON.stringify(m)); ok(T(m3.tags) === '用户研究 ｜ 数据分析' && m3.sections[0].items[1].hidden === true, '能力标签和隐藏标记：JSON 导出再导入保持一致');
  const txt = C.plainText(m); ok(txt.includes('用户研究 ｜ 数据分析') && !txt.includes(T(m.sections[0].items[1].title)), '纯文本：含标签，不含隐藏的经历'); }

/* ---------- 二、Word：标签与隐藏经历 ---------- */
(async () => {
  const m = C.parseMd(MD); m.tags = '用户研究 ｜ 数据分析 ｜ 需求拆解'; m.sections[0].items[1].hidden = true; m.style = { ...C.DEFAULT_STYLE };
  fs.mkdirSync('/tmp/wr', { recursive: true });
  const b = await L.Packer.toBuffer(R.build(L, m, C)); fs.writeFileSync('/tmp/wr/t.docx', b);
  require('child_process').execSync('cd /tmp/wr && rm -rf z && mkdir z && cd z && unzip -q ../t.docx');
  const x = fs.readFileSync('/tmp/wr/z/word/document.xml', 'utf8').replace(/<[^>]+>/g, '');
  ok(x.includes('用户研究 ｜ 数据分析 ｜ 需求拆解'), 'Word：抬头下面有能力标签');
  ok(!x.includes('华东财经大学（211）') && x.includes('北京大学'), 'Word：隐藏的经历不导出，其余照常');

  /* ---------- 三、界面 ---------- */
  let html = fs.readFileSync(dir + 'index.html', 'utf8').replace(/<link rel="stylesheet" href="style.css">/, '');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (mm, f) => '<script>' + fs.readFileSync(dir + f, 'utf8').replace(/<\/script/g, '<\\/script') + '</script>');
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://braveguyisme.github.io/CV-Me/', beforeParse(w) {
    w.matchMedia = q => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.print = () => { w.__printed = (w.__printed || 0) + 1; w.__printTitle = w.document.title; }; w.__cvmeRealClicks = true;
    Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async () => {} } }); } });
  const w = dom.window, d = w.document, A = w.App; await sleep(1500);
  const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const btn = (txt) => [...d.querySelectorAll('#modal-actions button')].find(b => b.textContent.includes(txt));
  A.replaceModel(C.parseMd(MD), '测试'); await sleep(50);

  // ① 导出前核对
  w.__printed = 0; $('#ex-pdf').click(); await sleep(50);
  const body = $('#modal-body').textContent;
  ok(/导出前核对/.test(body) && !$('#modal').hidden, '导出前核对：弹窗出现');
  ok(/138-0000-0000/.test(body) && /linxiaoman@example\.com/.test(body), '导出前核对：手机和邮箱原样列出');
  ok($('#exc-fn').value === '林小满-北京大学-简历', '导出前核对：文件名默认「姓名-学校-简历」→ ' + $('#exc-fn').value);
  $('#exc-fn').value = '林小满-北京大学-法务'; btn('继续导出').click(); await sleep(700);
  ok(w.__printed === 1 && /林小满-北京大学-法务/.test(w.__printTitle), '改过的文件名成为 PDF 的标题（打印窗口默认文件名）：' + w.__printTitle);
  A.model.contact[1] = '138 0000 000 ｜ zs@@qq.com'; A.render(); $('#ex-pdf').click(); await sleep(50);
  ok(/不是 11 位/.test($('#modal-body').textContent) && /格式不对/.test($('#modal-body').textContent), '导出前核对：手机、邮箱有问题时在弹窗里直接提示'); btn('取消').click();
  ok(!w.__printed || w.__printed === 1, '点取消不导出'); A.model.contact[1] = '+86 138-0000-0000 | linxiaoman@example.com'; A.render();
  $('#ex-pdf').click(); await sleep(50); $('#exc-never').checked = true; btn('继续导出').click(); await sleep(700);
  w.__printed = 0; $('#ex-pdf').click(); await sleep(700); ok(w.__printed === 1 && $('#modal').hidden, '勾选「以后不再提示」后：PDF 直接导出');

  // ③ 能力标签、隐藏经历
  const tg = $('#r-tags'); tg.textContent = '用户研究 ｜ 数据分析'; tg.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(T(A.model.tags) === '用户研究 ｜ 数据分析', '能力标签：在抬头下面直接编辑，写进数据');
  const itemId = A.model.sections[0].items[1].id;
  const more=(it,txt)=>{[...it.querySelectorAll('.bar button')].find(b=>b.textContent==='⋯').click();[...d.querySelectorAll('#more-menu button')].find(b=>b.textContent.includes(txt)).click();};
  more($(`#r-sections .item[data-id="${itemId}"]`), '隐藏'); await sleep(30);
  ok(A.model.sections[0].items[1].hidden === true && $('.item-hidden .hid-t').textContent.includes('已隐藏'), '隐藏经历：点「隐」后变成一条小条，数据里标记 hidden');
  const showBtn = [...$('.item-hidden .bar').querySelectorAll('button')].find(b => b.textContent === '显'); showBtn.click(); await sleep(30);
  ok(!A.model.sections[0].items[1].hidden && !$('.item-hidden'), '隐藏经历：点「显」恢复');

  // 推荐能力标签已删除
  ok(!$('#btn-tags-jd'), '推荐能力标签按钮已删除');

  // ② 缺概括的要点：编辑区里有小标记
  { const sc = A.model.sections[1], ii = sc.items[0]; ii.bullets = ['<b>搭建数据看板</b>：做了什么，结果如何', '<b>梳理用户分层</b>：做了什么，结果如何', '负责活动复盘并输出总结报告']; A.commit(); await sleep(80);
    const ul = () => [...d.querySelectorAll('#r-sections .item')].find(n => n.dataset.id === ii.id).querySelector('ul.bul');
    ok(ul().children[2].classList.contains('no-lead') && /没有/.test(ul().children[2].dataset.hint || '') && !ul().children[0].classList.contains('no-lead'), '缺概括：第 3 条被标出，有概括的两条没有');
    ii.bullets[2] = '<b>活动复盘</b>：输出总结报告'; A.commit(); await sleep(80); ok(!ul().children[2].classList.contains('no-lead'), '补上概括后，标记消失'); }

  // ⑤ 10 秒视角、数字加粗
  $('#btn-bold-num').click(); ok(A.model.sections[1].items[0].bullets.join('').includes('<b>'), '数字加粗按钮：生效'); $('#btn-bold-num').click();

  // ④ 引导式新增经历
  const secBtn = $$('#r-sections .sec-add button').find(b => /引导式/.test(b.textContent)); ok(!!secBtn, '每个板块下有「＋ 引导式经历」按钮');
  const before = A.model.sections[1].items.length; $$('#r-sections .sec-add button').filter(b => /引导式/.test(b.textContent))[1].click(); await sleep(50);
  ok($('#gd-type').options.length === 6 && $$('#gd-qs textarea').length === 5, '引导式：6 种类型、5 个提问');
  $('#gd-type').value = '3'; $('#gd-type').dispatchEvent(new w.Event('change')); ok(/例：/.test($('#gd-qs textarea').placeholder), '引导式：换类型后提示文字跟着换');
  $('#gd-title').value = '某公司'; $('#gd-date').value = '2026.10–2026.11'; $('#gd-role').value = '产品实习生';
  const ans = { bg: '企业法务审查产品的材料处理环节', duty: '负责材料分类规则设计', tool: 'Excel 清单和提示词', action: '设计三级索引', result: '标题均可在原文检索到' };
  $$('#gd-qs textarea').forEach(t => { t.value = ans[t.dataset.k]; t.dispatchEvent(new w.Event('input')); });
  ok($('#gd-out').value === '企业法务审查产品的材料处理环节，负责材料分类规则设计，用 Excel 清单和提示词，设计三级索引，标题均可在原文检索到。', '引导式：回答实时合成要点：' + $('#gd-out').value);
  btn('再写一条').click(); await sleep(20); ok($('#gd-out').value === '' && /已写好 1 条/.test($('#gd-count').textContent), '引导式：「再写一条」记下当前要点并清空提问');
  $$('#gd-qs textarea')[1].value = '第二条职责'; $$('#gd-qs textarea')[1].dispatchEvent(new w.Event('input'));
  btn('加入简历').click(); await sleep(50);
  const added = A.model.sections[1].items[A.model.sections[1].items.length - 1];
  ok(A.model.sections[1].items.length === before + 1 && T(added.title) === '某公司' && T(added.role) === '产品实习生' && added.bullets.length === 2, '引导式：加入后新增一段经历，含 2 条要点');
  process.exit(fail ? 1 : 0);
})();
