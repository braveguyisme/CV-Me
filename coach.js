/* coach.js —— 写作辅助（全部是规则实现，不依赖 AI）：
 *   1. 引导式新增经历：选经历类型，回答 5 个提问，合成要点草稿
 *   2. 从岗位描述推荐能力标签：只推荐「简历里已经有、岗位也要求」的词
 *   3. 10 秒视角：把非加粗的内容淡化，看 HR 十秒内会看到什么
 *   4. 数字加粗／取消
 *   5. 一键整理格式（中文标点等）；6. 缺概括的要点提示
 * 依赖 window.App。合成规则在 core.js（composeBullet 等），这里只管界面。 */
(function () {
  'use strict';
  const A = window.App; if (!A) return;
  const { C, $, $$, LS } = A;
  const UI = () => LS.get('rs.ui', {}) || {};
  const saveUI = p => LS.set('rs.ui', { ...UI(), ...p });
  const esc = C.escHtml;

  /* ================= 2. 引导式新增经历 ================= */
  const FIELDS = [['bg', '业务／项目'], ['duty', '具体职责'], ['tool', '方法／工具'], ['action', '关键动作'], ['result', '结果']];
  function openGuided(sec) {
    const types = C.EXP_TYPES, pending = [];
    let dirty = false;
    modal0();
    function modal0() {
      A.modal(`<h2>引导式新增经历</h2>
<p class="expl">选一种经历类型，回答下面几个问题，系统会把回答合成一条要点。合成的句子读着不顺，直接改就行。</p>
<div class="todo">
  <label class="ctl"><span>经历类型</span><select id="gd-type">${types.map((t, i) => `<option value="${i}">${t.name}</option>`).join('')}</select></label>
  <label class="ctl"><span>名称</span><input id="gd-title" type="text"></label>
  <div class="row"><input id="gd-date" type="text" placeholder="起止时间，如 2025.03–2025.06" style="flex:1"><input id="gd-role" type="text" style="flex:1"></div>
  <div id="gd-qs"></div>
  <label class="ctl"><span>合成的要点（可直接修改）</span><textarea id="gd-out" rows="3"></textarea></label>
</div>
<p class="hint" id="gd-count"></p>`,
        [['取消'], ['再写一条要点', () => { if (!take()) return false; A.toast('已记下，接着写下一条'); fill(); return false; }], ['加入简历', () => {
          const title = $('#gd-title').value.trim(); if (!title) { A.toast('先写经历的名称'); return false; }
          const cur = $('#gd-out').value.trim(); if (cur) pending.push(cur);
          const it = C.newItem(); it.title = esc(title); it.date = esc($('#gd-date').value.trim()); it.role = esc($('#gd-role').value.trim()); it.bullets = pending.map(esc);
          if (!it.bullets.length) it.bullets = [''];
          let target = sec; if (!target) { const ty = types[+$('#gd-type').value]; target = A.model.sections.find(s => ty.sec.test(C.htmlToText(s.title))); if (!target) { target = C.newSection(ty.secTitle); A.model.sections.push(target); } }
          target.items.push(it); A.commit(); A.toast('已加入简历。每条要点右边的小圆点会提示还缺什么');
        }, 'primary']], { wide: true });
      $('#gd-type').onchange = fill;
      fill();
    }
    function fill() {            // 切换类型或写完一条后：重画 5 个提问
      const ty = types[+$('#gd-type').value]; dirty = false;
      $('#gd-title').placeholder = ty.titlePh; $('#gd-role').placeholder = ty.rolePh;
      $('#gd-qs').innerHTML = FIELDS.map(([k, nm]) => `<label class="ctl"><span>${nm}　<i class="gd-q">${ty.q[k]}</i></span><textarea data-k="${k}" rows="2" placeholder="例：${esc(ty.ex[k])}"></textarea></label>`).join('');
      $$('#gd-qs textarea').forEach(t => { t.oninput = () => { if (!dirty) $('#gd-out').value = C.composeBullet(read()); }; });
      $('#gd-out').value = ''; $('#gd-out').oninput = () => { dirty = true; };
      $('#gd-count').textContent = pending.length ? `这段经历已写好 ${pending.length} 条要点，点「加入简历」时一起加入。` : '';
    }
    const read = () => { const o = {}; $$('#gd-qs textarea').forEach(t => { o[t.dataset.k] = t.value; }); return o; };
    function take() { const v = $('#gd-out').value.trim(); if (!v) { A.toast('先回答几个问题，生成一条要点'); return false; } pending.push(v); return true; }
  }

  /* ================= 5. 数字加粗 ================= */
  $('#btn-bold-num').onclick = () => { const n = C.applyBoldNumbers(A.model); if (!n) { const u = C.applyUnboldNumbers(A.model); if (!u) return A.toast('经历要点里没有可加粗的数字（年份和日期不算）'); A.commit(); return A.toast(`已取消 ${u} 处数字加粗（可撤回）`); } A.commit(); A.toast(`已把 ${n} 处数字加粗（可撤回）`); };

  /* ================= 5. 一键整理格式 ================= */
  function openTidy() {
    const sum = () => { const o = opts(), r = C.tidyModel(A.clone(A.model), o); $('#td-sum').textContent = r.total ? `将改动约 ${r.total} 处：标点 ${r.punct}、开头符号 ${r.bullets}、空格 ${r.spaces}` : '没有发现需要整理的地方'; };
    const opts = () => ({ punct: $('#td-p').checked, bullets: $('#td-b').checked, spaces: $('#td-s').checked });
    A.modal(`<h2>一键整理格式</h2>
<p class="expl">把从别处复制来的、格式有点乱的内容统一整理。只改文字的格式，不改内容；整理后可以按 Ctrl+Z 撤回。</p>
<div class="todo">
<label class="check"><input type="checkbox" id="td-p" checked> <span><b>统一成中文标点</b>　汉字旁边的 , : ; ? ! . ( ) " 换成 ，：；？！。（）“”。数字里的逗号、时间 10:30、网址、纯英文句子里的标点不动</span></label>
<label class="check"><input type="checkbox" id="td-b" checked> <span><b>去掉要点开头多余的符号</b>　如 * - • 1.</span></label>
<label class="check"><input type="checkbox" id="td-s" checked> <span><b>合并多余的空格</b>　连续空格合成一个，去掉首尾空格</span></label>
<p class="hint" id="td-sum"></p></div>`,
      [['取消'], ['整理', () => {
        const next = A.clone(A.model), r = C.tidyModel(next, opts());
        if (!r.total) { A.toast('没有发现需要整理的地方'); return; }
        A.replaceModel(next, '一键整理格式'); A.toast(`已整理约 ${r.total} 处（标点 ${r.punct}、符号 ${r.bullets}、空格 ${r.spaces}），可按 Ctrl+Z 撤回`);
      }, 'primary']]);
    $$('#td-p,#td-b,#td-s').forEach(x => { x.onchange = sum; }); sum();
  }
  $('#btn-tidy').onclick = openTidy; $('#btn-tidy-menu').onclick = openTidy;

  /* ================= 6. 缺概括的要点：在要点右上角标一个小提示 ================= */
  function markLeads() {
    $$('#r-sections ul.bul li.no-lead').forEach(li => { li.classList.remove('no-lead'); li.removeAttribute('data-hint'); });
    const map = new Map(); C.missingLead(A.model).forEach(r => map.set(r.arr, new Set(r.idx)));
    $$('#r-sections ul.bul').forEach(ul => { const idx = map.get(ul.__arr); if (!idx || ul.classList.contains('selecting')) return; [...ul.children].forEach((li, k) => { if (idx.has(k)) { li.classList.add('no-lead'); li.dataset.hint = '这一段里其他要点都有「概括：」，这条没有，建议补上'; } }); });
  }
  A.onLayout(markLeads); A.onChange(markLeads);

  /* ================= 设置：导出前核对 ================= */
  const cb = $('#chk-excheck'); cb.checked = !UI().exportCheckOff; cb.onchange = () => saveUI({ exportCheckOff: !cb.checked });

  window.Coach = { openGuided, openTidy, markLeads };
})();
