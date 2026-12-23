const C=require(__dirname + '/../core.js');const T=C.htmlToText;
const tests={
'日期多样':`陈七\n13900001111\n\n工作经历\n某公司 | 产品经理 | 2020年9月至2021年6月\n(1) 做了A事，提升30%\n（2）做了B事\n某公司二 | 运营 | 09/2018 - 08/2020\n① 做了C事\n\n教育经历\n某大学 本科\n2014-2018\n`,
'时间在前':`王五\n\n工作经历\n2020.01 - 2022.12\n某某科技有限公司 后端工程师\n负责订单系统开发与维护。\n2018.07 - 2019.12\n另一家公司 实习生\n参与测试。\n`,
'全中文无空格标题':`赵一\n自我评价\n热爱学习。\n工作经验\n甲公司 经理 2019.01-2021.01\n负责团队管理\n`,
'乱码':`李��\n     文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字文字\n`,
'一坨无结构':'我叫小明，毕业于某大学，做过三年销售，擅长沟通，业绩很好。'.repeat(20),
};
for(const [k,t] of Object.entries(tests)){const m=C.parseText(t);const r=C.assessParse(t,m,{});console.log('\n==',k,r.score,r.level,JSON.stringify(r.stats));r.issues.forEach(i=>console.log('  !',i.msg));m.sections.forEach(s=>{console.log('  ##',T(s.title),'要点',s.bullets.length);s.items.forEach(i=>console.log('    ###',T(i.title),'|',T(i.role),'|',i.date,'要点',i.bullets.length,i.bullets.map(T).join(' / ')))});}
