const fs=require('fs'),path=require('path');
const C=require(__dirname + '/../core.js');
const T=C.htmlToText;
function show(label,text,info){const m=C.parseText(text);const r=C.assessParse(text,m,info);
 console.log('\n======',label,'| 评分',r.score,r.level,JSON.stringify(r.stats)); r.issues.forEach(i=>console.log('  !',i.level,i.msg));
 console.log('  NAME',T(m.name),'|',m.contact.map(T).join(' // '));
 m.sections.forEach(s=>{console.log('  ##',T(s.title),s.bullets.length?`(要点${s.bullets.length})`:'');s.items.forEach(i=>console.log('     ###',T(i.title),'|',T(i.role),'|',i.date,'· 要点',i.bullets.length))});}
(async()=>{
 const lib=require('pdfjs-dist/legacy/build/pdf.js');
 for(const f of fs.readdirSync('samples')){const p=path.join('samples',f);
  if(f.endsWith('.pdf')){const pdf=await lib.getDocument({data:new Uint8Array(fs.readFileSync(p)),cMapUrl:'node_modules/pdfjs-dist/cmaps/',cMapPacked:true}).promise;let out=[],info={chars:0,twoCol:false,pages:pdf.numPages};
   for(let i=1;i<=pdf.numPages;i++){const pg=await pdf.getPage(i);const c=await pg.getTextContent();const r=C.pdfItemsToLines(c.items,pg.view[2]-pg.view[0]);out.push(...r.lines);info.chars+=r.info.chars;info.twoCol=info.twoCol||r.info.twoCol;}
   if(process.argv[2]==='raw')console.log(out.join('\n'));show(f,out.join('\n'),info);}
  else if(f.endsWith('.docx')){const m=require('mammoth');const t=C.fixRadicals((await m.extractRawText({path:p})).value);if(process.argv[2]==='raw')console.log(t);show(f,t,{});}
  else show(f,fs.readFileSync(p,'utf8'),{});}
 if(process.argv[3]){const pdf=await lib.getDocument({data:new Uint8Array(fs.readFileSync(process.argv[3]))}).promise;const pg=await pdf.getPage(1);const c=await pg.getTextContent();const r=C.pdfItemsToLines(c.items,pg.view[2]-pg.view[0]);show(path.basename(process.argv[3]),r.lines.join('\n'),r.info);}
})();
