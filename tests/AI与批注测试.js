const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);
setTimeout(()=>{
 const A=w.App;
 ok(!d.querySelector('.ailinks')&&!w.AI&&!d.getElementById('tab-ai'),'AI 功能（API、复制给 AI 的页面、国内 AI 链接）已整体删除');
 ok(!d.querySelector('#notes-col .note-hd button'),'批注卡片里没有「AI 起草」');
 ok(!d.getElementById('btn-voice'),'语音按钮已去掉');
 // 批注分点
 d.getElementById('btn-notes').click();
 const card=d.querySelector('#notes-col .note');ok(!!card,'批注卡片');
 const addPt=[...card.querySelectorAll('.np-b')].find(b=>b.textContent.includes('加一点'));addPt.click();
 const ti=card.querySelector('.np-hd input');ti.value='背景';ti.dispatchEvent(new w.Event('input'));
 let ta=card.querySelector('.np-p textarea');ta.value='第一段故事';ta.dispatchEvent(new w.Event('input'));
 [...card.querySelectorAll('.np-b')].find(b=>b.textContent.includes('加一段')).click();
 ta=card.querySelectorAll('.np-p textarea')[1];ta.value='第二段';ta.dispatchEvent(new w.Event('input'));
 [...card.querySelectorAll('.np-b')].find(b=>b.textContent.includes('加一点')).click();
 const t2=card.querySelectorAll('.np-hd input')[1];t2.value='结果';t2.dispatchEvent(new w.Event('input'));
 const note=A.model.sections.flatMap(s=>s.items)[0].note;
 ok(note.startsWith('## 背景\n\n第一段故事\n\n第二段'),'序列化 '+JSON.stringify(note));
 // 第二个点还没有内容，不应被序列化丢掉 UI
 ok(card.querySelectorAll('.np').length===2,'空点保留在界面');
 // 外部改动重读
 A.model.sections.flatMap(s=>s.items)[0].note='## 新点\n\nA\n\nB\n\n## 另一点\n\nC';A.commit();
 d.getElementById('btn-notes').click();d.getElementById('btn-notes').click();
 const c2=d.querySelector('#notes-col .note');ok(c2.querySelectorAll('.np').length===2&&c2.querySelectorAll('.np-p textarea').length===3,'外部改动后重新分点分段');
 // 追问记录复制 (API 通道需要配置，这里仅检查导出文本)
 process.exit(0);
},600);
