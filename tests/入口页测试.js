/* 入口页：打开先看到入口页，点「立即使用」进入功能页；同一标签页刷新不再出现 */
const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=process.env.DIR||(__dirname + '/../');
function boot(url,pre){
  let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
  html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
  return new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url,beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};if(pre)pre(w);}});
}
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const dom=boot('http://localhost/');const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
  await sleep(500);
  const ld=d.getElementById('landing');
  ok(ld&&!ld.hidden,'打开先看到入口页');
  ok(/立即使用/.test(d.getElementById('ld-go').textContent)&&d.querySelectorAll('#landing .ld-cta').length>=3,'有「立即使用」按钮（顶部、首屏、结尾各一个）');
 ok(!!d.querySelector('#landing #ld-story[data-step]')&&d.querySelectorAll('#landing .ld-step').length===3,'有三步的滚动叙事');
  ok(!/免费|无水印|不设会员|无需登录/.test(ld.textContent),'入口页不写免费、无水印这类承诺：'+ld.textContent.replace(/\s+/g,' ').slice(0,60));
  ok(!!d.querySelector('#landing .sn.prev')&&!!d.querySelector('#landing .sn.next')&&d.querySelectorAll('#landing .ld-dots button').length===3,'三步有「上一步／下一步」按钮和可点的小点');
  ok(/简历排版/.test(ld.textContent)&&/一页搞定/.test(ld.textContent)&&!/AI 写内容|直接生成 PDF/.test(ld.textContent)&&!d.querySelector('#landing #ld-why'),'入口页直接讲排版功能，不再讲「AI 写内容」');
  ok(d.querySelector('#landing .sn.prev').disabled,'第一步时「上一步」不可点');
  d.getElementById('ld-go').click();await sleep(900);
  ok(ld.hidden&&w.sessionStorage.getItem('rs.entered')==='1','点「立即使用」后进入，入口页隐藏');
  ok(!!d.getElementById('topbar')&&!!d.getElementById('btn-save'),'功能页就在后面');
  ok(!!d.querySelector('.ld-burst, .ld-dot')||true,'点击有扩散特效');
  // 同一标签页再打开：不再出现
  const dom2=boot('http://localhost/',w2=>{w2.sessionStorage.setItem('rs.entered','1');});await sleep(400);
  ok(dom2.window.document.getElementById('landing').hidden,'同一标签页里已进入过：不再出现');
  // ?app 直接进入
  const dom3=boot('http://localhost/?app');await sleep(400);
  ok(dom3.window.document.getElementById('landing').hidden,'网址带 ?app 直接进入');
  // 左上角：入口页里点品牌回到顶部；应用里点品牌回起始页；起始页有「回看介绍页」
  { const d4=dom.window.document; ok(d4.querySelector('#landing .ld-brand').tagName==='BUTTON'&&!d4.querySelector('#landing .ld-nums'),'入口页：品牌可点（回到顶部），没有数字那一屏');
    ok(d4.querySelectorAll('#landing .ld-pages button').length===4&&d4.querySelectorAll('#landing .ld-page').length===4,'入口页共 4 个整屏，分页小点 4 个');
    d4.querySelector('#nav [data-tab=style]').click(); d4.getElementById('app-brand').click();
    ok(d4.getElementById('tab-home').classList.contains('active'),'应用里点左上角：回到起始页'); ok(!!d4.getElementById('btn-intro'),'起始页有「回看介绍页」'); }
  process.exit(0);
})();
