/* 用「编号侧栏」样式导出、且没关浏览器页眉页脚的 PDF 的文字块布局，检查导入识别。纯函数，node 直接跑：node 本文件 */
const C = require(__dirname + '/../core.js');
const ok = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const W = 595, LX = 45, CX = 116;                       // 页宽；最左窄栏起点；正文起点
const it = (s, x, y, h = 10, w) => ({ str: s, transform: [1, 0, 0, 1, x, y], width: w != null ? w : s.length * h * (/[一-龥]/.test(s[0]) ? 1 : 0.55), height: h });
function build(withHF) {
  const I = [];
  if (withHF) I.push(it('2026/11/26 10:50', LX, 820, 8), it('林小满-简历', 290, 820, 8));
  I.push(it('林小满', LX, 780, 24), it('+86 138-0000-0000 | linxiaoman@example.com', LX, 758, 9.5));
  const sec = (y, num, title, rows) => { I.push(it(num, LX, y, 10)); rows.forEach((r, k) => { r.forEach(([s, x, h, w]) => I.push(it(s, x, y - k * 14, h || 10, w))); }); I.push(it(title, LX, y - 14, 11)); };
  // 教育：第一行是「01 | 北京大学 ｜ 法学硕士 … 日期」，第二行是「教育背景 | 要点」
  sec(730, '01', '教育背景', [[['北京大学', CX, 10, 40], ['｜', 160, 10, 10], ['法学硕士', 175, 10, 80], ['2026.09–至今', 470, 10, 70]], [['– 修读平台监管与合规等课程；法学院法律硕士联合会职业发展部成员。', CX, 10, 420]]]);
  I.push(it('华东财经大学（211）', CX, 702, 10, 120), it('｜', 245, 702), it('法学本科', 258, 702, 10, 40), it('2018.09–2022.06', 462, 702, 10, 78), it('– 211 高校；某省高级人民法院民二庭实习。', CX, 688, 10, 300));
  sec(660, '02', '实习经历', [[['星河智能', CX, 10, 40], ['｜', 160, 10, 10], ['AI 产品实习生', 175, 10, 70], ['2026.10–2026.11', 462, 10, 78]], [['– 审查流程产品化：围绕立项审查、分类审查等法律业务流程，梳理任务环节与审查要求。', CX, 10, 420]]]);
  I.push(it('– RAG 流程设计：参与法律垂直场景 RAG 流程设计。', CX, 632, 10, 330));
  if (withHF) I.push(it('https://braveguyisme.github.io/CV-Me', LX, 20, 8), it('1/1', 540, 20, 8));
  return I;
}
for (const hf of [false, true]) {
  const r = C.pdfItemsToLines(build(hf), W), text = r.lines.join('\n'), m = C.parseText(text);
  const T = C.htmlToText, tag = hf ? '（带浏览器页眉页脚）' : '';
  ok(m.sections.map(s => T(s.title)).join(',') === '教育背景,实习经历', '识别出 2 个板块：' + m.sections.map(s => T(s.title)).join(',') + tag);
  ok(m.sections[0].items.length === 2 && T(m.sections[0].items[0].title) === '北京大学' && T(m.sections[0].items[0].role) === '法学硕士' && T(m.sections[0].items[0].date).includes('2026.09'), '教育：名称、职位、日期各归各位' + tag);
  ok(m.sections[0].items[0].bullets.length === 1 && m.sections[1].items[0].bullets.length === 2 && T(m.sections[1].items[0].title) === '星河智能', '要点归到对应经历下' + tag);
  ok(!/01|02|10:50|github|1\/1/.test(text.replace(/2026\.10|2018|2022|2026/g, '')), '序号、页眉页脚都没混进内容' + tag);
  ok(T(m.name) === '林小满', '姓名正确' + tag);
}
// 普通单栏简历不受影响：标题独占一行，没有窄栏
{ const I = [it('张三', LX, 780, 24), it('教育背景', LX, 740, 12), it('示例大学', LX, 720, 10, 40), it('2018.09–2022.06', 470, 720, 10, 70), it('– 专业前 5%', LX, 706, 10, 60), it('工作经历', LX, 680, 12), it('某公司', LX, 660, 10, 30), it('2022.07–至今', 470, 660, 10, 60), it('– 负责增长', LX, 646, 10, 50)];
  const r = C.pdfItemsToLines(I, W); ok(!r.info.sideTitles && C.parseText(r.lines.join('\n')).sections.length === 2, '普通单栏简历不受影响'); }

