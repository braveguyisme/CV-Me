const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
let opened=null;const cmds=[];
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};w.open=u=>{opened=u;};w.document.execCommand=(c,x,v)=>{cmds.push([c,v]);return true;};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);const A=w.App,C=A.C;
 // 先给第一个经历加一个链接（http 且文字是网址）
 const it=A.model.sections.flatMap(s=>s.items)[0];it.title+=' <a href="http://github.com/x">github.com/x</a> <a href="https://good.com/p">项目地址</a>';A.commit();
 d.querySelectorAll('#page .i-title').forEach(n=>n.setAttribute('contenteditable','true'));   // jsdom 不把 contentEditable 属性同步成特性，这里补上
 // 气泡
 const a=d.querySelector('#r-sections .item a');a.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 ok(!d.getElementById('link-pop').hidden&&d.getElementById('link-pop').textContent.includes('http://github.com/x'),'点链接弹出气泡并显示网址');
 [...d.querySelectorAll('#link-pop button')].find(b=>b.dataset.a==='open').click();ok(opened==='http://github.com/x','气泡「打开」');
 a.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 [...d.querySelectorAll('#link-pop button')].find(b=>b.dataset.a==='rm').click();
 await sleep(900);
 ok(!/github.com\/x<\/a>/.test(A.model.sections.flatMap(s=>s.items)[0].title)&&A.model.sections.flatMap(s=>s.items)[0].title.includes('github.com/x'),'气泡「移除链接」保留文字：'+A.model.sections.flatMap(s=>s.items)[0].title.slice(-70));
 // 粘贴网址
 const f=d.querySelector('#r-sections .item .i-title');
 const ev=new w.Event('paste',{bubbles:true,cancelable:true});ev.clipboardData={getData:()=>'github.com/foo/bar'};f.dispatchEvent(ev);
 ok(cmds.some(c=>c[0]==='insertHTML'&&/href="https:\/\/github.com\/foo\/bar"/.test(c[1])&&c[1].includes('>github.com/foo/bar<')),'空白处粘贴网址→插入以网址简称显示的链接');
 const ev2=new w.Event('paste',{bubbles:true,cancelable:true});ev2.clipboardData={getData:()=>'普通文字'};f.dispatchEvent(ev2);
 ok(cmds.some(c=>c[0]==='insertText'),'普通文字照旧插入');
 ok(!d.getElementById('btn-links-list')&&!d.getElementById('btn-ats'),'链接清单、机筛视角已删除');
 // 帮助
 ok(d.querySelectorAll('details.how').length===5,'每页有「本页怎么用」（导入、样式、检查、版本、设置）'+d.querySelectorAll('details.how').length);
 ok(d.querySelectorAll('.act .qm').length>=6,'按钮旁有 ? '+d.querySelectorAll('.act .qm').length);
 d.querySelector('#btn-check .qm').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 ok(!d.getElementById('help-pop').hidden&&d.getElementById('help-pop').textContent.includes('体检'),'点 ? 弹出说明');
 ok(!!d.querySelector('#btn-fit').title && d.querySelector('#btn-add-section').title.includes('板块'),'顶栏按钮有悬停提示（一页适配现在也在顶栏）');
 // 开关
 const c=d.getElementById('chk-how');c.checked=false;c.dispatchEvent(new w.Event('change'));ok(d.body.classList.contains('no-how'),'可关闭本页怎么用');
 // 说明书
 d.getElementById('btn-manual').click();ok(d.querySelectorAll('.man-row').length>=18,'说明书条目 '+d.querySelectorAll('.man-row').length);
 const q=d.getElementById('man-q');q.value='链接';q.dispatchEvent(new w.Event('input'));
 ok(d.querySelectorAll('.man-row').length>=1&&d.querySelectorAll('.man-row').length<8,'说明书搜索 '+d.querySelectorAll('.man-row').length);
 d.querySelector('.man-row button').click();ok(d.getElementById('modal').hidden,'去试试关闭弹窗');
 process.exit(0);})();
