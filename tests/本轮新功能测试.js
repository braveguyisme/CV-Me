/* 第五轮：一块一块复制／替换、要点多选删除、智能粘贴、裁剪几何、中文标点整理、Markdown 更宽容的导入、
 * 职位同行默认、导出无页眉页脚、照片点击菜单、保存规则。先测 core 纯函数，再用 jsdom 点界面。 */
const { JSDOM } = require('jsdom'); const fs = require('fs');
const dir = process.env.DIR || (__dirname + '/../');
const C = require(dir + 'core.js'), S = require(dir + 'styles.js'), T = C.htmlToText;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MD = fs.readFileSync(dir + 'tests/导出样例.md', 'utf8');

/* ---------- 一、裁剪框几何 ---------- */
{ const B = { w: 300, h: 400 }, within = r => r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= B.w + 1e-6 && r.y + r.h <= B.h + 1e-6;
  const r0 = C.cropInitial(B, 5 / 7); ok(within(r0) && Math.abs(r0.w / r0.h - 5 / 7) < 1e-6, '裁剪框：初始居中，比例 5:7，在图内');
  const f0 = C.cropInitial(B, 0); ok(within(f0) && f0.w > 200 && f0.h > 300, '裁剪框：自由比例时尽量大');
  const mv = C.cropMove(r0, 9999, -9999, B); ok(within(mv) && mv.x === B.w - r0.w && mv.y === 0, '裁剪框：移动时不会出界');
  const a = C.cropResize(r0, 'se', 40, 40, B, 5 / 7); ok(within(a) && Math.abs(a.w / a.h - 5 / 7) < 1e-6 && a.x === r0.x && a.y === r0.y, '裁剪框：右下角缩放，锁比例，左上角不动');
  const b = C.cropResize(r0, 'nw', -50, -50, B, 5 / 7); ok(within(b) && Math.abs(b.w / b.h - 5 / 7) < 1e-6 && Math.abs(b.x + b.w - (r0.x + r0.w)) < 1e-6, '裁剪框：左上角缩放，右下角不动');
  const c = C.cropResize(r0, 'se', 5000, 5000, B, 5 / 7); ok(within(c) && c.x + c.w <= B.w + 1e-6, '裁剪框：拖到图外也被限制在图内');
  const d = C.cropResize(r0, 'se', -9999, -9999, B, 5 / 7); ok(d.w >= 24 - 1e-6 && d.h >= 24 - 1e-6, '裁剪框：不会缩成一个点');
  const e = C.cropResize(r0, 'ne', 20, -30, B, 0); ok(within(e) && e.x === r0.x && Math.abs((e.w) - (r0.w + 20)) < 1e-6 && Math.abs(e.h - (r0.h + 30)) < 1e-6, '裁剪框：自由比例，宽高各自变化');
  const g = C.cropResize({ x: 10, y: 10, w: 100, h: 100 }, 'se', 80, 20, B, 1); ok(Math.abs(g.w - g.h) < 1e-6, '裁剪框：1:1 保持正方形'); }

/* ---------- 二、一键整理格式 ---------- */
{ const t = s => C.tidyPunctHtml(s).html;
  ok(t('负责增长分析,提升转化率12%;完成3个项目: A,B') === '负责增长分析，提升转化率12%；完成3个项目： A,B', '标点：汉字旁的逗号、分号、冒号换成全角；英文之间的逗号不动');
  ok(t('<b>概括</b>:描述内容,共12,000人,时间10:30,见https://a.com/x') === '<b>概括</b>：描述内容，共12,000人，时间10:30，见https://a.com/x', '标点：标签外的冒号能换；数字里的逗号、时间、网址不动');
  ok(t('他说"你好"然后(备注)结束.下一句') === '他说“你好”然后（备注）结束。下一句', '标点：引号成对、括号、句号');
  ok(t('Hello, world: this is (fine) and "quoted".') === 'Hello, world: this is (fine) and "quoted".', '标点：纯英文句子一个都不动');
  ok(t('优化&amp;提升,效果好') === '优化&amp;提升，效果好', '标点：&amp; 里的分号不当成标点');
  const m = C.parseMd('---\nname: 甲\ncontact: 上海 | a@b.com\n---\n## 经历\n### 某公司\n- * 做了一件事,结果不错\n- 1. 又做了  一件事:很好\n'); const r = C.tidyModel(m, {});
  ok(r.punct >= 2 && r.bullets === 2 && r.spaces >= 1, '整理：标点、开头符号、多余空格都被统计到 ' + JSON.stringify(r));
  ok(T(m.sections[0].items[0].bullets[0]) === '做了一件事，结果不错' && T(m.sections[0].items[0].bullets[1]) === '又做了 一件事：很好', '整理后的内容正确');
  const m2 = C.parseMd('## x\n- 保持原样,不动\n'); C.tidyModel(m2, { punct: false, bullets: true, spaces: true }); ok(T(m2.sections[0].bullets[0]) === '保持原样,不动', '只勾选部分选项时，其他的不动'); }

