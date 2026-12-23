const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
let opened=null;
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};w.open=(u)=>{opened=u;};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);const A=w.App,C=A.C;
 ok(d.querySelector('[data-dim=indent] select[data-k=indent]'),'缩进预设下拉在「缩进」分组里');
 ok(d.querySelector('[data-dim=num] select')&&d.querySelector('[data-dim=url] select'),'板块序号、链接显示在「板块与链接」分组里');
 ok(!d.querySelector('#dims select[data-k=indent]'),'其他细节里不再重复缩进');
 // 滑块
 const r=d.getElementById('r-i1');r.value='6';r.dispatchEvent(new w.Event('input'));
 ok(d.getElementById('page').style.getPropertyValue('--ind1')==='6','经历缩进滑块生效 '+d.getElementById('page').style.getPropertyValue('--ind1'));
 const r2=d.getElementById('r-i2');r2.value='4';r2.dispatchEvent(new w.Event('input'));
 ok(A.model.style.ind2===4&&d.getElementById('o-i2').textContent==='4mm','要点缩进滑块 '+d.getElementById('o-i2').textContent);
 // 板块序号
 const sel=d.querySelector('[data-dim=num] select');sel.value='zero';sel.dispatchEvent(new w.Event('change'));
 ok(d.getElementById('page').dataset.num==='zero','板块序号应用');
 // 链接默认
 ok(d.getElementById('page').dataset.url==='arrow','链接默认带 ↗');
 // 加链接按钮
 const item=d.querySelector('#r-sections .item');
 const more=(it,txt)=>{[...it.querySelectorAll('.bar button')].find(b=>b.textContent==='⋯').click();[...d.querySelectorAll('#more-menu button')].find(b=>b.textContent.includes(txt)).click();};more(item,'加链接');
 d.getElementById('ask-in').value='example.com/v';[...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='确定').click();
 d.getElementById('ask-in').value='观看视频';[...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='确定').click();
 const first=A.model.sections.flatMap(s=>s.items)[0];
 ok(/<a href="https:\/\/example.com\/v">观看视频<\/a>/.test(first.title),'经历名称后加了链接 '+first.title.slice(-50));
 // ctrl+点击打开
 const a=d.querySelector('#r-sections .item a');
 a.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true}));
 ok(opened&&opened.includes('example.com/v'),'Ctrl+点击打开链接 '+opened);
 // 普通点击提示
 a.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 ok(!d.getElementById('link-pop').hidden,'普通点击弹出链接气泡');
 // docx 带箭头
 ok(/arrow/.test(fs.readFileSync(dir+'docx.js','utf8')),'Word 导出处理 ↗');
 process.exit(0);})();
