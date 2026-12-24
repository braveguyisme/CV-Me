/* 侧栏重排：导航顺序、折叠块（概况小条）、全部展开／收起、再点侧边栏收起、折叠记忆、说明与操作分区、关于作者页、记录只留 5 条、证件照占位框 */
const { JSDOM } = require('jsdom'); const fs = require('fs');
const dir = process.env.DIR || (__dirname + '/../');
let html = fs.readFileSync(dir + 'index.html', 'utf8').replace(/<link rel="stylesheet" href="style.css">/, '');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(dir + f, 'utf8').replace(/<\/script/g, '<\\/script') + '</script>');
const ok = (c, m) => console.log(c ? 'PASS' : 'FAIL', m); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://braveguyisme.github.io/CV-Me/', beforeParse(w) {
    w.matchMedia = q => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.__cvmeRealClicks = true; } });
  const w = dom.window, d = w.document, A = w.App; await sleep(1500);
  const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const tab = t => $(`#nav button[data-tab=${t}]`), pane = t => $('#tab-' + t), folds = t => $$(`#tab-${t} details.fold`);
  const nav = $$('#nav button[data-tab]').map(b => b.dataset.tab).join(',');
  ok(nav === 'import,style,check,files,settings,about', '侧边栏顺序：导入、样式、检查、记录、设置、关于作者（AI 助手和岗位页已删除）：' + nav);
  ok($$('.tabpane:not(#tab-home)').every(p => p.querySelector('.pane-tools button[data-fold=open]') && p.querySelector('.pane-tools button[data-fold=close]')), '每页顶部都有「全部展开／全部收起」');
  ok(['import', 'style', 'check', 'files', 'settings', 'about'].every(t => folds(t).length >= (t === 'files' ? 1 : 2) && folds(t).every(f => f.querySelector('summary .ft b') && f.querySelector('summary .ft em').textContent.length > 4)), '每个功能块都是「标题＋一句话概况」的小条');
  ok(folds('style').map(f => f.dataset.k).join(',') === 'style-gallery,style-accent,style-photo,style-size,style-links,style-indent,style-bold,style-more', '样式页主次顺序：样式库、主题色、证件照在前，要点加粗、其他细节靠后');
  ok(['import','style','check','files','settings','about'].every(t => folds(t).every(f => !f.open)), '首次打开：所有页的所有功能块默认全部收起');
  ok(pane('import').querySelector('details.how') && !pane('import').querySelector('details.how').open, '「本页怎么用」默认也是收起的');
  ok($('#topbar #btn-fit') && !$('#tab-style #btn-fit'), '一页适配在顶栏，不在侧边');
  ok(!$('#tab-ai') && !$('#nav button[data-tab=ai]') && !w.AI, 'AI 助手页和 AI 脚本已整体删除');

  // 全部收起／展开
  pane('import').querySelector('[data-fold=close]').click(); ok(folds('import').every(f => !f.open), '点「全部收起」：该页所有块收成小条');
  pane('import').querySelector('[data-fold=open]').click(); ok(folds('import').every(f => f.open), '点「全部展开」：全部展开');
  // 起始页与侧边栏：一开始没有任何功能页打开，显示起始页；点按钮展开；再点同一个按钮收起并回到起始页
  ok(pane('home').classList.contains('active') && !$('#nav button.active') && $$('.tabpane').filter(p => p.classList.contains('active')).length === 1, '首次打开：只显示起始页，侧边栏没有任何按钮处于选中');
  const home = pane('home').textContent;
  ok(/只保存在自己的浏览器/.test(home) && !/免费|无需登录|无水印|不设会员|统计/.test(home), '起始页只讲数据在本地，不再写免费、无水印、统计这类承诺');
  ok(!pane('import').querySelector('.privacy-card'), '导入页里不再放这段说明（已移到起始页）');
  tab('import').click(); await sleep(20); ok(pane('import').classList.contains('active') && !pane('home').classList.contains('active') && tab('import').classList.contains('active'), '点「导入」：展开导入内容，盖住起始页');
  tab('import').click(); await sleep(20); ok(pane('home').classList.contains('active') && !pane('import').classList.contains('active') && !$('#nav button.active'), '再点一次「导入」：内容收起，回到起始页');
  tab('style').click(); await sleep(20); tab('check').click(); await sleep(20); ok(pane('check').classList.contains('active') && !pane('style').classList.contains('active'), '点另一个按钮：直接切换，不会回到起始页');
  tab('check').click(); await sleep(20); ok(pane('home').classList.contains('active'), '再点当前按钮：回到起始页');
  tab('style').click(); await sleep(20);
  ok(!(JSON.parse(w.localStorage.getItem('rs.ui') || '{}').foldsK), '折叠状态不跨次记忆（每次打开都是全部收起）');
  w.__cvmeRealClicks = false; tab('style').click(); ok(pane('style').classList.contains('active'), '程序自动点击（非用户操作）不会触发收起'); w.__cvmeRealClicks = true;
  pane('style').querySelector('[data-fold=open]').click(); ok(folds('style').every(f => f.open), '「全部展开」仍可用'); pane('style').querySelector('[data-fold=close]').click();

  // 说明与操作分区
  const imp = pane('import');
  ok(imp.querySelector('.legend') && imp.querySelectorAll('.expl').length >= 2 && imp.querySelectorAll('.todo').length >= 3, '导入页：有图例、灰色说明（expl）、蓝框操作区（todo）');
  ok(imp.querySelector('.todo #dropzone') && imp.querySelector('.todo #paste-text') && imp.querySelector('.todo #btn-paste-import'), '上传框、粘贴框、导入按钮都在蓝框操作区里');
  ok(!imp.querySelector('.expl #dropzone'), '说明文字里没有混进操作控件');
  ok(!pane('check').querySelector('.hint + .acts + .sec-t'), '不再有旧的 sec-t 小标题');
  // 「本页怎么用」结构化
  const how = imp.querySelector('details.how'); const lis = how ? [...how.querySelectorAll('ul.how-list li')].map(l => l.querySelector('b').textContent) : [];
  ok(lis.includes('已有简历') && lis.includes('没有简历'), '本页怎么用：已有简历／没有简历分别列出：' + lis.join('、'));
  // 关于作者
  ok(pane('about').querySelector('#btn-share') && pane('about').querySelector('#btn-donate') && pane('about').querySelector('#btn-feedback2'), '关于作者页：转发、赞赏、提意见');
  ok(!pane('settings').querySelector('#btn-share, #btn-donate, #btn-feedback2'), '设置页里不再有分享与赞赏');
  // 导入页引语
  ok(/不上传至网络/.test(pane('home').textContent) && !/就从空白开始/.test(imp.textContent) && /可导入已有简历/.test(imp.querySelector('.lead').textContent), '引语改成书面、简洁的说法（隐私说明在起始页，导入页只说怎么用）');

  // 修改记录只留 5 条
  w.localStorage.removeItem('rs.history');
  const mk = i => { const m = A.clone(A.model); m.name = '姓名' + i; return m; };
  for (let i = 0; i < 9; i++) A.hist(mk(i), '测试' + i);
  let h = JSON.parse(w.localStorage.getItem('rs.history')); ok(h.length === 5 && h[4].data.name === '姓名8', '自动记录最多保留 5 条，更早的被覆盖（实际 ' + h.length + '）');
  A.hist(mk(100), '我的节点', true); for (let i = 20; i < 28; i++) A.hist(mk(i), '再改' + i);
  h = JSON.parse(w.localStorage.getItem('rs.history')); ok(h.length === 5 && h.some(x => x.node), '手动存的节点优先保留，总数仍是 5');

  // 证件照占位框
  A.model.photo = null; A.model.style.photo = 'rect'; A.applyStyle();
  const ph = $('#r-photo'); ok(ph.classList.contains('empty') && !ph.classList.contains('has') && /照片/.test(ph.textContent), '没有照片：显示虚线占位框（不带 has，不挤占版面、不影响页数计算）');
  A.model.photo = 'data:image/png;base64,iVBORw0KGgo='; A.applyStyle(); ok(!ph.classList.contains('empty') && ph.querySelector('img'), '有照片：占位框消失，显示照片');
  A.model.photo = null; A.model.style.photo = 'none'; A.applyStyle(); ok(!ph.classList.contains('has') && !ph.classList.contains('empty'), '照片形状选「不显示」：占位框也不显示');
  A.model.style.photo = 'rect'; A.model.style.pr = 0.75; A.applyStyle(); ok($('#page').style.getPropertyValue('--pr') === '0.75', '裁剪比例（pr）写进页面变量，照片框跟着变形');
  // .doc 兜底导出里没有占位框
  { A.model.photo = null; A.model.style.photo = 'rect'; A.applyStyle(); let blob = null; w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () {}; A.exportDoc(); const t = Buffer.from(await blob.arrayBuffer()).toString('utf8'); ok(!/r-photo/.test(t), '.doc 导出里没有照片占位框'); }
  // 「本页怎么用」也跟着一起展开／收起
  { const p = pane('check'); tab('check').click(); await sleep(20);
    const hw = p.querySelector('details.how'); hw.open = true; folds('check')[0].open = true;
    p.querySelector('[data-fold=close]').click(); ok(!hw.open && folds('check').every(f => !f.open), '「全部收起」：本页怎么用也一起收起');
    p.querySelector('[data-fold=open]').click(); ok(hw.open && folds('check').every(f => f.open), '「全部展开」：本页怎么用也一起展开');
    p.querySelector('[data-fold=close]').click(); }
  // 关于作者：简介与邮箱
  { const au = pane('about'); ok(au.querySelector('#au-intro').textContent === '毕业于 PKU。' && /^作者：/.test(au.querySelector('#au-name').textContent), '关于作者：只有姓名和一句「毕业于 PKU」');
    ok(/雷小GO/.test(au.querySelector('#au-name').textContent) && !/林小满|北京大学|在读/.test(au.textContent), '关于作者：用昵称，不含真实姓名、学校全称和在读状态');
    ok(!au.querySelector('#au-mail a') && au.querySelector('#au-mail-box').style.display === 'none', '关于作者：邮箱留空时不显示邮箱行');
    ok(folds('about').every(f => !f.open) && folds('about')[0].id === 'about-author', '关于作者：作者块排第一，默认收起'); }
  ok($('#nav button[data-tab=about] i svg.logo-n') && $('#topbar .brand svg.logo') && $('#about-author svg.logo-l'), '小狗 logo：顶栏、侧栏「关于作者」、作者块都有');
  // 本页怎么用：仅本页不再显示／所有页面都不再显示
  { const hw = k => pane(k).querySelector('details.how');
    ok([...hw('import').querySelectorAll('.how-off')].map(b => b.dataset.s).join() === 'page,all', '「本页怎么用」底部有两个选项：仅本页、所有页面');
    hw('import').querySelector('.how-off[data-s=page]').click();
    ok(hw('import').hidden && !hw('style').hidden && !d.body.classList.contains('no-how'), '选「仅本页不再显示」：只隐藏这一页，别的页还在');
    hw('style').querySelector('.how-off[data-s=all]').click();
    ok(d.body.classList.contains('no-how') && !$('#chk-how').checked, '选「所有页面都不再显示」：全部隐藏，设置里的开关同步关闭');
    $('#chk-how').checked = true; $('#chk-how').dispatchEvent(new w.Event('change'));
    ok(!d.body.classList.contains('no-how') && !hw('import').hidden, '在设置里重新勾选：所有页面恢复（包括之前「仅本页」隐藏的）'); }
  // ---- 11-27 第四轮意见 ----
  { // 检查页：没有 AI，只有本地规则
    ok(!$('#tab-jd') && !$('#nav button[data-tab=jd]') && !$('[data-task]') && !$('#btn-api-setup') && !$('#btn-interview'), '没有单独的「岗位」页，也没有任何 AI 按钮');
    const ck = pane('check'); ok(!!ck.querySelector('#jd-text') && !!ck.querySelector('#btn-kw') && !!ck.querySelector('#btn-check') && !!ck.querySelector('#btn-tidy') && !!ck.querySelector('#btn-notes'), '检查页：岗位描述框、关键词、体检、一键整理格式、面试批注');
    ok(folds('check').map(f => f.dataset.k).join() === 'check-self,check-job,check-notes', '检查页分三块：自查简历、对照岗位、面试批注');
    ok(!$('#tab-files #btn-edit-master') && !$('#btn-merge-master') && !$('#slot-chip'), '素材库已删除');
    const vis = [...d.body.querySelectorAll('*')].filter(e => e.tagName !== 'SCRIPT' && e.tagName !== 'STYLE' && e.children.length === 0).map(e => e.textContent + ' ' + (e.getAttribute('placeholder') || '')).join(' ');
    ok(!/律所|法务|律师|产品经理版|素材库|API Key|AI 助手/.test(vis), '用户看得到的文字里没有律所／法务／素材库／AI 助手等字样'); }
  { // 「?」不和卡片重复
    const qs = $$('.act .qm'), noq = $$('.act.no-qm-item');
    ok(noq.length >= 4 && qs.length >= 6, '「?」只给有补充信息的卡片：' + qs.length + ' 个有，' + noq.length + ' 个因为和卡片文字重复而不显示');
    const sh = $('#btn-share'); ok(sh.classList.contains('no-qm-item') && !sh.querySelector('.qm'), '「转发给朋友」这类说明和卡片一样的，没有「?」');
    ok(!!$('#btn-check .qm') && !!$('#btn-kw .qm'), '有补充信息的（体检、关键词）仍有「?」');
    ok($$('.act[title]').length === 0, '卡片按钮不再加悬停提示（和「?」重复）'); }
  { // 固定的展开／收起栏
    const cssText = fs.readFileSync(dir + 'style.css', 'utf8'); ok(/\.pane-hd\{position:sticky;top:0/.test(cssText), '标题栏（含全部展开／收起）设为滚动时固定在左栏顶部');
    const left = $('#left'); left.scrollTop = 50; left.dispatchEvent(new w.Event('scroll')); ok($('#tab-check .pane-hd').classList.contains('stuck'), '滚动后加分隔线'); left.scrollTop = 0; left.dispatchEvent(new w.Event('scroll')); ok(!$('#tab-check .pane-hd').classList.contains('stuck'), '回到顶部时不加线'); }
  { // 职位默认居中，旧简历迁移一次
    ok(A.C.DEFAULT_STYLE.roleal === 'center', '新简历：职位／简介默认居中');
    const old = A.clone(A.model); old.style.roleal = 'left'; delete old.style.rolev2; const m = A.migrate(old); ok(m.style.roleal === 'center' && m.style.rolev2 === true, '旧简历（靠左、未迁移过）：迁移成居中');
    m.style.roleal = 'left'; const m2 = A.migrate(m); ok(m2.style.roleal === 'left', '迁移过之后，你手动改回靠左不会再被改掉'); }
  { // 清除本机数据
    A.LS.set('rs.ai', { base: 'x', key: 'sk-secret', model: 'm' }); A.LS.set('rs.versions', [{ id: '1', name: 'a', data: A.model }]);
    $('#btn-clear-all').click(); await sleep(30);
    ok(/清除后无法恢复/.test($('#modal-body').textContent) && !!$('#cl-backup'), '第一步：说明后果，可先备份');
    [...d.querySelectorAll('#modal-actions button')].find(b => /继续/.test(b.textContent)).click(); await sleep(30);
    ok(!!$('#cl-in') && /输入「/.test($('#modal-body').textContent), '第二步：要求输入「清除」');
    const keysBefore = Object.keys(w.localStorage).filter(k => /^rs\./.test(k)).length;
    [...d.querySelectorAll('#modal-actions button')].find(b => /永久清除/.test(b.textContent)).click(); await sleep(30);
    ok(Object.keys(w.localStorage).filter(k => /^rs\./.test(k)).length === keysBefore, '没输入「清除」就点：什么都没清（' + keysBefore + ' 项数据还在）');
    $('#cl-in').value = '清除'; [...d.querySelectorAll('#modal-actions button')].find(b => /永久清除/.test(b.textContent)).click(); await sleep(60);
    ok(Object.keys(w.localStorage).filter(k => /^rs\./.test(k)).length === 0, '输入「清除」确认后：所有 rs.* 数据（含 API Key）都被清掉');
    ok(!w.localStorage.getItem('rs.ai'), 'API Key 已清除'); }
  { // 并排卡片一律等宽：用网格，不再靠 flex 内容撑开
    const css = fs.readFileSync(dir + 'style.css', 'utf8');
    const rules = [...css.matchAll(/(^|\n)\.acts\.two\{([^}]*)\}/g)].map(m => m[2]).join(';');
    ok(/display:grid/.test(rules) && /repeat\(2,minmax\(0,1fr\)\)/.test(rules), '并排卡片是等宽网格（不会因为有没有「?」而宽窄不一）');
    ok(/\.acts\.two>\.act\{[^}]*padding-right:34px/.test(css), '并排卡片内边距一律相同');
    ok(/\.acts\.two>\.act:last-child:nth-child\(odd\)\{grid-column:1\/-1\}/.test(css), '奇数个并排卡片：最后一个占满整行，不留半截空白'); }
  process.exit(0);
})();
