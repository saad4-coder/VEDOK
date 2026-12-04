/* ABOUT / INFO section: calm, Apple-style scroll storytelling.
   The portrait glides, scales and tilts with the mouse wheel; the text appears one chapter after another.
   Plain JavaScript, no libraries: works on Opera, Chrome, Firefox, Edge, Safari. */
(function () {
  'use strict';

  /* ===== 1) YOUR CONTENT ===== */
  var ABOUT = {
    image: './info.png',
    intro: { eyebrow: 'ABOUT', text: 'VEDOK' },
    chapters: [
      { eyebrow: 'About Me',     text: 'I’m Oussama Kassou, the creative force behind V.E.D.O.K.' },
      { eyebrow: 'What I Do',    text: 'I’m a freelance Video Editor, VFX, and 3D Artist dedicated to turning raw footage into high-impact visual experiences.' },
      { eyebrow: 'What I Offer', text: 'High-retention short-form content, cinematic music videos, and custom 3D integrations to hook viewers from the first second to the end.' }
    ]
  };
  var WHEEL_SMOOTH = 7;   /* higher = the wheel reacts faster, lower = silkier glide */
  var IMAGE_FEATHER = '18%'; /* how soft the portrait edges are (0% = sharp, 30% = very soft) */
  /* ============================ */

  var panel = document.getElementById('panel-info');
  if (!panel) return;
  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var C = ABOUT.chapters.length + 1;

  /* soft edges: the picture fades into the black background on all four sides */
  function fade(dir) {
    var F = 'var(--ab-f)';
    return 'linear-gradient(to ' + dir + ',transparent 0,rgba(0,0,0,.18) calc(' + F + ' * .35),rgba(0,0,0,.62) calc(' + F + ' * .7),#000 ' + F +
      ',#000 calc(100% - ' + F + '),rgba(0,0,0,.62) calc(100% - ' + F + ' * .7),rgba(0,0,0,.18) calc(100% - ' + F + ' * .35),transparent 100%)';
  }
  var MASK = fade('right') + ',' + fade('bottom');

  var css = [
    '#panel-info{overflow-y:auto;overflow-x:hidden;background:#000;-webkit-backdrop-filter:none;backdrop-filter:none;scrollbar-width:none;-ms-overflow-style:none;outline:none}',
    '#panel-info::-webkit-scrollbar{display:none}',
    '.ab-track{position:relative;height:calc((var(--ab-c) + 1) * 100vh);height:calc((var(--ab-c) + 1) * 100dvh)}',
    '.ab-sticky{position:-webkit-sticky;position:sticky;top:0;height:100vh;height:100dvh;overflow:hidden}',
    '.ab-imgwrap{position:absolute;top:0;right:0;width:56%;height:100%;display:flex;align-items:center;justify-content:center;will-change:transform}',
    '.ab-img{--ab-f:' + IMAGE_FEATHER + ';display:block;max-width:80%;max-height:80vh;max-height:80dvh;object-fit:contain;-webkit-filter:grayscale(1) contrast(1.08);filter:grayscale(1) contrast(1.08);-webkit-mask-image:' + MASK + ';mask-image:' + MASK + ';-webkit-mask-composite:source-in;mask-composite:intersect;-webkit-user-drag:none;pointer-events:none}',
    '.ab-img.in{animation:abIn 1.7s cubic-bezier(.16,1,.3,1) both}',
    '@keyframes abIn{from{opacity:0;-webkit-filter:grayscale(1) blur(14px);filter:grayscale(1) blur(14px);transform:translateY(24px) scale(.93)}to{opacity:1;-webkit-filter:grayscale(1) contrast(1.08) blur(0);filter:grayscale(1) contrast(1.08) blur(0);transform:none}}',
    '.ab-text{position:absolute;top:0;bottom:0;left:clamp(24px,7vw,110px);width:min(46%,580px);z-index:2}',
    '.ab-chapter{position:absolute;left:0;right:0;top:50%;-webkit-transform:translateY(-50%);transform:translateY(-50%);visibility:hidden}',
    '.ab-eyebrow{display:block;margin-bottom:20px;font-size:11px;letter-spacing:.3em;text-transform:uppercase;color:rgba(244,244,240,.5);will-change:transform,opacity,filter}',
    '.ab-line{margin:0;font-size:clamp(26px,3.5vw,52px);line-height:1.18;font-weight:400;letter-spacing:-.01em;color:#f4f4f0}',
    '.ab-big{margin:0;font-size:clamp(46px,8.5vw,132px);line-height:1;font-weight:400;letter-spacing:.08em;color:#fff}',
    '.ab-word{display:inline-block;margin-right:.28em;will-change:transform,opacity,filter}',
    '.ab-big .ab-word{margin-right:0}',
    '.ab-progress{position:absolute;left:clamp(24px,7vw,110px);bottom:34px;z-index:3;display:flex;align-items:center;gap:8px}',
    '.ab-seg{width:30px;height:2px;background:rgba(255,255,255,.2);overflow:hidden}',
    '.ab-seg i{display:block;width:100%;height:100%;background:#fff;-webkit-transform:scaleX(0);transform:scaleX(0);-webkit-transform-origin:left center;transform-origin:left center}',
    '.ab-count{margin-left:10px;font-size:11px;letter-spacing:.2em;color:rgba(255,255,255,.5)}',
    '.ab-cue{position:absolute;left:50%;bottom:30px;z-index:3;-webkit-transform:translateX(-50%);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:10px;font-size:10px;letter-spacing:.3em;color:rgba(255,255,255,.5);pointer-events:none}',
    '.ab-cue span{display:block;width:1px;height:34px;background:rgba(255,255,255,.55);-webkit-transform-origin:top;transform-origin:top;animation:abCue 2s ease-in-out infinite}',
    '@keyframes abCue{0%{transform:scaleY(0)}50%{transform:scaleY(1)}100%{transform:scaleY(0);transform-origin:bottom}}',
    '@media (max-width:820px){',
    '.ab-imgwrap{width:100%;height:62%;top:6%;opacity:.55}',
    '.ab-img{max-width:70%;max-height:48vh;max-height:48dvh}',
    '.ab-text{left:24px;right:24px;width:auto}',
    '.ab-chapter{top:auto;bottom:16%;-webkit-transform:none;transform:none}',
    '.ab-cue{display:none}',
    '}'
  ].join('\n');
  var styleTag = document.createElement('style');
  styleTag.textContent = css;
  document.head.appendChild(styleTag);

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function wordsHtml(text) {
    return text.split(/\s+/).filter(Boolean).map(function (w) { return '<span class="ab-word">' + esc(w) + '</span>'; }).join(' ');
  }

  var chaptersHtml = '<div class="ab-chapter"><span class="ab-eyebrow">' + esc(ABOUT.intro.eyebrow) + '</span><h1 class="ab-big">' + wordsHtml(ABOUT.intro.text) + '</h1></div>';
  ABOUT.chapters.forEach(function (c) {
    chaptersHtml += '<div class="ab-chapter"><span class="ab-eyebrow">' + esc(c.eyebrow) + '</span><p class="ab-line">' + wordsHtml(c.text) + '</p></div>';
  });
  var segs = '';
  for (var s = 0; s < C; s++) segs += '<div class="ab-seg"><i></i></div>';

  panel.tabIndex = 0;
  panel.innerHTML =
    '<div class="ab-track" style="--ab-c:' + C + '"><div class="ab-sticky">' +
    '<div class="ab-imgwrap"><img class="ab-img" src="' + esc(ABOUT.image) + '" alt="" draggable="false"></div>' +
    '<div class="ab-text">' + chaptersHtml + '</div>' +
    '<div class="ab-progress">' + segs + '<span class="ab-count">01 / ' + (C < 10 ? '0' : '') + C + '</span></div>' +
    '<div class="ab-cue"><span></span>SCROLL</div>' +
    '</div></div>';

  var imgWrap = panel.querySelector('.ab-imgwrap');
  var img = panel.querySelector('.ab-img');
  var chapterEls = Array.prototype.slice.call(panel.querySelectorAll('.ab-chapter'));
  var segFills = Array.prototype.slice.call(panel.querySelectorAll('.ab-seg i'));
  var countEl = panel.querySelector('.ab-count');
  var cue = panel.querySelector('.ab-cue');
  var items = chapterEls.map(function (el) {
    return Array.prototype.slice.call(el.querySelectorAll('.ab-eyebrow, .ab-word'));
  });
  img.addEventListener('error', function () { img.style.display = 'none'; });

  /* ---------- helpers ---------- */
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var st = { running: false, raf: 0, last: 0, pd: 0, target: 0, wheel: false, lastSet: 0, t0: 0, idx: -1 };

  /* ---------- render ---------- */
  function render(p, now) {
    var h = panel.clientHeight;
    var y = (0.5 - p) * h * 0.16;
    var sc = 0.88 + 0.32 * p;
    var rot = RM ? 0 : (p - 0.5) * 3;
    imgWrap.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0) scale(' + sc.toFixed(4) + ') rotate(' + rot.toFixed(2) + 'deg)';

    var introT = (now - st.t0) / 1000;
    for (var k = 0; k < C; k++) {
      var u = p * C - k;
      var el = chapterEls[k];
      var show = u > -0.04 && (u < 1.04 || k === C - 1);
      if (!show) { if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'; continue; }
      el.style.visibility = 'visible';
      var ex = k === C - 1 ? 0 : smooth(0.76, 1, u);
      var list = items[k];
      for (var w = 0; w < list.length; w++) {
        var wp = k === 0
          ? easeOut(clamp((introT - 0.2 - w * 0.14) / 0.9, 0, 1))
          : easeOut(clamp((u - 0.02 - w * 0.028) / 0.2, 0, 1));
        var op = wp * (1 - ex);
        var node = list[w].style;
        node.opacity = op.toFixed(3);
        if (RM) { node.transform = 'none'; node.filter = 'none'; node.webkitFilter = 'none'; continue; }
        var ty = (1 - wp) * 26 - ex * 34;
        var bl = (1 - wp) * 7 + ex * 7;
        node.transform = 'translate3d(0,' + ty.toFixed(1) + 'px,0)';
        var f = bl > 0.25 ? 'blur(' + bl.toFixed(1) + 'px)' : 'none';
        node.filter = f; node.webkitFilter = f;
      }
    }

    for (var s = 0; s < C; s++) segFills[s].style.transform = 'scaleX(' + clamp(p * C - s, 0, 1).toFixed(3) + ')';
    var idx = Math.min(C - 1, Math.floor(p * C));
    if (idx !== st.idx) { st.idx = idx; countEl.textContent = pad(idx + 1) + ' / ' + pad(C); }
    cue.style.opacity = (1 - clamp(p * C * 5, 0, 1)).toFixed(2);
  }

  /* ---------- loop (also smooths the mouse wheel) ---------- */
  function frame(now) {
    if (!st.running) return;
    st.raf = requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - st.last) / 1000 || 0.016);
    st.last = now;
    var max = panel.scrollHeight - panel.clientHeight;

    if (st.wheel) {
      var diff = st.target - panel.scrollTop;
      if (Math.abs(diff) < 0.4) { panel.scrollTop = st.target; st.lastSet = st.target; st.wheel = false; }
      else {
        var v = panel.scrollTop + diff * (1 - Math.exp(-dt * WHEEL_SMOOTH));
        st.lastSet = v; panel.scrollTop = v;
      }
    }
    var pt = max > 0 ? clamp(panel.scrollTop / max, 0, 1) : 0;
    st.pd += (pt - st.pd) * (1 - Math.exp(-dt * (RM ? 30 : 6)));
    render(st.pd, now);
  }

  function start() {
    if (st.running) return;
    panel.scrollTop = 0;
    st.target = 0; st.lastSet = 0; st.pd = 0; st.wheel = false; st.idx = -1;
    st.t0 = performance.now();
    img.classList.remove('in'); void img.offsetWidth; img.classList.add('in');
    st.running = true; st.last = st.t0;
    st.raf = requestAnimationFrame(frame);
    try { panel.focus({ preventScroll: true }); } catch (e) {}
  }
  function stop() {
    st.running = false; cancelAnimationFrame(st.raf);
  }

  /* ---------- input ---------- */
  panel.addEventListener('wheel', function (e) {
    if (!panel.classList.contains('active')) return;
    e.preventDefault();
    var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (e.deltaMode === 1) d *= 32; else if (e.deltaMode === 2) d *= panel.clientHeight;
    d = clamp(d, -400, 400);
    var max = panel.scrollHeight - panel.clientHeight;
    if (!st.wheel) st.target = panel.scrollTop;
    st.target = clamp(st.target + d, 0, max);
    st.wheel = true;
  }, { passive: false });

  panel.addEventListener('scroll', function () {
    if (Math.abs(panel.scrollTop - st.lastSet) > 3) { st.target = panel.scrollTop; st.wheel = false; }
  });

  /* ---------- start / stop with the section ---------- */
  function sync() {
    if (panel.classList.contains('active')) start(); else stop();
  }
  new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ['class'] });
  sync();
})();