/* ---------- 三、粘贴 ---------- */
{ const P = C.pasteToBullets;
  ok(P('* 第一条\n* 第二条').length === 2 && T(P('- **概括**：内容')[0]) === '概括：内容' && /<b>概括<\/b>/.test(P('- **概括**：内容')[0]), '粘贴：* - 符号去掉，**粗体**变成真粗体');
  ok(P('1. 甲\n2. 乙\n3. 丙').length === 3, '粘贴：1. 2. 3. 编号去掉');
  ok(P('这是被硬换行\n切碎的一段话').length === 1, '粘贴：没有符号的硬换行文字合成一条');
  ok(P('概括一：内容\n概括二：内容').length === 2, '粘贴：每行都带「概括：」时按行分条');
  ok(P('- 条目一\n  续行内容').length === 1 && T(P('- 条目一\n  续行内容')[0]) === '条目一续行内容', '粘贴：缩进的续行并回上一条');
  const sib = ['<b>搭建看板</b>：做了什么，结果', '<b>梳理分层</b>：做了什么，结果'];
  ok(/<b>复盘活动<\/b>/.test(C.alignBullets(['复盘活动：输出报告，总结问题'], sib)[0]), '对齐：同一段其他要点都有概括 → 给新粘贴的补上概括');
  ok(C.alignBullets(['<b>复盘</b>：输出报告和总结'], ['做了一件事情很重要', '又做了一件事情很重要'])[0] === '复盘：输出报告和总结', '对齐：同一段其他要点都没有概括 → 去掉新粘贴的粗体概括');
  ok(C.alignBullets(['随便一条文字内容'], [])[0] === '随便一条文字内容', '对齐：没有可参照的就不动');
  const clip = C.clipHtmlToText('<ul><li><b>搭建看板</b>：做了什么</li><li><span style="font-weight:700">梳理分层</span>：结果</li></ul>');
  ok(/\*\*搭建看板\*\*：做了什么/.test(clip) && /\*\*梳理分层\*\*：结果/.test(clip) && /^- /m.test(clip), '剪贴板 HTML：保留粗体和列表'); }

