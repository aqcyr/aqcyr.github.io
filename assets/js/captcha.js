/*
 * AQ Challenge — 验证码交互引擎
 * 依赖 aq-core.js 与 art.js。
 * 支持产品 1~4：滑动 / 滑动+旋转 / 滑动+旋转+翻转 / 自由拖动
 */
(function (global) {
  'use strict';

  var core = global.AQCore;
  var art = global.AQArt;
  var TAU = Math.PI * 2;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function Challenge(root, opts) {
    opts = opts || {};
    this.root = root;
    this.product = Number(opts.product) || 1;
    this.ck = opts.ck;
    this.returnUrl = opts.returnUrl || '';
    this.onNew = typeof opts.onNew === 'function' ? opts.onNew : null;
    this.target = core.deriveTarget(this.ck, this.product);
    this.W = this.target.W;
    this.H = this.target.H;
    this.state = 'idle';
    this.p = 0;
    this.x = 0;
    this.y = 0;
    this.rot = 0;
    this.flipH = false;
    this.flipV = false;
    this.dragging = false;
    this.attempts = [];
    this.coords = null;
    this.tel = this.newTelemetry();
    this.render();
    this.setupCanvas();
    this.bind();
    this.reset();
  }

  Challenge.prototype.newTelemetry = function () {
    var env = 0;
    try { if (navigator.webdriver) env += 45; } catch (e) {}
    var ua = (navigator.userAgent || '');
    if (/headless|phantomjs|puppeteer|playwright|selenium|webdriver/i.test(ua)) env += 55;
    if (!navigator.languages || navigator.languages.length === 0) env += 15;
    try { if (screen && (screen.width < 200 || screen.height < 200)) env += 25; } catch (e) {}
    return {
      env: env,
      trusted: true,
      keyboard: false,
      downs: 0,
      moves: 0,
      ups: 0,
      firstDownT: 0,
      lastUpT: 0,
      pSteps: [],
      path: []
    };
  };

  Challenge.prototype.render = function () {
    var t = this.target;
    var p = this.product;
    var hint = p === 4
      ? '按住图块，将其拖入画面缺口'
      : (p === 1
        ? '向右拖动滑块，使拼图与缺口完全吻合'
        : (p === 2
          ? '拖动滑块，同时对准位置与角度'
          : '拖动滑块，留意路径中的翻转与角度'));
    var shortCk = this.ck.length > 10 ? this.ck.slice(0, 5) + '…' + this.ck.slice(-4) : this.ck;

    var sliderHtml = p === 4 ? (
      '<div class="drag-hint">' + esc(hint) + '</div>'
    ) : (
      '<div class="slider" id="aq-slider">' +
        '<div class="slider-fill" id="aq-fill"></div>' +
        '<div class="slider-text" id="aq-slider-text">' + esc(hint) + '</div>' +
        '<div class="slider-thumb" id="aq-thumb" role="slider" tabindex="0" aria-label="拖动滑块" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
          '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
            '<path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
          '</svg>' +
        '</div>' +
      '</div>'
    );

    var idx = p < 10 ? '0' + p : String(p);
    this.root.innerHTML = [
      '<div class="challenge-shell">',
        '<div class="challenge-head">',
          '<div class="challenge-title">',
            '<span class="challenge-index" aria-hidden="true">' + idx + '</span>',
            '<div>',
              '<span class="kicker">Verify · 人机验证</span>',
              '<h1>' + esc(core.PRODUCTS[p - 1].name) + '</h1>',
            '</div>',
          '</div>',
          '<div class="challenge-meta">',
            '<span class="chip chip-gold">' + esc(t.styleName) + '</span>',
            '<span class="chip">CK ' + esc(shortCk) + '</span>',
          '</div>',
        '</div>',
        '<div class="stage-frame">',
          '<div class="stage" id="aq-stage"' + (p === 4 ? ' tabindex="0" role="application" aria-label="按住图块拖入缺口，或使用方向键移动图块"' : '') + '>',
            '<canvas id="aq-scene" width="' + this.W + '" height="' + this.H + '"></canvas>',
            '<canvas id="aq-piece" width="' + this.W + '" height="' + this.H + '"></canvas>',
          '</div>',
        '</div>',
        sliderHtml,
        '<div class="challenge-actions">',
          '<button type="button" class="btn btn-primary" id="aq-submit">验证并继续</button>',
          '<button type="button" class="btn btn-ghost" id="aq-new" title="换一个随机校验码">换一题</button>',
          '<button type="button" class="btn btn-ghost" id="aq-reset">重置</button>',
        '</div>',
        '<div class="aq-toast" id="aq-toast" role="status" aria-live="polite"></div>',
        '<div class="aq-overlay" id="aq-overlay">',
          '<div class="aq-overlay-inner">',
            '<div class="spinner"></div>',
            '<div class="aq-overlay-title" id="aq-overlay-title"></div>',
            '<div class="aq-overlay-sub" id="aq-overlay-sub"></div>',
          '</div>',
        '</div>',
      '</div>'
    ].join('');

    this.el = {
      stage: this.root.querySelector('#aq-stage'),
      scene: this.root.querySelector('#aq-scene'),
      piece: this.root.querySelector('#aq-piece'),
      slider: this.root.querySelector('#aq-slider'),
      fill: this.root.querySelector('#aq-fill'),
      thumb: this.root.querySelector('#aq-thumb'),
      submit: this.root.querySelector('#aq-submit'),
      reset: this.root.querySelector('#aq-reset'),
      newBtn: this.root.querySelector('#aq-new'),
      toast: this.root.querySelector('#aq-toast'),
      overlay: this.root.querySelector('#aq-overlay'),
      overlayTitle: this.root.querySelector('#aq-overlay-title'),
      overlaySub: this.root.querySelector('#aq-overlay-sub')
    };
  };

  Challenge.prototype.tracePiece = function (g, S) {
    var h = S / 2;
    var seed = this.target.shapeSeed;
    var edges = [
      { a: [-h, -h], b: [h, -h], n: [0, -1] },
      { a: [h, -h], b: [h, h], n: [1, 0] },
      { a: [h, h], b: [-h, h], n: [0, 1] },
      { a: [-h, h], b: [-h, -h], n: [-1, 0] }
    ];
    g.beginPath();
    g.moveTo(edges[0].a[0], edges[0].a[1]);
    for (var e = 0; e < 4; e++) {
      var ed = edges[e];
      var ux = (ed.b[0] - ed.a[0]) / S;
      var uy = (ed.b[1] - ed.a[1]) / S;
      var nx = ed.n[0];
      var ny = ed.n[1];
      var out = ((seed >> e) & 1) ? 1 : -1;
      var P = function (u, v) {
        return [
          ed.a[0] + ux * S * u + nx * S * v * out,
          ed.a[1] + uy * S * u + ny * S * v * out
        ];
      };
      var p1 = P(0.38, 0), p2 = P(0.62, 0);
      var c1 = P(0.40, 0.08), c2 = P(0.34, 0.20), c3 = P(0.50, 0.20);
      var c4 = P(0.66, 0.20), c5 = P(0.60, 0.08);
      g.lineTo(p1[0], p1[1]);
      g.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], c3[0], c3[1]);
      g.bezierCurveTo(c4[0], c4[1], c5[0], c5[1], p2[0], p2[1]);
      g.lineTo(ed.b[0], ed.b[1]);
    }
    g.closePath();
  };

  Challenge.prototype.setupCanvas = function () {
    var t = this.target;
    var W = this.W, H = this.H;
    var sctx = this.el.scene.getContext('2d');
    var src = document.createElement('canvas');
    src.width = W;
    src.height = H;
    var R = core.makeRng(t.artSeed);
    art.paint(src.getContext('2d'), W, H, t.style, R);
    sctx.drawImage(src, 0, 0);
    this.sctx = sctx;
    this.source = src;

    // 挖出缺口
    sctx.save();
    sctx.translate(t.hx * W, t.hy * H);
    if (t.rot) sctx.rotate(t.rot * Math.PI / 180);
    sctx.scale(t.flipAtTarget.h ? -1 : 1, t.flipAtTarget.v ? -1 : 1);
    sctx.globalCompositeOperation = 'destination-out';
    this.tracePiece(sctx, t.S);
    sctx.fillStyle = '#000';
    sctx.fill();
    sctx.restore();

    // 缺口描边
    sctx.save();
    sctx.translate(t.hx * W, t.hy * H);
    if (t.rot) sctx.rotate(t.rot * Math.PI / 180);
    sctx.scale(t.flipAtTarget.h ? -1 : 1, t.flipAtTarget.v ? -1 : 1);
    this.tracePiece(sctx, t.S);
    sctx.lineJoin = 'round';
    sctx.strokeStyle = 'rgba(4,6,10,0.38)';
    sctx.lineWidth = 9;
    sctx.stroke();
    sctx.strokeStyle = 'rgba(255,255,255,0.34)';
    sctx.lineWidth = 1.5;
    sctx.stroke();
    sctx.restore();

    // 制作图块裁片
    var C = Math.ceil(t.S * 1.7);
    var crop = document.createElement('canvas');
    crop.width = C;
    crop.height = C;
    var cg = crop.getContext('2d');
    cg.save();
    cg.translate(C / 2, C / 2);
    this.tracePiece(cg, t.S);
    cg.clip();
    cg.drawImage(src, C / 2 - t.hx * W, C / 2 - t.hy * H);
    cg.restore();
    cg.save();
    cg.translate(C / 2, C / 2);
    this.tracePiece(cg, t.S);
    cg.lineJoin = 'round';
    cg.strokeStyle = 'rgba(6,8,12,0.5)';
    cg.lineWidth = 6;
    cg.stroke();
    cg.strokeStyle = 'rgba(255,255,255,0.92)';
    cg.lineWidth = 2.5;
    cg.stroke();
    cg.restore();
    this.crop = crop;
    this.pctx = this.el.piece.getContext('2d');
  };

  Challenge.prototype.drawPiece = function () {
    var g = this.pctx;
    if (!g) return;
    g.clearRect(0, 0, this.W, this.H);
    g.save();
    g.translate(this.x, this.y);
    if (this.rot) g.rotate(this.rot * Math.PI / 180);
    g.scale(this.flipH ? -1 : 1, this.flipV ? -1 : 1);
    g.shadowColor = 'rgba(0,0,0,0.5)';
    g.shadowBlur = 20;
    g.shadowOffsetY = 8;
    g.drawImage(this.crop, -this.crop.width / 2, -this.crop.height / 2);
    g.restore();
  };

  Challenge.prototype.updateThumb = function () {
    if (!this.el.thumb || !this.el.slider) return;
    var max = Math.max(1, this.el.slider.clientWidth - this.el.thumb.offsetWidth - 8);
    this.el.thumb.style.transform = 'translateX(' + (this.p * max) + 'px)';
    this.el.thumb.setAttribute('aria-valuenow', String(Math.round(this.p * 100)));
    if (this.el.fill) this.el.fill.style.width = (this.p * 100) + '%';
  };

  Challenge.prototype.applyP = function (p) {
    p = Math.max(0, Math.min(1, p));
    var t = this.target;
    this.p = p;
    this.x = (t.xStart + (t.xEnd - t.xStart) * p) * this.W;
    this.y = t.hy * this.H;
    this.rot = this.product >= 2 ? p * 360 * t.turns : 0;
    if (this.product === 3) {
      var f = core.flipStateAt(t.flipEvents, p);
      this.flipH = f.h;
      this.flipV = f.v;
    } else {
      this.flipH = false;
      this.flipV = false;
    }
    this.updateThumb();
    this.drawPiece();
  };

  Challenge.prototype.reset = function () {
    var t = this.target;
    if (this.product === 4) {
      this.x = t.xStart * this.W;
      this.y = t.startY * this.H;
      this.rot = 0;
      this.flipH = false;
      this.flipV = false;
      this.p = 0;
    } else {
      this.applyP(0);
    }
    this.drawPiece();
    if (this.el && this.el.toast) {
      this.el.toast.className = 'aq-toast';
      this.el.toast.textContent = '';
    }
    if (this.el && this.el.stage) this.el.stage.classList.remove('shake', 'passed');
  };

  Challenge.prototype.answer = function () {
    return {
      nx: this.x / this.W,
      ny: this.y / this.H,
      p: this.product === 4 ? null : this.p,
      rot: this.rot,
      flipH: this.flipH,
      flipV: this.flipV
    };
  };

  Challenge.prototype.recordCoords = function (ans, ok) {
    var coords = {
      ck: this.ck,
      product: this.product,
      style: this.target.style,
      x: Math.round(ans.nx * 10000) / 10000,
      y: Math.round(ans.ny * 10000) / 10000,
      p: ans.p === null ? null : Math.round(ans.p * 10000) / 10000,
      rot: Math.round(this.rot * 10) / 10,
      flipH: !!this.flipH,
      flipV: !!this.flipV,
      ok: !!ok,
      t: Date.now()
    };
    try { localStorage.setItem('aq_coords_' + this.ck, JSON.stringify(coords)); } catch (e) {}
    try {
      var log = JSON.parse(localStorage.getItem('aq_coords_log') || '[]');
      if (!Array.isArray(log)) log = [];
      log.push(coords);
      if (log.length > 20) log = log.slice(-20);
      localStorage.setItem('aq_coords_log', JSON.stringify(log));
    } catch (e) {}
    core.setCookie('aq_coords', JSON.stringify({ ck: this.ck, x: coords.x, y: coords.y, rot: coords.rot, ok: coords.ok }), 600);
    this.coords = coords;
    return coords;
  };

  Challenge.prototype.toast = function (msg, isError) {
    var el = this.el.toast;
    el.textContent = msg;
    el.className = 'aq-toast visible' + (isError ? ' error' : '');
    var self = this;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(function () { el.className = 'aq-toast'; }, 2400);
  };

  Challenge.prototype.showOverlay = function (title, sub) {
    this.el.overlay.className = 'aq-overlay visible';
    this.el.overlayTitle.textContent = title;
    this.el.overlaySub.textContent = sub;
  };

  Challenge.prototype.showSuccess = function (ticket, payload) {
    var el = this.el.overlay;
    el.className = 'aq-overlay visible success';
    el.innerHTML = '<div class="aq-overlay-inner">' +
      '<div class="success-mark"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
      '<div class="aq-overlay-title">验证通过</div>' +
      '<div class="aq-overlay-sub">坐标已载入并通过随机码校验，未检测到自动化行为。</div>' +
      '<div class="coord-grid">' +
        '<div class="coord-cell"><span>X</span><b>' + payload.x + '</b></div>' +
        '<div class="coord-cell"><span>Y</span><b>' + payload.y + '</b></div>' +
        '<div class="coord-cell"><span>ROT</span><b>' + payload.r + '°</b></div>' +
      '</div>' +
      '<div class="ticket-box"><span>验证票据</span>' + esc(ticket) + '</div>' +
      '<div class="overlay-actions">' +
        '<button type="button" class="btn btn-primary" id="aq-again">再验一次</button>' +
        '<a class="btn btn-ghost" href="/">返回首页</a>' +
      '</div>' +
    '</div>';
    var again = document.getElementById('aq-again');
    var self = this;
    if (again) again.addEventListener('click', function () { self.newQuestion(); });
  };

  Challenge.prototype.newQuestion = function () {
    if (this.onNew) { this.onNew(this); return; }
    var nck = core.genCk(12);
    core.setCookie('aq_ck', nck, 1800);
    var p = new URLSearchParams();
    p.set('ck', nck);
    p.set('product', String(this.product));
    if (this.returnUrl) p.set('return', this.returnUrl);
    var site = core.getCookie('aq_site');
    if (site) p.set('site', site);
    location.replace('/api/?' + p.toString());
  };

  Challenge.prototype.botScore = function (now) {
    var t = this.tel;
    var score = t.env;
    if (!t.trusted) score += 100;
    if (t.downs === 0) score += 65;
    var dur = t.firstDownT ? (now - t.firstDownT) : 0;
    if (!t.keyboard) {
      if (dur > 0 && dur < 180) score += 50;
      else if (dur > 0 && dur < 400) score += 20;
    }
    if (t.moves < 2) score += 30;
    else if (t.moves < 4) score += 10;

    if (this.product !== 4) {
      if (t.pSteps.length && t.pSteps.length <= 2) {
        if (Math.abs(t.pSteps[0]) > 0.25) score += 25;
      }
      if (!t.keyboard && t.pSteps.length >= 4) {
        var min = Infinity, max = 0, sum = 0, i;
        for (i = 0; i < t.pSteps.length; i++) {
          var d = Math.abs(t.pSteps[i]);
          if (d < min) min = d;
          if (d > max) max = d;
          sum += d;
        }
        var mean = sum / t.pSteps.length;
        if (mean > 0.004 && (max - min) / mean < 0.08) score += 35;
      }
    } else if (t.path.length >= 5) {
      var p0 = t.path[0], p1 = t.path[t.path.length - 1];
      var dx = p1.x - p0.x, dy = p1.y - p0.y;
      var len = Math.hypot(dx, dy);
      var pathDur = p1.t - p0.t;
      if (len > 40) {
        var maxDev = 0;
        for (var j = 1; j < t.path.length - 1; j++) {
          var dev = Math.abs((t.path[j].x - p0.x) * dy - (t.path[j].y - p0.y) * dx) / len;
          if (dev > maxDev) maxDev = dev;
        }
        if (maxDev < 1.2 && pathDur < 450) score += 30;
      }
    }

    var recent = 0;
    for (var k = 0; k < this.attempts.length; k++) {
      if (now - this.attempts[k].t < 4000) recent++;
    }
    if (recent >= 2) score += 20;
    return score;
  };

  Challenge.prototype.onPass = function (ans) {
    var t = this.target;
    var self = this;
    var payload = {
      v: 1,
      ck: this.ck,
      p: this.product,
      x: Math.round(ans.nx * 10000) / 10000,
      y: Math.round(ans.ny * 10000) / 10000,
      s: this.product === 4 ? null : Math.round(this.p * 10000) / 10000,
      r: Math.round(this.rot * 10) / 10,
      f: (this.flipH ? 1 : 0) | (this.flipV ? 2 : 0),
      st: t.style,
      t: Date.now(),
      n: core.randomNonce(8)
    };
    var ticket = core.createTicket(payload, this.ck);
    core.setCookie('aq_pass', this.ck, 600);

    setTimeout(function () {
      if (self.returnUrl) {
        var u = null;
        try { u = new URL(self.returnUrl, location.href); } catch (e) { u = null; }
        if (u && (u.protocol === 'http:' || u.protocol === 'https:')) {
          u.searchParams.set('aq_ticket', ticket);
          location.replace(u.toString());
          return;
        }
      }
      self.showSuccess(ticket, payload);
    }, 750);
  };

  Challenge.prototype.submit = function () {
    if (this.state !== 'idle') return;
    // CK 绑定校验：提交时再次核对地址栏中的 ck 是否仍为本题绑定的 CK；
    // 若被改写，则作废本次提交，回到原始 CK 的题目重新验证。
    var locCk = '';
    try { locCk = (new URLSearchParams(location.search).get('ck') || '').trim(); } catch (e) {}
    if (locCk && locCk !== this.ck) {
      this.state = 'fail';
      this.toast('校验码已变更，正在重新载入验证', true);
      var self1 = this;
      setTimeout(function () {
        var p = new URLSearchParams(location.search);
        p.set('ck', self1.ck);
        location.replace(location.pathname + '?' + p.toString());
      }, 420);
      return;
    }
    if (this.tel.trusted && this.tel.downs === 0) {
      var self0 = this;
      this.el.stage.classList.add('shake');
      setTimeout(function () { self0.el.stage.classList.remove('shake'); }, 520);
      this.toast(this.product === 4 ? '请先按住图块，将它拖入缺口' : '请先拖动滑块完成拼图', true);
      return;
    }
    var now = performance.now();
    var score = this.botScore(now);

    if (score >= 60) {
      this.state = 'bot';
      this.showOverlay('检测到自动化特征', '正在跳转拦截页面…');
      setTimeout(function () { location.replace('/404.html'); }, 420);
      return;
    }

    var ans = this.answer();
    var ok = core.checkAnswer(this.target, ans);
    this.recordCoords(ans, ok);

    if (ok) {
      this.state = 'pass';
      this.el.stage.classList.add('passed');
      this.showOverlay('验证通过', '坐标已载入并通过校验。');
      this.onPass(ans);
    } else {
      this.state = 'fail';
      this.attempts.push({ t: now });
      this.el.stage.classList.add('shake');
      this.toast('未能与缺口完全吻合，请再试一次', true);
      var self = this;
      setTimeout(function () {
        if (self.state === 'fail') {
          self.state = 'idle';
          self.el.stage.classList.remove('shake');
          self.reset();
        }
      }, 700);
    }
  };

  Challenge.prototype.bind = function () {
    var self = this;
    this.el.submit.addEventListener('click', function (e) {
      if (!e.isTrusted) self.tel.trusted = false;
      self.submit();
    });
    this.el.reset.addEventListener('click', function () {
      if (self.state !== 'idle') return;
      self.reset();
      self.toast('已重置');
    });
    if (this.el.newBtn) {
      this.el.newBtn.addEventListener('click', function () {
        self.newQuestion();
      });
    }
    window.addEventListener('resize', function () { self.updateThumb(); });

    if (this.product === 4) this.bindDrag();
    else this.bindSlider();
  };

  Challenge.prototype.bindSlider = function () {
    var self = this;
    var thumb = this.el.thumb;
    var slider = this.el.slider;
    var pid = null;

    function pFrom(clientX) {
      var r = slider.getBoundingClientRect();
      var tw = thumb.offsetWidth;
      var usable = Math.max(1, r.width - tw - 8);
      return Math.max(0, Math.min(1, (clientX - r.left - 4 - tw / 2) / usable));
    }

    thumb.addEventListener('pointerdown', function (e) {
      if (self.state !== 'idle') return;
      if (!e.isTrusted) self.tel.trusted = false;
      e.preventDefault();
      pid = e.pointerId;
      self.dragging = true;
      self.tel.downs++;
      self.tel.firstDownT = performance.now();
      self.tel.pSteps = [];
      self.tel.path = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
      slider.classList.add('dragging');
      try { thumb.setPointerCapture(pid); } catch (err) {}
      self.applyP(pFrom(e.clientX));
    });

    // 键盘操作：← → 微调 1%，Shift 加速 5%，Home / End 直达两端，Enter 提交
    thumb.addEventListener('keydown', function (e) {
      if (self.state !== 'idle') return;
      var step = e.shiftKey ? 0.05 : 0.01;
      var delta;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = step;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -step;
      else if (e.key === 'Home') delta = -self.p;
      else if (e.key === 'End') delta = 1 - self.p;
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); self.submit(); return; }
      else return;
      e.preventDefault();
      if (!e.isTrusted) self.tel.trusted = false;
      self.tel.keyboard = true;
      if (self.tel.downs === 0) self.tel.firstDownT = performance.now();
      self.tel.downs++;
      self.tel.moves++;
      self.tel.ups++;
      self.tel.pSteps.push(delta);
      self.applyP(self.p + delta);
    });

    window.addEventListener('pointermove', function (e) {
      if (!self.dragging || e.pointerId !== pid || self.state !== 'idle') return;
      if (!e.isTrusted) self.tel.trusted = false;
      e.preventDefault();
      var prev = self.p;
      var np = pFrom(e.clientX);
      self.tel.moves++;
      self.tel.pSteps.push(np - prev);
      self.tel.path.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      self.applyP(np);
    });

    function endDrag(e) {
      if (!self.dragging || e.pointerId !== pid) return;
      if (!e.isTrusted) self.tel.trusted = false;
      self.dragging = false;
      pid = null;
      slider.classList.remove('dragging');
      self.tel.ups++;
      self.tel.lastUpT = performance.now();
    }
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  };

  Challenge.prototype.bindDrag = function () {
    var self = this;
    var stage = this.el.stage;
    var pid = null;
    var grabDX = 0, grabDY = 0;

    function toImg(clientX, clientY) {
      var r = stage.getBoundingClientRect();
      return [
        (clientX - r.left) / r.width * self.W,
        (clientY - r.top) / r.height * self.H
      ];
    }

    stage.addEventListener('pointerdown', function (e) {
      if (self.state !== 'idle') return;
      if (!e.isTrusted) self.tel.trusted = false;
      var pt = toImg(e.clientX, e.clientY);
      var d = Math.hypot(pt[0] - self.x, pt[1] - self.y);
      if (d > self.target.S * 1.5) return;
      e.preventDefault();
      pid = e.pointerId;
      self.dragging = true;
      self.tel.downs++;
      self.tel.firstDownT = performance.now();
      self.tel.path = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
      grabDX = self.x - pt[0];
      grabDY = self.y - pt[1];
      stage.classList.add('dragging');
      try { stage.setPointerCapture(pid); } catch (err) {}
    });

    // 键盘操作：方向键移动图块（Shift 加速），Enter 提交
    stage.addEventListener('keydown', function (e) {
      if (self.state !== 'idle') return;
      var step = e.shiftKey ? 18 : 6;
      var dx = 0, dy = 0;
      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); self.submit(); return; }
      else return;
      e.preventDefault();
      if (!e.isTrusted) self.tel.trusted = false;
      self.tel.keyboard = true;
      if (self.tel.downs === 0) self.tel.firstDownT = performance.now();
      self.tel.downs++;
      self.tel.moves++;
      self.tel.ups++;
      var margin = self.target.S * 0.55;
      self.x = Math.max(margin, Math.min(self.W - margin, self.x + dx));
      self.y = Math.max(margin, Math.min(self.H - margin, self.y + dy));
      self.drawPiece();
    });

    window.addEventListener('pointermove', function (e) {
      if (!self.dragging || e.pointerId !== pid || self.state !== 'idle') return;
      if (!e.isTrusted) self.tel.trusted = false;
      e.preventDefault();
      var pt = toImg(e.clientX, e.clientY);
      var margin = self.target.S * 0.55;
      self.x = Math.max(margin, Math.min(self.W - margin, pt[0] + grabDX));
      self.y = Math.max(margin, Math.min(self.H - margin, pt[1] + grabDY));
      self.tel.moves++;
      self.tel.path.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      self.drawPiece();
    });

    function endDrag(e) {
      if (!self.dragging || e.pointerId !== pid) return;
      if (!e.isTrusted) self.tel.trusted = false;
      self.dragging = false;
      pid = null;
      stage.classList.remove('dragging');
      self.tel.ups++;
      self.tel.lastUpT = performance.now();
    }
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  };

  function mount(root, opts) {
    return new Challenge(root, opts);
  }

  global.AQChallenge = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
