/*
 * AQ Gate Guard v1.0.0 —— 项目接入层守卫（aq.xn--yus296h.ltd 提供动力）
 *
 * 用法（在页面 <head> 中引入，位于其它脚本之前即可）：
 *   <script src="https://aq.xn--yus296h.ltd/sdk/aqbot.js"></script>
 *   <script src="https://aq.xn--yus296h.ltd/sdk/aq-guard.js"></script>
 *
 * 行为（仅作用于接入本脚本的项目页面，不影响 AQ API 本身）：
 *   1. 每次页面访问有 33% 概率被选中：此时不立即跳转，而是模糊页面背景并弹出
 *      「此内容受 AQ 人机验证保护」窗口，用户点击按钮后才跳转到 AQ 验证；
 *   2. 跳转产品由受保护页随机决定（产品 1–4），传给 AQ.verify()；
 *   3. 一旦触发（或已处于待验证状态），写入 aq_gate_pending Cookie：在完成验证前，
 *      刷新 / 重新打开这些项目页面都会强制继续弹出该窗口，不会因重新随机而跳过；
 *   4. 验证通过、携 aq_ticket 返回后，写入 aq_gate Cookie（Domain=xn--yus296h.ltd，1.5 小时 = 5400 秒）并清除待验证标记；
 *   5. aq_gate Cookie 有效期内再次访问这些项目不再触发验证，到期后恢复 33% 概率。
 */