/* 名称后面带职位／简介：三种写法都认；认不准的不乱拆 */
{ const r = C.splitNameRole;
  ok(JSON.stringify(r('律师案件协作看板 ｜ 业务流程产品实践')) === '["律师案件协作看板","业务流程产品实践"]', '认「｜」');
  ok(JSON.stringify(r('法律业务 AI 工作流    AI 应用实践')) === '["法律业务 AI 工作流","AI 应用实践"]', '认大空隙');
  ok(JSON.stringify(r('简历设计网站 CV ME（https://braveguyisme.github.io/CV-Me/） 产品项目')) === '["简历设计网站 CV ME（https://braveguyisme.github.io/CV-Me/）","产品项目"]', '认「名称（网址） 简介」');
  ok(r('某某案') === null && r('清华大学 计算机系') === null && r('Acme Corp, Senior Software Engineer') === null && r('示例大学 <a href="x">项目地址</a>') === null && r('简历网站 <a href="x">观看视频</a>') === null, '认不准的不乱拆（名称后只跟一个链接，不当成简介）');
  ok(JSON.stringify(r('<a href="x">CV ME</a> 产品项目')) === '["<a href=\\"x\\">CV ME</a>","产品项目"]', '名称本身是链接、后面跟简介：照样拆');
  const m = C.parseText('项目经历\n简历设计网站 CV ME（https://braveguyisme.github.io/CV-Me/） 产品项目\n- 产品定义：从编辑扩展到流程。');
  ok(C.htmlToText(m.sections[0].items[0].role) === '产品项目', '导入纯文本时自动拆进职位栏'); }

/* 折行：版心右边有个异常靠右的块时，折行也要能合并；要点开头的概括词自动加粗 */
{ const I = [it('张三', LX, 780, 24), it('工作经历', LX, 750, 12),
    it('某公司', LX, 730, 10, 30), it('2022.07–至今', 470, 730, 10, 70)];
  const wrapLine = (s, y) => it(s, LX, y, 10, 480);       // 一整行写满版心（宽 480pt，右端都在 525）
  I.push(wrapLine('– 审查流程产品化：围绕立项审查、分类审查等法律业务流程，梳理任务环节与审查要求，将专业工作转', 716), it('化为可用于流程方案。', LX, 702, 10, 110));
  I.push(wrapLine('– RAG 流程设计：参与法律垂直场景流程设计，围绕业务问题、相关材料与审查结果，梳理资料进入、检索增强和', 688), it('结果生成等环节的衔接。', LX, 674, 10, 110));
  I.push(wrapLine('– 产品能力：需求梳理、业务流程拆解、产品方案设计、用户反馈收集、流程配置、测试迭代、AI 效果评测问题归', 660), it('因', LX, 646, 10, 10));
  I.push(it('– AI 与工具：RAG、Agent', LX, 632, 10, 150));
  I.push(wrapLine('– 评测反馈与迭代：将评测中发现的问题回到流程设计中分析，支持明确后续优化方向，形成从业务流程梳理的', 618), it('工作闭环。', LX, 604, 10, 50));
  I.push(it('页脚某个异常靠右的块', 300, 40, 8, 420));                          // 右端到 720，超出版心
  const r = C.pdfItemsToLines(I, W), m = C.parseText(r.lines.join('\n')), T = C.htmlToText, b = m.sections[0].items[0].bullets;
  ok(b.length === 6 && T(b[5]).startsWith('页脚'), '折行的续行并回上一条要点，没有拆成新要点：5 条要点 + 1 块杂散文字（实际 ' + b.length + ' 条：' + b.map(x => T(x).slice(0, 8)).join(' / ') + '）');
  ok(m.sections[0].items.length === 1, '「因」没有被当成新经历');
  ok(/<b>审查流程产品化<\/b>：/.test(b[0]) && /<b>产品能力<\/b>/.test(b[2]) && /<b>AI 与工具<\/b>/.test(b[3]), '导入后要点开头的概括词自动加粗'); }
