/* landing.js —— 入口页：打开网站先看到它，点「立即使用」进入功能页。
 * 效果：粒子背景、跟随鼠标的光斑和 3D 倾斜、会从乱变整齐的简历纸、滚动叙事（固定在屏幕里，随滚动换三步）、卡片光晕、数字滚动、点击进入时的扩散特效。
 * 同一个标签页里进入过一次就不再出现；网址带 ?app 直接进入；系统设了「减少动态效果」时只保留最基本的切换。 */
(function () {
  const ld = document.getElementById('landing');
  if (!ld) return;
  const $ = (s, r) => (r || ld).querySelector(s), $$ = (s, r) => [...(r || ld).querySelectorAll(s)];
  const seen = () => { try { return sessionStorage.getItem('rs.entered') === '1'; } catch (e) { return false; } };
  if (seen() || /[?&]app\b/.test(location.search)) { ld.hidden = true; return; }
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let alive = true, raf = 0;

  /* ---------- 进入：从点击处扩散一圈，溅出一些小点，然后露出功能页 ---------- */
  function enter(e) {
    if (!alive) return; alive = false; cancelAnimationFrame(raf);
    try { sessionStorage.setItem('rs.entered', '1'); } catch (er) { /* 无痕模式存不了也没关系 */ }
    let x = innerWidth / 2, y = innerHeight / 2;
    if (e && e.clientX != null && (e.clientX || e.clientY)) { x = e.clientX; y = e.clientY; }
    else if (e && e.currentTarget && e.currentTarget.getBoundingClientRect) { const r = e.currentTarget.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    if (reduce) { ld.hidden = true; return; }
    for (let i = 0; i < 22; i++) {
      const d = document.createElement('i'); d.className = 'ld-dot'; d.style.left = x + 'px'; d.style.top = y + 'px';
      const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 220;
      d.style.setProperty('--tx', Math.cos(a) * r + 'px'); d.style.setProperty('--ty', Math.sin(a) * r + 'px');
      document.body.appendChild(d); setTimeout(() => d.remove(), 800);
    }
    const b = document.createElement('div'); b.className = 'ld-burst'; b.style.left = x + 'px'; b.style.top = y + 'px';
    document.body.appendChild(b);
    requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('go')));
    setTimeout(() => { ld.hidden = true; b.classList.add('fade'); }, 620);
    setTimeout(() => b.remove(), 1250);
  }
  $$('.ld-cta').forEach(b => b.addEventListener('click', enter));
  document.addEventListener('keydown', e => { if (alive && !ld.hidden && e.key === 'Enter' && !(e.target.closest && e.target.closest('a'))) enter(); });
  { const br = $('.ld-brand'); if (br) br.onclick = () => { if (ld.scrollTo) ld.scrollTo({ top: 0, behavior: 'smooth' }); }; }
  $$('[data-scroll]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); const t = $(a.dataset.scroll); if (t && ld.scrollTo) ld.scrollTo({ top: t.offsetTop, behavior: 'smooth' }); }));
  setTimeout(() => { const g = $('#ld-go'); if (g && g.focus) try { g.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }, 80);

  /* ---------- 滚动：进度条 + 固定叙事换步骤 ---------- */
  const bar = $('.ld-progress i'), pin = $('#ld-story'), story = pin && $('.ld-sheet', pin);
  let step = 0;
  function onScroll() {
    const max = ld.scrollHeight - ld.clientHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, ld.scrollTop / max) : 0) + ')';
    if (!pin) return;
    const total = pin.offsetHeight - ld.clientHeight, p = total > 0 ? Math.max(0, Math.min(1, (ld.scrollTop - pin.offsetTop) / total)) : 0;
    const s = p < 0.25 ? 1 : p < 0.75 ? 2 : 3;
    if (s !== step) { step = s; pin.dataset.step = s; if (story) { story.classList.toggle('clean', s >= 2); story.classList.toggle('done', s === 3); } }
  }
  ld.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  /* 右侧分页小点：一页一页跳 */
  const pages = $$('.ld-page'), pdots = $$('.ld-pages button');
  const pageTop = i => { const el = pages[i]; return el ? el.offsetTop : 0; };
  pdots.forEach(b => { b.onclick = () => { if (ld.scrollTo) ld.scrollTo({ top: pageTop(+b.dataset.p), behavior: 'smooth' }); }; });
  const syncPages = () => { let cur = 0; pages.forEach((el, i) => { if (ld.scrollTop >= el.offsetTop - ld.clientHeight * 0.5) cur = i; }); pdots.forEach((b, i) => b.classList.toggle('on', i === cur)); const nav = $('.ld-nav'); if (nav) nav.style.background = ld.scrollTop > 40 ? 'rgba(246,250,248,.72)' : 'transparent'; if (nav) nav.style.backdropFilter = ld.scrollTop > 40 ? 'blur(14px)' : 'none'; };
  ld.addEventListener('scroll', syncPages, { passive: true }); syncPages();
  /* 三步的按钮：上一步／下一步／点小点，跳到对应那一步（也可以继续用触控板滑动） */
  const goStep = k => { if (!pin || !ld.scrollTo) return; k = Math.max(1, Math.min(3, k)); const total = pin.offsetHeight - ld.clientHeight; ld.scrollTo({ top: pin.offsetTop + total * ((k - 1) / 2), behavior: 'smooth' }); };
  const prev = $('.sn.prev'), next = $('.sn.next');
  if (prev) prev.onclick = () => goStep(step - 1); if (next) next.onclick = () => goStep(step + 1);
  $$('.ld-dots button').forEach(b => { b.onclick = () => goStep(+b.dataset.k); });
  const syncNav = () => { if (prev) prev.disabled = step <= 1; if (next) next.disabled = step >= 3; };
  ld.addEventListener('scroll', syncNav, { passive: true }); syncNav();
  document.addEventListener('keydown', e => { if (!alive || ld.hidden || !pin) return; const r = pin.getBoundingClientRect(); if (r.top > innerHeight * .5 || r.bottom < innerHeight * .5) return; if (e.key === 'ArrowRight') { e.preventDefault(); goStep(step + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); goStep(step - 1); } });

  /* ---------- 鼠标：光斑跟随、简历纸 3D 倾斜、卡片光晕 ---------- */
  const hero = $('.ld-hero'), spot = $('.ld-spot'), tilts = $$('.ld-tilt,.ld-tilt2');
  let mx = -999, my = -999;
  ld.addEventListener('mousemove', e => {
    mx = e.clientX; my = e.clientY;
    if (reduce) return;
    if (hero && spot) { const r = hero.getBoundingClientRect(); spot.style.setProperty('--sx', (e.clientX - r.left) + 'px'); spot.style.setProperty('--sy', (e.clientY - r.top) + 'px'); }
    tilts.forEach(t => { const r = t.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; const px = (e.clientX - (r.left + r.width / 2)) / innerWidth, py = (e.clientY - (r.top + r.height / 2)) / innerHeight; t.style.setProperty('--ry', (px * 16).toFixed(2) + 'deg'); t.style.setProperty('--rx', (-py * 14).toFixed(2) + 'deg'); });
    const c = e.target.closest && e.target.closest('.ld-bento .card');
    if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--cx', (e.clientX - r.left) + 'px'); c.style.setProperty('--cy', (e.clientY - r.top) + 'px'); }
  }, { passive: true });

  /* ---------- 简历纸：乱 → 整齐 循环（首屏），故事里的那张由滚动控制 ---------- */
  const heroSheet = hero && $('.ld-sheet.hero', hero);
  if (heroSheet && !reduce) { setTimeout(() => heroSheet.classList.add('clean'), 1100); setInterval(() => { if (alive && ld.scrollTop < innerHeight) heroSheet.classList.toggle('clean'); }, 3600); }
  else if (heroSheet) heroSheet.classList.add('clean');

  /* ---------- 滚动进入视口时淡入；数字滚动 ---------- */
  function countUp(el) {
    const to = +el.dataset.to || 0, t0 = performance.now(), dur = 1400;
    if (reduce || !to) { el.textContent = to; return; }
    const tick = t => { const k = Math.min(1, (t - t0) / dur), v = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * v); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  const reveal = el => { el.classList.add('in'); $$('b[data-to]', el).forEach(countUp); };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { reveal(en.target); io.unobserve(en.target); } }), { root: ld, threshold: 0.18 });
    $$('.rv').forEach(el => io.observe(el));
  } else $$('.rv').forEach(reveal);

  /* ---------- 首屏粒子：慢慢飘，靠近鼠标时连线 ---------- */
  const cv = $('#ld-canvas'); let ctx = null; try { ctx = cv && cv.getContext && cv.getContext('2d'); } catch (e) { ctx = null; }
  if (ctx && !reduce) {
    let W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1); const P = [];
    const size = () => { const r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); window.addEventListener('resize', size);
    const N = Math.round(Math.min(90, Math.max(36, (W * H) / 16000)));
    for (let i = 0; i < N; i++) P.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.6 + .6 });
    const frame = () => {
      if (!alive) return; raf = requestAnimationFrame(frame);
      if (ld.scrollTop > H * 1.1) return;                       // 滚出首屏就不画了
      ctx.clearRect(0, 0, W, H);
      const hr = hero.getBoundingClientRect(), lx = mx - hr.left, ly = my - hr.top;
      for (let i = 0; i < P.length; i++) {
        const a = P[i]; a.x += a.vx; a.y += a.vy;
        if (a.x < 0 || a.x > W) a.vx *= -1; if (a.y < 0 || a.y > H) a.vy *= -1;
        const dm = Math.hypot(a.x - lx, a.y - ly);
        ctx.fillStyle = dm < 160 ? 'rgba(155,243,203,.95)' : 'rgba(143,200,174,.45)';
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r + (dm < 160 ? 1 : 0), 0, 6.283); ctx.fill();
        for (let j = i + 1; j < P.length; j++) {
          const b = P[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 120) { ctx.strokeStyle = 'rgba(111,227,176,' + ((1 - d / 120) * (dm < 200 ? .5 : .18)).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
        if (dm < 190) { ctx.strokeStyle = 'rgba(155,243,203,' + ((1 - dm / 190) * .55).toFixed(3) + ')'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(lx, ly); ctx.stroke(); }
      }
    };
    raf = requestAnimationFrame(frame);
  }
})();
