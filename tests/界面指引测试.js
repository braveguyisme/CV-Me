const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const mk=(pre)=>new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};if(pre)pre(w);}});
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);
(async()=>{
 let dom=mk();let w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
 await new Promise(r=>setTimeout(r,500));
 ok(!d.getElementById('guide').hidden,'首次打开显示指引');
 ok(d.getElementById('tab-home').classList.contains('active'),'指引1 停在起始页（不自动打开任何功能页）');
 d.getElementById('g-next').click();ok(d.getElementById('tab-check').classList.contains('active'),'指引2 切到检查页');
 d.getElementById('g-next').click();ok(d.getElementById('tab-style').classList.contains('active'),'指引3 切到样式页');
 d.getElementById('g-next').click();ok(d.getElementById('guide').hidden,'完成后关闭');
 ok(JSON.parse(w.localStorage.getItem('rs.ui')).guideDone===true,'记住已完成');
 // 隐藏功能
 const cb=[...d.querySelectorAll('#feat-list input')].find(i=>i.parentNode.textContent.includes('体检'));cb.checked=false;cb.dispatchEvent(new w.Event('change'));
 ok(d.getElementById('btn-check').style.display==='none','隐藏体检按钮');
 const nb=[...d.querySelectorAll('#feat-list input')].find(i=>i.parentNode.textContent.includes('记录页'));nb.checked=false;nb.dispatchEvent(new w.Event('change'));
 ok(d.querySelector('#nav [data-tab=files]').style.display==='none','隐藏记录页导航');
 d.querySelector('#nav [data-tab=style]').click();
 ok(d.querySelectorAll('#gallery .fam').length===4,'样式库按 4 个风格分类');
 // 记住：用同一个 localStorage 数据重开
 const saved={};for(let i=0;i<w.localStorage.length;i++){const k=w.localStorage.key(i);saved[k]=w.localStorage.getItem(k);}
 await new Promise(r=>setTimeout(r,600));
 const d2=mk(w2=>{for(const k in saved)w2.localStorage.setItem(k,saved[k]);});
 await new Promise(r=>setTimeout(r,500));
 const D=d2.window.document;
 ok(D.getElementById('guide').hidden,'重开不再显示指引');
 ok(D.getElementById('tab-home').classList.contains('active')&&!D.querySelector('#nav button.active'),'重开：停在起始页，不自动打开上次的功能页');
 ok(D.getElementById('btn-check').style.display==='none','重开仍隐藏体检');
 ok(D.getElementById('r-sections').children.length>0,'简历内容仍在');
 process.exit(0);
})();
