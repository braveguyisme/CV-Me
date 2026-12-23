#!/bin/bash
# 重新生成单文件版、deploy 文件夹和 deploy.zip（在本文件夹里运行）
cd "$(dirname "$0")"
node -e 'const fs=require("fs");let h=fs.readFileSync("index.html","utf8");h=h.replace(/<link rel="stylesheet" href="style.css">/,()=>"<style>\n"+fs.readFileSync("style.css","utf8")+"</style>");h=h.replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>"<script>\n"+fs.readFileSync(f,"utf8").replace(/<\/script/g,"<\\/script")+"</script>");if(fs.existsSync("donate.png"))h=h.replace(/const DONATE_SRC = \x27donate\.png\x27/,()=>"const DONATE_SRC = \x27data:image/png;base64,"+fs.readFileSync("donate.png").toString("base64")+"\x27");fs.writeFileSync("CV-Me-单文件版.html",h);'
if [ -f donate.png ]; then cp donate.png deploy/; else rm -f deploy/donate.png; fi
for f in index.html config.js landing.js style.css core.js styles.js docx.js app.js extras.js coach.js ui.js mobile.js; do cp $f deploy/; done
rm -f deploy.zip
(cd deploy && python3 -c "
import zipfile,os
z=zipfile.ZipFile('../deploy.zip','w',zipfile.ZIP_DEFLATED)
for f in sorted(os.listdir('.')): z.write(f)
z.close()")
ls deploy
