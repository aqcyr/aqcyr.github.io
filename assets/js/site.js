/*
 * AQ · 站点交互（零依赖）
 * 移动端导航、滚动入场、代码复制、文档目录高亮、首页粒子地形。
 */
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  // 标记 JS 可用（入场动效只在此时启用）
  document.documentElement.classList.add('js');

  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  /* ---------- 首页粒子地形（UUNN 风） ---------- */
  function initField() {
    var cv = document.getElementById('field');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var W = 0, H = 0, dpr = 1, cols = 96, rows = 40, pts = [];
    var t = 0, raf = 0, last = 0, visible = true;

    function build() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth || window.innerWidth;
      H = cv.clientHeight || window.innerHeight;
      cv.width = Math.max(1, Math.round(W * dpr));
      cv.height = Math.max(1, Math.round(H * dpr));
      cols = W < 640 ? 72 : (W < 1100 ? 100 : 126);
      rows = W < 640 ? 34 : 48;
      pts = [];
      for (var j = 0; j < rows; j++) {
        var v = j / (rows - 1);            // 0 = 远山，1 = 近景
        for (var i = 0; i < cols; i++) {
          var u = i / (cols - 1) * 2 - 1;  // -1 .. 1
          var h1 = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; h1 -= Math.floor(h1);
          var h2 = Math.sin(i * 269.5 + j * 183.3) * 24634.6345; h2 -= Math.floor(h2);
          pts.push({
            u: u + (h1 - 0.5) * 0.9 * (2 / cols),
            v: v + (h2 - 0.5) * 0.8 * (1 / rows)
          });
        }
      }
    }

    function draw(time) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var cx = W * 0.55, cy = H * 0.36;
      var K = H * 0.85, f = 2.2;
      var nearZ = 0.58, depth = 3.3;
      for (var k = 0; k < pts.length; k++) {
        var pt = pts[k], u = pt.u, v = pt.v;
        if (v < 0 || v > 1) continue;
        var wz = nearZ + (1 - v) * depth;
        var persp = f / (wz + 1.05);
        var r1 = Math.exp(-Math.pow((u - 0.10 + 0.10 * Math.sin(time * 0.21)) / 0.50, 2));
        var r2 = 0.42 * Math.exp(-Math.pow((u + 0.62 - 0.08 * Math.cos(time * 0.17)) / 0.30, 2));
        var h = r1 * (0.44 + 0.30 * Math.cos(v * 3.4 - time * 0.55 + u * 0.5))
              + r2 * (0.50 + 0.40 * Math.cos(v * 4.2 - time * 0.40))
              + 0.10 * Math.sin(u * 5.2 + time * 0.5) * Math.cos(v * 4.4 - time * 0.35)
              + 0.04 * Math.sin((u + v) * 12 + time * 0.9);
        var sx = cx + u * 2.5 * persp * W * 0.315;
        var sy = cy + (0.70 - h * 1.25) * persp * K - K * 0.05;
        if (sx < -8 || sx > W + 8 || sy < -8 || sy > H + 8) continue;
        var tt = (h + 0.16) / 0.78;
        tt = tt < 0 ? 0 : (tt > 1 ? 1 : tt);
        var fade = 1 - (1 - v) * 0.5;
        var a = (0.22 + 0.78 * tt) * fade;
        var r, g, b;
        if (tt < 0.45) {
          var q = tt / 0.45;
          r = 44 + 90 * q; g = 52 + 96 * q; b = 196 + 55 * q;
        } else {
          var q2 = (tt - 0.45) / 0.55;
          r = 134 + 121 * q2; g = 148 + 107 * q2; b = 251 + 4 * q2;
        }
        var s = persp * 1.55 + 0.55 * tt;
        if (s < 0.8) s = 0.8; else if (s > 3.0) s = 3.0;
        var col = (r | 0) + ',' + (g | 0) + ',' + (b | 0);
        if (tt > 0.5) {
          ctx.fillStyle = 'rgba(' + col + ',' + (a * 0.16).toFixed(3) + ')';
          ctx.fillRect(sx - s * 0.9, sy - s * 0.9, s * 2.8, s * 2.8);
        }
        ctx.fillStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')';
        ctx.fillRect(sx, sy, s, s);
      }
    }

    function tick(now) {
      if (!visible || document.hidden) { raf = 0; return; }
      var dt = now - last;
      if (!last || dt < 0 || dt > 120) dt = 16;
      last = now;
      t += dt * 0.001;
      draw(t);
      raf = requestAnimationFrame(tick);
    }

    function start() {
      if (reduce) { draw(0); return; }
      if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
    }
    function stop() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    build();
    draw(0);
    start();

    var rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        build();
        if (reduce || !raf) draw(t);
      }, 120);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start(); else stop();
      }, { threshold: 0.02 }).observe(cv);
    }
  }

  ready(function () {
    /* 移动端导航 */
    var nav = document.querySelector('.nav');
    var toggle = document.querySelector('.nav-toggle');
    if (nav && toggle) {
      var closeNav = function () {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = '菜单';
      };
      toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.textContent = open ? '关闭' : '菜单';
      });
      Array.prototype.slice.call(nav.querySelectorAll('.nav-links a')).forEach(function (a) {
        a.addEventListener('click', closeNav);
      });
      document.addEventListener('click', function (e) {
        if (nav.classList.contains('open') && !nav.contains(e.target)) closeNav();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && nav.classList.contains('open')) { closeNav(); toggle.focus(); }
      });
    }

    /* 滚动入场 */
    var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    // 同组渐显元素自动错峰（卡片 / 流程 / 数据 / 面板）
    reveals.forEach(function (el) {
      var parent = el.parentNode;
      if (!parent || !parent.children) return;
      var sibs = Array.prototype.filter.call(parent.children, function (c) {
        return c.classList && c.classList.contains('reveal');
      });
      var idx = sibs.indexOf(el);
      if (idx > 0) el.style.transitionDelay = (Math.min(idx, 6) * 80) + 'ms';
    });
    if (reveals.length) {
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              en.target.classList.add('is-in');
              io.unobserve(en.target);
            }
          });
        }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
        reveals.forEach(function (el) { io.observe(el); });
      } else {
        reveals.forEach(function (el) { el.classList.add('is-in'); });
      }
    }

    /* 代码块复制 */
    Array.prototype.slice.call(document.querySelectorAll('pre.code')).forEach(function (pre) {
      if (pre.parentNode && pre.parentNode.classList && pre.parentNode.classList.contains('code-box')) return;
      var box = document.createElement('div');
      box.className = 'code-box';
      var head = document.createElement('div');
      head.className = 'code-box-head';
      var label = document.createElement('span');
      label.textContent = pre.getAttribute('data-title') || 'code';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = '复制';
      btn.setAttribute('aria-label', '复制代码');
      head.appendChild(label);
      head.appendChild(btn);
      pre.parentNode.insertBefore(box, pre);
      box.appendChild(head);
      box.appendChild(pre);
      btn.addEventListener('click', function () {
        copyText(pre.innerText, function () {
          btn.textContent = '已复制';
          btn.classList.add('is-done');
          clearTimeout(btn._t);
          btn._t = setTimeout(function () {
            btn.textContent = '复制';
            btn.classList.remove('is-done');
          }, 1600);
        });
      });
    });

    /* 文档目录高亮 */
    var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc a[href^="#"]'));
    if (tocLinks.length && 'IntersectionObserver' in window) {
      var byId = {};
      tocLinks.forEach(function (a) {
        var el = document.getElementById(a.getAttribute('href').slice(1));
        if (el) byId[el.id] = a;
      });
      var setActive = function (id) {
        tocLinks.forEach(function (a) { a.classList.remove('active'); });
        if (byId[id]) byId[id].classList.add('active');
      };
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) setActive(en.target.id);
        });
      }, { rootMargin: '-12% 0px -72% 0px', threshold: 0 });
      Object.keys(byId).forEach(function (id) { spy.observe(document.getElementById(id)); });
      var first = document.querySelector('.doc h2[id]');
      if (first) setActive(first.id);
    }

    /* 首页粒子地形 */
    initField();
  });
})();