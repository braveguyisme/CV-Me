from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
import docx
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
CJK='STSong-Light'
W,H=A4
def wrap(c,text,x,y,width,font,size,lead):
    line='';
    for ch in text:
        if c.stringWidth(line+ch,font,size)>width: c.drawString(x,y,line); y-=lead; line=ch
        else: line+=ch
    if line: c.drawString(x,y,line); y-=lead
    return y
# A 双栏
c=canvas.Canvas('samples/A-双栏.pdf',pagesize=A4)
c.setFont(CJK,22);c.drawString(40,H-50,'王小明')
c.setFont(CJK,10);c.drawString(40,H-68,'产品经理 ｜ 5 年经验')
# left sidebar x 40..180
y=H-110
for title,lines in [('联系方式',['电话：138-0000-1111','邮箱：xm@example.com','城市：上海市浦东新区']),('技能',['数据分析、SQL、Axure','用户研究、A/B 实验','项目管理与跨部门协作']),('教育背景',['复旦大学 管理学院','工商管理｜本科','2014.09–2018.06'])]:
    c.setFont(CJK,12);c.drawString(40,y,title);y-=18
    c.setFont(CJK,9.5)
    for l in lines: c.drawString(40,y,l);y-=14
    y-=10
# right main x 220..555
y=H-110
for title,items in [('工作经历',[('某互联网公司｜高级产品经理','2021.03–至今',['负责会员体系从 0 到 1 搭建，付费转化率提升 35%，年新增收入约 2000 万元；','牵头 12 人跨部门团队，推动三次大版本迭代，按期上线率 100%。']),('某科技公司｜产品经理','2018.07–2021.02',['负责用户增长漏斗优化，次日留存提升 8 个百分点；','搭建数据看板，减少人工取数需求约 60%，提升团队决策效率。'])]),('项目经历',[('智能客服平台','2020.05–2020.12',['主导需求设计与上线，覆盖 80% 常见咨询，人工客服量下降 30%。'])])]:
    c.setFont(CJK,13);c.drawString(220,y,title);y-=20
    for t,d,bs in items:
        c.setFont(CJK,10.5);c.drawString(220,y,t);c.setFont(CJK,10);c.drawRightString(555,y,d);y-=15
        c.setFont(CJK,10)
        for b in bs: y=wrap(c,'• '+b,222,y,330,CJK,10,14)
        y-=6
c.save()
# B 英文
c=canvas.Canvas('samples/B-英文.pdf',pagesize=A4)
c.setFont('Times-Bold',20);c.drawCentredString(W/2,H-50,'Jane Smith')
c.setFont('Times-Roman',10);c.drawCentredString(W/2,H-66,'jane.smith@email.com | +1 415-555-0100 | San Francisco, CA')
y=H-100
def sec(t):
    global y
    c.setFont('Times-Bold',12);c.drawString(40,y,t);c.line(40,y-3,W-40,y-3);y-=18
def job(t,d,bs):
    global y
    c.setFont('Times-Bold',10.5);c.drawString(40,y,t);c.setFont('Times-Roman',10);c.drawRightString(W-40,y,d);y-=14
    for b in bs:
        c.setFont('Times-Roman',10);c.drawString(46,y,'•  '+b[:100]);y-=13
        if len(b)>100: c.drawString(58,y,b[100:]);y-=13
    y-=6
sec('EXPERIENCE')
job('Acme Corp, Senior Software Engineer','Jan 2020 – Present',['Led migration of monolith to microservices, reducing deploy time by 70% across 12 teams.','Mentored 5 engineers and introduced code review guidelines adopted company-wide.'])
job('Beta Inc, Software Engineer','Jun 2016 – Dec 2019',['Built real-time analytics pipeline processing 2M events per day using Kafka and Spark.'])
sec('EDUCATION')
job('Stanford University, M.S. Computer Science','2014 – 2016',[])
sec('SKILLS')
c.setFont('Times-Roman',10);c.drawString(46,y,'Languages: Python, Go, Java, SQL');y-=13
c.save()
# D 纯文本
open('samples/D-纯文本.txt','w').write('''张三
电话 13800001111  邮箱 zs@example.com

我的优势
5 年后端开发经验，熟悉高并发系统设计，善于推动技术方案落地。

实战经历
某电商平台 后端开发工程师  2020/03 - 至今
1. 负责订单系统重构，QPS 提升 3 倍，故障率下降 60%。
2. 设计分库分表方案，支撑日均 500 万订单。
某软件公司 开发工程师  2017年7月-2020年2月
1. 参与支付网关开发，对接 6 家银行。

学习背景
上海交通大学 计算机科学与技术 本科 2013.09-2017.06

证书与特长
CET-6、软考中级
''')
# C docx with headings
d=docx.Document()
d.add_heading('李四',0);d.add_paragraph('lisi@example.com | 北京')
d.add_heading('教育经历',1);d.add_paragraph('北京大学 | 法学硕士 | 2019.09-2022.06')
d.add_heading('工作经历',1);d.add_paragraph('某律师事务所 | 律师 | 2022.07-至今')
for b in ['独立办理民商事案件 30 余件，标的额累计超过 5 亿元。','起草各类法律文书 200 余份。']: d.add_paragraph(b,style='List Bullet')
d.save('samples/C-docx.docx')
# F 表格式 docx
d=docx.Document();d.add_heading('赵六',0)
t=d.add_table(rows=3,cols=2)
t.cell(0,0).text='工作经历';t.cell(0,1).text=''
t.cell(1,0).text='某公司 运营经理';t.cell(1,1).text='2019.03 - 2023.01'
t.cell(2,0).text='负责社群运营，月活提升 40%。';t.cell(2,1).text=''
d.save('samples/F-表格docx.docx')