(function (w, d) {
  'use strict';
  if (w.__AQ_GATE_LOADED__) return;
  w.__AQ_GATE_LOADED__ = true;

  var COOKIE = 'aq_gate';
  var PENDING_COOKIE = 'aq_gate_pending';
  var COOKIE_DOMAIN = 'xn--yus296h.ltd';
  var TTL_SEC = 5400;        // 1.5 小时
  var PENDING_TTL_SEC = 1800; // 待验证状态最长保留 30 分钟（刷新不清除）
  var TRIGGER_RATE = 0.33;   // 每次访问 33% 触发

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

  function ptag(exp) {
    var s = 'aqpending|' + exp + '|aqbot.guard.v1';
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }

  function setPending() {
    var exp = Math.floor(Date.now() / 1000) + PENDING_TTL_SEC;
    writeCookie(PENDING_COOKIE, exp + '.' + ptag(exp), PENDING_TTL_SEC);
  }

  function clearPending() {
    if (!readCookie(PENDING_COOKIE)) return;
    writeCookie(PENDING_COOKIE, '', 0);
  }

  function hasPending() {
    var v = readCookie(PENDING_COOKIE);
    if (!v) return false;
    var p = v.split('.');
    if (p.length !== 2) return false;
    var exp = parseInt(p[0], 10);
    if (!exp || exp <= Math.floor(Date.now() / 1000)) return false;
    return p[1] === ptag(exp);
  }

  // 0) 携票据从 AQ 返回：验票并写入门票 Cookie（1.5h 豁免）
  var hasTicket = false;
  try { hasTicket = new URLSearchParams(location.search).has('aq_ticket'); } catch (e) {}
  if (hasTicket) {
    if (w.AQ && typeof w.AQ.handleReturn === 'function') {
      try {
        w.AQ.handleReturn({
          onPass: function () { setPass(); clearPending(); },
          onFail: function () { /* 票据无效（含 CK 被改写等情况）：不解锁页面，继续弹出验证窗口 */ setPending(); showGate(); }
        });
      } catch (e) {}
    }
    return;
  }

  // 1) 已处于 1.5h 豁免期（同时清理残留的待验证标记）
  if (hasPass()) { clearPending(); return; }

  // 2) 待验证状态优先：触发过但尚未通过验证时，刷新 / 重开也强制继续弹窗
  //    否则本次访问按 33% 概率触发验证
  var pending = hasPending();
  if (!pending && Math.random() >= TRIGGER_RATE) return;
  if (!w.AQ || typeof w.AQ.verify !== 'function') return;

  setPending();
  showGate();

  // 3) 在页面内弹出受保护提示层：模糊背景 + 弹窗，用户点击后才跳转验证
  function showGate() {
    var STYLE_ID = 'aq-gate-style';
    var css = [
      'html.aq-gate-pending body{opacity:0}',
      '.aq-gate{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px 16px;',
        'background:rgba(5,5,8,0.45);-webkit-backdrop-filter:blur(14px) saturate(120%);backdrop-filter:blur(14px) saturate(120%);',
        'animation:aq-gate-fade .3s ease both;box-sizing:border-box}',
      '.aq-gate *{box-sizing:border-box}',
      '.aq-gate-card{width:100%;max-width:420px;text-align:center;padding:36px 30px 28px;border-radius:8px;',
        'border:1px solid rgba(255,255,255,0.14);background:#0a0a0d;color:#fff;',
        'box-shadow:0 40px 90px rgba(0,0,0,0.5);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}',
      '.aq-gate-icon{width:52px;height:52px;margin:0 auto 18px;border-radius:50%;display:flex;align-items:center;justify-content:center;',
        'color:#b2b9ff;border:1px solid rgba(178,185,255,0.6)}',
      '.aq-gate-card h2{margin:0 0 12px;font-size:22px;line-height:1.35;font-weight:600;letter-spacing:0.02em;color:#fff}',
      '.aq-gate-card p{margin:0;color:#9c9c9c;font-size:13.5px;line-height:1.85}',
      '.aq-gate-btn{display:block;width:100%;margin-top:24px;padding:14px 20px;border-radius:999px;border:1px solid #fff;',
        'background:#fff;color:#000;font-size:15px;font-weight:600;cursor:pointer;transition:background .2s ease,border-color .2s ease,color .2s ease}',
      '.aq-gate-btn:hover,.aq-gate-btn:focus-visible{background:#b2b9ff;border-color:#b2b9ff;color:#000;outline:none}',
      '.aq-gate-note{margin-top:14px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;color:#6f6f7a;letter-spacing:0.02em}',
      '@keyframes aq-gate-fade{from{opacity:0}to{opacity:1}}',
      '@media (prefers-reduced-motion: reduce){.aq-gate{animation:none}}'
    ].join('');

    if (!d.getElementById(STYLE_ID)) {
      var st = d.createElement('style');
      st.id = STYLE_ID;
      st.textContent = css;
      (d.head || d.documentElement).appendChild(st);
    }

    // 弹窗挂载前先隐藏正文，避免未模糊的页面闪现
    var root = d.documentElement;
    if (d.body) root.classList.remove('aq-gate-pending'); else root.classList.add('aq-gate-pending');

    function mount() {
      if (d.getElementById('aq-gate')) { root.classList.remove('aq-gate-pending'); return; }
      var host = d.body || root;
      var wrap = d.createElement('div');
      wrap.innerHTML =
        '<div class="aq-gate" id="aq-gate" role="dialog" aria-modal="true" aria-labelledby="aq-gate-title">' +
          '<div class="aq-gate-card">' +
            '<div class="aq-gate-icon">' +
              '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 3l7 3v5c0 4.4-2.9 8.3-7 9.6C7.9 19.3 5 15.4 5 11V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12l2.2 2.2L15.4 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '</div>' +
            '<h2 id="aq-gate-title">此内容受 AQ 人机验证保护</h2>' +
            '<p>点击按钮开始人机验证，通过后自动返回并解锁页面。</p>' +
            '<button type="button" class="aq-gate-btn" id="aq-gate-btn">我是人类，继续访问</button>' +
            '<div class="aq-gate-note">AQ · 人机验证</div>' +
          '</div>' +
        '</div>';
      var gate = wrap.firstChild;
      host.appendChild(gate);
      root.classList.remove('aq-gate-pending');
      try { d.documentElement.style.overflow = 'hidden'; d.body.style.overflow = 'hidden'; } catch (e) {}

      var btn = d.getElementById('aq-gate-btn');
      if (btn) {
        btn.addEventListener('click', function () {
          btn.disabled = true;
          btn.textContent = '正在前往验证…';
          // 跳转产品由受保护页随机决定：1–4
          var product = 1 + Math.floor(Math.random() * 4);
          try {
            w.AQ.verify({
              product: product,
              returnUrl: location.href,
              siteKey: location.hostname
            });
          } catch (e) {
            btn.disabled = false;
            btn.textContent = '我是人类，继续访问';
          }
        });
      }
    }

    if (d.body) mount();
    else if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount, { once: true });
    else mount();
  }
})(window, document);
