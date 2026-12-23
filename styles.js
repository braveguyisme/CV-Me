/* styles.js —— 样式维度与预设。
 * 一套样式 = 字体 × 板块标题 × 抬头 × 版式 × 日期位置 × 缩进 × 主题色 × 项目符号。
 * 想加新预设：在 PRESETS 里加一行即可；想加新维度的选项：这里加一项 + style.css 里加对应规则。 */
(function (root) {
  const DIMS = {
    font: ['字体', [['hei', '黑体'], ['song', '宋体'], ['siyuan', '思源宋体'], ['fang', '仿宋'], ['mix', '黑体标题 + 宋体正文'], ['mix2', '宋体标题 + 黑体正文']]],
    title: ['板块标题', [['line', '细下划线'], ['accent', '主题色下划线'], ['bar', '左侧色条'], ['fill', '色块满铺'], ['plain', '纯色文字'], ['center', '居中夹线'], ['tag', '标签 + 线'], ['dot', '方块前缀']]],
    head: ['抬头', [['center', '居中'], ['left', '靠左'], ['split', '左名右联系方式'], ['rule', '上下双线']]],
    roleal: ['职位／简介位置', [['center', '同行居中（默认）'], ['left', '同行紧跟名称']]],
    date: ['日期位置', [['right', '右对齐'], ['left', '左侧时间列'], ['inline', '紧跟名称']]],
    indent: ['缩进', [['std', '标准（要点顶格）'], ['para', '段落式（首行缩进两字）']]],
    bullet: ['项目符号', [['disc', '● 实心圆'], ['square', '▪ 方块'], ['dash', '– 短横'], ['none', '无符号']]],
    photo: ['照片形状', [['rect', '直角'], ['round', '圆角'], ['circle', '圆形'], ['none', '不显示（照片会保留不删）']]],
    sep: ['经历分隔线', [['none', '无'], ['hair', '细实线'], ['dot', '虚线']]],
    url: ['链接显示', [['arrow', '文字后加 ↗（看得出能点）'], ['hide', '只显示文字'], ['show', '文字后括号附网址（纸质版也能看到）']]],
    num: ['板块序号', [['none', '无'], ['zero', '01  02  03'], ['cn', '一、二、三、'], ['dot', '1.  2.  3.']]],
  };
  // 旧版本存下来的、现已删除的选项，打开时换成最接近的
  const LEGACY = {
    font: { kai: 'song', yuan: 'hei', en: 'song', arial: 'hei', calibri: 'hei' },
    title: { thick: 'accent', double: 'line', top: 'accent', band: 'bar', bracket: 'plain', trail: 'line' },
    head: { block: 'left', soft: 'left' },
    indent: { in1: 'std', step: 'std', step2: 'std' },
    bullet: { circle: 'disc', arrow: 'disc' },
  };
  function normalizeStyle(st) {
    Object.keys(LEGACY).forEach(k => { if (st[k] in LEGACY[k]) st[k] = LEGACY[k][st[k]]; });
    st.layout = 'single'; st.rolepos = 'inline';
    ['tsp', 'tsz', 'nw', 'ct', 'em'].forEach(k => delete st[k]);
    return st;
  }

  // [名称, 字体, 标题, 抬头, 日期, 缩进, 主题色, 符号]
  const P = [
    ['经典黑体', 'hei', 'accent', 'center', 'right', 'std', '#2f5d8a', 'disc'],
    ['经典宋体', 'song', 'line', 'center', 'right', 'std', '#111111', 'disc'],
    ['极简留白', 'hei', 'plain', 'left', 'right', 'std', '#6b7280', 'none'],
    ['仿宋公文', 'fang', 'line', 'center', 'right', 'para', '#111111', 'none'],
    ['色块商务', 'hei', 'fill', 'split', 'right', 'std', '#1f3a5f', 'square'],
    ['色条现代', 'hei', 'bar', 'left', 'right', 'std', '#2f5d8a', 'disc'],
    ['红标签线', 'hei', 'tag', 'left', 'right', 'std', '#9b2c2c', 'disc'],
    ['时间列·绿', 'hei', 'accent', 'left', 'left', 'std', '#2f8f6b', 'disc'],
    ['时间列·黑', 'hei', 'line', 'left', 'left', 'std', '#111111', 'disc'],
    ['时间列·宋体', 'song', 'line', 'center', 'left', 'std', '#111111', 'disc'],
    ['时间列·红', 'hei', 'accent', 'left', 'left', 'std', '#9b2c2c', 'disc'],
  ];
  const SERIF = ['song', 'siyuan', 'fang'];
  // 编号板块：带板块序号、经历分隔线、字号更紧凑
  const DENSE = { fs: 9.6, lh: 1.42, mg: 12, sg: 2.6, ig: 1.8 };
  const P2 = [
    { name: '编号·酒红', font: 'hei', title: 'plain', head: 'left', date: 'right', indent: 'std', accent: '#6b1d2a', bullet: 'dash', num: 'zero', sep: 'hair', ...DENSE },
    { name: '编号·深蓝', font: 'hei', title: 'plain', head: 'left', date: 'right', indent: 'std', accent: '#1f3a5f', bullet: 'dash', num: 'zero', sep: 'hair', ...DENSE },
    { name: '编号·汉字序号', font: 'song', title: 'accent', head: 'center', date: 'right', indent: 'std', accent: '#1e3a5f', bullet: 'disc', num: 'cn', sep: 'none' },
  ];
  const ALL = [...P2.map(p => ({ roleal: 'center', layout: 'single', rolepos: 'inline', ...p })), ...P.map(a => ({ roleal: 'center', layout: 'single', rolepos: 'inline', name: a[0], font: a[1], title: a[2], head: a[3], date: a[4], indent: a[5], accent: a[6], bullet: a[7], num: 'none', sep: 'none' }))];
  const FAMILIES = [
    { key: 'cols', name: '时间列', desc: '日期单独放左侧一列，经历多时好读。默认用这一类。', rec: '时间列·绿', names: ['时间列·绿', '时间列·黑', '时间列·宋体', '时间列·红'] },
    { key: 'plain', name: '简约', desc: '单栏、标题简洁，最通用。字体、符号可在下面「其他细节」里单独换。', rec: '经典黑体', names: ['经典黑体', '经典宋体', '极简留白', '仿宋公文'] },
    { key: 'bold', name: '色块强调', desc: '标题带色块或色条，一眼分清板块。', rec: '色块商务', names: ['色块商务', '色条现代', '红标签线'] },
    { key: 'num', name: '编号分区', desc: '板块带序号（01 02 …），信息密集、层次分明；不是每个人都合适。', rec: '编号·酒红', names: ['编号·酒红', '编号·深蓝', '编号·汉字序号'] },
  ];
  const PRESETS = FAMILIES.flatMap(f => f.names.map(n => ALL.find(p => p.name === n)).filter(Boolean));
  const familyOf = p => (FAMILIES.find(f => f.names.includes(p.name)) || {}).key;
  const DENSITY = { compact: { fs: 9.5, lh: 1.38, mg: 12, sg: 2.5, ig: 1.5 }, std: { fs: 10, lh: 1.5, mg: 16, sg: 3.5, ig: 2 }, loose: { fs: 10.5, lh: 1.65, mg: 18, sg: 4.5, ig: 3 } };
  const ACCENTS = ['#2f8f6b', '#111111', '#9b2c2c', '#7f1d1d', '#2f5d8a', '#1f3a5f', '#0f766e', '#14532d', '#6b46c1', '#3730a3', '#b45309', '#c2410c', '#6b7280'];

  const API = { DIMS, LEGACY, normalizeStyle, PRESETS, FAMILIES, familyOf, DENSITY, ACCENTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.RStyles = API;
})(typeof window !== 'undefined' ? window : globalThis);
