const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);const A=w.App,C=A.C;
 ok(!d.getElementById('mode-seg'),'顶栏没有校招／社招切换');
 ok(!d.querySelector('#nav [data-tab=content]'),'导航没有「内容」页');
 ok(d.querySelector('.fmt #btn-bold')&&d.querySelector('#topbar #btn-sec-menu'),'格式按钮和板块菜单在顶栏');
 ok(d.querySelector('#tab-check #btn-check')&&d.querySelector('#tab-check #btn-notes')&&d.querySelector('#menu-sec #btn-role-skills')&&d.querySelector('#tab-style #btn-bold-lead')&&!d.querySelector('#tab-check #btn-bold-lead'),'体检／机筛／批注在检查页；整理技能在板块菜单；概括加粗在样式页');
 ok(d.querySelector('#topbar #btn-fit')&&!d.querySelector('#tab-style #btn-fit')&&!d.querySelector('#tab-check #btn-fit'),'一页适配只在顶栏');
 // 板块菜单
 d.getElementById('btn-sec-menu').click();ok(d.getElementById('menu-sec').classList.contains('open'),'板块菜单可打开');
 d.getElementById('btn-order').click();ok(!d.getElementById('modal').hidden&&d.getElementById('modal-body').textContent.includes('教育在前'),'板块顺序对话框（不再叫校招社招）');
 d.getElementById('modal').hidden=true;
 // 推断
 ok(C.modeOf(A.model)==='campus','示例（只有实习）推断为在校');
 const m=A.model;m.sections.push(Object.assign(C.newSection('工作经历'),{items:[C.newItem()]}));A.commit();ok(A.model.mode==='social','有工作经历就按有经验处理');
 // 页数提示：2页也按1页提醒
 const rows=C.checkResume(A.model,2);ok(rows.some(r=>/建议控制在 1 页/.test(r.msg)),'2 页被提醒（不再允许社招 2 页）');
 ok(!JSON.stringify(rows).includes('社招')&&!JSON.stringify(rows).includes('校招'),'体检文案里没有校招／社招字样');
 // 空白简历选起点
 d.getElementById('btn-blank').click();ok(d.getElementById('modal-body').textContent.includes('选一个起点'),'空白简历选起点');
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent.includes('在校生')).click();
 ok(A.model.sections.map(s=>C.htmlToText(s.title)).includes('实习经历')&&!A.model.sections.some(s=>/工作/.test(C.htmlToText(s.title))),'在校模板用「实习经历」');
 d.getElementById('btn-blank').click();[...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent.includes('有工作经验')).click();
 ok(A.model.sections.some(s=>C.htmlToText(s.title)==='工作经历'),'有经验模板用「工作经历」');
 process.exit(0);})();
