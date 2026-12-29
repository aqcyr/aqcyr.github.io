/*
 * AQ Bot SDK v1.0.0
 * 受保护网站（A 站）接入脚本。
 *
 * 用法：
 *   <script src="https://aq.xn--yus296h.ltd/sdk/aqbot.js"></script>
 *   <script>
 *     // 发起验证
 *     AQ.verify({ product: 'auto', siteKey: 'my-site' });
 *     // 页面加载时处理返回票据
 *     AQ.handleReturn({
 *       onPass: function (payload, info) { console.log('通过', payload, info); },
 *       onFail: function (reason) { console.log('失败', reason); }
 *     });
 *   </script>
 */
(function (global) {
  'use strict';

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var PRODUCTS = [
    { id: 1, slug: 'slide',  name: '水平滑动' },
    { id: 2, slug: 'rotate', name: '滑动 · 旋转' },
    { id: 3, slug: 'flip',   name: '滑动 · 旋转 · 翻转' },
    { id: 4, slug: 'drag',   name: '自由拖动' }
  ];
  var STYLES = ['oil', 'ink', 'geo', 'abstract'];
  var GEOMETRY = { W: 880, H: 480, S: 120, xStart: 0.12, xEnd: 0.88, tolP: 0.014, tolRot: 7, tolPx: 15 };

  var base = 'https://aq.xn--yus296h.ltd';
  try {
    var cs = document.currentScript;
    if (cs && cs.src) base = new URL(cs.src, location.href).origin;
  } catch (e) {}

  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function xorshift32(s) {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;  s >>>= 0;
    return s >>> 0;
  }

  function makeRng(seedStr) {
    var s = fnv1a(String(seedStr)) || 0x9e3779b9;
    return function () {
      s = xorshift32(s) || 0x9e3779b9;
      return s / 4294967296;
    };
  }

  function validateCk(ck) {
    return typeof ck === 'string' && /^[A-Za-z0-9]{8,16}$/.test(ck);
  }

  function genCk(len) {
    len = len || 12;
    var out = '';
    var buf = null;
    try {
      if (global.crypto && global.crypto.getRandomValues) {
        buf = new Uint32Array(len);
        global.crypto.getRandomValues(buf);
      }
    } catch (e) { buf = null; }
    for (var i = 0; i < len; i++) {
      var v = buf ? buf[i] : Math.floor(Math.random() * 4294967296);
      out += ALPHABET[v % ALPHABET.length];
    }
    return out;
  }

  function normalizeProduct(v) {
    if (v === undefined || v === null || v === '' || v === 'auto' || v === 'random') return 'auto';
    var s = String(v).toLowerCase().trim();
    for (var i = 0; i < PRODUCTS.length; i++) {
      if (s === String(PRODUCTS[i].id) || s === 'p' + PRODUCTS[i].id || s === PRODUCTS[i].slug) return PRODUCTS[i].id;
    }
    return 'auto';
  }

  function getCookie(name) {
    var key = name + '=';
    var parts = (document.cookie || '').split(';');
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/^\s+/, '');
      if (s.indexOf(key) === 0) {
        try { return decodeURIComponent(s.slice(key.length)); } catch (e) { return s.slice(key.length); }
      }
    }
    return '';
  }

  function setCookie(name, value, maxAge) {
    var c = name + '=' + encodeURIComponent(value) + '; path=/; max-age=' + (maxAge === undefined ? 600 : maxAge) + '; SameSite=Lax';
    if (location.protocol === 'https:') c += '; Secure';
    document.cookie = c;
  }

  /* ---------- SHA-256（同步，纯 JS） ---------- */
  var sha256Hex = (function () {
    var K = [], H0 = [];
    (function () {
      var comp = {}, n = 0;
      for (var c = 2; n < 64; c++) {
        if (!comp[c]) {
          for (var i = c * c; i < 400; i += c) comp[i] = 1;
          H0[n] = (Math.pow(c, 0.5) * 4294967296) | 0;
          K[n++] = (Math.pow(c, 1 / 3) * 4294967296) | 0;
        }
      }
    })();
    function rr(x, n) { return (x >>> n) | (x << (32 - n)); }
    return function (str) {
      str = unescape(encodeURIComponent(String(str)));
      var bytes = [], i;
      for (i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i));
      var bitLen = bytes.length * 8;
      bytes.push(0x80);
      while (bytes.length % 64 !== 56) bytes.push(0);
      var hi = Math.floor(bitLen / 4294967296);
      bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
      bytes.push((bitLen >>> 24) & 255, (bitLen >>> 16) & 255, (bitLen >>> 8) & 255, bitLen & 255);
      var H = H0.slice(0), W = new Array(64);
      for (var off = 0; off < bytes.length; off += 64) {
        for (i = 0; i < 16; i++) {
          W[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) |
                 (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
        }
        for (i = 16; i < 64; i++) {
          var s0 = rr(W[i - 15], 7) ^ rr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
          var s1 = rr(W[i - 2], 17) ^ rr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
          W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
        }
        var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
        for (i = 0; i < 64; i++) {
          var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
          var ch = (e & f) ^ (~e & g);
          var t1 = (h + S1 + ch + K[i] + W[i]) | 0;
          var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
          var maj = (a & b) ^ (a & c) ^ (b & c);
          var t2 = (S0 + maj) | 0;
          h = g; g = f; f = e; e = (d + t1) | 0;
          d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
        H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
      }
      var out = '';
      for (i = 0; i < 8; i++) out += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8);
      return out;
    };
  })();

  function b64urlDecode(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    return decodeURIComponent(escape(bin));
  }

  function ticketSig(body, ck) {
    return sha256Hex(body + '|' + ck + '|aqbot.ticket.v1').slice(0, 32);
  }

  /* ---------- 由 CK 反推目标，复验坐标 ---------- */
  function deriveTarget(ck, product) {
    product = Number(product) || 1;
    var W = GEOMETRY.W, H = GEOMETRY.H, S = GEOMETRY.S;
    var rand = makeRng(ck + '|p' + product + '|geom');
    var styleIdx = Math.min(3, Math.floor(rand() * 4));
    var t = {
      ck: ck, product: product, W: W, H: H, S: S,
      style: STYLES[styleIdx],
      shapeSeed: Math.floor(rand() * 16),
      tolP: GEOMETRY.tolP, tolRot: GEOMETRY.tolRot, tolPx: GEOMETRY.tolPx
    };
    if (product === 4) {
      t.hx = 0.22 + rand() * 0.44;
      t.hy = 0.24 + rand() * 0.46;
      t.rot = 0;
      t.flipAtTarget = { h: false, v: false };
      t.flipEvents = [];
      t.pTarget = null;
      t.turns = 0;
      t.xStart = 0.82;
      t.startY = 0.82;
      t.xEnd = 0.82;
    } else {
      t.xStart = GEOMETRY.xStart;
      t.xEnd = GEOMETRY.xEnd;
      t.hx = 0.28 + rand() * 0.44;
      t.hy = 0.30 + rand() * 0.40;
      t.pTarget = (t.hx - t.xStart) / (t.xEnd - t.xStart);
      t.turns = 1;
      t.flipEvents = [];
      t.rot = product >= 2 ? t.pTarget * 360 * t.turns : 0;
      if (product === 3) {
        var n = 2 + Math.floor(rand() * 2);
        for (var i = 0; i < n; i++) {
          t.flipEvents.push({ p: 0.1 + rand() * 0.8, axis: rand() < 0.5 ? 'h' : 'v' });
        }
        t.flipEvents.sort(function (a, b) { return a.p - b.p; });
      }
      var h = false, v = false;
      for (var k = 0; k < t.flipEvents.length; k++) {
        if (t.pTarget > t.flipEvents[k].p) {
          if (t.flipEvents[k].axis === 'h') h = !h; else v = !v;
        }
      }
      t.flipAtTarget = { h: h, v: v };
    }
    return t;
  }

  function angleDiff(a, b) {
    var d = Math.abs((a - b) % 360);
    if (d > 180) d = 360 - d;
    return d;
  }

  function checkAnswer(t, ans) {
    if (!t || !ans) return false;
    if (t.product === 4 || t.pTarget === null) {
      return Math.abs(ans.nx - t.hx) * t.W <= t.tolPx &&
             Math.abs(ans.ny - t.hy) * t.H <= t.tolPx;
    }
    if (ans.p === null || ans.p === undefined) ans.p = (ans.nx - t.xStart) / (t.xEnd - t.xStart);
    if (Math.abs(ans.p - t.pTarget) > t.tolP) return false;
    if (t.product >= 2 && angleDiff(ans.rot || 0, t.rot) > t.tolRot) return false;
    if (t.product === 3) {
      if (!!ans.flipH !== !!t.flipAtTarget.h) return false;
      if (!!ans.flipV !== !!t.flipAtTarget.v) return false;
    }
    return true;
  }

  function parseTicket(ticket, ck) {
    if (!ticket || !ck) return null;
    var parts = String(ticket).split('.');
    if (parts.length !== 2) return null;
    if (ticketSig(parts[0], ck) !== parts[1]) return null;
    try {
      var payload = JSON.parse(b64urlDecode(parts[0]));
      if (!payload || payload.ck !== ck) return null;
      return payload;
    } catch (e) { return null; }
  }

  /* ---------- 对外接口 ---------- */
  function verify(opts) {
    opts = opts || {};
    var product = normalizeProduct(opts.product);
    var ck = (opts.ck && validateCk(opts.ck)) ? opts.ck : genCk(opts.ckLength || 12);
    var returnUrl = opts.returnUrl || location.href;
    try {
      var ru = new URL(returnUrl, location.href);
      ru.searchParams.delete('aq_ticket');
      ru.hash = '';
      returnUrl = ru.toString();
    } catch (e) {}

    setCookie('aq_ck', ck, 1800);
    setCookie('aq_return', returnUrl, 1800);
    setCookie('aq_product', String(product), 1800);
    if (opts.siteKey) setCookie('aq_site', opts.siteKey, 1800);

    var q = new URLSearchParams();
    q.set('ck', ck);
    q.set('product', String(product));
    q.set('return', returnUrl);
    if (opts.siteKey) q.set('site', opts.siteKey);
    var url = base + '/api/?' + q.toString();

    if (typeof opts.onBeforeRedirect === 'function') opts.onBeforeRedirect(url, ck);
    if (opts.redirect === false) return { url: url, ck: ck };
    location.href = url;
    return { url: url, ck: ck };
  }

  function handleReturn(opts) {
    opts = opts || {};
    var q = new URLSearchParams(location.search);
    var ticket = q.get('aq_ticket');
    if (!ticket) {
      if (typeof opts.onNone === 'function') opts.onNone();
      return null;
    }

    var ck = opts.ck || getCookie('aq_ck') || '';
    var payload = parseTicket(ticket, ck);
    var target = null;
    var ok = false;

    if (payload && validateCk(ck)) {
      var age = Date.now() - Number(payload.t || 0);
      target = deriveTarget(ck, payload.p);
      var ans = {
        nx: payload.x,
        ny: payload.y,
        p: payload.s,
        rot: payload.r,
        flipH: !!(payload.f & 1),
        flipV: !!(payload.f & 2)
      };
      ok = age >= 0 && age <= 600000 && checkAnswer(target, ans);
    }

    // 清理地址栏中的票据
    q.delete('aq_ticket');
    var clean = location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash;
    try { history.replaceState(null, '', clean); } catch (e) {}

    if (!ok) {
      if (typeof opts.onFail === 'function') opts.onFail(payload ? 'invalid' : 'signature');
      return null;
    }

    setCookie('aq_ck', '', 0);
    var result = { ticket: ticket, payload: payload, target: target, coords: { x: payload.x, y: payload.y } };
    if (typeof opts.onPass === 'function') opts.onPass(payload, result);
    return result;
  }

  var AQ = {
    version: '1.0.0',
    base: base,
    products: PRODUCTS,
    styles: STYLES,
    validateCk: validateCk,
    genCk: genCk,
    verify: verify,
    handleReturn: handleReturn
  };

  global.AQ = AQ;
  if (typeof module !== 'undefined' && module.exports) module.exports = AQ;
})(typeof window !== 'undefined' ? window : globalThis);
