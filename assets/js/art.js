/*
 * AQ Art — 程序化生成四种画面风格：油画 / 水墨画 / 几何 / 抽象
 * 所有随机性均来自外部传入的确定性随机函数 R()，相同种子得到相同画面。
 */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function hexToRgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16)
    ];
  }

  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  function mixHex(a, b, t) {
    var A = hexToRgb(a), B = hexToRgb(b);
    var r = Math.round(A[0] + (B[0] - A[0]) * t);
    var g = Math.round(A[1] + (B[1] - A[1]) * t);
    var bl = Math.round(A[2] + (B[2] - A[2]) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function pick(R, arr) { return arr[Math.min(arr.length - 1, Math.floor(R() * arr.length))]; }
  function rnd(R, a, b) { return a + R() * (b - a); }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ============================ 油画 ============================ */
  function paintOil(ctx, W, H, R) {
    var palettes = [
      { sky: ['#12213f', '#5c3763', '#e08a5c'], sun: '#ffd89b', far: '#7b4a6b', mid: '#4b2f55', near: '#1d1830', water: '#2a2140', accent: '#f2a65a', light: '#fff0cf' },
      { sky: ['#3d6b8c', '#9cc3cf', '#e9e3c2'], sun: '#fff6d0', far: '#6f9a8d', mid: '#4a7a63', near: '#223c32', water: '#3d6b70', accent: '#d97b54', light: '#fbf5e0' },
      { sky: ['#0a1526', '#173a5e', '#3f6c8f'], sun: '#e8eef5', far: '#2c4f6e', mid: '#1b3550', near: '#0a1524', water: '#10263d', accent: '#d9a05b', light: '#f4f7fb' },
      { sky: ['#7a3b2e', '#d98a4e', '#f4c97a'], sun: '#fff1c9', far: '#9a5a3c', mid: '#5f3326', near: '#2a1712', water: '#4a2a20', accent: '#e8b06a', light: '#fcebcf' }
    ];
    var pal = pick(R, palettes);
    var horizon = H * rnd(R, 0.52, 0.64);
    var i, g;

    // 天空底色
    g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, pal.sky[0]);
    g.addColorStop(0.55, pal.sky[1]);
    g.addColorStop(1, pal.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, horizon + 2);

    // 太阳与光晕
    var sx = W * rnd(R, 0.16, 0.84);
    var sy = horizon * rnd(R, 0.26, 0.62);
    var sr = Math.min(W, H) * rnd(R, 0.05, 0.085);
    var rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 5);
    rg.addColorStop(0, rgba(pal.sun, 0.95));
    rg.addColorStop(0.2, rgba(pal.sun, 0.5));
    rg.addColorStop(1, rgba(pal.sun, 0));
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(sx, sy, sr * 5, 0, TAU); ctx.fill();
    ctx.fillStyle = pal.sun;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();

    // 云层
    for (i = 0; i < 14; i++) {
      var cx = rnd(R, -40, W + 40), cy = rnd(R, 0, horizon * 0.82);
      var cw = rnd(R, 90, 280), chh = rnd(R, 16, 46);
      var cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cw);
      var cc = R() < 0.5 ? pal.light : pal.sky[1];
      cg.addColorStop(0, rgba(cc, rnd(R, 0.1, 0.26)));
      cg.addColorStop(1, rgba(cc, 0));
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(1, chh / cw);
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(0, 0, cw, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 远山
    function ridge(baseY, amp, color, alpha) {
      var f1 = rnd(R, 0.7, 1.8), f2 = rnd(R, 2.0, 4.2);
      var p1 = R() * TAU, p2 = R() * TAU;
      ctx.beginPath();
      ctx.moveTo(-10, H);
      for (var x = -10; x <= W + 10; x += 10) {
        var n = Math.sin(x / W * TAU * f1 + p1) * 0.62 + Math.sin(x / W * TAU * f2 + p2) * 0.38;
        ctx.lineTo(x, baseY - n * amp);
      }
      ctx.lineTo(W + 10, H);
      ctx.closePath();
      ctx.fillStyle = rgba(color, alpha);
      ctx.fill();
    }
    ridge(horizon - H * 0.1, H * 0.13, pal.far, 0.92);
    ridge(horizon - H * 0.035, H * 0.085, pal.mid, 0.95);

    // 水面 / 地面
    g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, mixHex(pal.water, pal.sky[2], 0.35));
    g.addColorStop(0.45, pal.water);
    g.addColorStop(1, pal.near);
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, W, H - horizon);

    // 水面反光
    for (i = 0; i < 90; i++) {
      var ry = horizon + Math.pow(R(), 1.3) * (H - horizon);
      var spread = (ry - horizon) * 0.35 + 20;
      var rx = sx + (R() - 0.5) * spread * 2;
      var rw = rnd(R, 8, 46) * (0.5 + (ry - horizon) / (H - horizon));
      ctx.fillStyle = rgba(pal.sun, rnd(R, 0.06, 0.3));
      ctx.fillRect(rx - rw / 2, ry, rw, rnd(R, 1.5, 4));
    }

    // 大块笔触
    var colors = [pal.sky[0], pal.sky[1], pal.sky[2], pal.far, pal.mid, pal.near, pal.water, pal.accent, pal.light, pal.sun];
    for (i = 0; i < 520; i++) {
      var px = rnd(R, -30, W + 30), py = rnd(R, -10, H + 10);
      var top = py < horizon ? 0.75 : 0.25;
      if (R() > top + 0.18) continue;
      var col = pick(R, colors);
      var len = rnd(R, 12, 46);
      var ang = py < horizon * 0.5 ? rnd(R, -0.45, 0.45) : rnd(R, -0.22, 0.22);
      if (py > horizon) ang *= 0.4;
      var lw = rnd(R, 3.5, 10);
      ctx.strokeStyle = rgba(col, rnd(R, 0.12, 0.42));
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(
        px + Math.cos(ang) * len * 0.5 + rnd(R, -5, 5),
        py + Math.sin(ang) * len * 0.5 + rnd(R, -5, 5),
        px + Math.cos(ang) * len + rnd(R, -4, 4),
        py + Math.sin(ang) * len + rnd(R, -4, 4)
      );
      ctx.stroke();
    }

    // 前景重色笔触
    for (i = 0; i < 110; i++) {
      var fx = rnd(R, -20, W + 20), fy = rnd(R, H * 0.78, H + 10);
      ctx.strokeStyle = rgba(i % 3 === 0 ? pal.accent : pal.near, rnd(R, 0.18, 0.5));
      ctx.lineWidth = rnd(R, 5, 13);
      ctx.lineCap = 'round';
      var fl = rnd(R, 16, 54);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + fl, fy + rnd(R, -8, 8));
      ctx.stroke();
    }

    // 高光
    for (i = 0; i < 70; i++) {
      var hx = sx + rnd(R, -W * 0.28, W * 0.28);
      var hy = rnd(R, 0, horizon);
      ctx.strokeStyle = rgba(pal.light, rnd(R, 0.18, 0.55));
      ctx.lineWidth = rnd(R, 1.5, 4.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + rnd(R, 8, 26), hy + rnd(R, -5, 5));
      ctx.stroke();
    }

    // 画布颗粒
    for (i = 0; i < 1600; i++) {
      ctx.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)';
      ctx.fillRect(R() * W, R() * H, rnd(R, 1, 2.4), rnd(R, 1, 2.4));
    }

    // 暗角
    g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(4,6,12,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  /* ============================ 水墨画 ============================ */
  function paintInk(ctx, W, H, R) {
    var paper = '#f2ecdd';
    var i;
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);

    var pg = ctx.createLinearGradient(0, 0, W, H);
    pg.addColorStop(0, 'rgba(255,251,240,0.6)');
    pg.addColorStop(0.6, 'rgba(244,236,220,0.15)');
    pg.addColorStop(1, 'rgba(208,193,164,0.4)');
    ctx.fillStyle = pg;
    ctx.fillRect(0, 0, W, H);

    // 纸纤维
    for (i = 0; i < 2600; i++) {
      ctx.fillStyle = R() < 0.5 ? 'rgba(96,78,54,0.045)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(R() * W, R() * H, rnd(R, 1, 3), rnd(R, 1, 2));
    }

    // 远山层叠
    var layers = 5;
    for (var l = 0; l < layers; l++) {
      var baseY = H * (0.32 + l * 0.115 + rnd(R, -0.02, 0.03));
      var amp = H * (0.2 - l * 0.024) + 8;
      var alpha = 0.09 + l * 0.115;
      var f1 = rnd(R, 0.55, 1.4), f2 = rnd(R, 1.7, 3.6), f3 = rnd(R, 3.2, 6.0);
      var p1 = R() * TAU, p2 = R() * TAU, p3 = R() * TAU;
      var pts = [];
      for (var x = -20; x <= W + 20; x += 8) {
        var n = Math.sin(x / W * TAU * f1 + p1) * 0.5 +
                Math.sin(x / W * TAU * f2 + p2) * 0.3 +
                Math.sin(x / W * TAU * f3 + p3) * 0.14;
        pts.push([x, baseY - n * amp]);
      }
      ctx.beginPath();
      ctx.moveTo(-20, H);
      for (i = 0; i < pts.length; i++) {
        if (i === 0) ctx.lineTo(pts[i][0], pts[i][1]);
        else {
          var prev = pts[i - 1];
          ctx.quadraticCurveTo(prev[0], prev[1], (prev[0] + pts[i][0]) / 2, (prev[1] + pts[i][1]) / 2);
        }
      }
      ctx.lineTo(W + 20, pts[pts.length - 1][1]);
      ctx.lineTo(W + 20, H);
      ctx.closePath();
      var g2 = ctx.createLinearGradient(0, baseY - amp, 0, Math.min(H, baseY + amp * 2.4));
      g2.addColorStop(0, 'rgba(24,26,30,' + alpha + ')');
      g2.addColorStop(0.5, 'rgba(24,26,30,' + alpha * 0.55 + ')');
      g2.addColorStop(1, 'rgba(24,26,30,0)');
      ctx.fillStyle = g2;
      ctx.fill();
    }

    // 云雾留白
    for (i = 0; i < 5; i++) {
      var my = H * rnd(R, 0.42, 0.78), mx = rnd(R, 0, W);
      var mg = ctx.createRadialGradient(mx, my, 0, mx, my, rnd(R, 120, 260));
      mg.addColorStop(0, 'rgba(244,239,228,0.55)');
      mg.addColorStop(1, 'rgba(244,239,228,0)');
      ctx.save();
      ctx.translate(mx, my); ctx.scale(1, 0.3); ctx.translate(-mx, -my);
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(mx, my, 270, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 近处坡石
    ctx.beginPath();
    ctx.moveTo(-20, H);
    var rockY = H * rnd(R, 0.78, 0.86);
    for (x = -20; x <= W + 20; x += 18) {
      ctx.lineTo(x, rockY + Math.sin(x / W * TAU * 1.4 + rnd(R, -0.4, 0.4)) * 18 + rnd(R, -8, 12));
    }
    ctx.lineTo(W + 20, H);
    ctx.closePath();
    g2 = ctx.createLinearGradient(0, H * 0.74, 0, H);
    g2.addColorStop(0, 'rgba(18,20,24,0.8)');
    g2.addColorStop(1, 'rgba(18,20,24,0.95)');
    ctx.fillStyle = g2;
    ctx.fill();

    // 竹枝
    function bamboo(bx0, by0, lean, height, thick, alpha) {
      var steps = 8;
      for (var s = 0; s < steps; s++) {
        var t0 = s / steps, t1 = (s + 1) / steps;
        var x0 = bx0 + lean * t0 * t0 * 110 + Math.sin(t0 * 3 + bx0) * 8;
        var y0 = by0 - height * t0;
        var x1 = bx0 + lean * t1 * t1 * 110 + Math.sin(t1 * 3 + bx0) * 8;
        var y1 = by0 - height * t1;
        ctx.strokeStyle = 'rgba(26,34,28,' + alpha + ')';
        ctx.lineWidth = thick * (1 - t0 * 0.45);
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1 - 2, y1 + 5);
        ctx.stroke();
        // 竹节
        ctx.lineWidth = thick * 0.32;
        ctx.beginPath();
        ctx.moveTo(x1 - 9, y1 + 2);
        ctx.lineTo(x1 + 7, y1 - 2);
        ctx.stroke();
        // 竹叶
        if (s > 2 && R() < 0.75) {
          var leafCount = 2 + Math.floor(R() * 3);
          for (var k = 0; k < leafCount; k++) {
            var dir = R() < 0.5 ? -1 : 1;
            var ang = rnd(R, 0.35, 1.05) * dir + (lean > 0 ? 0.25 : -0.25);
            var ll = rnd(R, 34, 78);
            ctx.save();
            ctx.translate(x1, y1);
            ctx.rotate(ang);
            ctx.fillStyle = 'rgba(22,30,24,' + rnd(R, 0.45, 0.85) + ')';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(ll * 0.45, -ll * 0.2, ll, 0);
            ctx.quadraticCurveTo(ll * 0.45, ll * 0.12, 0, 0);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }
    var bCount = 2 + Math.floor(R() * 2);
    for (i = 0; i < bCount; i++) {
      var right = R() < 0.72;
      var bx = right ? W * rnd(R, 0.72, 0.9) : W * rnd(R, 0.08, 0.26);
      bamboo(bx, H + 10, right ? rnd(R, -1.2, -0.4) : rnd(R, 0.4, 1.2), H * rnd(R, 0.62, 0.88), rnd(R, 7, 12), rnd(R, 0.62, 0.9));
    }

    // 飞鸟
    var birdN = 3 + Math.floor(R() * 4);
    var bx0 = W * rnd(R, 0.16, 0.62), by0 = H * rnd(R, 0.14, 0.34);
    for (i = 0; i < birdN; i++) {
      var bxx = bx0 + i * rnd(R, 22, 40) + rnd(R, -8, 8);
      var byy = by0 + rnd(R, -26, 26);
      var bw = rnd(R, 7, 14);
      ctx.strokeStyle = 'rgba(26,28,32,' + rnd(R, 0.45, 0.8) + ')';
      ctx.lineWidth = rnd(R, 1.2, 2.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bxx - bw, byy - bw * 0.4);
      ctx.quadraticCurveTo(bxx - bw * 0.3, byy - bw * 0.75, bxx, byy);
      ctx.quadraticCurveTo(bxx + bw * 0.3, byy - bw * 0.75, bxx + bw, byy - bw * 0.4);
      ctx.stroke();
    }

    // 印章
    var sealX = R() < 0.5 ? W * rnd(R, 0.08, 0.14) : W * rnd(R, 0.84, 0.9);
    var sealY = H * rnd(R, 0.68, 0.8);
    var sealS = 42;
    ctx.save();
    ctx.translate(sealX, sealY);
    ctx.rotate(rnd(R, -0.06, 0.06));
    ctx.fillStyle = 'rgba(176,58,46,0.92)';
    roundRect(ctx, -sealS / 2, -sealS / 2, sealS, sealS, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,240,228,0.92)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'square';
    for (var q = 0; q < 3; q++) {
      ctx.beginPath();
      ctx.moveTo(-sealS * 0.3 + q * 3, -sealS * 0.28 + q * 11);
      ctx.lineTo(sealS * 0.3 - q * 2, -sealS * 0.28 + q * 11);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, -sealS * 0.32);
    ctx.lineTo(0, sealS * 0.32);
    ctx.stroke();
    ctx.restore();

    // 淡墨飞白颗粒
    for (i = 0; i < 500; i++) {
      ctx.fillStyle = 'rgba(40,40,44,' + rnd(R, 0.02, 0.07) + ')';
      ctx.fillRect(R() * W, R() * H, rnd(R, 1, 2.5), rnd(R, 1, 2.5));
    }
  }

  /* ============================ 几何 ============================ */
  function paintGeo(ctx, W, H, R) {
    var bg = '#efe6d3';
    var palette = ['#d94f3d', '#2d5fa8', '#f0b429', '#1b1b20', '#faf6ea', '#3a8f7a', '#e07a5f'];
    var ink = '#16161b';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    var cols = R() < 0.5 ? 4 : 5;
    var rows = 3;
    var cw = W / cols, ch = H / rows;
    var c, r;

    // 先铺大色块
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        var x = c * cw, y = r * ch;
        var v = R();
        if (v < 0.36) {
          ctx.fillStyle = pick(R, palette);
          ctx.fillRect(x, y, cw, ch);
        } else if (v < 0.52) {
          ctx.fillStyle = pick(R, ['#f7e9c4', '#e8d7b6', '#dcd2bd', '#f4efe2']);
          ctx.fillRect(x, y, cw, ch);
        }
      }
    }

    // 每个格子内绘制一个几何主体
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        if (R() < 0.22) continue;
        var x0 = c * cw, y0 = r * ch;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, cw, ch);
        ctx.clip();
        var kind = Math.floor(R() * 6);
        var col = pick(R, palette);
        var cx = x0 + cw * rnd(R, 0.3, 0.7), cy = y0 + ch * rnd(R, 0.3, 0.7);
        var rad = Math.min(cw, ch) * rnd(R, 0.26, 0.46);
        if (kind === 0) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.fill();
        } else if (kind === 1) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI, TAU); ctx.closePath(); ctx.fill();
        } else if (kind === 2) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(x0 + cw * rnd(R, 0.12, 0.3), y0 + ch * rnd(R, 0.8, 0.92));
          ctx.lineTo(x0 + cw * rnd(R, 0.45, 0.7), y0 + ch * rnd(R, 0.12, 0.3));
          ctx.lineTo(x0 + cw * rnd(R, 0.74, 0.9), y0 + ch * rnd(R, 0.8, 0.92));
          ctx.closePath(); ctx.fill();
        } else if (kind === 3) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = rnd(R, 3, 7);
          ctx.beginPath();
          ctx.arc(x0 + cw * 0.5, y0 + ch * 0.5, rad * 0.9, rnd(R, 0, TAU), rnd(R, 1, 4.6));
          ctx.stroke();
        } else if (kind === 4) {
          // 点阵
          ctx.fillStyle = col;
          var gap = rnd(R, 13, 19);
          for (var py = y0 + gap; py < y0 + ch; py += gap) {
            for (var px = x0 + gap; px < x0 + cw; px += gap) {
              ctx.beginPath(); ctx.arc(px, py, rnd(R, 2, 3.6), 0, TAU); ctx.fill();
            }
          }
        } else {
          ctx.strokeStyle = col;
          ctx.lineWidth = rnd(R, 8, 16);
          ctx.beginPath();
          ctx.moveTo(x0 - 10, y0 + ch * rnd(R, 0.2, 0.8));
          ctx.lineTo(x0 + cw + 10, y0 + ch * rnd(R, 0.2, 0.8));
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 网格线
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    for (c = 0; c <= cols; c++) {
      ctx.beginPath(); ctx.moveTo(c * cw, 0); ctx.lineTo(c * cw, H); ctx.stroke();
    }
    for (r = 0; r <= rows; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * ch); ctx.lineTo(W, r * ch); ctx.stroke();
    }

    // 叠加的大圆弧与斜线
    var ox = W * rnd(R, 0.2, 0.8), oy = H * rnd(R, 0.2, 0.8), orad = Math.min(W, H) * rnd(R, 0.3, 0.52);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(ox, oy, orad, rnd(R, 0.2, 1.6), rnd(R, 3.4, 5.6));
    ctx.stroke();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-10, H * rnd(R, 0.15, 0.85));
    ctx.lineTo(W + 10, H * rnd(R, 0.15, 0.85));
    ctx.stroke();

    // 纸张颗粒
    for (var i = 0; i < 1200; i++) {
      ctx.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(R() * W, R() * H, rnd(R, 1, 2.5), rnd(R, 1, 2.5));
    }
  }

  /* ============================ 抽象 ============================ */
  function paintAbstract(ctx, W, H, R) {
    var schemes = [
      { bg: ['#0e1026', '#1d2a5c', '#522a6b'], cols: ['#ff5e7e', '#ffb86b', '#59d2fe', '#a78bfa', '#4ade80', '#f472b6'] },
      { bg: ['#f7f0e2', '#f0d6c2', '#e7bdad'], cols: ['#e4572e', '#29335c', '#f3a712', '#669bbc', '#2a9d8f', '#7b2cbf'] },
      { bg: ['#04131a', '#0b3b46', '#116466'], cols: ['#d9ed92', '#b5e48c', '#99d98c', '#76c893', '#52b69a', '#f4a261'] },
      { bg: ['#180a11', '#3d1635', '#5c1f4a'], cols: ['#ff9f1c', '#ffbf69', '#e71d36', '#2ec4b6', '#f7ede2', '#c77dff'] }
    ];
    var sc = pick(R, schemes);
    var i;
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, sc.bg[0]);
    bg.addColorStop(0.55, sc.bg[1]);
    bg.addColorStop(1, sc.bg[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 柔和色斑
    for (i = 0; i < 10; i++) {
      var bx = rnd(R, 0, W), by = rnd(R, 0, H), br = rnd(R, H * 0.18, H * 0.6);
      var col = pick(R, sc.cols);
      var g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, rgba(col, rnd(R, 0.25, 0.5)));
      g.addColorStop(0.6, rgba(col, 0.1));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
    }

    // 流动的色带
    for (i = 0; i < 8; i++) {
      var col2 = pick(R, sc.cols);
      var y0 = rnd(R, -H * 0.2, H * 1.1);
      var amp = rnd(R, H * 0.08, H * 0.34);
      var freq = rnd(R, 0.7, 2.1);
      var phase = R() * TAU;
      var yEnd = rnd(R, -H * 0.2, H * 1.2);
      var ribbonPath = function (offset) {
        ctx.beginPath();
        for (var x = -40; x <= W + 40; x += 20) {
          var t = x / W;
          var y = y0 * (1 - t) + yEnd * t +
                  Math.sin(t * TAU * freq + phase + offset) * amp +
                  Math.sin(t * TAU * freq * 2.3 + phase * 1.7) * amp * 0.22;
          if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      };
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var lw = rnd(R, 26, 78);
      ctx.strokeStyle = rgba(col2, 0.1);
      ctx.lineWidth = lw * 1.8;
      ribbonPath(0); ctx.stroke();
      ctx.strokeStyle = rgba(col2, 0.28);
      ctx.lineWidth = lw;
      ribbonPath(0.15); ctx.stroke();
      ctx.strokeStyle = rgba(col2, 0.55);
      ctx.lineWidth = lw * 0.28;
      ribbonPath(0.3); ctx.stroke();
    }

    // 细弧线
    for (i = 0; i < 8; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + rnd(R, 0.12, 0.42) + ')';
      ctx.lineWidth = rnd(R, 1, 2.4);
      ctx.beginPath();
      ctx.arc(rnd(R, 0, W), rnd(R, 0, H), rnd(R, 30, H * 0.8), rnd(R, 0, TAU), rnd(R, 0, TAU));
      ctx.stroke();
    }

    // 飞溅点
    var dots = 120 + Math.floor(R() * 100);
    for (i = 0; i < dots; i++) {
      var dx = rnd(R, 0, W), dy = rnd(R, 0, H);
      var dr = Math.pow(R(), 2.2) * 5 + 0.6;
      ctx.fillStyle = rgba(pick(R, sc.cols), rnd(R, 0.25, 0.8));
      ctx.beginPath(); ctx.arc(dx, dy, dr, 0, TAU); ctx.fill();
    }

    // 少量十字与细线
    for (i = 0; i < 12; i++) {
      var px = rnd(R, 0, W), py = rnd(R, 0, H), s = rnd(R, 5, 12);
      ctx.strokeStyle = 'rgba(255,255,255,' + rnd(R, 0.16, 0.4) + ')';
      ctx.lineWidth = rnd(R, 1, 2);
      ctx.beginPath(); ctx.moveTo(px - s, py); ctx.lineTo(px + s, py);
      ctx.moveTo(px, py - s); ctx.lineTo(px, py + s); ctx.stroke();
    }

    // 暗角
    var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  function paint(ctx, W, H, style, R) {
    ctx.save();
    if (style === 'oil') paintOil(ctx, W, H, R);
    else if (style === 'ink') paintInk(ctx, W, H, R);
    else if (style === 'geo') paintGeo(ctx, W, H, R);
    else paintAbstract(ctx, W, H, R);
    ctx.restore();
  }

  var AQArt = { paint: paint, STYLES: ['oil', 'ink', 'geo', 'abstract'] };
  global.AQArt = AQArt;
  if (typeof module !== 'undefined' && module.exports) module.exports = AQArt;
})(typeof window !== 'undefined' ? window : globalThis);
