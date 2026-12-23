const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);const A=w.App;
 A.model.sections[0].items[0].role='';A.model.sections[0].items[0].location='';A.commit();
 const items=[...d.querySelectorAll('#r-sections .item')];
 const blank=items.filter(i=>i.querySelector('.l2').classList.contains('blank'));
 ok(blank.length>0,'没写职位／地点的经历，第二行默认收起 '+blank.length+'/'+items.length);
 ok(items.some(i=>!i.querySelector('.l2').classList.contains('blank')),'写了职位的经历仍显示第二行');
 const it=blank[0];const more=(it,txt)=>{[...it.querySelectorAll('.bar button')].find(b=>b.textContent==='⋯').click();[...d.querySelectorAll('#more-menu button')].find(b=>b.textContent.includes(txt)).click();};more(it,'职位');
 ok(!it.querySelector('.l2').classList.contains('blank')||!d.querySelector('.item[data-id="'+it.dataset.id+'"] .l2').classList.contains('blank'),'点「职」展开这一行');
 // 样式：职位位置
 const sel=d.querySelector('#dims select[data-k=rolepos]');ok(!sel,'「职位单独一行」选项已删除');
 const mo=A.migrate({style:{rolepos:'below',font:'kai',title:'thick',head:'block',layout:'side',bullet:'arrow',nw:'light'},sections:[],contact:['','']});ok(mo.style.rolepos==='inline'&&mo.style.font==='song'&&mo.style.title==='accent'&&mo.style.head==='left'&&mo.style.layout==='single'&&mo.style.bullet==='disc'&&mo.style.nw===undefined,'旧样式里已删除的选项迁移为最接近的');
 ok(d.getElementById('page').dataset.rolepos==='inline','应用到页面 '+d.getElementById('page').dataset.rolepos);
 // 旧版照片大小迁移
 const m=A.migrate({style:{ps:100},sections:[],contact:['','']});ok(m.style.ps===80,'旧默认 100 迁移为 80');
 const m2=A.migrate({style:{ps:120},sections:[],contact:['','']});ok(m2.style.ps===120,'自己调过的大小不动');
 // 一页适配按钮
 d.querySelector('#nav [data-tab=style]').click();
 ok(!!d.querySelector('#topbar #btn-fit'),'顶栏有一页适配');
 process.exit(0);})();
