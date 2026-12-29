/*
 * 首页 / 体验页的画作预览渲染
 * canvas[data-preview="oil|ink|geo|abstract"]
 *   可选 data-ck="XXXX" data-product="1..4" data-p="0..1" 以渲染带缺口与图块的预览
 */
(function () {
  'use strict';
  if (!window.AQCore || !window.AQArt) return;

  var W = 880, H = 480;

  function tracePiece(g, S, seed) {
    var h = S / 2;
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
      var nx = ed.n[0], ny = ed.n[1];
      var out = ((seed >> e) & 1) ? 1 : -1;
      var P = function (u, v) {
        return [ed.a[0] + ux * S * u + nx * S * v * out, ed.a[1] + uy * S * u + ny * S * v * out];
      };
      var p1 = P(0.38, 0), p2 = P(0.62, 0);
      var c1 = P(0.40, 0.08), c2 = P(0.34, 0.20), c3 = P(0.50, 0.20), c4 = P(0.66, 0.20), c5 = P(0.60, 0.08);
      g.lineTo(p1[0], p1[1]);
      g.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], c3[0], c3[1]);
      g.bezierCurveTo(c4[0], c4[1], c5[0], c5[1], p2[0], p2[1]);
      g.lineTo(ed.b[0], ed.b[1]);
    }
    g.closePath();
  }

  function render(cv) {
    cv.width = W;
    cv.height = H;
    var g = cv.getContext('2d');
    var style = cv.getAttribute('data-preview');
    var ck = cv.getAttribute('data-ck');
    var productAttr = cv.getAttribute('data-product');
    var product = productAttr ? Number(productAttr) : 0;

    if (!ck || !product) {
      AQArt.paint(g, W, H, style, AQCore.makeRng('preview|' + style + '|' + (cv.getAttribute('data-seed') || '1')));
      return;
    }

    var t = AQCore.deriveTarget(ck, product);
    var src = document.createElement('canvas');
    src.width = W;
    src.height = H;
    AQArt.paint(src.getContext('2d'), W, H, t.style, AQCore.makeRng(t.artSeed));
    g.drawImage(src, 0, 0);

    // 缺口
    g.save();
    g.translate(t.hx * W, t.hy * H);
    if (t.rot) g.rotate(t.rot * Math.PI / 180);
    g.scale(t.flipAtTarget.h ? -1 : 1, t.flipAtTarget.v ? -1 : 1);
    g.globalCompositeOperation = 'destination-out';
    tracePiece(g, t.S, t.shapeSeed);
    g.fillStyle = '#000';
    g.fill();
    g.restore();
    g.save();
    g.translate(t.hx * W, t.hy * H);
    if (t.rot) g.rotate(t.rot * Math.PI / 180);
    g.scale(t.flipAtTarget.h ? -1 : 1, t.flipAtTarget.v ? -1 : 1);
    tracePiece(g, t.S, t.shapeSeed);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(4,6,10,0.4)';
    g.lineWidth = 9;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1.5;
    g.stroke();
    g.restore();

    // 图块裁片
    var C = Math.ceil(t.S * 1.7);
    var crop = document.createElement('canvas');
    crop.width = C;
    crop.height = C;
    var cg = crop.getContext('2d');
    cg.save();
    cg.translate(C / 2, C / 2);
    tracePiece(cg, t.S, t.shapeSeed);
    cg.clip();
    cg.drawImage(src, C / 2 - t.hx * W, C / 2 - t.hy * H);
    cg.restore();
    cg.save();
    cg.translate(C / 2, C / 2);
    tracePiece(cg, t.S, t.shapeSeed);
    cg.lineJoin = 'round';
    cg.strokeStyle = 'rgba(6,8,12,0.5)';
    cg.lineWidth = 6;
    cg.stroke();
    cg.strokeStyle = 'rgba(255,255,255,0.92)';
    cg.lineWidth = 2.5;
    cg.stroke();
    cg.restore();

    var p = cv.hasAttribute('data-p') ? Number(cv.getAttribute('data-p')) : 0.18;
    p = Math.max(0, Math.min(1, p));
    var px, py, rot, flipH = false, flipV = false;
    if (product === 4) {
      px = 0.8 * W;
      py = 0.8 * H;
      rot = 0;
    } else {
      px = (t.xStart + (t.xEnd - t.xStart) * p) * W;
      py = t.hy * H;
      rot = product >= 2 ? p * 360 * t.turns : 0;
      if (product === 3) {
        var f = AQCore.flipStateAt(t.flipEvents, p);
        flipH = f.h;
        flipV = f.v;
      }
    }
    g.save();
    g.translate(px, py);
    if (rot) g.rotate(rot * Math.PI / 180);
    g.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    g.shadowColor = 'rgba(0,0,0,0.5)';
    g.shadowBlur = 20;
    g.shadowOffsetY = 8;
    g.drawImage(crop, -crop.width / 2, -crop.height / 2);
    g.restore();
  }

  function run() {
    var list = document.querySelectorAll('canvas[data-preview]');
    for (var i = 0; i < list.length; i++) render(list[i]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
