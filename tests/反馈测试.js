const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
let sent=null,fail=false,copied=null;
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://braveguyisme.github.io/CV-Me/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};w.fetch=async(u,o)=>{if(fail)throw new Error('net');sent={u,o};return{ok:true};};Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async t=>{copied=t;}}});}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);
 ok(!!d.getElementById('btn-feedback')&&!!d.getElementById('btn-feedback2'),'顶栏和设置页都有反馈入口');
 ok(d.querySelector('form[name=feedback][data-netlify]'),'页面里有 Netlify 表单声明');
 d.getElementById('btn-feedback').click();
 d.querySelectorAll('#fb-types button')[1].click();
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='提交').click();ok(d.getElementById('toast').textContent.includes('先写点'),'空内容不能提交');
 d.getElementById('fb-msg').value='导入 PDF 后板块分错了';d.getElementById('fb-contact').value='wx123';
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='提交').click();await sleep(100);
 const q=new URLSearchParams(sent.o.body);
 ok(q.get('form-name')==='feedback'&&q.get('type')==='功能建议'&&q.get('message').includes('板块分错')&&q.get('contact')==='wx123','提交了类型、内容、联系方式');
 ok(q.get('env').includes('屏幕')&&!q.get('env').includes('林晓雨'),'附带环境信息且不含简历内容');
 ok(d.getElementById('modal').hidden&&d.getElementById('toast').textContent.includes('谢谢'),'成功提示');
 // 不附带环境
 d.getElementById('btn-feedback2').click();d.getElementById('fb-msg').value='x';d.getElementById('fb-env').checked=false;
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='提交').click();await sleep(100);
 ok(new URLSearchParams(sent.o.body).get('env')==='','取消勾选则不附带环境');
 // 失败兜底
 fail=true;d.getElementById('btn-feedback').click();d.getElementById('fb-msg').value='网络不好时也能反馈';
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='提交').click();await sleep(150);
 ok(d.getElementById('fb-plain')&&d.getElementById('fb-plain').value.includes('网络不好')&&copied&&copied.includes('网络不好'),'提交失败时复制内容并给出可发送的文字');
 process.exit(0);})();
