/* 修改记录：只有「保存」和「每 5 分钟自动保存」；每条写清楚改了哪里；只留最近 5 条。运行方式同其他 jsdom 测试 */
const {JSDOM}=require('jsdom');const fs=require('fs');
const dir=process.env.DIR||(__dirname + '/../');
let html=fs.readFileSync(dir+'index.html','utf8').replace(/<link rel="stylesheet" href="style.css">/,'');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(dir+f,'utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.matchMedia=q=>({matches:false,addEventListener(){},addListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};}});
const w=dom.window,d=w.document;w.addEventListener('error',e=>console.log('ERR',e.message));
const ok=(c,m)=>console.log(c?'PASS':'FAIL',m);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await sleep(500);const A=w.App,C=A.C;
 d.querySelector('#nav [data-tab=files]').click();
 ok(!d.getElementById('btn-new-ver')&&!d.getElementById('ver-chip')&&!d.getElementById('ver-list'),'没有「版本」功能了');
 ok(d.querySelector('#nav [data-tab=files]').textContent.includes('记录'),'导航叫「记录」');
 // 先存一条基准
 d.getElementById('btn-save').click();
 const bullets=()=>A.model.sections.flatMap(s=>s.items)[0].bullets;
 // 改一条要点、加一条要点、改职位
 const it=A.model.sections.flatMap(s=>s.items)[0];
 it.bullets[0]='<b>改了</b>一句话';it.bullets.push('新加一条');it.role='新职位';A.commit(false);await sleep(100);
 let live=d.querySelector('#hist-list li.live');
 ok(live&&/没保存的改动/.test(live.textContent),'「现在」显示有未保存的改动');
 ok(/改了 1 条要点/.test(live.textContent)&&/新增 1 条要点/.test(live.textContent)&&/职位／专业改成「新职位」/.test(live.textContent),'直接写出改了什么：'+live.textContent.slice(0,120));
 ok(!/新增 \d+ 修改 \d+/.test(live.textContent),'不再出现「新增 1 修改 2」这种计数');
 // 改名字也认得出是同一段，而不是「删一段、加一段」
 it.title=it.title+'（改名）';A.commit(false);await sleep(100);
 live=d.querySelector('#hist-list li.live');
 ok(/名称改成/.test(live.textContent)&&!/删除了这段经历/.test(live.textContent),'改经历名称：识别为修改，不是删除＋新增');
 [...live.querySelectorAll('button')].find(b=>b.textContent==='查看详细改动').click();
 ok(/改了/.test(d.getElementById('modal-body').textContent)&&d.querySelectorAll('#modal-body .chg').length>=3,'详细改动：逐条列出改前改后');
 d.getElementById('modal').hidden=true;
 // 样式
 A.model.style.fs=9;A.model.style.preset='';A.commit(false);await sleep(100);
 ok(/样式：.*正文字号/.test(d.querySelector('#hist-list li.live').textContent),'样式改动也写明');
 // 点「现在保存」
 [...d.querySelector('#hist-list li.live').querySelectorAll('button')].find(b=>b.textContent==='现在保存').click();await sleep(50);
 const hl=JSON.parse(w.localStorage.getItem('rs.history'));
 ok(hl[hl.length-1].label==='手动保存'&&hl[hl.length-1].node,'手动保存记一条');
 const li0=d.querySelectorAll('#hist-list li.rec:not(.live)')[0];
 ok(/手动保存/.test(li0.textContent)&&/今天/.test(li0.textContent)&&/和上一条相比/.test(li0.textContent)&&/改了 1 条要点/.test(li0.textContent),'记录里：时间（今天）、手动/自动、和上一条的改动：'+li0.textContent.slice(0,100));
 // 内容没变再保存：不新增记录，但「上次保存」会更新并说明原因
 const n1=JSON.parse(w.localStorage.getItem('rs.history')).length;
 d.getElementById('btn-save').click();await sleep(50);
 ok(JSON.parse(w.localStorage.getItem('rs.history')).length===n1,'没有新改动：不重复记录');
 ok(/没有新改动，所以没有新增记录/.test(d.querySelector('#hist-list li.live').textContent),'「现在」说明上次保存没有新增记录的原因');
 // 不点保存就不会有记录
 { const n0=JSON.parse(w.localStorage.getItem('rs.history')).length; A.model.name='又改一下';A.commit();A.saveNow();await sleep(50); ok(JSON.parse(w.localStorage.getItem('rs.history')).length===n0,'只改不保存：不产生新的修改记录'); }
 // 只留最近 5 条
 for(let i=0;i<9;i++){A.model.name='n'+i;A.commit();d.getElementById('btn-save').click();}
 ok(JSON.parse(w.localStorage.getItem('rs.history')).length===5,'修改记录最多 5 条');
 // 自动保存
 A.model.name='自动保存测试';A.commit();A.checkpoint(false);
 { const h2=JSON.parse(w.localStorage.getItem('rs.history')); ok(h2[h2.length-1].label==='自动保存'&&!h2[h2.length-1].node,'自动保存记一条「自动保存」'); }
 await sleep(50);
 ok(/自动保存/.test(d.querySelector('#hist-list li.rec:not(.live)').textContent),'列表里标明「自动保存」');
 // 恢复
 const rec=[...d.querySelectorAll('#hist-list li.rec:not(.live)')].pop();
 [...rec.querySelectorAll('button')].find(b=>b.textContent==='恢复到这里').click();
 [...d.querySelectorAll('#modal-actions .btn')].find(b=>b.textContent==='恢复').click();await sleep(50);
 ok(A.model.name!=='自动保存测试','恢复到较早的一条');
 // historyDiff 纯函数
 { const a=C.parseMd('---\nname: A\n---\n## 实习经历\n### 某公司\nrole: 实习\n- 一\n- 二\n## 技能\n- x');a.sections.forEach(s=>{s.id=C.uid();s.items.forEach(i=>i.id=C.uid());});
   const b=JSON.parse(JSON.stringify(a));b.sections[0].items[0].title='某公司２';b.sections[0].items[0].bullets.splice(0,1);b.sections.reverse();
   const g=C.historyDiff(a,b);
   ok(g.some(x=>/某公司２/.test(x.where)&&x.parts.some(p=>/删除 1 条要点/.test(p))&&x.parts.some(p=>/名称改成/.test(p)))&&g.some(x=>x.where==='板块顺序'),'historyDiff：按 id 对应、识别改名、删要点、调板块顺序'); }
 process.exit(0);
})();
