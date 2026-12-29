/*
 * AQ Captcha Core
 * 随机码(CK) -> 确定性随机 -> 产品/画风/缺口坐标/旋转/翻转 推导 与 校验
 * 无任何外部依赖，可在浏览器与测试环境（Node）中运行。
 */
(function (global) {
  'use strict';

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  var PRODUCTS = [
    { id: 1, slug: 'slide',  name: '水平滑动',          short: '滑动拼图', desc: '推动下方滑动条，图块同步水平运动，使画面缺口完整。' },
    { id: 2, slug: 'rotate', name: '滑动 · 旋转',       short: '旋转拼图', desc: '推动滑动条，图块同步水平运动并旋转，需同时对准位置与角度。' },
    { id: 3, slug: 'flip',   name: '滑动 · 旋转 · 翻转', short: '翻转拼图', desc: '图块移动与旋转的同时在路径上不定期翻转，需同时对准位置、角度与朝向。' },
    { id: 4, slug: 'drag',   name: '自由拖动',          short: '拖动拼图', desc: '直接拖动图块，使其落入画面缺口。' }
  ];

  var STYLES = ['oil', 'ink', 'geo', 'abstract'];
  var STYLE_NAMES = { oil: '油画', ink: '水墨画', geo: '几何', abstract: '抽象' };

  var GEOMETRY = {
    W: 880,
    H: 480,
    S: 120,
    xStart: 0.12,
    xEnd: 0.88,
    tolP: 0.014,
    tolRot: 7,
    tolPx: 15
  };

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

  function normalizeProductParam(v) {
    if (v === undefined || v === null || v === '' || v === 'auto' || v === 'random') return 'auto';
    var s = String(v).toLowerCase().trim();
    for (var i = 0; i < PRODUCTS.length; i++) {
      var p = PRODUCTS[i];
      if (s === String(p.id) || s === 'p' + p.id || s === p.slug) return p.id;
    }
    return 'auto';
  }

  function resolveProduct(ck, requested) {
    var n = normalizeProductParam(requested);
    if (n !== 'auto') return n;
    var r = makeRng(ck + '|aq:product')();
    return 1 + Math.min(3, Math.floor(r * 4));
  }

  function deriveTarget(ck, product) {
    product = Number(product) || resolveProduct(ck, product);
    var W = GEOMETRY.W, H = GEOMETRY.H, S = GEOMETRY.S;
    var rand = makeRng(ck + '|p' + product + '|geom');
    var styleIdx = Math.min(3, Math.floor(rand() * 4));
    var t = {
      ck: ck,
      product: product,
      W: W,
      H: H,
      S: S,
      style: STYLES[styleIdx],
      styleName: STYLE_NAMES[STYLES[styleIdx]],
      artSeed: ck + '|p' + product + '|art|' + styleIdx,
      shapeSeed: Math.floor(rand() * 16),
      tolP: GEOMETRY.tolP,
      tolRot: GEOMETRY.tolRot,
      tolPx: GEOMETRY.tolPx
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
      if (product >= 2) {
        t.rot = t.pTarget * 360 * t.turns;
      } else {
        t.rot = 0;
      }
      if (product === 3) {
        var n = 2 + Math.floor(rand() * 2);
        for (var i = 0; i < n; i++) {
          t.flipEvents.push({
            p: 0.1 + rand() * 0.8,
            axis: rand() < 0.5 ? 'h' : 'v'
          });
        }
        t.flipEvents.sort(function (a, b) { return a.p - b.p; });
      }
      t.flipAtTarget = flipStateAt(t.flipEvents, t.pTarget);
    }
    return t;
  }

  function flipStateAt(events, p) {
    var h = false, v = false;
    if (!events) return { h: h, v: v };
    for (var i = 0; i < events.length; i++) {
      if (p > events[i].p) {
        if (events[i].axis === 'h') h = !h; else v = !v;
      }
    }
    return { h: h, v: v };
  }

  function angleDiff(a, b) {
    var d = Math.abs((a - b) % 360);
    if (d > 180) d = 360 - d;
    return d;
  }

  /*
   * ans: { nx, ny, p, rot, flipH, flipV }
   * nx, ny 为图块中心在画面中的归一化坐标 [0,1]
   */
  function checkAnswer(t, ans) {
    if (!t || !ans) return false;
    if (t.product === 4 || t.pTarget === null) {
      return Math.abs(ans.nx - t.hx) * t.W <= t.tolPx &&
             Math.abs(ans.ny - t.hy) * t.H <= t.tolPx;
    }
    if (ans.p === null || ans.p === undefined) {
      ans.p = (ans.nx - t.xStart) / (t.xEnd - t.xStart);
    }
    if (Math.abs(ans.p - t.pTarget) > t.tolP) return false;
    if (t.product >= 2 && angleDiff(ans.rot || 0, t.rot) > t.tolRot) return false;
    if (t.product === 3) {
      if (!!ans.flipH !== !!t.flipAtTarget.h) return false;
      if (!!ans.flipV !== !!t.flipAtTarget.v) return false;
    }
    return true;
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

  function b64urlEncode(str) {
    var bin = unescape(encodeURIComponent(str));
    var b64 = (typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64'));
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlDecode(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = (typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'));
    return decodeURIComponent(escape(bin));
  }

  function ticketSig(body, ck) {
    return sha256Hex(body + '|' + ck + '|aqbot.ticket.v1').slice(0, 32);
  }

  function createTicket(payload, ck) {
    var body = b64urlEncode(JSON.stringify(payload));
    return body + '.' + ticketSig(body, ck);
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

  /* ---------- Cookie ---------- */
  function getCookie(name) {
    if (typeof document === 'undefined') return '';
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
    if (typeof document === 'undefined') return;
    var c = name + '=' + encodeURIComponent(value) +
      '; path=/; max-age=' + (maxAge === undefined ? 600 : maxAge) + '; SameSite=Lax';
    if (location.protocol === 'https:') c += '; Secure';
    document.cookie = c;
  }

  function randomNonce(len) {
    var out = '';
    var buf = null;
    try {
      if (global.crypto && global.crypto.getRandomValues) {
        buf = new Uint8Array(len || 8);
        global.crypto.getRandomValues(buf);
      }
    } catch (e) { buf = null; }
    for (var i = 0; i < (len || 8); i++) {
      var v = buf ? buf[i] : Math.floor(Math.random() * 256);
      out += ('0' + (v & 15).toString(16)).slice(-2);
    }
    return out;
  }

  var AQCore = {
    ALPHABET: ALPHABET,
    PRODUCTS: PRODUCTS,
    STYLES: STYLES,
    STYLE_NAMES: STYLE_NAMES,
    GEOMETRY: GEOMETRY,
    fnv1a: fnv1a,
    makeRng: makeRng,
    validateCk: validateCk,
    genCk: genCk,
    normalizeProductParam: normalizeProductParam,
    resolveProduct: resolveProduct,
    deriveTarget: deriveTarget,
    flipStateAt: flipStateAt,
    angleDiff: angleDiff,
    checkAnswer: checkAnswer,
    sha256Hex: sha256Hex,
    createTicket: createTicket,
    parseTicket: parseTicket,
    getCookie: getCookie,
    setCookie: setCookie,
    randomNonce: randomNonce
  };

  global.AQCore = AQCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = AQCore;
})(typeof window !== 'undefined' ? window : globalThis);
