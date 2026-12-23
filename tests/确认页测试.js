const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
setTimeout(()=>{
 const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);
 const A=w.App,C=A.C;
 const text=fs.readFileSync(__dirname + '/samples/D-纯文本.txt','utf8');
 A.openImportReview(text,C.parseText(text),'D.txt',{},'规则识别');
 ok(!d.getElementById('modal').hidden,'确认页弹出');
 ok(d.querySelector('.imp-verdict.ok'),'评分提示');
 const rows=d.querySelectorAll('#imp-out .imp-b');ok(rows.length>=4,'要点行 '+rows.length);
 // 改姓名
 const nm=d.querySelector('.imp-name');nm.value='张三丰';nm.dispatchEvent(new w.Event('input'));
 // 降为要点：第一个经历
 const before=d.querySelectorAll('#imp-out .imp-it').length;
 [...d.querySelectorAll('#imp-out .imp-btn')].find(b=>b.textContent==='降为要点').click();
 ok(d.querySelectorAll('#imp-out .imp-it').length===before-1,'降为要点后经历 -1');
 // 升为经历
 [...d.querySelectorAll('#imp-out .imp-btn')].find(b=>b.textContent==='升为经历').click();
 ok(d.querySelectorAll('#imp-out .imp-it').length===before,'升为经历后经历数恢复');
 // 导入
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='导入').click();
 ok(d.getElementById('modal').hidden,'导入后关闭');
 ok(A.model.name.includes('张三丰'),'姓名改动生效 '+A.model.name);
 // 交给别的 AI：复制提示词 → 粘贴回复（Markdown，也兼容带 ``` 的 JSON）
 A.openImportReview(text,C.parseText(text),'D.txt',{},'规则识别');
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent.startsWith('交给别的 AI')).click();
 ok(!d.getElementById('modal').hidden&&d.getElementById('imp-reply'),'AI 粘贴页');
 d.getElementById('imp-reply').value='```markdown\n---\nname: AI姓名\ncontact: 某地 ｜ a@b.com\n---\n\n## 教育背景\n\n### 某大学\nrole: 本科\ndate: 2015.09–2019.06\n\n- x\n```';
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='导入回复').click();
 ok(d.querySelector('.imp-name')&&d.querySelector('.imp-name').value==='AI姓名','AI 回复（Markdown，带代码块标记）进入确认页');
 process.exit(0);
},700);