/* ---------- 四、整块复制／读回 ---------- */
{ const m = C.parseMd(MD), it = m.sections[1].items[0], md = C.itemToMd(it);
  ok(/^### 星河智能/.test(md) && /^role: AI 产品实习生/m.test(md) && /^date: 2026\.10–2026\.11/m.test(md) && /^- \*\*审查流程产品化\*\*/m.test(md), '复制一段：Markdown 含标题、职位、时间、要点（粗体保留）');
  const back = C.parseBlockMd(md).sections[0].items[0]; ok(T(back.title) === T(it.title) && T(back.role) === T(it.role) && back.bullets.length === it.bullets.length, '复制出来的内容能原样读回');
  const sec = C.sectionToMd(m.sections[1]); ok(/^## 实习经历/.test(sec) && C.parseBlockMd(sec).sections[0].items.length === m.sections[1].items.length, '复制整个板块也能读回');
  const only = C.parseBlockMd('- 新要点一\n- 新要点二'); ok(only.sections[0].items.length === 0 && only.sections[0].bullets.length === 2, '只有要点时：当作要点'); }

/* ---------- 五、更宽容的 Markdown 导入 ---------- */
{ const show = m => m.sections.map(s => T(s.title) + ':' + s.items.map(i => [T(i.title), T(i.role), T(i.date), i.bullets.length].join('/')).join(';') + (s.bullets.length ? '+' + s.bullets.length : '')).join(' | ');
  const a = C.parseMd(`# 张三\n13800001111 | zs@qq.com | 上海\n求职意向：产品经理\n\n## 教育经历\n**北京大学** | 法学硕士 | 2022.09 - 2025.06\n- GPA 3.8\n* 获国家奖学金\n\n## 实习经历\n### 某公司 ｜ 产品实习生 ｜ 2024.07–2024.12\n- **搭建看板**：做了什么\n  续行内容\n1. 第二条\n\n**某某项目** 负责人 2023.03-2023.06\n· 做了一件事\n\n## 技能\n- Python、SQL`);
  ok(T(a.name) === '张三' && T(a.contact[0]) === '产品经理' && /13800001111/.test(T(a.contact[1])) && !a.sections.some(s => T(s.title) === '简介'), '宽容导入：姓名下的电话邮箱、求职意向进抬头，不再变成「简介」板块');
  ok(show(a) === '教育经历:北京大学/法学硕士/2022.09-2025.06/2 | 实习经历:某公司/产品实习生/2024.07–2024.12/2;某某项目/负责人/2023.03-2023.06/1 | 技能:+1', '宽容导入：粗体行、「### 名称 ｜ 职位 ｜ 时间」、没有标记但带时间的行，都能识别成经历 → ' + show(a));
  ok(T(a.sections[1].items[0].bullets[0]) === '搭建看板：做了什么续行内容', '宽容导入：缩进的续行并回上一条');
  const t = C.parseMd(C.MD_TEMPLATE); ok(t.sections.length >= 11 && T(t.sections[0].items[0].role).includes('学位') && T(t.tags).includes('能力标签'), '模板本身能被读回：' + t.sections.length + ' 个板块，含标签');
  { const lc = C.parseMd(MD).sections[0].items[0]; ok(T(lc.location) === '北京' && !lc.bullets.some(b => /location/.test(b)), '「location: 北京」读进地点栏，不会变成一条要点'); const tl = C.parseMd(C.MD_TEMPLATE).sections[0].items[0]; ok(T(tl.location).startsWith('城市') && !tl.bullets.some(b => /location/.test(b)), '模板里的 location: 行也读进地点栏'); }
  const rt = C.parseMd(C.toMd(C.parseMd(MD))); ok(show(rt) === show(C.parseMd(MD)), '自己导出的 Markdown 再导入：结构不变');
  const cn = C.parseMd('## 项目经历\n### 某项目\n职位：负责人\n时间：2024.03–2024.06\n地点：上海\n- 要点'); ok(T(cn.sections[0].items[0].role) === '负责人' && T(cn.sections[0].items[0].date) === '2024.03–2024.06' && T(cn.sections[0].items[0].location) === '上海', '宽容导入：「职位：」「时间：」「地点：」这些中文键也认');
  ok(C.parseAny('# 甲\n## 教育\n### 某校\n- x').sections.length === 1, '只有 # 和 ## 标题、没有 --- 头也按 Markdown 读'); }

/* ---------- 六、默认样式 ---------- */
ok(C.DEFAULT_STYLE.rolepos === 'inline' && C.DEFAULT_STYLE.roleal === 'center' && S.PRESETS.every(p => p.rolepos === 'inline' && p.roleal === 'center'), '默认：职位和名称同一行、居中；全部 ' + S.PRESETS.length + ' 套样式都是');
ok(!S.DIMS.paper, '样式里已经没有纸张大小（英文简历已删除）');

/* ---------- 七、界面 ---------- */
(async () => {
  let html = fs.readFileSync(dir + 'index.html', 'utf8').replace(/<link rel="stylesheet" href="style.css">/, '');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (mm, f) => '<script>' + fs.readFileSync(dir + f, 'utf8').replace(/<\/script/g, '<\\/script') + '</script>');
  const clip = { t: '' };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://braveguyisme.github.io/CV-Me/', beforeParse(w) {
    w.matchMedia = q => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.__cvmeRealClicks = true; Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { clip.t = t; } } }); } });
  const w = dom.window, d = w.document, A = w.App; await sleep(1500);
  const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const btn = txt => [...d.querySelectorAll('#modal-actions button')].find(b => b.textContent.includes(txt));
  const more = (node, txt) => { [...node.querySelectorAll(':scope>.bar button')].find(b => b.textContent === '⋯').click(); [...d.querySelectorAll('#more-menu button')].find(b => b.textContent.includes(txt)).click(); };
  const itemNode = id => $$('#r-sections .item').find(n => n.dataset.id === id);
  A.replaceModel(C.parseMd(MD), '测试'); await sleep(50);
  const css = fs.readFileSync(dir + 'style.css', 'utf8');

  // 工具条悬停不消失：工具条宽度＋透明衬垫 ＝ 它离内容边缘的距离（中间没有空隙）
  { const last = re => { const a = [...css.matchAll(re)]; return a[a.length - 1]; };
    const m = last(/\.bar\{left:-(\d+)px;padding-right:(\d+)px/g), bw = last(/\.bar button\{width:(\d+)px/g); ok(m && bw && +m[1] === +bw[1] + +m[2], '工具条：左偏移 = 按钮宽 + 衬垫宽，和内容之间没有空隙（' + (m ? m[1] : '?') + ' = ' + (bw ? bw[1] : '?') + ' + ' + (m ? m[2] : '?') + '）');
    const m2 = last(/\.item>\.bar\{left:-(\d+)px;padding-right:(\d+)px/g); ok(m2 && +m2[1] === +bw[1] + +m2[2], '经历工具条也一样');
    ok(/\.item:hover,\.sec:hover:not\(:has\(\.item:hover\)\)\{outline:1\.5px dashed/.test(css), '鼠标放上去：整块出现虚线框（板块里的经历被指到时，只框经历）'); }
  const it0 = A.model.sections[1].items[0], n0 = itemNode(it0.id);
  ok([...n0.querySelectorAll(':scope>.bar button')].map(b => b.textContent).join(',') === '↑,↓,复制,⋯,×', '经历工具条：↑ ↓ 复制 ⋯ ×');
  // 复制这一段
  [...n0.querySelectorAll(':scope>.bar button')].find(b => b.textContent === '复制').click(); await sleep(30);
  ok(/^### 星河智能/.test(clip.t) && /- \*\*审查流程产品化\*\*/.test(clip.t), '点「复制」：这一段的 Markdown 进了剪贴板');
  // 粘贴改写后的内容：只有要点 → 只换要点
  more(n0, '粘贴改写后的内容'); $('#rp-text').value = '- **新要点甲**：改写后的内容\n- **新要点乙**：改写后的内容'; btn('替换').click(); await sleep(30);
  ok(A.model.sections[1].items[0].bullets.length === 2 && T(A.model.sections[1].items[0].title) === '星河智能' && /新要点甲/.test(A.model.sections[1].items[0].bullets[0]), '替换：只有要点时，名称、职位、时间不变，要点换成新的');
  // 带标题的整段替换
  more(itemNode(it0.id), '粘贴改写后的内容'); $('#rp-text').value = '### 星河智能（新）\nrole: 产品实习生\ndate: 2026.10–2026.12\n\n- 只剩一条'; btn('替换').click(); await sleep(30);
  { const x = A.model.sections[1].items[0]; ok(T(x.title) === '星河智能（新）' && T(x.role) === '产品实习生' && T(x.date) === '2026.10–2026.12' && x.bullets.length === 1, '替换：带标题时，名称、职位、时间、要点一起换'); }
  // 整个板块替换，批注和隐藏状态按名称保留
  { const sec = A.model.sections[1]; sec.items[0].note = '## 讲述\n\n一段批注'; A.commit();
    const secNode = $$('#r-sections .sec').find(n => n.dataset.id === sec.id); more(secNode, '粘贴改写后的内容（替换整个板块）');
    $('#rp-text').value = '## 实习经历\n\n### 星河智能（新）\nrole: 产品实习生\ndate: 2026.10–2026.12\n\n- 改写后\n\n### 另一家\n- 新增一段'; btn('替换').click(); await sleep(30);
    ok(A.model.sections[1].items.length === 2 && A.model.sections[1].items[0].note.includes('一段批注'), '替换整个板块：同名的经历保留面试批注，新增的照常加入'); }

  // 要点多选删除
  { const sec = A.model.sections[2], it = sec.items[0]; it.bullets = ['甲甲甲甲甲甲', '乙乙乙乙乙乙', '丙丙丙丙丙丙', '丁丁丁丁丁丁']; A.commit(); await sleep(30);
    more(itemNode(it.id), '选择要点'); await sleep(30);
    const ul = itemNode(it.id).querySelector('ul.bul'); ok(ul.classList.contains('selecting') && !!itemNode(it.id).querySelector('.selbar'), '多选：进入选择状态，出现选择条');
    ul.children[0].click(); ul.children[2].click(); await sleep(10);
    ok(/已选 2 \/ 4/.test(itemNode(it.id).querySelector('.sel-n').textContent), '多选：点要点勾选，显示已选条数');
    [...itemNode(it.id).querySelectorAll('.selbar button')].find(b => b.textContent === '删除所选').click(); await sleep(30);
    ok(A.model.sections[2].items[0].bullets.length === 2 && /乙乙/.test(A.model.sections[2].items[0].bullets[0]) && /丁丁/.test(A.model.sections[2].items[0].bullets[1]) && !itemNode(it.id).querySelector('.selbar'), '多选：一次删掉所选的两条，退出选择状态');
    more(itemNode(it.id), '选择要点'); await sleep(30); [...itemNode(it.id).querySelectorAll('.selbar button')].find(b => b.textContent === '全选').click(); [...itemNode(it.id).querySelectorAll('.selbar button')].find(b => b.textContent === '完成').click(); await sleep(30);
    ok(A.model.sections[2].items[0].bullets.length === 2 && !itemNode(it.id).querySelector('.selbar'), '多选：点「完成」只是退出，不会删除'); }

  // 智能粘贴
  { const sec = A.model.sections[2], it = sec.items[0]; it.bullets = ['<b>搭建看板</b>：做了什么，结果', '<b>梳理分层</b>：做了什么，结果', '']; A.commit(); await sleep(30);
    const li = itemNode(it.id).querySelector('ul.bul').children[2];
    const ev = new w.Event('paste', { bubbles: true, cancelable: true }); ev.clipboardData = { getData: t => (t === 'text/plain' ? '* 复盘活动：输出报告，总结问题\n* 整理资料：沉淀文档，方便交接\n' : '') }; li.dispatchEvent(ev); await sleep(30);
    const b = A.model.sections[2].items[0].bullets; ok(b.length === 4 && /<b>复盘活动<\/b>/.test(b[2]) && /<b>整理资料<\/b>/.test(b[3]) && !/\*/.test(b.join('')), '智能粘贴：多行带 * 的内容变成 2 条整齐的要点，并补上和上下文一致的粗体概括：' + b.map(T).join(' / '));
    d.execCommand = (cmd, _, val) => { if (cmd === 'insertText') li2.textContent += val; return true; };      // jsdom 没有 execCommand
    const li2 = itemNode(it.id).querySelector('ul.bul').children[3]; li2.textContent = '已有的内容'; li2.dispatchEvent(new w.Event('input', { bubbles: true }));
    const ev2 = new w.Event('paste', { bubbles: true, cancelable: true }); ev2.clipboardData = { getData: t => (t === 'text/plain' ? '普通的一小段文字' : '') }; li2.dispatchEvent(ev2);
    ok(ev2.defaultPrevented && A.model.sections[2].items[0].bullets.length === 4, '智能粘贴：普通的一小段文字走原来的粘贴，不拆分'); }

  // 一键整理格式
  { const it = A.model.sections[2].items[0]; it.bullets = ['* 做了一件事,结果不错', '3.  又做了  一件事:很好']; A.commit(); await sleep(30);
    d.querySelector('#nav [data-tab=check]').click(); $('#btn-tidy').click(); await sleep(30);
    ok(/将改动约/.test($('#td-sum').textContent), '整理格式：先预览会改多少处：' + $('#td-sum').textContent);
    btn('整理').click(); await sleep(50);
    const b = A.model.sections[2].items[0].bullets.map(T); ok(b[0] === '做了一件事，结果不错' && b[1] === '又做了 一件事：很好', '整理格式：标点、符号、空格一次整理好：' + b.join(' / '));
    $('#btn-undo').click(); await sleep(30); ok(A.model.sections[2].items[0].bullets.map(T)[0].startsWith('* 做了'), '整理格式：可以撤回');
    $('#btn-sec-menu').click(); ok(!!$('#btn-tidy-menu'), '「板块 ▾」菜单里也有「一键整理格式」入口'); }

  // 照片：再点能操作
  { A.model.photo = 'data:image/png;base64,iVBORw0KGgo='; A.applyStyle(); await sleep(20);
    $('#r-photo').click(); await sleep(20);
    ok(!!$('#pm-new') && !!$('#pm-crop') && !!$('#pm-del'), '照片已上传后再点它：出现「更换／重新裁剪／删除」');
    $('#pm-del').click(); await sleep(20); ok(A.model.photo === null && $('#r-photo').classList.contains('empty'), '菜单里点删除：照片没了，回到虚线占位框'); }

  // 导出：无页眉页脚
  { const ps = () => $('#print-style').textContent;
    w.dispatchEvent(new w.Event('beforeprint')); ok(/@page\{size:A4;margin:0\}/.test(ps()) && /padding:\d+(\.\d+)?mm !important/.test(ps()) && /overflow:hidden/.test(ps()), '导出（一页）：@page 边距为 0（页眉页脚印不出来），页边距改由简历自己的内边距提供');
    Object.defineProperty($('#page'), 'offsetHeight', { configurable: true, get: () => 2600 }); w.dispatchEvent(new w.Event('beforeprint'));
    ok(/@page\{size:A4;margin:\d+(\.\d+)?mm\}/.test(ps()) && !/margin:0\}/.test(ps()), '导出（超过一页）：保持原来的页边距，并在核对弹窗里提醒取消勾选「页眉和页脚」');
    $('#ex-pdf').click(); await sleep(30); ok(/页眉和页脚/.test($('#modal-body').textContent), '核对弹窗：超过一页时提醒取消「页眉和页脚」'); btn('取消').click(); delete $('#page').offsetHeight; }

  // 保存：按钮、Ctrl+S
  { const n0 = JSON.parse(w.localStorage.getItem('rs.history') || '[]').length; A.model.name = '保存测试一'; A.commit();
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })); await sleep(20);
    const hl = JSON.parse(w.localStorage.getItem('rs.history')); ok(hl.length >= Math.min(5, n0 + 1) && hl[hl.length - 1].label === '手动保存', 'Ctrl+S ＝ 点「保存」：记一条手动保存');
    ok(/保存/.test($('#toast').textContent), '保存后有提示：' + $('#toast').textContent.slice(0, 30)); }

  // 默认名字
  { const blank = new JSDOM(html.replace(/<script src="[^"]+"><\/script>/g, ''), {}); ok(true, '（占位）'); }
  ok(/name: 雷小GO/.test(fs.readFileSync(dir + 'app.js', 'utf8')) && !/林晓雨|陈一鸣/.test(fs.readFileSync(dir + 'app.js', 'utf8')) && /name: '雷小GO'/.test(fs.readFileSync(dir + 'config.js', 'utf8')), '示例简历和作者名都是「雷小GO」（GO 大写）');
  ok(/<svg class="logo"/.test(html) && /rel="icon"/.test(html), 'logo 和网页图标都在');
  process.exit(fail ? 1 : 0);
})();
