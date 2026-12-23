const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=__dirname + '/../';
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);const A=w.App;
 const fams=[...d.querySelectorAll('#gallery .fam')];ok(fams.length===4,'4 个风格大类 '+fams.length);
 ok(fams.every(f=>f.querySelector('.fam-top .pcard')),'每类先显示一套推荐');
 ok(fams[0].querySelector('.fam-info b').textContent==='时间列'&&fams[0].querySelector('.fam-top .pcard').dataset.name==='时间列·绿'&&A.model.style.preset==='时间列·绿'&&A.model.style.accent==='#2f8f6b','第一类是时间列，推荐「时间列·绿」，也是默认样式（绿色，不是蓝色）');
 const numFam=fams.find(f=>f.querySelector('b').textContent==='编号分区');ok(numFam&&numFam.querySelector('.pcard').dataset.name==='编号·酒红','编号分区推荐「编号·酒红」');
 const list=fams[1].querySelector('.fam-list');ok(list.hidden,'更多默认收起');
 fams[1].querySelector('.fam-more').click();
 const f2=[...d.querySelectorAll('#gallery .fam')][1];ok(!f2.querySelector('.fam-list').hidden&&f2.querySelector('.fam-more').textContent.includes('收起'),'点「更多」展开');
 ok(d.querySelectorAll('.pcard').length===14,'展开后共 14 套样式 '+d.querySelectorAll('.pcard').length);
 // 选一套编号样式
 numFam.querySelector('.pcard').click();const pg=d.getElementById('page');
 ok(pg.dataset.num==='zero'&&pg.dataset.layout==='single'&&pg.dataset.rolepos==='inline'&&pg.dataset.sep==='hair','编号·酒红：序号、单栏、职位同行、分隔线');
 ok(A.model.style.fs===9.6&&A.model.style.accent==='#6b1d2a','字号紧凑、酒红主题色');
 [...d.querySelectorAll('.pcard')].find(c=>c.dataset.name==='经典黑体').click();
 ok(pg.dataset.num==='none'&&pg.dataset.rolepos==='inline'&&pg.dataset.sep==='none','换回普通样式后序号、分隔线复位，职位和名称同一行');
 // 当前样式在收起的类里时给提示
 const rest=[...d.querySelectorAll('#gallery .fam')][2].querySelector('.fam-list .pcard');rest.click();
 ok([...d.querySelectorAll('#gallery .fam-info em')].some(e=>e.textContent.includes(rest.dataset.name)),'当前样式不是推荐款时，类头提示「当前用的是…」');
 // how: 不再显示
 d.querySelector('#tab-import details.how .how-off[data-s=all]').click();
 ok(d.body.classList.contains('no-how')&&!d.getElementById('chk-how').checked,'「所有页面都不再显示」生效');
 process.exit(0);})();
