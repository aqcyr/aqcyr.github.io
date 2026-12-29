/*
 * AQ Gate Guard v1.0.0 —— 项目接入层守卫（aq.xn--yus296h.ltd 提供动力）
 *
 * 用法（在页面 <head> 中引入，位于其它脚本之前即可）：
 *   <script src="https://aq.xn--yus296h.ltd/sdk/aqbot.js"></script>
 *   <script src="https://aq.xn--yus296h.ltd/sdk/aq-guard.js"></script>
 *
 * 行为（仅作用于接入本脚本的项目页面，不影响 AQ API 本身）：
 *   1. 每次页面访问有 33% 概率被送往 AQ 验证（AQ.verify()，产品随机）；
 *   2. 验证通过、携 aq_ticket 返回后，写入 aq_gate Cookie（Domain=xn--yus296h.ltd，1.5 小时 = 5400 秒）；
 *   3. Cookie 有效期内再次访问这些项目不再触发验证，到期后恢复 33% 概率。
 */
(function (w, d) {
  'use strict';
  if (w.__AQ_GATE_LOADED__) return;
  w.__AQ_GATE_LOADED__ = true;

  var COOKIE = 'aq_gate';
  var COOKIE_DOMAIN = 'xn--yus296h.ltd';
  var TTL_SEC = 5400;        // 1.5 小时
  var TRIGGER_RATE = 0.33;   // 每次访问 33% 触发
  var PRODUCT = 'auto';

  function readCookie(name) {
    var parts = (d.cookie || '').split(';');
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/^\s+/, '');
      if (s.indexOf(name + '=') === 0) {
        try { return decodeURIComponent(s.slice(name.length + 1)); } catch (e) { return s.slice(name.length + 1); }
      }
    }
    return '';
  }

  function writeCookie(name, value, maxAge) {
    var c = name + '=' + encodeURIComponent(value) + '; path=/; max-age=' + maxAge + '; SameSite=Lax';
    var host = location.hostname;
    if (host === COOKIE_DOMAIN || host.slice(-(COOKIE_DOMAIN.length + 1)) === '.' + COOKIE_DOMAIN) {
      c += '; domain=' + COOKIE_DOMAIN;
    }
    if (location.protocol === 'https:') c += '; Secure';
    d.cookie = c;
  }

  function tag(exp) {
    var s = 'aqgate|' + exp + '|aqbot.guard.v1';
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }

  function setPass() {
    var exp = Math.floor(Date.now() / 1000) + TTL_SEC;
    writeCookie(COOKIE, exp + '.' + tag(exp), TTL_SEC);
  }

  function hasPass() {
    var v = readCookie(COOKIE);
    if (!v) return false;
    var p = v.split('.');
    if (p.length !== 2) return false;
    var exp = parseInt(p[0], 10);
    if (!exp || exp <= Math.floor(Date.now() / 1000)) return false;
    return p[1] === tag(exp);
  }

  // 0) 携票据从 AQ 返回：验票并写入门票 Cookie（1.5h 豁免）
  var hasTicket = false;
  try { hasTicket = new URLSearchParams(location.search).has('aq_ticket'); } catch (e) {}
  if (hasTicket) {
    if (w.AQ && typeof w.AQ.handleReturn === 'function') {
      try {
        w.AQ.handleReturn({
          onPass: function () { setPass(); },
          onFail: function () { /* 票据无效：本次放行，不立刻重跳避免循环 */ }
        });
      } catch (e) {}
    }
    return;
  }

  // 1) 已处于 1.5h 豁免期
  if (hasPass()) return;

  // 2) 本次访问按 33% 概率触发验证
  if (Math.random() >= TRIGGER_RATE) return;
  if (!w.AQ || typeof w.AQ.verify !== 'function') return;

  try {
    w.AQ.verify({
      product: PRODUCT,
      returnUrl: location.href,
      siteKey: location.hostname
    });
  } catch (e) {}
})(window, document);
