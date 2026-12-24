const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
let copied=null;
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://braveguyisme.github.io/CV-Me/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.URL.createObjectURL=()=>'blob:x';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async t=>{copied=t;}}});}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);
 ok(d.getElementById('btn-donate').hidden,'没放赞赏码图片时不显示赞赏入口');
 ok(!!d.getElementById('ex-share')&&!!d.getElementById('btn-share'),'导出菜单和设置页都有「转发给朋友」');
 d.getElementById('btn-share').click();
 ok(!d.getElementById('modal').hidden&&d.getElementById('sh-text').value.includes('braveguyisme.github.io/CV-Me')&&d.getElementById('sh-text').value.includes('只保存在你自己的浏览器'),'转发弹窗含介绍和网址');
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent.includes('复制')).click();await sleep(50);
 ok(copied&&copied.includes('https://braveguyisme.github.io/CV-Me/'),'复制了介绍和网址');
 d.getElementById('modal').hidden=true;
 // 导出后提示（用 txt 导出，避免打印）
 d.getElementById('ex-txt').click();await sleep(2700);
 ok(!d.getElementById('nudge').hidden&&d.getElementById('nudge').textContent.includes('转发给需要的朋友'),'导出后出现转发小提示');
 ok(!d.querySelector('#nudge [data-a=donate]'),'没放赞赏码时提示里没有赞赏按钮');
 d.querySelector('#nudge [data-a=never]').click();
 ok(d.getElementById('nudge').hidden&&JSON.parse(w.localStorage.getItem('rs.ui')).nudgeOff===true,'「不再提示」生效并记住');
 d.getElementById('ex-txt').click();await sleep(2700);ok(d.getElementById('nudge').hidden,'之后不再弹');
 ok(d.getElementById('chk-nudge').checked===false,'设置里开关同步');
 // 赞赏码：模拟图片加载成功
 const c=w.document.getElementById('btn-donate');
 ok(c.hidden,'赞赏按钮仍隐藏');
 process.exit(0);})();
